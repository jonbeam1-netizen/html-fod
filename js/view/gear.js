// All loot, as it looks: read docs/LOOT-LOOKS.md for the rule. An item's look comes from {slot, fam, rar, il, leg, up, s} alone, so it is the same on every screen, and it has no last level.
//   weaponMesh(item, {u}) offhandMesh(item, {u})  one mesh, one draw. u: the wearer's uniforms (uFlash, uFlashCol, uDis), so he and his gear flash together.   weaponMesh(bow).userData.draw(k, arrow)
//   armourMesh(rig, cls, helm, chest, gloves, boots, held)   all worn armour as one skinned mesh on the hero's bones, or null (held 'shield' keeps the left forearm flat)
//   dropMesh(item)                                any item lying on the floor (group, ground at 0)
//   itemMesh(item)                                any of the eight slots, standing on its own (floor, pictures)
//   itemPicture(item, size) -> canvas             fills itself a few frames later, drawn with the game's own renderer, one a frame, remembered by uid
//   trailColor(item) -> {edge, core, element}     for the swing's trail. element: steel fire void venom blood frost holy
// The work is split: gear/worlds.js (colours, the ladder), gear/forms.js (weapons), gear/armour.js, gear/build.js (melts parts into one), gear/shader.js (the one material).
import { shadersReady } from './ready.js';
import * as THREE from '../../lib/three.module.min.js';
import { preloadModels, hasModel, setModelLight } from './model.js';
import { lookOf, rowOf } from './gear/worlds.js';
import { Build, detail } from './gear/build.js';
import { WEAPONS, OFFHANDS, amounts, crownPart, orna, tooth, eul, REACH, STOUT } from './gear/forms.js';
import { helm as helmOn, chest as chestOn, gloves as glovesOn, boots as bootsOn, ownParts, domed, cutDress, cutPlan } from './gear/armour.js';
import { airFrames } from './gear/fit.js';
import { wearable } from './gear/wear.js';
import { gearMaterial, gearDepth, writeRow, clock, picture, ROWS } from './gear/shader.js';
if (!hasModel('gearkit')) await preloadModels(['gearkit']);
let QUALITY = 2; /** 0 = phones: no relief, simple light, less than half the triangles. The outlines, colours and glow stay. Set before the first hero. */
export const setGearQuality = (q) => { QUALITY = q; detail.low = q === 0; };

