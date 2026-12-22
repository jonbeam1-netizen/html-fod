// Saving in the browser. Every hero is kept twice (A and B, written in turn), each copy with a counter and a checksum: whatever goes wrong while
// writing, the other copy is still good. Nothing here ever throws at the game: writing gives {ok:true} or {ok:false, code, error: words for the player}.
//   fodweb.hero.<id>.a / .b    heroes         fodweb.stash.a / .b   shared stash       fodweb.settings.a / .b   settings
//   fodweb.open.<id>           "this hero is being played in tab X", renewed every 2 s while it is
// One copy looks like:  FOD1|counter|checksum|{...}
import { newHeroSave, fixHero, fixItems, goodId, SAVE_V } from './hero.js';
export { newHeroSave, fixHero, SAVE_V };
export const STASH_MAX = 60;

const SAY = {
  quota: 'The browser has no room left to save. Make a backup, then clear some space (other sites, or old heroes).',
  blocked: 'This browser does not allow saving here (a private window?). Your hero will be gone when you close the page.',
  open: 'This hero is already open in another tab or window. Play on there, or close it first.',
  changed: 'This was changed in another tab in the meantime, so it was not saved over. Go back to the title and open it again.',
  none: 'That hero is not there any more.',
  broken: 'This hero is damaged and can not be opened. If you have a backup, bring it back with that.',
  newer: 'This hero was saved by a newer version of the game. Reload the page to get that version.',
  bad: 'That is not a hero that can be saved.',
  full: `The stash holds ${STASH_MAX} things. Take something out first.`,
};
const no = (code) => ({ ok: false, code, error: SAY[code] }), quiet = (fn) => { try { return fn(); } catch (e) { return undefined; } };
/** Short checksum of a text (cyrb53). */
export function checksum(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
const isQuota = (e) => !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);

