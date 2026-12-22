// The way down: which floor is what. A "level" is 3 floors. Levels 1-9 have a big boss on every third; level 10 is the ending; then it goes on for ever.
import { makeRng, hashSeed } from '../core/util.js';
export const FLOORS = 3, FINAL_LEVEL = 10;
export const THEMES = {
  crypt: { name: 'the Crypt', walls: '#5b5f6b', floor: '#4a4a50', trim: '#6e6a62', light: '#ff9a4a', ambient: '#27303f', fog: '#0b0d12', accent: '#c8a05a' },
  hell: { name: 'the Pit', walls: '#5a3a34', floor: '#40302e', trim: '#7a4a38', light: '#ff6a2a', ambient: '#3a1c18', fog: '#140806', accent: '#ff7a2a' },
  abyss: { name: 'the Abyss', walls: '#4a4468', floor: '#38344e', trim: '#6a5a98', light: '#a070ff', ambient: '#241c46', fog: '#0a0716', accent: '#b48aff' },
  blight: { name: 'the Blight', walls: '#4c5844', floor: '#3c4434', trim: '#6a7a48', light: '#b8e04a', ambient: '#1e2c1a', fog: '#080d07', accent: '#b6e85a' },
  dread: { name: 'the Last Door', walls: '#3a3036', floor: '#2a2428', trim: '#6a2a34', light: '#ff3a4a', ambient: '#22121a', fog: '#080306', accent: '#ff4a5a' },
  town: { name: 'Mourncross', walls: '#6a6258', floor: '#5a564c', trim: '#7a5a3e', light: '#ffb060', ambient: '#3a4460', fog: '#1a2030', accent: '#ffc070' },
};
export const BOSSES = { malgroth: { name: 'Malgroth, the Pit Lord', theme: 'hell' }, hollowking: { name: 'The Hollow King', theme: 'abyss' }, blightelder: { name: 'The Blight Elder', theme: 'blight' }, dread: { name: 'The Dread', theme: 'dread' } };
const ORDER = ['malgroth', 'hollowking', 'blightelder'];
const A = ['Drowned', 'Silent', 'Weeping', 'Broken', 'Buried', 'Nameless', 'Starving', 'Sunken', 'Blind', 'Forgotten', 'Bitter', 'Cold'], B = { crypt: ['Ossuary', 'Vault', 'Catacomb', 'Chapel', 'Undercroft'], hell: ['Furnace', 'Kennels', 'Forge', 'Pit'], abyss: ['Court', 'Stair', 'Gallery', 'Hollow'], blight: ['Garden', 'Cistern', 'Roots', 'Rot'] };
export const monsterLevel = (level, floor) => (level - 1) * FLOORS + floor;
/** Everything about one floor. id 'L3F2'. */
export function floorInfo(level, floor) {
  const final = level === FINAL_LEVEL, bossId = final ? 'dread' : level % 3 === 0 && level < FINAL_LEVEL ? ORDER[(level / 3 - 1) % 3] : level > FINAL_LEVEL && (level - FINAL_LEVEL) % 3 === 0 ? ORDER[((level - FINAL_LEVEL) / 3 - 1) % 3] : null;
  let theme; if (final) theme = 'dread'; else if (level <= 9) theme = ['crypt', 'abyss', 'blight'][Math.floor((level - 1) / 3)]; else theme = ['hell', 'crypt', 'abyss', 'blight'][Math.floor((level - 11) / 3) % 4 | 0];
  const bossFloor = !!bossId && floor === FLOORS; if (bossFloor) theme = BOSSES[bossId].theme;
  const r = makeRng(hashSeed('name', level)); const name = final ? 'The Last Door' : 'The ' + r.pick(A) + ' ' + r.pick(B[theme === 'dread' ? 'crypt' : theme] || B.crypt);
  return { id: `L${level}F${floor}`, level, floor, theme, boss: bossFloor ? bossId : null, kind: bossFloor ? 'boss' : 'floor', name, mlvl: monsterLevel(level, floor), endless: level > FINAL_LEVEL };
}
/** The next floor down from this one. */
export const nextFloor = (level, floor) => (floor < FLOORS ? { level, floor: floor + 1 } : { level: level + 1, floor: 1 });
/** How deep something is, as one number (for "deepest so far"). */
export const depthOf = (level, floor) => (level - 1) * FLOORS + floor;
