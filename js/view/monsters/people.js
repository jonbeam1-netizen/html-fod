// The human-shaped ones: Bone Walker, Bone Archer, Corpse Raiser, Ghoul, Grave Brute, Pit Guard, Hollow Sentinel, Rot Hulk, Grave Robber.
// Bones: root > pelvis > spine_01 > spine_02 > spine_03 > neck_01 > Head;  spine_03 > clavicle > upperarm > lowerarm > hand > grip (each _l and _r);  pelvis > thigh > calf > foot > ball (_l, _r).
//   Extra bones per kind (name, parent, rest position from the parent's joint, what it moves) are the `extra:` lines below: walker jaw, wep; archer bow > str, arw, tail; raiser robe, ring > s0..s3; ghoul jaw, rag;
//   brute wep; pitguard wep; sentinel wep, shield; hulk glob; robber sack, c0..c3.
// They share the bones of assets/anim/bodies.json and move by clips (human.js). What makes each one itself: body (proportions), add / addMove (how it carries itself), gait, tempo, habits in pose().
// Shapes are stand-ins in T-pose, one lump per bone, so that they can break apart. The look to sculpt: docs/MONSTERS.md.
import { box, loft, ring, plate, cone, ball, tube } from '../rigkit.js';
import { HUMAN_PARTS, HUMAN_SMALL } from './fall.js';
import { TAU, PI, sin, cos, abs, max, min, clamp01, smooth, limb, torn, skull, pose, habit, moving } from './common.js';
import { stepOf } from './human.js';
const BONE = '#d9cba6', BONE2 = '#b3a079', DARK = '#2b211c', SIDES = [['_l', 1], ['_r', -1]];
const eyes = (b, c, x, y, z, s) => { for (const k of [-x, x]) b.add('Head', box(s, s * 0.7, s * 0.6), c.eye, { at: [k, y, z], glow: 1.6, shade: 0, vary: 0 }); };
/** Bones only: pelvis, ribs, arms, legs. */
function bones(b, c, { col = BONE, t = 1 } = {}) {
  const sh = b.at('upperarm_l'), top = b.at('spine_03'), w = sh.x;
  b.add('pelvis', box(0.3, 0.15, 0.2, { taper: 1.25 }), BONE2, { at: [0, 0.03, 0.03] }).add('spine_01', box(0.09, 0.2, 0.1), BONE2, { at: [0, 0.06, 0] });
  b.add('spine_03', box(0.24, 0.3, 0.16), DARK, { at: [0, 0.0, -0.02] }); for (const [y, x, z] of [[-0.13, 0.32, 0.23], [-0.03, 0.39, 0.28], [0.07, 0.42, 0.27]]) b.add('spine_03', box(x, 0.06, z, { bevel: 0.07 }), col, { at: [0, y, 0], shade: 0.1 });
  b.add('spine_03', box(w * 2 + 0.02, 0.07, 0.11), col, { at: [0, sh.y - top.y + 0.01, -0.06] }); if (c.ally) b.add('spine_03', box(0.18, 0.2, 0.3), c.eye, { at: [0, -0.03, 0], glow: 1.2, shade: 0 });
  for (const [s, x] of SIDES) { b.limb('upperarm' + s, 'lowerarm' + s, 0.055 * t, 0.042 * t, col, { n: 5 }).add('lowerarm' + s, box(0.1, 0.09, 0.1), BONE2).limb('lowerarm' + s, 'hand' + s, 0.048 * t, 0.038 * t, col, { n: 5 }).add('hand' + s, box(0.14, 0.09, 0.11), BONE2, { at: [0.07 * x, -0.01, 0] });
    b.limb('thigh' + s, 'calf' + s, 0.07 * t, 0.05 * t, col, { n: 5 }).add('calf' + s, box(0.12, 0.11, 0.13), BONE2).limb('calf' + s, 'foot' + s, 0.056 * t, 0.042 * t, col, { n: 5 }).add('foot' + s, box(0.12, 0.08, 0.26, { taper: [0.8, 0.7] }), BONE2, { at: [0, -0.06, 0.07] }); }
}
/** Flesh or cloth: one tapering lump per bone. k: thickness, c: colours */
function meat(b, k, { leg, boot, arm, fore = arm, hand, torso, belly = torso, foot = 1, fist = 1, chest = 1 }) {
  const w = b.at('upperarm_l').x, P = b.at('pelvis'), S1 = b.at('spine_01'), S3 = b.at('spine_03'), N = b.at('neck_01');
  b.add('pelvis', loft([ring(-0.12, 0.15 * k, 0.13 * k, 8), ring(0.05, 0.17 * k, 0.14 * k, 8), ring(S1.y - P.y + 0.03, 0.16 * k, 0.13 * k, 8)]), leg, { at: [0, 0, 0.03] });
  b.add('spine_01', loft([ring(-0.03, 0.15 * k, 0.125 * k, 8), ring(S3.y - S1.y - 0.05, 0.18 * k * chest, 0.14 * k * chest, 8)]), belly, { shade: 0.35 });
  b.add('spine_03', loft([ring(-0.12, 0.17 * k * chest, 0.14 * k * chest, 8), ring(0.04, max(w * 0.82, 0.2 * k), 0.165 * k * chest, 8), ring(N.y - S3.y - 0.02, w * 0.66, 0.12 * k, 8, 0, -0.03), ring(N.y - S3.y + 0.04, 0.07 * k, 0.07 * k, 8, 0, -0.01)]), torso, { shade: 0.35 });
  for (const [s, x] of SIDES) { b.limb('upperarm' + s, 'lowerarm' + s, 0.085 * k, 0.066 * k, arm, { over: 0.06 }).limb('lowerarm' + s, 'hand' + s, 0.066 * k, 0.062 * k, fore, { over: 0.05 }).add('hand' + s, box(0.16 * fist, 0.11 * fist, 0.13 * fist, { bevel: 0.02 }), hand, { at: [0.08 * x * fist, -0.012, 0] });
    b.limb('thigh' + s, 'calf' + s, 0.11 * k, 0.08 * k, leg, { over: 0.05 }).limb('calf' + s, 'foot' + s, 0.085 * k, 0.065 * k, boot, { over: 0.05 }).add('foot' + s, box(0.13 * foot, 0.1, 0.27 * foot, { taper: [0.8, 0.7], bevel: 0.03 }), boot, { at: [0, -0.053, 0.06 * foot] }); }
}
const POSE = pose, HUMANS = { parts: HUMAN_PARTS, partsSmall: HUMAN_SMALL };
const heap = (o) => Object.entries(o);

