// What every monster shares: the living copy (Actor) with hit flash, flinch, freezing, dying, plus pose and shape helpers.
// A "kind" (see beast.js, odd.js, and people.js for the ones on the human skeleton) is plain data: how to build it, how it stands, walks and strikes.
import * as THREE from '../../../lib/three.module.min.js';
import { Poser, box, loft, ring, cyl } from '../rigkit.js';
import { Fall } from './fall.js';
import { makeBody, returnBody, TEAL } from './body.js';
import { MONSTERS } from '../../data/monsters.js';
import { TAU, clamp01, smooth, wrapA } from '../../core/util.js';
export { TAU, clamp01, smooth };
export const { sin, cos, PI, abs, max, min } = Math;

// ---------- shapes ----------
/** Limb hanging down from its joint: r0 at the joint, r1 at the end. */
export const limb = (len, r0, r1, n = 5) => cyl(r0, r1, len, n).translate(0, -len / 2, 0);
/** Ring with every second corner higher: torn cloth hems. */
export const torn = (y, r, rz, up, n = 8, cx = 0, cz = 0) => ring(y, r, rz, n, cx, cz).map((p, i) => (i % 2 ? [p[0] * 0.92, p[1] + up, p[2] * 0.92] : p));
/** Rounded slab standing along the limb: chunky fist or foot. */
export const chunk = (w, h, d, t = 0.8, b = 0.25) => box(w, h, d, { taper: t, bevel: Math.min(w, d) * b });
/** Weapons are drawn pointing up; held things point forward (+z) at rest, edge down. */
export const held = (g) => g.applyMatrix4(new THREE.Matrix4().makeRotationX(PI / 2));
/** A chunky skull on a bone: 0.34 wide at size 1, base of the skull at the joint. */
export function skull(b, bone, col, c, { s = 1, at = [0, 0, 0], ry = 0, eye = 0.045, jaw = false } = {}) {
  const T = (x, y, z) => [at[0] + (x * cos(ry) + z * sin(ry)) * s, at[1] + y * s, at[2] + (-x * sin(ry) + z * cos(ry)) * s], o = { rot: [0, ry, 0], scale: s };
  b.add(bone, loft([ring(0, 0.09, 0.09, 6, 0, -0.02), ring(0.1, 0.155, 0.16, 6), ring(0.22, 0.165, 0.18, 6, 0, -0.01), ring(0.32, 0.09, 0.11, 6, 0, -0.03)]), col, { at: T(0, 0, 0), shade: 0.35, ...o });
  b.add(bone, box(0.2, 0.1, 0.1, { taper: 1.25 }), col, { at: T(0, 0.02, 0.12), shade: 0.4, ...o });
  for (const x of [-0.07, 0.07]) { b.add(bone, box(0.1, 0.09, 0.05), '#17100e', { at: T(x, 0.135, 0.145), ...o }); b.add(bone, box(eye, eye, 0.03), c.eye, { at: T(x, 0.135, 0.17), glow: 1.6, shade: 0, vary: 0, ...o }); }
  if (jaw) b.add(bone, box(0.17, 0.07, 0.14, { taper: 1.1 }), col, { at: T(0, -0.06, 0.09), ...o });
}

