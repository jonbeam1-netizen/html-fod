// The houses of Mourncross: crooked timber, uneven plaster with brick behind it, stone feet, and roofs laid tile by tile that sag with age.
// Doors, windows, dormers and chimneys are sculpted pieces (tools/blender-level/town_pieces.py).
import * as THREE from '../../../lib/three.module.min.js';
import { makeRng } from '../../core/util.js';
import { LAYERS as L } from './bake.js';
import { getPiece, linear } from './pieces.js';
import { blockFace, noise } from './shell.js';

const PI = Math.PI, C = (c) => new THREE.Color(c), tint = new THREE.Color();
/** A place in the world with its own directions: +z is the front. */
export class Frame {
  constructor(x, z, a) { this.x = x; this.z = z; this.a = a; this.c = Math.cos(a); this.s = Math.sin(a); }
  P(x, y, z) { return [this.x + x * this.c + z * this.s, y, this.z - x * this.s + z * this.c]; }
  D(x, z) { return [x * this.c + z * this.s, 0, -x * this.s + z * this.c]; }
  /** One wall of a house. which: f front, r right, b back, l left. S(u,y,o): u along the wall, o out of it. */
  side(which, hw, hd) { const [nx, nz, a] = { f: [0, 1, 0], r: [1, 0, PI / 2], b: [0, -1, PI], l: [-1, 0, -PI / 2] }[which], half = nx ? hd : hw, d = nx ? hw : hd; return { n: this.D(nx, nz), t: this.D(nz, -nx), a: this.a + a, half, S: (u, y, o = 0) => this.P(nx * (d + o) + nz * u, y, nz * (d + o) - nx * u) }; }
}
/** A squared timber from A to B, w wide and standing d out of the wall. n: the way it looks. */
export function bar(b, A, B, w, d, n, k = 1) {
  const e = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], l = Math.hypot(...e) || 1; e[0] /= l; e[1] /= l; e[2] /= l; const s = [n[1] * e[2] - n[2] * e[1], n[2] * e[0] - n[0] * e[2], n[0] * e[1] - n[1] * e[0]], q = (P, i, o) => [P[0] + s[0] * i * w / 2 + n[0] * o * d, P[1] + s[1] * i * w / 2 + n[1] * o * d, P[2] + s[2] * i * w / 2 + n[2] * o * d];
  b.shift(A[0] * 1.7 + A[1], A[2] * 1.3 + B[1], Math.abs(e[1]) < 0.7 ? 1 : 0); b.face([q(A, -1, 1), q(B, -1, 1), q(B, 1, 1), q(A, 1, 1)], k); b.face([q(A, 1, 1), q(B, 1, 1), q(B, 1, 0), q(A, 1, 0)], [k, k, k * 0.5, k * 0.5]); b.face([q(A, -1, 0), q(B, -1, 0), q(B, -1, 1), q(A, -1, 1)], [k * 0.4, k * 0.4, k * 0.8, k * 0.8]); b.face([q(A, -1, 0), q(A, -1, 1), q(A, 1, 1), q(A, 1, 0)], k * 0.8); b.face([q(B, 1, 0), q(B, 1, 1), q(B, -1, 1), q(B, -1, 0)], k * 0.8);
}
/** A roof. w: half its length along the ridge (local x), run: from ridge to eave, y: height of the ridge, drop: how far the eave lies below it. sides: which slopes (1 front, -1 back). */
export function tileRoof(b, F, { w, run, y, drop, sag = 0.12, cols, tw = 0.44, seed = 1, sides = [1, -1], moss = 0.5, ridge = true, zoff = 0, gap = 0.014 }) {
  const r = makeRng(seed * 71 + 5), len = Math.hypot(run, drop), n = Math.max(3, Math.round(len / 0.37)), m = Math.round(w * 2 / tw), [c1, c2] = cols.map(C), Y = (u, t) => y - drop * (t - 0.09 * t * t * t) - sag * (1 - (u / w) ** 2) * (1 - 0.35 * t) + (noise(u * 0.9 + seed, t * 2.2, 5) - 0.5) * 0.07;
  for (const s of sides) { const P = (u, t, o) => F.P(u, Y(u, t) + o, s * run * t + zoff), order = (q) => (s > 0 ? q : [q[1], q[0], q[3], q[2]]);
    b.paint(c1, 0.22, 0, L.wood).shift(0, 0); for (let i = 0; i < 6; i++) { const u0 = -w + i * w / 3, u1 = u0 + w / 3; for (let j = 0; j < 3; j++) b.quad(...order([P(u0, (j + 1) / 3, -0.03), P(u1, (j + 1) / 3, -0.03), P(u1, j / 3, -0.03), P(u0, j / 3, -0.03)]), 1); }
    for (let i = n - 1; i >= 0; i--) for (let k = -1; k <= m; k++) { let u0 = -w + (k + (i % 2 ? 0.5 : 0)) * tw + r.range(-0.02, 0.02), u1 = u0 + tw - gap; u0 = Math.max(-w, u0); u1 = Math.min(w, u1); if (u1 - u0 < 0.1 || r.chance(gap)) continue; const t0 = i / n, t1 = Math.min(1.04, (i + 1) / n + r.range(0.012, 0.04)), up = r.range(0.045, 0.075), slip = r.chance(0.04) ? r.range(0.03, 0.06) : 0, um = (u0 + u1) / 2, g = noise(um / 1.6 + seed * 3, t0 * 2.4 + s, 8);
      b.paint(tint.copy(c1).lerp(c2, r()), r.range(0.72, 1.12), 0, L.trim, 0.25).shift(r() * 7, r() * 7).moss(moss * Math.max(0, g * 1.9 - 0.45)); const a = P(u0, t1 + slip, up + r.range(-0.012, 0.012)), e = P(u1, t1 + slip, up + r.range(-0.012, 0.012)), f = P(u1, t0 + slip, 0.012), h = P(u0, t0 + slip, 0.012); b.face(order([a, e, f, h]), 1); const a2 = [a[0], a[1] - 0.075, a[2]], e2 = [e[0], e[1] - 0.075, e[2]]; b.quad(...order([a2, e2, e, a]), 0.4, 0.4, 0.7, 0.7); } }
  if (ridge) for (let u = -w - 0.04; u < w; u += 0.46) { const h = 0.1, v = Math.min(w + 0.05, u + 0.5), q = r.range(0, 0.035), A = F.P(u, Y(u, 0) + 0.02 + q, zoff), B = F.P(v, Y(v, 0) + 0.045 + q, zoff), z = F.D(0, 1), o = (P, i, j) => [P[0] + z[0] * i, P[1] + j, P[2] + z[2] * i]; b.paint(tint.copy(c1).lerp(c2, r()), r.range(0.75, 1), 0, L.trim).shift(r() * 7, r() * 7).moss(moss * 0.3); b.face([o(A, 0.17, -0.05), o(B, 0.17, -0.05), o(B, 0.07, h), o(A, 0.07, h)], 1); b.face([o(A, 0.07, h), o(B, 0.07, h), o(B, -0.07, h), o(A, -0.07, h)], 1.1); b.face([o(A, -0.07, h), o(B, -0.07, h), o(B, -0.17, -0.05), o(A, -0.17, -0.05)], 0.9); const E = [o(B, 0.17, -0.05), o(B, -0.17, -0.05), o(B, -0.07, h), o(B, 0.07, h)], G = [o(A, -0.17, -0.05), o(A, 0.17, -0.05), o(A, 0.07, h), o(A, -0.07, h)]; b.face(E, 0.6); b.face(G, 0.6); }
}
/** Plaster on a wall, uneven, dirty at the foot; here and there it has come off the bricks. top(u): how high it goes. */
function plaster(b, W, u0, u1, y0, top, col, brick, seed) {
  const n = Math.max(1, Math.round((u1 - u0) / 0.5)), hi = Math.max(top(u0), top(u1), top((u0 + u1) / 2)), m = Math.max(1, Math.round((hi - y0) / 0.5)), r = makeRng(seed), D = (u, y) => (noise(u * 0.9 + seed, y * 0.9, 3) - 0.5) * 0.07, K = (u, y) => (0.62 + 0.38 * Math.min(1, (y - y0) / 0.8)) * (0.84 + 0.32 * noise(u * 0.7 + seed * 2, y * 0.8, 6));
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = u0 + (u1 - u0) * i / n, e = u0 + (u1 - u0) * (i + 1) / n, ta = top(a), te = top(e), y = (t, q) => Math.min(t, y0 + (hi - y0) * q / m), q = [[a, y(ta, j)], [e, y(te, j)], [e, y(te, j + 1)], [a, y(ta, j + 1)]]; if (q[3][1] - q[0][1] < 0.01 && q[2][1] - q[1][1] < 0.01) continue; const um = (a + e) / 2, ym = (q[0][1] + q[2][1]) / 2, bare = noise(um * 0.75 + seed * 5, ym * 0.85, 12) > 0.69 && ta > y0 + (hi - y0) * (j + 1) / m && te > y0 + (hi - y0) * (j + 1) / m;
    if (bare) { b.paint(brick, 0.35, 0, L.pitted).shift(0, 0); b.quad(...q.map(([u, v]) => W.S(u, v, -0.035)), 1); const h = (q[2][1] - q[0][1]) / 4, w = (e - a) / 2; for (let k = 0; k < 4; k++) for (let g = -1; g < 2; g++) { const x0 = Math.max(a, a + (g + (k % 2) * 0.5) * w), x1 = Math.min(e, a + (g + 1 + (k % 2) * 0.5) * w); if (x1 - x0 < 0.05) continue; b.paint(brick, r.range(0.75, 1.2), 0, L.trim).shift(r() * 7, r() * 7); const y1 = q[0][1] + k * h, o = r.range(-0.02, 0.005); b.face([W.S(x0 + 0.012, y1 + 0.012, o), W.S(x1 - 0.012, y1 + 0.012, o), W.S(x1 - 0.012, y1 + h - 0.012, o), W.S(x0 + 0.012, y1 + h - 0.012, o)], 1); } }
    else { b.paint(col, 1, 0, L.pitted, 0.05).shift(seed * 0.7, seed * 0.3).moss(Math.max(0, 0.55 - (ym - y0) * 0.5) * 0.6); b.quad(...q.map(([u, v]) => W.S(u, v, D(u, v))), ...q.map(([u, v]) => K(u, v))); } }
}

