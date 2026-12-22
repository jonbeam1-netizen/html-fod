// The music: a small band that makes itself up as it goes, one set of habits per theme. Nothing is written out, so nothing loops and nothing is quoted.
// Three layers per theme: bed (always there), calm (rare lonely events), fight (drums and drive, faded in by intensity).
import { INST } from './instruments.js';
import { cook } from './kit.js';
import { BAND } from './rec-band.js';
import { loadSet, hasSet, dropSet } from './samples.js';
import { PARTS } from './mixer.js';
const AEOLIAN = [0, 2, 3, 5, 7, 8, 10], PHRYG = [0, 1, 3, 5, 7, 8, 10], PHRDOM = [0, 1, 4, 5, 7, 8, 10], LOCR = [0, 1, 3, 5, 6, 8, 10], HARMIN = [0, 2, 3, 5, 7, 8, 11];
const deg = (scale, d) => scale[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);

/** A driving figure on the scale: made fresh every few bars, anchored on the root, with holes to breathe. */
function figure(p, len, reach, fill) { const a = []; let d = 0; for (let i = 0; i < len; i++) { if (i % 4 === 0) d = p.ch(0.65) ? 0 : p.pick([1, 4]); else if (p.ch(0.6)) d += p.pick([-1, 1, 1, 2]); d = Math.max(-2, Math.min(reach, d)); a.push(i % 4 === 0 || p.ch(fill) ? d : null); } return a; }
/** A drum bar: always the given pillars, plus a few chance hits. */
function drums(p, len, pillars, chance) { const a = new Array(len).fill(0); for (const [i, v] of pillars) a[i] = v; for (let i = 0; i < len; i++) if (!a[i] && p.ch(chance)) a[i] = p.r(0.25, 0.5); return a; }
/** Now and then, never on a clock: true about every `secs` seconds, never sooner than `least`. */
function rare(p, key, t, secs, least = secs * 0.45) { const s = p.s; if (s[key] == null) s[key] = t + p.r(0.15, 0.6) * secs; if (t < s[key]) return false; s[key] = t + least + p.r(0, 2) * (secs - least); return true; }

