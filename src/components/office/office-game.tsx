"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Gamepad2, Megaphone, Palette, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CHARACTERS,
  CLOTHES,
  COLS,
  HAIRS,
  HAIR_STYLES,
  MEETING_ROOM,
  PLAYER_ID,
  ROWS,
  SKINS,
  SOLID,
  TILE,
  buildMap,
  inRect,
  type Look,
} from "./office-data";
import { drawBubble, drawChar, drawLabel, drawMap, type Dir } from "./office-draw";

const SCALE = 3;
const SPEED = 5.5; // tiles por segundo
const STORE_KEY = "tmc-escritorio-v1";

type P = { x: number; y: number };
type Ent = {
  id: string;
  name: string;
  role: string;
  pos: P; // posição em tiles (float)
  tile: P; // tile atual (inteiro)
  path: P[];
  dir: Dir;
  walkT: number;
};
type MeetingState = "livre" | "reunindo" | "em_reuniao" | "voltando";

const MAP = buildMap();
const walkable = (x: number, y: number) => x >= 0 && y >= 0 && x < COLS && y < ROWS && !SOLID.includes(MAP[y][x]);

function bfs(from: P, to: P): P[] {
  if (from.x === to.x && from.y === to.y) return [];
  const key = (p: P) => p.y * COLS + p.x;
  const prev = new Map<number, number>();
  const q: P[] = [from];
  prev.set(key(from), -1);
  while (q.length) {
    const c = q.shift()!;
    if (c.x === to.x && c.y === to.y) break;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const n = { x: c.x + dx, y: c.y + dy };
      if (!walkable(n.x, n.y) || prev.has(key(n))) continue;
      prev.set(key(n), key(c));
      q.push(n);
    }
  }
  if (!prev.has(key(to))) return [];
  const out: P[] = [];
  let k = key(to);
  while (k !== key(from)) {
    out.unshift({ x: k % COLS, y: Math.floor(k / COLS) });
    k = prev.get(k)!;
  }
  return out;
}

type Looks = Record<string, Look>;
type Names = Record<string, string>;

function loadSaved(): { looks: Looks; names: Names } {
  const looks: Looks = Object.fromEntries(CHARACTERS.map((c) => [c.id, c.look]));
  const names: Names = Object.fromEntries(CHARACTERS.map((c) => [c.id, c.name]));
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const s = JSON.parse(raw) as { looks?: Looks; names?: Names };
      Object.assign(looks, s.looks ?? {});
      Object.assign(names, s.names ?? {});
    }
  } catch {
    /* sem armazenamento: usa o padrão */
  }
  return { looks, names };
}

