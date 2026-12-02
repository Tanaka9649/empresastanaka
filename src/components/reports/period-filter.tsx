"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { CalendarRange } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { cn } from "@/lib/utils";

const PRESETS = [
  { id: "7d", label: "7 dias" },
  { id: "30d", label: "30 dias" },
  { id: "90d", label: "90 dias" },
  { id: "mes", label: "Este mês" },
  { id: "mes_anterior", label: "Mês anterior" },
];

export function PeriodFilter({ preset, from, to, label }: { preset: string; from: string; to: string; label: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const [custom, setCustom] = useState(preset === "custom");
  const [de, setDe] = useState(from);
  const [ate, setAte] = useState(to);

  function go(patch: Record<string, string | null>) {
    const p = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) (v ? p.set(k, v) : p.delete(k));
    start(() => router.replace(`${pathname}?${p.toString()}`, { scroll: false }));
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-2", pending && "opacity-60")}>
      <div className="inline-flex flex-wrap rounded-md border border-border bg-card p-0.5">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              setCustom(false);
              go({ periodo: p.id, de: null, ate: null });
            }}
            className={cn(
              "rounded px-2.5 py-1.5 text-xs font-medium transition",
              preset === p.id && !custom ? "bg-brand text-brand-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {p.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setCustom(true)}
          className={cn(
            "inline-flex items-center gap-1 rounded px-2.5 py-1.5 text-xs font-medium transition",
            custom || preset === "custom" ? "bg-brand text-brand-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <CalendarRange className="h-3.5 w-3.5" /> Personalizado
        </button>
      </div>
      {custom && (
        <div className="flex items-center gap-2">
          <Input type="date" value={de} onChange={(e) => setDe(e.target.value)} className="h-8 w-auto" aria-label="De" />
          <span className="text-xs text-muted-foreground">até</span>
          <Input type="date" value={ate} onChange={(e) => setAte(e.target.value)} className="h-8 w-auto" aria-label="Até" />
          <Button size="sm" variant="outline" onClick={() => de && ate && go({ periodo: "custom", de, ate })}>
            Aplicar
          </Button>
        </div>
      )}
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  );
}
