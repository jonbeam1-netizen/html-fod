// The air of a place: one long recorded bed (fire, wind, drips) that never lines up with itself, and now and then something far away.
import { loadSet, take, forget } from './samples.js';
import { RATE } from './kit.js';
// far: noises for this place, every: about how many seconds between them
const AIR = { town: { lv: 0.16, far: ['far_hammer', 'far_wood'], every: 26 }, crypt: { lv: 0.145, far: ['far_stone', 'far_door', 'far_chain'], every: 24 }, hell: { lv: 0.19, far: ['far_chain', 'far_stone', 'far_hammer'], every: 22 }, abyss: { lv: 0.11, far: ['far_ice', 'far_stone'], every: 26 }, blight: { lv: 0.12, far: ['far_wood'], every: 22 }, dread: { lv: 0.13, far: ['far_door', 'far_chain', 'far_ice'], every: 24 } };
export function createBed(ctx, dest, rnd = Math.random) {
  const out = ctx.createGain(), thin = ctx.createBiquadFilter(); thin.type = 'lowshelf'; thin.frequency.value = 230; thin.gain.value = -8; thin.connect(out); out.connect(dest); // the lows belong to the blows
  const kept = new Map(); let now = null, want = null, next = 0, open = false;
  function stop(b, tc = 0.9) { const t = ctx.currentTime; b.g.gain.cancelScheduledValues(t); b.g.gain.setTargetAtTime(0, t, tc); for (const s of b.src) s.stop(t + tc * 6); b.src[0].onended = () => b.g.disconnect(); }
  async function get(place) {
    if (kept.has(place)) return kept.get(place); const set = 'bed_' + place; if (!(await loadSet(set))) return null; if (kept.has(place)) return kept.get(place); const q = take('bed_' + place, 0); if (!q) return null;
    const b = ctx.createBuffer(1, q.data.length, RATE); b.copyToChannel(q.data, 0); const e = { b, g: q.g }; forget(set); kept.set(place, e); for (const k of [...kept.keys()]) if (kept.size > 2 && k !== place && k !== want) kept.delete(k); return e;
  }
  async function go() {
    const place = want; if (!open || !place || (now && now.place === place)) return; const e = await get(place); if (!e || want !== place || (now && now.place === place)) return; if (now) stop(now);
    const g = ctx.createGain(), t = ctx.currentTime, src = []; for (const [rate, pan] of [[1, -0.6], [0.94, 0.6]]) { const s = ctx.createBufferSource(); s.buffer = e.b; s.loop = true; s.playbackRate.value = rate; if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; s.connect(p); p.connect(g); } else s.connect(g); s.start(t, rnd() * e.b.duration); src.push(s); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(AIR[place].lv * e.g * 0.7, t + 2.5); g.connect(thin); now = { place, g, src }; next = t + 8;
  }
  return {
    get place() { return now && now.place; }, bytes: () => [...kept.values()].reduce((s, e) => s + e.b.length * 4, 0),
    set(place) { if (AIR[place]) { want = place; return go(); } }, /** from now on beds may be fetched */ start() { open = true; return go(); },
    /** quieter in a fight; play(name, x, z) for the far noises, only when it is calm */
    tick(heat, x, z, play) { out.gain.setTargetAtTime(1 - 0.5 * heat, ctx.currentTime, 0.8); if (!now) return; const t = ctx.currentTime, A = AIR[now.place]; if (t < next) return; next = t + A.every * (0.6 + rnd() * 0.9); if (heat > 0.25) return; const a = rnd() * 6.283, d = 13 + rnd() * 6; play(A.far[Math.floor(rnd() * A.far.length)], { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d }); },
  };
}
