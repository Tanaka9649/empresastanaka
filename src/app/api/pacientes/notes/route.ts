import { NextResponse } from "next/server";
import { PatientError, currentViewer, savePatientNotes } from "@/lib/data/patients";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const viewer = await currentViewer();
  if (!viewer) return NextResponse.json({ ok: false, error: "Não autorizado" }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    return NextResponse.json(
      await savePatientNotes(viewer.kind === "client" ? viewer.clientId : null, String(b.leadId ?? ""), String(b.notes ?? "")),
    );
  } catch (e) {
    if (e instanceof PatientError) return NextResponse.json({ ok: false, error: e.message }, { status: 400 });
    throw e;
  }
}
