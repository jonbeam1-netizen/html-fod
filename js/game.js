// The game itself: which floor I am on, who is with me, what happens to me. Joins the hero, the monsters, the screens, the net and the saves.
// js/main.js draws it and feeds it buttons; js/play/* holds the parts.
import { Emitter, dist, dist2, clamp, hashSeed, short } from './core/util.js';
import { cellOf, walkable, CELL } from './world/grid.js';
import { OMENS, omensOf, OMEN_LUCK, OMEN_XP } from './data/omens.js';
import { floorInfo, nextFloor, depthOf, BOSSES, FLOORS, FINAL_LEVEL } from './data/levels.js';
import { MONSTERS, CHAMPION_NAMES } from './data/monsters.js';
import { CLASSES, MOVE_KEYS, LEVEL_CAP } from './data/classes.js';
import { xpNext, pointsAt } from './data/stats.js';
import { Hero } from './hero/hero.js';
import { makeTownPlan } from './world/townplan.js';
import { createNet, createTicker } from './net/net.js';
import * as saves from './save/save.js';
import { newHeroSave } from './save/hero.js';
import { Host, planOf, parseArea } from './play/host.js';
import { spoils, chestSpoils, rollFor } from './play/loot.js';
import { Sight } from './play/sight.js';
import { townActs } from './play/town.js';
import { heroCtx, MAT } from './play/ctx.js';
import { Danger } from './play/danger.js';
import { Drops } from './play/drops.js';
import { Friends, animOf, wear } from './play/friends.js';
import { VERSION, DATE } from './version.js';

const TOWN = { id: 'TOWN', kind: 'town', theme: 'town', name: 'Mourncross', level: 0, floor: 0, mlvl: 1, boss: null };
export const SETTINGS = { master: 0.8, music: 0.6, sfx: 0.9, holdSwing: false, quality: 'auto', autopick: 0, shake: 1, buzz: true, numbers: true, tips: false, touchSize: 1 };
const HERO_KEYS = new Set(['attack', 'block', 'dash', 'jump', 'rmb', 'q', 'r', 'f', 'potion']), SHRINE = { wrath: ['Wrath', '#ff6a4a', 'You hit 40% harder'], haste: ['Haste', '#8fd0ff', 'You are faster'], stone: ['Stone', '#b8b0a0', 'Blows do half as much'], greed: ['Greed', '#ffd060', 'Twice the gold'], blood: ['Blood', '#e0204a', 'It takes 40% of your life for a rare find'] };
const LIFT = 3, r2 = (v) => Math.round(v * 100) / 100;

