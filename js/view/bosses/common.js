// What all bosses share: the living boss (class Boss). A boss kind (malgroth.js, hollowking.js, blightelder.js, dread.js) is data:
// how the body is built, its key poses, what hangs loose, what breaks off, how it dies.
//
// How a pose works: a pose names only what differs from the idle stance.
//   body bones  hips/spine/chest/neck/head/jaw...: [turn x (+ = bend forward), y (+ = to its left), z (+ = tilt to its right), shift x,y,z]
//   hands       R / L / ...: where the hand is, in metres, seen from the boss itself: x + = its left, y up, z + = forward. Arms reach there by themselves.
//   weapon      W: [direction of the blade x,y,z, direction of the edge x,y,z]
//   feet        fR / fL / ...: where the foot stands. Feet stay planted on the floor and take a step only when they must. y above 0 = the foot is lifted.
// Rest position of the skeleton (for the sculptor): standing, looking to +z, arms and legs hanging STRAIGHT DOWN, weapon pointing UP from the hand with its edge to +z.
import * as THREE from '../../../lib/three.module.min.js';
import { RigBuilder, spawnRig } from '../rigkit.js';
import { getModel, hasModel, spawnModel } from '../model.js';
import { bossSculpt } from '../monsters/body.js';
import { clamp, clamp01, smooth, TAU } from '../../core/util.js';
export { clamp, clamp01, smooth, TAU };
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, M4 = THREE.Matrix4, { sin, cos, abs, min, max, PI } = Math;

/** THE ONE PLACE where a boss gets its body: the sculpted model of that name if it was loaded (preloadModels(['malgroth', ...])) and has all our bones, else the stand-in shapes. */
const defs = {};
export function bossBody(type, K) {
  const d = defs[type] || (defs[type] = (() => { const r = new RigBuilder(); K.skeleton(r); K.shape(r); return r.build(); })()), look = { rim: K.rim || '#8fa8c8', rimPower: K.rimP ?? 0.5 };
  if (hasModel(type) && !globalThis.PLAIN_MONSTERS) { const r = getModel(type).meta.rig ? bossSculpt(type, { ...look, ...K.look }) : spawnModel(type, look), miss = d.bones.filter((b) => !r.bones[b.name]); if (!miss.length) return Object.assign(r, { list: d.bones.map((b) => ({ ...b, pos: r.rest[b.name] })) }); console.warn(type + ' model lacks bones: ' + miss.map((b) => b.name).join(' ')); r.dispose(); }
  return Object.assign(spawnRig(d, look), { list: d.bones });
}

const six = (v) => { const a = new Float32Array(6); for (let i = 0; i < 6; i++) a[i] = v[i] || 0; return a; };
const comp = (p) => Object.entries(p).map(([k, v]) => [k, six(v)]);
/** Key frames: [[time 0..1, pose, ease?], ...] or a single pose. */
const keys = (k) => (Array.isArray(k) ? k.map(([t, p, e]) => ({ t, p: comp(p), e })) : [{ t: 1, p: comp(k) }]);
/** Turn a pose round left/right (for the second blow of a pair). swaps: channels that are places (hands, feet) and which one they become. */
export function flip(p, swaps) { const o = {}; for (const k in p) { const v = [0, 1, 2, 3, 4, 5].map((i) => p[k][i] || 0); if (k in swaps) o[swaps[k]] = [-v[0], v[1], v[2]]; else if (k === 'W') o.W = [-v[0], v[1], v[2], -v[3], v[4], v[5]]; else o[k] = [v[0], -v[1], -v[2], -v[3], v[4], v[5]]; } return o; }

const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _e = new V3(), _x = new V3(), _y = new V3(), _z = new V3(), _m = new M4(), _mi = new M4(), _q = new Q4(), _q2 = new Q4(), _s = new V3(), ICE = new THREE.Color('#5fb4ff'), COLD = new THREE.Color('#3a3c44');

