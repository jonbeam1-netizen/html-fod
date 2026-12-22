// What the bosses do, written as little scripts: "yield 0.5" waits half a second, "yield 0" waits one step.
// Every blow is announced by the boss's own body (it rises for the whole wind-up, the blow falls at the peak) and leaves an opening afterwards.
// Marks are only for things that would really show: a shadow under something falling, stone heaving before something breaks through.
import { clamp, dist, angTo, angDiff, dirX, dirZ, TAU } from '../core/util.js';
import { moveCircle, walkable } from '../world/grid.js';
import { FINAL_LEVEL } from '../data/levels.js';
const tmp = { x: 0, z: 0, hit: false };

export function makeBossBrain(type, sim, b) {
  const R = sim.rng, home = { x: b.x, z: b.z }, late = sim.info.level > FINAL_LEVEL ? Math.max(0.72, 0.92 - (sim.info.level - FINAL_LEVEL) * 0.012) : 1;   // later rounds: shorter warnings
  let wait = 0.6, during = null, gen = null, script = null; b.phase = 1; b.st = 'idle';
  const A = {
    set(st, anim, dur) { b.st = st; b.t = 0; b.dur = dur; if (anim) { b.bi = Math.max(0, b.def.anims.indexOf(anim)); b.atk = { id: anim }; b.ai = -1; } else b.atk = null; },
    /** The player to go for: mostly the nearest, sometimes another one. */
    target(any) { const l = [...sim.players.values()].filter((p) => !p.down && !p.safe && !p.hidden); if (!l.length) return null; if (any || R() < 0.3) return R.pick(l); return l.sort((p, q) => dist(p.x, p.z, b.x, b.z) - dist(q.x, q.z, b.x, b.z))[0]; },
    all: () => [...sim.players.values()].filter((p) => !p.down && !p.safe),
    face(T, rate) { return (dt) => { if (T) b.a += clamp(angDiff(b.a, angTo(b.x, b.z, T.x, T.z)), -rate * dt, rate * dt); }; },
    /** Walk up to range (or give up after a while). */
    * approach(T, range, max = 2.6) { A.set('move', null, 1); let t = 0; while (T && !T.down && dist(b.x, b.z, T.x, T.z) > range && t < max) { const dt = A.dt; t += dt; b.a += clamp(angDiff(b.a, angTo(b.x, b.z, T.x, T.z)), -3.5 * dt, 3.5 * dt); const v = b.spd * (1 + (b.phase - 1) * 0.15) * dt; if (T.field) sim.follow(b, T, b.spd * (1 + (b.phase - 1) * 0.15), dt); else { moveCircle(sim.plan, b.x, b.z, dirX(b.a) * v, dirZ(b.a) * v, 0.8, tmp); b.x = tmp.x; b.z = tmp.z; } yield 0; } },
    /** Warn, then strike. shape as in monsters.js (kind, reach/half, r, len/width, dmg...). */
    * hit(anim, wind, shape, T, rec = 0.8, o = {}) {
      if (sim.time - (b.lastBlow ?? -9) > 1.2) wind = Math.max(wind, 0.85); wind *= late; A.set('wind', anim, wind);   // a blow out of nowhere gets a full warning; the next ones in a row may be quicker
      const lock = wind * 0.55; during = A.face(T, 3); yield lock; during = A.face(T, 0.7); const f = shape.ahead || 0, x = b.x + dirX(b.a) * f, z = b.z + dirZ(b.a) * f;
      yield wind - lock; during = null; A.set('strike', anim, 0.25); yield 0.11; /* the weapon arrives */ b.lastBlow = sim.time; sim.strike(b, shape.kind === 'circle' ? { ...shape, x, z } : shape); yield 0.14; if (rec) { A.set('rec', anim, rec); yield rec; } },
    /** Rings running outwards; jump over or dash through them. */
    waves(x, z, n, gap, dmg, el) { for (let i = 0; i < n; i++) sim.after(0.25 + i * gap, () => { const r0 = 3 + i * 3; sim.strike(b, { kind: 'circle', x, z, a: 0, r: r0 + 1.6, r0, dmg, push: 1.5, el, low: 1, fx: 'wave' }); }); },
    /** Something thrown high that lands on a marked spot. */
    lob(k, x, z, r, delay, dmg, el, pool) { if (!walkable(sim.plan, x, z)) return; sim.mark({ look: 'shadow', kind: 'circle', x, z, r, dur: delay }); sim.emit({ t: 'lob', k, x: b.x, z: b.z, x2: x, z2: z, dur: delay, h: b.def.h }); sim.after(delay, () => { if (sim.bossDead) return; sim.strike(b, { kind: 'circle', x, z, a: 0, r, dmg, push: 1.5, el, fx: k }); if (pool) sim.zone({ k: pool, x, z, r: r * 0.9, dur: 6, d: b.dmg * 0.45, el }); }); },
    ring(shot, n, a0, speed, dmg, el, sc) { for (let i = 0; i < n; i++) sim.shoot(b, { shot, speed, dmg, el, life: 4, sc }, a0 + i / n * TAU); },
    add(types, n) { const alive = [...sim.units.values()].filter((u) => !u.ally && u !== b).length; for (let i = 0; i < Math.min(n + sim.n - 1, 12 - alive); i++) { const a = R() * TAU, u = sim.spawn(R.pick(types), b.x + dirX(a) * R.range(4, 8), b.z + dirZ(a) * R.range(4, 8), { rise: true, summoned: true }); sim.unstick(u); } },
    * roar(adds, n) { b.immune = true; A.set('wind', 'roar', 0.8); during = A.face(A.target(), 5); yield 0.8; during = null; A.set('strike', 'roar', 0.9); sim.emit({ t: 'fx', k: 'roar', x: b.x, z: b.z, r: 9 }); sim.strike(b, { kind: 'circle', r: 6, dmg: 0.4, push: 6, fx: 'roar' }); if (adds) A.add(adds, n); yield 0.9; b.immune = false; A.set('move', null, 1); yield 0.4; },
    dt: 0.016,
  };
  const S = { malgroth, hollowking, blightelder, dread };
  function start() { gen = (S[type] || malgroth)(b, sim, A, R); }
  start();
  return {
    onHit() {},
    update(dt) {
      A.dt = dt; if (!sim.players.size) return; if (!A.all().length) { b.st = 'idle'; b.t = 0; return; }
      if (dist(b.x, b.z, home.x, home.z) > 34) { b.x = home.x; b.z = home.z; b.jump = (b.jump || 0) + 1; }
      const want = b.hp / b.max > 0.66 ? 1 : b.hp / b.max > 0.33 ? 2 : 3; if (want > b.phase && b.st !== 'strike' && !b.immune) { b.phase = want; during = null; const pg = A.roar(b.adds?.[want - 2], 3 + want); const main = gen; gen = (function* () { yield* pg; start(); void main; })(); wait = 0; }
      if (during) during(dt); wait -= dt; let guard = 0; while (wait <= 0 && guard++ < 4) { const r = gen.next(); if (r.done) { if (guard > 3) break; continue; } if (r.value <= 0) { wait = 0; break; } wait += r.value; }
    },
  };
}

