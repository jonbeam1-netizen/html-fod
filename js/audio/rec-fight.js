// Recorded versions of the fight sounds: real takes (k.t, from samples.js) with the made-in-code sound (k.old) as glue, weight or shine.
// Same names as in sfx-fight.js, so the game asks for the same things; a version here takes over once its set has arrived. New names have a stand-in in mixer.js ALIAS.
// lv, gap, max... are taken from the made-in-code sound unless given here. set: which takes it needs.
export const REC = {}, RECLOOPS = {}, R = (name, o, make) => { REC[name] = { set: ['fight'], ...o, make }; };
// Loudness of each made-in-code recipe before levelling (measured with check.raw), so that k.old(1) is as loud as k.t(..., {g: 1})
const RAW = { swing_light: -13, swing_mid: -12, swing_heavy: -9, bow: -19, staff: -13, hit_flesh: -13, hit_bone: -9, hit_metal: -8, hit_stone: -10, hit_rot: -13, weight: -10, hit_wood: -9, hit_spirit: -16, crit: -8, kill_bone: -11, kill_flesh: -12, kill_spirit: -14, block: -7, hurt: -10, down: -6, revive: -6, parry: -5, shove: -13, floored: -10, charged: -15, lunge: -9, jump: -15, land: -14, dash: -13, leap: -12, crash: -8, slam: -5, quake: -5, rush: -9, whirl: -13, rage: -9, orb: -4, explode: 0, nova: -7, freeze: -17, shatter: -12, blink: -11, meteor: 0, trap: -12, brambles: -5, arrowrain: -16, raise: -11, corpse: -7, bonewall: -8, tide: -8, bladerain: -13, thunder: -4, zap: -13, burn: -11, poison: -16, guard: -9,
  m_growl_small: -13, m_growl_big: -9, m_rattle: -18, m_hiss: -14, m_shoot: -18, m_windup_big: -6, m_slam: -8, m_swell: -4, windup_bone: -16, windup_flesh: -11, windup_iron: -22, windup_void: -10, windup_rot: -19, swingbreak: -10, getup: -13, boss_roar_malgroth: -5, boss_roar_hollowking: -8, boss_roar_blightelder: -3, boss_roar_dread: -5, boss_hit: -8, boss_die: -3, chest: -11, barrel: -11, pot: -15, spikes: -12, vent: -4, scythe: -9, crack: -8, shrine: -6, waypoint: -8, portal: -4, stairs: -17, door_boss: -5, coin: -16, pickup: -15, pickup_rare: -10, pickup_legendary: -3, levelup: -3, equip: -15, potion: -13, click: -21, open: -15, close: -14, deny: -11, buy: -17, anvil: -7, bounty: -9, learn: -13, toast: -10 };
export const rawOf = (name) => RAW[name] ?? -10;

// ---- swings: air and cloth, a hint of steel ----
R('swing_light', { n: 6 }, (k) => { k.t('air', { t: 0.13, g: 1, p: 1.15 }); k.t('edge', { t: 0.08, g: 0.3, p: 1.1, d: 0.22, bell: 0.45 }); k.t('cloth', { g: 0.22, d: 0.2 }); k.old(0.5); });
R('swing_mid', { n: 6 }, (k) => { k.t('air', { t: 0.17, g: 1, p: 0.85 }); k.t('air', { t: 0.13, g: 0.5, p: 0.6, nth: 3 }); k.t('edge', { t: 0.1, g: 0.4, p: 0.85, d: 0.3, bell: 0.45 }); k.t('cloth', { g: 0.35, d: 0.25 }); k.old(1); });
R('swing_heavy', { n: 6 }, (k) => { k.t('cloth', { g: 0.5, p: 0.85, d: 0.4 }); k.t('air', { t: 0.27, g: 1, p: 0.6 }); k.t('air', { t: 0.2, g: 0.7, p: 0.42, nth: 4 }); k.t('edge', { t: 0.18, g: 0.2, p: 0.62, d: 0.4, bell: 0.5 }); k.t('chain', { t: 0.02, g: 0.12, d: 0.3 }); k.old(1); });
R('bow', { n: 6 }, (k) => { k.t('arrow', { g: 0.7, p: 1.25, hp: 200 }); k.t('air', { t: 0.02, g: 0.5, p: 1.5 }); k.old(1); });