export class Boss {
  constructor(type, K, h, opts = {}) {
    this.type = type; this.K = K; this.o = opts; this.scale = (opts.scale ?? 1) * (K.size || 1); this.h = h * this.scale; const r = this.rig = bossBody(type, K); this.root = r.root; this.mesh = r.mesh; this.u = r.u; this.b = r.bones; this.mesh.scale.setScalar(this.scale);
    this.list = r.list; this.idx = {}; r.list.forEach((b, i) => { this.idx[b.name] = i; }); this.bl = r.list.map((b) => r.bones[b.name]); this.par = r.list.map((b) => b.parent); this.m = r.list.map(() => new M4()); this.held = new Uint8Array(r.list.length);
    if (!K._c) { K._c = true; K.baseC = comp(K.base); K.atkC = {}; for (const id in K.atk) { const A = K.atk[id]; K.atkC[id] = { ...A, w: keys(A.w), s: keys(A.s), r: A.r ? keys(A.r) : null }; } K.stunC = comp(K.stun); K.walkC = comp(K.walk || {}); K.deathC = keys(K.death.keys); }
    this.want = {}; this.cur = {}; for (const [k, v] of K.baseC) { this.want[k] = v.slice(); this.cur[k] = v.slice(); } this.base = Object.fromEntries(K.baseC);
    this.feet = (K.legs || []).map((L) => ({ ...L, w: new V3(), from: new V3(), t: 1, dur: 0.4, ya: 0, y: 0, ready: false })); this.soft = (K.soft || []).map((c) => ({ ...c, n: c.bones.length, p: Array.from({ length: c.bones.length + 1 }, () => new V3()), o: Array.from({ length: c.bones.length + 1 }, () => new V3()), len: c.bones.map((b, i) => { const n = c.bones[i + 1]; return n ? Math.hypot(...r.rest[n]) : c.tip || 0.4; }), dir: c.bones.map((b, i) => { const n = c.bones[i + 1]; const v = n ? r.rest[n] : c.end || r.rest[b]; return new V3(...v).normalize(); }), ready: false }));
    this.time = Math.random() * 10; this.st = ''; this.sT = 0; this.phase = 0; this.phaseT = 9; this.fl = 0; this.jolt = 0; this.first = true; this.dead = false; this.dying = false; this.dt = 0; this.glow = 1; this.dis = 0; this.spd = 0; this.lx = NaN; this.lz = 0; this.vx = 0; this.vz = 0; this.combo = 0; this.lastAtk = ''; this.shedL = []; this.ev = 0; this.steps = 0; this.yaw = 0; this.lift = 0;
    this.u.uFlash.value = 0; this.tint = new THREE.Color(opts.ally ? '#7fd8cc' : '#ffffff'); this.u.uTint.value.copy(this.tint); if (opts.elite) { this.u.uRim.value.set(opts.elite.color); this.u.uRimP.value = 1.2; } this.rim0 = this.u.uRimP.value;
    /** Optional: cue(name, x, y, z, strength). Told about 'step', 'shed', 'land', 'burst', 'gone' so the game can add dust, shake and sound. */
    this.cue = opts.cue || null; /** Which fx.burst fits its insides: 'ember' | 'void' | 'venom' | ... */ this.burst = K.burst || 'rock'; this.debris = K.debris || 'rock';
  }
  flash(color, amount = 0.45) { if (this.dying) return; this.fl = amount; this.jolt = 1; this.u.uFlashCol.value.set(color || '#ffffff'); }
  /** For the ribbon behind a real weapon (fx.blade), world places. K.blade: [bone, low end, tip, [attacks that cut]], ends as [x, y, z] in the bone. */
  get cuts() { const B = this.K.blade; return !!B && !this.dying && !this.dead && !this.hid && B[3].includes(this.id); }
  handPos(out) { return this._along(out, 1); }
  tipPos(out) { return this._along(out, 2); }
  _along(out, i) { const B = this.K.blade, b = B && this.b[B[0]]; if (!b) return out.copy(this.root.position); b.updateWorldMatrix(true, false); return out.set(...B[i]).applyMatrix4(b.matrixWorld); }
  // ---------- pose bookkeeping ----------
  lay(tab, k) { if (k <= 0) return; for (const [n, v] of tab) { const w = this.want[n]; if (w) for (let i = 0; i < 6; i++) w[i] += (v[i] - w[i]) * k; } }
  add(n, a = 0, b = 0, c = 0, d = 0, e = 0, f = 0) { const w = this.want[n]; if (w) { w[0] += a; w[1] += b; w[2] += c; w[3] += d; w[4] += e; w[5] += f; } }
  /** Lay key frames over the pose at time t (before the first key: rising from what is there). */
  play(K, t, k = 1) { let i = 0; while (i < K.length && t > K[i].t) i++; if (i >= K.length) { this.lay(K[K.length - 1].p, k); return; } const A = i ? K[i - 1] : null, B = K[i], t0 = A ? A.t : 0; let f = clamp01((t - t0) / max(1e-3, B.t - t0)); if (B.e === 'in') f = f * f; else if (B.e === 'out') f = 1 - (1 - f) * (1 - f); else if (B.e === 'mid') f = smooth(f); if (A) this.lay(A.p, k); this.lay(B.p, f * k); }

