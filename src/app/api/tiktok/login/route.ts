import { NextResponse } from "next/server";
import { randomBytes } from "crypto";

export const runtime = "nodejs";

/** Só o dono (middleware). Abre a autorização do TikTok para a conta logada no navegador. */
export async function GET(req: Request) {
  const key = process.env.TIKTOK_CLIENT_KEY?.trim();
  if (!key) return NextResponse.json({ ok: false, error: "TIKTOK_CLIENT_KEY não configurada." }, { status: 500 });
  const state = randomBytes(16).toString("hex");
  const redirect = new URL("/api/tiktok/callback", req.url).toString();
  const u = new URL("https://www.tiktok.com/v2/auth/authorize/");
  u.searchParams.set("client_key", key);
  u.searchParams.set("scope", "user.info.basic,video.upload,video.publish");
  u.searchParams.set("response_type", "code");
  u.searchParams.set("redirect_uri", redirect);
  u.searchParams.set("state", state);
  const res = NextResponse.redirect(u);
  const conta = new URL(req.url).searchParams.get("conta") ?? "cp";
  res.cookies.set("tt_conta", conta.replace(/[^a-z0-9-]/g, ""), { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/" });
  res.cookies.set("tt_state", state, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/" });
  return res;
}
