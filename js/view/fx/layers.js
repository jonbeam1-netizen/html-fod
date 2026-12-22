// The drawing layers behind every effect. Each layer is ONE draw call: a small shape drawn many times ("instanced").
// Every frame the effects write what they want to see into the layers again (begin, push..., end). Nothing is created while playing.
// The look: hard torn edges cut out of painted noise (fx/textures.js), three clear tones (dark, colour, white-hot), never a soft blob.
import * as THREE from '../../../lib/three.module.min.js';
import { noiseTex, runeTex } from './textures.js';

export class Layer {
  /** base: the shape; attrs: {name: numbers per copy}; cap: most copies at once. */
  constructor(base, mat, attrs, cap, order = 0) {
    const g = this.g = new THREE.InstancedBufferGeometry(); if (base.index) g.setIndex(base.index); for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
    this.cap = cap; this.n = 0; this.list = [];
    for (const k in attrs) { const s = attrs[k], arr = new Float32Array(cap * s), at = new THREE.InstancedBufferAttribute(arr, s); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, at); this[k] = arr; this.list.push({ at, s, range: { start: 0, count: 0 } }); }
    g.instanceCount = 0; const m = this.mesh = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = order; m.visible = false; m.castShadow = m.receiveShadow = false;
  }
  begin() { this.n = 0; }
  /** Room for one more copy: its number, or -1 when full. */
  next() { return this.n < this.cap ? this.n++ : -1; }
  end() { const n = this.n; this.g.instanceCount = n; this.mesh.visible = n > 0; for (const l of this.list) { l.at.updateRanges.length = 0; if (n) { l.range.start = 0; l.range.count = n * l.s; l.at.updateRanges.push(l.range); l.at.needsUpdate = true; } } }
  dispose() { this.g.dispose(); this.mesh.removeFromParent(); }
}

/** A fixed block of short-lived records (numbers only). Dead ones are replaced by the last one, so there are never holes. */
export class Timed {
  constructor(stride, cap) { this.S = stride; this.cap = cap; this.D = new Float32Array(stride * cap); this.n = 0; this.w = 0; }
  /** Start of a free record. When full, an old one makes room. */
  add() { if (this.n < this.cap) return this.n++ * this.S; this.w = (this.w + 1) % this.cap; return this.w * this.S; }
  kill(i) { const S = this.S, l = --this.n; if (i !== l) this.D.copyWithin(i * S, l * S, l * S + S); }
}

/** Shared by all effect shaders: one clock and the two pictures. */
export const U = { uTime: { value: 0 }, uN: { value: null }, uR: { value: null }, uMap: { value: null }, uMapS: { value: new THREE.Vector3() } };
/** Tell the floor layer where there is floor (grid of the level, 1 = floor), so frost, dust and stains stop at a pit instead of hanging over it. */
export function setFloorMap(grid, w, h, cell) { U.uMap.value?.dispose(); U.uMap.value = null; U.uMapS.value.set(0, 0, 0); if (!grid) return; const d = new Uint8Array(w * h); for (let i = 0; i < d.length; i++) d[i] = grid[i] === 1 ? 255 : 0; const t = new THREE.DataTexture(d, w, h, THREE.RedFormat); t.unpackAlignment = 1; t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; U.uMap.value = t; U.uMapS.value.set(1 / (w * cell), 1 / (h * cell), 1); }
export function initShared() { U.uN.value = noiseTex(); U.uR.value = runeTex(); }
// Our own smoothstep: the built-in one is only defined for a rising edge, and these shaders often use a falling one (some phones would show rubbish).
const SS = 'float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}\n#define smoothstep ss\n';
export const shader = (vertexShader, fragmentShader, o = {}) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: U, vertexShader: SS + vertexShader, fragmentShader: SS + fragmentShader + '\n#include <colorspace_fragment>\n}', ...o });
const COMMON = `float h1(float n){return fract(sin(n*127.1+3.7)*43758.5453);}
`;
// three tones from one height value: below 0 nothing, then dark, colour, white-hot. Edges are one pixel wide.
const TONES = `
vec3 deep(vec3 c){ float m=max(c.r,max(c.g,c.b)); return c*(c/max(m,1e-3))*.6; }
vec3 hotc(vec3 c){ float m=max(c.r,max(c.g,c.b)); vec3 k=c/max(m,1e-3); return mix(max(pow(k+.0005,vec3(.1))*2.2-1.2,k),vec3(1.),.06); } // the same colour, heated: orange turns yellow, not pink
vec4 tones(float e,vec3 c,float t1,float t2){ float a=clamp(fwidth(e),.004,.12)*.8; vec3 k=mix(deep(c),c,smoothstep(t1-a,t1+a,e)); k=mix(k,mix(hotc(c),vec3(1.),.3),smoothstep(t2-a,t2+a,e)); return vec4(k,smoothstep(-a,a,e)); }
`;

