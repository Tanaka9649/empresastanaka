import Link from "next/link";
import { Bot, FolderOpen, Image as ImageIcon, MessageCircle, Monitor, Send, Server } from "lucide-react";
import { PageHeader } from "@/components/kpi";
import { Badge } from "@/components/ui/badge";
import { listarConexoes, nomeEmpresa, type Estado } from "@/lib/conexoes";
import { cn } from "@/lib/utils";

export const metadata = { title: "Conexões" };
export const dynamic = "force-dynamic";

const ICONES = { drive: FolderOpen, vizard: Send, pc: Monitor, ia: Bot, imagens: ImageIcon, vps: Server, whatsapp: MessageCircle } as const;
const SELO: Record<Estado, { texto: string; tom: "ok" | "warn" | "bad" }> = {
  ok: { texto: "Conectado", tom: "ok" },
  atencao: { texto: "Atenção", tom: "warn" },
  desligado: { texto: "Desconectado", tom: "bad" },
};

export default async function ConexoesPage({ searchParams }: { searchParams: Promise<{ empresa?: string }> }) {
  const { empresa } = await searchParams;
  const { conexoes, empresas } = await listarConexoes();
  const lista = conexoes
    .filter((c) => !empresa || c.empresas.includes(empresa))
    .map((c) => ({ ...c, contas: empresa ? c.contas?.filter((x) => !x.empresas.length || x.empresas.includes(empresa)) : c.contas }));
  const resumo = { ok: lista.filter((c) => c.estado === "ok").length, total: lista.length };

  return (
    <>
      <PageHeader title="Conexões" description={`Tudo o que o Farol usa, num lugar só. ${resumo.ok} de ${resumo.total} conectadas.`} />

      <div className="mb-5 flex flex-wrap gap-2">
        {[{ slug: "", nome: "Todas as empresas" }, ...empresas].map((e) => (
          <Link key={e.slug || "todas"} href={e.slug ? `/conexoes?empresa=${e.slug}` : "/conexoes"}
            className={cn("h-8 rounded-full border px-3 text-[13px] leading-8 transition-colors",
              (empresa ?? "") === e.slug ? "border-brand bg-brand font-semibold text-brand-foreground" : "border-border text-muted-foreground hover:text-foreground")}>
            {e.nome}
          </Link>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {lista.map((c) => {
          const Icone = ICONES[c.id as keyof typeof ICONES] ?? Server;
          const selo = SELO[c.estado];
          return (
            <div key={c.id} className="flex flex-col rounded-xl border border-border bg-card p-5">
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-border"><Icone className="h-5 w-5 text-foreground" /></span>
                <Badge tone={selo.tom}>● {selo.texto}</Badge>
              </div>
              <h2 className="mt-4 text-[15px] font-semibold">{c.nome}</h2>
              <p className="mt-1 text-[13px] text-muted-foreground">{c.uso}</p>
              <p className={cn("mt-3 text-[12px]", c.estado === "ok" ? "text-muted-foreground" : c.estado === "atencao" ? "text-warn" : "text-bad")}>{c.detalhe}</p>
              {!!c.contas?.length && (
                <ul className="mt-3 space-y-1.5 border-t border-border pt-3">
                  {c.contas.map((x, i) => (
                    <li key={i} className="flex items-center justify-between gap-2 text-[12px]">
                      <span className="truncate"><span className="text-muted-foreground">{x.rede}</span> · {x.nome}</span>
                      {!!x.empresas.length && <span className="shrink-0 text-[11px] text-muted-foreground">{x.empresas.map(nomeEmpresa).join(", ")}</span>}
                    </li>
                  ))}
                </ul>
              )}
              {c.estado !== "ok" && (
                <details className="mt-auto pt-4 text-[12px]">
                  <summary className="cursor-pointer select-none font-medium text-foreground">Como conectar</summary>
                  <ol className="mt-2 list-decimal space-y-1 pl-4 text-muted-foreground">{c.comoConectar.map((p, i) => <li key={i}>{p}</li>)}</ol>
                </details>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
