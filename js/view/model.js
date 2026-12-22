// Loads our own sculpted models (assets/models/<name>.json + .bin + _col/_nrm/_orm.webp, made by tools/blender, see docs/ART.md)
// and makes living copies with the same shape rigkit.spawnRig returns, so poses, flashes and deaths work the same.
//   await preloadModels(['knight', 'sword'], (done, all) => ...);  setModelLight(renderer);  const rig = spawnModel('knight'); scene.add(rig.root);
//   rig.bones.hand_r ..., rig.bones.grip_r.add(modelMesh('sword'))
import * as THREE from '../../lib/three.module.min.js';
const DIR = new URL('../../assets/models/', import.meta.url), store = new Map();
let QUALITY = 2, ENV = null;
/** 0 = phone (cheap light, no surface relief, bodies with half the triangles), 1-2 = full. Set before preloadModels. */
export function setModelQuality(q) { QUALITY = q; }
export const hasModel = (name) => store.has(name) && store.get(name).geometry != null;

// ---------- loading ----------
const pic = async (url, srgb) => { const t = await new THREE.TextureLoader().loadAsync(url); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; };
async function load(name) {
  const u = (s) => new URL(name + s, DIR).href, [js, buf] = await Promise.all([fetch(u('.json')).then((r) => { if (!r.ok) throw new Error('no model ' + name); return r.json(); }), fetch(u('.bin')).then((r) => r.arrayBuffer())]);
  const g = new THREE.BufferGeometry(), L = js.layout, at = (k, T) => new T(buf, L[k][0], L[k][1]), n = js.verts, q = at('position', Uint16Array), p = new Float32Array(n * 3), [lo, hi] = js.box;
  for (let i = 0; i < n * 3; i++) p[i] = lo[i % 3] + q[i] / 65535 * (hi[i % 3] - lo[i % 3]);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(at('normal', Int8Array), 3, true)); g.setAttribute('tangent', new THREE.BufferAttribute(at('tangent', Int8Array), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(at('uv', Uint16Array), 2, true));
  if (L.skinIndex) { g.setAttribute('skinIndex', new THREE.BufferAttribute(at('skinIndex', Uint8Array), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(at('skinWeight', Uint8Array), 4, true)); }
  const lite = QUALITY === 0 && L.lite; if (lite) for (const k in js.parts) js.parts[k].i = js.parts[k].l; // phones: half the triangles over the same points (tools/lite.py)
  const wide = n > 65535; g.setIndex(new THREE.BufferAttribute(at(lite ? 'lite' : 'index', wide ? Uint32Array : Uint16Array), 1)); g.computeBoundingSphere();
  if (js.parts) { const id = new Uint8Array(n); Object.values(js.parts).forEach((q, i) => id.fill(i, q.v[0], q.v[0] + q.v[1])); g.setAttribute('aPart', new THREE.BufferAttribute(id, 1)); }
  const [col, orm, nrm] = await Promise.all([pic(u('_col.webp'), true), pic(u('_orm.webp')), QUALITY > 0 ? pic(u('_nrm.webp')) : null]);
  // bones: [name, parent, place, turn (rest, from the parent), place, turn (sculpting pose, whole body)]
  const bones = js.bones.map(([bn, parent, t, r, bp, bq]) => ({ name: bn, parent, t, q: r, inv: new THREE.Matrix4().compose(new THREE.Vector3(...bp), new THREE.Quaternion(...bq), new THREE.Vector3(1, 1, 1)).invert() }));
  return { name, geometry: g, dress: new Map(), bones, textures: { col, orm, nrm }, meta: js };
}
/** Load models by name (each only once). onProgress(done, all). A model that is missing is skipped with a console note, so a stand-in can take its place. */
export async function preloadModels(names, onProgress) {
  let done = 0; await Promise.all(names.map(async (n) => { if (!store.has(n)) { const p = load(n); store.set(n, p); try { store.set(n, await p); } catch (e) { store.delete(n); console.warn('model ' + n + ' not loaded: ' + e.message); } } else await store.get(n); onProgress && onProgress(++done, names.length); }));
}
/** { geometry, bones, textures, meta } */
export function getModel(name) { const m = store.get(name); if (!m || !m.geometry) throw new Error('model ' + name + ' is not loaded'); return m; }

// ---------- light and material ----------
/** Reflections for metal: a tiny made-up vault (dark cool room, warm torches at the sides, pale gap above). Call once, after the renderer exists. */
export function setModelLight(renderer) {
  if (ENV || QUALITY === 0) return ENV; const s = new THREE.Scene(), box = new THREE.Mesh(new THREE.BoxGeometry(10, 6, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.055, 0.07, 0.10), side: THREE.BackSide })); s.add(box);
  const lamp = (x, y, z, w, h, r, g, b) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  lamp(0, 2.9, -1, 4, 3, 1.5, 1.8, 2.4); lamp(-4.6, 1, 1.5, 1.6, 2.4, 5, 2.6, 1.1); lamp(4.6, 0.8, 2.5, 1.2, 2, 3.4, 1.7, 0.7); lamp(0.5, 1.6, -4.7, 4, 1.4, 0.9, 1.3, 2.2); lamp(0, -2.8, 0, 8, 8, 0.05, 0.04, 0.035);
  const pm = new THREE.PMREMGenerator(renderer); ENV = pm.fromScene(s, 0.03).texture; pm.dispose(); return ENV;
}
const SLOTS = 28, FRAG_HEAD = `#include <common>
uniform vec4 uPart[${SLOTS}],uPartG[${SLOTS}]; varying float vPart;
uniform float uFlash,uRimP,uDis,uGlow,uClothOn,uFill; uniform vec3 uFlashCol,uRim,uTint,uCloth,uGlowCol; varying vec3 vOP;
float h31(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
/** The look of every sculpted thing. Same uniforms as rigkit's actorMaterial (uFlash, uFlashCol, uRim, uRimP, uDis, uTint, uGlow) plus uCloth/uClothOn (recolour the dyed cloth), uGlowCol and uFill (how much the paint shows without light). */
export function modelMaterial(tex, { rim = '#8fb4e6', rimPower = 0.55, cloth = null, glow = '#ffffff', env = 1.0, fill = 0.21 } = {}) {
  const cheap = QUALITY === 0 || !tex.nrm, m = cheap ? new THREE.MeshLambertMaterial({ map: tex.col, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ map: tex.col, normalMap: tex.nrm, roughnessMap: tex.orm, metalnessMap: tex.orm, roughness: 1, metalness: 1, envMap: ENV, envMapIntensity: env, side: THREE.DoubleSide });
  const u = { uFlash: { value: 0 }, uFlashCol: { value: new THREE.Color('#ffffff') }, uRim: { value: new THREE.Color(rim) }, uRimP: { value: rimPower }, uDis: { value: 0 }, uTint: { value: new THREE.Color('#ffffff') }, uGlow: { value: 1 }, uFill: { value: fill }, uGlowCol: { value: new THREE.Color(glow) }, uCloth: { value: new THREE.Color(cloth || '#ffffff') }, uClothOn: { value: cloth ? 1 : 0 }, uPart: { value: Array.from({ length: SLOTS }, () => new THREE.Vector4(1, 1, 1, 0)) }, uPartG: { value: Array.from({ length: SLOTS }, () => new THREE.Vector4(0, 0, 0, 0)) } }; if (cheap) u.uOrm = { value: tex.orm };
  m.userData.u = u;
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; attribute float aPart; varying float vPart;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP=position; vPart=aPart;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', FRAG_HEAD + (cheap ? '\nuniform sampler2D uOrm;' : ''))
      .replace('#include <map_fragment>', `#include <map_fragment>
