import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { sessaoAtual, pode } from "@/lib/equipe";

export const runtime = "nodejs";

/** Envio de capas (e fotos de fundo) direto do navegador para o Vercel Blob. Só quem pode editar. */
export async function POST(req: Request) {
  const body = (await req.json()) as HandleUploadBody;
  try {
    const json = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        const s = await sessaoAtual();
        if (!s || !pode(s.papel, "editar")) throw new Error("Sem permissão para enviar capas.");
        if (!pathname.startsWith("esteira/capas/")) throw new Error("Caminho inválido");
        return { allowedContentTypes: ["image/jpeg", "image/png", "image/webp"], maximumSizeInBytes: 15 * 1024 * 1024, addRandomSuffix: true };
      },
      onUploadCompleted: async () => {},
    });
    return NextResponse.json(json);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Falha no envio" }, { status: 400 });
  }
}
