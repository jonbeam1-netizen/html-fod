// Turns thousands of stones into a few big meshes, and works out once how torch light and lava light fall on every corner of them.
// Baker = a bucket you throw triangles and ready pieces into. LightField = torch light on a 1 m grid, with walls in the way.
import * as THREE from '../../../lib/three.module.min.js';

export const WALL = 80, ARCH = 50, HUNG = 35;
export const LAYERS = { wall: 0, floor: 1, trim: 2, wood: 3, metal: 4, rock: 5, bone: 6, cloth: 7, cobble: 8, pitted: 9 };   // which sheet of the texture stack a face uses
const enc = (v) => (Math.sqrt(v < 0 ? 0 : v > 1 ? 1 : v) * 255 + 0.5) | 0;                            // more steps for dark colours

export class Baker {
  constructor(cap = 6000) { this.n = 0; this.cap = 0; this.grow(cap); this.r = this.g = this.b = 0.2; this.glow = 0; this.layer = 0; this.wet = 0; this.uo = this.vo = 0; this.turn = 0; this.us = 0.3; this.grow_ = 0; this.ex = this.ey = this.ez = 0; this.sink = 0; }
  grow(cap) { const o = this, k = (T, s, old) => { const a = new T(cap * s); if (old) a.set(old); return a; }; o.pos = k(Float32Array, 3, o.pos); o.nrm = k(Int8Array, 4, o.nrm); o.col = k(Uint8Array, 4, o.col); o.uv = k(Float32Array, 2, o.uv); o.mat = k(Uint8Array, 4, o.mat); o.edge = k(Int8Array, 4, o.edge); o.cap = cap; }
  /** Colour (linear 0..1), brightness, glow 0..4, texture layer, wet 0..1 for everything that follows. */
  paint(c, k = 1, glow = 0, layer = 0, wet = 0) { this.r = c.r * k; this.g = c.g * k; this.b = c.b * k; this.glow = glow; this.layer = layer; this.wet = wet; this.grow_ = 0; return this; }
  /** What follows sinks with the walls (WALL), or fades out when they do: an ARCH over a doorway, something HUNG on a wall. 0: neither. */
  sinks(k) { this.sink = k; return this; }
  /** How much moss (or whatever grows in this theme) may sit on what follows, 0..1. */
  moss(k) { this.grow_ = k < 0 ? 0 : k > 1 ? 1 : k; return this; }
  /** Every stone looks at another spot of the texture, so nothing repeats. */
  shift(u, v, turn = 0) { this.uo = u; this.vo = v; this.turn = turn; return this; }
  vert(x, y, z, nx, ny, nz, k, g, ed = -1) {
    const i = this.n++, p = i * 3, q = i * 4; this.pos[p] = x; this.pos[p + 1] = y; this.pos[p + 2] = z; this.nrm[q] = nx * 127; this.nrm[q + 1] = ny * 127; this.nrm[q + 2] = nz * 127;
    this.col[q] = enc(this.r * k); this.col[q + 1] = enc(this.g * k); this.col[q + 2] = enc(this.b * k); this.col[q + 3] = Math.min(255, g * 63.75); this.mat[q] = this.layer; this.mat[q + 1] = this.wet * 255; this.mat[q + 2] = ed < 0 ? 255 : Math.min(255, ed * 127.5); this.mat[q + 3] = this.grow_ * 255; if (ed >= 0) { this.edge[q] = this.ex * 127; this.edge[q + 1] = this.ey * 127; this.edge[q + 2] = this.ez * 127; this.edge[q + 3] = this.sink || 127; } else this.edge[q + 3] = -this.sink;
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz); let u, v; if (ay >= ax && ay >= az) { u = x; v = z; } else if (az >= ax) { u = nz > 0 ? x : -x; v = y; } else { u = nx > 0 ? -z : z; v = y; }
    if (this.turn) { const t = u; u = v; v = -t; } this.uv[i * 2] = u * this.us + this.uo; this.uv[i * 2 + 1] = v * this.us + this.vo;
  }
  /** One triangle, counter-clockwise from the outside. ka,kb,kc: brightness at each corner. */
  tri(ax, ay, az, bx, by, bz, cx, cy, cz, ka = 1, kb = ka, kc = ka, g = this.glow) {
    if (this.n + 3 > this.cap) this.grow(this.cap * 2); const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return; nx /= l; ny /= l; nz /= l;
    this.vert(ax, ay, az, nx, ny, nz, ka, g); this.vert(bx, by, bz, nx, ny, nz, kb, g); this.vert(cx, cy, cz, nx, ny, nz, kc, g);
  }
  quad(a, b, c, d, ka = 1, kb = ka, kc = ka, kd = ka) { this.tri(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], ka, kb, kc); this.tri(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2], ka, kc, kd); }
  /** One corner with its own normal and its own place on the picture, for smooth rock. */
  free(p, n, k, g, u, v) { if (this.n + 1 > this.cap) this.grow(this.cap * 2); this.vert(p[0], p[1], p[2], n[0], n[1], n[2], k, g); const i = (this.n - 1) * 2; this.uv[i] = u * this.us + this.uo; this.uv[i + 1] = v * this.us + this.vo; }
  /** A loose block of stone: w x h x d, turned by a, standing on y. Its underside is left out. */
  brick(x, y, z, w, h, d, a = 0, k = 1, lean = 0) { const c = Math.cos(a), s = Math.sin(a), q = (i, j, l) => { const t = j ? 0.94 : 1, u = i * w / 2 * t + (j ? lean : 0), v = l * d / 2 * t; return [x + u * c + v * s, y + j * h, z - u * s + v * c]; }, A = q(-1, 0, 1), B = q(1, 0, 1), C = q(1, 0, -1), D = q(-1, 0, -1), E = q(-1, 1, 1), F = q(1, 1, 1), G = q(1, 1, -1), H = q(-1, 1, -1); this.face([E, F, G, H], k); this.face([A, B, F, E], [k * 0.55, k * 0.55, k, k]); this.face([B, C, G, F], [k * 0.55, k * 0.55, k, k]); this.face([D, A, E, H], [k * 0.55, k * 0.55, k, k]); this.face([C, D, H, G], [k * 0.55, k * 0.55, k, k]); }
  /** A flat stone face (corners counter-clockwise from outside) that knows how far every dot is from its edge: the material chips and wears it there. */
  face(P, k = 1, kc = -1) {
    const n = P.length, arr = Array.isArray(k); if (kc < 0) { kc = k; if (arr) { kc = 0; for (const q of k) kc += q / n; } } if (this.n + n * 3 > this.cap) this.grow(this.cap * 2); let cx = 0, cy = 0, cz = 0; for (const p of P) { cx += p[0] / n; cy += p[1] / n; cz += p[2] / n; }
    for (let i = 0; i < n; i++) { const A = P[i], B = P[(i + 1) % n], ax = A[0] - cx, ay = A[1] - cy, az = A[2] - cz, ex = B[0] - A[0], ey = B[1] - A[1], ez = B[2] - A[2]; let nx = ay * ez - az * ey, ny = az * ex - ax * ez, nz = ax * ey - ay * ex; const l = Math.hypot(nx, ny, nz); if (l < 1e-7) continue; nx /= l; ny /= l; nz /= l;
      let ox = ey * nz - ez * ny, oy = ez * nx - ex * nz, oz = ex * ny - ey * nx; const m = Math.hypot(ox, oy, oz) || 1; this.ex = ox /= m; this.ey = oy /= m; this.ez = oz /= m; const d = Math.max(0, ax * ox + ay * oy + az * oz);
      this.vert(cx, cy, cz, nx, ny, nz, kc, this.glow, d); this.vert(A[0], A[1], A[2], nx, ny, nz, arr ? k[i] : k, this.glow, 0); this.vert(B[0], B[1], B[2], nx, ny, nz, arr ? k[(i + 1) % n] : k, this.glow, 0); }
  }
  /** The strip of packed dirt between two slabs: A,B on the joint line, C,D at the slab's edge. f: its colour; it lies flat in the light, so it never turns into a black gap. */
  skirt(A, B, C, D, f, kIn = 0.72) {
    if (this.n + 6 > this.cap) this.grow(this.cap * 2); const r = this.r, g = this.g, b = this.b, l = this.layer; this.r = f.r; this.g = f.g; this.b = f.b; this.layer = LAYERS.pitted; const v = (p, k) => this.vert(p[0], p[1], p[2], 0, 1, 0, k, 0);
    v(A, 1); v(B, 1); v(C, kIn); v(A, 1); v(C, kIn); v(D, kIn); this.r = r; this.g = g; this.b = b; this.layer = l;
  }
  /** One third of a flat stone: the middle M and one side p-q; real = this side is an edge of the stone (else it goes on there). */
  wedge(M, p, q, real, k = 1) {
    if (this.n + 3 > this.cap) this.grow(this.cap * 2); const ex = q[0] - p[0], ez = q[2] - p[2], l = Math.hypot(ex, ez) || 1, ox = -ez / l, oz = ex / l, d = Math.abs((p[0] - M[0]) * ox + (p[2] - M[2]) * oz); this.ex = ox; this.ey = 0; this.ez = oz; if ((p[0] - M[0]) * ox + (p[2] - M[2]) * oz < 0) { this.ex = -ox; this.ez = -oz; }
    this.vert(M[0], M[1], M[2], 0, 1, 0, k, this.glow, d); this.vert(p[0], p[1], p[2], 0, 1, 0, k, this.glow, real ? 0 : 0.4); this.vert(q[0], q[1], q[2], 0, 1, 0, k, this.glow, real ? 0 : 0.4);
  }
  /** A ready piece from pieces.js, turned by a around y, scaled s (number or [x,y,z]). */
  add(t, x, y, z, a = 0, s = 1, k = 1) {
    while (this.n + t.n > this.cap) this.grow(this.cap * 2); const ca = Math.cos(a), sa = Math.sin(a), S = typeof s === 'number', sx = S ? s : s[0], sy = S ? s : s[1], sz = S ? s : s[2], T = t.pos, M = t.nrm, uo = x * 0.37 + z * 0.61, vo = x * 0.53 - z * 0.29; let i = this.n;
    for (let j = 0; j < t.n; j++, i++) { const p = i * 3, q = i * 4, e = j * 3, f = j * 4, px = T[e] * sx, py = T[e + 1] * sy, pz = T[e + 2] * sz, nx = M[e] / sx, ny = M[e + 1] / sy, nz = M[e + 2] / sz, l = 127 / (Math.hypot(nx, ny, nz) || 1);
      this.pos[p] = px * ca + pz * sa + x; this.pos[p + 1] = py + y; this.pos[p + 2] = -px * sa + pz * ca + z; this.nrm[q] = (nx * ca + nz * sa) * l; this.nrm[q + 1] = ny * l; this.nrm[q + 2] = (-nx * sa + nz * ca) * l;
      this.col[q] = enc(t.col[e] * k); this.col[q + 1] = enc(t.col[e + 1] * k); this.col[q + 2] = enc(t.col[e + 2] * k); this.col[q + 3] = Math.min(255, t.glow[j] * 63.75); this.mat[q] = t.mat[f]; this.mat[q + 1] = t.mat[f + 1]; this.mat[q + 2] = t.mat[f + 2]; this.mat[q + 3] = t.mat[f + 3]; if (t.edge && t.edge[f + 3]) { const a0 = t.edge[f], a2 = t.edge[f + 2]; this.edge[q] = a0 * ca + a2 * sa; this.edge[q + 1] = t.edge[f + 1]; this.edge[q + 2] = -a0 * sa + a2 * ca; this.edge[q + 3] = this.sink || 127; } else this.edge[q + 3] = -this.sink; this.uv[i * 2] = t.uv[j * 2] + uo; this.uv[i * 2 + 1] = t.uv[j * 2 + 1] + vo; }
    this.n = i; return this;
  }
  /** The finished geometry. */
  build() {
    if (!this.n) return null; const n = this.n, g = new THREE.BufferGeometry(), at = (name, a, s, norm) => g.setAttribute(name, new THREE.BufferAttribute(a, s, norm));
    at('position', this.pos.slice(0, n * 3), 3, false); at('normal', this.nrm.slice(0, n * 4), 4, true); at('color', this.col.slice(0, n * 4), 4, true); at('uv', this.uv.slice(0, n * 2), 2, false); at('mat', this.mat.slice(0, n * 4), 4, false); at('edir', this.edge.slice(0, n * 4), 4, true);
    g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
/** Turn painted rigkit parts into a piece the Baker can copy fast. parts: [{g: painted geometry, layer, wet}] */
export function piece(parts) {
  let n = 0; for (const p of parts) n += p.g.attributes.position.count; const o = { n, pos: new Float32Array(n * 3), nrm: new Float32Array(n * 3), col: new Float32Array(n * 3), glow: new Float32Array(n), uv: new Float32Array(n * 2), mat: new Uint8Array(n * 4) }; let i = 0, k = 0;
  for (const p of parts) { const a = p.g.attributes, m = a.position.count, P = a.position.array, N = a.normal.array; k += 0.37; p.g.computeBoundingBox(); const bb = p.g.boundingBox, lx = bb.max.x - bb.min.x, ly = bb.max.y - bb.min.y, lz = bb.max.z - bb.min.z, grain = p.layer === LAYERS.wood || p.layer === LAYERS.bone ? (lx > ly && lx > lz ? 1 : lz > ly && lz > lx ? 2 : 0) : -1; o.pos.set(P, i * 3); o.nrm.set(N, i * 3); o.col.set(a.color.array, i * 3); o.glow.set(a.glow.array, i);
    for (let j = 0; j < m; j++) { const e = j * 3, x = P[e], y = P[e + 1], z = P[e + 2], ax = Math.abs(N[e]), ay = Math.abs(N[e + 1]), az = Math.abs(N[e + 2]); let u, v; if (ay > ax && ay > az) { u = x; v = z; } else if (az >= ax) { u = x * Math.sign(N[e + 2] || 1); v = y; } else { u = -z * Math.sign(N[e]); v = y; }
      if (grain === 1 && az >= ax) { const t = u; u = v; v = t; } else if (grain === 1 && ay > ax) { const t = u; u = v; v = t; } else if (grain === 2 && ax > ay && ax > az) { const t = u; u = v; v = t; }
      const uk = grain >= 0 ? 0.6 : 0.42; o.uv[(i + j) * 2] = u * uk + k; o.uv[(i + j) * 2 + 1] = v * uk + k * 1.7; o.mat[(i + j) * 4] = p.layer || 0; o.mat[(i + j) * 4 + 1] = (p.wet || 0) * 255; o.mat[(i + j) * 4 + 2] = 255; o.mat[(i + j) * 4 + 3] = (p.moss || 0) * 255; }
    i += m; }
  return o;
}

/** Torch and lava light on a 1 m grid: how much, which colour, from where. Walls throw shadows (the open town has none that would). */
export class LightField {
  constructor(plan) { const W = this.W = plan.w * 2, H = this.H = plan.h * 2, n = W * H; for (const k of 'RGBXYZI') this[k] = new Float32Array(n); this.A = new Float32Array(n).fill(1); this.open = new Uint8Array(n);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const v = plan.grid[(j >> 1) * plan.w + (i >> 1)]; this.open[j * W + i] = v === 1 || v === 2 || v === 4 || plan.kind === 'town' ? 1 : v === 3 ? 2 : 0; } }
  see(ax, az, bx, bz) { const W = this.W, n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.6); for (let k = 1; k < n; k++) { const x = (ax + (bx - ax) * k / n) | 0, z = (az + (bz - az) * k / n) | 0; if (this.open[z * W + x] === 0) return false; } return true; }
  /** c: THREE.Color, p: strength, r: reach in metres. */
  add(x, y, z, c, p, r) {
    const { W, H } = this, x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(W - 1, Math.ceil(x + r)), z0 = Math.max(0, Math.floor(z - r)), z1 = Math.min(H - 1, Math.ceil(z + r));
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const o = j * W + i; if (!this.open[o]) continue; const dx = x - i - 0.5, dz = z - j - 0.5, d = Math.hypot(dx, dz); if (d >= r || !this.see(x, z, i + 0.5, j + 0.5)) continue; const f = 1 - d / r, v = p * f * f / (1 + d * d * 0.12); this.R[o] += c.r * v; this.G[o] += c.g * v; this.B[o] += c.b * v; this.X[o] += dx * v; this.Y[o] += y * v; this.Z[o] += dz * v; this.I[o] += v; }
  }
  /** Carry the light a little into the walls (their faces look it up there) and darken floor corners. */
  finish() {
    const { W, H, open } = this, F = [this.R, this.G, this.B, this.X, this.Y, this.Z, this.I], done = open.slice();
    for (let pass = 0; pass < 2; pass++) { const now = done.slice(); for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const o = j * W + i; if (now[o]) continue; let c = 0; for (const q of [o - 1, o + 1, o - W, o + W]) if (now[q]) { c++; for (let k = 0; k < 7; k++) F[k][o] += F[k][q]; } if (c) { for (let k = 0; k < 7; k++) F[k][o] /= c; done[o] = 1; } } }
    for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const o = j * W + i; let s = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (open[o + a + b * W] !== 1) s += a && b ? 0.5 : 1; this.A[o] = open[o] === 1 ? 1 - Math.min(0.62, s * 0.17) : 0.42; }
  }
  /** The light as two small pictures the material reads for every dot: colour + corner shade, and where it comes from. */
  textures() {
    const { W, H } = this, n = W * H, a = new Uint16Array(n * 4), b = new Uint16Array(n * 4), h = THREE.DataUtils.toHalfFloat, one = h(1); let R = this.R, G = this.G, B = this.B;
    const soft = (F) => { const o = F.slice(); for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const q = j * W + i; o[q] = F[q] * 0.4 + (F[q - 1] + F[q + 1] + F[q - W] + F[q + W]) * 0.15; } return o; }; R = soft(R); G = soft(G); B = soft(B);
    for (let i = 0; i < n; i++) { const q = i * 4, I = this.I[i]; if (R[i] || G[i] || B[i]) { a[q] = h(R[i]); a[q + 1] = h(G[i]); a[q + 2] = h(B[i]); } a[q + 3] = h(this.A[i]); if (I > 1e-4) { b[q] = h(this.X[i] / I); b[q + 1] = h(this.Y[i] / I); b[q + 2] = h(this.Z[i] / I); } else b[q + 1] = h(2); b[q + 3] = one; }
    return [a, b].map((d) => { const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; });
  }
}

