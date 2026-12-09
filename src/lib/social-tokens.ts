import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";

/** Tokens OAuth por rede/conta (TikTok, YouTube…). Tabela criada à mão no Neon. */
export async function salvarToken(d: { rede: string; conta_id: string; nome?: string | null; access_token: string; refresh_token?: string | null; expira_em?: Date | null; escopos?: string | null; account_slug?: string | null }) {
  await getDb().execute(sql`
    INSERT INTO social_tokens (rede, conta_id, nome, access_token, refresh_token, expira_em, escopos, account_slug, updated_at)
    VALUES (${d.rede}, ${d.conta_id}, ${d.nome ?? null}, ${d.access_token}, ${d.refresh_token ?? null}, ${d.expira_em ? d.expira_em.toISOString() : null}::timestamptz, ${d.escopos ?? null}, ${d.account_slug ?? null}, now())
    ON CONFLICT (rede, conta_id) DO UPDATE SET nome = EXCLUDED.nome, access_token = EXCLUDED.access_token,
      refresh_token = COALESCE(EXCLUDED.refresh_token, social_tokens.refresh_token), expira_em = EXCLUDED.expira_em,
      escopos = EXCLUDED.escopos, account_slug = COALESCE(EXCLUDED.account_slug, social_tokens.account_slug), updated_at = now()`);
}
