// Everything that shines: the shadow light that walks with the hero, a fixed handful of real torch lights that hop to the nearest
// torches, and the flames. The number of lights never changes while playing (a change would make the PC stutter).
import * as THREE from '../../../lib/three.module.min.js';
import { TORCH_REACH } from './stone.js';

/** The mood of each theme: key = the light that walks with the hero (colour, strength), sky/ground = soft fill, fog = where the dark begins, pool = bright circle around the hero and how dark it is outside. */
export const MOOD = {
  crypt: { shaft: '#a8c0e8', key: '#c4d2ea', keyI: 2.4, sky: '#5f7698', ground: '#2a2420', fill: 0.85, fog: '#05070b', near: 21, far: 40, pool: [5.5, 17], out: 0.2, torch: '#ff8a3a', bake: 1.25, wet: 0.9, dir: [-6.5, 12, 4.2] },
  hell: { key: '#dcd6da', keyI: 2.6, sky: '#6a626c', ground: '#5a2410', fill: 1.0, ember: '#ff4208', emberK: 1.1, fog: '#0c0403', near: 21, far: 40, pool: [5.5, 17], out: 0.2, torch: '#ff6a22', bake: 1.25, wet: 0.35, dir: [-5.5, 12, 5] },
  abyss: { shaft: '#c8c4e8', key: '#ddd8e6', keyI: 2.4, sky: '#646779', ground: '#2f2832', fill: 0.8, fog: '#06040f', near: 21, far: 42, pool: [6, 18], out: 0.22, torch: '#b08cff', bake: 1.0, wet: 0.7, dir: [5.5, 12, 4.6] },
  blight: { shaft: '#d0d8b0', key: '#e2e6d2', keyI: 2.6, sky: '#7a836f', ground: '#2e2a1c', fill: 0.8, fog: '#060903', near: 20, far: 38, pool: [6, 17], out: 0.24, torch: '#e0c860', bake: 1.0, wet: 1.0, dir: [-6, 12, 4] },
  dread: { shaft: '#b4c0dc', key: '#ccd4e6', keyI: 3.0, sky: '#646a8e', ground: '#3a141c', fill: 1.0, fog: '#050203', near: 20, far: 38, pool: [6, 17], out: 0.24, torch: '#ff3a34', bake: 1.3, wet: 0.8, dir: [-7.5, 11, 3] },
  town: { key: '#b8c6e4', keyI: 3.2, sky: '#62749c', ground: '#3a3028', fill: 1.15, fog: '#141a28', near: 24, far: 62, pool: [40, 80], out: 0.8, torch: '#ffa048', bake: 1.35, wet: 0.6, dir: [-8, 11, 3] },
};

const FLAME_V = `attribute vec4 seat; attribute vec2 look; uniform sampler2D uSee; uniform vec2 uSeeK; uniform float uTime; varying vec2 vP; varying float vS,vK; varying float vD,vB;
void main(){ vP=position.xy; vS=fract(seat.w); vec4 sv=texture2D(uSee,seat.xz*uSeeK); vK=look.y*smoothstep(.2,.9,sv.g)*(seat.w>5.?1.-smoothstep(.06,.3,sv.b):1.); vB=smoothstep(.95,1.5,look.x); vec3 c=(modelMatrix*vec4(seat.xyz,1.)).xyz; float s=look.x; vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), u=normalize(vec3(0.,1.,0.)+.55*vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])), f=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
float y=position.y, t=uTime*7.+vS*40.; c+=r*((position.x*.62+(sin(t+y*4.)*.09+sin(t*1.7+y*7.)*.05)*y)*s)+u*(y*s*(1.05+.16*sin(t*1.3)))+f*.12*s; vec4 m=viewMatrix*vec4(c,1.); vD=-m.z; gl_Position=projectionMatrix*m; }`;
const FLAME_F = `uniform float uTime,uFogN,uFogF; uniform vec3 uCore,uMid,uTip; varying vec2 vP; varying float vS,vK,vD,vB;
float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){ if(vK<.01)discard; vec2 p=vP; float t=uTime*2.6+vS*17.; float w=(1.-p.y)*sqrt(clamp(p.y*5.+.12,0.,1.)); float q=n(vec2(p.x*3.2+vS*9.,p.y*3.4-t))*.62+n(vec2(p.x*7.,p.y*7.-t*1.9))*.38; float d=w*.98-abs(p.x)*1.15-(q-.38)*(.35+.75*p.y); float e=n(vec2(p.x*15.,p.y*13.-t*2.6)); d-=vB*(e-.42)*.3*(.3+p.y);
if(d<.02)discard; vec3 c=d>.34?uCore:d>.15?uMid:uTip; vec3 b=mix(uTip*.45,uMid,smoothstep(.0,.24,d)); b=mix(b,uCore,smoothstep(.26,.75,d)*(1.-.55*p.y)); c=mix(c,b*(.82+.36*e),vB); c*=mix(1.,.0,smoothstep(uFogN,uFogF,vD)); gl_FragColor=vec4(c*vK,1.);
#include <colorspace_fragment>
}`;
/** Sharp little flames, all in one draw. list: [[x,y,z,size], ...]. set(i,k) dims one (0 = out). */
export function makeFlames(list, U, color, mood) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); const n = Math.max(1, list.length), seat = new Float32Array(n * 4), look = new Float32Array(n * 2);
  list.forEach(([x, y, z, s, hung], i) => { seat.set([x, y, z, Math.abs(Math.sin(x * 12.9 + z * 78.2 + i) * 43758.5) % 1 + (hung ? 10 : 0)], i * 4); look.set([s, 1], i * 2); }); g.setAttribute('seat', new THREE.InstancedBufferAttribute(seat, 4)); const L = new THREE.InstancedBufferAttribute(look, 2); L.setUsage(THREE.DynamicDrawUsage); g.setAttribute('look', L); g.instanceCount = list.length;
  const c = new THREE.Color(color), mid = c.clone(), core = c.clone().lerp(new THREE.Color('#fff2cc'), 0.72), tip = c.clone().multiplyScalar(0.6); tip.g *= 0.55; mid.multiplyScalar(1.05);
  const m = new THREE.ShaderMaterial({ uniforms: { uSee: U.uSee, uSeeK: U.uSeeK, uTime: U.uTime, uCore: { value: core }, uMid: { value: mid }, uTip: { value: tip }, uFogN: { value: mood.near }, uFogF: { value: mood.far } }, vertexShader: FLAME_V, fragmentShader: FLAME_F, side: THREE.DoubleSide }), mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'flames';
  return { mesh, set(i, k, size) { if (size !== undefined) look[i * 2] = size; look[i * 2 + 1] = k; L.needsUpdate = true; } };
}

