// The air torn by a blade: a thin ribbon laid exactly where the weapon really went, frame by frame. One draw for all heroes.
// Fed with the grip and the tip of every hero's weapon each frame (world places). It shows only while the tip moves fast, so no swing has to ask for it and it always sits on the steel.
// A move that strikes further than the steel (a spin, a great sweep) throws the air on: a torn outer part from the tip to where the blow really ends.
import * as THREE from '../../../lib/three.module.min.js';
import { U } from './layers.js';

const LIFE = 0.095, KEEP = 24, SUB = 4, MAX = 6, ROWS = MAX * (KEEP * SUB + 2), W = 3;
export class Ribbons {
  constructor() {
    this.pos = new Float32Array(ROWS * W * 3); this.dat = new Float32Array(ROWS * W * 4); this.col = new Float32Array(ROWS * W * 3); this.idx = new Uint16Array(ROWS * 12); const g = this.g = new THREE.BufferGeometry();
    this.at = [['position', this.pos, 3], ['aD', this.dat, 4], ['aC', this.col, 3]].map(([n, a, k]) => { const t = new THREE.BufferAttribute(a, k); t.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, t); return t; }); this.ix = new THREE.BufferAttribute(this.idx, 1); this.ix.setUsage(THREE.DynamicDrawUsage); g.setIndex(this.ix); g.setDrawRange(0, 0);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: U, vertexShader: 'attribute vec4 aD; attribute vec3 aC; varying vec4 vD; varying vec3 vC; void main(){ vD=aD; vC=aC; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      // age 0 at the blade, 1 at the end of its tail; v 0 near the grip, 1 at the tip, 2 where the thrown air ends. The tip edge is the sharp one, inwards it thins out to a few torn threads, outwards it breaks up.
      fragmentShader: `uniform sampler2D uN; varying vec4 vD; varying vec3 vC;
void main(){ float t=vD.x,v=vD.y,s=vD.z,k=vD.w; vec3 c; float a;
 if(v<=1.){ float n=texture2D(uN,vec2(s*.11,v*.45)).b,f=texture2D(uN,vec2(s*.3,v*.8)).r;
  float body=smoothstep(.1,.75,v*v*.75+n*.55-t*1.05+.12)*(1.-t)*.55; float edge=smoothstep(.88+t*.08,.96,v+(f-.5)*.1)*(1.-smoothstep(.1,.95,t+(n-.5)*.4));
  a=max(body,edge); c=mix(mix(vC*.75,vC,body*1.6),mix(vC,vec3(1.),.75),edge); }
 else { float w=v-1.; float n=texture2D(uN,vec2(s*.052,w*.30+.2)).b,f=texture2D(uN,vec2(s*.17,w*.55)).r,n2=texture2D(uN,vec2(s*.026+.4,.7)).r;
  float lim=.62+.5*n2-t*.25, e=lim-w; float streak=smoothstep(.46,.60,n*.80+f*.35-t*.35-w*.10); float crest=smoothstep(.0,.03,e)*smoothstep(.17,.04,e); a=(streak*.62+crest*smoothstep(.36,.50,f+n2*.2)*.6)*mix(1.05,.7,w)*smoothstep(0.,.03,e)*(1.-t)*(1.-t*.4)*smoothstep(.0,.22,t)*1.25; c=mix(vC*.8,mix(vC,vec3(1.),.5),crest*(.4+f)); }
 a*=k; if(a<.01)discard; gl_FragColor=vec4(c,a);
#include <colorspace_fragment>
}` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false; this.list = new Map(); this.now = 0;
  }
  /** Where this hero's weapon is now. who: any object (the hero's model). g, t: grip and tip. root: where he stands (his own walking does not count as a swing). reach: how far from him the blow really strikes (0 = only the steel). life: how long the air stays torn. */
  feed(who, g, t, root, color, dt, reach = 0, life = LIFE) {
    let r = this.list.get(who); if (!r) { if (this.list.size >= MAX) return; this.list.set(who, r = { p: [], s: 0, k: 0, lx: 0, ly: 0, lz: 0, c: color, fresh: true, life: LIFE, out: 0 }); }
    const lx = t.x - root.x, ly = t.y - root.y, lz = t.z - root.z, d = Math.hypot(lx - r.lx, ly - r.ly, lz - r.lz), v = r.fresh ? 0 : d / Math.max(0.004, dt); r.fresh = false; r.lx = lx; r.ly = ly; r.lz = lz; r.c = color; r.seen = true; r.life += (life - r.life) * Math.min(1, dt * 14);
    // slow = nothing, a real blow = all of it
    const want = Math.min(1, Math.max(0, (v - 7) / 7)), R = Math.hypot(lx, lz); r.k += (want - r.k) * Math.min(1, dt * (want > r.k ? 60 : 22)); r.s += d; r.out += ((reach > R ? reach - R : 0) * (R > 0.6 ? 1 : R / 0.6) - r.out) * Math.min(1, dt * 30);
    const near = r.p.length > 1 && Math.hypot(t.x - r.p[1].rx, t.y - r.p[1].ry, t.z - r.p[1].rz) < 0.12; /* hardly moved: the newest point just follows the blade */ const o = near ? r.p.shift() : r.p.length >= KEEP ? r.p.pop() : {}; o.rx = t.x; o.ry = t.y; o.rz = t.z; o.a = 0; o.k = r.k < 0.03 ? 0 : r.k; o.s = r.s; /* start a third up the blade */ o.bx = g.x + (t.x - g.x) * 0.34; o.by = g.y + (t.y - g.y) * 0.34; o.bz = g.z + (t.z - g.z) * 0.34; o.tx = g.x + (t.x - g.x) * 1.06; o.ty = g.y + (t.y - g.y) * 1.06; o.tz = g.z + (t.z - g.z) * 1.06;
    const q = R > 0.05 ? r.out / R : 0; o.ox = o.tx + lx * q; o.oz = o.tz + lz * q; o.oy = Math.max(0.12, o.ty - r.out * 0.16); r.p.unshift(o);
  }
  clear() { this.list.clear(); }
  update(dt) {
    let n = 0, q = 0; const P = this.pos, D = this.dat, C = this.col, X = this.idx;
    for (const [who, r] of this.list) {
      const p = r.p; if (!r.seen) { this.list.delete(who); continue; } r.seen = false; for (let i = 1; i < p.length; i++) p[i].a += dt; while (p.length > 1 && p[p.length - 1].a > r.life) p.pop(); if (p.length < 2) continue; let any = false; for (let i = 0; i < p.length; i++) if (p[i].k) any = true; if (!any) continue;
      const c = r.c, m = p.length - 1, end = Math.max(0.03, Math.min(r.life, p[m].a)), wide = r.out > 0.12; let first = true;
      for (let i = 0; i < m; i++) { const A = p[Math.max(0, i - 1)], B = p[i], E = p[i + 1], F = p[Math.min(m, i + 2)], l1 = gap(A, B), dl = gap(B, E), l2 = gap(E, F), g1 = dl / (l1 + dl), g2 = dl / (l2 + dl); for (let j = 0; j < (i === m - 1 ? SUB + 1 : SUB); j++) {
        const f = j / SUB, f2 = f * f, f3 = f2 * f, h1 = (f3 - 2 * f2 + f) * g1, h2 = (f3 - f2) * g2, w0 = -h1, w1 = 2 * f3 - 3 * f2 + 1 - h2, w2 = 3 * f2 - 2 * f3 + h1, w3 = h2, /* the curve through uneven steps */ a = Math.min(1, (B.a + (E.a - B.a) * f) / end), k = B.k + (E.k - B.k) * f, s = B.s + (E.s - B.s) * f;
        let o = n * 3; P[o] = A.bx * w0 + B.bx * w1 + E.bx * w2 + F.bx * w3; P[o + 1] = A.by * w0 + B.by * w1 + E.by * w2 + F.by * w3; P[o + 2] = A.bz * w0 + B.bz * w1 + E.bz * w2 + F.bz * w3; P[o + 3] = A.tx * w0 + B.tx * w1 + E.tx * w2 + F.tx * w3; P[o + 4] = A.ty * w0 + B.ty * w1 + E.ty * w2 + F.ty * w3; P[o + 5] = A.tz * w0 + B.tz * w1 + E.tz * w2 + F.tz * w3;
        P[o + 6] = A.ox * w0 + B.ox * w1 + E.ox * w2 + F.ox * w3; P[o + 7] = A.oy * w0 + B.oy * w1 + E.oy * w2 + F.oy * w3; P[o + 8] = A.oz * w0 + B.oz * w1 + E.oz * w2 + F.oz * w3;
        for (let h = 0; h < W; h++) { const e = (n + h) * 4, u = (n + h) * 3; D[e] = a; D[e + 1] = h; D[e + 2] = s; D[e + 3] = k; C[u] = c[0]; C[u + 1] = c[1]; C[u + 2] = c[2]; }
        if (!first) { const v = n; X[q++] = v - 3; X[q++] = v - 2; X[q++] = v; X[q++] = v - 2; X[q++] = v + 1; X[q++] = v; if (wide) { X[q++] = v - 2; X[q++] = v - 1; X[q++] = v + 1; X[q++] = v - 1; X[q++] = v + 2; X[q++] = v + 1; } } first = false; n += W; } }
    }
    this.mesh.visible = q > 0; this.g.setDrawRange(0, q); if (q) { for (const t of this.at) t.needsUpdate = true; this.ix.needsUpdate = true; }
  }
  dispose() { this.g.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}
const gap = (a, b) => Math.hypot(a.tx - b.tx, a.ty - b.ty, a.tz - b.tz) + 1e-4;
