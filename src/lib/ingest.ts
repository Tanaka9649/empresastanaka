import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { isBrandSlug } from "@/lib/brands";
import { sendStageToMeta } from "@/lib/patient-crm";

/**
 * Gravação dos dados que chegam do n8n (Meta Ads, formulários do Meta, Bling e Cakto).
 * Aceita nomes de campo em português ou inglês e também o formato nativo de cada plataforma.
 * Documentação: docs/WEBHOOKS.md
 */

type Json = Record<string, unknown>;
export class IngestError extends Error {}

export const str = (o: Json | undefined, ...keys: string[]) => {
  if (!o) return null;
  for (const k of keys) {
    const v = o[k];
    if (v != null && typeof v !== "object" && String(v).trim() !== "") return String(v).trim();
  }
  return null;
};
export const num = (o: Json | undefined, ...keys: string[]) => {
  const s = str(o, ...keys);
  if (s == null) return null;
  return toNumber(s);
};
export function toNumber(s: string): number | null {
  const clean = s.replace(/[^\d,.-]/g, "");
  if (!clean) return null;
  const n = clean.includes(",") ? Number(clean.replace(/\./g, "").replace(",", ".")) : Number(clean);
  return Number.isFinite(n) ? n : null;
}
const isoDate = (v: string | null) => {
  if (!v) return null;
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const br = v.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};
const asList = (p: Json, ...keys: string[]): Json[] => {
  for (const k of keys) if (Array.isArray(p[k])) return p[k] as Json[];
  return [p];
};

/** Encontra o cliente por client_id, conta de anúncios do Meta, referência do Bling ou empresa + nome */
async function resolveClient(p: Json, item?: Json) {
  const db = getDb();
  const get = (...k: string[]) => str(item, ...k) ?? str(p, ...k);
  const id = get("client_id", "cliente_id");
  if (id && /^[0-9a-f-]{36}$/i.test(id)) {
    const c = await db.query.clients.findFirst({ where: eq(schema.clients.id, id) });
    if (c) return c;
  }
  const act = get("ad_account_id", "account_id", "meta_ad_account_id", "conta_anuncios");
  if (act) {
    const norm = act.replace(/^act_/, "");
    const c = await db.query.clients.findFirst({
      where: sql`regexp_replace(coalesce(${schema.clients.metaAdAccountId}, ''), '^act_', '') = ${norm}`,
    });
    if (c) return c;
  }
  const bling = get("bling_ref", "bling_account_ref", "conta_bling");
  if (bling) {
    const c = await db.query.clients.findFirst({ where: eq(schema.clients.blingAccountRef, bling) });
    if (c) return c;
  }
  const slug = get("empresa", "company");
  const name = get("cliente", "client_name", "cliente_nome");
  if (slug && isBrandSlug(slug) && name) {
    const company = await db.query.companies.findFirst({ where: eq(schema.companies.slug, slug) });
    if (company) {
      const c = await db.query.clients.findFirst({
        where: and(eq(schema.clients.companyId, company.id), sql`lower(${schema.clients.name}) = lower(${name})`),
      });
      if (c) return c;
    }
  }
  throw new IngestError("Cliente não identificado: envie client_id, ad_account_id (Meta), bling_ref ou empresa + cliente");
}

/* ------------------------------ Meta Ads: métricas diárias ------------------------------ */

const LEAD_ACTIONS = ["lead", "onsite_conversion.lead_grouped", "leadgen_grouped", "offsite_conversion.fb_pixel_lead"];

function actionValue(row: Json, types: string[]): number | null {
  const actions = row.actions;
  if (!Array.isArray(actions)) return null;
  let total = 0;
  let found = false;
  for (const a of actions as Json[]) {
    if (types.includes(String(a.action_type))) {
      total += Number(a.value ?? 0);
      found = true;
    }
  }
  return found ? total : null;
}

