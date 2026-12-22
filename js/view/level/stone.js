// The one material everything in a level is made of, and the pool of light around the hero.
// It adds to three's Lambert: stone, wood and metal surfaces from one shared stack of pictures, chipped and worn edges, grime in
// the joints, moss and damp, torch light looked up for every dot of the screen, glow, and a hole that opens in walls standing
// between the camera and the hero.
import * as THREE from '../../../lib/three.module.min.js';

export const TORCH_REACH = 13.37;   // real torch lights carry this odd reach as a mark: the level itself skips them, its torch light comes from the light map
export const SHEETS = 10, SHEET = 512;

// ---- the shared pictures: loaded once, plain grey until they are here ----
const stack = (data, n) => { const t = new THREE.DataArrayTexture(data, n, n, SHEETS); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = n > 1 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = n > 1; t.anisotropy = n > 1 ? 4 : 1; t.needsUpdate = true; return t; };
const SURF = { uTex: { value: stack(new Uint8Array(SHEETS * 4).fill(128), 1) }, uNrm: { value: stack(new Uint8Array(SHEETS * 4).fill(128), 1) } }, wait = {};
async function picture(file) {
  const r = await fetch(new URL('../../../assets/level/' + file, import.meta.url)); if (!r.ok) throw new Error(file + ' ' + r.status);
  const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = document.createElement('canvas'); c.width = SHEET; c.height = SHEET * SHEETS; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); b.close(); return new Uint8Array(x.getImageData(0, 0, SHEET, SHEET * SHEETS).data.buffer);
}
/** Fetch the surfaces (once). Levels built before they arrive simply get them a moment later. Phones skip the relief. */
export function loadSurfaces(quality = 2) {
  const get = (file, u) => (wait[file] ||= picture(file).then((d) => { const old = u.value; u.value = stack(d, SHEET); if (quality === 0) u.value.onUpdate = function () { this.image.data = null; this.onUpdate = null; }; old.dispose(); }).catch((e) => { console.warn('level surface missing', e); wait[file] = null; }));
  return Promise.all([get('surf.webp', SURF.uTex), quality > 0 ? get('relief.jpg', SURF.uNrm) : null]);
}

/** The graphics were reset: fetch the pictures again. */
export const surfacesAgain = (quality) => { for (const k in wait) delete wait[k]; return loadSurfaces(quality); };

/** Per level: clock, hero, light pool, light map, what grows on the stone (uGrow = colour, uEmber = its glow). */
const ALL = new THREE.DataTexture(new Uint8Array([0, 255, 0, 255]), 1, 1); ALL.needsUpdate = true;   // nothing hidden, no wall sunk (town, pictures)
/** Walls that sink (js/play/sight.js says which): everything above the low line slides down with the coping on top. edir.w tells what a corner belongs to: 1 or 0 anything, .63 wall, .39 an arch over a doorway, .27 hung on a wall (these two fade instead). */
const SINK_V = `float sk=abs(edir.w); vCut=0.; if(sk>.2&&sk<.9){ vec4 sv=texture2D(uSee,position.xz*uSeeK); if(sk>.5){ float dn=2.1*sv.r, y=position.y; if(y>0.) transformed.y=max(min(y,2.65-dn),y-dn); } else vCut=sk>.33?sv.r:smoothstep(.06,.3,sv.b); }`;
/** The fog of war for everything of stone: never seen = dark drifting mist, seen before = dim and grey, in sight = as it is. */
export const FOG_F = `vec3 fogWar(vec3 c,vec2 p,float t){ float k=texture2D(uSee,p*uSeeK).g; float m=sin(p.x*.9+sin(p.y*.7+t*.21)*1.6+t*.13)*.5+sin(p.y*1.3+sin(p.x*.8-t*.17)*1.4)*.5; k=clamp(k+m*.07*(1.-abs(k*2.-1.)),0.,1.); float a=smoothstep(.04,.46,k), b=smoothstep(.54,.96,k); float g=dot(c,vec3(.3,.59,.11)); vec3 old=mix(vec3(g),c,.45)*vec3(.3,.33,.4); return mix(uMist*(.75+.35*m),mix(old,c,b),a); }`;
export const makeUniforms = () => ({ uSee: { value: ALL }, uSeeK: { value: new THREE.Vector2(1, 1) }, uMist: { value: new THREE.Color(0.006, 0.007, 0.01) }, uTime: { value: 0 }, uHero: { value: new THREE.Vector3() }, uPool: { value: new THREE.Vector2(6, 19) }, uFar: { value: 0.3 }, uBake: { value: 1 }, uWet: { value: 0 }, uL0: { value: null }, uL1: { value: null }, uGrid: { value: new THREE.Vector2(1, 1) }, uGrow: { value: new THREE.Color() }, uEmber: { value: new THREE.Color(0, 0, 0) }, uFlood: { value: 0 }, uDeep: { value: new THREE.Color() }, uSheen: { value: new THREE.Color() }, uWade: { value: 0 }, uGrime: { value: new THREE.Color(0.3, 0.27, 0.24) }, uEmblem: { value: null }, uEmAt: { value: new THREE.Vector4(0, 0, 1, 0) }, uEmCol: { value: new THREE.Color() }, uEmHot: { value: new THREE.Color(0, 0, 0) }, ...SURF });
const swap = (s, a, b) => { if (!s.includes(a)) throw new Error('shader text not found: ' + a.slice(0, 40)); return s.replace(a, () => b); };

