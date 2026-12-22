// The strange ones, moved purely by code: Cinder Imp, Spore Husk, Void Wisp, Shade. Own bones (name, parent, rest position, what it moves) are the lines `skel:` below:
//   imp: hips > chest > head, aR eR > cin, aL eL;  hips > lR kR, lL kL, tail        husk: hips > chest > head, aR eR, aL eL, sac, sac2;  hips > lR kR, lL kL
//   wisp: hips > core, ring > s0..s4                                                 shade: hips > chest > head, aR eR, aL eL;  hips > t1 > t2 > t3
import { box, loft, ring, plate, cone, ball, tube, torus } from '../rigkit.js';
import { TAU, PI, sin, cos, abs, max, min, clamp01, smooth, limb, torn, chunk, pose, over, strike, walk, moving, habit, twitch } from './common.js';

const SIDES = [['R', -1], ['L', 1]];
const LIMBS = (sh, arm, leg) => SIDES.flatMap(([s, x]) => [['a' + s, 'chest', [sh[0] * x, sh[1], sh[2]], 'upper arm'], ['e' + s, 'a' + s, [0, -arm, 0], 'forearm, hand'], ...(leg ? [['l' + s, 'hips', [leg[0] * x, 0, 0], 'thigh'], ['k' + s, 'l' + s, [0, -leg[1], 0], 'shin, foot']] : [])]);
const eyes = (b, c, x, y, z, s) => { for (const k of [-x, x]) b.add('head', box(s, s * 0.7, s * 0.6), c.eye, { at: [k, y, z], glow: 1.6, shade: 0, vary: 0 }); };
const clearLegs = (P) => { P.want.lR.fill(0); P.want.kR.fill(0); P.want.lL.fill(0); P.want.kL.fill(0); };

