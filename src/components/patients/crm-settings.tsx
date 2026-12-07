"use client";

import { useActionState } from "react";
import type { ActionState } from "@/app/actions/clients";
import { SubmitButton } from "@/components/action-forms";
import { Field, Input, Textarea } from "@/components/ui/form";

type Act = (p: ActionState, fd: FormData) => Promise<ActionState>;

function Status({ s }: { s: ActionState }) {
  if (s.error) return <p className="text-xs text-bad">{s.error}</p>;
  if (s.ok) return <p className="text-xs text-ok">{s.ok}</p>;
  return null;
}

export function DatasetForm({ action, current }: { action: Act; current: string | null }) {
  const [s, a] = useActionState(action, {});
  return (
    <form action={a} className="space-y-2">
      <Field label="ID do conjunto de dados CRM (Meta)">
        <Input name="datasetId" inputMode="numeric" defaultValue={current ?? ""} placeholder="Ex.: 1725519595759932" />
      </Field>
      <div className="flex items-center justify-between gap-2">
        <Status s={s} />
        <SubmitButton size="sm">Salvar</SubmitButton>
      </div>
    </form>
  );
}

export function WaMessageForm({ action, current }: { action: Act; current: string | null }) {
  const [s, a] = useActionState(action, {});
  return (
    <form action={a} className="space-y-2">
      <Field label="Mensagem">
        <Textarea name="message" rows={5} maxLength={1000} defaultValue={current ?? ""} placeholder="Vazio = abre a conversa sem texto" />
      </Field>
      <div className="flex items-center justify-between gap-2">
        <Status s={s} />
        <SubmitButton size="sm">Salvar</SubmitButton>
      </div>
    </form>
  );
}

export function LoginForm({ action, username }: { action: Act; username: string | null }) {
  const [s, a] = useActionState(action, {});
  return (
    <form action={a} className="space-y-2">
      <Field label="Usuário">
        <Input name="username" defaultValue={username ?? ""} autoCapitalize="none" autoComplete="off" required />
      </Field>
      <Field label={username ? "Nova senha (deixe vazio para manter)" : "Senha (mín. 8 caracteres)"}>
        <Input name="password" type="password" autoComplete="new-password" required={!username} minLength={8} />
      </Field>
      <div className="flex items-center justify-between gap-2">
        <Status s={s} />
        <SubmitButton size="sm">{username ? "Atualizar acesso" : "Criar acesso"}</SubmitButton>
      </div>
    </form>
  );
}