/** One set of saves. The game uses the ready-made one below; the check page makes its own with {storage, prefix, now}. */
export function createSaves(opt = {}) {
  const P = opt.prefix || 'fodweb.', now = opt.now || (() => Date.now()), tab = Math.random().toString(36).slice(2) + Date.now().toString(36);
  let real = true, S = opt.storage || quiet(() => { const s = window.localStorage; s.setItem(P + 'try', '1'); s.removeItem(P + 'try'); return s; }) || null;
  if (!S) {                                                                        // a full store still counts as one: only reading must work
    S = quiet(() => { const s = window.localStorage; void s.length; return s.length ? s : null; }) || null;
    if (!S) { real = false; const m = new Map(); S = { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } }; }
  }
  const get = (k) => quiet(() => S.getItem(P + k)) ?? null, del = (k) => quiet(() => S.removeItem(P + k));
  const seen = new Map();       // base key -> counter of the copy this tab last read or wrote
  const held = new Set();       // heroes this tab has open
  let beatTimer = 0, last = null, askedKeep = false, closing = false;

  // ------------------------------------------------------------ two copies
  function readCopy(k) {
    const raw = get(k); if (raw == null) return { n: -1, raw: null, body: null };
    const m = /^FOD1\|(\d+)\|([0-9a-z]+)\|/.exec(raw); if (!m) return { n: -1, raw, body: null };
    const body = raw.slice(m[0].length); return checksum(m[1] + '|' + body) === m[2] ? { n: +m[1], raw, body } : { n: -1, raw, body: null };
  }
  /** The newest good copy: {data, n, mended} or null (nothing there) or {broken:true}. */
  function readPair(base) {
    const A = readCopy(base + '.a'), B = readCopy(base + '.b');
    for (const c of A.n >= B.n ? [A, B] : [B, A]) if (c.body != null) { const data = quiet(() => JSON.parse(c.body)); if (data !== undefined) return { data, n: c.n, mended: (A.raw != null && A.n < 0) || (B.raw != null && B.n < 0) }; }
    if (A.raw == null && B.raw == null) return null;
    for (const c of [A, B]) { const i = c.raw ? c.raw.indexOf('{') : -1, data = i < 0 ? undefined : quiet(() => JSON.parse(c.raw.slice(i))); if (data !== undefined) return { data, n: 0, mended: true }; }   // both checksums wrong, but one can still be read
    return { broken: true, n: -1 };
  }
  function writePair(base, data) {
    const A = readCopy(base + '.a'), B = readCopy(base + '.b'), n = Math.max(A.n, B.n, 0) + 1, k = base + (A.n > B.n ? '.b' : '.a'), body = JSON.stringify(data), txt = `FOD1|${n}|${checksum(n + '|' + body)}|${body}`;
    try { S.setItem(P + k, txt); } catch (e) { return no(isQuota(e) ? 'quota' : 'blocked'); }
    if (get(k) !== txt) return no('quota');
    seen.set(base, n); return real ? { ok: true } : no('blocked');
  }
  const newest = (base) => Math.max(readCopy(base + '.a').n, readCopy(base + '.b').n);

  // ------------------------------------------------------------ one tab per hero
  // A hidden tab's timers run as slowly as once a minute, so a hidden tab gets longer before its mark counts as left behind.
  function holder(id) { const o = quiet(() => JSON.parse(get('open.' + id))); return o && o.tab && now() - o.t < (o.hidden ? 100000 : 9000) && now() - o.t > -60000 ? o.tab : null; }
  const elsewhere = (id) => { const t = holder(id); return !!t && t !== tab; };
  function mark(id) { quiet(() => S.setItem(P + 'open.' + id, JSON.stringify({ tab, t: now(), hidden: typeof document !== 'undefined' && document.hidden }))); }
  const beat = () => { for (const id of held) if (!elsewhere(id)) mark(id); };
  function hold(id) { if (closing) return; held.add(id); mark(id); if (!beatTimer) beatTimer = setInterval(beat, 2000); }
  /** The hero is put away (back to the title): other tabs may open it. Without an id: all of them. */
  function releaseHero(id) { for (const h of id ? [id] : [...held]) { held.delete(h); const o = quiet(() => JSON.parse(get('open.' + h))); if (o && o.tab === tab) del('open.' + h); } if (!held.size && beatTimer) { clearInterval(beatTimer); beatTimer = 0; } }
  if (typeof window !== 'undefined') {
    // The page goes away: let go of the hero. A last save by the game right after this still works, but does not mark the hero as open again.
    addEventListener('pagehide', () => { const h = [...held]; closing = true; releaseHero(); addEventListener('pageshow', () => { closing = false; h.forEach((id) => { if (!elsewhere(id)) hold(id); }); }, { once: true }); }); document.addEventListener('visibilitychange', beat);
  }

  // ------------------------------------------------------------ heroes
  const heroKey = (id) => 'hero.' + id;
  function ids() { const out = new Set(), start = P + 'hero.'; for (let i = 0, n = quiet(() => S.length) || 0; i < n; i++) { const k = S.key(i); if (k && k.startsWith(start)) { const id = k.slice(start.length).replace(/\.[ab]$/, ''); if (goodId(id)) out.add(id); } } return [...out]; }
  /** Everything about opening a hero: {ok, hero, mended} or {ok:false, code, error}. look: true only looks, without marking it as open. */
  function openHero(id, look) {
    if (!goodId(id)) return no('none');
    if (!look && elsewhere(id)) return no('open');
    const r = readPair(heroKey(id)); if (!r) return no('none'); if (r.broken) return no('broken');
    if (r.data && r.data.v > SAVE_V) return no('newer');
    const hero = fixHero(r.data); if (!hero) return no('broken'); hero.id = id;
    if (!look) { hold(id); seen.set(heroKey(id), Math.max(0, r.n)); } return { ok: true, hero, mended: !!r.mended };
  }
  /** The hero, marked as open in this tab, or null; then lastError() says why. */
  function loadHero(id) { const r = openHero(id); last = r.ok ? null : r; return r.ok ? r.hero : null; }
  function saveHero(hero) {
    const done = (r) => { last = r.ok ? null : r; return r; };
    if (!hero || !goodId(hero.id) || !fixHero(hero)) return done(no('bad'));
    const id = hero.id, k = heroKey(id), n = newest(k);
    if (elsewhere(id)) return done(no('open'));
    if (n >= 0 && n !== seen.get(k) && !(seen.has(k) && n < seen.get(k))) return done(no('changed'));
    if (!held.has(id)) hold(id); keepData();
    return done(writePair(k, { ...hero, v: SAVE_V, saved: now() }));
  }
  function deleteHero(id) { if (!goodId(id)) return no('none'); if (elsewhere(id)) return no('open'); releaseHero(id); for (const c of ['.a', '.b']) del(heroKey(id) + c); del('open.' + id); seen.delete(heroKey(id)); return { ok: true }; }
  /** For the title screen, last played first. open: being played in another tab. broken / newer: can not be opened, with the words in error. */
  function listHeroes() {
    return ids().map((id) => { const r = openHero(id, true); if (!r.ok) return { id, name: r.code === 'newer' ? 'Newer hero' : 'Damaged hero', cls: null, level: 0, broken: r.code === 'broken', newer: r.code === 'newer', error: r.error, saved: 0, open: false };
      const h = r.hero; return { id, name: h.name, cls: h.cls, level: h.level, deep: h.deep, time: h.time, kills: h.kills, won: h.won, gold: h.gold, gear: h.gear, created: h.created, saved: h.saved || 0, open: elsewhere(id), broken: false, newer: false }; }).sort((a, b) => b.saved - a.saved || (b.created || 0) - (a.created || 0));
  }

  // ------------------------------------------------------------ stash and settings
  function loadStash() { const r = readPair('stash'), n = r ? Math.max(0, r.n) : -1; seen.set('stash', n); return r && !r.broken ? fixItems(r.data && r.data.items) : []; }
  /** 'changed' = another tab used the stash since loadStash(): load it again and redo the move. */
  function saveStash(items) {
    if (!Array.isArray(items)) return no('bad'); const n = newest('stash'), had = readPair('stash');
    if (items.length > STASH_MAX && !(had && had.data && had.data.items && items.length <= had.data.items.length)) return no('full');
    if (n >= 0 && n > (seen.get('stash') ?? -1)) return no('changed');
    return writePair('stash', { v: SAVE_V, items });
  }
  /** defaults: the game's settings; a saved value of another kind than the default is ignored. */
  function loadSettings(defaults = {}) {
    const r = readPair('settings'), s = r && r.data && typeof r.data === 'object' && !Array.isArray(r.data) ? r.data : {}, out = { ...defaults };
    for (const k of Object.keys(s)) if (k !== '__proto__' && !(k in defaults && defaults[k] != null && typeof defaults[k] !== typeof s[k])) out[k] = s[k]; return out;
  }
  const saveSettings = (s) => (s && typeof s === 'object' ? writePair('settings', s) : no('bad'));

  /** Ask the browser, once ever, not to throw our saves away when it tidies up. */
  function keepData() {
    if (askedKeep || opt.storage) return; askedKeep = true; if (get('kept') || !navigator.storage || !navigator.storage.persist) return;
    quiet(() => S.setItem(P + 'kept', '1')); quiet(() => navigator.storage.persist().catch(() => {}));
  }

  // ------------------------------------------------------------ backup as text:  FODWEB1.<z packed | p plain>.<length>.<checksum>.<letters>
  async function exportBackup() {
    const heroes = ids().map((id) => { const r = readPair(heroKey(id)); return r && !r.broken ? { ...r.data, id } : null; }).filter(Boolean), st = readPair('stash');
    const bytes = new TextEncoder().encode(JSON.stringify({ v: SAVE_V, made: now(), heroes, stash: st && st.data ? st.data.items || [] : [] }));
    let kind = 'p', out = bytes; if (!opt.noPack && typeof CompressionStream !== 'undefined') try { out = await pump(bytes, new CompressionStream('deflate-raw')); kind = 'z'; } catch (e) { out = bytes; kind = 'p'; }
    let bin = ''; for (let i = 0; i < out.length; i += 8192) bin += String.fromCharCode(...out.subarray(i, i + 8192));
    const txt = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return `FODWEB1.${kind}.${txt.length}.${checksum(txt)}.${txt}`;
  }
  /** Brings a backup back without losing anything: a hero that is here too keeps the version with more play time. {ok, heroes: how many came in, stash: how many things, notes: [text], error}. */
  async function importBackup(text) {
    const bad = (error) => ({ ok: false, heroes: 0, stash: 0, notes: [], error });
    const m = /FODWEB(\d+)\.([a-z])\.(\d+)\.([0-9a-z]+)\.([A-Za-z0-9_-]*)/.exec(String(text == null ? '' : text).replace(/[\s\u200b-\u200d\ufeff]+/g, ''));
    if (!m) return bad('That is not a backup of this game. It starts with FODWEB.');
    if (m[1] !== '1' || (m[2] !== 'z' && m[2] !== 'p')) return bad('That backup is from a newer version of the game. Reload the page and try again.');
    const len = +m[3], txt = m[5].slice(0, len); if (txt.length < len) return bad('A part of the backup is missing. Copy all of it, right to the end.');
    if (checksum(txt) !== m[4]) return bad('The backup was changed or damaged on the way. Copy it again.');
    let d; try {
      let bytes = Uint8Array.from(atob(txt.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
      if (m[2] === 'z') { if (typeof DecompressionStream === 'undefined') return bad('This browser is too old to read that backup. Try a newer one.'); bytes = await pump(bytes, new DecompressionStream('deflate-raw'), 5e7); }
      d = JSON.parse(new TextDecoder().decode(bytes));
    } catch (e) { return bad('The backup can not be read.'); }
    if (!d || typeof d !== 'object' || !Array.isArray(d.heroes)) return bad('The backup can not be read.');
    const notes = []; let n = 0, things = 0, error = '';
    for (const raw of d.heroes.slice(0, 500)) {
      if (raw && raw.v > SAVE_V) { notes.push('A hero from a newer version of the game was left out. Reload the page and try again.'); continue; }
      const h = fixHero(raw); if (!h) { notes.push('One damaged hero was left out.'); continue; }
      const k = heroKey(h.id), here = readPair(k), mine = here && !here.broken ? here.data : null;
      if (here && holder(h.id)) { notes.push(`${h.name} is being played right now and was left alone.`); continue; }
      if (mine && mine.v > SAVE_V) { notes.push(`${h.name}: the one here is from a newer version and was kept.`); continue; }
      if (mine && (Number(mine.time) || 0) >= h.time) { notes.push(`${h.name}: kept the one that was here (${mine.time > h.time ? 'more' : 'same'} play time).`); continue; }
      const r = writePair(k, h); seen.delete(k); if (!r.ok) { error = r.error; notes.push(`${h.name} could not be saved.`); continue; }
      n++; notes.push(`${h.name}: ${mine ? 'replaced by the one from the backup (more play time)' : here ? 'repaired from the backup' : 'added'}.`);
    }
    const mineNow = readPair('stash'), have = new Set(); for (const id of ids()) { const r = readPair(heroKey(id)), h = r && r.data; if (h) for (const it of [...(Array.isArray(h.bag) ? h.bag : []), ...Object.values(h.gear || {})]) if (it) have.add(it.uid); }
    const old = mineNow && !mineNow.broken && mineNow.data ? fixItems(mineNow.data.items) : []; old.forEach((it) => have.add(it.uid));
    const extra = fixItems(d.stash, have), fit = extra.slice(0, Math.max(0, STASH_MAX - old.length));
    if (fit.length) { const r = writePair('stash', { v: SAVE_V, items: [...old, ...fit] }); if (r.ok) { things = fit.length; notes.push(`${things} ${things === 1 ? 'thing' : 'things'} put in the stash.`); } else { error = r.error; notes.push('The stash could not be saved.'); } seen.delete('stash'); }
    if (extra.length > fit.length) notes.push(`${extra.length - fit.length} things did not fit in the stash.`);
    if (!notes.length) notes.push('The backup was empty.');
    return { ok: !error, heroes: n, stash: things, notes, error };
  }
  return { listHeroes, loadHero, openHero, saveHero, deleteHero, releaseHero, loadStash, saveStash, loadSettings, saveSettings, exportBackup, importBackup, lastError: () => last, canSave: () => real };
}
async function pump(bytes, stream, max = Infinity) {
  const w = stream.writable.getWriter(); w.write(bytes).catch(() => {}); w.close().catch(() => {});
  const r = stream.readable.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > max) { r.cancel().catch(() => {}); throw new Error('too big'); } parts.push(value); }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}

const main = createSaves();
export const { listHeroes, loadHero, openHero, saveHero, deleteHero, releaseHero, loadStash, saveStash, loadSettings, saveSettings, exportBackup, importBackup, lastError, canSave } = main;
