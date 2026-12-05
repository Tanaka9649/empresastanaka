/* Desenho em pixel art (sem imagens externas): piso, móveis e personagens */
import { COLS, LOUNGE, MEETING_ROOM, ROOMS, ROWS, TILE, inRect, type Look, type Tile } from "./office-data";

type Ctx = CanvasRenderingContext2D;
const px = (ctx: Ctx, c: string, x: number, y: number, w = 1, h = 1) => {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
};

type Area = "lounge" | "meet" | "office" | "room" | "hall";
function areaOf(x: number, y: number): Area {
  const p = { x, y };
  if (inRect(p, LOUNGE)) return "lounge";
  if (inRect(p, MEETING_ROOM)) return "meet";
  if (inRect(p, ROOMS[0])) return "office";
  if (ROOMS.some((r) => inRect(p, r))) return "room";
  return "hall";
}

/** Piso com textura por área: madeira nas salas, porcelanato no corredor, carpete na reunião e no descanso */
function drawFloor(ctx: Ctx, a: Area, x: number, y: number) {
  const X = x * TILE;
  const Y = y * TILE;
  switch (a) {
    case "office":
    case "room": {
      const base = a === "office" ? "#c8a27a" : "#d8c3a5";
      const dark = a === "office" ? "#b58d64" : "#c9b190";
      const line = a === "office" ? "#a07a52" : "#bba27f";
      px(ctx, base, X, Y, TILE, TILE);
      // tábuas de madeira com emendas alternadas
      for (let r = 0; r < 4; r++) {
        px(ctx, r % 2 ? dark : base, X, Y + r * 4, TILE, 4);
        px(ctx, line, X, Y + r * 4 + 3, TILE, 1);
        const seam = ((x * 7 + y * 3 + r * 5) % 4) * 4;
        px(ctx, line, X + seam, Y + r * 4, 1, 3);
      }
      break;
    }
    case "meet":
      px(ctx, "#3b5b86", X, Y, TILE, TILE);
      px(ctx, (x + y) % 2 ? "#36547c" : "#3f6190", X + 1, Y + 1, TILE - 2, TILE - 2);
      break;
    case "lounge":
      px(ctx, "#b45f7d", X, Y, TILE, TILE);
      if ((x + y) % 3 === 0) px(ctx, "#c26e8c", X + 4, Y + 4, 8, 8);
      break;
    default:
      px(ctx, (x + y) % 2 ? "#eeebe4" : "#f5f3ee", X, Y, TILE, TILE);
      px(ctx, "#dcd7cc", X, Y + TILE - 1, TILE, 1);
      px(ctx, "#dcd7cc", X + TILE - 1, Y, 1, TILE);
  }
}

