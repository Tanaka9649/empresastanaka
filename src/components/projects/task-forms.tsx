"use client";

import { useActionState, useEffect, useRef } from "react";
import { Bot, Plus, Send } from "lucide-react";
import type { ActionState } from "@/app/actions/clients";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { ASSIGNEES, HERMES_AGENTS, PRIORITIES, TASK_STATUS } from "@/lib/labels";

type Opt = { id: string; name: string };
type Act = (p: ActionState, fd: FormData) => Promise<ActionState>;

function Msg({ s }: { s: ActionState }) {
  if (s.error) return <p className="text-xs text-bad">{s.error}</p>;
  if (s.ok && s.ok.trim()) return <p className="text-xs text-ok">{s.ok}</p>;
  return null;
}

/** Limpa o formulário depois de salvar com sucesso */
function useResetOnOk(state: ActionState) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  return ref;
}

export type TaskValues = {
  title?: string;
  description?: string | null;
  status?: string;
  priority?: string;
  assignee?: string;
  dueDate?: string | null;
  clientId?: string | null;
  projectId?: string | null;
};

export function TaskFields({ v, projects, clients, compact }: { v?: TaskValues; projects: Opt[]; clients: Opt[]; compact?: boolean }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Field label="Título *" className="md:col-span-2">
        <Input name="title" defaultValue={v?.title ?? ""} required placeholder="O que precisa ser feito?" />
      </Field>
      {!compact && (
        <Field label="Descrição" className="md:col-span-2">
          <Textarea name="description" defaultValue={v?.description ?? ""} rows={4} placeholder="Detalhes, contexto, critérios de pronto…" />
        </Field>
      )}
      <Field label="Status">
        <Select name="status" defaultValue={v?.status ?? "backlog"}>
          {TASK_STATUS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Prioridade">
        <Select name="priority" defaultValue={v?.priority ?? "media"}>
          {PRIORITIES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Responsável">
        <Select name="assignee" defaultValue={v?.assignee ?? "tanaka"}>
          {ASSIGNEES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Prazo">
        <Input name="dueDate" type="date" defaultValue={v?.dueDate ?? ""} />
      </Field>
      <Field label="Cliente">
        <Select name="clientId" defaultValue={v?.clientId ?? ""}>
          <option value="">— Sem cliente —</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Projeto">
        <Select name="projectId" defaultValue={v?.projectId ?? ""}>
          <option value="">— Sem projeto —</option>
          {projects.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  );
}

export function NewTaskForm({ action, projects, clients, defaults }: { action: Act; projects: Opt[]; clients: Opt[]; defaults?: TaskValues }) {
  const [state, formAction, pending] = useActionState(action, {});
  const ref = useResetOnOk(state);
  return (
    <form ref={ref} action={formAction} className="space-y-3">
      <TaskFields v={defaults} projects={projects} clients={clients} />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          <Plus className="h-4 w-4" /> {pending ? "Criando…" : "Criar tarefa"}
        </Button>
        <Msg s={state} />
      </div>
    </form>
  );
}

export function EditTaskForm({ action, v, projects, clients }: { action: Act; v: TaskValues; projects: Opt[]; clients: Opt[] }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-3">
      <TaskFields v={v} projects={projects} clients={clients} />
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Salvando…" : "Salvar tarefa"}
        </Button>
        <Msg s={state} />
      </div>
    </form>
  );
}

export function InlineAddForm({ action, name, placeholder, button = "Adicionar" }: { action: Act; name: string; placeholder: string; button?: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  const ref = useResetOnOk(state);
  return (
    <form ref={ref} action={formAction} className="space-y-1">
      <div className="flex gap-2">
        <Input name={name} placeholder={placeholder} required className="flex-1" />
        <Button type="submit" size="sm" variant="outline" disabled={pending} className="h-9">
          {button}
        </Button>
      </div>
      <Msg s={state} />
    </form>
  );
}

export function CommentForm({ action, button = "Comentar", placeholder = "Escreva um comentário…" }: { action: Act; button?: string; placeholder?: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  const ref = useResetOnOk(state);
  return (
    <form ref={ref} action={formAction} className="space-y-2">
      <Textarea name="text" rows={2} placeholder={placeholder} required />
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" variant="outline" disabled={pending}>
          <Send className="h-3.5 w-3.5" /> {button}
        </Button>
        <Msg s={state} />
      </div>
    </form>
  );
}

export function LinkForm({ action }: { action: Act }) {
  const [state, formAction, pending] = useActionState(action, {});
  const ref = useResetOnOk(state);
  return (
    <form ref={ref} action={formAction} className="space-y-1">
      <div className="grid grid-cols-[1fr_1.5fr_auto] gap-2">
        <Input name="label" placeholder="Nome (ex.: Pasta do Drive)" required />
        <Input name="url" type="url" placeholder="https://drive.google.com/…" required />
        <Button type="submit" size="sm" variant="outline" disabled={pending} className="h-9">
          Anexar
        </Button>
      </div>
      <Msg s={state} />
    </form>
  );
}

export function DelegateForm({ action, current }: { action: Act; current: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-2">
      <div className="grid gap-2 md:grid-cols-[180px_1fr]">
        <Select name="agent" defaultValue={current !== "tanaka" ? current : "ceo"} aria-label="Agente">
          {HERMES_AGENTS.map((a) => (
            <option key={a.id} value={a.id}>
              {a.label}
            </option>
          ))}
        </Select>
        <Input name="instructions" placeholder="Instrução extra para o agente (opcional)" />
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          <Bot className="h-4 w-4" /> {pending ? "Enviando…" : "Delegar ao Agente Hermes"}
        </Button>
        <Msg s={state} />
      </div>
    </form>
  );
}

export function ProjectForm({ action, clients }: { action: Act; clients: Opt[] }) {
  const [state, formAction, pending] = useActionState(action, {});
  const ref = useResetOnOk(state);
  return (
    <form ref={ref} action={formAction} className="grid gap-3 md:grid-cols-[1.5fr_1fr_auto_auto]">
      <Input name="name" placeholder="Nome do projeto" required aria-label="Nome do projeto" />
      <Select name="clientId" defaultValue="" aria-label="Cliente do projeto">
        <option value="">— Sem cliente —</option>
        {clients.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </Select>
      <input type="color" name="color" defaultValue="#64748b" aria-label="Cor" className="h-9 w-12 cursor-pointer rounded-md border border-input bg-card p-1" />
      <Button type="submit" size="sm" className="h-9" disabled={pending}>
        <Plus className="h-4 w-4" /> Projeto
      </Button>
      <div className="md:col-span-4">
        <Msg s={state} />
      </div>
    </form>
  );
}
