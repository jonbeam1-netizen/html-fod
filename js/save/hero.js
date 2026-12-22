// What a saved hero looks like: making a new one, and mending any old, damaged or pasted one. No storage in here.
import { CLASSES, MOVE_KEYS, ELEMENT_IDS, BODY, LEVEL_CAP } from '../data/classes.js';
import { rollItem, newUid, SLOTS, FAMILIES, OFFHANDS, AFFIXES, LEGENDARIES, RARITY, UP_MAX, SLOT_NAMES, legName } from '../data/items.js';
import { BOSSES, FLOORS, depthOf } from '../data/levels.js';
import { spentSkill, pointsAt } from '../data/stats.js';

export const SAVE_V = 1, BAG_MAX = 40, POTIONS_MAX = 5, NAME_MAX = 16;
/** UPGRADES[n] turns a save of version n into version n+1. NEVER remove one: saves of any age must keep loading. */
const UPGRADES = {
  0: (h) => h,                                                                    // saves without a version number: the mending below fills in the rest
};
const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const num = (v, lo, hi, def) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);
const int = (v, lo, hi, def) => Math.floor(num(v, lo, hi, def));
const plain = (t, max) => (typeof t === 'string' ? t.replace(/[\u0000-\u001f\u007f<>&"`]/g, '').replace(/\s+/g, ' ').trim().slice(0, max).trim() : '');   // never anything that could act as page code
export const newHeroId = () => 'h' + Date.now().toString(36) + Math.floor(Math.random() * 1679616).toString(36).padStart(4, '0');
export const goodId = (id) => typeof id === 'string' && /^[A-Za-z0-9-]{1,40}$/.test(id);

/** A brand-new hero, ready to save and play. */
export function newHeroSave(name, cls) {
  if (!own(CLASSES, cls)) throw new Error('No such class: ' + cls);
  const c = CLASSES[cls], first = (slot, fam) => ({ ...rollItem({ il: 1, rar: 0, slot, fam }), q: 100, isNew: false }), gear = {}; for (const s of SLOTS) gear[s] = null;
  gear.weapon = first('weapon', c.weapon); if (c.offhand) gear.offhand = first('offhand', c.offhand); gear.chest = first('chest'); gear.boots = first('boots');
  return { id: newHeroId(), v: SAVE_V, name: plain(name, NAME_MAX) || c.name, cls, level: 1, xp: 0, gold: 0, stats: { ...c.stats }, statPts: 0, skillPts: 0,
    ranks: { rmb: 1, q: 0, r: 0, f: 1 }, forks: { rmb: {}, q: {}, r: {}, f: {} }, elem: zero(ELEMENT_IDS), body: zero(Object.keys(BODY)), gear, bag: [], bagMax: BAG_MAX, potions: 2, potMax: POTIONS_MAX,
    deep: { level: 1, floor: 1 }, way: ['L1F1'], bosses: {}, bounties: [], won: false, kills: 0, time: 0, created: Date.now(), seed: Math.floor(Math.random() * 4294967296) };
}
const zero = (keys) => Object.fromEntries(keys.map((k) => [k, 0]));

/** One item made safe, or null when nobody can tell what it was. */
export function fixItem(it) {
  if (!isObj(it) || !SLOTS.includes(it.slot)) return null;
  const slot = it.slot, fam = slot === 'weapon' ? (own(FAMILIES, it.fam) ? it.fam : null) : slot === 'offhand' ? (own(OFFHANDS, it.fam) ? it.fam : null) : null;
  if (!fam && (slot === 'weapon' || slot === 'offhand')) return null;
  const L = own(LEGENDARIES, it.leg) ? LEGENDARIES[it.leg] : null, leg = L && L.slot === slot && (L.fam || null) === fam ? it.leg : null;
  let rar = int(it.rar, 0, RARITY.length - 1, 0); if (rar === 3 && !leg) rar = 2;
  const aff = (Array.isArray(it.aff) ? it.aff : []).filter((a) => isObj(a) && own(AFFIXES, a.k) && Number.isFinite(a.v)).slice(0, 8).map((a) => ({ k: a.k, v: num(a.v, 0, 1e5, 0) }));
  const base = plain(it.base, 30) || (slot === 'weapon' ? FAMILIES[fam].name : slot === 'offhand' ? OFFHANDS[fam].name : SLOT_NAMES[slot]);
  return { ...it, uid: goodId(it.uid) ? it.uid : newUid(), slot, fam, rar, il: int(it.il, 1, 999, 1), leg, up: int(it.up, 0, UP_MAX, 0), aff, q: num(it.q, 50, 150, 100), isNew: !!it.isNew, name: (leg && legName(leg, int(it.il, 1, 999, 1))) || plain(it.name, 50) || base, base };
}
/** A list of items made safe: unknown ones and doubles go. seen: a Set of uids already used elsewhere. */
export function fixItems(list, seen = new Set()) {
  const out = []; for (const raw of Array.isArray(list) ? list : []) { const it = fixItem(raw); if (it && !seen.has(it.uid)) { seen.add(it.uid); out.push(it); } } return out;
}

/** Any hero save of any age -> a complete, sane one (a new object), or null when it is not a hero at all (or from a newer version of the game). */
export function fixHero(src) {
  if (!isObj(src)) return null;
  let h; try { h = JSON.parse(JSON.stringify(src)); } catch (e) { return null; }
  if (!own(CLASSES, h.cls)) return null;
  let v = int(h.v, 0, 1e6, 0); if (v > SAVE_V) return null;
  for (; v < SAVE_V; v++) h = UPGRADES[v](h);
  const c = CLASSES[h.cls]; h.v = SAVE_V;
  if (!goodId(h.id)) h.id = newHeroId();
  h.name = plain(h.name, NAME_MAX) || c.name; h.level = int(h.level, 1, LEVEL_CAP, 1); h.xp = num(h.xp, 0, 1e300, 0); h.gold = int(h.gold, 0, 1e12, 0);
  h.kills = int(h.kills, 0, 1e12, 0); h.time = num(h.time, 0, 1e10, 0); h.created = num(h.created, 0, 1e14, Date.now()); h.seed = int(h.seed, 0, 4294967295, Math.floor(Math.random() * 4294967296)); h.won = !!h.won;

  // stat points: what the class starts with plus 2 a level
  const st = {}; let used = 0; for (const k in c.stats) { st[k] = int(isObj(h.stats) ? h.stats[k] : NaN, c.stats[k], 9999, c.stats[k]); used += st[k] - c.stats[k]; }
  const statAll = pointsAt(h.level).stat; if (used > statAll) { Object.assign(st, c.stats); used = 0; } h.stats = st; h.statPts = statAll - used;

  // skill points: 1 a level. Anything missing is given back; if more was spent than there ever was, all of it goes back into the pot.
  const R = isObj(h.ranks) ? h.ranks : {}, E = isObj(h.elem) ? h.elem : {}, B = isObj(h.body) ? h.body : {}, F = isObj(h.forks) ? h.forks : {};
  h.ranks = {}; for (const k of MOVE_KEYS) { const lo = k === 'rmb' || k === 'f' ? 1 : 0; h.ranks[k] = int(R[k], lo, 5, lo); }
  h.elem = {}; for (const k of ELEMENT_IDS) h.elem[k] = int(E[k], 0, ELEMENTS_MAX, 0);
  h.body = {}; for (const k in BODY) h.body[k] = int(B[k], 0, BODY[k].max, 0);
  const all = pointsAt(h.level).skill; if (spentSkill(h) > all) { Object.assign(h.ranks, { rmb: 1, q: 0, r: 0 }); h.elem = zero(ELEMENT_IDS); h.body = zero(Object.keys(BODY)); }
  h.skillPts = all - spentSkill(h);
  h.forks = {}; for (const k of MOVE_KEYS) { h.forks[k] = {}; for (const r of [2, 4]) { const p = isObj(F[k]) ? F[k][r] : null; if (h.ranks[k] >= r && (p === 'a' || p === 'b')) h.forks[k][r] = p; } }

  // things
  const seen = new Set(), G = isObj(h.gear) ? h.gear : {}, bag = Array.isArray(h.bag) ? h.bag : [], loose = []; h.gear = {};
  for (const s of SLOTS) { const [it] = fixItems([G[s]], seen); h.gear[s] = it && it.slot === s ? it : null; if (it && it.slot !== s) loose.push(it); }
  h.bag = [...loose, ...fixItems(bag, seen)]; h.bagMax = int(h.bagMax, BAG_MAX, 400, BAG_MAX);   // a bag that is too full keeps everything: nothing is thrown away
  h.potMax = int(h.potMax, POTIONS_MAX, 50, POTIONS_MAX); h.potions = int(h.potions, 0, h.potMax, 2);

  // the way down
  const D = isObj(h.deep) ? h.deep : {}; h.deep = { level: int(D.level, 1, 9999, 1), floor: int(D.floor, 1, FLOORS, 1) };
  h.way = [...new Set(['L1F1', ...(Array.isArray(h.way) ? h.way : []).filter((w) => typeof w === 'string' && new RegExp(`^L[1-9]\\d{0,3}F[1-${FLOORS}]$`).test(w))])];
  for (const w of h.way) { const [, l, f] = w.match(/^L(\d+)F(\d)$/).map(Number); if (depthOf(l, f) > depthOf(h.deep.level, h.deep.floor)) h.deep = { level: l, floor: f }; }
  const K = isObj(h.bosses) ? h.bosses : {}; h.bosses = {}; for (const k in BOSSES) if (K[k]) h.bosses[k] = int(K[k], 1, 1e9, 1);
  h.bounties = (Array.isArray(h.bounties) ? h.bounties : []).filter(isObj).slice(0, 30);
  return h;
}
const ELEMENTS_MAX = 5;
