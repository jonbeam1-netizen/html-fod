// Mourncross: ground, cobbles, houses and stalls, set out from the town plan. Dusk, cold sky, warm windows.
import * as THREE from '../../../lib/three.module.min.js';
import { makeRng } from '../../core/util.js';
import { CELL } from '../../world/grid.js';
import { LAYERS as L } from './bake.js';
import { getPiece, linear } from './pieces.js';
import './pieces-town.js';
import { house, forge, crypt, houseLights } from './houses.js';
import { layFloor, noise, buildStairs } from './shell.js';
import { hashSeed } from '../../core/util.js';

const LOOK = { slabs: [[1, 1, 5], [2, 1, 3], [1, 2, 3], [2, 2, 2]], jit: 0.14, tilt: 0.022, crack: 0.12, moss: 0.62 };
/** Lights of the town that are not torches: windows, the smith's coals, the cauldron, the wagon's lamp. Worked out before anything is built. [x, y, z, colour, strength, reach, real light?] */
export function townLights(plan) {
  const out = [[plan.gate.x, 0.5, 4 * CELL - 1.6, '#ffa24a', 1.15, 5], [plan.gate.x, -0.6, 4 * CELL - 4.2, '#ffa24a', 1.1, 5]]; for (const d of plan.deco) { if (d.kind === 'house') for (const p of houseLights(d)) out.push([...p, '#ffa24a', 0.75, 5.5]); const P = (x, z) => [d.x + x * Math.cos(d.a) + z * Math.sin(d.a), d.z - x * Math.sin(d.a) + z * Math.cos(d.a)]; if (d.kind === 'forge') { const [x, z] = P(0.95, 1.5); out.push([x, 1.5, z + 0.5, '#ff8a3c', 1.35, 7, true]); } if (d.kind === 'cauldron') out.push([d.x + 0.9, 0.6, d.z + 1.1, '#ff9a40', 0.6, 5, true]); if (d.kind === 'cart') out.push([d.x + 0.8, 2.0, d.z + 1.2, '#ffb060', 0.8, 5]); if (d.kind === 'stall') { const [x, z] = P(0, 1.7); out.push([x, 1.4, z, '#ffb870', 0.6, 5]); } } return out;
}
export function buildTown(plan, B, { flames }) {
  const c = linear('town'), r = makeRng(77), W = plan.w * CELL, sx = plan.start.x, sz = plan.start.z, col = new THREE.Color(), dark = c.dirt.clone().multiplyScalar(0.62);
  // paved: the square and the way to the gate; the rest is trodden earth
  // decided metre by metre, so the edge of the paving frays out
  const stone = (i, j) => { const X = i + 0.5, Z = j + 0.5, d = Math.hypot((X - sx) * 0.82, Z - sz), n = noise(X * 0.42, Z * 0.42, 3); return Z > 7.9 && (d < 8.2 + n * 3.6 || (Math.abs(X - sx) < 1.9 + n * 1.5 && Z < sz + 13) || (Math.abs(X - sx) < 4.8 && Z < 10.5)); };
  layFloor(plan, B, LOOK, (x, y) => y > 3 && [0, 1, 2, 3].some((q) => stone(x * 2 + (q & 1), y * 2 + (q >> 1))), { seed: 'town', skip: (i, j) => !stone(i, j) });
  const hgt = (x, z) => { const near = Math.max(0, Math.hypot((x - sx) * 0.8, z - sz) - 15), X = Math.round(x), Z = Math.round(z), under = stone(X, Z) && stone(X - 1, Z) && stone(X, Z - 1) && stone(X - 1, Z - 1); return -0.045 + noise(x * 0.35, z * 0.35, 21) * 0.055 + near * 0.05 * noise(x * 0.16, z * 0.16, 22) - (under ? 0.12 : 0); }, S = 1, stairs = (x, z) => Math.abs(x + 0.5 - plan.gate.x) < 2.1 && z < 4 * CELL && z >= 4 * CELL - 5;
  // earth: one smooth skin, ruts and grass drawn by the material
  const N = (x, z) => { const a = hgt(x - 0.5, z) - hgt(x + 0.5, z), e = hgt(x, z - 0.5) - hgt(x, z + 0.5), l = Math.hypot(a, 1, e); return [a / l, 1 / l, e / l]; }, K = (x, z) => Math.max(0.1, 1.05 - Math.max(0, Math.hypot(x - sx, z - sz) - 15) * 0.045) * (0.78 + 0.44 * noise(x * 0.23, z * 0.23, 31));
  for (let z = -26; z < plan.h * CELL + 14; z += S) for (let x = -18; x < W + 18; x += S) { if (stairs(x, z)) continue; const far = Math.hypot(x - sx, z - sz), b = B.get('floor', x, z), n = noise(x * 0.17, z * 0.17, 23); col.copy(c.dirt).lerp(dark, noise(x * 0.31, z * 0.31, 24) * 0.7); b.paint(col, 1, 0, L.pitted, n < 0.36 ? 0.8 : 0.15).shift(0, 0).moss(Math.min(1, Math.max(0, n * 2.1 - 0.62) + Math.max(0, far - 15) * 0.04)); const P = [[x, z], [x, z + S], [x + S, z + S], [x + S, z]]; for (const i of [0, 1, 2, 0, 2, 3]) { const [X, Z] = P[i], a = noise(X * 0.21, Z * 0.21, 41) * 1.2, e = noise(X * 0.21, Z * 0.21, 42) * 1.2; b.free([X, hgt(X, Z), Z], N(X, Z), K(X, Z), 0, X + a, Z + e); } }
  const put = (name, v, x, z, a = 0, s = 1, y = 0) => { const p = getPiece('town', name, v); B.get('wall', x, z).add(p, x, y, z, a, s); for (const f of p.flames) { const ca = Math.cos(a), sa = Math.sin(a); flames.push([x + f[0] * ca + f[2] * sa, y + f[1], z - f[0] * sa + f[2] * ca, f[3]]); } };
  const row = (x, z, len, a, v = 0) => { const n = Math.round(len / 2), rr = makeRng(hashSeed('fence', x, z)); for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 2; put('fence', (i + v) % 2, x + Math.cos(a) * o, z - Math.sin(a) * o, a + rr.range(-0.02, 0.02) + (i % 3 === 1 ? Math.PI : 0), [1, rr.range(0.92, 1.08), 1]); } };
  for (const d of plan.deco) { const b = B.get('wall', d.x, d.z);
    if (d.kind === 'house') house(b, d); else if (d.kind === 'forge') forge(b, d, put); else if (d.kind === 'crypt') { crypt(b, d); put('cryptfront', 0, d.x, d.z - 0.45); }
    else if (d.kind === 'fence') { if (d.gate) { for (const s of [-1, 1]) put('postTall', 0, d.x + s * 2.6, d.z, 0, [0.9, 0.62, 0.9]); } else row(d.x, d.z, d.len, d.a); }
    else if (d.kind === 'graves') { for (let j = 0; j < d.nz; j++) for (let i = 0; i < d.nx; i++) { const u = (i - (d.nx - 1) / 2) * 1.8 + r.range(-0.2, 0.2), v = (j - (d.nz - 1) / 2) * 2.3 + r.range(-0.15, 0.15); put('grave', r.int(0, 2), d.x + u, d.z + v, r.range(-0.14, 0.14), r.range(0.9, 1.12)); } }
    else if (d.kind === 'crates') { for (const [a, e, s, t] of [[0, 0, 1, 0.2], [0.95, 0.25, 0.9, 1.1], [0.3, -0.05, 0.75, 0.7]]) put('crate', 0, d.x + a, d.z + e, t, s, t > 0.6 && s < 0.8 ? 0.8 : 0); put('barrel', 0, d.x - 0.95, d.z + 0.2); }
    else put(d.kind, d.v || 0, d.x, d.z, d.a, d.s || 1); }
  for (const t of plan.torches) if (t.lantern) put('lantern', 0, t.x, t.z, t.x < sx ? Math.PI / 2 : -Math.PI / 2); else { const p = getPiece('town', 'torch'); B.get('wall', t.x, t.z).add(p, t.x, t.y, t.z, t.a); for (const f of p.flames) flames.push([t.x + f[0], t.y + f[1], t.z + f[2], f[3]]); }
  // the way down, with light coming up from below
  { const X = plan.gate.x, Z = 4 * CELL; put('gate', 0, X, Z); buildStairs(B, 'town', X, Z); for (const [s, d] of [[-1, 1.5], [1, 2.9], [-1, 4.4]]) { const y = 1.05 - d * 0.42; flames.push([X + s * 1.55, y, Z - d, 0.42]); B.get('wall', X, Z - 1).add(getPiece('town', 'torch'), X + s * 1.8, y - 0.1, Z - d, -s * Math.PI / 2, 0.75); } }
  put('chestBase', 2, plan.stash.x, plan.stash.z, 0, 1.15); const lid = getPiece('town', 'chestLid', 2); B.get('wall', plan.stash.x, plan.stash.z).add(lid, plan.stash.x, 0.63, plan.stash.z - 0.46, 0, 1.15);
  // dead trees out in the dark
  for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28 + r() * 0.3, d = 24 + r() * 7, x = sx + Math.cos(a) * d * 1.15, z = sz + Math.sin(a) * d; if (z > sz + 10) continue; put('tree', i % 3, x, z, r() * 6, r.range(1.1, 1.7)); }
  return { update() {} };
}
