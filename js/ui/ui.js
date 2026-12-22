// All screens of the game. createUI(game) -> { update(dt), open(name, npcId), close(), isOpen, root }.
// Who has the input: isOpen is true while a window, the title, or a question is up (the fight must then ignore keys, mouse and pad).
import { createLessons } from './lessons.js';
import { watchPictures } from './itempic.js';
import { el, esc, btn, tabs, gold, copyText } from './dom.js';
import { icon } from './icons.js';
import { loadFace } from './face.js';
import { setHeroRenderer } from './heropic.js';
import { RARITY } from '../data/items.js';
import { card } from './itemcard.js';
import { createHud } from './hud.js';
import { createTitle } from './title.js';
import { createTouch } from './touch.js';
import { createPad } from './padnav.js';
import { heroWin, movesWin, mapWin } from './win-hero.js';
import { shopWins } from './win-town.js';
import { pauseWin } from './win-menu.js';
import { actionOf, bind, FORBIDDEN, DEFAULT_KEYS } from './keys.js';

const WINS = { hero: heroWin, moves: movesWin, map: mapWin, pause: pauseWin, ...shopWins };
const ALIAS = { bag: 'hero', inventory: 'hero', gear: 'hero', stats: 'hero', skills: 'moves', menu: 'pause', settings: 'pause', waypoint: 'travel', waypoints: 'travel', bounties: 'warden', bounty: 'warden', chest: 'stash', smith: 'brannoc' };
const SELF = [['hero', 'Hero', 'hero'], ['moves', 'Moves', 'book'], ['map', 'Map', 'map'], ['pause', 'Menu', 'menu']];
const WINKEYS = { hero: 'hero', moves: 'moves', map: 'map' };

