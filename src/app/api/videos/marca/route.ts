import { NextResponse } from "next/server";
import { contaAtiva } from "@/lib/postagens";
import { nota, salvarMarca } from "@/lib/videos";

export const runtime = "nodejs";

export async function PUT(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { conta?: string; logo_url?: string; cores?: string; cta_texto?: string; manual?: string; anotacao?: string };
  const conta = b.conta ? await contaAtiva(b.conta) : null;
  if (!conta) return NextResponse.json({ ok: false, error: "Marca inválida." }, { status: 400 });
  await salvarMarca(conta.slug, { logo_url: b.logo_url, cores: b.cores?.slice(0, 300), cta_texto: b.cta_texto?.slice(0, 300), manual: b.manual?.slice(0, 6000) });
  if (b.anotacao) await nota(conta.slug, "anotacao", b.anotacao);
  return NextResponse.json({ ok: true });
}
