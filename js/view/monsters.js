// All monsters: createMonster(type, opts) gives a living model for any type in data/monsters.js (interface: docs/ENGINE.md).
// The kinds live in js/view/monsters/*; bosses are handed over to bosses.js. A type nobody has drawn yet gets a plain stand-in.
import { MONSTERS } from '../data/monsters.js';
import { box, ball, torus } from './rigkit.js';
import { prepare } from './monsters/body.js';
import { Actor } from './monsters/common.js';
import { Human } from './monsters/human.js';
import { loadMoves } from './monsters/frame.js';
import * as people from './monsters/people.js';
import * as beast from './monsters/beast.js';
import * as odd from './monsters/odd.js';
let bosses = {}; try { bosses = await import('./bosses.js'); } catch (e) { console.warn('no bosses.js yet', e.message); }
let moves = false; try { await loadMoves(); moves = true; } catch (e) { console.error('monster moves missing, plain stand-ins instead:', e.message); }
const pick = (m) => Object.fromEntries(Object.entries(m).filter(([, v]) => v && v.build));
const KINDS = { ...pick(beast), ...pick(odd), ...(moves ? pick(people) : {}) };

/** Stand-in for anything without a model: a dark block with eyes, the right size. */
const standIns = {};
function standIn(type) {
  if (standIns[type]) return standIns[type]; const h = MONSTERS[type]?.h || 1.8;
  return (standIns[type] = { h, eye: '#ff5a3a', trim: '#6a3a30', death: 'bones', spawn: 'dig', stride: 2, skel: [['hips', null, [0, h * 0.4, 0]], ['chest', 'hips', [0, h * 0.2, 0]], ['head', 'chest', [0, h * 0.25, 0]]],
    build(b, c) { b.add('hips', box(h * 0.4, h * 0.75, h * 0.3, { taper: 1.2, bevel: h * 0.05 }), '#5a5660').add('chest', torus(h * 0.24, h * 0.04, 5, 8).rotateX(Math.PI / 2), c.trim).add('head', ball(h * 0.13, 0), '#8a8690'); for (const x of [-1, 1]) b.add('head', box(h * 0.04, h * 0.04, h * 0.04), c.eye, { at: [x * h * 0.05, 0, h * 0.11], glow: 1.5 }); },
    pose(P, s, a) { P.rot('hips', s.st === 'wind' ? -0.5 * s.t : s.st === 'strike' ? 0.6 : 0, 0, Math.sin(a.time * 3) * 0.04); } });
}

/** type: id from MONSTERS. opts: { elite: null|{color}, ally: bool, scale }. */
export function createMonster(type, opts = {}) {
  if (MONSTERS[type]?.role === 'boss') { try { const b = bosses.createBoss?.(type, opts); if (b) return b; } catch (e) { console.error('boss ' + type, e); } return new Actor(type, standIn(type), opts); }
  const K = KINDS[type] || standIn(type); return K.body ? new Human(type, K, opts) : new Actor(type, K, opts);
}
/** Optional: build the shapes for these types while loading, so the first one on screen costs nothing. */
export function prepareMonsters(types, opts = {}) { for (const t of types) if (KINDS[t]) prepare(t, KINDS[t], opts); }
export const MONSTER_KINDS = KINDS;
