// The four bosses. createBoss(type, opts) gives the same kind of object as createMonster (docs/ENGINE.md): { root, h, update(dt, s), flash(color), die(dx,dz,force), dead, dispose() }.
// s = { st, t, atk (id or {id}), spd, phase 1..3, frozen, time }. Each boss lives in js/view/bosses/, the shared part (skeleton, planted feet, reaching arms, loose cloth, breaking off, dying) in bosses/common.js.
// Extra, optional: opts.cue or boss.cue = (name, x, y, z, strength) => ... hears 'step', 'shed', 'land', 'burst', 'gone'. boss.spot(bone) = where a bone is in the world (head for breath, wep, haL...).
import { MONSTERS } from '../data/monsters.js';
import { Boss } from './bosses/common.js';
import malgroth from './bosses/malgroth.js';
import hollowking from './bosses/hollowking.js';
import blightelder from './bosses/blightelder.js';
import dread from './bosses/dread.js';
export const BOSS_KINDS = { malgroth, hollowking, blightelder, dread };
export function createBoss(type, opts = {}) { const K = BOSS_KINDS[type]; return K ? new Boss(type, K, MONSTERS[type]?.h || 5, opts) : null; }
