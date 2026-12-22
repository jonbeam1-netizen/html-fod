// One floor's monsters, run by the host. No three.js, no DOM. Players report where they are; this decides what monsters do.
// It never hurts a hero itself: it sends out events (strike, shot, zone, die...) and every player checks them against their own hero.
import { TRAP, trapTime, trapLive, trapTouch, trapReach } from '../world/traps.js';
import { clamp, dist, dist2, angTo, angDiff, dirX, dirZ, makeRng, hashSeed, TAU } from '../core/util.js';
import { CELL, cellOf, walkable, moveCircle, lineClear, flowField } from '../world/grid.js';
import { MONSTERS, MONSTER_IDS, ALLIES, ROSTER, ELITE_MODS, hpBase, dmgBase, TUNE, paceOf } from '../data/monsters.js';
import { makeBossBrain } from './bosses.js';
const KEG_R = 3.4; // how far a fire keg reaches, in metres

export const ST = ['idle', 'move', 'wind', 'strike', 'rec', 'stun', 'spawn', 'flee', 'lie', 'back', 'circle'];
const stIx = Object.fromEntries(ST.map((s, i) => [s, i]));
export const MOD_IDS = Object.keys(ELITE_MODS);
export const F = { FROZEN: 1, BURN: 2, POISON: 4, SLOW: 8, MARK: 16, ALLY: 32, DECOY: 64, IMMUNE: 128 };
const tmp = { x: 0, z: 0, hit: false };
/** How far a push of a given power moves a tier: at or under the power all of it, then half, a flinch, nothing. */
export const pushShare = (w, pw) => (w >= 9 ? 0 : w <= pw ? 1 : w === pw + 1 ? 0.5 : w === pw + 2 ? 0.2 : 0);
const SLOW_TURN = 0.7;   // 40 degrees a second while winding up
/** How fast a dead one leaves, in m/s (Jon's physics deaths): the killer's level first (1: 1.5, 10: 4.9, 20: 10.3, 30: 16.8, 40: 24), then how much the last blow was worth and how hard it pushes. */
const THROW = [[1, 1.5], [10, 4.9], [20, 10.3], [30, 16.8], [40, 24]];
export function throwSpeed(level, over, push = 0) { let v = 24; for (let i = 1; i < THROW.length; i++) if (level <= THROW[i][0]) { const [a, x] = THROW[i - 1], [b, y] = THROW[i]; v = x + (y - x) * Math.max(0, level - a) / (b - a); break; } return Math.min(26, v * clamp(0.75 + over * 0.45, 0.8, 1.7) + Math.min(3, Math.abs(push)) * 0.7); }
/** How much tougher monsters are for n players (applied to damage as it lands, so it follows people coming and going). */
export const crowdHp = (n, boss) => 1 + (n - 1) * (boss ? 0.7 : 0.4);

