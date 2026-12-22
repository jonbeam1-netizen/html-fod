// The card that explains one item: big number, bonuses, and in plain arrows what changes if you wear it.
import { describeItem, FAMILIES, SLOT_NAMES } from '../data/items.js';
import { derive } from '../data/stats.js';
import { icon } from './icons.js';
import { pic } from './itempic.js';
import { esc, num } from './dom.js';
const ROWS = [['Damage a second', (d) => d.dps, 1], ['Move damage', (d) => Math.round(d.power * d.moveMul), 1], ['Life', (d) => d.maxHp, 1], ['Armor', (d) => Math.round(d.armor), 1], ['Mana', (d) => d.maxMp, 1], ['Critical chance', (d) => Math.round(d.crit * 10) / 10, '%'], ['Running speed', (d) => Math.round(d.run / 7 * 100), '%']];
/** What changes on the hero when this item is worn: [{name, a, b, up}] */
export function changes(hero, it) {
  if (!hero || !it) return []; const g = { ...hero.gear, [it.slot]: it }, a = derive(hero), b = derive({ ...hero, gear: g });
  return ROWS.map(([name, f, u]) => ({ name, a: f(a), b: f(b), u: u === '%' ? '%' : '' })).filter((r) => r.a !== r.b).map((r) => ({ ...r, up: r.b > r.a }));
}
/** One arrow for the bag: better, worse or nothing. Weighs damage and staying alive together. */
export function verdict(hero, it) {
  if (!hero || !it || Object.values(hero.gear).some((g) => g && g.uid === it.uid)) return ''; const a = derive(hero), b = derive({ ...hero, gear: { ...hero.gear, [it.slot]: it } });
  const s = (d) => Math.log(Math.max(1, d.dps)) + 0.6 * Math.log(Math.max(1, d.power * d.moveMul)) + 0.9 * Math.log(d.maxHp) + 0.5 * Math.log(60 + d.armor); const v = s(b) - s(a); return v > 0.015 ? 'better' : '';
}
export function card(it, o = {}) {
  const d = describeItem(it), worn = o.hero && Object.values(o.hero.gear).some((g) => g && g.uid === it.uid), ch = o.compare !== false && o.hero && !worn ? changes(o.hero, it) : [], old = o.hero?.gear[it.slot];
  const two = it.slot === 'weapon' && FAMILIES[it.fam].hands === 2 && o.hero?.gear.offhand && !worn, bow = it.slot === 'offhand' && o.hero?.gear.weapon && FAMILIES[o.hero.gear.weapon.fam].hands === 2;
  return `<div class="ihead r${it.rar}"><span class="slot r${it.rar}">${pic(it)}</span><div><h3 style="color:${d.color}">${esc(d.title)}</h3><small>${esc(d.sub)}${worn ? ' · worn' : ''}</small></div></div>
<div class="ibody">${d.big ? `<p class="big">${d.big.replace(/^(\S+)/, '<b>$1</b>')}</p>` : ''}${d.hint ? `<p class="hint">${esc(d.hint)}</p>` : ''}${d.lines.length ? `<ul>${d.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}${d.rule ? `<p class="legrule">${esc(d.rule)}</p>` : ''}
${bow ? '<p class="note">Your weapon needs both hands. This does nothing until you change the weapon.</p>' : ''}${ch.length ? `<div class="cmp"><small>${old ? 'Instead of ' + esc(old.name) : 'If you wear it'}</small>${ch.slice(0, 5).map((r) => `<div class="${r.up ? 'better' : 'worse'}"><span>${r.name}</span><span class="was">${num2(r.a)}${r.u}</span><i></i><b>${num2(r.b)}${r.u}</b></div>`).join('')}</div>` : o.hero && !worn && o.compare !== false && !bow ? '<div class="cmp"><small>Your numbers stay the same</small></div>' : ''}
${two ? '<p class="note">Needs both hands. Your off-hand item will not work.</p>' : ''}</div>${o.foot || ''}`;
}
const num2 = (v) => (v % 1 ? v.toFixed(1) : num(v));
export { SLOT_NAMES };
