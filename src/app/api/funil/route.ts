import { NextResponse } from "next/server";
import { atualizarPeca, criarPeca, excluirPeca, obterFunil, salvarConfigFunil } from "@/lib/funil";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const conta = new URL(req.url).searchParams.get("conta") ?? "cp";
  return NextResponse.json({ ok: true, ...(await obterFunil(conta)) });
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const conta = String(b.conta ?? "cp");
  try {
    if (b.acao === "config") await salvarConfigFunil(conta, b as never);
    else if (b.acao === "nova") {
      const etapa = Number(b.etapa);
      const titulo = String(b.titulo ?? "").trim();
      if (!(etapa >= 1 && etapa <= 8) || !titulo) return NextResponse.json({ ok: false, error: "Informe a etapa e o título." }, { status: 400 });
      await criarPeca(conta, { etapa, titulo: titulo.slice(0, 160), formato: String(b.formato ?? "reels"), ramo: b.ramo ? String(b.ramo) : null });
    } else if (b.acao === "atualizar") await atualizarPeca(String(b.id), b as never);
    else if (b.acao === "excluir") await excluirPeca(String(b.id));
    else return NextResponse.json({ ok: false, error: "ação desconhecida" }, { status: 400 });
    return NextResponse.json({ ok: true, ...(await obterFunil(conta)) });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
