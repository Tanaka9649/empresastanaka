"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import { CalendarClock, CheckCircle2, ExternalLink, Film, ImageIcon, Loader2, RotateCcw, Sparkles, Trash2, Upload, X, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Midia = { url: string; tipo: "imagem" | "video"; nome: string };
type Conta = { slug: string; nome: string; ig_user: string | null; status: "ativo" | "pendente" };
type Post = {
  id: string; account_slug: string; conta: string; formato: string; legenda: string | null; legenda_aprovada: boolean;
  agendado_para: string | null; status: string; media: Midia[]; permalink: string | null; erro: string | null; origem: string; titulo: string | null;
  redes?: string[]; redes_status?: Record<string, { status: string; link?: string | null; erro?: string | null }>;
};
const REDES = [
  { id: "instagram", label: "Instagram" },
  { id: "facebook", label: "Facebook" },
  { id: "youtube", label: "YouTube" },
  { id: "tiktok", label: "TikTok" },
];

const FORMATOS = [
  { id: "auto", label: "Automático" },
  { id: "feed", label: "Feed (1 foto)" },
  { id: "carrossel", label: "Carrossel" },
  { id: "reels", label: "Reels" },
  { id: "story", label: "Story" },
];
const STATUS: Record<string, { label: string; cls: string }> = {
  rascunho: { label: "Rascunho", cls: "bg-muted text-muted-foreground" },
  agendado: { label: "Agendado", cls: "bg-sky-500/15 text-sky-600" },
  publicando: { label: "Publicando…", cls: "bg-amber-500/15 text-amber-600" },
  publicado: { label: "Publicado", cls: "bg-emerald-500/15 text-emerald-600" },
  erro: { label: "Erro", cls: "bg-rose-500/15 text-rose-600" },
  cancelado: { label: "Cancelado", cls: "bg-muted text-muted-foreground line-through" },
};

const fmtData = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "sem data";
const diaChave = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" }) : "Sem data");

