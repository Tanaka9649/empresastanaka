import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { garantirPasta, listarPasta, moverArquivo } from "./drive";
import { lerNome } from "./nome";
import { publicarVizard } from "./vizard";
import { SUFIXO_TESTE, ehUploadPost, publicarUploadPost, separar, statusUploadPost } from "./uploadpost";
import { fluxoResolvido } from "./fluxos";

/* Esteira de vídeos automáticos: Drive → worker do PC (Whisper + Remotion) → revisão IA → aprovação → Vizard.
   Tabelas criadas à mão no Neon: esteira_jobs, esteira_config, esteira_drive. */

export const FLUXOS = { cortes: "Cortes", noticias: "Notícias", react: "Viral", combinar: "Combinar" } as const;
export type Fluxo = keyof typeof FLUXOS;
export type Fonte = { drive_id: string; nome: string; papel: "principal" | "viral" | "reacao" | "inicio" | "meio" | "fim"; mime: string };
export type Estilo = {
  cor: string; corTexto: string; fundo: string; fonte: string; logoUrl: string | null;
  legendaPos: "baixo" | "meio"; cta: string; barraProgresso: boolean; zoom: boolean; reactLayout: "empilhado" | "pip";
};
export type Config = { account_slug: string; pastas: Record<string, string>; estilo: Estilo; contas_vizard: string[]; intervalo_dias: number; scan_em: string | null; pausado: boolean; padroes: OpcoesJob };
/** Escolhas feitas no painel "Novos vídeos" antes de editar (e marcas que o Farol guarda no vídeo). */
export type OpcoesJob = {
  modeloEstilo?: string | null; modeloCapa?: string | null; variacoes?: number; variar?: "titulo" | "estilo";
  /** quantos cortes tirar do vídeo: número, "max" (o máximo de trechos bons) ou vazio (o do fluxo); e se os cortes passam por você antes de editar */
  cortes?: number | "max" | null; aprovarCortes?: boolean;
  /** regras escritas para o vídeo; e edição elaborada (Claude pela API, paga, com as imagens da pasta Referências) */
  obs?: string | null; elaborada?: boolean;
  edicao_s?: number; variacao_de?: string; rotulo?: string; limpar?: "pedido" | "fazendo" | "erro" | null; limpar_em?: string;
};
export type Job = {
  id: string; account_slug: string; fluxo: Fluxo; titulo: string; agendado_para: string | null; status: string;
  fontes: Fonte[]; parent_id: string | null; corte: { inicio: number; fim: number; titulo?: string } | null; plano: unknown;
  saida_url: string | null; capa_url: string | null; legenda: string | null; revisao: { nota?: number; problemas?: string[]; resumo?: string } | null;
  nota_ia: number | null; ajuste: string | null; tentativas: number; contas?: string[] | null; legendas?: Record<string, string> | null; vizard: Record<string, { status: string; erro?: string; em?: string; req?: string; url?: string }>;
  erro: string | null; log: string | null; avisado: boolean; created_at: string; updated_at: string; opcoes?: OpcoesJob | null; worker_em?: string | null;
};

export const ESTILO_PADRAO: Estilo = {
  cor: "#3DFF2E", corTexto: "#FFFFFF", fundo: "#0A0A0F", fonte: "Montserrat", logoUrl: null,
  legendaPos: "baixo", cta: "Siga para mais conteúdos como este", barraProgresso: true, zoom: true, reactLayout: "empilhado",
};

const rows = <T,>(r: unknown) => ((r as { rows?: unknown[] }).rows ?? (r as unknown[])) as T[];
const db = () => getDb();
const VIDEO = /^video\//;

export async function obterConfig(conta: string): Promise<Config> {
  const r = rows<Config>(await db().execute(sql`SELECT * FROM esteira_config WHERE account_slug = ${conta}`))[0];
  return {
    account_slug: conta,
    pastas: r?.pastas ?? {},
    estilo: { ...ESTILO_PADRAO, ...(r?.estilo ?? {}) },
    contas_vizard: r?.contas_vizard ?? [],
    intervalo_dias: r?.intervalo_dias ?? 1,
    scan_em: r?.scan_em ?? null,
    pausado: !!r?.pausado,
    padroes: (r?.padroes ?? {}) as OpcoesJob,
  };
}

export async function salvarConfig(conta: string, d: { pastas?: Record<string, string>; estilo?: Partial<Estilo>; contas_vizard?: string[]; intervalo_dias?: number; scan_em?: boolean }) {
  const atual = await obterConfig(conta);
  const pastas = { ...atual.pastas, ...(d.pastas ?? {}) };
  const estilo = { ...atual.estilo, ...(d.estilo ?? {}) };
  const contas = d.contas_vizard ?? atual.contas_vizard;
  const intervalo = d.intervalo_dias ?? atual.intervalo_dias;
  await db().execute(sql`
    INSERT INTO esteira_config (account_slug, pastas, estilo, contas_vizard, intervalo_dias, scan_em)
    VALUES (${conta}, ${JSON.stringify(pastas)}::jsonb, ${JSON.stringify(estilo)}::jsonb, ${JSON.stringify(contas)}::jsonb, ${intervalo}, ${d.scan_em ? new Date().toISOString() : atual.scan_em})
    ON CONFLICT (account_slug) DO UPDATE SET pastas = EXCLUDED.pastas, estilo = EXCLUDED.estilo, contas_vizard = EXCLUDED.contas_vizard,
      intervalo_dias = EXCLUDED.intervalo_dias, scan_em = EXCLUDED.scan_em, updated_at = now()`);
}

