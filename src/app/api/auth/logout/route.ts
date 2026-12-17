import { NextResponse } from "next/server";
import { CLIENT_COOKIE, SESSION_COOKIE, TEAM_COOKIE } from "@/lib/auth";

/** Sair: apaga todas as sessões (dono, equipe e cliente). */
export async function POST() {
  const res = NextResponse.json({ ok: true });
  for (const c of [SESSION_COOKIE, TEAM_COOKIE, CLIENT_COOKIE]) res.cookies.delete(c);
  return res;
}