export function OfficeGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const entsRef = useRef<Ent[]>([]);
  const keysRef = useRef<Set<string>>(new Set());
  const bubblesRef = useRef<Record<string, { text: string; until: number }>>({});
  const looksRef = useRef<Looks>(Object.fromEntries(CHARACTERS.map((c) => [c.id, c.look])));
  const namesRef = useRef<Names>(Object.fromEntries(CHARACTERS.map((c) => [c.id, c.name])));
  const meetingRef = useRef<MeetingState>("livre");
  const controlRef = useRef(false);
  const wasInRoomRef = useRef(false);

  const [control, setControl] = useState(false);
  const [meeting, setMeeting] = useState<MeetingState>("livre");
  const [editing, setEditing] = useState<string | null>(null);
  const [, force] = useState(0);

  const say = useCallback((id: string, text: string, ms = 5000) => {
    bubblesRef.current[id] = { text, until: performance.now() + ms };
  }, []);

  const setMeet = useCallback((m: MeetingState) => {
    meetingRef.current = m;
    setMeeting(m);
  }, []);

  /** Bruno reúne todo mundo na sala de reunião */
  const callMeeting = useCallback(
    (byVoice = false) => {
      if (meetingRef.current === "reunindo" || meetingRef.current === "em_reuniao") return;
      if (byVoice) say("ceo", "Tudo bem, senhor! Vou reunir o pessoal na sala de reunião.");
      else say("ceo", "Pessoal, reunião diária! Todos para a sala.");
      setMeet("reunindo");
      for (const e of entsRef.current) {
        if (e.id === PLAYER_ID) continue;
        const def = CHARACTERS.find((c) => c.id === e.id)!;
        e.path = bfs(e.tile, def.seat);
      }
    },
    [say, setMeet],
  );

  const endMeeting = useCallback(() => {
    say("ceo", "Reunião encerrada. Bom trabalho, time!");
    setMeet("voltando");
    for (const e of entsRef.current) {
      if (e.id === PLAYER_ID) continue;
      const def = CHARACTERS.find((c) => c.id === e.id)!;
      e.path = bfs(e.tile, def.desk);
    }
  }, [say, setMeet]);

  // Inicialização
  useEffect(() => {
    const saved = loadSaved();
    looksRef.current = saved.looks;
    namesRef.current = saved.names;
    entsRef.current = CHARACTERS.map((c) => ({
      id: c.id,
      name: c.name,
      role: c.role,
      pos: { ...c.desk },
      tile: { ...c.desk },
      path: [],
      dir: c.id === PLAYER_ID ? "down" : "up",
      walkT: 0,
    }));
    force((n) => n + 1);
    say("ceo", "Bom dia, Tanaka! Quando quiser, é só chamar a reunião.", 6000);
  }, [say]);

  // Teclado
  useEffect(() => {
    const MOVE = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "a", "s", "d", "W", "A", "S", "D"];
    const down = (e: KeyboardEvent) => {
      if (!controlRef.current) return;
      if (e.key === "Escape") {
        controlRef.current = false;
        setControl(false);
        keysRef.current.clear();
        return;
      }
      if (MOVE.includes(e.key)) {
        e.preventDefault();
        keysRef.current.add(e.key.toLowerCase());
      }
    };
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  // Laço do jogo
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.width = COLS * TILE * SCALE;
    canvas.height = ROWS * TILE * SCALE;
    let raf = 0;
    let last = performance.now();

    const occupied = (x: number, y: number, self: Ent) =>
      entsRef.current.some((o) => o !== self && o.tile.x === x && o.tile.y === y && o.path.length === 0);

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      // Entrada do jogador
      const player = entsRef.current.find((e) => e.id === PLAYER_ID);
      if (player && player.path.length === 0 && controlRef.current) {
        const k = keysRef.current;
        let d: P | null = null;
        let dir: Dir | null = null;
        if (k.has("arrowup") || k.has("w")) [d, dir] = [{ x: 0, y: -1 }, "up"];
        else if (k.has("arrowdown") || k.has("s")) [d, dir] = [{ x: 0, y: 1 }, "down"];
        else if (k.has("arrowleft") || k.has("a")) [d, dir] = [{ x: -1, y: 0 }, "left"];
        else if (k.has("arrowright") || k.has("d")) [d, dir] = [{ x: 1, y: 0 }, "right"];
        if (d && dir) {
          player.dir = dir;
          const n = { x: player.tile.x + d.x, y: player.tile.y + d.y };
          if (walkable(n.x, n.y) && !occupied(n.x, n.y, player)) player.path = [n];
        }
      }

      // Movimento de todos
      for (const e of entsRef.current) {
        const next = e.path[0];
        if (!next) continue;
        const dx = next.x - e.pos.x;
        const dy = next.y - e.pos.y;
        if (Math.abs(dx) > Math.abs(dy)) e.dir = dx > 0 ? "right" : "left";
        else if (dy !== 0) e.dir = dy > 0 ? "down" : "up";
        const dist = Math.hypot(dx, dy);
        const mv = SPEED * dt;
        e.walkT += dt;
        if (dist <= mv) {
          e.pos = { ...next };
          e.tile = { ...next };
          e.path.shift();
        } else {
          e.pos = { x: e.pos.x + (dx / dist) * mv, y: e.pos.y + (dy / dist) * mv };
        }
      }

      // Regras da reunião
      // Entrar na sala de reunião (vindo de fora) chama a reunião diária
      const inRoom = !!player && inRect(player.tile, MEETING_ROOM);
      if (inRoom && !wasInRoomRef.current && meetingRef.current === "livre") callMeeting(false);
      wasInRoomRef.current = inRoom;
      const agents = entsRef.current.filter((e) => e.id !== PLAYER_ID);
      if (meetingRef.current === "reunindo" && agents.every((a) => a.path.length === 0)) {
        for (const a of agents) a.dir = a.pos.x < 24 ? "right" : a.pos.x > 26 ? "left" : a.pos.y < 5 ? "down" : "up";
        setMeet("em_reuniao");
        say("ceo", "Todos aqui. Vamos começar a reunião diária! Eric, os números do tráfego.", 7000);
        setTimeout(() => say("trafego", "Pode deixar, Bruno! Já trago gasto, leads e CPL de cada cliente.", 6000), 2500);
      }
      if (meetingRef.current === "voltando" && agents.every((a) => a.path.length === 0)) {
        for (const a of agents) a.dir = "up";
        setMeet("livre");
      }

      // Desenho
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      ctx.imageSmoothingEnabled = false;
      drawMap(ctx, MAP);
      const sorted = [...entsRef.current].sort((a, b) => a.pos.y - b.pos.y);
      for (const e of sorted) {
        const moving = e.path.length > 0;
        const frame = moving ? Math.floor(e.walkT * 8) : 0;
        const bob = moving ? 0 : Math.sin(now / 500 + e.pos.x) > 0.95 ? -1 : 0;
        drawChar(ctx, looksRef.current[e.id], e.pos.x * TILE, e.pos.y * TILE, e.dir, frame, bob);
      }
      for (const e of sorted) {
        const name = namesRef.current[e.id] ?? e.name;
        // Na sala de reunião os lugares são próximos: mostra só o nome, alternando a altura para não sobrepor
        const crowded = inRect(e.tile, MEETING_ROOM);
        const text = e.id === PLAYER_ID ? `${name} (você)` : crowded ? name : `${name} · ${e.role}`;
        const dy = crowded && Math.round(e.pos.x) % 2 === 1 ? 9 : 0;
        drawLabel(ctx, text, e.pos.x * TILE + 8, e.pos.y * TILE - 15 - dy, e.id === PLAYER_ID);
      }
      for (const e of sorted) {
        const b = bubblesRef.current[e.id];
        if (b && b.until > now) drawBubble(ctx, b.text, e.pos.x * TILE + 8, e.pos.y * TILE - 16);
      }
      // Placas das salas
      drawLabel(ctx, "Sala do Tanaka", 5 * TILE, 1 * TILE + 2);
      drawLabel(ctx, "Sala de reunião", 25 * TILE, 1 * TILE + 2);

      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [callMeeting, say, setMeet]);

  const toggleControl = () => {
    const v = !controlRef.current;
    controlRef.current = v;
    setControl(v);
    keysRef.current.clear();
    if (v) canvasRef.current?.focus();
  };

  // Botões de direção (toque)
  const press = (k: string, on: boolean) => {
    if (!controlRef.current) {
      controlRef.current = true;
      setControl(true);
    }
    if (on) keysRef.current.add(k);
    else keysRef.current.delete(k);
  };

  const saveLooks = () => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ looks: looksRef.current, names: namesRef.current }));
    } catch {
      /* ignora */
    }
  };
  const updateLook = (id: string, patch: Partial<Look>) => {
    looksRef.current = { ...looksRef.current, [id]: { ...looksRef.current[id], ...patch } };
    saveLooks();
    force((n) => n + 1);
  };

  const status: Record<MeetingState, string> = {
    livre: "Escritório em funcionamento",
    reunindo: "Bruno está reunindo o time na sala de reunião…",
    em_reuniao: "Reunião diária em andamento",
    voltando: "Time voltando para as mesas",
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={toggleControl} variant={control ? "primary" : "outline"}>
          <Gamepad2 className="h-4 w-4" /> {control ? "Controlando (Esc para soltar)" : "Controlar personagem"}
        </Button>
        {meeting === "em_reuniao" || meeting === "reunindo" ? (
          <Button variant="outline" onClick={endMeeting}>
            <Users className="h-4 w-4" /> Encerrar reunião
          </Button>
        ) : (
          <Button variant="outline" onClick={() => callMeeting(true)}>
            <Megaphone className="h-4 w-4" /> Bruno, reúne todo mundo
          </Button>
        )}
        <Button variant="outline" onClick={() => setEditing(editing ? null : PLAYER_ID)}>
          <Palette className="h-4 w-4" /> Personalizar
        </Button>
        <span className="ml-auto rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">{status[meeting]}</span>
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-black/5">
        <canvas
          ref={canvasRef}
          tabIndex={0}
          onClick={() => {
            if (!controlRef.current) toggleControl();
          }}
          className="block w-full outline-none"
          style={{ imageRendering: "pixelated", aspectRatio: `${COLS} / ${ROWS}` }}
          aria-label="Escritório 2D dos agentes"
        />
      </div>

      <div className="flex items-center justify-between gap-4">
        <p className="text-xs text-muted-foreground">
          Setas ou WASD para andar. Entre na <strong>sala de reunião</strong> para começar a reunião diária. Clique no mapa para controlar.
        </p>
        <div className="grid grid-cols-3 gap-1 md:hidden" aria-label="Direcional">
          <span />
          <DBtn onDown={() => press("arrowup", true)} onUp={() => press("arrowup", false)} icon={<ArrowUp className="h-4 w-4" />} />
          <span />
          <DBtn onDown={() => press("arrowleft", true)} onUp={() => press("arrowleft", false)} icon={<ArrowLeft className="h-4 w-4" />} />
          <DBtn onDown={() => press("arrowdown", true)} onUp={() => press("arrowdown", false)} icon={<ArrowDown className="h-4 w-4" />} />
          <DBtn onDown={() => press("arrowright", true)} onUp={() => press("arrowright", false)} icon={<ArrowRight className="h-4 w-4" />} />
        </div>
      </div>

      {editing && (
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="mb-3 flex flex-wrap gap-1.5">
            {CHARACTERS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setEditing(c.id)}
                className={`rounded-full px-3 py-1 text-xs ${editing === c.id ? "bg-brand text-white" : "bg-muted text-muted-foreground"}`}
              >
                {namesRef.current[c.id] ?? c.name} · {c.role}
              </button>
            ))}
          </div>
          <LookEditor
            look={looksRef.current[editing]}
            name={namesRef.current[editing] ?? ""}
            onName={(n) => {
              namesRef.current = { ...namesRef.current, [editing]: n.slice(0, 16) };
              saveLooks();
              force((x) => x + 1);
            }}
            onChange={(p) => updateLook(editing, p)}
          />
        </div>
      )}
    </div>
  );
}

