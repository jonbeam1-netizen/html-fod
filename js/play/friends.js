// The other players' heroes, drawn from the short messages they send about themselves. No collision: friends never block each other.
import { lerp, angDiff, clamp } from '../core/util.js';
import { createHero } from '../view/heroes.js';
/** pose() of a hero -> what the hero model wants to know. Used for my own hero and for friends. */
export function animOf(p, time, o = {}) {
  const A = p.act || (p.ex && p.mv < 0.1 ? [p.ex === 2 ? 'win' : 'revive', 0, 0, 0, 2] : null); return { moving: p.mv, moveA: p.ma, run: p.mv * 7, act: A ? { name: A[0], t: A[1], style: A[2] || undefined, n: A[3], dur: A[4] } : null, block: !!p.b, guard: !!p.g, down: !!p.dn, air: p.air || 0, y: p.y || 0, drink: !!p.dk, buffs: typeof p.bf === 'string' && p.bf ? Object.fromEntries(p.bf.split(',').map((k) => [k, 1])) : {}, charge: A && A[0] === 'charge' ? A[1] : 0, time, ...o };
}
/** What burns around a hero while a power lasts. o: whoever keeps the handle; p: the pose. */
export function wear(fx, o, root, p) { const b = p.dn ? '' : p.g ? 'guard' : typeof p.bf === 'string' ? (/rage/.test(p.bf) ? 'rage' : /shell|stone/.test(p.bf) ? 'rune' : /arrows/.test(p.bf) ? 'arrows' : '') : ''; if (o.auraK === b) return; o.aura?.end?.(); o.auraK = b; o.aura = b ? fx.aura(root, b) : null; }
export class Friends {
  constructor(game) { this.g = game; this.f = new Map(); }
  /** What a friend tells rarely: name, class, level, gear, floor. */
  info(pid, i) { const f = this.get(pid); Object.assign(f, i); if (f.model && f.mcls !== f.cls) this.undraw(f); if (f.model && i.look) f.model.setGear(i.look); }
  get(pid) { let f = this.f.get(pid); if (!f) this.f.set(pid, f = { pid, name: '...', cls: 'knight', level: 1, a: null, areaName: '', hp: 1, mh: 1, s: [], x: 0, z: 0, va: 0, y: 0, down: false, reviveT: 0 }); return f; }
  pose(pid, p, area, t) { const f = this.get(pid); f.a = area; f.hp = p.hp; f.mh = p.mh; f.down = !!p.dn; f.s.push({ ...p, t }); if (f.s.length > 10) f.s.shift(); }
  leave(pid) { const f = this.f.get(pid); if (f) { this.undraw(f); this.f.delete(pid); } }
  undraw(f) { if (f.model) { f.model.root.removeFromParent(); f.model.dispose?.(); f.model = null; } f.ring?.end?.(); f.ring = null; f.aura?.end?.(); f.aura = f.auraK = null; }
  /** Friends on my floor. */
  list() { this.here ||= []; return this.here; }
  update(dt, t, time) {
    const area = this.g.area?.id; this.here = [];
    for (const f of this.f.values()) {
      if (f.a !== area || !f.s.length) { if (f.model) this.undraw(f); continue; } const l = f.s; while (l.length > 2 && l[1].t <= t) l.shift(); const a = l[0], b = l[1], k = b ? clamp((t - a.t) / (b.t - a.t || 1), 0, 1) : 0, far = b && Math.hypot(b.x - a.x, b.z - a.z) > 4;
      f.x = far ? b.x : b ? lerp(a.x, b.x, k) : a.x; f.z = far ? b.z : b ? lerp(a.z, b.z, k) : a.z; f.y = b ? lerp(a.y || 0, b.y || 0, k) : a.y || 0; f.va = b ? a.a + angDiff(a.a, b.a) * k : a.a; this.here.push(f);
      if (!f.model) { f.model = createHero(f.cls); f.mcls = f.cls; if (f.look) f.model.setGear(f.look); this.g.scene.add(f.model.root); }
      const p = b && k > 0.5 ? b : a, q = { ...p }; if (q.act) { const o = b && a.act && b.act && a.act[0] === b.act[0] && b.act[1] >= a.act[1] ? lerp(a.act[1], b.act[1], k) : clamp(p.act[1] + Math.max(0, t - p.t) / (p.act[4] || 0.5), 0, 1); q.act = [p.act[0], o, p.act[2], p.act[3], p.act[4]]; }
      f.model.root.position.set(f.x, f.y, f.z); f.model.root.rotation.y = f.va; f.model.update(dt, animOf(q, time)); this.g.fx.blade(f.model, f.col || '#f4ead8', dt); wear(this.g.fx, f, f.model.root, p);
    }
  }
  clear() { for (const f of this.f.values()) this.undraw(f); this.f.clear(); this.here = []; }
}