export class AreaSim {
  /** @param {object} plan @param {object} info floorInfo @param {{seed?:number}} o */
  constructor(plan, info, o = {}) {
    this.plan = plan; this.info = info; this.mlvl = info.mlvl || 1; this.units = new Map(); this.players = new Map(); this.out = []; this.time = 0; this.nextId = 1;
    this.rng = makeRng(hashSeed(o.seed ?? 1, info.id, 'mobs', Date.now())); this.brokenProps = new Set(); this.lit = new Set(); this.brokenCracks = new Set(); this.mimics = new Set(); this.plates = new Map(); this.seals = new Map(); this.clock = 0; this.exitOpen = info.kind !== 'boss'; this.boss = null; this.bossDead = false; this.fieldT = 0; this.kills = 0; this.total = 0;
    this.hash = new Map(); this.later = []; this.pace = paceOf(info.level || 1);
    if (info.kind !== 'town') this.populate();
  }
  // ---------- filling the floor ----------
  populate() {
    const r = this.rng, ros = ROSTER[this.info.theme] || ROSTER.crypt, early = this.info.level === 1;
    const packPick = new Map();
    for (const s of this.plan.spawns) {
      const key = s.pack + s.role; let type = packPick.get(key);
      let list = ros[s.role]; if (early && this.info.floor === 1) list = list.filter((e) => e[0] !== 'raiser' && e[0] !== 'ghoul');
      if (!type || (s.role === 'fodder' && r.chance(0.35))) { type = r.weighted(list); packPick.set(key, type); }
      const u = this.spawn(type, s.x, s.z, { pack: s.pack, asleep: true, champion: s.champion || (this.omen('kings') && s.role === 'tough' && r.chance(0.6)) }); if (this.omen('swarm') && s.role === 'fodder' && r.chance(0.6)) { const k = this.spawn(type, s.x + r.range(-1.2, 1.2), s.z + r.range(-1.2, 1.2), { pack: s.pack, asleep: true }); this.unstick(k); } if (u.def.lies && !u.mods && r.chance(u.def.lies)) u.st = 'lie';
    }
    if (this.info.boss) { const b = this.plan.bossSpot; this.boss = this.spawn(this.info.boss, b.x, b.z, { asleep: true, pack: -99 }); this.boss.brain = makeBossBrain(this.info.boss, this, this.boss); }
    else if (this.info.level > 1 && r.chance(this.plan.stash ? 0.6 : 0.35)) { const s = this.plan.stash || r.pick(this.plan.spawns); if (s) this.spawn('robber', s.x, s.z, { pack: -7, asleep: true }); }
    if (this.omen('robbers')) for (const s of r.shuffle(this.plan.spawns.slice()).slice(0, 3)) this.spawn('robber', s.x, s.z, { pack: -7 - s.pack, asleep: true });
    this.total = this.units.size; this.huntT = 30; this.hunts = 0;
  }
  omen(k) { return !!this.info.omens?.includes(k); }
  /** Hunted: every 40 s a few climb out of the ground around somebody. Six times at most. */
  hunt(dt) {
    this.huntT -= dt; if (this.huntT > 0 || this.hunts >= 6) return; const l = [...this.players.values()].filter((p) => !p.down && !p.safe); if (!l.length) { this.huntT = 3; return; } this.huntT = 40; this.hunts++;
    const p = this.rng.pick(l), a0 = this.rng() * TAU, ros = ROSTER[this.info.theme] || ROSTER.crypt; for (let i = 0; i < 5 + Math.min(4, Math.floor(this.info.level / 3)); i++) { const a = a0 + i * 1.3, d = this.rng.range(6, 8.5), x = p.x + dirX(a) * d, z = p.z + dirZ(a) * d; if (!walkable(this.plan, x, z) || !lineClear(this.plan, p.x, p.z, x, z)) continue; const u = this.spawn(this.rng.weighted(i ? ros.fodder : ros.normal), x, z, { rise: true, pack: 900 + this.hunts }); this.unstick(u); u.tgt = p; }
  }
  /** Send a player's dead at a spot. */
  rally(pid, x, z) { for (const u of this.units.values()) if (u.owner === pid && u.ally && !u.decoy) { let b = null, bd = 80; for (const m of this.units.values()) if (!m.ally && !m.dead) { const d = dist2(m.x, m.z, x, z); if (d < bd) { bd = d; b = m; } } if (b) { this.wake(b); u.tgt = b; u.think = 2.5; } } }
  spawn(type, x, z, o = {}) {
    const def = MONSTERS[type], r = this.rng; const u = { id: this.nextId++, type, ti: MONSTER_IDS.indexOf(type), def, x, z, a: r.range(0, TAU), st: 'idle', t: 0, dur: 1, atk: null, ai: -1, cd: {}, gcd: r.range(0.2, 1.2), kx: 0, kz: 0, slow: 0, slowT: 0, frz: 0, frzImm: 0, burnD: 0, burnT: 0, poisN: 0, poisD: 0, poisT: 0, mark: 0, markT: 0, fear: 0, stag: 0, awake: !o.asleep, pack: o.pack ?? 0, mods: null, scale: 1, ally: false, owner: -1, life: Infinity, tgt: null, r: def.r, spd: def.spd * r.range(0.92, 1.08), side: r.chance(0.5) ? 1 : -1, orbit: r.range(-0.9, 0.9), think: r.range(0, 0.3), lastBy: -1, summoned: !!o.summoned, lvl: this.mlvl, blinkT: 1 };
    let hp = def.hp * hpBase(this.mlvl); u.dmg = dmgBase(this.mlvl); if (def.role === 'boss') { hp *= TUNE.bossHp * Math.max(0.62, 1 - Math.max(0, this.mlvl - 30) * 0.0085); /* below the last door a boss would else take five minutes */ u.dmg *= TUNE.bossDmg; } if (this.info.omens?.length) { if (this.omen('swarm') && def.role === 'fodder') hp *= 0.65; if (this.omen('glass')) u.dmg *= 1.35; if (this.omen('frenzy')) { u.spd *= 1.22; hp *= 0.85; } if (o.again) { hp *= 0.6; u.again = true; } }
    if (o.champion && def.role !== 'boss') { const n = 1 + (this.info.level >= 4 ? 1 : 0) + (this.info.level >= 11 ? 1 : 0); u.mods = r.shuffle(MOD_IDS.filter((m) => !(m === 'splitting' && type === 'husk')).slice()).slice(0, n); hp *= def.role === 'fodder' ? 5 : def.role === 'normal' ? 4 : 2.2; u.dmg *= 1.25; u.scale = def.role === 'tough' ? 1.18 : 1.35; u.r *= u.scale; if (u.mods.includes('swift')) u.spd *= 1.35; }
    if (type === 'robber') u.life = Infinity;
    u.hp = u.max = hp; if (o.rise) { u.st = 'spawn'; u.dur = 0.7; }
    this.units.set(u.id, u); return u;
  }
  /** One of the Gravecaller's dead (or a decoy). m: {kind,x,z,hp,dmg,cap,dur,boom} */
  addAlly(pid, m) {
    const mine = [...this.units.values()].filter((u) => u.owner === pid && u.akind === m.kind); while (m.cap && mine.length >= m.cap) this.kill(mine.shift(), pid, 0, 0, 0.5);
    const al = ALLIES[m.kind] || ALLIES.skeleton, u = this.spawn(al.model, m.x, m.z, { rise: true }); this.unstick(u);
    Object.assign(u, { ally: true, owner: pid, akind: m.kind, hp: m.hp, max: m.hp, dmg: m.dmg, spd: al.spd, r: al.r, life: m.dur || Infinity, boom: m.boom || 0, awake: true, summoned: true }); if (m.kind === 'decoy') { u.decoy = true; u.st = 'idle'; } return u;
  }
  unstick(u) { if (walkable(this.plan, u.x, u.z)) return; let best = null, bd = 1e9; for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = (Math.floor(u.x / CELL) + dx + 0.5) * CELL, z = (Math.floor(u.z / CELL) + dy + 0.5) * CELL; if (walkable(this.plan, x, z)) { const d = dist2(x, z, u.x, u.z); if (d < bd) { bd = d; best = [x, z]; } } } if (best) [u.x, u.z] = best; }
  emit(e) { this.out.push(e); }
  after(s, fn) { this.later.push({ at: this.time + s, fn }); }
  // ---------- players ----------
  setPlayer(pid, p) { const o = this.players.get(pid) || { pid, field: null, fcx: -1, fcy: -1, slots: 0 }; Object.assign(o, p); this.players.set(pid, o); }
  removePlayer(pid) { const pl = this.players.get(pid); if (pl) pl.gone = true; this.players.delete(pid); for (const u of [...this.units.values()]) if (u.owner === pid) this.kill(u, -1, 0, 0, 0.5); }
  get n() { return Math.max(1, this.players.size); }
  // ---------- being hit ----------
  /** h: {l:[[id,dmg,crit]], x,z (where it came from), push, stag, st:{burn:[dps,s,boom],slow:[p,s],freeze:s,stun:s,pois:[dps,s,max,spread],mark:[p,s],fear:s,lift:s}, quiet} */
  applyHit(pid, h) {
    const s = h.st || {};
    for (const [id, dmg0] of h.l) {
      const u = this.units.get(id); if (!u || u.ally || u.dead || u.immune || !(dmg0 >= 0)) continue; const big = u.def.role === 'boss';
      let dmg = dmg0 / crowdHp(this.n, big); if (this.omen('glass')) dmg *= 1.45; if (u.mods?.includes('stone')) dmg *= 0.6; if (u.mark && u.markT > 0) dmg *= 1 + u.mark * (big ? 0.5 : 1);
      if (u.def.shield && u.st !== 'rec' && u.st !== 'stun' && u.frz <= 0 && h.x != null && Math.abs(angDiff(u.a, angTo(u.x, u.z, h.x, h.z))) < 0.9) dmg *= 0.5;
      u.hp -= dmg; u.lastBy = pid; if (!u.awake) this.wake(u);
      const w = u.def.weight; let dx = 0, dz = 0; if (h.x != null) { dx = u.x - h.x; dz = u.z - h.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d; }
      if (u.hp <= 0) { this.kill(u, pid, dx, dz, clamp(0.7 + Math.abs(h.push || 0) * 0.5 + dmg / u.max * 0.4, 0.7, 3), throwSpeed(h.kl || 1, dmg / u.max, h.push)); continue; }
      const pw = h.pw ?? 3; u.hurtT = this.time + 6; if (h.push && w < 9) { const k = h.push * 9 * pushShare(w, pw); u.kx += dx * k; u.kz += dz * k; if (h.push > 1.2 && w <= pw) u.slam = 0.45; u.slamBy = pid; u.slamD = h.wall ? dmg0 * h.wall : 0; }
      const pl = this.players.get(pid); if (pl) pl.busy = this.time + 5; const cc = big ? 0 : w >= 4 ? 0.5 : 1;
      if (s.burn) { u.burnD = Math.max(u.burnT > 0 ? u.burnD : 0, s.burn[0]); u.burnT = s.burn[1]; u.burnBoom = Math.max(u.burnBoom || 0, s.burn[2] || 0); u.burnSpread = u.burnSpread || s.burn[3]; }
      if (s.pois) { u.poisN = Math.min(s.pois[2], (u.poisT > 0 ? u.poisN : 0) + 1); u.poisD = Math.max(u.poisT > 0 ? u.poisD : 0, s.pois[0]); u.poisT = s.pois[1]; u.poisSpread = u.poisSpread || s.pois[3]; u.weak = u.weak || s.pois[4]; }
      if (s.slow) { u.slow = Math.max(u.slowT > 0 ? u.slow : 0, s.slow[0] * (big ? 0.35 : 1)); u.slowT = Math.max(u.slowT, s.slow[1]); }
      if (s.mark) { u.mark = Math.max(u.mark, s.mark[0]); u.markT = s.mark[1]; }
      if (cc) {
        if (s.freeze && u.frzImm <= this.time) { u.frz = Math.max(u.frz, s.freeze * cc); u.frzImm = this.time + s.freeze * cc + (w >= 4 ? 5 : 3); }
        if (s.fear) u.fear = Math.max(u.fear, s.fear * cc);
        if (s.stun) this.stun(u, s.stun * (h.parry ? 1 : cc)); const hard = h.stag || 0, busy = u.st === 'wind' || u.st === 'strike';
        // a blow during the wind-up breaks that swing; the next one cannot be broken. Heavies only break from something strong
        if (u.st === 'wind' && hard >= 0.5 && ((w <= 3 && !u.arm) || (pw >= 3 && hard >= 4))) { u.arm = true; u.stag = 0; this.emit({ t: 'fx', k: 'break', id: u.id, x: r2(u.x), z: r2(u.z), r: 1 }); this.stun(u, w >= 4 ? 0.9 : 0.45); }
        u.stag += h.stag || 0; const need = [0, 0.4, 0.9, 3, 9, 14][Math.min(5, w)] * (u.mods ? 2.5 : 1);
        if (u.stag >= need && !busy && !(u.st === 'stun' && u.t < 0.1)) { u.stag = 0; this.stun(u, w >= 4 ? 1.0 : 0.28); }
      }
      if (big && u.brain) u.brain.onHit?.(dmg);
    }
  }
  stun(u, s) { if (u.st === 'spawn' || u.def.role === 'boss') return; const left = u.st === 'stun' ? u.dur - u.t : 0; if (s <= left) return; u.st = 'stun'; u.t = 0; u.dur = s; u.atk = null; }
  wake(u) { if (u.awake) return; u.awake = true; if (u.st === 'lie') { u.st = 'spawn'; u.t = 0; u.dur = 1.3 + this.rng() * 0.5; } for (const o of this.units.values()) if (!o.awake && o.pack === u.pack && !o.ally) { o.awake = true; o.gcd += this.rng() * 0.5; } }
  /** Shoved over the edge? Everything but bosses, champions and the raised dead goes down; a heavy one needs a real blow. n: which way, sp: how fast. */
  overEdge(u, nx, nz, sp) { if (u.ally || u.mods || u.foe || u.st === 'lie' || u.def.weight > 4 || sp < (u.def.weight === 4 ? 8 : 3.4)) return false; const r = Math.min(u.r, 0.7) + 0.4; return cellOf(this.plan, u.x + nx * r, u.z + nz * r) === 2; }
  kill(u, pid, dx, dz, f, v, fell) {
    if (u.dead) return; u.dead = true; this.units.delete(u.id); const big = u.def.role === 'boss';
    this.emit({ t: 'die', id: u.id, ti: u.ti, x: r2(u.x), z: r2(u.z), dx: r2(dx), dz: r2(dz), f: r2(f), v: r2(v ?? 1.5), by: pid, ally: u.ally ? 1 : 0, sum: u.summoned ? 1 : 0, mods: u.mods ? u.mods.length : 0, lvl: this.mlvl, gone: u.escaped ? 1 : 0, pit: fell ? 1 : undefined, foe: u.foe ? [u.foe.name, u.foe.rank] : undefined });
    if (u.ally) { if (u.boom) this.blast(u.x, u.z, 2.6, u.boom, u.owner, 'bone', 2); return; }
    if (u.escaped) return; this.kills++;
    if (u.burnT > 0 && u.burnBoom) this.blast(u.x, u.z, 2.4, u.burnBoom, pid, 'ember', 0.6, { burn: [u.burnD, 3, 0, u.burnSpread] });
    if (u.poisT > 0 && u.poisSpread) this.blast(u.x, u.z, 3, 0, pid, 'venom', 0, { pois: [u.poisD, 4, u.poisN, 0, u.weak] }, u.poisN);
    if (u.mods?.includes('splitting')) for (let i = 0; i < 4; i++) { const a = i / 4 * TAU, k = this.spawn(this.rng.weighted((ROSTER[this.info.theme] || ROSTER.crypt).fodder), u.x + dirX(a), u.z + dirZ(a), { rise: true, summoned: true }); this.unstick(k); }
    if (fell) return; // nothing rises or bursts out of a pit
    if (this.omen('restless') && u.def.role === 'fodder' && u.type !== 'husk' && u.type !== 'spent' && !u.again && !u.summoned && this.rng.chance(0.45)) { const { x, z, type } = u; this.after(2.8, () => { const k = this.spawn(type, x, z, { rise: true, summoned: true, again: true, pack: u.pack }); this.unstick(k); }); }
    if (u.type === 'husk') this.zoneBlast(u, 2.2, 0.9 * u.dmg, 0.35);
    if (big) this.bossDown(u);
  }
  bossDown(u) { this.bossDead = true; this.exitOpen = true; for (const o of [...this.units.values()]) if (!o.ally) this.kill(o, u.lastBy, 0, 0, 1); this.emit({ t: 'bossdead', id: u.type, x: u.x, z: u.z }); this.emit({ t: 'exit' }); this.boss = null; }
  /** Everybody fell or left: the boss goes home, whole again, and waits. */
  resetBoss(fell) { const b = this.boss; if (!b) return; b.full ??= b.max; const left = b.kept = fell ? Math.max(0.67, (1 + clamp(b.hp / b.max, 0, 1)) / 2) : b.kept || 1; /* a try that failed still counts: it heals only half of what you did to it, but always starts in its first phase */ b.tries = Math.min(4, (b.tries || 0) + (fell ? 1 : 0)); b.max = b.full * (1 - 0.06 * b.tries); /* each time it beats you it starts the next try a little weaker, down to three quarters */ for (const o of [...this.units.values()]) if (o.summoned && !o.ally) this.kill(o, -1, 0, 0, 0.5); b.hp = b.max * left; const s = this.plan.bossSpot; b.x = s.x; b.z = s.z; b.awake = false; b.immune = false; b.jump = (b.jump || 0) + 1; b.phase = 1; b.st = 'idle'; b.t = 0; b.tgt = null; b.burnT = b.poisT = b.slowT = b.markT = 0; b.brain = makeBossBrain(b.type, this, b); }
  /** A hero stood on a plate. */
  stepPlate(id) { const T = this.plan.traps.find((t) => t.id === id && t.kind === 'plate'); if (!T || (this.plates.get(id) ?? -9) > this.clock - 2) return; this.plates.set(id, this.clock); this.emit({ t: 'plate', id, at: r2(this.clock) }); }
  /** Traps do not care whom they hurt: lead monsters over them. */
  trapStep() {
    let l = null; for (const T of this.plan.traps) { const at = this.plates.get(T.id); if (T.kind === 'plate' && at == null) continue; const t = trapTime(T, this.clock, at); if (!trapLive(T, t)) continue; if (!l) { l = []; for (const u of this.units.values()) if (u.awake && !u.ally && u.def.role !== 'boss' && u.st !== 'spawn' && !(u.trapT > this.time)) l.push(u); } if (!l.length) return; const R = trapReach(T) ** 2, K = TRAP[T.kind];
      for (const u of l) { if (u.dead || u.trapT > this.time || dist2(u.x, u.z, T.x, T.z) > R || !trapTouch(T, t, u.x, u.z)) continue; u.trapT = this.time + 0.8; u.hp -= hpBase(this.mlvl) * K.mob; if (K.el === 'fire') { u.burnT = Math.max(u.burnT, 2); u.burnD = Math.max(u.burnD, hpBase(this.mlvl) * 0.08); } const a = Math.atan2(u.x - T.x, u.z - T.z); if (u.hp <= 0) this.kill(u, u.lastBy, dirX(a), dirZ(a), 1.4, 3); } }
  }
  /** Harm monsters around a spot (side effects of a hero's hits). */
  blast(x, z, r, dmg, pid, kind, push, st, n) { this.emit({ t: 'fx', k: kind, x: r2(x), z: r2(z), r }); this.after(0.06, () => { const l = []; for (const u of this.units.values()) if (!u.ally && dist2(x, z, u.x, u.z) < (r + u.r) ** 2) l.push([u.id, dmg]); for (let i = 0; i < (n || 1) && l.length; i++) this.applyHit(pid, { l: l.filter(([id]) => this.units.has(id)), x, z, push: i ? 0 : push, stag: i ? 0 : 0.5, st }); }); }
  zoneBlast(u, r, dmg, delay) { this.emit({ t: 'mark', look: 'spore', kind: 'circle', x: r2(u.x), z: r2(u.z), r, dur: delay }); const x = u.x, z = u.z, d = dmg; this.after(delay, () => this.strike({ x, z, a: 0, ti: u.ti, id: 0, mul: 1 }, { kind: 'circle', r, dmg: d, push: 1.5, el: 'venom' }, true)); }
  breakProp(id, pid) { if (this.brokenProps.has(id)) return; const p = this.plan.props.find((q) => q.id === id); if (!p) return; if (p.kind === 'keg') return this.lightKeg(p, pid, 0.7); this.brokenProps.add(id); this.emit({ t: 'prop', id }); }
  /** A fire keg hisses, then bursts: it takes a share of every monster's life, throws them, sets off kegs close by, and hurts a hero who stays. */
  lightKeg(p, pid, wait) {
    if (this.lit.has(p.id)) return; this.lit.add(p.id); this.emit({ t: 'fuse', id: p.id, s: wait });
    this.after(wait, () => { this.brokenProps.add(p.id); this.emit({ t: 'prop', id: p.id }); this.emit({ t: 'fx', k: 'ember', x: r2(p.x), z: r2(p.z), r: KEG_R, keg: 1 });
      this.strike({ x: p.x, z: p.z, a: 0, ti: 0, id: 0, mul: 1 }, { kind: 'circle', r: KEG_R - 0.5, dmg: dmgBase(this.mlvl) * 1.1, push: 2, el: 'fire' }, true);
      for (const u of [...this.units.values()]) { if (u.ally || dist2(u.x, u.z, p.x, p.z) > (KEG_R + u.r) ** 2 || !lineClear(this.plan, p.x, p.z, u.x, u.z)) continue; const big = u.def.role === 'boss', d = u.max * (big ? 0.03 : u.mods ? 0.15 : { fodder: 0.7, normal: 0.5 }[u.def.role] || 0.3); this.emit({ t: 'num', id: u.id, d: Math.round(d), pid }); this.applyHit(pid, { l: [[u.id, d * crowdHp(this.n, big)]], x: p.x, z: p.z, push: 1.6, pw: 4, stag: 4, st: { burn: [d * 0.05, 3] } }); }
      for (const q of this.plan.props) if (!this.brokenProps.has(q.id) && dist2(q.x, q.z, p.x, p.z) < (KEG_R + 0.4) ** 2) { if (q.kind === 'keg') this.lightKeg(q, pid, 0.18); else this.breakProp(q.id, pid); } });
  }
  breakCrack(cx, cy) { const k = cx + ',' + cy; if (this.brokenCracks.has(k)) return; const c = this.plan.cracks.find((q) => q.cx === cx && q.cy === cy); if (!c) return; for (const o of this.plan.cracks) if (Math.abs(o.cx - cx) + Math.abs(o.cy - cy) < 4) { this.brokenCracks.add(o.cx + ',' + o.cy); this.plan.grid[o.cy * this.plan.w + o.cx] = 1; this.emit({ t: 'crack', cx: o.cx, cy: o.cy }); } }
  /** The one that beat a hero gets a name, grows, and sits on their gold. m: {type,name,rank,x,z,id}: id is the monster that did it, if it still stands. */
  addFoe(pid, m) {
    const def = MONSTERS[m.type]; if (!def || this.info.boss || !['fodder', 'normal', 'tough'].includes(def.role)) return; const name = String(m.name).slice(0, 40), rank = clamp(m.rank | 0, 1, 3); for (const u of this.units.values()) if (u.foe?.name === name && u.foe.pid === pid) return;
    const old = this.units.get(m.id); if (old && !old.ally && !old.dead && old.def.role !== 'boss') { old.dead = true; this.units.delete(old.id); }
    const s = Number.isFinite(m.x) && walkable(this.plan, m.x, m.z) ? m : this.plan.spawns.find((q) => q.champion) || this.plan.spawns[0]; if (!s) return;
    const u = this.spawn(m.type, s.x, s.z, { champion: true, asleep: true, pack: -200 - pid }); u.hp = u.max *= 1 + 0.3 * rank; u.dmg *= 1 + 0.08 * rank; u.foe = { name, rank, pid }; this.unstick(u); this.emit({ t: 'foe', id: u.id, name, rank, pid });
  }
  /** Somebody broke the seal of a chained chest: three waves rise round it, then the chain bursts. */
  breakSeal(id) { const c = this.plan.chests.find((q) => q.id === id && q.sealed); if (!c || this.seals.has(id)) return; this.seals.set(id, { st: 1, c, wave: 0, wait: 1.1, alone: 0 }); this.emit({ t: 'seal', id, st: 1 }); }
  sealStep(dt) {
    for (const [id, S] of this.seals) { if (S.st !== 1) continue; const c = S.c, mine = [...this.units.values()].filter((u) => u.seal === id), here = [...this.players.values()].filter((p) => !p.down && !p.safe && dist2(p.x, p.z, c.x, c.z) < 30 * 30);
      S.alone = here.length ? 0 : S.alone + dt; if (S.alone > 6) { for (const u of mine) this.kill(u, -1, 0, 0, 0.4); this.seals.delete(id); this.emit({ t: 'seal', id, st: 0 }); continue; }
      if (mine.length > (S.wave < 3 ? 2 : 0) || (S.wait -= dt) > 0) continue; if (S.wave >= 3) { S.st = 2; this.emit({ t: 'seal', id, st: 2 }); continue; }
      const ros = ROSTER[this.info.theme] || ROSTER.crypt, r = this.rng, w = S.wave++, deep = Math.min(4, Math.floor(this.info.level / 4)), l = []; S.wait = 0.8; for (let i = 0; i < 4 + w * 2 + deep; i++) l.push(r.weighted(ros.fodder)); for (let i = 0; i < 1 + w; i++) l.push(r.weighted(ros.normal)); if (w === 2) l.push(r.weighted(ros.tough));
      const a0 = r() * TAU; l.forEach((type, i) => { let x = c.x, z = c.z; for (let t = 0; t < 8; t++) { const a = a0 + i / l.length * TAU + t * 0.7, d = r.range(3.5, 6.5) - t * 0.3; x = c.x + dirX(a) * d; z = c.z + dirZ(a) * d; if (walkable(this.plan, x, z) && lineClear(this.plan, c.x + dirX(c.a || 0) * 1.4, c.z + dirZ(c.a || 0) * 1.4, x, z)) break; } const u = this.spawn(type, x, z, { rise: true, summoned: true, pack: 800 }); this.unstick(u); u.seal = id; if (here.length) u.tgt = r.pick(here); }); this.emit({ t: 'seal', id, st: 1, w: S.wave }); }
  }
  openMimic(id) { if (this.mimics.has(id)) return; const c = this.plan.chests.find((q) => q.id === id && q.mimic); if (!c) return; this.mimics.add(id); this.emit({ t: 'mimic', id }); const u = this.spawn('mimic', c.x, c.z, {}); u.st = 'stun'; u.dur = 0.35; u.a = c.a || 0; }
  /** What a newcomer needs to know about the floor. */
  welcome() { return { props: [...this.brokenProps], cracks: [...this.brokenCracks], mimics: [...this.mimics], seals: [...this.seals].map(([id, S]) => [id, S.st]), foes: [...this.units.values()].filter((u) => u.foe).map((u) => ({ id: u.id, ...u.foe })), exit: this.exitOpen, bossDead: this.bossDead }; }

  // ---------- a monster's blow ----------
  /** Tell everyone a blow lands now; the dead that fight for heroes are checked here. */
  strike(u, s, raw) {
    const mul = raw ? 1 : u.dmg * (u.poisT > 0 && u.weak ? 0.75 : 1), e = { t: 'strike', id: u.id, ti: u.ti, k: s.kind, x: r2(s.x ?? u.x), z: r2(s.z ?? u.z), a: r2(s.a ?? u.a), d: r2((s.dmg || 1) * mul), p: s.push || 0, el: s.el, lvl: this.mlvl, wt: u.def?.weight ?? 3 }; if (s.big) e.b = 1; if (s.low) e.low = 1;
    if (s.kind === 'arc') { e.r = r2(s.reach * (u.scale || 1)); e.h = s.half; } else if (s.kind === 'circle') { e.r = s.r; if (s.r0) e.r0 = s.r0; } else { e.len = s.len; e.w = s.width; } if (s.st) e.st = s.st; if (s.fx) e.fx = s.fx;
    this.emit(e); if (u.mods?.includes('thirsty')) u.hp = Math.min(u.max, u.hp + u.max * 0.05);
    for (const o of this.units.values()) if (o.ally && !o.decoy && inShape(e, o.x, o.z, o.r)) { o.hp -= e.d * 0.8; if (o.hp <= 0) this.kill(o, -1, dirX(e.a), dirZ(e.a), 1); }
  }
  shoot(u, s, a) { const w = dirX(a) * (u.r + 0.3), v = dirZ(a) * (u.r + 0.3); this.emit({ t: 'shot', id: this.nextId++, by: u.id, ti: u.ti, k: s.shot, x: r2(u.x + w), z: r2(u.z + v), a: r2(a), v: s.speed, d: r2(s.dmg * u.dmg * (u.poisT > 0 && u.weak ? 0.75 : 1)), el: s.el, lvl: this.mlvl, life: s.life || 2.2, sc: s.sc }); }
  mark(o) { this.emit({ t: 'mark', ...o, x: r2(o.x), z: r2(o.z) }); }
  zone(o) { this.emit({ t: 'zone', id: this.nextId++, lvl: this.mlvl, ...o, x: r2(o.x), z: r2(o.z) }); }

  // ---------- every step ----------
  update(dt) {
    this.time += dt; if (this.later.length) { const now = this.later.filter((l) => l.at <= this.time); if (now.length) { this.later = this.later.filter((l) => l.at > this.time); for (const l of now) l.fn(); } }
    if (this.omen('hunted')) this.hunt(dt); this.trapStep(); if (this.seals.size) this.sealStep(dt);
    this.fieldT -= dt; if (this.fieldT <= 0) { this.fieldT = 0.2; for (const p of this.players.values()) { const cx = Math.floor(p.x / CELL), cy = Math.floor(p.z / CELL); if (cx !== p.fcx || cy !== p.fcy || !p.field) { p.fcx = cx; p.fcy = cy; p.field = flowField(this.plan, p.x, p.z, 45, p.field); } } }
    for (const p of this.players.values()) { p.slots = 0; p.fightT = p.busy > this.time ? (p.fightT || 0) + dt : 0; } this.crowdT = (this.crowdT || 0) - dt; if (this.crowdT <= 0) { this.crowdT = 0.25; for (const p of this.players.values()) this.crowd(p); }
    for (const u of this.units.values()) if ((u.st === 'wind' || u.st === 'strike') && u.tgt && u.tgt.pid !== undefined && !u.ally) u.tgt.slots = (u.tgt.slots || 0) + (u.def.role === 'fodder' ? 1 : 1.5);
    // neighbours for keeping apart
    this.hash.clear(); for (const u of this.units.values()) { if (!u.awake) continue; const k = (Math.floor(u.x / 2) << 12) ^ Math.floor(u.z / 2); let l = this.hash.get(k); if (!l) this.hash.set(k, l = []); l.push(u); }
    for (const u of this.units.values()) this.step(u, dt);
  }
  /** Who fights this hero now, and where the others wait: 3 at first, one more every 5 seconds of fighting, more on deep floors. Whoever was hurt fights. */
  crowd(p) {
    const l = []; for (const u of this.units.values()) if (u.awake && !u.ally && u.tgt === p && u.def.role !== 'boss' && !u.def.keep && u.def.atk.length) { u.gapTo = dist(u.x, u.z, p.x, p.z); if (u.gapTo < 11) l.push(u); else u.fights = false; }
    const max = 3 + Math.min(6, Math.floor((this.info.level - 1) * TUNE.crowd)) + Math.floor((p.fightT || 0) / 5), score = (u) => u.gapTo - (u.fights ? 3 : 0) - (u.hurtT > this.time ? 50 : 0) - (u.def.role === 'tough' ? 1.5 : 0); l.sort((a, b) => score(a) - score(b));
    l.forEach((u, i) => { u.fights = i < max || u.hurtT > this.time; }); const ring = l.filter((u) => !u.fights); for (const u of ring) u.ra = Math.atan2(u.x - p.x, u.z - p.z); ring.sort((a, b) => a.ra - b.ra);
    const n = ring.length; ring.forEach((u, i) => { if (n < 2) { u.drift = 0; return; } const a = ring[(i + n - 1) % n].ra, b = ring[(i + 1) % n].ra, back = ((u.ra - a) % TAU + TAU) % TAU || TAU, fwd = ((b - u.ra) % TAU + TAU) % TAU || TAU; u.drift = Math.abs(fwd - back) < 0.35 ? 0 : fwd > back ? 1 : -1; });
  }
  step(u, dt) {
    if (u.dead) return; u.t += dt; u.think -= dt; const def = u.def;
    if (!u.awake) { if (u.think <= 0) { u.think = 0.25; for (const p of this.players.values()) if (!p.down && !p.safe && dist2(p.x, p.z, u.x, u.z) < (def.role === 'boss' ? 16 : u.st === 'lie' ? 6 : 12.5) ** 2 && lineClear(this.plan, u.x, u.z, p.x, p.z)) { this.wake(u); break; } } return; }
    if (u.life !== Infinity) { u.life -= dt; if (u.life <= 0) { this.kill(u, -1, 0, 0, 0.5); return; } }
    // lasting harm
    if (u.burnT > 0) { u.burnT -= dt; u.hp -= u.burnD * dt / crowdHp(this.n, def.role === 'boss'); if (u.burnSpread && this.rng() < dt * 1.2) for (const o of this.near(u.x, u.z)) if (o !== u && !o.ally && o.burnT <= 0 && dist2(o.x, o.z, u.x, u.z) < 2.6) { o.burnT = 2.5; o.burnD = u.burnD * 0.7; o.lastBy = u.lastBy; break; } }
    if (u.poisT > 0) { u.poisT -= dt; u.hp -= u.poisD * u.poisN * dt / crowdHp(this.n, def.role === 'boss'); } else { u.poisN = 0; u.weak = false; }
    if (u.hp <= 0) { this.kill(u, u.lastBy, 0, 0, 0.7); return; }
    if (u.slowT > 0) u.slowT -= dt; else u.slow = 0; if (u.markT > 0) u.markT -= dt; else u.mark = 0; u.stag = Math.max(0, u.stag - dt * 0.8);
    // being shoved
    if (u.kx || u.kz) { const sp = Math.hypot(u.kx, u.kz); moveCircle(this.plan, u.x, u.z, u.kx * dt, u.kz * dt, Math.min(u.r, 0.7), tmp); u.x = tmp.x; u.z = tmp.z;
      if (tmp.hit && this.overEdge(u, u.kx / sp, u.kz / sp, sp)) { this.kill(u, u.lastBy, u.kx / sp, u.kz / sp, 1, clamp(sp, 5.5, 11), true); return; }
      if (tmp.hit && u.slam > 0 && sp > 5) { u.slam = 0; this.stun(u, 0.6); this.emit({ t: 'fx', k: 'wall', x: r2(u.x), z: r2(u.z), r: 1 }); if (u.slamD) { const d = u.slamD; this.after(0.01, () => this.units.has(u.id) && this.applyHit(u.slamBy, { l: [[u.id, d]], stag: 1 })); this.emit({ t: 'num', id: u.id, d: Math.round(d), pid: u.slamBy }); } }
      // shoved hard, it knocks over the ones behind it
      if (sp > 6 && u.def.weight <= 3) for (const o of this.near(u.x, u.z)) { if (o === u || o.ally || o.dead || !o.awake && o.st === 'lie' || o.def.weight > Math.max(2, u.def.weight) || o.knockT > this.time || dist2(o.x, o.z, u.x, u.z) > (o.r + u.r + 0.15) ** 2 || (o.x - u.x) * u.kx + (o.z - u.z) * u.kz <= 0) continue; o.knockT = this.time + 0.5; o.lastBy = u.lastBy; o.kx += u.kx * 0.7; o.kz += u.kz * 0.7; if (!o.awake) this.wake(o); this.stun(o, 0.45); u.kx *= 0.75; u.kz *= 0.75; }
      const k = Math.exp(-9 * dt); u.kx *= k; u.kz *= k; if (Math.abs(u.kx) + Math.abs(u.kz) < 0.2) u.kx = u.kz = 0; }
    if (u.slam > 0) u.slam -= dt;
    if (u.frz > 0) { u.frz -= dt; u.t -= dt; return; }
    if (u.decoy) return; if (def.role === 'boss') { u.brain.update(dt); this.sep(u, dt, 0); return; }
    for (const k in u.cd) u.cd[k] -= dt; const q = (1 - u.slow) * dt; u.gcd -= q;
    if (u.mods) this.modStep(u, dt);
    if (u.st === 'spawn' || u.st === 'stun') { if (u.t >= u.dur) this.to(u, 'move'); this.sep(u, dt, 0.5); return; }
    // choose whom to go for
    if (u.think <= 0 || !u.tgt || u.tgt.gone) { u.think = 0.35 + this.rng() * 0.2; u.tgt = u.ally ? this.enemyFor(u) : this.targetFor(u); }
    const T = u.tgt; if (T && T.id && T.dead) { u.tgt = null; }
    if (u.fear > 0) { u.fear -= dt; if (T) { this.walk(u, u.x - T.x, u.z - T.z, u.spd, q); u.st = 'flee'; } this.sep(u, dt, 1); return; }
    if (u.st === 'flee') this.to(u, 'move');
    if (u.type === 'robber') { this.robber(u, dt, q); return; }
    if (u.st === 'wind') { if (T) this.turn(u, T.x, T.z, SLOW_TURN, q); if (u.t >= u.dur) this.land(u); this.sep(u, dt, 0.3); return; }
    if (u.st === 'strike') { if (u.atk.kind === 'lunge') { const v = u.atk.len / u.atk.hit; moveCircle(this.plan, u.x, u.z, dirX(u.a) * v * dt, dirZ(u.a) * v * dt, u.r * 0.8, tmp); u.x = tmp.x; u.z = tmp.z; } if (u.t >= u.dur) { u.st = 'rec'; u.t = 0; u.dur = u.missed ? Math.max(1, u.atk.rec) : u.atk.rec; } return; }
    if (u.st === 'rec') { if (u.t >= u.dur) { this.to(u, 'move'); if (!u.ally && !def.keep) { const k = this.rng(); u.foot = k < 0.3 ? 'stand' : k < 0.6 ? 'back' : 'circle'; u.footT = this.rng.range(0.6, 1.2) * (def.beast ? 0.6 : 1) * this.pace * this.pace; u.gcd = Math.max(u.gcd, u.footT); } } this.sep(u, dt, 0.5); return; }
    if (!T) { if (u.ally) { const o = this.players.get(u.owner); if (o) { const d = dist(u.x, u.z, o.x, o.z); if (d > 26) { u.x = o.x + this.rng.range(-1.5, 1.5); u.z = o.z + this.rng.range(-1.5, 1.5); this.unstick(u); } else if (d > 3.2 + (u.id % 4) * 0.5) { this.follow(u, o, u.spd * (d > 7 ? 1.35 : 1), q); u.st = 'move'; } else u.st = 'idle'; } } else u.st = 'idle'; this.sep(u, dt, 1); return; }
    const d = dist(u.x, u.z, T.x, T.z), gap = d - (T.r || 0.4), see = d < 18 && lineClear(this.plan, u.x, u.z, T.x, T.z), hero = !u.ally && !T.id; u.st = 'move'; if (u.footT > 0) u.footT -= q; if (gap < 2.4) u.met = true;
    // attack?
    if (u.gcd <= 0 && see) { const at = this.pick(u, gap); if (at && (!hero || ((def.keep ? (T.slots || 0) < 4 + this.info.level / 3 : u.fights !== false) && (T.lastWind || -1) < this.time - 0.13 && onScreen(T, u)))) { T.lastWind = this.time; this.begin(u, at, T); return; } }
    // walk
    if (def.blink && u.blinkT <= 0 && d > 4 && d < 11 && see) { u.blinkT = 5 + this.rng() * 4; const a = angTo(T.x, T.z, u.x, u.z) + this.rng.range(-1.2, 1.2), x = T.x + dirX(a) * 2.6, z = T.z + dirZ(a) * 2.6; if (walkable(this.plan, x, z)) { this.emit({ t: 'fx', k: 'blink', x: r2(u.x), z: r2(u.z), x2: r2(x), z2: r2(z), r: 1 }); u.x = x; u.z = z; u.jump = (u.jump || 0) + 1; u.st = 'spawn'; u.t = 0; u.dur = 0.35; return; } } u.blinkT -= dt;
    const keep = def.keep || 0;
    if (hero && see && !keep) {
      // you got away: people and bones stop, look at you, and come after you at a walk
      if (u.met && !def.beast && !u.mods && gap > 6) u.lostT = (u.lostT || 0) + q; else if (gap < 4.5) u.lostT = 0;
      if (u.lostT > 0) { if (u.lostT < 1) { this.turn(u, T.x, T.z, 4, q); u.st = 'idle'; } else this.walk(u, T.x - u.x, T.z - u.z, u.spd * 0.4, q); this.sep(u, dt, 1); return; }
      const near = this.meleeGap(u); if (u.footT > 0 && gap < near * 2 + 1.5) { // between two blows
        if (u.foot === 'back' && gap < near * 2 + 0.6) { this.walk(u, u.x - T.x, u.z - T.z, u.spd * 0.5, q, true); u.st = 'back'; } else if (u.foot === 'circle') { const a = angTo(u.x, u.z, T.x, T.z) + 1.45 * u.side; this.walk(u, dirX(a), dirZ(a), u.spd * 0.4, q, true); u.st = 'circle'; } else { this.turn(u, T.x, T.z, 4, q); u.st = 'idle'; } this.sep(u, dt, 1); return; }
      if (u.fights === false && gap < 9) { // not its turn: wait in a ring just out of reach and spread out
        const want = near + 2.2 + (u.id % 5) * 0.35, a = angTo(u.x, u.z, T.x, T.z); if (gap > want + 0.4) this.walk(u, dirX(a + u.orbit * 0.6), dirZ(a + u.orbit * 0.6), gap > want + 2 ? u.spd : u.spd * 0.6, q, gap < want + 2); else if (gap < want - 0.6) { this.walk(u, -dirX(a), -dirZ(a), u.spd * 0.55, q, true); u.st = 'back'; } else if (u.drift) { this.walk(u, dirX(a - 1.57 * u.drift), dirZ(a - 1.57 * u.drift), u.spd * 0.35, q, true); u.st = 'circle'; } else { this.turn(u, T.x, T.z, 4, q); u.st = 'idle'; } this.sep(u, dt, 1); return; }
    }
    if (keep && see && gap < keep * 0.55) this.walk(u, u.x - T.x, u.z - T.z, u.spd * 0.8, q, true); else if (keep && see && gap < keep) this.walk(u, dirX(angTo(u.x, u.z, T.x, T.z) + 1.57 * u.side), dirZ(angTo(u.x, u.z, T.x, T.z) + 1.57 * u.side), u.spd * 0.45, q, true);
    else if (see && gap > 0.5) { // come in on a bit of a curve so a pack closes round you instead of queueing
      const a = angTo(u.x, u.z, T.x, T.z) + u.orbit * clamp((gap - 1) / 6, 0, 0.8); this.walk(u, dirX(a), dirZ(a), gap < this.meleeGap(u) ? u.spd * 0.25 : u.spd, q, gap < 3); } else if (gap > 0.5) this.follow(u, T, u.spd, q);
    if (keep && see) this.turn(u, T.x, T.z, 8, q); this.sep(u, dt, 1);
  }
  meleeGap(u) { return u.def.atk.length ? u.def.atk[0].range * 0.7 : 1; }
  to(u, st) { u.st = st; u.t = 0; u.dur = 1; u.atk = null; u.ai = -1; }
  pick(u, gap) { let best = null; for (const a of u.def.atk) { if ((u.cd[a.id] || 0) > 0 || gap > a.range * (u.scale > 1 ? 1.1 : 1) || gap < (a.min || 0)) continue; if (u.ally && a.kind === 'summon') continue; if (!best || a.cd > best.cd) best = a; } return best; }
  begin(u, at, T) { u.atk = at; u.ai = u.def.atk.indexOf(at); u.st = 'wind'; u.t = 0; const fast = u.mods?.includes('swift') ? 0.8 : 1; u.dur = at.wind * fast * this.pace / Math.max(0.4, 1 - u.slow); u.a = u.a + clamp(angDiff(u.a, angTo(u.x, u.z, T.x, T.z)), -1.2, 1.2); if (at.kind === 'special') u.spot = { x: T.x, z: T.z };
  }
  land(u) {
    const at = u.atk; u.st = 'strike'; u.t = 0; u.dur = at.hit; u.cd[at.id] = at.cd * this.rng.range(0.85, 1.25) * this.pace; u.gcd = 0.2 + this.rng() * 0.3; u.arm = false; u.missed = false;
    if (!u.ally && ['arc', 'circle', 'line', 'lunge'].includes(at.kind)) { const f = at.kind === 'circle' ? at.ahead || 0 : 0, e = { k: at.kind === 'lunge' ? 'line' : at.kind, x: u.x + dirX(u.a) * f, z: u.z + dirZ(u.a) * f, a: u.a, r: at.kind === 'arc' ? at.reach * (u.scale || 1) : at.r, h: at.half, len: at.len, w: at.width }; u.missed = true; for (const p of this.players.values()) if (!p.down && !p.dodge && inShape(e, p.x, p.z, 0.4)) u.missed = false; if (u.tgt?.id) u.missed = false; }
    if (u.ally) { this.allyLand(u, at); return; }
    if (at.kind === 'arc') this.strike(u, at); else if (at.kind === 'circle') this.strike(u, { ...at, x: u.x + dirX(u.a) * (at.ahead || 0), z: u.z + dirZ(u.a) * (at.ahead || 0) }); else if (at.kind === 'line') this.strike(u, at);
    else if (at.kind === 'lunge') this.strike(u, { ...at, kind: 'line' });
    else if (at.kind === 'shot') { const n = at.n || 1; for (let i = 0; i < n; i++) this.shoot(u, at, at.ring ? u.a + i / n * TAU : u.a + (n > 1 ? (i / (n - 1) - 0.5) * 2 * at.spread : this.rng.range(-0.06, 0.06))); }
    else if (at.kind === 'summon') { for (let i = 0; i < at.n; i++) { if ([...this.units.values()].filter((o) => o.summoned && !o.ally).length > 14) break; const a = this.rng() * TAU, k = this.spawn(at.what, u.x + dirX(a) * 2, u.z + dirZ(a) * 2, { rise: true, summoned: true }); this.unstick(k); } }
    else if (at.kind === 'burst') { this.strike(u, { ...at, kind: 'circle' }); u.summoned = false; u.type = 'spent'; this.kill(u, u.lastBy, 0, 0, 1.5); }
    else if (at.kind === 'special') { const s = u.spot; this.mark({ look: 'shadow', kind: 'circle', x: s.x, z: s.z, r: 2.2, dur: 0.8 }); this.emit({ t: 'lob', k: 'spit', x: r2(u.x), z: r2(u.z), x2: r2(s.x), z2: r2(s.z), dur: 0.8 }); this.after(0.8, () => { this.strike(u, { kind: 'circle', x: s.x, z: s.z, a: 0, r: 2.2, dmg: at.dmg, push: 1, el: at.el }); this.zone({ k: 'venom', x: s.x, z: s.z, r: 2.2, dur: 4, d: r2(u.dmg * 0.5), el: 'venom' }); }); }
  }
  allyLand(u, at) {
    const T = u.tgt; if (at.kind === 'shot') { if (T && !T.dead) { this.emit({ t: 'ashot', x: r2(u.x), z: r2(u.z), x2: r2(T.x), z2: r2(T.z) }); this.after(dist(u.x, u.z, T.x, T.z) / 18, () => !T.dead && this.allyHit(u, [T], 0.2)); } return; }
    const e = { k: at.kind === 'circle' ? 'circle' : 'arc', x: u.x + dirX(u.a) * (at.ahead || 0), z: u.z + dirZ(u.a) * (at.ahead || 0), a: u.a, r: at.kind === 'circle' ? at.r : at.reach + 0.3, h: at.half }; const l = []; for (const o of this.units.values()) if (!o.ally && inShape(e, o.x, o.z, o.r)) l.push(o); if (l.length) this.allyHit(u, l, at.push ? 1.5 : 0.25); if (at.big) this.emit({ t: 'fx', k: 'slam', x: r2(e.x), z: r2(e.z), r: at.r });
  }
  allyHit(u, l, push) { const hurt = (o) => Math.round(u.dmg * (o.def.role === 'boss' ? 0.75 : 0.85)); /* the raised dead are for crowds; a boss is the hero's own fight */ this.applyHit(u.owner, { l: l.map((o) => [o.id, hurt(o)]), x: u.x, z: u.z, push, stag: push > 1 ? 3 : 0.5 }); for (const o of l) this.emit({ t: 'num', id: o.id, d: hurt(o), pid: u.owner, x: r2(o.x), z: r2(o.z) }); }
  modStep(u, dt) {
    u.modT = (u.modT ?? 2) - dt; if (u.modT > 0) return; const m = u.mods; u.modT = 1.3; u.modN = (u.modN || 0) + 1;
    if (m.includes('burning') && u.st === 'move') this.zone({ k: 'fire', x: u.x, z: u.z, r: 1.1, dur: 3.2, d: r2(u.dmg * 0.45), el: 'fire' });
    if (m.includes('frozen') && u.modN % 4 === 0) { const x = u.x, z = u.z; this.mark({ look: 'frost', kind: 'circle', x, z, r: 3.4, dur: 1.1 }); this.after(1.1, () => this.strike(u, { kind: 'circle', low: 1, x, z, a: 0, r: 3.4, dmg: 0.9, push: 0, el: 'frost', st: 'chill' })); }
    if (m.includes('dreadful') && u.modN % 7 === 1 && [...this.units.values()].filter((k) => k.summoned && k.pack === u.pack).length < 9) for (let i = 0; i < 3; i++) { const a = this.rng() * TAU, k = this.spawn((ROSTER[this.info.theme] || ROSTER.crypt).fodder[0][0], u.x + dirX(a) * 2, u.z + dirZ(a) * 2, { rise: true, summoned: true, pack: u.pack }); this.unstick(k); }
  }
  robber(u, dt, q) { const T = u.tgt; u.runT = (u.runT || 0) + dt; if (u.runT > 24) { u.escaped = true; this.emit({ t: 'fx', k: 'blink', x: r2(u.x), z: r2(u.z), r: 1 }); this.kill(u, -1, 0, 0, 0); return; } u.st = 'flee'; if (T) { // run to the neighbour cell furthest from everyone
    if (!u.goT || (u.goT -= dt) <= 0) { u.goT = 0.35; const f = T.field; let best = -1; if (f) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, x = u.x + dirX(a) * 2.4, z = u.z + dirZ(a) * 2.4; if (!walkable(this.plan, x, z)) continue; const c = f[Math.floor(z / CELL) * this.plan.w + Math.floor(x / CELL)]; const v = (c === 65535 ? 50 : c) + this.rng() * 1.5 + Math.cos(angDiff(u.a, a)) * 0.8; if (v > best) { best = v; u.goA = a; } } } this.walk(u, dirX(u.goA || 0), dirZ(u.goA || 0), u.spd, q); } this.sep(u, dt, 0.3); }
  // ---------- moving ----------
  near(x, z) { const o = [], cx = Math.floor(x / 2), cz = Math.floor(z / 2); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = this.hash.get(((cx + i) << 12) ^ (cz + j)); if (l) for (const u of l) o.push(u); } return o; }
  sep(u, dt, k) { if (!k && u.def.role !== 'boss') return; let px = 0, pz = 0; const cx = Math.floor(u.x / 2), cz = Math.floor(u.z / 2);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = this.hash.get(((cx + i) << 12) ^ (cz + j)); if (!l) continue; for (const o of l) { if (o === u || o.dead || o.decoy) continue; const dx = u.x - o.x, dz = u.z - o.z, m = (u.r + o.r) * 0.95, d2 = dx * dx + dz * dz; if (d2 >= m * m || d2 < 1e-6) continue; const d = Math.sqrt(d2), s = (m - d) * (o.def.weight / (o.def.weight + u.def.weight)); px += dx / d * s; pz += dz / d * s; } }
    if (px || pz) { const l = Math.hypot(px, pz), mx = Math.min(l, 5 * dt) / l; moveCircle(this.plan, u.x, u.z, px * mx, pz * mx, Math.min(u.r, 0.8), tmp); u.x = tmp.x; u.z = tmp.z; } }
  turn(u, x, z, rate, q) { u.a += clamp(angDiff(u.a, angTo(u.x, u.z, x, z)), -rate * q, rate * q); }
  walk(u, dx, dz, spd, q, noTurn) { const d = Math.hypot(dx, dz); if (d < 1e-5) return; dx /= d; dz /= d; moveCircle(this.plan, u.x, u.z, dx * spd * q, dz * spd * q, Math.min(u.r, 0.8), tmp); if (tmp.hit && Math.hypot(tmp.x - u.x, tmp.z - u.z) < spd * q * 0.3) u.side = -u.side; u.x = tmp.x; u.z = tmp.z; if (noTurn && u.tgt) this.turn(u, u.tgt.x, u.tgt.z, 9, q); else u.a += clamp(angDiff(u.a, Math.atan2(dx, dz)), -10 * q, 10 * q); }
  /** Walk along the flow field towards a player (or straight at a thing without a field). */
  follow(u, T, spd, q) { let f = T.field; if (!f && T.id) { this.walk(u, T.x - u.x, T.z - u.z, spd, q); return; } if (!f) return; const { w, h } = this.plan, cx = Math.floor(u.x / CELL), cy = Math.floor(u.z / CELL); let best = f[cy * w + cx], bx = cx, by = cy;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const x = cx + i, y = cy + j; if (x < 0 || y < 0 || x >= w || y >= h || (!i && !j)) continue; const v = f[y * w + x]; if (v === 65535) continue; if (i && j && (f[cy * w + x] === 65535 || f[y * w + cx] === 65535)) continue; const s = v + (i && j ? 0.4 : 0); if (s < best) { best = s; bx = x; by = y; } }
    if (bx === cx && by === cy) { this.walk(u, T.x - u.x, T.z - u.z, spd, q); return; } const j = ((u.id * 7) % 10) / 10 - 0.5; this.walk(u, (bx + 0.5 + j * 0.5) * CELL - u.x, (by + 0.5 - j * 0.5) * CELL - u.z, spd, q); }
  targetFor(u) { let best = null, bd = 1e9; for (const p of this.players.values()) { if (p.down || p.hidden || p.safe) continue; const f = p.field, c = Math.floor(u.z / CELL) * this.plan.w + Math.floor(u.x / CELL), s = f ? f[c] : 0; const d = Math.min(dist(u.x, u.z, p.x, p.z), 60) + (s === 65535 ? 40 : 0) + (u.tgt === p ? -2 : 0); if (d < bd) { bd = d; best = p; } }
    for (const o of this.units.values()) if (o.ally && !o.dead) { const d = dist(u.x, u.z, o.x, o.z) + (o.decoy ? -9 : u.id % 3 ? 3.5 : 0.5); /* two of three would rather have the living */ if (d < bd && d < 14) { bd = d; best = o; } } return bd < 75 ? best : null; }
  enemyFor(u) { const o = this.players.get(u.owner); let best = null, bd = 1e9; for (const m of this.units.values()) { if (m.ally || m.dead || m.immune || !m.awake) continue; if (o && dist2(m.x, m.z, o.x, o.z) > 200) continue; const d = dist2(u.x, u.z, m.x, m.z); if (d < bd && d < 220) { bd = d; best = m; } } return best && (bd < 9 || lineClear(this.plan, u.x, u.z, best.x, best.z)) ? best : null; }
  // ---------- what the others are told ----------
  /** Rows: [id, type, x*50, z*50, a*50, hp 0..100, state, attack, t 0..50, flags, jump, extra?]. extra = modifier numbers + ally kind. */
  snapshot() { const rows = []; for (const u of this.units.values()) { let near = u.def.role === 'boss' && u.awake; if (!near) for (const p of this.players.values()) if (dist2(p.x, p.z, u.x, u.z) < 26 * 26) { near = true; break; } if (!near) continue;
    const r = [u.id, u.ti, Math.round(u.x * 50), Math.round(u.z * 50), Math.round(((u.a % TAU) + TAU) % TAU * 50), Math.ceil(u.hp / u.max * 100), stIx[u.st], u.atk ? (u.ai >= 0 ? u.ai : 20 + (u.bi || 0)) : -1, Math.round(clamp(u.t / (u.dur || 1), 0, 1) * 50), flagsOf(u), u.jump || 0]; if (u.mods || u.ally || u.phase) r.push(u.mods ? u.mods.map((m) => MOD_IDS.indexOf(m)) : 0, u.owner, u.phase || 0); rows.push(r); } return rows; }
  bossInfo() { const b = this.boss; return b && b.awake ? { id: b.id, type: b.type, hp: b.hp / b.max, phase: b.phase || 1 } : null; }
}
export const flagsOf = (u) => (u.frz > 0 ? 1 : 0) | (u.burnT > 0 ? 2 : 0) | (u.poisT > 0 ? 4 : 0) | (u.slowT > 0 ? 8 : 0) | (u.markT > 0 ? 16 : 0) | (u.ally ? 32 : 0) | (u.decoy ? 64 : 0) | (u.immune ? 128 : 0);
/** Is the monster inside what the player sees? The camera looks north, so there is less room to the south. */
const onScreen = (p, u) => { const dx = Math.abs(u.x - p.x), dz = u.z - p.z; return dx < 9.8 && dz < 5.2 && dz > -8.6; };
const r2 = (v) => Math.round(v * 100) / 100;
/** Is a circle (x,z,r) touched by a strike? */
export function inShape(e, x, z, r) {
  const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz);
  if (e.k === 'circle') return d < e.r + r && (!e.r0 || d > e.r0 - r);
  if (e.k === 'arc') { if (d > e.r + r) return false; if (d < r + 0.4) return true; return Math.abs(angDiff(e.a, Math.atan2(dx, dz))) < e.h + Math.asin(Math.min(1, r / d)); }
  const f = dx * dirX(e.a) + dz * dirZ(e.a), s = Math.abs(dx * dirZ(e.a) - dz * dirX(e.a)); return f > -r && f < e.len + r && s < e.w / 2 + r;
}
