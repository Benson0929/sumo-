// 膨脹金屬 logo（2026-12-01 使用者設計：寬字距的古典襯線字「SUMO」，下面小一號的「77」）
// ui/logo.html（展示頁）和 arrival.html（地下室盡頭的招牌）共用同一個形狀
// 做法：把字畫在畫布上 → 整個字往外長胖 GROW 像素（細襯線、尖角變圓）→ 算每一點離邊緣多遠 →
//       邊緣薄、中間鼓起（圓弧斷面）→ 前後各一面，合成一個實心、像充氣的字
// 字型：Cinzel 700（和 Trajan 同一類的羅馬碑文字，免費授權 OFL）；頁面要先載入 Google Fonts 的 Cinzel
import * as THREE from 'three';

export const CW = 1800, CH = 820;   // 畫布大小（像素）
export const GROW = 9;              // 2026-12-01 使用者：不要那麼瘦長 → 字往外長胖幾像素
const R = 40;                       // 鼓起的半徑（像素）≈ 粗筆畫的一半

function drawMask() {
  const c = document.createElement('canvas'); c.width = CW; c.height = CH; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, CW, CH); g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  const line = (txt, size, spacing, y) => {   // 寬字距：一個字一個字排
    g.font = `700 ${size}px Cinzel, "Trajan Pro", "Times New Roman", serif`;
    const ws = [...txt].map(ch => g.measureText(ch).width), total = ws.reduce((a, b) => a + b, 0) + spacing * (txt.length - 1);
    let x = (CW - total) / 2;
    [...txt].forEach((ch, i) => { g.fillText(ch, x, y); x += ws[i] + spacing; });
  };
  line('SUMO', 330, 80, 440);
  line('77', 165, 55, 700);
  return g.getImageData(0, 0, CW, CH).data;
}
// 歐幾里得距離（Felzenszwalb）：flag＝1 的點離最近的 0 有多遠（像素）
function edt(flag) {
  const INF = 1e12, d = new Float64Array(CW * CH), n = Math.max(CW, CH), f = new Float64Array(n), o = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let i = 0; i < CW * CH; i++) d[i] = flag[i] ? INF : 0;
  const pass = (len) => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) { let s; do { const p = v[k]; s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p); if (s <= z[k]) k--; else break; } while (k >= 0); k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
    k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const p = v[k]; o[q] = (q - p) * (q - p) + f[p]; } };
  for (let x = 0; x < CW; x++) { for (let y = 0; y < CH; y++) f[y] = d[y * CW + x]; pass(CH); for (let y = 0; y < CH; y++) d[y * CW + x] = o[y]; }
  for (let y = 0; y < CH; y++) { for (let x = 0; x < CW; x++) f[x] = d[y * CW + x]; pass(CW); for (let x = 0; x < CW; x++) d[y * CW + x] = Math.sqrt(o[x]); }
  return d;
}

// 字的形狀（只算一次）：inside＝在字裡面，dist＝離邊緣多遠
let shapeCache = null;
export async function logoShape() {
  if (shapeCache) return shapeCache;
  await document.fonts.load('700 300px Cinzel');
  const px = drawMask(), inside = new Uint8Array(CW * CH);
  for (let i = 0; i < CW * CH; i++) inside[i] = px[i * 4] > 127 ? 1 : 0;
  const outside = new Uint8Array(CW * CH); for (let i = 0; i < CW * CH; i++) outside[i] = inside[i] ? 0 : 1;
  const dOut = edt(outside); for (let i = 0; i < CW * CH; i++) if (dOut[i] <= GROW) inside[i] = 1;   // 圓形往外擴
  shapeCache = { inside, dist: edt(inside) };
  return shapeCache;
}

