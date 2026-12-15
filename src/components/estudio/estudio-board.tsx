"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle, Bot, CalendarClock, CheckCircle2, Cpu, Download, FolderOpen, KeyRound, Loader2, Palette,
  RefreshCw, RotateCcw, Scissors, Send, Settings2, ThumbsUp, Trash2, Wand2, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Fonte = { drive_id: string; nome: string; papel: string };
type Job = {
  id: string; account_slug: string; fluxo: "cortes" | "noticias" | "react"; titulo: string; agendado_para: string | null; status: string;
  fontes: Fonte[]; parent_id: string | null; corte: { inicio: number; fim: number } | null; saida_url: string | null; capa_url: string | null;
  legenda: string | null; revisao: { nota?: number; problemas?: string[]; resumo?: string; atencao?: boolean } | null; nota_ia: number | null;
  ajuste: string | null; vizard: Record<string, { status: string; erro?: string }>; erro: string | null; log: string | null; created_at: string; updated_at: string;
};
type Estilo = { cor: string; corTexto: string; fundo: string; logoUrl: string | null; legendaPos: "baixo" | "meio"; cta: string; barraProgresso: boolean; zoom: boolean; reactLayout: "empilhado" | "pip" };
type Config = { pastas: Record<string, string>; estilo: Estilo; contas_vizard: string[]; intervalo_dias: number; scan_em: string | null };
type Status = { drive: boolean; saEmail: string | null; saErro?: string | null; vizard: boolean; pexels: boolean; worker: boolean; ultimoWorker: string | null };
type ContaVizard = { id: string; platform: string; username?: string; page?: string; status?: string };

const FLUXOS = [
  { id: "cortes", nome: "Cortes de live/palestra", pasta: "Cortes", icon: Scissors },
  { id: "noticias", nome: "Notícias", pasta: "Notícias", icon: FolderOpen },
  { id: "react", nome: "React a virais", pasta: "Viral", icon: Wand2 },
] as const;

const ETAPAS = [
  { id: "fonte", nome: "Drive", desc: "pasta da empresa", st: ["recebido"] },
  { id: "editar", nome: "Editar no PC", desc: "Whisper + Remotion", st: ["processando", "editar", "ajuste"] },
  { id: "revisao", nome: "Revisão IA", desc: "nota 0–10", st: [] as string[] },
  { id: "aprovar", nome: "Aprovação", desc: "você + WhatsApp", st: ["aguardando"] },
  { id: "publicar", nome: "Vizard", desc: "todas as redes", st: ["agendado", "publicando", "publicado"] },
];

