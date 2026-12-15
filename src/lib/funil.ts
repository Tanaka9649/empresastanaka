import "server-only";
import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";

/* Funil de postagem (guia CP): 8 etapas, peças por etapa, link rastreado que abre o WhatsApp com a frase do gatilho. */
export { ETAPAS, CHECKLIST } from "./funil-dados";

export type Peca = { id: string; account_slug: string; etapa: number; titulo: string; formato: string; status: string; link_post: string | null; codigo: string; cliques: number; ramo: string | null; created_at: string };
export type FunilConfig = { account_slug: string; whatsapp: string | null; frase: string | null; palavra: string | null; checklist: Record<string, { nota?: number; corrigir?: string }> };

const rows = <T,>(r: unknown) => (((r as { rows?: unknown[] }).rows ?? []) as T[]);
const db = () => getDb();

export async function obterFunil(conta: string) {
  const cfg = rows<FunilConfig>(await db().execute(sql`SELECT * FROM funil_config WHERE account_slug = ${conta}`))[0] ?? { account_slug: conta, whatsapp: null, frase: null, palavra: null, checklist: {} };
  const pecas = rows<Peca>(await db().execute(sql`SELECT * FROM funil_pecas WHERE account_slug = ${conta} ORDER BY etapa, created_at`));
  return { cfg, pecas };
}

export async function salvarConfigFunil(conta: string, d: { whatsapp?: string; frase?: string; palavra?: string; checklist?: FunilConfig["checklist"] }) {
  const atual = (await obterFunil(conta)).cfg;
  const w = d.whatsapp !== undefined ? d.whatsapp.replace(/\D/g, "") || null : atual.whatsapp;
  await db().execute(sql`
    INSERT INTO funil_config (account_slug, whatsapp, frase, palavra, checklist) VALUES (${conta}, ${w}, ${d.frase ?? atual.frase}, ${d.palavra ?? atual.palavra}, ${JSON.stringify(d.checklist ?? atual.checklist)}::jsonb)
    ON CONFLICT (account_slug) DO UPDATE SET whatsapp = EXCLUDED.whatsapp, frase = EXCLUDED.frase, palavra = EXCLUDED.palavra, checklist = EXCLUDED.checklist, updated_at = now()`);
}

export async function criarPeca(conta: string, d: { etapa: number; titulo: string; formato: string; ramo?: string | null }) {
  const codigo = randomBytes(4).toString("base64url").replace(/[-_]/g, "x").slice(0, 6).toLowerCase();
  await db().execute(sql`INSERT INTO funil_pecas (account_slug, etapa, titulo, formato, ramo, codigo) VALUES (${conta}, ${d.etapa}, ${d.titulo}, ${d.formato}, ${d.ramo ?? null}, ${codigo})`);
}

export async function atualizarPeca(id: string, d: { status?: string; link_post?: string | null; titulo?: string; ramo?: string | null }) {
  const s: ReturnType<typeof sql>[] = [];
  if (d.status !== undefined) s.push(sql`status = ${d.status}`);
  if (d.link_post !== undefined) s.push(sql`link_post = ${d.link_post}`);
  if (d.titulo !== undefined) s.push(sql`titulo = ${d.titulo}`);
  if (d.ramo !== undefined) s.push(sql`ramo = ${d.ramo}`);
  if (s.length) await db().execute(sql`UPDATE funil_pecas SET ${sql.join(s, sql`, `)}, updated_at = now() WHERE id = ${id}::uuid`);
}

export async function excluirPeca(id: string) {
  await db().execute(sql`DELETE FROM funil_pecas WHERE id = ${id}::uuid`);
}

/** Clique no link da peça: conta e devolve o destino do WhatsApp. */
export async function registrarClique(codigo: string) {
  const r = rows<{ account_slug: string }>(await db().execute(sql`UPDATE funil_pecas SET cliques = cliques + 1 WHERE codigo = ${codigo} RETURNING account_slug`))[0];
  if (!r) return null;
  const cfg = (await obterFunil(r.account_slug)).cfg;
  if (!cfg.whatsapp) return null;
  return `https://wa.me/${cfg.whatsapp}?text=${encodeURIComponent(cfg.frase ?? "")}`;
}
