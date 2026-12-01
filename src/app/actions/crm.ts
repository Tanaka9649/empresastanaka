"use server";

import { and, asc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { BRANDS, isBrandSlug } from "@/lib/brands";
import { LEAD_SOURCES } from "@/lib/labels";
import { parseMoney } from "@/lib/parse";
import { firstOpenStageId } from "@/lib/data/crm";
import type { ActionState } from "./clients";

const { crmLeads, crmStages } = schema;

async function crmCompany(slug: string) {
  if (!isBrandSlug(slug) || !BRANDS[slug].hasCrm) throw new Error("Esta empresa não tem CRM");
  const c = await getDb().query.companies.findFirst({ where: eq(schema.companies.slug, slug) });
  if (!c) throw new Error("Empresa não encontrada");
  return c;
}
async function ownLead(companyId: number, id: string) {
  const l = await getDb().query.crmLeads.findFirst({ where: and(eq(crmLeads.id, id), eq(crmLeads.companyId, companyId)) });
  if (!l) throw new Error("Lead não encontrado");
  return l;
}
async function ownStage(companyId: number, id: number) {
  const s = await getDb().query.crmStages.findFirst({ where: and(eq(crmStages.id, id), eq(crmStages.companyId, companyId)) });
  if (!s) throw new Error("Etapa não encontrada");
  return s;
}
const done = () => revalidatePath("/", "layout");
const nowNote = (text: string) => ({ at: new Date().toISOString(), text });

function read(fd: FormData) {
  const o: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") o[k] = v;
  return o;
}
const opt = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

const LeadSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do lead"),
  companyName: opt,
  phone: opt,
  email: opt,
  city: opt,
  source: z.enum(LEAD_SOURCES.map((s) => s.id) as [string, ...string[]]).default("manual"),
  estimatedValue: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : parseMoney(v)))
    .refine((v) => v == null || (Number.isFinite(v) && v >= 0), "Valor inválido")
    .nullable()
    .optional(),
  stageId: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : Number(v)))
    .nullable()
    .optional(),
  lostReason: opt,
  notes: opt,
});

