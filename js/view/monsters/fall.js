// Physics for the dead: small rigid bodies, stepped by hand (position based, no library). One Fall belongs to one body (rig) and is reused with it.
//   bones : every bone that has a shape flies loose          flesh : a ragdoll, the same bodies held together at the joints, with limits
//   heavy : a ragdoll whose muscles give way slowly, hardly pushed
// Everything runs in WORLD space, starting from the exact pose on screen. Walls and pits are asked through solid(x,z) / pit(x,z).
import * as THREE from '../../../lib/three.module.min.js';
const { abs, max, min, sqrt, hypot, sin, cos, exp, random } = Math, G = 19, NOP = () => {};
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3();
let X = 0, Y = 0, Z = 0; // result of rot()
const rot = (b, x, y, z) => { const tx = 2 * (b.qy * z - b.qz * y), ty = 2 * (b.qz * x - b.qx * z), tz = 2 * (b.qx * y - b.qy * x); X = x + b.qw * tx + b.qy * tz - b.qz * ty; Y = y + b.qw * ty + b.qz * tx - b.qx * tz; Z = z + b.qw * tz + b.qx * ty - b.qy * tx; };
/** Turn body b by the small rotation vector (x,y,z). */
const spin = (b, x, y, z) => { const { qx, qy, qz, qw } = b; let a = qx + 0.5 * (x * qw + y * qz - z * qy), c = qy + 0.5 * (y * qw + z * qx - x * qz), d = qz + 0.5 * (z * qw + x * qy - y * qx), e = qw - 0.5 * (x * qx + y * qy + z * qz); const l = 1 / sqrt(a * a + c * c + d * d + e * e); b.qx = a * l; b.qy = c * l; b.qz = d * l; b.qw = e * l; };
class Body { constructor(i, bone) { this.i = i; this.bone = bone; this.on = false; this.par = null; this.pt = new Float32Array(4 * 40); this.n = 0; this.iw = [0, 0, 0, 1];
  this.x = this.y = this.z = this.px = this.py = this.pz = this.vx = this.vy = this.vz = this.wx = this.wy = this.wz = 0.1; this.qx = this.qy = this.qz = this.qw = this.ox = this.oy = this.oz = this.ow = 0.1; this.im = this.ii = this.R = this.rw = 0.1; this.cx = this.cy = this.cz = 0.1; this.ax = this.ay = this.az = this.bx = this.by = this.bz = 0.1; this.jx = this.jy = this.jz = 0.1; this.jw = 0.1; this.calm = 0; this.sleep = false; this.hit = false; this.vin = 0.1; this.sc = 1.1; this.lim = null; this.mus = 0.1; this.gone = false; } }
// how far each joint may turn from the rest pose: [bend lo, hi, turn lo, hi, tilt lo, hi] in the model's own axes (x across, y up, z forward)
const L = (a, b, c, d, e, f) => [a, b, c, d, e, f];
const LIMITS = { // arms and legs hanging at rest (code-driven kinds)
  chest: L(-0.45, 0.9, -0.5, 0.5, -0.4, 0.4), head: L(-0.6, 0.8, -1, 1, -0.6, 0.6), aR: L(-2.9, 0.9, -1, 1, -2.2, 0.4), aL: L(-2.9, 0.9, -1, 1, -0.4, 2.2), eR: L(-2.3, 0, -0.3, 0.3, -0.2, 0.2), eL: L(-2.3, 0, -0.3, 0.3, -0.2, 0.2), lR: L(-1.9, 0.5, -0.5, 0.5, -0.8, 0.25), lL: L(-1.9, 0.5, -0.5, 0.5, -0.25, 0.8), kR: L(0, 2.3, -0.15, 0.15, -0.1, 0.1), kL: L(0, 2.3, -0.15, 0.15, -0.1, 0.1),
  // the shared human skeleton, at rest in T-pose
  spine_02: L(-0.45, 0.9, -0.5, 0.5, -0.4, 0.4), Head: L(-0.6, 0.8, -1, 1, -0.6, 0.6), upperarm_r: L(-1, 1, -0.8, 1.9, -1.2, 1.55), upperarm_l: L(-1, 1, -1.9, 0.8, -1.55, 1.2), lowerarm_r: L(-0.5, 0.5, 0, 2.3, -0.2, 0.2), lowerarm_l: L(-0.5, 0.5, -2.3, 0, -0.2, 0.2), thigh_r: L(-1.9, 0.5, -0.5, 0.5, -0.8, 0.25), thigh_l: L(-1.9, 0.5, -0.5, 0.5, -0.25, 0.8), calf_r: L(0, 2.3, -0.15, 0.15, -0.1, 0.1), calf_l: L(0, 2.3, -0.15, 0.15, -0.1, 0.1) };
