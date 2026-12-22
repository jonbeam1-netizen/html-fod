// The ONE material of all loot. The kit (assets/models/gearkit, made by tools/blender-gear) is painted grey; every colour, every kind of rust, ember, crystal, sap or rune
// and all moving light is decided here from one row of numbers per item (see worlds.js), so new depths need no new files.
import * as THREE from '../../../lib/three.module.min.js';
import { getModel } from '../model.js';
export const ROW = 64, ROWS = 256; // the table of looks: one row per item
/** What a triangle is made of (aK.x). Light is see-through and added on top. */
export const C = { metal: 0, metal2: 1, trim: 2, wrap: 3, bone: 4, gem: 5, paint: 6, light: 7 };
export const clock = { value: 0 }, picture = { value: 0 };
const table = new Float32Array(ROW * ROWS * 4); let tableTex = null, patTex = null;
export function rowTexture() { if (!tableTex) { tableTex = new THREE.DataTexture(table, ROW, ROWS, THREE.RGBAFormat, THREE.FloatType); tableTex.minFilter = tableTex.magFilter = THREE.NearestFilter; tableTex.generateMipmaps = false; tableTex.needsUpdate = true; } return tableTex; }
export function writeRow(i, data) { table.set(data, i * ROW * 4); rowTexture().needsUpdate = true; }

/** Patterns that repeat without a seam: R cracks, G winding veins, B sparks of stars, A soft clouds. */
export function patterns() {
  if (patTex) return patTex; const N = 256, d = new Uint8Array(N * N * 4); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const grid = (n) => { const g = Float32Array.from({ length: n * n }, rnd); return (x, y) => { x *= n; y *= n; const i = Math.floor(x), j = Math.floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const at = (p, q) => g[((q % n + n) % n) * n + ((p % n + n) % n)]; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; }; };
  const n4 = grid(4), n8 = grid(8), n16 = grid(16), n32 = grid(32), v8 = grid(8), v16 = grid(16), M = 7, cell = Array.from({ length: M * M }, () => [rnd(), rnd()]), stars = Array.from({ length: 70 }, () => [rnd() * N, rnd() * N, 0.7 + rnd() * rnd() * 2.6]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, c = n4(u, v) * 0.45 + n8(u, v) * 0.28 + n16(u, v) * 0.17 + n32(u, v) * 0.1, wx = (u + (n8(u, v) - 0.5) * 0.09) * M, wy = (v + (v8(u, v) - 0.5) * 0.09) * M, ix = Math.floor(wx), iy = Math.floor(wy); let a = 9, b = 9;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = cell[((iy + j + M) % M) * M + ((ix + i + M) % M)], e = Math.hypot(ix + i + q[0] - wx, iy + j + q[1] - wy); if (e < a) { b = a; a = e; } else if (e < b) b = e; }
    const cr = Math.max(0, 1 - (b - a) / (0.05 + 0.13 * c)), ve = Math.max(0, 1 - Math.abs(v8(u, v) * 0.65 + v16(u, v) * 0.35 - 0.5) / 0.035), k = (y * N + x) * 4; d[k] = 255 * Math.pow(cr, 0.8); d[k + 1] = 255 * ve; d[k + 3] = 255 * Math.min(1, Math.max(0, (c - 0.5) * 1.9 + 0.5));
  }
  for (const [sx, sy, r] of stars) for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const x = (Math.floor(sx) + i + N) % N, y = (Math.floor(sy) + j + N) % N, e = Math.hypot(i, j), k = (y * N + x) * 4 + 2; d[k] = Math.min(255, d[k] + 255 * Math.exp(-e * e / (r * r) * 2.2)); }
  patTex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); patTex.wrapS = patTex.wrapT = THREE.RepeatWrapping; patTex.magFilter = THREE.LinearFilter; patTex.minFilter = THREE.LinearMipmapLinearFilter; patTex.generateMipmaps = true; patTex.needsUpdate = true; return patTex;
}

