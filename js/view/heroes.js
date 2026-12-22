// The five heroes: body, gear and everything they do. Moves come from the shared animator (anim.js), what each act plays is in heroes/moves.js.
//
// ---------- THE SHARED SKELETON (stable: sculpted bodies are bound to these names) ----------
// Metres, y up, the hero looks along +z, his right hand is at -x. T-pose at rest, arms straight out, palms down. Exact places for every body: assets/anim/bodies.json (made by tools/anim/bodies.py).
//   bone            parent       moves                          | bone          parent        moves
//   root            -            everything                     | clavicle_l/r  spine_03      shoulder
//   pelvis          root         hips                           | upperarm_l/r  clavicle      upper arm
//   spine_01..03    pelvis..     belly, ribs, chest             | lowerarm_l/r  upperarm      forearm
//   neck_01, Head   spine_03     neck, head                     | hand_l/r      lowerarm      hand (fist: middle_01/02, thumb_01/02)
//   thigh_l/r       pelvis       upper leg                      | grip_l/r      hand          what is held: +y along the weapon (thumb side), +z its edge (fingers)
//   calf, foot, ball ..          shin, foot, toes               | pad_l/r       clavicle      shoulder armour (follows the arm, late)
//   cloth, all on springs: cape_1..3 (spine_03), skirt_{br,r,fr,fl,l,bl}_1/_2 (pelvis), hair_1 (Head); sculpted bodies may use cloth_cape_{l,c,r}1..3, cloth_front_1..3, cloth_back_1..3, cloth_plume_1..2 instead
// Second hand on long weapons: GRIP2 in weapons.js, metres along the shaft from the main hand. A shield sits a quarter turn round grip_l: it looks away from the back of the hand.
//
// createHero(cls) -> { root, rig, setGear({weapon, offhand, helm, chest}), update(dt, s), flash(color, amount), setGhost(on), handPos(out), tipPos(out), dispose() }. The clips load with this file.
// The caller places root (also up, in a jump: s.air). In leap and vault the body lifts itself.
import * as THREE from '../../lib/three.module.min.js';
import { clamp01, damp, lerp, smooth, TAU } from '../core/util.js';
import { Animator, animReady, spawnBody, LIB } from './anim.js';
import { DOLLS } from './heroes/standin.js';
import { actorMaterial } from './rigkit.js';
import { hasModel, spawnModel } from './model.js';
import { weaponMesh, offhandMesh, flaskMesh, GRIP2, TIP } from './weapons.js';
import { armourMesh, blanks, lookOf } from './gear.js'; // how loot looks: docs/LOOT-LOOKS.md
import { bodyKeys, handKeys, hand, nockHand, ground, spine, at, X } from './heroes/poses.js';
import { Life, WAY } from './heroes/stance.js'; // how each class stands, breathes, fidgets and runs
import { plan, kindOf, CARRY, SHIELD, GUARD, LANTERN, DOWN, DASH, DRINK, recRate } from './heroes/moves.js';
export { animReady };
await animReady; // importing this file waits for the clips, so createHero can be called right away

const dolls = {};
/** The ONE place a hero's body comes from: the sculpted model once it is loaded, the stand-in until then. Both return {root, mesh, mat, u, bones, rest, dispose}. */
function makeBody(cls) { if (hasModel(cls)) return spawnModel(cls); return spawnBody(cls, dolls[cls] || (dolls[cls] = DOLLS[cls]().bake()), actorMaterial()); }
const tint = new THREE.Color(), WHITE = new THREE.Color('#ffffff'), b6 = new Float32Array(6), h6 = new Float32Array(6), h3 = [0, 0, 0], D = Math.PI / 180;

