// The shell of a dungeon: floor slabs, walls, pits. Everything is laid stone by stone from the plan's grid into chunk buckets.
// Heights: a wall with floor to the NORTH of it stays LOW (it would hide the heroes there), all others are TALL.
import * as THREE from '../../../lib/three.module.min.js';
import { makeRng, hashSeed } from '../../core/util.js';
import { Baker, WALL, LAYERS as L } from './bake.js';
import { FOG_F } from './stone.js';
import { linear, getPiece } from './pieces.js';
import { skinId, skinOf, baseOf } from './skins.js';

export const TALL = 2.8, LOW = 0.7, CHUNK = 12;
// floor: how slabs are cut (sizes in metres with weights), jit = how crooked, gap/bevel; wall: 'block' = cut stones, 'rock' = living rock; pit: depth of the liquid or null for no bottom.
export const LOOK = {
  crypt: { slabs: [[2, 2, 2], [2, 1, 4], [1, 2, 3], [1, 1, 4], [3, 2, 1]], jit: 0.05, tilt: 0.016, crack: 0.14, wall: 'block', rows: [0.5, 0.75], pit: 3.4, moss: 0.35 },
  hell: { slabs: [[2, 2, 3], [2, 1, 2], [1, 2, 2], [1, 1, 3]], jit: 0.11, tilt: 0.03, crack: 0.26, wall: 'rock', pit: 1.5, moss: 0 },
  abyss: { slabs: [[2, 2, 4], [2, 1, 2], [1, 2, 2], [1, 1, 2], [3, 3, 1]], jit: 0.07, tilt: 0.02, crack: 0.18, wall: 'block', rows: [0.6, 0.95], pit: 8, moss: 0.3 },
  blight: { slabs: [[2, 2, 1], [2, 1, 2], [1, 2, 2], [1, 1, 5]], jit: 0.11, tilt: 0.026, crack: 0.2, wall: 'rock', pit: 0.9, moss: 0.75 },
  dread: { slabs: [[2, 2, 5], [3, 2, 2], [2, 3, 2], [1, 1, 1]], jit: 0.02, tilt: 0.008, crack: 0.1, wall: 'block', rows: [0.7, 1.05], pit: 5, moss: 0.4 },
};
/** The recipe of a plan's theme with the changes of its look. */
export const lookOf = (plan) => ({ ...LOOK[plan.theme], ...skinOf(plan).look });
const HASH = (x, y, k) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(k | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Smooth noise 0..1 for dirt and moss patches and rock shapes. */
export function noise(x, y, k = 0) { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (HASH(i, j, k) * (1 - u) + HASH(i + 1, j, k) * u) * (1 - v) + (HASH(i, j + 1, k) * (1 - u) + HASH(i + 1, j + 1, k) * u) * v; }

/** Buckets by chunk: floors (no shadow), walls (shadow, see-through near the hero). The secret room has its own pair. */
export class Buckets {
  constructor() { this.m = new Map(); }
  get(kind, x, z, group = '') { const id = `${group}|${kind}|${Math.floor(x / (CHUNK * 2))}|${Math.floor(z / (CHUNK * 2))}`; let b = this.m.get(id); if (!b) { b = new Baker(kind === 'floor' ? 9000 : 15000); b.kind = kind; b.group = group; this.m.set(id, b); } return b; }
}
/** One flat stone from a corner list (counter-clockwise seen from above), with packed dirt round it up to the joint line. ys: height per corner, fill: colour of the dirt. */
export function slab(b, pts, ys, inset, low, fill, k = 1) {
  const n = pts.length; let cx = 0, cz = 0; for (let i = 0; i < n; i++) { cx += pts[i][0] / n; cz += pts[i][1] / n; }
  const q = pts.map(([x, z], i) => { const dx = cx - x, dz = cz - z, l = Math.hypot(dx, dz) || 1, e = Math.min(0.3, inset * 1.38 / l); return [x + dx * e, ys[i], z + dz * e]; });
  b.face(q, k); for (let i = 0; i < n; i++) { const j = (i + 1) % n; b.skirt([pts[i][0], low, pts[i][1]], [pts[j][0], low, pts[j][1]], q[j], q[i], fill); }
}
const tmp = new THREE.Color(), tint = new THREE.Color(), fill = new THREE.Color();
/** The colour of what is trodden into the joints: the slab's own brightness times 0.7 (as the eye sees it), pulled towards the dirt of the theme. */
const joint = (c, by) => { const f = by.r + by.g + by.b, d = c.dirt.r + c.dirt.g + c.dirt.b; return fill.setRGB(...['r', 'g', 'b'].map((k) => (by[k] * 0.45 + c.dirt[k] / d * f * 0.55) * 0.74)); };
/** How many cells away the next wall or pit is (0 = right beside one), up to 4. */
function calmness(plan) { const { w, h, grid } = plan, D = new Uint8Array(w * h).fill(5), q = []; for (let i = 0; i < w * h; i++) if (grid[i] === 0 || grid[i] === 2) { D[i] = 0; q.push(i); } for (let k = 0; k < q.length; k++) { const i = q[k], x = i % w, d = D[i] + 1; if (d > 4) continue; for (const o of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (o >= 0 && o < w * h && D[o] > d) { D[o] = d; q.push(o); } } return (x, y) => Math.min(1, Math.max(0, D[y * w + x] - 1) / 2); }
/** Lay the floor of all cells for which want(cx,cy) is true. zone(cx,cy): slabs never cross from one zone to another. The middle of a room stays calm, its edges are broken, dirty and overgrown. */
export function layFloor(plan, B, T, want, { group = () => '', zone = () => 0, lava = null, seed = 1, skip = null, sink: down = null } = {}) {
  const c = linear(skinId(plan)), look = T, W = plan.w * 2, H = plan.h * 2, used = new Uint8Array(W * H), r = makeRng(hashSeed('floor', seed)), sizes = look.slabs.map(([a, b, w]) => [[a, b], w]), calmAt = calmness(plan), inset = 0.02, low = -0.02;
  const wall = (i, j) => { const v = plan.grid[(j >> 1) * plan.w + (i >> 1)]; return v === 0 || v === 2; };
  const pt = (i, j) => { const edge = wall(i, j) || wall(i - 1, j) || wall(i, j - 1) || wall(i - 1, j - 1), k = edge ? 0 : look.jit; return [i + (HASH(i, j, 1) - 0.5) * 2 * k, j + (HASH(i, j, 2) - 0.5) * 2 * k]; };
  const e = (A, Z, q) => [A[0] + (Z[0] - A[0]) * q, A[1] + (Z[1] - A[1]) * q];
  /** Cut a four-cornered stone in two across its longer side. */
  const cut = (P) => { const wide = Math.hypot(P[3][0] - P[0][0], P[3][1] - P[0][1]) >= Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]), t = r.range(0.36, 0.64), s = t + r.range(-0.07, 0.07); if (wide) { const a = e(P[1], P[2], t), b = e(P[0], P[3], s); return [[P[0], P[1], a, b], [b, a, P[2], P[3]]]; } const a = e(P[0], P[1], t), b = e(P[3], P[2], s); return [[P[0], a, b, P[3]], [a, P[1], P[2], b]]; };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const cx = i >> 1, cy = j >> 1; if (used[j * W + i] || !want(cx, cy) || (skip && skip(i, j))) continue;
    let [w, h] = r.weighted(sizes); const z0 = zone(cx, cy), fits = (w, h) => { for (let q = 0; q < h; q++) for (let p = 0; p < w; p++) { const a = i + p, b = j + q; if (a >= W || b >= H || used[b * W + a] || !want(a >> 1, b >> 1) || zone(a >> 1, b >> 1) !== z0 || (skip && skip(a, b))) return false; } return true; };
    while (!fits(w, h)) { if (w >= h && w > 1) w--; else if (h > 1) h--; else break; }
    for (let q = 0; q < h; q++) for (let p = 0; p < w; p++) used[(j + q) * W + i + p] = 1;
    const mx = i + w / 2, mz = j + h / 2, b = B.get('floor', mx, mz, group(cx, cy)), d = noise(mx / 5.5, mz / 5.5, 7), m = noise(mx / 3.3, mz / 3.3, 9), hot = lava ? lava(mx, mz) : 0, calm = calmAt(cx, cy), wild = 1 - calm, sunk = down ? down(mx, mz) : 0;
    const grow = Math.min(1, look.moss * Math.max(0, m * 1.7 - 0.45 - calm * 0.3) + (lava ? hot * 0.62 : 0)), sink = -sunk - (r.chance(0.06 * wild) ? 0.02 : 0), tilt = look.tilt * (0.3 + 0.3 * wild), yy = () => sink + r.range(-tilt, tilt);
    b.paint(joint(c, c.floor), 0.95, 0, L.pitted, 0.4).shift(0, 0).moss(grow); { const y = low - sunk - 0.012; b.quad([i, y, j], [i, y, j + h], [i + w, y, j + h], [i + w, y, j], 1); }
    b.shift(r() * 7, r() * 7, r.chance(0.5) ? 1 : 0); const P = [pt(i, j), pt(i, j + h), pt(i + w, j + h), pt(i + w, j)];
    const put = (pts) => { tint.copy(c.floor).lerp(c.floor2, calm * 0.25 + r() * (1 - calm * 0.5)).lerp(c.dirt, d > 0.58 ? (d - 0.58) * 1.6 * (0.4 + 0.6 * wild) : 0); const f = joint(c, tint).multiplyScalar(r.range(0.9, 1.1)); b.paint(tint, 1 + (r() - 0.53) * (0.09 + 0.17 * wild), 0, L.floor, 0.62).moss(grow);
      if (r.chance(0.05 + 0.2 * wild)) { const q = r.int(0, pts.length - 1), A = pts[q], o = pts[(q + pts.length - 1) % pts.length], n = pts[(q + 1) % pts.length], t = (B) => { const l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; return e(A, B, Math.min(0.4, r.range(0.08, 0.28) / l)); }, a1 = t(o), a2 = t(n); b.skirt([A[0], low - sunk, A[1]], [a2[0], low - sunk, a2[1]], [a1[0], low - sunk, a1[1]], [A[0], low - sunk, A[1]], f, 1); pts = [...pts.slice(0, q), a1, a2, ...pts.slice(q + 1)]; }
      slab(b, pts, pts.map(yy), inset, low - sunk, f); };
    // now and then a stone is missing: earth and crumbs, only near the edges of a room
    if (!hot && w * h <= 2 && !down && r.chance(0.05 * wild)) { b.paint(joint(c, c.floor), 1.05, 0, L.pitted, 0.6).moss(Math.min(1, look.moss * 1.2)); const Y = -0.03; b.quad([i, Y, j], [i, Y, j + h], [i + w, Y, j + h], [i + w, Y, j], 1); for (let q = r.int(5, 10); q > 0; q--) { const s = r.range(0.05, 0.19); b.paint(r.chance(0.6) ? c.floor : c.wall2, r.range(0.7, 1), 0, L.rock).shift(r() * 7, r() * 7); b.brick(i + r.range(0.15, w - 0.15), Y - 0.02, j + r.range(0.15, h - 0.15), s, s * r.range(0.3, 0.6), s * r.range(0.6, 1), r() * 6, 1, s * r.range(-0.2, 0.2)); } continue; }
    // smaller stones: a slab laid in two, four or more bits
    let parts = [P]; const small = w * h <= 2 ? 0.24 + 0.3 * wild : 0.12 + 0.3 * wild; if (r.chance(small)) { parts = cut(P); if (r.chance(0.4 + 0.35 * wild)) parts = parts.flatMap((q) => (r.chance(0.8) ? cut(q) : [q])); }
    if (parts.length === 1 && w * h <= 4 && r.chance(look.crack * (0.35 + 0.8 * wild))) { const t = r.range(0.3, 0.7), s = r.range(0.3, 0.7), wide = w >= h, m1 = wide ? e(P[1], P[2], t) : e(P[0], P[1], t), m2 = wide ? e(P[0], P[3], s) : e(P[3], P[2], s); parts = wide ? [[P[0], P[1], m1, m2], [m2, m1, P[2], P[3]]] : [[P[0], m1, m2, P[3]], [m1, P[1], P[2], m2]]; }
    for (const q of parts) put(q);
    if (hot > 0.42) { b.paint(c.light, 1, (hot - 0.42) * 1.5, L.rock); const y = -0.012; for (const [A, Z] of [[P[0], P[1]], [P[1], P[2]], [P[2], P[3]], [P[3], P[0]]]) { const dx = Z[1] - A[1], dz = -(Z[0] - A[0]), l = Math.hypot(dx, dz) || 1, u = dx / l * 0.012, v = dz / l * 0.012; b.quad([A[0] - u, y, A[1] - v], [A[0] + u, y, A[1] + v], [Z[0] + u, y, Z[1] + v], [Z[0] - u, y, Z[1] - v]); } } }
}

