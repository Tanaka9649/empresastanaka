"use client";

import { useActionState, useEffect, useRef } from "react";
import { Plus } from "lucide-react";
import type { ActionState } from "@/app/actions/clients";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { DOC_CATEGORIES } from "@/lib/labels";

export function DocForm({
  action,
  clients,
  defaultClient,
  lockClient,
}: {
  action: (p: ActionState, fd: FormData) => Promise<ActionState>;
  clients: { id: string; name: string }[];
  defaultClient?: string;
  lockClient?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={formAction} className="grid gap-3 md:grid-cols-2">
      {lockClient ? (
        <input type="hidden" name="clientId" value={defaultClient ?? ""} />
      ) : (
        <Field label="Cliente">
          <Select name="clientId" defaultValue={defaultClient ?? ""}>
            <option value="">— Geral da empresa —</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Field label="Categoria">
        <Select name="category" defaultValue="drive">
          {DOC_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Título *" className={lockClient ? "" : "md:col-span-2"}>
        <Input name="title" required placeholder="Ex.: Contrato 2026, Briefing inicial, Acessos Shopee" />
      </Field>
      <Field label="Link (Google Drive, Docs, Sheets…)" className="md:col-span-2">
        <Input name="url" type="url" placeholder="https://drive.google.com/…" />
      </Field>
      <Field label="Anotação" className="md:col-span-2">
        <Textarea
          name="notes"
          rows={2}
          placeholder="Observações. Para acessos, prefira guardar a senha num gerenciador e colocar aqui só onde ela está."
        />
      </Field>
      <div className="flex items-center gap-3 md:col-span-2">
        <Button type="submit" disabled={pending}>
          <Plus className="h-4 w-4" /> {pending ? "Salvando…" : "Salvar documento"}
        </Button>
        {state.error && <p className="text-xs text-bad">{state.error}</p>}
        {state.ok && <p className="text-xs text-ok">{state.ok}</p>}
      </div>
    </form>
  );
}
