import Link from "next/link";
import { BarChart3, Bot, Calculator, ClipboardList, KanbanSquare, LayoutDashboard, MonitorPlay, ShoppingBag } from "lucide-react";
import type { BrandSlug } from "@/lib/brands";
import { cn } from "@/lib/utils";

export type ClientTab = { id: string; label: string; icon: React.ComponentType<{ className?: string }>; period?: boolean };

export function clientTabs(slug: BrandSlug, hasLeadCrm = false): ClientTab[] {
  const geral: ClientTab = { id: "geral", label: "Visão geral", icon: LayoutDashboard };
  const apresentacao: ClientTab = { id: "apresentacao", label: "Apresentação de resultados", icon: MonitorPlay };
  const leads: ClientTab = { id: "leads", label: "Leads (CRM)", icon: KanbanSquare };
  if (slug === "rasant")
    return [geral, { id: "vendas", label: "Vendas (Bling)", icon: ShoppingBag, period: true }, { id: "calculadora", label: "Calculadora de margem", icon: Calculator }, apresentacao];
  if (slug === "realce")
    return [geral, leads, { id: "atendimento", label: "Atendimento (IA)", icon: Bot }, { id: "trafego", label: "Tráfego (Meta Ads)", icon: BarChart3, period: true }, { id: "formularios", label: "Formulários e cidades", icon: ClipboardList, period: true }, apresentacao];
  if (slug === "fecha-mais-solar")
    return [geral, ...(hasLeadCrm ? [leads] : []), { id: "trafego", label: "Tráfego (Meta Ads)", icon: BarChart3, period: true }, { id: "formularios", label: "Formulários e cidades", icon: ClipboardList, period: true }, apresentacao];
  return [geral, apresentacao];
}

export function ClientTabsNav({ tabs, active, base, keep }: { tabs: ClientTab[]; active: string; base: string; keep: Record<string, string | undefined> }) {
  if (tabs.length < 2) return null;
  const href = (id: string) => {
    const p = new URLSearchParams();
    if (id !== "geral") p.set("aba", id);
    const t = tabs.find((x) => x.id === id);
    if (t?.period) for (const [k, v] of Object.entries(keep)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `${base}?${s}` : base;
  };
  return (
    <nav className="-mt-2 mb-6 flex gap-1 overflow-x-auto border-b border-border" aria-label="Seções do cliente">
      {tabs.map((t) => {
        const Icon = t.icon;
        const on = t.id === active;
        return (
          <Link
            key={t.id}
            href={href(t.id)}
            scroll={false}
            className={cn(
              "-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm transition",
              on ? "border-brand font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className={cn("h-4 w-4", on && "text-brand")} /> {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
