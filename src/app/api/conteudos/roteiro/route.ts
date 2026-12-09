import { NextResponse } from "next/server";
import { AgentError, askAgentText } from "@/lib/agents";
import { contaAtiva } from "@/lib/postagens";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Luiz escreve um roteiro curto de gravação para o card */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { conta?: string; titulo?: string; formato?: string; redes?: string[]; ideia?: string; ref?: string; ator?: string | null; objetivo?: string | null };
  if (!b.titulo?.trim()) return NextResponse.json({ ok: false, error: "Card sem título." }, { status: 400 });
  const conta = b.conta ? await contaAtiva(b.conta) : null;
  const prompt =
    `[Tarefa da plataforma: ROTEIRO DE GRAVAÇÃO para o Tanaka gravar]\n` +
    `Marca: ${conta?.nome ?? "não definida"}\nTema: ${b.titulo}\nFormato: ${b.formato ?? "reels"} · Redes: ${(b.redes ?? []).join(", ") || "Instagram"}\n` +
    (b.ideia?.trim() ? `Anotações do Tanaka: ${b.ideia.slice(0, 1500)}\n` : "") +
    (b.ref ? `Referência: ${b.ref}\n` : "") +
    (b.objetivo?.trim() ? `OBJETIVO/PILAR do vídeo (o roteiro inteiro deve servir a isso): ${b.objetivo.slice(0, 500)}\n` : "") +
    (b.ator?.trim() ? `Quem vai gravar (escreva as falas para essa pessoa): ${b.ator.slice(0, 100)}\n` : "") +
    `Entregue SÓ o roteiro, pronto para ler na gravação, neste formato:\nGANCHO (0–3s): ...\nDESENVOLVIMENTO: 3 a 5 falas curtas\nCTA: ...\nCENA/B-ROLL: sugestões curtas\nDURAÇÃO ESTIMADA: ...\nSiga o tom e as regras da marca.`;
  try {
    const day = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }).replace(/-/g, "");
    const roteiro = await askAgentText("criativo", prompt, `conteudos-roteiro-${day}`);
    return NextResponse.json({ ok: true, roteiro: roteiro.replace(/^```\w*\n?|```$/g, "").trim() });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof AgentError ? e.message : "Falha ao falar com o Luiz." }, { status: 502 });
  }
}
