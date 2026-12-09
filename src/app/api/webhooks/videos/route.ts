import { NextResponse, after } from "next/server";
import { processarRedes } from "@/lib/redes";
import { generateClientTokenFromReadWriteToken } from "@vercel/blob/client";
import { mudarJob, nota, refsPendentes, reivindicarJob, salvarAnaliseRef, salvarMarca } from "@/lib/videos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Robô editor da VPS (header X-Webhook-Secret, checado no middleware).
 *  GET                      → pega 1 job da fila (vira "editando") + kit da marca + manual + referências analisadas + notas
 *  GET ?refs=1              → referências pendentes de análise
 *  POST {acao:"upload_token", pathname}             → token para subir o vídeo pronto direto no Vercel Blob (PUT)
 *  POST {acao:"concluir", id, saida:[{url,nome}], log?}
 *  POST {acao:"erro", id, erro}
 *  POST {acao:"ref_analise", id, analise}
 *  POST {acao:"manual", conta, manual}             → manual de edição resumido pelo robô
 */
export async function GET(req: Request) {
  // aproveita o cron de 2 em 2 min do robô para publicar Facebook/YouTube/TikTok vencidos
  after(() => processarRedes().catch(() => {}));
  if (new URL(req.url).searchParams.get("refs") === "1") return NextResponse.json({ ok: true, refs: await refsPendentes() });
  return NextResponse.json({ ok: true, trabalho: await reivindicarJob() });
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const s = (k: string) => (b[k] == null ? null : String(b[k]));
  switch (b.acao) {
    case "upload_token": {
      const pathname = s("pathname");
      if (!pathname || !process.env.BLOB_READ_WRITE_TOKEN) return NextResponse.json({ ok: false, error: "pathname obrigatório / Blob não configurado" }, { status: 400 });
      const token = await generateClientTokenFromReadWriteToken({
        token: process.env.BLOB_READ_WRITE_TOKEN,
        pathname: `videos/editados/${pathname.replace(/[^\w.\-/]/g, "_")}`,
        allowedContentTypes: ["video/mp4", "image/jpeg", "image/png"],
        maximumSizeInBytes: 500 * 1024 * 1024,
        addRandomSuffix: true,
        validUntil: Date.now() + 60 * 60 * 1000,
      });
      return NextResponse.json({ ok: true, token });
    }
    case "concluir": {
      const id = s("id");
      const saida = Array.isArray(b.saida) ? (b.saida as { url: string; nome: string }[]).filter((x) => x?.url?.startsWith("https://")) : [];
      if (!id || !saida.length) return NextResponse.json({ ok: false, error: "id e saida obrigatórios" }, { status: 400 });
      await mudarJob(id, { status: "pronto", saida, erro: null, log: s("log")?.slice(0, 4000) ?? null });
      return NextResponse.json({ ok: true });
    }
    case "erro": {
      const id = s("id");
      if (!id) return NextResponse.json({ ok: false }, { status: 400 });
      await mudarJob(id, { status: "erro", erro: s("erro")?.slice(0, 500) ?? "Falha na edição" });
      return NextResponse.json({ ok: true });
    }
    case "ref_analise": {
      const id = s("id");
      const analise = s("analise");
      if (!id || !analise) return NextResponse.json({ ok: false }, { status: 400 });
      await salvarAnaliseRef(id, analise);
      return NextResponse.json({ ok: true });
    }
    case "manual": {
      const conta = s("conta");
      const manual = s("manual");
      if (!conta || !manual) return NextResponse.json({ ok: false }, { status: 400 });
      await salvarMarca(conta, { manual: manual.slice(0, 6000) }, "robo");
      await nota(conta, "manual_atualizado", "O robô atualizou o manual de edição a partir das referências e correções.");
      return NextResponse.json({ ok: true });
    }
  }
  return NextResponse.json({ ok: false, error: "acao inválida" }, { status: 400 });
}
