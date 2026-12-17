import { AppSidebar } from "@/components/app-sidebar";
import { getHiddenSlugs } from "@/lib/data/companies";
import { sessaoAtual } from "@/lib/equipe";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const sess = await sessaoAtual().catch(() => null);
  const restrito = !!sess && sess.papel !== "dono";
  const hidden = restrito ? [] : await getHiddenSlugs();
  return (
    <div className="min-h-screen bg-background">
      <AppSidebar hidden={hidden} restrito={restrito} area={sess?.area === "marketing" ? "marketing" : sess?.area === "estudio" ? "estudio" : "tudo"} nome={sess?.nome ?? "Guilherme Tanaka"} />
      {/* área principal: painel encaixado, só o conteúdo rola */}
      <div className="pt-10 lg:fixed lg:bottom-1.5 lg:left-[329px] lg:right-1.5 lg:top-10 lg:pt-0">
        <div className="h-full overflow-y-auto lg:rounded-lg lg:border lg:border-border dark:lg:bg-[#0B0B0D]">
          <main className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-7">{children}</main>
        </div>
      </div>
    </div>
  );
}
