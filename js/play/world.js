// The picture: renderer, camera, light mood, the floor that is built, the effects. Nothing in here decides anything.
import * as THREE from '../../lib/three.module.min.js';
import * as levels from '../view/level.js';
import { createFx } from '../view/fx.js';
import { Glow } from '../view/glow.js';
import { createHero } from '../view/heroes.js';
import { setModelQuality } from '../view/model.js';
import { setGearQuality, setPictureRenderer } from '../view/gear.js';
import { createNpc } from '../view/npcs.js';
import { createMonster } from '../view/monsters.js';
import { ROSTER } from '../data/monsters.js';
import { Mobs } from './mobs.js';
import { createShows } from './shows.js';
import { cellOf, walkable } from '../world/grid.js';
import { damp, clamp, lerp } from '../core/util.js';
const CAM = { x: 0, y: 14.1, z: 9.5, fov: 38 };
const COARSE = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
/** 0 phone, 1 middle, 2 full: from the settings, or by itself. Known before anything is loaded. */
export const qualityOf = (settings) => ({ low: 0, mid: 1, high: 2 })[settings.quality] ?? (COARSE ? 0 : 2);
export class World {
  constructor(canvas, settings) {
    this.auto = COARSE ? 0 : 2; this.settings = settings; this.q = this.pick(settings.quality); this.coarse = COARSE;
    const R = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.q > 0, powerPreference: 'high-performance' }); levels.setupRenderer(R, this.q); setPictureRenderer(R); setGearQuality(this.q); setModelQuality(this.q); this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(CAM.fov, 1, 1, 90); this.look = new THREE.Vector3(); this.cx = this.cz = 0; this.camera.position.set(CAM.x, CAM.y, CAM.z); this.camera.lookAt(0, 0.4, 0);
    this.fx = createFx(this.scene, this.camera, { quality: this.q }); let mobs = null; this.shows = createShows(this.fx, () => mobs); const at = (v) => (x, z) => this.level && v(cellOf(this.plan, x, z)); mobs = this.mobs = new Mobs(this.scene, this.fx, { seen: (x, z) => { const v = World.v.set(x, 0.9, z).project(this.camera); return Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.3; }, play: (n, o) => this.audio?.play(n, o), camQ: this.camera.quaternion, solid: at((c) => c !== 1 && c !== 2), pit: at((c) => c === 2), cue: (n, x, y, z, k) => this.cue(n, x, y, z, k) });
    this.npcs = []; this.level = null; this.known = new Set(); this.time = 0; this.fps = 60; this.low = 0; this.slowmo = 0; this.size(); addEventListener('resize', () => this.size());
    canvas.addEventListener('webglcontextrestored', () => { this.level?.group.removeFromParent(); setTimeout(() => { levels.surfacesAgain(this.q); this.back?.(); }, 0); }); // a phone that was away for long may have lost its pictures
  }
  /** A boss put its foot down, dropped a piece, fell: dust, a shake and a thud, less when it is far away. */
  cue(n, x, y, z, k = 1) { if (n === 'gone' || n === 'burst') return; const d = Math.hypot(x - this.cx, z - this.cz), near = clamp(1.3 - d / 16, 0, 1); this.fx.dust({ x, z, kind: 'land', n: n === 'step' ? 0.5 : 0.8, pow: 0.7 + k * 0.5 }); if (near > 0) this.fx.shake((n === 'step' ? 0.05 : 0.14) * k * near); this.audio?.play(n === 'step' ? 'step_heavy' : 'crash', { x, z, vol: (n === 'step' ? 0.4 : 0.55) * k }); }
  /** The pictures and pieces floors are made of; wait for it before the first floor. */
  ready() { return levels.loadLevelAssets?.(this.q); }
  pick(q) { return { low: 0, mid: 1, high: 2 }[q] ?? this.auto; }
  setQuality(q) { this.q = this.pick(q); setGearQuality(this.q); setModelQuality(this.q); this.size(); }
  size() { const w = innerWidth, h = innerHeight, cap = [1.25, 1.5, 2][this.q]; this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, cap) * (this.scale || 1)); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.fov = w / h < 1.2 ? 52 : CAM.fov; this.camera.updateProjectionMatrix(); }
  hero(cls) { const m = createHero(cls); this.scene.add(m.root); return m; }
  load(plan, info, game) {
    this.unload(); this.plan = plan; levels.atmosphere(this.scene, info.theme); this.level = levels.buildLevel(plan, { quality: this.q }); this.scene.add(this.level.group); if (this.level.sun && !this.level.sun.parent) this.scene.add(this.level.sun, this.level.sun.target);
    for (const n of plan.npcs || []) { const m = createNpc(n.id); m.root.position.set(n.x, 0, n.z); m.root.rotation.y = n.a; this.scene.add(m.root); this.npcs.push(m); }
    this.fx.setFloor?.(plan); this.fx.setStone?.({ crypt: '#50525c', hell: '#5a3a32', abyss: '#4a4468', blight: '#4c5844', dread: '#3a3036', town: '#5a564c' }[info.theme]); this.warm(plan, info);
  }
  /** Draw one of everything once behind the loading screen, so nothing has to be prepared in the middle of a fight. */
  warm(plan, info) {
    const x = plan.start.x, z = plan.start.z, l = []; this.camera.position.set(x, CAM.y, z + CAM.z); this.camera.lookAt(x, 0.6, z); try {
      const R = ROSTER[info.theme], T = info.kind === 'town' ? [] : [...new Set([...['fodder', 'normal', 'tough'].flatMap((k) => (R?.[k] || []).map((e) => e[0])), ...(info.boss ? [info.boss] : [])])].filter((t) => !this.known.has(t));
      T.forEach((t, i) => { this.known.add(t); const m = createMonster(t); m.root.position.set(x + (i % 5) * 1.5 - 3, 0, z - Math.floor(i / 5) * 1.5); this.scene.add(m.root); m.update(0.016, { state: 'idle', t: 0 }); l.push(m); });
      if (!this.fxWarm) { this.fxWarm = true; for (const k of ['bone', 'flesh', 'spark', 'void', 'venom', 'wood', 'rock', 'ember']) this.fx.burst(k, { x, y: 1, z, a: 0, n: 1, pow: 1 }); this.fx.number(x, 2, z, '12', {}); this.fx.dust({ x, z, kind: 'land' }); this.fx.update(0.016, 0); }
      this.level.update(0.016, 0, x, z, 0); const off = []; if (!this.meshWarm) { this.meshWarm = true; this.scene.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine) && !o.isLight && (!o.visible || o.frustumCulled)) { off.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; } }); }
      this.renderer.render(this.scene, this.camera); for (const [o, v, f] of off) { o.visible = v; o.frustumCulled = f; }
    } catch (e) { console.warn('warm up', e.message); } for (const m of l) { m.root.removeFromParent(); m.dispose?.(); } this.fx.clear();
  }
  unload() { for (const n of this.npcs) { n.root.removeFromParent(); n.dispose?.(); } this.npcs = []; if (this.level) { this.level.group.removeFromParent(); this.level.sun?.removeFromParent(); this.level.dispose(); this.level = null; } }
  /** Put the camera on the hero at once (after a jump to somewhere else). */
  snap(H) { this.cx = H.x; this.cz = H.z; this.meet = null; }
  /** First sight of a boss: the camera sinks behind the hero, looks up at it while it roars, and climbs back. North stays up, so walking still feels the same. */
  lookUp(H, b) {
    if (b.z > H.z - 2 || Math.abs(b.x - H.x) > 9) return false; let back = 0; while (back < 8 && walkable(this.plan, H.x - 1.8, H.z + back + 1)) back += 0.5; if (back < 3.5) return false;
    this.meet = { t: 0, dur: 3, x: b.x, z: b.z, back }; return true;
  }
  /** Where the mouse points on the floor, from screen coordinates 0..1. */
  ground(u, v, out) { this.camera.updateMatrixWorld(); const V = World.v.set(u * 2 - 1, 1 - v * 2, 0.5).unproject(this.camera).sub(this.camera.position), k = (0.9 - this.camera.position.y) / Math.min(-0.01, V.y); out.x = this.camera.position.x + V.x * k; out.z = this.camera.position.z + V.z * k; return out; }
  update(dt, game) {
    this.time += dt; const H = game.hero; if (!H || !this.level) return; const A = game.input.aimOn && game.input.mode === 'kb' ? Math.min(1, (game.input.aimD || 0) / 9) : 0, B = game.boss && game.bossAt, bd = B ? Math.hypot(B.x - H.x, B.z - H.z) : 99, lean = bd < 16 ? Math.min(innerHeight < 520 ? 3.3 : 2.4, bd * (innerHeight < 520 ? 0.4 : 0.3)) / Math.max(bd, 0.1) : 0, lx = Math.sin(H.aimA) * A * 0.9 + (lean && (B.x - H.x) * lean), lz = Math.cos(H.aimA) * A * 0.7 + (lean && (B.z - H.z) * lean); this.lx = damp(this.lx || 0, lx, 5, dt); this.lz = damp(this.lz || 0, lz, 5, dt); this.cx = damp(this.cx, H.x + this.lx, 9, dt); this.cz = damp(this.cz, H.z + this.lz, 9, dt);
    const o = this.fx.offset, k = game.settings.shake ?? 1, z = this.zoom = damp(this.zoom || 1, (game.boss ? 1.22 : game.area?.kind === 'town' ? 1.2 : 0.88) * (innerHeight < 520 ? (game.boss ? 0.84 : 0.93) : 1), 1.6, dt); this.camera.position.set(this.cx + CAM.x + o.x * k, CAM.y * z + o.y * k, this.cz + CAM.z * z + o.z * k); this.camera.quaternion.setFromRotationMatrix(World.m.lookAt(World.a.set(CAM.x, CAM.y, CAM.z), World.b.set(0, 0.6, 0), World.up));
    const M = this.meet; if (M) {
      M.t += dt; const s = (v) => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }, w = s(M.t / 0.6) * s((M.dur - M.t) / 0.7), C = this.camera, far = Math.hypot(M.x - this.cx, M.z - this.cz); if (M.t >= M.dur) this.meet = null;
      World.q.copy(C.quaternion); World.c.set(this.cx - 1.8 + o.x * k, 3.3 + (8 - M.back) * 0.35 + o.y * k, this.cz + M.back); C.quaternion.setFromRotationMatrix(World.m.lookAt(World.c, World.a.set(lerp(this.cx, M.x, 0.55), 1.15 + Math.min(0.6, far * 0.06), lerp(this.cz, M.z, 0.55)), World.up)); World.q.slerp(C.quaternion, w); C.quaternion.copy(World.q); C.position.lerp(World.c, w);
    }
    this.level.update(dt, game.clock || 0, H.x, H.z, H.y); for (const n of this.npcs) { n.root.visible = !game.sight || game.sight.sees(n.root.position.x, n.root.position.z); n.update(dt, this.time, H); } this.fx.update(dt, this.time);
  }
  draw() { if (!this.level) return; this.renderer.render(this.scene, this.camera); this.info = { calls: this.renderer.info.render.calls, tris: this.renderer.info.render.triangles }; if (this.q > 0 && this.settings.glow !== false) (this.glow ||= new Glow(this.renderer)).draw(); }
  /** Too slow for a while: draw fewer dots before anything else. */
  watch(dt) { this.fps = damp(this.fps, 1 / Math.max(dt, 0.001), 1, dt); if (this.settings.quality !== 'auto') return; this.low = this.fps < 42 ? this.low + dt : Math.max(0, this.low - dt); if (this.low > 3 && (this.scale || 1) > 0.6) { this.scale = clamp((this.scale || 1) - 0.12, 0.6, 1); this.low = 0; this.size(); } }
}
World.v = new THREE.Vector3(); World.m = new THREE.Matrix4(); World.a = new THREE.Vector3(); World.b = new THREE.Vector3(); World.up = new THREE.Vector3(0, 1, 0); World.c = new THREE.Vector3(); World.q = new THREE.Quaternion();