export const imp = {
  h: 1.1, shine: 0.45, fill: 0.42, eye: '#ff8a1e', trim: '#ff6a1c', death: 'bones', spawn: 'dig', stride: 1.5, rate: 60, rim: '#c88a6a', legs: [0.24, 0.26, 0.13, 0.05, ['lR', 'kR', 'lL', 'kL']],
  skel: [['hips', null, [0, 0.5, 0], 'pelvis'], ['chest', 'hips', [0, 0.05, 0], 'belly with glowing cracks, chest'], ['head', 'chest', [0, 0.3, 0.08], 'big coal head, burning crown, ears'], ...LIMBS([0.17, 0.24, 0.02], 0.24, [0.1, 0.24]), ['tail', 'hips', [0, 0.02, -0.1], 'thin tail'], ['cin', 'eR', [0, -0.36, 0.02], 'burning coal it throws, hidden by scale']],
  build(b, c) {
    const F = '#5b4a48', D = '#3c3234', E = '#ff7a24';
    b.add('hips', chunk(0.22, 0.16, 0.18), D).add('chest', loft([ring(0, 0.12, 0.11, 7), ring(0.14, 0.17, 0.15, 7), ring(0.28, 0.11, 0.1, 7)]), F).add('chest', box(0.05, 0.2, 0.04), E, { at: [0.02, 0.13, 0.135], rot: [0, 0, 0.4], glow: 1.2 }).add('chest', box(0.04, 0.15, 0.04), E, { at: [-0.05, 0.1, 0.135], rot: [0, 0, -0.7], glow: 1.2 });
    b.add('head', loft([ring(-0.04, 0.12, 0.12, 7, 0, 0.02), ring(0.1, 0.19, 0.18, 7), ring(0.22, 0.17, 0.16, 7, 0, -0.01), ring(0.3, 0.1, 0.1, 7, 0, -0.02)]), F).add('head', loft([ring(0.24, 0.15, 0.14, 7, 0, -0.01), ring(0.32, 0.09, 0.09, 7, 0, -0.02)]), c.trim, { glow: 1.0 }); for (const [x, z, h, r] of [[0, -0.02, 0.3, 0.075], [-0.08, 0.02, 0.2, 0.05], [0.08, -0.05, 0.22, 0.05]]) b.add('head', cone(r, h, 4), c.trim, { at: [x, 0.3 + h * 0.4, z], rot: [-0.45, 0, -x * 3], top: '#ffd060', glow: 1.1, shade: 0 });
    b.add('head', box(0.17, 0.035, 0.04), E, { at: [0, 0.03, 0.155], glow: 1.2 }); eyes(b, c, 0.075, 0.13, 0.17, 0.065); for (const x of [-1, 1]) b.add('head', cone(0.06, 0.3, 4), F, { at: [x * 0.27, 0.16, -0.05], rot: [-0.3, 0, -x * 1.25] });
    for (const [s] of SIDES) { b.add('a' + s, limb(0.26, 0.05, 0.04), F).add('e' + s, limb(0.24, 0.042, 0.055), F).add('e' + s, box(0.12, 0.12, 0.1), D, { at: [0, -0.29, 0] }); b.add('l' + s, limb(0.26, 0.07, 0.05), F).add('k' + s, limb(0.23, 0.05, 0.035), D).add('k' + s, box(0.1, 0.05, 0.18, { taper: 0.8 }), D, { at: [0, -0.235, 0.04] }); }
    b.add('tail', tube([[0, 0, 0], [0, -0.08, -0.2], [0, 0.05, -0.42]], [0.035, 0.025, 0.018], 4), D).add('tail', cone(0.05, 0.14, 4), c.trim, { at: [0, 0.12, -0.46], glow: 1 });
    b.add('cin', ball(0.15, 0), '#ff8a2a', { glow: 1.2, vary: 0.2 });
  },
  stand: pose({ chest: [0.45], head: [-0.35], aR: [-0.35, 0, -0.45], eR: [-0.6], aL: [-0.35, 0, 0.45], eL: [-0.6], lR: [-0.7, 0, -0.2], kR: [1.15], lL: [-0.6, 0, 0.2], kL: [1.05], tail: [0.3] }),
  lie: pose({ hips: [0.1, 0, 0, 0, -0.36, 0], chest: [1.0], head: [0.7], aR: [-1.2, 0, 0.3], eR: [-1.2], aL: [-1.2, 0, -0.3], eL: [-1.2], lR: [-2.0, 0, -0.1], kR: [2.3], lL: [-2.0, 0, 0.1], kL: [2.3], tail: [-0.6, 1.2, 0] }),
  rise(P, t, a) { const h = sin(t * PI); P.rot('chest', -0.7 * h).rot('head', -0.5 * h, 0, sin(a.time * 30) * 0.25 * h).rot('aR', -1.5 * h, 0, -0.6 * h).rot('aL', -1.5 * h, 0, 0.6 * h); },
  atk: { throw: { w: pose({ chest: [-0.35, -0.75, 0], head: [0.15, 0.65, 0], aR: [-2.75, 0, -0.35], eR: [-0.45], aL: [-1.45, 0, 0.2], eL: [-0.1], lR: [0.2, 0, -0.2], kR: [0.4], lL: [-0.65, 0, 0.15], kL: [0.5], tail: [-0.5] }), s: pose({ chest: [0.75, 0.6, 0], head: [-0.6, -0.5, 0], aR: [-1.2, 0.2, 0.1], eR: [0], aL: [0.6, 0, 0.6], eL: [-0.4], lR: [-0.8, 0, -0.15], kR: [0.8], lL: [0.5, 0, 0.15], kL: [0.4], tail: [0.9] }), r: pose({ chest: [0.8, 0.35, 0], head: [-0.3, -0.2, 0], aR: [-0.6, 0.2, 0.1], eR: [-0.1], aL: [0.1, 0, 0.4], eL: [-0.4], lR: [-0.8, 0, -0.2], kR: [1.1], lL: [0.1, 0, 0.2], kL: [0.8], tail: [0.4] }) } },
  pose(P, s, a) { // cannot keep still: head jerks, hands pick at each other, one foot scratches
    over(P, this.stand, 1); const t = a.time, n = sin(t * 5), look = twitch(a, 1, 1.3), pick = sin(t * 17) * 0.18; P.rot('chest', n * 0.04).rot('head', twitch(a, 2, 1.1) * 0.12, look * 0.5, twitch(a, 3, 0.9) * 0.3).rot('tail', 0, sin(t * 3.3) * 0.6, 0);
    if (s.st === 'idle') { P.rot('aR', -0.35, 0, 0.45).rot('aL', -0.35, 0, -0.45).rot('eR', -0.5 + pick).rot('eL', -0.5 - pick).rot('chest', 0, look * 0.15, 0).pos('hips', twitch(a, 4, 0.7) * 0.05, 0, 0); const h = habit(a, 5, 4.5, 0.6); P.rot('chest', -0.35 * h).rot('aR', -1.6 * h, 0, -0.5 * h).rot('aL', -1.6 * h, 0, 0.5 * h); }
    if (moving(s)) { const k = sin(a.ph * TAU), r = a.run; clearLegs(P); walk(P, a, 0.85, 1.35); P.rot('lR', -0.25 * (1 - r)).rot('lL', -0.25 * (1 - r)).rot('kR', 0.5 * (1 - r)).rot('kL', 0.5 * (1 - r)); P.rot('chest', 0.2 * r + cos(a.ph * TAU * 2) * 0.08, -k * 0.25 + a.ds * 0.35, k * 0.08).rot('head', 0, -a.ds * 0.35, 0).rot('hips', 0, a.ds * 0.35, 0).rot('aR', k * 0.8 * a.df).rot('aL', -k * 0.8 * a.df).rot('tail', -0.2, k * 0.4, 0); if (s.st === 'back') P.rot('aR', -0.8, 0, -0.3).rot('aL', -0.8, 0, 0.3); }
    strike(P, s, s.atk && this.atk.throw, a);
  },
  after(a, s) { a.b.cin.scale.setScalar(s.st === 'wind' ? 0.15 + smooth(s.t) * 1.05 + sin(a.time * 40) * 0.06 : 0.0001); }, onDie(a) { a.b.cin.scale.setScalar(0.0001); },
};

