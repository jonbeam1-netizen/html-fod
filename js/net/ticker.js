// A steady heartbeat that also runs in a background tab. Browsers slow ordinary timers down to once a second (or once a minute) when a tab
// is hidden, but not the timers inside a small Worker, so the beat comes from there. Falls back to an ordinary timer.
/** Calls fn every ms until stop(). */
export function createTicker(ms, fn) {
  let worker = null, timer = 0, url = '';
  const plain = () => { if (!timer) timer = setInterval(fn, ms); };
  try {
    url = URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${Math.max(10, ms | 0)})`], { type: 'text/javascript' }));
    worker = new Worker(url); worker.onmessage = () => fn(); worker.onerror = () => { if (worker) { worker.terminate(); worker = null; plain(); } };
  } catch (e) { worker = null; plain(); }
  return { stop() { if (worker) worker.terminate(); worker = null; if (timer) clearInterval(timer); timer = 0; if (url) URL.revokeObjectURL(url); url = ''; } };
}
