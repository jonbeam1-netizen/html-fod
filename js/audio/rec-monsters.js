// Recorded voices: every kind of monster notices you, winds up, gets hurt and dies in its own voice; each boss has its own.
// play('notice', {mat: id}), play('windup', {mat: id, hit: seconds}), play('hit', {mat: id}) and play('kill', {mat: id}) find these through VOICE.
import { R } from './rec-fight.js';
// monster id -> [voice, how high it speaks]
export const VOICE = { walker: ['dry', 1], archer: ['dry', 1.12], raiser: ['dry', 0.8], skitter: ['bug', 1.2], crawler: ['bug', 0.85], ghoul: ['ghoul', 1], brute: ['giant', 1], hulk: ['giant', 0.82], pitguard: ['giant', 1.14], imp: ['imp', 1.05], hound: ['dog', 1], shade: ['ghost', 1], wisp: ['ghost', 1.3], sentinel: ['hollow', 0.95], husk: ['rot', 1.1], mimic: ['giant', 1.3], robber: ['man', 1], malgroth: ['malgroth', 1], hollowking: ['king', 1], blightelder: ['elder', 1], dread: ['dread', 1] };
const V = ['voices'], VF = ['voices', 'fight'];
// ---- noticing you: quiet, thinned out when many do it at once ----
const hey = (v, o, make) => R('hey_' + v, { set: VF, n: 5, like: 'm_growl_small', len: 1, lv: -27, group: 'monster', gap: 0.25, max: 2, jit: 0.06, ...o }, make);
hey('dry', {}, (k) => { k.t('dry_hey', { g: 1 }); k.t('rattle', { t: 0.05, g: 0.35 }); k.room(0.15, 0.6); });
hey('ghoul', { len: 1.1 }, (k) => { k.t('ghoul_hey', { g: 1 }); });
hey('bug', { len: 0.8, lv: -28 }, (k) => { k.t('bug_hey', { g: 1 }); k.t('bug_hurt', { t: 0.18, g: 0.5, nth: 2 }); k.t('bug_hurt', { t: 0.29, g: 0.4, nth: 3 }); });
hey('dog', { len: 1 }, (k) => { k.t('dog_hey', { g: 1 }); });
hey('imp', { len: 0.8, lv: -28 }, (k) => { k.t('imp_hey', { g: 1 }); });
hey('giant', { len: 1.4, lv: -23, gap: 0.4, like: 'm_growl_big' }, (k) => { k.t('giant_hey', { g: 1, to: k.throat() }); k.t('body', { t: 0.05, g: 0.25 }); k.room(0.18, 0.8); });
hey('rot', { len: 1.3 }, (k) => { k.t('rot_hey', { g: 1, to: k.throat() }); k.t('goo', { t: 0.2, g: 0.25 }); });
const helmet = (k, to) => { const i = k.ctx.createGain(); for (const [t, g] of [[0.0061, 0.55], [0.0097, 0.4]]) { const d = k.ctx.createDelay(0.05), f = k.ctx.createGain(); d.delayTime.value = t; f.gain.value = g; i.connect(d); d.connect(f); f.connect(d); f.connect(to || k.out); } i.connect(to || k.out); return i; }; // a voice shut inside iron
hey('hollow', { len: 1.4, lv: -24, like: 'm_growl_big' }, (k) => { k.t('hollow_hey', { g: 1, to: helmet(k) }); k.t('chain', { t: 0.05, g: 0.2, d: 0.4 }); k.room(0.2, 0.8); });
hey('ghost', { len: 1.4, lv: -27 }, (k) => { k.t('ghost_hey', { g: 1, a: 0.05, to: k.throat(2) }); k.t('ghost_hurt', { t: 0.1, g: 0.35, p: 0.8 }); k.room(0.4, 1.2); });
hey('man', { len: 0.7, like: 'pickup' }, (k) => { k.t('man_hurt', { g: 0.8, p: 1.1, lp: 2500 }); k.t('cloth', { g: 0.6 }); });

