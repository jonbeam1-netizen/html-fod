// What each act looks like: which clip (or hand-made keys), and when in the clip the blow falls. heroes.js plays these through the animator.
import { FAMILIES } from '../../data/items.js';
import { LIB, warp } from '../anim.js';
import { keyed } from './poses.js';
// how a weapon is carried when nothing happens. HR/HL/SH/X: see poses.js
export const CARRY = {
  one: {}, dagger: {},
  two: keyed([[0, { HR: [-0.17, -0.3, 0.22, 34, 40, 20], X: [1, 0, 0] }]]),
  scythe: keyed([[0, { HR: [-0.17, -0.24, 0.2, 40, 52, 40], X: [1, 0, 0] }]]),
  spear: keyed([[0, { HR: [-0.25, -0.3, 0.02, 24, 14, 0], X: [1, 0, 0] }]]),
  staff: keyed([[0, { HR: [-0.24, -0.16, 0.24, 14, 74, 0], X: [0, 0, 0] }]]),
  bow: keyed([[0, { HL: [0.3, -0.26, 0.24, -52, 34, 0], HR: [-0.24, -0.38, 0.12, 0, 20, 0], X: [0, 0, 0] }]]),
};
// at: where the middle of the shield sits, seen from the fist [off the arm, up, back towards the elbow is minus]
export const GUARD = [-0.27, -0.14, 0.08, -14, 52, 0]; // one-handed weapon while the shield is up: raised behind it
export const LANTERN = [0.32, -0.12, 0.2, 0, 90, 0]; // held out a little, hanging straight down whatever the body does
export const SHIELD = { ready: [0.1, -0.2, 0.29, 42, -3, 0], block: [0.0, -0.04, 0.36, 22, -6, 0], swing: [0.2, -0.18, 0.16, 62, 0, 0], at: [0.065, 0, -0.12] };
// the plain swings: two per kind of weapon, made to run into each other. rec: the clip that brings the body back. from: where to start [on its own, right after the other swing]
const SWING = {
  one: [{ clip: 'light_a', rec: 'light_a_rec', from: [0, 0.07] }, { clip: 'light_b', rec: 'light_b_rec', from: [0.06, 0.02] }],
  dagger: [{ clip: 'reg_a', rec: 'reg_a_rec', from: [0, 0.05] }, { clip: 'reg_b', rec: 'reg_b_rec', from: [0.07, 0.02] }],
  two: [{ clip: 'heavy_a', rec: 'heavy_a_rec', two: 1, from: [0, 0.24] }, { clip: 'heavy_b', rec: 'heavy_b_rec', two: 1, from: [0.16, 0.03] }],
  scythe: [{ clip: 'heavy_a', rec: 'heavy_a_rec', two: 1, from: [0, 0.24] }, { clip: 'light_b', rec: 'light_b_rec', two: 1, from: [0.06, 0.02] }],
};
// seconds in each cutting clip: g = the weapon is furthest back, out = the blow has run out (the clips hold still after that, we do not)
const CUT = { light_a: { g: 0.16, out: 0.325 }, light_b: { g: 0.165, out: 0.32 }, reg_a: { g: 0.165, out: 0.3 }, reg_b: { g: 0.185, out: 0.335 }, heavy_a: { g: 0.365, out: 0.59 }, heavy_b: { g: 0.2, out: 0.445 }, pound: { g: 0.22, out: 0.36 } };
const rest = { hp: [0, 0, 0, 0, 0, 0], si: [0, 0, 0], ch: [0, 0, 0], hd: [0, 0, 0] };
// spear and bow count from the front (front: 1), so the point goes exactly where the hero aims
const SR = { ...rest, HR: [-0.26, -0.28, 0.08, 6, 8, 0], X: [1, 0, 0] }, thrust = (h, a, b, c) => keyed([[0, SR], [h * 0.58, a], [h, b], [h + 0.3 * (1 - h), c], [1, SR]]);
const KEYS = {
  spear: (h) => [
    thrust(h, { hp: [4, -26, 0, 0, -0.12, 0.08], si: [2, -8, 0], ch: [0, -14, 0], hd: [0, 40, 0], HR: [-0.3, -0.1, -0.3, 5, 2, 0], X: [1, 0, 0] }, { hp: [10, 22, 0, 0.02, 0.24, 0.14], si: [6, 12, 0], ch: [4, 20, 0], hd: [-8, -34, 0], HR: [-0.1, -0.05, 0.56, 0, 0, 0], X: [1, -0.2, 0] }, { hp: [10, 20, 0, 0.02, 0.22, 0.14], si: [6, 10, 0], ch: [4, 18, 0], hd: [-8, -30, 0], HR: [-0.12, -0.07, 0.48, 1, -1, 0], X: [1, -0.16, 0] }),
    thrust(h, { hp: [-2, -22, 0, 0, -0.1, 0.02], si: [-4, -8, 0], ch: [-6, -16, -4], hd: [4, 38, 0], HR: [-0.3, 0.2, -0.22, 5, -12, 0], X: [1, 0, 0] }, { hp: [12, 22, 0, 0.02, 0.24, 0.15], si: [8, 12, 0], ch: [8, 22, 0], hd: [-16, -36, 0], HR: [-0.1, 0.08, 0.54, 0, -13, 0], X: [1, -0.2, 0] }, { hp: [12, 20, 0, 0.02, 0.22, 0.15], si: [8, 10, 0], ch: [8, 18, 0], hd: [-16, -32, 0], HR: [-0.12, 0.02, 0.46, 1, -15, 0], X: [1, -0.16, 0] }),
  ],
  staff: (h) => { const r = [-0.24, -0.16, 0.24, 14, 74, 0]; return [
    keyed([[0, { ...rest, HR: r, X: [0, 0, 0] }], [h * 0.6, { hp: [-2, -18, 0, 0, -0.06, 0.02], si: [-4, -8, 0], ch: [-4, -18, 0], hd: [2, 36, 0], HR: [-0.3, 0.1, -0.06, -20, 78, 0] }], [h, { hp: [6, 12, 0, 0, 0.12, 0.07], si: [6, 6, 0], ch: [6, 14, 0], hd: [-6, -24, 0], HR: [-0.12, -0.02, 0.44, -14, 22, 0] }], [h + 0.3 * (1 - h), { hp: [6, 12, 0, 0, 0.1, 0.07], si: [6, 6, 0], ch: [4, 14, 0], hd: [-6, -24, 0], HR: [-0.12, -0.06, 0.4, -14, 26, 0] }], [1, { ...rest, HR: r, X: [0, 0, 0] }]]),
    keyed([[0, { ...rest, HR: r, X: [0, 0, 0] }], [h * 0.6, { hp: [0, 20, 0, 0, -0.04, 0.03], si: [0, 10, 0], ch: [-4, 22, 0], hd: [0, -40, 0], HR: [0.1, 0.04, 0.24, 96, 40, 90] }], [h, { hp: [6, -10, 0, 0, 0.1, 0.06], si: [4, -6, 0], ch: [4, -14, 0], hd: [-4, 24, 0], HR: [-0.22, 0, 0.42, 14, 20, 90] }], [h + 0.3 * (1 - h), { hp: [6, -16, 0, 0, 0.1, 0.06], si: [4, -8, 0], ch: [4, -18, 0], hd: [-4, 34, 0], HR: [-0.38, -0.04, 0.24, -22, 22, 90] }], [1, { ...rest, HR: r, X: [0, 0, 0] }]])]; },
  bow: (h) => { const aim = { hp: [2, -30, 0, 0, 0, 0.05], si: [0, -10, 0], ch: [0, -24, 0], hd: [0, 56, 0] }; return [0, 1].map((n) => { const c = n ? 9 : 0, y = n ? 0.06 : 0.12; return keyed([[0, { ...rest, HL: [0.2, -0.1, 0.42, 0, 62, 0], X: [0, 0, 0.02] }], [h * 0.35, { ...aim, HL: [0.08, y - 0.02, 0.56, 0, 80 - c, 0], X: [0, 0, 0.12] }], [h * 0.85, { ...aim, HL: [0.06, y, 0.6, 0, 88 - c, 0], X: [0, 0, 1] }], [h, { ...aim, HL: [0.06, y, 0.6, 0, 88 - c, 0], X: [0, 0, 1] }], [h + 0.03, { ...aim, HL: [0.07, y + 0.01, 0.62, 0, 84 - c, 0], X: [0, 0, 0] }], [h + 0.5 * (1 - h), { ...aim, HL: [0.08, y - 0.04, 0.58, 0, 72, 0], X: [0, 0, 0] }], [1, { ...rest, HL: [0.2, -0.1, 0.42, 0, 60, 0], X: [0, 0, 0] }]]); }); },
};
const CHARGE = {
  one: keyed([[0, { ...rest, HR: [-0.3, -0.26, 0.1, 10, 20, 0] }], [1, { hp: [8, -24, 0, 0, -0.06, 0.16], si: [6, -8, 0], ch: [6, -16, 0], hd: [-10, 42, 0], HR: [-0.3, -0.1, -0.22, 46, 4, 0] }]]),
  spear: keyed([[0, SR], [1, { hp: [8, -26, 0, 0, -0.08, 0.17], si: [6, -8, 0], ch: [6, -16, 0], hd: [-10, 46, 0], HR: [-0.3, -0.12, -0.32, 5, 2, 0], X: [1, 0, 0] }]]),
  two: keyed([[0, { ...rest, HR: [-0.17, -0.3, 0.22, 34, 40, 20], X: [1, 0, 0] }], [1, { hp: [6, -30, 0, 0, -0.06, 0.15], si: [4, -10, 0], ch: [4, -24, 0], hd: [-8, 54, 0], HR: [-0.3, -0.12, -0.06, -122, 14, -90], X: [1, 0, 0] }]]),
  slam: keyed([[0, { ...rest, HR: [-0.17, -0.3, 0.22, 34, 40, 20], X: [1, 0, 0] }], [1, { hp: [-6, -10, 0, 0, -0.06, 0.1], si: [-6, -6, 0], ch: [-10, -8, 0], hd: [10, 20, 0], HR: [-0.12, 0.34, -0.02, 160, 28, 180], X: [1, 0, 0] }]]),
  staff: keyed([[0, { ...rest, HR: [-0.24, -0.16, 0.24, 14, 74, 0] }], [1, { hp: [4, -18, 0, 0, -0.04, 0.1], si: [0, -8, 0], ch: [-4, -16, 0], hd: [0, 38, 0], HR: [-0.28, 0.16, 0.04, 10, 66, 0], HL: [0.24, 0.06, 0.32, 0, 30, 0] }]]),
  bow: keyed([[0, { ...rest, HL: [0.16, 0, 0.5, 0, 74, 0], X: [0, 0, 0.1] }], [1, { hp: [6, -32, 0, 0, 0, 0.12], si: [2, -10, 0], ch: [0, -24, 0], hd: [0, 58, 0], HL: [0.06, 0.12, 0.6, 0, 88, 0], X: [0, 0, 1] }]]),
};
const LUNGE = { // hands count from the front here (front: 1)
  one: keyed([[0, { si: [0, 16, 0], ch: [0, 10, 0], hd: [-10, 0, 0], HR: [-0.3, -0.12, -0.05, 14, 2, 0] }], [0.35, { si: [4, 44, 0], ch: [2, 34, 0], hd: [-18, -30, 0], HR: [-0.1, 0.0, 0.6, 0, -3, 0] }], [1, { si: [4, 40, 0], ch: [2, 32, 0], hd: [-18, -28, 0], HR: [-0.1, -0.02, 0.6, 2, -4, 0] }]]),
  spear: keyed([[0, { si: [0, 10, 0], ch: [0, 6, 0], hd: [-10, 0, 0], HR: [-0.28, -0.14, -0.12, 10, 2, 0], X: [1, 0, 0] }], [0.35, { si: [4, 30, 0], ch: [2, 22, 0], hd: [-18, -20, 0], HR: [-0.12, -0.06, 0.42, 0, -3, 0], X: [1, -0.2, 0] }], [1, { si: [4, 28, 0], ch: [2, 20, 0], hd: [-18, -18, 0], HR: [-0.12, -0.08, 0.41, 2, -4, 0], X: [1, -0.2, 0] }]]) };
