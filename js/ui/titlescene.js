// The place behind the start screen: a small vault of the real crypt, built with the game's own stones, torches, heroes and weapons, drawn live on the game's picture.
// Nobody made yet: a lone sword stands in a tomb. With a hero: he stands at the tomb and it is his own weapon in the stone.
import { shadersReady } from '../view/ready.js';
import * as THREE from '../../lib/three.module.min.js';
import * as levels from '../view/level.js';
import { createHero } from '../view/heroes.js';
import { weaponMesh, TIP } from '../view/weapons.js';
import { createNpc } from '../view/npcs.js';
import { makeTownPlan } from '../world/townplan.js';
import { CELL } from '../world/grid.js';
const W = 17, H = 13, AT = { x: 17, z: 11 }; // where the tomb stands
/** A hand-laid plan, the same kind of plan a real floor is built from. */
function plan() {
  const grid = new Uint8Array(W * H), set = (x, y, w, h, v) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) grid[j * W + i] = v; }; set(2, 3, 13, 8, 1); set(7, 1, 3, 2, 1);
  for (const [x, y] of [[4, 4], [12, 4], [4, 8], [12, 8]]) grid[y * W + x] = 3;
  const t = (x, z, a = 0) => ({ x, y: 1.55, z, a }), stand = (x, z) => ({ x, y: 1.0, z, a: 0, stand: true });
  return { id: 'title', kind: 'floor', theme: 'crypt', boss: null, look: 0, seed: 5, w: W, h: H, grid, rooms: [{ id: 'r0', x: 2, y: 3, w: 13, h: 8, type: 'start' }], start: { ...AT }, waypoint: null, portal: null, exit: null, bossSpot: null, spawns: [], chests: [], shrines: [], props: [], cracks: [], traps: [],
    torches: [t(11, 6), t(23, 6), stand(13, 8.8), stand(21.2, 8.8)], deco: [{ kind: 'tomb', x: AT.x, z: AT.z, a: 0, cells: [[8, 5]] }, { kind: 'banner', x: 13, z: 6, a: 0 }, { kind: 'banner', x: 21, z: 6, a: 0 }, { kind: 'candles', x: 15.2, z: 12.2, a: 0 }, { kind: 'skulls', x: 19, z: 10.3, a: 0.4 }, { kind: 'bones', x: 14, z: 9.8, a: 1 }, { kind: 'rubble', x: 20.4, z: 12.6, a: 2 }], doors: [], loops: 0 };
}
export const SHOT = { x: -0.5, y: 1.62, z: 5.5, ty: 1.38, fov: 33, shift: 0.105 }, POSE = { deep: 0.3, turn: 0.45, lean: 0.07, x: 0, z: 0.1, hx: 1.55, hz: 0.05, ha: -0.35 };
const PULL = { reach: 0.24, step: 0.36, grab: 0.26, end: 1.04, hx: 0.9 }; // Play: he steps up and reaches for it, it gives way, he lifts it. Seconds
const STONE_TOP = 1.3, LONE = { uid: 'a', slot: 'weapon', fam: 'sword', rar: 2, il: 14, name: '' };
export function createTitleScene(world, still) {
  const R = world.renderer, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(SHOT.fov, 1, 0.1, 60); levels.atmosphere(scene, 'crypt'); const lvl = levels.buildLevel(plan(), { quality: world.q }); scene.add(lvl.group); if (!lvl.sun.parent) scene.add(lvl.sun, lvl.sun.target);
  let hero = null, wm = null, key = '', t = 0, wait = 0, pull = null; const from = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, ZERO = new THREE.Vector3(), goal = new THREE.Vector3(), palm = new THREE.Vector3(), dir = new THREE.Vector3(), NONE = new THREE.Quaternion(), ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }; const drop = () => { hero?.root.removeFromParent(); hero?.dispose(); hero = null; wm?.removeFromParent(); wm = null; };
  /** Bend back, shoulder and elbow so the hand comes to a point (k 0..1), on top of whatever pose he is in. */
  const A = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Quaternion(), QP = new THREE.Quaternion(), QW = new THREE.Quaternion();
  function reach(hand, to, k) {
    const l = []; for (let b = hand.parent; b && l.length < 6; b = b.parent) { l.push(b); if (/spine_02|chest|torso/i.test(b.name)) break; } hero.root.updateWorldMatrix(true, true);
    for (let n = 0; n < 3; n++) for (let i = 1; i < l.length; i++) { const b = l[i], part = (i > 2 ? 0.3 : 0.9) * k; b.updateWorldMatrix(true, true); b.getWorldPosition(A); hand.getWorldPosition(B); B.sub(A).normalize(); dir.subVectors(to, A).normalize(); Q.setFromUnitVectors(B, dir); Q.slerp(NONE, 1 - part);
      b.getWorldQuaternion(QW); b.parent.getWorldQuaternion(QP).invert(); b.quaternion.copy(QP.multiply(Q.multiply(QW))); }
    hero.root.updateWorldMatrix(true, true);
  }
  /** One step of the pull. True while it lasts. */
  function pulling(dt) {
    const P = pull, had = P.t; P.t += dt; const R0 = hero.root, k = ease(P.t / PULL.step); R0.position.x = AT.x + POSE.hx + (PULL.hx - POSE.hx) * k; R0.rotation.y = POSE.ha + (-1.25 - POSE.ha) * ease(P.t / 0.2);
    const hand = hero.rig.bones[P.it?.fam === 'bow' ? 'grip_l' : 'grip_r'], arm = P.t < PULL.step ? ease(P.t / PULL.reach) : 1 - ease((P.t - PULL.step) / 0.22);
    if (P.t < PULL.step) goal.set(P.at.x, P.at.y, P.at.z); if (arm > 0.01) reach(hand, goal, arm);
    if (P.t < PULL.step) { // it holds, leans over to his hand, and gives way
      const g = ease((P.t - PULL.reach) / (PULL.step - PULL.reach)); hand.getWorldPosition(palm); wm.position.copy(P.at).lerp(palm, g); wm.position.x += Math.sin(P.t * 95) * 0.01 * k * (1 - g);
      dir.subVectors(wm.position, P.foot).normalize(); from.q.setFromUnitVectors(P.up, dir); wm.quaternion.copy(P.q).premultiply(from.q);
    } else if (had < PULL.step) { hand.attach(wm); from.p.copy(wm.position); from.q.copy(wm.quaternion); P.s = wm.scale.x; P.said?.(); }
    if (P.t >= PULL.step) { const h = ease((P.t - PULL.step) / PULL.grab); wm.position.lerpVectors(from.p, ZERO, h); wm.quaternion.slerpQuaternions(from.q, NONE, h); }
    return P.t < PULL.end;
  }
  return {
    scene, cam,
    /** Play was pressed: the hero takes his weapon out of the stone. said() at the wrench, done() at the end (or at once when there is nobody). */
    pull(it, said, done) { if (!hero || !wm || still()) return done(); const at = wm.position.clone(), foot = new THREE.Vector3(at.x, STONE_TOP - 0.05, at.z); pull = { t: 0, at, foot, up: at.clone().sub(foot).normalize(), q: wm.quaternion.clone(), it, said, done }; },
    /** Who stands there: a save, or nothing. */
    show(save) {
      const g = save?.gear, k = save ? [save.id, save.cls, ...['weapon', 'offhand', 'helm', 'chest'].map((s) => g?.[s]?.uid + '.' + (g?.[s]?.up || 0))].join() : 'none'; if (k === key) return; key = k; drop(); const it = g?.weapon || LONE;
      wm = weaponMesh(it, {}); wm.rotation.set(Math.PI, POSE.turn, POSE.lean, 'ZYX'); wm.position.set(AT.x + POSE.x, STONE_TOP + (TIP[it.fam] || 1) - POSE.deep, AT.z + POSE.z); scene.add(wm); wm.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      if (save) { hero = createHero(save.cls); hero.setGear({ ...g, weapon: null }); hero.root.position.set(AT.x + POSE.hx, 0, AT.z + POSE.hz); hero.root.rotation.y = POSE.ha; scene.add(hero.root); }
    },
    draw(dt) {
      wait += dt; if (world.coarse && wait < 0.03) return; dt = Math.min(0.05, wait); wait = 0; t += dt; let end = null; if (pull && !pull.over) { const go = pull.t < PULL.step; hero.update(dt, { moving: go ? 1 : 0, moveA: 0, run: go ? 3 : 0, act: go ? null : { name: 'win', t: Math.min(1, pull.t - PULL.step + 0.12) }, time: t, buffs: {} }); if (!pulling(dt)) { pull.over = true; end = pull.done; } } else if (!pull) hero?.update(dt, { moving: 0, moveA: 0, run: 0, act: null, time: t, buffs: {} }); lvl.update(dt, t, AT.x + 1, AT.z + 7, 0); // the light pool sits at the eye, and nothing is cut away
      const w = innerWidth, h = innerHeight, dots = Math.max(1.6, Math.min(devicePixelRatio || 1, 2.25)); if (world.coarse && R.getPixelRatio() < dots) R.setPixelRatio(dots); // one still room: a phone can afford finer dots than in a fight
      const sway = still() ? 0 : 1; cam.aspect = w / h; const near = pull ? ease(pull.t / PULL.end) : 0; cam.fov = SHOT.fov - 5 * near; cam.position.set(AT.x + SHOT.x + Math.sin(t * 0.13) * 0.12 * sway, SHOT.y + Math.sin(t * 0.17) * 0.04 * sway, AT.z + SHOT.z); cam.lookAt(AT.x, SHOT.ty, AT.z); cam.setViewOffset(w, h, -w * SHOT.shift, 0, w, h); R.render(scene, cam); end?.();
    },
    dispose() { if (world.coarse) world.size(); drop(); lvl.dispose(); cam.clearViewOffset(); },
  };
}
/** The town needs a few seconds of making ready the first time (its paints are mixed by the graphics card). That is done here in the background while the start screen is up,
    so Play does not have to wait for it. -> stop(): out of the way at once. */
export function warmTown(world, save) {
  const S = world.scene, R = world.renderer, l = []; let live = true, lvl = null;
  const stop = () => { if (!live) return; live = false; for (const o of l) { o.root.removeFromParent(); o.dispose?.(); } if (lvl) { lvl.group.removeFromParent(); lvl.sun?.removeFromParent(); lvl.sun?.target?.removeFromParent(); lvl.dispose(); } };
  const breath = (ms = 40) => new Promise((r) => setTimeout(r, ms));
  (async () => {
    const plan = makeTownPlan(); await breath(); if (!live) return; levels.atmosphere(S, 'town'); lvl = levels.buildLevel(plan, { quality: world.q }); S.add(lvl.group); if (lvl.sun && !lvl.sun.parent) S.add(lvl.sun, lvl.sun.target);
    for (const n of plan.npcs || []) { await breath(); if (!live) return; const m = createNpc(n.id); S.add(m.root); l.push(m); }
    if (save) { await breath(); if (!live) return; const h = createHero(save.cls); h.setGear(save.gear || {}); S.add(h.root); l.push(h); }
    await breath(); if (!live) return; await shadersReady(R, S, world.camera); stop();
  })().catch((e) => { console.warn('town ahead: ' + e.message); stop(); });
  return stop;
}
