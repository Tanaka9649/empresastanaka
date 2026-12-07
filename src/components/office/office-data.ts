/* Escritório 2D da PIER7: mapa, personagens e aparência padrão */

export const TILE = 16;
export const COLS = 38;
export const ROWS = 24;

export type Tile =
  | "wall"
  | "floor"
  | "office"
  | "room"
  | "meet"
  | "hall"
  | "desk"
  | "table"
  | "plant"
  | "sofa"
  | "board"
  | "door"
  | "lounge"
  | "tv"
  | "pingpong"
  | "reception"
  | "coffee"
  | "sofaseat";
export const SOLID: Tile[] = ["wall", "desk", "table", "plant", "sofa", "board", "tv", "pingpong", "reception", "coffee", "sofaseat"];

export type Look = {
  skin: string;
  hair: string;
  hairStyle: "curto" | "longo" | "coque" | "cacheado" | "careca" | "rabo";
  shirt: string;
  pants: string;
  glasses: boolean;
};

export type CharDef = {
  id: string;
  name: string;
  role: string;
  voice: "m" | "f";
  desk: { x: number; y: number };
  seat: { x: number; y: number };
  look: Look;
  /** Só anda pelo escritório (sem interação e sem reunião) */
  wanderer?: boolean;
  /** Fica parado sempre no mesmo lugar (sentado) */
  fixed?: boolean;
};

export const SKINS = ["#f6d5b8", "#e8b98f", "#c98e5f", "#a36a3e", "#6e4426"];
export const HAIRS = ["#1f1a17", "#4a2f1d", "#8a5a2b", "#c9a15b", "#b5462c", "#d9d4cc"];
export const CLOTHES = ["#1e3a8a", "#0f766e", "#7c2d12", "#4c0d36", "#111827", "#f8fafc", "#a16207", "#be185d", "#475569", "#15803d"];
export const HAIR_STYLES: Look["hairStyle"][] = ["curto", "longo", "coque", "cacheado", "rabo", "careca"];

export const PLAYER_ID = "tanaka";

export type Room = { id: string; label: string; x1: number; y1: number; x2: number; y2: number; door: { x: number; y: number } };
export const ROOMS: Room[] = [
  { id: "tanaka", label: "Sala do Tanaka", x1: 1, y1: 1, x2: 5, y2: 5, door: { x: 3, y: 6 } },
  { id: "ceo", label: "Sala do Bruno", x1: 7, y1: 1, x2: 11, y2: 5, door: { x: 9, y: 6 } },
  { id: "trafego", label: "Sala do Eric", x1: 13, y1: 1, x2: 17, y2: 5, door: { x: 15, y: 6 } },
  { id: "criativo", label: "Sala do Luiz", x1: 19, y1: 1, x2: 23, y2: 5, door: { x: 21, y: 6 } },
  { id: "social", label: "Sala do Anderson", x1: 25, y1: 1, x2: 29, y2: 5, door: { x: 27, y: 6 } },
  { id: "sdr", label: "Sala da Isabela", x1: 31, y1: 1, x2: 36, y2: 5, door: { x: 33, y: 6 } },
  { id: "agenda", label: "Sala da Letícia", x1: 1, y1: 10, x2: 6, y2: 14, door: { x: 7, y: 12 } },
];

export const CHARACTERS: CharDef[] = [
  {
    id: PLAYER_ID,
    name: "Tanaka",
    role: "Você",
    voice: "m",
    desk: { x: 4, y: 3 },
    seat: { x: 34, y: 12 },
    look: { skin: SKINS[1], hair: HAIRS[0], hairStyle: "curto", shirt: CLOTHES[4], pants: CLOTHES[8], glasses: false },
  },
  {
    id: "ceo",
    name: "Bruno",
    role: "CEO",
    voice: "m",
    desk: { x: 10, y: 3 },
    seat: { x: 26, y: 12 },
    look: { skin: SKINS[2], hair: HAIRS[0], hairStyle: "curto", shirt: CLOTHES[0], pants: CLOTHES[4], glasses: true },
  },
  {
    id: "trafego",
    name: "Eric",
    role: "Tráfego",
    voice: "m",
    desk: { x: 16, y: 3 },
    seat: { x: 28, y: 11 },
    look: { skin: SKINS[0], hair: HAIRS[2], hairStyle: "curto", shirt: CLOTHES[1], pants: CLOTHES[4], glasses: false },
  },
  {
    id: "criativo",
    name: "Luiz",
    role: "Criativo",
    voice: "m",
    desk: { x: 22, y: 3 },
    seat: { x: 30, y: 11 },
    look: { skin: SKINS[3], hair: HAIRS[0], hairStyle: "cacheado", shirt: CLOTHES[2], pants: CLOTHES[8], glasses: false },
  },
  {
    id: "social",
    name: "Anderson",
    role: "Social",
    voice: "m",
    desk: { x: 28, y: 3 },
    seat: { x: 32, y: 11 },
    look: { skin: SKINS[1], hair: HAIRS[1], hairStyle: "curto", shirt: CLOTHES[9], pants: CLOTHES[4], glasses: true },
  },
  {
    id: "sdr",
    name: "Isabela",
    role: "SDR",
    voice: "f",
    desk: { x: 34, y: 3 },
    seat: { x: 28, y: 14 },
    look: { skin: SKINS[2], hair: HAIRS[1], hairStyle: "longo", shirt: CLOTHES[7], pants: CLOTHES[4], glasses: false },
  },
  {
    id: "agenda",
    name: "Letícia",
    role: "Agenda",
    voice: "f",
    desk: { x: 4, y: 12 },
    seat: { x: 30, y: 14 },
    look: { skin: SKINS[0], hair: HAIRS[3], hairStyle: "rabo", shirt: CLOTHES[3], pants: CLOTHES[8], glasses: false },
  },
  {
    id: "dayane",
    name: "Dayane",
    role: "",
    voice: "f",
    desk: { x: 15, y: 8 },
    seat: { x: 15, y: 8 },
    wanderer: true,
    look: { skin: SKINS[1], hair: HAIRS[0], hairStyle: "longo", shirt: CLOTHES[4], pants: CLOTHES[4], glasses: false },
  },
  {
    id: "sembotina",
    name: "Sem Botina",
    role: "",
    voice: "m",
    desk: { x: 18, y: 10 },
    seat: { x: 18, y: 10 },
    fixed: true,
    look: { skin: SKINS[1], hair: HAIRS[5], hairStyle: "careca", shirt: "#8b6b4a", pants: "#3f3f46", glasses: true },
  },
];

