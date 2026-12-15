import { NextResponse } from "next/server";
import { listarFluxos, restaurarModelo, salvarFluxo } from "@/lib/esteira/fluxos";
import type { TipoFluxo } from "@/lib/esteira/blocos";
import { sessaoAtual, pode } from "@/lib/equipe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const s = await sessaoAtual();
  if (!s) return NextResponse.json({ ok: false, error: "Não autorizado" }, { status: 401 });
  const conta = new URL(req.url).searchParams.get("conta") ?? "cp";
  return NextResponse.json({ ok: true, fluxos: await listarFluxos(conta), papel: s.papel });
}

export async function POST(req: Request) {
  const s = await sessaoAtual();
  if (!s || !pode(s.papel, "editar")) return NextResponse.json({ ok: false, error: "Você não tem permissão para editar fluxos." }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const conta = String(b.conta ?? "cp");
  const tipo = String(b.tipo ?? "") as TipoFluxo;
  try {
    if (b.acao === "restaurar") await restaurarModelo(conta, tipo, s.nome);
    else await salvarFluxo(conta, tipo, { nodes: b.nodes as never, edges: b.edges as never, ativo: typeof b.ativo === "boolean" ? b.ativo : undefined, por: s.nome });
    return NextResponse.json({ ok: true, fluxos: await listarFluxos(conta) });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