// ---------- one row of the table and one geometry per look; the one not seen for longest makes room ----------
const store = new Map(), free = Array.from({ length: ROWS }, (_, i) => ROWS - 1 - i); let tick = 0, shared = null, sharedQ = -1, renderer = null;
const keyOf = (i) => [i.slot || '', i.fam || '', i.rar || 0, i.il || 1, i.leg || '', i.up || 0, i.s ?? hash(i.uid)].join('|');
export const hash = (t) => { if (t == null) return 0; let h = 2166136261; const s = String(t); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const seeded = (i) => (i.s == null && i.uid ? { ...i, s: hash(i.uid) } : i);
function entry(key, items, make, skinned, light = skinned) {
  if (detail.low) key = 'low ' + key; let e = store.get(key); if (e) { e.seen = ++tick; return e; } while (free.length < items.length) { let old = null; for (const q of store.values()) if (!old || q.seen < old.seen) old = q; if (!old) break; drop(old); }
  const B = new Build(); B.worn = light; const looks = items.map((i) => lookOf(i)), rows = items.map(() => free.pop()); looks.forEach((K, i) => { writeRow(rows[i], rowOf(K)); B.row = rows[i]; make(B, K, i); }); e = { key, rows, looks, geo: B.geometry(skinned), seen: ++tick }; store.set(key, e); if (store.size > 180) { let old = null; for (const q of store.values()) if (!old || q.seen < old.seen) old = q; drop(old); } return e;
}
function drop(e) { store.delete(e.key); free.push(...e.rows); e.geo.dispose(); }
const kept = new WeakMap(); /** One material per wearer (and one more for what hangs on bones): changing gear never makes the browser build a shader again. */
function worn(u, skin) { let l = kept.get(u); if (!l || l.q !== QUALITY) kept.set(u, (l = { q: QUALITY })); return l[skin] || (l[skin] = gearMaterial(QUALITY, u)); }
function mesh(e, opt, Cls = THREE.Mesh) {
  if (sharedQ !== QUALITY) { shared = gearMaterial(QUALITY); sharedQ = QUALITY; } const m = new Cls(e.geo, opt.mat || (opt.u ? worn(opt.u, Cls === THREE.Mesh ? 'hand' : 'skin') : opt.own ? gearMaterial(QUALITY) : shared)); m.castShadow = true; m.customDepthMaterial = gearDepth(); m.renderOrder = 1; m.userData.u = m.material.userData.u; m.userData.look = e.looks[0];
  m.onBeforeRender = (r) => { renderer = r; e.seen = ++tick; clock.value = performance.now() / 1000 % 3600; }; return m;
}
const make = (table, item, fall, opt) => { const it = seeded(item || {}), fam = table[it.fam] ? it.fam : fall, i = { ...it, fam }; const inHand = !!(opt && opt.u); /* in a hero's hand the small ornaments are a few pixels: lighter ones */ const e = entry((inHand ? 'held ' : '') + keyOf(i), [i], (B, K) => { const A = amounts(K); table[fam](B, K, A); }, false, inHand), m = mesh(e, opt); m.userData.fam = fam; return m; };
export const weaponMesh = (item, opt) => make(WEAPONS, item && { ...item, slot: 'weapon' }, 'sword', { ...(opt && !opt.isMaterial ? opt : {}), own: item && item.fam === 'bow' });
export function offhandMesh(item, opt) { const m = make(OFFHANDS, item && { ...item, slot: 'offhand' }, 'shield', opt && !opt.isMaterial ? opt : {}); if (m.userData.fam === 'shield') m.userData.mount = { at: [0.035, 0, 0], q: [0, 0.70711, 0, 0.70711] }; return m; }
/** Everything a hero may need later is made with him, behind the loading screen: his body learns to wear gear, and as long as he has nothing on (or in his hands) a speck of it hangs on him, so that its shaders exist when the first piece drops. blanks(rig) -> [skinned, held]. */
const drilled = new Set(); let speck = null, dot = null;
export function blanks(rig, cls) {
  if (rig.setParts && !drilled.has(cls)) { drilled.add(cls); const i = (slot) => ({ slot, il: 5, rar: 1, s: 7 }); armourMesh(rig, cls, i('helm'), i('chest'), i('gloves'), i('boots')); armourMesh(rig, cls, null, null); }
  if (!speck) { const B = new Build(); B.row = 0; B.add('spike', { s: 1e-4 }); speck = { geo: B.geometry(true), looks: [] }; dot = { geo: B.geometry(false), looks: [] }; }
  const a = mesh(speck, { u: rig.u }, THREE.SkinnedMesh), b = mesh(dot, { u: rig.u }); a.bind(rig.mesh.skeleton, rig.mesh.bindMatrix); for (const m of [a, b]) { m.frustumCulled = false; m.name = 'blank'; } return [a, b];
}
export function armourMesh(rig, cls, helm, chest, gloves = null, boots = null, held = null) {
  // his own pieces: what is heavy replaces them, what is missing leaves shirt and hair, and nothing at all (title, choosing a hero) shows him in his full dress
  const look = (i, s) => i && lookOf({ ...seeded(i), slot: s }), hk = look(helm, 'helm'), ck = look(chest, 'chest'), gk = look(gloves, 'gloves'), bk = look(boots, 'boots'), wear = rig.setParts ? rig.wear || (rig.wear = wearable(rig, cls)) : null; if (wear) { rig.setParts(ownParts(rig, cls, hk, ck, gk, bk)); wear(-1, -1); }
  const l = [helm && [{ ...seeded(helm), slot: 'helm' }, helmOn], chest && [{ ...seeded(chest), slot: 'chest' }, chestOn], gloves && [{ ...seeded(gloves), slot: 'gloves' }, glovesOn], boots && [{ ...seeded(boots), slot: 'boots' }, bootsOn]].filter(Boolean); if (!l.length) return null; const e = entry('on ' + cls + rig.mesh.geometry.id + (gloves && held === 'shield' ? 's' : '') + '|' + l.map(([i]) => keyOf(i)).join('+'), l.map(([i]) => i), (B, K, i) => l[i][1](B, K, rig, cls, held), true);
  const slim = !!ck && ck.b >= 1, cut = wear && cutPlan(rig, cls, hk, slim); if (rig.setParts) rig.setParts({ torso: chest ? false : null, feet: boots ? false : null }); /* measured over them, but nothing of shirt and shoes may poke through */ if (cut) cutDress(rig, cut); const m = mesh(e, { u: rig.u }, THREE.SkinnedMesh); m.frustumCulled = false; m.bind(rig.mesh.skeleton, rig.mesh.bindMatrix); m.name = 'armour'; m.userData.looks = e.looks; if (wear) wear(helm && !domed(rig, cls) ? e.rows[0] : -1, chest ? e.rows[helm ? 1 : 0] : -1, slim); return m;
}

// ---------- the four small slots, and armour without a wearer ----------
const PI = Math.PI, H = PI / 2, ORN = (p, k) => { const s = k * 0.2 / REACH[p], t = s * (STOUT[p] || 1) * 0.85; return [t, s, t]; }, SMALL = {
  helm(B, K, A) { fake(B, K, helmOn); }, chest(B, K, A) { fake(B, K, chestOn); },
  gloves(B, K, A) { fake(B, K, glovesOn); }, boots(B, K, A) { fake(B, K, bootsOn); },
  ring(B, K, A) { const orn = crownPart(K); B.add('band', { r: [H, 0, 0], p: [0, 0.075, 0], s: 1, c: K.b < 1 ? 0 : 2 }); const y = 0.165; if (K.rar || K.b) { B.add('setting', { p: [0, y, 0], s: 1.5 }).add('stone', { p: [0, y + 0.012, 0], s: 1.5, g: A.glow + 0.2, w: 1 }); } if (K.b >= 2 || K.rar >= 2) for (const q of [1, -1]) B.add(orn, { p: [q * 0.035, y - 0.02, 0], r: [0, 0, -q * 0.6], s: ORN(orn, 0.42), w: 0, g: A.glow }); if (A.crown) for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * PI * 2; orna(B, 'spike', 0.055, { p: [Math.sin(a) * 0.036, y + 0.004, Math.cos(a) * 0.036], r: eul(a, 0.45), c: 2 }); } if (A.beast) for (const q of [1, -1]) B.add('beast', { p: [q * 0.075, y - 0.075, 0], r: [0, H, -q * -0.42], s: 0.55, g: A.glow, c: 2 }); if (A.skull) B.add('skull', { p: [0, 0.10, 0.02], s: 0.55, w: 0, g: A.glow }); },
  amulet(B, K, A) { const orn = crownPart(K); B.add('chain', { r: [H, 0, 0], p: [0, 0.30, 0], s: [1, 1, 1.25], c: K.b < 1 ? 0 : 2 }); const y = 0.11; B.add('setting', { p: [0, y, 0], r: [H, 0, 0], s: 1.7 }).add('stone', { p: [0, y, 0.012], r: [H, 0, 0], s: 1.7, g: A.glow + 0.2, w: 1 }); if (K.b >= 1 || K.rar >= 1) for (let i = 0; i < (K.b >= 3 ? 5 : 3); i++) { const n = K.b >= 3 ? 5 : 3, a = PI + (i - (n - 1) / 2) * 0.62; B.add(orn, { p: [Math.sin(a) * 0.038, y + Math.cos(a) * 0.038, 0], r: [0, 0, -a], s: ORN(orn, 0.44), w: 0, g: A.glow }); } if (A.wings && K.b >= 2) for (const q of [1, -1]) for (let i = 0; i < 3; i++) B.add('feather', { p: [q * 0.035, y + 0.015, -0.005], r: [0, 0, -q * (0.7 + 0.35 * i)], s: [0.4, 0.42 - 0.06 * i, 0.4], w: 0, g: A.glow }); if (A.beast) B.add('beast', { p: [0, y + 0.075, -0.004], r: [0, 0, PI], s: 0.60, g: A.glow, c: 2 }); if (A.teeth > 1) for (const q of [1, -1]) orna(B, tooth(K), 0.09, { p: [q * 0.095, 0.19, 0], r: [0, 0, -q * 2.6] }); },
};
/** A wearer made of air: plain sizes, for armour lying on the floor or in the bag. */
let AIR = null; const fake = (B, K, fn) => { if (!AIR) { const names = ['Head', 'neck_01', 'spine_01', 'spine_02', 'spine_03', 'pelvis', 'thigh_l', 'clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r', 'pad_l', 'pad_r', ...['lowerarm', 'hand', 'middle_01', 'middle_02', 'calf', 'foot', 'ball'].flatMap((n) => [n + '_l', n + '_r'])], at = [[0, 1.58, 0], [0, 1.496, 0], [0, 1.053, 0], [0, 1.179, 0], [0, 1.323, 0], [0, 0.917, 0], [0.114, 0.935, 0], [0.03, 1.46, 0], [-0.03, 1.46, 0], [0.19, 1.44, 0], [-0.19, 1.44, 0], [0.19, 1.44, 0], [-0.19, 1.44, 0]], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(12).fill(5), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Array(12).fill(0.25), 4)); const bones = names.map((n, i) => { const b = new THREE.Bone(); b.name = n; b.position.set(...(at[i] || [0, 0, 0])); b.updateMatrixWorld(true); return b; }); AIR = { mesh: { geometry: g, skeleton: { bones, boneInverses: bones.map((b) => b.matrixWorld.clone().invert()) } }, frames: airFrames(), headBox: 1 }; } fn(B, K, AIR, 'none'); };
export function itemMesh(item, opt = {}) { const s = item.slot; if (s === 'weapon') return weaponMesh(item, opt); if (s === 'offhand') return offhandMesh(item, opt); const i = seeded(item), e = entry('lone ' + keyOf(i), [i], (B, K) => { const A = amounts(K); (SMALL[s] || SMALL.ring)(B, K, A); }); return mesh(e, opt); }

