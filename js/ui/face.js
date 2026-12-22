// The game's own lettering: capitals cut with a broad chisel, straight edges only. Drawn here in code, turned into a real font at start-up
// (so every phone and PC shows the same letters without downloading one) and also used to carve the big title in SVG.
const H = 700, THICK = 118, THIN = 42, NIB = 0.28;
const widthOf = (dx, dy, m) => (THIN + (THICK - THIN) * Math.abs(Math.sin(Math.atan2(dy, dx) - NIB))) * m;
/** Offset a line of points both ways. Returns quads [a,b,c,d, m0,m1] per piece (outer pair, inner pair, centre line). w: number or fn(dx,dy). */
export function strokeQuads(pts, w, closed = false) {
  const n = pts.length, segs = closed ? n : n - 1, L = [];
  for (let i = 0; i < segs; i++) { const a = pts[i], b = pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, ww = (typeof w === 'function' ? w(dx, dy) : w) / 2; L.push({ a, b, ux: dx / l, uy: dy / l, nx: -dy / l * ww, ny: dx / l * ww, ww }); }
  const corner = (p, q, s) => { // where the two offset lines meet
    const x1 = p.b[0] + p.nx * s, y1 = p.b[1] + p.ny * s, x2 = q.a[0] + q.nx * s, y2 = q.a[1] + q.ny * s, det = p.ux * q.uy - p.uy * q.ux;
    if (Math.abs(det) < 0.05) return [(x1 + x2) / 2, (y1 + y2) / 2];
    const t = ((x2 - x1) * q.uy - (y2 - y1) * q.ux) / det, k = Math.max(p.ww, q.ww) * 3.2, tt = Math.max(-k, Math.min(k, t)); return [x1 + p.ux * tt, y1 + p.uy * tt]; };
  return L.map((s, i) => {
    const pr = i > 0 ? L[i - 1] : closed ? L[segs - 1] : null, nx = i < segs - 1 ? L[i + 1] : closed ? L[0] : null;
    const a1 = pr ? corner(pr, s, 1) : [s.a[0] + s.nx, s.a[1] + s.ny], a2 = pr ? corner(pr, s, -1) : [s.a[0] - s.nx, s.a[1] - s.ny];
    const b1 = nx ? corner(s, nx, 1) : [s.b[0] + s.nx, s.b[1] + s.ny], b2 = nx ? corner(s, nx, -1) : [s.b[0] - s.nx, s.b[1] - s.ny];
    return { l: [a1, b1, s.b, s.a], r: [s.a, s.b, b2, a2], full: [a1, b1, b2, a2], ux: s.ux, uy: s.uy }; });
}
// One letter: w = room it takes, s = strokes [points, weight?, closed?], f = foot/head wedges [x, y, up(1: wedge at the foot, -1: at the head), half stem, spread left, spread right],
// t = loose triangles (spurs on the arms).
const st = (x, m) => [[[x, 0], [x, H]], m]; // a stem
const fe = (x, m = 1, l = 58, r = 58) => [[x, 0, 1, 56 * m, l, r], [x, H, -1, 56 * m, l, r]]; // both ends of a stem
const L = {
  A: { w: 650, s: [[[[52, 0], [322, 668], [598, 0]]], [[[140, 214], [510, 214]], 1.1]], f: [[56, 0, 1, 34, 52, 52], [594, 0, 1, 60, 52, 52]] },
  B: { w: 570, s: [st(120), [[[120, 678], [330, 678], [432, 596], [432, 462], [330, 376], [120, 376]], 0.92], [[[320, 376], [488, 288], [488, 108], [370, 22], [120, 22]]]], f: fe(120, 1, 58, 0) },
  C: { w: 590, s: [[[[522, 590], [420, 676], [262, 676], [108, 530], [108, 170], [262, 24], [420, 24], [534, 120]]]], t: [[[500, 700], [548, 700], [540, 500]], [[548, 180], [520, 100], [470, 60]]] },
  D: { w: 640, s: [st(120), [[[120, 678], [372, 678], [540, 516], [540, 184], [372, 22], [120, 22]]]], f: fe(120, 1, 58, 0) },
  E: { w: 530, s: [st(120), [[[120, 678], [450, 678]]], [[[120, 366], [390, 366]]], [[[120, 22], [470, 22]]]], f: fe(120, 1, 58, 0), t: [[[400, 700], [478, 700], [468, 560]], [[345, 366], [404, 436], [404, 296]], [[420, 0], [488, 0], [506, 156]]] },
  F: { w: 500, s: [st(120), [[[120, 678], [440, 678]]], [[[120, 356], [380, 356]]]], f: [[120, 0, 1, 56, 58, 70], [120, H, -1, 56, 58, 0]], t: [[[390, 700], [470, 700], [458, 552]], [[336, 356], [396, 430], [396, 282]]] },
  G: { w: 640, s: [[[[528, 590], [424, 676], [262, 676], [108, 530], [108, 170], [262, 24], [410, 24], [540, 90]]], [[[540, 30], [540, 330]], 0.95]], f: [[540, 330, -1, 54, 62, 48]], t: [[[506, 700], [552, 700], [546, 510]]] },
  H: { w: 680, s: [st(120), st(560), [[[120, 356], [560, 356]]]], f: [...fe(120), ...fe(560)] },
  I: { w: 260, s: [st(130)], f: fe(130) },
  J: { w: 360, s: [[[[230, 700], [230, 96], [120, -60], [40, -60]]]], f: [[230, H, -1, 56, 58, 58]] },
  K: { w: 620, s: [st(120), [[[520, 700], [180, 350]]], [[[258, 416], [566, 0]]]], f: [...fe(120), [526, H, -1, 24, 64, 44], [566, 0, 1, 62, 40, 56]] },
  L: { w: 500, s: [st(120), [[[120, 22], [440, 22]]]], f: [[120, 0, 1, 56, 58, 0], [120, H, -1, 56, 58, 58]], t: [[[386, 0], [462, 0], [482, 172]]] },
  M: { w: 800, s: [[[[92, 0], [126, 690]], 0.5], [[[140, 670], [398, 160], [652, 670]]], [[[660, 690], [702, 0]]]], f: [[92, 0, 1, 30, 58, 58], [702, 0, 1, 58, 52, 52], [128, H, -1, 30, 66, 30], [664, H, -1, 58, 10, 48]] },
  N: { w: 680, s: [[[[118, 0], [118, 690]], 0.5], [[[130, 660], [548, 40]]], [[[560, 10], [560, 700]], 0.5]], f: [[118, 0, 1, 30, 62, 62], [118, H, -1, 30, 72, 40], [560, H, -1, 30, 62, 62]] },
  O: { w: 660, s: [[[[258, 676], [108, 524], [108, 176], [258, 24], [402, 24], [552, 176], [552, 524], [402, 676]], 1, 1]] },
  P: { w: 550, s: [st(120), [[[120, 678], [350, 678], [474, 580], [474, 414], [350, 318], [120, 318]]]], f: [[120, 0, 1, 56, 58, 64], [120, H, -1, 56, 58, 0]] },
  Q: { w: 660, s: [[[[258, 676], [108, 524], [108, 176], [258, 24], [402, 24], [552, 176], [552, 524], [402, 676]], 1, 1], [[[350, 160], [600, -110]], 0.9]] },
  R: { w: 610, s: [st(120), [[[120, 678], [346, 678], [460, 590], [460, 440], [346, 350], [120, 350]]], [[[300, 350], [556, 0]]]], f: [[120, 0, 1, 56, 58, 58], [120, H, -1, 56, 58, 0], [556, 0, 1, 60, 36, 56]] },
  S: { w: 540, s: [[[[440, 594], [356, 676], [214, 676], [108, 590], [108, 476], [214, 392], [340, 330], [448, 236], [448, 110], [340, 24], [194, 24], [92, 110]]]], t: [[[410, 640], [470, 706], [474, 520]], [[60, -6], [124, 62], [60, 186]]] },
  T: { w: 580, s: [st(290), [[[60, 678], [520, 678]]]], f: [[290, 0, 1, 56, 64, 64]], t: [[[34, 700], [110, 700], [44, 540]], [[546, 700], [470, 700], [536, 540]]] },
  U: { w: 660, s: [[[[118, 700], [118, 170], [250, 24], [410, 24], [548, 150]]], [[[548, 700], [548, 60]], 0.62]], f: [[118, H, -1, 56, 58, 58], [548, H, -1, 36, 60, 60]] },
  V: { w: 630, s: [[[[56, 700], [322, 42], [578, 700]]]], f: [[60, H, -1, 58, 50, 50], [574, H, -1, 34, 52, 52]] },
  W: { w: 900, s: [[[[56, 700], [262, 40], [452, 520], [646, 40], [848, 700]]]], f: [[60, H, -1, 58, 50, 50], [844, H, -1, 34, 52, 52]] },
  X: { w: 620, s: [[[[70, 700], [552, 0]]], [[[540, 700], [70, 0]]]], f: [[74, H, -1, 60, 48, 48], [536, H, -1, 34, 52, 52], [548, 0, 1, 60, 48, 48], [74, 0, 1, 34, 52, 52]] },
  Y: { w: 600, s: [[[[60, 700], [302, 340], [302, 0]]], [[[540, 700], [302, 340]]]], f: [[64, H, -1, 60, 48, 48], [536, H, -1, 34, 52, 52], [302, 0, 1, 56, 60, 60]] },
  Z: { w: 560, s: [[[[80, 678], [470, 678], [80, 22], [490, 22]], (dx, dy) => (Math.abs(dy) < 5 ? 46 : 112)]], t: [[[66, 700], [138, 700], [70, 540]], [[504, 0], [430, 0], [506, 164]]] },
  0: { w: 560, s: [[[[214, 676], [96, 540], [96, 160], [214, 24], [346, 24], [464, 160], [464, 540], [346, 676]], 0.92, 1]] },
  1: { w: 370, s: [[[[205, 0], [205, 700]]], [[[205, 690], [80, 590]]]], f: [[205, 0, 1, 56, 70, 70]] },
  2: { w: 530, s: [[[[86, 560], [180, 676], [340, 676], [440, 580], [440, 460], [90, 40]]], [[[80, 24], [470, 24]], 1.15]], t: [[[410, 0], [480, 0], [490, 160]]] },
  3: { w: 520, s: [[[[86, 590], [180, 676], [320, 676], [416, 590], [416, 470], [300, 376]], 0.95], [[[210, 376], [320, 376], [436, 286], [436, 110], [320, 24], [180, 24], [70, 120]]]] },
  4: { w: 570, s: [[[[390, 0], [390, 690], [70, 210], [520, 210]]]], f: [[390, 0, 1, 56, 56, 56]] },
  5: { w: 520, s: [[[[440, 676], [140, 676], [118, 400], [310, 400], [430, 310], [430, 120], [310, 24], [180, 24], [70, 120]]]], t: [[[390, 700], [456, 700], [450, 570]]] },
  6: { w: 540, s: [[[[420, 640], [330, 676], [220, 640], [100, 470], [100, 160], [220, 24], [340, 24], [452, 130], [452, 290], [340, 396], [200, 396], [110, 310]]]] },
  7: { w: 500, s: [[[[70, 676], [440, 676], [190, 0]], (dx, dy) => (Math.abs(dy) < 5 ? 50 : 112)]], t: [[[56, 700], [120, 700], [62, 548]]] },
  8: { w: 540, s: [[[[206, 676], [110, 590], [110, 470], [206, 386], [334, 386], [430, 470], [430, 590], [334, 676]], 0.86, 1], [[[200, 376], [90, 280], [90, 120], [200, 24], [340, 24], [450, 120], [450, 280], [340, 376]], 0.9, 1]] },
  9: { w: 540, s: [[[[120, 60], [210, 24], [320, 60], [440, 230], [440, 540], [320, 676], [200, 676], [88, 570], [88, 410], [200, 304], [340, 304], [430, 390]]]] },
  '.': { w: 210, t: [[[105, 124], [167, 62], [105, 0], [43, 62]]] }, ',': { w: 210, t: [[[105, 124], [167, 62], [70, -120], [80, 30], [43, 62]]] },
  "'": { w: 190, t: [[[50, 710], [140, 710], [96, 480]]] }, '’': { w: 190, t: [[[50, 710], [140, 710], [96, 480]]] }, '-': { w: 320, s: [[[[50, 300], [270, 330]], () => 72]] }, '–': { w: 460, s: [[[[50, 300], [410, 320]], () => 60]] },
  ':': { w: 220, t: [[[110, 124], [172, 62], [110, 0], [48, 62]], [[110, 464], [172, 402], [110, 340], [48, 402]]] }, '!': { w: 230, t: [[[60, 700], [170, 700], [128, 190], [102, 190]], [[115, 124], [177, 62], [115, 0], [53, 62]]] },
  '?': { w: 470, s: [[[[74, 580], [160, 676], [300, 676], [390, 590], [390, 470], [220, 330], [220, 190]]]], t: [[[220, 124], [282, 62], [220, 0], [158, 62]]] }, '+': { w: 460, s: [[[[50, 330], [410, 330]], () => 62], [[[230, 150], [230, 510]], () => 84]] },
  '/': { w: 400, s: [[[[50, -40], [350, 740]], () => 60]] }, '%': { w: 700, s: [[[[90, 0], [600, 700]], () => 56], [[[130, 640], [70, 570], [70, 450], [130, 380], [230, 380], [290, 450], [290, 570], [230, 640]], 0.7, 1], [[[470, 320], [410, 250], [410, 130], [470, 60], [570, 60], [630, 130], [630, 250], [570, 320]], 0.7, 1]] },
  '▲': { w: 640, t: [[[320, 610], [580, 130], [60, 130]]] }, '▼': { w: 640, t: [[[320, 90], [60, 570], [580, 570]]] }, '◀': { w: 600, t: [[[60, 340], [540, 600], [540, 80]]] }, '▶': { w: 600, t: [[[540, 340], [60, 80], [60, 600]]] },
  '&': { w: 660, s: [[[[590, 330], [420, 60], [300, 24], [180, 24], [84, 130], [84, 250], [370, 470], [370, 590], [300, 676], [220, 676], [150, 590], [150, 490], [590, 0]]]] }, '·': { w: 240, t: [[[120, 412], [182, 350], [120, 288], [58, 350]]] },
};
/** Every piece of a letter: {p: points (y up), side: 'l'|'r'|'w'} so the title can light the cut from one side. */
export function pieces(ch, wt = 1) {
  const g = L[ch]; if (!g) return []; const out = [];
  for (const [pts, m = 1, closed] of g.s || []) for (const q of strokeQuads(pts, typeof m === 'function' ? m : (dx, dy) => widthOf(dx, dy, m * wt), !!closed)) out.push({ p: q.full, l: q.l, r: q.r, ux: q.ux, uy: q.uy });
  for (const [x, y, up, hw, a, b] of g.f || []) { const k = 62 * up; out.push({ p: [[x - hw - a, y], [x + hw + b, y], [x + hw, y + k], [x - hw, y + k]], wedge: 1 }); }
  for (const t of g.t || []) out.push({ p: t, wedge: 1 }); return out;
}
export const advance = (ch) => (ch === ' ' ? 250 : (L[ch] || { w: 500 }).w);

