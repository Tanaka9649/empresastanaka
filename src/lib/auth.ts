import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "tmc_session";
export const CLIENT_COOKIE = "tmc_client";
export const SESSION_DAYS = 7;

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET ausente ou curto (mínimo 32 caracteres).");
  return new TextEncoder().encode(s);
}

export async function createSessionToken(email: string) {
  return new SignJWT({ sub: email, role: "owner" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secret());
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    return payload.role === "owner" && payload.sub === process.env.ADMIN_EMAIL?.trim().toLowerCase();
  } catch {
    return false;
  }
}

/* ---------- Sessão de cliente (só o CRM de leads do próprio cliente) ---------- */

export type ClientSession = { username: string; clientId: string };

export async function createClientSessionToken(username: string, clientId: string) {
  return new SignJWT({ sub: username, role: "client", cid: clientId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secret());
}

export async function verifyClientSessionToken(token: string | undefined): Promise<ClientSession | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (payload.role !== "client" || typeof payload.sub !== "string" || typeof payload.cid !== "string") return null;
    return { username: payload.sub, clientId: payload.cid };
  } catch {
    return null;
  }
}

/** Comparação em tempo constante (funciona no Edge e no Node) */
export function safeEqual(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let diff = ea.length ^ eb.length;
  const len = Math.max(ea.length, eb.length);
  for (let i = 0; i < len; i++) diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  return diff === 0;
}

/* ---------- Sessão da equipe (Estúdio de vídeo) ---------- */

export const TEAM_COOKIE = "farol_equipe";
export type Papel = "ver" | "editar" | "aprovar";
export type AreaEquipe = "estudio" | "marketing";
export type TeamSession = { id: string; nome: string; papel: Papel; area?: AreaEquipe };

export async function createTeamSessionToken(t: TeamSession) {
  return new SignJWT({ sub: t.id, role: "equipe", nome: t.nome, papel: t.papel, area: t.area ?? "estudio" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secret());
}

export async function verifyTeamSessionToken(token: string | undefined): Promise<TeamSession | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (payload.role !== "equipe" || typeof payload.sub !== "string") return null;
    const papel = payload.papel as Papel;
    if (!["ver", "editar", "aprovar"].includes(papel)) return null;
    return { id: payload.sub, nome: String(payload.nome ?? ""), papel, area: payload.area === "marketing" ? "marketing" : "estudio" };
  } catch {
    return null;
  }
}
