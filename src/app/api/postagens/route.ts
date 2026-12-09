import { NextResponse } from "next/server";
import { contaAtiva, criarPost, listarContas, listarPosts, validarParaAgendar, type Midia } from "@/lib/postagens";
import { redesDisponiveis, validarRedes } from "@/lib/redes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const [contas, posts, redes] = await Promise.all([listarContas(), listarPosts(), redesDisponiveis().catch(() => ({}))]);
  return NextResponse.json({ contas, posts, redes });
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as {
    conta?: string; formato?: string; legenda?: string; legendaAprovada?: boolean; legendaPor?: string; agendadoPara?: string; media?: Midia[]; titulo?: string; agendar?: boolean; redes?: string[]; tiktok?: { privacy?: string; comment?: boolean; duet?: boolean; stitch?: boolean; brand_organic?: boolean; branded?: boolean };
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
    redes: (b.redes ?? ["instagram"]).filter((r) => ["instagram", "facebook", "youtube", "tiktok"].includes(r)),
  };
  const tiktok_opts = d.redes.includes("tiktok") && b.tiktok ? { privacy: b.tiktok.privacy ?? "", comment: !!b.tiktok.comment, duet: !!b.tiktok.duet, stitch: !!b.tiktok.stitch, brand_organic: !!b.tiktok.brand_organic, branded: !!b.tiktok.branded } : null;
  if (b.agendar && d.redes.includes("tiktok") && !tiktok_opts?.privacy) return NextResponse.json({ ok: false, error: "Escolha quem pode ver o vídeo no TikTok." }, { status: 400 });
  if (!d.redes.length) return NextResponse.json({ ok: false, error: "Escolha pelo menos uma rede." }, { status: 400 });
  if (b.agendar) {
    const erro = validarParaAgendar({ ...d, account_status: conta.status });
    const disp = ((await redesDisponiveis()) as Record<string, string[]>)[conta.slug] ?? [];
    const erroRedes = erro ?? validarRedes(conta.slug, d.redes, media, disp as never);
    if (erroRedes) return NextResponse.json({ ok: false, error: erroRedes }, { status: 400 });
  }
  const id = await criarPost({ ...d, tiktok_opts, status: b.agendar ? "agendado" : "rascunho" });
  return NextResponse.json({ ok: true, id });
}
