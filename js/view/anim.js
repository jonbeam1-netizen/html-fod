// The animator: plays the shared motion clips (assets/anim) on any body with our humanoid bones. Heroes, townsfolk and human-shaped monsters.
//
// QUICK START
//   await animReady;                                   // clips.json, humanoid.bin, bodies.json (once for the whole game)
//   const {list, by} = makeBones('knight');            // or take the bones of a sculpted model: same names (see tools/anim/bodies.py)
//   const an = createAnimator(by);                     // by: name -> THREE.Bone, in the T-pose. Missing grip bones are added
//   an.update(dt, { moving:0..1, moveA, speed, base:'idle_sword', clip:'light_a', t:0.12, id:'swing0' });   // every frame
// WHAT IT READS EACH FRAME
//   moving, moveA (travel direction relative to facing), speed (m/s): legs pick walk/run and direction, step rate follows the real speed
//   base     clip for standing still. baseT: its own clock (else it runs by itself). gait: another set of legs, see GAITS
//   clip, t  what the body does now, t in SECONDS of that clip (the caller owns the clock: use warp() to land the blow on time)
//   id       any text; when it changes the body eases over from wherever it is (fade seconds): nothing ever pops, whatever is interrupted
//   face     0..1 how much the chest is turned back to the front when the legs carry the body sideways (default 0.65)
//   low      {clip, t, w}: another clip for hips and legs only (jumping), w 0..1
//   legs     0..1 share of the clip on the legs (default: all when standing, none when moving). mirror: left and right swapped
//   arms     0..1 how much the standing arms replace the running arms (weapon carried steady)
//   pose     function(an): changes the pose by hand after the clip (turn(), armTo() ...), still eased by id
//   wind     m/s from the front that only the cloth feels (dashes, where moving is 0)
//   plant    true: standing feet stay locked to the floor and take a step when the pose leaves them behind, also when turning on the spot (heroes, townsfolk). Leave it off in dashes and falls
//   sink     metres the hips drop, feet stay. lean: [forward, left], look: head turn, breath: 0..2
//   hold     {two: metres from the main hand to the left hand along the shaft, w: 0..1}  both hands on one weapon
// Bones ease with "offset fading": on a change the difference to the old pose is remembered and melts away, so new moves keep their full snap.
import * as THREE from '../../lib/three.module.min.js';
import { clamp, clamp01, lerp, smooth, damp, dampA, wrapA, TAU } from '../core/util.js';
const url = (f) => new URL('../../assets/anim/' + f, import.meta.url), S2 = 1 / (16383 * Math.SQRT2);
export const LIB = { bones: [], idx: {}, par: [], clips: {}, bodies: {}, fist: {} };
const PARENT = { pelvis: -1, spine_01: 'pelvis', spine_02: 'spine_01', spine_03: 'spine_02', neck_01: 'spine_03', Head: 'neck_01', clavicle: 'spine_03', upperarm: 'clavicle', lowerarm: 'upperarm', hand: 'lowerarm', thigh: 'pelvis', calf: 'thigh', foot: 'calf', ball: 'foot' };
/** Adds a set of clips (clips.json + .bin made by a bake script) to LIB. Can be called for several sets: they must share the bone list. */
export function decode(json, buf) {
  const nb = json.bones.length, d = new Int16Array(buf), st = 3 + nb * 3; LIB.bones = json.bones; if (json.fist) LIB.fist = json.fist; json.bones.forEach((b, i) => { LIB.idx[b] = i; }); LIB.par = json.bones.map((b) => { const s = b.match(/^(.*?)(_[lr])?$/), p = PARENT[s[1]] ?? PARENT[b]; return p === -1 ? -1 : LIB.idx[p + (s[2] || '')] ?? LIB.idx[p]; }); LIB.swap = json.bones.map((b) => LIB.idx[b.endsWith('_l') ? b.slice(0, -1) + 'r' : b.endsWith('_r') ? b.slice(0, -1) + 'l' : b]);
  for (const k in json.clips) { const c = json.clips[k], q = new Float32Array(c.n * nb * 4), p = new Float32Array(c.n * 3);
    for (let f = 0; f < c.n; f++) { let o = c.o + f * st; for (let i = 0; i < 3; i++) p[f * 3 + i] = d[o++] / 10000;
      for (let b = 0; b < nb; b++, o += 3) { const A = d[o], E = d[o + 1], G = d[o + 2], big = (A & 1) | ((E & 1) << 1), x = (A >> 1) * S2, y = (E >> 1) * S2, z = (G >> 1) * S2, w = Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z)), j = (f * nb + b) * 4; q[j] = big === 0 ? w : x; q[j + 1] = big === 1 ? w : big === 0 ? x : y; q[j + 2] = big === 2 ? w : big === 3 ? z : y; q[j + 3] = big === 3 ? w : z;
        if (f && q[j] * q[j - nb * 4] + q[j + 1] * q[j + 1 - nb * 4] + q[j + 2] * q[j + 2 - nb * 4] + q[j + 3] * q[j + 3 - nb * 4] < 0) for (let i = 0; i < 4; i++) q[j + i] = -q[j + i]; } }
    LIB.clips[k] = { name: k, n: c.n, d: c.d, loop: !!c.loop, hit: c.hit != null ? c.hit * c.d : null, q, p }; }
}
/** dir: another folder with clips (the clip browser uses it). */
export async function loadAnim(dir = '') { const get = (f) => fetch(dir ? dir + f : url(f)).then((r) => { if (!r.ok) throw new Error('missing ' + f); return r; }); const [j, b, s] = await Promise.all([get('clips.json').then((r) => r.json()), get('humanoid.bin').then((r) => r.arrayBuffer()), fetch(url('bodies.json')).then((r) => r.json())]); decode(j, b); LIB.bodies = s.bodies; return LIB; }
let started = null; export const animReady = { then: (a, b) => (started = started || loadAnim()).then(a, b) };
export const bodyBones = (n) => LIB.bodies[n].bones;
/** Fresh bones for a body of assets/anim/bodies.json, in the T-pose. */
export function makeBones(name) { const list = [], by = {}; for (const [n, p, t, q] of bodyBones(name)) { const b = new THREE.Bone(); b.name = n; b.position.set(...t); b.quaternion.set(...q); list.push(b); by[n] = b; if (p) by[p].add(b); } by.root.updateMatrixWorld(true); return { list, by }; }
/** A painted body on fresh bones, same return shape as rigkit spawnRig(). */
export function spawnBody(name, geometry, mat) { const { list, by } = makeBones(name), root = new THREE.Group(), mesh = new THREE.SkinnedMesh(geometry, mat); mesh.add(by.root); root.add(mesh); root.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(list), new THREE.Matrix4()); mesh.castShadow = true; mesh.frustumCulled = false; const rest = {}; for (const b of list) rest[b.name] = b.position.toArray(); return { root, mesh, mat, u: mat.userData.u, bones: by, rest, dispose() { root.removeFromParent(); mesh.skeleton.dispose(); mat.dispose(); } }; }

