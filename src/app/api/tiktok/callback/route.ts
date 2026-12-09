import { NextResponse } from "next/server";
import { salvarToken } from "@/lib/social-tokens";

export const runtime = "nodejs";

const pagina = (titulo: string, msg: string) =>
  new NextResponse(`<!doctype html><meta charset="utf-8"><title>${titulo}</title><body style="font-family:sans-serif;max-width:560px;margin:60px auto"><h2>${titulo}</h2><p>${msg}</p></body>`, { headers: { "Content-Type": "text/html; charset=utf-8" } });

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieState = req.headers.get("cookie")?.match(/(?:^|;\s*)tt_state=([^;]+)/)?.[1];
  if (url.searchParams.get("error")) return pagina("TikTok recusou", `Erro: ${url.searchParams.get("error_description") ?? url.searchParams.get("error")}`);
  if (!code) return pagina("PIER7 Postagens", "Callback do TikTok ativo.");
  if (!state || state !== cookieState) return pagina("Falhou", "Sessão expirada. Abra de novo /api/tiktok/login na plataforma.");

  const conta = req.headers.get("cookie")?.match(/(?:^|;\s*)tt_conta=([^;]+)/)?.[1] ?? "cp";
  const key = process.env.TIKTOK_CLIENT_KEY?.trim(), secret = process.env.TIKTOK_CLIENT_SECRET?.trim();
  if (!key || !secret) return pagina("Falhou", "Chaves do TikTok não configuradas na Vercel.");
  const r = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_key: key, client_secret: secret, code, grant_type: "authorization_code", redirect_uri: `${url.origin}/api/tiktok/callback` }),
  });
  const t = await r.json().catch(() => ({}));
  if (!t.access_token) return pagina("Falhou", `TikTok: ${t.error_description ?? t.error ?? r.status}`);

  let nome: string | null = null;
  try {
    const u = await fetch("https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name", { headers: { Authorization: `Bearer ${t.access_token}` } }).then((x) => x.json());
    nome = u?.data?.user?.display_name ?? null;
  } catch {}
  await salvarToken({ rede: "tiktok", conta_id: t.open_id, nome, access_token: t.access_token, refresh_token: t.refresh_token, expira_em: new Date(Date.now() + (t.expires_in ?? 86400) * 1000), escopos: t.scope, account_slug: conta });
  const res = pagina("Conta conectada ✅", `TikTok <b>${nome ?? t.open_id}</b> conectado à PIER7 Postagens. Pode fechar esta aba.`);
  res.cookies.delete("tt_state");
  return res;
}
