"use client";

import { useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import type { FormLeadRow } from "@/lib/data/forms";

const dt = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const brl = (v: number | null) => (v == null ? "" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));

function csvCell(v: unknown) {
  const s = v == null ? "" : String(v);
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function LeadTable({ rows, kind, fileName }: { rows: FormLeadRow[]; kind: "solar" | "rino"; fileName: string }) {
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(50);
  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return rows;
    return rows.filter((r) =>
      [r.name, r.phone, r.email, r.city, r.neighborhood, r.procedure, r.campaign, ...Object.values(r.fields ?? {})].some((v) => v && String(v).toLowerCase().includes(t)),
    );
  }, [rows, q]);

  function exportCsv() {
    const extra = [...new Set(filtered.flatMap((r) => Object.keys(r.fields ?? {})))];
    const base =
      kind === "solar"
        ? ["Data", "Nome", "Telefone", "E-mail", "Cidade", "Bairro", "Consumo (kWh)", "Conta de luz (R$)", "Campanha", "Formulário"]
        : ["Data", "Nome", "Telefone", "E-mail", "Cidade", "Procedimento", "Primeira cirurgia", "Previsão", "Campanha", "Formulário"];
    const lines = [
      [...base, ...extra].map(csvCell).join(";"),
      ...filtered.map((r) => {
        const common = [dt(r.createdAt), r.name, r.phone, r.email, r.city];
        const specific =
          kind === "solar"
            ? [r.neighborhood, r.kwh ?? "", r.bill != null ? r.bill.toFixed(2).replace(".", ",") : ""]
            : [r.procedure, r.firstSurgery == null ? "" : r.firstSurgery ? "Sim" : "Não", r.forecast];
        return [...common, ...specific, r.campaign, r.form, ...extra.map((k) => r.fields?.[k] ?? "")].map(csvCell).join(";");
      }),
    ];
    const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${fileName}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar nome, cidade, campanha…" className="w-72 pl-8" aria-label="Buscar lead" />
        </div>
        <span className="text-xs text-muted-foreground">{filtered.length} lead(s)</span>
        <Button variant="outline" size="sm" className="ml-auto" onClick={exportCsv} disabled={!filtered.length}>
          <Download className="h-4 w-4" /> Exportar CSV (Excel)
        </Button>
      </div>
      <div className="-mx-5 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="px-5 py-2 font-medium">Data</th>
              <th className="px-3 py-2 font-medium">Nome</th>
              <th className="px-3 py-2 font-medium">Contato</th>
              <th className="px-3 py-2 font-medium">Cidade</th>
              {kind === "solar" ? (
                <>
                  <th className="px-3 py-2 text-right font-medium">Consumo</th>
                  <th className="px-3 py-2 text-right font-medium">Conta de luz</th>
                </>
              ) : (
                <>
                  <th className="px-3 py-2 font-medium">Procedimento</th>
                  <th className="px-3 py-2 font-medium">Previsão</th>
                </>
              )}
              <th className="px-5 py-2 font-medium">Campanha</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.slice(0, limit).map((r) => (
              <tr key={r.id} className="align-top">
                <td className="whitespace-nowrap px-5 py-2 text-xs text-muted-foreground">{dt(r.createdAt)}</td>
                <td className="px-3 py-2 font-medium">{r.name ?? "—"}</td>
                <td className="px-3 py-2 text-xs">
                  {r.phone && <div>{r.phone}</div>}
                  {r.email && <div className="text-muted-foreground">{r.email}</div>}
                </td>
                <td className="px-3 py-2 text-xs">
                  {r.city ?? "—"}
                  {r.neighborhood && <div className="text-muted-foreground">{r.neighborhood}</div>}
                </td>
                {kind === "solar" ? (
                  <>
                    <td className="num px-3 py-2 text-right text-xs">{r.kwh != null ? `${r.kwh.toLocaleString("pt-BR")} kWh` : "—"}</td>
                    <td className="num px-3 py-2 text-right text-xs">{brl(r.bill) || "—"}</td>
                  </>
                ) : (
                  <>
                    <td className="px-3 py-2 text-xs">
                      {r.procedure ?? "—"}
                      {r.firstSurgery != null && <div className="text-muted-foreground">{r.firstSurgery ? "Primeira cirurgia" : "Secundária"}</div>}
                    </td>
                    <td className="px-3 py-2 text-xs">{r.forecast ?? "—"}</td>
                  </>
                )}
                <td className="max-w-[220px] truncate px-5 py-2 text-xs text-muted-foreground" title={r.campaign ?? ""}>
                  {r.campaign ?? "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {filtered.length > limit && (
        <div className="mt-3 text-center">
          <Button variant="ghost" size="sm" onClick={() => setLimit((l) => l + 100)}>
            Mostrar mais ({filtered.length - limit} restantes)
          </Button>
        </div>
      )}
      {!filtered.length && <p className="py-6 text-center text-xs text-muted-foreground">Nenhum lead encontrado.</p>}
    </div>
  );
}
