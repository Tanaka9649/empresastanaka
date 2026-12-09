import { NextResponse } from "next/server";
import { tokenTiktok, ttApi } from "@/lib/redes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Dados do criador (conta conectada) para a tela de publicação do TikTok. Só o dono (middleware). */
export async function GET(req: Request) {
  const conta = new URL(req.url).searchParams.get("conta") ?? "";
  try {
    const tk = await tokenTiktok(conta);
    const i = await ttApi("/post/publish/creator_info/query/", tk, {});
    return NextResponse.json({
      ok: true,
      nome: i.creator_nickname, usuario: i.creator_username, avatar: i.creator_avatar_url,
      privacidades: i.privacy_level_options ?? [], max_seg: i.max_video_post_duration_sec ?? null,
      comentario_off: !!i.comment_disabled, duet_off: !!i.duet_disabled, stitch_off: !!i.stitch_disabled,
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "falhou" });
  }
}
