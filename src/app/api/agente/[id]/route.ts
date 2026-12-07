import { NextResponse } from "next/server";
import { AgentError, askAgent, askAgentStream, isAgentId } from "@/lib/agents";
import { getOfficeBriefing } from "@/lib/office-briefing";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Conversa com um agente do Hermes (só o dono: o middleware bloqueia /api para os demais) */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isAgentId(id)) return NextResponse.json({ ok: false, error: "Agente inválido" }, { status: 400 });
  const b = (await req.json().catch(() => ({}))) as { text?: string; sessionId?: string; context?: string };
  const text = String(b.text ?? "").trim().slice(0, 2000);
  if (!text) return NextResponse.json({ ok: false, error: "Mensagem vazia" }, { status: 400 });
  const day = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }).replace(/-/g, "");
  const sessionId = (b.sessionId && /^[\w-]{3,80}$/.test(b.sessionId) ? b.sessionId : `escritorio-${id}-${day}`).slice(0, 80);
  const briefing = await getOfficeBriefing().catch(() => "");
  const ctx = [b.context?.slice(0, 1000), briefing].filter(Boolean).join("\n");
  if (new URL(req.url).searchParams.get("stream") === "1") {
    try {
      const stream = await askAgentStream(id, text, sessionId, ctx);
      return new Response(stream, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
    } catch (e) {
      const msg = e instanceof AgentError ? e.message : "Falha ao falar com o agente.";
      return NextResponse.json({ ok: false, error: msg }, { status: 502 });
    }
  }
  try {
    const reply = await askAgent(id, text, sessionId, ctx);
    return NextResponse.json({ ok: true, reply });
  } catch (e) {
    const msg = e instanceof AgentError ? e.message : "Falha ao falar com o agente.";
    return NextResponse.json({ ok: false, error: msg }, { status: 502 });
  }
}
