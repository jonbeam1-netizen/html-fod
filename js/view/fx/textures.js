// The two small pictures behind all effects, painted here in code when the game starts (nothing is downloaded).
//  noise (256x256, repeats without a seam): R = torn cloudy edges, G = distance to the nearest crack, B = long thin streaks (along x), A = fine grain.
//  runes (1024x64, repeats along x): a row of made-up letters for circles on the floor.
import * as THREE from '../../../lib/three.module.min.js';
const N = 256;
let tex = null, runes = null;
export function noiseTex() {
  if (tex) return tex;
  let s = 1234567; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const grid = (px, py) => { const g = new Float32Array(px * py * 2); for (let i = 0; i < px * py; i++) { const a = rnd() * 6.2832; g[i * 2] = Math.cos(a); g[i * 2 + 1] = Math.sin(a); } return { px, py, g }; };
  const perlin = (G, x, y) => { const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10); const d = (i, j) => { const k = (((Y + j) % G.py + G.py) % G.py * G.px + ((X + i) % G.px + G.px) % G.px) * 2; return G.g[k] * (fx - i) + G.g[k + 1] * (fy - j); }; const a = d(0, 0), b = d(1, 0), c = d(0, 1), e = d(1, 1); return (a + (b - a) * u) * (1 - v) + (c + (e - c) * u) * v; };
  const oct = (px, py, n) => Array.from({ length: n }, (_, i) => grid(px << i, py << i)), fbm = (O, x, y) => { let t = 0, a = 1; for (const G of O) { t += perlin(G, x * G.px, y * G.py) * a; a *= 0.52; } return t; };
  const R = oct(4, 4, 5), W = oct(3, 3, 3), St = oct(2, 14, 3), Gr = oct(24, 24, 3), pts = [], C = 7; for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) pts.push((i + 0.12 + rnd() * 0.76) / C, (j + 0.12 + rnd() * 0.76) / C);
  const out = [new Float32Array(N * N), new Float32Array(N * N), new Float32Array(N * N), new Float32Array(N * N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, k = y * N + x; out[0][k] = fbm(R, u, v); out[2][k] = fbm(St, u, v); out[3][k] = fbm(Gr, u, v);
    const wx = u + fbm(W, u, v) * 0.055 + out[0][k] * 0.02, wy = v + fbm(W, u + 0.37, v + 0.71) * 0.055 + out[2][k] * 0.01; let d1 = 9, d2 = 9, ax = 0, ay = 0, bx = 0, by = 0; const ci = Math.floor(wx * C), cj = Math.floor(wy * C);
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const gi = ci + i, gj = cj + j, p = (((gj % C) + C) % C * C + ((gi % C) + C) % C) * 2, qx = pts[p] + Math.floor(gi / C) - wx, qy = pts[p + 1] + Math.floor(gj / C) - wy, d = qx * qx + qy * qy; if (d < d1) { d2 = d1; bx = ax; by = ay; d1 = d; ax = qx; ay = qy; } else if (d < d2) { d2 = d; bx = qx; by = qy; } }
    const nx = bx - ax, ny = by - ay, l = Math.hypot(nx, ny) || 1; out[1][k] = ((ax + bx) * 0.5 * nx + (ay + by) * 0.5 * ny) / l * C; } // true distance to the border between two plates, in plates
  const data = new Uint8Array(N * N * 4); out.forEach((a, c) => { let lo = 1e9, hi = -1e9; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; } if (c === 1) { lo = 0; hi = 0.5; } else { const m = (lo + hi) / 2, h = (hi - lo) / 2 * 0.72; lo = m - h; hi = m + h; } for (let i = 0; i < a.length; i++) data[i * 4 + c] = Math.max(0, Math.min(255, (a[i] - lo) / (hi - lo) * 255)); });
  tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true; return tex;
}
export function runeTex() {
  if (runes) return runes; const c = document.createElement('canvas'); c.width = 1024; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 64); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'butt'; g.lineJoin = 'miter';
  // each letter: strokes in a 40 x 52 box; q = a hook, d = a dot. Our own letters, they mean nothing.
  const A = [[[6, 4, 6, 40, 20, 52], [6, 20, 30, 10], [20, 30, 34, 40]], [[34, 4, 8, 4, 8, 28, 34, 28], [22, 28, 22, 52], 'd34,44'], [[20, 2, 20, 52], [4, 16, 20, 28, 36, 16], 'd6,40'], [[4, 48, 20, 6, 36, 48], 'd20,38', 'd6,12'], [[8, 4, 8, 48, 34, 48, 34, 24], 'd22,14', 'd21,32'], [[4, 6, 36, 6], [20, 6, 20, 30, 6, 50], [20, 30, 34, 50]], [[34, 6, 10, 26, 34, 50], 'd8,8', 'd8,46', [20, 26, 36, 26]], [[6, 50, 6, 8, 34, 8, 34, 34, 18, 34, 18, 20]], [[20, 4, 36, 26, 20, 50, 4, 26, 20, 4], 'd20,26'], [[6, 4, 6, 50], [34, 4, 34, 28, 6, 40], 'd30,46'], [[4, 12, 20, 4, 36, 12], [20, 4, 20, 52], [8, 40, 32, 40]], [[34, 50, 34, 6, 6, 30, 26, 30], 'd8,48'], [[6, 6, 34, 6, 20, 28, 34, 50, 6, 50], 'd6,28'], [[8, 50, 8, 14, 20, 4, 32, 14, 20, 28, 8, 28], [20, 28, 34, 50]], [[4, 26, 36, 26], [12, 6, 12, 48], [28, 16, 28, 36]], [[20, 52, 20, 24, 4, 6], [20, 24, 36, 6], 'd20,8', 'd6,38']];
  A.forEach((L, i) => { const ox = i * 64 + 12, oy = 5; for (const s of L) { if (typeof s === 'string') { const [x, y] = s.slice(1).split(',').map(Number); g.save(); g.translate(ox + x, oy + y); g.rotate(Math.PI / 4); g.fillRect(-4, -4, 8, 8); g.restore(); continue; } g.lineWidth = 6; g.beginPath(); for (let k = 0; k < s.length; k += 2) k ? g.lineTo(ox + s[k], oy + s[k + 1]) : g.moveTo(ox + s[k], oy + s[k + 1]); g.stroke(); } });
  runes = new THREE.CanvasTexture(c); runes.colorSpace = THREE.NoColorSpace; runes.wrapS = THREE.RepeatWrapping; runes.minFilter = THREE.LinearMipmapLinearFilter; runes.anisotropy = 8; return runes;
}