/** A blast of fire along +x of a trap (list: {x,y,z,a,w}): one tongue that always turns its flat side to the camera, tearing at its edges, and its light on the floor. set(i, power 0..1, how far it has got 0..1). */
export function makeJets(list, U, color) {
  const n = list.length, pos = [], kind = [], g = new THREE.InstancedBufferGeometry(); for (let i = 0; i < 12; i++) for (const [a, b] of [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]]) { pos.push((i + a) / 12, b, 0); kind.push(0); } for (const [a, b] of [[0, -1], [1, 1], [1, -1], [0, -1], [0, 1], [1, 1]]) { pos.push(a, b, 0); kind.push(1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('floor', new THREE.Float32BufferAttribute(kind, 1)); const seat = new Float32Array(n * 4), dir = new Float32Array(n * 3), pw = new Float32Array(n * 2); list.forEach((t, i) => { seat.set([t.x, t.y, t.z, i * 3.7], i * 4); dir.set([Math.cos(t.a), -Math.sin(t.a), t.w], i * 3); });
  g.setAttribute('seat', new THREE.InstancedBufferAttribute(seat, 4)); g.setAttribute('dir', new THREE.InstancedBufferAttribute(dir, 3)); const P = new THREE.InstancedBufferAttribute(pw, 2); P.setUsage(THREE.DynamicDrawUsage); g.setAttribute('pw', P); g.instanceCount = n;
  const c = new THREE.Color(color), core = c.clone().lerp(new THREE.Color('#fff4d2'), 0.8), tip = c.clone().multiplyScalar(0.55); tip.g *= 0.45;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uSee: U.uSee, uSeeK: U.uSeeK, uTime: U.uTime, uCore: { value: core }, uMid: { value: c }, uTip: { value: tip } },
    vertexShader: `attribute vec4 seat; attribute vec3 dir; attribute vec2 pw; attribute float floor; uniform sampler2D uSee; uniform vec2 uSeeK; varying vec4 vQ; varying vec2 vP; varying float vS;
void main(){ vec3 ax=vec3(dir.x,0.,dir.y), p=seat.xyz; float u=position.x*pw.y, w=dir.z; vQ=vec4(position.x,position.y,floor,seat.w); vP=pw; vS=smoothstep(.4,1.,texture2D(uSee,(seat.xz+ax.xz*.6)*uSeeK).g);
 if(floor>.5){ p=vec3(seat.x,.05,seat.z)+ax*(position.x*(w+1.2)-.4)+vec3(-ax.z,0.,ax.x)*position.y*1.7; } else { p+=ax*u*w; p.y+=u*u*.25-u*.12; vec3 s=normalize(cross(ax,cameraPosition-p)); p+=s*position.y*(.16+.95*pow(u,.7))*step(.001,pw.x); }
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform float uTime; uniform vec3 uCore,uMid,uTip; varying vec4 vQ; varying vec2 vP; varying float vS;
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void main(){ if(vP.x*vS<.02) discard; float u=vQ.x,v=vQ.y;
 if(vQ.z>.5){ float g=(1.-v*v); g*=g*g*smoothstep(0.,.3,u)*smoothstep(1.,.4,u)*vP.x*vP.y*(.85+.15*sin(uTime*31.)); gl_FragColor=vec4(uMid*g*.34*vS,0.); }
 else { float t=uTime*6.5; vec2 q=vec2(u*2.6-t,v*1.7+vQ.w); q.y+=(n2(q*.8+5.)-.5)*1.1; float f=n2(q)*.5+n2(q*2.1+vec2(-t*.7,3.))*.32+n2(q*4.7+vec2(-t*1.3,7.))*.18; float body=1.-abs(v)*(.9+.35*u)-smoothstep(.55,1.05,u+f*.25)*.9+(f-.52)*(.9+2.1*u); body*=vP.x; body=min(body,body*1.4);
  if(body<.1) discard; float a=smoothstep(.1,.16,body); vec3 c=mix(uTip,uMid,smoothstep(.12,.42,body)); c=mix(c,uCore,smoothstep(.62,1.,body+(.3-u)*.55)); gl_FragColor=vec4(c*1.15*a,a*.94)*vS; }
 #include <colorspace_fragment>
}` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.name = 'jets'; o.renderOrder = 3; return { mesh: o, set(i, k, far) { pw[i * 2] = k; pw[i * 2 + 1] = far; P.needsUpdate = true; } };
}

