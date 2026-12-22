// The sound workshop: small tools that build a sound out of filtered noise, ringing bodies, pitch drops and grit,
// render it once in the background (OfflineAudioContext) and hand back a finished, level-matched AudioBuffer.
// Nothing in this file ever reaches the speakers.
export const RATE = 32000; // enough for grim, crunchy sounds (16 kHz top) and a quarter less memory than 44.1k
export function seeded(text) { // small repeatable random, so every PC cooks the same sounds
  let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const buffer = (data, rate = RATE) => { const b = new AudioBuffer({ length: data.length, numberOfChannels: 1, sampleRate: rate }); b.copyToChannel(data, 0); return b; };

// ---- shared raw noise (made once, on first use) ----
let NOISE = null;
function noises() {
  if (NOISE) return NOISE;
  const r = seeded('noise'), L = RATE * 3, w = new Float32Array(L), p = new Float32Array(L), b = new Float32Array(L), g = new Float32Array(L), m = new Float32Array(L), rough = new Float32Array(L);
  let a0 = 0, a1 = 0, a2 = 0, br = 0, gr = 0, s1 = 0, s2 = 0, q1 = 0, q2 = 0;
  for (let i = 0; i < L; i++) {
    const x = r() * 2 - 1; w[i] = x * 0.5;
    a0 = 0.997 * a0 + x * 0.0299; a1 = 0.963 * a1 + x * 0.0750; a2 = 0.57 * a2 + x * 0.1538; p[i] = (a0 + a1 + a2 + x * 0.05) * 1.1; // pink
    br = br * 0.985 + x * 0.06; b[i] = br * 1.6; // brown
    if (r() < 0.014) { const k = r(); gr += (r() < 0.5 ? -1 : 1) * k * k * k * 1.6; } gr *= 0.55; g[i] = gr; // grit: a dry crackle
    s1 += (x - s1) * 0.004; s2 += (s1 - s2) * 0.004; m[i] = s2 * 26; // slow wobble (~20 Hz)
    q1 += (x - q1) * 0.016; q2 += (q1 - q2) * 0.016; rough[i] = q2 * 13; // throat rasp (~80 Hz)
  }
  return (NOISE = { white: buffer(w), pink: buffer(p), brown: buffer(b), grit: buffer(g), wobble: buffer(m), rough: buffer(rough) });
}
const ROOMS = new Map();
function roomIR(rate, secs, bright) { // a stone room: a few early slaps, then a tail that gets darker
  const key = rate + '|' + secs + '|' + bright; if (ROOMS.has(key)) return ROOMS.get(key);
  const r = seeded('room' + key), L = Math.floor(rate * secs), d = new Float32Array(L); let y = 0;
  for (let i = 0; i < L; i++) { const t = i / L, c = bright * Math.pow(1 - t, 2) + 0.03; y += ((r() * 2 - 1) - y) * c; d[i] = y * Math.exp(-5.8 * t) / Math.sqrt(c) * Math.min(1, i / (rate * 0.012)); }
  for (let k = 0; k < 6; k++) { const at = Math.floor(rate * (0.007 + r() * 0.045)); if (at + 8 < L) for (let j = 0; j < 8; j++) d[at + j] += (r() * 2 - 1) * 1.6 * (1 - k / 8); }
  const ir = buffer(d, rate); ROOMS.set(key, ir); return ir;
}
const CURVES = new Map();
function satCurve(drive) { // slightly lopsided, so it growls instead of buzzing
  if (CURVES.has(drive)) return CURVES.get(drive);
  const n = 1025, c = new Float32Array(n), off = Math.tanh(0.12 * drive); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = (Math.tanh((x + 0.12) * drive) - off) / Math.tanh(drive); }
  c[(n - 1) / 2] = 0; CURVES.set(drive, c); return c;
}