float mk=texture2D(${cheap ? 'uOrm' : 'roughnessMap'},vMapUv).r, dye=clamp(mk/.42,0.,1.)*step(mk,.5), gl=clamp((mk-.56)/.42,0.,1.);
float lu=dot(diffuseColor.rgb,vec3(.25,.6,.15)); diffuseColor.rgb=mix(diffuseColor.rgb,uCloth*min(lu*5.5,1.6),dye*uClothOn);
vec4 pc=uPart[int(vPart+.5)]; diffuseColor.rgb=mix(diffuseColor.rgb,pc.rgb*min(lu*3.6,1.7),pc.a); diffuseColor.rgb*=uTint; float dn=1.; if(uDis>0.){dn=vn(vOP*16.)*.65+vn(vOP*41.)*.35; if(dn<uDis)discard;}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
vec4 pg=uPartG[int(vPart+.5)]; totalEmissiveRadiance+=pg.rgb*pg.a*(.25+lu*2.);
totalEmissiveRadiance+=diffuseColor.rgb*(uFill*vec3(.86,.95,1.15)+gl*uGlow*uGlowCol*2.6); // fill: painted colours keep a little light of their own in the dark
float rm=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),2.4); vec3 rd=normalize((viewMatrix*vec4(0.,.62,-.78,0.)).xyz);
totalEmissiveRadiance+=uRim*rm*uRimP*(.12+.88*smoothstep(-.1,.9,dot(normal,rd)))*(.35+1.6*lu);
if(uDis>0.&&dn<uDis+.05)totalEmissiveRadiance+=uRim*2.2;
totalEmissiveRadiance=mix(totalEmissiveRadiance,uFlashCol,uFlash);`); };
  m.customProgramCacheKey = () => 'fodModel' + (cheap ? 0 : 1); return m;
}

// ---------- copies ----------
/** Pieces that come in two (docs/ART.md, list of pieces): the plural name means both sides. */
const PAIRS = { shoulders: 'shoulder', arms: 'arm', gloves: 'glove', knees: 'knee', boots: 'boot', feet: 'foot', hands: 'hand' };
/** A living copy: { root, mesh, mat, u, bones (name -> Bone), rest (name -> [x,y,z]), restQ (name -> [x,y,z,w]), meta, dispose }. opts: see modelMaterial. */
export function spawnModel(name, opts = {}) {
  const d = getModel(name), root = new THREE.Group(), mat = modelMaterial(d.textures, opts), mesh = new THREE.SkinnedMesh(d.geometry, mat), bones = {}, rest = {}, restQ = {};
  const list = d.bones.map((b) => { const o = new THREE.Bone(); o.name = b.name; o.position.set(...b.t); o.quaternion.set(...b.q); bones[b.name] = o; rest[b.name] = b.t; restQ[b.name] = b.q; return o; }); d.bones.forEach((b, i) => (b.parent ? bones[b.parent] : mesh).add(list[i]));
  mesh.bind(new THREE.Skeleton(list, d.bones.map((b) => b.inv.clone())), new THREE.Matrix4()); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; root.add(mesh);
  const u = mat.userData.u, P = d.meta.parts || {}, names = Object.keys(P), show = {}, slot = (n) => names.indexOf(n), both = (n) => { return names.includes(n) ? [n] : PAIRS[n] ? [PAIRS[n] + '_l', PAIRS[n] + '_r'].filter((s) => names.includes(s)) : []; };
  for (const n in PAIRS) if (!P[n] && both(n).length) Object.defineProperty(P, n, { value: P[both(n)[0]], enumerable: false }); // 'shoulders' still answers for the pair
  /** Take pieces off or put them back: setParts({ helm: false, shoulder_l: false }); 'shoulders' = both. true / false / null (null = by itself). What lies under a piece (head, hair, torso) shows by itself once the piece is off; say head: true or hair: false to decide it yourself. */
  function setParts(o = {}) {
    if (names.length < 2) return api; for (const n in o) for (const s of both(n)) show[s] = o[n]; const on = names.map((n) => show[n] ?? (P[n].under ? show[P[n].under] === false || !P[P[n].under] : true)), key = on.map(Number).join('');
    let g = d.dress.get(key); if (!g) { g = new THREE.BufferGeometry(); for (const a in d.geometry.attributes) g.setAttribute(a, d.geometry.attributes[a]); const all = d.geometry.index.array, l = names.filter((n, i) => on[i]).map((n) => all.subarray(P[n].i[0], P[n].i[0] + P[n].i[1])), ix = new all.constructor(l.reduce((s, a) => s + a.length, 0)); let k = 0; for (const a of l) { ix.set(a, k); k += a.length; } g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingSphere = d.geometry.boundingSphere; d.dress.set(key, g); }
    mesh.geometry = g; return api;
  }
  /** Colour or light one piece: tintPart('chest', { color: '#b04020', amount: 0.6, glow: '#ff6020', power: 0.4 }). amount 0 and power 0 = as painted. */
  function tintPart(name, { color = '#ffffff', amount = color === '#ffffff' ? 0 : 0.6, glow = '#000000', power = glow === '#000000' ? 0 : 0.4 } = {}) { const c = new THREE.Color(color), e = new THREE.Color(glow); for (const s of both(name)) { const i = slot(s); u.uPart.value[i].set(c.r, c.g, c.b, amount); u.uPartG.value[i].set(e.r, e.g, e.b, power); } return api; }
  const api = { root, mesh, mat, u, bones, rest, restQ, meta: d.meta, parts: P, setParts, tintPart, dispose() { root.removeFromParent(); mesh.skeleton.dispose(); mat.dispose(); } };
  return setParts();
}
/** A plain copy of a boneless model (weapon, shield, prop). Weapons: grip at 0, pointing up +y, edge to +z, ready for a grip bone. */
export function modelMesh(name, opts = {}) { const d = getModel(name), m = new THREE.Mesh(d.geometry, opts.material || modelMaterial(d.textures, opts)); m.castShadow = m.receiveShadow = true; m.userData.u = m.material.userData.u; return m; }
