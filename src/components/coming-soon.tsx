import { Construction } from "lucide-react";
import { PageHeader } from "@/components/kpi";

export function ComingSoon({ title, stage, items }: { title: string; stage: string; items: string[] }) {
  return (
    <>
      <PageHeader title={title} />
      <div className="rounded-lg border border-dashed border-border bg-card p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-soft text-brand">
            <Construction className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-semibold">Chega na {stage}</p>
            <p className="text-xs text-muted-foreground">A estrutura no banco já está pronta; a tela entra na próxima entrega.</p>
          </div>
        </div>
        <ul className="mt-6 grid gap-2 text-sm text-muted-foreground md:grid-cols-2">
          {items.map((i) => (
            <li key={i} className="flex items-start gap-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" /> {i}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
