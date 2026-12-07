"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import type { ActionState } from "./clients";

const uuidRe = /^[0-9a-f-]{36}$/i;

/** Salva o id do conjunto de dados CRM do Meta (Leads de conversão) do cliente */
export async function saveCrmDataset(clientId: string, _p: ActionState, fd: FormData): Promise<ActionState> {
  if (!uuidRe.test(clientId)) return { error: "Cliente inválido" };
  const v = String(fd.get("datasetId") ?? "").trim();
  if (v && !/^\d{6,25}$/.test(v)) return { error: "O ID do conjunto de dados tem só números" };
  await getDb().update(schema.clients).set({ metaCrmDatasetId: v || null }).where(eq(schema.clients.id, clientId));
  revalidatePath("/", "layout");
  return { ok: v ? "Conjunto de dados salvo" : "Conjunto de dados removido" };
}

/** Salva a mensagem pronta do WhatsApp do cliente (vazio = padrão do modelo) */
export async function saveCrmWaMessage(clientId: string, _p: ActionState, fd: FormData): Promise<ActionState> {
  if (!uuidRe.test(clientId)) return { error: "Cliente inválido" };
  const v = String(fd.get("message") ?? "").trim();
  if (v.length > 1000) return { error: "Mensagem com no máximo 1000 caracteres" };
  await getDb().update(schema.clients).set({ crmWaMessage: v || null }).where(eq(schema.clients.id, clientId));
  revalidatePath("/", "layout");
  return { ok: "Mensagem salva" };
}

/** Cria ou atualiza o login do cliente (acesso só ao CRM de leads dele) */
export async function saveClientLogin(clientId: string, _p: ActionState, fd: FormData): Promise<ActionState> {
  if (!uuidRe.test(clientId)) return { error: "Cliente inválido" };
  const username = String(fd.get("username") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) return { error: "Usuário: 3 a 40 caracteres, só letras, números, ponto, hífen ou _" };
  if (username.includes("@")) return { error: "Use um usuário sem @" };
  const db = getDb();
  const taken = await db.query.clientUsers.findFirst({
    where: and(eq(schema.clientUsers.username, username), ne(schema.clientUsers.clientId, clientId)),
  });
  if (taken) return { error: "Esse usuário já é de outro cliente" };
  const existing = await db.query.clientUsers.findFirst({ where: eq(schema.clientUsers.clientId, clientId) });
  if (!existing && password.length < 8) return { error: "Senha com pelo menos 8 caracteres" };
  if (existing && password && password.length < 8) return { error: "Senha com pelo menos 8 caracteres" };
  if (existing) {
    await db
      .update(schema.clientUsers)
      .set({ username, ...(password ? { passwordHash: hashPassword(password) } : {}) })
      .where(eq(schema.clientUsers.id, existing.id));
  } else {
    await db.insert(schema.clientUsers).values({ clientId, username, passwordHash: hashPassword(password) });
  }
  revalidatePath("/", "layout");
  return { ok: existing ? "Acesso atualizado" : "Acesso criado" };
}

export async function removeClientLogin(clientId: string) {
  if (!uuidRe.test(clientId)) return;
  await getDb().delete(schema.clientUsers).where(eq(schema.clientUsers.clientId, clientId));
  revalidatePath("/", "layout");
}
