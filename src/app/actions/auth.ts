"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CLIENT_COOKIE, SESSION_COOKIE, TEAM_COOKIE } from "@/lib/auth";

// O login fica em /api/auth/login (rota pública). Server actions só rodam para o dono (ver middleware).
export async function logout() {
  const c = await cookies();
  c.delete(SESSION_COOKIE);
  c.delete(CLIENT_COOKIE);
  c.delete(TEAM_COOKIE);
  redirect("/login");
}
