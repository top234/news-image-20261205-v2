// Saturday 5 December 2026 — The World in One Page.
// A one-page newspaper drawn from scratch: own 5x7 bitmap font, own PNG
// encoder, no network, no fonts, no randomness. Two runs are byte-identical.
// Node 22, standard library only. Writes /output/entry.png (1024x1024).
import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

// ---------------------------------------------------------------- canvas
const S = 2048; // internal render size; downsampled 2x to 1024
const OUT = 1024;
const img = new Uint8Array(S * S * 3);
function px(x: number, y: number): number {
  const xi = Math.max(0, Math.min(S - 1, x | 0));
  const yi = Math.max(0, Math.min(S - 1, y | 0));
  return (yi * S + xi) * 3;
}
function setPx(x: number, y: number, c: number): void {
  const i = px(x, y);
  img[i] = (c >> 16) & 255; img[i + 1] = (c >> 8) & 255; img[i + 2] = c & 255;
}
function fillRect(x: number, y: number, w: number, h: number, c: number): void {
  const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(S, Math.round(x + w)), y1 = Math.min(S, Math.round(y + h));
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const i = (yy * S + xx) * 3;
      img[i] = (c >> 16) & 255; img[i + 1] = (c >> 8) & 255; img[i + 2] = c & 255;
    }
  }
}
function disc(cx: number, cy: number, r: number, c: number): void {
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(S - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(S - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
    if (dx * dx + dy * dy <= r * r) setPx(x, y, c);
  }
}
function ring(cx: number, cy: number, r: number, t: number, c: number): void {
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(S - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(S - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (Math.abs(d - r) <= t / 2) setPx(x, y, c);
  }
}
function tri(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, c: number): void {
  const minX = Math.max(0, Math.floor(Math.min(x1, x2, x3)));
  const maxX = Math.min(S - 1, Math.ceil(Math.max(x1, x2, x3)));
  const minY = Math.max(0, Math.floor(Math.min(y1, y2, y3)));
  const maxY = Math.min(S - 1, Math.ceil(Math.max(y1, y2, y3)));
  const d = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
  if (d === 0) return;
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const a = ((y2 - y3) * (x - x3) + (x3 - x2) * (y - y3)) / d;
    const b = ((y3 - y1) * (x - x3) + (x1 - x3) * (y - y3)) / d;
    const cc = 1 - a - b;
    if (a >= 0 && b >= 0 && cc >= 0) setPx(x, y, c);
  }
}
function thickLine(x1: number, y1: number, x2: number, y2: number, t: number, c: number): void {
  const dx = x2 - x1, dy = y2 - y1;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
  for (let i = 0; i <= steps; i++) {
    const x = x1 + (dx * i) / steps, y = y1 + (dy * i) / steps;
    disc(x, y, t / 2, c);
  }
}
function hline(x: number, y: number, w: number, t: number, c: number): void {
  fillRect(x, y - t / 2, w, t, c);
}
function vline(x: number, y: number, h: number, t: number, c: number): void {
  fillRect(x - t / 2, y, t, h, c);
}

// ---------------------------------------------------------------- bitmap font (5x7, hand drawn)
const GLYPHS: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  ";": ["00000", "01100", "01100", "00000", "01100", "00100", "01000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00110", "00100", "00000", "00100"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  '"': ["01010", "01010", "00000", "00000", "00000", "00000", "00000"],
  "-": ["00000", "00000", "00000", "01110", "00000", "00000", "00000"],
  "—": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "·": ["00000", "00000", "00000", "00000", "01100", "01100", "00000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  $: ["00100", "01111", "10100", "01110", "00101", "11110", "00100"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "+": ["00000", "00100", "00100", "01110", "00100", "00100", "00000"],
  "=": ["00000", "00000", "11111", "00000", "11111", "00000", "00000"],
  "<": ["00010", "00100", "01000", "10000", "01000", "00100", "00010"],
  ">": ["01000", "00100", "00010", "00001", "00010", "00100", "01000"],
  "*": ["00000", "10101", "01110", "10101", "00000", "00000", "00000"],
  "#": ["01010", "01010", "11111", "01010", "11111", "01010", "01010"],
};
function textW(s: string, sc: number): number {
  return s.length * 6 * sc;
}
function drawText(x: number, y: number, s: string, sc: number, c: number): void {
  const up = s.toUpperCase();
  for (let ci = 0; ci < up.length; ci++) {
    const g = GLYPHS[up[ci]] || GLYPHS["?"];
    const ox = x + ci * 6 * sc;
    for (let r = 0; r < 7; r++) {
      for (let col = 0; col < 5; col++) {
        if (g[r][col] === "1") {
          fillRect(ox + col * sc, y + r * sc, sc, sc, c);
        }
      }
    }
  }
}
function wrap(s: string, maxW: number, sc: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? cur + " " + w : w;
    if (textW(t, sc) <= maxW || !cur) cur = t;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}
function drawLines(x: number, y: number, lines: string[], sc: number, c: number, lh: number): void {
  for (let i = 0; i < lines.length; i++) drawText(x, y + i * lh, lines[i], sc, c);
}

// ---------------------------------------------------------------- palette
const CREAM = 0xf7f0dc, PAPER = 0xfdf8ea, NAVY = 0x14264a, NAVY2 = 0x1d3a6e;
const RED = 0xb3202c, GOLD = 0xd9a521, INK = 0x1a1a1a, GREY = 0x5a564a;
const SKY = 0x9fc8e8, SKY2 = 0x7fb2dd, GREEN = 0x5d8a4a, SAND = 0xe8d9a8;
const WHITE = 0xffffff, ORANGE = 0xe07b2a, TEAL = 0x2a7f7f, BROWN = 0x7a5230;

// ---------------------------------------------------------------- scenes
// Each scene draws flat vector shapes inside (x, y, w, h).
function sceneGambia(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, SKY); fillRect(x, y + h * 0.62, w, h * 0.38, GREEN);
  // ballot box
  fillRect(x + w * 0.58, y + h * 0.42, w * 0.32, h * 0.42, 0x8a6d3b);
  fillRect(x + w * 0.58, y + h * 0.36, w * 0.32, h * 0.08, 0x6b4f27);
  fillRect(x + w * 0.68, y + h * 0.38, w * 0.12, h * 0.03, INK);
  // drum
  fillRect(x + w * 0.10, y + h * 0.30, w * 0.30, h * 0.52, 0xc0392b);
  fillRect(x + w * 0.08, y + h * 0.26, w * 0.34, h * 0.08, SAND);
  fillRect(x + w * 0.08, y + h * 0.78, w * 0.34, h * 0.06, SAND);
  hline(x + w * 0.10, y + h * 0.52, w * 0.30, 4, GOLD);
  // glass marbles dropping in
  disc(x + w * 0.50, y + h * 0.18, 9, 0x2a9fd8);
  disc(x + w * 0.56, y + h * 0.10, 8, 0x27ae60);
  disc(x + w * 0.63, y + h * 0.20, 8, 0xe8e8e8);
  disc(x + w * 0.70, y + h * 0.08, 7, 0x2a9fd8);
  disc(x + w * 0.30, y + h * 0.12, 8, 0xf39c12);
  // sun
  disc(x + w * 0.88, y + h * 0.16, 14, GOLD);
}
function sceneDelhi(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, 0xf5c98a); fillRect(x, y + h * 0.66, w, h * 0.34, 0x8a6d4b);
  // domed building
  fillRect(x + w * 0.30, y + h * 0.42, w * 0.40, h * 0.30, 0xd9c9a8);
  disc(x + w * 0.50, y + h * 0.42, w * 0.13, 0xc9a86a);
  fillRect(x + w * 0.48, y + h * 0.24, w * 0.04, h * 0.10, 0xc9a86a);
  fillRect(x + w * 0.44, y + h * 0.55, w * 0.12, h * 0.17, NAVY);
  // India flag (left pole) and Russia flag (right pole)
  vline(x + w * 0.10, y + h * 0.14, h * 0.52, 5, INK);
  fillRect(x + w * 0.10, y + h * 0.14, w * 0.16, h * 0.07, 0xff9933);
  fillRect(x + w * 0.10, y + h * 0.21, w * 0.16, h * 0.07, WHITE);
  fillRect(x + w * 0.10, y + h * 0.28, w * 0.16, h * 0.07, 0x138808);
  disc(x + w * 0.18, y + h * 0.245, 5, NAVY);
  vline(x + w * 0.88, y + h * 0.14, h * 0.52, 5, INK);
  fillRect(x + w * 0.72, y + h * 0.14, w * 0.16, h * 0.07, WHITE);
  fillRect(x + w * 0.72, y + h * 0.21, w * 0.16, h * 0.07, 0x0039a6);
  fillRect(x + w * 0.72, y + h * 0.28, w * 0.16, h * 0.07, 0xd52b1e);
}
function sceneUkraine(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, 0x1c2733); fillRect(x, y + h * 0.72, w, h * 0.28, 0x0f141b);
  // dark skyline
  fillRect(x + w * 0.06, y + h * 0.40, w * 0.16, h * 0.32, 0x2e3d4f);
  fillRect(x + w * 0.28, y + h * 0.28, w * 0.16, h * 0.44, 0x2e3d4f);
  fillRect(x + w * 0.50, y + h * 0.46, w * 0.16, h * 0.26, 0x2e3d4f);
  fillRect(x + w * 0.72, y + h * 0.34, w * 0.16, h * 0.38, 0x2e3d4f);
  // a few lit windows
  fillRect(x + w * 0.10, y + h * 0.48, 8, 8, GOLD); fillRect(x + w * 0.32, y + h * 0.38, 8, 8, GOLD);
  fillRect(x + w * 0.76, y + h * 0.44, 8, 8, GOLD); fillRect(x + w * 0.54, y + h * 0.54, 8, 8, GOLD);
  // lightning bolt
  const bx = x + w * 0.60, by = y + h * 0.06;
  tri(bx, by, bx + 26, by, bx + 8, by + 34, GOLD);
  tri(bx + 8, by + 34, bx + 26, by + 34, bx - 2, by + 66, GOLD);
  tri(bx - 2, by + 66, bx + 16, by + 66, bx + 6, by + 34, GOLD);
  // power pylon
  thickLine(x + w * 0.16, y + h * 0.72, x + w * 0.16, y + h * 0.30, 5, 0x4a5a6a);
  thickLine(x + w * 0.10, y + h * 0.34, x + w * 0.22, y + h * 0.34, 4, 0x4a5a6a);
}
function sceneFortHood(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, 0xe9e2cf); fillRect(x, y + h * 0.70, w, h * 0.30, 0x9a8f78);
  // courthouse columns
  fillRect(x + w * 0.12, y + h * 0.22, w * 0.76, h * 0.10, 0xcfc4a8);
  for (let i = 0; i < 4; i++) fillRect(x + w * (0.16 + i * 0.19), y + h * 0.32, w * 0.08, h * 0.38, 0xfdf8ea);
  fillRect(x + w * 0.10, y + h * 0.70, w * 0.80, h * 0.06, 0xcfc4a8);
  tri(x + w * 0.10, y + h * 0.22, x + w * 0.90, y + h * 0.22, x + w * 0.50, y + h * 0.06, 0xbfb294);
  // clock showing 1:00
  disc(x + w * 0.84, y + h * 0.16, 20, WHITE); ring(x + w * 0.84, y + h * 0.16, 20, 4, INK);
  thickLine(x + w * 0.84, y + h * 0.16, x + w * 0.84, y + h * 0.16 - 13, 3, INK);
  thickLine(x + w * 0.84, y + h * 0.16, x + w * 0.84 + 10, y + h * 0.16, 3, INK);
  drawText(x + w * 0.06, y + h * 0.06, "1:00", 3, RED);
}
function scenePapua(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, 0xf0c98f); fillRect(x, y + h * 0.60, w, h * 0.40, GREEN);
  // hills
  tri(x, y + h * 0.62, x + w * 0.45, y + h * 0.62, x + w * 0.22, y + h * 0.30, 0x4a7a3a);
  tri(x + w * 0.40, y + h * 0.62, x + w, y + h * 0.62, x + w * 0.72, y + h * 0.34, 0x3d6b32);
  // houses
  fillRect(x + w * 0.14, y + h * 0.52, w * 0.16, h * 0.12, 0x8a5a2b);
  tri(x + w * 0.12, y + h * 0.52, x + w * 0.32, y + h * 0.52, x + w * 0.22, y + h * 0.40, RED);
  fillRect(x + w * 0.62, y + h * 0.50, w * 0.16, h * 0.14, 0x7a6a4a);
  tri(x + w * 0.60, y + h * 0.50, x + w * 0.80, y + h * 0.50, x + w * 0.70, y + h * 0.38, 0x5a4a32);
  // smoke columns
  for (let i = 0; i < 3; i++) disc(x + w * (0.50 + i * 0.05), y + h * (0.30 - i * 0.08), 12 - i * 2, 0x8d8d8d);
  disc(x + w * 0.86, y + h * 0.18, 10, 0x8d8d8d);
}
function sceneBitcoin(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, 0x1c2733);
  // chart line falling
  thickLine(x + w * 0.08, y + h * 0.22, x + w * 0.34, y + h * 0.30, 4, GREEN);
  thickLine(x + w * 0.34, y + h * 0.30, x + w * 0.58, y + h * 0.52, 4, RED);
  thickLine(x + w * 0.58, y + h * 0.52, x + w * 0.86, y + h * 0.74, 4, RED);
  // red arrow head
  tri(x + w * 0.86, y + h * 0.74, x + w * 0.78, y + h * 0.60, x + w * 0.94, y + h * 0.66, RED);
  // big B coin
  disc(x + w * 0.30, y + h * 0.62, 34, GOLD); ring(x + w * 0.30, y + h * 0.62, 34, 4, 0xb8860b);
  drawText(x + w * 0.30 - 15, y + h * 0.62 - 24, "B", 7, 0x8a5a00);
}
function sceneJobs(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, 0xdfe8f2); fillRect(x, y + h * 0.72, w, h * 0.28, 0x9aa8b8);
  // briefcase
  fillRect(x + w * 0.12, y + h * 0.44, w * 0.34, h * 0.28, 0x6b4a2a);
  fillRect(x + w * 0.22, y + h * 0.36, w * 0.14, h * 0.08, 0x6b4a2a);
  fillRect(x + w * 0.26, y + h * 0.52, w * 0.06, h * 0.12, GOLD);
  // down arrow
  fillRect(x + w * 0.62, y + h * 0.16, w * 0.10, h * 0.34, RED);
  tri(x + w * 0.54, y + h * 0.50, x + w * 0.80, y + h * 0.50, x + w * 0.67, y + h * 0.70, RED);
  drawText(x + w * 0.52, y + h * 0.70, "-6,000", 3.6, RED);
}
function sceneSpiceJet(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, SKY); fillRect(x, y + h * 0.70, w, h * 0.30, 0x8d8d8d);
  hline(x, y + h * 0.70, w, 5, WHITE);
  // grounded plane side view
  fillRect(x + w * 0.14, y + h * 0.42, w * 0.60, h * 0.14, WHITE);
  tri(x + w * 0.74, y + h * 0.42, x + w * 0.90, y + h * 0.49, x + w * 0.74, y + h * 0.56, WHITE);
  tri(x + w * 0.14, y + h * 0.42, x + w * 0.06, y + h * 0.30, x + w * 0.20, y + h * 0.42, WHITE);
  fillRect(x + w * 0.30, y + h * 0.56, w * 0.04, h * 0.10, INK);
  fillRect(x + w * 0.58, y + h * 0.56, w * 0.04, h * 0.10, INK);
  disc(x + w * 0.70, y + h * 0.46, 6, SKY2);
  fillRect(x + w * 0.24, y + h * 0.44, w * 0.34, h * 0.04, RED);
  // stop sign
  disc(x + w * 0.88, y + h * 0.16, 18, RED);
  drawText(x + w * 0.88 - 22, y + h * 0.16 - 10, "X", 3, WHITE);
}
function sceneGaza(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, 0x8fa8bf); fillRect(x, y + h * 0.66, w, h * 0.34, 0x6b7a5a);
  // rain
  for (let i = 0; i < 7; i++) thickLine(x + w * (0.08 + i * 0.13), y + h * 0.06, x + w * (0.05 + i * 0.13), y + h * 0.24, 3, 0xdfe8f2);
  // tents
  tri(x + w * 0.10, y + h * 0.66, x + w * 0.40, y + h * 0.66, x + w * 0.25, y + h * 0.42, 0xe8e0c8);
  tri(x + w * 0.46, y + h * 0.66, x + w * 0.78, y + h * 0.66, x + w * 0.62, y + h * 0.44, 0xd9cba0);
  fillRect(x + w * 0.22, y + h * 0.56, w * 0.06, h * 0.10, 0x5a4a32);
  fillRect(x + w * 0.59, y + h * 0.56, w * 0.06, h * 0.10, 0x5a4a32);
  // puddles
  fillRect(x + w * 0.08, y + h * 0.72, w * 0.30, h * 0.06, 0x7fb2dd);
  fillRect(x + w * 0.55, y + h * 0.76, w * 0.34, h * 0.06, 0x7fb2dd);
}
function sceneChess(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, 0x2a2a3a);
  const cs = h * 0.16;
  const bx = x + w * 0.06, by = y + h * 0.10;
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    fillRect(bx + c * cs, by + r * cs, cs, cs, (r + c) % 2 === 0 ? WHITE : INK);
  }
  // king + pawn pieces on the board
  disc(bx + cs * 0.5, by + cs * 1.0, cs * 0.34, GOLD);
  fillRect(bx + cs * 0.2, by + cs * 0.55, cs * 0.6, cs * 0.2, GOLD);
  disc(bx + cs * 3.0, by + cs * 2.6, cs * 0.30, 0xd9d9d9);
  disc(bx + cs * 1.6, by + cs * 3.0, cs * 0.26, 0x8a8a8a);
  // labels to the right of the board, clear of it
  drawText(x + w * 0.56, y + h * 0.12, "REST", 3.5, GOLD);
  drawText(x + w * 0.56, y + h * 0.42, "DAY", 3.5, GOLD);
  drawText(x + w * 0.56, y + h * 0.74, "5.5-3.5", 2.4, WHITE);
}
function sceneChelsea(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, SKY); fillRect(x, y + h * 0.55, w, h * 0.45, GREEN);
  hline(x, y + h * 0.55, w, 4, WHITE);
  // goal
  fillRect(x + w * 0.68, y + h * 0.26, w * 0.26, h * 0.30, WHITE);
  fillRect(x + w * 0.70, y + h * 0.28, w * 0.22, h * 0.26, SKY);
  // ball
  disc(x + w * 0.30, y + h * 0.68, 20, WHITE); ring(x + w * 0.30, y + h * 0.68, 20, 3, INK);
  disc(x + w * 0.30, y + h * 0.68, 7, INK);
  // players (simple)
  disc(x + w * 0.18, y + h * 0.42, 9, 0x1a3a8a);
  fillRect(x + w * 0.15, y + h * 0.48, w * 0.07, h * 0.14, 0x1a3a8a);
  disc(x + w * 0.52, y + h * 0.40, 9, 0xd52b1e);
  fillRect(x + w * 0.49, y + h * 0.46, w * 0.07, h * 0.14, 0xd52b1e);
}
function sceneHanukkah(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, 0x1d2a4a);
  // menorah: stem + two lit candles
  vline(x + w * 0.50, y + h * 0.34, h * 0.40, 7, GOLD);
  hline(x + w * 0.22, y + h * 0.72, w * 0.56, 7, GOLD);
  fillRect(x + w * 0.30, y + h * 0.14, w * 0.06, h * 0.20, WHITE);
  fillRect(x + w * 0.64, y + h * 0.14, w * 0.06, h * 0.20, WHITE);
  tri(x + w * 0.30, y + h * 0.14, x + w * 0.38, y + h * 0.14, x + w * 0.34, y + h * 0.02, 0xffd23f);
  tri(x + w * 0.64, y + h * 0.14, x + w * 0.72, y + h * 0.14, x + w * 0.68, y + h * 0.02, 0xffd23f);
  disc(x + w * 0.34, y + h * 0.10, 6, 0xff9d00);
  disc(x + w * 0.68, y + h * 0.10, 6, 0xff9d00);
  // seven unlit cups
  for (let i = 0; i < 7; i++) fillRect(x + w * (0.24 + i * 0.085), y + h * 0.30, w * 0.04, h * 0.06, GOLD);
  drawText(x + w * 0.30, y + h * 0.74, "2 CANDLES", 2.8, GOLD);
}
function sceneVance(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, 0xe8e0c8); fillRect(x, y + h * 0.62, w, h * 0.38, 0x8a6d4b);
  // table
  fillRect(x + w * 0.16, y + h * 0.52, w * 0.68, h * 0.08, 0x5a3a1a);
  fillRect(x + w * 0.22, y + h * 0.60, w * 0.05, h * 0.14, 0x5a3a1a);
  fillRect(x + w * 0.73, y + h * 0.60, w * 0.05, h * 0.14, 0x5a3a1a);
  // three small flags on poles behind: US, Qatar, UAE
  const flags: number[][] = [
    [0.18, 0xb3202c], [0.42, 0x8a1538], [0.66, 0x00732f],
  ];
  for (const [fx, col] of flags) {
    vline(x + w * fx, y + h * 0.12, h * 0.40, 4, INK);
    fillRect(x + w * fx, y + h * 0.12, w * 0.14, h * 0.12, col);
    fillRect(x + w * fx, y + h * 0.18, w * 0.14, h * 0.03, WHITE);
  }
  // two seated figures
  disc(x + w * 0.32, y + h * 0.38, 11, 0x1d3a6e);
  fillRect(x + w * 0.27, y + h * 0.44, w * 0.10, h * 0.10, 0x1d3a6e);
  disc(x + w * 0.66, y + h * 0.38, 11, 0x2a2a2a);
  fillRect(x + w * 0.61, y + h * 0.44, w * 0.10, h * 0.10, 0x2a2a2a);
}