/** Any item as it lies on the floor: middle at 0, its lowest point on the ground, big enough to be seen from the game camera. */
const LIE = { weapon: [1, H - 0.05, H], shield: [1, -H + 0.22, 0], tome: [1.35, 0.15, 0.3], lantern: [1.3, 0, 0.4], helm: [1.25, -0.25, 0.5], chest: [0.95, -1.15, 0.2], gloves: [1.5, -1.25, 0.3], boots: [1.15, 0, 0.5], ring: [1.9, -0.9, 0.4], amulet: [1.2, -1.45, 0.2] }, lie = new WeakMap();
export function dropMesh(item) {
  const o = new THREE.Group(), m = itemMesh(item), [s, tip, turn] = LIE[item.slot === 'offhand' ? m.userData.fam : item.slot] || LIE.ring; /* flat on its side, face up */ m.rotation.set(tip, turn, 0); m.scale.setScalar(s); m.updateMatrixWorld(true); let c = lie.get(m.geometry); if (!c) { const P = m.geometry.attributes.position, K = m.geometry.attributes.aK, v = new THREE.Vector3(), b = new THREE.Box3(); for (let i = 0; i < P.count; i++) if (K.getX(i) < 6.5) b.expandByPoint(v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld)); c = [(b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2]; lie.set(m.geometry, c); } m.position.set(-c[0], 0.02 - c[1], -c[2]); o.add(m); return o;
}