// ---------- small maths on flat arrays (no objects made per frame) ----------
const qmul = (o, oi, a, ai, b, bi) => { const x = a[ai], y = a[ai + 1], z = a[ai + 2], w = a[ai + 3], X = b[bi], Y = b[bi + 1], Z = b[bi + 2], W = b[bi + 3]; o[oi] = w * X + x * W + y * Z - z * Y; o[oi + 1] = w * Y - x * Z + y * W + z * X; o[oi + 2] = w * Z + x * Y - y * X + z * W; o[oi + 3] = w * W - x * X - y * Y - z * Z; };
/** o = inverse(a) * b */
const qimul = (o, oi, a, ai, b, bi) => { const x = -a[ai], y = -a[ai + 1], z = -a[ai + 2], w = a[ai + 3], X = b[bi], Y = b[bi + 1], Z = b[bi + 2], W = b[bi + 3]; o[oi] = w * X + x * W + y * Z - z * Y; o[oi + 1] = w * Y - x * Z + y * W + z * X; o[oi + 2] = w * Z + x * Y - y * X + z * W; o[oi + 3] = w * W - x * X - y * Y - z * Z; };
const qrot = (o, a, i, x, y, z) => { const qx = a[i], qy = a[i + 1], qz = a[i + 2], w = a[i + 3], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x); o[0] = x + w * tx + qy * tz - qz * ty; o[1] = y + w * ty + qz * tx - qx * tz; o[2] = z + w * tz + qx * ty - qy * tx; return o; };
const qlerp = (o, oi, a, ai, b, bi, u) => { const s = a[ai] * b[bi] + a[ai + 1] * b[bi + 1] + a[ai + 2] * b[bi + 2] + a[ai + 3] * b[bi + 3] < 0 ? -u : u, r = 1 - u, x = a[ai] * r + b[bi] * s, y = a[ai + 1] * r + b[bi + 1] * s, z = a[ai + 2] * r + b[bi + 2] * s, w = a[ai + 3] * r + b[bi + 3] * s, l = 1 / Math.sqrt(x * x + y * y + z * z + w * w); o[oi] = x * l; o[oi + 1] = y * l; o[oi + 2] = z * l; o[oi + 3] = w * l; };
/** Turn from bend (x), turn (y), tilt (z), radians: q = Y * X * Z. */
export const euler = (o, i, bend, turn, tilt) => { const a = Math.sin(bend / 2), A = Math.cos(bend / 2), b = Math.sin(turn / 2), B = Math.cos(turn / 2), c = Math.sin(tilt / 2), C = Math.cos(tilt / 2); o[i] = a * B * C + A * b * c; o[i + 1] = A * b * C - a * B * c; o[i + 2] = A * B * c - a * b * C; o[i + 3] = A * B * C + a * b * c; return o; };
/** Turn whose y axis is (yx..) and whose z axis is as near as possible to (zx..). */
const qframe = (o, i, yx, yy, yz, zx, zy, zz) => { let l = 1 / (Math.hypot(yx, yy, yz) || 1); yx *= l; yy *= l; yz *= l; const d = zx * yx + zy * yy + zz * yz; zx -= yx * d; zy -= yy * d; zz -= yz * d; l = Math.hypot(zx, zy, zz); if (l < 1e-5) { zx = Math.abs(yz) < 0.9 ? 0 : 1; zy = 0; zz = zx ? 0 : 1; const e = zx * yx + zz * yz; zx -= yx * e; zy -= yy * e; zz -= yz * e; l = Math.hypot(zx, zy, zz); } zx /= l; zy /= l; zz /= l; const xx = yy * zz - yz * zy, xy = yz * zx - yx * zz, xz = yx * zy - yy * zx, t = xx + yy + zz;
  if (t > 0) { const s = 0.5 / Math.sqrt(t + 1); o[i] = (yz - zy) * s; o[i + 1] = (zx - xz) * s; o[i + 2] = (xy - yx) * s; o[i + 3] = 0.25 / s; } else if (xx > yy && xx > zz) { const s = 2 * Math.sqrt(1 + xx - yy - zz); o[i] = 0.25 * s; o[i + 1] = (yx + xy) / s; o[i + 2] = (zx + xz) / s; o[i + 3] = (yz - zy) / s; } else if (yy > zz) { const s = 2 * Math.sqrt(1 + yy - xx - zz); o[i] = (yx + xy) / s; o[i + 1] = 0.25 * s; o[i + 2] = (zy + yz) / s; o[i + 3] = (zx - xz) / s; } else { const s = 2 * Math.sqrt(1 + zz - xx - yy); o[i] = (zx + xz) / s; o[i + 1] = (zy + yz) / s; o[i + 2] = 0.25 * s; o[i + 3] = (xy - yx) / s; } return o; };

export const newPose = () => ({ q: new Float32Array(LIB.bones.length * 4), p: new Float32Array(3) });
/** Clip c at t seconds into pose o. loop clips wrap, others hold their ends. */
export function sample(c, t, o, mirror = false) {
  const nb = LIB.bones.length, u0 = c.loop ? (((t / c.d) % 1) + 1) % 1 : clamp01(t / c.d), x = u0 * (c.n - 1), f = Math.min(c.n - 2, Math.floor(x)), u = x - f, q = c.q, O = o.q;
  for (let i = 0; i < nb; i++) { const a = (f * nb + (mirror ? LIB.swap[i] : i)) * 4, b = a + nb * 4, j = i * 4, r = 1 - u, X = q[a] * r + q[b] * u, Y = q[a + 1] * r + q[b + 1] * u, Z = q[a + 2] * r + q[b + 2] * u, W = q[a + 3] * r + q[b + 3] * u, l = 1 / Math.sqrt(X * X + Y * Y + Z * Z + W * W), m = mirror ? -l : l; O[j] = X * l; O[j + 1] = Y * m; O[j + 2] = Z * m; O[j + 3] = W * l; }
  for (let i = 0; i < 3; i++) o.p[i] = c.p[f * 3 + i] * (1 - u) + c.p[f * 3 + 3 + i] * u; if (mirror) o.p[0] = -o.p[0]; return o;
}
/** Clip c at the share t (0..1) of its length into flat arrays: oq = 4 numbers per LIB.bones, op = place of the pelvis. Used by the monsters. */
export function sampleClip(c, t, oq, op) { const x = clamp01(t) * (c.n - 1), nb = LIB.bones.length, f = Math.min(c.n - 2, Math.floor(x)), u = x - f, a = f * nb * 4, b = a + nb * 4; for (let i = 0; i < nb * 4; i += 4) qlerp(oq, i, c.q, a + i, c.q, b + i, u); for (let i = 0; i < 3; i++) op[i] = c.p[f * 3 + i] * (1 - u) + c.p[f * 3 + 3 + i] * u; }
const mix = (o, a, b, u, from = 0, to = LIB.bones.length) => { for (let i = from; i < to; i++) qlerp(o.q, i * 4, a.q, i * 4, b.q, i * 4, u); };
/** Smooth map through points [[x, y], ...] (always rising): turns the share of an act into seconds of a clip, so the blow lands on time. */
export function warp(pts) { const n = pts.length, X = pts.map((p) => p[0]), Y = pts.map((p) => p[1]), s = [], m = []; for (let i = 0; i < n - 1; i++) s.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i])); for (let i = 0; i < n; i++) m.push(i === 0 ? s[0] : i === n - 1 ? s[n - 2] : s[i - 1] * s[i] <= 0 ? 0 : 2 * s[i - 1] * s[i] / (s[i - 1] + s[i]));
  return (x) => { if (x <= X[0]) return Y[0]; if (x >= X[n - 1]) return Y[n - 1]; let i = 0; while (x > X[i + 1]) i++; const h = X[i + 1] - X[i], u = (x - X[i]) / h, a = u * u, b = a * u; return (2 * b - 3 * a + 1) * Y[i] + (b - 2 * a + u) * h * m[i] + (3 * a - 2 * b) * Y[i + 1] + (b - a) * h * m[i + 1]; }; }

