import type { Metadata } from "next";
import { BrandLogo, TmcMark } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { BRAND_LIST, logoHeight } from "@/lib/brands";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

/** Logos das empresas do grupo exibidas no login (versões brancas; no tema claro ficam pretas). */
const GRUPO = [
  { nome: "PIER7", src: "/logos/pier7-white.png", altura: 15 },
  { nome: "CP Desenvolvimento", src: "/logos/cp-white.png", altura: 24 },
  { nome: "Kore RH", src: "/logos/kore-white.png", altura: 20 },
  { nome: "DM Empresarial", src: "/logos/dm-white.png", altura: 24 },
];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <main className="relative flex min-h-screen items-center justify-center px-4 py-12">
      <ThemeToggle className="absolute right-4 top-4" />
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <TmcMark />
        </div>
        <div className="rounded-lg border border-border bg-card p-6 shadow-sm">
          <h1 className="text-lg font-semibold tracking-tight">Acesso privado</h1>
          <p className="mb-6 mt-1 text-sm text-muted-foreground">Entre para ver suas empresas, clientes e resultados.</p>
          <LoginForm next={next ?? "/"} />
        </div>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-3 opacity-70">
          {GRUPO.map((g) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={g.nome} src={g.src} alt={g.nome} style={{ height: g.altura }} className="w-auto invert dark:invert-0" />
          ))}
          {BRAND_LIST.filter((b) => b.slug === "tangent" || b.slug === "realce").map((b) => (
            <BrandLogo key={b.slug} slug={b.slug} height={logoHeight(b.slug, 15)} />
          ))}
        </div>
        <footer className="mt-8 text-center text-[11px] leading-relaxed text-muted-foreground">
          <p>PIER7 Postagens · ferramenta interna que publica nos canais próprios do grupo no <b>YouTube</b>, TikTok, Instagram e Facebook.</p>
          <p className="mt-1">
            <a href="/privacidade" className="underline">Política de Privacidade</a> · <a href="/termos" className="underline">Termos de Uso</a> ·{" "}
            <a href="https://www.youtube.com/t/terms" className="underline" target="_blank" rel="noreferrer">Termos do YouTube</a>
          </p>
        </footer>
      </div>
    </main>
  );
}
