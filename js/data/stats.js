// From a saved hero to the numbers the game uses. One place for every bonus.
import { CLASSES, LEVEL_CAP, BODY, STAT_POINTS_PER_LEVEL, SKILL_POINTS_PER_LEVEL } from './classes.js';
import { FAMILIES, itemDamage, itemArmor, weaponPower, armorPower } from './items.js';
export const xpNext = (l) => (l >= LEVEL_CAP ? Infinity : Math.round(70 * Math.pow(Math.min(l, 3.5), 0.55) * xpBase(l) * Math.min(1, 0.4 + (l - 1) * 0.2)));
export const xpBase = (mlvl) => 4 * Math.pow(1.11, mlvl - 1);
export const spentSkill = (h) => ['rmb', 'q', 'r'].reduce((n, k) => n + (h.ranks[k] || 0), 0) - 1 + Object.values(h.elem).reduce((a, b) => a + b, 0) + Object.values(h.body).reduce((a, b) => a + b, 0);
/** All points a hero of this level has had. Once there is nothing left to learn, a level gives a third stat point in place of the skill point. */
export const SKILL_ALL = 14 + 10 + Object.values(BODY).reduce((n, b) => n + b.max, 0);
export const pointsAt = (level) => { const sk = (level - 1) * SKILL_POINTS_PER_LEVEL, skill = Math.min(SKILL_ALL, sk); return { skill, stat: (level - 1) * STAT_POINTS_PER_LEVEL + sk - skill }; };
/** hero save -> derived numbers. A bonus sum per item bonus key is in d.b. */
export const MAX_ELEMENT_RANKS = 10;
/** Gear far above your level works as if it were your level's (no hand-me-down shortcuts). */
export const usableLevel = (il, level) => Math.min(il, Math.floor(level * 1.3 + 3));
/** floorLvl: the floor's monster level; a hero far below it is lifted a little so friends of any level can play together. */
export function derive(h, floorLvl = 0) {
  const c = CLASSES[h.cls], b = {}, st = { ...h.stats }, leg = new Set(); let armor = 0;
  for (const s in h.gear) { let it = h.gear[s]; if (!it) continue; if (it.il > usableLevel(it.il, h.level)) it = { ...it, il: usableLevel(it.il, h.level) }; if (s === 'offhand' && h.gear.weapon && FAMILIES[h.gear.weapon.fam].hands === 2) continue;
    armor += itemArmor(it); for (const a of it.aff) b[a.k] = (b[a.k] || 0) + a.v; if (it.leg) leg.add(it.leg); }
  for (const k in st) st[k] += b[k] || 0;
  const g = (k) => b[k] || 0; let w = h.gear.weapon; if (w) w = { ...w, il: usableLevel(w.il, h.level) }; const fam = w ? w.fam : 'sword', F = FAMILIES[fam], B = h.body;
  const d = { b, st, leg, fam, F, level: h.level };
  d.power = (w ? itemDamage(w) : weaponPower(1) * 0.6) * (1 + g('dmg') / 100) * (h.cls === 'knight' ? 1.18 : 1);           // what one plain hit of 1.0 does (one-handed steel is slower to kill with: the Knight's arm makes up for part of it)
  d.basicMul = (1 + st.might * 0.025) * (1 + g('basic') / 100); d.moveMul = (1 + st.focus * 0.025) * (1 + g('move') / 100); d.elemMul = (1 + st.focus * 0.02) * (1 + g('elem') / 100);
  // Speed and critical chance level off. What goes over is not lost: more speed makes plain hits harder, more chance makes criticals harder.
  const fast = 1 + st.finesse * 0.01 + g('speed') / 100, sure = 5 + st.finesse * 0.5 + g('crit') + (F.crit || 0);
  d.speed = Math.min(1.6, fast); d.basicMul *= 1 + (fast - d.speed) * 0.5; d.crit = sure <= 60 ? sure : 60 + 20 * (1 - Math.exp((60 - sure) / 30)); d.critMul = 1.6 + g('critd') / 100 + (sure - d.crit) * 0.005;
  d.maxHp = Math.round((c.life + (h.level - 1) * 11 + st.grit * 7 + g('life')) * (1 + g('lifep') / 100) * (1 + (h.level - 1) * 0.022));
  if (floorLvl > h.level + 2) { d.lifted = true; d.power = Math.max(d.power, weaponPower(floorLvl) * 0.8 * (1 + (floorLvl - h.level) * 0.025)); d.maxHp = Math.max(d.maxHp, Math.round((c.life + floorLvl * 11 + 40) * (1 + floorLvl * 0.022) * 0.8)); armor = Math.max(armor, armorPower(floorLvl) * 2.6); }
  d.armor = armor * (1 + g('armor') / 100) * (1 + st.grit * 0.01);
  /** share of a blow that gets through, for an attacker of level m */
  d.through = (m) => { const need = 38 * Math.pow(1.095, m - 1); return (1 - Math.min(0.7, d.armor / (d.armor + need))) * (1 - 0.05 * (B.hide || 0)); };
  d.maxMp = Math.round(c.mana + st.focus * 2 + g('mana')); d.mpRegen = (5 + d.maxMp * 0.035) * (1 + g('mregen') / 100); d.hpRegen = 0.4 + h.level * 0.08 + g('regen');
  d.leech = g('leech') / 100; d.cdMul = 1 - Math.min(0.4, g('cd') / 100); d.run = 7 * (1 + g('ms') / 100 + 0.04 * (B.swift || 0)); d.gold = 1 + g('gold') / 100; d.luck = g('luck');
  d.nerve = st.nerve; d.reach = 1 + 0.1 * (B.reach || 0); d.dashes = 1 + (B.dash2 ? 1 : 0) + (leg.has('ghoststeps') ? 1 : 0); d.sigCd = leg.has('crownofash') ? 0.65 : 1;
  d.dps = Math.round(d.power * F.dmg * d.basicMul / F.t * d.speed * (1 + Math.min(100, d.crit) / 100 * (d.critMul - 1)));
  return d;
}
