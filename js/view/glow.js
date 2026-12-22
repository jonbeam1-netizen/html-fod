// Soft glow on everything bright (flames, magic, hot metal) and darker corners. Done on the finished picture: it is copied, the bright parts are shrunk and blurred at a quarter size and less,
// then laid back over it in ONE pass. So the normal drawing, its smooth edges and its colours stay exactly as they are, and it costs next to nothing.
import * as THREE from '../../lib/three.module.min.js';
const VS = 'varying vec2 v; void main(){ v = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (fs, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 v; uniform sampler2D t; uniform vec2 px;\n' + fs, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, ...u }, depthTest: false, depthWrite: false, toneMapped: false, ...o });
export class Glow {
  constructor(renderer) {
    this.r = renderer; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad);
    const four = 'vec3 s(vec2 o){ return texture2D(t, v + o * px).rgb; } vec3 four(){ return (s(vec2(-1.,-1.)) + s(vec2(1.,-1.)) + s(vec2(-1.,1.)) + s(vec2(1.,1.))) * 0.25; }';
    this.pick = pass(four + 'void main(){ vec3 c = four(); float m = max(c.r, max(c.g, c.b)), k = smoothstep(0.74, 1.0, m); gl_FragColor = vec4(c * c * k, 1.0); }'); this.down = pass(four + 'void main(){ gl_FragColor = vec4(four(), 1.0); }'); this.up = pass(four + 'void main(){ gl_FragColor = vec4(four() * 0.85, 1.0); }', {}, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.lay = pass('uniform float k, edge; void main(){ vec2 q = (v - 0.5) * vec2(1.05, 0.95); float d = dot(q, q); gl_FragColor = vec4(texture2D(t, v).rgb * k, 1.0 - smoothstep(0.16, 0.62, d) * edge); }', { k: { value: 0.55 }, edge: { value: 0.55 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, transparent: true });
    this.rt = []; this.size = new THREE.Vector2(); this.v0 = new THREE.Vector2();
  }
  fit() { const s = this.r.getDrawingBufferSize(new THREE.Vector2()); if (s.equals(this.size)) return; this.size.copy(s); this.src?.dispose(); for (const t of this.rt) t.dispose(); this.src = new THREE.FramebufferTexture(s.x, s.y); this.src.minFilter = this.src.magFilter = THREE.LinearFilter; this.rt = [4, 8, 16, 32].map((d) => new THREE.WebGLRenderTarget(Math.max(2, s.x / d | 0), Math.max(2, s.y / d | 0), { depthBuffer: false, type: THREE.UnsignedByteType })); }
  go(mat, tex, to, spread = 1) { const i = tex.image; mat.uniforms.t.value = tex; mat.uniforms.px.value.set(spread / i.width, spread / i.height); this.quad.material = mat; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  /** Call right after the picture has been drawn to the screen. */
  draw() {
    this.fit(); const r = this.r, auto = r.autoClear, sh = r.shadowMap.autoUpdate, T = this.rt; r.autoClear = false; r.shadowMap.autoUpdate = false; r.copyFramebufferToTexture(this.src, this.v0); this.go(this.pick, this.src, T[0], 1.5); for (let i = 1; i < T.length; i++) this.go(this.down, T[i - 1].texture, T[i], 1); for (let i = T.length - 1; i > 0; i--) this.go(this.up, T[i].texture, T[i - 1], 1); this.go(this.lay, T[0].texture, null); r.autoClear = auto; r.shadowMap.autoUpdate = sh;
  }
}