const OVER = [-0.24, 0.3, -0.1, -6, 146, 0]; // weapon over the right shoulder, point behind
CHARGE.chop = keyed([[0, { ...rest, HR: [-0.3, -0.05, 0.1, 0, 80, 0] }], [1, { hp: [-4, -20, 0, 0, -0.06, 0.12], si: [-4, -8, 0], ch: [-8, -14, 0], hd: [8, 38, 0], HR: OVER }]]);
CHARGE.slam = keyed([[0, { ...rest, HR: [-0.17, -0.1, 0.22, 10, 80, 0], X: [1, 0, 0] }], [1, { hp: [-6, -10, 0, 0, -0.06, 0.1], si: [-6, -6, 0], ch: [-10, -8, 0], hd: [10, 20, 0], HR: [-0.12, 0.34, -0.02, -14, 146, 0], X: [1, 0, 0] }]]);
const CHOP = (h) => keyed([[0, { hp: [-4, -20, 0, 0, -0.06, 0.1], si: [-4, -8, 0], ch: [-8, -14, 0], hd: [8, 38, 0], HR: OVER }], [h * 0.45, { hp: [-8, -22, 0, 0, -0.08, 0.02], si: [-8, -8, 0], ch: [-16, -16, 0], hd: [18, 42, 0], HR: [-0.22, 0.42, -0.08, -4, 156, 0] }], [h, { hp: [16, 12, 0, 0.02, 0.2, 0.2], si: [14, 8, 0], ch: [14, 12, 0], hd: [-22, -24, 0], HR: [-0.06, -0.08, 0.58, 2, -4, 0] }], [h + 0.09, { hp: [22, 16, 0, 0.02, 0.22, 0.26], si: [18, 10, 0], ch: [18, 14, 0], hd: [-30, -30, 0], HR: [-0.02, -0.36, 0.5, 6, -46, 0] }], [h + 0.25, { hp: [20, 12, 0, 0.02, 0.2, 0.24], si: [16, 8, 0], ch: [14, 10, 0], hd: [-26, -22, 0], HR: [0.0, -0.4, 0.46, 12, -44, 0] }], [1, { ...rest, HR: [-0.22, -0.28, 0.28, 12, 24, 0] }]]);
// small cast: the empty hand gathers at the hip and throws forward
const CAST = [0, 1].map((n) => keyed([[0, { ...rest, HL: [0.3, -0.34, 0.12, 0, 40, 0] }], [0.17, { hp: [0, 16, 0, 0, -0.05, 0.05], si: [0, 8, 0], ch: [-4, 22, 0], hd: [0, -34, 0], HL: n ? [0.36, 0.12, -0.12, 0, 80, 0] : [0.34, -0.22, -0.16, 0, 60, 0] }], [0.37, { hp: [6, -14, 0, 0, 0.12, 0.08], si: [6, -8, 0], ch: [6, -22, 0], hd: [-8, 34, 0], HL: [0.04, 0.08, 0.62, 0, 90, 0] }], [0.62, { hp: [6, -12, 0, 0, 0.1, 0.07], si: [4, -6, 0], ch: [4, -18, 0], hd: [-6, 28, 0], HL: [-0.02, 0.0, 0.56, 0, 80, 0] }], [1, { ...rest, HL: [0.26, -0.32, 0.2, 0, 50, 0] }]]));
// big cast: weapon and hand go up, then come down and out with the whole body behind them
const bigCast = (kind) => get('big' + kind, () => { const p = kind === 'staff' ? 62 : 16; return keyed([[0, { ...rest, HR: [-0.24, -0.16, 0.24, 6, 70, 0], HL: [0.26, -0.28, 0.2, 0, 60, 0], X: [0, 0, 0] }], [0.2, { hp: [-4, 0, 0, 0, -0.04, -0.02], si: [-6, 0, 0], ch: [-14, 0, 0], hd: [-10, 0, 0], HR: [-0.26, 0.4, 0.06, 0, 98, 0], HL: [0.26, 0.4, 0.08, 0, 96, 0], X: [0, 0, 0] }], [0.42, { hp: [10, 0, 0, 0, 0.12, 0.18], si: [12, 0, 0], ch: [14, 0, 0], hd: [-18, 0, 0], HR: [-0.26, -0.1, 0.44, -8, p, 0], HL: [0.3, -0.12, 0.44, 0, 40, 0], X: [0, 0, 0] }], [0.62, { hp: [10, 0, 0, 0, 0.1, 0.17], si: [10, 0, 0], ch: [10, 0, 0], hd: [-14, 0, 0], HR: [-0.3, -0.14, 0.38, -14, p, 0], HL: [0.42, -0.14, 0.36, 0, 40, 0], X: [0, 0, 0] }], [1, { ...rest, HR: [-0.24, -0.2, 0.26, 6, 60, 0], HL: [0.28, -0.3, 0.2, 0, 60, 0], X: [0, 0, 0] }]]); });
// calling something up out of the ground: the empty hand scoops low and pulls it up, the weapon stands beside
const RAISE = keyed([[0, { ...rest, HR: [-0.28, -0.12, 0.2, 0, 76, 0], HL: [0.24, -0.34, 0.24, 0, 20, 0], X: [0, 0, 0] }], [0.22, { hp: [14, 0, 0, 0, 0.06, 0.24], si: [14, 0, 0], ch: [16, 10, 0], hd: [-14, -8, 0], HR: [-0.32, 0.02, 0.2, 0, 84, 0], HL: [0.12, -0.46, 0.42, 0, 0, 0], X: [0, 0, 0] }], [0.45, { hp: [-4, 0, 0, 0, -0.02, 0], si: [-6, 0, 0], ch: [-14, -6, 0], hd: [-12, 6, 0], HR: [-0.34, 0.1, 0.16, 0, 88, 0], HL: [0.24, 0.4, 0.3, 0, 90, 0], X: [0, 0, 0] }], [0.75, { hp: [-4, 0, 0, 0, -0.03, -0.01], si: [-8, 0, 0], ch: [-16, -8, 0], hd: [-14, 8, 0], HR: [-0.34, 0.1, 0.14, 0, 90, 0], HL: [0.27, 0.46, 0.22, 0, 100, 0], X: [0, 0, 0] }], [1, { ...rest, HR: [-0.28, -0.1, 0.2, 0, 78, 0], HL: [0.26, -0.1, 0.26, 0, 50, 0], X: [0, 0, 0] }]]);
const WIN = keyed([[0, { hp: [0, -8, 0, 0, 0, 0.05], si: [0, 0, 0], ch: [-2, -8, 0], hd: [-4, 10, 0], HR: [-0.26, 0.16, 0.1, 0, 84, 0], HL: [0.32, -0.2, 0.2, 0, 60, 0], X: [0, 0, 0] }], [0.3, { hp: [-4, -10, 0, 0, 0, -0.03], si: [-8, 0, 0], ch: [-14, -10, 0], hd: [-18, 12, 0], HR: [-0.22, 0.56, 0.06, 0, 92, 0], HL: [0.36, -0.1, 0.16, 0, 60, 0], X: [0, 0, 0] }], [0.62, { hp: [-4, -10, 0, 0, 0, -0.03], si: [-8, 0, 0], ch: [-13, -10, 0], hd: [-18, 12, 0], HR: [-0.22, 0.54, 0.07, 0, 90, 0], HL: [0.36, -0.1, 0.16, 0, 60, 0], X: [0, 0, 0] }], [1, { hp: [0, -8, 0, 0, 0, 0.05], si: [0, 0, 0], ch: [-2, -8, 0], hd: [-4, 10, 0], HR: [-0.26, 0.16, 0.1, 0, 84, 0], HL: [0.32, -0.2, 0.2, 0, 60, 0], X: [0, 0, 0] }]]);
// the roar: a breath in with everything drawn together, then chest and arms thrown open
const ROAR = keyed([[0, { ...rest, HR: [-0.22, -0.26, 0.24, 20, 30, 0], HL: [0.22, -0.26, 0.24, 0, 30, 0], X: [0, 0, 0] }], [0.24, { hp: [16, 0, 0, 0, 0.02, 0.2], si: [16, 0, 0], ch: [18, 0, 0], hd: [6, 0, 0], HR: [-0.16, -0.3, 0.32, 30, 6, 0], HL: [0.16, -0.28, 0.34, 0, 60, 0], X: [0, 0, 0] }], [0.44, { hp: [-4, 0, 0, 0, 0.04, 0.1], si: [-12, 0, 0], ch: [-18, 0, 0], hd: [-22, 0, 0], HR: [-0.5, -0.02, 0.06, -60, 50, 0], HL: [0.54, -0.04, 0, 60, 50, 0], X: [0, 0, 0] }], [0.86, { hp: [-4, 0, 0, 0, 0.04, 0.11], si: [-12, 0, 0], ch: [-18, 0, 0], hd: [-24, 0, 0], HR: [-0.51, -0.06, 0.03, -66, 44, 0], HL: [0.55, -0.08, -0.04, 60, 46, 0], X: [0, 0, 0] }], [1, { hp: [2, 0, 0, 0, 0, 0.07], si: [0, 0, 0], ch: [-4, 0, 0], hd: [-8, 0, 0], HR: [-0.42, -0.22, 0.12, -30, 16, 0], HL: [0.42, -0.2, 0.12, 30, 40, 0], X: [0, 0, 0] }]]);
const BLINK = keyed([[0, { hp: [10, 0, 0, 0, 0.04, 0.2], si: [10, 0, 0], ch: [10, 0, 0], hd: [-14, 0, 0], HR: [-0.3, -0.2, 0.3, -10, 70, 0], HL: [0.44, -0.2, 0.12, 0, 40, 0], X: [0, 0, 0] }], [1, { hp: [4, 0, 0, 0, 0.02, 0.09], si: [2, 0, 0], ch: [0, 0, 0], hd: [-4, 0, 0], HR: [-0.28, -0.16, 0.26, 0, 74, 0], HL: [0.4, -0.14, 0.14, 0, 40, 0], X: [0, 0, 0] }]]);
// three arrows out of the air (0.08, 0.18, 0.28 s of 0.38)
const VAULT = keyed([[0, { ...rest, HL: [0.12, 0, 0.5, 0, 74, 0], X: [0, 0, 0.3] }], ...[0.21, 0.47, 0.74].flatMap((t) => [[t - 0.015, { si: [-4, -8, 0], ch: [-4, -26, 0], hd: [4, 34, 0], HL: [0.06, 0.08, 0.6, 0, 84, 0], X: [0, 0, 0.9] }], [t + 0.02, { si: [-4, -8, 0], ch: [-4, -26, 0], hd: [4, 34, 0], HL: [0.06, 0.08, 0.61, 0, 82, 0], X: [0, 0, 0.02] }]]), [1, { ...rest, HL: [0.16, -0.05, 0.46, 0, 66, 0], X: [0, 0, 0] }]]);
// the dash: 0-0.2 the push, long and low to 0.75, then the front foot catches the body. hp here moves the legs too (whole-body lean)
export const DASH = keyed([[0, { hp: [16, 0, 0, 0, 0, 0], si: [8, 0, 0], ch: [6, 0, 0], hd: [-14, 0, 0] }], [0.2, { hp: [34, 0, 0, 0, 0, 0.02], si: [12, 0, 0], ch: [8, 0, 0], hd: [-34, 0, 0] }], [0.62, { hp: [30, 0, 0, 0, 0, 0.05], si: [10, 0, 0], ch: [6, 0, 0], hd: [-30, 0, 0] }], [0.82, { hp: [10, 0, 0, 0, 0, 0], si: [16, 0, 0], ch: [12, 0, 0], hd: [-22, 0, 0] }], [1, { hp: [4, 0, 0, 0, 0, 0], si: [10, 0, 0], ch: [8, 0, 0], hd: [-12, 0, 0] }]]);
const DASHARM = keyed([[0, { HR: [-0.3, -0.3, 0.05, 0, 0, 0] }], [0.22, { HR: [-0.38, -0.22, -0.3, -168, 12, 0] }], [0.65, { HR: [-0.4, -0.2, -0.26, -166, 16, 0] }], [1, { HR: [-0.34, -0.3, 0.06, -120, -12, 0] }]]);
const dashStride = warp([[0, 0.1], [0.2, 0.2], [0.68, 0.44], [1, 0.62]]);
/** The empty hand to the mouth, x 0..1. side: which hand has the flask. */
export const DRINK = { l: keyed([[0, { HL: [0.26, -0.3, 0.2, 0, 40, 0] }], [0.28, { HL: [0.08, 0.17, 0.22, -100, 50, 0] }], [0.7, { HL: [0.07, 0.21, 0.21, -100, 80, 0] }], [1, { HL: [0.26, -0.3, 0.2, 0, 40, 0] }]]), r: keyed([[0, { HR: [-0.26, -0.3, 0.2, 0, 40, 0] }], [0.28, { HR: [-0.08, 0.17, 0.2, 60, 50, 0] }], [0.7, { HR: [-0.07, 0.22, 0.19, 80, 100, 0] }], [1, { HR: [-0.26, -0.3, 0.2, 0, 40, 0] }]]) };
const DOWN = keyed([[0, { hp: [16, 0, 4, 0, -0.1, 0.0], si: [16, 0, 0], ch: [16, 6, 4], hd: [22, 0, 6] }]]);
const memo = new Map(), get = (k, f) => { let v = memo.get(k); if (!v) memo.set(k, v = f()); return v; };
// how briskly the body comes back: [rate, seconds of slow start to hurry through]
const REC = { light_a_rec: [1.25, 0], light_b_rec: [1.3, 0.05], reg_a_rec: [1.4, 0], reg_b_rec: [1.8, 0.3], heavy_a_rec: [1.75, 0.12], heavy_b_rec: [1.45, 0.1] };
export const recRate = (c) => (REC[c] ? REC[c][0] : 1.25);
/** One cut: gathers until the last moment, strikes at the clip's own speed (blow exactly at share h), runs out, and goes straight on into the way back. -> {clip, t, back} */
function cut(q, t, h, dur, from) {
  const c = LIB.clips[q.clip], C = CUT[q.clip], w = get([q.clip, h, Math.round(dur * 40), from].join(), () => { const e = Math.min(0.94, h + (C.out - c.hit) * 1.3 / dur), g = Math.max(h * 0.4, h - (c.hit - C.g) * 1.12 / dur); return { e, f: warp([[0, from], [g, Math.max(C.g, from + 0.01)], [h, c.hit], [e, C.out]]) }; });
  if (t <= w.e || !q.rec) return { clip: q.clip, t: w.f(t), rec: q.rec, two: q.two || 0 }; const R = REC[q.rec], x = (t - w.e) * dur; return { clip: q.rec, t: x * R[0] + R[1] * (1 - Math.exp(-x / 0.07)), back: 1, two: q.two || 0 };
}
const line = (a, b) => (t) => a + (b - a) * t;
/** The family's own kind of moves ('two' splits into scythe and the rest; daggers have their own). */
export const kindOf = (fam) => (fam === 'dagger' ? 'dagger' : fam === 'scythe' ? 'scythe' : FAMILIES[fam]?.style || 'one');
/** act -> what to play. x: 0..1 through the act. */
export function plan(A, kind, fam, ctx) {
  const n = A.n || 0, h = FAMILIES[fam]?.hitAt || 0.46, oneH = kind === 'one' || kind === 'dagger', two = kind === 'two' || kind === 'scythe', t = A.t;
  switch (A.name) {
    case 'swing': { const S = SWING[kind], dur = A.dur || FAMILIES[fam]?.t || 0.6; if (S) { const q = S[n % 2]; return { ...cut(q, t, h, dur, q.from[ctx.chain ? 1 : 0]), id: 'swing' + n + (ctx.chain ? 'c' : ''), fade: ctx.chain ? 0.11 : 0.13, full: 1 }; } return { keys: get('sw' + kind + h, () => (KEYS[kind] || KEYS.spear)(h))[n % 2], x: t, front: kind !== 'staff', id: 'swing' + n, fade: 0.1, arrow: kind === 'bow' && t < h }; }
    case 'charge': return { keys: CHARGE[fam === 'axe' || fam === 'mace' ? 'chop' : oneH ? 'one' : fam === 'maul' ? 'slam' : two ? 'two' : kind], x: 1 - (1 - t) ** 2, id: 'charge', fade: 0.12, front: kind === 'spear' || kind === 'bow' || fam === 'axe' || fam === 'mace', arrow: kind === 'bow', sway: t };
    case 'lunge': return { clip: 'lunge', t: line(0.42, 0.72)(t), keys: kind === 'spear' ? LUNGE.spear : LUNGE.one, x: t, id: 'lunge', fade: 0.09, full: 1, front: 1 };
    case 'heavy': switch (A.style) {
      case 'lungeend': return { clip: 'lunge', t: line(0.8, 1.3)(t), id: 'lungeend', fade: 0.1 };
      case 'chop': return { keys: get('chop', () => CHOP(0.4)), x: t, front: 1, id: 'chop', fade: 0.07 };
      case 'sweep': return { ...cut({ clip: 'heavy_a', rec: 'heavy_a_rec', two: 1 }, t, 0.394, (A.dur || 0.66) * 0.86, 0.2), id: 'sweep', fade: 0.1, full: 1, free: 1, spin: ctx.turnOnce(t, 0.12, 0.8) };
      case 'slam': return { clip: 'pound', t: get('slamh', () => warp([[0, 0.14], [0.2, 0.22], [0.42, 0.33], [0.5, 0.36], [0.68, 0.62], [1, 1.02]]))(t), two: 1, id: 'slamh', fade: 0.09, full: 1, tail: 1 };
      case 'bow': return { keys: get('hbow', () => KEYS.bow(0.12))[0], x: Math.max(0.12 * 0.86, t), front: 1, id: 'hbow', fade: 0.08 };
      default: return { keys: get('hstaff', () => KEYS.staff(0.28))[0], x: t, id: 'hstaff', fade: 0.08 }; }
    case 'parry': return { clip: 'shield_up', t: line(0.04, 0.26)(t), id: 'parry', fade: 0.05, parry: 1 };
    case 'dash': return { clip: 'jog_f', t: dashStride(t) * LIB.clips.jog_f.d, lean: t, arm: oneH ? DASHARM : null, id: 'dash', fade: 0.06, full: 1, carry: 1, free: 1 };
    case 'rush': return { clip: 'rush', t: line(0.05, 0.5)(t), id: 'rush', fade: 0.08, full: 1, tail: 1 };
    case 'whirl': return { ...cut({ clip: 'heavy_a', rec: 'heavy_a_rec', two: two ? 1 : 0 }, t, 0.4, (A.dur || 0.5) * 1.1, 0.2), id: 'whirl', fade: 0.09, full: 1, free: 1, spin: ctx.turnOnce(t, 0.08, 0.9) };
    case 'storm': return { clip: 'heavy_a', t: 0.34 + 0.05 * Math.sin(ctx.time * 9), id: 'storm', two: two ? 1 : 0, fade: 0.14, spinV: 15, sink: 0.05 };
    case 'leap': return { clip: 'pound', t: t < 0.7 ? 0.02 + t / 0.7 * 0.14 : 0.16 + (t - 0.7) / 0.3 * 0.15, two: two ? 1 : 0, id: 'leap', fade: 0.1, full: 1, up: 4 * t * (1 - t) * 0.75 };
    case 'slam': return ctx.last === 'leap' ? { clip: 'pound', t: line(0.31, 0.62)(t), two: two ? 1 : 0, id: 'leap', fade: 0.05, full: 1, tail: 1 } : { clip: 'pound', t: get('slam', () => warp([[0, 0.1], [0.26, 0.22], [0.5, 0.33], [0.58, 0.36], [0.8, 0.62], [1, 0.86]]))(t), two: two ? 1 : 0, id: 'slam', fade: 0.08, full: 1, tail: 1 };
    case 'cast': return { keys: CAST[ctx.actN % 2], x: t, front: 1, id: 'cast', fade: 0.07 };
    case 'castbig': return { keys: bigCast(kind), x: t, front: 1, id: 'castbig', fade: 0.09 };
    case 'raise': return { keys: RAISE, x: t, front: 1, id: 'raise', fade: 0.09 };
    case 'roar': return { keys: ROAR, x: t, shake: 0.55 * Math.min(1, Math.max(0, (t - 0.36) / 0.1), Math.max(0, (1 - t) / 0.12)), id: 'roar', fade: 0.07 };
    case 'blink': return { keys: BLINK, x: t, front: 1, id: 'blink', fade: 0.04 };
    case 'throw': return { clip: 'throw', t: get('throw', () => warp([[0, 0.14], [0.14, 0.27], [0.33, 0.38], [0.6, 0.52], [1, 1.0]]))(t), id: 'throw', fade: 0.08 };
    case 'vault': return { clip: t < 0.3 ? 'jump_up' : 'jump_loop', t: t < 0.3 ? 0.16 + t * 0.9 : t * 0.6, keys: kind === 'bow' ? VAULT : null, x: t, tilt: -26 * Math.sin(Math.PI * Math.min(1, t * 1.15)), front: 1, arrow: kind === 'bow', id: 'vault', fade: 0.07, full: 1, up: 4 * t * (1 - t) * 0.8, carry: kind === 'bow' ? 0 : 1 };
    case 'floored': return t < 0.5 ? { clip: 'knock', t: line(0.04, 0.83)(Math.min(1, t / 0.4)), id: 'floored', fade: 0.07, full: 1 } : { clip: 'getup', t: line(0.1, 1.45)((t - 0.5) / 0.5), id: 'getup', fade: 0.2, full: 1 };
    case 'revive': return { clip: 'kneel', t: ctx.time, id: 'revive', fade: 0.25, full: 1 };
    case 'win': return { keys: WIN, x: (ctx.time % 1.5) / 1.5, front: 1, id: 'win', fade: 0.25 };
  } return null;
}
export { DOWN, rest };
