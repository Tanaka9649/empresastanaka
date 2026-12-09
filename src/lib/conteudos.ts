import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";

/* Kanban de conteúdos (estilo Trello). Tabela content_cards criada à mão no Neon. */
export const COLUNAS = ["ideia", "roteiro", "gravar", "editar", "aprovar", "agendado", "publicado"] as const;
export type Card = {
  id: string; account_slug: string | null; titulo: string; roteiro: string | null; redes: string[]; formato: string; status: string;
  prioridade: string; prazo: string | null; ref_url: string | null; video_url: string | null; post_url: string | null; ator: string | null; objetivo: string | null; tags: string[]; position: number; created_at: string; updated_at: string;
};
const rows = <T,>(r: unknown) => ((r as { rows?: unknown[] }).rows ?? (r as unknown[])) as T[];

export async function listarCards() {
  return rows<Card>(await getDb().execute(sql`SELECT *, prazo::text AS prazo FROM content_cards WHERE status <> 'arquivado' ORDER BY position, created_at`));
}

export async function obterCard(id: string) {
  return rows<Card>(await getDb().execute(sql`SELECT *, prazo::text AS prazo FROM content_cards WHERE id = ${id}::uuid`))[0] ?? null;
}

const arr = (v: unknown) => `{${(Array.isArray(v) ? v : []).map((x) => `"${String(x).replace(/["\\{},]/g, "")}"`).join(",")}}`;

export async function criarCard(d: Partial<Card> & { titulo: string }) {
  const status = COLUNAS.includes(d.status as (typeof COLUNAS)[number]) ? d.status! : "ideia";
  const r = rows<{ id: string }>(
    await getDb().execute(sql`
      INSERT INTO content_cards (account_slug, titulo, roteiro, redes, formato, status, prioridade, prazo, ref_url, video_url, tags, position)
      VALUES (${d.account_slug ?? null}, ${d.titulo.slice(0, 200)}, ${d.roteiro ?? null}, ${arr(d.redes)}::text[], ${d.formato ?? "reels"}, ${status},
        ${d.prioridade ?? "normal"}, ${d.prazo || null}::date, ${d.ref_url ?? null}, ${d.video_url ?? null}, ${arr(d.tags)}::text[],
        COALESCE((SELECT max(position) FROM content_cards WHERE status = ${status}), 0) + 1)
      RETURNING id`),
  );
  return r[0].id;
}

export async function atualizarCard(id: string, d: Partial<Card>) {
  const s = [] as ReturnType<typeof sql>[];
  if (d.account_slug !== undefined) s.push(sql`account_slug = ${d.account_slug}`);
  if (d.titulo !== undefined) s.push(sql`titulo = ${d.titulo.slice(0, 200)}`);
  if (d.roteiro !== undefined) s.push(sql`roteiro = ${d.roteiro}`);
  if (d.redes !== undefined) s.push(sql`redes = ${arr(d.redes)}::text[]`);
  if (d.formato !== undefined) s.push(sql`formato = ${d.formato}`);
  if (d.status !== undefined) s.push(sql`status = ${d.status}`);
  if (d.prioridade !== undefined) s.push(sql`prioridade = ${d.prioridade}`);
  if (d.prazo !== undefined) s.push(sql`prazo = ${d.prazo || null}::date`);
  if (d.ref_url !== undefined) s.push(sql`ref_url = ${d.ref_url}`);
  if (d.video_url !== undefined) s.push(sql`video_url = ${d.video_url}`);
  if (d.post_url !== undefined) s.push(sql`post_url = ${d.post_url}`);
  if (d.ator !== undefined) s.push(sql`ator = ${d.ator}`);
  if (d.objetivo !== undefined) s.push(sql`objetivo = ${d.objetivo}`);
  if (d.tags !== undefined) s.push(sql`tags = ${arr(d.tags)}::text[]`);
  if (d.position !== undefined) s.push(sql`position = ${d.position}`);
  if (!s.length) return;
  await getDb().execute(sql`UPDATE content_cards SET ${sql.join(s, sql`, `)}, updated_at = now() WHERE id = ${id}::uuid`);
}
