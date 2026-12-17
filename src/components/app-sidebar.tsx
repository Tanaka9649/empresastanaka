"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Banknote, Calculator, ChevronDown, Clapperboard, EyeOff, FolderKanban, GraduationCap, Home,
  LayoutDashboard, LogOut, Plug, Menu, MousePointerClick, Presentation, Search, Settings, Users, Wand2, Workflow, X, MessagesSquare } from "lucide-react";
import { logout } from "@/app/actions/auth";
import { FarolLogo } from "@/components/farol-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { BRAND_LIST, type Brand } from "@/lib/brands";
import { cn } from "@/lib/utils";

type Item = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; exato?: boolean };

const MARKETING: Item[] = [
  { href: "/", label: "Hub Central", icon: LayoutDashboard, exato: true },
  { href: "/videos", label: "Vídeos", icon: Clapperboard },
  { href: "/estudio", label: "Estúdio de vídeo", icon: Wand2 },
  { href: "/landing-tangent", label: "Landing Tangent", icon: MousePointerClick },
  { href: "/conexoes", label: "Conexões", icon: Plug },
];

/** Trilho: atalhos principais (ícone 32px + rótulo 10px) */
const RAIL: Item[] = [
  { href: "/", label: "Início", icon: Home, exato: true },
  { href: "/estudio", label: "Estúdio", icon: Wand2 },
];

function companyNav(b: Brand): Item[] {
  const base = `/${b.slug}`;
  const items: Item[] = [
    { href: base, label: "Dashboard", icon: LayoutDashboard, exato: true },
    { href: `${base}/clientes`, label: "Clientes", icon: Users },
    { href: `${base}/financeiro`, label: "Financeiro", icon: Banknote },
  ];
  if (b.slug === "rasant") items.push({ href: `${base}/calculadora`, label: "Calculadora", icon: Calculator });
  if (b.slug === "tangent") items.push({ href: `${base}/comunidade`, label: "Comunidade", icon: GraduationCap });
  if (b.hasCrm) items.push({ href: `${base}/crm`, label: "CRM", icon: Workflow });
  if (b.hasAtendimento) items.push({ href: `${base}/atendimento`, label: "Atendimento", icon: MessagesSquare });
  items.push({ href: `${base}/projetos`, label: "Projetos", icon: FolderKanban });
  items.push({ href: `${base}/apresentacao`, label: "Apresentação comercial", icon: Presentation });
  return items;
}

const COR: Record<string, string> = { rasant: "#7AA7F0", "fecha-mais-solar": "#E5839B", tangent: "#E08A68", realce: "#D98CC2" };

const ativo = (pathname: string, it: Item) => (it.exato ? pathname === it.href : pathname === it.href || pathname.startsWith(it.href + "/"));


