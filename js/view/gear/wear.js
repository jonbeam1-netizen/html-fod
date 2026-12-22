// The hero's own sculpted armour takes on the look of what he wears: its steel rusts, blackens, is folded and gilded like the loot (same table, same draw call).
// Works on every body made by model.js; the stand-ins only get a light tint (heroes.js).
import * as THREE from '../../../lib/three.module.min.js';
import { rowTexture, patterns, clock } from './shader.js';
const HEAD = /^(Head|hair|plume|horn|jaw|hood)/i, done = new WeakMap();
/** 1 = belongs to the helm, 2 = to the chest piece. */
function zones(mesh) { const g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight; let a = done.get(si); if (!a) { const h = mesh.skeleton.bones.map((b) => HEAD.test(b.name)), z = new Uint8Array(si.count); for (let i = 0; i < si.count; i++) { let m = -1, k = 0; for (let j = 0; j < 4; j++) { const w = sw.getComponent(i, j); if (w > m) { m = w; k = si.getComponent(i, j); } } z[i] = h[k] ? 1 : 2; } a = new THREE.BufferAttribute(z, 1); done.set(si, a); } if (!g.attributes.aZone) g.setAttribute('aZone', a); }
const HEADER = `
uniform highp sampler2D uRow; uniform sampler2D uPat; uniform vec2 uWear; uniform float uT; varying float vZone; vec3 wEmit=vec3(0.);
vec4 wQ(int i,float r){ return texelFetch(uRow,ivec2(i,int(r+.5)),0); } vec3 wRamp(int i,float r,float v){ vec3 a=wQ(i,r).rgb,b=wQ(i+1,r).rgb,c=wQ(i+2,r).rgb; return v<.5?mix(a,b,v*2.):mix(b,c,v*2.-1.); }`;
const body = (orm) => `diffuseColor.rgb*=uTint;
float wr=vZone>1.5?uWear.y:uWear.x; if(wr>-.5){ vec3 om=texture2D(${orm},vMapUv).rgb, c0=diffuseColor.rgb; float mt=smoothstep(.25,.6,om.b), V=clamp(pow(lu,.42)*1.02-.06,0.,1.); vec4 q0=wQ(50,wr),q1=wQ(51,wr);
  vec2 pu=vec2(vOP.y,vOP.z+vOP.x*.8); vec4 pt=texture2D(uPat,pu*1.7); float gold=smoothstep(.30,.55,(c0.r-c0.b)/(c0.r+.02));
  vec3 m=wRamp(0,wr,V); m=mix(m,wRamp(6,wr,min(1.,V*1.1)),gold); float ru=smoothstep(0.,.30,q1.x*.95-.46+(pt.a-.5)*1.25+(.42-V)*1.1+pt.r*.10)*step(.01,q1.x); m=mix(m,mix(vec3(.030,.014,.009),vec3(.135,.062,.032),V)*(.6+.8*pt.a),ru*.75);
  // watered steel and veins of gold, like the loot he wears. No light of its own: the man stays readable, and his cloth keeps the colour of his calling, so friends are told apart
  vec4 pw=texture2D(uPat,vec2(vOP.y*.9,(vOP.z+vOP.x*.8)*2.3)); m*=1.+q1.z*.03*sin((pw.a*7.+pw.g*.25+vOP.y*3.)*6.2832)*(1.-gold); float vn=smoothstep(.05,.45,pt.g)*step(.001,q0.z)*smoothstep(.02,.14,q0.z*.9-.55+(pt.a-.5)*1.3+.12*sin(vOP.y*5.)); m=mix(m,wRamp(6,wr,min(1.,.30+V*.85)),vn*.8*(1.-gold));
  diffuseColor.rgb=mix(c0,m,mt*.90); }`;
/** Once per body: teach its material to read the table. Returns set(helmRow, chestRow), -1 = as painted. */
export function wearable(rig) {
  const m = rig.mat, first = m.onBeforeCompile, key = m.customProgramCacheKey(), w = new THREE.Vector2(-1, -1), U = { uRow: { value: rowTexture() }, uPat: { value: patterns() }, uWear: { value: w }, uT: clock };
  m.onBeforeCompile = (s, r) => { first(s, r); const mark = 'diffuseColor.rgb*=uTint;', end = 'totalEmissiveRadiance=mix(totalEmissiveRadiance,uFlashCol,uFlash);'; if (!s.fragmentShader.includes(mark) || !s.fragmentShader.includes(end)) { console.warn('gear: this body can not be recoloured'); return; } Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aZone; varying float vZone;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvZone=aZone;'); s.fragmentShader = s.fragmentShader.replace('void main() {', HEADER + '\nvoid main() {').replace(mark, body(s.fragmentShader.includes('uOrm') ? 'uOrm' : 'roughnessMap')).replace(end, 'totalEmissiveRadiance+=wEmit;\n' + end); };
  m.customProgramCacheKey = () => key + '+gear'; m.needsUpdate = true; zones(rig.mesh); return (h, c) => { zones(rig.mesh); w.set(h, c); };
}