/** One ring of n wedge stones from radius r0 to r1 round (cx,cz), tops at y. look(i) sets the paint before each stone. */
export function ringStones(b, r, r0, r1, n, y, look, cx = 0, cz = 0, low = -0.03) {
  const TAU = Math.PI * 2, g = 0.012, bev = 0.022, off = n > 1 ? r() * TAU / n : 0;
  for (let i = 0; i < n; i++) { const a0 = i / n * TAU + off, a1 = (i + 1) / n * TAU + off, seg = n > 1 ? Math.max(2, Math.ceil((a1 - a0) * r1 / 0.62)) : 14, Y = y + r.range(-0.012, 0.008), tilt = r.range(-0.01, 0.01), P = (rad, a, h) => [cx + Math.sin(a) * rad, h + tilt * (rad - r0), cz + Math.cos(a) * rad]; look(i); b.shift(r() * 7, r() * 7);
    const inn = r0 + g, out = r1 - g, row = (rad, d, h) => Array.from({ length: seg + 1 }, (_, j) => { const q = (g + d) / Math.max(rad, 0.3); return P(rad, a0 + q + (a1 - a0 - 2 * q) * j / seg, h); }); let top, foot;
    if (n === 1) { const o = (rad, h) => Array.from({ length: seg }, (_, j) => P(rad, j / seg * TAU, h)); top = o(out - bev, Y); foot = o(out, low); b.face(top, 1); }
    else { top = [...row(out - bev, bev, Y), ...row(inn + bev, bev, Y).reverse()]; foot = [...row(out, 0, low), ...row(inn, 0, low).reverse()]; const m = top.length; for (let j = 0; j < seg; j++) { const A = top[j], B = top[j + 1], C = top[m - 2 - j], D = top[m - 1 - j], M = [0, 1, 2].map((k) => (A[k] + B[k] + C[k] + D[k]) / 4); b.wedge(M, A, B, true); b.wedge(M, B, C, j === seg - 1); b.wedge(M, C, D, true); b.wedge(M, D, A, j === 0); } }
    for (let j = 0; j < top.length; j++) { const q = (j + 1) % top.length; b.quad(foot[j], foot[q], top[q], top[j], 0.6, 0.6, 0.85, 0.85); } }
}