// ---------- strips: slashes, thrusts, lightning, tails, beams ----------
export function stripLayer(cap, segs) {
  const p = [], ix = []; for (let i = 0; i <= segs; i++) { p.push(i / segs, 0, 0, i / segs, 1, 0); if (i < segs) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
  const m = shader(`
attribute vec4 aP,aQ,aC,aT; varying vec3 vC; varying vec4 vF; varying vec3 vW; ${COMMON}
void main(){ float u=position.x,v=position.y,k=aT.x,t=aT.y,w=aT.z,sd=aT.w; vec3 p; float s=0.,len=1.;
 float h=1.-pow(1.-min(1.,t/.42),2.4), tl=pow(clamp((t-.12)/.88,0.,1.),1.7);
 if(k<.5){ s=mix(tl,h,u); float an=aP.w+aQ.z*(s*2.-1.)*aQ.y; float pr=pow(u,.45)*(1.-.94*pow(smoothstep(.8,1.,u),1.8)); float r=aQ.x-w*pr*(1.-v); p=vec3(aP.x+sin(an)*r,aP.y+aQ.w*(.5-s),aP.z+cos(an)*r); len=s*2.*aQ.y*aQ.x; }
 else if(k<1.5){ s=mix(tl,h,u)*aQ.x; float pr=pow(u,1.1)*(1.-smoothstep(.7,1.,u))*1.6; float o=(v-.5)*w*pr+aQ.z; p=vec3(aP.x+sin(aP.w)*s+cos(aP.w)*o,aP.y,aP.z+cos(aP.w)*s-sin(aP.w)*o); len=s; }
 else { vec3 A=aP.xyz,B=aQ.xyz,d=B-A; float L=max(length(d),.001); d/=L; p=mix(A,B,u); len=u*L; float ww=w;
  if(k<2.5){ vec3 s1=normalize(cross(d,abs(d.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.))),s2=cross(d,s1); float kn=u*10.,i=floor(kn),f=fract(kn); float amp=aQ.w*min(1.,L*.22);
   vec2 a=vec2(h1(i+sd),h1(i+sd+50.))-.5,b=vec2(h1(i+1.+sd),h1(i+51.+sd))-.5; if(i<.5)a=vec2(0.); if(i>8.5)b=vec2(0.); vec2 j=mix(a,b,f)*2.*amp; p+=s1*j.x+s2*j.y; ww*=(1.15-u*.75)*(.75+.5*h1(floor(u*15.)+sd)); }
  else if(k<3.5) ww*=mix(1.-u,(1.-u*u)*(.8+.6*u),step(.5,aQ.w));
  vec3 sd3=normalize(cross(d,normalize(cameraPosition-p))); p+=sd3*(v-.5)*ww; }
 vC=aC.rgb; vF=vec4(u,v,aC.a,k<.5?abs(h-tl)*2.*aQ.y*aQ.x*.001:k); vW=vec3(len,sd,k>2.5&&k<3.5?aQ.w:t); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `
uniform sampler2D uN; uniform float uTime; varying vec3 vC; varying vec4 vF; varying vec3 vW; ${TONES}
void main(){ float u=vF.x,v=vF.y,k=vF.w,c=abs(v-.5)*2.; vec4 o;
 if(k<.5){ // slash: air torn by a blade. Brightest right behind the blade, thinning to a few torn threads; the outside is the cutting edge
  float t=vW.z,n=texture2D(uN,vec2(vW.x*.05+vW.y,v*.42+vW.y*.37)).b,f=texture2D(uN,vec2(vW.x*.16+vW.y,v*.5-vW.y)).r;
  float bk=min(1.,(1.-u)*max(1.,k*140.)),e=v*v*.6+n*.5-bk*(.12+.45*f)-t*t*.7+.12; float a=smoothstep(.12,.62,e)*.9*smoothstep(0.,.05,1.-v)*(1.-bk)*(1.-bk*.5);
  float ed=smoothstep(.8,.95,v+(f-.5)*.12)*smoothstep(1.,.98,v)*smoothstep(.6,.05,bk+(n-.5)*.3)*max(0.,1.-t*1.5); vec3 cc=mix(vC*.7,mix(vC,vec3(1.),.55),smoothstep(.25,.85,e)); o=vec4(mix(cc,mix(vC,vec3(1.),.8),ed),max(a,ed)); }
 else if(k<1.5){ float n=texture2D(uN,vec2(vW.x*.14+vW.y,v*.5+vW.y*.3)).b; float e=(1.-c)*1.15-(1.-u)*.75-n*.85*(1.25-u*.8)+.16; float a=smoothstep(0.,.3,e); o=vec4(mix(vC*.7,mix(vC,vec3(1.),.7),smoothstep(.18,.62,e)*smoothstep(.35,.9,u)),a*(.35+.6*u)); }
 else if(k<2.5){ o=tones(1.-c,vC,.18,.42); }
 else if(k<3.5){ if(vW.z<.5){ float e=(1.-c)*(1.-u*.5)-u*.15; o=tones(e,vC,.12,.5); o.a*=1.-u*u; }
  else { float n=texture2D(uN,vec2(vW.x*.55-uTime*2.4+vW.y,v*.34+vW.y)).r; float e=(1.-c)*1.1+.22-u*.95-n*(.35+u*.75)+.12; o=tones(e,vC,.2,.52); } }
 else { float n=texture2D(uN,vec2(vW.x*.16-uTime*.35+vW.y,v*.2)).b; float e=(1.-c)*1.1-u*.75-n*.45*u; o=tones(e,vC,.14,.5); o.a*=.92; }
 if(o.a<.01)discard; gl_FragColor=vec4(o.rgb,o.a*vF.z);`);
  return new Layer(g, m, { aP: 4, aQ: 4, aC: 4, aT: 4 }, cap, 6);
}

// ---------- floor: rings, warnings, stains, zone grounds, rune circles, portal inside ----------
export const FK = { ring: 0, shadow: 1, mcrack: 2, mfrost: 3, crack: 4, scorch: 5, blood: 6, ice: 7, goo: 8, zone: 9, rune: 10, tick: 11, champ: 12, portal: 13, skid: 14, spore: 15, rime: 16, gust: 17, lash: 18, gloom: 19 };
export function floorLayer(cap) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
  const m = shader(`
attribute vec4 aP,aS,aQ,aC,aT; varying vec2 q,wq; flat varying vec4 vQ,vC,vT;
void main(){ vec2 l=position.xz*aS.xy+vec2(0.,aS.z); q=l; vQ=aQ; vC=aC; vT=aT; float s=sin(aP.w),c=cos(aP.w); vec3 p;
 if(aS.w>.5) p=aP.xyz+vec3(c*l.x,l.y,-s*l.x); else p=aP.xyz+vec3(c*l.x+s*l.y,0.,-s*l.x+c*l.y); wq=p.xz;
 vec4 mv=viewMatrix*vec4(p,1.); if(aS.w<.5) mv.xyz*=1.-.14/length(mv.xyz); gl_Position=projectionMatrix*mv; }`, `
uniform float uTime; uniform sampler2D uN,uR,uMap; uniform vec3 uMapS; varying vec2 q,wq; flat varying vec4 vQ,vC,vT; const float TAU=6.2831853; ${COMMON} ${TONES}
vec4 O=vec4(0.); float px; // px = size of one pixel in metres
void over(vec3 c,float a){ a=clamp(a,0.,1.); float na=O.a+a-O.a*a; O.rgb=(O.rgb*O.a*(1.-a)+c*a)/max(na,1e-4); O.a=na; }
float ln(float d,float w){ w=max(w,px*.8); return 1.-smoothstep(w-px*.7,w+px*.7,abs(d)); }
float fl(float d){ return 1.-smoothstep(-px*.7,px*.7,d); }
vec4 nz(vec2 p){ return texture2D(uN,p); }
vec4 np(vec2 p){ return textureLod(uN,p,0.); } // for round-the-circle lookups, where the seam would show otherwise
float pie(vec2 p,vec2 c,float r){ p.x=abs(p.x); float l=length(p)-r,m=length(p-c*clamp(dot(p,c),0.,r)); return max(l,m*sign(c.y*p.x-c.x*p.y)); }
float veins(vec2 p,float s){ return nz(p*s).g*.5/(7.*s); } // distance in metres to the nearest crack; 7*s plates per metre
// shape of a coming blow. vQ: size, progress 0..1, half angle or width, 0 circle / 1 line / 2 arc. x = distance to its border (inside < 0), y = 0 at the start of it .. 1 at the far end
vec2 shp(){ float r=length(q),R=vQ.x; if(vQ.w<.5)return vec2(r-R,r/R); if(vQ.w<1.5){ vec2 b=abs(q-vec2(0.,R*.5))-vec2(vQ.z*.5,R*.5); return vec2(length(max(b,0.))+min(max(b.x,b.y),0.),q.y/R); } return vec2(vQ.z>3.1?r-R:pie(q,vec2(sin(vQ.z),cos(vQ.z)),R),r/R); }
void main(){ float k=vT.x,t=vT.y,sd=vT.z,r=length(q); if(uMapS.z>0.&&(k<12.6||k>13.5)&&texture2D(uMap,wq*uMapS.xy).r<.5)discard; px=max(fwidth(q.x),fwidth(q.y)); vec3 C=vC.rgb; float R=vQ.x,p=vQ.y; if(k>4.5&&k<8.5) R*=1.-pow(1.-min(1.,t*vQ.z*7.+.12),3.); // stains spread out in a moment
 float an=atan(q.x,q.y);
 vec2 so=vec2(h1(sd),h1(sd+9.)); vec4 n=nz(q*.22+so); float rag=(n.r-.5)*.55+(n.a-.5)*.2; // rag: ragged edge
 if(k<.5){ // shock ring: hard front, torn streaks behind it
  float e=1.-pow(1.-t,2.8),rr=R*e,w=vQ.y*(1.-t*.75); float d=(rr-r)/max(w*4.,.02); float s=np(vec2(r*.25+so.x,an/TAU*2.)).r; float s2=np(vec2(r*.12-e*.3,an/TAU*3.+so.y)).b; float ee=(1.-d)*step(0.,d)-(s2*.75+s*.3)*smoothstep(0.,.35,d)-t*t*.9*smoothstep(-.05,.3,d+s*.2)-.02; vec4 o=tones(ee,C,.3,.74); over(vec3(0.),ln(r-rr-.03,.035)*.35*(1.-t)); over(o.rgb,o.a*(1.-smoothstep(.75,1.,t)*.6)); }
 else if(k<1.5){ // the shadow of something coming down: wide and faint, then small, dark and sharp
  float so1=mix(.5,.07,p*p); float d=r/R-mix(.95,.72,p)-(n.r-.5)*.22; over(vec3(.004,.004,.006),(1.-smoothstep(-so1,so1*.35,d))*mix(.22,.78,p*p)); }
 else if(k<2.5){ // stone splitting along the blow: hairlines first, then gaping cracks with depth, running from the boss outwards
  vec2 D=shp(); float g=clamp((p*1.7-D.y)*1.6,0.,1.),in1=smoothstep(.12,-.3,D.x+(n.r-.5)*.8); float a=g*in1; float v=veins(wq+so*3.,.13),v2=veins(wq+so.yx*5.,.29); float w=(.012+.075*p*p)*a*(.55+.9*n.a),w2=.016*a; vec2 e=vec2(.05,.035); float lit=veins(wq+so*3.+e,.13)-v;
  over(vec3(.02,.018,.018),in1*g*.3*p); over(vec3(.55,.51,.47),(1.-smoothstep(w+.01,w+.05,v))*step(.01,a)*clamp(.25+lit*9.,0.,.8)*(.4+.6*p)); over(vec3(.006,.005,.006),(1.-smoothstep(w2-px*.4,w2+px*.6,v2))*step(.02,a)*.85); over(vec3(.004),(1.-smoothstep(w-px*.6,w+px*.6,v))*step(.02,a)); float hot=vC.a>1.5?1.:0.; over(C,(1.-smoothstep(w*.45-px,w*.45+px*.5,v))*step(.05,a)*hot*p); }
 else if(k<3.5){ // rime creeping over the floor: feathered needles, thicker behind the front
  vec2 D=shp(); float ex=vQ.w>.5&&vQ.w<1.5?R:R; bool lin=vQ.w>.5&&vQ.w<1.5; float f=lin?nz(vec2(q.y*.3+so.x,q.x*.42+so.y)).b:np(vec2(r*.3+so.x,an/TAU*floor(ex*2.+3.))).b,f2=nz(q*.6+so).b; float d=max(D.x,(D.y-p*1.08)*ex)+(f*.75+f2*.25-.5)*min(1.4,ex*.55); if(lin) d=max(D.x+(f2-.5)*.7,(D.y-p*1.08)*ex+(f-.5)*1.6); float in1=fl(d); float v=veins(wq+so*4.,.24); over(mix(deep(C)*.4,C*.75,n.a),in1*.42); over(vec3(.9,.97,1.),in1*smoothstep(-.4,0.,d+(n.b-.5)*.35)*.8); over(vec3(.88,.96,1.),in1*(1.-smoothstep(.004,.004+px,v))*.55); over(vec3(.96,1.,1.),in1*step(.66,f)*.45); }
 else if(k<4.5){ // cracks: main splits run outwards, hairlines between, dark inside with a lit lip away from the light; may start hot
  float hot=vQ.y*(1.-smoothstep(.05,.8,t)),gr=min(1.,t*vQ.z*16.+.25); vec2 w=q+(nz(q*.3+so).rb-.5)*.55*min(1.,r); float a=atan(w.x,w.y)/TAU*6.+so.x*6.; float c=floor(a),o=a-c-.5+(h1(c+sd)-.5)*.35; float L=R*(.55+.45*h1(mod(c,6.)+sd*3.))*gr; float hw=.075*(.5+R*.32)*(1.-r/L); vec2 dirp=vec2(sin(an+1.57),cos(an+1.57)); float sdv=o*r*TAU/6.; float dm=abs(sdv)-hw*(.55+.9*n.a);
  float hv=veins(q+so*9.,.13)-.022*(1.-r/(R*.85*gr))*step(r,R*.85*gr)-(n.r-.62)*.0; float dd=min(r<L?dm:9.,hv+.004); float lit=dot(vec2(.6,.8),dirp)*sign(sdv);
  over(vec3(.5,.47,.44),(1.-smoothstep(.0,.035+px,dd))*step(-.001,dd)*(.35+.35*lit)*(1.-r/R)); float in1=1.-smoothstep(-px*.6,px*.6,dd); over(mix(vec3(.006,.005,.006),mix(deep(C),C,.6),hot),in1*.95); float core=1.-smoothstep(-px,px*.6,dd+.02+.012*n.a); over(mix(vec3(0.),hotc(C),hot),in1*core); over(vec3(.008),fl(r-R*.13*(1.+rag*2.))*.9*(1.-hot)); }
 else if(k<5.5){ float d=r-R*(.78+rag*.95); float s=np(vec2(r*.12+so.y,an/TAU*3.)).b; over(vec3(.012,.009,.008),smoothstep(0.,-.45*R,d+s*.45*R)*.8); over(vec3(.004),smoothstep(.05,-.3*R,r-R*.42*(1.+rag))*.6); float hot=vQ.y*(1.-smoothstep(0.,.45,t)); over(mix(deep(C),C,n.a),(1.-smoothstep(.01,.01+px*1.5,veins(q+so*7.,.14)))*fl(d+.2*R)*hot); }
 else if(k<6.5){ float rb=vQ.w>.5?length(vec2(q.x*1.7,q.y*.72+R*.12)):r; float d=rb-R*(.52+rag*1.5); vec4 m=nz((vQ.w>.5?q*vec2(1.,.45):q)*.75+so.yx); float dr=.70-m.r+smoothstep(.45,1.,rb/R)*.33; float a=max(fl(d),(1.-smoothstep(-.02,.02,dr))*step(rb,R)); float e=smoothstep(-.02,-.16,d); over(mix(vec3(.075,.006,.008),vec3(.03,.002,.004),e),a*.86); over(vec3(.3,.1,.1),a*(1.-smoothstep(.0,.03,abs(n.r-.58)))*e*.35); }
 else if(k<8.5){ // ice sheet / goo puddle, both glossy
  float ice=step(k,7.5); float d=r-R*(.76+rag*(ice>.5?.7:.95)); if(ice>.5){ float v=veins(q+so*5.,.1),v2=veins(q*1.0+so*3.,.21); over(mix(deep(C)*.5,C*.6,n.a*.8),fl(d)*.6); over(vec3(.9,.97,1.),fl(d)*(1.-smoothstep(.006,.006+px*1.2,v))*.75); over(C,fl(d)*(1.-smoothstep(.002,.002+px,v2))*.4); over(vec3(.95,1.,1.),fl(d)*smoothstep(-.12*R,0.,d+(n.b-.5)*.3)*.7); }
  else { float hgt=n.r,hx=nz(q*.22+so+vec2(.012,0.)).r-hgt,hy=nz(q*.22+so+vec2(0.,.012)).r-hgt; float body=smoothstep(0.,-.22,d); float th=smoothstep(.02,-.4*R,d+(n.b-.5)*.5*R); over(mix(C*.10,C*.022+vec3(.004,.005,.002),th),fl(d)*mix(.45,.9,th)); over(C*.34,fl(d)*smoothstep(-.075,-.012,d)*smoothstep(.36,.6,n.r)*.6); over(C*.20,fl(d)*smoothstep(.045,.0,abs(hgt-.5))*.35*th); over(mix(C,vec3(.85,.95,.8),.4)*.7,fl(d+.06)*smoothstep(.108,.128,-hx*.55-hy*.9)*.45); } }
 else if(k<9.5){ // lasting ground. style vQ.y: 0 embers, 1 lava, 2 ice, 3 poison pool, 4 roots, 5 broken stone, 6 void
  float gr=1.-pow(1.-min(1.,t*4.5),3.),st=vQ.y,d=r-R*gr,lob=np(vec2(so.x+r*.03,an/TAU*2.+nz(q*.1+so).b*.35)).r-.5,s=r-R*gr*(.93+rag*.2+lob*.42); if(st>1.5&&st<2.5){ vec2 w=(nz(q*.12+so).rb-.5)*1.4; float aw=atan(q.x+w.x*min(1.,r*.4),q.y+w.y*min(1.,r*.4))/TAU; s=r-R*gr*(.66+.3*smoothstep(.28,.72,np(vec2(r*.05+so.x,aw*3.)).b)+.18*smoothstep(.3,.75,np(vec2(r*.14+so.y,aw*8.)).b)); } float in1=fl(s),v=veins(wq+so*3.,.1),v2=veins(wq+so.yx*3.,.24); float pul=.75+.25*sin(uTime*2.3+wq.x*1.7+wq.y);
  if(st<.5){ over(vec3(.014,.009,.007),in1*(.62+.3*n.r)); over(mix(deep(C),C,n.a*pul),in1*(1.-smoothstep(.016,.016+px*1.5,v))*.9); over(hotc(C),in1*(1.-smoothstep(.004,.004+px,v))*pul); }
  else if(st<1.5){ float vv=v+.03*(nz(wq*.35+vec2(uTime*.03,0.)).r-.5); vec3 crust=mix(vec3(.022,.014,.012),vec3(.09,.05,.04),n.a*.7+.3*n.r); over(crust,in1*.97); float cool=smoothstep(-.62,-.06,s)*.075; vec4 o=tones(.085-cool-vv,C,.024,.058); over(o.rgb*(.8+.3*pul),in1*o.a); over(C*.4,in1*(1.-smoothstep(0.,.05,vv-.085))*.5); }
  else if(st<2.5){ // ice: a clear dark sheet with deep cracks, white rime where it is thin
   vec4 fz=nz(wq*.55+so),fy=nz(wq*.17+so.yx); float th=smoothstep(.4,.7,fz.r*.5+fy.r*.6); over(mix(deep(C)*.16,C*.34,fy.a*.6+fz.r*.4),in1*.72); over(mix(C,vec3(.85,.94,1.),.4),in1*th*(.35+.4*fz.a)*.6); over(mix(C,vec3(.9,.97,1.),.6),in1*(1.-smoothstep(.004,.004+px*1.2,v))*.7*smoothstep(.3,.6,fy.r+.1)); over(C,in1*(1.-smoothstep(.002,.002+px,v2))*.35); over(mix(C,vec3(.9,.97,1.),.75),in1*smoothstep(-.38,-.02,s+(fz.r-.5)*.5)*(.4+.5*fz.a)); }
  else if(st<3.5){ // poison: a dark wet film, the stones show through where it is thin
   vec2 f=mat2(.8,.6,-.6,.8)*wq*.2+so+vec2(uTime*.014,-uTime*.01); vec2 w=(nz(wq*.13+so-uTime*.008).rb-.5)*.16; float a=nz(f+w).r,hx=nz(f+w+vec2(.011,0.)).r-a,hy=nz(f+w+vec2(0.,.011)).r-a; float dp=smoothstep(0.,-.55,s)*smoothstep(.28,.62,a+.12);
   over(mix(deep(C)*.07+vec3(.006,.007,.003),deep(C)*.035,dp),in1*mix(.62,.92,dp)); over(deep(C)*.8,in1*smoothstep(.07,.0,abs(a-.52))*.22*dp); over(mix(C,vec3(.8,.9,.8),.55),in1*smoothstep(.085,.11,-hx*.55-hy*.9)*.42); over(C*.45,in1*smoothstep(-.05,-.012,s)*smoothstep(.4,.62,n.r)*.45); }
  else if(st<4.5){ over(vec3(.02,.016,.008),smoothstep(.05,-.9,s+(n.r-.5)*.8)*(.3+.4*n.r)); float ro=ln(n.r-.5,.02+.0)*0.+1.-smoothstep(.018,.018+px,abs(n.r-.5)*.8); over(vec3(.07,.055,.025),smoothstep(.05,-.5,s+(n.r-.5)*.5)*ro*.9); }
  else if(st<5.5){ float fo=smoothstep(.15,-.75*min(1.,R),s+(n.r-.5)*.5); over(vec3(.02,.018,.018),fo*.5*n.r); float w=(.055*(1.-r/R)+.004)*fo; over(vec3(.45,.42,.38),fo*(1.-smoothstep(w+.02,w+.03+px,v))*.25); over(vec3(.004),step(.01,fo)*(1.-smoothstep(w,w+px*1.2,v))*.95); }
  else { float a=an+log(r+.35)*2.2-uTime*.5; float l=np(vec2(r*.1-uTime*.06,a/TAU*2.)).b; over(vec3(.004,.002,.01),in1*.95); float e=(l-.62)*1.3*smoothstep(0.,.6,r/R+.1); vec4 o=tones(e-.1,C,.13,.26); over(o.rgb*mix(.35,1.,r/R),in1*o.a*.85); over(vec3(.6,.5,1.),in1*step(.9,nz(wq*1.1+so).a)*step(.55,n.r)*.7); over(C,in1*smoothstep(-.07,-.02,s)*.7); }
  if(st<1.5||st>5.5){ float br=smoothstep(.44,.6,n.r*.6+n.a*.4); over(vec3(.006,.004,.004),smoothstep(-.3,-.05,s)*in1*.55); over(mix(C,hotc(C),.4*n.a),ln(s+.05+.05*n.a,.022)*br*pul); } }
 else if(k<10.5){ // rune circle: two fine rings with letters between, turning; p.w (vQ.w) writes it in
  float a=fract((an+uTime*vQ.y)/TAU),w=vQ.w>0.?vQ.w:1.; float on=step(a,w); float cnt=max(8.,floor(R*13.)); float x=a*cnt,bw=R*TAU/cnt; float g=texture2D(uR,vec2((x+floor(sd))/16.,clamp((r-(R*.95-bw*.82))/(bw*.82),0.,1.))).r*step(r,R*.95)*step(R*.95-bw*.82,r); float m=smoothstep(.35,.65,g); m*=.55+.45*smoothstep(.35,.55,n.r); over(deep(C)*.3,smoothstep(.02,.4,g)*.5*on); over(mix(C,vec3(1.),.2),m*on); }
 else if(k<11.5){ over(vec3(0.),ln(r-R,p*2.4)*.4); over(C,ln(r-R,p)); }
 else if(k<12.5){ // champion: the stones under it are burnt dark and glow in the joints
  float a1=nz(wq*.3+so).r,d=r-R*1.05+(a1-.5)*.7; float cv=smoothstep(.05,-.5,d); float v=veins(wq+so*3.,.26); float pul=.7+.3*sin(uTime*3.); over(vec3(.006,.004,.006),cv*.6); float w=.012*cv; over(deep(C),cv*(1.-smoothstep(w,w+.05,v))*.6*pul); over(C,cv*(1.-smoothstep(w-px*.5,w+px*.7,v))*pul); }
 else if(k<14.5&&k>13.5){ // skid: scraped streaks along the way
  vec2 u=q/vec2(R,vQ.z); float s=nz(vec2(q.y*.09+so.x,q.x*.55+so.y)).b; float e=s-.42-abs(u.x)*.35-abs(u.y)*.35-t*.4; over(vec3(.42,.39,.35),fl(-(e-.04)*.25)*.3); over(vec3(.012),smoothstep(.06,.09,e)*.7); }
 else if(k>14.5&&k<15.5){ // spores gathering: torn wisps low over the floor, closing up
  vec2 D=shp(); vec2 w=q*.2+so; float a=nz(w+vec2(uTime*.05,-uTime*.03)).r,b=nz(w*1.7-vec2(uTime*.04,uTime*.02)).r; float e=a*.6+b*.4-mix(.72,.36,p)-smoothstep(-.7,.15,D.x)*.5; vec3 c=mix(deep(C)*.7,C,smoothstep(.05,.2,e)); over(c,smoothstep(0.,.05,e)*(.3+.3*p)); over(hotc(C),smoothstep(.2,.22,e)*.25*p); }
 else if(k>15.5&&k<16.5){ // rime: frost that shoots over the stones in jagged tongues, stays, and melts back from its tips
  float g=1.-pow(1.-min(1.,t*vQ.z*4.5),2.6),m=smoothstep(.45,1.,t); vec2 w=(nz(q*.12+so).rb-.5)*1.6; float aw=atan(q.x+w.x*min(1.,r*.4),q.y+w.y*min(1.,r*.4))/TAU; float b1=np(vec2(r*.05+so.x,aw*3.)).b,b2=np(vec2(r*.12+so.y,aw*7.)).b; b1=smoothstep(.28,.72,b1); float rc=.42+.46*b1+.24*smoothstep(.3,.75,b2); float d=r-R*g*rc*(1.-m*.5); float in1=fl(d); vec4 fz=nz(wq*.55+so),fy=nz(wq*.17+so.yx); float v=veins(wq+so*4.,.2),v2=veins(wq+so.yx*4.,.47); float thick=smoothstep(.35,.75,fz.r*.55+fy.r*.6)*(1.-m);
  float edge=smoothstep(-.42,-.03,d+(fz.r-.5)*.5); over(C*.42,in1*(.2+.34*thick)*(1.-m)); float fe=smoothstep(.5,.66,fz.r*.5+nz(wq*1.5+so).b*.32+fy.b*.3); over(mix(C,vec3(.85,.94,1.),.5),in1*max(thick*.55,fe*.6)*(.5+.6*fz.a)*(1.-m)); over(vec3(.85,.95,1.),in1*thick*(1.-smoothstep(.002,.002+px,v2))*.3*(1.-m)); over(mix(C,vec3(.9,.97,1.),.7),in1*edge*(.6-m*.4)*(.55+.45*fz.a)); over(vec3(.85,.95,1.),in1*(1.-smoothstep(.002,.002+px,v))*.4*(1.-m)); }
 else if(k>16.5&&k<17.5){ // gust: low dust rolled over the floor by a push of air. vQ.y 1 = sucked inwards
  bool inw=vQ.y>.5; float e=1.-pow(1.-t,2.2),fr=inw?1.-e*.95:.12+.86*e,gz=inw?1.25-e*.8:.3+.8*e; vec2 pq=q/gz; float tw=(inw?1.:-1.)*e*.35; pq=mat2(cos(tw),sin(tw),-sin(tw),cos(tw))*pq; float a1=nz(pq*.1+so).r,a2=nz(pq*.24+so.yx).r,a3=nz(pq*.6+so).r; float x=(r/R-fr)*(inw?-1.:1.)+(a1-.5)*.55; float en=smoothstep(-.6,-.1,x)*smoothstep(.16,-.04,x); float dn=a1*.45+a2*.4+a3*.25; float th=mix(.32,.58,t); float a=smoothstep(th,th+.2,dn)*en; float lt=smoothstep(.42,.68,dn+(nz(pq*.24+so.yx+vec2(.012,.02)).r-a2)*3.); over(mix(.11,.385,lt)*C,a*(1.-t*t)*.5); }
 else if(k>17.5&&k<18.5){ // lash: magic or fire thrown outwards, curling and torn to shreds as it goes
  float e=1.-pow(1.-t,2.3); vec2 w=(nz(q*.17/(.4+e)+so).rb-.5); float aw=an+w.x*2.2+r/R*.9; float b1=np(vec2(r/R*.32-e*.3+so.x,aw/TAU*2.)).r,b2=nz(q*.42/(.45+.7*e)+so.yx).r; float fr=.2+.72*e+(b1-.5)*.62; float x=r/R-fr; float h=(b1*.5+b2*.75)-.3-smoothstep(-.05,.05,x)*1.2-smoothstep(-.08,-.42,x)*(.4+.5*t)-t*t*.55; vec4 o=tones(h,C,.13,.36); over(vec3(.006,.004,.008),smoothstep(-.12,.06,h)*.5*(1.-t)); over(o.rgb,o.a*(1.-smoothstep(.75,1.,t))); }
 else if(k>18.5){ // gloom: the floor goes black and splits, red in the depth, where fear will strike; the floor that stays as it is is where one may stand. vQ.z: clear up to here
  float r0=vQ.z,g=p; vec2 w=(nz(wq*.07+so+vec2(uTime*.02,-uTime*.015)).rb-.5); float a1=nz(wq*.09+so.yx+w*.5).r,a2=nz(wq*.26+so+w*.8+uTime*.01).r; float in0=r0>.1?r-r0-(a2-.5)*1.3-(a1-.5)*.8:9.,ou=R-r+(a1-.5)*1.6+(a2-.5)*1.2; float ed=min(in0,ou); float gr=smoothstep(0.,1.,g*1.5); float cov=smoothstep(0.,.55,ed-(1.-gr)*(2.+5.*a1)); over(vec3(.004,.003,.006),cov*(.5+.42*gr)*(.82+.3*a2));
  float v=veins(wq+so*3.,.13),wd=(.006+.03*g*g)*smoothstep(.2,1.4,ed)*(.15+2.*smoothstep(.35,.7,a2)); float on=cov*step(.003,wd); over(deep(C)*.8,on*(1.-smoothstep(wd,wd+.09,v))*.6*g); over(C,on*(1.-smoothstep(wd-px*.6,wd+px*.8,v))*g); over(hotc(C),on*(1.-smoothstep(0.,wd*.4+px*.4,v))*smoothstep(.75,1.,g)*.8); }
 else { // inside of the portal: dark water turning, thin bright currents, torn rim
  vec2 e=q/vec2(vQ.x,vQ.y); float l=length(e); float a=atan(e.x,e.y); float n1=np(vec2(log(l+.12)*.28+uTime*.07,a/TAU*2.+l*.5+uTime*.03)).b,n2=np(vec2(log(l+.1)*.5+uTime*.12,a/TAU*2.-uTime*.05+l)).r; if(l>1.)discard; over(mix(vec3(.003,.003,.008),deep(C)*.25,l*l),1.); float ee=n1*.95+n2*.3-1.06+l*.22; over(deep(C)*mix(.12,.42,l),smoothstep(-.06,.12,ee)*.8); over(mix(C,vec3(1.),.2)*.8,smoothstep(.125,.165,ee)*.85*l*l); float rim=l-.92+(n2-.5)*.2; over(C*.8,smoothstep(0.,.03,rim)*.85); over(mix(C,vec3(1.),.35),smoothstep(.06,.09,rim)*.8); }
 if(O.a<.01)discard; gl_FragColor=vec4(O.rgb,O.a*min(vC.a,1.));`);
  return new Layer(g, m, { aP: 4, aS: 4, aQ: 4, aC: 4, aT: 4 }, cap, 2);
}

// ---------- flames: upright tongues torn by rising noise ----------
/** aP: foot x,y,z + seed; aS: width, height, lean, strength 0..1 (birth and death); aC: colour + speed. */
export function flameLayer(cap) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const m = shader(`
attribute vec4 aP,aS,aC; varying vec2 vU; varying vec4 vC; varying vec2 vS;
void main(){ vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),cu=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vec3 up=normalize(vec3(0.,1.,0.)+cu*.55); vec3 p=aP.xyz+r*(position.x*aS.x+aS.z*position.y*position.y)+up*(position.y-.08)*aS.y; vU=vec2(position.x*2.,position.y); vC=aC; vS=vec2(aP.w,aS.w); vec4 mv=viewMatrix*vec4(p,1.); mv.xyz*=1.-.12/length(mv.xyz); gl_Position=projectionMatrix*mv; }`, `
uniform sampler2D uN; uniform float uTime; varying vec2 vU; varying vec4 vC; varying vec2 vS; ${TONES}
void main(){ float x=vU.x,y=vU.y,s=vS.x,t=uTime*vC.a; float sw=texture2D(uN,vec2(s*.37,y*.35-t*.62+s)).r-.5; x+=sw*1.1*y; float n=texture2D(uN,vec2(x*.13+s,y*.3-t*.78+s*1.7)).r,n2=texture2D(uN,vec2(x*.5+s*2.,y*.5-t*1.25)).r;
 if(vC.a<0.){ // dust: a small ragged cloud, lit from above, that opens up from the inside and is gone
  vec2 u=vec2(vU.x,vU.y*2.-1.); float g=vS.y; float m=texture2D(uN,u*.17+s).r,m2=texture2D(uN,u*.42+s*3.).r; float e2=1.-length(u)*1.12-(m*.75+m2*.35)*.75-g*.62+.2; float ho=1.-length(u-vec2(0.,-.15)); e2-=max(0.,g*1.5-.35)*max(0.,ho)*.8; float a2=clamp(fwidth(e2),.004,.1); float lt=smoothstep(.36,.46,m*.5+u.y*.35+.28); vec3 k2=vC.rgb*mix(.42,1.,lt); gl_FragColor=vec4(k2,smoothstep(-a2,a2,e2)*.62*(1.-g*g*.6)); if(gl_FragColor.a<.02)discard;
  #include <colorspace_fragment>
  return; }
 if(vC.a>9.){ // a lick: one thin tongue that whips upwards. Pale core low down, then the colour, the end dark and torn off
  float tt=uTime*(vC.a-10.); float b1=texture2D(uN,vec2(s*.37,y*.22-tt*.55)).r-.5,b2=texture2D(uN,vec2(s*.61+.3,y*.6-tt*.95)).r-.5; float xx=vU.x+(b1*2.3+b2*.9)*y; float hw=.62*pow(max(0.,1.-y),.75)*smoothstep(-.08,.2,y); float n3=texture2D(uN,vec2(xx*.16+s,y*.42-tt*1.1)).r;
  float b=1.-abs(xx)/max(hw,.02)-(n3-.32)*1.9*smoothstep(.15,.9,y)-(1.-vS.y)*1.1; float a3=clamp(fwidth(b),.01,.25)*.8; vec3 C3=vC.rgb; float heat=b*.80+(.40-y)*1.0; vec3 k3=mix(C3*mix(vec3(.3),vec3(.34,.10,.10),step(C3.g*3.,C3.r)),C3,smoothstep(.02-a3,.12+a3,heat)); float rd=step(C3.g*3.,C3.r)*step(C3.b*3.,C3.r); vec3 h3=hotc(C3); k3=mix(k3,mix(mix(C3,h3,.45),vec3(1.,.42,.07),rd),smoothstep(.34-a3,.42+a3,heat)); k3=mix(k3,mix(mix(h3,vec3(1.),.35),vec3(1.,.86,.46)*1.25,rd),smoothstep(.72-a3,.82+a3,heat)); float o3=smoothstep(0.,a3*2.,b); if(o3<.03)discard; gl_FragColor=vec4(k3,o3*mix(.95,.6,y));
  #include <colorspace_fragment>
  return; }
 float top=(1.-vU.x*vU.x)*(.22+1.15*pow(texture2D(uN,vec2(vU.x*.2+s*1.3,t*.3+s)).r,1.4)); float e=(top-y)*1.15-(n*.7+n2*.45-.5)*.75*smoothstep(-.1,.45,y)-smoothstep(.1,0.,y)*.12-(1.-vS.y)*1.1; e=min(e,(y-.03-.2*vU.x*vU.x-(n2-.5)*.16)*2.6); e=min(e,(1.-abs(vU.x))*3.); float a=clamp(fwidth(e),.004,.12)*.8; vec3 C=vC.rgb,H=hotc(C); vec3 k=mix(deep(C)*1.2,C,smoothstep(.1-a,.1+a,e)); k=mix(k,mix(C,H,.6),smoothstep(.3-a,.3+a,e)); k=mix(k,H,smoothstep(.5-a,.5+a,e)); k=mix(k,mix(H,vec3(1.),.35),smoothstep(.72-a,.72+a,e)); vec4 o=vec4(k,smoothstep(-a,a,e)); if(o.a<.02)discard; gl_FragColor=o;`);
  return new Layer(g, m, { aP: 4, aS: 4, aC: 4 }, cap, 5);
}

// ---------- impact stars: thin spikes that face the camera ----------
export function starLayer(cap) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, .16, 1, 0, 1, 0, 0, .16, -1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const m = shader(`
attribute vec4 aP,aS,aC; varying vec3 vC; varying vec2 vU;
void main(){ vec4 mv=viewMatrix*vec4(aP.xyz,1.); mv.xyz*=1.-.7/length(mv.xyz); float c=cos(aP.w),s=sin(aP.w); float l=mix(aS.x,aS.y,position.x),w=position.y*aS.z; mv.xy+=vec2(c*l-s*w,s*l+c*w); vC=aC.rgb; vU=position.xy; gl_Position=projectionMatrix*mv; }`, `
varying vec3 vC; varying vec2 vU; ${TONES}
void main(){ float e=(1.-abs(vU.y))*(1.-vU.x*.75); vec4 o=tones(e,vC,.12,.3); gl_FragColor=vec4(o.rgb,1.);`);
  return new Layer(g, m, { aP: 4, aS: 4, aC: 4 }, cap, 8);
}

// ---------- solids with their own fixed light, so they read on every floor: chips, shots, crystals, thorns ----------
let solidMat = null;
/** geometry: painted (rigkit paint). aX,aY,aZ: rows of the placement matrix; aC: tint (only where the paint glows) + glow strength. */
export function solidLayer(geo, cap, order = 0) {
  solidMat ||= shader(`
attribute vec3 color; attribute float glow; attribute vec4 aX,aY,aZ,aC; varying vec3 vK,vN,vV,vO; varying float vG;
void main(){ vec4 q=vec4(position,1.); vec3 p=vec3(dot(aX,q),dot(aY,q),dot(aZ,q)); vec3 a=vec3(aX.x,aY.x,aZ.x),b=vec3(aX.y,aY.y,aZ.y),c=vec3(aX.z,aY.z,aZ.z);
 vN=a*normal.x/max(dot(a,a),1e-8)+b*normal.y/max(dot(b,b),1e-8)+c*normal.z/max(dot(c,c),1e-8); vV=cameraPosition-p; vO=position+vec3(aC.a*.13);
 vK=color*mix(vec3(1.),aC.rgb,clamp(glow>1.?2.-glow:glow*50.,0.,1.)); vG=glow*aC.a; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `
uniform sampler2D uN; varying vec3 vK,vN,vV,vO; varying float vG;
void main(){ vec3 n=normalize(vN),v=normalize(vV); vec4 t=texture2D(uN,vO.xy*.4+vO.zx*.37); float l=max(0.,dot(n,vec3(.36,.8,.48))); float gr=.72+.42*t.a+.22*(t.r-.5),cr=smoothstep(.0,.12,t.g); vec3 k=vK*gr*mix(.8,1.,cr); float rim=pow(1.-max(0.,dot(n,v)),3.);
 float sp=pow(max(0.,dot(reflect(-vec3(.36,.8,.48),n),v)),14.); vec3 c=k*(vec3(.24,.28,.36)+vec3(1.,.88,.72)*l*1.05)*(1.-min(vG,1.)*.5)+vK*min(vG,2.)*(.58+.42*l)*(.85+.3*t.a)+((vK+.25)*sp*.28+vec3(.55,.68,.85)*rim*.22)*(1.-.75*min(vG,1.)); gl_FragColor=vec4(c,1.);`, { transparent: false, depthWrite: true, side: THREE.FrontSide });
  return new Layer(geo, solidMat, { aX: 4, aY: 4, aZ: 4, aC: 4 }, cap, order);
}
/** Spirits: a hooded shape of thin torn cloth, clear in the middle, brighter where it turns away. aC.w = how much it is there, 0..1. */
export function ghostLayer(cap) {
  const N = 12, R = [[0.36, 0.015, 0.02, 0.06], [0.3, 0.1, 0.1, 0.05], [0.18, 0.15, 0.16, 0.03], [0.05, 0.12, 0.12, 0], [-0.07, 0.25, 0.12, -0.03], [-0.25, 0.27, 0.12, -0.04], [-0.5, 0.215, 0.1, -0.04], [-0.8, 0.17, 0.075, -0.03], [-1.15, 0.13, 0.05, 0.02], [-1.6, 0.07, 0.02, 0.08]], p = [], q = [], ix = [];
  const tube = (rings, tails) => { const b = p.length / 3; rings.forEach((r, i) => { for (let k = 0; k < N; k++) { const a = k / N * Math.PI * 2; p.push((r[4] || 0) + Math.sin(a) * r[1], r[3] + Math.cos(a) * r[2], r[0]); q.push(tails(i)); } if (i) for (let k = 0; k < N; k++) { const A = b + (i - 1) * N + k, B = b + (i - 1) * N + (k + 1) % N; ix.push(A, B, A + N, B, B + N, A + N); } }); };
  tube(R, (i) => Math.max(0, (i - 4) / 5)); for (const s of [-1, 1]) tube([[0.56, 0.01, 0.01, 0.02, s * 0.2], [0.44, 0.045, 0.02, 0.04, s * 0.22], [0.36, 0.03, 0.025, 0.03, s * 0.25], [0.15, 0.055, 0.045, 0, s * 0.29], [-0.08, 0.07, 0.06, -0.03, s * 0.2], [-0.12, 0.07, 0.16, -0.12, s * 0.26]], (i) => (i > 3 ? 0.35 : 0));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('tq', new THREE.Float32BufferAttribute(q, 1)); g.setIndex(ix); g.computeVertexNormals();
  const m = shader(`
attribute float tq; attribute vec4 aX,aY,aZ,aC; uniform float uTime; varying vec3 vN,vV,vO; varying vec4 vC; varying float vT;
void main(){ vec3 q0=position; float w=tq*tq; q0.y+=sin(position.z*4.2+uTime*8.+aC.r*9.)*.13*tq; q0.x+=(sin(position.z*3.1+uTime*6.3)*.16+position.x*.5)*w; vec4 q=vec4(q0,1.); vec3 p=vec3(dot(aX,q),dot(aY,q),dot(aZ,q)); vN=vec3(dot(aX.xyz,normal),dot(aY.xyz,normal),dot(aZ.xyz,normal)); vV=cameraPosition-p; vO=position; vC=aC; vT=tq; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, `
uniform sampler2D uN; uniform float uTime; varying vec3 vN,vV,vO; varying vec4 vC; varying float vT;
void main(){ vec3 n=normalize(vN),v=normalize(vV); float f=abs(dot(n,v)),rim=pow(1.-f,1.6); vec4 t=texture2D(uN,vec2(vO.x*.55+.3,vO.z*.16+uTime*.05)),t2=texture2D(uN,vec2(vO.x*1.3,vO.z*.33+uTime*.09)); float hole=vT*1.05-.12-(t.r*.6+t2.b*.4); if(hole>0.||t.r<(1.-vC.a)*.9-.05)discard;
 float fold=t2.b; float lit=.55+.45*clamp(n.y,0.,1.); vec3 c=mix(vC.rgb*.16,vC.rgb*.78,clamp(rim*.9+fold*.32*lit,0.,1.)); float edge=smoothstep(-.09,0.,hole); c=mix(c,vC.rgb*.9,edge*.7);
 float eye=1.-smoothstep(.028,.045,length(vec2(abs(vO.x)-.055,vO.z-.27))); eye*=step(0.,vO.y); c=mix(c,vec3(.0,.012,.012),eye); gl_FragColor=vec4(c,clamp(.44+.46*rim+.2*fold+edge*.25+eye*.6,0.,.92)*(1.-vT*.5)*vC.a);`);
  return new Layer(g, m, { aX: 4, aY: 4, aZ: 4, aC: 4 }, cap, 4);
}
/** Write a placement: position, turn (radians, order YXZ), scale. */
export function putSolid(L, x, y, z, rx, ry, rz, sx, sy, sz, r, g, b, glow) {
  const i = L.next(); if (i < 0) return -1; const o = i * 4, X = L.aX, Y = L.aY, Z = L.aZ, C = L.aC, cx = Math.cos(rx), s1 = Math.sin(rx), cy = Math.cos(ry), s2 = Math.sin(ry), cz = Math.cos(rz), s3 = Math.sin(rz);
  X[o] = (cy * cz + s2 * s1 * s3) * sx; X[o + 1] = (s2 * s1 * cz - cy * s3) * sy; X[o + 2] = s2 * cx * sz; X[o + 3] = x;
  Y[o] = cx * s3 * sx; Y[o + 1] = cx * cz * sy; Y[o + 2] = -s1 * sz; Y[o + 3] = y;
  Z[o] = (cy * s1 * s3 - s2 * cz) * sx; Z[o + 1] = (cy * s1 * cz + s2 * s3) * sy; Z[o + 2] = cy * cx * sz; Z[o + 3] = z;
  C[o] = r; C[o + 1] = g; C[o + 2] = b; C[o + 3] = glow; return i;
}
