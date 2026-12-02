import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { addMonths, currentMonth } from "@/lib/format";
import { eachDay, type Period } from "@/lib/period";

type Row = Record<string, unknown>;
const n = (v: unknown) => (v == null ? 0 : Number(v));
const VALID = sql`NOT coalesce(status, '') ILIKE '%cancel%'`;

export const MARKETPLACE_LABEL: Record<string, string> = {
  shopee: "Shopee",
  mercado_livre: "Mercado Livre",
  magalu: "Magalu",
  amazon: "Amazon",
  tiktok_shop: "TikTok Shop",
  outro: "Outros canais",
};

const totals = (clientId: string, from: string, to: string) => sql`
  SELECT COUNT(*)::int AS orders, COALESCE(SUM(gross_total),0)::float8 AS gross, COALESCE(SUM(net_total),0)::float8 AS net,
         COALESCE(SUM(fees_total),0)::float8 AS fees, COALESCE(SUM(shipping),0)::float8 AS shipping
  FROM bling_orders WHERE client_id = ${clientId} AND order_date BETWEEN ${from} AND ${to} AND ${VALID}`;

function t(r: Row) {
  const orders = n(r.orders);
  const gross = n(r.gross);
  return { orders, gross, net: n(r.net), fees: n(r.fees), shipping: n(r.shipping), ticket: orders ? gross / orders : null };
}

export async function getBlingReport(clientId: string, p: Period) {
  const db = getDb();
  const first = `${addMonths(currentMonth(), -5)}-01`;
  const [cur, prev, byMk, products, monthly, status, daily, last] = await Promise.all([
    db.execute(totals(clientId, p.from, p.to)),
    db.execute(totals(clientId, p.prevFrom, p.prevTo)),
    db.execute(sql`
      SELECT COALESCE(marketplace,'outro') AS mk, COUNT(*)::int AS orders, SUM(gross_total)::float8 AS gross, SUM(net_total)::float8 AS net, SUM(fees_total)::float8 AS fees
      FROM bling_orders WHERE client_id = ${clientId} AND order_date BETWEEN ${p.from} AND ${p.to} AND ${VALID}
      GROUP BY 1 ORDER BY 3 DESC`),
    db.execute(sql`
      SELECT COALESCE(NULLIF(it->>'sku',''), it->>'name') AS key, (array_agg(it->>'name'))[1] AS name, NULLIF((array_agg(it->>'sku'))[1],'') AS sku,
             SUM(COALESCE((it->>'qty')::numeric,1))::float8 AS qty,
             SUM(COALESCE((it->>'qty')::numeric,1) * COALESCE((it->>'price')::numeric,0))::float8 AS revenue
      FROM bling_orders o CROSS JOIN LATERAL jsonb_array_elements(o.items_json) it
      WHERE o.client_id = ${clientId} AND o.order_date BETWEEN ${p.from} AND ${p.to} AND NOT coalesce(o.status,'') ILIKE '%cancel%'
      GROUP BY 1 ORDER BY revenue DESC LIMIT 200`),
    db.execute(sql`
      SELECT to_char(order_date,'YYYY-MM') AS month, COUNT(*)::int AS orders, SUM(gross_total)::float8 AS gross, SUM(net_total)::float8 AS net
      FROM bling_orders WHERE client_id = ${clientId} AND order_date >= ${first} AND ${VALID}
      GROUP BY 1 ORDER BY 1`),
    db.execute(sql`
      SELECT COALESCE(NULLIF(status,''),'Sem status') AS status, COUNT(*)::int AS n
      FROM bling_orders WHERE client_id = ${clientId} AND order_date BETWEEN ${p.from} AND ${p.to}
      GROUP BY 1 ORDER BY 2 DESC`),
    db.execute(sql`
      SELECT order_date::text AS date, COUNT(*)::int AS orders, SUM(gross_total)::float8 AS gross
      FROM bling_orders WHERE client_id = ${clientId} AND order_date BETWEEN ${p.from} AND ${p.to} AND ${VALID}
      GROUP BY 1`),
    db.execute(sql`SELECT MAX(order_date)::text AS last FROM bling_orders WHERE client_id = ${clientId}`),
  ]);

  const current = t((cur.rows[0] ?? {}) as Row);
  const marketplaces = (byMk.rows as Row[]).map((r) => ({
    id: String(r.mk),
    label: MARKETPLACE_LABEL[String(r.mk)] ?? String(r.mk),
    orders: n(r.orders),
    gross: n(r.gross),
    net: n(r.net),
    fees: n(r.fees),
    share: current.gross ? n(r.gross) / current.gross : 0,
    ticket: n(r.orders) ? n(r.gross) / n(r.orders) : 0,
  }));

  // Curva ABC: A até 80% do faturamento acumulado, B até 95%, C o restante
  const prodRows = products.rows as Row[];
  const totalRev = prodRows.reduce((a, r) => a + n(r.revenue), 0);
  let acc = 0;
  const abc = prodRows.map((r) => {
    acc += n(r.revenue);
    const cum = totalRev ? acc / totalRev : 0;
    const before = totalRev ? (acc - n(r.revenue)) / totalRev : 0;
    return {
      name: String(r.name ?? r.key),
      sku: (r.sku as string) ?? null,
      qty: n(r.qty),
      revenue: n(r.revenue),
      share: totalRev ? n(r.revenue) / totalRev : 0,
      cum,
      cls: (before < 0.8 ? "A" : before < 0.95 ? "B" : "C") as "A" | "B" | "C",
    };
  });

  const months: { month: string; orders: number; gross: number; net: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const m = addMonths(currentMonth(), -i);
    const r = (monthly.rows as Row[]).find((x) => x.month === m);
    months.push({ month: m, orders: n(r?.orders), gross: n(r?.gross), net: n(r?.net) });
  }

  const byDay = new Map((daily.rows as Row[]).map((r) => [String(r.date), r]));
  const series = eachDay(p.from, p.to).map((d) => ({ date: d, orders: n(byDay.get(d)?.orders), gross: n(byDay.get(d)?.gross) }));

  return {
    current,
    previous: t((prev.rows[0] ?? {}) as Row),
    marketplaces,
    abc,
    abcCounts: { A: abc.filter((x) => x.cls === "A").length, B: abc.filter((x) => x.cls === "B").length, C: abc.filter((x) => x.cls === "C").length },
    months,
    status: (status.rows as Row[]).map((r) => ({ label: String(r.status), count: n(r.n) })),
    series,
    lastOrder: ((last.rows[0] as Row | undefined)?.last as string) ?? null,
  };
}
