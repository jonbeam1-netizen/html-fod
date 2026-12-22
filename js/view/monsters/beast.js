// Things that run low: Crypt Skitter, Cinder Hound, Blight Crawler, Mimic. Moved purely by code; own bones (name, parent, rest position, what it moves) are the lines `skel:` below:
//   skitter: hips > head, ab, l0..l7 (even = left)                      crawler: hips > head > mR mL;  hips > ab > tail > sac;  hips > l0..l5
//   hound: hips > chest > head > jaw;  chest > fR fRk, fL fLk;  hips > rump > tail, bR bRk, bL bLk          mimic: hips > lid, tongue > tip, l0..l3
import { box, loft, ring, plate, cone, ball, tube, mirror } from '../rigkit.js';
import { TAU, PI, sin, cos, abs, max, min, clamp01, smooth, limb, pose, over, strike, legAng, legKnee, moving, habit, twitch } from './common.js';

/** Many legs sticking out sideways: list = [[bone, side, step offset], ...]. A = how far they reach, up = how high they lift. */
function scuttle(P, a, list, A, up) { const f = a.df, w = 0.55 + 0.45 * a.amp; for (let i = 0; i < list.length; i++) { const l = list[i], k = legAng(a.ph + l[2], A * w, 1), lift = max(0, legKnee - 0.08) * up; P.rot(l[0], 0, l[1] * k * (f + (1 - abs(f)) * 0.4 * (f < 0 ? -1 : 1)), l[1] * lift - a.ds * k * 0.22); } }
/** Turning on the spot: the legs step round one after the other. */
function turnSteps(P, a, list) { for (let i = 0; i < list.length; i++) { const l = list[i], k = legAng(a.ph + l[2], 0.3 * a.shuf, 1); P.rot(l[0], 0, k, l[1] * max(0, legKnee - 0.08) * 0.35 * a.shuf); } }
const EYES = (b, c, bone, list, s) => { for (const [x, y, z] of list) b.add(bone, box(s, s, s * 0.7), c.eye, { at: [x, y, z], glow: 1.6, shade: 0, vary: 0 }); };

