import { NextResponse } from "next/server";
import { apagarModelo, apagarModeloCapa, listarModelos, listarModelosCapa, salvarModelo, salvarModeloCapa } from "@/lib/esteira/modelos";
import { sessaoAtual, pode } from "@/lib/equipe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const s = await sessaoAtual();
  if (!s) return NextResponse.json({ ok: false, error: "Não autorizado" }, { status: 401 });
  try {
    if (new URL(req.url).searchParams.get("tipo") === "capa") return NextResponse.json({ ok: true, modelos: await listarModelosCapa() });
    if (new URL(req.url).searchParams.get("tipo") === "todos") { const [estilo, capa] = await Promise.all([listarModelos(), listarModelosCapa()]); return NextResponse.json({ ok: true, estilo, capa }); }
    return NextResponse.json({ ok: true, modelos: await listarModelos() });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const s = await sessaoAtual();
  if (!s || !pode(s.papel, "editar")) return NextResponse.json({ ok: false, error: "Você não tem permissão para salvar modelos." }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    if (b.tipo === "capa") {
      if (b.acao === "apagar") await apagarModeloCapa(String(b.id ?? ""));
      else await salvarModeloCapa(String(b.nome ?? ""), (b.config ?? {}) as Record<string, unknown>, s.nome);
      return NextResponse.json({ ok: true, modelos: await listarModelosCapa() });
    }
    if (b.acao === "apagar") await apagarModelo(String(b.id ?? ""));
    else await salvarModelo(String(b.nome ?? ""), (b.config ?? {}) as Record<string, unknown>, s.nome);
    return NextResponse.json({ ok: true, modelos: await listarModelos() });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