/** Sets of legs. f b: forward and backward loops with their left/right 45 degree versions, v: their real speed (m/s). shift: how much later (share of the loop) the backward loop plants the same foot. */
export const GAITS = {
  hero: { walk: { f: ['walk_fr', 'walk_f', 'walk_fl'], b: ['walk_bl', 'walk_b', 'walk_br'], v: 0.95, vb: 0.99 }, run: { f: ['jog_fr', 'jog_f', 'jog_fl'], b: ['jog_bl', 'jog_b', 'jog_br'], v: 5.8, vb: 4.3 }, shift: 0.24, top: 1.42 },
  dead: { walk: { f: ['z_walk', 'z_walk', 'z_walk'], b: ['z_walk', 'z_walk', 'z_walk'], v: 0.95, vb: 0.95 }, run: { f: ['z_run', 'z_run', 'z_run'], b: ['z_run', 'z_run', 'z_run'], v: 3.85, vb: 3.85 }, shift: 0, top: 1.6 },
};
// scratch shared by all actors
const Tq = new Float32Array(16), Tv = [0, 0, 0], Tw = [0, 0, 0], ID = new Float32Array([0, 0, 0, 1]); let PA, PB, PC;
const spr = (o, to, k, c, dt) => { o.v += ((to - o.x) * k - o.v * c) * dt; o.x += o.v * dt; return o.x; }, sp = (x = 0) => ({ x, v: 0 });