const S_LEGS = [['l0', 1, 0, 0.55, 0.13], ['l1', -1, 0.5, 0.55, 0.13], ['l2', 1, 0.5, 0.2, 0.05], ['l3', -1, 0, 0.2, 0.05], ['l4', 1, 0, -0.2, -0.04], ['l5', -1, 0.5, -0.2, -0.04], ['l6', 1, 0.5, -0.65, -0.12], ['l7', -1, 0, -0.65, -0.12]];
export const skitter = {
  h: 0.6, eye: '#c8ff5a', trim: '#c9b890', death: 'flesh', spawn: 'dig', stride: 1.35, rate: 80,
  fall: { tear: ['l0', 'l3', 'l4', 'l7'] },
  skel: [['hips', null, [0, 0.3, 0], 'middle of the body'], ['head', 'hips', [0, 0.02, 0.17], 'head, eyes, fangs'], ['ab', 'hips', [0, 0.04, -0.14], 'round back end with bone plates'], ...S_LEGS.map((l) => [l[0], 'hips', [l[1] * 0.12, 0.0, l[4]], (l[1] > 0 ? 'left' : 'right') + ' leg, one piece, reaches 0.55 sideways to the floor'])],
  build(b, c) {
    const F = '#77628a', D = '#4c3f5c';
    b.add('hips', loft([ring(-0.09, 0.12, 0.15, 7), ring(0.03, 0.17, 0.2, 7), ring(0.11, 0.09, 0.11, 7)]), F);
    b.add('ab', loft([ring(-0.13, 0.14, 0.16, 7), ring(0.04, 0.25, 0.28, 7), ring(0.18, 0.17, 0.2, 7), ring(0.25, 0.06, 0.08, 7)]), D, { at: [0, 0.05, -0.2] }).add('ab', box(0.2, 0.06, 0.3, { taper: 0.6, bevel: 0.05 }), c.trim, { at: [0, 0.29, -0.2], glow: c.tg }); for (const x of [-0.16, 0.16]) b.add('ab', box(0.13, 0.05, 0.24, { taper: 0.6, bevel: 0.03 }), c.trim, { at: [x, 0.22, -0.2], rot: [0, 0, -x * 4], glow: c.tg });
    b.add('head', box(0.2, 0.14, 0.18, { taper: 0.7, bevel: 0.05 }), F, { at: [0, 0.02, 0.06] }); EYES(b, c, 'head', [[-0.05, 0.05, 0.15], [0.05, 0.05, 0.15], [-0.09, 0.08, 0.1], [0.09, 0.08, 0.1]], 0.045); for (const x of [-1, 1]) b.add('head', tube([[x * 0.05, -0.03, 0.12], [x * 0.09, -0.08, 0.22], [x * 0.03, -0.17, 0.26]], [0.035, 0.03, 0.006], 4), c.trim, { glow: c.tg });
    for (const [n, side, , yaw] of S_LEGS) { b.add(n, tube([[0, 0, 0], [side * 0.27, 0.2, 0], [side * 0.45, -0.05, 0]], [0.045, 0.045, 0.03], 4), F, { rot: [0, -side * yaw, 0] }).add(n, tube([[side * 0.44, -0.04, 0], [side * 0.56, -0.3, 0]], [0.034, 0.006], 4), c.trim, { rot: [0, -side * yaw, 0] }); }
  },
  atk: { bite: { w: pose({ hips: [-0.95, 0, 0, 0, 0.2, -0.2], head: [-0.1], ab: [0.75], l0: [0, 0.35, 1.25], l1: [0, -0.35, -1.25], l2: [0, 0.2, 0.75], l3: [0, -0.2, -0.75], l4: [0, 0, -0.3], l5: [0, 0, 0.3], l6: [0, 0, -0.45], l7: [0, 0, 0.45] }), s: pose({ hips: [0.25, 0, 0, 0, 0.05, 0.38], head: [0.35], ab: [-0.35], l0: [0, -0.3, 0.1], l1: [0, 0.3, -0.1], l4: [0, 0.5, 0], l5: [0, -0.5, 0], l6: [0, 0.6, 0], l7: [0, -0.6, 0] }), r: pose({ hips: [0.12, 0, 0.05, 0, -0.1, 0.12], head: [0.3], ab: [0.15], l0: [0, 0.2, 0.18], l1: [0, -0.2, -0.18], l2: [0, 0, 0.2], l3: [0, 0, -0.2], l4: [0, 0, 0.2], l5: [0, 0, -0.2], l6: [0, 0, 0.2], l7: [0, 0, -0.2] }) } },
  lie: pose({ hips: [PI, 0, 0.1, 0, -0.13, 0], ab: [-0.35], head: [0.35], ...Object.fromEntries(S_LEGS.map((l, i) => [l[0], [0, l[3] * -l[1] * 0.5, l[1] * -(0.8 + (i % 3) * 0.1)]])) }),
  rise(P, t, a) { const h = sin(t * PI); P.pos('hips', 0, h * 0.26, 0).rot('hips', 0, h * 0.8 * a.side, 0); for (let i = 0; i < 8; i++) P.rot(S_LEGS[i][0], 0, sin(a.time * 34 + i * 1.7) * 0.3 * h, 0); },
  pose(P, s, a) { // dead still, then a jerk: never smooth
    const t = a.time, near = s.st === 'idle' || s.st === 'circle' || s.st === 'back'; P.rot('ab', sin(t * 3) * 0.05).rot('head', 0, twitch(a, 1, 1.6) * 0.3, 0);
    if (near) { const up = 0.35 + 0.35 * twitch(a, 2, 1.1); P.rot('l0', 0, 0.15, up).rot('l1', 0, -0.15, -(0.35 + 0.35 * twitch(a, 3, 0.9))).rot('hips', -0.16).rot('ab', 0.2 + habit(a, 1, 3.2, 0.5) * 0.5); }
    if (s.st === 'idle') { const j = twitch(a, 4, 0.8); P.rot('hips', 0, j * 0.22, 0).pos('hips', j * 0.05, twitch(a, 5, 1.4) * 0.02, 0); for (let i = 2; i < 8; i++) P.rot(S_LEGS[i][0], 0, -j * 0.22, 0); }
    if (!moving(s) && a.shuf > 0.05) turnSteps(P, a, S_LEGS);
    if (moving(s)) { const q = sin(a.ph * TAU); if (s.st === 'back' || s.st === 'circle') { P.want.l0.fill(0); P.want.l1.fill(0); } scuttle(P, a, S_LEGS, 0.5, 0.55); P.rot('hips', 0.05, q * 0.08 + a.ds * 0.75, q * 0.05).rot('head', 0, -a.ds * 0.4, 0).rot('ab', 0.1, -q * 0.18, 0); if (s.st === 'back') P.rot('l0', 0, 0.2, 0.8).rot('l1', 0, -0.2, -0.8).rot('hips', -0.25); }
    strike(P, s, s.atk && this.atk.bite, a);
  },
  stun: pose({ hips: [0, 0, 0, 0, -0.13, 0], l0: [0, 0, 0.3], l1: [0, 0, -0.3], l2: [0, 0, 0.3], l3: [0, 0, -0.3], l4: [0, 0, 0.3], l5: [0, 0, -0.3], l6: [0, 0, 0.3], l7: [0, 0, -0.3] }),
};

