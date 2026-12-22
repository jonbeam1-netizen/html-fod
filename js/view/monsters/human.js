// The human-shaped monsters: the shared skeleton and clips through js/view/anim.js, with each kind's own hunch, limp, tempo and habits laid on top.
// A kind here is data like the others, but: body: proportions (see frame.js), extra: bones of its own, build(f, c): shapes in T-pose, idle / gait: names of clips,
//   add: pose always laid on top, addMove: the same while moving (times how fast), sink: how low it goes on its knees,
//   atk: { id: { c: clip, w: [from, to] seconds for the wind-up, s: [..] the blow, r: [..] spent, aw / as / ar: poses on top, two: 0..1 both hands } }, two: where the other hand holds (metres up the shaft)
// Poses on top turn a bone in the BODY's own axes: x bends forward (an arm: swings back), y turns left, z tilts to its right side up... the same signs as the code-driven kinds.
import * as THREE from '../../../lib/three.module.min.js';
import { Actor, pose, moving, clamp01, smooth, sin, cos, abs, max, min, TAU } from './common.js';
import { LIB, Animator, sampleClip } from './frame.js';
const NAME = { hips: 'pelvis', belly: 'spine_01', chest: 'spine_02', top: 'spine_03', neck: 'neck_01', head: 'Head' }; for (const [s, l] of [['R', '_r'], ['L', '_l']]) Object.assign(NAME, { ['c' + s]: 'clavicle' + l, ['a' + s]: 'upperarm' + l, ['e' + s]: 'lowerarm' + l, ['h' + s]: 'hand' + l, ['l' + s]: 'thigh' + l, ['k' + s]: 'calf' + l, ['f' + s]: 'foot' + l });
const R = new Float32Array(4), T = new Float32Array(4), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _e = new THREE.Euler();
const AIM = [0, 0, 1, 0], GP = [0, 0, 0], GE = [0, 0, 0], GR = new Float32Array(8), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _qi = new THREE.Quaternion(), AK = (dt, r) => 1 - Math.exp(-r * dt);
let KQ = null; const KP = new Float32Array(3), LEFT = ['clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l'];
const mul = (o, oi, a, ai, b, bi) => { const x = a[ai], y = a[ai + 1], z = a[ai + 2], w = a[ai + 3], X = b[bi], Y = b[bi + 1], Z = b[bi + 2], W = b[bi + 3]; o[oi] = w * X + x * W + y * Z - z * Y; o[oi + 1] = w * Y - x * Z + y * W + z * X; o[oi + 2] = w * Z + x * Y - y * X + z * W; o[oi + 3] = w * W - x * X - y * Y - z * Z; };
const imul = (o, oi, a, ai, b, bi) => { const x = -a[ai], y = -a[ai + 1], z = -a[ai + 2], w = a[ai + 3], X = b[bi], Y = b[bi + 1], Z = b[bi + 2], W = b[bi + 3]; o[oi] = w * X + x * W + y * Z - z * Y; o[oi + 1] = w * Y - x * Z + y * W + z * X; o[oi + 2] = w * Z + x * Y - y * X + z * W; o[oi + 3] = w * W - x * X - y * Y - z * Z; };
const euler = (o, x, y, z) => { const a = sin(x / 2), A = cos(x / 2), b = sin(y / 2), B = cos(y / 2), c = sin(z / 2), C = cos(z / 2); o[0] = a * B * C + A * b * c; o[1] = A * b * C - a * B * c; o[2] = A * B * c - a * b * C; o[3] = A * B * C + a * b * c; };

