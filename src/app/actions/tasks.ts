"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { isBrandSlug } from "@/lib/brands";
import { ASSIGNEES, PRIORITIES, TASK_STATUS } from "@/lib/labels";
import { N8N_PATHS, callN8n } from "@/lib/n8n";
import type { ActionState } from "./clients";

const { tasks, projects, taskSubtasks } = schema;

async function companyFor(slug: string) {
  if (!isBrandSlug(slug)) throw new Error("Empresa inválida");
  const c = await getDb().query.companies.findFirst({ where: eq(schema.companies.slug, slug) });
  if (!c) throw new Error("Empresa não encontrada");
  return c;
}

async function ownTask(companyId: number, taskId: string) {
  const t = await getDb().query.tasks.findFirst({ where: and(eq(tasks.id, taskId), eq(tasks.companyId, companyId)) });
  if (!t) throw new Error("Tarefa não encontrada");
  return t;
}

const done = () => revalidatePath("/", "layout");
const opt = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();
const statusEnum = z.enum(TASK_STATUS.map((s) => s.id) as [string, ...string[]]);
const priorityEnum = z.enum(PRIORITIES.map((s) => s.id) as [string, ...string[]]);
const assigneeEnum = z.enum(ASSIGNEES.map((s) => s.id) as [string, ...string[]]);

function read(fd: FormData) {
  const o: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") o[k] = v;
  return o;
}

/* ----------------------------- Projetos ----------------------------- */

const ProjectSchema = z.object({
  name: z.string().trim().min(2, "Dê um nome ao projeto"),
  clientId: opt,
  color: opt,
  description: opt,
});

