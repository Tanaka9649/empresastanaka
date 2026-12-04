import { NextResponse } from "next/server";
import { PatientError, currentViewer, movePatientLead } from "@/lib/data/patients";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const viewer = await currentViewer();
  if (!viewer) return NextResponse.json({ ok: false, error: "Não autorizado" }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const r = await movePatientLead({
      scopeClientId: viewer.kind === "client" ? viewer.clientId : null,
      leadId: String(b.leadId ?? ""),
      stage: String(b.stage ?? ""),
      orderedIds: Array.isArray(b.orderedIds) ? b.orderedIds.map(String) : undefined,
      lostReason: typeof b.lostReason === "string" ? b.lostReason : null,
      by: viewer.kind === "client" ? viewer.username : "tanaka",
    });
    return NextResponse.json(r);
  } catch (e) {
    if (e instanceof PatientError) return NextResponse.json({ ok: false, error: e.message }, { status: 400 });
    throw e;
  }
}
