// Reads the sculpted pieces (assets/level/pieces.bin, made by tools/blender-level/) and gives them the colours of a theme.
import * as THREE from '../../../lib/three.module.min.js';
import { LAYERS as L } from './bake.js';

// what each material name of the sculptor becomes: [colour of the theme or a fixed one, surface sheet, wet, glow, how much moss it takes]
const LOOKS = { wall: ['wall', L.wall, 0, 0, 1], wall2: ['wall2', L.wall, 0, 0, 1], trim: ['trim', L.trim, 0, 0, 0.8], metal: ['metal', L.metal, 0.55, 0, 0], rust: ['rust', L.metal, 0.35, 0, 0], woodx: ['wood', L.wood, 0, 0, 0.25], woody: ['wood', L.wood, 0, 0, 0.25], woodz: ['wood', L.wood, 0, 0, 0.25], bone: ['bone', L.bone, 0, 0, 0.1], cloth: ['cloth', L.cloth, 0, 0, 0], rock: ['rock', L.rock, 0.1, 0, 1], dirt: ['dirt', L.rock, 0.2, 0, 1],
  black: ['#050506', L.rock, 0, 0, 0], light: ['light', L.rock, 0, 1.3, 0], accent: ['accent', L.trim, 0, 1.5, 0], gold: ['#a8772c', L.metal, 0.75, 0, 0], clay: ['#7a4c34', L.trim, 0, 0, 0.1], candle: ['#bfb08a', L.bone, 0.3, 0.05, 0], flesh: ['#8a7a3e', L.bone, 0.7, 0.04, 0], cap: ['cap', L.rock, 0, 0, 1], moss: ['moss', L.pitted, 0, 0, 1], steel: ['#7c8088', L.metal, 0.8, 0, 0], coal: ['#9a2c0c', L.rock, 0, 0.3, 0], hoard: ['#e0a030', L.metal, 0.8, 0.5, 0], skin: ['#7a3626', L.trim, 0.5, 0, 0] };
/** Small differences by theme. */
const OWN = {  hell: { gold: ['#8a4a22', L.metal, 0.6, 0, 0] }, dread: { coal: ['#8c0e14', L.rock, 0, 0.3, 0], gold: ['#a88338', L.metal, 0.85, 0, 0] }, abyss: { coal: ['#4a2898', L.rock, 0, 0.3, 0], gold: ['#8a80b8', L.metal, 0.8, 0, 0], flesh: ['#5a4a90', L.bone, 0.7, 0.1, 0] }, blight: { skin: ['#5c3a2a', L.trim, 0.6, 0, 0], coal: ['#66801a', L.rock, 0, 0.28, 0], flesh: ['#8c7c44', L.trim, 0.9, 0.05, 0] } };
let raw = null; const GRAIN = { woodx: 0, woody: 1, woodz: 2 };
/** The whole file, cut into pieces. */
export function readClay(buf) {
  const n = new Uint32Array(buf, 0, 1)[0], head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let at = 4 + n; raw = { mats: head.mats, p: new Map() };
  for (const [name, [nv, nt]] of Object.entries(head.pieces)) { raw.p.set(name, { nv, nt, v: buf.slice(at, at + nv * 12), t: new Uint16Array(buf.slice(at + nv * 12, at + nv * 12 + nt * 6)) }); at += nv * 12 + nt * 6; }
}
export const hasClay = (name) => !!raw && raw.p.has(name);
/** One piece in the colours of a theme, ready for the Baker. pal: names -> THREE.Color (linear), dirt grows by itself where the clay is hollow. */
export function clayPiece(name, theme, pal) {
  const o = raw.p.get(name), n = o.nt * 3, P = new Int16Array(o.v), B = new Uint8Array(o.v), S = new Int8Array(o.v), r = { n, pos: new Float32Array(n * 3), nrm: new Float32Array(n * 3), col: new Float32Array(n * 3), glow: new Float32Array(n), uv: new Float32Array(n * 2), mat: new Uint8Array(n * 4) };
  const looks = raw.mats.map((m) => { const l = OWN[theme]?.[m] || LOOKS[m]; return { c: l[0][0] === '#' ? new THREE.Color(l[0]) : pal[l[0]], l, grain: GRAIN[m] ?? -1 }; }), seed = [...name].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 997, 7) * 0.137, K = 1 / 6000;
  for (let t = 0; t < o.nt; t++) {
    const V = [o.t[t * 3], o.t[t * 3 + 1], o.t[t * 3 + 2]], q = V.map((v) => [P[v * 6] * K, P[v * 6 + 1] * K, P[v * 6 + 2] * K]), ax = q[1][0] - q[0][0], ay = q[1][1] - q[0][1], az = q[1][2] - q[0][2], bx = q[2][0] - q[0][0], by = q[2][1] - q[0][1], bz = q[2][2] - q[0][2]; let fx = ay * bz - az * by, fy = az * bx - ax * bz, fz = ax * by - ay * bx; const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl; const X = Math.abs(fx), Y = Math.abs(fy), Z = Math.abs(fz), top = Y >= X && Y >= Z, front = !top && Z >= X, one = looks[B[V[2] * 12 + 9]];
    for (let k = 0; k < 3; k++) { const v = V[k], e = v * 12, i = t * 3 + k, a = i * 3, nx = S[e + 6] / 127 * 0.55 + fx * 0.45, ny = S[e + 7] / 127 * 0.55 + fy * 0.45, nz = S[e + 8] / 127 * 0.55 + fz * 0.45, l = Math.hypot(nx, ny, nz) || 1, look = looks[B[e + 9]], s = B[e + 10] / 127, L4 = look.l;
      r.pos[a] = q[k][0]; r.pos[a + 1] = q[k][1]; r.pos[a + 2] = q[k][2]; r.nrm[a] = nx / l; r.nrm[a + 1] = ny / l; r.nrm[a + 2] = nz / l; r.col[a] = look.c.r * s; r.col[a + 1] = look.c.g * s; r.col[a + 2] = look.c.b * s; r.glow[i] = L4[3] * Math.min(1, s);
      const [x, y, z] = q[k]; let u, w; if (top) { u = x; w = z; } else if (front) { u = x * Math.sign(fz || 1); w = y; } else { u = -z * Math.sign(fx || 1); w = y; } if ((one.grain === 0 && (top || front)) || (one.grain === 2 && !top && !front)) { const d = u; u = w; w = d; } const f = one.grain >= 0 ? 0.7 : 0.5; r.uv[i * 2] = u * f + seed; r.uv[i * 2 + 1] = w * f + seed * 1.7;
      const m = i * 4; r.mat[m] = one.l[1]; r.mat[m + 1] = L4[2] * 255; r.mat[m + 2] = 255; r.mat[m + 3] = B[e + 11] * L4[4]; } }
  return r;
}
