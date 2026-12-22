// Real players for the band in music.js: harp, solo violin, viola and cello sections, double bass, tuba and trombone, war drums (recorded by Versilian Studios, CC0).
// Same names and pitches as in instruments.js, so the music itself does not change; each one takes over when the set 'band' has arrived.
import { takesOf, rootOf } from './samples.js';
import { INST } from './instruments.js';
export const BAND = {};
/** the takes nearest to a pitch, second = the other bow stroke if there is one */
function near(group, m, second) { const l = []; for (let i = 0; i < takesOf(group); i++) l.push([Math.abs(rootOf(group, i) - m), i]); l.sort((a, b) => a[0] - b[0]); return second && l[1] && l[1][0] - l[0][0] < 0.5 ? l[1][1] : l[0][1]; }
const N = (k, group, m, o = {}, second = false) => { const i = near(group, m, second); k.t(group, { i, exact: true, p: Math.pow(2, (m - rootOf(group, i)) / 12), ...o }); };
const B = (name, o, make) => { BAND[name] = { ...INST[name], rate: 32000, ...o, make }; };
B('lute', { len: 3 }, (k, m) => { N(k, 'harp', m, { g: 1, lp: 5200 }); k.room(0.2, 1.3, 0.35); });
B('dullpluck', { len: 1.4 }, (k, m) => { N(k, 'harp', m, { g: 1, d: 0.9, lp: [2200, 500] }); k.t('sticks', { g: 0.12, p: 0.5, lp: 1500 }); k.room(0.3, 1.1, 0.25); });
B('fiddle', { notes: [55, 60, 65, 70], len: 4 }, (k, m) => { N(k, m < 64 ? 'viola' : 'fiddle', m, { g: 1, a: 0.25, lp: 4200 }); k.room(0.4, 1.8, 0.4); });
B('bow', { len: 5 }, (k, m) => { N(k, 'bass', m, { g: 1, a: 0.5 }); N(k, 'bass', m + 0.07, { t: 0.05, g: 0.5, a: 0.9 }); k.room(0.45, 2.2, 0.3); });
B('spicc', { rr: 1, len: 0.6 }, (k, m) => { const two = m % 1 > 0.005; m = Math.floor(m); N(k, 'spic', m, { g: 1 }, two); if (m > 47) N(k, 'spic', m - 12, { g: 0.35 }, two); k.room(0.25, 0.9, 0.4); });
B('brass', { len: 3.4 }, (k, m) => { N(k, 'brass', m, { g: 1, a: 0.12 }); N(k, 'brass', m + 12, { g: 0.3, a: 0.3, lp: 1500 }); k.room(0.45, 2, 0.35); });
B('stab', { len: 1.4 }, (k, m) => { N(k, 'stab', m, { g: 1 }); N(k, 'stab', m + 7, { g: 0.55 }); N(k, 'spic', m, { g: 0.5 }); k.t('low', { g: 0.35, d: 0.6 }); k.room(0.4, 1.6, 0.4); });
B('glass', { len: 4.4 }, (k, m) => { N(k, 'glass', m, { g: 1, a: 0.12 }); k.room(0.8, 2.4, 0.5); });
B('taiko', { notes: [0, 1, 2, 3, 4], len: 1.6 }, (k, v) => { k.t('big', { i: v, g: 1, p: 0.88 }); k.t('low', { nth: v, g: 0.45 }); k.room(0.35, 1.4, 0.3); });
B('frame', { notes: [0, 1, 2, 3], len: 0.8 }, (k, v) => { k.t('frame', { i: v, g: 1, p: 1.05 }); k.room(0.25, 1, 0.35); });
B('tick', { notes: [0, 1, 2], len: 0.45 }, (k, v) => { k.t('sticks', { i: v, g: 1, p: 0.7 }); k.room(0.35, 0.8); });
B('shake', { notes: [0, 1, 2], len: 0.28 }, (k, v) => { k.t('shaker', { i: v, g: 1 }); });
B('iron', { notes: [0, 1], len: 1.8 }, (k, v) => { k.t('brake', { i: v, g: 1, p: 0.72 }); k.t('low', { g: 0.4, d: 0.5 }); k.room(0.4, 1.6, 0.35); });
B('log', { notes: [0, 1, 2, 3, 4], len: 1 }, (k, v) => { k.t('logs', { i: v % 4, g: 1, p: 0.75 + v * 0.05 }); k.room(0.42, 1.3, 0.3); });
B('reverse', { len: 3.4 }, (k, m) => { k.t('cymbal', { g: 0.7, p: 0.9, lp: 4500, exact: true }); N(k, 'trem', m - 24, { t: 0.2, g: 0.6, a: 1.2 }); k.room(0.3, 1.6); });