/** The four kinds of house. w,d: footprint, H: storeys, rise: roof, win: [wall, along, height, lit] , dormers and chimney along the ridge. */
export const HOUSES = [
  { w: 7.8, d: 5.0, H: [2.55], rise: 2.75, door: 0.15, win: [['f', -2.35, 1.95, 1], ['f', 2.45, 1.95, 1], ['l', 0.6, 1.95, 1], ['r', -0.6, 1.95, 1]], dormer: [-1.95, 1.85], chimney: [3.0, -0.7], roof: ['#54453a', '#6c5444'], wall: '#9c8f76' },
  { w: 5.8, d: 4.6, H: [2.45], rise: 2.7, door: -1.2, win: [['f', 1.35, 1.9, 1], ['l', 0, 1.95, 1], ['r', 0, 1.95, 1], ['l', 0, 4.05, 1], ['r', 0, 4.05, 0]], dormer: [0.9], chimney: [-1.5, -0.8], roof: ['#474a52', '#5c5c60'], wall: '#8f8468' },
  { w: 5.8, d: 4.8, H: [2.2, 2.1], rise: 2.5, door: -1.35, win: [['f', 1.25, 1.85, 0], ['f', -1.35, 4.05, 1], ['f', 1.35, 4.05, 1], ['r', 0.2, 1.85, 1], ['r', -1.15, 4.05, 1], ['r', 1.15, 4.05, 1], ['l', 0, 4.05, 1]], dormer: [], chimney: [1.7, 0.9], roof: ['#5c4c38', '#725d44'], wall: '#a09074' },
];
/** Where the windows of a house shed light: [x, y, z]. */
export function houseLights(d) { const h = HOUSES[d.v || 0], F = new Frame(d.x, d.z, d.a), out = []; for (const [s, u, y, lit] of h.win) if (lit) { const W = F.side(s, h.w / 2, h.d / 2); if (W.n[2] > -0.5 && y < 3) out.push(W.S(u, y, 1.1)); } { const W = F.side('f', h.w / 2, h.d / 2); out.push(W.S(h.door + 0.9, 1.9, 0.8)); } return out; }

