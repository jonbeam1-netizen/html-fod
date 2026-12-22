// The monsters as this player sees them. The host sends rows a few times a second; here they are smoothed and drawn, always a blink in the past so nothing jumps.
import * as THREE from '../../lib/three.module.min.js';
import { MONSTERS, MONSTER_IDS, ELITE_MODS } from '../data/monsters.js';
import { ST, MOD_IDS } from '../sim/area.js';
import { lerp, angDiff, clamp, dist2 } from '../core/util.js';
import { createMonster } from '../view/monsters.js';

export class Mobs {
  constructor(scene, fx, o = {}) {
    this.scene = scene; this.fx = fx; this.o = o; this.m = new Map(); this.dying = []; this.live = []; this.group = new THREE.Group(); scene.add(this.group); this.lastT = -1;
    const g = new THREE.PlaneGeometry(1, 1), mat = new THREE.MeshBasicMaterial({ depthTest: false, transparent: true }); this.bars = new THREE.InstancedMesh(g, mat, 160); this.bars.frustumCulled = false; this.bars.renderOrder = 20; this.bars.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(480), 3); this.bars.count = 0; scene.add(this.bars);
  }
  /** rows: AreaSim.snapshot(), t: the host's clock when it was taken. */
  push(rows, t) {
    if (t <= this.lastT) return; this.lastT = t;
    for (const r of rows) {
      const s = { t, x: r[2] / 50, z: r[3] / 50, a: r[4] / 50, st: r[6], atk: r[7], p: r[8] / 50, j: r[10] }; let m = this.m.get(r[0]);
      if (!m) { const type = MONSTER_IDS[r[1]], def = MONSTERS[type]; m = { id: r[0], ti: r[1], type, def, role: def.role, weight: def.weight, lvl: 1, r: def.r, h: def.h, x: s.x, z: s.z, a: s.a, st: 'idle', hp: 100, flags: r[9], mods: null, owner: -1, phase: 1, s: [], model: null, dead: false, sp: 0, stT: 0, lift: 0, seen: t, barT: 0, by: 0 };
        if (r[11]) { m.mods = r[11].map((i) => MOD_IDS[i]); const sc = def.role === 'tough' ? 1.18 : 1.35; m.r *= sc; m.h *= sc; m.scale = sc; } if (r[12] !== undefined) m.owner = r[12]; this.m.set(r[0], m); }
      m.seen = t; m.flags = r[9]; if (r[5] < m.hp) { if (!(m.mine > 0)) m.model?.flash?.('#fff0dc', 0.3); m.barT = 4; } m.hp = r[5]; if (r[13]) m.phase = r[13]; m.s.push(s); if (m.s.length > 12) m.s.shift();
    }
  }
  /** t: the moment to show. */
  update(dt, t, time) {
    this.live.length = 0; let bars = 0; const dim = this.o.far || 34, hx = this.hx || 0, hz = this.hz || 0;
    for (const m of this.m.values()) {
      if (this.lastT - m.seen > 0.7) { this.drop(m); continue; }
      const l = m.s; while (l.length > 2 && l[1].t <= t) l.shift(); const a = l[0], b = l[1]; let x = a.x, z = a.z, an = a.a, k = 0; if (t < a.t - 0.02 && !m.model) continue;
      if (b && b.j === a.j) { k = clamp((t - a.t) / (b.t - a.t || 1), 0, 1); x = lerp(a.x, b.x, k); z = lerp(a.z, b.z, k); an = a.a + angDiff(a.a, b.a) * k; } else if (b && t >= b.t) { x = b.x; z = b.z; an = b.a; }
      const v = Math.hypot(x - m.x, z - m.z) / Math.max(dt, 1e-3); m.sp += (Math.min(v, 14) - m.sp) * Math.min(1, dt * 12); m.x = x; m.z = z; m.a = an;
      const st = ST[a.st]; if (b && b.st === a.st && b.atk === a.atk && b.p >= a.p) { m.stT = lerp(a.p, b.p, k); if (b.t > a.t) m.rate = (b.p - a.p) / (b.t - a.t); } else m.stT = clamp(a.p + (m.rate || 1) * Math.max(0, t - a.t), 0, 1); const was = m.st; m.st = st; m.atk = a.atk < 0 ? null : a.atk >= 20 ? m.def.anims?.[a.atk - 20] : m.def.atk[a.atk]?.id;
      if (was !== st && !(m.flags & 32)) this.heard(m, was, st);
      if (m.stunT > 0) m.stunT -= dt; if (m.mine > 0) m.mine -= dt; if (m.barT > 0) m.barT -= dt;
      if (!m.model) { m.model = createMonster(m.type, { elite: m.mods ? { color: ELITE_MODS[m.mods[0]].color } : null, ally: !!(m.flags & 32), scale: m.scale || 1, cue: this.o.cue }); this.group.add(m.model.root); if (m.mods) m.aura = this.fx.aura?.(m.model.root, 'champion', { color: ELITE_MODS[m.mods[0]].color, r: m.r * 1.5 }); }
      let y = 0; if (m.lift > 0) { m.lift -= dt; y = Math.sin(clamp(m.lift / 0.5, 0, 1) * Math.PI) * 1.6; } m.model.root.position.set(x, y, z); m.model.root.rotation.y = an;
      const near = dist2(x, z, hx, hz) < dim * dim && (!this.sight || (m.role === 'boss' && m.st !== 'idle') || this.sight.sees(x, z)); m.model.root.visible = near; if (!near) continue;
      m.model.update(dt, { st: m.stunT > 0 && st !== 'spawn' ? 'stun' : st, t: m.stunT > 0 ? 0.3 : m.stT, atk: m.atk, spd: m.sp, phase: m.phase, frozen: !!(m.flags & 1), burning: !!(m.flags & 2), poisoned: !!(m.flags & 4), slowed: !!(m.flags & 8), marked: !!(m.flags & 16), immune: !!(m.flags & 128), time, lod: m.role !== 'boss' && !this.o.seen(x, z) });
      if (m.type !== 'walker' && m.model.cuts && m.stunT <= 0 && (st === 'strike' || (st === 'wind' && m.stT > 0.7) || (st === 'rec' && m.stT < 0.25))) this.fx.blade(m.model, m.flags & 32 ? '#7fd8cc' : m.def.col || '#e9dcc4', dt); // a big weapon leaves a trail like a hero's, only while it falls
      this.live.push(m); if (m.role !== 'boss' && (m.barT > 0 || m.mods) && m.hp < 100 && m.hp > 0 && !(m.flags & 32) && bars < 78) bars = this.bar(bars, m, y);
    }
    this.bars.count = bars * 2; if (bars) { this.bars.instanceMatrix.needsUpdate = true; this.bars.instanceColor.needsUpdate = true; }
    for (let i = this.dying.length - 1; i >= 0; i--) { const d = this.dying[i]; d.age += dt; d.model.update(dt, { st: 'stun', t: 1, spd: 0, time }); if (d.model.dead || d.age > 5.5) { d.model.dispose?.(); this.group.remove(d.model.root); this.dying.splice(i, 1); } }
  }
  /** It saw you, or it draws back to strike: you hear that before you feel it. */
  heard(m, was, st) { const play = this.o.play; if (!play || dist2(m.x, m.z, this.hx || 0, this.hz || 0) > 400) return; if (st === 'wind') play('windup', { mat: m.type, hit: m.rate > 0 ? clamp((1 - m.stT) / m.rate, 0.2, 2) : m.def.atk?.find((a) => a.id === m.atk)?.wind ?? 0.8, x: m.x, z: m.z }); else if (was === 'lie' && st !== 'lie') play('getup', { x: m.x, z: m.z }); else if (was === 'idle' && st === 'move' && !m.noticed) { m.noticed = true; play('notice', { mat: m.type, x: m.x, z: m.z }); } }
  /** A thin life bar over whatever was hurt just now. */
  bar(i, m, y) {
    const w = clamp(m.r * 2, 0.8, 2), q = this.o.camQ, B = this.bars, c = Mobs.c, M = Mobs.M, p = Mobs.p, s = Mobs.s, f = m.hp / 100; p.set(m.x, m.h + 0.35 + y, m.z); s.set(w + 0.06, 0.13, 1); M.compose(p, q, s); B.setMatrixAt(i * 2, M); c.set('#0c0a09'); B.setColorAt(i * 2, c);
    p.x -= w * (1 - f) / 2; s.set(w * f, 0.075, 1); M.compose(p, q, s); B.setMatrixAt(i * 2 + 1, M); c.set(m.mods ? ELITE_MODS[m.mods[0]].color : '#b83226'); B.setColorAt(i * 2 + 1, c); return i + 1;
  }
  die(e) { const m = this.m.get(e.id); if (!m) return null; m.dead = true; this.m.delete(e.id); m.aura?.end(); const i = this.live.indexOf(m); if (i >= 0) this.live.splice(i, 1); if (m.model) { if (e.gone) { m.model.dispose?.(); this.group.remove(m.model.root); } else { m.model.root.position.y = 0; m.model.die(e.dx, e.dz, e.f || 1, { v: e.v, solid: this.o.solid, pit: this.o.pit, lie: 3, detail: this.dying.length > 60 ? 0.35 : this.dying.length > 30 ? 0.6 : 1 }); this.dying.push({ model: m.model, age: 0 }); if (this.dying.length > 90) this.dying[0].age = 9; } } return m; }
  drop(m) { this.m.delete(m.id); m.dead = true; m.aura?.end(); if (m.model) { m.model.dispose?.(); this.group.remove(m.model.root); } }
  clear() { for (const m of [...this.m.values()]) this.drop(m); for (const d of this.dying) { d.model.dispose?.(); this.group.remove(d.model.root); } this.dying.length = 0; this.live.length = 0; this.lastT = -1; this.bars.count = 0; }
}
Mobs.c = new THREE.Color(); Mobs.M = new THREE.Matrix4(); Mobs.p = new THREE.Vector3(); Mobs.s = new THREE.Vector3();