export class Animator {
  constructor(by, { seed = Math.random(), cloth = true } = {}) {
    if (!LIB.bones.length) throw new Error('await animReady first'); const nb = LIB.bones.length, I = LIB.idx; this.by = by; this.bones = LIB.bones.map((n) => by[n]); PA = PA || newPose(); PB = PB || newPose(); PC = PC || newPose();
    this.t = new Float32Array(nb * 3); this.bones.forEach((b, i) => { this.t[i * 3] = b.position.x; this.t[i * 3 + 1] = b.position.y; this.t[i * 3 + 2] = b.position.z; }); const rq = by.root.quaternion; this.rq = new Float32Array([rq.x, rq.y, rq.z, rq.w]);
    this.len = (n) => Math.hypot(...[0, 1, 2].map((k) => this.t[I[n] * 3 + k])); this.leg = (this.len('calf_l') + this.len('foot_l')) / 0.82979; this.a = [this.len('lowerarm_l'), this.len('hand_l')]; this.l = [this.len('calf_l'), this.len('foot_l')]; this.scale = this.leg;
    this.isLeg = LIB.bones.map((n) => /^(pelvis|thigh|calf|foot|ball)/.test(n)); this.O = newPose(); this.off = newPose(); this.offT = 1; this.offD = 0.001; this.Mq = new Float32Array(nb * 4); this.Mp = new Float32Array(nb * 3); this.restM = new Float32Array(nb * 4); this.bones.forEach((b, i) => { b.quaternion.toArray(this.O.q, i * 4); }); this.O.p.set([by.pelvis.position.x, by.pelvis.position.y, by.pelvis.position.z]); this.first = true; this.unscaled = true; this.fk(this.O, 1); this.restM.set(this.Mq);
    for (const s of 'lr') if (!by['grip_' + s] && LIB.bodies.human) { const d = bodyBones('human').find((b) => b[0] === 'grip_' + s), g = new THREE.Bone(); g.name = d[0]; g.position.set(...d[2]); g.quaternion.set(...d[3]); by['hand_' + s].add(g); by[g.name] = g; }
    this.grip = {}; for (const s of 'lr') { const g = by['grip_' + s]; if (g) this.grip[s] = { t: g.position.toArray(), q: new Float32Array(g.quaternion.toArray()) }; } for (const k in LIB.fist) if (by[k]) by[k].quaternion.fromArray(LIB.fist[k]);
    this.time = seed * 20; this.ph = 0; this.mw = 0; this.bwd = false; this.extra = 0; this.dir = 0; this.id = ''; this.v = 0; this.lean = [sp(), sp()]; this.spd = [0, 0]; this.yaw = null; this.yawV = 0; this.head = sp(); this.sink = 0; this.foot = -1; this.travel = 0; this.vy = 0; this.y0 = null;
    if (cloth) this.initCloth();
  }
  i(n) { return LIB.idx[n]; }
  /** Which way the chest looks on average through a loop (radians, + = left). */
  chestYaw(name) { const c = LIB.clips[name]; if (c.yaw == null) { const p = newPose(), i = LIB.idx.spine_03, q = new Float32Array(8); let x = 0, z = 0; for (let k = 0; k < 12; k++) { sample(c, c.d * k / 12, p); this.chain(i, p); q[0] = -this.restM[i * 4]; q[1] = -this.restM[i * 4 + 1]; q[2] = -this.restM[i * 4 + 2]; q[3] = this.restM[i * 4 + 3]; qmul(q, 4, this.cq, 0, q, 0); qrot(Tv, q, 4, 0, 0, 1); x += Tv[0]; z += Tv[2]; } c.yaw = Math.atan2(x, z); } return c.yaw; }
  /** Turns of chest and hips through a clip, frame by frame, running on past half a turn (radians, + = left). */
  twist(c) {
    if (c.tw) return c.tw; const p = newPose(), q = new Float32Array(8), I = LIB.idx, L = [new Float32Array(c.n), new Float32Array(c.n)];
    for (const [j, i] of [I.spine_03, I.pelvis].entries()) { let o = 0, lo = 1e9, hi = -1e9; for (let k = 0; k < c.n; k++) { sample(c, c.d * k / (c.n - 1), p); this.chain(i, p); for (let m = 0; m < 3; m++) q[m] = -this.restM[i * 4 + m]; q[3] = this.restM[i * 4 + 3]; qmul(q, 4, this.cq, 0, q, 0); qrot(Tv, q, 4, 0, 0, 1); const a = Math.atan2(Tv[0], Tv[2]); o = k ? o + wrapA(a - o) : a; L[j][k] = o; lo = Math.min(lo, o); hi = Math.max(hi, o); } const m = Math.round((lo + hi) / 2 / TAU) * TAU; for (let k = 0; k < c.n; k++) L[j][k] -= m; }
    return c.tw = L;
  }
  /** Which way the hips look in pose p (radians). */
  hipYaw(p) { const i = LIB.idx.pelvis * 4, q = this.hy || (this.hy = new Float32Array(8)); this.chain(0, p); for (let m = 0; m < 3; m++) q[m] = -this.restM[i + m]; q[3] = this.restM[i + 3]; qmul(q, 4, this.cq, 0, q, 0); qrot(Tv, q, 4, 0, 0, 1); return Math.atan2(Tv[0], Tv[2]); }
  /** Bones of pose p -> whole-body space (this.Mq, this.Mp). */
  fk(p) { const { Mq, Mp, t } = this, par = LIB.par, nb = par.length; for (let i = 0; i < nb; i++) { const a = par[i], j = i * 4, k = i * 3; if (a < 0) { qmul(Mq, j, this.rq, 0, p.q, j); qrot(Tv, this.rq, 0, p.p[0], p.p[1], p.p[2]); Mp[k] = Tv[0]; Mp[k + 1] = Tv[1]; Mp[k + 2] = Tv[2]; } else { qmul(Mq, j, Mq, a * 4, p.q, j); qrot(Tv, Mq, a * 4, t[k], t[k + 1], t[k + 2]); Mp[k] = Mp[a * 3] + Tv[0]; Mp[k + 1] = Mp[a * 3 + 1] + Tv[1]; Mp[k + 2] = Mp[a * 3 + 2] + Tv[2]; } } }
  /** Turn a bone (and all it carries) in whole-body axes: bend forward, turn left, tilt (radians). Call fk() after a batch of turns before reading positions. */
  turn(bone, bend, turn = 0, tilt = 0, p = this.O) { const i = LIB.idx[bone], a = LIB.par[i], j = i * 4; euler(Tq, 0, bend, turn, tilt); if (a < 0) { qimul(Tq, 4, this.rq, 0, Tq, 0); qmul(Tq, 8, Tq, 4, this.rq, 0); } else { this.chain(a, p); qimul(Tq, 4, this.cq, 0, Tq, 0); qmul(Tq, 8, Tq, 4, this.cq, 0); } qmul(Tq, 12, Tq, 8, p.q, j); for (let k = 0; k < 4; k++) p.q[j + k] = Tq[12 + k]; }
  chain(i, p) { const c = this.cq || (this.cq = new Float32Array(4)), st = []; for (let k = i; k >= 0; k = LIB.par[k]) st.push(k); c.set(this.rq); for (let k = st.length - 1; k >= 0; k--) qmul(c, 0, c, 0, p.q, st[k] * 4); return c; }
  /** Put bone i into pose p so that its whole-body turn is q[qi]; its parent must be up to date in Mq. */
  setModel(p, i, q, qi) { const a = LIB.par[i]; qimul(p.q, i * 4, a < 0 ? this.rq : this.Mq, a < 0 ? 0 : a * 4, q, qi); for (let k = 0; k < 4; k++) this.Mq[i * 4 + k] = q[qi + k]; }
  /** Two-bone reach. n: 'arm' or 'leg', s: 'l'|'r', T: where wrist/ankle goes, pole: where elbow/knee points (whole-body space). */
  reach(p, n, s, T, pole) {
    const I = LIB.idx, arm = n === 'arm', u = I[(arm ? 'upperarm_' : 'thigh_') + s], l = I[(arm ? 'lowerarm_' : 'calf_') + s], h = I[(arm ? 'hand_' : 'foot_') + s], M = this.Mp, L = arm ? this.a : this.l, sg = arm ? -1 : 1; const Sx = M[u * 3], Sy = M[u * 3 + 1], Sz = M[u * 3 + 2]; let dx = T[0] - Sx, dy = T[1] - Sy, dz = T[2] - Sz, d = Math.hypot(dx, dy, dz) || 1e-4; const mx = (L[0] + L[1]) * 0.9985; dx /= d; dy /= d; dz /= d; d = clamp(d, Math.abs(L[0] - L[1]) + 0.06, mx);
    const x = (L[0] * L[0] - L[1] * L[1] + d * d) / (2 * d), y = Math.sqrt(Math.max(0, L[0] * L[0] - x * x)); let k = pole[0] * dx + pole[1] * dy + pole[2] * dz, px = pole[0] - dx * k, py = pole[1] - dy * k, pz = pole[2] - dz * k; k = Math.hypot(px, py, pz); if (k < 1e-4) { px = 0; py = -dz; pz = dy; k = Math.hypot(py, pz) || 1; } px /= k; py /= k; pz /= k;
    const Ex = Sx + dx * x + px * y, Ey = Sy + dy * x + py * y, Ez = Sz + dz * x + pz * y, Hx = Sx + dx * d, Hy = Sy + dy * d, Hz = Sz + dz * d; // the joint folds towards the limb's own +z: the elbow away from the pole, the knee's calf backwards
    qframe(Tq, 0, Ex - Sx, Ey - Sy, Ez - Sz, px * sg, py * sg, pz * sg); qframe(Tq, 4, Hx - Ex, Hy - Ey, Hz - Ez, px * sg, py * sg, pz * sg); this.setModel(p, u, Tq, 0); this.setModel(p, l, Tq, 4); M[l * 3] = Ex; M[l * 3 + 1] = Ey; M[l * 3 + 2] = Ez; M[h * 3] = Hx; M[h * 3 + 1] = Hy; M[h * 3 + 2] = Hz;
  }
  /** Bring the closed fist to a spot. G: grip position, q: turn of what it holds (weapon: y along the shaft, z = edge). Shares the wrist's twist with the forearm. */
  armTo(p, s, G, q, pole) {
    const g = this.grip[s], h = LIB.idx['hand_' + s], l = LIB.idx['lowerarm_' + s]; Tq[8] = -g.q[0]; Tq[9] = -g.q[1]; Tq[10] = -g.q[2]; Tq[11] = g.q[3]; const H = this.hq || (this.hq = new Float32Array(8)); qmul(H, 0, q, 0, Tq, 8); qrot(Tw, H, 0, g.t[0], g.t[1], g.t[2]); this.reach(p, 'arm', s, [G[0] - Tw[0], G[1] - Tw[1], G[2] - Tw[2]], pole);
    qimul(Tq, 0, this.Mq, l * 4, H, 0); const tw = clamp(wrapA(2 * Math.atan2(Tq[1], Tq[3])) * 0.5, -1.2, 1.2); Tq[4] = 0; Tq[5] = Math.sin(tw / 2); Tq[6] = 0; Tq[7] = Math.cos(tw / 2); qmul(Tq, 8, this.Mq, l * 4, Tq, 4); this.setModel(p, l, Tq, 8); this.setModel(p, h, H, 0);
  }
  /** Where a fist's grip is now: writes position into P and turn into q. */
  gripOf(s, P, q) { const g = this.grip[s], h = LIB.idx['hand_' + s]; qrot(P, this.Mq, h * 4, g.t[0], g.t[1], g.t[2]); for (let k = 0; k < 3; k++) P[k] += this.Mp[h * 3 + k]; qmul(q, 0, this.Mq, h * 4, g.q, 0); }
  /** Ease over from the pose on screen to whatever comes now, in d seconds. */
  ease(d) { this.want = Math.max(this.want || 0, d); }

