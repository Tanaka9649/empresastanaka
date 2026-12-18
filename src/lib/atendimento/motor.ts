import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { put } from "@vercel/blob";
import { getDb } from "@/lib/db";
import { atendClinicas, atendLeads, atendMensagens, atendSaida, atendTokens, type AtendClinica, type AtendLead } from "@/lib/db/schema";
import { comPadrao, normalizarTelefone, type ConfigClinica } from "./config";
import { decidir, lerHorario, limparLead } from "./ia";

/* ---------------- token do motor ---------------- */

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export async function novoTokenMotor() {
  const t = "am_" + randomBytes(24).toString("base64url");
  await getDb().insert(atendTokens).values({ hash: sha(t) });
  return t;
}

export async function motorAutorizado(req: Request) {
  const h = req.headers.get("authorization") ?? "";
  const t = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
  if (!t) return false;
  const [r] = await getDb().select().from(atendTokens).where(eq(atendTokens.hash, sha(t)));
  if (!r) return false;
  await getDb().update(atendTokens).set({ usadoEm: new Date() }).where(eq(atendTokens.id, r.id));
  return true;
}

export async function statusMotor() {
  const [r] = await getDb().select().from(atendTokens).orderBy(sql`${atendTokens.usadoEm} DESC NULLS LAST`).limit(1);
  return { temToken: !!r, ultimoSinal: r?.usadoEm ?? null };
}

/* ---------------- utilidades ---------------- */

const cfgDe = (c: AtendClinica) => comPadrao(c.config as Partial<ConfigClinica>);
const primeiroNome = (n: string) => n.trim().split(/\s+/)[0] ?? n;
const render = (t: string, c: AtendClinica, l: Pick<AtendLead, "nome" | "cidade" | "procedimento">) =>
  t.replaceAll("{nome}", primeiroNome(l.nome)).replaceAll("{clinica}", c.nome).replaceAll("{cidade}", l.cidade ?? "").replaceAll("{procedimento}", l.procedimento ?? "nossos procedimentos")
    .replaceAll("{cliente}", c.nome);
/** Mesmo número com ou sem o 9 (o WhatsApp às vezes cadastra sem). */
const chaveTel = (t: string) => { const d = normalizarTelefone(t); return d.slice(0, 4) + d.slice(-8); };

