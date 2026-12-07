import { NextResponse } from "next/server";
import { PatientError, currentViewer, deletePatientLead } from "@/lib/data/patients";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const viewer = await currentViewer();
  if (!viewer) return NextResponse.json({ ok: false, error: "Não autorizado" }, { status: 401 });
  if (viewer.kind !== "owner") return NextResponse.json({ ok: false, error: "Só o dono exclui leads" }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    return NextResponse.json(await deletePatientLead(String(b.leadId ?? "")));
  } catch (e) {
    if (e instanceof PatientError) return NextResponse.json({ ok: false, error: e.message }, { status: 400 });
    throw e;
  }
}
