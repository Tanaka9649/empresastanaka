"use client";

import { useActionState } from "react";
import type { ActionState } from "@/app/actions/clients";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import type { Client } from "@/lib/db/schema";
import { CONTRACT_STATUS } from "@/lib/labels";


export function ClientForm({
  action,
  client,
  submitLabel,
  showMeta,
  showBling,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  client?: Client;
  submitLabel: string;
  showMeta?: boolean;
  showBling?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Nome do cliente *" className="md:col-span-2">
          <Input name="name" defaultValue={client?.name} required />
        </Field>
        <Field label="Responsável">
          <Input name="contactName" defaultValue={client?.contactName ?? ""} />
        </Field>
        <Field label="WhatsApp / telefone">
          <Input name="contactPhone" defaultValue={client?.contactPhone ?? ""} inputMode="tel" />
        </Field>
        <Field label="E-mail">
          <Input name="contactEmail" type="email" defaultValue={client?.contactEmail ?? ""} />
        </Field>
        <Field label="Cidade">
          <Input name="city" defaultValue={client?.city ?? ""} />
        </Field>
        <Field label="Segmento">
          <Input name="segment" defaultValue={client?.segment ?? ""} />
        </Field>
      </div>

      <fieldset className="rounded-lg border border-border p-4">
        <legend className="px-1 text-xs font-semibold">Contrato</legend>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Valor mensal (MRR) R$">
            <Input name="monthlyFee" inputMode="decimal" placeholder="0,00" defaultValue={client ? String(client.monthlyFee).replace(".", ",") : ""} />
          </Field>
          <Field label="Dia de vencimento">
            <Input name="dueDay" type="number" min={1} max={31} defaultValue={client?.dueDay ?? ""} />
          </Field>
          <Field label="Status do contrato">
            <Select name="contractStatus" defaultValue={client?.contractStatus ?? "ativo"}>
              {Object.entries(CONTRACT_STATUS).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Início do contrato">
            <Input name="contractStart" type="date" defaultValue={client?.contractStart ?? ""} />
          </Field>
          <Field label="Renovação">
            <Input name="contractRenewal" type="date" defaultValue={client?.contractRenewal ?? ""} />
          </Field>
        </div>
      </fieldset>

      {(showMeta || showBling) && (
        <fieldset className="rounded-lg border border-border p-4">
          <legend className="px-1 text-xs font-semibold">Integrações</legend>
          <div className="grid gap-4 md:grid-cols-2">
            {showMeta && (
              <Field label="ID da conta de anúncios Meta (act_...)">
                <Input name="metaAdAccountId" defaultValue={client?.metaAdAccountId ?? ""} />
              </Field>
            )}
            {showBling && (
              <Field label="Referência da conta Bling">
                <Input name="blingAccountRef" defaultValue={client?.blingAccountRef ?? ""} />
              </Field>
            )}
          </div>
        </fieldset>
      )}
      {!showMeta && <input type="hidden" name="metaAdAccountId" value={client?.metaAdAccountId ?? ""} />}
      {!showBling && <input type="hidden" name="blingAccountRef" value={client?.blingAccountRef ?? ""} />}

      <Field label="Observações">
        <Textarea name="notes" defaultValue={client?.notes ?? ""} rows={3} />
      </Field>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando…" : submitLabel}
        </Button>
        {state.error && <p className="text-xs text-bad">{state.error}</p>}
        {state.ok && <p className="text-xs text-ok">{state.ok}</p>}
      </div>
    </form>
  );
}
