import "server-only";
import { and, desc, eq, gte, lte } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { BrandSlug } from "@/lib/brands";
import { formatBRL, formatDate, formatNumber } from "@/lib/format";
import { parsePeriod, type Period } from "@/lib/period";
import { getMetaReport, type MetaTotals } from "./meta";
import { getFormReport } from "./forms";
import { getBlingReport } from "./bling";

/** Conteúdo editável de uma apresentação de resultados (presentation_decks.slides_json) */
export type ResultsDeckContent = {
  title: string;
  highlights: string[];
  attention: string[];
  nextSteps: string[];
  hidden: string[]; // ids de slides que não entram na apresentação
  ai?: { status: "pendente" | "ok" | "erro"; requestedAt?: string; error?: string | null; agent?: string };
};

export const RESULT_SLIDES: { id: string; label: string; kinds: ("meta" | "bling" | "geral")[] }[] = [
  { id: "capa", label: "Capa", kinds: ["meta", "bling", "geral"] },
  { id: "resumo", label: "Resumo executivo", kinds: ["meta", "bling", "geral"] },
  { id: "indicadores", label: "Indicadores do período", kinds: ["meta", "bling", "geral"] },
  { id: "evolucao", label: "Evolução diária", kinds: ["meta", "bling"] },
  { id: "detalhe", label: "Campanhas / marketplaces e produtos", kinds: ["meta", "bling"] },
  { id: "publico", label: "Formulários e cidades", kinds: ["meta"] },
  { id: "entregas", label: "Entregas do período", kinds: ["meta", "bling", "geral"] },
  { id: "proximos", label: "Atenção e próximos passos", kinds: ["meta", "bling", "geral"] },
];

export function readDeckContent(v: unknown): ResultsDeckContent {
  const s = (v ?? {}) as Partial<ResultsDeckContent>;
  const list = (x: unknown) => (Array.isArray(x) ? x.map(String).filter(Boolean) : []);
  return {
    title: typeof s.title === "string" ? s.title : "",
    highlights: list(s.highlights),
    attention: list(s.attention),
    nextSteps: list(s.nextSteps),
    hidden: list(s.hidden),
    ai: s.ai,
  };
}

export const reportKind = (slug: BrandSlug): "meta" | "bling" | "geral" =>
  slug === "rasant" ? "bling" : slug === "fecha-mais-solar" || slug === "realce" ? "meta" : "geral";

export const deckPeriod = (from: string, to: string): Period => parsePeriod({ periodo: "custom", de: from, ate: to });

type Client = typeof schema.clients.$inferSelect;

/** Todos os números de um cliente num período: alimenta os slides, o PDF e o payload do diagnóstico com IA */
export async function getClientResults(client: Client, slug: BrandSlug, p: Period) {
  const kind = reportKind(slug);
  const db = getDb();
  const [meta, forms, bling, done, open] = await Promise.all([
    kind === "meta" ? getMetaReport(client.id, p) : null,
    kind === "meta" ? getFormReport(client.id, p) : null,
    kind === "bling" ? getBlingReport(client.id, p) : null,
    db.query.tasks.findMany({
      where: and(
        eq(schema.tasks.clientId, client.id),
        eq(schema.tasks.status, "concluido"),
        gte(schema.tasks.completedAt, new Date(`${p.from}T00:00:00-03:00`)),
        lte(schema.tasks.completedAt, new Date(`${p.to}T23:59:59-03:00`)),
      ),
      orderBy: [desc(schema.tasks.completedAt)],
      limit: 40,
      columns: { title: true, completedAt: true, assignee: true },
    }),
    db.query.tasks.findMany({
      where: and(eq(schema.tasks.clientId, client.id)),
      columns: { title: true, status: true, dueDate: true },
      orderBy: [desc(schema.tasks.updatedAt)],
      limit: 60,
    }),
  ]);
  return {
    kind,
    period: p,
    meta,
    forms: forms ? { ...forms, leads: undefined, total: forms.total } : null,
    bling,
    delivered: done.map((t) => ({ title: t.title, at: t.completedAt ? t.completedAt.toISOString() : null, assignee: t.assignee })),
    inProgress: open.filter((t) => t.status !== "concluido").slice(0, 12).map((t) => ({ title: t.title, status: t.status, dueDate: t.dueDate })),
  };
}

export type ClientResults = Awaited<ReturnType<typeof getClientResults>>;

