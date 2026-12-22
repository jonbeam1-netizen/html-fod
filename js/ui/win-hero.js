// The hero's own windows: Hero (worn gear, bag, stats), Moves (moves, elements, body) and the big map.
import { esc, slot, btn, pips, num } from './dom.js';
import { icon, elemIcon } from './icons.js';
import { verdict } from './itemcard.js';
import { CLASSES, STATS, ELEMENTS, BODY, MOVE_KEYS, RANK_TEXT } from '../data/classes.js';
import { FAMILIES, SLOT_NAMES } from '../data/items.js';
import { derive } from '../data/stats.js';
import { Sheet, drawMap, markName } from './map.js';
import { figure } from './portraits.js';

const DOLL = ['weapon', 'offhand', 'helm', 'chest', 'gloves', 'boots', 'ring', 'amulet']; // two rows of niches, left and right of the hero himself
const BIG = { weapon: 'sword', offhand: 'shield' };
/** The bag as a grid of squares. */
export function bagGrid(ui, o = {}) { const s = ui.game.save, max = s.bagMax || 40; let h = ''; for (let i = 0; i < Math.max(max, s.bag.length); i++) { const it = s.bag[i]; h += slot(it, { fresh: 1, mark: it && o.marks !== false ? verdict(s, it) : '', cls: o.cls ? o.cls(it) : '' }); } return `<div class="grid bag scroll">${h}</div>`; }
const doll = (ui) => { const g = ui.game.save.gear, two = g.weapon && FAMILIES[g.weapon.fam].hands === 2; return `<div class="doll"><div class="sil">${figure(ui.game.save.cls, g)}</div>${DOLL.map((s) => (`<div class="dcell d-${s}${g[s] ? ' has' : ''}">${slot(g[s], { slotIcon: BIG[s] || s, dim: s === 'offhand' && two, k: 'gear-' + s })}<small>${s === 'offhand' && two && !g[s] ? 'Both hands' : SLOT_NAMES[s]}</small></div>`)).join('')}</div>`; };

export const heroWin = {
  html(ui, st) {
    const s = ui.game.save, d = ui.game.d || derive(s), c = CLASSES[s.cls], stats = st.tab === 'stats';
    const nums = [['Damage a second', num(d.dps)], ['Life', num(d.maxHp)], ['Armor', num(d.armor)], ['Mana', num(d.maxMp)], ['Critical chance', Math.round(d.crit) + '%'], ['Running speed', Math.round(d.run / 7 * 100) + '%']];
    const left = stats ? `<div class="stats"><p class="pts ${s.statPts ? 'has' : ''}">${s.statPts ? `<b>${s.statPts}</b> ${s.statPts === 1 ? 'point' : 'points'} to spend` : 'Two points each level'}</p>${Object.entries(STATS).map(([k, v]) => { const plus = (d.st[k] || 0) - s.stats[k]; return `<div class="stat"><div><h4>${v.name}</h4><small>${v.text}</small></div><b>${s.stats[k]}${plus ? `<i>+${plus}</i>` : ''}</b><button class="plus" data-a="stat" data-v="${k}" data-k="stat:${k}" ${s.statPts ? '' : 'disabled'} aria-label="Raise ${v.name}">${icon('plus')}</button></div>`; }).join('')}</div>` : doll(ui);
    return `<div class="cols hero ${stats ? 'st' : ''}"><section class="left"><div class="who"><h2>${esc(s.name)}</h2><small>${c.name} · level ${s.level}</small></div><div class="subtabs"><button class="${stats ? '' : 'on'}" data-a="sub" data-v="worn" data-k="sub:worn">Worn</button><button class="${stats ? 'on' : ''}" data-a="sub" data-v="stats" data-k="sub:stats">Stats${s.statPts ? `<em>${s.statPts}</em>` : ''}</button></div>${left}<div class="nums ${stats ? 'six' : ''}">${nums.slice(0, stats ? 6 : 3).map(([n, v]) => `<div><b>${v}</b><small>${n}</small></div>`).join('')}</div></section>
<section class="right"><div class="cap"><h3>Bag</h3><span>${s.bag.length} of ${s.bagMax || 40}</span></div>${bagGrid(ui)}<p class="hint">${ui.mode === 'kb' ? 'Double-click to wear. Click for more.' : ui.mode === 'touch' ? 'Tap twice to wear. Tap once for more.' : ''}</p></section></div>`; },
  foot(ui, st, it, big) { const worn = Object.entries(ui.game.save.gear).find(([, g]) => g && g.uid === it.uid); return worn ? btn('Take off', 'unequip', worn[0]) : btn('Wear', 'equip', it.uid, 'go') + btn('Drop', 'drop', it.uid); },
  quick(ui, st, it) { const worn = Object.entries(ui.game.save.gear).find(([, g]) => g && g.uid === it.uid); ui.do(worn ? 'unequip' : 'equip', worn ? worn[0] : it.uid) && ui.sound('equip'); },
  act: { sub(ui, v, st) { st.tab = v; ui.unpin(); }, stat(ui, k) { ui.do('stat', k); }, equip(ui, v) { ui.unpin(); ui.do('equip', v) && ui.sound('equip'); }, unequip(ui, v) { ui.unpin(); ui.do('unequip', v); }, drop(ui, v) { const it = ui.find(v); ui.unpin(); if (it && it.rar >= 2) ui.ask(`Drop ${esc(it.name)}?`, 'Drop it', () => ui.do('drop', v), { bad: 1 }); else ui.do('drop', v); } },
};