  update(dt, s) {
    if (this.dead) return; dt = min(dt, 0.05); const u = this.u, K = this.K;
    if (this.fl > 0) { this.fl = max(0, this.fl - dt * 9); u.uFlash.value = this.fl * 0.7; }
    if (!this.dying) { const fz = !!s.frozen; if (fz !== this.fz) { this.fz = fz; u.uTint.value.copy(this.tint); if (fz) u.uTint.value.lerp(ICE, 0.7); } if (fz && !this.first) return; }
    this.time += dt; this.jolt = max(0, this.jolt - dt * 7); this.phaseT += dt;
    if (!this.dying) { // which blow of a pair is this
      const id = s.atk && (s.atk.id || s.atk); if (s.st !== this.st || (s.st === 'wind' && s.t < this.lastT - 0.3)) { if (s.st === 'wind') { this.combo = id === this.lastAtk && this.time - this.endT < 0.6 ? this.combo + 1 : 0; this.lastAtk = id; } if (s.st === 'wind' && this.hid) { this.hid = false; this.back = 1; this.reset = true; } this.st = s.st; this.sT = 0; } this.lastT = s.t; if (s.st === 'strike' || s.st === 'rec') this.endT = this.time; this.sT += dt; this.id = id;
      const p = s.phase || 1; if (p !== this.phase) { const old = this.phase; this.phase = p; this.phaseT = old ? 0 : 9; if (K.phase) K.phase(this, p, old); }
    }
    this._ground(dt, s);
    // --- the pose we want
    for (const [k, v] of K.baseC) this.want[k].set(v); const T = this.time, mv = this.mv; let rate = 9, g = 1;
    if (this.dying) { this.dt += dt; rate = this._death(dt); g = this.dg ?? 1; }
    else {
      this.lay(K.walkC, mv); K.idle(this, s, T, mv);
      const A = K.atkC[this.id + (this.combo % 2 ? '2' : '')] || K.atkC[this.id], t = clamp01(s.t);
      if (A && s.st === 'wind') { this.play(A.w, t); rate = 24; g = 1 + t * 0.9; const sh = max(0, t - 0.72) * 0.05; if (sh > 0) this.add('chest', sin(T * 47) * sh, sin(T * 39) * sh, 0); }
      else if (A && s.st === 'strike') { this.play(A.s, t); rate = A.rate || (t < 0.5 || A.long ? 34 : 26); g = 2; }
      else if (A && s.st === 'rec') { const R = A.r || A.s; this.play(A.s, 1, 1 - smooth(t * 4)); this.play(R, 1, t < 0.72 ? smooth(t * 4) : 1 - smooth((t - 0.72) / 0.28)); rate = 11; g = 0.7; }
      else if (s.st === 'stun') { this.lay(K.stunC, min(1, this.sT * 4)); this.add('head', sin(T * 3) * 0.12, sin(T * 2.1) * 0.25, cos(T * 3) * 0.12); rate = 9; g = 0.45; }
      if (A && A.live) A.live(this, s, t, T); if (this.jolt > 0) { this.add('chest', -0.05 * this.jolt); this.add('head', -0.07 * this.jolt); }
    }
    if (K.late) K.late(this, s, dt);
    if (this.first) rate = Infinity; const k = rate === Infinity ? 1 : 1 - Math.exp(-rate * dt); for (const n in this.cur) { const c = this.cur[n], w = this.want[n]; for (let i = 0; i < 6; i++) c[i] += (w[i] - c[i]) * k; }
    const g0 = K.glow ? K.glow[this.phase] || 1 : 1; this.glow += (g * g0 - this.glow) * (1 - Math.exp(-(g > this.glow / g0 ? 16 : 6) * dt)); u.uGlow.value = this.glow * (1 + 0.1 * sin(T * 2.3) + 0.06 * sin(T * 7.1));
    this._solve(dt, s); this._sheds(dt); if (K.after) K.after(this, dt, s); u.uDis.value = this.dis; this.root.visible = this.dis < 0.995; this.first = false;
  }
  /** Real speed over the floor, as the boss feels it. */
  _ground(dt, s) { const p = this.root.position; if (this.lx === this.lx && dt > 0) { const x = (p.x - this.lx) / dt, z = (p.z - this.lz) / dt, v = Math.hypot(x, z), k = 1 - Math.exp(-10 * dt); if (v > 40) { this.reset = true; this.vx = this.vz = 0; } else { this.vx += (x - this.vx) * k; this.vz += (z - this.vz) * k; } } this.lx = p.x; this.lz = p.z; const v = Math.hypot(this.vx, this.vz); this.spd = max(v, s && s.st === 'move' && v < 0.1 ? s.spd || 0 : 0); const want = s && s.st === 'move' ? clamp01(this.spd / 2) : 0; this.mv = (this.mv || 0) + (want - (this.mv || 0)) * (1 - Math.exp(-6 * dt)); const c = cos(this.root.rotation.y), n = sin(this.root.rotation.y); this.fwd = this.vx * n + this.vz * c; this.side = this.vx * c - this.vz * n; }