// ---------------------------------------------------------------- world map with numbered pins
function drawMap(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, 0xcfe3f2);
  const land = 0x8fbf7f;
  // North America
  tri(x + w * 0.06, y + h * 0.30, x + w * 0.24, y + h * 0.14, x + w * 0.20, y + h * 0.42, land);
  fillRect(x + w * 0.10, y + h * 0.30, w * 0.14, h * 0.16, land);
  // South America
  tri(x + w * 0.24, y + h * 0.55, x + w * 0.33, y + h * 0.52, x + w * 0.27, y + h * 0.86, land);
  // Greenland
  fillRect(x + w * 0.28, y + h * 0.10, w * 0.05, h * 0.06, land);
  // Europe
  fillRect(x + w * 0.44, y + h * 0.16, w * 0.10, h * 0.14, land);
  tri(x + w * 0.44, y + h * 0.30, x + w * 0.56, y + h * 0.22, x + w * 0.54, y + h * 0.36, land);
  // Africa
  tri(x + w * 0.45, y + h * 0.38, x + w * 0.58, y + h * 0.38, x + w * 0.55, y + h * 0.66, land);
  fillRect(x + w * 0.47, y + h * 0.38, w * 0.09, h * 0.20, land);
  // Asia
  fillRect(x + w * 0.58, y + h * 0.14, w * 0.26, h * 0.22, land);
  tri(x + w * 0.60, y + h * 0.36, x + w * 0.80, y + h * 0.30, x + w * 0.72, y + h * 0.52, land);
  // SE Asia / Indonesia
  fillRect(x + w * 0.76, y + h * 0.52, w * 0.10, h * 0.05, land);
  // Australia
  fillRect(x + w * 0.80, y + h * 0.62, w * 0.10, h * 0.10, land);
  const pins: [number, number, number][] = [
    [1, 0.465, 0.42], [2, 0.68, 0.35], [3, 0.55, 0.20], [4, 0.13, 0.42],
    [5, 0.83, 0.56], [6, 0.14, 0.30], [7, 0.20, 0.42], [8, 0.71, 0.46],
    [9, 0.545, 0.40], [10, 0.49, 0.26], [11, 0.435, 0.20], [12, 0.60, 0.33],
    [13, 0.62, 0.44],
  ];
  for (const [n, fx, fy] of pins) {
    const cx = x + w * fx, cy = y + h * fy;
    disc(cx, cy, 12, RED); ring(cx, cy, 12, 2, WHITE);
    const label = String(n);
    drawText(cx - (label.length === 1 ? 5 : 10), cy - 7, label, 2.0, WHITE);
  }
}

