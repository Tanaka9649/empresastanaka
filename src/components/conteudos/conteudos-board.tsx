"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Archive, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Copy, ExternalLink, Film, Link2, Loader2, Mic, Plus, Search, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type Conta = { slug: string; nome: string };
type Card = {
  id: string; account_slug: string | null; titulo: string; roteiro: string | null; redes: string[]; formato: string; status: string;
  prioridade: string; prazo: string | null; ref_url: string | null; video_url: string | null; post_url: string | null; ator: string | null; objetivo: string | null; tags: string[]; position: number;
};

const COLUNAS = [
  { id: "ideia", label: "💡 Ideias" },
  { id: "roteiro", label: "📝 Roteiro" },
  { id: "gravar", label: "🎥 Gravar" },
  { id: "editar", label: "✂️ Editar" },
  { id: "aprovar", label: "👀 Aprovar" },
  { id: "agendado", label: "📅 Agendado" },
  { id: "publicado", label: "✅ Publicado" },
];
const REDES = [
  { id: "instagram", label: "IG" },
  { id: "tiktok", label: "TikTok" },
  { id: "youtube", label: "YT" },
  { id: "linkedin", label: "In" },
  { id: "facebook", label: "FB" },
];
const FORMATOS = ["reels", "carrossel", "story", "feed", "shorts", "vídeo longo", "live"];
const PRIO: Record<string, string> = { alta: "bg-rose-500", normal: "bg-sky-500", baixa: "bg-zinc-400" };

const hojeISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const fmtPrazo = (d: string) => d.split("-").reverse().slice(0, 2).join("/");

