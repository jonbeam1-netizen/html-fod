// Omens: one simple rule that makes a floor play differently. You read it when you arrive, and it pays: more XP and better finds.
// The middle floor of a level has one from level 2 on; in the endless part floors 1 and 2 both do, and from level 21 on two at once.
import { makeRng, hashSeed } from '../core/util.js';
import { FINAL_LEVEL } from './levels.js';
export const OMENS = {
  swarm: { name: 'The Swarm', text: 'Many more monsters, but they are weak' },
  kings: { name: 'Rival Kings', text: 'Most groups are led by a champion' },
  restless: { name: 'Restless Dead', text: 'Some monsters come back to life once' },
  hunted: { name: 'Hunted', text: 'Monsters keep coming to find you' },
  glass: { name: 'Glass Bones', text: 'Everyone hits harder, you too' },
  robbers: { name: 'Thieves in the Dark', text: 'Three robbers have the best loot. Catch them' },
  frenzy: { name: 'Blood Moon', text: 'Monsters are faster' },
};
export const OMEN_LUCK = 45, OMEN_XP = 1.2;
/** The omens of a floor, the same on every PC. */
export function omensOf(info, seed) {
  if (info.kind !== 'floor' || info.level < 2 || info.floor > 2 || (info.floor === 1 && info.level <= FINAL_LEVEL)) return [];
  const r = makeRng(hashSeed(seed, 'omen')), l = r.shuffle(Object.keys(OMENS)); return l.slice(0, info.level > 20 ? 2 : 1);
}