export const husk = {
  h: 1.5, shine: 0.42, fill: 0.36, eye: '#e4ff5a', trim: '#b9d13c', death: 'bones', spawn: 'dig', stride: 2.0, legs: [0.34, 0.38, 0.15, 0.07, ['lR', 'kR', 'lL', 'kL']],
  skel: [['hips', null, [0, 0.72, 0], 'pelvis'], ['chest', 'hips', [0, 0.1, 0], 'thin ribs'], ['head', 'chest', [0, 0.42, 0.04], 'jaw and what is left of the face'], ...LIMBS([0.2, 0.36, 0.02], 0.32, [0.12, 0.34]), ['sac', 'chest', [0, 0.3, -0.12], 'the big spore sac on its back; swells (scale) before it bursts'], ['sac2', 'chest', [0.05, 0.46, 0.06], 'sac cluster where the face was; swells too']],
  build(b, c) {
    const F = '#8a6f50', D = '#5f4a36';
    b.add('hips', chunk(0.27, 0.2, 0.2), D).add('chest', loft([ring(0, 0.12, 0.1, 7), ring(0.25, 0.19, 0.15, 7), ring(0.42, 0.14, 0.12, 7)]), F, { shade: 0.4 }); for (const y of [0.12, 0.21, 0.3]) b.add('chest', box(0.3, 0.035, 0.06), '#b39a70', { at: [0, y, 0.12] });
    b.add('head', box(0.2, 0.12, 0.2, { taper: 1.2, bevel: 0.05 }), F, { at: [0, 0.03, 0.06] }).add('head', box(0.13, 0.08, 0.05), '#1c120c', { at: [0, -0.01, 0.17] });
    // sacs: the biggest thing about it
    b.add('sac', ball(0.25, 1), c.trim, { at: [0.02, 0.1, -0.12], scale: [1.05, 1.1, 0.9], top: '#d9e36a', glow: 0.12 + c.tg }).add('sac', ball(0.17, 0), c.trim, { at: [-0.22, -0.06, -0.08], glow: 0.12 + c.tg }).add('sac', ball(0.14, 0), c.trim, { at: [0.25, -0.1, -0.1], glow: 0.12 + c.tg });
    b.add('sac2', ball(0.15, 0), c.trim, { at: [-0.06, 0.08, 0], top: '#d9e36a', glow: 0.15 + c.tg }).add('sac2', ball(0.13, 0), c.trim, { at: [0.12, 0.05, 0.02], glow: 0.15 + c.tg }).add('sac2', ball(0.08, 0), c.eye, { at: [0.0, 0.03, 0.15], glow: 1.4 });
    for (const s of ['R', 'L']) { b.add('a' + s, limb(0.34, 0.06, 0.045, 5), F).add('e' + s, limb(0.33, 0.05, 0.04, 5), F).add('e' + s, box(0.09, 0.14, 0.08), D, { at: [0, -0.36, 0] }); b.add('l' + s, limb(0.36, 0.08, 0.055, 5), D).add('k' + s, limb(0.34, 0.06, 0.045, 5), F).add('k' + s, box(0.11, 0.06, 0.23), D, { at: [0, -0.35, 0.04] }); }
  },
  stand: pose({ chest: [0.5, 0, 0.1], head: [0.2], aR: [-0.1, 0, -0.15], eR: [-0.15], aL: [-0.35, 0, 0.12], eL: [-0.2], lR: [-0.3, 0, -0.1], kR: [0.5], lL: [-0.1, 0, 0.1], kL: [0.4] }),
  atk: { swell: { w: pose({ chest: [-0.45], head: [-0.7], aR: [-0.5, 0, -1.7], eR: [-0.2, 0, -0.35], aL: [-0.5, 0, 1.7], eL: [-0.2, 0, 0.35], lR: [0.05, 0, -0.4], kR: [0.1], lL: [0.05, 0, 0.4], kL: [0.1] }), s: pose({ chest: [-0.7], head: [-0.9], aR: [-0.3, 0, -2.2], aL: [-0.3, 0, 2.2], lR: [0, 0, -0.45], lL: [0, 0, 0.45] }) } },
  lie: pose({ hips: [0.2, 0, 0.5, 0, -0.52, 0], chest: [0.9, 0.3, 0.2], head: [0.6], aR: [-0.9, 0, -0.5], eR: [-0.5], aL: [-1.6, 0, 0.7], eL: [-0.3], lR: [-1.5, 0, -0.3], kR: [2.2], lL: [-1.0, 0, 0.4], kL: [1.9] }),
  rise(P, t, a) { const h = sin(t * PI); P.rot('hips', 0, 0, -0.35 * sin(t * PI * 2)).rot('chest', 0.25 * h, 0, 0.4 * sin(t * PI * 2.5) * (1 - t)).rot('aL', 0.4 * h).rot('head', 0, 0, 0.5 * h); }, // the sac is too heavy: it sways up
  pose(P, s, a) { // carried along by the weight on its back, always about to fall
    over(P, this.stand, 1); const t = a.time, w = sin(t * 1.3 + a.n * 9); P.rot('chest', sin(t * 2) * 0.06, 0, w * 0.13).rot('hips', 0, 0, -w * 0.06).rot('sac', 0, 0, sin(t * 1.3 + a.n * 9 - 0.8) * 0.2).rot('head', habit(a, 1, 3.8, 0.7) * 0.5, 0, sin(t * 1.7) * 0.2);
    if (s.st === 'idle') { P.pos('hips', w * 0.08, 0, 0).rot('lR', 0, 0, w * 0.1).rot('lL', 0, 0, w * 0.1); const h = habit(a, 2, 4.2, 0.8); P.rot('aL', -1.0 * h, 0, -0.5 * h).rot('eL', -1.2 * h); }
    if (moving(s)) { const q = a.ph * TAU, k = sin(q), r = a.run; clearLegs(P); walk(P, a, 0.75, 1.1, 0.85); P.rot('chest', 0.22 * r * a.df, -k * 0.15, -k * 0.2).rot('sac', cos(2 * q) * 0.12, 0, k * 0.25).rot('sac2', 0, 0, k * 0.2).rot('aR', (0.85 + k * 0.3) * r).rot('aL', (1.05 - k * 0.3) * r).rot('hips', 0, k * 0.15, 0); }
    strike(P, s, s.atk && this.atk.swell, a); if (s.st === 'wind') P.rot('chest', 0, sin(t * 25) * 0.05 * s.t, cos(t * 21) * 0.07 * s.t);
  },
  after(a, s) { const w = s.st === 'wind' ? s.t : s.st === 'strike' ? 1.25 : s.st === 'lie' ? -0.3 : 0, k = 1 + w * 1.15 + sin(a.time * (3 + w * 26)) * (0.03 + 0.05 * w); a.b.sac.scale.setScalar(k); a.b.sac2.scale.setScalar(1 + (k - 1) * 0.8); },
  onDie(a) { a.b.sac.scale.setScalar(0.45); a.b.sac2.scale.setScalar(0.45); },
};

