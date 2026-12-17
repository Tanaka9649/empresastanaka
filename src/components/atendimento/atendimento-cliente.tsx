"use client";

import { useEffect, useState } from "react";
import { Bot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PainelClinica } from "./painel-clinica";

/** Aba "Atendimento (IA)" na página do cliente: ativa o atendente e mostra o painel da clínica. */
export function AtendimentoCliente({ empresa, clientId }: { empresa: string; clientId: string }) {
  const [slug, setSlug] = useState<string | null | undefined>(undefined);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => { fetch(`/api/atendimento?empresa=${empresa}&cliente=${clientId}`).then((r) => r.json()).then((j) => j.ok ? setSlug(j.slug) : setErro(j.error)); }, [empresa, clientId]);

  const ativar = async () => {
    const r = await fetch("/api/atendimento", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "criar_clinica", empresa, clientId }) });
    const j = await r.json();
    if (!j.ok) return setErro(j.error);
    setSlug(j.slug);
  };

  if (erro) return <p className="text-[13px] text-red-400">{erro}</p>;
  if (slug === undefined) return <div className="h-32 animate-pulse rounded-xl border border-border bg-card" />;
  if (!slug) return (
    <div className="max-w-lg space-y-3 rounded-xl border border-border bg-card p-5">
      <div className="flex items-center gap-2 font-semibold"><Bot className="h-4 w-4" /> Atendente de IA no WhatsApp</div>
      <p className="text-[13px] text-muted-foreground">Quando chega um lead, a IA chama a pessoa no WhatsApp da clínica, faz as perguntas, agenda pelo grupo e recebe fotos. Ative para configurar e testar com “Simular lead”.</p>
      <Button onClick={ativar}>Ativar Atendimento para este cliente</Button>
    </div>
  );
  return <PainelClinica empresa={empresa} slug={slug} embutido />;
}
