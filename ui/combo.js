// 連擊標誌（2026-12-08 使用者）：連續打中 3 下以上，畫面兩側固定位置跳出「3 COMBOS」（玩家一左上、玩家二右上）
//   樣式（使用者選 A）：Cinzel、白色、小、字距拉開——跟警告卡的 SUMO / 77 同一套字（dev/combo_dirs.jpg）
//   試過被否決：Maelstrom、Bluu Next 紫煙版、LED 點陣、雜誌圖說
//   每打中一下數字輕輕放大再縮回；連擊斷掉（隔超過 1.5 秒、被擋、被彈反）就淡出
// 2026-12-11 使用者選「B 毛筆・白」（dev/combo_brush_compare.jpg）：數字大、COMBOS 小，白色毛筆字＋淡黑影
//   字從使用者下載的毛筆字圖片切出來（沒有字體檔），存成 assets/ui/combo_brush.png（C O M B S 和 0–9），用畫布排字
//   計數在 game/combo.js（f.combo），這裡只負責畫（一般 HTML 文字，幾乎不花效能）
if (!document.querySelector('link[href*="family=Cinzel"]')) {
  const fl = document.createElement('link'); fl.rel = 'stylesheet';
  fl.href = 'https://fonts.googleapis.com/css2?family=Cinzel:wght@400&display=block'; document.head.appendChild(fl);
}
const st = document.createElement('style');
st.textContent = `
#combo .cb { position: fixed; top: 7vh; display: flex; align-items: baseline; gap: .9vw; color: #fff; font-family: Cinzel, "Trajan Pro", "Times New Roman", serif; font-weight: 400;
  text-shadow: 0 0 6px rgba(0,0,0,.6); opacity: 0; transition: opacity .45s ease-out; pointer-events: none; z-index: 5; }
#combo .cb.left { left: 4vw; } #combo .cb.right { right: 4vw; }
#combo .cb.on { opacity: 1; transition: opacity .08s; }
#combo .cb { text-shadow: none; align-items: flex-end; gap: 0; }
#combo .n { height: clamp(40px, 7vh, 86px); display: block; transform-origin: 50% 80%; }
#combo .t { height: clamp(16px, 2.65vh, 33px); display: block; margin-bottom: .2vh; }
#combo .n.pop { animation: cbpop .22s ease-out; }
@keyframes cbpop { 0% { transform: scale(1.18); } 100% { transform: scale(1); } }`;
document.head.appendChild(st);