// ---- hurt: a short grunt now and then over the blow itself ----
const ow = (v, o, make) => R('ow_' + v, { set: V, n: 6, like: null, len: 0.6, lv: -27, group: 'voice', gap: 0.16, max: 2, jit: 0.07, ...o }, make || ((k) => { k.t(v + '_hurt', { g: 1 }); }));
ow('dry', { lv: -29 }); ow('ghoul', {}); ow('bug', { lv: -28 }); ow('dog', {}); ow('imp', { lv: -28 }); ow('giant', { lv: -25 }, (k) => { k.t('giant_hurt', { g: 1, to: k.throat() }); }); ow('rot', {}, (k) => { k.t('rot_hurt', { g: 1, to: k.throat() }); }); ow('man', {}); ow('hollow', { lv: -26 }, (k) => { k.t('hollow_hurt', { g: 1, to: helmet(k) }); }); ow('ghost', { lv: -28 }, (k) => { k.t('ghost_hurt', { g: 1 }); k.room(0.3, 0.8); });
// ---- dying ----
const die = (v, o, make) => R('die_' + v, { set: V, n: 4, like: null, len: 1.1, lv: -25, group: 'voice', gap: 0.12, max: 2, jit: 0.06, ...o }, make || ((k) => { k.t(v + '_die', { g: 1 }); k.room(0.12, 0.6); }));
die('dry', { lv: -27 }); die('ghoul', {}); die('bug', { lv: -26, len: 0.8 }); die('dog', {}); die('imp', { lv: -26 }); die('giant', { len: 1.8, lv: -21.5, pri: 1 }, (k) => { k.t('giant_die', { g: 1, p: 1.12, to: k.throat(4) }); k.room(0.15, 0.8); }); die('rot', { len: 1.6 }, (k) => { k.t('rot_die', { g: 1, to: k.throat() }); }); die('man', {}); die('hollow', { len: 2, lv: -22, pri: 1 }, (k) => { k.t('hollow_die', { g: 1, to: helmet(k) }); k.room(0.25, 1); }); die('ghost', { len: 1.9 }, (k) => { k.t('ghost_die', { g: 1, to: k.throat(2) }); k.t('air', { g: 0.3, p: 0.5 }); k.room(0.45, 1.4); });

// ---- wind-ups. Fair play: a clear start (the weapon comes up), a voice that climbs, silence as the blow falls at 1.0 s ----
const up = (v, base, make) => R('windup_' + v, { set: VF, n: 4, like: 'windup_' + base, len: 1.08, lv: -21.5, peak: 1, group: 'wind', gap: 0.09, max: 2, pri: 3, jit: 0, warn: 1 }, make), climb = (o = {}) => ({ d: 1.03, bell: 0.88, pow: 0.75, loop: 1, ...o }); // climbs, never quite silent at the start
up('dry', 'bone', (k) => { k.t('rattle', { g: 0.7, d: 0.3 }); k.t('dry_up', climb({ g: 1.1 })); k.t('rattle', { t: 0.55, g: 0.6, nth: 3, p: 1.15 }); k.old(0.6); });
up('ghoul', 'flesh', (k) => { k.t('ghoul_hurt', { g: 0.9, p: 0.85 }); k.t('ghoul_up', climb({ g: 1.2, p: 1.05 })); k.old(0.5); });
up('bug', 'flesh', (k) => { for (let i = 0; i < 7; i++) k.t('bug_hurt', { t: 0.92 * (1 - Math.pow(1 - i / 7, 1.5)), g: 0.6 + i * 0.08, nth: i, p: 0.85 + i * 0.05 }); k.t('bug_hey', climb({ g: 0.8 })); k.old(0.35); });
up('dog', 'flesh', (k) => { k.t('dog_hurt', { g: 0.8 }); k.t('dog_up', climb({ g: 1.2, trem: [0.4, 1, 'rough'] })); k.old(0.4); });
up('imp', 'flesh', (k) => { k.t('imp_hurt', { g: 1 }); k.t('imp_hey', climb({ g: 1, p: 0.8 })); k.t('imp_hurt', { t: 0.18, g: 0.5, nth: 2 }); k.old(0.5, { of: 'burn' }); k.old(0.4); });
up('giant', 'flesh', (k) => { k.t('giant_hurt', { g: 1 }); k.t('giant_up', climb({ g: 1.2, p: 1.1, to: k.throat(4) })); k.t('chain', { t: 0.04, g: 0.3, d: 0.5 }); k.old(0.5, { of: 'm_windup_big' }); });
up('rot', 'rot', (k) => { k.t('goo', { g: 0.9, p: 0.8 }); k.t('rot_up', climb({ g: 1.1, p: 1.1, to: k.throat() })); for (let i = 0; i < 4; i++) k.t('goo', { t: 0.3 + i * 0.17, g: 0.35 + i * 0.12, nth: i, p: 0.8 + i * 0.15, d: 0.2 }); k.old(0.5); });
up('hollow', 'iron', (k) => { k.t('plate', { g: 0.9, p: 0.8, d: 0.35 }); k.t('shriek', climb({ g: 0.8, p: 0.75 })); k.t('hollow_hey', climb({ g: 0.9, p: 1.05, to: helmet(k) })); k.old(0.5); });
up('ghost', 'void', (k) => { k.t('ghost_hurt', { g: 0.9, p: 1.1 }); k.t('ghost_up', climb({ g: 1.1, p: 1.25 })); k.old(0.7); });
up('man', 'flesh', (k) => { k.t('cloth', { g: 0.8 }); k.t('edge', { g: 0.5, d: 0.35 }); k.t('man_hurt', { t: 0.6, g: 0.8, p: 0.9 }); k.old(0.3); });

