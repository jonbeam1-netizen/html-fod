// Makes the plan of a dungeon floor: rooms, corridors, pits, monsters' spots, chests, traps, lights, props. No three.js.
// Same info + same seed = the same floor on every PC. The format is described in docs/ENGINE.md.
//
// How: (1) rooms are put down one after the other, each joined to an older one by a short straight corridor, then extra
// corridors close loops; (2) rooms get a shape, pillars, pits; (3) everything is filled in; (4) checkPlan() proves that it
// can be walked. A plan that fails any check is thrown away and the next try is made (still the same for everybody).
//
// Extra fields next to the ones in ENGINE.md, all for the looks:
//   rooms[].type 'maze'  one room full of thin walls with 4 m wide ways between them; stash {x,z}: its deepest dead end, where the robber sits
//   doors [{x,y,w,dir}]  the mouth of a corridor in cells (dir 'ns': you walk through it north-south), for archways
//   deco[].cells         a big thing (tomb, statue, tree) stands on these cells; they are value 3 in the grid, so nobody walks into it
//   torches[].stand      a fire bowl on a short stone post (its cell is value 3) instead of a torch on a wall
//   chests[].r, shrines[].r   how much room the thing itself takes, if the game wants to keep heroes out of it
// Pits one cell wide (the 'band' kind) can be jumped as a shortcut; there is always a way round on foot.
// Scythes: the blade sits at x' = sin(angle)/sin(1.2) * w/2 along the trap's own x axis (turned by a).
import { makeRng, hashSeed, clamp } from '../core/util.js';
import { CELL, G } from './grid.js';

const N = 160;                        // working canvas, cut to size at the end
const { SOLID, FLOOR, PIT, PILLAR, CRACK } = G;
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];   // north, east, south, west
const SAFE = 13;                      // metres around the start without monsters

// What each theme's floors are like. shapes and motifs are [name, weight] lists.
const STYLE = {
  crypt: { cor: 3, gap: [3, 6], w: [8, 13], h: [7, 11], hallW: [14, 18], hallH: [8, 10], shapes: [['cut', 3], ['rect', 2], ['cross', 3], ['ell', 2]], alcove: 0.55, pits: 0.24, pillars: 0.7, torch: 9,
    motifs: [['tombs', 3], ['chapel', 2], ['ossuary', 3], ['guard', 2], ['plain', 1]] },
  hell: { cor: 3, gap: [4, 7], w: [9, 13], h: [8, 12], hallW: [14, 17], hallH: [10, 12], shapes: [['cut', 4], ['ell', 2], ['cross', 2], ['cave', 2]], alcove: 0.2, pits: 0.65, pillars: 0.25, torch: 11, bridge: 0.55, edge: 0.47,
    motifs: [['cages', 3], ['spikes', 3], ['guard', 1], ['plain', 2]] },
  abyss: { cor: 3, gap: [4, 7], w: [8, 13], h: [8, 12], hallW: [14, 17], hallH: [10, 13], shapes: [['round', 3], ['cut', 3], ['cross', 2], ['cave', 2]], alcove: 0, pits: 0.35, pillars: 0.35, torch: 11, bridge: 0.85, edge: 0.52,
    motifs: [['obelisks', 3], ['crystals', 3], ['guard', 1], ['plain', 1]] },
  blight: { cor: 3, gap: [3, 6], w: [9, 14], h: [8, 12], hallW: [14, 17], hallH: [11, 13], shapes: [['cave', 8], ['round', 2]], alcove: 0, pits: 0.35, pillars: 0.2, torch: 10, wobble: 0.3,
    motifs: [['grove', 3], ['sacs', 3], ['shrooms', 3], ['plain', 1]] },
  dread: { cor: 2, gap: [4, 8], w: [7, 9], h: [7, 8], hallW: [16, 19], hallH: [13, 16], shapes: [['rect', 4], ['cut', 1], ['cross', 1]], alcove: 0.15, pits: 0.3, pillars: 0.6, torch: 13,
    motifs: [['watchers', 3], ['doors', 3], ['plain', 1]] },
};
const PROPS = { crypt: ['urn', 'pot', 'urn', 'crate'], hell: ['barrel', 'crate', 'barrel', 'urn'], abyss: ['urn', 'urn', 'crate'], blight: ['pot', 'pot', 'barrel'], dread: ['urn', 'crate'] };
const PROP_R = { keg: 0.45, barrel: 0.45, crate: 0.5, urn: 0.38, pot: 0.34 };

// ---------- the canvas ----------
class Work {
  constructor(info, rng) {
    this.info = info; this.rng = rng; this.style = STYLE[info.theme] || STYLE.crypt;
    this.g = new Uint8Array(N * N); this.own = new Int16Array(N * N);   // own: room number + 1, or 1000 + corridor number
    this.keep = new Uint8Array(N * N);                                  // 1 = must stay open floor (doorways, the start)
    this.hold = new Uint8Array(N * N);                                  // 1 = must stay solid wall (behind an exit, beside a door)
    this.used = new Uint8Array(N * N);                                  // 1 = something stands here
    this.secretCell = new Uint8Array(N * N);                            // 1 = behind a cracked wall
    this.faces = new Set(); this.rooms = []; this.cors = []; this.doors = []; this.packs = [];
    this.out = { spawns: [], chests: [], shrines: [], props: [], cracks: [], traps: [], torches: [], deco: [], npcs: [] };
  }
  at(x, y) { return x < 0 || y < 0 || x >= N || y >= N ? SOLID : this.g[y * N + x]; }
  set(x, y, v) { this.g[y * N + x] = v; }
  /** Is this rectangle (grown by m) untouched? ignore = owners that don't count. */
  clear(x, y, w, h, m, ignore = []) {
    for (let j = y - m; j < y + h + m; j++) for (let i = x - m; i < x + w + m; i++) { if (i < 6 || j < 6 || i >= N - 6 || j >= N - 6) return false; const o = this.own[j * N + i]; if (o && !ignore.includes(o)) return false; }
    return true;
  }
  claim(x, y, w, h, o) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.own[j * N + i] = o; }
  /** Free floor to put something on. */
  free(x, y) { const c = y * N + x; return this.at(x, y) === FLOOR && !this.used[c] && !this.keep[c]; }
  box() { let x0 = N, y0 = N, x1 = 0, y1 = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (this.g[y * N + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return { x0, y0, x1, y1 }; }
}

/** Every floor cell a BIG monster can get to from (sx,sy): moves a 2x2 block around. Returns a 0/1 map. */
function wideReach(g, w, h, sx, sy) {
  const ok = (x, y) => x >= 0 && y >= 0 && x < w - 1 && y < h - 1 && g[y * w + x] === FLOOR && g[y * w + x + 1] === FLOOR && g[(y + 1) * w + x] === FLOOR && g[(y + 1) * w + x + 1] === FLOOR;
  const seen = new Uint8Array(w * h), cover = new Uint8Array(w * h), q = [];
  for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) if (!q.length && ok(sx + dx, sy + dy)) { q.push((sy + dy) * w + sx + dx); seen[q[0]] = 1; }
  for (let i = 0; i < q.length; i++) { const c = q[i], x = c % w, y = (c - x) / w; cover[c] = cover[c + 1] = cover[c + w] = cover[c + w + 1] = 1;
    for (const [dx, dy] of DIRS) { const n = c + dx + dy * w; if (!seen[n] && ok(x + dx, y + dy)) { seen[n] = 1; q.push(n); } } }
  return cover;
}
/** Steps on foot from a cell to every other one; -1 = not reachable. */
function steps(g, w, sx, sy) {
  const d = new Int32Array(g.length).fill(-1), q = [sy * w + sx]; d[q[0]] = 0;
  for (let i = 0; i < q.length; i++) for (const [dx, dy] of DIRS) { const n = q[i] + dx + dy * w; if (n >= 0 && n < g.length && d[n] < 0 && g[n] === FLOOR) { d[n] = d[q[i]] + 1; q.push(n); } }
  return d;
}
/** Do something to the grid; if anything becomes cut off or too narrow for the big ones, undo it. */
function tryFeature(W, fn) {
  const save = W.g.slice(), used = W.used.slice(), nd = W.out.deco.length, nt = W.out.torches.length;
  const undo = () => { W.g.set(save); W.used.set(used); W.out.deco.length = nd; W.out.torches.length = nt; return false; };
  if (fn() === false) return undo();
  for (let i = 0; i < N * N; i++) if (W.keep[i] && save[i] === FLOOR && W.g[i] !== FLOOR) return undo();
  const r = wideReach(W.g, N, N, W.start.x, W.start.y);
  for (let i = 0; i < N * N; i++) if (W.g[i] === FLOOR && !r[i] && !W.secretCell[i]) return undo();
  return true;
}

