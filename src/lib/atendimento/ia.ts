import "server-only";
import type { ConfigClinica } from "./config";

const MODELO = process.env.ATENDIMENTO_MODELO || "claude-sonnet-5-5";

async function claude(system: string, user: string, maxTokens = 700): Promise<string> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("ANTHROPIC_API_KEY não configurada na Vercel.");
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 45_000);
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: MODELO, max_tokens: maxTokens, system, messages: [{ role: "user", content: user }] }),
      signal: ctrl.signal,
    });
    const j = (await r.json().catch(() => ({}))) as { content?: { type: string; text?: string }[]; error?: { message?: string } };
    if (!r.ok) throw new Error(`IA (${r.status}): ${j.error?.message ?? "erro"}`);
    return (j.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("").trim();
  } finally {
    clearTimeout(t);
  }
}

function json<T>(txt: string): T {
  const i = txt.indexOf("{"), f = txt.lastIndexOf("}");
  if (i < 0 || f < i) throw new Error("A IA não devolveu JSON.");
  return JSON.parse(txt.slice(i, f + 1)) as T;
}

export type Decisao = {
  resposta: string | null;
  respostas: Record<string, string>;
  acao: "nenhuma" | "pedir_horario" | "atendente" | "agendado" | "recusou_horario";
  preferencia?: string | null;
  horario_confirmado?: string | null;
  resumo?: string | null;
};

export type Contexto = {
  clinica: string;
  config: ConfigClinica;
  lead: { nome: string; cidade: string | null; procedimento: string | null; formulario: Record<string, unknown> };
  estado: { status: string; respostas: Record<string, string>; horarioOferecido?: string | null; foraDoHorario?: boolean };
  historico: { de: "clinica" | "cliente"; texto: string }[];
};

/** Decide a próxima mensagem para o lead e a ação seguinte. */
export async function decidir(c: Contexto): Promise<Decisao> {
  const a = c.config.acoes;
  const perguntas = c.config.perguntas.map((p) => `- [${p.id}] ${p.texto} | opções: ${p.opcoes.map((o, i) => `${i + 1} - ${o}`).join(" / ")}${p.campoFormulario ? ` | já respondida se o formulário tiver "${p.campoFormulario}"` : ""}`).join("\n");
  const system = `Você atende pelo WhatsApp da clínica "${c.clinica}". Escreva como uma pessoa da recepção: português do Brasil, frases curtas, simpática, no máximo 1 emoji por mensagem.
Regras da clínica: ${c.config.instrucoes}
Regras fixas: nunca faça avaliação médica, nunca prometa resultado, nunca invente preço, horário ou informação que não está aqui. Opções sempre numeradas (1 - …, 2 - …), uma pergunta por mensagem.

Perguntas a fazer, na ordem, pulando as já respondidas (pelo formulário ou pela conversa):
${perguntas || "(nenhuma)"}

Ações permitidas depois das perguntas: ${[a.agendar && "pedir_horario (quando a pessoa quer marcar consulta; a equipe responde o horário no grupo)", a.atendente && "atendente (quando a pessoa pede atendente, tem dúvida que você não pode responder, ou para encerrar a triagem)"].filter(Boolean).join("; ") || "atendente"}.
${a.pedirFoto ? "A clínica pede foto: depois das perguntas, peça uma foto (de frente e de perfil, se fizer sentido para o procedimento)." : ""}
Se a clínica já ofereceu um horário (estado.horarioOferecido) e a pessoa aceitou, use acao "agendado" com horario_confirmado. Se recusou, use "recusou_horario", pergunte a preferência (manhã/tarde, dia da semana) e só depois que ela responder use "pedir_horario" com a preferência.
Se a pessoa pedir atendente ("2" na primeira mensagem, por exemplo), use "atendente".
Quando usar pedir_horario ou atendente, a resposta à pessoa deve avisar que você vai verificar com a equipe e já retorna.

Responda SÓ com JSON:
{"resposta": "texto para mandar à pessoa ou null", "respostas": {"id_da_pergunta": "opção escolhida"}, "acao": "nenhuma|pedir_horario|atendente|agendado|recusou_horario", "preferencia": "texto ou null", "horario_confirmado": "texto ou null", "resumo": "1 linha para a equipe sobre a pessoa"}`;
  const user = JSON.stringify({ lead: c.lead, estado: c.estado, conversa: c.historico.slice(-20) });
  return json<Decisao>(await claude(system, user));
}

/** Lê a resposta da atendente no grupo e extrai o horário oferecido. */
export async function lerHorario(textoAtendente: string, hojeISO: string): Promise<{ horario: string | null; mensagem: string | null }> {
  const r = await claude(
    `Você interpreta a resposta de uma atendente de clínica com um dia e horário de consulta. Hoje é ${hojeISO} (America/Sao_Paulo). Responda SÓ com JSON {"horario": "ex.: quinta, 18/12, às 14h" ou null se não houver dia e hora claros, "mensagem": "Temos {horario}. Pode ser?\\n1 - Sim\\n2 - Prefiro outro horário" ou null}.`,
    textoAtendente,
    250,
  );
  return json(r);
}

/** Corrige o que a pessoa digitou no formulário (erros de digitação, maiúsculas) antes de usar nas mensagens. */
export async function limparLead(d: { nome: string; cidade: string | null; procedimento: string | null }): Promise<{ nome: string; cidade: string | null; procedimento: string | null }> {
  const r = await claude(
    `Você revisa dados digitados por um cliente num formulário de clínica de estética no Brasil, antes de serem usados numa mensagem de WhatsApp. Corrija erros de digitação, acentos e maiúsculas. Não invente nada.
- nome: nome próprio com iniciais maiúsculas. Se não parecer um nome de pessoa, devolva exatamente como veio.
- cidade: nome correto da cidade brasileira. Se for ilegível ou não for uma cidade, devolva null.
- procedimento: nome correto do procedimento estético, em minúsculas (ex.: "rinomodelçaõ" → "rinomodelação", "botoks" → "botox"). Se for ilegível ou não for um procedimento, devolva null.
Responda SÓ com JSON {"nome": "...", "cidade": "..." ou null, "procedimento": "..." ou null}.`,
    JSON.stringify(d),
    200,
  );
  const j = json<{ nome?: string; cidade?: string | null; procedimento?: string | null }>(r);
  const txt = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
  return { nome: txt(j.nome, 80) ?? d.nome, cidade: txt(j.cidade, 80), procedimento: txt(j.procedimento, 80) };
}
