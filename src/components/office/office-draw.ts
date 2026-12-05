/* Desenho em pixel art (sem imagens externas): piso, móveis e personagens */
import { COLS, LOUNGE, MEETING_ROOM, ROOMS, ROWS, TILE, inRect, type Look, type Tile } from "./office-data";

type Ctx = CanvasRenderingContext2D;
const px = (ctx: Ctx, c: string, x: number, y: number, w = 1, h = 1) => {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
};

export function drawMap(ctx: Ctx, map: Tile[][], now = 0) {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const t = map[y][x];
      const X = x * TILE;
      const Y = y * TILE;
      // piso de base conforme a área
      const p = { x, y };
      const area = inRect(p, LOUNGE)
        ? "lounge"
        : inRect(p, MEETING_ROOM)
          ? "meet"
          : inRect(p, ROOMS[0])
            ? "office"
            : ROOMS.some((r) => inRect(p, r))
              ? "room"
              : "hall";
      const PAL: Record<string, [string, string]> = {
        lounge: ["#e7c9d6", "#dcbacb"],
        meet: ["#c7d2e3", "#b9c6db"],
        office: ["#d9c2a3", "#cfb593"],
        room: ["#dde3ea", "#d3dae3"],
        hall: ["#ece7dd", "#e3ddd1"],
      };
      const [floor, alt] = PAL[area];
      px(ctx, (x + y) % 2 === 0 ? floor : alt, X, Y, TILE, TILE);
      if (t === "office" || t === "meet" || t === "floor" || t === "door") {
        px(ctx, "rgba(0,0,0,0.04)", X, Y + TILE - 1, TILE, 1);
      }
      switch (t) {
        case "wall":
          px(ctx, "#5b4a5e", X, Y, TILE, TILE);
          px(ctx, "#6e5b72", X, Y, TILE, 4);
          px(ctx, "#4a3b4d", X, Y + TILE - 2, TILE, 2);
          break;
        case "door":
          px(ctx, "#8a6a4a", X + 1, Y, TILE - 2, TILE);
          px(ctx, "#a7835e", X + 3, Y + 2, TILE - 6, TILE - 4);
          px(ctx, "#e7c66b", X + TILE - 5, Y + 8, 2, 2);
          break;
        case "desk":
          px(ctx, "#7a5333", X, Y + 4, TILE, 10);
          px(ctx, "#94683f", X, Y + 4, TILE, 3);
          px(ctx, "#5c3d24", X + 1, Y + 14, 2, 2);
          px(ctx, "#5c3d24", X + TILE - 3, Y + 14, 2, 2);
          // monitor
          px(ctx, "#1f2937", X + 4, Y, 8, 6);
          px(ctx, "#60a5fa", X + 5, Y + 1, 6, 4);
          break;
        case "table":
          px(ctx, "#6b4a2f", X, Y, TILE, TILE);
          px(ctx, "#7d5838", X + 1, Y + 1, TILE - 2, TILE - 2);
          break;
        case "plant":
          px(ctx, "#8b5e3c", X + 5, Y + 10, 6, 5);
          px(ctx, "#2f7d32", X + 3, Y + 2, 10, 9);
          px(ctx, "#43a047", X + 5, Y + 1, 6, 6);
          px(ctx, "#66bb6a", X + 7, Y + 3, 2, 2);
          break;
        case "sofa":
          px(ctx, "#6d28d9", X, Y + 5, TILE, 10);
          px(ctx, "#7c3aed", X, Y + 3, TILE, 4);
          px(ctx, "#5b21b6", X, Y + 13, TILE, 2);
          break;
        case "tv": {
          // TV grande na parede com um jogo de corrida pela cidade (arte própria)
          px(ctx, "#111827", X, Y + 1, TILE, 11);
          const left = map[y][x - 1] !== "tv";
          const right = map[y][x + 1] !== "tv";
          if (left) px(ctx, "#111827", X, Y + 1, 2, 11);
          if (right) px(ctx, "#111827", X + TILE - 2, Y + 1, 2, 11);
          px(ctx, "#1e3a8a", X + (left ? 2 : 0), Y + 3, TILE - (left ? 2 : 0) - (right ? 2 : 0), 7);
          px(ctx, "#f472b6", X + (left ? 2 : 0), Y + 3, TILE - (left ? 2 : 0) - (right ? 2 : 0), 2);
          // prédios
          for (let i = 0; i < 4; i++) px(ctx, "#312e81", X + i * 4 + 1, Y + 6 - (i % 2), 3, 4 + (i % 2));
          // carro andando
          const carX = ((now / 40) % (TILE * 3)) - TILE;
          const cx = X + carX - (x - 35) * TILE;
          if (cx > X - 4 && cx < X + TILE) px(ctx, "#facc15", Math.max(X, cx), Y + 8, 4, 2);
          // console
          if (left) {
            px(ctx, "#1f2937", X + 5, Y + 13, 8, 2);
            px(ctx, "#22d3ee", X + 6, Y + 13, 1, 1);
          }
          break;
        }
        case "pingpong": {
          const top = map[y - 1]?.[x] !== "pingpong";
          px(ctx, "#15803d", X + 1, Y + (top ? 3 : 0), TILE - 2, TILE - (top ? 3 : 0) - (top ? 0 : 3));
          px(ctx, "#f8fafc", X + 7, Y + (top ? 3 : 0), 1, TILE - 3);
          if (!top) px(ctx, "#f8fafc", X, Y, TILE, 1); // rede
          px(ctx, "#4b5563", X + 2, Y + TILE - 2, 2, 2);
          px(ctx, "#4b5563", X + TILE - 4, Y + TILE - 2, 2, 2);
          break;
        }
        case "reception":
          px(ctx, "#2b2b2b", X, Y + 3, TILE, 12);
          px(ctx, "#3f3f46", X, Y + 3, TILE, 3);
          px(ctx, "#d4af37", X, Y + 13, TILE, 1);
          break;
        case "coffee":
          px(ctx, "#6b7280", X + 1, Y + 6, TILE - 2, 9);
          px(ctx, "#111827", X + 3, Y + 1, 10, 7);
          px(ctx, "#ef4444", X + 5, Y + 3, 2, 2);
          px(ctx, "#f8fafc", X + 8, Y + 10, 3, 3);
          break;
        case "board":
          px(ctx, "#5b4a5e", X, Y, TILE, TILE);
          px(ctx, "#f8fafc", X + 1, Y + 3, TILE - 2, 10);
          px(ctx, "#ef4444", X + 3, Y + 6, 5, 1);
          px(ctx, "#3b82f6", X + 3, Y + 9, 8, 1);
          break;
      }
    }
  }
}

