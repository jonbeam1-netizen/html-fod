// Small helpers for the screens: safe text, writing only what changed, and the building blocks every window uses.
import { icon } from './icons.js';
import { pic } from './itempic.js';
import { RARITY } from '../data/items.js';
import { short } from '../core/util.js';
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
export const num = short;
/** Write to the page only when a value really changed. One object per screen: w.text(el, v), w.cls(el, name, on), w.css(el, prop, v), w.html(el, v). */
export function writer() {
  const m = new WeakMap(), g = (e) => { let o = m.get(e); if (!o) m.set(e, (o = {})); return o; };
  return {
    text(e, v) { const o = g(e); if (o.t !== v) { o.t = v; e.textContent = v; } }, html(e, v) { const o = g(e); if (o.h !== v) { o.h = v; e.innerHTML = v; return true; } return false; },
    cls(e, n, on) { const o = g(e), k = '.' + n; on = !!on; if (o[k] !== on) { o[k] = on; e.classList.toggle(n, on); } }, css(e, p, v) { const o = g(e), k = '$' + p; if (o[k] !== v) { o[k] = v; if (p[0] === '-') e.style.setProperty(p, v); else e.style[p] = v; } },
  };
}
/** One square for an item (or an empty one). o: {a: action, k: focus key, slotIcon, sel, price, mark, dim} */
export function slot(it, o = {}) {
  if (!it) return `<${o.a ? 'button' : 'div'} class="slot empty ${o.cls || ''}" ${o.a ? `data-a="${o.a}" data-v="${o.v || ''}"` : ''}>${o.slotIcon ? icon(o.slotIcon) : ''}</${o.a ? 'button' : 'div'}>`;
  return `<button class="slot r${it.rar} ${o.cls || ''}${it.isNew && o.fresh ? ' new' : ''}${o.dim ? ' dim' : ''}" data-a="${o.a || 'item'}" data-v="${esc(o.v ?? it.uid)}" data-tip="${esc(it.uid)}" data-k="${esc(o.k || it.uid)}" aria-label="${esc(it.name)}">${pic(it)}${it.up ? `<i class="up">+${it.up}</i>` : ''}${o.mark ? `<i class="mark ${o.mark}"></i>` : ''}</button>`;
}
export const btn = (label, a, v = '', cls = '', ic = '') => `<button class="btn ${cls}" data-a="${a}" data-v="${esc(v)}" data-k="${a}:${esc(v)}"${/\boff\b/.test(cls) ? ' aria-disabled="true"' : ''}><span>${ic ? icon(ic) : ''}${label}</span></button>`;
export const gold = (n, cls = '') => `<span class="gold ${cls}">${icon('gold')}<b>${num(n)}</b></span>`;
export const pips = (n, max, cls = '') => `<i class="pips ${cls}">${Array.from({ length: max }, (_, i) => `<b class="${i < n ? 'on' : ''}"></b>`).join('')}</i>`;
export const tabs = (list, cur, a = 'tab') => `<nav class="tabs">${list.map(([id, name, badge]) => `<button class="tab${id === cur ? ' on' : ''}" data-a="${a}" data-v="${id}" data-k="${a}:${id}">${name}${badge ? `<em>${badge}</em>` : ''}</button>`).join('')}</nav>`;
export const seg = (key, opts, cur) => `<div class="seg">${opts.map(([v, n]) => `<button class="${String(v) === String(cur) ? 'on' : ''}" data-a="set" data-v="${key}=${v}" data-k="set:${key}=${v}">${n}</button>`).join('')}</div>`;
export const rarColor = (r) => RARITY[r]?.color || '#ddd';
/** A forged bar with a gold stud, under a heading. */
export const rule = (cls = '') => `<div class="rule ${cls}" aria-hidden="true"></div>`;
export function copyText(t) { const old = () => { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; } a.remove(); return ok; };
  return navigator.clipboard?.writeText ? navigator.clipboard.writeText(t).then(() => true, old) : Promise.resolve(old()); }