  update(dt, s) {
    dt = Math.min(dt, 0.06); this.time += dt; const C = LIB.clips, O = this.O, nb = LIB.bones.length, I = LIB.idx, up = I.spine_01, U0 = I.clavicle_l; const prevQ = this.pq || (this.pq = newPose()); prevQ.q.set(O.q); prevQ.p.set(O.p); this.want = 0;
    // ---- legs ----
    const mv = clamp01(s.moving || 0), G = GAITS[s.gait || 'hero'], sc = this.leg; this.v = damp(this.v, mv > 0.02 ? s.speed || 0 : this.v, 16, dt); const go = clamp01(mv / 0.22); this.mw = damp(this.mw, go, go > this.mw ? 18 : 13, dt); /* slow is still a whole step, only fewer of them */ if (this.mw < 0.004) this.mw = 0; if (this.mw > 0.996) this.mw = 1; const mw = this.mw; this.foot = -1;
    const idle = C[s.base] || C.idle; sample(idle, s.baseT ?? this.time, PA);
    if (mw > 0) { const A = wrapA(s.moveA || 0); // forward loops cover travel up to a bit past sideways, backward loops the rest; what is left is a turn of the hips
      if (mv > 0.05) { const a = Math.abs(A), was = this.bwd; if (mw < 0.1) this.bwd = a > 1.75; else if (a > 2.05) this.bwd = true; else if (a < 1.5) this.bwd = false; if (was !== this.bwd) { this.ph = (this.ph + (this.bwd ? G.shift : -G.shift) + 1) % 1; this.ease(0.2); } const loc = this.bwd ? wrapA(A + Math.PI) : A, q = Math.PI / 4, cd = clamp(loc, -q, q); if (mw < 0.1) { this.dir = cd; this.extra = loc - cd; } this.dir = damp(this.dir, cd, 14, dt); this.extra = damp(this.extra, loc - cd, 14, dt); }
      const v = this.v / sc, W = G.walk, R = G.run, b = this.bwd, vw = b ? W.vb : W.v, vr = b ? R.vb : R.v, r = clamp01((v - vw * 1.15) / (vr * 0.9 - vw * 1.15)), cw = C[W.f[1]].d, cr = C[R.f[1]].d, stride = lerp(vw * cw, vr * cr, r), rate = Math.min(v / stride, G.top / cr * lerp(1.1, 1, r)), p0 = this.ph; this.ph = (this.ph + rate * dt) % 1; this.rate = rate; const ph = this.ph, crossed = (x) => (p0 < x && ph >= x) || (ph < p0 && (x > p0 || x <= ph)), pl = b ? 0.3 : 0.05; if (mw > 0.5) { if (crossed(pl)) this.foot = 0; else if (crossed(pl + 0.5)) this.foot = 1; }
      const d = this.dir / (Math.PI / 4), set = (g, o) => { const L = b ? g.b : g.f, side = d >= 0 ? L[2] : L[0], c1 = C[L[1]], c2 = C[side]; sample(c1, ph * c1.d, o); const w = Math.abs(d); if (w > 0.01 && c2 !== c1) { sample(c2, ph * c2.d, PB2); mix(o, o, PB2, w); for (let k = 0; k < 3; k++) o.p[k] += (PB2.p[k] - o.p[k]) * w; } };
      const PB2 = this.p2 || (this.p2 = newPose()), PW = this.p3 || (this.p3 = newPose()); set(R, PB); if (r < 1) { set(W, PW); mix(PB, PW, PB, r); for (let k = 0; k < 3; k++) PB.p[k] = lerp(PW.p[k], PB.p[k], r); }
      const E = this.extra; if (Math.abs(E) > 0.01) this.turn('pelvis', 0, E, 0, PB);
      const cy = (g) => { const L = b ? g.b : g.f, c1 = this.chestYaw(L[1]); return c1 + (this.chestYaw(d >= 0 ? L[2] : L[0]) - c1) * Math.abs(d); }, off = -(lerp(cy(W), cy(R), r) + E) * (s.face ?? 0.65); if (Math.abs(off) > 0.01) { this.turn('spine_01', 0, off * 0.3, 0, PB); this.turn('spine_02', 0, off * 0.35, 0, PB); this.turn('spine_03', 0, off * 0.35, 0, PB); const h = clamp(off / (s.face ?? 0.65) * (1 - (s.face ?? 0.65)) * 0.8, -0.8, 0.8); this.turn('neck_01', 0, h * 0.4, 0, PB); this.turn('Head', 0, h * 0.6, 0, PB); }
      const arms = s.arms ?? 0.55; if (arms > 0) mix(PB, PB, PA, arms, U0, I.hand_l + 1 > I.thigh_l ? nb : I.hand_l + 1), mix(PB, PB, PA, arms, I.clavicle_r, I.hand_r + 1);
      mix(O, PA, PB, mw); for (let k = 0; k < 3; k++) O.p[k] = lerp(PA.p[k], PB.p[k], mw);
    } else { O.q.set(PA.q); O.p.set(PA.p); if (mv < 0.02) this.ph = 0.02; }
    if (s.low && s.low.w > 0.001) { const c = C[s.low.clip], w = s.low.w; sample(c, s.low.t, PC); this.chain(0, O); qmul(Tq, 0, this.cq, 0, O.q, up * 4); for (let i = 0; i < nb; i++) if (this.isLeg[i]) qlerp(O.q, i * 4, O.q, i * 4, PC.q, i * 4, w); for (let k = 0; k < 3; k++) O.p[k] = lerp(O.p[k], PC.p[k], w); this.chain(0, O); qimul(O.q, up * 4, this.cq, 0, Tq, 0); }
    // ---- what the body does ----
    const clip = s.clip ? C[s.clip] : null; this.legW = 1;
    if (clip) { sample(clip, s.t || 0, PC, !!s.mirror); const wl = s.legs ?? 1 - mw, w = s.weight ?? 1; this.legW = wl; // the chest keeps the clip's own direction whatever the hips do
      this.chain(0, PC); qmul(Tq, 0, this.cq, 0, PC.q, up * 4); for (let i = 0; i < nb; i++) { const leg = this.isLeg[i]; qlerp(O.q, i * 4, O.q, i * 4, PC.q, i * 4, leg ? wl * w : w); } this.chain(0, O); qimul(Tq, 4, this.cq, 0, Tq, 0); qlerp(O.q, up * 4, O.q, up * 4, Tq, 4, w); for (let k = 0; k < 3; k++) O.p[k] = lerp(O.p[k], PC.p[k], wl * w);
      // no spine turns further than a body can: past 45 degrees between hips and chest it gets stiffer, 75 is the end. On the run the hips give a little
      const tw = this.twist(clip), fx = clamp01((s.t || 0) / clip.d) * (clip.n - 1), f0 = Math.min(clip.n - 2, Math.floor(fx)), mi = s.mirror ? -1 : 1, cy = mi * lerp(tw[0][f0], tw[0][f0 + 1], fx - f0), py = mi * lerp(tw[1][f0], tw[1][f0 + 1], fx - f0); if (wl < 1) { const h = clamp(py, -1.4, 1.4) * 0.32 * (1 - wl) * w; this.turn('pelvis', 0, h, 0, O); this.turn('spine_01', 0, -h, 0, O); }
      let rel = cy - (wl > 0.99 ? py : this.hipYaw(O)); if (wl < 0.99) if (Math.abs(rel) > 3.9) rel -= Math.sign(rel) * TAU; const ar = Math.abs(rel); if (ar > 0.78) { const ex = (ar - 0.78 - 0.52 * Math.tanh((ar - 0.78) / 0.52)) * Math.sign(rel) * w; this.turn('spine_01', 0, -ex * 0.3, 0, O); this.turn('spine_02', 0, -ex * 0.35, 0, O); this.turn('spine_03', 0, -ex * 0.35, 0, O); } }
    // hips height for this body's legs
    O.p[0] *= sc; O.p[1] *= sc; O.p[2] = 0.1037 + (O.p[2] - 0.1037) * sc; if (s.pose) s.pose(this, O, dt);
    // ---- ease away the difference to what was on screen ----
    const id = s.id ?? s.clip ?? ''; if (id !== this.id) { this.id = id; this.ease(s.fade ?? 0.14); }
    if (this.first) { this.first = false; this.want = 0; this.offT = 1; } if (this.want) { for (let i = 0; i < nb * 4; i += 4) { Tq[0] = -O.q[i]; Tq[1] = -O.q[i + 1]; Tq[2] = -O.q[i + 2]; Tq[3] = O.q[i + 3]; qmul(this.off.q, i, prevQ.q, i, Tq, 0); if (this.off.q[i + 3] < 0) for (let k = 0; k < 4; k++) this.off.q[i + k] *= -1; } for (let k = 0; k < 3; k++) this.off.p[k] = prevQ.p[k] - O.p[k]; this.offT = 0; this.offD = this.want; }
    if (this.offT < 1) { this.offT = Math.min(1, this.offT + dt / this.offD); const k = 1 - smooth(this.offT); if (k > 0) { for (let i = 0; i < nb * 4; i += 4) { qlerp(Tq, 0, ID, 0, this.off.q, i, k); qmul(Tq, 4, Tq, 0, O.q, i); for (let j = 0; j < 4; j++) O.q[i + j] = Tq[4 + j]; } for (let j = 0; j < 3; j++) O.p[j] += this.off.p[j] * k; } }
    // ---- alive: lean into speed changes, late head, breath ---- (on a copy, so it never feeds back)
    const F = this.F || (this.F = newPose()); F.q.set(O.q); F.p.set(O.p); const vx = mv * (s.speed || 0) * Math.sin(s.moveA || 0), vz = mv * (s.speed || 0) * Math.cos(s.moveA || 0), root = this.root || (this.root = this.by.root.parent && this.by.root.parent.parent) || this.by.root, yaw = s.yaw ?? root.rotation.y;
    if (this.yaw === null) this.yaw = yaw; const yv = dt > 0 ? clamp(wrapA(yaw - this.yaw) / dt, -16, 16) : 0; this.yaw = yaw; this.yawV = damp(this.yawV, yv, 14, dt); if (dt > 0) { this.spd[0] = damp(this.spd[0], vx, 7, dt); this.spd[1] = damp(this.spd[1], vz, 7, dt); }
    const lf = clamp((vz - this.spd[1]) * 0.045 + vz * 0.012, -0.22, 0.3) + (s.lean ? s.lean[0] : 0), ll = clamp((vx - this.spd[0]) * 0.04 + vx * 0.01, -0.22, 0.22) + (s.lean ? s.lean[1] : 0); spr(this.lean[0], lf, 150, 17, dt); spr(this.lean[1], ll, 150, 17, dt);
    const br = Math.sin(this.time * 1.9) * 1.6 * (s.breath ?? 1), lx = this.lean[0].x, lz = -this.lean[1].x, tw = clamp(-this.yawV * 0.022, -0.3, 0.3); this.turn('spine_01', lx * 0.5, tw * 0.4, lz * 0.5, F); this.turn('spine_03', lx * 0.5 + br * 0.014, tw * 0.6, lz * 0.5, F); this.turn('clavicle_l', 0, 0, br * 0.02, F); this.turn('clavicle_r', 0, 0, -br * 0.02, F);
    spr(this.head, clamp(this.yawV * 0.05, -0.5, 0.5) + (s.look || 0), 120, 15, dt); this.turn('neck_01', -lx * 0.5 + (s.nod || 0) * 0.4, this.head.x * 0.4, -lz * 0.5, F); this.turn('Head', -lx * 0.3 + (s.nod || 0) * 0.6, this.head.x * 0.6, -lz * 0.3, F); this.fk(F);
    // ---- hips lower, feet stay ----
    this.sink = damp(this.sink, s.sink || 0, s.sinkRate || 14, dt); if (Math.abs(this.sink) > 0.004) { const k = this.sink * sc, a = I.foot_l * 3, b = I.foot_r * 3, M = this.Mp, fa = this.fa || (this.fa = [new Float32Array(4), new Float32Array(4)]), A = [M[a], M[a + 1], M[a + 2]], B = [M[b], M[b + 1], M[b + 2]]; for (let j = 0; j < 4; j++) { fa[0][j] = this.Mq[I.foot_l * 4 + j]; fa[1][j] = this.Mq[I.foot_r * 4 + j]; } F.p[2] -= k; this.fk(F); const y0 = 0.1037; for (const [n, T, q] of [['l', A, fa[0]], ['r', B, fa[1]]]) { T[1] = Math.max(T[1], y0); this.knee(n, Tw); this.reach(F, 'leg', n, T, [Tw[0], Tw[1], Tw[2]]); this.setModel(F, I['foot_' + n], q, 0); } this.fk(F); }
    this.plant(F, s, dt, root, yaw);
    if (s.hold && s.hold.w > 0.01) this.bothHands(F, s.hold.two, s.hold.w); if (s.hands) { s.hands(this, F, dt); this.fk(F); }
    // ---- onto the bones ----
    for (let i = 0; i < nb; i++) this.bones[i].quaternion.set(F.q[i * 4], F.q[i * 4 + 1], F.q[i * 4 + 2], F.q[i * 4 + 3]); this.bones[0].position.set(F.p[0], F.p[1], F.p[2]);
    const y = root.position.y + this.Mp[1]; if (this.y0 === null) this.y0 = y; this.vy = damp(this.vy, dt > 0 ? clamp((y - this.y0) / dt, -9, 9) : 0, 16, dt); this.y0 = y; this.vx = vx; this.vz = vz + (s.wind || 0); if (this.sk || this.cp) this.cloth(dt, s);
  }
  /** Keeps standing feet where they are in the world. A foot the pose has left behind takes a quick step. */
  plant(F, s, dt, root, yaw) {
    const I = LIB.idx, M = this.Mp, ft = this.ft || (this.ft = [0, 1].map(() => ({ on: false, x: 0, z: 0, a: 0, ox: 0, oz: 0, oa: 0, st: 1, fx: 0, fz: 0, fa: 0, lift: 0 }))), on = this.mw < 0.05 && s.plant === true && !(s.low && s.low.w > 0.3) && !(s.spinV), c = Math.cos(yaw), sn = Math.sin(yaw), sc = root.scale.x || 1, rx = root.position.x / sc, rz = root.position.z / sc; let any = false;
    for (let k = 0; k < 2; k++) { const f = ft[k], o = ft[1 - k], b = (k ? I.foot_r : I.foot_l) * 3, lx = M[b], ly = M[b + 1], lz = M[b + 2], wx = rx + lx * c + lz * sn, wz = rz - lx * sn + lz * c, low = ly < 0.135; f.lift = 0;
      if (on && low) { if (!f.on) { f.on = true; f.x = wx + f.ox; f.z = wz + f.oz; f.a = yaw + f.oa; f.st = 1; }
        const e = Math.hypot(wx - f.x, wz - f.z), ea = Math.abs(wrapA(yaw - f.a)); if (f.st < 1) { f.st = Math.min(1, f.st + dt / 0.16); const u = smooth(f.st); f.x = lerp(f.fx, wx, u); f.z = lerp(f.fz, wz, u); f.a = f.fa + wrapA(yaw - f.fa) * u; f.lift = Math.sin(Math.PI * f.st) * 0.075; } else if (e > 0.6) { f.x = wx; f.z = wz; f.a = yaw; } else if ((e > 0.13 || ea > 0.42) && (o.st >= 1 || e > 0.3)) { f.st = 0; f.fx = f.x; f.fz = f.z; f.fa = f.a; }
        f.ox = f.x - wx; f.oz = f.z - wz; f.oa = wrapA(f.a - yaw); } else { f.on = false; f.st = 1; const q = Math.exp(-(on ? 14 : 24) * dt); f.ox *= q; f.oz *= q; f.oa *= q; } if (Math.abs(f.ox) + Math.abs(f.oz) + Math.abs(f.oa) + f.lift > 0.002) any = true; }
    if (!any) return; const T = this.pT || (this.pT = [[0, 0, 0], [0, 0, 0]]), q = this.pQ || (this.pQ = new Float32Array(8));
    for (let k = 0; k < 2; k++) { const f = ft[k], i = k ? I.foot_r : I.foot_l; T[k][0] = M[i * 3] + f.ox * c - f.oz * sn; T[k][1] = M[i * 3 + 1] + f.lift; T[k][2] = M[i * 3 + 2] + f.ox * sn + f.oz * c; Tq[0] = 0; Tq[1] = Math.sin(f.oa / 2); Tq[2] = 0; Tq[3] = Math.cos(f.oa / 2); qmul(q, k * 4, Tq, 0, this.Mq, i * 4); }
    for (let k = 0; k < 2; k++) { const n = k ? 'r' : 'l', i = k ? I.foot_r : I.foot_l; this.knee(n, Tw); this.reach(F, 'leg', n, T[k], [Tw[0], Tw[1], Tw[2]]); this.setModel(F, i, q, k * 4); } this.fk(F);
  }
  knee(n, o) { const a = LIB.idx['thigh_' + n] * 4; return qrot(o, this.Mq, a, 0, 0, 1); }
  /** Left hand onto the shaft g metres from the main hand. If the arms cannot span it the weapon comes closer. */
  bothHands(p, g, w) {
    const I = LIB.idx, P = this.gp || (this.gp = [0, 0, 0]), q = this.gq || (this.gq = new Float32Array(8)), M = this.Mp, mx = (this.a[0] + this.a[1]) * 0.985 + 0.06; this.gripOf('r', P, q); const X = P[0], Y = P[1], Z = P[2]; qrot(Tv, q, 0, 0, g, 0); const ox = Tv[0], oy = Tv[1], oz = Tv[2], L = I.upperarm_l * 3, R = I.upperarm_r * 3;
    for (let i = 0; i < 4; i++) { let dx = P[0] + ox - M[L], dy = P[1] + oy - M[L + 1], dz = P[2] + oz - M[L + 2], d = Math.hypot(dx, dy, dz); if (d > mx) { const k = (d - mx) / d * w; P[0] -= dx * k; P[1] -= dy * k; P[2] -= dz * k; } dx = P[0] - M[R]; dy = P[1] - M[R + 1]; dz = P[2] - M[R + 2]; d = Math.hypot(dx, dy, dz); if (d > mx) { const k = (d - mx) / d; P[0] -= dx * k; P[1] -= dy * k; P[2] -= dz * k; } }
    if (Math.hypot(P[0] - X, P[1] - Y, P[2] - Z) > 0.003) this.armTo(p, 'r', P, q, this.elbow(-1, [0, 0, 0]));
    // a comfortable fist: thumb towards the blade, fingers carrying on the line of the forearm
    const pole = this.elbow(1, [0, 0, 0]), lh = I.lowerarm_l * 3, T = [P[0] + ox, P[1] + oy, P[2] + oz], keep = this.kq || (this.kq = new Float32Array(12)); for (const [j, n] of ['upperarm_l', 'lowerarm_l', 'hand_l'].entries()) for (let k = 0; k < 4; k++) keep[j * 4 + k] = p.q[I[n] * 4 + k];
    let fx = T[0] - M[lh], fy = T[1] - M[lh + 1], fz = T[2] - M[lh + 2]; for (let i = 0; i < 2; i++) { qrot(Tv, q, 0, 0, 1, 0); qframe(q, 4, Tv[0], Tv[1], Tv[2], fx, fy, fz); this.armTo(p, 'l', T, q.subarray(4), pole); fx = T[0] - M[lh]; fy = T[1] - M[lh + 1]; fz = T[2] - M[lh + 2]; }
    if (w < 1) for (const [j, n] of ['upperarm_l', 'lowerarm_l', 'hand_l'].entries()) qlerp(p.q, I[n] * 4, keep, j * 4, p.q, I[n] * 4, w); this.fk(p);
  }
  /** Where an elbow likes to point: down, out and a little back, seen from the chest. side -1 right, 1 left. */
  elbow(side, o) { const c = LIB.idx.spine_03 * 4; qimul(Tq, 12, this.restM, c, ID, 0); qmul(Tq, 8, this.Mq, c, Tq, 12); return qrot(o, Tq, 8, side * 0.6, -0.7, -0.4); }

