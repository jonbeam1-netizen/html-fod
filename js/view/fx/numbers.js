// Damage numbers and short floating words. All letters come from one small picture made at the start; the whole lot is one draw call.
// New numbers look for a free spot near the hit, so they spread out instead of piling up.
import * as THREE from '../../../lib/three.module.min.js';
import { Layer } from './layers.js';
const CHARS = '0123456789+-!?.,%\' :ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz()x/*', CW = 64, CH = 80, COLS = 16;
export class Numbers {
  constructor(camera, cap = 40) {
    this.cam = camera; this.cap = cap; this.list = Array.from({ length: cap }, () => ({ live: false, x: 0, y: 0, z: 0, t: 0, dur: 1, big: false, r: 1, g: 1, b: 1, txt: '', w: 0, ox: 0, oy: 0, nx: 0, ny: 0, size: 0 }));
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 512); g.font = '800 58px "Segoe UI","Roboto","Helvetica Neue",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.lineWidth = 11; g.globalCompositeOperation = 'lighten';
    this.adv = {}; this.idx = {}; for (let i = 0; i < CHARS.length; i++) { const ch = CHARS[i], x = (i % COLS + 0.5) * CW, y = Math.floor(i / COLS) * CH + 60; this.idx[ch] = i; this.adv[ch] = (g.measureText(ch).width + 1) / CH; g.strokeStyle = '#0f0'; g.strokeText(ch, x, y); g.fillStyle = '#ff0'; g.fillText(ch, x, y); }
    const tex = this.tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 1;
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]);
    const m = this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { tex: { value: tex }, asp: { value: 1 } }, vertexShader: `
attribute vec4 aP,aO,aU,aC; uniform float asp; varying vec2 vU; varying vec4 vC; varying float vY;
void main(){ vec4 c=projectionMatrix*viewMatrix*vec4(aP.xyz,1.); vec2 o=aO.xy+position.xy*aO.zw; c.xy+=vec2(o.x/asp,o.y)*c.w; c.z=0.; vU=vec2(aU.x+(position.x+.5)*${(CW / 1024).toFixed(5)},aU.y+position.y*${(CH / 512).toFixed(5)}); vC=aC; vY=position.y; gl_Position=c; }`, fragmentShader: `
uniform sampler2D tex; varying vec2 vU; varying vec4 vC; varying float vY; void main(){ vec2 t=texture2D(tex,vU,-.6).rg; if(t.g<.02)discard; vec3 c=mix(vC.rgb*vC.rgb*.75,mix(vC.rgb,vec3(1.),.25),smoothstep(.2,.75,vY)); gl_FragColor=vec4(mix(vec3(.004,.003,.006),c,t.r),t.g*vC.a);
 #include <colorspace_fragment>
}` });
    this.L = new Layer(q, m, { aP: 4, aO: 4, aU: 4, aC: 4 }, cap * 7, 20); this.v = new THREE.Vector3();
  }
  add(x, y, z, text, c, big, rnd) {
    let s = null, old = null; for (const n of this.list) { if (!n.live) { s = n; break; } if (!n.big && (!old || n.t / n.dur > old.t / old.dur)) old = n; } s ||= old || this.list[0];
    const txt = typeof text === 'number' ? String(Math.round(text)) : String(text); let w = 0; for (let i = 0; i < txt.length; i++) w += this.adv[txt[i]] || 0.4;
    s.live = true; s.x = x; s.y = y; s.z = z; s.t = 0; s.big = !!big; s.dur = big ? 0.95 : 0.62; s.txt = txt; const vh = typeof innerHeight === 'number' ? Math.max(200, innerHeight) : 900; s.size = big ? Math.max(0.105, Math.min(0.17, 62 / vh)) : Math.max(0.066, Math.min(0.115, 42 / vh)); /* never smaller than about 21 pixels: phones */ s.w = w * s.size; s.r = c[0]; s.g = c[1]; s.b = c[2];
    // look for a free spot on the screen
    const v = this.v.set(x, y, z).project(this.cam), asp = this.cam.aspect, px = v.x * asp, py = v.y; let best = 1e9, bx = 0, by = 0; const side = rnd() < 0.5 ? -1 : 1, hh = s.size * 0.62;
    for (let k = 0; k < 11; k++) { const ring = k === 0 ? 0 : k < 6 ? 1 : 2, a = ring === 0 ? 0 : (k * 2.4) * side, ox = Math.sin(a) * ring * (s.w * 0.55 + 0.04), oy = (ring ? 0.35 + 0.65 * Math.abs(Math.cos(a)) : 0) * ring * hh * 1.15; let hit = ring * 0.002;
      for (const n of this.list) { if (!n.live || n === s) continue; const dx = Math.abs(n.nx - px - ox), dy = Math.abs(n.ny - py - oy), mx = (n.w + s.w) * 0.5 + 0.008, my = (n.size + s.size) * 0.33; if (dx < mx && dy < my) hit += (1 - dx / mx) * (1 - dy / my) * (1.2 - n.t / n.dur); }
      if (hit < best) { best = hit; bx = ox; by = oy; if (hit < 0.003) break; } }
    s.ox = bx; s.oy = by; s.nx = px + bx; s.ny = py + by;
  }
  clear() { for (const n of this.list) n.live = false; }
  update(dt) {
    const L = this.L, asp = this.cam.aspect; this.mat.uniforms.asp.value = asp; L.begin();
    for (const n of this.list) {
      if (!n.live) continue; n.t += dt; if (n.t >= n.dur) { n.live = false; continue; } const f = n.t / n.dur;
      const rise = (1 - Math.pow(1 - f, 2.2)) * (n.big ? 0.1 : 0.075), pop = n.big ? 1 + 0.75 * Math.max(0, 1 - n.t / 0.11) : 1 + 0.25 * Math.max(0, 1 - n.t / 0.07), al = f > 0.78 ? (1 - f) / 0.22 : 1, sz = n.size * pop, oy = n.oy + rise;
      const v = this.v.set(n.x, n.y, n.z).project(this.cam); n.nx = v.x * asp + n.ox; n.ny = v.y + oy; if (v.z > 1) continue;
      let cx = n.ox - n.w * pop / 2; for (let i = 0; i < n.txt.length; i++) { const ch = n.txt[i], id = this.idx[ch], ad = (this.adv[ch] || 0.4) * sz; if (id !== undefined && ch !== ' ') { const k = L.next(); if (k < 0) break; const o = k * 4;
        L.aP[o] = n.x; L.aP[o + 1] = n.y; L.aP[o + 2] = n.z; L.aO[o] = cx + ad / 2; L.aO[o + 1] = oy; L.aO[o + 2] = sz * CW / CH; L.aO[o + 3] = sz; L.aU[o] = (id % COLS) * CW / 1024; L.aU[o + 1] = 1 - (Math.floor(id / COLS) + 1) * CH / 512; L.aC[o] = n.r; L.aC[o + 1] = n.g; L.aC[o + 2] = n.b; L.aC[o + 3] = al; } cx += ad; }
    }
    L.end();
  }
  dispose() { this.tex.dispose(); this.L.dispose(); }
}
