import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import type { BoardTask } from "@/lib/data/projects";
import { addMonths, monthBounds, monthLongLabel } from "@/lib/format";
import { PRIORITY_LABEL, PRIORITY_TONE, TASK_STATUS } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { AssigneeAvatar, DueLabel } from "./task-meta";

export function TaskListView({ tasks, today, hrefFor }: { tasks: BoardTask[]; today: string; hrefFor: (id: string) => string }) {
  if (!tasks.length) return <p className="rounded-lg border border-dashed border-border py-12 text-center text-xs text-muted-foreground">Nenhuma tarefa com esses filtros.</p>;
  return (
    <div className="space-y-6">
      {TASK_STATUS.map((s) => {
        const list = tasks
          .filter((t) => t.status === s.id)
          .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
        if (!list.length) return null;
        return (
          <section key={s.id} className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
            <h3 className="flex items-center gap-2 border-b border-border bg-muted/50 px-4 py-2 text-xs font-semibold uppercase tracking-wide">
              {s.label} <span className="font-normal text-muted-foreground">{list.length}</span>
            </h3>
            <ul className="divide-y divide-border">
              {list.map((t) => (
                <li key={t.id}>
                  <Link href={hrefFor(t.id)} scroll={false} className="grid grid-cols-[1fr_auto] items-center gap-3 px-4 py-2.5 transition hover:bg-muted md:grid-cols-[1fr_180px_90px_80px_28px]">
                    <div className="min-w-0">
                      <p className={cn("truncate text-sm font-medium", t.status === "concluido" && "text-muted-foreground line-through")}>{t.title}</p>
                      <p className="truncate text-xs text-muted-foreground md:hidden">{[t.clientName, t.projectName].filter(Boolean).join(" · ")}</p>
                    </div>
                    <p className="hidden truncate text-xs text-muted-foreground md:block">{[t.clientName, t.projectName].filter(Boolean).join(" · ") || "—"}</p>
                    <span className="hidden md:block">
                      <Badge tone={PRIORITY_TONE[t.priority]}>{PRIORITY_LABEL[t.priority]}</Badge>
                    </span>
                    <span className="hidden md:block">
                      <DueLabel date={t.dueDate} today={today} done={t.status === "concluido"} />
                    </span>
                    <AssigneeAvatar assignee={t.assignee} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

const WEEK = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

export function TaskCalendarView({
  tasks,
  today,
  month,
  hrefFor,
  monthHref,
}: {
  tasks: BoardTask[];
  today: string;
  month: string;
  hrefFor: (id: string) => string;
  monthHref: (m: string) => string;
}) {
  const { start, end } = monthBounds(month);
  const first = new Date(`${start}T12:00:00Z`);
  const offset = (first.getUTCDay() + 6) % 7; // segunda = 0
  const days = Number(end.slice(8, 10));
  const cells: (string | null)[] = [...Array(offset).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  while (cells.length % 7) cells.push(null);
  const byDay = new Map<string, BoardTask[]>();
  for (const t of tasks) if (t.dueDate) byDay.set(t.dueDate, [...(byDay.get(t.dueDate) ?? []), t]);
  const noDate = tasks.filter((t) => !t.dueDate && t.status !== "concluido").length;

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-1">
          <Link href={monthHref(addMonths(month, -1))} scroll={false} className={buttonClass("outline", "icon")} aria-label="Mês anterior">
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <span className="min-w-[160px] text-center text-sm font-semibold">{monthLongLabel(month)}</span>
          <Link href={monthHref(addMonths(month, 1))} scroll={false} className={buttonClass("outline", "icon")} aria-label="Próximo mês">
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
        {noDate > 0 && <p className="text-xs text-muted-foreground">{noDate} tarefa(s) abertas sem prazo não aparecem no calendário</p>}
      </div>
      <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
        <div className="grid grid-cols-7 border-b border-border bg-muted/50">
          {WEEK.map((d) => (
            <div key={d} className="px-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((d, i) => {
            const list = d ? (byDay.get(d) ?? []) : [];
            return (
              <div key={i} className={cn("min-h-[110px] border-b border-r border-border p-1.5", !d && "bg-muted/30", i % 7 === 6 && "border-r-0")}>
                {d && (
                  <>
                    <p className={cn("mb-1 text-right text-[11px] text-muted-foreground", d === today && "font-bold text-brand")}>{Number(d.slice(8, 10))}</p>
                    <ul className="space-y-1">
                      {list.slice(0, 4).map((t) => (
                        <li key={t.id}>
                          <Link
                            href={hrefFor(t.id)}
                            scroll={false}
                            title={t.title}
                            className={cn(
                              "block truncate rounded px-1.5 py-0.5 text-[11px] font-medium",
                              t.status === "concluido"
                                ? "bg-muted text-muted-foreground line-through"
                                : d < today
                                  ? "bg-bad/10 text-bad"
                                  : t.priority === "urgente"
                                    ? "bg-warn/15 text-warn"
                                    : "bg-brand-soft text-brand",
                            )}
                          >
                            {t.title}
                          </Link>
                        </li>
                      ))}
                      {list.length > 4 && <li className="px-1 text-[10px] text-muted-foreground">+{list.length - 4} mais</li>}
                    </ul>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
