// Town windows: Brannoc (buy, sell, temper), Ysolde (potions, forget, buy), Silas (buy, mystery finds, buy back), the Warden (bounties), the stash and the waypoint.
import { portrait } from './portraits.js';
import { esc, slot, btn, gold, pips, num, rarColor, rule } from './dom.js';
import { icon } from './icons.js';
import { pic } from './itempic.js';
import { bagGrid } from './win-hero.js';
import { verdict } from './itemcard.js';
import { describeItem, itemValue, upgradeCost, UP_MAX, SLOTS, SLOT_NAMES, itemDamage, itemArmor, FAMILIES, RARITY } from '../data/items.js';
import { FLOORS, BOSSES } from '../data/levels.js';
import { CLASSES } from '../data/classes.js';

const can = (ui, price) => (ui.game.save.gold >= price ? '' : 'poor');
/** Things for sale as named tiles. */
function shelf(ui, list, act = 'item') {
  if (!list?.length) return '<p class="none">Sold out. New goods arrive after your next trip into the dungeon.</p>';
  return `<div class="shelf scroll">${list.map((e, i) => { if (!e || e.sold || !e.item) return '<div class="ware sold"><b>Sold</b></div>'; const it = e.item, d = describeItem(it), v = verdict(ui.game.save, it); return `<button class="ware r${it.rar}" data-a="${act}" data-v="${esc(it.uid)}" data-tip="${esc(it.uid)}" data-k="${esc(it.uid)}"><span class="slot r${it.rar}">${pic(it)}${v ? `<i class="mark ${v}"></i>` : ''}</span><span class="wn"><b style="color:${d.color}">${esc(d.title)}</b><small>${d.big || d.lines[0] || ''}</small>${gold(e.price, can(ui, e.price))}</span></button>`; }).join('')}${'<div class="ware bare"></div>'.repeat(Math.max(0, 9 - list.length))}</div>`; }
const wares = (ui, id) => ui.game.shop?.(id) || [];
const buyFoot = (id) => (ui, st, it) => { const l = wares(ui, id), i = l.findIndex((e) => e?.item?.uid === it.uid); return i < 0 ? '' : btn(`Buy ${gold(l[i].price)}`, 'buy', i, can(ui, l[i].price) ? 'off' : 'go'); };
const buyAct = (id) => (ui, v) => { const i = +v; ui.unpin(); ui.do('buy', id, i) && ui.sound('coin'); };
const quickBuy = (id) => (ui, st, it) => { const i = wares(ui, id).findIndex((e) => e?.item?.uid === it.uid); if (i >= 0) buyAct(id)(ui, i); };
const wornBy = (ui, it) => Object.values(ui.game.save.gear).some((g) => g && g.uid === it.uid);

