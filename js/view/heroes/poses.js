// Moves made by hand, for what the clip library does not have. They sit on top of the clips: legs, breath and hits go on underneath.
// A move is a list of keys [time 0..1, pose]; smooth curves run through them (never overshooting). Channels of a pose, all seen from the chest:
//   HR  main hand  [x, y, z, yaw, pitch, roll]   metres from the chest joint (x = hero's left); yaw/pitch in degrees = where the weapon points; roll = where its edge leads: 90 left, -90 right, 0 down
//   HL  left hand  the same (bow, empty hand)
//   SH  shield     [x, y, z, face yaw, tip, cant]   where the shield looks
//   hp  hips [bend, turn, tilt, left, forward, down (metres)]   si  belly   ch  chest   hd  head  [bend, turn, tilt] degrees, bend + = forward, turn + = to the left
//   dR, dL  added to whatever the right / left hand holds anyway (fidgets)
//   X   [two hands 0..1, where the left hand holds (m along the shaft), bow drawn 0..1]
import { Animator, LIB, euler } from '../anim.js';
const D = Math.PI / 180, SIZE = { dR: 6, dL: 6, HR: 6, HL: 6, SH: 6, hp: 6, si: 3, ch: 3, hd: 3, X: 3 };
export function keyed(keys) { // -> {channel: {t:[], v:[[..]], m:[[..]]}}
  const o = {}; for (const c in SIZE) { const k = keys.filter((q) => q[1][c]); if (!k.length) continue; const t = k.map((q) => q[0]), v = k.map((q) => { const a = q[1][c].slice(); while (a.length < SIZE[c]) a.push(0); return a; }), m = v.map((_, i) => v[0].map((_, j) => { if (i === 0 || i === t.length - 1) return 0; const a = (v[i][j] - v[i - 1][j]) / (t[i] - t[i - 1]), b = (v[i + 1][j] - v[i][j]) / (t[i + 1] - t[i]); return a * b <= 0 ? 0 : 2 * a * b / (a + b); })); o[c] = { t, v, m }; }
  return o;
}
export function at(tr, x, o) { const { t, v, m } = tr, n = t.length; if (x <= t[0]) { for (let j = 0; j < v[0].length; j++) o[j] = v[0][j]; return o; } if (x >= t[n - 1]) { for (let j = 0; j < v[0].length; j++) o[j] = v[n - 1][j]; return o; } let i = 0; while (x > t[i + 1]) i++; const h = t[i + 1] - t[i], u = (x - t[i]) / h, a = u * u, b = a * u; for (let j = 0; j < v[0].length; j++) o[j] = (2 * b - 3 * a + 1) * v[i][j] + (b - 2 * a + u) * h * m[i][j] + (3 * a - 2 * b) * v[i + 1][j] + (b - a) * h * m[i + 1][j]; return o; }
const buf = {}; for (const c in SIZE) buf[c] = new Float32Array(6); const q1 = new Float32Array(16), v1 = [0, 0, 0], qC = new Float32Array(8);
const mul = (o, oi, a, ai, b, bi) => { const x = a[ai], y = a[ai + 1], z = a[ai + 2], w = a[ai + 3], X = b[bi], Y = b[bi + 1], Z = b[bi + 2], W = b[bi + 3]; o[oi] = w * X + x * W + y * Z - z * Y; o[oi + 1] = w * Y - x * Z + y * W + z * X; o[oi + 2] = w * Z + x * Y - y * X + z * W; o[oi + 3] = w * W - x * X - y * Y - z * Z; };
const rot = (o, q, x, y, z) => { const a = q[0], b = q[1], c = q[2], w = q[3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); o[0] = x + w * tx + b * tz - c * ty; o[1] = y + w * ty + c * tx - a * tz; o[2] = z + w * tz + a * ty - b * tx; return o; };
/** Moves the hips by b = [bend, turn, tilt (degrees), left, forward, down (metres)] times l; the feet stay where they stand. */
export function hips(an, O, b, l = 1) {
  const I = LIB.idx; an.fk(O); for (let s = 0; s < 2; s++) { const f = s ? I.foot_r : I.foot_l; for (let j = 0; j < 3; j++) ft[s][j] = an.Mp[f * 3 + j]; for (let j = 0; j < 4; j++) fq[s * 4 + j] = an.Mq[f * 4 + j]; }
  if (b[0] || b[1] || b[2]) an.turn('pelvis', b[0] * D * l, b[1] * D * l, b[2] * D * l, O); O.p[0] += b[3] * l * an.scale; O.p[1] -= b[4] * l * an.scale; O.p[2] -= b[5] * l * an.scale; // (the root lies on its back: its -y is forward, its z is up)
  an.fk(O); for (let s = 0; s < 2; s++) { const n = s ? 'r' : 'l'; an.knee(n, v1); an.reach(O, 'leg', n, ft[s], v1); an.setModel(O, I['foot_' + n], fq, s * 4); }
}
/** Lifts or lowers the whole body so that its lowest foot is h metres above the floor. */
export function ground(an, O, h = 0) { const I = LIB.idx; an.fk(O); O.p[2] += 0.104 + h - Math.min(an.Mp[I.foot_l * 3 + 1], an.Mp[I.foot_r * 3 + 1], an.Mp[I.ball_l * 3 + 1] + 0.085, an.Mp[I.ball_r * 3 + 1] + 0.085); an.fk(O); }
export function spine(an, O, si, ch, hd, w) { if (si) { an.turn('spine_01', si[0] * D * w * 0.5, si[1] * D * w * 0.5, si[2] * D * w * 0.5, O); an.turn('spine_02', si[0] * D * w * 0.5, si[1] * D * w * 0.5, si[2] * D * w * 0.5, O); } if (ch) an.turn('spine_03', ch[0] * D * w, ch[1] * D * w, ch[2] * D * w, O); if (hd) { an.turn('neck_01', hd[0] * D * w * 0.4, hd[1] * D * w * 0.4, hd[2] * D * w * 0.4, O); an.turn('Head', hd[0] * D * w * 0.6, hd[1] * D * w * 0.6, hd[2] * D * w * 0.6, O); } }
/** Body channels first (they carry the arms), then the hands. w: 0..1 for the body, legs: 0..1 how much the hips may be moved. */
export function bodyKeys(an, O, k, x, w = 1, legs = 1) {
  if (k.hp && legs > 0.01) hips(an, O, at(k.hp, x, buf.hp), w * legs);
  if (k.si) { const b = at(k.si, x, buf.si); an.turn('spine_01', b[0] * D * w * 0.5, b[1] * D * w * 0.5, b[2] * D * w * 0.5, O); an.turn('spine_02', b[0] * D * w * 0.5, b[1] * D * w * 0.5, b[2] * D * w * 0.5, O); }
  if (k.ch) { const b = at(k.ch, x, buf.ch); an.turn('spine_03', b[0] * D * w, b[1] * D * w, b[2] * D * w, O); }
  if (k.hd) { const b = at(k.hd, x, buf.hd); an.turn('neck_01', b[0] * D * w * 0.4, b[1] * D * w * 0.4, b[2] * D * w * 0.4, O); an.turn('Head', b[0] * D * w * 0.6, b[1] * D * w * 0.6, b[2] * D * w * 0.6, O); }
}
const ft = [[0, 0, 0], [0, 0, 0]], fq = new Float32Array(8);
export const X = (k, x, i, d) => (k && k.X ? at(k.X, x, buf.X)[i] : d);
const chest = (an) => { const c = LIB.idx.spine_03 * 4, r = an.restM; q1[0] = -r[c]; q1[1] = -r[c + 1]; q1[2] = -r[c + 2]; q1[3] = r[c + 3]; mul(qC, 0, an.Mq, c, q1, 0); return qC; };
/** The way the chest faces, without its bend or tilt: a shield stays upright when he hunches. */
const level = (an) => { const q = chest(an), l = Math.hypot(q[1], q[3]) || 1; qL[0] = qL[2] = 0; qL[1] = q[1] / l; qL[3] = q[3] / l; return qL; };
const qL = new Float32Array(4), pole = [0, 0, 0], ID4 = new Float32Array([0, 0, 0, 1]), ARM = ['upperarm_', 'lowerarm_', 'hand_', 'clavicle_'], old = new Float32Array(16);
export const STRAP = [0.75, -0.6, -0.25]; // where the shield arm's elbow goes: out to the left and down, so that the forearm lies along the back of the shield
/** Puts one hand where numbers b say, w 0..1. front: the numbers count from where the hero looks, not from how his chest is turned (thrusts that must point ahead). 'aim': only where the weapon points counts from there, the place of the hand from the chest. fk(O) must be fresh; it is fresh again afterwards. */
export function hand(an, O, s, b, w = 1, shield = false, front = false) {
  if (w < 0.01) return; const I = LIB.idx, C = front === true ? ID4 : chest(an), c = I.spine_03 * 3, sc = (an.a[0] + an.a[1]) / 0.5635; rot(v1, C, b[0] * sc, b[1] * sc, b[2] * sc); const P = [an.Mp[c] + v1[0], an.Mp[c + 1] + v1[1], an.Mp[c + 2] + v1[2]], q = an.hk || (an.hk = new Float32Array(4)), g = an.hg || (an.hg = new Float32Array(4));
  if (shield) { euler(q1, 0, b[4] * D, b[3] * D, b[5] * D); mul(q, 0, level(an), 0, q1, 0); q1[0] = 0; q1[1] = -Math.SQRT1_2; q1[2] = 0; q1[3] = Math.SQRT1_2; mul(g, 0, q, 0, q1, 0); } // the grip lies a quarter turn from where the shield looks
  else { euler(q1, 0, (90 - b[4]) * D, b[3] * D, 0); q1[4] = 0; q1[5] = Math.sin(b[5] * D / 2); q1[6] = 0; q1[7] = Math.cos(b[5] * D / 2); mul(q1, 8, q1, 0, q1, 4); mul(g, 0, front ? ID4 : C, 0, q1, 8); }
  if (w < 1) for (let j = 0; j < 3; j++) for (let k = 0; k < 4; k++) old[j * 4 + k] = O.q[I[ARM[j] + s] * 4 + k]; an.armTo(O, s, P, g, shield ? rot(pole, level(an), STRAP[0], STRAP[1], STRAP[2]) : an.elbow(s === 'l' ? 1 : -1, [0, 0, 0]));
  if (w < 1) for (let j = 0; j < 3; j++) { const i = I[ARM[j] + s] * 4; let d = 0; for (let k = 0; k < 4; k++) d += old[j * 4 + k] * O.q[i + k]; const e = d < 0 ? -1 : 1; let l = 0; for (let k = 0; k < 4; k++) { O.q[i + k] = old[j * 4 + k] * e * (1 - w) + O.q[i + k] * w; l += O.q[i + k] ** 2; } l = Math.sqrt(l); for (let k = 0; k < 4; k++) O.q[i + k] /= l; }
  an.fk(O);
}
export function handKeys(an, O, k, x, w = 1, front = false) { if (k.HR) hand(an, O, 'r', at(k.HR, x, buf.HR), w, false, front); if (k.HL) hand(an, O, 'l', at(k.HL, x, buf.HL), w, false, front); }
/** Right hand to the bow string, d metres behind the left fist. */
export function nockHand(an, O, d, w) {
  const I = LIB.idx, P = [0, 0, 0], q = new Float32Array(4); an.gripOf('l', P, q); rot(v1, q, 0, 0, -d); for (let j = 0; j < 3; j++) { P[j] += v1[j]; for (let k = 0; k < 4; k++) old[j * 4 + k] = O.q[I[ARM[j] + 'r'] * 4 + k]; } an.armTo(O, 'r', P, q, [-0.7, 0.15, -0.6]);
  if (w < 1) for (let j = 0; j < 3; j++) { const i = I[ARM[j] + 'r'] * 4; let c = 0, l = 0; for (let k = 0; k < 4; k++) c += old[j * 4 + k] * O.q[i + k]; const e = c < 0 ? -1 : 1; for (let k = 0; k < 4; k++) { O.q[i + k] = old[j * 4 + k] * e * (1 - w) + O.q[i + k] * w; l += O.q[i + k] ** 2; } l = Math.sqrt(l); for (let k = 0; k < 4; k++) O.q[i + k] /= l; } an.fk(O);
}
export { Animator };
