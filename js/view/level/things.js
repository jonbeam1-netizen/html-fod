// The things in a level that can change: barrels that burst, chests that open, shrines, the waypoint, the way down, cracked walls, traps.
import * as THREE from '../../../lib/three.module.min.js';
import { Baker } from './bake.js';
import { getPiece, PAL } from './pieces.js';
import { skinId } from './skins.js';
import { levelMaterial } from './stone.js';
import { makeFlames, makeJets } from './lights.js';
import { CELL } from '../../world/grid.js';
import { trapTime, REAP } from '../../world/traps.js';

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0);
const single = (piece) => { const b = new Baker(piece.n + 3); b.add(piece, 0, 0, 0); return b.build(); };
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export class Things {
  constructor(plan, U, quality, mood, secret = () => false) {
    this.secret = secret; this.hidden = [];
    this.plan = plan; this.skin = skinId(plan); this.U = U; this.q = quality; this.group = new THREE.Group(); this.group.name = 'things'; this.trash = []; this.anim = []; this.mood = mood; this.opt = { quality };
    this.mat = this.keep(levelMaterial(U, this.opt)); this.props(); this.chips(); this.chests(); this.shrines(); this.way(); this.exit(); this.traps();
  }
  keep(x) { this.trash.push(x); return x; }
  /** A loose thing. */
  mesh(piece, x, y, z, a = 0, { shadow = true, own = false } = {}) {
    const m = new THREE.Mesh(this.keep(single(piece)), own ? this.keep(levelMaterial(this.U, this.opt)) : this.mat); m.position.set(x, y, z); m.rotation.y = a; m.castShadow = shadow; m.receiveShadow = true; this.group.add(m); return m;
  }
  many(piece, count, shadow = true) { const m = new THREE.InstancedMesh(this.keep(single(piece)), this.mat, count); m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; this.group.add(m); this.keep(m); return m; }

  // ---- breakable things ----
  props() {
    this.prop = new Map(); const by = {}; for (const p of this.plan.props) (by[p.kind] ||= []).push(p);
    for (const kind in by) { const l = by[kind], m = this.many(getPiece(this.skin, kind), l.length); l.forEach((p, i) => { const s = 0.92 + ((p.x * 7.3 + p.z * 3.1) % 1) * 0.16; m.setMatrixAt(i, M4.compose(P.set(p.x, 0, p.z), Q.setFromAxisAngle(UP, (p.x * 13.7 + p.z * 5.1) % 6.28 * (kind === 'crate' ? 0.12 : 1)), S.set(s, s, s))); this.prop.set(p.id, { m, i, p }); if (this.secret(p)) { const was = new THREE.Matrix4(); m.getMatrixAt(i, was); this.hidden.push({ m, i, was, id: p.id }); m.setMatrixAt(i, M4.makeScale(0, 0, 0)); } }); }
  }
  /** The secret room is open: show what stands in it. */
  reveal() { for (const h of this.hidden) if (this.prop.has(h.id)) { h.m.setMatrixAt(h.i, h.was); h.m.instanceMatrix.needsUpdate = true; } this.hidden.length = 0; }
  breakProp(id) { const o = this.prop.get(id); if (!o) return false; this.prop.delete(id); o.m.setMatrixAt(o.i, M4.makeScale(0, 0, 0)); o.m.instanceMatrix.needsUpdate = true; const wood = o.p.kind === 'keg' || o.p.kind === 'barrel' || o.p.kind === 'crate'; this.burst(o.p.x, 0.45, o.p.z, wood ? 11 : 9, wood ? '#6a4c32' : '#8a6248', wood ? 1.5 : 0.9); return true; }
  /** The keg swells and shakes while its fuse burns. */
  lightFuse(id, s) { const o = this.prop.get(id); if (!o) return; const was = new THREE.Matrix4(); o.m.getMatrixAt(o.i, was); (this.fuses ||= []).push({ id, o, was, t: 0, s }); }
  burnFuses(dt) { this.fuses = this.fuses.filter((f) => { if (!this.prop.has(f.id)) return false; f.t += dt; const k = Math.min(1, f.t / f.s), g = 1 + 0.13 * k * k, j = Math.sin(f.t * 55) * 0.05 * k; f.o.m.setMatrixAt(f.o.i, M4.makeRotationZ(j).scale(S.set(g, 1 + 0.06 * k, g)).premultiply(f.was)); f.o.m.instanceMatrix.needsUpdate = true; return true; }); }
  chips() { const n = this.q ? 72 : 36; this.chip = this.many(getPiece(this.skin, 'chip'), n, this.q > 0); this.chip.setColorAt(0, new THREE.Color(1, 1, 1)); this.bits = Array.from({ length: n }, () => ({ t: 9 })); this.nextBit = 0; for (let i = 0; i < n; i++) this.chip.setMatrixAt(i, M4.makeScale(0, 0, 0)); }
  burst(x, y, z, n, color, size) { const c = new THREE.Color(color); for (let i = 0; i < n; i++) { const k = this.nextBit++ % this.bits.length, a = Math.random() * 6.28, v = 1 + Math.random() * 2.6; this.bits[k] = { t: 0, x: x + Math.sin(a) * 0.2, y: y + Math.random() * 0.4, z: z + Math.cos(a) * 0.2, vx: Math.sin(a) * v, vy: 1.6 + Math.random() * 2.6, vz: Math.cos(a) * v, rx: Math.random() * 6, rz: Math.random() * 6, w: 6 + Math.random() * 9, s: size * (0.6 + Math.random() * 0.9), life: 1.3 + Math.random() * 0.7 }; this.chip.setColorAt(k, c); } this.chip.instanceColor.needsUpdate = true; this.busy = true; }
  runChips(dt) { if (!this.busy) return; let any = false; for (let i = 0; i < this.bits.length; i++) { const b = this.bits[i]; if (b.t > 2.1) continue; b.t += dt; if (b.t >= b.life) { b.t = 9; this.chip.setMatrixAt(i, M4.makeScale(0, 0, 0)); any = true; continue; } any = true; b.vy -= 13 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < 0.05) { b.y = 0.05; if (b.vy < -1) b.vy *= -0.28; else b.vy = 0; b.vx *= 0.55; b.vz *= 0.55; b.w *= 0.4; } b.rx += b.w * dt; b.rz += b.w * 0.7 * dt; const s = b.s * Math.min(1, (b.life - b.t) * 4); this.chip.setMatrixAt(i, M4.compose(P.set(b.x, b.y, b.z), Q.setFromEuler(E.set(b.rx, 0, b.rz)), S.set(s, s, s))); } this.chip.instanceMatrix.needsUpdate = true; this.busy = any; }

  // ---- chests, shrines, waypoint, the way down ----
  chests() { this.chest = new Map(); for (const c of this.plan.chests) { const v = c.kind === 'gold' || c.kind === 'sealed' ? 2 : c.kind === 'iron' ? 1 : 0; const full = this.mesh(getPiece(this.skin, 'chestBase', v), c.x, 0, c.z, c.a), bare = this.mesh(getPiece(this.skin, 'chestBase', v + 3), c.x, 0, c.z, c.a); bare.visible = false; const lid = this.mesh(getPiece(this.skin, 'chestLid', v), c.x - Math.sin(c.a) * 0.4, 0.55, c.z - Math.cos(c.a) * 0.4, c.a); lid.rotation.order = 'YXZ'; const o = { lid, full, bare, t: -1 }; if (c.sealed) { o.chain = [0, 1].map((i) => this.mesh(getPiece(this.skin, i ? 'chainLong' : 'chainRound'), c.x, 0, c.z, c.a)); o.lock = this.mesh(getPiece(this.skin, 'sealLock'), c.x, 0, c.z, c.a, { own: true }); o.lit = 0.5; o.want = 0.5; } this.chest.set(c.id, o); } }
  /** The chain round a sealed chest: 1 it glows while its dead rise, 2 it bursts, 0 it lies quiet again. */
  sealChest(id, st, now) { const c = this.chest.get(id); if (!c?.lock) return; c.want = st === 1 ? 1.6 : 0.5; if (st !== 2) return; const l = [...c.chain, c.lock]; c.lock = null; if (now) { for (const m of l) m.visible = false; return; } const p = c.full.position; this.burst(p.x, 0.6, p.z, 14, '#6a5a50', 0.8); l.forEach((m, i) => { const a = i * 2.1 + c.full.rotation.y, v = { x: Math.sin(a) * 2.4, y: 4.6 + i * 0.7, z: Math.cos(a) * 2.4 }; let t = 0; this.anim.push((dt) => { t += dt; v.y -= 14 * dt; m.position.x += v.x * dt; m.position.y += v.y * dt; m.position.z += v.z * dt; m.rotation.x += dt * (4 + i * 2); m.rotation.z += dt * 3; if (m.position.y < -1.2 || t > 2) { m.visible = false; return false; } return true; }); }); }
  openChest(id, now = false) { const c = this.chest.get(id); if (!c || c.t >= 0) return false; c.t = 0; const loot = () => { if (c.bare.visible) return; c.bare.visible = true; c.full.visible = false; }; if (now) loot(); this.anim.push((dt) => { c.t += dt * 2.6; if (c.t > 1.5) loot(); const t = clamp01(c.t), e = 1 - (1 - t) ** 3 + Math.sin(t * Math.PI) * 0.12; c.lid.rotation.x = -1.95 * e; return c.t < 1.6; }); return true; }
  shrines() { this.shrine = new Map(); const K = ['wrath', 'haste', 'stone', 'greed', 'blood']; for (const s of this.plan.shrines) { this.mesh(getPiece(this.skin, 'shrine'), s.x, 0, s.z, s.a); const gem = this.mesh(getPiece(this.skin, 'shrineGem', Math.max(0, K.indexOf(s.kind))), s.x, 1.98, s.z, 0, { own: true }); this.shrine.set(s.id, { gem, k: 1, on: true, s }); } }
  useShrine(id) { const s = this.shrine.get(id); if (!s || !s.on) return false; s.on = false; return true; }
  way() { const p = this.plan.waypoint; if (!p) return; this.mesh(getPiece(this.skin, 'waystone'), p.x, 0, p.z, 0, { shadow: false }); this.runes = this.mesh(getPiece(this.skin, 'wayRunes'), p.x, 0, p.z, 0, { shadow: false, own: true }); this.wayOn = false; this.wayK = 0.12; }
  exit() { const e = this.plan.exit || this.plan.gate; if (!e) return; this.gate = this.mesh(getPiece(this.skin, 'gateBars'), e.x, 0, Math.floor(e.z / CELL) * CELL - 0.35, 0); this.gateOpen = this.plan.kind !== 'boss'; this.gateK = this.gateOpen ? 1 : 0; }

  // ---- traps: all by the shared clock, exactly as in ENGINE.md ----
  traps() {
    const T = this.plan.traps, th = this.skin; this.spike = []; this.scythe = []; this.vent = []; this.reap = []; this.plates = new Map(); const grid = [];
    for (const t of T) if (t.kind === 'spikes' || t.kind === 'plate') { const nx = Math.max(1, Math.round(t.w)), nz = Math.max(1, Math.round(t.d)); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) grid.push({ x: t.x + ((i + 0.5) / nx - 0.5) * t.w, z: t.z + ((j + 0.5) / nz - 0.5) * t.d, t }); }
    if (grid.length) { const plate = this.many(getPiece(th, 'spikePlate'), grid.length, false); this.tips = this.many(getPiece(th, 'spikes'), grid.length); grid.forEach((g, i) => { plate.setMatrixAt(i, M4.makeTranslation(g.x, 0, g.z)); }); this.spike = grid; }
    for (const t of T) if (t.kind === 'scythe') { const top = 3.55, len = Math.min(top - 0.5, t.w / 2 / Math.sin(1.2)), g = new THREE.Group(), y = 0.36 + len; g.position.set(t.x, y, t.z); g.rotation.y = t.a; const arm = new THREE.Group(); g.add(arm); const pole = this.mesh(getPiece(th, 'scytheBlade'), 0, 0, 0), head = this.mesh(getPiece(th, 'scytheHead'), 0, 0, 0); pole.scale.set(1, len - 0.1, 1); head.position.set(0, -len + 0.42, 0); const half = t.w / 2; head.scale.setScalar(1.35); arm.add(pole, head); this.group.add(g); const beam = this.mesh(getPiece(th, 'scytheBlade'), 0, 0, 0); beam.rotation.z = Math.PI / 2; beam.scale.set(1.6, half * 2 + 1.6, 1.6); beam.position.set(-half - 0.8, 0.02, 0); g.add(beam); this.scythe.push({ t, arm }); for (const s of [-1, 1]) { const px = t.x + Math.cos(t.a) * s * (half + 0.62), pz = t.z - Math.sin(t.a) * s * (half + 0.62), post = this.mesh(getPiece(th, 'scytheBlade'), px, y + 0.1, pz); post.scale.set(2.2, y + 0.1, 2.2); } }
    for (const t of T) if (t.kind === 'reaper') { const g = new THREE.Group(); g.position.set(t.x, 1.02, t.z); g.rotation.y = t.a; const drum = this.mesh(getPiece(th, 'reaperDrum'), 0, 0, 0), arm = this.mesh(getPiece(th, 'reaperArm'), 0.18, 0, 0); arm.scale.set(t.w / 3.4, t.w / 3.4, 1); g.add(drum, arm); this.group.add(g); this.reap.push({ t, arm, drum }); }
    for (const t of T) if (t.kind === 'jet') this.mesh(getPiece(th, 'jetMouth'), t.x, 0, t.z, t.a);
    const J = T.filter((t) => t.kind === 'jet'), hot = th === 'blight' ? '#a8d830' : '#ff7a24'; this.jet = J; if (J.length) { this.blast = makeJets(J.map((t) => ({ x: t.x + Math.cos(t.a) * 0.3, y: 0.74, z: t.z - Math.sin(t.a) * 0.3, a: t.a, w: t.w })), this.U, hot); this.group.add(this.blast.mesh); this.keep(this.blast.mesh.geometry); this.keep(this.blast.mesh.material); }
    const v = T.filter((t) => t.kind === 'vent'); if (v.length) { const g = this.many(getPiece(th, 'ventGrate'), v.length, false); v.forEach((t, i) => { g.setMatrixAt(i, M4.makeTranslation(t.x, 0, t.z)); }); const list = []; for (const t of v) for (const [dx, dz, s] of [[0, 0, 2.6], [-0.36, 0.1, 1.9], [0.34, -0.06, 2.0], [0.06, 0.36, 1.6]]) list.push([t.x + dx, 0.08, t.z + dz, s]); this.jets = makeFlames(list, this.U, hot, this.mood); this.group.add(this.jets.mesh); this.keep(this.jets.mesh.geometry); this.keep(this.jets.mesh.material); this.vent = v; }
  }
  runTraps(time) {
    if (this.spike.length) { for (let i = 0; i < this.spike.length; i++) { const { x, z, t } = this.spike[i], c = trapTime(t, time, this.plates.get(t.id)); let y = -1.12; if (c < 0.6) y = -1.12 + 0.24 * Math.min(1, c * 5) + (c > 0.35 ? Math.sin(c * 90) * 0.012 : 0); else if (c < 1.3) y = -0.88 + 0.86 * Math.min(1, (c - 0.6) * 16); else if (c < 1.7) y = -0.02 - 1.1 * (c - 1.3) / 0.4; this.tips.setMatrixAt(i, M4.makeTranslation(x, y, z)); } this.tips.instanceMatrix.needsUpdate = true; }
    // the reaper: rests against the wall, creaks further back, slams, is wound up again tooth by tooth
    for (const { t, arm, drum } of this.reap) { const c = trapTime(t, time), A = REAP.rest, B = A + REAP.wind, C = B + REAP.slam, D = C + REAP.hold; let a = 1.36; if (c > A && c < B) { const q = (c - A) / REAP.wind; a = 1.36 + 0.24 * q * q + Math.sin(c * 70) * 0.012 * q; } else if (c >= B && c < C) { const q = (c - B) / REAP.slam; a = 1.6 - 1.86 * q * q; } else if (c >= C && c < D) a = -0.26 + Math.max(0, 0.05 - (c - C) * 0.3) * Math.sin((c - C) * 60); else if (c >= D) { const q = (c - D) / (t.period - D) * 9, i = Math.floor(q); a = -0.26 + 1.62 * Math.min(1, (i + Math.min(1, (q - i) * 3)) / 9); } arm.rotation.z = a; drum.rotation.z = a; }
    for (let i = 0; i < this.jet.length; i++) { const c = trapTime(this.jet[i], time), k = c < 0.85 ? (c > 0.05 ? 0.42 + 0.14 * Math.sin(c * 47) : 0) : Math.max(0, Math.min(1, (2.32 - c) * 5)); this.blast.set(i, k, c < 0.85 ? 0.1 + c * 0.05 : Math.min(1, 0.15 + (c - 0.85) * 5)); }
    for (const { t, arm } of this.scythe) arm.rotation.z = Math.sin(2 * Math.PI * (time + t.phase) / t.period) * 1.2;
    for (let i = 0; i < this.vent.length; i++) { const t = this.vent[i], c = (time + t.phase) % t.period, k = c < 0.7 ? 0.12 + 0.1 * Math.sin(c * 40) : c < 1.7 ? Math.min(1, (c - 0.7) * 9) * Math.min(1, (1.7 - c) * 6) : 0; for (let j = 0; j < 4; j++) this.jets.set(i * 4 + j, k > 0.02 ? 1 : 0, (c < 0.7 ? 0.28 + c * 0.3 : [2.6, 1.9, 2.0, 1.6][j] * Math.max(0.15, k))); }
  }

  update(dt, time) { if (this.fuses?.length) this.burnFuses(dt);
    for (let i = this.anim.length - 1; i >= 0; i--) if (!this.anim[i](dt)) this.anim.splice(i, 1);
    this.runChips(dt); this.runTraps(time);
    for (const s of this.shrine.values()) { s.k += ((s.on ? 1 : 0.02) - s.k) * Math.min(1, dt * 4); s.gem.rotation.y = time * 0.8 * (s.on ? 1 : 0); s.gem.position.y = 1.7 + 0.28 * s.k + Math.sin(time * 1.6) * 0.05 * s.k; s.gem.material.userData.u.uGlowK.value = s.k * (0.9 + 0.12 * Math.sin(time * 3)); }
    for (const c of this.chest.values()) if (c.lock) { c.lit += (c.want - c.lit) * Math.min(1, dt * 4); c.lock.material.userData.u.uGlowK.value = c.lit * (0.85 + 0.15 * Math.sin(time * (c.want > 1 ? 9 : 2.2))); }
    if (this.runes) { this.wayK += ((this.wayOn ? 1 : 0.12) - this.wayK) * Math.min(1, dt * 3); this.runes.material.userData.u.uGlowK.value = this.wayK * (0.92 + 0.08 * Math.sin(time * 2.2)); }
    if (this.gate) { this.gateK += ((this.gateOpen ? 1 : 0) - this.gateK) * Math.min(1, dt * 2.2); this.gate.position.y = this.gateK * 2.75; this.gate.visible = this.gateK < 0.97; }
  }
  dispose() { for (const x of this.trash) x.dispose?.(); }
}
export { PAL };
