"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { isBrandSlug } from "@/lib/brands";
import { DOC_CATEGORIES } from "@/lib/labels";
import type { ActionState } from "./clients";

async function companyFor(slug: string) {
  if (!isBrandSlug(slug) || slug === "fecha-mais-solar") throw new Error("Empresa inválida");
  const c = await getDb().query.companies.findFirst({ where: eq(schema.companies.slug, slug) });
  if (!c) throw new Error("Empresa não encontrada");
  return c;
}

const DocSchema = z.object({
  title: z.string().trim().min(2, "Dê um título ao documento").max(200),
  category: z.enum(DOC_CATEGORIES.map((c) => c.id) as [string, ...string[]]),
  clientId: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .nullable(),
  url: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .refine((v) => v == null || /^https?:\/\/\S+$/i.test(v), "Use um link http(s) válido")
    .nullable(),
  notes: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .nullable(),
});

export async function addDocument(slug: string, _p: ActionState, fd: FormData): Promise<ActionState> {
  const raw: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") raw[k] = v;
  const parsed = DocSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  if (!parsed.data.url && !parsed.data.notes) return { error: "Informe um link ou uma anotação" };
  const c = await companyFor(slug);
  if (parsed.data.clientId) {
    const cl = await getDb().query.clients.findFirst({ where: and(eq(schema.clients.id, parsed.data.clientId), eq(schema.clients.companyId, c.id)) });
    if (!cl) return { error: "Cliente inválido" };
  }
  await getDb().insert(schema.clientDocuments).values({ ...parsed.data, companyId: c.id });
  revalidatePath("/", "layout");
  return { ok: "Documento salvo." };
}

export async function deleteDocument(slug: string, id: string) {
  const c = await companyFor(slug);
  await getDb()
    .delete(schema.clientDocuments)
    .where(and(eq(schema.clientDocuments.id, id), eq(schema.clientDocuments.companyId, c.id)));
  revalidatePath("/", "layout");
}