/** What hangs in the air around the hero: dust, embers, spores, ash. One draw, all movement in the shader. kind: [colour, rise per second, sway, size, share that glows] */
const AIR = { crypt: ['#8fa0b8', 0.02, 0.25, 0.028, 0.35], hell: ['#ff7a28', 0.75, 0.5, 0.034, 1], abyss: ['#b49cff', 0.16, 0.35, 0.034, 0.8], blight: ['#c4d060', 0.07, 0.6, 0.04, 0.7], dread: ['#a89aa0', -0.28, 0.4, 0.034, 0.4], town: ['#9aa8c0', 0.03, 0.5, 0.026, 0.3] };
export function makeAir(theme, U, quality) {
  const a = AIR[theme] || AIR.crypt, n = [50, 110, 170][quality], g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { p.set([Math.random(), Math.random(), Math.random()], i * 3); s[i] = Math.random(); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uSee: U.uSee, uSeeK: U.uSeeK, uTime: U.uTime, uHero: U.uHero, uL0: U.uL0, uGrid: U.uGrid, uC: { value: new THREE.Color(a[0]) }, uK: { value: new THREE.Vector4(a[1], a[2], a[3], a[4]) }, uPx: { value: 900 } },
    vertexShader: `attribute float seed; uniform float uTime,uPx; uniform vec3 uHero,uC; uniform vec4 uK; uniform sampler2D uL0,uSee; uniform vec2 uGrid,uSeeK; varying vec3 vC;
void main(){ vec3 B=vec3(26.,5.,20.), p=position*B; float t=uTime*(.6+.8*seed); p.y+=uK.x*t; p.x+=sin(t*.7+seed*40.)*uK.y+t*.06; p.z+=cos(t*.5+seed*70.)*uK.y; vec3 c=vec3(uHero.x,2.5,uHero.z-1.); p=mod(p-c+B*.5,B)-B*.5+c; vec3 e=abs(p-c)/(B*.5); float f=(1.-smoothstep(.7,1.,e.x))*(1.-smoothstep(.7,1.,e.y))*(1.-smoothstep(.7,1.,e.z)); vec3 l=texture2D(uL0,p.xz*uGrid).rgb; vC=(uC*(uK.w*(.35+.65*sin(t*2.3+seed*90.)))*.6+uC*l*1.6+l*.5)*f*smoothstep(.4,1.,texture2D(uSee,p.xz*uSeeK).g); vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=max(1.5,uPx*uK.z*(.6+.8*seed)*projectionMatrix[1][1]/-m.z); }`,
    fragmentShader: 'varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(max(vC,0.)*smoothstep(.5,.1,d),1.);\n#include <colorspace_fragment>\n}' });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.name = 'air'; o.onBeforeRender = (r) => { m.uniforms.uPx.value = r.domElement.height / 2; }; return o;
}
/** Cold light falling through a hole in the roof: soft slanted sheets, one draw for all. list: [[x,z,width], ...] */
export function makeShafts(list, U, color, dir) {   // unseen rooms keep theirs to themselves
  const p = [], q = [], H = 7.5, sx = dir[0] / dir[1] * 0.4, sz = dir[2] / dir[1] * 0.4; for (const [x, z, w] of list) for (let k = 0; k < 3; k++) { const a = k * 1.05 + x, ux = Math.cos(a) * w, uz = Math.sin(a) * w, P = (s, y, e) => { p.push(x + ux * s * (1 - y * 0.03) + sx * y, y, z + uz * s * (1 - y * 0.03) + sz * y); q.push(s * 0.5 + 0.5, e, x * 0.37 + k); }; P(-1, 0, 0); P(1, 0, 0); P(1, H, 1); P(-1, 0, 0); P(1, H, 1); P(-1, H, 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(q, 3)); g.computeBoundingSphere();
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uSee: U.uSee, uSeeK: U.uSeeK, uTime: U.uTime, uC: { value: new THREE.Color(color).multiplyScalar(0.05) } }, vertexShader: 'attribute vec3 q; uniform sampler2D uSee; uniform vec2 uSeeK; varying float vF; varying vec3 vQ; void main(){vQ=q;vF=smoothstep(.3,1.,texture2D(uSee,position.xz*uSeeK).g);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float uTime; uniform vec3 uC; varying float vF; varying vec3 vQ; void main(){ float x=vQ.x*2.-1., e=(1.-x*x); float s=.55+.25*sin(vQ.x*19.+vQ.z*9.+uTime*.11)+.2*sin(vQ.x*41.-uTime*.17+vQ.z); gl_FragColor=vec4(uC*e*e*s*smoothstep(0.,.12,vQ.y)*smoothstep(1.,.35,vQ.y)*vF,1.);\n#include <colorspace_fragment>\n}' });
  const o = new THREE.Mesh(g, m); o.name = 'shafts'; return o;
}