// ---------- the dead of the crypt ----------
export const walker = { ...HUMANS, blade: ['wep', 0, 0.97], h: 1.8, eye: '#ffb13d', trim: '#8a4526', death: 'bones', stride: 2, idle: 'm_zidle', gait: 'dead2', arms: 0.35, order: ['Head', 'spine_03', 'pelvis', 'wep'],
  body: { torso: 0.97, arm: 1.08, hip: 0.95 }, extra: [['jaw', 'Head', [0.02, 0.0, 0.05], 'crooked jaw'], ['wep', 'grip_r', [0, 0, 0], 'rusty blade']],
  // a heap: skull rolled off, one arm and one shin apart; they rattle back together before it stands up
  heap: heap({ head: [0.6, 1.2, 0, 0.34, -0.02, -0.12], aR: [0, 0.6, 0, -0.22, -0.04, 0.24], aL: [0, -0.9, 0, 0.2, -0.05, -0.3], kR: [0, 1.0, 0, -0.26, 0, 0.12], kL: [0, -0.5, 0, 0.12, 0, 0.18], chest: [0, 0.35, 0, 0, 0, 0] }),
  add: POSE({ belly: [-0.12], chest: [-0.12, 0.06, 0.05], head: [-0.15, -0.1, 0.16], cR: [0, 0, 0.12] }), addMove: POSE({ chest: [0.02], head: [-0.14], aL: [-0.35, 0, 0.15] }),
  build(b, c) {
    bones(b, c); skull(b, 'Head', BONE, c, { s: 1.08, eye: 0.055 }); // the crooked jaw hangs off one side
    b.add('jaw', box(0.21, 0.09, 0.16, { taper: 1.15 }), BONE2, { at: [0.045, -0.07, 0.08], rot: [0.25, 0.1, -0.38] }).add('jaw', box(0.16, 0.035, 0.1), '#efe6cb', { at: [0.03, -0.018, 0.11], rot: [0.25, 0.1, -0.38] });
    b.add('upperarm_r', loft([ring(-0.1, 0.16, 0.16, 6), ring(0.05, 0.12, 0.12, 6), ring(0.1, 0.05, 0.05, 6)]), c.trim, { at: [0.0, 0.05, 0], rot: [0, 0, 0.5], glow: c.tg });
    b.add('pelvis', plate([[-0.16, 0.06], [0.16, 0.06], [0.14, -0.3], [0.06, -0.22], [-0.02, -0.4], [-0.09, -0.25], [-0.15, -0.32]], 0.03), '#6e2f26', { at: [0, 0.03, 0.14] }).add('pelvis', plate([[-0.15, 0.06], [0.15, 0.06], [0.1, -0.34], [0.02, -0.24], [-0.12, -0.38]], 0.03), '#542620', { at: [0, 0.03, -0.09] });
    b.add('wep', box(0.045, 0.26, 0.05), '#4a3326').add('wep', plate([[-0.05, 0.12], [0.07, 0.12], [0.13, 0.45], [0.09, 0.5], [0.14, 0.56], [0.17, 0.86], [-0.02, 0.96], [-0.06, 0.6]], 0.03).rotateY(-PI / 2), '#a8623a', { top: '#c98d60', glow: c.tg * 0.6 }); },
  atk: { slash: { c: 'm_chop', w: [0, 0.54], s: [0.54, 0.76], r: [0.76, 0.88], aw: POSE({ chest: [-0.12, -0.25, 0], head: [0.1, 0.15, 0], aL: [-0.5, 0, 0.3] }), as: POSE({ chest: [0.2, 0.1, 0] }), ar: POSE({ chest: [0.22, 0, 0.08], head: [0.2, 0, 0.2] }) } },
  pose(P, s, a) { const t = a.time, k = stepOf(a); P.rot('jaw', 0.06 + sin(t * 1.7) * 0.06 + (s.st === 'wind' ? 0.4 * s.t : 0) + abs(k) * 0.12 * a.run2); if (a.run2) { P.rot('chest', 0, -k * 0.1, k * 0.13).rot('head', 0, 0, -k * 0.18); } // the whole body rolls over the lame leg
    else if (s.st === 'idle') { P.rot('head', 0, habit(a, 1, 5, 1.6) * 0.5 - habit(a, 2, 7, 1.3) * 0.5, habit(a, 3, 6, 0.9) * 0.4).rot('aR', 0, 0, 0).rot('eR', -habit(a, 4, 8, 1.1) * 0.5); const h = habit(a, 5, 9, 0.5); P.rot('jaw', abs(sin(t * 26)) * 0.3 * h); } },
};

export const archer = { ...HUMANS, h: 1.8, eye: '#ff5a3a', trim: '#a02a22', death: 'bones', stride: 2, idle: 'm_idle', gait: 'hero', arms: 0.6, order: ['Head', 'spine_03', 'pelvis', 'bow'],
  body: { leg: 1.05, torso: 0.95, arm: 1.1, sh: 0.86, hip: 0.85 }, extra: [['bow', 'grip_l', [0, 0, 0], 'bow, stands along the grip, belly forward'], ['str', 'bow', [0, 0, -0.2], 'bowstring drawn as a V 0.5 deep; the code squashes it flat (scale z)'], ['arw', 'bow', [0, 0, 0], 'arrow, hidden by scale'], ['tail', 'spine_03', [0, 0.05, -0.16], 'torn cloak tail']],
  heap: heap({ head: [0.3, -1.4, 0, -0.3, -0.02, -0.2], aR: [0, 0.6, 0, -0.3, -0.04, 0.1], kL: [0, 1.3, 0, 0.25, 0, 0.1], eL: [0, 0.4, 0, 0.1, 0, 0.1] }), add: POSE({ chest: [0.04], head: [0.08], aL: [-0.25, 0, 0.12] }), addMove: POSE({ chest: [0.12], head: [-0.08] }),
  build(b, c) {
    bones(b, c, { t: 0.92 }); skull(b, 'Head', BONE, c, { s: 0.96, eye: 0.055, jaw: true });
    b.add('Head', loft([ring(-0.1, 0.22, 0.19, 8, 0, -0.07), ring(0.1, 0.225, 0.19, 8, 0, -0.06), ring(0.3, 0.18, 0.17, 8, 0, -0.06), ring(0.42, 0.05, 0.08, 8, 0, -0.18)]), c.trim, { shade: 0.45, glow: c.tg * 0.4, at: [0, 0, -0.02] });
    b.add('spine_03', loft([ring(0.02, 0.28, 0.17, 8, 0, -0.03), ring(0.12, 0.27, 0.16, 8, 0, -0.05), ring(0.2, 0.13, 0.12, 8, 0, -0.02)]), c.trim, { shade: 0.3, glow: c.tg * 0.3 }).add('tail', loft([torn(-0.62, 0.27, 0.05, 0.14, 8, 0, -0.06), ring(0, 0.25, 0.05, 8), ring(0.08, 0.2, 0.05, 8)]), c.trim, { shade: 0.5, glow: c.tg * 0.3 });
    b.add('spine_02', box(0.14, 0.5, 0.12, { taper: 1.2 }), '#6a4a30', { at: [-0.12, 0.12, -0.26], rot: [0, 0, 0.35] }); for (const x of [-0.05, 0.03]) b.add('spine_02', box(0.03, 0.2, 0.09), '#e6ddc4', { at: [-0.22 + x, 0.44, -0.26], rot: [0, 0, 0.35] });
    b.add('bow', tube([[0, -0.86, -0.2], [0, -0.66, 0.02], [0, -0.3, 0.1], [0, 0, 0.02], [0, 0.3, 0.1], [0, 0.66, 0.02], [0, 0.86, -0.2]], [0.018, 0.04, 0.05, 0.04, 0.05, 0.04, 0.018], 4), BONE, { shade: 0 }).add('bow', box(0.07, 0.2, 0.07), '#6a2a22', { at: [0, 0, 0.02] });
    for (const y of [-1, 1]) b.add('str', tube([[0, 0.86 * y, 0], [0, 0, -0.5]], 0.011, 3), '#efe6cb', { glow: 0.5 });
    b.add('arw', limb(0.95, 0.017, 0.017, 4).rotateX(PI / 2), '#e6ddc4', { at: [0, 0, 0.25], glow: 0.2 }).add('arw', cone(0.05, 0.16, 4), c.eye, { at: [0, 0, 0.3], rot: [PI / 2, 0, 0], glow: 1.3 }); },
  atk: { shoot: { c: 'm_bow', w: [0.1, 1.2], s: [1.2, 1.33], r: [1.33, 1.6], free: 0.5, aw: POSE({ head: [0.06] }) } },
  pose(P, s, a) { const t = a.time, k = stepOf(a); P.rot('tail', -0.15 - 0.5 * a.run2 + sin(t * 2.2) * 0.05 + abs(k) * 0.12 * a.run2, 0, k * 0.1 * a.run2); if (s.st === 'idle') P.rot('head', 0, habit(a, 1, 4, 1.8) * 0.6 - habit(a, 2, 5, 1.6) * 0.6, 0).rot('chest', habit(a, 3, 8, 1.2) * 0.12); if (a.run2) P.rot('chest', 0, 0, k * 0.06); },
  after(a, s) { // the string runs to the drawing hand; the arrow only exists while drawing
    const b = a.b, w = s.st === 'wind', an = a.an; let z = 0.02; if (w && s.t > 0.55 && an) { an.gripOf('l', G, GQ); const h = LIBI('hand_r') * 3, x = an.Mp[h] - G[0], y = an.Mp[h + 1] - G[1], q = an.Mp[h + 2] - G[2], d = Math.hypot(x, y, q); z = min(1.35, max(0.02, (d - 0.24) / 0.5)) * smooth((s.t - 0.55) / 0.12); } b.str.scale.z = z; const on = w && s.t > 0.42; b.arw.scale.setScalar(on ? 1 : 0.0001); b.arw.position.z = 0.42 - 0.5 * z; },
  onDie(a) { a.b.arw.scale.setScalar(0.0001); a.b.str.scale.setScalar(0.0001); },
};
import { LIB } from './frame.js';
const G = [0, 0, 0], GQ = new Float32Array(8), LIBI = (n) => LIB.idx[n];

