// 2026-12-14 使用者：兩人都落地站穩後，毛筆英文字 GO 蓋下去，比賽才開始
//   字取自連擊數字同一套毛筆字（dev/brush/letters.png 的 G、O；切字程式在 scratchpad 的 cutgo.swift）→ assets/ui/go_brush.png（白字、透明底、放大 3 倍並把邊緣收銳利）
// 2026-12-14 使用者：GO 做成紅色、放大（筆畫跟原本一樣、不加邊、不做光影）→ 紅 #d8261b、字高＝畫面 42%
// 2026-12-14 使用者（參考影片）：兩個字母要從兩邊跑出來，張力跟效果要強一點
// 2026-12-14 使用者：特效很廉價／出來的時候有白色的光 → 不要白色，改成一樣的紅色、噴濺的墨汁：
//   進場：G 從左、O 從右加速衝進來，後面拖著紅色的筆刷拖痕＋殘影
//   撞上：畫面暗一下（紅字更跳，不閃白）、字壓扁再彈回、畫面震；紅色墨汁從相撞的地方噴出去——
//     大墨點（主墨團＋旁邊的小墨珠＋細細的墨絲）、一大片細墨霧、細長的甩墨線；飛得快的拉長，慢下來就停在畫面上（像墨甩在紙上）
//   停住：字慢慢變大，墨點留著
//   退場：字碎成一塊塊墨往外炸開、再噴一把墨珠，全部淡掉
// 2026-12-14 使用者：墨汁效果再弱一點 → 墨點、墨霧、甩墨線、退場墨珠都減到大約一半，噴的距離縮短、大墨點變小
//   美術規範：只用紅（墨）和黑（暗一下），不用白光；整段一張全螢幕畫布、實際時間播放（約 1.4 秒）
import { S } from '../game/state.js';

const ATLAS = { G: [0, 0, 348, 435], O: [356, 0, 363, 420] };   // [x, y, 寬, 高]；兩個字是同一個放大倍率，底部都留同樣的邊
const KERN = 0.9;                                                // O 往左疊一點（毛筆字的感覺）
const HK = 0.3;                                                  // 字高佔畫面高度的比例；2026-12-14 使用者：「go 也小一點」0.42 → 0.3
const RED = '#d8261b', RED_DK = '#9e140c';
const IN = 0.2, HOLD_END = 1.1, OUT = 0.3, END = HOLD_END + OUT;   // 時間軸（秒）：衝進來／停到幾秒／退場長度

const cv = document.createElement('canvas'); cv.id = 'goBrush';
cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:30;display:none';
document.body.appendChild(cv);
const st = document.createElement('style'); st.textContent = 'body.viewonly #goBrush { display: none !important; }'; document.head.appendChild(st);
const g = cv.getContext('2d');

// ---------------------------------------------------------------- 墨點圖（先畫好幾種，之後縮放旋轉著用）
//   主墨團邊緣不規則（好幾個圓疊）、旁邊散幾顆小墨珠、幾條往外甩的細墨絲；墨的顏色中間亮一點、邊緣深一點（墨積在邊上）
let rs = 4711; const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
function inkTint(c) { const x = c.getContext('2d'); x.globalCompositeOperation = 'source-in';
  const gr = x.createRadialGradient(c.width / 2, c.height / 2, 0, c.width / 2, c.height / 2, c.width / 2); gr.addColorStop(0, RED); gr.addColorStop(0.55, RED); gr.addColorStop(1, RED_DK);
  x.fillStyle = gr; x.fillRect(0, 0, c.width, c.height); return c; }
const SPLATS = Array.from({ length: 8 }, () => {
  const N = 160, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), C = N / 2; x.fillStyle = '#fff';
  for (let i = 0; i < 7; i++) { const a = rnd() * 6.283, r = rnd() * 14; x.beginPath(); x.arc(C + Math.cos(a) * r, C + Math.sin(a) * r, 16 + rnd() * 14, 0, 6.283); x.fill(); }   // 主墨團
  for (let i = 0; i < 4 + rnd() * 5; i++) {   // 墨絲：從主墨團往外、根部粗末端尖，末端一顆小墨珠
    const a = rnd() * 6.283, Ln = 30 + rnd() * 40, w = 2 + rnd() * 4, ca = Math.cos(a), sa = Math.sin(a), px = -sa, py = ca;
    x.beginPath(); x.moveTo(C + px * w, C + py * w); x.lineTo(C + ca * (24 + Ln), C + sa * (24 + Ln)); x.lineTo(C - px * w, C - py * w); x.fill();
    x.beginPath(); x.arc(C + ca * (26 + Ln), C + sa * (26 + Ln), 1.5 + rnd() * 3.5, 0, 6.283); x.fill();
  }
  for (let i = 0; i < 6 + rnd() * 8; i++) { const a = rnd() * 6.283, r = 34 + rnd() * 40; x.beginPath(); x.arc(C + Math.cos(a) * r, C + Math.sin(a) * r, 1 + rnd() * 4, 0, 6.283); x.fill(); }   // 散開的小墨珠
  return inkTint(c);
});