// ---------- rooms ----------
function addRoom(W, x, y, w, h, type) { const id = W.rooms.length; W.rooms.push({ id: 'r' + id, n: id, x, y, w, h, type, links: [], shape: null }); W.claim(x, y, w, h, id + 1); return W.rooms[id]; }
function sizeFor(W, type) {
  const r = W.rng, s = W.style;
  if (type === 'start') return [r.int(8, 10), r.int(7, 8)];
  if (type === 'hall') { const a = r.int(...s.hallW), b = r.int(...s.hallH); return r.chance(0.7) ? [a, b] : [b, Math.min(a, 15)]; }
  return [r.int(...s.w), r.int(...s.h)];
}
/** A maze in one room, like FoD's: ways 2 cells wide, walls 1 cell, two of its corners cut or bitten off, a few loops so it never feels like a trap. */
function mazeRoom(W) {
  const r = W.rng, big = (W.info.mlvl || 1) > 6, m = r.int(5, big ? 7 : 6), n = r.int(4, big ? 6 : 5), kind = r.pick(['diamond', 'bites', 'round']), cx = (m - 1) / 2, cy = (n - 1) / 2, bw = r.int(1, 2), side = r.chance(0.5);
  const mask = (i, j) => { if (i < 0 || j < 0 || i >= m || j >= n) return false; const u = Math.abs(i - cx) / (m / 2), v = Math.abs(j - cy) / (n / 2); if (kind === 'diamond') return u + v < 1.18; if (kind === 'round') return u * u + v * v < 1.05; const e = side ? i < bw || i >= m - bw : Math.abs(i - cx) < bw * 0.6; return !(e && (j === 0 || j === n - 1)); };
  const cells = [], links = new Map(), k = (i, j) => j * m + i; for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) if (mask(i, j)) { cells.push([i, j]); links.set(k(i, j), []); }
  const go = [r.pick(cells)], seen = new Set([k(...go[0])]); while (go.length) { const [i, j] = go[go.length - 1], next = DIRS.map(([a, b]) => [i + a, j + b]).filter(([a, b]) => mask(a, b) && !seen.has(k(a, b))); if (!next.length) { go.pop(); continue; } const q = r.pick(next); seen.add(k(...q)); links.get(k(i, j)).push(k(...q)); links.get(k(...q)).push(k(i, j)); go.push(q); }
  if (seen.size !== cells.length) return null; const dead = () => cells.filter(([i, j]) => links.get(k(i, j)).length === 1);
  for (const [i, j] of r.shuffle(dead())) { if (dead().length <= 3 || !r.chance(0.6) || links.get(k(i, j)).length > 1) continue; const l = DIRS.map(([a, b]) => [i + a, j + b]).filter(([a, b]) => mask(a, b) && !links.get(k(i, j)).includes(k(a, b))); if (l.length) { const q = r.pick(l); links.get(k(i, j)).push(k(...q)); links.get(k(...q)).push(k(i, j)); } }
  return { m, n, cells, links, k, mask, w: m * 3 - 1, h: n * 3 - 1 };
}
/** Where a hall may meet this side of a room: anywhere but the corners, or in line with a maze's ways. */
function laneOf(W, R, len, d, cw) { if (!R.maze) return W.rng.int(2, len - 2 - cw); const M = R.maze, l = M.cells.filter(([i, j]) => (d === 0 ? j === 0 : d === 2 ? j === M.n - 1 : d === 1 ? i === M.m - 1 : i === 0)).map(([i, j]) => (d % 2 ? j : i) * 3); return l.length ? W.rng.pick(l) : -1; }
const corW = (W) => (W.style.cor === 2 ? 2 : W.style.cor + (W.rng.chance(0.15) ? 1 : 0));
/** Put a room next to `par`, joined by a straight corridor. */
function attach(W, par, type, dirs = [0, 1, 2, 3], fixed = null) {
  const r = W.rng, ins = 2;
  for (let t = 0; t < 30; t++) {
    const d = fixed && fixed.d != null ? fixed.d : r.pick(dirs), [w, h] = fixed ? fixed.size : sizeFor(W, type), gap = fixed ? fixed.gap : r.int(...W.style.gap), cw = fixed ? fixed.cw : par.maze ? 2 : corW(W), vert = d === 0 || d === 2;
    const pl = vert ? par.w : par.h, nl = vert ? w : h; if (pl < cw + ins * 2 || nl < cw + ins * 2) continue;
    const a = fixed?.mid ? Math.floor((pl - cw) / 2) : laneOf(W, par, pl, d, cw), b = fixed?.mid ? Math.floor((nl - cw) / 2) : laneOf(W, { maze: fixed?.maze }, nl, (d + 2) % 4, cw); if (a < 0 || b < 0) continue; const lane = (vert ? par.x : par.y) + a;
    // a winding hall: out, sideways, and on again
    if ((!fixed || fixed.maze) && r.chance(W.style.wind ?? 0.4)) {
      const g1 = r.int(2, 4), g2 = r.int(2, 4), sh = r.pick([-1, 1]) * r.int(cw + 2, 9), L2 = lane + sh, far = g1 + cw + g2, base = d === 0 ? par.y : d === 2 ? par.y + par.h : d === 1 ? par.x + par.w : par.x, sg = d === 0 || d === 3 ? -1 : 1, span = (o, l) => (sg > 0 ? base + o : base - o - l), seg = (o, l, at, wide, v) => (vert ? { x: at, y: span(o, l), w: wide, h: l, vert: v } : { x: span(o, l), y: at, w: l, h: wide, vert: !v });
      const segs = [seg(0, g1, lane, cw, true), seg(g1, cw, Math.min(lane, L2), Math.abs(sh) + cw, false), seg(g1 + cw, g2, L2, cw, true)], o2 = L2 - b, x2 = vert ? o2 : span(far, w), y2 = vert ? span(far, h) : o2;
      if (W.clear(x2, y2, w, h, 3) && segs.every((q) => W.clear(q.x, q.y, q.w, q.h, 2, [par.n + 1]))) { const room = addRoom(W, x2, y2, w, h, type); if (fixed?.maze) room.maze = fixed.maze; addCor(W, par, room, segs, [[par, d], [room, (d + 2) % 4]], cw); return room; }
    }
    const org = lane - b; let rx, ry, c;
    if (d === 0) { rx = org; ry = par.y - gap - h; c = { x: lane, y: par.y - gap, w: cw, h: gap }; }
    else if (d === 2) { rx = org; ry = par.y + par.h + gap; c = { x: lane, y: par.y + par.h, w: cw, h: gap }; }
    else if (d === 1) { rx = par.x + par.w + gap; ry = org; c = { x: par.x + par.w, y: lane, w: gap, h: cw }; }
    else { rx = par.x - gap - w; ry = org; c = { x: par.x - gap, y: lane, w: gap, h: cw }; }
    if (!W.clear(rx, ry, w, h, 3) || !W.clear(c.x, c.y, c.w, c.h, 2, [par.n + 1])) continue;
    const room = addRoom(W, rx, ry, w, h, type); if (fixed?.maze) room.maze = fixed.maze; addCor(W, par, room, [{ ...c, vert }], [[par, d], [room, (d + 2) % 4]], cw); return room;
  }
  return null;
}
/** segs: straight pieces; ends: [[room, side of that room], ...] */
function addCor(W, A, B, segs, ends, cw) {
  const n = W.cors.length; W.cors.push({ n, a: A.n, b: B.n, segs, ends, cw }); for (const s of segs) W.claim(s.x, s.y, s.w, s.h, 1000 + n); A.links.push(B.n); B.links.push(A.n);
}
/** Close a loop between two rooms that are near each other: a straight corridor, or one with a single bend. */
function connect(W, A, B) {
  if (A.maze || B.maze) return false;
  const r = W.rng, cw = corW(W), ins = 2, ig = [A.n + 1, B.n + 1];
  const x0 = Math.max(A.x, B.x) + ins, x1 = Math.min(A.x + A.w, B.x + B.w) - ins - cw, y0 = Math.max(A.y, B.y) + ins, y1 = Math.min(A.y + A.h, B.y + B.h) - ins - cw;
  if (x1 >= x0) { const [U, D] = A.y < B.y ? [A, B] : [B, A], gap = D.y - U.y - U.h; if (gap < 3 || gap > 11) return false; const s = { x: r.int(x0, x1), y: U.y + U.h, w: cw, h: gap, vert: true }; if (!W.clear(s.x, s.y, s.w, s.h, 2, ig)) return false; addCor(W, A, B, [s], [[U, 2], [D, 0]], cw); return true; }
  if (y1 >= y0) { const [L, R] = A.x < B.x ? [A, B] : [B, A], gap = R.x - L.x - L.w; if (gap < 3 || gap > 11) return false; const s = { x: L.x + L.w, y: r.int(y0, y1), w: gap, h: cw, vert: false }; if (!W.clear(s.x, s.y, s.w, s.h, 2, ig)) return false; addCor(W, A, B, [s], [[L, 1], [R, 3]], cw); return true; }
  for (const [P, Q] of r.chance(0.5) ? [[A, B], [B, A]] : [[B, A], [A, B]]) { // out of P's side (east/west), then up or down into Q
    const y = r.int(P.y + ins, P.y + P.h - ins - cw), x = r.int(Q.x + ins, Q.x + Q.w - ins - cw), right = x >= P.x + P.w + 2, left = x + cw <= P.x - 2, down = Q.y >= y + cw + 2, up = Q.y + Q.h <= y - 2;
    if (!(right || left) || !(down || up)) continue;
    const s1 = right ? { x: P.x + P.w, y, w: x + cw - P.x - P.w, h: cw, vert: false } : { x, y, w: P.x - x, h: cw, vert: false };
    const s2 = down ? { x, y: y + cw, w: cw, h: Q.y - y - cw, vert: true } : { x, y: Q.y + Q.h, w: cw, h: y - Q.y - Q.h, vert: true };
    if (s1.w + s2.h > 18 || s1.w < 3 || s2.h < 2 || !W.clear(s1.x, s1.y, s1.w, s1.h, 2, ig) || !W.clear(s2.x, s2.y, s2.w, s2.h, 2, ig)) continue;
    addCor(W, A, B, [s1, s2], [[P, right ? 1 : 3], [Q, down ? 0 : 2]], cw); return true;
  }
  return false;
}