const VERT = `attribute vec4 aK; attribute vec4 aF; attribute float aR; uniform float uT,uDraw; varying vec4 vK; varying vec3 vOP; varying float vR;
void gearMove(inout vec3 p){
  if(aF.x>4.5){ float a=uT*aF.z,s=sin(a),c=cos(a); vec2 q=aF.x>5.5?vec2(p.y-aF.w,p.z):vec2(p.x,p.y-aF.w); q=vec2(q.x*c+q.y*s,q.y*c-q.x*s); if(aF.x>5.5) p.yz=q+vec2(aF.w,0.); else p.xy=q+vec2(0.,aF.w); } // a wheel in the plane of the blade (6) or of the shield (5), round the height w
  else if(aF.x>3.5){ float h=clamp(abs(p.y)/.85,0.,1.); h*=h; p.z-=uDraw*.10*h; p.y-=sign(p.y)*uDraw*.05*h; }        // bow limbs give
  else if(aF.x>2.5){ p.z-=uDraw*.46*(1.-abs(aF.y))+uDraw*.10*abs(aF.y); p.y-=sign(aF.y)*uDraw*.05*abs(aF.y); }   // the string
  else if(aF.x>1.5){ float a=uT*aF.z+aF.y*6.2832,s=sin(a),c=cos(a); p.xz=vec2(p.x*c+p.z*s,p.z*c-p.x*s); p.y+=sin(uT*1.3+aF.y*21.)*aF.w; } // circling
  else if(aF.x>.5) p+=vec3(0.,sin(uT*aF.z+aF.y*6.2832)*aF.w,0.); }
// what circles turns its face to the light as it goes
void gearTurn(inout vec3 n){ if(aF.x>4.5){ float a=uT*aF.z,s=sin(a),c=cos(a); if(aF.x>5.5) n.yz=vec2(n.y*c+n.z*s,n.z*c-n.y*s); else n.xy=vec2(n.x*c+n.y*s,n.y*c-n.x*s); } else if(aF.x>1.5&&aF.x<2.5){ float a=uT*aF.z+aF.y*6.2832,s=sin(a),c=cos(a); n.xz=vec2(n.x*c+n.z*s,n.z*c-n.x*s); } }                                               // floating
`;
const FRAG = `uniform sampler2D uMask,uPat,uRow; uniform float uT,uFlash,uDis,uPicture; uniform vec3 uFlashCol; varying vec4 vK; varying vec3 vOP; varying float vR;
vec4 gQ(int i){ return texelFetch(uRow,ivec2(i,int(vR+.5)),0); }
vec3 gRamp(int i,float v){ vec3 a=gQ(i).rgb,b=gQ(i+1).rgb,c=gQ(i+2).rgb; return v<.5?mix(a,b,v*2.):mix(b,c,v*2.-1.); }
float gRough=.6,gMetal=0.; vec3 gEmit=vec3(0.); float gAdd=0.,gEdge=0.;`;
const MAP = `
int K=int(vK.x+.5); bool shod=vK.x>4.2&&vK.x<4.6, ivory=vK.x>3.6&&vK.x<3.9, duo=fract(vK.x+.001)>.10&&fract(vK.x)<.2||vK.x>3.7&&vK.x<3.9; // .15 = leather may lie on it (half a green); 4.4 = bone with a steel edge let into it; 3.75 (leather may lie on it) = a skull: real, yellowed bone in every world; 3.35 = red sealing wax
 vec4 q0=gQ(50),q1=gQ(51),q2=gQ(54); vec3 g1=gQ(48).rgb,g2=gQ(49).rgb; float side=vK.y;
vec2 pu=vec2(vOP.y,vOP.z+vOP.x*.8); vec4 pt=texture2D(uPat,pu*1.9+vec2(side*.37,0.)); float t=uT;
if(K==7){ // pure light: uv.y runs across it, uv.x along it
  float ac=clamp(1.-abs(vMapUv.y*2.-1.),0.,1.), ux=clamp(vMapUv.x,0.,1.); bool veil=vK.w>5.; vec4 fl=texture2D(uPat,veil?vec2(vMapUv.y*.5+side*.3+(vK.w>6.5?ux*(vK.w-4.):0.),ux*(vK.w>6.5?0.:.6)+vMapUv.y*(vK.w>6.5?.3:0.)-t*.22*q2.y):vec2(ux*vK.w-t*.16*q2.y,.5+t*.05+side*.2)); vec3 gc=mix(g1,g2,side);
  float core=smoothstep(.55,1.,ac), a=(pow(ac,2.2)*.6+core*.9)*vK.z; a*=.35+.95*fl.a; if(veil) { a=smoothstep(0.,.55,ac)*smoothstep(.42,.95,fl.a*.75+ac*.42)*vK.z*.55*smoothstep(0.,.22,ux)*smoothstep(1.,.55,ux); if(vK.w>6.5){ float y=clamp(vMapUv.y,0.,1.); a=smoothstep(0.,.10,y)*smoothstep(.42,.95,fl.a*1.05+.42-y*.80)*(1.-.65*y)*vK.z*.95; } core=0.; } // vK.w > 5: a veil of flame, not a line
  if(a<.012) discard; gEmit=gc*a*1.15+vec3(1.)*core*a*.06; gAdd=1.; diffuseColor=vec4(0.,0.,0.,1.);
} else {
  float V=sqrt(sampledDiffuseColor.r); vec3 mk=texture2D(uMask,vMapUv).rgb;
  float two=side>1.5&&K!=0?smoothstep(K==5?.12:.40,K==5?.88:.60,pt.a*.62+.20+.20*sin(vOP.y*4.+vR*2.4)):side; int k0=K*3;
  if(shod) V=mix(V,.56,.48); // a bone blade is smooth and pale, not planks
  if(K<=1) V=mix(V,smoothstep(.05,.66,V),q1.z); // deep metal: dark in the recess, bright where it was ground
  float Vg=clamp(V*.30+pt.a*.42-.16+mk.b*.55+mk.r*.12,0.,1.); if(K==5) V=Vg; vec3 c1=two<.99?gRamp(k0,V):vec3(0.), c2=two>.01?gRamp(24+k0,V):vec3(0.), col=mix(c1,c2,two); if(ivory){ vec3 a=mix(vec3(.030,.018,.009),vec3(.008,.006,.006),step(4.5,q2.w)), b=vec3(.200,.140,.074), c=vec3(.56,.47,.32); col=V<.5?mix(a,b,V*2.):mix(b,c,V*2.-1.); } bool wax=vK.x>3.3&&vK.x<3.5; if(wax) col=mix(vec3(.028,.001,.002),vec3(.36,.012,.012),smoothstep(0.,.95,V)); bool met=K<=2||K==6;
  float trim=(K==5||K==2)?0.:mk.g, lea=0.; if(duo){ lea=smoothstep(.22,.34,trim)*smoothstep(.80,.68,trim); trim=smoothstep(.70,.88,trim); } if(trim>.02) col=mix(col,gRamp(6,min(1.,V*1.12)),trim); bool plate=K<=1;
  gMetal=met?.72:K==5?.1:0.; gMetal=mix(gMetal,.8,trim); gRough=K==5?.34:met?mix(.62,.30,q1.y)-.16*V:.78; gRough=mix(gRough,.30,trim); if(wax) gRough=.36; if(lea>.01){ vec3 lc=two<.5?gRamp(9,V):gRamp(33,V); col=mix(col,lc,lea); gMetal*=1.-lea; gRough=mix(gRough,.8,lea); }
  // rust and dirt eat old iron from its hollows
  float ru=(plate||trim>.5)&&lea<.5?smoothstep(.0,.30,q1.x*.95-.46+(pt.a-.5)*1.25+(.42-V)*1.1+pt.r*.10-mk.b*.35)*step(.01,q1.x):0.; col=mix(col,mix(vec3(.030,.014,.009),vec3(.135,.062,.032),V)*(.6+.8*pt.a),ru*.75); gRough=mix(gRough,.95,ru); gMetal*=1.-ru; if(plate) gEdge=mk.b*(1.-ru);
  vec4 p5=gQ(52); vec3 pa=mix(p5.rgb,gQ(53).rgb,two); float on=q0.y*(plate?1.:0.)*(1.-trim)*(1.-lea), body=1.-smoothstep(.15,.5,mk.b), vn=smoothstep(.05,.45,pt.g)*step(.001,q0.z)*smoothstep(.02,.14,q0.z*1.05-.55+(pt.a-.5)*1.3+.12*sin(vOP.y*5.+vR)); vec3 gw=K==5?mix(g1,g2,two):g1; // one light for all of it, the second one only in stones
  // light that wanders: it climbs from the hand to the tip, in slow uneven waves
  float run=vOP.y*7.-t*q2.y*2.3+pt.a*5.; float wave=.55+.45*sin(run); wave=mix(1.,wave*wave*1.35+.22,.75);
  if(on>0.){ // what the smith did to the body of the metal, all of it paint and no light: folded steel, hairline cracks, flecks of star iron, gold let into it in veins
    vec4 pw=texture2D(uPat,vec2(vOP.y*.9,(vOP.z+vOP.x*.8)*2.3)+side*.31); float fo=sin((pw.a*7.+pw.g*.25+vOP.y*3.)*6.2832); col*=1.+q1.z*.05*fo*body; col*=1.-.22*pa.r*smoothstep(.35,.9,pt.r)*body; col+=vec3(.55,.58,.70)*pa.b*pt.b*pt.b*(.3+V)*body;
    float gv=vn*body; col=mix(col,gRamp(6,min(1.,.30+V*.85)),gv*.9); gRough=mix(gRough,.32,gv); }
  float inl=mk.r*(K==5?0.:1.)*(1.+min(vK.z,0.)); // a light below 0 dims the part's own engraving (shafts, grips)
  col=mix(col,gw*.06,min(1.,inl*2.)*.9);
  gEmit+=mix(gw,vec3(1.),.22*inl*inl)*inl*inl*q0.x*(plate||K==4||K==6?2.6:1.2)*(.75+.25*wave);   // a cut or a crack: hottest at its root, gone at its end
  float ed=mk.b*(K==3?0.:K==4&&!shod?.35:1.); if(shod){ vec3 st=gRamp(k0-12,min(1.,V*1.1)); float s=smoothstep(.25,.6,mk.b); col=mix(col,st,s); gRough=mix(gRough,.4,s); gMetal=mix(gMetal,.7,s); gEdge=mk.b; } vec3 ec=K==2?gRamp(k0,1.)*.9:gQ(55).rgb; if(K!=5) col=mix(col,ec*(.35+.65*V),ed*(1.-ru)*.5); gRough=mix(gRough,.2,ed*(1.-ru)*.7);
  if(q0.w>0.){ // heat of the anvil (tempering): embers still sleeping in the ground edge, a few places only, white at the heart and gone a finger further; the metal round them is blued by the fire
    float ho=smoothstep(.60-.20*q0.w,.95-.15*q0.w,pt.a*.45+.55*(.5+.5*sin(vOP.y*11.+vR*1.7+sin(vOP.y*4.3)))), br=.72+.28*sin(t*1.6+vOP.y*6.); float he=ho*ed*q0.w; col=mix(col,vec3(.16,.03,.01),min(1.,he*1.5)); if(plate) col=mix(col,col*vec3(1.05,.80,.66)+vec3(.030,.008,.002)*V,q0.w*.35*ho);
    gEmit+=mix(vec3(1.,.12,.01),vec3(1.,.36,.05),he*ho)*he*1.5*br; gEmit+=vec3(1.,.20,.03)*ho*q0.w*(plate?.03:0.)*smoothstep(.45,.0,V)*br; }
  if(K==5){ float in5=mk.r*(.55+.45*wave); col=mix(vec3(dot(col,vec3(.3,.5,.2))),col,.78)*.64; gEmit+=gw*max(vK.z,0.)*(.02+.05*V*V+.80*in5*in5)*(.85+.15*sin(t*1.7+pt.a*6.))+mix(gw,vec3(1.),.3)*(pt.r*.30+pt.b*.45)*(.3+.5*wave)*.4*max(vK.z,.15); } // a stone: deep, clear, a little fire at its root
  gEmit*=q2.x; float mx=max(gEmit.r,max(gEmit.g,gEmit.b)); gEmit*=2.3/(2.3+mx); diffuseColor=vec4(col,1.); // strong light keeps its colour
}
if(uDis>0.&&pt.a*.7+pt.g*.3<uDis) discard;`;
const EMIT = `
{ vec3 vd=normalize(vViewPosition); float nv=clamp(dot(normal,vd),0.,1.); vec3 rf=reflect(-vd,normal); vec3 col=diffuseColor.rgb;
if(gAdd<.5){
  // a small made-up vault to shine in: pale gap above, warm torches at the side, dark floor. The same on every phone.
  float up=rf.y*.5+.5; vec3 sky=mix(vec3(.05,.045,.05),vec3(.62,.72,.92),smoothstep(.42,.86,up)); sky+=vec3(1.5,.92,.48)*pow(max(dot(rf,normalize(vec3(.75,.35,.55))),0.),14.)+vec3(.9,1.05,1.4)*pow(max(dot(rf,normalize(vec3(-.55,.75,.35))),0.),22.);
  float sh=gMetal*(1.-gRough)*(.45+1.5*q1.y); totalEmissiveRadiance+=(col*2.1+.03)*sky*sh; float fr=pow(1.-nv,K<=2?4.5:3.);
  if(gEdge>0.){ float gl=gEdge; totalEmissiveRadiance+=(K==2?col*1.4:gQ(55).rgb)*gl*(.05+.10*q1.y*up+.75*q1.y*pow(max(dot(rf,normalize(vec3(.75,.35,.55))),0.),5.)*vec3(1.,.74,.48)+.30*q1.y*pow(max(dot(rf,normalize(vec3(-.55,.75,.35))),0.),7.)); }
  totalEmissiveRadiance+=col*q1.w*(K==5?.25:1.)+vec3(.55,.68,.9)*fr*.10*(.25+dot(col,vec3(.8)));
  if(K==5){ totalEmissiveRadiance+=mix(gQ(48).rgb,gQ(49).rgb,step(.5,vK.y))*(.02+.16*fr); totalEmissiveRadiance+=mix(gQ(vK.y>.5?49:48).rgb,vec3(1.),.35)*pow(clamp(dot(normal,normalize(vec3(.35,.55,.6))),0.,1.),6.)*.16; totalEmissiveRadiance+=vec3(1.)*pow(max(dot(rf,normalize(vec3(-.4,.8,.45))),0.),30.)*.45; }
}
if(uPicture>.1&&uPicture<.4){ gEmit*=0.; if(gAdd>.5) discard; } if(K==5) gEmit*=.45+1.15*pow(clamp(dot(normal,normalize(vec3(-.35,.6,.7))),0.,1.),2.); totalEmissiveRadiance+=gEmit; totalEmissiveRadiance=mix(totalEmissiveRadiance,uFlashCol,uFlash*(1.-gAdd)); }`;