export function drawMap(ctx: Ctx, map: Tile[][], now = 0) {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const t = map[y][x];
      const X = x * TILE;
      const Y = y * TILE;
      if (t !== "wall") drawFloor(ctx, areaOf(x, y), x, y);
      // sombra projetada pela parede de cima
      if (t !== "wall" && map[y - 1]?.[x] === "wall") px(ctx, "rgba(0,0,0,0.13)", X, Y, TILE, 4);
      switch (t) {
        case "wall": {
          const below = map[y + 1]?.[x];
          const front = below && below !== "wall" && below !== "board"; // face visível
          px(ctx, "#4a3f55", X, Y, TILE, TILE);
          px(ctx, "#5d5069", X, Y, TILE, front ? 6 : TILE); // topo
          if (front) {
            px(ctx, "#e9e1d6", X, Y + 6, TILE, 8); // face pintada
            px(ctx, "#d8cfc2", X, Y + 12, TILE, 2);
            px(ctx, "#6b5a4b", X, Y + 14, TILE, 2); // rodapé
            // janelas na parede externa de cima
            if (y === 0 && x % 4 === 2) {
              px(ctx, "#8fc7e8", X + 3, Y + 7, 10, 5);
              px(ctx, "#bfe3f5", X + 3, Y + 7, 10, 2);
            }
          }
          px(ctx, "rgba(255,255,255,0.06)", X, Y, TILE, 1);
          break;
        }
        case "door":
          px(ctx, "#7a5536", X + 1, Y, TILE - 2, TILE);
          px(ctx, "#9b6f49", X + 3, Y + 2, TILE - 6, TILE - 4);
          px(ctx, "#f2c94c", X + TILE - 5, Y + 8, 2, 2);
          break;
        case "desk":
          px(ctx, "rgba(0,0,0,0.15)", X + 1, Y + 14, TILE - 1, 2);
          px(ctx, "#6b4428", X, Y + 4, TILE, 10);
          px(ctx, "#8c5d38", X, Y + 4, TILE, 3);
          px(ctx, "#4e3019", X + 1, Y + 13, 2, 2);
          px(ctx, "#4e3019", X + TILE - 3, Y + 13, 2, 2);
          if ((x + y) % 2 === 0) {
            px(ctx, "#111827", X + 3, Y - 1, 10, 7);
            px(ctx, "#38bdf8", X + 4, Y, 8, 5);
            px(ctx, "#0ea5e9", X + 4, Y + 3, 8, 1);
            px(ctx, "#374151", X + 7, Y + 6, 2, 1);
          } else {
            px(ctx, "#f3f4f6", X + 4, Y + 5, 6, 2); // papéis
            px(ctx, "#a16207", X + 11, Y + 3, 2, 3); // caneca
          }
          break;
        case "table":
          px(ctx, "#5a3b22", X, Y, TILE, TILE);
          px(ctx, "#6e4a2c", X + 1, Y + 1, TILE - 2, TILE - 2);
          if ((x + y) % 3 === 0) px(ctx, "#f3f4f6", X + 4, Y + 5, 7, 5);
          break;
        case "plant":
          px(ctx, "rgba(0,0,0,0.15)", X + 3, Y + 13, 10, 2);
          px(ctx, "#a0522d", X + 5, Y + 10, 6, 5);
          px(ctx, "#8b4513", X + 5, Y + 10, 6, 1);
          px(ctx, "#2e7d32", X + 2, Y + 3, 12, 8);
          px(ctx, "#43a047", X + 4, Y + 1, 8, 7);
          px(ctx, "#81c784", X + 6, Y + 2, 3, 2);
          break;
        case "sofa":
        case "sofaseat": {
          const lounge = areaOf(x, y) === "lounge";
          const c1 = lounge ? "#3730a3" : "#7c2d12";
          const c2 = lounge ? "#4f46e5" : "#9a3412";
          px(ctx, "rgba(0,0,0,0.15)", X, Y + 14, TILE, 2);
          px(ctx, c1, X, Y + 2, TILE, 13);
          px(ctx, c2, X, Y + 7, TILE, 6);
          px(ctx, "rgba(255,255,255,0.15)", X + 1, Y + 8, TILE - 2, 1);
          break;
        }
        case "board":
          px(ctx, "#5d5069", X, Y, TILE, 6);
          px(ctx, "#e9e1d6", X, Y + 6, TILE, 10);
          px(ctx, "#ffffff", X + 1, Y + 4, TILE - 2, 10);
          px(ctx, "#ef4444", X + 3, Y + 7, 5, 1);
          px(ctx, "#3b82f6", X + 3, Y + 10, 8, 1);
          px(ctx, "#22c55e", X + 9, Y + 7, 3, 2);
          break;
        case "tv": {
          const left = map[y][x - 1] !== "tv";
          const right = map[y][x + 1] !== "tv";
          px(ctx, "#0b0f19", X, Y + 1, TILE, 11);
          const sx = X + (left ? 2 : 0);
          const sw = TILE - (left ? 2 : 0) - (right ? 2 : 0);
          px(ctx, "#1e1b4b", sx, Y + 3, sw, 7);
          px(ctx, "#f472b6", sx, Y + 3, sw, 2);
          for (let i = 0; i < 4; i++) px(ctx, "#312e81", X + i * 4 + 1, Y + 6 - (i % 2), 3, 4 + (i % 2));
          const carX = ((now / 40) % (TILE * 3)) - TILE;
          const cx = X + carX - (x - 35) * TILE;
          if (cx > X - 4 && cx < X + TILE) px(ctx, "#facc15", Math.max(X, cx), Y + 8, 4, 2);
          if (left) {
            px(ctx, "#1f2937", X + 5, Y + 13, 8, 2);
            px(ctx, "#22d3ee", X + 6, Y + 13, 1, 1);
          }
          break;
        }
        case "pingpong": {
          const top = map[y - 1]?.[x] !== "pingpong";
          px(ctx, "rgba(0,0,0,0.15)", X + 2, Y + TILE - 1, TILE - 3, 1);
          px(ctx, "#166534", X + 1, Y + (top ? 3 : 0), TILE - 2, TILE - (top ? 3 : 3));
          px(ctx, "#f8fafc", X + 7, Y + (top ? 3 : 0), 1, TILE - 3);
          if (!top) px(ctx, "#f8fafc", X, Y, TILE, 1);
          break;
        }
        case "reception":
          px(ctx, "rgba(0,0,0,0.15)", X, Y + 14, TILE, 2);
          px(ctx, "#1f1f23", X, Y + 3, TILE, 12);
          px(ctx, "#3f3f46", X, Y + 3, TILE, 3);
          px(ctx, "#d4af37", X, Y + 12, TILE, 1);
          break;
        case "coffee":
          px(ctx, "#9ca3af", X, Y + 6, TILE, 9);
          px(ctx, "#111827", X + 3, Y + 1, 10, 7);
          px(ctx, "#ef4444", X + 5, Y + 3, 2, 2);
          px(ctx, "#f8fafc", X + 8, Y + 10, 3, 3);
          break;
      }
    }
  }
}