const C_LEGS = [['l0', 1, 0, 0.45, 0.26], ['l1', -1, 0.5, 0.45, 0.26], ['l2', 1, 0.5, 0.0, 0.02], ['l3', -1, 0, 0.0, 0.02], ['l4', 1, 0, -0.45, -0.24], ['l5', -1, 0.5, -0.45, -0.24]];
export const crawler = {
  h: 1.0, shine: 0.45, eye: '#f3ff6a', trim: '#8fa32e', death: 'flesh', spawn: 'dig', stride: 1.7, rate: 70,
  fall: { tear: ['l0', 'l3', 'mL', 'mR'] },
  skel: [['hips', null, [0, 0.42, 0], 'front shell'], ['head', 'hips', [0, 0.0, 0.4], 'head, eyes'], ['mR', 'head', [-0.13, -0.03, 0.17], 'right jaw hook'], ['mL', 'head', [0.13, -0.03, 0.17], 'left jaw hook'], ['ab', 'hips', [0, 0.06, -0.34], 'rear shell, two rings'], ['tail', 'ab', [0, 0.06, -0.5], 'thin tail joint'], ['sac', 'tail', [0, 0.02, -0.4], 'venom sac with a nozzle, swells (scale) before it spits'], ...C_LEGS.map((l) => [l[0], 'hips', [l[1] * 0.26, -0.02, l[4]], (l[1] > 0 ? 'left' : 'right') + ' leg, one piece, reaches 0.62 sideways to the floor'])],
  build(b, c) {
    const F = '#5f6b32', D = '#3a3f24';
    b.add('hips', loft([ring(-0.18, 0.24, 0.32, 8), ring(0.02, 0.36, 0.44, 8), ring(0.2, 0.26, 0.32, 8), ring(0.28, 0.1, 0.14, 8)]), F, { shade: 0.45 });
    for (const [z, k] of [[0.2, 0.8], [0.0, 1], [-0.2, 0.9]]) b.add('hips', cone(0.1 * k, 0.32 * k, 4), c.trim, { at: [0, 0.3, z - 0.05], rot: [-0.7, 0, 0], glow: c.tg }); for (const x of [-1, 1]) b.add('hips', loft([ring(-0.03, 0.17, 0.36, 7), ring(0.05, 0.1, 0.26, 7)]), c.trim, { at: [x * 0.22, 0.14, 0.02], rot: [0, 0, -x * 0.75], glow: c.tg });
    for (const [z, k] of [[-0.12, 1], [-0.38, 0.78]]) b.add('ab', loft([ring(-0.18, 0.2, 0.17, 8), ring(0.03, 0.33, 0.22, 8), ring(0.22, 0.2, 0.15, 8)]), F, { at: [0, 0, z], scale: k, shade: 0.45 }).add('ab', cone(0.09, 0.3, 4), c.trim, { at: [0, 0.25 * k, z - 0.04], rot: [-0.7, 0, 0], glow: c.tg });
    b.add('head', box(0.36, 0.22, 0.3, { taper: 0.75, bevel: 0.08 }), D, { at: [0, 0, 0.06] }); EYES(b, c, 'head', [[-0.1, 0.07, 0.2], [0.1, 0.07, 0.2], [-0.15, 0.1, 0.12], [0.15, 0.1, 0.12]], 0.06);
    for (const [n, x] of [['mR', -1], ['mL', 1]]) b.add(n, tube([[0, 0, 0], [x * 0.16, 0, 0.16], [x * 0.12, -0.01, 0.36], [-x * 0.06, -0.02, 0.46]], [0.06, 0.065, 0.045, 0.006], 5), '#c9a860');
    b.add('tail', tube([[0, 0, 0.05], [0, 0.03, -0.2], [0, 0.02, -0.42]], [0.13, 0.1, 0.09], 6), D); b.add('sac', ball(0.22, 1), '#d3e23c', { at: [0, 0.02, -0.13], scale: [1, 0.95, 1.2], glow: 0.3 }).add('sac', cone(0.08, 0.2, 5), c.trim, { at: [0, 0.02, -0.46], rot: [-PI / 2, 0, 0] });
    for (const [n, side, , yaw] of C_LEGS) b.add(n, tube([[0, 0, 0], [side * 0.34, 0.24, 0], [side * 0.62, -0.4, 0]], [0.075, 0.065, 0.008], 5), D, { rot: [0, -side * yaw, 0], top: '#6d6a3a' });
  },
  stand: pose({ ab: [0.12], tail: [0.55], sac: [0.3], mR: [0, 0.1, 0], mL: [0, -0.1, 0] }),
  atk: {
    bite: { w: pose({ hips: [-0.7, 0, 0, 0, 0.16, -0.22], head: [0.15], mR: [0, -0.95, 0], mL: [0, 0.95, 0], ab: [0.55], tail: [0.2], l0: [0, 0, 0.8], l1: [0, 0, -0.8], l4: [0, 0, -0.2], l5: [0, 0, 0.2] }), s: pose({ hips: [0.12, 0, 0, 0, 0.02, 0.5], head: [0.15], mR: [0, 0.5, 0], mL: [0, -0.5, 0], ab: [-0.1], tail: [0.1], l0: [0, 0.5, 0], l1: [0, -0.5, 0], l2: [0, 0.6, 0], l3: [0, -0.6, 0], l4: [0, 0.6, 0], l5: [0, -0.6, 0] }), r: pose({ hips: [0.15, 0, 0, 0, -0.12, 0.2], head: [0.3], mR: [0, -0.2, 0], mL: [0, 0.2, 0], ab: [-0.15], tail: [-0.1], l0: [0, 0, 0.18], l1: [0, 0, -0.18], l2: [0, 0, 0.18], l3: [0, 0, -0.18], l4: [0, 0, 0.18], l5: [0, 0, -0.18] }) },
    spit: { w: pose({ hips: [0.22, 0, 0, 0, -0.08, -0.12], head: [0.1], ab: [0.75], tail: [1.15], sac: [0.75], l0: [0, 0, 0.12], l1: [0, 0, -0.12] }), s: pose({ hips: [-0.05, 0, 0, 0, 0, 0.18], head: [-0.2], ab: [0.95], tail: [1.6], sac: [0.95] }), r: pose({ hips: [0.05, 0, 0, 0, -0.08, 0], ab: [0.1], tail: [0.1], sac: [-0.3] }) } },
  lie: pose({ hips: [0.12, 0, 0, 0, -0.2, 0], head: [0.55], mR: [0, 0.45, 0], mL: [0, -0.45, 0], ab: [-0.5, 0.35, 0], tail: [-0.5, 0.9, 0], sac: [-0.1, 0.7, 0], ...Object.fromEntries(C_LEGS.map((l) => [l[0], [0, l[3] * -l[1] * 0.6, l[1] * 0.28]])) }),
  rise(P, t, a) { const h = sin(t * PI); P.rot('hips', -0.35 * h, 0, sin(a.time * 22) * 0.14 * h).rot('tail', 0.5 * h).rot('mR', 0, -0.9 * h, 0).rot('mL', 0, 0.9 * h, 0); },
  pose(P, s, a) { // heavy front, whole tail always swaying, jaws working
    over(P, this.stand, 1); const t = a.time, clack = habit(a, 1, 2.6, 0.45), g = 0.25 + sin(t * 1.3) * 0.1; P.rot('ab', 0, sin(t * 0.9) * 0.1, 0).rot('tail', sin(t * 1.4) * 0.12, sin(t * 0.9 - 0.7) * 0.28, 0).rot('sac', 0, sin(t * 0.9 - 1.4) * 0.35, 0).pos('hips', 0, sin(t * 1.8) * 0.015, 0);
    P.rot('mR', 0, -g + (clack > 0 ? sin(t * 40) * 0.35 : 0), 0).rot('mL', 0, g - (clack > 0 ? sin(t * 40) * 0.35 : 0), 0);
    if (s.st === 'idle') { const w = sin(t * 0.8 + a.n * 9); P.rot('hips', -0.08 - habit(a, 2, 5, 1.2) * 0.25, w * 0.12, 0).pos('hips', w * 0.06, 0, 0).rot('head', 0, -w * 0.1, 0); const p = habit(a, 3, 3.1, 0.5); P.rot('l0', 0, 0, p * 0.6); }
    if (!moving(s) && a.shuf > 0.05) turnSteps(P, a, C_LEGS);
    if (moving(s)) { const k = sin(a.ph * TAU); scuttle(P, a, C_LEGS, 0.55, 0.45); P.rot('hips', 0, k * 0.1 + a.ds * 0.85, k * 0.05).rot('head', 0, -k * 0.12 - a.ds * 0.55, 0).rot('ab', 0.05, -k * 0.2 - a.ds * 0.3, 0).rot('tail', 0.1, -k * 0.3, 0).rot('sac', 0, -k * 0.25, 0); if (s.st === 'back') P.rot('hips', -0.28).rot('mR', 0, -0.5, 0).rot('mL', 0, 0.5, 0).rot('tail', 0.35); }
    strike(P, s, this.atk[s.atk] || (s.atk && this.atk.bite), a);
  },
  after(a, s) { const sp = s.atk === 'spit'; a.b.sac.scale.setScalar(sp && s.st === 'wind' ? 1 + s.t * 0.75 : sp && s.st === 'strike' ? 0.8 : sp && s.st === 'rec' ? 0.7 + 0.3 * s.t : 1 + sin(a.time * 2.2) * 0.04); },
  stun: pose({ hips: [0, 0, 0, 0, -0.16, 0], tail: [-0.4], l0: [0, 0, 0.25], l1: [0, 0, -0.25], l2: [0, 0, 0.25], l3: [0, 0, -0.25], l4: [0, 0, 0.25], l5: [0, 0, -0.25] }),
};