/** A stretch of cut-stone wall. Frame: starts at (x,z), runs len metres along (ux,uz), outside is (nx,nz). */
export function blockFace(b, c, look, x, z, ux, uz, nx, nz, len, y0, y1, r, dark = 1) {
  const at = (u, y, n) => [x + ux * u + nx * n, y, z + uz * u + nz * n]; let y = y0, row = 0;
  while (y < y1 - 0.02) { const first = row === 0 && y0 < 0.05, last = y1 - y < 0.55; let h = first ? 0.42 : r.range(...look.rows) * 0.72; if (y1 - y - h < 0.28) h = y1 - y; const plinth = first ? 0.11 : last && y1 > 2 ? 0.07 : 0; let u = 0;
    while (u < len - 0.01) { let w = r.range(0.62, 1.35) * (look.rows[1] > 0.9 ? 1.3 : 1); if (len - u - w < 0.45) w = len - u; const col = first || (last && y1 > 1) ? c.trim : r.chance(0.3) ? c.wall2 : c.wall, out = plinth + r.range(0, 0.055) + (r.chance(0.05) && !first && !last ? -0.1 : 0), g = 0.035, bv = 0.05;
      const moss = look.moss ? look.moss * Math.max(0, noise((x + ux * u) / 2.5, (z + uz * u) / 2.5 + y, 5) * 1.7 - 0.3 - y * 0.22) : 0; tint.copy(col); b.paint(tint, r.range(0.82, 1.12) * dark, 0, first || last ? L.trim : L.wall, 0).moss(moss).shift(r() * 7, r() * 7);
      const a0 = u, a1 = u + w, q0 = y, q1 = y + h, O = [at(a0, q0, 0), at(a1, q0, 0), at(a1, q1, 0), at(a0, q1, 0)], j = () => r.range(-0.012, 0.012), I = [at(a0 + bv, q0 + bv * 0.8, out + 0.05 + j()), at(a1 - bv, q0 + bv * 0.8, out + 0.05 + j()), at(a1 - bv, q1 - bv * 0.8, out + 0.05 + j()), at(a0 + bv, q1 - bv * 0.8, out + 0.05 + j())];
      b.face(I, [0.9, 0.9, 1.05, 1.05]); for (let s = 0; s < 4; s++) { const t = (s + 1) % 4; b.quad(O[s], O[t], I[t], I[s], 0.3, 0.3, 0.85, 0.85); } if (last && out > 0) b.quad(I[3], I[2], at(a1, q1, -0.05), at(a0, q1, -0.05), 0.9); u += w; void g; }
    y += h; row++; }
}
/** How far living rock sticks out at a spot. The same spot always gives the same answer, so pieces fit together. */
const bulge = (x, y, z) => 0.02 + 0.34 * noise((x + z * 0.6) * 0.9 + y * 0.3, y * 1.1 + z * 0.8, 3) + 0.1 * noise((x - z) * 2.3, y * 2.4 + x, 4);
export function rockFace(b, c, x, z, ux, uz, nx, nz, len, y0, y1, r, { dark = 1, fade = 0, glow = null, col = 'wall', amp = 1, moss = 0, ends = [1, 1], ragged = 0 } = {}) {
  const nu = Math.max(2, Math.round(len / 0.62)), nv = Math.max(2, Math.round((y1 - y0) / 0.6)), P = [];
  for (let j = 0; j <= nv; j++) { const row = []; for (let i = 0; i <= nu; i++) { const u = i / nu * len, wx = x + ux * u, wz = z + uz * u, b0 = y0 + (ragged ? noise((wx + wz) * 0.9, (wx - wz) * 0.9, 51) * ragged : 0), y = b0 + (y1 - b0) * j / nv + (j && j < nv ? (HASH(Math.round(wx * 10), Math.round(wz * 10), j) - 0.5) * 0.3 : 0), n = bulge(wx, y, wz) * amp * ((i === 0 && ends[0]) || (i === nu && ends[1]) ? 0 : 1) * (j === nv ? 0.35 : j === 0 && y0 > -0.5 ? 1.35 : 1); row.push([wx + nx * n, y, wz + nz * n]); } P.push(row); }
  const N = P.map((row, j) => row.map((p, i) => { const a = P[j][Math.max(0, i - 1)], e = P[j][Math.min(nu, i + 1)], d = P[Math.max(0, j - 1)][i], t = P[Math.min(nv, j + 1)][i], ax = e[0] - a[0], ay = e[1] - a[1], az = e[2] - a[2], bx = t[0] - d[0], by = t[1] - d[1], bz = t[2] - d[2]; let X = ay * bz - az * by, Y = az * bx - ax * bz, Z = ax * by - ay * bx; const l = Math.hypot(X, Y, Z) || 1; return [X / l, Y / l, Z / l]; }));
  const f = (q) => (fade ? Math.max(0, 1 - q * fade / nv) : 1), s0 = x * ux + z * uz, K = (p, j) => f(nv - j) * dark * (0.8 + 0.4 * noise(p[0] * 0.8 + p[2] * 0.6, p[1] * 0.9 + p[2] * 0.3, 21)), base = tint.copy(c.wall2).lerp(c[col], 0.65).clone(); b.shift(0, 0);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const g0 = glow ? glow((j + 0.5) / nv) : 0; b.paint(tmp.copy(base).lerp(c.light, Math.min(1, g0 * 1.2)), 1, g0, L.rock).moss(moss * Math.max(0, 1 - j / nv * 0.7));
    const V = (J, I, m) => { const p = P[J][I], n = N[J][I], q = [n[0] * 0.6 + m[0] * 0.4, n[1] * 0.6 + m[1] * 0.4, n[2] * 0.6 + m[2] * 0.4], l = Math.hypot(...q) || 1; b.free(p, [q[0] / l, q[1] / l, q[2] / l], K(p, J), g0, s0 + I / nu * len, p[1]); }, T = (A, B2, C2) => { const p = P[A[0]][A[1]], q = P[B2[0]][B2[1]], t = P[C2[0]][C2[1]], ax = q[0] - p[0], ay = q[1] - p[1], az = q[2] - p[2], bx = t[0] - p[0], by = t[1] - p[1], bz = t[2] - p[2], m = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx], l = Math.hypot(...m) || 1; m[0] /= l; m[1] /= l; m[2] /= l; V(A[0], A[1], m); V(B2[0], B2[1], m); V(C2[0], C2[1], m); };
    if (HASH(i, j, 31) < 0.5) { T([j, i], [j, i + 1], [j + 1, i + 1]); T([j, i], [j + 1, i + 1], [j + 1, i]); } else { T([j, i], [j, i + 1], [j + 1, i]); T([j, i + 1], [j + 1, i + 1], [j + 1, i]); } }
}