// ---- bosses ----
const roar = (name, o, make) => R('boss_roar_' + name, { set: VF, n: 2, ...o }, make);
roar('malgroth', { len: 3.8 }, (k) => { k.t('malgroth', { i: 0, g: 1.1, p: 1.12, to: k.throat(3) }); k.t('malgroth', { i: 1 + (k.rnd() * 2 | 0), t: 0.12, g: 0.9 }); k.t('deep', { g: 0.8 }); k.t('chain', { t: 0.1, g: 0.2, p: 0.7 }); k.old(0.8); k.room(0.4, 2.2, 0.4); });
roar('hollowking', { len: 4 }, (k) => { const h = helmet(k); k.t('king', { i: 1, g: 1, to: h }); k.t('king', { i: 0, t: 0.1, g: 0.8, to: h }); k.t('bow_metal', { i: 0, g: 0.55, a: 0.2 }); k.t('shriek', { t: 0.05, g: 0.3, p: 0.5 }); k.old(0.9); k.room(0.6, 2.4, 0.5); });
roar('blightelder', { len: 4 }, (k) => { k.t('elder', { i: 0, g: 1.1 }); k.t('elder', { i: 1, t: 0.1, g: 1, to: k.throat(4) }); for (let i = 0; i < 7; i++) k.t('splinter', { t: 0.15 + i * 0.36 * k.r(0.8, 1.2), g: k.r(0.25, 0.6), nth: i, p: 0.55 }); k.t('goo', { t: 0.4, g: 0.4, p: 0.6 }); k.old(0.9); k.room(0.35, 1.8, 0.35); });
roar('dread', { len: 4.4 }, (k) => { k.t('dread', { i: 2, g: 0.9 }); k.t('dread', { i: 0, t: 0.06, g: 1 }); k.t('dread', { i: 1, t: 0.2, g: 0.8 }); k.t('bow_metal', { i: 1, g: 0.5, a: 0.3 }); k.t('deep', { g: 1, p: 0.7 }); k.old(1); k.room(0.6, 2.8, 0.4); });
const boss = (v, base, body) => { // its wind-up, its grunt under your blows, its end
  R('windup_' + v, { set: VF, n: 3, like: 'm_windup_big', len: 1.1, lv: -18, peak: 1, group: null, gap: 0.2, max: 1, pri: 5, jit: 0, warn: 1, duck: 0.25, far: 2 }, (k) => { k.t(v + '_up', { d: 1.05, bell: 0.86, pow: 0.6, loop: 1, g: 1.2, p: 1.1, to: k.throat(3) }); k.t('boom', { g: 0.6, p: 0.7 }); body(k); k.old(0.6, { of: base }); k.room(0.25, 1.2); });
  R('ow_' + v, { set: VF, n: 4, like: null, len: 0.8, lv: -23, group: 'voice', gap: 0.7, max: 1, jit: 0.05 }, (k) => { k.t(v + '_up', { d: k.r(0.4, 0.6), g: 1, p: k.r(1.2, 1.5) }); k.t('meat', { g: 0.4 }); });
};
boss('malgroth', 'windup_flesh', (k) => k.t('chain', { t: 0.05, g: 0.35 })); boss('king', 'windup_iron', (k) => k.t('shriek', { bell: 0.9, d: 1, g: 0.7, p: 0.7 })); boss('elder', 'windup_rot', (k) => { for (let i = 0; i < 4; i++) k.t('splinter', { t: 0.1 + i * 0.22, g: 0.4 + i * 0.1, nth: i, p: 0.6, d: 0.3 }); }); boss('dread', 'windup_void', (k) => k.t('ghost_up', { bell: 0.9, d: 1, g: 0.6 }));
const end = (id, make) => R('kill_' + id, { set: VF, n: 1, like: 'boss_die', len: 5.4, lv: -13, gap: 2, max: 1, pri: 6, duck: 0.9, hold: 3.8, far: 3, jit: 0 }, (k) => { make(k); const t = 2.45; for (let i = 0; i < 4; i++) k.t('rubble', { t: 0.6 + i * 0.45, g: 0.4, nth: i, p: 0.7 }); k.t('deep', { t, g: 1.4, p: 0.75 }); k.t('boom', { t, g: 1.2, p: 0.6 }); k.t('rubble', { t: t + 0.05, g: 0.9, p: 0.6 }); k.t('rubble', { t: t + 0.5, g: 0.4, nth: 3, p: 0.7 }); k.old(0.9); k.room(0.45, 2.4, 0.35); });
end('malgroth', (k) => { k.t('malgroth', { i: 0, g: 1.1, p: 0.9, d: 2.6 }); k.t('malgroth', { i: 1, t: 0.05, g: 0.8, p: 0.85 }); k.t('chain', { t: 2.5, g: 0.5, p: 0.6 }); }); end('hollowking', (k) => { const h = helmet(k); k.t('king', { i: 0, g: 1.1, d: 2.5, to: h }); k.t('mail', { t: 1.0, g: 0.5, p: 0.7 }); k.t('mail', { t: 1.6, g: 0.6, nth: 2, p: 0.65 }); k.t('mail', { t: 2.48, g: 1, nth: 5, p: 0.6 }); k.t('bow_metal', { i: 1, g: 0.5, d: 2.4 }); });
end('blightelder', (k) => { k.t('elder', { i: 1, g: 1.2, d: 2.5 }); for (let i = 0; i < 8; i++) k.t('splinter', { t: 0.2 + i * 0.27, g: 0.7, nth: i, p: 0.5 }); k.t('goo', { t: 2.5, g: 0.8, p: 0.5 }); }); end('dread', (k) => { for (let i = 0; i < 3; i++) k.t('dread', { i, t: i * 0.1, g: 0.9, p: 0.85, d: 2.6 }); k.t('bow_metal', { i: 0, g: 0.6, a: 0.4, d: 2.4 }); });
// ---- the code voices get real throats too (used by name) ----
R('m_growl_small', { set: V, n: 6, len: 0.9 }, (k) => { k.t('ghoul_hey', { g: 1 }); k.old(0.3); }); R('m_growl_big', { set: V, n: 5, len: 1.3 }, (k) => { k.t('giant_hey', { g: 1, to: k.throat() }); k.old(0.35); k.room(0.18, 0.8); }); R('m_hiss', { set: V, n: 5 }, (k) => { k.t('bug_hey', { g: 1 }); k.old(0.6); });
R('m_swell', { set: VF, n: 4, lv: -21, pri: 3, warn: 1 }, (k) => { k.t('rot_up', { d: 1, bell: 0.92, g: 1, p: 1.1 }); for (let i = 0; i < 6; i++) k.t('goo', { t: 0.05 + i * 0.15, g: 0.35 + i * 0.12, nth: i, p: 0.7 + i * 0.12, d: 0.22 }); k.old(0.8); });
R('m_windup_big', { set: VF, n: 4, lv: -22, warn: 1, pri: 3 }, (k) => { k.t('giant_up', { d: 0.9, bell: 0.85, pow: 0.7, loop: 1, g: 1.1, to: k.throat(4) }); k.t('chain', { t: 0.05, g: 0.25, d: 0.5 }); k.old(0.6); });
