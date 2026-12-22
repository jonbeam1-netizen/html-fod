// Mourncross, the town above the crypt: a small grim square at dusk. Always the same. No three.js.
// Drawn as a map so it is easy to move things. One letter = one cell (2 m). Everything is within about 13 m of the arrival spot.
//   . ground   # houses, fences and the dark beyond them   o something you can't walk through (anvil, cauldron, cart, well, tree, stash)
import { CELL } from './grid.js';
const MAP = [
  '######################',
  '######################',
  '######################',
  '######################',
  '########......########',   // 4  the crypt gate is in the wall north of x 10
  '########.......#######',   // 5
  '#####..........#######',   // 6
  '#####..........#######',   // 7
  '#####...o......#######',   // 8  stash chest
  '#####.o......o.#######',   // 9  anvil, cauldron
  '####............######',   // 10
  '####............######',   // 11
  '####.oo......o..######',   // 12 cart, well
  '####...........o######',   // 13 bare tree
  '#####..........#######',   // 14
  '######################',
  '######################',
  '######################',
];
const at = (x, y) => ({ x: (x + 0.5) * CELL, z: (y + 0.5) * CELL });
let plan = null;
export function makeTownPlan() {
  if (plan) return plan;
  const w = MAP[0].length, h = MAP.length, grid = new Uint8Array(w * h); MAP.forEach((row, y) => { for (let x = 0; x < w; x++) grid[y * w + x] = row[x] === '.' ? 1 : row[x] === 'o' ? 3 : 0; });
  const D = (kind, x, y, a = 0, more = {}) => ({ kind, ...at(x, y), a, s: 1, ...more });
  const deco = [
    D('crypt', 10, 3.5), D('house', 5.5, 3.5, 0, { v: 0 }), D('forge', 3.2, 7.6, Math.PI / 2), D('stall', 15.6, 7.6, -Math.PI / 2), D('house', 2.3, 11.8, Math.PI / 2, { v: 1 }), D('house', 16.8, 11.4, -Math.PI / 2, { v: 2 }), D('house', 19, 7, -Math.PI / 2, { v: 1 }),
    D('anvil', 6, 9), D('cauldron', 13, 9), D('cart', 5.5, 12), D('well', 13, 12), D('tree', 15, 13, 0.6, { v: 0 }), D('tree', 17, 3.6, 2.1, { v: 1 }),
    D('graves', 16.9, 3.8, 0, { nx: 5, nz: 2 }),
    D('fence', 16.5, 5.5, 0, { len: 6 }), D('sign', 4.3, 8.75, 0, { v: 0 }), D('sign', 14.7, 9.0, 0, { v: 1 }), D('sign', 6.35, 11.55, 0, { v: 2 }), D('notice', 14.15, 4.2, -0.12), D('fence', 10, 15.1, 0, { len: 5, gate: true }), D('fence', 5, 15.1, 0, { len: 9 }), D('fence', 15, 15.1, 0, { len: 9 }),
    D('woodpile', 4.6, 9.55, Math.PI / 2), D('crates', 15, 9.7, 0.3),
  ];
  const torches = [{ ...at(8.1, 3.55), y: 2.35, a: 0 }, { ...at(11.9, 3.55), y: 2.35, a: 0 }, { ...at(4.55, 10), y: 2.5, a: 0, stand: true, lantern: true }, { ...at(15.45, 10), y: 2.5, a: 0, stand: true, lantern: true }, { ...at(7.5, 14.95), y: 2.5, a: 0, stand: true, lantern: true }, { ...at(12.5, 14.95), y: 2.5, a: 0, stand: true, lantern: true }];
  plan = { id: 'TOWN', kind: 'town', theme: 'town', seed: 1, w, h, grid, rooms: [{ id: 'r0', x: 4, y: 4, w: 12, h: 11, type: 'start' }], start: at(10, 9.5), waypoint: at(8, 10.5), exit: null, portal: at(12, 10.5),
    spawns: [], bossSpot: null, chests: [], shrines: [], props: [], cracks: [], traps: [], torches, deco, doors: [],
    npcs: [{ id: 'brannoc', ...at(6, 8), a: 0.1 }, { id: 'ysolde', ...at(12, 8.7), a: -0.35 }, { id: 'silas', ...at(7, 12.4), a: 1.0 }, { id: 'warden', ...at(12, 4.6), a: -0.5 }], stash: at(8, 8), gate: at(10, 4) };
  return plan;
}
