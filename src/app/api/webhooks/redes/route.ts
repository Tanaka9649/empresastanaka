import { NextResponse } from "next/server";
import { processarRedes } from "@/lib/redes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Publica no Facebook/YouTube/TikTok o que já venceu (header X-Webhook-Secret). */
export async function GET() {
  return NextResponse.json({ ok: true, feitos: await processarRedes() });
}
