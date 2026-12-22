// All the game's sound behind one small object. Everything is first made in code, so the game sounds from the first second; recorded takes (assets/audio, samples.js) are fetched quietly afterwards and take over. No file, no harm. See docs/ENGINE.md, "Audio".
// createAudio() -> { unlock(), play(name,{x,z,vol,pitch}), listener(x,z), music(theme|null), prepare(theme), setVolume('master'|'music'|'sfx',0..1), mute(on), intensity(0..1), loop(name,{x,z,vol}) -> {stop(), set({x,z,vol})} }
// Sounds: the keys of DEFS in mixer.js (recipes in sfx-fight.js and sfx-world.js). Loops: storm, fire, guard, rumble. Music: town crypt hell abyss blight dread boss.
// ?mute=1 in the address: nothing is ever created, not even silently.
import { createKitchen } from './kit.js';
import { createMixer, DEFS } from './mixer.js';
import { createMusic } from './music.js';
import { PLACES } from './space.js';
import { createBed } from './bed.js';
const FLOOR = { town: 'stone', crypt: 'stone', hell: 'dirt', abyss: 'stone', blight: 'wet', dread: 'stone' }, AIRBORNE = { jump: 0.6, leap: 0.7, dash: 0.3, lunge: 0.35, rush: 0.5, blink: 0.3, floored: 1.1, down: 9, revive: 0 };
const nothing = () => { const loop = { stop() {}, set() {} }; return { unlock() {}, floor() {}, play() { return false; }, listener() {}, music() {}, prepare() {}, setVolume() {}, mute() {}, intensity() {}, loop: () => loop, dispose() {}, stats: () => ({ off: true }), names: Object.keys(DEFS) }; };
export function createAudio() {
  const AC = window.AudioContext || window.webkitAudioContext; if (new URLSearchParams(location.search).get('mute') === '1' || !AC || !window.OfflineAudioContext || !window.AudioBuffer) return nothing();
  let floor = null, walked = 0, off = 0, bed = null; let ctx = null, mix = null, mus = null, timer = 0, muted = false, theme = null, early = null, heat = 0, place = null; const vol = { master: 0.8, music: 0.7, sfx: 0.9 }, kitchen = createKitchen(10), loops = new Set(), curve = (v) => Math.pow(v, 1.6); let ear = [0, 0];
  const set = (param, v, tc = 0.03) => param.setTargetAtTime(v, ctx.currentTime, tc);
  function levels(tc) { if (!ctx) return; set(mix.chain.volume.gain, muted || document.hidden ? 0 : curve(vol.master), tc); set(mix.sfx.gain, curve(vol.sfx), tc); set(mix.music.gain, curve(vol.music), tc); }
  function wake() { if (ctx && !document.hidden && !muted && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {}); }
  function unlock() { // must be called from a tap, click or key at least once
    if (!ctx) {
      try { ctx = new AC({ latencyHint: 'interactive' }); } catch { return; } const small = matchMedia('(pointer: coarse)').matches; mix = createMixer(ctx, kitchen, { voices: small ? 18 : 26, small }); mus = createMusic(ctx, mix.music, kitchen, { keep: small ? 1 : 2 }); kitchen.pause = small ? 30 : 10; mix.chain.volume.gain.value = 0; mix.sfx.gain.value = curve(vol.sfx); mix.music.gain.value = curve(vol.music); mix.listener(...ear);
      ctx.onstatechange = () => { if (ctx.state === 'interrupted') setTimeout(wake, 400); }; mix.warm(); bed = createBed(ctx, mix.sfx); setTimeout(fetchAll, 900); if (place) { mix.space.set(place); bed.set(place); } mus.intensity(heat); if (theme) mus.set(theme); if (early) mus.prepare(early); timer = setInterval(() => { if (ctx.state === 'running') { mus.pump(0.8); bed.tick(heat, ear[0], ear[1], (n, o) => mix.isRec(n) && mix.play(n, o)); } }, 220); levels(0.05);
    } wake();
  }
  /** recorded takes, most wanted first: blows, the air of this place, voices, the rest of the world, the band */
  async function fetchAll() { const m = mix, b = mus; await m.record(['fight']); if (m !== mix) return; await bed.start(); await m.record(['voices', 'world']); await b.record(); }
  /** the hero's own feet, from how far the ear has moved */
  function walk(x, z) { const d = Math.hypot(x - ear[0], z - ear[1]); if (!mix || d > 1.2 || ctx.currentTime < off) { walked = 0.7; return; } if (d < 0.004) { walked = Math.min(walked, 0.9); return; } walked += d; if (walked > 1.65) { walked = 0; const n = 'step_' + (floor || FLOOR[place] || 'stone'); if (mix.isRec(n)) mix.play(n, {}); } }
  let nap = 0; const onSeen = () => { if (!ctx) return; clearTimeout(nap); if (document.hidden) { set(mix.chain.volume.gain, 0, 0.01); nap = setTimeout(() => { if (document.hidden) ctx.suspend().catch(() => {}); }, 60); } else { wake(); levels(0.15); } }; // hidden tab or phone call: silence, then sleep
  const poke = () => unlock(), ways = ['pointerdown', 'pointerup', 'touchend', 'keydown']; for (const w of ways) window.addEventListener(w, poke, { passive: true, capture: true }); document.addEventListener('visibilitychange', onSeen); window.addEventListener('pageshow', onSeen); window.addEventListener('focus', wake);
  const ready = () => ctx && ctx.state === 'running' && !muted && !document.hidden;
  return {
    unlock, names: Object.keys(DEFS), play(name, o) { if (!ready()) return false; if (name in AIRBORNE && (!o || o.x == null)) off = ctx.currentTime + AIRBORNE[name]; return mix.play(name, o); }, /** what the hero walks on here: 'stone' | 'dirt' | 'wet' | 'grate', null = as usual for the theme */ floor(kind) { floor = kind || null; }, listener(x, z) { if (ready()) walk(x, z); ear = [x, z]; if (mix) mix.listener(x, z); }, music(name) { theme = name || null; if (PLACES[name]) { place = name; mix?.space.set(name); bed?.set(name); } if (mus) mus.set(theme); }, /** make a theme's notes ahead of time (say 'boss' while the boss floor loads) */ prepare(name) { if (mus) mus.prepare(name); else early = name; }, intensity(v) { heat = v; if (mus) mus.intensity(v); },
    setVolume(kind, v) { if (kind in vol) { vol[kind] = Math.max(0, Math.min(1, +v || 0)); levels(); } }, mute(on) { muted = !!on; if (!ctx) return; levels(0.02); if (muted) setTimeout(() => { if (muted) ctx.suspend().catch(() => {}); }, 120); else wake(); },
    loop(name, o) { if (!mix) return { stop() {}, set() {} }; const l = mix.loop(name, o); loops.add(l); return { set: l.set, stop(f) { loops.delete(l); l.stop(f); } }; },
    stats: () => (mix ? { state: ctx.state, waiting: kitchen.left, cooked: kitchen.stat.cooked, cookMs: Math.round(kitchen.stat.ms), sfxMB: +((mix.bytes() + bed.bytes()) / 1048576).toFixed(1), musicMB: +(mus.bytes() / 1048576).toFixed(1), voices: mix.live.length, notes: mus.stat.live } : { state: 'waiting for a tap', waiting: kitchen.left }),
    /** for the check page */ desk: () => mix,
    dispose() { clearInterval(timer); mix?.end(); for (const l of loops) l.stop(); for (const w of ways) window.removeEventListener(w, poke, { capture: true }); document.removeEventListener('visibilitychange', onSeen); window.removeEventListener('pageshow', onSeen); window.removeEventListener('focus', wake); if (ctx) ctx.close().catch(() => {}); },
  };
}