/** cut: see-through near the hero. emblem: a boss floor with a carved sign (uEmblem). userData.u.uGlowK dims the glow. */
export function levelMaterial(U, { cut = false, quality = 2, emblem = false, flood = false, side = THREE.FrontSide } = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side }), own = { uGlowK: { value: 1 } }; m.userData.u = own;
  const def = (cut ? '#define L_CUT\n' : '') + (quality > 0 ? '#define L_FINE\n' : '') + (emblem ? '#define L_EMBLEM\n' : '') + (flood ? '#define L_FLOOD\n' : '');
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, own);
    let v = s.vertexShader, f = s.fragmentShader;
    v = swap(v, '#include <common>', `#include <common>\n${def}attribute vec4 mat,edir; uniform sampler2D uSee; uniform vec2 uSeeK; varying float vCut; varying vec3 vW,vMat; varying vec4 vEdge; varying float vGlow; varying vec2 vTUv; flat varying float vLayer;`);
    v = swap(v, '#include <color_vertex>', `vColor=vec4(color.rgb*color.rgb,1.);\n#ifdef USE_INSTANCING_COLOR\nvColor.xyz*=instanceColor.xyz;\n#endif\n vGlow=color.a*4.; vTUv=uv; vLayer=mat.x; vMat=mat.yzw/255.; vMat.y*=2.; vEdge=edir;`);
    v = swap(v, '#include <project_vertex>', `#include <project_vertex>\nvec4 lw=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nlw=instanceMatrix*lw;\n#endif\nvW=(modelMatrix*lw).xyz;`);
    v = swap(v, '#include <begin_vertex>', '#include <begin_vertex>\n#ifdef L_CUT\n' + SINK_V + '\n#endif');
    f = swap(f, '#include <common>', `#include <common>\n${def}uniform sampler2D uSee; uniform vec2 uSeeK; uniform vec3 uMist; varying float vCut; uniform float uTime,uFar,uBake,uWet,uGlowK,uFlood,uWade; uniform vec3 uDeep,uSheen, uEmHot,uHero,uGrow,uEmber,uGrime,uEmCol; uniform vec2 uPool,uGrid; uniform vec4 uEmAt; uniform sampler2D uL0,uL1,uEmblem; varying vec3 vW,vMat; varying vec4 vEdge; varying float vGlow; varying vec2 vTUv; flat varying float vLayer;
precision highp sampler2DArray; uniform sampler2DArray uTex,uNrm;
float bay(vec2 p){p=mod(floor(p),4.);float a=mod(p.x+p.y*2.+floor(p.y*.5)*3.,4.);return (a+mod(p.x*2.+p.y,2.)*.5+.3)/4.6;}
${FOG_F}`);
    f = swap(f, '#include <opaque_fragment>', 'outgoingLight=fogWar(outgoingLight,vW.xz,uTime);\n#include <opaque_fragment>');
    f = swap(f, '#include <color_fragment>', `#include <color_fragment>
#ifdef L_CUT
if(vCut>.01&&vW.y>.72&&vCut*1.02>bay(gl_FragCoord.xy))discard;
if(vW.y>.8){vec3 cr=uHero-cameraPosition,cp=vW-cameraPosition;float ct=dot(cp,cr)/dot(cr,cr);if(ct<.965){float cd=length(cp-cr*ct);if(smoothstep(.9,1.75,cd)<bay(gl_FragCoord.xy))discard;}}
#endif
vec3 tx=texture(uTex,vec3(vTUv,vLayer)).rgb; vec2 stp=(vW.xz+vW.y*.37)*.071;
#ifdef L_FINE
vec3 rel=texture(uNrm,vec3(vTUv,vLayer)).xyz; float hgt=rel.z, stain=texture(uNrm,vec3(stp,1.)).z*.6+texture(uNrm,vec3(stp.yx*2.3,2.)).z*.4;
#else
float hgt=clamp((tx.g-.32)*2.8,0.,1.), stain=clamp((texture(uTex,vec3(stp,5.)).g-.3)*2.2,0.,1.);
#endif
vec3 tv=tx*2.; diffuseColor.rgb*=tv*mix(tv,vec3(1.),.45)*mix(.78,1.16,stain);
float ed=vMat.y, chip=0., joint=0., gloss=0.;
if(vEdge.w>.5){ float rag=ed-.006-.085*max(0.,(.62-hgt)*(.35+stain)); chip=1.-smoothstep(0.,.028,rag); joint=1.-smoothstep(.0,.2,ed+(hgt-.5)*.17); float worn=smoothstep(.0,.03,rag)*(1.-smoothstep(.03,.1,rag))*smoothstep(.3,.75,hgt);
 float flo=step(.5,vLayer)*step(vLayer,1.5); diffuseColor.rgb*=mix(vec3(1.),uGrime*2.6,joint*mix(.5,vLayer>8.5?.0:.2,step(8.5,vLayer)+flo))*(1.+mix(.42,.22,flo)*worn)*(1.-mix(.3,.16,flo)*chip); }
float g=vMat.z; float grown=g>.01?smoothstep(.5,.7,g*.44+(stain-.5)*1.05+(.5-hgt)*.62+joint*.34):0.;
diffuseColor.rgb=mix(diffuseColor.rgb,uGrow*(.22+.95*tx.g)*(.75+.5*stain),grown*.8);
#ifdef L_FINE
{ float w=vMat.x*uWet*smoothstep(.25,.6,texture(uTex,vec3(stp*.43+.3,3.)).g*.2+stain*.8+.05); float pud=smoothstep(.5,.72,w*.62+(.5-hgt)*.16+(stain-.5)*1.05); gloss=max(pud,w*.28*smoothstep(.2,.8,hgt)); diffuseColor.rgb*=1.-.42*pud; rel.xy=mix(rel.xy,vec2(.5),pud*.82); gloss=gloss*(1.-grown*.8); }
#endif
#ifdef L_FLOOD
float wat=0.,shore=0.; if(vW.y<.09){ vec2 wp=vW.xz; float lie=sin(wp.x*.47+sin(wp.y*.39+1.7)*1.5)*.5+sin(wp.y*.61+sin(wp.x*.33)*1.7+2.1)*.5+sin(wp.x*1.7+wp.y*1.1+sin(wp.y*1.9)*.8)*.16; float dep=(uFlood-.5)*.11+lie*.05-(vW.y+.02)*.5-(hgt-.5)*.012; wat=smoothstep(0.,.006,dep)*step(.5,normalize(vNormal).y+normalize(vNormal).z); shore=wat*(1.-smoothstep(.004,.02,dep)); diffuseColor.rgb=mix(diffuseColor.rgb*mix(1.,.55,smoothstep(-.03,.0,dep)*step(vW.y,.09)),uDeep,wat*(.5+.45*smoothstep(0.,.045,dep))); gloss=0.; }
#endif
#ifdef L_EMBLEM
vec2 eq=(vW.xz-uEmAt.xy)*uEmAt.z; float inE=step(max(abs(eq.x),abs(eq.y)),.499)*step(.5,vEdge.w); vec4 es=texture2D(uEmblem,eq+.5)*inE; float cut0=smoothstep(.35,.62,es.r+(hgt-.5)*.22), fill=es.g*cut0*smoothstep(.12,.4,hgt+stain*.35); vec2 eg=vec2(texture2D(uEmblem,eq+.5+vec2(.0022,0.)).r-es.r,texture2D(uEmblem,eq+.5+vec2(0.,.0022)).r-es.r)*inE; diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.5*cut0),uEmCol*(.55+.9*tx.g),fill*.92); gloss=max(gloss,fill*.55);
#endif`);
    f = swap(f, '#include <emissivemap_fragment>', `
vec3 gN=inverseTransformDirection(normalize(vNormal),viewMatrix); 
#ifdef L_FINE
{vec3 tn=vec3(rel.x*2.-1.,1.-rel.y*2.,1.);tn.xy*=vLayer<.5?.72:1.1;vec3 dp1=dFdx(-vViewPosition),dp2=dFdy(-vViewPosition);vec2 du1=dFdx(vTUv),du2=dFdy(vTUv);vec3 p2=cross(dp2,normal),p1=cross(normal,dp1);vec3 T=p2*du1.x+p1*du2.x,B=p2*du1.y+p1*du2.y;float iv=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-12));normal=normalize(T*iv*tn.x+B*iv*tn.y+normal);}
#endif
vec3 nW=inverseTransformDirection(normal,viewMatrix); if(chip>0.)nW=normalize(nW+vEdge.xyz*chip*1.1);
#ifdef L_FLOOD
vec3 mir=vec3(0.); if(wat>.01){ vec2 q=vW.xz; vec2 rp=.022*vec2(sin(q.x*3.1+q.y*1.7+uTime*1.1)+sin(q.y*4.3-q.x*1.9-uTime*1.6)+.6*sin(q.x*9.+q.y*6.+uTime*2.6),cos(q.y*3.4-q.x*1.3+uTime*1.2)+cos(q.x*4.1+q.y*2.2-uTime*1.4)+.6*cos(q.y*8.5-q.x*7.+uTime*2.2)); vec2 to=q-uHero.xz; float dd=length(to); rp+=to/max(dd,.1)*sin(dd*10.-uTime*11.)*exp(-dd*.9)*.16*uWade; vec3 wn=normalize(vec3(rp.x,1.,rp.y)),vd=normalize(cameraPosition-vW),R=reflect(-vd,wn); nW=normalize(mix(nW,wn,wat));
 vec3 far2=texture2D(uL0,(q+R.xz/max(R.y,.35)*2.3)*uGrid).rgb; float fr=.35+.65*pow(1.-max(dot(wn,vd),0.),3.), wv=.5+.5*sin(q.y*8.5+sin(q.x*1.9+uTime*.7)*1.6-uTime*1.3+rp.y*30.), gl=wv*wv*(.55+.45*sin(q.x*2.7+sin(q.y*2.1-uTime*.8)*1.4)); float lm=max(far2.r,max(far2.g,far2.b)); vec3 li=mix(far2/max(lm,.02),vec3(1.,.86,.66),.14)*lm*lm; mir=wat*fr*(li*(.1+.24*gl)+uSheen*(.08+.07*gl))+shore*uSheen*.05; }
#endif
#ifdef L_EMBLEM
nW=normalize(nW+vec3(eg.x,0.,eg.y)*2.6);
#endif
normal=normalize((viewMatrix*vec4(nW,0.)).xyz);
vec2 lp=(vW.xz+gN.xz*.55)*uGrid; vec4 f0=texture2D(uL0,lp); vec3 bl=f0.rgb, bd=texture2D(uL1,lp).xyz; bd.y-=vW.y; bd=normalize(bd+vec3(0.,.001,0.));
float flat1=smoothstep(.35,.8,gN.y), ao=mix(clamp(.5+vW.y*.34,.4,1.),vW.y<.32?f0.a:1.,flat1)*clamp(1.+vW.y*.24,.3,1.);
float fl=uBake*(1.+.07*sin(uTime*9.+vW.x*.31+vW.z*.23)+.05*sin(uTime*17.3+vW.x*.17-vW.z*.41));
float bn=max(dot(nW,bd),0.);
totalEmissiveRadiance+=diffuseColor.rgb*(bl*fl*(.2+1.1*bn)*mix(ao,1.,.4)+vGlow*uGlowK*1.6)+uEmber*grown*joint*joint*joint*(.55+.45*sin(uTime*1.3+vW.x*1.7+vW.z*1.1));
#ifdef L_EMBLEM
totalEmissiveRadiance+=uEmHot*fill*fill*smoothstep(.5,.78,stain+(.5-hgt)*.25+.1*sin(uTime*.8+length(eq)*9.));
#endif
float hd=distance(vW.xz,uHero.xz); float pool=mix(1.,uFar,smoothstep(uPool.x,uPool.y,hd));
#ifdef L_FLOOD
totalEmissiveRadiance+=mir*(.35+.65*pool);
#endif
#ifdef L_FINE
if(gloss>.02){vec3 vd=normalize(cameraPosition-vW),hv=normalize(bd+vd);totalEmissiveRadiance+=bl*fl*gloss*pow(max(dot(nW,hv),0.),mix(10.,70.,gloss))*step(0.01,bn)*1.5+vec3(.05,.06,.075)*gloss*pool*pow(1.-max(dot(nW,vd),0.),3.);}
#endif`);
    let L = THREE.ShaderChunk.lights_fragment_begin;
    L = swap(L, 'getPointLightInfo( pointLight, geometryPosition, directLight );', `getPointLightInfo( pointLight, geometryPosition, directLight ); if(abs(pointLight.distance-${TORCH_REACH})<.01) directLight.color=vec3(0.);`);
    L = swap(L, 'getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=pool;');
    f = swap(f, '#include <lights_fragment_begin>', L);
    f = swap(f, '#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=ao*mix(.6,1.,pool); reflectedLight.directDiffuse*=mix(ao,1.,.35);');
    s.vertexShader = v; s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'fodLevel' + def; return m;
}
/** The shadow of a wall sinks with it. */
export function sinkShadow(U) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uSee: U.uSee, uSeeK: U.uSeeK }); s.vertexShader = swap(swap(s.vertexShader, '#include <common>', '#include <common>\nattribute vec4 edir; uniform sampler2D uSee; uniform vec2 uSeeK; varying float vCut;'), '#include <begin_vertex>', '#include <begin_vertex>\n' + SINK_V + '\nif(vCut>.5&&position.y>.7)transformed.y=.0;'); }; m.customProgramCacheKey = () => 'fodSink'; return m;
}
