import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { atendClinicas, atendLeads, atendMensagens, clients, companies } from "@/lib/db/schema";
import { comPadrao, normalizarTelefone, type ConfigClinica } from "./config";

const slugify = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "clinica";

export async function listarClinicas(empresa: string) {
  return getDb().select().from(atendClinicas).where(eq(atendClinicas.companySlug, empresa)).orderBy(atendClinicas.createdAt);
}

export async function obterClinica(empresa: string, slug: string) {
  const [c] = await getDb().select().from(atendClinicas).where(and(eq(atendClinicas.companySlug, empresa), eq(atendClinicas.slug, slug)));
  return c ? { ...c, config: comPadrao(c.config as Partial<ConfigClinica>) } : null;
}

/** Clientes da empresa (as clínicas), para ativar o Atendimento a partir do cadastro de clientes. */
export async function clientesDaEmpresa(empresa: string) {
  return getDb().select({ id: clients.id, nome: clients.name }).from(clients).innerJoin(companies, eq(companies.id, clients.companyId)).where(eq(companies.slug, empresa)).orderBy(clients.name);
}

export async function criarClinica(empresa: string, nome: string, clientId?: string | null) {
  const base = slugify(nome);
  const existentes = (await listarClinicas(empresa)).map((c) => c.slug);
  let slug = base;
  for (let i = 2; existentes.includes(slug); i++) slug = `${base}-${i}`;
  const [c] = await getDb().insert(atendClinicas).values({ companySlug: empresa, clientId: clientId || null, slug, nome: nome.trim().slice(0, 80), config: comPadrao(null) }).returning();
  return c;
}

export async function salvarClinica(id: string, d: { nome?: string; ativo?: boolean; grupoClinica?: string | null; grupoControle?: string | null; config?: ConfigClinica }) {
  await getDb().update(atendClinicas).set({
    ...(d.nome ? { nome: d.nome.trim().slice(0, 80) } : {}),
    ...(typeof d.ativo === "boolean" ? { ativo: d.ativo } : {}),
    ...(d.grupoClinica !== undefined ? { grupoClinica: d.grupoClinica?.trim() || null } : {}),
    ...(d.grupoControle !== undefined ? { grupoControle: d.grupoControle?.trim() || null } : {}),
    ...(d.config ? { config: comPadrao(d.config) } : {}),
    updatedAt: new Date(),
  }).where(eq(atendClinicas.id, id));
}

export async function pedirConexao(id: string, acao: "conectar" | "desconectar") {
  await getDb().update(atendClinicas).set({ whatsappStatus: acao === "conectar" ? "aguardando_qr" : "desconectado", whatsappQr: null, updatedAt: new Date() }).where(eq(atendClinicas.id, id));
}

export async function leadsDaClinica(clinicaId: string) {
  return getDb().select().from(atendLeads).where(eq(atendLeads.clinicaId, clinicaId)).orderBy(desc(atendLeads.createdAt)).limit(200);
}

export async function mensagensDoLead(leadId: string) {
  return getDb().select().from(atendMensagens).where(eq(atendMensagens.leadId, leadId)).orderBy(atendMensagens.createdAt).limit(500);
}

export async function painel(clinicaId: string) {
  const r = await getDb().execute(sql`
    SELECT count(*)::int AS leads,
      count(*) FILTER (WHERE status <> 'novo' AND status <> 'erro')::int AS contatados,
      count(*) FILTER (WHERE status IN ('respondeu','qualificado','agendando','agendado','atendente'))::int AS responderam,
      count(*) FILTER (WHERE status = 'agendado')::int AS agendados,
      count(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS semana
    FROM atend_leads WHERE clinica_id = ${clinicaId}::uuid AND teste = false`);
  return ((r as unknown as { rows: Record<string, number>[] }).rows ?? [])[0] ?? { leads: 0, contatados: 0, responderam: 0, agendados: 0, semana: 0 };
}

/** Cria um lead. Simulados entram no mesmo caminho dos reais, marcados como teste. */
export async function criarLead(clinicaId: string, d: { nome: string; telefone: string; cidade?: string; procedimento?: string; respostas?: Record<string, string>; origem: "formulario" | "simulado" }) {
  const db = getDb();
  const [c] = await db.select().from(atendClinicas).where(eq(atendClinicas.id, clinicaId));
  if (!c) throw new Error("Clínica não encontrada.");
  const tel = normalizarTelefone(d.telefone);
  if (tel.length < 12 || tel.length > 13) throw new Error("Telefone inválido. Use DDD + número.");
  if (c.whatsappNumero && normalizarTelefone(c.whatsappNumero) === tel) throw new Error("O telefone do lead não pode ser o mesmo número da clínica.");
  const simulado = d.origem === "simulado";
  const [l] = await db.insert(atendLeads).values({
    clinicaId, nome: d.nome.trim().slice(0, 80) || "Cliente", telefone: tel, cidade: d.cidade?.trim() || null,
    procedimento: d.procedimento?.trim() || null, respostas: d.respostas ?? {}, origem: d.origem, teste: simulado,
  }).returning();
  await db.insert(atendMensagens).values({ leadId: l.id, direcao: "sistema", autor: "sistema", texto: simulado ? "Lead simulado criado no Farol." : "Lead recebido do formulário." });
  return l;
}

export async function pausarLead(leadId: string, pausar: boolean, por: string) {
  const db = getDb();
  await db.update(atendLeads).set({ iaPausada: pausar, pausadoPor: pausar ? por : null, updatedAt: new Date() }).where(eq(atendLeads.id, leadId));
  await db.insert(atendMensagens).values({ leadId, direcao: "sistema", autor: "sistema", texto: pausar ? `IA pausada por ${por}.` : `IA retomada por ${por}.` });
}

export async function excluirLeadTeste(leadId: string) {
  await getDb().delete(atendLeads).where(and(eq(atendLeads.id, leadId), eq(atendLeads.teste, true)));
}