/** Turns laid on top of the clip, by short name (hips belly chest top neck head, c a e h l k f + R/L) or the kind's own bones. Same calls as rigkit's Poser. */
class Layer {
  constructor(rig) { this.rig = rig; this.cur = {}; this.want = {}; this.list = []; const own = rig.sk.list.filter((b) => !LIB.idx[b.name] && LIB.idx[b.name] !== 0 && b.name !== 'root' && !b.name.startsWith('grip')); const held = (b) => { for (let q = b; q; q = q.parent ? rig.sk.by[q.parent] : null) if (q.name.startsWith('grip')) return true; return false; }; for (const n of [...Object.keys(NAME), ...own.map((b) => b.name)]) { this.cur[n] = [0, 0, 0, 0, 0, 0]; this.want[n] = [0, 0, 0, 0, 0, 0]; }
    this.main = LIB.bones.map((b) => { const n = Object.keys(NAME).find((k) => NAME[k] === b); return n ? this.cur[n] : null; }); this.own = own.map((b) => { const P = rig.sk.list[b.pi]; return { c: this.cur[b.name], o: rig.bones[b.name], t: new THREE.Vector3(...b.t), i: held(b) ? null : P.W.clone().invert() }; });
    this.loose = Object.keys(NAME).filter((n) => n !== 'hips').map((n) => ({ c: this.cur[n], i: LIB.idx[NAME[n]], o: rig.bones[NAME[n]], t: new THREE.Vector3(...rig.sk.by[NAME[n]].t), was: false })); }
  clear() { const l = this.W ||= Object.values(this.want); for (let i = 0; i < l.length; i++) { const w = l[i]; w[0] = w[1] = w[2] = w[3] = w[4] = w[5] = 0; } return this; }
  rot(n, x = 0, y = 0, z = 0) { const w = this.want[n]; if (w) { w[0] += x; w[1] += y; w[2] += z; } return this; }
  pos(n, x = 0, y = 0, z = 0) { const w = this.want[n]; if (w) { w[3] += x; w[4] += y; w[5] += z; } return this; }
  ease(dt, rate) {
    const k = rate === Infinity ? 1 : 1 - Math.exp(-rate * dt), W = this.W ||= Object.values(this.want), C = this.C ||= Object.values(this.cur);
    for (let i = 0; i < C.length; i++) { const c = C[i], w = W[i]; c[0] += (w[0] - c[0]) * k; c[1] += (w[1] - c[1]) * k; c[2] += (w[2] - c[2]) * k; c[3] += (w[3] - c[3]) * k; c[4] += (w[4] - c[4]) * k; c[5] += (w[5] - c[5]) * k; }
  }
  /** Onto the pose of the shared bones (called by the Animator before it eases). */
  lay(an, O) { const par = LIB.par, q = O.q, M = an.Mq, h = this.main[0]; O.p[0] += h[3]; O.p[1] -= h[5]; O.p[2] += h[4]; for (let i = 0; i < par.length; i++) { const a = par[i], j = i * 4, A = a < 0 ? an.rq : M, ai = a < 0 ? 0 : a * 4, c = this.main[i]; mul(M, j, A, ai, q, j); if (c && (abs(c[0]) + abs(c[1]) + abs(c[2]) > 0.002)) { euler(R, c[0], c[1], c[2]); mul(T, 0, R, 0, M, j); M[j] = T[0]; M[j + 1] = T[1]; M[j + 2] = T[2]; M[j + 3] = T[3]; imul(q, j, A, ai, M, j); } } }
  /** The kind's own bones, and bones that lie away from their joint (a heap). */
  rest(an) { for (const b of this.own) { const c = b.c; _q.setFromEuler(_e.set(c[0], c[1], c[2])); _v.set(c[3], c[4], c[5]); if (b.i) { _q.premultiply(b.i); _v.applyQuaternion(b.i); } b.o.quaternion.copy(_q); b.o.position.copy(b.t).add(_v); }
    for (const b of this.loose) { const c = b.c, on = abs(c[3]) + abs(c[4]) + abs(c[5]) > 0.003; if (!on && !b.was) continue; b.was = on; b.o.position.copy(b.t); if (on) { const a = LIB.par[b.i] * 4, M = an.Mq; _q2.set(-M[a], -M[a + 1], -M[a + 2], M[a + 3]); b.o.position.add(_v.set(c[3], c[4], c[5]).applyQuaternion(_q2)); } } }
}
/** Add a pose table k times. */
export const plus = (P, tab, k = 1) => { if (tab && k) for (let q = 0; q < tab.length; q++) { const w = P.want[tab[q][0]], v = tab[q][1]; if (w) for (let i = 0; i < 6; i++) w[i] += v[i] * k; } };
const HITS = ['m_hit0', 'm_hit1', 'm_hit2', 'm_hit3', 'm_hit4'], NONE = pose({});