let L = null;   // { G, O }：紅色字的畫布（原始解析度）；cG、cO：退場碎成墨塊用的格子
const sheet = new Image(); sheet.src = new URL('../assets/ui/go_brush.png', import.meta.url).href;
sheet.onload = () => {
  const one = a => { const c = document.createElement('canvas'); c.width = a[2]; c.height = a[3]; const x = c.getContext('2d');
    x.drawImage(sheet, a[0], a[1], a[2], a[3], 0, 0, a[2], a[3]); x.globalCompositeOperation = 'source-in'; x.fillStyle = RED; x.fillRect(0, 0, a[2], a[3]); return c; };
  const chunks = (c) => {   // 把字切成格子，只留有墨的格子（退場時一塊塊飛出去）
    const out = [], cs = 30, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    for (let y = 0; y < c.height; y += cs) for (let x = 0; x < c.width; x += cs) {
      let n = 0; for (let yy = y; yy < Math.min(c.height, y + cs); yy += 3) for (let xx = x; xx < Math.min(c.width, x + cs); xx += 3) if (d[(yy * c.width + xx) * 4 + 3] > 100) n++;
      if (n > 6) out.push({ x, y, w: Math.min(cs, c.width - x), h: Math.min(cs, c.height - y), r: rnd(), s: rnd(), a: rnd() });
    }
    return out;
  };
  const G = one(ATLAS.G), O = one(ATLAS.O);
  L = { G, O, cG: chunks(G), cO: chunks(O) };
};

let A = null;
export function goStamp() {
  if (!L) return;
  // 撞上時噴出去的墨：大墨點、細墨霧、甩墨線；速度單位＝畫面高度／秒
  const ink = [];
  const vert = () => { const a = rnd() * 6.283; return Math.atan2(Math.sin(a) * 1.25, Math.cos(a)); };   // 兩個字左右撞 → 往上下噴的多一點
  for (let i = 0; i < 7; i++) { const a = vert(), sp = 1.0 + rnd() * 1.8; ink.push({ k: 'splat', a, sp, r: 0.01 + rnd() * rnd() * 0.022, img: i % 8, rot: rnd() * 6.283, drag: 7 + rnd() * 4, d: rnd() * 0.03 }); }
  for (let i = 0; i < 40; i++) { const a = vert(), sp = 0.6 + rnd() * 2.2; ink.push({ k: 'dot', a, sp, r: 0.0015 + rnd() * rnd() * 0.007, drag: 6 + rnd() * 6, d: rnd() * 0.04 }); }
  for (let i = 0; i < 5; i++) { const a = vert(), sp = 1.8 + rnd() * 1.6; ink.push({ k: 'line', a, sp, r: 0.0025 + rnd() * 0.004, drag: 9 + rnd() * 4, d: 0 }); }
  const drag = [];    // 進場時字後面的紅色筆刷拖痕（每條：哪一邊、高度、長度、粗細）
  for (let i = 0; i < 10; i++) drag.push({ side: i % 2 ? 1 : -1, y: 0.1 + rnd() * 0.8, len: 0.25 + rnd() * 0.5, w: 0.004 + rnd() * 0.012 });
  const burst = [];   // 退場：再噴一把墨珠
  for (let i = 0; i < 18; i++) burst.push({ a: rnd() * 6.283, sp: 0.8 + rnd() * 2.2, r: 0.002 + rnd() * rnd() * 0.009, drag: 5 + rnd() * 4, x: rnd() });
  A = { t0: performance.now() / 1000, ink, drag, burst, hit: false };
  cv.style.display = 'block';
  requestAnimationFrame(tick);
}

