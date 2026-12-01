import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import { Plus } from "lucide-react";
import { addDocument } from "@/app/actions/docs";
import { DocForm } from "@/components/docs/doc-form";
import { DocList } from "@/components/docs/doc-list";
import { DocFilters } from "@/components/docs/doc-filters";
import { EmptyState, PageHeader } from "@/components/kpi";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getDb, schema } from "@/lib/db";
import { getCompanyOr404 } from "@/lib/data/companies";

export const dynamic = "force-dynamic";
export const metadata = { title: "Documentos" };

export default async function DocsPage({
  params,
  searchParams,
}: {
  params: Promise<{ empresa: string }>;
  searchParams: Promise<{ cliente?: string; categoria?: string; q?: string }>;
}) {
  const { empresa } = await params;
  if (empresa === "fecha-mais-solar") notFound();
  const sp = await searchParams;
  const { company } = await getCompanyOr404(empresa);
  const db = getDb();
  const d = schema.clientDocuments;
  const where: SQL[] = [eq(d.companyId, company.id)];
  if (sp.cliente === "geral") where.push(sql`${d.clientId} IS NULL`);
  else if (sp.cliente && /^[0-9a-f-]{36}$/i.test(sp.cliente)) where.push(eq(d.clientId, sp.cliente));
  if (sp.categoria) where.push(eq(d.category, sp.categoria));
  if (sp.q) where.push(sql`(${d.title} ILIKE ${"%" + sp.q.slice(0, 80) + "%"} OR ${d.notes} ILIKE ${"%" + sp.q.slice(0, 80) + "%"})`);

  const [docs, clients] = await Promise.all([
    db.query.clientDocuments.findMany({ where: and(...where), orderBy: [desc(d.createdAt)] }),
    db
      .select({ id: schema.clients.id, name: schema.clients.name })
      .from(schema.clients)
      .where(eq(schema.clients.companyId, company.id))
      .orderBy(asc(schema.clients.name)),
  ]);

  const groups = new Map<string, typeof docs>();
  for (const doc of docs) {
    const k = doc.clientId ?? "geral";
    groups.set(k, [...(groups.get(k) ?? []), doc]);
  }
  const nameOf = (k: string) => (k === "geral" ? "Geral da empresa" : (clients.find((c) => c.id === k)?.name ?? "Cliente removido"));
  const ordered = [...groups.keys()].sort((a, b) => (a === "geral" ? 1 : b === "geral" ? -1 : nameOf(a).localeCompare(nameOf(b))));

  return (
    <>
      <PageHeader title="Documentos dos clientes" description="Contratos, briefings, acessos, planilhas e pastas do Google Drive, organizados por cliente" />

      <div className="mb-4">
        <DocFilters clients={clients} />
      </div>

      <details className="group mb-6 rounded-lg border border-border bg-card shadow-sm" open={docs.length === 0 && !sp.q && !sp.categoria && !sp.cliente}>
        <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 text-sm font-semibold">
          <Plus className="h-4 w-4 text-brand transition group-open:rotate-45" /> Novo documento
        </summary>
        <div className="border-t border-border p-5">
          <DocForm action={addDocument.bind(null, empresa)} clients={clients} defaultClient={sp.cliente && sp.cliente !== "geral" ? sp.cliente : undefined} />
        </div>
      </details>

      {docs.length === 0 ? (
        <EmptyState title="Nenhum documento encontrado" description="Adicione o primeiro link do Drive, contrato ou briefing acima." />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {ordered.map((k) => (
            <Card key={k}>
              <CardHeader className="pb-1">
                <CardTitle>
                  {k === "geral" ? (
                    nameOf(k)
                  ) : (
                    <Link href={`/${empresa}/clientes/${k}`} className="hover:underline">
                      {nameOf(k)}
                    </Link>
                  )}
                </CardTitle>
                <span className="text-xs text-muted-foreground">{groups.get(k)!.length}</span>
              </CardHeader>
              <CardContent>
                <DocList slug={empresa} docs={groups.get(k)!} />
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