const FLAME = '#8dff4f';
export const raiser = { ...HUMANS, h: 2.1, eye: FLAME, trim: '#6a3f96', death: 'bones', stride: 2, rim: '#9d8fd0', idle: 'm_idle', gait: 'hero', arms: 0.85, idleRate: 0.7, order: ['Head', 'spine_03', 'robe', 's0', 's1'],
  body: { leg: 1.1, torso: 1.08, arm: 1.22, neck: 1.7, sh: 0.98 }, extra: [['robe', 'pelvis', [0, 0.05, 0], 'skirt of the robe, hides the legs'], ['ring', 'root', [0, 1.75, 0], 'nothing, turns the four skulls'], ...[0, 1, 2, 3].map((i) => ['s' + i, 'ring', [sin(i / 4 * TAU) * 0.86, 0, cos(i / 4 * TAU) * 0.86], 'floating skull, faces outwards'])],
  heap: heap({ head: [0.3, 1.4, 0, 0.3, 0, -0.2] }), add: POSE({ chest: [0.16], neck: [0.25], head: [-0.25], aR: [-0.5, 0, -0.25], eR: [-0.75], aL: [-0.5, 0, 0.25], eL: [-0.75], cR: [0, 0, -0.1], cL: [0, 0, 0.1] }), addMove: POSE({ chest: [0.12] }),
  build(b, c) {
    const ROBE = '#574078', P = b.at('pelvis').y + 0.05;
    b.add('robe', loft([torn(-P + 0.04, 0.5, 0.5, 0.16, 10), ring(-P * 0.45, 0.35, 0.33, 10, 0, 0, TAU / 20), ring(0.1, 0.21, 0.18, 10, 0, 0, TAU / 20)]), ROBE, { shade: 0.55 }).add('robe', plate([[-0.11, 0.1], [0.11, 0.1], [0.15, -0.62], [0, -0.78], [-0.15, -0.62]], 0.03), c.trim, { at: [0, 0, 0.25], rot: [-0.25, 0, 0], glow: c.tg });
    b.add('spine_01', loft([ring(-0.05, 0.19, 0.16, 8), ring(0.28, 0.24, 0.19, 8)]), ROBE).add('spine_03', loft([ring(-0.12, 0.24, 0.19, 8), ring(0.1, 0.28, 0.2, 8), ring(0.2, 0.1, 0.1, 8)]), ROBE, { shade: 0.35 });
    for (let i = -3; i <= 3; i++) { const q = i * 0.36, l = 0.78 - abs(i) * 0.07; b.add('spine_03', tube([[0, 0, 0], [sin(q) * l * 0.55, cos(q) * l * 0.6, -0.12], [sin(q) * l, cos(q) * l, 0.06]], [0.05, 0.04, 0.008], 4), BONE, { at: [0, 0.1, -0.17], shade: 0.4 }); }
    skull(b, 'Head', '#cdbf9c', c, { s: 0.95, eye: 0.075, jaw: true }); b.add('Head', loft([ring(0.02, 0.2, 0.17, 7, 0, -0.08), ring(0.27, 0.21, 0.18, 7, 0, -0.06), ring(0.4, 0.13, 0.12, 7, 0, -0.08), ring(0.72, 0.012, 0.012, 7, 0, -0.16)]), c.trim, { shade: 0.3, glow: c.tg * 0.6 }).add('neck_01', box(0.08, 0.16, 0.08), BONE2, { at: [0, 0.06, 0] });
    for (const [s, x] of SIDES) { b.limb('upperarm' + s, 'lowerarm' + s, 0.09, 0.09, ROBE, { over: 0.05 }).limb('lowerarm' + s, 'hand' + s, 0.075, 0.17, c.trim, { n: 8, glow: c.tg * 0.5 }).add('hand' + s, box(0.12, 0.07, 0.1), BONE, { at: [0.08 * x, 0, 0] }); for (const z of [-0.04, 0.01, 0.06]) b.add('hand' + s, tube([[0.13 * x, 0, z], [0.24 * x, 0.01, z * 1.6], [0.35 * x, -0.05, z * 1.8]], [0.02, 0.018, 0.005], 3), BONE); }
    for (let i = 0; i < 4; i++) { const q = i / 4 * TAU; skull(b, 's' + i, BONE, c, { s: 0.86, ry: q, eye: 0.075, at: [0, -0.12, 0] }); b.add('s' + i, cone(0.11, 0.3, 5), c.eye, { at: [-sin(q) * 0.06, 0.26, -cos(q) * 0.06], glow: 1.3, shade: 0.5 }); } },
  atk: { cast: { c: 'm_spell', w: [0, 0.63], s: [0.63, 0.9], r: [0.9, 1.2], aw: POSE({ chest: [-0.35], head: [0.2], aR: [-0.9, 0, -0.5], aL: [-0.9, 0, 0.5], eR: [-0.5], eL: [-0.5] }), as: POSE({ chest: [0.3], head: [-0.2], aR: [-0.35], aL: [-0.35], eR: [0.75], eL: [0.75] }), ar: POSE({ chest: [0.35], head: [0.3], aR: [0.3], aL: [0.3] }) },
    raise: { c: 'm_burst', w: [0, 0.5], s: [0.5, 0.8], r: [0.8, 1.5], aw: POSE({ hips: [0, 0, 0, 0, 0.2, 0], chest: [-0.4], head: [-0.3], aR: [-1.9, 0, -0.6], aL: [-1.9, 0, 0.6], eR: [0.75], eL: [0.75] }), as: POSE({ chest: [0.45], head: [-0.2], aR: [0.5, 0, -0.3], aL: [0.5, 0, 0.3], eR: [0.75], eL: [0.75] }), ar: POSE({ chest: [0.3], head: [0.4] }) } },
  pose(P, s, a) { const t = a.time, w = s.st === 'wind' ? s.t : 0, cast = s.atk === 'cast', raise = s.atk === 'raise', k = stepOf(a); if (s.st !== 'wind' && s.st !== 'strike') P.rot('eR', sin(t * 2.1) * 0.14, sin(t * 1.3) * 0.15, 0).rot('eL', cos(t * 1.9) * 0.14, cos(t * 1.4) * 0.15, 0); P.rot('robe', 0.05 + a.run2 * 0.16, 0, k * 0.06 * a.run2).rot('head', sin(t * 0.9) * 0.05, sin(t * 0.6 + a.n * 9) * 0.3, 0);
    a.spin = (a.spin || 0) + (a.time - (a.lt || a.time)) * (s.st === 'wind' ? 1.4 + w * (raise ? 9 : 5) : s.st === 'stun' ? 0.3 : 1.3); a.lt = a.time; P.rot('ring', 0.06, a.spin, 0);
    for (let i = 0; i < 4; i++) { const n = 's' + i, q = i / 4 * TAU, sx = sin(q), sz = cos(q); let r = 0, y = sin(t * 2 + i * 1.6) * 0.09, out = 0;
      if (s.st === 'wind') { if (cast) { r = -0.32 * w; y += 0.7 * w; } else if (raise) { r = 0.55 * w; y += 0.8 * w; } } else if (s.st === 'strike') { if (raise) { r = 0.75; y = -1.25; } else out = 1.1; } else if (s.st === 'lie' || s.st === 'rec' || s.st === 'stun' || s.st === 'spawn') { const e = s.st === 'lie' ? 2.4 : s.st === 'spawn' ? 2.4 * (1 - smooth(s.t)) : s.st === 'stun' ? 1 : 1 - clamp01((s.t - 0.5) * 2); y -= 0.65 * e; r = 0.1; }
      P.pos(n, sx * r, y, sz * r); if (out) { const g = a.spin; P.pos(n, sin(-g) * out, 0.2, cos(-g) * out); } } },
};

