import { NextResponse } from "next/server";
import { atualizarPost, contaAtiva, obterPost, validarParaAgendar } from "@/lib/postagens";
import { limparErrosRedes } from "@/lib/redes";

export const runtime = "nodejs";

/** Ações na tela: agendar, cancelar, tentar de novo, excluir, editar legenda */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const post = await obterPost(id).catch(() => null);
  if (!post) return NextResponse.json({ ok: false, error: "Postagem não encontrada." }, { status: 404 });
  const b = (await req.json().catch(() => ({}))) as { acao?: string; legenda?: string; legendaAprovada?: boolean; agendadoPara?: string };
  switch (b.acao) {
    case "cancelar":
      if (post.status !== "agendado") return NextResponse.json({ ok: false, error: "Só dá para cancelar o que está agendado." }, { status: 400 });
      await atualizarPost(id, { status: "cancelado" });
      break;
    case "excluir":
      if (["publicando", "publicado"].includes(post.status)) return NextResponse.json({ ok: false, error: "Post publicado não é apagado das redes por aqui." }, { status: 400 });
      await atualizarPost(id, { status: "excluido" });
      break;
    case "agendar":
    case "tentar_de_novo": {
      const conta = await contaAtiva(post.account_slug);
      const quando = b.acao === "tentar_de_novo" ? new Date().toISOString() : (b.agendadoPara ?? post.agendado_para);
      const legenda = b.legenda ?? post.legenda;
      const aprovada = b.legendaAprovada ?? post.legenda_aprovada;
      const erro = validarParaAgendar({ redes: post.redes, account_status: conta?.status, media: post.media, formato: post.formato, legenda, legenda_aprovada: aprovada, agendado_para: quando });
      if (erro) return NextResponse.json({ ok: false, error: erro }, { status: 400 });
      if (b.acao === "tentar_de_novo") await limparErrosRedes(id);
      await atualizarPost(id, { status: "agendado", agendado_para: quando, legenda, legenda_aprovada: aprovada, erro: null });
      break;
    }
    default:
      return NextResponse.json({ ok: false, error: "Ação inválida." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