export type Dir = "down" | "up" | "left" | "right";

/** Personagem 16x20 com os pés na base do tile (x,y em pixels lógicos) */
export function drawChar(ctx: Ctx, look: Look, x: number, y: number, dir: Dir, frame: number, bob = 0) {
  const X = Math.round(x);
  const Y = Math.round(y - 6 + bob);
  // sombra
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  ctx.beginPath();
  ctx.ellipse(X + 8, Math.round(y) + 15, 5, 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // pernas
  const step = frame % 2 === 1;
  px(ctx, look.pants, X + 5, Y + 16, 2, step ? 3 : 4);
  px(ctx, look.pants, X + 9, Y + 16, 2, step ? 4 : 3);
  px(ctx, "#1f1a17", X + 5, Y + (step ? 19 : 20), 2, 1);
  px(ctx, "#1f1a17", X + 9, Y + (step ? 20 : 19), 2, 1);
  // corpo
  px(ctx, look.shirt, X + 4, Y + 10, 8, 7);
  px(ctx, "rgba(0,0,0,0.12)", X + 4, Y + 16, 8, 1);
  // braços
  const arm = step ? 1 : 0;
  if (dir !== "left") px(ctx, look.skin, X + 12, Y + 11 + arm, 2, 4);
  if (dir !== "right") px(ctx, look.skin, X + 2, Y + 11 + (1 - arm), 2, 4);
  px(ctx, look.shirt, X + 12, Y + 10, 2, 2);
  px(ctx, look.shirt, X + 2, Y + 10, 2, 2);
  // cabeça
  px(ctx, look.skin, X + 4, Y + 3, 8, 7);
  // cabelo
  const h = look.hair;
  switch (look.hairStyle) {
    case "careca":
      px(ctx, "rgba(255,255,255,0.25)", X + 6, Y + 3, 3, 1);
      break;
    case "curto":
      px(ctx, h, X + 4, Y + 2, 8, 3);
      if (dir === "up") px(ctx, h, X + 4, Y + 2, 8, 6);
      break;
    case "cacheado":
      px(ctx, h, X + 3, Y + 1, 10, 4);
      px(ctx, h, X + 3, Y + 4, 2, 2);
      px(ctx, h, X + 11, Y + 4, 2, 2);
      if (dir === "up") px(ctx, h, X + 3, Y + 1, 10, 8);
      break;
    case "longo":
      px(ctx, h, X + 3, Y + 2, 10, 3);
      px(ctx, h, X + 3, Y + 4, 2, 8);
      px(ctx, h, X + 11, Y + 4, 2, 8);
      if (dir === "up") px(ctx, h, X + 3, Y + 2, 10, 10);
      break;
    case "coque":
      px(ctx, h, X + 4, Y + 2, 8, 3);
      px(ctx, h, X + 6, Y, 4, 2);
      if (dir === "up") px(ctx, h, X + 4, Y + 2, 8, 6);
      break;
    case "rabo":
      px(ctx, h, X + 4, Y + 2, 8, 3);
      if (dir === "left") px(ctx, h, X + 11, Y + 4, 2, 6);
      else if (dir === "right") px(ctx, h, X + 3, Y + 4, 2, 6);
      else px(ctx, h, X + 7, Y + 9, 2, 4);
      if (dir === "up") px(ctx, h, X + 4, Y + 2, 8, 6);
      break;
  }
  // rosto
  if (dir !== "up") {
    const eye = "#1f1a17";
    if (dir === "down") {
      px(ctx, eye, X + 6, Y + 6, 1, 1);
      px(ctx, eye, X + 9, Y + 6, 1, 1);
      px(ctx, "rgba(150,60,60,0.5)", X + 7, Y + 8, 2, 1);
      if (look.glasses) {
        px(ctx, "#111827", X + 5, Y + 5, 3, 1);
        px(ctx, "#111827", X + 8, Y + 5, 3, 1);
        px(ctx, "#111827", X + 5, Y + 7, 3, 1);
        px(ctx, "#111827", X + 8, Y + 7, 3, 1);
      }
    } else {
      const ex = dir === "left" ? X + 5 : X + 10;
      px(ctx, eye, ex, Y + 6, 1, 1);
      if (look.glasses) {
        px(ctx, "#111827", ex - 1, Y + 5, 3, 1);
        px(ctx, "#111827", ex - 1, Y + 7, 3, 1);
      }
    }
  }
}

export function drawLabel(ctx: Ctx, text: string, cx: number, y: number, highlight = false) {
  ctx.font = "bold 6px ui-monospace, monospace";
  const w = Math.ceil(ctx.measureText(text).width) + 4;
  px(ctx, highlight ? "rgba(76,13,54,0.9)" : "rgba(17,24,39,0.75)", cx - w / 2, y, w, 8);
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "top";
  ctx.fillText(text, Math.round(cx - w / 2 + 2), Math.round(y + 1));
}

export function drawBubble(ctx: Ctx, text: string, cx: number, y: number) {
  ctx.font = "6px ui-sans-serif, system-ui";
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width > 90 && cur) {
      lines.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  const shown = lines.slice(0, 4);
  const w = Math.min(96, Math.max(...shown.map((l) => ctx.measureText(l).width)) + 6);
  const h = shown.length * 7 + 4;
  const bx = Math.max(2, Math.min(COLS * TILE - w - 2, cx - w / 2));
  const by = y - h - 3;
  px(ctx, "#ffffff", bx, by, w, h);
  px(ctx, "#111827", bx, by, w, 1);
  px(ctx, "#111827", bx, by + h - 1, w, 1);
  px(ctx, "#111827", bx, by, 1, h);
  px(ctx, "#111827", bx + w - 1, by, 1, h);
  px(ctx, "#ffffff", cx - 1, by + h - 1, 3, 3);
  ctx.fillStyle = "#111827";
  ctx.textBaseline = "top";
  shown.forEach((l, i) => ctx.fillText(l, bx + 3, by + 2 + i * 7));
}