function DBtn({ onDown, onUp, icon }: { onDown: () => void; onUp: () => void; icon: React.ReactNode }) {
  return (
    <button
      type="button"
      onPointerDown={onDown}
      onPointerUp={onUp}
      onPointerLeave={onUp}
      className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-card active:bg-muted"
    >
      {icon}
    </button>
  );
}

function Swatches({ colors, value, onPick }: { colors: string[]; value: string; onPick: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onPick(c)}
          aria-label={c}
          className={`h-7 w-7 rounded-md border ${value === c ? "ring-2 ring-brand ring-offset-1" : "border-border"}`}
          style={{ background: c }}
        />
      ))}
    </div>
  );
}

function LookEditor({ look, name, onName, onChange }: { look: Look; name: string; onName: (n: string) => void; onChange: (p: Partial<Look>) => void }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <label className="space-y-1.5 text-xs">
        <span className="font-medium">Nome exibido</span>
        <input value={name} onChange={(e) => onName(e.target.value)} className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm" />
      </label>
      <div className="space-y-1.5 text-xs">
        <span className="font-medium">Penteado</span>
        <div className="flex flex-wrap gap-1.5">
          {HAIR_STYLES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onChange({ hairStyle: s })}
              className={`rounded-md px-2.5 py-1 capitalize ${look.hairStyle === s ? "bg-brand text-white" : "bg-muted"}`}
            >
              {s}
            </button>
          ))}
          <button type="button" onClick={() => onChange({ glasses: !look.glasses })} className={`rounded-md px-2.5 py-1 ${look.glasses ? "bg-brand text-white" : "bg-muted"}`}>
            Óculos
          </button>
        </div>
      </div>
      <div className="space-y-1.5 text-xs">
        <span className="font-medium">Pele</span>
        <Swatches colors={SKINS} value={look.skin} onPick={(c) => onChange({ skin: c })} />
      </div>
      <div className="space-y-1.5 text-xs">
        <span className="font-medium">Cabelo</span>
        <Swatches colors={HAIRS} value={look.hair} onPick={(c) => onChange({ hair: c })} />
      </div>
      <div className="space-y-1.5 text-xs">
        <span className="font-medium">Camisa</span>
        <Swatches colors={CLOTHES} value={look.shirt} onPick={(c) => onChange({ shirt: c })} />
      </div>
      <div className="space-y-1.5 text-xs">
        <span className="font-medium">Calça</span>
        <Swatches colors={CLOTHES} value={look.pants} onPick={(c) => onChange({ pants: c })} />
      </div>
    </div>
  );
}