/** Cut the room's shape out of the rock. */
function carveRoom(W, R, shape) {
  if (R.maze) { const M = R.maze; R.shape = 'maze'; for (const [i, j] of M.cells) { for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) W.set(R.x + i * 3 + a, R.y + j * 3 + b, FLOOR); const l = M.links.get(M.k(i, j)); if (l.includes(M.k(i + 1, j)) && M.mask(i + 1, j)) for (let b = 0; b < 2; b++) W.set(R.x + i * 3 + 2, R.y + j * 3 + b, FLOOR); if (l.includes(M.k(i, j + 1)) && M.mask(i, j + 1)) for (let a = 0; a < 2; a++) W.set(R.x + i * 3 + a, R.y + j * 3 + 2, FLOOR); } return; }
  const r = W.rng, { x, y, w, h } = R; R.shape = shape; let inside = () => true;
  const cx = (w - 1) / 2, cy = (h - 1) / 2;
  if (shape === 'cut') { const c = Math.min(r.int(1, 3), Math.floor(Math.min(w, h) / 3)), m = r.chance(0.6) ? 15 : r.int(1, 14); inside = (i, j) => !((m & 1 && i + j < c) || (m & 2 && w - 1 - i + j < c) || (m & 4 && i + h - 1 - j < c) || (m & 8 && w - 1 - i + h - 1 - j < c)); }
  else if (shape === 'round') inside = (i, j) => Math.pow(Math.abs(i - cx) / (w / 2), 2.4) + Math.pow(Math.abs(j - cy) / (h / 2), 2.4) <= 1;
  else if (shape === 'cave') { const p1 = r() * 6.3, p2 = r() * 6.3, p3 = r() * 6.3; inside = (i, j) => { const u = (i - cx) / (w / 2), v = (j - cy) / (h / 2), a = Math.atan2(v, u), k = 1.0 + 0.09 * Math.sin(2 * a + p1) + 0.09 * Math.sin(3 * a + p2) + 0.06 * Math.sin(5 * a + p3); return Math.pow(Math.abs(u), 2.3) + Math.pow(Math.abs(v), 2.3) <= Math.pow(k, 2.3); }; }
  else if (shape === 'ell' && w >= 10 && h >= 10) { const q = r.int(0, 3), a = Math.floor(w * r.range(0.35, 0.5)), b = Math.floor(h * r.range(0.35, 0.5)); inside = (i, j) => !((q & 1 ? w - 1 - i : i) < a && (q & 2 ? h - 1 - j : j) < b); }
  else if (shape === 'cross' && w >= 9 && h >= 9) { const a = Math.max(2, Math.floor(w * 0.24)), b = Math.max(2, Math.floor(h * 0.24)); inside = (i, j) => !((i < a || i >= w - a) && (j < b || j >= h - b)); }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (inside(i, j)) W.set(x + i, y + j, FLOOR);
}
/** Little niches in the walls: good spots for chests and shrines. */
function alcoves(W, R) {
  const r = W.rng; for (const d of r.shuffle([0, 1, 3])) { if (!r.chance(W.style.alcove)) continue; const vert = d === 0, len = vert ? R.w : R.h; if (len < 8) continue; const k = r.int(2, len - 5);
    const x = vert ? R.x + k : d === 1 ? R.x + R.w : R.x - 1, y = vert ? R.y - 1 : R.y + k, w = vert ? 3 : 1, h = vert ? 1 : 3; let ok = true;
    for (let j = y - 1; j <= y + h && ok; j++) for (let i = x - 1; i <= x + w; i++) { const o = W.own[j * N + i]; if (o && o !== R.n + 1) ok = false; }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (W.at(x + i - DIRS[d][0], y + j - DIRS[d][1]) !== FLOOR) ok = false;
    if (ok) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { W.set(x + i, y + j, FLOOR); W.own[(y + j) * N + x + i] = R.n + 1; } } }
}
/** Open the corridors and run them into the rooms until they meet the room's floor. */
function carveCor(W, C) {
  for (const s of C.segs) for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) W.set(s.x + i, s.y + j, FLOOR);
  C.ends.forEach(([R, d], e) => { const s = C.segs[e ? C.segs.length - 1 : 0], [dx, dy] = DIRS[d], vert = dx === 0; // the segment that touches this room
    const lx = vert ? s.x : d === 1 ? R.x + R.w : R.x - 1, ly = vert ? (d === 2 ? R.y + R.h : R.y - 1) : s.y; // the first cells outside the room
    W.doors.push({ x: lx, y: ly, w: C.cw, dir: vert ? 'ns' : 'ew' });
    const lane = (k, i) => [lx - dx * k + (vert ? i : 0), ly - dy * k + (vert ? 0 : i)];
    for (let k = 1; k < 9; k++) { let open = 0; for (let i = 0; i < C.cw; i++) if (W.at(...lane(k, i)) === FLOOR) open++; if (open === C.cw) break; for (let i = 0; i < C.cw; i++) W.set(...lane(k, i), FLOOR); }
    for (let k = -1; k <= 3; k++) for (let i = 0; i < C.cw; i++) { const [a, b] = lane(k, i); if (W.at(a, b) === FLOOR) W.keep[b * N + a] = 1; }
    for (const i of [-1, C.cw]) for (const k of [0, -1]) { const [a, b] = lane(k, i); if (W.at(a, b) === SOLID) W.hold[b * N + a] = 1; }
  });
  if (W.style.wobble) for (const s of C.segs) for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) for (const [dx, dy] of DIRS) { const a = s.x + i + dx, b = s.y + j + dy; if (W.at(a, b) === SOLID && !W.hold[b * N + a] && !W.own[b * N + a] && W.rng.chance(W.style.wobble)) W.set(a, b, FLOOR); }
}
/** Shave off floor that is only one cell wide (nobody big fits, and it looks like a mistake). */
function shave(W) {
  const o = (x, y) => W.at(x, y) === FLOOR;
  for (let n = 0; n < 4; n++) { let hit = false;
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) if (o(x, y)) { let ok = false; for (const a of [-1, 0]) for (const b of [-1, 0]) if (o(x + a, y + b) && o(x + a + 1, y + b) && o(x + a, y + b + 1) && o(x + a + 1, y + b + 1)) ok = true; if (!ok) { W.set(x, y, SOLID); hit = true; } }
    if (!hit) break; }
}

/** The way down: an arch in a north wall, 3 cells wide, with rock behind it for the steps. */
function placeExit(W, R) {
  const mid = R.x + (R.w >> 1);
  for (const k of [0, 1, -1, 2, -2, 3, -3]) { const cx = mid + k; let y = 1e9; for (let i = -1; i <= 1; i++) for (let j = R.y - 1; j < R.y + R.h; j++) if (W.at(cx + i, j) === FLOOR) { y = Math.min(y, j); break; }
    if (y > 1e8) continue; let ok = true;
    for (let i = -2; i <= 2 && ok; i++) for (let j = 1; j <= 3; j++) { const o = W.own[(y - j) * N + cx + i]; if (W.at(cx + i, y - j) !== SOLID || (o && o !== R.n + 1)) ok = false; }
    if (!ok) continue;
    for (let i = -1; i <= 1; i++) for (let j = 0; j < 3; j++) { W.set(cx + i, y + j, FLOOR); W.keep[(y + j) * N + cx + i] = 1; }
    for (let i = -2; i <= 2; i++) for (let j = 1; j <= 3; j++) W.hold[(y - j) * N + cx + i] = 1;
    for (let i = -1; i <= 1; i++) W.faces.add(`${cx + i},${y},0`);
    W.exit = { x: cx, y }; return true; }
  return false;
}
/** A small room behind a cracked wall. */
function placeSecret(W) {
  const r = W.rng, list = r.shuffle(W.rooms.filter((q) => q.type !== 'start' && q.type !== 'boss'));
  for (const R of list) for (const d of r.chance(0.6) ? [0, 1, 3] : r.shuffle([1, 3, 0])) { const [dx, dy] = DIRS[d], vert = dx === 0, len = vert ? R.w : R.h;
    for (const k of r.shuffle(Array.from({ length: Math.max(0, len - 4) }, (_, i) => i + 2))) {
      const ex = vert ? R.x + k : d === 1 ? R.x + R.w - 1 : R.x, ey = vert ? R.y : R.y + k; // edge cell of the host room
      let ok = true; for (const i of [-1, 0, 1]) { const a = ex + (vert ? i : 0), b = ey + (vert ? 0 : i); if (W.at(a, b) !== FLOOR || W.at(a + dx, b + dy) !== SOLID || W.hold[(b + dy) * N + a + dx] || W.at(a + 2 * dx, b + 2 * dy) !== SOLID) ok = false; }
      if (!ok || W.keep[ey * N + ex]) continue;
      const w = r.int(4, 5), h = r.int(4, 5), sx = vert ? ex - (w >> 1) : d === 1 ? ex + 3 : ex - 2 - w, sy = vert ? ey - 2 - h : ey - (h >> 1);
      if (!W.clear(sx, sy, w, h, 2, [R.n + 1])) continue;
      const S = addRoom(W, sx, sy, w, h, 'secret'); S.shape = 'rect';
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { W.set(sx + i, sy + j, FLOOR); W.secretCell[(sy + j) * N + sx + i] = 1; }
      const c = [ex + dx, ey + dy], c2 = [ex + 2 * dx, ey + 2 * dy]; W.set(...c, CRACK); W.set(...c2, FLOOR); W.secretCell[c2[1] * N + c2[0]] = 1; W.keep[c2[1] * N + c2[0]] = 1; W.keep[ey * N + ex] = 1; W.keep[(ey + 3 * dy) * N + ex + 3 * dx] = 1;
      for (const i of [-1, 1]) for (const q of [1, 2]) { const a = ex + dx * q + (vert ? i : 0), b = ey + dy * q + (vert ? 0 : i); W.hold[b * N + a] = 1; }
      W.own[c[1] * N + c[0]] = S.n + 1; W.own[c2[1] * N + c2[0]] = S.n + 1; W.out.cracks.push({ id: 'k0', cx: c[0], cy: c[1] }); return true; } }
  return false;
}

