// 共用零件（2026-12-01 從各頁面搬出來；演算法沒改，畫面和原本一模一樣）
// 拉絲不鏽鋼（電梯的牆、門、門框；走廊的燈槽、收邊）：非常細、對比很低的直紋＋幾道長長的淡刮痕，表面是緞面
import * as THREE from 'three';
import { mulberry, vnoise, mix, canvasTex, normalTex, rep } from '../tex.js';

const cache = new Map();
// 拉絲紋貼圖（顏色、粗糙度、凹凸）。S＝邊長像素：電梯用 1024，走廊用 512（載入快一點）
export function steelTextures(S = 1024) {
  if (cache.has(S)) return cache.get(S);
  const r = mulberry(21);
  const fine = new Float32Array(S).map(() => r()), line = new Float32Array(S);
  for (let y = 0; y < S; y++) line[y] = fine[y] * 0.6 + (fine[(y + 1) % S] + fine[(y + S - 1) % S]) * 0.2;   // 每一「列」一個值＝一條拉絲紋
  const scratch = new Float32Array(S);
  for (let k = 0; k < 40; k++) { const y = (r() * S) | 0, w = 1 + ((r() * 2) | 0), a = 0.4 + r() * 0.6; for (let i = 0; i < w; i++) scratch[(y + i) % S] = Math.max(scratch[(y + i) % S], a); }
  const along = vnoise(S, 6, r);   // 沿著紋路方向的深淺起伏（很淡）
  const v = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) v[y * S + x] = line[y] * 0.75 + scratch[y] * 0.35 * along[y * S + x] + along[y * S + x] * 0.15;
  // 做舊（2026-11-27 使用者：照 Runway 那張）：不是一大塊一塊的斑，而是細細的髒線——零星的短刮痕、沿著拉絲方向的淡污漬
  // 貼圖會轉 90 度貼上去，所以這裡的「直欄」＝牆上的橫向短痕
  const grime = new Float32Array(S * S);
  for (let k = 0; k < 22; k++) {   // 零星的細刮痕（太多會像下雨，只留幾道）
    const x0 = (r() * S) | 0, y0 = (r() * S) | 0, len = 60 + ((r() * 200) | 0), wd = 1, a = 0.3 + r() * 0.5;
    for (let j = 0; j < len; j++) for (let i = 0; i < wd; i++) {
      const fade = Math.sin(Math.PI * j / len);
      const idx = ((y0 + j) % S) * S + ((x0 + i) % S); grime[idx] = Math.max(grime[idx], a * fade);
    }
  }
  const streak = vnoise(S, 3, r);   // 沿著拉絲方向很淡的深淺（像擦過的痕跡）
  const col = canvasTex(S, S, (x, y) => {
    const i = y * S + x, k = (222 + 9 * v[i]) * (1 - 0.12 * grime[i]) * (0.95 + 0.05 * streak[y * S + (x >> 5)]);
    return [k + 1, k, k - 2];
  }, true);   // 冷一點的銀灰＋細髒線
  // 真實感：手摸過的地方（淡淡的指紋、擦拭痕）比較亮滑；鋼板本身有很大、很緩的不平，倒影會微微扭
  const smudge = mix(S, [[vnoise(S, 5, r), 0.6], [vnoise(S, 13, r), 0.4]]);
  const rgh = canvasTex(S, S, (x, y) => { const k = (0.42 + 0.06 * v[y * S + x]) * 255; return [k, k, k]; });   // Runway 畫面的鋼板是柔和的緞面，倒影不銳利   // 2026-11-27 使用者：不要做舊斑駁，參考圖的金屬是亮的 → 拿掉手摸痕
  const warp = mix(S, [[vnoise(S, 2, r), 0.65], [vnoise(S, 5, r), 0.35]]);
  const hv = new Float32Array(S * S); for (let i = 0; i < hv.length; i++) hv[i] = v[i] * (0.05 / 0.3) + warp[i] * 2.5;   // 鋼板不平只留一點點，倒影不會一塊一塊
  const nrm = normalTex(hv, S, 0.6);
  const t = { col, rgh, nrm }; cache.set(S, t); return t;
}
// 一塊拉絲不鏽鋼材質：rx、ry＝貼圖重複次數，rot＝拉絲方向；opts 可以覆蓋顏色、粗糙度、envMap 等
export function steelMaterial(tex, rx, ry, rot, opts = {}) {
  return new THREE.MeshPhysicalMaterial({ color: 0xa8b4bf, metalness: 1, roughness: 1,
    map: rep(tex.col, rx, ry, rot), roughnessMap: rep(tex.rgh, rx, ry, rot), normalMap: rep(tex.nrm, rx, ry, rot),
    normalScale: new THREE.Vector2(0.3, 0.3), anisotropy: 0.75, anisotropyRotation: 0, envMapIntensity: 1.25, ...opts });
}
