// What the heroes can see from where they stand. Two things come out of it: the fog of war (never seen, seen before, seen now)
// and the walls that sink out of the way (js/view/level/stone.js does the drawing, from one small picture with a dot per cell).
// Walls block sight, pits and pillars do not. Friends on the same floor share what they see.
import * as THREE from '../../lib/three.module.min.js';
import { CELL } from '../world/grid.js';
const REACH = 15, SINK = 0.32, RISE = 0.5, GRACE = 1, STEP = 0.45;
const PTS = [[0, 0], [-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]];
export class Sight {
  /** seen: the map's own list, filled in here. */
  constructor(plan, seen) {
    this.plan = plan; this.seen = seen; const n = plan.w * plan.h; this.now = new Uint8Array(n); this.lowT = new Uint8Array(n); this.wait = new Float32Array(n); this.low = new Float32Array(n); this.clear = new Float32Array(n);
    this.data = new Uint8Array(n * 4).fill(0); this.tex = new THREE.DataTexture(this.data, plan.w, plan.h, THREE.RGBAFormat, THREE.UnsignedByteType); this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.at = ''; this.first = true; this.busy = true; this.t = 0;
  }
  ray(ax, az, bx, bz) { const { w, grid } = this.plan, d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / STEP); for (let i = 1; i < n; i++) { const v = grid[Math.floor((az + (bz - az) * i / n) / CELL) * w + Math.floor((ax + (bx - ax) * i / n) / CELL)]; if (v === 0 || v === 4) return false; } return true; }
  look(list) {
    const { w, h, grid } = this.plan, N = this.now, S = this.seen, L = this.lowT, open = (x, y) => { if (x < 0 || y < 0 || x >= w || y >= h) return false; const v = grid[y * w + x]; return v !== 0 && v !== 4; }; N.fill(0); L.fill(0); const R = Math.ceil(REACH / CELL);
    for (const p of list) { const cx = Math.floor(p.x / CELL), cy = Math.floor(p.z / CELL);
      for (let y = Math.max(0, cy - R); y <= Math.min(h - 1, cy + R); y++) for (let x = Math.max(0, cx - R); x <= Math.min(w - 1, cx + R); x++) { const k = y * w + x; if (N[k] || !open(x, y)) continue; const mx = (x + 0.5) * CELL, mz = (y + 0.5) * CELL; if ((mx - p.x) ** 2 + (mz - p.z) ** 2 > REACH * REACH) continue; for (const [a, b] of PTS) if (this.ray(p.x, p.z, mx + a, mz + b)) { N[k] = 1; break; } } }
    // a wall is seen with the floor it stands at; and it sinks when the floor behind it (north of it, away from the camera) is in sight
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x; if (open(x, y)) { if (N[k]) S[k] = 1; continue; }
      let s = 0; for (let b = -1; b <= 1 && !s; b++) for (let a = -1; a <= 1; a++) if (open(x + a, y + b) && N[(y + b) * w + x + a]) { s = 1; break; } if (s) { N[k] = 1; S[k] = 1; }
      if (y > 0 && s) { if (N[k - w] && open(x, y - 1)) L[k] = 1; else for (const a of [-1, 1]) if (!open(x, y - 1) && open(x + a, y - 1) && N[k - w + a] && !open(x + a, y)) L[k] = 1; } }
  }
  /** list: everybody on this floor who can see. Returns true when the picture changed. */
  update(dt, list) {
    const { w, h, grid } = this.plan; this.t += dt; const at = list.map((p) => Math.floor(p.x) + ',' + Math.floor(p.z)).join('|') + '|' + (this.cracks || 0); if (at !== this.at && (this.t > 0.08 || this.first)) { this.at = at; this.t = 0; this.look(list); this.busy = true; }
    if (!this.busy) return false; let busy = false; const D = this.data, f = this.first; this.first = false;
    for (let k = 0; k < w * h; k++) {
      const want = this.now[k] ? 1 : this.seen[k] ? 0.5 : 0; let c = this.clear[k]; if (c !== want) { c = f ? want : want > c ? Math.min(want, c + dt * 3.2) : Math.max(want, c - dt * 1.1); this.clear[k] = c; busy = true; }
      if (this.lowT[k]) this.wait[k] = GRACE; else if (this.wait[k] > 0) { this.wait[k] -= dt; busy = true; }
      const lw = this.wait[k] > 0 ? 1 : 0; let l = this.low[k]; if (l !== lw) { l = f ? lw : lw ? Math.min(1, l + dt / SINK) : Math.max(0, l - dt / RISE); this.low[k] = l; busy = true; }
      const e = l * l * (3 - 2 * l) * 255; D[k * 4] = e; D[k * 4 + 1] = c * 255; D[k * 4 + 2] = e; D[k * 4 + 3] = 255;
    }
    // the floor next to a sunken wall carries its number too, so the wall's own face is low right to its edge
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const k = y * w + x; if (grid[k] === 0 || grid[k] === 4) continue; let m = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const v = D[(k + b * w + a) * 4 + 2]; if (v > m) m = v; } D[k * 4] = m; }
    // an arch goes with the wall it stands in, all of it at once
    for (const d of this.plan.doors || []) { const ns = d.dir === 'ns', at = (i) => ((d.y + (ns ? 0 : i)) * w + d.x + (ns ? i : 0)) * 4, m = Math.max(D[at(-1) + 2], D[at(d.w) + 2]); for (let i = 0; i < d.w; i++) D[at(i)] = m; }
    this.busy = busy; this.tex.needsUpdate = true; return true;
  }
  /** Is this spot in sight right now? */
  sees(x, z) { const k = Math.floor(z / CELL) * this.plan.w + Math.floor(x / CELL); return this.now[k] === 1; }
  dispose() { this.tex.dispose(); }
}
