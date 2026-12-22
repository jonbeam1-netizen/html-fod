// The walkable grid of a floor and the questions everybody asks it. No three.js.
// Cell values: 0 solid (wall/nothing), 1 floor, 2 pit/lava/void (no walking, shots pass), 3 pillar (blocks all), 4 cracked wall (blocks all until broken).
export const CELL = 2;
export const G = { SOLID: 0, FLOOR: 1, PIT: 2, PILLAR: 3, CRACK: 4 };
export const cellOf = (plan, x, z) => { const cx = Math.floor(x / CELL), cy = Math.floor(z / CELL); return cx < 0 || cy < 0 || cx >= plan.w || cy >= plan.h ? 0 : plan.grid[cy * plan.w + cx]; };
export const walkable = (plan, x, z) => cellOf(plan, x, z) === 1;
export const seeThrough = (v) => v === 1 || v === 2;
/** Push a circle out of blocked cells. Returns the corrected spot in out {x,z,hit}. shots=true lets pits through. */
export function collide(plan, x, z, r, out, shots = false) {
  out.hit = false;
  for (let pass = 0; pass < 2; pass++) {
    const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL), y0 = Math.floor((z - r) / CELL), y1 = Math.floor((z + r) / CELL);
    let bestD = 0, bx = 0, bz = 0;
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      const v = cx < 0 || cy < 0 || cx >= plan.w || cy >= plan.h ? 0 : plan.grid[cy * plan.w + cx];
      if (v === 1 || (shots && v === 2)) continue;
      const lx = cx * CELL, lz = cy * CELL, hx = lx + CELL, hz = lz + CELL;
      const nx = x < lx ? lx : x > hx ? hx : x, nz = z < lz ? lz : z > hz ? hz : z;
      let dx = x - nx, dz = z - nz; const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      out.hit = true;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), p = r - d; if (p > bestD) { bestD = p; bx = dx / d * p; bz = dz / d * p; } }
      else { // centre inside the block: leave by the nearest side
        const a = x - lx, b = hx - x, c = z - lz, e = hz - z, m = Math.min(a, b, c, e), p = m + r;
        if (p > bestD) { bestD = p; bx = m === a ? -p : m === b ? p : 0; bz = m === a || m === b ? 0 : m === c ? -p : p; }
      }
    }
    if (!bestD) break;
    x += bx; z += bz;
  }
  out.x = x; out.z = z; return out;
}
/** Move a circle by (dx,dz) in small steps so nothing tunnels through a wall. */
export function moveCircle(plan, x, z, dx, dz, r, out) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.35)); let hit = false;
  for (let i = 0; i < n; i++) { collide(plan, x + dx / n, z + dz / n, r, out); x = out.x; z = out.z; hit = hit || out.hit; }
  out.hit = hit; return out;
}
/** Clear line for shots and sight. */
export function lineClear(plan, ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.5);
  for (let i = 1; i < n; i++) if (!seeThrough(cellOf(plan, ax + (bx - ax) * i / n, az + (bz - az) * i / n))) return false;
  return true;
}
/** Steps to walk to (x,z) from every cell within max steps. Reuses buf (Uint16Array w*h). 65535 = can't reach. */
export function flowField(plan, x, z, max, buf) {
  const { w, h, grid } = plan; if (!buf || buf.length !== w * h) buf = new Uint16Array(w * h); buf.fill(65535);
  const cx = Math.floor(x / CELL), cy = Math.floor(z / CELL); if (cx < 0 || cy < 0 || cx >= w || cy >= h) return buf;
  const q = [cy * w + cx]; buf[q[0]] = 0;
  for (let i = 0; i < q.length; i++) { const c = q[i], d = buf[c] + 1; if (d > max) continue; const x0 = c % w;
    if (x0 > 0 && grid[c - 1] === 1 && buf[c - 1] === 65535) { buf[c - 1] = d; q.push(c - 1); }
    if (x0 < w - 1 && grid[c + 1] === 1 && buf[c + 1] === 65535) { buf[c + 1] = d; q.push(c + 1); }
    if (c >= w && grid[c - w] === 1 && buf[c - w] === 65535) { buf[c - w] = d; q.push(c - w); }
    if (c < w * (h - 1) && grid[c + w] === 1 && buf[c + w] === 65535) { buf[c + w] = d; q.push(c + w); } }
  return buf;
}
