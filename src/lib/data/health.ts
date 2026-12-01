import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { addDays, todayISO } from "@/lib/format";

export type HealthStatus = "verde" | "amarelo" | "vermelho";

export type ClientHealth = {
  clientId: string;
  clientName: string;
  companyId: number;
  companySlug: string;
  companyName: string;
  status: HealthStatus;
  autoStatus: HealthStatus;
  reasons: { level: HealthStatus; text: string }[];
  manual: { status: HealthStatus; reason: string | null; at: string | null } | null;
};

/**
 * Regras do Semáforo de Saúde (automático):
 * - CPL dos últimos 7 dias > 20% acima dos 7 dias anteriores → amarelo (> 50% → vermelho)
 * - Campanha parou: gastou nos dias -9 a -3 e não gastou nos últimos 3 dias → vermelho
 * - Pedidos do Bling caíram > 30% (7 dias vs 7 anteriores) → amarelo (> 60% → vermelho)
 * - Tarefa atrasada (vencida e não concluída) → amarelo (3+ ou urgente → vermelho)
 * - Pagamento em atraso → amarelo
 * Ajuste manual (clients.health_manual_status) sobrepõe o automático, com justificativa.
 */
export async function getClientsHealth(companyId?: number): Promise<ClientHealth[]> {
  const db = getDb();
  const today = todayISO();
  const d7 = addDays(today, -7);
  const d14 = addDays(today, -14);
  const d3 = addDays(today, -2); // últimos 3 dias: hoje, -1, -2
  const d9 = addDays(today, -9);
  const cf = companyId ? sql`AND c.company_id = ${companyId}` : sql``;

  const res = await db.execute(sql`
    SELECT
      c.id, c.name, c.company_id, co.slug, co.name AS company_name,
      c.health_manual_status, c.health_manual_reason, c.health_manual_at,
      (SELECT COALESCE(SUM(spend),0)::float8 FROM meta_campaigns_daily m WHERE m.client_id=c.id AND m.date > ${d7} AND m.date <= ${today}) AS spend_7,
      (SELECT COALESCE(SUM(leads),0)::int FROM meta_campaigns_daily m WHERE m.client_id=c.id AND m.date > ${d7} AND m.date <= ${today}) AS leads_7,
      (SELECT COALESCE(SUM(spend),0)::float8 FROM meta_campaigns_daily m WHERE m.client_id=c.id AND m.date > ${d14} AND m.date <= ${d7}) AS spend_prev,
      (SELECT COALESCE(SUM(leads),0)::int FROM meta_campaigns_daily m WHERE m.client_id=c.id AND m.date > ${d14} AND m.date <= ${d7}) AS leads_prev,
      (SELECT COALESCE(SUM(spend),0)::float8 FROM meta_campaigns_daily m WHERE m.client_id=c.id AND m.date >= ${d3}) AS spend_last3,
      (SELECT COALESCE(SUM(spend),0)::float8 FROM meta_campaigns_daily m WHERE m.client_id=c.id AND m.date >= ${d9} AND m.date < ${d3}) AS spend_before3,
      (SELECT COUNT(*)::int FROM bling_orders b WHERE b.client_id=c.id AND b.order_date > ${d7} AND b.order_date <= ${today}) AS orders_7,
      (SELECT COUNT(*)::int FROM bling_orders b WHERE b.client_id=c.id AND b.order_date > ${d14} AND b.order_date <= ${d7}) AS orders_prev,
      (SELECT COUNT(*)::int FROM tasks t WHERE t.client_id=c.id AND t.status <> 'concluido' AND t.due_date < ${today}) AS tasks_late,
      (SELECT COUNT(*)::int FROM tasks t WHERE t.client_id=c.id AND t.status <> 'concluido' AND t.due_date < ${today} AND t.priority='urgente') AS tasks_late_urgent,
      (SELECT COUNT(*)::int FROM contracts_payments p WHERE p.client_id=c.id AND p.status='pendente' AND p.due_date < ${today}) AS payments_late
    FROM clients c JOIN companies co ON co.id = c.company_id
    WHERE c.contract_status IN ('ativo', 'pausado') ${cf}
    ORDER BY co.sort_order, c.name
  `);

  const order: Record<HealthStatus, number> = { verde: 0, amarelo: 1, vermelho: 2 };
  const out: ClientHealth[] = [];
  for (const r of res.rows as Record<string, unknown>[]) {
    const reasons: ClientHealth["reasons"] = [];
    const num = (k: string) => Number(r[k] ?? 0);

    const cpl7 = num("leads_7") ? num("spend_7") / num("leads_7") : null;
    const cplPrev = num("leads_prev") ? num("spend_prev") / num("leads_prev") : null;
    if (cpl7 != null && cplPrev != null && cplPrev > 0) {
      const delta = cpl7 / cplPrev - 1;
      if (delta > 0.5) reasons.push({ level: "vermelho", text: `CPL subiu ${Math.round(delta * 100)}% na semana` });
      else if (delta > 0.2) reasons.push({ level: "amarelo", text: `CPL subiu ${Math.round(delta * 100)}% na semana` });
    } else if (num("spend_7") > 0 && num("leads_7") === 0 && num("leads_prev") > 0) {
      reasons.push({ level: "vermelho", text: "Campanhas gastando sem gerar leads nesta semana" });
    }
    if (num("spend_before3") > 0 && num("spend_last3") === 0) {
      reasons.push({ level: "vermelho", text: "Campanha parou de veicular (3 dias sem gasto)" });
    }
    const o7 = num("orders_7");
    const oPrev = num("orders_prev");
    if (oPrev >= 3) {
      const drop = 1 - o7 / oPrev;
      if (drop > 0.6) reasons.push({ level: "vermelho", text: `Pedidos caíram ${Math.round(drop * 100)}% na semana` });
      else if (drop > 0.3) reasons.push({ level: "amarelo", text: `Pedidos caíram ${Math.round(drop * 100)}% na semana` });
    }
    const late = num("tasks_late");
    if (late > 0) {
      const lvl: HealthStatus = late >= 3 || num("tasks_late_urgent") > 0 ? "vermelho" : "amarelo";
      reasons.push({ level: lvl, text: late === 1 ? "1 tarefa atrasada" : `${late} tarefas atrasadas` });
    }
    if (num("payments_late") > 0) reasons.push({ level: "amarelo", text: "Pagamento em atraso" });

    const autoStatus = reasons.reduce<HealthStatus>((acc, x) => (order[x.level] > order[acc] ? x.level : acc), "verde");
    const manualStatus = r.health_manual_status as HealthStatus | null;
    out.push({
      clientId: String(r.id),
      clientName: String(r.name),
      companyId: num("company_id"),
      companySlug: String(r.slug),
      companyName: String(r.company_name),
      status: manualStatus ?? autoStatus,
      autoStatus,
      reasons,
      manual: manualStatus
        ? { status: manualStatus, reason: (r.health_manual_reason as string) ?? null, at: r.health_manual_at ? String(r.health_manual_at) : null }
        : null,
    });
  }
  return out;
}

export function healthCounts(list: ClientHealth[]) {
  return {
    verde: list.filter((h) => h.status === "verde").length,
    amarelo: list.filter((h) => h.status === "amarelo").length,
    vermelho: list.filter((h) => h.status === "vermelho").length,
  };
}
