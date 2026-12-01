import { ExternalLink, FileText, FolderOpen, KeyRound, Sheet, StickyNote, Trash2, Briefcase } from "lucide-react";
import { deleteDocument } from "@/app/actions/docs";
import { ConfirmSubmit } from "@/components/action-forms";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/format";
import { DOC_CATEGORY_LABEL } from "@/lib/labels";

const ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  contrato: FileText,
  briefing: Briefcase,
  acesso: KeyRound,
  planilha: Sheet,
  drive: FolderOpen,
  outro: StickyNote,
};

export type DocRow = { id: string; title: string; category: string; url: string | null; notes: string | null; createdAt: Date; isDemo: boolean };

export function DocList({ slug, docs }: { slug: string; docs: DocRow[] }) {
  if (!docs.length) return <p className="py-4 text-center text-xs text-muted-foreground">Nenhum documento.</p>;
  return (
    <ul className="divide-y divide-border">
      {docs.map((d) => {
        const Icon = ICON[d.category] ?? StickyNote;
        return (
          <li key={d.id} className="flex items-start gap-3 py-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand">
              <Icon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {d.url ? (
                  <a href={d.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium hover:underline">
                    {d.title} <ExternalLink className="h-3 w-3 text-muted-foreground" />
                  </a>
                ) : (
                  <span className="text-sm font-medium">{d.title}</span>
                )}
                <Badge>{DOC_CATEGORY_LABEL[d.category] ?? d.category}</Badge>
                {d.isDemo && <Badge>Demonstração</Badge>}
              </div>
              {d.notes && <p className="mt-0.5 whitespace-pre-wrap text-xs text-muted-foreground">{d.notes}</p>}
              <p className="mt-0.5 text-[11px] text-muted-foreground">Adicionado em {formatDate(d.createdAt)}</p>
            </div>
            <form action={deleteDocument.bind(null, slug, d.id)}>
              <ConfirmSubmit message={`Excluir "${d.title}"?`} size="icon" className="h-8 w-8">
                <Trash2 className="h-3.5 w-3.5" />
                <span className="sr-only">Excluir</span>
              </ConfirmSubmit>
            </form>
          </li>
        );
      })}
    </ul>
  );
}
