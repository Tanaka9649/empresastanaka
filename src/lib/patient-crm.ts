import "server-only";
import { createHash } from "node:crypto";

/** Etapas do CRM de leads (pacientes) de um cliente e o evento enviado ao Meta em cada uma */
export const PATIENT_STAGES = [
  { id: "novo", label: "Novo", metaEvent: "Lead", color: "#64748b" },
  { id: "em_contato", label: "Em contato", metaEvent: "Em contato", color: "#0ea5e9" },
  { id: "pre_orcamento", label: "Pré-orçamento enviado", metaEvent: "Pre-orcamento enviado", color: "#a855f7" },
  { id: "avaliacao_agendada", label: "Avaliação agendada", metaEvent: "Avaliacao agendada", color: "#f59e0b" },
  { id: "fechou", label: "Fechou", metaEvent: "Fechou", color: "#16a34a" },
  { id: "perdido", label: "Perdido", metaEvent: null, color: "#dc2626" },
] as const;

export type PatientStage = (typeof PATIENT_STAGES)[number]["id"];

/** Valores antigos da coluna status → etapas atuais */
const LEGACY: Record<string, PatientStage> = { contatado: "em_contato", agendado: "avaliacao_agendada", fechado: "fechou" };

export function normalizeStage(s: string | null | undefined): PatientStage {
  if (!s) return "novo";
  if (PATIENT_STAGES.some((x) => x.id === s)) return s as PatientStage;
  return LEGACY[s] ?? "novo";
}

export const isPatientStage = (s: unknown): s is PatientStage => typeof s === "string" && PATIENT_STAGES.some((x) => x.id === s);

const sha = (v: string) => createHash("sha256").update(v).digest("hex");

function phoneE164Digits(phone: string | null) {
  if (!phone) return null;
  let d = phone.replace(/\D/g, "");
  if (!d) return null;
  if (d.length <= 11) d = `55${d.replace(/^0+/, "")}`; // número nacional sem DDI
  return d;
}

type LeadForMeta = { metaLeadId: string | null; phone: string | null; email: string | null };
export type MetaSendResult = { meta: "enviado" | "erro" | "sem_conjunto" | "sem_token"; error?: string };

/**
 * Envia a etapa ao conjunto de dados CRM do Meta (API de Conversões, "Leads de conversão").
 * Token: META_CAPI_TOKEN_<id do conjunto> ou META_CAPI_TOKEN.
 */
export async function sendStageToMeta(datasetId: string | null, stage: PatientStage, lead: LeadForMeta): Promise<MetaSendResult> {
  const def = PATIENT_STAGES.find((s) => s.id === stage);
  if (!def?.metaEvent) return { meta: "sem_conjunto" };
  if (!datasetId) return { meta: "sem_conjunto" };
  const token = process.env[`META_CAPI_TOKEN_${datasetId}`] ?? process.env.META_CAPI_TOKEN;
  if (!token) return { meta: "sem_token" };

  const userData: Record<string, unknown> = {};
  if (lead.metaLeadId && /^\d+$/.test(lead.metaLeadId)) userData.lead_id = Number(lead.metaLeadId);
  const ph = phoneE164Digits(lead.phone);
  if (ph) userData.ph = [sha(ph)];
  if (lead.email) userData.em = [sha(lead.email.trim().toLowerCase())];
  if (Object.keys(userData).length === 0) return { meta: "erro", error: "Lead sem lead_id, telefone ou e-mail" };

  const version = process.env.META_GRAPH_VERSION ?? "v23.0";
  const body = {
    data: [
      {
        event_name: def.metaEvent,
        event_time: Math.floor(Date.now() / 1000),
        action_source: "system_generated",
        user_data: userData,
        custom_data: { event_source: "crm", lead_event_source: "Tanaka Metrics Control" },
      },
    ],
  };
  try {
    const res = await fetch(`https://graph.facebook.com/${version}/${encodeURIComponent(datasetId)}/events?access_token=${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    if (res.ok) return { meta: "enviado" };
    const j = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    return { meta: "erro", error: (j?.error?.message ?? `HTTP ${res.status}`).slice(0, 300) };
  } catch (e) {
    return { meta: "erro", error: e instanceof Error ? e.message.slice(0, 300) : "falha de rede" };
  }
}

/** Link do WhatsApp com mensagem pronta */
export function waLink(phone: string | null, text: string) {
  const d = phoneE164Digits(phone);
  if (!d || d.length < 12 || d.length > 13) return null;
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
}
