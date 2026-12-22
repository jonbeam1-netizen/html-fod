// Pause menu, the settings (also used on the title) and the one-page "How to play".
import { esc, btn, seg } from './dom.js';
import { CLASSES } from '../data/classes.js';
import { portrait } from './portraits.js';
import { icon, svgIcon } from './icons.js';
import { keysOf, codeName, PAD_NAMES, ACTION_NAMES } from './keys.js';
const slider = (ui, key, name, def) => { const v = ui.game.settings?.[key] ?? def; return `<label class="set"><span>${name}</span><input type="range" min="0" max="1" step="0.05" value="${v}" style="--v:${v}" data-set="${key}" data-k="sl:${key}"><output>${Math.round(v * 100)}</output></label>`; };
const row = (ui, key, name, opts, def) => `<div class="set"><span>${name}</span>${seg(key, opts, ui.game.settings?.[key] ?? def)}</div>`;
export const canFull = () => !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
export function settingsHtml(ui) {
  return `<div class="settings scroll">${slider(ui, 'master', 'Volume', 0.8)}${slider(ui, 'music', 'Music', 0.6)}${slider(ui, 'sfx', 'Sound effects', 0.9)}
${row(ui, 'holdSwing', 'Hold attack', [[false, 'Charge a heavy hit'], [true, 'Keep attacking']], false)}
${row(ui, 'quality', 'Graphics', [['auto', 'Auto'], ['low', 'Low'], ['mid', 'Mid'], ['high', 'High']], 'auto')}
${row(ui, 'autopick', 'Pick up loot', [[0, 'All'], [1, 'Magic and up'], [2, 'Rare and up'], [3, 'Legendary'], [4, 'By hand']], 0)}
${row(ui, 'shake', 'Camera shake', [[0, 'Off'], [0.5, 'Less'], [1, 'Full']], 1)}${row(ui, 'buzz', 'Vibration', [[true, 'On'], [false, 'Off']], true)}${row(ui, 'numbers', 'Damage numbers', [[true, 'On'], [false, 'Off']], true)}${row(ui, 'tips', 'Tips', [[false, 'Off'], [true, 'On']], false)}
${row(ui, 'touchSize', 'Touch buttons', [[0.88, 'Small'], [1, 'Normal'], [1.1, 'Large']], 1)}${canFull() ? `<div class="set"><span>Full screen</span>${btn(document.fullscreenElement ? 'Leave' : 'Turn on', 'full')}</div>` : ''}</div>`;
}
// ---- How to play: pictures first, a few words under each
const key = (k, c = '') => `<kbd class="${c}">${k}</kbd>`;
const mouse = (b) => icon(b === 'l' ? 'mousel' : 'mouser', 'mouse');
const thumb = (n, on) => `<span class="disc ${on || ''}">${icon(n)}</span>`;
export function howHtml(ui, which) {
  const w = which || ui.mode, P = (k) => key(PAD_NAMES[k], 'pad'), S = keysOf(ui.game.settings), K = (k) => { const c = S[k]?.[0]; return c === 'Mouse0' ? mouse('l') : c === 'Mouse2' ? mouse('r') : key(codeName(c, true)); }, one = (k, n, red) => (w === 'pad' ? P(k) : w === 'touch' ? thumb(n, red) : K(k));
  const T = [[w === 'pad' ? key('L', 'pad') : w === 'touch' ? '<span class="disc nub"><i></i></span>' : `<span class="wasd">${key(codeName(S.up[0]))}<br>${['left', 'down', 'right'].map((k) => key(codeName(S[k][0]))).join('')}</span>`, 'Walk', w === 'touch' ? 'Left thumb, anywhere' : w === 'pad' ? 'Right stick aims' : 'The mouse aims'],
    [one('attack', 'sword', 'red'), 'Attack', ui.game.settings?.holdSwing ? 'Hold to keep attacking' : 'Hold and let go: heavy hit'], [w === 'touch' ? thumb('whirl') + thumb('rage') : ['rmb', 'q', 'r'].map((k) => one(k)).join(''), 'Moves', w === 'touch' ? 'Drag to aim. Costs mana' : 'They cost mana'], [one('f', 'bladerain'), 'Signature', 'Strongest move, slow to recharge'],
    [one('dash', 'dash2'), 'Dash', 'You cannot be hit'], [one('jump', 'jump'), 'Jump', 'Over pits and shockwaves'], [one('block', 'shield'), 'Block', 'Hold. Needs a shield'], [one('potion', 'potion'), 'Potion', 'Heals you']];
  return `<div class="how">${inputs(w, 'how')}<div class="tiles">${T.map(([p, n, t]) => `<div class="tile"><div class="pic">${p}</div><h4>${n}</h4><small>${t}</small></div>`).join('')}</div>
<ul class="rules"><li>${icon('shield')}<span>Monsters raise their weapon before they hit. Get away or block.</span></li><li>${icon('portal')}<span>A portal takes you to town, and back to the same spot.</span></li><li>${icon('skull')}<span>If you die, a friend can revive you. Alone, you leave some gold behind.</span></li></ul></div>`;
}
const inputs = (w, a) => `<nav class="subtabs">${[['kb', 'Keyboard'], ['pad', 'Controller'], ['touch', 'Phone']].map(([k, n]) => `<button class="${k === w ? 'on' : ''}" data-a="${a}" data-v="${k}" data-k="${a}:${k}">${n}</button>`).join('')}</nav>`;
// ---- Controls: change any key; pictures of the controller and the phone
const ORDER = ['up', 'attack', 'interact', 'left', 'block', 'potion', 'down', 'dash', 'portal', 'right', 'jump', 'hero', 'rmb', 'q', 'moves', 'f', 'r', 'map'];
const ART = (n) => new URL(`../../assets/ui/${n}.webp`, import.meta.url).href; // painted by tools/ui-art/pieces.py (devices)
function padPic() { // every line goes from a button to its word
  const L = (x, y, tx, ty, t, right) => `<path d="M${x} ${y}L${tx} ${ty}H${tx + (right ? 12 : -12)}" class="ln"/><circle cx="${x}" cy="${y}" r="3.2" class="dot"/><text x="${tx + (right ? 18 : -18)}" y="${ty + 6}" text-anchor="${right ? 'start' : 'end'}">${t}</text>`, B = (x, y, t) => `<text x="${x}" y="${y + 6}" text-anchor="middle" class="bt">${t}</text>`;
  return `<svg class="ctlpic" viewBox="20 8 720 336"><image href="${ART('pad')}" x="160" y="36" width="440" height="270"/>${B(498, 166, 'A')}${B(526, 140, 'B')}${B(470, 140, 'X')}${B(498, 114, 'Y')}
${L(250, 140, 172, 140, 'Walk')}${L(262, 58, 196, 32, 'Move 3')}${L(252, 84, 174, 84, 'Potion')}<path d="M330 214V324H316M470 154V250M430 212V324H444" class="ln"/><g class="dot"><circle cx="330" cy="214" r="3.2"/><circle cx="430" cy="212" r="3.2"/><circle cx="470" cy="154" r="3.2"/></g><text x="308" y="330" text-anchor="end">▲ use  ▼ portal  ◀ bag</text><text x="470" y="268" text-anchor="middle">Dash</text><text x="452" y="330">Aim. Press: signature</text>${L(360, 121, 334, 26, 'Map')}${L(400, 121, 424, 26, 'Menu', 1)}${L(498, 58, 562, 30, 'Block (hold)', 1)}${L(508, 84, 586, 66, 'Move 2', 1)}${L(510, 110, 596, 102, 'Move 1', 1)}${L(540, 140, 604, 140, 'Jump', 1)}${L(511, 170, 610, 180, 'Attack', 1)}</svg>`;
}
function phonePic(ui) {
  const T = [[6.2, 6, 3.8, 'sword', 'strike'], [13.4, 4.4, 2.4, 'dash2'], [12.3, 10, 2.3, 'jump'], [8.2, 13.2, 2.3, 'shield'], [18.5, 7.6, 2.35, CLASSES_ICON(ui, 'rmb')], [16.3, 13.3, 2.35, CLASSES_ICON(ui, 'q')], [12, 17.1, 2.35, CLASSES_ICON(ui, 'r')], [6.2, 18.7, 2.6, CLASSES_ICON(ui, 'f'), 'sig'], [18.7, 2.6, 1.9, 'potion']], X = (x) => 638 - x * 9.4, Y = (y) => 300 - y * 9.4, im = (n, x, y, r) => `<image href="${ART(n)}" x="${x - r}" y="${y - r}" width="${r * 2}" height="${r * 2}"/>`;
  return `<svg class="ctlpic phone" viewBox="76 0 608 330"><image href="${ART('phone')}" x="84" y="6" width="592" height="318"/>${im('thumb', 214, 178, 48)}${im('grip', 230, 162, 21)}<text x="214" y="254" text-anchor="middle">Walk: put your thumb</text><text x="214" y="276" text-anchor="middle">anywhere on this side</text>${T.map(([x, y, r, ic, f]) => im(f || 'thumb', X(x), Y(y), r * 9.9) + svgIcon(ic, X(x) - r * 6.4, Y(y) - r * 6.4, r * 12.8)).join('')}
<text x="380" y="58" text-anchor="middle">Drag from a button to aim</text><text x="380" y="82" text-anchor="middle">Hold the sword button for a heavy hit</text></svg>`;
}
const CLASSES_ICON = (ui, k) => CLASSES[ui.game.save?.cls || 'knight'].moves[k].icon;
export function controlsHtml(ui, which) {
  const w = which || ui.mode, S = keysOf(ui.game.settings); return `<div class="ctl">${inputs(w, 'ctl')}${w === 'pad' ? padPic() : w === 'touch' ? phonePic(ui) : `<div class="binds scroll">${ORDER.map((a) => `<div class="bind"><span>${ACTION_NAMES[a]}</span><button class="${ui.catching === a ? 'wait' : S[a].length ? '' : 'none'}" data-a="bind" data-v="${a}" data-k="bind:${a}">${ui.catching === a ? 'Press a key' : S[a].length ? S[a].slice(0, 2).map((c) => esc(codeName(c))).join(' <i>or</i> ') : 'Not set'}</button></div>`).join('')}</div><div class="bfoot"><p class="hint">Click a key, then press the new one.</p>${btn('Reset all keys', 'keysback')}</div>`}</div>`; }