/** The top of one wall cell: broken coping stones and rubble along the edges you can see, fading to black where the rock goes on. */
function capTop(b, c, look, x, y, H, q, r) {
  const at = (u, v) => { const w = [(1 - u) * (1 - v), (1 - u) * v, u * v, u * (1 - v)]; let Y = 0, K = 0; for (let s = 0; s < 4; s++) { Y += q[s][1] * w[s]; K += q[s][3] * w[s]; } return [x * 2 + u * 2, Y, y * 2 + v * 2, K]; }, lay = look.wall === 'rock' ? L.rock : L.wall, top = Math.max(q[0][3], q[1][3], q[2][3], q[3][3]);
  { const A = at(0, 0), B = at(0, 1), C = at(1, 1), D = at(1, 0); b.paint(tmp.copy(c.cap).lerp(c.wall2, 0.3), 1, 0, L.pitted).shift(r() * 7, r() * 7).moss(look.moss * 0.5); b.quad([A[0], A[1] - 0.05, A[2]], [B[0], B[1] - 0.05, B[2]], [C[0], C[1] - 0.05, C[2]], [D[0], D[1] - 0.05, D[2]], A[3] * 0.72, B[3] * 0.72, C[3] * 0.72, D[3] * 0.72); }
  if (top < 0.2) return; const cut = r.chance(0.5), m = r.range(0.38, 0.62), n1 = r.range(0.4, 0.6), n2 = r.range(0.4, 0.6), R = cut ? [[0, 0, m, n1], [0, n1, m, 1], [m, 0, 1, n2], [m, n2, 1, 1]] : [[0, 0, n1, m], [n1, 0, 1, m], [0, m, n2, 1], [n2, m, 1, 1]];
  for (const [u0, v0, u1, v1] of R) { const mid = at((u0 + u1) / 2, (v0 + v1) / 2); if (mid[3] < 0.16) continue; if (r.chance(0.13)) { for (let i = 0; i < 3; i++) { const p = at(r.range(u0 + 0.1, u1 - 0.1), r.range(v0 + 0.1, v1 - 0.1)); b.paint(c.cap, r.range(1, 1.5), 0, L.rock).shift(r() * 7, r() * 7); b.brick(p[0], p[1] - 0.2, p[2], r.range(0.18, 0.4), r.range(0.1, 0.24), r.range(0.16, 0.34), r() * 3, p[3], r.range(-0.05, 0.05)); } continue; }
    const g = 0.022, drop = r.chance(0.25) ? -r.range(0.03, 0.09) : r.range(-0.015, 0.03), P = [at(u0 + g, v0 + g), at(u0 + g, v1 - g), at(u1 - g, v1 - g), at(u1 - g, v0 + g)], y3 = P.map((p) => p[1] + drop + r.range(-0.025, 0.025)); b.paint(tmp.copy(c.cap).lerp(c.wall2, 0.45), r.range(0.8, 1.15), 0, lay).shift(r() * 7, r() * 7, r.chance(0.5) ? 1 : 0).moss(look.moss * Math.max(0, noise(mid[0] / 2.5, mid[2] / 2.5, 5) * 1.6 - 0.3));
    const I = P.map((p, i) => { const dx = mid[0] - p[0], dz = mid[2] - p[2], l = Math.hypot(dx, dz) || 1; return [p[0] + dx / l * 0.035, y3[i], p[2] + dz / l * 0.035]; }), k = P.map((p) => p[3] * p[3] * 0.4 + p[3] * 0.6); b.face(I, k); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; b.quad([P[i][0], P[i][1] - 0.16, P[i][2]], [P[j][0], P[j][1] - 0.16, P[j][2]], I[j], I[i], k[i] * 0.5, k[j] * 0.5, k[j] * 0.85, k[i] * 0.85); } }
  if (top > 0.9 && H > 0.5 && r.chance(0.16)) { const s = r.pick([0, 1, 2, 3]), u = [0.16, 0.5, 0.84, 0.5][s] + r.range(-0.05, 0.05), v = [0.5, 0.84, 0.5, 0.16][s] + r.range(-0.05, 0.05), p = at(u, v); if (p[3] > 0.6) { b.paint(c.wall2, r.range(0.85, 1.1), 0, lay).shift(r() * 7, r() * 7); b.brick(p[0], p[1], p[2], r.range(0.3, 0.62), r.range(0.16, 0.38), r.range(0.24, 0.42), s % 2 ? r.range(-0.2, 0.2) : 1.57 + r.range(-0.2, 0.2), p[3], r.range(-0.05, 0.05)); } }
}

