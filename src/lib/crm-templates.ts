/**
 * Modelos de CRM de leads por tipo de cliente (coluna clients.crm_template).
 * Os ids e nomes de evento ficam gravados nos leads e no Meta: não renomeie o que já está em uso.
 */
export type CrmStage = { id: string; label: string; metaEvent: string | null; color: string };

export type CrmTemplate = {
  id: "estetica" | "solar";
  stages: readonly CrmStage[];
  /** Etapa pela qual a campanha deve ser otimizada no Meta */
  optimizedStage: string;
  lostReasons: readonly string[];
  /** Mensagem pronta do WhatsApp; aceita {nome} e {cliente}. null = abre a conversa sem texto */
  defaultWaMessage: string | null;
  notesPlaceholder: string;
  /** O login do cliente (/portal) pode mover os cards? Se não, só o dono move */
  clientCanMove: boolean;
  /** Valores antigos da coluna status → etapas atuais */
  legacy: Record<string, string>;
};

const NOVO: CrmStage = { id: "novo", label: "Novo", metaEvent: "Lead", color: "#64748b" };
const EM_CONTATO: CrmStage = { id: "em_contato", label: "Em contato", metaEvent: "Em contato", color: "#0ea5e9" };
const FECHOU: CrmStage = { id: "fechou", label: "Fechou", metaEvent: "Fechou", color: "#16a34a" };
const PERDIDO: CrmStage = { id: "perdido", label: "Perdido", metaEvent: null, color: "#dc2626" };

export const CRM_TEMPLATES: Record<CrmTemplate["id"], CrmTemplate> = {
  estetica: {
    id: "estetica",
    stages: [
      NOVO,
      EM_CONTATO,
      { id: "pre_orcamento", label: "Pré-orçamento enviado", metaEvent: "Pre-orcamento enviado", color: "#a855f7" },
      { id: "avaliacao_agendada", label: "Avaliação agendada", metaEvent: "Avaliacao agendada", color: "#f59e0b" },
      FECHOU,
      PERDIDO,
    ],
    optimizedStage: "avaliacao_agendada",
    lostReasons: ["Preço", "Não respondeu / sumiu", "Não era o público", "Fez com outro profissional", "Desistiu do procedimento", "Outro"],
    defaultWaMessage:
      "Olá, {nome}! Aqui é {cliente} 😊 Vi que você se interessou pela rinomodelação. Se quiser, me manda uma foto do seu nariz de frente e de perfil que eu já te passo um pré-orçamento, e depois agendamos sua avaliação.",
    notesPlaceholder: "Ex.: mandou fotos, pré-orçamento R$ …, avaliação dia …",
    clientCanMove: true,
    legacy: { contatado: "em_contato", agendado: "avaliacao_agendada", fechado: "fechou" },
  },
  solar: {
    id: "solar",
    stages: [
      NOVO,
      EM_CONTATO,
      { id: "orcamento_enviado", label: "Orçamento enviado", metaEvent: "Orcamento enviado", color: "#a855f7" },
      { id: "visita_tecnica", label: "Visita técnica", metaEvent: "Visita tecnica", color: "#f59e0b" },
      FECHOU,
      PERDIDO,
    ],
    optimizedStage: "orcamento_enviado",
    lostReasons: ["Preço", "Não respondeu", "Financiamento não aprovado", "Telhado ou local inviável", "Fechou com concorrente", "Fora da área", "Outro"],
    defaultWaMessage: null,
    notesPlaceholder: "Ex.: conta de luz R$ …, orçamento R$ …, visita dia …",
    clientCanMove: false,
    legacy: { contatado: "em_contato", fechado: "fechou" },
  },
};

/** Sem modelo definido vale o de estética (comportamento anterior da REALCE) */
export function getCrmTemplate(id: string | null | undefined): CrmTemplate {
  return id === "solar" ? CRM_TEMPLATES.solar : CRM_TEMPLATES.estetica;
}

export function findStage(t: CrmTemplate, id: string) {
  return t.stages.find((s) => s.id === id);
}

export function normalizeStage(t: CrmTemplate, s: string | null | undefined): string {
  if (!s) return "novo";
  if (findStage(t, s)) return s;
  return t.legacy[s] ?? "novo";
}

/** Mensagem pronta do WhatsApp: a do cliente, se preenchida; senão a do modelo. */
export function waMessage(t: CrmTemplate, custom: string | null | undefined, leadName: string | null, clientName: string) {
  const text = custom?.trim() || t.defaultWaMessage;
  if (!text) return null;
  const first = (leadName ?? "").trim().split(/\s+/)[0] || "";
  const named = first ? text.replace(/\{nome\}/g, () => first) : text.replace(/,?[ \t]*\{nome\}/g, "");
  return named.replace(/\{cliente\}/g, () => clientName);
}
