"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  MousePointerClick,
  Wand2,
  CalendarClock,
  KanbanSquare,
  Clapperboard,
  Banknote,
  Building2,
  Calculator,
  GraduationCap,
  EyeOff,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Presentation,
  Settings,
  Users,
  Workflow,
  X,
} from "lucide-react";
import { logout } from "@/app/actions/auth";
import { TmcMark } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { BRAND_LIST, type Brand } from "@/lib/brands";
import { cn } from "@/lib/utils";

type SubItem = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; soon?: string };

function companyNav(b: Brand): SubItem[] {
  const base = `/${b.slug}`;
  const items: SubItem[] = [
    { href: base, label: "Dashboard", icon: LayoutDashboard },
    { href: `${base}/clientes`, label: "Clientes", icon: Users },
    { href: `${base}/financeiro`, label: "Financeiro", icon: Banknote },
  ];
  if (b.slug === "rasant") items.push({ href: `${base}/calculadora`, label: "Calculadora", icon: Calculator });
  if (b.slug === "tangent") items.push({ href: `${base}/comunidade`, label: "Comunidade", icon: GraduationCap });
  if (b.hasCrm) items.push({ href: `${base}/crm`, label: "CRM", icon: Workflow });
  items.push({ href: `${base}/projetos`, label: "Projetos", icon: FolderKanban });
  items.push({ href: `${base}/apresentacao`, label: "Apresentação comercial", icon: Presentation });
  return items;
}

const DOT: Record<string, string> = {
  rasant: "bg-[#001B40] dark:bg-[#7AA7F0]",
  "fecha-mais-solar": "bg-[#4C0B1F] dark:bg-[#E5839B]",
  tangent: "bg-[#AD4926] dark:bg-[#E08A68]",
  realce: "bg-[#4C0D36] dark:bg-[#D98CC2]",
};

export function AppSidebar({ hidden = [] }: { hidden?: string[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const activeSlug = BRAND_LIST.find((b) => pathname === `/${b.slug}` || pathname.startsWith(`/${b.slug}/`))?.slug;

  const link = (active: boolean) =>
    cn(
      "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm transition",
      active ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
    );

  const nav = (
    <nav className="flex h-full flex-col gap-6 overflow-y-auto p-4">
      <Link href="/" onClick={() => setOpen(false)} className="px-1">
        <TmcMark />
      </Link>

      <div className="space-y-1">
        <Link href="/" onClick={() => setOpen(false)} className={link(pathname === "/")}>
          <LayoutDashboard className="h-4 w-4" /> Hub Central
        </Link>
        <Link href="/escritorio" onClick={() => setOpen(false)} className={link(pathname.startsWith("/escritorio"))}>
          <Building2 className="h-4 w-4" /> Escritório dos agentes
        </Link>
        <Link href="/postagens" onClick={() => setOpen(false)} className={link(pathname.startsWith("/postagens"))}>
          <CalendarClock className="h-4 w-4" /> Postagens
        </Link>
        <Link href="/conteudos" onClick={() => setOpen(false)} className={link(pathname.startsWith("/conteudos"))}>
          <KanbanSquare className="h-4 w-4" /> Conteúdos
        </Link>
        <Link href="/videos" onClick={() => setOpen(false)} className={link(pathname.startsWith("/videos"))}>
          <Clapperboard className="h-4 w-4" /> Vídeos
        </Link>
        <Link href="/estudio" onClick={() => setOpen(false)} className={link(pathname.startsWith("/estudio"))}>
          <Wand2 className="h-4 w-4" /> Estúdio de vídeo
        </Link>
        <Link href="/landing-tangent" onClick={() => setOpen(false)} className={link(pathname === "/landing-tangent")}>
          <MousePointerClick className="h-4 w-4" /> Landing Tangent
        </Link>
      </div>

      <div className="space-y-1">
        <p className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Empresas</p>
        {hidden.length > 0 && (
          <Link href="/configuracoes" className="block px-2.5 pb-1 text-[11px] text-muted-foreground hover:text-foreground">
            {hidden.length === 1 ? "1 empresa oculta" : `${hidden.length} empresas ocultas`} · mostrar
          </Link>
        )}
        {BRAND_LIST.filter((b) => !hidden.includes(b.slug) || activeSlug === b.slug).map((b) => {
          const isActive = activeSlug === b.slug;
          return (
            <div key={b.slug}>
              <Link href={`/${b.slug}`} onClick={() => setOpen(false)} className={link(isActive && pathname === `/${b.slug}`)}>
                <span className={cn("h-2.5 w-2.5 rounded-full", DOT[b.slug])} />
                <span className="flex-1">{b.name}</span>
                {hidden.includes(b.slug) && <EyeOff className="h-3.5 w-3.5 text-muted-foreground" aria-label="Oculta" />}
              </Link>
              {isActive && (
                <div className="ml-4 mt-1 space-y-0.5 border-l border-border pl-2">
                  {companyNav(b).map((it) => {
                    const Icon = it.icon;
                    const active = it.href === `/${b.slug}` ? pathname === it.href : pathname.startsWith(it.href);
                    return (
                      <Link key={it.href} href={it.href} onClick={() => setOpen(false)} className={cn(link(active), "py-1 text-[13px]")}>
                        <Icon className="h-3.5 w-3.5" />
                        <span className="flex-1">{it.label}</span>
                        {it.soon && <span className="text-[10px] text-muted-foreground">{it.soon}</span>}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-auto space-y-1 border-t border-border pt-4">
        <Link href="/configuracoes" onClick={() => setOpen(false)} className={link(pathname.startsWith("/configuracoes"))}>
          <Settings className="h-4 w-4" /> Configurações
        </Link>
        <div className="flex items-center gap-2 pt-2">
          <ThemeToggle />
          <form action={logout} className="flex-1">
            <button
              type="submit"
              className="flex h-9 w-full items-center justify-center gap-2 rounded-md border border-border bg-card text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              <LogOut className="h-4 w-4" /> Sair
            </button>
          </form>
        </div>
      </div>
    </nav>
  );

  return (
    <>
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-card/95 px-4 backdrop-blur lg:hidden">
        <TmcMark />
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Abrir menu"
          className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border"
        >
          <Menu className="h-4 w-4" />
        </button>
      </div>

      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 border-r border-border bg-card lg:block">{nav}</aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button aria-label="Fechar menu" className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 border-r border-border bg-card">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar menu"
              className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-muted"
            >
              <X className="h-4 w-4" />
            </button>
            {nav}
          </aside>
        </div>
      )}
    </>
  );
}