// ---------- pillars and pits ----------
const roomCells = (W, R, fn) => { for (let y = R.y - 1; y <= R.y + R.h; y++) for (let x = R.x - 1; x <= R.x + R.w; x++) if (W.own[y * N + x] === R.n + 1) fn(x, y); };
/** Positions for pillars and statues, in neat rows that fit the room. */
function rows(W, R) {
  const long = R.w >= R.h, L = long ? R.w : R.h, S = long ? R.h : R.w, out = []; if (S < 7) return out;
  const inset = S >= 9 ? 2 : 1, step = 3, n = Math.floor((L - 4) / step) + 1, off = Math.floor((L - 1 - (n - 1) * step) / 2);
  for (let i = 0; i < n; i++) for (const s of [inset, S - 1 - inset]) out.push(long ? [R.x + off + i * step, R.y + s] : [R.x + s, R.y + off + i * step]);
  return out;
}
const stand = (W, x, y) => { if (!W.free(x, y)) return false; W.set(x, y, PILLAR); W.used[y * N + x] = 1; return true; };
function pillars(W, R) {
  const r = W.rng, spots = rows(W, R); if (!spots.length) return false;
  return tryFeature(W, () => { let n = 0; const ring = R.w >= 9 && R.h >= 9 && r.chance(0.35);
    if (ring) { const cx = R.x + (R.w - 1) / 2, cy = R.y + (R.h - 1) / 2, k = R.w >= 14 ? 8 : 4; for (let i = 0; i < k; i++) { const a = (i + 0.5) / k * Math.PI * 2; if (stand(W, Math.round(cx + Math.cos(a) * (R.w / 2 - 2.6)), Math.round(cy + Math.sin(a) * (R.h / 2 - 2.6)))) n++; } }
    else for (const [x, y] of spots) if (stand(W, x, y)) n++;
    return n > 1; });
}
function pits(W, R) {
  const r = W.rng, big = R.w >= 11 && R.h >= 10, dig = (x, y) => { if (W.free(x, y)) W.set(x, y, PIT); };
  const kinds = r.shuffle(big ? ['mid', 'mid', 'band', 'band', 'corners', 'twin'] : ['corners', 'corners', 'mid']);
  for (const k of kinds) if (tryFeature(W, () => { const before = W.g.slice(); let n = 0;
    if (k === 'mid') { const ix = R.w >= 12 ? 4 : 3, iy = R.h >= 11 ? 4 : 3, bridge = R.w - ix * 2 >= 7; for (let y = R.y + iy; y < R.y + R.h - iy; y++) for (let x = R.x + ix; x < R.x + R.w - ix; x++) { if (bridge && Math.abs(x - (R.x + (R.w >> 1))) <= 1) continue; const c = (x === R.x + ix || x === R.x + R.w - ix - 1) && (y === R.y + iy || y === R.y + R.h - iy - 1); if (!c || R.w - ix * 2 < 4) dig(x, y); } }
    else if (k === 'band') { const vert = R.w > R.h, a = vert ? R.x + (R.w >> 1) - 1 : R.y + (R.h >> 1) - 1, len = vert ? R.h : R.w, b = r.int(1, len - 4), b2 = b > len / 2 ? 0 : len - 3, wide = r.chance(0.65) ? 1 : 2; for (let i = 0; i < len; i++) { if ((i >= b && i < b + 3) || (i >= b2 && i < b2 + 3)) continue; for (let q = 0; q < wide; q++) vert ? dig(a + q, R.y + i) : dig(R.x + i, a + q); } }
    else if (k === 'twin') { for (const s of [-1, 1]) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if (Math.abs(x) + Math.abs(y) < 2 || R.w > 13) dig(R.x + (R.w >> 1) + s * Math.floor(R.w / 4) + x, R.y + (R.h >> 1) + y); }
    else for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { if (!r.chance(0.6)) continue; const q = r.int(2, 4); for (let j = 0; j < q; j++) for (let i = 0; i < q - j; i++) dig(sx ? R.x + R.w - 1 - i : R.x + i, sy ? R.y + R.h - 1 - j : R.y + j); }
    for (let i = 0; i < N * N; i++) if (before[i] !== W.g[i]) n++; return n >= 3; })) return true;
  return false;
}
/** Hell and abyss: the rock beside floors breaks away. A smooth noise decides where walls still stand. */
function brokenEdges(W) {
  const r = W.rng, s = W.style; if (!s.edge) return; const K = 6, M = Math.ceil(N / K) + 2, v = Array.from({ length: M * M }, () => r());
  const noise = (x, y) => { const a = x / K, b = y / K, i = Math.floor(a), j = Math.floor(b), u = a - i, t = b - j, k = (p, q) => v[(j + q) * M + i + p]; return (k(0, 0) * (1 - u) + k(1, 0) * u) * (1 - t) + (k(0, 1) * (1 - u) + k(1, 1) * u) * t; };
  const deep = W.info.theme === 'abyss' ? 2 : 1, gone = new Uint8Array(N * N); let ring = [];
  for (let y = 3; y < N - 3; y++) for (let x = 3; x < N - 3; x++) if (W.at(x, y) === FLOOR && !W.secretCell[y * N + x]) ring.push(y * N + x);
  for (let d = 0; d < deep; d++) { const next = []; for (const c of ring) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const n = c + i + j * N; if (gone[n] || W.g[n] !== SOLID || W.hold[n]) continue; const x = n % N, y = (n - x) / N, cor = W.own[c] >= 1000;
    let touch = false; for (let b = -1; b <= 1 && !touch; b++) for (let a = -1; a <= 1; a++) if (W.secretCell[n + a + b * N] || W.g[n + a + b * N] === CRACK) touch = true;
    if (touch || noise(x, y) > (cor ? s.bridge : s.edge)) continue; gone[n] = 1; next.push(n); } ring = next; }
  for (let i = 0; i < N * N; i++) if (gone[i]) W.g[i] = PIT;
}

// ---------- filling the rooms ----------
const wx = (c) => (c + 0.5) * CELL;
const near = (list, x, z, d) => list.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < d * d);
/** Floor cells with a wall right behind them. d: which way the wall is (0 north, 1 east, 3 west). */
function wallSpots(W, R, dirs = [0, 1, 3], pad = 1) {
  const out = []; roomCells(W, R, (x, y) => { if (!W.free(x, y)) return; for (const d of dirs) { const [dx, dy] = DIRS[d]; if (W.at(x + dx, y + dy) !== SOLID) continue; let ok = true; for (let i = -pad; i <= pad; i++) { const a = x + (dx ? 0 : i), b = y + (dy ? 0 : i); if (W.at(a, b) !== FLOOR || W.keep[b * N + a] || W.at(a + dx, b + dy) !== SOLID) ok = false; } if (ok) out.push({ x, y, d }); } }); return out;
}
const FACE = [0, -Math.PI / 2, Math.PI, Math.PI / 2];   // back to the wall on side d, looking into the room
const against = (s, off) => ({ x: wx(s.x) + DIRS[s.d][0] * (1 - off), z: wx(s.y) + DIRS[s.d][1] * (1 - off), a: FACE[s.d] });
function takeWall(W, R, dirs, pad = 1, tries = 30) { const l = wallSpots(W, R, dirs, pad); if (!l.length) return null; let best = null, bv = -1; const cx = R.x + R.w / 2; for (let i = 0; i < tries; i++) { const s = W.rng.pick(l), v = (s.d === 0 ? 3 : 0) - Math.abs(s.x - cx) / R.w + W.rng(); if (v > bv) { bv = v; best = s; } } W.used[best.y * N + best.x] = 1; W.faces.add(`${best.x},${best.y},${best.d}`); return best; }
function addChest(W, R, kind, mimic = false) {
  const s = takeWall(W, R, [0, 1, 3]) || takeWall(W, R, [0, 1, 3], 0); let p;
  if (s) p = against(s, 0.75); else { const c = []; roomCells(W, R, (x, y) => { if (W.free(x, y)) c.push([x, y]); }); if (!c.length) return false; const q = W.rng.pick(c); W.used[q[1] * N + q[0]] = 1; p = { x: wx(q[0]), z: wx(q[1]), a: 0 }; }
  W.out.chests.push({ id: 'c' + W.out.chests.length, ...p, kind, r: 0.7, ...(mimic ? { mimic: true } : {}) }); return true;
}
function addShrine(W, R) {
  const s = takeWall(W, R, [0]) || takeWall(W, R, [1, 3]); if (!s) return false;
  W.out.shrines.push({ id: 's' + W.out.shrines.length, ...against(s, 1), kind: W.rng.pick(['wrath', 'haste', 'stone', 'greed', ...(W.info.level > 1 ? ['blood'] : [])]), r: 0.6 }); return true;
}
/** Silas has set up in a side room: no monsters wait in there, two candle stands light his wares. */
function addTrader(W, rooms) {
  for (const R of rooms) { if (R.w < 6 || R.h < 6 || W.out.shrines.some((s) => s.x > R.x * CELL && s.x < (R.x + R.w) * CELL && s.z > R.y * CELL && s.z < (R.y + R.h) * CELL)) continue; const s = takeWall(W, R, [0], 2); if (!s || !W.free(s.x - 1, s.y) || !W.free(s.x + 1, s.y)) continue;
    const p = against(s, 0.8); W.out.npcs.push({ id: 'silas', ...p }); R.camp = true; for (const k of [-1, 1]) { W.used[s.y * N + s.x + k] = 1; W.out.deco.push({ kind: 'candles', x: p.x + k * 1.7, z: p.z - 0.35, a: 0, s: 1, v: k > 0 ? 1 : 2 }); } return true; }
  return false;
}
/** Big things that stand on their own cells. */
function solidDeco(W, kind, cells, a = 0, more = {}) { for (const [x, y] of cells) if (!W.free(x, y)) return false; let x = 0, z = 0; for (const c of cells) { stand(W, c[0], c[1]); x += wx(c[0]); z += wx(c[1]); } W.out.deco.push({ kind, x: x / cells.length, z: z / cells.length, a, s: 1, cells: cells.map((c) => [...c]), ...more }); return true; }
function fireBowl(W, x, y) { if (!stand(W, x, y)) return false; W.out.torches.push({ x: wx(x), z: wx(y), y: 1.45, a: 0, stand: true }); return true; }
function corners(W, R) { const l = []; roomCells(W, R, (x, y) => { if (!W.free(x, y)) return; for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (W.at(x + dx, y) === SOLID && W.at(x, y + dy) === SOLID) l.push({ x, y, dx, dy }); }); return l; }
/** Each room gets ONE idea, and the things in it belong together. */
function furnish(W, R, motif) {
  const r = W.rng, d = W.out.deco, cx = R.x + (R.w >> 1), cy = R.y + (R.h >> 1); R.motif = motif;
  const row = (kind, max, every = 1) => tryFeature(W, () => { let n = 0; rows(W, R).forEach(([x, y], i) => { if (n < max && i % every === 0 && solidDeco(W, kind, [[x, y]], 0, { v: r.int(0, 3) })) n++; }); return n > 1; });
  const wall = (kind, n, dirs = [0]) => { for (let i = 0; i < n; i++) { const s = takeWall(W, R, dirs); if (s) d.push({ kind, ...against(s, 0), s: 1, v: r.int(0, 3) }); } };
  const corner = (kind, n) => { const l = r.shuffle(corners(W, R)); for (let i = 0; i < n && i < l.length; i++) { const c = l[i]; if (!W.free(c.x, c.y)) continue; W.used[c.y * N + c.x] = 1; d.push({ kind, x: wx(c.x) + c.dx * 0.35, z: wx(c.y) + c.dy * 0.35, a: Math.atan2(-c.dx, -c.dy), s: 1, v: r.int(0, 3) }); } };
  const pair = (kind, off) => tryFeature(W, () => { let n = 0; for (const s of [-1, 1]) if (solidDeco(W, kind, [[cx + s * Math.max(2, off), R.y + 1]], 0, { v: r.int(0, 3) })) n++; return n === 2; });
  if (motif === 'tombs') { tryFeature(W, () => { let n = 0; const S = R.h >= 9 ? 2 : 1; for (let x = R.x + 2; x < R.x + R.w - 2; x += 3) for (const y of [R.y + S, R.y + R.h - 2 - S]) if (n < 8 && solidDeco(W, 'tomb', [[x, y], [x, y + 1]], 0, { v: r.int(0, 3) })) n++; return n > 1; }); wall('banner', 1); corner('candles', 2); }
  else if (motif === 'chapel') { const ok = tryFeature(W, () => solidDeco(W, 'altar', [[cx - 1, R.y + 2], [cx, R.y + 2], [cx + 1, R.y + 2]], 0)); wall('banner', 2); corner('candles', 3); if (ok && R.h >= 8) d.push({ kind: 'rug', x: wx(cx), z: wx(cy + 1), a: 0, s: 1, len: (R.h - 6) * CELL }); }
  else if (motif === 'ossuary') { wall('bones', r.int(2, 3), [0, 1, 3]); corner('skulls', 3); }
  else if (motif === 'guard') { pair('statue', Math.floor(R.w / 4)); wall('banner', 1); corner('rubble', 2); }
  else if (motif === 'cages') { pair('cage', Math.floor(R.w / 3)); wall('chains', 2); corner('skulls', 2); }
  else if (motif === 'spikes') { row('spike', 6); wall('chains', 1); corner('skulls', 1); }
  else if (motif === 'obelisks') { row('obelisk', 4, 2); corner('shards', 2); }
  else if (motif === 'crystals') { row('crystal', 4, 3); corner('shards', 3); }
  else if (motif === 'grove') { row('tree', 3, 3); wall('roots', 2, [0, 1, 3]); corner('shrooms', 2); }
  else if (motif === 'sacs') { row('sac', 4, 2); wall('roots', 1); corner('shrooms', 1); }
  else if (motif === 'shrooms') { row('capshroom', 4, 2); corner('shrooms', 3); wall('roots', 1); }
  else if (motif === 'watchers') { row('watcher', 6); corner('candles', 1); }
  else if (motif === 'doors') { tryFeature(W, () => solidDeco(W, 'lonedoor', [[cx - 1, cy], [cx, cy]], 0)); wall('chains', 2); corner('candles', 2); }
  else corner(W.info.theme === 'abyss' ? 'shards' : W.info.theme === 'blight' ? 'shrooms' : 'rubble', 2);
}

