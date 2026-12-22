// Townsfolk: the shared skeleton with clips from everyday life. Plain stand-in bodies; each has a posture and a small loop of work that reads from above.
// createNpc(id) -> {root, update(dt, time, heroPos), dispose()}   id: brannoc | ysolde | silas | warden | guard. The caller places root and turns it.
import * as THREE from '../../lib/three.module.min.js';
import { clamp, wrapA } from '../core/util.js';
import { createAnimator, animReady, spawnBody, LIB } from './anim.js';
import { actorMaterial, box, ball, cone, cyl, loft, ring, staticMesh, paint, place } from './rigkit.js';
import { hasModel, spawnModel } from './model.js';
import { person } from './heroes/standin.js';
import { keyed, at, hips, hand, bodyKeys } from './heroes/poses.js';
import { weaponMesh, offhandMesh } from './weapons.js';
await animReady;
const face = (d, skin) => d.add('Head', loft([ring(-0.03, 0.06, 0.07, 8, 0, 0.03), ring(0.06, 0.085, 0.1, 8, 0, 0.02), ring(0.16, 0.088, 0.105, 8, 0, 0.01), ring(0.225, 0.05, 0.065, 8, 0, 0)]), skin).add('Head', box(0.13, 0.022, 0.03), '#0c0b10', { at: [0, 0.1, 0.105] });
const BODY = {
  brannoc() { const s = '#b98562', d = person('brannoc', { leg: '#4a3a2e', boot: '#3a2a20', arm: s, hand: s, torso: '#6e5a48', belt: '#3a2a20' }, 1.3, 1.25); face(d, s); d.add('Head', loft([ring(-0.13, 0.03, 0.03, 6, 0, 0.1), ring(0.03, 0.095, 0.07, 6, 0, 0.06)]), '#6b6259'); d.add('spine_03', box(0.36, 0.34, 0.05), '#4d3423', { at: [0, -0.02, 0.17] }); d.robe('#4d3423', 0.45, 0.07, 0, 0.21, -58, 58); return d; },
  ysolde() { const d = person('ysolde', { leg: '#3a3040', boot: '#2b2430', arm: '#5b4a68', hand: '#c9a58c', torso: '#5b4a68', skin: '#c9a58c' }, 1); face(d, '#c9a58c'); d.add('Head', ball(0.13, 1), '#8a4a52', { at: [0, 0.14, -0.03] }); d.add('spine_03', loft([ring(-0.16, 0.3, 0.23), ring(0.06, 0.25, 0.18), ring(0.18, 0.1, 0.1)]), '#8a4a52'); d.robe('#5b4a68', 0.08, 0.17); return d; },
  silas() { const d = person('silas', { leg: '#3d3a33', boot: '#2e2620', arm: '#6a6248', hand: '#c79f80', torso: '#4c5a4a', skin: '#c79f80' }, 0.9); face(d, '#c79f80'); d.add('Head', cyl(0.24, 0.26, 0.03, 10), '#3a2f26', { at: [0, 0.19, 0] }).add('Head', cone(0.12, 0.24, 8), '#3a2f26', { at: [0, 0.31, -0.01] }); d.add('spine_03', box(0.4, 0.52, 0.26, { bevel: 0.06 }), '#7a5a38', { at: [0, 0.02, -0.28] }); d.robe('#4c5a4a', 0.5, 0.08); return d; },
  warden() { const d = person('warden', { leg: '#26262c', boot: '#1c1a1c', arm: '#33343c', hand: '#a9a08e', torso: '#33343c' }, 1.05); face(d, '#a9a08e'); d.add('Head', cone(0.16, 0.34, 8), '#26272e', { at: [0, 0.2, -0.03] }).add('neck_01', loft([ring(-0.16, 0.27, 0.2), ring(0.04, 0.11, 0.11)]), '#26272e'); d.robe('#2b2c34', 0.16, 0.13, 0.05); d.cape('#1f2026', 0.2, 0.3, 1.15, 0.08); return d; },
  guard() { const d = person('guard', { leg: '#4d5058', boot: '#6b7280', arm: '#4d5058', fore: '#7b8494', hand: '#3e424c', torso: '#7b8494' }, 1.1); face(d, '#c79f80'); d.add('Head', loft([ring(0.08, 0.115, 0.13), ring(0.2, 0.1, 0.115), ring(0.27, 0.03, 0.04)]), '#7b8494'); d.robe('#7a2f2a', 0.5, 0.08); return d; },
};
const held = (m) => (m.castShadow = true, m), P = (g, c, at, rot) => paint(place(g, at, rot), c);
// ---------- their work ----------
// Each has a standing pose and a loop of keys (channels as in heroes/poses.js; hands count from where the body looks). In company the work stops and `rest` takes over.
const COPPER = '#c98b3a';
const TOOL = {
  hammer: () => staticMesh([P(cyl(0.02, 0.022, 0.5, 6), '#6b4a30', [0, 0.14, 0]), P(box(0.1, 0.11, 0.22), '#70757f', [0, 0.4, 0.02])]),
  tongs: () => staticMesh([P(cyl(0.014, 0.014, 0.6, 5), '#3c3f47', [0.014, 0.22, 0]), P(cyl(0.014, 0.014, 0.6, 5), '#3c3f47', [-0.014, 0.22, 0]), paint(place(box(0.07, 0.26, 0.03), [0, 0.6, 0]), '#ff7a28', { glow: 1.6 })]),
  ladle: () => staticMesh([P(cyl(0.024, 0.02, 1.05, 6), '#6a4a30', [0, -0.17, 0]), P(ball(0.075, 1), '#4a3020', [0, -0.7, 0])]),
  purse: () => staticMesh([P(ball(0.085, 1), '#6b4a2c', [0, 0.02, 0.03]), P(cyl(0.05, 0.035, 0.04, 8), COPPER, [0, 0.1, 0.03])]),
  coin: () => staticMesh([paint(place(cyl(0.03, 0.03, 0.012, 8), [0, 0.05, 0.05]), '#ffc93c', { glow: 0.5 })]),
};
const K0 = { hp: [0, 0, 0, 0, 0, 0], si: [0, 0, 0], ch: [0, 0, 0], hd: [0, 0, 0] }, loop = (d, keys) => ({ d, k: keyed([...keys.map(([t, q]) => [t / d, q]), [1, keys[0][1]]]) });
const IRON = [0.17, -0.12, 0.34, -20, 0, 0], UP = { hp: [-2, -10, 0, -0.02, -0.03, 0.05], si: [-4, -6, 0], ch: [-6, -14, 0], hd: [14, 18, 0], HR: [-0.3, 0.3, 0.02, 6, 118, 0], HL: IRON }, HIT = { hp: [8, 8, 0, 0.02, 0.06, 0.1], si: [8, 6, 0], ch: [8, 10, 0], hd: [8, -8, 0], HR: [-0.12, -0.04, 0.46, 8, -4, 0], HL: [0.17, -0.03, 0.34, -20, 0, 0] }, BOUNCE = { ...HIT, hp: [6, 6, 0, 0.02, 0.05, 0.08], HR: [-0.14, 0.03, 0.42, 8, 20, 0] }, LOOK = { hp: [-2, 4, 0, 0, 0, 0.03], si: [0, 0, 0], ch: [-4, 10, 0], hd: [-2, 14, 8], HR: [-0.32, -0.34, 0.16, 0, 6, 0], HL: [0.12, 0.02, 0.42, -10, 34, 0] };
const strike = (t) => [[t, UP], [t + 0.1, UP], [t + 0.27, HIT], [t + 0.38, BOUNCE]];
const stirAt = (a) => ({ hp: [6 + Math.cos(a) * 3, Math.sin(a) * 6, 0, Math.sin(a) * 0.035, 0.02 + Math.cos(a) * 0.03, 0.04], si: [6, Math.sin(a) * 4, 0], ch: [8, Math.sin(a) * 8, 0], hd: [6, -Math.sin(a) * 6, 0], HR: [-0.06 + Math.sin(a) * 0.16, -0.02, 0.5 + Math.cos(a) * 0.09, Math.sin(a) * 8, 114 + Math.cos(a) * 7, 0], X: [1, 0, 0] });
const HERB = (y, z) => ({ hp: [10, -6, 0, 0, 0.04, 0.05], si: [8, 0, 0], ch: [10, -10, 0], hd: [8, 4, 0], HR: [-0.2, -0.02, 0.46, 0, 116, 0], HL: [0.1, y, z, 0, 20, 0], X: [0, 0, 0] });
const COUNT = { hp: [2, 0, 0, 0, 0, 0.02], si: [6, 0, 0], ch: [8, 6, 0], hd: [18, 6, 0], HL: [0.12, -0.2, 0.32, -30, 60, 0] }, WAVE = (p, z) => ({ hp: [-2, -6, 0, -0.03, 0, 0], si: [-2, 0, 0], ch: [-4, -10, 0], hd: [-6, 12, -8], HL: [0.16, -0.28, 0.28, -30, 50, 0], HR: [-0.3, 0.12, z, 0, p, 0] });
const JOB = {
  brannoc: { base: 'idle', ahead: 0.98, r: 'hammer', l: 'tongs', stand: [4, 0, 0, 0, 0, 0.07], rest: { HR: [-0.32, -0.36, 0.14, 10, -20, 0], HL: [0.3, -0.36, 0.2, -10, -10, 0] },
    work: loop(6.2, [...strike(0), ...strike(0.95), ...strike(1.9), [2.62, HIT], [2.76, BOUNCE], [2.88, HIT], [3.02, BOUNCE], [3.5, LOOK], [4.3, { ...LOOK, HL: [0.1, 0.04, 0.42, 40, 40, 0] }], [5.1, { ...LOOK, HL: [0.12, -0.02, 0.44, -20, 20, 0] }], [5.7, { ...UP, HR: [-0.3, 0.05, 0.12, 0, 80, 0] }]]) },
  ysolde: { base: 'idle', ahead: 1.05, r: 'ladle', two: -0.2, stand: [2, 0, 0, 0, 0, 0.02], rest: { HR: [-0.18, 0.02, 0.44, 0, 118, 0], HL: [0.2, -0.3, 0.24, 0, 40, 0] },
    work: loop(11, [...Array.from({ length: 25 }, (_, i) => [i * 0.29, stirAt(i * Math.PI / 4)]), [7.7, HERB(-0.3, 0.2)], [8.4, HERB(0.02, 0.5)], [8.7, HERB(0.06, 0.52)], [9, HERB(0.0, 0.5)], [9.3, HERB(0.06, 0.52)], [9.6, HERB(-0.02, 0.48)], [10.2, { ...stirAt(0), hp: [14, 0, 0, 0, 0.1, 0.08], hd: [14, 0, 8] }]]) },
  silas: { base: 'idle', l: 'purse', r: 'coin', stand: [0, 0, 0, 0, 0, 0], rest: { HR: [-0.22, -0.16, 0.36, 40, 50, 0], HL: [0.14, -0.26, 0.28, -30, 60, 0] },
    work: loop(10, [...Array.from({ length: 14 }, (_, i) => [i * 0.42, { ...COUNT, HR: i % 2 ? [0.06, -0.11, 0.35, 40, 40, 0] : [-0.1, -0.03 + (i % 4) * 0.01, 0.4, 20, 60, 0], hd: [18, i % 4 ? 6 : 2, i % 4 ? 0 : 5] }]), [6.3, WAVE(70, 0.3)], [6.7, WAVE(100, 0.24)], [7, WAVE(50, 0.36)], [7.35, WAVE(104, 0.22)], [7.65, WAVE(50, 0.36)], [8, WAVE(104, 0.22)], [8.3, WAVE(60, 0.32)], [9.1, { ...WAVE(60, 0.3), HR: [-0.2, -0.16, 0.36, 30, 50, 0] }]]) },
  warden: { base: 'idle', spear: true, lamp: true, stand: [0, 0, 0, 0, 0, 0], rest: { HL: [0.26, 0.04, 0.38, 0, 90, 0] },
    work: loop(12, [[0, { ...K0, HL: [0.32, -0.2, 0.2, 0, 90, 0] }], [2.4, { ...K0, hd: [2, 34, 0], ch: [0, 10, 0], HL: [0.33, -0.2, 0.2, 0, 90, 0] }], [4.2, { ...K0, hd: [2, 38, 0], ch: [0, 12, 0], HL: [0.33, -0.2, 0.2, 0, 90, 0] }], [5.4, { ...K0, hp: [4, -4, 0, 0, 0.03, 0.02], hd: [-4, -20, 0], ch: [0, -14, 0], HL: [0.22, 0.12, 0.42, 0, 90, 0] }], [7.6, { ...K0, hp: [4, -10, 0, 0, 0.03, 0.02], hd: [-4, -44, 0], ch: [0, -24, 0], HL: [0.2, 0.13, 0.42, 0, 90, 0] }], [9.2, { ...K0, hd: [2, -10, 0], HL: [0.3, -0.12, 0.26, 0, 90, 0] }], [10.6, { ...K0, hp: [0, 0, 0, 0.03, 0, 0], hd: [10, 0, 0], HL: [0.32, -0.2, 0.2, 0, 90, 0] }]]) },
  guard: { base: 'idle', spear: true, stand: [0, 0, 0, 0, 0, 0], rest: { HL: [0.25, -0.38, 0.1, 40, 30, 0] },
    work: loop(9, [[0, { ...K0 }], [2, { ...K0, hd: [0, 34, 0], ch: [0, 8, 0] }], [4, { ...K0, hd: [0, 30, 0], ch: [0, 8, 0] }], [5.4, { ...K0, hd: [2, -30, 0], ch: [0, -8, 0], hp: [0, 0, 0, -0.04, 0, 0] }], [7.4, { ...K0, hd: [2, -28, 0], ch: [0, -8, 0], hp: [0, 0, 0, -0.04, 0, 0] }]]) },
}, geo = {}, b6 = new Float32Array(6), bb = new THREE.Box3();
/** The ONE place a townsman's body is made (the sculpted one as soon as its name stands in assets/models/index.json). */
const makeBody = (id) => (hasModel(id) ? spawnModel(id) : spawnBody(id, geo[id] || (geo[id] = BODY[id]().bake()), actorMaterial()));
export function createNpc(id) {
  if (!JOB[id]) id = 'guard'; const J = JOB[id], rig = makeBody(id), an = createAnimator(rig.bones), root = rig.root, B = rig.bones; let t = Math.random() * J.work.d, look = 0, w = 1, stay = 0, life = Math.random() * 20, butt = 0;
  for (const [h, n] of [['grip_r', J.r], ['grip_l', J.l]]) if (n) B[h].add(held(TOOL[n]())); if (J.spear) { const m = weaponMesh({ fam: 'spear', il: 1, rar: 0 }); B.grip_r.add(m); m.geometry.computeBoundingBox(); butt = -bb.copy(m.geometry.boundingBox).min.y; } if (J.lamp) B.grip_l.add(offhandMesh({ fam: 'lantern', il: 1, rar: 0 }));
  rig.mesh.position.z = J.ahead || 0; // steps up to anvil or cauldron, which stand 2 m in front of the spot in the town plan
  const st = { plant: true, moving: 0, base: J.base, id: '', fade: 0.4, breath: 1, hold: { two: J.two || 0, w: 0 }, pose(an, O) {
    const x = t / J.work.d, k = J.work.k, sh = Math.tanh(2.4 * Math.sin(life * 0.9)); for (let i = 0; i < 6; i++) b6[i] = J.stand[i]; b6[3] += sh * 0.035; b6[2] -= sh * 2; hips(an, O, b6); bodyKeys(an, O, k, x, w, w); an.fk(O);
    if (J.rest.HL) hand(an, O, 'l', J.rest.HL, 1, false, true); if (J.rest.HR) hand(an, O, 'r', J.rest.HR, 1, false, true);
    if (J.spear) { const c = LIB.idx.spine_03 * 3, sc = (an.a[0] + an.a[1]) / 0.5635; b6[0] = -0.36; b6[1] = (butt + 0.01 - an.Mp[c + 1]) / sc; b6[2] = 0.2; b6[3] = 0; b6[4] = 89; b6[5] = 0; hand(an, O, 'r', b6, 1, false, true); }
    if (w > 0.01) { if (k.HR) hand(an, O, 'r', at(k.HR, x, b6), w, false, true); if (k.HL) hand(an, O, 'l', at(k.HL, x, b6), w, false, true); }
  } };
  return { root, rig, update(dt, time, hero) {
    dt = Math.min(dt, 0.05); life += dt; let near = false; if (hero) { const dx = hero.x - root.position.x, dz = hero.z - root.position.z, d = Math.hypot(dx, dz), a = wrapA(Math.atan2(dx, dz) - root.rotation.y); near = d < 3.6; look += ((d < 6 && Math.abs(a) < 1.9 ? clamp(a, -1.1, 1.1) * (near ? 1 : 0.5) : 0) - look) * (1 - Math.exp(-4 * dt)); }
    stay = near ? 0.6 : Math.max(0, stay - dt); w += ((stay > 0 ? 0 : 1) - w) * (1 - Math.exp(-(stay > 0 ? 5 : 3) * dt)); if (w > 0.4) t = (t + dt) % J.work.d; st.look = look; const X2 = J.work.k.X; if (X2) st.hold.w = w * clamp(at(X2, t / J.work.d, b6)[0], 0, 1); an.update(dt, st);
  }, dispose() { rig.dispose(); } };
}
