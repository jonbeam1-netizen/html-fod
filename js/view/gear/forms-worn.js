// Which form a piece of armour has. The item's seed and level choose, so the same item looks the same for everybody; world, level and rarity give the colours, the trim and what grows on it (armour.js).
// Add a form here and its parts in tools/blender-gear/armoury.py or armoury2.py. This file imports nothing, so the rules (js/data) may ask it for the right word too: wordOf().
const take = (l, k) => l[k % l.length];
/** For looking at one form only (tools/view-gear.html): FORCE.helm = 'coif'. Empty in the game. */
export const FORCE = {};
/** One list per level band: 0 rust, 1 steel, 2 ember, 3 and more: everything a master can make. */
const HELM = [['nasal', 'kettle', 'coif', 'dome', 'sallet'], ['nasal', 'sallet', 'kettle', 'open', 'barb', 'coif', 'great', 'crest'], ['barb', 'great', 'bull', 'beak', 'spire', 'crest', 'wing', 'sallet'], ['maw', 'skull', 'beak', 'spire', 'bull', 'wing', 'crest', 'great', 'crown', 'barb']];
const CHEST = [['brig', 'mail', 'scale'], ['plate', 'mail', 'war', 'brig', 'scale', 'lame'], ['lame', 'war', 'eagle', 'plate', 'rib', 'scale', 'flute'], ['skull', 'eagle', 'flute', 'rib', 'war', 'plate', 'lame', 'scale']];
const SHOULDER = [['hide', 'round', 'plume'], ['round', 'lames', 'board', 'scale', 'hide', 'leaf'], ['lames', 'shell', 'leaf', 'board', 'scale', 'wing', 'plume'], ['wing', 'tower', 'shell', 'leaf', 'skull', 'lames', 'royal', 'board', 'plume']];
const GLOVES = [['wrap', 'splint'], ['splint', 'mail', 'lame', 'war', 'bell'], ['bell', 'war', 'lame', 'fin', 'mail'], ['fin', 'bell', 'lame', 'war']];
const BOOTS = [['wrap', 'tall'], ['tall', 'lame', 'flare', 'plate', 'scale'], ['plate', 'scale', 'flare', 'lame', 'fin'], ['fin', 'plate', 'scale', 'lame']];
const SUITS = { brig: ['hide', 'scale', 'plume'], scale: ['scale', 'hide', 'board'], mail: ['round', 'board', 'hide'], plate: ['round', 'lames', 'leaf'], lame: ['lames', 'board', 'tower'], flute: ['shell', 'royal', 'tower'], rib: ['skull', 'hide', 'lames'], war: ['leaf', 'hide', 'plume'], eagle: ['wing', 'plume', 'royal'], skull: ['skull', 'leaf', 'tower'] }; // half the time the shoulders go with the chest
/** What people call each form. */
const WORD = {
  helm: { dome: 'Cap', kettle: 'Cap', coif: 'Hood', sallet: 'Visor', great: 'Visor', beak: 'Visor', maw: 'Visor', skull: 'Visor', spire: 'Visor' }, chest: { brig: 'Jerkin', rib: 'Jerkin', war: 'Harness', mail: 'Mail', scale: 'Mail' },
  gloves: { wrap: 'Wraps', splint: 'Bracers', mail: 'Gloves' }, boots: { wrap: 'Shoes', tall: 'Boots', flare: 'Boots' } }, ELSE = { helm: 'Helm', chest: 'Plate', gloves: 'Gauntlets', boots: 'Greaves' };
const EDGES = [1, 5, 10, 16];
const hash = (t) => { let h = 2166136261; const s = String(t); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export function formOf(K) {
  if (K.leg === 'crownofash') return { helm: 'ash' }; if (K.leg === 'thiefshands') return { gloves: 'thief' }; if (K.leg === 'ghoststeps') return { boots: 'ghost' }; const s = K.seed, b = Math.min(3, K.b), F = FORCE, chest = K.leg === 'heartcage' ? 'cage' : F.chest || take(CHEST[b], (s >>> 4) + K.il);
  const sh = chest === 'cage' ? 'wing' : F.shoulder || ((s >>> 9) % 2 ? take(SUITS[chest], s >>> 11) : take(SHOULDER[b], s >>> 11)); return { helm: F.helm || take(HELM[b], (s >>> 3) + K.il), chest, shoulder: sh, odd: !F.shoulder && (s >>> 14) % 3 === 0, gloves: F.gloves || take(GLOVES[b], (s >>> 5) + K.il), boots: F.boots || take(BOOTS[b], (s >>> 6) + K.il), hip: (s >>> 8) % 2 ? 'ta_leaf' : 'ta_lames' };
}
/** The word that fits how a piece looks: wordOf({ slot, il, uid }) -> 'Jerkin' | 'Mail' | 'Harness' | 'Plate' ...; null for slots without forms. */
export function wordOf(it) { if (!ELSE[it.slot] || it.leg) return null; const il = Math.max(1, it.il || 1), K = { il, seed: (it.s ?? hash(it.uid)) >>> 0, b: EDGES.findLastIndex((e) => il >= e) }; return WORD[it.slot][formOf(K)[it.slot]] || ELSE[it.slot]; }
export const FORMS = { helm: [...new Set(HELM.flat())], chest: [...new Set(CHEST.flat())], shoulder: [...new Set(SHOULDER.flat())], gloves: [...new Set(GLOVES.flat())], boots: [...new Set(BOOTS.flat())] };
