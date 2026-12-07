"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type KanbanColumn = { id: string; title: string; color?: string | null; footer?: React.ReactNode; accent?: "ok" | "bad" };

type Props<T extends { id: string }> = {
  columns: KanbanColumn[];
  items: T[];
  columnOf: (item: T) => string;
  renderCard: (item: T) => React.ReactNode;
  cardHref?: (item: T) => string;
  onCardOpen?: (item: T) => void;
  /** Chamado ao soltar: coluna de destino, ids na nova ordem e o id que foi movido. Retorne false para desfazer. */
  onMove: (columnId: string, orderedIds: string[], movedId: string, fromColumn: string) => Promise<boolean | void>;
  headerExtra?: (columnId: string, items: T[]) => React.ReactNode;
  emptyText?: string;
  /** Sem arrastar: os cards só abrem */
  readOnly?: boolean;
};

/** Kanban com arrastar e soltar (HTML5), atualização otimista e persistência via server action */
export function KanbanBoard<T extends { id: string }>({
  columns,
  items,
  columnOf,
  renderCard,
  onCardOpen,
  onMove,
  headerExtra,
  emptyText = "Arraste cards para cá",
  readOnly = false,
}: Props<T>) {
  const group = (list: T[]) => {
    const g: Record<string, T[]> = Object.fromEntries(columns.map((c) => [c.id, []]));
    for (const it of list) (g[columnOf(it)] ??= []).push(it);
    return g;
  };
  const [cols, setCols] = useState(() => group(items));
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<{ col: string; index: number } | null>(null);
  const lastProps = useRef(items);

  useEffect(() => {
    if (lastProps.current !== items) {
      lastProps.current = items;
      setCols(group(items));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  function findCol(id: string) {
    return Object.keys(cols).find((k) => cols[k].some((i) => i.id === id));
  }

  function drop(colId: string, index: number) {
    if (!dragId) return;
    const from = findCol(dragId);
    if (!from) return;
    const snapshot = cols;
    const moving = cols[from].find((i) => i.id === dragId)!;
    const next: Record<string, T[]> = { ...cols, [from]: cols[from].filter((i) => i.id !== dragId) };
    const target = [...(next[colId] ?? [])];
    let at = index;
    if (from === colId) {
      const oldIndex = cols[from].findIndex((i) => i.id === dragId);
      if (oldIndex < index) at = index - 1;
    }
    target.splice(Math.max(0, Math.min(at, target.length)), 0, moving);
    next[colId] = target;
    setCols(next);
    setDragId(null);
    setOver(null);
    const ids = target.map((i) => i.id);
    // Fora de startTransition: o onMove pode abrir um modal (ex.: motivo da perda) e esperar a resposta
    void (async () => {
      try {
        const res = await onMove(colId, ids, moving.id, from);
        if (res === false) setCols(snapshot);
      } catch {
        setCols(snapshot);
        alert("Não foi possível mover o card. Tente de novo.");
      }
    })();
  }

  const scroller = useRef<HTMLDivElement>(null);
  /** Rola o quadro na horizontal ao arrastar perto das bordas */
  function edgeScroll(e: React.DragEvent) {
    const el = scroller.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const zone = 80;
    if (e.clientX > r.right - zone) el.scrollLeft += 18;
    else if (e.clientX < r.left + zone) el.scrollLeft -= 18;
  }

  return (
    <div ref={scroller} onDragOver={edgeScroll} className="-mx-4 overflow-x-auto px-4 pb-4 md:-mx-8 md:px-8">
      <div className="flex min-w-max gap-3">
        {columns.map((col) => {
          const list = cols[col.id] ?? [];
          return (
            <section
              key={col.id}
              aria-label={col.title}
              className={cn(
                "flex w-[264px] shrink-0 flex-col rounded-lg border border-border bg-muted/50",
                over?.col === col.id && "border-brand bg-brand-soft",
              )}
              onDragOver={(e) => {
                e.preventDefault();
                if (over?.col !== col.id || over.index !== list.length) {
                  if (!(e.target as HTMLElement).closest("[data-card]")) setOver({ col: col.id, index: list.length });
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                drop(col.id, over?.col === col.id ? over.index : list.length);
              }}
            >
              <header className="flex items-center justify-between gap-2 px-3 pb-2 pt-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={cn("h-2 w-2 shrink-0 rounded-full", !col.color && (col.accent === "ok" ? "bg-ok" : col.accent === "bad" ? "bg-bad" : "bg-brand"))}
                    style={col.color ? { background: col.color } : undefined}
                  />
                  <h3 className="truncate text-xs font-semibold uppercase tracking-wide">{col.title}</h3>
                  <span className="num text-xs text-muted-foreground">{list.length}</span>
                </div>
                {headerExtra?.(col.id, list)}
              </header>
              <div className="flex min-h-[120px] flex-1 flex-col gap-2 px-2 pb-2">
                {list.map((item, idx) => (
                  <div key={item.id}>
                    {over?.col === col.id && over.index === idx && dragId !== item.id && <div className="mb-2 h-1 rounded bg-brand" />}
                    <article
                      data-card
                      draggable={!readOnly}
                      tabIndex={0}
                      role="button"
                      onDragStart={(e) => {
                        setDragId(item.id);
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", item.id);
                      }}
                      onDragEnd={() => {
                        setDragId(null);
                        setOver(null);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const r = e.currentTarget.getBoundingClientRect();
                        const index = e.clientY < r.top + r.height / 2 ? idx : idx + 1;
                        if (over?.col !== col.id || over.index !== index) setOver({ col: col.id, index });
                      }}
                      onClick={() => onCardOpen?.(item)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") onCardOpen?.(item);
                      }}
                      className={cn(
                        "rounded-md border border-border bg-card p-3 shadow-sm transition hover:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        readOnly ? "cursor-pointer" : "cursor-grab active:cursor-grabbing",
                        dragId === item.id && "opacity-40",
                      )}
                    >
                      {renderCard(item)}
                    </article>
                  </div>
                ))}
                {over?.col === col.id && over.index === list.length && <div className="h-1 rounded bg-brand" />}
                {list.length === 0 && <p className="px-1 py-6 text-center text-[11px] text-muted-foreground">{emptyText}</p>}
              </div>
              {col.footer && <footer className="border-t border-border px-3 py-2 text-xs text-muted-foreground">{col.footer}</footer>}
            </section>
          );
        })}
      </div>
    </div>
  );
}