const KEYNAME = { rmb: 'rmb', q: 'q', r: 'r', f: 'f' };
export const movesWin = {
  html(ui, st) {
    const s = ui.game.save, c = CLASSES[s.cls], pts = s.skillPts || 0; if (!st.pick) st.pick = 'm:rmb'; const [kind, id] = st.pick.split(':'), key = (k) => ui.hud.keyName(KEYNAME[k]);
    const row = (p, ic, name, n, max, extra = '', color = '') => `<button class="mrow ${st.pick === p ? 'on' : ''} ${n ? '' : 'none'}" data-a="pick" data-v="${p}" data-k="pick:${p}" ${color ? `style="--tint:${color}"` : ''}><span class="mic">${icon(ic)}</span><span class="mn"><b>${name}</b>${pips(n, max)}</span>${extra}</button>`;
    const fork = (k) => [2, 4].some((r) => (s.ranks[k] || 0) >= r && !s.forks?.[k]?.[r]);
    const G = { m: MOVE_KEYS.map((k) => row('m:' + k, c.moves[k].icon, c.moves[k].name, s.ranks[k] || 0, 5, fork(k) ? '<em>!</em>' : `<kbd>${key(k)}</kbd>`)), e: Object.entries(ELEMENTS).map(([k, e]) => row('e:' + k, elemIcon(k), e.name, s.elem[k] || 0, 5, '', e.color)), b: Object.entries(BODY).map(([k, b]) => row('b:' + k, k, b.name, s.body[k] || 0, b.max)) };
    const list = `<div class="subtabs">${[['m:rmb', 'Moves'], ['e:fire', 'Elements'], ['b:dash2', 'Body']].map(([v, n]) => `<button class="${v[0] === kind ? 'on' : ''}" data-a="pick" data-v="${v}" data-k="grp:${v}">${n}${v[0] === 'm' && MOVE_KEYS.some(fork) ? '<em>!</em>' : ''}</button>`).join('')}</div><div class="mlist g-${kind}">${G[kind].join('')}</div>`;
    let det = ''; const spend = (a, v, n, max, first) => (n >= max ? '<p class="full">Highest rank</p>' : btn(`${n ? 'Raise' : first || 'Learn'} <small>1 point</small>`, a, v, pts ? 'go' : 'off'));
    if (kind === 'm') { const m = c.moves[id], n = s.ranks[id] || 0, sig = id === 'f', F = s.forks?.[id] || {};
      const pair = (r) => { const f = m.forks[r], open = n >= r, ch = F[r]; return `<div class="fork ${open ? (ch ? 'done' : 'ask-it') : 'shut'}"><small>Rank ${r}${open && !ch ? ': pick one' : ''}</small><div>${['a', 'b'].map((x) => `<button class="choice ${ch === x ? 'on' : ch ? 'not' : ''}" data-a="fork" data-v="${id}:${r}:${x}" data-k="fork:${id}:${r}:${x}" ${open && !ch ? '' : 'aria-disabled="true"'}><b>${f[x].name}</b><span>${f[x].text}</span></button>`).join('')}</div></div>`; };
      det = `<div class="dhead"><span class="mic big">${icon(m.icon)}</span><div><h2>${m.name}</h2><p>${m.text}</p><small>${sig ? `Signature move. Costs no mana, ready again after ${m.cd} s` : `${m.mana} mana${m.cd > 1.5 ? ` · ready again in ${m.cd} s` : ''}`}</small></div></div>${pair(2)}${pair(4)}<div class="dfoot">${sig ? `<div>${pips(n, 5, 'big')}<small>Gets stronger when you beat a new boss</small></div>` : `<div>${pips(n, 5, 'big')}<small>${n < 5 ? `Next: ${RANK_TEXT[n + 1]}` : 'Rank 5'}</small></div>${spend('rank', id, n, 5)}`}</div>`; }
    else if (kind === 'e') { const e = ELEMENTS[id], n = s.elem[id] || 0; det = `<div class="dhead" style="--tint:${e.color}"><span class="mic big">${icon(elemIcon(id))}</span><div><h2>${e.name}</h2><p>Added to every hit you make.</p></div></div>${ladder(e.ranks, n)}<div class="dfoot"><div>${pips(n, 5, 'big')}</div>${spend('elem', id, n, 5)}</div>`; }
    else { const b = BODY[id], n = s.body[id] || 0; det = `<div class="dhead"><span class="mic big">${icon(id)}</span><div><h2>${b.name}</h2><p>Always on.</p></div></div>${ladder(b.text, n)}<div class="dfoot"><div>${pips(n, b.max, 'big')}</div>${spend('body', id, n, b.max)}</div>`; }
    return `<div class="cols moves"><section class="left"><p class="pts ${pts ? 'has' : ''}">${pts ? `<b>${pts}</b> ${pts === 1 ? 'point' : 'points'} to spend` : 'One point each level'}</p>${list}</section><section class="right">${det}<p class="hint">Ysolde in town can reset your points for gold.</p></section></div>`; },
  act: { pick(ui, v, st) { st.pick = v; ui.sound('tab'); }, rank(ui, k) { ui.do('rank', k) && ui.sound('learn'); }, elem(ui, k) { ui.do('elem', k) && ui.sound('learn'); }, body(ui, k) { ui.do('body', k) && ui.sound('learn'); }, fork(ui, v) { const [k, r, x] = v.split(':'); ui.do('fork', k, +r, x) && ui.sound('learn'); } },
};
const ladder = (list, n) => `<ol class="ladder">${list.map((t, i) => `<li class="${i < n ? 'have' : i === n ? 'next' : ''}"><i>${i + 1}</i>${t}</li>`).join('')}</ol>`;

