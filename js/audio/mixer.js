// The mixing desk: plays cooked sounds with crowd limits, distance, panning and ducking, and keeps the total under control.
// Works on a live AudioContext or an offline one (the check page plays whole fights offline and measures them).
import { FIGHT } from './sfx-fight.js';
import { WORLD, LOOPS } from './sfx-world.js';
import { REC, RECLOOPS, rawOf } from './rec-fight.js';
import { VOICE } from './rec-monsters.js';
import './rec-world.js';
import { take, dealt, loadSet, hasSet, dropSet, heldBytes } from './samples.js';
import { createSpace } from './space.js';
import { cook } from './kit.js';
export const DEFS = { ...FIGHT, ...WORLD };
/** The settings of the recorded versions: those of the made-in-code sound (or the one it is like), then its own. */
export const RDEFS = {}; for (const n in REC) RDEFS[n] = { n: 3, gap: 0.05, max: 3, jit: 0.05, len: 1, lv: -24, ...(DEFS[n] || DEFS[REC[n].like]), ...REC[n] }; for (const n in RECLOOPS) RDEFS['~' + n] = { len: 4, loop: 0.5, ...LOOPS[n], ...RECLOOPS[n] };
const DULL = /^(hey|ow|die|windup|far|boss|roar|kill_(malgroth|hollowking|blightelder|dread)|stairs|door|portal|shrine|step_heavy|quake|meteor|thunder)(_|$)/; for (const n in RDEFS) if (DULL.test(n)) RDEFS[n].rate = 24000; // nothing up there to keep: a quarter less memory
export const RECNAMES = Object.keys(REC), PARTS = { takes: { take, dealt }, old: (n) => DEFS[n]?.make || LOOPS[n]?.make, raw: rawOf, wet: 1 }, NOPARTS = { ...PARTS, takes: { take: () => null, dealt: () => 0 } };
const OWNROOM = 0.45; // short sounds keep only a little room of their own: the place itself adds the rest (space.js)
export const partsFor = (d, rec) => ({ ...(rec ? PARTS : NOPARTS), wet: d.len > 1.7 || d.loop ? 1 : OWNROOM });
// Other words for the same sound (the move ids from data/classes.js work too)
export const ALIAS = { spears: 'bonewall', gravetide: 'tide', burst: 'corpse', arrowstorm: 'arrowrain', split: 'bow', snare: 'trap', vault: 'leap', starfall: 'meteor', crate: 'barrel', urn: 'pot', storm: 'whirl', frost: 'freeze', venom: 'poison', fire: 'burn', leapland: 'crash', reload: 'click', rot: 'hit_rot', windup: 'windup_bone', hit: 'hit_bone', kill: 'kill_bone', kill_rot: 'kill_flesh', kill_metal: 'kill_bone', kill_wood: 'barrel', kill_stone: 'crack', kill_iron: 'kill_metal', kill_void: 'kill_spirit', hit_iron: 'hit_metal', hit_void: 'hit_spirit', windup_metal: 'windup_iron', windup_spirit: 'windup_void', windup_wood: 'windup_rot', windup_stone: 'windup_iron', ui_click: 'click', ui_no: 'deny', ui_open: 'open', ui_close: 'close', ui_tab: 'click', ui_move: 'click', ui_learn: 'learn', ui_coin: 'coin', ui_equip: 'equip', ui_potion: 'potion', ui_buy: 'buy', ui_anvil: 'anvil', ui_ready: 'learn', ui_wow: 'pickup_rare', ready: 'learn', gold: 'coin', legendary: 'pickup_legendary', drop_rare: 'pickup_rare', victory: 'levelup', zone: 'stairs', stagger: 'swingbreak', warn: 'crack', step_heavy: 'm_slam', cast: 'staff', cinder: 'burn', spit: 'poison', throw: 'bow', roar_malgroth: 'boss_roar_malgroth', roar_hollowking: 'boss_roar_hollowking', roar_blightelder: 'boss_roar_blightelder', roar_dread: 'boss_roar_dread', kill_malgroth: 'boss_die', kill_hollowking: 'boss_die', kill_blightelder: 'boss_die', kill_dread: 'boss_die' };
const QUIETER = { step_heavy: 0.35 }; // the stand-in is far too big for the job
// What each monster is made of. play('hit', {mat}), play('windup', {mat}), play('kill', {mat}) take a material or a monster id.
export const MATERIAL = { walker: 'bone', skitter: 'flesh', ghoul: 'flesh', archer: 'bone', brute: 'flesh', raiser: 'bone', imp: 'flesh', hound: 'flesh', pitguard: 'iron', shade: 'void', wisp: 'void', sentinel: 'iron', husk: 'rot', crawler: 'rot', hulk: 'rot', mimic: 'wood', robber: 'flesh', malgroth: 'flesh', hollowking: 'iron', blightelder: 'rot', dread: 'void' };
// Crowd limits: at most this many voices per group, and at most `per` new ones in 60 ms
const LOW = new Set(['monster', 'voice', 'prop', 'loot', 'step']); // the low life: steps back when something matters
const DRY = new Set(['click', 'open', 'close', 'deny', 'equip', 'buy', 'coin', 'pickup', 'learn', 'toast', 'bounty', 'pickup_legendary', 'pickup_rare', 'levelup', 'victory']); // on the glass, not in the room
const BITE = { sword: 'sword', greataxe: 'greataxe', axe: 'greataxe', scythe: 'scythe', bow: 'arrow', arrow: 'arrow', staff: 'magic', bolt: 'magic', magic: 'magic' };
const HEAVE = new Set(['swing_heavy', 'slam', 'leap', 'whirl', 'quake', 'rush', 'lunge']); // the hero puts his back into these
const GROUP = { bite: { max: 2, per: 1 }, voice: { max: 4, per: 1 }, step: { max: 3, per: 1 }, far: { max: 1, per: 1 }, swing: { max: 4, per: 2 }, hit: { max: 7, per: 3 }, kill: { max: 5, per: 2 }, monster: { max: 4, per: 1 }, wind: { max: 4, per: 1 }, big: { max: 3, per: 1 }, prop: { max: 4, per: 2 }, loot: { max: 3, per: 1 } };
const FULL = 5, GONE = 30; // metres: full loudness up to 5, silent past 30