export const ghoul = { ...HUMANS, h: 1.5, eye: '#ffe26a', trim: '#7d1f1c', death: 'flesh', fall: { tear: ['lowerarm_l', 'lowerarm_r', 'Head'] }, stride: 2, idle: 'm_zidle', idleRate: 1.6, gait: 'dead2', arms: 0, sink: 0.13,
  body: { leg: 0.88, torso: 0.95, arm: 1.34, sh: 1.0, fore: 1.1 }, extra: [['jaw', 'Head', [0, 0.03, 0.08], 'long lower jaw'], ['rag', 'spine_03', [0, 0.14, -0.13], 'burial cloth trailing from the neck']],
  add: POSE({ belly: [0.2], chest: [0.3], top: [0.15], neck: [-0.1], head: [-0.5], aR: [-0.35, 0, -0.2], aL: [-0.35, 0, 0.2], eR: [-0.25], eL: [-0.25] }), addMove: POSE({ belly: [0.15], chest: [0.15], head: [-0.25], aR: [-0.25], aL: [-0.25] }),
  build(b, c) {
    const F = '#a98a82', D = '#7f635f'; meat(b, 0.84, { leg: F, boot: D, arm: F, hand: c.trim, torso: F, belly: D, fist: 1.05, foot: 0.95 }); b.add('pelvis', plate([[-0.14, 0.08], [0.14, 0.08], [0.1, -0.22], [-0.02, -0.15], [-0.12, -0.26]], 0.03), '#8d8468', { at: [0, 0, 0.15] });
    for (let i = 0; i < 4; i++) b.add(i < 2 ? 'spine_01' : 'spine_03', cone(0.045, 0.17, 4), '#d8c49c', { at: [0, i < 2 ? i * 0.1 + 0.05 : (i - 2) * 0.11 - 0.04, -0.15], rot: [-1.9, 0, 0] });
    b.add('Head', loft([ring(0.0, 0.1, 0.12, 7, 0, 0.02), ring(0.12, 0.14, 0.17, 7, 0, 0.02), ring(0.24, 0.12, 0.15, 7, 0, -0.03), ring(0.3, 0.05, 0.07, 7, 0, -0.05)]), F).add('Head', box(0.17, 0.05, 0.05), '#241512', { at: [0, 0.14, 0.16] }); eyes(b, c, 0.055, 0.14, 0.19, 0.055);
    b.add('jaw', box(0.16, 0.06, 0.2, { taper: 1.1 }), D, { at: [0, -0.05, 0.08] }).add('jaw', box(0.13, 0.05, 0.13), '#eadfbd', { at: [0, -0.005, 0.11] });
    b.add('rag', plate([[-0.13, 0], [0.13, 0], [0.11, -0.26], [0.05, -0.4], [0.0, -0.28], [-0.06, -0.5], [-0.11, -0.24]], 0.025), '#9c9072', { shade: 0.4 }).add('spine_03', loft([ring(0.06, 0.2, 0.15, 7, 0, -0.03), ring(0.18, 0.14, 0.13, 7, 0, -0.02)]), '#b9ad86');
    for (const [s, x] of SIDES) for (const z of [-0.05, 0, 0.05]) b.add('hand' + s, tube([[0.13 * x, 0, z], [0.25 * x, 0, z * 1.6], [0.36 * x, -0.07, z * 1.7]], [0.032, 0.026, 0.005], 4), c.trim, { glow: c.tg }); },
  atk: { claw: { c: 'm_scratch', w: [0, 0.4], s: [0.4, 0.62], r: [0.62, 1.1], free: 0.75, sink: 0.05, aw: POSE({ belly: [-0.2], chest: [-0.45, -0.3, 0], head: [0.35, 0.2, 0], aR: [-0.3, 0, -0.3] }), as: POSE({ chest: [0.1, 0.2, 0], head: [-0.1] }) } },
  pose(P, s, a) { const t = a.time, k = stepOf(a), r = a.run2; P.rot('jaw', 0.15 + sin(t * 3.1) * 0.12 + (s.st === 'wind' ? 0.5 * s.t : 0)).rot('rag', 0.15 + 0.5 * r + sin(t * 5) * 0.12 * (0.4 + r), 0, k * 0.2 * r); if (r) P.rot('chest', 0, -k * 0.22 * r, k * 0.1 * r).rot('aR', k * 0.5 * r).rot('aL', -k * 0.5 * r); // half on its hands
    else if (s.st === 'idle') { P.rot('head', habit(a, 1, 3, 0.7) * -0.35, habit(a, 2, 3.4, 0.8) * 0.8 - habit(a, 3, 4, 0.7) * 0.8, sin(t * 2.3) * 0.12).rot('aR', -habit(a, 4, 5, 0.9) * 0.6).rot('eR', -habit(a, 4, 5, 0.9) * 0.9).pos('hips', 0, -habit(a, 5, 6, 1.2) * 0.12, 0); } },
};

