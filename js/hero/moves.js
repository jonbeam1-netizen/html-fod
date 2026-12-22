// The 20 class moves and their forks. H is the hero, c = {rank, mul, f2:'a'|'b'|null, f4, aim:{a,d,x,z}}.
// All of it runs on the player's own PC; what friends should see goes through H.ctx.show / zone / shots.
import { dist, dist2, dirX, dirZ, angTo, angDiff, lerp, TAU } from '../core/util.js';
import { cellOf, walkable, seeThrough, lineClear } from '../world/grid.js';

/** Last free spot on the way from (x,z) in direction a, at most d metres. over: may cross pits. */
export function reachSpot(H, a, d, over = true) { let bx = H.x, bz = H.z; for (let s = 0.4; s <= d; s += 0.4) { const x = H.x + dirX(a) * s, z = H.z + dirZ(a) * s, v = cellOf(H.ctx.plan, x, z); if (!seeThrough(v) || (!over && v !== 1)) break; if (v === 1) { bx = x; bz = z; } } return { x: bx, z: bz }; }
const act = (H, name, dur, o = {}) => (H.act = { name, t: 0, dur, a: H.a, ...o });
/** For a while, call fn(monster) for each of my kills. */
const hook = (H, s, fn) => { (H.killHooks ||= []).push(fn); H.run(s, () => false, () => { H.killHooks = H.killHooks.filter((f) => f !== fn); }); };
const ring = (H, x, z, r, color, dur = 0.3) => H.ctx.show('ring', { x: r2(x), z: r2(z), r, color, dur });
const pull = (H, x, z, r, p) => H.area(x, z, r, 0.05, { pull: p, el: false, noProc: true, stag: 1 });
const r2 = (v) => Math.round(v * 100) / 100;

