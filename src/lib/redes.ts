import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import type { Midia } from "@/lib/postagens";

/* Publicação em Facebook, YouTube e TikTok direto da plataforma (Instagram continua no robô da VPS).
   social_posts.redes = redes escolhidas; social_posts.redes_status = { rede: { status, link?, erro? } } */

export const REDES_EXTRAS = ["facebook", "youtube", "tiktok"] as const;
export type RedeExtra = (typeof REDES_EXTRAS)[number];
type St = { status: "publicando" | "publicado" | "erro"; link?: string | null; erro?: string | null; em?: string };
const rows = <T,>(r: unknown) => ((r as { rows?: unknown[] }).rows ?? (r as unknown[])) as T[];
const up = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "_");

/* ---------- disponibilidade por empresa ---------- */
const fbPage = (slug: string) => process.env[`FB_PAGE_ID_${up(slug)}`] || null;
const ytRefresh = (slug: string) => process.env[`YOUTUBE_REFRESH_TOKEN_${up(slug)}`] || (slug === "pier7" ? process.env.YOUTUBE_REFRESH_TOKEN : null) || null;

export async function redesDisponiveis(): Promise<Record<string, RedeExtra[]>> {
  const tt = rows<{ account_slug: string }>(await getDb().execute(sql`SELECT DISTINCT account_slug FROM social_tokens WHERE rede = 'tiktok' AND account_slug IS NOT NULL`).catch(() => [] as unknown));
  const ttSet = new Set(tt.map((t) => t.account_slug));
  const contas = rows<{ slug: string }>(await getDb().execute(sql`SELECT slug FROM social_accounts`));
  const out: Record<string, RedeExtra[]> = {};
  for (const { slug } of contas) {
    const l: RedeExtra[] = [];
    if (fbPage(slug) && process.env.META_SYSTEM_TOKEN) l.push("facebook");
    if (ytRefresh(slug) && process.env.YOUTUBE_CLIENT_ID) l.push("youtube");
    if (ttSet.has(slug)) l.push("tiktok");
    out[slug] = l;
  }
  return out;
}

export function validarRedes(slug: string, redes: string[], media: Midia[], disp: RedeExtra[]) {
  for (const r of redes) {
    if (r === "instagram") continue;
    if (!disp.includes(r as RedeExtra)) return `${nomeRede(r)} ainda não está conectado para esta empresa.`;
    if ((r === "youtube" || r === "tiktok") && !media.some((m) => m.tipo === "video")) return `${nomeRede(r)} só aceita vídeo.`;
  }
  return null;
}
export const nomeRede = (r: string) => ({ instagram: "Instagram", facebook: "Facebook", youtube: "YouTube", tiktok: "TikTok" })[r] ?? r;

/* ---------- processador: chamado pelos robôs (a cada ~2 min) ---------- */
export type TiktokOpts = { privacy: string; comment: boolean; duet: boolean; stitch: boolean; brand_organic: boolean; branded: boolean };
type PostRow = { id: string; account_slug: string; legenda: string | null; titulo: string | null; media: Midia[]; redes: string[]; redes_status: Record<string, St>; tiktok_opts?: TiktokOpts | null };

async function marcar(id: string, rede: string, st: St) {
  await getDb().execute(sql`UPDATE social_posts SET redes_status = jsonb_set(COALESCE(redes_status,'{}'::jsonb), ${`{${rede}}`}::text[], ${JSON.stringify({ ...st, em: new Date().toISOString() })}::jsonb), updated_at = now() WHERE id = ${id}::uuid`);
}

/** Fecha o status geral dos posts que NÃO vão para o Instagram */
async function fecharGeral(id: string) {
  const [p] = rows<PostRow>(await getDb().execute(sql`SELECT id, redes, redes_status FROM social_posts WHERE id = ${id}::uuid`));
  if (!p || p.redes.includes("instagram")) return;
  const sts = p.redes.map((r) => p.redes_status?.[r]?.status);
  if (sts.some((s) => !s || s === "publicando")) return;
  const erros = p.redes.filter((r) => p.redes_status[r]?.status === "erro").map((r) => `${nomeRede(r)}: ${p.redes_status[r].erro}`);
  const link = p.redes.map((r) => p.redes_status[r]?.link).find(Boolean) ?? null;
  await getDb().execute(sql`UPDATE social_posts SET status = ${erros.length === p.redes.length ? "erro" : "publicado"}, erro = ${erros.join(" | ").slice(0, 500) || null},
    permalink = COALESCE(permalink, ${link}), publicado_em = COALESCE(publicado_em, now()), updated_at = now() WHERE id = ${id}::uuid`);
}

