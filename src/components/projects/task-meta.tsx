import { CalendarClock, CheckSquare, Link2, MessageSquare, Bot } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ASSIGNEE_LABEL, PRIORITY_LABEL, PRIORITY_TONE } from "@/lib/labels";
import { formatDate } from "@/lib/format";
import type { BoardTask } from "@/lib/data/projects";
import { cn } from "@/lib/utils";

export function initials(assignee: string) {
  if (assignee === "tanaka") return "TK";
  return assignee.slice(0, 2).toUpperCase();
}

export function AssigneeAvatar({ assignee, className }: { assignee: string; className?: string }) {
  const isAgent = assignee !== "tanaka";
  return (
    <span
      title={ASSIGNEE_LABEL[assignee] ?? assignee}
      className={cn(
        "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold",
        isAgent ? "bg-brand-soft text-brand" : "bg-foreground text-background",
        className,
      )}
    >
      {isAgent ? <Bot className="h-3.5 w-3.5" /> : initials(assignee)}
    </span>
  );
}

export function DueLabel({ date, today, done }: { date: string | null; today: string; done?: boolean }) {
  if (!date) return null;
  const late = !done && date < today;
  const isToday = !done && date === today;
  return (
    <span className={cn("inline-flex items-center gap-1 text-[11px]", late ? "font-medium text-bad" : isToday ? "font-medium text-warn" : "text-muted-foreground")}>
      <CalendarClock className="h-3 w-3" />
      {isToday ? "Hoje" : formatDate(date).slice(0, 5)}
    </span>
  );
}

export function TaskCardBody({ t, today }: { t: BoardTask; today: string }) {
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className={cn("text-[13px] font-medium leading-snug", t.status === "concluido" && "text-muted-foreground line-through")}>{t.title}</p>
        <AssigneeAvatar assignee={t.assignee} />
      </div>
      {(t.clientName || t.projectName) && (
        <p className="mt-1 truncate text-[11px] text-muted-foreground">{[t.clientName, t.projectName].filter(Boolean).join(" · ")}</p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1">
        {t.priority !== "media" && <Badge tone={PRIORITY_TONE[t.priority]}>{PRIORITY_LABEL[t.priority]}</Badge>}
        <DueLabel date={t.dueDate} today={today} done={t.status === "concluido"} />
        {t.subtasksTotal > 0 && (
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <CheckSquare className="h-3 w-3" /> {t.subtasksDone}/{t.subtasksTotal}
          </span>
        )}
        {t.commentsCount > 0 && (
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <MessageSquare className="h-3 w-3" /> {t.commentsCount}
          </span>
        )}
        {t.linksCount > 0 && (
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <Link2 className="h-3 w-3" /> {t.linksCount}
          </span>
        )}
      </div>
    </>
  );
}