export async function ingestMetaMetrics(p: Json) {
  const rows = asList(p, "rows", "data", "linhas");
  const db = getDb();
  let saved = 0;
  let companyId: number | null = null;
  for (const r of rows) {
    const client = await resolveClient(p, r);
    companyId = client.companyId;
    const date = isoDate(str(r, "date", "data", "date_start", "dia"));
    const campaignId = str(r, "campaign_id", "campanha_id");
    if (!date || !campaignId) throw new IngestError("Cada linha precisa de date e campaign_id");
    const leads = num(r, "leads") ?? actionValue(r, LEAD_ACTIONS) ?? 0;
    const values = {
      companyId: client.companyId,
      clientId: client.id,
      date,
      campaignId,
      campaignName: str(r, "campaign_name", "campanha"),
      status: str(r, "status", "effective_status"),
      spend: num(r, "spend", "investimento", "gasto") ?? 0,
      impressions: Math.round(num(r, "impressions", "impressoes") ?? 0),
      reach: Math.round(num(r, "reach", "alcance") ?? 0),
      clicks: Math.round(num(r, "clicks", "inline_link_clicks", "cliques") ?? 0),
      leads: Math.round(leads),
      appointments: Math.round(num(r, "appointments", "consultas", "agendamentos") ?? 0),
      conversions: Math.round(num(r, "conversions", "vendas", "cirurgias", "fechamentos") ?? 0),
      revenue: num(r, "revenue", "receita") ?? 0,
    };
    await db
      .insert(schema.metaCampaignsDaily)
      .values(values)
      .onConflictDoUpdate({
        target: [schema.metaCampaignsDaily.clientId, schema.metaCampaignsDaily.campaignId, schema.metaCampaignsDaily.date],
        set: { ...values, isDemo: false },
      });
    saved++;
  }
  return { body: { ok: true, saved }, companyId };
}

/* ------------------------------ Meta Lead Ads: formulários ------------------------------ */

const PII = ["full_name", "nome", "nome_completo", "phone_number", "telefone", "whatsapp", "email", "e-mail"];
const norm = (k: string) =>
  k
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

/** Junta os campos do formulário em um objeto simples { campo: valor } */
function flattenFields(p: Json): Record<string, string> {
  const out: Record<string, string> = {};
  const fd = p.field_data ?? p.campos_lista;
  if (Array.isArray(fd)) {
    for (const f of fd as Json[]) {
      const name = String(f.name ?? f.nome ?? "");
      const vals = Array.isArray(f.values) ? (f.values as unknown[]).map(String) : f.value != null ? [String(f.value)] : [];
      if (name) out[name] = vals.join(", ");
    }
  }
  const obj = (p.fields ?? p.campos) as Json | undefined;
  if (obj && typeof obj === "object" && !Array.isArray(obj)) {
    for (const [k, v] of Object.entries(obj)) if (v != null) out[k] = Array.isArray(v) ? v.join(", ") : String(v);
  }
  return out;
}

function pick(fields: Record<string, string>, test: (k: string) => boolean) {
  for (const [k, v] of Object.entries(fields)) if (test(norm(k)) && v.trim()) return v.trim();
  return null;
}