function placeTorches(W, gap) {
  const r = W.rng, T = W.out.torches, c = [];
  for (let y = 2; y < N - 2; y++) for (let x = 2; x < N - 2; x++) if (W.at(x, y) === FLOOR && !W.secretCell[y * N + x]) for (const d of [0, 1, 3]) { const [dx, dy] = DIRS[d]; if (W.at(x + dx, y + dy) !== SOLID || W.faces.has(`${x},${y},${d}`)) continue;
    const flat = [-1, 1].every((i) => W.at(x + dx + (dx ? 0 : i), y + dy + (dy ? 0 : i)) === SOLID && W.at(x + (dx ? 0 : i), y + (dy ? 0 : i)) !== SOLID); if (d !== 0 && W.at(x + dx, y - 1) !== SOLID) continue; c.push({ x, y, d, v: r() * 2 + (d === 0 ? 2.5 : 0) + (flat ? 1 : 0) }); }
  c.sort((a, b) => b.v - a.v || a.y - b.y || a.x - b.x);
  for (const s of c) { const p = against(s, 0.02); if (near(T, p.x, p.z, gap)) continue; if (near(W.out.shrines, p.x, p.z, 2.5)) continue; T.push({ x: p.x, z: p.z, y: 1.9, a: p.a }); }
}
/** Rooms that are still dark get fire bowls on posts. */
function lightRooms(W, gap) {
  const T = W.out.torches; for (const R of W.rooms) { if (R.type === 'secret' || R.type === 'boss') continue; const cells = []; roomCells(W, R, (x, y) => { if (W.free(x, y) && W.at(x - 1, y) === FLOOR && W.at(x + 1, y) === FLOOR && W.at(x, y - 1) === FLOOR && W.at(x, y + 1) === FLOOR) cells.push([x, y]); });
    let n = 0; for (const [x, y] of W.rng.shuffle(cells)) { if (n >= 3) break; if (!near(T, wx(x), wx(y), gap) && tryFeature(W, () => fireBowl(W, x, y))) n++; } }
}
function finishLights(W, gap) { for (const o of [...W.out.chests, ...W.out.shrines]) for (const d of [0, 1, 3]) W.faces.add(`${Math.floor(o.x / CELL)},${Math.floor(o.z / CELL)},${d}`); placeTorches(W, gap); lightRooms(W, gap + 1.5); }
function placeProps(W, R, n) {
  const r = W.rng, P = W.out.props, kinds = PROPS[W.info.theme] || PROPS.crypt, spots = [...r.shuffle(corners(W, R)).map((c) => ({ ...c, w: 1 })), ...r.shuffle(wallSpots(W, R)).filter(() => r.chance(0.25)).map((s) => ({ x: s.x, y: s.y, dx: DIRS[s.d][0], dy: DIRS[s.d][1] }))];
  for (const s of spots) { if (n <= 0) return; if (!W.free(s.x, s.y)) continue; W.used[s.y * N + s.x] = 1; const k = s.w ? r.int(2, 4) : r.int(1, 2); let m = 0;
    for (let t = 0; t < 14 && m < k; t++) { const kind = r.pick(kinds), rad = PROP_R[kind], lim = 1 - rad - 0.08; let ox = r.range(-lim, lim), oz = r.range(-lim, lim); if (s.dx) ox = s.dx * (lim - (m ? r() * 0.9 : 0)); if (s.dy) oz = s.dy * (lim - (m ? r() * 0.9 : 0)); const x = wx(s.x) + ox, z = wx(s.y) + oz;
      if (P.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + rad + 0.06)) continue; P.push({ id: 'p' + P.length, x, z, kind, r: rad }); m++; n--; } }
}
/** Fire kegs stand where monsters stand: near a pack, out in the open, so there is something to do with them. */
function addKegs(W, n) {
  const r = W.rng, P = W.out.props, K = []; for (const o of r.shuffle([...W.packs])) { if (K.length >= n) return; const l = [];
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const cx = Math.floor(o.x / CELL) + x, cy = Math.floor(o.z / CELL) + y; if (Math.abs(x) + Math.abs(y) < 1 || !W.free(cx, cy)) continue; let ok = true; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (W.at(cx + a, cy + b) !== FLOOR) ok = false; if (ok && !W.out.spawns.some((s) => Math.hypot(s.x - wx(cx), s.z - wx(cy)) < 1.1) && !K.some((k) => Math.hypot(k.x - wx(cx), k.z - wx(cy)) < 14)) l.push([cx, cy]); }
    if (!l.length) continue; const [x, y] = r.pick(l); W.used[y * N + x] = 1; const k = { id: 'p' + P.length, x: wx(x), z: wx(y), kind: 'keg', r: PROP_R.keg }; P.push(k); K.push(k); }
}
function cellsFor(W, own) { const l = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const c = y * N + x; if (W.own[c] === own && W.g[c] === FLOOR && !W.used[c]) l.push([x, y]); } return l; }
/** One pack: a leader spot, the rest close around it. Small bodies keep a little space between them. */
function addPack(W, cells, plan, pack) {
  const r = W.rng, S = W.out.spawns, sx = wx(W.start.x), sz = wx(W.start.y), ok = cells.filter(([x, y]) => Math.hypot(wx(x) - sx, wx(y) - sz) >= SAFE); if (ok.length < 6) return 0;
  const mid = ok.filter(([x, y]) => DIRS.every(([a, b]) => W.at(x + a, y + b) === FLOOR && W.at(x + a * 2, y + b * 2) === FLOOR)), from = mid.length > 3 ? mid : ok;
  let best = null, bv = -1; for (let i = 0; i < 7; i++) { const c = r.pick(from), x = wx(c[0]), z = wx(c[1]); let d = 30; for (const o of W.packs) d = Math.min(d, Math.hypot(o.x - x, o.z - z)); if (d > bv) { bv = d; best = { x, z }; } }
  W.packs.push(best); const by = ok.map((c) => ({ c, d: Math.hypot(wx(c[0]) - best.x, wx(c[1]) - best.z) + r() * 1.5 })).sort((a, b) => a.d - b.d).slice(0, 12); let made = 0;
  for (const m of plan) for (let t = 0; t < 24; t++) { const c = by[Math.min(by.length - 1, Math.floor(r() * (4 + t / 2)))].c, big = m.role === 'tough' ? 0.1 : 0.55, x = wx(c[0]) + r.range(-big, big), z = wx(c[1]) + r.range(-big, big), gap = m.role === 'tough' ? 1.5 : 1.05; if (near(S, x, z, gap) || Math.hypot(x - sx, z - sz) < 12.05) continue; S.push({ x, z, pack, ...m }); made++; break; }
  return made;
}
function packPlan(r, d, tough, champion) { const l = [], f = r.int(5, d > 9 ? 7 : 6), n = champion ? 2 : r.weighted([[0, 5], [1, 4], [2, 1 + d / 12], [3, d / 16]]); if (champion) l.push({ role: 'tough', champion: true }); else if (tough) l.push({ role: 'tough' }); for (let i = 0; i < n; i++) l.push({ role: 'normal' }); for (let i = 0; i < f; i++) l.push({ role: 'fodder' }); return l; }

