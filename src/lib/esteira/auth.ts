import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { safeEqual } from "@/lib/auth";

/** O worker do PC se identifica com um token (header x-worker-token). O token é gerado no Estúdio e só o hash fica no banco. */
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export async function workerAutorizado(token: string | null | undefined) {
  if (!token) return false;
  const env = process.env.ESTEIRA_WORKER_TOKEN;
  if (env && safeEqual(token, env)) return true;
  const r = await getDb().execute(sql`UPDATE esteira_tokens SET usado_em = now() WHERE hash = ${hash(token)} RETURNING hash`);
  const linhas = ((r as unknown as { rows?: unknown[] }).rows ?? []) as unknown[];
  return linhas.length > 0;
}

/** Gera um token novo (mostrado uma única vez na tela) e apaga os antigos. */
export async function novoTokenWorker(nome = "PC do Tanaka") {
  const token = `fw_${randomBytes(24).toString("base64url")}`;
  await getDb().execute(sql`DELETE FROM esteira_tokens`);
  await getDb().execute(sql`INSERT INTO esteira_tokens (hash, nome) VALUES (${hash(token)}, ${nome})`);
  return token;
}

/** O editor novo diz a versão a cada consulta; o antigo não diz nada (fica como estava: nulo). */
export async function registrarVersaoWorker(v: string | null) {
  await getDb().execute(sql`UPDATE esteira_tokens SET versao = ${v} WHERE versao IS DISTINCT FROM ${v}`).catch(() => {});
}

export async function statusWorker() {
  const r = await getDb().execute(sql`SELECT nome, criado_em, usado_em, versao FROM esteira_tokens ORDER BY usado_em DESC NULLS LAST, criado_em DESC LIMIT 1`);
  return ((((r as unknown as { rows?: unknown[] }).rows ?? []) as { nome: string; criado_em: string; usado_em: string | null; versao: string | null }[])[0]) ?? null;
}
