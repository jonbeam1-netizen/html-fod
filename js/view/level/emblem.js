// The floor in the middle of a boss arena: rings of big wedge stones with a sign carved right across them. The sign is drawn once
// as a small picture (red = how deep it is cut, green = what fills the cut) and the stone material does the carving.
import * as THREE from '../../../lib/three.module.min.js';
import { LAYERS as L, ringStones } from './bake.js';
import { makeRng } from '../../core/util.js';

export const RADIUS = 6.4;
/** What fills the grooves, the light that breaks through it in places, and how much. It must never look like a warning: old carving first, light second. */
export const FILL = { malgroth: ['#24140f', '#ff4a10', 0.16], hollowking: ['#8a7c64', '#000000', 0], blightelder: ['#39421c', '#86b028', 0.1], dread: ['#3a0a10', '#a81020', 0.22] };
const TAU = Math.PI * 2;
/** Draws in metres, the middle at 0,0. cut(width, filled) sets the chisel. */
function sign(boss, n) {
  const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, n, n); x.translate(n / 2, n / 2); x.scale(n / 2 / RADIUS, n / 2 / RADIUS); x.lineCap = 'round'; x.lineJoin = 'round'; const r = makeRng(5);
  const cut = (w, fill = 1) => { x.lineWidth = w; x.strokeStyle = x.fillStyle = fill ? '#ff0' : '#f00'; }, ring = (R, a = 0, b = TAU) => { x.beginPath(); x.arc(0, 0, R, a, b); x.stroke(); }, line = (...p) => { x.beginPath(); p.forEach(([u, v], i) => (i ? x.lineTo(u, v) : x.moveTo(u, v))); x.stroke(); }, at = (a, R) => [Math.sin(a) * R, -Math.cos(a) * R], spin = (k, f) => { for (let i = 0; i < k; i++) { x.save(); x.rotate(i / k * TAU); f(i); x.restore(); } }, shape = (p, how = 'fill') => { x.beginPath(); for (const q of p) q.length === 2 ? (q === p[0] ? x.moveTo(...q) : x.lineTo(...q)) : q.length === 4 ? x.quadraticCurveTo(...q) : x.bezierCurveTo(...q); x.closePath(); x[how](); };
  const rune = (R, s) => { x.save(); x.translate(0, -R); const p = Array.from({ length: 4 }, () => [r.range(-0.6, 0.6) * s, r.range(-1, 1) * s]); line([p[0][0], -s], p[1], [p[2][0], s]); if (r.chance(0.7)) line([-0.55 * s, p[3][1] * 0.5], [0.55 * s, p[2][1] * 0.5]); if (r.chance(0.4)) { x.beginPath(); x.arc(p[3][0] * 0.4, 0, 0.3 * s, 0, TAU); x.stroke(); } x.restore(); };
  if (boss === 'malgroth') { // horned skull in a wheel of flame
    cut(0.1); ring(5.75); ring(4.75); cut(0.075); spin(18, () => rune(5.25, 0.27)); cut(0.09); spin(12, (i) => { const h = i % 2 ? 1.0 : 1.5; shape([[-0.42, -3.05], [-0.62, -3.05 - h * 0.45, -0.05, -3.05 - h * 0.6, 0.1, -3.05 - h], [0.62, -3.05 - h * 0.6, 0.3, -3.05 - h * 0.2, 0.42, -3.05]], 'stroke'); }); ring(2.95); cut(0.13);
    for (const s of [-1, 1]) { x.save(); x.scale(s, 1); x.beginPath(); x.moveTo(0.62, -0.75); x.bezierCurveTo(1.5, -0.8, 2.25, -1.3, 1.75, -2.35); x.bezierCurveTo(1.75, -1.65, 1.2, -1.35, 0.5, -1.25); x.stroke(); x.beginPath(); x.moveTo(0, -1.35); x.bezierCurveTo(0.95, -1.35, 1.1, -0.6, 0.95, 0.1); x.bezierCurveTo(0.95, 0.5, 0.6, 0.6, 0.55, 1.0); x.lineTo(0.42, 1.75); x.lineTo(0, 1.9); x.stroke(); shape([[0.2, -0.05], [0.75, -0.3], [0.7, 0.3, 0.25, 0.35]]); x.restore(); } shape([[0, 0.45], [-0.17, 0.85], [0.17, 0.85]]); cut(0.07); for (let i = -2; i <= 2; i++) line([i * 0.17, 1.2], [i * 0.15, 1.7]);
  } else if (boss === 'hollowking') { // an empty crown in a broken sun
    cut(0.09); spin(40, (i) => { if (i % 5) { x.beginPath(); x.arc(0, -5.57, 0.085, 0, TAU); x.fill(); } }); ring(5.8, 0.25, 2.5); ring(5.8, 2.75, 5.0); ring(5.8, 5.2, 6.1); cut(0.06, 0); ring(5.35); cut(0.09); spin(24, (i) => { if (i % 7 !== 3) line([0, -(i % 2 ? 4.0 : 3.7)], [0, -(i % 2 ? 4.7 : 5.2)]); }); ring(3.45); cut(0.06, 0); ring(3.15); cut(0.1); for (const q of [-1, 1]) { x.save(); x.scale(q, 1); x.beginPath(); x.moveTo(0, 1.15); x.quadraticCurveTo(1.1, 1.1, 1.85, 0.85); x.lineTo(2.3, -0.95); x.quadraticCurveTo(1.75, -0.7, 1.5, 0.0); x.quadraticCurveTo(1.35, -0.9, 0.95, -1.55); x.quadraticCurveTo(0.6, -0.9, 0.6, -0.15); x.quadraticCurveTo(0.35, -1.2, 0, -2.2); x.stroke(); x.beginPath(); x.moveTo(0, 0.62); x.quadraticCurveTo(1.1, 0.58, 1.95, 0.35); x.stroke(); shape([[1.0, 0.72], [1.14, 0.86], [1.0, 1.0], [0.86, 0.86]]); x.beginPath(); x.arc(2.36, -1.15, 0.13, 0, TAU); x.fill(); x.beginPath(); x.arc(0.95, -1.78, 0.13, 0, TAU); x.fill(); x.restore(); } shape([[0, 0.66], [0.2, 0.88], [0, 1.1], [-0.2, 0.88]]); x.beginPath(); x.arc(0, -2.42, 0.16, 0, TAU); x.fill(); cut(0.05, 0); ring(2.9); cut(0.07, 0); line([-1.7, 1.75], [-0.5, 1.95], [0.4, 1.7], [1.7, 2.0]);
  } else if (boss === 'blightelder') { // roots creeping out of an old circle
    cut(0.07, 0); ring(5.7); ring(5.1); ring(2.2); const grow = (a, R, w, turn, n) => { let u = at(a, R); x.beginPath(); x.moveTo(...u); const s = []; for (let i = 0; i < n; i++) { a += (turn + r.range(-0.22, 0.22)) / (0.8 + R * 0.9); R += r.range(0.3, 0.55); u = at(a, R); x.lineTo(...u); s.push([a, R]); if (R > 5.9) break; } x.lineWidth = w; x.stroke(); if (w > 0.07) for (const [b, q] of s) if (r.chance(0.24)) grow(b, q, w * 0.55, -turn * 2 + r.range(-0.3, 0.3), 5); if (r.chance(0.8)) { x.beginPath(); x.arc(u[0], u[1], w * 1.15, 0, TAU); x.fill(); } };
    cut(0.17); for (let i = 0; i < 7; i++) grow(i / 7 * TAU, 0.95, 0.17, 0.3, 13); cut(0.12); ring(0.95); x.beginPath(); for (let a = 0; a < 11; a += 0.1) x.lineTo(...at(a, 0.08 + a * 0.072)); x.stroke();
  } else { // the Dread: an open eye, a door at each wind
    cut(0.1); ring(5.8); cut(0.06, 0); ring(5.5); cut(0.075); spin(32, (i) => { if (i % 8) rune(5.02, 0.24); }); cut(0.1); ring(4.5); spin(8, (i) => { const k = i % 2 ? 3.5 : 4.4; shape([[-0.42, -2.55], [0, -k], [0.42, -2.55]], 'stroke'); }); spin(4, () => { shape([[-0.26, -4.65], [-0.26, -5.2], [0, -5.62, 0.26, -5.2], [0.26, -4.65]]); }); ring(2.5); cut(0.13); x.beginPath(); x.moveTo(-2.1, 0); x.quadraticCurveTo(0, -1.9, 2.1, 0); x.quadraticCurveTo(0, 1.9, -2.1, 0); x.stroke(); ring(0.78); shape([[0, -0.72], [0.2, 0], [0, 0.72], [-0.2, 0]]); cut(0.07); for (let i = -3; i <= 3; i++) if (i) line([i * 0.42, -1.18 + Math.abs(i) * 0.1], [i * 0.52, -1.62 + Math.abs(i) * 0.08]);
  }
  return c;
}
/** One soft pass so the grooves get sloping sides. */
export function emblemTexture(boss, quality) { const n = quality > 0 ? 1024 : 512, a = sign(boss, n), c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'); x.filter = `blur(${n / 512}px)`; x.drawImage(a, 0, 0); const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 4; return t; }

/** The rings of stone, in their own bucket. */
export function layArena(b, c, cx, cz, seed, calm = false) {
  const r = makeRng(seed + 77), R = [0, 1.02, 2.5, 4.62, 5.92, 6.42], N = [1, 6, 10, 16, 26];
  for (let k = 0; k < 5; k++) ringStones(b, r, R[k], R[k + 1], N[k], k === 4 ? 0.02 : k === 0 ? 0.012 : 0, () => b.paint(k === 4 ? c.trim : k % 2 ? c.floor2 : c.floor, r.range(0.86, 1.08), 0, k === 4 ? L.trim : L.floor, 0.6).moss(calm ? (k === 4 ? 0.3 : 0) : 0.12), cx, cz);
}
