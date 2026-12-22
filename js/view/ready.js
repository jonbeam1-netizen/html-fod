// Get the shaders of a scene ready without a hitch. three's own compileAsync never comes back (and throws) when one of the materials is thrown away while it waits, as gear is when it changes.
/** Resolves when every material that is still in use can be drawn, after 4 seconds at the latest. */
export function shadersReady(R, scene, cam) {
  const l = [...R.compile(scene, cam)], t0 = performance.now();
  return new Promise((ok) => { const look = () => { const wait = performance.now() - t0 < 4000 && l.some((m) => { const p = R.properties.get(m).currentProgram; return p && !p.isReady(); }); if (wait) setTimeout(look, 10); else ok(); }; look(); });
}
