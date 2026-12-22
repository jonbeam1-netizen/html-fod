// Thumb controls. Left side: a stick that appears where the thumb lands. Right side: attack (hold = charge, the ring round it fills; slide = aim), dash, jump,
// block (hold; only with a shield) close to it, and in a wider arc the potion, three moves and the signature (tap = use, slide = aim, let go = use; slide back to the middle = no aim).
// Talks only to game.input: moveX/moveY (x right, y DOWN the screen = +z), aimX/aimY the same way, aimOn, press(name), release(name).
import { el, writer } from './dom.js';
import { icon } from './icons.js';
import { CLASSES } from '../data/classes.js';
import { FAMILIES } from '../data/items.js';
/** A shield is worn and the weapon leaves a hand for it. */
const canBlock = (s) => s.gear.offhand?.fam === 'shield' && !(s.gear.weapon && FAMILIES[s.gear.weapon.fam].hands === 2);
export function createTouch(ui) {
  const game = ui.game, w = writer(), inp = () => game.input || {};
  const B = (k, c = '') => `<div class="tb ${c} tb-${k}" data-t="${k}"><div class="face"><i class="need"></i><span class="pic"></span><i class="sweep"></i></div><b class="cd"></b><i class="ch"></i></div>`;
  const root = ui.root.insertBefore(el(`<div class="touch"><div class="zone"></div><div class="stick"><i></i></div><div class="right"><div class="tring"></div>${B('attack')}${B('dash')}${B('jump')}${B('block')}${['rmb', 'q', 'r', 'f'].map((k) => B(k, 'mvb')).join('')}${B('potion', 'tiny')}</div><div class="aim"><i></i></div></div>`), ui.root.querySelector('.winlayer'));
  const zone = root.querySelector('.zone'), stick = root.querySelector('.stick'), knob = stick.firstChild, aim = root.querySelector('.aim'), b = Object.fromEntries([...root.querySelectorAll('.tb')].map((e) => [e.dataset.t, { e, name: e.dataset.t, pic: e.querySelector('.pic'), sweep: e.querySelector('.sweep'), need: e.querySelector('.need'), cd: e.querySelector('.cd'), ch: e.querySelector('.ch') }]));
  let mover = null; const held = new Map(), later = []; let cls = '', tick = 0, aimOff = 0; const tring = root.querySelector('.tring');
  const rem = () => parseFloat(document.documentElement.style.fontSize) || 12;
  function moveTo(x, y) { const R = 4.2 * rem() * (game.settings?.touchSize || 1); let dx = x - mover.x, dy = y - mover.y; const d = Math.hypot(dx, dy); if (d > R * 1.35) { const k = (d - R * 1.35) / d; mover.x += dx * k; mover.y += dy * k; dx -= dx * k; dy -= dy * k; stick.style.transform = `translate(${mover.x}px,${mover.y}px)`; } // the base follows a thumb that slides far
    const l = Math.hypot(dx, dy) || 1, m = Math.min(1, l / R), dead = 0.16, v = m < dead ? 0 : (m - dead) / (1 - dead); const i = inp(); i.moveX = dx / l * v; i.moveY = dy / l * v; const q = Math.min(l, R); knob.style.transform = `translate(${dx / l * q}px,${dy / l * q}px)`; }
  function endMove() { mover = null; stick.classList.remove('on'); const i = inp(); i.moveX = 0; i.moveY = 0; }
  const setAim = (h) => { const i = inp(); if (h && h.aimed) { aimOff = 0; i.aimX = h.ax; i.aimY = h.ay; i.aimOn = true; } else aimOff = 0.12; }; // the aim stays a moment, so the blow that was just let go still sees it
  const showAim = (h) => { if (!h || !h.aimed) { aim.classList.remove('on'); return; } const r = h.b.e.getBoundingClientRect(); aim.classList.add('on'); aim.style.transform = `translate(${r.left + r.width / 2}px,${r.top + r.height / 2}px) rotate(${Math.atan2(h.ay, h.ax)}rad)`; };
  function fire(name) { const i = inp(); i.press?.(name); later.push({ name, t: 0.09 }); }
  zone.addEventListener('pointerdown', (e) => { if (mover || e.pointerType === 'mouse' && false) return; e.preventDefault(); mover = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { zone.setPointerCapture(e.pointerId); } catch { /* already gone */ } stick.classList.add('on'); stick.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; moveTo(e.clientX, e.clientY); });
  zone.addEventListener('pointermove', (e) => { if (mover && e.pointerId === mover.id) moveTo(e.clientX, e.clientY); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, (e) => { if (mover && e.pointerId === mover.id) endMove(); });
  for (const k in b) { const o = b[k], E = o.e, hold = k === 'attack' || k === 'block', aims = hold || E.classList.contains('mvb');
    E.addEventListener('pointerdown', (e) => { e.preventDefault(); for (const h of held.values()) if (h.b === o) return; try { E.setPointerCapture(e.pointerId); } catch { /* already gone */ } const h = { b: o, x: e.clientX, y: e.clientY, aimed: false, ax: 0, ay: 1 }; held.set(e.pointerId, h); E.classList.add('on'); if (hold) inp().press?.(k); else if (!aims) fire(k); if (game.settings?.buzz) navigator.vibrate?.(8); });
    E.addEventListener('pointermove', (e) => { const h = held.get(e.pointerId); if (!h || !aims) return; const dx = e.clientX - h.x, dy = e.clientY - h.y, d = Math.hypot(dx, dy), min = 1.5 * rem(); h.aimed = d > (h.aimed ? min * 0.7 : min); if (h.aimed) { h.ax = dx / d; h.ay = dy / d; } setAim(h); showAim(h); E.classList.toggle('aiming', h.aimed); });
    const up = (e, ok) => { const h = held.get(e.pointerId); if (!h || h.b !== o) return; held.delete(e.pointerId); E.classList.remove('on', 'aiming'); showAim(null); if (hold) inp().release?.(k); else if (aims && ok) { if (h.aimed) { setAim(h); } else inp().aimOn = false; fire(k); } if (aims) setAim(null); };
    E.addEventListener('pointerup', (e) => up(e, true)); E.addEventListener('pointercancel', (e) => up(e, false)); E.addEventListener('lostpointercapture', (e) => up(e, false)); }
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  function reset() { if (mover) endMove(); for (const [, h] of held) { h.b.e.classList.remove('on', 'aiming'); if (h.b.name === 'attack' || h.b.name === 'block') inp().release?.(h.b.name); } held.clear(); for (const l of later) inp().release?.(l.name); later.length = 0; if (game.input) game.input.aimOn = false; showAim(null); }
  addEventListener('blur', reset); document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
  return {
    reset, update(dt) {
      if (ui.mode !== 'touch') { if (mover || held.size) reset(); return; } for (let i = later.length - 1; i >= 0; i--) if ((later[i].t -= dt) <= 0) { inp().release?.(later[i].name); later.splice(i, 1); } if (aimOff > 0 && (aimOff -= dt) <= 0) { const h = [...held.values()].find((x) => x.aimed); if (h) setAim(h); else inp().aimOn = false; }
      const s = game.save, rt = game.rt; if (!s || !rt) return; if (cls !== s.cls) { cls = s.cls; for (const k of ['rmb', 'q', 'r', 'f']) b[k].pic.innerHTML = icon(CLASSES[cls].moves[k].icon); b.dash.pic.innerHTML = icon('dash2'); b.potion.pic.innerHTML = icon('potion'); b.jump.pic.innerHTML = icon('jump'); b.block.pic.innerHTML = icon('shield'); }
      w.html(b.attack.pic, icon(s.gear.weapon?.fam || 'sword')); w.cls(root, 'gone', !!rt.down); w.cls(b.block.e, 'show', canBlock(s)); w.cls(b.block.e, 'held', !!rt.block); const c = rt.charge || 0; w.css(tring, '--p', Math.round(c * 40) / 40); w.cls(tring, 'charged', !!rt.charged);
      tick -= dt; if (tick > 0) return; tick = 0.05; // the pictures copy what the bar on a PC would show
      for (const k of ['rmb', 'q', 'r', 'f']) { const c = rt.cds?.[k] || {}, rank = s.ranks[k] || 0, sig = k === 'f', p = !rank ? 0 : sig ? 1 - (rt.sig ?? 0) : c.left > 0 && c.total > 1 ? Math.min(1, c.left / c.total) : 0, block = sig ? p > 0.001 : p > 0 && ((c.max ?? 1) < 2 || c.charges < 1), o = b[k]; w.css(o.sweep, '--p', Math.round(p * 48) / 48); w.cls(o.e, 'wait', block); w.cls(o.e, 'locked', !rank); const cost = c.cost ?? CLASSES[s.cls].moves[k].mana * (s.cls === 'battlemage' && k === 'rmb' && s.forks?.rmb?.[4] === 'b' ? 0.5 : 1), dry = !!rank && !sig && cost > rt.mp + 0.01; w.cls(o.e, 'dry', dry); w.css(o.need, 'transform', dry ? `translateY(${100 - Math.floor(rt.mp / cost * 25) * 4}%)` : 'translateY(110%)'); w.text(o.cd, block && c.left > 0.95 ? String(Math.ceil(c.left)) : ''); w.text(o.ch, (c.max ?? 1) > 1 ? String(c.charges) : ''); if (sig) w.cls(o.e, 'full', !!rank && !block); }
      const pot = rt.potions ?? s.potions ?? 0; w.text(b.potion.ch, String(pot)); w.cls(b.potion.e, 'locked', !pot); const D = rt.dash || {}; w.text(b.dash.ch, D.max > 1 ? String(D.charges) : ''); w.css(b.dash.sweep, '--p', D.left > 0 ? Math.round(Math.min(1, D.left / (D.total || 1.2)) * 24) / 24 : 0); w.cls(b.dash.e, 'wait', D.left > 0 && (D.charges ?? 1) < 1);
    },
  };
}
