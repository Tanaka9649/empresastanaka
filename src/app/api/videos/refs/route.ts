import { NextResponse } from "next/server";
import { contaAtiva } from "@/lib/postagens";
import { criarRef, excluirRef } from "@/lib/videos";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { conta?: string; url?: string; nome?: string; nota?: string };
  const conta = b.conta ? await contaAtiva(b.conta) : null;
  if (!conta || !b.url?.startsWith("https://")) return NextResponse.json({ ok: false, error: "Marca e vídeo são obrigatórios." }, { status: 400 });
  await criarRef(conta.slug, b.url, b.nome ?? null, b.nota?.slice(0, 2000) ?? null);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false }, { status: 400 });
  await excluirRef(id);
  return NextResponse.json({ ok: true });
}