let sheet = null;
export const mapWin = {
  html(ui) { const a = ui.game.area || {}, kinds = [...new Set((ui.game.map?.marks || []).map((m) => m.kind))].filter((k) => markName[k]).slice(0, 11), town = a.kind === 'town' || a.theme === 'town'; return `<div class="parch"><svg class="rose" viewBox="0 0 56 64"><g fill="none" stroke="#4a2e16" stroke-width="1.1"><circle cx="28" cy="38" r="15"/><circle cx="28" cy="38" r="17.5" stroke-width=".6"/></g><path d="M28 14L31.5 34.500 52 38 31.500 41.500 28 62 24.500 41.500 4 38 24.500 34.500Z" fill="#dcc08a" stroke="#4a2e16" stroke-width="1.1"/><path d="M28 14V38L24.500 34.500ZM52 38H28L31.500 34.500ZM28 62V38L31.500 41.500ZM4 38H28L24.500 41.500Z" fill="#4a2e16"/><text x="28" y="10.500" text-anchor="middle" font-family="FoD Chisel, serif" font-size="11" fill="#4a2e16">N</text></svg><canvas></canvas><div class="mapname"><h2>${esc(a.name || '')}</h2>${town ? '' : `<small>Level ${a.level}, floor ${a.floor}</small>`}${kinds.length ? `<div class="legend">${kinds.map((k) => `<span>${icon({ chest: 'coffer' }[k] || k)}${markName[k]}</span>`).join('')}</div>` : ''}</div></div>`; },
  draw(ui, st, body) { st.t = 9; st.cv = body.querySelector('canvas'); },
  tick(ui, st, dt) { st.t += dt; if (st.t < 0.15 || !st.cv) return; st.t = 0; const cv = st.cv, r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(r.width * dpr), H = Math.round(r.height * dpr); if (!W) return; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    if (!sheet) sheet = new Sheet('ink', 16); sheet.sync(ui.game.map); if (sheet.x1 < sheet.x0) return; const w = sheet.x1 - sheet.x0 + 3, h = sheet.y1 - sheet.y0 + 3, rem = parseFloat(getComputedStyle(document.documentElement).fontSize) * dpr, left = 14.5 * rem, scale = Math.min((W - left - 2 * rem) / w, H * 0.9 / h, 26 * dpr); // the key has the left side to itself
     drawMap(cv, sheet, ui.game, { cx: (sheet.x0 + sheet.x1 + 1) - (left - 2 * rem) / scale, cz: (sheet.y0 + sheet.y1 + 1), scale, size: Math.max(14 * dpr, Math.min(28 * dpr, scale * 1.9)), names: true }); },
};