export const wisp = {
  h: 1.6, eye: '#d08aff', trim: '#5a4a92', death: 'bones', spawn: 'form', stride: 3, rim: '#a078ff', rimP: 0.7,
  skel: [['hips', null, [0, 1.0, 0], 'nothing, floats the whole thing'], ['core', 'hips', [0, 0, 0], 'the eye: glowing stone with a slit, looks forward'], ['ring', 'hips', [0, 0, 0], 'broken stone ring with a spike, turns'], ...[0, 1, 2, 3, 4].map((i) => ['s' + i, 'ring', [sin(i / 5 * TAU) * 0.3, 0.1, cos(i / 5 * TAU) * 0.3], 'long black shard hanging from the ring; one per bolt'])],
  build(b, c) {
    b.add('core', ball(0.21, 1), c.eye, { glow: 0.9, shade: 0, vary: 0.12, scale: [1, 1.1, 1] }).add('core', loft([[[-0.045, 0, 0], [0, -0.19, 0], [0.045, 0, 0], [0, 0.19, 0]], [[-0.03, 0, 0.04], [0, -0.15, 0.04], [0.03, 0, 0.04], [0, 0.15, 0.04]]]), '#160c22', { at: [0, 0, 0.19], shade: 0 });
    b.add('ring', torus(0.33, 0.05, 4, 6, 4.2).rotateX(PI / 2), c.trim, { at: [0, 0.16, 0], glow: c.tg }).add('ring', cone(0.1, 0.34, 4), c.trim, { at: [0, 0.42, 0], glow: c.tg, shade: 0.4 });
    for (let i = 0; i < 5; i++) { const q = i / 5 * TAU; b.add('s' + i, loft([ring(-0.72, 0.008, 0.008, 4), ring(-0.24, 0.085, 0.05, 4), ring(0.06, 0.055, 0.04, 4), ring(0.14, 0.01, 0.01, 4)]), '#3b3358', { rot: [0, q, 0], shade: 0, vary: 0.15 }).add('s' + i, loft([ring(-0.55, 0.004, 0.004, 4), ring(-0.24, 0.03, 0.02, 4), ring(-0.02, 0.004, 0.004, 4)]), c.eye, { at: [sin(q) * 0.045, 0, cos(q) * 0.045], rot: [0, q, 0], glow: 1.1 }); }
  },
  pose(P, s, a) { // hangs in the air like a lantern: the shards say what it is doing
    const t = a.time, dt = a.lt ? min(0.1, t - a.lt) : 0; a.lt = t; let out = 0.16 + sin(t * 1.5) * 0.06, rad = 0, up = 0, spin = 0.8, lie = 0; const st = s.st;
    if (moving(s)) { out = 0.16 + 0.25 * a.run; P.rot('hips', 0.4 * a.vf / a.nom, 0, -0.4 * a.vs / a.nom); spin = 1 + 1.4 * a.run; } else if (st === 'wind') { out = 0.16 + 1.5 * s.t; rad = 0.1 * s.t; up = 0.32 * s.t; spin = 0.8 + s.t * 5; } else if (st === 'strike') { out = 1.75; rad = 0.75; up = 0.15; spin = 0; } else if (st === 'rec') { const e = 1 - smooth((s.t - 0.55) / 0.45); out = 0.16 - 0.2 * e; up = -0.35 * e; spin = 0.3; } else if (st === 'stun') { out = 0; up = -0.4; spin = 0.1; P.rot('hips', 0.3, 0, 0.4); }
    else if (st === 'lie') { lie = 1; spin = 0; } else if (st === 'spawn') { lie = 1 - smooth(s.t * 1.15); spin = 4 * (1 - lie); }
    if (a.broke > 0) { out += a.broke * 1.1 * sin(t * 30); spin -= 9 * a.broke; }
    a.spin = (a.spin || a.n * TAU) + spin * dt; P.rot('ring', 0.5 * lie, a.spin, 0.25 * lie).pos('ring', 0, -0.88 * lie, 0).pos('core', 0, -0.72 * lie, 0).pos('hips', 0, (up + sin(t * 1.9) * 0.07) * (1 - lie), 0).rot('core', sin(t * 0.9) * 0.1, twitch(a, 1, 0.9) * 0.35 * (1 - lie), 0);
    for (let i = 0; i < 5; i++) { const q = i / 5 * TAU, k = (out + sin(t * 2.4 + i * 2) * 0.05) * (1 - lie) + (1.25 + (i % 3) * 0.22) * lie, r = rad + lie * 0.18; P.rot('s' + i, -k * cos(q), 0, k * sin(q)).pos('s' + i, sin(q) * r, -0.05 * (i % 2) * lie, cos(q) * r); }
  },
  after(a, s) { const k = s.st === 'wind' ? 1 - 0.3 * s.t + sin(a.time * 45) * 0.05 * s.t : s.st === 'strike' ? 1.45 : s.st === 'rec' ? 0.75 + 0.25 * s.t : s.st === 'lie' ? 0.7 : 1 + sin(a.time * 2) * 0.04; a.cs = (a.cs || 1) + (k - (a.cs || 1)) * 0.35; a.b.core.scale.setScalar(a.cs); },
};