// ---------------------------------------------------------------- layout
const MX = 28, CW = S - 2 * MX; // content width 1992
function tag(x: number, y: number, s: string, bg: number, fg: number, sc: number): number {
  const w = textW(s, sc) + 16;
  fillRect(x, y, w, 7 * sc + 10, bg);
  drawText(x + 8, y + 5, s, sc, fg);
  return w;
}
interface Panel {
  n: number; cat: string; status: string; headline: string; caption: string;
  source: string; scene: (x: number, y: number, w: number, h: number) => void;
}
const PANELS: Panel[] = [
  { n: 2, cat: "DIPLOMACY", status: "CONFIRMED", headline: "Putin and Modi sign deals in Delhi",
    caption: "Day two: 10 deals, 15 pacts. Putin pledges steady oil.",
    source: "DELHI · Economic Times", scene: sceneDelhi },
  { n: 3, cat: "ENERGY", status: "OFFICIAL", headline: "Ukraine cuts power all day",
    caption: "Grid cuts all day after strikes. Kherson plant hit.",
    source: "KYIV · Ukrenergo", scene: sceneUkraine },
  { n: 4, cat: "JUSTICE", status: "OFFICIAL", headline: "Fort Hood execution at 1pm CT",
    caption: "Firing squad for killing 13 in 2009; first since 1961.",
    source: "FORT HOOD · AP", scene: sceneFortHood },
  { n: 5, cat: "CONFLICT", status: "REPORTED", headline: "At least 62 killed in Papua unrest",
    caption: "Police: 62 dead, 69 hurt, 11,000 displaced.",
    source: "WAMENA · AP", scene: scenePapua },
  { n: 6, cat: "MARKETS", status: "CONFIRMED", headline: "Bitcoin falls below $50,000",
    caption: "Down 60% from $126,000 peak. Quantum fears bite.",
    source: "NEW YORK · WSJ", scene: sceneBitcoin },
  { n: 7, cat: "ECONOMY", status: "CONFIRMED", headline: "US jobs fall by 6,000",
    caption: "Payrolls shrink, a surprise days before the Fed decision.",
    source: "WASHINGTON · BBC", scene: sceneJobs },
  { n: 8, cat: "AVIATION", status: "CONFIRMED", headline: "SpiceJet grounds all flights",
    caption: "All scheduled flights halted 5-10 Dec as cash runs short.",
    source: "DELHI · Reuters", scene: sceneSpiceJet },
  { n: 9, cat: "MIDDLE EAST", status: "REPORTED", headline: "Gaza camps flooded by winter rain",
    caption: "Heavy rain floods Gaza camps; families suffer.",
    source: "GAZA · Roundup", scene: sceneGaza },
  { n: 10, cat: "SPORT", status: "OFFICIAL", headline: "Chess takes a rest day",
    caption: "Sindarov leads Gukesh 5.5-3.5. Game 10 on Sunday.",
    source: "GENEVA · Chess.com", scene: sceneChess },
  { n: 11, cat: "SPORT", status: "OFFICIAL", headline: "Chelsea host Liverpool",
    caption: "12:30 GMT kick-off. Alonso returns to face his old club.",
    source: "LONDON · Fixture list", scene: sceneChelsea },
  { n: 12, cat: "FAITH", status: "OFFICIAL", headline: "Hanukkah: second candle lit",
    caption: "Second candle at sundown; Soil and Volunteer Days.",
    source: "WORLD · Calendar", scene: sceneHanukkah },
  { n: 13, cat: "DIPLOMACY", status: "REPORTED", headline: "Vance in Iran outreach",
    caption: "Vance meets Qatar and UAE officials on approach to Iran.",
    source: "WASHINGTON · Reports", scene: sceneVance },
];
const ALSO: string[] = [
  "14. GAMBIA — Results within 48 hours; marble vote since 1965",
  "15. INDIA — Putin home after Murmu dinner; 10 deals, 15 MoUs",
  "16. UKRAINE — Kherson homes dark after power plant fire",
  "17. INDIA — SpiceJet board meets to approve accounts",
  "18. GAZA — Cold rain floods refugee camps",
  "19. US — Vance coordinates Iran approach with Qatar, UAE",
  "20. WORLD — World Soil Day and International Volunteer Day",
  "21. FAITH — Hanukkah second candle at sundown",
  "22. SPORT — Chelsea v Liverpool 12:30 GMT; Alonso returns",
  "23. CHESS — Game 10 on Sunday; Sindarov leads 5.5-3.5",
  "24. MARKETS — Bitcoin down over 60% from $126,000 peak",
  "25. US — Weak jobs feed into Fed decision on 9 Dec",
  "26. INDIA — Delhi keeps buying Russian oil despite US pressure",
  "27. GAMBIA — Barrow seeks 15 years in power if he wins",
];
const DATECHECK: string[] = [
  "Bolton jailed 6 months (4 Dec) · Cuba leaflet plane (4 Dec) · Lebanon grenade, 3 hurt (3 Dec) · Sarov blast, 5 dead (4 Dec)",
  "Kyiv strikes, 25 dead (4 Dec) · Kim in Beijing (4 Dec) · RBI hike 6.00% (4 Dec) · India delimitation bills (3 Dec)",
  "Kuno cheetah cubs born (4 Dec) · Horn of Africa $2.8bn appeal (2 Dec) · El Nino record (3 Dec) · China weapon test (4 Dec) · Epstein bill (2 Dec)",
];

