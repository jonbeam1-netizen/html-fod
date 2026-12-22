// Every small picture in the screens. They are sculpted and painted by tools/ui-art/icons.py, all on one sheet (assets/ui/icons.webp, places in icon-sheet.js).
import { COLS, ROWS, AT } from './icon-sheet.js';
const at = (name) => AT[name] ?? AT.sack;
/** Text for one picture. It is as big as the letters around it (1em). */
export function icon(name, cls = '') { const i = at(name); return `<s class="ic ${cls}" aria-hidden="true" style="background-position:${+((i % COLS) / (COLS - 1) * 100).toFixed(3)}% ${+(((i / COLS) | 0) / (ROWS - 1) * 100).toFixed(3)}%"></s>`; }
export const elemIcon = (id) => (id === 'storm' ? 'storm_el' : id);
export const itemIcon = (it) => (it.slot === 'weapon' || it.slot === 'offhand' ? it.fam : it.slot);
export const SHEET = new URL('../../assets/ui/icons.webp', import.meta.url).href;
const sheet = new Image(); sheet.src = SHEET;
/** The same picture for the maps and other canvases: middle at x, y. */
export function drawIcon(ctx, name, x, y, size) { if (!sheet.complete || !sheet.naturalWidth) return; const i = at(name), W = sheet.naturalWidth / COLS, H = sheet.naturalHeight / ROWS; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(sheet, (i % COLS) * W, ((i / COLS) | 0) * H, W, H, x - size / 2, y - size / 2, size, size); }
/** A piece of SVG with the picture in it, for the drawings on the Controls page. */
export function svgIcon(name, x, y, size) { const i = at(name); return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="${(i % COLS) * 100} ${((i / COLS) | 0) * 100} 100 100"><image href="${SHEET}" width="${COLS * 100}" height="${ROWS * 100}"/></svg>`; }
export const ICONS = Object.keys(AT);
