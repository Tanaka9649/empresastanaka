"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Mic, MicOff, Send, Square, Volume2 } from "lucide-react";

/* Conversa por voz com os agentes.
   - Fora da reunião: toque no microfone, fale, o agente escolhido responde.
   - Na reunião (você dentro da sala): microfone aberto o tempo todo; diga o NOME do agente e só ele responde.
   - Interrupção: se você falar enquanto o agente fala, ele para. O eco da própria voz do agente é ignorado. */

type SRResult = { isFinal: boolean; 0: { transcript: string } };
type SR = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<SRResult> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};
const getSR = (): (new () => SR) | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

export const VOICE_AGENTS = [
  { id: "ceo", name: "Bruno", role: "CEO", alias: ["bruno"] },
  { id: "trafego", name: "Eric", role: "Tráfego", alias: ["eric", "erik", "erick", "eriko"] },
  { id: "criativo", name: "Luiz", role: "Criativo", alias: ["luiz", "luis"] },
  { id: "social", name: "Anderson", role: "Social", alias: ["anderson", "andersom"] },
  { id: "sdr", name: "Isabela", role: "SDR", alias: ["isabela", "isabella", "isabel"] },
  { id: "agenda", name: "Letícia", role: "Agenda", alias: ["leticia"] },
] as const;

const norm = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Agente citado pelo nome na frase (o primeiro que aparecer) */
function agentInText(text: string): string | null {
  const words = ` ${norm(text)} `;
  let best: { id: string; pos: number } | null = null;
  for (const a of VOICE_AGENTS)
    for (const al of a.alias) {
      const pos = words.indexOf(` ${al} `);
      if (pos >= 0 && (!best || pos < best.pos)) best = { id: a.id, pos };
    }
  return best?.id ?? null;
}

/** É eco da fala do agente? (a maior parte das palavras ouvidas está no texto que ele está falando) */
function isEcho(heard: string, spoken: string) {
  const h = norm(heard).split(" ").filter((w) => w.length > 2);
  if (h.length === 0) return true;
  const s = new Set(norm(spoken).split(" "));
  const hit = h.filter((w) => s.has(w)).length;
  return hit / h.length >= 0.3;
}

type Phase = "parado" | "ouvindo" | "pensando" | "falando";

/** Voz reserva do próprio navegador (Chrome tem vozes pt-BR do Google), com tom diferente por agente */
const BROWSER_VOICE: Record<string, { pitch: number; rate: number; female?: boolean }> = {
  ceo: { pitch: 0.95, rate: 1.05 },
  trafego: { pitch: 1.1, rate: 1.1 },
  criativo: { pitch: 0.85, rate: 1.0 },
  social: { pitch: 1.2, rate: 1.12 },
  sdr: { pitch: 1.05, rate: 1.05, female: true },
  agenda: { pitch: 1.15, rate: 1.0, female: true },
};
function pickBrowserVoice(female: boolean) {
  const all = typeof window !== "undefined" ? window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("pt")) : [];
  const br = all.filter((v) => v.lang.toLowerCase() === "pt-br");
  const pool = br.length ? br : all;
  const fem = pool.find((v) => /female|feminin|francisca|luciana|maria|thalita|vitoria|google português/i.test(v.name));
  const masc = pool.find((v) => /male|masculin|antonio|daniel|felipe/i.test(v.name) && !/female/i.test(v.name));
  return (female ? fem : masc) ?? pool[0] ?? null;
}
type Msg = { who: string; text: string };

