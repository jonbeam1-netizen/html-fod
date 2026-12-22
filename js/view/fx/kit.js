// Sculpted and painted pieces for the effects (assets/fx/fxkit, made by tools/blender-fx/fxkit.py): the risen dead, stones, the falling star, coins, arrows, bones.
// Also the ghosts of real things: a sword or a shield of the game shown as cold light (the Knight's moves). One picture for all pieces, one draw call per kind of piece in sight.
import * as THREE from '../../../lib/three.module.min.js';
import { Layer, shader, U } from './layers.js';
import { hasModel, getModel } from '../model.js';

const DIR = new URL('../../../assets/fx/', import.meta.url);
async function load(name) {
  const u = (s) => new URL(name + s, DIR).href, pic = async (url, srgb) => { const t = await new THREE.TextureLoader().loadAsync(url); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; return t; };
  const [js, buf, col, orm] = await Promise.all([fetch(u('.json')).then((r) => { if (!r.ok) throw new Error('no ' + name); return r.json(); }), fetch(u('.bin')).then((r) => r.arrayBuffer()), pic(u('_col.webp'), true), pic(u('_orm.webp'))]);
  const L = js.layout, at = (k, T) => new T(buf, L[k][0], L[k][1]), q = at('position', Uint16Array), nr = at('normal', Int8Array), uv = at('uv', Uint16Array), ix = at('index', js.verts > 65535 ? Uint32Array : Uint16Array), [lo, hi] = js.box, geo = {};
  for (const n in js.parts) {
    const { i: [i0, ic], v: [v0, vc] } = js.parts[n], o = js.at[n], g = new THREE.BufferGeometry(), p = new Float32Array(vc * 3), N = new Float32Array(vc * 3), t = new Float32Array(vc * 2), I = new Uint16Array(ic);
    for (let i = 0; i < vc; i++) { for (let k = 0; k < 3; k++) { p[i * 3 + k] = lo[k] + q[(v0 + i) * 3 + k] / 65535 * (hi[k] - lo[k]) - o[k]; N[i * 3 + k] = nr[(v0 + i) * 3 + k] / 127; } t[i * 2] = uv[(v0 + i) * 2] / 65535; t[i * 2 + 1] = uv[(v0 + i) * 2 + 1] / 65535; } for (let i = 0; i < ic; i++) I[i] = ix[i0 + i] - v0;
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(t, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); geo[n] = g;
  }
  return { geo, col, orm };
}
/** The pieces, or null when the files are missing (then the plain built shapes are used). */
export const kit = await load('fxkit').catch((e) => { console.warn('effects kit: ' + e.message); return null; });

