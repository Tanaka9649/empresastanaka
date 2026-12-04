"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CLIENT_COOKIE, SESSION_COOKIE } from "@/lib/auth";

// O login fica em /api/auth/login (rota pública). Server actions só rodam para o dono (ver middleware).
export async function logout() {
  const c = await cookies();
  c.delete(SESSION_COOKIE);
  c.delete(CLIENT_COOKIE);
  redirect("/login");
}
