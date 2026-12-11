// Warm-up: draw everything once, out of sight, before the game is shown.
//
// The browser prepares a shader (a small program for the graphics card) and uploads each picture the first time
// something is drawn. If that first time is in the middle of play (the first slash, the first KO), the game stops
// for a moment. This draws every object once while the loading screen is still up, so nothing is new later.
//
//   await warmUp(renderer, scene, camera, draw, extras)
//   draw   the game's own draw function (with its post-processing), called twice
//   extras objects the game only makes when they are needed (one slash, one KO); shown once, then taken away
//
// Objects made here stay in memory on purpose: as long as one material uses a shader, three.js keeps it compiled.
export async function warmUp(renderer, scene, camera, draw, extras = []) {
  extras.forEach(o => scene.add(o));
  const shown = [], culled = [];
  scene.traverse(o => {
    if (!o.visible) { shown.push(o); o.visible = true; }
    if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; }
  });
  if (renderer.compileAsync) await renderer.compileAsync(scene, camera);   // three.js r158+: compiles without freezing the page
  else renderer.compile(scene, camera);
  scene.traverse(o => [o.material].flat().forEach(m => {
    if (!m) return;
    for (const v of [...Object.values(m), ...Object.values(m.uniforms || {}).map(u => u && u.value)]) if (v && v.isTexture && v.image) renderer.initTexture(v);
  }));
  draw();                                   // one real frame: shadows and post-processing get ready too
  shown.forEach(o => (o.visible = false));
  culled.forEach(o => (o.frustumCulled = true));
  extras.forEach(o => o.parent && o.parent.remove(o));
  draw();                                   // the normal frame, drawn straight after, is the one that is shown
}
