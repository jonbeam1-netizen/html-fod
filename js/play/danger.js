// Everything that can hurt THIS player's hero: monsters' blows, their shots, burning ground, traps. Each player checks only themselves.
import { TRAP, trapTime, trapLive, trapTouch, trapReach } from '../world/traps.js';
import { dist, dist2, dirX, dirZ, clamp } from '../core/util.js';
import { cellOf, seeThrough } from '../world/grid.js';
import { inShape } from '../sim/area.js';
import { dmgBase } from '../data/monsters.js';

export class Danger {
  constructor(game) { this.trapT = new Map(); this.plateAt = new Map(); this.humK = {}; this.g = game; this.shots = []; this.zones = []; this.t = 0; }
  clear() { this.trapT.clear(); this.plateAt.clear(); this.humT = null; this.humK = {}; for (const s of this.shots) s.f.end(false); for (const z of this.zones) z.f?.end(); this.shots.length = this.zones.length = 0; }
  strike(e) {
    const g = this.g, H = g.hero, m = g.mobs.m.get(e.id), big = !!e.b || (e.wt || 0) >= 4; g.shows.landed(e, big); if (e.b || e.wt >= 4) { g.audio.play(e.k === 'circle' ? 'slam' : 'swing_heavy', { x: e.x, z: e.z, w: e.wt }); if (dist(e.x, e.z, H.x, H.z) < 9) g.fx.shake(e.b ? 0.3 : 0.12); }
    // I broke or killed this one a blink ago, the host just did not know yet: then it does not hurt me
    if (m && (m.brokenT || 0) > performance.now()) return;
    if (!inShape(e, H.x, H.z, H.r * 0.8)) return; const up = !H.down; H.hurt({ ...e, p: e.p, mob: m }); if (up && H.down) g.beaten(e.id, e.ti);
  }
  shot(e) { const g = this.g; g.audio.play({ arrow: 'bow', skull: 'cast', cinder: 'cinder', void: 'cast', spit: 'spit' }[e.k] || 'throw', { x: e.x, z: e.z, vol: 0.7 }); this.shots.push({ ...e, t: 0, f: g.fx.shot(e.k, { x: e.x, y: 1.05, z: e.z, a: e.a, scale: e.sc || 1, foe: true }) }); }
  zone(e) { const g = this.g; this.zones.push({ ...e, left: e.dur, f: g.fx.zone(e.k, { x: e.x, z: e.z, r: e.r, dur: e.dur }) }); }
  update(dt, time) {
    const g = this.g, H = g.hero, plan = g.plan; if (!plan) return;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; s.t += dt; let end = s.t > s.life ? 1 : 0; const n = Math.max(1, Math.ceil(s.v * dt / 0.4));
      for (let k = 0; k < n && !end; k++) {
        s.x += dirX(s.a) * s.v * dt / n; s.z += dirZ(s.a) * s.v * dt / n; if (!seeThrough(cellOf(plan, s.x, s.z))) { end = 2; break; }
        if (!H.down && H.y < 0.9 && dist2(s.x, s.z, H.x, H.z) < (0.42 + 0.12 * (s.sc || 1)) ** 2) { const r = H.hurt({ d: s.d, lvl: s.lvl, el: s.el, x: s.x - dirX(s.a), z: s.z - dirZ(s.a), a: s.a, p: 0.6, shot: s.k }); if (H.down) g.beaten(s.by, s.ti); if (r) { end = 2; if (r === true) g.audio.play('hit', { mat: s.k === 'arrow' ? 'wood' : 'flesh', x: s.x, z: s.z, vol: 0.6 }); } }
        for (const f of g.friends.list()) if (!end && !f.down && dist2(s.x, s.z, f.x, f.z) < 0.25) end = 2;   // it stops on a friend; whether it hurt is their own business
      }
      if (end) { s.f.end(end === 2); this.shots.splice(i, 1); } else s.f.move(s.x, 1.05, s.z, s.a);
    }
    this.t -= dt; const tick = this.t <= 0; if (tick) this.t = 0.4;
    for (let i = this.zones.length - 1; i >= 0; i--) { const z = this.zones[i]; if ((z.left -= dt) <= 0) { z.f?.end(); this.zones.splice(i, 1); continue; } if (tick && !H.down && H.y < 0.3 && dist2(H.x, H.z, z.x, z.z) < (z.r + 0.1) ** 2) H.hurt({ d: z.d * 0.4, lvl: z.lvl, el: z.el, quiet: 1 }); }
    this.traps(time);
  }
  /** Somebody stepped on a plate. */
  plate(id, at) { if (Math.abs((this.plateAt.get(id) ?? -9) - at) < 2.2) return; this.plateAt.set(id, at); this.g.world.level.plate?.(id, at); const T = this.g.plan.traps.find((q) => q.id === id); if (T) this.g.audio.play('crank', { x: T.x, z: T.z, vol: 0.7 }); }
  /** The traps near you can be heard: spikes ring, blades hiss by, fire draws breath. */
  hum(time) { const g = this.g, H = g.hero, was = this.humT ?? time; this.humT = time; if (time <= was || time - was > 0.5) return; let n = 0; for (const T of g.plan.traps) { if (n > 2 || dist2(H.x, H.z, T.x, T.z) > 150) continue; const at = this.plateAt.get(T.id), a = trapTime(T, was, at), b = trapTime(T, time, at), past = (m) => (b >= a ? a < m && b >= m : a < m || b >= m); let k = null; if (T.kind === 'spikes' || (T.kind === 'plate' && at != null)) k = past(0.6) && 'spikes'; else if (T.kind === 'vent' || T.kind === 'jet') k = past(0.05) && 'vent'; else if (T.kind === 'scythe') k = (past(T.period / 2) || b < a) && 'scythe'; else if (T.kind === 'reaper') k = past(1.75) ? 'crank' : past(2.45) ? 'scythe' : past(2.62) && 'slam'; if (!k || (this.humK[k] || 0) > time) continue; this.humK[k] = time + 0.12; n++; g.audio.play(k, { x: T.x, z: T.z, vol: k === 'slam' ? 0.7 : 0.8 }); if (k === 'slam') { const c = Math.cos(T.a), s = Math.sin(T.a); g.fx.dust({ x: T.x + c * T.w * 0.8, z: T.z - s * T.w * 0.8, kind: 'land', n: 0.7, pow: 0.9 }); if (dist2(H.x, H.z, T.x, T.z) < 36) g.fx.shake(0.12); } } }
  /** Traps go by the shared clock, so everybody sees them the same. */
  traps(time) {
    const g = this.g, H = g.hero; if (H.down || g.area.kind === 'town') return; const lvl = g.area.mlvl || 1;
    this.hum(time); for (const T of g.plan.traps) {
      const R = trapReach(T); if (dist2(H.x, H.z, T.x, T.z) > R * R) continue; const at = this.plateAt.get(T.id), t = trapTime(T, time, at);
      if (T.kind === 'plate' && t >= 2.4 && H.y < 0.3 && trapTouch(T, 0, H.x, H.z)) { this.plate(T.id, time); g.ask({ t: 'plate', id: T.id }); continue; }
      if ((this.trapT.get(T) || 0) > time || !trapLive(T, t) || !trapTouch(T, t, H.x, H.z)) continue; const K = TRAP[T.kind]; if (K.low && H.y > 0.35) continue; const side = T.kind === 'scythe';
      this.trapT.set(T, time + 0.8); H.hurt({ d: dmgBase(lvl) * K.dmg, lvl, el: K.el, low: K.low, p: K.push || 0, x: side ? T.x + (H.x - T.x) * 0.2 : undefined, z: side ? T.z : undefined, trap: T.kind });
    }
  }
}
export const near = (l, x, z, r) => { let b = null, bd = r * r; for (const o of l) { const d = dist2(o.x, o.z, x, z); if (d < bd) { bd = d; b = o; } } return b; };
export const share = (v) => clamp(v, 0, 1);
