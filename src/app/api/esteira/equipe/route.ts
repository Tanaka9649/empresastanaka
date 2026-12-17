import { NextResponse } from "next/server";
import { atualizarMembro, criarMembro, listarEquipe, sessaoAtual } from "@/lib/equipe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const PAPEIS = ["ver", "editar", "aprovar"] as const;

async function soDono() {
  const s = await sessaoAtual();
  return s?.papel === "dono";
}

export async function GET() {
  if (!(await soDono())) return NextResponse.json({ ok: false, error: "Só o dono gerencia a equipe." }, { status: 403 });
  return NextResponse.json({ ok: true, equipe: await listarEquipe() });
}

export async function POST(req: Request) {
  if (!(await soDono())) return NextResponse.json({ ok: false, error: "Só o dono gerencia a equipe." }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const papel = PAPEIS.includes(b.papel as never) ? (b.papel as (typeof PAPEIS)[number]) : undefined;
  const area = b.area === "marketing" || b.area === "estudio" ? b.area : undefined;
  try {
    if (b.acao === "criar") {
      await criarMembro({ nome: String(b.nome ?? "").slice(0, 80) || String(b.email), email: String(b.email ?? ""), senha: String(b.senha ?? ""), papel: papel ?? "ver", area });
    } else if (b.acao === "atualizar") {
      await atualizarMembro(String(b.id), { papel, ativo: typeof b.ativo === "boolean" ? b.ativo : undefined, senha: b.senha ? String(b.senha) : undefined, area });
    } else throw new Error("ação inválida");
    return NextResponse.json({ ok: true, equipe: await listarEquipe() });
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: /duplicate|unique/i.test(m) ? "Esse e-mail já está cadastrado." : m }, { status: 400 });
  }
}