function localAgoraMais(min: number) {
  const d = new Date(Date.now() + min * 60_000);
  d.setSeconds(0, 0);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function PostagensBoard() {
  const [contas, setContas] = useState<Conta[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; msg: string } | null>(null);

  // formulário
  const [conta, setConta] = useState("cp");
  const [formato, setFormato] = useState("auto");
  const [quando, setQuando] = useState(localAgoraMais(60));
  const [midias, setMidias] = useState<Midia[]>([]);
  const [enviando, setEnviando] = useState<string | null>(null);
  const [tema, setTema] = useState("");
  const [legenda, setLegenda] = useState("");
  const [aprovada, setAprovada] = useState(false);
  const [legendaPor, setLegendaPor] = useState<string | null>(null);
  const [pedindo, setPedindo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [disp, setDisp] = useState<Record<string, string[]>>({});
  // destinos: empresa -> redes escolhidas (o mesmo post vai para várias empresas/redes)
  const [destinos, setDestinos] = useState<Record<string, string[]>>({ cp: ["instagram"] });
  const slugsSel = Object.keys(destinos).filter((k) => destinos[k].length);
  const redes = [...new Set(slugsSel.flatMap((k) => destinos[k]))];
  const ttConta = slugsSel.find((k) => destinos[k].includes("tiktok")) ?? "";
  type Criador = { ok: boolean; nome?: string; usuario?: string; avatar?: string; privacidades?: string[]; max_seg?: number | null; comentario_off?: boolean; duet_off?: boolean; stitch_off?: boolean; error?: string };
  const [criador, setCriador] = useState<Criador | null>(null);
  const [tt, setTt] = useState({ privacy: "", comment: true, duet: true, stitch: true, divulgar: false, brand_organic: false, branded: false });
  const usaTiktok = !!ttConta;
  useEffect(() => {
    if (!usaTiktok) return;
    setCriador(null);
    fetch(`/api/tiktok/creator?conta=${ttConta}`, { cache: "no-store" }).then((r) => r.json()).then(setCriador).catch(() => setCriador({ ok: false, error: "falha ao consultar o TikTok" }));
  }, [usaTiktok, ttConta]);
  const inputRef = useRef<HTMLInputElement>(null);

  const carregar = useCallback(async () => {
    const r = await fetch("/api/postagens", { cache: "no-store" });
    if (r.ok) {
      const j = (await r.json()) as { contas: Conta[]; posts: Post[]; redes?: Record<string, string[]> };
      setContas(j.contas);
      setDisp(j.redes ?? {});
      setPosts(j.posts);
    }
    setCarregando(false);
  }, []);
  useEffect(() => {
    void carregar();
    const t = setInterval(carregar, 30_000);
    return () => clearInterval(t);
  }, [carregar]);

  const contaSel = contas.find((c) => c.slug === conta);
  const ativa = contaSel?.status === "ativo";
  const podeRedeDe = (slug: string, r: string) => (r === "instagram" ? contas.find((c) => c.slug === slug)?.status === "ativo" : (disp[slug] ?? []).includes(r));
  const alternar = (slug: string, r: string) => setDestinos((d) => {
    const at = d[slug] ?? [];
    let novo = at.includes(r) ? at.filter((x) => x !== r) : [...at, r];
    const out = { ...d, [slug]: novo };
    if (r === "tiktok" && novo.includes("tiktok")) for (const k of Object.keys(out)) if (k !== slug) out[k] = out[k].filter((x) => x !== "tiktok"); // 1 TikTok por vez
    novo = out[slug];
    if (novo.length) setConta(slug);
    return out;
  });

  const enviarArquivos = async (files: FileList | null) => {
    if (!files?.length) return;
    setAviso(null);
    for (const f of Array.from(files)) {
      if (midias.length >= 10) break;
      setEnviando(f.name);
      try {
        const blob = await upload(`postagens/${conta}/${f.name}`, f, { access: "public", handleUploadUrl: "/api/postagens/upload" });
        setMidias((m) => [...m, { url: blob.url, tipo: f.type.startsWith("video") ? "video" : "imagem", nome: f.name }]);
      } catch (e) {
        setAviso({ tipo: "erro", msg: `Falha ao enviar ${f.name}: ${e instanceof Error ? e.message : "erro"}` });
      }
    }
    setEnviando(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const pedirLuiz = async () => {
    setPedindo(true);
    setAviso(null);
    try {
      const r = await fetch("/api/postagens/legenda", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conta, formato, tema, legendaAtual: legenda, midias: midias.length }),
      });
      const j = (await r.json()) as { ok: boolean; legenda?: string; error?: string };
      if (!j.ok || !j.legenda) throw new Error(j.error ?? "Sem resposta");
      setLegenda(j.legenda);
      setLegendaPor("luiz");
      setAprovada(false);
    } catch (e) {
      setAviso({ tipo: "erro", msg: e instanceof Error ? e.message : "Falha ao falar com o Luiz." });
    }
    setPedindo(false);
  };

  const salvar = async (agendar: boolean) => {
    if (!slugsSel.length) return setAviso({ tipo: "erro", msg: "Escolha pelo menos uma empresa e rede." });
    setSalvando(true);
    setAviso(null);
    const ok: string[] = [], erros: string[] = [];
    for (const slug of slugsSel) {
      const rs = destinos[slug];
      const r = await fetch("/api/postagens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conta: slug, formato, legenda, legendaAprovada: aprovada, legendaPor: legendaPor ?? "tanaka",
          agendadoPara: quando ? new Date(quando).toISOString() : null, media: midias, titulo: tema.slice(0, 120) || null, agendar, redes: rs,
          tiktok: rs.includes("tiktok") ? { privacy: tt.privacy, comment: tt.comment, duet: tt.duet, stitch: tt.stitch, brand_organic: tt.divulgar && tt.brand_organic, branded: tt.divulgar && tt.branded } : undefined,
        }),
      });
      const j = (await r.json().catch(() => ({ ok: false }))) as { ok: boolean; error?: string };
      const nome = contas.find((c) => c.slug === slug)?.nome ?? slug;
      if (j.ok) ok.push(nome); else erros.push(`${nome}: ${j.error ?? "falhou"}`);
    }
    setSalvando(false);
    if (erros.length) {
      setAviso({ tipo: "erro", msg: `${ok.length ? `Salvo em ${ok.join(", ")}. ` : ""}Falhou — ${erros.join(" | ")}` });
      void carregar();
      return;
    }
    setAviso({ tipo: "ok", msg: agendar ? `Agendado para ${fmtData(new Date(quando).toISOString())} em ${ok.join(", ")}.` : `Rascunho salvo em ${ok.join(", ")}.` });
    setMidias([]);
    setLegenda("");
    setTema("");
    setAprovada(false);
    setLegendaPor(null);
    void carregar();
  };

  const acao = async (id: string, a: string) => {
    if (a === "excluir" && !confirm("Excluir esta postagem da fila?")) return;
    const r = await fetch(`/api/postagens/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: a }) });
    const j = (await r.json()) as { ok: boolean; error?: string };
    if (!j.ok) setAviso({ tipo: "erro", msg: j.error ?? "Falhou." });
    void carregar();
  };

  const grupos = useMemo(() => {
    const ord = [...posts].sort((a, b) => Date.parse(a.agendado_para ?? "2100-01-01") - Date.parse(b.agendado_para ?? "2100-01-01"));
    const proximos = ord.filter((p) => ["agendado", "publicando", "rascunho", "erro"].includes(p.status));
    const historico = ord.filter((p) => ["publicado", "cancelado"].includes(p.status)).reverse();
    const porDia = new Map<string, Post[]>();
    for (const p of proximos) {
      const k = diaChave(p.agendado_para);
      porDia.set(k, [...(porDia.get(k) ?? []), p]);
    }
    return { porDia: [...porDia.entries()], historico };
  }, [posts]);

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,440px)_1fr]">
      {/* Nova postagem */}
      <Card className="h-fit">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><CalendarClock className="h-4 w-4" /> Nova postagem</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Onde postar (marque quantas quiser)</label>
            <div className="divide-y divide-border rounded-lg border border-border">
              {contas.map((c) => {
                const sel = destinos[c.slug] ?? [];
                return (
                  <div key={c.slug} className={`flex flex-wrap items-center gap-1.5 px-2 py-1.5 ${sel.length ? "bg-primary/5" : ""}`}>
                    <span className={`w-28 shrink-0 truncate text-xs ${sel.length ? "font-semibold" : ""}`}>{c.nome}</span>
                    {REDES.map((r) => {
                      const pode = podeRedeDe(c.slug, r.id), on = sel.includes(r.id);
                      if (!pode) return null;
                      return (
                        <button key={r.id} type="button" onClick={() => alternar(c.slug, r.id)}
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] ${on ? "border-primary bg-primary/15 font-semibold" : "border-border hover:bg-muted"}`}>
                          {on ? "✓ " : ""}{r.label}
                        </button>
                      );
                    })}
                    {!podeRedeDe(c.slug, "tiktok") && ["pier7", "cp"].includes(c.slug) && <a href={`/api/tiktok/login?conta=${c.slug}`} className="text-[10px] text-primary hover:underline">conectar TikTok</a>}
                    {!REDES.some((r) => podeRedeDe(c.slug, r.id)) && <span className="text-[10px] text-muted-foreground">nenhuma rede conectada</span>}
                  </div>
                );
              })}
            </div>
            {(redes.includes("youtube") || redes.includes("tiktok")) && <p className="mt-1 text-[11px] text-muted-foreground">YouTube e TikTok só recebem o vídeo. No YouTube o título é o briefing (ou a 1ª linha da legenda).</p>}
            {usaTiktok && (
              <div className="mt-3 space-y-2 rounded-lg border border-border p-3 text-xs">
                <p className="font-semibold">Publicar no TikTok</p>
                {!criador && <p className="text-muted-foreground"><Loader2 className="inline h-3 w-3 animate-spin" /> Consultando a conta…</p>}
                {criador && !criador.ok && <p className="text-rose-600">TikTok: {criador.error}</p>}
                {criador?.ok && (
                  <>
                    <div className="flex items-center gap-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {criador.avatar && <img src={criador.avatar} alt="" className="h-8 w-8 rounded-full" />}
                      <div><p className="font-medium">{criador.nome}</p><p className="text-muted-foreground">@{criador.usuario} · vai postar nesta conta</p></div>
                    </div>
                    <label className="block">
                      <span className="mb-1 block text-muted-foreground">Quem pode ver este vídeo *</span>
                      <select value={tt.privacy} onChange={(e) => setTt({ ...tt, privacy: e.target.value })} className="h-8 w-full rounded-md border border-border bg-card px-2">
                        <option value="">Escolha…</option>
                        {(criador.privacidades ?? []).map((p) => (
                          <option key={p} value={p} disabled={tt.divulgar && tt.branded && p === "SELF_ONLY"}>
                            {({ PUBLIC_TO_EVERYONE: "Todos", MUTUAL_FOLLOW_FRIENDS: "Amigos", FOLLOWER_OF_CREATOR: "Seguidores", SELF_ONLY: "Somente eu" } as Record<string, string>)[p] ?? p}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="flex flex-wrap gap-3">
                      <label className={criador.comentario_off ? "opacity-40" : ""}><input type="checkbox" disabled={criador.comentario_off} checked={tt.comment && !criador.comentario_off} onChange={(e) => setTt({ ...tt, comment: e.target.checked })} /> Permitir comentários</label>
                      <label className={criador.duet_off ? "opacity-40" : ""}><input type="checkbox" disabled={criador.duet_off} checked={tt.duet && !criador.duet_off} onChange={(e) => setTt({ ...tt, duet: e.target.checked })} /> Dueto</label>
                      <label className={criador.stitch_off ? "opacity-40" : ""}><input type="checkbox" disabled={criador.stitch_off} checked={tt.stitch && !criador.stitch_off} onChange={(e) => setTt({ ...tt, stitch: e.target.checked })} /> Costura</label>
                    </div>
                    <label className="flex items-center gap-1.5"><input type="checkbox" checked={tt.divulgar} onChange={(e) => setTt({ ...tt, divulgar: e.target.checked })} /> Divulgar conteúdo comercial</label>
                    {tt.divulgar && (
                      <div className="ml-4 space-y-1">
                        <label className="block"><input type="checkbox" checked={tt.brand_organic} onChange={(e) => setTt({ ...tt, brand_organic: e.target.checked })} /> Sua marca (promove o próprio negócio) — rótulo &quot;Conteúdo promocional&quot;</label>
                        <label className="block"><input type="checkbox" checked={tt.branded} onChange={(e) => setTt({ ...tt, branded: e.target.checked, privacy: e.target.checked && tt.privacy === "SELF_ONLY" ? "" : tt.privacy })} /> Conteúdo de marca (parceria paga) — rótulo &quot;Parceria paga&quot;</label>
                        {!tt.brand_organic && !tt.branded && <p className="text-amber-700">Escolha pelo menos uma opção.</p>}
                      </div>
                    )}
                    {criador.max_seg && <p className="text-muted-foreground">Duração máxima nesta conta: {criador.max_seg}s.</p>}
                    <p className="text-muted-foreground">
                      Ao publicar, você concorda com a{" "}
                      {tt.divulgar && tt.branded ? <><a className="underline" href="https://www.tiktok.com/legal/page/global/bc-policy/en" target="_blank" rel="noreferrer">Política de Conteúdo de Marca</a> e a </> : null}
                      <a className="underline" href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en" target="_blank" rel="noreferrer">Confirmação de Uso de Música</a> do TikTok. Após publicar, o vídeo pode levar alguns minutos para aparecer no perfil.
                    </p>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Formato</label>
              <select value={formato} onChange={(e) => setFormato(e.target.value)} className="h-9 w-full rounded-md border border-border bg-card px-2 text-sm">
                {FORMATOS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Data e hora</label>
              <input type="datetime-local" value={quando} onChange={(e) => setQuando(e.target.value)} className="h-9 w-full rounded-md border border-border bg-card px-2 text-sm" />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Artes / vídeo ({midias.length}/10)</label>
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); void enviarArquivos(e.dataTransfer.files); }}
              className="rounded-lg border border-dashed border-border p-3"
            >
              {midias.length > 0 && (
                <div className="mb-3 grid grid-cols-4 gap-2">
                  {midias.map((m, i) => (
                    <div key={m.url} className="group relative aspect-square overflow-hidden rounded-md bg-muted">
                      {m.tipo === "video" ? (
                        <video src={m.url} className="h-full w-full object-cover" muted />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={m.url} alt={m.nome} className="h-full w-full object-cover" />
                      )}
                      <span className="absolute left-1 top-1 rounded bg-black/60 px-1 text-[10px] text-white">{i + 1}</span>
                      <button type="button" onClick={() => setMidias((x) => x.filter((y) => y.url !== m.url))} className="absolute right-1 top-1 rounded bg-black/60 p-0.5 text-white opacity-0 group-hover:opacity-100" aria-label="Remover">
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <input ref={inputRef} type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime" className="hidden" onChange={(e) => void enviarArquivos(e.target.files)} />
              <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => inputRef.current?.click()} disabled={!!enviando || midias.length >= 10}>
                {enviando ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Enviando {enviando}…</> : <><Upload className="h-3.5 w-3.5" /> Enviar ou arrastar arquivos</>}
              </Button>
              <p className="mt-1.5 text-[11px] text-muted-foreground">JPG, PNG ou MP4. Várias imagens = carrossel (na ordem acima).</p>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Briefing para o Luiz (tema, oferta, público)</label>
            <input value={tema} onChange={(e) => setTema(e.target.value)} placeholder="Ex.: lançamento do loteamento, foco em investidor" className="h-9 w-full rounded-md border border-border bg-card px-2 text-sm" />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-medium text-muted-foreground">Legenda {legendaPor === "luiz" && <span className="text-primary">· sugerida pelo Luiz</span>}</label>
              <Button type="button" variant="ghost" size="sm" onClick={pedirLuiz} disabled={pedindo}>
                {pedindo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {legenda ? "Pedir nova versão ao Luiz" : "Pedir legenda ao Luiz"}
              </Button>
            </div>
            <textarea
              value={legenda}
              onChange={(e) => { setLegenda(e.target.value); setAprovada(false); }}
              rows={8}
              placeholder={formato === "story" ? "Story não usa legenda" : "O Luiz sugere aqui; você edita e valida"}
              className="w-full rounded-md border border-border bg-card p-2 text-sm"
            />
            <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
              <label className="flex cursor-pointer items-center gap-1.5 text-sm text-foreground">
                <input type="checkbox" checked={aprovada} onChange={(e) => setAprovada(e.target.checked)} /> Validei a legenda
              </label>
              <span>{legenda.length}/2200</span>
            </div>
          </div>

          {aviso && (
            <p className={`rounded-md px-2 py-1.5 text-xs ${aviso.tipo === "ok" ? "bg-emerald-500/10 text-emerald-700" : "bg-rose-500/10 text-rose-700"}`}>{aviso.msg}</p>
          )}

          <div className="flex gap-2">
            <Button type="button" variant="outline" className="flex-1" onClick={() => salvar(false)} disabled={salvando}>Salvar rascunho</Button>
            <Button type="button" className="flex-1" onClick={() => salvar(true)} disabled={salvando || !slugsSel.length || (usaTiktok && (!criador?.ok || !tt.privacy || (tt.divulgar && !tt.brand_organic && !tt.branded)))}>
              {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarClock className="h-4 w-4" />} Agendar
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Fila */}
      <div className="space-y-6">
        <section>
          <h2 className="mb-2 text-sm font-semibold">Próximas postagens</h2>
          {carregando && <p className="text-sm text-muted-foreground">Carregando…</p>}
          {!carregando && grupos.porDia.length === 0 && <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Nada agendado. Monte a primeira postagem ao lado.</p>}
          <div className="space-y-4">
            {grupos.porDia.map(([dia, lista]) => (
              <div key={dia}>
                <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">{dia}</p>
                <div className="space-y-2">{lista.map((p) => <PostItem key={p.id} p={p} onAcao={acao} />)}</div>
              </div>
            ))}
          </div>
        </section>
        {grupos.historico.length > 0 && (
          <section>
            <h2 className="mb-2 text-sm font-semibold">Publicados e cancelados (30 dias)</h2>
            <div className="space-y-2">{grupos.historico.map((p) => <PostItem key={p.id} p={p} onAcao={acao} />)}</div>
          </section>
        )}
      </div>
    </div>
  );
}

function PostItem({ p, onAcao }: { p: Post; onAcao: (id: string, a: string) => void }) {
  const st = STATUS[p.status] ?? STATUS.rascunho;
  const capa = p.media[0];
  return (
    <div className="flex gap-3 rounded-lg border border-border bg-card p-3">
      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-md bg-muted">
        {capa ? (
          capa.tipo === "video" ? <div className="flex h-full items-center justify-center"><Film className="h-6 w-6 text-muted-foreground" /></div> : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={capa.url} alt="" className="h-full w-full object-cover" />
          )
        ) : <div className="flex h-full items-center justify-center"><ImageIcon className="h-6 w-6 text-muted-foreground" /></div>}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-sm">{p.conta}</span>
          <span className={`rounded px-1.5 py-0.5 font-medium ${st.cls}`}>{st.label}</span>
          <span className="text-muted-foreground">{FORMATOS.find((f) => f.id === p.formato)?.label ?? p.formato}{p.media.length > 1 ? ` · ${p.media.length} mídias` : ""}</span>
          <span className="text-muted-foreground">· {fmtData(p.agendado_para)}</span>
          {p.origem === "whatsapp" && <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-emerald-700">via WhatsApp</span>}
        </div>
        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{p.titulo || p.legenda || "—"}</p>
        {(p.redes ?? []).length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1 text-[10px]">
            {(p.redes ?? []).map((r) => {
              const st = r === "instagram" ? (p.status === "publicado" ? "publicado" : p.status === "erro" ? "erro" : null) : p.redes_status?.[r]?.status;
              const link = r === "instagram" ? p.permalink : p.redes_status?.[r]?.link;
              const cls = st === "publicado" ? "bg-emerald-500/15 text-emerald-700" : st === "erro" ? "bg-rose-500/15 text-rose-700" : st === "publicando" ? "bg-amber-500/15 text-amber-700" : "bg-muted text-muted-foreground";
              const txt = `${REDES.find((x) => x.id === r)?.label ?? r}${st === "publicado" ? " ✓" : st === "erro" ? " ✗" : st === "publicando" ? " …" : ""}`;
              return link ? <a key={r} href={link} target="_blank" rel="noreferrer" className={`rounded px-1.5 py-0.5 hover:underline ${cls}`}>{txt}</a>
                : <span key={r} title={p.redes_status?.[r]?.erro ?? ""} className={`rounded px-1.5 py-0.5 ${cls}`}>{txt}</span>;
            })}
          </div>
        )}
        {p.erro && <p className="mt-1 text-xs text-rose-600">⚠️ {p.erro}</p>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        {p.permalink && <a href={p.permalink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">Ver <ExternalLink className="h-3 w-3" /></a>}
        {p.status === "agendado" && p.origem === "plataforma" && <Button size="sm" variant="ghost" onClick={() => onAcao(p.id, "cancelar")}><XCircle className="h-3.5 w-3.5" /> Cancelar</Button>}
        {p.status === "erro" && <Button size="sm" variant="ghost" onClick={() => onAcao(p.id, "tentar_de_novo")}><RotateCcw className="h-3.5 w-3.5" /> Tentar de novo</Button>}
        {p.status === "rascunho" && <Button size="sm" variant="ghost" onClick={() => onAcao(p.id, "agendar")}><CheckCircle2 className="h-3.5 w-3.5" /> Agendar</Button>}
        {["rascunho", "erro", "cancelado"].includes(p.status) && <Button size="sm" variant="ghost" onClick={() => onAcao(p.id, "excluir")}><Trash2 className="h-3.5 w-3.5" /></Button>}
      </div>
    </div>
  );
}
