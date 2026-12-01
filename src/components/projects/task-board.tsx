"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { moveTasks } from "@/app/actions/tasks";
import { KanbanBoard } from "@/components/kanban";
import type { BoardTask } from "@/lib/data/projects";
import { TASK_STATUS } from "@/lib/labels";
import { TaskCardBody } from "./task-meta";

export function TaskBoard({ slug, tasks, today }: { slug: string; tasks: BoardTask[]; today: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <KanbanBoard
      columns={TASK_STATUS.map((s) => ({ id: s.id, title: s.label, accent: s.id === "concluido" ? "ok" : undefined }))}
      items={tasks}
      columnOf={(t) => t.status}
      renderCard={(t) => <TaskCardBody t={t} today={today} />}
      onCardOpen={(t) => {
        const p = new URLSearchParams(params.toString());
        p.set("tarefa", t.id);
        router.push(`${pathname}?${p.toString()}`, { scroll: false });
      }}
      onMove={async (status, ids) => {
        await moveTasks(slug, status, ids);
      }}
      emptyText="Nenhuma tarefa aqui"
    />
  );
}