export const hound = {
  h: 1.1, shine: 0.45, fill: 0.36, eye: '#ff821a', trim: '#ff6a1c', death: 'flesh', spawn: 'dig', stride: 2.9, rim: '#c88a6a', rate: 60, legs: [0.34, 0.36, 0.1, 0.05, ['fR', 'fRk', 'fL', 'fLk', 'bR', 'bRk', 'bL', 'bLk'], [['chest', 0.22, 0.14], ['chest', 0.22, 0.14], ['rump', -0.26, -0.14], ['rump', -0.26, -0.14]]],
  fall: { tear: ['fRk', 'fLk', 'tail'] },
  skel: [['hips', null, [0, 0.72, 0], 'waist (narrow)'], ['chest', 'hips', [0, 0.02, 0.22], 'deep rib cage, ember mane'], ['rump', 'hips', [0, 0, -0.26], 'hind quarters'], ['head', 'chest', [0, 0.16, 0.34], 'neck, skull, upper jaw'], ['jaw', 'head', [0, -0.02, 0.14], 'lower jaw'], ['tail', 'rump', [0, 0.08, -0.2], 'whip tail, ember tip'],
    ...[['fR', 'chest', -0.17, 0.14], ['fL', 'chest', 0.17, 0.14], ['bR', 'rump', -0.16, -0.14], ['bL', 'rump', 0.16, -0.14]].flatMap(([n, p, x, z]) => [[n, p, [x, n[0] === 'f' ? -0.02 : 0, z], (n[0] === 'f' ? 'front' : 'hind') + ' leg, upper'], [n + 'k', n, [0, -0.34, 0], 'lower leg, paw']])],
  build(b, c) {
    const F = '#6b6066', D = '#4a4147', E = '#ff7a24';
    b.add('hips', box(0.26, 0.28, 0.42, { taper: 0.75, bevel: 0.07 }), F).add('rump', box(0.32, 0.34, 0.42, { taper: 0.7, bevel: 0.09 }), F, { at: [0, 0.0, -0.06] });
    b.add('chest', loft([ring(-0.24, 0.13, 0.22, 8, 0, 0.05), ring(-0.02, 0.24, 0.31, 8, 0, 0.06), ring(0.2, 0.18, 0.27, 8, 0, 0.05), ring(0.27, 0.07, 0.17, 8, 0, 0.02)]), F);
    for (const [z, k] of [[-0.1, 0.9], [0.04, 1], [0.18, 0.95]]) for (const x of [-1, 1]) b.add('chest', box(0.03, 0.28 * k, 0.05), E, { at: [x * 0.225 * k, -0.04, z + 0.02], rot: [0.25, 0, -x * 0.16], glow: 1.1, shade: 0.1 });
    for (let i = 0; i < 5; i++) b.add(i < 3 ? 'chest' : i < 4 ? 'hips' : 'rump', cone(0.075 - i * 0.006, 0.34 - i * 0.045, 4), c.trim, { at: [0, i < 3 ? 0.3 - i * 0.01 : 0.2, i < 3 ? 0.24 - i * 0.18 : -0.04], rot: [-0.95, 0, 0], glow: 1.0, shade: 0.6 });
    b.add('head', tube([[0, -0.06, -0.12], [0, 0.03, 0.06]], [0.17, 0.12], 7), F).add('head', box(0.24, 0.2, 0.26, { taper: 0.75, bevel: 0.05 }), F, { at: [0, 0.07, 0.12] }).add('head', box(0.15, 0.1, 0.3, { taper: 0.8, bevel: 0.03 }), D, { at: [0, 0.05, 0.36] }); for (const x of [-1, 1]) { b.add('head', cone(0.05, 0.24, 4), D, { at: [x * 0.1, 0.22, 0.02], rot: [-0.75, 0, -x * 0.35] }); b.add('head', cone(0.022, 0.09, 4), '#e8dcc0', { at: [x * 0.05, -0.03, 0.47], rot: [PI, 0, 0] }); } EYES(b, c, 'head', [[-0.09, 0.12, 0.25], [0.09, 0.12, 0.25]], 0.065);
    b.add('jaw', box(0.14, 0.06, 0.32, { taper: 0.9 }), D, { at: [0, -0.05, 0.18] }).add('jaw', box(0.09, 0.03, 0.26), E, { at: [0, -0.012, 0.16], glow: 1.2 });
    b.add('tail', tube([[0, 0, 0], [0, 0.05, -0.22], [0, 0.0, -0.45]], [0.05, 0.035, 0.02], 4), D).add('tail', cone(0.055, 0.2, 4), c.trim, { at: [0, -0.02, -0.52], rot: [-PI / 2, 0, 0], glow: 1.1 });
    for (const n of ['fR', 'fL', 'bR', 'bL']) { const h = n[0] === 'b'; b.add(n, limb(0.38, h ? 0.13 : 0.11, 0.07, 6), F).add(n + 'k', limb(0.33, 0.065, 0.045, 5), D).add(n + 'k', box(0.12, 0.07, 0.17, { taper: 0.8 }), D, { at: [0, -0.33, 0.03] }); }
  },
  stand: pose({ head: [0.25], jaw: [0.12], tail: [0.35], fR: [0.05, 0, -0.06], fL: [-0.05, 0, 0.06], bR: [-0.5, 0, -0.06], bRk: [0.85], bL: [-0.4, 0, 0.06], bLk: [0.7] }),
  atk: {
    bite: { w: pose({ hips: [-0.38, 0, 0, 0, 0, -0.25], chest: [-0.4], head: [-0.65], jaw: [0.95], tail: [0.8], fR: [0.35], fRk: [0.2], fL: [-0.55], fLk: [0.8], bR: [-0.65], bRk: [1.3], bL: [-0.55], bLk: [1.2] }), s: pose({ hips: [0.05, 0, 0, 0, 0, 0.42], chest: [0.25], head: [0.35], jaw: [0], tail: [-0.2], fR: [-0.6], fRk: [0.5], fL: [-0.4], fLk: [0.4], bR: [0.65], bRk: [0.1], bL: [0.5], bLk: [0.2] }), r: pose({ hips: [0.05, 0, 0, 0, 0, 0.2], chest: [0.3], head: [0.45, 0.35, 0], jaw: [0.45], tail: [-0.1], fR: [-0.5], fRk: [0.7], fL: [-0.3], fLk: [0.6], bR: [0.1], bRk: [0.6], bL: [0], bLk: [0.6] }) },
    lunge: { w: pose({ hips: [0.3, 0, 0, 0, 0, -0.6], chest: [0.12], rump: [-0.1], head: [-0.5], jaw: [0.6], tail: [1.3], fR: [-1.5, 0, -0.25], fRk: [0.3], fL: [-1.45, 0, 0.25], fLk: [0.3], bR: [-0.75, 0, -0.2], bRk: [1.15], bL: [-0.6, 0, 0.2], bLk: [1.05] }), s: pose({ hips: [-0.05, 0, 0, 0, 0.25, 0], chest: [-0.15], rump: [0.25], head: [-0.05], jaw: [1.0], tail: [-0.3], fR: [-1.45, 0, -0.1], fRk: [0.1], fL: [-1.6, 0, 0.1], fLk: [0.15], bR: [1.25], bRk: [0.15], bL: [1.05], bLk: [0.25] }), r: pose({ hips: [0.12], chest: [0.2], head: [0.35], jaw: [0.55], tail: [0.4], fR: [-0.95, 0, -0.2], fRk: [0.6], fL: [-0.85, 0, 0.2], fLk: [0.5], bR: [-0.7], bRk: [1.5], bL: [-0.4], bLk: [1.3] }) } },
  lie: pose({ hips: [0, 0, 0.35, 0, -0.5, 0], chest: [0.2, 0.55, 0], rump: [0, -0.75, 0], head: [0.75, 0.9, 0], tail: [-0.4, 1.3, 0], fR: [-1.5, 0, 0], fRk: [2.3], fL: [-1.3, 0, 0], fLk: [2.2], bR: [-1.5, 0, 0], bRk: [2.4], bL: [-1.4, 0, 0], bLk: [2.3] }),
  rise(P, t, a) { const h = sin(t * PI), f = 1 - smooth((t - 0.1) / 0.4), shake = smooth((t - 0.55) / 0.15) * (1 - smooth((t - 0.85) / 0.15)); P.rot('hips', -0.3 * h * (1 - f)).rot('chest', 0, 0, sin(a.time * 38) * 0.3 * shake).rot('head', -0.3 * h, 0, sin(a.time * 38 + 1) * 0.45 * shake).rot('rump', 0, 0, sin(a.time * 38 - 1) * 0.25 * shake); },
  reel(P, j, a) { P.rot('jaw', 0.8 * j).rot('chest', -0.2 * j, 0.5 * j * a.side, 0).rot('fR', -0.7 * j).rot('fL', -0.4 * j); },
  pose(P, s, a) {
    over(P, this.stand, 1); const t = a.time, n = sin(t * 4.2), low = s.st === 'idle' || s.st === 'circle' || s.st === 'back', snarl = habit(a, 1, 3.4, 0.8); P.rot('chest', n * 0.03).rot('jaw', n * 0.08 + snarl * 0.35 + (snarl > 0.3 ? sin(t * 50) * 0.05 : 0)).rot('tail', 0, sin(t * 2.2) * 0.3, 0);
    if (low) P.rot('chest', 0.16).rot('head', 0.2 - snarl * 0.25).rot('rump', -0.06); // head under the shoulders, always at you
    if (s.st === 'idle') { const w = sin(t * 1.1 + a.n * 9), p = habit(a, 2, 4.2, 0.7); P.pos('hips', w * 0.05, 0, 0).rot('hips', 0, w * 0.1, w * 0.04).rot('head', 0, -w * 0.12, 0).rot('fL', -p * 0.7).rot('fLk', p * 0.9); }
    if (!moving(s) && a.shuf > 0.05) for (let i = 0; i < 4; i++) { const g = this.gait[i], q = max(0, sin((a.ph + i * 0.25) * TAU)) * a.shuf; P.rot(g[0], -0.4 * q).rot(g[1], 0.7 * q); }
    if (moving(s)) { // slow: four legs one after another, stalking. fast: a lope, front pair and hind pair, the back bending in between
      const q = a.ph * TAU, S = this.gait, r = a.run, sl = 1 - r; for (let i = 0; i < 4; i++) { const g = S[i]; P.want[g[0]].fill(0); P.want[g[1]].fill(0); const l = legAng(a.ph + g[2] + (g[6] - g[2]) * sl, g[3] * (0.62 + 0.38 * r), 0.8 + 0.55 * r); P.rot(g[0], (a.df < -0.3 ? -l : l) + g[4]).rot(g[1], legKnee + g[5]); }
      const k = cos(q); P.rot('hips', sin(q + 0.6) * 0.13 * r, a.ds * 1.1, 0).rot('chest', -k * 0.16 * r, -a.ds * 0.45 + sin(q) * 0.1 * sl, 0).rot('rump', k * 0.26 * r, -sin(q) * 0.12 * sl, 0).rot('head', (-0.12 + k * 0.2) * r, -a.ds * 0.7, 0).rot('tail', (0.3 - k * 0.45) * r).rot('jaw', (0.2 + k * 0.12) * r).pos('hips', 0, 0.07 * r * max(0, sin(q - 0.5)), 0); }
    strike(P, s, this.atk[s.atk] || (s.atk && this.atk.bite), a); if (s.st === 'strike' && s.atk === 'lunge') P.pos('hips', 0, sin(clamp01(s.t) * PI) * 0.25, 0); if (s.st === 'wind' && s.atk === 'lunge') P.rot('rump', 0, sin(t * 13) * 0.1 * s.t, 0);
    if (s.st === 'rec' && s.atk === 'lunge') { const k = 1 - smooth(s.t * 3); P.rot('hips', 0, 0.5 * k * a.side, 0).rot('head', 0, -0.4 * k * a.side, 0); } // slides round after landing
  },
  gait: [['fR', 'fRk', 0, 0.72, -0.05, 0.05, 0.25], ['fL', 'fLk', 0.12, 0.72, -0.05, 0.05, 0.75], ['bR', 'bRk', 0.52, 0.75, -0.2, 0.35, 0], ['bL', 'bLk', 0.64, 0.75, -0.2, 0.35, 0.5]],
};