export function ConteudosBoard() {
  const [contas, setContas] = useState<Conta[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [filtroConta, setFiltroConta] = useState("");
  const [filtroRede, setFiltroRede] = useState("");
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState<Card | null>(null);
  const [modoGravacao, setModoGravacao] = useState(false);
  const [arrastando, setArrastando] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const r = await fetch("/api/conteudos", { cache: "no-store" });
    if (!r.ok) return;
    const j = await r.json();
    setContas(j.contas);
    setCards(j.cards);
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  const salvar = useCallback(async (id: string, d: Partial<Card>) => {
    setCards((cs) => cs.map((c) => (c.id === id ? { ...c, ...d } : c)));
    await fetch(`/api/conteudos/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) });
  }, []);

  const mover = (c: Card, status: string) => {
    const pos = Math.max(0, ...cards.filter((x) => x.status === status).map((x) => x.position)) + 1;
    void salvar(c.id, { status, position: pos });
  };

  const filtrados = useMemo(() => {
    const q = busca.toLowerCase();
    return cards.filter((c) =>
      (!filtroConta || c.account_slug === filtroConta) &&
      (!filtroRede || c.redes.includes(filtroRede)) &&
      (!q || c.titulo.toLowerCase().includes(q) || (c.roteiro ?? "").toLowerCase().includes(q) || c.tags.some((t) => t.toLowerCase().includes(q))),
    );
  }, [cards, filtroConta, filtroRede, busca]);

  const nomeConta = (s: string | null) => contas.find((c) => c.slug === s)?.nome ?? "";
  const hoje = hojeISO();
  const atrasados = filtrados.filter((c) => c.prazo && c.prazo < hoje && !["publicado", "agendado"].includes(c.status)).length;

  return (
    <div className="space-y-3">
      {/* Barra */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar" className="h-9 w-48 rounded-md border border-border bg-card pl-8 pr-2 text-sm" />
        </div>
        <select value={filtroConta} onChange={(e) => setFiltroConta(e.target.value)} className="h-9 rounded-md border border-border bg-card px-2 text-sm">
          <option value="">Todas as marcas</option>
          {contas.map((c) => <option key={c.slug} value={c.slug}>{c.nome}</option>)}
        </select>
        <select value={filtroRede} onChange={(e) => setFiltroRede(e.target.value)} className="h-9 rounded-md border border-border bg-card px-2 text-sm">
          <option value="">Todas as redes</option>
          {REDES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
        {atrasados > 0 && <span className="rounded-md bg-rose-500/10 px-2 py-1 text-xs font-medium text-rose-600">{atrasados} atrasado(s)</span>}
        <Button className="ml-auto" variant={modoGravacao ? "primary" : "outline"} onClick={() => setModoGravacao((v) => !v)}>
          <Mic className="h-4 w-4" /> {modoGravacao ? "Voltar ao quadro" : `Modo gravação (${filtrados.filter((c) => c.status === "gravar").length})`}
        </Button>
      </div>

      {modoGravacao ? (
        <ModoGravacao cards={filtrados.filter((c) => c.status === "gravar")} nomeConta={nomeConta} onGravado={(c) => mover(c, "editar")} onAbrir={setAberto} />
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-4">
          {COLUNAS.map((col, ci) => {
            const lista = filtrados.filter((c) => c.status === col.id).sort((a, b) => a.position - b.position);
            return (
              <div
                key={col.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => { const c = cards.find((x) => x.id === arrastando); if (c && c.status !== col.id) mover(c, col.id); setArrastando(null); }}
                className="flex w-72 shrink-0 flex-col rounded-xl bg-muted/50 p-2"
              >
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="text-sm font-semibold">{col.label}</span>
                  <span className="rounded-full bg-background px-2 text-xs text-muted-foreground">{lista.length}</span>
                </div>
                <div className="flex-1 space-y-2">
                  {lista.map((c) => (
                    <div
                      key={c.id}
                      draggable
                      onDragStart={() => setArrastando(c.id)}
                      onClick={() => setAberto(c)}
                      className="group cursor-pointer rounded-lg border border-border bg-card p-2.5 shadow-sm hover:border-primary/50"
                    >
                      <div className="mb-1 flex items-center gap-1.5">
                        <span className={`h-2 w-2 rounded-full ${PRIO[c.prioridade] ?? PRIO.normal}`} />
                        {c.account_slug && <span className="truncate text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{nomeConta(c.account_slug)}</span>}
                      </div>
                      <p className="text-sm font-medium leading-snug">{c.titulo}</p>
                      {c.objetivo && <p className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">🎯 {c.objetivo}</p>}
                      {c.ator && <p className="mt-0.5 text-[11px] font-medium">🎬 {c.ator}</p>}
                      <div className="mt-2 flex flex-wrap items-center gap-1 text-[10px]">
                        <span className="rounded bg-muted px-1.5 py-0.5">{c.formato}</span>
                        {c.redes.map((r) => <span key={r} className="rounded bg-primary/10 px-1.5 py-0.5 text-primary">{REDES.find((x) => x.id === r)?.label ?? r}</span>)}
                        {c.prazo && (
                          <span className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 ${c.prazo < hoje && !["publicado", "agendado"].includes(c.status) ? "bg-rose-500/15 text-rose-600" : c.prazo === hoje ? "bg-amber-500/15 text-amber-700" : "bg-muted"}`}>
                            <CalendarDays className="h-3 w-3" />{fmtPrazo(c.prazo)}
                          </span>
                        )}
                        {c.roteiro && <span title="Tem roteiro">📝</span>}
                        {c.ref_url && <a href={c.ref_url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} title="Referência" className="text-muted-foreground hover:text-primary"><Link2 className="h-3.5 w-3.5" /></a>}
                        {c.video_url && <a href={c.video_url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} title="Vídeo" className="text-muted-foreground hover:text-primary"><Film className="h-3.5 w-3.5" /></a>}
                        {c.post_url && <a href={c.post_url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} title="Post publicado" className="text-emerald-600"><ExternalLink className="h-3.5 w-3.5" /></a>}
                      </div>
                      <div className="mt-1.5 hidden justify-between group-hover:flex">
                        <button type="button" disabled={ci === 0} onClick={(e) => { e.stopPropagation(); mover(c, COLUNAS[ci - 1].id); }} className="rounded p-0.5 text-muted-foreground hover:bg-muted disabled:opacity-30" aria-label="Voltar etapa"><ChevronLeft className="h-4 w-4" /></button>
                        <button type="button" disabled={ci === COLUNAS.length - 1} onClick={(e) => { e.stopPropagation(); mover(c, COLUNAS[ci + 1].id); }} className="rounded p-0.5 text-muted-foreground hover:bg-muted disabled:opacity-30" aria-label="Próxima etapa"><ChevronRight className="h-4 w-4" /></button>
                      </div>
                    </div>
                  ))}
                </div>
                <NovoRapido status={col.id} conta={filtroConta} onCriado={carregar} />
              </div>
            );
          })}
        </div>
      )}

      {aberto && (
        <Detalhe
          card={cards.find((c) => c.id === aberto.id) ?? aberto}
          contas={contas}
          onSalvar={salvar}
          onFechar={() => setAberto(null)}
          onAcao={async (a) => {
            await fetch(`/api/conteudos/${aberto.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: a }) });
            setAberto(null);
            void carregar();
          }}
        />
      )}
    </div>
  );
}

function NovoRapido({ status, conta, onCriado }: { status: string; conta: string; onCriado: () => void }) {
  const [txt, setTxt] = useState("");
  const [aberto, setAberto] = useState(false);
  const criar = async () => {
    const titulos = txt.split("\n").map((t) => t.trim()).filter(Boolean);
    if (!titulos.length) return;
    await fetch("/api/conteudos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ titulos, status, account_slug: conta || null, redes: ["instagram"] }) });
    setTxt(""); setAberto(false); onCriado();
  };
  if (!aberto) return <button type="button" onClick={() => setAberto(true)} className="mt-2 flex w-full items-center gap-1 rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:bg-background"><Plus className="h-3.5 w-3.5" /> Adicionar</button>;
  return (
    <div className="mt-2 space-y-1.5">
      <textarea autoFocus value={txt} onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void criar(); } if (e.key === "Escape") setAberto(false); }}
        rows={3} placeholder={"Título do conteúdo (Enter cria)\nCole várias linhas = vários cards"} className="w-full rounded-md border border-border bg-card p-2 text-sm" />
      <div className="flex gap-1"><Button size="sm" onClick={criar}>Criar</Button><Button size="sm" variant="ghost" onClick={() => setAberto(false)}>Cancelar</Button></div>
    </div>
  );
}

function Detalhe({ card, contas, onSalvar, onFechar, onAcao }: { card: Card; contas: Conta[]; onSalvar: (id: string, d: Partial<Card>) => void; onFechar: () => void; onAcao: (a: string) => void }) {
  const [titulo, setTitulo] = useState(card.titulo);
  const [roteiro, setRoteiro] = useState(card.roteiro ?? "");
  const [tags, setTags] = useState(card.tags.join(", "));
  const [pedindo, setPedindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const s = (d: Partial<Card>) => onSalvar(card.id, d);

  const pedirRoteiro = async () => {
    setPedindo(true); setErro(null);
    const r = await fetch("/api/conteudos/roteiro", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conta: card.account_slug, titulo, formato: card.formato, redes: card.redes, ideia: roteiro, ref: card.ref_url, ator: card.ator, objetivo: card.objetivo }) });
    const j = await r.json();
    setPedindo(false);
    if (!j.ok) return setErro(j.error ?? "Falhou.");
    const novo = roteiro.trim() ? `${roteiro.trim()}\n\n--- Roteiro do Luiz ---\n${j.roteiro}` : j.roteiro;
    setRoteiro(novo); s({ roteiro: novo });
    if (card.status === "ideia") s({ status: "roteiro" });
  };

  const LinkCampo = ({ label, campo, placeholder }: { label: string; campo: "ref_url" | "video_url" | "post_url"; placeholder: string }) => (
    <div>
      <label className="mb-1 block text-xs font-medium text-muted-foreground">{label}</label>
      <div className="flex gap-1">
        <input defaultValue={card[campo] ?? ""} onBlur={(e) => { const v = e.target.value.trim() || null; if (v !== card[campo]) s({ [campo]: v } as Partial<Card>); }} placeholder={placeholder} className="h-9 min-w-0 flex-1 rounded-md border border-border bg-card px-2 text-sm" />
        {card[campo] && <a href={card[campo]!} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center rounded-md border border-border px-2 hover:bg-muted"><ExternalLink className="h-4 w-4" /></a>}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={onFechar}>
      <div className="h-full w-full max-w-xl overflow-y-auto bg-background p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start gap-2">
          <input value={titulo} onChange={(e) => setTitulo(e.target.value)} onBlur={() => titulo.trim() && titulo !== card.titulo && s({ titulo })} className="flex-1 bg-transparent text-lg font-semibold outline-none" />
          <button type="button" onClick={onFechar} className="rounded p-1 hover:bg-muted" aria-label="Fechar"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Etapa</label>
            <select value={card.status} onChange={(e) => s({ status: e.target.value })} className="h-9 w-full rounded-md border border-border bg-card px-2 text-sm">
              {COLUNAS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Marca</label>
            <select value={card.account_slug ?? ""} onChange={(e) => s({ account_slug: e.target.value || null })} className="h-9 w-full rounded-md border border-border bg-card px-2 text-sm">
              <option value="">—</option>
              {contas.map((c) => <option key={c.slug} value={c.slug}>{c.nome}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Formato</label>
            <select value={card.formato} onChange={(e) => s({ formato: e.target.value })} className="h-9 w-full rounded-md border border-border bg-card px-2 text-sm">
              {FORMATOS.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Prazo</label>
            <input type="date" value={card.prazo ?? ""} onChange={(e) => s({ prazo: e.target.value || null })} className="h-9 w-full rounded-md border border-border bg-card px-2 text-sm" />
          </div>
        </div>

        <div className="mt-3">
          <label className="mb-1 block text-xs font-medium text-muted-foreground">Redes</label>
          <div className="flex flex-wrap gap-1.5">
            {REDES.map((r) => {
              const on = card.redes.includes(r.id);
              return <button key={r.id} type="button" onClick={() => s({ redes: on ? card.redes.filter((x) => x !== r.id) : [...card.redes, r.id] })} className={`rounded-full border px-3 py-1 text-xs ${on ? "border-primary bg-primary/10 font-semibold" : "border-border"}`}>{r.label}</button>;
            })}
          </div>
        </div>
        <div className="mt-3">
          <label className="mb-1 block text-xs font-medium text-muted-foreground">Prioridade</label>
          <div className="flex gap-1.5">
            {["alta", "normal", "baixa"].map((p) => <button key={p} type="button" onClick={() => s({ prioridade: p })} className={`rounded-full border px-3 py-1 text-xs capitalize ${card.prioridade === p ? "border-primary bg-primary/10 font-semibold" : "border-border"}`}>{p}</button>)}
          </div>
        </div>

        <div className="mt-4 grid gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">🎬 Ator / quem grava</label>
            <input defaultValue={card.ator ?? ""} onBlur={(e) => { const v = e.target.value.trim() || null; if (v !== card.ator) s({ ator: v }); }} placeholder="Ex.: Tanaka, Bruninho, Nathália…" className="h-9 w-full rounded-md border border-border bg-card px-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">🎯 Objetivo do vídeo (pilar)</label>
            <textarea defaultValue={card.objetivo ?? ""} onBlur={(e) => { const v = e.target.value.trim() || null; if (v !== card.objetivo) s({ objetivo: v }); }} rows={2} placeholder="Ex.: Autoridade — mostrar bastidor da obra e gerar confiança" className="w-full rounded-md border border-border bg-card px-2 py-1.5 text-sm" />
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <LinkCampo label="Referência (link do vídeo que inspirou)" campo="ref_url" placeholder="https://instagram.com/reel/…" />
          <LinkCampo label="Vídeo gravado / editado (Drive, plataforma…)" campo="video_url" placeholder="https://drive.google.com/…" />
          <LinkCampo label="Post publicado" campo="post_url" placeholder="https://instagram.com/p/…" />
        </div>

        <div className="mt-4">
          <div className="mb-1 flex items-center justify-between">
            <label className="text-xs font-medium text-muted-foreground">Roteiro / anotações</label>
            <Button size="sm" variant="ghost" onClick={pedirRoteiro} disabled={pedindo}>{pedindo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} Pedir roteiro ao Luiz</Button>
          </div>
          <textarea value={roteiro} onChange={(e) => setRoteiro(e.target.value)} onBlur={() => roteiro !== (card.roteiro ?? "") && s({ roteiro })} rows={10} placeholder="Ideia, falas, gancho… (o Luiz usa isso como base)" className="w-full rounded-md border border-border bg-card p-2 text-sm" />
          {erro && <p className="text-xs text-rose-600">{erro}</p>}
        </div>
        <div className="mt-3">
          <label className="mb-1 block text-xs font-medium text-muted-foreground">Etiquetas (separe por vírgula)</label>
          <input value={tags} onChange={(e) => setTags(e.target.value)} onBlur={() => s({ tags: tags.split(",").map((t) => t.trim()).filter(Boolean) })} placeholder="série, gravar no escritório, trend" className="h-9 w-full rounded-md border border-border bg-card px-2 text-sm" />
        </div>

        <div className="mt-5 flex flex-wrap gap-2 border-t border-border pt-4">
          <Button size="sm" variant="outline" onClick={() => onAcao("duplicar")}><Copy className="h-3.5 w-3.5" /> Duplicar</Button>
          <a href="/videos" className="inline-flex h-8 items-center gap-2 rounded-md border border-border px-3 text-xs hover:bg-muted"><Film className="h-3.5 w-3.5" /> Editar no editor de vídeos</a>
          <a href="/postagens" className="inline-flex h-8 items-center gap-2 rounded-md border border-border px-3 text-xs hover:bg-muted"><CalendarDays className="h-3.5 w-3.5" /> Agendar em Postagens</a>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => confirm("Arquivar este conteúdo?") && onAcao("arquivar")}><Archive className="h-3.5 w-3.5" /> Arquivar</Button>
        </div>
      </div>
    </div>
  );
}

function ModoGravacao({ cards, nomeConta, onGravado, onAbrir }: { cards: Card[]; nomeConta: (s: string | null) => string; onGravado: (c: Card) => void; onAbrir: (c: Card) => void }) {
  if (!cards.length) return <p className="rounded-lg border border-dashed border-border p-10 text-center text-sm text-muted-foreground">Nada na coluna 🎥 Gravar. Arraste os conteúdos para lá quando forem gravar.</p>;
  const porMarca = cards.reduce<Record<string, Card[]>>((a, c) => { const k = nomeConta(c.account_slug) || "Sem marca"; (a[k] ??= []).push(c); return a; }, {});
  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">Roteiros na ordem de gravação, agrupados por marca. Gravou? Clique em <b>Gravado</b> e ele vai para ✂️ Editar.</p>
      {Object.entries(porMarca).map(([marca, lista]) => (
        <section key={marca}>
          <h2 className="mb-2 text-base font-semibold">{marca} <span className="text-sm font-normal text-muted-foreground">· {lista.length} conteúdo(s)</span></h2>
          <div className="grid gap-3 lg:grid-cols-2">
            {lista.map((c) => (
              <div key={c.id} className="rounded-xl border border-border bg-card p-4">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div>
                    <p className="text-lg font-semibold leading-tight">{c.titulo}</p>
                    <p className="text-xs text-muted-foreground">{c.formato}{c.redes.length ? ` · ${c.redes.join(", ")}` : ""}</p>
                  </div>
                  {c.ref_url && <a href={c.ref_url} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 text-xs text-primary hover:underline">Referência <ExternalLink className="h-3 w-3" /></a>}
                </div>
                <p className="whitespace-pre-line text-[15px] leading-relaxed">{c.roteiro || <span className="text-muted-foreground">Sem roteiro. Abra o card e peça ao Luiz.</span>}</p>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" onClick={() => onGravado(c)}><CheckCircle2 className="h-3.5 w-3.5" /> Gravado</Button>
                  <Button size="sm" variant="ghost" onClick={() => onAbrir(c)}>Abrir</Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
