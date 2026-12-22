// What you see while you play: life and mana, moves, map, friends, boss, words that come and go, and the panels for falling and for winning.
// Runs every frame beside the 3D game, so every write goes through writer() and only happens when a value changed.
import { OMENS } from '../data/omens.js';
import { el, esc, btn, writer, num, rarColor, rule } from './dom.js';
import { icon, itemIcon, ICONS } from './icons.js';
import { portrait, figure } from './portraits.js';
import { CLASSES, MOVE_KEYS } from '../data/classes.js';
import { xpNext } from '../data/stats.js';
import { BOSSES } from '../data/levels.js';
import { Sheet, drawMap } from './map.js';
import { keysOf, codeName, PAD_NAMES } from './keys.js';

const BUFF_ICON = { wrath: 'sword', haste: 'swift', stone: 'hide', greed: 'gold', rage: 'rage', guard: 'guard', empowered: 'empowered', clearmind: 'orb', clear: 'orb', shell: 'hide', runeshell: 'hide', unshaken: 'sword', arrows: 'arrowstorm', bounce: 'leap', windrun: 'swift', wolf: 'swift', wolfmoon: 'swift', shadow: 'blink', arrowstorm: 'arrowstorm', storm: 'storm', bladerain: 'bladerain', starfall: 'starfall', wind: 'swift' };
const MOVES = ['rmb', 'q', 'r', 'f'];
const slide = (q) => `translateX(${((Math.max(0, Math.min(1, q)) - 1) * 100).toFixed(1)}%)`; // bars are filled by pushing the painted filling in from the left, so it is never squeezed
export function createHud(ui) {
  const game = ui.game, w = writer();
  const vial = (k) => `<div class="vial ${k}"><div class="glass"><i class="lag"></i><i class="liq"></i></div><i class="cage"></i><b class="v"></b><small></small></div>`;
  const cell = (k, c = '') => `<div class="mv ${c}" data-mv="${k}"><div class="face"><i class="need"></i><span class="pic"></span><i class="sweep"></i></div><b class="cd"></b><i class="ch"></i><kbd></kbd></div>`;
  const root = ui.root.insertBefore(el(`<div class="hud"><div class="vig"></div><div class="hurt"></div>
<div class="tl"><div class="vit"><span class="lvl"></span><div><div class="bar hp"><i class="lag"></i><i class="liq"></i><b></b></div><div class="bar mp"><i class="liq"></i><b></b></div></div></div><div class="corner small"></div><div class="party"></div></div>
<div class="tc"><div class="boss" hidden><h3></h3><div class="bbar"><div><i class="lag"></i><i class="liq"></i></div><u></u><u></u></div></div><div class="champ" hidden><h4><b></b><span></span></h4><div class="bar"><i class="lag"></i><i class="liq"></i></div><small></small></div><p class="net" hidden></p></div>
<div class="tr"><button class="mini" data-a="open" data-v="map" aria-label="Map"><canvas></canvas></button><p class="obj"></p></div>
<div class="buffs"></div><button class="prompt" data-a="use" hidden><kbd></kbd><span></span></button>
<div class="bc">${vial('hp')}<div class="mid"><div class="mvs">${cell('potion', 'sm')}${MOVES.map((k) => cell(k, k === 'f' ? 'sig' : '')).join('')}${cell('dash', 'sm')}</div><div class="xp"><div><i></i></div><b></b></div></div>${vial('mp')}</div>
<div class="corner big"></div><div class="center"></div><div class="panel" hidden></div><div class="load" hidden><div>${icon('exit')}<h2></h2>${rule()}<p></p><i class="beads"><b></b><b></b><b></b></i></div></div></div>`), ui.root.firstChild);
  const $ = (s) => root.querySelector(s), E = { tl: $('.tl'), party: $('.party'), boss: $('.boss'), champ: $('.champ'), net: $('.net'), obj: $('.obj'), mini: $('.mini canvas'), toasts: ui.root.appendChild(el('<div class="toasts"></div>')), buffs: $('.buffs'), prompt: $('.prompt'), center: $('.center'), panel: $('.panel'), load: $('.load'), vig: $('.vig'), hurt: $('.hurt') };
  const mv = Object.fromEntries([...root.querySelectorAll('.mv')].map((e) => [e.dataset.mv, { e, pic: e.querySelector('.pic'), cd: e.querySelector('.cd'), ch: e.querySelector('.ch'), sweep: e.querySelector('.sweep'), need: e.querySelector('.need'), kbd: e.querySelector('kbd'), p: 0 }]));
  const corner = [['portal', 'portal', 'Portal'], ['hero', 'bag', 'Hero'], ['moves', 'book', 'Moves'], ['map', 'map', 'Map'], ['pause', 'menu', 'Menu']];
  for (const c of root.querySelectorAll('.corner')) c.innerHTML = corner.map(([a, i, n]) => `<button data-a="${a === 'portal' ? 'portal' : 'open'}" data-v="${a}" class="cb c-${a}" aria-label="${n}">${icon(i)}<kbd data-key="${a}"></kbd><em hidden></em></button>`).join('');
  const em = { hero: root.querySelectorAll('.c-hero em'), moves: root.querySelectorAll('.c-moves em') };
  const hp = [...root.querySelectorAll('.vial.hp,.bar.hp')], mp = [...root.querySelectorAll('.vial.mp,.bar.mp')], fills = (l) => l.map((e) => ({ e, liq: e.querySelector('.liq'), lag: e.querySelector('.lag'), b: e.querySelector('b'), y: e.classList.contains('vial') })); const HP = fills(hp), MP = fills(mp);
  const sheet = new Sheet('dark', 10); let tMap = 0, tSlow = 0, panelKey = '', partyKey = '', buffKey = '', cls = '', goldN = 0, goldT = 0, goldEl = null, ended = false, bossId = null, champId = null;

  const fill = (F, v, max) => { const p = Math.max(0, Math.min(1, max ? v / max : 0)), q = Math.round(p * 200) / 200; for (const f of F) { const t = f.y ? `translateY(${((1 - q) * 100).toFixed(1)}%)` : slide(q); w.css(f.liq, 'transform', t); if (f.lag) w.css(f.lag, 'transform', t); w.text(f.b, String(Math.max(v > 0 ? 1 : 0, Math.round(v)))); if (f.y) w.text(f.e.querySelector('small'), ''); } return p; };
  const keyName = (k) => (ui.mode === 'pad' ? PAD_NAMES[k] ?? '' : ui.mode === 'touch' ? '' : k === 'pause' ? 'Esc' : codeName(keysOf(game.settings)[k]?.[0], true));
  function labels() { for (const k in mv) w.text(mv[k].kbd, keyName(k)); w.text(E.prompt.querySelector('kbd'), keyName('interact')); for (const e of root.querySelectorAll('.corner.big kbd')) w.text(e, keyName(e.dataset.key)); cls = ''; }
  function moveCell(k, rt, s) {
    const m = mv[k], c = rt.cds?.[k] || {}, rank = s.ranks[k] || 0, sig = k === 'f'; w.cls(m.e, 'locked', !rank);
    let p = 0, left = 0; const chg = c.charges ?? 1, max = c.max ?? 1; if (sig) { p = rank ? 1 - (rt.sig ?? 0) : 0; left = c.left || 0; } else if (c.left > 0 && c.total > 1) { p = Math.min(1, c.left / c.total); left = c.left; }
    const block = sig ? p > 0.001 : p > 0 && (max < 2 || chg < 1), q = Math.round(p * 64) / 64; w.css(m.sweep, '--p', q); w.cls(m.e, 'wait', block); w.text(m.cd, block && left > 0.95 ? String(Math.ceil(left)) : '');
    const cost = c.cost ?? moveCost(s, k); const dry = rank && !sig && cost > rt.mp + 0.01; w.cls(m.e, 'dry', dry); w.css(m.need, 'transform', dry ? `translateY(${(100 - Math.floor(rt.mp / cost * 25) * 4)}%)` : 'translateY(110%)'); const stop = block || dry; if (m.block && !stop && rank) pop(m.e, 'rdy'); m.block = stop; w.text(m.ch, max > 1 ? String(chg) : ''); if (sig) w.cls(m.e, 'full', rank && !block); return m; }
  const moveCost = (s, k) => (CLASSES[s.cls].moves[k].mana || 0) * (s.cls === 'battlemage' && k === 'rmb' && s.forks?.rmb?.[4] === 'b' ? 0.5 : 1);
  const pop = (e, c) => { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); };

  // ---- words that come and go
  function toast(text, kind = 'info', html) { const t = el(`<div class="toast t-${kind}">${html || esc(text)}</div>`); if (!html) for (const o of E.toasts.children) if (o.textContent === String(text)) o.remove(); E.toasts.prepend(t); while (E.toasts.children.length > (root.closest('.compact') ? 3 : 6)) E.toasts.lastChild.remove(); const life = kind === 'leg' ? 7000 : kind === 'bad' || kind === 'good' ? 3400 : 3000; setTimeout(() => t.classList.add('out'), life); setTimeout(() => t.remove(), life + 350); return t; }
  function banner(html, cl, ms) { E.center.innerHTML = ''; const b = el(`<div class="banner ${cl}">${html}</div>`); E.center.append(b); setTimeout(() => b.classList.add('out'), ms); setTimeout(() => b.remove(), ms + 500); }
  game.on('toast', (t, k) => toast(t, k === 'error' ? 'bad' : k || 'info'));
  game.on('loot', (it) => { if (it) toast('', it.rar === 3 ? 'leg' : 'loot', `<span style="color:${rarColor(it.rar)}">${icon(itemIcon(it))}<b>${esc(it.name)}</b></span>`); });
  game.on('gold', (n) => { if (!(n > 0) || game.state !== 'play') return; const now = performance.now(); if (goldEl?.isConnected && !goldEl.classList.contains('out') && now - goldT < 1400) goldN += n; else { goldN = n; goldEl = toast('', 'gold', `<span>${icon('gold')}<b></b></span>`); } goldT = now; goldEl.querySelector('b').textContent = '+' + num(goldN); });
  game.on('area', (a) => { if (!a) return; const boss = a.boss && BOSSES[a.boss]; bossId = a.boss || null; banner(`<h1>${esc(a.name)}</h1>${rule()}<p>${a.theme === 'town' || a.kind === 'town' ? 'No monsters here' : `Level ${a.level}, floor ${a.floor}`}</p>${(a.omens || []).map((o) => `<p class="omen"><b>${OMENS[o].name}</b> ${OMENS[o].text}</p>`).join('')}`, 'place', a.omens?.length ? 4600 : 3000); });
  // after a boss the banner waits until he has finished falling apart (winT is set by his death, a moment after the experience)
  game.on('level', (n) => setTimeout(() => setTimeout(() => game.state === 'play' && banner(`<h1>Level ${n}</h1>${rule()}<p>Two stat points, one move point</p>`, 'lvup', 2600), game.hero?.winT > 4 ? 3600 : 0), 60));
  game.on('hurt', (v) => { E.hurt.style.opacity = Math.min(0.75, v * 2.4); requestAnimationFrame(() => { E.hurt.style.transition = 'none'; void E.hurt.offsetWidth; E.hurt.style.transition = ''; E.hurt.style.opacity = 0; }); });
  game.on('bossmeet', (id, low) => { if (low) { const u = document.getElementById('ui'); u.classList.add('cine'); setTimeout(() => u.classList.remove('cine'), 2300); } const [n, t] = (BOSSES[id]?.name || 'The boss').split(', '); banner(`<h1>${esc(n)}</h1>${t ? `<p>${esc(t)}</p>` : ''}`, 'meet', 2200); });
  game.on('bossdead', (id) => banner(`<h1>${esc((BOSSES[id]?.name || 'The boss').split(',')[0])} is dead</h1>${rule()}<p>The stairs down are open</p>`, 'win', 4200)); game.on('ending', () => { ended = true; ui.shut(); });

  function panel(rt) { // fallen, or the story is won
    let h = ''; const s = game.save; if (ended) { const m = Math.round((s.time || 0) / 60); h = `<div class="end"><div class="endfig">${figure(s.cls, s.gear)}</div><div class="endtx"><small>You finished the story</small><h1>The Dread is dead</h1>${rule()}<p>Mourncross is safe. The dungeon goes on below: every new level is harder and holds better loot.</p><div class="tally"><div><b>${s.level}</b><small>Level</small></div><div><b>${num(s.kills)}</b><small>Monsters killed</small></div><div><b>${m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' m' : m + ' m'}</b><small>Time</small></div></div><div class="row">${btn('Back to Mourncross', 'endtown', '', 'xl')}${btn('Go deeper', 'endgo', '', 'go xl')}</div></div></div>`; }
    else if (rt.down) { const fr = (game.party || []).some((p) => !p.me && !p.down), t = typeof rt.down === 'number' ? rt.down : rt.downLeft; h = `<div class="fell">${icon('skull')}<h1>You fell</h1>${rule()}<p>${rt.reviveT > 0 ? 'A friend is reviving you.' : fr ? 'A friend can revive you by standing next to you.' : 'Some of your gold stays here. Come back to pick it up.'}</p>${fr ? '<div class="lift"><i></i></div>' : ''}${btn(`Restart at the waypoint${t > 0 ? ' <small class="dt"></small>' : ''}`, 'respawn', '', fr ? '' : 'go xl')}</div>`; }
    if (h !== panelKey) { panelKey = h; E.panel.innerHTML = h; E.panel.hidden = !h; E.panel.classList.toggle('isend', ended); ui.root.classList.toggle('downed', !!rt.down && !ended); if (h && ui.mode === 'pad') ui.pad.focusFirst(); }
    if (rt.down && !ended) { const l = E.panel.querySelector('.lift i'), d = E.panel.querySelector('.dt'), t = typeof rt.down === 'number' ? rt.down : rt.downLeft; if (l) w.css(l, 'transform', slide(rt.reviveT || 0)); if (d) w.text(d, Math.ceil(t) + ' s'); } }

  // the aim mark is the mouse cursor itself (style.css); while an attack charges, a small ring round it fills
  const ring = root.appendChild(el('<div class="charge"><i></i></div>')); let mx = -99, my = -99, ringOn = false; addEventListener('pointermove', (e) => { mx = e.clientX; my = e.clientY; }, { passive: true, capture: true });
  function aimMark(rt) { const c = rt.charge || 0, on = ui.mode === 'kb' && c > 0.04 && !ui.window; if (on !== ringOn) { ringOn = on; ring.classList.toggle('on', on); } if (!on) return; w.css(ring, 'transform', `translate(${mx}px,${my}px)`); w.css(ring.firstChild, '--p', Math.round(c * 40) / 40); w.cls(ring, 'charged', !!rt.charged); }
  function slow(s, rt) { // things that need a look only five times a second
    if (cls !== s.cls + ui.mode) { cls = s.cls + ui.mode; for (const k of MOVE_KEYS) w.html(mv[k].pic, icon(CLASSES[s.cls].moves[k].icon)); w.html(mv.potion.pic, icon('potion')); w.html(mv.dash.pic, icon('dash2')); w.html($('.lvl'), portrait(s.cls) + '<b></b>'); ui.root.style.setProperty('--cls', CLASSES[s.cls].color); for (const k in mv) w.text(mv[k].kbd, keyName(k)); }
    w.cls(ui.root, 'intown', game.area?.kind === 'town' || game.area?.theme === 'town'); w.text($('.lvl b'), String(s.level)); w.text($('.xp b'), String(s.level)); const nx = xpNext(s.level); w.css($('.xp i'), 'transform', slide(nx === Infinity ? 1 : s.xp / nx));
    for (const [k, v] of [['hero', s.statPts], ['moves', s.skillPts]]) for (const e of em[k]) { w.text(e, String(v || '')); if (e.hidden !== !v) e.hidden = !v; }
    w.text(E.obj, game.objective || ''); const n = game.net || {}, bad = n.message && !['', 'ok', 'on', 'open', 'online', 'ready', 'idle', 'solo', 'host', 'guest', 'live', 'off'].includes(n.status || ''); w.text(E.net, bad ? n.message : ''); if (E.net.hidden === !!bad) E.net.hidden = !bad;
    const fr = (game.party || []).filter((p) => !p.me), pk = fr.map((p) => [p.pid, p.name, p.cls, p.level, p.areaName, p.down, p.area === (game.area?.id)].join()).join('|') + ui.mode;
    if (pk !== partyKey) { partyKey = pk; E.party.innerHTML = fr.map((p) => { const far = p.area !== game.area?.id; return `<div class="pf1 ${p.down ? 'down' : ''} ${far ? 'far' : ''}" style="--c:${CLASSES[p.cls]?.color}"><span>${portrait(p.cls)}</span><div><b>${esc(p.name)}</b><div class="bar"><i></i></div><small>${p.down ? 'Down. Stand next to them' : far ? esc(p.areaName || '') : ''}</small></div></div>`; }).join(''); }
    fr.forEach((p, i) => { const b = E.party.children[i]?.querySelector('.bar i'); if (b) w.css(b, 'transform', slide(p.hp / (p.maxHp || 1))); });
  }
  return {
    toast, labels, keyName, panel: () => (E.panel.hidden ? null : E.panel), loading() { const a = game.area; if (E.load.hidden) { E.load.hidden = false; root.classList.add('loading'); } w.text(E.load.querySelector('h2'), a?.name || 'Going down'); w.text(E.load.querySelector('p'), a && a.level && a.kind !== 'town' ? `Level ${a.level}, floor ${a.floor}` : ''); },
    act(a) { if (a === 'portal') { game.input?.press?.('portal'); setTimeout(() => game.input?.release?.('portal'), 90); return true; } if (a === 'use') { game.do('interact'); return true; } if (a === 'respawn') { ui.do('respawn'); return true; } if (a === 'endgo') { ended = false; return true; } if (a === 'endtown') { ended = false; ui.do('travelTown'); return true; } return false; },
    update(dt) {
      const s = game.save, rt = game.rt, d = game.d; if (!s || !rt || !d) return; if (!E.load.hidden) { E.load.hidden = true; root.classList.remove('loading'); }
      const hpP = fill(HP, rt.hp, d.maxHp); fill(MP, rt.mp, d.maxMp); w.cls(E.vig, 'on', hpP < 0.3 && !rt.down); w.cls(ui.root, 'lowhp', hpP < 0.3);
      aimMark(rt); for (const k of MOVES) moveCell(k, rt, s); const P = mv.potion, pot = rt.potions ?? s.potions ?? 0; w.text(P.ch, String(pot)); w.cls(P.e, 'locked', !pot); const D = rt.dash || {}; w.text(mv.dash.ch, D.max > 1 ? String(D.charges) : ''); const dp = D.left > 0 ? Math.min(1, D.left / (D.total || 1.2)) : 0; w.css(mv.dash.sweep, '--p', Math.round(dp * 32) / 32); w.cls(mv.dash.e, 'wait', dp > 0 && (D.charges ?? 1) < 1);
      const pr = game.prompt, show = !!pr && !rt.down && !ui.window && !ended; if (E.prompt.hidden === show) E.prompt.hidden = !show; if (show) w.html(E.prompt.querySelector('span'), (ui.mode === 'touch' ? icon('hand') : '') + esc((pr.verb ? pr.verb + ' ' : '') + pr.text));
      const b = game.boss; if (E.boss.hidden === !!b) E.boss.hidden = !b; if (b) { w.text(E.boss.querySelector('h3'), b.name); const t = slide(b.hp); w.css(E.boss.querySelector('.liq'), 'transform', t); w.css(E.boss.querySelector('.lag'), 'transform', t); }
      const c = b ? null : game.champ, C = E.champ; if (C.hidden === !!c) C.hidden = !c; if (c) { // the champion you face: smaller than a boss, and never both. A skull for every time it has beaten you
        const f = Math.min(3, c.foe || 0), new1 = champId !== c.id; champId = c.id; w.text(C.querySelector('span'), c.name); w.html(C.querySelector('b'), icon('skull').repeat(f)); w.cls(C, 'foe', f > 0); w.text(C.querySelector('small'), c.line || ''); const t = slide(c.hp), L = C.querySelector('.lag'); if (new1) L.style.transition = 'none'; w.css(C.querySelector('.liq'), 'transform', t); w.css(L, 'transform', t); if (new1) { void L.offsetWidth; L.style.transition = ''; } }
      const bf = rt.buffs || [], bk = bf.map((x) => x.id).join(); if (bk !== buffKey) { buffKey = bk; E.buffs.innerHTML = bf.slice(0, 8).map((x) => `<div class="buff" style="color:${x.color || '#e4d8bf'}">${icon(BUFF_ICON[x.id] || (ICONS.includes(x.id) ? x.id : 'up'))}<i></i></div>`).join(''); } bf.slice(0, 8).forEach((x, i) => { const e = E.buffs.children[i]; if (e) w.css(e.lastChild, 'transform', `scaleX(${Math.max(0, Math.min(1, x.left / (x.total || 1))).toFixed(2)})`); });
      tSlow -= dt; if (tSlow <= 0) { tSlow = 0.2; slow(s, rt); } panel(rt);
      tMap -= dt; if (tMap <= 0 && game.map?.plan) { tMap = 0.1; const r = E.mini.clientWidth, dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(r * dpr); if (W) { if (E.mini.width !== W) E.mini.width = E.mini.height = W; sheet.sync(game.map); const me = game.map.me || { x: 0, z: 0 }; drawMap(E.mini, sheet, game, { cx: me.x, cz: me.z, scale: W / 21, size: W * 0.115, edge: true }); } }
    },
  };
}
