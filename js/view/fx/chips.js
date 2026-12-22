// Chips and sparks: small hard bits that fly, fall, bounce once or twice and shrink away. All of them are one draw call.
// Also holds the recipe of every burst (what flies when something is hit).
import * as THREE from '../../../lib/three.module.min.js';
import { Timed, solidLayer } from './layers.js';

/** A rough 8-sided shard, 1 m tall, so stretched it is a splinter and squashed it is a chip. */
function shard() {
  const T = [0.05, 0.5, 0.02], B = [-0.04, -0.5, 0], R = [[0.5, 0.06, 0.08], [0.02, -0.08, 0.5], [-0.5, 0.05, -0.04], [-0.03, 0.03, -0.5]], p = [];
  for (let i = 0; i < 4; i++) { const a = R[i], b = R[(i + 1) % 4]; p.push(...T, ...b, ...a, ...B, ...a, ...b); }
  const g = new THREE.BufferGeometry(), n = p.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
  // make sure it faces outwards
  const N = g.attributes.normal, P = g.attributes.position; let d = 0; for (let i = 0; i < n; i++) d += N.getX(i) * P.getX(i) + N.getY(i) * P.getY(i) + N.getZ(i) * P.getZ(i); if (d < 0) { const a = P.array; for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const t = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = t; } g.computeVertexNormals(); }
  return g;
}
// record: 0-2 place, 3-5 speed, 6-8 turn axis, 9 angle, 10 spin, 11-13 size, 14 age, 15 life, 16-18 colour, 19 glow, 20 gravity, 21 stretched along its flight (0/1), 22 air drag, 23 bounces left
const S = 24;
export class Chips {
  constructor(cap) { this.t = new Timed(S, cap); this.L = solidLayer(shard(), cap); }
  add(x, y, z, vx, vy, vz, sx, sy, sz, life, c, glow, grav, stretch, drag, rnd) {
    const o = this.t.add(), D = this.t.D; D[o] = x; D[o + 1] = y; D[o + 2] = z; D[o + 3] = vx; D[o + 4] = vy; D[o + 5] = vz;
    let ax = rnd() - 0.5, ay = rnd() - 0.5, az = rnd() - 0.5; const l = Math.hypot(ax, ay, az) || 1; D[o + 6] = ax / l; D[o + 7] = ay / l; D[o + 8] = az / l; D[o + 9] = rnd() * 6; D[o + 10] = (rnd() - 0.5) * 34;
    D[o + 11] = sx; D[o + 12] = sy; D[o + 13] = sz; D[o + 14] = 0; D[o + 15] = life; D[o + 16] = c[0]; D[o + 17] = c[1]; D[o + 18] = c[2]; D[o + 19] = glow; D[o + 20] = grav; D[o + 21] = stretch; D[o + 22] = drag; D[o + 23] = 2;
  }
  update(dt) {
    const T = this.t, D = T.D, L = this.L; L.begin(); const full = T.n > T.cap * 0.7; const X = L.aX, Y = L.aY, Z = L.aZ, C = L.aC;
    for (let i = 0; i < T.n;) {
      const o = i * S; const age = D[o + 14] += dt, life = D[o + 15]; if (age >= life) { T.kill(i); continue; } i++; if (full && D[o + 20] === 0 && age > 1) D[o + 14] += dt * 5; // getting crowded: old ones on the floor go first
      const dr = Math.max(0, 1 - D[o + 22] * dt); D[o + 3] *= dr; D[o + 5] *= dr; D[o + 4] = D[o + 4] * dr - D[o + 20] * dt;
      D[o] += D[o + 3] * dt; D[o + 1] += D[o + 4] * dt; D[o + 2] += D[o + 5] * dt; D[o + 9] += D[o + 10] * dt;
      if (D[o + 1] < 0.04 && D[o + 20] > 0) { D[o + 1] = 0.04; if (D[o + 23]-- > 0 && D[o + 4] < -1.2) { D[o + 4] *= -0.36; D[o + 3] *= 0.62; D[o + 5] *= 0.62; D[o + 10] *= 0.6; } else { D[o + 3] = D[o + 4] = D[o + 5] = 0; D[o + 10] = 0; D[o + 20] = 0; D[o + 21] = 0; } }
      const left = life - age, end = Math.min(0.35, life * 0.3), f = age / life, k = left > end ? 1 : left / end; let sx = D[o + 11] * k, sy = D[o + 12] * (D[o + 21] ? 1 - f * 0.75 : k), sz = D[o + 13] * k;
      const w = L.next(); if (w < 0) break; const q = w * 4; let m0, m1, m2, m3, m4, m5, m6, m7, m8;
      const vx = D[o + 3], vy = D[o + 4], vz = D[o + 5], v = Math.hypot(vx, vy, vz);
      if (D[o + 21] && v > 0.05) { // long side along the flight
        const yx = vx / v, yy = vy / v, yz = vz / v; let hx = yz, hz = -yx; const hl = Math.hypot(hx, hz); if (hl < 1e-3) { hx = 1; hz = 0; } else { hx /= hl; hz /= hl; }
        const kx = -yy * hz, ky = yx * hz - yz * hx, kz = yy * hx; // hx,0,hz x y
        m0 = hx; m3 = 0; m6 = hz; m1 = yx; m4 = yy; m7 = yz; m2 = -kx; m5 = -ky; m8 = -kz;
      } else { const a = D[o + 9], c = Math.cos(a), s = Math.sin(a), u = 1 - c, x = D[o + 6], y = D[o + 7], z = D[o + 8]; m0 = c + x * x * u; m1 = x * y * u - z * s; m2 = x * z * u + y * s; m3 = y * x * u + z * s; m4 = c + y * y * u; m5 = y * z * u - x * s; m6 = z * x * u - y * s; m7 = z * y * u + x * s; m8 = c + z * z * u; }
      X[q] = m0 * sx; X[q + 1] = m1 * sy; X[q + 2] = m2 * sz; X[q + 3] = D[o]; Y[q] = m3 * sx; Y[q + 1] = m4 * sy; Y[q + 2] = m5 * sz; Y[q + 3] = D[o + 1]; Z[q] = m6 * sx; Z[q + 1] = m7 * sy; Z[q + 2] = m8 * sz; Z[q + 3] = D[o + 2];
      C[q] = D[o + 16]; C[q + 1] = D[o + 17]; C[q + 2] = D[o + 18]; C[q + 3] = D[o + 19];
    }
    L.end();
  }
}

