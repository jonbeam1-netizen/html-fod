// Pictures of the real heroes for the screens: the sculpted body with what it wears, drawn with the game's own renderer. Nothing here is a stand-in drawing,
// so a better model in assets/models is a better picture here.   heroPic(cls, {gear, view}) -> text with a marked spot; the watcher (itempic.js) fills it.
// view: 'bust' (head and shoulders) or 'full' (head to toe). gear: the hero's gear, or nothing = his own full dress.
import { shadersReady } from '../view/ready.js';
import * as THREE from '../../lib/three.module.min.js';
import { createHero } from '../view/heroes.js';
/** Where the painter stands: turn = the hero's turn, at = the eye, to = what it looks at (metres, from his head or from the floor). */
export const VIEW = { bust: { turn: -0.05, fov: 13.5, head: 1, at: [0, 0.12, 3.55], to: [0, -0.03] }, full: { turn: 0.26, fov: 15.2, at: [0, 1.3, 6.9], to: [-0.06, 0.92] } };
const SIZE = { bust: [224, 256], full: [448, 576] }, KEEP = 24, known = new Map(), done = new Map(), queue = []; let R = null, S = null, busy = false, lut = null;
export const setHeroRenderer = (r) => { R = r; if (queue.length && !busy) { busy = true; requestAnimationFrame(work); } };
const gearKey = (g) => (g ? ['weapon', 'offhand', 'helm', 'chest'].map((s) => (g[s] ? [g[s].uid || g[s].s || '', g[s].il, g[s].rar, g[s].up || 0].join('.') : '')).join('|') : '');
export function heroPic(cls, o = {}) { const view = o.view || 'bust', k = `${cls}/${view}/${gearKey(o.gear)}`; known.set(k, { key: k, cls, view, gear: o.gear || null }); if (known.size > 200) known.delete(known.keys().next().value); return `<span class="portrait p-${view} ${o.cls || ''}" data-h="${k.replace(/"/g, '')}"></span>`; }
export function fillHero(e) {
  if (e.firstChild) return; const k = e.dataset.h, have = done.get(k); const c = document.createElement('canvas'); e.append(c); if (have) { done.delete(k); done.set(k, have); put(c, have); return; }
  const job = queue.find((j) => j.key === k); if (job) { job.wait.push(c); return; } const w = known.get(k); if (!w) return; queue.push({ ...w, wait: [c] }); if (!busy && R) { busy = true; requestAnimationFrame(work); }
}
const put = (c, pic) => { c.width = pic.width; c.height = pic.height; c.getContext('2d').drawImage(pic, 0, 0); };
/** Half floats straight to screen colours: a filmic curve, worked out once for all 65536 of them. */
function table() { lut = new Uint8ClampedArray(65536); for (let i = 0; i < 65536; i++) { const s = i & 0x8000, e = (i >> 10) & 31, f = i & 1023; let v = s ? 0 : e === 0 ? f / 16777216 : e === 31 ? 65504 : Math.pow(2, e - 15) * (1 + f / 1024); v *= 1.12; v = (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14); v = Math.max(0, Math.min(1, v)); lut[i] = 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055); } }
const half = (i) => { const e = (i >> 10) & 31, f = i & 1023; return i & 0x8000 ? 0 : e === 0 ? f / 16777216 : Math.pow(2, e - 15) * (1 + f / 1024); };
const next = () => new Promise((r) => requestAnimationFrame(r));
async function work() {
  const J = queue[0]; if (!J || !R) { busy = false; return; }
  try {
    if (!S) { const sc = new THREE.Scene(), key = new THREE.DirectionalLight('#ffd9a8', 3.6), cold = new THREE.DirectionalLight('#7fa4e8', 2.6), low = new THREE.DirectionalLight('#ff9a4a', 0.7); key.position.set(-3, 4, 4.5); cold.position.set(4, 3, -3); low.position.set(2, -1, 3); sc.add(new THREE.HemisphereLight('#8590aa', '#2a1f1a', 1.5), key, cold, low); S = { sc, cam: new THREE.PerspectiveCamera(20, 1, 0.1, 30), rt: {}, seen: new Set(), kept: [] }; table(); }
    const [W, H] = SIZE[J.view], rt = (S.rt[J.view] ||= new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4, depthBuffer: true })), h = createHero(J.cls); h.time = 2; if (J.gear) h.setGear(J.gear); await next();
    for (let i = 0; i < 40; i++) h.update(1 / 30, { moving: 0, moveA: 0, run: 0, act: null, time: i / 30, buffs: {} });
    const cam = S.cam, v = new THREE.Vector3(); h.root.rotation.y = VIEW[J.view].turn; S.sc.add(h.root); h.root.updateMatrixWorld(true); const V = VIEW[J.view]; cam.aspect = W / H; cam.fov = V.fov; if (V.head) (h.rig.bones.Head || h.rig.bones.neck_01).getWorldPosition(v); else v.set(0, 0, 0); cam.position.set(v.x + V.at[0], v.y + V.at[1], v.z + V.at[2]); cam.lookAt(v.x + V.to[0], v.y + V.to[1], v.z); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    const shoot = () => { const old = { rt: R.getRenderTarget(), au: R.shadowMap.autoUpdate, ac: R.autoClear, col: R.getClearColor(new THREE.Color()), al: R.getClearAlpha(), sc: R.getScissorTest(), chk: R.debug.checkShaderErrors };
    R.setRenderTarget(rt); R.shadowMap.autoUpdate = false; R.autoClear = true; R.setScissorTest(false); R.setClearColor(0x000000, 0); R.debug.checkShaderErrors = false; R.clear(); R.render(S.sc, cam); R.debug.checkShaderErrors = old.chk; R.setRenderTarget(old.rt); R.shadowMap.autoUpdate = old.au; R.autoClear = old.ac; R.setClearColor(old.col, old.al); R.setScissorTest(old.sc); };
    // Never a stutter in a fight: the card gets its paints ready in the background, then one piece a frame, and only then the picture. The last heroes stay in hand, so their paints are not mixed twice.
    { const was = R.getRenderTarget(); R.setRenderTarget(rt); const p = shadersReady(R, S.sc, cam); R.setRenderTarget(was); S.sc.remove(h.root); await p; await next(); S.sc.add(h.root); const l = [], tex = new Set(); h.root.traverse((o) => { if (o.isMesh && o.visible) { l.push(o); for (const q of [o.material].flat()) for (const v of [...Object.values(q), ...Object.values(q.userData?.u || {}).map((e) => e?.value)]) if (v?.isTexture && (v.image || v.isDataArrayTexture) && !S.seen.has(v)) tex.add(v); } }); for (const v of tex) { S.seen.add(v); R.initTexture(v); await next(); } for (const m of l) { const mats = [m.material].flat(); if (mats.every((q) => S.seen.has(q.customProgramCacheKey?.() + J.cls))) continue; for (const q of mats) S.seen.add(q.customProgramCacheKey?.() + J.cls); for (const o of l) o.layers.set(o === m ? 0 : 9); S.sc.add(h.root); shoot(); S.sc.remove(h.root); await next(); } for (const o of l) o.layers.set(0); S.sc.add(h.root); }
    shoot(); S.sc.remove(h.root); await next();
    const buf = new Uint16Array(W * H * 4); if (R.readRenderTargetPixelsAsync) await R.readRenderTargetPixelsAsync(rt, 0, 0, W, H, buf); else R.readRenderTargetPixels(rt, 0, 0, W, H, buf); S.kept.push(h); if (S.kept.length > 4) S.kept.shift().dispose();
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W; c.height = H; const D = x.createImageData(W, H), d = D.data; for (let y = 0; y < H; y++) for (let i = (H - 1 - y) * W * 4, o = y * W * 4, n = 0; n < W; n++, i += 4, o += 4) { const a = half(buf[i + 3]); if (a <= 0.004) continue; const A = Math.min(1, a); d[o + 3] = A * 255; if (A > 0.99) { d[o] = lut[buf[i]]; d[o + 1] = lut[buf[i + 1]]; d[o + 2] = lut[buf[i + 2]]; } else for (let q = 0; q < 3; q++) d[o + q] = lut[THREE.DataUtils.toHalfFloat(Math.min(60000, half(buf[i + q]) / A))]; }
    x.putImageData(D, 0, 0); done.set(J.key, c); if (done.size > KEEP) done.delete(done.keys().next().value); for (const w of J.wait) put(w, c);
  } catch (e) { console.warn('hero picture: ' + e.message); }
  queue.shift(); requestAnimationFrame(work);
}