const ART = 'icons window stone card leather niche plate plate-on btn btn-go btn-bad slots cell sig thumb strike grip trough boss fills mapring vial-hp vial-mp liquid-hp liquid-mp key tag badge knob pips arrows line rule parchment pad phone'.split(' '); ART.keep = [];
export function createUI(game) {
  const root = document.getElementById('ui') || document.body.appendChild(el('<div id="ui"></div>')); watchPictures(root); if (game.world?.renderer) setHeroRenderer(game.world.renderer);
  for (const n of ART) { const i = new Image(); i.src = new URL(`../../assets/ui/${n}.webp`, import.meta.url).href; ART.keep.push(i); } // painted pieces are there before a screen needs them
  RARITY.forEach((r, i) => document.documentElement.style.setProperty('--r' + i, r.color));
  loadFace().then(() => { document.documentElement.classList.add('faced'); ui.title.redraw(); });
  const layer = root.appendChild(el('<div class="winlayer" hidden></div>')), cardEl = root.appendChild(el('<div class="icard" hidden></div>')), askEl = root.appendChild(el('<div class="ask" hidden></div>')), turnEl = root.appendChild(el(`<div class="turn"><div>${icon('turn')}<h2>Turn your phone sideways</h2><p>There is not enough room this way.</p></div></div>`));
  let win = null, st = {}, npc = null, body = null, dirty = false, pinned = null, hoverUid = null, askCb = null, lastTap = { v: '', t: 0 }, grace = false, state = null;
  const mem = {}; // each window remembers its tab

  const ui = {
    root, game, mode: 'kb', get isOpen() { return !!win || !askEl.hidden || game.state !== 'play' || grace; }, get window() { return win?.id || null; }, get st() { return st; }, get npc() { return npc; },
    do(name, ...a) { const r = game.do(name, ...a); if (typeof r === 'string') { ui.toast(r, 'bad'); ui.sound('no'); return false; } ui.sound('click'); dirty = true; return r === undefined ? true : r; },
    sound(n) { game.sound?.('ui_' + n); },
    toast(t, k) { ui.hud.toast(t, k); },
    open(name, id) {
      name = (id && WINS[id] ? id : ALIAS[name] || name) || 'hero'; if (name === 'shop' || name === 'npc') name = id; const W = WINS[name]; if (!W || game.state !== 'play') return; if (win?.id !== name) ui.sound('open');
      unpin(); if (win) win.off?.(ui); win = { ...W, id: name }; npc = id || null; st = mem[name] = { tab: W.tabs?.(ui)[0][0], ...mem[name], sel: null, ...(W.fresh || {}) }; frame(); W.on?.(ui, st); layer.hidden = false; root.classList.add('win-open'); document.documentElement.classList.add('in-menu'); ui.touch.reset(); if (ui.mode === 'pad') ui.pad.focusFirst(); },
    close() { if (!askEl.hidden) return ui.answer(false); if (pinned) return unpin(); if (!win) return; win.off?.(ui); win = null; layer.hidden = true; layer.innerHTML = ''; body = null; root.classList.remove('win-open'); document.documentElement.classList.remove('in-menu'); hideCard(); ui.sound('close'); if (ui.mode === 'pad') { grace = true; } },
    shut() { unpin(); askEl.hidden = true; if (win) ui.close(); }, back() { if (!askEl.hidden || pinned || win) ui.close(); else if (game.state === 'title') ui.title.back(); },
    toggle(name) { if (win?.id === name) { unpin(); ui.close(); } else ui.open(name); },
    refresh() { dirty = true; }, setTab(t) { if (st.tab !== t) { st.tab = t; st.sel = null; unpin(); frame(); ui.sound('tab'); } },
    /** A yes/no question in the middle of the screen. */
    ask(text, yes, cb, o = {}) { hideCard(); askCb = cb; askEl.innerHTML = `<div class="slab small"><h3>${text}</h3>${o.sub ? `<p>${o.sub}</p>` : ''}<div class="row">${btn(o.no || 'No', 'no')}${btn(yes, 'yes', '', o.bad ? 'bad' : 'go')}</div></div>`; askEl.hidden = false; if (ui.mode === 'pad') ui.pad.focusFirst(); },
    answer(y) { askEl.hidden = true; const f = askCb; askCb = null; if (y) f?.(); }, find, copy(t, msg = 'Copied') { copyText(t).then((ok) => ui.toast(ok ? msg : 'Could not copy. Select the text and copy it yourself.', ok ? 'good' : 'bad')); },
    /** The part of the screen the controller walks through right now. */
    scope() { return !askEl.hidden ? askEl : pinned ? cardEl : win ? layer : game.state === 'title' ? ui.title.el : ui.hud.panel(); }, scroller() { return layer.querySelector('.scroll') || ui.title.el.querySelector('.scroll'); },
    cycleTab(d) { const l = layer.querySelectorAll('header .tab'); const a = [...l], i = a.findIndex((t) => t.classList.contains('on')); if (a.length) { a[(i + d + a.length) % a.length].click(); ui.pad.focusFirst(); } }, layout, hideCard, fullscreen,
    update(dt) {
      if (game.state !== state) { const was = state; state = game.state; root.dataset.state = state; document.documentElement.dataset.state = state; if (state !== 'play') ui.shut(); if (state === 'title') ui.title.show(); else if (was === 'title') ui.title.hide(); }
      ui.pad.update(dt); if (grace && !ui.pad.anyDown()) grace = false; if (state === 'play') { ui.hud.update(dt); ui.touch.update(dt); ui.lessons.update(dt); } else if (state === 'loading') ui.hud.loading(); else ui.title.update(dt);
      if (win) { if (dirty) { dirty = false; render(); } win.tick?.(ui, st, dt, body); } else dirty = false; },
  };
  ui.hud = createHud(ui); ui.title = createTitle(ui); ui.touch = createTouch(ui); ui.pad = createPad(ui); ui.lessons = createLessons(ui);

  // ---- windows
  function frame() {
    const self = SELF.some(([k]) => k === win.id), nav = self ? SELF.map(([k, n]) => [k, n, badge(k)]) : win.tabs ? win.tabs(ui).map((t) => t) : null;
    layer.innerHTML = `<div class="slab win w-${win.id}"><header>${self ? '' : `<h2>${win.face ? `<b class="face" style="background-image:url(assets/ui/face-${win.face}.webp)"></b>` : win.icon ? `<i>${icon(win.icon)}</i>` : ''}${esc(win.title(ui))}</h2>`}${nav ? tabs(nav, self ? win.id : st.tab, self ? 'goto' : 'tab') : '<i></i>'}<span class="purse"></span><button class="x" data-a="close" aria-label="Close">${icon('close')}</button></header><div class="body"></div></div>`;
    body = layer.querySelector('.body'); body._h = null; render();
  }
  function badge(k) { const s = game.save; if (!s) return 0; return k === 'hero' ? s.statPts || 0 : k === 'moves' ? s.skillPts || 0 : 0; }
  function render() {
    if (!win || !body) return; const h = win.html(ui, st); layer.querySelector('.purse').innerHTML = win.id === 'pause' || win.id === 'map' ? '' : gold(game.save?.gold); 
    if (body._h !== h) { const k = document.activeElement?.dataset?.k, inBody = body.contains(document.activeElement), sc = [...body.querySelectorAll('.scroll')].map((e) => e.scrollTop); body.innerHTML = h; body._h = h; [...body.querySelectorAll('.scroll')].forEach((e, i) => { e.scrollTop = sc[i] || 0; }); if (inBody && k && ui.mode === 'pad') { const f = body.querySelector(`[data-k="${CSS.escape(k)}"]`); if (f) ui.pad.focus(f); else ui.pad.focusFirst(); } win.draw?.(ui, st, body); }
    layer.querySelectorAll('header .tab').forEach((t) => { if (t.dataset.a === 'goto') { const b = badge(t.dataset.v), e = t.querySelector('em'); if (b && !e) t.insertAdjacentHTML('beforeend', `<em>${b}</em>`); else if (e) { if (b) e.textContent = b; else e.remove(); } } });
    if (pinned && !find(pinned)) unpin(); else if (pinned) pin(pinned);
  }
  function find(uid) { const s = game.save; if (!s || !uid) return null; for (const k in s.gear) if (s.gear[k]?.uid === uid) return s.gear[k]; return s.bag.find((i) => i.uid === uid) || win?.items?.(ui, st).find((i) => i && i.uid === uid) || null; }

  // ---- the item card: shown on hover, or pinned with its buttons after a click or tap
  function place(anchor) {
    cardEl.hidden = false; const a = anchor.getBoundingClientRect(), w = cardEl.offsetWidth, h = cardEl.offsetHeight, W = innerWidth, H = innerHeight, m = 8; let x = a.right + m; if (x + w > W - m) x = a.left - w - m; if (x < m) x = Math.max(m, Math.min(W - w - m, a.left + a.width / 2 - w / 2));
    const y = Math.max(m, Math.min(H - h - m, a.top + a.height / 2 - h * 0.35)); cardEl.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; }
  const anchorOf = (uid) => layer.querySelector(`[data-tip="${CSS.escape(uid)}"]`);
  function show(uid, anchor) { const it = find(uid); if (!it) return hideCard(); cardEl.className = 'icard slab'; cardEl.innerHTML = card(it, { hero: game.save, foot: win?.foot ? `<div class="ifoot">${win.foot(ui, st, it, ui.mode !== 'kb') || ''}</div>` : '' }); place(anchor); hoverUid = uid; }
  function tipText(t, anchor) { cardEl.className = 'icard slab tip'; cardEl.innerHTML = `<p>${esc(t)}</p>`; place(anchor); hoverUid = '*'; }
  function pin(uid) { const a = anchorOf(uid); if (!a) return unpin(); layer.querySelectorAll('.slot.sel').forEach((e) => e.classList.remove('sel')); a.classList.add('sel'); pinned = uid; show(uid, a); if (cardEl.hidden) return; cardEl.classList.add('pinned'); if (ui.mode === 'pad') { const b = cardEl.querySelector('.btn:not(.off)'); if (b && document.activeElement !== b) ui.pad.focus(b); } }
  function unpin() { if (!pinned) return hideCard(); const a = anchorOf(pinned); pinned = null; layer.querySelectorAll('.slot.sel').forEach((e) => e.classList.remove('sel')); hideCard(); if (a && ui.mode === 'pad') ui.pad.focus(a); }
  function hideCard() { if (pinned) return; cardEl.hidden = true; hoverUid = null; }
  ui.hoverItem = (e) => { if (pinned) return; if (e?.dataset?.tip && (win?.cards ?? true) && find(e.dataset.tip)) show(e.dataset.tip, e); else if (e?.dataset?.say) tipText(e.dataset.say, e); else hideCard(); }; ui.unpin = unpin;

  // ---- one place for every click and tap
  root.addEventListener('click', (ev) => {
    const t = ev.target.closest('[data-a]'); if (!t || !root.contains(t)) { if (pinned && !ev.target.closest('.icard')) unpin(); return; } const a = t.dataset.a, v = t.dataset.v; if (t.getAttribute('aria-disabled') === 'true') { ui.sound('no'); return; }
    if (a === 'close') { unpin(); return ui.close(); } if (a === 'yes') return ui.answer(true); if (a === 'no') return ui.answer(false); if (a === 'open') return ui.toggle(v);
    if (askEl.contains(t)) return; if (game.state === 'title') return ui.title.act(a, v, t); if (a === 'goto') return v !== win?.id && ui.open(v); if (a === 'tab') return ui.setTab(v);
    if (a === 'item' && win) { const now = performance.now(), it = find(v); if (!it) return; if (win.tap?.(ui, st, it)) return; if (lastTap.v === v && now - lastTap.t < 420) { lastTap.t = 0; unpin(); hideCard(); win.quick?.(ui, st, it); return; } lastTap = { v, t: now }; if (pinned === v) return unpin(); if (it.isNew) { it.isNew = false; t.classList.remove('new'); } pin(v); return; }
    if (win?.act?.[a]) { win.act[a](ui, v, st, t); dirty = true; return; } if (ui.hud.act(a, v, t)) return; if (settingAct(ui, a, v)) dirty = true;
  });
  root.addEventListener('contextmenu', (e) => { e.preventDefault(); const t = e.target.closest('[data-a="item"]'); if (t && win && ui.mode !== 'touch') { const it = find(t.dataset.v); if (it) { unpin(); hideCard(); win.quick?.(ui, st, it); } } });
  root.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse' || ui.mode !== 'kb' || pinned) return; const t = e.target.closest?.('[data-tip],[data-say]'); if (t) { if (t.dataset.tip !== hoverUid || t.dataset.say) ui.hoverItem(t); } else if (!e.target.closest?.('.icard')) hideCard(); });
  root.addEventListener('input', (e) => { const k = e.target.dataset?.set; if (k) { game.do('setting', k, +e.target.value); e.target.style.setProperty('--v', e.target.value); const o = e.target.parentElement.querySelector('output'); if (o) o.textContent = Math.round(e.target.value * 100); } ui.title.input(e); });
  for (const t of ['pointerdown', 'mousedown', 'wheel', 'keyup']) root.addEventListener(t, (e) => { if (e.target.closest('.slab,.ttl,.btn,input,textarea')) e.stopPropagation(); }, { passive: true });

  // ---- a new key for an action: the next key or mouse button pressed is it
  let catching = null; const redrawAll = () => { ui.hud.labels(); if (body) { body._h = null; dirty = true; } ui.title.redraw(true); };
  function catchKey(code) { const a = catching; catching = null; ui.catching = null; if (code) { game.do('setting', 'keys', bind(game.settings, a, code)); ui.sound('click'); } redrawAll(); }
  ui.rebind = (a) => { catching = ui.catching = a; redrawAll(); }; ui.resetKeys = () => { game.do('setting', 'keys', { ...DEFAULT_KEYS }); redrawAll(); };
  addEventListener('mousedown', (e) => { if (!catching) return; e.preventDefault(); e.stopPropagation(); swallow = performance.now() + 400; catchKey('Mouse' + e.button); }, true); let swallow = 0; for (const t of ['click', 'auxclick', 'contextmenu', 'mouseup']) addEventListener(t, (e) => { if (performance.now() < swallow) { e.preventDefault(); e.stopPropagation(); } }, true);
  // ---- which input is in use: labels and layout follow it
  function setMode(m) { if (ui.mode === m) return; ui.mode = m; for (const k of ['kb', 'touch', 'pad']) root.classList.toggle('m-' + k, k === m); layout(); if (m !== 'pad') ui.pad.clear(); ui.hud.labels(); dirty = true; if (body) body._h = null; ui.title.redraw(true); }
  ui.setMode = setMode;
  function layout() { const w = innerWidth, h = innerHeight, small = ui.mode === 'touch' || h < 520, u = small ? Math.min(w / 55.4, h / 31.1) : Math.min(w / 74, h / 41.5); document.documentElement.style.fontSize = Math.max(8, Math.min(small ? 21 : 36, u)).toFixed(2) + 'px'; root.classList.toggle('compact', small); root.style.setProperty('--ts', game.settings?.touchSize || 1); if (body) { body._h = null; dirty = true; } if (pinned) unpin(); }
  addEventListener('resize', layout);
  addEventListener('pointerdown', (e) => setMode(e.pointerType === 'mouse' ? 'kb' : 'touch'), true); addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && ui.mode !== 'kb' && Math.abs(e.movementX) + Math.abs(e.movementY) > 3) setMode('kb'); }, { capture: true, passive: true });
  addEventListener('keydown', (e) => {
    if (catching) { e.preventDefault(); e.stopPropagation(); if (e.code === 'Escape') catchKey(null); else if (!FORBIDDEN.has(e.code)) catchKey(e.code); return; }
    const typing = /INPUT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'range'; if (!e.isTrusted && !e.detail?.test && ui.mode === 'touch') return; if (ui.mode !== 'kb') setMode('kb');
    if (typing) { if (e.code === 'Escape') e.target.blur(); else if (e.code === 'Enter') ui.title.enter(); e.stopPropagation(); return; } if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape') { if (!askEl.hidden || pinned || win) ui.close(); else if (game.state === 'title') ui.title.back(); else if (game.state === 'play') ui.open('pause'); e.preventDefault(); return; }
    if (!askEl.hidden) { if (e.code === 'Enter') ui.answer(true); return; } const k = WINKEYS[actionOf(game.settings, e.code)]; if (k && game.state === 'play') { e.preventDefault(); unpin(); ui.toggle(k); } if (game.state === 'title' && e.code === 'Enter') ui.title.enter(); }, true);
  document.addEventListener('gesturestart', (e) => e.preventDefault()); root.addEventListener('touchmove', (e) => { if (!e.target.closest('.scroll,input,textarea')) e.preventDefault(); }, { passive: false }); let lastEnd = 0; root.addEventListener('touchend', (e) => { const n = Date.now(); if (n - lastEnd < 320 && !e.target.closest('input,textarea,[data-a]')) e.preventDefault(); lastEnd = n; }, { passive: false });
  function fullscreen(on) { const d = document, r = d.documentElement; try { if (on === false || d.fullscreenElement) d.exitFullscreen?.(); else { const p = (r.requestFullscreen || r.webkitRequestFullscreen)?.call(r, { navigationUI: 'hide' }); p?.then?.(() => screen.orientation?.lock?.('landscape').catch(() => {}), () => {}); } } catch { /* not allowed here */ } }

  // ---- the game speaks up
  game.on('open', (n, id) => ui.open(n, id)); game.on('close', () => { unpin(); ui.close(); }); for (const e of ['gear', 'save', 'party', 'gold', 'level']) game.on(e, () => { dirty = true; if (game.state === 'title') ui.title.refresh(); }); game.on('error', (t) => { if (!ui.title.fail(t)) ui.toast(t, 'bad'); });
  const q = new URLSearchParams(location.search); const coarse = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches; root.classList.add('m-kb'); if (q.get('touch') === '1' || coarse) setMode('touch'); layout(); ui.hud.labels();
  return ui;
}
/** Settings are changed the same way on the title and in the pause menu. */
export function settingAct(ui, a, v) { if (a !== 'set') { if (a === 'bind') { ui.rebind(v); return true; } if (a === 'keysback') { ui.resetKeys(); return true; } if (a === 'full') { ui.fullscreen(); return true; } return false; } const [k, raw] = v.split('='), val = raw === 'true' ? true : raw === 'false' ? false : isNaN(+raw) ? raw : +raw; ui.game.do('setting', k, val); ui.sound('click'); if (k === 'touchSize') ui.layout(); return true; }
