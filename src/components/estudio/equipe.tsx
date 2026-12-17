"use client";

import { useEffect, useState } from "react";
import { Users } from "lucide-react";

type M = { id: string; nome: string; email: string; papel: "ver" | "editar" | "aprovar"; area?: "estudio" | "marketing"; ativo: boolean; ultimo_login: string | null };
const AREAS: [NonNullable<M["area"]>, string][] = [["estudio", "Acesso: só Estúdio"], ["marketing", "Acesso: Marketing (sem dados das empresas)"]];
const PAPEIS: [M["papel"], string][] = [["ver", "Só ver"], ["editar", "Montar e editar fluxos"], ["aprovar", "Editar, aprovar e publicar"]];
const inp = "h-8 rounded-md border border-border bg-background px-2 text-[12px] outline-none focus:border-[#39ff14]";

export function EquipeEstudio() {
  const [lista, setLista] = useState<M[] | null>(null);
  const [f, setF] = useState({ email: "", senha: "", papel: "ver" as M["papel"], area: "estudio" as NonNullable<M["area"]> });
  const [msg, setMsg] = useState<string | null>(null);

  const chamar = async (body: Record<string, unknown>, ok: string) => {
    const r = await fetch("/api/esteira/equipe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) { setMsg(j.error ?? "Erro"); return false; }
    setLista(j.equipe); setMsg(ok); return true;
  };
  useEffect(() => { fetch("/api/esteira/equipe").then((r) => r.json()).then((j) => j.ok && setLista(j.equipe)); }, []);
  if (!lista) return null;

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold"><Users className="h-4 w-4" /> Equipe do Estúdio</div>
      <p className="mb-3 text-[12px] text-muted-foreground">Quem você cadastrar aqui entra pelo mesmo login do Farol (e-mail e senha). "Só Estúdio" vê apenas o Estúdio de vídeo; "Marketing" vê Estúdio, Vídeos, Landing Tangent e Conexões, sem o Hub, as empresas da base e as configurações. Mudança de acesso vale no próximo login da pessoa.</p>
      <div className="mb-3 flex flex-wrap gap-2">
        <input className={inp} placeholder="e-mail" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <input className={inp} type="password" placeholder="senha (mín. 10)" value={f.senha} onChange={(e) => setF({ ...f, senha: e.target.value })} />
        <select className={inp} value={f.papel} onChange={(e) => setF({ ...f, papel: e.target.value as M["papel"] })}>{PAPEIS.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select>
        <select className={inp} value={f.area} onChange={(e) => setF({ ...f, area: e.target.value as NonNullable<M["area"]> })}>{AREAS.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select>
        <button className="h-8 rounded-md bg-[#39ff14] px-3 text-[12px] font-semibold text-black" onClick={async () => { if (await chamar({ acao: "criar", ...f }, "Acesso criado.")) setF({ email: "", senha: "", papel: "ver", area: "estudio" }); }}>Criar acesso</button>
      </div>
      {msg && <p className="mb-2 text-[12px] text-muted-foreground">{msg}</p>}
      <div className="divide-y divide-border">
        {lista.map((m) => (
          <div key={m.id} className="flex flex-wrap items-center gap-2 py-2 text-[12px]">
            <span className={`min-w-[200px] ${m.ativo ? "" : "line-through opacity-50"}`}>{m.email}</span>
            <select className={inp} value={m.papel} onChange={(e) => chamar({ acao: "atualizar", id: m.id, papel: e.target.value }, "Permissão alterada.")}>{PAPEIS.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select>
            <select className={inp} value={m.area ?? "estudio"} onChange={(e) => chamar({ acao: "atualizar", id: m.id, area: e.target.value }, "Acesso alterado. Vale no próximo login da pessoa.")}>{AREAS.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select>
            <button className="text-muted-foreground hover:text-foreground" onClick={() => { const s = window.prompt("Nova senha (mín. 10 caracteres)"); if (s) chamar({ acao: "atualizar", id: m.id, senha: s }, "Senha trocada."); }}>trocar senha</button>
            <button className="text-muted-foreground hover:text-foreground" onClick={() => chamar({ acao: "atualizar", id: m.id, ativo: !m.ativo }, m.ativo ? "Acesso bloqueado." : "Acesso liberado.")}>{m.ativo ? "bloquear" : "liberar"}</button>
            <span className="ml-auto text-muted-foreground">{m.ultimo_login ? `último acesso ${new Date(m.ultimo_login).toLocaleString("pt-BR")}` : "nunca entrou"}</span>
          </div>
        ))}
        {!lista.length && <p className="py-2 text-[12px] text-muted-foreground">Ninguém cadastrado ainda.</p>}
      </div>
    </div>
  );
}
