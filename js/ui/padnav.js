// The controller inside menus: d-pad or left stick jumps to the nearest button, A presses, B goes back, LB/RB change tab, right stick scrolls.
// In the fight the pad belongs to the game (js/main.js); here only Start (menu), Back (map) and d-pad left (hero and bag) are read then.
const STEP = 0.17, FIRST = 0.36;
export function createPad(ui) {
  let prev = [], dir = '', wait = 0, cur = null; const down = (p, i) => !!p?.buttons[i]?.pressed;
  const padNow = () => { const l = navigator.getGamepads?.() || []; let best = null; for (const p of l) if (p && p.connected && (!best || p.timestamp > best.timestamp)) best = p; return best; };
  const all = (s) => (s ? [...s.querySelectorAll('button,input,textarea')].filter((e) => !e.disabled && !e.closest('[hidden]') && e.offsetWidth > 0 && getComputedStyle(e).visibility !== 'hidden') : []);
  function focus(e) { if (!e) return; if (cur && cur !== e) cur.classList.remove('pf'); cur = e; e.classList.add('pf'); e.focus({ preventScroll: true }); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); ui.hoverItem(e); }
  function focusFirst() { const s = ui.scope(), l = all(s); focus(s?.querySelector('.pf') || l.find((e) => e.classList.contains('go')) || l.find((e) => e.closest('.body') && !e.classList.contains('empty')) || l[0]); }
  function go(d) { const s = ui.scope(), l = all(s); if (!l.length) return; if (!cur || !s.contains(cur) || !l.includes(cur)) return focusFirst(); if (cur.type === 'range' && (d === 'l' || d === 'r')) { cur.value = +cur.value + (d === 'r' ? 0.05 : -0.05); cur.dispatchEvent(new Event('input', { bubbles: true })); return; }
    const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2, h = d === 'l' || d === 'r', sg = d === 'r' || d === 'd' ? 1 : -1; let best = null, bs = 1e9;
    for (const e of l) { if (e === cur) continue; const b = e.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2, along = (h ? bx - ax : by - ay) * sg, gap = h ? Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom)) : Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right)), off = Math.abs(h ? by - ay : bx - ax); if (along < 4) continue; const sc = along + gap * 3 + off * 0.35; if (sc < bs) { bs = sc; best = e; } }
    if (best) { focus(best); ui.sound('move'); } }
  return {
    focus, focusFirst, clear() { cur?.classList.remove('pf'); cur = null; }, anyDown() { const p = padNow(); return !!p && p.buttons.some((b) => b.pressed); },
    update(dt) {
      const p = padNow(); if (!p) return; const now = p.buttons.map((b) => b.pressed), hit = (i) => now[i] && !prev[i], ax = p.axes[0] || 0, ay = p.axes[1] || 0; if (now.some((b, i) => b && !prev[i]) || Math.hypot(ax, ay) > 0.55 || Math.hypot(p.axes[2] || 0, p.axes[3] || 0) > 0.55) ui.setMode('pad'); 
      const panel = ui.scope(), menu = ui.game.state === 'title' || !!panel;
      if (!menu) { if (hit(9)) { ui.open('pause'); } else if (hit(8)) ui.open('map'); else if (hit(14)) ui.open('hero'); prev = now; return; }
      if (!cur || !panel.contains(cur)) { if (ui.mode === 'pad') focusFirst(); }
      const d = now[14] || ax < -0.55 ? 'l' : now[15] || ax > 0.55 ? 'r' : now[12] || ay < -0.55 ? 'u' : now[13] || ay > 0.55 ? 'd' : ''; if (d !== dir) { dir = d; wait = FIRST; if (d) go(d); } else if (d && (wait -= dt) <= 0) { wait = STEP; go(d); }
      if (hit(0) && cur && panel.contains(cur)) cur.click(); else if (hit(1)) ui.back(); else if (hit(9) || (hit(8) && ui.window === 'map')) { if (ui.window) ui.close(); } else if (hit(4)) ui.cycleTab(-1); else if (hit(5)) ui.cycleTab(1); else if (hit(2) && ui.window) { cur?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true })); }
      const ry = p.axes[3] || 0; if (Math.abs(ry) > 0.3) { const s = ui.scroller(); if (s) s.scrollTop += ry * 900 * dt; } prev = now; },
  };
}