/** All walls and pits. info: what stands where (torches, banners...) so buttresses keep away. */
export function buildWalls(plan, B, { faces, gateCells, group }) {
  const { w, h, grid } = plan, look = lookOf(plan), c = linear(skinId(plan)), r = makeRng(hashSeed('walls', plan.seed, plan.id)), G = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : grid[y * w + x]);
  const B0 = B; B = { get(k, ...a) { const b = B0.get(k, ...a); return k === 'wall' && plan.theme !== 'abyss' ? b.sinks(WALL) : b; } };   // everything built here sinks when it stands in the way
  const isFloor = (x, y) => { const v = G(x, y); return v === 1 || v === 3 || v === 4; }, isPit = (x, y) => G(x, y) === 2, open = (x, y) => G(x, y) !== 0, noWalls = plan.theme === 'abyss';
  const Hgt = new Float32Array(w * h).fill(-1); // -1 = nothing is built here
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (G(x, y) !== 0) continue; let nearFloor = false, nearOpen = false; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (isFloor(x + a, y + b)) nearFloor = true; if (open(x + a, y + b)) nearOpen = true; } if (!nearOpen || (noWalls && !nearFloor)) continue;
    const south = open(x, y + 1) || open(x - 1, y + 1) || open(x + 1, y + 1), side = (open(x - 1, y) || open(x + 1, y)) && !open(x, y - 1); Hgt[y * w + x] = noWalls ? (open(x, y - 1) ? LOW : south || side ? TALL : LOW) : open(x, y - 1) || south || side ? TALL : LOW; if (noWalls && !isFloor(x, y + 1) && !isFloor(x - 1, y) && !isFloor(x + 1, y) && !isFloor(x, y - 1)) Hgt[y * w + x] = LOW; }
  // a small pocket of nothing between walls gets a roof too, or it looks like a window in the masonry
  const seen = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) { if (seen[i] || grid[i] !== 0 || Hgt[i] >= 0) continue; const part = [i]; let edge = false; seen[i] = 1; for (let q = 0; q < part.length; q++) { const x = part[q] % w, y = (part[q] - x) / w; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy, k = Y * w + X; if (X < 0 || Y < 0 || X >= w || Y >= h) { edge = true; continue; } if (grid[k] === 2) edge = true; if (!seen[k] && grid[k] === 0 && Hgt[k] < 0) { seen[k] = 1; part.push(k); } } } if (!edge && part.length <= 30) for (const k of part) Hgt[k] = LOW; }
  const hAt = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : Hgt[y * w + x]), depth = look.pit;
  // faces along straight runs. d: 0 the face looks south, 1 west, 2 north, 3 east
  const runs = [[0, 1, 1, 0], [-1, 0, 0, 1], [0, -1, -1, 0], [1, 0, 0, -1]]; // normal (nx,nz) and the running direction seen from outside, left to right
  for (let d = 0; d < 4; d++) { const [nx, nz, ux, uz] = runs[d], done = new Uint8Array(w * h);
    for (let y0 = 0; y0 < h; y0++) for (let x0 = 0; x0 < w; x0++) { const need = (x, y) => { const H = hAt(x, y); if (H < 0 || (gateCells && gateCells.has(`${x},${y}`) && d === 0)) return null; const nb = hAt(x + nx, y + nz), v = G(x + nx, y + nz); if (v !== 0) return [H, v === 2 ? 0 : 0, v === 2]; if (nb >= 0) return nb < H - 0.01 ? [H, nb, false] : null; return [H, -9, false]; };
      if (done[y0 * w + x0]) continue; const f = need(x0, y0); if (!f) continue; const chunk = (x, y) => (ux ? Math.floor(x / CHUNK) : Math.floor(y / CHUNK)); let x = x0, y = y0, n = 0; const back = (ux || uz) < 0 ? -1 : 1, sx = ux ? 1 : 0, sy = ux ? 0 : 1, grp = group(x0 + nx, y0 + nz);
      for (;;) { const g = need(x, y); if (!g || g[0] !== f[0] || g[1] !== f[1] || g[2] !== f[2] || chunk(x, y) !== chunk(x0, y0) || group(x + nx, y + nz) !== grp) break; done[y * w + x] = 1; n++; x += sx; y += sy; }
      const len = n * 2, ex = x0 * 2 + (nx > 0 ? 2 : nx < 0 ? 0 : back < 0 ? len : 0), ez = y0 * 2 + (nz > 0 ? 2 : nz < 0 ? 0 : back < 0 ? len : 0), b = B.get('wall', x0 * 2 + 1, y0 * 2 + 1, grp);
      if (f[1] === -9) { // the side nobody walks on: rock falling away into the dark
        if (noWalls) { if (d === 2) continue; if (f[0] > 0.02) blockFace(b, c, look, ex, ez, ux, uz, nx, nz, len, 0, f[0], r, 0.9);
          rockFace(b, c, ex, ez, ux, uz, nx, nz, len, -5.5, 0.03, r, { ragged: 2.8, fade: 0.8, col: 'rock', amp: 1.5, dark: 1.35, glow: (t) => (1 - t) * (1 - t) * 0.12 }); continue; }
        for (let i = 0; i < n; i++) { const a = i * 2, p = (u, q) => [ex + ux * u, q, ez + uz * u]; b.paint(c.wall2, 0.5, 0, L.rock); b.quad(p(a, 0), p(a + 2, 0), p(a + 2, f[0]), p(a, f[0]), 0.35, 0.35, 0.8, 0.8); b.quad(p(a, -2.5), p(a + 2, -2.5), p(a + 2, 0), p(a, 0), 0, 0, 0.35, 0.35); } continue; }
      if (look.wall === 'rock') rockFace(b, c, ex, ez, ux, uz, nx, nz, len, f[1] > 0 ? f[1] : -0.25, f[0], r, { moss: look.moss }); else blockFace(b, c, look, ex, ez, ux, uz, nx, nz, len, f[1], f[0], r); } }
  // tops of the walls, corners, pit sides
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const H = hAt(x, y), grp = group(x, y);
    if (H >= 0) { const b = B.get('wall', x * 2 + 1, y * 2 + 1, grp), k = (px, py) => { let s = 0; for (const [a, q] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) { const X = px + a, Y = py + q; if (open(X, Y)) s += 3; else if (hAt(X, Y) >= 0 || (noWalls && X >= 0 && Y >= 0 && X < w && Y < h)) s += noWalls ? 2 : 1; } return s >= 4 ? 1 : s >= 3 ? 0.55 : s > 1 ? 0.3 : 0.1; }, q = [[x, y], [x, y + 1], [x + 1, y + 1], [x + 1, y]].map(([a, e]) => [a * 2, H + (HASH(a, e, 11) - 0.5) * 0.12, e * 2, k(a, e)]);
      if (!(gateCells && gateCells.has(`${x},${y}`))) capTop(b, c, look, x, y, H, q, r); }
    if (G(x, y) === 0) { // corner stones where two faces meet on the outside
      if (H >= 0 && look.wall === 'block') for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (isFloor(x + sx, y) && isFloor(x, y + sy)) { if (gateCells && gateCells.has(`${x},${y}`)) continue; const b = B.get('wall', x * 2 + 1, y * 2 + 1, grp); b.add(getPiece(skinId(plan), 'quoin', (x + y) % 3), x * 2 + 1 + sx * 0.9, 0, y * 2 + 1 + sy * 0.9, 0, [1, H / TALL, 1]); }
      continue; }
    if (isPit(x, y)) for (let d = 0; d < 4; d++) { const [nx, nz, ux, uz] = runs[d], X = x - nx, Y = y - nz; if (isPit(X, Y)) continue; if (noWalls && G(X, Y) === 0 && hAt(X, Y) < 0) continue; // the face of the neighbour, looking into the pit
      const ex = x * 2 + (nx > 0 ? 0 : nx < 0 ? 2 : ux < 0 ? 2 : 0), ez = y * 2 + (nz > 0 ? 0 : nz < 0 ? 2 : uz < 0 ? 2 : 0), b = B.get('wall', x * 2 + 1, y * 2 + 1, grp), lavaGlow = plan.theme === 'hell' ? (t) => Math.max(0, 0.5 - t * 0.9) * 0.8 : noWalls ? (t) => (1 - t) * (1 - t) * 0.1 : null, bottom = noWalls ? -5.5 : -depth - 0.2;
      const on = (k) => !(isPit(x + ux * k, y + uz * k) && !isPit(X + ux * k, Y + uz * k)); rockFace(b, c, ex, ez, ux, uz, nx, nz, 2, bottom, -0.04, r, { ends: [on(-1), on(1)], ragged: noWalls ? 2.8 : 0, fade: noWalls ? 0.8 : depth > 3 ? 1.0 : 0.35, col: 'rock', amp: noWalls ? 1.5 : 0.8, glow: lavaGlow });
      if (isFloor(X, Y)) { const p = (u, n, q) => [ex + ux * u + nx * n, q, ez + uz * u + nz * n]; let u = 0; while (u < 1.99) { let s = r.range(0.5, 0.95); if (2 - u - s < 0.35) s = 2 - u; const o = r.range(0.1, 0.24), t = r.range(0.02, 0.05); b.paint(c.trim, r.range(0.75, 1.05), 0, L.trim).shift(r() * 7, r() * 7); const A = p(u + 0.02, -0.18, t), D = p(u + 0.02, o, t - 0.02), E = p(u + s - 0.02, o, t - 0.02), F = p(u + s - 0.02, -0.18, t), D2 = p(u + 0.03, o - 0.03, -0.24), E2 = p(u + s - 0.03, o - 0.03, -0.24); b.face([D, E, F, A], 1); b.quad(D2, E2, E, D, 0.4, 0.4, 0.9, 0.9); u += s; } } } }
  // crumbs, dust and splinters gather where the floor meets the wall
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (G(x, y) === 1) for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) { if (hAt(x + dx, y + dy) < 0 || G(x + dx, y + dy) !== 0 || !r.chance(0.3) || faces.has(`${x},${y}`)) continue; const b = B.get('floor', x * 2 + 1, y * 2 + 1, group(x, y)), t0 = r.range(0.2, 1.8); for (let q = r.int(3, 7); q > 0; q--) { const s = r.range(0.035, 0.15) * (q === 1 ? 1.6 : 1), t = t0 + r.range(-0.45, 0.45), o = 0.16 + r() * r() * 0.6, X = x * 2 + (dx ? (dx < 0 ? o : 2 - o) : t), Z = y * 2 + (dy ? (dy < 0 ? o : 2 - o) : t); b.paint(r.chance(0.6) ? c.wall2 : c.trim, r.range(0.7, 1.05), 0, L.rock).shift(r() * 7, r() * 7); b.brick(X, -0.01, Z, s, s * r.range(0.4, 0.8), s * r.range(0.6, 1), r() * 6, 1, s * r.range(-0.25, 0.25)); } }
  // buttresses give long north walls a beat
  for (let y = 1; y < h; y++) for (let x = 1; x < w; x++) if (hAt(x, y) === TALL && isFloor(x, y + 1) && G(x, y + 1) === 1 && look.wall === 'block' && x % 4 === 1 && isFloor(x + 1, y + 1) && hAt(x + 1, y) === TALL && !group(x, y + 1)) { if (faces.has(`${x},${y + 1}`) || faces.has(`${x + 1},${y + 1}`) || (gateCells && (gateCells.has(`${x},${y}`) || gateCells.has(`${x + 1},${y}`)))) continue; B.get('wall', x * 2 + 1, y * 2 + 1, '').add(getPiece(skinId(plan), 'buttress', 0), x * 2 + 2, 0, y * 2 + 2); }
  for (const b of B0.m.values()) b.sinks(0); return { hAt };
}