// ---------- poses ----------
/** Pose table: { bone: [turn x,y,z, shift x,y,z] }; missing numbers are 0. */
export const pose = (o) => Object.entries(o).map(([n, v]) => [n, [0, 1, 2, 3, 4, 5].map((i) => v[i] || 0)]);
/** Pose with a thing held at a wanted direction: turns the bone so that, at the end of the chain, it looks along want = [x (down +, up -), y (left +), z (roll)] as the model sees it. */
export function aimed(o, bone, chain, want) {
  const q = new THREE.Quaternion(), e = new THREE.Euler(), one = (v) => new THREE.Quaternion().setFromEuler(new THREE.Euler(v[0] || 0, v[1] || 0, v[2] || 0)); for (const c of chain) q.multiply(one(o[c] || []));
  e.setFromQuaternion(q.invert().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(want[0], want[1], want[2] || 0, 'YXZ')))); return pose({ ...o, [bone]: [e.x, e.y, e.z] });
}
export const ARM = ['hips', 'chest', 'aR', 'eR'], armed = (o, want) => aimed(o, 'wep', ARM, want);
/** Lay a pose over what is there, k = 0 none .. 1 fully. Only the bones named in it. */
export function over(P, tab, k) { if (k <= 0 || !tab) return; for (let q = 0; q < tab.length; q++) { const w = P.want[tab[q][0]]; if (!w) continue; const v = tab[q][1]; for (let i = 0; i < 6; i++) w[i] += (v[i] - w[i]) * k; } }
/** Generic attack: base pose -> w (rises all through the warning) -> s (snap) -> r (spent, open) -> base. */
export function strike(P, s, A, a) {
  if (!A) return;
  if (s.st === 'wind') { const t = clamp01(s.t); if (A.c) over(P, A.c, min(1, t * 3)); over(P, A.w, A.c ? smooth(t) : 0.1 * smooth(t * 5) + 0.9 * t); }
  else if (s.st === 'strike') over(P, A.m && s.t < 0.22 ? A.m : A.s, 1);
  else if (s.st === 'rec') { const t = clamp01(s.t); over(P, A.s, 1 - smooth(t * 3)); over(P, A.r || A.s, t < 0.6 ? smooth(t * 3) : 1 - smooth((t - 0.6) / 0.4)); }
}
/** Leg turn over a step: planted and sliding back at even speed for half the time, then a quick swing forward. Returns the thigh angle; knee in legKnee. */
export let legKnee = 0;
export function legAng(ph, A, K) { ph -= Math.floor(ph); if (ph < 0.5) { legKnee = 0.08; return -A * (1 - 4 * ph); } const u = (ph - 0.5) * 2; legKnee = 0.08 + sin(u * PI) * K; return A - 2 * A * smooth(u); }
/** Two legs walking the way the body really moves: a.df forward part, a.ds sideways part, a.amp shorter steps when slow. */
export function walk(P, a, A, K, lame = 1) {
  const f = a.df, d = a.ds, w = a.amp; let l = legAng(a.ph, A * w, K * (0.45 + 0.55 * w)); P.rot('lR', l * f, 0, -l * d * 0.75); P.rot('kR', legKnee * (1 - 0.35 * abs(d)));
  l = legAng(a.ph + 0.5, A * w * lame, K * lame * (0.45 + 0.55 * w)); P.rot('lL', l * f, 0, -l * d * 0.75); P.rot('kL', legKnee * (1 - 0.35 * abs(d)));
}
export const moving = (s) => s.st === 'move' || s.st === 'flee' || s.st === 'back' || s.st === 'circle';
/** A jerky held value -1..1 that jumps about rate times a second: insects and nervous things. */
export const twitch = (a, id, rate) => { const v = sin(Math.floor(a.time * rate + a.n * 17 + id * 3.3) * 12.9898 + id * 78.2 + a.n * 40) * 43758.5; return (v - Math.floor(v)) * 2 - 1; };
/** Little habits so a standing crowd is not a row of copies: 0 most of the time, a soft bump now and then. every = about how many seconds, len = how long it takes. */
export function habit(a, id, every, len) { const T = every * (0.75 + 0.5 * ((a.n * 7.3 + id * 0.37) % 1)), t = (a.time + a.n * 31 + id * 5.1) % T; return t < len ? sin(t / len * PI) : 0; }

// ---------- the living monster ----------
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _t = new THREE.Vector3(), _h = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), WHITE = new THREE.Color('#ffffff'), ICE = new THREE.Color('#5fb4ff');

