// What falls out of things. Everyone rolls their own, on their own PC. No three.js, no DOM.
import { rollItem, FAMILIES } from '../data/items.js';
import { MONSTERS } from '../data/monsters.js';
import { CLASSES } from '../data/classes.js';
import { xpBase } from '../data/stats.js';
/** What each hero is at home with: half of all weapons that fall are one of these. */
export const FAVOURITES = { knight: ['sword', 'mace', 'axe', 'greatsword'], barbarian: ['greataxe', 'maul', 'axe', 'greatsword'], battlemage: ['staff', 'dagger', 'scythe'], pathfinder: ['bow', 'spear', 'dagger'], gravecaller: ['scythe', 'staff', 'dagger'] };
const R = Math.random, pick = (l) => l[Math.floor(R() * l.length)];
/** One item for this hero. */
export function rollFor(save, il, o = {}) {
  let slot = o.slot, fam = o.fam; if (!slot && R() < 0.27) slot = 'weapon'; if (slot === 'weapon' && !fam && R() < 0.55) fam = pick(FAVOURITES[save.cls]);
  let rar = o.rar; if (rar == null) { const l = 1 + (o.luck || 0) / 100, v = R(); rar = v < 0.012 * l ? 3 : v < 0.07 * l ? 2 : v < 0.38 * l ? 1 : 0; } if (o.min) rar = Math.max(rar, o.min);
  if (rar === 3 && fam) fam = undefined; return rollItem({ il: Math.max(1, il), rar, slot, fam, luck: o.luck });
}
/** What a monster leaves for me: {xp, gold, items, potion}. e: the die event. */
export function spoils(save, d, e, type) {
  const def = MONSTERS[type], champ = e.mods > 0, boss = def.role === 'boss', out = { xp: 0, gold: 0, items: [], potion: 0 }; if (e.gone || e.ally) return out;
  const diff = save.level - e.lvl; out.xp = def.xp * xpBase(e.lvl) * (champ ? 5 : 1) * (diff > 4 ? Math.max(0.1, 1 - (diff - 4) * 0.12) : 1) * (e.sum ? 0.25 : 1); if (e.sum && !champ) return out;
  const g = (4 + e.lvl * 1.6) * (0.7 + R() * 0.6) * d.gold, luck = d.luck, il = e.lvl;
  if (boss) { out.gold = g * 22; out.potion = 1; out.items.push(rollFor(save, il + 1, { luck, min: save.bosses[type] ? 2 : 3 })); for (let i = 0; i < 4; i++) out.items.push(rollFor(save, il + 1, { luck: luck + 60, min: i ? 1 : 2 })); return out; }
  if (def.loot) { out.gold = g * def.loot * 2; const n = type === 'robber' ? 3 : 2; for (let i = 0; i < n; i++) out.items.push(rollFor(save, il, { luck: luck + 60, min: 1 })); return out; }
  if (e.foe) { const k = e.foe[1]; out.gold = g * (8 + 4 * k); out.potion = 1; out.items.push(rollFor(save, il + k, { luck: luck + 60, min: R() < 0.12 * k ? 3 : 2 })); for (let i = 0; i < k; i++) out.items.push(rollFor(save, il + 1, { luck: luck + 60, min: 1 })); return out; }
  if (champ) { out.gold = g * 5; out.items.push(rollFor(save, il, { luck: luck + 40, min: 1 })); if (R() < 0.6) out.items.push(rollFor(save, il, { luck: luck + 40 })); if (R() < 0.35) out.potion = 1; return out; }
  const c = { fodder: [0.2, 0.04], normal: [0.28, 0.08], tough: [0.6, 0.34] }[def.role]; if (R() < c[0]) out.gold = g * (def.role === 'tough' ? 2.6 : 1); if (R() < c[1]) out.items.push(rollFor(save, il, { luck })); return out;
}
export function chestSpoils(save, d, kind, lvl) {
  const n = { wood: 1, iron: 2, gold: 3, sealed: 4 }[kind] || 1, out = { gold: (6 + lvl * 2) * (3 + n * 2) * (0.8 + R() * 0.4) * d.gold, items: [], potion: R() < 0.2 ? 1 : 0 };
  for (let i = 0; i < n; i++) out.items.push(rollFor(save, lvl, { luck: d.luck + n * 30, min: kind === 'sealed' ? (i < 2 ? 2 : 1) : kind === 'gold' && !i ? 2 : kind === 'wood' ? 0 : 1 })); return out;
}
/** Shops. il: how good the wares are. */
export function stockFor(npc, save, il) {
  if (npc === 'brannoc') return [...Array(3)].map(() => rollFor(save, il, { slot: 'weapon', rar: R() < 0.25 ? 2 : 1 })).concat(['helm', 'chest', 'gloves', 'boots', 'offhand'].map((slot) => rollFor(save, il, { slot, rar: R() < 0.55 ? 1 : R() < 0.5 ? 0 : 2 })));
  if (npc === 'ysolde') return ['ring', 'amulet', 'offhand'].map((slot) => rollFor(save, il, { slot, rar: R() < 0.7 ? 1 : 2 }));
  if (npc === 'trader') return [...Array(6)].map((_, i) => rollFor(save, il, { luck: 60, rar: R() < 0.06 ? 3 : i < 4 ? 2 : 1 }));
  if (npc === 'silas') return [...Array(4)].map(() => rollFor(save, il + 1, { rar: R() < 0.45 ? 2 : 1 })); return [];
}
const KINDS = [
  (r, lvl) => { const l = lvl < 10 ? ['walker', 'skitter', 'ghoul', 'archer'] : ['walker', 'ghoul', 'shade', 'husk', 'archer']; const t = pick(l), n = 15 + Math.floor(r() * 4) * 5; return { kind: 'kill', what: t, need: n, text: `Put ${n} ${plural(MONSTERS[t].name)} to rest`, mul: 1 }; },
  (r) => { const n = 60 + Math.floor(r() * 4) * 20; return { kind: 'any', need: n, text: `Clear out ${n} of the dead`, mul: 1.1 }; },
  (r) => { const n = 2 + Math.floor(r() * 3); return { kind: 'champ', need: n, text: `Bring down ${n} champions`, mul: 1.3 }; },
  (r) => { const n = 4 + Math.floor(r() * 4); return { kind: 'chest', need: n, text: `Open ${n} chests`, mul: 1 }; },
  (r) => { const n = 2 + Math.floor(r() * 2); return { kind: 'floor', need: n, text: `Go down ${n} new floors`, mul: 1.4 }; },
];
const plural = (n) => (n.endsWith('s') ? n : n + 's');
export function makeBounty(lvl, not = []) { let b; for (let i = 0; i < 9; i++) { b = pick(KINDS)(R, lvl); if (!not.includes(b.kind)) break; } const { mul, ...o } = b; return { ...o, have: 0, taken: false, reward: Math.round((60 + lvl * 34) * mul / 5) * 5 }; }
export const heroColor = (cls) => CLASSES[cls].color;
export const isTwoHanded = (it) => !!it && it.slot === 'weapon' && FAMILIES[it.fam].hands === 2;
