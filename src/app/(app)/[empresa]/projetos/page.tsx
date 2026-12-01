import { Archive, ArchiveRestore, FolderKanban, Plus } from "lucide-react";
import { createProject, createTask, setProjectStatus } from "@/app/actions/tasks";
import { SubmitButton } from "@/components/action-forms";
import { PageHeader } from "@/components/kpi";
import { FilterBar } from "@/components/projects/filter-bar";
import { TaskBoard } from "@/components/projects/task-board";
import { NewTaskForm, ProjectForm } from "@/components/projects/task-forms";
import { TaskPanel } from "@/components/projects/task-panel";
import { TaskCalendarView, TaskListView } from "@/components/projects/task-views";
import { getCompanyOr404 } from "@/lib/data/companies";
import { getBoardTasks, getProjectsAndClients, getTaskDetail, type TaskFilters } from "@/lib/data/projects";
import { currentMonth, todayISO } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Projetos" };

type SP = TaskFilters & { view?: string; tarefa?: string; mes?: string; novo?: string };

export default async function ProjectsPage({ params, searchParams }: { params: Promise<{ empresa: string }>; searchParams: Promise<SP> }) {
  const { empresa } = await params;
  const sp = await searchParams;
  const { company } = await getCompanyOr404(empresa);
  const view = sp.view === "lista" || sp.view === "calendario" ? sp.view : "kanban";
  const filters: TaskFilters = {
    cliente: sp.cliente || undefined,
    prioridade: sp.prioridade || undefined,
    status: view === "kanban" ? undefined : sp.status || undefined,
    responsavel: sp.responsavel || undefined,
    projeto: sp.projeto || undefined,
    q: sp.q?.slice(0, 80) || undefined,
  };
  const month = sp.mes && /^\d{4}-\d{2}$/.test(sp.mes) ? sp.mes : currentMonth();
  const [{ projects, clients }, tasks, detail] = await Promise.all([
    getProjectsAndClients(company.id),
    getBoardTasks(company.id, filters),
    sp.tarefa ? getTaskDetail(company.id, sp.tarefa) : Promise.resolve(null),
  ]);
  const today = todayISO();

  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, view, ...patch })) if (v) p.set(k, v);
    return `?${p.toString()}`;
  };
  const activeProjects = projects.filter((p) => p.status !== "arquivado");
  const projectOpts = activeProjects.map((p) => ({ id: p.id, name: p.name }));
  const clientOpts = clients.map((c) => ({ id: c.id, name: c.name }));
  const open = tasks.filter((t) => t.status !== "concluido");
  const late = open.filter((t) => t.dueDate && t.dueDate < today).length;

  return (
    <>
      <PageHeader
        title="Projetos e demandas"
        description={`${open.length} tarefa(s) em aberto${late ? ` · ${late} atrasada(s)` : ""}`}
      />

      <div className="mb-4">
        <FilterBar projects={projectOpts} clients={clientOpts} view={view} />
      </div>

      <details className="group mb-4 rounded-lg border border-border bg-card shadow-sm" open={tasks.length === 0 && !filters.q}>
        <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 text-sm font-semibold">
          <Plus className="h-4 w-4 text-brand transition group-open:rotate-45" /> Nova tarefa
        </summary>
        <div className="border-t border-border p-5">
          <NewTaskForm
            action={createTask.bind(null, empresa)}
            projects={projectOpts}
            clients={clientOpts}
            defaults={{ clientId: filters.cliente ?? null, projectId: filters.projeto ?? null }}
          />
        </div>
      </details>

      {view === "kanban" && <TaskBoard slug={empresa} tasks={tasks} today={today} />}
      {view === "lista" && <TaskListView tasks={tasks} today={today} hrefFor={(id) => qs({ tarefa: id })} />}
      {view === "calendario" && (
        <TaskCalendarView tasks={tasks} today={today} month={month} hrefFor={(id) => qs({ tarefa: id })} monthHref={(m) => qs({ mes: m, tarefa: undefined })} />
      )}

      <details className="group mt-6 rounded-lg border border-border bg-card shadow-sm">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 text-sm font-semibold">
          <FolderKanban className="h-4 w-4 text-brand" /> Projetos ({activeProjects.length})
        </summary>
        <div className="space-y-4 border-t border-border p-5">
          <ProjectForm action={createProject.bind(null, empresa)} clients={clientOpts} />
          {projects.length > 0 && (
            <ul className="divide-y divide-border rounded-md border border-border">
              {projects.map((p) => {
                const count = tasks.filter((t) => t.projectId === p.id && t.status !== "concluido").length;
                const archived = p.status === "arquivado";
                return (
                  <li key={p.id} className="flex items-center gap-3 px-3 py-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.color ?? "#64748b" }} />
                    <span className={archived ? "flex-1 text-sm text-muted-foreground line-through" : "flex-1 text-sm"}>{p.name}</span>
                    <span className="text-xs text-muted-foreground">{count} em aberto</span>
                    <form action={setProjectStatus.bind(null, empresa, p.id, archived ? "ativo" : "arquivado")}>
                      <SubmitButton variant="ghost" size="sm">
                        {archived ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                        {archived ? "Reativar" : "Arquivar"}
                      </SubmitButton>
                    </form>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </details>

      {detail && <TaskPanel slug={empresa} detail={detail} closeHref={qs({ tarefa: undefined })} projects={projectOpts} clients={clientOpts} />}
    </>
  );
}
