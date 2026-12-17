import { NextResponse } from "next/server";
import { motorAutorizado, receber, resultadoEnvio, sincronizar, type EstadoMotor, type Recebida } from "@/lib/atendimento/motor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * API do motor de WhatsApp do Atendimento (roda na VPS). Header: Authorization: Bearer <token>
 *  POST sync      {estados:[{clinicaId,status,numero?,qr?}]} → {sessoes:[{clinicaId,nome,quer}], enviar:[{id,clinicaId,tipo,destino,texto,midiaUrl}]}
 *  POST enviado   {id, waMessageId?, erro?, numeroReal?}
 *  POST recebido  {clinicaId, de, grupo?, texto?, citado?, doCelular?, para?, midiaBase64?, midiaTipo?, waMessageId?}
 */
export async function POST(req: Request, { params }: { params: Promise<{ acao: string }> }) {
  if (!(await motorAutorizado(req))) return NextResponse.json({ ok: false, error: "token inválido" }, { status: 401 });
  const { acao } = await params;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    if (acao === "sync") return NextResponse.json({ ok: true, ...(await sincronizar((b.estados as EstadoMotor[]) ?? [])) });
    if (acao === "enviado") { await resultadoEnvio(b as never); return NextResponse.json({ ok: true }); }
    if (acao === "recebido") return NextResponse.json(await receber(b as unknown as Recebida));
    return NextResponse.json({ ok: false, error: "ação inválida" }, { status: 404 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
