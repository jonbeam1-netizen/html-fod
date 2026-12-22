// Toolkit for our own chunky low-poly characters: build shapes, stick them on bones, get ONE skinned mesh per actor.
// Everything is flat shaded with colours painted on the vertices (no texture files).
import * as THREE from '../../lib/three.module.min.js';
const V = THREE.Vector3;

// ---------- shapes (all return a non-indexed BufferGeometry, centred on 0,0,0 unless said) ----------
const flat = (g) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); n.computeVertexNormals(); return n; };
/** Box. taper: top size / bottom size (number or [x,z]); bevel cuts the 4 upright edges; shear moves the top [x,z]. */
export function box(w, h, d, { taper = 1, bevel = 0, shear = [0, 0] } = {}) {
  const [tx, tz] = Array.isArray(taper) ? taper : [taper, taper];
  const ring = (sx, sz, y, ox, oz) => { const x = w / 2 * sx, z = d / 2 * sz, b = Math.min(bevel, x * 0.95, z * 0.95);
    const p = b > 0 ? [[-x + b, -z], [x - b, -z], [x, -z + b], [x, z - b], [x - b, z], [-x + b, z], [-x, z - b], [-x, -z + b]] : [[-x, -z], [x, -z], [x, z], [-x, z]];
    return p.map(([a, c]) => [a + ox, y, c + oz]); };
  return loft([ring(1, 1, -h / 2, 0, 0), ring(tx, tz, h / 2, shear[0], shear[1])]);
}
/** Skin a stack of rings (each an array of [x,y,z], same count, bottom to top). Caps both ends. Great for torsos, helmets, limbs. */
export function loft(rings, { capBottom = true, capTop = true } = {}) {
  const p = [], n = rings[0].length, tri = (a, b, c) => p.push(...a, ...b, ...c);
  for (let i = 0; i < rings.length - 1; i++) { const A = rings[i], B = rings[i + 1]; for (let k = 0; k < n; k++) { const l = (k + 1) % n; tri(A[k], B[k], B[l]); tri(A[k], B[l], A[l]); } }
  const mid = (R) => { const m = [0, 0, 0]; for (const q of R) for (let i = 0; i < 3; i++) m[i] += q[i] / n; return m; };
  if (capBottom) { const R = rings[0], m = mid(R); for (let k = 0; k < n; k++) tri(m, R[k], R[(k + 1) % n]); }
  if (capTop) { const R = rings[rings.length - 1], m = mid(R); for (let k = 0; k < n; k++) tri(m, R[(k + 1) % n], R[k]); }
  // any ring direction is fine: if the volume comes out negative the faces look inwards, so turn them round
  let vol = 0; for (let i = 0; i < p.length; i += 9) vol += p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7]) - p[i + 1] * (p[i + 3] * p[i + 8] - p[i + 5] * p[i + 6]) + p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6]);
  if (vol < 0) for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { const t = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = t; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
}
/** Ellipse ring for loft: centre x,z at height y, half sizes rx, rz, n sides. */
export const ring = (y, rx, rz = rx, n = 8, cx = 0, cz = 0, turn = Math.PI / 8) => Array.from({ length: n }, (_, i) => { const a = turn + i / n * Math.PI * 2; return [cx + Math.sin(a) * -rx, y, cz + Math.cos(a) * -rz]; });
export const cyl = (rTop, rBot, h, seg = 8) => flat(new THREE.CylinderGeometry(rTop, rBot, h, seg));
export const cone = (r, h, seg = 7) => flat(new THREE.ConeGeometry(r, h, seg));
export const ball = (r, detail = 1) => flat(new THREE.IcosahedronGeometry(r, detail));
export const torus = (r, tube, rs = 5, ts = 10, arc = Math.PI * 2) => flat(new THREE.TorusGeometry(r, tube, rs, ts, arc));
/** Spun outline: pts = [[radius, y], ...] from bottom to top. */
export const lathe = (pts, seg = 8) => flat(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(Math.max(p[0], 0.0001), p[1])), seg));
/** Flat outline [[x,y],...] given thickness along z (centred), with an optional bevelled rim. */
export function plate(pts, depth, bevel = 0) {
  const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, steps: 1 });
  g.translate(0, 0, -depth / 2); return flat(g);
}
/** Diamond-section blade standing on y=0, pointing up. */
export function blade(len, width, thick, { tip = 0.2, taper = 0.75, curve = 0 } = {}) {
  const sec = (y, w, t, ox) => [[-w / 2 + ox, y, 0], [ox, y, -t / 2], [w / 2 + ox, y, 0], [ox, y, t / 2]];
  const R = []; const n = curve ? 6 : 2; for (let i = 0; i <= n; i++) { const t = i / n; R.push(sec(len * (1 - tip) * t, width * (1 + (taper - 1) * t), thick * (1 - 0.3 * t), curve * t * t)); }
  R.push(sec(len, 0.004, 0.004, curve * 1.25)); return loft(R);
}
/** Bent limb/horn/tentacle through points, radius may shrink: radii = number or array per point. */
export function tube(points, radii, seg = 6) {
  const P = points.map((p) => new V(...p)), rings = []; let up = new V(0, 0, 1);
  for (let i = 0; i < P.length; i++) { const t = new V().subVectors(P[Math.min(i + 1, P.length - 1)], P[Math.max(i - 1, 0)]).normalize(); if (Math.abs(t.dot(up)) > 0.95) up = new V(1, 0, 0);
    const a = new V().crossVectors(up, t).normalize(), b = new V().crossVectors(t, a); const r = Array.isArray(radii) ? radii[i] : radii;
    rings.push(Array.from({ length: seg }, (_, k) => { const an = -k / seg * Math.PI * 2; return P[i].clone().addScaledVector(a, Math.cos(an) * r).addScaledVector(b, Math.sin(an) * r).toArray(); })); }
  return loft(rings);
}
/** Mirror a geometry left/right (x -> -x) and keep it facing outwards. */
export function mirror(g) { const o = g.clone(), a = o.attributes.position.array; for (let i = 0; i < a.length; i += 9) { for (let k = 0; k < 9; k += 3) a[i + k] = -a[i + k]; for (let k = 0; k < 3; k++) { const t = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = t; } } o.computeVertexNormals(); return o; }
/** Move/turn/scale a geometry (returns a new one). */
export function place(g, at = [0, 0, 0], rot = [0, 0, 0], scale = 1) {
  const s = Array.isArray(scale) ? scale : [scale, scale, scale];
  const m = new THREE.Matrix4().compose(new V(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new V(...s)); const o = g.clone().applyMatrix4(m); o.computeVertexNormals(); return o;
}

// ---------- painting ----------
const _c = new THREE.Color();
let jit = 1; const jr = () => { jit = (jit * 16807) % 2147483647; return jit / 2147483647; };
/** Gives a geometry colour + glow. shade: darker towards the bottom (0..1); vary: each face a bit different. glow 0..2 = lights itself. */
export function paint(g, color, { glow = 0, shade = 0.22, vary = 0.07, top = null } = {}) {
  const p = g.attributes.position, n = p.count, col = new Float32Array(n * 3), gl = new Float32Array(n).fill(glow);
  g.computeBoundingBox(); const y0 = g.boundingBox.min.y, dy = Math.max(1e-4, g.boundingBox.max.y - y0); const A = new THREE.Color(color), B = top ? new THREE.Color(top) : A;
  for (let i = 0; i < n; i += 3) { const f = 1 + (jr() - 0.5) * 2 * vary; for (let k = 0; k < 3; k++) { const t = (p.getY(i + k) - y0) / dy; _c.copy(A).lerp(B, t).multiplyScalar(f * (1 - shade * (1 - t))); _c.toArray(col, (i + k) * 3); } }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('glow', new THREE.BufferAttribute(gl, 1)); return g;
}
/** Join painted geometries into one. */
export function merge(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count; const o = new THREE.BufferGeometry();
  for (const [k, s] of [['position', 3], ['normal', 3], ['color', 3], ['glow', 1]]) { const a = new Float32Array(n * s); let f = 0; for (const g of list) { a.set(g.attributes[k].array, f); f += g.attributes[k].array.length; } o.setAttribute(k, new THREE.BufferAttribute(a, s)); }
  return o;
}

// ---------- material: one shader for every actor and weapon ----------
/** Vertex colours + glow + a soft rim so shapes read in the dark. Uniforms per actor: flash (white/hit), tint, rim, dissolve. */
export function actorMaterial({ rim = '#8fa8c8', rimPower = 0.35 } = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  const u = { uFlash: { value: 0 }, uFlashCol: { value: new THREE.Color('#ffffff') }, uRim: { value: new THREE.Color(rim) }, uRimP: { value: rimPower }, uDis: { value: 0 }, uTint: { value: new THREE.Color('#ffffff') }, uGlow: { value: 1 } };
  m.userData.u = u;
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow; varying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow=glow; vOP=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFlash,uRimP,uDis,uGlow; uniform vec3 uFlashCol,uRim,uTint; varying float vGlow; varying vec3 vOP;\nfloat h31(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=uTint;\nfloat dn=0.;\nif(uDis>0.){dn=h31(floor(vOP*14.));if(dn<uDis)discard;}')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vGlow*uGlow*1.6;\nfloat rm=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),2.6);\ntotalEmissiveRadiance+=uRim*rm*uRimP*(.35+.65*max(0.,normal.y));\nif(uDis>0.&&dn<uDis+.08)totalEmissiveRadiance+=uRim*1.5;\ntotalEmissiveRadiance=mix(totalEmissiveRadiance,uFlashCol,uFlash);'); };
  m.customProgramCacheKey = () => 'fodActor';
  return m;
}
const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });

