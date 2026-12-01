import "server-only";
import { and, asc, desc, eq, inArray, ne, sql, type SQL } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";

const { tasks, projects, clients, taskSubtasks } = schema;

export type TaskFilters = {
  cliente?: string;
  prioridade?: string;
  status?: string;
  responsavel?: string;
  projeto?: string;
  q?: string;
};

export type BoardTask = {
  id: string;
  title: string;
  status: string;
  priority: string;
  assignee: string;
  dueDate: string | null;
  position: number;
  clientId: string | null;
  clientName: string | null;
  projectId: string | null;
  projectName: string | null;
  projectColor: string | null;
  subtasksDone: number;
  subtasksTotal: number;
  commentsCount: number;
  linksCount: number;
  delegated: boolean;
  isDemo: boolean;
};

export async function getProjectsAndClients(companyId: number) {
  const db = getDb();
  const [projectList, clientList] = await Promise.all([
    db.query.projects.findMany({ where: eq(projects.companyId, companyId), orderBy: [asc(projects.status), asc(projects.name)] }),
    db
      .select({ id: clients.id, name: clients.name })
      .from(clients)
      .where(and(eq(clients.companyId, companyId), ne(clients.contractStatus, "cancelado")))
      .orderBy(asc(clients.name)),
  ]);
  return { projects: projectList, clients: clientList };
}

export async function getBoardTasks(companyId: number, f: TaskFilters): Promise<BoardTask[]> {
  const db = getDb();
  const where: SQL[] = [eq(tasks.companyId, companyId)];
  if (f.cliente) where.push(eq(tasks.clientId, f.cliente));
  if (f.prioridade) where.push(eq(tasks.priority, f.prioridade));
  if (f.status) where.push(eq(tasks.status, f.status));
  if (f.responsavel) where.push(eq(tasks.assignee, f.responsavel));
  if (f.projeto) where.push(eq(tasks.projectId, f.projeto));
  if (f.q) where.push(sql`${tasks.title} ILIKE ${"%" + f.q + "%"}`);

  const rows = await db
    .select({
      id: tasks.id,
      title: tasks.title,
      status: tasks.status,
      priority: tasks.priority,
      assignee: tasks.assignee,
      dueDate: tasks.dueDate,
      position: tasks.position,
      clientId: tasks.clientId,
      clientName: clients.name,
      projectId: tasks.projectId,
      projectName: projects.name,
      projectColor: projects.color,
      comments: tasks.comments,
      links: tasks.links,
      delegatedAt: tasks.delegatedAt,
      isDemo: tasks.isDemo,
    })
    .from(tasks)
    .leftJoin(clients, eq(clients.id, tasks.clientId))
    .leftJoin(projects, eq(projects.id, tasks.projectId))
    .where(and(...where))
    .orderBy(asc(tasks.position), asc(tasks.dueDate), desc(tasks.createdAt));

  const ids = rows.map((r) => r.id);
  const counts = ids.length
    ? await db
        .select({
          taskId: taskSubtasks.taskId,
          total: sql<number>`count(*)::int`,
          done: sql<number>`count(*) filter (where ${taskSubtasks.done})::int`,
        })
        .from(taskSubtasks)
        .where(inArray(taskSubtasks.taskId, ids))
        .groupBy(taskSubtasks.taskId)
    : [];
  const cm = new Map(counts.map((c) => [c.taskId, c]));

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    status: r.status,
    priority: r.priority,
    assignee: r.assignee,
    dueDate: r.dueDate,
    position: r.position,
    clientId: r.clientId,
    clientName: r.clientName,
    projectId: r.projectId,
    projectName: r.projectName,
    projectColor: r.projectColor,
    subtasksDone: Number(cm.get(r.id)?.done ?? 0),
    subtasksTotal: Number(cm.get(r.id)?.total ?? 0),
    commentsCount: r.comments?.length ?? 0,
    linksCount: r.links?.length ?? 0,
    delegated: !!r.delegatedAt,
    isDemo: r.isDemo,
  }));
}

export async function getTaskDetail(companyId: number, taskId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(taskId)) return null;
  const db = getDb();
  const task = await db.query.tasks.findFirst({ where: and(eq(tasks.id, taskId), eq(tasks.companyId, companyId)) });
  if (!task) return null;
  const [subtasks, log] = await Promise.all([
    db.query.taskSubtasks.findMany({ where: eq(taskSubtasks.taskId, taskId), orderBy: [asc(taskSubtasks.position), asc(taskSubtasks.createdAt)] }),
    db.query.agentActionsLog.findMany({
      where: eq(schema.agentActionsLog.taskId, taskId),
      orderBy: [desc(schema.agentActionsLog.createdAt)],
      limit: 5,
    }),
  ]);
  return { task, subtasks, log };
}
