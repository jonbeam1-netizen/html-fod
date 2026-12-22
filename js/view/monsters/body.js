// THE ONE PLACE where a monster gets its body mesh. Everything else (poses, flashes, deaths) only knows bone names.
// Sculpted (assets/models/<type>, made by tools/blender-monsters/<type>.py, loaded at the start by preloadModels): used as soon as it is there.
//   One body = one draw call. The file also carries: cut lines (which piece every point breaks off with), a light mesh for phones, variations (which parts are shown).
// Stand-in put together from simple shapes (kind.skel / kind.body = the skeleton, kind.build = the shapes): when the model is missing, or with window.PLAIN_MONSTERS = true.
// A body looks like what spawnRig returns: { root, mesh (skinned), mat, u, bones (by name), rest (positions by name), dispose() } plus list, home, lump, loosen(), dress().
import * as THREE from '../../../lib/three.module.min.js';
import { RigBuilder, spawnRig } from '../rigkit.js';
import { hasModel, getModel, modelMaterial } from '../model.js';
import { Frame, skeleton, spawnFrame } from './frame.js';

export const TEAL = '#4df0d8';
/** The colours that change for champions and for the hero's own dead. */
export const look = (o, eye, trim) => ({ eye: o.elite ? o.elite.color : o.ally ? TEAL : eye, trim: o.elite ? o.elite.color : o.ally ? '#2f9c90' : trim, tg: o.elite ? 0.55 : 0, elite: !!o.elite, ally: !!o.ally });
const defs = new Map(), pools = new Map(), lumps = new WeakMap();
const keyOf = (type, o) => type + (o.ally ? '|ally' : '') + (o.elite ? '|' + o.elite.color : '');

/** Build the shapes of a kind once and keep them. */
export function shapes(type, kind, o = {}) {
  const key = keyOf(type, o); let d = defs.get(key);
  if (!d && kind.body) { const f = new Frame(skeleton(kind.body, kind.extra)); kind.build(f, look(o, kind.eye, kind.trim)); d = f.build(); defs.set(key, d); }
  if (!d) { const b = new RigBuilder(); for (const [n, p, at] of kind.skel) b.bone(n, p, at); kind.build(b, look(o, kind.eye, kind.trim)); d = b.build(); defs.set(key, d); }
  return d;
}
const NOP = () => {};
/** How big the lump on every bone is, in that bone's own space: needed for falling apart. Works for any skinned mesh. used: the points that are really shown, part: the bone each point breaks off with. */
function measure(g, inv, used, part) {
  let L = lumps.get(g); if (L) return L; const p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, v = new THREE.Vector3();
  L = inv.map(() => ({ lo: [9, 9, 9], hi: [-9, -9, -9], c: new THREE.Vector3(), e: [0, 0, 0], any: false }));
  for (let i = 0; i < p.count; i++) { if (used && !used[i]) continue; let k = 0, w = -1; if (part) k = part[i]; else for (let j = 0; j < 4; j++) if (sw.getComponent(i, j) > w) { w = sw.getComponent(i, j); k = si.getComponent(i, j); } v.fromBufferAttribute(p, i).applyMatrix4(inv[k]); const l = L[k]; l.any = true; for (let j = 0; j < 3; j++) { const q = v.getComponent(j); if (q < l.lo[j]) l.lo[j] = q; if (q > l.hi[j]) l.hi[j] = q; } }
  for (const l of L) if (l.any) { l.c.set((l.lo[0] + l.hi[0]) / 2, (l.lo[1] + l.hi[1]) / 2, (l.lo[2] + l.hi[2]) / 2); l.e = [0, 1, 2].map((j) => (l.hi[j] - l.lo[j]) / 2 * 0.85); }
  lumps.set(g, L); return L;
}
const _q = new THREE.Quaternion();
function finish(rig, key, used, part) {
  const list = rig.mesh.skeleton.bones; rig.key = key; rig.list = list; rig.home = list.map((b) => ({ parent: b.parent, p: b.position.clone(), q: b.quaternion.clone() })); rig.lump = measure(rig.mesh.geometry, rig.mesh.skeleton.boneInverses, used, part); rig.tris = (rig.mesh.geometry.index ? rig.mesh.geometry.index.count : rig.mesh.geometry.attributes.position.count) / 3;
  const W = list.map((b) => { const p = list.indexOf(b.parent); return { p, q: b.quaternion }; }), of = (i) => (W[i].p >= 0 ? of(W[i].p) : _q.clone().identity()).multiply(W[i].q); rig.restIn = list.map((b, i) => { const q = of(i).invert(); return [q.x, q.y, q.z, q.w]; }); // inverse of the turn at rest (the sculpt may stand in another pose)
  return rig;
}

