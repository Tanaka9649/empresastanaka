"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/lib/db";
import { isBrandSlug } from "@/lib/brands";
import { linesToList, linesToPairs, linesToTriples, type DeckContent } from "@/lib/deck";
import type { ActionState } from "./clients";

async function companyFor(slug: string) {
  if (!isBrandSlug(slug)) throw new Error("Empresa inválida");
  const c = await getDb().query.companies.findFirst({ where: eq(schema.companies.slug, slug) });
  if (!c) throw new Error("Empresa não encontrada");
  return c;
}

const cut = (v: FormDataEntryValue | null, max = 2000) => String(v ?? "").trim().slice(0, max);

async function upsert(companyId: number, values: Partial<typeof schema.companyPresentations.$inferInsert>) {
  await getDb()
    .insert(schema.companyPresentations)
    .values({ companyId, ...values })
    .onConflictDoUpdate({ target: schema.companyPresentations.companyId, set: { ...values, updatedAt: new Date() } });
}

/** Salva o texto base do deck (editor) */
export async function saveDeck(slug: string, _p: ActionState, fd: FormData): Promise<ActionState> {
  const c = await companyFor(slug);
  const positioning = cut(fd.get("positioning"), 200);
  if (positioning.length < 3) return { error: "Escreva o posicionamento da capa" };

  const plans: DeckContent["proposal"]["plans"] = [];
  for (let i = 0; i < 3; i++) {
    const name = cut(fd.get(`plan${i}Name`), 80);
    if (!name) continue;
    plans.push({
      name,
      price: cut(fd.get(`plan${i}Price`), 40),
      period: cut(fd.get(`plan${i}Period`), 40),
      items: linesToList(cut(fd.get(`plan${i}Items`), 3000)).slice(0, 10),
    });
  }

  const slides = {
    coverSubtitle: cut(fd.get("coverSubtitle"), 200),
    about: {
      title: cut(fd.get("aboutTitle"), 80) || "Quem somos",
      text: cut(fd.get("aboutText"), 1200),
      method: linesToPairs(cut(fd.get("method"), 3000))
        .slice(0, 6)
        .map(([title, text]) => ({ title, text })),
    },
    numbers: {
      title: cut(fd.get("numbersTitle"), 80) || "Números e resultados",
      showLive: fd.get("showLive") === "on",
      highlights: linesToPairs(cut(fd.get("highlights"), 2000))
        .slice(0, 4)
        .map(([value, label]) => ({ value, label })),
    },
    scope: {
      title: cut(fd.get("scopeTitle"), 80) || "Escopo, diferenciais e entregáveis",
      items: linesToList(cut(fd.get("scopeItems"), 3000)).slice(0, 8),
      differentials: linesToList(cut(fd.get("differentials"), 3000)).slice(0, 8),
      deliverables: linesToList(cut(fd.get("deliverables"), 3000)).slice(0, 8),
    },
    contact: {
      name: cut(fd.get("contactName"), 80),
      phone: cut(fd.get("contactPhone"), 40),
      email: cut(fd.get("contactEmail"), 120),
      site: cut(fd.get("contactSite"), 120),
    },
  };
  const cases = linesToTriples(cut(fd.get("cases"), 4000))
    .slice(0, 3)
    .map(([title, result, description]) => ({ title, result, description }));
  const proposal = {
    title: cut(fd.get("proposalTitle"), 80) || "Proposta comercial",
    plans,
    conditions: cut(fd.get("conditions"), 1000),
    nextSteps: linesToList(cut(fd.get("nextSteps"), 2000)).slice(0, 6),
    validity: cut(fd.get("validity"), 60),
  };

  await upsert(c.id, { positioning, slides, cases, proposal });
  revalidatePath(`/${slug}/apresentacao`, "layout");
  return { ok: "Texto base salvo. Ele será usado em todas as reuniões." };
}

/** Na reunião: salva a proposta ajustada (e o nome do prospect) como novo padrão */
export async function saveMeetingProposal(slug: string, proposal: DeckContent["proposal"], prospect: string) {
  const c = await companyFor(slug);
  const clean: DeckContent["proposal"] = {
    title: String(proposal.title ?? "").slice(0, 80),
    plans: (proposal.plans ?? []).slice(0, 3).map((p) => ({
      name: String(p.name ?? "").slice(0, 80),
      price: String(p.price ?? "").slice(0, 40),
      period: String(p.period ?? "").slice(0, 40),
      items: (p.items ?? []).map((i) => String(i).slice(0, 200)).slice(0, 10),
    })),
    conditions: String(proposal.conditions ?? "").slice(0, 1000),
    nextSteps: (proposal.nextSteps ?? []).map((i) => String(i).slice(0, 200)).slice(0, 6),
    validity: String(proposal.validity ?? "").slice(0, 60),
  };
  const existing = await getDb().query.companyPresentations.findFirst({ where: eq(schema.companyPresentations.companyId, c.id) });
  if (existing) {
    await getDb()
      .update(schema.companyPresentations)
      .set({ proposal: clean, lastProspectName: prospect.slice(0, 120), updatedAt: new Date() })
      .where(eq(schema.companyPresentations.companyId, c.id));
  } else {
    await upsert(c.id, { proposal: clean, lastProspectName: prospect.slice(0, 120) });
  }
  revalidatePath(`/${slug}/apresentacao`, "layout");
}