export async function processarRedes(limite = 2) {
  const db = getDb();
  const feitos: string[] = [];
  for (const rede of REDES_EXTRAS) {
    // trava atomicamente: marca "publicando" só onde ainda não começou
    const posts = rows<PostRow>(await db.execute(sql`
      UPDATE social_posts SET redes_status = jsonb_set(COALESCE(redes_status,'{}'::jsonb), ${`{${rede}}`}::text[], '{"status":"publicando"}'::jsonb),
        status = CASE WHEN 'instagram' = ANY(redes) THEN status ELSE 'publicando' END, updated_at = now()
      WHERE id IN (SELECT id FROM social_posts WHERE ${rede} = ANY(redes) AND status IN ('agendado','publicando','publicado','erro')
        AND agendado_para <= now() AND agendado_para > now() - interval '3 days' AND (redes_status -> ${rede}) IS NULL
        ORDER BY agendado_para LIMIT ${limite} FOR UPDATE SKIP LOCKED)
      RETURNING id, account_slug, legenda, titulo, media, redes, redes_status, tiktok_opts`));
    for (const p of posts) {
      try {
        const link = rede === "facebook" ? await postarFacebook(p) : rede === "youtube" ? await postarYoutube(p) : await postarTiktok(p);
        await marcar(p.id, rede, { status: "publicado", link });
      } catch (e) {
        await marcar(p.id, rede, { status: "erro", erro: (e instanceof Error ? e.message : String(e)).slice(0, 300) });
      }
      await fecharGeral(p.id);
      feitos.push(`${rede}:${p.id}`);
    }
  }
  // posts travados há mais de 20 min (função caiu no meio) voltam como erro
  await db.execute(sql`UPDATE social_posts SET redes_status = (SELECT jsonb_object_agg(k, CASE WHEN v->>'status' = 'publicando' THEN '{"status":"erro","erro":"tempo esgotado"}'::jsonb ELSE v END) FROM jsonb_each(redes_status) AS e(k, v))
    WHERE updated_at < now() - interval '20 minutes' AND redes_status::text LIKE '%"publicando"%'`).catch(() => {});
  return feitos;
}

/** "Tentar de novo": limpa as redes que deram erro */
export async function limparErrosRedes(id: string) {
  await getDb().execute(sql`UPDATE social_posts SET redes_status = COALESCE((SELECT jsonb_object_agg(k, v) FROM jsonb_each(redes_status) AS e(k, v) WHERE v->>'status' <> 'erro'), '{}'::jsonb) WHERE id = ${id}::uuid`);
}

