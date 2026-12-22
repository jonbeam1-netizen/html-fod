// Every monster: numbers and attacks. hp/dmg are shares of the level's base (see hpBase, dmgBase). Plain data.
// role: fodder (dies in ~2 hits), normal, tough, boss. weight 1 light .. 5 can't be pushed. r: body radius. turn: rad/s.
// attack: {id (also the animation name), kind: arc|circle|line|shot|lunge|summon|burst|special, wind (s), hit (s the strike pose holds), rec (s open after), cd, range, reach/half or r or len/width, dmg, push, big: a heavy blow that knocks a hero flat, low: jumping clears it}
// The warning is the body (docs/COMBAT.md): the weapon rises for the whole wind-up. beast: never stops to look when you run. lies: share that lies as a heap until you come close.
/** The challenge dials (tools/robot.js measures them). hp/dmg: how much is added on top by monster level 10 and kept from there on; boss: for the four bosses. */
export const TUNE = { hp: 1.6, dmg: 2.5, start: 1.5, hp0: 1.15, bossHp: 0.95, bossDmg: 0.68, pace: 0.045, crowd: 0.45 };
/** How quickly monsters act: 1 at the start, 0.62 (wind-up 1 s -> 0.62 s) from about level 14 on. What stands open after a miss stays a full second. */
export const paceOf = (level) => Math.max(0.62, 1 / (1 + TUNE.pace * (level - 1)));
const ramp = (m, a, b) => a + (b - a) * Math.min(1, (m - 1) / 9);
// Up to The Dread (monster level 30) both grow by a fixed share a level. Below that they follow what a hero in fitting gear can do and take:
// each floor a little harder than the last, without end, and never out of reach. (Blows to kill a hero: 8 at 30, 7 at 60, 6 at 100, 4.5 at 250.)
const DEEP = 30, past = (m) => Math.max(1, m / DEEP);
export const hpBase = (m) => { const a = Math.min(m, DEEP); return 22 * Math.pow(1.15, a - 1) * ramp(a, TUNE.hp0, TUNE.hp) * Math.pow(1.105, m - a) * Math.pow(past(m), 1.25); };
export const dmgBase = (m) => { const a = Math.min(m, DEEP), k = past(m); return 10 * Math.pow(1.09, a - 1) * ramp(a, TUNE.start, TUNE.dmg) * Math.pow(k, 1.8 + 0.12 * Math.log(k)); };
const arc = (id, o) => ({ id, kind: 'arc', wind: 1, hit: 0.2, rec: 0.55, cd: 0.6, range: 1.6, reach: 2.0, half: 1.3, dmg: 1, push: 0, ...o });
export const MONSTERS = {
  walker: { name: 'Bone Walker', theme: 'crypt', role: 'fodder', hp: 1, spd: 3.4, r: 0.45, h: 1.8, weight: 2, xp: 1, lies: 0.4, atk: [arc('slash')] },
  skitter: { beast: 1, name: 'Crypt Skitter', theme: 'crypt', role: 'fodder', hp: 0.45, spd: 5.2, r: 0.38, h: 0.6, weight: 1, xp: 0.5, atk: [arc('bite', { wind: 0.6, rec: 0.5, range: 1.1, reach: 1.4, dmg: 0.6 })] },
  ghoul: { beast: 1, name: 'Ghoul', theme: 'crypt', role: 'fodder', hp: 0.85, spd: 5.0, r: 0.45, h: 1.5, weight: 1, xp: 0.9, atk: [arc('claw', { wind: 0.7, rec: 0.45, cd: 0.5, dmg: 0.8 })] },
  archer: { name: 'Bone Archer', theme: 'crypt', role: 'normal', hp: 0.9, spd: 3.1, r: 0.42, h: 1.8, weight: 2, xp: 1.3, keep: 9, atk: [{ id: 'shoot', kind: 'shot', shot: 'arrow', wind: 1.0, hit: 0.15, rec: 0.6, cd: 2.4, range: 13, speed: 13, dmg: 0.9 }] },
  brute: { name: 'Grave Brute', theme: 'crypt', role: 'tough', hp: 6, spd: 2.7, r: 0.85, h: 2.7, weight: 4, xp: 6, atk: [arc('sweep', { wind: 1.15, rec: 0.9, range: 2.4, reach: 3.2, half: 1.2, dmg: 1.6, push: 2.5 }), { id: 'slam', kind: 'circle', wind: 1.35, hit: 0.25, rec: 1.1, cd: 5, range: 3.2, ahead: 2.2, r: 2.7, dmg: 2.4, push: 4, big: 1, low: 1 }] },
  raiser: { name: 'Corpse Raiser', theme: 'crypt', role: 'tough', hp: 2.6, spd: 2.6, r: 0.5, h: 2.1, weight: 3, xp: 4, keep: 9, atk: [{ id: 'cast', kind: 'shot', shot: 'skull', n: 3, spread: 0.35, wind: 1.0, hit: 0.2, rec: 0.7, cd: 2.8, range: 13, speed: 9, dmg: 0.9 }, { id: 'raise', kind: 'summon', what: 'walker', n: 3, wind: 1.4, hit: 0.3, rec: 0.8, cd: 9, range: 16 }] },
  imp: { beast: 1, name: 'Cinder Imp', theme: 'hell', role: 'fodder', hp: 0.7, spd: 4.4, r: 0.38, h: 1.1, weight: 1, xp: 1, keep: 6, atk: [{ id: 'throw', kind: 'shot', shot: 'cinder', wind: 0.8, hit: 0.15, rec: 0.5, cd: 2.2, range: 9, speed: 11, dmg: 0.8, el: 'fire' }] },
  hound: { beast: 1, name: 'Cinder Hound', theme: 'hell', role: 'normal', hp: 1.2, spd: 5.6, r: 0.55, h: 1.1, weight: 2, xp: 1.5, atk: [arc('bite', { wind: 0.6, range: 1.6, reach: 2 }), { id: 'lunge', kind: 'lunge', wind: 0.8, hit: 0.35, rec: 0.7, cd: 4, range: 7, min: 3, len: 7, width: 1.3, dmg: 1.2, push: 1.5, el: 'fire' }] },
  pitguard: { name: 'Pit Guard', theme: 'hell', role: 'tough', hp: 5.5, spd: 3.1, r: 0.75, h: 2.6, weight: 4, xp: 6, atk: [{ id: 'thrust', kind: 'line', wind: 1.0, hit: 0.2, rec: 0.8, cd: 2.2, range: 4, len: 5, width: 1.4, dmg: 1.6, push: 2 }, arc('sweep', { wind: 1.15, rec: 0.9, range: 2.6, reach: 3.6, half: 1.5, dmg: 1.5, push: 3, cd: 3.5 })] },
  shade: { name: 'Shade', theme: 'abyss', role: 'fodder', hp: 0.9, spd: 4.4, r: 0.42, h: 1.8, weight: 1, xp: 1.1, blink: 1, atk: [arc('claw', { wind: 0.8, dmg: 0.95 })] },
  wisp: { name: 'Void Wisp', theme: 'abyss', role: 'normal', hp: 0.8, spd: 3.4, r: 0.4, h: 1.6, weight: 1, xp: 1.3, keep: 8, atk: [{ id: 'pulse', kind: 'shot', shot: 'void', n: 5, ring: 1, wind: 1.0, hit: 0.2, rec: 0.7, cd: 3, range: 11, speed: 6.5, dmg: 0.8, el: 'void' }] },
  sentinel: { name: 'Hollow Sentinel', theme: 'abyss', role: 'tough', hp: 6, spd: 2.8, r: 0.75, h: 2.6, weight: 4, xp: 6, shield: 1, atk: [arc('sweep', { wind: 1.1, rec: 1, range: 2.5, reach: 3.3, half: 1.3, dmg: 1.6, push: 2.5 }), { id: 'slam', kind: 'line', wind: 1.35, hit: 0.25, rec: 1.1, cd: 5, range: 7, len: 9, width: 1.8, dmg: 2, push: 2, el: 'void', big: 1, low: 1 }] },
  husk: { beast: 1, name: 'Spore Husk', theme: 'blight', role: 'fodder', hp: 0.8, spd: 4.6, r: 0.5, h: 1.5, weight: 2, xp: 1.1, atk: [{ id: 'swell', kind: 'burst', wind: 1.0, hit: 0.1, rec: 0, cd: 1, range: 1.8, r: 2.6, dmg: 1.7, push: 2, el: 'venom', big: 1 }] },
  crawler: { beast: 1, name: 'Blight Crawler', theme: 'blight', role: 'normal', hp: 1.3, spd: 4.4, r: 0.6, h: 1.0, weight: 2, xp: 1.5, atk: [arc('bite', { wind: 0.7, range: 1.6, reach: 2 }), { id: 'spit', kind: 'shot', shot: 'spit', wind: 0.85, hit: 0.15, rec: 0.5, cd: 3.5, range: 9, min: 3, speed: 11, dmg: 0.8, el: 'venom' }] },
  hulk: { name: 'Rot Hulk', theme: 'blight', role: 'tough', hp: 7.5, spd: 2.4, r: 0.95, h: 2.9, weight: 5, xp: 7, atk: [{ id: 'slam', kind: 'circle', wind: 1.3, hit: 0.25, rec: 1, cd: 2.6, range: 3, ahead: 2, r: 2.9, dmg: 2, push: 3.5, big: 1, low: 1 }, { id: 'hurl', kind: 'special', wind: 1.2, hit: 0.2, rec: 0.8, cd: 6, range: 12, min: 5, dmg: 1.4, el: 'venom' }] },
  mimic: { beast: 1, name: 'Mimic', theme: 'any', role: 'tough', hp: 5, spd: 4.4, r: 0.7, h: 1.2, weight: 3, xp: 8, loot: 3, atk: [arc('bite', { wind: 0.8, range: 1.9, reach: 2.5, half: 1, dmg: 1.7, push: 1 })] },
  robber: { name: 'Grave Robber', theme: 'any', role: 'normal', hp: 4.5, spd: 5.4, r: 0.45, h: 1.4, weight: 2, xp: 5, loot: 4, flees: 1, atk: [] },
  // Bosses: attacks are run by sim/bosses.js; ids listed here are the animation names.
  malgroth: { name: 'Malgroth, the Pit Lord', theme: 'hell', role: 'boss', hp: 125, spd: 3.2, r: 1.8, h: 5.2, weight: 9, xp: 90, loot: 9, anims: ['cleave', 'slam', 'charge', 'breath', 'roar', 'throw'] },
  hollowking: { name: 'The Hollow King', theme: 'abyss', role: 'boss', hp: 190, spd: 3.8, r: 1.3, h: 4.2, weight: 9, xp: 110, loot: 9, anims: ['cleave', 'thrust', 'cast', 'vanish', 'roar', 'spin'] },
  blightelder: { name: 'The Blight Elder', theme: 'blight', role: 'boss', hp: 215, spd: 2.2, r: 2.0, h: 5.6, weight: 9, xp: 130, loot: 9, anims: ['slam', 'sweep', 'spit', 'roots', 'roar', 'summon'] },
  dread: { name: 'The Dread', theme: 'dread', role: 'boss', hp: 290, spd: 3.4, r: 1.8, h: 6, weight: 9, xp: 300, loot: 14, anims: ['claw', 'slam', 'cast', 'scream', 'spin', 'vanish', 'roar'] },
};
export const MONSTER_IDS = Object.keys(MONSTERS); // the order is the network number: only ever add at the end
// Gravecaller's own dead (they fight for you). Drawn with the same models, tinted.
export const ALLIES = { skeleton: { model: 'walker', hp: 5, dmg: 1, spd: 6, r: 0.42 }, bowdead: { model: 'archer', hp: 3.5, dmg: 1, spd: 5.4, r: 0.42 }, giant: { model: 'brute', hp: 20, dmg: 3, spd: 4.8, r: 0.8 } };
// Who lives where, by weight. tough ones come as one per pack.
export const ROSTER = {
  crypt: { fodder: [['walker', 5], ['skitter', 3], ['ghoul', 3]], normal: [['archer', 3]], tough: [['brute', 3], ['raiser', 2]] },
  hell: { fodder: [['imp', 4], ['walker', 2], ['ghoul', 2]], normal: [['hound', 4]], tough: [['pitguard', 4], ['raiser', 1]] },
  abyss: { fodder: [['shade', 5], ['walker', 1], ['skitter', 2]], normal: [['wisp', 3], ['archer', 1]], tough: [['sentinel', 4], ['raiser', 1]] },
  blight: { fodder: [['husk', 3], ['skitter', 3], ['ghoul', 3]], normal: [['crawler', 4]], tough: [['hulk', 4], ['brute', 1]] },
  dread: { fodder: [['shade', 3], ['ghoul', 3], ['imp', 2], ['husk', 1]], normal: [['hound', 2], ['wisp', 2], ['crawler', 2]], tough: [['pitguard', 2], ['sentinel', 2], ['hulk', 2]] },
};
// Champions: a tough or normal monster with a name and one or more of these.
export const ELITE_MODS = {
  swift: { name: 'Swift', color: '#ffe05a', text: 'Fast' }, burning: { name: 'Burning', color: '#ff7a2a', text: 'Leaves fire' }, frozen: { name: 'Frozen', color: '#7fd4ff', text: 'Bursts of ice' },
  stone: { name: 'Stoneskin', color: '#b0a890', text: 'Hard to hurt' }, thirsty: { name: 'Thirsty', color: '#e04a5a', text: 'Heals by hurting' }, splitting: { name: 'Splitting', color: '#9be04a', text: 'Breaks into more' }, dreadful: { name: 'Dreadful', color: '#b48aff', text: 'Calls help' },
};
export const CHAMPION_NAMES = [['Gorm', 'Vask', 'Yrsa', 'Old Tam', 'Mordrek', 'Hesk', 'Brenna', 'Ulgar', 'Sister Wen', 'Karrow'], ['the Unburied', 'Rib-Taker', 'the Patient', 'Lantern-Eater', 'the Twice Dead', 'Bell-Ringer', 'the Hungry', 'Nail-Biter', 'of the Long Stair', 'the Cold Guest']];