const LOUD = { white: 1.9, pink: 1.8, brown: 1.3, grit: 2.4 }; // so g means about the same for every kind of noise
/** The toolkit a recipe gets. Times in seconds from the start of the sound, frequencies in Hz, g = strength. */
export function makeKit(ctx, len, rnd, T0 = 0, rooms = new Map(), who = null) { // T0: where this version starts on the shared tape; who: {name, i, takes, old, raw, wet} for sounds with recorded parts
  const N = noises(), out = ctx.createGain(), end = ctx.createGain(); out.connect(end); end.connect(ctx.destination);
  const P = 1 + (rnd() - 0.5) * 0.13; // every variation is a slightly different size
  const r = (a, b) => a + rnd() * (b - a), wob = (v, by = 0.08) => v * (1 + (rnd() - 0.5) * 2 * by);
  const sweep = (param, t, dur, f, mul = P) => { // number, or a list of stops spread over the time
    if (!Array.isArray(f)) { param.setValueAtTime(f * mul, t); return; }
    param.setValueAtTime(f[0] * mul, t); for (let i = 1; i < f.length; i++) param.exponentialRampToValueAtTime(Math.max(8, f[i] * mul), t + dur * i / (f.length - 1));
  };
  const shape = (param, t, o) => { // hit (fast rise, natural fall) or bell (swell and fade, peak at o.bell); returns the end time
    const g = o.g ?? 1, d = o.d ?? 0.1;
    if (o.bell != null) { const c = new Float32Array(64), pk = o.bell, pw = o.pow ?? 1.6; for (let i = 0; i < 64; i++) { const x = i / 63; c[i] = g * Math.pow(Math.max(0, x < pk ? Math.sin(Math.PI / 2 * x / pk) : Math.cos(Math.PI / 2 * (x - pk) / (1 - pk))), pw); } if (t > 0) param.setValueAtTime(0, 0); param.setValueCurveAtTime(c, t, d); return t + d; }
    const a = o.a ?? 0.0012, h = o.h ?? 0; param.setValueAtTime(0, 0); param.setValueAtTime(0, t); param.linearRampToValueAtTime(g, t + a); if (h) param.setValueAtTime(g, t + a + h); param.setTargetAtTime(0, t + a + h, d / 6.5); return t + a + h + d * 1.2;
  };
  const source = (col, t, stop, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = N[col]; s.loop = true; s.playbackRate.value = rate; s.start(t, rnd() * 2.5); s.stop(stop + 0.01); return s; };
  const filt = (type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q ?? 0.7; return b; };
  const chain = (...n) => { for (let i = 1; i < n.length; i++) n[i - 1].connect(n[i]); return n[n.length - 1]; };
  const flutter = (param, t, stop, depth, kind = 'wobble', rate = 1) => { const g = ctx.createGain(); g.gain.value = depth; chain(source(kind, t, stop, rate), g).connect(param); };
  const k = {
    ctx, out, end, P, r, wob, rnd, filt, chain, flutter, sweep, shape, source, len,
    /** noise: d length, f filter stops, q, type, col, a/h or bell, trem [depth,rate] = uneven, hp/lp extra filters */
    n(o) {
      const t = T0 + (o.t ?? 0), g = ctx.createGain(), stop = shape(g.gain, t, { ...o, g: (o.g ?? 1) * LOUD[o.col || 'white'] }), f = filt(o.type || 'bandpass', 1000, o.q ?? 0.9); sweep(f.frequency, t, (o.a ?? 0) + (o.h ?? 0) + (o.d ?? 0.1), o.f ?? 1000);
      const list = [source(o.col || 'white', t, stop, o.rate ?? r(0.94, 1.06)), f]; if (o.steep) { const f2 = filt(o.type || 'bandpass', 1000, o.q ?? 0.9); sweep(f2.frequency, t, (o.a ?? 0) + (o.h ?? 0) + (o.d ?? 0.1), o.f ?? 1000); list.push(f2); }
      if (o.hp) list.push(filt('highpass', o.hp)); if (o.lp) list.push(filt('lowpass', o.lp));
      if (o.trem) { const m = ctx.createGain(); m.gain.value = 1 - o.trem[0] * 0.5; flutter(m.gain, t, stop, o.trem[0], o.trem[2] || 'wobble', o.trem[1] ?? 1); list.push(m); }
      list.push(g); chain(...list).connect(o.to || out); return k;
    },
    /** tone: f stops over ft of the length, wave, fm [depth Hz, kind, rate] */
    s(o) {
      const t = T0 + (o.t ?? 0), g = ctx.createGain(), stop = shape(g.gain, t, o), x = ctx.createOscillator(); x.type = o.wave || 'sine'; sweep(x.frequency, t, (o.d ?? 0.1) * (o.ft ?? 1) + (o.h ?? 0), o.f, o.exact ? 1 : P);
      if (o.det) x.detune.value = o.det; if (o.fm) flutter(x.frequency, t, stop, o.fm[0], o.fm[1] || 'wobble', o.fm[2] ?? 1);
      x.start(t); x.stop(stop + 0.01); const list = [x]; if (o.lp) { const f = filt('lowpass', 1000, o.q ?? 0.7); sweep(f.frequency, t, (o.d ?? 0.1) + (o.h ?? 0) + (o.a ?? 0), o.lp, 1); list.push(f); } list.push(g); chain(...list).connect(o.to || out); return k;
    },
    /** a struck body: a set of ringing modes. m = [[ratio, strength, ring time], ...] scaled by d; slightly different every time */
    m(o) { for (const [ra, st, de] of o.m) k.s({ t: o.t ?? 0, f: (o.f ?? 1) * ra * (1 + (rnd() - 0.5) * (o.loose ?? 0.03)), g: (o.g ?? 1) * st * r(0.7, 1.15), d: de * (o.d ?? 1) * r(0.85, 1.15), a: o.a ?? 0.0008, to: o.to, exact: o.exact }); return k; },
    /** the dry snap at the front of a hit */
    crack(o = {}) { return k.n({ t: o.t ?? 0, type: 'highpass', f: o.f ?? 1600, q: 0.6, a: 0.0004, d: o.d ?? 0.018, g: (o.g ?? 1) * 2, lp: o.lp ?? 9000, to: o.to }); },
    /** the crunch: torn, uneven grit driven hard. f = [bright, dull] */
    crunch(o = {}) { const f = o.f ?? [3200, 900], d = o.d ?? 0.09, to = k.sat(5, { lp: o.lp ?? 6500, g: (o.g ?? 1) * 0.42, to: o.to }); return k.n({ t: o.t ?? 0, a: 0.001, d, f, q: 0.7, g: 1.1, trem: [1, o.rate ?? 1.3, 'rough'], to }); },
    /** weight: a fast pitch drop pushed into saturation, so small speakers still get it */
    thud(o = {}) {
      const f = o.f ?? 150, d = o.d ?? 0.16, to = k.sat(o.drive ?? 3, { lp: o.lp ?? 2200, g: (o.g ?? 1) * 0.5, to: o.to });
      k.s({ t: o.t ?? 0, f: [f * 2.1, f, f * 0.62, f * 0.45], ft: 0.55, d, a: 0.0015, g: 0.85, to }); return k.n({ t: o.t ?? 0, type: 'lowpass', f: [f * 12, f * 4], d: d * 0.45, g: 0.8, col: 'pink', to });
    },
    /** loose pieces: n small knocks spread over d, thinning out */
    bits(o) { const n = o.n ?? 6; for (let i = 0; i < n; i++) { const x = Math.pow((i + rnd() * 0.9) / n, o.thin ?? 1.5), f = r(o.f[0], o.f[1]), t = (o.t ?? 0) + x * (o.d ?? 0.3), g = (o.g ?? 0.5) * r(0.35, 1) * (1 - x * (o.fall ?? 0.75)); k.n({ t, f, q: o.q ?? 7, a: 0.0006, d: (o.len ?? 0.03) * r(0.6, 1.5), g: g * 1.6, to: o.to }); if (o.ring !== 0) k.s({ t, f, a: 0.0006, d: (o.len ?? 0.03) * r(0.8, 1.8), g: g * (o.ring ?? 0.4), to: o.to }); } return k; },
    /** a recorded take from samples.js. group; g strength (1 = as loud as every other take), p pitch, t start, d cut it short, a soften the start, hp/lp cuts (lp may be stops), loop to fill the time, nth another one of the deck, i this very one, bell/trem as for noise */
    t(group, o = {}) {
      const q = who.takes.take(group, o.i != null ? o.i : who.takes.dealt(group, who.name + (o.deck || ''), who.i * (o.step ?? 1) + (o.nth ?? 0))); if (!q) return k; const t = T0 + (o.t ?? 0), s = ctx.createBufferSource(), g = ctx.createGain(), p = (o.p ?? 1) * (o.exact ? 1 : r(0.95, 1.05)), G = (o.g ?? 1) * q.g * 2.4 * (o.exact ? 1 : r(0.88, 1.12));
      s.buffer = buffer(q.data); s.playbackRate.value = p; s.loop = !!o.loop; const life = o.loop ? 99 : q.data.length / RATE / p, end = Math.min(o.d ?? 99, life, len - (o.t ?? 0) - 0.005); if (end <= 0.01) return k;
      if (o.bell != null) shape(g.gain, t, { d: end, bell: o.bell, pow: o.pow ?? 1, g: G }); else { g.gain.setValueAtTime(0, 0); g.gain.setValueAtTime(o.a ? 0 : G, t); if (o.a) g.gain.linearRampToValueAtTime(G, t + o.a); if (end < life - 0.02) { const F = Math.min(0.2, end * 0.4); g.gain.setValueAtTime(G, t + end - F); g.gain.linearRampToValueAtTime(0, t + end); } }
      const list = [s]; if (o.hp) list.push(filt('highpass', o.hp)); if (o.lp) { const f = filt('lowpass', 1000, 0.6); sweep(f.frequency, t, end, o.lp, 1); list.push(f); } if (o.bp) list.push(filt('bandpass', o.bp[0], o.bp[1])); if (o.trem) { const m = ctx.createGain(); m.gain.value = 1 - o.trem[0] * 0.5; flutter(m.gain, t, t + end, o.trem[0], o.trem[2] || 'wobble', o.trem[1] ?? 1); list.push(m); }
      list.push(g); chain(...list).connect(o.to || out); s.start(t); s.stop(t + end + 0.01); return k;
    },
    /** the made-in-code version of this sound (or of o.of) as one layer, at the same yardstick as the takes */
    old(g = 0.5, o = {}) { const name = o.of || who.name, make = who.old(name); if (!make) return k; const x = makeKit(ctx, len, rnd, T0 + (o.t ?? 0), rooms, { ...who, wet: 0 }), v = ctx.createGain(); v.gain.value = g * 2.4 * Math.pow(10, (-20 - who.raw(name)) / 20); x.end.disconnect(); const list = [x.end]; if (o.hp) list.push(filt('highpass', o.hp)); if (o.lp) list.push(filt('lowpass', o.lp)); list.push(v); chain(...list).connect(out); make(x, who.i); return k; },
    /** a creak: wood or iron catching and letting go, faster and slower. f body pitch, slow/fast seconds between catches */
    creak(o) { let t = 0; const d = o.d, body = filt('bandpass', o.f * P, o.q ?? 5), b2 = filt('bandpass', o.f * 2.7 * P, 7), i = ctx.createGain(), g = ctx.createGain(); g.gain.value = (o.g ?? 1) * 2.2; i.connect(body); i.connect(b2); body.connect(g); b2.connect(g); g.connect(o.to || out); while (t < d) { const x = t / d, m = Math.sin(Math.PI * Math.min(1, x * 1.15)); k.n({ t: (o.t ?? 0) + t, type: 'lowpass', f: 3800, a: 0.0004, d: 0.012, g: r(0.35, 1) * (0.25 + 0.75 * m), to: i }); t += (o.slow ?? 0.05) + ((o.fast ?? 0.012) - (o.slow ?? 0.05)) * m; t += r(-0.15, 0.25) * 0.012; } return k; },
    /** a throat: rasping pitch through moving mouth shapes. f pitch stops, mouth [[f stops, q, strength]], rough 0..1, breath */
    v(o) {
      const t = T0 + (o.t ?? 0), d = o.d, g = ctx.createGain(), stop = shape(g.gain, t, { d, bell: 0.25, pow: 1, ...o, g: 1 }), mix = ctx.createGain(), am = ctx.createGain(); am.gain.value = 1 - (o.rough ?? 0.5) * 0.45; flutter(am.gain, t, stop, (o.rough ?? 0.5) * 0.9, 'rough', o.rasp ?? 0.7);
      for (const [mul, st, wave] of o.voices || [[1, 0.5, 'sawtooth'], [1.013, 0.4, 'sawtooth'], [0.5, 0.45, 'square']]) { const x = ctx.createOscillator(), xg = ctx.createGain(); x.type = wave; xg.gain.value = st; sweep(x.frequency, t, d, (Array.isArray(o.f) ? o.f : [o.f, o.f]).map((q) => q * mul), o.exact ? 1 : P); flutter(x.frequency, t, stop, (Array.isArray(o.f) ? o.f[0] : o.f) * mul * 0.12 * (o.shake ?? 1), 'rough', 0.5); x.start(t); x.stop(stop); chain(x, xg).connect(mix); }
      const bn = ctx.createGain(); bn.gain.value = o.breath ?? 0.4; chain(source('pink', t, stop), bn).connect(mix); mix.connect(am);
      const push = k.sat(o.drive ?? 3, { lp: o.lp ?? 5000, to: o.to, g: o.g ?? 1 }); g.connect(push);
      for (const [f, q, st] of o.mouth) { const b = filt('bandpass', 500, q); sweep(b.frequency, t, d, f); const bg = ctx.createGain(); bg.gain.value = st; chain(am, b, bg).connect(g); } return k;
    },
    /** a dirt box: returns the input to feed */
    sat(drive = 3, o = {}) { const i = ctx.createGain(), w = ctx.createWaveShaper(), g = ctx.createGain(), l = filt('lowpass', o.lp ?? 6000, 0.6); w.curve = satCurve(drive); g.gain.value = o.g ?? 1; chain(i, w, l, g).connect(o.to || out); return i; },
    /** a growl with teeth: overtones, so a phone's little speaker still carries a giant */
    throat(drive = 3, o = {}) { const h = filt('highpass', o.hp ?? 95), i = k.sat(drive, { lp: o.lp ?? 5200, g: o.g ?? 0.8, to: o.to }), p = ctx.createGain(), b = filt('peaking', o.f ?? 900, 0.8); b.gain.value = o.up ?? 8; p.gain.value = 1.6; chain(h, b, p, i); return h; },
    /** put the whole sound in a stone room */
room(wet = 0.25, secs = 0.8, bright = 0.45) { // one room per tape, shared by all versions (setting one up is the dearest step)
      if (who) { wet *= who.wet; if (!wet) return k; } const key = secs + '|' + bright, g = ctx.createGain(); let c = rooms.get(key); if (!c) { c = ctx.createConvolver(); c.buffer = roomIR(ctx.sampleRate, secs, bright); c.connect(ctx.destination); rooms.set(key, c); } g.gain.value = wet; chain(out, g, c); return k;
    },
    /** slow random movement for long beds */
    drift(param, lo, hi, step = 2.5) { let v = r(lo, hi); param.setValueAtTime(v, 0); for (let t = step * r(0.5, 1); t < len + step; t += step * r(0.7, 1.3)) { v = r(lo, hi); param.linearRampToValueAtTime(v, t); } return k; },
    /** a plain list of samples (for plucked strings worked out by hand) */
    raw(data, o = {}) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buffer(data, ctx.sampleRate); g.gain.value = o.g ?? 1; chain(s, g).connect(o.to || out); s.start(T0 + (o.t ?? 0)); return k; },
  };
  return k;
}

