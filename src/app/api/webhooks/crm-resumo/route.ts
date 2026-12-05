import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { PATIENT_STAGES, normalizeStage } from "@/lib/patient-crm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Resumo do CRM de leads dos clientes (para o resumo diário/semanal do Hermes).
 * GET /api/webhooks/crm-resumo?desde=AAAA-MM-DD  (header X-Webhook-Secret; validado no middleware)
 * Retorna, por cliente com leads: total por etapa, leads novos desde a data e mudanças de etapa desde a data.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const desdeStr = url.searchParams.get("desde");
  const desde = desdeStr && /^\d{4}-\d{2}-\d{2}$/.test(desdeStr) ? new Date(`${desdeStr}T00:00:00-03:00`) : new Date(Date.now() - 86400000);
  const db = getDb();
  const rows = await db
    .select({
      clientId: schema.metaFormLeads.clientId,
      clientName: schema.clients.name,
      status: schema.metaFormLeads.status,
      createdAt: schema.metaFormLeads.leadCreatedAt,
      stageChangedAt: schema.metaFormLeads.stageChangedAt,
    })
    .from(schema.metaFormLeads)
    .innerJoin(schema.clients, eq(schema.clients.id, schema.metaFormLeads.clientId))
    .where(and(eq(schema.metaFormLeads.isDemo, false), sql`${schema.metaFormLeads.fullName} not like '<test lead%'`));

  const byClient = new Map<string, { cliente: string; etapas: Record<string, number>; novos: number; movidos: number; total: number }>();
  for (const r of rows) {
    const c =
      byClient.get(r.clientId) ??
      { cliente: r.clientName, etapas: Object.fromEntries(PATIENT_STAGES.map((s) => [s.label, 0])), novos: 0, movidos: 0, total: 0 };
    const label = PATIENT_STAGES.find((s) => s.id === normalizeStage(r.status))!.label;
    c.etapas[label]++;
    c.total++;
    if (r.createdAt && r.createdAt >= desde) c.novos++;
    if (r.stageChangedAt && r.stageChangedAt >= desde) c.movidos++;
    byClient.set(r.clientId, c);
  }
  return NextResponse.json({ ok: true, desde: desde.toISOString(), clientes: [...byClient.values()] });
}
