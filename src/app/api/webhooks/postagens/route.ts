import { NextResponse, after } from "next/server";
import { processarRedes } from "@/lib/redes";
import { avisosPendentes, conferirUploadPost, publicarVencidos, sincronizarTudo } from "@/lib/esteira";
import { registrarPing } from "@/lib/conexoes";
import { atualizarPost, contaAtiva, criarPost, reivindicarVencidos, type Midia } from "@/lib/postagens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Robô de postagem da VPS (header X-Webhook-Secret, checado no middleware).
 *  GET                        → pega e trava (status "publicando") até 3 posts vencidos, com mídias e legenda
 *  POST {acao:"status", id, status:"publicado"|"erro", permalink?, erro?}
 *  POST {acao:"importar", conta, titulo, formato, agendado_para, status, permalink?, erro?}  (posts pedidos pelo WhatsApp)
 */
export async function GET() {
  after(() => registrarPing("vps_postagens").catch(() => {}));
  after(() => processarRedes().catch(() => {}));
  after(async () => {
    await sincronizarTudo().catch(() => {});
    await publicarVencidos().catch(() => {});
    await conferirUploadPost().catch(() => {});
  });
  const [posts, avisos] = await Promise.all([reivindicarVencidos(3), avisosPendentes().catch(() => [] as string[])]);
  return NextResponse.json({
    ok: true,
    avisos,
    posts: posts.map((p) => ({ id: p.id, conta: p.account_slug, ig_user: p.ig_user, formato: p.formato, legenda: p.legenda ?? "", media: p.media, agendado_para: p.agendado_para })),
  });
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const s = (k: string) => (b[k] == null ? null : String(b[k]));
  if (b.acao === "status") {
    const id = s("id");
    const status = s("status");
    if (!id || !["publicado", "erro"].includes(status ?? "")) return NextResponse.json({ ok: false, error: "id e status (publicado|erro) são obrigatórios" }, { status: 400 });
    await atualizarPost(id, { status: status!, permalink: s("permalink"), erro: s("erro")?.slice(0, 500) ?? null, publicado_em: status === "publicado" ? new Date().toISOString() : null });
    return NextResponse.json({ ok: true });
  }
  if (b.acao === "importar") {
    const conta = await contaAtiva(s("conta") ?? "");
    if (!conta) return NextResponse.json({ ok: false, error: "conta inválida" }, { status: 400 });
    const id = await criarPost({
      account_slug: conta.slug,
      formato: s("formato") ?? "auto",
      legenda: s("legenda"),
      legenda_aprovada: true,
      legenda_por: "whatsapp",
      agendado_para: s("agendado_para"),
      status: ["agendado", "publicado", "erro", "cancelado"].includes(s("status") ?? "") ? s("status")! : "agendado",
      media: (Array.isArray(b.media) ? (b.media as Midia[]) : []).slice(0, 10),
      titulo: s("titulo"),
      origem: "whatsapp",
      permalink: s("permalink"),
    });
    return NextResponse.json({ ok: true, id });
  }
  return NextResponse.json({ ok: false, error: "acao inválida" }, { status: 400 });
}