const easeIn = u => u * u;
// 有空氣阻力的飛行：位移＝v0 (1 − e^(−k t)) / k、速度＝v0 e^(−k t)（用時間直接算，定格截圖也對）
const fly = (v0, k, t) => [v0 * (1 - Math.exp(-k * t)) / k, v0 * Math.exp(-k * t)];
function tick() {
  if (!A) return;
  const t = performance.now() / 1000 - A.t0;
  if (window.__goFreeze != null) A.t0 = performance.now() / 1000 - window.__goFreeze;   // 截圖用：把時間定住
  if (t >= END && window.__goFreeze == null) { A = null; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); cv.style.display = 'none'; return; }
  const pr = Math.min(1.5, devicePixelRatio || 1), W = Math.round(innerWidth * pr), H = Math.round(innerHeight * pr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.globalAlpha = 1;
  // 字的大小與最後的位置
  const h0 = Math.max(ATLAS.G[3], ATLAS.O[3]), sc = H * HK / h0;
  const gw = ATLAS.G[2] * sc, ow = ATLAS.O[2] * sc, tot = gw * KERN + ow;
  const cy = H * 0.46, top = cy - h0 * sc / 2, gx = W / 2 - tot / 2, ox = gx + gw * KERN;
  const gy = top + (h0 - ATLAS.G[3]) * sc, oy = top + (h0 - ATLAS.O[3]) * sc;   // 底部對齊
  const mid = gx + gw * KERN;                                                  // 兩個字相撞的地方
  // 進場：從畫面左右邊緣外面開始，加速衝進來（越來越快，撞上才停）
  const inK = Math.min(1, t / IN), e = easeIn(inK), farG = gx + gw * 1.05, farO = W - ox + ow * 0.05;
  const offG = -farG * (1 - e), offO = farO * (1 - e);
  if (t >= IN && !A.hit) { A.hit = true; S.shake = Math.max(S.shake, 0.5); }
  const th = t - IN;   // 撞上之後經過的時間
  const outU = t > HOLD_END ? Math.min(1, (t - HOLD_END) / OUT) : 0, fade = 1 - outU * outU;
  // 撞上的一瞬間畫面暗一下（不閃白）
  if (th >= 0) { const dark = 0.42 * Math.exp(-th / 0.3); if (dark > 0.01) { g.fillStyle = `rgba(0,0,0,${dark})`; g.fillRect(0, 0, W, H); } }
  // 進場：紅色筆刷拖痕（頭粗、尾巴拉長變細），跟著字跑；撞上後很快縮回去
  g.fillStyle = RED;
  for (const l of A.drag) {
    const k = th < 0 ? Math.min(1, inK * 2.5) : Math.max(0, 1 - th / 0.035);
    if (k <= 0.01) continue;
    const y = top + h0 * sc * l.y, w = H * l.w * k, len = W * l.len * k;
    const head = l.side < 0 ? gx + offG + gw * 0.2 : ox + offO + ow * 0.8, tail = head - l.side * len;
    g.globalAlpha = 0.85 * k;
    g.beginPath(); g.moveTo(head, y - w / 2); g.quadraticCurveTo((head + tail) / 2, y - w * 0.2, tail, y); g.quadraticCurveTo((head + tail) / 2, y + w * 0.2, head, y + w / 2); g.closePath(); g.fill();
  }
  g.globalAlpha = 1;
  // 撞上噴出去的墨（畫在字的後面，墨點停在畫面上，退場時一起淡掉）
  if (th >= 0) {
    const Hi = H * HK / 0.42;   // 墨汁跟著字一起縮（墨的距離、大小原本是照字高 42% 調的）
    for (const p of A.ink) {
      const tt = th - p.d; if (tt < 0) continue;
      const [dist, v] = fly(p.sp * Hi, p.drag, tt), ca = Math.cos(p.a), sa = Math.sin(p.a);
      const x = mid + ca * (dist + Hi * 0.09), y = cy + sa * (dist + Hi * 0.09);
      const r = p.r * Hi * Math.min(1, tt / 0.05 + 0.3), str = 1 + Math.min(3.5, v / Hi * 0.9);   // 飛得快的拉長
      g.globalAlpha = fade;
      if (p.k === 'splat') {
        g.save(); g.translate(x, y); g.rotate(p.a); g.scale(str, 1 / Math.sqrt(str)); g.rotate(p.rot);
        g.drawImage(SPLATS[p.img], -r * 2.2, -r * 2.2, r * 4.4, r * 4.4); g.restore();
      } else if (p.k === 'dot') {
        g.fillStyle = RED; g.beginPath(); g.ellipse(x, y, r * str, r / Math.sqrt(str), p.a, 0, 6.283); g.fill();
      } else {   // 甩墨線：從噴出點附近拉到墨線頭，頭粗尾細
        const back = Math.min(dist, Hi * 0.22 * Math.min(1, v / Hi)), bx = x - ca * back, by = y - sa * back;
        g.fillStyle = RED; g.beginPath(); g.moveTo(x - sa * r, y + ca * r); g.lineTo(bx, by); g.lineTo(x + sa * r, y - ca * r); g.closePath(); g.fill();
        g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
      }
    }
    g.globalAlpha = 1;
  }
  // 字：進場時有殘影；撞上後被壓扁再彈回；停住時慢慢變大
  let sx = 1, sy = 1, grow = 1;
  if (th >= 0) {
    const sq = Math.exp(-th / 0.06) * Math.cos(th * 38);
    sx = 1 + 0.16 * sq; sy = 1 - 0.1 * sq;
    grow = 1 + 0.05 * Math.min(1, th / (HOLD_END - IN));
  }
  const draw = (img, x, y, w, h, dx, al, stretch) => {   // 整組以畫面中心放大；壓扁以字的底部中心為支點
    const s = grow, X = W / 2 + (x + dx - W / 2) * s, Y = cy + (y - cy) * s;
    const ww = w * s * sx * stretch, hh = h * s * sy, cxl = X + w * s / 2, cyl = Y + h * s;
    g.globalAlpha = al; g.drawImage(img, cxl - ww / 2, cyl - hh, ww, hh);
  };
  if (th < 0) {   // 殘影：往後拖幾份越來越淡的字
    for (let i = 5; i >= 1; i--) {
      const ue = easeIn(Math.max(0, (t - i * 0.018) / IN));
      draw(L.G, gx, gy, gw, ATLAS.G[3] * sc, -farG * (1 - ue), 0.18 * (1 - i / 6), 1.25);
      draw(L.O, ox, oy, ow, ATLAS.O[3] * sc, farO * (1 - ue), 0.18 * (1 - i / 6), 1.25);
    }
  }
  if (outU <= 0) {
    const str = th < 0 ? 1 + 0.25 * inK : 1;   // 衝刺中橫向拉長一點
    draw(L.G, gx, gy, gw, ATLAS.G[3] * sc, offG, 1, str);
    draw(L.O, ox, oy, ow, ATLAS.O[3] * sc, offO, 1, str);
  } else {
    // 退場：字碎成一塊塊墨往外炸（離畫面中心越遠飛越快）、邊轉邊縮小淡掉
    const ex = (img, chunks, x0, y0) => {
      for (const c of chunks) {
        if (c.s < 0.5) continue;   // 2026-12-14 使用者：墨汁再弱一點 → 退場的墨點只留一半
        const s = grow, px = W / 2 + (x0 + (c.x + c.w / 2) * sc - W / 2) * s, py = cy + (y0 + (c.y + c.h / 2) * sc - cy) * s;
        const dx = px - W / 2, dy = py - cy, sp = H * (1.2 + c.s * 1.8);
        const [dist] = fly(sp, 3, outU * OUT), jit = (c.a - 0.5) * 0.6;
        const ang = Math.atan2(dy, dx) + jit, x = px + Math.cos(ang) * dist, y = py + Math.sin(ang) * dist - H * HK / 0.42 * 0.15 * outU * c.r;
        const k = 1 - outU * (0.5 + 0.4 * c.r);
        // 每一格變成一顆不規則的墨點（不是方塊），邊飛邊轉、縮小淡掉
        g.save(); g.translate(x, y); g.rotate(c.a * 6.283 + (c.r - 0.5) * 4 * outU); g.globalAlpha = Math.max(0, 1 - outU * outU * (0.8 + 0.4 * c.s));
        const sz = Math.max(c.w, c.h) * sc * s * k * (0.6 + c.s * 0.6);
        g.drawImage(SPLATS[(c.x + c.y) % 8], -sz / 2, -sz / 2, sz, sz); g.restore();
      }
    };
    const lf = Math.max(0, 1 - outU / 0.3);   // 字本身在退場前段很快淡掉（墨點從字的位置飛出去）
    if (lf > 0) { draw(L.G, gx, gy, gw, ATLAS.G[3] * sc, 0, lf, 1); draw(L.O, ox, oy, ow, ATLAS.O[3] * sc, 0, lf, 1); }
    ex(L.G, L.cG, gx, gy); ex(L.O, L.cO, ox, oy);
    g.fillStyle = RED;
    for (const p of A.burst) {   // 再噴一把墨珠
      const [dist, v] = fly(p.sp * H, p.drag, outU * OUT), x0 = gx + tot * p.x;
      const x = x0 + Math.cos(p.a) * dist, y = cy + Math.sin(p.a) * dist, r = p.r * H, str = 1 + Math.min(3, v / H);
      g.globalAlpha = 1 - outU; g.beginPath(); g.ellipse(x, y, r * str, r / Math.sqrt(str), p.a, 0, 6.283); g.fill();
    }
  }
  g.globalAlpha = 1;
  requestAnimationFrame(tick);
}
