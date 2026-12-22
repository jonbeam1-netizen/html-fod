// Which key does what. One table for the fight (js/main.js reads it), the labels on screen and the Controls page. No DOM in here.
// settings.keys = { action: [code, code] }, codes are KeyboardEvent.code or Mouse0 (left) Mouse1 (wheel) Mouse2 (right) Mouse3 Mouse4 (side buttons).
export const DEFAULT_KEYS = { up: ['KeyW', 'ArrowUp'], left: ['KeyA', 'ArrowLeft'], down: ['KeyS', 'ArrowDown'], right: ['KeyD', 'ArrowRight'], attack: ['Mouse0'], block: ['KeyC', 'Mouse3'], dash: ['ShiftLeft'], jump: ['Space'], rmb: ['Mouse2'], q: ['KeyQ'], r: ['KeyR'], f: ['KeyF'], potion: ['Digit1'], interact: ['KeyE'], portal: ['KeyT'], hero: ['KeyI'], moves: ['KeyK'], map: ['KeyM'] };
export const ACTION_NAMES = { up: 'Walk up', left: 'Walk left', down: 'Walk down', right: 'Walk right', attack: 'Attack (hold: heavy)', block: 'Block (hold)', dash: 'Dash', jump: 'Jump', rmb: 'Move 1', q: 'Move 2', r: 'Move 3', f: 'Signature', potion: 'Potion', interact: 'Use, talk, take', portal: 'Portal to town', hero: 'Hero and bag', moves: 'Moves', map: 'Map' };
export const PAD_NAMES = { attack: 'A', block: 'RT', dash: 'X', jump: 'B', rmb: 'Y', q: 'RB', r: 'LT', f: 'R3', potion: 'LB', interact: '▲', portal: '▼', hero: '◀', map: 'Back', pause: 'Start', moves: '' };
/** The keys in use: what the player chose, defaults for the rest. */
export function keysOf(settings) { const k = settings?.keys, out = {}; for (const a in DEFAULT_KEYS) out[a] = Array.isArray(k?.[a]) ? k[a] : DEFAULT_KEYS[a]; return out; }
/** Which action a key or mouse button stands for, or null. */
export function actionOf(settings, code) { const k = keysOf(settings); for (const a in k) if (k[a].includes(code)) return a; return null; }
const NAMES = { Mouse0: 'Left click', Mouse1: 'Wheel', Mouse2: 'Right click', Mouse3: 'Side 1', Mouse4: 'Side 2', Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R Shift', ControlLeft: 'Ctrl', AltLeft: 'Alt', Enter: 'Enter', Tab: 'Tab', CapsLock: 'Caps', Backspace: 'Back', ArrowUp: '▲', ArrowDown: '▼', ArrowLeft: '◀', ArrowRight: '▶', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Backslash: '\\', Comma: ',', Period: '.', Slash: '/', IntlBackslash: '<' };
const SHORT = { Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Mouse3: 'M4', Mouse4: 'M5' };
export const codeName = (c, short) => (!c ? '' : (short && SHORT[c]) || NAMES[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num '));
/** Put a key on an action. Whoever had it before loses it. Returns the new table. */
export function bind(settings, action, code) { const k = keysOf(settings), out = {}; for (const a in k) out[a] = k[a].filter((c) => c !== code); out[action] = [code]; return out; }
/** Keys the browser keeps for itself, or that must keep closing windows. */
export const FORBIDDEN = new Set(['Escape', 'ControlLeft', 'ControlRight', 'MetaLeft', 'MetaRight', 'AltLeft', 'AltRight', 'ContextMenu', 'F5', 'F11', 'F12', 'F1', 'F3', 'F6']);
