// The player's own hero: moving, swinging, dashing, being hit. Runs on the player's own PC, so it always answers at once.
// It talks to the world through ctx (see game.js): ctx.mobs() what is around, ctx.hit(...) hurts monsters, ctx.fx / ctx.sfx, ctx.send(...) shows friends.
import { clamp, damp, dampA, dist, dist2, angTo, angDiff, dirX, dirZ, TAU, lerp } from '../core/util.js';
import { moveCircle, walkable, lineClear, collide } from '../world/grid.js';
import { CLASSES, MOVE_KEYS, moveMul } from '../data/classes.js';
import { derive } from '../data/stats.js';
import { inShape } from '../sim/area.js';
import { MOVES, raiseOne } from './moves.js';
import { Shots } from './shots.js';
const tmp = { x: 0, z: 0, hit: false };
// The feel numbers. They are Jon's own from FoD (docs/COMBAT.md): change them there first.
const BUFFER = { attack: 0.25, dash: 0.25, jump: 0.2 };       // a press this early still counts
const DASH = { t: 0.32, len: 5.4, safe: 0.3, cd: 1.6 };
const JUMP = { t: 0.8, h: 1.7 };
const HOLD = { start: 0.26, full: 0.6 };                       // held longer than start = charging; full = the held swing
const TURN = { settle: 10, cap: 14 };                         // a half turn takes about 0.3 s, never a snap