// ---- a small TrueType writer
class W { constructor() { this.b = []; } u8(v) { this.b.push(v & 255); return this; } u16(v) { return this.u8(v >> 8).u8(v); } u32(v) { return this.u16(v >>> 16).u16(v & 65535); } str(s) { for (const c of s) this.u8(c.charCodeAt(0)); return this; } pad(n) { while (this.b.length % n) this.b.push(0); return this; } get n() { return this.b.length; } }
function buildFont() {
  const glyphs = [{ adv: 500, c: [] }, { adv: 250, c: [] }], map = [[32, 1]], SC = 0.8;
  const contour = (p, k) => { let a = 0; const q = p.map(([x, y]) => [Math.round(x * k), Math.round(y * k)]); for (let i = 0; i < q.length; i++) { const s = q[i], t = q[(i + 1) % q.length]; a += s[0] * t[1] - t[0] * s[1]; } return a > 0 ? q.reverse() : q; };
  for (const ch of Object.keys(L)) { const c = pieces(ch, 1.04).map((x) => contour(x.p, 1)); map.push([ch.charCodeAt(0), glyphs.length]); glyphs.push({ adv: L[ch].w + 16, c }); // capitals, digits, marks
    if (ch >= 'A' && ch <= 'Z') { map.push([ch.charCodeAt(0) + 32, glyphs.length]); glyphs.push({ adv: Math.round(L[ch].w * SC + 24), c: pieces(ch, 1.13).map((x) => contour(x.p, SC)), lo: 1 }); } } // small letters are small capitals
  map.sort((a, b) => a[0] - b[0]);
  const glyf = new W(), loca = [0]; let mp = 0, mc = 0, x0 = 0, y0 = 0, x1 = 0, y1 = 0;
  for (const g of glyphs) { if (g.c.length) { const pts = g.c.flat(), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), a = Math.min(...xs), b = Math.min(...ys), c = Math.max(...xs), d = Math.max(...ys); g.lsb = a; x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d); mp = Math.max(mp, pts.length); mc = Math.max(mc, g.c.length);
      glyf.u16(g.c.length).u16(a).u16(b).u16(c).u16(d); let e = -1; for (const k of g.c) glyf.u16(e += k.length); glyf.u16(0); pts.forEach((_, i) => glyf.u8(i ? 1 : 0x41)); let px = 0; for (const p of pts) { glyf.u16(p[0] - px); px = p[0]; } px = 0; for (const p of pts) { glyf.u16(p[1] - px); px = p[1]; } glyf.pad(4); }
    loca.push(glyf.n); }
  const n = glyphs.length, T = {}, asc = 860, desc = 230; T.glyf = glyf;
  T.loca = new W(); for (const o of loca) T.loca.u32(o);
  T.hmtx = new W(); for (const g of glyphs) T.hmtx.u16(g.adv).u16(g.lsb || 0);
  T.maxp = new W().u32(0x10000).u16(n).u16(mp).u16(mc).u16(0).u16(0).u16(2).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0);
  T.hhea = new W().u32(0x10000).u16(asc).u16(-desc).u16(0).u16(1000).u16(-200).u16(-200).u16(1100).u16(1).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(n);
  T.head = new W().u32(0x10000).u32(0x10000).u32(0).u32(0x5f0f3cf5).u16(3).u16(1000).u32(0).u32(0).u32(0).u32(0).u16(x0).u16(y0).u16(x1).u16(y1).u16(0).u16(8).u16(2).u16(1).u16(0);
  const segs = []; for (const [c, g] of map) { const l = segs[segs.length - 1]; if (l && c === l.e + 1 && g - c === l.d) l.e = c; else segs.push({ s: c, e: c, d: g - c }); } segs.push({ s: 65535, e: 65535, d: 1 });
  const sc = segs.length, es = Math.floor(Math.log2(sc)), sr = 2 ** es * 2; T.cmap = new W().u16(0).u16(1).u16(3).u16(1).u32(12).u16(4).u16(16 + sc * 8).u16(0).u16(sc * 2).u16(sr).u16(es).u16(sc * 2 - sr);
  for (const s of segs) T.cmap.u16(s.e); T.cmap.u16(0); for (const s of segs) T.cmap.u16(s.s); for (const s of segs) T.cmap.u16(s.d); for (const s of segs) T.cmap.u16(0);
  const fam = 'FoD Chisel', recs = [[1, fam], [2, 'Regular'], [3, fam], [4, fam], [6, 'FoDChisel']]; T.name = new W().u16(0).u16(recs.length).u16(6 + recs.length * 12); let off = 0; for (const [id, s] of recs) { T.name.u16(3).u16(1).u16(0x409).u16(id).u16(s.length * 2).u16(off); off += s.length * 2; } for (const [, s] of recs) for (const c of s) T.name.u16(c.charCodeAt(0));
  T.post = new W().u32(0x30000).u32(0).u16(-100).u16(50).u32(0).u32(0).u32(0).u32(0).u32(0);
  T['OS/2'] = new W().u16(4).u16(500).u16(400).u16(5).u16(0); for (const v of [650, 600, 0, 75, 650, 600, 0, 350, 50, 250, 0]) T['OS/2'].u16(v); for (let i = 0; i < 10; i++) T['OS/2'].u8(0); T['OS/2'].u32(1).u32(0).u32(0).u32(0).str('FOD ').u16(0x40).u16(32).u16(0x2019).u16(asc).u16(-desc).u16(0).u16(asc).u16(desc).u32(1).u32(0).u16(560).u16(700).u16(0).u16(32).u16(1);
  const tags = Object.keys(T).sort(), out = new W(), nt = tags.length, e2 = Math.floor(Math.log2(nt)), s2 = 2 ** e2 * 16; out.u32(0x10000).u16(nt).u16(s2).u16(e2).u16(nt * 16 - s2);
  let pos = 12 + nt * 16; const sum = (b) => { let s = 0; for (let i = 0; i < b.length; i += 4) s = (s + (((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0)) >>> 0; return s; };
  for (const t of tags) { T[t].len = T[t].n; T[t].pad(4); out.str(t).u32(sum(T[t].b)).u32(pos).u32(T[t].len); pos += T[t].n; } const headAt = 12 + nt * 16 + tags.slice(0, tags.indexOf('head')).reduce((a, t) => a + T[t].n, 0);
  for (const t of tags) for (const v of T[t].b) out.b.push(v); const adj = (0xb1b0afba - sum(out.b)) >>> 0; for (let i = 0; i < 4; i++) out.b[headAt + 8 + i] = (adj >>> (24 - i * 8)) & 255;
  return new Uint8Array(out.b).buffer;
}
export async function loadFace() { try { const f = new FontFace('FoD Chisel', buildFont()); await f.load(); document.fonts.add(f); return true; } catch (e) { console.warn('own lettering failed, using the system serif', e); return false; } }

// ---- the title, cut into stone: every stroke is a V-shaped cut, one wall lit by the torch, one in shadow
const pt = (p) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
export function carve(text, x, y, size, o = {}) {
  const k = size / H, tr = o.track || 0, kern = o.kern || {}; let cx = x, lit = '', dim = '', deep = '', edge = '';
  for (let i = 0; i < text.length; i++) { const ch = text[i]; cx += (kern[i] || 0) * k;
    for (const pc of pieces(ch)) { const f = (p) => p.map(([a, b]) => [cx + a * k, y - b * k]); edge += `<polygon points="${pt(f(pc.p))}"/>`;
      if (pc.wedge) { lit += `<polygon points="${pt(f(pc.p))}"/>`; continue; }
      // light falls from the upper left: the wall that faces it is bright
      const nl = [-pc.uy, pc.ux], d = nl[0] * -0.55 + nl[1] * 0.83, A = d > 0 ? pc.r : pc.l, B = d > 0 ? pc.l : pc.r; lit += `<polygon points="${pt(f(A))}"/>`; dim += `<polygon points="${pt(f(B))}"/>`; }
    cx += (advance(ch) + tr) * k; }
  return { w: cx - x - tr * k, edge, lit, dim, deep };
}
