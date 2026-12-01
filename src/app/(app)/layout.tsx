import { AppSidebar } from "@/components/app-sidebar";
import { getHiddenSlugs } from "@/lib/data/companies";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const hidden = await getHiddenSlugs();
  return (
    <div className="min-h-screen">
      <AppSidebar hidden={hidden} />
      <div className="lg:pl-64">
        <main className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>
    </div>
  );
}
