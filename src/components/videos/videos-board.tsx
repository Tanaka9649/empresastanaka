"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import { BookOpen, Check, Clapperboard, Download, Film, Loader2, Palette, RotateCcw, Send, Trash2, Upload, Wand2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Arquivo = { url: string; nome: string };
type Conta = { slug: string; nome: string; status: string };
type Opcoes = { silencios?: boolean; legenda?: boolean; vertical?: boolean; logo?: boolean; cta?: boolean; vinheta?: boolean; trilha?: boolean };
type Job = { id: string; account_slug: string; conta: string; status: string; entrada: Arquivo; opcoes: Opcoes; instrucao: string | null; saida: Arquivo[]; erro: string | null; parent_id: string | null; created_at: string; updated_at: string };
type Ref = { id: string; account_slug: string; url: string; nome: string | null; nota: string | null; analise: string | null; status: string };
type Marca = { account_slug: string; logo_url: string | null; cores: string | null; cta_texto: string | null; manual: string | null };
type Nota = { id: string; account_slug: string; origem: string; texto: string; created_at: string };

const OPCOES: { id: keyof Opcoes; label: string; padrao: boolean }[] = [
  { id: "silencios", label: "Cortar silêncios", padrao: true },
  { id: "legenda", label: "Legenda automática", padrao: true },
  { id: "vertical", label: "Formato 9:16", padrao: true },
  { id: "logo", label: "Logo da marca", padrao: true },
  { id: "cta", label: "CTA no final", padrao: true },
  { id: "vinheta", label: "Vinheta", padrao: false },
  { id: "trilha", label: "Trilha de fundo", padrao: false },
];
const STATUS: Record<string, { label: string; cls: string }> = {
  na_fila: { label: "Na fila", cls: "bg-muted text-muted-foreground" },
  editando: { label: "Editando no seu PC…", cls: "bg-amber-500/15 text-amber-600" },
  pronto: { label: "Pronto", cls: "bg-emerald-500/15 text-emerald-600" },
  aprovado: { label: "Aprovado", cls: "bg-emerald-600 text-white" },
  erro: { label: "Erro", cls: "bg-rose-500/15 text-rose-600" },
  cancelado: { label: "Cancelado", cls: "bg-muted text-muted-foreground" },
  substituido: { label: "Refeito", cls: "bg-muted text-muted-foreground" },
};
const ORIGEM: Record<string, string> = {
  instrucao: "Instrução", refazer: "Correção", referencia: "Referência", aprovado: "Aprovado", anotacao: "Anotação",
  manual_editado: "Manual", manual_atualizado: "Manual",
};

async function subir(file: File, pasta: string) {
  const b = await upload(`videos/${pasta}/${file.name}`, file, { access: "public", handleUploadUrl: "/api/postagens/upload" });
  return { url: b.url, nome: file.name };
}