// ---------- sculpted bodies ----------
const sets = new Map();
/** What all bodies of one model share, worked out once: a geometry per variation (same points, other triangles) and the weights for falling apart. */
function sculpt(type) {
  const d = getModel(type); let S = sets.get(d); if (S) return S; const g = d.geometry, js = d.meta, L = js.layout, buf = g.attributes.normal.array.buffer, lite = !d.textures.nrm && L.lite, I = lite ? (L.lite[1] ? new (js.verts > 65535 ? Uint32Array : Uint16Array)(buf, L.lite[0], L.lite[1]) : null) : g.index.array;
  if (L.rig) { const k = js.rig, w = 2 * k - 1, n = js.verts, r = new Uint8Array(buf, L.rig[0], L.rig[1]), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4); for (let v = 0; v < n; v++) { let rest = 255; for (let j = 0; j < k; j++) si[v * 4 + j] = r[v * w + j]; for (let j = 1; j < k; j++) rest -= sw[v * 4 + j] = r[v * w + k + j - 1]; sw[v * 4] = rest; } g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); } // packed weights (tools/blender-monsters/monkit.py)
  S = { d, part: L.part ? new Uint8Array(buf, L.part[0], L.part[1]) : null, inv: d.bones.map((b) => b.inv), par: d.bones.map((b) => d.bones.findIndex((q) => q.name === b.parent)), loose: new Map(), vars: [], sum: 0 }; const at = []; let o = 0; for (const r of js.ranges) { const n = (lite ? r[2] : r[1]) * 3; at.push([o, n]); o += n; }
  for (const [w, show] of js.variants || [[1, js.ranges.map((_, i) => i)]]) { const n = show.reduce((s, i) => s + at[i][1], 0), ix = new I.constructor(n), used = new Uint8Array(js.verts); let k = 0; for (const i of show) { ix.set(I.subarray(at[i][0], at[i][0] + at[i][1]), k); k += at[i][1]; } for (let i = 0; i < n; i++) used[ix[i]] = 1;
    const q = new THREE.BufferGeometry(); for (const a in g.attributes) q.setAttribute(a, g.attributes[a]); const full = new THREE.BufferAttribute(ix, 1); q.setIndex(js.caps ? new THREE.BufferAttribute(noLids(ix, g.attributes.uv, js.caps), 1) : full); q.boundingSphere = g.boundingSphere; S.vars.push({ w, geo: q, full, used, torn: new Map() }); S.sum += w; }
  sets.set(d, S); return S;
}
/** Weights for a body whose bones in `free` (flags) come loose: a point only follows bones of its own piece. */
function looseSkin(S, free, key) {
  let l = S.loose.get(key); if (l) return l; const g = S.d.geometry, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, n = si.length / 4, I = new Uint8Array(si), W = new Uint8Array(sw), root = S.par.map((_, i) => { while (i > 0 && !free[i] && S.par[i] >= 0) i = S.par[i]; return i; });
  for (let v = 0; v < n; v++) { const p = S.part[v], r = root[p]; let sum = 0; for (let j = v * 4; j < v * 4 + 4; j++) { if (root[I[j]] !== r) W[j] = 0; sum += W[j]; } if (sum === 255) continue; if (sum < 40) { for (let j = 0; j < 4; j++) { I[v * 4 + j] = p; W[v * 4 + j] = j ? 0 : 255; } continue; } let top = v * 4, s = 0; for (let j = v * 4; j < v * 4 + 4; j++) { W[j] = Math.round(W[j] * 255 / sum); s += W[j]; if (W[j] > W[top]) top = j; } W[top] += 255 - s; }
  l = { skinIndex: new THREE.BufferAttribute(I, 4), skinWeight: new THREE.BufferAttribute(W, 4, true) }; S.loose.set(key, l); return l;
}
/** Glowing spots are painted white; here the paint itself takes some of the glow's colour, else lamplight on white paint turns every fire pale. */
function warm(m) {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey() + 'mon'; m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (s) => { base(s); s.fragmentShader = s.fragmentShader.replace('diffuseColor.rgb*=uTint;', 'diffuseColor.rgb*=uTint*mix(vec3(1.),min(uGlowCol*1.7+.05,vec3(1.)),min(gl*5.,.9));'); }; return m;
}
/** The triangles without the raw lids inside the body: while a boss is whole, a hard bend could push one through the skin. js.caps = their corner of the picture. */
function noLids(ix, uv, c) { const m = uv.normalized ? 65535 : 1, on = (v) => { const x = uv.array[v * 2] / m, y = uv.array[v * 2 + 1] / m; return x > c[0] && y > c[1] && x < c[2] && y < c[3]; }, out = []; for (let i = 0; i < ix.length; i += 3) if (!(on(ix[i]) && on(ix[i + 1]) && on(ix[i + 2]))) out.push(ix[i], ix[i + 1], ix[i + 2]); return new ix.constructor(out); }
function spawnSculpt(type, kind, v) {
  const S = sculpt(type), V = S.vars[v], d = S.d, root = new THREE.Group(), mat = warm(modelMaterial(d.textures, { fill: kind.fill ?? 0.27, env: kind.env ?? 0.9 })), mesh = new THREE.SkinnedMesh(V.geo, mat), bones = {}, rest = {};
  const list = d.bones.map((b) => { const o = new THREE.Bone(); o.name = b.name; o.position.set(...b.t); o.quaternion.set(...b.q); bones[b.name] = o; rest[b.name] = b.t; return o; }); d.bones.forEach((b, i) => (b.parent ? bones[b.parent] : mesh).add(list[i]));
  mesh.bind(new THREE.Skeleton(list, S.inv), new THREE.Matrix4()); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; root.add(mesh); const u = mat.userData.u;
  return { root, mesh, mat, u, bones, rest, S, V, pieces: d.meta.pieces ? new Set([...d.meta.pieces, ...(kind.extra || []).map((e) => e[0])]) : null,
    /** The bones named by on(name) come loose: from now on nothing stretches between the pieces. */
    loosen(on) { const f = list.map((b) => (on(b.name) ? 1 : 0)), key = f.join(''); if (!f.includes(1)) return; let q = V.torn.get(key); if (!q) { q = new THREE.BufferGeometry(); for (const a in V.geo.attributes) q.setAttribute(a, V.geo.attributes[a]); const l = looseSkin(S, f, key); q.setAttribute('skinIndex', l.skinIndex); q.setAttribute('skinWeight', l.skinWeight); q.setIndex(V.full); q.boundingSphere = V.geo.boundingSphere; V.torn.set(key, q); } mesh.geometry = q; },
    dress(o) { const c = o.elite ? o.elite.color : o.ally ? TEAL : null; u.uGlowCol.value.set(c || kind.eye).multiplyScalar(kind.shine || 0.58); u.uClothOn.value = c ? 1 : 0; if (c) u.uCloth.value.set(o.ally && !o.elite ? '#2f9c90' : c); },
    dispose() { root.removeFromParent(); mesh.skeleton.dispose(); mat.dispose(); } };
}