export const shade = {
  h: 1.8, eye: '#d2b4ff', trim: '#8a78d8', death: 'spirit', spawn: 'form', stride: 3, rim: '#8f86ff', rimP: 0.9,
  skel: [['hips', null, [0, 0.95, 0], 'nothing, floats the body'], ['chest', 'hips', [0, 0.1, 0], 'shoulders and torn cloak'], ['head', 'chest', [0, 0.46, 0.1], 'hood, cracked pale mask'], ...LIMBS([0.24, 0.36, 0], 0.4, null), ['t1', 'hips', [0, 0.05, 0], 'cloak, upper tail'], ['t2', 't1', [0, -0.42, -0.02], 'cloak, middle tail'], ['t3', 't2', [0, -0.3, -0.02], 'cloak, last rags, ends 0.15 above the floor']],
  build(b, c) {
    const F = '#4c4a86', D = '#343264';
    b.add('t1', loft([ring(-0.46, 0.21, 0.17, 8), ring(-0.1, 0.25, 0.19, 8), ring(0.16, 0.22, 0.17, 8)]), F, { shade: 0.3 }).add('t2', loft([torn(-0.36, 0.16, 0.13, 0.1, 8), ring(0.06, 0.215, 0.175, 8)]), D, { shade: 0.3 }).add('t3', loft([torn(-0.26, 0.05, 0.05, 0.16, 6), ring(0.06, 0.15, 0.13, 6)]), D, { shade: 0.5 });
    b.add('chest', loft([torn(-0.12, 0.27, 0.2, 0.1, 8), ring(0.18, 0.28, 0.19, 8), ring(0.38, 0.33, 0.19, 8), ring(0.5, 0.15, 0.13, 8)]), F, { shade: 0.4 }); for (const x of [-1, 1]) b.add('chest', tube([[x * 0.2, 0.42, -0.1], [x * 0.34, 0.62, -0.2], [x * 0.36, 0.84, -0.16]], [0.08, 0.05, 0.006], 4), c.trim, { glow: c.tg, shade: 0.4 });
    b.add('head', loft([ring(-0.1, 0.17, 0.17, 8), ring(0.1, 0.2, 0.21, 8, 0, -0.01), ring(0.28, 0.14, 0.17, 8, 0, -0.06), ring(0.44, 0.02, 0.03, 8, 0, -0.24)]), F, { shade: 0.3 }).add('head', loft([ring(-0.1, 0.05, 0.03, 6), ring(0.06, 0.12, 0.05, 6), ring(0.2, 0.09, 0.03, 6)]), '#d9d4ec', { at: [0, 0, 0.18], glow: 0.35, shade: 0.1 }); b.add('head', box(0.02, 0.26, 0.02), '#241f3c', { at: [0.025, 0.05, 0.235], rot: [0, 0, 0.12] }); for (const x of [-0.055, 0.055]) b.add('head', box(0.065, 0.03, 0.03), '#241f3c', { at: [x, 0.09, 0.225], rot: [0, 0, x * 5] }).add('head', box(0.045, 0.022, 0.03), c.eye, { at: [x, 0.09, 0.235], rot: [0, 0, x * 5], glow: 2 });
    for (const [s] of SIDES) { b.add('a' + s, limb(0.44, 0.09, 0.065, 6), F).add('e' + s, loft([torn(-0.34, 0.13, 0.13, 0.12, 8), ring(0.04, 0.07, 0.07, 8)]), D, { shade: 0.3 }); for (const k of [-0.05, 0, 0.05]) b.add('e' + s, tube([[k, -0.28, 0], [k * 2, -0.5, 0.05], [k * 2.6, -0.78, -0.03]], [0.034, 0.03, 0.004], 4), c.trim, { glow: 0.45 + c.tg, shade: 0 }); }
  },
  stand: pose({ chest: [0.15], head: [0.05], aR: [-0.35, 0, -0.35], eR: [-0.45], aL: [-0.35, 0, 0.35], eL: [-0.45], t1: [0.1], t2: [0.15], t3: [0.2] }),
  lie: pose({ hips: [0, 0, 0, 0, -0.78, 0], chest: [1.2], head: [0.6], aR: [-1.6, 0, -0.9], eR: [0], aL: [-1.6, 0, 0.9], eL: [0], t1: [-1.35], t2: [0.25, 0, 0.3], t3: [0.2, 0, 0.3] }),
  rise(P, t, a) { const h = sin(t * PI); P.rot('chest', -0.9 * h).rot('head', -0.6 * h).rot('hips', 0, (1 - t) * 1.6 * a.side, 0).rot('aR', 0, 0, -0.9 * h).rot('aL', 0, 0, 0.9 * h); },
  atk: { claw: { w: pose({ hips: [-0.1, 0, 0, 0, 0.28, -0.15], chest: [-0.35], head: [0.35], aR: [-0.3, -0.45, -2.2], eR: [0, 0, 0.5], aL: [-0.3, 0.45, 2.2], eL: [0, 0, -0.5], t1: [0.1], t2: [-0.2], t3: [-0.3] }), s: pose({ hips: [0.25, 0, 0, 0, -0.15, 0.4], chest: [0.5], head: [-0.4], aR: [-1.2, 0, 0.6], eR: [-0.1], aL: [-1.05, 0, -0.6], eL: [-0.1], t1: [0.5], t2: [0.5], t3: [0.5] }), r: pose({ hips: [0.15, 0, 0, 0, -0.22, 0.2], chest: [0.55], head: [0.15], aR: [-0.5, 0, 0.15], eR: [-0.1], aL: [-0.5, 0, -0.15], eL: [-0.1], t1: [0.2], t2: [0.1], t3: [0] }) } },
  pose(P, s, a) { // drifts: the body leads, arms and cloak come after, the mask never leaves you
    over(P, this.stand, 1); const t = a.time, w = (o) => sin(t * 2.2 + o + a.n * 6), f = clampS(a.vf / a.nom), d = clampS(a.vs / a.nom); P.pos('hips', w(0) * 0.04, 0.05 + sin(t * 1.7) * 0.06, 0).rot('aR', w(1) * 0.12, 0, -w(2) * 0.08).rot('aL', w(1.6) * 0.12, 0, w(2) * 0.08);
    if (s.st === 'idle') { const h = habit(a, 1, 4.6, 1.4), k = habit(a, 2, 3.7, 0.5); P.rot('head', 0, 0, h * 0.75 * a.side).rot('aR', -0.9 * k, 0, -0.3 * k).rot('eR', -0.6 * k).pos('hips', sin(t * 0.8) * 0.12, 0, 0); }
    if (moving(s)) P.rot('hips', 0.4 * f, d * 0.3, -d * 0.4).rot('head', -0.4 * f, -d * 0.25, d * 0.3).rot('aR', 1.1 * f, 0, d * 0.5).rot('aL', 1.1 * f, 0, d * 0.5).rot('t1', 0.32 * f, 0, -d * 0.25).rot('t2', 0.27 * f, 0, -d * 0.35).rot('t3', 0.22 * f, 0, -d * 0.4);
    P.rot('t1', 0, 0, w(-0.6) * 0.07).rot('t2', w(-1.4) * 0.12, 0, w(-1.2) * 0.15).rot('t3', w(-2.4) * 0.2, 0, w(-2) * 0.25);
    strike(P, s, s.atk && this.atk.claw, a);
  },
  stun: pose({ hips: [0, 0, 0, 0, -0.18, 0], chest: [0.5], aR: [-0.2, 0, -0.1], eR: [0], aL: [-0.2, 0, 0.1], eL: [0], t2: [-0.3], t3: [-0.5] }),
};
function clampS(v) { return v < -1 ? -1 : v > 1 ? 1 : v; }
