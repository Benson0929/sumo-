// Warm-up: draw everything once, out of sight, before the game is shown.
// （2026-12-12 整合自 Bruno 的 PR #1。本機實測：載入畫面消失那一刻原本卡 1.7–2 秒，是鬥士貼圖第一次上傳；第一刀卡 0.3 秒、第一次擊倒卡 0.13–1.5 秒）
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
  // 2026-12-12：編譯最多等 10 秒（萬一顯示卡驅動一直不回報完成，也不會卡在載入畫面；沒編完的到時候畫第一格時再編）
  if (renderer.compileAsync) await Promise.race([renderer.compileAsync(scene, camera), new Promise(r => setTimeout(r, 10000))]);   // three.js r158+: compiles without freezing the page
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
