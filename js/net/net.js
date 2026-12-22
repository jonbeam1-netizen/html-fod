// Playing together with a join code. The only file that talks to other PCs; it knows nothing about the game itself.
//
// PeerJS (lib/peerjs.min.js, loaded the first time online play is used) introduces the players through its free public service; after that they talk
// directly. Every friend connects only to the host, who is player 0; friends are players 1 to 3.
//
// LIMIT: only public STUN servers are used (they tell a PC its own outside address). There is no relay (TURN) server, because that needs an account
// and costs money. Two players who are both behind very strict networks (some offices, schools, mobile providers) can not connect; they get 'blocked'.
//
// Two lanes per friend:
//  - the sure lane (PeerJS's own channel, 'raw' text): everything arrives, in order. PeerJS's 'json' mode refuses messages over 16 KB, so we make
//    the text ourselves and cut long ones into pieces.
//  - the fast lane: PeerJS's reliable:false still re-sends lost packets, so we open our own second channel on the same connection (unordered, never
//    re-sent). It is used once the other side says it hears it; until then, or if it fails, fast messages go down the sure lane, and are skipped
//    while that is backing up. Old fast messages that arrive late are dropped.
//
// Text on the wire: first letter 'c' = our own control message, 'g' = game message, 'f' = fast game message ('f' + number '|' key '|' json);
// around long ones '+' = a piece, more to come, '.' = the last piece. 'hello' and 'refuse' must stay readable for ever, or old copies can not be told
// that they are old.
import { Emitter, clamp } from '../core/util.js';
import { VERSION, PROTOCOL } from '../version.js';
import { createTicker } from './ticker.js';
import { makeCode, cleanCode, netError, WORDS } from './words.js';
export { createTicker, cleanCode };

export const MAX_FRIENDS = 3;
const PREFIX = 'mourncross-web-', GAME = 'mourncross';
const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' }] };
const TIMES = {
  tick: 250, ping: 1000, silent: 10000,          // nothing heard for this long = connection lost
  service: 12000, connect: 13000, tries: 2,      // reaching the service; one try to reach the host (the service needs ~5 s to say "no such code")
  hello: 10000, comeBack: 30000, reTry: 8000,    // a friend tries for 30 s to get back in, 8 s per try
  hold: 5 * 60000, serviceAgain: 4000,           // a lost friend's place is kept this long
};
const PIECE = 14000, BIGGEST = 4e6, FAST_ID = 10, FAST_FULL = 24000;   // letters per piece; biggest message; channel number; bytes waiting before fast messages are skipped

let loading = null;
function loadPeerJs() {
  if (window.Peer) return Promise.resolve(window.Peer);
  return loading ||= new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = new URL('../../lib/peerjs.min.js', import.meta.url).href;
    s.onload = () => (window.Peer ? ok(window.Peer) : no(netError('files'))); s.onerror = () => { loading = null; s.remove(); no(netError(navigator.onLine === false ? 'offline' : 'files')); };
    document.head.appendChild(s);
  });
}
const rid = () => [...crypto.getRandomValues(new Uint8Array(9))].map((b) => (b % 36).toString(36)).join('');
// Plain ASCII text: one letter is one byte, and cutting it anywhere is safe.
const pack = (o) => JSON.stringify(o).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const wall = () => Date.now(), perf = () => performance.now() / 1000;
const quiet = (fn) => { try { return fn(); } catch (e) { return undefined; } };