export class Hero {
  constructor(save, ctx) {
    this.save = save; this.ctx = ctx; this.x = 0; this.z = 0; this.a = 0; this.vx = 0; this.vz = 0; this.r = 0.4; this.refresh(true);
    this.hp = this.d.maxHp; this.mp = this.d.maxMp; this.sig = 0; this.act = null; this.combo = 0; this.va = 0; this.moveA = 0; this.aimA = 0; this.aimD = 6; this.y = 0; this.airT = -1; this.charge = null; this.block = false; this.blockAt = -9; this.time = 0; this.runners = []; this.lastHurt = -99; this.cd = {}; this.charges = {}; this.buf = null; this.held = {}; this.dashN = this.d.dashes; this.dashCd = 0; this.iframe = 0; this.down = false; this.downT = 0; this.buffs = new Map(); this.shots = new Shots(this); this.kx = this.kz = 0; this.slowT = 0; this.slowP = 0; this.hits = 0; this.streak = 0; this.streakT = 0; this.heartT = 0; this.wardT = 0; this.near = 0; this.stop = 0; this.dead5 = 0; this.potT = 0; this.zones = []; this.trail = []; this.time = 0; this.lastHurt = -9; this.hidden = 0; this.runners = []; this.shardN = 0; this.guardT = 0; this.aimA = 0; this.aimD = 6; this.moveA = 0; this.moving = 0;
  }
  refresh(first) { const o = this.d; this.d = derive(this.save, this.floorLvl || 0); if (!first && o) { this.hp = Math.min(this.d.maxHp, this.hp * this.d.maxHp / o.maxHp); this.mp = Math.min(this.mp, this.d.maxMp); this.dashN = Math.min(this.dashN, this.d.dashes); } }
  // ---------- little questions ----------
  rank(k) { return this.save.ranks[k] || 0; }
  fork(k, r) { return this.rank(k) >= r ? this.save.forks[k]?.[r] || null : null; }
  move(k) { return CLASSES[this.save.cls].moves[k]; }
  has(b) { return this.buffs.has(b); }
  buff(id, dur, o = {}) { const b = this.buffs.get(id); if (b && o.add) { b.left = Math.min(b.left + dur, o.max || 99); return; } this.buffs.set(id, { id, left: dur, total: dur, ...o }); }
  cdOf(k) { const m = this.move(k); return k === 'f' ? m.cd * this.d.sigCd * this.d.cdMul * (this.rank(k) >= 5 ? 0.8 : 1) : m.cd; }
  costOf(k) { const m = this.move(k); let c = m.mana; if (m.id === 'orb' && this.fork('rmb', 4) === 'b') c *= 0.5; if (this.rank(k) >= 5) c *= 0.8; if (this.has('clearmind') || (this.has('again') && (m.id === 'blink' || m.id === 'vault'))) c = 0; if (this.d.leg.has('dreadseal') && this.hp < this.d.maxHp / 3) c *= 0.35; if (k !== 'f' && this.d.leg.has('bookofdebts') && (this.debts || 0) % 4 === 3) c = 0; return Math.round(c); }
  aim() { return { a: this.aimA, d: this.aimD, x: this.x + dirX(this.aimA) * this.aimD, z: this.z + dirZ(this.aimA) * this.aimD }; }
  /** Nerve: braver when surrounded or badly hurt. 0..1 */
  brave() { return this.hp < this.d.maxHp * 0.4 || this.near >= 5 ? 1 : 0; }
  dmgMul(kind) {
    const d = this.d; let m = d.power * (kind === 'basic' ? d.basicMul : kind === 'move' ? d.moveMul : 1); if (this.brave()) m *= 1 + d.nerve * 0.015;
    if (this.has('rage')) m *= 1.35; if (this.has('unshaken')) m *= 1.5; if (this.has('wrath')) m *= 1.4; if (this.has('wolf')) m *= 1.3; if (d.leg.has('redtithe')) m *= 1 + (1 - this.hp / d.maxHp); return m;
  }
  // ---------- hurting monsters ----------
  /** mul: share of weapon power. list: mobs. o: {kind, push, stag, st, el:false to skip elements, crit:+%, stop, x,z origin, sure} */
  strike(list, mul, o = {}) {
    if (!list.length) return 0; const d = this.d, kind = o.kind || 'move'; let base = this.dmgMul(kind) * mul; const l = []; let crits = 0; const st = { ...(o.st || {}) }; if (kind === 'basic') this.basicHits(list.length);
    const heavy = d.F && this.save.body.heavy; const push = (o.push || 0) * (1 + 0.35 * (heavy || 0)), stag = (o.stag ?? 1) * (1 + 0.35 * (heavy || 0));
    if (o.el !== false) this.elements(list, base, st, o);
    for (const m of list) { let k = base * (0.92 + Math.random() * 0.16); const c = o.sure || (kind === 'basic' && this.riposte?.id === m.id && this.time < this.riposte.t) || Math.random() * 100 < d.crit + (o.crit || 0); if (c) { k *= d.critMul; crits++; } if ((m.flags & 1) && this.save.elem.frost >= 4) k *= 1.35; const off = d.leg.has('headsman') && kind === 'basic' && m.role !== 'boss' && m.hp <= 20; if (off) k *= 12; k = Math.max(1, k); l.push([m.id, Math.round(k), c || off ? 1 : 0]); this.ctx.showHit(m, Math.round(k), c || off, o); }
    if (d.leech || this.has('rage')) this.sip(l[0][1] * d.leech + (this.has('rage') ? d.maxHp * 0.006 * (this.fork('r', 2) === 'a' ? 2 : 1) * Math.min(3, l.length) : 0));
    if (crits && d.leg.has('emberwake') && !o.noProc) { const m = list[0]; this.later(0.05, () => { this.ctx.fx.burst('ember', { x: m.x, y: 0.8, z: m.z, n: 12, pow: 1.4 }); this.area(m.x, m.z, 2.4, 0.6, { noProc: true, el: false, st: { burn: [base * 0.25, 3] } }); }); }
    if (kind === 'basic' && !o.noProc && d.leg.has('thunderhead') && (this.thunder = (this.thunder || 0) + 1) % 4 === 0) { let from = list[0]; const seen = new Set(list), out = [from]; for (let i = 0; i < 3; i++) { const t = this.ctx.nearest(from.x, from.z, 7, seen); if (!t) break; seen.add(t); out.push(t); this.ctx.bolt(from.x, from.z, t.x, t.z); from = t; } this.later(0.04, () => this.strike(out, 0.9, { el: false, noChain: true, noProc: true, push: 0, stag: 2, st: { stun: 0.6 } })); }
    if (d.leg.has('coldhand')) { const b = list.filter((m) => Math.abs(angDiff(m.a, angTo(m.x, m.z, this.x, this.z))) > 1.9).map((m) => [m.id, 0]); if (b.length) this.ctx.hit({ l: b, st: { freeze: 1.4 }, quiet: 1 }); }
    this.ctx.hit({ l, x: r2(o.x ?? this.x), z: r2(o.z ?? this.z), push: o.pull ? -o.pull : push, pw: (o.pw ?? 3) + (heavy >= 2 ? 1 : 0), stag, st, wall: o.wall || (heavy >= 3 && push > 0.8 ? 0.5 : 0) });
    if (o.stop) this.stop = Math.max(this.stop, o.stop, o.weigh ? [0.02, 0.02, 0.03, 0.045, 0.07, 0.09][Math.min(5, Math.max(...list.map((m) => m.weight)))] : 0); this.sig = Math.min(1, this.sig + 0); return l.length;
  }
  /** Fire, frost, storm and venom ride on every hit of yours. */
  elements(list, base, st, o) {
    const e = this.save.elem, k = this.d.elemMul; if (e.fire) { const dps = base * 0.16 * k * (e.fire >= 4 ? 1.9 : e.fire >= 2 ? 1.5 : 1); if (!st.burn || st.burn[0] < dps) st.burn = [r2(dps), 3, e.fire >= 3 ? r2(base * 0.5 * k) : 0, e.fire >= 4 ? 1 : 0]; }
    if (e.frost) { if (!st.slow) st.slow = [e.frost >= 2 ? 0.45 : 0.3, e.frost >= 2 ? 3 : 2]; if (e.frost >= 3 && !st.freeze && Math.random() < 0.14) st.freeze = 1.3; }
    if (e.venom) st.pois = [r2(base * 0.06 * k), 4, e.venom >= 2 ? 10 : 5, e.venom >= 3 ? 1 : 0, e.venom >= 4 ? 1 : 0];
    if (e.storm && !o.noChain && Math.random() < 0.4) { let from = list[(Math.random() * list.length) | 0]; const seen = new Set(list), n = e.storm >= 4 ? 4 : e.storm >= 2 ? 2 : 1, out = []; for (let i = 0; i < n; i++) { const t = this.ctx.nearest(from.x, from.z, 6.5, seen); if (!t) break; seen.add(t); out.push(t); this.ctx.bolt(from.x, from.z, t.x, t.z); from = t; } if (!out.length) out.push(from); this.strike(out, (e.storm >= 4 ? 0.6 : 0.4) * k * (this.dmgMul('x') ? base / this.dmgMul('move') : 1), { el: false, noChain: true, noProc: true, push: 0, stag: e.storm >= 3 ? 2 : 0.5, st: e.storm >= 3 ? { stun: 0.5 } : {}, silent: 1 }); }
  }
  basicHits(n) { const w = this.save.body.well; if (w) this.mp = Math.min(this.d.maxMp, this.mp + w * 1.5); if (this.save.body.empowered) { this.hits++; if (this.hits >= 6 && !this.has('empowered')) { this.hits = 0; this.buff('empowered', 8, { name: 'Empowered', color: '#ffd94a' }); } } }
  /** Everything in a circle. */
  area(x, z, r, mul, o = {}) { const l = this.ctx.mobs().filter((m) => dist2(m.x, m.z, x, z) < (r + m.r) ** 2 && (o.wallsOk || lineClear(this.ctx.plan, x, z, m.x, m.z))); this.ctx.breakNear(x, z, r); return this.strike(l, mul, { x, z, ...o }) ? l : []; }
  shape(e, mul, o = {}) { const l = this.ctx.mobs().filter((m) => inShape(e, m.x, m.z, m.r) && lineClear(this.ctx.plan, this.x, this.z, m.x, m.z)); this.ctx.breakShape(e); this.strike(l, mul, { x: this.x, z: this.z, ...o }); return l; }
  /** Healing from fighting: at most 5% of life a second, so a crowd never makes you immortal. */
  sip(v) { const room = this.d.maxHp * 0.05 - (this.sipped || 0); if (room <= 0) return; v = Math.min(v, room); this.sipped = (this.sipped || 0) + v; this.heal(v, true); }
  heal(v, quiet) { if (this.down || v <= 0) return; const o = this.hp; this.hp = Math.min(this.d.maxHp, this.hp + v); if (!quiet && this.hp - o > 1) this.ctx.showHeal(this.hp - o); }
  later(s, fn) { this.runners.push({ t: s, fn }); }
  /** Something that runs every frame for a while: fn(dt, t) ; returns true to stop. */
  run(dur, fn, end) { const r = { dur, t: 0, every: fn, end }; this.runners.push(r); return r; }
  onKill(m) { // a monster I killed died
    const d = this.d, b = this.save.body.leech; if (b) this.sip(d.maxHp * 0.01 * b); if (this.save.cls === 'gravecaller' && this.rank('rmb') && ++this.dead5 >= 5) { this.dead5 = 0; const cap = this.fork('rmb', 2) === 'a' ? 6 : this.fork('rmb', 2) === 'b' ? 0 : 3; if (this.ctx.allies().length < cap) raiseOne(this, 'skeleton', m.x, m.z, moveMul(this.rank('rmb')), 0, 0, this.fork('rmb', 4) === 'b'); } if (this.cd.f > 0) this.cd.f = Math.max(0, this.cd.f - (m.big ? 2 : 0.25)); this.streak++; this.streakT = 2.5;
    if (d.leg.has('wolfmoon') && this.streak >= 10 && !this.has('wolf')) this.buff('wolf', 6, { name: 'Wolfmoon', color: '#cfe0ff' });
    if (d.leg.has('lastharvest') && Math.random() < 0.15) this.ctx.ally({ kind: 'skeleton', x: m.x, z: m.z, hp: d.maxHp * 0.5, dmg: this.dmgMul('move') * 0.6, cap: 4, dur: 15 });
    if (d.leg.has('thiefshands') && Math.random() < 0.08) this.ctx.goldPile(m.x, m.z); for (const f of this.killHooks || []) f(m);
  }
  // ---------- being hurt ----------
  safe() { return this.down || this.iframe > 0 || this.dead; }
  /** How hard I am to shift (docs/COMBAT.md, Weight). */
  tier() { return 3 + (this.block || this.act?.name === 'lunge' ? 1 : 0) - (this.y > 0.3 ? 1 : 0) + (this.act?.tough ? 1 : 0); }
  /** A blow reached the hero. e: {d, lvl, wt attacker's tier, b big, low, p push (things without a body), x, z, a, el, st, mob, shot}. Returns true if it hurt, 'block' if the shield took it. */
  hurt(e) {
    if (this.down || this.iframe > 0 || (e.low && this.y > 0.45)) return false; const d = this.d, fromA = e.x == null ? this.va : angTo(this.x, this.z, e.x, e.z), front = Math.abs(angDiff(this.va, fromA)), diff = (e.wt ?? 0) - this.tier();
    const away = e.x != null && dist(e.x, e.z, this.x, this.z) > 0.2 ? angTo(e.x, e.z, this.x, this.z) : e.a || 0;
    const wall = this.act?.guard && (e.x == null || front < 1.35 || dist(this.x, this.z, e.x, e.z) < 0.6);
    if (wall) { this.act.blocked = (this.act.blocked || 0) + e.d; this.shieldFx('block'); if (this.act.thorns && e.mob) this.strike([e.mob], 1.6, { push: 1, stag: 3 }); if (e.shot) this.sendBack(e); return 'block'; }
    if (this.block && e.x != null && front < 1.05) { // the shield: 120 degrees in front
      if (this.time - this.blockAt <= 0.25) { this.shieldFx('parry'); this.parryT = 0.35; if (e.mob) this.riposte = { id: e.mob.id, t: this.time + 1.6 }; this.stop = Math.max(this.stop, 0.09); if (e.shot) this.sendBack(e); else if (e.mob) this.ctx.hit({ l: [[e.mob.id, 0, 0]], x: r2(this.x), z: r2(this.z), push: 0.5, pw: 4, stag: 0, st: { stun: 1.2 }, parry: 1 }); return 'block'; }
      this.shieldFx('block'); if (diff >= 0) this.shove(away, diff >= 1 ? 1.25 : 0.5); if (!e.b) return 'block'; e = { ...e, d: e.d * 0.3, b: 0, wt: 0, p: 0 };
    }
    if (d.leg.has('mournwall') && this.wardT <= 0 && this.hasShield()) { this.wardT = 8; this.shieldFx('block'); this.iframe = 0.3; return false; }
    let v = e.d * d.through(e.lvl || 1); if (this.brave()) v *= 1 - Math.min(0.45, d.nerve * 0.006); if (this.has('shell')) v *= 0.5; if (this.has('stone')) v *= 0.55; if (this.act?.tough) v *= 1 - this.act.tough; if (this.has('grace')) v *= 0.2;
    v = Math.max(1, v); this.hp -= v; this.lastHurt = this.time; this.ctx.hurtFx(v / d.maxHp, v, e);
    if (e.st === 'chill' || e.el === 'frost') { this.slowP = 0.4; this.slowT = 1.5; }
    if (this.hp <= 0) { if (this.has('rage') && this.lastStand) { this.lastStand = false; this.hp = 1; this.iframe = 1.5; this.ctx.show('ring', { x: r2(this.x), z: r2(this.z), r: 3, color: '#ff5a4a', dur: 0.4 }); return true; } if (d.leg.has('heartcage') && this.heartT <= 0) { this.heartT = 60; this.hp = 1; this.iframe = 1.2; this.ctx.show('ring', { x: r2(this.x), z: r2(this.z), r: 3, color: '#ff5a5a', dur: 0.4 }); return true; } this.fall(); return true; }
    if (e.wt == null) { if (e.p) this.shove(away, e.p * 0.5); return true; }
    if (diff <= 0) { if (!this.act) this.poseHit = 0.2; return true; }        // my weight or lighter: a flinch, nothing is interrupted
    if (this.charge != null) { this.charge = null; this.ctx.chargeLoop?.(false); } const solid = this.act && this.act.solid;
    if (diff >= 2 && e.b && !solid) { this.act = { name: 'floored', t: 0, dur: 1.4, solid: true, slow: 0, lock: true, a: this.a }; this.iframe = 1.5; this.buf = null; this.va = this.a = away + Math.PI; this.shove(away, 2.5); this.ctx.sfx('floored'); this.ctx.shake(0.45); return true; }
    this.shove(away, diff >= 2 ? 2.5 : 1.25); if (diff >= 2 && !solid) { this.act = null; this.poseHit = 0.35; } return true;
  }
  shove(a, m) { this.kx = dirX(a) * m * 8; this.kz = dirZ(a) * m * 8; }
  hasShield() { const o = this.save.gear.offhand; return !!o && o.fam === 'shield' && this.d.F.hands === 1; }
  shieldFx(k) { this.ctx.sfx(k); this.ctx.buzz?.(k === 'parry' ? 0.9 : 0.35, k === 'parry' ? 60 : 50, k === 'parry'); this.ctx.show('burst', { k: k === 'parry' ? 'parry' : 'spark', x: r2(this.x + dirX(this.va) * 0.6), y: 1.1, z: r2(this.z + dirZ(this.va) * 0.6), a: r2(this.va), n: k === 'parry' ? 14 : 6, pow: k === 'parry' ? 1.5 : 0.9 }); if (k === 'parry') this.ctx.shake(0.15); }
  sendBack(e) { this.shots.add({ kind: e.shot, a: this.a, speed: 20, life: 0.9, r: 0.5, mul: 1.2, pierce: 0, push: 0.5, stag: 2 }); }
  fall() { this.ctx.chargeLoop?.(false); this.hp = 0; this.down = true; this.downT = 0; this.act = null; this.charge = null; this.block = false; this.y = 0; this.airT = -1; this.buffs.clear(); this.held = {}; this.ctx.onDown(); }
  rise(share = 0.5) { this.down = false; this.hp = this.d.maxHp * share; this.mp = Math.max(this.mp, this.d.maxMp * 0.5); this.iframe = 2; this.act = null; this.ctx.onRise(); }
  // ---------- buttons ----------
  // "If I hit a key it should do the thing": a press is remembered for a moment, and a hold counts from the moment the button went down.
  press(k) { if (this.down) return; this.held[k] = this.time; if (k === 'potion') { this.drink(); return; } if (k === 'block') return; this.buf = { k, t: BUFFER[k] || 0.25 }; }
  release(k) { delete this.held[k]; if (k === 'attack' && this.charge != null) this.letGo(); }
  drink() { if (this.save.potions <= 0 || this.potT > 0 || this.hp >= this.d.maxHp) { this.ctx.sfx('deny'); return; } this.save.potions--; this.potT = 0.8; const v = this.d.maxHp * 0.5; this.heal(v * 0.4); this.run(1.5, (dt) => { this.heal(v * 0.6 * dt / 1.5, true); }); this.ctx.sfx('potion'); this.ctx.show('burst', { k: 'heal', x: r2(this.x), y: 1, z: r2(this.z), n: 10, pow: 1 }); this.ctx.dirty(); }
  canMove(k) { if (!this.rank(k)) return 'locked'; if ((this.charges[k] ?? 1) <= 0) return 'cd'; if (this.mp < this.costOf(k)) return 'mana'; return null; }
  tryBuffer() {
    const b = this.buf; if (!b) return; const A = this.act;
    if (b.k === 'dash') { if (this.dashN > 0 && this.y <= 0 && (!A || !A.solid || A.name === 'lunge')) { this.buf = null; this.dash(); } return; }
    if (b.k === 'jump') { if (this.y <= 0 && this.airT < 0 && (!A || !A.solid || A.name === 'lunge')) { this.buf = null; this.jumpUp(); } return; }
    if (b.k === 'attack') { if (A?.guard) { A.t = A.dur; return; } if (!A || (A.name === 'swing' && A.t >= A.dur * 0.97)) { this.buf = null; this.swing(); } return; }
    if (MOVE_KEYS.includes(b.k)) {
      const why = this.canMove(b.k); if (why) { if (why !== 'cd') { this.ctx.sfx('deny'); this.ctx.cannot(b.k, why); this.buf = null; } return; }
      if (A && A.solid) return; if (A && A.name === 'swing' && A.hit && A.t > A.hitAt * 0.55) return;   // let a blow that is about to land, land
      this.buf = null; this.charge = null; this.cast(b.k);
    }
  }
  dash() {
    const m = this.wish || { x: 0, z: 0 }, a = Math.hypot(m.x, m.z) > 0.2 ? Math.atan2(m.x, m.z) : this.aimA, x0 = this.x, z0 = this.z, e = this.save.elem, B = this.d.power * this.d.elemMul * this.d.moveMul, seen = new Set();
    this.dashN--; if (this.dashCd <= 0) this.dashCd = DASH.cd; this.iframe = Math.max(this.iframe, DASH.safe); this.ctx.sfx('dash'); this.ctx.show('burst', { k: 'dust', x: r2(x0), y: 0.1, z: r2(z0), a: r2(a + Math.PI), n: 7, pow: 1 });
    this.act = { name: 'dash', t: 0, dur: DASH.t, move: true, a, step: (dt, p) => { const v = DASH.len / DASH.t * (1.35 - 0.7 * Math.min(1, p)); this.go(dirX(a) * v * dt, dirZ(a) * v * dt); const l = this.ctx.mobs().filter((q) => q.weight <= 2 && !seen.has(q.id) && dist2(q.x, q.z, this.x, this.z) < (0.7 + q.r) ** 2); if (l.length) { for (const q of l) seen.add(q.id); this.ctx.hit({ l: l.map((q) => [q.id, 0, 0]), x: r2(this.x - dirX(a)), z: r2(this.z - dirZ(a)), push: 0.7, pw: 2, stag: 0, quiet: 1 }); this.ctx.sfx('shove'); } } };
    this.act.end = () => { const L = dist(x0, z0, this.x, this.z), n = Math.max(1, Math.round(L / 1.6)); for (let i = 0; i <= n; i++) { const x = lerp(x0, this.x, i / n), z = lerp(z0, this.z, i / n); if (e.fire >= 5) this.ground('fire', x, z, 1, 2.6, 0.3, { el: false, st: { burn: [B * 0.2, 2] } }); if (e.venom >= 5 && i === (n >> 1)) this.ground('venom', x, z, 2.2, 3.5, 0.15); if (e.frost >= 5) this.area(x, z, 1.8, 0.2, { st: { freeze: 1.2 }, el: false }); } if (e.storm >= 5) { const t = this.ctx.nearest(this.x, this.z, 8, new Set()); if (t) { this.ctx.bolt(this.x, this.z, t.x, t.z, 7); this.strike([t], 1.2, { st: { stun: 0.6 }, el: false }); } } };
  }
  jumpUp() { if (this.act?.name === 'dash' || this.act?.name === 'lunge') this.act = null; this.airT = 0; this.y = 0.01; this.safeX = this.x; this.safeZ = this.z; this.ctx.sfx('jump'); }
  /** Up and down again; over a pit it only counts as landed on real floor. */
  fly(dt) {
    if (this.airT < 0) return; this.airT += dt; const p = this.airT / JUMP.t; this.y = Math.max(0, 4 * JUMP.h * p * (1 - p)); if (p < 1) return;
    this.airT = -1; this.y = 0; collide(this.ctx.plan, this.x, this.z, this.r, tmp);
    if (!walkable(this.ctx.plan, tmp.x, tmp.z) || dist2(tmp.x, tmp.z, this.x, this.z) > 1.1 * 1.1) { this.x = this.safeX; this.z = this.safeZ; this.hp = Math.max(1, this.hp - this.d.maxHp * 0.08); this.iframe = 0.8; this.poseHit = 0.4; this.ctx.sfx('land'); this.ctx.hurtFx(0.08, this.d.maxHp * 0.08, { pit: 1 }); return; }
    this.x = tmp.x; this.z = tmp.z; this.ctx.sfx('land'); this.ctx.show('burst', { k: 'dust', x: r2(this.x), y: 0.05, z: r2(this.z), n: 6, pow: 0.7 });
  }
  /** A burning/poisoned patch of the hero's own: hurts monsters inside twice a second. */
  ground(kind, x, z, r, dur, mul, o = {}) { const F = this.ctx.zone(kind, x, z, r, dur); let n = 0.1; this.run(dur, (dt) => { n -= dt; if (n <= 0) { n = 0.5; const l = this.ctx.mobs().filter((m) => dist2(m.x, m.z, x, z) < (r + m.r * 0.6) ** 2); if (l.length) this.strike(l, mul * 0.5, { push: 0, stag: 0.1, noProc: true, noChain: true, x, z, quietNum: 1, ...o }); } }, () => F?.end?.()); }
  // ---------- the plain swing and the held swing ----------
  haste() { return this.d.speed * (this.has('rage') ? 1.3 : 1) * (this.has('haste') ? 1.25 : 1) * (this.has('wolf') ? 1.3 : 1); }
  /** Two swings that take turns, the same strength. from: start part-way in (a plain hit out of the held pose). */
  swing(from = 0) {
    const d = this.d, F = d.F, melee = F.kind === 'arc' || F.kind === 'line', dur = F.t / this.haste(), n = this.combo; this.combo = n ? 0 : 1; this.face(melee ? 0.6 : 0.3, melee ? F.reach * d.reach + 1 : F.range); this.swingN = (this.swingN || 0) + 1;
    const A = this.act = { name: 'swing', style: F.style, n, t: dur * F.hitAt * from, dur, hitAt: dur * F.hitAt, slow: 1, lock: true, a: this.a };
    this.ctx.sfx(F.kind === 'arrow' ? 'bow' : F.kind === 'bolt' ? 'staff' : F.t > 0.75 ? 'swing_heavy' : F.t > 0.5 ? 'swing_mid' : 'swing_light');
    A.hit = () => {
      const a = A.a, still = this.moving < 0.1, third = this.swingN % 3 === 0;
      if (melee) {
        const R = F.reach * d.reach * (d.leg.has('longnight') && still ? 2 : 1), e = F.kind === 'arc' ? { k: 'arc', x: this.x, z: this.z, a, r: R, h: F.half } : { k: 'line', x: this.x, z: this.z, a, len: R, w: F.width };
        if (F.kind === 'arc') { if (R > F.reach * d.reach) this.ctx.show('slash', { x: r2(this.x), z: r2(this.z), y: r2(this.y), a: r2(a), reach: r2(R), half: F.half, color: this.color(), dir: n % 2 ? -1 : 1, dur: 0.18 }); } else this.ctx.show('thrust', { x: r2(this.x), z: r2(this.z), a: r2(a), len: r2(R), color: this.color() });
        const l = this.reach(e, F.targets); this.ctx.breakShape(e);
        if (l.length) { this.strike(l, F.dmg, { kind: 'basic', x: this.x, z: this.z, push: Math.max(0, F.push), pull: F.push < 0 ? -F.push : 0, pw: F.hands === 2 && F.kind === 'arc' ? 2 : 1, stag: F.stag, stop: F.stop, weigh: true }); this.ctx.hitSound(l, F); if (F.t > 0.75) this.ctx.shake(0.14);
          if (d.leg.has('gravebell') && (this.bell = (this.bell || 0) + 1) % 3 === 0) { this.ctx.show('ring', { x: r2(this.x), z: r2(this.z), r: 5, color: '#ffd9a0', dur: 0.3 }); this.area(this.x, this.z, 5, 1.1, { push: 2, stag: 3 }); this.ctx.sfx('slam'); } }
        if (third && d.leg.has('oathkeeper')) this.shots.add({ kind: 'blade', a, speed: 20, life: 0.9, r: 1.1, mul: 1.6, pierce: 99, push: 0.6 });
      } else {
        const arr = F.kind === 'arrow', three = !arr && d.leg.has('hollowbranch'), c = three ? 3 : 1;
        for (let i = 0; i < c; i++) this.shots.add({ kind: arr ? 'arrow' : 'bolt', a: a + (i - (c - 1) / 2) * 0.16, speed: F.speed, life: F.range * d.reach / F.speed, r: 0.4, mul: F.dmg * (three ? 0.45 : 1), pierce: F.pierce || 0, splash: F.splash, push: F.push, pw: 1, stag: F.stag, basic: true, sure: this.has('shadow'), split: d.leg.has('widowsong') && arr }); this.buffs.delete('shadow');
      }
    };
  }
  /** The monsters a blow really reaches, nearest first, no more than n. */
  reach(e, n = 99) { const l = this.ctx.mobs().filter((m) => inShape(e, m.x, m.z, m.r) && Math.abs(angDiff(e.a, angTo(e.x, e.z, m.x, m.z))) < 1.75 && lineClear(this.ctx.plan, this.x, this.z, m.x, m.z)); if (l.length > n) l.sort((p, q) => dist2(p.x, p.z, this.x, this.z) - dist2(q.x, q.z, this.x, this.z)); return l.slice(0, n); }
  get charged() { return this.charge != null && this.charge >= HOLD.full && this.mp >= this.d.F.cost; }
  letGo() { const full = this.charged; this.charge = null; this.ctx.chargeLoop?.(false); if (this.act && this.act.solid) return; if (full) this.heavy(); else this.swing(0.55); }
  /** The held swing, let go at a full charge. */
  heavy() {
    const d = this.d, F = d.F, k = F.held, sp = Math.min(1.3, this.haste()), base = F.dmg; this.mp -= F.cost; this.face(0.3, 6); const a = this.a, o = { push: 1.2, pw: 3, stag: 5, stop: 0.07, weigh: true }; this.ctx.sfx(k === 'lunge' ? 'lunge' : k === 'bow' ? 'bow' : k === 'staff' ? 'orb' : 'swing_heavy');
    if (k === 'lunge') { // through the crowd, exactly where I aim; something heavy stops it
      const seen = new Set(), dur = 0.3; let n = 0; const A = this.act = { name: 'lunge', style: F.style, t: 0, dur, a, move: true, solid: true, lock: true, step: (dt) => {
        const wall = this.go(dirX(a) * DASH.len / dur * dt, dirZ(a) * DASH.len / dur * dt); this.ctx.breakNear(this.x + dirX(a), this.z + dirZ(a), 0.9);
        const l = this.ctx.mobs().filter((m) => !seen.has(m.id) && dist2(m.x, m.z, this.x + dirX(a) * 0.9, this.z + dirZ(a) * 0.9) < (0.95 + m.r) ** 2); if (l.length) { for (const m of l) seen.add(m.id); n += l.length; this.strike(l, base * 2.3, { ...o, kind: 'basic', push: 0.35, x: this.x - dirX(a) * 0.5, z: this.z - dirZ(a) * 0.5, stop: 0.03 }); this.ctx.hitSound(l, F); if (l.some((m) => m.weight >= 4)) A.t = dur; }
        if (wall) A.t = Math.max(A.t, dur - 0.04);
      }, end: () => { this.act = { name: 'heavy', style: 'lungeend', t: 0, dur: 0.22, slow: 0.5, a }; if (n) this.ctx.shake(0.12); } }; this.ctx.show('streak', { x: r2(this.x), z: r2(this.z), a: r2(a), len: DASH.len, dur }); return;
    }
    const [dur, at] = { chop: [0.6, 0.24], sweep: [0.66, 0.26], slam: [0.85, 0.36], bow: [0.4, 0.06], staff: [0.5, 0.14] }[k], R = (F.reach || 0) * d.reach;
    this.act = { name: 'heavy', style: k, t: 0, dur: dur / sp, hitAt: at / sp, slow: 0.35, lock: true, a, step: k === 'chop' ? (dt, p) => { if (p < at / dur) this.go(dirX(a) * 5.5 * dt, dirZ(a) * 5.5 * dt); } : null, hit: () => {
      let l = [];
      if (k === 'chop') { this.ctx.show('slash', { x: r2(this.x), z: r2(this.z), a: r2(a), reach: r2(R + 0.4), half: 0.7, color: this.color(), dir: 1, dur: 0.2, tall: 1 }); const e = { k: 'arc', x: this.x, z: this.z, a, r: R + 0.4, h: 0.7 }; this.ctx.breakShape(e); l = this.reach(e, 3); this.strike(l, base * 2.5, { ...o, kind: 'basic', x: this.x, z: this.z }); }
      if (k === 'sweep') { this.ctx.show('slash', { x: r2(this.x), z: r2(this.z), a: r2(a), reach: r2(R + 0.2), half: Math.PI, color: this.color(), dir: 1, dur: 0.26 }); l = this.area(this.x, this.z, R + 0.2, base * 1.9, { ...o, kind: 'basic' }) || []; }
      if (k === 'slam') { const x = this.x + dirX(a) * 1.7, z = this.z + dirZ(a) * 1.7; this.ctx.show('decal', { kind: 'crack', x: r2(x), z: r2(z), r: 2, dur: 6 }); this.ctx.show('burst', { k: 'rock', x: r2(x), y: 0.1, z: r2(z), n: 14, pow: 1.4 }); l = this.area(x, z, 2.8, base * 1.9, { ...o, kind: 'basic', push: 1.8 }) || []; this.ctx.sfx('slam'); }
      if (k === 'bow') this.shots.add({ kind: 'arrow', a, speed: 40, life: 0.6, r: 0.6, scale: 1.4, mul: base * 2.4, pierce: 9999, push: 1, pw: 3, stag: 5, basic: true });
      if (k === 'staff') this.shots.add({ kind: 'orb', a, speed: 9, life: 1.5, r: 1.1, scale: 1.5, mul: base * 1.5, pierce: 9999, rehit: 0.4, push: 0.6, pw: 3, stag: 4, basic: true });
      if (l.length) this.ctx.hitSound(l, { t: 1 }); if (l.length || k === 'slam') this.ctx.shake(0.28);
    } };
  }
  color() { const e = this.save.elem; let b = null, m = 0; for (const k in e) if (e[k] > m) { m = e[k]; b = k; } return b ? { fire: '#ff9a3a', frost: '#a8e4ff', storm: '#fff0a0', venom: '#b8f060' }[b] : this.ctx.trail?.() || '#f4ead8'; }
  /** Point the blow at my aim. With the mouse exactly there; touch and pad lean a little towards a monster already in the way. */
  face(cone, range) { let a = this.aimA; const help = this.ctx.assist(); if (help > 0) { let best = null, bs = 1e9; for (const m of this.ctx.mobs()) { const d = dist(this.x, this.z, m.x, m.z); if (d > range) continue; const off = Math.abs(angDiff(a, angTo(this.x, this.z, m.x, m.z))); if (off > cone * help) continue; const s = off * 4 + d * 0.35; if (s < bs) { bs = s; best = m; } } if (best) a = angTo(this.x, this.z, best.x, best.z); } this.a = a; this.aimA = a; }
  cast(k) {
    const m = this.move(k), rank = this.rank(k), cost = this.costOf(k), free = this.has('clearmind'); this.mp -= cost; if (k !== 'f') this.debts = (this.debts || 0) + 1; this.buffs.delete('clearmind'); this.charges[k] = 0; this.cd[k] = this.cdOf(k); this.face(0.5, 16);
    if ((m.id === 'blink' && this.fork(k, 2) === 'a') || (m.id === 'vault' && this.fork(k, 4) === 'a')) { if (this.has('again')) this.buffs.delete('again'); else this.buff('again', 1.6); }
    let mul = moveMul(rank); if (this.has('empowered')) { mul *= 1 + 0.4 * this.save.body.empowered; this.buffs.delete('empowered'); } const c = { k, rank, mul, f2: this.fork(k, 2), f4: this.fork(k, 4), aim: this.aim(), free }; MOVES[m.id](this, c); this.ctx.did(k, m.id);
  }
  // ---------- each frame ----------
  /** Move with walls; in the air pits are open. Returns true when something stopped me. */
  go(dx, dz) {
    if (this.y > 0) { const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.35)); let hit = false; for (let i = 0; i < n; i++) { collide(this.ctx.plan, this.x + dx / n, this.z + dz / n, this.r, tmp, true); this.x = tmp.x; this.z = tmp.z; hit = hit || tmp.hit; } return hit; }
    moveCircle(this.ctx.plan, this.x, this.z, dx, dz, this.r, tmp); this.x = tmp.x; this.z = tmp.z; return tmp.hit;
  }
  update(dt, input) {
    this.time += dt; this.wish = input.move; this.moving = 0; const d = this.d;
    if (input.aim) { this.aimA = input.aim.a; this.aimD = clamp(input.aim.d, 0.5, 15); } else if (Math.hypot(input.move.x, input.move.z) > 0.25) { this.aimA = Math.atan2(input.move.x, input.move.z); this.aimD = 6; }
    for (const [k, b] of this.buffs) { b.left -= dt; if (b.left <= 0) { this.buffs.delete(k); b.end?.(); } }
    for (const k of ['iframe', 'potT', 'winT', 'heartT', 'wardT', 'streakT', 'slowT', 'hidden', 'poseHit', 'parryT']) if (this[k] > 0) this[k] -= dt; if (this.streakT <= 0) this.streak = 0;
    this.sipped = Math.max(0, (this.sipped || 0) - d.maxHp * 0.05 * dt); this.near = 0; for (const m of this.ctx.mobs()) if (dist2(m.x, m.z, this.x, this.z) < 25) this.near++;
    for (const k of MOVE_KEYS) { if (this.charges[k] == null) this.charges[k] = 1; if (this.charges[k] < 1) { this.cd[k] = (this.cd[k] || 0) - dt; if (this.cd[k] <= 0) { this.charges[k] = 1; this.cd[k] = 0; if (k === 'f') this.ctx.sfx('ready'); } } else this.cd[k] = 0; }
    this.sig = this.rank('f') ? 1 - clamp((this.cd.f || 0) / this.cdOf('f'), 0, 1) : 0;
    if (this.dashN < d.dashes) { this.dashCd -= dt; if (this.dashCd <= 0) { this.dashN++; this.dashCd = this.dashN < d.dashes ? DASH.cd : 0; } }
    // the freeze on a hit: only my own swing holds for a blink
    let adt = dt; if (this.stop > 0) { this.stop -= dt; adt = dt * 0.05; }
    for (let i = this.runners.length - 1; i >= 0; i--) { const r = this.runners[i]; r.t += r.every ? dt : -dt; if (r.every) { const done = r.every(dt, r.t) || r.t >= r.dur; if (done) { this.runners.splice(i, 1); r.end?.(); } } else if (r.t <= 0) { this.runners.splice(i, 1); r.fn(); } }
    this.shots.update(dt); this.fly(dt);
    if (this.down) { this.downT += dt; this.act = null; return; }
    this.mp = Math.min(d.maxMp, this.mp + d.mpRegen * dt * (this.has('haste') ? 1.6 : 1)); this.hp = Math.min(d.maxHp, this.hp + d.hpRegen * dt);
    if (this.buf) { this.tryBuffer(); if (this.buf && (this.buf.t -= dt) <= 0) this.buf = null; }
    const auto = this.ctx.autoSwing?.(), age = this.held.attack == null ? 0 : this.time - this.held.attack; let A = this.act;
    // holding the button
    if (age && auto) { if (!A && !this.buf) this.swing(); }
    else if (age >= HOLD.start && this.charge == null && (!A || (A.name === 'swing') || (!A.solid && A.name !== 'dash' && !A.guard && A.t > A.dur * 0.6)) && !(A?.name === 'swing' && !A.hit && A.t < A.dur * 0.6)) { this.act = A = null; this.charge = 0; this.ctx.chargeLoop?.(true); }
    else if (age && A?.name === 'swing' && A.hit && A.t + adt >= A.hitAt * 0.9) adt = Math.max(0, A.hitAt * 0.9 - A.t);   // a slightly long click waits a blink at the top, then falls
    if (this.charge != null && !(A && A.solid)) { const o = this.charged; this.charge += dt * Math.min(1.5, this.haste()); if (!o && this.charged) { this.ctx.sfx('charged'); this.ctx.shine?.(); } }
    // the shield
    const want = this.held.block != null && this.hasShield() && !A && this.charge == null; if (want && !this.block) { if (this.time - (this.blockEnd ?? -9) > 0.3) this.blockAt = this.time; this.block = true; } else if (!want && this.block) { this.block = false; this.blockEnd = this.time; }
    let sp = d.run * (this.has('haste') ? 1.25 : 1) * (this.has('rage') ? 1.2 : 1) * (this.has('wolf') ? 1.3 : 1) * (this.has('windrun') ? 1.45 : 1) * (this.slowT > 0 ? 1 - this.slowP : 1) * (this.block ? 0.45 : 1) * (this.charge != null ? 0.25 : 1);
    if (A) { const p = A.t; A.t += adt; if (A.hit && p < A.hitAt && A.t >= A.hitAt) { const h = A.hit; A.hit = null; h(); } A.step?.(adt, A.t / A.dur); sp *= A.move ? 0 : A.slow ?? 1; if (this.act === A && A.t >= A.dur) { this.act = null; A.end?.(); } }
    const mx = input.move.x, mz = input.move.z, ml = Math.hypot(mx, mz); if (ml > 0.12 && sp > 0) { const k = Math.min(1, ml) * sp; this.vx = damp(this.vx, mx / ml * k, 40, dt); this.vz = damp(this.vz, mz / ml * k, 40, dt); this.moveA = Math.atan2(mx, mz); } else { this.vx = damp(this.vx, 0, 45, dt); this.vz = damp(this.vz, 0, 45, dt); }
    if (this.kx || this.kz) { this.go(this.kx * dt, this.kz * dt); const k = Math.exp(-8 * dt); this.kx *= k; this.kz *= k; if (Math.abs(this.kx) + Math.abs(this.kz) < 0.3) this.kx = this.kz = 0; }
    const v = Math.hypot(this.vx, this.vz); if (v > 0.05) { this.go(this.vx * dt, this.vz * dt); this.moving = clamp(v / 7, 0, 1.3); }
    // bodies: lighter ones are leaned aside as I walk (not while I swing), my weight or heavier stands in the way
    if (!(A && A.move) && !this.has('windrun') && this.y < 0.6) for (const m of this.ctx.mobs()) { const dx = this.x - m.x, dz = this.z - m.z, R = this.r + m.r * 0.8, q = dx * dx + dz * dz; if (q < R * R && q > 1e-6) { const l = Math.sqrt(q), s = (R - l) * (m.weight >= 3 ? 0.9 : A ? 0.5 : 0.22); this.go(dx / l * s, dz / l * s); } }
    // where I point (a) is my aim, except while a blow is still on its way; the body (va) turns after it, eased
    A = this.act; const busy = A && (A.move || (A.lock && (A.hit || A.hitAt == null))); if (A && A.steer) this.a = dampA(this.a, this.aimA, A.steer, dt); else if (!busy) this.a = this.aimA;
    const diff = angDiff(this.va, A && A.move && A.a != null && A.name !== 'vault' ? A.a : this.a), cap = TURN.cap * dt * (busy ? 1.4 : 1); this.va += clamp(diff * (1 - Math.exp(-TURN.settle * (busy ? 1.6 : 1) * dt)), -cap, cap); if (A && A.move && A.name !== 'vault') this.va += diff * Math.min(1, dt * 25);
  }
  /** What friends and the model need to see. */
  pose() {
    const A = this.act; return { x: r2(this.x), z: r2(this.z), y: r2(this.y), a: r2(this.va), mv: r2(this.moving), ma: r2(angDiff(this.va, this.moveA)), air: this.airT >= 0 ? r2(this.airT / JUMP.t) : 0,
      act: A ? [A.pose || A.name, r2(clamp(A.t / A.dur, 0, 1)), A.style || 0, A.n || 0, r2(A.dur)] : this.parryT > 0 ? ['parry', r2(1 - this.parryT / 0.35), 0, 0, 0.35] : this.charge != null ? ['charge', r2(Math.min(1, this.charge / HOLD.full)), this.d.F.style, this.combo, HOLD.full] : this.poseHit > 0 ? ['hit', 0.3, 0, 0, 0.3] : 0,
      b: this.block ? 1 : 0, g: A?.guard ? 1 : 0, dn: this.down ? 1 : 0, dk: this.potT > 0 ? 1 : 0, ex: this.winT > 0 ? 2 : this.lifts ? 1 : 0, hp: Math.ceil(this.hp), mh: this.d.maxHp, dg: this.iframe > 0 ? 1 : 0, bf: [...this.buffs.keys()].filter((k) => k === 'rage' || k === 'shell' || k === 'wolf' || k === 'arrows').join(',') };
  }
}
const r2 = (v) => Math.round(v * 100) / 100;
