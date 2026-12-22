// What the painted pieces of kit.js do: stones and bones that fly and roll, the dead that break out of the floor, arrows that stay stuck, coins that spill.
// Everything lives in fixed blocks (no garbage while playing) and is written into the piece layers each frame.
import { Timed, solidLayer, putSolid } from './layers.js';
import { kit, PieceSet } from './kit.js';
import { SHOTS, STONE } from './shapes.js';
import * as K from '../rigkit.js';

const TAU = Math.PI * 2, ONE = [1, 1, 1], SOUL = [0.10, 0.95, 0.62], DEADC = [0.86, 1.12, 1.02];
// name: [most at once, stand-in shape when the kit is missing]
const LIST = { dead1: [80, SHOTS.spirit], dead2: [80, SHOTS.spirit], arm: [90, SHOTS.boneshard], rock: [40, SHOTS.rockfall], slab1: [260, STONE.slab], slab2: [260, STONE.slab], stone: [260, STONE.rock], coin: [520, () => K.paint(K.cyl(0.11, 0.11, 0.035, 8), '#d9a03a')], arrow: [160, SHOTS.arrow], bone1: [120, SHOTS.boneshard], bone2: [120, SHOTS.boneshard], skull: [60, SHOTS.skull] };
const BITS = ['stone', 'slab1', 'slab2', 'bone1', 'bone2', 'skull'];
const STONES = new Set(['stone', 'slab1', 'slab2']), _l = [0, 0, 0], lit = (c) => { _l[0] = c[0] * 2.9; _l[1] = c[1] * 2.9; _l[2] = c[2] * 2.9; return _l; }; // the painted stones are grey, not white
const ease = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }, h1 = (n) => { const s = Math.sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };

export class Pieces {
  /** o: { few, rnd, stone (colour of the floor, shared), onFloor(x, z), heave(...), dust(x, z, a, v, size), chip(x, y, z, vx, vy, vz) } */
  constructor(o) {
    this.o = o; this.set = null; this.L = {}; if (kit) { const l = {}; for (const n in LIST) l[n] = LIST[n][0]; this.set = new PieceSet(l, { bits: ['stone', 'slab1', 'slab2', 'bone1', 'bone2'] }); } else for (const n in LIST) this.L[n] = solidLayer(LIST[n][1](), LIST[n][0]); this.layers = Object.values(this.L); this.meshes = this.set ? this.set.draws.map((d) => d.mesh) : this.layers.map((l) => l.mesh); this.now = 0;
    // flying bits: 0-2 place, 3-5 speed, 6-8 turn, 9-11 spin, 12 size, 13 age, 14 life, 15 which, 16 heat, 17 bounces left, 18 tint
    this.bits = new Timed(19, Math.round(200 * o.few));
    // the dead: 0 x, 1 z, 2 facing, 3 time (starts below 0 = later), 4 how long, 5 size, 6 which (0, 1 body, 2 arm), 7 how far he throws himself, 8 seed
    this.dead = new Timed(9, 220);
    this.arrows = Array.from({ length: Math.round(56 * o.few) }, () => ({ live: false, t: 0, life: 0, x: 0, y: 0, z: 0, a: 0, p: 0, vx: 0, vy: 0, vz: 0, fly: false, host: null, hx: 0, hy: 0, hz: 0, ha: 0, s: 1 })); this.an = 0;
    this.piles = Array.from({ length: 48 }, () => ({ live: false, gen: 0, t: 0, out: -1, n: 0, x: 0, z: 0, x0: 0, z0: 0, seed: 0, to: null }));
  }
  /** One piece. c: tint, there: 1 whole .. 0 crumbled away, e: colour of its glow and rim, k: how strong. */
  put(name, x, y, z, rx, ry, rz, s, c = ONE, there = 1, e = ONE, k = 0.12, sy = s) { if (this.set && STONES.has(name)) c = lit(c); if (this.set) this.set.put(name, x, y, z, rx, ry, rz, s, sy, c, there, e, k); else putSolid(this.L[name], x, y, z, rx, ry, rz, s, sy, s, c[0], c[1], c[2], Math.min(1, k)); }

