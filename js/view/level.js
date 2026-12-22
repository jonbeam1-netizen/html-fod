// Builds a floor or the town from its plan and keeps it alive: lights, flames, traps, chests. The interface is in docs/ENGINE.md.
// The parts live in js/view/level/: bake (stones -> meshes, torch light), stone (material), pieces (the piece library),
// shell (floor, walls, pits), town, lights, things (what can change).
import * as THREE from '../../lib/three.module.min.js';
import { CELL } from '../world/grid.js';
import { makeRng } from '../core/util.js';
import { THEMES } from '../data/levels.js';
import { LightField } from './level/bake.js';
import { ARCH, HUNG } from './level/bake.js';
import { makeUniforms, levelMaterial, loadSurfaces, surfacesAgain, sinkShadow } from './level/stone.js';
export { surfacesAgain };
import { getPiece, linear, freshPieces, keepPieces } from './level/pieces.js';
import { readClay } from './level/clay.js';
import { skinOf, skinId } from './level/skins.js';
import { hashSeed } from '../core/util.js';
import { lookOf, Buckets, layFloor, buildWalls, buildLiquid, buildStairs } from './level/shell.js';
import { MOOD, makeFlames, makeSun, makeTorchLights, makeAir, makeShafts } from './level/lights.js';
import { Things } from './level/things.js';
import { RADIUS, FILL, emblemTexture, layArena } from './level/emblem.js';
import { buildTown, townLights } from './level/town.js';

let clay = null;
/** Fetch everything a level is made of: surfaces and sculpted pieces (about 2 MB, once). Wait for it before the first buildLevel; without it levels are built from the plain spare pieces. */
export function loadLevelAssets(quality = 2) {
  clay ||= fetch(new URL('../../assets/level/pieces.bin', import.meta.url)).then((r) => { if (!r.ok) throw new Error('pieces.bin ' + r.status); return r.arrayBuffer(); }).then((b) => { readClay(b); freshPieces(); }).catch((e) => { console.warn('level pieces missing', e); clay = null; });
  return Promise.all([clay, loadSurfaces(quality)]);
}
/** Once, right after making the renderer. Also starts fetching the stone, wood and metal pictures. */
export function setupRenderer(renderer, quality = 2) {
  loadLevelAssets(quality);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = quality === 0 ? THREE.BasicShadowMap : quality === 1 ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15; renderer.outputColorSpace = THREE.SRGBColorSpace;
}
/** Fog, background and the soft fill light of a theme. Call it again for the next theme; it never adds a second light. */
export function atmosphere(scene, themeId) {
  const m = MOOD[themeId] || MOOD.crypt; if (scene.fog) { scene.fog.color.set(m.fog); scene.fog.near = m.near; scene.fog.far = m.far; } else scene.fog = new THREE.Fog(m.fog, m.near, m.far);
  if (scene.background?.isColor) scene.background.set(m.fog); else scene.background = new THREE.Color(m.fog); let h = scene.userData.levelFill; if (!h) { h = scene.userData.levelFill = new THREE.HemisphereLight(); scene.add(h); } h.color.set(m.sky); h.groundColor.set(m.ground); h.intensity = m.fill * Math.PI * 0.5; return m;
}
const key = (x, y) => `${x},${y}`;

