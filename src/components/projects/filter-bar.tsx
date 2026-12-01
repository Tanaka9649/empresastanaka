"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { CalendarDays, KanbanSquare, List, Search, X } from "lucide-react";
import { Input, Select } from "@/components/ui/form";
import { ASSIGNEES, PRIORITIES, TASK_STATUS } from "@/lib/labels";
import { cn } from "@/lib/utils";

type Opt = { id: string; name: string };

export function FilterBar({ projects, clients, view }: { projects: Opt[]; clients: Opt[]; view: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(params.get("q") ?? "");

  function set(key: string, value: string) {
    const p = new URLSearchParams(params.toString());
    if (value) p.set(key, value);
    else p.delete(key);
    p.delete("tarefa");
    start(() => router.replace(`${pathname}?${p.toString()}`, { scroll: false }));
  }

  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get("q") ?? "") !== q) set("q", q);
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const viewHref = (v: string) => {
    const p = new URLSearchParams(params.toString());
    p.set("view", v);
    p.delete("tarefa");
    return `${pathname}?${p.toString()}`;
  };
  const active = ["projeto", "cliente", "prioridade", "status", "responsavel", "q"].some((k) => params.get(k));

  return (
    <div className={cn("flex flex-wrap items-center gap-2", pending && "opacity-70")}>
      <div className="inline-flex rounded-md border border-border bg-card p-0.5">
        {[
          { v: "kanban", label: "Kanban", icon: KanbanSquare },
          { v: "lista", label: "Lista", icon: List },
          { v: "calendario", label: "Calendário", icon: CalendarDays },
        ].map(({ v, label, icon: Icon }) => (
          <Link
            key={v}
            href={viewHref(v)}
            scroll={false}
            className={cn(
              "inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition",
              view === v ? "bg-brand text-brand-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </Link>
        ))}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar tarefa" className="w-44 pl-8" aria-label="Buscar tarefa" />
      </div>

      <Select aria-label="Projeto" className="w-auto" value={params.get("projeto") ?? ""} onChange={(e) => set("projeto", e.target.value)}>
        <option value="">Todos os projetos</option>
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </Select>
      <Select aria-label="Cliente" className="w-auto" value={params.get("cliente") ?? ""} onChange={(e) => set("cliente", e.target.value)}>
        <option value="">Todos os clientes</option>
        {clients.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </Select>
      <Select aria-label="Prioridade" className="w-auto" value={params.get("prioridade") ?? ""} onChange={(e) => set("prioridade", e.target.value)}>
        <option value="">Toda prioridade</option>
        {PRIORITIES.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </Select>
      {view !== "kanban" && (
        <Select aria-label="Status" className="w-auto" value={params.get("status") ?? ""} onChange={(e) => set("status", e.target.value)}>
          <option value="">Todo status</option>
          {TASK_STATUS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </Select>
      )}
      <Select aria-label="Responsável" className="w-auto" value={params.get("responsavel") ?? ""} onChange={(e) => set("responsavel", e.target.value)}>
        <option value="">Todos os responsáveis</option>
        {ASSIGNEES.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </Select>
      {active && (
        <Link
          href={`${pathname}?view=${view}`}
          scroll={false}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" /> Limpar
        </Link>
      )}
    </div>
  );
}
