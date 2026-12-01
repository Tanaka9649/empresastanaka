"use client";

import { useActionState, useEffect, useRef } from "react";
import { Plus } from "lucide-react";
import type { ActionState } from "@/app/actions/clients";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { LEAD_SOURCES, LOST_REASONS } from "@/lib/labels";

type Act = (p: ActionState, fd: FormData) => Promise<ActionState>;
type Stage = { id: number; name: string; isLost: boolean };
export type LeadValues = {
  name?: string;
  companyName?: string | null;
  phone?: string | null;
  email?: string | null;
  city?: string | null;
  source?: string;
  estimatedValue?: number | null;
  stageId?: number | null;
  lostReason?: string | null;
  notes?: string | null;
};

function Msg({ s }: { s: ActionState }) {
  if (s.error) return <p className="text-xs text-bad">{s.error}</p>;
  if (s.ok && s.ok.trim()) return <p className="text-xs text-ok">{s.ok}</p>;
  return null;
}

function LeadFields({ v, stages, showLost }: { v?: LeadValues; stages: Stage[]; showLost?: boolean }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Field label="Nome do contato *">
        <Input name="name" defaultValue={v?.name ?? ""} required />
      </Field>
      <Field label="Empresa / loja / clínica">
        <Input name="companyName" defaultValue={v?.companyName ?? ""} />
      </Field>
      <Field label="WhatsApp / telefone">
        <Input name="phone" defaultValue={v?.phone ?? ""} inputMode="tel" />
      </Field>
      <Field label="E-mail">
        <Input name="email" type="email" defaultValue={v?.email ?? ""} />
      </Field>
      <Field label="Cidade">
        <Input name="city" defaultValue={v?.city ?? ""} />
      </Field>
      <Field label="Origem">
        <Select name="source" defaultValue={v?.source ?? "manual"}>
          {LEAD_SOURCES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Valor estimado (R$/mês)">
        <Input name="estimatedValue" inputMode="decimal" placeholder="0,00" defaultValue={v?.estimatedValue != null ? String(v.estimatedValue).replace(".", ",") : ""} />
      </Field>
      <Field label="Etapa">
        <Select name="stageId" defaultValue={v?.stageId ? String(v.stageId) : ""}>
          {!v?.stageId && <option value="">Primeira etapa</option>}
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </Field>
      {showLost && (
        <Field label="Motivo da perda (se perdido)" className="md:col-span-2">
          <Input name="lostReason" list="lost-reasons" defaultValue={v?.lostReason ?? ""} />
          <datalist id="lost-reasons">
            {LOST_REASONS.map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>
        </Field>
      )}
      <Field label="Observações" className="md:col-span-2">
        <Textarea name="notes" rows={3} defaultValue={v?.notes ?? ""} />
      </Field>
    </div>
  );
}

export function NewLeadForm({ action, stages }: { action: Act; stages: Stage[] }) {
  const [state, formAction, pending] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={formAction} className="space-y-3">
      <LeadFields stages={stages} />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          <Plus className="h-4 w-4" /> {pending ? "Salvando…" : "Adicionar lead"}
        </Button>
        <Msg s={state} />
      </div>
    </form>
  );
}

export function EditLeadForm({ action, v, stages }: { action: Act; v: LeadValues; stages: Stage[] }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-3">
      <LeadFields v={v} stages={stages} showLost />
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Salvando…" : "Salvar lead"}
        </Button>
        <Msg s={state} />
      </div>
    </form>
  );
}

export function StageForm({ action, name, color, submit }: { action: Act; name?: string; color?: string | null; submit: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && !name) ref.current?.reset();
  }, [state, name]);
  return (
    <form ref={ref} action={formAction} className="flex flex-1 flex-wrap items-center gap-2">
      <input type="color" name="color" defaultValue={color ?? "#64748b"} aria-label="Cor da etapa" className="h-8 w-9 cursor-pointer rounded border border-input bg-card p-0.5" />
      <Input name="name" defaultValue={name ?? ""} placeholder="Nome da etapa" required className="h-8 w-48 flex-1" aria-label="Nome da etapa" />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {submit}
      </Button>
      <Msg s={state} />
    </form>
  );
}