export async function createLead(slug: string, _p: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = LeadSchema.safeParse(read(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const c = await crmCompany(slug);
  const stageId = parsed.data.stageId ? (await ownStage(c.id, parsed.data.stageId)).id : await firstOpenStageId(c.id);
  await getDb()
    .insert(crmLeads)
    .values({ ...parsed.data, stageId, companyId: c.id, position: 0, interactions: [nowNote("Lead cadastrado manualmente")] });
  done();
  return { ok: "Lead adicionado ao funil." };
}

export async function updateLead(slug: string, id: string, _p: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = LeadSchema.safeParse(read(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const c = await crmCompany(slug);
  const prev = await ownLead(c.id, id);
  const interactions = [...(prev.interactions ?? [])];
  if (parsed.data.stageId && parsed.data.stageId !== prev.stageId) {
    const st = await ownStage(c.id, parsed.data.stageId);
    if (st.isLost && !parsed.data.lostReason) return { error: "Informe o motivo da perda" };
    interactions.push(nowNote(`Movido para ${st.name}${st.isLost && parsed.data.lostReason ? ` (${parsed.data.lostReason})` : ""}`));
  }
  await getDb()
    .update(crmLeads)
    .set({ ...parsed.data, stageId: parsed.data.stageId ?? prev.stageId, interactions, updatedAt: new Date() })
    .where(eq(crmLeads.id, id));
  done();
  return { ok: "Lead salvo." };
}

/** Kanban: grava a ordem da etapa de destino; ao entrar em "Perdido" exige motivo */
export async function moveLeads(slug: string, stageId: number, orderedIds: string[], movedId: string, lostReason?: string) {
  const c = await crmCompany(slug);
  const stage = await ownStage(c.id, stageId);
  const lead = await ownLead(c.id, movedId);
  const ids = orderedIds.filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 1000);
  const db = getDb();
  if (lead.stageId !== stage.id) {
    if (stage.isLost && !lostReason && !lead.lostReason) throw new Error("Motivo da perda obrigatório");
    await db
      .update(crmLeads)
      .set({
        stageId: stage.id,
        lostReason: stage.isLost ? (lostReason ?? lead.lostReason) : lead.lostReason,
        interactions: [...(lead.interactions ?? []), nowNote(`Movido para ${stage.name}${stage.isLost && lostReason ? ` (${lostReason})` : ""}`)],
        updatedAt: new Date(),
      })
      .where(eq(crmLeads.id, lead.id));
  }
  await db.execute(sql`
    UPDATE crm_leads l SET position = x.ord
    FROM jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb) WITH ORDINALITY AS x(id, ord)
    WHERE l.id = x.id::uuid AND l.company_id = ${c.id} AND l.stage_id = ${stage.id}
  `);
  done();
}

export async function addInteraction(slug: string, id: string, _p: ActionState, fd: FormData): Promise<ActionState> {
  const text = String(fd.get("text") ?? "").trim().slice(0, 4000);
  if (!text) return { error: "Escreva a interação" };
  const c = await crmCompany(slug);
  const l = await ownLead(c.id, id);
  await getDb()
    .update(crmLeads)
    .set({ interactions: [...(l.interactions ?? []), nowNote(text)], updatedAt: new Date() })
    .where(eq(crmLeads.id, id));
  done();
  return { ok: " " };
}

export async function deleteLead(slug: string, id: string) {
  const c = await crmCompany(slug);
  await getDb().delete(crmLeads).where(and(eq(crmLeads.id, id), eq(crmLeads.companyId, c.id)));
  done();
  redirect(`/${slug}/crm`);
}

/** Converte o lead em cliente: cria o cadastro, move para a etapa de ganho e abre o cliente */
export async function convertLead(slug: string, id: string) {
  const c = await crmCompany(slug);
  const l = await ownLead(c.id, id);
  const db = getDb();
  let clientId = l.convertedClientId;
  if (!clientId) {
    const [client] = await db
      .insert(schema.clients)
      .values({
        companyId: c.id,
        name: l.companyName || l.name,
        contactName: l.companyName ? l.name : null,
        contactPhone: l.phone,
        contactEmail: l.email,
        city: l.city,
        monthlyFee: l.estimatedValue ?? 0,
        contractStatus: "ativo",
        contractStart: new Date().toISOString().slice(0, 10),
        notes: l.notes,
        isDemo: l.isDemo,
      })
      .returning({ id: schema.clients.id });
    clientId = client.id;
  }
  const won = await db.query.crmStages.findFirst({ where: and(eq(crmStages.companyId, c.id), eq(crmStages.isWon, true)) });
  await db
    .update(crmLeads)
    .set({
      convertedClientId: clientId,
      stageId: won?.id ?? l.stageId,
      interactions: [...(l.interactions ?? []), nowNote("Convertido em cliente")],
      updatedAt: new Date(),
    })
    .where(eq(crmLeads.id, id));
  done();
  redirect(`/${slug}/clientes/${clientId}`);
}

/* ----------------------------- Personalizar funil ----------------------------- */

export async function addStage(slug: string, _p: ActionState, fd: FormData): Promise<ActionState> {
  const name = String(fd.get("name") ?? "").trim();
  const color = String(fd.get("color") ?? "").trim() || null;
  if (name.length < 2) return { error: "Dê um nome à etapa" };
  const c = await crmCompany(slug);
  const db = getDb();
  const stages = await db.query.crmStages.findMany({ where: eq(crmStages.companyId, c.id), orderBy: [asc(crmStages.position)] });
  // nova etapa entra antes de "Fechado"/"Perdido"
  const firstFinal = stages.find((s) => s.isWon || s.isLost);
  const pos = firstFinal ? firstFinal.position : (stages.at(-1)?.position ?? 0) + 1;
  if (firstFinal) {
    await db.execute(sql`UPDATE crm_stages SET position = position + 1 WHERE company_id = ${c.id} AND position >= ${pos}`);
  }
  await db.insert(crmStages).values({ companyId: c.id, name, color, position: pos });
  done();
  return { ok: "Etapa criada." };
}

export async function renameStage(slug: string, stageId: number, _p: ActionState, fd: FormData): Promise<ActionState> {
  const name = String(fd.get("name") ?? "").trim();
  const color = String(fd.get("color") ?? "").trim() || null;
  if (name.length < 2) return { error: "Nome muito curto" };
  const c = await crmCompany(slug);
  await ownStage(c.id, stageId);
  await getDb().update(crmStages).set({ name, color }).where(eq(crmStages.id, stageId));
  done();
  return { ok: " " };
}

export async function moveStage(slug: string, stageId: number, dir: -1 | 1) {
  const c = await crmCompany(slug);
  const db = getDb();
  const stages = await db.query.crmStages.findMany({ where: eq(crmStages.companyId, c.id), orderBy: [asc(crmStages.position), asc(crmStages.id)] });
  const i = stages.findIndex((s) => s.id === stageId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= stages.length) return;
  const order = [...stages];
  [order[i], order[j]] = [order[j], order[i]];
  for (let k = 0; k < order.length; k++) {
    if (order[k].position !== k + 1) await db.update(crmStages).set({ position: k + 1 }).where(eq(crmStages.id, order[k].id));
  }
  done();
}

/** Exclui a etapa; os leads dela vão para a primeira etapa aberta. Etapas de ganho/perda são fixas. */
export async function deleteStage(slug: string, stageId: number) {
  const c = await crmCompany(slug);
  const st = await ownStage(c.id, stageId);
  if (st.isWon || st.isLost) throw new Error("As etapas de ganho e perda não podem ser excluídas");
  const db = getDb();
  const stages = await db.query.crmStages.findMany({ where: eq(crmStages.companyId, c.id), orderBy: [asc(crmStages.position)] });
  const target = stages.find((s) => s.id !== stageId && !s.isWon && !s.isLost);
  if (!target) throw new Error("O funil precisa de pelo menos uma etapa aberta");
  await db.update(crmLeads).set({ stageId: target.id }).where(eq(crmLeads.stageId, stageId));
  await db.delete(crmStages).where(eq(crmStages.id, stageId));
  done();
}
