"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Input, Select } from "@/components/ui/form";
import { LEAD_SOURCES } from "@/lib/labels";

export function CrmFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");

  function set(k: string, v: string) {
    const p = new URLSearchParams(params.toString());
    if (v) p.set(k, v);
    else p.delete(k);
    p.delete("lead");
    router.replace(`${pathname}?${p.toString()}`, { scroll: false });
  }
  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get("q") ?? "") !== q) set("q", q);
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar nome, empresa, telefone…" className="w-64 pl-8" aria-label="Buscar lead" />
      </div>
      <Select className="w-auto" value={params.get("origem") ?? ""} onChange={(e) => set("origem", e.target.value)} aria-label="Origem">
        <option value="">Todas as origens</option>
        {LEAD_SOURCES.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </Select>
      <p className="text-xs text-muted-foreground">Arraste os cards entre as etapas · clique para abrir</p>
    </div>
  );
}
