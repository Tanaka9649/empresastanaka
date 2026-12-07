import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { findStage, getCrmTemplate, normalizeStage } from "@/lib/crm-templates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Resumo do CRM de leads dos clientes (para o resumo diário/semanal do Hermes).
 * GET /api/webhooks/crm-resumo?desde=AAAA-MM-DD  (header X-Webhook-Secret; validado no middleware)
 * Retorna, por cliente com leads: total por etapa (situação atual), leads novos e mudanças de etapa desde a data.
 * Opcional: &ate=AAAA-MM-DD (fim exclusivo). Então "periodo" traz, entre desde e ate, quantos leads ENTRARAM em cada etapa
 * (pelo histórico de etapas) e os motivos de perda. Use dois períodos para comparar semana contra semana.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const desdeStr = url.searchParams.get("desde");
  const desde = desdeStr && /^\d{4}-\d{2}-\d{2}$/.test(desdeStr) ? new Date(`${desdeStr}T00:00:00-03:00`) : new Date(Date.now() - 86400000);
  const ateStr = url.searchParams.get("ate");
  const ate = ateStr && /^\d{4}-\d{2}-\d{2}$/.test(ateStr) ? new Date(`${ateStr}T00:00:00-03:00`) : null;
  const inRange = (d: Date) => d >= desde && (!ate || d < ate);
  const db = getDb();
  const rows = await db
    .select({
      clientId: schema.metaFormLeads.clientId,
      clientName: schema.clients.name,
      crmTemplate: schema.clients.crmTemplate,
      status: schema.metaFormLeads.status,
      createdAt: schema.metaFormLeads.leadCreatedAt,
      stageChangedAt: schema.metaFormLeads.stageChangedAt,
      history: schema.metaFormLeads.stageHistory,
      lostReason: schema.metaFormLeads.lostReason,
    })
    .from(schema.metaFormLeads)
    .innerJoin(schema.clients, eq(schema.clients.id, schema.metaFormLeads.clientId))
    .where(and(eq(schema.metaFormLeads.isDemo, false), sql`${schema.metaFormLeads.fullName} not like '<test lead%'`));

  type Periodo = { entraram: Record<string, number>; novos: number; motivosPerda: Record<string, number> };
  const byClient = new Map<
    string,
    { cliente: string; etapas: Record<string, number>; novos: number; movidos: number; total: number; periodo: Periodo }
  >();
  for (const r of rows) {
    const template = getCrmTemplate(r.crmTemplate);
    const c =
      byClient.get(r.clientId) ??
      {
        cliente: r.clientName,
        etapas: Object.fromEntries(template.stages.map((s) => [s.label, 0])),
        novos: 0,
        movidos: 0,
        total: 0,
        periodo: { entraram: Object.fromEntries(template.stages.map((s) => [s.label, 0])), novos: 0, motivosPerda: {} },
      };
    const label = findStage(template, normalizeStage(template, r.status))!.label;
    c.etapas[label]++;
    c.total++;
    if (r.createdAt && r.createdAt >= desde) c.novos++;
    if (r.stageChangedAt && r.stageChangedAt >= desde) c.movidos++;
    if (r.createdAt && inRange(r.createdAt)) c.periodo.novos++;
    // Etapas atingidas no período (primeira vez de cada etapa por lead)
    const seen = new Set<string>();
    for (const h of r.history ?? []) {
      const at = new Date(h.at);
      if (Number.isNaN(at.getTime()) || !inRange(at) || seen.has(h.stage)) continue;
      seen.add(h.stage);
      const lbl = findStage(template, normalizeStage(template, h.stage))!.label;
      c.periodo.entraram[lbl]++;
      if (normalizeStage(template, h.stage) === "perdido") {
        const motivo = (r.lostReason ?? "sem motivo").split(":")[0].trim() || "sem motivo";
        c.periodo.motivosPerda[motivo] = (c.periodo.motivosPerda[motivo] ?? 0) + 1;
      }
    }
    byClient.set(r.clientId, c);
  }
  return NextResponse.json({ ok: true, desde: desde.toISOString(), ate: ate?.toISOString() ?? null, clientes: [...byClient.values()] });
}
