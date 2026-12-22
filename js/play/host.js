// The host's side: one AreaSim per floor somebody is on. Also runs alone when you play solo. No three.js, no DOM.
import { hashSeed } from '../core/util.js';
import { AreaSim } from '../sim/area.js';
import { makePlan } from '../world/plan.js';
import { floorInfo } from '../data/levels.js';
import { omensOf } from '../data/omens.js';
const STEP = 1 / 30, FORGET = 600;   // an empty floor is filled again after ten minutes
export const parseArea = (id) => { const m = /^L(\d{1,3})F([1-3])$/.exec(id); return m ? floorInfo(+m[1], +m[2]) : null; };
/** Plans are the same on every PC for the same seed; the last few are kept. */
const plans = new Map();
export function planOf(info, seed) { const k = info.id + '|' + seed; let p = plans.get(k); if (!p) { p = makePlan(info, seed); plans.set(k, p); if (plans.size > 4) plans.delete(plans.keys().next().value); } return p; }

/** o: {seed, events(areaId, list, clock), rows(areaId, rows, clock, boss)} : called for every floor with players on it. */
export class Host {
  constructor(o) { this.o = o; this.seed = o.seed; this.areas = new Map(); this.gens = new Map(); this.where = new Map(); this.poses = new Map(); this.real = 0; this.last = performance.now() / 1000; this.paused = false; this.sim = 0; this.snapN = 0; }
  clock() { return this.paused ? this.real : this.real + Math.min(0.12, Math.max(0, performance.now() / 1000 - this.last)); }
  /** Call as often as you like; does as many 1/30 s steps as are due. */
  tick() {
    const now = performance.now() / 1000, dt = Math.min(0.25, now - this.last); this.last = now; if (this.paused) return; this.real += dt; let n = 0;
    while (this.sim + STEP <= this.real && n++ < 8) { this.sim += STEP; this.step(); } if (n > 8) this.sim = this.real;
  }
  step() {
    this.snapN++; if (this.snapN % 900 === 0) this.forget(); for (const [id, A] of this.areas) {
      if (!A.sim.players.size) continue; A.sim.clock = this.sim; A.sim.update(STEP); this.bossWatch(A); this.flush(id); if (this.snapN % (A.sim.players.size > 1 || !A.sim.players.has(0) ? 2 : 1) === 0) this.o.rows(id, A.sim.snapshot(), this.sim, A.sim.bossInfo());
    }
  }
  /** Floors nobody has stood on for ten minutes are let go; the next visit builds a new one. */
  forget() { for (const [id, A] of this.areas) if (!A.sim.players.size && this.sim - A.left > FORGET) { this.areas.delete(id); this.gens.set(id, A.gen + 1); } }
  /** Send out what has happened up to now (also straight after a hit, so a kill shows at once). */
  flush(id) { const A = this.areas.get(id); if (A && A.sim.out.length) { const l = A.sim.out; A.sim.out = []; this.o.events(id, l, this.sim); } }
  bossWatch(A) { const s = A.sim, b = s.boss; if (!b || !b.awake) return; let up = false, dn = false; for (const p of s.players.values()) if (p.down) dn = true; else if (!p.safe) up = true; A.quiet = up ? 0 : (A.quiet || 0) + STEP; if (A.quiet > (dn ? 0.3 : 4)) { A.quiet = 0; s.resetBoss(dn); } }
  /** A player walks onto a floor. Returns what their PC needs to build the same one. */
  enter(pid, id, at) {
    this.leave(pid); const info = parseArea(id); this.where.set(pid, id); if (!info) return { a: id, seed: 1, w: null };
    this.forget(); let A = this.areas.get(id); if (A) { this.put(A, pid, at); return { a: id, seed: A.seed, w: A.sim.welcome() }; }
    const gen = this.gens.get(id) || 0, seed = hashSeed(this.seed, id, gen), plan = planOf(info, seed); A = { gen, seed, left: 0, sim: new AreaSim({ ...plan, grid: plan.grid.slice() }, { ...info, omens: omensOf(info, seed) }, { seed: hashSeed(seed, 'mobs', this.sim) }) }; this.areas.set(id, A); this.put(A, pid, at); return { a: id, seed, w: A.sim.welcome() };
  }
  put(A, pid, at) { const s = at || A.sim.plan.start; A.sim.setPlayer(pid, { x: s.x, z: s.z, r: 0.4, down: false, hidden: false, safe: true, gone: false }); }
  leave(pid) { const id = this.where.get(pid), A = this.areas.get(id); if (A) { A.sim.removePlayer(pid); A.left = this.sim; } this.where.delete(pid); }
  simOf(pid) { return this.areas.get(this.where.get(pid))?.sim || null; }
  /** Where a player is and what they are doing (pose() of the hero, plus safe). */
  pose(pid, p, safe) { const s = this.simOf(pid); if (s) s.setPlayer(pid, { x: p.x, z: p.z, down: !!p.dn, hidden: !!p.hd, dodge: !!(p.dg || p.air), safe: !!safe }); }
  /** Everything a player may ask of the monsters. m.t says what. */
  ask(pid, m) {
    const s = this.simOf(pid); if (!s) return; if (m.t === 'hit') { s.applyHit(pid, m); this.flush(this.where.get(pid)); } else if (m.t === 'ally') s.addAlly(pid, m.m); else if (m.t === 'rally') s.rally(pid, m.x, m.z); else if (m.t === 'brk') { if (m.id != null) s.breakProp(m.id, pid); else s.breakCrack(m.cx, m.cy); this.flush(this.where.get(pid)); } else if (m.t === 'plate') s.stepPlate(m.id); else if (m.t === 'foe') s.addFoe(pid, m); else if (m.t === 'seal') s.breakSeal(m.id); else if (m.t === 'mim') s.openMimic(m.id); else if (m.t === 'wake' && s.boss?.awake && ![...s.players.values()].some((p) => p.pid !== pid && !p.down && !p.safe)) s.resetBoss(true);
  }
}
