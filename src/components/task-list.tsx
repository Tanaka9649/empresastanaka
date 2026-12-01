import Link from "next/link";
import { AlertTriangle, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { AGENTS } from "@/lib/brands";
import type { UrgentTask } from "@/lib/data/tasks";
import { formatDate } from "@/lib/format";

const PRIORITY: Record<string, { label: string; tone: "neutral" | "warn" | "bad" | "brand" }> = {
  urgente: { label: "Urgente", tone: "bad" },
  alta: { label: "Alta", tone: "warn" },
  media: { label: "Média", tone: "neutral" },
  baixa: { label: "Baixa", tone: "neutral" },
};

export function UrgentTaskList({ tasks, showCompany, emptyText }: { tasks: UrgentTask[]; showCompany?: boolean; emptyText?: string }) {
  if (!tasks.length) {
    return <p className="py-6 text-center text-xs text-muted-foreground">{emptyText ?? "Nenhuma demanda atrasada ou urgente."}</p>;
  }
  return (
    <ul className="divide-y divide-border">
      {tasks.map((t) => {
        const p = PRIORITY[t.priority] ?? PRIORITY.media;
        const agent = AGENTS.find((a) => a.id === t.assignee)?.label ?? t.assignee;
        return (
          <li key={t.id}>
            <Link href={`/${t.companySlug}/projetos?tarefa=${t.id}`} className="-mx-2 flex items-start gap-3 rounded-md px-2 py-2.5 transition hover:bg-muted">
            {t.late ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-bad" /> : <Clock className="mt-0.5 h-4 w-4 shrink-0 text-warn" />}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{t.title}</p>
              <p className="truncate text-xs text-muted-foreground">
                {[showCompany ? t.companyName : null, t.clientName, agent].filter(Boolean).join(" · ")}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <Badge tone={p.tone}>{p.label}</Badge>
              <span className={t.late ? "text-[11px] font-medium text-bad" : "text-[11px] text-muted-foreground"}>
                {t.dueDate ? (t.late ? `Venceu ${formatDate(t.dueDate)}` : `Vence ${formatDate(t.dueDate)}`) : "Sem prazo"}
              </span>
            </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
