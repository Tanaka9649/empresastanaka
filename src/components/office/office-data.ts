/* Escritório 2D dos agentes: mapa, personagens e aparência padrão */

export const TILE = 16;
export const COLS = 30;
export const ROWS = 18;

export type Tile = "wall" | "floor" | "office" | "meet" | "desk" | "table" | "plant" | "sofa" | "board" | "door" | "lounge" | "tv" | "pingpong";
export const SOLID: Tile[] = ["wall", "desk", "table", "plant", "sofa", "board", "tv", "pingpong"];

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
  desk: { x: number; y: number }; // onde fica sentado no dia a dia
  seat: { x: number; y: number }; // lugar na sala de reunião
  look: Look;
};

export const SKINS = ["#f6d5b8", "#e8b98f", "#c98e5f", "#a36a3e", "#6e4426"];
export const HAIRS = ["#1f1a17", "#4a2f1d", "#8a5a2b", "#c9a15b", "#b5462c", "#d9d4cc"];
export const CLOTHES = ["#1e3a8a", "#0f766e", "#7c2d12", "#4c0d36", "#111827", "#f8fafc", "#a16207", "#be185d", "#475569", "#15803d"];
export const HAIR_STYLES: Look["hairStyle"][] = ["curto", "longo", "coque", "cacheado", "rabo", "careca"];

export const PLAYER_ID = "tanaka";

export const CHARACTERS: CharDef[] = [
  {
    id: PLAYER_ID,
    name: "Tanaka",
    role: "Você",
    voice: "m",
    desk: { x: 4, y: 4 },
    seat: { x: 25, y: 9 },
    look: { skin: SKINS[1], hair: HAIRS[0], hairStyle: "curto", shirt: CLOTHES[4], pants: CLOTHES[8], glasses: false },
  },
  {
    id: "ceo",
    name: "Bruno",
    role: "CEO",
    voice: "m",
    desk: { x: 15, y: 4 },
    seat: { x: 25, y: 3 },
    look: { skin: SKINS[2], hair: HAIRS[0], hairStyle: "curto", shirt: CLOTHES[0], pants: CLOTHES[4], glasses: true },
  },
  {
    id: "trafego",
    name: "Eric",
    role: "Tráfego",
    voice: "m",
    desk: { x: 3, y: 11 },
    seat: { x: 22, y: 5 },
    look: { skin: SKINS[0], hair: HAIRS[2], hairStyle: "curto", shirt: CLOTHES[1], pants: CLOTHES[4], glasses: false },
  },
  {
    id: "criativo",
    name: "Luiz",
    role: "Criativo",
    voice: "m",
    desk: { x: 8, y: 11 },
    seat: { x: 22, y: 7 },
    look: { skin: SKINS[3], hair: HAIRS[0], hairStyle: "cacheado", shirt: CLOTHES[2], pants: CLOTHES[8], glasses: false },
  },
  {
    id: "social",
    name: "Anderson",
    role: "Social",
    voice: "m",
    desk: { x: 13, y: 11 },
    seat: { x: 28, y: 5 },
    look: { skin: SKINS[1], hair: HAIRS[1], hairStyle: "curto", shirt: CLOTHES[9], pants: CLOTHES[4], glasses: true },
  },
  {
    id: "sdr",
    name: "Isabela",
    role: "SDR",
    voice: "f",
    desk: { x: 3, y: 15 },
    seat: { x: 28, y: 7 },
    look: { skin: SKINS[2], hair: HAIRS[1], hairStyle: "longo", shirt: CLOTHES[7], pants: CLOTHES[4], glasses: false },
  },
  {
    id: "agenda",
    name: "Letícia",
    role: "Agenda",
    voice: "f",
    desk: { x: 8, y: 15 },
    seat: { x: 24, y: 3 },
    look: { skin: SKINS[0], hair: HAIRS[3], hairStyle: "rabo", shirt: CLOTHES[3], pants: CLOTHES[8], glasses: false },
  },
];

