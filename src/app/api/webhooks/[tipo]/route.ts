import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { BRANDS, isBrandSlug } from "@/lib/brands";
import { firstOpenStageId } from "@/lib/data/crm";
import { ASSIGNEES, LEAD_SOURCES, TASK_STATUS } from "@/lib/labels";
import { applyDiagnosis, parseDiagnosis } from "@/lib/diagnosis";
import { IngestError, ingestBling, ingestCakto, ingestMetaLeadForm, ingestMetaMetrics } from "@/lib/ingest";

/**
 * Entrada de dados do n8n. A autenticação (header X-Webhook-Secret) é feita no middleware.
 * Todos gravam nas tabelas finais: crm-lead, task-update, meta-metrics, meta-lead-form, bling, cakto, diagnostico
 * Documentação dos campos: docs/WEBHOOKS.md
 */
const TIPOS = ["crm-lead", "task-update", "meta-metrics", "meta-lead-form", "bling", "cakto", "diagnostico"] as const;
type Tipo = (typeof TIPOS)[number];
type Json = Record<string, unknown>;

export const runtime = "nodejs";

class BadRequest extends Error {}

const str = (o: Json, ...keys: string[]) => {
  for (const k of keys) {
    const v = o[k];
    if (v != null && String(v).trim() !== "") return String(v).trim();
  }
  return null;
};
const num = (o: Json, ...keys: string[]) => {
  const s = str(o, ...keys);
  if (s == null) return null;
  const n = s.includes(",") ? Number(s.replace(/\./g, "").replace(",", ".")) : Number(s.replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : null;
};

/** Retorno do agente do Hermes com o diagnóstico de uma apresentação de resultados */
async function processDiagnostico(p: Json) {
  const deckId = str(p, "deck_id", "deckId", "apresentacao_id");
  if (!deckId || !/^[0-9a-f-]{36}$/i.test(deckId)) throw new BadRequest("Campo 'deck_id' é obrigatório (veio no disparo tmc-diagnostico-ia)");
  const d = parseDiagnosis(p);
  if (!d) throw new BadRequest("Envie ao menos 'resumo', 'destaques', 'atencao' ou 'proximos_passos'");
  const deck = await applyDiagnosis(deckId, d, str(p, "agente", "agent"));
  if (!deck) throw new BadRequest("Apresentação não encontrada");
  return { status: 200, companyId: deck.companyId, agent: str(p, "agente", "agent") ?? undefined, body: { ok: true, deck_id: deckId } };
}

async function processCrmLead(p: Json) {
  const slug = str(p, "empresa", "company", "empresa_slug");
  if (!slug || !isBrandSlug(slug)) throw new BadRequest("Campo 'empresa' inválido (use rasant, tangent ou realce)");
  if (!BRANDS[slug].hasCrm) throw new BadRequest("A Fecha Mais Solar não tem CRM");
  const name = str(p, "nome", "name", "full_name");
  if (!name) throw new BadRequest("Campo 'nome' é obrigatório");

  const db = getDb();
  const company = await db.query.companies.findFirst({ where: eq(schema.companies.slug, slug) });
  if (!company) throw new BadRequest("Empresa não encontrada");

  const sourceRaw = (str(p, "origem", "source") ?? "outro").toLowerCase().replace(/[\s-]/g, "_");
  const source = LEAD_SOURCES.some((s) => s.id === sourceRaw) ? sourceRaw : sourceRaw.includes("meta") || sourceRaw.includes("facebook") || sourceRaw.includes("instagram") ? "meta_ads" : "outro";
  const phone = str(p, "telefone", "phone", "whatsapp");
  const externalId = str(p, "external_id", "id_externo", "lead_id");
  const note = str(p, "observacoes", "notes", "mensagem", "message");

  // Etapa: pelo nome (opcional) ou a primeira etapa aberta
  let stageId = await firstOpenStageId(company.id);
  const stageName = str(p, "etapa", "stage");
  if (stageName) {
    const st = await db.query.crmStages.findFirst({
      where: and(eq(schema.crmStages.companyId, company.id), sql`lower(${schema.crmStages.name}) = lower(${stageName})`),
    });
    if (st) stageId = st.id;
  }

  // Duplicado? mesmo external_id ou mesmo telefone num lead da empresa
  const digits = phone?.replace(/\D/g, "") ?? "";
  const existing = externalId
    ? await db.query.crmLeads.findFirst({ where: and(eq(schema.crmLeads.companyId, company.id), eq(schema.crmLeads.externalId, externalId)) })
    : digits.length >= 8
      ? await db.query.crmLeads.findFirst({
          where: and(
            eq(schema.crmLeads.companyId, company.id),
            sql`right(regexp_replace(coalesce(${schema.crmLeads.phone}, ''), '\\D', '', 'g'), 8) = ${digits.slice(-8)}`,
          ),
        })
      : null;

  const at = new Date().toISOString();
  if (existing) {
    await db
      .update(schema.crmLeads)
      .set({
        interactions: [...(existing.interactions ?? []), { at, text: `Novo contato recebido via ${source}${note ? `: ${note}` : ""}` }],
        rawPayload: p,
        updatedAt: new Date(),
      })
      .where(eq(schema.crmLeads.id, existing.id));
    return { status: 200, body: { ok: true, lead_id: existing.id, created: false }, companyId: company.id };
  }

  const [row] = await db
    .insert(schema.crmLeads)
    .values({
      companyId: company.id,
      stageId,
      name,
      companyName: str(p, "empresa_nome", "company_name", "loja", "clinica"),
      phone,
      email: str(p, "email"),
      city: str(p, "cidade", "city"),
      source,
      estimatedValue: num(p, "valor_estimado", "estimated_value", "valor"),
      notes: note,
      externalId,
      rawPayload: p,
      position: 0,
      interactions: [{ at, text: `Lead recebido automaticamente (${source})` }],
    })
    .returning({ id: schema.crmLeads.id });
  return { status: 201, body: { ok: true, lead_id: row.id, created: true }, companyId: company.id };
}

async function processTaskUpdate(p: Json) {
  const taskId = str(p, "task_id", "tarefa_id", "id");
  if (!taskId || !/^[0-9a-f-]{36}$/i.test(taskId)) throw new BadRequest("Campo 'task_id' inválido");
  const db = getDb();
  const t = await db.query.tasks.findFirst({ where: eq(schema.tasks.id, taskId) });
  if (!t) throw new BadRequest("Tarefa não encontrada");
  const status = str(p, "status");
  if (status && !TASK_STATUS.some((s) => s.id === status)) throw new BadRequest("Status inválido (backlog, em_andamento, revisao, aprovado, concluido)");
  const agentRaw = str(p, "agente", "agent") ?? "ceo";
  const agent = ASSIGNEES.some((a) => a.id === agentRaw) ? agentRaw : "ceo";
  const comment = str(p, "comentario", "comment", "resultado", "result");
  const linksIn = Array.isArray(p.links) ? (p.links as Json[]) : [];
  const links = linksIn
    .map((l) => ({ label: str(l, "label", "nome") ?? "Link do agente", url: str(l, "url") ?? "" }))
    .filter((l) => /^https?:\/\//i.test(l.url));

  await db
    .update(schema.tasks)
    .set({
      status: status ?? t.status,
      completedAt: status === "concluido" ? (t.completedAt ?? new Date()) : status ? null : t.completedAt,
      comments: comment ? [...(t.comments ?? []), { at: new Date().toISOString(), author: agent, text: comment.slice(0, 8000) }] : t.comments,
      links: links.length ? [...(t.links ?? []), ...links] : t.links,
      updatedAt: new Date(),
    })
    .where(eq(schema.tasks.id, taskId));
  return { status: 200, body: { ok: true, task_id: taskId }, companyId: t.companyId, taskId, agent };
}

export async function POST(req: Request, { params }: { params: Promise<{ tipo: string }> }) {
  const { tipo } = await params;
  if (!(TIPOS as readonly string[]).includes(tipo)) {
    return NextResponse.json({ ok: false, error: `Webhook desconhecido: ${tipo}` }, { status: 404 });
  }
  let payload: Json;
  try {
    const body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
    payload = body as Json;
  } catch {
    return NextResponse.json({ ok: false, error: "Corpo precisa ser um objeto JSON" }, { status: 400 });
  }

  const db = getDb();
  const log = (status: "ok" | "erro" | "pendente", extra: { error?: string; response?: unknown; companyId?: number; taskId?: string; agent?: string } = {}) =>
    db
      .insert(schema.agentActionsLog)
      .values({
        direction: "entrada",
        source: tipo === "task-update" || tipo === "diagnostico" ? "hermes" : "n8n",
        action: tipo,
        endpoint: `/api/webhooks/${tipo}`,
        payload,
        status,
        error: extra.error ?? null,
        response: (extra.response ?? null) as never,
        companyId: extra.companyId ?? null,
        taskId: extra.taskId ?? null,
        agent: extra.agent ?? null,
      })
      .returning({ id: schema.agentActionsLog.id });

  try {
    const t = tipo as Tipo;
    if (t === "diagnostico") {
      const r = await processDiagnostico(payload);
      await log("ok", { response: r.body, companyId: r.companyId, agent: r.agent });
      return NextResponse.json(r.body, { status: r.status });
    }
    if (t === "crm-lead" || t === "task-update") {
      const r = t === "crm-lead" ? await processCrmLead(payload) : await processTaskUpdate(payload);
      await log("ok", { response: r.body, companyId: r.companyId, taskId: "taskId" in r ? r.taskId : undefined, agent: "agent" in r ? r.agent : undefined });
      return NextResponse.json(r.body, { status: r.status });
    }
    const handler = { "meta-metrics": ingestMetaMetrics, "meta-lead-form": ingestMetaLeadForm, bling: ingestBling, cakto: ingestCakto }[t];
    const r = await handler(payload);
    await log("ok", { response: r.body, companyId: r.companyId ?? undefined });
    return NextResponse.json(r.body, { status: 200 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Erro ao processar";
    const bad = e instanceof BadRequest || e instanceof IngestError;
    await log("erro", { error: msg }).catch(() => {});
    return NextResponse.json({ ok: false, error: bad ? msg : "Erro interno ao processar o webhook" }, { status: bad ? 400 : 500 });
  }
}

export function GET() {
  return NextResponse.json({ ok: false, error: "Use POST" }, { status: 405 });
}