// ---- blows: what the blade meets (bright, first), the body behind it (middle), weight (low, only as much as the blow has) ----
R('hit_flesh', { n: 7 }, (k) => { k.t('slice', { g: 0.6 }); k.t('wet', { t: 0.006, g: 0.75 }); k.t('meat', { g: 1 }); k.t('boom', { g: 0.45, p: 1.35, d: 0.22 }); k.old(0.4); k.t('wet', { t: 0.09, g: 0.16, nth: 5, p: 1.2 }); k.room(0.1, 0.45); });
R('hit_bone', { n: 7 }, (k) => { k.t('bone', { g: 1.05 }); k.t('bone', { t: 0.016, g: 0.45, nth: 5, p: 0.85 }); k.t('meat', { g: 0.55, p: 1.1 }); k.t('boom', { g: 0.4, p: 1.4, d: 0.2 }); k.t('rattle', { t: 0.05, g: 0.3 }); k.old(0.45); k.room(0.1, 0.5); });
R('hit_metal', { n: 7 }, (k) => { k.t('plate', { g: 1 }); k.t('iron', { g: 0.4, p: 0.82, lp: 5000 }); k.t('meat', { g: 0.5 }); k.t('boom', { g: 0.45, p: 1.25, d: 0.24 }); k.t('chain', { t: 0.05, g: 0.14, d: 0.25 }); k.old(0.35); k.room(0.12, 0.6); });
R('hit_stone', { n: 7 }, (k) => { k.t('chip', { g: 1 }); k.t('chip', { t: 0.02, g: 0.4, nth: 4, p: 0.7 }); k.t('meat', { g: 0.5, p: 1.1 }); k.t('boom', { g: 0.4, p: 1.3, d: 0.2 }); k.t('rubble', { t: 0.05, g: 0.28, d: 0.45 }); k.old(0.4); k.room(0.12, 0.6); });
R('hit_rot', { n: 7 }, (k) => { k.t('goo', { g: 1 }); k.t('wet', { t: 0.012, g: 0.5, p: 0.8 }); k.t('meat', { g: 0.8, p: 0.8 }); k.t('boom', { g: 0.4, p: 1.1, d: 0.24 }); k.old(0.4); k.room(0.1, 0.45); });
R('hit_wood', { n: 7 }, (k) => { k.t('wood', { g: 1 }); k.t('splinter', { t: 0.01, g: 0.45, d: 0.4 }); k.t('boom', { g: 0.35, p: 1.35, d: 0.2 }); k.old(0.35); k.room(0.1, 0.5); });
R('hit_spirit', { n: 6 }, (k) => { k.t('air', { g: 0.9, p: 0.7 }); k.t('clash', { g: 0.16, p: 0.6, lp: [3200, 900], d: 0.4 }); k.t('boom', { g: 0.35, p: 1.4, d: 0.18 }); k.old(0.9); k.room(0.22, 0.6); });
R('weight', { n: 5 }, (k) => { k.t('deep', { g: 0.8, p: 1.15, d: 0.5 }); k.t('boom', { g: 1 }); k.t('body', { t: 0.012, g: 0.5 }); k.old(0.5); k.room(0.16, 0.7, 0.3); });
R('crit', { n: 6 }, (k) => { k.t('tear', { g: 0.85 }); k.t('slice', { g: 0.8, p: 0.9 }); k.t('bone', { t: 0.008, g: 0.9, p: 0.8 }); k.t('boom', { g: 1.05 }); k.t('clash', { g: 0.2, d: 0.35, p: 0.8 }); k.t('wet', { t: 0.03, g: 0.35 }); k.old(0.6); k.room(0.16, 0.6); });
// one bite per weapon, laid over the first body hit: play('hit', {by: 'sword' | 'greataxe' | 'scythe' | 'arrow' | 'magic'})
const bite = (name, make) => R('bite_' + name, { n: 5, like: 'hit_flesh', lv: -24.5, group: 'bite', gap: 0.09, max: 2, len: 0.6 }, make);
bite('sword', (k) => { k.t('slice', { g: 1 }); k.t('clash', { g: 0.22, d: 0.3, p: 1.15 }); k.t('edge', { g: 0.25, d: 0.2 }); });
bite('greataxe', (k) => { k.t('tear', { g: 0.8, p: 0.8 }); k.t('splinter', { g: 0.6, p: 0.8, d: 0.25 }); k.t('boom', { g: 0.9, p: 0.95, d: 0.35 }); k.t('iron', { g: 0.22, p: 0.7, d: 0.3 }); });
bite('scythe', (k) => { k.t('slice', { g: 0.9, p: 0.8 }); k.t('scrape', { g: 0.35, d: 0.28, p: 1.2 }); k.t('edge', { g: 0.35, p: 0.7, d: 0.35 }); });
bite('arrow', (k) => { k.t('arrow', { g: 1 }); k.t('slice', { g: 0.4, p: 1.2 }); k.t('wood', { g: 0.3, p: 1.5, d: 0.12 }); });
bite('magic', (k) => { k.old(0.9, { of: 'zap' }); k.t('air', { g: 0.7, p: 0.8 }); k.t('tear', { g: 0.3, p: 1.3 }); });

