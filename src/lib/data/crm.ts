import "server-only";
import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { addDays, currentMonth, monthBounds, todayISO } from "@/lib/format";

const { crmLeads, crmStages } = schema;

export type CrmLead = {
  id: string;
  stageId: number | null;
  name: string;
  companyName: string | null;
  phone: string | null;
  email: string | null;
  city: string | null;
  source: string;
  estimatedValue: number | null;
  lostReason: string | null;
  convertedClientId: string | null;
  interactionsCount: number;
  lastInteractionAt: string | null;
  createdAt: string;
  updatedAt: string;
  isDemo: boolean;
};

export async function getStages(companyId: number) {
  return getDb().query.crmStages.findMany({ where: eq(crmStages.companyId, companyId), orderBy: [asc(crmStages.position), asc(crmStages.id)] });
}

export async function getLeads(companyId: number, f: { q?: string; origem?: string }): Promise<CrmLead[]> {
  const where: SQL[] = [eq(crmLeads.companyId, companyId)];
  if (f.origem) where.push(eq(crmLeads.source, f.origem));
  if (f.q) {
    const like = `%${f.q}%`;
    where.push(sql`(${crmLeads.name} ILIKE ${like} OR ${crmLeads.companyName} ILIKE ${like} OR ${crmLeads.phone} ILIKE ${like} OR ${crmLeads.email} ILIKE ${like})`);
  }
  const rows = await getDb().query.crmLeads.findMany({ where: and(...where), orderBy: [asc(crmLeads.position), desc(crmLeads.createdAt)] });
  return rows.map((r) => {
    const last = r.interactions?.[r.interactions.length - 1];
    return {
      id: r.id,
      stageId: r.stageId,
      name: r.name,
      companyName: r.companyName,
      phone: r.phone,
      email: r.email,
      city: r.city,
      source: r.source,
      estimatedValue: r.estimatedValue,
      lostReason: r.lostReason,
      convertedClientId: r.convertedClientId,
      interactionsCount: r.interactions?.length ?? 0,
      lastInteractionAt: last?.at ?? null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
      isDemo: r.isDemo,
    };
  });
}

export async function getLead(companyId: number, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return getDb().query.crmLeads.findFirst({ where: and(eq(crmLeads.id, id), eq(crmLeads.companyId, companyId)) });
}

/** Indicadores do funil: abertos, valor em negociação, novos no mês, conversão (90 dias) e motivos de perda */
export async function getCrmStats(companyId: number) {
  const { start, end } = monthBounds(currentMonth());
  const since = addDays(todayISO(), -90);
  const res = await getDb().execute(sql`
    SELECT
      COUNT(*) FILTER (WHERE NOT COALESCE(s.is_won,false) AND NOT COALESCE(s.is_lost,false))::int AS abertos,
      COALESCE(SUM(l.estimated_value) FILTER (WHERE NOT COALESCE(s.is_won,false) AND NOT COALESCE(s.is_lost,false)),0)::float8 AS valor_aberto,
      COUNT(*) FILTER (WHERE (l.created_at AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN ${start} AND ${end})::int AS novos_mes,
      COUNT(*) FILTER (WHERE s.is_won AND (l.updated_at AT TIME ZONE 'America/Sao_Paulo')::date >= ${since})::int AS ganhos,
      COUNT(*) FILTER (WHERE s.is_lost AND (l.updated_at AT TIME ZONE 'America/Sao_Paulo')::date >= ${since})::int AS perdidos,
      COALESCE(SUM(l.estimated_value) FILTER (WHERE s.is_won AND (l.updated_at AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN ${start} AND ${end}),0)::float8 AS ganho_mes
    FROM crm_leads l LEFT JOIN crm_stages s ON s.id = l.stage_id
    WHERE l.company_id = ${companyId}
  `);
  const reasons = await getDb().execute(sql`
    SELECT COALESCE(NULLIF(l.lost_reason,''),'Sem motivo') AS reason, COUNT(*)::int AS n
    FROM crm_leads l JOIN crm_stages s ON s.id = l.stage_id
    WHERE l.company_id = ${companyId} AND s.is_lost
    GROUP BY 1 ORDER BY 2 DESC LIMIT 6
  `);
  const r = (res.rows[0] ?? {}) as Record<string, number>;
  const ganhos = Number(r.ganhos ?? 0);
  const perdidos = Number(r.perdidos ?? 0);
  return {
    abertos: Number(r.abertos ?? 0),
    valorAberto: Number(r.valor_aberto ?? 0),
    novosMes: Number(r.novos_mes ?? 0),
    ganhoMes: Number(r.ganho_mes ?? 0),
    conversao: ganhos + perdidos ? ganhos / (ganhos + perdidos) : null,
    motivos: (reasons.rows as { reason: string; n: number }[]).map((x) => ({ reason: x.reason, n: Number(x.n) })),
  };
}

export async function firstOpenStageId(companyId: number) {
  const stages = await getDb().query.crmStages.findMany({ where: eq(crmStages.companyId, companyId), orderBy: [asc(crmStages.position)] });
  return (stages.find((s) => !s.isWon && !s.isLost) ?? stages[0])?.id ?? null;
}