// ---- finishing: level by ear-weighted loudness, no DC, clean start and end, no wasted silence ----
function weightCoefs(rate) { // a gentle high shelf + low cut, roughly how loud an ear finds it
  const A = Math.pow(10, 4 / 40), w = 2 * Math.PI * 1500 / rate, c = Math.cos(w), al = Math.sin(w) / 2 * Math.SQRT2, s = 2 * Math.sqrt(A) * al, a0 = (A + 1) - (A - 1) * c + s;
  const sh = [A * ((A + 1) + (A - 1) * c + s) / a0, -2 * A * ((A - 1) + (A + 1) * c) / a0, A * ((A + 1) + (A - 1) * c - s) / a0, 2 * ((A - 1) - (A + 1) * c) / a0, ((A + 1) - (A - 1) * c - s) / a0];
  const w2 = 2 * Math.PI * 80 / rate, c2 = Math.cos(w2), a2 = Math.sin(w2) / Math.SQRT2, b0 = 1 + a2; return [sh, [(1 + c2) / 2 / b0, -(1 + c2) / b0, (1 + c2) / 2 / b0, -2 * c2 / b0, (1 - a2) / b0]];
}
/** Ear-weighted loudness in dB: {max: loudest 125 ms, all: whole length} */
export function loudness(d, rate) {
  const [s, h] = weightCoefs(rate), W = Math.floor(rate * 0.025), pw = []; let x1 = 0, x2 = 0, y1 = 0, y2 = 0, u1 = 0, u2 = 0, v1 = 0, v2 = 0, acc = 0, tot = 0;
  for (let i = 0; i < d.length; i++) { const x = d[i], y = s[0] * x + s[1] * x1 + s[2] * x2 - s[3] * y1 - s[4] * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; const v = h[0] * y + h[1] * u1 + h[2] * u2 - h[3] * v1 - h[4] * v2; u2 = u1; u1 = y; v2 = v1; v1 = v; acc += v * v; if (i % W === W - 1) { pw.push(acc); tot += acc; acc = 0; } }
  pw.push(acc); tot += acc; let best = 0; for (let i = 0; i < pw.length; i++) { let q = 0; for (let j = 0; j < 5; j++) q += pw[i + j] || 0; if (q > best) best = q; }
  const db = (v) => 10 * Math.log10(v + 1e-12); return { max: db(best / (W * 5)), all: db(tot / d.length) };
}
function finish(buf, o) { // o.loop: seconds folded so the end meets the start; o.intro: play this lead-in once, loop from there
  const rate = buf.sampleRate; let d = buf.getChannelData(0), x1 = 0, y = 0; const c = Math.exp(-2 * Math.PI * 22 / rate);
  for (let i = 0; i < d.length; i++) { const x = d[i]; y = c * (y + x - x1); x1 = x; d[i] = y; }
  if (o.loop) { const X = Math.floor(o.loop * rate), L = d.length - X, S = Math.floor((o.intro || 0) * rate), e = new Float32Array(L); e.set(d.subarray(0, L)); if (S) { for (let i = 0; i < X; i++) { const u = i / X * Math.PI / 2; e[L - X + i] = d[L - X + i] * Math.cos(u) + d[S - X + i] * Math.sin(u); } } else for (let i = 0; i < X; i++) { const u = i / X * Math.PI / 2; e[i] = d[i] * Math.sin(u) + d[L + i] * Math.cos(u); } d = e; }
  if (o.tell) o.tell(loudness(d, rate)[o.loop ? 'all' : 'max']); const g = Math.pow(10, ((o.lv ?? -24) - loudness(d, rate)[o.loop ? 'all' : 'max']) / 20); let pk = 0; for (let i = 0; i < d.length; i++) { d[i] *= g; const a = Math.abs(d[i]); if (a > pk) pk = a; }
  const top = o.top ?? 0.95; if (pk > top) for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]), th = top * 0.6; if (a > th) d[i] = Math.sign(d[i]) * (th + (top - th) * Math.tanh((a - th) / (top - th))); } // round off only the very tips
  if (!o.loop) { let e = d.length; const th = Math.max(0.00025, Math.min(pk, top) * 0.0008); while (e > 200 && Math.abs(d[e - 1]) < th) e--; e = Math.min(d.length, e + 64); if (e < d.length) d = d.slice(0, e); const F = Math.min(d.length >> 2, Math.floor(rate * (o.fade ?? 0.03))); for (let i = 0; i < F; i++) d[d.length - 1 - i] *= i / F; for (let i = 0; i < 6; i++) d[i] *= i / 6; }
  return d === buf.getChannelData(0) ? buf : buffer(d, rate);
}
export const COST = { page: 0, worst: 0, all: 0, n: 0, build: 0, finish: 0 }; // milliseconds: on the page's own thread, its longest single bite, in all
const rest = () => new Promise((r) => setTimeout(r, 0));
/** Render all versions of a recipe on one tape in the background, then cut it up. Small steps on the page's thread. o: {len, lv, loop, rate}; list: what each version is called. */
export async function cook(name, list, o, recipe, who = null) {
  const len = o.len + (o.loop || 0), rate = o.rate || RATE, L = Math.ceil(len * rate), t0 = performance.now(), ctx = new OfflineAudioContext(1, L * list.length, rate), rooms = new Map(), out = [], bite = (t, what) => { const d = performance.now() - t; COST.page += d; COST[what] += d; COST.worst = Math.max(COST.worst, d); };
  for (let i = 0; i < list.length; i++) { if (i) await rest(); const t = performance.now(); recipe(makeKit(ctx, len, seeded(name + '#' + list[i]), i * L / rate, rooms, who && { ...who, name, i }), list[i]); bite(t, 'build'); }
  const all = (await ctx.startRendering()).getChannelData(0);
  for (let i = 0; i < list.length; i++) { if (i) await rest(); const t = performance.now(); out.push(finish(buffer(all.slice(i * L, (i + 1) * L), rate), o)); bite(t, 'finish'); }
  COST.all += performance.now() - t0; COST.n++; return out;
}
/** Cooks one thing at a time with a breather between, most wanted first. */
export function createKitchen(pause = 6) {
  const jobs = []; let busy = false; const stat = { cooked: 0, ms: 0 };
  async function run() {
    if (busy) return; busy = true;
    while (jobs.length) { let b = 0; for (let i = 1; i < jobs.length; i++) if (jobs[i].pri > jobs[b].pri) b = i; const j = jobs.splice(b, 1)[0], t = performance.now(); let buf = null; try { buf = await j.make(); } catch (e) { console.warn('sound failed', j.key, e && e.message); } stat.cooked++; stat.ms += performance.now() - t;  j.done(buf); if (api.pause) await new Promise((r) => setTimeout(r, api.pause)); }
    busy = false;
  }
  const api = { stat, pause, add(key, pri, make) { let job; const p = new Promise((done) => { job = { key, pri, make, done }; jobs.push(job); }); run(); return Object.assign(p, { job }); }, get left() { return jobs.length + (busy ? 1 : 0); } }; return api;
}