// ---- kills, in step with the falling body: the last blow, the pieces at about 0.15 s, the body on the floor at about 0.42 s ----
const FALL = 0.42;
R('kill_bone', { n: 6, len: 1.25 }, (k) => { k.t('bone', { g: 1, p: 0.85 }); k.t('splinter', { g: 0.4, d: 0.3 }); k.t('boom', { g: 0.4, p: 1.3, d: 0.2 }); k.old(0.35); k.t('bones', { t: k.r(0.11, 0.17), g: 0.75, p: 0.78, lp: 5200 }); k.t('rattle', { t: FALL + k.r(0, 0.05), g: 0.45 }); k.t('body', { t: FALL, g: 0.35, p: 1.2 }); k.room(0.14, 0.6); });
R('kill_flesh', { n: 6, len: 1.05 }, (k) => { k.t('tear', { g: 0.7 }); k.t('wet', { g: 0.8, p: 0.85 }); k.t('meat', { g: 0.8 }); k.old(0.35, { lp: 3500 }); k.t('cloth', { t: 0.16, g: 0.35 }); k.t('body', { t: FALL, g: 0.85 }); k.t('boom', { t: FALL, g: 0.4, d: 0.25 }); k.t('cloth', { t: FALL + 0.03, g: 0.3, nth: 3 }); k.room(0.12, 0.5); });
R('kill_metal', { n: 6, like: 'kill_bone', len: 1.6, lv: -20.5 }, (k) => { k.t('plate', { g: 0.9, p: 0.85 }); k.t('meat', { g: 0.7 }); k.t('mail', { t: 0.14, g: 0.5 }); k.t('mail', { t: FALL + 0.02, g: 0.8, nth: 5, p: 0.8 }); k.t('body', { t: FALL, g: 0.8, p: 0.85 }); k.t('boom', { t: FALL, g: 0.6, p: 0.9 }); k.old(0.2, { of: 'hit_metal' }); k.room(0.2, 0.9); });
R('kill_rot', { n: 6, like: 'kill_flesh', len: 1.2 }, (k) => { k.t('goo', { g: 1 }); k.t('tear', { g: 0.5, p: 0.8 }); k.t('wet', { t: 0.08, g: 0.5, p: 0.75 }); k.t('body', { t: FALL, g: 0.7, p: 0.9 }); k.t('goo', { t: FALL + 0.01, g: 0.6, nth: 6, p: 0.8 }); k.old(0.3, { of: 'hit_rot' }); k.room(0.12, 0.5); });
R('kill_wood', { n: 5, like: 'barrel', group: 'kill', len: 1.2, lv: -21.5 }, (k) => { k.t('splinter', { g: 1 }); k.t('wood', { g: 0.9, p: 0.8 }); k.t('rubble', { t: 0.1, g: 0.3, d: 0.6 }); k.t('bones', { t: 0.16, g: 0.45, p: 0.75 }); k.t('body', { t: FALL, g: 0.5 }); k.old(0.35, { of: 'barrel' }); });
R('kill_spirit', { n: 5 }, (k) => { k.t('air', { g: 0.8, p: 0.5 }); k.t('air', { t: 0.06, g: 0.5, p: 0.38, nth: 4 }); k.t('edge', { t: 0.02, g: 0.25, p: 0.5, d: 0.8, bell: 0.2 }); k.old(1); k.room(0.4, 1); });

