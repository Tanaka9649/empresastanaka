import "server-only";
import { createHash } from "node:crypto";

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
 * Envia o evento da etapa ao conjunto de dados CRM do Meta (API de Conversões, "Leads de conversão").
 * Token: META_CAPI_TOKEN_<id do conjunto> ou META_CAPI_TOKEN.
 */
export async function sendStageToMeta(datasetId: string | null, eventName: string | null, lead: LeadForMeta): Promise<MetaSendResult> {
  if (!eventName || !datasetId) return { meta: "sem_conjunto" };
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
        event_name: eventName,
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

/** Link do WhatsApp, com mensagem pronta quando houver */
export function waLink(phone: string | null, text: string | null) {
  const d = phoneE164Digits(phone);
  if (!d || d.length < 12 || d.length > 13) return null;
  return text ? `https://wa.me/${d}?text=${encodeURIComponent(text)}` : `https://wa.me/${d}`;
}