/* ---------- busca rápida (Ctrl K) ---------- */
function BuscaRapida({ hidden, itens, restrito }: { hidden: string[]; itens: Item[]; restrito: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [aberta, setAberta] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const todos = useMemo(() => {
    const out: { href: string; label: string; grupo: string }[] = itens.map((m) => ({ href: m.href, label: m.label, grupo: "Marketing" }));
    if (restrito) return out;
    for (const b of BRAND_LIST.filter((x) => !hidden.includes(x.slug))) for (const it of companyNav(b)) out.push({ href: it.href, label: `${b.name} · ${it.label}`, grupo: "Empresas" });
    out.push({ href: "/configuracoes", label: "Configurações", grupo: "Conta" });
    return out;
  }, [hidden, itens, restrito]);
  const achados = q.trim() ? todos.filter((t) => t.label.toLowerCase().includes(q.toLowerCase())).slice(0, 8) : [];

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  return (
    <div className="relative w-[260px]">
      <div className="flex h-7 items-center gap-2 rounded-full bg-white/[0.07] px-3 text-[13px] text-muted-foreground transition focus-within:bg-white/[0.1]">
        <Search className="h-3.5 w-3.5 shrink-0" />
        <input
          ref={ref}
          value={q}
          onChange={(e) => { setQ(e.target.value); setAberta(true); }}
          onFocus={() => setAberta(true)}
          onBlur={() => setTimeout(() => setAberta(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && achados[0]) { router.push(achados[0].href); setQ(""); ref.current?.blur(); }
            if (e.key === "Escape") ref.current?.blur();
          }}
          placeholder="Pesquisar"
          className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
        />
        <kbd className="shrink-0 text-[11px] text-text-3">Ctrl K</kbd>
      </div>
      {aberta && achados.length > 0 && (
        <div className="absolute left-0 right-0 top-9 z-50 rounded-lg border border-border bg-muted p-1 shadow-xl">
          {achados.map((a) => (
            <Link key={a.href} href={a.href} onClick={() => setQ("")} className="flex items-center justify-between rounded-md px-2.5 py-1.5 text-[13px] text-foreground hover:bg-white/[0.07]">
              {a.label}<span className="text-[11px] text-text-3">{a.grupo}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

const MKT_EQUIPE = ["/videos", "/estudio", "/landing-tangent", "/conexoes"];

export function AppSidebar({ hidden = [], restrito = false, area = "tudo", nome = "Guilherme Tanaka" }: { hidden?: string[]; restrito?: boolean; area?: "tudo" | "marketing" | "estudio"; nome?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  // equipe: "marketing" vê o marketing (sem Hub, empresas e configurações); "estudio" só o Estúdio
  const marketing = !restrito ? MARKETING : MARKETING.filter((m) => (area === "marketing" ? MKT_EQUIPE : ["/estudio"]).includes(m.href));
  const rail = !restrito ? RAIL : RAIL.filter((r) => r.href !== "/");
  const inicio = restrito ? "/estudio" : "/";
  const iniciais = nome.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]?.toUpperCase()).join("") || "?";
  async function sair() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.push("/login");
    router.refresh();
  }
  const [open, setOpen] = useState(false);
  const activeSlug = BRAND_LIST.find((b) => pathname === `/${b.slug}` || pathname.startsWith(`/${b.slug}/`))?.slug;

  const item = (on: boolean, filho = false) =>
    cn(
      "flex h-7 items-center gap-2 rounded-md px-2 text-[14px] transition-colors duration-150",
      filho && "ml-4",
      on ? "bg-white/[0.07] text-foreground" : "text-muted-foreground hover:bg-white/[0.1] hover:text-foreground",
    );

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-11 items-center justify-between px-3">
        <span className="flex items-center gap-2.5 text-[16px] font-semibold"><FarolLogo className="h-7 w-7" />Farol PIER7</span>
        <span className="text-[11px] text-text-3">Marketing</span>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-2 pb-3">
        <div className="space-y-0.5">
          <p className="flex h-7 items-center px-2 text-[12px] font-medium text-muted-foreground">Marketing</p>
          {marketing.map((m) => (
            <Link key={m.href} href={m.href} onClick={() => setOpen(false)} className={item(ativo(pathname, m))}>
              <m.icon className="h-4 w-4 shrink-0" /> <span className="truncate">{m.label}</span>
            </Link>
          ))}
        </div>

        {!restrito && <div className="space-y-0.5">
          <p className="flex h-7 items-center justify-between px-2 text-[12px] font-medium text-muted-foreground">
            Empresas
            {hidden.length > 0 && (
              <Link href="/configuracoes" className="text-[12px] font-normal text-text-3 hover:text-foreground">{hidden.length} oculta{hidden.length > 1 ? "s" : ""}</Link>
            )}
          </p>
          {BRAND_LIST.filter((b) => !hidden.includes(b.slug) || activeSlug === b.slug).map((b) => {
            const aberta = activeSlug === b.slug;
            return (
              <div key={b.slug} className="space-y-0.5">
                <Link href={`/${b.slug}`} onClick={() => setOpen(false)} className={item(aberta && pathname === `/${b.slug}`)}>
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] text-[10px] font-semibold text-black" style={{ background: COR[b.slug] ?? "#9A9AA3" }}>
                    {b.name.slice(0, 1)}
                  </span>
                  <span className="flex-1 truncate">{b.name}</span>
                  {hidden.includes(b.slug) && <EyeOff className="h-3.5 w-3.5 text-text-3" aria-label="Oculta" />}
                  <ChevronDown className={cn("h-3.5 w-3.5 text-text-3 transition", aberta ? "" : "-rotate-90")} />
                </Link>
                {aberta && companyNav(b).map((it) => (
                  <Link key={it.href} href={it.href} onClick={() => setOpen(false)} className={item(ativo(pathname, it), true)}>
                    <it.icon className="h-4 w-4 shrink-0" /> <span className="truncate">{it.label}</span>
                  </Link>
                ))}
              </div>
            );
          })}
        </div>}
      </nav>
      {!restrito && <div className="border-t border-border p-2">
        <Link href="/configuracoes" onClick={() => setOpen(false)} className={item(pathname.startsWith("/configuracoes"))}>
          <Settings className="h-4 w-4" /> Configurações
        </Link>
      </div>}
    </div>
  );

  return (
    <>
      {/* Barra superior global (40px) */}
      <header className="fixed inset-x-0 top-0 z-30 flex h-10 items-center gap-3 bg-background px-1.5">
        <button type="button" onClick={() => setOpen(true)} aria-label="Abrir menu" className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-white/[0.07] lg:hidden">
          <Menu className="h-4 w-4" />
        </button>
        <Link href={inicio} className="flex h-7 items-center gap-2 rounded-sm bg-white/[0.07] pl-1 pr-2.5 text-[14px] font-semibold">
          <FarolLogo className="h-6 w-6 text-foreground" />
          Farol PIER7
        </Link>
        <div className="flex flex-1 justify-center"><div className="hidden sm:block"><BuscaRapida hidden={hidden} itens={marketing} restrito={restrito} /></div></div>
        <div className="flex items-center gap-1 pr-1">
          <ThemeToggle className="h-7 w-7 border-0 bg-transparent text-muted-foreground hover:bg-white/[0.07]" />
          {restrito ? (
            <button type="button" onClick={sair} title="Sair" className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-white/[0.07] hover:text-foreground">
              <LogOut className="h-4 w-4" />
            </button>
          ) : (
            <form action={logout}>
              <button type="submit" title="Sair" className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-white/[0.07] hover:text-foreground">
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          )}
          <span className="ml-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#2563eb] text-[11px] font-semibold text-white" title={nome}>{iniciais}</span>
        </div>
      </header>

      {/* Trilho (52px) */}
      <aside className="fixed bottom-1.5 left-1.5 top-10 z-20 hidden w-[52px] flex-col items-center gap-1 rounded-lg bg-card py-2 lg:flex">
        {rail.map((r) => {
          const on = ativo(pathname, r);
          return (
            <Link key={r.href} href={r.href} className="group flex w-full flex-col items-center gap-0.5 py-1" title={r.label}>
              <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg transition-colors duration-150",
                on ? "bg-gradient-to-br from-[#7C3AED] to-[#39FF14]/70 text-white" : "text-muted-foreground group-hover:bg-white/[0.07] group-hover:text-foreground")}>
                <r.icon className="h-4 w-4" />
              </span>
              <span className={cn("text-[10px] font-semibold", on ? "text-foreground" : "text-muted-foreground")}>{r.label}</span>
            </Link>
          );
        })}
{!restrito && (
        <Link href="/configuracoes" className="group mt-auto flex w-full flex-col items-center gap-0.5 py-1" title="Configurações">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground group-hover:bg-white/[0.07] group-hover:text-foreground"><Settings className="h-4 w-4" /></span>
          <span className="text-[10px] font-semibold text-muted-foreground">Ajustes</span>
        </Link>
        )}
      </aside>

      {/* Barra lateral (256px) */}
      <aside className="fixed bottom-1.5 left-[65px] top-10 z-20 hidden w-64 overflow-hidden rounded-lg border border-border bg-card lg:block">{sidebar}</aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button aria-label="Fechar menu" className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 border-r border-border bg-card">
            <button type="button" onClick={() => setOpen(false)} aria-label="Fechar menu" className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-white/[0.07]">
              <X className="h-4 w-4" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}
    </>
  );
}