const pctChange = (cur: number | null, prev: number | null) => (cur == null || prev == null || prev === 0 ? null : cur / prev - 1);
const fmtChange = (d: number | null) =>
  d == null ? "" : ` (${d > 0 ? "+" : "−"}${Math.abs(d * 100).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}% vs período anterior)`;

/** Resumo automático (sem IA), usado enquanto o diagnóstico não foi gerado ou como base editável */
export function autoSummary(r: ClientResults, clientName: string): string {
  const per = `${formatDate(r.period.from)} a ${formatDate(r.period.to)}`;
  if (r.kind === "meta" && r.meta) {
    const c: MetaTotals = r.meta.current;
    const pv = r.meta.previous;
    if (c.spend === 0 && c.leads === 0) return `Sem veiculação registrada para ${clientName} de ${per}.`;
    const parts = [
      `De ${per}, investimos ${formatBRL(c.spend)} em Meta Ads para ${clientName}${fmtChange(pctChange(c.spend, pv.spend))}.`,
      `Foram ${formatNumber(c.leads)} leads${fmtChange(pctChange(c.leads, pv.leads))}, com custo por lead de ${c.cpl != null ? formatBRL(c.cpl) : "—"}${fmtChange(pctChange(c.cpl, pv.cpl))}.`,
    ];
    if (c.appointments > 0) parts.push(`${formatNumber(c.appointments)} agendamentos, a ${formatBRL(c.costPerAppointment)} cada.`);
    if (c.revenue > 0 && c.roas != null) parts.push(`Receita atribuída de ${formatBRL(c.revenue)} (ROAS ${c.roas.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}x).`);
    const top = r.forms?.cities?.[0];
    if (top && top.city !== "Não informada") parts.push(`${top.city} concentrou ${Math.round(top.pct * 100)}% dos leads do formulário.`);
    return parts.join(" ");
  }
  if (r.kind === "bling" && r.bling) {
    const c = r.bling.current;
    const pv = r.bling.previous;
    if (c.orders === 0) return `Sem pedidos registrados para ${clientName} de ${per}.`;
    const top = r.bling.marketplaces[0];
    const parts = [
      `De ${per}, ${clientName} faturou ${formatBRL(c.gross)} em ${formatNumber(c.orders)} pedidos${fmtChange(pctChange(c.gross, pv.gross))}.`,
      `Ticket médio de ${formatBRL(c.ticket)} e líquido de ${formatBRL(c.net)} após taxas e frete.`,
    ];
    if (top) parts.push(`${top.label} foi o principal canal, com ${Math.round(top.share * 100)}% do faturamento.`);
    const a = r.bling.abcCounts.A;
    if (a) parts.push(`${a} produto(s) da curva A respondem por 80% das vendas.`);
    return parts.join(" ");
  }
  const n = r.delivered.length;
  return n
    ? `De ${per}, concluímos ${n} entrega(s) para ${clientName}. ${r.inProgress.length} item(ns) seguem em andamento.`
    : `Resumo das atividades de ${clientName} de ${per}.`;
}

/** Versão enxuta e estável dos números para enviar ao agente do Hermes (sem dados pessoais de leads) */
export function resultsForAi(r: ClientResults) {
  return {
    tipo: r.kind,
    periodo: { de: r.period.from, ate: r.period.to, anterior_de: r.period.prevFrom, anterior_ate: r.period.prevTo, dias: r.period.days },
    meta_ads: r.meta
      ? {
          atual: r.meta.current,
          anterior: r.meta.previous,
          campanhas: r.meta.campaigns.slice(0, 10).map((c) => ({ nome: c.name, status: c.status, investimento: c.spend, leads: c.leads, cpl: c.cpl, ctr: c.ctr, agendamentos: c.appointments, conversoes: c.conversions })),
          serie_diaria: r.meta.series,
          ultima_sincronizacao: r.meta.lastSync,
        }
      : null,
    formularios: r.forms
      ? {
          total_leads: r.forms.total,
          cpl_medio: r.forms.avgCpl,
          cidades: r.forms.cities.slice(0, 10),
          solar: r.forms.solar,
          rinoplastia: r.forms.rino,
          campos: r.forms.dynamic.map((d) => ({ campo: d.label, distribuicao: d.dist })),
        }
      : null,
    marketplaces: r.bling
      ? {
          atual: r.bling.current,
          anterior: r.bling.previous,
          por_canal: r.bling.marketplaces,
          curva_abc: r.bling.abc.slice(0, 15),
          ultimos_meses: r.bling.months,
          status: r.bling.status,
        }
      : null,
    entregas: r.delivered,
    em_andamento: r.inProgress,
  };
}