export class Game extends Emitter {
  /** o: {audio, world} : world is js/play/world.js (scene, camera, building floors). */
  constructor(o) {
    super(); this.audio = o.audio; this.world = o.world; this.scene = o.world.scene; this.version = VERSION; this.state = 'title'; this.settings = saves.loadSettings(SETTINGS); this.save = null; this.hero = null; this.area = null; this.plan = null; this.time = 0; this.pid = 0;
    this.outbox = []; this.queue = []; this.foes = []; this.corpses = []; this.broken = new Set(); this.portals = new Map(); this.prompt = null; this.objective = ''; this.lastFight = -99; this.map = null; this.boss = null; this.host = null; this.party = []; this.sendT = 0; this.infoT = 0; this.saveT = 0; this.isDirty = false; this.lookKey = '';
    this.input = { mode: 'kb', moveX: 0, moveY: 0, aimX: 0, aimY: 0, aimOn: false, press: (k) => this.press(k), release: (k) => this.release(k) };
    o.world.back = () => { if (this.state === 'play' && this.area && this.hero) this.enter(this.area.id, { at: { x: this.hero.x, z: this.hero.z } }); };
    this.fx = o.world.fx; this.shows = o.world.shows; this.mobs = o.world.mobs; this.friends = new Friends(this); this.danger = new Danger(this); this.drops = new Drops(this); this.ctx = heroCtx(this); this.ctx.fx = this.fx; this.town = townActs(this);
    this.net = createNet({ version: VERSION, clock: () => (this.host ? this.host.clock() : 0), welcome: (pid, info) => this.welcome(pid, info) });
    this.net.on('msg', (m, from) => this.onMsg(m, from)); this.net.on('join', (pid, i) => { if (pid === this.net.pid) return; this.friends.info(pid, clean(i)); this.emit('party'); this.emit('toast', `${i?.name || 'A friend'} ${i?.returned ? 'is back' : 'is here'}`, 'good'); if (this.net.role === 'host') this.lookKey = ''; });
    this.net.on('left', (pid) => { const f = this.friends.f.get(pid); this.emit('toast', `${f?.name || 'A friend'} has left`, 'info'); this.host?.leave(pid); this.friends.leave(pid); this.portals.delete(pid); this.portalChanged(); this.emit('party'); });
    this.net.on('back', (r) => { this.lookKey = ''; if (this.area) this.enter(this.area.id, { again: true }); const p = this.portals.get(this.pid); if (p) this.tell({ t: 'portal', p }); }); this.net.on('lost', (why, words) => { if (this.save) { this.saveNow(); this.toTitle(); } this.emit('error', words); }); this.net.on('status', () => this.emit('party'));
    this.volumes(); addEventListener('pagehide', () => this.saveNow()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.saveNow(); });
  }
  // ---------- what the screens call ----------
  do(name, ...a) { const f = this.town[name] || ACTS[name]; if (!f) return 'Not possible'; try { const r = f.apply(ACTS[name] ? this : null, a); if (r === true && this.town[name]) this.refreshRt(); return r === undefined ? true : r; } catch (e) { console.error(name, e); return 'Something went wrong'; } }
  heroes() { return saves.listHeroes(); }
  sound(n) { this.audio.play(n, {}); }
  dirty(now) { this.isDirty = true; if (now) this.saveT = Math.min(this.saveT, 0.3); }
  saveNow() { if (!this.save) return; this.isDirty = false; this.saveT = 5; const r = saves.saveHero(this.save); if (!r.ok && this.saveErr !== r.code) { this.saveErr = r.code; this.emit('error', r.error); } else if (r.ok) this.saveErr = null; return r; }
  volumes() { for (const k of ['master', 'music', 'sfx']) this.audio.setVolume(k, this.settings[k]); }
  gearChanged() { if (!this.hero) return; this.hero.refresh(); this.lookKey = ''; this.dress(); this.emit('gear'); }
  /** The hero in the world wears what the save says. Only when a worn piece really changed: building it costs a few milliseconds. */
  dress() { const l = this.look(), k = JSON.stringify(l); if (this.model && this.dressKey !== k) { this.dressKey = k; this.model.setGear(l); } }
  look() { const g = this.save.gear, p = (i) => i && { slot: i.slot, fam: i.fam, rar: i.rar, il: i.il, leg: i.leg, up: i.up, s: hashSeed(i.uid) }; return { weapon: p(g.weapon), offhand: p(g.offhand), helm: p(g.helm), chest: p(g.chest), gloves: p(g.gloves), boots: p(g.boots) }; }
  me() { const s = this.save; return { name: s.name, cls: s.cls, level: s.level, look: this.look(), col: this.hero?.color() || '#f4ead8', a: this.area?.id || null }; }
  // ---------- starting and stopping ----------
  open(id) { if (this.save?.id === id) return true; if (this.save) saves.releaseHero(this.save.id); const h = saves.loadHero(id); if (!h) return saves.lastError()?.error || 'That hero can not be opened'; this.save = h; this.saveErr = null; return true; }
  makeHost() { if (this.host) return; const s = this.save; if (!s.saved || Date.now() - s.saved > 600000 || !s.run) s.run = hashSeed(s.seed, Date.now()); this.pid = 0; this.host = new Host({ seed: s.run, events: (a, l, c) => this.events(a, l, c), rows: (a, r, c, b) => this.rows(a, r, c, b) }); this.startTick(); }
  startTick() { this.ticker?.stop(); this.ticker = createTicker(16, () => this.tick()); }
  /** The steady beat, also in a hidden tab. */
  tick() { if (this.host) { this.host.paused = this.net.role === 'solo' && (document.hidden || !!this.pauseWish?.()); this.host.tick(); } if (document.hidden && this.state === 'play') { this.hiddenT = (this.hiddenT || 0) + 1; if (this.hiddenT % 6 === 0) this.idle(); } }
  /** The tab is in the background: keep the others informed and collect what I earn, draw nothing. */
  idle() { const keep = this.queue; this.queue = []; for (const [, e] of keep) if (['die', 'exit', 'bossdead', 'crack', 'prop', 'mimic', 'seal', 'foe'].includes(e.t)) this.event(e); this.talk(0.1); if (this.isDirty && (this.saveT -= 0.1) <= 0) this.saveNow(); }
  welcome(pid, info) { this.friends.info(pid, clean(info)); const l = [[0, this.me()]]; for (const f of this.friends.f.values()) if (f.pid !== pid) l.push([f.pid, { name: f.name, cls: f.cls, level: f.level, look: f.look, col: f.col, a: f.a }]); return { l, portals: [...this.portals] }; }
  begin() {
    const H = this.hero = new Hero(this.save, this.ctx); this.model?.dispose?.(); this.model = this.world.hero(this.save.cls); this.dressKey = ''; this.dress(); this.lookKey = ''; this.restock(); this.rt = {}; this.killStreak = 0; this.portals.clear();
    if (this.save.fell) { this.save.fell = 0; this.dropGold(this.save.lastArea, H.x, H.z, true); } this.enter('TOWN', { at: 'start' });
  }
  toTitle() {
    if (this.plan && this.save && this.hero) this.drops.leave(); this.saveNow(); this.state = 'title'; this.net.leave(); this.ticker?.stop(); this.ticker = null; this.host = null; this.clearArea(); this.friends.clear(); this.world.unload(); this.model?.root.removeFromParent(); this.model?.dispose?.(); this.model = null; if (this.save) saves.releaseHero(this.save.id); this.save = null; this.hero = null; this.area = null; this.party = []; this.portals.clear(); this.audio.music('town'); this.audio.intensity(0); this.emit('party'); return true;
  }
  // ---------- floors ----------
  /** Ask for a floor. o.at: 'start' | 'portal' | 'way' | {x,z}; o.again: same floor, only bring it up to date. */
  enter(id, o = {}) {
    if (!o.again && this.state === 'loading') return; this.going = { id, ...o }; if (!o.again) { this.state = 'loading'; this.area = parseArea(id) || { ...TOWN }; this.held = false; this.hero.held = {}; }
    if (this.net.role === 'guest') this.net.send({ t: 'enter', a: id }); else setTimeout(() => { if (!this.host || this.going?.id !== id) return; let m; try { m = this.host.enter(0, id); } catch (e) { return this.floorFailed(e); } this.arrive(m); }, o.again ? 0 : 60);
  }
  /** The host's answer is here. A floor that can not be built must never leave anybody on the loading screen. */
  arrive(m) { try { this.stepOnto(m); } catch (e) { this.floorFailed(e); } }
  floorFailed(e) { console.error('floor', e); this.going = null; this.toTitle(); this.emit('error', 'That floor could not be opened. Your hero is saved.'); }
  /** Build the floor and stand on it. */
  stepOnto(m) {
    const G = this.going; if (!G || G.id !== m.a || !this.hero) return; const info = parseArea(m.a) || { ...TOWN }, key = m.a + '|' + m.seed;
    if (G.again && this.areaKey === key) { this.catchUp(m.w); this.mobs.clear(); this.queue.length = 0; this.going = null; return; }
    this.clearArea(); const plan = info.kind === 'town' ? makeTownPlan() : (() => { const p = planOf(info, m.seed); return { ...p, grid: p.grid.slice() }; })(); this.plan = plan; this.area = { ...info, plan, omens: omensOf(info, m.seed) }; this.areaKey = key; this.world.load(plan, info, this); this.catchUp(m.w);
    const H = this.hero, s = this.save, at = G.at === 'portal' ? plan.portal : G.at === 'way' ? plan.waypoint : typeof G.at === 'object' && G.at ? (walkable(plan, G.at.x, G.at.z) ? G.at : plan.portal) : plan.start; H.floorLvl = info.kind === 'town' ? 0 : info.mlvl; H.d && H.refresh(); this.place(at.x, at.z); H.iframe = 2; if (H.down) { H.rise(1); s.fell = 0; } if (info.kind === 'town') { H.hp = H.d.maxHp; H.mp = H.d.maxMp; } H.a = H.va = H.aimA = info.kind === 'town' ? 0 : Math.PI; H.vx = H.vz = 0;
    this.map = { plan, seen: new Uint8Array(plan.w * plan.h), marks: [], me: { x: H.x, z: H.z, a: 0 } }; this.sight = null; if (info.kind === 'town') this.map.seen.fill(1); else { this.sight = new Sight(plan, this.map.seen); this.world.level.setSight(this.sight.tex); this.mobs.sight = this.sight; } this.seenT = 0; this.opened = new Set((s.opened || []).filter((e) => e.startsWith(key + '|')).map((e) => e.slice(key.length + 1))); for (const c of [...plan.chests, ...plan.shrines]) if (this.opened.has(c.id)) (plan.chests.includes(c) ? this.world.level.openChest(c.id, true) : this.world.level.useShrine(c.id, true));
    if (info.kind !== 'town') { const d = depthOf(info.level, info.floor); if (d > depthOf(s.deep.level, s.deep.floor)) { s.deep = { level: info.level, floor: info.floor }; this.bountyTick('floor'); } this.way(info.id); s.lastArea = info.id; }
    if (s.sack && s.sack.a === info.id) { const k = s.sack, p = k.key === key && walkable(plan, k.x, k.z) ? k : plan.start; this.drops.add(p.x, p.z, { sack: k.gold }); } this.portalChanged(); this.state = 'play'; this.going = null; this.infoT = 0; this.sendT = 0;
    if (s.foe && s.foe.a === info.id && ![...this.named.values()].some((f) => f.name === s.foe.name)) this.askFoe();
    this.audio.music(info.theme); if (info.boss) this.audio.prepare('boss'); this.emit('area', this.area); this.dirty(true); this.world.snap(H);
  }
  way(id) { const s = this.save; if (!s.way.includes(id)) { s.way.push(id); this.dirty(true); } }
  place(x, z) { const H = this.hero; H.x = x; H.z = z; H.safeX = x; H.safeZ = z; H.y = 0; H.airT = -1; H.act = null; H.charge = null; H.ctx.chargeLoop?.(false); H.kx = H.kz = 0; H.shots.clear(); }
  /** What has already happened on this floor before I came. */
  catchUp(w) { this.broken = new Set(); this.lit = new Set(); this.seal = new Map(); this.named = new Map(); this.exitOpen = this.area.kind !== 'boss'; if (!w) return; for (const [id, st] of w.seals || []) { this.seal.set(id, st); this.world.level.sealChest(id, st, true); } for (const f of w.foes || []) this.named.set(f.id, f); const L = this.world.level; for (const id of w.props) { this.broken.add(id); L.breakProp(id, true); } for (const k of w.cracks) { const [x, y] = k.split(',').map(Number); this.plan.grid[y * this.plan.w + x] = 1; L.breakCrack(x, y, true); } for (const id of w.mimics) L.openChest(id, true); this.exitOpen = w.exit; L.setExit(w.exit); this.goneMimics = new Set(w.mimics); }
  clearArea() { if (this.plan) this.drops.leave(); this.sight?.dispose(); this.sight = null; this.mobs.sight = null; this.mobs.clear(); this.danger.clear(); this.shows.clear(); this.fx.clear(); this.worn = null; this.flames = null; for (const f of this.friends.f.values()) f.aura = f.auraK = null; this.queue.length = 0; this.corpses.length = 0; this.foes = []; this.boss = null; this.bossRow = null; this.wasBoss = false; this.useNow = null; this.prompt = null; this.portalFx = []; this.hero?.shots.clear(); if (this.hero) for (const r of this.hero.runners.splice(0)) r.end?.(); this.opening = null; }
  // ---------- messages ----------
  /** Something for the monsters' side: straight in when I am the host, else over the net. */
  ask(m) { if (this.host) this.host.ask(0, m); else this.net.send(m); }
  /** Tell every other player on my floor (or everywhere for a few things). */
  tell(m) { if (this.net.role === 'guest') this.net.send(m); else if (this.net.role === 'host') this.net.send({ ...m, i: 0 }); }
  events(a, l, c) { if (this.area?.id === a) for (const e of l) this.queue.push([c, e]); if (this.net.role === 'host') this.toArea(a, { t: 'ev', a, c: r2(c), l }); }
  rows(a, s, c, b) { if (this.area?.id === a && this.state === 'play') { this.mobs.push(s, c); this.bossRow = b; } if (this.net.role === 'host') this.toArea(a, { t: 'sn', a, c: r2(c), s, b }, { fast: true, key: 'sn' }); }
  toArea(a, m, o, not) { for (const f of this.friends.f.values()) if (f.pid !== not && this.host.where.get(f.pid) === a) this.net.sendTo(f.pid, m, o); }
  onMsg(m, from) {
    if (this.net.role === 'host') {
      if (m.t === 'enter') { const r = this.host.enter(from, m.a); this.friends.get(from).a = m.a; this.net.sendTo(from, { t: 'area', ...r }); }
      else if (m.t === 'me') { const a = this.host.where.get(from); if (a) { this.host.pose(from, m.p, m.sf); this.friends.pose(from, m.p, a, this.host.clock()); this.net.send({ ...m, i: from, a }, { fast: true, key: 'me' + from, except: from }); } }
      else if (m.t === 'x') { const a = this.host.where.get(from); if (a === this.area?.id) this.others(m.l, from); this.toArea(a, { ...m, i: from }, null, from); }
      else if (m.t === 'info') { this.friends.info(from, clean(m.d)); this.net.send({ ...m, i: from }, { except: from }); this.emit('party'); } else if (m.t === 'portal') { this.setPortal(from, m.p); this.net.send({ ...m, i: from }, { except: from }); } else if (m.t === 'leg') { this.shout(from, m); this.net.send({ ...m, i: from }, { except: from }); } else this.host.ask(from, m); return;
    }
    if (m.t === 'area') this.arrive(m); else if (m.t === 'ev') { if (m.a === this.area?.id && this.state === 'play') for (const e of m.l) this.queue.push([m.c, e]); } else if (m.t === 'sn') { if (m.a === this.area?.id && this.state === 'play') { this.mobs.push(m.s, m.c); this.bossRow = m.b; } }
    else if (m.t === 'me') { if (m.i !== this.net.pid) this.friends.pose(m.i, m.p, m.a, this.net.now()); } else if (m.t === 'x') { if (m.a === this.area?.id) this.others(m.l, m.i); } else if (m.t === 'info') { this.friends.info(m.i, clean(m.d)); this.emit('party'); } else if (m.t === 'portal') this.setPortal(m.i, m.p); else if (m.t === 'leg') this.shout(m.i, m);
  }
  shout(i, m) { this.emit('toast', `${this.friends.get(i).name} found ${String(m.n).slice(0, 30)}`, 'leg'); }
  /** What friends did: the same pictures, a little quieter. */
  others(l, from) {
    if (document.hidden) return;
    for (const [k, o] of l) { if (k === 'sfx') this.audio.play(o.n, { x: o.x, z: o.z, vol: 0.6 }); else if (k === 'pshot') this.ghostShot(o); else this.shows.play(k, o); }
  }
  ghostShot(o) { const f = this.fx.shot(o.k, { x: o.x, y: 1.05, z: o.z, a: o.a, scale: o.s, color: o.c }); let { x, z, a } = o, t = 0; (this.ghosts ||= []).push((dt) => { t += dt; x += Math.sin(a) * o.v * dt; z += Math.cos(a) * o.v * dt; const c = cellOf(this.plan, x, z); let end = t > o.l; if (c !== 1 && c !== 2) { if (o.b) { a += Math.PI * (0.8 + Math.random() * 0.4); x += Math.sin(a) * 0.6; z += Math.cos(a) * 0.6; } else end = true; } if (!o.p && !end) for (const m of this.foes) if (dist2(m.x, m.z, x, z) < (m.r + 0.35) ** 2) { end = true; break; } if (end) f.end(true); else f.move(x, 1.05, z, a); return end; }); }
  /** Send what the others need: where I am (20 a second), what I did, and now and then who I am. */
  talk(dt) {
    const H = this.hero, role = this.net.role; this.sendT -= dt; if (this.sendT > 0) return; this.sendT = 0.05; const p = H.pose(), sf = this.area.kind === 'town' || document.hidden || this.state !== 'play'; if (H.hidden > 0) p.hd = 1; if (this.host) this.host.pose(0, p, sf);
    const l = this.outbox.splice(0); if (role === 'solo') return; const a = this.area.id; if (role === 'host') { this.net.send({ t: 'me', i: 0, a, p }, { fast: true, key: 'me0' }); if (l.length) this.toArea(a, { t: 'x', i: 0, a, l }); } else { this.net.send({ t: 'me', p, sf }, { fast: true }); if (l.length) this.net.send({ t: 'x', a, l }); }
    this.infoT -= 0.05; if (this.infoT <= 0) { this.infoT = 1; const d = this.me(), k = JSON.stringify(d); if (k !== this.lookKey) { this.lookKey = k; this.tell({ t: 'info', d }); } }
  }
  // ---------- what happens on the floor ----------
  event(e) {
    const H = this.hero, L = this.world.level;
    switch (e.t) {
      case 'strike': this.danger.strike(e); break; case 'shot': this.danger.shot(e); break; case 'zone': this.danger.zone(e); break; case 'mark': this.fx.mark(e); if (e.look === 'crack') this.audio.play('warn', { x: e.x, z: e.z }); break;
      case 'lob': this.shows.arc(e.k, e.x, e.z, e.x2, e.z2, e.dur, e.h ? 5 : 2.6, e.h ? 1.7 : 1.1, true); break; case 'ashot': this.shows.arc('arrow', e.x, e.z, e.x2, e.z2, dist(e.x, e.z, e.x2, e.z2) / 18, 0.4, 1, false); break;
      case 'fx': this.shows.side(e); if (e.keg) { this.fx.light({ x: e.x, y: 1.2, z: e.z, color: '#ffa04a', power: 6, dur: 0.5 }); this.fx.burst('ember', { x: e.x, y: 0.7, z: e.z, n: 2.4, pow: 1.9 }); this.fx.flare({ x: e.x, y: 0, z: e.z, w: 1.9, h: 3, dur: 0.4 }); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + e.x, r = 0.9 + (i % 2) * 0.7; this.fx.flare({ x: e.x + Math.sin(a) * r, y: 0, z: e.z + Math.cos(a) * r, w: 1.1, h: 1.5 + (i % 3) * 0.4, color: i % 2 ? '#ff7a1a' : '#ffa23a', dur: 0.28 + (i % 3) * 0.07 }); } const d = dist(e.x, e.z, H.x, H.z); if (d < 12) this.ctx.shake(0.4 * (1 - d / 12)); } if (e.k === 'break') this.audio.play('stagger', { x: e.x, z: e.z }); else if (e.k === 'wall') this.audio.play('crash', { x: e.x, z: e.z, vol: 0.6 }); else if (e.k === 'roar') this.audio.play('roar_' + (this.area.boss || 'malgroth'), { x: e.x, z: e.z }); else if (['ember', 'bone', 'venom'].includes(e.k)) this.audio.play('explode', { x: e.x, z: e.z, vol: 0.7 }); else if (e.k === 'slam') this.audio.play('slam', { x: e.x, z: e.z }); break;
      case 'num': if (this.settings.numbers && e.pid === this.pid) { const m = this.mobs.m.get(e.id); if (m) this.fx.number(m.x, m.h + 0.3, m.z, short(e.d), { color: '#a8e8d0' }); } break;
      case 'die': this.died(e); break; case 'prop': this.propGone(e.id); break; case 'fuse': this.fuse(e); break; case 'crack': this.plan.grid[e.cy * this.plan.w + e.cx] = 1; if (this.sight) this.sight.cracks = (this.sight.cracks || 0) + 1; L.breakCrack(e.cx, e.cy); this.audio.play('crash', { x: (e.cx + 0.5) * CELL, z: (e.cy + 0.5) * CELL }); this.emit('toast', 'A hidden room', 'good'); break;
      case 'foe': (this.named ||= new Map()).set(e.id, e); break;
      case 'seal': { const c = this.plan.chests.find((q) => q.id === e.id); this.seal.set(e.id, e.st); L.sealChest(e.id, e.st); if (!c) break; if (e.st === 1) { this.audio.play(e.w ? 'mark_ring' : 'crank', { x: c.x, z: c.z }); this.fx.shake(0.15); } else if (e.st === 2) { this.audio.play('crash', { x: c.x, z: c.z }); this.fx.burst('metal', { x: c.x, y: 0.7, z: c.z, n: 2 }); this.fx.shake(0.3); this.world.slowmo = Math.max(this.world.slowmo || 0, 0.25); this.emit('toast', 'The seal is broken', 'good'); } else this.emit('toast', 'The chest is sealed again', 'warn'); break; }
      case 'plate': this.danger.plate(e.id, e.at); break;
      case 'mimic': (this.goneMimics ||= new Set()).add(e.id); L.openChest(e.id, true); this.audio.play('chest', {}); break; case 'exit': this.exitOpen = true; L.setExit(true); this.audio.play('shrine', {}); break; case 'bossdead': this.bossDead(e); break;
    }
  }
  died(e) {
    const H = this.hero, type = Object.keys(MONSTERS)[e.ti], def = MONSTERS[type], mine = e.by === this.pid, flags = this.mobs.m.get(e.id)?.flags ?? 0; const go = () => { const m = this.mobs.die(e); if (!m && !this.plan) return; if (e.pit) this.splash(e); if (!e.gone) { this.audio.play('kill', { mat: type, w: def.weight, x: e.x, z: e.z }); this.fx.burst(MAT[type] || 'flesh', { x: e.x, y: 0.9, z: e.z, a: Math.atan2(e.dx, e.dz), n: 1.2, pow: clamp((e.v || 2) / 5, 0.8, 2) }); } };
    // a blow that kills many runs outward as a wave (30 m/s), so they do not all drop in one frame
    const d = mine && !e.ally ? dist(H.x, H.z, e.x, e.z) : 0; if (d > 3 && this.mobs.dying.length) setTimeout(go, d / 30 * 1000); else go(); if (e.ally || e.gone) return;
    const c = { id: e.id, x: e.x, z: e.z, t: 8 }; if (this.save.cls === 'gravecaller') { this.corpses.push(c); if (this.corpses.length > 40) this.corpses.shift(); }
    if (mine) { H.onKill({ x: e.x, z: e.z, big: def.role === 'tough' || def.role === 'boss' || e.mods > 0, flags, type }); if (def.role === 'boss' || e.mods) H.stop = Math.max(H.stop, 0.12); this.save.kills++; }
    if (H.down && !this.party.some((p) => !p.me)) return; const n = this.area.omens?.length || 0, s = spoils(this.save, n ? { ...H.d, luck: H.d.luck + OMEN_LUCK * n } : H.d, e, type), greed = H.has('greed') ? 2 : 1; this.gainXp(s.xp * (n ? OMEN_XP : 1)); let i = 0; if (s.gold) this.drops.add(e.x, e.z, { gold: s.gold * greed }, i++); for (const it of s.items) this.drops.add(e.x, e.z, { item: it }, i++); if (s.items.some((x) => x.rar >= 2)) this.audio.play('drop_rare', { x: e.x, z: e.z });
    if (e.foe) { this.named.delete(e.id); if (this.save.foe?.name === e.foe[0]) { this.save.foe = null; this.emit('toast', `${e.foe[0]} is dead. You got it back`, 'good'); this.audio.play('victory', { vol: 0.6 }); } }
    this.potN = (this.potN || 0) + 1; if (s.potion || this.potN >= 25) { this.potN = 0; this.drops.add(e.x, e.z, { potion: 1 }, i++); } this.bountyTick('any'); this.bountyTick('kill', type); if (e.mods) this.bountyTick('champ'); this.dirty();
  }
  /** Something went over the edge: a moment later it reaches what is down there. */
  splash(e) {
    const [k, y, w, snd] = { hell: ['ember', -1.2, 0.42, 'cinder'], blight: ['venom', -0.7, 0.36, 'spit'], abyss: ['void', -4, 0.75, null] }[this.area.theme] || ['dust', -2.6, 0.62, 'land'], x = e.x + e.dx * 1.7, z = e.z + e.dz * 1.7, at = this.areaKey;
    setTimeout(() => { if (this.areaKey !== at || this.state !== 'play') return; this.fx.burst(k, { x, y, z, n: 1.6, pow: 1.5 }); if (k === 'ember') this.fx.light({ x, y: 0.6, z, color: '#ff8a3a', power: 3, dur: 0.6 }); if (snd) this.audio.play(snd, { x, z }); }, w * 1000);
  }
  bossDead(e) {
    const s = this.save, first = !s.bosses[e.id]; s.bosses[e.id] = (s.bosses[e.id] || 0) + 1; if (first && s.ranks.f < 5) { s.ranks.f++; this.gearChanged(); this.emit('toast', `${CLASSES[s.cls].moves.f.name} grows stronger`, 'good'); } this.boss = this.bossRow = null; this.world.slowmo = 0.9; this.hero.winT = 5; const at = this.areaKey; setTimeout(() => { if (this.areaKey !== at || this.state !== 'play') return; this.audio.play('victory', {}); this.audio.music(this.area.theme); this.emit('bossdead', e.id); }, 3400);
    if (e.id === 'dread' && !s.won) { s.won = true; setTimeout(() => this.state === 'play' && this.emit('ending'), 8200); } this.saveNow();
  }
  gainXp(v) { const s = this.save; if (s.level >= LEVEL_CAP) return; s.xp += v; let up = 0; while (s.level < LEVEL_CAP && s.xp >= xpNext(s.level)) { s.xp -= xpNext(s.level); s.level++; up++; const a = pointsAt(s.level), b = pointsAt(s.level - 1); s.statPts += a.stat - b.stat; s.skillPts += a.skill - b.skill; } if (up) { const H = this.hero; H.refresh(); H.hp = H.d.maxHp; H.mp = H.d.maxMp; this.audio.play('levelup', {}); this.ctx.show('level', { x: r2(H.x), z: r2(H.z) }); this.emit('level', s.level); this.dirty(true); } }
  breakProp(p) { if (this.broken.has(p.id)) return; if (p.kind === 'keg') { if (!this.lit.has(p.id)) { this.lit.add(p.id); this.ask({ t: 'brk', id: p.id }); } return; } this.propGone(p.id); this.ask({ t: 'brk', id: p.id }); if (Math.random() < 0.3) this.drops.add(p.x, p.z, { gold: (3 + this.area.mlvl * 1.4) * (0.6 + Math.random()) * this.hero.d.gold }); else if (Math.random() < 0.035) this.drops.add(p.x, p.z, { potion: 1 }); }
  /** Somebody hit a fire keg: it hisses and spits sparks until it bursts. */
  fuse(e) {
    const p = this.plan.props.find((q) => q.id === e.id), at = this.areaKey; if (!p) return; this.lit.add(p.id); this.world.level.lightFuse(p.id, e.s); this.audio.play('m_hiss', { x: p.x, z: p.z, vol: 1.6 }); this.fx.light({ x: p.x, y: 1.1, z: p.z, color: '#ff9a40', power: 2.2, dur: e.s });
    for (let i = 0; i < e.s / 0.1; i++) setTimeout(() => { if (this.areaKey === at && this.state === 'play' && !this.broken.has(p.id)) this.fx.burst('ember', { x: p.x, y: 1.0, z: p.z, n: 0.2, pow: 0.5 }); }, i * 100);
  }
  propGone(id) { if (this.broken.has(id)) return; this.broken.add(id); const p = this.plan.props.find((q) => q.id === id); this.world.level.breakProp(id); if (p) { this.audio.play(p.kind === 'barrel' || p.kind === 'crate' || p.kind === 'keg' ? 'barrel' : 'pot', { x: p.x, z: p.z }); this.fx.burst(p.kind === 'barrel' || p.kind === 'crate' || p.kind === 'keg' ? 'wood' : 'rock', { x: p.x, y: 0.6, z: p.z, n: 1 }); } }
  dropItem(it) { const H = this.hero, e = this.drops.add(H.x, H.z, { item: it }); e.left = 1; }
  // ---------- falling and getting up ----------
  onDown() { const s = this.save; this.audio.play('down', {}); s.fell = 1; this.fellAt = { x: this.hero.x, z: this.hero.z }; this.reviveT = 0; this.saveNow(); this.emit('party'); }
  /** Who laid me low? It will remember, and so will I. */
  beaten(id, ti) { const type = Object.keys(MONSTERS)[ti], def = MONSTERS[type]; this.killer = def && id && ['fodder', 'normal', 'tough'].includes(def.role) && !this.area.boss ? { id, type } : null; }
  grudge() {
    const k = this.killer, s = this.save, at = this.fellAt; this.killer = null; if (!k || !at || this.area.boss || this.area.kind === 'town') return; const was = this.named.get(k.id), mine = was && s.foe?.name === was.name;
    const rank = mine ? Math.min(3, s.foe.rank + 1) : 1; s.foe = { a: this.area.id, key: this.areaKey, type: k.type, name: was ? was.name : champName(k.id + (s.kills | 0)), rank, x: r2(at.x), z: r2(at.z), wins: (mine ? s.foe.wins : 0) + 1 };
    if (was && !mine) { s.foe = null; return; } this.askFoe(k.id); this.emit('toast', `${s.foe.name} keeps your gold`, 'bad');
  }
  askFoe(id) { const f = this.save.foe; if (f && f.a === this.area.id) this.ask({ t: 'foe', type: f.type, name: f.name, rank: f.rank, id, ...(f.key === this.areaKey ? { x: f.x, z: f.z } : {}) }); }
  dropGold(a, x, z) { const s = this.save, n = Math.floor(s.gold * 0.1); if (n > 0) { s.gold -= n; s.sack = { a, key: this.areaKey || '', x: r2(x), z: r2(z), gold: n + (s.sack?.gold || 0) }; } }
  /** The Lamp of Names: three small flames go round me and burn what they touch. */
  lamp(dt) {
    const H = this.hero, on = H.d.leg.has('lampofnames') && !H.down && this.area.kind !== 'town'; if (!on) { if (this.flames) { for (const f of this.flames.l) f.end(false); this.flames = null; } return; }
    const L = this.flames ||= { t: 0, n: 0, l: [0, 1, 2].map(() => this.fx.shot('cinder', { x: H.x, y: 1, z: H.z, color: '#ffc46a', scale: 0.8 })) }; L.t += dt; L.n -= dt; const beat = L.n <= 0; if (beat) L.n = 0.3; const hit = new Set();
    L.l.forEach((f, i) => { const a = L.t * 2.6 + i * 2.094, x = H.x + Math.sin(a) * 2.1, z = H.z + Math.cos(a) * 2.1; f.move(x, 0.95 + H.y + Math.sin(L.t * 3 + i) * 0.12, z, a + Math.PI / 2); if (beat) for (const m of this.foes) if (dist2(m.x, m.z, x, z) < (0.7 + m.r) ** 2) hit.add(m); });
    if (hit.size) H.strike([...hit], 0.22, { noProc: true, noChain: true, el: false, push: 0, stag: 0.1, quietNum: 1, x: H.x, z: H.z, st: { burn: [H.d.power * 0.18, 2] } });
  }
  lifting(dt) {
    const H = this.hero; if (!H.down) { this.reviveT = 0; return; } let n = 0; for (const f of this.friends.list()) if (!f.down && dist2(f.x, f.z, H.x, H.z) < 4) n++;
    this.reviveT = n ? this.reviveT + dt * (n > 1 ? 1.5 : 1) / LIFT : Math.max(0, this.reviveT - dt * 0.5); if (this.reviveT >= 1) { this.save.fell = 0; H.rise(0.5); this.reviveT = 0; this.dirty(true); this.emit('party'); }
  }
  // ---------- things to use ----------
  uses() {
    const H = this.hero, P = this.plan, l = [], at = (o, r, verb, text, fn, pri = 0) => { if (!o) return; const d = dist(H.x, H.z, o.x, o.z); if (d < r) l.push({ d: d - pri, verb, text, fn }); };
    if (P.kind === 'town') { for (const n of P.npcs) at(n, 3, 'Talk to', NPC[n.id], () => this.emit('open', 'shop', n.id)); at(P.stash, 2.4, 'Open', 'the stash', () => this.emit('open', 'stash')); at(P.gate, 3, 'Go down', 'into the crypt', () => this.descend(), 0.5); at(P.waypoint, 2.4, 'Use', 'the waypoint', () => { this.audio.play('waypoint', {}); this.emit('open', 'travel'); }); }
    else {
      for (const c of P.chests) if (!this.opened.has(c.id) && !this.goneMimics?.has(c.id)) { if (c.sealed && this.seal.get(c.id) !== 2) { if (!this.seal.get(c.id)) at(c, 2.6, 'Break', 'the seal', () => this.ask({ t: 'seal', id: c.id })); } else at(c, 2.3, 'Open', 'the chest', () => this.openChest(c)); } for (const s of P.shrines) if (!this.opened.has(s.id)) at(s, 2.4, 'Touch', `the shrine of ${SHRINE[s.kind][0]}${s.kind === 'blood' ? ': 40% of your life for a rare find' : ''}`, () => this.useShrine(s)); for (const n of P.npcs || []) at(n, 2.8, 'Talk to', NPC[n.id], () => this.emit('open', 'trader'));
      if (P.exit && this.exitOpen) { const n = nextFloor(this.area.level, this.area.floor); at(P.exit, 2.8, 'Go down', `to level ${n.level}, floor ${n.floor}`, () => { this.audio.play('stairs', {}); this.enter(`L${n.level}F${n.floor}`, { at: 'start' }); }); } at(P.waypoint, 2.2, 'Use', 'the waypoint', () => { this.audio.play('waypoint', {}); this.emit('open', 'travel'); });
    }
    for (const p of this.portalFx || []) at(p, 2, 'Step', 'through the portal', () => this.usePortal(p), 0.4); const it = this.drops.near; if (it) l.push({ d: Math.sqrt(dist2(H.x, H.z, it.x, it.z)) - 0.6, verb: 'Take', text: it.item.name, fn: () => { it.left = 0; this.drops.take(it); } });
    return l.sort((a, b) => a.d - b.d)[0] || null;
  }
  descend() { const d = this.save.deep, fresh = this.save.way.length <= 1; if (fresh || d.level === 1 && d.floor === 1) this.enter('L1F1', { at: 'start' }); else this.emit('open', 'travel'); }
  remember(id) { this.opened.add(id); const s = this.save; (s.opened ||= []).push(this.areaKey + '|' + id); if (s.opened.length > 160) s.opened.splice(0, s.opened.length - 160); this.dirty(true); }
  openChest(c) { if (c.mimic) { this.ask({ t: 'mim', id: c.id }); return; } this.remember(c.id); this.world.level.openChest(c.id); this.audio.play('chest', {}); this.bountyTick('chest'); const s = chestSpoils(this.save, this.hero.d, c.kind, this.area.mlvl); let i = 0; setTimeout(() => { if (!this.plan?.chests.includes(c)) return; const x = c.x + Math.sin(c.a || 0) * 0.9, z = c.z + Math.cos(c.a || 0) * 0.9; this.drops.add(x, z, { gold: s.gold * (this.hero.has('greed') ? 2 : 1) }, i++); for (const it of s.items) this.drops.add(x, z, { item: it }, i++); if (s.potion) this.drops.add(x, z, { potion: 1 }, i++); }, 350); }
  /** The shrine of blood: life for loot. It never kills. */
  bloodShrine(s) {
    const H = this.hero, cost = Math.round(H.d.maxHp * 0.4); if (H.hp <= cost + H.d.maxHp * 0.05) { this.emit('toast', 'You have too little life for that', 'bad'); return; }
    this.remember(s.id); this.world.level.useShrine(s.id); H.hp -= cost; H.poseHit = 0.4; this.ctx.hurtFx(0.4, cost, {}); this.audio.play('shrine', {}); this.fx.burst('flesh', { x: H.x, y: 1, z: H.z, n: 1.4 }); this.ctx.show('ring', { x: r2(s.x), z: r2(s.z), r: 4, color: SHRINE.blood[1], dur: 0.5 });
    const il = this.area.mlvl, l = [rollFor(this.save, il + 1, { luck: H.d.luck + 100, min: 2 })]; if (Math.random() < 0.35) l.push(rollFor(this.save, il + 1, { luck: H.d.luck + 60, min: 1 })); setTimeout(() => { if (this.plan?.shrines.includes(s)) l.forEach((item, i) => this.drops.add(s.x + Math.sin(s.a || 0), s.z + Math.cos(s.a || 0), { item }, i)); }, 450);
  }
  useShrine(s) { if (s.kind === 'blood') return this.bloodShrine(s); this.remember(s.id); this.world.level.useShrine(s.id); const [n, c, t] = SHRINE[s.kind]; this.hero.buff(s.kind, 45, { name: n, color: c }); this.audio.play('shrine', {}); this.ctx.show('ring', { x: r2(s.x), z: r2(s.z), r: 4, color: c, dur: 0.5 }); this.emit('toast', `${n}: ${t}`, 'good'); }
  // ---------- portals: one each, and everybody may use everybody's ----------
  castPortal() { const H = this.hero; if (H.down) return; if (this.area.kind === 'town') { this.emit('toast', 'You are home already', 'info'); return; } if (this.opening || this.boss) { if (this.boss) this.emit('toast', 'Not during a boss fight', 'bad'); return; } if (H.act && H.act.solid) return; this.opening = { t: 0, hp: H.hp, x: H.x, z: H.z }; this.audio.play('portal', {}); H.act = { name: 'castbig', t: 0, dur: 0.9, slow: 0 }; }
  portalStep(dt) { const o = this.opening, H = this.hero; if (!o) return; o.t += dt; if (H.down || H.hp < o.hp - H.d.maxHp * 0.02) { this.opening = null; if (H.act?.name === 'castbig') H.act = null; return; } if (o.t < 0.9) return; this.opening = null; let x = H.x + Math.sin(H.a) * 1.6, z = H.z + Math.cos(H.a) * 1.6; if (!walkable(this.plan, x, z)) { x = H.x; z = H.z; } const p = { a: this.area.id, x: r2(x), z: r2(z) }; this.setPortal(this.pid, p); this.tell({ t: 'portal', p }); }
  setPortal(pid, p) { if (p) this.portals.set(pid, p); else this.portals.delete(pid); this.portalChanged(); }
  portalChanged() { for (const p of this.portalFx || []) p.f?.end(); this.portalFx = []; if (!this.plan) return; const add = (pid, x, z, to) => this.portalFx.push({ pid, x, z, to, f: this.fx.portal(x, z, pid === this.pid ? '#5a9cff' : '#c08aff') }); if (this.area.kind === 'town') { let i = 0; for (const [pid, p] of [...this.portals].sort((a) => (a[0] === this.pid ? -1 : 1))) { add(pid, this.plan.portal.x + i * 2.4, this.plan.portal.z, p); i++; } } else for (const [pid, p] of this.portals) if (p.a === this.area.id) add(pid, p.x, p.z, null); }
  usePortal(p) { this.audio.play('portal', {}); if (!p.to) { this.enter('TOWN', { at: 'portal' }); this.restock(); return; } this.enter(p.to.a, { at: { x: p.to.x, z: p.to.z } }); if (p.pid === this.pid) { this.setPortal(this.pid, null); this.tell({ t: 'portal', p: null }); } }
  // ---------- buttons ----------
  press(k) { if (this.state !== 'play' || !this.hero) return; this.emit('pressed', k); if (k === 'interact') { this.interact(); return; } if (k === 'portal') { this.castPortal(); return; } if (HERO_KEYS.has(k)) { if (this.area.kind === 'town' && !this.settings.townFight && ['rmb', 'q', 'r', 'f'].includes(k)) return; if (this.opening && k !== 'potion') { this.opening = null; if (this.hero.act?.name === 'castbig') this.hero.act = null; } this.hero.press(k); } }
  release(k) { if (this.hero && HERO_KEYS.has(k)) this.hero.release(k); }
  interact() { if (this.hero.down) return; const u = this.useNow; if (u) u.fn(); }
  // ---------- each frame ----------
  /** The moment on the host's clock that I show now: a blink in the past, so everything moves smoothly. */
  showTime() { return this.host ? this.host.clock() - 0.055 : this.net.now() - 0.12; }
  update(dt) {
    if (this.state !== 'play') return; if (this.host) this.host.tick(); const H = this.hero, inp = this.input, paused = this.host?.paused; if (paused) { this.shown(0); return; } this.time += dt; this.save.time += dt; const t = this.showTime(); this.clock = t;
    let mx = inp.moveX, mz = inp.moveY; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } if (this.frozen?.()) { mx = mz = 0; } H.update(dt, { move: { x: mx, z: mz }, aim: inp.aimOn ? { a: Math.atan2(inp.aimX, inp.aimY), d: inp.aimD || 7 } : null });
    this.portalStep(dt); this.lifting(dt); this.lamp(dt); const Q = this.queue; while (Q.length && Q[0][0] <= t) { const e = Q.shift()[1]; try { this.event(e); } catch (x) { console.error('event ' + e.t, x); } if (this.state !== 'play') return; }
    this.see(dt); this.mobs.hx = H.x; this.mobs.hz = H.z; this.mobs.update(dt, t, this.time); this.foes = this.mobs.live.filter((m) => !(m.flags & 32) && !(m.flags & 128) && !m.dead && m.st !== 'spawn'); this.danger.update(dt, t); if (this.ghosts?.length) this.ghosts = this.ghosts.filter((f) => !f(dt));
    for (let i = this.corpses.length - 1; i >= 0; i--) if ((this.corpses[i].t -= dt) <= 0 || this.corpses[i].used) this.corpses.splice(i, 1); this.drops.update(dt); this.friends.update(dt, this.host ? t - 0.06 : t, this.time); this.shows.update(dt); this.ctx.flush(dt); this.talk(dt);
    this.shown(dt); this.slowT = (this.slowT || 0) - dt; if (this.slowT <= 0) { this.slowT = 0.15; this.slowThings(); } if (this.isDirty && (this.saveT -= dt) <= 0) this.saveNow();
  }
  /** My own hero's model. */
  shown(dt) { const H = this.hero, m = this.model; m.root.position.set(H.x, H.y, H.z); m.root.rotation.y = H.va; const p = H.pose(); m.update(dt, animOf(p, this.time)); this.fx.blade(m, H.color(), dt); wear(this.fx, this.worn ||= {}, m.root, p); if (H.jump !== this.jumpN) { this.jumpN = H.jump; } m.setGhost?.(H.hidden > 0); this.refreshRt(); }
  refreshRt() {
    const H = this.hero, s = this.save, R = this.rt; if (!H || !R) return; this.d = H.d; R.hp = Math.max(0, H.hp); R.mp = H.mp; R.sig = H.sig; R.potions = s.potions; R.potMax = s.potMax || 5; R.cds ||= {}; for (const k of MOVE_KEYS) { const c = R.cds[k] ||= {}; c.left = Math.max(0, H.cd[k] || 0); c.total = H.cdOf(k); c.charges = c.left > 0 ? 0 : 1; c.max = 1; c.cost = H.costOf(k); }
    R.dash ||= {}; R.dash.charges = H.dashN; R.dash.max = H.d.dashes; R.dash.left = H.dashN < H.d.dashes ? H.dashCd : 0; R.dash.total = 1.6; R.down = H.down; R.reviveT = this.reviveT || 0; R.charge = H.charge != null ? Math.min(1, H.charge / 0.6) : 0; R.charged = H.charged; R.block = H.block; R.air = H.airT >= 0; R.combo = H.combo; const b = []; for (const x of H.buffs.values()) if (x.name) b.push(x); R.buffs = b;
  }
  slowThings() {
    const H = this.hero, A = this.area, s0 = this.save, me = this.map.me; me.x = H.x; me.z = H.z; me.a = H.va; this.useNow = H.down ? null : this.uses(); this.prompt = this.useNow && { verb: this.useNow.verb, text: this.useNow.text };
    const b = this.bossRow; if (b && !this.boss) { if (this.metBoss !== this.areaKey) { this.metBoss = this.areaKey; const m = this.foes.find((f) => f.id === b.id) || this.plan.bossSpot; const low = !!m && this.world.lookUp(H, m); this.emit('bossmeet', b.type, low); this.audio.play('door_boss', {}); } this.audio.music('boss'); this.audio.play('roar_' + b.type, {}); } this.boss = b ? { name: BOSSES[b.type].name, hp: b.hp, phase: b.phase, id: b.id } : null; this.bossAt = b ? this.foes.find((f) => f.id === b.id) || null : null; if (!b && this.wasBoss && !this.exitOpen) this.audio.music(A.theme); this.wasBoss = !!b; H.lifts = !H.down && this.friends.list().some((f) => f.down && dist2(f.x, f.z, H.x, H.z) < 4);
    // the champion I am facing, for the name plate: {name, hp 0..1, line, foe}
    let ch = null, cd = 14 * 14; if (!b) for (const m of this.foes) if (m.mods && !(m.flags & 32)) { const d = dist2(m.x, m.z, H.x, H.z); if (d < cd) { cd = d; ch = m; } } const nf = ch && this.named.get(ch.id); this.champ = ch ? { id: ch.id, name: nf ? nf.name : champName(ch.id), hp: ch.hp / 100, line: nf ? (nf.name === s0.foe?.name ? ['It beat you', 'It beat you twice', 'It keeps beating you'][nf.rank - 1] : 'It beat your friend') : ch.def.name, foe: nf ? nf.rank : 0 } : null;
    let n = 0; for (const m of this.foes) if (dist2(m.x, m.z, H.x, H.z) < 150 && m.st !== 'lie') n++; this.audio.intensity(clamp(n / 7 + (this.time - this.lastFight < 4 ? 0.25 : 0), 0, 1)); this.audio.listener(H.x, H.z);
    this.party = [{ pid: this.pid, name: this.save.name, cls: this.save.cls, level: this.save.level, hp: H.hp, maxHp: H.d.maxHp, area: A.id, areaName: A.name, down: H.down, me: true, host: !!this.host }]; for (const f of this.friends.f.values()) this.party.push({ pid: f.pid, name: f.name, cls: f.cls, level: f.level, hp: f.hp, maxHp: f.mh, area: f.a, areaName: f.a === 'TOWN' ? 'Mourncross' : f.a ? words(f.a) : '', down: f.down, me: false, host: f.pid === 0 });
    const M = this.map.marks = [], P = this.plan, seen = (o) => this.map.seen[Math.floor(o.z / CELL) * P.w + Math.floor(o.x / CELL)], add = (kind, o) => { if (o && (seen(o) || kind === 'friend')) M.push({ kind, x: o.x, z: o.z, name: o.name }); };
    add('exit', P.exit || P.gate); add('waypoint', P.waypoint); for (const c of P.chests) if (!this.opened.has(c.id) && !this.goneMimics?.has(c.id)) add(c.sealed && this.seal.get(c.id) !== 2 ? 'sealed' : 'chest', c); for (const s of P.shrines) if (!this.opened.has(s.id)) add('shrine', s); for (const p of this.portalFx || []) add('portal', p); for (const k of P.npcs || []) add('npc', { ...k, name: NPC[k.id] }); for (const f of this.friends.list()) add('friend', f); for (const m of this.mobs.live) if (m.role === 'boss') add('boss', m); else if (m.mods) add(this.named.get(m.id)?.pid === this.pid || this.named.get(m.id)?.name === this.save.foe?.name && this.save.foe ? 'foe' : 'champion', m); for (const d of this.drops.l) if (d.sack) add('sack', d);
    const s = this.save; this.objective = A.kind === 'town' ? (s.way.length <= 1 && s.kills < 5 ? 'Find the crypt at the north end of town' : s.statPts || s.skillPts ? 'You have points to spend' : 'Go down when you are ready') : s.sack?.a === A.id ? 'Your gold lies where you fell' : A.boss && !this.exitOpen ? `Kill ${BOSSES[A.boss].name.split(',')[0]}` : A.boss ? 'The way down is open' : (A.omens?.length ? A.omens.map((o) => OMENS[o].name).join(', ') + ' · Find the way down' : 'Find the way down');
  }
  /** Uncover the map: the room I am in, and a few steps of corridor. */
  /** Fog of war and sinking walls: everybody on this floor who stands shares what they see. */
  see(dt) { const S = this.sight; if (!S) return; const l = [this.hero]; for (const f of this.friends.list()) if (!f.down) l.push(f); S.update(dt, l); }
}
const NPC = { brannoc: 'Brannoc', ysolde: 'Ysolde', silas: 'Silas', warden: 'the Warden' };
const words = (id) => { const i = parseArea(id); return i ? `${i.name}, floor ${i.floor}` : ''; };
/** Only what a friend may tell us, and only as plain words and numbers. */
/** One worn piece as a friend sends it: only what drawing it needs, and only sound values. */
function piece(g, slot) { if (!g || typeof g !== 'object') return null; const n = (v, a, b) => clamp(Math.floor(Number(v)) || 0, a, b); return { slot, fam: typeof g.fam === 'string' ? g.fam.slice(0, 20) : null, rar: n(g.rar, 0, 3), il: n(g.il, 1, 9999), leg: typeof g.leg === 'string' ? g.leg.slice(0, 20) : null, up: n(g.up, 0, 99), s: n(g.s, 0, 4294967295) }; }
function clean(i) { const o = {}; if (!i || typeof i !== 'object') return o; if (i.name) o.name = String(i.name).replace(/[<>&"'`]/g, '').slice(0, 16); if (CLASSES[i.cls]) o.cls = i.cls; if (Number.isFinite(i.level)) o.level = clamp(Math.floor(i.level), 1, 999); if (i.look && typeof i.look === 'object') o.look = Object.fromEntries(['weapon', 'offhand', 'helm', 'chest', 'gloves', 'boots'].map((k) => [k, piece(i.look[k], k)])); if (typeof i.a === 'string') o.a = i.a; if (/^#[0-9a-f]{6}$/i.test(i.col)) o.col = i.col; return o; }
export const champName = (id) => CHAMPION_NAMES[0][id % 10] + ' ' + CHAMPION_NAMES[1][(id * 7) % 10];

/** Things the screens can ask for outside the shops. this = the game. */
const ACTS = {
  newHero(name, cls) { const h = newHeroSave(name, cls), r = saves.saveHero(h); saves.releaseHero(h.id); return r.ok ? true : r.error; },
  deleteHero(id) { const r = saves.deleteHero(id); return r.ok ? true : r.error; },
  play(id) { const r = this.open(id); if (r !== true) return r; this.audio.unlock(); this.makeHost(); this.begin(); return true; },
  host(id) { if (this.state === 'title') { const r = this.open(id); if (r !== true) return r; this.makeHost(); } if (this.net.role !== 'solo') return true; this.net.host(this.me()).then(() => this.emit('party'), (e) => this.emit('error', e.message)); return true; },
  join(code, id) {
    const r = this.open(id); if (r !== true) return r; this.audio.unlock(); this.ticker?.stop(); this.host = null; this.net.join(code, this.me()).then(({ pid, welcome }) => { this.pid = pid; for (const [i, d] of welcome?.l || []) this.friends.info(i, clean(d)); this.startTick(); this.begin(); for (const [i, p] of welcome?.portals || []) this.setPortal(i, p); }, (e) => { if (this.state === 'title' && this.save) { saves.releaseHero(this.save.id); this.save = null; } if (e.code !== 'left') this.emit('error', e.message); }); return true;
  },
  leave() { if (this.state === 'title') { this.net.leave(); this.ticker?.stop(); this.ticker = null; this.host = null; this.friends.clear(); if (this.save) { saves.releaseHero(this.save.id); this.save = null; } return true; } return this.toTitle(); },
  toTitle() { return this.toTitle(); },
  travel(level, floor) { const id = `L${level}F${floor}`; if (!this.save.way.includes(id)) return 'You have not been there'; if (this.hero.down) return 'Not while you are down'; if (this.boss) return 'Not during a boss fight'; this.enter(id, { at: 'way' }); return true; },
  travelTown() { if (this.hero.down) return 'Not while you are down'; if (this.boss) return 'Not during a boss fight'; this.restock(); this.enter('TOWN', { at: 'way' }); return true; },
  travelFriend(pid) { const f = this.friends.f.get(+pid); if (!f || !f.a) return 'They are not there any more'; if (this.hero.down) return 'Not while you are down'; if (this.boss) return 'Not during a boss fight'; this.enter(f.a, { at: 'way' }); return true; },
  respawn() { const H = this.hero; if (!H.down) return true; this.ask({ t: 'wake' }); this.dropGold(this.area.id, this.fellAt?.x ?? H.x, this.fellAt?.z ?? H.z); this.save.fell = 0; this.grudge(); const s = this.save.sack; if (s && s.a === this.area.id) { for (const d of [...this.drops.l]) if (d.sack) this.drops.remove(d); this.drops.add(s.x, s.z, { sack: s.gold }); } H.rise(1); this.save.potions = Math.max(this.save.potions, 3); const w = this.plan.waypoint; this.place(w.x, w.z); H.iframe = 3; this.world.snap(H); this.saveNow(); this.emit('party'); if (this.area.boss && !this.exitOpen) this.emit('toast', `${BOSSES[this.area.boss].name.split(',')[0]} has not healed all the wounds you gave`, 'good'); return true; },
  setting(k, v) { this.settings[k] = v; this.volumes(); if (k === 'quality') this.world.setQuality(v); clearTimeout(this.setT); this.setT = setTimeout(() => saves.saveSettings(this.settings), 300); this.emit('setting', k, v); return true; },
  backup() { return saves.exportBackup(); }, restore(t) { return saves.importBackup(t).then((r) => { this.emit('save'); return r; }); },
  interact() { this.interact(); return true; },
};