export function house(b, d) {
  const h = HOUSES[d.v || 0], c = linear('town'), F = new Frame(d.x, d.z, d.a), r = makeRng(Math.round(d.x * 13 + d.z * 7)), seed = Math.round(d.x + d.z * 3), hw = h.w / 2, hd = h.d / 2, y0 = 0.62, col = C(h.wall), brick = C('#7a4a38'), look = { rows: [0.42, 0.55], moss: 0.5 }, over = 0.42, jet = h.H.length > 1 ? 0.26 : 0;
  const top = y0 + h.H.reduce((s, v) => s + v, 0), at = (i) => [hw + (i ? jet : 0), hd + (i ? jet : 0)], timber = (k = 1) => b.paint(c.wood, k * r.range(0.85, 1.1), 0, L.wood), put = (name, v, W, u, y, o = 0, s = 1) => { const p = W.S(u, y, o); b.add(getPiece('town', name, v), p[0], p[1], p[2], W.a, s); };
  for (const s of 'frlb') { let y = y0; const G = F.side(s, hw, hd); if (G.n[2] < -0.5) continue;
    { const p = G.S(-G.half - 0.05, 0, 0.0); blockFace(b, c, look, p[0], p[2], G.t[0], G.t[2], G.n[0], G.n[2], G.half * 2 + 0.1, 0, y0, r); const q = [G.S(-G.half, y0, 0.1), G.S(G.half, y0, 0.1), G.S(G.half, y0, -0.1), G.S(-G.half, y0, -0.1)]; b.paint(c.trim, 0.8, 0, L.trim).shift(0, 0); b.face(q, 1); }
    h.H.forEach((H, i) => { const W = F.side(s, ...at(i)), hf = W.half, y1 = y + H, wins = h.win.filter((e) => e[0] === s && e[2] > y && e[2] < y1), busy = [...wins.map((e) => e[1]), ...(s === 'f' && i === 0 ? [h.door] : [])], n = W.n, B = (u0, v0, u1, v1, w, o = 0.07, k = 1) => { timber(k); bar(b, W.S(u0, v0, -0.02), W.S(u1, v1, -0.02), w, o, n); };
      if (i && jet) { b.paint(c.wood, 0.3, 0, L.wood); b.quad(W.S(-hf, y, -jet), W.S(hf, y, -jet), W.S(hf, y, 0), W.S(-hf, y, 0), 1); for (let u = -hf + 0.3; u < hf; u += 0.62) { timber(0.9); bar(b, W.S(u, y - 0.09, -jet), W.S(u, y - 0.09, 0.12), 0.13, 0.13, [0, -1, 0]); timber(0.9); bar(b, W.S(u, y - 0.02, 0.1), W.S(u, y - 0.16, 0.1), 0.14, 0.05, n); } }
      plaster(b, W, -hf, hf, y, () => y1, col, brick, seed + i * 3 + s.charCodeAt(0));
      B(-hf - 0.06, y + 0.09, hf + 0.06, y + 0.09 + r.range(-0.03, 0.03), 0.2, 0.1); B(-hf - 0.06, y1 - 0.08, hf + 0.06, y1 - 0.08 + r.range(-0.03, 0.03), 0.2, 0.1); for (const e of [-1, 1]) B(e * (hf - 0.08), y, e * (hf - 0.08) + r.range(-0.03, 0.03), y1, 0.2, 0.09);
      const posts = Math.max(2, Math.round(hf * 2 / 1.25)); for (let k = 1; k < posts; k++) { const u = -hf + k * hf * 2 / posts; if (busy.some((q) => Math.abs(q - u) < 0.85)) continue; B(u, y + 0.15, u + r.range(-0.06, 0.06), y1 - 0.15, 0.15); } for (const q of busy) for (const e of [-1, 1]) if (Math.abs(q + e * 1.0) < hf - 0.25 && !busy.some((o) => o !== q && Math.abs(o - q - e * 1.0) < 0.9)) B(q + e * 1.0, y + 0.15, q + e * 1.0 + r.range(-0.03, 0.03), y1 - 0.15, 0.14);
      for (const e of [-1, 1]) if (!busy.some((q) => Math.abs(q - e * (hf - 0.6)) < 0.75)) B(e * (hf - 0.12), y + (i ? 0.2 : H * 0.42), e * (hf - 0.95), y1 - 0.12, 0.14, 0.06, 0.9);
      for (const e of wins) put('twin', e[3] ? 0 : 1, W, e[1], e[2], 0.05); y = y1; });
    const W = F.side(s, ...at(h.H.length - 1)), hf = W.half, B = (u0, v0, u1, v1, w, o = 0.07) => { timber(); bar(b, W.S(u0, v0, -0.02), W.S(u1, v1, -0.02), w, o, W.n); };
    if (s === 'r' || s === 'l') { const T = (u) => top + h.rise * (1 - Math.abs(u) / hf) - 0.05; plaster(b, W, -hf, 0, top, T, col, brick, seed + 9); plaster(b, W, 0, hf, top, T, col, brick, seed + 11); const win = h.win.find((e) => e[0] === s && e[2] > top); B(0, win ? win[2] + 0.75 : top, 0, top + h.rise - 0.15, 0.16); for (const e of [-1, 1]) { B(e * hf * 0.52, top + 0.05, e * hf * 0.52, T(hf * 0.52), 0.14); B(e * (hf * 0.9), top + 0.12, e * 0.12, top + h.rise * 0.86, 0.15); } if (win) put('twin', win[3] ? 0 : 1, W, win[1], win[2], 0.05, 0.86);
      for (const e of [-1, 1]) { timber(0.95); const o = 0.4, k = 1 + over / hf; bar(b, W.S(e * hf * k, top - h.rise * (k - 1) + 0.1, o), W.S(0, top + h.rise + 0.02, o), 0.22, 0.07, W.n); } }
    if (s === 'f') put('tdoor', 0, F.side('f', hw, hd), h.door, 0, 0.04); }
  const [W2, D2] = at(h.H.length - 1), slope = h.rise / D2; tileRoof(b, F, { w: W2 + 0.44, run: D2 + over, y: top + h.rise + 0.06, drop: slope * (D2 + over), cols: h.roof, seed, moss: 0.55 });
  for (const u of h.dormer) { const z = D2 * 0.62, p = F.P(u, top + h.rise - slope * z + 0.12, z); b.add(getPiece('town', 'dormer'), p[0], p[1], p[2], F.a, 0.95); }
  { const [u, z] = h.chimney, p = F.P(u, top + h.rise - slope * Math.abs(z) - 1.0, z); b.add(getPiece('town', 'chimney'), p[0], p[1], p[2], F.a + 0.04, 1); }
}
/** Brannoc's forge: a stone wall with a lean-to, the hearth in the open so its glow is seen, tools on the wall. */
export function forge(b, d, put) {
  const c = linear('town'), F = new Frame(d.x, d.z, d.a), r = makeRng(91), look = { rows: [0.42, 0.6], moss: 0.5 }, up = [0, 1, 0]; const wall = (which, hw, hd, len, y) => { const W = F.side(which, hw, hd), p = W.S(-len / 2, 0, 0); blockFace(b, c, look, p[0], p[2], W.t[0], W.t[2], W.n[0], W.n[2], len, 0, y, r); return W; };
  { const W = F.side('b', 2.9, 2.1), I = { ...W, n: W.n.map((v) => -v) }, p = F.P(-2.9, 0, -1.75); blockFace(b, c, look, p[0], p[2], ...[F.D(1, 0)].flatMap((q) => [q[0], q[2]]), I.n[0], I.n[2], 5.8, 0, 2.9, r); } wall('l', 2.9, 1.95, 1.6, 0.01);
  for (const s of ['l', 'r']) { const W = F.side(s, 2.95, 0), u = s === 'l' ? -1.45 : 1.45, p = W.S(u - 0.65, 0, 0); if (W.n[2] > -0.5) blockFace(b, c, look, p[0], p[2], W.t[0], W.t[2], W.n[0], W.n[2], 1.3, 0, 2.3, r); }
  for (const x of [-2.8, 0, 2.8]) { b.paint(c.wood, r.range(0.85, 1.05), 0, L.wood); for (const n of [F.D(0, 1), F.D(1, 0), F.D(-1, 0)]) { const A = F.P(x, 0, -0.35), B = F.P(x + 0.04, 2.55, -0.35); bar(b, A, B, 0.2, 0.1, n); } } b.paint(c.wood, 0.95, 0, L.wood); bar(b, F.P(-3.1, 2.5, -0.35), F.P(3.1, 2.55, -0.35), 0.2, 0.12, F.D(0, 1)); void up;
  tileRoof(b, F, { w: 3.2, run: 2.15, y: 3.5, drop: 0.95, sag: 0.08, cols: ['#4a463f', '#655a4c'], seed: 6, sides: [1], moss: 0.7, zoff: -2.1, ridge: true });
  const h = F.P(0.95, 0, 0.45); put('hearth', 0, h[0], h[2], 0.42);
  // hammers and tongs on a rail
  b.paint(c.wood, 0.9, 0, L.wood); bar(b, F.P(-2.4, 1.75, -1.62), F.P(-0.4, 1.78, -1.62), 0.1, 0.06, F.D(0, 1)); for (let i = 0; i < 5; i++) { const x = -2.2 + i * 0.42; b.paint(c.wood, 0.7, 0, L.wood); bar(b, F.P(x, 1.0, -1.58), F.P(x + 0.03, 1.74, -1.58), 0.045, 0.045, F.D(0, 1)); b.paint(c.metal, 1.5, 0, L.metal, 0.6); bar(b, F.P(x - 0.12, 0.98, -1.58), F.P(x + 0.12, 0.98, -1.58), 0.13 + (i % 2) * 0.05, 0.1, F.D(0, 1)); }
}
/** The chapel over the way down: a slate roof behind the sculpted front. */
export function crypt(b, d) {
  const c = linear('town'), F = new Frame(d.x, d.z - 3.7, PI / 2), look = { rows: [0.5, 0.7], moss: 0.6 }, r = makeRng(17); for (const s of ['f', 'b']) { const W = F.side(s, 3.1, 4.5), p = W.S(-3.1, 0, 0); if (Math.abs(W.n[2]) < 0.5) blockFace(b, c, look, p[0], p[2], W.t[0], W.t[2], W.n[0], W.n[2], 6.2, 0, 4.0, r); }
  tileRoof(b, F, { w: 3.15, run: 4.95, y: 5.95, drop: 1.85, sag: 0.1, cols: ['#40434a', '#54565c'], seed: 12, tw: 0.62, moss: 0.8 });
}
