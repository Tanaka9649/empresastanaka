import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

const PERIODOS = { hoje: [0, 0], ontem: [1, 1], "7d": [6, 0], "30d": [29, 0], mes: [-1, 0] } as const;
type Periodo = keyof typeof PERIODOS;

/** Números de TODAS as empresas para o painel fixo do escritório (só dono — middleware protege) */
export async function GET(req: Request) {
  const p = (new URL(req.url).searchParams.get("periodo") ?? "7d") as Periodo;
  const periodo: Periodo = p in PERIODOS ? p : "7d";
  const [ini, fim] = PERIODOS[periodo];
  const hoje = sql`(now() AT TIME ZONE 'America/Sao_Paulo')::date`;
  const de = ini === -1 ? sql`date_trunc('month', ${hoje})::date` : sql`(${hoje} - ${ini}::int)`;
  const ate = sql`(${hoje} - ${fim}::int)`;
  const dia = sql`(COALESCE(l.lead_created_at, l.created_at) AT TIME ZONE 'America/Sao_Paulo')::date`;
  const db = getDb();
  const res = await db.execute(sql`
    SELECT c.id, c.name,
      (SELECT count(*) FROM meta_form_leads l WHERE l.client_id = c.id AND ${dia} BETWEEN ${de} AND ${ate})::int AS leads_form,
      (SELECT count(*) FROM meta_form_leads l WHERE l.client_id = c.id AND ${dia} = ${hoje})::int AS hoje,
      (SELECT count(*) FROM meta_form_leads l WHERE l.client_id = c.id AND l.status = 'novo'
         AND COALESCE(l.lead_created_at, l.created_at) < now() - interval '24 hours')::int AS parados,
      (SELECT COALESCE(sum(spend),0) FROM meta_campaigns_daily m WHERE m.client_id = c.id AND m.date BETWEEN ${de} AND ${ate})::float8 AS gasto,
      (SELECT COALESCE(sum(leads),0) FROM meta_campaigns_daily m WHERE m.client_id = c.id AND m.date BETWEEN ${de} AND ${ate})::int AS leads_meta,
      (SELECT max(date) FROM meta_campaigns_daily m WHERE m.client_id = c.id)::text AS ultimo_sync,
      to_char(${de}, 'DD/MM') AS de_txt, to_char(${ate}, 'DD/MM') AS ate_txt
    FROM clients c
    ORDER BY c.name`);
  const rows = ((res as unknown as { rows?: unknown[] }).rows ?? (res as unknown as unknown[])) as Record<string, unknown>[];
  const clientes = rows.map((r) => {
    const gasto = Number(r.gasto ?? 0);
    const leadsMeta = Number(r.leads_meta ?? 0);
    const leadsForm = Number(r.leads_form ?? 0);
    const leads = Math.max(leadsMeta, leadsForm);
    return {
      id: String(r.id),
      nome: String(r.name),
      leads,
      hoje: Number(r.hoje ?? 0),
      parados: Number(r.parados ?? 0),
      gasto,
      cpl: gasto > 0 && leads > 0 ? gasto / leads : null,
      sincronizado: r.ultimo_sync ? String(r.ultimo_sync) : null,
    };
  });
  const r0 = rows[0] ?? {};
  return NextResponse.json({
    atualizado: new Date().toISOString(),
    periodo,
    intervalo: { de: String(r0.de_txt ?? ""), ate: String(r0.ate_txt ?? "") },
    clientes,
  });
}