export class Human extends Actor {
  constructor(type, kind, opts) { super(type, kind, opts); const rig = this.rig; this.an = rig.anim || (rig.anim = new Animator(rig.bones, { cloth: false })); const a = this.an; a.first = true; a.mw = 0; a.v = 0; a.yaw = null; a.y0 = null; a.sink = 0; a.id = ''; a.offT = 1; a.ph = this.n; a.time = this.time; this.no = 0; this.hitNo = (Math.random() * 5) | 0;
    this.q = { moving: 0, moveA: 0, speed: 0, base: kind.idle, gait: kind.gait, clip: null, t: 0, id: '', legs: undefined, arms: kind.arms, sink: 0, fade: 0.15, breath: kind.breath ?? 1, look: 0, hold: { two: kind.two || 0, w: 0 }, pose: (an, O) => { if (kind.keepL) this._keep(O); this.P.lay(an, O); }, hands: kind.aim ? (an, F) => this._aim(an, F) : null, baseT: 0, sinkRate: 10 }; }
  _poser(rig) { return new Layer(rig); }
  /** The left arm stays in the guard of the base clip (a shield), whatever the right one does. */
  _keep(O) { const st = this.s.st, w = st === 'stun' || st === 'lie' || st === 'spawn' ? 0 : st === 'strike' ? 0.75 : 1; this.kw = this.kw === undefined ? w : this.kw + (w - this.kw) * AK(this.dtn, 14); if (this.kw < 0.01) return; if (!KQ) KQ = new Float32Array(LIB.bones.length * 4); sampleClip(LIB.clips[this.k.idle], (this.q.baseT / LIB.clips[this.k.idle].d) % 1, KQ, KP);
    for (const n of LEFT) { const i = LIB.idx[n] * 4; _q.fromArray(O.q, i).slerp(_q2.fromArray(KQ, i), this.kw).toArray(O.q, i); } }
  /** Points the weapon where kind.aim() says (whole-body axes), both fists stay on it. */
  _aim(an, F) { AIM[3] = 0; const w = this.k.aim(this.s, this, AIM); this.aw = this.aw === undefined ? w : this.aw + (w - this.aw) * AK(this.dtn, 14); if (this.aw < 0.01) return; an.gripOf('r', GP, GR); if (AIM[3]) { const y = max(-0.95, min(0, (0.1 - GP[1]) / AIM[3])), h = Math.sqrt(1 - y * y) / (Math.hypot(AIM[0], AIM[2]) || 1); AIM[0] *= h; AIM[1] = y; AIM[2] *= h; } _v.set(AIM[0], AIM[1], AIM[2]).normalize(); _v2.set(0, 1, 0).applyQuaternion(_q.set(GR[0], GR[1], GR[2], GR[3])); if (this.dir) _v.lerpVectors(this.dir, _v, AK(this.dtn, this.s.st === 'strike' ? 60 : 12)).normalize(); (this.dir || (this.dir = _v3.clone())).copy(_v); _q2.setFromUnitVectors(_v2, _v); _qi.identity().slerp(_q2, this.aw).multiply(_q); GR[0] = _qi.x; GR[1] = _qi.y; GR[2] = _qi.z; GR[3] = _qi.w; an.armTo(F, 'r', GP, GR, an.elbow(-1, GE)); an.fk(F); if (this.q.hold.w > 0.01) an.bothHands(F, this.q.hold.two, this.q.hold.w); }
  _stride() { return 2; }
  _body(dt, s) {
    this.s = s; this.dtn = dt; const K = this.k, P = this.P, q = this.q, st = s.st, mv = moving(s), v = Math.hypot(this.vf, this.vs); P.clear(); plus(P, K.add);
    if (st !== this.was) { this.was = st; if (st === 'wind') this.no++; if (st === 'stun') { this.no++; this.hitNo = (this.hitNo + 1 + ((Math.random() * 3) | 0)) % 5; } }
    q.baseT = this.time * (K.idleRate || 1); q.moving = mv ? 1 : this.shuf * 0.7; q.speed = mv ? v / this.size : 0.6; q.moveA = mv ? Math.atan2(this.ds, this.df) : 0; q.clip = null; q.id = 'free'; q.fade = 0.18; q.sink = K.sink || 0; q.legs = undefined; q.look = 0; q.mirror = false; let two = K.two ? K.hold2 ?? 1 : 0, lie = 0;
    if (mv) { const f = min(1, v / (this.nom || 3)); plus(P, K.addMove, f); this.run2 = f; } else this.run2 = 0;
    const A = K.atk[s.atk] || (s.atk && K.atk[Object.keys(K.atk)[0]]);
    if (A && (st === 'wind' || st === 'strike' || st === 'rec')) { const t = clamp01(s.t); q.id = 'a' + this.no; q.clip = A.c; q.fade = 0.22; q.sink = A.sink ?? q.sink; two = A.two ?? two; q.mirror = !!A.mirror;
      if (st === 'wind') { q.t = A.w[0] + (A.w[1] - A.w[0]) * (0.88 * t + 0.12 * smooth(min(1, t * 4))); plus(P, A.aw || NONE, smooth(t)); }
      else if (st === 'strike') { const k = min(1, t * (A.fast || 1.25)); q.t = A.s[0] + (A.s[1] - A.s[0]) * k; plus(P, A.aw || NONE, 1 - min(1, t * 3)); plus(P, A.as || NONE, min(1, t * 2.5)); }
      else { const e = A.free ?? 0.66; if (t < e) { q.t = A.r[0] + (A.r[1] - A.r[0]) * smooth(t / e); plus(P, A.as || NONE, 1 - smooth(t * 3)); plus(P, A.ar || NONE, smooth(t * 3)); } else { q.clip = null; q.id = 'free'; q.fade = 0.34; } } }
    else if (st === 'stun') { const b = this.from === 'wind', c = LIB.clips[b ? 'm_broken' : HITS[this.hitNo]]; q.id = 'h' + this.no; q.fade = 0.05; if (this.sT < c.d * 0.92) { q.clip = c.name; q.t = this.sT; } else { q.clip = 'm_tired'; q.t = this.time; q.id = 'dazed' + this.no; q.fade = 0.3; P.rot('head', 0.2 + sin(this.time * 4) * 0.2, 0, cos(this.time * 4) * 0.25).rot('chest', 0, 0, cos(this.time * 4) * 0.08); } if (b) two = 0; }
    else if (st === 'lie' || st === 'spawn') { const t = st === 'lie' ? 0 : clamp01(s.t); q.id = 'up'; q.fade = 0.12; two = 0; if (st === 'lie' || this.lay) { const c = LIB.clips.m_rise, g = K.heap ? 0.3 : 0.06; q.clip = 'm_rise'; q.t = c.d * smooth(clamp01((t - g) / (0.96 - g))) * 0.97; lie = 1 - smooth((t - g) / (0.9 - g)); if (K.heap) for (let i = 0; i < K.heap.length; i++) { const h = K.heap[i], d = 0.04 + 0.16 * ((i * 0.618 + this.n) % 1), k = 1 - smooth((t - d) / 0.24), w = P.want[h[0]]; if (k > 0 && w) for (let j = 0; j < 6; j++) w[j] = w[j] * (1 - k) + h[1][j] * k; else if (w && t < 0.4) P.rot(h[0], sin(this.time * 40 + i) * 0.06, 0, cos(this.time * 37 + i) * 0.06); } if (st === 'lie') P.want.hips[4] -= 0.03; }
      else { const c = LIB.clips.m_dig; q.clip = 'm_dig'; q.t = c.d * (0.15 * t + 0.85 * t * (2 - t) * 0.5 + 0.425 * t * t); lie = 1 - t; } if (st === 'spawn' && t > 0.96) { q.clip = null; q.id = 'free'; q.fade = 0.25; } const w = P.want; for (const n in w) if (n !== 'hips' && !K.heap) for (let i = 0; i < 3; i++) w[n][i] *= 1 - lie * 0.8; }
    if (K.pose) K.pose(P, s, this, q);
    if (this.broke > 0.02) { const j = this.broke * this.broke; P.rot('chest', -0.25 * j, -0.35 * j, 0).rot('aR', -0.3 * j, -0.5 * j, -0.9 * j).rot('hR', 0, 0, -0.8 * j); }
    if (this.jolt > 0) { const j = this.jolt * this.jolt; P.rot('chest', -0.22 * j, 0.2 * j * this.side, 0).rot('head', -0.3 * j, 0, 0.15 * j * this.side); }
    q.hold.w += (two - q.hold.w) * (this.first ? 1 : 1 - Math.exp(-12 * dt)); P.ease(dt, this.first ? Infinity : st === 'strike' ? 45 : st === 'spawn' ? 30 : this.broke > 0.3 || this.jolt > 0.4 ? 40 : 12);
    if (this.first) this.an.first = true; this.an.update(dt, q); P.rest(this.an); this.ph = this.an.ph; this.low = lie; return lie;
  }
}
/** Which half of the step it is in: -1 .. 1, and the bob twice a step. */
export const stepOf = (a) => sin(a.ph * TAU);
