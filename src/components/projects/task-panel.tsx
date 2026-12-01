import Link from "next/link";
import { CheckCircle2, Circle, ExternalLink, Trash2, X } from "lucide-react";
import {
  addComment,
  addLink,
  addSubtask,
  delegateTask,
  deleteSubtask,
  deleteTask,
  removeLink,
  toggleSubtask,
  updateTask,
} from "@/app/actions/tasks";
import { ConfirmSubmit } from "@/components/action-forms";
import { Badge } from "@/components/ui/badge";
import type { getTaskDetail } from "@/lib/data/projects";
import { ASSIGNEE_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { AssigneeAvatar } from "./task-meta";
import { CommentForm, DelegateForm, EditTaskForm, InlineAddForm, LinkForm } from "./task-forms";

type Detail = NonNullable<Awaited<ReturnType<typeof getTaskDetail>>>;
type Opt = { id: string; name: string };

const dt = (iso: string | Date) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(
    new Date(iso),
  );

export function TaskPanel({ slug, detail, closeHref, projects, clients }: { slug: string; detail: Detail; closeHref: string; projects: Opt[]; clients: Opt[] }) {
  const { task: t, subtasks, log } = detail;
  const doneCount = subtasks.filter((s) => s.done).length;
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <Link href={closeHref} scroll={false} aria-label="Fechar tarefa" className="absolute inset-0 bg-black/40" />
      <aside role="dialog" aria-label={t.title} className="relative flex h-full w-full max-w-2xl flex-col overflow-y-auto border-l border-border bg-background shadow-xl">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border bg-background/95 px-6 py-3 backdrop-blur">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <AssigneeAvatar assignee={t.assignee} />
            {ASSIGNEE_LABEL[t.assignee] ?? t.assignee}
            {t.delegatedAt && <Badge tone="brand">Delegada em {dt(t.delegatedAt)}</Badge>}
            {t.isDemo && <Badge>Demonstração</Badge>}
          </div>
          <div className="flex items-center gap-1">
            <form action={deleteTask.bind(null, slug, t.id)}>
              <ConfirmSubmit message="Excluir esta tarefa?" size="icon" className="h-8 w-8">
                <Trash2 className="h-4 w-4 text-bad" />
                <span className="sr-only">Excluir tarefa</span>
              </ConfirmSubmit>
            </form>
            <Link href={closeHref} scroll={false} className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-muted" aria-label="Fechar">
              <X className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <div className="space-y-8 px-6 py-6">
          <EditTaskForm
            key={t.updatedAt.toISOString()}
            action={updateTask.bind(null, slug, t.id)}
            v={{
              title: t.title,
              description: t.description,
              status: t.status,
              priority: t.priority,
              assignee: t.assignee,
              dueDate: t.dueDate,
              clientId: t.clientId,
              projectId: t.projectId,
            }}
            projects={projects}
            clients={clients}
          />

          <section>
            <h3 className="mb-3 text-sm font-semibold">
              Subtarefas{" "}
              {subtasks.length > 0 && (
                <span className="font-normal text-muted-foreground">
                  {doneCount}/{subtasks.length}
                </span>
              )}
            </h3>
            {subtasks.length > 0 && (
              <ul className="mb-3 divide-y divide-border rounded-md border border-border">
                {subtasks.map((s) => (
                  <li key={s.id} className="flex items-center gap-2 px-3 py-2">
                    <form action={toggleSubtask.bind(null, slug, t.id, s.id)}>
                      <button type="submit" aria-label={s.done ? "Desmarcar" : "Marcar como feita"} className="flex text-muted-foreground hover:text-foreground">
                        {s.done ? <CheckCircle2 className="h-4 w-4 text-ok" /> : <Circle className="h-4 w-4" />}
                      </button>
                    </form>
                    <span className={cn("flex-1 text-sm", s.done && "text-muted-foreground line-through")}>{s.title}</span>
                    <form action={deleteSubtask.bind(null, slug, t.id, s.id)}>
                      <button type="submit" aria-label="Remover subtarefa" className="text-muted-foreground hover:text-bad">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <InlineAddForm action={addSubtask.bind(null, slug, t.id)} name="title" placeholder="Nova subtarefa" />
          </section>

          <section>
            <h3 className="mb-3 text-sm font-semibold">Anexos e links do Google Drive</h3>
            {(t.links ?? []).length > 0 && (
              <ul className="mb-3 space-y-1.5">
                {t.links.map((l, i) => (
                  <li key={`${l.url}-${i}`} className="flex items-center gap-2 text-sm">
                    <a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 flex-1 items-center gap-1.5 text-brand hover:underline">
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{l.label}</span>
                    </a>
                    <form action={removeLink.bind(null, slug, t.id, i)}>
                      <button type="submit" aria-label="Remover link" className="text-muted-foreground hover:text-bad">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <LinkForm action={addLink.bind(null, slug, t.id)} />
          </section>

          <section className="rounded-lg border border-border bg-brand-soft p-4">
            <h3 className="mb-1 text-sm font-semibold">Delegar ao Agente Hermes</h3>
            <p className="mb-3 text-xs text-muted-foreground">
              Envia a tarefa completa (descrição, subtarefas, links e cliente) para o n8n, que aciona o agente escolhido. O agente pode devolver o resultado
              pelo webhook de retorno.
            </p>
            <DelegateForm action={delegateTask.bind(null, slug, t.id)} current={t.assignee} />
            {log.length > 0 && (
              <ul className="mt-3 space-y-1 text-[11px] text-muted-foreground">
                {log.map((l) => (
                  <li key={l.id}>
                    {dt(l.createdAt)} · {l.direction === "saida" ? "enviado" : "recebido"} · {l.action}
                    {l.agent ? ` · ${l.agent}` : ""} ·{" "}
                    <span className={l.status === "ok" ? "text-ok" : l.status === "erro" ? "text-bad" : ""}>{l.status}</span>
                    {l.error ? ` (${l.error})` : ""}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3 className="mb-3 text-sm font-semibold">Comentários</h3>
            {(t.comments ?? []).length > 0 && (
              <ul className="mb-3 space-y-3">
                {[...t.comments].reverse().map((c, i) => (
                  <li key={`${c.at}-${i}`} className="rounded-md bg-muted px-3 py-2">
                    <p className="text-[11px] text-muted-foreground">
                      <span className="font-medium text-foreground">{ASSIGNEE_LABEL[c.author] ?? (c.author === "plataforma" ? "Plataforma" : c.author)}</span> ·{" "}
                      {dt(c.at)}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm">{c.text}</p>
                  </li>
                ))}
              </ul>
            )}
            <CommentForm action={addComment.bind(null, slug, t.id)} />
          </section>
        </div>
      </aside>
    </div>
  );
}
