// Draws what heroes and monsters do: one name per effect, so a friend's PC can show exactly the same from a short message.
import { lerp, dirX, dirZ } from '../core/util.js';
export function createShows(fx, mobs) {
  /* an arrow that struck something: the monster it stays in */ fx.hostAt = (x, z) => { let b = null, bd = 1.7 * 1.7; for (const [id, m] of mobs().m) { if (!m.model) continue; const d = (m.x - x) ** 2 + (m.z - z) ** 2; if (d < bd && d < (m.r + 0.8) ** 2) { bd = d; b = { root: m.model.root, on: () => mobs().m.get(id) === m }; } } return b; };
  const fly = [];   // things in the air: {f: shot, t, dur, fn}
  const arc = (kind, x, z, x2, z2, dur, h, scale, foe) => { const f = fx.shot(kind, { x, y: 1, z, a: Math.atan2(x2 - x, z2 - z), scale, foe }); fly.push({ t: 0, dur, step(p) { f.move(lerp(x, x2, p), lerp(1, 0.2, p) + Math.sin(p * Math.PI) * h, lerp(z, z2, p)); }, end() { f.end(true); } }); };
  // The moves ask for a 'ring' in a colour; what is shown is the stuff that would really fly there, never a drawn circle.
  const WAVE = { '#bfe6ff': 'frost', '#cfe0ff': 'gust', '#8fb4e8': 'pull', '#e8eefc': 'edge', '#ffe9b0': 'gust', '#ffcf9a': 'land', '#ff9a5a': 'stone', '#c79aff': 'void', '#ffb05a': 'fire', '#5ae0c0': 'soul', '#9af0d8': 'grave', '#ff5a4a': 'fire', '#ff5a5a': 'fire', '#ffd9a0': 'gust' };
  const ring = (o) => { const w = WAVE[o.color] || 'magic', { x, z, r } = o;
    if (w === 'edge') { fx.wave('gust', { x, z, r, dur: 0.16 }); fx.wave('stone', { x, z, r, r0: r - 1.3, dur: 0.06 }); }
    else if (w === 'land') { fx.wave('gust', { x, z, r, dur: 0.24 }); fx.wave('stone', { x, z, r: r * 0.62, r0: r * 0.3, dur: 0.12 }); }
    else if (w === 'stone') { fx.wave('stone', { x, z, r, r0: r * 0.35, dur: 0.22 }); fx.wave('gust', { x, z, r, dur: 0.26 }); }
    else if (w === 'fire') { fx.wave('fire', { x, z, r, color: o.color === '#ffb05a' ? '#ff6a1a' : '#e01818', dur: o.dur }); if (o.color === '#ffb05a') { fx.decal('scorch', { x, z, r: r * 0.6, dur: 5 }); fx.burst('ember', { x, y: 0.4, z, n: 1.4, pow: 1.6 }); fx.light({ x, y: 1.4, z, color: '#ff8a3a', power: 2.4, dur: 0.22 }); } }
    else if (w === 'grave') { /* a body blows apart: bones fly, a little of its green light goes with them */ fx.spray(['bone1', 'bone2', 'bone1', 'skull'], 10, { x, y: 0.5, z, v: r * 1.9, up: 6.5, size: 0.72, life: 1.7 }); fx.wave('soul', { x, z, r: r * 0.42, dur: 0.16 }); fx.wave('gust', { x, z, r, dur: 0.22 }); fx.burst('soul', { x, y: 0.4, z, n: 1.6, pow: 1.3, calm: true }); if (Math.random() < 0.5) fx.decal('crack', { x, z, r: r * 0.36, dur: 3 }); fx.light({ x, y: 0.8, z, color: '#4ae0b0', power: 1.4, dur: 0.18 }); }
    else if (w === 'void') fx.wave('void', { x, z, r, dur: o.dur }); else if (w === 'frost' || w === 'soul') fx.wave(w, { x, z, r, dur: o.dur }); else if (w === 'magic') fx.wave('magic', { x, z, r, color: o.color, dur: o.dur }); else fx.wave(w, { x, z, r, color: w === 'pull' ? undefined : o.color, dur: o.dur });
    if (o.color === '#ffe9b0' || o.color === '#ffd9a0') fx.light({ x, y: 1.4, z, color: '#ffe0a0', power: 1.8, dur: 0.2 }); };
  const K = {
    ring, /* a full turn: the ribbon behind the real blade shows the cut, this only its weight */ slash: (o) => o.half > 2.4 ? fx.spin({ x: o.x, z: o.z, a: o.a, r: o.reach, k: o.dur < 0.2 ? 'storm' : 'whirl', color: o.color, dur: o.dur }) : fx.slash({ ...o, y: 1 + (o.y || 0), tilt: o.tall ? 1.1 : undefined }), thrust: (o) => fx.thrust(o), streak: (o) => fx.lunge(o), rush: (o) => fx.rush(o), tide: (o) => fx.tide({ ...o, back: !!o.back }), raise: (o) => fx.raise({ x: o.x, z: o.z, big: !!o.big }), decal: (o) => fx.decal(o.kind, o),
    burst(o) { if (o.k === 'parry') fx.parry({ x: o.x, y: o.y, z: o.z, a: o.a }); else if (o.k === 'dust') fx.dust({ x: o.x, z: o.z, a: o.a ?? 0, kind: o.a == null ? 'land' : 'step', pow: o.pow }); else { if (o.k === 'rock' && (o.y || 0) < 0.3) fx.heave({ x: o.x, z: o.z, n: o.n > 8 ? 7 : 4, r: o.n > 8 ? 1.7 : 1.1, h: 0.2 * (o.pow || 1) }); fx.burst(o.k, { x: o.x, y: o.y, z: o.z, a: o.a, color: o.color, n: Math.min(2, (o.n || 8) / 9), pow: o.pow }); } },
    blink(o) { fx.burst('void', { x: o.x, y: 0.9, z: o.z, n: 1, pow: 1 }); fx.burst('void', { x: o.x2 ?? o.x, y: 0.9, z: o.z2 ?? o.z, n: 1.2, pow: 1.2 }); },
    meteor(o) { fx.mark({ look: 'shadow', kind: 'circle', x: o.x, z: o.z, r: o.r, dur: o.dur }); const big = o.r > 4, f = fx.shot('rockfall', { x: o.x - 3, y: 14, z: o.z - 2, a: 0, scale: big ? 2.4 : 0.9, foe: false }); fly.push({ t: 0, dur: o.dur, step(p) { const q = p * p; f.move(o.x - 3 * (1 - q), 14 * (1 - q), o.z - 2 * (1 - q)); }, end() { f.end(false); fx.impact({ x: o.x, z: o.z, r: o.r, big }); if (big) fx.shake(0.5); } }); },
    lob: (o) => arc(o.k, o.x, o.z, o.x2, o.z2, o.dur, o.h ? 4 : 2.4, o.h ? 1.6 : 1, !!o.foe), lift(o) { for (const id of o.ids) { const m = mobs().m.get(id); if (m) m.lift = 0.5; } }, bolt: (o) => fx.bolt(o.x, o.y ?? 1.1, o.z, o.x2, 0.9, o.z2, o.color || '#ffe67a'),
    zone(o) { return fx.zone(o.k, o); }, heal: (o) => fx.burst('heal', { x: o.x, y: 1, z: o.z, n: 0.7 }), level: (o) => fx.burst('level', { x: o.x, y: 1, z: o.z }), revive: (o) => fx.revive(o),
    roar: (o) => S.roar(o),
    /** A hero is hurt: blood thrown away from the blow (a = the way it flies), s = share of life lost. A heavy one leaves a stain. */
    hurt(o) { const s = Math.min(1, (o.s || 0) * 4); fx.burst('flesh', { x: o.x, y: 1.15, z: o.z, a: o.a, n: 0.7 + s * 1.1, pow: 0.8 + s * 0.5, color: '#f03018' }); if (o.s > 0.1) fx.decal('blood', { x: o.x + dirX(o.a || 0) * 0.7, z: o.z + dirZ(o.a || 0) * 0.7, r: 0.5 + s * 0.4, a: o.a, dur: 8 }); },
  };
  /** What a monster's side effect looks like (the 'fx' events of the simulation). */
  const S = {
    break: (o) => fx.burst('spark', { x: o.x, y: 1.4, z: o.z, n: 1.3, pow: 1.2 }), wall: (o) => { fx.burst('rock', { x: o.x, y: 1, z: o.z, n: 0.6 }); fx.dust({ x: o.x, z: o.z, kind: 'land' }); }, blink: (o) => K.blink(o), slam: (o) => { fx.decal('crack', { x: o.x, z: o.z, r: o.r * 0.7, dur: 5 }); fx.dust({ x: o.x, z: o.z, kind: 'land', n: 1.4, pow: 1.4 }); fx.shake(0.25); },
    roar: (o) => { fx.dust({ x: o.x, z: o.z, kind: 'land', n: 1.6, pow: 1.7 }); const n = o.r > 4 ? 7 : 4; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + 0.4; setTimeout(() => fx.dust({ x: o.x + Math.sin(a) * o.r * 0.45, z: o.z + Math.cos(a) * o.r * 0.45, a: a + Math.PI, kind: 'step', n: 1, pow: 1.4 }), 60 + i * 9); } fx.shake(Math.min(0.5, 0.15 + o.r * 0.04)); }, safein: (o) => fx.gloom({ x: o.x, z: o.z, r0: o.r, r: 13, dur: 1.5 }), safeout: (o) => fx.gloom({ x: o.x, z: o.z, r0: 0, r: o.r, dur: 1.5 }),
    ember: (o) => { fx.burst('ember', { x: o.x, y: 0.8, z: o.z, pow: 1.4 }); fx.wave('fire', { x: o.x, z: o.z, r: o.r, dur: 0.24 }); }, venom: (o) => fx.burst('venom', { x: o.x, y: 0.7, z: o.z, pow: 1.3 }), bone: (o) => { fx.burst('bone', { x: o.x, y: 0.7, z: o.z, pow: 1.5 }); fx.wave('gust', { x: o.x, z: o.z, r: o.r, dur: 0.22 }); },
  };
  /** The mark a landing blow leaves, by what struck. */
  function landed(e, big) {
    if (e.k === 'circle') { if (e.fx === 'wave') fx.wave('stone', { x: e.x, z: e.z, r: e.r, r0: e.r0 || 0, color: { fire: '#ff6a1a', venom: '#7fae20', void: '#8a48f0' }[e.el], dur: 0.16 }); else { fx.decal(e.el === 'venom' ? 'goo' : e.el === 'frost' ? 'ice' : e.el === 'fire' ? 'scorch' : 'crack', { x: e.x, z: e.z, r: e.r * 0.75, dur: 6 }); fx.burst({ venom: 'venom', frost: 'frost', fire: 'ember', void: 'void' }[e.el] || 'rock', { x: e.x, y: 0.2, z: e.z, n: 1, pow: 1.3 }); fx.dust({ x: e.x, z: e.z, kind: 'land', pow: 1.2 }); } }
    else if (e.k === 'arc') { if (big) fx.slash({ x: e.x, z: e.z, a: e.a, reach: e.r, half: Math.min(e.h, 1.6), color: '#c8bca8', y: 1.3, dur: 0.18 }); } else if (big && e.fx !== 'roots') fx.thrust({ x: e.x, z: e.z, a: e.a, len: e.len, color: '#c8bca8' }); else if (e.fx === 'roots') for (let i = 1; i < 6; i++) fx.burst('rock', { x: e.x + dirX(e.a) * i * 2.6, y: 0.1, z: e.z + dirZ(e.a) * i * 2.6, n: 0.5 });
  }
  return {
    play(kind, o) { try { return K[kind]?.(o); } catch (e) { console.error('show ' + kind, e); } }, side(o) { S[o.k]?.(o); }, landed, arc,
    update(dt) { for (let i = fly.length - 1; i >= 0; i--) { const f = fly[i]; f.t += dt; if (f.t >= f.dur) { fly.splice(i, 1); f.end(); } else f.step(f.t / f.dur); } }, clear() { fly.length = 0; },
  };
}