/** The last stage: a compressor, a soft ceiling and the master volume. Returns {input, out, volume}. */
export function masterChain(ctx) {
  const input = ctx.createGain(), comp = ctx.createDynamicsCompressor(), trim = ctx.createGain(), clip = ctx.createWaveShaper(), volume = ctx.createGain();
  input.gain.value = 1.5; comp.threshold.value = -15; comp.knee.value = 9; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.16; trim.gain.value = 0.95; // trim takes back the boost browsers add after compressing
  const n = 2049, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.24 * Math.tanh((a - 0.7) / 0.24)); } clip.curve = c;
  input.connect(comp); comp.connect(trim); trim.connect(clip); clip.connect(volume); volume.connect(ctx.destination); return { input, volume, comp };
}
export function createMixer(ctx, kitchen, { voices = 26, small = false, room = true } = {}) {
  const chain = masterChain(ctx), sfx = ctx.createGain(), duck = ctx.createGain(), music = ctx.createGain(); sfx.connect(chain.input); const body = ctx.createGain(), low = ctx.createGain(); body.connect(sfx); low.connect(body); const space = room ? createSpace(ctx, sfx, { most: small ? 1.6 : 4 }) : null; space?.set('crypt'); music.connect(duck); duck.connect(chain.input);
  const bank = new Map(), live = [], last = new Map(), recent = {}, warned = new Set(), canPan = !!ctx.createStereoPanner; let lx = 0, lz = 0, shot = null; const stat = { played: 0, held: 0, peak: 0 };
  const isRec = (n) => !!bank.get(n)?.rec, known = (n) => { for (let i = 0; n && i < 4; i++) { if (isRec(n) || DEFS[n]) return n; n = ALIAS[n] || REC[n]?.like; } return undefined; }, defOf = (n) => (isRec(n) ? RDEFS[n] : DEFS[n]);
  const canRec = (n) => !!RDEFS[n] && RDEFS[n].set.every(hasSet), count = (d) => { const n = Math.min(d.n, Math.max(Math.min(d.n, d.len > 2 ? 1 : 3), Math.ceil((small ? 2.4 : 3.4) / d.len))); return small ? Math.max(Math.min(3, n), Math.ceil(n * 0.6)) : n; };
  /** which sound is meant: by monster id first, then its voice, then what it is made of */
  function meant(asked, mat) { if (asked === 'notice') asked = 'hey'; const v = mat && VOICE[mat]; return (mat && (known(asked + '_' + mat) || (v && known(asked + '_' + v[0])) || known(asked + '_' + (MATERIAL[mat] || mat)))) || known(asked); }
  const entry = (name) => { let e = bank.get(name); if (!e) bank.set(name, e = { bufs: [], job: null, prev: -1 }); return e; }, versions = (n) => Array.from({ length: n }, (_, i) => i);
  /** ask for a sound to be made (all its versions at once); asking again only moves it up the queue. With its takes there it is made from them, else in code; when they come later it is made again */
  function want(name, pri) {
    const e = entry(name), rec = canRec(name); if (e.rec || (!rec && !DEFS[name])) return; if (e.job && (e.asRec || !rec || !e.bufs.length)) { e.job.pri = Math.max(e.job.pri, pri); return; }
    e.asRec = rec; const p = kitchen.add(name, pri, () => { const r = e.asRec = canRec(name), d = r ? RDEFS[name] : DEFS[name]; return cook(name, versions(count(d)), d, d.make, partsFor(d, r)).then((b) => ({ b, r })); }); e.job = p.job; p.then((q) => { if (q?.b) { e.bufs = q.b; e.rec = q.r; e.prev = -1; if (q.r) spend(); else if (canRec(name)) want(name, pri); } });
  }
  const need = {}; for (const n in RDEFS) for (const q of RDEFS[n].set) (need[q] ||= []).push(n); function spend() { for (const q in need) if (hasSet(q) && need[q].every(isRec)) dropSet(q); } // all takes used up: free the memory
  const FIRST = ['hit_bone', 'hit_flesh', 'swing_mid', 'swing_light', 'swing_heavy', 'hit_metal', 'kill_bone', 'kill_flesh', 'windup_dry', 'windup_ghoul', 'hurt', 'crit', 'bow', 'dash', 'windup_giant', 'windup_bug', 'weight', 'slam', 'barrel', 'bite_sword', 'bite_greataxe', 'ow_dry', 'die_dry', 'step_stone'];
  /** fetch the recorded takes, set by set, and make every sound again with them */
  async function record(list) { for (const q of list) { if (!(await loadSet(q))) continue; if (dead) return; for (const n in RDEFS) if (canRec(n)) { const i = FIRST.indexOf(n); if (n[0] === '~') warmLoop(n.slice(1), 18, true); else want(n, i >= 0 ? 58 - i : RDEFS[n].warn ? 32 : RDEFS[n].group ? 24 : 16); } } } let dead = false;
  /** make everything quietly in the background, the common ones first */
  function warm() { for (const n of ['charge', 'storm', 'guard']) warmLoop(n, 34); ['click', 'open', 'close', 'swing_mid', 'swing_light', 'swing_heavy', 'bow', 'staff', 'dash', 'hit_bone', 'hit_flesh', 'kill_bone', 'kill_flesh', 'crit', 'hurt', 'coin', 'pickup', 'barrel', 'm_rattle', 'm_growl_small', 'm_shoot', 'm_slam'].forEach((n, i) => want(n, 60 - i)); for (const n in DEFS) want(n, DEFS[n].group ? 14 : 8); }
  function warmLoop(name, pri, again) { const d = LOOPS[name], e = entry('~' + name); if (!e.ready) e.ready = kitchen.add('loop ' + name, pri, () => cook(name, [0], d, d.make)).then((b) => { if (b && !e.rec) e.bufs = b; return b; }); if (again && !e.rec && !e.again) { e.again = true; const R = RDEFS['~' + name]; kitchen.add('loop ' + name, pri, () => cook(name, [0], R, R.make, partsFor(R, true))).then((b) => { if (b) { e.bufs = b; e.rec = true; spend(); } }); } return e; }
  function pick(e) { const n = e.bufs.length; if (n < 2) return e.bufs[0]; let i = Math.floor(Math.random() * (n - 1)); if (i >= e.prev) i++; e.prev = i; return e.bufs[i]; } // never the same one twice in a row
  function drop(v, fade = 0.02) { if (v.gone) return; v.gone = true; const t = ctx.currentTime; try { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, fade / 3); v.src.stop(t + fade * 2); } catch { /* already over */ } }
  function place(o, far = 1) { if (o.x == null || o.z == null) return [1, 0]; const dx = o.x - lx, dz = o.z - lz, d = Math.hypot(dx, dz) / far; if (d >= GONE) return [0, 0]; const u = d <= FULL ? 0 : (d - FULL) / (GONE - FULL); return [Math.pow(1 - u, 2) / (1 + u * 1.2), Math.max(-0.65, Math.min(0.65, dx / 16)) * Math.min(1, d / 2.5)]; }
  function hush(node, to, hold) { const t = ctx.currentTime, g = node.gain; g.cancelScheduledValues(t); g.setTargetAtTime(to, t, 0.03); g.setTargetAtTime(1, t + hold, 0.25); }
  function dip(amt, hold) { const t = ctx.currentTime, g = duck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(1 - amt, t, 0.05); g.setTargetAtTime(1, t + hold, 0.5); }
  function play(asked, o = {}, at) {
    const name = meant(asked, o.mat); if (!name) { if (!warned.has(asked)) { warned.add(asked); console.warn('no sound called', asked); } return false; }
    const d = defOf(name), e = entry(name), now = at ?? ctx.currentTime; if (!e.bufs.length) { want(name, 100); const [near] = place(o, d.far); if (near > 0.2 && !o.late) { const t0 = performance.now(); const go = (n) => { if (e.bufs.length) { if (performance.now() - t0 < 180) play(name, { ...o, late: 1 }); } else if (n) setTimeout(() => go(n - 1), 25); }; if (at == null) setTimeout(() => go(6), 25); } return false; }
    if (now - (last.get(name) ?? -9) < d.gap) { stat.held++; return false; }
    const [near, pan] = place(o, d.far); let vol = near * (o.vol ?? 1) * (name !== asked && QUIETER[asked] || 1); if (vol < 0.03) return false;
    for (let i = live.length - 1; i >= 0; i--) if (live[i].end <= now || live[i].gone) live.splice(i, 1);
    const G = d.group && GROUP[d.group]; let same = 0, mates = 0, oldest = null;
    for (const v of live) { if (v.name === name) { same++; if (!oldest || v.t < oldest.t) oldest = v; } if (G && v.group === d.group) mates++; }
    if (G) { const q = recent[d.group] || (recent[d.group] = []); while (q.length && now - q[0] > 0.06) q.shift(); if (q.length >= G.per || mates >= G.max) { stat.held++; return false; } q.push(now); }
    if (same >= d.max) { if (now - oldest.t < 0.07) { stat.held++; return false; } drop(oldest, 0.04); same--; }
    if (live.length >= voices) { let worst = null; for (const v of live) if (!worst || v.pri < worst.pri || (v.pri === worst.pri && v.vol < worst.vol)) worst = v; if (worst.pri > (d.pri || 0)) return false; drop(worst); }
    const own = o.x == null; vol *= Math.pow(0.82, same) * (d.warn ? 1.12 : 1 + (Math.random() - 0.5) * 0.24) * (d.group === 'monster' ? 1 / (1 + live.length * 0.05) : 1); // each extra copy is a little quieter
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = pick(e); const w = o.w ? Math.max(1, Math.min(5, o.w)) : 0, rate = (o.pitch ?? 1) * (/^(hey|ow|die)_/.test(name) && VOICE[o.mat] ? VOICE[o.mat][1] : 1) * (w ? 1.12 - w * 0.06 : 1) * (o.hit && d.peak ? Math.max(0.72, Math.min(1.5, d.peak / o.hit)) : 1) * (1 + (Math.random() - 0.5) * 2 * d.jit); src.playbackRate.value = rate; g.gain.value = vol; src.connect(g);
    const bus = (d.pri || 0) >= 5 ? sfx : LOW.has(d.group) ? low : body, away = o.x == null ? 0 : Math.hypot(o.x - lx, o.z - lz) / (d.far || 1); let last_ = g;
    if (away > 7) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.4; f.frequency.value = Math.max(d.warn ? 2600 : 1000, 15000 * Math.pow(1 - Math.min(1, (away - 7) / 23), 2.4)); g.connect(f); last_ = f; } // far things are duller
    if (canPan && Math.abs(pan) > 0.04) { const p = ctx.createStereoPanner(); p.pan.value = pan; last_.connect(p); p.connect(bus); } else last_.connect(bus);
    if (space && !DRY.has(name)) { const w = ctx.createGain(); w.gain.value = space.wet * (away > 0.5 ? 0.75 + Math.min(1, away / 14) * 1.1 : 0.7); last_.connect(w); w.connect(space.input); } // and more of what you hear of them is the room
    src.start(now); last.set(name, now); live.push({ name, group: d.group, pri: d.pri || 0, vol, t: now, end: now + src.buffer.duration / rate, src, g }); stat.played++; stat.peak = Math.max(stat.peak, live.length);
    if (own && HEAVE.has(asked) && isRec('effort') && Math.random() < 0.4) play('effort', {}, at); if (own && asked === 'hurt' && isRec('oof') && Math.random() < 0.6) play('oof', {}, at);
    if (d.duck && near > 0.35) dip(d.duck * near, d.hold ?? 0.15); if (d.duck >= 0.6) hush(body, 0.55, Math.min(1.6, d.hold ?? 0.5)); if (d.warn) hush(low, 0.6, 0.45); else if (name === 'crit' || name === 'parry' || d.duck >= 0.6) hush(low, 0.45, 0.4);
    if (name === 'bow' || name === 'staff') { if (o.x == null) shot = [name, now]; }
    if (asked === 'hit') { const by = BITE[o.by] || (shot && now - shot[1] < 1.2 ? BITE[shot[0]] : null); if (by && isRec('bite_' + by)) play('bite_' + by, { x: o.x, z: o.z, vol: o.vol }, at); if (o.crit) play('crit', { x: o.x, z: o.z, vol: o.vol }, at); if (VOICE[o.mat] && Math.random() < 0.4) { const v = 'ow_' + VOICE[o.mat][0]; if (isRec(v)) play(v, { x: o.x, z: o.z, mat: o.mat, vol: o.vol }, at); } }
    if (asked === 'kill' && VOICE[o.mat]) { const v = 'die_' + VOICE[o.mat][0]; if (isRec(v)) play(v, { x: o.x, z: o.z, mat: o.mat, vol: o.vol }, at); }
    if (w >= 3 && (name.startsWith('hit_') || name === 'land')) play('weight', { x: o.x, z: o.z, vol: (o.vol ?? 1) * (w - 1.5) / 3.5 }, at); return true;
  }
  function loop(name, o = {}) {
    const d = LOOPS[name]; if (!d) { if (!warned.has('loop ' + name)) { warned.add('loop ' + name); console.warn('no loop called', name); } return { stop() {}, set() {} }; }
    const g = ctx.createGain(), p = canPan ? ctx.createStereoPanner() : null; let src = null, over = false, vol = o.vol ?? 1; g.gain.value = 0; g.connect(p || sfx); if (p) p.connect(sfx);
    const aim = (q, tc) => { const [n, pan] = place(q, d.far); g.gain.setTargetAtTime(n * vol, ctx.currentTime, tc); if (p) p.pan.setTargetAtTime(pan, ctx.currentTime, 0.08); };
    const e = warmLoop(name, 90);
    e.ready.then((made) => { const b = made && e.bufs[0]; if (over || !b) return; src = ctx.createBufferSource(); src.buffer = b; src.loop = true; src.playbackRate.value = o.pitch ?? 1; src.connect(g); if (d.intro) { src.loopStart = d.intro; src.loopEnd = b.duration; } src.start(ctx.currentTime, d.intro ? 0 : Math.random() * b.duration); aim(o, 0.06); });
    return { set(q) { if (over) return; if (q.vol != null) vol = q.vol; Object.assign(o, q); if (src) aim(o, 0.1); }, stop(fade = 0.18) { if (over) return; over = true; if (src) { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, fade / 3); src.stop(ctx.currentTime + fade * 2.2); src.onended = () => { g.disconnect(); if (p) p.disconnect(); }; } else { g.disconnect(); if (p) p.disconnect(); } } };
  }
  return { chain, sfx, low, body, space, music, duck, play, loop, warm, record, want, meant, isRec, canRec, stat, bank, live, end() { dead = true; }, listener(x, z) { lx = x; lz = z; }, bytes() { let b = 0; for (const e of bank.values()) for (const q of e.bufs) b += q.length * 4; return b + heldBytes(); } };
}
