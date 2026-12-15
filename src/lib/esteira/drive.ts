import "server-only";
import { SignJWT, importPKCS8 } from "jose";

/** Google Drive via service account (GOOGLE_SA_JSON = conteúdo do JSON da chave). */
type SA = { client_email: string; private_key: string };
let cache: { token: string; exp: number } | null = null;

export class DriveError extends Error {}

function sa(): SA {
  const original = (process.env.GOOGLE_SA_JSON ?? "").replace(/^﻿/, "").trim();
  if (!original) throw new DriveError("Drive não configurado: falta GOOGLE_SA_JSON na Vercel.");
  let raw = original;
  // base64 só se for claramente base64 (sem chaves nem espaços)
  if (!raw.includes("{") && /^[A-Za-z0-9+/=\s]+$/.test(raw) && !raw.includes("BEGIN")) {
    try { raw = Buffer.from(raw, "base64").toString("utf8"); } catch { /* segue */ }
  }
  const a = raw.indexOf("{"), b = raw.lastIndexOf("}");
  if (a >= 0 && b > a) raw = raw.slice(a, b + 1);
  try {
    const j = JSON.parse(raw) as SA;
    if (j.client_email && j.private_key) return { client_email: j.client_email, private_key: j.private_key.replace(/\\n/g, "\n") };
  } catch { /* tenta extrair na mão */ }
  const email = raw.match(/"client_email"\s*:\s*"([^"]+)"/)?.[1];
  const chave = raw.match(/"private_key"\s*:\s*"(-----BEGIN[\s\S]+?-----END PRIVATE KEY-----(?:\\n|\n)?)"/)?.[1];
  if (email && chave) return { client_email: email, private_key: chave.replace(/\\n/g, "\n") };
  if (original.includes("BEGIN PRIVATE KEY") && !original.includes("client_email"))
    throw new DriveError(`GOOGLE_SA_JSON tem só a chave privada (${original.length} caracteres). Cole o arquivo .json INTEIRO: ele começa com { "type": "service_account" e tem o "client_email".`);
  throw new DriveError(`GOOGLE_SA_JSON inválido (${original.length} caracteres, começa com "${original.slice(0, 12).replace(/[^\x20-\x7E]/g, "?")}…"). Cole o arquivo .json inteiro, do { até o }.`);
}

export const erroServiceAccount = () => {
  try {
    sa();
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
};

export const emailServiceAccount = () => {
  try {
    return sa().client_email;
  } catch {
    return null;
  }
};

/** Token de acesso do Drive (vale ~1h). Também é entregue ao worker do PC para baixar os arquivos. */
export async function tokenDrive(): Promise<{ token: string; exp: number }> {
  if (cache && cache.exp - Date.now() > 5 * 60_000) return cache;
  const c = sa();
  const now = Math.floor(Date.now() / 1000);
  const key = await importPKCS8(c.private_key, "RS256");
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/drive" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(c.client_email)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    cache: "no-store",
  });
  const j = (await r.json()) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!j.access_token) throw new DriveError(`Google recusou a service account: ${j.error_description ?? r.status}`);
  cache = { token: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return cache;
}

async function drive<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { token } = await tokenDrive();
  const r = await fetch(`https://www.googleapis.com/drive/v3/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    cache: "no-store",
  });
  if (!r.ok) {
    const t = await r.text();
    if (r.status === 404) throw new DriveError("Pasta do Drive não encontrada: compartilhe a pasta com o e-mail da service account como Editor.");
    throw new DriveError(`Drive ${r.status}: ${t.slice(0, 200)}`);
  }
  return (await r.json()) as T;
}

export type ArquivoDrive = { id: string; name: string; mimeType: string; size?: string; createdTime?: string };
const COMUM = "supportsAllDrives=true&includeItemsFromAllDrives=true";

export async function listarPasta(pastaId: string, soPastas = false): Promise<ArquivoDrive[]> {
  const q = encodeURIComponent(`'${pastaId}' in parents and trashed = false` + (soPastas ? " and mimeType = 'application/vnd.google-apps.folder'" : ""));
  const out: ArquivoDrive[] = [];
  let page = "";
  do {
    const j = await drive<{ files: ArquivoDrive[]; nextPageToken?: string }>(
      `files?q=${q}&fields=nextPageToken,files(id,name,mimeType,size,createdTime)&pageSize=200&${COMUM}${page ? `&pageToken=${page}` : ""}`,
    );
    out.push(...j.files);
    page = j.nextPageToken ?? "";
  } while (page);
  return out;
}

export async function garantirPasta(paiId: string, nome: string): Promise<string> {
  const existentes = await listarPasta(paiId, true);
  const achou = existentes.find((f) => f.name.toLowerCase() === nome.toLowerCase());
  if (achou) return achou.id;
  const j = await drive<{ id: string }>(`files?${COMUM}`, {
    method: "POST",
    body: JSON.stringify({ name: nome, mimeType: "application/vnd.google-apps.folder", parents: [paiId] }),
  });
  return j.id;
}

export async function moverArquivo(id: string, de: string, para: string) {
  await drive(`files/${id}?addParents=${para}&removeParents=${de}&${COMUM}`, { method: "PATCH", body: "{}" });
}