const addTrap = (W, t) => W.out.traps.push({ id: 't' + W.out.traps.length, ...t });
const block = (W, x, y, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) W.used[(y + j) * N + x + i] = 1; };
function trapCorridor(W, C) {
  const r = W.rng, s = C.segs.reduce((a, b) => (Math.max(a.w, a.h) > Math.max(b.w, b.h) ? a : b)), len = s.vert ? s.h : s.w; if (len < 4) return false; const hot = W.info.theme === 'hell' || W.info.theme === 'blight', wall = (W.info.mlvl || 1) > 1, kind = r.pick(['spikes', 'scythe', wall ? 'reaper' : 'spikes', ...(hot ? ['vent', 'jet', 'jet'] : [])]), period = kind === 'scythe' ? r.range(2.6, 3.4) : kind === 'vent' ? 4 : kind === 'jet' ? 4.4 : kind === 'reaper' ? 4.6 : 2.8;
  const span = C.cw * CELL; let n = 0; for (let k = 1; k < len - 1; k += 2) { const cx = s.vert ? s.x : s.x + k, cy = s.vert ? s.y + k : s.y, mx = s.vert ? (s.x + C.cw / 2) * CELL : wx(cx), mz = s.vert ? wx(cy) : (s.y + C.cw / 2) * CELL;
    let clean = true; for (let i = 0; i < C.cw; i++) if (W.at(cx + (s.vert ? i : 0), cy + (s.vert ? 0 : i)) !== FLOOR) clean = false; const walls = kind === 'scythe' || kind === 'reaper' || kind === 'jet'; if (walls) for (const i of [-1, C.cw]) if (W.at(cx + (s.vert ? i : 0), cy + (s.vert ? 0 : i)) !== SOLID) clean = false; if (!clean) continue;
    if (kind === 'spikes') addTrap(W, { kind, x: mx, z: mz, w: s.vert ? span - 0.3 : 1.7, d: s.vert ? 1.7 : span - 0.3, a: 0, period, phase: n * period / 2 });
    else if (kind === 'scythe') { const a = s.vert ? 0 : Math.PI / 2; addTrap(W, { kind, x: mx, z: mz, w: span - 0.6, d: 0.9, a, period, phase: n * period * 0.3 }); for (const i of [-1, C.cw]) W.hold[(cy + (s.vert ? 0 : i)) * N + cx + (s.vert ? i : 0)] = 1; }
    else if (kind === 'reaper' || kind === 'jet') { const flip = s.vert && n % 2, len = kind === 'reaper' ? Math.min(3.5, span * 0.66) : Math.min(4.4, span * 0.8); addTrap(W, { kind, x: s.vert ? (flip ? (s.x + C.cw) * CELL - 0.06 : s.x * CELL + 0.06) : wx(cx), z: s.vert ? wx(cy) : s.y * CELL + 0.06, w: len, d: kind === 'reaper' ? 0.8 : 1.1, a: s.vert ? (flip ? Math.PI : 0) : -Math.PI / 2, period, phase: n * period * 0.37 }); for (const i of [-1, C.cw]) W.hold[(cy + (s.vert ? 0 : i)) * N + cx + (s.vert ? i : 0)] = 1; for (const q of s.vert ? [1, 3] : [0]) W.faces.add(`${s.vert ? (q === 1 ? s.x + C.cw - 1 : s.x) : cx},${cy},${q}`); }
    else { const i = n % 2 ? 0 : C.cw - 1; addTrap(W, { kind, x: s.vert ? wx(cx + i) : wx(cx), z: s.vert ? wx(cy) : wx(cy + i), w: 1.7, d: 1.7, a: 0, period, phase: n * 0.9 }); }
    block(W, cx, cy, s.vert ? C.cw : 1, s.vert ? 1 : C.cw); n++; if (n >= 3) break; }
  C.trap = n > 0; return n > 0;
}
/** A room whose middle is a field of spikes (or flame grates) going up in waves. */
function trapRoom(W, R) {
  if (W.rng.chance(0.6)) { const l = [], mx = R.x + (R.w >> 1), my = R.y + (R.h >> 1); roomCells(W, R, (x, y) => { if (W.free(x, y) && Math.max(Math.abs(x - mx), Math.abs(y - my)) > 1) l.push([x, y]); });
    if (l.length >= 16 && W.free(mx, my)) { for (const [x, y] of l) { addTrap(W, { kind: 'plate', x: wx(x), z: wx(y), w: 1.8, d: 1.8, a: 0, period: 3, phase: 0 }); W.used[y * N + x] = 1; } for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) W.used[(my + b) * N + mx + a] = 1; W.out.chests.push({ id: 'c' + W.out.chests.length, x: wx(mx), z: wx(my), a: 0, kind: (W.info.mlvl || 1) > 5 ? 'gold' : 'iron', r: 0.7 }); R.plates = true; return true; } }
  const kind = W.info.theme === 'hell' || W.info.theme === 'blight' ? 'vent' : 'spikes', period = kind === 'vent' ? 4.2 : 3; let n = 0;
  for (let y = R.y + 2; y + 1 < R.y + R.h - 1; y += 3) for (let x = R.x + 2; x + 1 < R.x + R.w - 1; x += 3) { if (n >= 9 || ![[0, 0], [1, 0], [0, 1], [1, 1]].every(([a, b]) => W.free(x + a, y + b))) continue; const s = kind === 'spikes' ? 3.7 : 1.9; addTrap(W, { kind, x: (x + 1) * CELL, z: (y + 1) * CELL, w: s, d: s, a: 0, period, phase: ((x - R.x + y - R.y) / 3 * 0.9) % period }); block(W, x, y, 2, 2); n++; }
  return n > 2;
}

/** A chained chest in the middle of a room, with space to fight round it. */
function sealChest(W, rooms) { for (const R of rooms) { const c = []; for (let y = R.y + 3; y < R.y + R.h - 3; y++) for (let x = R.x + 3; x < R.x + R.w - 3; x++) { let ok = true; for (let b = -2; b <= 2 && ok; b++) for (let a = -2; a <= 2 && ok; a++) if (Math.abs(a) < 2 && Math.abs(b) < 2 ? !W.free(x + a, y + b) : W.g[(y + b) * N + x + a] !== FLOOR) ok = false; if (ok) c.push([x, y, Math.hypot(x + 0.5 - R.x - R.w / 2, y + 0.5 - R.y - R.h / 2)]); } if (!c.length) continue; const [x, y] = c.sort((a, b) => a[2] - b[2])[0]; block(W, x - 1, y - 1, 3, 3); W.out.chests.push({ id: 'c' + W.out.chests.length, x: wx(x), z: wx(y), a: 0, kind: 'sealed', r: 0.7, sealed: true }); return true; } return false; }
/** Single plates lie about in ordinary rooms: a dark square full of holes that bites when you stand on it. */
function loosePlates(W, rooms, n) { const r = W.rng; for (let t = 0; t < 40 && n > 0; t++) { const R = r.pick(rooms), x = r.int(R.x + 1, R.x + R.w - 2), y = r.int(R.y + 1, R.y + R.h - 2); if (R.type === 'trap' || !W.free(x, y) || near(W.out.traps, wx(x), wx(y), 5)) continue; addTrap(W, { kind: 'plate', x: wx(x), z: wx(y), w: 1.8, d: 1.8, a: 0, period: 3, phase: 0 }); W.used[y * N + x] = 1; n--; } }
/** The deepest dead ends of a maze hide the good things. */
function mazeHoard(W, R, d) {
  const M = R.maze, far = steps(W.g, N, W.start.x, W.start.y), l = M.cells.filter(([i, j]) => M.links.get(M.k(i, j)).length === 1).map(([i, j]) => ({ i, j, x: R.x + i * 3, y: R.y + j * 3 })).filter((c) => [0, 1].every((a) => [0, 1].every((b) => W.free(c.x + a, c.y + b)))).sort((a, b) => far[b.y * N + b.x] - far[a.y * N + a.x]);
  l.slice(0, 2).forEach((c, q) => { const to = M.links.get(M.k(c.i, c.j))[0], ti = to % M.m, tj = (to - ti) / M.m, X = (c.x + 1) * CELL, Z = (c.y + 1) * CELL, dx = ti - c.i, dz = tj - c.j; W.out.chests.push({ id: 'c' + W.out.chests.length, x: X - dx * 1.2, z: Z - dz * 1.2, a: Math.atan2(dx, dz), kind: q ? 'iron' : 'gold', r: 0.7 }); block(W, c.x, c.y, 2, 2); if (!q) W.stash = { x: X + dx * 0.8, z: Z + dz * 0.8 }; });
}

