import "server-only";

/* Upload-Post (publicação com capa). Chave em UPLOAD_POST_API_KEY.
   No Farol, cada conta de rede vira o id "up:<perfil>:<rede>", por exemplo "up:cp:instagram".
   Sem a chave na Vercel, nada daqui é usado e a Vizard continua publicando. */
const BASE = "https://api.upload-post.com/api";
export class UploadPostError extends Error {}

export const uploadPostAtivo = () => !!process.env.UPLOAD_POST_API_KEY?.trim();

function key() {
  const k = process.env.UPLOAD_POST_API_KEY?.trim();
  if (!k) throw new UploadPostError("Upload-Post não configurado: falta UPLOAD_POST_API_KEY na Vercel.");
  return k;
}

async function chamar(caminho: string, init?: RequestInit) {
  const r = await fetch(`${BASE}${caminho}`, { ...init, headers: { Authorization: `Apikey ${key()}`, ...(init?.headers ?? {}) }, cache: "no-store" });
  const j = (await r.json().catch(() => null)) as Record<string, unknown> | null;
  if (!j) throw new UploadPostError(`Upload-Post: resposta inválida (HTTP ${r.status})`);
  if (!r.ok && r.status !== 202) throw new UploadPostError(`Upload-Post: ${String(j.message ?? j.error ?? `erro ${r.status}`)}`);
  return j;
}

export const ehUploadPost = (id: string) => id.startsWith("up:");
/** Sufixo do id da conta para o Reel de teste do Instagram: "up:cp:instagram#teste". */
export const SUFIXO_TESTE = "#teste";
export function separar(id: string) {
  const teste = id.endsWith(SUFIXO_TESTE);
  const [, perfil, rede] = (teste ? id.slice(0, -SUFIXO_TESTE.length) : id).split(":");
  return { perfil, rede, teste };
}

const REDES = ["instagram", "facebook", "tiktok", "youtube"] as const;

export type ContaUP = { id: string; platform: string; username?: string; page?: string; status?: string };

/** Todas as contas conectadas em todos os perfis do Upload-Post. */
export async function contasUploadPost(): Promise<ContaUP[]> {
  const j = await chamar("/uploadposts/users");
  const perfis = (Array.isArray(j.profiles) ? j.profiles : []) as { username: string; social_accounts?: Record<string, unknown> }[];
  const out: ContaUP[] = [];
  for (const p of perfis) {
    for (const rede of REDES) {
      const a = p.social_accounts?.[rede];
      if (!a || typeof a !== "object") continue;
      const c = a as { display_name?: string; handle?: string; reauth_required?: boolean };
      out.push({
        id: `up:${p.username}:${rede}`, platform: rede,
        username: `${c.handle || c.display_name || p.username} · Upload-Post`,
        status: c.reauth_required ? "expired" : "active",
      });
      // Instagram: a mesma conta também aparece como "Reel de teste" (mostrado primeiro a quem não segue)
      if (rede === "instagram") out.push({
        id: `up:${p.username}:${rede}${SUFIXO_TESTE}`, platform: "instagram",
        username: `${c.handle || c.display_name || p.username} · Reel de teste · Upload-Post`,
        status: c.reauth_required ? "expired" : "active",
      });
    }
  }
  return out;
}

/** Envia o vídeo para as redes de UM perfil. Volta o request_id para conferir depois. */
export async function publicarUploadPost(d: {
  perfil: string; redes: string[]; videoUrl: string; titulo: string; legenda: string; capaUrl?: string | null; requestId: string;
  /** Reel de teste do Instagram: "auto" = o Instagram mostra aos seguidores se for bem em 72h; "manual" = só quem não segue, você decide depois no app. */
  reelTeste?: "auto" | "manual";
  /** Legenda própria de cada rede; sem ela, vale a legenda geral. */
  legendas?: Partial<Record<string, string>> | null;
}) {
  const titulo = d.titulo.slice(0, 100);
  const corpo: Record<string, unknown> = {
    user: d.perfil, platform: d.redes, video: d.videoUrl, title: titulo, description: d.legenda,
    async_upload: true, request_id: d.requestId, external_id: d.requestId,
    tiktok_title: (d.legenda || titulo).slice(0, 2200),
  };
  const L = d.legendas ?? {};
  if (L.instagram?.trim()) corpo.instagram_description = L.instagram.trim().slice(0, 2200);
  if (L.tiktok?.trim()) corpo.tiktok_title = L.tiktok.trim().slice(0, 2200);
  if (L.youtube?.trim()) corpo.youtube_description = L.youtube.trim().slice(0, 4900);
  if (L.facebook?.trim()) corpo.facebook_description = L.facebook.trim().slice(0, 5000);
  if (d.reelTeste) corpo.share_mode = d.reelTeste === "auto" ? "TRIAL_REELS_SHARE_TO_FOLLOWERS_IF_LIKED" : "TRIAL_REELS_DONT_SHARE_TO_FOLLOWERS";
  if (d.capaUrl) {
    corpo.cover_url = d.capaUrl; // Instagram Reels e capa do Reel no Facebook
    corpo.tiktok_cover_image_url = d.capaUrl;
    corpo.thumbnail_url = d.capaUrl; // YouTube
  }
  const j = await chamar("/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": d.requestId },
    body: JSON.stringify(corpo),
  });
  return { requestId: String(j.request_id ?? d.requestId) };
}

export type ResultadoRede = { rede: string; status: "publicado" | "erro" | "enviado"; erro?: string; url?: string };

/** Confere como ficou um envio. "enviado" = ainda processando. */
export async function statusUploadPost(requestId: string): Promise<{ final: boolean; redes: ResultadoRede[] }> {
  const j = await chamar(`/uploadposts/status?request_id=${encodeURIComponent(requestId)}`);
  const st = String(j.status ?? "");
  const lista = (Array.isArray(j.results) ? j.results : []) as Record<string, unknown>[];
  const redes: ResultadoRede[] = lista.map((r) => {
    const rede = String(r.platform ?? "");
    const s = String(r.status ?? "");
    if (r.skipped) return { rede, status: "erro", erro: "rede não conectada nesse perfil do Upload-Post" };
    if (r.success === false || s === "failed") return { rede, status: "erro", erro: String(r.error ?? r.message ?? "falhou") };
    if (s === "queued" || s === "processing" || s === "retryable") return { rede, status: "enviado" };
    return { rede, status: "publicado", url: (r.post_url ?? r.url) as string | undefined };
  });
  const final = st === "completed" || st === "failed" || st === "not_found";
  if (st === "failed" && !redes.length) redes.push({ rede: "*", status: "erro", erro: String(j.message ?? "envio falhou") });
  return { final, redes };
}
