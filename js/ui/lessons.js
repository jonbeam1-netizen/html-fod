// First lessons: one quiet line at a time, only when it is needed, gone the moment you do it, never shown again in this browser (settings.taught).
// Off unless the player turns on Tips in the settings (Jon, 2026-12-21).
// Whoever has already killed a fair number of monsters gets none.
import { el, esc } from './dom.js';
import { keysOf, codeName, PAD_NAMES } from './keys.js';
import { CLASSES } from '../data/classes.js';

const near = (g, r) => { let n = 0; const H = g.hero; for (const m of g.mobs.m.values()) if (!m.dead && !m.ally && Math.hypot(m.x - H.x, m.z - H.z) < r) n++; return n; };
// need: when to show it. key: the button it is about. did: done without that button. Order = what matters first.
const LESSONS = [
  { id: 'potion', key: 'potion', need: (g, H) => H.hp < H.d.maxHp * 0.45 && g.save.potions > 0 && !H.down, text: () => 'Drink a potion' },
  { id: 'dash', key: 'dash', need: (g, H, L) => L.hurt >= 2 && near(g, 7) > 0, text: () => 'Dodge. Do it when a monster raises its weapon' },
  { id: 'attack', key: 'attack', need: (g) => near(g, 7) > 0, text: () => 'Attack' },
  { id: 'rmb', key: 'rmb', need: (g, H) => g.save.kills >= 3 && near(g, 6) >= 2 && H.mp >= H.costOf('rmb'), text: (g) => CLASSES[g.save.cls].moves.rmb.name },
  { id: 'f', key: 'f', need: (g, H) => g.save.kills >= 8 && near(g, 7) >= 4 && !(H.cd.f > 0), text: (g) => `${CLASSES[g.save.cls].moves.f.name}: your strongest move. It is free, but needs time to recharge` },
  { id: 'heavy', key: 'attack', need: (g) => g.save.kills >= 12 && near(g, 9) > 0, text: () => 'Hold the attack button, then let go, for a heavy hit', did: (g, H) => H.act?.name === 'heavy' },
  { id: 'points', key: 'moves', need: (g) => (g.save.skillPts > 0 || g.save.statPts > 0) && !near(g, 14), text: () => 'You leveled up. Spend your points', did: (g, H, L, ui) => ui.isOpen },
  { id: 'walk', key: 'walk', need: (g) => !near(g, 10), text: (g, m) => (m === 'touch' ? 'Left thumb: walk' : m === 'pad' ? 'Left stick: walk' : 'Walk'), did: (g, H, L) => L.walked > 0.6 },
];
export function createLessons(ui) {
  const g = ui.game, box = ui.root.insertBefore(el('<div class="lesson" hidden><kbd></kbd><span></span></div>'), ui.root.querySelector('.winlayer')), ghost = ui.root.insertBefore(el('<div class="ghost" hidden><i></i></div>'), box), L = { hurt: 0, walked: 0 }; let cur = null, t = 0, wait = 0, area = null, lit = null, bye = 0;
  const known = () => (g.settings.taught ||= {}), done = (id) => { if (!known()[id]) g.do('setting', 'taught', { ...known(), [id]: 1 }); };
  g.on('hurt', () => { L.hurt++; }); g.on('pressed', (k) => { for (const l of LESSONS) if (l.key === k && !l.did && (cur === l || l.id === 'attack' || l.id === 'dash')) { done(l.id); if (cur === l) bye = 0.35; } });
  const light = (k) => { if (lit) lit.classList.remove('teach'); lit = k ? ui.root.querySelector(ui.mode === 'touch' ? `.tb-${k}, .corner.small .c-${k}` : `.mv[data-mv="${k}"], .corner.big .c-${k}`) : null; lit?.classList.add('teach'); };
  const label = (k) => { if (ui.mode === 'touch') return ''; if (ui.mode === 'pad') return PAD_NAMES[k] || ''; const K = keysOf(g.settings); return k === 'walk' ? ['up', 'left', 'down', 'right'].map((a) => codeName(K[a]?.[0], true)).join(' ') : codeName(K[k]?.[0]); };
  const prompt = () => !!ui.root.querySelector('.prompt:not([hidden])');
  const hide = () => { cur = null; box.hidden = ghost.hidden = true; box.classList.remove('ok'); light(null); };
  return {
    update(dt) {
      const H = g.hero, s = g.save; if (!H || !s || !g.settings.tips) { if (cur) hide(); return; } if (g.area?.id !== area) { area = g.area?.id; wait = g.area?.kind === 'town' ? 2 : 3.2; L.hurt = 0; if (cur) hide(); }
      if (Math.hypot(g.input.moveX, g.input.moveY) > 0.3) L.walked += dt; if (s.kills > 80) { if (cur) hide(); return; } if (wait > 0) { wait -= dt; return; }
      if (bye > 0) { bye -= dt; box.classList.add('ok'); if (bye <= 0) { hide(); wait = 0.8; } return; }
      const K = known(); if (cur) { t += dt; if (cur.did?.(g, H, L, ui)) { done(cur.id); if (t < 0.4) { hide(); return; } bye = 0.35; return; } if (H.down || ui.isOpen || t > 9 || prompt() || (t > (cur.id === 'walk' ? 0 : 2.5) && !cur.need(g, H, L))) { const w = cur.id === 'walk'; hide(); wait = w ? 0.2 : 2.5; } return; }
      if (H.down || ui.isOpen || prompt()) return;
      for (const l of LESSONS) if (!K[l.id] && l.need(g, H, L)) { if (l.did?.(g, H, L, ui)) { done(l.id); return; } cur = l; t = 0; const k = label(l.key); box.firstChild.textContent = k; box.firstChild.hidden = !k; box.lastChild.innerHTML = esc(l.text(g, ui.mode)); box.hidden = false; ghost.hidden = !(l.id === 'walk' && ui.mode === 'touch'); light(l.key); return; }
    },
  };
}