function noHorario(cfg: ConfigClinica, agora = new Date()) {
  if (cfg.horario.modo === "24h") return true;
  const sp = new Date(agora.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
  const dia = sp.getDay();
  const hm = `${String(sp.getHours()).padStart(2, "0")}:${String(sp.getMinutes()).padStart(2, "0")}`;
  return cfg.horario.janelas.some((j) => j.dias.includes(dia) && hm >= j.inicio && hm < j.fim);
}

async function registrar(leadId: string, direcao: string, autor: string, texto: string | null, midiaUrl?: string | null, wa?: string | null) {
  await getDb().insert(atendMensagens).values({ leadId, direcao, autor, texto, midiaUrl: midiaUrl ?? null, waMessageId: wa ?? null });
}

/** Coloca uma mensagem na fila, respeitando o intervalo mínimo da clínica (anti-banimento). */
async function enfileirar(c: AtendClinica, d: { tipo: "lead" | "grupo"; destino: string | null | undefined; texto?: string | null; midiaUrl?: string | null; leadId?: string | null; atrasoSeg?: number }) {
  if (!d.destino) return;
  const db = getDb();
  const cfg = cfgDe(c);
  const [ult] = await db.select({ e: atendSaida.enviarApos }).from(atendSaida).where(eq(atendSaida.clinicaId, c.id)).orderBy(desc(atendSaida.enviarApos)).limit(1);
  const base = Math.max(Date.now() + (d.atrasoSeg ?? 0) * 1000, ult ? ult.e.getTime() + cfg.intervaloSeg * 1000 : 0);
  const jitter = d.tipo === "lead" ? Math.round(Math.random() * 4000) + 2000 : 500;
  await db.insert(atendSaida).values({ clinicaId: c.id, leadId: d.leadId ?? null, tipo: d.tipo, destino: d.destino, texto: d.texto ?? null, midiaUrl: d.midiaUrl ?? null, enviarApos: new Date(base + jitter) });
  if (d.leadId) await registrar(d.leadId, d.tipo === "lead" ? "saida" : "grupo", "bot", d.texto ?? null, d.midiaUrl);
}

const paraGrupos = (c: AtendClinica) => [...new Set([c.grupoClinica, c.grupoControle].filter(Boolean) as string[])];
const fmtTel = (t: string) => t.replace(/^55(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3");

/* ---------------- rotina (roda a cada sincronização do motor) ---------------- */

export async function rotina() {
  const db = getDb();
  const clinicas = await db.select().from(atendClinicas).where(and(eq(atendClinicas.ativo, true), eq(atendClinicas.whatsappStatus, "conectado")));
  for (const c of clinicas) {
    const cfg = cfgDe(c);
    const dentro = noHorario(cfg);
    // 1) leads novos → aviso no grupo + primeiro contato
    if (dentro || cfg.horario.foraDoHorario !== "espera") {
      const novos = await db.select().from(atendLeads).where(and(eq(atendLeads.clinicaId, c.id), eq(atendLeads.status, "novo"), eq(atendLeads.iaPausada, false))).orderBy(asc(atendLeads.createdAt)).limit(5);
      for (const l of novos) {
        await db.update(atendLeads).set({ status: "contatado", contatoEm: new Date(), lembreteEm: new Date(Date.now() + cfg.lembreteMin * 60_000), updatedAt: new Date() }).where(and(eq(atendLeads.id, l.id), eq(atendLeads.status, "novo")));
        // corrige o que a pessoa digitou errado no formulário antes de usar nas mensagens
        try {
          const limpo = await limparLead({ nome: l.nome, cidade: l.cidade, procedimento: l.procedimento });
          if (limpo.nome !== l.nome || limpo.cidade !== l.cidade || limpo.procedimento !== l.procedimento) {
            const original = { nome: l.nome, cidade: l.cidade, procedimento: l.procedimento };
            await db.update(atendLeads).set({ ...limpo, respostas: { ...((l.respostas ?? {}) as object), _digitado: original } }).where(eq(atendLeads.id, l.id));
            Object.assign(l, limpo);
          }
        } catch {
          // sem a revisão, não arrisca repetir erro de digitação na mensagem
          l.procedimento = null;
        }
        const aviso = `🆕 Novo lead${l.teste ? " (TESTE)" : ""}\n${l.nome} · ${fmtTel(l.telefone)}${l.cidade ? `\nCidade: ${l.cidade}` : ""}${l.procedimento ? `\nInteresse: ${l.procedimento}` : ""}\nA IA já vai chamar no WhatsApp.`;
        for (const g of paraGrupos(c)) await enfileirar(c, { tipo: "grupo", destino: g, texto: aviso, leadId: null });
        await enfileirar(c, { tipo: "lead", destino: l.telefone, texto: render(cfg.mensagemInicial, c, l), leadId: l.id });
      }
    }
    // 2) lembrete único depois do tempo configurado, se a pessoa não respondeu
    const atrasados = await db.select().from(atendLeads).where(and(eq(atendLeads.clinicaId, c.id), eq(atendLeads.status, "contatado"), eq(atendLeads.iaPausada, false), lte(atendLeads.lembreteEm, new Date()))).limit(5);
    for (const l of atrasados) {
      await db.update(atendLeads).set({ lembreteEm: null, updatedAt: new Date() }).where(eq(atendLeads.id, l.id));
      if (!dentro && cfg.horario.foraDoHorario === "espera") continue;
      await enfileirar(c, { tipo: "lead", destino: l.telefone, texto: `Oi, ${primeiroNome(l.nome)}! Conseguiu ver minha mensagem? 😊 É só responder com o número da opção.`, leadId: l.id });
    }
  }
}

/* ---------------- o que o motor consulta e informa ---------------- */

export type EstadoMotor = { clinicaId: string; status: "desconectado" | "aguardando_qr" | "conectado"; numero?: string | null; qr?: string | null };

/** O motor informa o estado de cada sessão e recebe o que deve fazer. */
export async function sincronizar(estados: EstadoMotor[]) {
  const db = getDb();
  for (const e of estados) {
    const [c] = await db.select().from(atendClinicas).where(eq(atendClinicas.id, e.clinicaId));
    if (!c) continue;
    // o que o Farol pediu manda: pedido de desconectar não volta a "conectado",
    // e pedido de QR (aguardando_qr) não é desfeito pelo "desconectado" antigo do motor
    if (c.whatsappStatus === "desconectado" && e.status !== "desconectado") continue;
    if (c.whatsappStatus === "aguardando_qr" && e.status === "desconectado") {
      await db.update(atendClinicas).set({ whatsappVistoEm: new Date() }).where(eq(atendClinicas.id, c.id));
      continue;
    }
    await db.update(atendClinicas).set({
      whatsappStatus: e.status, whatsappQr: e.status === "aguardando_qr" ? (e.qr ?? null) : null,
      ...(e.numero ? { whatsappNumero: normalizarTelefone(e.numero) } : {}), whatsappVistoEm: new Date(),
    }).where(eq(atendClinicas.id, c.id));
  }
  await rotina();
  const clinicas = await db.select({ id: atendClinicas.id, nome: atendClinicas.nome, status: atendClinicas.whatsappStatus }).from(atendClinicas);
  const sessoes = clinicas.map((c) => ({ clinicaId: c.id, nome: c.nome, quer: c.status === "desconectado" ? "desconectado" : "conectado" }));
  // fila: pega o que venceu e marca "enviando" (volta para pendente se ficar presa 5 min)
  await db.update(atendSaida).set({ status: "pendente" }).where(and(eq(atendSaida.status, "enviando"), lte(atendSaida.enviarApos, new Date(Date.now() - 5 * 60_000))));
  const fila = await db.select().from(atendSaida).where(and(eq(atendSaida.status, "pendente"), lte(atendSaida.enviarApos, new Date()))).orderBy(asc(atendSaida.enviarApos)).limit(10);
  // uma por clínica por rodada, para manter o intervalo
  const vistas = new Set<string>();
  const enviar = fila.filter((m) => (vistas.has(m.clinicaId) ? false : (vistas.add(m.clinicaId), true)));
  if (enviar.length) await db.update(atendSaida).set({ status: "enviando", enviarApos: new Date() }).where(inArray(atendSaida.id, enviar.map((m) => m.id)));
  return { sessoes, enviar: enviar.map((m) => ({ id: m.id, clinicaId: m.clinicaId, tipo: m.tipo, destino: m.destino, texto: m.texto, midiaUrl: m.midiaUrl })) };
}

/** Resultado de um envio. Só conta como enviado com o id da mensagem do WhatsApp. */
export async function resultadoEnvio(d: { id: string; waMessageId?: string | null; erro?: string | null; numeroReal?: string | null }) {
  const db = getDb();
  const [m] = await db.select().from(atendSaida).where(eq(atendSaida.id, d.id));
  if (!m) return;
  if (d.waMessageId) {
    await db.update(atendSaida).set({ status: "enviado", waMessageId: d.waMessageId, erro: null }).where(eq(atendSaida.id, m.id));
    if (m.leadId && d.numeroReal && m.tipo === "lead") await db.update(atendLeads).set({ telefone: normalizarTelefone(d.numeroReal) }).where(eq(atendLeads.id, m.leadId));
    return;
  }
  const tent = m.tentativas + 1;
  const desistir = tent >= 3 || /não tem whatsapp|not.*whatsapp|inexist/i.test(d.erro ?? "");
  await db.update(atendSaida).set({ status: desistir ? "erro" : "pendente", tentativas: tent, erro: d.erro ?? "sem confirmação", enviarApos: new Date(Date.now() + 60_000 * tent) }).where(eq(atendSaida.id, m.id));
  if (desistir && m.leadId) {
    await db.update(atendLeads).set({ status: "erro", erro: d.erro ?? "não consegui enviar" }).where(eq(atendLeads.id, m.leadId));
    await registrar(m.leadId, "sistema", "sistema", `Não consegui enviar: ${d.erro ?? "sem confirmação do WhatsApp"}`);
  }
}

/* ---------------- mensagens recebidas ---------------- */

export type Recebida = {
  clinicaId: string;
  de: string; // número de quem mandou (no grupo: o participante)
  grupo?: string | null; // nome do grupo, se veio de grupo
  texto?: string | null;
  citado?: string | null; // texto da mensagem citada (resposta a uma mensagem)
  doCelular?: boolean; // mensagem enviada pelo próprio WhatsApp da clínica, pelo celular (não pelo bot)
  para?: string | null; // quando doCelular: para qual número
  midiaBase64?: string | null;
  midiaTipo?: string | null;
  waMessageId?: string | null;
};

async function acharLead(c: AtendClinica, tel: string) {
  const k = chaveTel(tel);
  const leads = await getDb().select().from(atendLeads).where(eq(atendLeads.clinicaId, c.id)).orderBy(desc(atendLeads.createdAt)).limit(300);
  return leads.find((l) => chaveTel(l.telefone) === k) ?? null;
}

export async function receber(r: Recebida) {
  const db = getDb();
  const [c] = await db.select().from(atendClinicas).where(eq(atendClinicas.id, r.clinicaId));
  if (!c) return { ok: false, motivo: "clínica" };
  if (r.grupo) return receberDoGrupo(c, r);

  // resposta manual pelo celular da clínica → a IA para naquela conversa
  if (r.doCelular) {
    const l = r.para ? await acharLead(c, r.para) : null;
    if (!l) return { ok: true, ignorado: "conversa fora dos leads" };
    await registrar(l.id, "saida", "atendente", r.texto ?? "(mídia)");
    if (!l.iaPausada) {
      await db.update(atendLeads).set({ iaPausada: true, pausadoPor: "atendente (celular)", updatedAt: new Date() }).where(eq(atendLeads.id, l.id));
      await registrar(l.id, "sistema", "sistema", "IA pausada: a atendente respondeu pelo celular.");
    }
    return { ok: true };
  }

  const l = await acharLead(c, r.de);
  if (!l) return { ok: true, ignorado: "não é lead" }; // regra de segurança: só fala com leads
  let midiaUrl: string | null = null;
  if (r.midiaBase64) {
    const ext = (r.midiaTipo ?? "image/jpeg").split("/")[1]?.split(";")[0] ?? "jpg";
    const b = await put(`atendimento/${c.id}/${l.id}-${Date.now()}.${ext}`, Buffer.from(r.midiaBase64, "base64"), { access: "public", contentType: r.midiaTipo ?? "image/jpeg" });
    midiaUrl = b.url;
  }
  await registrar(l.id, "entrada", "lead", r.texto ?? (midiaUrl ? "(foto)" : null), midiaUrl, r.waMessageId);
  await db.update(atendLeads).set({ ultimaMsgEm: new Date(), lembreteEm: null, updatedAt: new Date(), ...(l.status === "contatado" ? { status: "respondeu" } : {}) }).where(eq(atendLeads.id, l.id));
  if (l.iaPausada || ["parou", "atendente", "agendado"].includes(l.status) && !/^\s*(parar|sair)\s*$/i.test(r.texto ?? "")) return { ok: true, pausado: true };

  if (/^\s*(parar|sair|pare|não quero mais|nao quero mais)\s*[.!]*\s*$/i.test(r.texto ?? "")) {
    await db.update(atendLeads).set({ status: "parou", iaPausada: true, pausadoPor: "lead pediu para parar" }).where(eq(atendLeads.id, l.id));
    await enfileirar(c, { tipo: "lead", destino: l.telefone, texto: "Tudo bem! Não vou mais te mandar mensagens. Se precisar, é só chamar 😊", leadId: l.id });
    return { ok: true };
  }

  const cfg = cfgDe(c);
  if (midiaUrl && cfg.acoes.pedirFoto) {
    await enfileirar(c, { tipo: "lead", destino: l.telefone, texto: render(cfg.textoFoto, c, l), leadId: l.id });
    for (const g of paraGrupos(c)) await enfileirar(c, { tipo: "grupo", destino: g, texto: `📷 Foto de ${l.nome} · ${fmtTel(l.telefone)}${l.cidade ? ` · ${l.cidade}` : ""}${l.procedimento ? ` · ${l.procedimento}` : ""}`, midiaUrl, leadId: l.id });
    await db.update(atendLeads).set({ status: "atendente", updatedAt: new Date() }).where(eq(atendLeads.id, l.id));
    return { ok: true };
  }

  await conversar(c, cfg, l.id);
  return { ok: true };
}

async function conversar(c: AtendClinica, cfg: ConfigClinica, leadId: string) {
  const db = getDb();
  const [l] = await db.select().from(atendLeads).where(eq(atendLeads.id, leadId));
  const msgs = await db.select().from(atendMensagens).where(and(eq(atendMensagens.leadId, l.id), or(eq(atendMensagens.direcao, "saida"), eq(atendMensagens.direcao, "entrada")))).orderBy(asc(atendMensagens.createdAt)).limit(60);
  const etapa = (l.etapa ?? {}) as { respostas?: Record<string, string>; horarioOferecido?: string | null; pedidoGrupo?: string | null };
  let d;
  try {
    d = await decidir({
      clinica: c.nome, config: cfg,
      lead: { nome: l.nome, cidade: l.cidade, procedimento: l.procedimento, formulario: (l.respostas ?? {}) as Record<string, unknown> },
      estado: { status: l.status, respostas: etapa.respostas ?? {}, horarioOferecido: etapa.horarioOferecido ?? null, foraDoHorario: !noHorario(cfg) },
      historico: msgs.filter((m) => m.texto).map((m) => ({ de: m.direcao === "saida" ? "clinica" : "cliente", texto: m.texto! })),
    });
  } catch (e) {
    const erro = e instanceof Error ? e.message : String(e);
    await db.update(atendLeads).set({ erro }).where(eq(atendLeads.id, l.id));
    await registrar(l.id, "sistema", "sistema", `Erro da IA: ${erro}`);
    for (const g of paraGrupos(c)) await enfileirar(c, { tipo: "grupo", destino: g, texto: `⚠️ A IA não conseguiu responder ${l.nome} (${fmtTel(l.telefone)}). Alguém pode assumir?`, leadId: null });
    return;
  }
  const novas = { ...(etapa.respostas ?? {}), ...(d.respostas ?? {}) };
  const so = !noHorario(cfg) && cfg.horario.foraDoHorario === "so_coleta";
  let status = l.status === "contatado" ? "respondeu" : l.status;
  const novaEtapa = { ...etapa, respostas: novas };

  if (d.resposta) await enfileirar(c, { tipo: "lead", destino: l.telefone, texto: d.resposta, leadId: l.id });

  if (d.acao === "pedir_horario" && cfg.acoes.agendar && !so) {
    const pedido = render(cfg.scriptAgendamento, c, l) + (d.preferencia ? `\nPreferência: ${d.preferencia}` : "") + "\n(responda citando esta mensagem com o dia e o horário)";
    if (c.grupoClinica) await enfileirar(c, { tipo: "grupo", destino: c.grupoClinica, texto: pedido, leadId: l.id });
    if (c.grupoControle && c.grupoControle !== c.grupoClinica) await enfileirar(c, { tipo: "grupo", destino: c.grupoControle, texto: pedido, leadId: null });
    novaEtapa.pedidoGrupo = pedido; novaEtapa.horarioOferecido = null; status = "agendando";
  } else if (d.acao === "atendente" && !so) {
    const resumo = `🙋 ${l.nome} (${fmtTel(l.telefone)}) precisa de uma atendente.${d.resumo ? `\n${d.resumo}` : ""}${Object.keys(novas).length ? `\nRespostas: ${Object.entries(novas).map(([k, v]) => `${cfg.perguntas.find((p) => p.id === k)?.texto ?? k} → ${v}`).join("; ")}` : ""}`;
    for (const g of paraGrupos(c)) await enfileirar(c, { tipo: "grupo", destino: g, texto: resumo, leadId: null });
    status = "atendente";
  } else if (d.acao === "agendado" && d.horario_confirmado) {
    for (const g of paraGrupos(c)) await enfileirar(c, { tipo: "grupo", destino: g, texto: `✅ ${l.nome} (${fmtTel(l.telefone)}) confirmou: ${d.horario_confirmado}`, leadId: null });
    status = "agendado";
    await db.update(atendLeads).set({ agendadoPara: d.horario_confirmado }).where(eq(atendLeads.id, l.id));
  } else if (d.acao === "recusou_horario") {
    novaEtapa.horarioOferecido = null; status = "agendando";
  } else if (Object.keys(novas).length >= cfg.perguntas.length && status === "respondeu") {
    status = "qualificado";
  }
  await db.update(atendLeads).set({ status, etapa: novaEtapa, erro: null, updatedAt: new Date() }).where(eq(atendLeads.id, l.id));
}

async function receberDoGrupo(c: AtendClinica, r: Recebida) {
  const db = getDb();
  if (r.grupo !== c.grupoClinica && r.grupo !== c.grupoControle) return { ok: true, ignorado: "outro grupo" };
  const texto = (r.texto ?? "").trim();

  // comandos: "pausa o atendimento do 34 99999-0000" / "retoma …"
  const cmd = texto.match(/\b(pausa|pausar|retoma|retomar)\b/i);
  const tel = texto.replace(/[^\d]/g, " ").split(/\s+/).join("").match(/\d{10,13}/)?.[0];
  if (cmd && tel) {
    const l = await acharLead(c, tel);
    const pausar = /^paus/i.test(cmd[1]);
    if (!l) { await enfileirar(c, { tipo: "grupo", destino: r.grupo!, texto: `Não achei lead com o número ${tel}.` }); return { ok: true }; }
    await db.update(atendLeads).set({ iaPausada: pausar, pausadoPor: pausar ? "grupo" : null, updatedAt: new Date() }).where(eq(atendLeads.id, l.id));
    await registrar(l.id, "sistema", "sistema", pausar ? "IA pausada pelo grupo." : "IA retomada pelo grupo.");
    await enfileirar(c, { tipo: "grupo", destino: r.grupo!, texto: pausar ? `⏸️ Pausei a IA para ${l.nome} (${fmtTel(l.telefone)}).` : `▶️ IA retomada para ${l.nome} (${fmtTel(l.telefone)}).` });
    return { ok: true };
  }

  // resposta citando um pedido de horário → oferecer à cliente
  if (r.citado && texto) {
    const aguardando = await db.select().from(atendLeads).where(and(eq(atendLeads.clinicaId, c.id), eq(atendLeads.status, "agendando"))).limit(50);
    const norm = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 80);
    const l = aguardando.find((x) => {
      const p = ((x.etapa ?? {}) as { pedidoGrupo?: string }).pedidoGrupo;
      return p && (norm(p) === norm(r.citado!) || r.citado!.includes(x.nome) || r.citado!.includes(fmtTel(x.telefone)));
    });
    if (!l) return { ok: true, ignorado: "citação sem pedido" };
    const hoje = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
    let h;
    try { h = await lerHorario(texto, hoje); } catch { h = { horario: null, mensagem: null }; }
    if (!h.horario || !h.mensagem) {
      await enfileirar(c, { tipo: "grupo", destino: r.grupo!, texto: `Não entendi o dia e o horário para ${l.nome}. Pode responder de novo citando a mensagem? Ex.: "quinta às 14h"` });
      return { ok: true };
    }
    await registrar(l.id, "grupo", "atendente", texto);
    await enfileirar(c, { tipo: "lead", destino: l.telefone, texto: h.mensagem, leadId: l.id });
    await db.update(atendLeads).set({ etapa: { ...((l.etapa ?? {}) as object), horarioOferecido: h.horario }, updatedAt: new Date() }).where(eq(atendLeads.id, l.id));
    await enfileirar(c, { tipo: "grupo", destino: r.grupo!, texto: `📅 Ofereci ${h.horario} para ${l.nome}. Aviso aqui quando ela responder.` });
    return { ok: true };
  }
  return { ok: true, ignorado: "mensagem do grupo sem ação" };
}

/** Painel: fila pendente por clínica (para a tela). */
export async function filaPendente(clinicaId: string) {
  const r = await getDb().select({ n: sql<number>`count(*)::int` }).from(atendSaida).where(and(eq(atendSaida.clinicaId, clinicaId), or(eq(atendSaida.status, "pendente"), eq(atendSaida.status, "enviando")), isNull(atendSaida.waMessageId)));
  return r[0]?.n ?? 0;
}