const STATUS: Record<string, { label: string; cls: string }> = {
  recebido: { label: "Na fila", cls: "bg-muted text-muted-foreground" },
  editar: { label: "Na fila", cls: "bg-muted text-muted-foreground" },
  ajuste: { label: "Ajustando", cls: "bg-amber-500/15 text-amber-600" },
  processando: { label: "Editando no PC…", cls: "bg-sky-500/15 text-sky-600" },
  dividido: { label: "Dividido em cortes", cls: "bg-muted text-muted-foreground" },
  aguardando: { label: "Aguardando você", cls: "bg-violet-500/15 text-violet-600" },
  agendado: { label: "Agendado", cls: "bg-sky-500/15 text-sky-600" },
  publicando: { label: "Publicando…", cls: "bg-amber-500/15 text-amber-600" },
  publicado: { label: "Publicado", cls: "bg-emerald-500/15 text-emerald-600" },
  erro: { label: "Erro", cls: "bg-rose-500/15 text-rose-600" },
  descartado: { label: "Descartado", cls: "bg-muted text-muted-foreground line-through" },
};

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "sem horário");
const paraInput = (iso: string | null) => {
  const d = iso ? new Date(iso) : new Date(Date.now() + 3600_000);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const atras = (iso: string | null) => {
  if (!iso) return "nunca";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return m < 1 ? "agora" : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} d`;
};

export function EstudioBoard({ jobInicial }: { jobInicial?: string }) {
  const conta = "cp";
  const [jobs, setJobs] = useState<Job[]>([]);
  const [cfg, setCfg] = useState<Config | null>(null);
  const [st, setSt] = useState<Status | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; msg: string } | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [config, setConfig] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [contasVz, setContasVz] = useState<ContaVizard[] | null>(null);
  const [aberto, setAberto] = useState<string | null>(jobInicial ?? null);
  const [aba, setAba] = useState<"cortes" | "noticias" | "react">("react");

  const carregar = useCallback(async () => {
    const r = await fetch(`/api/esteira?conta=${conta}`, { cache: "no-store" });
    const j = await r.json();
    if (j.ok) {
      setJobs(j.jobs);
      setCfg(j.config);
      setSt(j.status);
    }
    setCarregando(false);
  }, []);

  useEffect(() => {
    carregar();
    const t = setInterval(carregar, 20_000);
    return () => clearInterval(t);
  }, [carregar]);

  async function acao(nome: string, body: Record<string, unknown> = {}, ok?: string) {
    setOcupado(nome + (body.id ?? ""));
    setAviso(null);
    try {
      const r = await fetch("/api/esteira", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: nome, conta, ...body }) });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error ?? "Falhou");
      if (ok) setAviso({ tipo: "ok", msg: ok });
      await carregar();
      return j;
    } catch (e) {
      setAviso({ tipo: "erro", msg: e instanceof Error ? e.message : "Falhou" });
      return null;
    } finally {
      setOcupado(null);
    }
  }

  const visiveis = jobs.filter((j) => j.status !== "dividido" && j.status !== "descartado");
  const pendentes = visiveis.filter((j) => j.status === "aguardando");
  const contagem = useMemo(() => {
    const c: Record<string, Record<string, number>> = {};
    for (const f of FLUXOS) c[f.id] = Object.fromEntries(ETAPAS.map((e) => [e.id, 0]));
    for (const j of visiveis) {
      const e = ETAPAS.find((x) => x.st.includes(j.status));
      if (e && c[j.fluxo]) c[j.fluxo][e.id]++;
    }
    return c;
  }, [visiveis]);

  const pcOnline = st?.ultimoWorker ? Date.now() - new Date(st.ultimoWorker).getTime() < 5 * 60_000 : false;
  const configIncompleta = !cfg?.pastas.cortes || !cfg?.contas_vizard.length || !st?.ultimoWorker;
  const mostrarConfig = config || configIncompleta;

  if (carregando) return <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>;

  return (
    <div className="space-y-6">
      {aviso && (
        <div className={`flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${aviso.tipo === "ok" ? "border-emerald-500/30 bg-emerald-500/10" : "border-rose-500/30 bg-rose-500/10"}`}>
          <span>{aviso.msg}</span>
          <button onClick={() => setAviso(null)}><X className="h-4 w-4" /></button>
        </div>
      )}

      {/* Situação das conexões */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Situacao ok={!!st?.drive && !!cfg?.pastas.cortes} titulo="Google Drive" texto={!st?.drive ? "falta configurar a service account" : !cfg?.pastas.cortes ? "pastas ainda não criadas" : `varrido ${atras(cfg.scan_em)}`} />
        <Situacao ok={pcOnline} aviso={!!st?.worker && !pcOnline} titulo="PC (editor)" texto={!st?.worker ? "não conectado" : pcOnline ? "ligado" : `visto ${atras(st.ultimoWorker)}`} icon={Cpu} />
        <Situacao ok={!!st?.vizard && !!cfg?.contas_vizard.length} titulo="Vizard" texto={!st?.vizard ? "falta a chave da API" : cfg?.contas_vizard.length ? `${cfg.contas_vizard.length} conta(s) escolhida(s)` : "escolha as contas"} icon={Send} />
        <Situacao ok={!!st?.pexels} aviso={!st?.pexels} titulo="Banco de imagens" texto={st?.pexels ? "ligado" : "opcional: falta a chave"} icon={Palette} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => setConfig((v) => !v)}><Settings2 className="mr-1.5 h-4 w-4" /> Configurar</Button>
        <Button variant="outline" size="sm" disabled={!cfg?.pastas.cortes || ocupado === "sincronizar"} onClick={() => acao("sincronizar", {}, "Drive verificado.")}>
          {ocupado === "sincronizar" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-1.5 h-4 w-4" />} Verificar Drive agora
        </Button>
        {cfg?.pastas.empresa && (
          <a href={`https://drive.google.com/drive/folders/${cfg.pastas.empresa}`} target="_blank" rel="noreferrer">
            <Button variant="outline" size="sm"><FolderOpen className="mr-1.5 h-4 w-4" /> Abrir pastas da CP</Button>
          </a>
        )}
      </div>

      {mostrarConfig && cfg && st && (
        <Configuracao
          cfg={cfg} st={st} token={token} contasVz={contasVz} ocupado={ocupado}
          onPastas={() => acao("preparar_pastas", {}, "Pastas criadas no Drive.")}
          onToken={async () => { const j = await acao("token_worker"); if (j?.token) setToken(j.token); }}
          onContasVz={async () => { const j = await acao("contas_vizard"); if (j?.contas) setContasVz(j.contas); }}
          onSalvar={(d) => acao("config", d, "Configuração salva.")}
        />
      )}

      {/* Canvas de nós (um por vez, com abas) */}
      <div>
        <div className="mb-3 flex flex-wrap gap-2">
          {FLUXOS.map((f) => (
            <button key={f.id} type="button" onClick={() => setAba(f.id)}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${aba === f.id ? "border-foreground/40 bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>
              <f.icon className="h-3.5 w-3.5" /> {f.nome}
            </button>
          ))}
        </div>
        {FLUXOS.filter((f) => f.id === aba).map((f) => (
          <FluxoCanvas key={f.id} fluxo={f} cont={contagem[f.id]} estilo={cfg?.estilo ?? null} contasVz={cfg?.contas_vizard.length ?? 0}
            onAbrirEstilo={() => setConfig(true)} pastaUrl={cfg?.pastas[f.id] ? `https://drive.google.com/drive/folders/${cfg.pastas[f.id]}` : null} />
        ))}
      </div>

      {/* Aprovação */}
      <Card id="aprovacao">
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><ThumbsUp className="h-4 w-4" /> Aguardando sua aprovação ({pendentes.length})</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {!pendentes.length && <p className="text-sm text-muted-foreground">Nenhum vídeo esperando. Assim que o PC terminar uma edição, ele aparece aqui e você recebe no WhatsApp.</p>}
          {pendentes.map((j) => <Aprovar key={j.id} job={j} ocupado={ocupado} acao={acao} destacado={aberto === j.id} />)}
        </CardContent>
      </Card>

      {/* Esteira */}
      <Card>
        <CardHeader><CardTitle className="text-base">Esteira</CardTitle></CardHeader>
        <CardContent className="divide-y">
          {!visiveis.length && <p className="text-sm text-muted-foreground">Nada ainda. Coloque um vídeo numa das pastas da CP no Drive.</p>}
          {visiveis.filter((j) => j.status !== "aguardando").map((j) => {
            const s = STATUS[j.status] ?? { label: j.status, cls: "bg-muted" };
            const fl = FLUXOS.find((f) => f.id === j.fluxo);
            return (
              <div key={j.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                {j.capa_url ? <img src={j.capa_url} alt="" className="h-14 w-8 rounded object-cover" /> : <div className="flex h-14 w-8 items-center justify-center rounded bg-muted">{fl && <fl.icon className="h-3.5 w-3.5 text-muted-foreground" />}</div>}
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{j.titulo}</div>
                  <div className="text-xs text-muted-foreground">{fl?.nome} · {fmt(j.agendado_para)}{j.nota_ia != null ? ` · nota IA ${j.nota_ia}` : ""}</div>
                  {j.erro && <div className="mt-1 text-xs text-rose-600">{j.erro}</div>}
                  {j.status === "publicado" && Object.keys(j.vizard ?? {}).length > 0 && <div className="mt-1 text-xs text-emerald-600">Publicado em {Object.keys(j.vizard).length} conta(s)</div>}
                </div>
                <span className={`rounded-full px-2 py-0.5 text-xs ${s.cls}`}>{s.label}</span>
                {j.saida_url && <a href={j.saida_url} target="_blank" rel="noreferrer" className="text-xs underline">ver vídeo</a>}
                {j.status === "erro" && <Button size="sm" variant="outline" disabled={!!ocupado} onClick={() => acao("tentar_de_novo", { id: j.id }, "Voltou para a fila.")}><RotateCcw className="mr-1 h-3.5 w-3.5" /> Tentar de novo</Button>}
                {j.status === "agendado" && <Button size="sm" variant="ghost" disabled={!!ocupado} onClick={() => acao("cancelar_agendamento", { id: j.id }, "Voltou para aprovação.")}>Cancelar</Button>}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}

function Situacao({ ok, aviso, titulo, texto, icon: Icon = FolderOpen }: { ok: boolean; aviso?: boolean; titulo: string; texto: string; icon?: typeof FolderOpen }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border p-3">
      <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${ok ? "bg-emerald-500/15 text-emerald-600" : aviso ? "bg-amber-500/15 text-amber-600" : "bg-rose-500/15 text-rose-600"}`}>
        {ok ? <CheckCircle2 className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
      </div>
      <div><div className="text-sm font-medium">{titulo}</div><div className="text-xs text-muted-foreground">{texto}</div></div>
    </div>
  );
}

function Aprovar({ job, ocupado, acao, destacado }: { job: Job; ocupado: string | null; acao: (n: string, b?: Record<string, unknown>, ok?: string) => Promise<unknown>; destacado: boolean }) {
  const [legenda, setLegenda] = useState(job.legenda ?? "");
  const [titulo, setTitulo] = useState(job.titulo);
  const [quando, setQuando] = useState(paraInput(job.agendado_para));
  const [ajuste, setAjuste] = useState("");
  const [pedindo, setPedindo] = useState(false);
  const r = job.revisao;
  return (
    <div className={`grid gap-4 rounded-xl border p-4 md:grid-cols-[220px_1fr] ${destacado ? "ring-2 ring-violet-500" : ""}`}>
      {job.saida_url ? (
        <video src={job.saida_url} poster={job.capa_url ?? undefined} controls className="aspect-[9/16] w-full rounded-lg bg-black" />
      ) : <div className="aspect-[9/16] rounded-lg bg-muted" />}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <input value={titulo} onChange={(e) => setTitulo(e.target.value)} className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1 text-sm font-semibold" />
          {r?.nota != null && (
            <span className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ${r.nota >= 7 ? "bg-emerald-500/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"}`}>
              <Bot className="h-3 w-3" /> Nota IA {r.nota}
            </span>
          )}
        </div>
        {r?.atencao && <div className="flex items-center gap-1.5 text-xs text-amber-600"><AlertTriangle className="h-3.5 w-3.5" /> A IA tentou 2 vezes e ainda achou problemas: revise com atenção.</div>}
        {r?.resumo && <p className="text-xs text-muted-foreground">{r.resumo}</p>}
        {!!r?.problemas?.length && <ul className="list-disc pl-5 text-xs text-muted-foreground">{r.problemas.map((p, i) => <li key={i}>{p}</li>)}</ul>}
        <label className="block text-xs font-medium">Legenda do post</label>
        <textarea value={legenda} onChange={(e) => setLegenda(e.target.value)} rows={5} className="w-full rounded-md border bg-background p-2 text-sm" />
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-medium">Postar em</label>
            <input type="datetime-local" value={quando} onChange={(e) => setQuando(e.target.value)} className="rounded-md border bg-background px-2 py-1 text-sm" />
          </div>
          <Button size="sm" disabled={!!ocupado} onClick={() => acao("aprovar", { id: job.id, legenda, titulo, agendado_para: new Date(quando).toISOString() }, "Aprovado e agendado na Vizard.")}>
            {ocupado === "aprovar" + job.id ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <CalendarClock className="mr-1 h-4 w-4" />} Aprovar e agendar
          </Button>
          <Button size="sm" variant="outline" disabled={!!ocupado} onClick={() => setPedindo((v) => !v)}><Wand2 className="mr-1 h-4 w-4" /> Pedir ajuste</Button>
          <Button size="sm" variant="ghost" disabled={!!ocupado} onClick={() => confirm("Descartar este vídeo?") && acao("descartar", { id: job.id }, "Descartado.")}><Trash2 className="mr-1 h-4 w-4" /> Descartar</Button>
        </div>
        {pedindo && (
          <div className="flex gap-2">
            <input value={ajuste} onChange={(e) => setAjuste(e.target.value)} placeholder="Ex.: começar no trecho da holding, tirar a imagem do meio…" className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1 text-sm" />
            <Button size="sm" disabled={!ajuste.trim() || !!ocupado} onClick={() => acao("ajuste", { id: job.id, texto: ajuste }, "Pedido enviado: o PC vai refazer.")}>Enviar</Button>
          </div>
        )}
      </div>
    </div>
  );
}

function Configuracao(p: {
  cfg: Config; st: Status; token: string | null; contasVz: ContaVizard[] | null; ocupado: string | null;
  onPastas: () => void; onToken: () => void; onContasVz: () => void; onSalvar: (d: Record<string, unknown>) => void;
}) {
  const [estilo, setEstilo] = useState<Estilo>(p.cfg.estilo);
  const [escolhidas, setEscolhidas] = useState<string[]>(p.cfg.contas_vizard);
  const [intervalo, setIntervalo] = useState(p.cfg.intervalo_dias);
  const set = <K extends keyof Estilo>(k: K, v: Estilo[K]) => setEstilo((e) => ({ ...e, [k]: v }));
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Primeiros passos · Configuração da CP</CardTitle><p className="text-xs text-muted-foreground">Faça os passos 1, 2 e 3 abaixo. Este quadro some sozinho quando tudo estiver pronto (o botão Configurar abre de novo).</p></CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-2 text-sm">
          <h3 className="font-semibold">1. Google Drive</h3>
          {p.st.saEmail ? (
            <p className="text-xs text-muted-foreground">Compartilhe a pasta raiz como <b>Editor</b> com: <code className="select-all rounded bg-muted px-1">{p.st.saEmail}</code></p>
          ) : <p className="text-xs text-rose-600">{p.st.saErro ?? "Falta a service account (GOOGLE_SA_JSON) na Vercel."}</p>}
          <Button size="sm" variant="outline" disabled={!p.st.drive || !!p.ocupado} onClick={p.onPastas}><FolderOpen className="mr-1.5 h-4 w-4" /> {p.cfg.pastas.cortes ? "Conferir pastas" : "Criar pastas no Drive"}</Button>
          {p.cfg.pastas.cortes && <p className="text-xs text-emerald-600">Pastas prontas: CP/Cortes, CP/Notícias, CP/Viral, CP/_Processados</p>}
        </section>

        <section className="space-y-2 text-sm">
          <h3 className="font-semibold">2. Editor no seu PC</h3>
          <a href="/downloads/farol-worker.zip" download><Button size="sm" variant="outline"><Download className="mr-1.5 h-4 w-4" /> Baixar programa do PC</Button></a>
          <Button size="sm" variant="outline" className="ml-2" disabled={!!p.ocupado} onClick={() => confirm("Gerar um token novo desconecta o PC atual. Continuar?") && p.onToken()}><KeyRound className="mr-1.5 h-4 w-4" /> Conectar PC (gerar token)</Button>
          {p.token && (
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs">
              Copie agora (aparece só uma vez) e cole no instalador: <code className="select-all break-all font-mono">{p.token}</code>
            </div>
          )}
          <p className="text-xs text-muted-foreground">Licença do Remotion: grátis para a CP (até 3 pessoas). Para empresas maiores, use a licença “Automators”.</p>
        </section>

        <section className="space-y-2 text-sm">
          <h3 className="font-semibold">3. Onde postar (Vizard)</h3>
          <Button size="sm" variant="outline" disabled={!p.st.vizard || !!p.ocupado} onClick={p.onContasVz}><RefreshCw className="mr-1.5 h-4 w-4" /> Carregar contas da Vizard</Button>
          {!p.st.vizard && <p className="text-xs text-rose-600">Falta VIZARD_API_KEY na Vercel.</p>}
          {p.contasVz && (
            <div className="space-y-1">
              {p.contasVz.map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={escolhidas.includes(c.id)} onChange={(e) => setEscolhidas((s) => (e.target.checked ? [...s, c.id] : s.filter((x) => x !== c.id)))} />
                  {c.platform} · {c.page || c.username || c.id} {c.status && c.status !== "active" ? <span className="text-rose-600">({c.status})</span> : null}
                </label>
              ))}
            </div>
          )}
          {!p.contasVz && !!escolhidas.length && <p className="text-xs text-muted-foreground">{escolhidas.length} conta(s) escolhida(s).</p>}
          <div className="flex items-center gap-2 text-xs">
            Cortes de um mesmo vídeo: 1 a cada
            <input type="number" min={0} max={30} value={intervalo} onChange={(e) => setIntervalo(+e.target.value)} className="w-14 rounded border bg-background px-1 py-0.5" /> dia(s)
          </div>
        </section>

        <section className="space-y-2 text-sm">
          <h3 className="font-semibold">4. Estilo dos vídeos</h3>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="flex items-center gap-2">Cor de destaque <input type="color" value={estilo.cor} onChange={(e) => set("cor", e.target.value)} /></label>
            <label className="flex items-center gap-2">Cor do texto <input type="color" value={estilo.corTexto} onChange={(e) => set("corTexto", e.target.value)} /></label>
            <label className="flex items-center gap-2">Fundo <input type="color" value={estilo.fundo} onChange={(e) => set("fundo", e.target.value)} /></label>
            <label className="flex items-center gap-2">Legenda
              <select value={estilo.legendaPos} onChange={(e) => set("legendaPos", e.target.value as Estilo["legendaPos"])} className="rounded border bg-background px-1">
                <option value="baixo">embaixo</option><option value="meio">no meio</option>
              </select>
            </label>
            <label className="flex items-center gap-2">React
              <select value={estilo.reactLayout} onChange={(e) => set("reactLayout", e.target.value as Estilo["reactLayout"])} className="rounded border bg-background px-1">
                <option value="empilhado">viral em cima, pessoa embaixo</option><option value="pip">pessoa no cantinho</option>
              </select>
            </label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={estilo.zoom} onChange={(e) => set("zoom", e.target.checked)} /> Zoom nos destaques</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={estilo.barraProgresso} onChange={(e) => set("barraProgresso", e.target.checked)} /> Barra de progresso</label>
          </div>
          <input value={estilo.cta} onChange={(e) => set("cta", e.target.value)} placeholder="Texto do CTA final" className="w-full rounded-md border bg-background px-2 py-1 text-xs" />
          <input value={estilo.logoUrl ?? ""} onChange={(e) => set("logoUrl", e.target.value || null)} placeholder="Link do logo (PNG transparente), opcional" className="w-full rounded-md border bg-background px-2 py-1 text-xs" />
        </section>

        <div className="lg:col-span-2">
          <Button size="sm" disabled={!!p.ocupado} onClick={() => p.onSalvar({ estilo, contas_vizard: escolhidas, intervalo_dias: intervalo })}>Salvar configuração</Button>
        </div>
      </CardContent>
    </Card>
  );
}

