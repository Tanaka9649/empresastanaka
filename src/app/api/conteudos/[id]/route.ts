import { NextResponse } from "next/server";
import { atualizarCard, criarCard, obterCard, type Card } from "@/lib/conteudos";

export const runtime = "nodejs";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = (await req.json().catch(() => ({}))) as Partial<Card> & { acao?: string };
  if (b.acao === "duplicar") {
    const c = await obterCard(id);
    if (!c) return NextResponse.json({ ok: false }, { status: 404 });
    const novo = await criarCard({ ...c, titulo: `${c.titulo} (cópia)`, status: c.status, video_url: null });
    return NextResponse.json({ ok: true, id: novo });
  }
  if (b.acao === "arquivar") {
    await atualizarCard(id, { status: "arquivado" });
    return NextResponse.json({ ok: true });
  }
  const { acao: _a, ...d } = b;
  void _a;
  await atualizarCard(id, d);
  return NextResponse.json({ ok: true });
}