function drawPanel(p: Panel, x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, PAPER);
  // border
  fillRect(x, y, w, 3, INK); fillRect(x, y + h - 3, w, 3, INK);
  fillRect(x, y, 3, h, INK); fillRect(x + w - 3, y, 3, h, INK);
  // number badge
  disc(x + 26, y + 26, 20, RED);
  drawText(x + 26 - 6, y + 26 - 9, String(p.n), 2.6, WHITE);
  // scene
  const sy = y + 44;
  p.scene(x + 10, sy, w - 20, 88);
  // tags
  const ty = sy + 96;
  let tx = x + 12;
  tx += tag(tx, ty, p.cat, NAVY, WHITE, 2.4) + 8;
  tag(tx, ty, p.status, p.status === "OFFICIAL" ? 0x2a7f3f : p.status === "CONFIRMED" ? 0x2a5f9f : 0xb26a00, WHITE, 2.4);
  // headline (max 2 lines)
  const hw = w - 24;
  const hl = wrap(p.headline, hw, 3.6).slice(0, 2);
  drawLines(x + 12, ty + 34, hl, 3.6, INK, 27);
  // caption (max 2 lines)
  const cl = wrap(p.caption, hw, 2.6).slice(0, 2);
  drawLines(x + 12, ty + 34 + hl.length * 27 + 4, cl, 2.6, 0x33302a, 19);
  // source
  drawText(x + 12, y + h - 20, p.source, 2.0, GREY);
}