function* malgroth(b, sim, A, R) {
  b.adds = [['imp'], ['imp', 'hound']]; let n = 0; if (!b.met) { b.met = true; yield* A.roar(); }
  while (true) {
    const T = A.target(); if (!T) { yield 0.3; continue; } const d = dist(b.x, b.z, T.x, T.z), p = b.phase; n++;
    if (d > 9 && R() < 0.65) { // charge: stands open when it hits a wall
      A.set('wind', 'charge', 1); const f = A.face(T, 2.6); for (let t = 0; t < 0.6; t += A.dt) { f(A.dt); yield 0; } yield 0.45; A.set('strike', 'charge', 1); let hit = false, gone = 0;
      sim.strike(b, { kind: 'line', len: 17, width: 3.2, dmg: 1.9, push: 5 }); while (gone < 16 && !hit) { const v = 21 * A.dt; gone += v; moveCircle(sim.plan, b.x, b.z, dirX(b.a) * v, dirZ(b.a) * v, 1.2, tmp); hit = tmp.hit; b.x = tmp.x; b.z = tmp.z; yield 0; }
      if (hit) { sim.emit({ t: 'fx', k: 'slam', x: b.x, z: b.z, r: 3 }); A.set('stun', null, 2); yield 2; } else { A.set('rec', 'charge', 0.9); yield 0.9; } continue; }
    if (n % 4 === 0) { A.set('wind', 'throw', 0.9); yield 0.9; A.set('strike', 'throw', 0.4); for (let i = 0; i < 4 + p * 2 + sim.n; i++) { const q = i < sim.n * 2 ? A.target(true) || T : T, a = R() * TAU, r = i < sim.n ? 0.5 : R.range(2, 7); A.lob('rockfall', q.x + dirX(a) * r, q.z + dirZ(a) * r, 2, 1 + i * 0.12, 1.4, 'fire', p >= 2 && i % 2 ? 'lava' : null); } yield 1.4; continue; }
    if (p >= 2 && n % 3 === 0) { yield* A.approach(T, 8); A.set('wind', 'breath', 0.9); const f = A.face(T, 1.6); for (let t = 0; t < 0.9; t += A.dt) { f(A.dt); yield 0; } A.set('strike', 'breath', 1.7); const s = R() < 0.5 ? 1 : -1; for (let i = 0; i < 7; i++) { sim.strike(b, { kind: 'arc', reach: 10, half: 0.4, dmg: 0.6, el: 'fire', fx: 'breath' }); for (let t = 0; t < 0.24; t += A.dt) { b.a += s * (p === 3 ? 0.95 : 0.7) * A.dt; yield 0; } } A.set('rec', 'breath', 1.1); yield 1.1; continue; }
    yield* A.approach(T, 4.6); if (R() < 0.45) { yield* A.hit('slam', 1.05, { kind: 'circle', ahead: 3, r: 4.2, dmg: 2.1, push: 4, big: 1, low: 1, fx: 'slam' }, T, 0.3); A.waves(b.x + dirX(b.a) * 3, b.z + dirZ(b.a) * 3, p + 1, 0.42, 1.1, 'fire'); A.set('rec', 'slam', 1.1); yield 1.1; }
    else { yield* A.hit('cleave', 0.8, { kind: 'arc', reach: 6.4, half: 1.25, dmg: 1.8, push: 3 }, T, p >= 2 ? 0.1 : 0.9); if (p >= 2) yield* A.hit('cleave', 0.55, { kind: 'arc', reach: 6.4, half: 1.25, dmg: 1.6, push: 3 }, T, 1); }
  }
}
function* hollowking(b, sim, A, R) {
  b.adds = [['shade'], ['shade', 'wisp']]; let n = 0; if (!b.met) { b.met = true; yield* A.roar(); }
  while (true) {
    const T = A.target(); if (!T) { yield 0.3; continue; } const p = b.phase; n++;
    if (n % 5 === 0) { // vanish, then step out next to someone and spin
      A.set('wind', 'vanish', 0.7); yield 0.7; b.immune = true; A.set('strike', 'vanish', 0.8); yield 0.8; const q = A.target(true) || T, a = R() * TAU; let x = q.x + dirX(a) * 3, z = q.z + dirZ(a) * 3; if (!walkable(sim.plan, x, z)) { x = q.x; z = q.z; } sim.emit({ t: 'fx', k: 'blink', x: b.x, z: b.z, x2: x, z2: z, r: 2 }); b.x = x; b.z = z; b.jump = (b.jump || 0) + 1; b.immune = false; yield* A.hit('spin', 0.95, { kind: 'circle', r: 5, dmg: 2, push: 4, el: 'void' }, null, 1.2); continue; }
    if (n % 3 === 0) { A.set('wind', 'cast', 0.8); during0(b); yield 0.8; A.set('strike', 'cast', 1.6); const m = 10 + p * 2, a0 = R() * TAU; for (let i = 0; i < 2 + p; i++) { A.ring('void', m, a0 + i * 0.17, 6.5 + p * 0.5, 0.9, 'void'); yield 0.42; } A.set('rec', 'cast', 0.8); yield 0.8; continue; }
    const d = dist(b.x, b.z, T.x, T.z); if (d > 6 || R() < 0.35) { yield* A.hit('thrust', 0.85, { kind: 'line', len: 14, width: 2, dmg: 1.9, push: 3, el: 'void', fx: 'thrust' }, T, p === 3 ? 0.15 : 0.9); if (p >= 2) { const U = A.target(true) || T; yield* A.hit('thrust', 0.6, { kind: 'line', len: 14, width: 2, dmg: 1.7, push: 3, el: 'void', fx: 'thrust' }, U, 1); } continue; }
    yield* A.approach(T, 4); for (let i = 0; i < 1 + p; i++) yield* A.hit('cleave', i ? 0.45 : 0.7, { kind: 'arc', reach: 5.4, half: 1.35, dmg: 1.5, push: 2 }, T, i === p ? 1.2 : 0.08);
  }
}
const during0 = () => {};
function* blightelder(b, sim, A, R) {
  b.adds = [['husk', 'skitter'], ['husk', 'crawler']]; let n = 0; if (!b.met) { b.met = true; yield* A.roar(); }
  while (true) {
    const T = A.target(); if (!T) { yield 0.3; continue; } const p = b.phase; n++;
    if (n % 6 === 0) { A.set('wind', 'summon', 1.1); yield 1.1; A.set('strike', 'summon', 0.5); A.add(['husk', 'skitter'], 3 + p); yield 1.2; continue; }
    if (n % 3 === 0) { // roots: lines running out from its feet, then the gaps
      for (let k = 0; k < (p >= 2 ? 2 : 1); k++) { const m = 5 + p, w = 1.1 * 1, a0 = angTo(b.x, b.z, T.x, T.z) + (k ? Math.PI / m : 0); A.set('wind', 'roots', w); for (let i = 0; i < m; i++) sim.mark({ look: 'crack', kind: 'line', x: b.x, z: b.z, a: a0 + i / m * TAU, len: 15, width: 1.8, dur: w }); yield w; A.set('strike', 'roots', 0.4); for (let i = 0; i < m; i++) sim.strike(b, { kind: 'line', a: a0 + i / m * TAU, len: 15, width: 1.7, dmg: 1.6, push: 0, el: 'venom', fx: 'roots' }); yield 0.4; } A.set('rec', 'roots', 1); yield 1; continue; }
    if (n % 4 === 0 || dist(b.x, b.z, T.x, T.z) > 10) { A.set('wind', 'spit', 0.8); yield 0.8; A.set('strike', 'spit', 0.9); for (let i = 0; i < 5 + p * 2; i++) { const q = A.target(true) || T, a = R() * TAU, r = i % 3 ? R.range(1.5, 6) : 0.3; A.lob('spit', q.x + dirX(a) * r, q.z + dirZ(a) * r, 2, 1.05, 1.2, 'venom', i % 2 ? 'venom' : null); yield 0.13; } yield 0.9; continue; }
    yield* A.approach(T, 5.5, 3.2); if (R() < 0.5) { yield* A.hit('slam', 1.1, { kind: 'circle', ahead: 3.4, r: 4.6, dmg: 2.2, push: 4, big: 1, low: 1, fx: 'slam' }, T, 1.2); if (p === 3) A.waves(b.x, b.z, 3, 0.45, 1.1, 'venom'); } else yield* A.hit('sweep', 0.95, { kind: 'arc', reach: 7.4, half: 1.5, dmg: 1.8, push: 5 }, T, 1.1);
  }
}
function* dread(b, sim, A, R) {
  b.adds = [['shade', 'ghoul'], ['shade', 'wisp', 'hound']]; let n = 0; if (!b.met) { b.met = true; yield* A.roar(); }
  while (true) {
    const T = A.target(); if (!T) { yield 0.3; continue; } const p = b.phase; n++;
    if (n % 5 === 0) { // the scream: stand close or far, the ring between is death
      const near = R() < 0.5; A.set('wind', 'scream', 1.5); const r0 = near ? 4 : 0, r = near ? 13 : 8.5; if (near) for (const q of [6, 9, 12]) sim.mark({ look: 'crack', kind: 'circle', x: b.x, z: b.z, r: q + 1, dur: 1.5 }); else sim.mark({ look: 'crack', kind: 'circle', x: b.x, z: b.z, r, dur: 1.5 }); sim.emit({ t: 'fx', k: near ? 'safein' : 'safeout', x: b.x, z: b.z, r: near ? 3.6 : r }); yield 1.5; A.set('strike', 'scream', 0.7); sim.strike(b, { kind: 'circle', r, r0, dmg: 2.4, push: 3, el: 'void', fx: 'roar' }); yield 0.7; A.set('rec', 'scream', 1); yield 1; continue; }
    if (n % 4 === 0) { A.set('wind', 'vanish', 0.6); yield 0.6; b.immune = true; A.set('strike', 'vanish', 0.7); if (p >= 2) A.add(['shade'], 2); yield 0.7; const q = A.target(true) || T, a = R() * TAU; let x = q.x + dirX(a) * 3.5, z = q.z + dirZ(a) * 3.5; if (!walkable(sim.plan, x, z)) { x = q.x; z = q.z; } sim.emit({ t: 'fx', k: 'blink', x: b.x, z: b.z, x2: x, z2: z, r: 2 }); b.x = x; b.z = z; b.jump = (b.jump || 0) + 1; b.immune = false; yield* A.hit('spin', 0.85, { kind: 'circle', r: 5.5, dmg: 1.9, push: 4 }, null, 0.9); continue; }
    if (n % 3 === 0) { A.set('wind', 'cast', 0.8); yield 0.8; A.set('strike', 'cast', 2); let a = angTo(b.x, b.z, T.x, T.z); for (let i = 0; i < 12 + p * 4; i++) { const arms = p + 1; for (let k = 0; k < arms; k++) sim.shoot(b, { shot: k % 2 ? 'skull' : 'void', speed: 7, dmg: 0.8, el: 'void', life: 4 }, a + k / arms * TAU); a += 0.31; yield 0.11; } if (p === 3) for (const q of A.all()) A.lob('rockfall', q.x, q.z, 2.4, 1, 1.4, 'fire', 'fire'); A.set('rec', 'cast', 0.9); yield 0.9; continue; }
    yield* A.approach(T, 5); if (R() < 0.35) { yield* A.hit('slam', 1, { kind: 'circle', ahead: 3, r: 4.4, dmg: 2.2, push: 4, big: 1, low: 1, fx: 'slam' }, T, 0.2); A.waves(b.x + dirX(b.a) * 3, b.z + dirZ(b.a) * 3, 1 + p, 0.4, 1.1, 'void'); yield 1.2; } else for (let i = 0; i < 1 + p; i++) yield* A.hit('claw', i ? 0.42 : 0.7, { kind: 'arc', reach: 5.8, half: 1.2, dmg: 1.4, push: 1.5 }, T, i === p ? 1.1 : 0.06);
  }
}