// ---------- rigs ----------
/** Collects bones and painted parts, then bakes ONE skinned geometry (each part follows one bone). */
export class RigBuilder {
  constructor() { this.bones = []; this.byName = {}; this.parts = []; }
  /** pos is relative to the parent bone, in metres. */
  bone(name, parent, pos) { const p = parent == null ? -1 : this.byName[parent]; if (p === undefined) throw new Error('no bone ' + parent); const w = p < 0 ? [...pos] : pos.map((v, i) => v + this.bones[p].world[i]); this.byName[name] = this.bones.length; this.bones.push({ name, parent: p, pos, world: w }); return this; }
  /** Stick a shape on a bone. at/rot/scale are relative to the bone's joint. paint options: color, top, glow, shade, vary. blend: name of a second bone to share the vertices nearest to it with (soft joint). */
  add(bone, geo, color, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, blend = null, ...p } = {}) { const i = this.byName[bone]; if (i === undefined) throw new Error('no bone ' + bone); this.parts.push({ i, blend: blend ? this.byName[blend] : -1, g: paint(place(geo, at, rot, scale), color, p) }); return this; }
  build() {
    const list = [], si = [], sw = []; const v = new V();
    for (const { i, blend, g } of this.parts) { const w = this.bones[i].world, n = g.attributes.position.count; g.translate(...w); list.push(g); const bw = blend >= 0 ? new V(...this.bones[blend].world) : null; g.computeBoundingSphere(); const R = g.boundingSphere.radius;
      for (let k = 0; k < n; k++) { let b = 0; if (bw) { v.fromBufferAttribute(g.attributes.position, k); b = Math.max(0, 0.75 - v.distanceTo(bw) / R); } si.push(i, bw ? blend : 0, 0, 0); sw.push(1 - b, b, 0, 0); } }
    const geometry = merge(list); geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); geometry.computeBoundingSphere();
    return { geometry, bones: this.bones };
  }
}
/** Make a living copy of a rig. root goes in the scene; bones are by name; attach things with bones.x.add(mesh). */
export function spawnRig(def, matOpts = {}) {
  const root = new THREE.Group(), list = def.bones.map((b) => { const o = new THREE.Bone(); o.name = b.name; o.position.set(...b.pos); return o; }), bones = {};
  const mat = actorMaterial(matOpts), mesh = new THREE.SkinnedMesh(def.geometry, mat);
  def.bones.forEach((b, i) => { bones[b.name] = list[i]; if (b.parent >= 0) list[b.parent].add(list[i]); else mesh.add(list[i]); });
  mesh.bind(new THREE.Skeleton(list)); mesh.castShadow = true; mesh.receiveShadow = false; mesh.frustumCulled = false; mesh.customDepthMaterial = depthMat; root.add(mesh);
  const rest = {}; def.bones.forEach((b) => { rest[b.name] = b.pos; });
  return { root, mesh, mat, u: mat.userData.u, bones, rest, dispose() { root.removeFromParent(); mesh.skeleton.dispose(); mat.dispose(); } };
}
/** A plain (boneless) painted mesh with the actor look: weapons, projectiles, props on hands. parts = painted geometries. */
export function staticMesh(parts, mat = null) { const m = new THREE.Mesh(Array.isArray(parts) ? merge(parts) : parts, mat || actorMaterial()); m.castShadow = true; return m; }