/** The way down behind the gate: worn steps between two walls, warm light coming up from below. x = middle, z = the plane of the arch. */
export function buildStairs(B, theme, x, z, seed = 3, front = -0.12) {
  const c = linear(theme), look = LOOK[baseOf(theme)] || LOOK.crypt, r = makeRng(seed), b = B.get('wall', x, z - 1), D = 0.72, H = 0.3, n = 8, W = 1.78, warm = (t) => t * t * 0.3;
  for (let i = 0; i < n; i++) { const z1 = z + 0.12 - i * D, z0 = z1 - D - 0.03, y = -0.02 - i * H, t = i / n, g = warm(t), m = r.range(-0.25, 0.25), dip = () => y + r.range(-0.012, 0.008); tmp.copy(i % 2 ? c.floor : c.floor2).lerp(c.light, t * 0.4); b.paint(tmp, 1.3 - t * 0.3, g, L.trim).shift(r() * 7, r() * 7);
    for (const [a, e] of [[-W, m - 0.01], [m + 0.01, W]]) { const P = [[a, dip(), z0], [a, dip(), z1], [e, dip(), z1], [e, dip(), z0]].map(([u, v, q]) => [x + u, v, q]); b.face(P, [1.25, 0.02, 0.02, 1.25], 0.55); }
    b.quad([x + W, y, z0], [x + W, y - H, z0], [x - W, y - H, z0], [x - W, y, z0], 0.3); }
  // earth between the steps and the gate's posts, so nobody sees past them
  b.paint(tmp.copy(c.dirt).multiplyScalar(0.62), 0.7, 0, L.pitted).shift(0, 0).moss(0); for (const s of [-1, 1]) { const a = x + (s < 0 ? -2.4 : 1.74), q = a + 0.66; b.quad([a, -0.04, z - 5.4], [a, -0.04, z + 0.15], [q, -0.04, z + 0.15], [q, -0.04, z - 5.4], 1); }
  // side walls follow the steps down; their tops close the hole in the rock
  for (const s of [-1, 1]) { const X = x + s * W; for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) { const zz = z + 0.1 - i * 0.92 + (j % 2 ? 0.3 : 0), z1 = Math.min(zz, z + front), z0 = zz - 0.9, y0 = -2.9 + j * 0.82, y1 = y0 + 0.8, t = Math.min(1, Math.max(0, (z - z0) / 6)), k = Math.max(0.12, (y0 > 0.4 ? 0.75 : 1) * (1 - Math.abs(y0 + t * 2.6) * 0.18)), g = Math.max(0, 0.34 * t - Math.abs(y0 + 0.8 + t * 2.6) * 0.14); tmp.copy(r.chance(0.4) ? c.wall2 : c.wall).lerp(c.light, g * 0.8); b.paint(tmp, k * r.range(0.85, 1.1), g, L.wall).shift(r() * 7, r() * 7); const o = X - s * r.range(0, 0.05), P = s < 0 ? [[o, y0, z1], [o, y0, z0], [o, y1, z0], [o, y1, z1]] : [[o, y0, z0], [o, y0, z1], [o, y1, z1], [o, y1, z0]]; b.face(P, 1); }
    for (let i = 0; i < 6; i++) { const w = 1.32, k = [0.85, 0.5, 0.2, 0.05, 0, 0][i], z1 = z - 0.2 - i * 1.05, z0 = z1 - 1.02, y = TALL + r.range(-0.12, 0.04), a = s < 0 ? X - w : X - 0.03, e = s < 0 ? X + 0.03 : X + w; b.paint(tmp.copy(c.cap).lerp(c.wall2, 0.45), r.range(0.85, 1.1), 0, L.wall).shift(r() * 7, r() * 7).moss(look.moss * 0.4); b.face([[a, y, z0], [a, y, z1], [e, y, z1], [e, y, z0]], [k * 0.6, k, k, k * 0.6]); } }
  const zb = z - n * D + 0.1; b.paint(c.light, 0.5, 0.4, L.rock); b.quad([x - W, -3, zb], [x + W, -3, zb], [x + W, -1.2, zb], [x - W, -1.2, zb], 1, 1, 0.1, 0.1); b.paint(c.cap, 0, 0, L.rock); b.quad([x - W, -1.2, zb], [x + W, -1.2, zb], [x + W, TALL, zb], [x - W, TALL, zb], 0);
}