/** Sala de descanso (canto inferior direito) e os lugares de lazer */
export const LOUNGE = { x1: 21, y1: 12, x2: 28, y2: 16 };
export type LoungeSpot = { x: number; y: number; dir: "up" | "down" | "left" | "right"; act: "tv" | "ping" };
export const LOUNGE_SPOTS: LoungeSpot[] = [
  { x: 23, y: 15, dir: "up", act: "tv" },
  { x: 24, y: 15, dir: "up", act: "tv" },
  { x: 25, y: 15, dir: "up", act: "tv" },
  { x: 27, y: 12, dir: "down", act: "ping" },
  { x: 27, y: 15, dir: "up", act: "ping" },
];

/** Sala de reunião (área que dispara a reunião quando você entra) */
export const MEETING_ROOM = { x1: 21, y1: 1, x2: 28, y2: 10 };
/** Sua sala */
export const MY_OFFICE = { x1: 1, y1: 1, x2: 8, y2: 6 };

export function buildMap(): Tile[][] {
  const m: Tile[][] = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => "floor" as Tile));
  const set = (x: number, y: number, t: Tile) => {
    if (x >= 0 && y >= 0 && x < COLS && y < ROWS) m[y][x] = t;
  };
  // Paredes externas
  for (let x = 0; x < COLS; x++) {
    set(x, 0, "wall");
    set(x, ROWS - 1, "wall");
  }
  for (let y = 0; y < ROWS; y++) {
    set(0, y, "wall");
    set(COLS - 1, y, "wall");
  }
  // Sua sala (canto superior esquerdo)
  for (let y = 1; y <= 6; y++) for (let x = 1; x <= 8; x++) set(x, y, "office");
  for (let x = 0; x <= 9; x++) set(x, 7, "wall");
  for (let y = 0; y <= 7; y++) set(9, y, "wall");
  set(5, 7, "door");
  set(4, 3, "desk");
  set(5, 3, "desk");
  set(1, 1, "plant");
  set(8, 1, "plant");
  set(1, 6, "sofa");
  set(2, 6, "sofa");
  set(6, 0, "board");
  // Sala de reunião (lado direito)
  for (let y = 1; y <= 10; y++) for (let x = 21; x <= 28; x++) set(x, y, "meet");
  for (let y = 0; y <= 11; y++) set(20, y, "wall");
  for (let x = 20; x < COLS; x++) set(x, 11, "wall");
  set(20, 6, "door");
  for (let y = 4; y <= 8; y++) for (let x = 23; x <= 26; x++) set(x, y, "table");
  set(21, 1, "plant");
  set(28, 10, "plant");
  set(24, 0, "board");
  set(25, 0, "board");
  // Sala de descanso: tapete, TV com videogame, sofá e mesa de ping-pong
  for (let y = 12; y <= 16; y++) for (let x = 21; x <= 28; x++) set(x, y, "lounge");
  set(23, 12, "tv");
  set(24, 12, "tv");
  set(25, 12, "tv");
  for (let x = 22; x <= 26; x++) set(x, 16, "sofa");
  set(27, 13, "pingpong");
  set(27, 14, "pingpong");
  set(21, 16, "plant");
  // Área aberta: mesas dos agentes (a cadeira fica embaixo da mesa)
  for (const c of CHARACTERS) {
    if (c.id === "tanaka") continue;
    set(c.desk.x, c.desk.y - 1, "desk");
  }
  set(16, 3, "desk");
  // Decoração da área aberta
  set(10, 1, "plant");
  set(19, 1, "plant");
  set(1, 8, "plant");
  set(19, 16, "plant");
  set(12, 0, "board");
  return m;
}

export const inRect = (p: { x: number; y: number }, r: { x1: number; y1: number; x2: number; y2: number }) =>
  p.x >= r.x1 && p.x <= r.x2 && p.y >= r.y1 && p.y <= r.y2;
