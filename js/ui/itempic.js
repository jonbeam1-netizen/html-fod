// Pictures of the actual thing in bags, shops and cards. Screens are built from text, so pic(item) leaves a marked spot
// and the watcher puts the painted canvas in as soon as the spot is on the page (before the next frame is shown).
import { itemPicture } from '../view/gear.js';
import { fillHero } from './heropic.js';
const known = new Map();
export function pic(it, big) {
  const k = [it.uid, it.il, it.rar, it.up || 0, big ? 'b' : ''].join('.'); known.delete(k); known.set(k, it); if (known.size > 500) known.delete(known.keys().next().value);
  return `<span class="ic ipic f-${it.fam || it.slot}" data-p="${k.replace(/"/g, '')}"></span>`;
}
const CROP = new Set(['axe', 'mace', 'spear', 'greataxe', 'maul', 'bow', 'staff', 'scythe']); // long things: in a small square only their best part is shown (sizes in style.css), so they are drawn finer
const fill = (e) => { if (e.firstChild) return; const it = known.get(e.dataset.p); if (it) e.append(itemPicture(it, e.dataset.p.endsWith('b') || CROP.has(it.fam) ? 224 : 96)); };
export function watchPictures(root) {
  new MutationObserver((l) => { for (const m of l) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.dataset?.p) fill(n); else if (n.dataset?.h) fillHero(n); for (const e of n.querySelectorAll('[data-p]')) fill(e); for (const e of n.querySelectorAll('[data-h]')) fillHero(e); } }).observe(root, { childList: true, subtree: true });
}
