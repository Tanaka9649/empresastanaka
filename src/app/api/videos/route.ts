import { NextResponse } from "next/server";
import { contaAtiva, listarContas } from "@/lib/postagens";
import { criarJob, painelVideos, type Opcoes } from "@/lib/videos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const [contas, p] = await Promise.all([listarContas(), painelVideos()]);
  return NextResponse.json({ contas, ...p });
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { conta?: string; entrada?: { url?: string; nome?: string }; opcoes?: Opcoes; instrucao?: string };
  const conta = b.conta ? await contaAtiva(b.conta) : null;
  if (!conta) return NextResponse.json({ ok: false, error: "Escolha a marca." }, { status: 400 });
  if (!b.entrada?.url?.startsWith("https://")) return NextResponse.json({ ok: false, error: "Envie o vídeo bruto." }, { status: 400 });
  const id = await criarJob({ conta: conta.slug, entrada: { url: b.entrada.url, nome: b.entrada.nome ?? "video.mp4" }, opcoes: b.opcoes ?? {}, instrucao: b.instrucao?.slice(0, 2000) || null });
  return NextResponse.json({ ok: true, id });
}