/* ---------- Facebook (Página) ---------- */
const GRAPH = "https://graph.facebook.com/v21.0";
async function fbJson(path: string, body?: Record<string, unknown>) {
  const r = await fetch(`${GRAPH}${path}`, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(`Facebook: ${j.error?.message ?? r.status}`);
  return j;
}
async function postarFacebook(p: PostRow) {
  const page = fbPage(p.account_slug);
  if (!page) throw new Error("Página não configurada");
  const { access_token: tk } = await fbJson(`/${page}?fields=access_token&access_token=${process.env.META_SYSTEM_TOKEN}`);
  const msg = p.legenda ?? "";
  const video = p.media.find((m) => m.tipo === "video");
  if (video) {
    const j = await fbJson(`/${page}/videos`, { file_url: video.url, description: msg, access_token: tk });
    return `https://www.facebook.com/${page}/videos/${j.id}`;
  }
  const imgs = p.media.filter((m) => m.tipo === "imagem");
  if (!imgs.length) throw new Error("sem mídia");
  if (imgs.length === 1) {
    const j = await fbJson(`/${page}/photos`, { url: imgs[0].url, message: msg, access_token: tk });
    return `https://www.facebook.com/${j.post_id ?? j.id}`;
  }
  const ids: string[] = [];
  for (const m of imgs) ids.push((await fbJson(`/${page}/photos`, { url: m.url, published: false, access_token: tk })).id);
  const j = await fbJson(`/${page}/feed`, { message: msg, attached_media: ids.map((media_fbid) => ({ media_fbid })), access_token: tk });
  return `https://www.facebook.com/${j.id}`;
}

/* ---------- YouTube (Shorts / vídeo) ---------- */
async function postarYoutube(p: PostRow) {
  const refresh = ytRefresh(p.account_slug);
  if (!refresh) throw new Error("canal não conectado");
  const video = p.media.find((m) => m.tipo === "video");
  if (!video) throw new Error("YouTube só aceita vídeo");
  const t = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.YOUTUBE_CLIENT_ID!, client_secret: process.env.YOUTUBE_CLIENT_SECRET!, refresh_token: refresh, grant_type: "refresh_token" }),
  }).then((r) => r.json());
  if (!t.access_token) throw new Error(`YouTube login: ${t.error_description ?? t.error ?? "falhou"}`);
  const bin = Buffer.from(await (await fetch(video.url)).arrayBuffer());
  const base = (p.titulo?.trim() || (p.legenda ?? "").split("\n").find((l) => l.trim()) || "Vídeo").replace(/[<>]/g, "").trim();
  const titulo = (base.length > 90 ? base.slice(0, 89) + "…" : base) + " #Shorts";
  const init = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
    method: "POST",
    headers: { Authorization: `Bearer ${t.access_token}`, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": "video/*", "X-Upload-Content-Length": String(bin.length) },
    body: JSON.stringify({ snippet: { title: titulo, description: (p.legenda ?? "").replace(/[<>]/g, "").slice(0, 4900), categoryId: "22" }, status: { privacyStatus: "public", selfDeclaredMadeForKids: false } }),
  });
  const loc = init.headers.get("location");
  if (!loc) throw new Error(`YouTube: ${(await init.text()).slice(0, 200)}`);
  const r = await fetch(loc, { method: "PUT", headers: { "Content-Type": "video/*", "Content-Length": String(bin.length) }, body: bin });
  const j = await r.json().catch(() => ({}));
  if (!j.id) throw new Error(`YouTube: ${j.error?.message ?? r.status}`);
  return `https://youtube.com/shorts/${j.id}`;
}

/* ---------- TikTok (Direct Post, FILE_UPLOAD) ---------- */
export async function tokenTiktok(slug: string) {
  const [t] = rows<{ conta_id: string; access_token: string; refresh_token: string | null; expira_em: string | null }>(
    await getDb().execute(sql`SELECT conta_id, access_token, refresh_token, expira_em FROM social_tokens WHERE rede = 'tiktok' AND account_slug = ${slug} ORDER BY updated_at DESC LIMIT 1`));
  if (!t) throw new Error("conta não conectada");
  if (t.expira_em && Date.parse(t.expira_em) > Date.now() + 5 * 60_000) return t.access_token;
  if (!t.refresh_token) throw new Error("token expirado, conecte de novo");
  const n = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_key: process.env.TIKTOK_CLIENT_KEY!.trim(), client_secret: process.env.TIKTOK_CLIENT_SECRET!.trim(), grant_type: "refresh_token", refresh_token: t.refresh_token }),
  }).then((r) => r.json());
  if (!n.access_token) throw new Error(`login: ${n.error_description ?? n.error ?? "falhou"}`);
  await getDb().execute(sql`UPDATE social_tokens SET access_token = ${n.access_token}, refresh_token = ${n.refresh_token ?? t.refresh_token},
    expira_em = ${new Date(Date.now() + (n.expires_in ?? 86400) * 1000).toISOString()}::timestamptz, updated_at = now() WHERE rede = 'tiktok' AND conta_id = ${t.conta_id}`);
  return n.access_token as string;
}
export async function ttApi(path: string, tk: string, body: unknown) {
  const r = await fetch(`https://open.tiktokapis.com/v2${path}`, { method: "POST", headers: { Authorization: `Bearer ${tk}`, "Content-Type": "application/json; charset=UTF-8" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (j.error?.code && j.error.code !== "ok") throw new Error(`TikTok: ${j.error.message || j.error.code}`);
  return j.data ?? {};
}
async function postarTiktok(p: PostRow) {
  const video = p.media.find((m) => m.tipo === "video");
  if (!video) throw new Error("TikTok: por enquanto só vídeo");
  const tk = await tokenTiktok(p.account_slug);
  const info = await ttApi("/post/publish/creator_info/query/", tk, {});
  const opcoes: string[] = info.privacy_level_options ?? [];
  const o = p.tiktok_opts;
  if (!o?.privacy) throw new Error("escolha a privacidade do TikTok no post");
  if (!opcoes.includes(o.privacy)) throw new Error(`privacidade ${o.privacy} não permitida para esta conta agora`);
  const privacy = o.privacy;
  const bin = Buffer.from(await (await fetch(video.url)).arrayBuffer());
  const size = bin.length;
  const chunk = size <= 64 * 1024 * 1024 ? size : 10 * 1024 * 1024;
  const total = Math.max(1, Math.floor(size / chunk));
  const init = await ttApi("/post/publish/video/init/", tk, {
    post_info: { title: (p.legenda ?? "").slice(0, 2200), privacy_level: privacy, disable_duet: !o.duet || !!info.duet_disabled, disable_comment: !o.comment || !!info.comment_disabled, disable_stitch: !o.stitch || !!info.stitch_disabled, brand_content_toggle: !!o.branded, brand_organic_toggle: !!o.brand_organic },
    source_info: { source: "FILE_UPLOAD", video_size: size, chunk_size: chunk, total_chunk_count: total },
  });
  for (let i = 0; i < total; i++) {
    const a = i * chunk, b = i === total - 1 ? size - 1 : a + chunk - 1;
    const r = await fetch(init.upload_url, { method: "PUT", headers: { "Content-Type": "video/mp4", "Content-Length": String(b - a + 1), "Content-Range": `bytes ${a}-${b}/${size}` }, body: bin.subarray(a, b + 1) });
    if (!r.ok) throw new Error(`TikTok upload: ${r.status}`);
  }
  for (let i = 0; i < 8; i++) {
    await new Promise((r) => setTimeout(r, 4000));
    const s = await ttApi("/post/publish/status/fetch/", tk, { publish_id: init.publish_id });
    if (s.status === "FAILED") throw new Error(`TikTok: ${s.fail_reason ?? "falhou"}`);
    if (s.status === "PUBLISH_COMPLETE") {
      const pid = s.publicaly_available_post_id?.[0];
      return pid ? `https://www.tiktok.com/video/${pid}` : null;
    }
  }
  return null; // ainda processando no TikTok
}
