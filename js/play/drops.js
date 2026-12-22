// Loot lying on the floor. Everyone sees only their own.
import * as THREE from '../../lib/three.module.min.js';
import { dropMesh } from '../view/gear.js';
import { RARITY } from '../data/items.js';
import { walkable } from '../world/grid.js';
import { dist2 } from '../core/util.js';
const lam = (c, e = 0) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, emissive: c, emissiveIntensity: e });
let kit = null;
/** Small things on the floor: a spill of coins, a flask, a tied bundle, a gem in the colour of its worth. */
function parts() {
  if (kit) return kit; const gold = lam('#d9a03a', 0.25), G = (list) => { const g = new THREE.Group(); for (const [geo, mat, x, y, z, rx, ry, rz, s] of list) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, rz || 0); if (s) m.scale.set(...s); m.castShadow = true; g.add(m); } return g; };
  const leather = lam('#5a4231'), rope = lam('#a58a5a'), glass = lam('#c22a2a', 0.45), cork = lam('#8a6a44'), metal = lam('#7d8792');
  kit = { /* gold itself is drawn by the effects (fx.coins): real coins, one draw for all piles */
    potion: () => G([[new THREE.IcosahedronGeometry(0.17, 0), glass, 0, 0.17, 0], [new THREE.CylinderGeometry(0.05, 0.07, 0.12, 6), glass, 0, 0.35, 0], [new THREE.CylinderGeometry(0.06, 0.05, 0.07, 6), cork, 0, 0.44, 0]]),
    sack: () => G([[new THREE.IcosahedronGeometry(0.34, 1), leather, 0, 0.26, 0, 0, 0, 0, [1, 0.85, 1]], [new THREE.CylinderGeometry(0.1, 0.16, 0.16, 7), leather, 0, 0.58, 0], [new THREE.TorusGeometry(0.11, 0.03, 4, 8), rope, 0, 0.53, 0, Math.PI / 2]]),
    helm: () => G([[new THREE.SphereGeometry(0.2, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.62), metal, 0, 0.13, 0], [new THREE.BoxGeometry(0.05, 0.2, 0.05), metal, 0, 0.14, 0.19]]),
    chest: () => G([[new THREE.CylinderGeometry(0.27, 0.2, 0.42, 7), metal, 0, 0.14, 0, 1.35], [new THREE.IcosahedronGeometry(0.13, 0), metal, 0.26, 0.17, -0.14], [new THREE.IcosahedronGeometry(0.13, 0), metal, -0.26, 0.17, -0.14]]),
    gloves: () => G([[new THREE.BoxGeometry(0.13, 0.12, 0.26), leather, 0.1, 0.07, 0, 0, 0.3], [new THREE.BoxGeometry(0.13, 0.12, 0.26), leather, -0.1, 0.07, 0.04, 0, -0.5], [new THREE.CylinderGeometry(0.09, 0.08, 0.1, 6), metal, 0.14, 0.08, -0.14, 1.5, 0.3], [new THREE.CylinderGeometry(0.09, 0.08, 0.1, 6), metal, -0.16, 0.08, -0.1, 1.5, -0.5]]),
    boots: () => G([[new THREE.BoxGeometry(0.13, 0.13, 0.3), leather, 0.11, 0.07, 0, 0, 0.2], [new THREE.CylinderGeometry(0.08, 0.075, 0.26, 6), leather, 0.09, 0.23, -0.09], [new THREE.BoxGeometry(0.13, 0.13, 0.3), leather, -0.13, 0.07, 0.03, 0, -0.35], [new THREE.CylinderGeometry(0.08, 0.075, 0.26, 6), leather, -0.1, 0.2, -0.06, 0.3]]),
    ring: () => G([[new THREE.TorusGeometry(0.11, 0.032, 5, 10), gold, 0, 0.05, 0, Math.PI / 2 - 0.2], [new THREE.OctahedronGeometry(0.06, 0), metal, 0, 0.1, 0.11]]), amulet: () => G([[new THREE.TorusGeometry(0.17, 0.018, 4, 12), gold, 0, 0.03, 0, Math.PI / 2], [new THREE.OctahedronGeometry(0.08, 0), metal, 0, 0.06, 0.18]]) }; for (const k in kit) { const make = kit[k]; let one = null; kit[k] = () => (one ||= make()).clone(); } return kit;
}
const gem = new THREE.OctahedronGeometry(0.06, 0), gems = RARITY.map((r) => new THREE.MeshBasicMaterial({ color: r.color }));
export class Drops {
  constructor(game) { this.g = game; this.l = []; this.t = 0; this.fullT = 0; }
  /** d: {gold}|{potion:1}|{item}|{sack:gold} thrown out from x,z. */
  add(x, z, d, i = 0) {
    const P = this.g.plan; let tx = x, tz = z; for (let k = 0; k < 10; k++) { const a = i * 2.4 + Math.random() * 1.3 + k, r = d.sack ? 0 : 0.7 + Math.random() * 0.9; tx = x + Math.sin(a) * r; tz = z + Math.cos(a) * r; if (walkable(P, tx, tz)) break; tx = x; tz = z; } if (!walkable(P, tx, tz)) { tx = this.g.hero.x; tz = this.g.hero.z; }
    const it = d.item; let o; if (d.gold) o = new THREE.Group(); else if (it) { try { o = dropMesh(it); } catch (e) { console.error('drop', e); o = parts()[it.slot]?.() || parts().gloves(); } } else o = parts()[d.potion ? 'potion' : 'sack']();
    if (it) { const g = new THREE.Mesh(gem, gems[it.rar]); g.position.y = 0.62; g.name = 'gem'; o.add(g); }
    const y0 = Math.random() * 6.28; o.rotation.y = y0; o.position.set(x, 0.5, z); this.g.scene.add(o); const e = { x: tx, z: tz, x0: x, z0: z, t: 0, o, ...d, beam: null }; if (d.gold || d.sack) e.coins = this.g.fx.coins({ x: tx, z: tz, x0: x, z0: z, n: d.sack ? 14 : 4 + 13 * Math.min(1, d.gold / (40 + this.g.save.level * 25)) }); /* more gold, more coins */ if (it && it.rar >= 2) e.beam = this.g.fx.itemBeam(tx, tz, RARITY[it.rar].color); this.l.push(e); return e;
  }
  update(dt) {
    this.t += dt; this.fullT -= dt; const g = this.g, H = g.hero, min = g.settings.autopick ?? 0; this.near = null; let nd = 2.2 * 2.2;
    for (let i = this.l.length - 1; i >= 0; i--) {
      const e = this.l[i]; e.t += dt; const k = Math.min(1, e.t / 0.42), o = e.o; o.position.set(e.x0 + (e.x - e.x0) * k, Math.sin(k * Math.PI) * 1.3 + (1 - k) * 0.5, e.z0 + (e.z - e.z0) * k); const gm = o.getObjectByName('gem'); if (gm) { gm.rotation.y += dt * 2; gm.position.y = 0.62 + Math.sin(this.t * 2.5 + e.x) * 0.05; }
      if (e.t < 0.55 || H.down) continue; const d = dist2(H.x, H.z, e.x, e.z);
      if (!e.item && d < (e.gold ? 2.4 : 1.5) ** 2 && (e.gold || e.sack || g.save.potions < (g.save.potMax || 5))) { this.take(e); continue; }
      if (e.item) { if (!e.left && e.item.rar >= min && d < 1.25 * 1.25) { if (!this.take(e)) e.held = 1; continue; } if (d < nd) { nd = d; this.near = e; } }
    }
  }
  /** Into the bag. False when it is full. */
  take(e) {
    const g = this.g, s = g.save; if (e.item) { if (s.bag.length >= (s.bagMax || 40)) { if (this.fullT <= 0) { this.fullT = 4; g.emit('toast', 'Your bag is full', 'bad'); } return false; } s.bag.push(e.item); g.emit('loot', e.item); g.audio.play(e.item.rar === 3 ? 'legendary' : 'pickup', {}); if (e.item.rar === 3) g.tell({ t: 'leg', n: e.item.name }); g.emit('gear'); g.dirty(e.item.rar >= 2); }
    else if (e.potion) { s.potions++; g.audio.play('pickup', {}); g.dirty(); } else { const n = Math.round(e.gold || e.sack); s.gold += n; g.emit('gold', n); g.audio.play('gold', {}); if (e.sack) { s.sack = null; g.emit('toast', 'You have your gold back', 'good'); } g.dirty(); }
    this.remove(e, g.hero); return true;
  }
  remove(e, to) { const i = this.l.indexOf(e); e.coins?.end(to); if (i >= 0) this.l.splice(i, 1); e.beam?.end(); e.o.removeFromParent(); }
  /** Leaving the floor: the best things come along if there is room. */
  leave() { for (const e of [...this.l]) { if (e.item && e.item.rar >= 2 && this.g.save.bag.length < (this.g.save.bagMax || 40)) this.take(e); else if (e.gold) { this.g.save.gold += Math.round(e.gold); this.remove(e); } else this.remove(e); } }
}
