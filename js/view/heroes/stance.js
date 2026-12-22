// How each hero stands, breathes and runs, and the small things they do when nobody needs them.
import { clamp01, damp, TAU } from '../../core/util.js';
import { keyed, at, hips, spine } from './poses.js';
// hd bends the head back up so that faces show from the high game camera: on average they look 6 to 15 degrees down, never up (measured, Dec 2026).
// base: standing clip. stand: [bend, turn, tilt, left, forward, down] of the hips, si/ch/hd belly/chest/head. one: where a one-handed weapon rests [see HR in poses.js; its yaw and pitch count from where the hero looks]: low and out, so that the high camera sees the whole blade.
// breath [chest degrees, seconds]. shift [how far the weight goes from foot to foot (m), seconds]. arms: how steady they are on the run.
// run: down (m), si/ch/hd as above, bob: how much of the up and down stays, roll/turn: the shoulders' share in each step (degrees), arms further out
export const WAY = {
  knight: { base: 'idle_sword', stand: [0, 0, 0, 0, 0, 0.0], ch: [-4, 0, 0], hd: [-12, 0, 0], one: [-0.3, -0.3, 0.14, -36, -22, 0], breath: [2.2, 3.6], shift: [0.045, 5.2], arms: 0.55, run: { down: 0, si: [2, 0, 0], hd: [-15, 0, 0], bob: 0.9, roll: 2, turn: 0 } },
  barbarian: { base: 'idle_sword', stand: [6, 0, 0, 0, 0.03, 0.05], si: [6, 0, 0], ch: [6, 0, 0], hd: [-32, 0, 0], one: [-0.34, -0.32, 0.1, -44, -24, 0], breath: [5, 2.5], shift: [0.075, 4], arms: 0.4, run: { down: 0.03, si: [9, 0, 0], ch: [6, 0, 0], hd: [-27, 0, 0], bob: 1.15, roll: 7, turn: 7 } },
  battlemage: { base: 'idle', stand: [0, 0, 0, 0, 0, 0], si: [-3, 0, 0], ch: [-4, 0, 0], hd: [-2, 0, 0], one: [-0.28, -0.3, 0.16, -28, -18, 0], breath: [1.6, 4.4], shift: [0.03, 7], arms: 0.8, run: { down: 0.02, si: [-7, 0, 0], ch: [-5, 0, 0], hd: [-4, 0, 0], bob: 0.2, roll: 0, turn: -4 } },
  pathfinder: { base: 'idle_sword', stand: [6, 0, 0, 0, 0.02, 0.09], si: [6, 0, 0], ch: [2, 0, 0], hd: [-28, 0, 0], one: [-0.28, -0.26, 0.18, -30, -12, 0], breath: [1.8, 3], shift: [0.06, 3.4], arms: 0.5, run: { down: 0.09, si: [9, 0, 0], ch: [4, 0, 0], hd: [-26, 0, 0], bob: 0.5, roll: 0, turn: 0 } },
  gravecaller: { base: 'idle', stand: [4, 0, 0, 0, 0, 0.05], si: [14, 0, 0], ch: [16, 0, 4], hd: [-36, 0, -8], one: [-0.32, -0.34, 0.14, -38, -30, 0], breath: [2.6, 5.4], shift: [0.07, 6.4], sway: 5, arms: 0.75, run: { down: 0.05, si: [12, 0, 0], ch: [14, 0, 5], hd: [-38, 0, -6], bob: 0.45, roll: 5, turn: -5 } },
};
const O6 = [0, 0, 0, 0, 0, 0], O3 = [0, 0, 0], k = (d, ...keys) => ({ d, k: keyed([[0, zero(keys)], ...keys.map(([t, p]) => [t / d, p]), [1, zero(keys)]]) }), zero = (keys) => { const o = {}; for (const [, p] of keys) for (const c in p) o[c] = c === 'hp' || c === 'dR' || c === 'dL' ? O6 : O3; return o; };
// each fidget starts and ends at nothing, on top of the stance. dR moves the weapon hand [x, y, z, yaw, pitch, roll]
const FIDGET = {
  knight: [
    k(2.6, [0.5, { hd: [0, 46, 0], ch: [0, 14, 0], dR: [0, 0, 0, 0, 10, 0] }], [1.1, { hd: [2, 44, 0], ch: [0, 14, 0] }], [1.7, { hd: [0, -42, 0], ch: [0, -12, 0] }], [2.1, { hd: [2, -40, 0], ch: [0, -12, 0], dR: [0, 0, 0, 0, 10, 0] }]), // looks both ways
    k(1.7, [0.3, { dR: [0.02, 0.16, 0.06, 20, 50, 0], ch: [-3, 4, 0] }], [0.6, { dR: [0.0, 0.2, 0.04, 90, 30, 0], ch: [-3, 6, 0] }], [0.85, { dR: [-0.04, 0.08, 0.06, 60, -60, 0], ch: [0, 0, 0] }], [1.1, { dR: [-0.05, 0.05, 0.08, -50, -46, 0], ch: [0, -5, 0] }], [1.35, { dR: [-0.02, 0.05, 0.02, -34, 20, 0], ch: [-2, -4, 0] }]), // rolls the wrist: the blade draws a loop
    k(1.6, [0.35, { dR: [0.06, 0.16, 0.1, 40, 26, 0], ch: [0, 8, 0], hd: [6, 16, 0] }], [0.5, { dR: [0.2, 0.12, 0.16, 66, 18, 0], ch: [2, 12, 0], hd: [8, 18, 0], dL: [0, -0.02, -0.03, 0, 0, 0] }], [0.7, { dR: [0.08, 0.18, 0.12, 40, 30, 0], ch: [0, 8, 0], dL: O6 }], [0.85, { dR: [0.21, 0.12, 0.16, 68, 18, 0], ch: [2, 12, 0], hd: [6, 14, 0], dL: [0, -0.02, -0.04, 0, 0, 0] }], [1.15, { dR: [0.04, 0.1, 0.06, 20, 16, 0], ch: [0, 4, 0], hd: O3, dL: O6 }]), // knocks twice on the shield
  ],
  barbarian: [
    k(2.2, [0.35, { dR: [0, -0.07, 0.02, 0, -14, 0], hp: [4, 0, 0, 0, 0, 0.07], ch: [6, 0, 0] }], [0.7, { dR: [0.02, 0.2, 0.02, 6, 44, 0], hp: [-4, 0, 0, 0, 0, -0.02], ch: [-10, 0, 0], hd: [6, 0, 0] }], [1.05, { dR: [0, -0.06, 0.02, 0, -10, 0], hp: [4, 0, 0, 0, 0, 0.08], ch: [6, 0, 0] }], [1.4, { dR: [0.02, 0.16, 0.02, 6, 38, 0], hp: [-4, 0, 0, 0, 0, -0.02], ch: [-8, 0, 0], hd: [6, 0, 0] }], [1.75, { dR: [0, -0.04, 0, 0, -6, 0], hp: [2, 0, 0, 0, 0, 0.05], ch: [4, 0, 0] }]), // hefts the weapon
    k(2, [0.35, { hd: [10, 0, 34], ch: [0, 6, 8] }], [0.75, { hd: [-16, 10, 10], ch: [-6, 0, 0] }], [1.15, { hd: [8, 0, -36], ch: [0, -6, -8] }], [1.5, { hd: [18, 0, -8], ch: [6, 0, 0] }]), // rolls the neck
    k(1.5, [0.3, { hp: [0, 0, 6, 0.06, 0, -0.01], ch: [-8, 10, -4] }], [0.55, { hp: [8, 0, -4, -0.05, 0.02, 0.1], ch: [12, -8, 4], hd: [-10, 0, 0] }], [0.9, { hp: [8, 0, -2, -0.04, 0.02, 0.09], ch: [12, -6, 4], hd: [-12, 0, 0] }]), // stamps and leans in
  ],
  battlemage: [
    k(2, [0.45, { dR: [0, 0.16, 0, 0, 4, 0], ch: [-4, 0, 0], hd: [-6, 0, 0] }], [0.68, { dR: [0, -0.06, 0.02, 0, 0, 0], ch: [4, 0, 0], hd: [8, 0, 0], hp: [0, 0, 0, 0, 0, 0.03] }], [1.2, { dR: [0, -0.03, 0.02, 0, 0, 0], hd: [6, 0, 0] }]), // knocks the staff on the stones
    k(3, [0.6, { hd: [-14, 30, 8], ch: [-4, 10, 0] }], [1.5, { hd: [-16, 34, 8], ch: [-4, 12, 0] }], [2.3, { hd: [-10, -26, -4], ch: [-2, -8, 0] }]), // follows something in the air
    k(2.4, [0.5, { dR: [0.08, 0.06, 0.06, 30, -18, 0], hd: [10, -10, 0] }], [1, { dR: [0.1, 0.08, 0.06, -20, -30, 0], hd: [12, -14, 0] }], [1.5, { dR: [0.06, 0.06, 0.06, -60, -16, 0], hd: [10, -12, 0] }], [1.9, { dR: [0.02, 0.02, 0.02, -10, -6, 0], hd: [4, -4, 0] }]), // turns the head of the staff
  ],
  pathfinder: [
    k(2.6, [0.35, { hd: [0, 60, 0], ch: [0, 18, 0], hp: [0, 10, 0, 0, 0, 0.04] }], [1, { hd: [2, 58, 0], ch: [0, 18, 0], hp: [0, 10, 0, 0, 0, 0.05] }], [1.35, { hd: [0, -58, 0], ch: [0, -18, 0], hp: [0, -10, 0, 0, 0, 0.04] }], [2.1, { hd: [2, -56, 0], ch: [0, -18, 0], hp: [0, -10, 0, 0, 0, 0.05] }]), // scans left and right
    k(2.4, [0.4, { hp: [10, 0, 0, 0, 0.04, 0.2], si: [8, 0, 0], hd: [-6, 24, 14] }], [1.7, { hp: [10, 0, 0, 0, 0.04, 0.2], si: [8, 0, 0], hd: [-4, 28, 16] }]), // drops low and listens
    k(1.1, [0.2, { hp: [0, 0, 3, 0.07, 0, -0.03], ch: [0, 0, -4] }], [0.45, { hp: [0, 0, -3, -0.07, 0, 0.02], ch: [0, 0, 4] }], [0.7, { hp: [0, 0, 3, 0.06, 0, -0.02], ch: [0, 0, -3] }]), // light on the feet
  ],
  gravecaller: [
    k(2.4, [0.16, { hd: [0, 14, 42] }], [1.1, { hd: [2, 16, 44], ch: [2, 0, 3] }], [1.24, { hd: [0, -20, -34] }], [2, { hd: [2, -22, -36], ch: [2, 0, -3] }]), // cocks the skull, snaps to the other side
    k(2.8, [0.8, { dR: [-0.08, 0.02, 0.02, -46, -16, 0], ch: [6, -16, 0], hd: [0, 22, 0] }], [1.7, { dR: [0.06, 0.02, 0.06, 40, -14, 0], ch: [6, 14, 0], hd: [0, -20, 0] }], [2.3, { dR: [0.02, 0, 0.02, 10, -4, 0], ch: [2, 4, 0] }]), // lets the blade wander over the ground
    k(2.2, [0.7, { hp: [6, 0, 0, 0, 0.05, 0.1], si: [9, 0, 0], ch: [10, 0, 0], hd: [-22, 0, 0] }], [1.4, { hp: [6, 0, 0, 0, 0.05, 0.1], si: [9, 0, 0], ch: [10, 0, 4], hd: [-24, 0, 10] }], [1.6, { si: [-6, 0, 0], ch: [-10, 0, 0], hd: [4, 0, 0], hp: O6 }]), // bends low, then straightens with a jerk
  ],
};
const b = new Float32Array(6), h6 = [0, 0, 0, 0, 0, 0], c3 = [0, 0, 0], wave = (x) => Math.tanh(2.6 * Math.sin(x)) / 0.99;
/** Idle life of one hero. */
export class Life {
  constructor(cls) { this.way = WAY[cls]; this.list = FIDGET[cls]; this.t = Math.random() * 9; this.calm = 0; this.f = null; this.ft = 0; this.wait = 2 + Math.random() * 3; this.last = -1; this.dR = new Float32Array(6); this.dL = new Float32Array(6); }
  update(dt, calm) {
    this.t += dt; this.calm = damp(this.calm, calm ? 1 : 0, calm ? 5 : 14, dt); if (!calm) { if (this.calm < 0.05) this.f = null; this.wait = Math.max(this.wait, 1.6); } else if (this.f) { this.ft += dt; if (this.ft >= this.f.d) this.f = null; } else if ((this.wait -= dt) <= 0) { let i = Math.floor(Math.random() * this.list.length); if (i === this.last) i = (i + 1) % this.list.length; this.start(i); }
    this.dR.fill(0); this.dL.fill(0); if (this.f) { const x = this.ft / this.f.d; if (this.f.k.dR) at(this.f.k.dR, x, this.dR); if (this.f.k.dL) at(this.f.k.dL, x, this.dL); }
  }
  start(i) { this.last = i; this.f = this.list[i]; this.ft = 0; this.wait = 2.5 + Math.random() * 4; }
  /** Body part of the stance, the breath and the fidget. acting 0..1: how much an act has taken over. */
  pose(an, O, acting) {
    const W = this.way, c = this.calm, t = this.t, m = an.mw * (1 - acting * 0.75), R = W.run; if (c > 0.01) {
      const sh = wave(t / W.shift[1] * TAU), d = sh * W.shift[0]; for (let j = 0; j < 6; j++) h6[j] = W.stand[j]; h6[3] += d; h6[2] += -sh * W.shift[0] * 60; h6[1] += sh * 2; h6[5] += Math.abs(sh) * 0.012; if (W.sway) { h6[3] += Math.sin(t * 0.9) * 0.02; h6[4] += Math.sin(t * 0.7) * 0.025; }
      if (this.f && this.f.k.hp) { at(this.f.k.hp, this.ft / this.f.d, b); for (let j = 0; j < 6; j++) h6[j] += b[j]; } hips(an, O, h6, c);
      const br = Math.sin(t / W.breath[1] * TAU), a = W.breath[0]; c3[0] = -br * a; c3[1] = 0; c3[2] = sh * W.shift[0] * 70; if (W.sway) { c3[1] = Math.sin(t * 0.55) * W.sway; c3[2] += Math.sin(t * 0.9 + 1) * W.sway; } spine(an, O, W.si, W.ch, W.hd, c); spine(an, O, null, c3, null, c); an.turn('clavicle_l', 0, 0, br * a * 0.02 * c, O); an.turn('clavicle_r', 0, 0, -br * a * 0.02 * c, O); c3[0] = br * a * 0.7; c3[1] = Math.sin(t * 0.43) * 9 + Math.sin(t * 1.07 + 1) * 5; c3[2] = 0; spine(an, O, null, null, c3, c);
      if (this.f) { const x = this.ft / this.f.d, F = this.f.k; spine(an, O, F.si && at(F.si, x, b), null, null, c); spine(an, O, null, F.ch && at(F.ch, x, b), null, c); spine(an, O, null, null, F.hd && at(F.hd, x, b), c); } }
    if (m > 0.01) { const p = an.ph * TAU, fast = clamp01(an.v / 5); h6.fill(0); h6[5] = R.down + (O.p[2] / an.scale - 0.83) * (1 - R.bob) * fast; hips(an, O, h6, m); c3[0] = 0; c3[1] = Math.sin(p) * R.turn * fast; c3[2] = Math.cos(p) * R.roll * fast; spine(an, O, R.si, R.ch, R.hd, m); spine(an, O, null, c3, null, m); }
  }
}
