import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { cookies } from "next/headers";
import { CLIENT_COOKIE, SESSION_COOKIE, verifyClientSessionToken, verifySessionToken } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { PATIENT_STAGES, isPatientStage, normalizeStage, sendStageToMeta, waLink, type PatientStage } from "@/lib/patient-crm";

const { metaFormLeads, clients } = schema;

export type PatientLead = {
  id: string;
  stage: PatientStage;
  name: string;
  phone: string | null;
  email: string | null;
  city: string | null;
  campaignName: string | null;
  adName: string | null;
  formName: string | null;
  createdAt: string;
  stageChangedAt: string | null;
  lostReason: string | null;
  notes: string | null;
  fields: Record<string, unknown>;
  history: { stage: string; at: string; by: string; meta?: string; error?: string }[];
  waHref: string | null;
};

/** Quem está pedindo: o dono (tudo) ou um cliente (só os leads dele) */
export async function currentViewer(): Promise<{ kind: "owner" } | { kind: "client"; clientId: string; username: string } | null> {
  const c = await cookies();
  if (await verifySessionToken(c.get(SESSION_COOKIE)?.value)) return { kind: "owner" };
  const s = await verifyClientSessionToken(c.get(CLIENT_COOKIE)?.value);
  return s ? { kind: "client", clientId: s.clientId, username: s.username } : null;
}

export function firstName(n: string | null) {
  return (n ?? "").trim().split(/\s+/)[0] || "";
}

export function waMessage(leadName: string | null, clientName: string) {
  const fn = firstName(leadName);
  return `Olá${fn ? `, ${fn}` : ""}! Aqui é ${clientName} 😊 Vi que você se interessou pela rinomodelação. Se quiser, me manda uma foto do seu nariz de frente e de perfil que eu já te passo um pré-orçamento, e depois agendamos sua avaliação.`;
}

export async function getPatientLeads(clientId: string, clientName: string): Promise<PatientLead[]> {
  const rows = await getDb()
    .select()
    .from(metaFormLeads)
    .where(and(eq(metaFormLeads.clientId, clientId), eq(metaFormLeads.isDemo, false)))
    .orderBy(asc(metaFormLeads.position), desc(metaFormLeads.leadCreatedAt))
    .limit(1000);
  return rows.map((r) => ({
    id: r.id,
    stage: normalizeStage(r.status),
    name: r.fullName ?? "Sem nome",
    phone: r.phone,
    email: r.email,
    city: r.city,
    campaignName: r.campaignName,
    adName: r.adName,
    formName: r.formName,
    createdAt: (r.leadCreatedAt ?? r.createdAt).toISOString(),
    stageChangedAt: r.stageChangedAt?.toISOString() ?? null,
    lostReason: r.lostReason,
    notes: r.notes,
    fields: r.rawFields ?? {},
    history: r.stageHistory ?? [],
    waHref: waLink(r.phone, waMessage(r.fullName, clientName)),
  }));
}

export async function getClientForCrm(clientId: string) {
  return getDb().query.clients.findFirst({ where: eq(clients.id, clientId) });
}

export class PatientError extends Error {}

/** Move um lead de etapa (com ordem da coluna) e envia o evento ao Meta na primeira vez que a etapa é atingida */
export async function movePatientLead(opts: {
  scopeClientId: string | null; // null = dono
  leadId: string;
  stage: string;
  orderedIds?: string[];
  lostReason?: string | null;
  by: string;
}) {
  if (!isPatientStage(opts.stage)) throw new PatientError("Etapa inválida");
  const db = getDb();
  const lead = await db.query.metaFormLeads.findFirst({ where: eq(metaFormLeads.id, opts.leadId) });
  if (!lead || (opts.scopeClientId && lead.clientId !== opts.scopeClientId)) throw new PatientError("Lead não encontrado");
  const client = await db.query.clients.findFirst({ where: eq(clients.id, lead.clientId) });

  const from = normalizeStage(lead.status);
  const history = [...(lead.stageHistory ?? [])];
  const now = new Date();
  let meta: Awaited<ReturnType<typeof sendStageToMeta>> | null = null;

  if (from !== opts.stage) {
    const alreadySent = history.some((h) => h.stage === opts.stage && h.meta === "enviado");
    const def = PATIENT_STAGES.find((s) => s.id === opts.stage)!;
    if (def.metaEvent && !alreadySent) meta = await sendStageToMeta(client?.metaCrmDatasetId ?? null, opts.stage, lead);
    history.push({ stage: opts.stage, at: now.toISOString(), by: opts.by, ...(meta ?? {}) });
  }

  await db
    .update(metaFormLeads)
    .set({
      status: opts.stage,
      stageChangedAt: from !== opts.stage ? now : lead.stageChangedAt,
      lostReason: opts.stage === "perdido" ? (opts.lostReason?.slice(0, 300) ?? lead.lostReason) : null,
      stageHistory: history,
    })
    .where(eq(metaFormLeads.id, lead.id));

  if (opts.orderedIds?.length) {
    const ids = opts.orderedIds.filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 500);
    const own = await db
      .select({ id: metaFormLeads.id })
      .from(metaFormLeads)
      .where(and(eq(metaFormLeads.clientId, lead.clientId), inArray(metaFormLeads.id, ids)));
    const ok = new Set(own.map((o) => o.id));
    await Promise.all(
      ids.filter((id) => ok.has(id)).map((id, i) => db.update(metaFormLeads).set({ position: i }).where(eq(metaFormLeads.id, id))),
    );
  }
  return { ok: true, meta };
}

export async function savePatientNotes(scopeClientId: string | null, leadId: string, notes: string) {
  const db = getDb();
  const lead = await db.query.metaFormLeads.findFirst({ where: eq(metaFormLeads.id, leadId) });
  if (!lead || (scopeClientId && lead.clientId !== scopeClientId)) throw new PatientError("Lead não encontrado");
  await db.update(metaFormLeads).set({ notes: notes.slice(0, 4000) }).where(eq(metaFormLeads.id, leadId));
  return { ok: true };
}