export const MEETING_ROOM = { x1: 24, y1: 10, x2: 36, y2: 15 };
export const LOUNGE = { x1: 24, y1: 17, x2: 36, y2: 22 };
export const COPA = { x1: 1, y1: 16, x2: 7, y2: 22 };
export type LoungeSpot = { x: number; y: number; dir: "up" | "down" | "left" | "right"; act: "tv" | "ping" };
export const LOUNGE_SPOTS: LoungeSpot[] = [
  { x: 28, y: 20, dir: "up", act: "tv" },
  { x: 29, y: 20, dir: "up", act: "tv" },
  { x: 30, y: 20, dir: "up", act: "tv" },
  { x: 35, y: 18, dir: "down", act: "ping" },
  { x: 35, y: 21, dir: "up", act: "ping" },
];
/** Logo no piso da recepção (em tiles) */
export const LOGO_RUG = { x: 12, y: 13, size: 6 };
/** Áreas comuns por onde a Dayane circula */
export const WANDER_AREAS = [
  { x1: 1, y1: 7, x2: 36, y2: 8 },
  { x1: 9, y1: 10, x2: 22, y2: 21 },
  { x1: 2, y1: 17, x2: 6, y2: 21 },
];

export function buildMap(): Tile[][] {
  const m: Tile[][] = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => "floor" as Tile));
  const set = (x: number, y: number, t: Tile) => {
    if (x >= 0 && y >= 0 && x < COLS && y < ROWS) m[y][x] = t;
  };
  const fill = (x1: number, y1: number, x2: number, y2: number, t: Tile) => {
    for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) set(x, y, t);
  };
  fill(0, 0, COLS - 1, 0, "wall");
  fill(0, ROWS - 1, COLS - 1, ROWS - 1, "wall");
  fill(0, 0, 0, ROWS - 1, "wall");
  fill(COLS - 1, 0, COLS - 1, ROWS - 1, "wall");

  // Corredor, recepção e copa
  fill(1, 7, 36, 8, "hall");
  fill(8, 9, 22, 22, "hall");
  fill(1, 16, 7, 22, "hall");

  // Salas individuais (uma por agente)
  for (const r of ROOMS) fill(r.x1, r.y1, r.x2, r.y2, r.id === "tanaka" ? "office" : "room");
  fill(0, 6, COLS - 1, 6, "wall");
  for (const x of [6, 12, 18, 24, 30]) fill(x, 0, x, 6, "wall");
  fill(0, 9, 7, 9, "wall");
  fill(0, 15, 7, 15, "wall");
  fill(7, 9, 7, 15, "wall");
  for (const r of ROOMS) set(r.door.x, r.door.y, "door");

  for (const c of CHARACTERS) {
    if (c.wanderer || c.fixed) continue;
    set(c.desk.x, c.desk.y - 1, "desk");
    set(c.desk.x - 1, c.desk.y - 1, "desk");
  }
  for (const r of ROOMS) {
    set(r.x1, r.y1, "plant");
    set(r.x2, r.y2, "plant");
  }
  set(1, 5, "sofa");
  set(2, 5, "sofa");
  set(3, 0, "board");
  set(4, 0, "board");

  // Copa
  set(1, 16, "coffee");
  set(2, 16, "coffee");
  set(7, 22, "plant");

  // Recepção: sofá de espera (o Sem Botina fica sentado no meio)
  set(17, 10, "sofa");
  set(19, 10, "sofa");
  set(18, 10, "sofaseat");
  fill(12, 20, 15, 20, "reception");
  set(8, 10, "plant");
  set(22, 10, "plant");
  set(8, 22, "plant");
  set(22, 22, "plant");

  // Sala de reunião
  fill(23, 9, 23, 16, "wall");
  fill(23, 9, COLS - 1, 9, "wall");
  fill(23, 16, COLS - 1, 16, "wall");
  fill(24, 10, 36, 15, "meet");
  set(23, 12, "door");
  fill(27, 12, 33, 13, "table");
  set(24, 10, "plant");
  set(36, 15, "plant");

  // Sala de descanso
  fill(23, 16, 23, ROWS - 1, "wall");
  fill(24, 17, 36, 22, "lounge");
  set(23, 19, "door");
  set(28, 17, "tv");
  set(29, 17, "tv");
  set(30, 17, "tv");
  fill(27, 22, 31, 22, "sofa");
  set(35, 19, "pingpong");
  set(35, 20, "pingpong");
  set(24, 22, "plant");
  set(36, 22, "plant");

  return m;
}

export const inRect = (p: { x: number; y: number }, r: { x1: number; y1: number; x2: number; y2: number }) =>
  p.x >= r.x1 && p.x <= r.x2 && p.y >= r.y1 && p.y <= r.y2;
