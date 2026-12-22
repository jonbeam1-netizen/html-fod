// The map. One drawing of what you have seen so far, kept up to date cell by cell; the small round-the-corner map and the big parchment both copy from it.
import { CELL } from '../world/grid.js';
import { drawIcon } from './icons.js';
import { CLASSES } from '../data/classes.js';
const PAL = {
  dark: { floor: '#5a5044', alt: '#544a3f', pit: '#1c1512', wall: '#d9cba9', hatch: null, lw: 0.2 },
  ink: { floor: '#e9d9b0', alt: '#e4d3a8', pit: '#8d7350', wall: '#2c1c10', hatch: 'rgba(64,42,22,.62)', lw: 0.2 },
};
const MARK = { exit: ['exit', '#ffd27a'], waypoint: ['waypoint', '#7fc8ff'], chest: ['coffer', '#e8b04a'], shrine: ['shrine', '#c79bff'], portal: ['portal', '#7fc8ff'], npc: ['npc', '#e4d8bf'], friend: ['friend', '#8fd46a'], boss: ['boss', '#ff5a48'], champion: ['champion', '#ff9a4a'], sack: ['sack', '#ffd94a'], foe: ['foe', '#ff5a48'], sealed: ['sealed', '#e8b04a'] };
export const markName = { exit: 'Stairs down', waypoint: 'Waypoint', chest: 'Chest', shrine: 'Shrine', portal: 'Portal', npc: 'Townsfolk', friend: 'Friend', boss: 'Boss', champion: 'Champion', sack: 'Your lost gold', foe: 'The one that beat you', sealed: 'Sealed chest' };
/** Keeps a picture of one floor in one ink. */
export class Sheet {
  constructor(kind, px) { this.pal = PAL[kind]; this.kind = kind; this.px = px; this.cv = document.createElement('canvas'); this.g = this.cv.getContext('2d'); this.plan = null; }
  sync(map) {
    if (!map?.plan) return false; const p = map.plan, n = p.w * p.h, px = this.px;
    if (this.plan !== p) { this.plan = p; this.done = new Uint8Array(n); this.cv.width = (p.w + 2) * px; this.cv.height = (p.h + 2) * px; this.x0 = p.w; this.y0 = p.h; this.x1 = 0; this.y1 = 0; }
    const s = map.seen, d = this.done; let any = false;
    for (let i = 0; i < n; i++) if (s[i] && !d[i]) { d[i] = 1; any = true; this.cell(p, i % p.w, (i / p.w) | 0); }
    return any;
  }
  cell(p, x, y) {
    const v = p.grid[y * p.w + x]; if (v !== 1 && v !== 2 && v !== 3) return; const { g, px, pal } = this, X = (x + 1) * px, Y = (y + 1) * px, at = (a, b) => (a < 0 || b < 0 || a >= p.w || b >= p.h ? 0 : p.grid[b * p.w + a]), open = (c) => c === 1 || c === 2 || c === 3;
    if (x < this.x0) this.x0 = x; if (y < this.y0) this.y0 = y; if (x > this.x1) this.x1 = x; if (y > this.y1) this.y1 = y;
    g.fillStyle = v === 2 ? pal.pit : (x + y) & 1 ? pal.alt : pal.floor; g.fillRect(X, Y, px, px); if (v === 3) { g.fillStyle = pal.wall; g.fillRect(X + px * 0.25, Y + px * 0.25, px * 0.5, px * 0.5); }
    g.strokeStyle = pal.wall; g.lineCap = 'square';
    for (const [dx, dy, ax, ay, bx, by] of [[0, -1, 0, 0, 1, 0], [0, 1, 0, 1, 1, 1], [-1, 0, 0, 0, 0, 1], [1, 0, 1, 0, 1, 1]]) if (!open(at(x + dx, y + dy))) {
      if (pal.hatch) { g.save(); g.strokeStyle = pal.hatch; g.lineWidth = Math.max(0.7, px * 0.06); g.beginPath(); for (let k = 0; k < 3; k++) { const h = ((x * 73 + y * 151 + k * 37 + dx * 11 + dy * 7) % 17) / 17, t = (k + 0.2 + h * 0.5) / 3, L = px * (0.3 + h * 0.32), sx = X + (ax + (bx - ax) * t) * px, sy = Y + (ay + (by - ay) * t) * px; g.moveTo(sx, sy); g.lineTo(sx + dx * L + (dy ? L * 0.35 : 0), sy + dy * L + (dx ? L * 0.35 : 0)); } g.stroke(); g.restore(); }
      g.lineWidth = Math.max(1, px * pal.lw); g.beginPath(); g.moveTo(X + ax * px, Y + ay * px); g.lineTo(X + bx * px, Y + by * px); g.stroke(); }
  }
}
const arrow = (g, x, y, a, s, color, line) => { g.save(); g.translate(x, y); g.rotate(-a); g.beginPath(); g.moveTo(0, s); g.lineTo(s * 0.7, -s * 0.75); g.lineTo(0, -s * 0.32); g.lineTo(-s * 0.7, -s * 0.75); g.closePath(); g.lineJoin = 'round'; g.lineWidth = s * 0.5; g.strokeStyle = line; g.stroke(); g.fillStyle = color; g.fill(); g.restore(); };
/** Draw part of a sheet. o: {cx, cz (metres), scale: screen px per cell, size: mark size, edge: keep far marks at the rim} */
export function drawMap(cv, sheet, game, o) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, m = game.map; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); if (!m?.plan || !sheet.plan) return;
  const k = o.scale / sheet.px, ox = W / 2 - (o.cx / CELL + 1) * o.scale, oy = H / 2 - (o.cz / CELL + 1) * o.scale, X = (x) => ox + (x / CELL + 1) * o.scale, Y = (z) => oy + (z / CELL + 1) * o.scale;
  g.imageSmoothingEnabled = k < 1.01; g.drawImage(sheet.cv, ox, oy, sheet.cv.width * k, sheet.cv.height * k);
  const s = m.seen, p = m.plan, words = [];
  for (const q of m.marks || []) { const e = MARK[q.kind]; if (!e) continue; const i = Math.floor(q.z / CELL) * p.w + Math.floor(q.x / CELL); if (!s[i] && q.kind !== 'friend' && q.kind !== 'sack' && q.kind !== 'foe' && !q.known) continue;
    let x = X(q.x), y = Y(q.z), sz = o.size * (q.kind === 'boss' || q.kind === 'foe' ? 1.3 : 1); const pad = sz * 0.6; if (o.edge && (q.kind === 'friend' || q.kind === 'sack' || q.kind === 'boss' || q.kind === 'foe')) { x = Math.max(pad, Math.min(W - pad, x)); y = Math.max(pad, Math.min(H - pad, y)); } else if (x < -sz || y < -sz || x > W + sz || y > H + sz) continue;
    if (q.kind === 'friend') { arrow(g, x, y, q.a || 0, sz * 0.42, CLASSES[q.cls]?.color || e[1], '#0b0908'); if (o.names && q.name) words.push([q.name, x, y - sz * 0.75, sz]); } else { drawIcon(g, e[0], x, y, sz * 1.25); if (o.names && q.name) words.push([q.name, x, y + sz * 1.0, sz]); } }
  const put = m.me ? [{ x: X(m.me.x), y: Y(m.me.z), w: o.size * 0.5 }] : []; for (const [t, x, y0, sz] of words) { let y = y0; const h = sz * 0.72, wd = t.length * sz * 0.17; for (let k = 0; k < 6; k++) { const hit = put.find((q) => Math.abs(q.x - x) < q.w + wd && Math.abs(q.y - y) < h); if (!hit) break; y = hit.y + h; } put.push({ x, y, w: wd }); label(g, t, x, y, sz); } // names step aside for each other
  if (m.me) arrow(g, X(m.me.x), Y(m.me.z), m.me.a || 0, o.size * 0.5, o.names ? '#b3261e' : '#fff3d6', o.names ? '#f6ead0' : '#0b0908');
}
function label(g, t, x, y, s) { g.font = `${Math.round(s * 0.62)}px "FoD Chisel", serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = s * 0.16; g.strokeStyle = 'rgba(240,226,190,.9)'; g.strokeText(t, x, y); g.fillStyle = '#2c1c10'; g.fillText(t, x, y); }
