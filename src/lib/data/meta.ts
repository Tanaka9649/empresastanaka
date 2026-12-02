import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { eachDay, type Period } from "@/lib/period";

type Row = Record<string, unknown>;
const n = (v: unknown) => (v == null ? 0 : Number(v));

export type MetaTotals = {
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  leads: number;
  appointments: number;
  conversions: number;
  revenue: number;
  cpl: number | null;
  cpa: number | null;
  ctr: number | null;
  cpc: number | null;
  cpm: number | null;
  frequency: number | null;
  costPerAppointment: number | null;
  roas: number | null;
  roi: number | null;
};

function derive(r: Row): MetaTotals {
  const spend = n(r.spend);
  const impressions = n(r.impressions);
  const reach = n(r.reach);
  const clicks = n(r.clicks);
  const leads = n(r.leads);
  const appointments = n(r.appointments);
  const conversions = n(r.conversions);
  const revenue = n(r.revenue);
  const div = (a: number, b: number) => (b > 0 ? a / b : null);
  return {
    spend,
    impressions,
    reach,
    clicks,
    leads,
    appointments,
    conversions,
    revenue,
    cpl: div(spend, leads),
    cpa: div(spend, conversions),
    ctr: div(clicks, impressions),
    cpc: div(spend, clicks),
    cpm: impressions > 0 ? (spend / impressions) * 1000 : null,
    frequency: div(impressions, reach),
    costPerAppointment: div(spend, appointments),
    roas: div(revenue, spend),
    roi: spend > 0 && revenue > 0 ? (revenue - spend) / spend : null,
  };
}

const totalsSql = (clientId: string, from: string, to: string) => sql`
  SELECT COALESCE(SUM(spend),0)::float8 AS spend, COALESCE(SUM(impressions),0)::int AS impressions,
         COALESCE(SUM(reach),0)::int AS reach, COALESCE(SUM(clicks),0)::int AS clicks,
         COALESCE(SUM(leads),0)::int AS leads, COALESCE(SUM(appointments),0)::int AS appointments,
         COALESCE(SUM(conversions),0)::int AS conversions, COALESCE(SUM(revenue),0)::float8 AS revenue
  FROM meta_campaigns_daily WHERE client_id = ${clientId} AND date BETWEEN ${from} AND ${to}`;

export async function getMetaReport(clientId: string, p: Period) {
  const db = getDb();
  const [cur, prev, daily, campaigns, any] = await Promise.all([
    db.execute(totalsSql(clientId, p.from, p.to)),
    db.execute(totalsSql(clientId, p.prevFrom, p.prevTo)),
    db.execute(sql`
      SELECT date::text AS date, SUM(spend)::float8 AS spend, SUM(leads)::int AS leads, SUM(clicks)::int AS clicks
      FROM meta_campaigns_daily WHERE client_id = ${clientId} AND date BETWEEN ${p.from} AND ${p.to}
      GROUP BY 1 ORDER BY 1`),
    db.execute(sql`
      SELECT campaign_id,
             (array_agg(campaign_name ORDER BY date DESC))[1] AS name,
             (array_agg(status ORDER BY date DESC))[1] AS status,
             MAX(date)::text AS last_date,
             SUM(spend)::float8 AS spend, SUM(impressions)::int AS impressions, SUM(clicks)::int AS clicks,
             SUM(leads)::int AS leads, SUM(appointments)::int AS appointments, SUM(conversions)::int AS conversions
      FROM meta_campaigns_daily WHERE client_id = ${clientId} AND date BETWEEN ${p.from} AND ${p.to}
      GROUP BY campaign_id ORDER BY SUM(spend) DESC`),
    db.execute(sql`SELECT MAX(date)::text AS last FROM meta_campaigns_daily WHERE client_id = ${clientId}`),
  ]);
  const byDay = new Map((daily.rows as Row[]).map((r) => [String(r.date), r]));
  const series = eachDay(p.from, p.to).map((d) => {
    const r = byDay.get(d);
    const spend = n(r?.spend);
    const leads = n(r?.leads);
    return { date: d, spend, leads, cpl: leads > 0 ? spend / leads : null };
  });
  const camp = (campaigns.rows as Row[]).map((r) => {
    const t = derive(r);
    return {
      id: String(r.campaign_id),
      name: (r.name as string) ?? String(r.campaign_id),
      status: (r.status as string) ?? null,
      lastDate: String(r.last_date),
      ...t,
    };
  });
  return {
    current: derive((cur.rows[0] ?? {}) as Row),
    previous: derive((prev.rows[0] ?? {}) as Row),
    series,
    campaigns: camp,
    activeCampaigns: camp.filter((c) => (c.status ?? "").toUpperCase() === "ACTIVE" || (!c.status && c.spend > 0)).length,
    lastSync: ((any.rows[0] as Row | undefined)?.last as string) ?? null,
  };
}
