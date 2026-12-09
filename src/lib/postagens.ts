import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";

/* Postagens no Instagram: a plataforma guarda a fila; o robô da VPS publica. Tabelas criadas à mão no Neon
   (social_accounts, social_posts) — SQL direto para não mexer no schema.ts da frente Plataforma. */

export type Midia = { url: string; tipo: "imagem" | "video"; nome: string };
export type Conta = { slug: string; nome: string; ig_user: string | null; status: "ativo" | "pendente" };
export type Post = {
  id: string;
  account_slug: string;
  conta: string;
  formato: string;
  legenda: string | null;
  legenda_aprovada: boolean;
  legenda_por: string | null;
  agendado_para: string | null;
  status: string;
  media: Midia[];
  permalink: string | null;
  erro: string | null;
  origem: string;
  titulo: string | null;
  publicado_em: string | null;
  redes: string[];
  redes_status: Record<string, { status: string; link?: string | null; erro?: string | null }>;
  created_at: string;
};

const rows = <T,>(r: unknown) => ((r as { rows?: unknown[] }).rows ?? (r as unknown[])) as T[];

export async function listarContas() {
  return rows<Conta>(await getDb().execute(sql`SELECT slug, nome, ig_user, status FROM social_accounts ORDER BY ordem, nome`));
}

export async function listarPosts() {
  return rows<Post>(
    await getDb().execute(sql`
      SELECT p.*, a.nome AS conta FROM social_posts p JOIN social_accounts a ON a.slug = p.account_slug
      WHERE p.status <> 'excluido' AND (p.agendado_para IS NULL OR p.agendado_para > now() - interval '30 days' OR p.status IN ('rascunho','agendado','publicando'))
      ORDER BY COALESCE(p.agendado_para, p.created_at) DESC LIMIT 200`),
  );
}

export async function obterPost(id: string) {
  const r = rows<Post>(await getDb().execute(sql`SELECT p.*, a.nome AS conta FROM social_posts p JOIN social_accounts a ON a.slug = p.account_slug WHERE p.id = ${id}::uuid`));
  return r[0] ?? null;
}

export async function contaAtiva(slug: string) {
  const r = rows<Conta>(await getDb().execute(sql`SELECT slug, nome, ig_user, status FROM social_accounts WHERE slug = ${slug}`));
  return r[0] ?? null;
}

export function validarParaAgendar(p: { redes?: string[]; account_status?: string; media: Midia[]; formato: string; legenda: string | null; legenda_aprovada: boolean; agendado_para: string | null }) {
  if ((p.redes ?? ["instagram"]).includes("instagram") && p.account_status !== "ativo") return "Esta conta ainda está pendente: o Instagram dela não foi liberado para postar.";
  if (!p.media.length) return "Envie pelo menos uma arte ou vídeo.";
  if (p.media.length > 10) return "No máximo 10 mídias (carrossel).";
  if (p.formato !== "story" && (!p.legenda?.trim() || !p.legenda_aprovada)) return "A legenda precisa estar escrita e validada por você.";
  if (!p.agendado_para || Number.isNaN(Date.parse(p.agendado_para))) return "Escolha a data e a hora.";
  return null;
}

export async function criarPost(d: { account_slug: string; formato: string; legenda: string | null; legenda_aprovada: boolean; legenda_por: string | null; agendado_para: string | null; status: string; media: Midia[]; titulo: string | null; origem?: string; permalink?: string | null; redes?: string[]; tiktok_opts?: unknown }) {
  const r = rows<{ id: string }>(
    await getDb().execute(sql`
      INSERT INTO social_posts (account_slug, formato, legenda, legenda_aprovada, legenda_por, agendado_para, status, media, titulo, origem, permalink, redes, tiktok_opts)
      VALUES (${d.account_slug}, ${d.formato}, ${d.legenda}, ${d.legenda_aprovada}, ${d.legenda_por}, ${d.agendado_para}::timestamptz, ${d.status}, ${JSON.stringify(d.media)}::jsonb, ${d.titulo}, ${d.origem ?? "plataforma"}, ${d.permalink ?? null}, ${`{${(d.redes?.length ? d.redes : ["instagram"]).join(",")}}`}::text[], ${d.tiktok_opts ? JSON.stringify(d.tiktok_opts) : null}::jsonb)
      RETURNING id`),
  );
  return r[0].id;
}

export async function atualizarPost(id: string, d: Partial<{ formato: string; legenda: string | null; legenda_aprovada: boolean; legenda_por: string | null; agendado_para: string | null; status: string; media: Midia[]; titulo: string | null; permalink: string | null; erro: string | null; publicado_em: string | null }>) {
  const db = getDb();
  const sets = [] as ReturnType<typeof sql>[];
  if (d.formato !== undefined) sets.push(sql`formato = ${d.formato}`);
  if (d.legenda !== undefined) sets.push(sql`legenda = ${d.legenda}`);
  if (d.legenda_aprovada !== undefined) sets.push(sql`legenda_aprovada = ${d.legenda_aprovada}`);
  if (d.legenda_por !== undefined) sets.push(sql`legenda_por = ${d.legenda_por}`);
  if (d.agendado_para !== undefined) sets.push(sql`agendado_para = ${d.agendado_para}::timestamptz`);
  if (d.status !== undefined) sets.push(sql`status = ${d.status}`);
  if (d.media !== undefined) sets.push(sql`media = ${JSON.stringify(d.media)}::jsonb`);
  if (d.titulo !== undefined) sets.push(sql`titulo = ${d.titulo}`);
  if (d.permalink !== undefined) sets.push(sql`permalink = ${d.permalink}`);
  if (d.erro !== undefined) sets.push(sql`erro = ${d.erro}`);
  if (d.publicado_em !== undefined) sets.push(sql`publicado_em = ${d.publicado_em}::timestamptz`);
  if (!sets.length) return;
  await db.execute(sql`UPDATE social_posts SET ${sql.join(sets, sql`, `)}, updated_at = now() WHERE id = ${id}::uuid`);
}

/** Robô da VPS: pega (e trava) os posts que já venceram */
export async function reivindicarVencidos(limite = 3) {
  return rows<Post & { ig_user: string | null }>(
    await getDb().execute(sql`
      UPDATE social_posts p SET status = 'publicando', updated_at = now()
      FROM social_accounts a
      WHERE a.slug = p.account_slug AND p.id IN (
        SELECT id FROM social_posts WHERE status = 'agendado' AND origem = 'plataforma' AND 'instagram' = ANY(redes) AND agendado_para <= now() ORDER BY agendado_para LIMIT ${limite} FOR UPDATE SKIP LOCKED)
      RETURNING p.*, a.nome AS conta, a.ig_user`),
  );
}
