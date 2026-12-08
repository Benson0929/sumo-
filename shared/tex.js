// 共用零件（2026-12-01 從各頁面搬出來；演算法沒改，畫面和原本一模一樣）
// 程式產生貼圖的小工具：亂數、可無縫重複的雜訊、混合、畫成貼圖、高度→法線、重複貼圖
import * as THREE from 'three';

export function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// 可無縫重複的雜訊（value noise）：cells＝一邊切幾格
export function vnoise(size, cells, rand) {
  const g = new Float32Array(cells * cells).map(() => rand()), out = new Float32Array(size * size);
  const sm = t => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const fx = x / size * cells, fy = y / size * cells, x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = sm(fx - x0), ty = sm(fy - y0), x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
    const a = g[y0 * cells + x0], b = g[y0 * cells + x1], c = g[y1 * cells + x0], d = g[y1 * cells + x1];
    out[y * size + x] = (a + (b - a) * tx) + ((c + (d - c) * tx) - (a + (b - a) * tx)) * ty;
  }
  return out;
}
export function mix(size, layers) {   // layers：[[陣列, 權重], ...] → 正規化到 0～1
  const out = new Float32Array(size * size); let lo = 1e9, hi = -1e9;
  for (let i = 0; i < out.length; i++) { let v = 0; for (const [a, w] of layers) v += a[i] * w; out[i] = v; lo = Math.min(lo, v); hi = Math.max(hi, v); }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo || 1);
  return out;
}
export function canvasTex(w, h, fn, srgb) {   // fn(x, y) → [r, g, b]（0～255）
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, gg, b] = fn(x, y), i = (y * w + x) * 4;
    im.data[i] = r; im.data[i + 1] = gg; im.data[i + 2] = b; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export function normalTex(hgt, size, strength) {   // 從高度圖算出凹凸（法線）貼圖
  const H = (x, y) => hgt[((y + size) % size) * size + ((x + size) % size)];
  return canvasTex(size, size, (x, y) => {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1);
    return [(-dx / l * 0.5 + 0.5) * 255, (dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255];
  });
}

export const rep = (t, x, y, rot = 0) => { const c = t.clone(); c.needsUpdate = true; c.repeat.set(x, y); c.rotation = rot; c.center.set(0.5, 0.5); return c; };