// ---- shield and steel ----
R('block', { n: 6 }, (k) => { k.t('wood', { g: 0.8, p: 0.8 }); k.t('plate', { g: 0.9 }); k.t('iron', { g: 0.45, p: 0.75 }); k.t('boom', { g: 0.8, p: 1.05 }); k.old(0.45); k.room(0.14, 0.6); });
R('parry', { n: 3 }, (k) => { k.t('anvil', { g: 1.1, exact: true }); k.t('clash', { g: 0.8 }); k.t('edge', { t: 0.02, g: 0.3 }); k.t('boom', { g: 0.8 }); k.old(0.75); k.room(0.26, 1.3, 0.6); });
R('swingbreak', { n: 5 }, (k) => { k.t('clash', { g: 0.8, p: 0.85 }); k.t('wood', { g: 0.7 }); k.t('boom', { g: 0.6, p: 1.1 }); k.t('air', { t: 0.05, g: 0.4, p: 0.7 }); k.t('body', { t: 0.24, g: 0.35 }); k.t('scrape', { t: 0.22, g: 0.25, d: 0.35 }); k.old(0.5); k.room(0.12, 0.6); });
R('shove', { n: 5 }, (k) => { k.t('body', { g: 1 }); k.t('cloth', { g: 0.5 }); k.t('plate', { g: 0.25, p: 0.7 }); k.t('scrape', { t: 0.07, g: 0.28, d: 0.35 }); k.old(0.5); });
R('hurt', { n: 5 }, (k) => { k.t('meat', { g: 1, p: 0.85 }); k.t('boom', { g: 0.8, p: 1.1, d: 0.3 }); k.t('wet', { g: 0.35 }); k.t('mail', { t: 0.02, g: 0.14, d: 0.25 }); k.old(0.6); });
R('floored', { n: 4 }, (k) => { const t = 0.27; k.t('meat', { g: 0.7 }); k.t('cloth', { t: 0.04, g: 0.4 }); k.t('body', { t, g: 1, p: 0.8 }); k.t('boom', { t, g: 0.9, p: 0.85 }); k.t('mail', { t: t + 0.01, g: 0.55, p: 0.85 }); k.t('scrape', { t: t + 0.12, g: 0.25, d: 0.4 }); k.old(0.55); k.room(0.2, 0.9); });
R('down', {}, (k) => { k.t('meat', { g: 0.7 }); k.t('body', { t: 0.06, g: 0.7 }); k.t('mail', { t: 0.34, g: 0.5, p: 0.75 }); k.t('body', { t: 0.36, g: 1, p: 0.7 }); k.t('deep', { t: 0.36, g: 0.9 }); k.old(0.8); k.room(0.4, 1.5, 0.3); });
R('charged', {}, (k) => { k.t('edge', { g: 0.8, p: 0.8, d: 0.35 }); k.t('clash', { t: 0.09, g: 0.22, p: 1.2, d: 0.4 }); k.old(0.9); k.room(0.2, 0.8, 0.6); });
R('lunge', { n: 4 }, (k) => { k.t('body', { g: 0.8 }); k.t('air', { t: 0.1, g: 0.9, p: 0.5 }); k.t('edge', { t: 0.08, g: 0.45, p: 0.8, d: 0.4 }); k.t('scrape', { t: 0.1, g: 0.25, d: 0.45 }); k.old(0.7); k.room(0.16, 0.7); });
R('jump', { n: 5 }, (k) => { k.t('cloth', { g: 0.8 }); k.t('body', { g: 0.4, p: 1.5 }); k.t('chain', { t: 0.04, g: 0.1, d: 0.25 }); k.t('air', { t: 0.08, g: 0.4, p: 0.6 }); k.old(0.6); });
R('land', { n: 5 }, (k) => { k.t('body', { g: 1 }); k.t('meat', { g: 0.4, p: 1.1 }); k.t('mail', { t: 0.015, g: 0.3, d: 0.35 }); k.t('scrape', { t: 0.05, g: 0.18, d: 0.25 }); k.t('cloth', { t: 0.02, g: 0.3 }); k.old(0.6); k.room(0.1, 0.5); });
R('dash', { n: 5 }, (k) => { k.t('cloth', { g: 0.6, p: 1.1 }); k.t('air', { t: 0.03, g: 0.8, p: 0.6 }); k.t('scrape', { g: 0.18, d: 0.2 }); k.old(0.6); });
R('leap', { n: 4 }, (k) => { k.t('cloth', { g: 0.7 }); k.t('body', { g: 0.6 }); k.t('air', { t: 0.12, g: 0.8, p: 0.45 }); k.t('mail', { t: 0.02, g: 0.16, d: 0.3 }); k.old(0.7); });

