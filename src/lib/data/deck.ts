import "server-only";
import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { BrandSlug } from "@/lib/brands";
import { mergeDeck } from "@/lib/deck";

export async function getDeck(companyId: number, slug: BrandSlug) {
  const row = await getDb().query.companyPresentations.findFirst({ where: eq(schema.companyPresentations.companyId, companyId) });
  return { content: mergeDeck(slug, row), lastProspectName: row?.lastProspectName ?? "", saved: !!row, updatedAt: row?.updatedAt ?? null };
}

/** Indicadores reais para o slide de números (ignora dados de demonstração) */
export async function getDeckLiveNumbers(companyId: number) {
  const res = await getDb().execute(sql`
    SELECT
      (SELECT COUNT(*)::int FROM clients WHERE company_id = ${companyId} AND contract_status = 'ativo' AND NOT is_demo) AS ativos,
      (SELECT COUNT(*)::int FROM clients WHERE company_id = ${companyId} AND contract_status = 'finalizado' AND NOT is_demo)
        + (SELECT COUNT(*)::int FROM contracts_payments WHERE company_id = ${companyId} AND kind = 'avulso' AND status = 'pago' AND NOT is_demo) AS finalizados
  `);
  const r = (res.rows[0] ?? {}) as { ativos?: number; finalizados?: number };
  return { ativos: Number(r.ativos ?? 0), finalizados: Number(r.finalizados ?? 0) };
}