// ---------- a whole floor ----------
function layoutFloor(W) {
  const r = W.rng, d = W.info.mlvl || 1, n = clamp(8 + Math.floor(d / 5) + r.int(0, 2), 8, 13), halls = W.info.theme === 'dread' ? 3 : clamp(1 + r.int(0, 1) + Math.floor(d / 9), 1, 3);
  const s = sizeFor(W, 'start'), start = addRoom(W, 76, 76, s[0], s[1], 'start'), path = [start], main = Math.round(n * 0.62), hallAt = new Set(); while (hallAt.size < halls) hallAt.add(r.int(2, n - 1));
  let back = -1; const maze = (W.info.level === 1 ? W.info.floor === 2 : r.chance(0.45)) ? r.int(2, main - 1) : -1, through = r.chance(0.5);
  for (let i = 1; i < n; i++) { let R = null;
    if (i === maze) { let M = null; for (let t = 0; t < 14 && !M; t++) { const z = mazeRoom(W); if (!z) continue; const par = path[path.length - 1 - (t > 6 && path.length > 2 ? 1 : 0)]; if (par !== start) M = attach(W, par, 'maze', [0, 1, 2, 3].filter((k) => k !== back), { size: [z.w, z.h], gap: r.int(3, 5), cw: 2, maze: z }); }
      if (M) { if (through) { back = -1; path.push(M); } else for (let t = 0; t < 4; t++) if (attach(W, M, 'normal')) break; } }
    for (let t = 0; t < 8 && !R; t++) { const par = i < main ? path[path.length - 1 - (t > 4 ? r.int(0, Math.min(2, path.length - 1)) : 0)] : r.pick(W.rooms.filter((q) => q.links.length < 4 && q !== start)); R = attach(W, par, hallAt.has(i) ? 'hall' : 'normal', [0, 1, 2, 3].filter((k) => i >= main || k !== back)); if (R && i < main) { back = W.cors[W.cors.length - 1].ends[1][1]; path.push(R); } }
    if (!R) return false; }
  // loops
  const pairs = []; for (const A of W.rooms) for (const B of W.rooms) if (A.n < B.n && !A.links.includes(B.n)) pairs.push([A, B]);
  const want = Math.min(5, 2 + Math.floor(d / 8) + (n > 10 ? 1 : 0)); W.loops = 0; for (const [A, B] of r.shuffle(pairs)) { if (W.loops >= want) break; if (A.links.length > 3 || B.links.length > 3 || (A === start && start.links.length >= 2)) continue; if (connect(W, A, B)) W.loops++; }
  W.start = { x: start.x + (start.w >> 1), y: start.y + (start.h >> 1) }; return W.loops > 0;
}
function shapeFloor(W) {
  const r = W.rng, s = W.style; for (const R of W.rooms) { carveRoom(W, R, R.type === 'start' ? (W.info.theme === 'blight' || W.info.theme === 'abyss' ? 'round' : 'cut') : R.shape || r.weighted(s.shapes)); if (R.type !== 'start' && !R.maze) alcoves(W, R); }
  for (const C of W.cors) carveCor(W, C); shave(W);
  for (let y = -2; y <= 1; y++) for (let x = -2; x <= 2; x++) { const c = (W.start.y + y) * N + W.start.x + x; if (W.g[c] === FLOOR) W.keep[c] = 1; }
}
const STANDING = ['tombs', 'spikes', 'obelisks', 'crystals', 'grove', 'sacs', 'shrooms', 'watchers'];   // ideas that need the pillar spots
function makeFloor(W) {
  const r = W.rng, d = W.info.mlvl || 1, s = W.style, theme = W.info.theme;
  if (!layoutFloor(W)) return false; shapeFloor(W);
  // the exit: the room furthest on foot
  const far = steps(W.g, N, W.start.x, W.start.y), rd = new Map(W.rooms.map((R) => { let b = 0; roomCells(W, R, (x, y) => { b = Math.max(b, far[y * N + x]); }); return [R, b]; }));
  const list = W.rooms.filter((R) => R.type !== 'start' && !R.maze).sort((a, b) => rd.get(b) - rd.get(a)); let ex = null; for (const R of list.slice(0, 3)) if (placeExit(W, R)) { ex = R; break; } if (!ex) return false;
  if (steps(W.g, N, W.start.x, W.start.y)[W.exit.y * N + W.exit.x] < 34) return false; ex.type = 'exit';
  if (r.chance(0.8)) placeSecret(W);
  const secret = W.rooms.find((R) => R.type === 'secret'), rest = W.rooms.filter((R) => R.type === 'normal' || R.type === 'hall');
  // loot rooms like dead ends, the trap room likes to be on the way
  const nl = rest.length >= 8 && r.chance(0.6) ? 2 : 1, loot = rest.filter((R) => R.type === 'normal').sort((a, b) => a.links.length - b.links.length || rd.get(b) - rd.get(a)).slice(0, nl); loot.forEach((R) => { R.type = 'loot'; });
  const cors = W.cors.filter((C) => W.rooms[C.a].type !== 'start' && W.rooms[C.b].type !== 'start'); let trapped = false;
  const tr = rest.filter((R) => R.type === 'normal' && R.links.length >= 2 && Math.min(R.w, R.h) >= 8); if (tr.length && r.chance(0.5)) { const R = r.pick(tr); R.type = 'trap'; trapped = trapRoom(W, R); if (!trapped) R.type = 'normal'; }
  let halls = (trapped ? 0 : 1) + (d > 4 ? 1 : 0) + (d > 12 ? 1 : 0); for (const C of r.shuffle(cors)) { if (halls <= 0) break; if (trapCorridor(W, C)) halls--; }
  // shape inside the rooms
  for (const R of W.rooms) { if (R.type === 'secret' || R.type === 'start' || R.type === 'trap' || R.maze) continue; const pit = R.type !== 'loot' && r.chance(s.pits) && pits(W, R); if (!pit && r.chance(R.type === 'hall' ? s.pillars : s.pillars * 0.45)) R.columns = pillars(W, R); }
  brokenEdges(W);
  // things
  for (const R of loot) addChest(W, R, d >= 10 || r.chance(0.35 + d * 0.03) ? 'gold' : 'iron'); if (secret) addChest(W, secret, r.chance(0.5) ? 'gold' : 'iron');
  const mz = W.rooms.find((R) => R.maze); if (mz) mazeHoard(W, mz, d);
  loosePlates(W, rest, clamp(2 + Math.floor(d / 4), 2, 6));
  if (W.info.level > 1 && r.chance(0.55)) sealChest(W, r.shuffle(rest.filter((R) => R.w >= 8 && R.h >= 7 && R.type !== 'trap' && R.type !== 'maze' && R.type !== 'loot')));
  const plain = r.shuffle(rest.filter((R) => R.type !== 'loot')), nc = r.int(1, 2); for (let i = 0; i < nc && i < plain.length; i++) addChest(W, plain[i], 'wood', d >= 4 && r.chance(0.18));
  const ns = r.int(1, 2); let made = 0; for (const R of r.shuffle([...plain])) if (made < ns && addShrine(W, R)) made++; if (!made) for (const R of rest) if (addShrine(W, R)) break;
  if (W.info.level > 1 && r.chance(0.25)) addTrader(W, plain);
  let last = ''; for (const R of W.rooms) { if (R.type === 'secret' || R.type === 'trap' || R.type === 'start' || R.maze) continue; let m = R.type === 'exit' ? { crypt: 'guard', hell: 'guard', blight: 'shrooms' }[theme] || 'plain' : r.weighted(s.motifs); if (m === last) m = r.weighted(s.motifs); if (R.columns && STANDING.includes(m)) m = 'plain'; last = m; furnish(W, R, m); }
  finishLights(W, s.torch); for (const R of W.rooms) placeProps(W, R, R.type === 'start' ? 3 : R.type === 'secret' ? 4 : R.type === 'loot' ? 6 : r.int(3, 7));
  // monsters: every pack goes where there is most room per pack so far
  const goal = clamp(d === 1 ? 45 : d === 2 ? 60 : 66 + d * 2.2, 45, 106), zones = []; for (const R of W.rooms) { if (R.type === 'start' || R.type === 'secret' || R.camp) continue; const c = cellsFor(W, R.n + 1); zones.push({ c, R, n: 0, v: c.length * ({ hall: 1.25, loot: 1.5, trap: 0.6, exit: 0.9, maze: 0.42 }[R.type] || 1) }); }
  for (const C of W.cors) { const c = cellsFor(W, 1000 + C.n); if (c.length >= 15 && !C.trap) zones.push({ c, n: 0, v: c.length * 0.3 }); }
  let total = 0, pack = 0; const best = zones.filter((q) => q.R && q.c.length > 25 && (q.R.type === 'hall' || q.R.type === 'exit' || q.R.type === 'loot')), champ = best.length ? r.pick(best) : zones[zones.length - 1];
  const put = (z, plan) => { const m = addPack(W, z.c, plan, pack); z.n++; if (m) { total += m; pack++; } else z.v = 0; };
  put(champ, packPlan(r, d, true, true)); for (const z of zones) if (z.R?.type === 'loot' && z !== champ) put(z, packPlan(r, d, true, false));
  for (let g = 0; g < 60 && total < goal - 3; g++) { zones.sort((a, b) => b.v / (b.n + 1) - a.v / (a.n + 1)); put(zones[0], packPlan(r, d, r.chance(d === 1 ? 0.12 : 0.3 + d * 0.01), false)); }
  addKegs(W, r.int(2, 4));
  return true;
}

