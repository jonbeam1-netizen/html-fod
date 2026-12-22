// Everything you do in windows: wearing, selling, buying, tempering, points, bounties, stash, travel lists. Works on game.save; returns true or words saying why not.
import { SLOTS, itemValue, buyPrice, upgradeCost, UP_MAX, FAMILIES } from '../data/items.js';
import { CLASSES, ELEMENTS, BODY, STATS } from '../data/classes.js';
import { spentSkill } from '../data/stats.js';
import { floorInfo, depthOf, BOSSES } from '../data/levels.js';
import { loadStash, saveStash, STASH_MAX } from '../save/save.js';
import { rollFor, stockFor, makeBounty } from './loot.js';

export function townActs(game) {
  const S = () => game.save, bagIx = (uid) => S().bag.findIndex((i) => i.uid === uid), room = () => S().bag.length < (S().bagMax || 40), inTown = () => game.area?.kind === 'town', trade = () => inTown() || !!game.plan?.npcs?.length;
  const pay = (n) => { if (S().gold < n) return false; S().gold -= n; return true; }, changed = (gear) => { if (gear) game.gearChanged(); game.dirty(); game.emit('save'); };
  let stock = {}, stashList = null, found = null;
  const wareLevel = () => Math.max(1, Math.min(S().level + 1, depthOf(S().deep.level, S().deep.floor) + 1));
  // Silas down in the dungeon: his wares belong to that floor and are better than anything in town
  const trader = () => { const k = game.areaKey; if (found?.k !== k) found = { k, l: stockFor('trader', S(), (game.area?.mlvl || 1) + 1).map((item) => ({ item, price: buyPrice(item), sold: false })) }; return found.l; };
  const shop = (npc) => (npc === 'trader' ? trader() : stock[npc] ||= stockFor(npc, S(), wareLevel()).map((item) => ({ item, price: buyPrice(item), sold: false })));
  const stash = () => (stashList ||= loadStash());
  const A = {
    equip(uid) {
      const s = S(), i = bagIx(uid); if (i < 0) return 'That is not in your bag'; const it = s.bag[i], g = s.gear, back = []; it.isNew = false;
      if (it.slot === 'offhand' && g.weapon && FAMILIES[g.weapon.fam].hands === 2) return 'Your weapon needs both hands';
      if (g[it.slot]) back.push(it.slot);
      const kept = s.bag.length - 1 + back.length; if (kept > (s.bagMax || 40)) return 'Your bag is full';
      s.bag.splice(i, 1); for (const k of back) { s.bag.splice(Math.min(i, s.bag.length), 0, g[k]); g[k] = null; } g[it.slot] = it; changed(true); return true;
    },
    unequip(slot) { const s = S(), it = s.gear[slot]; if (!it) return 'Nothing there'; if (!room()) return 'Your bag is full'; s.gear[slot] = null; s.bag.push(it); changed(true); return true; },
    drop(uid) { const s = S(), i = bagIx(uid); if (i < 0) return 'That is not in your bag'; const it = s.bag[i]; game.dropItem(it); s.bag.splice(i, 1); changed(); return true; },
    sell(uid) { if (!trade()) return 'Only in town'; const s = S(), i = bagIx(uid); if (i < 0) return 'That is not in your bag'; const [it] = s.bag.splice(i, 1), v = itemValue(it); s.gold += v; (s.buyback ||= []).unshift({ item: it, price: v }); s.buyback.length = Math.min(12, s.buyback.length); changed(); return true; },
    sellAll(max) { const l = S().bag.filter((i) => i.rar <= max); if (!l.length) return 'Nothing to sell'; let r = true; for (const i of l) { r = A.sell(i.uid); if (r !== true) return r; } return r; },
    buyBack(i) { const e = (S().buyback || [])[i]; if (!e) return 'That is gone'; if (!room()) return 'Your bag is full'; if (!pay(e.price)) return 'Not enough gold'; S().buyback.splice(i, 1); S().bag.push(e.item); changed(); return true; },
    buy(npc, i) { const e = shop(npc)[i]; if (!e || e.sold) return 'That is sold'; if (!room()) return 'Your bag is full'; if (!pay(e.price)) return 'Not enough gold'; e.sold = true; S().bag.push(e.item); changed(); return true; },
    gamble(slot) { if (!SLOTS.includes(slot)) return 'No such thing'; if (!room()) return 'Your bag is full'; if (!pay(game.gamblePrice(slot))) return 'Not enough gold'; const v = Math.random(); S().bag.push(rollFor(S(), wareLevel() + 1, { slot, rar: v < 0.03 ? 3 : v < 0.2 ? 2 : v < 0.75 ? 1 : 0 })); changed(); return true; },
    upgrade(uid) { const s = S(), it = s.bag.find((i) => i.uid === uid) || Object.values(s.gear).find((i) => i && i.uid === uid); if (!it) return 'You do not have that'; if (it.up >= UP_MAX) return 'It can not get better'; if (!pay(upgradeCost(it))) return 'Not enough gold'; it.up++; changed(true); return true; },
    stat(k) { const s = S(); if (!STATS[k]) return 'No such stat'; if (!(s.statPts > 0)) return 'No points left'; s.statPts--; s.stats[k]++; changed(true); return true; },
    rank(k) { const s = S(); if (!['rmb', 'q', 'r'].includes(k)) return 'Grows when you beat a new boss'; if (!(s.skillPts > 0)) return 'No points left'; if ((s.ranks[k] || 0) >= 5) return 'As strong as it gets'; s.skillPts--; s.ranks[k] = (s.ranks[k] || 0) + 1; changed(true); return true; },
    fork(k, r, x) { const s = S(); if ((s.ranks[k] || 0) < r || !['a', 'b'].includes(x)) return 'Not yet'; if (s.forks[k]?.[r]) return 'You already chose'; (s.forks[k] ||= {})[r] = x; changed(true); return true; },
    elem(k) { const s = S(); if (!ELEMENTS[k]) return 'No such element'; if (!(s.skillPts > 0)) return 'No points left'; if (s.elem[k] >= 5) return 'As strong as it gets'; if (Object.values(s.elem).reduce((a, b) => a + b, 0) >= 10) return 'You can carry ten ranks of elements'; s.skillPts--; s.elem[k]++; changed(true); return true; },
    body(k) { const s = S(); if (!BODY[k]) return 'No such thing'; if (!(s.skillPts > 0)) return 'No points left'; if (s.body[k] >= BODY[k].max) return 'As strong as it gets'; s.skillPts--; s.body[k]++; changed(true); return true; },
    respec() {
      const s = S(), back = spentSkill(s); if (!pay(game.respecPrice())) return 'Not enough gold'; const c = CLASSES[s.cls]; for (const k in c.stats) { s.statPts += s.stats[k] - c.stats[k]; s.stats[k] = c.stats[k]; }
      s.skillPts += Math.max(0, back); s.ranks = { rmb: 1, q: 0, r: 0, f: s.ranks.f }; s.forks = { rmb: {}, q: {}, r: {}, f: {} }; for (const k in s.elem) s.elem[k] = 0; for (const k in s.body) s.body[k] = 0; changed(true); return true;
    },
    buyPotion() { const s = S(), max = s.potMax || 5; if (s.potions >= max) return 'Your belt is full'; if (!pay(game.potionPrice())) return 'Not enough gold'; s.potions++; changed(); return true; },
    // the stash is saved first, then the hero: if the power goes in between, the thing exists twice for a moment rather than not at all
    stashPut(uid) { const s = S(), i = bagIx(uid); if (i < 0) return 'That is not in your bag'; stashList = loadStash(); if (stashList.length >= STASH_MAX) return 'The stash is full'; const it = s.bag[i], r = saveStash([...stashList, it]); if (!r.ok) return r.error; stashList = [...stashList, it]; s.bag.splice(i, 1); const w = game.saveNow(); if (w && !w.ok) { s.bag.splice(i, 0, it); stashList = stashList.filter((x) => x !== it); saveStash(stashList); return w.error; } game.emit('save'); return true; },
    stashTake(uid) { const s = S(); stashList = loadStash(); const it = stashList.find((x) => x.uid === uid); if (!it) return 'That is not in the stash'; if (!room()) return 'Your bag is full'; s.bag.push(it); const w = game.saveNow(); if (w && !w.ok) { s.bag.splice(s.bag.indexOf(it), 1); return w.error; } const l = stashList.filter((x) => x.uid !== uid), r = saveStash(l); if (!r.ok) { s.bag.splice(s.bag.indexOf(it), 1); game.saveNow(); return r.error; } stashList = l; game.emit('save'); return true; },
    bounty(i) { const b = game.bounties()[i]; if (!b) return 'That is gone'; if (S().bounties.filter((x) => x.taken).length >= 3) return 'Three at a time'; b.taken = true; changed(); return true; },
    bountyClaim(i) { const s = S(), b = s.bounties[i]; if (!b || !b.taken || b.have < b.need) return 'Not done yet'; s.gold += b.reward; game.emit('gold', b.reward); s.bounties.splice(i, 1, makeBounty(wareLevel(), s.bounties.map((x) => x.kind))); game.gainXp(b.reward * 0.6); changed(); return true; },
  };
  Object.assign(game, {
    shop, stash, stashMax: STASH_MAX, restock() { stock = {}; }, buyBackList: () => S().buyback || [],
    potionPrice: () => 12 + S().level * 6, respecPrice: () => (S().level < 6 ? 0 : 40 * S().level), gamblePrice: (slot) => Math.round((40 + wareLevel() * 26) * (slot === 'weapon' ? 1.4 : ['ring', 'amulet'].includes(slot) ? 1.6 : 1)),
    bounties() { const s = S(); if (!Array.isArray(s.bounties)) s.bounties = []; while (s.bounties.length < 3) s.bounties.push(makeBounty(wareLevel(), s.bounties.map((b) => b.kind))); for (const b of s.bounties) b.done = b.have >= b.need; return s.bounties; },
    /** Something happened that a bounty may count. */
    bountyTick(kind, what, n = 1) { for (const b of S().bounties || []) if (b.taken && b.have < b.need && b.kind === kind && (!b.what || b.what === what)) { b.have = Math.min(b.need, b.have + n); if (b.have >= b.need) { game.emit('toast', 'Bounty done. The Warden pays.', 'good'); game.sound('ready'); } } },
    waypoints() { return S().way.map((id) => { const [, l, f] = /^L(\d+)F(\d+)$/.exec(id) || []; if (!l) return null; const i = floorInfo(+l, +f); return { level: +l, floor: +f, name: i.name, here: game.area?.id === id, boss: i.boss }; }).filter(Boolean).sort((a, b) => a.level - b.level || a.floor - b.floor); },
  });
  return A;
}
export const bossName = (id) => BOSSES[id]?.name.split(',')[0] || 'The boss';
