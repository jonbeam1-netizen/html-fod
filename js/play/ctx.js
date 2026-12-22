// What a hero may ask of the world. The hero code (js/hero/*) knows nothing else of the game.
import { buzz } from './buzz.js';
import { dist2, dirX, dirZ, short, hashSeed } from '../core/util.js';
import { cellOf, lineClear, CELL } from '../world/grid.js';
import { inShape } from '../sim/area.js';
import { trailColor } from '../view/gear.js';
export function heroCtx(g) {
  const out = g.outbox, r2 = (v) => Math.round(v * 100) / 100, nums = new Map(); let numT = 0, charge = null;
  const say = (k, o) => { out.push([k, o]); }, mapped = new Map();
  let trailK = '', trailC = null;
  const ctx = {
    /** What colour my weapon draws in the air; nothing for plain steel. */
    trail() { const w = g.save?.gear.weapon, k = w ? w.uid + (w.up || 0) : ''; if (k !== trailK) { trailK = k; const t = w && trailColor({ ...w, s: hashSeed(w.uid) }); trailC = t && t.element !== 'steel' ? t.edge : null; } return trailC; },
    get plan() { return g.plan; }, fx: null,
    mobs() { return g.foes; }, allies() { return g.mobs.live.filter((m) => (m.flags & 32) && !(m.flags & 64) && m.owner === g.pid); },
    hit(h) {
      const now = performance.now(); for (const [id, dmg] of h.l) { const m = g.mobs.m.get(id); if (!m) continue; m.mine = 0.4; if ((h.stag || 0) >= 0.5 && m.weight <= 3 && !m.armed) { m.stunT = Math.max(m.stunT || 0, 0.16); if (m.st === 'wind') { m.brokenT = now + 300; m.armed = true; setTimeout(() => { m.armed = false; }, 1500); } } if (h.st?.stun) m.brokenT = now + 300; if (dmg) m.barT = 4; }
      g.ask({ t: 'hit', ...h, kl: g.save.level });
    },
    showHit(m, dmg, crit, o) { m.model?.flash?.('#fff0dc', crit ? 0.6 : 0.38); /* a glint, the painted body stays readable */ if (crit && !o.silent) g.audio.play('crit', { mat: m.type, x: m.x, z: m.z }); if (!g.settings.numbers || o.silent) return; const n = nums.get(m.id) || { m, d: 0, c: 0 }; n.d += dmg; n.c = n.c || crit; nums.set(m.id, n); },
    showHeal(v) { if (g.settings.numbers && v > g.hero.d.maxHp * 0.02) g.fx.number(g.hero.x, 2.1, g.hero.z, '+' + short(v), { color: '#8fe07a' }); },
    /** The nearest monster to a spot. seen: a Set to leave out; los: only with a clear line. */
    nearest(x, z, r, seen, los) { let b = null, bd = r * r; for (const m of g.foes) { if (seen?.has(m)) continue; const d = dist2(m.x, m.z, x, z); if (d < bd && (!los || lineClear(g.plan, x, z, m.x, m.z))) { bd = d; b = m; } } return b; },
    bolt(x, z, x2, z2, y) { ctx.show('bolt', { x: r2(x), z: r2(z), x2: r2(x2), z2: r2(z2), y: y || 1.1 }); },
    breakNear(x, z, r) { for (const p of g.plan.props) if (!g.broken.has(p.id) && dist2(p.x, p.z, x, z) < (r + p.r) ** 2) g.breakProp(p); },
    breakShape(e) { for (const p of g.plan.props) if (!g.broken.has(p.id) && inShape(e, p.x, p.z, p.r)) g.breakProp(p); if (g.plan.cracks.length) { const R = e.r || e.len || 2; for (const d of [0.9, 1.7, 2.5]) if (d < R + 0.6) { const x = e.x + dirX(e.a) * d, z = e.z + dirZ(e.a) * d; if (cellOf(g.plan, x, z) === 4) ctx.breakCrack(Math.floor(x / CELL), Math.floor(z / CELL)); } } },
    breakCrack(cx, cy) { const k = cx + ',' + cy; if (mapped.get(k) > performance.now()) return; mapped.set(k, performance.now() + 600); g.ask({ t: 'brk', cx, cy }); },
    sfx(n, x, z) { const p = { x: x ?? g.hero.x, z: z ?? g.hero.z }; g.audio.play(n, x == null ? {} : p); if (!QUIET.has(n)) say('sfx', { n, x: r2(p.x), z: r2(p.z) }); },
    show(k, o) { g.shows.play(k, o); say(k, o); }, send(m) { say(m.t, m); },
    zone(k, x, z, r, dur) { if (k === 'none') return null; const o = { k, x: r2(x), z: r2(z), r: r2(r), dur }; say('zone', o); return g.shows.play('zone', o); },
    ally(m) { g.ask({ t: 'ally', m }); }, rally(x, z) { g.ask({ t: 'rally', x, z }); },
    corpses(x, z, r, max) { return g.corpses.filter((c) => !c.used && dist2(c.x, c.z, x, z) < r * r).sort((a, b) => dist2(a.x, a.z, x, z) - dist2(b.x, b.z, x, z)).slice(0, max); }, useCorpse(c) { c.used = true; c.mark?.(); },
    goldPile(x, z) { g.drops.add(x, z, { gold: (12 + g.save.level * 5) * g.hero.d.gold }); },
    hurtFx(share, v, e) { g.model?.flash('#c8402e', Math.min(0.5, 0.18 + share * 1.5)); g.emit('hurt', share); if (!e?.quiet) { this.buzz(0.3 + share * 2.5, 90 + share * 300); this.show('hurt', { x: r2(g.hero.x), z: r2(g.hero.z), a: r2(e?.x == null ? g.hero.a + Math.PI : Math.atan2(g.hero.x - e.x, g.hero.z - e.z)), s: r2(share) }); g.audio.play('hurt', {}); if (share > 0.05) g.fx.shake(Math.min(0.5, 0.12 + share * 1.6)); } g.lastFight = g.time; },
    onDown() { g.onDown(); }, onRise() { g.audio.play('revive', {}); g.shows.play('revive', { x: g.hero.x, z: g.hero.z }); say('revive', { x: r2(g.hero.x), z: r2(g.hero.z) }); },
    hitSound(l, F) { let n = 0; for (const m of l) { g.audio.play('hit', { mat: m.type, w: m.weight, x: m.x, z: m.z, by: g.hero.d.F?.style, vol: F && F.t > 0.75 ? 1 : 0.85 }); const k = MAT[m.type] || 'flesh'; g.fx.burst(k, { x: m.x, y: Math.min(1.5, m.h * 0.6), z: m.z, a: Math.atan2(m.x - g.hero.x, m.z - g.hero.z), n: F && F.t > 0.75 ? 1 : 0.6, pow: 1 }); if (++n >= 3) break; } g.lastFight = g.time; },
    buzz(p, ms, sharp) { if (g.settings.buzz) buzz(g.input.mode, p, ms, sharp); },
    shake(p) { g.fx.shake(p); this.buzz(p * 1.4, 70 + p * 120); }, assist: () => (g.input.mode === 'kb' ? 0 : 1), autoSwing: () => !!g.settings.holdSwing,
    cannot(k, why) { g.cannot = { k, why, t: g.time }; if (why === 'mana' && (g.manaT || 0) < g.time) { g.manaT = g.time + 2.5; g.emit('toast', 'Not enough mana', 'bad'); } if (why === 'corpse') g.emit('toast', 'No fallen there', 'bad'); }, did() { g.lastFight = g.time; }, dirty() { g.dirty(); },
    loop(n) { return g.audio.loop(n, {}); }, chargeLoop(on) { charge?.stop(); charge = on ? g.audio.loop('charge', {}) : null; }, shine() { const w = g.model?.weapon || g.model?.held; if (w) g.fx.shine(w); },
    /** Damage numbers: all that hit one monster within a tenth of a second is one number. */
    flush(dt) { numT -= dt; if (numT > 0 || !nums.size) return; numT = 0.1; let n = 0; const l = [...nums.values()].sort((a, b) => b.d - a.d); for (const { m, d, c } of l) { if (n++ >= 12) break; g.fx.number(m.x + (Math.random() - 0.5) * 0.4, m.h + 0.4, m.z, short(d), { big: !!c }); } nums.clear(); },
  };
  return ctx;
}
const QUIET = new Set(['deny', 'ready', 'charged', 'potion', 'hurt', 'shove']);
/** What flies off when it is hit. */
export const MAT = { walker: 'bone', archer: 'bone', raiser: 'bone', pitguard: 'spark', sentinel: 'spark', shade: 'void', wisp: 'void', husk: 'venom', crawler: 'venom', hulk: 'venom', mimic: 'wood', malgroth: 'ember', hollowking: 'spark', blightelder: 'wood', dread: 'void' };
