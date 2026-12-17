import { NextResponse } from "next/server";
import { garantirColunaArea } from "@/lib/equipe";
import { eq, sql } from "drizzle-orm";
import {
  CLIENT_COOKIE,
  SESSION_COOKIE,
  TEAM_COOKIE,
  createTeamSessionToken,
  SESSION_DAYS,
  createClientSessionToken,
  createSessionToken,
  safeEqual,
} from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { verifyPassword } from "@/lib/password";

export const runtime = "nodejs";

const cookieOpts = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_DAYS * 24 * 60 * 60,
};
const wait = () => new Promise((r) => setTimeout(r, 600)); // freia tentativas em sequência
const safeNext = (n: unknown) => (typeof n === "string" && n.startsWith("/") && !n.startsWith("//") ? n : "/");

/** Login do dono (e-mail) ou de cliente (usuário). Responde JSON com o destino. */
export async function POST(req: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Requisição inválida." }, { status: 400 });
  }
  const login = String(body.login ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  if (!login || !password) return NextResponse.json({ ok: false, error: "Informe usuário e senha." }, { status: 400 });
  if (!process.env.AUTH_SECRET) {
    return NextResponse.json({ ok: false, error: "Login ainda não configurado: defina AUTH_SECRET na Vercel." }, { status: 500 });
  }

  // 1) Dono
  const expectedEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const expectedPassword = process.env.ADMIN_PASSWORD;
  if (expectedEmail && expectedPassword && safeEqual(login, expectedEmail)) {
    if (!safeEqual(password, expectedPassword)) {
      await wait();
      return NextResponse.json({ ok: false, error: "Usuário ou senha incorretos." }, { status: 401 });
    }
    const res = NextResponse.json({ ok: true, next: safeNext(body.next) });
    res.cookies.set(SESSION_COOKIE, await createSessionToken(expectedEmail), cookieOpts);
    res.cookies.delete(CLIENT_COOKIE);
    return res;
  }

  const db = getDb();

  // 2) Equipe (acesso só ao Estúdio de vídeo)
  if (login.includes("@")) {
    await garantirColunaArea();
    const r = await db.execute(sql`SELECT id, nome, papel, area, ativo, senha_hash FROM usuarios_equipe WHERE email = ${login}`);
    const m = (((r as unknown as { rows?: unknown[] }).rows ?? []) as { id: string; nome: string; papel: "ver" | "editar" | "aprovar"; area: string; ativo: boolean; senha_hash: string }[])[0];
    if (m) {
      if (!m.ativo || !verifyPassword(password, m.senha_hash)) {
        await wait();
        return NextResponse.json({ ok: false, error: "Usuário ou senha incorretos." }, { status: 401 });
      }
      await db.execute(sql`UPDATE usuarios_equipe SET ultimo_login = now() WHERE id = ${m.id}::uuid`);
      const res = NextResponse.json({ ok: true, next: "/estudio" });
      res.cookies.set(TEAM_COOKIE, await createTeamSessionToken({ id: m.id, nome: m.nome, papel: m.papel, area: m.area === "marketing" ? "marketing" : "estudio" }), cookieOpts);
      res.cookies.delete(CLIENT_COOKIE);
      res.cookies.delete(SESSION_COOKIE);
      return res;
    }
  }

  // 3) Cliente (acesso só ao CRM de leads dele)
  const user = await db.query.clientUsers.findFirst({ where: eq(schema.clientUsers.username, login) });
  if (!user || !verifyPassword(password, user.passwordHash)) {
    await wait();
    return NextResponse.json({ ok: false, error: "Usuário ou senha incorretos." }, { status: 401 });
  }
  await db.update(schema.clientUsers).set({ lastLoginAt: new Date() }).where(eq(schema.clientUsers.id, user.id));
  const res = NextResponse.json({ ok: true, next: "/portal" });
  res.cookies.set(CLIENT_COOKIE, await createClientSessionToken(user.username, user.clientId), cookieOpts);
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
