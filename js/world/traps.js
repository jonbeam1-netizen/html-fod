// The one clock of all traps: what a trap does at a moment, and whom it touches. The heroes' PC, the host's monsters and the picture all ask here.
// Kinds: spikes (waves by the clock), plate (goes off when a hero steps on it), scythe (swings across a hall), reaper (an arm that slams down
// from a wall), vent (fire from the floor), jet (fire from a wall). reaper and jet stand at the wall and reach w metres along their own x axis (turned by a).
export const REAP = { rest: 1.7, wind: 0.75, slam: 0.2, hold: 0.4, period: 4.6 };
/** Seconds into the trap's round. at: when a plate was stepped on (same clock). */
export function trapTime(T, time, at) {
  if (T.kind === 'plate') { const c = at == null ? 9 : time - at; return c < 0 || c > 2 ? 2.5 : c < 0.75 ? c * 0.8 : c - 0.15; }
  return (((time + T.phase) % T.period) + T.period) % T.period;
}
/** Could it hurt somebody at this moment of its round? */
export function trapLive(T, t) {
  switch (T.kind) {
    case 'spikes': case 'plate': return t > 0.6 && t < 1.25;
    case 'vent': return t > 0.75 && t < 1.65;
    case 'jet': return t > 0.95 && t < 2.2;
    case 'reaper': return t > REAP.rest + REAP.wind + 0.09 && t < REAP.rest + REAP.wind + REAP.slam + 0.08;
    default: return true;
  }
}
/** Does it touch a body at (x,z)? */
export function trapTouch(T, t, x, z) {
  const dx = x - T.x, dz = z - T.z, c = Math.cos(T.a || 0), s = Math.sin(T.a || 0), u = dx * c - dz * s, v = dx * s + dz * c;
  switch (T.kind) {
    case 'spikes': return Math.abs(u) < T.w / 2 + 0.15 && Math.abs(v) < T.d / 2 + 0.15;
    case 'plate': return Math.abs(u) < T.w / 2 && Math.abs(v) < T.d / 2;
    case 'vent': return Math.hypot(u, v) < Math.max(T.w, T.d) / 2 + 0.1;
    case 'jet': return u > -0.4 && u < T.w * Math.min(1, (t - 0.85) * 5) && Math.abs(v) < T.d / 2 + 0.1;
    case 'reaper': return u > -0.3 && u < T.w + 0.25 && Math.abs(v) < T.d / 2 + 0.15;
    default: { const X = Math.sin(Math.sin(2 * Math.PI * t / T.period) * 1.2) / Math.sin(1.2) * T.w / 2; return Math.abs(u - X) < 0.75 && Math.abs(v) < 0.55; }
  }
}
/** How far a trap reaches from its spot. */
export const trapReach = (T) => (T.kind === 'jet' || T.kind === 'reaper' ? T.w + 1 : Math.max(T.w, T.d) / 2 + 1);
/** dmg: times what a monster of this floor hits for; mob: share of a plain monster's life; low: a jump clears it; push: metres. */
export const TRAP = { spikes: { dmg: 1.3, mob: 0.75, low: 1 }, plate: { dmg: 1.3, mob: 0.75, low: 1 }, vent: { dmg: 1.3, mob: 0.5, low: 1, el: 'fire' }, jet: { dmg: 1.4, mob: 0.55, el: 'fire' }, scythe: { dmg: 1.8, mob: 1.1, push: 3 }, reaper: { dmg: 2, mob: 1.6, push: 2 } };
