import { NextResponse } from "next/server";
import { AgentError, askAgentText } from "@/lib/agents";
import { contaAtiva } from "@/lib/postagens";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Luiz (criativo) sugere a legenda; o Tanaka valida na tela */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { conta?: string; formato?: string; tema?: string; legendaAtual?: string; midias?: number };
  const conta = b.conta ? await contaAtiva(b.conta) : null;
  if (!conta) return NextResponse.json({ ok: false, error: "Escolha a empresa." }, { status: 400 });
  const prompt =
    `[Tarefa da plataforma Tanaka Metrics Control: escrever LEGENDA de Instagram para aprovação do Tanaka]\n` +
    `Empresa/perfil: ${conta.nome}${conta.ig_user ? ` (@${conta.ig_user})` : ""}\n` +
    `Formato: ${b.formato ?? "auto"}${b.midias ? ` com ${b.midias} mídia(s)` : ""}\n` +
    (b.tema?.trim() ? `Tema/briefing do Tanaka: ${b.tema.trim().slice(0, 1500)}\n` : "") +
    (b.legendaAtual?.trim() ? `Versão atual para melhorar: ${b.legendaAtual.trim().slice(0, 2200)}\n` : "") +
    `Siga o tom e as regras da marca que você conhece. Entregue SÓ a legenda final pronta para colar (com quebras de linha, CTA e hashtags se fizer sentido), sem comentários antes ou depois.`;
  try {
    const day = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }).replace(/-/g, "");
    const legenda = await askAgentText("criativo", prompt, `postagens-legenda-${day}`);
    return NextResponse.json({ ok: true, legenda: legenda.replace(/^```\w*\n?|```$/g, "").trim() });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof AgentError ? e.message : "Falha ao falar com o Luiz." }, { status: 502 });
  }
}
