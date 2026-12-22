// The room you stand in: one reverb per place, worked out in code. First the echoes off real walls (mirror rooms, from the size of the place), then a tail whose highs die sooner than its lows.
import { seeded } from './kit.js';
// size: width, depth, height in metres (height 0 = open sky). soft: how much every wall swallows. rt: seconds until lows / middle / highs are gone. gap: when the tail starts. wet: how much of it you hear
export const PLACES = {
  town: { size: [26, 34, 0], soft: 0.55, rt: [0.8, 0.65, 0.35], gap: 0.03, wet: 0.13 }, // a square between houses
  crypt: { size: [10, 13, 5], soft: 0.32, rt: [1.5, 1.3, 0.55], gap: 0.012, wet: 0.3 }, // low stone vaults
  hell: { size: [24, 30, 13], soft: 0.42, rt: [2.5, 1.6, 0.45], gap: 0.03, wet: 0.3 }, // a cavern, the hot air eats the highs
  abyss: { size: [38, 44, 28], soft: 0.25, rt: [3.4, 3.1, 1.5], gap: 0.055, wet: 0.36 }, // very big, very cold
  blight: { size: [14, 17, 7], soft: 0.65, rt: [1.0, 0.7, 0.22], gap: 0.012, wet: 0.22 }, // moss and roots on every wall
  dread: { size: [30, 30, 38], soft: 0.28, rt: [3.8, 2.6, 0.7], gap: 0.045, wet: 0.36 },
};
/** Left and right samples of a place's echo. Pure numbers, about 10 ms of work per second of tail. */
export function makeEcho(name, rate, most = 4) {
  const P = PLACES[name] || PLACES.crypt, r = seeded('echo ' + name), secs = Math.min(most, Math.max(...P.rt) * 0.85 + P.gap), L = Math.ceil(secs * rate), out = [new Float32Array(L), new Float32Array(L)], [W, D, H] = P.size;
  const src = [W * 0.5 + 0.8, D * 0.42 + 1.1, 1.2], ear = [W * 0.5, D * 0.42, 1.7], N = 3; // the hero is a little off the middle
  for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) for (let q = H ? -2 : 0; q <= (H ? 2 : 1); q++) { // mirrored copies of the room
    const n = Math.abs(i) + Math.abs(j) + Math.abs(q); if (!n || n > 4) continue; const x = (i % 2 ? (i + 1) * W - src[0] : i * W + src[0]) - ear[0], y = (j % 2 ? (j + 1) * D - src[1] : j * D + src[1]) - ear[1], z = (H ? (q % 2 ? (q + 1) * H - src[2] : q * H + src[2]) : q ? -src[2] : src[2]) - ear[2], d = Math.hypot(x, y, z); if (d < 1.5) continue;
    const g = Math.pow(1 - P.soft, n) / d * (r() < 0.5 ? -1 : 1) * 2.4, side = x / d; for (let c = 0; c < 2; c++) { const at = (d / 343 + (c ? -side : side) * 0.0003) * rate | 0, a = g * (1 + (c ? side : -side) * 0.45), w = 2 + n * 2; for (let k = 0; k < w; k++) if (at + k < L) out[c][at + k] += a / w * (k < w / 2 ? 1 : 0.6); } // each bounce blurs a little
  }
  const e0 = out.reduce((s, b) => { for (const v of b) s += v * v; return s; }, 0), tail = [new Float32Array(L), new Float32Array(L)], G = Math.floor(P.gap * rate), k = P.rt.map((t) => Math.exp(-6.91 / (t * rate))), cl = 1 - Math.exp(-2 * Math.PI * 260 / rate), ch = 1 - Math.exp(-2 * Math.PI * 2600 / rate); let e1 = 0;
  for (let c = 0; c < 2; c++) { let lo = 0, md = 0, gl = 1, gm = 1, gh = 1; const b = tail[c]; for (let i = G; i < L; i++) { const w = r() * 2 - 1; lo += (w - lo) * cl; md += (w - md) * ch; const v = (lo * 2.4 * gl + (md - lo) * 1.15 * gm + (w - md) * 0.62 * gh) * Math.min(1, (i - G) / (rate * 0.02)) * Math.min(1, (L - i) / (rate * 0.05)); gl *= k[0]; gm *= k[1]; gh *= k[2]; b[i] = v; e1 += v * v; } }
  const a = Math.sqrt(0.34 / (e0 || 1)), t = Math.sqrt(0.66 / (e1 || 1)); for (let c = 0; c < 2; c++) for (let i = 0; i < L; i++) out[c][i] = (out[c][i] * a + tail[c][i] * t) * 0.9; return out; // a third echoes, two thirds tail, the same strength for every place
}
/** The live room: feed .input, change place with .set(name). Two convolvers only while one place fades into the next. */
export function createSpace(ctx, dest, { most = 4 } = {}) {
  const input = ctx.createGain(), cut = ctx.createBiquadFilter(); cut.type = 'highpass'; cut.frequency.value = 130; input.connect(cut); let now = null, name = null; // keep the deepest lows dry: no mud
  return { input, get name() { return name; }, get wet() { return (PLACES[name] || PLACES.crypt).wet; },
    set(place) { if (place === name || !PLACES[place]) return; name = place; const E = makeEcho(place, ctx.sampleRate, most), b = ctx.createBuffer(2, E[0].length, ctx.sampleRate); b.copyToChannel(E[0], 0); b.copyToChannel(E[1], 1); const c = ctx.createConvolver(), g = ctx.createGain(), t = ctx.currentTime; c.normalize = false; c.buffer = b; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.6); cut.connect(c); c.connect(g); g.connect(dest);
      if (now) { const old = now; old.g.gain.cancelScheduledValues(t); old.g.gain.setTargetAtTime(0, t, 0.25); setTimeout(() => { cut.disconnect(old.c); old.c.disconnect(); old.g.disconnect(); }, 2500); } now = { c, g }; } };
}