// 膨脹的實心幾何：width＝整個畫布的世界寬度；puff＝鼓起的倍數
// 2026-12-01 使用者定案：膨脹 0.6 倍
export function logoGeometry(shape, { width = 9, puff = 0.6 } = {}) {
  const { inside, dist } = shape, WORLD = width / CW;
  let h = new Float32Array(CW * CH);
  for (let i = 0; i < CW * CH; i++) if (inside[i]) { const t = Math.min(1, dist[i] / R); h[i] = R * Math.sqrt(1 - (1 - t) * (1 - t)); }
  for (let it = 0; it < 6; it++) {   // 模糊幾次：筆畫中線不會有折痕、側面反光不會一條條
    const o = new Float32Array(CW * CH);
    for (let y = 1; y < CH - 1; y++) for (let x = 1; x < CW - 1; x++) { const i = y * CW + x; if (!inside[i]) continue;
      let s = 0, c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = i + dy * CW + dx; if (inside[j]) { s += h[j]; c++; } }
      o[i] = dist[i] <= 1.2 ? 0 : s / c; }
    h = o;
  }
  // 邊緣那一圈再多抹幾次：離邊緣的距離是一格一格算的（1、1.4、2、2.2…），高度會一階一階，側面就出現一條條直紋
  for (let it = 0; it < 12; it++) {
    const o = h.slice();
    for (let y = 1; y < CH - 1; y++) for (let x = 1; x < CW - 1; x++) { const i = y * CW + x; if (!inside[i] || dist[i] > R * 0.7 || dist[i] <= 1.2) continue;
      let s2 = 0, c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = i + dy * CW + dx; if (inside[j]) { s2 += h[j]; c++; } }
      o[i] = s2 / c; }
    h = o;
  }
  // 輪廓的鋸齒：靠近邊緣的點，把它的平面位置和周圍的點平均幾次——像素格子切出來的一階一階會被抹順（側面就不會有一條條橫紋）
  const PX = new Float32Array(CW * CH), PY = new Float32Array(CW * CH), EDGE = R * 0.6;
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) { PX[y * CW + x] = x; PY[y * CW + x] = y; }
  for (let it = 0; it < 6; it++) {
    const nx = PX.slice(), ny = PY.slice();
    for (let y = 1; y < CH - 1; y++) for (let x = 1; x < CW - 1; x++) { const i = y * CW + x; if (!inside[i] || dist[i] > EDGE) continue;
      let sx = 0, sy = 0, c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = i + dy * CW + dx; if (inside[j]) { sx += PX[j]; sy += PY[j]; c++; } }
      nx[i] = sx / c; ny[i] = sy / c; }
    PX.set(nx); PY.set(ny);
  }
  const idx = new Int32Array(CW * CH).fill(-1), pos = [];
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) { const i = y * CW + x; if (!inside[i]) continue;
    idx[i] = pos.length / 3; pos.push((PX[i] - CW / 2) * WORLD, (CH / 2 - PY[i]) * WORLD, h[i] * WORLD * puff); }
  const nF = pos.length / 3; for (let k = 0; k < nF; k++) pos.push(pos[k * 3], pos[k * 3 + 1], -pos[k * 3 + 2]);
  const ind = [];
  for (let y = 0; y < CH - 1; y++) for (let x = 0; x < CW - 1; x++) {
    const a = idx[y * CW + x], b = idx[y * CW + x + 1], c = idx[(y + 1) * CW + x], d = idx[(y + 1) * CW + x + 1];
    if (a >= 0 && b >= 0 && c >= 0) { ind.push(a, c, b); ind.push(a + nF, b + nF, c + nF); }
    if (b >= 0 && c >= 0 && d >= 0) { ind.push(b, c, d); ind.push(b + nF, d + nF, c + nF); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ind); g.computeVertexNormals();
  // 2026-12-01 使用者（圈出 S 的側邊）：前後兩面交接處要圓弧一點 →
  // 靠近輪廓的點，把表面方向慢慢轉成「水平朝外」：前面和後面在交接線上的方向一樣，看起來就是一圈圓滑的側邊，不是一條折線；
  // 朝外的方向用「離邊緣距離」的變化算（隔兩格取樣，順便抹掉像素網格的鋸齒紋）
  const nrm = g.attributes.normal, H = (x, y) => (x < 0 || y < 0 || x >= CW || y >= CH) ? 0 : h[y * CW + x], D = (x, y) => (x < 0 || y < 0 || x >= CW || y >= CH) ? 0 : dist[y * CW + x], ZONE = R * 0.55;
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) { const i = y * CW + x, v = idx[i]; if (v < 0 || dist[i] > ZONE) continue;
    let gx = 0, gy = 0; for (let k = 1; k <= 4; k++) { gx += H(x + k, y) - H(x - k, y); gy += H(x, y + k) - H(x, y - k); }   // 用抹順過的高度算方向（比格子距離平滑）
    const l = Math.hypot(gx, gy); if (l < 1e-6) continue;
    const ex = -gx / l, ey = gy / l;                     // 朝外（畫布的 y 往下、世界的 y 往上）
    const t = dist[i] / ZONE, w = 1 - t * t * (3 - 2 * t);   // 越靠邊越水平
    for (const [vi, sz] of [[v, 1], [v + nF, -1]]) {
      const nx = nrm.getX(vi) * (1 - w) + ex * w, ny = nrm.getY(vi) * (1 - w) + ey * w, nz = nrm.getZ(vi) * (1 - w), L = Math.hypot(nx, ny, nz) || 1;
      nrm.setXYZ(vi, nx / L, ny / L, nz / L);
    }
  }
  nrm.needsUpdate = true;
  return g;
}

