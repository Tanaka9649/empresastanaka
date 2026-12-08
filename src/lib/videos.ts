import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";

/* Editor automático de vídeos: a plataforma guarda fila, referências, kit e memória da marca;
   o robô da VPS edita no PC do Tanaka (Tailscale) e devolve o resultado. Tabelas criadas à mão no Neon. */

export type Arquivo = { url: string; nome: string };
export type Opcoes = { silencios?: boolean; legenda?: boolean; vertical?: boolean; logo?: boolean; cta?: boolean; vinheta?: boolean; trilha?: boolean };
export type Job = {
  id: string; account_slug: string; conta: string; status: string; entrada: Arquivo; opcoes: Opcoes; instrucao: string | null;
  saida: Arquivo[]; erro: string | null; parent_id: string | null; log: string | null; created_at: string; updated_at: string;
};
export type Ref = { id: string; account_slug: string; url: string; nome: string | null; nota: string | null; analise: string | null; status: string; created_at: string };
export type Marca = { account_slug: string; logo_url: string | null; cores: string | null; cta_texto: string | null; manual: string | null };
export type Nota = { id: string; account_slug: string; origem: string; texto: string; created_at: string };

const rows = <T,>(r: unknown) => ((r as { rows?: unknown[] }).rows ?? (r as unknown[])) as T[];
const db = () => getDb();

export async function painelVideos() {
  const [jobs, refs, marcas, notas] = await Promise.all([
    db().execute(sql`SELECT j.*, a.nome AS conta FROM video_jobs j JOIN social_accounts a ON a.slug = j.account_slug WHERE j.status <> 'excluido' ORDER BY j.created_at DESC LIMIT 100`),
    db().execute(sql`SELECT * FROM video_refs WHERE status <> 'excluido' ORDER BY created_at DESC LIMIT 200`),
    db().execute(sql`SELECT account_slug, logo_url, cores, cta_texto, manual FROM video_brand`),
    db().execute(sql`SELECT id, account_slug, origem, texto, created_at FROM video_notes ORDER BY created_at DESC LIMIT 300`),
  ]);
  return { jobs: rows<Job>(jobs), refs: rows<Ref>(refs), marcas: rows<Marca>(marcas), notas: rows<Nota>(notas) };
}

export async function nota(conta: string, origem: string, texto: string | null | undefined, jobId?: string | null) {
  const t = texto?.trim();
  if (!t) return;
  await db().execute(sql`INSERT INTO video_notes (account_slug, origem, texto, job_id) VALUES (${conta}, ${origem}, ${t.slice(0, 2000)}, ${jobId ?? null}::uuid)`);
}

export async function criarJob(d: { conta: string; entrada: Arquivo; opcoes: Opcoes; instrucao: string | null; parent_id?: string | null }) {
  const r = rows<{ id: string }>(
    await db().execute(sql`INSERT INTO video_jobs (account_slug, entrada, opcoes, instrucao, parent_id)
      VALUES (${d.conta}, ${JSON.stringify(d.entrada)}::jsonb, ${JSON.stringify(d.opcoes)}::jsonb, ${d.instrucao}, ${d.parent_id ?? null}::uuid) RETURNING id`),
  );
  await nota(d.conta, d.parent_id ? "refazer" : "instrucao", d.instrucao, r[0].id);
  return r[0].id;
}

export async function obterJob(id: string) {
  return rows<Job>(await db().execute(sql`SELECT j.*, a.nome AS conta FROM video_jobs j JOIN social_accounts a ON a.slug = j.account_slug WHERE j.id = ${id}::uuid`))[0] ?? null;
}

export async function mudarJob(id: string, d: { status?: string; saida?: Arquivo[]; erro?: string | null; log?: string | null }) {
  const s = [] as ReturnType<typeof sql>[];
  if (d.status !== undefined) s.push(sql`status = ${d.status}`);
  if (d.saida !== undefined) s.push(sql`saida = ${JSON.stringify(d.saida)}::jsonb`);
  if (d.erro !== undefined) s.push(sql`erro = ${d.erro}`);
  if (d.log !== undefined) s.push(sql`log = ${d.log}`);
  if (!s.length) return;
  await db().execute(sql`UPDATE video_jobs SET ${sql.join(s, sql`, `)}, updated_at = now() WHERE id = ${id}::uuid`);
}

export async function criarRef(conta: string, url: string, nome: string | null, notaTxt: string | null) {
  await db().execute(sql`INSERT INTO video_refs (account_slug, url, nome, nota) VALUES (${conta}, ${url}, ${nome}, ${notaTxt})`);
  await nota(conta, "referencia", notaTxt);
}

export async function salvarMarca(conta: string, d: { logo_url?: string | null; cores?: string | null; cta_texto?: string | null; manual?: string | null }, origem = "tanaka") {
  await db().execute(sql`
    INSERT INTO video_brand (account_slug, logo_url, cores, cta_texto, manual) VALUES (${conta}, ${d.logo_url ?? null}, ${d.cores ?? null}, ${d.cta_texto ?? null}, ${d.manual ?? null})
    ON CONFLICT (account_slug) DO UPDATE SET
      logo_url = COALESCE(${d.logo_url ?? null}, video_brand.logo_url),
      cores = COALESCE(${d.cores ?? null}, video_brand.cores),
      cta_texto = COALESCE(${d.cta_texto ?? null}, video_brand.cta_texto),
      manual = COALESCE(${d.manual ?? null}, video_brand.manual),
      updated_at = now()`);
  if (d.manual && origem === "tanaka") await nota(conta, "manual_editado", "O Tanaka editou o manual de edição à mão.");
}

/** Robô: pega 1 job da fila e devolve tudo que ele precisa para editar no estilo da marca */
export async function reivindicarJob() {
  const j = rows<Job>(
    await db().execute(sql`UPDATE video_jobs SET status = 'editando', updated_at = now()
      WHERE id = (SELECT id FROM video_jobs WHERE status = 'na_fila' ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING *`),
  )[0];
  if (!j) return null;
  const [marca, refs, notas] = await Promise.all([
    db().execute(sql`SELECT * FROM video_brand WHERE account_slug = ${j.account_slug}`),
    db().execute(sql`SELECT nome, nota, analise FROM video_refs WHERE account_slug = ${j.account_slug} AND status = 'analisado' ORDER BY created_at DESC LIMIT 10`),
    db().execute(sql`SELECT origem, texto, created_at FROM video_notes WHERE account_slug = ${j.account_slug} ORDER BY created_at DESC LIMIT 40`),
  ]);
  return { job: j, marca: rows<Marca>(marca)[0] ?? null, referencias: rows<Ref>(refs), notas: rows<Nota>(notas) };
}

export async function refsPendentes() {
  return rows<Ref>(await db().execute(sql`SELECT * FROM video_refs WHERE status = 'pendente' ORDER BY created_at LIMIT 3`));
}

export async function salvarAnaliseRef(id: string, analise: string) {
  await db().execute(sql`UPDATE video_refs SET analise = ${analise.slice(0, 4000)}, status = 'analisado' WHERE id = ${id}::uuid`);
}

export async function excluirRef(id: string) {
  await db().execute(sql`UPDATE video_refs SET status = 'excluido' WHERE id = ${id}::uuid`);
}