// ---------- colours for the trail ----------
const mix = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString(), ELEM = { emberwake: 'fire', coldhand: 'frost', hollowbranch: 'venom', lastharvest: 'void', redtithe: 'blood', headsman: 'steel', thunderhead: 'frost', oathkeeper: 'holy', longnight: 'frost', gravebell: 'venom', widowsong: 'blood', mournwall: 'frost', lampofnames: 'holy', crownofash: 'fire', heartcage: 'blood' };
/** Past the worlds the colours are mixed anew, so the kind of blow follows the colour you see. */
const byHue = (c) => { const h = {}; new THREE.Color(c).getHSL(h, THREE.SRGBColorSpace); const d = h.h * 360; return h.s < 0.2 ? 'steel' : d < 8 || d >= 325 ? 'blood' : d < 42 ? 'fire' : d < 65 ? 'holy' : d < 165 ? 'venom' : d < 232 ? 'frost' : 'void'; };
export function trailColor(item) { if (!item) return { edge: '#dfe8f2', core: '#ffffff', element: 'steel' }; const K = lookOf(seeded(item)), plain = K.b < 2 && !K.leg && K.rar < 1; if (plain) return { edge: K.b ? '#cfdcec' : '#c8b8a4', core: '#ffffff', element: 'steel' }; const up = K.up / 5; return { edge: mix(K.b < 2 && !K.leg ? '#5b93ff' : K.glow[0], '#ff7a1e', up * 0.35), core: mix(K.glow[1], '#ffffff', 0.45 + 0.25 * K.asc), element: ELEM[K.leg] || (K.n ? byHue(K.glow[0]) : K.A.el) }; }