const T = {
  town: { // tired, warm: a gut-string tune by the fire that forgets itself and starts again
    beds: [['town_a', 0.75], ['town_b', 0.55]], use: ['lute', 'fiddle', 'frame', 'bell'], step: 60 / 66 / 2, bar: 6, vol: 1,
    tick(p, i, bar, t) {
      const s = p.s, root = 50, sc = AEOLIAN;
      if (i === 0 && bar % 4 === 0) { s.chords = p.pick([[0, 5, 3, 4], [0, 2, 5, 4], [0, 6, 5, 0], [0, 3, 0, 4], [5, 6, 0, 0]]); s.sing = bar > 0 && !s.sung && p.ch(0.8); s.sung = s.sing; s.thin = !s.sing && p.ch(0.35); if (s.sing) { const beat = p.pick([[3, 1, 2], [2, 1, 3], [3, 3], [1, 2, 3], [2, 2, 2]]), end = p.pick([[6], [3, 3], [4, 2]]), alt = p.pick([[3, 1, 1, 1], [2, 1, 2, 1], [3, 2, 1]]); s.rh = [beat, alt, beat, end]; s.at = p.pick([7, 9, 11]); s.line = {}; let step = 0, d = s.at; s.rh.forEach((r, b) => { const c = s.chords[b]; r.forEach((n, j) => { if (j === 0) { let best = d, bd = 99; for (const q of [0, 2, 4]) for (const o of [0, 7, 14]) { const x = c % 7 + q + o, z = Math.abs(x - d) + (x === d ? 1.5 : 0); if (x > 5 && x < 15 && z < bd) { bd = z; best = x; } } d = best; } else d += p.pick([-1, -1, 1, 1, -2, 2]); d = Math.max(5, Math.min(14, d)); if (b === 3 && j === r.length - 1) d = c % 7 + p.pick([0, 0, 2]) + (c % 7 > 3 ? 0 : 7); /* comes to rest on the chord */ s.line[step] = d; step += n; }); }); } }
      const c = s.chords[bar % 4]; const arp = [0, 4, 7, 9, 7, 4][i];
      if (!s.thin ? (i === 0 || p.ch(i % 2 ? 0.28 : 0.72)) : (i === 0 && p.ch(0.75))) p.n('bed', 'lute', root - 12 + deg(sc, c + arp), t + p.r(0, 0.02), (i === 0 ? 0.42 : 0.26) * p.r(0.8, 1.1), -0.25);
      if (s.sing) { const d = s.line[(bar % 4) * 6 + i]; if (d != null) { p.n('bed', 'lute', root + deg(sc, d), t + p.r(0, 0.025), 0.62 * p.r(0.8, 1.05), 0.15); if (p.ch(0.12)) p.n('bed', 'lute', root + deg(sc, d + 1), t - 0.075, 0.25, 0.15); } }
      if (i === 0 && bar % 2 === 0 && p.ch(s.sing ? 0.5 : 0.3)) p.n('bed', 'fiddle', root + deg(sc, c + p.pick([0, 2, 4])), t, 0.4, 0.35);
      if (i === 0 && rare(p, 'bell', t, 55)) p.n('calm', 'bell', 38, t, 0.22, -0.4);
      if (i === 0 || (i === 3 && p.ch(0.5)) || (i === 5 && p.ch(0.3))) p.h('fight', 'frame', t, i ? 0.3 : 0.55);
    } },
  crypt: { // low drones, a bell somewhere far above
    beds: [['crypt_a', 1], ['crypt_b', 0.7]], use: ['bell', 'bow', 'drip', 'moan', 'taiko', 'frame', 'tick', 'spicc'], step: 60 / 104 / 4, bar: 16, vol: 1,
    tick(p, i, bar, t, I) {
      const s = p.s, root = 38, sc = PHRYG;
      if (i % 4 === 0) { if (rare(p, 'bell', t, 26)) { p.n('calm', 'bell', p.pick([38, 38, 45, 39]), t, 0.6, p.r(-0.5, 0.5)); if (p.ch(0.25)) p.n('calm', 'bell', 38, t + 3.4, 0.3, 0.4); } if (rare(p, 'bow', t, 17)) { const d = p.pick([0, 1, 4, 3]); p.n('calm', 'bow', root - 0 + deg(sc, d), t, 0.6, -0.3); if (p.ch(0.45)) p.n('calm', 'bow', root + deg(sc, d === 1 ? 0 : d + p.pick([1, -1])), t + 2.7, 0.5, 0.3); } if (rare(p, 'drip', t, 9)) p.h('calm', 'drip', t, 0.7, p.r(-0.6, 0.6)); if (rare(p, 'moan', t, 48)) p.h('calm', 'moan', t, 0.7, p.r(-0.6, 0.6)); }
      if (I < 0.03) return; if (i === 0 && bar % 4 === 0) { s.k = drums(p, 16, p.pick([[[0, 1], [6, 0.6], [10, 0.8]], [[0, 1], [3, 0.6], [8, 0.8], [11, 0.6]], [[0, 1], [7, 0.7], [12, 0.8]]]), 0.02); s.f = drums(p, 16, [[4, 0.8], [12, 0.8]], 0.16); s.o = figure(p, 16, 4, 0.55); s.lift = p.pick([0, 0, 1, -2]); }
      if (!s.k) return; if (s.k[i]) p.h('fight', 'taiko', t, s.k[i] * 0.8); if (s.f[i]) p.h('fight', 'frame', t, s.f[i] * 0.65, 0.25); if (i % 2 === 0 && p.ch(0.6 * I)) p.h('fight', 'tick', t, 0.45, -0.4); const o = s.o[i]; if (o != null && (I > 0.55 || i % 4 === 0)) p.n('fight', 'spicc', root + deg(sc, o + (bar % 4 === 3 ? s.lift : 0)), t, i % 4 ? 0.42 : 0.62, -0.15);
    } },
  hell: { // slow drums far below and a growl like horns
    beds: [['hell_a', 1], ['hell_b', 0.8]], use: ['taiko', 'brass', 'iron', 'stab', 'frame', 'spicc', 'moan'], step: 60 / 92 / 4, bar: 16, vol: 0.95,
    tick(p, i, bar, t, I) {
      const s = p.s, root = 28, sc = PHRDOM; if (i === 0 && bar % 2 === 0) s.slow = p.pick([[0, 6], [0, 10], [0], [0, 3], [0, 8, 11]]);
      if (bar % 2 === 0 && s.slow.includes(i)) p.h('calm', 'taiko', t, i ? 0.32 : 0.5); if (i === 0 && rare(p, 'brass', t, 17)) { p.n('calm', 'brass', root + deg(sc, p.pick([0, 0, 1])), t, 0.62, p.r(-0.3, 0.3)); if (p.ch(0.4)) p.n('calm', 'brass', root + 7, t + 1.9, 0.4, 0.3); } if (i === 8 && rare(p, 'iron', t, 21)) p.h('calm', 'iron', t, 0.35, p.r(-0.6, 0.6)); if (i === 4 && rare(p, 'moan', t, 40)) p.h('calm', 'moan', t, 0.6, p.r(-0.6, 0.6));
      if (I < 0.03) return; if (i === 0 && (bar % 4 === 0 || !s.k)) { s.k = drums(p, 16, p.pick([[[0, 1], [3, 0.7], [6, 0.8], [10, 0.9]], [[0, 1], [2, 0.6], [8, 1], [11, 0.7], [14, 0.6]], [[0, 1], [6, 0.9], [8, 0.6], [12, 1]]]), 0.05); s.a = p.pick([[4, 12], [8], [12]]); s.st = p.pick([[0, 6], [0, 10], [0, 3, 6]]); s.o = figure(p, 16, 3, 0.4); }
      if (!s.k) return; if (s.k[i]) p.h('fight', 'taiko', t, s.k[i] * 0.85); if (s.a.includes(i)) p.h('fight', 'iron', t, 0.45, 0.3); if (i % 2 === 0 && p.ch(0.5)) p.h('fight', 'frame', t, 0.4, -0.3); if (bar % 2 === 1 && s.st.includes(i) && I > 0.4) p.n('fight', 'stab', root + 12 + deg(sc, p.pick([0, 0, 1])), t, 0.5); if (s.o[i] != null && I > 0.3) p.n('fight', 'spicc', root + 12 + deg(sc, s.o[i]), t, 0.45, 0.1);
    } },
  abyss: { // glass in a very large, very empty place
    beds: [['abyss_a', 0.95], ['abyss_b', 0.85]], use: ['glass', 'reverse', 'bow', 'taiko', 'tick', 'heart', 'spicc'], step: 60 / 100 / 4, bar: 16, vol: 1,
    tick(p, i, bar, t, I) {
      const s = p.s, root = 57, sc = LOCR; if (i % 2 === 0 && rare(p, 'glass', t, 8.5, 2.5)) { let d = p.pick([4, 7, 8, 9, 11]), at = t; const n = p.pick([1, 2, 2, 3, 4]); for (let q = 0; q < n; q++) { p.n('calm', 'glass', root + deg(sc, d), at, 0.55 * p.r(0.6, 1), p.r(-0.6, 0.6)); d += p.pick([-3, -2, -1, 1, 4]); at += p.steps(p.pick([3, 4, 6, 8])); } }
      if (i === 0 && rare(p, 'rev', t, 27)) p.n('calm', 'reverse', p.pick([57, 58, 51]), t, 0.5, p.r(-0.4, 0.4)); if (i === 8 && rare(p, 'bow', t, 24)) p.n('calm', 'bow', 33 + p.pick([0, 1, 6]), t, 0.5);
      if (I < 0.03) return; if (i === 0 && (bar % 4 === 0 || !s.k)) { s.k = drums(p, 16, p.pick([[[0, 1], [10, 0.8]], [[0, 1], [6, 0.6], [12, 0.8]], [[0, 1], [3, 0.5], [11, 0.8]]]), 0.02); s.o = figure(p, 12, 6, 0.6); s.g = figure(p, 16, 7, 0.3); }
      if (!s.k) return; if (s.k[i]) p.h('fight', 'taiko', t, s.k[i] * 0.75); if (i % 4 === 0) p.h('fight', 'heart', t, i % 8 ? 0.4 : 0.6); const n = (bar * 16 + i) % 12, o = s.o[n]; if (o != null && I > 0.25) p.n('fight', 'spicc', 45 + deg(sc, o), t, 0.42, -0.2); if (s.g[i] != null && i % 2 === 0 && I > 0.5) p.n('fight', 'glass', root + 12 + deg(sc, s.g[i]), t, 0.22, 0.4); if (p.ch(0.3) && i % 2) p.h('fight', 'tick', t, 0.5, 0.5);
    } },
  blight: { // wet wood knocking where there is no wind; seven to the bar
    beds: [['blight_a', 0.95], ['blight_b', 0.8]], use: ['log', 'dullpluck', 'creak', 'drip', 'taiko', 'shake', 'stab', 'bow'], step: 60 / 112 / 4, bar: 14, vol: 1, push: 0.7,
    tick(p, i, bar, t, I) {
      const s = p.s, root = 43, sc = LOCR; if (i % 2 === 0 && rare(p, 'knock', t, 7, 2)) { let at = t; const n = p.pick([1, 2, 3, 3, 5]); for (let q = 0; q < n; q++) { p.h('calm', 'log', at, 0.5 * p.r(0.4, 1), p.r(-0.6, 0.6)); at += p.steps(p.pick([1, 2, 3])) * p.r(0.95, 1.1); } }
      if (i % 2 === 0 && rare(p, 'pluck', t, 9, 3)) { const d = p.pick([0, 1, 4, 3]); p.n('calm', 'dullpluck', root + deg(sc, d), t, 0.6, -0.2, 0.3); if (p.ch(0.5)) p.n('calm', 'dullpluck', root + deg(sc, d - 1), t + p.steps(3), 0.45, -0.1); } if (i === 0 && rare(p, 'creak', t, 19)) p.h('calm', 'creak', t, 0.8, p.r(-0.6, 0.6)); if (i === 4 && rare(p, 'drip', t, 6)) p.h('calm', 'drip', t, 0.8, p.r(-0.7, 0.7)); if (i === 0 && rare(p, 'bow', t, 28)) p.n('calm', 'bow', 31 + p.pick([0, 1, 6]), t, 0.5);
      if (I < 0.03) return; if (i === 0 && (bar % 4 === 0 || !s.k)) { s.k = drums(p, 14, p.pick([[[0, 1], [6, 0.8], [10, 0.7]], [[0, 1], [4, 0.7], [8, 0.8]], [[0, 1], [3, 0.6], [10, 0.9]]]), 0.02); s.l = drums(p, 14, [[2, 0.6], [7, 0.8], [12, 0.7]], 0.28); s.o = figure(p, 14, 4, 0.4); s.v = Array.from({ length: 14 }, () => p.r(0, 5) | 0); }
      if (!s.k) return; if (s.k[i]) p.h('fight', 'taiko', t, s.k[i] * 0.7); if (s.l[i]) p.n('fight', 'log', s.v[i], t, s.l[i] * 0.75, i % 2 ? 0.35 : -0.35); if (i % 2 === 0) p.h('fight', 'shake', t, i % 4 ? 0.4 : 0.65, 0.4); if (s.o[i] != null && I > 0.3) p.n('fight', 'dullpluck', root + deg(sc, s.o[i]), t, 0.6); if (bar % 4 === 3 && (i === 6 || i === 10) && I > 0.6) p.n('fight', 'stab', 31 + p.pick([0, 1]), t, 0.42);
    } },
  dread: { // a heartbeat that is not yours, and voices that nearly agree
    beds: [['dread_a', 1], ['dread_b', 0.9]], use: ['heart', 'choir', 'bell', 'taiko', 'spicc', 'stab', 'reverse'], step: 60 / 100 / 4, bar: 16, vol: 1,
    tick(p, i, bar, t, I) {
      const s = p.s, sc = LOCR; if (i === 0 && bar % 4 === 0) s.still = bar > 0 && p.ch(0.3); const beat = I > 0.5 ? 8 : 16; if (!s.still || I > 0.3) { if (i % beat === 0) p.n('bed', 'heart', 0, t, 0.75); if (i % beat === 3) p.n('bed', 'heart', 1, t, 0.5); }
      if (i === 0 && rare(p, 'choir', t, 13, 6)) { const b = p.pick([48, 49, 51, 55]); for (const [n, at] of [[0, 0], [p.pick([1, 1, 6]), 0.7], [p.pick([7, 6, 13]), 1.5]]) p.n('calm', 'choir', b + n, t + at, 0.45, p.r(-0.6, 0.6)); } if (i === 8 && rare(p, 'bell', t, 37)) p.n('calm', 'bell', p.pick([37, 38]), t, 0.5, p.r(-0.4, 0.4)); if (i === 0 && rare(p, 'rev', t, 31)) p.n('calm', 'reverse', 49, t, 0.5);
      if (I < 0.03) return; if (i === 0 && (bar % 4 === 0 || !s.k)) { s.k = drums(p, 16, p.pick([[[0, 1], [3, 0.7], [8, 0.9], [14, 0.6]], [[0, 1], [6, 0.8], [11, 0.8]], [[0, 1], [4, 0.6], [7, 0.7], [12, 0.9]]]), 0.05); s.o = figure(p, 16, 5, 0.6); s.c = p.pick([0, 1, -1]); }
      if (!s.k) return; if (s.k[i]) p.h('fight', 'taiko', t, s.k[i] * 0.85); if (s.o[i] != null) p.n('fight', 'spicc', 37 + deg(sc, s.o[i]), t, 0.5, 0.15); if (i === 0 && bar % 2 === 0) { p.n('fight', 'choir', 49 + s.c, t, 0.4, -0.4); p.n('fight', 'choir', 56 + s.c, t, 0.35, 0.4); } if (bar % 4 === 3 && (i === 0 || i === 6) && I > 0.6) p.n('fight', 'stab', 37 + s.c, t, 0.5);
    } },
  boss: { // drums that drive, a figure that will not stop. Even at low intensity it moves.
    beds: [['boss_a', 0.9], ['boss_b', 0.6]], use: ['taiko', 'frame', 'spicc', 'stab', 'choir', 'iron', 'brass', 'shake'], step: 60 / 132 / 4, bar: 16, vol: 0.8, calmStays: 1,
    tick(p, i, bar, t, I) {
      const s = p.s, root = 38, sc = HARMIN; if (i === 0 && bar % 8 === 0) { s.k = drums(p, 16, p.pick([[[0, 1], [6, 0.8], [8, 0.9], [11, 0.7]], [[0, 1], [3, 0.8], [6, 0.8], [10, 0.9]], [[0, 1], [4, 0.6], [7, 0.8], [12, 1]]]), 0.05); s.o = figure(p, 16, 4, 0.7); s.o2 = figure(p, 16, 7, 0.75); s.ch = p.pick([[0, 0, 5, 4], [0, 1, 0, 4], [0, 5, 3, 4], [0, 0, 6, 5]]); s.rest = bar > 0 && p.ch(0.35); }
      const c = s.ch[(bar >> 1) % 4], hush = s.rest && bar % 8 < 2, last = bar % 8 === 7;
      if (s.k[i] && !hush) p.h('calm', 'taiko', t, s.k[i] * 0.8); if (last && i >= 10) p.h('calm', 'taiko', t, 0.35 + (i - 10) * 0.08); const o = s.o[i]; if (o != null) p.n('calm', 'spicc', root + deg(sc, c + o) - (c > 3 ? 12 : 0), t, i % 4 ? 0.42 : 0.62, -0.2);
      if (i % 4 === 2) p.h('fight', 'frame', t, 0.6, 0.3); if (i % 2 === 0) p.h('fight', 'shake', t, i % 4 ? 0.45 : 0.7, 0.4); if (i === 4 || i === 12) p.h('fight', 'iron', t, 0.34, -0.35); if (s.o2[i] != null && bar % 8 >= 4) p.n('fight', 'spicc', root + 12 + deg(sc, c + s.o2[i]) - (c > 3 ? 12 : 0), t, 0.42, 0.25);
      if (bar % 2 === 0 && i === 0 && !hush) p.n('fight', 'brass', root - 12 + deg(sc, c) - (c > 3 ? 12 : 0) + (c > 3 ? 12 : 0), t, 0.55); if (bar % 4 === 3 && (i === 0 || i === 3 || i === 6)) p.n('fight', 'stab', root + deg(sc, c), t, 0.5); if (bar % 4 === 0 && i === 0 && bar % 8 >= 4) { p.n('fight', 'choir', root + 12 + deg(sc, c) - (c > 3 ? 12 : 0), t, 0.45, -0.3); p.n('fight', 'choir', root + 12 + deg(sc, c + 2) - (c > 3 ? 12 : 0), t, 0.4, 0.3); }
    } },
};
export const THEMES = Object.keys(T);
const NICK = { title: 'town', mourncross: 'town', pit: 'hell', malgroth: 'boss', hollowking: 'boss', blightelder: 'boss' };

