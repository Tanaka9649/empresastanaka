"use client";

import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Item = { id: string; titulo: string; fluxo: string; status: string; agendado_para: string | null; nota_ia: number | null };
const COR: Record<string, { c: string; t: string }> = {
  aguardando: { c: "border-amber-500/50 bg-amber-500/10 text-amber-300", t: "esperando aprovação" },
  agendado: { c: "border-sky-500/50 bg-sky-500/10 text-sky-300", t: "agendado" },
  publicando: { c: "border-sky-500/50 bg-sky-500/10 text-sky-300", t: "publicando" },
  publicado: { c: "border-emerald-500/50 bg-emerald-500/10 text-emerald-300", t: "publicado" },
  erro: { c: "border-rose-500/50 bg-rose-500/10 text-rose-300", t: "erro" },
};
const SEM = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const chave = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const hora = (d: Date) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** Calendário de postagens: o que está esperando, agendado e publicado em cada dia. Arraste um agendado para outro dia. */
export function Calendario({ jobs, podeMover, onAbrir, onMover }: { jobs: Item[]; podeMover: boolean; onAbrir: (id: string) => void; onMover: (id: string, quando: string) => void }) {
  const [mes, setMes] = useState(() => { const h = new Date(); return new Date(h.getFullYear(), h.getMonth(), 1); });
  const [sobre, setSobre] = useState<string | null>(null);

  const porDia = useMemo(() => {
    const m = new Map<string, (Item & { d: Date })[]>();
    for (const j of jobs) {
      if (!j.agendado_para || !COR[j.status]) continue;
      const d = new Date(j.agendado_para);
      const k = chave(d);
      m.set(k, [...(m.get(k) ?? []), { ...j, d }]);
    }
    for (const l of m.values()) l.sort((a, b) => a.d.getTime() - b.d.getTime());
    return m;
  }, [jobs]);

  const dias = useMemo(() => {
    const ini = new Date(mes); ini.setDate(1 - ini.getDay());
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(ini); d.setDate(ini.getDate() + i); return d; });
  }, [mes]);
  const semanas = dias.slice(35).some((d) => d.getMonth() === mes.getMonth()) ? 6 : 5;
  const hoje = chave(new Date());

  // resumo do mês: quantos posts por dia da semana e dias úteis sem nada daqui para frente
  const doMes = [...porDia.values()].flat().filter((j) => j.d.getMonth() === mes.getMonth() && j.d.getFullYear() === mes.getFullYear());
  const porSemana = SEM.map((_, i) => doMes.filter((j) => j.d.getDay() === i).length);
  const vazios = dias.filter((d) => d.getMonth() === mes.getMonth() && d >= new Date(new Date().setHours(0, 0, 0, 0)) && d.getDay() >= 1 && d.getDay() <= 5 && !porDia.get(chave(d))?.length).length;

  const soltar = (dia: Date, id: string) => {
    const j = jobs.find((x) => x.id === id);
    if (!j?.agendado_para) return;
    const novo = new Date(j.agendado_para);
    novo.setFullYear(dia.getFullYear(), dia.getMonth(), dia.getDate());
    if (novo.getTime() < Date.now()) return;
    onMover(id, novo.toISOString());
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <CalendarDays className="h-4 w-4" /> Calendário
          <span className="ml-auto flex items-center gap-1 text-sm font-normal">
            <button type="button" className="rounded p-1 text-muted-foreground hover:text-foreground" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))}><ChevronLeft className="h-4 w-4" /></button>
            <span className="w-32 text-center capitalize">{mes.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</span>
            <button type="button" className="rounded p-1 text-muted-foreground hover:text-foreground" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))}><ChevronRight className="h-4 w-4" /></button>
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
          {Object.entries(COR).filter(([k]) => k !== "publicando").map(([k, v]) => <span key={k} className="flex items-center gap-1"><span className={`h-2 w-2 rounded-sm border ${v.c}`} />{v.t}</span>)}
          <span className="ml-auto">{doMes.length} vídeo(s) no mês{vazios ? ` · ${vazios} dia(s) útil(eis) sem post daqui para frente` : ""}</span>
        </div>
        <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border bg-border text-[11px]">
          {SEM.map((s, i) => <div key={s} className="bg-card px-2 py-1 text-center font-medium text-muted-foreground">{s}{porSemana[i] ? <span className="ml-1 opacity-60">{porSemana[i]}</span> : null}</div>)}
          {dias.slice(0, semanas * 7).map((d) => {
            const k = chave(d);
            const itens = porDia.get(k) ?? [];
            const fora = d.getMonth() !== mes.getMonth();
            return (
              <div key={k} onDragOver={(e) => { if (podeMover) { e.preventDefault(); setSobre(k); } }} onDragLeave={() => setSobre((s) => (s === k ? null : s))}
                onDrop={(e) => { e.preventDefault(); setSobre(null); soltar(d, e.dataTransfer.getData("text/plain")); }}
                className={`min-h-[84px] space-y-1 bg-card p-1 ${fora ? "opacity-40" : ""} ${sobre === k ? "ring-1 ring-inset ring-[#39ff14]/60" : ""}`}>
                <div className={`px-1 text-right ${k === hoje ? "font-bold text-[#39ff14]" : "text-muted-foreground"}`}>{d.getDate()}</div>
                {itens.slice(0, 4).map((j) => (
                  <button key={j.id} type="button" draggable={podeMover && j.status === "agendado"} onDragStart={(e) => e.dataTransfer.setData("text/plain", j.id)} onClick={() => onAbrir(j.id)}
                    title={`${j.titulo} · ${COR[j.status].t}${j.nota_ia != null ? ` · nota ${j.nota_ia}` : ""}`}
                    className={`block w-full truncate rounded border px-1 py-0.5 text-left ${COR[j.status].c} ${podeMover && j.status === "agendado" ? "cursor-grab" : ""}`}>
                    {hora(j.d)} {j.titulo}
                  </button>
                ))}
                {itens.length > 4 && <div className="px-1 text-muted-foreground">+{itens.length - 4}</div>}
              </div>
            );
          })}
        </div>
        <p className="text-[11px] text-muted-foreground">{podeMover ? "Arraste um vídeo agendado para outro dia para mudar a data (o horário é mantido). " : ""}Clique num vídeo para ir até ele. O melhor horário por rede entra aqui quando as métricas estiverem ligadas.</p>
      </CardContent>
    </Card>
  );
}
