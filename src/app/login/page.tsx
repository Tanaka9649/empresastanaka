import type { Metadata } from "next";
import { BrandLogo, TmcMark } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { BRAND_LIST, logoHeight } from "@/lib/brands";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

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
        <div className="mt-8 flex items-center justify-center gap-5 opacity-70">
          {BRAND_LIST.map((b) => (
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