  // ---------- skeleton ----------
  fk(i) { const b = this.bl[i]; this.m[i].compose(b.position, b.quaternion, b.scale); if (this.par[i] >= 0) this.m[i].premultiply(this.m[this.par[i]]); }
  pos(i, out) { return out.setFromMatrixPosition(this.m[i]); }
  /** Point a bone (which hangs down at rest) along dir, its front towards zref. All in the boss's own space. */
  aim(i, dir, zref) { _y.copy(dir).negate().normalize(); _z.copy(zref).addScaledVector(_y, -zref.dot(_y)); if (_z.lengthSq() < 1e-6) _z.set(0, 0, 1).addScaledVector(_y, -_y.z); _z.normalize(); _x.crossVectors(_y, _z); _m.makeBasis(_x, _y, _z); _q.setFromRotationMatrix(_m); const p = this.par[i]; if (p >= 0) { this.m[p].decompose(_d, _q2, _s); _q.premultiply(_q2.invert()); } this.bl[i].quaternion.copy(_q); this.fk(i); }
  /** Two-part limb reaching for a point. pole: which way the elbow or knee points. back: 1 = elbow (front is away from it), 0 = knee. */
  reach(u, l, e, target, pole, back) {
    const S = _a.setFromMatrixPosition(_m.copy(this.m[this.par[u]]).multiply(_mi.makeTranslation(...this.rig.rest[this.list[u].name]))), L1 = this.len(l), L2 = this.len(e), D = _b.copy(target).sub(S); let d = D.length(); D.divideScalar(d || 1); d = clamp(d, abs(L1 - L2) + 0.05, (L1 + L2) * 0.998);
    const ca = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1), P = _c.copy(pole).addScaledVector(D, -pole.dot(D)).normalize(), E = _e.copy(D).multiplyScalar(L1 * ca).addScaledVector(P, L1 * Math.sqrt(1 - ca * ca)); // elbow from the shoulder
    const fx = D.x * d - E.x, fy = D.y * d - E.y, fz = D.z * d - E.z; if (back) P.negate(); const px = P.x, py = P.y, pz = P.z; this.aim(u, E, P); this.aim(l, _b.set(fx, fy, fz), _c.set(px, py, pz)); }
  len(i) { return (this._len ||= this.list.map((b) => Math.hypot(...b.pos)))[i]; }

  _solve(dt, s) {
    const K = this.K, I = this.idx, R = this.rig.rest, C = this.cur, B = this.bl, n = B.length, fresh = this.first || this.reset; this.reset = false;
    const F = this.fall; if (F && !F.q) { F.q = {}; F.t = 0; for (const L of this.feet) for (const k of [L.u, L.l, L.e]) F.q[k] = B[I[k]].quaternion.clone(); } if (F) F.t += dt; // a felled body keeps its legs stiff, as they stood
    for (let i = 0; i < n; i++) { if (this.held[i]) continue; const nm = this.list[i].name, c = C[nm], r = R[nm], b = B[i]; if (c && c.length) { b.position.set(r[0] + c[3], r[1] + c[4], r[2] + c[5]); b.quaternion.setFromEuler(_eu.set(c[0], c[1], c[2], 'YXZ')); } else { b.position.set(r[0], r[1], r[2]); b.quaternion.identity(); } }
    B[0].position.y += this.lift; if (this.yaw) B[0].quaternion.premultiply(_q.setFromAxisAngle(_y.set(0, 1, 0), this.yaw));
    if (F) { const k = min(1, F.t / 0.7); for (const q in F.q) if (!this.held[I[q]]) B[I[q]].quaternion.slerp(F.q[q], 1 - 0.3 * smooth(k)); B[0].position.y -= (this.dropY || 0) * (1 - smooth(k)); }
    if (this.fall) { B[0].quaternion.premultiply(_q.setFromAxisAngle(this.fall.ax, this.fall.a)); B[0].position.applyQuaternion(_q); }
    for (let i = 0; i < n; i++) this.fk(i);
    // legs: planted feet, a step only when needed
    const ry = this.root.rotation.y, c = cos(ry), sn = sin(ry), P = this.root.position, sc = this.scale; if (this.feet.length && !this.fall) {
      const v = Math.hypot(this.fwd, this.side), sd = clamp(0.62 - v * 0.05, 0.16, 0.55); let drop = 0, up = 0; for (const f of this.feet) if (f.t < 1) up++;
      for (const f of this.feet) { const h = C[f.ch], lead = f.t < 1 || v > 0.3 ? sd * 0.75 : 0; const tx = h[0] * sc + this.side * lead, tz = h[2] * sc + this.fwd * lead, wx = P.x + tx * c + tz * sn, wz = P.z - tx * sn + tz * c; f.y = max(0, h[1]);
        if (!f.ready || fresh || f.w.distanceTo(_a.set(wx, 0, wz)) > 9 * sc) { f.w.set(wx, 0, wz); f.t = 1; f.ready = true; f.ya = ry; }
        const off = Math.hypot(f.w.x - wx, f.w.z - wz) / sc, turn = abs(Math.atan2(sin(ry - f.ya), cos(ry - f.ya))), lim = v > 0.5 ? min(1.25, 0.35 + v * 0.16) * (K.stride || 1) : 0.28; const lifted = f.y > 0.04;
        if (f.t >= 1 && !lifted && (off > lim || turn > 0.5) && (up < (K.gait || 1) || off > lim * 2.2)) { f.t = 0; f.from.copy(f.w); f.dur = s && s.st === 'strike' ? min(sd, 0.2) : sd; up++; }
        if (lifted) { f.w.set(wx, 0, wz); f.t = 1; f.ya = ry; f.lift = true; } else if (f.lift) { f.lift = false; this._cue('step', f.w.x, 0, f.w.z, 1.6); }
        let y = f.y; if (f.t < 1) { f.t = min(1, f.t + dt / f.dur); const e = smooth(f.t); f.w.set(f.from.x + (wx - f.from.x) * e, 0, f.from.z + (wz - f.from.z) * e); f.ya = ry; y = sin(f.t * PI) * (0.28 + 0.12 * min(1, v / 6)) * (K.high || 1); if (f.t >= 1) { this.steps++; this._cue('step', f.w.x, 0, f.w.z, 1); } }
        const dx = (f.w.x - P.x) / sc, dz = (f.w.z - P.z) / sc; f.lx = dx * c - dz * sn; f.lz = dx * sn + dz * c; f.ly = y + f.ank; const i0 = I[f.u], S = _a.setFromMatrixPosition(_m.copy(this.m[this.par[i0]]).multiply(_mi.makeTranslation(...R[f.u]))), L = (this.len(I[f.l]) + this.len(I[f.e])) * 0.985, hh = Math.hypot(S.x - f.lx, S.z - f.lz); const need = S.y - f.ly - Math.sqrt(max(0.04, L * L - hh * hh)); if (need > drop) drop = need; }
      this.dropY = (this.dropY || 0) + (drop - (this.dropY || 0)) * (fresh ? 1 : 1 - Math.exp(-25 * dt)); B[0].position.y -= this.dropY; for (let i = 0; i < n; i++) this.fk(i);
      for (const f of this.feet) { const e = I[f.e]; this.reach(I[f.u], I[f.l], e, _t1.set(f.lx, f.ly, f.lz), _t2.set(...(f.pole || [0, 0, 1])), 0); B[e].position.set(...R[f.e]); const a = f.ya - ry, ti = f.t < 1 ? -sin(f.t * PI) * 0.35 + (f.t < 0.35 ? (0.35 - f.t) * 1.6 : 0) : 0; this.aim(e, _t1.set(sin(a) * sin(ti), -cos(ti), cos(a) * sin(ti)), _t2.set(sin(a), 0.001, cos(a))); this.kids(e); }
    }
    // arms
    for (const A of K.arms || []) { const i = I[A.u]; if (B[i].scale.x < 0.05 || this.held[i]) continue; const h = C[A.ch]; let tx = h[0], ty = h[1], tz = h[2]; const po = C['p' + A.ch] || A.pole; if (this.yaw) { const cy = cos(this.yaw), sy = sin(this.yaw); const X = tx * cy + tz * sy; tz = -tx * sy + tz * cy; tx = X; } if (this.fall) { _t1.set(tx, ty, tz).applyQuaternion(_q.setFromAxisAngle(this.fall.ax, this.fall.a)); tx = _t1.x; ty = _t1.y; tz = _t1.z; }
      _t2.set(po[0], po[1], po[2]); if (this.yaw) _t2.applyAxisAngle(_y.set(0, 1, 0), this.yaw); this.fk(i); this.reach(i, I[A.l], I[A.e], _t1.set(tx, ty - this.drop0(), tz), _t2, 1); this.fk(I[A.e]); this.kids(I[A.e]); }
    // weapon
    if (C.W && I.wep !== undefined && !this.held[I.wep]) { const w = C.W; _t1.set(-w[0], -w[1], -w[2]); _t2.set(w[3], w[4], w[5]); if (this.yaw) { _y.set(0, 1, 0); _t1.applyAxisAngle(_y, this.yaw); _t2.applyAxisAngle(_y.set(0, 1, 0), this.yaw); } if (this.fall) { _q.setFromAxisAngle(this.fall.ax, this.fall.a); _t1.applyQuaternion(_q); _t2.applyQuaternion(_q); } this.aim(I.wep, _t1, _t2); this.kids(I.wep); }
    for (const c1 of this.soft) this._soft(c1, dt, fresh);
  }
  drop0() { return (this.K.handsFollow ?? 0.5) * (this.dropY || 0); }
  kids(i) { for (let j = i + 1; j < this.par.length; j++) if (this.under(j, i)) this.fk(j); }
  under(j, i) { let p = this.par[j]; while (p > i) p = this.par[p]; return p === i; }
  /** Things that hang: capes, chains, strips of cloth. Points with weight, tied together, pulled a little towards their resting shape. */
  _soft(S, dt, fresh) {
    const I = this.idx, P = this.root, sc = this.scale; if (this.held[I[S.bones[0]]]) return; const h = min(dt, 0.034); P.updateMatrixWorld(); const W = this.mesh.matrixWorld; _mi.copy(W).invert(); const i0 = I[S.bones[0]], b0 = this.bl[i0], pi = this.par[i0];
    _m.multiplyMatrices(W, this.m[pi]); _a.set(...this.rig.rest[S.bones[0]]).applyMatrix4(_m); const jump = !S.ready || fresh || _a.distanceTo(S.p[0]) > 3; S.p[0].copy(_a); _m.decompose(_d, _q2, _s); const wind = S.wind ?? 0.6, g = S.g ?? 14, stiff = 1 - Math.exp(-(S.stiff ?? 3) * h), damp = Math.exp(-(S.damp ?? 2.4) * h) * min(2, h / (S.h || h)), gust = this.gust || 0;
    const qp = _q3.copy(_q2); // turn of the parent as we go down the chain
    for (let i = 0; i < S.n; i++) { const L = S.len[i] * sc, p = S.p[i + 1], o = S.o[i + 1], a = S.p[i]; _b.copy(S.dir[i]).applyQuaternion(qp).multiplyScalar(L).add(a); // where it would rest
      if (jump) { p.copy(_b); o.copy(p); } else { const vx = (p.x - o.x) * damp, vy = (p.y - o.y) * damp, vz = (p.z - o.z) * damp; o.copy(p); const t = this.time * 1.7 + i * 0.9 + (S.ph || 0); p.x += vx + sin(t) * (wind + gust * 6) * h * h * 3; p.y += vy - g * h * h + gust * sin(t * 3.1) * h * h * 30; p.z += vz + cos(t * 0.83) * (wind + gust * 6) * h * h * 3; p.lerp(_b, stiff); }
      if (p.y < 0.06) p.y = 0.06; _c.copy(p).sub(a); const l = _c.length() || 1; _c.divideScalar(l); p.copy(a).addScaledVector(_c, L); if (p.y < 0.06) p.y = 0.06;
      // turn the bone so that it points at the next point
      const bi = I[S.bones[i]]; _q.copy(qp).invert(); _e.copy(_c).applyQuaternion(_q); _q.setFromUnitVectors(S.dir[i], _e); this.bl[bi].quaternion.copy(_q); qp.multiply(_q); this.fk(bi); }
    S.ready = true; S.h = h; void b0; this.kids(i0);
  }

  // ---------- breaking off ----------
  /** Break a bone (and what hangs on it) off the body; it falls, bounces and lies there for a while. */
  shed(name, { v = [0, 3, 0], spin = 5, r = 0.25, stay = 5, out = 1 } = {}) {
    const i = this.idx[name]; if (i === undefined || this.held[i]) return; if (this.dying && !this.loose && K_LOOSE(this.K, name)) { this.loose = true; this.rig.loosen?.((n) => this.K.loose.includes(n)); } for (const j of this.shedL) if (j.i === i) return; const b = this.bl[i]; if (b.scale.x < 0.05) return; this.root.updateMatrixWorld(); _m.multiplyMatrices(this.mesh.matrixWorld, this.m[i]); const q = new Q4(), p = new V3(), s = new V3(); _m.decompose(p, q, s); const lump = (this._lump ||= this._lumps())[i]; const ctr = lump.c.clone().multiplyScalar(this.scale).applyQuaternion(q).add(p);
    const P = this.root.position, dx = ctr.x - P.x, dz = ctr.z - P.z, l = Math.hypot(dx, dz) || 1, ry = this.root.rotation.y, c = cos(ry), n = sin(ry); this.held[i] = 1; for (let j = i + 1; j < this.par.length; j++) if (this.under(j, i)) this.held[j] = 2;
    this.shedL.push({ i, ctr, q, off: lump.c.clone().negate().multiplyScalar(this.scale), e: lump.e.clone().multiplyScalar(this.scale), v: new V3(v[0] * c + v[2] * n + dx / l * 2.2 * out, v[1], -v[0] * n + v[2] * c + dz / l * 2.2 * out), w: new V3((Math.random() - 0.5), (Math.random() - 0.5) * 0.6, (Math.random() - 0.5)).multiplyScalar(spin * 2), t: 0, stay, hit: false, r }); this._cue('shed', ctr.x, ctr.y, ctr.z, 1);
  }
  /** Middle and half size of what hangs on each bone, measured once from the mesh. */
  _lumps() { const g = this.rig.mesh.geometry, p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, o = this.list.map((b) => ({ lo: new V3(9, 9, 9), hi: new V3(-9, -9, -9), w: new V3(...(b.world || [0, 0, 0])) })); const sk = this.rig.mesh.skeleton; for (let i = 0; i < p.count; i++) { const k = sw.getX(i) >= sw.getY(i) ? si.getX(i) : si.getY(i), q = o[this.idx[sk.bones[k].name]]; if (!q) continue; _a.fromBufferAttribute(p, i).applyMatrix4(sk.boneInverses[k]); q.lo.min(_a); q.hi.max(_a); } for (let i = o.length - 1; i > 0; i--) { const pr = this.par[i]; if (pr >= 0 && o[i].lo.x < 8) { _a.copy(o[i].w).sub(o[pr].w); o[pr].lo.min(_b.copy(o[i].lo).add(_a)); o[pr].hi.max(_b.copy(o[i].hi).add(_a)); } } return o.map((q) => q.lo.x > 8 ? { c: new V3(), e: new V3(0.1, 0.1, 0.1) } : { c: q.lo.clone().add(q.hi).multiplyScalar(0.5), e: q.hi.clone().sub(q.lo).multiplyScalar(0.5) }); }
  _sheds(dt) {
    if (!this.shedL.length) return; this.root.updateMatrixWorld(); _mi.copy(this.mesh.matrixWorld).invert(); const rq = _q2.setFromRotationMatrix(this.root.matrixWorld).invert();
    for (const d of this.shedL) { if (d.gone) continue; d.t += dt; d.v.y -= 20 * dt; d.ctr.addScaledVector(d.v, dt); const a = d.w.length() * dt; if (a > 1e-5) d.q.premultiply(_q.setFromAxisAngle(_a.copy(d.w).normalize(), a)); const q = d.q, e = d.e, ext = max(0.05, abs(2 * (q.x * q.y + q.z * q.w)) * e.x + abs(1 - 2 * (q.x * q.x + q.z * q.z)) * e.y + abs(2 * (q.y * q.z - q.x * q.w)) * e.z);
      if (d.ctr.y < ext) { d.ctr.y = ext; if (d.v.y < -2) { this._cue('land', d.ctr.x, 0, d.ctr.z, min(1.5, -d.v.y / 8)); d.v.y *= -0.26; d.v.x *= 0.6; d.v.z *= 0.6; d.w.multiplyScalar(0.5); } else { d.v.y = 0; const f = Math.exp(-7 * dt); d.v.x *= f; d.v.z *= f; const ex = min(e.x, e.y, e.z), ax = ex === e.x ? _a.set(1, 0, 0) : ex === e.y ? _a.set(0, 1, 0) : _a.set(0, 0, 1); ax.applyQuaternion(q); if (ax.y < 0) ax.negate(); ax.cross(_b.set(0, 1, 0)).multiplyScalar(9); d.w.lerp(ax, 1 - Math.exp(-12 * dt)); } }
      const sink = clamp01((d.t - d.stay) / 0.7), b = this.bl[d.i]; if (sink >= 1) { d.gone = true; b.scale.setScalar(0.0001); continue; }
      _a.copy(d.off).applyQuaternion(q).add(d.ctr); _a.y -= sink * ext * 2.2; _a.applyMatrix4(_mi); _q.copy(rq).multiply(q); // back into the space of the body, then of the parent bone
      _m.compose(_a, _q, _s.set(1, 1, 1)); const p = this.par[d.i]; if (p >= 0) _m.premultiply(_m3.copy(this.m[p]).invert()); _m.decompose(b.position, b.quaternion, _s); this.fk(d.i); this.kids(d.i); }
  }
  /** Show or hide a part that sits on its own bone (0..1). */
  show(name, k) { const b = this.b[name]; if (b) b.scale.setScalar(max(0.0001, k)); }
  _cue(n, x, y, z, k = 1) { if (this.cue) this.cue(n, x, y, z, k); }

  die(dx = 0, dz = 1, force = 1) { if (this.dying || this.dead) return; this.dying = true; this.dt = 0; this.ev = 0; this.fl = 0; this.u.uFlash.value = 0; const c = cos(this.root.rotation.y), n = sin(this.root.rotation.y); this.hx = dx * c - dz * n; this.hz = dx * n + dz * c; this.id = null; void force; if (this.fz) { this.fz = false; this.u.uTint.value.copy(this.tint); } if (this.dis > 0) this.dis = 0; }
  _death(dt) { const D = this.K.death, t = this.dt; this.play(D.keys && this.K.deathC, clamp01(t / D.dur)); while (D.events && this.ev < D.events.length && t >= D.events[this.ev][0]) D.events[this.ev++][1](this); if (D.live) D.live(this, t, dt); if (t >= D.dur) { this.dead = true; this.root.visible = false; this._cue('gone', this.root.position.x, 0, this.root.position.z, 1); } return D.rate || 9; }
  /** Where a bone is in the world (mouth for breath, belly for spit, blade for sparks). */
  spot(name, out = new V3()) { const i = this.idx[name]; if (i === undefined) return out.copy(this.root.position); this.root.updateMatrixWorld(); return this.pos(i, out).applyMatrix4(this.mesh.matrixWorld); }
  dispose() { this.dead = true; this.rig.dispose(); }
}
/** When a sculpted body starts to come apart (K.loose: its joints), nothing may stretch between the pieces any more. */
const K_LOOSE = (K, name) => !!K.loose && K.loose.includes(name);
const _eu = new THREE.Euler(), _t1 = new V3(), _t2 = new V3(), _q3 = new Q4(), _m3 = new M4(); export { COLD };
