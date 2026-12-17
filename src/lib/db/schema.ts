/**
 * Farol PIER7 — schema do banco (Neon PostgreSQL + Drizzle ORM)
 *
 * Convenções (pensadas para leitura direta pelos agentes do Hermes):
 * - Tabelas e colunas em inglês, snake_case. Valores de status em português, minúsculo, sem acento.
 * - Toda tabela de dados de empresa tem company_id. Empresas: rasant, fecha-mais-solar, tangent, realce (coluna companies.slug).
 * - Valores monetários em R$ (numeric 12,2). Datas "date" no formato AAAA-MM-DD; timestamps com fuso.
 * - is_demo = true marca dados de demonstração (podem ser apagados de uma vez em Configurações).
 * - Documentação completa: docs/SCHEMA.md
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const money = (name: string) => numeric(name, { precision: 12, scale: 2, mode: "number" });
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const isDemo = () => boolean("is_demo").notNull().default(false);

/* ------------------------------------------------------------------ */
/* Base                                                                */
/* ------------------------------------------------------------------ */

export const companies = pgTable("companies", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(), // rasant | fecha-mais-solar | tangent | realce
  name: text("name").notNull(),
  segment: text("segment").notNull(),
  hasCrm: boolean("has_crm").notNull().default(true), // Fecha Mais Solar = false
  openedAt: date("opened_at"), // data de abertura da empresa (base do "faturado desde a abertura")
  sortOrder: integer("sort_order").notNull().default(0),
  isHidden: boolean("is_hidden").notNull().default(false), // oculta do Hub, dos totais gerais e do menu
  createdAt: createdAt(),
});

export const clients = pgTable(
  "clients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    contactName: text("contact_name"),
    contactPhone: text("contact_phone"),
    contactEmail: text("contact_email"),
    city: text("city"),
    segment: text("segment"),
    isFixed: boolean("is_fixed").notNull().default(false), // clientes fixos (ex.: os 3 da Fecha Mais Solar)
    // Contrato
    monthlyFee: money("monthly_fee").notNull().default(0), // MRR do cliente
    dueDay: integer("due_day"), // dia de vencimento (1-31)
    contractStart: date("contract_start"),
    contractRenewal: date("contract_renewal"),
    contractStatus: text("contract_status").notNull().default("ativo"), // ativo | em_negociacao | pausado | cancelado | finalizado
    // Semáforo manual (sobrepõe o automático enquanto estiver preenchido)
    healthManualStatus: text("health_manual_status"), // verde | amarelo | vermelho | null
    healthManualReason: text("health_manual_reason"),
    healthManualAt: timestamp("health_manual_at", { withTimezone: true }),
    // Integrações (ids externos por cliente)
    metaAdAccountId: text("meta_ad_account_id"),
    metaCrmDatasetId: text("meta_crm_dataset_id"), // conjunto de dados CRM do Meta (Leads de conversão)
    crmTemplate: text("crm_template"), // CRM de leads: estetica | solar (null = sem CRM, exceto REALCE)
    crmWaMessage: text("crm_wa_message"), // mensagem pronta do WhatsApp ({nome}, {cliente})
    blingAccountRef: text("bling_account_ref"),
    notes: text("notes"),
    isDemo: isDemo(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("clients_company_idx").on(t.companyId)],
);

export const contractsPayments = pgTable(
  "contracts_payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("mensalidade"), // mensalidade | avulso | setup | outro
    description: text("description"),
    amount: money("amount").notNull(),
    referenceMonth: text("reference_month"), // AAAA-MM (mensalidades)
    dueDate: date("due_date"),
    paidAt: date("paid_at"),
    status: text("status").notNull().default("pendente"), // pendente | pago | cancelado
    isDemo: isDemo(),
    createdAt: createdAt(),
  },
  (t) => [
    index("payments_company_idx").on(t.companyId),
    index("payments_client_idx").on(t.clientId),
    index("payments_paid_idx").on(t.paidAt),
  ],
);

export const clientHealthSnapshots = pgTable(
  "client_health_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
    status: text("status").notNull(), // verde | amarelo | vermelho
    reasons: jsonb("reasons").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    isManual: boolean("is_manual").notNull().default(false),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("health_client_idx").on(t.clientId, t.createdAt)],
);

/* ------------------------------------------------------------------ */
/* CRM, documentos e projetos                                          */
/* ------------------------------------------------------------------ */