/** The shadow light. It moves in whole shadow-map steps so shadow edges stand still while you walk. */
export function makeSun(mood, quality) {
  const s = new THREE.DirectionalLight(mood.key, mood.keyI), size = quality === 0 ? 1024 : 2048, half = quality === 0 ? 13 : 16; s.castShadow = true; s.shadow.mapSize.set(size, size); const cam = s.shadow.camera; cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half; cam.near = 1; cam.far = 44; s.shadow.bias = -0.0006; s.shadow.normalBias = 0.035; s.shadow.radius = quality === 2 ? 2 : 1;
  const d = new THREE.Vector3(...mood.dir).normalize(), r = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), d).normalize(), u = new THREE.Vector3().crossVectors(d, r), step = (half * 2) / size, p = new THREE.Vector3();
  return { light: s, follow(x, z) { p.set(x, 0, z - 1.5); const a = p.dot(r), b = p.dot(u); p.addScaledVector(r, Math.round(a / step) * step - a).addScaledVector(u, Math.round(b / step) * step - b); s.target.position.copy(p); s.position.copy(p).addScaledVector(d, 24); } };
}

/** n real lights for the actors (the level itself has its torch light baked). A light fades out before it hops to another torch, so nothing pops. */
export function makeTorchLights(group, spots, color, n) {
  const lights = []; for (let i = 0; i < n; i++) { const l = new THREE.PointLight(color, 0, TORCH_REACH, 1.5); l.position.set(0, -50, 0); group.add(l); lights.push({ l, at: -1, k: 0, base: 0 }); } const near = [];
  return { update(dt, time, hx, hz) {
    near.length = 0; for (let i = 0; i < spots.length; i++) { const s = spots[i], d = (s.x - hx) ** 2 + (s.z - hz - 0) ** 2; if (d > 17 * 17) continue; let j = near.length; while (j > 0 && near[j - 1].d > d) j--; if (j < n) { near.splice(j, 0, { i, d }); if (near.length > n) near.pop(); } }
    for (const q of lights) { const keep = near.some((a) => a.i === q.at); q.k += ((keep ? 1 : 0) - q.k) * Math.min(1, dt * (keep ? 7 : 11)); if (!keep && q.k < 0.03) { q.at = -1; q.k = 0; } }
    for (const a of near) if (!lights.some((q) => q.at === a.i)) { const f = lights.find((q) => q.at < 0); if (!f) break; const s = spots[a.i]; f.at = a.i; f.l.position.set(s.x, s.y, s.z); f.base = s.p; if (s.c) f.l.color.set(s.c); else f.l.color.set(color); }
    for (const q of lights) q.l.intensity = q.at < 0 ? 0 : q.k * q.base * (1 + 0.07 * Math.sin(time * 9 + q.at * 2.1) + 0.05 * Math.sin(time * 17.3 + q.at)); } };
}