const DAZED = pose({ chest: [0.62], head: [0.15], aR: [-0.45, 0, -0.2], eR: [-0.15], aL: [-0.45, 0, 0.2], eL: [-0.15], wep: [1.0], lR: [-0.5, 0, -0.18], kR: [0.95], lL: [-0.35, 0, 0.18], kL: [0.8] });
/** One monster in the world. */
export class Actor {
  constructor(type, kind, opts = {}) {
    this.type = type; this.k = kind; this.o = opts; this.n = Math.random(); this.scale = opts.scale ?? (opts.elite ? 1.25 : 0.95 + this.n * 0.1); this.h = kind.h * this.scale;
    const rig = this.rig = makeBody(type, kind, opts); this.root = rig.root; this.mesh = rig.mesh; this.u = rig.u; this.b = rig.bones;
    this.P = rig.poser || (rig.poser = this._poser(rig)); this.tempo = 0.88 + 0.24 * ((this.n * 13.7) % 1); this.time = Math.random() * 20; this.ph = Math.random(); this.st = ''; this.from = ''; this.sT = 0; this.acc = 0; this.frame = (Math.random() * 3) | 0;
    this.nom = MONSTERS[type]?.spd || 3; this.vf = 0; this.vs = 0; this.df = 1; this.ds = 0; this.run = 1; this.amp = 1; this.px = NaN; this.pz = 0; this.steps = 0; this.low = 0; this.broke = 0; this.side = this.n > 0.5 ? 1 : -1; this.shuf = 0; this.pry = undefined;
    this.dead = false; this.dying = false; this.fl = 0; this.jolt = 0; this.fz = false; this.first = true; this.awake = false; this.tris = rig.tris; this.glow = 1; this.gw = undefined;
    const u = this.u; u.uFlash.value = 0; u.uDis.value = 0; u.uGlow.value = 1; u.uTint.value.set(opts.ally ? '#7fd8cc' : kind.tint || '#ffffff'); this.tint = u.uTint.value.clone();
    u.uRim.value.set(opts.elite ? opts.elite.color : opts.ally ? TEAL : kind.rim || '#8fa8c8'); u.uRimP.value = opts.elite ? 1.5 : opts.ally ? 1.1 : kind.rimP ?? 0.4; this.mesh.position.set(0, 0, 0); this.mesh.quaternion.identity(); this.size = this.scale * (kind.size || 1); this.mesh.scale.setScalar(this.size); this.root.visible = true;
  }
  _poser(rig) { return new Poser(rig); }
  /** Length of one full step cycle (two steps) at speed v. */
  _stride() { return this.k.stride * this.scale * this.amp * (1 - 0.3 * abs(this.ds)); }
  /** For the ribbon behind a real blade (fx.blade), world places. Which monsters have one: `blade: [bone, grip, tip]` in the kind (a height along the weapon, or [x, y, z]). */
  get cuts() { return !!this.k.blade && !this.dying && !this.dead; }
  handPos(out) { return this._along(out, 1); }
  tipPos(out) { return this._along(out, 2); }
  _along(out, i) { const B = this.k.blade, b = B && this.b[B[0]]; if (!b) return out.copy(this.root.position); b.updateWorldMatrix(true, false); const q = B[i]; return (q.length ? out.set(q[0], q[1], q[2]) : out.set(0, q, 0)).applyMatrix4(b.matrixWorld); }
  /** Short hit flash + a small jolt. */
  flash(color, amount = 0.45) { if (this.dying) return; this.fl = amount; this.jolt = 1; this.u.uFlashCol.value.set(color || '#ffffff'); }
  update(dt, s) {
    if (this.dead) return; if (this.dying) { this._die(dt); return; }
    const u = this.u, P = this.P, K = this.k;
    if (this.fl > 0) { this.fl = max(0, this.fl - dt * 8); u.uFlash.value = this.fl * 0.75; if (this.fl === 0) { u.uFlashCol.value.copy(ICE); u.uFlash.value = this.fz ? 0.16 : 0; } }
    if (!!s.frozen !== this.fz) { this.fz = !!s.frozen; u.uTint.value.copy(this.tint); if (this.fz) u.uTint.value.lerp(ICE, 0.75); if (this.fl === 0) { u.uFlashCol.value.copy(ICE); u.uFlash.value = this.fz ? 0.16 : 0; } }
    if (this.fz && !this.first) { this.px = NaN; return; }
    this.acc += dt; if (s.lod && !this.first && ++this.frame % 3) return; dt = this.acc; this.acc = 0;
    this.time += dt * this.tempo; this.jolt = max(0, this.jolt - dt * 6); this.broke = max(0, this.broke - dt * 1.9);
    if (s.st !== this.st) { this.from = this.st; this.st = s.st; this.sT = 0; if (s.st === 'stun' && this.from === 'wind') this.broke = 1; if (s.st === 'spawn') this.lay = this.from === 'lie'; } this.sT += dt; if (s.st !== 'idle' && s.st !== 'spawn' && s.st !== 'lie') this.awake = true;
    this._ground(dt, s); const lie = this._body(dt, s), sway = s.st === 'stun';
    const g = s.st === 'lie' ? 0.03 : s.st === 'spawn' ? 1 - lie * 0.7 : s.st === 'wind' ? 1 + s.t * 1.3 : s.st === 'strike' ? 2.4 : s.st === 'rec' || sway ? 0.6 : 1; this.glow += (g - this.glow) * (this.first ? 1 : 1 - Math.exp(-14 * dt)); u.uGlow.value = this.glow; this.first = false;
    if (K.after) K.after(this, s, dt);
  }
  /** Work out this frame's pose and write it to the bones. Returns how much it is still a heap on the floor (0..1). */
  _body(dt, s) {
    const u = this.u, P = this.P, K = this.k; P.clear(); K.pose(P, s, this);
    if (this.shuf > 0.05 && !moving(s) && P.want.lR) { const k = sin(this.ph * TAU), a = max(0, k) * this.shuf, b = max(0, -k) * this.shuf; P.rot('lR', -0.35 * a).rot('kR', 0.7 * a).rot('lL', -0.35 * b).rot('kL', 0.7 * b); }
    if (s.st === 'stun') { over(P, K.stun || (P.want.kL && P.want.eL ? DAZED : null), min(1, this.sT * 4)); P.rot('head', 0.35 + sin(this.time * 5) * 0.25, 0, cos(this.time * 5) * 0.35); P.rot('chest', 0, 0, cos(this.time * 5) * 0.09); }
    if (this.broke > 0) { // its swing was knocked aside: the arm is thrown off its line, the body reels back
      const j = this.broke * this.broke, w = this.side; P.rot('hips', -0.18 * j, 0.35 * j * w, 0.12 * j * w).pos('hips', 0, 0, -0.22 * j); P.rot('chest', -0.45 * j, -0.7 * j, 0.15 * j).rot('head', -0.35 * j, 0.5 * j, 0).rot('aR', 0.5 * j, -0.3 * j, -1.0 * j).rot('wep', 0.6 * j, 0.7 * j, 0).rot('aL', -0.5 * j, 0, 0.8 * j); if (K.reel) K.reel(P, j, this); }
    if (this.jolt > 0) { const j = this.jolt * this.jolt; P.rot(K.flinch || 'chest', -0.28 * j, 0.22 * j * this.side, 0); P.rot('head', -0.3 * j); P.pos('hips', 0, 0, -0.07 * j); }
    // lying as a heap, and getting up from it (or first out of the ground if it was not lying there)
    let my = 0, dis = 0, lie = 0; if (s.st === 'lie') lie = 1; else if (s.st === 'spawn') { const t = clamp01(s.t), t0 = this.lay ? 0.08 : 0.3; if (K.spawn === 'form' && !this.lay) dis = 1 - smooth(t * 1.6); else if (K.spawn === 'dig' && !this.lay) my = -min(0.7, K.h * 0.5) * (1 - smooth(t / 0.45)); lie = 1 - smooth((t - t0) / (0.95 - t0)); if (K.rise) K.rise(P, clamp01((t - t0) / (0.95 - t0)), this); }
    if (lie > 0) over(P, K.lie, lie); this.low = K.lie ? lie : 0;
    u.uDis.value = dis; this.mesh.position.y = my * this.scale;
    let r = this.first ? Infinity : s.st === 'strike' ? 52 : s.st === 'wind' ? 22 : moving(s) ? min(42, 9 + this.sT * 130) : this.jolt > 0.4 || this.broke > 0.3 ? 38 : s.st === 'spawn' ? 18 : 10; if (K.rate && moving(s)) r = min(K.rate, 12 + this.sT * 300); P.apply(dt, r);
    if (K.legs) this._plant(K.legs);
    if (K.grip) this._grip(K.grip, s, dt);
    return lie;
  }
  /** How it really moves over the floor, seen from its own body. Steps follow this, so feet do not slide whatever the caller does (chasing, backing off, circling). Without real movement (viewer, first frame) the state and s.spd say it. */
  _ground(dt, s) {
    const p = this.root.position, ry = this.root.rotation.y; let f = 0, d = 0, real = false;
    if (this.px === this.px && dt > 0) { const x = (p.x - this.px) / dt, z = (p.z - this.pz) / dt, v = Math.hypot(x, z); if (v > 0.05 && v < 14) { real = true; f = x * sin(ry) + z * cos(ry); d = x * cos(ry) - z * sin(ry); } }
    this.px = p.x; this.pz = p.z; if (!real && s.spd) { if (s.st === 'back') f = -s.spd; else if (s.st === 'circle') d = s.spd * (s.side || this.side); else f = s.spd; }
    let tr = this.pry === undefined || !(dt > 0) ? 0 : wrapA(ry - this.pry) / dt; this.pry = ry; if (abs(tr) > 20) tr = 0; this.shuf += (((s.st === 'idle' || s.st === 'wind') && abs(tr) > 0.35 ? min(1, abs(tr) / 2.2) : 0) - this.shuf) * (1 - Math.exp(-10 * dt)); // turning on the spot = small steps
    if (!moving(s)) { this.vf *= Math.exp(-14 * dt); this.vs *= Math.exp(-14 * dt); if (this.shuf > 0.05) this.ph += (0.7 + this.shuf) * dt * 1.6; return; }
    const k = this.sT <= dt * 1.5 && Math.hypot(this.vf, this.vs) < 0.3 ? 1 : 1 - Math.exp(-11 * dt); this.vf += (f - this.vf) * k; this.vs += (d - this.vs) * k; const v = Math.hypot(this.vf, this.vs); if (v > 0.05) { this.df = this.vf / v; this.ds = this.vs / v; }
    this.run = clamp01((v / this.nom - 0.3) / 0.6); this.amp = min(1.12, 0.5 + 0.5 * v / this.nom); const st = this._stride(v), h = Math.floor(this.ph * 2); this.ph += v * dt / st; if (Math.floor(this.ph * 2) !== h) this.steps++; if (this.ph > 1e4) this.ph -= 1e4;
  }
  /** Keep the lowest foot exactly on the floor whatever the legs do. L = [thigh, shin, toe, heel, [leg, knee, ...], optional [[parent bone, its z, leg z], ...] for four-legged ones] */
  _plant(L) {
    const c = this.P.cur, h = c.hips[0]; let best = -9; const T = L[0], S = L[1], toe = L[2], heel = L[3], n = L[4], par = L[5];
    for (let i = 0; i < n.length; i += 2) { const a = c[n[i]], k = c[n[i + 1]]; let t = h + a[0], up = a[4]; if (par) { const q = par[i >> 1]; up -= q[1] * sin(h); t += c[q[0]][0]; up -= q[2] * sin(h + c[q[0]][0]); } const q = t + k[0]; const d = (T * cos(t) + S * cos(q)) * cos(a[2]) + (q > 0 ? toe : -heel) * sin(q) - up; if (d > best) best = d; }
    const up = (best - T - S) + max(0, c.hips[4]); this.b.hips.position.y = this.rig.rest.hips[1] + up + (c.hips[4] - up) * this.low;
  }
  /** Second hand really holds the thing: turns arm + forearm so the hand reaches a point on it, whatever the pose. G = { arm, fore, T, S (lengths), chain: bones from the chest to the thing, at: [x,y,z] on it, on(s, actor) -> 0..1 } */
  _grip(G, s, dt) {
    const want = G.on ? G.on(s, this) : 1; this.gw = this.gw === undefined ? want : this.gw + (want - this.gw) * (1 - Math.exp(-14 * dt)); if (this.gw < 0.01) return;
    const b = this.b, arm = b[G.arm], fore = b[G.fore]; _t.set(G.at[0], G.at[1], G.at[2]); if (G.move) G.move(_t, this);
    for (let i = G.chain.length - 1; i >= 0; i--) { const o = b[G.chain[i]]; _t.applyQuaternion(o.quaternion).add(o.position); }
    _t.sub(arm.position); const T = G.T, S = G.S, d = min(T + S - 0.004, max(abs(T - S) + 0.02, _t.length())), be = PI - Math.acos(max(-1, min(1, (T * T + S * S - d * d) / (2 * T * S))));
    _h.set(0, -T - S * cos(be), S * sin(be)).normalize(); _t.normalize(); _q.setFromUnitVectors(_h, _t); if (G.twist) _q.premultiply(_q2.setFromAxisAngle(_t, G.twist)); arm.quaternion.slerp(_q, this.gw); fore.quaternion.slerp(_q2.setFromAxisAngle(_h.set(1, 0, 0), -be), this.gw);
  }