export const brute = { ...HUMANS, blade: ['wep', 0.7, 1.5], h: 2.7, size: 1.36, eye: '#ffb13d', trim: '#4e4a50', death: 'flesh', heavy: true, fall: { drop: ['wep'] }, stride: 2, idle: 'm_idle', idleRate: 0.7, gait: 'hero', arms: 0.6, two: 0.42, hold2: 0,
  // the stone is too heavy to carry: it stands beside it, and scrapes over the floor behind it when it walks
  aim(s, a, o) { const w = s.st === 'wind', t = s.t; if (s.atk === 'slam' && w) { o[0] = 0.08; o[1] = 0.45 + 0.4 * smooth(t); o[2] = 0.35 - 0.95 * smooth(t); return 1; } if (s.atk === 'slam' && s.st === 'rec' && t < 0.7) { o[0] = 0.04; o[2] = 1; o[3] = 1.3; return 1 - smooth((t - 0.45) / 0.25); } if (moving(s)) { o[0] = -0.42; o[2] = -0.8; o[3] = 1.25; return 1; } if (s.st === 'idle') { o[0] = -0.75; o[2] = 0.55; o[3] = 1.25; return 1; } return 0; },
  body: { leg: 0.92, torso: 1.12, arm: 1.16, sh: 1.8, hip: 1.55, neck: 0.8 }, extra: [['wep', 'grip_r', [0, 0, 0], 'gravestone on a post']],
  add: POSE({ chest: [0.18, 0.1, 0], top: [0.12], head: [-0.15], aL: [-0.1, 0, 0.3], aR: [-0.1, 0, -0.3], lR: [0, 0, -0.08], lL: [0, 0, 0.08] }), addMove: POSE({ chest: [0.14], head: [-0.1] }),
  build(b, c) {
    const F = '#74836f', D = '#576254'; meat(b, 1.62, { leg: '#4d3b30', boot: F, arm: F, hand: D, torso: F, belly: F, fist: 1.6, foot: 1.35, chest: 1.18 }); b.add('pelvis', plate([[-0.22, 0.1], [0.22, 0.1], [0.19, -0.38], [0.06, -0.26], [-0.05, -0.42], [-0.19, -0.3]], 0.04), '#6b5a48', { at: [0, 0, 0.27] });
    for (let i = 0; i < 6; i++) b.add('spine_03', box(0.1, 0.1, 0.06, { bevel: 0.02 }), c.trim, { at: [-0.34 + i * 0.13, 0.12 - i * 0.07, 0.27 + sin(i / 5 * PI) * 0.05], rot: [0, 0, 0.5], glow: c.tg });
    b.add('upperarm_l', loft([ring(-0.2, 0.25, 0.25, 7), ring(0.02, 0.23, 0.23, 7), ring(0.15, 0.09, 0.09, 7)]), c.trim, { at: [0.02, 0.05, 0], rot: [0, 0, -0.7], glow: c.tg }); for (const [x, z] of [[0.02, 0.12], [0.12, -0.02], [0.0, -0.14]]) b.add('upperarm_l', cone(0.045, 0.2, 5), '#8d8a90', { at: [x + 0.08, 0.23, z], rot: [z, 0, -0.5] });
    b.add('Head', loft([ring(-0.05, 0.13, 0.14, 7), ring(0.13, 0.155, 0.16, 7), ring(0.25, 0.08, 0.1, 7, 0, -0.03)]), F).add('Head', box(0.25, 0.16, 0.1, { taper: 1.1, bevel: 0.03 }), c.trim, { at: [0, -0.01, 0.12], glow: c.tg * 0.6 }).add('Head', box(0.22, 0.065, 0.05), '#17100e', { at: [0, 0.11, 0.14] }); eyes(b, c, 0.065, 0.11, 0.165, 0.065);
    b.add('wep', box(0.08, 1.45, 0.08, { bevel: 0.02 }), '#5a4028', { at: [0, 0.35, 0], shade: 0 }).add('wep', plate([[-0.31, 0], [0.31, 0], [0.31, 0.46], [0.22, 0.62], [0.07, 0.69], [-0.09, 0.68], [-0.19, 0.59], [-0.22, 0.49], [-0.31, 0.43]], 0.19, 0.02).rotateY(PI / 2), '#a3a3a8', { at: [0, 0.8, 0], shade: 0.1 }); for (const y of [1.02, 1.13, 1.24]) b.add('wep', box(0.25, 0.035, 0.34 - (y - 1) * 0.35), '#55555c', { at: [0, y, 0] }); b.add('wep', box(0.26, 0.07, 0.15), c.trim, { at: [0, 0.84, 0], glow: c.tg }); },
  atk: { sweep: { c: 'm_slashA', w: [0, 0.17], s: [0.17, 0.4], r: [0.4, 0.75], aw: POSE({ chest: [-0.05, -0.3, 0], aR: [0, -0.2, -0.3] }), ar: POSE({ chest: [0.2], head: [0.15] }) },
    slam: { c: 'm_pound', w: [0, 0.15], s: [0.15, 0.4], r: [0.4, 0.8], two: 1, fast: 1.9, free: 0.72, aw: POSE({ chest: [-0.3], head: [0.2] }), as: POSE({ chest: [0.1] }), ar: POSE({ chest: [0.15], head: [0.25] }) } },
  pose(P, s, a, q) { const t = a.time, k = stepOf(a), r = a.run2; if (r) { P.rot('chest', abs(k) * -0.06, -k * 0.16, k * 0.14).rot('head', 0, k * 0.14, -k * 0.1).rot('hips', 0, 0, -k * 0.07); } if (s.st === 'idle') { const h = habit(a, 1, 7, 1.6); P.rot('chest', h * 0.12 + sin(t * 1.2) * 0.03).rot('eR', -h * 0.35).rot('head', habit(a, 2, 5, 1.4) * -0.2, habit(a, 3, 6, 2) * 0.5 - habit(a, 4, 7, 2) * 0.4, 0); } q.breath = 2; },
};

