// The recorded takes: real knocks, tears, growls and falls (all CC0, see CREDITS.md), one small mp3 per set in assets/audio/.
// They are only ingredients: the kitchen (kit.js) mixes them with the made-in-code parts into finished sounds, so a fight costs no extra voices and no decoding.
// A set that does not arrive or does not decode is simply not there, and the made-in-code sound stays. Packed by tools/pack-audio.py.
import { RATE, seeded } from './kit.js';
const HOME = new URL('../../assets/audio/', import.meta.url), sets = new Map(), where = new Map(); // where: group -> set
export const got = { bytes: 0, secs: 0, failed: [] };
/** Fetch and decode one set in the background. Resolves to true or false, never throws; asking twice is free. */
export function loadSet(name) {
  let s = sets.get(name); if (!s) { s = { name, data: null, takes: null, users: 0 }; sets.set(name, s); s.ready = fetchSet(s).then(() => true, (e) => { got.failed.push(name); console.warn('recorded sounds not loaded:', name, e && e.message); return false; }); } return s.ready;
}
async function fetchSet(s) {
  const get = async (f) => { const r = await fetch(new URL(f, HOME), { priority: 'low' }); if (!r.ok) throw new Error(f + ' ' + r.status); return r; };
  const [info, raw] = await Promise.all([get(s.name + '.json').then((r) => r.json()), get(s.name + '.mp3').then((r) => r.arrayBuffer())]); got.bytes += raw.byteLength;
  const ctx = new OfflineAudioContext(1, 1, RATE), b = await new Promise((ok, no) => { const p = ctx.decodeAudioData(raw, ok, no); if (p && p.then) p.then(ok, no); }), d = b.getChannelData(0); // decoded off the page's thread, straight to our own rate
  let m = 0, top = 0; for (let i = 0, n = Math.min(d.length, info.mark + 4800); i < n; i++) { const a = Math.abs(d[i]); if (a > top) { top = a; m = i; } } // the mark: every decoder adds its own little delay
  if (top < 0.2) throw new Error('no mark in ' + s.name); s.data = new Int16Array(d.length); for (let i = 0; i < d.length; i++) s.data[i] = Math.max(-1, Math.min(1, d[i])) * 32767; s.mark = m; s.takes = info.takes; got.secs += b.duration; for (const g in info.takes) where.set(g === 'bed' ? s.name : g, s); if (info.takes.bed) info.takes[s.name] = info.takes.bed;
}
export const hasSet = (name) => !!sets.get(name)?.data;
export const takesOf = (group) => where.get(group)?.takes[group].length || 0;
export const rootOf = (group, i) => where.get(group)?.takes[group][i]?.[3];
/** One take as {data, g, root}: g makes every take equally loud (-20 dB to an ear); i wraps round. */
export function take(group, i) { const s = where.get(group); if (!s || !s.data) return null; const l = s.takes[group], q = l[((i % l.length) + l.length) % l.length]; const a = s.mark + q[0], data = new Float32Array(Math.min(q[1], s.data.length - a)); for (let j = 0; j < data.length; j++) data[j] = s.data[a + j] / 32767; return { data, g: q[2], root: q[3] }; }
const decks = new Map();
/** A fixed shuffled order per sound, so its versions get different takes as long as there are enough. */
export function dealt(group, who, i) { const n = takesOf(group); if (!n) return 0; const key = group + '|' + who + '|' + n; let d = decks.get(key); if (!d) { const r = seeded(key); d = Array.from({ length: n }, (_, q) => q); for (let q = n - 1; q > 0; q--) { const w = Math.floor(r() * (q + 1)); [d[q], d[w]] = [d[w], d[q]]; } decks.set(key, d); } return d[i % n]; }
/** Everything that needed the set is cooked: give the memory back. */
export function dropSet(name) { const s = sets.get(name); if (s) { s.data = null; s.spent = true; } }
/** Like dropSet, but asking for it later fetches it again. */
export function forget(name) { dropSet(name); sets.delete(name); }
export const heldBytes = () => { let b = 0; for (const s of sets.values()) if (s.data) b += s.data.length * 2; return b; };
