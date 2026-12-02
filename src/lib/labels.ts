export const CONTRACT_STATUS: Record<string, string> = {
  ativo: "Ativo",
  em_negociacao: "Em negociação",
  pausado: "Pausado",
  cancelado: "Cancelado",
  finalizado: "Finalizado",
};

export const TASK_STATUS = [
  { id: "backlog", label: "Backlog" },
  { id: "em_andamento", label: "Em andamento" },
  { id: "revisao", label: "Revisão" },
  { id: "aprovado", label: "Aprovado" },
  { id: "concluido", label: "Concluído" },
] as const;
export type TaskStatus = (typeof TASK_STATUS)[number]["id"];
export const TASK_STATUS_LABEL: Record<string, string> = Object.fromEntries(TASK_STATUS.map((s) => [s.id, s.label]));

export const PRIORITIES = [
  { id: "baixa", label: "Baixa" },
  { id: "media", label: "Média" },
  { id: "alta", label: "Alta" },
  { id: "urgente", label: "Urgente" },
] as const;
export const PRIORITY_LABEL: Record<string, string> = Object.fromEntries(PRIORITIES.map((s) => [s.id, s.label]));
export const PRIORITY_TONE: Record<string, "neutral" | "warn" | "bad"> = { baixa: "neutral", media: "neutral", alta: "warn", urgente: "bad" };

export const ASSIGNEES = [
  { id: "tanaka", label: "Tanaka" },
  { id: "ceo", label: "Agente CEO" },
  { id: "trafego", label: "Agente Tráfego" },
  { id: "criativo", label: "Agente Criativo" },
  { id: "social", label: "Agente Social" },
  { id: "sdr", label: "Agente SDR" },
  { id: "agenda", label: "Agente Agenda" },
  { id: "dev", label: "Agente Dev" },
] as const;
export const ASSIGNEE_LABEL: Record<string, string> = Object.fromEntries(ASSIGNEES.map((s) => [s.id, s.label]));
export const HERMES_AGENTS = ASSIGNEES.filter((a) => a.id !== "tanaka");

export const LEAD_SOURCES = [
  { id: "meta_ads", label: "Meta Ads" },
  { id: "zapdata", label: "Zapdata" },
  { id: "formulario", label: "Formulário" },
  { id: "indicacao", label: "Indicação" },
  { id: "manual", label: "Manual" },
  { id: "outro", label: "Outro" },
] as const;
export const LEAD_SOURCE_LABEL: Record<string, string> = Object.fromEntries(LEAD_SOURCES.map((s) => [s.id, s.label]));

export const LOST_REASONS = [
  "Preço / sem orçamento",
  "Sem resposta",
  "Fechou com concorrente",
  "Momento errado",
  "Fora do perfil",
  "Outro",
];

export const DOC_CATEGORIES = [
  { id: "contrato", label: "Contrato" },
  { id: "briefing", label: "Briefing" },
  { id: "acesso", label: "Acessos" },
  { id: "planilha", label: "Planilha" },
  { id: "drive", label: "Pasta do Drive" },
  { id: "outro", label: "Outro" },
] as const;
export const DOC_CATEGORY_LABEL: Record<string, string> = Object.fromEntries(DOC_CATEGORIES.map((s) => [s.id, s.label]));

export const COMMUNITY_KINDS = [
  { id: "aula", label: "Nova aula" },
  { id: "modulo", label: "Novo módulo" },
  { id: "live", label: "Live" },
  { id: "comunicado", label: "Comunicado" },
  { id: "outro", label: "Outro" },
];