const PLACE = `attribute vec4 aX,aY,aZ,aC,aE; varying vec3 vN,vV,vO; varying vec2 vU; flat varying vec4 vC,vE;
void main(){ vec4 q=vec4(position,1.); vec3 p=vec3(dot(aX,q),dot(aY,q),dot(aZ,q)); vec3 a=vec3(aX.x,aY.x,aZ.x),b=vec3(aX.y,aY.y,aZ.y),c=vec3(aX.z,aY.z,aZ.z);
 vN=a*normal.x/max(dot(a,a),1e-8)+b*normal.y/max(dot(b,b),1e-8)+c*normal.z/max(dot(c,c),1e-8); vV=cameraPosition-p; vO=position; vU=uv; vC=aC; vE=aE; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
const ATTR = { aX: 4, aY: 4, aZ: 4, aC: 4, aE: 4 };
const SOLID = `uniform sampler2D uN,uCol,uOrm; uniform vec3 uKey,uSky; varying vec3 vN,vV,vO; varying vec2 vU; flat varying vec4 vC,vE;
void main(){ if(vC.a<.995){ float d=texture2D(uN,vO.xy*.7+vO.zx*.61).r*.6+texture2D(uN,vO.zy*1.9).a*.4; if(d>vC.a*1.05-.02)discard; }
 vec3 n=normalize(vN),v=normalize(vV); vec3 k=PAINT*vC.rgb; float gl=smoothstep(.10,.50,texture2D(uOrm,vU).r);
 float l=max(0.,dot(n,vec3(.36,.8,.48))),rim=pow(1.-max(0.,dot(n,v)),2.6)*smoothstep(-.5,.6,n.y);
 vec3 c=k*(uSky*(.65+.35*n.y)+uKey*l)+vE.rgb*vE.a*rim*(.35+2.2*dot(k,vec3(.33))); c=mix(c,vE.rgb*1.7+max(0.,vE.a-1.)*.6,gl*min(1.,vE.a*1.4)*(1.-.55*smoothstep(.9,.2,texture2D(uCol,vU).g)));
 gl_FragColor=vec4(c,1.);`;
const S = 20;
/** All painted pieces on one strip of numbers (sent to the graphics card once per piece in sight). Pieces with a light of their own.
 *  list: {name: most at once}; packs: {name of the draw: [pieces that share it]} for small ones, so that a mixed lot of stones and bones is one draw call.
 *  Per copy: placement (3 x 4), tint + how much is there (1 whole, 0 crumbled away), colour of its glow and of the light on its rim + how strong. */
export class PieceSet {
  constructor(list, packs = {}) {
    let tot = 0; this.L = {}; this.draws = []; const where = {}; for (const d in packs) for (const n of packs[d]) where[n] = d;
    const groups = {}; for (const n in list) (groups[where[n] || n] ||= []).push(n); for (const d in groups) { const cap = groups[d].reduce((a, n) => a + list[n], 0); groups[d].cap = Math.min(cap, 420); tot += groups[d].cap; }
    const ib = this.ib = new THREE.InstancedInterleavedBuffer(new Float32Array(tot * S), S); ib.setUsage(THREE.DynamicDrawUsage); const D = this.D = ib.array; let base = 0;
    const m = this.mat = shader(PLACE, SOLID.replace('PAINT', 'texture2D(uCol,vU).rgb'), { transparent: false, depthWrite: true, side: THREE.FrontSide, uniforms: { ...U, uCol: { value: kit.col }, uOrm: { value: kit.orm }, uKey: LIGHT.key, uSky: LIGHT.sky } }); this.many = shader(PLACE.replace('attribute vec4 aX', 'attribute float aK; attribute vec4 aX').replace('gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);', 'float w=floor(aE.w*.01+.001); vE.w=aE.w-w*100.; gl_Position=abs(aK-w)<.5?projectionMatrix*viewMatrix*vec4(p,1.):vec4(2.,2.,2.,1.);'), SOLID.replace('PAINT', 'mix(texture2D(uCol,vU).rgb,texture2D(uCol,vU,3.).rgb,.62)') /* small stones: the pits half smoothed away, or they flicker */, { transparent: false, depthWrite: true, side: THREE.FrontSide, uniforms: m.uniforms });
    for (const d in groups) {
      const names = groups[d], cap = names.cap, g = new THREE.InstancedBufferGeometry(), src = names.length > 1 ? join(names.map((n) => kit.geo[n])) : kit.geo[names[0]]; g.setIndex(src.index); for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); ['aX', 'aY', 'aZ', 'aC', 'aE'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(ib, 4, base * S + i * 4))); g.instanceCount = 0;
      const mesh = new THREE.Mesh(g, names.length > 1 ? this.many : m); mesh.frustumCulled = false; mesh.visible = false; const dr = { g, mesh, base, cap, n: 0, range: { start: base * S, count: 0 } }; this.draws.push(dr); names.forEach((n, i) => { this.L[n] = { d: dr, k: i * 100 }; }); base += cap;
    }
  }
  put(name, x, y, z, rx, ry, rz, s, sy, c, there, e, k) {
    const l = this.L[name], d = l.d; if (d.n >= d.cap) return; const o = (d.base + d.n++) * S, D = this.D, cx = Math.cos(rx), s1 = Math.sin(rx), cy = Math.cos(ry), s2 = Math.sin(ry), cz = Math.cos(rz), s3 = Math.sin(rz);
    D[o] = (cy * cz + s2 * s1 * s3) * s; D[o + 1] = (s2 * s1 * cz - cy * s3) * sy; D[o + 2] = s2 * cx * s; D[o + 3] = x; D[o + 4] = cx * s3 * s; D[o + 5] = cx * cz * sy; D[o + 6] = -s1 * s; D[o + 7] = y; D[o + 8] = (cy * s1 * s3 - s2 * cz) * s; D[o + 9] = (cy * s1 * cz + s2 * s3) * sy; D[o + 10] = cy * cx * s; D[o + 11] = z;
    D[o + 12] = c[0]; D[o + 13] = c[1]; D[o + 14] = c[2]; D[o + 15] = there; D[o + 16] = e[0]; D[o + 17] = e[1]; D[o + 18] = e[2]; D[o + 19] = k + l.k;
  }
  begin() { for (const d of this.draws) d.n = 0; }
  end() { const R = this.ib.updateRanges; R.length = 0; for (const d of this.draws) { d.g.instanceCount = d.n; d.mesh.visible = d.n > 0; if (d.n) { d.range.count = d.n * S; R.push(d.range); } } if (R.length) this.ib.needsUpdate = true; }
  dispose() { for (const d of this.draws) { d.g.dispose(); d.mesh.removeFromParent(); } this.mat.dispose(); this.many.dispose(); }
}
function join(list) { let v = 0, n = 0; for (const g of list) { v += g.attributes.position.count; n += g.index.count; } const g = new THREE.BufferGeometry(), p = new Float32Array(v * 3), nr = new Float32Array(v * 3), uv = new Float32Array(v * 2), K = new Float32Array(v), I = new Uint16Array(n); let a = 0, b = 0; list.forEach((q, i) => { const c = q.attributes.position.count, x = q.index.array; p.set(q.attributes.position.array, a * 3); nr.set(q.attributes.normal.array, a * 3); uv.set(q.attributes.uv.array, a * 2); K.fill(i, a, a + c); for (let j = 0; j < x.length; j++) I[b + j] = x[j] + a; a += c; b += x.length; }); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aK', new THREE.BufferAttribute(K, 1)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g; }
/** Light on the pieces, shared: warm from above, the room's own colour from everywhere. */
export const LIGHT = { key: { value: new THREE.Color(1.15, 1.02, 0.86) }, sky: { value: new THREE.Color(0.34, 0.38, 0.48) } };

/** A real model of the game (sword, shield) as cold light: one sees the painted metal in it, its edges catch the light. aC: colour + how much is there, aE.x: heat 0..1 (just made, just hit). */
export function ghostModel(name, cap, order = 4) {
  if (!hasModel(name)) return null; const M = getModel(name), g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, M.geometry.attributes[k]); g.setIndex(M.geometry.index);
  const m = shader(PLACE, `uniform sampler2D uN,uCol; uniform float uTime; varying vec3 vN,vV,vO; varying vec2 vU; flat varying vec4 vC,vE;
void main(){ vec3 n=normalize(vN),v=normalize(vV); vec3 k=texture2D(uCol,vU).rgb; float lu=pow(dot(k,vec3(.3,.55,.15)),.6); vec4 t=texture2D(uN,vO.xy*.55+vec2(0.,-uTime*.11)); float d=t.r*.6+texture2D(uN,vO.yz*1.7).a*.4; if(d>vC.a*1.08-.02)discard; float brk=smoothstep(.10,0.,vC.a*1.08-.02-d)*step(vC.a,.97);
 float rim=pow(1.-abs(dot(n,v)),2.1),l=max(0.,dot(n,vec3(.36,.8,.48))); vec3 C=vC.rgb,hot=mix(C,vec3(1.),.72); float e=lu*(.45+.75*l)+t.b*.10;
 vec3 c=mix(C*C*.22,C*.95,smoothstep(.05,.62,e)); c=mix(c,hot,smoothstep(.60,.92,e)*.9); c=mix(c,hot,clamp(rim*1.05,0.,1.)); c=mix(c,hot,clamp(vE.x*(.35+.65*lu)+brk,0.,1.));
 gl_FragColor=vec4(c,clamp(.50+.38*smoothstep(.1,.7,e)+.5*rim+vE.x*.4+brk,0.,1.));`, { transparent: true, depthWrite: true, side: THREE.FrontSide, uniforms: { ...U, uCol: { value: M.textures.col } } });
  return new Layer(g, m, ATTR, cap, order);
}
/** The second row of numbers of a piece just placed with putSolid (which gives its number back). */
export function extra(L, i, r, g, b, k) { if (i < 0) return; const o = i * 4, E = L.aE; E[o] = r; E[o + 1] = g; E[o + 2] = b; E[o + 3] = k; }
