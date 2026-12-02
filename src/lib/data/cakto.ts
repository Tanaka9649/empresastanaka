import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { addDays, addMonths, currentMonth, monthBounds, todayISO } from "@/lib/format";
import type { Period } from "@/lib/period";

type Row = Record<string, unknown>;
const n = (v: unknown) => (v == null ? 0 : Number(v));
const LOCAL = sql`(sold_at AT TIME ZONE 'America/Sao_Paulo')::date`;

/** Assinaturas ativas = clientes com assinatura/renovação aprovada nos últimos 35 dias; MRR = último valor pago de cada um */
export async function getCaktoSubscriptions(companyId: number) {
  const since = addDays(todayISO(), -35);
  const r = await getDb().execute(sql`
    SELECT COUNT(*)::int AS subs, COALESCE(SUM(amount),0)::float8 AS mrr FROM (
      SELECT DISTINCT ON (lower(coalesce(customer_email, customer_name, cakto_id))) amount
      FROM cakto_sales
      WHERE company_id = ${companyId} AND status = 'aprovada' AND sale_type IN ('assinatura','renovacao') AND ${LOCAL} >= ${since}
      ORDER BY lower(coalesce(customer_email, customer_name, cakto_id)), sold_at DESC
    ) s`);
  const row = (r.rows[0] ?? {}) as Row;
  return { subs: n(row.subs), mrr: n(row.mrr) };
}

export async function getCaktoReport(companyId: number, p: Period) {
  const db = getDb();
  const { start, end } = monthBounds(currentMonth());
  const first = `${addMonths(currentMonth(), -11)}-01`;
  const [tot, per, prev, products, monthly, recent, subs] = await Promise.all([
    db.execute(sql`
      SELECT COUNT(*) FILTER (WHERE status='aprovada')::int AS sales, COALESCE(SUM(amount) FILTER (WHERE status='aprovada'),0)::float8 AS gross,
             COALESCE(SUM(amount) FILTER (WHERE status='aprovada' AND ${LOCAL} BETWEEN ${start} AND ${end}),0)::float8 AS gross_month,
             COUNT(*) FILTER (WHERE status='aprovada' AND ${LOCAL} BETWEEN ${start} AND ${end})::int AS sales_month
      FROM cakto_sales WHERE company_id = ${companyId}`),
    db.execute(sql`
      SELECT COUNT(*) FILTER (WHERE status='aprovada')::int AS sales,
             COALESCE(SUM(amount) FILTER (WHERE status='aprovada'),0)::float8 AS gross,
             COALESCE(SUM(net_amount) FILTER (WHERE status='aprovada'),0)::float8 AS net,
             COUNT(*) FILTER (WHERE status IN ('reembolsada','chargeback'))::int AS refunds,
             COALESCE(SUM(amount) FILTER (WHERE status IN ('reembolsada','chargeback')),0)::float8 AS refunded
      FROM cakto_sales WHERE company_id = ${companyId} AND ${LOCAL} BETWEEN ${p.from} AND ${p.to}`),
    db.execute(sql`
      SELECT COUNT(*) FILTER (WHERE status='aprovada')::int AS sales, COALESCE(SUM(amount) FILTER (WHERE status='aprovada'),0)::float8 AS gross
      FROM cakto_sales WHERE company_id = ${companyId} AND ${LOCAL} BETWEEN ${p.prevFrom} AND ${p.prevTo}`),
    db.execute(sql`
      SELECT COALESCE(product_name,'Sem nome') AS name, COUNT(*) FILTER (WHERE status='aprovada')::int AS sales,
             COALESCE(SUM(amount) FILTER (WHERE status='aprovada'),0)::float8 AS gross,
             COUNT(*) FILTER (WHERE status IN ('reembolsada','chargeback'))::int AS refunds
      FROM cakto_sales WHERE company_id = ${companyId} AND ${LOCAL} BETWEEN ${p.from} AND ${p.to}
      GROUP BY 1 ORDER BY 3 DESC LIMIT 12`),
    db.execute(sql`
      SELECT to_char(${LOCAL},'YYYY-MM') AS month, COUNT(*) FILTER (WHERE status='aprovada')::int AS sales,
             COALESCE(SUM(amount) FILTER (WHERE status='aprovada'),0)::float8 AS gross
      FROM cakto_sales WHERE company_id = ${companyId} AND ${LOCAL} >= ${first} GROUP BY 1`),
    db.execute(sql`
      SELECT id, product_name, customer_name, amount::float8 AS amount, status, sale_type, payment_method, sold_at
      FROM cakto_sales WHERE company_id = ${companyId} ORDER BY sold_at DESC LIMIT 10`),
    getCaktoSubscriptions(companyId),
  ]);
  const t = (tot.rows[0] ?? {}) as Row;
  const c = (per.rows[0] ?? {}) as Row;
  const pv = (prev.rows[0] ?? {}) as Row;
  const months: { month: string; sales: number; gross: number }[] = [];
  for (let i = 11; i >= 0; i--) {
    const m = addMonths(currentMonth(), -i);
    const r = (monthly.rows as Row[]).find((x) => x.month === m);
    months.push({ month: m, sales: n(r?.sales), gross: n(r?.gross) });
  }
  const sales = n(c.sales);
  const refunds = n(c.refunds);
  return {
    total: { sales: n(t.sales), gross: n(t.gross), grossMonth: n(t.gross_month), salesMonth: n(t.sales_month) },
    period: {
      sales,
      gross: n(c.gross),
      net: n(c.net),
      refunds,
      refunded: n(c.refunded),
      refundRate: sales + refunds ? refunds / (sales + refunds) : null,
      ticket: sales ? n(c.gross) / sales : null,
    },
    previous: { sales: n(pv.sales), gross: n(pv.gross), ticket: n(pv.sales) ? n(pv.gross) / n(pv.sales) : null },
    products: (products.rows as Row[]).map((r) => ({ name: String(r.name), sales: n(r.sales), gross: n(r.gross), refunds: n(r.refunds) })),
    months,
    recent: (recent.rows as Row[]).map((r) => ({
      id: String(r.id),
      product: (r.product_name as string) ?? "—",
      customer: (r.customer_name as string) ?? "—",
      amount: n(r.amount),
      status: String(r.status),
      type: String(r.sale_type),
      method: (r.payment_method as string) ?? null,
      soldAt: r.sold_at instanceof Date ? r.sold_at.toISOString() : String(r.sold_at),
    })),
    subs,
  };
}
