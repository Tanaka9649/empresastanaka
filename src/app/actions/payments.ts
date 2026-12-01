"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { isBrandSlug } from "@/lib/brands";
import { parseMoney } from "@/lib/parse";
import { currentMonth, monthBounds, todayISO } from "@/lib/format";
import type { ActionState } from "./clients";

async function companyIdFor(slug: string) {
  if (!isBrandSlug(slug)) throw new Error("Empresa inválida");
  const c = await getDb().query.companies.findFirst({ where: eq(schema.companies.slug, slug) });
  if (!c) throw new Error("Empresa não encontrada");
  return c.id;
}

const PaymentSchema = z.object({
  kind: z.enum(["mensalidade", "avulso", "setup", "outro"]),
  description: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v)),
  amount: z
    .string()
    .trim()
    .transform((v) => parseMoney(v))
    .refine((v) => Number.isFinite(v) && v > 0, "Informe um valor maior que zero"),
  dueDate: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v)),
  referenceMonth: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .refine((v) => v == null || /^\d{4}-\d{2}$/.test(v), "Mês de referência inválido"),
  status: z.enum(["pendente", "pago"]),
  paidAt: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v)),
});

export async function addPayment(slug: string, clientId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const raw: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") raw[k] = v;
  const parsed = PaymentSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const companyId = await companyIdFor(slug);
  const d = parsed.data;
  const referenceMonth = d.kind === "mensalidade" ? (d.referenceMonth ?? (d.dueDate ? d.dueDate.slice(0, 7) : currentMonth())) : d.referenceMonth;
  await getDb()
    .insert(schema.contractsPayments)
    .values({
      companyId,
      clientId,
      kind: d.kind,
      description: d.description,
      amount: d.amount,
      dueDate: d.dueDate,
      referenceMonth,
      status: d.status,
      paidAt: d.status === "pago" ? (d.paidAt ?? todayISO()) : null,
    });
  revalidatePath("/", "layout");
  return { ok: "Lançamento registrado." };
}

export async function markPaymentPaid(slug: string, paymentId: string) {
  const companyId = await companyIdFor(slug);
  await getDb()
    .update(schema.contractsPayments)
    .set({ status: "pago", paidAt: todayISO() })
    .where(and(eq(schema.contractsPayments.id, paymentId), eq(schema.contractsPayments.companyId, companyId)));
  revalidatePath("/", "layout");
}

export async function markPaymentPending(slug: string, paymentId: string) {
  const companyId = await companyIdFor(slug);
  await getDb()
    .update(schema.contractsPayments)
    .set({ status: "pendente", paidAt: null })
    .where(and(eq(schema.contractsPayments.id, paymentId), eq(schema.contractsPayments.companyId, companyId)));
  revalidatePath("/", "layout");
}

export async function cancelPayment(slug: string, paymentId: string) {
  const companyId = await companyIdFor(slug);
  await getDb()
    .update(schema.contractsPayments)
    .set({ status: "cancelado", paidAt: null })
    .where(and(eq(schema.contractsPayments.id, paymentId), eq(schema.contractsPayments.companyId, companyId)));
  revalidatePath("/", "layout");
}

export async function deletePayment(slug: string, paymentId: string) {
  const companyId = await companyIdFor(slug);
  await getDb()
    .delete(schema.contractsPayments)
    .where(and(eq(schema.contractsPayments.id, paymentId), eq(schema.contractsPayments.companyId, companyId)));
  revalidatePath("/", "layout");
}

/** Lança as mensalidades do mês atual para todos os contratos ativos que ainda não têm lançamento */
export async function generateMonthlyCharges(slug: string): Promise<void> {
  const companyId = await companyIdFor(slug);
  const db = getDb();
  const month = currentMonth();
  const { end } = monthBounds(month);
  const lastDay = Number(end.slice(8, 10));
  const active = await db.query.clients.findMany({
    where: and(eq(schema.clients.companyId, companyId), eq(schema.clients.contractStatus, "ativo")),
  });
  const existing = await db.query.contractsPayments.findMany({
    where: and(
      eq(schema.contractsPayments.companyId, companyId),
      eq(schema.contractsPayments.kind, "mensalidade"),
      eq(schema.contractsPayments.referenceMonth, month),
      ne(schema.contractsPayments.status, "cancelado"),
    ),
  });
  const has = new Set(existing.map((p) => p.clientId));
  const rows = active
    .filter((c) => c.monthlyFee > 0 && !has.has(c.id))
    .map((c) => ({
      companyId,
      clientId: c.id,
      kind: "mensalidade",
      description: `Mensalidade ${month.slice(5, 7)}/${month.slice(0, 4)}`,
      amount: c.monthlyFee,
      referenceMonth: month,
      dueDate: c.dueDay ? `${month}-${String(Math.min(c.dueDay, lastDay)).padStart(2, "0")}` : null,
      status: "pendente",
      isDemo: c.isDemo,
    }));
  if (rows.length) await db.insert(schema.contractsPayments).values(rows);
  revalidatePath("/", "layout");
}
