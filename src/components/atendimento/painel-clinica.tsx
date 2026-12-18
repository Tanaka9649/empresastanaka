"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Bot, FlaskConical, Pause, Play, Plus, QrCode, Save, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { STATUS_LEAD, type ConfigClinica, type Pergunta } from "@/lib/atendimento/config";

type Clinica = {
  id: string; slug: string; nome: string; ativo: boolean; whatsappNumero: string | null; whatsappStatus: string; whatsappVistoEm: string | null;
  grupoClinica: string | null; grupoControle: string | null; config: ConfigClinica; qr: string | null;
};
type Lead = {
  id: string; nome: string; telefone: string; cidade: string | null; procedimento: string | null; status: string; iaPausada: boolean; pausadoPor: string | null;
  teste: boolean; origem: string; agendadoPara: string | null; createdAt: string; ultimaMsgEm: string | null; erro: string | null;
};
type Msg = { id: string; direcao: string; autor: string; texto: string | null; midiaUrl: string | null; createdAt: string };
type Painel = { leads: number; contatados: number; responderam: number; agendados: number; semana: number };

const inp = "h-8 w-full rounded-md border border-border bg-background px-2 text-[13px] outline-none focus:border-foreground/40";
const area = "w-full rounded-md border border-border bg-background px-2 py-1.5 text-[13px] outline-none focus:border-foreground/40";
const lbl = "mb-1 block text-[12px] font-medium text-muted-foreground";
const fmtTel = (t: string) => t.replace(/^55(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3");
const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export function PainelClinica({ empresa, slug, embutido }: { empresa: string; slug: string; embutido?: boolean }) {
  const [c, setC] = useState<Clinica | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [num, setNum] = useState<Painel | null>(null);
  const [aba, setAba] = useState<"conversas" | "config" | "conexao">("conversas");
  const [leadSel, setLeadSel] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [aviso, setAviso] = useState<{ ok: boolean; t: string } | null>(null);
  const [simular, setSimular] = useState(false);
  const [fila, setFila] = useState(0);
  const [motor, setMotor] = useState<{ temToken: boolean; ultimoSinal: string | null } | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const r = await fetch(`/api/atendimento?empresa=${empresa}&clinica=${slug}${leadSel ? `&lead=${leadSel}` : ""}`, { cache: "no-store" });
    const j = await r.json();
    if (!j.ok) return setAviso({ ok: false, t: j.error });
    setC((ant) => (ant && aba === "config" ? { ...j.clinica, config: ant.config, grupoClinica: ant.grupoClinica, grupoControle: ant.grupoControle, nome: ant.nome } : j.clinica));
    setLeads(j.leads); setNum(j.painel); setMsgs(j.mensagens); setFila(j.fila ?? 0); setMotor(j.motor ?? null);
  }, [empresa, slug, leadSel, aba]);
  useEffect(() => { carregar(); const t = setInterval(carregar, 10_000); return () => clearInterval(t); }, [carregar]);

  const acao = async (nome: string, body: Record<string, unknown> = {}, ok?: string) => {
    const r = await fetch("/api/atendimento", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: nome, empresa, id: c?.id, ...body }) });
    const j = await r.json();
    setAviso(j.ok ? (ok ? { ok: true, t: ok } : null) : { ok: false, t: j.error });
    if (j.ok) await carregar();
    return j;
  };

  if (!c) return <div className="h-40 animate-pulse rounded-xl border border-border bg-card" />;
  const lead = leads.find((l) => l.id === leadSel);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        {!embutido && <Link href={`/${empresa}/atendimento`} className="text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /></Link>}
        {embutido ? <h2 className="text-[15px] font-semibold">Atendente de IA no WhatsApp</h2> : <h1 className="text-xl font-semibold">{c.nome}</h1>}
        <span className={`rounded-full border px-2 py-0.5 text-[11px] ${c.whatsappStatus === "conectado" ? "border-emerald-800 text-emerald-400" : "border-border text-muted-foreground"}`}>
          WhatsApp {c.whatsappStatus === "conectado" ? "conectado" : c.whatsappStatus === "aguardando_qr" ? "aguardando QR" : "desconectado"}
        </span>
        <button onClick={() => acao("salvar", { ativo: !c.ativo }, c.ativo ? "IA desligada." : "IA ligada para leads novos.")}
          className={`flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] ${c.ativo ? "border-emerald-800 text-emerald-400" : "border-border text-muted-foreground"}`}>
          <Bot className="h-3 w-3" /> IA {c.ativo ? "ligada" : "desligada"}
        </button>
        <Button size="sm" className="ml-auto" onClick={() => setSimular(true)}><FlaskConical className="mr-1 h-3.5 w-3.5" /> Simular lead</Button>
      </div>
      {aviso && <p className={`text-[12px] ${aviso.ok ? "text-emerald-400" : "text-red-400"}`}>{aviso.t}</p>}

      {num && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {([["Leads", num.leads], ["Contatados", num.contatados], ["Responderam", num.responderam], ["Agendados", num.agendados], ["Últimos 7 dias", num.semana]] as const).map(([t, v]) => (
            <div key={t} className="rounded-xl border border-border bg-card p-3"><div className="text-[11px] text-muted-foreground">{t}</div><div className="text-xl font-semibold">{v}</div></div>
          ))}
        </div>
      )}
      <p className="-mt-2 text-[11px] text-muted-foreground">Leads simulados não entram nos números.</p>

      <div className="flex gap-1 border-b border-border">
        {([["conversas", "Conversas"], ["config", "Configuração"], ["conexao", "Conexão"]] as const).map(([k, t]) => (
          <button key={k} onClick={() => setAba(k)} className={`px-3 py-2 text-[13px] ${aba === k ? "border-b-2 border-foreground text-foreground" : "text-muted-foreground"}`}>{t}</button>
        ))}
      </div>

      {aba === "conversas" && (
        <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
          <div className="max-h-[560px] space-y-1.5 overflow-y-auto">
            {!leads.length && <p className="text-[13px] text-muted-foreground">Nenhum lead ainda. Use “Simular lead” para testar.</p>}
            {leads.map((l) => (
              <button key={l.id} onClick={() => setLeadSel(l.id)} className={`w-full rounded-lg border px-3 py-2 text-left ${leadSel === l.id ? "border-foreground/40 bg-white/[0.04]" : "border-border hover:border-foreground/20"}`}>
                <div className="flex items-center gap-2 text-[13px] font-medium">{l.nome}{l.teste && <span className="rounded bg-amber-900/40 px-1 text-[10px] text-amber-300">teste</span>}{l.iaPausada && <span className="rounded bg-zinc-700 px-1 text-[10px]">IA pausada</span>}</div>
                <div className="text-[11px] text-muted-foreground">{fmtTel(l.telefone)} · {STATUS_LEAD[l.status] ?? l.status} · {new Date(l.createdAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</div>
              </button>
            ))}
          </div>
          <div className="rounded-xl border border-border bg-card">
            {!lead ? <p className="p-4 text-[13px] text-muted-foreground">Escolha um lead para ver a conversa.</p> : (
              <>
                <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
                  <div>
                    <div className="text-[14px] font-semibold">{lead.nome}</div>
                    <div className="text-[11px] text-muted-foreground">{fmtTel(lead.telefone)}{lead.cidade ? ` · ${lead.cidade}` : ""}{lead.procedimento ? ` · ${lead.procedimento}` : ""}{lead.agendadoPara ? ` · agendado: ${lead.agendadoPara}` : ""}</div>
                  </div>
                  <div className="ml-auto flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => acao(lead.iaPausada ? "retomar" : "pausar", { lead: lead.id })}>
                      {lead.iaPausada ? <><Play className="mr-1 h-3.5 w-3.5" /> Retomar IA</> : <><Pause className="mr-1 h-3.5 w-3.5" /> Pausar IA</>}
                    </Button>
                    {lead.teste && <Button size="sm" variant="outline" onClick={async () => { if (confirm("Excluir este lead de teste?")) { await acao("excluir_teste", { lead: lead.id }); setLeadSel(null); } }}><Trash2 className="h-3.5 w-3.5" /></Button>}
                  </div>
                </div>
                {lead.erro && <p className="border-b border-border px-3 py-2 text-[12px] text-red-400">Erro: {lead.erro}</p>}
                <div className="max-h-[480px] space-y-2 overflow-y-auto p-3">
                  {msgs.map((m) => (
                    <div key={m.id} className={`flex ${m.direcao === "saida" ? "justify-end" : m.direcao === "sistema" || m.direcao === "grupo" ? "justify-center" : "justify-start"}`}>
                      <div className={`max-w-[80%] whitespace-pre-wrap rounded-lg px-3 py-1.5 text-[13px] ${m.direcao === "saida" ? "bg-emerald-900/40" : m.direcao === "entrada" ? "bg-white/[0.06]" : "bg-transparent text-[11px] text-muted-foreground"}`}>
                        {m.direcao === "grupo" && <span className="font-medium">No grupo: </span>}
                        {m.texto}
                        {m.midiaUrl && <a href={m.midiaUrl} target="_blank" rel="noreferrer" className="block text-[11px] underline">ver foto</a>}
                        <div className="mt-0.5 text-right text-[10px] opacity-50">{m.autor} · {new Date(m.createdAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {aba === "config" && <Configuracao c={c} setC={setC} salvar={() => acao("salvar", { nome: c.nome, grupoClinica: c.grupoClinica, grupoControle: c.grupoControle, config: c.config }, "Configuração salva.")} />}

      {aba === "conexao" && (
        <div className="max-w-xl space-y-4 rounded-xl border border-border bg-card p-4">
          <p className="text-[13px] text-muted-foreground">O WhatsApp da clínica é conectado por QR code, como no WhatsApp Web. O bot só fala com quem chegou como lead (formulário ou simulação). Nenhuma outra conversa é respondida.</p>
          <div className="text-[13px]">
            Status: <b>{c.whatsappStatus === "conectado" ? "conectado" : c.whatsappStatus === "aguardando_qr" ? "aguardando a leitura do QR" : "desconectado"}</b>
            {c.whatsappNumero && <> · número {fmtTel(c.whatsappNumero)}</>}
            {c.whatsappVistoEm && <> · último sinal {new Date(c.whatsappVistoEm).toLocaleString("pt-BR")}</>}
          </div>
          {c.whatsappStatus === "aguardando_qr" && (c.qr
            ? <div className="space-y-2"><img src={c.qr} alt="QR code do WhatsApp" className="h-64 w-64 rounded-lg bg-white p-2" /><p className="text-[12px] text-muted-foreground">No celular da clínica: WhatsApp → Aparelhos conectados → Conectar aparelho.</p></div>
            : <p className="text-[12px] text-amber-400">Gerando o QR code no servidor… aparece aqui em até 20 segundos.</p>)}
          <div className="rounded-lg border border-border p-3 text-[12px]">
            <div className="font-medium">Motor do WhatsApp (VPS)</div>
            <div className="text-muted-foreground">
              {!motor?.temToken ? "Ainda não instalado." : motor.ultimoSinal && Date.now() - new Date(motor.ultimoSinal).getTime() < 120_000 ? `Ligado · último sinal ${new Date(motor.ultimoSinal).toLocaleTimeString("pt-BR")}` : `Sem sinal${motor.ultimoSinal ? ` desde ${new Date(motor.ultimoSinal).toLocaleString("pt-BR")}` : ""}.`}
              {fila > 0 && ` · ${fila} mensagem(ns) na fila`}
            </div>
            {token ? (
              <div className="mt-2 space-y-1"><p className="text-amber-400">Copie agora, ele não aparece de novo. Cole na VPS quando o Claude do navegador pedir (não mande no chat):</p>
                <code className="block break-all rounded bg-background p-2">{token}</code></div>
            ) : !motor?.temToken || !motor.ultimoSinal ? <Button size="sm" variant="outline" className="mt-2" onClick={async () => { const j = await acao("token_motor"); if (j.ok) setToken(j.token); }}>Gerar token do motor</Button> : null}
          </div>
          <div className="flex gap-2">
            {c.whatsappStatus !== "conectado" && <Button size="sm" onClick={() => acao("conectar", {}, "Pedido de conexão enviado.")}><QrCode className="mr-1 h-3.5 w-3.5" /> Gerar QR code</Button>}
            {c.whatsappStatus !== "desconectado" && <Button size="sm" variant="outline" onClick={() => confirm("Desconectar o WhatsApp desta clínica?") && acao("desconectar", {}, "Desconexão pedida.")}>Desconectar</Button>}
          </div>
        </div>
      )}

      {simular && <Simular c={c} fechar={() => setSimular(false)} criar={async (d) => { const j = await acao("simular_lead", d, "Lead simulado criado."); if (j.ok) { setSimular(false); setAba("conversas"); setLeadSel(j.lead); } }} />}
    </div>
  );
}

function Configuracao({ c, setC, salvar }: { c: Clinica; setC: (f: (x: Clinica | null) => Clinica | null) => void; salvar: () => void }) {
  const cfg = c.config;
  const set = (p: Partial<ConfigClinica>) => setC((x) => (x ? { ...x, config: { ...x.config, ...p } } : x));
  const setP = (i: number, p: Partial<Pergunta>) => set({ perguntas: cfg.perguntas.map((q, j) => (j === i ? { ...q, ...p } : q)) });
  return (
    <div className="max-w-3xl space-y-5">
      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <h3 className="text-[14px] font-semibold">Clínica e grupos</h3>
        <label className="block"><span className={lbl}>Nome</span><input className={inp} value={c.nome} onChange={(e) => setC((x) => (x ? { ...x, nome: e.target.value } : x))} /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className={lbl}>Grupo da clínica (nome exato no WhatsApp)</span><input className={inp} value={c.grupoClinica ?? ""} onChange={(e) => setC((x) => (x ? { ...x, grupoClinica: e.target.value } : x))} placeholder="teste estética" /></label>
          <label className="block"><span className={lbl}>Grupo de controle (o seu)</span><input className={inp} value={c.grupoControle ?? ""} onChange={(e) => setC((x) => (x ? { ...x, grupoControle: e.target.value } : x))} placeholder="pode ser o mesmo no teste" /></label>
        </div>
      </section>

      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <h3 className="text-[14px] font-semibold">Primeiro contato</h3>
        <label className="block"><span className={lbl}>Mensagem inicial — use {"{nome}"}, {"{clinica}"}, {"{procedimento}"}, {"{cidade}"}</span>
          <textarea className={area} rows={5} value={cfg.mensagemInicial} onChange={(e) => set({ mensagemInicial: e.target.value })} /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className={lbl}>Lembrete se não responder (minutos)</span><input type="number" min={10} max={1440} className={inp} value={cfg.lembreteMin} onChange={(e) => set({ lembreteMin: Number(e.target.value) })} /></label>
          <label className="block"><span className={lbl}>Intervalo mínimo entre mensagens (segundos)</span><input type="number" min={5} max={300} className={inp} value={cfg.intervaloSeg} onChange={(e) => set({ intervaloSeg: Number(e.target.value) })} /></label>
        </div>
      </section>

      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <h3 className="text-[14px] font-semibold">Perguntas (respostas numeradas)</h3>
        {cfg.perguntas.map((q, i) => (
          <div key={q.id} className="space-y-2 rounded-lg border border-border p-3">
            <div className="flex gap-2"><input className={inp} value={q.texto} onChange={(e) => setP(i, { texto: e.target.value })} placeholder="Pergunta" />
              <button onClick={() => set({ perguntas: cfg.perguntas.filter((_, j) => j !== i) })} className="text-muted-foreground hover:text-red-400"><X className="h-4 w-4" /></button></div>
            <input className={inp} value={q.opcoes.join(" | ")} onChange={(e) => setP(i, { opcoes: e.target.value.split("|").map((x) => x.trim()) })} placeholder="Opções separadas por | (ex.: Sim | Não)" />
            <input className={inp} value={q.campoFormulario ?? ""} onChange={(e) => setP(i, { campoFormulario: e.target.value || undefined })} placeholder="Campo do formulário que já responde esta pergunta (opcional) — se vier preenchido, pula" />
          </div>
        ))}
        <Button size="sm" variant="outline" onClick={() => set({ perguntas: [...cfg.perguntas, { id: `p${Date.now()}`, texto: "", opcoes: ["Sim", "Não"] }] })}><Plus className="mr-1 h-3.5 w-3.5" /> Pergunta</Button>
      </section>

      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <h3 className="text-[14px] font-semibold">O que a IA faz depois</h3>
        {([["agendar", "Agendar consulta pelo grupo"], ["pedirFoto", "Pedir foto"], ["atendente", "Passar para a atendente"]] as const).map(([k, t]) => (
          <label key={k} className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={cfg.acoes[k]} onChange={(e) => set({ acoes: { ...cfg.acoes, [k]: e.target.checked } })} /> {t}</label>
        ))}
        {cfg.acoes.agendar && <label className="block"><span className={lbl}>Mensagem no grupo para pedir horário — {"{nome}"}, {"{cidade}"}, {"{procedimento}"}</span><textarea className={area} rows={2} value={cfg.scriptAgendamento} onChange={(e) => set({ scriptAgendamento: e.target.value })} /></label>}
        {cfg.acoes.pedirFoto && <label className="block"><span className={lbl}>Resposta quando a pessoa manda a foto</span><textarea className={area} rows={2} value={cfg.textoFoto} onChange={(e) => set({ textoFoto: e.target.value })} /></label>}
        <label className="block"><span className={lbl}>Instruções da IA (tom, o que pode e não pode dizer)</span><textarea className={area} rows={5} value={cfg.instrucoes} onChange={(e) => set({ instrucoes: e.target.value })} /></label>
      </section>

      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <h3 className="text-[14px] font-semibold">Horário</h3>
        <div className="flex gap-4 text-[13px]">
          <label className="flex items-center gap-2"><input type="radio" checked={cfg.horario.modo === "24h"} onChange={() => set({ horario: { ...cfg.horario, modo: "24h" } })} /> 24 horas</label>
          <label className="flex items-center gap-2"><input type="radio" checked={cfg.horario.modo === "janelas"} onChange={() => set({ horario: { ...cfg.horario, modo: "janelas" } })} /> Horário da clínica</label>
        </div>
        {cfg.horario.modo === "janelas" && (
          <>
            {cfg.horario.janelas.map((j, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 text-[12px]">
                {DIAS.map((d, n) => (
                  <label key={d} className="flex items-center gap-1"><input type="checkbox" checked={j.dias.includes(n)} onChange={(e) => set({ horario: { ...cfg.horario, janelas: cfg.horario.janelas.map((x, k) => k === i ? { ...x, dias: e.target.checked ? [...x.dias, n].sort() : x.dias.filter((y) => y !== n) } : x) } })} />{d}</label>
                ))}
                <input type="time" className="h-7 rounded border border-border bg-background px-1" value={j.inicio} onChange={(e) => set({ horario: { ...cfg.horario, janelas: cfg.horario.janelas.map((x, k) => k === i ? { ...x, inicio: e.target.value } : x) } })} />
                até
                <input type="time" className="h-7 rounded border border-border bg-background px-1" value={j.fim} onChange={(e) => set({ horario: { ...cfg.horario, janelas: cfg.horario.janelas.map((x, k) => k === i ? { ...x, fim: e.target.value } : x) } })} />
              </div>
            ))}
            <label className="block"><span className={lbl}>Fora do horário</span>
              <select className={inp} value={cfg.horario.foraDoHorario} onChange={(e) => set({ horario: { ...cfg.horario, foraDoHorario: e.target.value as ConfigClinica["horario"]["foraDoHorario"] } })}>
                <option value="responde">Responde normalmente</option>
                <option value="so_coleta">Faz o primeiro contato e as perguntas; agendamento e atendente só no horário</option>
                <option value="espera">Não manda nada; começa no próximo horário</option>
              </select></label>
          </>
        )}
      </section>

      <Button onClick={salvar}><Save className="mr-1 h-4 w-4" /> Salvar configuração</Button>
    </div>
  );
}

function Simular({ c, fechar, criar }: { c: Clinica; fechar: () => void; criar: (d: Record<string, unknown>) => void }) {
  const [d, setD] = useState({ nome: "", telefone: "", cidade: "", procedimento: "" });
  const [resp, setResp] = useState<Record<string, string>>({});
  const campos = c.config.perguntas.filter((q) => q.campoFormulario);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={fechar}>
      <div className="w-full max-w-md space-y-3 rounded-xl border border-border bg-card p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between"><h3 className="font-semibold">Simular lead</h3><button onClick={fechar}><X className="h-4 w-4" /></button></div>
        <p className="text-[12px] text-muted-foreground">Entra no mesmo caminho de um lead do formulário, marcado como teste. Use um telefone diferente do número da clínica.</p>
        {([["nome", "Nome"], ["telefone", "Telefone com DDD"], ["cidade", "Cidade"], ["procedimento", "Procedimento"]] as const).map(([k, t]) => (
          <label key={k} className="block"><span className={lbl}>{t}</span><input className={inp} value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} /></label>
        ))}
        {campos.map((q) => (
          <label key={q.id} className="block"><span className={lbl}>Formulário · {q.campoFormulario}</span>
            <select className={inp} value={resp[q.campoFormulario!] ?? ""} onChange={(e) => setResp({ ...resp, [q.campoFormulario!]: e.target.value })}>
              <option value="">(não respondeu)</option>{q.opcoes.map((o) => <option key={o}>{o}</option>)}
            </select></label>
        ))}
        <Button className="w-full" disabled={!d.nome.trim() || d.telefone.replace(/\D/g, "").length < 10} onClick={() => criar({ ...d, respostas: resp })}>Criar lead de teste</Button>
      </div>
    </div>
  );
}
