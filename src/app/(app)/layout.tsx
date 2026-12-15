import { AppSidebar } from "@/components/app-sidebar";
import { getHiddenSlugs } from "@/lib/data/companies";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const hidden = await getHiddenSlugs();
  return (
    <div className="min-h-screen bg-background">
      <AppSidebar hidden={hidden} />
      {/* área principal: painel encaixado, só o conteúdo rola */}
      <div className="pt-10 lg:fixed lg:bottom-1.5 lg:left-[329px] lg:right-1.5 lg:top-10 lg:pt-0">
        <div className="h-full overflow-y-auto lg:rounded-lg lg:border lg:border-border dark:lg:bg-[#0B0B0D]">
          <main className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-7">{children}</main>
        </div>
      </div>
    </div>
  );
}