/** Four letters, each on its own plate. */
export const codeTiles = (c) => `<b class="code">${[0, 1, 2, 3].map((i) => `<i>${esc((c || '')[i] || '')}</i>`).join('')}</b>`;
/** The code of the running game, big, with ways to send it. */
export function codeHtml(ui) {
  const n = ui.game.net || {}; if (n.role === 'guest') return `<div class="codebox"><small>You are in a friend's game</small>${codeTiles(n.code || '')}</div>`;
  if (!n.code) return `<div class="codebox"><p>Up to three friends can join you, any time.</p>${btn('Open my game', 'openhost', '', 'go', 'friend')}</div>`;
  return `<div class="codebox"><small>Friends type this code</small>${codeTiles(n.code)}<div class="row">${btn('Copy code', 'copycode')}${btn('Copy link', 'copylink')}</div></div>`; }
export const joinLink = (code) => location.origin + location.pathname + '?join=' + code;
export const pauseWin = {
  html(ui, st) {
    const p = st.pg || 'set', n = ui.game.net || {}, item = (k, name, ic) => `<button class="pm ${p === k ? 'on' : ''}" data-a="pg" data-v="${k}" data-k="pg:${k}">${icon(ic)}${name}</button>`;
    const right = p === 'set' ? settingsHtml(ui) : p === 'ctl' ? controlsHtml(ui, st.ctl) : p === 'how' ? howHtml(ui, st.how) : `${codeHtml(ui)}<div class="plist">${(ui.game.party || []).map((q) => `<div><i>${portrait(q.cls)}</i><span><b>${esc(q.name)}</b><small>${q.me ? 'You' : esc(q.areaName || '')}</small></span></div>`).join('')}</div>`;
    return `<div class="cols pause"><section class="left"><button class="pm go" data-a="close" data-k="resume">${icon('right')}Back to the game</button>${item('set', 'Settings', 'menu')}${item('ctl', 'Controls', 'hand')}${item('co', 'Play with friends', 'friend')}${item('how', 'How to play', 'book')}<button class="pm" data-a="leave" data-k="leave">${icon('exit')}${n.role === 'guest' ? 'Leave this game' : 'Save and leave'}</button><p class="ver">Version ${esc(ui.game.version || '')}</p></section><section class="right">${right}</section></div>`; },
  act: { pg(ui, v, st) { st.pg = v; ui.sound('tab'); }, how(ui, v, st) { st.how = v; }, ctl(ui, v, st) { st.ctl = v; }, leave(ui) { const n = ui.game.net || {}, fr = (ui.game.party || []).length - 1; ui.ask(n.role === 'guest' ? 'Leave this game?' : 'Leave to the title?', 'Leave', () => { ui.shut(); ui.do(n.role === 'guest' ? 'leave' : 'toTitle'); }, { sub: n.role === 'host' && fr > 0 ? 'The game ends for your friends too. Your hero is saved.' : 'Your hero is saved.' }); }, ...codeActs() },
};
export function codeActs() { return { openhost(ui) { ui.do('host'); }, copycode(ui) { ui.copy(ui.game.net.code, 'Code copied'); }, copylink(ui) { const url = joinLink(ui.game.net.code); if (navigator.share && ui.mode === 'touch') navigator.share({ title: 'Fear of Dungeons', text: 'Join my game: ' + ui.game.net.code, url }).catch(() => {}); else ui.copy(url, 'Link copied'); } }; }