/** Set out the extra pieces of a look: never in a doorway, on a trap, by a torch, chest, shrine or cracked wall, and always tight against a wall so nobody bumps into them. */
function dress(plan, skin, { G, faces, zones, trapped, secretCells }) {
  const r = makeRng(hashSeed('dress', plan.id, plan.seed)), out = [], no = new Set(), block = (x, z, n = 0) => { const cx = Math.floor(x / CELL), cy = Math.floor(z / CELL); for (let b = -n; b <= n; b++) for (let a = -n; a <= n; a++) no.add(key(cx + a, cy + b)); };
  for (const o of [...plan.props, ...plan.torches]) block(o.x, o.z); for (const o of [...plan.chests, ...plan.shrines, plan.start, plan.waypoint, plan.portal, plan.exit].filter(Boolean)) block(o.x, o.z, 1); for (const k of plan.cracks) block((k.cx + 0.5) * CELL, (k.cy + 0.5) * CELL, 1); for (const t of plan.traps) block(t.x, t.z, 1); for (const k of [...faces, ...zones.keys(), ...secretCells]) no.add(k);
  const pick = (l) => r.weighted(l), free = (x, y) => G(x, y) === 1 && !no.has(key(x, y)) && !trapped.has(key(x * 2, y * 2));
  for (let y = 1; y < plan.h - 1; y++) for (let x = 1; x < plan.w - 1; x++) { if (!free(x, y)) continue; const X = (x + 0.5) * CELL, Z = (y + 0.5) * CELL;
    if (skin.wall && r.chance(skin.share)) for (const [dx, dy, a] of r.shuffle([[0, -1, 0], [-1, 0, Math.PI / 2], [1, 0, -Math.PI / 2]])) { if (G(x + dx, y + dy) !== 0 || G(x + dx, y - 1) !== 0 || (dy && (G(x, y - 2) !== 0 || G(x - 1, y - 1) !== 0 || G(x + 1, y - 1) !== 0)) || (dx && G(x + dx, y + 1) !== 0)) continue; out.push({ kind: pick(skin.wall), v: r.int(0, 3), x: X + dx, z: Z + dy, a, s: 1 }); no.add(key(x, y)); faces.add(key(x, y)); no.add(key(x + (dy ? 1 : 0), y + (dx ? 1 : 0))); break; }
    if (skin.foot && free(x, y) && r.chance(skin.feet)) { const l = [[0, -1], [-1, 0], [1, 0], [0, 1]].filter(([a, b]) => G(x + a, y + b) === 0); if (!l.length) continue; const [dx, dy] = r.pick(l), t = r.range(-0.6, 0.6); out.push({ kind: pick(skin.foot), v: r.int(0, 3), x: X + dx * 0.68 + (dx ? 0 : t), z: Z + dy * 0.68 + (dy ? 0 : t), a: Math.atan2(-dx, -dy) + r.range(-0.7, 0.7), s: r.range(0.6, 0.85) }); no.add(key(x, y)); } }
  return out;
}
/** A phone keeps no second copy of the stones once the graphics chip has them (a graphics reset builds the floor again: World.back). */
function letGo() { this.array = null; }
export function buildLevel(plan, { quality = 2 } = {}) {
  const t0 = performance.now(), th = plan.theme, skin = skinOf(plan), sid = skinId(plan), mood = { ...(MOOD[th] || MOOD.crypt), ...skin.mood }, U = makeUniforms(), group = new THREE.Group(), field = new LightField(plan), B = new Buckets(), look = lookOf(plan), c = linear(sid), torchC = new THREE.Color(mood.torch), trash = [], flames = [], spots = []; group.name = 'level ' + plan.id;
  U.uPool.value.set(...mood.pool); U.uFar.value = mood.out; U.uBake.value = mood.bake; U.uWet.value = quality > 0 ? mood.wet : 0; loadSurfaces(quality); keepPieces(sid); if (skin.flood) { U.uFlood.value = skin.flood[0]; U.uDeep.value.set(skin.flood[1]); U.uSheen.value.set(skin.flood[2]); }
  const deco = plan.deco.map((d, i) => (skin.swap?.[d.kind] && i % 4 !== 3 ? { ...d, kind: skin.swap[d.kind] } : d));
  const { w, h, grid } = plan, G = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : grid[y * w + x]);

  // light first: it gets baked into every stone
  for (const t of plan.torches) { const x = t.x + Math.sin(t.a) * (t.stand ? 0 : 0.36), z = t.z + Math.cos(t.a) * (t.stand ? 0 : 0.36), y = t.y + 0.3, c2 = t.lantern ? new THREE.Color(mood.torch) : torchC; field.add(x, y, z, c2, t.stand ? 2.6 : 2.3, t.lantern ? 9 : 8.5); spots.push({ x, y: y + 0.25, z, p: t.stand ? 15 : 13 }); }
  for (const d of deco) if (d.kind === 'candles' || d.kind === 'altar') { field.add(d.x, 0.9, d.z + 0.3, torchC, d.kind === 'altar' ? 1.5 : 0.7, 4.5); if (d.kind === 'altar') spots.push({ x: d.x, y: 1.7, z: d.z + 0.8, p: 7 }); }
    else if (d.kind === 'crystal' || d.kind === 'obelisk' || d.kind === 'capshroom' || d.kind === 'lonedoor') field.add(d.x, 1.2, d.z + 0.4, c.accent, 0.7, 5);
  // holes in the roof: cold light on the thing worth looking at
  const holes = []; if (plan.kind !== 'town' && mood.shaft) { const l = deco.filter((d) => ['statue', 'altar', 'tomb', 'watcher', 'tree', 'obelisk', 'capshroom'].includes(d.kind)); for (const d of l) if (holes.length < 7 && !holes.some((q) => Math.hypot(q[0] - d.x, q[1] - d.z) < 15)) { holes.push([d.x, d.z + 0.5, 1.5]); field.add(d.x - 0.2, 5, d.z + 0.6, new THREE.Color(mood.shaft), 0.38, 4); } }
  if (th === 'hell' || th === 'blight') for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (G(x, y) === 2 && ((x + y) & 1)) field.add((x + 0.5) * CELL, -0.7, (y + 0.5) * CELL, th === 'hell' ? c.light : c.accent, th === 'hell' ? 0.5 : 0.13, 5);
  if (plan.kind === 'town') for (const [x, y, z, col, p, reach, real] of townLights(plan)) { field.add(x, y, z, new THREE.Color(col), p, reach); if (real) spots.push({ x, y: y + 0.4, z, p: 13 }); }
  field.finish(); const maps = field.textures(); U.uL0.value = maps[0]; U.uL1.value = maps[1]; U.uGrid.value.set(1 / field.W, 1 / field.H); trash.push(...maps); U.uGrow.value.copy(c.moss); if (mood.ember) U.uEmber.value.set(mood.ember).multiplyScalar(mood.emberK || 1);

  const secretCells = new Set(); let town = null;
  if (plan.kind === 'town') town = buildTown(plan, B, { flames, field });
  else {
    // the secret room is built on its own and stays hidden until its wall is broken
    { const seen = new Set([key(Math.floor(plan.start.x / CELL), Math.floor(plan.start.z / CELL))]), q = [...seen].map((k) => k.split(',').map(Number)); for (let i = 0; i < q.length; i++) for (const [a, b] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { const x = q[i][0] + a, y = q[i][1] + b; if (G(x, y) === 1 && !seen.has(key(x, y))) { seen.add(key(x, y)); q.push([x, y]); } } for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (G(x, y) === 4 || (G(x, y) === 1 && !seen.has(key(x, y)))) secretCells.add(key(x, y)); }
    const nearSecret = (x, y) => { let s = false, o = false; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const v = G(x + a, y + b); if (!v) continue; if (secretCells.has(key(x + a, y + b))) s = true; else o = true; } return s && !o; };
    const grp = (x, y) => (secretCells.has(key(x, y)) || (G(x, y) === 0 && nearSecret(x, y)) ? 's' : ''), covered = new Set(), faces = new Set(), gate = new Set(), arches = new Set();
    for (const d of deco) { if (d.cells) for (const [x, y] of d.cells) covered.add(key(x, y)); else faces.add(key(Math.floor((d.x + Math.sin(d.a) * 0.3) / CELL), Math.floor((d.z + Math.cos(d.a) * 0.3) / CELL))); }
    for (const t of plan.torches) if (t.stand) covered.add(key(Math.floor(t.x / CELL), Math.floor(t.z / CELL))); for (const t of [...plan.torches, ...plan.chests, ...plan.shrines]) faces.add(key(Math.floor((t.x + Math.sin(t.a) * 0.3) / CELL), Math.floor((t.z + Math.cos(t.a) * 0.3) / CELL)));
    if (plan.exit) { const x = Math.floor(plan.exit.x / CELL), y = Math.floor(plan.exit.z / CELL); for (const a of [-1, 0, 1]) gate.add(key(x + a, y - 1)); }
    // floors; hell's joints glow near the lava
    let lava = null; if (th === 'hell') lava = (x, z) => { let m = 9; const cx = Math.floor(x / 2), cy = Math.floor(z / 2); for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (G(cx + a, cy + b) === 2) m = Math.min(m, Math.hypot((cx + a + 0.5) * 2 - x, (cy + b + 0.5) * 2 - z)); let k = Math.max(0, 1 - m / 3.6); if (plan.boss && E) k *= Math.min(1, Math.max(0, (Math.hypot(x - E.x, z - E.z) - RADIUS - 1.5) / 3)); return k; };
    const trapped = new Set(); for (const t of plan.traps) if (t.kind === 'spikes' || t.kind === 'plate') for (let z = t.z - t.d / 2 + 0.3; z < t.z + t.d / 2; z += 0.5) for (let x = t.x - t.w / 2 + 0.3; x < t.x + t.w / 2; x += 0.5) trapped.add(key(Math.floor(x), Math.floor(z)));
    const zones = new Map(); for (const d of plan.doors) for (let i = 0; i < d.w; i++) zones.set(key(d.x + (d.dir === 'ns' ? i : 0), d.y + (d.dir === 'ns' ? 0 : i)), 2);
    // what makes this floor its own place: things against the walls and at their feet
    const extra = dress(plan, skin, { G, faces, zones, trapped, secretCells });
    // the middle of a boss arena is a great carved circle
    const E = plan.kind === 'boss' && plan.bossSpot && FILL[plan.boss] ? plan.bossSpot : null; if (E) { const id = plan.boss, [col, hot, glow] = FILL[id]; layArena(B.get('arena', E.x, E.z), th === 'hell' ? { ...c, floor: c.floor.clone().multiplyScalar(1.45), floor2: c.floor.clone().multiplyScalar(1.7) } : c, E.x, E.z, plan.seed | 0, th === 'hell'); U.uEmblem.value = emblemTexture(id, quality); trash.push(U.uEmblem.value); U.uEmAt.value.set(E.x, E.z, 1 / (RADIUS * 2), 0); U.uEmCol.value.set(col); U.uEmHot.value.set(hot).multiplyScalar(glow); }
    const inRing = (i, j) => E && Math.hypot(Math.max(Math.abs(i - E.x), Math.abs(i + 1 - E.x)), Math.max(Math.abs(j - E.z), Math.abs(j + 1 - E.z))) < RADIUS - 0.4;
    layFloor(plan, B, look, (x, y) => { const v = G(x, y); return v === 1 || v === 3 || v === 4; }, { group: grp, zone: (x, y) => (zones.get(key(x, y)) || 0) + (secretCells.has(key(x, y)) ? 10 : 0), lava, seed: plan.id + plan.seed, skip: (i, j) => trapped.has(key(i, j)) || inRing(i, j), sink: E ? (x, z) => (Math.hypot(x - E.x, z - E.z) < RADIUS + 1.6 ? 0.05 : 0) : null });
    buildWalls(plan, B, { faces, gateCells: gate, group: grp });
    const sinks = th !== 'abyss', put = (name, v, x, z, a = 0, s = 1, g = '', how = 0) => { const p = getPiece(sid, name, v); B.get('wall', x, z, g).sinks(sinks ? how : 0).add(p, x, 0, z, a, s).sinks(0); for (const f of p.flames) { const ca = Math.cos(a), sa = Math.sin(a), S = typeof s === 'number' ? s : 1; flames.push([x + (f[0] * ca + f[2] * sa) * S, f[1] * S, z + (-f[0] * sa + f[2] * ca) * S, f[3] * S, how === HUNG && sinks]); } };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (G(x, y) === 3 && !covered.has(key(x, y))) put('pillar', (x * 7 + y * 3) % 5 === 0 ? 1 : 0, (x + 0.5) * CELL, (y + 0.5) * CELL, ((x + y) % 4) * Math.PI / 2);
    for (const t of plan.torches) if (t.stand) put('firebowl', 0, t.x, t.z); else { const p = getPiece(sid, 'torch'); B.get('wall', t.x, t.z).sinks(sinks ? HUNG : 0).add(p, t.x, t.y, t.z, t.a).sinks(0); for (const f of p.flames) flames.push([t.x + Math.sin(t.a) * f[2], t.y + f[1], t.z + Math.cos(t.a) * f[2], f[3], sinks]); }
    for (const d of deco) if (d.kind === 'rug') B.get('floor', d.x, d.z).add(getPiece(sid, 'rug'), d.x, 0, d.z, d.a, [1, 1, d.len]); else put(d.kind, d.v || 0, d.x, d.z, d.a, d.s || 1, '', d.cells ? 0 : HUNG);
    for (const d of extra) put(d.kind, d.v, d.x, d.z, d.a, d.s, '', d.s === 1 ? HUNG : 0);
    // archways at the mouths of corridors, only where solid wall stands on both sides
    for (const d of plan.doors) { const ns = d.dir === 'ns', a = ns ? [d.x - 1, d.y] : [d.x, d.y - 1], b = ns ? [d.x + d.w, d.y] : [d.x, d.y + d.w], id = key(...a) + key(...b); if (G(...a) !== 0 || G(...b) !== 0 || arches.has(id)) continue; arches.add(id); const L = d.w * CELL, x = ns ? (d.x + d.w / 2) * CELL : (d.x + 0.5) * CELL, z = ns ? (d.y + 0.5) * CELL : (d.y + d.w / 2) * CELL;
      for (let i = 0, n = Math.round(L); i < n; i++) { const o = (i + 0.5) * L / n - L / 2; B.get('floor', x, z).add(getPiece(sid, 'threshold'), x + (ns ? o : 0), 0, z + (ns ? 0 : o), (ns ? 0 : Math.PI / 2) + (i % 2) * Math.PI, 1); } if (ns) { put('postTall', 0, x - L / 2 + 0.12, z, 0, 1, '', ARCH); put('postTall', 0, x + L / 2 - 0.12, z, 0, 1, '', ARCH); B.get('wall', x, z).sinks(sinks ? ARCH : 0).add(getPiece(sid, 'arch', look.wall === 'rock' || (d.x + d.y) % 2 ? 1 : 0), x, 0.1, z, 0, [(L - 0.3) / (getPiece(sid, 'arch', 0).clay ? 3.7 : 1), 1, 1]).sinks(0); } else { put('postTall', 0, x, z - L / 2 + 0.12, 0, 1, '', ARCH); put('postLow', 0, x, z + L / 2 - 0.12); } }
    if (plan.exit) put('gate', 0, plan.exit.x, Math.floor(plan.exit.z / CELL) * CELL); if (plan.exit) { const X = plan.exit.x, Z = Math.floor(plan.exit.z / CELL) * CELL; buildStairs(B, sid, X, Z); for (const [s, d] of [[-1, 1.5], [1, 2.9], [-1, 4.4]]) { const y = 1.05 - d * 0.42; flames.push([X + s * 1.55, y, Z - d, 0.42]); B.get('wall', X, Z - 1).add(getPiece(sid, 'torch'), X + s * 1.8, y - 0.1, Z - d, -s * Math.PI / 2, 0.75); } }
    // broken islands adrift in the void
    if (th === 'abyss') { const rr = makeRng(plan.seed | 0); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (G(x, y) === 2 && G(x - 1, y) !== 1 && G(x + 1, y) !== 1 && G(x, y - 1) !== 1 && G(x, y + 1) !== 1 && rr.chance(0.13)) { const s = rr.range(0.7, 1.9); B.get('wall', x * 2, y * 2).add(getPiece(sid, 'rubble', rr.int(0, 1)), (x + rr()) * 2, -rr.range(2.2, 5.5), (y + rr()) * 2, rr() * 6, [s, s * 1.3, s], 0.8); } }
  }

  const mFloor = levelMaterial(U, { quality, flood: !!skin.flood }), mWall = levelMaterial(U, { cut: true, quality }), mArena = U.uEmblem.value ? levelMaterial(U, { quality, emblem: true }) : null; if (mArena) trash.push(mArena); const mSink = sinkShadow(U); trash.push(mFloor, mWall, mSink); const secret = new THREE.Group(); secret.visible = false; group.add(secret); let tris = 0;
  for (const b of B.m.values()) { const g = b.build(); if (!g) continue; if (quality === 0) for (const k in g.attributes) g.attributes[k].onUpload(letGo); tris += b.n / 3; trash.push(g); const m = new THREE.Mesh(g, b.kind === 'floor' ? mFloor : b.kind === 'arena' ? mArena : mWall); m.castShadow = b.kind === 'wall'; if (m.castShadow && plan.kind !== 'town') m.customDepthMaterial = mSink; m.receiveShadow = true; m.matrixAutoUpdate = false; (b.group === 's' ? secret : group).add(m); }
  B.m.clear();
  const liquid = buildLiquid(plan, U, quality); if (liquid) { group.add(liquid); trash.push(liquid.geometry, liquid.material); }
  const F = makeFlames(flames, U, mood.torch, mood); group.add(F.mesh); trash.push(F.mesh.geometry, F.mesh.material);
  const air = makeAir(th, U, quality); group.add(air); trash.push(air.geometry, air.material); if (holes.length) { const s = makeShafts(holes, U, mood.shaft, mood.dir); group.add(s); trash.push(s.geometry, s.material); }
  const inSecret = (o) => secretCells.has(key(Math.floor(o.x / CELL), Math.floor(o.z / CELL))), things = new Things(plan, U, quality, mood, inSecret); group.add(things.group);
  const cracks = new Map(); for (const k of plan.cracks) { const ns = G(k.cx, k.cy + 1) === 1 && !secretCells.has(key(k.cx, k.cy + 1)) ? 0 : G(k.cx - 1, k.cy) === 1 && !secretCells.has(key(k.cx - 1, k.cy)) ? -Math.PI / 2 : G(k.cx + 1, k.cy) === 1 && !secretCells.has(key(k.cx + 1, k.cy)) ? Math.PI / 2 : Math.PI, x = (k.cx + 0.5) * CELL, z = (k.cy + 0.5) * CELL; cracks.set(key(k.cx, k.cy), { m: things.mesh(getPiece(sid, 'crack'), x, 0, z, ns), x, z }); }
  // what is inside the secret room waits with it
  for (const ch of plan.chests) if (inSecret(ch)) for (const m of things.group.children) if (Math.hypot(m.position.x - ch.x, m.position.z - ch.z) < 0.6 && !m.isInstancedMesh) m.userData.secret = true; for (const m of [...things.group.children]) if (m.userData.secret) secret.add(m);
  const sun = makeSun(mood, quality); group.add(sun.light, sun.light.target); const real = makeTorchLights(group, spots, mood.torch, quality === 0 ? 3 : 6);
  const start = plan.start; sun.follow(start.x, start.z);
  const lvl = {
    group, sun: sun.light, stats: { ms: 0, tris, meshes: B.m.size },
    update(dt, time, hx, hz, hy = 0) { U.uTime.value = time; if (skin.flood && dt > 0) { const v = Math.min(1, Math.hypot(hx - U.uHero.value.x, hz - U.uHero.value.z) / dt / 5); U.uWade.value += (v * (hy < 0.4 ? 1 : 0) - U.uWade.value) * Math.min(1, dt * 6); } U.uHero.value.set(hx, hy + 0.9, hz); sun.follow(hx, hz); real.update(dt, time, hx, hz); things.update(dt, time); town?.update(dt, time); },
    /** The picture of what is seen and which walls are down (js/play/sight.js). */
    setSight(tex) { U.uSee.value = tex; U.uSeeK.value.set(1 / (w * CELL), 1 / (h * CELL)); },
    plate: (id, at) => things.plates.set(id, at),
    breakProp: (id) => things.breakProp(id), lightFuse: (id, s) => things.lightFuse(id, s),
    breakCrack(cx, cy) { const k = cracks.get(key(cx, cy)); if (!k) return false; cracks.delete(key(cx, cy)); k.m.visible = false; secret.visible = true; things.reveal(); things.burst(k.x, 1.2, k.z, 22, '#6a6a70', 2.4); things.burst(k.x, 0.6, k.z, 12, '#4a4a50', 1.6); return true; },
    openChest: (id, now) => things.openChest(id, now), sealChest: (id, st, now) => things.sealChest(id, st, now), useShrine: (id) => things.useShrine(id), setWaypoint(on) { things.wayOn = !!on; }, setExit(open) { things.gateOpen = !!open; },
    /** Is this spot inside a secret room that is still shut? (for the map and prompts) */
    isHidden: (x, z) => !secret.visible && inSecret({ x, z }),
    dispose() { group.removeFromParent(); for (const x of trash) x.dispose(); things.dispose(); sun.light.shadow.map?.dispose(); sun.light.dispose(); },
  };
  lvl.stats.ms = performance.now() - t0; return lvl;
}
export { THEMES };
