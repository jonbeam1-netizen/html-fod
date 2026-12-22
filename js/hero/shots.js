// The hero's own arrows, bolts, blades. Flown and checked on the player's own PC; friends see a copy.
import { dist2, dirX, dirZ, angTo, angDiff, clamp } from '../core/util.js';
import { cellOf, seeThrough, CELL } from '../world/grid.js';
export class Shots {
  constructor(hero) { this.h = hero; this.l = []; }
  /** s: {kind,a,speed,life,r,mul,pierce,splash,push,stag,basic,bounce,x,z,y,scale,color,onHit,onEnd,home,silent,rehit} */
  add(s) {
    const h = this.h; s.x ??= h.x + dirX(s.a) * 0.7; s.z ??= h.z + dirZ(s.a) * 0.7; if (!s.ghost && h.ctx.plan && !seeThrough(cellOf(h.ctx.plan, s.x, s.z))) { s.x = h.x; s.z = h.z; } /* with his nose to a wall it would start inside it */ s.y ??= 1.05; s.t = 0; s.seen = new Map(); s.pierce ||= 0; s.color ||= h.color();
    s.fx = h.ctx.fx.shot(s.kind, { x: s.x, y: s.y, z: s.z, a: s.a, scale: s.scale || 1, color: s.color }); if (!s.silent) h.ctx.send({ t: 'pshot', k: s.kind, x: r2(s.x), z: r2(s.z), a: r2(s.a), v: s.speed, l: r2(s.life), s: s.scale || 1, c: s.color, b: s.bounce ? 1 : 0, p: s.pierce > 0 ? 1 : 0 }); this.l.push(s); return s;
  }
  clear() { for (const s of this.l) s.fx?.end(false); this.l.length = 0; }
  update(dt) {
    const h = this.h, plan = h.ctx.plan; for (let i = this.l.length - 1; i >= 0; i--) {
      const s = this.l[i]; s.t += dt; if (s.steer) s.steer(s, dt); const n = Math.max(1, Math.ceil(s.speed * dt / 0.5)); let dead = s.t >= s.life, hit = false;
      for (let k = 0; k < n && !dead; k++) {
        const nx = s.x + dirX(s.a) * s.speed * dt / n, nz = s.z + dirZ(s.a) * s.speed * dt / n, c = cellOf(plan, nx, nz);
        if (!seeThrough(c) && !s.ghost) { if (c === 4) h.ctx.breakCrack(Math.floor(nx / CELL), Math.floor(nz / CELL)); if (s.bounce) { const hx = !seeThrough(cellOf(plan, nx, s.z)), hz = !seeThrough(cellOf(plan, s.x, nz)); let vx = dirX(s.a), vz = dirZ(s.a); if (hx || !hz) vx = -vx; if (hz || !hx) vz = -vz; s.a = Math.atan2(vx, vz); s.seen.clear(); h.ctx.fx.burst('spark', { x: s.x, y: s.y, z: s.z, a: s.a, n: 4, pow: 0.7 }); if (typeof s.bounce === 'number' && --s.bounce <= 0) s.bounce = 0; continue; } dead = true; hit = true; break; }
        s.x = nx; s.z = nz; h.ctx.breakNear(s.x, s.z, s.r);
        for (const m of h.ctx.mobs()) { if (dist2(m.x, m.z, s.x, s.z) > (s.r + m.r) ** 2) continue; const last = s.seen.get(m.id); if (last !== undefined && !(s.rehit && s.t - last > s.rehit)) continue; s.seen.set(m.id, s.t); if (s.r === 0) continue; if (s.group) { const g = s.group.get(m.id) || 0; if (g >= 2) continue; s.group.set(m.id, g + 1); }
          if (s.splash) { dead = hit = true; h.area(s.x, s.z, s.splash, s.mul, { kind: s.basic ? 'basic' : 'move', push: s.push || 0, pw: s.pw, stag: s.stag, st: s.st, sure: s.sure }); }
          else h.strike([m], s.mul, { kind: s.basic ? 'basic' : 'move', push: s.push || 0, pw: s.pw, stag: s.stag, st: s.st, sure: s.sure, crit: s.crit, x: s.x - dirX(s.a) * 2, z: s.z - dirZ(s.a) * 2 });
          h.ctx.hitSound([m], null); s.onHit?.(s, m); if (s.split && !s.did) { s.did = true; for (const o of [-0.5, 0.5]) this.add({ ...s, split: false, seen: null, fx: null, x: s.x, z: s.z, a: s.a + o, mul: s.mul * 0.6, life: 0.4, pierce: 0 }).seen.set(m.id, 0); }
          if (!s.splash && s.pierce-- <= 0) { dead = hit = true; } if (dead) break; }
      }
      if (dead) { if (s.splash && !hit && s.t < s.life) hit = true; if (s.splash && s.t >= s.life && s.popEnd) h.area(s.x, s.z, s.splash, s.mul, { push: s.push || 0, st: s.st }); this.l.splice(i, 1); s.fx?.end(hit); s.onEnd?.(s, hit); } else s.fx?.move(s.x, s.y, s.z, s.a);
    }
  }
}
const r2 = (v) => Math.round(v * 100) / 100;
