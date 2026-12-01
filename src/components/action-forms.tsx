"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/app/actions/clients";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { currentMonth, todayISO } from "@/lib/format";

/** Botão de envio que pede confirmação antes (para excluir) */
export function ConfirmSubmit({ message, children, variant = "ghost", size = "sm", className }: {
  message: string;
  children: React.ReactNode;
  variant?: "ghost" | "danger" | "outline";
  size?: "sm" | "md" | "icon";
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant={variant}
      size={size}
      className={className}
      disabled={pending}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </Button>
  );
}

export function SubmitButton({ children, variant = "primary", size = "md", className }: {
  children: React.ReactNode;
  variant?: "primary" | "ghost" | "outline" | "secondary";
  size?: "sm" | "md" | "icon";
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} size={size} className={className} disabled={pending}>
      {pending ? "…" : children}
    </Button>
  );
}

export function PaymentForm({ action, defaultAmount }: { action: (p: ActionState, fd: FormData) => Promise<ActionState>; defaultAmount?: number }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-3 md:grid-cols-6">
      <Field label="Tipo" className="md:col-span-1">
        <Select name="kind" defaultValue="mensalidade">
          <option value="mensalidade">Mensalidade</option>
          <option value="avulso">Serviço avulso</option>
          <option value="setup">Setup</option>
          <option value="outro">Outro</option>
        </Select>
      </Field>
      <Field label="Valor R$" className="md:col-span-1">
        <Input name="amount" inputMode="decimal" required defaultValue={defaultAmount ? String(defaultAmount).replace(".", ",") : ""} placeholder="0,00" />
      </Field>
      <Field label="Descrição" className="md:col-span-2">
        <Input name="description" placeholder="Ex.: Mensalidade dezembro" />
      </Field>
      <Field label="Mês de referência" className="md:col-span-1">
        <Input name="referenceMonth" type="month" defaultValue={currentMonth()} />
      </Field>
      <Field label="Vencimento" className="md:col-span-1">
        <Input name="dueDate" type="date" />
      </Field>
      <Field label="Situação" className="md:col-span-1">
        <Select name="status" defaultValue="pendente">
          <option value="pendente">Pendente</option>
          <option value="pago">Pago</option>
        </Select>
      </Field>
      <Field label="Pago em (se pago)" className="md:col-span-1">
        <Input name="paidAt" type="date" defaultValue={todayISO()} />
      </Field>
      <div className="flex items-end gap-3 md:col-span-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando…" : "Registrar lançamento"}
        </Button>
        {state.error && <p className="text-xs text-bad">{state.error}</p>}
        {state.ok && <p className="text-xs text-ok">{state.ok}</p>}
      </div>
    </form>
  );
}

export function HealthOverrideForm({ action, current, reason }: {
  action: (p: ActionState, fd: FormData) => Promise<ActionState>;
  current?: string | null;
  reason?: string | null;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-3">
      <Field label="Status manual">
        <Select name="status" defaultValue={current ?? "amarelo"}>
          <option value="verde">Verde — saudável</option>
          <option value="amarelo">Amarelo — atenção</option>
          <option value="vermelho">Vermelho — crítico</option>
        </Select>
      </Field>
      <Field label="Justificativa">
        <Textarea name="reason" rows={2} defaultValue={reason ?? ""} placeholder="Ex.: cliente pediu pausa nas campanhas até janeiro" required />
      </Field>
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Salvando…" : "Aplicar ajuste"}
        </Button>
        {state.error && <p className="text-xs text-bad">{state.error}</p>}
        {state.ok && <p className="text-xs text-ok">{state.ok}</p>}
      </div>
    </form>
  );
}