export function VideosBoard() {
  const [aba, setAba] = useState<"editar" | "referencias" | "marca">("editar");
  const [contas, setContas] = useState<Conta[]>([]);
  const [conta, setConta] = useState("cp");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [refs, setRefs] = useState<Ref[]>([]);
  const [marcas, setMarcas] = useState<Marca[]>([]);
  const [notas, setNotas] = useState<Nota[]>([]);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; msg: string } | null>(null);

  const carregar = useCallback(async () => {
    const r = await fetch("/api/videos", { cache: "no-store" });
    if (!r.ok) return;
    const j = await r.json();
    setContas(j.contas); setJobs(j.jobs); setRefs(j.refs); setMarcas(j.marcas); setNotas(j.notas);
  }, []);
  useEffect(() => {
    void carregar();
    const t = setInterval(carregar, 15_000);
    return () => clearInterval(t);
  }, [carregar]);

  const marca = marcas.find((m) => m.account_slug === conta);
  const contaNome = contas.find((c) => c.slug === conta)?.nome ?? conta;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground">Marca:</span>
        {contas.map((c) => (
          <button key={c.slug} type="button" onClick={() => setConta(c.slug)}
            className={`rounded-full border px-3 py-1 text-xs ${conta === c.slug ? "border-primary bg-primary/10 font-semibold" : "border-border hover:bg-muted"}`}>
            {c.nome}
          </button>
        ))}
      </div>
      <div className="inline-flex overflow-hidden rounded-lg border border-border">
        {([["editar", "Editar vídeos", Clapperboard], ["referencias", "Referências", Film], ["marca", "Marca e aprendizado", BookOpen]] as const).map(([id, label, Icon]) => (
          <button key={id} type="button" onClick={() => setAba(id)} className={`inline-flex items-center gap-1.5 px-4 py-2 text-sm ${aba === id ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>
      {aviso && <p className={`rounded-md px-3 py-2 text-sm ${aviso.tipo === "ok" ? "bg-emerald-500/10 text-emerald-700" : "bg-rose-500/10 text-rose-700"}`}>{aviso.msg}</p>}

      {aba === "editar" && <Editar conta={conta} contaNome={contaNome} jobs={jobs.filter((j) => j.account_slug === conta)} onAviso={setAviso} onMudou={carregar} />}
      {aba === "referencias" && <Referencias conta={conta} refs={refs.filter((r) => r.account_slug === conta)} onAviso={setAviso} onMudou={carregar} />}
      {aba === "marca" && <MarcaAba conta={conta} marca={marca} notas={notas.filter((n) => n.account_slug === conta)} onAviso={setAviso} onMudou={carregar} />}
    </div>
  );
}

function Editar({ conta, contaNome, jobs, onAviso, onMudou }: { conta: string; contaNome: string; jobs: Job[]; onAviso: (a: { tipo: "ok" | "erro"; msg: string } | null) => void; onMudou: () => void }) {
  const [video, setVideo] = useState<Arquivo | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [opcoes, setOpcoes] = useState<Opcoes>(Object.fromEntries(OPCOES.map((o) => [o.id, o.padrao])));
  const [instrucao, setInstrucao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  const enviar = async (f?: File) => {
    if (!f) return;
    setEnviando(true); onAviso(null);
    try { setVideo(await subir(f, `brutos/${conta}`)); } catch (e) { onAviso({ tipo: "erro", msg: `Falha ao enviar: ${e instanceof Error ? e.message : "erro"}` }); }
    setEnviando(false);
  };
  const pedir = async () => {
    if (!video) return;
    setSalvando(true);
    const r = await fetch("/api/videos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conta, entrada: video, opcoes, instrucao }) });
    const j = await r.json();
    setSalvando(false);
    if (!j.ok) return onAviso({ tipo: "erro", msg: j.error ?? "Falhou." });
    onAviso({ tipo: "ok", msg: "Pedido enviado. O robô edita no seu PC (precisa estar ligado) e o vídeo aparece aqui quando ficar pronto." });
    setVideo(null); setInstrucao(""); onMudou();
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,420px)_1fr]">
      <Card className="h-fit">
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Wand2 className="h-4 w-4" /> Novo vídeo · {contaNome}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border border-dashed border-border p-3" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void enviar(e.dataTransfer.files[0]); }}>
            {video ? (
              <div className="space-y-2">
                <video src={video.url} controls className="max-h-72 w-full rounded-md bg-black" />
                <div className="flex items-center justify-between text-xs"><span className="truncate">{video.nome}</span><button type="button" className="text-rose-600" onClick={() => setVideo(null)}>trocar</button></div>
              </div>
            ) : (
              <>
                <input ref={ref} type="file" accept="video/mp4,video/quicktime" className="hidden" onChange={(e) => void enviar(e.target.files?.[0])} />
                <Button type="button" variant="outline" className="w-full" onClick={() => ref.current?.click()} disabled={enviando}>
                  {enviando ? <><Loader2 className="h-4 w-4 animate-spin" /> Enviando…</> : <><Upload className="h-4 w-4" /> Enviar ou arrastar o vídeo bruto</>}
                </Button>
              </>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {OPCOES.map((o) => (
              <label key={o.id} className="flex cursor-pointer items-center gap-2 rounded-md border border-border px-2 py-1.5 text-sm">
                <input type="checkbox" checked={!!opcoes[o.id]} onChange={(e) => setOpcoes((x) => ({ ...x, [o.id]: e.target.checked }))} /> {o.label}
              </label>
            ))}
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Instrução (fica guardada para o robô aprender)</label>
            <textarea value={instrucao} onChange={(e) => setInstrucao(e.target.value)} rows={4} placeholder="Ex.: ritmo rápido, legenda amarela no centro, corta os 3 primeiros segundos, CTA: chama no WhatsApp" className="w-full rounded-md border border-border bg-card p-2 text-sm" />
          </div>
          <Button type="button" className="w-full" onClick={pedir} disabled={!video || salvando}>
            {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />} Editar vídeo
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold">Vídeos de {contaNome}</h2>
        {jobs.length === 0 && <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Nenhum vídeo ainda.</p>}
        {jobs.map((j) => <JobItem key={j.id} j={j} onAviso={onAviso} onMudou={onMudou} />)}
      </div>
    </div>
  );
}

function JobItem({ j, onAviso, onMudou }: { j: Job; onAviso: (a: { tipo: "ok" | "erro"; msg: string } | null) => void; onMudou: () => void }) {
  const [ajuste, setAjuste] = useState("");
  const [abrir, setAbrir] = useState(false);
  const st = STATUS[j.status] ?? STATUS.na_fila;
  const pronto = j.saida[0];
  const acao = async (a: string, extra: Record<string, string> = {}) => {
    const r = await fetch(`/api/videos/${j.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: a, ...extra }) });
    const res = await r.json();
    if (!res.ok) onAviso({ tipo: "erro", msg: res.error ?? "Falhou." });
    else if (a === "postagem") onAviso({ tipo: "ok", msg: "Rascunho criado na aba Postagens. Lá o Luiz sugere a legenda." });
    else if (a === "refazer") onAviso({ tipo: "ok", msg: "Correção enviada. Ela fica guardada para o robô aprender." });
    setAjuste(""); setAbrir(false); onMudou();
  };
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={`rounded px-1.5 py-0.5 font-medium ${st.cls}`}>{st.label}</span>
        <span className="text-muted-foreground">{new Date(j.created_at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
        <span className="truncate text-muted-foreground">· {j.entrada.nome}</span>
        {j.parent_id && <span className="rounded bg-muted px-1.5 py-0.5">refação</span>}
      </div>
      {j.instrucao && <p className="mt-1 whitespace-pre-line text-xs text-muted-foreground">{j.instrucao}</p>}
      {j.erro && <p className="mt-1 text-xs text-rose-600">⚠️ {j.erro}</p>}
      {pronto && (
        <div className="mt-2 grid gap-2 sm:grid-cols-[220px_1fr]">
          <video src={pronto.url} controls className="max-h-96 w-full rounded-md bg-black" />
          <div className="flex flex-col gap-2">
            {j.status === "pronto" && <Button size="sm" onClick={() => acao("aprovar")}><Check className="h-3.5 w-3.5" /> Aprovar (o robô aprende)</Button>}
            <a href={pronto.url} download className="inline-flex h-8 items-center justify-center gap-2 rounded-md border border-border px-3 text-xs hover:bg-muted"><Download className="h-3.5 w-3.5" /> Baixar</a>
            <Button size="sm" variant="outline" onClick={() => acao("postagem")}><Send className="h-3.5 w-3.5" /> Enviar para Postagens</Button>
            <Button size="sm" variant="outline" onClick={() => setAbrir((v) => !v)}><RotateCcw className="h-3.5 w-3.5" /> Refazer com ajuste</Button>
            {abrir && (
              <div className="space-y-1.5">
                <textarea value={ajuste} onChange={(e) => setAjuste(e.target.value)} rows={3} placeholder="O que mudar? Ex.: legenda maior, cortar mais rápido" className="w-full rounded-md border border-border bg-card p-2 text-xs" />
                <Button size="sm" onClick={() => acao("refazer", { ajuste })} disabled={!ajuste.trim()}>Enviar correção</Button>
              </div>
            )}
          </div>
        </div>
      )}
      <div className="mt-2 flex gap-2">
        {j.status === "na_fila" && <Button size="sm" variant="ghost" onClick={() => acao("cancelar")}><XCircle className="h-3.5 w-3.5" /> Cancelar</Button>}
        {["erro", "cancelado", "substituido", "pronto", "aprovado"].includes(j.status) && <Button size="sm" variant="ghost" onClick={() => confirm("Remover da lista?") && acao("excluir")}><Trash2 className="h-3.5 w-3.5" /></Button>}
      </div>
    </div>
  );
}