export function VoicePanel({
  say,
  handsFree,
  onCommand,
  context,
}: {
  say: (id: string, text: string, ms?: number) => void;
  /** Reunião: microfone aberto e escolha do agente pelo nome */
  handsFree: boolean;
  /** Comandos do escritório (reunir / encerrar). Retorna a fala do Bruno ou null */
  onCommand: (text: string) => string | null;
  context: () => string;
}) {
  const [target, setTarget] = useState<string>("ceo");
  const [phase, setPhase] = useState<Phase>("parado");
  const [log, setLog] = useState<Msg[]>([]);
  const [typed, setTyped] = useState("");
  const [interim, setInterim] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const recRef = useRef<SR | null>(null);
  const listeningRef = useRef(false); // queremos o microfone aberto?
  const handsFreeRef = useRef(handsFree);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const spokenRef = useRef<{ text: string; until: number }>({ text: "", until: 0 });
  const phaseRef = useRef<Phase>("parado");
  const targetRef = useRef(target);
  const busyRef = useRef(false);
  const handleRef = useRef<(t: string) => void>(() => {});

  targetRef.current = target;
  const setP = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };
  const supported = typeof window !== "undefined" && !!getSR();
  const push = (m: Msg) => setLog((l) => [...l.slice(-9), m]);

  const browserSpeakingRef = useRef(false);
  const queueRef = useRef<{ agent: string; text: string }[]>([]);
  const drainingRef = useRef(false);
  const streamDoneRef = useRef(true);
  const genRef = useRef(0);
  const ttsDownRef = useRef(false); // voz do servidor falhou: usa a do navegador direto (sem esperar)
  const stopAudio = useCallback(() => {
    genRef.current++;
    queueRef.current = [];
    drainingRef.current = false;
    if (browserSpeakingRef.current && typeof window !== "undefined") {
      window.speechSynthesis.cancel();
      browserSpeakingRef.current = false;
    }
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.pause();
      audioRef.current = null;
    }
  }, []);

  /** Liga o reconhecimento (um único, reaproveitado) */
  const startRec = useCallback(() => {
    const SRc = getSR();
    if (!SRc || recRef.current) return;
    const r = new SRc();
    r.lang = "pt-BR";
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let txt = "";
      let final = false;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        txt += e.results[i][0].transcript;
        if (e.results[i].isFinal) final = true;
      }
      txt = txt.trim();
      if (!txt) return;
      const speaking = phaseRef.current === "falando" || Date.now() < spokenRef.current.until;
      // ignora o eco da voz do agente
      if (speaking && isEcho(txt, spokenRef.current.text)) return;
      // interrupção: você falou por cima → o agente para
      if (phaseRef.current === "falando" && norm(txt).split(" ").filter((w) => w.length > 2).length >= 3) {
        stopAudio();
        setP("ouvindo");
      }
      setInterim(txt);
      if (final) {
        setInterim("");
        handleRef.current(txt);
      }
    };
    r.onerror = (ev) => {
      if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
        setErr("Libere o microfone para este site no Chrome (ícone do cadeado → Microfone → Permitir).");
        listeningRef.current = false;
      }
    };
    r.onend = () => {
      recRef.current = null;
      // reabre sozinho enquanto quisermos o microfone aberto
      if (listeningRef.current) setTimeout(() => startRec(), 250);
      else if (phaseRef.current === "ouvindo") setP("parado");
    };
    recRef.current = r;
    try {
      r.start();
    } catch {
      recRef.current = null;
    }
  }, [stopAudio]);

  const stopRec = useCallback(() => {
    listeningRef.current = false;
    try {
      recRef.current?.abort();
    } catch {
      /* ignora */
    }
    recRef.current = null;
  }, []);

  /** Fala UMA frase e resolve quando ela termina */
  const playOne = useCallback(async (agent: string, text: string): Promise<void> => {
    if (!ttsDownRef.current) {
      try {
        const res = await fetch("/api/voz", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ agent, text }) });
        if (!res.ok) throw new Error();
        const url = URL.createObjectURL(await res.blob());
        const a = new Audio(url);
        audioRef.current = a;
        await new Promise<void>((resolve) => {
          const done = () => {
            URL.revokeObjectURL(url);
            if (audioRef.current === a) audioRef.current = null;
            resolve();
          };
          a.onended = done;
          a.onerror = done;
          a.onpause = done;
          a.play().catch(done);
        });
        return;
      } catch {
        ttsDownRef.current = true; // não tenta de novo nesta sessão: evita atraso a cada frase
      }
    }
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const cfg = BROWSER_VOICE[agent] ?? BROWSER_VOICE.ceo;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "pt-BR";
    const v = pickBrowserVoice(!!cfg.female);
    if (v) u.voice = v;
    u.pitch = cfg.pitch;
    u.rate = cfg.rate;
    browserSpeakingRef.current = true;
    await new Promise<void>((resolve) => {
      u.onend = () => resolve();
      u.onerror = () => resolve();
      window.speechSynthesis.speak(u);
    });
  }, []);

  /** Terminou toda a fala: volta a ouvir (reunião) ou fecha o microfone */
  const finishSpeech = useCallback(() => {
    spokenRef.current.until = Date.now() + 1200; // eco que ainda chega
    if (!handsFreeRef.current) {
      stopRec();
      if (phaseRef.current !== "pensando") setP("parado");
    } else if (phaseRef.current === "falando") setP("ouvindo");
  }, [stopRec]);

  /** Toca a fila de frases, uma atrás da outra, enquanto a resposta ainda chega */
  const drain = useCallback(async () => {
    if (drainingRef.current) return;
    drainingRef.current = true;
    const gen = genRef.current;
    while (gen === genRef.current) {
      const next = queueRef.current.shift();
      if (!next) {
        if (streamDoneRef.current) break;
        await new Promise((r) => setTimeout(r, 80)); // espera a próxima frase chegar
        continue;
      }
      setP("falando");
      if (!recRef.current) {
        listeningRef.current = true;
        startRec(); // microfone aberto para permitir interrupção
      }
      await playOne(next.agent, next.text);
    }
    if (gen === genRef.current) {
      drainingRef.current = false;
      finishSpeech();
    }
  }, [finishSpeech, playOne, startRec]);

  const enqueue = useCallback(
    (agent: string, text: string) => {
      const t = text.trim();
      if (!t) return;
      spokenRef.current = { text: `${spokenRef.current.until > Date.now() ? spokenRef.current.text + " " : ""}${t}`, until: Date.now() + 60_000 };
      queueRef.current.push({ agent, text: t });
      void drain();
    },
    [drain],
  );

  const speak = useCallback(
    async (agent: string, text: string) => {
      stopAudio();
      spokenRef.current = { text: "", until: 0 };
      streamDoneRef.current = true;
      enqueue(agent, text);
    },
    [enqueue, stopAudio],
  );

  const handle = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text) return;
      if (busyRef.current) return; // um pedido por vez
      setErr(null);
      push({ who: "Você", text });

      const cmd = onCommand(text);
      if (cmd) {
        push({ who: "Bruno", text: cmd });
        say("ceo", cmd, 5000);
        await speak("ceo", cmd);
        return;
      }

      // Na reunião: quem foi chamado pelo nome responde; sem nome, quem falou por último
      const named = agentInText(text);
      const agent = named ?? targetRef.current;
      if (named) setTarget(named);
      const name = VOICE_AGENTS.find((a) => a.id === agent)?.name ?? "Agente";

      busyRef.current = true;
      // fora da reunião o microfone fecha enquanto o agente pensa
      if (!handsFreeRef.current) stopRec();
      setP("pensando");
      say(agent, "…", 60000);
      // aviso imediato se a resposta demorar (dá sensação de conversa)
      const filler = setTimeout(() => {
        if (busyRef.current && !gotText) say(agent, "Deixa eu ver aqui…", 60000);
      }, 900);
      let gotText = false;
      try {
        stopAudio();
        spokenRef.current = { text: "", until: 0 };
        streamDoneRef.current = false;
        const res = await fetch(`/api/agente/${agent}?stream=1`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, context: context() }),
        });
        if (!res.ok || !res.body) {
          const j = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(j.error ?? "Sem resposta");
        }
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let full = "";
        let pending = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          const chunk = dec.decode(value, { stream: true });
          if (!chunk) continue;
          gotText = true;
          full += chunk;
          pending += chunk;
          say(agent, full, 60000);
          // fala cada frase assim que ela fica pronta
          const m = pending.match(/^([\s\S]*?[.!?…:;\n])(\s+|$)/);
          if (m && m[1].trim().length >= 12) {
            enqueue(agent, m[1].replace(/[*_`#>]/g, ""));
            pending = pending.slice(m[0].length);
          }
        }
        if (pending.trim()) enqueue(agent, pending.replace(/[*_`#>]/g, ""));
        streamDoneRef.current = true;
        clearTimeout(filler);
        full = full.trim();
        if (!full) throw new Error("O agente não respondeu.");
        push({ who: name, text: full });
        say(agent, full, Math.min(30000, 4000 + full.length * 70));
        busyRef.current = false;
        void drain();
      } catch (e) {
        clearTimeout(filler);
        streamDoneRef.current = true;
        busyRef.current = false;
        say(agent, "Não consegui responder agora.", 4000);
        setErr(e instanceof Error ? e.message : "Falha ao falar com o agente.");
        setP(listeningRef.current ? "ouvindo" : "parado");
      }
    },
    [context, drain, enqueue, onCommand, say, speak, stopAudio, stopRec],
  );
  handleRef.current = (t) => void handle(t);

  // Entrou/saiu da reunião: abre ou fecha o microfone automaticamente
  useEffect(() => {
    handsFreeRef.current = handsFree;
    if (handsFree) {
      listeningRef.current = true;
      if (phaseRef.current === "parado") setP("ouvindo");
      startRec();
    } else {
      stopRec();
      if (phaseRef.current === "ouvindo") setP("parado");
    }
  }, [handsFree, startRec, stopRec]);

  useEffect(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.getVoices();
  }, []);

  useEffect(
    () => () => {
      stopRec();
      stopAudio();
    },
    [stopAudio, stopRec],
  );

  /** Botão do microfone (fora da reunião) ou parar tudo */
  const onMic = () => {
    if (phaseRef.current === "falando") {
      stopAudio();
      setP(listeningRef.current ? "ouvindo" : "parado");
      return;
    }
    if (handsFree) return;
    if (listeningRef.current) {
      stopRec();
      setP("parado");
      return;
    }
    setErr(null);
    listeningRef.current = true;
    setP("ouvindo");
    startRec();
  };

  const status: Record<Phase, string> = handsFree
    ? {
        parado: "Reunião: microfone aberto",
        ouvindo: "Reunião: microfone aberto · diga o nome de quem deve responder",
        pensando: "Pensando…",
        falando: "Falando… (fale para interromper)",
      }
    : { parado: "Toque para falar", ouvindo: "Ouvindo… (toque para parar)", pensando: "Pensando…", falando: "Falando… (toque ou fale para interromper)" };

  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      {!handsFree ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground">Falar com:</span>
          {VOICE_AGENTS.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setTarget(a.id)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${target === a.id ? "bg-[#4c0d36] text-white" : "bg-muted text-muted-foreground hover:text-foreground"}`}
            >
              {a.name} · {a.role}
            </button>
          ))}
        </div>
      ) : (
        <p className="rounded-lg bg-[#4c0d36]/10 px-3 py-2 text-xs font-medium text-[#4c0d36] dark:text-pink-200">
          🎙️ Você está na reunião: o microfone fica aberto. Comece a frase com o nome (ex.: “Eric, como foi o tráfego ontem?”) e só ele responde.
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onMic}
          disabled={!supported || phase === "pensando"}
          className={`relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-white shadow-lg transition active:scale-95 disabled:opacity-50 ${
            phase === "ouvindo" ? "bg-rose-600" : phase === "falando" ? "bg-emerald-600" : "bg-gradient-to-b from-[#6b1450] to-[#4c0d36]"
          }`}
          aria-label={phase === "falando" ? "Parar a fala" : "Falar"}
        >
          {phase === "ouvindo" && <span className="absolute inset-0 animate-ping rounded-full bg-rose-500/30" />}
          {phase === "pensando" ? (
            <Loader2 className="h-6 w-6 animate-spin" />
          ) : phase === "falando" ? (
            <Square className="h-5 w-5" />
          ) : supported ? (
            <Mic className="h-6 w-6" />
          ) : (
            <MicOff className="h-6 w-6" />
          )}
        </button>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            {phase === "falando" && <Volume2 className="h-4 w-4 text-emerald-600" />}
            {supported ? status[phase] : "Reconhecimento de voz indisponível (use o Google Chrome)"}
          </p>
          <p className="truncate text-xs text-muted-foreground">{interim || (handsFree ? "Ex.: “Isabela, quantos leads entraram hoje?”" : "Ex.: “Bruno, reúne todo mundo na sala de reunião”")}</p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const t = typed.trim();
            setTyped("");
            if (t) void handle(t);
          }}
          className="flex w-full items-center gap-2 sm:w-auto"
        >
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="ou digite aqui…" className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm sm:w-64" />
          <button type="submit" className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted hover:bg-muted/70" aria-label="Enviar">
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>

      {err && <p className="mt-2 rounded-md bg-rose-500/10 px-3 py-1.5 text-xs text-rose-600">{err}</p>}
      {log.length > 0 && (
        <ul className="mt-3 max-h-52 space-y-1.5 overflow-y-auto border-t border-border pt-3 text-sm">
          {log.map((m, i) => (
            <li key={i}>
              <span className={`font-semibold ${m.who === "Você" ? "text-[#4c0d36] dark:text-pink-300" : ""}`}>{m.who}:</span> {m.text}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[11px] text-muted-foreground">Com fone de ouvido a conversa flui melhor: o microfone não escuta a voz dos agentes.</p>
    </div>
  );
}