/** Cria (uma vez) as subpastas da empresa dentro da pasta raiz: <Empresa>/Cortes, Notícias, Viral, _Processados */
export async function prepararPastas(conta: string, nomeEmpresa: string) {
  const raiz = process.env.ESTEIRA_DRIVE_ROOT?.trim();
  if (!raiz) throw new Error("Falta ESTEIRA_DRIVE_ROOT (id da pasta raiz do Drive) na Vercel.");
  const cfg = await obterConfig(conta);
  if (cfg.pastas.empresa && cfg.pastas.cortes && cfg.pastas.noticias && cfg.pastas.react && cfg.pastas.combinar && cfg.pastas.processados && cfg.pastas.referencias) return cfg.pastas;
  const empresa = await garantirPasta(raiz, nomeEmpresa);
  const pastas = {
    empresa,
    cortes: await garantirPasta(empresa, FLUXOS.cortes),
    noticias: await garantirPasta(empresa, FLUXOS.noticias),
    react: await garantirPasta(empresa, FLUXOS.react),
    combinar: await garantirPasta(empresa, FLUXOS.combinar),
    processados: await garantirPasta(empresa, "_Processados"),
    // imagens que o editor pode usar na edição elaborada (fotos, prints, logos); ele escolhe quais entram em cada vídeo
    referencias: await garantirPasta(empresa, "Referências"),
  };
  await salvarConfig(conta, { pastas });
  return pastas;
}

async function jaVisto(ids: string[]) {
  if (!ids.length) return new Set<string>();
  const r = rows<{ drive_id: string }>(await db().execute(sql`SELECT drive_id FROM esteira_drive WHERE drive_id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`));
  return new Set(r.map((x) => x.drive_id));
}

async function criarJob(conta: string, fluxo: Fluxo, titulo: string, agendado: Date | null, fontes: Fonte[]) {
  const r = rows<{ id: string }>(await db().execute(sql`
    INSERT INTO esteira_jobs (account_slug, fluxo, titulo, agendado_para, fontes, status)
    VALUES (${conta}, ${fluxo}, ${titulo}, ${agendado ? agendado.toISOString() : null}, ${JSON.stringify(fontes)}::jsonb, 'novo') RETURNING id`));
  const id = r[0].id;
  for (const f of fontes) {
    await db().execute(sql`INSERT INTO esteira_drive (drive_id, account_slug, fluxo, nome, job_id) VALUES (${f.drive_id}, ${conta}, ${fluxo}, ${f.nome}, ${id}::uuid) ON CONFLICT (drive_id) DO NOTHING`);
  }
  return id;
}