export function createHero(cls) { return new Hero(DOLLS[cls] ? cls : 'knight'); }
const WHOLE = new Set(['dash', 'lunge', 'rush', 'leap', 'vault', 'floored', 'getup', 'down']); // moves that own the legs
class Hero {
  constructor(cls) {
    this.cls = cls; this.way = WAY[cls]; this.life = new Life(cls); this.act = 0; this.drT = 1; this.drW = 0; this.swT = -9; this.swN = -1; this.chain = false; this.brake = 0; this.rig = makeBody(cls); this.root = this.rig.root; this.an = new Animator(this.rig.bones); this.u = this.rig.u; this.flashA = 0; this.gear = {}; this.fam = 'sword'; this.kind = 'one'; this.wm = this.om = null; this.spin = 0; this.shW = 0; this.blk = 0; this.two = 0; this.airW = 0; this.land = 0; this.wasAir = 0; this.tail = null; this.lastAct = ''; this.actN = 0; this.time = Math.random() * 10; this.draw = 0; this.wallT = 0;
    this.st = { hold: { two: 0, w: 0 }, lean: [0, 0], low: { clip: 'jump_loop', t: 0, w: 0 }, pose: (an, O, dt) => this.pose(an, O, dt) }; this.blank = blanks(this.rig, cls); this.rig.mesh.add(...this.blank); this.setGear({});
  }
  setGear({ weapon = null, offhand = null, helm = null, chest = null, gloves = null, boots = null } = {}) {
    for (const m of [this.wm, this.om, this.am]) if (m) m.removeFromParent(); this.wm = this.om = this.am = null; const B = this.rig.bones, fam = weapon?.fam || 'sword', u = this.rig.u; this.fam = fam; this.kind = kindOf(fam); this.gear = { weapon, offhand, helm, chest, gloves, boots };
    if (weapon) { this.wm = weaponMesh(weapon, { u }); B[this.kind === 'bow' ? 'grip_l' : 'grip_r'].add(this.wm); } const free = this.kind === 'one' || this.kind === 'dagger' || !weapon;
    if (offhand && free) { this.om = offhandMesh(offhand, { u }); if (this.om.userData.mount) { this.om.position.set(...SHIELD.at); this.om.quaternion.set(...this.om.userData.mount.q); } else if (offhand.fam !== 'lantern') { this.om.rotation.y = Math.PI / 2; this.om.position.set(0.09, 0, -0.07); } B.grip_l.add(this.om); } this.shield = !!this.om && offhand.fam === 'shield'; this.lamp = !!this.om && offhand.fam === 'lantern';
    this.bulk = this.cls === 'barbarian' && !!chest && (this.kind === 'two' || this.kind === 'scythe'); /* over a breastplate he carries the big weapon further out */ this.am = armourMesh(this.rig, this.cls, helm, chest, gloves, boots, this.shield ? 'shield' : null); if (this.am) this.rig.mesh.add(this.am); this.blank[0].visible = !this.am; this.blank[1].visible = !this.wm && !this.om; // helm, chest, gloves, boots: one skinned piece on the same bones
    const best = !this.rig.wear && (chest || helm); tint.copy(WHITE); if (best) { const K = lookOf(best); tint.lerp(new THREE.Color(K.A.metal[2]), 0.10).multiplyScalar(1.02 + 0.03 * K.rar); } this.tintBase = (this.tintBase || new THREE.Color()).copy(tint); this.u.uTint.value.copy(tint); this.an.ease(0.2); return this;
  }
  /** One full turn of the body between a and b of the act. */
  turnOnce(t, a, b) { return smooth((t - a) / (b - a)) * TAU; }
  update(dt, s) {
    dt = Math.min(dt, 0.05); this.time += dt; const S = this.st, W = this.way, an = this.an, A = s.act, air = s.air || 0, k = this.kind; S.moving = s.moving > 1 ? 1 : s.moving; S.moveA = s.moveA; S.speed = s.run; let pl = null;
    if (s.down) pl = { keys: DOWN, x: 0, id: 'down', fade: 0.3, clip: 'kneel', t: this.time, full: 1 };
    else if (A) {
      this.last = this.lastAct; if (!this.actOn || A.name !== this.lastAct || A.t < this.lastT - 0.02) { this.actN++; this.prevAct = this.lastAct; if (A.name === 'swing') { this.chain = this.time - this.swT < 0.28 && this.swN !== (A.n || 0); this.swN = A.n || 0; } } if (A.name === 'swing') this.swT = this.time;
      pl = plan(A, k, this.fam, this); if (A.name === 'slam' && this.prevAct !== 'leap' && pl && pl.id === 'leap') pl = plan(A, k, this.fam, Object.assign(Object.create(this), { last: '' }));
    }
    // after a move the body comes back in its own time
    if (pl && (pl.rec || pl.back)) this.next = pl; else if (pl) this.next = pl.tail ? pl : null;
    if (!pl && this.actOn && this.next) { const c = this.next; this.tail = c.rec ? { clip: c.rec, t: 0, d: LIB.clips[c.rec].d * 0.85, two: c.two } : { clip: c.clip, t: c.t, d: Math.min(LIB.clips[c.clip].d * (c.back ? 0.85 : 1), c.t + (c.back ? 1 : 0.45)), two: c.two }; this.next = null; } if (pl || s.block || air > 0) this.tail = null;
    if (!pl && this.actOn && (this.lastAct === 'dash' || this.lastAct === 'vault') && !air) { const go = s.moving > 0.3; this.land = go ? 0.12 : 0.55; this.brake = this.lastAct === 'vault' ? -0.6 : go ? 0 : 1; an.ease(go ? 0.13 : 0.16); if (go) { an.mw = 1; an.v = s.run || 7; an.ph = this.lastAct === 'dash' ? 0.62 : 0.1; an.spd[1] = an.v * Math.cos(s.moveA || 0); an.spd[0] = an.v * Math.sin(s.moveA || 0); } }
    if (this.tail) { const T = this.tail; T.t += dt * recRate(T.clip); if (T.t >= T.d || S.moving > 0.3 && T.t > T.d * 0.4) this.tail = null; else pl = { clip: T.clip, t: T.t, id: 'tail' + T.clip, fade: 0.12, two: T.two }; }
    if (A) { this.lastAct = A.name; this.lastT = A.t; } this.actOn = !!A && !s.down; this.pl = pl; this.s = s; this.act = damp(this.act, pl ? 1 : 0, 14, dt);
    // a swig from the flask, on top of whatever the legs do
    if (s.drink && !this.drOn) { this.drT = 0; if (!this.flask) this.flask = flaskMesh(); this.rig.bones[k === 'bow' ? 'grip_r' : 'grip_l'].add(this.flask); } this.drOn = !!s.drink; if (this.drT < 1) this.drT = Math.min(1, this.drT + dt / 0.8); this.drW = damp(this.drW, this.drT < 0.8 && !(pl && pl.id !== 'down') ? 1 : 0, this.drT < 0.8 ? 24 : 14, dt); if (this.flask) this.flask.visible = this.drW > 0.25;
    S.base = W.base; S.arms = k === 'one' || k === 'dagger' ? W.arms : 0.85; S.clip = pl && pl.clip || null; S.t = pl ? pl.t : 0; S.id = pl ? pl.id + (pl.id.startsWith('tail') ? '' : this.actN) : s.block ? 'block' : ''; S.fade = pl ? pl.fade : 0.2; const own = pl && (WHOLE.has(pl.id) || s.down); S.legs = pl && pl.clip && own ? 1 : pl && pl.id === 'storm' ? 0.3 : undefined; S.plant = !(own || pl && (pl.free || pl.id === 'blink' || pl.id === 'storm'));
    // jump: legs from the jump clips, landing gives way in the knees
    this.airW = air > 0 ? Math.min(1, Math.min(air / 0.1, (1 - air) / 0.08 + 0.25)) : damp(this.airW, 0, 18, dt); S.low.w = this.airW; const L = S.low; if (air > 0) { L.clip = air < 0.5 ? 'jump_up' : 'jump_loop'; L.t = air < 0.5 ? 0.12 + air * 1.1 : 0.6 + air; } if (air > 0 && !this.wasAir) an.ease(0.1); if (!air && this.wasAir) { this.land = 1; an.ease(0.12); } this.wasAir = air; this.land = damp(this.land, 0, 9, dt); this.brake = damp(this.brake, 0, 8, dt);
    this.blk = damp(this.blk, s.block || s.guard ? 1 : 0, 26, dt); S.sink = this.blk * 0.08 + this.land * 0.2 + (pl && pl.sink || 0); S.sinkRate = this.land > 0.3 ? 30 : 14; S.lean[0] = this.blk * 0.06 - this.brake * 0.2; S.nod = this.blk * 0.12; S.breath = 0.5; S.wind = pl && pl.id === 'dash' ? 11 : 0;
    this.life.update(dt, !pl && !s.block && !s.guard && !air && S.moving < 0.1 && this.drW < 0.1);
    let tw = pl && pl.keys && pl.keys.X ? X(pl.keys, pl.x, 0, 0) : pl && pl.keys && pl.keys.HL ? 0 : pl && pl.clip && !pl.carry ? pl.two || 0 : CARRY[k].X ? X(CARRY[k], 0, 0, 0) : 0; if (k !== 'bow') tw *= 1 - this.drW; this.two = damp(this.two, tw, tw > this.two ? 20 : 12, dt); S.hold.w = this.two > 0.02 ? Math.min(1, this.two * 1.02) : 0; S.hold.two = damp(S.hold.two, (GRIP2[this.fam] || 0) + (pl && pl.keys ? X(pl.keys, pl.x, 1, 0) : 0), 24, dt);
    if (pl && pl.spinV) { this.spin = (this.spin + pl.spinV * dt) % TAU; S.spinV = pl.spinV; } else if (pl && pl.spin != null) { S.spinV = (pl.spin - this.spin) / Math.max(dt, 0.004); if (Math.abs(S.spinV) > 25) S.spinV = 0; this.spin = pl.spin; } else { if (this.spin > 0) this.spin = Math.min(TAU, this.spin + Math.max(4, (TAU - this.spin) * 14) * dt); if (this.spin >= TAU - 0.01) this.spin = 0; S.spinV = 0; } this.rig.mesh.rotation.y = this.spin; this.rig.mesh.position.y = pl && pl.up || 0;
    an.update(dt, S); this.bow(pl, dt); if (this.flashA > 0) { this.flashA = Math.max(0, this.flashA - dt * 7); this.u.uFlash.value = Math.min(1, this.flashA); } const rage = s.buffs && (s.buffs.rage || s.buffs.wolf); this.rage = damp(this.rage || 0, rage ? 1 : 0, 6, dt); this.u.uTint.value.copy(tint.copy(this.tintBase || WHITE)).lerp(tint.set('#ff9a7a'), this.rage * 0.35);
  }
  /** Hand-made part of the pose, before the easing. */
  pose(an, O, dt) {
    const pl = this.pl, s = this.s, k = this.kind, K = pl && pl.keys, legs = pl && pl.clip ? 0 : 1 - an.mw, C = CARRY[k], t = this.time, L = this.life, W = this.way, c = L.calm; an.fk(O);
    if (!s.down && !(pl && WHOLE.has(pl.id))) { L.pose(an, O, this.act); an.fk(O); }
    if (pl && pl.lean != null) { at(DASH.hp, pl.lean, h6); an.turn('pelvis', h6[0] * D, 0, 0, O); spine(an, O, at(DASH.si, pl.lean, b6), null, null, 1); spine(an, O, null, at(DASH.ch, pl.lean, b6), null, 1); spine(an, O, null, null, at(DASH.hd, pl.lean, b6), 1); ground(an, O, 0.05 * Math.sin(Math.PI * clamp01((pl.lean - 0.18) / 0.5))); O.p[2] -= h6[5]; an.fk(O); }
    if (pl && pl.tilt) { an.turn('pelvis', pl.tilt * D, 0, 0, O); an.turn('spine_01', -pl.tilt * 0.6 * D, 0, 0, O); an.fk(O); }
    if (K) { bodyKeys(an, O, K, pl.x, 1, legs); if (pl.sway) { const a = pl.sway * 0.012; an.turn('spine_03', Math.sin(t * 7) * a, Math.sin(t * 5.3) * a, 0, O); } an.fk(O); }
    if (pl && pl.shake > 0) { const a = pl.shake; an.turn('spine_02', -10 * D * a, 0, 0, O); an.turn('spine_03', (-14 + Math.sin(t * 61) * 1.6) * D * a, Math.sin(t * 47) * 2.4 * D * a, 0, O); an.turn('Head', (-16 + Math.sin(t * 53) * 2) * D * a, Math.sin(t * 39) * 4 * D * a, 0, O); an.fk(O); }
    const clip = pl && pl.clip && !pl.carry && !K, hit = s.act && s.act.name === 'hit'; if (hit) { an.turn('spine_01', -7 * D, 0, 0, O); an.turn('spine_03', -12 * D, 14 * D, 0, O); an.turn('Head', 16 * D, 0, 0, O); an.fk(O); }
    if (K && (K.HR || K.HL)) { if (!K.HR && C.HR) hand(an, O, 'r', at(C.HR, 0, h6), 1); handKeys(an, O, K, pl.x, 1, !!pl.front); }
    else if (pl && pl.arm) { handKeys(an, O, pl.arm, pl.x ?? pl.lean, 1, true); }
    else if (!clip) { if (C.HR) { at(C.HR, 0, h6); for (let i = 0; i < 6; i++) h6[i] += L.dR[i] * c; if (this.bulk) { h6[0] -= 0.05; h6[2] += 0.18; h6[1] -= 0.02; } hand(an, O, 'r', h6, 1); } else { const g = this.shield ? this.blk : 0; for (let i = 0; i < 6; i++) h6[i] = lerp(W.one[i], GUARD[i], g) + L.dR[i] * c; hand(an, O, 'r', h6, lerp(1, 0.7, an.mw), false, 'aim'); } if (C.HL) handKeys(an, O, { HL: C.HL }, 0); }
    if (this.drW > 0.02) { const sd = k === 'bow' ? 'r' : 'l', q = DRINK[sd], g = Math.sin(Math.PI * clamp01((this.drT - 0.2) / 0.65)) * this.drW; h3[0] = -26 * g; spine(an, O, null, null, h3, 1); h3[0] = -8 * g; spine(an, O, null, h3, null, 1); an.fk(O); hand(an, O, sd, at(sd === 'r' ? q.HR : q.HL, this.drT, h6), this.drW); }
    if (k === 'bow' && this.wm) { const on = K && X(K, pl.x, 2, 0) > 0.015; this.nk = damp(this.nk || 0, on ? 1 : 0, on ? 22 : 14, dt); if (this.nk > 0.02) { an.fk(O); nockHand(an, O, 0.1 + this.draw * 0.46, this.nk); } } // the fingers go to the string and draw it
    if (this.lamp && !clip && !(K && K.HL) && !s.down) { for (let i = 0; i < 6; i++) h6[i] = LANTERN[i] + L.dL[i] * c; h6[4] -= 8 * Math.sin(t * 1.7) + 10 * an.mw * Math.sin(an.ph * TAU * 2); hand(an, O, 'l', h6, (pl ? 0.8 : 1) * (1 - this.drW), false, 'aim'); }
    if (this.shield) { const w = (!pl ? 1 : pl.parry || K && K.HL ? 0 : WHOLE.has(pl.id) && pl.id !== 'dash' && pl.id !== 'lunge' || s.down ? 0 : clip ? 0.8 : 1) * (1 - this.drW), R = SHIELD.ready, B = SHIELD.block, Z = SHIELD.swing, g = this.blk, z = clip ? 1 : 0; for (let i = 0; i < 6; i++) b6[i] = lerp(lerp(R[i], Z[i], z), B[i], g) + L.dL[i] * c; if (w) { an.fk(O); hand(an, O, 'l', b6, w, true); } }
  }
  bow(pl, dt) { if (this.kind !== 'bow' || !this.wm) return; const want = pl && pl.keys ? X(pl.keys, pl.x, 2, 0) : 0; this.draw = want < this.draw ? damp(this.draw, want, 60, dt) : damp(this.draw, want, 30, dt); this.wm.userData.draw(this.draw, !!(pl && pl.arrow && this.draw > 0.05)); }
  flash(color = '#ffffff', amount = 0.8) { this.u.uFlashCol.value.set(color); this.flashA = amount; this.u.uFlash.value = amount; }
  setGhost(on) { this.ghost = on; this.u.uDis.value = on ? 0.42 : 0; for (const m of [this.wm, this.om, this.am]) if (m) m.visible = !on; }
  /** Does this weapon cut the air (the ribbon behind the blade)? */
  get cuts() { return !!this.wm && this.kind !== 'bow' && this.fam !== 'staff'; }
  handPos(out) { return this.rig.bones[this.kind === 'bow' ? 'grip_l' : 'grip_r'].getWorldPosition(out); }
  /** The business end of the weapon. */
  tipPos(out) { const b = this.rig.bones[this.kind === 'bow' ? 'grip_l' : 'grip_r']; b.updateWorldMatrix(true, false); return out.set(0, TIP[this.fam] || 1, 0).applyMatrix4(b.matrixWorld); }
  dispose() { for (const m of [this.wm, this.om, this.am]) if (m) m.material.dispose(); this.rig.dispose(); }
}
