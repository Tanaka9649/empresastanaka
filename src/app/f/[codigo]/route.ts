import { NextResponse } from "next/server";
import { registrarClique } from "@/lib/funil";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Link curto das peças do funil: conta o clique e abre o WhatsApp com a frase do gatilho. */
export async function GET(_req: Request, ctx: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await ctx.params;
  const destino = await registrarClique(codigo.slice(0, 20)).catch(() => null);
  if (!destino) return new NextResponse("Link não encontrado.", { status: 404 });
  return NextResponse.redirect(destino, 302);
}
