// 共用零件（2026-12-01 從各頁面搬出來；演算法沒改，畫面和原本一模一樣）
// 擂台的紅色榻榻米（比賽的擂台、出場前走廊的牆）：
//   草蓆的掃描貼圖（ambientCG Tatami001，CC0）染成紅色，加上程式算的草紋、編織線、散落草稈、磨損、破損、縫線
//   參數：磨損 0.14、雜亂 0.6、每塊 64 條草紋、布邊佔 5%、6 段鼓起（= 擂台預設值）
import * as THREE from 'three';

export const MAT_WAVES = 6, RIBS = 64, HERI = 0.05, TATAMI_BUMP = 1.1, TATAMI_ROUGH = 0.6;
const A = f => new URL('../../assets/tatami/' + f, import.meta.url).href;   // 貼圖路徑（不管哪個資料夾的頁面用都找得到）

// 布邊（heri）的織紋：深色底上一排排暗金色的菱形小紋，加上使用過的痕跡
export function makeHeriTex() {                                    // 榻榻米布邊的織紋：深色底上一排排暗金色的菱形小紋，加上使用過的痕跡
  const W = 1024, H = 64, cv = document.createElement('canvas'); cv.width = W; cv.height = H;   // 很長的一條（32 個菱形），每一段的磨損都不一樣
  const c = cv.getContext('2d');
  c.fillStyle = '#0b0b10'; c.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 2) { c.fillStyle = y % 4 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.25)'; c.fillRect(0, y, W, 1); }   // 布的織線
  const dia = (x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); c.fill(); };
  for (let i = 0; i < W / 32; i++) {
    const x = 16 + i * 32;
    dia(x, 32, 11, '#6f5621'); dia(x, 32, 7, '#0b0b10'); dia(x, 32, 3.2, '#8a6c2a');
    dia(x + 16, 12, 3, '#4d3c18'); dia(x + 16, 52, 3, '#4d3c18');
  }
  c.fillStyle = '#5b4619'; c.fillRect(0, 3, W, 1.5); c.fillRect(0, H - 4.5, W, 1.5);      // 上下各一條細金線
  // ---- 磨損（強度跟著「磨損的明顯程度」）----
  const k = Math.min(2.2, 0.14 / 0.14);              // 1 = 預設的磨損程度
  if (k > 0.01) {
    let sd = 733; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    // 刮痕：斜斜的淺色細線
    c.lineCap = 'round';
    for (let i = 0; i < 150 * k; i++) {
      const x = rnd() * W, y = rnd() * H, len = 6 + rnd() * 26, a = (rnd() - 0.5) * 1.4;
      c.strokeStyle = `rgba(190,178,160,${(0.06 + rnd() * 0.16) * Math.min(1.4, k)})`; c.lineWidth = 0.5 + rnd() * 0.9;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); c.stroke();
    }
    const mkN = (rx, ry) => { const g = new Float32Array(rx * ry); for (let i = 0; i < g.length; i++) g[i] = rnd();   // 平滑的亂數場 0 ~ 1（左右可以無縫接起來）
      return (x, y) => { const fx = x / W * rx, fy = Math.min(ry - 1.001, y / H * (ry - 1)), x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const i0 = x0 % rx, i1 = (x0 + 1) % rx; return (g[y0 * rx + i0] * (1 - sx) + g[y0 * rx + i1] * sx) * (1 - sy) + (g[(y0 + 1) * rx + i0] * (1 - sx) + g[(y0 + 1) * rx + i1] * sx) * sy; }; };
    const nBig = mkN(14, 3), nMid = mkN(60, 5), nFine = mkN(400, 24);
    const im = c.getImageData(0, 0, W, H), d = im.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const q = (y * W + x) * 4, big = nBig(x, y), mid = nMid(x, y), fine = nFine(x, y);
      // 褪色：一片一片不規則的地方，黑色變成灰撲撲的褐色，金色的紋樣也被磨淡
      const fade = Math.max(0, Math.min(1, (big * 0.65 + mid * 0.35 - 0.44) * 3.2)) * Math.min(1, 0.8 * k) * (0.75 + fine * 0.5);
      // 邊緣：布邊的兩側最常被踩、被掃，磨得比中間嚴重，線頭露出來
      const eg = Math.min(y, H - 1 - y), edge = eg < 7 ? (1 - eg / 7) * (0.3 + mid * 0.7) * Math.min(1, 0.8 * k) : 0;
      const w = Math.min(0.85, fade + edge);
      d[q] += (74 + fine * 26 - d[q]) * w; d[q + 1] += (66 + fine * 22 - d[q + 1]) * w; d[q + 2] += (58 + fine * 18 - d[q + 2]) * w;
      // 磨穿的小洞：最嚴重的幾個點露出底下的草色
      const hole = Math.max(0, Math.min(1, (big * 0.5 + mid * 0.5 - (0.86 - 0.05 * Math.min(2, k))) * 14)) * (fine > 0.35 ? 1 : 0.3);
      if (hole > 0) { d[q] += (150 - d[q]) * hole * 0.8; d[q + 1] += (116 - d[q + 1]) * hole * 0.8; d[q + 2] += (74 - d[q + 2]) * hole * 0.8; }
    }
    c.putImageData(im, 0, 0);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8; return t;
}

