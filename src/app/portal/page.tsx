import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { PatientBoard } from "@/components/patients/patient-board";
import { ThemeToggle } from "@/components/theme-toggle";
import { getDb, schema } from "@/lib/db";
import { currentViewer, getPatientLeads } from "@/lib/data/patients";
import { getCrmTemplate } from "@/lib/crm-templates";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Leads" };

/** Área do cliente: só o quadro de leads dele */
export default async function PortalPage() {
  const viewer = await currentViewer();
  if (!viewer || viewer.kind !== "client") redirect("/login");
  const client = await getDb().query.clients.findFirst({ where: eq(schema.clients.id, viewer.clientId) });
  if (!client) redirect("/login");
  const company = await getDb().query.companies.findFirst({ where: eq(schema.companies.id, client.companyId) });
  const template = getCrmTemplate(client.crmTemplate);
  const leads = await getPatientLeads(client);
  const stages = template.stages.map((s) => ({ id: s.id, label: s.label, color: s.color, sendsToMeta: !!s.metaEvent }));
  const open = leads.filter((l) => l.stage !== "fechou" && l.stage !== "perdido").length;

  return (
    <div data-brand={company?.slug ?? "realce"} className="min-h-screen bg-background">
      <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 md:px-6">
        <div>
          <h1 className="text-base font-semibold">{client.name}</h1>
          <p className="text-xs text-muted-foreground">
            {leads.length} lead(s) · {open} em aberto · {template.clientCanMove ? "arraste os cards para mudar a etapa" : "toque no card para ver os detalhes"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <form action="/api/pacientes/logout" method="post">
            <button type="submit" className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted">
              <LogOut className="h-3.5 w-3.5" /> Sair
            </button>
          </form>
        </div>
      </header>
      <main className="p-4 md:p-6">
        <PatientBoard stages={stages} leads={leads} lostReasons={template.lostReasons} notesPlaceholder={template.notesPlaceholder} readOnly={!template.clientCanMove} />
      </main>
    </div>
  );
}
