import { NextResponse } from "next/server";
import { getDb, schema } from "@/lib/db";

/**
 * Entrada de dados do n8n. A autenticação (header X-Webhook-Secret) é feita no middleware.
 * Etapa 1: recebe, valida o JSON e registra em agent_actions_log (status "pendente").
 * Etapas 3/4: cada tipo passa a gravar nas tabelas de destino (crm_leads, meta_campaigns_daily, etc.).
 */
const TIPOS = ["crm-lead", "meta-metrics", "meta-lead-form", "bling", "cakto"] as const;

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ tipo: string }> }) {
  const { tipo } = await params;
  if (!(TIPOS as readonly string[]).includes(tipo)) {
    return NextResponse.json({ ok: false, error: `Webhook desconhecido: ${tipo}` }, { status: 404 });
  }
  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Corpo precisa ser JSON válido" }, { status: 400 });
  }
  const [row] = await getDb()
    .insert(schema.agentActionsLog)
    .values({ direction: "entrada", source: "n8n", action: tipo, endpoint: `/api/webhooks/${tipo}`, payload, status: "pendente" })
    .returning({ id: schema.agentActionsLog.id });
  return NextResponse.json({ ok: true, received: tipo, logId: row.id }, { status: 202 });
}

export function GET() {
  return NextResponse.json({ ok: false, error: "Use POST" }, { status: 405 });
}
