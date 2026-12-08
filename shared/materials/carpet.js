// 共用零件（2026-12-01 從各頁面搬出來；演算法沒改，畫面和原本一模一樣）
// 紅地毯（電梯、走廊）：鮮豔的朱紅色短絨地毯——一叢叢毛團＋單根纖維＋絨毛倒向的大片深淺
import { mulberry, vnoise, mix, canvasTex, normalTex } from '../tex.js';

const cache = new Map();
// S＝邊長像素（電梯 2048，走廊 1024）；毛團的格數跟著 S 等比例，所以兩種大小看起來是同一塊地毯
export function carpetTextures(S = 2048) {
  if (cache.has(S)) return cache.get(S);
  // 一張貼圖＝1 公尺見方、2048 像素（每像素約 0.5mm）：一叢叢約 3mm 的毛團（細胞雜訊）＋單根纖維的亂點＋
  // 絨毛倒向不同造成的大片深淺（10～30cm 的色塊，真的絨布地毯一定有）
  const r = mulberry(7), G = Math.round(330 * S / 2048);
  const pts = new Float32Array(G * G * 2).map(() => r());
  const tuft = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const fx = x / S * G, fy = y / S * G, cx = Math.floor(fx), cy = Math.floor(fy);
    let d1 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const gx = (cx + i + G) % G, gy = (cy + j + G) % G, k = (gy * G + gx) * 2;
      const dx = cx + i + pts[k] - fx, dy = cy + j + pts[k + 1] - fy, d = dx * dx + dy * dy;
      if (d < d1) d1 = d;
    }
    tuft[y * S + x] = 1 - Math.min(1, Math.sqrt(d1) * 1.25);   // 毛團中間高、邊緣低
  }
  const fiber = new Float32Array(S * S).map(() => r());
  const h = mix(S, [[tuft, 0.55], [fiber, 0.3], [vnoise(S, 64, r), 0.15]]);
  const nap = mix(S, [[vnoise(S, 4, r), 0.55], [vnoise(S, 9, r), 0.3], [vnoise(S, 22, r), 0.15]]);   // 絨毛倒向的大色塊
  const map = canvasTex(S, S, (x, y) => {
    const i = y * S + x, k = (0.74 + 0.4 * h[i]) * (0.86 + 0.26 * nap[i]);
    return [Math.min(255, 150 * k), 18 * k * (0.9 + 0.2 * h[i]), 24 * k];   // Runway 參考：深的酒紅色絨毯   // 參考照的朱紅（偏橘的紅），在電梯的光下要看起來是亮紅不是暗紅
  }, true);
  const nrm = normalTex(h, S, 3.2);
  const rgh = canvasTex(S, S, (x, y) => { const v = (0.86 + 0.14 * fiber[y * S + x]) * 255; return [v, v, v]; });
  const t = { map, nrm, rgh }; cache.set(S, t); return t;
}
