import { NextResponse } from "next/server";
import { listarContas } from "@/lib/postagens";
import { criarCard, listarCards, type Card } from "@/lib/conteudos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const [contas, cards] = await Promise.all([listarContas(), listarCards()]);
  return NextResponse.json({ contas, cards });
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Partial<Card> & { titulos?: string[] };
  // vários de uma vez (uma ideia por linha)
  const titulos = (b.titulos ?? (b.titulo ? [b.titulo] : [])).map((t) => t.trim()).filter(Boolean).slice(0, 30);
  if (!titulos.length) return NextResponse.json({ ok: false, error: "Escreva o título." }, { status: 400 });
  const ids = [];
  for (const titulo of titulos) ids.push(await criarCard({ ...b, titulo }));
  return NextResponse.json({ ok: true, ids });
}