// 字形的光暈貼圖（背光招牌：字後面的燈打在牆上那一圈）：白色、模糊過的字形，四周留邊
export function logoHaloTexture(shape, blur = 28) {
  const pad = 120, c = document.createElement('canvas'); c.width = CW + pad * 2; c.height = CH + pad * 2;
  const src = document.createElement('canvas'); src.width = CW; src.height = CH; const sg = src.getContext('2d'), im = sg.createImageData(CW, CH);
  for (let i = 0; i < CW * CH; i++) { const v = shape.inside[i] ? 255 : 0; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
  sg.putImageData(im, 0, 0);
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.filter = `blur(${blur}px)`; g.drawImage(src, pad, pad); g.filter = `blur(${blur * 0.35}px)`; g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.6; g.drawImage(src, pad, pad);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.pad = pad; return t;
}

// 攝影棚環境（膨脹金屬的色澤全靠它）：黑底＋頭頂柔光＋左右直立燈條＋正面一排白燈條（中間留黑縫）＋擂台紅燈條
// 2026-12-01 使用者：要「銀白亮帶＋紅色光澤」的樣子（ui/logo.html 拖動時那樣）→ 地下室的招牌也用這一套
export function logoStudioEnv(renderer) {
  const es = new THREE.Scene(); es.background = new THREE.Color(0x000000);
  const em = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide });
  const P = (w, h, c, k, pos, rot) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), em(c, k)); m.position.set(...pos); m.rotation.set(...rot); es.add(m); };
  // 2026-12-01 使用者：要有銀色但不要這麼亮 → 白光全部降到約 55%
  // 2026-12-01 使用者定案的色澤（「再紅 1.5 倍」那版）：黑底＋白燈條＋正面一大片紅；鏡面金屬靠黑和亮的對比
  P(14, 5, 0xffffff, 1.3, [0, 7, 2], [Math.PI / 2, 0, 0]);          // 頭頂一大片柔光
  P(1.2, 12, 0xffffff, 2.8, [-7, 0, 3], [0, Math.PI / 2.4, 0]);        // 左邊一條直立燈條
  P(0.8, 12, 0xf2f6ff, 2.2, [7, 0, 2], [0, -Math.PI / 2.4, 0]);        // 右邊一條
  P(16, 0.5, 0xffffff, 1.7, [0, -1.5, 8], [0, 0, 0]);                  // 前方一道橫光
  P(16, 0.25, 0xff1a0a, 2.5, [0, -3.5, 7], [0, 0, 0]);               // 一條細細的擂台紅
  P(1.0, 12, 0xcc0010, 2.7, [-3.6, 0, 8.7], [0, Math.PI, 0]); P(1.0, 12, 0xcc0010, 2.7, [3.6, 0, 8.7], [0, Math.PI, 0]);   // 正面兩條紅燈條
  // 2026-12-01 使用者：還是太紅、金屬感不夠 → 正面的紅縮小、調暗，中間夾兩條白燈條、兩旁留黑：字面會映出紅、白、黑交錯，比較像鏡面金屬
  P(13, 12, 0xcc0010, 2.4, [0, 0.5, 9], [0, Math.PI, 0]);             // 正面的紅（字身的紅）
  for (const x of [-2.2, 2.6]) P(0.45, 12, 0xffffff, 2.4, [x, 0.5, 8.8], [0, Math.PI, 0]);   // 夾在紅裡的白燈條（字面上一道道銀白亮帶）
  for (const x of [-11.6, 11.6, -13.8, 13.8]) P(1.0, 10, 0xffffff, 1.9, [x, 0.5, 8.2], [0, Math.PI, 0]);   // 外側白燈條：鼓起的邊緣一圈銀白
  P(18, 1.6, 0xffffff, 1.4, [0, 5.5, 8], [Math.PI * 0.75, 0, 0]);
  // 2026-12-01 使用者：側邊也要有紅光、整個字是一體的 → 但不能整片紅（金屬感會不見）：左右只放幾條細的紅燈條，中間留大段黑
  for (const sx of [-1, 1]) for (const z of [-4, 0.5, 5]) P(0.6, 16, 0xcc0010, 4, [sx * 9.9, 0, z], [0, -sx * Math.PI / 2, 0]);
  const pm = new THREE.PMREMGenerator(renderer); const rt = pm.fromScene(es, 0.015); pm.dispose(); return rt;
}
// 材質：本體是帶一點紅的銀（2026-12-01 使用者：紅色少一點），外面一層透明亮漆
export function logoMaterial(envMap) {
  return new THREE.MeshPhysicalMaterial({ color: 0xe9eaec, metalness: 1, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, envMap, envMapIntensity: 1 });
}