  // ---------- flying bits ----------
  /** which: 'stone' 'slab1' 'slab2' 'bone1' 'bone2' 'skull'. heat 0..1: glows at first and cools. */
  throw(which, x, y, z, vx, vy, vz, size, life = 2, heat = 0) { const { rnd } = this.o, T = this.bits, o = T.add(), D = T.D; D[o] = x; D[o + 1] = y; D[o + 2] = z; D[o + 3] = vx; D[o + 4] = vy; D[o + 5] = vz; for (let i = 0; i < 3; i++) { D[o + 6 + i] = rnd() * TAU; D[o + 9 + i] = (rnd() - 0.5) * 22; } D[o + 12] = size; D[o + 13] = 0; D[o + 14] = life * (0.8 + rnd() * 0.4); D[o + 15] = BITS.indexOf(which); D[o + 16] = heat; D[o + 17] = 2; D[o + 18] = 0.85 + rnd() * 0.35; }
  /** n bits thrown out of one spot. dir: only that way (else all round). */
  spray(kinds, n, { x, y = 0.25, z, v = 5, up = 5, size = 0.5, life = 1.6, heat = 0, dir, wide = 0.7 }) { const { rnd, few } = this.o, k = Math.max(1, Math.round(n * few)); for (let i = 0; i < k; i++) { const a = dir === undefined ? (i + rnd()) / k * TAU : dir + (rnd() - 0.5) * 2 * wide, w = v * (0.45 + rnd() * 0.75); this.throw(kinds[Math.floor(rnd() * kinds.length)], x + Math.sin(a) * 0.2, y, z + Math.cos(a) * 0.2, Math.sin(a) * w, up * (0.55 + rnd() * 0.6), Math.cos(a) * w, size * (0.55 + rnd() * 0.8), life, heat); } }
  flyBits(dt) {
    const T = this.bits, D = T.D, st = this.o.stone, c = [0, 0, 0], e = [1, 0.34, 0.05]; for (let i = 0; i < T.n;) {
      const o = i * 19, age = D[o + 13] += dt, life = D[o + 14]; if (age >= life || D[o + 1] < -5) { T.kill(i); continue; } i++;
      if (D[o + 17] >= 0) { D[o + 4] -= 19 * dt; for (let k = 0; k < 3; k++) { D[o + k] += D[o + 3 + k] * dt; D[o + 6 + k] += D[o + 9 + k] * dt; }
        const lie = 0.09 * D[o + 12] + 0.02; if (D[o + 1] < lie && D[o + 4] < 0 && this.o.onFloor(D[o], D[o + 2])) { D[o + 1] = lie; if (--D[o + 17] < 0 || D[o + 4] > -1.4) { D[o + 17] = -1; /* flat on the floor */ const w = D[o + 15]; if (w === 1 || w === 2) { D[o + 6] = (h1(o) - 0.5) * 0.3; D[o + 8] = (h1(o + 1) - 0.5) * 0.3; } else if (w === 3 || w === 4) { D[o + 6] = w === 3 ? 1.57 : 1.5; D[o + 8] = 0; } } else { D[o + 4] *= -0.34; D[o + 3] *= 0.55; D[o + 5] *= 0.55; for (let k = 9; k < 12; k++) D[o + k] *= 0.5; } } }
      const w = D[o + 15], left = life - age, k = left < 0.35 ? left / 0.35 : 1, s = D[o + 12] * (0.4 + 0.6 * k), t = D[o + 18], hot = D[o + 16] * Math.max(0, 1 - age / 0.9); if (w < 3) { c[0] = st[0] * t; c[1] = st[1] * t; c[2] = st[2] * t; } else c[0] = c[1] = c[2] = 0.92 * t; if (hot > 0) { const q = hot * hot, m = 1 - 0.55 * hot; c[0] = c[0] * m + 0.62 * q + 0.10 * hot; c[1] = c[1] * m + 0.17 * q; c[2] = c[2] * m + 0.02 * q; }
      this.put(BITS[w], D[o], D[o + 1] - (1 - k) * 0.12, D[o + 2], D[o + 6], D[o + 7], D[o + 8], s, c, 0.35 + 0.65 * k, e, hot > 0.02 ? 0.3 + hot * 1.4 : 0.1); }
  }