// Burst recipes. star: [spikes, length, colour]; bits: lists of {n, c: colours, s: size [thick,long], v: speed, up: extra lift, g: gravity, life, glow, long: 1 = streak, drag, all: 1 = every direction even if the hit has one, rise: starts spread over a small disc and climbs}; lick: [flame tongues, height, colour]; puff: [dust clouds, size]
const chip = (n, c, s, v, o = {}) => ({ n, c, s, v, up: 2.2, g: 15, life: 0.5, glow: 0.12, long: 0, drag: 0.6, ...o }), spk = (n, c, v, o = {}) => ({ n, c, s: [0.035, 0.42], v, up: 1.6, g: 12, life: 0.26, glow: 1.25, long: 1, drag: 2.5, ...o });
export const BURSTS = {
  spark: { star: [4, 0.85, '#ffd890'], bits: [spk(7, ['#ffd27a', '#ffb04a', '#fff0c8'], 9)] },
  metal: { star: [3, 0.7, '#ffe6b8'], bits: [spk(9, ['#ffd27a', '#ff9a3a', '#fff0c8'], 8), { n: 7, v: 4.2, up: 4.5, s: [0.075, 0.05], life: 1.1, c: ['#5a5048', '#3a3430', '#7a5a40'], glow: 0.08, g: 15, long: 0, drag: 0.4 }] }, // a chain or a lock breaks: sparks and dull bits of iron
  bone: { star: [3, 0.7, '#fff2d8'], bits: [chip(3, ['#9a8e74', '#80755e', '#b0a486'], [0.07, 0.11], 4.6, { life: 3 }), chip(2, ['#a89c80', '#b8ac8e'], [0.04, 0.24], 5.4, { life: 3 })] },
  flesh: { star: [3, 0.75, '#ff9a80'], bits: [chip(4, ['#6a1416', '#8a1e20', '#4a0c0e'], [0.075, 0.12], 4.6, { life: 5 }), spk(5, ['#a01c1e', '#7a1214'], 7.5, { glow: 0.2, s: [0.04, 0.3], life: 0.34 })] },
  dust: { puff: [3, 0.75], bits: [chip(4, ['#77706a', '#5f5a55', '#8c857c'], [0.05, 0.07], 3, { up: 1.2, life: 0.4, all: 1 })] },
  ember: { bits: [spk(7, ['#ff8a2a', '#ffb84a', '#ff5a1a'], 4.2, { up: 3, g: -1.5, life: 0.5, s: [0.04, 0.2], drag: 3 })], star: [3, 0.6, '#ff9a3a'], lick: [2, 0.8, '#ff7a1a'] },
  frost: { star: [4, 0.8, '#9fe0ff'], bits: [chip(6, ['#bfeaff', '#8fd2f4', '#e8f8ff'], [0.07, 0.22], 5, { glow: 0.55 })] },
  storm: { star: [5, 1, '#ffe67a'], bits: [spk(6, ['#fff2a8', '#ffe05a'], 13, { g: 0, life: 0.15, up: 0.5 })] },
  venom: { star: [3, 0.6, '#c4f06a'], bits: [chip(6, ['#8fd43a', '#6aa82a', '#b8ee6a'], [0.08, 0.1], 4, { up: 3, glow: 0.45, life: 2.5 })] },
  void: { star: [4, 0.8, '#c49aff'], bits: [chip(4, ['#2c1a48', '#3c2464'], [0.09, 0.2], 4, { g: 4 }), spk(4, ['#b48aff', '#8a5ae8'], 7, { g: 0, life: 0.24 })] },
  rock: { puff: [4, 1.2], bits: [chip(6, ['#6c6862', '#55524e', '#84807a'], [0.16, 0.2], 5, { up: 4.6, life: 4.5, all: 1 }), chip(7, ['#6c6862', '#84807a'], [0.06, 0.08], 6, { up: 3, life: 3, all: 1 })] },
  wood: { bits: [chip(7, ['#7a5230', '#5c3c22', '#94683e'], [0.06, 0.34], 4.6, { up: 3, life: 6 }), chip(4, ['#7a5230', '#94683e'], [0.07, 0.09], 4, { life: 5 })] },
  parry: { star: [6, 1.7, '#ffe6b0'], bits: [spk(16, ['#ffe9a8', '#ffc24a', '#fff8e0'], 12, { life: 0.34, up: 2.6, s: [0.04, 0.6], g: 16, drag: 3 })] },
  gold: { star: [4, 0.6, '#ffe9a0'], bits: [chip(7, ['#f2c040', '#ffd970', '#c89028'], [0.1, 0.05], 3, { up: 4.6, life: 0.6, glow: 0.45, all: 1 })] },
  heal: { bits: [spk(10, ['#4ae07a', '#8affa8'], 0.4, { up: 2.4, g: -2, life: 0.6, s: [0.06, 0.36], drag: 1, rise: 1, all: 1 })] },
  soul: { star: [3, 0.6, '#9af5e0'], bits: [spk(6, ['#6ae8cc', '#c0fff0'], 1.6, { up: 3, g: -4, life: 0.5, s: [0.05, 0.3], drag: 1.5, all: 1 })] },
  level: { bits: [spk(22, ['#ffe08a', '#fff4d0', '#ffc040'], 0.5, { up: 4.6, g: -1, life: 0.75, s: [0.05, 0.5], drag: 0.8, rise: 1.5, all: 1 })] },
};
