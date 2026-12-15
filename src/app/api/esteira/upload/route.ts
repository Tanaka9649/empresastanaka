import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { workerAutorizado } from "@/lib/esteira/auth";

export const runtime = "nodejs";

/** Upload do vídeo renderizado pelo worker do PC direto para o Vercel Blob (token do worker vai no clientPayload). */
export async function POST(req: Request) {
  const body = (await req.json()) as HandleUploadBody;
  try {
    const json = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        if (!(await workerAutorizado(clientPayload))) throw new Error("Não autorizado");
        if (!pathname.startsWith("esteira/")) throw new Error("Caminho inválido");
        return { allowedContentTypes: ["video/mp4", "image/jpeg", "image/png"], maximumSizeInBytes: 500 * 1024 * 1024, addRandomSuffix: true };
      },
      onUploadCompleted: async () => {},
    });
    return NextResponse.json(json);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Falha no envio" }, { status: 400 });
  }
}
