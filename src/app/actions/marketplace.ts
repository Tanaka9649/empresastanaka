"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/lib/db";
import { DEFAULT_FEES, bestChannel, calculate, normalizeInput, type CalcInput, type FeeTier } from "@/lib/marketplaces";
import { parseMoney } from "@/lib/parse";
import type { ActionState } from "./clients";

async function rasant() {
  const c = await getDb().query.companies.findFirst({ where: eq(schema.companies.slug, "rasant") });
  if (!c) throw new Error("Empresa Rasant não encontrada");
  return c;
}

/** Linhas no formato "79,99 | 20 | 4,50" (até R$ | comissão % | tarifa fixa R$); "acima" ou vazio = sem limite */
function parseTiers(text: string): FeeTier[] {
  const tiers: FeeTier[] = [];
  for (const line of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const [a, b, c] = line.split("|").map((x) => x.trim());
    const upTo = !a || /acima|sem|resto|\+|∞/i.test(a) ? null : parseMoney(a);
    const pct = parseMoney(b ?? "");
    const fixed = c ? parseMoney(c) : 0;
    if ((upTo !== null && !Number.isFinite(upTo)) || !Number.isFinite(pct) || pct < 0 || pct > 100 || !Number.isFinite(fixed) || fixed < 0) {
      throw new Error(`Linha inválida: "${line}"`);
    }
    tiers.push({ upTo, pct, fixed });
  }
  if (!tiers.length) throw new Error("Informe ao menos uma faixa");
  tiers.sort((x, y) => (x.upTo ?? Infinity) - (y.upTo ?? Infinity));
  if (tiers[tiers.length - 1].upTo !== null) tiers.push({ ...tiers[tiers.length - 1], upTo: null });
  return tiers;
}

export async function saveFees(_p: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const db = getDb();
    const current = new Map((await db.query.marketplaceFees.findMany()).map((r) => [r.channel, r]));
    for (const d of DEFAULT_FEES) {
      const tiers = parseTiers(String(fd.get(`tiers_${d.channel}`) ?? ""));
      const minFee = parseMoney(String(fd.get(`min_${d.channel}`) || "0"));
      const capRaw = String(fd.get(`cap_${d.channel}`) ?? "").trim();
      const cap = capRaw ? parseMoney(capRaw) : null;
      if (cap != null && (!Number.isFinite(cap) || cap <= 0 || cap > 100)) throw new Error(`${d.label}: limite da tarifa fixa precisa ficar entre 1 e 100%`);
      const notes = String(fd.get(`notes_${d.channel}`) ?? "").trim().slice(0, 300) || null;
      // "Conferida": mantém a data original enquanto continuar marcada; desmarcar apaga
      const checked = fd.get(`verified_${d.channel}`) === "on";
      const verifiedAt = checked ? (current.get(d.channel)?.verifiedAt ?? new Date()) : null;
      const values = { channel: d.channel, label: d.label, tiers, minFee: Number.isFinite(minFee) ? minFee : 0, fixedCapPct: cap, notes, verifiedAt };
      await db
        .insert(schema.marketplaceFees)
        .values(values)
        .onConflictDoUpdate({ target: schema.marketplaceFees.channel, set: { ...values, updatedAt: new Date() } });
    }
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Não foi possível salvar as taxas" };
  }
  revalidatePath("/rasant", "layout");
  return { ok: "Taxas atualizadas. Todas as simulações novas já usam os valores novos." };
}

export async function restoreDefaultFees() {
  const db = getDb();
  for (const d of DEFAULT_FEES) {
    const values = { channel: d.channel, label: d.label, tiers: d.tiers, minFee: d.minFee, fixedCapPct: d.fixedCapPct ?? null, notes: d.notes ?? null, verifiedAt: null };
    await db.insert(schema.marketplaceFees).values(values).onConflictDoUpdate({ target: schema.marketplaceFees.channel, set: { ...values, updatedAt: new Date() } });
  }
  revalidatePath("/rasant", "layout");
}

export async function saveSimulation(input: { productName: string; sku?: string; clientId: string | null; calc: CalcInput }): Promise<ActionState> {
  const name = input.productName.trim().slice(0, 160);
  if (name.length < 2) return { error: "Dê um nome ao produto para salvar" };
  const inp = normalizeInput(input.calc);
  if (!(inp.cost >= 0) || !(inp.price != null || inp.targetMarginPct != null)) return { error: "Informe o custo e o preço de venda ou a margem desejada" };
  const c = await rasant();
  const db = getDb();
  if (input.clientId) {
    const cl = await db.query.clients.findFirst({ where: and(eq(schema.clients.id, input.clientId), eq(schema.clients.companyId, c.id)) });
    if (!cl) return { error: "Cliente inválido" };
  }
  // Recalcula no servidor com as taxas atuais (não confia no resultado vindo da tela)
  const { getFees } = await import("@/lib/data/marketplace");
  const fees = await getFees();
  const rows = calculate(fees, inp);
  await db.insert(schema.marketplaceSimulations).values({
    companyId: c.id,
    clientId: input.clientId,
    productName: name,
    sku: input.sku?.trim().slice(0, 60) || null,
    cost: inp.cost,
    taxPct: inp.taxPct,
    targetMarginPct: inp.targetMarginPct,
    salePrice: inp.price,
    inputs: { ...inp, fees },
    results: rows,
    bestChannel: bestChannel(rows, inp.price != null),
  });
  revalidatePath("/rasant", "layout");
  return { ok: input.clientId ? "Simulação salva no perfil do cliente." : "Simulação salva." };
}

export async function deleteSimulation(id: string) {
  const c = await rasant();
  await getDb()
    .delete(schema.marketplaceSimulations)
    .where(and(eq(schema.marketplaceSimulations.id, id), eq(schema.marketplaceSimulations.companyId, c.id)));
  revalidatePath("/rasant", "layout");
}
