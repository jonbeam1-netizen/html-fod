// The human-shaped monsters' skeleton: the shared one (same bones, same T-pose rest as assets/anim/bodies.json) with each kind's own proportions, plus the moves cut for them.
// A body is built in T-pose, facing +z, standing on y = 0. Weapons hang on grip_r / grip_l: they point along +y of the grip, their edge along +z.
import * as THREE from '../../../lib/three.module.min.js';
import { actorMaterial, merge, paint, place, cyl } from '../rigkit.js';
import { LIB, GAITS, Animator, animReady, decode, sampleClip } from '../anim.js';
export { LIB, GAITS, Animator, sampleClip };
const V = THREE.Vector3, QT = THREE.Quaternion, ANK = 0.1037; let REST = null;
/** Load the shared moves and the ones cut for the monsters (clips.json + clips.bin here, made by bake_clips.py; their names start with m_). dir: another folder in the same format (the viewer looks through the whole pack with it). */
export async function loadMoves(dir = null) {
  await animReady; const at = (f) => (dir ? dir + f : new URL('./' + f, import.meta.url)), get = async (u, k) => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r[k](); };
  const [j, b] = await Promise.all([get(at('clips.json'), 'json'), get(at(dir ? 'humanoid.bin' : 'clips.bin'), 'arrayBuffer')]); decode(j, b); const keep = new Set([...LIB.bones, 'root', 'grip_l', 'grip_r']); REST = LIB.bodies.human.bones.filter((q) => keep.has(q[0])).map((q) => q.slice(0, 4));
  const d = (o, a) => a.map((k) => 'm_' + o + '_' + k), run = (n) => [n, n, n]; GAITS.dead2 = { walk: { f: d('z', ['fr', 'f', 'fl']), b: d('z', ['bl', 'b', 'br']), v: 0.95, vb: 0.93 }, run: { f: run('m_zrun_f'), b: run('m_zrun_b'), v: 3.85, vb: 3.85 }, shift: 0.24, top: 1.7 }; GAITS.flee = { ...GAITS.hero, run: { ...GAITS.hero.run, f: run('m_sprint_f'), v: 6.5 }, top: 1.9 };
}
export const ready = () => !!REST;
/** Bones with own proportions. p: leg, torso, arm (length factors), sh, hip (width factors), neck, fore (forearm on its own). extra: [[name, parent, [x,y,z] from the parent's joint in T-pose, what it moves], ...] */
export function skeleton(p, extra = []) {
  p = { leg: 1, torso: 1, arm: 1, sh: 1, hip: 1, neck: 1, fore: 1, ...p }; const list = [], by = {};
  const push = (name, parent, t, q) => { const P = parent ? by[parent] : null, w = new V(...t), W = new QT(...q); if (P) { w.applyQuaternion(P.W).add(P.w); W.premultiply(P.W); } const b = { name, parent, pi: P ? P.i : -1, i: list.length, t, q, w, W }; list.push(b); by[name] = b; };
  for (const [name, parent, t0, q] of REST) { let t = [...t0]; const k = name.replace(/_[lr]$/, '');
    if (name === 'pelvis') t[2] = ANK + (t[2] - ANK) * p.leg; if (k === 'calf' || k === 'foot') t = t.map((v) => v * p.leg); if (k === 'thigh') t[0] *= p.hip; if (k.startsWith('spine_0')) t = t.map((v) => v * p.torso); if (k === 'neck_01' || k === 'Head') t = t.map((v) => v * p.neck);
    if (k === 'lowerarm') t = t.map((v) => v * p.arm); if (k === 'hand') t = t.map((v) => v * p.arm * p.fore); if (k === 'upperarm') t[1] *= p.sh; if (k === 'clavicle') t[0] *= p.sh; push(name, parent, t, q); }
  for (const [name, parent, at] of extra) { const P = by[parent]; let grip = false; for (let q = P; q; q = q.parent ? by[q.parent] : null) if (q.name.startsWith('grip')) grip = true; const i = P.W.clone().invert(); push(name, parent, grip ? at : new V(...at).applyQuaternion(i).toArray(), grip ? [0, 0, 0, 1] : i.toArray()); }
  return { p, list, by };
}
/** Collects painted shapes; every shape follows one bone (or a mix with wf). */
export class Frame {
  constructor(sk) { this.sk = sk; this.parts = []; this.si = []; this.sw = []; }
  at(n) { return this.sk.by[n].w; }
  _push(bone, g, wf) { const i = this.sk.by[bone]?.i ?? 0, P = g.attributes.position; this.parts.push(g); for (let k = 0; k < P.count; k++) { const l = wf ? wf(P.getX(k), P.getY(k), P.getZ(k)) : null; if (!l) { this.si.push(i, 0, 0, 0); this.sw.push(1, 0, 0, 0); } else { const s = l.reduce((a, x) => a + x[1], 0); for (let j = 0; j < 4; j++) { this.si.push(l[j] ? this.sk.by[l[j][0]].i : 0); this.sw.push(l[j] ? l[j][1] / s : 0); } } } return this; }
  /** at / rot from the bone's joint, in T-pose axes (x to its left, y up, z forward). On grips and what hangs on them: in the grip's own axes, y along the weapon. */
  add(bone, geo, color, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, wf = null, ...o } = {}) {
    const b = this.sk.by[bone]; if (!b) throw new Error('no bone ' + bone); let own = false; for (let q = b; q; q = q.parent ? this.sk.by[q.parent] : null) if (q.name.startsWith('grip')) own = true;
    const g = paint(place(geo, at, rot, scale), color, o); if (own) g.applyMatrix4(new THREE.Matrix4().compose(b.w, b.W, new V(1, 1, 1))); else g.translate(b.w.x, b.w.y, b.w.z); return this._push(bone, g, wf);
  }
  /** Tapered limb from the joint of a to the joint of b (over: how far past it), moved by a. */
  limb(a, b, r0, r1, color, { n = 6, over = 0, flat = 1, ...o } = {}) { const A = this.at(a), d = new V().subVectors(this.at(b), A), l = d.length() * (1 + over), g = cyl(r1, r0, l, n).translate(0, l / 2, 0); if (flat !== 1) g.scale(1, 1, flat); g.applyQuaternion(new QT().setFromUnitVectors(new V(0, 1, 0), d.normalize())); return this.add(a, g, color, o); }
  build() { const geometry = merge(this.parts); geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4)); geometry.computeBoundingSphere(); return { geometry, sk: this.sk }; }
}
const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
/** A living copy: same shape as rigkit's spawnRig returns. */
export function spawnFrame(def) {
  const root = new THREE.Group(), bones = {}, rest = {}, L = def.sk.list, list = L.map((b) => { const o = new THREE.Bone(); o.name = b.name; o.position.set(...b.t); o.quaternion.set(...b.q); bones[b.name] = o; rest[b.name] = b.t; return o; });
  const mat = actorMaterial(), mesh = new THREE.SkinnedMesh(def.geometry, mat); L.forEach((b, i) => (b.pi >= 0 ? list[b.pi] : mesh).add(list[i])); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(list)); mesh.castShadow = true; mesh.frustumCulled = false; mesh.customDepthMaterial = depthMat; root.add(mesh);
  return { root, mesh, mat, u: mat.userData.u, bones, rest, sk: def.sk, dispose() { root.removeFromParent(); mesh.skeleton.dispose(); mat.dispose(); } };
}