/** opt: {version, clock: () => seconds (the host's game clock), welcome: (pid, info) => object for a friend who comes in}. test: for tools/net-check.html only. */
export function createNet(opt = {}) {
  const version = opt.version || VERSION, test = opt.test || {}, T = { ...TIMES, ...test.times }, proto = test.protocol ?? PROTOCOL, prefix = test.prefix || PREFIX;
  const net = new Emitter(), storeKey = 'fodweb.net' + (test.id ? '.' + test.id : ''), load = rid();
  let role = 'solo', code = '', pid = 0, state = 'idle', text = '', reason = '', run = 0, ticker = null, lastTick = 0, lastPing = 0, lastPeers = 0;
  let peer = null, peerSince = 0, jobs = [], pending = null, myInfo = null, clock = opt.clock || perf;
  let seats = [null, null, null, null], strangers = new Set();                    // host. seat: {token, load, link|null, info, awayAt}
  let link = null, attempt = null, tries = 0, nextTry = 0, lostAt = 0, others = []; // friend
  let samples = [], off = 0, offGoal = 0, offSet = false, offT = 0;                // friend: the host's clock
  const stats = { fast: 0, fallback: 0, skipped: 0, stale: 0 };

  // ------------------------------------------------------------ small things
  const me = quiet(() => JSON.parse(sessionStorage.getItem(storeKey))) || {}; if (typeof me.token !== 'string') me.token = rid() + rid();
  const remember = (c, p) => { me.code = c; me.pid = p; me.at = wall(); quiet(() => sessionStorage.setItem(storeKey, JSON.stringify(me))); };
  function set(s, t, r = '') { if (s === state && t === text && r === reason) return; state = s; text = t; reason = r; net.emit('status', { state, text, reason, role, code }); }
  const later = (ms, fn) => jobs.push({ at: wall() + ms, fn });                    // runs on the tick, so also in a background tab
  function start(r) { stop(); role = r; lastTick = wall(); ticker = createTicker(T.tick, tick); addEventListener('pagehide', onHide); addEventListener('online', onOnline); }
  /** Let go of everything. slow: leave half a second for the last message to get out. */
  function stop(slow) {
    run++; if (ticker) ticker.stop(); ticker = null; removeEventListener('pagehide', onHide); removeEventListener('online', onOnline);
    const p = peer; peer = null; jobs = []; seats = [null, null, null, null]; strangers.clear(); link = attempt = null; others = []; samples = []; offSet = false; tries = lostAt = 0;
    role = 'solo'; code = ''; pid = 0; if (p) { if (slow) setTimeout(() => quiet(() => p.destroy()), 500); else quiet(() => p.destroy()); }
  }
  /** Hosting or joining did not work. */
  function fail(why, extra) {
    if (navigator.onLine === false && (why === 'service' || why === 'notFound' || why === 'blocked')) why = 'offline';
    const p = pending; pending = null; stop(true); set('failed', WORDS[why], why); if (p) p.no(netError(why, extra));
  }
  /** Friend: it worked, but now it is over. */
  function over(why) { stop(true); set('lost', WORDS[why], why); net.emit('lost', why, WORDS[why]); }

  // ------------------------------------------------------------ one connection
  const makeLink = (conn) => ({ conn, pid: -1, heard: wall(), ping: 0, buf: '', seq: 0, seen: new Map(), fast: null, fastOk: false, deaf: false, ok: true });
  function put(l, s) {
    if (!l || !l.ok || !l.conn.open || l.deaf) return false;
    try { if (s.length <= PIECE) l.conn.send(s); else for (let i = 0; i < s.length; i += PIECE) l.conn.send((i + PIECE < s.length ? '+' : '.') + s.slice(i, i + PIECE)); return true; } catch (e) { return false; }
  }
  const ctl = (l, o) => put(l, 'c' + pack(o));
  const waiting = (l) => (l.conn.dataChannel ? l.conn.dataChannel.bufferedAmount : 0) + (l.conn.bufferSize || 0) * PIECE;
  function putGame(l, json, o, msg) {
    if (!l || !l.ok) return false;
    if (!o || !o.fast) return put(l, 'g' + json);
    const s = 'f' + (++l.seq) + '|' + String(o.key ?? msg.t ?? msg.type ?? '').replace(/\|/g, '/') + '|' + json, d = l.fast;
    if (l.deaf) return false;
    if (l.fastOk && d && d.readyState === 'open' && s.length <= PIECE) {
      if (d.bufferedAmount > FAST_FULL) { stats.skipped++; return false; }
      try { d.send(s); stats.fast++; return true; } catch (e) { l.fastOk = false; }
    }
    if (waiting(l) > FAST_FULL) { stats.skipped++; return false; }
    stats.fallback++; return put(l, s);
  }
  /** The second channel. Both sides open the same number, so nothing has to be agreed on through the service. */
  function openFast(l) {
    if (test.noFast) return;
    try {
      const d = l.conn.peerConnection.createDataChannel('fast', { negotiated: true, id: FAST_ID, ordered: false, maxRetransmits: 0 }); l.fast = d;
      d.onopen = () => quiet(() => d.send('h')); d.onclose = d.onerror = () => { l.fastOk = false; };
      d.onmessage = (e) => { if (l.ok && !l.deaf && typeof e.data === 'string') { l.heard = wall(); if (e.data === 'h') ctl(l, { k: 'fastok' }); else if (e.data[0] === 'f') takeGame(l, e.data); } };
    } catch (e) { l.fast = null; }
  }
  function shut(l) { if (!l || !l.ok) return; l.ok = false; l.fastOk = false; quiet(() => l.fast && l.fast.close()); quiet(() => l.conn.close()); }
  function takeText(l, s) {
    if (!l.ok || l.deaf || typeof s !== 'string' || !s) return;
    l.heard = wall();
    if (s[0] === '+' || s[0] === '.') { l.buf += s.slice(1); if (l.buf.length > BIGGEST) { l.buf = ''; shut(l); return; } if (s[0] === '+') return; s = l.buf; l.buf = ''; }
    if (s[0] === 'c') { const m = quiet(() => JSON.parse(s.slice(1))); if (m && typeof m === 'object') takeCtl(l, m); } else takeGame(l, s);
  }
  function takeGame(l, s) {
    if (l.pid < 0) return;                                                         // not let in (yet)
    let json = s.slice(1);
    if (s[0] === 'f') {
      const a = s.indexOf('|'), b = s.indexOf('|', a + 1); if (a < 0 || b < 0) return;
      const n = +s.slice(1, a), key = s.slice(a + 1, b); if (n <= (l.seen.get(key) || 0)) { stats.stale++; return; }
      if (l.seen.size > 200) l.seen.clear(); l.seen.set(key, n); json = s.slice(b + 1);
    } else if (s[0] !== 'g') return;
    const m = quiet(() => JSON.parse(json)); if (m && typeof m === 'object') net.emit('msg', m, l.pid);
  }
  function takeCtl(l, m) {
    if (m.k === 'ping') { ctl(l, role === 'host' ? { k: 'pong', t: m.t, c: clock() } : { k: 'pong', t: m.t }); return; }
    if (m.k === 'pong') { const rtt = perf() - m.t; if (!(rtt >= 0 && rtt < 60)) return; l.ping = l.ping ? l.ping + (rtt * 1000 - l.ping) * 0.3 : rtt * 1000; if (l === link && typeof m.c === 'number') sample(rtt, m.c + rtt / 2 - perf()); return; }
    if (m.k === 'fastok') { l.fastOk = !!l.fast; return; }
    if (role === 'host') hostCtl(l, m); else if (role === 'guest') guestCtl(l, m);
  }

  // ------------------------------------------------------------ the host's clock, as a friend sees it
  /** Of the last answers, the one that travelled fastest is the most exact. */
  function sample(rtt, o) {
    const t = wall(); samples = samples.filter((s) => t - s.t < 30000).slice(-9); samples.push({ rtt, o, t });
    offGoal = samples.reduce((a, b) => (b.rtt < a.rtt ? b : a)).o; if (!offSet) { off = offGoal; offSet = true; offT = perf(); }
  }
  function hostNow() {
    if (role !== 'guest') return clock();
    const t = perf(), d = offGoal - off, step = Math.max(0, t - offT) * 0.05; offT = t; off = Math.abs(d) > 0.5 ? offGoal : off + clamp(d, -step, step); return t + off;   // creeps, so time never runs backwards
  }

  // ------------------------------------------------------------ the beat
  function tick() {
    const t = wall(), r = run, gap = t - lastTick; lastTick = t;
    const links = role === 'host' ? seats.map((s) => s && s.link).filter(Boolean) : link ? [link] : [];
    if (gap > 4000) { samples = []; for (const l of links) l.heard = Math.max(l.heard, t - T.silent + 4000); if (lostAt) lostAt += gap; }   // this PC slept: give the others a moment to be heard again
    for (const j of jobs.filter((j) => j.at <= t)) { jobs.splice(jobs.indexOf(j), 1); j.fn(); if (r !== run) return; }
    for (const l of links) if (l.ok && t - l.heard > T.silent) { dropped(l); if (r !== run) return; }
    if (t - lastPing >= (role === 'guest' && samples.length < 5 ? T.tick : T.ping)) {
      lastPing = t; for (const l of links) if (l.ok) { ctl(l, { k: 'ping', t: perf() }); if (!l.fastOk && l.fast && l.fast.readyState === 'open') quiet(() => l.fast.send('h')); }
    }
    if (role === 'host') {
      if (links.length && t - lastPeers >= 2000) tellPeers();
      for (let i = 1; i <= MAX_FRIENDS; i++) if (seats[i] && !seats[i].link && t - seats[i].awayAt > T.hold) seats[i] = null;
      if (peer && peer.open && Math.floor(t / 10000) !== Math.floor((t - gap) / 10000)) quiet(() => peer.socket.send({ type: 'HEARTBEAT' }));   // PeerJS's own beat is slowed down in a hidden tab; without it the service forgets the code
    } else if (role === 'guest' && !link) guestTick(t);
  }
  const dropped = (l) => { shut(l); if (role === 'host') { if (l.pid > 0 && seats[l.pid] && seats[l.pid].link === l) away(l.pid, 'lost'); } else if (l === link) linkLost(); };
  function onHide() { if (role === 'host') for (const s of seats) s && s.link && ctl(s.link, { k: 'bye' }); else if (link) ctl(link, { k: 'away' }); }
  function onOnline() { if (role === 'guest' && !link) nextTry = 0; }

  // ------------------------------------------------------------ host
  function openHost(Peer, n) {
    const r = run, c = makeCode(), p = quiet(() => new Peer(prefix + c, { debug: 0, config: ICE })); if (!p) { fail('browser'); return; }
    peer = p; peerSince = wall(); const mine = () => r === run && peer === p;
    p.on('open', () => { if (!mine()) return; code = c; const w = pending; pending = null; set('open', 'Friends can join with the code ' + c + '.'); if (w) w.ok(c); });
    p.on('connection', (conn) => { if (mine()) incoming(conn); });
    p.on('disconnected', () => { if (!mine() || !code) return; set('open', 'Lost the join-code service. Friends who are here can play on; new ones can not join right now.', 'service'); later(T.serviceAgain, () => { if (mine() && p.disconnected && !p.destroyed) quiet(() => p.reconnect()); }); });
    p.on('error', (e) => {
      if (!mine() || code) return;                                                 // once open, 'disconnected' looks after it
      if (e.type === 'unavailable-id') { peer = null; quiet(() => p.destroy()); if (n < 6) openHost(Peer, n + 1); else fail('noCode'); } else fail(e.type === 'browser-incompatible' ? 'browser' : 'service');
    });
  }
  function incoming(conn) {
    const l = makeLink(conn), r = run; strangers.add(l);
    conn.on('data', (d) => { if (r === run) takeText(l, d); });
    conn.on('close', () => { strangers.delete(l); if (r === run && l.ok) dropped(l); }); conn.on('error', () => { /* 'close' or the silence rule sees it */ });
    later(T.hello + T.connect, () => { if (l.pid < 0) { strangers.delete(l); shut(l); } });
  }
  function hostCtl(l, m) {
    if (m.k === 'hello' && l.pid < 0) { hello(l, m); return; }
    const s = seats[l.pid]; if (!s || s.link !== l) return;
    if (m.k === 'away') { shut(l); away(l.pid, 'lost'); } else if (m.k === 'bye') { const p = l.pid; shut(l); away(p, 'left'); }
  }
  function hello(l, m) {
    const refuse = (why) => { ctl(l, { k: 'refuse', reason: why, version, protocol: proto }); later(1500, () => { strangers.delete(l); shut(l); }); };
    if (m.game !== GAME || m.protocol !== proto) { refuse('version'); return; }
    if (typeof m.token !== 'string' || m.token.length < 8 || m.token.length > 60) { refuse('version'); return; }
    let i = seats.findIndex((s) => s && s.token === m.token); const back = i > 0;
    if (i < 0 && m.pid >= 1 && m.pid <= MAX_FRIENDS && !seats[m.pid]) i = m.pid | 0;
    if (i < 0) i = seats.findIndex((s, k) => k > 0 && !s);
    if (i < 0) { refuse(seats.some((s) => s && !s.link) ? 'held' : 'full'); return; }
    const old = seats[i] && seats[i].link;
    if (old) { if (seats[i].load !== m.load) ctl(old, { k: 'replaced' }); const o = old; o.pid = -1; later(1000, () => shut(o)); away(i, 'lost'); }   // they are back before we noticed that they were gone
    strangers.delete(l); const info = m.me && typeof m.me === 'object' ? m.me : {}, w = net.welcome || opt.welcome; l.pid = i; l.heard = wall();
    seats[i] = { token: m.token, load: m.load, link: l, info, awayAt: 0 };
    let extra = null; if (w) try { extra = w(i, info); } catch (e) { console.error('welcome', e); }
    ctl(l, { k: 'welcome', pid: i, version, protocol: proto, welcome: extra ?? null, clock: clock(), peers: peerList() }); openFast(l);
    tellPeers(); net.emit('join', i, { ...info, returned: back });
  }
  /** A friend is gone. 'lost': the place is kept for a while; 'left': they said goodbye. */
  function away(i, why) { const s = seats[i]; if (!s) return; if (why === 'left') seats[i] = null; else { s.link = null; s.awayAt = wall(); } tellPeers(); net.emit('left', i, why); }
  const peerList = () => [{ pid: 0, ping: 0, info: myInfo }, ...seats.flatMap((s, i) => (s && s.link ? [{ pid: i, ping: Math.round(s.link.ping), info: s.info }] : []))];
  function tellPeers() { lastPeers = wall(); const o = { k: 'peers', peers: peerList() }; for (const s of seats) if (s && s.link) ctl(s.link, o); }

  // ------------------------------------------------------------ friend
  function guestTick(t) {
    if (lostAt && t - lostAt > T.comeBack) { over('noReturn'); return; }
    if (attempt) { if (t - attempt.since > (lostAt ? T.reTry : T.connect)) attemptFailed(); return; }
    if (peer && !peer.open && !peer.disconnected && t - peerSince > (lostAt ? T.reTry : T.service)) { if (!lostAt) { fail('service'); return; } dropPeer(); }
    if (t >= nextTry) reach();
  }
  const dropPeer = () => { const p = peer; peer = null; if (p) quiet(() => p.destroy()); };
  /** The next step towards the host: the service first, then the host. */
  function reach() {
    if (role !== 'guest' || link || attempt || !window.Peer) return;
    if (!peer || peer.destroyed) { openGuest(); return; }
    if (peer.disconnected) { peerSince = wall(); nextTry = wall() + 2000; quiet(() => peer.reconnect()); return; }
    if (!peer.open) return;
    const r = run, conn = quiet(() => peer.connect(prefix + code, { serialization: 'raw', reliable: true })); if (!conn) { attemptFailed(); return; }
    const l = makeLink(conn); l.since = wall(); attempt = l;
    conn.on('open', () => { if (r === run && attempt === l) ctl(l, { k: 'hello', game: GAME, protocol: proto, version, token: me.token, load, pid: me.code === code ? me.pid : 0, me: myInfo }); });
    conn.on('data', (d) => { if (r === run) takeText(l, d); });
    conn.on('close', () => { if (r !== run || !l.ok) return; if (l === link) dropped(l); else if (l === attempt) attemptFailed(); }); conn.on('error', () => { /* 'close' or the time limit sees it */ });
  }
  function openGuest() {
    const r = run, p = quiet(() => new window.Peer({ debug: 0, config: ICE })); if (!p) { if (!lostAt) fail('browser'); return; }
    peer = p; peerSince = wall(); const mine = () => r === run && peer === p;
    p.on('open', () => { if (mine()) reach(); });
    p.on('error', (e) => {
      if (!mine() || link) return;
      if (e.type === 'peer-unavailable') { if (attempt) attemptFailed('notFound'); return; }
      if (e.type === 'browser-incompatible') { fail('browser'); return; }
      if (attempt) return;                                                         // already past the service: the attempt has its own time limit
      if (!lostAt) fail('service'); else { nextTry = wall() + 2000; if (p.destroyed) peer = null; }
    });
  }
  function attemptFailed(why) {
    const l = attempt; attempt = null; const answered = !!quiet(() => l.conn.peerConnection.remoteDescription); shut(l); tries++;   // answered: the host is there, only the direct line fails
    if (lostAt) { nextTry = wall() + 1000; if (tries % 2 === 0) dropPeer(); return; }   // after a change of network the old line to the service may be dead without saying so
    if (why === 'notFound') fail('notFound'); else if (tries >= T.tries) fail(answered ? 'blocked' : 'notFound'); else { set('joining', 'Still trying to reach your friend...'); nextTry = 0; }
  }
  function guestCtl(l, m) {
    if (l === attempt) {
      if (m.k === 'refuse') { const why = ['full', 'held', 'version'].includes(m.reason) ? m.reason : 'version'; if (lostAt) over(why); else fail(why, { otherVersion: String(m.version || '').slice(0, 12) }); return; }
      if (m.k !== 'welcome') return;
      attempt = null; link = l; l.pid = 0; pid = m.pid; tries = 0; const again = lostAt; lostAt = 0; samples = []; remember(code, pid); openFast(l);
      if (typeof m.clock === 'number') sample(0.9, m.clock + 0.05 - perf());       // rough, until the first ping answers
      others = Array.isArray(m.peers) ? m.peers.filter((p) => p.pid !== pid) : []; lastPing = 0; set('open', 'Connected.');
      const res = { pid, welcome: m.welcome }; if (pending) { const p = pending; pending = null; p.ok(res); } else if (again) net.emit('back', res);
      return;
    }
    if (l !== link) return;
    if (m.k === 'bye') over('hostLeft'); else if (m.k === 'replaced') over('replaced');
    else if (m.k === 'peers' && Array.isArray(m.peers)) {
      const was = others; others = m.peers.filter((p) => p && p.pid !== pid);
      for (const o of was) if (!others.some((p) => p.pid === o.pid)) net.emit('left', o.pid, 'lost');
      for (const o of others) if (!was.some((p) => p.pid === o.pid)) net.emit('join', o.pid, o.info || {});
    }
  }
  function linkLost() { shut(link); link = null; lostAt = wall(); tries = 0; nextTry = 0; set('reconnecting', 'Lost the connection. Trying to get back in...', 'lost'); }

  // ------------------------------------------------------------ what the game uses
  Object.defineProperties(net, {
    role: { get: () => role }, code: { get: () => code }, pid: { get: () => pid }, state: { get: () => state }, message: { get: () => text }, stats: { get: () => stats },
    /** Everyone else who is connected now: [{pid, ping (ms), info}]. */
    peers: { get: () => (role === 'host' ? peerList().slice(1) : link ? others.map((o) => (o.pid === 0 ? { ...o, ping: Math.round(link.ping) } : o)) : []) },
    /** After a reload: the code of the game this tab was in a few minutes ago, or ''. */
    lastCode: { get: () => (me.code && wall() - me.at < T.hold ? me.code : '') },
  });
  return Object.assign(net, {
    welcome: null, now: hostNow, setClock(fn) { clock = fn; },
    /** Open a game. info: small object about the host's hero, shown to friends as peers[0].info. */
    async host(info = null) {
      if (pending) { const p = pending; pending = null; p.no(netError('left')); }
      start('host'); const r = run; myInfo = info; set('opening', 'Getting a join code...');
      const wait = new Promise((ok, no) => { pending = { ok, no }; });
      if (navigator.onLine === false) fail('offline'); else loadPeerJs().then((P) => { if (r !== run) return; openHost(P, 0); later(T.service, () => { if (!code) fail('service'); }); }, (e) => { if (r === run) fail(e.code || 'files'); });
      return wait;
    },
    async join(c, info = null) {
      if (pending) { const p = pending; pending = null; p.no(netError('left')); }
      const good = cleanCode(c); if (!good) { stop(true); set('failed', WORDS.badCode, 'badCode'); throw netError('badCode'); }
      start('guest'); const r = run; code = good; myInfo = info; nextTry = Infinity; set('joining', 'Looking for the game...');
      const wait = new Promise((ok, no) => { pending = { ok, no }; });
      if (navigator.onLine === false) fail('offline'); else loadPeerJs().then(() => { if (r === run) { nextTry = 0; reach(); } }, (e) => { if (r === run) fail(e.code || 'files'); });
      return wait;
    },
    /** Goodbye, on purpose. The others hear it at once. */
    leave() {
      if (role === 'solo') return;
      if (role === 'host') { for (const s of seats) if (s && s.link) ctl(s.link, { k: 'bye' }); } else { if (link) ctl(link, { k: 'bye' }); remember('', 0); }
      const p = pending; pending = null; stop(true); set('idle', ''); if (p) p.no(netError('left'));
    },
    /** Friend -> host, or host -> everyone. o: {fast: true, key: 'which stream' (a late one of the same key is dropped; default msg.t), except: pid}. False when nobody got it. */
    send(msg, o) {
      if (role === 'guest') return !!link && putGame(link, pack(msg), o, msg);
      if (role !== 'host') return false; let any = false, json = '';
      for (let i = 1; i <= MAX_FRIENDS; i++) if (seats[i] && seats[i].link && !(o && o.except === i)) any = putGame(seats[i].link, json ||= pack(msg), o, msg) || any;
      return any;
    },
    /** Host -> one friend. */
    sendTo(p, msg, o) { const s = role === 'host' && seats[p]; return !!(s && s.link) && putGame(s.link, pack(msg), o, msg); },
    /** For the check page: cut = the connection breaks; deaf = it stays open but nothing gets through; vanish = the tab is gone without a word; service = the line to PeerJS drops. */
    _test: { cut() { if (link) shutHard(link); }, deaf() { if (link) link.deaf = true; for (const s of seats) if (s && s.link) s.link.deaf = true; }, vanish() { stop(); state = 'idle'; }, service() { if (peer) peer.disconnect(); }, hide: onHide, fastOk: () => (link ? link.fastOk : seats.some((s) => s && s.link && s.link.fastOk)) },
  });
  function shutHard(l) { shut(l); linkLost(); }
}