/** Poses by numbers. Each frame: call rot()/pos() for the pose you want, then apply(dt). Everything eases, so states blend by themselves. */
export class Poser {
  constructor(rig) { this.rig = rig; this.cur = {}; this.want = {}; for (const n in rig.bones) { this.cur[n] = [0, 0, 0, 0, 0, 0]; this.want[n] = [0, 0, 0, 0, 0, 0]; } }
  /** Start a new pose: every bone wants its rest pose until told otherwise. */
  clear() { const l = this.W ||= Object.values(this.want); for (let i = 0; i < l.length; i++) { const w = l[i]; w[0] = w[1] = w[2] = w[3] = w[4] = w[5] = 0; } return this; }
  /** Turn a bone (radians, added to the pose so far). x: forward/back bend, y: twist, z: sideways. */
  rot(n, x = 0, y = 0, z = 0) { const w = this.want[n]; if (w) { w[0] += x; w[1] += y; w[2] += z; } return this; }
  /** Shift a bone from its rest spot (metres). */
  pos(n, x = 0, y = 0, z = 0) { const w = this.want[n]; if (w) { w[3] += x; w[4] += y; w[5] += z; } return this; }
  /** rate: how sharply it follows (8 lazy, 18 normal, 40 snappy, Infinity = at once). */
  apply(dt, rate = 18) {
    const k = rate === Infinity ? 1 : 1 - Math.exp(-rate * dt), l = this.L ||= Object.keys(this.cur).map((n) => [this.cur[n], this.want[n], this.rig.bones[n], this.rig.rest[n]]);
    for (let q = 0; q < l.length; q++) { const [c, w, b, r] = l[q]; for (let i = 0; i < 6; i++) c[i] += (w[i] - c[i]) * k; b.rotation.set(c[0], c[1], c[2]); b.position.set(r[0] + c[3], r[1] + c[4], r[2] + c[5]); }
  }
}