// ---------- the pit ----------
export const pitguard = { ...HUMANS, blade: ['wep', 0.9, 1.96], h: 2.6, size: 1.33, eye: '#ff8c1c', shine: 1.05, trim: '#8a2c1c', rim: '#ff9a5a', death: 'flesh', heavy: true, fall: { drop: ['wep'] }, stride: 2, idle: 'm_ready', idleRate: 0.8, gait: 'hero', arms: 0.8, two: -0.55, hold2: 1,
  body: { leg: 1.0, torso: 1.08, arm: 1.1, sh: 1.5, hip: 1.3, neck: 0.9 }, extra: [['wep', 'grip_r', [0, 0, 0], 'long glaive, held in both hands']],
  add: POSE({ chest: [0.08], head: [0.02], lR: [0, 0, -0.05], lL: [0, 0, 0.05] }), addMove: POSE({ chest: [0.1] }),
  build(b, c) {
    const I = '#34313a', S = '#7a3a2c', G2 = '#ff8a2c'; meat(b, 1.42, { leg: I, boot: '#28262d', arm: S, fore: I, hand: '#28262d', torso: S, belly: I, fist: 1.45, foot: 1.3, chest: 1.12 });
    // the furnace belly: iron barrel with a glowing grate, two chimneys on the back
    b.add('spine_01', loft([ring(-0.06, 0.24, 0.22, 10), ring(0.08, 0.31, 0.29, 10), ring(0.24, 0.28, 0.25, 10)]), I, { at: [0, 0, 0.03] }).add('spine_01', box(0.3, 0.2, 0.06, { bevel: 0.04 }), G2, { at: [0, 0.09, 0.3], glow: 1.4, shade: 0 }); for (const x of [-0.1, 0, 0.1]) b.add('spine_01', box(0.03, 0.22, 0.05), '#1c1a20', { at: [x, 0.09, 0.335] });
    for (const x of [-0.17, 0.17]) b.add('spine_03', loft([ring(-0.25, 0.06, 0.06, 7), ring(0.36, 0.065, 0.065, 7), ring(0.37, 0.09, 0.09, 7), ring(0.46, 0.085, 0.085, 7)]), I, { at: [x, 0.05, -0.24], rot: [-0.18, 0, -x * 0.7] }).add('spine_03', ball(0.055, 0), G2, { at: [x * 1.33, 0.5, -0.33], glow: 1.6 });
    b.add('Head', loft([ring(-0.12, 0.17, 0.18, 8), ring(0.1, 0.18, 0.19, 8), ring(0.26, 0.13, 0.14, 8), ring(0.31, 0.05, 0.05, 8)]), I, { glow: c.tg * 0.4 }).add('Head', box(0.24, 0.045, 0.05), c.eye, { at: [0, 0.08, 0.175], glow: 1.7, shade: 0 }).add('Head', box(0.05, 0.3, 0.06), c.trim, { at: [0, 0.18, 0.12], rot: [-0.35, 0, 0], glow: c.tg });
    for (const [s, x] of SIDES) b.add('upperarm' + s, loft([ring(-0.13, 0.2, 0.2, 6), ring(0.03, 0.17, 0.17, 6), ring(0.1, 0.07, 0.07, 6)]), c.trim, { at: [0.02 * x, 0.05, 0], rot: [0, 0, -0.6 * x], glow: c.tg });
    b.add('wep', box(0.055, 2.1, 0.055, { bevel: 0.015 }), '#3c2a20', { at: [0, 0.1, 0], shade: 0 }).add('wep', plate([[-0.05, 0], [0.1, 0], [0.24, 0.3], [0.2, 0.62], [0.02, 0.84], [-0.05, 0.5]], 0.05, 0.01).rotateY(-PI / 2), '#8d8790', { at: [0, 1.12, 0], top: '#ffb060', glow: 0.12 }).add('wep', box(0.1, 0.1, 0.16), c.trim, { at: [0, 1.1, 0], glow: c.tg }).add('wep', cone(0.04, 0.2, 5), '#8d8790', { at: [0, -1.02, 0], rot: [PI, 0, 0] }); },
  atk: { thrust: { c: 'm_punch', w: [0, 0.1], s: [0.1, 0.24], r: [0.24, 0.5], sink: 0.06, aim: 1, aw: POSE({ chest: [0.05, -0.75, 0], hips: [0, -0.25, 0, 0, -0.04, -0.18], head: [0, 0.75, 0], aR: [0.6, 0, -0.1] }), as: POSE({ hips: [0.1, 0, 0, 0, -0.06, 0.35], chest: [0.2, 0.2, 0], head: [-0.15] }), ar: POSE({ hips: [0.05, 0, 0, 0, -0.05, 0.25], chest: [0.35, 0.1, 0], head: [0.1] }) },
    sweep: { c: 'm_slashA', w: [0, 0.17], s: [0.17, 0.4], r: [0.4, 0.75], aw: POSE({ chest: [0, -0.25, 0] }), ar: POSE({ chest: [0.18], head: [0.1] }) } },
  // the glaive is pointed by hand: across the body when standing, straight at you for the thrust
  aim(s, a, o) { if (s.atk === 'thrust' && (s.st === 'wind' || s.st === 'strike' || s.st === 'rec')) { const t = s.t, w = 1; o[0] = 0.06; o[1] = s.st === 'rec' ? -0.22 : s.st === 'wind' ? 0.12 - 0.12 * t : -0.05; o[2] = 1; return w; } if (s.st === 'idle' || moving(s)) { o[0] = 0.62; o[1] = 0.72 + 0.03 * sin(a.time * 1.3); o[2] = 0.42; return 0.92; } return 0; },
  pose(P, s, a, q) { const t = a.time, k = stepOf(a), r = a.run2; q.breath = 1.6; if (r) P.rot('chest', 0, -k * 0.08, k * 0.07).rot('head', 0, 0, -k * 0.05); if (s.st === 'idle') P.rot('head', 0, habit(a, 1, 6, 2.2) * 0.5 - habit(a, 2, 6, 2.2) * 0.5, 0).pos('hips', habit(a, 3, 5, 2) * 0.05, 0, 0).rot('chest', -habit(a, 4, 9, 1.1) * 0.25); }, // now and then it draws a deep breath and the grate flares
  after(a, s) { const h = s.st === 'idle' ? habit(a, 4, 9, 1.1) : 0; a.u.uGlow.value = a.glow * (0.8 + 0.12 * sin(a.time * 9) + 0.08 * sin(a.time * 23) + h * 1.2); },
};

// ---------- the abyss ----------
export const sentinel = { ...HUMANS, blade: ['wep', 0, 1.23], h: 2.6, size: 1.34, eye: '#c08aff', trim: '#4a3a78', rim: '#9a86ff', death: 'bones', heavy: true, stride: 2, keepL: 1, idle: 'm_guard', idleRate: 0.6, gait: 'hero', arms: 0.95, order: ['Head', 'spine_03', 'shield', 'pelvis', 'wep'],
  body: { leg: 1.06, torso: 1.04, arm: 1.05, sh: 1.45, hip: 1.25, neck: 1.5 }, extra: [['wep', 'grip_r', [0, 0, 0], 'broad sword'], ['shield', 'grip_l', [0, 0, 0], 'tower shield, faces along the fingers']],
  add: POSE({ chest: [0.03], aL: [-0.15, 0, 0.1] }), addMove: POSE({ chest: [0.06] }),
  build(b, c) {
    // nobody inside: plates round violet light, the helmet floats above an open collar
    const A = '#5c6a86', B = '#3f4a62', V = c.eye; b.add('pelvis', loft([ring(-0.12, 0.25, 0.21, 8), ring(0.12, 0.19, 0.16, 8)]), B, { at: [0, 0, 0.03] }).add('spine_01', loft([ring(-0.02, 0.13, 0.11, 7), ring(0.24, 0.15, 0.12, 7)]), V, { glow: 1.1, shade: 0 }).add('pelvis', plate([[-0.13, 0.1], [0.13, 0.1], [0.1, -0.5], [0, -0.6], [-0.1, -0.5]], 0.04), c.trim, { at: [0, 0, 0.23], glow: c.tg });
    b.add('spine_03', loft([ring(-0.16, 0.2, 0.17, 8), ring(0.02, 0.33, 0.24, 8), ring(0.16, 0.3, 0.2, 8), ring(0.23, 0.18, 0.17, 8)], { capTop: false }), A, { shade: 0.3, glow: c.tg * 0.3 }).add('spine_03', ring3(0.2, 0.15), V, { glow: 1.3, shade: 0 }).add('spine_03', box(0.1, 0.24, 0.05), V, { at: [0, 0.0, 0.225], glow: 0.9, shade: 0 });
    b.add('Head', loft([ring(-0.02, 0.15, 0.17, 8), ring(0.14, 0.165, 0.19, 8), ring(0.28, 0.12, 0.14, 8), ring(0.35, 0.03, 0.05, 8)]), A, { glow: c.tg * 0.3 }).add('Head', box(0.05, 0.2, 0.05), V, { at: [0, 0.08, 0.175], glow: 1.7, shade: 0 }).add('Head', box(0.22, 0.045, 0.05), V, { at: [0, 0.13, 0.175], glow: 1.7, shade: 0 }).add('Head', plate([[-0.17, 0], [0.12, 0], [0.02, 0.3], [-0.24, 0.42]], 0.04).rotateY(PI / 2), c.trim, { at: [0, 0.24, 0], glow: c.tg });
    for (const [s, x] of SIDES) { b.add('upperarm' + s, loft([ring(-0.14, 0.23, 0.23, 7), ring(0.05, 0.2, 0.2, 7), ring(0.14, 0.07, 0.07, 7)]), A, { at: [0.03 * x, 0.05, 0], rot: [0, 0, -0.55 * x] }).limb('upperarm' + s, 'lowerarm' + s, 0.06, 0.06, V, { n: 5, glow: 0.9, shade: 0 }).limb('lowerarm' + s, 'hand' + s, 0.12, 0.09, A, { n: 7 }).add('hand' + s, box(0.19, 0.15, 0.17, { bevel: 0.03 }), B, { at: [0.09 * x, -0.01, 0] });
      b.limb('thigh' + s, 'calf' + s, 0.14, 0.1, A, { n: 7, over: -0.15 }).add('calf' + s, ball(0.075, 0), V, { glow: 1.1, shade: 0 }).limb('calf' + s, 'foot' + s, 0.12, 0.1, A, { n: 7, over: -0.05, at: [0, -0.03, 0] }).add('foot' + s, box(0.18, 0.12, 0.34, { taper: [0.8, 0.7], bevel: 0.03 }), B, { at: [0, -0.045, 0.06] }); }
    b.add('wep', box(0.05, 0.3, 0.05), '#2a2438').add('wep', box(0.07, 0.07, 0.34), c.trim, { at: [0, 0.15, 0], glow: c.tg }).add('wep', plate([[-0.09, 0], [0.09, 0], [0.1, 0.85], [0, 1.05], [-0.1, 0.85]], 0.045, 0.01).rotateY(PI / 2), '#8f9bb8', { at: [0, 0.18, 0] }).add('wep', box(0.06, 0.7, 0.03), V, { at: [0, 0.6, 0], glow: 0.9, shade: 0 });
    b.add('shield', plate([[-0.31, 0.6], [0, 0.72], [0.31, 0.6], [0.31, -0.42], [0, -0.66], [-0.31, -0.42]], 0.06, 0.02), A, { at: [0, 0, 0.12], shade: 0.3 }).add('shield', plate([[-0.03, 0.55], [0.03, 0.55], [0.03, 0.08], [0.2, 0.08], [0.2, 0.0], [0.03, 0.0], [0.03, -0.5], [-0.03, -0.5], [-0.03, 0], [-0.2, 0], [-0.2, 0.08], [-0.03, 0.08]], 0.03), V, { at: [0, 0, 0.175], glow: 0.9, shade: 0 }).add('shield', box(0.68, 0.07, 0.08), c.trim, { at: [0, -0.2, 0.13], glow: c.tg }); },
  atk: { sweep: { c: 'm_swing', w: [0, 0.33], s: [0.33, 0.5], r: [0.5, 0.85], free: 0.7 }, slam: { c: 'm_chop', w: [0, 0.54], s: [0.54, 0.78], r: [0.78, 0.86], free: 0.72, aw: POSE({ chest: [-0.2, -0.15, 0], hips: [0, 0, 0, 0, 0.03, -0.12], head: [0.12] }), as: POSE({ belly: [0.15], chest: [0.2], hips: [0, 0, 0, 0, -0.1, 0.18] }), ar: POSE({ belly: [0.15], chest: [0.22], hips: [0, 0, 0, 0, -0.12, 0.18] }) } },
  aim(s, a, o) { const t = s.t; if (s.atk === 'slam') { if (s.st === 'wind') { o[0] = 0.05; o[1] = 0.9; o[2] = 0.75 - 1.35 * smooth(t); return 1; } if (s.st === 'rec' && t < 0.72) { o[0] = 0.05; o[2] = 1; o[3] = 1.1; return 1 - smooth((t - 0.5) / 0.22); } return 0; } if (s.st === 'idle' || moving(s)) { o[0] = -0.3; o[1] = -0.32; o[2] = 0.9; return 0.9; } return 0; },
  after(a, s) { const st = s.st, w = st === 'stun' ? 0.25 : st === 'strike' ? 0.55 : st === 'lie' || st === 'spawn' ? 0 : 1; a.sw = a.sw === undefined ? w : a.sw + (w - a.sw) * 0.16; a.an.gripOf('l', G, GQ); SQ.set(-GQ[0], -GQ[1], -GQ[2], GQ[3]).multiply(SD.setFromEuler(EU.set(-0.12, 0.16, 0.02))); a.b.shield.quaternion.identity().slerp(SQ, a.sw); }, // the wall it carries always stands upright in front of it
  pose(P, s, a, q) { const t = a.time, k = stepOf(a); q.breath = 0; P.pos('head', 0, 0.02 + sin(t * 1.4) * 0.025, 0); if (a.run2) P.rot('chest', 0, -k * 0.05, 0); if (s.st === 'idle') P.rot('head', 0, habit(a, 1, 5, 2.6) * 0.8 - habit(a, 2, 6, 2.6) * 0.8, 0); if (s.st === 'stun') P.pos('head', 0, 0.06, 0).rot('head', 0, sin(t * 9) * 0.4, 0); }, // no breath at all; only the helmet turns
};
function ring3(y, r) { return loft([ring(y - 0.02, r, r, 8), ring(y, r, r, 8)]); }