export type Dir = "down" | "up" | "left" | "right";

/** Personagem com os pés na base do tile (x,y em pixels lógicos) */
export function drawChar(ctx: Ctx, look: Look, x: number, y: number, dir: Dir, frame: number, bob = 0, sitting = false) {
  const X = Math.round(x);
  const Y = Math.round(y - 6 + bob + (sitting ? 2 : 0));
  ctx.fillStyle = "rgba(0,0,0,0.2)";
  ctx.beginPath();
  ctx.ellipse(X + 8, Math.round(y) + 15, 5, 2, 0, 0, Math.PI * 2);
  ctx.fill();
  const outline = "rgba(20,14,24,0.55)";
  // pernas
  const step = frame % 2 === 1;
  if (sitting) {
    px(ctx, look.pants, X + 4, Y + 16, 8, 2);
    px(ctx, look.pants, X + 5, Y + 18, 2, 1);
    px(ctx, look.pants, X + 9, Y + 18, 2, 1);
    px(ctx, "#1f1a17", X + 5, Y + 19, 2, 1);
    px(ctx, "#1f1a17", X + 9, Y + 19, 2, 1);
  } else {
    px(ctx, look.pants, X + 5, Y + 16, 2, step ? 3 : 4);
    px(ctx, look.pants, X + 9, Y + 16, 2, step ? 4 : 3);
    px(ctx, "#1f1a17", X + 5, Y + (step ? 19 : 20), 2, 1);
    px(ctx, "#1f1a17", X + 9, Y + (step ? 20 : 19), 2, 1);
  }
  // corpo com contorno
  px(ctx, outline, X + 3, Y + 10, 10, 7);
  px(ctx, look.shirt, X + 4, Y + 10, 8, 7);
  px(ctx, "rgba(255,255,255,0.12)", X + 4, Y + 10, 8, 1);
  px(ctx, "rgba(0,0,0,0.15)", X + 4, Y + 16, 8, 1);
  const arm = step ? 1 : 0;
  if (dir !== "left") px(ctx, look.skin, X + 12, Y + 11 + arm, 2, 4);
  if (dir !== "right") px(ctx, look.skin, X + 2, Y + 11 + (1 - arm), 2, 4);
  px(ctx, look.shirt, X + 12, Y + 10, 2, 2);
  px(ctx, look.shirt, X + 2, Y + 10, 2, 2);
  // cabeça com contorno
  px(ctx, outline, X + 3, Y + 3, 10, 7);
  px(ctx, look.skin, X + 4, Y + 3, 8, 7);
  px(ctx, "rgba(0,0,0,0.08)", X + 4, Y + 9, 8, 1);
  const h = look.hair;
  switch (look.hairStyle) {
    case "careca":
      px(ctx, "rgba(255,255,255,0.3)", X + 6, Y + 3, 3, 1);
      px(ctx, h, X + 3, Y + 4, 1, 4);
      px(ctx, h, X + 12, Y + 4, 1, 4);
      if (dir === "up") px(ctx, h, X + 4, Y + 6, 8, 3);
      break;
    case "curto":
      px(ctx, h, X + 4, Y + 2, 8, 3);
      px(ctx, h, X + 3, Y + 3, 1, 3);
      px(ctx, h, X + 12, Y + 3, 1, 3);
      if (dir === "up") px(ctx, h, X + 4, Y + 2, 8, 6);
      break;
    case "cacheado":
      px(ctx, h, X + 3, Y + 1, 10, 4);
      px(ctx, h, X + 2, Y + 3, 2, 4);
      px(ctx, h, X + 12, Y + 3, 2, 4);
      if (dir === "up") px(ctx, h, X + 3, Y + 1, 10, 8);
      break;
    case "longo":
      px(ctx, h, X + 3, Y + 2, 10, 3);
      px(ctx, h, X + 2, Y + 4, 2, 9);
      px(ctx, h, X + 12, Y + 4, 2, 9);
      if (dir === "up") px(ctx, h, X + 3, Y + 2, 10, 11);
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
  if (dir !== "up") {
    const eye = "#1f1a17";
    if (dir === "down") {
      px(ctx, eye, X + 6, Y + 6, 1, 1);
      px(ctx, eye, X + 9, Y + 6, 1, 1);
      px(ctx, "rgba(190,80,80,0.35)", X + 5, Y + 7, 1, 1);
      px(ctx, "rgba(190,80,80,0.35)", X + 10, Y + 7, 1, 1);
      px(ctx, "rgba(120,50,50,0.6)", X + 7, Y + 8, 2, 1);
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

/* ---------- Textos em coordenadas de TELA (nítidos e legíveis em qualquer zoom) ---------- */

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawTag(ctx: Ctx, text: string, cx: number, y: number, opts: { tone?: "dark" | "brand" | "room"; size?: number } = {}) {
  const size = opts.size ?? 18;
  ctx.font = `600 ${size}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
  const w = Math.ceil(ctx.measureText(text).width) + size;
  const h = size + 10;
  const x = Math.round(cx - w / 2);
  const bg = opts.tone === "brand" ? "rgba(76,13,54,0.95)" : opts.tone === "room" ? "rgba(255,255,255,0.82)" : "rgba(17,24,39,0.82)";
  ctx.fillStyle = bg;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = opts.tone === "room" ? "#3b3346" : "#ffffff";
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillText(text, cx, y + h / 2 + 1);
  ctx.textAlign = "left";
}

export function drawBubbleS(ctx: Ctx, text: string, cx: number, bottomY: number, viewW: number) {
  const size = 20;
  ctx.font = `500 ${size}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
  const maxW = 380;
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  const shown = lines.slice(0, 5);
  if (lines.length > 5) shown[4] = shown[4].replace(/.{0,3}$/, "…");
  const lh = size + 6;
  const w = Math.min(maxW, Math.max(...shown.map((l) => ctx.measureText(l).width))) + 28;
  const h = shown.length * lh + 18;
  const x = Math.max(8, Math.min(viewW - w - 8, cx - w / 2));
  const below = bottomY - h - 12 < 8; // sem espaço em cima: mostra o balão embaixo do personagem
  const y = below ? bottomY + 90 : bottomY - h - 12;
  ctx.shadowColor = "rgba(0,0,0,0.25)";
  ctx.shadowBlur = 12;
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.beginPath();
  if (below) {
    ctx.moveTo(cx - 8, y + 1);
    ctx.lineTo(cx + 8, y + 1);
    ctx.lineTo(cx, y - 10);
  } else {
    ctx.moveTo(cx - 8, y + h - 1);
    ctx.lineTo(cx + 8, y + h - 1);
    ctx.lineTo(cx, y + h + 10);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#1f1a24";
  ctx.textBaseline = "top";
  shown.forEach((l, i) => ctx.fillText(l, x + 14, y + 10 + i * lh));
}
