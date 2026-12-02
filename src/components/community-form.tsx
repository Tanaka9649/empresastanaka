"use client";

import { useActionState, useEffect, useRef } from "react";
import type { ActionState } from "@/app/actions/clients";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { COMMUNITY_KINDS } from "@/lib/labels";


export function CommunityForm({
  action,
  v,
  submit,
}: {
  action: (p: ActionState, fd: FormData) => Promise<ActionState>;
  v?: { kind: string; title: string; description: string | null; scheduledFor: string | null; status: string; link: string | null };
  submit: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && !v) ref.current?.reset();
  }, [state, v]);
  return (
    <form ref={ref} action={formAction} className="grid gap-3 md:grid-cols-6">
      <Field label="Tipo" className="md:col-span-1">
        <Select name="kind" defaultValue={v?.kind ?? "aula"}>
          {COMMUNITY_KINDS.map((k) => (
            <option key={k.id} value={k.id}>
              {k.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Título *" className="md:col-span-3">
        <Input name="title" defaultValue={v?.title ?? ""} required />
      </Field>
      <Field label="Data prevista" className="md:col-span-1">
        <Input name="scheduledFor" type="date" defaultValue={v?.scheduledFor ?? ""} />
      </Field>
      <Field label="Situação" className="md:col-span-1">
        <Select name="status" defaultValue={v?.status ?? "planejado"}>
          <option value="planejado">Planejado</option>
          <option value="em_producao">Em produção</option>
          <option value="publicado">Publicado</option>
        </Select>
      </Field>
      <Field label="Descrição" className="md:col-span-4">
        <Textarea name="description" rows={2} defaultValue={v?.description ?? ""} />
      </Field>
      <Field label="Link (aula, live, post)" className="md:col-span-2">
        <Input name="link" type="url" defaultValue={v?.link ?? ""} placeholder="https://" />
      </Field>
      <div className="flex items-center gap-3 md:col-span-6">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Salvando…" : submit}
        </Button>
        {state.error && <p className="text-xs text-bad">{state.error}</p>}
        {state.ok && <p className="text-xs text-ok">{state.ok}</p>}
      </div>
    </form>
  );
}