export async function ingestMetaLeadForm(p: Json) {
  const items = asList(p, "leads", "rows", "data");
  const db = getDb();
  let saved = 0;
  let ignored = 0;
  let companyId: number | null = null;
  for (const it of items) {
    const client = await resolveClient(p, it);
    companyId = client.companyId;
    const fields = flattenFields(it);
    const metaLeadId = str(it, "meta_lead_id", "leadgen_id", "lead_id", "id");
    // Lead excluído no CRM não volta quando o robô reenvia
    if (metaLeadId) {
      const trashed = await db.query.metaFormLeadsTrash.findFirst({
        where: eq(schema.metaFormLeadsTrash.metaLeadId, metaLeadId),
        columns: { id: true },
      });
      if (trashed) {
        ignored++;
        continue;
      }
    }
    const bill = pick(fields, (k) => k.includes("conta") || k.includes("valor_da_luz") || k.includes("bill"));
    const kwh = pick(fields, (k) => k.includes("kwh") || k.includes("consumo") || k.includes("geracao"));
    const first = pick(fields, (k) => k.includes("primeira") || k.includes("first"));
    const values = {
      companyId: client.companyId,
      clientId: client.id,
      metaLeadId,
      formId: str(it, "form_id", "formulario_id"),
      formName: str(it, "form_name", "formulario"),
      campaignId: str(it, "campaign_id", "campanha_id"),
      campaignName: str(it, "campaign_name", "campanha"),
      adName: str(it, "ad_name", "anuncio"),
      leadCreatedAt: (() => {
        const v = str(it, "created_time", "lead_created_at", "data", "created_at");
        const d = v ? new Date(v) : new Date();
        return Number.isNaN(d.getTime()) ? new Date() : d;
      })(),
      fullName: str(it, "full_name", "nome") ?? pick(fields, (k) => k === "full_name" || k.startsWith("nome")),
      phone: str(it, "phone", "telefone") ?? pick(fields, (k) => k.includes("phone") || k.includes("telefone") || k.includes("whatsapp")),
      email: str(it, "email") ?? pick(fields, (k) => k.includes("email")),
      city:
        str(it, "city", "cidade") ??
        pick(fields, (k) => k === "city" || k === "cidade") ??
        pick(fields, (k) => (k.includes("cidade") || k.includes("city")) && k.length <= 25),
      neighborhood: pick(fields, (k) => k.includes("bairro") || k.includes("neighborhood")),
      state: pick(fields, (k) => k === "state" || k === "uf" || k.includes("estado")),
      energyKwh: kwh ? toNumber(kwh) : null,
      billValue: bill ? toNumber(bill) : null,
      procedure: pick(fields, (k) => k.includes("procedimento") || k.includes("queixa") || k.includes("procedure")),
      isFirstSurgery: first ? /^(s|sim|yes|primeira)/i.test(first) : null,
      surgeryForecast: pick(fields, (k) => k.includes("previs") || k.includes("quando")),
      rawFields: fields,
    };
    const existing = metaLeadId
      ? await db.query.metaFormLeads.findFirst({ where: eq(schema.metaFormLeads.metaLeadId, metaLeadId), columns: { id: true } })
      : null;
    if (metaLeadId) {
      await db.insert(schema.metaFormLeads).values(values).onConflictDoUpdate({ target: schema.metaFormLeads.metaLeadId, set: values });
    } else {
      await db.insert(schema.metaFormLeads).values(values);
    }
    // Lead novo de cliente com conjunto de dados CRM: avisa o Meta (evento "Lead", etapa Novo)
    if (!existing && metaLeadId && client.metaCrmDatasetId) {
      const r = await sendStageToMeta(client.metaCrmDatasetId, "Lead", { metaLeadId, phone: values.phone, email: values.email });
      await db
        .update(schema.metaFormLeads)
        .set({ stageHistory: [{ stage: "novo", at: new Date().toISOString(), by: "automação", ...r }] })
        .where(eq(schema.metaFormLeads.metaLeadId, metaLeadId));
    }
    saved++;
  }
  return { body: { ok: true, saved, ignored }, companyId };
}

/* ------------------------------ Bling: pedidos ------------------------------ */

const MARKETPLACES: [RegExp, string][] = [
  [/shopee/i, "shopee"],
  [/mercado\s*livre|meli|\bml\b/i, "mercado_livre"],
  [/magalu|magazine/i, "magalu"],
  [/amazon/i, "amazon"],
  [/tik\s*tok/i, "tiktok_shop"],
];
export function normalizeMarketplace(v: string | null) {
  if (!v) return "outro";
  for (const [re, id] of MARKETPLACES) if (re.test(v)) return id;
  return "outro";
}

export async function ingestBling(p: Json) {
  const orders = asList(p, "pedidos", "orders", "data");
  const db = getDb();
  let saved = 0;
  let companyId: number | null = null;
  for (const o of orders) {
    const client = await resolveClient(p, o);
    companyId = client.companyId;
    const orderId = str(o, "bling_order_id", "id", "pedido_id");
    const date = isoDate(str(o, "order_date", "data", "date"));
    if (!orderId || !date) throw new IngestError("Cada pedido precisa de id e data");
    const loja = (o.loja as Json | undefined) ?? undefined;
    const marketplace = normalizeMarketplace(str(o, "marketplace", "canal") ?? str(loja, "nome", "descricao"));
    const itemsRaw = (Array.isArray(o.itens) ? o.itens : Array.isArray(o.items) ? o.items : []) as Json[];
    const items = itemsRaw.map((i) => ({
      sku: str(i, "sku", "codigo") ?? undefined,
      name: str(i, "name", "descricao", "nome") ?? "Produto",
      qty: num(i, "qty", "quantidade") ?? 1,
      price: num(i, "price", "valor", "preco") ?? 0,
    }));
    const gross = num(o, "gross_total", "total", "valor_total", "totalProdutos") ?? items.reduce((a, i) => a + i.qty * i.price, 0);
    const fees = num(o, "fees_total", "taxas", "taxa_marketplace") ?? 0;
    const shipping = num(o, "shipping", "frete") ?? 0;
    const situacao = (o.situacao as Json | undefined) ?? undefined;
    const values = {
      companyId: client.companyId,
      clientId: client.id,
      blingOrderId: orderId,
      orderNumber: str(o, "order_number", "numero", "numeroLoja"),
      marketplace,
      orderDate: date,
      status: str(o, "status") ?? str(situacao, "nome", "valor") ?? null,
      grossTotal: gross,
      feesTotal: fees,
      shipping,
      netTotal: num(o, "net_total", "total_liquido", "liquido") ?? Math.max(0, gross - fees),
      items,
    };
    await db
      .insert(schema.blingOrders)
      .values(values)
      .onConflictDoUpdate({ target: [schema.blingOrders.clientId, schema.blingOrders.blingOrderId], set: { ...values, isDemo: false } });
    saved++;
  }
  return { body: { ok: true, saved }, companyId };
}