// ---------- pictures of the actual thing ----------
const PX = 256, shots = new Map(), queue = []; let studio = null, busy = false;
/** Only needed when no gear has been drawn yet (title screen); otherwise the renderer is found by itself. */
export const setPictureRenderer = (r) => { renderer = r; };
export function itemPicture(item, size = 96) {
  const key = (item.uid || '') + '|' + keyOf({ ...seeded(item) }), c = document.createElement('canvas'); c.width = c.height = size; c.className = 'item-pic'; const s = shots.get(key); if (s && s.pic) { shots.delete(key); shots.set(key, s); paint(c, s.pic); return c; } if (s) { s.wait.push(c); return c; } const job = { key, item, wait: [c], pic: null }; shots.set(key, job); queue.push(job); if (!busy) { busy = true; requestAnimationFrame(shoot); } return c;
}
itemPicture.ms = { build: [], draw: [], paint: [] };
const paint = (c, pic) => { const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.clearRect(0, 0, c.width, c.height); g.drawImage(pic, 0, 0, c.width, c.height); };
const box = new THREE.Box3(), VIEW = { sword: [0.72, 1.25], dagger: [0.72, 1.25], greatsword: [0.76, 1.25], spear: [0.78, 1.25], axe: [0.6, 1.2], greataxe: [0.66, 1.2], mace: [0.6, 1.1], maul: [0.66, 1.0], scythe: [0.35, 1.3], staff: [0.72, 0.9], bow: [0.5, 1.35] };
async function shoot() {
  const J = queue[0]; if (!J) { busy = false; return; } if (!renderer) { setTimeout(() => requestAnimationFrame(shoot), 200); return; } queue.shift(); const R = renderer, next = () => new Promise((r) => requestAnimationFrame(r)), T = itemPicture.ms, tick0 = (k, t) => { const d = performance.now() - t; T[k].push(d); if (T[k].length > 200) T[k].shift(); }; let t0 = performance.now(); // four small steps, each in its own frame: build, draw, fetch, paint
  if (!studio) { const sc = new THREE.Scene(), k = new THREE.DirectionalLight('#fff0dc', 3.4), b = new THREE.DirectionalLight('#8fb4ff', 2.4); k.position.set(2, 3, 4); b.position.set(-3, 2, -2); sc.add(new THREE.HemisphereLight('#8a94ac', '#2a2420', 2.2), k, b); studio = { sc, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 20), rt: new THREE.WebGLRenderTarget(PX, PX, { samples: R.capabilities.isWebGL2 && QUALITY ? 4 : 0, depthBuffer: true }), buf: new Uint8Array(PX * PX * 4), warm: false, mat: gearMaterial(QUALITY) }; }
  const S = studio, it = seeded(J.item), hold = new THREE.Group(), m = itemMesh(it, { mat: S.mat }); hold.add(m); S.sc.add(hold);
  if (it.slot === 'weapon') { const [tilt, turn] = VIEW[m.userData.fam] || [0.7, 1.2]; m.rotation.y = -turn; hold.rotation.z = -tilt; } else if (it.slot === 'offhand') hold.rotation.set(m.userData.fam === 'tome' ? 0.75 : 0.08, m.userData.fam === 'tome' ? 0.35 : -0.42, 0); else hold.rotation.set(0.16, it.slot === 'boots' ? -0.75 : -0.42, 0);
  hold.updateMatrixWorld(true); const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox(); fit(m, S.cam); tick0('build', t0); await next(); const old = { rt: R.getRenderTarget(), au: R.shadowMap.autoUpdate, ac: R.autoClear, col: R.getClearColor(new THREE.Color()), al: R.getClearAlpha(), sc: R.getScissorTest() };
  R.setRenderTarget(S.rt); if (!S.warm) { S.warm = true; try { picture.value = 1; const p = shadersReady(R, S.sc, S.cam); R.setRenderTarget(old.rt); picture.value = 0; await p; } catch (e) { /* drawn anyway, a little later */ } await new Promise((r) => requestAnimationFrame(r)); R.setRenderTarget(S.rt); }
  t0 = performance.now(); R.shadowMap.autoUpdate = false; R.autoClear = true; R.setScissorTest(false); R.setClearColor(0x000000, 0); picture.value = 1; clock.value = 1.3; R.clear(); R.render(S.sc, S.cam); picture.value = 0; R.setRenderTarget(old.rt); R.shadowMap.autoUpdate = old.au; R.autoClear = old.ac; R.setClearColor(old.col, old.al); R.setScissorTest(old.sc); S.sc.remove(hold); tick0('draw', t0);
  try { if (R.readRenderTargetPixelsAsync) await R.readRenderTargetPixelsAsync(S.rt, 0, 0, PX, PX, S.buf); else R.readRenderTargetPixels(S.rt, 0, 0, PX, PX, S.buf); } catch (e) { console.warn('item picture: ' + e.message); }
  const t1 = performance.now(), c = document.createElement('canvas'), x = c.getContext('2d'), D = x.createImageData(c.width = PX, c.height = PX), a = new Uint32Array(S.buf.buffer), o = new Uint32Array(D.data.buffer); for (let y = 0; y < PX; y++) o.set(a.subarray((PX - 1 - y) * PX, (PX - y) * PX), y * PX);
  for (let i = 0; i < D.data.length; i += 4) { const d = D.data, al = d[i + 3]; if (al < 255) { const l = Math.max(d[i], d[i + 1], d[i + 2]); if (l > al) d[i + 3] = l; const q = d[i + 3]; if (q) for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, d[i + k] * 255 / q); } } // light becomes see-through colour
  const c2 = x.canvas; x.putImageData(D, 0, 0); J.pic = c2; for (const w of J.wait) paint(w, c2); J.wait.length = 0; if (shots.size > 160) shots.delete(shots.keys().next().value); tick0('paint', t1); requestAnimationFrame(shoot);
}
/** Close round the thing itself, light and splinters may be cut a little. */
const vq = new THREE.Vector3(); function fit(m, cam) { const P = m.geometry.attributes.position, K = m.geometry.attributes.aK; box.makeEmpty(); for (let i = 0; i < P.count; i++) if (K.getX(i) < 6.5) box.expandByPoint(vq.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld)); const c = box.getCenter(vq), h = Math.max(box.max.x - box.min.x, box.max.y - box.min.y) / 2 * 1.06; cam.left = -h; cam.right = h; cam.top = h; cam.bottom = -h; cam.position.set(c.x, c.y, c.z + 6); cam.near = 0.1; cam.far = 12; cam.lookAt(c.x, c.y, c.z); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); }
export { lookOf };