  /** The end. (dx, dz): where the blow drives it, in the world. force: 1 normal .. 3 huge. o: { v: metres a second (level and damage already in it), solid(x, z), pit(x, z) in world coordinates, lie: seconds on the floor, detail: 1 .. 0.2 }
   *  bones: falls apart from the pose it is in. flesh: a ragdoll. heavy: collapses. spirit: torn away. Frozen: shatters. See fall.js. */
  die(dx = 0, dz = 1, force = 1, o = {}) {
    if (this.dying || this.dead) return; this.dying = true; this.dt = 0; const l = Math.hypot(dx, dz), K = this.k, rig = this.rig, u = this.u, F = max(0.3, min(3, force || 1)), v = min(26, o.v ?? 1.5 + F * F * 1.6); if (l > 1e-3) { dx /= l; dz /= l; } else { const a = Math.random() * TAU; dx = sin(a); dz = cos(a); }
    const mode = this.fz ? 'bones' : K.death; this.mode = mode; const sp = mode === 'spirit'; this.fl = 0; u.uFlash.value = this.fz ? 0.16 : 0; u.uDis.value = 0; u.uGlow.value = sp ? 1.6 : 0.5; if (!sp) { u.uRimP.value *= 0.6; u.uRim.value.multiplyScalar(0.06); } if (K.onDie) K.onDie(this);
    if (sp) { this.dvx = dx * min(9, 1 + v * 0.6); this.dvz = dz * min(9, 1 + v * 0.6); this.pz0 = o.solid; return; }
    const fall = rig.fall || (rig.fall = new Fall(rig)), D = K.fall || {}, detail = o.detail ?? 1, heavy = !!K.heavy, loose = mode === 'bones' ? null : [...(D.drop || [])]; this.lieT = o.lie ?? 3; this.lay = 0; this.sunk = 0;
    if (loose && D.tear && v > 9 && !heavy) { loose.push(D.tear[(Math.random() * D.tear.length) | 0]); if (v > 17) loose.push(D.tear[(Math.random() * D.tear.length) | 0]); }
    fall.start({ mode, parts: detail < 0.7 && K.partsSmall ? K.partsSmall : K.parts || null, loose, limits: D.limits, order: K.order, X: dx, Z: dz, v, solid: o.solid, pit: o.pit, detail, heavy: heavy && mode !== 'bones', side: this.side });
  }
  _die(dt) {
    this.dt += dt; const t = this.dt;
    if (this.mode === 'spirit') { const k = clamp01((t - 0.05) / 0.75), r = this.mesh.position, ry = this.root.rotation.y, c = cos(ry), si = sin(ry), e = Math.exp(-3 * t); this.u.uDis.value = k; if (k > 0.3) this.mesh.castShadow = false; r.x += (this.dvx * c - this.dvz * si) * dt * e; r.z += (this.dvx * si + this.dvz * c) * dt * e; r.y += dt * 0.9 * k; this.mesh.rotation.x += dt * 1.2; if (this.k.torn) this.k.torn(this, k, dt); if (t >= 0.85) { this.dead = true; this.root.visible = false; } return; }
    const f = this.rig.fall; if (!f.done) { f.step(dt); if (t < 1.4) return; } this.lay += dt; if (this.lay < this.lieT) return; if (!this.sunk) { f.wake(); f.done = true; } const y = min(1, this.lay - this.lieT), d = y * y * 0.75 * max(1, this.size); f.lower(d - (this.sunk > 1e-6 ? this.sunk : 0)); this.sunk = d || 1e-6; if (y >= 1) { this.dead = true; this.root.visible = false; }
  }
  dispose() { if (!this.rig) return; const r = this.rig; this.rig = null; this.dead = true; returnBody(r); }
}