/** Lava, slime, black water, blood or the void at the bottom of the pits: one mesh for the whole floor. mode 0 lava, 1 slime, 2 still water, 3 void */
const LIQ = { hell: ['#2a1612', '#ff5a0c', 0], blight: ['#2c3412', '#8fb82a', 1], crypt: ['#06090c', '#22303a', 2], abyss: ['#07050f', '#6a4cc8', 3], dread: ['#140205', '#5a0c14', 2] };
export function buildLiquid(plan, U) {
  const { w, h, grid } = plan, look = LOOK[plan.theme], q = LIQ[plan.theme]; if (!look || !q) return null; const p = [], y = -look.pit, G = (x, z) => grid[z * w + x];
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) { if (G(x, z) !== 2) { continue; } const X = x * 2, Z = z * 2; p.push(X, y, Z, X, y, Z + 2, X + 2, y, Z + 2, X, y, Z, X + 2, y, Z + 2, X + 2, y, Z); }
  if (!p.length) return null; if (plan.theme === 'abyss') { const a = -30, X = w * 2 + 30, Z = h * 2 + 30; p.length = 0; p.push(a, y, a, a, y, Z, X, y, Z, a, y, a, X, y, Z, X, y, a); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeBoundingSphere();
  const m = new THREE.ShaderMaterial({ defines: { MODE: q[2] }, uniforms: { uSee: U.uSee, uSeeK: U.uSeeK, uMist: U.uMist, uTime: U.uTime, uHero: U.uHero, uTex: U.uTex, uL0: U.uL0, uL1: U.uL1, uGrid: U.uGrid, uA: { value: new THREE.Color(q[0]) }, uB: { value: new THREE.Color(q[1]) } },
    vertexShader: 'varying vec3 vW; void main(){vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}',
    fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray uTex; uniform sampler2D uL0,uL1,uSee; uniform float uTime; uniform vec3 uHero,uA,uB,uMist; uniform vec2 uGrid,uSeeK; varying vec3 vW;
${FOG_F}
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return n2(p)*.55+n2(p*2.1+7.3)*.28+n2(p*4.3-3.1)*.17;}
vec3 hs(vec2 p,float l){float a=texture(uTex,vec3(p,l)).g;return vec3(.5,.5,clamp((a-.3)*2.6,0.,1.));}
void main(){ vec3 V=normalize(cameraPosition-vW); vec2 p=vW.xz; vec3 c; float far=mix(1.,.4,smoothstep(9.,26.,distance(p,uHero.xz))); vec3 bl=texture2D(uL0,p*uGrid).rgb;
#if MODE==0
vec2 w=vec2(n2(p*.35+uTime*.05),n2(p*.35+9.-uTime*.04))*.35; vec3 a=hs(p*.17+w+uTime*.012,9.), b=hs(p.yx*.1-w*.7-uTime*.008,5.); float heat=fb(p*.28+uTime*.045); float k=a.z*.65+b.z*.35; float hot=smoothstep(.52,.16,k-(heat-.5)*.75); float seam=smoothstep(.34,.12,a.z)*.75;
c=uA*(.35+1.2*k)*texture(uTex,vec3(p*.17+w,9.)).g*2.; c+=uB*(hot*hot*.95+seam*(.12+.5*heat))+vec3(1.,.5,.1)*pow(hot,5.)*.45; c*=mix(1.,.62,1.-far);
#elif MODE==1
float t=uTime*.05; vec2 w=vec2(n2(p*.5+t),n2(p*.5+5.-t)); float s=fb(p*.55+w*.9+t), f=fb(p*1.7-w*1.4); float skin=smoothstep(.5,.62,s); c=mix(uA*.4,uB*.2,skin*(.4+.6*f)); vec2 cp=p*1.25, ci=floor(cp); float r=h1(ci), life=fract(uTime*.16+r*7.); vec2 o=fract(cp)-.5-(vec2(h1(ci+3.),h1(ci+9.))-.5)*.5; float R=.26*r*smoothstep(0.,.75,life)*step(life,.93), d=length(o); float bub=step(.35,r)*smoothstep(R,R-.05,d)*step(.02,R); c=mix(c,uB*(.35+.9*smoothstep(R*.2,R,d)),bub*.8); c+=uB*bub*smoothstep(.09,.0,length(o-vec2(-.35,-.4)*R))*.7;
vec3 n=normalize(vec3((fb(p*1.7-w*1.4+vec2(.05,0.))-f)*7.,1.,(fb(p*1.7-w*1.4+vec2(0.,.05))-f)*7.)); vec3 bd=texture2D(uL1,p*uGrid).xyz; bd.y+=1.; c+=bl*(.1*c*8.+pow(max(dot(n,normalize(normalize(bd)+V)),0.),40.)*.9); c+=uB*.05*pow(1.-V.y,2.); c*=mix(1.,far,.8);
#elif MODE==2
float t=uTime; vec2 e=vec2(.06,0.); vec2 q=p*1.3; float f=fb(q+t*.05); vec3 n=normalize(vec3((fb(q+e+t*.05)-f)*1.6,1.,(fb(q+e.yx+t*.05)-f)*1.6)); vec3 bd=texture2D(uL1,p*uGrid).xyz; bd.y+=1.5; float sp=max(dot(n,normalize(normalize(bd)+V)),0.); c=uA*(.6+.7*f)+uB*smoothstep(.55,.75,fb(p*.45+t*.02))*.4; c+=bl*(uB*.6+pow(sp,60.)*1.1+pow(sp,8.)*.05); c+=uB*.35*pow(1.-max(dot(n,V),0.),2.)*far; c*=mix(1.,far,.7);
#else
vec2 dr=-V.xz/V.y; c=uA; float t=uTime*.03; float a=0.; for(int i=0;i<4;i++){ float z=float(i)*3.2; vec2 q=(p+dr*z)*(.11+.02*float(i))+vec2(t*(1.+.5*float(i)),t*.6)+float(i)*13.7; float m=fb(q+vec2(n2(q*1.7+t),n2(q*1.7+4.-t))*.7); m=smoothstep(.46,.86,m); c+=mix(uB,vec3(.3,.16,.36),float(i)*.28)*m*m*(.2-.035*float(i))*(1.-a); a=min(1.,a+m*.35); }
for(int i=0;i<2;i++){ vec2 q=(p+dr*(6.+9.*float(i)))*(1.1-.35*float(i)), g=floor(q), o=fract(q)-vec2(.2+.6*h1(g),.2+.6*h1(g+17.)); float s=h1(g+5.); c+=mix(uB,vec3(1.),.6)*step(.86,s)*smoothstep(.055*s,.0,length(o))*(.55+.45*sin(uTime*1.7+s*90.))*.8; }
c*=mix(1.,.5,1.-far);
#endif
gl_FragColor=vec4(fogWar(c,vW.xz,uTime),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'liquid'; return mesh;
}
export { tmp };