  // ---------- the dead ----------
  rise(x, z, a, late, dur, size, which, out) { if (!this.o.onFloor(x, z)) return; const T = this.dead, o = T.add(), D = T.D; D[o] = x; D[o + 1] = z; D[o + 2] = a; D[o + 3] = -late; D[o + 4] = dur; D[o + 5] = size; D[o + 6] = which; D[o + 7] = out; D[o + 8] = this.o.rnd() * 60; }
  /** Grave Tide: rank after rank breaks out of the floor and throws itself outwards while the front rolls over the stones. back: the wave comes home. dur: how long the front needs to r. */
  tide({ x, z, r = 11, dur = 0.75, back = false }) {
    const { rnd, few } = this.o; for (const [q, n, arms] of [[1.5, 6, 0], [3.1, 10, 1], [4.9, 14, 1], [6.8, 18, 2], [8.7, 21, 2], [10.4, 23, 3]]) { const rr = q * r / 11, m = Math.round(n * (0.35 + 0.65 * few)), t = back ? dur * (1 - rr / r) : dur * rr / r - 0.09, a0 = rnd() * TAU;
      for (let i = 0; i < m; i++) { const a = a0 + (i + (rnd() - 0.5) * 0.7) / m * TAU, d = rr + (rnd() - 0.5) * 0.9, arm = i % 4 < arms, face = back ? a + Math.PI : a; this.rise(x + Math.sin(a) * d, z + Math.cos(a) * d, face + (rnd() - 0.5) * 0.5, Math.max(0, t + (rnd() - 0.5) * 0.05), 0.5 + rnd() * 0.16, (arm ? 1.25 : 1.12) * (0.9 + rnd() * 0.3), arm ? 2 : rnd() < 0.5 ? 0 : 1, arm ? 0.5 : 1.5); } }
  }
  /** Someone is called up here: the stone breaks, hands come first. */
  hands({ x, z, n = 3, r = 0.42, s = 1 }) { const { rnd } = this.o, a0 = rnd() * TAU; for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU + rnd() * 0.6; this.rise(x + Math.sin(a) * r, z + Math.cos(a) * r, a + (rnd() - 0.5), i * 0.05, 0.5 + rnd() * 0.12, s * (0.9 + rnd() * 0.25), 2, 0.05); } }
  walkDead(dt) {
    const T = this.dead, D = T.D, { few } = this.o; for (let i = 0; i < T.n;) {
      const o = i * 9, was = D[o + 3], t = D[o + 3] = was + dt; if (t < 0) { i++; continue; } const f = t / D[o + 4]; if (f >= 1) { T.kill(i); continue; } i++;
      const x = D[o], z = D[o + 1], a = D[o + 2], s = D[o + 5], w = D[o + 6], sd = D[o + 8]; if (was <= 0) { this.o.heave(x, z, a, s); if (sd % 1 < 0.6 * few) this.o.dust(x, z, a, 1.6, 0.55 * s); for (let j = 0; j < 3 * few; j++) this.o.chip(x, 0.15, z, Math.sin(a + j * 2) * 2, 2.5 + (sd * 7 + j) % 2, Math.cos(a + j * 2) * 2); }
      const q = Math.min(1, t / 0.12), up = q * (1 + 0.55 * (1 - q) * q * 2), go = ease((t - 0.03) / 0.28), down = ease((f - 0.6) / 0.4), d = D[o + 7] * go, lx = Math.sin(a), lz = Math.cos(a), sway = Math.sin(sd + t * 17) * 0.09, there = 1 - 0.7 * down;
      if (w > 1.5) this.put('arm', x + lx * d, -0.62 * s * (1 - up) - 0.7 * s * down, z + lz * d, 0.15 + sway + go * 0.25, a + sway * 2, sway, s, DEADC, there, SOUL, 0.75);
      else this.put(w > 0.5 ? 'dead2' : 'dead1', x + lx * d, -1.25 * s * (1 - up) - 0.95 * s * down + 0.10 * Math.sin(go * Math.PI) * s, z + lz * d, -0.42 + 0.86 * go + 0.25 * down, a + sway, sway * 0.7, s, DEADC, there, SOUL, 0.95); }
  }

  // ---------- arrows that stay ----------
  /** An arrow has ended. host: {root, on()} of the monster it struck, on() = still standing, or null. hit false = it flies on and drops into the floor. */
  stick(x, y, z, vx, vy, vz, s, host, hit) {
    const A = this.arrows, o = A[this.an = (this.an + 1) % A.length], v = Math.hypot(vx, vy, vz) || 1; o.live = true; o.t = 0; o.s = s; o.a = Math.atan2(vx, vz); o.p = -Math.atan2(vy, Math.hypot(vx, vz)); o.host = null; o.fly = !hit; o.life = hit ? 1.5 : 2.4; const r = this.o.rnd;
    if (hit) { const b = host ? 0.30 : -0.10; o.x = x + vx / v * b; o.y = y + vy / v * b + (r() - 0.5) * 0.3; o.z = z + vz / v * b; o.p += (r() - 0.5) * 0.3; if (host) { const R = host.root, p = R.position, c = Math.cos(-R.rotation.y), n = Math.sin(-R.rotation.y), dx = o.x - p.x, dz = o.z - p.z, k = Math.min(1, 0.42 / (Math.hypot(dx, dz) || 1)); o.host = host; o.ha = R.rotation.y; o.wx = o.x; o.wy = o.y; o.wz = o.z; o.hx = (dx * c + dz * n) * k; o.hz = (-dx * n + dz * c) * k; o.hy = o.y - p.y; } }
    else { o.x = x; o.y = y; o.z = z; const k = 0.35 + r() * 0.4; o.vx = vx * k; o.vz = vz * k; o.vy = -2 - r() * 4; }
  }
  drawArrows(dt) {
    for (const o of this.arrows) { if (!o.live) continue; o.t += dt; let x = o.x, y = o.y, z = o.z, a = o.a, p = o.p, k = 1;
      if (o.fly) { o.vy -= 26 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.p = p = Math.atan2(-o.vy, Math.hypot(o.vx, o.vz)); x = o.x; y = o.y; z = o.z; if (!this.o.onFloor(x, z)) { if (o.t > 0.8 || y < -4) o.live = false; } else if (y < 0.26 * o.s) { o.y = y = 0.26 * o.s; o.fly = false; o.t = 0; o.p = p = Math.max(0.55, Math.min(1.15, p)); this.o.chip(x, 0.08, z, -o.vx * 0.1, 2.2, -o.vz * 0.1); } }
      else { if (o.host) { const h = o.host.root; if (!o.host.on() || !h.visible) { /* he fell: so do they */ o.x = o.wx; o.y = o.wy; o.z = o.wz; o.host = null; o.fly = true; o.vx = o.vz = 0; o.vy = 0; o.life = 1; x = o.x; y = o.y; z = o.z; } else { const d = h.rotation.y, c = Math.cos(d), n = Math.sin(d); x = o.wx = h.position.x + o.hx * c + o.hz * n; z = o.wz = h.position.z - o.hx * n + o.hz * c; y = o.wy = h.position.y + o.hy; a = o.a + d - o.ha; } } const q = Math.exp(-o.t * 13) * Math.sin(o.t * 75) * 0.16; p += q; const left = o.life - o.t; if (left <= 0) { o.live = false; o.host = null; continue; } if (left < 0.25) k = left / 0.25; }
      this.put('arrow', x, y, z, p, a, o.s * 7, o.s * (0.5 + 0.5 * k), ONE, k, ONE, 0.2); }
  }

  // ---------- coins ----------
  /** A spill of n coins thrown from x0,z0 to x,z. end(to): picked up by whoever stands at to ({x, z}). */
  coins({ x, z, x0 = x, z0 = z, n = 6 }) { let s = null; for (const p of this.piles) if (!p.live) { s = p; break; } if (!s) return { end() {} }; s.live = true; s.t = 0; s.out = -1; s.n = Math.max(1, Math.min(24, Math.round(n))); s.x = x; s.z = z; s.x0 = x0; s.z0 = z0; s.seed = this.o.rnd() * 90; const g = ++s.gen; return { end(to) { if (s.gen === g && s.out < 0) { s.out = 0; s.to = to || null; } } }; }
  drawCoins(dt, spark) {
    for (const s of this.piles) { if (!s.live) continue; s.t += dt; if (s.out >= 0 && (s.out += dt) > 0.24) { s.live = false; s.to = null; continue; } const R = 0.10 + 0.062 * Math.sqrt(s.n), e = s.out >= 0 ? s.out / 0.24 : 0;
      for (let i = 0; i < s.n; i++) { const h = h1(i + s.seed), g = h1(i * 1.7 + s.seed + 9), rr = R * Math.sqrt((i + 0.5) / s.n) * (0.8 + 0.4 * h) * 1.35, an = i * 2.39996 + s.seed, up = rr < R * 0.62 && s.n > 4 ? (i % 3) * 0.032 : 0, t = Math.min(1, Math.max(0, (s.t - g * 0.10) / (0.36 + 0.14 * h))), b = t < 1 ? 0 : Math.min(1, (s.t - 0.36 - 0.14 * h - g * 0.1) / 0.16), hop = Math.sin(t * Math.PI) * (0.9 + 0.7 * h) + (b > 0 && b < 1 ? Math.sin(b * Math.PI) * 0.12 : 0), tl = (h - 0.5) * (up || rr > R ? 0.55 : 0.2), k = t < 1 ? 1 : 1 - b;
        let x = s.x0 + (s.x + Math.sin(an) * rr - s.x0) * t, z = s.z0 + (s.z + Math.cos(an) * rr - s.z0) * t, y = 0.03 + up + hop + (1 - t) * 0.5, sc = 0.98; if (e) { const q = Math.min(1, Math.max(0, e * 1.35 - g * 0.35)); if (s.to) { x += (s.to.x - x) * q * q; z += (s.to.z - z) * q * q; } y += Math.sin(q * Math.PI * 0.8) * 1.0; sc *= 1 - 0.75 * q * q; if (q >= 1) continue; }
        this.put('coin', x, y, z, tl + k * (s.t * (11 + 9 * h) + i), an + g * 6, tl * 0.7 + k * g * 3, sc, ONE, 1, ONE, 0.16); }
      if (s.out < 0 && s.t > 0.8 && h1(Math.floor(this.now * 1.3) + s.seed) < 0.16) { const f = (this.now * 1.3) % 1; if (f < 0.25) { const i = Math.floor(h1(s.seed + Math.floor(this.now)) * s.n), an = i * 2.39996 + s.seed, rr = R * Math.sqrt((i + 0.5) / s.n) * 1.2; spark(s.x + Math.sin(an) * rr, 0.08, s.z + Math.cos(an) * rr, Math.sin(f * 4 * Math.PI)); } } }
  }
  begin() { this.set?.begin(); for (const l of this.layers) l.begin(); }
  update(dt, now, spark) { this.now = now; this.flyBits(dt); this.walkDead(dt); this.drawArrows(dt); this.drawCoins(dt, spark); }
  end() { this.set?.end(); for (const l of this.layers) l.end(); }
  clear() { this.bits.n = this.dead.n = 0; for (const a of this.arrows) { a.live = false; a.host = null; } for (const p of this.piles) { p.live = false; p.to = null; } }
  dispose() { this.set?.dispose(); for (const l of this.layers) l.dispose(); }
}
