// Items: weapon families, armour, bonuses, legendaries, and how they are rolled. No DOM, no three.js.
import { makeRng, clamp, short } from '../core/util.js';
import { wordOf } from '../view/gear/forms-worn.js'; // the word for a piece fits how it looks (that file imports nothing)
export const RARITY = [{ name: 'Common', color: '#d8d4cc' }, { name: 'Magic', color: '#6fa8ff' }, { name: 'Rare', color: '#ffd94a' }, { name: 'Legendary', color: '#ff8c2e' }];
export const SLOTS = ['weapon', 'offhand', 'helm', 'chest', 'gloves', 'boots', 'ring', 'amulet'];
export const SLOT_NAMES = { weapon: 'Weapon', offhand: 'Off hand', helm: 'Helm', chest: 'Armor', gloves: 'Gloves', boots: 'Boots', ring: 'Ring', amulet: 'Amulet' };
// kind: melee arc / thrust line / arrow / bolt. t: whole swing seconds, hitAt: share of it when the blow lands, reach m, half: half arc in radians, dmg: share of weapon power per hit,
// stop: freeze on hit (s), push m, stag: stagger strength, targets: how many one swing can cut, held: what the held swing does, cost: its mana. hands 2 hides the off hand.
export const FAMILIES = {
  sword: { name: 'Sword', hands: 1, kind: 'arc', style: 'one', held: 'lunge', cost: 35, t: 0.6, hitAt: 0.46, reach: 2.5, half: 1.05, targets: 2, dmg: 1.0, stop: 0.03, push: 0.5, stag: 1, text: 'Clean cuts. Hold: a lunge through the crowd' },
  axe: { name: 'Axe', hands: 1, kind: 'arc', style: 'one', held: 'chop', cost: 15, t: 0.66, hitAt: 0.47, reach: 2.4, half: 0.95, targets: 2, dmg: 1.18, stop: 0.04, push: 0.5, stag: 1.3, text: 'Bites deep. Hold: a great chop' },
  mace: { name: 'Mace', hands: 1, kind: 'arc', style: 'one', held: 'chop', cost: 15, t: 0.7, hitAt: 0.48, reach: 2.3, half: 0.9, targets: 2, dmg: 1.2, stop: 0.05, push: 0.8, stag: 2.2, text: 'Staggers what it hits. Hold: a crushing blow' },
  dagger: { name: 'Dagger', hands: 1, kind: 'arc', style: 'dagger', held: 'lunge', cost: 35, t: 0.44, hitAt: 0.42, reach: 2.0, half: 0.8, targets: 1, dmg: 0.86, stop: 0.015, push: 0.3, stag: 0.6, crit: 10, text: 'Quick, crits often. Hold: a lunge' },
  spear: { name: 'Spear', hands: 2, kind: 'line', style: 'spear', held: 'lunge', cost: 35, t: 0.66, hitAt: 0.44, reach: 3.7, width: 1.0, targets: 3, dmg: 1.12, stop: 0.03, push: 0.5, stag: 1, text: 'Long reach, three in a line. Hold: a running thrust' },
  greatsword: { name: 'Greatsword', hands: 2, kind: 'arc', style: 'two', held: 'sweep', cost: 15, t: 0.84, hitAt: 0.48, reach: 3.1, half: 1.45, targets: 4, dmg: 1.42, stop: 0.05, push: 0.8, stag: 1.8, text: 'Wide cuts. Hold: a sweep all round' },
  greataxe: { name: 'Great Axe', hands: 2, kind: 'arc', style: 'two', held: 'sweep', cost: 15, t: 0.9, hitAt: 0.5, reach: 3.0, half: 1.3, targets: 4, dmg: 1.58, stop: 0.055, push: 0.8, stag: 2, text: 'Heavy chops. Hold: a sweep all round' },
  maul: { name: 'Maul', hands: 2, kind: 'arc', style: 'two', held: 'slam', cost: 15, t: 1.0, hitAt: 0.52, reach: 2.9, half: 1.1, targets: 4, dmg: 1.9, stop: 0.07, push: 1.2, stag: 3.2, text: 'Slow, everything flies. Hold: slam the ground' },
  bow: { name: 'Bow', hands: 2, kind: 'arrow', style: 'bow', held: 'bow', cost: 15, t: 0.62, hitAt: 0.5, range: 19, speed: 30, dmg: 1.0, stop: 0, push: 0.35, stag: 0.8, pierce: 0, text: 'Shoots far. Hold: an arrow through everything' },
  staff: { name: 'Staff', hands: 2, kind: 'bolt', style: 'staff', held: 'staff', cost: 15, t: 0.62, hitAt: 0.46, range: 15, speed: 19, dmg: 0.92, splash: 1.3, stop: 0, push: 0.3, stag: 0.8, text: 'Bolts that burst. Hold: one great slow bolt' },
  scythe: { name: 'Scythe', hands: 2, kind: 'arc', style: 'two', held: 'sweep', cost: 15, t: 0.8, hitAt: 0.48, reach: 3.1, half: 1.35, targets: 4, dmg: 1.24, stop: 0.04, push: -0.4, stag: 1.2, text: 'Long sweeps that pull in. Hold: a sweep all round' },
};
export const FAMILY_IDS = Object.keys(FAMILIES);
export const OFFHANDS = { shield: { name: 'Shield', armor: 1.4 }, tome: { name: 'Tome', armor: 0.3 }, lantern: { name: 'Lantern', armor: 0.5 } };
const ARM = { helm: 0.8, chest: 1.5, gloves: 0.5, boots: 0.6 };
/** Weapon power and armour for an item level. */
export const weaponPower = (il) => 10 * Math.pow(1.105, il - 1);
export const armorPower = (il) => 6 * Math.pow(1.095, il - 1);
/** Bonuses. roll(il) gives the size; pct: shown with %. on: slots it may sit on. */
const all = SLOTS, W = ['weapon'], J = ['ring', 'amulet', 'offhand'], A = ['helm', 'chest', 'gloves', 'boots', 'offhand'];
export const AFFIXES = {
  dmg: { t: '+{v}% damage', pct: 1, on: [...W, 'gloves', 'ring', 'amulet'], r: [6, 14], pre: 'Cruel' },
  basic: { t: '+{v}% basic attack damage', pct: 1, on: [...W, 'gloves'], r: [8, 18], pre: 'Keen' },
  move: { t: '+{v}% move damage', pct: 1, on: ['weapon', 'offhand', 'helm', 'amulet'], r: [8, 18], pre: 'Runed' },
  elem: { t: '+{v}% element damage', pct: 1, on: [...W, ...J], r: [10, 24], pre: 'Smouldering' },
  speed: { t: '+{v}% attack speed', pct: 1, on: [...W, 'gloves', 'ring'], r: [4, 10], pre: 'Quick' },
  crit: { t: '+{v}% critical chance', pct: 1, on: [...W, 'gloves', 'ring', 'amulet'], r: [2, 6], pre: 'Sharp' },
  critd: { t: '+{v}% critical damage', pct: 1, on: [...W, 'ring', 'amulet'], r: [12, 30], pre: 'Vicious' },
  life: { t: '+{v} life', on: [...A, 'ring', 'amulet'], grow: 8, pre: 'Stout' },
  lifep: { t: '+{v}% life', pct: 1, on: ['chest', 'helm', 'amulet'], r: [4, 9], pre: 'Hale' },
  regen: { t: '+{v} life a second', on: ['chest', 'ring', 'boots'], grow: 0.5, pre: 'Mending' },
  mana: { t: '+{v} mana', on: ['helm', ...J], r: [8, 20], pre: 'Deep' },
  mregen: { t: '+{v}% mana refill', pct: 1, on: ['helm', ...J], r: [10, 25], pre: 'Clear' },
  armor: { t: '+{v}% armor', pct: 1, on: A, r: [10, 25], pre: 'Riveted' },
  leech: { t: 'Hits heal {v}% of the harm done', pct: 1, on: ['weapon', 'ring'], r: [1, 2.5], dec: 1, pre: 'Thirsty' },
  cd: { t: 'Signature ready {v}% sooner', pct: 1, on: ['helm', 'offhand', 'amulet'], r: [4, 9], pre: 'Restless' },
  ms: { t: '+{v}% running speed', pct: 1, on: ['boots'], r: [4, 10], pre: 'Fleet' },
  gold: { t: '+{v}% gold found', pct: 1, on: ['gloves', 'boots', 'ring', 'amulet'], r: [10, 30], pre: 'Greedy' },
  luck: { t: '+{v}% better finds', pct: 1, on: ['helm', 'ring', 'amulet'], r: [6, 16], pre: 'Lucky' },
  might: { t: '+{v} Might', on: all, stat: 1, pre: 'Strong' }, finesse: { t: '+{v} Finesse', on: all, stat: 1, pre: 'Nimble' }, grit: { t: '+{v} Grit', on: all, stat: 1, pre: 'Hardy' }, focus: { t: '+{v} Focus', on: all, stat: 1, pre: 'Wise' }, nerve: { t: '+{v} Nerve', on: all, stat: 1, pre: 'Fearless' },
};
// Legendaries: one unique rule each. rule ids are read by the hero code. fam: weapon family or off hand kind or null.
export const LEGENDARIES = {
  gravebell: { name: 'Gravebell', slot: 'weapon', fam: 'maul', rule: 'Every third blow that lands rings out: a shockwave all round you.' },
  widowsong: { name: 'Widowsong', slot: 'weapon', fam: 'bow', rule: 'Arrows split in two when they first hit.' },
  emberwake: { name: 'Emberwake', slot: 'weapon', fam: 'sword', rule: 'Critical hits burst into flame.' },
  coldhand: { name: 'The Cold Hand', slot: 'weapon', fam: 'dagger', rule: 'Hitting from behind freezes.' },
  hollowbranch: { name: 'Hollow Branch', slot: 'weapon', fam: 'staff', rule: 'Every bolt becomes three smaller ones.' },
  lastharvest: { name: 'Last Harvest', slot: 'weapon', fam: 'scythe', rule: 'Kills sometimes raise a skeleton to fight for you.' },
  redtithe: { name: 'Red Tithe', slot: 'weapon', fam: 'greataxe', rule: 'The more hurt you are, the harder you hit (up to double).' },
  oathkeeper: { name: 'Oathkeeper', slot: 'weapon', fam: 'greatsword', rule: 'Every third swing sends a blade of light flying.' },
  longnight: { name: 'Long Night', slot: 'weapon', fam: 'spear', rule: 'Each thrust reaches twice as far when you stand still.' },
  headsman: { name: 'The Headsman', slot: 'weapon', fam: 'axe', rule: 'Plain swings finish off monsters below a fifth of their life. Not bosses.' },
  thunderhead: { name: 'Thunderhead', slot: 'weapon', fam: 'mace', rule: 'Every fourth swing that lands sends lightning through up to four monsters.' },
  bookofdebts: { name: 'Book of Debts', slot: 'offhand', fam: 'tome', rule: 'Every fourth move costs no mana.' },
  mournwall: { name: 'Mournwall', slot: 'offhand', fam: 'shield', rule: 'Every 8 seconds, one blow does nothing to you.' },
  lampofnames: { name: 'Lamp of Names', slot: 'offhand', fam: 'lantern', rule: 'Three small flames circle you and burn what they touch.' },
  crownofash: { name: 'Crown of Ash', slot: 'helm', rule: 'Your signature move is ready 35% sooner.' },
  heartcage: { name: 'Heartcage', slot: 'chest', rule: 'Once a minute, a deadly blow leaves you at 1 life instead.' },
  thiefshands: { name: "Thief's Hands", slot: 'gloves', rule: 'Kills sometimes drop a pile of gold.' },
  ghoststeps: { name: 'Ghoststeps', slot: 'boots', rule: 'You can dash once more before resting.' },
  dreadseal: { name: 'Dread Seal', slot: 'ring', rule: 'Moves cost only a third of their mana while you are below a third of your life.' },
  wolfmoon: { name: 'Wolfmoon', slot: 'amulet', rule: 'Ten kills in a row make you 30% faster and stronger for 6 seconds.' },
};
const TIERS = ['Worn', 'Plain', 'Sturdy', 'Fine', 'Grim', 'Royal', 'Dread'];
/** Past the ending every six item levels are one more descent: 1, 2, 3 ... without end. The looks (js/view/gear.js) and the names follow it. */
export const descentOf = (il) => (il < 34 ? 0 : Math.floor((il - 34) / 6) + 1);
const DEEP = ['Nameless', 'Sunless', 'Bottomless', 'Unburied', 'Godless', 'Starved', 'Thrice-Cursed', 'Weeping', 'Unmade', 'Last'];
const roman = (n) => { let o = ''; for (const [v, t] of [[100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { o += t; n -= v; } return o; };
export const legName = (leg, il) => LEGENDARIES[leg].name + (descentOf(il) ? ' ' + roman(descentOf(il) + 1) : '');
const ARMOR_NAMES = { helm: ['Cap', 'Helm', 'Visor'], chest: ['Jerkin', 'Mail', 'Plate'], gloves: ['Wraps', 'Gloves', 'Gauntlets'], boots: ['Shoes', 'Boots', 'Greaves'], ring: ['Ring', 'Band', 'Signet'], amulet: ['Charm', 'Amulet', 'Pendant'] };
const R1 = ['Grave', 'Raven', 'Bone', 'Ember', 'Grief', 'Iron', 'Night', 'Storm', 'Blood', 'Hollow', 'Wolf', 'Ash'], R2 = { weapon: ['Bite', 'Song', 'Edge', 'Call', 'Fang', 'Oath'], offhand: ['Ward', 'Guard', 'Light'], helm: ['Brow', 'Crown', 'Gaze'], chest: ['Shell', 'Hide', 'Mantle'], gloves: ['Grip', 'Grasp', 'Clutch'], boots: ['Tread', 'Stride', 'March'], ring: ['Loop', 'Circle', 'Knot'], amulet: ['Heart', 'Tear', 'Eye'] };
let uidN = 0; export const newUid = () => Date.now().toString(36) + '-' + (uidN++).toString(36) + Math.floor(Math.random() * 1296).toString(36);
export const tierOf = (il) => clamp(Math.floor((il - 1) / 6), 0, 6);
const rollAffix = (r, k, il) => { const a = AFFIXES[k]; let v; if (a.stat) v = Math.max(1, Math.round((1 + il * 0.22) * r.range(0.7, 1.3))); else if (a.grow) v = a.grow * (1 + il * 0.32) * r.range(0.75, 1.25); else v = r.range(a.r[0], a.r[1]) * (1 + Math.min(il, 60) * 0.012); return { k, v: a.dec || (a.grow && a.grow < 1) ? Math.round(v * 10) / 10 : Math.round(v) }; };
/** Roll one item. opt: {il, rar, slot, fam, luck (0..), leg, rng}. */
export function rollItem(opt = {}) {
  const r = opt.rng || makeRng((Math.random() * 4294967296) >>> 0), il = Math.max(1, Math.round(opt.il || 1)), luck = 1 + (opt.luck || 0) / 100;
  let rar = opt.rar; if (rar == null) { const v = r(); rar = v < 0.012 * luck ? 3 : v < 0.07 * luck ? 2 : v < 0.38 * luck ? 1 : 0; }
  let leg = null; if (rar === 3) { const fit = Object.keys(LEGENDARIES).filter((k) => !opt.slot || LEGENDARIES[k].slot === opt.slot), c = fit.filter((k) => !opt.fam || LEGENDARIES[k].fam === opt.fam); leg = opt.leg || r.pick(c.length ? c : fit); }
  const L = leg && LEGENDARIES[leg], slot = L ? L.slot : opt.slot || r.weighted([['weapon', 26], ['offhand', 9], ['helm', 12], ['chest', 13], ['gloves', 12], ['boots', 12], ['ring', 9], ['amulet', 7]]);
  const fam = L ? L.fam || null : slot === 'weapon' ? opt.fam || r.pick(FAMILY_IDS) : slot === 'offhand' ? opt.fam || r.weighted([['shield', 5], ['tome', 3], ['lantern', 2]]) : null;
  const it = { uid: newUid(), slot, fam, rar, il, leg, up: 0, aff: [], q: Math.round(r.range(90, 112)), isNew: true };
  const pool = Object.keys(AFFIXES).filter((k) => AFFIXES[k].on.includes(slot)); r.shuffle(pool);
  const n = [0, r.int(1, 2), r.int(3, 4), 4][rar]; for (let i = 0; i < n; i++) it.aff.push(rollAffix(r, pool[i], il));
  const base = slot === 'weapon' ? FAMILIES[fam].name : slot === 'offhand' ? OFFHANDS[fam].name : wordOf(it) || ARMOR_NAMES[slot][Math.min(2, Math.floor(tierOf(il) / 2.4))];
  const deep = descentOf(il); it.name = L ? legName(leg, il) : rar === 2 ? r.pick(R1) + ' ' + r.pick(R2[slot]) : (rar === 1 ? AFFIXES[it.aff[0].k].pre : deep ? DEEP[(deep - 1) % DEEP.length] : TIERS[tierOf(il)]) + ' ' + base; it.base = base;
  return it;
}
const upMul = (it) => 1 + it.up * 0.06, rarMul = (it) => [1, 1.05, 1.12, 1.22][it.rar];
export const itemDamage = (it) => (it.slot === 'weapon' ? weaponPower(it.il) * it.q / 100 * upMul(it) * rarMul(it) : 0);
export const itemArmor = (it) => { const s = it.slot === 'offhand' ? OFFHANDS[it.fam].armor : ARM[it.slot]; return s ? armorPower(it.il) * s * it.q / 100 * upMul(it) * rarMul(it) : 0; };
export const itemValue = (it) => Math.round((6 + it.il * 3.2) * [1, 2.6, 6, 18][it.rar] * (1 + it.up * 0.4));
export const buyPrice = (it) => itemValue(it) * 5;
export const upgradeCost = (it) => Math.round((25 + it.il * 14) * [1, 1.5, 2.2, 3.5][it.rar] * Math.pow(1.7, it.up)); export const UP_MAX = 5;
/** Words for a tooltip: {title, color, sub, big, lines:[...], rule, value}. */
export function describeItem(it) {
  const f = it.slot === 'weapon' ? FAMILIES[it.fam] : null;
  return { title: it.name + (it.up ? ' +' + it.up : ''), color: RARITY[it.rar].color, sub: `${RARITY[it.rar].name} ${it.base || SLOT_NAMES[it.slot]} · level ${it.il}${descentOf(it.il) ? ' · descent ' + roman(descentOf(it.il)) : ''}`, big: f ? `${short(itemDamage(it) * f.dmg)} damage` : itemArmor(it) ? `${short(itemArmor(it))} armor` : '', hint: f ? `${f.text}. ${(1 / f.t).toFixed(1)} swings a second${f.hands === 2 ? '. Two hands' : ''}` : '', lines: it.aff.map((a) => AFFIXES[a.k].t.replace('{v}', a.v >= 1e4 ? short(a.v) : a.v)), rule: it.leg ? LEGENDARIES[it.leg].rule : '', value: itemValue(it) };
}
