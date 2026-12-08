import { NextResponse } from "next/server";
import { contaAtiva, criarPost, listarContas, listarPosts, validarParaAgendar, type Midia } from "@/lib/postagens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const [contas, posts] = await Promise.all([listarContas(), listarPosts()]);
  return NextResponse.json({ contas, posts });
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as {
    conta?: string; formato?: string; legenda?: string; legendaAprovada?: boolean; legendaPor?: string; agendadoPara?: string; media?: Midia[]; titulo?: string; agendar?: boolean;
  };
  const conta = b.conta ? await contaAtiva(b.conta) : null;
  if (!conta) return NextResponse.json({ ok: false, error: "Empresa inválida." }, { status: 400 });
  const media = (b.media ?? []).filter((m) => typeof m?.url === "string" && m.url.startsWith("https://")).slice(0, 10);
  const d = {
    account_slug: conta.slug,
    formato: ["auto", "feed", "carrossel", "reels", "story"].includes(b.formato ?? "") ? b.formato! : "auto",
    legenda: b.legenda?.slice(0, 2200) ?? null,
    legenda_aprovada: !!b.legendaAprovada,
    legenda_por: b.legendaPor ?? null,
    agendado_para: b.agendadoPara ?? null,
    media,
    titulo: b.titulo?.slice(0, 120) ?? null,
  };
  if (b.agendar) {
    const erro = validarParaAgendar({ ...d, account_status: conta.status });
    if (erro) return NextResponse.json({ ok: false, error: erro }, { status: 400 });
  }
  const id = await criarPost({ ...d, status: b.agendar ? "agendado" : "rascunho" });
  return NextResponse.json({ ok: true, id });
}
