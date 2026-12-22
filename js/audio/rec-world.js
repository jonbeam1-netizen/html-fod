// Recorded versions of everything that is not a fight: steps, loot, doors, bottles, the forge, spells and the far-off noises of each place.
// Same rules as rec-fight.js. New names here: step_stone/dirt/wet/grate, effort (own hero, heavy blows), far_* (one lonely noise a long way off).
import { R as RF, RECLOOPS } from './rec-fight.js';
const R = (name, o, make) => RF(name, { set: ['world'], ...o }, make), F = ['fight', 'world'];

// ---- under your own feet: quiet, never two alike, a little of the gear moving along ----
const step = (name, make) => R('step_' + name, { n: 8, len: 0.36, lv: -35, group: 'step', gap: 0.13, max: 2, jit: 0.05, set: F }, (k) => { make(k); k.t('st_mail', { t: k.r(0, 0.03), g: 0.16, p: 0.9 }); k.t('cloth', { g: 0.14, d: 0.16, p: 1.2 }); });
step('stone', (k) => { k.t('st_stone', { g: 1, p: 0.92 }); k.t('body', { g: 0.14, d: 0.08, p: 1.5 }); });
step('dirt', (k) => { k.t('st_dirt', { g: 1, p: 0.95 }); k.t('st_stone', { g: 0.2, p: 0.7, lp: 1800 }); });
step('wet', (k) => { k.t('st_wet', { g: 0.9, p: 0.95 }); k.t('st_dirt', { g: 0.4, p: 0.8 }); });
step('grate', (k) => { k.t('st_grate', { g: 0.8, p: 0.85 }); k.t('st_stone', { g: 0.5 }); });
R('effort', { n: 6, len: 0.5, lv: -30, group: 'voice', gap: 1.1, max: 1, jit: 0.04 }, (k) => { k.t('effort', { g: 1, p: 0.93, hp: 140 }); });
R('oof', { n: 6, len: 0.5, lv: -27, group: 'voice', gap: 0.7, max: 1, jit: 0.04 }, (k) => { k.t('oof', { g: 1, p: 0.95, hp: 140 }); });

// ---- loot: the rarer, the longer and deeper it rings ----
R('coin', { n: 7, len: 0.5 }, (k) => { k.t('coins', { g: 1, p: 0.88, lp: 8500 }); k.old(0.15); });
R('pickup', { n: 5, len: 0.5 }, (k) => { k.t('leather', { g: 0.8 }); k.t('st_mail', { t: 0.05, g: 0.35, p: 0.8 }); });
R('pickup_rare', { n: 3, len: 1.9 }, (k) => { k.t('draw', { g: 0.6, p: 0.9 }); k.t('gem', { t: 0.05, g: 0.35 }); k.t('chime', { i: 1, t: 0.04, g: 0.9, p: 0.75, exact: true, d: 1.8 }); k.old(0.35); k.room(0.2, 1.4); });
R('pickup_legendary', { n: 1, len: 4.6, set: F }, (k) => { // a gong far below, a bell pair on a bare fifth, steel coming out of its sheath
  k.t('deep', { g: 0.8, p: 0.8 }); k.t('gong', { i: 0, g: 0.85, p: 0.8, exact: true }); k.t('draw', { t: 0.02, g: 0.5, p: 0.75 }); const n = (m, t, g) => k.t('chime', { i: 0, t, g, p: Math.pow(2, (m - 62.3) / 12), exact: true }); n(50, 0.1, 0.9); n(57, 0.48, 0.7); n(62, 0.9, 0.75); n(69, 1.35, 0.4); k.old(0.45); k.room(0.35, 2.4, 0.5); });
R('levelup', { n: 1, len: 3.8, set: F }, (k) => { k.t('boom', { g: 0.8, p: 0.8 }); k.t('boom', { t: 0.2, g: 1, p: 0.72 }); k.t('gong', { i: 1, t: 0.2, g: 0.5, exact: true }); k.t('chime', { i: 0, t: 0.24, g: 0.5, p: Math.pow(2, (57 - 62.3) / 12), exact: true }); k.old(1); k.room(0.25, 2, 0.45); });
R('equip', { n: 5, len: 0.6 }, (k) => { k.t('leather', { g: 0.7 }); k.t('draw', { t: 0.05, g: 0.22, p: 0.75, lp: 5500 }); k.t('latch', { t: 0.13, g: 0.4, d: 0.2 }); });
R('buy', { n: 4, len: 1.1 }, (k) => { k.t('purse', { g: 1, p: 0.88, lp: 8000 }); k.t('tap', { t: 0.02, g: 0.4, p: 0.7 }); });

