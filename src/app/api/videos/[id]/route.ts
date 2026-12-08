import { NextResponse } from "next/server";
import { criarPost } from "@/lib/postagens";
import { criarJob, mudarJob, nota, obterJob } from "@/lib/videos";

export const runtime = "nodejs";

/** refazer (com ajuste), cancelar, excluir, aprovar (vira aprendizado) e enviar para Postagens */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const job = await obterJob(id).catch(() => null);
  if (!job) return NextResponse.json({ ok: false, error: "Vídeo não encontrado." }, { status: 404 });
  const b = (await req.json().catch(() => ({}))) as { acao?: string; ajuste?: string };
  switch (b.acao) {
    case "refazer": {
      if (!b.ajuste?.trim()) return NextResponse.json({ ok: false, error: "Escreva o que mudar." }, { status: 400 });
      const novo = await criarJob({ conta: job.account_slug, entrada: job.entrada, opcoes: job.opcoes, instrucao: `${job.instrucao ? job.instrucao + "\n" : ""}AJUSTE: ${b.ajuste.trim()}`, parent_id: job.id });
      await mudarJob(job.id, { status: "substituido" });
      return NextResponse.json({ ok: true, id: novo });
    }
    case "aprovar":
      await nota(job.account_slug, "aprovado", `Vídeo aprovado pelo Tanaka (instrução: ${job.instrucao ?? "padrão"}). Manter esse estilo.`, job.id);
      await mudarJob(job.id, { status: "aprovado" });
      break;
    case "cancelar":
      if (job.status !== "na_fila") return NextResponse.json({ ok: false, error: "Só dá para cancelar o que ainda está na fila." }, { status: 400 });
      await mudarJob(job.id, { status: "cancelado" });
      break;
    case "excluir":
      await mudarJob(job.id, { status: "excluido" });
      break;
    case "postagem": {
      const v = job.saida[0];
      if (!v) return NextResponse.json({ ok: false, error: "O vídeo ainda não está pronto." }, { status: 400 });
      await criarPost({ account_slug: job.account_slug, formato: "reels", legenda: null, legenda_aprovada: false, legenda_por: null, agendado_para: null, status: "rascunho", media: [{ url: v.url, tipo: "video", nome: v.nome }], titulo: job.instrucao?.slice(0, 120) ?? "Vídeo editado" });
      break;
    }
    default:
      return NextResponse.json({ ok: false, error: "Ação inválida." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