export function createMusic(ctx, dest, kitchen, { rnd = Math.random, keep = 3 } = {}) {
  const bank = new Map(), playing = [], order = [], ready = new Set(); let want = null, target = 0, now = null; const warned = new Set(), stat = { notes: 0, peak: 0, live: 0 }; const canPan = !!ctx.createStereoPanner;
  function need(theme, pri) { // one tape per instrument
    return Promise.all([...T[theme].beds.map((b) => b[0]), ...T[theme].use].map((inst, i) => { let e = bank.get(inst); if (!e) { const d = INST[inst]; bank.set(inst, e = { notes: null }); const p = kitchen.add(inst, pri - i * 0.1, () => make(inst, e)); e.job = p.job; e.p = p; } else e.job.pri = Math.max(e.job.pri, pri); return e.p; }));
  }
  const real = (inst) => hasSet('band') && BAND[inst], pitches = (R) => (R.rr ? R.notes.flatMap((n) => [n, n + 0.01]) : R.notes);
  async function make(inst, e) { const R = real(inst), d = R || INST[inst], list = R ? pitches(R) : d.notes, b = await cook(inst, list, d, d.make, R ? { ...PARTS } : null); e.notes = new Map(list.map((n, q) => [n, b[q]])); e.rec = !!R; e.rr = !!(R && R.rr); }
  /** fetch the real players; what is already in the bank is made again, the rest when a theme needs it */
  async function record() { if (!(await loadSet('band'))) return false; await Promise.all([...bank].filter(([inst, e]) => BAND[inst] && !e.rec).map(([inst, e]) => (e.notes ? Promise.resolve() : e.p).then(() => (e.rec || bank.get(inst) !== e ? 0 : kitchen.add(inst, 20, () => make(inst, e)))))); return true; }
  function tidy() { const hold = new Set(); for (const th of [...order.slice(-keep), ...playing.map((p) => p.name), ...ready]) for (const k of [...T[th].beds.map((b) => b[0]), ...T[th].use]) hold.add(k); for (const [k, e] of [...bank]) if (!hold.has(k) && e.notes) bank.delete(k); }
  function player(name) {
    const th = T[name], bus = ctx.createGain(), L = {}, t0 = ctx.currentTime + 0.12; bus.gain.value = 0; bus.connect(dest); for (const l of ['bed', 'calm', 'fight']) { L[l] = ctx.createGain(); L[l].connect(bus); }
    const p = { name, th, bus, L, s: {}, i: 0, t: t0, I: target, beds: [], over: false, r: (a, b) => a + rnd() * (b - a), ch: (q) => rnd() < q, pick: (a) => a[Math.floor(rnd() * a.length)], steps: (n) => n * th.step,
      n(layer, inst, midi, t, vel, pan = 0) { // the nearest cooked pitch, bent into place
        if (layer === 'fight' && p.I < 0.03) return; const e = bank.get(inst); if (!e || !e.notes || stat.live > 44) return; const aim = midi + (e.rr ? (rnd() < 0.5 ? 0.02 : -0.02) : 0); let best = null; for (const q of e.notes.keys()) if (best == null || Math.abs(q - aim) < Math.abs(best - aim)) best = q; const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = e.notes.get(best); src.playbackRate.value = Math.pow(2, (midi - best) / 12); g.gain.value = vel; src.connect(g);
        if (canPan && Math.abs(pan) > 0.05) { const q = ctx.createStereoPanner(); q.pan.value = pan; g.connect(q); q.connect(L[layer]); } else g.connect(L[layer]); src.start(Math.max(t, ctx.currentTime)); stat.notes++; stat.live++; stat.peak = Math.max(stat.peak, stat.live); src.onended = () => { stat.live--; g.disconnect(); };
      }, h(layer, inst, t, vel, pan = 0) { p.n(layer, inst, p.pick([...(bank.get(inst)?.notes?.keys() || INST[inst].notes)]), t, vel * p.r(0.9, 1.08), pan); } };
    const levels = (t, tc) => { const I = p.I; L.calm.gain.setTargetAtTime(th.calmStays ? 0.62 + 0.38 * I : 1 - 0.55 * I, t, tc); L.fight.gain.setTargetAtTime(Math.pow(I, 0.8) * (th.push ?? 0.85), t, tc); L.bed.gain.setTargetAtTime(1 - 0.2 * I * (name === 'town' ? 0 : 1), t, tc); };
    p.levels = levels; levels(ctx.currentTime, 0.001);
    th.beds.forEach(([b, g], n) => { const e = bank.get(b); if (!e || !e.notes) return; const buf = e.notes.get(0); for (const [rate, pan] of n ? [[1, 0.1]] : [[1, -0.45], [0.996, 0.45]]) { const s = ctx.createBufferSource(), q = ctx.createGain(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; q.gain.value = n ? g : g * 0.7; s.connect(q); if (canPan) { const w = ctx.createStereoPanner(); w.pan.value = pan; q.connect(w); w.connect(L.bed); } else q.connect(L.bed); s.start(ctx.currentTime, rnd() * buf.duration); p.beds.push(s); } });
    bus.gain.setTargetAtTime(th.vol, ctx.currentTime, now ? 1.1 : 0.7); return p;
  }
  function end(p, tc = 1.1) { p.over = true; const t = ctx.currentTime; p.bus.gain.cancelScheduledValues(t); p.bus.gain.setTargetAtTime(0, t, tc); for (const s of p.beds) s.stop(t + tc * 7); p.dead = t + tc * 7; }
  /** write notes up to `ahead` seconds from now. Called on a slow timer; all timing is on the audio clock. */
  function pump(ahead = 0.8) {
    const t = ctx.currentTime; for (let i = playing.length - 1; i >= 0; i--) { const p = playing[i]; if (p.over) { if (t > p.dead) { p.bus.disconnect(); playing.splice(i, 1); tidy(); } } }
    const p = now; if (!p) return; if (p.t < t) { const miss = Math.ceil((t + 0.03 - p.t) / p.th.step); p.t += miss * p.th.step; p.i += miss; } // the page was busy: skip, never pile up
    while (p.t < t + ahead) { const st = p.th.step; p.I += (target - p.I) * (1 - Math.exp(-st / (target > p.I ? 0.9 : 4.5))); if (p.i % 4 === 0) p.levels(p.t, 0.25); const bar = Math.floor(p.i / p.th.bar); if (!p.s.on && p.i % p.th.bar) { p.i++; continue; } p.s.on = 1; p.th.tick(p, p.i % p.th.bar, bar, p.t, p.I); p.i++; p.t += st; }
  }
  return {
    stat, pump, bank, need, record, /** cook a theme ahead of time, so it can start at once */ prepare(theme) { theme = T[theme] ? theme : NICK[theme]; if (theme) { ready.clear(); ready.add(theme); need(theme, 12); } }, get theme() { return want; }, get playing() { return playing.length; }, intensity(v) { target = Math.max(0, Math.min(1, +v || 0)); },
    async set(theme) {
      if (theme && !T[theme]) { const n = NICK[theme]; if (!n && !warned.has(theme)) { warned.add(theme); console.warn('no music called', theme); } theme = n || null; if (!theme) return; } theme = theme || null; if (theme === want) return; want = theme;
      if (!theme) { if (now) { end(now); now = null; } return; } const i = order.indexOf(theme); if (i >= 0) order.splice(i, 1); order.push(theme); await need(theme, 50); if (want !== theme) return; if (now && now.name === theme) return; const old = now; now = player(theme); if (old) end(old); playing.push(now); pump(); tidy();
    },
    bytes() { let b = 0; for (const e of bank.values()) if (e.notes) for (const q of e.notes.values()) b += q.length * 4; return b; },
  };
}