/** One sculpted boss body (js/view/bosses/common.js). look: { eye, shine, fill, env, rim, rimPower }. Same shape as spawnModel, plus loosen(). */
export function bossSculpt(type, look) { const r = spawnSculpt(type, look, 0), u = r.u; r.dress({}); u.uRim.value.set(look.rim); u.uRimP.value = look.rimPower; return r; }

/** A body for one monster: from the used pile if there is one, else new. */
export function makeBody(type, kind, o) {
  if (hasModel(type) && !globalThis.PLAIN_MONSTERS) {
    const S = sculpt(type); let r = Math.random() * S.sum, v = 0; while (v < S.vars.length - 1 && (r -= S.vars[v].w) > 0) v++; if (o.look !== undefined) v = o.look % S.vars.length;
    const key = type + '#' + v, pool = pools.get(key); let rig = pool && pool.pop(); if (!rig) { rig = spawnSculpt(type, kind, v); if (kind.body) rig.sk = skeleton(kind.body, kind.extra); finish(rig, key, rig.V.used, rig.S.part); } rig.dress(o); return rig;
  }
  const key = keyOf(type, o), pool = pools.get(key); if (pool && pool.length) return pool.pop();
  const d = shapes(type, kind, o), rig = finish(d.sk ? spawnFrame(d) : spawnRig(d), key); rig.loosen = NOP; return rig;
}
/** Build what a kind needs while loading, so the first one on screen costs nothing. */
export function prepare(type, kind, o) { if (hasModel(type)) { const S = sculpt(type); if (!pools.has(type + '#0')) returnBody(makeBody(type, kind, { ...o, look: 0 })); return S; } return shapes(type, kind, o); }
/** Give a body back: all bones return to their place, the next monster of this kind reuses it. */
export function returnBody(rig) {
  const root = rig.root; root.removeFromParent(); if (rig.fall) rig.fall.wake(); rig.mesh.castShadow = true; if (rig.V) rig.mesh.geometry = rig.V.geo; rig.mesh.rotation.set(0, 0, 0); rig.mesh.position.set(0, 0, 0); for (let i = root.children.length - 1; i >= 0; i--) if (root.children[i] !== rig.mesh) root.remove(root.children[i]);
  let pool = pools.get(rig.key); if (!pool) pools.set(rig.key, (pool = [])); if (pool.length > 40) { rig.dispose(); return; }
  for (let i = 0; i < rig.list.length; i++) { const o = rig.list[i], h = rig.home[i]; if (o.parent !== h.parent) h.parent.add(o); o.position.copy(h.p); o.quaternion.copy(h.q); o.scale.set(1, 1, 1); }
  if (rig.poser) for (const n in rig.poser.cur) rig.poser.cur[n].fill(0); pool.push(rig);
}
