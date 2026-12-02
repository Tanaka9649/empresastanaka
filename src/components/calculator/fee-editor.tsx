"use client";

import { useActionState } from "react";
import type { ActionState } from "@/app/actions/clients";
import { saveFees } from "@/app/actions/marketplace";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import type { ChannelFee } from "@/lib/marketplaces";

const num = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

export function FeeEditor({ fees }: { fees: ChannelFee[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveFees, {});
  return (
    <form action={action} className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Uma faixa por linha: <code className="rounded bg-muted px-1">até R$ | comissão % | tarifa fixa R$</code>. A última linha usa “acima” para valer em qualquer
        preço. Ex.: <code className="rounded bg-muted px-1">79,99 | 20 | 4,50</code>
      </p>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {fees.map((f) => (
          <div key={f.channel} className="space-y-2 rounded-md border border-border p-3">
            <p className="text-sm font-semibold">{f.label}</p>
            <Textarea
              name={`tiers_${f.channel}`}
              rows={4}
              className="font-mono text-xs"
              defaultValue={f.tiers.map((t) => `${t.upTo == null ? "acima" : num(t.upTo)} | ${num(t.pct)} | ${num(t.fixed)}`).join("\n")}
            />
            <div className="grid grid-cols-2 gap-2">
              <Field label="Comissão mín. R$">
                <Input name={`min_${f.channel}`} defaultValue={num(f.minFee)} inputMode="decimal" />
              </Field>
              <Field label="Fixa até % do preço">
                <Input name={`cap_${f.channel}`} defaultValue={f.fixedCapPct ? num(f.fixedCapPct) : ""} inputMode="decimal" placeholder="Sem limite" />
              </Field>
            </div>
            <Field label="Fonte / observação">
              <Textarea name={`notes_${f.channel}`} rows={2} className="text-xs" defaultValue={f.notes ?? ""} />
            </Field>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" name={`verified_${f.channel}`} defaultChecked={!!f.verifiedAt} className="accent-[var(--brand)]" />
              {f.verifiedAt ? (
                <span className="text-ok">Conferida no painel do canal em {new Date(f.verifiedAt).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</span>
              ) : (
                <span className="text-warn">Ainda não conferida no painel do canal</span>
              )}
            </label>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando…" : "Salvar taxas"}
        </Button>
        {state.error && <p className="text-xs text-bad">{state.error}</p>}
        {state.ok && <p className="text-xs text-ok">{state.ok}</p>}
      </div>
    </form>
  );
}