/** u: uniforms shared with the wearer (uFlash, uFlashCol, uDis), so body and gear flash together. */
export function gearMaterial(quality = 2, u = {}) {
  const T = getModel('gearkit').textures, cheap = quality === 0 || !T.nrm, m = cheap ? new THREE.MeshLambertMaterial({ map: T.col }) : new THREE.MeshStandardMaterial({ map: T.col, normalMap: T.nrm, roughness: 1, metalness: 1 });
  m.side = THREE.DoubleSide; m.transparent = true; m.forceSinglePass = true; /* or three draws it twice */ m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  const U = m.userData.u = { uFlash: u.uFlash || { value: 0 }, uFlashCol: u.uFlashCol || { value: new THREE.Color('#ffffff') }, uDis: u.uDis || { value: 0 }, uDraw: { value: 0 }, uT: clock, uPicture: picture, uMask: { value: T.orm }, uPat: { value: patterns() }, uRow: { value: rowTexture() } };
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\ngearTurn(objectNormal);').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=aK; vR=aR; vOP=position; gearMove(transformed);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG).replace('#include <map_fragment>', 'vec4 sampledDiffuseColor=texture2D(map,vMapUv);' + MAP).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gRough,.05,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gMetal*.55;')
      .replace('#include <emissivemap_fragment>', EMIT).replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif(uPicture>.5){ vec3 q=gl_FragColor.rgb*1.15; q=(q*(2.51*q+.03))/(q*(2.43*q+.59)+.14); gl_FragColor.rgb=pow(clamp(q,0.,1.),vec3(1./2.2)); }\nif(gAdd>.5) gl_FragColor.a=0.; else gl_FragColor.a=1.;'); };
  m.customProgramCacheKey = () => 'gear' + (cheap ? 0 : 1); return m;
}
/** Shadows: light throws none. */
let depth = null;
export function gearDepth() { if (depth) return depth; depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); const U = { uT: clock, uDraw: { value: 0 } }; depth.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT).replace('#include <begin_vertex>', '#include <begin_vertex>\nif(aK.x>6.5) transformed=vec3(0.); else gearMove(transformed);'); }; depth.customProgramCacheKey = () => 'gearD'; return depth; }