// ---- the big ones: a real drum skin and real rubble under the made thunder ----
R('crash', { n: 5 }, (k) => { k.t('boom', { g: 1 }); k.t('rubble', { t: 0.01, g: 0.6 }); k.t('body', { g: 0.7, p: 0.8 }); k.t('splinter', { g: 0.35, p: 0.7 }); k.old(0.7); k.room(0.22, 0.9); });
R('slam', { n: 5, len: 1.4 }, (k) => { k.t('deep', { g: 1.1 }); k.t('boom', { g: 1, p: 0.8 }); k.t('chip', { g: 0.5, p: 0.6 }); k.t('rubble', { t: 0.03, g: 0.65, p: 0.85 }); k.t('rubble', { t: 0.3, g: 0.22, nth: 4 }); k.old(0.8); k.room(0.28, 1.2, 0.35); });
R('quake', { n: 3 }, (k) => { k.t('deep', { g: 1.2, p: 0.85 }); k.t('boom', { g: 1, p: 0.7 }); for (let i = 1; i < 5; i++) { k.t('rubble', { t: i * 0.13, g: 0.6 - i * 0.08, nth: i, p: 0.75 }); k.t('boom', { t: i * 0.12, g: 0.6 - i * 0.1, nth: i }); } k.old(0.9); k.room(0.3, 1.4, 0.3); });
R('rush', { n: 4 }, (k) => { for (let i = 0; i < 4; i++) { k.t('body', { t: 0.02 + i * 0.13, g: 0.6, nth: i, p: 1.1 }); k.t('mail', { t: 0.05 + i * 0.13, g: 0.14, nth: i, d: 0.2 }); } k.t('cloth', { g: 0.5 }); k.t('air', { t: 0.2, g: 0.7, p: 0.35 }); k.old(0.7); });
R('whirl', { n: 4 }, (k) => { for (const [t, p] of [[0.1, 0.6], [0.36, 0.52]]) { k.t('air', { t, g: 0.9, p, nth: t * 10 | 0 }); k.t('edge', { t: t - 0.06, g: 0.3, p: p + 0.2, d: 0.3, bell: 0.5, nth: t * 10 | 0 }); } k.t('cloth', { g: 0.4 }); k.old(0.7); });
R('explode', { n: 5, len: 1.6 }, (k) => { k.t('deep', { g: 1.1 }); k.t('boom', { g: 0.9, p: 0.75 }); k.t('tear', { g: 0.5, p: 0.6 }); k.t('rubble', { t: 0.08, g: 0.45, p: 0.8 }); k.t('splinter', { t: 0.25, g: 0.18 }); k.old(1); k.room(0.26, 1.2, 0.35); });
R('nova', { n: 4 }, (k) => { k.t('deep', { g: 0.7, p: 1.1, d: 0.6 }); k.t('air', { g: 0.9, p: 0.35 }); k.t('glass', { t: 0.04, g: 0.4, p: 0.8 }); k.old(1); k.room(0.3, 1.1); });
R('meteor', { n: 4 }, (k) => { const t = 0.16; k.t('air', { t: 0.02, g: 0.6, p: 0.5 }); k.t('deep', { t, g: 1.2, p: 0.85 }); k.t('boom', { t, g: 1, p: 0.7 }); k.t('rubble', { t: t + 0.03, g: 0.7, p: 0.75 }); k.t('rubble', { t: t + 0.35, g: 0.25, nth: 4 }); k.old(1); k.room(0.28, 1.4, 0.3); });
R('trap', { n: 5 }, (k) => { k.t('chain', { g: 0.4, d: 0.2 }); k.t('iron', { g: 0.4, p: 1.3, d: 0.1 }); k.t('iron', { t: 0.09, g: 1, p: 1.1 }); k.t('plate', { t: 0.09, g: 0.7 }); k.t('body', { t: 0.09, g: 0.5 }); k.old(0.5); });
R('arrowrain', { n: 5 }, (k) => { for (let i = 0; i < 6; i++) { const t = i * 0.085 + k.r(0, 0.05); k.t('air', { t, g: 0.4, p: 1.4, nth: i }); k.t('arrow', { t: t + k.r(0.2, 0.3), g: 0.6, nth: i, p: 1.2 }); } k.old(0.7); });
R('raise', { n: 4 }, (k) => { k.t('scrape', { g: 0.8, p: 0.7, d: 1 }); k.t('rubble', { t: 0.08, g: 0.45, p: 0.8 }); for (let i = 0; i < 4; i++) k.t('rattle', { t: 0.3 + i * 0.17, g: 0.3 + i * 0.08, nth: i }); k.t('bone', { t: 1.02, g: 0.55 }); k.old(0.8); k.room(0.25, 1); });
R('getup', { n: 5 }, (k) => { k.t('bones', { g: 0.5, p: 0.85 }); for (let i = 0; i < 6; i++) { const u = i / 6; k.t('rattle', { t: 0.15 + 0.95 * (1 - Math.pow(1 - u, 1.6)), g: 0.3 + u * 0.35, nth: i, p: 0.9 + u * 0.3 }); } k.t('bone', { t: 1.16, g: 0.9 }); k.old(0.5); k.room(0.14, 0.6); });
R('corpse', { n: 4 }, (k) => { k.t('tear', { g: 0.9, p: 0.75 }); k.t('goo', { g: 0.9, p: 0.8 }); k.t('bone', { g: 0.8 }); k.t('boom', { g: 1, p: 0.9 }); k.t('bones', { t: 0.06, g: 0.5 }); k.t('wet', { t: 0.2, g: 0.35 }); k.old(0.8); k.room(0.18, 0.8); });
R('bonewall', { n: 4 }, (k) => { k.t('scrape', { g: 0.5, p: 0.8, d: 0.5 }); k.t('boom', { g: 0.8 }); for (let i = 0; i < 6; i++) k.t('bone', { t: i * 0.05 + k.r(0, 0.02), g: 0.7, nth: i, p: 0.75 }); k.t('bones', { t: 0.3, g: 0.45 }); k.t('rubble', { t: 0.04, g: 0.5 }); k.old(0.7); k.room(0.2, 0.8); });
R('bladerain', { n: 3 }, (k) => { for (let i = 0; i < 4; i++) { const t = i * 0.12; k.t('edge', { t, g: 0.7, nth: i }); k.t('clash', { t: t + 0.1, g: 0.35, nth: i, p: 1.1 }); } k.t('air', { t: 0.45, g: 0.6, p: 0.4 }); k.old(0.8); k.room(0.3, 1.2); });
R('thunder', { n: 4 }, (k) => { k.t('tear', { g: 0.8, p: 0.6 }); k.t('splinter', { g: 0.6, p: 0.7 }); k.t('deep', { t: 0.02, g: 1, p: 0.75 }); k.old(1.1); k.room(0.3, 1.6, 0.25); });
R('brambles', { n: 4 }, (k) => { k.t('rubble', { g: 0.5, p: 0.8 }); for (let i = 0; i < 4; i++) k.t('splinter', { t: i * 0.11, g: 0.5, nth: i, p: 0.75, d: 0.35 }); k.t('scrape', { g: 0.4, p: 0.7 }); k.old(0.8); });
R('shatter', { n: 5 }, (k) => { k.t('glass', { g: 1 }); k.t('glass', { t: 0.03, g: 0.5, nth: 3, p: 0.7 }); k.t('chip', { g: 0.5 }); k.old(0.6); k.room(0.16, 0.6); });
R('m_slam', { n: 5 }, (k) => { k.t('deep', { g: 0.8, p: 1.1, d: 0.6 }); k.t('boom', { g: 1, p: 0.85 }); k.t('chip', { g: 0.45, p: 0.7 }); k.t('rubble', { t: 0.03, g: 0.55 }); k.old(0.6); k.room(0.2, 0.9, 0.35); });
R('m_shoot', { n: 6 }, (k) => { k.t('arrow', { g: 0.7, p: 1.1 }); k.t('air', { t: 0.02, g: 0.5, p: 1.2 }); k.old(1); });
R('m_rattle', { n: 7 }, (k) => { k.t('rattle', { g: 1 }); k.t('rattle', { t: k.r(0.1, 0.18), g: 0.6, nth: 4, p: 0.85 }); k.old(0.35); });
R('boss_hit', { n: 6 }, (k) => { k.t('tear', { g: 0.8, p: 0.75 }); k.t('meat', { g: 1, p: 0.75 }); k.t('boom', { g: 1, p: 0.85 }); k.t('splinter', { g: 0.3, p: 0.6, d: 0.3 }); k.old(0.5); k.room(0.2, 0.8); });
R('step_heavy', { n: 5, like: 'm_slam', lv: -22, len: 0.9, group: 'big', duck: 0 }, (k) => { k.t('deep', { g: 1, p: 1, d: 0.7 }); k.t('body', { g: 0.8, p: 0.6 }); k.t('scrape', { t: 0.08, g: 0.2, d: 0.35, p: 0.7 }); k.room(0.25, 0.9, 0.3); });

