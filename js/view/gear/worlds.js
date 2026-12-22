// What the worlds do to a piece of loot (colours, patterns, shapes), and the rule how it grows with depth: read docs/LOOT-LOOKS.md first.
import * as THREE from '../../../lib/three.module.min.js';
import { ROW } from './shader.js';
// Every material is three colours: deep shadow, body, bright edge. pat: [cracks, winding veins, stars]. shine 0..1. form: which shapes the world likes (names from the kit).
export const WORLDS = {
  rust: { metal: ['#0a0c10', '#59626e', '#d6dde6'], metal2: ['#08090c', '#2f343c', '#8d95a1'], trim: ['#120e0a', '#5a4d3c', '#b9a98c'], wrap: ['#0e0705', '#43271a', '#8f6444'], bone: ['#17120d', '#655443', '#b7a68c'], gem: ['#100f0e', '#6e6a60', '#d6d0c0'], paint: ['#130b07', '#5c3826', '#a87858'], glow: ['#ffb070', '#ffd0a0'], edge: '#cdd4dd', pat: [0, 0, 0], shine: 0.5,
    form: { blade: 'base', axe: 'base', guard: 'base', shaft: 'shaft', grip: 'wrap', orn: 'spike', limb: 'w1_limb', wing: 'spike' }, el: 'steel' },
  steel: { metal: ['#0d121b', '#708098', '#f6faff'], metal2: ['#0a0e16', '#364153', '#a8b8cc'], trim: ['#241408', '#a8752e', '#f8dc96'], wrap: ['#0f0807', '#54301f', '#a2734c'], bone: ['#18110b', '#6c5640', '#c9b292'], gem: ['#0a1a3a', '#2f6fe0', '#c8e4ff'], paint: ['#091030', '#214a9e', '#7fa8e8'], glow: ['#6fb4ff', '#cfe6ff'], edge: '#ffffff', pat: [0, 0, 0], shine: 0.85,
    form: { blade: 'base', axe: 'base', guard: 'base', shaft: 'shaft', grip: 'wire', orn: 'spire', limb: 'w1_limb', wing: 'spire' }, el: 'steel' },
  ember: { metal: ['#07080a', '#30323a', '#b0b2b8'], metal2: ['#070606', '#33272a', '#94807c'], trim: ['#1c0d05', '#96521c', '#f6be6c'], wrap: ['#0c0605', '#42200f', '#8a4e2e'], bone: ['#120b08', '#4a372e', '#ab9484'], gem: ['#3a0800', '#ff4a0c', '#ffdf9a'], paint: ['#120304', '#5c1210', '#c2452a'], glow: ['#ff4c0c', '#ffb23a'], edge: '#e2dcd8', pat: [0.35, 0, 0], shine: 0.75,
    form: { blade: 'b_ember', axe: 'a_ember', guard: 'g_horn', shaft: 'shaft2', grip: 'wire', orn: 'spike', limb: 'limb2', wing: 'wing' }, el: 'fire' },
  void: { metal: ['#040409', '#262532', '#a4a3c4'], metal2: ['#08090e', '#343a4a', '#a8b0c6'], trim: ['#12151d', '#7f89a0', '#eef2fb'], wrap: ['#0a0709', '#3b2c38', '#83707f'], bone: ['#0c0a0c', '#40373d', '#9c919a'], gem: ['#0e0820', '#54359c', '#dcd0ff'], paint: ['#07060f', '#262144', '#8278ac'], glow: ['#9a5cff', '#d8c4ff'], edge: '#eceaf6', pat: [0.10, 0, 0.8], shine: 0.95,
    form: { blade: 'b_void', axe: 'a_void', guard: 'shard', shaft: 'shaft2', grip: 'wire', orn: 'shard', limb: 'limb2', wing: 'spike' }, el: 'void' },
  blight: { metal: ['#0a0b08', '#4a4c3e', '#c6c6ae'], metal2: ['#0c0a06', '#4c4230', '#b0a07e'], trim: ['#1a140a', '#8a6a34', '#efd79c'], wrap: ['#0c0806', '#4a301c', '#957250'], bone: ['#17130e', '#94886f', '#f3ecda'], gem: ['#0e1604', '#74902a', '#f4f6c0'], paint: ['#0b0f07', '#39472c', '#94a478'], glow: ['#a8e83c', '#f0f0a8'], edge: '#eeeede', pat: [0, 0.12, 0], shine: 0.55,
    form: { blade: 'b_blight', axe: 'a_blight', guard: 'thorn', shaft: 'shaft3', grip: 'wrap', orn: 'thorn', limb: 'limb2', wing: 'fang' }, el: 'venom' },
  dread: { metal: ['#060607', '#2d2c32', '#bcb8be'], metal2: ['#070608', '#31292d', '#a08e92'], trim: ['#220d05', '#a0661f', '#ffd792'], wrap: ['#0c0405', '#4c1517', '#96454a'], bone: ['#1a1516', '#9b9085', '#f4ece0'], gem: ['#220306', '#a81c28', '#ffd0c4'], paint: ['#0c0507', '#4a1218', '#a84448'], glow: ['#ff3a26', '#ff9a70'], edge: '#e8e2e2', pat: [0.15, 0, 0], shine: 0.8,
    form: { blade: 'b_dread', axe: 'a_dread', guard: 'g_horn', shaft: 'shaft3', grip: 'wire', orn: 'horn', limb: 'limb2', wing: 'horn' }, el: 'blood' },
};
const ROYAL = { blade: 'b_royal', axe: 'a_royal', guard: 'g_droop', shaft: 'shaft2', grip: 'wire', orn: 'spire', limb: 'limb2', wing: 'feather' }, SPLIT = { ...ROYAL, blade: 'b_split', axe: 'a_dread' }, BROKEN = { ...ROYAL, blade: 'broken', axe: 'a_royal', orn: 'spike' }, TEETH = { ...ROYAL, blade: 'b_core', axe: 'a_ember', orn: 'horn' };
// The endless: which two worlds melt together (their SHAPES), and what the thing is MADE of. Every descent is another workshop: its metal, its fittings, its leather, its bone, and one small light that comes out of the stones and cracks.
const MELT = [['ember', 'void'], ['blight', 'dread'], ['void', 'blight'], ['dread', 'ember'], ['void', 'dread'], ['blight', 'ember']];
const GOLD = ['#2a1605', '#c08a2c', '#ffe9b0'], SILVER = ['#10141c', '#8492a8', '#eef4fc'], COPPER = ['#240d06', '#a9562c', '#f6c096'], BRONZE = ['#17120a', '#7c6638', '#e0cc92'], BLACK = ['#060607', '#33343a', '#a2a4ac'], ROSE = ['#260c0e', '#b4666a', '#ffd8d0'], IVORY = ['#17130f', '#a1967f', '#f8f2e4'], EBONY = ['#0b0908', '#3c332c', '#a8967e'], ANTLER = ['#130e0a', '#6e5c49', '#d8c8ae'];
const STORY = [
  { l: '#4cc4ff', s: '#c4ecff', m: ['#070b12', '#33465e', '#c6d6ea'], t: SILVER, w: ['#14110e', '#86796a', '#d8ccb6'], b: IVORY },    // star iron, ray skin, ivory
  { l: '#ff9a2c', s: '#ffd890', m: ['#0a0807', '#383029', '#c6b8aa'], t: GOLD, w: ['#0d0404', '#4e1713', '#9a4a40'], b: EBONY },     // black iron, gold, oxblood
  { l: '#54d89c', s: '#d6f4d8', m: ['#0c0905', '#4c3a1e', '#e2c890'], t: ['#0a0e0f', '#3c4c4e', '#bcd0d0'], w: ['#080a08', '#2a3528', '#74866e'], b: IVORY }, // old bronze, dark steel
  { l: '#ff4a36', s: '#ffc09a', m: ['#0c0f14', '#68727e', '#f4f6f8'], t: BLACK, w: ['#0e0304', '#5c1216', '#ac4444'], b: EBONY },     // white steel, black iron, red leather
  { l: '#a874ff', s: '#e6d8ff', m: ['#050509', '#282631', '#a8a4be'], t: GOLD, w: ['#09070c', '#30283c', '#7c7090'], b: IVORY },      // black glass steel, gold
  { l: '#b4dc50', s: '#f0f4b4', m: ['#080c08', '#364832', '#bccba8'], t: BRONZE, w: ['#100a05', '#5c3c20', '#a88058'], b: ANTLER },   // green dragon iron
  { l: '#74a8ff', s: '#dfeaff', m: ['#0a0f18', '#5c6e88', '#eef4fc'], t: GOLD, w: ['#060910', '#222e4c', '#687ca4'], b: IVORY },      // silver, gold, navy leather
  { l: '#ff7aa4', s: '#ffdcd4', m: ['#0c080a', '#44303a', '#ccb4be'], t: ROSE, w: ['#161210', '#8e8076', '#e0d4c8'], b: EBONY },      // plum iron, rose gold, white leather
  { l: '#48dcc8', s: '#ccf8ec', m: ['#070b0c', '#2c464c', '#accccf'], t: COPPER, w: ['#0c0705', '#48301f', '#93704e'], b: ANTLER },   // sea iron, copper
  { l: '#9cb8ff', s: '#ffffff', m: ['#07090d', '#5a6472', '#f6f8fc'], t: GOLD, w: ['#070608', '#2a272c', '#77727c'], b: IVORY },      // moon steel: dark in its recesses, white on its edges; gold, ivory hafts
  { l: '#ff6e24', s: '#ffd49a', m: ['#0f0605', '#562822', '#d8a290'], t: BLACK, w: ['#080707', '#2e2a2a', '#7e7672'], b: IVORY },     // blood iron
  { l: '#ffd66a', s: '#fff4cc', m: ['#0f0804', '#5e3f17', '#ffe0a0'], t: SILVER, w: ['#0d0305', '#541420', '#a4485a'], b: EBONY },     // gilded steel, dark in its recesses, silver let in
];
/** Each legendary: its own colours over a world, its own shapes, its own light. */
export const LEG = {
  gravebell: { w: 'blight', metal: ['#120c05', '#7d6032', '#e6c37a'], trim: ['#0c1a12', '#2f7a58', '#c6ffe0'], glow: ['#4dffa4', '#d8ffe8'], form: { orn: 'skull' } }, widowsong: { w: 'dread', metal: ['#060409', '#2c2236', '#8c78a4'], trim: ['#22080e', '#8c3a4c', '#ffc8c8'], glow: ['#ff3c80', '#ffb0d0'], form: { limb: 'limb2', wing: 'horn' } },
  emberwake: { w: 'ember', metal: ['#070404', '#3a2a28', '#d09a78'], trim: ['#2a0e05', '#b8641f', '#ffdf9e'], glow: ['#ff5a08', '#ffd050'], form: { blade: 'b_split', guard: 'g_horn', wing: 'feather' } }, coldhand: { w: 'void', metal: ['#08161f', '#4c8090', '#eafaf8'], trim: ['#12283c', '#a8d8f0', '#ffffff'], glow: ['#5ce0ff', '#e8fcff'], form: { blade: 'b_void', guard: 'claw', wing: 'spike' } },
  hollowbranch: { w: 'blight', metal: ['#14100a', '#8c7a5c', '#efe4c4'], trim: ['#141a0a', '#6c7a3c', '#e6eeb4'], glow: ['#a4ff5c', '#f4ffc4'], form: { claw: 'thorn', wing: 'fang' } }, lastharvest: { w: 'dread', metal: ['#070b0c', '#34484a', '#bfe8e0'], trim: ['#0c1c18', '#3c7a6a', '#c8f0e2'], glow: ['#28ffd0', '#e0fff8'], form: { blade: 'b_dread', pom: 'skull', wing: 'feather' } },
  redtithe: { w: 'dread', metal: ['#0a0405', '#452830', '#d8a49c'], trim: ['#200606', '#8c2620', '#f4ae96'], glow: ['#ff1c14', '#ff8850'], form: { axe: 'a_ember', orn: 'horn', wing: 'wing' } }, oathkeeper: { w: 'steel', metal: ['#15130f', '#86827a', '#fbf8f0'], trim: ['#2a1806', '#dca838', '#fff6d0'], glow: ['#ffd870', '#fffbe8'], form: { blade: 'b_royal', guard: 'g_droop', wing: 'feather' } },
  longnight: { w: 'void', metal: ['#05070f', '#273254', '#c4d0ec'], trim: ['#10142c', '#7484cc', '#ffffff'], glow: ['#7c9cff', '#f0f4ff'], form: { blade: 'b_split', wing: 'horn2' } }, mournwall: { w: 'steel', metal: ['#0a0e16', '#4c586e', '#d2def0'], trim: ['#0c141c', '#68889c', '#e8f2f8'], glow: ['#78ccff', '#eefaff'], form: { orn: 'skull', wing: 'feather' } }, lampofnames: { w: 'steel', metal: ['#1c1004', '#a87830', '#fff0b8'], trim: ['#241406', '#d8a038', '#fff8d8'], glow: ['#ffb838', '#fff0c0'], form: { orn: 'claw', wing: 'feather' } },
  headsman: { w: 'dread', metal: ['#040405', '#1f1f24', '#dde3ea'], trim: ['#17110c', '#6b563c', '#d9c4a0'], glow: ['#ff2a16', '#ffb498'], form: { axe: 'hd_axe', orn: 'spike', wing: 'spike' } },
  thunderhead: { w: 'void', metal: ['#04060b', '#262f42', '#b6c8e0'], trim: ['#0b0f17', '#51637a', '#d6e8fc'], glow: ['#58b0ff', '#f0f8ff'], form: { orn: 'spike', wing: 'spike' } },
  bookofdebts: { w: 'steel', metal: ['#08090b', '#3b3f47', '#c2c8d0'], trim: ['#1d1106', '#94702f', '#efd296'], wrap: ['#090405', '#35150f', '#86523a'], glow: ['#ff6a30', '#ffe2a8'], form: { orn: 'spike', wing: 'spike' } },
  crownofash: { w: 'ember', metal: ['#080606', '#4a4442', '#d8ccc4'], trim: ['#1c0a04', '#c05c18', '#ffe0a0'], glow: ['#ff6a1c', '#ffd890'], form: { orn: 'horn', wing: 'spire' } }, heartcage: { w: 'dread', metal: ['#0e080a', '#43302f', '#dcbcae'], trim: ['#200709', '#8a333a', '#ffc8b4'], glow: ['#ff2c48', '#ffb4a8'], form: { orn: 'horn', wing: 'horn2' } },
  thiefshands: { w: 'steel', metal: ['#0c0a12', '#3e384c', '#b8b0cc'], trim: ['#2a1806', '#e0ac38', '#fff4c8'], glow: ['#ffcc40', '#fff0b0'], form: {} }, ghoststeps: { w: 'void', metal: ['#0c141c', '#5c7c90', '#eafcff'], trim: ['#14202c', '#a0c8dc', '#ffffff'], glow: ['#90f0ff', '#f0ffff'], form: {} }, dreadseal: { w: 'dread', trim: ['#200607', '#862a30', '#ffc0a8'], glow: ['#ff2438', '#ffa890'], form: {} }, wolfmoon: { w: 'void', trim: ['#141a2a', '#98a8c8', '#ffffff'], glow: ['#b8ccff', '#ffffff'], form: {} },
};
export const rng = (s) => { let a = (s >>> 0) || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const BAND = ['rust', 'steel', 'ember', 'void', 'blight', 'dread'], EDGES = [1, 5, 10, 16, 22, 28, 34];
const mixH = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString(), turn = (h, d) => { const c = new THREE.Color(h), o = {}; c.getHSL(o); return '#' + c.setHSL((o.h + d + 1) % 1, o.s, o.l).getHexString(); };
const sat = (n, k) => 1 - Math.exp(-n / k), pick = (r, l) => l[Math.floor(r() * l.length) % l.length];

/** Everything about how an item looks, from the item alone: the same on every screen. */
export function lookOf(item) {
  const il = Math.max(1, item.il || 1), rar = item.rar || 0, leg = rar === 3 && LEG[item.leg] ? item.leg : null, L = leg && LEG[leg], up = Math.min(5, item.up || 0), seed = (item.s ?? (il * 7919 + rar * 101 + (item.fam || item.slot || '').length * 31)) >>> 0, r = rng(seed ^ 0x51ed27);
  const b = il < 34 ? EDGES.findIndex((e) => il < e) - 1 : 6, n = b === 6 ? Math.floor((il - 34) / 6) + 1 : 0, f = b < 6 ? (il - EDGES[b]) / (EDGES[b + 1] - EDGES[b]) : ((il - 34) % 6) / 6; let A, B, glow, trim, form, mastery = 0, layers = {};
  if (b < 6) {
    A = WORLDS[BAND[b]]; B = A; glow = A.glow; trim = A.trim; form = { ...A.form }; if (b >= 3 && r() < 0.25) form.wing = WORLDS[BAND[2 + Math.floor(r() * (b - 1))]].form.wing; if (b === 2 && f < 0.5) { form.blade = form.axe = 'base'; form.limb = 'w1_limb'; } // the first ember blade is still a forged one, with one burning line
    if (item.fam === 'lantern' && b === 1) { glow = ['#ffb050', '#ffe0a0']; A = B = { ...A, gem: ['#3a1804', '#ff9a28', '#ffe9b8'] }; }
  } else {
    const [p, q] = MELT[(n - 1) % MELT.length], sw = r() < 0.5, S = STORY[(n - 1) % STORY.length], cyc = Math.floor((n - 1) / STORY.length), S2 = cyc ? STORY[(n * 5 + cyc * 3) % STORY.length] : S; glow = [S.l, mixH(S.l, S.s, 0.45)]; trim = cyc && S2.t !== S.t ? S2.t : S.t; // the second time round the workshops trade their fittings
    const dye = (W) => ({ ...W, metal: S.m, metal2: [S.m[0], mixH(S.m[1], '#0a0a10', 0.45), mixH(S.m[2], S.m[1], 0.35)], trim, wrap: S2.w, bone: S.b, paint: ['#050408', mixH(S.w[1], '#0a0812', 0.35), S.w[2]], edge: mixH(S.m[2], '#ffffff', 0.55) }); A = dye(WORLDS[sw ? q : p]); B = dye(WORLDS[sw ? p : q]);
    mastery = n > 9 ? Math.max(0, Math.floor(Math.log(n / 9) / Math.log(1.3))) : 0; const F = [A.form, B.form, ROYAL, SPLIT, BROKEN, TEETH], one = n < 7 ? [SPLIT, BROKEN, ROYAL, TEETH][(n - 1 + (seed >>> 4) % 2) % 4] : pick(r, F); // 34 to 64: blades that could not hold together. Deeper everything comes back, better made
    form = { ...pick(r, [A, B]).form, blade: one.blade, axe: n < 7 && one === TEETH ? A.form.axe : one.axe, guard: pick(r, F).guard, shaft: pick(r, [A.form, B.form]).shaft, orn: pick(r, [A.form, B.form]).orn, wing: pick(r, [A.form, B.form, ROYAL, ROYAL]).wing, limb: 'limb2' };
    // one more layer of craft with every descent, in an order of the item's own; within a step of three all of them come
    const T = [['wings', 'teeth', 'crown'], ['beast', 'twin', 'chain'], ['layer', 'orbit', 'runes']]; let k = 0; for (const t of T) { const o = [...t]; for (let i = 2; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } for (const w of o) if (k++ < n) layers[w] = 1; }
  }
  if (L) { const W = WORLDS[L.w], own = { ...W, metal: L.metal || W.metal, trim: L.trim, wrap: L.wrap || W.wrap }; form = { ...form, ...W.form, ...(b >= 2 ? { orn: form.orn, wing: form.wing } : {}), ...L.form }; B = own; A = own; glow = b < 6 ? L.glow : [L.glow[0], glow[0]]; trim = L.trim; }
  if (rar === 2 && b < 6) trim = b === 0 ? ['#231305', '#94682a', '#e4c07a'] : mixTrim(trim, GOLD, 0.6);
  // How much light: it never stops growing, but it stays in lines, veins and stones; spread = the share of the body the veins may take (small until 64, never all of it)
  const lit = [0, 0.62, 0.55, 0.85][rar], D = b + f, asc = sat(mastery, 5), lv = L ? 0.12 + 0.06 * Math.min(D, 6) : 0, num = {
    inlay: Math.min(1.5, (b === 0 ? lit * 0.35 : b === 1 ? lit * 0.62 : b === 2 ? 0.55 + 0.4 * lit + 0.1 * f : b < 6 ? 0.62 + 0.3 * lit : 0.72 + 0.3 * lit + 0.25 * sat(n, 14)) + lv), pat: b < 3 ? 0 : 1, spread: b < 3 ? 0 : b < 6 ? 0.30 : 0.45, edge: 0, heat: up * 0.2,
    // the craft you can see without any light: fold = how deep the smith darkens the recesses under the bright ground faces. No veins, no grain: worked metal is smooth
    gild: 0, fold: b < 6 ? 0 : 0.25 + 0.75 * sat(n, 9),
    rust: b === 0 ? Math.max(0.03, 0.20 - 0.10 * f - 0.06 * rar) : 0, shine: Math.min(1.25, (L ? 0.45 + 0.07 * Math.min(D, 6) : A.shine) + 0.05 * rar + 0.03 * f + (n ? 0.10 + 0.2 * sat(n, 12) : 0)), fill: 0.30 + 0.02 * Math.min(b, 6), gain: 1, flow: 0.8, rim: 0.12 };
  return { slot: item.slot, fam: item.fam, il, rar, leg, up, seed, r, b, f, n, D, A, B, glow, trim, form, layers, mastery, asc, num, two: b >= 6 ? 1 : 0, eye: b === 5 || (b === 6 && (seed >>> 3) % 3 === 0) || leg === 'redtithe' || leg === 'heartcage' ? 1 : 0 };
}
const mixTrim = (a, b, k) => a.map((c, i) => mixH(c, b[i], k));
const KINDS = ['metal', 'metal2', 'trim', 'wrap', 'bone', 'gem', 'paint'];
/** The row of numbers the material reads (see shader.js for the places). */
export function rowOf(K) {
  const o = new Float32Array(ROW * 4), c = new THREE.Color(), put = (i, h, k = 1) => { c.set(h); o[i * 4] = c.r * k; o[i * 4 + 1] = c.g * k; o[i * 4 + 2] = c.b * k; o[i * 4 + 3] = 1; }, v4 = (i, ...v) => o.set(v, i * 4), N = K.num;
  [K.A, K.B].forEach((W, w) => KINDS.forEach((k, i) => { let l = k === 'trim' ? K.trim : W[k]; if (k === 'gem' && (K.n || K.leg)) { const g = K.glow[w]; l = [mixH(g, '#050208', 0.93), mixH(g, '#0a0610', 0.72), mixH(g, '#ffffff', 0.30)]; } for (let j = 0; j < 3; j++) put(w * 24 + i * 3 + j, l[j]); }));
  put(48, K.glow[0]); put(49, K.glow[1]); v4(50, N.inlay, N.pat, N.gild, N.heat); v4(51, N.rust, N.shine, N.fold, N.fill); v4(52, ...K.A.pat, N.spread); v4(53, ...K.B.pat, N.spread); v4(54, N.gain, N.flow, N.rim, K.b); put(55, K.rar === 3 ? mixH(K.A.edge, K.glow[1], 0.12) : K.A.edge); return o;
}
