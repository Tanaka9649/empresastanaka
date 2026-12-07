"use client";

import { useEffect, useState } from "react";
import { MonitorPlay, X } from "lucide-react";

type Cliente = { id: string; nome: string; hoje: number; leads7: number; gasto7: number; cpl7: number | null };

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function MeetingPanel({ onClose }: { onClose: () => void }) {
  const [dados, setDados] = useState<{ atualizado: string; clientes: Cliente[] } | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    let vivo = true;
    const carregar = () =>
      fetch("/api/escritorio/painel", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((d) => vivo && (setDados(d), setErro(false)))
        .catch(() => vivo && setErro(true));
    carregar();
    const t = setInterval(carregar, 60_000);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, []);

  const tot = dados?.clientes.reduce((a, c) => ({ hoje: a.hoje + c.hoje, leads7: a.leads7 + c.leads7, gasto7: a.gasto7 + c.gasto7 }), { hoje: 0, leads7: 0, gasto7: 0 });

  return (
    <div className="absolute right-3 top-3 w-[min(420px,calc(100%-1.5rem))] rounded-xl border-4 border-zinc-800 bg-zinc-950/95 p-3 text-zinc-100 shadow-2xl">
      <div className="mb-2 flex items-center gap-2">
        <MonitorPlay className="h-4 w-4 text-emerald-400" />
        <span className="text-sm font-bold tracking-wide">TV da reunião · números</span>
        <button type="button" onClick={onClose} className="ml-auto rounded p-1 hover:bg-zinc-800" aria-label="Fechar painel">
          <X className="h-4 w-4" />
        </button>
      </div>
      {erro && <p className="text-xs text-rose-400">Não consegui carregar os números agora.</p>}
      {!dados && !erro && <p className="text-xs text-zinc-400">Carregando…</p>}
      {dados && tot && (
        <>
          <div className="mb-2 grid grid-cols-3 gap-2 text-center">
            <Kpi label="Leads hoje" valor={String(tot.hoje)} cor="text-emerald-400" />
            <Kpi label="Leads 7 dias" valor={String(tot.leads7)} cor="text-sky-400" />
            <Kpi label="Gasto 7 dias" valor={tot.gasto7 > 0 ? brl(tot.gasto7) : "—"} cor="text-zinc-200" />
          </div>
          <table className="w-full text-xs">
            <thead className="text-zinc-400">
              <tr>
                <th className="py-1 text-left font-medium">Cliente</th>
                <th className="text-right font-medium">Hoje</th>
                <th className="text-right font-medium">7d</th>
                <th className="text-right font-medium">Gasto 7d</th>
                <th className="text-right font-medium">CPL</th>
              </tr>
            </thead>
            <tbody>
              {dados.clientes.map((c) => (
                <tr key={c.id} className="border-t border-zinc-800">
                  <td className="py-1.5">{c.nome}</td>
                  <td className={`num text-right font-semibold ${c.hoje > 0 ? "text-emerald-400" : "text-zinc-500"}`}>{c.hoje}</td>
                  <td className="num text-right">{c.leads7}</td>
                  <td className="num text-right">{c.gasto7 > 0 ? brl(c.gasto7) : "—"}</td>
                  <td className="num text-right">{c.cpl7 != null ? brl(c.cpl7) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-[10px] text-zinc-500">
            Atualiza a cada minuto · {new Date(dados.atualizado).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
            {tot.gasto7 === 0 && " · gasto e CPL aparecem quando o robô de métricas do Meta estiver ligado"}
          </p>
        </>
      )}
    </div>
  );
}

function Kpi({ label, valor, cor }: { label: string; valor: string; cor: string }) {
  return (
    <div className="rounded-lg bg-zinc-900 px-2 py-1.5">
      <div className={`num text-lg font-bold ${cor}`}>{valor}</div>
      <div className="text-[10px] uppercase tracking-wide text-zinc-400">{label}</div>
    </div>
  );
}
