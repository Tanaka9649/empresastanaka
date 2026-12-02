"use client";

import { useActionState, useState, useTransition } from "react";
import { Loader2, Plus, Save, Sparkles } from "lucide-react";
import type { ActionState } from "@/app/actions/clients";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";

const PRESETS = [
  { id: "mes_anterior", label: "Mês anterior" },
  { id: "mes", label: "Este mês (até hoje)" },
  { id: "30d", label: "Últimos 30 dias" },
  { id: "7d", label: "Últimos 7 dias" },
  { id: "90d", label: "Últimos 90 dias" },
  { id: "custom", label: "Datas específicas" },
];

export function NewResultsDeckForm({ action }: { action: (p: ActionState, fd: FormData) => Promise<ActionState> }) {
  const [state, formAction, pending] = useActionState(action, {});
  const [preset, setPreset] = useState("mes_anterior");
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3">
      <Field label="Período do relatório" className="w-56">
        <Select name="periodo" value={preset} onChange={(e) => setPreset(e.target.value)}>
          {PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </Select>
      </Field>
      {preset === "custom" && (
        <>
          <Field label="De" className="w-40">
            <Input type="date" name="de" required />
          </Field>
          <Field label="Até" className="w-40">
            <Input type="date" name="ate" required />
          </Field>
        </>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Nova apresentação
      </Button>
      {state.error && <p className="w-full text-xs text-bad">{state.error}</p>}
    </form>
  );
}

type SlideOpt = { id: string; label: string; on: boolean; locked?: boolean };

export function ResultsDeckEditor({
  action,
  title,
  summary,
  highlights,
  attention,
  nextSteps,
  slides,
  autoText,
}: {
  action: (p: ActionState, fd: FormData) => Promise<ActionState>;
  title: string;
  summary: string;
  highlights: string[];
  attention: string[];
  nextSteps: string[];
  slides: SlideOpt[];
  autoText: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [sumKey, setSumKey] = useState(0);
  const [sumValue, setSumValue] = useState(summary);
  return (
    <form action={formAction} className="space-y-4">
      <Field label="Título da capa">
        <Input name="title" defaultValue={title} maxLength={120} />
      </Field>
      <Field label="Resumo executivo">
        <Textarea key={sumKey} name="summary" rows={5} defaultValue={sumValue} placeholder="Escreva ou gere com IA" />
      </Field>
      <button
        type="button"
        className="-mt-2 text-xs text-brand hover:underline"
        onClick={() => {
          setSumValue(autoText);
          setSumKey((k) => k + 1);
        }}
      >
        Usar resumo automático com os números do período
      </button>
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Destaques (um por linha)">
          <Textarea name="highlights" rows={6} defaultValue={highlights.join("\n")} />
        </Field>
        <Field label="Pontos de atenção (um por linha)">
          <Textarea name="attention" rows={6} defaultValue={attention.join("\n")} />
        </Field>
        <Field label="Próximos passos (um por linha)">
          <Textarea name="nextSteps" rows={6} defaultValue={nextSteps.join("\n")} />
        </Field>
      </div>
      <fieldset>
        <legend className="mb-2 text-xs font-medium text-muted-foreground">Slides que entram na apresentação</legend>
        <div className="flex flex-wrap gap-2">
          {slides.map((s) => (
            <label key={s.id} className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-1.5 text-xs has-[:checked]:border-brand/50 has-[:checked]:bg-brand-soft">
              <input type="checkbox" name={`slide_${s.id}`} defaultChecked={s.on} disabled={s.locked} className="accent-[var(--brand)]" />
              {s.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Salvar
        </Button>
        {state.ok && <span className="text-xs text-ok">{state.ok}</span>}
        {state.error && <span className="text-xs text-bad">{state.error}</span>}
      </div>
    </form>
  );
}

export function DiagnosisButton({ action, label = "Gerar Diagnóstico com IA" }: { action: () => Promise<ActionState>; label?: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<ActionState>({});
  return (
    <div className="space-y-1.5">
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setMsg({});
            setMsg(await action());
          })
        }
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-brand" />}
        {pending ? "Enviando ao agente…" : label}
      </Button>
      {msg.ok && <p className="max-w-xs text-xs text-ok">{msg.ok}</p>}
      {msg.error && <p className="max-w-xs text-xs text-bad">{msg.error}</p>}
    </div>
  );
}
