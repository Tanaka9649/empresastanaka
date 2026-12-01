"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { isBrandSlug } from "@/lib/brands";
import { parseMoney } from "@/lib/parse";

export type ActionState = { error?: string; ok?: string };

const optText = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();
const optDate = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .refine((v) => v == null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Data inválida")
  .nullable()
  .optional();
const money = z
  .string()
  .trim()
  .transform((v) => (v.trim() === "" ? 0 : parseMoney(v)))
  .refine((v) => Number.isFinite(v) && v >= 0, "Valor inválido");

const ClientSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do cliente"),
  contactName: optText,
  contactPhone: optText,
  contactEmail: optText,
  city: optText,
  segment: optText,
  monthlyFee: money,
  dueDay: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : Number(v)))
    .refine((v) => v == null || (Number.isInteger(v) && v >= 1 && v <= 31), "Dia de vencimento entre 1 e 31")
    .nullable(),
  contractStart: optDate,
  contractRenewal: optDate,
  contractStatus: z.enum(["ativo", "em_negociacao", "pausado", "cancelado", "finalizado"]),
  metaAdAccountId: optText,
  blingAccountRef: optText,
  notes: optText,
});

function read(fd: FormData) {
  const o: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") o[k] = v;
  return o;
}

async function companyIdFor(slug: string) {
  if (!isBrandSlug(slug)) throw new Error("Empresa inválida");
  const c = await getDb().query.companies.findFirst({ where: eq(schema.companies.slug, slug) });
  if (!c) throw new Error("Empresa não encontrada");
  return c.id;
}

export async function createClient(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = ClientSchema.safeParse(read(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const companyId = await companyIdFor(slug);
  const [row] = await getDb()
    .insert(schema.clients)
    .values({ ...parsed.data, companyId })
    .returning({ id: schema.clients.id });
  revalidatePath("/", "layout");
  redirect(`/${slug}/clientes/${row.id}`);
}

export async function updateClient(slug: string, clientId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = ClientSchema.safeParse(read(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const companyId = await companyIdFor(slug);
  await getDb()
    .update(schema.clients)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(and(eq(schema.clients.id, clientId), eq(schema.clients.companyId, companyId)));
  revalidatePath("/", "layout");
  return { ok: "Cliente atualizado." };
}

export async function deleteClient(slug: string, clientId: string) {
  const companyId = await companyIdFor(slug);
  const db = getDb();
  const c = await db.query.clients.findFirst({ where: and(eq(schema.clients.id, clientId), eq(schema.clients.companyId, companyId)) });
  if (!c) return;
  if (c.isFixed) throw new Error("Clientes fixos não podem ser excluídos. Mude o status do contrato, se precisar.");
  await db.delete(schema.clients).where(eq(schema.clients.id, clientId));
  revalidatePath("/", "layout");
  redirect(`/${slug}/clientes`);
}

const HealthSchema = z.object({
  status: z.enum(["verde", "amarelo", "vermelho"]),
  reason: z.string().trim().min(3, "Escreva uma justificativa curta"),
});

export async function setManualHealth(slug: string, clientId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = HealthSchema.safeParse(read(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const companyId = await companyIdFor(slug);
  const db = getDb();
  await db
    .update(schema.clients)
    .set({ healthManualStatus: parsed.data.status, healthManualReason: parsed.data.reason, healthManualAt: new Date(), updatedAt: new Date() })
    .where(and(eq(schema.clients.id, clientId), eq(schema.clients.companyId, companyId)));
  await db.insert(schema.clientHealthSnapshots).values({
    companyId,
    clientId,
    status: parsed.data.status,
    reasons: [parsed.data.reason],
    isManual: true,
    note: parsed.data.reason,
  });
  revalidatePath("/", "layout");
  return { ok: "Semáforo ajustado." };
}

export async function clearManualHealth(slug: string, clientId: string) {
  const companyId = await companyIdFor(slug);
  await getDb()
    .update(schema.clients)
    .set({ healthManualStatus: null, healthManualReason: null, healthManualAt: null, updatedAt: new Date() })
    .where(and(eq(schema.clients.id, clientId), eq(schema.clients.companyId, companyId)));
  revalidatePath("/", "layout");
}
