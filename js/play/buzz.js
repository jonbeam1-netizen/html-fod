// The knock in your hands: a controller's rumble or a phone's short buzz. Only for what lands on you or what you land hard. Never longer than a blow.
let last = 0;
/** p: how hard, 0 to 1. ms: how long. sharp: a crisp tick (perfect block) instead of a thud. */
export function buzz(mode, p, ms = 90, sharp = false) {
  const now = performance.now(); if (now - last < 60 || p <= 0.05) return; last = now; p = Math.min(1, p);
  try {
    if (mode === 'pad') { let q = null; for (const g of navigator.getGamepads?.() || []) if (g && g.connected && (!q || g.timestamp > q.timestamp)) q = g; q?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: sharp ? 0.15 : p, weakMagnitude: sharp ? p : p * 0.5 })?.catch?.(() => {}); }
    else if (mode === 'touch' && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(Math.round(sharp ? 12 : 10 + 28 * p)); // phones know only on and off, so length stands for strength
  } catch { /* no motor in this one */ }
}
