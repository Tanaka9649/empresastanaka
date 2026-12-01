import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { todayISO } from "@/lib/format";

export type UrgentTask = {
  id: string;
  title: string;
  dueDate: string | null;
  priority: string;
  status: string;
  assignee: string;
  companySlug: string;
  companyName: string;
  clientName: string | null;
  late: boolean;
};

/** Demandas do dia: atrasadas, vencendo hoje ou marcadas como urgentes (não concluídas) */
export async function getUrgentTasks(companyId?: number, limit = 12): Promise<UrgentTask[]> {
  const db = getDb();
  const today = todayISO();
  const cf = companyId ? sql`AND t.company_id = ${companyId}` : sql``;
  const res = await db.execute(sql`
    SELECT t.id, t.title, t.due_date::text AS due_date, t.priority, t.status, t.assignee,
           co.slug, co.name AS company_name, c.name AS client_name
    FROM tasks t
    JOIN companies co ON co.id = t.company_id
    LEFT JOIN clients c ON c.id = t.client_id
    WHERE t.status <> 'concluido' ${cf}
      AND (t.due_date <= ${today} OR t.priority = 'urgente')
    ORDER BY (t.due_date < ${today}) DESC, t.due_date ASC NULLS LAST,
             CASE t.priority WHEN 'urgente' THEN 0 WHEN 'alta' THEN 1 WHEN 'media' THEN 2 ELSE 3 END
    LIMIT ${limit}
  `);
  return (res.rows as Record<string, unknown>[]).map((r) => ({
    id: String(r.id),
    title: String(r.title),
    dueDate: (r.due_date as string) ?? null,
    priority: String(r.priority),
    status: String(r.status),
    assignee: String(r.assignee),
    companySlug: String(r.slug),
    companyName: String(r.company_name),
    clientName: (r.client_name as string) ?? null,
    late: !!r.due_date && String(r.due_date) < today,
  }));
}
