"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MessagesSquare, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

type C = { id: string; slug: string; nome: string; ativo: boolean; whatsappStatus: string };

export function ListaClinicas({ empresa }: { empresa: string }) {
  const [lista, setLista] = useState<C[] | null>(null);
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const router = useRouter();
  useEffect(() => { fetch(`/api/atendimento?empresa=${empresa}`).then((r) => r.json()).then((j) => j.ok ? setLista(j.clinicas) : setErro(j.error)); }, [empresa]);

  const criar = async () => {
    const r = await fetch("/api/atendimento", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "criar_clinica", empresa, nome }) });
    const j = await r.json();
    if (!j.ok) return setErro(j.error);
    router.push(`/${empresa}/atendimento/${j.slug}`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome da clínica" className="h-8 w-64 rounded-md border border-border bg-background px-2 text-[13px] outline-none focus:border-foreground/40" />
        <Button size="sm" onClick={criar} disabled={!nome.trim()}><Plus className="mr-1 h-3.5 w-3.5" /> Nova clínica</Button>
      </div>
      {erro && <p className="text-[12px] text-red-400">{erro}</p>}
      {!lista ? <div className="h-24 animate-pulse rounded-xl border border-border bg-card" /> : !lista.length ? (
        <p className="text-[13px] text-muted-foreground">Nenhuma clínica ainda. Crie a primeira acima.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {lista.map((c) => (
            <Link key={c.id} href={`/${empresa}/atendimento/${c.slug}`} className="rounded-xl border border-border bg-card p-4 transition hover:border-foreground/30">
              <div className="flex items-center gap-2 text-[14px] font-semibold"><MessagesSquare className="h-4 w-4" /> {c.nome}</div>
              <div className="mt-2 flex gap-3 text-[12px] text-muted-foreground">
                <span className={c.whatsappStatus === "conectado" ? "text-emerald-400" : ""}>WhatsApp: {c.whatsappStatus === "conectado" ? "conectado" : c.whatsappStatus === "aguardando_qr" ? "aguardando QR" : "desconectado"}</span>
                <span className={c.ativo ? "text-emerald-400" : ""}>IA {c.ativo ? "ligada" : "desligada"}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