/** Varre as pastas da empresa e cria os jobs novos. Arquivos usados vão para _Processados. */
export async function sincronizarDrive(conta: string) {
  const cfg = await obterConfig(conta);
  const p = cfg.pastas;
  if (!p.cortes || !p.noticias || !p.react || !p.processados) return { criados: 0, aviso: "pastas ainda não criadas" };
  let criados = 0;
  const ativo = async (t: Fluxo) => (await fluxoResolvido(conta, t))?.ativo !== false;
  for (const fluxo of ["cortes", "noticias"] as const) {
    if (!(await ativo(fluxo))) continue;
    const arqs = (await listarPasta(p[fluxo])).filter((a) => VIDEO.test(a.mimeType));
    const vistos = await jaVisto(arqs.map((a) => a.id));
    for (const a of arqs.filter((x) => !vistos.has(x.id))) {
      const n = lerNome(a.name);
      await criarJob(conta, fluxo, n.titulo, n.agendado, [{ drive_id: a.id, nome: a.name, papel: "principal", mime: a.mimeType }]);
      await moverArquivo(a.id, p[fluxo], p.processados).catch(() => {});
      criados++;
    }
  }
  // Combinar: "Início/Meio/Fim Tema 18.12 18h"; o grupo vira job quando os arquivos estão parados há 5 min
  if (p.combinar && (await ativo("combinar"))) {
    const arqsC = (await listarPasta(p.combinar)).filter((a) => VIDEO.test(a.mimeType));
    const vistosC = await jaVisto(arqsC.map((a) => a.id));
    const gruposC = new Map<string, { n: ReturnType<typeof lerNome>; arqs: { a: (typeof arqsC)[0]; papel: Fonte["papel"] }[] }>();
    for (const a of arqsC.filter((x) => !vistosC.has(x.id))) {
      const n = lerNome(a.name);
      if (!["inicio", "meio", "fim"].includes(n.papel)) continue;
      const g = gruposC.get(n.chave) ?? { n, arqs: [] };
      g.arqs.push({ a, papel: n.papel });
      gruposC.set(n.chave, g);
    }
    for (const g of gruposC.values()) {
      const temInicio = g.arqs.some((x) => x.papel === "inicio");
      const temFim = g.arqs.some((x) => x.papel === "fim");
      const parado = g.arqs.every((x) => !x.a.createdTime || Date.now() - new Date(x.a.createdTime).getTime() > 5 * 60_000);
      if (!temInicio || !temFim || !parado) continue;
      // monta as combinações Início (+ Meio) + Fim, variando primeiro o que tem mais opções
      const fonte = (x: (typeof g.arqs)[0]): Fonte => ({ drive_id: x.a.id, nome: x.a.name, papel: x.papel, mime: x.a.mimeType });
      const ins = g.arqs.filter((x) => x.papel === "inicio"), meios = g.arqs.filter((x) => x.papel === "meio"), fins = g.arqs.filter((x) => x.papel === "fim");
      const combos: Fonte[][] = [];
      for (const a of ins) for (const m of meios.length ? meios : [null]) for (const z of fins) combos.push([fonte(a), ...(m ? [fonte(m)] : []), fonte(z)]);
      const fl = await fluxoResolvido(conta, "combinar");
      const qtd = Math.max(1, Math.min(12, Number((fl?.acao as { quantidade?: number })?.quantidade) || 4));
      const escolhidos = combos.sort(() => Math.random() - 0.5).slice(0, qtd);
      const passo = Math.max(1, cfg.intervalo_dias) * 86400_000;
      for (const [i, c] of escolhidos.entries()) {
        const quando = g.n.agendado ? new Date(g.n.agendado.getTime() + i * passo) : null;
        await criarJob(conta, "combinar", `${g.n.titulo} (${i + 1})`, quando, c);
      }
      for (const x of g.arqs) await moverArquivo(x.a.id, p.combinar, p.processados).catch(() => {});
      criados++;
    }
  }

  // React: 1 gravação "react …" + 1 ou mais "Viral …" com o mesmo título e horário → 1 vídeo por viral.
  // O 1º sai no horário do nome; os demais a cada `intervalo_dias`. Espera 3 min sem arquivo novo no grupo
  // para não separar virais que ainda estão subindo.
  if (!(await ativo("react"))) {
    await salvarConfig(conta, { scan_em: true });
    return { criados };
  }
  const arqs = (await listarPasta(p.react)).filter((a) => VIDEO.test(a.mimeType));
  const vistos = await jaVisto(arqs.map((a) => a.id));
  const grupos = new Map<string, { virais: (typeof arqs); reacao?: (typeof arqs)[0]; n: ReturnType<typeof lerNome>; ultimo: number }>();
  for (const a of arqs.filter((x) => !vistos.has(x.id))) {
    const n = lerNome(a.name);
    const g = grupos.get(n.chave) ?? { n, virais: [], ultimo: 0 };
    if (n.papel === "viral") g.virais.push(a);
    else if (!g.reacao) g.reacao = a;
    g.ultimo = Math.max(g.ultimo, a.createdTime ? new Date(a.createdTime).getTime() : 0);
    grupos.set(n.chave, g);
  }
  const cfgReact = await obterConfig(conta);
  for (const g of grupos.values()) {
    if (!g.virais.length || !g.reacao) continue;
    if (g.ultimo && Date.now() - g.ultimo < 3 * 60_000) continue;
    const virais = [...g.virais].sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true }));
    const base = g.n.agendado ? g.n.agendado.getTime() : null;
    for (const [i, v] of virais.entries()) {
      const quando = base ? new Date(base + i * Math.max(1, cfgReact.intervalo_dias) * 86400_000) : null;
      const titulo = virais.length > 1 ? `${g.n.titulo} (${i + 1}/${virais.length})` : g.n.titulo;
      await criarJob(conta, "react", titulo, quando, [
        { drive_id: v.id, nome: v.name, papel: "viral", mime: v.mimeType },
        { drive_id: g.reacao.id, nome: g.reacao.name, papel: "reacao", mime: g.reacao.mimeType },
      ]);
      criados++;
    }
    for (const a of [...virais, g.reacao]) await moverArquivo(a.id, p.react, p.processados).catch(() => {});
  }
  await salvarConfig(conta, { scan_em: true });
  return { criados };
}

