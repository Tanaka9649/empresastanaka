import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import type { Period } from "@/lib/period";

type Row = Record<string, unknown>;
export type Dist = { label: string; count: number; pct: number }[];

export type FormLeadRow = {
  id: string;
  createdAt: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  city: string | null;
  neighborhood: string | null;
  kwh: number | null;
  bill: number | null;
  procedure: string | null;
  firstSurgery: boolean | null;
  forecast: string | null;
  campaign: string | null;
  form: string | null;
  fields: Record<string, string>;
};

const PII = /^(full_?name|nome|nome_completo|phone(_number)?|telefone|whatsapp|celular|e_?mail|email)$/;
const STRUCTURED = /(cidade|city|bairro|kwh|consumo|conta|procedimento|queixa|primeira|previs|state|estado|^uf$)/;
const norm = (k: string) =>
  k
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
const titleCase = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase().replace(/(^|\s|-)\S/g, (m) => m.toUpperCase());

function dist(values: (string | null | undefined)[], top = 8): Dist {
  const counts = new Map<string, number>();
  let total = 0;
  for (const v of values) {
    if (!v) continue;
    counts.set(v, (counts.get(v) ?? 0) + 1);
    total++;
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const head = sorted.slice(0, top).map(([label, count]) => ({ label, count, pct: total ? count / total : 0 }));
  const rest = sorted.slice(top).reduce((a, [, c]) => a + c, 0);
  if (rest > 0) head.push({ label: "Outros", count: rest, pct: rest / total });
  return head;
}

function bucket(v: number | null, edges: number[], fmt: (a: number) => string): string | null {
  if (v == null || !Number.isFinite(v) || v <= 0) return null;
  for (let i = 0; i < edges.length; i++) {
    if (v < edges[i]) return i === 0 ? `Até ${fmt(edges[0])}` : `${fmt(edges[i - 1])} a ${fmt(edges[i])}`;
  }
  return `Acima de ${fmt(edges[edges.length - 1])}`;
}
const brl0 = (v: number) => `R$ ${v.toLocaleString("pt-BR")}`;
const kwh0 = (v: number) => `${v.toLocaleString("pt-BR")} kWh`;

export async function getFormReport(clientId: string, p: Period) {
  const db = getDb();
  const [leadsRes, campRes] = await Promise.all([
    db.execute(sql`
      SELECT id, lead_created_at, full_name, phone, email, city, neighborhood, state, energy_kwh::float8 AS kwh,
             bill_value::float8 AS bill, procedure, is_first_surgery, surgery_forecast, campaign_id, campaign_name, form_name, raw_fields_json
      FROM meta_form_leads
      WHERE client_id = ${clientId}
        AND (lead_created_at AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN ${p.from} AND ${p.to}
      ORDER BY lead_created_at DESC
      LIMIT 5000`),
    db.execute(sql`
      SELECT campaign_id, SUM(spend)::float8 AS spend, SUM(leads)::int AS leads
      FROM meta_campaigns_daily WHERE client_id = ${clientId} AND date BETWEEN ${p.from} AND ${p.to}
      GROUP BY campaign_id`),
  ]);
  const campCpl = new Map<string, number>();
  let spendAll = 0;
  let leadsAll = 0;
  for (const r of campRes.rows as Row[]) {
    spendAll += Number(r.spend ?? 0);
    leadsAll += Number(r.leads ?? 0);
    if (Number(r.leads) > 0) campCpl.set(String(r.campaign_id), Number(r.spend) / Number(r.leads));
  }
  const avgCpl = leadsAll > 0 ? spendAll / leadsAll : null;

  const leads: FormLeadRow[] = (leadsRes.rows as Row[]).map((r) => ({
    id: String(r.id),
    createdAt: r.lead_created_at instanceof Date ? r.lead_created_at.toISOString() : String(r.lead_created_at),
    name: (r.full_name as string) ?? null,
    phone: (r.phone as string) ?? null,
    email: (r.email as string) ?? null,
    city: r.city ? titleCase(String(r.city)) : null,
    neighborhood: r.neighborhood ? titleCase(String(r.neighborhood)) : null,
    kwh: r.kwh == null ? null : Number(r.kwh),
    bill: r.bill == null ? null : Number(r.bill),
    procedure: (r.procedure as string) ?? null,
    firstSurgery: r.is_first_surgery == null ? null : Boolean(r.is_first_surgery),
    forecast: (r.surgery_forecast as string) ?? null,
    campaign: (r.campaign_name as string) ?? (r.campaign_id as string) ?? null,
    form: (r.form_name as string) ?? null,
    fields: (r.raw_fields_json as Record<string, string>) ?? {},
    _campaignId: (r.campaign_id as string) ?? null,
  })) as (FormLeadRow & { _campaignId: string | null })[];

  // Ranking de cidades com CPL atribuído pela campanha de origem de cada lead
  const cityMap = new Map<string, { count: number; cplSum: number; cplN: number }>();
  for (const l of leads as (FormLeadRow & { _campaignId: string | null })[]) {
    const key = l.city ?? "Não informada";
    const c = cityMap.get(key) ?? { count: 0, cplSum: 0, cplN: 0 };
    c.count++;
    const cpl = (l._campaignId ? campCpl.get(l._campaignId) : undefined) ?? avgCpl;
    if (cpl != null) {
      c.cplSum += cpl;
      c.cplN++;
    }
    cityMap.set(key, c);
  }
  const total = leads.length;
  const cities = [...cityMap.entries()]
    .map(([city, c]) => ({ city, count: c.count, pct: total ? c.count / total : 0, cpl: c.cplN ? c.cplSum / c.cplN : null }))
    .sort((a, b) => b.count - a.count);

  // Solar
  const kwhVals = leads.map((l) => l.kwh).filter((v): v is number => v != null && v > 0);
  const billVals = leads.map((l) => l.bill).filter((v): v is number => v != null && v > 0);
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const kwhEdges = [300, 500, 1000, 2000];
  const billEdges = [300, 500, 1000, 2000];
  const order = (labels: string[]) => (d: Dist) => d.sort((a, b) => labels.indexOf(a.label) - labels.indexOf(b.label));
  const kwhLabels = [bucket(1, kwhEdges, kwh0)!, ...kwhEdges.slice(1).map((e, i) => `${kwh0(kwhEdges[i])} a ${kwh0(e)}`), `Acima de ${kwh0(2000)}`];
  const billLabels = [bucket(1, billEdges, brl0)!, ...billEdges.slice(1).map((e, i) => `${brl0(billEdges[i])} a ${brl0(e)}`), `Acima de ${brl0(2000)}`];

  // Campos dinâmicos do formulário (ignora dados pessoais e campos já estruturados)
  const keyLabels = new Map<string, string>();
  const byKey = new Map<string, string[]>();
  for (const l of leads) {
    for (const [k, v] of Object.entries(l.fields ?? {})) {
      const nk = norm(k);
      if (PII.test(nk) || STRUCTURED.test(nk) || !v) continue;
      keyLabels.set(nk, keyLabels.get(nk) ?? k.replace(/_/g, " ").replace(/\?$/, "").trim());
      byKey.set(nk, [...(byKey.get(nk) ?? []), String(v).trim()]);
    }
  }
  const dynamic = [...byKey.entries()]
    .map(([k, vals]) => ({ key: k, label: keyLabels.get(k)!, distinct: new Set(vals).size, total: vals.length, dist: dist(vals, 6) }))
    .filter((f) => f.total >= 3 && f.distinct <= Math.max(12, f.total * 0.5)) // só campos de múltipla escolha
    .sort((a, b) => b.total - a.total)
    .slice(0, 8);

  return {
    total,
    spend: spendAll,
    avgCpl,
    cities,
    solar: {
      avgKwh: avg(kwhVals),
      avgBill: avg(billVals),
      kwhDist: order(kwhLabels)(dist(leads.map((l) => bucket(l.kwh, kwhEdges, kwh0)), 10)),
      billDist: order(billLabels)(dist(leads.map((l) => bucket(l.bill, billEdges, brl0)), 10)),
      withKwh: kwhVals.length,
      withBill: billVals.length,
    },
    rino: {
      procedures: dist(leads.map((l) => (l.procedure ? titleCase(l.procedure) : null))),
      firstSurgery: dist(leads.map((l) => (l.firstSurgery == null ? null : l.firstSurgery ? "Primeira cirurgia" : "Secundária (revisão)"))),
      forecast: dist(leads.map((l) => l.forecast)),
    },
    dynamic,
    leads: leads.slice(0, 2000).map(({ _campaignId, ...rest }: FormLeadRow & { _campaignId?: string | null }) => rest),
  };
}