const ANY = L(-0.9, 0.9, -0.7, 0.7, -0.9, 0.9);
/** The jointed parts of the shared human skeleton; everything else rides along with the nearest one. */
export const HUMAN_PARTS = ['pelvis', 'spine_02', 'Head', 'upperarm_l', 'lowerarm_l', 'upperarm_r', 'lowerarm_r', 'thigh_l', 'calf_l', 'thigh_r', 'calf_r'], HUMAN_SMALL = ['pelvis', 'spine_02', 'Head', 'upperarm_l', 'upperarm_r', 'thigh_l', 'thigh_r'];

export class Fall {
  constructor(rig) {
    this.rig = rig; this.B = rig.list.map((o, i) => new Body(i, o)); this.J = []; this.awake = []; this.pinv = new THREE.Matrix4();
    rig.list.forEach((o, i) => { this.B[i].iw = rig.restIn[i]; }); // inverse of the turn at rest
  }
  /** o: { mode, parts (names of jointed bones, or null = all with a shape), loose (names that always come off), X, Z (unit direction, world), v, solid, pit, detail, heavy, tear, order } */
  start(o) {
    const rig = this.rig, B = this.B, list = rig.list, lump = rig.lump, root = rig.root; this.o = o; this.t = 0; this.quiet = 0; this.done = false; this.solid = o.solid || null; this.pit = o.pit || null; this.floor = root.position.y; this.heavy = !!o.heavy; this.J.length = 0; this.awake.length = 0; root.updateMatrixWorld(true); this.hx = root.position.x; this.hz = root.position.z;
    const S = rig.mesh.scale.x, bones = o.mode === 'bones'; for (const b of B) { b.on = false; b.par = null; b.n = 0; b.sleep = false; b.calm = 0; b.gone = false; b.hit = false; b.R = 0; b.vol = 0; b.cx = b.cy = b.cz = 0; }
    // which bones become bodies of their own
    for (const b of B) { const n = b.bone.name, any = lump[b.i].any && b.bone.scale.x > 0.02; b.any = any; b.on = any && (bones && (rig.pieces ? rig.pieces.has(n) : !/^(hand|foot)_/.test(n)) || (o.loose && o.loose.includes(n)) || !o.parts || o.parts.includes(n)); if (!bones && o.parts && o.parts.includes(n)) b.on = true; b.torn = !bones && !!(o.loose && o.loose.includes(n)); }
    let on = B.filter((b) => b.on); if (bones && o.detail < 1) { const key = (b) => { const k = (o.order || []).indexOf(b.bone.name); return k >= 0 ? 100 - k : lump[b.i].e[0] * lump[b.i].e[1] * lump[b.i].e[2]; }; on.sort((a, b) => key(b) - key(a)); const n = max(3, Math.round(on.length * o.detail)); for (const b of on.slice(n)) { b.on = false; b.hide = true; } on = on.slice(0, n); }
    if (!on.length) { this.done = true; return; }
    if (bones || on.some((b) => b.torn)) rig.loosen(bones ? (n) => (rig.pieces ? rig.pieces.has(n) : !/^(hand|foot|root)/.test(n)) : (n) => o.loose.includes(n));
    const up = (b) => { let p = b.bone.parent; while (p && p !== rig.mesh) { const i = list.indexOf(p); if (i >= 0 && B[i].on) return B[i]; p = p.parent; } return null; };
    // shapes: contact points in the body's own space, middle of the mass
    for (const b of B) { if (!b.any || b.hide) continue; const T = b.on ? b : up(b); if (!T) continue; const l = lump[b.i], e = l.e, vol = e[0] * e[1] * e[2] * 8 + 1e-4; _m.copy(T.bone.matrixWorld).invert().multiply(b.bone.matrixWorld);
      _v.copy(l.c).applyMatrix4(_m); T.cx += _v.x * vol; T.cy += _v.y * vol; T.cz += _v.z * vol; T.vol += vol; const m = e[0] > e[1] && e[0] > e[2] ? 0 : e[1] > e[2] ? 1 : 2, r = (e[(m + 1) % 3] + e[(m + 2) % 3]) / 2;
      const put = (x, y, z, rad) => { if (T.n >= 40) return; _v.set(x, y, z).add(l.c).applyMatrix4(_m); const k = T.n++ * 4; T.pt[k] = _v.x; T.pt[k + 1] = _v.y; T.pt[k + 2] = _v.z; T.pt[k + 3] = rad * S; };
      if (e[m] > r * 1.8) { const d = e[m] - r * 0.7, a = [0, 0, 0]; a[m] = d; put(a[0], a[1], a[2], r * 0.8); put(-a[0], -a[1], -a[2], r * 0.8); if (d > 0.3) put(0, 0, 0, r * 0.8); } else { const f = b === T ? 1 : 0.9; for (let k = 0; k < 8; k++) put(k & 1 ? e[0] * f : -e[0] * f, k & 2 ? e[1] * f : -e[1] * f, k & 4 ? e[2] * f : -e[2] * f, 0); } }
    // place, mass
    for (const b of on) { const V = b.vol || 1e-3; b.cx /= V; b.cy /= V; b.cz /= V; b.bone.matrixWorld.decompose(_p, _q, _s); b.sc = _s.x; b.qx = _q.x; b.qy = _q.y; b.qz = _q.z; b.qw = _q.w; rot(b, b.cx * b.sc, b.cy * b.sc, b.cz * b.sc); b.x = _p.x + X; b.y = _p.y + Y; b.z = _p.z + Z; b.jx = -X; b.jy = -Y; b.jz = -Z;
      let R = 0; for (let k = 0; k < b.n; k++) { const j = k * 4; b.pt[j] = (b.pt[j] - b.cx) * b.sc; b.pt[j + 1] = (b.pt[j + 1] - b.cy) * b.sc; b.pt[j + 2] = (b.pt[j + 2] - b.cz) * b.sc; R = max(R, hypot(b.pt[j], b.pt[j + 1], b.pt[j + 2]) + b.pt[j + 3]); } b.R = R || 0.1; b.rw = min(0.3, b.R * 0.6); const ms = 0.12 + Math.cbrt(V) * S; b.im = 1 / ms; const g = max(0.1, b.R * 0.62); b.ii = 1 / (ms * g * g * 0.55); }
    // joints
    if (!bones) for (const b of on) { if (b.torn) continue; const P = up(b); if (!P) continue; b.par = P; const jx = b.x + b.jx - P.x, jy = b.y + b.jy - P.y, jz = b.z + b.jz - P.z; b.ax = 0; this._inv(P, jx, jy, jz); b.ax = X; b.ay = Y; b.az = Z; this._inv(b, b.jx, b.jy, b.jz); b.bx = X; b.by = Y; b.bz = Z; b.lim = (o.limits && o.limits[b.bone.name]) || LIMITS[b.bone.name] || ANY; this._rel(b); b.jx = Q[0]; b.jy = Q[1]; b.jz = Q[2]; b.jw = Q[3]; b.mus = /^(l|k)[RL]$|thigh|calf/.test(b.bone.name) ? 0.55 : 1; this.J.push(b); }
    for (const b of on) b.solo = !b.par && !this.J.some((q) => q.par === b);
    // the push. The struck upper body goes first, the rest is pulled along
    const v = o.v, dx = o.X, dz = o.Z; let h0 = 0; for (const b of on) h0 = max(h0, b.y - this.floor); h0 = max(h0, 0.3);
    for (const b of on) { const f = min(1, (b.y - this.floor) / h0); let k, u, sd, w;
      if (bones || b.torn) { const lt = min(1.25, 0.8 + 0.05 * b.im), r = random(); k = v * (0.55 + 0.55 * r + 0.25 * f) * lt; u = min(7, (0.5 + v * 0.3) * (0.35 + random() * 1.0)); sd = (random() - 0.5) * (0.7 + v * 0.42); w = min(22, 2.5 + v * 1.5); if (b.torn && this.heavy) { k = min(k, 5); w = min(w, 8); } }
      else if (this.heavy) { k = min(1.8, 0.35 + v * 0.1) * (0.15 + f); u = 0; sd = 0; w = 0; } else { k = v * (0.55 + 0.65 * f); u = min(7, 0.4 + v * 0.26) * (0.6 + 0.6 * f); sd = o.side * v * 0.05 * f; w = 0; }
      b.vx = dx * k - dz * sd; b.vz = dz * k + dx * sd; b.vy = u; if (bones) { b.vx += (b.x - this.hx) * 1.2; b.vz += (b.z - this.hz) * 1.2; } b.wx = dz * w * (0.3 + random()) + (random() - 0.5) * w * 0.6; b.wy = (random() - 0.5) * w; b.wz = -dx * w * (0.3 + random()) + (random() - 0.5) * w * 0.6; }
    if (!bones && !this.heavy) { const c = on.find((b) => /spine_02|chest/.test(b.bone.name)) || on[0], w = min(9, v * 0.8); c.wx += dz * w * 0.6; c.wz -= dx * w * 0.6; c.wy += o.side * w * 0.5; }
    // from here on the bones hang loose under the root
    this.pinv.copy(root.matrixWorld).invert(); this.pinv.decompose(_p, _q, _s); this.rx = _p.x; this.ry = _p.y; this.rz = _p.z; this.r = { qx: _q.x, qy: _q.y, qz: _q.z, qw: _q.w }; for (const b of on) { root.add(b.bone); b.bone.scale.setScalar(b.sc); this.awake.push(b); this._write(b); } for (const b of B) if (b.hide) { b.bone.scale.setScalar(0.0001); b.hide = false; }
    for (const b of B) if (!b.on) { b.bone.updateMatrix(); b.bone.matrixAutoUpdate = false; } this.on = on; this.parts = on.length;
  }
  _inv(b, x, y, z) { b.qx = -b.qx; b.qy = -b.qy; b.qz = -b.qz; rot(b, x, y, z); b.qx = -b.qx; b.qy = -b.qy; b.qz = -b.qz; }
  /** Turn of b against its parent, 0 at rest, in the model's own axes: into Q. */
  _rel(b) { const P = b.par, a = P.iw, c = b.iw; mul(P.qx, P.qy, P.qz, P.qw, a[0], a[1], a[2], a[3]); A[0] = Q[0]; A[1] = Q[1]; A[2] = Q[2]; A[3] = Q[3]; mul(b.qx, b.qy, b.qz, b.qw, c[0], c[1], c[2], c[3]); mul(-A[0], -A[1], -A[2], A[3], Q[0], Q[1], Q[2], Q[3]); if (Q[3] < 0) { Q[0] = -Q[0]; Q[1] = -Q[1]; Q[2] = -Q[2]; Q[3] = -Q[3]; } }
  /** dt seconds. Returns true when everything lies still. */
  step(dt) {
    if (this.done) return true; dt = min(dt, 0.05); this.t += dt; const n = max(1, Math.ceil(dt * 118)), h = dt / n; for (let i = 0; i < n; i++) this._sub(h);
    const L = this.awake; for (let i = L.length - 1; i >= 0; i--) { const b = L[i]; this._write(b); if (b.sleep) L.splice(i, 1); }
    if (!L.length || this.t > 4) this.rest(); return this.done;
  }
  /** Freeze the lot: from now on it costs nothing until wake(). */
  rest() { this.done = true; for (const b of this.B) { b.bone.updateMatrix(); b.bone.matrixAutoUpdate = false; } this.rig.root.updateMatrixWorld(true); const sk = this.rig.mesh.skeleton; sk.update(); sk.update = NOP; }
  /** Before sinking away or going back to the pile. */
  wake() { delete this.rig.mesh.skeleton.update; for (const b of this.B) b.bone.matrixAutoUpdate = true; }
  /** All that lies there goes down by y metres more. */
  lower(y) { for (const b of this.on) { b.bone.position.y -= y; } }
  _write(b) { const o = b.bone, r = this.r; rot(b, -b.cx * b.sc, -b.cy * b.sc, -b.cz * b.sc); rot(r, b.x + X, b.y + Y, b.z + Z); o.position.set(X + this.rx, Y + this.ry, Z + this.rz); mul(r.qx, r.qy, r.qz, r.qw, b.qx, b.qy, b.qz, b.qw); o.quaternion.set(Q[0], Q[1], Q[2], Q[3]); }
  _sub(h) {
    const L = this.awake, J = this.J, fl = this.floor, solid = this.solid, pit = this.pit, g = G * (this.heavy ? 0.85 : 1) * h, rag = J.length > 0, ih = 1 / h; const da = exp(-(rag ? (this.heavy ? 3.2 : 2.4) : 0.6) * h);
    for (let i = 0; i < L.length; i++) { const b = L[i]; if (b.sleep) continue; b.vy -= g; b.px = b.x; b.py = b.y; b.pz = b.z; b.ox = b.qx; b.oy = b.qy; b.oz = b.qz; b.ow = b.qw; b.vin = b.vy; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h; b.wx *= da; b.wy *= da; b.wz *= da; spin(b, b.wx * h, b.wy * h, b.wz * h); b.hit = false; }
    if (rag) { // muscles: they hold the pose of the last moment and give way
      const T = this.heavy ? 0.95 : 0.12, hold = max(0, 1 - this.t / T), it = this.heavy ? 5 : 4;
      for (let k = 0; k < J.length; k++) { const b = J[k], P = b.par, s = b.ii + P.ii; this._rel(b); const l = b.lim, w = 2 / max(0.35, 1 + Q[3]), x = Q[0] * w * 1.0, y = Q[1] * w, z = Q[2] * w; let ex = (x < l[0] ? l[0] - x : x > l[1] ? l[1] - x : 0) * 0.45, ey = (y < l[2] ? l[2] - y : y > l[3] ? l[3] - y : 0) * 0.45, ez = (z < l[4] ? l[4] - z : z > l[5] ? l[5] - z : 0) * 0.45;
        const m = hold > 0 ? hold * hold * b.mus * (this.heavy ? 0.16 : 0.25) : 0; if (m > 0.001) { mul(b.jx, b.jy, b.jz, b.jw, -Q[0], -Q[1], -Q[2], Q[3]); const c = Q[3] < 0 ? -2 * m : 2 * m; ex += Q[0] * c; ey += Q[1] * c; ez += Q[2] * c; }
        if (ex || ey || ez) { const a = P.iw; mul(P.qx, P.qy, P.qz, P.qw, a[0], a[1], a[2], a[3]); T4.qx = Q[0]; T4.qy = Q[1]; T4.qz = Q[2]; T4.qw = Q[3]; rot(T4, ex, ey, ez); const u = b.ii / s, r = P.ii / s, a1 = X, a2 = Y, a3 = Z; spin(b, a1 * u, a2 * u, a3 * u); spin(P, -a1 * r, -a2 * r, -a3 * r); } }
      for (let q = 0; q < it; q++) for (let k = 0; k < J.length; k++) { const b = q & 1 ? J[J.length - 1 - k] : J[k], P = b.par; rot(P, b.ax, b.ay, b.az); const ax = X, ay = Y, az = Z; rot(b, b.bx, b.by, b.bz); const bx = X, by = Y, bz = Z; let nx = P.x + ax - b.x - bx, ny = P.y + ay - b.y - by, nz = P.z + az - b.z - bz; const c = sqrt(nx * nx + ny * ny + nz * nz); if (c < 1e-5) continue; nx /= c; ny /= c; nz /= c;
        const ux = ay * nz - az * ny, uy = az * nx - ax * nz, uz = ax * ny - ay * nx, wx = by * nz - bz * ny, wy = bz * nx - bx * nz, wz = bx * ny - by * nx, l = c / (P.im + b.im + P.ii * (ux * ux + uy * uy + uz * uz) + b.ii * (wx * wx + wy * wy + wz * wz)), p = l * P.im, r = l * b.im, pi = l * P.ii, ri = l * b.ii;
        P.x -= nx * p; P.y -= ny * p; P.z -= nz * p; b.x += nx * r; b.y += ny * r; b.z += nz * r; spin(P, -ux * pi, -uy * pi, -uz * pi); spin(b, wx * ri, wy * ri, wz * ri); }
    }
    let still = true; const late = rag ? max(0, this.t - (this.heavy ? 1.3 : 0.9)) * 14 : 0; // a body does not wriggle for long: whatever still moves gets tired
    for (let i = 0; i < L.length; i++) { const b = L[i]; if (b.sleep) continue; let bx = 0, bz = 0;
      if (solid) { const r = b.rw, X1 = b.x + (b.x > b.px ? r : -r), Z1 = b.z + (b.z > b.pz ? r : -r); if (solid(b.px, b.pz)) { const tx = this.hx - b.x, tz = this.hz - b.z, d = hypot(tx, tz) || 1; b.x = b.px + tx / d * 3 * h; b.z = b.pz + tz / d * 3 * h; b.vx *= 0.5; b.vz *= 0.5; } else { if (solid(X1, b.pz)) { bx = b.x - b.px; b.x = b.px; } if (solid(b.x, Z1)) { bz = b.z - b.pz; b.z = b.pz; } } }
      let over = false; if (pit) { over = pit(b.x, b.z); if (b.py < fl - 0.12 && !over) { bx = b.x - b.px; bz = b.z - b.pz; b.x = b.px; b.z = b.pz; over = true; } }
      if (!over && b.y - b.R < fl) { const n = b.n, P = b.pt; for (let k = 0; k < n; k++) { const j = k * 4; rot(b, P[j], P[j + 1], P[j + 2]); const d = fl - (b.y + Y - P[j + 3]); if (d <= 0) continue; if (b.y < fl - 0.5) { b.y = fl; } const x = X, y = Y - P[j + 3], z = Z, w = b.im + b.ii * (x * x + z * z), l = min(d, 0.12) / w; b.y += l * b.im; spin(b, -z * l * b.ii, 0, x * l * b.ii); b.hit = true;
          // friction: what this point slid over the floor is taken back
          T4.qx = b.ox; T4.qy = b.oy; T4.qz = b.oz; T4.qw = b.ow; const nx = b.x + x, nz = b.z + z; rot(T4, P[j], P[j + 1], P[j + 2]); let sx = nx - (b.px + X), sz = nz - (b.pz + Z); const s = sqrt(sx * sx + sz * sz); if (s > 1e-6) { sx /= s; sz /= s; const cx = y * sz, cy = z * sx - x * sz, cz = -y * sx, ws = b.im + b.ii * (cx * cx + cy * cy + cz * cz), f = min(s / ws, l * (rag ? 0.75 : 0.55)); b.x -= sx * f * b.im; b.z -= sz * f * b.im; spin(b, -cx * f * b.ii, -cy * f * b.ii, -cz * f * b.ii); } } }
      b.vx = (b.x - b.px) * ih; b.vy = (b.y - b.py) * ih; b.vz = (b.z - b.pz) * ih; if (bx) b.vx = -bx * ih * (rag ? 0.12 : 0.35); if (bz) b.vz = -bz * ih * (rag ? 0.12 : 0.35);
      // turn since the start of the step
      mul(b.qx, b.qy, b.qz, b.qw, -b.ox, -b.oy, -b.oz, b.ow); const w = (Q[3] < 0 ? -2 : 2) * ih; b.wx = Q[0] * w; b.wy = Q[1] * w; b.wz = Q[2] * w; const wm = b.wx * b.wx + b.wy * b.wy + b.wz * b.wz; if (wm > 900) { const k = 30 / sqrt(wm); b.wx *= k; b.wy *= k; b.wz *= k; }
      if (b.hit) { if (b.vin < -1.6 && !rag) { const e = -b.vin * 0.32; if (b.vy < e) b.vy = e; } else if (b.vy > 0.6 && b.vin < 0) b.vy = 0.6; const k = exp(-(rag ? 2.5 : 3.5) * h); b.wx *= k; b.wy *= k; b.wz *= k; const d = exp(-(rag ? 4.5 : 5.5) * h); b.vx *= d; b.vz *= d; }
      if (late && b.vy > -2) { const k = 1 - min(0.5, late * h); b.wx *= k; b.wy *= k; b.wz *= k; } const ar = 1 - min(20, 0.035 * hypot(b.vx, b.vz) + (b.vy > -2 ? late : 0)) * h; b.vx *= ar; b.vz *= ar; // air and rough stone take the speed away: across the room, not across the map
      const sp = b.vx * b.vx + b.vy * b.vy + b.vz * b.vz, slow = b.hit && sp < 0.05 && wm < 1.2; b.calm = slow ? b.calm + h : 0; if (b.y < fl - 5) { b.gone = true; b.sleep = true; b.bone.scale.setScalar(0.0001); } else if (!rag || b.solo) { if (b.calm > 0.22) b.sleep = true; } else if (sp > 0.12 || !b.hit && sp > 0.03) still = false; }
    if (rag) { this.quiet = still && this.t > 0.5 ? this.quiet + h : 0; if (this.quiet > 0.3 || this.t > 3.2) for (const b of L) b.sleep = true; }
  }
}
const A = new Float64Array(4), Q = new Float64Array(4), T4 = { qx: 0.1, qy: 0.1, qz: 0.1, qw: 0.1 };
const mul = (x, y, z, w, X2, Y2, Z2, W2) => { const a = w * X2 + x * W2 + y * Z2 - z * Y2, b = w * Y2 - x * Z2 + y * W2 + z * X2, c = w * Z2 + x * Y2 - y * X2 + z * W2, d = w * W2 - x * X2 - y * Y2 - z * Z2; Q[0] = a; Q[1] = b; Q[2] = c; Q[3] = d; };
void cos; void sin; void abs;