export const crmStages = pgTable("crm_stages", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  position: integer("position").notNull().default(0),
  color: text("color"),
  isWon: boolean("is_won").notNull().default(false),
  isLost: boolean("is_lost").notNull().default(false),
  createdAt: createdAt(),
});

export const crmLeads = pgTable(
  "crm_leads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    stageId: integer("stage_id").references(() => crmStages.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    companyName: text("company_name"),
    phone: text("phone"),
    email: text("email"),
    city: text("city"),
    source: text("source").notNull().default("manual"), // meta_ads | zapdata | formulario | indicacao | manual | outro
    estimatedValue: money("estimated_value"),
    lostReason: text("lost_reason"),
    notes: text("notes"),
    interactions: jsonb("interactions").$type<{ at: string; text: string }[]>().notNull().default(sql`'[]'::jsonb`),
    externalId: text("external_id"),
    rawPayload: jsonb("raw_payload"),
    position: integer("position").notNull().default(0),
    convertedClientId: uuid("converted_client_id").references(() => clients.id, { onDelete: "set null" }),
    isDemo: isDemo(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("leads_company_stage_idx").on(t.companyId, t.stageId)],
);

export const clientDocuments = pgTable(
  "client_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "cascade" }),
    category: text("category").notNull().default("outro"), // contrato | briefing | acesso | planilha | drive | outro
    title: text("title").notNull(),
    url: text("url"),
    notes: text("notes"),
    isDemo: isDemo(),
    createdAt: createdAt(),
  },
  (t) => [index("docs_client_idx").on(t.clientId)],
);

export const projects = pgTable("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  description: text("description"),
  status: text("status").notNull().default("ativo"), // ativo | pausado | concluido | arquivado
  color: text("color"),
  isDemo: isDemo(),
  createdAt: createdAt(),
});

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    description: text("description"),
    status: text("status").notNull().default("backlog"), // backlog | em_andamento | revisao | aprovado | concluido
    priority: text("priority").notNull().default("media"), // baixa | media | alta | urgente
    assignee: text("assignee").notNull().default("tanaka"), // tanaka | ceo | trafego | criativo | social | sdr | agenda | dev
    dueDate: date("due_date"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    position: integer("position").notNull().default(0),
    links: jsonb("links").$type<{ label: string; url: string }[]>().notNull().default(sql`'[]'::jsonb`),
    comments: jsonb("comments").$type<{ at: string; author: string; text: string }[]>().notNull().default(sql`'[]'::jsonb`),
    delegatedAt: timestamp("delegated_at", { withTimezone: true }),
    isDemo: isDemo(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("tasks_company_status_idx").on(t.companyId, t.status),
    index("tasks_due_idx").on(t.dueDate),
  ],
);