// 產生榻榻米的三張貼圖（顏色、凹凸、粗糙度）；回傳 Promise → { map, normalMap, roughnessMap }（讀不到掃描貼圖時是 null）
export function loadTatamiTextures() {
  const load = url => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });
  return Promise.all([load(A('color.jpg')), load(A('normal.jpg')), load(A('roughness.jpg'))]).then(([img, nImg, rImg]) => {
    if (!img) return null;
    const N = 1024, n = N * N;
    const pixels = im => { const cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d'); c.drawImage(im, 0, 0, N, N); return c.getImageData(0, 0, N, N).data; };
    const raw = pixels(img), nRaw = nImg ? pixels(nImg) : null, rRaw = rImg ? pixels(rImg) : null;
    let rMean = 0; if (rRaw) { for (let k = 0; k < n; k++) rMean += rRaw[k * 4]; rMean /= n * 255; }
    const inHeriRow = new Uint8Array(N);
    // 磨損：幾片不規則的區域，磨得多的地方顏色淺一點、表面比較光滑；另外有幾處小小的深色污漬
    const wear = new Float32Array(n);
    { let ws = 77; const wr = () => (ws = (ws * 16807) % 2147483647) / 2147483647;
      const blob = (cx, cy, r, amt) => { const r2 = r * r; for (let y = Math.max(0, cy - r | 0); y < Math.min(N, cy + r | 0); y++) for (let x = Math.max(0, cx - r | 0); x < Math.min(N, cx + r | 0); x++) { const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy); if (d2 < r2) { const f = 1 - d2 / r2; wear[y * N + x] += amt * f * f; } } };
      for (let i = 0; i < 9; i++) blob(wr() * N, wr() * N, 90 + wr() * 170, 0.14 * (0.5 + wr() * 0.5));          // 淺色的磨損
      for (let i = 0; i < 2; i++) blob(wr() * N, wr() * N, 16 + wr() * 26, -0.14 * (0.4 + wr() * 0.3));        // 深色的小污漬（少量、淡淡的）
    }
    let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const H = new Float32Array(n), C = new Float32Array(n * 3), R = new Float32Array(n);
    const ribPx = N / RIBS, border = Math.round(N * HERI);
    const ribVar = Array.from({ length: RIBS + 3 }, () => (rnd() - 0.5) * 0.12);
    // ---- 手工草蓆的不規則感（強度 = 0.6，0 = 整齊平整）----
    //   草條彎彎曲曲、粗細高低不一；表面有大片的起伏；編織的線斜斜地一上一下穿過草條；到處有翹起來的零散草稈
    const MESS = 0.6;
    const mkNoise = res => {                               // 平滑的亂數場（可無縫重複）：回傳 -1 ~ 1
      const g = new Float32Array(res * res); for (let i = 0; i < g.length; i++) g[i] = rnd() * 2 - 1;
      return (x, y) => {
        const fx = x / N * res, fy = y / N * res, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), i0 = (x0 % res + res) % res, j0 = (y0 % res + res) % res, i1 = (i0 + 1) % res, j1 = (j0 + 1) % res;
        return (g[j0 * res + i0] * (1 - sx) + g[j0 * res + i1] * sx) * (1 - sy) + (g[j1 * res + i0] * (1 - sx) + g[j1 * res + i1] * sx) * sy;
      };
    };
    const nWarp = mkNoise(20), nWarp2 = mkNoise(48), nFine = mkNoise(120), nLump = mkNoise(5), nLump2 = mkNoise(13), nTear = mkNoise(11);
    const ribH = Array.from({ length: RIBS + 3 }, () => 0.72 + rnd() * 0.5);          // 每一條草的高度（粗細）不同
    const ribPhase = Array.from({ length: RIBS + 3 }, () => rnd() * 6.28);
    // 零散的草稈：亮的（翹起來、反光）畫在紅色通道，暗的（縫隙、陰影）畫在綠色通道
    const strawCv = document.createElement('canvas'); strawCv.width = strawCv.height = N;
    const stc = strawCv.getContext('2d'); stc.fillStyle = '#000'; stc.fillRect(0, 0, N, N); stc.globalCompositeOperation = 'lighter'; stc.lineCap = 'round';
    for (let i = 0; i < 2600; i++) {
      const x = rnd() * N, y = border + rnd() * (N - 2 * border), len = 18 + rnd() * 110, ang = (rnd() - 0.5) * (rnd() < 0.2 ? 2.2 : 0.7), bright = rnd() < 0.8;
      stc.strokeStyle = bright ? `rgba(255,0,0,${0.4 + rnd() * 0.6})` : `rgba(0,255,0,${0.35 + rnd() * 0.6})`; stc.lineWidth = 1 + rnd() * 2.6;
      stc.beginPath(); stc.moveTo(x, y); stc.quadraticCurveTo(x + Math.cos(ang) * len * 0.5 + (rnd() - 0.5) * 8, y + Math.sin(ang) * len * 0.5 + (rnd() - 0.5) * 8, x + Math.cos(ang) * len, y + Math.sin(ang) * len); stc.stroke();
    }
    const straw = stc.getImageData(0, 0, N, N).data;
    const threadGap = N / 22 * 2.6, threadW = 4.5;      // 間隔越大，白色的編織線越少                // 編織線：間隔、粗細（像素）
    for (let y = 0; y < N; y++) {
      const ph = (y % ribPx) / ribPx;                       // 0 ~ 1：一條草紋從邊到邊
      const rib = Math.pow(Math.sin(Math.PI * ph), 0.8);    // 中間鼓起、條與條之間凹下
      const ribTone = ribVar[Math.floor(y / ribPx)];        // 每一條草的顏色略有不同（天然材料）
      const inHeri = y < border || y >= N - border; inHeriRow[y] = inHeri ? 1 : 0;
      for (let x = 0; x < N; x++) {
        const k = y * N + x, l = (0.3 * raw[k * 4] + 0.59 * raw[k * 4 + 1] + 0.11 * raw[k * 4 + 2]) / 255;
        if (inHeri) {                                       // 黑布邊：細布紋
          const cloth = ((x >> 1) + (y >> 1)) % 2 ? 0.02 : -0.02;
          H[k] = 0.55 + cloth + (rnd() - 0.5) * 0.02;
          const c = 0.012 + cloth * 0.12 + (rnd() - 0.5) * 0.004;
          C[k * 3] = c; C[k * 3 + 1] = c; C[k * 3 + 2] = c * 1.15; R[k] = 0.97;
        } else {
          const d = (l - 0.62) * 2.2;                       // 原本掃描的細編織
          let ribV = rib, toneV = ribTone, thr = 0, sL = 0, sD = 0, lump = 0;
          if (MESS > 0.001) {
            // 草條彎曲：把「這個點屬於哪一條草」的位置上下扭動，草條就會彎、會擠在一起、會岔開
            const yw = y + MESS * ribPx * (nWarp(x, y) * 0.9 + nWarp2(x, y) * 0.8 + nFine(x, y) * 0.35 + Math.sin(x * 0.012 + ribPhase[Math.floor(y / ribPx)]) * 0.25);
            const ri = Math.max(0, Math.min(RIBS + 1, Math.floor(yw / ribPx) + 1)), ph2 = yw / ribPx - Math.floor(yw / ribPx);
            const hh = 1 + (ribH[ri] - 1) * MESS;
            ribV = Math.pow(Math.sin(Math.PI * ph2), 0.8) * hh; toneV = ribVar[ri] * (1 + MESS);
            lump = (nLump(x, y) * 0.5 + nLump2(x, y) * 0.22) * MESS;          // 大片的高低起伏
            // 編織線：斜斜地走，每隔一條草才露出來（一上一下），所以看起來是一段一段斜的短線
            const u = x * 0.42 + yw + nWarp2(y, x) * 2.5 * MESS, ti = Math.floor(u / threadGap), tp = u - ti * threadGap;   // 線的走向：斜斜的、比較接近草條的方向，所以每一段露出來的線是長長的斜線
            if (tp < threadW && ((ri + ti) & 1) === 0) { const e = 1 - Math.abs(tp / threadW * 2 - 1); thr = Math.min(1, e * 2.2) * Math.min(1, Math.sin(Math.PI * ph2) * 2.2) * Math.min(1, MESS * 1.3); }
            sL = straw[k * 4] / 255 * MESS; sD = straw[k * 4 + 1] / 255 * MESS;
            // 破損：一塊一塊不規則的地方草稈斷掉、脫落，露出底下深色的草芯；破口的邊緣是翹起來的斷草（比較亮）
            const tn = nTear(x, y) * 0.7 + nWarp2(x, y) * 0.3, tear = Math.max(0, Math.min(1, (tn - (0.74 - 0.2 * Math.min(1.4, MESS))) / 0.12));   // 門檻越高，破損的深色缺口越少
            if (tear > 0) { const rim = tear * (1 - tear) * 4; sD = Math.min(1.6, sD + tear * 0.85); sL += rim * 0.9; ribV *= 1 - tear * 0.7; }
          }
          // 縫線：把草蓆勒出一段一段的鼓起（和墊子的波浪對齊）；縫線的位置凹下去、顏色深（不畫白色的線）
          { const fr = x / N * MAT_WAVES, dv = Math.abs(fr - Math.round(fr)) * (N / MAT_WAVES);
            if (dv < 7) { const e = 1 - dv / 7; lump -= e * 0.55; sD += e * 0.5; } }
          H[k] = ribV * 0.7 + d * 0.45 + lump + thr * 0.5 + sL * 0.42 - sD * 0.3;
          const v = Math.max(0, Math.min(1.3, 0.4 + ribV * 0.32 + d * 0.65 + toneV + wear[k] + lump * 0.22 + sL * 0.5 - sD * 0.24));
          // 紅色草蓆；編織線是褪色的淺色線
          C[k * 3] = 0.5 * v * (1 - thr) + 0.7 * thr; C[k * 3 + 1] = 0.035 * v * (1 - thr) + 0.36 * thr; C[k * 3 + 2] = 0.025 * v * (1 - thr) + 0.29 * thr;
          R[k] = 0.96 - Math.min(1, ribV) * 0.16 - sL * 0.12 + thr * 0.03;    // 鼓起的地方稍微有光澤（草的自然光澤，不像塑膠）
          if (rRaw) R[k] += (rRaw[k * 4] / 255 - rMean) * TATAMI_ROUGH;
          R[k] -= Math.max(0, wear[k]) * 0.9;                 // 磨過的地方比較光滑   // 掃描的粗糙度：每一根草的光澤略有不同
        }
      }
    }
    // 布邊內側：一條細細的壓線陰影
    for (const yb of [border, N - border - 1]) for (let x = 0; x < N; x++) { const k = yb * N + x; H[k] -= 0.3; }
    const mk = fill => { const cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d'); const im = c.createImageData(N, N); fill(im.data); c.putImageData(im, 0, 0); return cv; };
    const colCv = mk(d => { for (let k = 0; k < n; k++) { d[k * 4] = Math.min(255, Math.pow(C[k * 3], 1 / 2.2) * 255); d[k * 4 + 1] = Math.min(255, Math.pow(C[k * 3 + 1], 1 / 2.2) * 255); d[k * 4 + 2] = Math.min(255, Math.pow(C[k * 3 + 2], 1 / 2.2) * 255); d[k * 4 + 3] = 255; } });
    const nrmCv = mk(d => {                                 // 高度 → 法線（凹凸）
      const S = 2.6;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const k = y * N + x;
        const dx = (H[y * N + Math.min(N - 1, x + 1)] - H[y * N + Math.max(0, x - 1)]) * S;
        const dy = (H[Math.min(N - 1, y + 1) * N + x] - H[Math.max(0, y - 1) * N + x]) * S;
        let nx = -dx, ny = dy, nz = 1;
        if (nRaw && !inHeriRow[y]) {                         // 疊上掃描的凹凸：草蓆一根一根編織的細節（布邊不套用）
          nx += (nRaw[k * 4] / 255 * 2 - 1) * TATAMI_BUMP; ny += (nRaw[k * 4 + 1] / 255 * 2 - 1) * TATAMI_BUMP;
        }
        const L = Math.hypot(nx, ny, nz);
        d[k * 4] = (nx / L * 0.5 + 0.5) * 255; d[k * 4 + 1] = (ny / L * 0.5 + 0.5) * 255; d[k * 4 + 2] = (nz / L * 0.5 + 0.5) * 255; d[k * 4 + 3] = 255;
      }
    });
    const rghCv = mk(d => { for (let k = 0; k < n; k++) { const r = Math.max(0, Math.min(1, R[k])) * 255; d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = r; d[k * 4 + 3] = 255; } });
    const tex = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    return { map: tex(colCv, true), normalMap: tex(nrmCv), roughnessMap: tex(rghCv) };
  });
}
