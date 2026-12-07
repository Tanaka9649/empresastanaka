import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

// Números para a TV da sala de reunião (só dono — middleware já protege).
export async function GET() {
  const db = getDb();
  const res = await db.execute(sql`
    WITH c AS (
      SELECT DISTINCT c.id, c.name FROM clients c
      WHERE EXISTS (SELECT 1 FROM meta_form_leads l WHERE l.client_id = c.id)
         OR EXISTS (SELECT 1 FROM meta_campaigns_daily m WHERE m.client_id = c.id AND m.date >= (now() AT TIME ZONE 'America/Sao_Paulo')::date - 30)
    )
    SELECT c.id, c.name,
      (SELECT count(*) FROM meta_form_leads l WHERE l.client_id = c.id
         AND (COALESCE(l.lead_created_at, l.created_at) AT TIME ZONE 'America/Sao_Paulo')::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date)::int AS hoje,
      (SELECT count(*) FROM meta_form_leads l WHERE l.client_id = c.id
         AND (COALESCE(l.lead_created_at, l.created_at) AT TIME ZONE 'America/Sao_Paulo')::date >= (now() AT TIME ZONE 'America/Sao_Paulo')::date - 6)::int AS leads7,
      (SELECT COALESCE(sum(spend),0) FROM meta_campaigns_daily m WHERE m.client_id = c.id
         AND m.date >= (now() AT TIME ZONE 'America/Sao_Paulo')::date - 6)::float8 AS gasto7,
      (SELECT COALESCE(sum(leads),0) FROM meta_campaigns_daily m WHERE m.client_id = c.id
         AND m.date >= (now() AT TIME ZONE 'America/Sao_Paulo')::date - 6)::int AS metaLeads7
    FROM c ORDER BY c.name`);
  const rows = ((res as unknown as { rows?: unknown[] }).rows ?? (res as unknown as unknown[])) as Record<string, unknown>[];
  const clientes = rows.map((r) => {
    const gasto = Number(r.gasto7 ?? 0);
    const leads = Number(r.metaleads7 ?? r.metaLeads7 ?? 0) || Number(r.leads7 ?? 0);
    return {
      id: String(r.id),
      nome: String(r.name),
      hoje: Number(r.hoje ?? 0),
      leads7: Number(r.leads7 ?? 0),
      gasto7: gasto,
      cpl7: gasto > 0 && leads > 0 ? gasto / leads : null,
    };
  });
  return NextResponse.json({ atualizado: new Date().toISOString(), clientes });
}
