"use client";

import { useActionState } from "react";
import { Save } from "lucide-react";
import type { ActionState } from "@/app/actions/clients";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import type { DeckContent } from "@/lib/deck";

function Section({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-semibold text-brand-foreground">{n}</span>
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

export function DeckEditor({ action, d, live }: { action: (p: ActionState, fd: FormData) => Promise<ActionState>; d: DeckContent; live: { ativos: number; finalizados: number } }) {
  const [state, formAction, pending] = useActionState(action, {});
  const plans = [0, 1, 2].map((i) => d.proposal.plans[i]);
  return (
    <form action={formAction} className="space-y-4">
      <Section n={1} title="Capa" hint="Logo da empresa + posicionamento. O nome do prospect você coloca na hora de apresentar.">
        <Field label="Posicionamento *">
          <Input name="positioning" defaultValue={d.positioning} required />
        </Field>
        <Field label="Frase de apoio">
          <Input name="coverSubtitle" defaultValue={d.coverSubtitle} />
        </Field>
      </Section>

      <Section n={2} title="Quem somos & método de trabalho">
        <Field label="Título do slide">
          <Input name="aboutTitle" defaultValue={d.about.title} />
        </Field>
        <Field label="Texto de apresentação">
          <Textarea name="aboutText" rows={3} defaultValue={d.about.text} />
        </Field>
        <Field label="Etapas do método — uma por linha, no formato: Título | descrição (até 6)">
          <Textarea name="method" rows={5} defaultValue={d.about.method.map((m) => `${m.title} | ${m.text}`).join("\n")} />
        </Field>
      </Section>

      <Section n={3} title="Números, cases & prova social">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="showLive" defaultChecked={d.numbers.showLive} className="h-4 w-4 accent-[var(--brand)]" />
          Mostrar números reais da plataforma ({live.ativos} clientes ativos · {live.finalizados} serviços finalizados)
        </label>
        <Field label="Título do slide">
          <Input name="numbersTitle" defaultValue={d.numbers.title} />
        </Field>
        <Field label="Destaques — um por linha: valor | descrição (ex.: +75 | empresas atendidas)">
          <Textarea name="highlights" rows={3} defaultValue={d.numbers.highlights.map((h) => `${h.value} | ${h.label}`).join("\n")} />
        </Field>
        <Field label="Cases — um por linha: cliente ou título | resultado | detalhe (até 3)">
          <Textarea
            name="cases"
            rows={3}
            defaultValue={d.numbers.cases.map((c) => `${c.title} | ${c.result} | ${c.description}`).join("\n")}
            placeholder="Clínica X | 32 consultas no 1º mês | Campanha de rinoplastia em Ribeirão Preto"
          />
        </Field>
      </Section>

      <Section n={4} title="Escopo, diferenciais & entregáveis" hint="Uma linha por item.">
        <Field label="Título do slide">
          <Input name="scopeTitle" defaultValue={d.scope.title} />
        </Field>
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="O que fazemos">
            <Textarea name="scopeItems" rows={6} defaultValue={d.scope.items.join("\n")} />
          </Field>
          <Field label="Diferenciais">
            <Textarea name="differentials" rows={6} defaultValue={d.scope.differentials.join("\n")} />
          </Field>
          <Field label="Entregáveis">
            <Textarea name="deliverables" rows={6} defaultValue={d.scope.deliverables.join("\n")} />
          </Field>
        </div>
      </Section>

      <Section n={5} title="Proposta comercial & próximos passos" hint="Este é o padrão. Na reunião dá para ajustar valores antes de exportar o PDF.">
        <Field label="Título do slide">
          <Input name="proposalTitle" defaultValue={d.proposal.title} />
        </Field>
        <div className="grid gap-3 md:grid-cols-3">
          {plans.map((p, i) => (
            <div key={i} className="space-y-2 rounded-md border border-border p-3">
              <Field label={`Plano ${i + 1}${i > 0 ? " (opcional)" : ""}`}>
                <Input name={`plan${i}Name`} defaultValue={p?.name ?? ""} placeholder="Nome do plano" />
              </Field>
              <div className="grid grid-cols-[1fr_80px] gap-2">
                <Field label="Valor">
                  <Input name={`plan${i}Price`} defaultValue={p?.price ?? ""} placeholder="R$ 2.500" />
                </Field>
                <Field label="Período">
                  <Input name={`plan${i}Period`} defaultValue={p?.period ?? ""} placeholder="/mês" />
                </Field>
              </div>
              <Field label="Itens">
                <Textarea name={`plan${i}Items`} rows={4} defaultValue={p?.items.join("\n") ?? ""} />
              </Field>
            </div>
          ))}
        </div>
        <Field label="Condições (forma de pagamento, fidelidade, investimento em mídia…)">
          <Textarea name="conditions" rows={2} defaultValue={d.proposal.conditions} />
        </Field>
        <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
          <Field label="Próximos passos (um por linha)">
            <Textarea name="nextSteps" rows={3} defaultValue={d.proposal.nextSteps.join("\n")} />
          </Field>
          <Field label="Validade da proposta">
            <Input name="validity" defaultValue={d.proposal.validity} />
          </Field>
        </div>
        <div className="grid gap-3 md:grid-cols-4">
          <Field label="Contato — nome">
            <Input name="contactName" defaultValue={d.contact.name} />
          </Field>
          <Field label="WhatsApp">
            <Input name="contactPhone" defaultValue={d.contact.phone} />
          </Field>
          <Field label="E-mail">
            <Input name="contactEmail" defaultValue={d.contact.email} />
          </Field>
          <Field label="Site / Instagram">
            <Input name="contactSite" defaultValue={d.contact.site} />
          </Field>
        </div>
      </Section>

      <div className="sticky bottom-4 z-10 flex items-center gap-3 rounded-lg border border-border bg-card/95 p-3 shadow-lg backdrop-blur">
        <Button type="submit" disabled={pending}>
          <Save className="h-4 w-4" /> {pending ? "Salvando…" : "Salvar texto base"}
        </Button>
        {state.error && <p className="text-xs text-bad">{state.error}</p>}
        {state.ok && <p className="text-xs text-ok">{state.ok}</p>}
      </div>
    </form>
  );
}