// ---- doors, chests, old stone ----
R('chest', { n: 3, len: 1.7 }, (k) => { k.t('latch', { g: 0.9 }); k.t('creak', { t: 0.16, g: 0.75, d: 0.9, p: 0.85 }); k.t('lid', { t: 0.62, g: 0.8, p: 0.8 }); k.t('purse', { t: 0.72, g: 0.35, p: 0.9 }); k.old(0.2); k.room(0.15, 0.9); });
R('stairs', { n: 2, len: 2.4 }, (k) => { for (let i = 0; i < 5; i++) k.t('st_stone', { nth: i, t: 0.02 + i * 0.27, g: 1.5 * (1 - i * 0.16), p: 0.85 - i * 0.03, lp: 6000 - i * 900 }); k.t('gate', { t: 0.7, g: 0.4, p: 0.8, lp: 1600 }); k.old(0.5); k.room(0.4, 1.8); });
R('door_boss', { n: 1, len: 4, set: F }, (k) => { k.t('winch', { g: 0.55, p: 0.8 }); k.t('gate', { i: 1, t: 0.25, g: 1, exact: true }); k.t('gate', { i: 2, t: 0.7, g: 0.6, exact: true }); k.t('rubble', { t: 1.2, g: 0.5 }); k.t('deep', { t: 2.5, g: 1.4, p: 0.8 }); k.t('iron', { t: 2.52, g: 0.6, p: 0.5 }); k.old(0.6); k.room(0.45, 2.4); });
R('shrine', { n: 1, len: 3.6 }, (k) => { k.t('gong', { i: 1, g: 0.8, p: 0.9, exact: true }); k.t('force', { g: 0.4, p: 0.7 }); k.t('chime', { i: 0, t: 0.35, g: 0.6, p: Math.pow(2, (57 - 62.3) / 12), exact: true }); k.old(0.5); k.room(0.3, 2); });
R('waypoint', { n: 1, len: 2.8, set: F }, (k) => { k.t('gate', { i: 1, g: 0.6, p: 1.2, d: 1 }); k.t('boom', { t: 0.55, g: 0.8, p: 0.8 }); k.t('flame', { t: 0.55, g: 0.6, p: 0.7 }); k.t('chime', { i: 0, t: 0.6, g: 0.4, p: 0.55, exact: true }); k.old(0.5); k.room(0.3, 1.8); });
R('portal', { n: 2, len: 2.4, set: F }, (k) => { k.t('force', { g: 0.8, p: 0.6 }); k.t('air', { t: 0.4, g: 0.7, p: 0.35 }); k.t('hiss', { g: 0.3, p: 0.6, bell: 0.7 }); k.t('boom', { t: 0.5, g: 0.6, p: 0.8 }); k.old(0.9); k.room(0.3, 1.8); });

// ---- bottles, forge, windows ----
R('potion', { n: 4, len: 0.95 }, (k) => { k.t('cork', { g: 0.9 }); for (let i = 0; i < 3; i++) k.t('gulp', { nth: i, t: 0.16 + i * 0.17, g: 0.75, p: 0.9 - i * 0.05 }); k.t('vial', { t: 0.62, g: 0.35 }); k.old(0.25); });
R('anvil', { n: 3, len: 1.7 }, (k) => { k.t('hammer', { g: 1 }); k.t('hammer', { nth: 1, t: 0.26, g: 0.7, p: 1.04 }); k.t('ember', { g: 0.18, d: 0.8 }); k.old(0.45); });
R('click', { n: 5, len: 0.14 }, (k) => { k.t('tap', { g: 1 }); k.old(0.3); });
R('open', { n: 3, len: 0.6 }, (k) => { k.t('paper', { g: 0.8 }); k.t('leather', { g: 0.35 }); });
R('close', { n: 3, len: 0.5 }, (k) => { k.t('leather', { g: 0.6, p: 0.9 }); k.t('tap', { t: 0.09, g: 0.8, p: 0.7 }); });
R('deny', { n: 2 }, (k) => { k.t('lid', { g: 0.5, p: 0.8, d: 0.2 }); k.old(0.8); });
R('learn', { n: 1, len: 1.8 }, (k) => { k.t('paper', { g: 0.4 }); k.t('chime', { i: 1, t: 0.05, g: 0.7, p: 0.75, exact: true }); k.old(0.5); k.room(0.2, 1.2); });
R('bounty', { n: 1, len: 1 }, (k) => { k.t('paper', { g: 0.8 }); k.t('tap', { t: 0.18, g: 1, p: 0.7 }); k.old(0.5); });

