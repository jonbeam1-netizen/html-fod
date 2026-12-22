// Start of the game: makes the parts, reads keyboard, mouse and controller, runs the picture loop.
import { createAudio } from './audio/audio.js';
import { World, qualityOf } from './play/world.js';
import { Game } from './game.js';
import { createUI } from './ui/ui.js';
import { actionOf } from './ui/keys.js';
import * as models from './view/heroes.js';
import { preloadModels, setModelQuality } from './view/model.js';
import * as store from './save/save.js';
import { SETTINGS } from './game.js';

const HOLD = new Set(['attack', 'block']), FIGHT = new Set(['attack', 'block', 'dash', 'jump', 'rmb', 'q', 'r', 'f', 'potion', 'interact', 'portal']), WALK = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
async function start() {
  const note = document.getElementById('boot'); const settings = store.loadSettings(SETTINGS); setModelQuality(qualityOf(settings)); await models.animReady; await preloadModels(await fetch('assets/models/index.json').then((r) => r.json()).catch(() => [])).catch((e) => console.warn(e.message));
  const audio = createAudio(), world = new World(document.getElementById('view'), settings), game = new Game({ audio, world }); await world.ready(); world.settings = game.settings; world.audio = audio; const ui = createUI(game); window.game = game; window.world = world; window.ui = ui; audio.music('town');
  game.pauseWish = () => !!ui.window; game.frozen = () => ui.isOpen; note?.remove();
  const inp = game.input, walk = new Set(), held = new Set(); let mu = 0.5, mv = 0.5; const spot = { x: 0, z: 0 };
  const press = (a) => { if (!FIGHT.has(a) || held.has(a)) return; held.add(a); game.press(a); }, release = (a) => { if (held.delete(a)) game.release(a); }, letGo = () => { for (const a of [...held]) release(a); walk.clear(); };
  // keyboard and mouse
  const down = (code, e) => { const a = actionOf(game.settings, code); if (!a) return; if (WALK[a]) walk.add(a); else if (FIGHT.has(a) && !ui.isOpen) press(a); if (a !== 'hero' && a !== 'map') e.preventDefault?.(); }, up = (code) => { const a = actionOf(game.settings, code); if (!a) return; walk.delete(a); release(a); };
  addEventListener('keydown', (e) => { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA/.test(e.target.tagName)) return; if (game.state === 'play') down(e.code, e); }); addEventListener('keyup', (e) => up(e.code)); addEventListener('blur', letGo);
  const view = document.getElementById('view'); addEventListener('mousedown', (e) => { if (ui.mode === 'touch' || game.state !== 'play') return; down('Mouse' + e.button, e); }); addEventListener('mouseup', (e) => { if (e.button > 2) e.preventDefault(); up('Mouse' + e.button); }); addEventListener('auxclick', (e) => { if (e.button > 2) e.preventDefault(); }); addEventListener('contextmenu', (e) => { if (!/INPUT|TEXTAREA/.test(e.target.tagName)) e.preventDefault(); });
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mu = e.clientX / innerWidth; mv = e.clientY / innerHeight; } }, { passive: true, capture: true });
  // controller, while no window is open (menus: js/ui/padnav.js)
  const PAD = { 0: 'attack', 7: 'block', 2: 'dash', 1: 'jump', 3: 'rmb', 5: 'q', 6: 'r', 11: 'f', 4: 'potion', 12: 'interact', 13: 'portal' }, was = {}; let rest = false;
  function pad() {
    if (ui.mode !== 'pad') return; let p = null; for (const q of navigator.getGamepads?.() || []) if (q && q.connected && (!p || q.timestamp > p.timestamp)) p = q; if (!p) { if (held.size || inp.moveX || inp.moveY) { letGo(); for (const i in PAD) was[i] = false; inp.moveX = inp.moveY = 0; inp.aimOn = false; } return; } const dz = (x, y) => { const l = Math.hypot(x, y), d = 0.2; return l < d ? [0, 0] : [x / l * Math.min(1, (l - d) / 0.72), y / l * Math.min(1, (l - d) / 0.72)]; };
    if (ui.isOpen) { inp.moveX = inp.moveY = 0; rest = true; return; } const [x, y] = dz(p.axes[0] || 0, p.axes[1] || 0), [ax, ay] = dz(p.axes[2] || 0, p.axes[3] || 0); inp.moveX = x; inp.moveY = y; inp.aimOn = Math.hypot(ax, ay) > 0.15; if (inp.aimOn) { inp.aimX = ax; inp.aimY = ay; inp.aimD = 4 + Math.hypot(ax, ay) * 6; }
    if (rest) { rest = p.buttons.some((b) => b.pressed); for (const i in PAD) was[i] = !!p.buttons[i]?.pressed; return; } for (const i in PAD) { const now = !!p.buttons[i]?.pressed; if (now && !was[i]) press(PAD[i]); else if (!now && was[i]) release(PAD[i]); was[i] = now; }
  }
  function read() {
    if (inp.mode !== ui.mode) { letGo(); inp.mode = ui.mode; inp.moveX = inp.moveY = 0; inp.aimOn = false; } if (ui.isOpen && held.size) letGo(); if (ui.mode === 'pad') pad();
    else if (ui.mode === 'kb') { let x = 0, y = 0; if (!ui.isOpen) for (const a of walk) { x += WALK[a][0]; y += WALK[a][1]; } inp.moveX = x; inp.moveY = y; if (game.hero && game.state === 'play') { world.ground(mu, mv, spot); inp.aimX = spot.x - game.hero.x; inp.aimY = spot.z - game.hero.z; inp.aimD = Math.hypot(inp.aimX, inp.aimY); inp.aimOn = inp.aimD > 0.25; } } else inp.aimD = 7;
  }
  let last = performance.now(); function frame(now) {
    requestAnimationFrame(frame); let dt = Math.min(0.05, (now - last) / 1000); last = now; if (dt <= 0) return; world.watch(dt); if (world.slowmo > 0) { world.slowmo -= dt; if (game.net.role === 'solo') dt *= 0.35; }
    try { read(); game.update(dt); world.update(game.host?.paused ? 0 : dt, game); } catch (e) { if (frame.err !== e.message) { frame.err = e.message; console.error('frame', e); } } ui.update(dt); if (game.state === 'play') world.draw();
  } requestAnimationFrame(frame);
}
start().catch((e) => { console.error('start', e); const b = document.getElementById('boot'); if (b) b.textContent = 'The game could not start: ' + e.message; });
