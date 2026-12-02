"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { todayISO } from "@/lib/format";
import type { ActionState } from "./clients";

async function tangent() {
  const c = await getDb().query.companies.findFirst({ where: eq(schema.companies.slug, "tangent") });
  if (!c) throw new Error("Empresa Tangent não encontrada");
  return c;
}

const opt = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v));
const UpdateSchema = z.object({
  kind: z.enum(["aula", "modulo", "live", "comunicado", "outro"]),
  title: z.string().trim().min(2, "Dê um título").max(200),
  description: opt,
  scheduledFor: opt.refine((v) => v == null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Data inválida"),
  status: z.enum(["planejado", "em_producao", "publicado"]),
  link: opt.refine((v) => v == null || /^https?:\/\//i.test(v), "Use um link http(s)"),
});

export async function saveCommunityUpdate(id: string | null, _p: ActionState, fd: FormData): Promise<ActionState> {
  const raw: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") raw[k] = v;
  const parsed = UpdateSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const c = await tangent();
  const d = parsed.data;
  const values = { ...d, publishedAt: d.status === "publicado" ? (d.scheduledFor && d.scheduledFor <= todayISO() ? d.scheduledFor : todayISO()) : null };
  const db = getDb();
  if (id) {
    await db.update(schema.communityUpdates).set(values).where(and(eq(schema.communityUpdates.id, id), eq(schema.communityUpdates.companyId, c.id)));
  } else {
    await db.insert(schema.communityUpdates).values({ ...values, companyId: c.id });
  }
  revalidatePath("/tangent", "layout");
  return { ok: id ? "Atualização salva." : "Atualização planejada." };
}

export async function setCommunityStatus(id: string, status: "planejado" | "em_producao" | "publicado") {
  const c = await tangent();
  await getDb()
    .update(schema.communityUpdates)
    .set({ status, publishedAt: status === "publicado" ? todayISO() : null })
    .where(and(eq(schema.communityUpdates.id, id), eq(schema.communityUpdates.companyId, c.id)));
  revalidatePath("/tangent", "layout");
}

export async function deleteCommunityUpdate(id: string) {
  const c = await tangent();
  await getDb().delete(schema.communityUpdates).where(and(eq(schema.communityUpdates.id, id), eq(schema.communityUpdates.companyId, c.id)));
  revalidatePath("/tangent", "layout");
}
