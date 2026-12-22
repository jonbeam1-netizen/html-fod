// Weapons and off hands in the hand: where they are held, the bow's string and arrow, the flask. What they LOOK like is made in gear.js.
// Origin = the main hand, the weapon points up +y, its edge looks towards +z. Bow: arrow flies towards +z. Shield: face towards +z.
import * as THREE from '../../lib/three.module.min.js';
import * as K from './rigkit.js';
import * as gear from './gear.js';
const { box, cyl, cone, ball, place, paint, merge } = K, H = Math.PI / 2, P = (g, c, o) => paint(g, c, { shade: 0.12, ...o });
/** Second hand: how far along the shaft it sits (metres from the main hand). */
export const GRIP2 = { greatsword: -0.3, greataxe: -0.36, maul: -0.36, scythe: -0.36, spear: 0.44, staff: -0.4 };
/** How far the business end is from the main hand (for effects). */
export const TIP = { sword: 1.1, axe: 0.72, mace: 0.72, dagger: 0.5, spear: 1.75, greatsword: 1.6, greataxe: 1.05, maul: 0.95, bow: 0.1, staff: 1.18, scythe: 1.05 };
export const weaponMaterial = () => K.actorMaterial({ rimPower: 0.45 }); let shared = null, flG = null, arrG = null; const own = () => (shared = shared || weaponMaterial());
/** A small flask, held like a cup: neck up +y. */
export const flaskMesh = () => { const m = new THREE.Mesh(flG || (flG = merge([P(place(ball(0.062, 1), [0, 0.02, 0]), '#8e1f22', { glow: 0.7 }), P(place(cyl(0.02, 0.026, 0.07, 6), [0, 0.095, 0]), '#8f9aa0'), P(place(cyl(0.03, 0.03, 0.015, 6), [0, 0.13, 0]), '#b98d4a')])), own()); m.userData.fam = 'flask'; return m; };
export function arrowGeometry() { return arrG || (arrG = merge([P(place(cyl(0.013, 0.013, 0.72, 4), [0, 0, 0.36], [H, 0, 0]), '#c9a877'), P(place(cone(0.034, 0.11, 4), [0, 0, 0.76], [H, 0, 0]), '#dfe6ee'), ...[0, 1, 2].map((i) => P(place(box(0.008, 0.07, 0.15, { shear: [0, -0.04] }), [Math.sin(i * 2.09) * 0.03, Math.cos(i * 2.09) * 0.03, 0.09], [0, 0, -i * 2.09]), '#d8e6cf'))])); }
/** item: {fam, il, rar, leg, up, s}. opt.u: the wearer's uniforms, so weapon and body flash together. A bow also has userData.draw(k, showArrow) (k 0 = rest, 1 = full draw) and userData.nock (where the fingers hold the string). */
export function weaponMesh(item, opt) {
  const m = gear.weaponMesh(item, opt); if (m.userData.fam !== 'bow') return m; const ar = new THREE.Mesh(arrowGeometry(), own()), nock = new THREE.Vector3(0, 0, -0.1), u = m.userData.u.uDraw; m.add(ar); m.userData.nock = nock;
  m.userData.draw = (k, arrow) => { u.value = k; nock.z = -0.1 - k * 0.46; ar.visible = arrow; ar.position.copy(nock); }; m.userData.draw(0, false); return m;
}
export const offhandMesh = gear.offhandMesh;