/* ---------- canvas de nós (direção visual: editor de fluxos com ilustrações 3D) ---------- */

type Ilustra = "drive" | "estilo" | "react" | "cortes" | "noticia" | "aprovar" | "publicar";

/** Ilustrações em SVG com volume (luz em cima, sombra embaixo), "coladas" no canto do cartão. */
function Ilustracao({ tipo }: { tipo: Ilustra }) {
  const base = "pointer-events-none absolute -right-5 -top-9 h-20 w-20 drop-shadow-[0_10px_14px_rgba(0,0,0,0.55)]";
  const g = (id: string, a: string, b: string) => (
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>
  );
  const defs = (
    <defs>
      {g("cl", "#ffffff", "#c9ccd3")}{g("es", "#3a3f4b", "#15171c")}{g("az", "#7dd3fc", "#0284c7")}{g("vd", "#6ee7b7", "#059669")}{g("am", "#fde68a", "#f59e0b")}
    </defs>
  );
  switch (tipo) {
    case "drive":
      return (<svg viewBox="0 0 80 80" className={`${base} rotate-[8deg]`}>{defs}
        <path d="M10 22h22l6 7h32v35a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4z" fill="url(#am)" />
        <path d="M10 33h60v31a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4z" fill="#fbbf24" />
        <rect x="22" y="40" width="36" height="18" rx="3" fill="url(#es)" /><path d="M37 44l8 5-8 5z" fill="#fff" /></svg>);
    case "estilo":
      return (<svg viewBox="0 0 80 80" className={`${base} rotate-[10deg]`}>{defs}
        <rect x="22" y="6" width="36" height="66" rx="7" fill="url(#cl)" stroke="#9aa0aa" strokeWidth="1.5" />
        <rect x="26" y="12" width="28" height="40" rx="3" fill="url(#es)" /><path d="M36 25l11 7-11 7z" fill="#fff" />
        <rect x="27" y="56" width="26" height="4" rx="2" fill="#3a3f4b" /><rect x="27" y="63" width="18" height="4" rx="2" fill="#7c3aed" /></svg>);
    case "react":
    case "cortes":
      return (<svg viewBox="0 0 80 80" className={`${base} -rotate-[14deg]`}>{defs}
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(${4 + i * 24} ${22 + i * 6})`}>
            <rect width="24" height="18" rx="2" fill="url(#cl)" stroke="#8b919c" strokeWidth="1.2" />
            <rect x="3" y="4" width="18" height="10" rx="1.5" fill="url(#es)" />
            {[2, 8, 14, 20].map((x) => <rect key={x} x={x} y="1" width="3" height="2" fill="#555b66" />)}
          </g>
        ))}</svg>);
    case "noticia":
      return (<svg viewBox="0 0 80 80" className={`${base} rotate-[9deg]`}>{defs}
        <rect x="12" y="14" width="54" height="52" rx="5" fill="url(#cl)" stroke="#9aa0aa" strokeWidth="1.5" />
        <rect x="18" y="20" width="42" height="7" rx="2" fill="#15171c" />
        <rect x="18" y="31" width="20" height="16" rx="2" fill="url(#az)" />
        {[31, 36, 41, 46].map((y) => <rect key={y} x="41" y={y} width="19" height="2.5" rx="1" fill="#8b919c" />)}
        {[52, 57].map((y) => <rect key={y} x="18" y={y} width="42" height="2.5" rx="1" fill="#8b919c" />)}</svg>);
    case "aprovar":
      return (<svg viewBox="0 0 80 80" className={`${base} rotate-[7deg]`}>{defs}
        <rect x="16" y="10" width="44" height="58" rx="5" fill="url(#cl)" stroke="#9aa0aa" strokeWidth="1.5" />
        <rect x="28" y="6" width="20" height="9" rx="3" fill="url(#es)" />
        {[26, 38, 50].map((y) => (<g key={y}><rect x="23" y={y} width="8" height="8" rx="2" fill="url(#vd)" /><path d={`M24.5 ${y + 4}l2 2 3.5-4`} stroke="#fff" strokeWidth="1.6" fill="none" /><rect x="34" y={y + 2.5} width="20" height="3" rx="1.5" fill="#8b919c" /></g>))}</svg>);
    case "publicar":
      return (<svg viewBox="0 0 80 80" className={`${base} -rotate-[8deg]`}>{defs}
        <path d="M6 40L72 12 58 68 40 50z" fill="url(#cl)" stroke="#9aa0aa" strokeWidth="1.5" />
        <path d="M40 50l32-38-46 34z" fill="#d6d9df" /><path d="M40 50l-6 16 10-12z" fill="#8b919c" />
        <rect x="44" y="20" width="22" height="14" rx="2" fill="url(#es)" transform="rotate(-22 55 27)" /></svg>);
  }
}

function Porta({ cor, lado }: { cor: string; lado: "e" | "d" }) {
  return <span className={`absolute top-1/2 z-10 h-3 w-3 -translate-y-1/2 rounded-full ring-4 ring-card ${lado === "e" ? "-left-[22px]" : "-right-[22px]"}`} style={{ background: cor }} />;
}

function No(p: { grupo: string; titulo: string; ilustra: Ilustra; entradas?: [string, string][]; saidas?: [string, string][]; rodape?: React.ReactNode; abrir?: () => void; href?: string | null; destaque?: boolean }) {
  const abrir = p.href ? (
    <a href={p.href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">Abrir <span aria-hidden>↗</span></a>
  ) : p.abrir ? (
    <button type="button" onClick={p.abrir} className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">Abrir <span aria-hidden>↗</span></button>
  ) : null;
  return (
    <div className={`relative min-w-0 flex-1 rounded-[18px] border border-white/10 bg-[#1b1c20] shadow-[0_20px_40px_-20px_rgba(0,0,0,0.8)] ${p.destaque ? "ring-1 ring-violet-400/70" : ""}`}>
      <Ilustracao tipo={p.ilustra} />
      <div className="px-4 pb-4 pt-4">
        <div className="text-[10px] font-medium uppercase tracking-[0.12em] text-white/45">{p.grupo}</div>
        <div className="mt-1 pr-10 text-[17px] font-semibold leading-tight text-white">{p.titulo}</div>
      </div>
      <div className="space-y-2.5 border-t border-white/10 px-4 py-3 text-[12px] text-white/85">
        {p.entradas?.map(([n, c]) => (
          <div key={n} className="relative flex items-center"><Porta cor={c} lado="e" /><span>{n}</span></div>
        ))}
        {p.saidas?.map(([n, c]) => (
          <div key={n} className="relative flex items-center justify-end"><span>{n}</span><Porta cor={c} lado="d" /></div>
        ))}
        {p.rodape && <div className="pt-1 text-[11px] text-white/45">{p.rodape}</div>}
        {abrir && <div className="flex justify-end pt-1">{abrir}</div>}
      </div>
    </div>
  );
}

function Fio({ cor }: { cor: string }) {
  return <div className="h-px w-7 shrink-0 self-center opacity-80" style={{ backgroundImage: `repeating-linear-gradient(90deg, ${cor} 0 4px, transparent 4px 8px)` }} />;
}

export function FluxoCanvas(p: {
  fluxo: (typeof FLUXOS)[number]; cont: Record<string, number>; estilo: Estilo | null; contasVz: number; onAbrirEstilo: () => void; pastaUrl: string | null;
}) {
  const roxo = "#c4b5fd", coral = "#fb7185", verde = "#34d399", azul = "#7dd3fc";
  const n = (k: string) => (p.cont[k] ? `${p.cont[k]} vídeo(s)` : "nenhum agora");
  const acao = p.fluxo.id === "react" ? { t: "Reagir a virais", i: "react" as const } : p.fluxo.id === "noticias" ? { t: "Notícia com imagens", i: "noticia" as const } : { t: "Cortes para Reels", i: "cortes" as const };
  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#111214] px-8 pb-10 pt-16">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle,rgba(255,255,255,0.09)_1px,transparent_1px)] [background-size:20px_20px]" />
      <div className="pointer-events-none absolute -left-20 top-0 h-full w-72 rotate-12 bg-white/[0.025]" />
      <div className="pointer-events-none absolute right-24 top-0 h-full w-40 -rotate-12 bg-white/[0.02]" />
      <div className="relative flex items-stretch">
        <No ilustra="drive" grupo="Gatilho · Drive" titulo={`Pasta ${p.fluxo.pasta}`} saidas={[["Vídeo", azul]]} rodape={n("fonte")} href={p.pastaUrl} />
        <Fio cor={azul} />
        <No ilustra="estilo" grupo="Estúdio de vídeo" titulo="Estilo de vídeo" saidas={[["Estilo", roxo]]}
          rodape={p.estilo ? <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: p.estilo.cor }} /> legenda animada · CTA</span> : null}
          abrir={p.onAbrirEstilo} />
        <Fio cor={roxo} />
        <No ilustra={acao.i} grupo="Estúdio de vídeo" titulo={acao.t} entradas={[["Estilo de vídeo", roxo]]} saidas={[["Vídeos gerados", coral]]} rodape={n("editar")} />
        <Fio cor={coral} />
        <No ilustra="aprovar" grupo="Controle" titulo="Aprovação" entradas={[["Vídeo", coral]]} saidas={[["Aprovado", verde]]} rodape={n("aprovar")} destaque={!!p.cont.aprovar}
          abrir={() => document.getElementById("aprovacao")?.scrollIntoView({ behavior: "smooth" })} />
        <Fio cor={verde} />
        <No ilustra="publicar" grupo="Connections · Vizard" titulo="Publicar" entradas={[["Mídia", verde], ["Legenda", "#94a3b8"]]} rodape={`${p.contasVz} conta(s) · ${n("publicar")}`} abrir={p.onAbrirEstilo} />
      </div>
    </div>
  );
}