// ---------- a boss floor: short way in, one big arena, the way on behind it ----------
const ARENA = { malgroth: { w: 19, h: 17, shape: 'cut' }, hollowking: { w: 19, h: 18, shape: 'round' }, blightelder: { w: 20, h: 18, shape: 'cave' }, dread: { w: 21, h: 20, shape: 'rect' } };
function makeBoss(W) {
  const r = W.rng, d = W.info.mlvl || 1, s = W.style, boss = W.info.boss, A = ARENA[boss] || ARENA.malgroth, cw = Math.max(3, s.cor);
  const start = addRoom(W, 76, 110, r.int(8, 9), 7, 'start'); W.start = { x: start.x + (start.w >> 1), y: start.y + 3 };
  const side = r.pick([0, 1, 3]), hall = attach(W, start, 'normal', [side], { d: side, size: [r.int(10, 12), r.int(9, 10)], gap: side === 0 ? 5 : 6, cw }); if (!hall) return false;
  const arena = attach(W, hall, 'boss', [0], { d: 0, size: [A.w, A.h], gap: 5, cw, mid: true }); if (!arena) return false; arena.shape = A.shape; hall.shape = W.info.theme === 'blight' ? 'cave' : 'cut'; shapeFloor(W);
  if (!placeExit(W, arena)) return false; const cx = arena.x + (arena.w - 1) / 2, cy = arena.y + (arena.h - 1) / 2; W.boss = { x: Math.round(cx), y: Math.round(cy) - 2 };
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) W.keep[(W.boss.y + y) * N + W.boss.x + x] = 1;
  const at = (x, y) => [Math.round(cx + x), Math.round(cy + y)], pit = (x, y) => { const [a, b] = at(x, y); if (W.free(a, b) && Math.abs(a - cx) < arena.w / 2 - 1.6) W.set(a, b, PIT); };
  tryFeature(W, () => {
    if (boss === 'malgroth') { for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) if (x + y < 4) pit(sx * (5 + x), sy * (4 + y)); for (const k of [-6, 6]) stand(W, ...at(k, 0)); }
    else if (boss === 'hollowking') { for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * Math.PI * 2; stand(W, ...at(Math.cos(a) * 6.2, Math.sin(a) * 5.6)); } }
    else if (boss === 'blightelder') { for (const [x, y] of [[-6, -3], [6, -3], [-5, 4], [5, 4]]) solidDeco(W, 'tree', [at(x, y)], 0, { v: 1 }); }
    else for (const x of [-7, 7]) for (const y of [-6, -2, 2, 6]) stand(W, ...at(x, y)); });
  if (boss === 'blightelder') tryFeature(W, () => { for (const sx of [-1, 1]) for (let y = 0; y < 2; y++) for (let x = 0; x < 3; x++) pit(sx * (6 + x), 6 + y); });
  // fire bowls stand in pairs so the arena is lit evenly
  for (const [x, y] of boss === 'dread' ? [[4, -8], [4, 8], [9, 0]] : boss === 'hollowking' ? [[3, 7], [8, 0]] : boss === 'blightelder' ? [[3, -6], [2, 6]] : [[3, -6], [3, 6]]) tryFeature(W, () => { for (const k of [-1, 1]) if (!fireBowl(W, ...at(k * x, y))) return false; });
  brokenEdges(W); addChest(W, hall, 'iron'); addShrine(W, hall); furnish(W, hall, r.weighted(s.motifs)); finishLights(W, s.torch); for (const R of [start, hall]) placeProps(W, R, 4);
  let pack = 0; const c = cellsFor(W, hall.n + 1); for (let i = 0; i < 2; i++) if (addPack(W, c, packPlan(r, d, i === 1, false), pack)) pack++; return true;
}

// ---------- putting it in its final form ----------
function finish(W, seed) {
  const b = W.box(), m = 3, x0 = b.x0 - m, y0 = b.y0 - m, w = b.x1 - b.x0 + 1 + m * 2, h = b.y1 - b.y0 + 1 + m * 2, grid = new Uint8Array(w * h), ox = -x0 * CELL, oz = -y0 * CELL;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) grid[y * w + x] = W.at(x + x0, y + y0);
  const mv = (o) => ({ ...o, x: o.x + ox, z: o.z + oz }), sp = (c) => ({ x: wx(c.x) + ox, z: wx(c.y) + oz }), o = W.out, start = sp(W.start);
  return { id: W.info.id, kind: W.info.kind || 'floor', theme: W.info.theme, boss: W.info.boss || null, look: lookFor(W.info, seed), seed, w, h, grid, rooms: W.rooms.map((R) => ({ id: R.id, x: R.x - x0, y: R.y - y0, w: R.w, h: R.h, type: R.type })),
    start, waypoint: { x: start.x - 2.8, z: start.z }, portal: { x: start.x + 2.8, z: start.z }, exit: W.exit ? { ...sp(W.exit), a: Math.PI } : null, stash: W.stash ? mv(W.stash) : null, bossSpot: W.boss ? sp(W.boss) : null,
    spawns: o.spawns.map(mv), chests: o.chests.map(mv), shrines: o.shrines.map(mv), npcs: o.npcs.map(mv), props: o.props.map(mv), cracks: o.cracks.map((c) => ({ id: c.id, cx: c.cx - x0, cy: c.cy - y0 })), traps: o.traps.map(mv), torches: o.torches.map(mv),
    deco: o.deco.map((q) => { const t = mv(q); if (q.cells) t.cells = q.cells.map(([x, y]) => [x - x0, y - y0]); return t; }), doors: W.doors.map((q) => ({ x: q.x - x0, y: q.y - y0, w: q.w, dir: q.dir })), loops: W.loops || 0 };
}
/** Everything that could be wrong with a plan, as short texts. Empty list = good. */
export function checkPlan(p) {
  const bad = [], { w, h, grid } = p, cell = (x, z) => { const a = Math.floor(x / CELL), b = Math.floor(z / CELL); return a < 0 || b < 0 || a >= w || b >= h ? 0 : grid[b * w + a]; }, idx = (o) => Math.floor(o.z / CELL) * w + Math.floor(o.x / CELL);
  const s = [Math.floor(p.start.x / CELL), Math.floor(p.start.z / CELL)], open = grid.slice(); for (const c of p.cracks) { if (grid[c.cy * w + c.cx] !== CRACK) bad.push('crack is not on a cracked wall'); open[c.cy * w + c.cx] = FLOOR; }
  const d = steps(grid, w, ...s), d2 = steps(open, w, ...s), wide = wideReach(grid, w, h, ...s); let hidden = false;
  for (let i = 0; i < grid.length; i++) if (grid[i] === FLOOR) { if (d[i] < 0) hidden = true; if (d2[i] < 0) { bad.push('floor that nobody can reach'); break; } if (p.kind !== 'town' && d[i] >= 0 && !wide[i]) { bad.push('floor too narrow for big monsters'); break; } }
  if (hidden && !p.cracks.length) bad.push('cut-off part without a crack'); if (!hidden && p.cracks.length) bad.push('secret room is not secret');
  for (let x = 0; x < w; x++) if (grid[x] || grid[(h - 1) * w + x]) { bad.push('floor at the rim'); break; } for (let y = 0; y < h; y++) if (grid[y * w] || grid[y * w + w - 1]) { bad.push('floor at the rim'); break; }
  const on = (l, n, hid) => { for (const o of l) if (cell(o.x, o.z) !== FLOOR) bad.push(n + ' not on floor'); else if (d[idx(o)] < 0 && !hid) bad.push(n + ' out of reach'); };
  on([p.start], 'start'); on([p.waypoint], 'waypoint'); on([p.portal], 'portal spot'); if (p.kind === 'town') { on([p.gate], 'gate'); on(p.npcs, 'townsfolk'); return bad; } if (p.exit) on([p.exit], 'exit'); else bad.push('no exit'); if (p.bossSpot) on([p.bossSpot], 'boss'); on(p.npcs || [], 'trader'); on(p.spawns, 'monster'); on(p.chests, 'chest', true); on(p.shrines, 'shrine'); on(p.props, 'prop', true); on(p.traps, 'trap');
  for (const q of p.spawns) if (Math.hypot(q.x - p.start.x, q.z - p.start.z) < 12) { bad.push('monster too close to the start'); break; }
  for (const q of p.props) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (cell(q.x + a * q.r * 0.95, q.z + b * q.r * 0.95) !== FLOOR) { bad.push('prop pokes into a wall'); break; }
  for (const q of p.doors) for (let i = 0; i < q.w; i++) { const x = (q.x + (q.dir === 'ns' ? i : 0) + 0.5) * CELL, z = (q.y + (q.dir === 'ns' ? 0 : i) + 0.5) * CELL; if (p.props.some((o) => Math.hypot(o.x - x, o.z - z) < 2)) { bad.push('prop in a doorway'); break; } }
  for (const t of p.torches) { const v = cell(t.x, t.z), back = cell(t.x - Math.sin(t.a) * 0.5, t.z - Math.cos(t.a) * 0.5); if (t.stand ? v !== PILLAR : back !== SOLID) { bad.push('torch without a wall'); break; } }
  for (const o of p.deco) if (o.cells && o.cells.some(([x, y]) => grid[y * w + x] !== PILLAR)) { bad.push('big deco off its cells'); break; }
  const ids = [...p.chests, ...p.shrines, ...p.props, ...p.traps, ...p.cracks, ...p.rooms].map((o) => o.id); if (new Set(ids).size !== ids.length) bad.push('two things share an id');
  if (p.kind === 'floor') { if (!p.shrines.length) bad.push('no shrine'); if (!p.traps.length) bad.push('no trap'); if (!p.chests.length) bad.push('no chest'); if (p.spawns.filter((q) => q.champion).length !== 1) bad.push('champion missing'); if (p.spawns.length < 38) bad.push('too few monsters'); if (p.exit && d[idx(p.exit)] < 34) bad.push('exit too close'); }
  if (p.kind === 'boss') { if (!p.bossSpot) bad.push('no boss spot'); if (!p.chests.length) bad.push('no last chest'); if (!p.shrines.length) bad.push('no last shrine'); }
  return bad;
}
export const planStats = { tries: 0, made: 0, why: {} };
/** The plan of a floor. info comes from data/levels.js floorInfo(). */
/** Which of the three looks of its theme a floor gets (0, 1, 2). A floor does not know the seed of the next one, so every second floor has a fixed look and the ones in between draw from what is left: two floors in a row never look the same. */
export function lookFor(info, seed) { if (info.kind === 'boss') return 0; const n = ((info.level || 1) - 1) * 3 + (info.floor || 1) - 1, fixed = (k) => ((k + 1) >> 2) % 3; if (n % 2) return fixed(n); const l = [0, 1, 2].filter((v) => v !== fixed(n + 1) && (n === 0 || v !== fixed(n - 1))); return l[hashSeed('look', info.id, seed) % l.length]; }
export function makePlan(info, seed) {
  let last = null; const why = (t) => { planStats.why[t] = (planStats.why[t] || 0) + 1; };
  for (let t = 0; t < 200; t++) { planStats.tries++; const W = new Work(info, makeRng(hashSeed('floor', info.id, seed, t))); if (!(info.kind === 'boss' ? makeBoss(W) : makeFloor(W))) { why('layout'); continue; }
    const p = finish(W, seed), bad = checkPlan(p); if (!bad.length) { planStats.made++; return p; } last = p; for (const b of new Set(bad)) why(b); }
  console.error('no good plan for', info.id, seed); return last;
}