  // ---------- cloth: springs, pushed by the legs ----------
  initCloth() {
    const b = this.by, rel = (n) => b[n].quaternion.clone(), S = [], pan = (a, c, ang, o = {}) => { if (b[a]) S.push({ a: b[a], b: b[c], c: b[o.c], ra: rel(a), rc: b[c] ? rel(c) : null, f: Math.abs(ang) < 60, k: Math.abs(ang) > 120, left: ang > 0, mid: ang === 0 || ang === 180, side: Math.abs(ang) === 90, sx: Math.sin(ang * Math.PI / 180), ph: ang, x: sp(), z: sp(), y: sp() }); };
    for (const [n, a] of [['br', -145], ['r', -90], ['fr', -32], ['fl', 32], ['l', 90], ['bl', 145]]) pan('skirt_' + n + '_1', 'skirt_' + n + '_2', a); pan('cloth_front_1', 'cloth_front_2', 0, { c: 'cloth_front_3' }); pan('cloth_back_1', 'cloth_back_2', 180, { c: 'cloth_back_3' }); this.sk = S.length ? S : null;
    const cape = (n, side) => { if (b[n + '1']) this.cp.push({ b1: b[n + '1'], b2: b[n + '2'], b3: b[n + '3'], q: rel(n + '1'), side, a: sp(0.1), b: sp(0.1), c: sp(0.05), z: sp(), z2: sp() }); }; this.cp = []; cape('cape_', 0); cape('cloth_cape_c', 0); cape('cloth_cape_l', 1); cape('cloth_cape_r', -1); if (!this.cp.length) this.cp = null;
    const h = b.hair_1 || b.cloth_plume_1; this.pads = b.pad_l ? { l: rel('pad_l'), r: rel('pad_r'), lx: new THREE.Quaternion(), rx: new THREE.Quaternion() } : null; this.hair = h ? { b: h, q: h.quaternion.clone(), b2: b.cloth_plume_2, x: sp(), z: sp() } : null; this.Lg = { l: [0, 0, 0], r: [0, 0, 0], m: [0, 0, 0] };
  }
  /** Turn of a bone since the T-pose, as a frame: writes into o[i]. */
  frame(n, o, i) { const a = LIB.idx[n] * 4; qimul(Tq, 12, this.restM, a, ID, 0); qmul(o, i, this.Mq, a, Tq, 12); }
  cloth(dt, s) {
    const F = this.fq || (this.fq = new Float32Array(16)), I = LIB.idx, M = this.Mp, t = this.time, spin = this.yawV + (s.spinV || 0); if (dt <= 0) return; const inv = (i, x, y, z, o) => { Tq[0] = -F[i]; Tq[1] = -F[i + 1]; Tq[2] = -F[i + 2]; Tq[3] = F[i + 3]; return qrot(o, Tq, 0, x, y, z); };
    this.frame('pelvis', F, 0); this.frame('spine_03', F, 4); const D = this.dn || (this.dn = [0, 0, 0]), W = this.wv || (this.wv = [0, 0, 0]), vy = clamp(this.vy, -5, 5);
    if (this.sk) { inv(0, 0, -1, 0, D); const dy = Math.max(0.25, -D[1]), hx = clamp(Math.atan2(-D[2], dy), -1.1, 1.1), hz = clamp(Math.atan2(D[0], dy), -0.8, 0.8); this.hipX = hx; inv(0, this.vx, 0, this.vz, W); const vf = W[2], vl = W[0], fl = Math.min(0.8, Math.abs(spin) * 0.045 + Math.max(0, -vy) * 0.09), run = clamp01(Math.hypot(this.vx, this.vz) / 6) * this.mw;
      for (const n of 'lr') { const a = I['thigh_' + n] * 3, k = I['calf_' + n] * 3, f = I['foot_' + n] * 3, L = this.Lg[n]; inv(0, M[k] - M[a], M[k + 1] - M[a + 1], M[k + 2] - M[a + 2], Tv); L[0] = Math.atan2(-Tv[2], Math.max(0.04, -Tv[1])); L[2] = Math.atan2(Tv[0], Math.max(0.1, -Tv[1])); inv(0, M[f] - M[k], M[f + 1] - M[k + 1], M[f + 2] - M[k + 2], Tv); L[1] = clamp(Math.atan2(-Tv[2], Math.max(0.04, -Tv[1])), -1.5, 1.5); }
      const A = this.Lg.l, B = this.Lg.r, Mi = this.Lg.m; for (const k of this.sk) { let L = k.left ? A : B; if (k.mid) { const u = k.f ? (A[0] < B[0] ? A : B) : A[0] > B[0] ? A : B; Mi[0] = u[0]; Mi[1] = u[1]; Mi[2] = 0; L = Mi; } let x = hx + vf * 0.035 + Math.sin(t * 7 + k.ph) * 0.03 * run; if (k.f) x -= fl; if (k.k) x += fl; if (k.f) x = Math.min(x, L[0] - 0.05, 0.08); else if (k.k) x = Math.max(x, L[0] + 0.03, -0.08); else x = clamp(x, -0.4, 0.5); spr(k.x, x, 260, 24, dt); if (k.f) k.x.x = Math.min(k.x.x, L[0] - 0.03, 0.12); else if (k.k) k.x.x = Math.max(k.x.x, L[0], -0.12); const X = k.x.x;
        let y = k.f ? Math.min(hx - X * 0.9, L[1] - X + 0.04) : k.k ? Math.max(hx * 0.5 - X * 0.5, Math.min(L[1], 1.0) * 0.4 - X) : hx - X * 0.8; y += vf * 0.02; spr(k.y, clamp(y, -1.2, 1.2), 220, 20, dt); const ab = k.left ? Math.max(0, L[2] - 0.12) : Math.min(0, L[2] + 0.12), sg = Math.sign(k.sx); let z = hz + k.sx * (fl + 0.03) - vl * 0.035 + ab * (k.side ? 1 : 0.5); if (k.side) z = sg > 0 ? Math.max(z, ab - 0.02) : Math.min(z, ab + 0.02); spr(k.z, clamp(z, -1.1, 1.1), 170, 17, dt);
        this.setCloth(k.a, k.ra, X, 0, k.z.x); if (k.b) this.setCloth(k.b, k.rc, k.y.x, 0, k.z.x * 0.2); if (k.c) this.setCloth(k.c, null, k.y.x * 0.4 - k.y.v * 0.02, 0, k.z.x * 0.2); } }
    if (this.cp) { inv(4, 0, -1, 0, D); const dy = Math.max(0.2, -D[1]), hx = clamp(Math.atan2(-D[2], dy), -1.4, 1.4), hz = clamp(Math.atan2(D[0], dy), -0.9, 0.9); inv(4, this.vx, 0, this.vz, W); const fw = W[2], sl = W[0], v = clamp01(Math.hypot(this.vx, this.vz) / 7), lift = clamp(-vy * 0.14, -0.12, 0.9) + Math.min(0.85, Math.abs(spin) * 0.055); const w0 = Math.max(0, fw) * 0.075 + lift + Math.abs(sl) * 0.02;
      const back = hx + (this.sk ? this.sk.reduce((m, k) => (k.k ? Math.max(m, k.x.x) : m), 0) - this.hipX : 0) * lerp(0.3, 1, this.mw); // hips' back panels, seen from the chest: stay outside them
      for (const c of this.cp) { const e = c.side * 0.5, flut = Math.sin(t * 9.3 + e * 1.6) * 0.06 * v + Math.sin(t * 1.3 + e) * 0.012, world = w0 + flut; let a = clamp(hx + world, 0.04, 1.75); spr(c.a, a, 110, 14, dt); c.a.x = clamp(c.a.x, 0.02, 1.8); let b2 = clamp((hx + world - c.a.x) * 0.9 + world * 0.25 + flut, -0.95, 0.7); b2 = Math.max(b2, clamp(back - c.a.x, -0.85, 0.6)); spr(c.b, b2, 85, 11, dt); spr(c.c, clamp(Math.sin(t * 9.3 - 1.4) * 0.12 * v - c.b.v * 0.035 - c.a.v * 0.02, -0.5, 0.6), 75, 10, dt);
      spr(c.z, clamp(hz - sl * 0.06 + spin * 0.04, -0.75, 0.75), 80, 11, dt); spr(c.z2, c.z.x * 0.4 - c.z.v * 0.035, 65, 9, dt); const sp2 = c.side * (0.04 + v * 0.05); this.setCloth(c.b1, c.q, c.a.x, 0, c.z.x * 0.7 + sp2); this.setCloth(c.b2, null, c.b.x, c.z2.x * 0.3, c.z2.x * 0.8); if (c.b3) this.setCloth(c.b3, null, c.c.x, 0, c.z2.x * 0.6); } }
    if (this.pads) for (const n of 'lr') { this.frame('upperarm_' + n, F, 8); this.frame('clavicle_' + n, F, 12); // arms hang from a T-pose: the armour follows the arm by about half
      qimul(Tq, 0, F, 12, F, 8); qlerp(Tq, 4, ID, 0, Tq, 0, 0.5); Qa.set(Tq[4], Tq[5], Tq[6], Tq[7]); const X = this.pads[n + 'x']; X.slerp(Qa, 1 - Math.exp(-22 * dt)); this.by['pad_' + n].quaternion.copy(this.pads[n]).multiply(X); }
    if (this.hair) { const h = this.hair; this.frame('Head', F, 8); Tq[0] = -F[8]; Tq[1] = -F[9]; Tq[2] = -F[10]; Tq[3] = F[11]; qrot(D, Tq, 0, 0, -1, 0); qrot(W, Tq, 0, this.vx, 0, this.vz); spr(h.x, clamp(W[2] * 0.035 - vy * 0.05 + Math.atan2(-D[2], Math.max(0.3, -D[1])) * 0.25, -0.5, 0.8), 140, 11, dt); spr(h.z, clamp(-W[0] * 0.03 + spin * 0.05 + Math.atan2(D[0], Math.max(0.3, -D[1])) * 0.25, -0.6, 0.6), 140, 11, dt); this.setCloth(h.b, h.q, h.x.x, 0, h.z.x); if (h.b2) this.setCloth(h.b2, null, h.x.x * 0.6 - h.x.v * 0.02, 0, h.z.x * 0.6); }
  }
  setCloth(b, rest, x, y, z) { if (!b) return; Eu.set(x, y, z); b.quaternion.setFromEuler(Eu); if (rest) b.quaternion.premultiply(rest); }
}
const Qa = new THREE.Quaternion(), Eu = new THREE.Euler();
/** bones: name -> Bone (or a list of bones), still in the T-pose. opts: {cloth: false} leaves capes, skirts and hair alone. */
export const createAnimator = (bones, opts = {}) => new Animator(Array.isArray(bones) ? Object.fromEntries(bones.map((b) => [b.name, b])) : bones, opts);