function build(): void {
  fillRect(0, 0, S, S, CREAM);
  // masthead
  fillRect(MX, 20, CW, 84, NAVY);
  drawText(MX + 24, 20 + 22, "THE WORLD IN ONE DAY", 5, GOLD);
  const right = "27 STORIES · 6 REGIONS · 13 DRAWN SCENES · ALL 5 DECEMBER 2026";
  drawText(MX + CW - 24 - textW(right, 3.2), 20 + 28, right, 3.2, WHITE);
  // title
  drawText(MX + 8, 122, "SATURDAY 5 DECEMBER 2026", 12, INK);
  // ticker
  drawText(MX + 8, 224, "Gambia votes · Putin and Modi sign deals in Delhi · Fort Hood execution at 1pm CT", 3.8, RED);
  hline(MX, 268, CW, 4, RED);
  // timeline strip (two lines)
  fillRect(MX, 282, CW, 78, NAVY);
  drawText(MX + 20, 282 + 12, "SATURDAY IN UTC — 08:00 Gambia polls open · 12:30 Chelsea v Liverpool · 15:30 Putin flies out of Delhi", 3, GOLD);
  drawText(MX + 20, 282 + 46, "17:00 Gambia polls close · 19:00 Fort Hood execution · sundown Hanukkah 2nd candle", 3, WHITE);
  // hero row
  const hy = 376, hh = 300;
  const heroW = 780, mapW = 640, numW = CW - heroW - mapW - 32;
  // hero panel 1 (Gambia)
  const hx = MX;
  fillRect(hx, hy, heroW, hh, PAPER);
  fillRect(hx, hy, heroW, 3, INK); fillRect(hx, hy + hh - 3, heroW, 3, INK);
  fillRect(hx, hy, 3, hh, INK); fillRect(hx + heroW - 3, hy, 3, hh, INK);
  disc(hx + 30, hy + 30, 22, RED);
  drawText(hx + 24, hy + 21, "1", 2.6, WHITE);
  sceneGambia(hx + 12, hy + 56, heroW - 24, 92);
  let tx = hx + 14;
  tx += tag(tx, hy + 156, "ELECTION", NAVY, WHITE, 2.6) + 8;
  tag(tx, hy + 156, "OFFICIAL", 0x2a7f3f, WHITE, 2.6);
  drawText(hx + 14, hy + 186, "GAMBIA VOTES", 5.5, INK);
  const hc = wrap("Barrow seeks a third term. 1,146,474 voters cast glass marbles into drums.", heroW - 28, 2.8);
  drawLines(hx + 14, hy + 230, hc.slice(0, 2), 2.8, 0x33302a, 19);
  drawText(hx + 14, hy + hh - 18, "BANJUL · The Point", 2.2, GREY);
  // map box
  const mapX = hx + heroW + 16;
  fillRect(mapX, hy, mapW, hh, PAPER);
  fillRect(mapX, hy, mapW, 3, INK); fillRect(mapX, hy + hh - 3, mapW, 3, INK);
  fillRect(mapX, hy, 3, hh, INK); fillRect(mapX + mapW - 3, hy, 3, hh, INK);
  drawText(mapX + 14, hy + 12, "WHERE IT HAPPENED", 3.4, INK);
  drawText(mapX + 14, hy + 40, "PINS = SCENE NUMBERS", 2.4, GREY);
  drawMap(mapX + 10, hy + 62, mapW - 20, hh - 70);
  // numbers box
  const numX = mapX + mapW + 16;
  fillRect(numX, hy, numW, hh, NAVY);
  drawText(numX + 16, hy + 12, "THE DAY IN NUMBERS", 3.2, GOLD);
  const nums: [string, string][] = [
    ["1,146,474", "Gambia voters today"],
    ["62", "killed in Papua unrest"],
    ["<$50,000", "Bitcoin, two-year low"],
    ["-6,000", "US jobs in November"],
    ["6 days", "SpiceJet halt"],
    ["5.5-3.5", "Sindarov leads Gukesh"],
  ];
  for (let i = 0; i < nums.length; i++) {
    const ry = hy + 38 + i * 40;
    drawText(numX + 16, ry, nums[i][0], 2.7, WHITE);
    drawText(numX + 16, ry + 21, nums[i][1], 2.0, 0xd9c98a);
  }
  // grid 4 x 3
  const gy = hy + hh + 16, gw = (CW - 3 * 16) / 4, gh = 302;
  for (let i = 0; i < PANELS.length; i++) {
    const r = Math.floor(i / 4), c = i % 4;
    drawPanel(PANELS[i], MX + c * (gw + 16), gy + r * (gh + 16), gw, gh);
  }
  // ALSO section
  const ay = gy + 3 * gh + 2 * 16 + 14;
  drawText(MX + 4, ay, "ALSO ON 5 DECEMBER — 14 MORE STORIES, BY REGION", 3.6, INK);
  hline(MX, ay + 34, CW, 4, NAVY);
  const colW = (CW - 40) / 2;
  for (let i = 0; i < ALSO.length; i++) {
    const col = i < 7 ? 0 : 1, row = i % 7;
    drawText(MX + 4 + col * (colW + 40), ay + 48 + row * 24, ALSO[i], 2.7, 0x33302a);
  }
  // DATE CHECK
  const dy = ay + 48 + 7 * 24 + 16;
  fillRect(MX, dy, CW, 104, 0xfdf0ea);
  fillRect(MX, dy, CW, 3, RED); fillRect(MX, dy + 101, CW, 3, RED);
  fillRect(MX, dy, 3, 104, RED); fillRect(MX + CW - 3, dy, 3, 104, RED);
  drawText(MX + 14, dy + 10, "DATE CHECK — NOT TODAY, LEFT OUT:", 3.2, RED);
  drawLines(MX + 14, dy + 36, DATECHECK, 2.7, INK, 22);
  // footer
  const fy = dy + 108 + 14;
  const foot = wrap("HOW SURE: OFFICIAL an authority's own word · CONFIRMED two or more outlets · REPORTED attributed · CLAIM one side's word — All stories happened or were first reported on 5 December 2026 (UTC). Scenes are illustrations, not photos.", CW - 8, 2.6);
  drawLines(MX + 4, fy, foot, 2.6, GREY, 20);
}

// ---------------------------------------------------------------- PNG encode
const CRC_TABLE: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}
function encodePng(): Buffer {
  // downsample 2x2 average
  const raw = Buffer.alloc(OUT * (1 + OUT * 3));
  for (let y = 0; y < OUT; y++) {
    raw[y * (1 + OUT * 3)] = 0;
    for (let x = 0; x < OUT; x++) {
      let r = 0, g = 0, b = 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const i = (((y * 2 + dy) * S + (x * 2 + dx)) * 3);
        r += img[i]; g += img[i + 1]; b += img[i + 2];
      }
      const o = y * (1 + OUT * 3) + 1 + x * 3;
      raw[o] = (r / 4) | 0; raw[o + 1] = (g / 4) | 0; raw[o + 2] = (b / 4) | 0;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(OUT, 0); ihdr.writeUInt32BE(OUT, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0)),
  ]);
}

function main(): void {
  build();
  const outDir = process.env["MAKEFUN_OUTPUT_DIR"] || process.env["OUTPUT_DIR"] || "/output";
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "entry.png"), encodePng());
}
main();