const M_LEGS = [['l0', 1, 0, 0.5, 0.22], ['l1', -1, 0.5, 0.5, 0.22], ['l2', 1, 0.5, -0.5, -0.22], ['l3', -1, 0, -0.5, -0.22]];
export const mimic = {
  h: 1.2, eye: '#ffb13d', trim: '#6a6a70', death: 'bones', spawn: 'chest', stride: 1.9, rate: 55, flinch: 'lid', rim: '#8a7a68', rimP: 0.25,
  skel: [['hips', null, [0, 0.27, 0], 'the box: base, bands, lower teeth'], ['lid', 'hips', [0, 0.28, -0.35], 'the lid (hinge at the back edge), upper teeth, eyes'], ['tongue', 'hips', [0, 0.2, 0.05], 'tongue, back half'], ['tip', 'tongue', [0, 0.02, 0.4], 'tongue, front half'], ...M_LEGS.map((l) => [l[0], 'hips', [l[1] * 0.42, -0.16, l[4]], 'bony leg; folded away (tiny) while it plays chest'])],
  build(b, c) {
    const W = '#7a4f2c', W2 = '#694224', I = c.elite ? c.trim : '#5c5c62', T = '#e9dcb8';
    // closed it is exactly a plain wooden chest: 1.1 wide, 0.7 deep, 0.8 high
    b.add('hips', box(1.06, 0.54, 0.66), W, { shade: 0.25 }); for (const y of [-0.09, 0.09]) b.add('hips', box(1.07, 0.012, 0.67), '#3d2716', { at: [0, y, 0] }); for (const x of [-0.36, 0.36]) b.add('hips', box(0.1, 0.55, 0.7), I, { at: [x, 0, 0], glow: 0 }); b.add('hips', box(1.1, 0.07, 0.7), I, { at: [0, -0.235, 0] });
    const arch = (w, d, h, x0) => { const n = 6, A = []; for (let i = 0; i <= n; i++) { const q = PI * i / n; A.push([cos(q) * d / 2, sin(q) * h]); } return loft([-w / 2, w / 2].map((x) => A.map(([z, y]) => [x + x0, y, z]))); };
    b.add('lid', arch(1.06, 0.66, 0.24, 0), W2, { at: [0, 0, 0.35], shade: 0.1 }); for (const x of [-0.36, 0.36]) b.add('lid', arch(0.1, 0.7, 0.262, x), I, { at: [0, -0.005, 0.35] }); b.add('hips', box(0.17, 0.17, 0.05, { bevel: 0.02 }), I, { at: [0, 0.18, 0.345] }).add('hips', box(0.04, 0.07, 0.06), '#17100e', { at: [0, 0.17, 0.35] });
    // inside, hidden while shut
    b.add('hips', box(0.94, 0.02, 0.54), '#5a1418', { at: [0, 0.275, 0], glow: 0.25 }).add('lid', box(0.94, 0.02, 0.5), '#5a1418', { at: [0, 0.004, 0.35], glow: 0.25 });
    for (let i = 0; i < 6; i++) { const x = -0.42 + i * 0.168; b.add('hips', cone(0.055, 0.15, 4), T, { at: [x, 0.345, 0.2], glow: 0.15 }); if (i < 5) b.add('lid', cone(0.055, 0.17, 4), T, { at: [x + 0.084, -0.08, 0.6], rot: [PI, 0, 0], glow: 0.15 }); }
    for (const x of [-0.42, 0.42]) for (const z of [-0.05, 0.1]) b.add('hips', cone(0.05, 0.15, 4), T, { at: [x, 0.33, z], glow: 0.15 });
    b.add('lid', ball(0.09, 0), c.eye, { at: [-0.2, 0.06, 0.26], glow: 1.5 }).add('lid', ball(0.065, 0), c.eye, { at: [0.12, 0.06, 0.22], glow: 1.5 }).add('lid', ball(0.045, 0), c.eye, { at: [0.3, 0.06, 0.3], glow: 1.5 });
    b.add('tongue', loft([ring(-0.03, 0.14, 0.24, 6, 0, 0.18), ring(0.04, 0.11, 0.22, 6, 0, 0.18)]), '#a83a4a').add('tip', loft([ring(-0.03, 0.12, 0.24, 6, 0, 0.2), ring(0.03, 0.09, 0.22, 6, 0, 0.2)]), '#c04a5a');
    for (const [n, side, , yaw] of M_LEGS) b.add(n, tube([[0, 0, 0], [side * 0.28, 0.26, 0], [side * 0.4, -0.12, 0.04], [side * 0.5, -0.49, 0]], [0.08, 0.09, 0.07, 0.01], 5), '#c9b48a', { rot: [0, -side * yaw, 0], shade: 0.4 });
  },
  up: pose({ hips: [0, 0, 0, 0, 0.38, 0], lid: [-0.75], tongue: [-0.1], tip: [0.35] }),
  atk: { bite: { w: pose({ hips: [-0.55, 0, 0, 0, 0.52, -0.28], lid: [-1.75], tongue: [-0.75], tip: [-0.7], l0: [0, 0, 0.35], l1: [0, 0, -0.35], l2: [0, 0.3, -0.2], l3: [0, -0.3, 0.2] }), s: pose({ hips: [0.3, 0, 0, 0, 0.42, 0.65], lid: [0.0], tongue: [0], tip: [0, 0, 0, 0, 0, -0.3], l0: [0, 0.5, 0.1], l1: [0, -0.5, -0.1], l2: [0, 0.6, 0], l3: [0, -0.6, 0] }), r: pose({ hips: [0.22, 0, 0.08, 0, 0.26, 0.2], lid: [-0.55], tongue: [-0.05], tip: [0.75, 0.2, 0, 0, 0, 0.12], l0: [0, 0, 0.28], l1: [0, 0, -0.28], l2: [0, 0, 0.28], l3: [0, 0, -0.28] }) } },
  reel(P, j) { P.rot('lid', -0.7 * j).rot('tip', 0.6 * j, 0.9 * j, 0).rot('l0', 0, 0, 0.5 * j).rot('l1', 0, 0, -0.5 * j); },
  pose(P, s, a) {
    const t = a.time; if (a.awake) a.op = min(1, (a.op || 0) + (a.time - (a.lt ?? a.time)) * 5); else a.op = 0; a.lt = a.time; let open = a.op; if (s.st === 'lie') { a.awake = false; open = 0; } if (s.st === 'spawn') { open = clamp01((s.t - 0.35) / 0.4); if (s.t < 0.35) P.rot('hips', 0, 0, sin(t * 60) * 0.05).rot('lid', -0.12 * abs(sin(t * 38))); if (s.t > 0.95) { a.awake = true; a.op = 1; } } a.open = open;
    if (!open) return; const pant = sin(t * 4.2), lick = habit(a, 1, 3.6, 1.1); over(P, this.up, open); P.rot('lid', pant * 0.12 * open - sin(min(1, open) * PI) * 1.1).rot('tongue', -lick * 0.25).rot('tip', pant * 0.12 - lick * 0.9, sin(t * 1.7) * 0.3 + lick * sin(t * 6) * 0.8, 0).pos('hips', 0, pant * 0.02, 0);
    if (s.st === 'idle') { const w = twitch(a, 2, 0.7), c = habit(a, 3, 4.4, 0.35); P.rot('hips', 0, w * 0.2, w * 0.06).rot('l0', 0, -w * 0.2, 0).rot('l1', 0, -w * 0.2, 0).rot('l2', 0, -w * 0.2, 0).rot('l3', 0, -w * 0.2, 0).rot('lid', c * 0.7); }
    if (!moving(s) && a.shuf > 0.05) turnSteps(P, a, M_LEGS);
    if (moving(s)) { const q = a.ph * TAU, k = sin(q); scuttle(P, a, M_LEGS, 0.6, 0.5); P.rot('hips', 0.1 * a.df, k * 0.1 + a.ds * 0.6, k * 0.1).rot('lid', (-0.35 + cos(2 * q) * 0.4) * (0.4 + 0.6 * a.run)).rot('tongue', cos(2 * q) * 0.12).rot('tip', 0.1, -k * 0.5, 0).pos('hips', 0, abs(k) * 0.08 * a.run, 0); if (s.st === 'back') P.rot('hips', -0.2).rot('lid', -0.4); }
    strike(P, s, s.atk && this.atk.bite, a);
  },
  after(a, s) { const k = max(0.0001, smooth((a.open || 0) * 1.6)); for (let i = 0; i < 4; i++) a.b[M_LEGS[i][0]].scale.setScalar(k); const q = k < 0.05 ? 0.0001 : 1; a.b.tongue.scale.setScalar(q); },
  stun: pose({ hips: [0.1, 0, 0.1, 0, 0.2, 0], lid: [-1.2], tip: [0.8, 0.4, 0], l0: [0, 0, 0.35], l1: [0, 0, -0.35], l2: [0, 0, 0.35], l3: [0, 0, -0.35] }),
};
