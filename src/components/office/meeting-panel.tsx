"use client";

import { useEffect, useState } from "react";
import { BarChart3 } from "lucide-react";

type Cliente = { id: string; nome: string; leads: number; hoje: number; parados: number; gasto: number; cpl: number | null; sincronizado: string | null };
type Dados = { atualizado: string; periodo: string; intervalo: { de: string; ate: string }; clientes: Cliente[] };

const PERIODOS = [
  { id: "hoje", label: "Hoje" },
  { id: "ontem", label: "Ontem" },
  { id: "7d", label: "7 dias" },
  { id: "30d", label: "30 dias" },
  { id: "mes", label: "Mês" },
];

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Painel FIXO de resultados de todas as empresas (fica sempre visível no escritório) */
export function MeetingPanel() {
  const [periodo, setPeriodo] = useState("7d");
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    let vivo = true;
    const carregar = () =>
      fetch(`/api/escritorio/painel?periodo=${periodo}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((d: Dados) => vivo && (setDados(d), setErro(false)))
        .catch(() => vivo && setErro(true));
    void carregar();
    const t = setInterval(carregar, 60_000);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [periodo]);

  const tot = dados?.clientes.reduce((a, c) => ({ leads: a.leads + c.leads, gasto: a.gasto + c.gasto, hoje: a.hoje + c.hoje, parados: a.parados + c.parados }), { leads: 0, gasto: 0, hoje: 0, parados: 0 });
  const semGasto = !!dados && dados.clientes.every((c) => c.gasto === 0);

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <BarChart3 className="h-4 w-4 text-primary" />
        <span className="text-sm font-semibold">Resultados de todas as empresas</span>
        {dados && (
          <span className="text-xs text-muted-foreground">
            {dados.intervalo.de === dados.intervalo.ate ? dados.intervalo.de : `${dados.intervalo.de} a ${dados.intervalo.ate}`}
          </span>
        )}
        <div className="ml-auto inline-flex overflow-hidden rounded-lg border border-border">
          {PERIODOS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriodo(p.id)}
              className={`px-3 py-1.5 text-xs font-medium ${periodo === p.id ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {erro && <p className="text-xs text-destructive">Não consegui carregar os números agora.</p>}
      {!dados && !erro && <p className="text-xs text-muted-foreground">Carregando…</p>}

      {dados && tot && (
        <>
          <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Kpi label="Leads no período" valor={String(tot.leads)} />
            <Kpi label="Gasto no período" valor={tot.gasto > 0 ? brl(tot.gasto) : "—"} />
            <Kpi label="CPL médio" valor={tot.gasto > 0 && tot.leads > 0 ? brl(tot.gasto / tot.leads) : "—"} />
            <Kpi label="Leads parados +24h" valor={String(tot.parados)} alerta={tot.parados > 0} />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="py-2 text-left font-medium">Empresa</th>
                  <th className="text-right font-medium">Leads</th>
                  <th className="text-right font-medium">Gasto</th>
                  <th className="text-right font-medium">CPL</th>
                  <th className="text-right font-medium">Leads hoje</th>
                  <th className="text-right font-medium">Parados +24h</th>
                  <th className="text-right font-medium">Dados do Meta até</th>
                </tr>
              </thead>
              <tbody>
                {dados.clientes.map((c) => (
                  <tr key={c.id} className="border-b border-border/60 last:border-0">
                    <td className="py-2 font-medium">{c.nome}</td>
                    <td className="num text-right">{c.leads}</td>
                    <td className="num text-right">{c.gasto > 0 ? brl(c.gasto) : "—"}</td>
                    <td className="num text-right">{c.cpl != null ? brl(c.cpl) : "—"}</td>
                    <td className={`num text-right ${c.hoje > 0 ? "font-semibold text-emerald-600" : "text-muted-foreground"}`}>{c.hoje}</td>
                    <td className={`num text-right ${c.parados > 0 ? "font-semibold text-rose-600" : "text-muted-foreground"}`}>{c.parados}</td>
                    <td className="num text-right text-muted-foreground">{c.sincronizado ? c.sincronizado.split("-").reverse().slice(0, 2).join("/") : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Atualiza a cada minuto.
            {semGasto && " Gasto e CPL aparecem quando o robô de métricas do Meta estiver enviando os dados."}
          </p>
        </>
      )}
    </div>
  );
}

function Kpi({ label, valor, alerta }: { label: string; valor: string; alerta?: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-muted/40 px-3 py-2">
      <div className={`num text-lg font-bold ${alerta ? "text-rose-600" : ""}`}>{valor}</div>
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
    </div>
  );
}