// ---- power: fire, frost, and what has no name ----
R('staff', { n: 5, len: 0.8 }, (k) => { k.t('spark', { g: 0.5 }); k.t('flame', { g: 0.45, p: 1.2, d: 0.5 }); k.old(1); });
R('burn', { n: 4, len: 0.9 }, (k) => { k.t('flame', { g: 1, d: 0.8 }); k.t('ember', { t: 0.05, g: 0.5, d: 0.8 }); k.old(0.35); });
R('freeze', { n: 4, len: 1 }, (k) => { k.t('frost', { g: 1, d: 0.95 }); k.t('hiss', { g: 0.25, d: 0.5 }); k.old(0.6); });
R('poison', { n: 4, len: 0.9 }, (k) => { k.t('gulp', { g: 0.7, p: 0.7 }); k.t('hiss', { t: 0.03, g: 0.5, p: 0.7, d: 0.6 }); k.old(0.6); });
R('blink', { n: 4, set: F, len: 0.9 }, (k) => { k.t('air', { g: 0.8, p: 0.7 }); k.t('force', { g: 0.4, p: 1.3, d: 0.6 }); k.old(0.8); });
R('orb', { n: 3, set: F, len: 1.2 }, (k) => { k.t('force', { g: 0.6, p: 0.8, d: 1.1 }); k.t('spark', { g: 0.3 }); k.old(0.9); });
R('vent', { n: 2 }, (k) => { k.t('hiss', { g: 0.5, d: 0.72 }); k.t('flame', { t: 0.7, g: 1.1, p: 0.75 }); k.t('ember', { t: 0.75, g: 0.4 }); k.old(0.5); });

// ---- far away, now and then: the place is bigger than the room you are in ----
const far = (name, len, make, set = ['world']) => R('far_' + name, { n: 3, len, lv: -31, group: 'far', gap: 4, max: 1, jit: 0.06, set, like: 'crack' }, (k) => { make(k); k.room(0.6, 2, 0.3); });
far('stone', 2.6, (k) => { k.t('rubble', { g: 0.8, p: 0.7, lp: 1800 }); k.t('gate', { t: 0.2, g: 0.4, p: 0.6, lp: 700, d: 1.6 }); }, F);
far('wood', 2, (k) => { k.t('creak', { g: 1, p: 0.6, lp: 1500 }); k.t('lid', { t: 1.1, g: 0.6, p: 0.6, lp: 900 }); });
far('chain', 2.6, (k) => { k.t('winch', { g: 0.8, p: 0.6, lp: 1700 }); k.t('chain', { t: 0.7, g: 0.6, p: 0.7, lp: 2200 }); }, F);
far('hammer', 2.6, (k) => { for (let i = 0; i < 3; i++) k.t('hammer', { nth: i, t: i * 0.62, g: 0.8 - i * 0.12, p: 0.85, lp: 2400 }); });
far('ice', 2.4, (k) => { k.t('frost', { g: 1, p: 0.5, lp: 2600 }); k.t('deep', { t: 0.1, g: 0.4, p: 0.7, lp: 400 }); }, F);
far('door', 2.8, (k) => { k.t('gate', { i: 1, g: 0.8, p: 0.6, lp: 900 }); k.t('deep', { t: 1.9, g: 0.9, p: 0.7, lp: 500 }); }, F);

RECLOOPS.fire = { set: ['world'], make: (k) => { for (let i = 0; i < 4; i++) k.t('ember', { i, t: i * 1.2, g: 0.8, bell: 0.5, pow: 0.5 }); k.old(0.5); } };
RECLOOPS.storm = { set: ['fight'], make: (k) => { for (let i = 0; i < 9; i++) { k.t('air', { nth: i, t: i * 0.4 - 0.02 + (i ? 0 : 0.02), g: 0.9, p: i % 2 ? 0.55 : 0.65 }); if (i % 2) k.t('edge', { nth: i, t: i * 0.4, g: 0.25, p: 0.7, d: 0.35, bell: 0.5 }); } k.old(0.7); } };
