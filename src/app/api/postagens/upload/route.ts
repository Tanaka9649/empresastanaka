import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

/** Envio direto do navegador para o Vercel Blob (artes e vídeos). Só o dono chega aqui (middleware). */
export async function POST(req: Request) {
  const body = (await req.json()) as HandleUploadBody;
  try {
    const json = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async () => ({
        allowedContentTypes: ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime"],
        maximumSizeInBytes: 300 * 1024 * 1024,
        addRandomSuffix: true,
      }),
      onUploadCompleted: async () => {},
    });
    return NextResponse.json(json);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Falha no envio";
    return NextResponse.json({ error: msg.includes("BLOB") ? "Armazenamento de mídia não configurado (BLOB_READ_WRITE_TOKEN)." : msg }, { status: 400 });
  }
}
