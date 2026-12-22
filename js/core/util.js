// Small shared helpers. No three.js, no DOM.
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
export const easeOut = (t) => 1 - Math.pow(1 - clamp01(t), 3);
export const easeIn = (t) => Math.pow(clamp01(t), 3);
/** Frame-rate independent ease: move a toward b. rate is about 1/seconds. */
export const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
export const wrapA = (a) => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
export const angDiff = (a, b) => wrapA(b - a);
export const dampA = (a, b, rate, dt) => a + angDiff(a, b) * (1 - Math.exp(-rate * dt));
export const dist = (ax, az, bx, bz) => Math.hypot(bx - ax, bz - az);
export const dist2 = (ax, az, bx, bz) => (bx - ax) * (bx - ax) + (bz - az) * (bz - az);
/** Facing angle a: 0 looks along +z (towards the camera), direction = (sin a, cos a). */
export const dirX = (a) => Math.sin(a);
export const dirZ = (a) => Math.cos(a);
export const angTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);

/** 9,480 · 12.4k · 3.1m · 8.8b · 2.0t, then aa, ab ... for the endless part. */
export const short = (n) => { n = Math.round(n || 0); if (Math.abs(n) < 1e4) return n.toLocaleString('en-US'); let k = 0; while (Math.abs(n) >= 999.5 && k < 700) { n /= 1000; k++; } const u = k < 5 ? ['', 'k', 'm', 'b', 't'][k] : String.fromCharCode(97 + Math.floor((k - 5) / 26), 97 + (k - 5) % 26); return (Math.abs(n) < 99.95 ? n.toFixed(1) : Math.round(n)) + u; };

/** Seeded random numbers (mulberry32): same seed, same dungeon on every PC. */
export function makeRng(seed) {
  let s = seed >>> 0;
  const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (a, b) => a + r() * (b - a);
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.chance = (p) => r() < p;
  r.shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
  /** entries: [[item, weight], ...] */
  r.weighted = (entries) => { let t = 0; for (const e of entries) t += e[1]; let v = r() * t; for (const e of entries) { v -= e[1]; if (v <= 0) return e[0]; } return entries[entries.length - 1][0]; };
  return r;
}
export function hashSeed(...parts) { let h = 2166136261; const s = parts.join('|'); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/** Tiny event hub. */
export class Emitter {
  constructor() { this.m = new Map(); }
  on(t, fn) { if (!this.m.has(t)) this.m.set(t, new Set()); this.m.get(t).add(fn); return () => this.m.get(t).delete(fn); }
  emit(t, ...a) { const s = this.m.get(t); if (s) for (const fn of [...s]) { try { fn(...a); } catch (e) { console.error('event ' + t, e); } } }
}