/** Varre todas as empresas configuradas, no máximo a cada 3 min. */
/** Imagens da pasta Referências da empresa (até 24, as mais novas primeiro). */
export async function referenciasDaEmpresa(conta: string) {
  const cfg = await obterConfig(conta);
  if (!cfg.pastas.referencias) return [];
  const arqs = (await listarPasta(cfg.pastas.referencias)).filter((a) => /^image\//.test(a.mimeType));
  arqs.sort((a, b) => String(b.createdTime ?? "").localeCompare(String(a.createdTime ?? "")));
  return arqs.slice(0, 24).map((a) => ({ drive_id: a.id, nome: a.name, mime: a.mimeType }));
}

export async function sincronizarTudo() {
  const cfgs = rows<{ account_slug: string; scan_em: string | null }>(
    await db().execute(sql`SELECT account_slug, scan_em FROM esteira_config WHERE pastas ? 'cortes'`),
  );
  const out: Record<string, unknown> = {};
  for (const c of cfgs) {
    if (c.scan_em && Date.now() - new Date(c.scan_em).getTime() < 3 * 60_000) continue;
    out[c.account_slug] = await sincronizarDrive(c.account_slug).catch((e) => ({ erro: String(e instanceof Error ? e.message : e) }));
  }
  return out;
}

/* ---------- fila do worker ---------- */

export async function reivindicar(): Promise<Job | null> {
  // devolve à fila o que ficou preso (PC desligado no meio)
  await db().execute(sql`UPDATE esteira_jobs SET status = CASE WHEN ajuste IS NOT NULL THEN 'ajuste' WHEN corte IS NOT NULL THEN 'editar' ELSE 'recebido' END
    WHERE status = 'processando' AND GREATEST(worker_em, updated_at) < now() - interval '60 minutes'`);
  const r = rows<Job>(await db().execute(sql`
    UPDATE esteira_jobs SET status = 'processando', worker_em = now(), updated_at = now()
    WHERE id = (SELECT id FROM esteira_jobs WHERE status IN ('recebido','editar','ajuste')
      AND NOT EXISTS (SELECT 1 FROM esteira_config WHERE pausado)
      ORDER BY agendado_para ASC NULLS LAST, created_at ASC LIMIT 1 FOR UPDATE SKIP LOCKED)
    RETURNING *`));
  return r[0] ?? null;
}

/** O editor do PC avisa que segue trabalhando no job; devolve falso se o job não é mais dele (pausado, excluído). */
export async function baterPonto(id: string) {
  const r = rows<{ id: string }>(await db().execute(sql`UPDATE esteira_jobs SET updated_at = now() WHERE id = ${id}::uuid AND status = 'processando' RETURNING id`));
  return r.length > 0;
}

/** A edição está pausada? A pausa vale para todas as empresas: é um PC só e uma assinatura de IA só. */
export async function edicaoPausada() {
  return rows<{ p: boolean }>(await db().execute(sql`SELECT EXISTS (SELECT 1 FROM esteira_config WHERE pausado) AS p`))[0]?.p === true;
}

/** Empresas que podem usar o Estúdio, com a marca de quais já têm pastas no Drive; e a empresa de um vídeo (para abrir link direto). */
export async function empresasEstudio(jobId?: string) {
  const empresas = rows<{ slug: string; nome: string; ligada: boolean }>(await db().execute(sql`
    SELECT a.slug, a.nome, COALESCE(c.pastas ? 'cortes', false) AS ligada FROM social_accounts a
    LEFT JOIN esteira_config c ON c.account_slug = a.slug ORDER BY COALESCE(c.pastas ? 'cortes', false) DESC, a.ordem, a.nome`));
  const doJob = jobId && /^[0-9a-f-]{36}$/i.test(jobId) ? rows<{ account_slug: string }>(await db().execute(sql`SELECT account_slug FROM esteira_jobs WHERE id = ${jobId}::uuid`))[0]?.account_slug ?? null : null;
  return { empresas, doJob };
}

/** Pausa/retoma a edição (todas as empresas). Ao pausar, o que o PC está editando volta para a fila (o editor para sozinho em segundos). */
export async function pausarEdicao(conta: string, pausar: boolean) {
  await db().execute(sql`INSERT INTO esteira_config (account_slug, pausado) VALUES (${conta}, ${pausar})
    ON CONFLICT (account_slug) DO UPDATE SET pausado = EXCLUDED.pausado, updated_at = now()`);
  await db().execute(sql`UPDATE esteira_config SET pausado = ${pausar}, updated_at = now() WHERE pausado IS DISTINCT FROM ${pausar}`);
  if (!pausar) return 0;
  const r = rows<{ id: string }>(await db().execute(sql`
    UPDATE esteira_jobs SET status = CASE WHEN ajuste IS NOT NULL THEN 'ajuste' WHEN corte IS NOT NULL THEN 'editar' ELSE 'recebido' END, updated_at = now()
    WHERE status = 'processando' RETURNING id`));
  return r.length;
}

export async function obterJob(id: string) {
  return rows<Job>(await db().execute(sql`SELECT * FROM esteira_jobs WHERE id = ${id}::uuid`))[0] ?? null;
}

export async function atualizarJob(id: string, d: Partial<Pick<Job, "status" | "plano" | "saida_url" | "capa_url" | "legenda" | "revisao" | "nota_ia" | "erro" | "log" | "ajuste" | "agendado_para" | "titulo">> & { tentativas?: number; avisado?: boolean }) {
  const s: ReturnType<typeof sql>[] = [];
  const j = (v: unknown) => JSON.stringify(v);
  if (d.status !== undefined) s.push(sql`status = ${d.status}`);
  if (d.plano !== undefined) s.push(sql`plano = ${j(d.plano)}::jsonb`);
  if (d.revisao !== undefined) s.push(sql`revisao = ${j(d.revisao)}::jsonb`);
  if (d.saida_url !== undefined) s.push(sql`saida_url = ${d.saida_url}`);
  if (d.capa_url !== undefined) s.push(sql`capa_url = ${d.capa_url}`);
  if (d.legenda !== undefined) s.push(sql`legenda = ${d.legenda}`);
  if (d.nota_ia !== undefined) s.push(sql`nota_ia = ${d.nota_ia}`);
  if (d.erro !== undefined) s.push(sql`erro = ${d.erro}`);
  if (d.log !== undefined) s.push(sql`log = ${d.log}`);
  if (d.ajuste !== undefined) s.push(sql`ajuste = ${d.ajuste}`);
  if (d.titulo !== undefined) s.push(sql`titulo = ${d.titulo}`);
  if (d.agendado_para !== undefined) s.push(sql`agendado_para = ${d.agendado_para}`);
  if (d.tentativas !== undefined) s.push(sql`tentativas = ${d.tentativas}`);
  if (d.avisado !== undefined) s.push(sql`avisado = ${d.avisado}`);
  if (!s.length) return;
  await db().execute(sql`UPDATE esteira_jobs SET ${sql.join(s, sql`, `)}, updated_at = now() WHERE id = ${id}::uuid AND status <> 'excluido'`);
}

/** Troca a capa do vídeo (editada no Farol ou enviada) e guarda o layout para editar de novo depois. */
export async function salvarCapa(id: string, url: string, layout: unknown) {
  await db().execute(sql`UPDATE esteira_jobs SET capa_url = ${url},
    plano = COALESCE(plano, '{}'::jsonb) || jsonb_build_object('capa_layout', ${JSON.stringify(layout ?? null)}::jsonb), updated_at = now()
    WHERE id = ${id}::uuid AND status <> 'excluido'`);
}

/** Tira o vídeo (e os cortes dele) da esteira. O arquivo original continua no Drive, em _Processados. */
export async function excluirJob(id: string) {
  await db().execute(sql`UPDATE esteira_jobs SET status = 'excluido', updated_at = now() WHERE id = ${id}::uuid OR parent_id = ${id}::uuid`);
}

/** Corte: o vídeo longo vira N vídeos filhos. 1º no horário do nome, os demais a cada `intervalo_dias`. */
const escolhas = (o?: OpcoesJob | null): OpcoesJob => ({
  modeloEstilo: o?.modeloEstilo ?? null, modeloCapa: o?.modeloCapa ?? null,
  variacoes: Math.max(0, Math.min(10, Math.round(Number(o?.variacoes) || 0))), variar: o?.variar === "estilo" ? "estilo" : "titulo",
  cortes: o?.cortes === "max" ? "max" : Number(o?.cortes) > 0 ? Math.min(60, Math.round(Number(o?.cortes))) : null,
  aprovarCortes: o?.aprovarCortes === true,
  obs: String(o?.obs ?? "").trim().slice(0, 1500) || null,
  elaborada: o?.elaborada === true,
});

/** Cortes propostos pela IA: os aprovados vão para a fila do PC, os recusados são descartados (nada é editado antes disso). */
export async function decidirCortes(conta: string, aprovar: string[], recusar: string[]) {
  const lista = (ids: string[]) => sql.join(ids.map((i) => sql`${i}`), sql`, `);
  let n = 0;
  if (aprovar.length) n = rows<{ id: string }>(await db().execute(sql`UPDATE esteira_jobs SET status = 'editar', updated_at = now() WHERE account_slug = ${conta} AND status = 'corte' AND id::text IN (${lista(aprovar)}) RETURNING id`)).length;
  if (recusar.length) await db().execute(sql`UPDATE esteira_jobs SET status = 'descartado', updated_at = now() WHERE account_slug = ${conta} AND status = 'corte' AND id::text IN (${lista(recusar)})`);
  return n;
}

/** O vídeo novo só entra na fila do PC quando alguém confere as escolhas e manda iniciar. As escolhas viram o padrão da empresa. */
export async function iniciarEdicao(conta: string, ids: string[], o: OpcoesJob) {
  const op = escolhas(o);
  let n = 0;
  for (const id of ids) {
    const r = rows<{ id: string }>(await db().execute(sql`UPDATE esteira_jobs SET status = 'recebido', opcoes = COALESCE(opcoes, '{}'::jsonb) || ${JSON.stringify(op)}::jsonb, updated_at = now()
      WHERE id = ${id}::uuid AND account_slug = ${conta} AND status = 'novo' RETURNING id`));
    n += r.length;
  }
  const padrao = { ...op, obs: null }; // a observação é do vídeo, não vira padrão da empresa
  await db().execute(sql`INSERT INTO esteira_config (account_slug, padroes) VALUES (${conta}, ${JSON.stringify(padrao)}::jsonb)
    ON CONFLICT (account_slug) DO UPDATE SET padroes = EXCLUDED.padroes, updated_at = now()`);
  return n;
}

/* Quadro limpo para a capa de vídeos editados antes da correção: o PC só recorta o trecho do original (sem IA, sem reeditar). */
export async function pedirLimpo(conta: string, ids: string[] | "todos") {
  const r = rows<{ id: string }>(await db().execute(sql`
    UPDATE esteira_jobs SET opcoes = COALESCE(opcoes, '{}'::jsonb) || '{"limpar":"pedido"}'::jsonb
    WHERE account_slug = ${conta} AND fluxo <> 'react' AND saida_url IS NOT NULL AND status IN ('aguardando', 'agendado')
      AND COALESCE(plano->>'limpo_url', '') = '' AND COALESCE(opcoes->>'limpar', '') NOT IN ('pedido', 'fazendo')
      ${ids === "todos" ? sql`` : sql`AND id::text IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`} RETURNING id`));
  return r.length;
}

export async function reivindicarLimpo(): Promise<Job | null> {
  const r = rows<Job>(await db().execute(sql`
    UPDATE esteira_jobs SET opcoes = opcoes || jsonb_build_object('limpar', 'fazendo', 'limpar_em', now())
    WHERE id = (SELECT id FROM esteira_jobs WHERE status IN ('aguardando', 'agendado') AND (opcoes->>'limpar' = 'pedido'
        OR (opcoes->>'limpar' = 'fazendo' AND (opcoes->>'limpar_em')::timestamptz < now() - interval '30 minutes'))
      ORDER BY updated_at DESC LIMIT 1 FOR UPDATE SKIP LOCKED)
    RETURNING *`));
  return r[0] ?? null;
}

export async function salvarLimpo(id: string, url: string | null) {
  if (url && /^https:\/\//.test(url)) await db().execute(sql`UPDATE esteira_jobs SET plano = COALESCE(plano, '{}'::jsonb) || jsonb_build_object('limpo_url', ${url}::text), opcoes = opcoes - 'limpar' - 'limpar_em' WHERE id = ${id}::uuid`);
  else await db().execute(sql`UPDATE esteira_jobs SET opcoes = opcoes || '{"limpar":"erro"}'::jsonb WHERE id = ${id}::uuid`);
}

/** Guarda quanto tempo o PC levou para editar (para a média e a previsão da fila). */
export async function marcarTempoEdicao(id: string) {
  await db().execute(sql`UPDATE esteira_jobs SET opcoes = COALESCE(opcoes, '{}'::jsonb) || jsonb_build_object('edicao_s', round(extract(epoch FROM now() - worker_em)))
    WHERE id = ${id}::uuid AND worker_em IS NOT NULL`);
}

/** Versões extras do mesmo vídeo (teste de variações): cada uma vira um cartão na aprovação, marcado como variação. */
export async function criarVariacoes(id: string, lista: { saida_url: string; capa_url?: string | null; rotulo: string; titulo_capa?: string }[]) {
  const pai = await obterJob(id);
  if (!pai) return 0;
  let n = 0;
  for (const v of lista.slice(0, 10)) {
    if (!/^https:\/\//.test(String(v.saida_url ?? ""))) continue;
    const plano = { ...((pai.plano ?? {}) as Record<string, unknown>), ...(v.titulo_capa ? { titulo_capa: v.titulo_capa } : {}), capa_layout: null };
    await db().execute(sql`
      INSERT INTO esteira_jobs (account_slug, fluxo, titulo, agendado_para, status, fontes, parent_id, corte, plano, saida_url, capa_url, legenda, revisao, nota_ia, opcoes, avisado)
      VALUES (${pai.account_slug}, ${pai.fluxo}, ${pai.titulo}, ${pai.agendado_para}, 'aguardando', ${JSON.stringify(pai.fontes)}::jsonb, ${pai.parent_id}::uuid, ${JSON.stringify(pai.corte)}::jsonb,
        ${JSON.stringify(plano)}::jsonb, ${v.saida_url}, ${v.capa_url ?? null}, ${pai.legenda}, ${JSON.stringify(pai.revisao)}::jsonb, ${pai.nota_ia},
        ${JSON.stringify({ variacao_de: pai.id, rotulo: String(v.rotulo ?? "").slice(0, 80) })}::jsonb, true)`);
    n++;
  }
  return n;
}

export async function dividirCortes(paiId: string, cortes: { inicio: number; fim: number; titulo: string; motivo?: string; nota?: number; texto?: string }[]) {
  const pai = await obterJob(paiId);
  if (!pai) throw new Error("job não encontrado");
  const cfg = await obterConfig(pai.account_slug);
  const base = pai.agendado_para ? new Date(pai.agendado_para).getTime() : null;
  let i = 0;
  for (const c of cortes) {
    const quando = base ? new Date(base + i * cfg.intervalo_dias * 86400_000).toISOString() : null;
    await db().execute(sql`
      INSERT INTO esteira_jobs (account_slug, fluxo, titulo, agendado_para, status, fontes, parent_id, corte, opcoes)
      VALUES (${pai.account_slug}, 'cortes', ${c.titulo || `${pai.titulo} (${i + 1})`}, ${quando}, ${pai.opcoes?.aprovarCortes ? "corte" : "editar"}, ${JSON.stringify(pai.fontes)}::jsonb, ${pai.id}::uuid,
        ${JSON.stringify({ inicio: c.inicio, fim: c.fim, titulo: c.titulo, motivo: c.motivo ? String(c.motivo).slice(0, 300) : undefined, nota: Number(c.nota) || undefined, texto: c.texto ? String(c.texto).slice(0, 400) : undefined })}::jsonb, ${JSON.stringify(escolhas(pai.opcoes))}::jsonb)`);
    i++;
  }
  await atualizarJob(paiId, { status: "dividido", log: `${cortes.length} cortes criados` });
}

/* ---------- painel / aprovação ---------- */

export async function painel(conta?: string) {
  const r = await db().execute(sql`SELECT * FROM esteira_jobs WHERE status <> 'excluido' ${conta ? sql`AND account_slug = ${conta}` : sql``}
    ORDER BY CASE status WHEN 'aguardando' THEN 0 WHEN 'processando' THEN 1 WHEN 'erro' THEN 2 ELSE 3 END, created_at DESC LIMIT 200`);
  return rows<Job>(r);
}

let colunaContas = false;
/** Coluna com as contas da Vizard escolhidas na aprovação (criada no primeiro uso). */
async function garantirColunaContas() {
  if (colunaContas) return;
  await db().execute(sql`ALTER TABLE esteira_jobs ADD COLUMN IF NOT EXISTS contas jsonb`);
  colunaContas = true;
}

let colunaLegendas = false;
/** Coluna com a legenda de cada rede, como ficou na aprovação (criada no primeiro uso). */
async function garantirColunaLegendas() {
  if (colunaLegendas) return;
  await db().execute(sql`ALTER TABLE esteira_jobs ADD COLUMN IF NOT EXISTS legendas jsonb`);
  colunaLegendas = true;
}
const REDES_LEG = ["instagram", "tiktok", "youtube", "facebook"];
/** Legendas por rede de um vídeo: as editadas na aprovação ou, se não houver, as que a IA escreveu. */
export function legendasDoJob(j: Pick<Job, "plano"> & { legendas?: Record<string, string> | null }) {
  const ia = ((j.plano ?? {}) as { legendas?: Record<string, string> }).legendas ?? {};
  const out: Record<string, string> = {};
  for (const r of REDES_LEG) { const t = (j.legendas?.[r] ?? ia[r] ?? "").trim(); if (t) out[r] = t; }
  return out;
}

export async function aprovar(id: string, d: { agendado_para: string; legenda: string; titulo?: string; contas?: string[]; legendas?: Record<string, string> }) {
  if (d.legendas) {
    await garantirColunaLegendas();
    const limpo = Object.fromEntries(REDES_LEG.map((r) => [r, String(d.legendas![r] ?? "").trim().slice(0, 5000)]).filter(([, t]) => t));
    await db().execute(sql`UPDATE esteira_jobs SET legendas = ${JSON.stringify(limpo)}::jsonb WHERE id = ${id}::uuid`);
  }
  if (d.contas) {
    await garantirColunaContas();
    await db().execute(sql`UPDATE esteira_jobs SET contas = ${JSON.stringify(d.contas)}::jsonb WHERE id = ${id}::uuid`);
  }
  await atualizarJob(id, { status: "agendado", agendado_para: d.agendado_para, legenda: d.legenda, ...(d.titulo ? { titulo: d.titulo } : {}), erro: null });
}

/** Contas padrão de cada fluxo: as do bloco Publicar ou, se nenhuma, as da configuração geral. */
export async function contasPadrao(conta: string) {
  const cfg = await obterConfig(conta);
  const out: Record<string, string[]> = {};
  for (const t of ["cortes", "noticias", "react", "combinar"] as const) {
    const fl = await fluxoResolvido(conta, t).catch(() => null);
    out[t] = fl?.publicar?.contas?.length ? fl.publicar.contas : cfg.contas_vizard;
  }
  return out;
}

/** Depois que o PC entrega: aprovação automática (nota ≥ mínimo) ou espera de aprovação manual. */
export async function aposEntrega(id: string) {
  const j = await obterJob(id);
  if (!j || j.status !== "aguardando") return;
  const fl = await fluxoResolvido(j.account_slug, j.fluxo).catch(() => null);
  if (!fl) return;
  if (fl.aprovacao.modo === "automatica" && (j.nota_ia ?? 0) >= fl.aprovacao.notaMin) {
    const quando = fl.publicar?.quando === "imediato" || !j.agendado_para ? new Date().toISOString() : j.agendado_para;
    await atualizarJob(id, { status: "agendado", agendado_para: quando, avisado: true });
    return;
  }
  if (!fl.aprovacao.avisarWhats) await atualizarJob(id, { avisado: true });
}

/* ---------- publicação (Vizard e Upload-Post) ---------- */

export async function publicarVencidos() {
  const jobs = rows<Job>(await db().execute(sql`
    UPDATE esteira_jobs SET status = 'publicando', updated_at = now()
    WHERE id IN (SELECT id FROM esteira_jobs WHERE status = 'agendado' AND agendado_para <= now() ORDER BY agendado_para LIMIT 5 FOR UPDATE SKIP LOCKED)
    RETURNING *`));
  for (const j of jobs) {
    const cfg = await obterConfig(j.account_slug);
    const fl = await fluxoResolvido(j.account_slug, j.fluxo).catch(() => null);
    const contas = Array.isArray(j.contas) && j.contas.length ? j.contas : fl?.publicar?.contas?.length ? fl.publicar.contas : cfg.contas_vizard;
    const res: Job["vizard"] = { ...(j.vizard ?? {}) };
    if (fl && !fl.publicar) {
      await atualizarJob(j.id, { status: "aprovado_sem_publicar", erro: null });
      continue;
    }
    if (!contas.length) {
      await atualizarJob(j.id, { status: "erro", erro: "Nenhuma conta da Vizard escolhida para essa empresa (Estúdio → Configurar)." });
      continue;
    }
    const agora = () => new Date().toISOString();
    // Upload-Post: um envio por perfil, com todas as redes dele juntas (e a capa)
    const porPerfil: Record<string, string[]> = {};
    const testes: string[] = []; // Reel de teste do Instagram: envio separado, só para o Instagram
    for (const conta of contas) {
      if (!ehUploadPost(conta) || res[conta]?.status === "publicado") continue;
      if (separar(conta).teste) testes.push(conta);
      else (porPerfil[separar(conta).perfil] ??= []).push(conta);
    }
    for (const [perfil, ids] of Object.entries(porPerfil)) {
      try {
        const { requestId } = await publicarUploadPost({
          perfil, redes: ids.map((i) => separar(i).rede), videoUrl: j.saida_url!, titulo: j.titulo, legenda: j.legenda ?? "",
          capaUrl: j.capa_url, legendas: legendasDoJob(j), requestId: `${j.id.slice(0, 8)}-${perfil}-${Date.now()}`,
        });
        for (const i of ids) res[i] = { status: "enviado", req: requestId, em: agora() };
      } catch (e) {
        for (const i of ids) res[i] = { status: "erro", erro: e instanceof Error ? e.message : String(e), em: agora() };
      }
    }
    for (const id of testes) {
      const { perfil } = separar(id);
      // se o Reel normal também vai para a mesma conta, o teste não é compartilhado sozinho com os seguidores (evita post repetido)
      const comNormal = contas.includes(id.slice(0, -SUFIXO_TESTE.length));
      try {
        const { requestId } = await publicarUploadPost({
          perfil, redes: ["instagram"], videoUrl: j.saida_url!, titulo: j.titulo, legenda: j.legenda ?? "",
          capaUrl: j.capa_url, legendas: legendasDoJob(j), requestId: `${j.id.slice(0, 8)}-${perfil}-t-${Date.now()}`, reelTeste: comNormal ? "manual" : "auto",
        });
        res[id] = { status: "enviado", req: requestId, em: agora() };
      } catch (e) {
        res[id] = { status: "erro", erro: e instanceof Error ? e.message : String(e), em: agora() };
      }
    }
    for (const conta of contas) {
      if (ehUploadPost(conta) || res[conta]?.status === "publicado") continue;
      try {
        await publicarVizard({ videoUrl: j.saida_url!, socialAccountId: conta, post: j.legenda ?? "", title: j.titulo.slice(0, 95) });
        res[conta] = { status: "publicado", em: agora() };
      } catch (e) {
        res[conta] = { status: "erro", erro: e instanceof Error ? e.message : String(e), em: agora() };
      }
    }
    await gravarResultado(j.id, res);
  }
  return jobs.length;
}

/** Salva o resultado por conta. Enquanto alguma conta do Upload-Post estiver processando, o vídeo fica "publicando". */
async function gravarResultado(id: string, res: Job["vizard"]) {
  const vals = Object.values(res);
  const erros = vals.filter((x) => x.status === "erro");
  const status = vals.some((x) => x.status === "enviado") ? "publicando" : erros.length ? "erro" : "publicado";
  await db().execute(sql`UPDATE esteira_jobs SET vizard = ${JSON.stringify(res)}::jsonb, status = ${status},
    erro = ${erros.length ? erros.map((x) => x.erro).join(" | ").slice(0, 500) : null}, avisado = ${status === "erro" ? false : true}, updated_at = now() WHERE id = ${id}::uuid`);
}

/** Confere no Upload-Post os envios que ainda estão processando (roda junto com o robô, a cada ~3 min). */
export async function conferirUploadPost() {
  const jobs = rows<Job>(await db().execute(sql`
    SELECT * FROM esteira_jobs WHERE status = 'publicando' AND vizard::text LIKE '%"enviado"%' AND updated_at < now() - interval '1 minute'
    ORDER BY updated_at LIMIT 10`));
  for (const j of jobs) {
    const res: Job["vizard"] = { ...(j.vizard ?? {}) };
    const reqs = [...new Set(Object.values(res).filter((x) => x.status === "enviado" && x.req).map((x) => x.req!))];
    for (const req of reqs) {
      try {
        const st = await statusUploadPost(req);
        for (const [conta, v] of Object.entries(res)) {
          if (v.req !== req || v.status !== "enviado") continue;
          const r = st.redes.find((x) => x.rede === separar(conta).rede) ?? st.redes.find((x) => x.rede === "*");
          if (r && r.status !== "enviado") res[conta] = { ...v, status: r.status, erro: r.erro, url: r.url, em: new Date().toISOString() };
          else if (!r && st.final) res[conta] = { ...v, status: "erro", erro: "o Upload-Post não devolveu resultado dessa rede", em: new Date().toISOString() };
        }
      } catch { /* tenta de novo na próxima rodada */ }
    }
    await gravarResultado(j.id, res);
  }
  return jobs.length;
}

/** Avisos para o WhatsApp (o robô da VPS busca e envia): vídeos aguardando aprovação e erros de publicação. */
export async function avisosPendentes() {
  const r = rows<Pick<Job, "id" | "account_slug" | "titulo" | "status" | "erro" | "nota_ia">>(await db().execute(sql`
    UPDATE esteira_jobs SET avisado = true WHERE id IN (SELECT id FROM esteira_jobs WHERE avisado = false AND status IN ('aguardando','erro') LIMIT 10)
    RETURNING id, account_slug, titulo, status, erro, nota_ia`));
  const base = process.env.FAROL_URL ?? "https://empresastanaka.vercel.app";
  return r.map((j) =>
    j.status === "aguardando"
      ? `🎬 Vídeo esperando sua aprovação (${j.account_slug.toUpperCase()}): "${j.titulo}"${j.nota_ia != null ? ` — nota da IA ${j.nota_ia}` : ""}\n${base}/estudio?job=${j.id}`
      : `⚠️ Erro na esteira de vídeos (${j.account_slug.toUpperCase()}): "${j.titulo}" — ${j.erro ?? "erro"}\n${base}/estudio?job=${j.id}`,
  );
}