export const MOVES = {
  // ---------------- Knight ----------------
  rush(H, c) {
    const long = c.f2 === 'b', dur = long ? 0.55 : 0.34, len = long ? 13 : 7.2, seen = new Set(), a = H.a; let n = 0; H.iframe = Math.max(H.iframe, 0.12); H.ctx.sfx('rush'); H.ctx.show('rush', { x: r2(H.x), z: r2(H.z), a: r2(a), len, dur });
    act(H, 'rush', dur, { move: true, solid: true, tough: 0.7, lock: true, step: (dt) => {
      const blocked = H.go(dirX(a) * len / dur * dt, dirZ(a) * len / dur * dt); H.ctx.breakNear(H.x, H.z, 1.3); const l = H.ctx.mobs().filter((m) => !seen.has(m.id) && dist2(m.x, m.z, H.x + dirX(a) * 0.6, H.z + dirZ(a) * 0.6) < (1.5 + m.r) ** 2); for (const m of l) seen.add(m.id);
      if (l.length) { n += l.length; H.strike(l, 1.5 * c.mul, { push: 3.2, stag: 5, stop: 0.03, wall: c.f2 === 'a' ? 1.1 : 0, st: { stun: long ? 1.5 : 0.7 } }); H.ctx.hitSound(l, { t: 0.7 }); if (c.f4 === 'b' && H.cd.rmb > 0) H.cd.rmb = n >= 3 ? 0.01 : Math.max(0, H.cd.rmb - 0.7); }
      if (blocked && H.act) H.act.t = Math.max(H.act.t, dur - 0.05);
    }, end: () => { H.vx = dirX(a) * 3; H.vz = dirZ(a) * 3; if (n) H.ctx.shake(0.2); if (c.f4 === 'a') { ring(H, H.x, H.z, 4.6, '#cfe0ff'); H.area(H.x, H.z, 4.6, 1.4 * c.mul, { push: 3.2, stag: 4 }); H.ctx.sfx('slam'); } } });
  },
  whirl(H, c) {
    const cut = (r, m) => { H.ctx.show('slash', { x: r2(H.x), z: r2(H.z), a: r2(H.a), reach: r, half: Math.PI, color: H.color(), dir: 1, dur: 0.24 }); const l = H.area(H.x, H.z, r, m * c.mul, { push: 1.2, stag: 3, stop: 0.05 }); if (l.length) { H.ctx.hitSound(l, { t: 0.7 }); H.ctx.shake(0.22); } };
    H.ctx.sfx('whirl'); if (c.f4 === 'b') hook(H, 1.2, () => { H.mp = Math.min(H.d.maxMp, H.mp + 3); H.heal(H.d.maxHp * 0.012, true); }); if (c.f2 === 'a') H.later(0.03, () => { ring(H, H.x, H.z, 7, '#8fb4e8', 0.2); pull(H, H.x, H.z, 7, 2.2); });
    act(H, 'whirl', 0.5, { slow: 0.5, lock: true, hitAt: 0.2, hit: () => { cut(4.2, 2.3); if (c.f2 === 'b') for (let i = 1; i <= 3; i++) H.later(0.07 * i, () => { const r0 = 3 + i * 1.6; ring(H, H.x, H.z, r0 + 1, '#e8eefc', 0.18); H.shape({ k: 'circle', x: H.x, z: H.z, a: 0, r: r0 + 1.6, r0 }, 1.1 * c.mul, { push: 1, stag: 2 }); }); if (c.f4 === 'a') H.later(0.3, () => { if (H.down) return; H.act = H.act || { name: 'whirl', t: 0, dur: 0.35, slow: 0.6 }; H.ctx.sfx('whirl'); cut(4.4, 1.5); }); } });
  },
  guard(H, c) {
    H.ctx.sfx('block'); let n = 0; act(H, 'guard', 2.5, { guard: true, slow: c.f2 === 'b' ? 1 : 0.6, steer: 18, thorns: c.f2 === 'a', blocked: 0, step: (dt) => { if (c.f2 !== 'b') return; n -= dt; if (n <= 0 && H.moving > 0.2) { n = 0.18; const l = H.ctx.mobs().filter((m) => dist2(m.x, m.z, H.x + dirX(H.a), H.z + dirZ(H.a)) < (1.5 + m.r) ** 2); if (l.length) H.strike(l, 0.12, { push: 1.2, stag: 0.6, el: false, noProc: true, quietNum: 1 }); } } });
    const A = H.act; A.end = () => { if (c.f4 === 'a' && A.blocked > 0) { const k = 1.2 + Math.min(5, A.blocked / H.d.maxHp * 9); ring(H, H.x, H.z, 5.4, '#ffe9b0'); H.area(H.x, H.z, 5.4, k * c.mul, { push: 3, stag: 5 }); H.ctx.sfx('slam'); H.ctx.shake(0.3); } if (c.f4 === 'b') H.buff('unshaken', 5, { name: 'Unshaken', color: '#ffe9b0' }); };
  },
  bladerain(H, c) {
    const n = c.f2 === 'a' ? 5 : 3, life = c.f2 === 'b' ? 7 : 4, wide = c.f4 === 'a'; act(H, 'castbig', 0.45, { slow: 0.4, hitAt: 0.2, hit: () => { H.ctx.sfx('bladerain'); for (let i = 0; i < n; i++) H.shots.add({ kind: 'blade', a: H.a + i / n * TAU, speed: 13, life, r: wide ? 1.35 : 0.75, scale: wide ? 1.5 : 1.15, mul: 0.95 * c.mul, pierce: 9999, rehit: 0.4, bounce: true, push: 0.3, stag: 1.5, back: c.f4 === 'b',
      steer: (s) => { const d = dist(s.x, s.z, H.x, H.z); if (s.back && s.t > s.life - 0.9) { if (!s.home) { s.home = true; s.mul *= 2; s.seen.clear(); s.ghost = true; s.speed = 20; } s.a = angTo(s.x, s.z, H.x, H.z); if (d < 1) s.t = s.life; return; } if (d > 8.5 && Math.abs(angDiff(s.a, angTo(s.x, s.z, H.x, H.z))) > 1.7) { s.a = angTo(s.x, s.z, H.x, H.z) + (Math.random() - 0.5) * 1.3; s.seen.clear(); } } }); } });
  },
  // ---------------- Barbarian ----------------
  leap(H, c) {
    const to = reachSpot(H, H.aimA, Math.min(9.5, Math.max(2, c.aim.d))), x0 = H.x, z0 = H.z, d = dist(x0, z0, to.x, to.z), dur = 0.34 + d * 0.02, free = H.has('bounce'); H.buffs.delete('bounce'); H.iframe = Math.max(H.iframe, dur); H.ctx.sfx('leap');
    act(H, 'leap', dur, { move: true, solid: true, lock: true, step: (dt, p) => { p = Math.min(1, p); H.x = lerp(x0, to.x, p); H.z = lerp(z0, to.z, p); }, end: () => { H.x = to.x; H.z = to.z; const r = c.f2 === 'a' ? 5.2 : 3.6; H.ctx.show('decal', { kind: 'crack', x: r2(H.x), z: r2(H.z), r: r * 0.7, dur: 5 }); ring(H, H.x, H.z, r, '#ffcf9a', 0.25); H.ctx.sfx('slam'); H.ctx.shake(0.4);
      if (c.f4 === 'b') { const weak = H.ctx.mobs().filter((m) => m.role !== 'boss' && m.hp < 30 && dist2(m.x, m.z, H.x, H.z) < (r + m.r) ** 2); if (weak.length) H.strike(weak, 60, { push: 2, noProc: true, el: false }); } const l = H.area(H.x, H.z, r, 2.4 * c.mul, { push: 2.2, stag: 5, stop: 0.06 }); act(H, 'slam', 0.22, { slow: 0.3, hitAt: 9 });
      if (l.length && c.f2 === 'b' && !free) { H.charges.rmb = Math.max(1, H.charges.rmb); H.buff('bounce', 1.6); H.buff('clearmind', 1.6, { name: 'Free leap', color: '#ffcf9a' }); }
      if (c.f4 === 'a') { const x = H.x, z = H.z; H.later(0.5, () => { ring(H, x, z, r + 0.8, '#ff9a5a', 0.25); H.area(x, z, r + 0.8, 1.4 * c.mul, { push: 1.5, stag: 3 }); H.ctx.sfx('slam'); }); } } });
  },
  storm(H, c) {
    let n = 0, ax = 0, extra = 0; const A = act(H, 'storm', 2, { slow: 0.95, tough: c.f4 === 'b' ? 0.6 : 0.15, step: (dt) => { n -= dt; if (n <= 0) { n = 0.22 / Math.min(1.5, H.d.speed); if (c.f2 === 'a') pull(H, H.x, H.z, 6, 0.9); H.ctx.show('slash', { x: r2(H.x), z: r2(H.z), a: r2(Math.random() * TAU), reach: 3.4, half: 2.6, color: H.color(), dir: 1, dur: 0.16 }); const l = H.area(H.x, H.z, 3.4, 0.72 * c.mul, { push: 0.35, stag: 1.2 }); if (l.length) H.ctx.hitSound(l, { t: 0.5 }); H.ctx.sfx('swing_heavy'); }
      if (c.f4 === 'a') { ax -= dt; if (ax <= 0) { ax = 0.24; const m = H.ctx.nearest(H.x, H.z, 11, null, true); H.shots.add({ kind: 'axe', a: m ? angTo(H.x, H.z, m.x, m.z) : Math.random() * TAU, speed: 17, life: 0.7, r: 0.6, mul: 0.7 * c.mul, pierce: 1, push: 0.4 }); } } } });
    const loop = H.ctx.loop('storm'); A.end = () => loop?.stop(); H.run(6, () => H.act !== A, () => loop?.stop()); if (c.f2 === 'b') hook(H, 5.2, () => { if (H.act === A && extra < 3) { extra += 0.3; A.dur += 0.3; } });
  },
  rage(H, c) {
    H.ctx.sfx('rage'); act(H, 'roar', 0.4, { slow: 0.4, hitAt: 0.15, hit: () => { H.buff('rage', 7, { name: 'Blood Rage', color: '#ff5a4a' }); H.lastStand = c.f4 === 'b'; H.ctx.show('roar', { x: Math.round(H.x * 100) / 100, z: Math.round(H.z * 100) / 100, r: c.f4 === 'a' ? 7 : 2.5 }); if (c.f4 === 'a') { H.area(H.x, H.z, 7, 0.5 * c.mul, { push: 1.5, stag: 5, st: { stun: 1.6 } }); H.ctx.shake(0.3); } let add = 0; if (c.f2 === 'b') hook(H, 14.5, () => { const b = H.buffs.get('rage'); if (b && add < 7) { add++; b.left = Math.min(b.left + 1, 7); } }); } });
  },
  quake(H, c) {
    act(H, 'slam', 0.6, { slow: 0, lock: true, tough: 0.5, hitAt: 0.3, hit: () => { H.ctx.sfx('slam'); H.ctx.shake(0.5); const x0 = H.x, z0 = H.z, m = 3.4 * c.mul, up = c.f4 === 'b';
      const pop = (x, z, r, i) => { if (!walkable(H.ctx.plan, x, z)) return false; H.ctx.show('burst', { k: 'rock', x: r2(x), y: 0.1, z: r2(z), n: 12, pow: 1.5 }); H.ctx.show('decal', { kind: 'crack', x: r2(x), z: r2(z), r, dur: 6 }); const l = H.area(x, z, r, m, { push: up ? 0.2 : 1.4, stag: 8, st: up ? { stun: 1.3 } : {} }); H.ctx.sfx('land', x, z); if (up && l.length) { H.ctx.show('lift', { ids: l.map((q) => q.id) }); H.later(0.5, () => { const s = l.filter((q) => !q.dead); if (s.length) H.strike(s, 1.5 * c.mul, { push: 0, stag: 3, x, z }); }); } if (c.f4 === 'a' && i % 2 === 0) H.ground('lava', x, z, r * 0.9, 4, 0.5 * c.mul); return true; };
      if (c.f2 === 'b') for (let k = 1; k <= 3; k++) H.later(k * 0.16, () => { const n = 4 + k * 4; for (let i = 0; i < n; i++) { const a = i / n * TAU; H.ctx.show('burst', { k: 'rock', x: r2(x0 + dirX(a) * k * 2.8), y: 0.1, z: r2(z0 + dirZ(a) * k * 2.8), n: 4, pow: 1.2 }); } H.shape({ k: 'circle', x: x0, z: z0, a: 0, r: k * 2.8 + 1.5, r0: k === 1 ? 0 : k * 2.8 - 1.4 }, m, { push: up ? 0.2 : 1.6, stag: 8, x: x0, z: z0, st: up ? { stun: 1.3 } : {} }); if (c.f4 === 'a') for (let i = 0; i < 5; i++) { const a = (i + k * 0.4) / 5 * TAU; H.ground('lava', x0 + dirX(a) * k * 2.8, z0 + dirZ(a) * k * 2.8, 1.4, 4, 0.5 * c.mul); } });
      else for (const off of c.f2 === 'a' ? [0, -0.5, 0.5] : [0]) { let open = true; for (let i = 1; i <= 7; i++) H.later(i * 0.07, () => { if (open) open = pop(x0 + dirX(c.aim.a + off) * i * 2.1, z0 + dirZ(c.aim.a + off) * i * 2.1, 1.9, i); }); } } });
  },
  // ---------------- Battlemage ----------------
  orb(H, c) {
    const heavy = c.f2 === 'b'; act(H, 'cast', 0.34, { slow: 0.7, lock: true, hitAt: 0.13, hit: () => { H.ctx.sfx('orb');
      const boom = (s, small) => { H.ctx.show('ring', { x: r2(s.x), z: r2(s.z), r: small ? 1.7 : 3, color: s.color, dur: 0.22 }); H.ctx.sfx('explode', s.x, s.z); if (!small) { H.ctx.shake(0.12); if (c.f4 === 'a') pull(H, s.x, s.z, 6, 2.4); if (c.f2 === 'a') for (let i = 0; i < 4; i++) H.shots.add({ kind: 'orb', x: s.x, z: s.z, a: H.a + Math.PI / 4 + i * TAU / 4, speed: 13, life: 0.32, r: 0.5, scale: 0.55, splash: 1.7, popEnd: true, mul: 0.75 * c.mul, push: 0.4, onEnd: (q) => boom(q, true) }); } };
      H.shots.add(heavy ? { kind: 'orb', a: H.a, speed: 6.5, life: 2.4, r: 1.6, scale: 2.1, mul: 0.8 * c.mul, pierce: 9999, rehit: 0.33, push: 0.2, stag: 1.5, onEnd: (s) => { H.area(s.x, s.z, 3.2, 1.8 * c.mul, { push: 1.5 }); boom(s); }, steer: c.f4 === 'a' ? (s, dt) => { s.g = (s.g || 0) - dt; if (s.g <= 0) { s.g = 0.3; pull(H, s.x, s.z, 4.5, 0.8); } } : null }
        : { kind: 'orb', a: H.a, speed: 16, life: Math.min(1, Math.max(0.25, c.aim.d / 16)), r: 0.5, splash: 3, popEnd: true, mul: 2.1 * c.mul, push: 1.2, stag: 2.5, onEnd: (s) => boom(s) }); } });
  },
  nova(H, c) {
    const go = (r, m) => { ring(H, H.x, H.z, r, '#bfe6ff', 0.35); H.ctx.sfx('nova'); H.area(H.x, H.z, r, m * c.mul, { push: 0.8, stag: 2, st: { freeze: c.f2 === 'a' ? 3 : 1.6, slow: [0.4, 3] } }); }; act(H, 'castbig', 0.36, { slow: 0.4, hitAt: 0.12, hit: () => { go(5.8, 1.7); if (c.f2 === 'b') H.later(0.55, () => !H.down && go(7.2, 1.4)); if (c.f4 === 'b') H.buff('shell', 2.5, { name: 'Rune Shell', color: '#bfe6ff' });
      if (c.f4 === 'a') hook(H, 4, (m) => { if (m.flags & 1) { H.ctx.show('burst', { k: 'frost', x: r2(m.x), y: 0.8, z: r2(m.z), n: 14, pow: 1.6 }); H.ctx.sfx('shatter', m.x, m.z); H.later(0.05, () => H.area(m.x, m.z, 2.8, 0.9 * c.mul, { push: 0.5, noProc: true })); } }); } });
  },
  blink(H, c) {
    const to = reachSpot(H, H.aimA, Math.min(8.5, Math.max(3, c.aim.d))), x = H.x, z = H.z, blast = (px, pz) => { ring(H, px, pz, 3, '#c79aff', 0.24); H.area(px, pz, 3, 1.4 * c.mul, { push: 1.4, stag: 2.5 }); }; H.ctx.sfx('blink'); H.ctx.show('blink', { x: r2(x), z: r2(z), x2: r2(to.x), z2: r2(to.z) }); H.iframe = Math.max(H.iframe, 0.3); H.x = to.x; H.z = to.z; H.jump = (H.jump || 0) + 1; blast(x, z); if (c.f2 === 'b') blast(to.x, to.z);
    if (c.f4 === 'a') { H.ctx.ally({ kind: 'decoy', x, z, hp: 1e9, dmg: 0, cap: 1, dur: 3.5 }); H.hidden = 0.8; } if (c.f4 === 'b' && !c.free) H.buff('clearmind', 4, { name: 'Clear Mind', color: '#c79aff' }); act(H, 'blink', 0.16, { slow: 0.6 });
  },
  starfall(H, c) {
    const R = c.f2 === 'a' ? 7 : 4.4; let cx = c.aim.x, cz = c.aim.z, n = 0, k = 0; const fall = (x, z, r, m, big) => { H.ctx.show('meteor', { x: r2(x), z: r2(z), r, dur: big ? 0.9 : 0.5 }); H.later(big ? 0.9 : 0.5, () => { H.area(x, z, r, m * c.mul, { push: big ? 3 : 1, stag: big ? 9 : 3, wallsOk: true }); H.ctx.sfx(big ? 'explode' : 'meteor', x, z); H.ctx.shake(big ? 0.6 : 0.1); if (c.f4 === 'b' && k++ % 3 === 0) H.ground('fire', x, z, r, 3.5, 0.4 * c.mul); }); };
    act(H, 'castbig', 0.5, { slow: 0.4, hitAt: 0.2, hit: () => H.run(4, (dt) => { if (c.f2 === 'b') { const a = H.aim(); cx += (a.x - cx) * Math.min(1, dt * 4); cz += (a.z - cz) * Math.min(1, dt * 4); } n -= dt; if (n <= 0) { n = R > 5 ? 0.1 : 0.15; const l = H.ctx.mobs().filter((m) => dist2(m.x, m.z, cx, cz) < R * R); let x, z; if (l.length && Math.random() < 0.45) { const m = l[(Math.random() * l.length) | 0]; x = m.x; z = m.z; } else { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * R; x = cx + dirX(a) * r; z = cz + dirZ(a) * r; } if (seeThrough(cellOf(H.ctx.plan, x, z))) fall(x, z, 2, 1.05); } }, () => { if (c.f4 === 'a') fall(cx, cz, 6.5, 6, true); }) });
  },
  // ---------------- Pathfinder ----------------
  split(H, c) {
    act(H, 'swing', 0.34, { style: 'bow', n: 2, slow: 0.8, lock: true, pose: 'swing', hitAt: 0.13, hit: () => { H.ctx.sfx('arrowrain'); const n = c.f2 === 'b' ? 9 : 5, group = new Map(); const near = c.f4 === 'b' && H.ctx.nearest(H.x, H.z, 4.2); for (let i = 0; i < n; i++) H.shots.add({ kind: 'arrow', a: H.a + (i - (n - 1) / 2) * 0.13, speed: 30, life: 0.6, r: 0.5, mul: 1.05 * c.mul * (near ? 2 : 1), pierce: c.f2 === 'a' ? 9999 : 0, bounce: c.f4 === 'a' ? 3 : 0, push: near ? 2.4 : 0.4, stag: near ? 4 : 1, group, sure: H.has('shadow') }); H.buffs.delete('shadow'); } });
  },
  snare(H, c) {
    const thr = (x, z) => { H.ctx.show('lob', { k: 'snare', x: r2(H.x), z: r2(H.z), x2: r2(x), z2: r2(z), dur: 0.35 }); H.later(0.35, () => { const r = c.f2 === 'b' ? 4.8 : 3.1, F = H.ctx.zone('brambles', x, z, r, 4); H.ctx.sfx('brambles', x, z); let n = 0; H.run(4, (dt) => { n -= dt; if (n <= 0) { n = 0.45; const l = H.ctx.mobs().filter((m) => dist2(m.x, m.z, x, z) < (r + m.r * 0.5) ** 2); if (l.length) H.strike(l, 0.42 * c.mul, { push: 0, stag: 0.2, x, z, st: { slow: [0.94, 0.7], ...(c.f4 === 'a' ? { mark: [0.4, 1] } : {}) } }); } }, () => { F?.end?.(); if (c.f4 === 'b') { ring(H, x, z, r + 1, '#ffb05a'); H.area(x, z, r + 1, 2.8 * c.mul, { push: 2.4, stag: 5 }); H.ctx.sfx('explode', x, z); H.ctx.shake(0.25); } }); }); };
    act(H, 'throw', 0.3, { slow: 0.8, hitAt: 0.1, hit: () => { H.ctx.sfx('trap'); const s = reachSpot(H, H.aimA, Math.min(11, c.aim.d)); thr(s.x, s.z); if (c.f2 === 'a') { const o = c.aim.a + Math.PI / 2, x = s.x + dirX(o) * 4, z = s.z + dirZ(o) * 4; walkable(H.ctx.plan, x, z) ? thr(x, z) : thr(s.x - dirX(o) * 4, s.z - dirZ(o) * 4); } } });
  },
  vault(H, c) {
    const back = H.aimA + Math.PI, aim = H.aimA, x = H.x, z = H.z; H.iframe = Math.max(H.iframe, 0.34); H.ctx.sfx('leap'); if (c.f4 === 'b') H.ground('spikes', x, z, 2.4, 5, 0.35 * c.mul, { st: { slow: [0.9, 1] } });
    const vol = () => { for (let i = -1; i <= 1; i++) H.shots.add({ kind: 'arrow', a: aim + i * 0.15, speed: 30, life: 0.55, r: 0.5, mul: 0.95 * c.mul, push: 0.5, stag: 1.2 }); H.ctx.sfx('bow'); };
    act(H, 'vault', 0.38, { move: true, solid: true, lock: true, step: (dt) => H.go(dirX(back) * 17 * dt, dirZ(back) * 17 * dt), end: () => { if (c.f2 === 'b') { H.hidden = 2; H.buff('shadow', 4, { name: 'Unseen', color: '#a8d8b0' }); } } }); H.a = aim; for (let i = 0; i < (c.f2 === 'a' ? 3 : 1); i++) H.later(0.08 + i * 0.1, vol);
  },
  arrowstorm(H, c) {
    let n = 0; const dur = c.f2 === 'b' ? 7 : 4, gap = c.f2 === 'a' ? 0.055 : 0.11; if (c.f4 === 'b') H.buff('windrun', dur, { name: 'Wind Runner', color: '#cff0c0' }); H.ctx.sfx('arrowrain'); H.buff('arrows', dur, { name: 'Arrow Storm', color: '#cff0c0' }); H.run(dur, (dt) => { if (H.down) return true; n -= dt; while (n <= 0) { n += gap; const m = H.ctx.nearest(H.x, H.z, 12, null, true); H.shots.add({ kind: 'arrow', a: m ? angTo(H.x, H.z, m.x, m.z) + (Math.random() - 0.5) * 0.12 : Math.random() * TAU, speed: 30, life: 0.5, r: 0.5, mul: 0.62 * c.mul, splash: c.f4 === 'a' ? 1.7 : 0, push: 0.3, stag: 0.8 }); } });
  },
  // ---------------- Gravecaller ----------------
  raise(H, c) {
    const giant = c.f2 === 'b', cap = giant ? 1 : c.f2 === 'a' ? 6 : 3, kind = giant ? 'giant' : c.f4 === 'a' && (H.raised = (H.raised || 0) + 1) % 2 === 0 ? 'bowdead' : 'skeleton', mine = H.ctx.allies(); act(H, 'raise', 0.4, { slow: 0.6, hitAt: 0.16, hit: () => { H.ctx.sfx('raise'); const s = reachSpot(H, H.aimA, Math.min(7, c.aim.d), false);
      if (mine.length >= cap + (giant && c.f4 === 'a' ? 2 : 0)) { H.ctx.rally(c.aim.x, c.aim.z); ring(H, c.aim.x, c.aim.z, 1.5, '#5ae0c0'); return; } raiseOne(H, giant && mine.some((m) => m.ti === 4) ? 'bowdead' : kind, s.x, s.z, c.mul, 99, 0, c.f4 === 'b'); if (c.rank >= 3 && !giant && mine.length < cap - 1) raiseOne(H, kind, s.x + 1.2, s.z, c.mul, 99, 0, c.f4 === 'b'); } });
  },
  burst(H, c) {
    const list = H.ctx.corpses(c.aim.x, c.aim.z, 5.5, 7); if (!list.length) { H.mp += H.costOf('q'); H.charges.q = 1; H.cd.q = 0; H.ctx.sfx('deny'); H.ctx.cannot('q', 'corpse'); return; } act(H, 'cast', 0.3, { slow: 0.7, hitAt: 0.1, hit: () => {
      const hurt = new Set(), pop = (x, z, m, gen) => { H.ctx.show('burst', { k: 'bone', x: r2(x), y: 0.3, z: r2(z), n: 14, pow: 1.7 }); ring(H, x, z, 3, '#9af0d8', 0.2); H.ctx.sfx('corpse', x, z); const st = c.f4 === 'b' ? { slow: [0.75, 3] } : {}; if (c.f2 === 'a' && gen < 3) { const f = (k) => { if (dist2(k.x, k.z, x, z) < 14) H.later(0.12, () => pop(k.x, k.z, m * 0.7, gen + 1)); }; (H.killHooks ||= []).push(f); H.run(0.3, () => false, () => { H.killHooks = H.killHooks.filter((q) => q !== f); }); } const near = H.ctx.mobs().filter((q) => dist2(q.x, q.z, x, z) < (3 + q.r) ** 2 && lineClear(H.ctx.plan, x, z, q.x, q.z)), o = { x, z, push: 1.6, stag: 3, st, noProc: true }, fresh = near.filter((q) => !hurt.has(q.id)), again = near.filter((q) => hurt.has(q.id)); /* the first blast bites, the next ones on the same monster only a third */ H.ctx.breakNear(x, z, 3); if (fresh.length) H.strike(fresh, m * c.mul, o); if (again.length) H.strike(again, m * c.mul * 0.33, o); for (const q of fresh) hurt.add(q.id); if (c.f4 === 'a' && gen === 0) for (let i = 0; i < 6; i++) H.shots.add({ kind: 'boneshard', x, z, a: i / 6 * TAU + x, speed: 19, life: 0.5, r: 0.5, mul: 0.55 * c.mul, pierce: 1, push: 0.3 }); };
      list.forEach((k, i) => H.later(i * 0.06, () => { H.ctx.useCorpse(k); pop(k.x, k.z, 1.5, 0); if (c.f2 === 'b') { H.heal(H.d.maxHp * 0.025); H.mp = Math.min(H.d.maxMp, H.mp + 4); } })); } });
  },
  spears(H, c) {
    const x = H.x, z = H.z, hurt = (l) => { if (c.f4 === 'a' && l.length) H.heal(H.d.maxHp * 0.006 * Math.min(6, l.length)); if (c.f4 === 'b') for (const m of l) if (m.weight >= 3 && H.ctx.allies().length < 6) raiseOne(H, 'skeleton', m.x, m.z, c.mul, 6, 20); }; act(H, 'castbig', 0.42, { slow: 0.3, hitAt: 0.14, hit: () => { H.ctx.sfx('bonewall');
      if (c.f2 === 'a') { for (let i = 1; i <= 8; i++) H.later(i * 0.05, () => { const px = x + dirX(c.aim.a) * i * 1.8, pz = z + dirZ(c.aim.a) * i * 1.8; if (!walkable(H.ctx.plan, px, pz)) return; H.ctx.zone('spikes', px, pz, 1.3, 2.5); hurt(H.area(px, pz, 1.7, 2.2 * c.mul, { push: 0.4, stag: 5, st: { stun: 0.9 } })); H.ground('none', px, pz, 1.4, 2.3, 0.3 * c.mul, { st: { slow: [0.8, 0.7] } }); }); return; }
      const go = (r, m) => { const n = Math.round(r * 2.4); for (let i = 0; i < n; i++) { const a = i / n * TAU, px = x + dirX(a) * r, pz = z + dirZ(a) * r; if (walkable(H.ctx.plan, px, pz)) H.ctx.zone('spikes', px, pz, 0.8, 3); } hurt(H.area(x, z, r + 1, m * c.mul, { push: 1.8, stag: 5, st: { stun: 0.45 } })); let t = 0; H.run(3, (dt) => { t -= dt; if (t <= 0) { t = 0.4; const l = H.ctx.mobs().filter((q) => Math.abs(dist(q.x, q.z, x, z) - r) < 0.9 + q.r); if (l.length) H.strike(l, 0.25 * c.mul, { x, z, push: 0.8, stag: 0.5, noChain: true, quietNum: 1, st: { slow: [0.7, 0.6] } }); } }); }; go(3.2, 1.8); if (c.f2 === 'b') H.later(0.35, () => go(6.2, 1.6)); H.ctx.shake(0.25); } });
  },
  gravetide(H, c) {
    const x = H.x, z = H.z; if (c.f4 === 'a') { let n = 0; hook(H, 3.2, (m) => { if (n++ < 6) raiseOne(H, 'skeleton', m.x, m.z, c.mul, 9, 12); }); } const wave = (m, back) => { const seen = new Set(), T = 0.75; H.ctx.show('tide', { x: r2(x), z: r2(z), r: 11, dur: T, back: back ? 1 : 0 }); H.ctx.sfx('tide', x, z); H.run(T, (dt, t) => { const r = back ? 11 * (1 - t / T) : 11 * t / T; for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, d = Math.max(0.8, r); H.ctx.breakNear(x + dirX(a) * d, z + dirZ(a) * d, 0); } const l = H.ctx.mobs().filter((q) => !seen.has(q.id) && Math.abs(dist(q.x, q.z, x, z) - r) < 1.4 + q.r); for (const q of l) seen.add(q.id); if (l.length) H.strike(l, m * c.mul, { x, z, push: back ? 0 : 1.6, pull: back ? 1.2 : 0, stag: 6, st: c.f2 === 'b' ? { stun: 2.4 } : {} }); }); };
    act(H, 'castbig', 0.6, { slow: 0.2, tough: 0.5, hitAt: 0.25, hit: () => { H.ctx.shake(0.35); wave(3.2); if (c.f2 === 'a') H.later(0.95, () => wave(2.2, true)); if (c.f4 === 'b') { H.later(0.6, () => wave(1.9)); H.later(1.2, () => wave(1.9)); } } });
  },
};
/** Ask the host to raise one of the hero's dead. Their strength follows the hero, not the floor. */
export function raiseOne(H, kind, x, z, mul, cap, dur, boom) { const big = kind === 'giant', p = H.dmgMul('move') * mul; H.ctx.ally({ kind, x: r2(x), z: r2(z), hp: Math.round(H.d.maxHp * (big ? 2 : 0.4)), dmg: Math.round(p * (big ? 2 : kind === 'bowdead' ? 0.55 : 0.6)), cap, dur: dur || 0, boom: boom ? Math.round(p * (big ? 3 : 1.2)) : 0 }); H.ctx.show('raise', { x: r2(x), z: r2(z), big: big ? 1 : 0 }); }