// ---- things that break ----
R('barrel', { n: 6 }, (k) => { k.t('splinter', { g: 1 }); k.t('wood', { g: 0.8, p: 0.75 }); k.t('bones', { t: 0.07, g: 0.35, p: 0.7 }); k.t('splinter', { t: 0.09, g: 0.4, nth: 3 }); k.old(0.35); });
R('pot', { n: 6 }, (k) => { k.t('crock', { g: 1 }); k.t('crock', { t: 0.05, g: 0.4, nth: 3, p: 1.2 }); k.t('body', { g: 0.3, p: 1.6 }); k.old(0.35); });
R('crack', { n: 4 }, (k) => { k.t('rubble', { g: 1, p: 0.7 }); k.t('chip', { g: 0.7, p: 0.6 }); k.t('boom', { g: 0.8 }); k.t('rubble', { t: 0.25, g: 0.55, nth: 4, p: 0.85 }); k.old(0.7); k.room(0.25, 1); });
R('spikes', { n: 4 }, (k) => { k.t('scrape', { g: 0.5, p: 1.5, d: 0.15 }); k.t('iron', { t: 0.08, g: 0.8 }); k.t('clash', { t: 0.08, g: 0.3 }); k.t('body', { t: 0.08, g: 0.5 }); k.old(0.5); });
R('warn', { n: 3, like: 'crack', lv: -24, len: 1.2, max: 1, duck: 0, pri: 3, group: 'wind' }, (k) => { k.t('scrape', { g: 0.8, p: 0.6 }); k.t('chip', { t: 0.05, g: 0.5, p: 0.8 }); k.t('chip', { t: 0.4, g: 0.6, nth: 3 }); k.t('chip', { t: 0.7, g: 0.75, nth: 5 }); k.t('rubble', { t: 0.75, g: 0.4, d: 0.4 }); });