function Referencias({ conta, refs, onAviso, onMudou }: { conta: string; refs: Ref[]; onAviso: (a: { tipo: "ok" | "erro"; msg: string } | null) => void; onMudou: () => void }) {
  const [arq, setArq] = useState<Arquivo | null>(null);
  const [notaTxt, setNotaTxt] = useState("");
  const [enviando, setEnviando] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const enviar = async (f?: File) => {
    if (!f) return;
    setEnviando(true);
    try { setArq(await subir(f, `referencias/${conta}`)); } catch (e) { onAviso({ tipo: "erro", msg: `Falha ao enviar: ${e instanceof Error ? e.message : "erro"}` }); }
    setEnviando(false);
  };
  const salvar = async () => {
    if (!arq) return;
    const r = await fetch("/api/videos/refs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conta, url: arq.url, nome: arq.nome, nota: notaTxt }) });
    const j = await r.json();
    if (!j.ok) return onAviso({ tipo: "erro", msg: j.error ?? "Falhou." });
    onAviso({ tipo: "ok", msg: "Referência salva. O robô vai analisar o estilo e guardar no aprendizado da marca." });
    setArq(null); setNotaTxt(""); onMudou();
  };
  const excluir = async (id: string) => { if (!confirm("Excluir esta referência?")) return; await fetch(`/api/videos/refs?id=${id}`, { method: "DELETE" }); onMudou(); };
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,420px)_1fr]">
      <Card className="h-fit">
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Film className="h-4 w-4" /> Nova referência</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {arq ? <video src={arq.url} controls className="max-h-72 w-full rounded-md bg-black" /> : (
            <>
              <input ref={ref} type="file" accept="video/mp4,video/quicktime" className="hidden" onChange={(e) => void enviar(e.target.files?.[0])} />
              <Button type="button" variant="outline" className="w-full" onClick={() => ref.current?.click()} disabled={enviando}>
                {enviando ? <><Loader2 className="h-4 w-4 animate-spin" /> Enviando…</> : <><Upload className="h-4 w-4" /> Enviar vídeo de referência</>}
              </Button>
            </>
          )}
          <textarea value={notaTxt} onChange={(e) => setNotaTxt(e.target.value)} rows={4} placeholder="O que você gosta neste vídeo? Ex.: legenda grande palavra por palavra, cortes rápidos, gancho forte nos 2 primeiros segundos" className="w-full rounded-md border border-border bg-card p-2 text-sm" />
          <Button className="w-full" onClick={salvar} disabled={!arq}>Salvar referência</Button>
        </CardContent>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2">
        {refs.length === 0 && <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground sm:col-span-2">Nenhuma referência desta marca ainda.</p>}
        {refs.map((r) => (
          <div key={r.id} className="space-y-2 rounded-lg border border-border bg-card p-3">
            <video src={r.url} controls className="max-h-64 w-full rounded-md bg-black" />
            {r.nota && <p className="text-xs"><b>Você:</b> {r.nota}</p>}
            <p className="text-xs text-muted-foreground"><b>Análise do robô:</b> {r.analise ?? (r.status === "pendente" ? "aguardando análise…" : "—")}</p>
            <Button size="sm" variant="ghost" onClick={() => excluir(r.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
          </div>
        ))}
      </div>
    </div>
  );
}

function MarcaAba({ conta, marca, notas, onAviso, onMudou }: { conta: string; marca?: Marca; notas: Nota[]; onAviso: (a: { tipo: "ok" | "erro"; msg: string } | null) => void; onMudou: () => void }) {
  const [cores, setCores] = useState(marca?.cores ?? "");
  const [cta, setCta] = useState(marca?.cta_texto ?? "");
  const [manual, setManual] = useState(marca?.manual ?? "");
  const [anot, setAnot] = useState("");
  const [logo, setLogo] = useState(marca?.logo_url ?? "");
  const [enviando, setEnviando] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { setCores(marca?.cores ?? ""); setCta(marca?.cta_texto ?? ""); setManual(marca?.manual ?? ""); setLogo(marca?.logo_url ?? ""); }, [marca, conta]);
  const ordenadas = useMemo(() => notas.slice(0, 60), [notas]);
  const salvar = async () => {
    const r = await fetch("/api/videos/marca", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conta, logo_url: logo || undefined, cores, cta_texto: cta, manual: manual !== (marca?.manual ?? "") ? manual : undefined, anotacao: anot || undefined }) });
    const j = await r.json();
    onAviso(j.ok ? { tipo: "ok", msg: "Marca salva." } : { tipo: "erro", msg: j.error ?? "Falhou." });
    setAnot(""); onMudou();
  };
  const enviarLogo = async (f?: File) => {
    if (!f) return;
    setEnviando(true);
    try { setLogo((await subir(f, `marcas/${conta}`)).url); } catch (e) { onAviso({ tipo: "erro", msg: `Falha ao enviar logo: ${e instanceof Error ? e.message : "erro"}` }); }
    setEnviando(false);
  };
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Palette className="h-4 w-4" /> Kit da marca</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-md border border-border bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {logo ? <img src={logo} alt="logo" className="max-h-full max-w-full object-contain" /> : <span className="text-[10px] text-muted-foreground">sem logo</span>}
            </div>
            <input ref={ref} type="file" accept="image/png" className="hidden" onChange={(e) => void enviarLogo(e.target.files?.[0])} />
            <Button variant="outline" size="sm" onClick={() => ref.current?.click()} disabled={enviando}>{enviando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />} Logo (PNG transparente)</Button>
          </div>
          <input value={cores} onChange={(e) => setCores(e.target.value)} placeholder="Cores (ex.: #0A2540 azul, #F5B700 amarelo)" className="h-9 w-full rounded-md border border-border bg-card px-2 text-sm" />
          <input value={cta} onChange={(e) => setCta(e.target.value)} placeholder="CTA padrão (ex.: Chama no WhatsApp 👉 link na bio)" className="h-9 w-full rounded-md border border-border bg-card px-2 text-sm" />
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Manual de edição (o robô atualiza com o tempo; você pode corrigir)</label>
            <textarea value={manual} onChange={(e) => setManual(e.target.value)} rows={10} className="w-full rounded-md border border-border bg-card p-2 text-sm" placeholder="Ainda vazio: ele nasce das referências, instruções e correções." />
          </div>
          <textarea value={anot} onChange={(e) => setAnot(e.target.value)} rows={2} placeholder="Ensinar algo novo ao robô (ex.: nunca usar música alta)" className="w-full rounded-md border border-border bg-card p-2 text-sm" />
          <Button onClick={salvar}>Salvar</Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><BookOpen className="h-4 w-4" /> O que o robô já aprendeu</CardTitle></CardHeader>
        <CardContent className="max-h-[640px] space-y-2 overflow-y-auto">
          {ordenadas.length === 0 && <p className="text-sm text-muted-foreground">Nada ainda. Cada instrução, correção, referência e aprovação aparece aqui.</p>}
          {ordenadas.map((n) => (
            <div key={n.id} className="rounded-md border border-border p-2 text-xs">
              <div className="mb-0.5 flex justify-between text-muted-foreground"><span className="font-medium">{ORIGEM[n.origem] ?? n.origem}</span><span>{new Date(n.created_at).toLocaleDateString("pt-BR")}</span></div>
              <p className="whitespace-pre-line">{n.texto}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