/* ------------------------------ Cakto: vendas (Tangent) ------------------------------ */

const CAKTO_STATUS: [RegExp, string][] = [
  [/refund|reembols/i, "reembolsada"],
  [/chargeback/i, "chargeback"],
  [/cancel/i, "cancelada"],
  [/pending|pendente|waiting|aguard/i, "pendente"],
  [/approved|paid|aprovad|pago|renewed|renov|purchase/i, "aprovada"],
];

export async function ingestCakto(p: Json) {
  const db = getDb();
  const tangent = await db.query.companies.findFirst({ where: eq(schema.companies.slug, "tangent") });
  if (!tangent) throw new IngestError("Empresa Tangent não encontrada");
  const event = str(p, "event", "evento", "type") ?? "";
  const d = ((p.data as Json | undefined) ?? p) as Json;
  const caktoId = str(d, "cakto_id", "id", "order_id", "refId");
  if (!caktoId) throw new IngestError("Venda sem id");
  const product = (d.product as Json | undefined) ?? undefined;
  const customer = (d.customer as Json | undefined) ?? undefined;
  const offer = (d.offer as Json | undefined) ?? undefined;
  const statusText = `${event} ${str(d, "status") ?? ""}`;
  const status = CAKTO_STATUS.find(([re]) => re.test(statusText))?.[1] ?? "aprovada";
  const saleType = /renew|renov/i.test(statusText) ? "renovacao" : /subscri|assinat/i.test(`${statusText} ${str(d, "type", "tipo") ?? ""} ${str(offer, "type") ?? ""}`) ? "assinatura" : "venda";
  const soldRaw = str(d, "sold_at", "paidAt", "createdAt", "created_at", "data");
  const soldAt = soldRaw && !Number.isNaN(new Date(soldRaw).getTime()) ? new Date(soldRaw) : new Date();
  const amount = num(d, "amount", "valor", "total", "baseAmount") ?? 0;
  const values = {
    companyId: tangent.id,
    caktoId,
    productId: str(product, "id") ?? str(d, "product_id"),
    productName: str(product, "name", "nome") ?? str(d, "product_name", "produto"),
    offerName: str(offer, "name", "nome") ?? str(d, "offer_name", "oferta"),
    customerName: str(customer, "name", "nome") ?? str(d, "customer_name", "cliente"),
    customerEmail: str(customer, "email") ?? str(d, "customer_email", "email"),
    amount,
    netAmount: num(d, "net_amount", "liquido", "valor_liquido", "netAmount") ?? amount,
    status,
    saleType,
    paymentMethod: str(d, "paymentMethod", "payment_method", "forma_pagamento"),
    soldAt,
    refundedAt: status === "reembolsada" || status === "chargeback" ? new Date() : null,
    rawPayload: p,
  };
  const existing = await db.query.caktoSales.findFirst({ where: eq(schema.caktoSales.caktoId, caktoId) });
  if (existing) {
    // Eventos posteriores (reembolso, chargeback) só atualizam status sem perder a data original da venda
    await db
      .update(schema.caktoSales)
      .set({ status, refundedAt: values.refundedAt ?? existing.refundedAt, rawPayload: p, isDemo: false })
      .where(eq(schema.caktoSales.id, existing.id));
  } else {
    await db.insert(schema.caktoSales).values(values);
  }
  return { body: { ok: true, cakto_id: caktoId, status }, companyId: tangent.id };
}