const brannoc = {
  face: 'brannoc', title: () => 'Brannoc', icon: 'anvil', tabs: () => [['buy', 'Buy'], ['sell', 'Sell'], ['temper', 'Upgrade']], items: (ui) => wares(ui, 'brannoc').map((e) => e?.item),
  html(ui, st) {
    const s = ui.game.save; if (st.tab === 'buy') return shelf(ui, wares(ui, 'brannoc'));
    if (st.tab === 'sell') { const sum = (r) => s.bag.filter((i) => i.rar <= r).reduce((a, i) => [a[0] + 1, a[1] + itemValue(i)], [0, 0]), c = sum(0), m = sum(1), r = sum(2), row = (l, x, v) => btn(`${l} <small>${x[0]}</small>${gold(x[1])}`, 'sellall', v, x[0] ? 'wide' : 'wide off');
      return `<div class="cols sell"><section class="left"><div class="cap"><h3>Bag</h3><span>${s.bag.length} of ${s.bagMax || 40}</span></div>${bagGrid(ui)}</section><section class="right"><h3>Sell many at once</h3>${row('All common', c, 0)}${row('Magic and below', m, 1)}${row('Rare and below', r, 2)}<button class="toggle ${st.fast ? 'on' : ''}" data-a="fast" data-k="fast"><i><b></b></i><span><b>Tap to sell</b><small>${st.fast ? 'On: one tap sells an item' : 'Off: tap an item to look at it first'}</small></span></button><p class="hint">Sold something by mistake? Buy it back from Silas.</p></section></div>`; }
    const all = [...SLOTS.map((k) => s.gear[k]), ...s.bag].filter((i) => i && (itemDamage(i) || itemArmor(i))); const it = all.find((i) => i.uid === st.sel) || all[0]; if (!it) return '<p class="none">You have nothing to upgrade.</p>';
    const cost = upgradeCost(it), max = it.up >= UP_MAX, nx = { ...it, up: it.up + 1 }, f = it.slot === 'weapon' ? FAMILIES[it.fam].dmg : 1, val = (i) => Math.round(itemDamage(i) * f || itemArmor(i)), v0 = val(it), v1 = val(nx), what = it.slot === 'weapon' ? 'Damage' : 'Armor';
    return `<div class="cols temper"><section class="left"><div class="cap"><h3>Worn and carried</h3></div><div class="grid scroll">${all.map((i) => slot(i, { a: 'choose', cls: i.uid === it.uid ? 'sel' : '', mark: wornBy(ui, i) ? 'worn' : '' })).join('')}</div></section><section class="right"><div class="anvil"><span class="slot r${it.rar} huge">${pic(it, true)}</span><h2 style="color:${rarColor(it.rar)}">${esc(it.name)}${it.up ? ' +' + it.up : ''}</h2>${pips(it.up, UP_MAX, 'big')}${max ? '<p class="full">Fully upgraded</p>' : `<p class="step">${what} <b>${v0}</b><i></i><b class="up">${v1 > v0 ? v1 : v0 + 1}</b></p>${btn(`Upgrade ${gold(cost)}`, 'temper', it.uid, 'wide ' + (can(ui, cost) ? 'off' : 'go'))}${can(ui, cost) ? `<small class="lack">${num(cost - s.gold)} gold short</small>` : ''}`}</div></section></div>`; },
  tap(ui, st, it) { if (st.tab === 'sell' && st.fast && !wornBy(ui, it)) { ui.hideCard(); ui.do('sell', it.uid) && ui.sound('coin'); return true; } return false; },
  foot(ui, st, it) { if (st.tab === 'sell') return btn(`Sell ${gold(itemValue(it))}`, 'sell', it.uid, 'go'); return st.tab === 'buy' ? buyFoot('brannoc')(ui, st, it) : ''; },
  quick(ui, st, it) { if (st.tab === 'sell') ui.do('sell', it.uid) && ui.sound('coin'); else if (st.tab === 'buy') quickBuy('brannoc')(ui, st, it); },
  act: { buy: buyAct('brannoc'), sell(ui, v) { ui.unpin(); ui.do('sell', v) && ui.sound('coin'); }, sellall(ui, v) { const go = () => ui.do('sellAll', +v) && ui.sound('coin'), n = ui.game.save.bag.filter((i) => i.rar === 2 && +v >= 2).length; ui.unpin(); if (n) ui.ask(`Sell ${n} rare ${n === 1 ? 'thing' : 'things'} too?`, 'Sell all', go, { bad: 1 }); else go(); }, fast(ui, v, st) { st.fast = !st.fast; ui.unpin(); }, choose(ui, v, st) { st.sel = v; }, temper(ui, v) { ui.do('upgrade', v) && ui.sound('anvil'); } },
};
const ysolde = {
  face: 'ysolde', title: () => 'Ysolde', icon: 'potion', tabs: (ui) => [['brew', 'Potions'], ...(wares(ui, 'ysolde').length ? [['buy', 'Buy']] : [])], items: (ui) => wares(ui, 'ysolde').map((e) => e?.item),
  html(ui, st) { if (st.tab === 'buy') return shelf(ui, wares(ui, 'ysolde')); const s = ui.game.save, rt = ui.game.rt || {}, have = rt.potions ?? s.potions, max = rt.potMax ?? 5, p = ui.game.potionPrice?.() ?? 0, rp = ui.game.respecPrice?.() ?? 0, full = have >= max;
    return `<div class="pair"><section class="offer">${icon('potion')}<h2>Potion</h2><p>Heals you during a fight.</p><i class="flasks">${Array.from({ length: max }, (_, i) => `<b class="${i < have ? 'on' : ''}">${icon('potion')}</b>`).join('')}</i>${full ? '<p class="full">You cannot carry more</p>' : btn(`Buy ${gold(p)}`, 'potion', '', can(ui, p) ? 'off' : 'go')}</section><section class="offer">${icon('book')}<h2>Reset points</h2><p>Take back every point you put into stats, moves, elements and body, and spend them again.</p>${btn(`Reset ${gold(rp)}`, 'respec', '', can(ui, rp) ? 'off' : '')}</section></div>`; },
  foot: buyFoot('ysolde'), quick: quickBuy('ysolde'),
  act: { buy: buyAct('ysolde'), potion(ui) { ui.do('buyPotion') && ui.sound('potion'); }, respec(ui) { ui.ask('Reset all your points?', 'Reset', () => ui.do('respec') && ui.toast('All points are yours again', 'good'), { sub: 'You get every point back and can spend them again.' }); } },
};
const backList = (ui) => (ui.game.buyBackList?.() || ui.game.save.buyback || []).map((e) => (e.item ? e : { item: e, price: itemValue(e) }));
const silas = {
  face: 'silas', title: () => 'Silas', icon: 'gold', tabs: () => [['buy', 'Buy'], ['gamble', 'Mystery'], ['back', 'Buy back']], items: (ui, st) => (st.tab === 'back' ? backList(ui) : wares(ui, 'silas')).map((e) => e?.item),
  html(ui, st) { if (st.tab === 'buy') return shelf(ui, wares(ui, 'silas')); if (st.tab === 'back') { const l = backList(ui); return l.length ? shelf(ui, l) : '<p class="none">You have not sold anything lately.</p>'; }
    const won = st.won && ui.find(st.won); return `<div class="mystery"><p class="lead">You see what it is after you pay.</p><div class="mgrid">${SLOTS.map((s) => { const p = ui.game.gamblePrice?.(s); return `<button class="ware mys ${p != null && can(ui, p) ? 'off' : ''}" data-a="gamble" data-v="${s}" data-k="gamble:${s}" ${p != null && can(ui, p) ? 'aria-disabled="true"' : ''}><span class="slot">${icon({ weapon: 'sword', offhand: 'shield' }[s] || s)}<i class="q">?</i></span><span class="wn"><b>${SLOT_NAMES[s]}</b>${p != null ? gold(p, can(ui, p)) : ''}</span></button>`; }).join('')}</div><div class="gotrow">${won ? `<button class="won r${won.rar}" data-tip="${esc(won.uid)}" data-a="item" data-v="${esc(won.uid)}"><span class="slot r${won.rar}">${pic(won)}</span><small>You got</small><b style="color:${rarColor(won.rar)}">${esc(won.name)}</b></button>` : ''}</div></div>`; },
  foot(ui, st, it) { if (st.tab === 'back') { const l = backList(ui), i = l.findIndex((e) => e.item.uid === it.uid); return i < 0 ? '' : btn(`Buy back ${gold(l[i].price)}`, 'back', i, can(ui, l[i].price) ? 'off' : 'go'); } return st.tab === 'gamble' ? btn('Wear', 'equip', it.uid, 'go') : buyFoot('silas')(ui, st, it); },
  quick(ui, st, it) { if (st.tab === 'back') { const i = backList(ui).findIndex((e) => e.item.uid === it.uid); if (i >= 0) ui.do('buyBack', i) && ui.sound('coin'); } else if (st.tab === 'buy') quickBuy('silas')(ui, st, it); else ui.do('equip', it.uid); },
  act: { buy: buyAct('silas'), back(ui, v) { ui.unpin(); ui.do('buyBack', +v) && ui.sound('coin'); }, equip(ui, v) { ui.unpin(); ui.do('equip', v); }, gamble(ui, v, st) { ui.unpin(); const had = new Set(ui.game.save.bag.map((i) => i.uid)); if (ui.do('gamble', v)) { const n = ui.game.save.bag.find((i) => !had.has(i.uid)); st.won = n?.uid; ui.sound(n?.rar >= 2 ? 'wow' : 'coin'); } } },
};
const warden = {
  face: 'warden', title: () => 'The Warden', icon: 'scroll', html(ui) { const l = ui.game.bounties?.() || []; if (!l.length) return '<p class="none">No bounties right now.</p>';
    return `<div class="notices">${l.map((b, i) => { const p = Math.min(1, b.have / Math.max(1, b.need)); return `<article class="notice ${b.done ? 'done' : ''} ${b.taken ? '' : 'fresh'}">${icon('nailhead')}<h3>${esc(b.text)}</h3>${rule()}<div class="prog"><i style="transform:translateX(${((p - 1) * 100).toFixed(1)}%)"></i><span>${num(b.have)} of ${num(b.need)}</span></div><div class="rew"><small>Reward</small>${typeof b.reward === 'number' ? gold(b.reward) : `<b>${esc(b.reward)}</b>`}</div>${b.done && b.taken ? btn('Claim', 'claim', i, 'go') : b.taken ? '<p class="full">Accepted</p>' : btn('Accept', 'take', i, '')}</article>`; }).join('')}</div>`; },
  act: { take(ui, v) { ui.do('bounty', +v); }, claim(ui, v) { ui.do('bountyClaim', +v) && ui.sound('coin'); } },
};
const stashList = (ui) => ui.game.stash?.() || [];
const inBag = (ui, it) => ui.game.save.bag.some((i) => i.uid === it.uid);
const stash = {
  title: () => 'Stash', icon: 'coffer', items: stashList, html(ui) { const s = ui.game.save, l = stashList(ui), max = ui.game.stashMax || Math.max(48, Math.ceil(l.length / 6 + 1) * 6);
    return `<div class="cols stash"><section class="left"><div class="cap"><h3>Bag</h3><span>${s.bag.length} of ${s.bagMax || 40}</span></div>${bagGrid(ui)}</section><section class="right"><div class="cap"><h3>Stash</h3><span>${l.length ? l.length + ' kept' : 'Empty'}</span></div><div class="grid scroll">${Array.from({ length: Math.max(max, l.length) }, (_, i) => slot(l[i])).join('')}</div></section></div><p class="hint">All your heroes share this chest. ${ui.mode === 'touch' ? 'Tap an item twice to move it.' : ui.mode === 'kb' ? 'Double-click an item to move it.' : ''}</p>`; },
  foot(ui, st, it) { return inBag(ui, it) ? btn('Put away', 'put', it.uid, 'go') : btn('Take out', 'takeout', it.uid, 'go'); }, quick(ui, st, it) { ui.do(inBag(ui, it) ? 'stashPut' : 'stashTake', it.uid); },
  act: { put(ui, v) { ui.unpin(); ui.do('stashPut', v); }, takeout(ui, v) { ui.unpin(); ui.do('stashTake', v); } },
};
const travel = {
  title: () => 'Waypoint', icon: 'waypoint', html(ui) {
    const l = ui.game.waypoints?.() || [], by = new Map(); for (const w of l) { if (w.level == null || w.level === 0) continue; if (!by.has(w.level)) by.set(w.level, []); by.get(w.level).push(w); } const town = ui.game.area?.kind === 'town' || ui.game.area?.theme === 'town', fr = (ui.game.party || []).filter((p) => !p.me);
    const rows = [...by].sort((a, b) => b[0] - a[0]).map(([lv, fs]) => `<div class="lv"><div class="lvn"><b>${lv}</b><span>${esc(fs[0].name)}</span></div><div class="fl">${Array.from({ length: FLOORS }, (_, i) => { const w = fs.find((x) => x.floor === i + 1); return w ? `<button class="floor ${w.here ? 'here' : ''} ${w.boss ? 'boss' : ''}" data-a="${w.here ? 'none' : 'go'}" data-v="${lv}:${i + 1}" data-k="go:${lv}:${i + 1}" ${w.boss ? `data-say="${esc(BOSSES[w.boss]?.name || 'Boss')}"` : ''}>${w.boss ? icon('boss') : ''}${w.here ? 'Here' : 'Floor ' + (i + 1)}</button>` : '<span class="floor shut">' + icon('lock') + '</span>'; }).join('')}</div></div>`).join('');
    return `<div class="cols travel"><section class="left scroll">${rows || '<p class="none">No waypoints yet. Every floor you reach adds one.</p>'}</section><section class="right">${town ? '' : btn('Mourncross', 'town', '', 'wide go', 'npc')}<h3>Friends</h3>${fr.length ? fr.map((p) => `<button class="frow" data-a="friend" data-v="${esc(p.pid)}" data-k="fr:${esc(p.pid)}" style="--c:${CLASSES[p.cls]?.color}"><i>${portrait(p.cls)}</i><span><b>${esc(p.name)}</b><small>${esc(p.areaName || '')}</small></span></button>`).join('') : '<p class="hint">Friends in your game show up here. Pick one to go to them.</p>'}</section></div>`; },
  act: { none() {}, go(ui, v) { const [a, b] = v.split(':').map(Number); if (ui.do('travel', a, b)) ui.shut(); }, town(ui) { if (ui.do('travelTown')) ui.shut(); }, friend(ui, v) { if (ui.do('travelFriend', v)) ui.shut(); } },
};
/** Silas met on the way: he sells what he found down here and buys what you carry. */
const trader = {
  face: 'silas', title: () => 'Silas', icon: 'gold', tabs: () => [['buy', 'Buy'], ['sell', 'Sell']], items: (ui) => wares(ui, 'trader').map((e) => e?.item),
  html: (ui, st) => (st.tab === 'sell' ? brannoc.html(ui, st) : shelf(ui, wares(ui, 'trader'))), tap: (ui, st, it) => brannoc.tap(ui, st, it),
  foot: (ui, st, it) => (st.tab === 'sell' ? brannoc.foot(ui, st, it) : buyFoot('trader')(ui, st, it)), quick: (ui, st, it) => (st.tab === 'sell' ? brannoc.quick(ui, st, it) : quickBuy('trader')(ui, st, it)),
  act: { ...brannoc.act, buy: buyAct('trader') },
};
export const shopWins = { brannoc, ysolde, silas, trader, warden, stash, travel };
export { RARITY };