export async function createProject(slug: string, _p: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = ProjectSchema.safeParse(read(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const c = await companyFor(slug);
  await getDb().insert(projects).values({ ...parsed.data, companyId: c.id });
  done();
  return { ok: "Projeto criado." };
}

export async function setProjectStatus(slug: string, projectId: string, status: "ativo" | "arquivado") {
  const c = await companyFor(slug);
  await getDb().update(projects).set({ status }).where(and(eq(projects.id, projectId), eq(projects.companyId, c.id)));
  done();
}

/* ----------------------------- Tarefas ----------------------------- */

const TaskSchema = z.object({
  title: z.string().trim().min(2, "Escreva o título da tarefa"),
  description: opt,
  status: statusEnum.default("backlog"),
  priority: priorityEnum.default("media"),
  assignee: assigneeEnum.default("tanaka"),
  dueDate: opt,
  clientId: opt,
  projectId: opt,
});

export async function createTask(slug: string, _p: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = TaskSchema.safeParse(read(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const c = await companyFor(slug);
  const db = getDb();
  const [{ max }] = (
    await db.execute(sql`SELECT COALESCE(MAX(position), 0)::int AS max FROM tasks WHERE company_id = ${c.id} AND status = ${parsed.data.status}`)
  ).rows as { max: number }[];
  await db.insert(tasks).values({
    ...parsed.data,
    companyId: c.id,
    position: Number(max) + 1,
    completedAt: parsed.data.status === "concluido" ? new Date() : null,
  });
  done();
  return { ok: "Tarefa criada." };
}

export async function updateTask(slug: string, taskId: string, _p: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = TaskSchema.safeParse(read(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const c = await companyFor(slug);
  const prev = await ownTask(c.id, taskId);
  await getDb()
    .update(tasks)
    .set({
      ...parsed.data,
      completedAt: parsed.data.status === "concluido" ? (prev.completedAt ?? new Date()) : null,
      updatedAt: new Date(),
    })
    .where(eq(tasks.id, taskId));
  done();
  return { ok: "Tarefa salva." };
}

/** Kanban: grava a nova ordem da coluna de destino (e o novo status da tarefa arrastada) */
export async function moveTasks(slug: string, status: string, orderedIds: string[]) {
  if (!statusEnum.safeParse(status).success) throw new Error("Status inválido");
  const ids = orderedIds.filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 500);
  if (!ids.length) return;
  const c = await companyFor(slug);
  await getDb().execute(sql`
    UPDATE tasks t
    SET status = ${status},
        position = x.ord,
        completed_at = CASE WHEN ${status} = 'concluido' THEN COALESCE(t.completed_at, now()) ELSE NULL END,
        updated_at = CASE WHEN t.status <> ${status} THEN now() ELSE t.updated_at END
    FROM jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb) WITH ORDINALITY AS x(id, ord)
    WHERE t.id = x.id::uuid AND t.company_id = ${c.id}
  `);
  done();
}

export async function deleteTask(slug: string, taskId: string) {
  const c = await companyFor(slug);
  await getDb().delete(tasks).where(and(eq(tasks.id, taskId), eq(tasks.companyId, c.id)));
  done();
}

/* ----------------------------- Subtarefas ----------------------------- */

export async function addSubtask(slug: string, taskId: string, _p: ActionState, fd: FormData): Promise<ActionState> {
  const title = String(fd.get("title") ?? "").trim();
  if (title.length < 2) return { error: "Escreva a subtarefa" };
  const c = await companyFor(slug);
  await ownTask(c.id, taskId);
  const db = getDb();
  const [{ max }] = (await db.execute(sql`SELECT COALESCE(MAX(position),0)::int AS max FROM task_subtasks WHERE task_id = ${taskId}`)).rows as { max: number }[];
  await db.insert(taskSubtasks).values({ taskId, title, position: Number(max) + 1 });
  done();
  return { ok: " " };
}

export async function toggleSubtask(slug: string, taskId: string, subtaskId: string) {
  const c = await companyFor(slug);
  await ownTask(c.id, taskId);
  await getDb()
    .update(taskSubtasks)
    .set({ done: sql`NOT ${taskSubtasks.done}` })
    .where(and(eq(taskSubtasks.id, subtaskId), eq(taskSubtasks.taskId, taskId)));
  done();
}

export async function deleteSubtask(slug: string, taskId: string, subtaskId: string) {
  const c = await companyFor(slug);
  await ownTask(c.id, taskId);
  await getDb().delete(taskSubtasks).where(and(eq(taskSubtasks.id, subtaskId), eq(taskSubtasks.taskId, taskId)));
  done();
}

/* ----------------------------- Comentários e links ----------------------------- */

export async function addComment(slug: string, taskId: string, _p: ActionState, fd: FormData): Promise<ActionState> {
  const text = String(fd.get("text") ?? "").trim();
  if (text.length < 1) return { error: "Escreva o comentário" };
  const c = await companyFor(slug);
  const t = await ownTask(c.id, taskId);
  const comments = [...(t.comments ?? []), { at: new Date().toISOString(), author: "tanaka", text: text.slice(0, 4000) }];
  await getDb().update(tasks).set({ comments, updatedAt: new Date() }).where(eq(tasks.id, taskId));
  done();
  return { ok: " " };
}

const LinkSchema = z.object({
  label: z.string().trim().min(1, "Dê um nome ao link").max(120),
  url: z
    .string()
    .trim()
    .url("Link inválido")
    .refine((u) => /^https?:\/\//i.test(u), "Use um link http(s)"),
});

export async function addLink(slug: string, taskId: string, _p: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = LinkSchema.safeParse(read(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const c = await companyFor(slug);
  const t = await ownTask(c.id, taskId);
  await getDb()
    .update(tasks)
    .set({ links: [...(t.links ?? []), parsed.data], updatedAt: new Date() })
    .where(eq(tasks.id, taskId));
  done();
  return { ok: " " };
}

export async function removeLink(slug: string, taskId: string, index: number) {
  const c = await companyFor(slug);
  const t = await ownTask(c.id, taskId);
  const links = (t.links ?? []).filter((_, i) => i !== index);
  await getDb().update(tasks).set({ links, updatedAt: new Date() }).where(eq(tasks.id, taskId));
  done();
}

/* ----------------------------- Delegar ao Hermes ----------------------------- */

export async function delegateTask(slug: string, taskId: string, _p: ActionState, fd: FormData): Promise<ActionState> {
  const agent = String(fd.get("agent") ?? "");
  const instructions = String(fd.get("instructions") ?? "").trim().slice(0, 4000);
  if (!assigneeEnum.safeParse(agent).success || agent === "tanaka") return { error: "Escolha um agente do Hermes" };
  const c = await companyFor(slug);
  const t = await ownTask(c.id, taskId);
  const db = getDb();
  const [client, project, subtasks] = await Promise.all([
    t.clientId ? db.query.clients.findFirst({ where: eq(schema.clients.id, t.clientId) }) : null,
    t.projectId ? db.query.projects.findFirst({ where: eq(projects.id, t.projectId) }) : null,
    db.query.taskSubtasks.findMany({ where: eq(taskSubtasks.taskId, taskId) }),
  ]);

  const payload = {
    tipo: "delegar_tarefa",
    agente: agent,
    instrucoes: instructions || null,
    empresa: { slug: c.slug, nome: c.name },
    cliente: client ? { id: client.id, nome: client.name } : null,
    projeto: project ? { id: project.id, nome: project.name } : null,
    tarefa: {
      id: t.id,
      titulo: t.title,
      descricao: t.description,
      status: t.status,
      prioridade: t.priority,
      prazo: t.dueDate,
      subtarefas: subtasks.map((s) => ({ titulo: s.title, feita: s.done })),
      links: t.links,
    },
    // Para o agente devolver o resultado: POST /api/webhooks/task-update
    retorno: { endpoint: "/api/webhooks/task-update", task_id: t.id },
  };

  const r = await callN8n(N8N_PATHS.delegarTarefa, payload, { action: "delegar-tarefa", agent, companyId: c.id, clientId: t.clientId, taskId });
  const note = r.ok
    ? `Delegada ao ${agent}${instructions ? `: ${instructions}` : ""}`
    : `Tentativa de delegar ao ${agent} falhou (${r.error})`;
  await db
    .update(tasks)
    .set({
      assignee: r.ok ? agent : t.assignee,
      delegatedAt: r.ok ? new Date() : t.delegatedAt,
      status: r.ok && t.status === "backlog" ? "em_andamento" : t.status,
      comments: [...(t.comments ?? []), { at: new Date().toISOString(), author: "plataforma", text: note }],
      updatedAt: new Date(),
    })
    .where(eq(tasks.id, taskId));
  done();
  return r.ok ? { ok: "Tarefa enviada ao agente pelo n8n." } : { error: `Não foi possível delegar: ${r.error}` };
}
