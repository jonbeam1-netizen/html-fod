// Shapes the stand-in boss bodies share. Simple on purpose: the sculpted bodies replace them.
import { loft, ring, tube, ball, box, place } from '../rigkit.js';
/** Limb hanging down from its joint through rings: [[how far down 0..1, radius x, radius z], ...]. */
export const limb = (len, rings, n = 8) => loft(rings.map(([t, x, z = x]) => ring(-len * t, x, z, n)).reverse());
/** Rough stone or bark: pushes every point in or out a little, the same for points in the same place. */
export function rough(g, k = 0.12, f = 3) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(x * f * 2.1 + y * f) * Math.cos(z * f * 1.7 - y * f * 1.3) + 0.5 * Math.sin((x + z) * f * 4.1); const s = 1 + k * n; p.setXYZ(i, x * s, y + k * 0.3 * n, z * s); } g.computeVertexNormals(); return g; }
/** A clawed hand: palm + n fingers bending forward. */
export function claw(b, bone, col, tip, { s = 1, n = 4, len = 0.55, thumb = 1 } = {}) {
  b.add(bone, rough(box(0.42 * s, 0.42 * s, 0.32 * s, { taper: 0.85, bevel: 0.1 * s }), 0.05), col, { at: [0, -0.16 * s, 0] });
  for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.13 * s; b.add(bone, tube([[x, -0.3 * s, 0.02], [x * 1.3, (-0.3 - len * 0.45) * s, 0.12 * s], [x * 1.2, (-0.3 - len * 0.8) * s, 0.06 * s]], [0.075 * s, 0.062 * s, 0.045 * s], 5), col); b.add(bone, tube([[x * 1.2, (-0.3 - len * 0.78) * s, 0.06 * s], [x * 1.1, (-0.3 - len * 1.05) * s, -0.02 * s], [x, (-0.3 - len * 1.25) * s, -0.14 * s]], [0.05 * s, 0.035 * s, 0.005], 5), tip); }
  if (thumb) b.add(bone, tube([[-0.18 * thumb * s, -0.14 * s, 0.08 * s], [-0.32 * thumb * s, -0.32 * s, 0.18 * s], [-0.26 * thumb * s, -0.52 * s, 0.2 * s]], [0.07 * s, 0.055 * s, 0.01], 5), col);
}
export const spike = (from, to, r, bend = [0, 0, 0]) => tube([from, [(from[0] + to[0]) / 2 + bend[0], (from[1] + to[1]) / 2 + bend[1], (from[2] + to[2]) / 2 + bend[2]], to], [r, r * 0.7, 0.006], 6);
/** Glowing seams: thin bright splinters lying on a surface. list: [[x,y,z, length, turn z, turn y], ...] */
export function seams(b, bone, col, list, glow = 1, w = 0.07) { for (const [x, y, z, l, rz = 0, ry = 0] of list) b.add(bone, place(ball(0.5, 0), [0, 0, 0], [0, 0, 0], [w, l, w * 0.9]), col, { at: [x, y, z], rot: [0, ry, rz], glow, shade: 0, vary: 0.05 }); }