export const taskSubtasks = pgTable("task_subtasks", {
  id: uuid("id").primaryKey().defaultRandom(),
  taskId: uuid("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  done: boolean("done").notNull().default(false),
  position: integer("position").notNull().default(0),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ */
/* Dados dos clientes (integrações)                                    */
/* ------------------------------------------------------------------ */

export const metaCampaignsDaily = pgTable(
  "meta_campaigns_daily",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    campaignId: text("campaign_id").notNull(),
    campaignName: text("campaign_name"),
    status: text("status"), // ACTIVE | PAUSED | ...
    spend: money("spend").notNull().default(0),
    impressions: integer("impressions").notNull().default(0),
    reach: integer("reach").notNull().default(0),
    clicks: integer("clicks").notNull().default(0),
    leads: integer("leads").notNull().default(0),
    appointments: integer("appointments").notNull().default(0), // consultas/visitas agendadas
    conversions: integer("conversions").notNull().default(0), // vendas/cirurgias fechadas
    revenue: money("revenue").notNull().default(0), // receita atribuída (para ROAS)
    isDemo: isDemo(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("meta_daily_unique").on(t.clientId, t.campaignId, t.date),
    index("meta_daily_client_date_idx").on(t.clientId, t.date),
  ],
);

export const metaFormLeads = pgTable(
  "meta_form_leads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
    metaLeadId: text("meta_lead_id"),
    formId: text("form_id"),
    formName: text("form_name"),
    campaignId: text("campaign_id"),
    campaignName: text("campaign_name"),
    adName: text("ad_name"),
    leadCreatedAt: timestamp("lead_created_at", { withTimezone: true }),
    fullName: text("full_name"),
    phone: text("phone"),
    email: text("email"),
    city: text("city"),
    neighborhood: text("neighborhood"),
    state: text("state"),
    // Energia solar
    energyKwh: numeric("energy_kwh", { precision: 10, scale: 2, mode: "number" }),
    billValue: money("bill_value"),
    // Rinoplastia
    procedure: text("procedure"),
    isFirstSurgery: boolean("is_first_surgery"),
    surgeryForecast: text("surgery_forecast"),
    rawFields: jsonb("raw_fields_json").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    status: text("status").notNull().default("novo"), // novo | em_contato | pre_orcamento | avaliacao_agendada | fechou | perdido
    position: integer("position").notNull().default(0),
    lostReason: text("lost_reason"),
    notes: text("notes"),
    stageChangedAt: timestamp("stage_changed_at", { withTimezone: true }),
    // Histórico de etapas e do envio ao Meta (API de Conversões)
    stageHistory: jsonb("stage_history")
      .$type<{ stage: string; at: string; by: string; meta?: "enviado" | "erro" | "sem_conjunto" | "sem_token"; error?: string }[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    isDemo: isDemo(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("meta_form_leads_unique").on(t.metaLeadId),
    index("meta_form_leads_client_idx").on(t.clientId, t.leadCreatedAt),
  ],
);

/**
 * Lixeira dos leads excluídos do CRM. A linha sai de meta_form_leads (some de todos os números)
 * e fica guardada aqui; o meta_lead_id impede que o robô grave o mesmo lead de novo.
 */
export const metaFormLeadsTrash = pgTable(
  "meta_form_leads_trash",
  {
    id: uuid("id").primaryKey(), // id original do lead
    clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
    metaLeadId: text("meta_lead_id"),
    data: jsonb("data").$type<Record<string, unknown>>().notNull(), // linha original (colunas em snake_case)
    deletedAt: timestamp("deleted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("meta_form_leads_trash_lead_idx").on(t.metaLeadId)],
);

export const blingOrders = pgTable(
  "bling_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
    blingOrderId: text("bling_order_id").notNull(),
    orderNumber: text("order_number"),
    marketplace: text("marketplace"), // shopee | mercado_livre | magalu | amazon | tiktok_shop | outro
    orderDate: date("order_date").notNull(),
    status: text("status"),
    grossTotal: money("gross_total").notNull().default(0),
    netTotal: money("net_total").notNull().default(0),
    feesTotal: money("fees_total").notNull().default(0),
    shipping: money("shipping").notNull().default(0),
    items: jsonb("items_json").$type<{ sku?: string; name: string; qty: number; price: number }[]>().notNull().default(sql`'[]'::jsonb`),
    isDemo: isDemo(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("bling_orders_unique").on(t.clientId, t.blingOrderId),
    index("bling_orders_client_date_idx").on(t.clientId, t.orderDate),
  ],
);

export const marketplaceSimulations = pgTable("marketplace_simulations", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  clientId: uuid("client_id").references(() => clients.id, { onDelete: "cascade" }),
  productName: text("product_name").notNull(),
  sku: text("sku"),
  cost: money("cost").notNull(),
  taxPct: numeric("tax_pct", { precision: 6, scale: 2, mode: "number" }).notNull().default(0),
  targetMarginPct: numeric("target_margin_pct", { precision: 6, scale: 2, mode: "number" }),
  salePrice: money("sale_price"),
  inputs: jsonb("inputs_json").notNull().default(sql`'{}'::jsonb`),
  results: jsonb("results_json").notNull().default(sql`'[]'::jsonb`),
  bestChannel: text("best_channel"),
  createdAt: createdAt(),
});

/** Taxas editáveis dos marketplaces usadas pela calculadora da Rasant (uma linha por canal) */
export const marketplaceFees = pgTable("marketplace_fees", {
  channel: text("channel").primaryKey(), // shopee | ml_classico | ml_premium | magalu | amazon | tiktok_shop
  label: text("label").notNull(),
  // Faixas por preço: [{ upTo: 79.99 | null, pct: 20, fixed: 4.5 }] — upTo null = sem limite
  tiers: jsonb("tiers").$type<{ upTo: number | null; pct: number; fixed: number }[]>().notNull(),
  minFee: numeric("min_fee", { precision: 10, scale: 2, mode: "number" }).notNull().default(0),
  fixedCapPct: numeric("fixed_cap_pct", { precision: 5, scale: 2, mode: "number" }), // tarifa fixa limitada a X% do preço (Shopee: 50)
  notes: text("notes"),
  verifiedAt: timestamp("verified_at", { withTimezone: true }), // conferida no painel do canal (null = só referência pública)
  updatedAt: updatedAt(),
});

export const caktoSales = pgTable(
  "cakto_sales",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    caktoId: text("cakto_id").notNull(),
    productId: text("product_id"),
    productName: text("product_name"),
    offerName: text("offer_name"),
    customerName: text("customer_name"),
    customerEmail: text("customer_email"),
    amount: money("amount").notNull().default(0),
    netAmount: money("net_amount").notNull().default(0),
    status: text("status").notNull().default("aprovada"), // aprovada | pendente | reembolsada | chargeback | cancelada
    saleType: text("sale_type").notNull().default("venda"), // venda | assinatura | renovacao
    paymentMethod: text("payment_method"),
    soldAt: timestamp("sold_at", { withTimezone: true }).notNull(),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    rawPayload: jsonb("raw_payload"),
    isDemo: isDemo(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("cakto_sales_unique").on(t.caktoId), index("cakto_sales_sold_idx").on(t.soldAt)],
);

export const communityUpdates = pgTable("community_updates", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  kind: text("kind").notNull().default("aula"), // aula | modulo | live | comunicado | outro
  title: text("title").notNull(),
  description: text("description"),
  scheduledFor: date("scheduled_for"),
  publishedAt: date("published_at"),
  status: text("status").notNull().default("planejado"), // planejado | em_producao | publicado
  link: text("link"),
  isDemo: isDemo(),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ */
/* Apresentações e log dos agentes                                     */
/* ------------------------------------------------------------------ */

export const presentationDecks = pgTable("presentation_decks", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
  periodStart: date("period_start").notNull(),
  periodEnd: date("period_end").notNull(),
  executiveSummary: text("executive_summary"),
  nextSteps: text("next_steps"),
  aiGeneratedAt: timestamp("ai_generated_at", { withTimezone: true }),
  slides: jsonb("slides_json").notNull().default(sql`'{}'::jsonb`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/**
 * Deck institucional/comercial de cada empresa (Etapa 4) — texto base editado uma vez e reutilizado
 * em todas as reuniões com prospects. Uma linha por empresa.
 * slides_json: { capa, quemSomos, numeros, escopo, proposta } com títulos, textos e listas editáveis.
 */
export const companyPresentations = pgTable("company_presentations", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: integer("company_id").notNull().unique().references(() => companies.id, { onDelete: "cascade" }),
  positioning: text("positioning"), // frase de posicionamento da capa
  slides: jsonb("slides_json").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
  cases: jsonb("cases_json").$type<{ title: string; result: string; description?: string }[]>().notNull().default(sql`'[]'::jsonb`),
  proposal: jsonb("proposal_json").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`), // investimento, condições, próximos passos
  lastProspectName: text("last_prospect_name"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const agentActionsLog = pgTable(
  "agent_actions_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    direction: text("direction").notNull(), // entrada (n8n -> plataforma) | saida (plataforma -> n8n)
    source: text("source").notNull().default("n8n"), // n8n | hermes | plataforma
    agent: text("agent"), // ceo | trafego | criativo | social | sdr | agenda | dev
    action: text("action").notNull(), // ex.: crm-lead, meta-metrics, delegar-tarefa, diagnostico-ia
    endpoint: text("endpoint"),
    companyId: integer("company_id").references(() => companies.id, { onDelete: "set null" }),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
    payload: jsonb("payload"),
    response: jsonb("response"),
    status: text("status").notNull().default("ok"), // ok | erro | pendente
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [index("agent_log_created_idx").on(t.createdAt)],
);

export type Company = typeof companies.$inferSelect;
export type Client = typeof clients.$inferSelect;
export type Payment = typeof contractsPayments.$inferSelect;
export type Task = typeof tasks.$inferSelect;

/* ------------------------------------------------------------------ */
/* Acessos de clientes (só o CRM de leads do próprio cliente)          */
/* ------------------------------------------------------------------ */

export const clientUsers = pgTable(
  "client_users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
    username: text("username").notNull(),
    passwordHash: text("password_hash").notNull(),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("client_users_username_unique").on(t.username)],
);

/* ------------------------------------------------------------------ */
/* Atendimento: atendente de IA no WhatsApp das clínicas               */
/* ------------------------------------------------------------------ */

export const atendClinicas = pgTable(
  "atend_clinicas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companySlug: text("company_slug").notNull(), // empresa do Farol a que a clínica pertence (ex.: realce)
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }), // a clínica como cliente da empresa
    slug: text("slug").notNull(),
    nome: text("nome").notNull(),
    ativo: boolean("ativo").notNull().default(false), // IA ligada para leads novos
    whatsappNumero: text("whatsapp_numero"),
    whatsappStatus: text("whatsapp_status").notNull().default("desconectado"), // desconectado | aguardando_qr | conectado
    whatsappQr: text("whatsapp_qr"),
    whatsappVistoEm: timestamp("whatsapp_visto_em", { withTimezone: true }),
    grupoClinica: text("grupo_clinica"),
    grupoControle: text("grupo_controle"),
    config: jsonb("config").notNull().default(sql`'{}'::jsonb`),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("atend_clinicas_slug_unique").on(t.companySlug, t.slug)],
);

export const atendLeads = pgTable(
  "atend_leads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicaId: uuid("clinica_id").notNull().references(() => atendClinicas.id, { onDelete: "cascade" }),
    nome: text("nome").notNull(),
    telefone: text("telefone").notNull(), // só dígitos, com 55
    cidade: text("cidade"),
    procedimento: text("procedimento"),
    respostas: jsonb("respostas").notNull().default(sql`'{}'::jsonb`), // respostas do formulário e das perguntas
    origem: text("origem").notNull().default("formulario"), // formulario | simulado
    teste: boolean("teste").notNull().default(false),
    status: text("status").notNull().default("novo"), // novo | contatado | respondeu | qualificado | agendando | agendado | atendente | parou | erro
    iaPausada: boolean("ia_pausada").notNull().default(false),
    pausadoPor: text("pausado_por"),
    etapa: jsonb("etapa").notNull().default(sql`'{}'::jsonb`), // estado da conversa usado pelo motor
    agendadoPara: text("agendado_para"),
    contatoEm: timestamp("contato_em", { withTimezone: true }),
    lembreteEm: timestamp("lembrete_em", { withTimezone: true }),
    ultimaMsgEm: timestamp("ultima_msg_em", { withTimezone: true }),
    erro: text("erro"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("atend_leads_clinica_idx").on(t.clinicaId, t.createdAt), index("atend_leads_tel_idx").on(t.clinicaId, t.telefone)],
);

export const atendMensagens = pgTable(
  "atend_mensagens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    leadId: uuid("lead_id").notNull().references(() => atendLeads.id, { onDelete: "cascade" }),
    direcao: text("direcao").notNull(), // saida | entrada | grupo | sistema
    autor: text("autor").notNull(), // bot | lead | atendente | sistema
    texto: text("texto"),
    midiaUrl: text("midia_url"),
    waMessageId: text("wa_message_id"),
    createdAt: createdAt(),
  },
  (t) => [index("atend_msgs_lead_idx").on(t.leadId, t.createdAt)],
);

export type AtendClinica = typeof atendClinicas.$inferSelect;
export type AtendLead = typeof atendLeads.$inferSelect;
export type AtendMensagem = typeof atendMensagens.$inferSelect;

/** Fila de mensagens que o motor da VPS envia pelo WhatsApp da clínica. */
export const atendSaida = pgTable(
  "atend_saida",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicaId: uuid("clinica_id").notNull().references(() => atendClinicas.id, { onDelete: "cascade" }),
    leadId: uuid("lead_id").references(() => atendLeads.id, { onDelete: "cascade" }),
    tipo: text("tipo").notNull(), // lead | grupo
    destino: text("destino").notNull(), // telefone (só dígitos) ou nome do grupo
    texto: text("texto"),
    midiaUrl: text("midia_url"),
    status: text("status").notNull().default("pendente"), // pendente | enviando | enviado | erro
    tentativas: integer("tentativas").notNull().default(0),
    waMessageId: text("wa_message_id"),
    erro: text("erro"),
    enviarApos: timestamp("enviar_apos", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [index("atend_saida_fila_idx").on(t.clinicaId, t.status, t.enviarApos)],
);

/** Tokens do motor da VPS (guardados só como hash). */
export const atendTokens = pgTable("atend_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  hash: text("hash").notNull(),
  criadoEm: createdAt(),
  usadoEm: timestamp("usado_em", { withTimezone: true }),
});