// 毛筆字圖集：[x, y, 寬, 高, 墨的高度]
const ATLAS = { 0: [547, 0, 123, 162, 147], 1: [674, 0, 75, 165, 150], 2: [753, 0, 144, 156, 141], 3: [901, 0, 102, 174, 159], 4: [1007, 0, 129, 162, 147], 5: [1140, 0, 132, 159, 144], 6: [1276, 0, 111, 168, 153], 7: [1391, 0, 117, 171, 156], 8: [1512, 0, 102, 168, 153], 9: [1618, 0, 84, 174, 159], C: [0, 0, 102, 139, 134], O: [106, 0, 112, 135, 130], M: [222, 0, 130, 119, 114], B: [356, 0, 103, 133, 128], S: [463, 0, 80, 127, 122] };
const sheet = new Image(); sheet.src = new URL('../assets/ui/combo_brush.png', import.meta.url).href;
let sheetOk = false; sheet.onload = () => { sheetOk = true; for (const b of badges.values()) { b.drawn = ''; draw(b); } };
// 把一串字排在畫布上：每個字依墨的高度縮放到同一高，字距略為重疊（毛筆字的感覺）
// 2026-12-11 使用者：字再小一點、要立體 → 選「B 加厚度」（dev/combo_brush_3d.jpg）：字往右下多一層深灰側面＋底下陰影
const _m = document.createElement('canvas'), _t = document.createElement('canvas');
function tinted(src, fill) {
  _t.width = src.width; _t.height = src.height; const g = _t.getContext('2d');
  g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = fill(g); g.fillRect(0, 0, _t.width, _t.height); g.globalCompositeOperation = 'source-over';
  const c = document.createElement('canvas'); c.width = _t.width; c.height = _t.height; c.getContext('2d').drawImage(_t, 0, 0); return c;
}
function paint(cv, str, kern) {
  const H = cv._H || (cv._H = cv.clientHeight || 60), pr = Math.min(2, devicePixelRatio || 1), ch = [...str].map(k => ATLAS[k]).filter(Boolean);   // 字高只量第一次（之後畫布會被撐大）
  const scale = H / 165, ws = ch.map(a => a[2] * (165 / a[4]) * scale), pad = Math.ceil(H * 0.14);
  const W = ws.reduce((s, w) => s + w * kern, 0) + ws[ws.length - 1] * (1 - kern);
  const CW = W + pad * 2, CH = H * 1.06 + pad * 2;
  // 白色的字形（遮罩）
  _m.width = Math.ceil(CW * pr); _m.height = Math.ceil(CH * pr); const m = _m.getContext('2d'); m.setTransform(pr, 0, 0, pr, 0, 0); let x = pad;
  ch.forEach((a, i) => { const s = (165 / a[4]) * scale; m.drawImage(sheet, a[0], a[1], a[2], a[3], x, pad + H - a[4] * s, ws[i], a[3] * s); x += ws[i] * kern; });
  cv.width = _m.width; cv.height = _m.height; cv.style.width = CW + 'px'; cv.style.height = CH + 'px'; cv.style.margin = `${-pad}px ${-pad}px`;
  const g = cv.getContext('2d'), depth = Math.max(3, Math.round(H * 0.07)) * pr;
  g.save(); g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 8 * pr; g.shadowOffsetY = 3 * pr; g.drawImage(tinted(_m, () => '#000'), depth * 0.6, depth); g.restore();   // 陰影
  const side = tinted(_m, gg => { const gr = gg.createLinearGradient(0, 0, 0, _m.height); gr.addColorStop(0, '#8a8680'); gr.addColorStop(1, '#3a3733'); return gr; });
  for (let k = depth; k > 0; k--) g.drawImage(side, k * 0.6, k);                                   // 厚度（側面）
  g.drawImage(_m, 0, 0);                                                                           // 正面（白）
}
function draw(b) {
  if (!sheetOk) return;
  if (!b.tDrawn) { paint(b.t, 'COMBOS', 0.9); b.tDrawn = true; }
  if (b.drawn !== String(b.shown)) { paint(b.n, String(b.shown), 0.86); b.drawn = String(b.shown); }
}
let fighters = [], root = null;
const badges = new Map();
export function bindCombo(o) {
  fighters = o.fighters;
  root = document.createElement('div'); root.id = 'combo';
  document.body.appendChild(root);
}
function badgeOf(f) {
  let b = badges.get(f); if (b) return b;
  const el = document.createElement('div'); el.className = 'cb ' + (fighters.indexOf(f) % 2 === 0 ? 'left' : 'right');
  el.innerHTML = '<canvas class="n"></canvas><canvas class="t"></canvas>';
  root.appendChild(el);
  b = { el, n: el.firstChild, t: el.lastChild, shown: 0, seq: -1, on: false, drawn: '', tDrawn: false }; badges.set(f, b); return b;
}
export function updateCombo() {
  if (!root) return;
  for (const f of fighters) {
    const c = f.combo, on = !!(c && c.n >= 3), b = badges.get(f) || (on ? badgeOf(f) : null);
    if (!b) continue;
    if (on && c.n !== b.shown) { b.shown = c.n; draw(b); }
    if (on && c.seq !== b.seq) { b.seq = c.seq; b.n.classList.remove('pop'); void b.n.offsetWidth; b.n.classList.add('pop'); }   // 每打中一下：重播放大
    if (on !== b.on) { b.on = on; b.el.classList.toggle('on', on); }
  }
}
// 測試用：直接讓某個鬥士顯示 n 下（dev）
export function _debugShow(f, n) { f.combo = { n, t: 0, seq: (f.combo?.seq || 0) + 1, v: null }; updateCombo(); return badges.get(f); }