// ---------- the blight ----------
export const hulk = { ...HUMANS, blade: ['lowerarm_r', 0.2, 0.7], h: 2.9, size: 1.46, eye: '#d9ff4a', trim: '#d9763a', death: 'flesh', heavy: true, fall: {}, stride: 2, idle: 'm_zidle', idleRate: 0.55, gait: 'dead2', arms: 0.2,
  body: { leg: 0.8, torso: 1.2, arm: 1.2, sh: 1.75, hip: 1.7, neck: 0.7 }, extra: [['glob', 'grip_l', [0, 0.12, 0.05], 'lump of rot it hurls, hidden by scale']],
  add: POSE({ belly: [-0.12, 0, 0.08], chest: [-0.12, 0.08, 0.1], head: [-0.25, 0, -0.15], aR: [-0.12, 0, -0.2], aL: [0, 0, 0.1], eL: [-0.8], lR: [0, 0, -0.1], lL: [0, 0, 0.1] }), addMove: POSE({ chest: [0.04], head: [-0.1] }),
  build(b, c) {
    const F = '#6f7a45', D = '#4a4a2f', Rr = '#7b5a3c'; meat(b, 1.7, { leg: D, boot: F, arm: F, hand: D, torso: F, belly: F, fist: 1.3, foot: 1.5, chest: 1.32 });
    b.add('spine_03', loft([ring(-0.12, 0.3, 0.2, 8, -0.05, -0.12), ring(0.12, 0.38, 0.26, 8, -0.08, -0.16), ring(0.36, 0.2, 0.16, 8, -0.14, -0.14)]), F, { shade: 0.4 }).add('spine_01', box(0.28, 0.36, 0.1, { taper: 0.6, bevel: 0.04 }), '#2b1c16', { at: [0.03, 0.12, 0.27] }); for (const y of [0.04, 0.13, 0.22]) b.add('spine_01', box(0.3 - abs(y - 0.13), 0.04, 0.08), '#c9bc93', { at: [0.03, y, 0.31] });
    for (const [x, y, z, r, q] of [[-0.4, 0.32, -0.14, 0.28, 0.35], [-0.15, 0.44, -0.2, 0.25, 0.1], [0.24, 0.26, -0.22, 0.27, -0.35], [0.4, 0.1, -0.18, 0.2, -0.5], [-0.1, 0.06, -0.4, 0.25, 0]]) b.add('spine_03', loft([ring(-0.05, r * 0.5, r * 0.5, 8), ring(0, r, r * 0.85, 8), ring(0.06, r * 0.55, r * 0.5, 8)]), c.trim, { at: [x, y, z], rot: [-0.25, 0, q], shade: 0.55, top: '#f0b070', glow: c.tg });
    b.add('Head', loft([ring(-0.08, 0.12, 0.13, 7), ring(0.08, 0.15, 0.16, 7), ring(0.2, 0.08, 0.09, 7)]), '#8c9160', { at: [0, -0.02, 0.1] }).add('Head', box(0.18, 0.09, 0.08), '#1e1410', { at: [0, -0.04, 0.23] }); eyes(b, c, 0.063, 0.06, 0.255, 0.065);
    // the right forearm has grown into a club of roots
    b.add('lowerarm_r', loft([ring(-0.1, 0.16, 0.16, 8), ring(0.12, 0.22, 0.22, 8), ring(0.38, 0.32, 0.31, 8), ring(0.56, 0.29, 0.28, 8), ring(0.66, 0.13, 0.13, 8)]).rotateZ(PI / 2), Rr, { vary: 0.13 }); for (const [x, y, z] of [[-0.42, 0.24, 0.1], [-0.36, -0.22, 0.14], [-0.5, 0.05, 0.28], [-0.34, 0.1, -0.28], [-0.28, -0.12, -0.2]]) b.add('lowerarm_r', tube([[0, 0, 0], [-0.03, y * 0.5, z * 0.5], [-0.1, y * 0.75, z * 0.75]], [0.075, 0.05, 0.008], 4), D, { at: [x, y * 0.8, z * 0.8] });
    b.add('glob', ball(0.27, 0), '#a4c43a', { glow: 0.5 }).add('glob', ball(0.15, 0), '#d9ff4a', { at: [0.15, 0.11, 0.07], glow: 0.9 }); },
  atk: { slam: { c: 'm_chop', w: [0, 0.54], s: [0.54, 0.78], r: [0.78, 0.86], sink: 0.05, free: 0.72, aw: POSE({ belly: [-0.1], chest: [-0.35, -0.1, 0], head: [0.3], aL: [-0.7, 0, 0.6] }), as: POSE({ belly: [0.2], chest: [0.3], head: [-0.3] }), ar: POSE({ belly: [0.2], chest: [0.4], head: [0.1] }) },
    hurl: { c: 'm_throw', mirror: true, w: [0, 0.32], s: [0.32, 0.5], r: [0.5, 0.9], aw: POSE({ chest: [-0.25, 0.2, 0], head: [0.2, -0.2, 0], eL: [0.8] }), as: POSE({ eL: [0.8] }) } },
  pose(P, s, a, q) { const t = a.time, k = stepOf(a), r = a.run2; q.breath = 2.4; if (r) P.rot('chest', 0, -k * 0.1, k * 0.2).rot('head', 0, 0, -k * 0.15).rot('hips', 0, 0, -k * 0.08).rot('aR', 0.1 + k * 0.15); if (s.st === 'idle') P.rot('chest', 0, 0, sin(t * 0.8) * 0.06).rot('head', sin(t * 0.9) * 0.1, sin(t * 0.7) * 0.35, habit(a, 1, 6, 1) * 0.3).rot('eL', sin(t * 2.6) * 0.15 - habit(a, 2, 5, 0.8) * 0.5); },
  after(a, s) { a.b.glob.scale.setScalar(s.st === 'wind' && s.atk === 'hurl' ? 0.02 + smooth(s.t * 1.6) : 0.0001); }, onDie(a) { a.b.glob.scale.setScalar(0.0001); },
};

// ---------- the thief ----------
export const robber = { ...HUMANS, h: 1.4, size: 0.8, fill: 0.46, env: 1.5, eye: '#fff0a0', trim: '#5a5266', death: 'flesh', fall: { drop: ['sack', 'c0', 'c1', 'c2', 'c3'] }, stride: 2, idle: 'm_look', idleRate: 1.5, gait: 'flee', arms: 0.75, sink: 0.1,
  body: { leg: 0.86, torso: 0.95, arm: 1.05, sh: 0.92, neck: 0.8 }, extra: [['sack', 'spine_03', [0, 0.12, -0.16], 'bulging gold sack, slung over the back'], ...[0, 1, 2, 3].map((i) => ['c' + i, 'root', [0, 0.03, -0.3], 'loose coin, moved by code'])],
  add: POSE({ belly: [0.12], chest: [0.16], top: [0.08], neck: [-0.05], head: [-0.25], sack: [-0.25] }), addMove: POSE({ belly: [-0.14], chest: [-0.12], head: [-0.05], sack: [-0.1] }),
  build(b, c) {
    const F = '#5d4a3a', D = '#3d3128'; meat(b, 1.02, { leg: D, boot: '#8a7a5c', arm: F, hand: '#c49a78', torso: F, belly: '#8a5a2c' });
    b.add('Head', loft([ring(-0.05, 0.17, 0.16, 7), ring(0.14, 0.18, 0.18, 7), ring(0.27, 0.12, 0.13, 7, 0, -0.04), ring(0.31, 0.05, 0.06, 7, 0, -0.07)]), c.trim, { shade: 0.35, glow: c.tg }).add('Head', box(0.2, 0.17, 0.08, { bevel: 0.03 }), '#c49a78', { at: [0, 0.05, 0.14] }).add('Head', cone(0.045, 0.16, 5), '#c98f70', { at: [0, 0.03, 0.24], rot: [PI / 2 + 0.2, 0, 0] }).add('Head', box(0.22, 0.06, 0.09), '#1b1512', { at: [0, 0.09, 0.145] }); eyes(b, c, 0.055, 0.09, 0.19, 0.05); b.add('neck_01', loft([ring(-0.04, 0.22, 0.2, 7), ring(0.08, 0.15, 0.14, 7)]), '#8c2f25');
    b.add('sack', loft([ring(-0.42, 0.2, 0.18, 8), ring(-0.25, 0.42, 0.38, 8), ring(0.08, 0.5, 0.45, 8), ring(0.34, 0.34, 0.32, 8), ring(0.46, 0.21, 0.2, 8), ring(0.57, 0.28, 0.26, 8)], { capTop: false }), '#b08a52', { at: [0, 0, -0.32], scale: 0.76, rot: [-0.25, 0, 0], shade: 0.45 }).add('sack', loft([ring(0.46, 0.18, 0.17, 8), ring(0.56, 0.26, 0.24, 8), ring(0.7, 0.1, 0.1, 8)]), '#ffc93c', { at: [0, 0, -0.32], scale: 0.76, rot: [-0.25, 0, 0], glow: 0.55, vary: 0.25 }).add('sack', box(0.46, 0.06, 0.44, { bevel: 0.1 }), '#6b4322', { at: [0, 0.335, -0.41], scale: 0.76, rot: [-0.25, 0, 0] });
    for (let i = 0; i < 4; i++) b.add('c' + i, loft([ring(-0.015, 0.085, 0.085, 7), ring(0.015, 0.085, 0.085, 7)]), '#ffd24a', { glow: 0.7 }); },
  atk: {},
  pose(P, s, a, q) { const t = a.time, k = stepOf(a), r = moving(s) ? max(0.5, a.run2) : 0; P.rot('aR', -1.5 - 0.3 * (1 - r), 0, 0.25).rot('eR', -1.5).rot('sack', cos(a.ph * TAU * 2 - 0.9) * 0.16 * r, 0, -k * 0.16 * r + sin(t * 3) * 0.02); if (r) P.rot('chest', 0, 0, k * 0.1).rot('head', 0, sin(t * 2.2) > 0.75 ? 1.5 : 0, 0); else P.pos('hips', 0, -habit(a, 1, 3, 0.6) * 0.06, 0); },
  after(a, s) { // coins jump out of the sack and stay behind on the floor
    const run = moving(s), v = a.vf / a.size; for (let i = 0; i < 4; i++) { const o = a.b['c' + i], q = (a.time * 1.45 + i * 0.25) % 1, T = q * 0.8; if (!run) { o.scale.setScalar(0.0001); continue; }
      const side = sin(i * 2.4 + Math.floor(a.time * 1.45 + i * 0.25) * 1.7) * 0.7, y = 1.55 + 1.6 * T - 10.5 * T * T, up = max(0.03, y), z = -0.6 - v * T * 0.92; o.position.set(side * T, -z, up); o.quaternion.setFromEuler(EU.set(PI / 2 + (y > 0.03 ? T * 17 : 0), i, y > 0.03 ? T * 9 : 0)); o.scale.setScalar(q > 0.85 ? (1 - q) / 0.15 + 0.001 : 1); } },
  onDie(a) { for (let i = 0; i < 4; i++) { const o = a.b['c' + i]; o.scale.setScalar(1); o.position.set((i - 1.5) * 0.15, 0.5, 1.3); } },
};
import { Euler, Quaternion } from '../../../lib/three.module.min.js';
const EU = new Euler(), SQ = new Quaternion(), SD = new Quaternion();
