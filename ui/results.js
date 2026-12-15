// 結算畫面（2026-12-14 使用者）：GAME OVER 收完之後接這裡
//   「勝利的人站在前面拍手，輸家站右後方顏色暗一點」：兩支預錄影片（assets/ui/results/<角色>_win／_lose.mp4，黑底、900×1152、無縫循環）
//     勝利者：大、站前面、畫面中間偏右；輸家：小（約 0.68 倍）、腳的位置比較高（＝站在後面）、在右邊、壓暗＋降飽和
//     影片是黑底：勝利者那支用 lighten 疊上去，黑的地方不會蓋住後面的輸家
//   左邊：WINNER＋勝利者名字（跟選角一樣的字、刀光顏色），下面五項數據（使用者選的：HITS、COMBO、DAMAGE、KO、TIME）
//     每項兩欄：勝利者（白、大）、輸家（灰、小）；TIME 只有一個數字
//   下面兩個按鈕：REMATCH（再來一場，原地重開）／SELECT（回遊戲機選角）；左右換、J／Enter／空白鍵／手把 A 確定；滑鼠也可以點
//   字：名字和標籤是選角畫面同一套毛筆字匯出的圖（scenes/arrival.html?exportnames）；數字用連擊標誌的毛筆數字（assets/ui/combo_brush.png）
//   介面只用黑白紅；名字照選角畫面用各自的刀光顏色（使用者選的）
//   2026-12-14 使用者：「要他們站在平台上的」→ 預設改成真的 3D：畫面先暗到全黑 → 黑的那一下把兩人放回擂台（game/match.js stageEnd、match/camera.js stageResults）→ 黑幕淡開
//     勝利者播鼓掌、輸家播垂頭喪氣（跟影片同一組動作，fighters/_common/model.js 的 f.resPose），輸家材質顏色壓暗；這一層只剩左邊的字和一片往右淡掉的黑
//   ?res=video：舊的預錄影片版（黑底；完全蓋住之後比賽畫面停止更新、停止繪圖）
//   ?res=off：關掉，回到原本的文字（你贏了 3－1、按 R 再來一場）
import { statsOf } from '../game/stats.js';

export const RES_OFF = new URLSearchParams(location.search).get('res') === 'off';
const RES_VIDEO = new URLSearchParams(location.search).get('res') === 'video';
const FILE = { fighter1: 'bulk', fighter2: 'ryzen', fighter3: 'kai', fighter4: 'corvus', fighter5: 'azra' };
const RED = '#d8261b';
const url = p => new URL('../assets/ui/results/' + p, import.meta.url).href;

// ---------- 圖：載入後把透明邊裁掉（量一次字的實際範圍） ----------
function trimmed(src) {
  const o = { img: null, ok: false };
  const im = new Image();
  im.onload = () => {
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return;
    const t = document.createElement('canvas'); t.width = x1 - x0 + 1; t.height = y1 - y0 + 1; t.getContext('2d').drawImage(c, -x0, -y0);
    o.img = t; o.ok = true;
  };
  im.src = url(src);
  return o;
}
const LBL = {}; for (const w of ['winner', 'hits', 'combo', 'damage', 'ko', 'time', 'rematch', 'select']) LBL[w] = trimmed('lbl_' + w + '.png');
const NAME = {}; for (const k of Object.keys(FILE)) NAME[k] = trimmed('name_' + k + '.png');
// 紅色版本的按鈕字（選到的那個）
function tint(img, col) { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); return c; }
const RED_LBL = {};
const redOf = k => RED_LBL[k] || (LBL[k].ok ? (RED_LBL[k] = tint(LBL[k].img, RED)) : null);

// ---------- 毛筆數字（連擊標誌那張圖） ----------
const DIG = { 0: [547, 0, 123, 162, 147], 1: [674, 0, 75, 165, 150], 2: [753, 0, 144, 156, 141], 3: [901, 0, 102, 174, 159], 4: [1007, 0, 129, 162, 147], 5: [1140, 0, 132, 159, 144], 6: [1276, 0, 111, 168, 153], 7: [1391, 0, 117, 171, 156], 8: [1512, 0, 102, 168, 153], 9: [1618, 0, 84, 174, 159] };
const digSheet = new Image(); let digOk = false; digSheet.onload = () => { digOk = true; }; digSheet.src = new URL('../assets/ui/combo_brush.png', import.meta.url).href;
// 一串數字（可含 ':'）的寬度和畫法：每個字依墨的高度縮到同一高、字距略重疊
const KERN = 0.86;
function numW(s, h) { let w = 0; const ch = [...s]; ch.forEach((k, i) => { const a = DIG[k]; const cw = a ? a[2] * h / a[4] : h * 0.32; w += i < ch.length - 1 ? cw * KERN : cw; }); return w; }
function drawNum(g, s, xRight, yBase, h, alpha) {
  if (!digOk) return;
  let x = xRight - numW(s, h); g.globalAlpha = alpha;
  for (const k of s) {
    const a = DIG[k];
    if (!a) { const r = h * 0.075; g.fillStyle = '#fff'; for (const fy of [0.32, 0.72]) { g.beginPath(); g.arc(x + h * 0.16, yBase - h * fy, r, 0, 7); g.fill(); } x += h * 0.32 * KERN; continue; }   // 冒號：兩個圓點
    const s2 = h / a[4], w = a[2] * s2;
    g.drawImage(digSheet, a[0], a[1], a[2], a[3], x, yBase - a[4] * s2, w, a[3] * s2); x += w * KERN;
  }
  g.globalAlpha = 1;
}

// ---------- 畫面 ----------
const st = document.createElement('style');
st.textContent = `
#results { position: fixed; inset: 0; z-index: 58; opacity: 0; pointer-events: none; display: none; overflow: hidden; }
#results .blk { position: absolute; inset: 0; background: #000; }
#results .grad { position: absolute; inset: 0; background: linear-gradient(90deg, rgba(0,0,0,.78) 0%, rgba(0,0,0,.55) 26%, rgba(0,0,0,0) 46%); }
body.resOn #timer, body.resOn #hud, body.resOn #combo, body.resOn #hint, body.resOn #camRail, body.resOn #viewHelp, body.resOn #msg, body.resOn #tags { visibility: hidden; }
#results.on { display: block; }
#results.live { pointer-events: auto; }
#results video { position: absolute; display: block; pointer-events: none; opacity: 0; }
#results .win { mix-blend-mode: lighten; }
#results .lose { filter: brightness(.36) saturate(.5); }
#results canvas { position: absolute; inset: 0; width: 100%; height: 100%; }`;
document.head.appendChild(st);
const root = document.createElement('div'); root.id = 'results';
const blk = document.createElement('div'); blk.className = 'blk'; root.appendChild(blk);
const grad = document.createElement('div'); grad.className = 'grad'; root.appendChild(grad);
const vLose = document.createElement('video'), vWin = document.createElement('video');
for (const v of [vLose, vWin]) { v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto'; root.appendChild(v); }
vLose.className = 'lose'; vWin.className = 'win';
const cv = document.createElement('canvas'); root.appendChild(cv);
document.body.appendChild(root);

const R = { on: false, t: 0, sel: 0, win: null, lose: null, wKey: '', lKey: '', time: 0, prepped: '', done: false, pad: {}, onRematch: null, onSelect: null, onStage: null, staged: false, hit: [] };
export const resultsOn = () => R.on;

// 影片位置（單位：vh；影片 900×1152，腳大約在畫面高 87% 的地方）
const VID = 900 / 1152, FEET = 0.87;
function placeVideos() {
  const vh = innerHeight / 100, vw = innerWidth / 100;
  const put = (v, hVh, feetVh, cxVw) => { const h = hVh * vh, w = h * VID; v.style.height = h + 'px'; v.style.width = w + 'px'; v.style.top = (feetVh * vh - FEET * h) + 'px'; v.style.left = (cxVw * vw - w / 2) + 'px'; };
  put(vWin, 120, 95, 54);     // 勝利者：前面、大
  put(vLose, 82, 79, 79);     // 輸家：右後方、小、腳比較高
}
addEventListener('resize', () => { if (R.on) placeVideos(); });

// 最後一擊一確定就先載入影片（GAME OVER 那幾秒剛好載完）
export function prepResults(wKey, lKey) {
  const k = wKey + '|' + lKey; if (RES_OFF || !RES_VIDEO || R.prepped === k) return; R.prepped = k;
  vWin.src = url((FILE[wKey] || 'bulk') + '_win.mp4'); vLose.src = url((FILE[lKey] || 'ryzen') + '_lose.mp4');
  vWin.load(); vLose.load();
}
export function showResults({ winner, loser, wKey, lKey, time, onRematch, onSelect, onStage }) {
  if (RES_OFF) return;
  prepResults(wKey, lKey);
  Object.assign(R, { on: true, t: 0, sel: 0, win: winner, lose: loser, wKey, lKey, time, done: false, onRematch, onSelect, onStage, staged: false });
  document.body.classList.add('resOn'); blk.style.opacity = 1; grad.style.opacity = 0;
  R.ws = { ...statsOf(winner), ko: winner.wins }; R.ls = { ...statsOf(loser), ko: loser.wins };
  root.classList.add('on'); root.classList.remove('live'); root.style.opacity = 0; vWin.style.opacity = vLose.style.opacity = 0;
  if (RES_VIDEO) { placeVideos(); vWin.currentTime = 0; vLose.currentTime = 0; vWin.play().catch(() => {}); vLose.play().catch(() => {}); }
  R.pad = {};
}
export function hideResults() {
  if (!R.on) return;
  R.on = false; root.classList.remove('on', 'live'); root.style.opacity = 0; vWin.pause(); vLose.pause(); document.body.classList.remove('resOn');
}

const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3);
const fadeIn = (t, a, d) => ease((t - a) / d);
const T = RES_VIDEO ? { cover: 0.6, lose: 0.45, win: 0.7, head: 1.0, rows: 1.35, row: 0.13, count: 0.55, btn: 2.25, input: 1.2 }
  : { cover: 0.55, reveal: 0.7, revealDur: 1.0, head: 1.35, rows: 1.7, row: 0.13, count: 0.55, btn: 2.55, input: 1.5 };   // 3D：全黑 0.55 秒 → 站好位 → 0.7 秒起黑幕淡開
const fmtTime = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

function confirm() {
  if (R.done) return; R.done = true;
  if (R.sel === 0) { hideResults(); R.onRematch && R.onRematch(); }
  else R.onSelect && R.onSelect();
}
function move() { R.sel = 1 - R.sel; }   // 只有兩個按鈕：往哪邊按都是換到另一個
addEventListener('keydown', e => {
  if (!R.on || R.t < T.input || R.done) return;
  if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(e.code)) { move(1); e.preventDefault(); }
  else if (['Enter', 'Space', 'KeyJ', 'NumpadEnter'].includes(e.code)) { confirm(); e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
cv.addEventListener('pointermove', e => { if (!R.on) return; const b = R.hit.find(h => e.clientX >= h.x0 && e.clientX <= h.x1 && e.clientY >= h.y0 && e.clientY <= h.y1); cv.style.cursor = b ? 'pointer' : ''; if (b) R.sel = b.i; });
cv.addEventListener('click', e => { if (!R.on || R.t < T.input) return; const b = R.hit.find(h => e.clientX >= h.x0 && e.clientX <= h.x1 && e.clientY >= h.y0 && e.clientY <= h.y1); if (b) { R.sel = b.i; confirm(); } });

// 手把：任何一支都可以（左右換、A 確定）
function pollPads() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const gp of pads) {
    if (!gp) continue;
    const p = R.pad[gp.index] || (R.pad[gp.index] = { b: [], dir: 0 });
    const b = i => !!(gp.buttons[i] && gp.buttons[i].pressed);
    const ax = gp.axes[0] || 0, dir = b(14) || ax < -0.5 ? -1 : b(15) || ax > 0.5 ? 1 : 0;
    if (R.t >= T.input && !R.done) {
      if (dir && dir !== p.dir) move(dir);
      if (b(0) && !p.b[0]) confirm();
    }
    p.dir = dir; for (let i = 0; i < gp.buttons.length; i++) p.b[i] = b(i);
  }
}

function draw() {
  const pr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
  if (cv.width !== Math.round(W * pr) || cv.height !== Math.round(H * pr)) { cv.width = Math.round(W * pr); cv.height = Math.round(H * pr); }
  const g = cv.getContext('2d'); g.setTransform(pr, 0, 0, pr, 0, 0); g.clearRect(0, 0, W, H);
  const u = H / 100, x0 = Math.max(W * 0.055, 4 * u), t = R.t;
  const img = (o, x, y, h, a = 1, src) => { const im = src || (o && o.ok && o.img); if (!im) return 0; const w = im.width * h / im.height; g.globalAlpha = a; g.drawImage(im, x, y, w, h); g.globalAlpha = 1; return w; };
  const imgR = (o, xr, y, h, a = 1) => { if (!o || !o.ok) return; img(o, xr - o.img.width * h / o.img.height, y, h, a); };
  // WINNER＋名字
  const a1 = fadeIn(t, T.head, 0.45);
  img(LBL.winner, x0, 12 * u, 2.6 * u, a1 * 0.85);
  { const n = NAME[R.wKey]; if (n && n.ok) { const h = Math.min(10.5 * u, 44 * u * n.img.height / n.img.width); img(n, x0 - (1 - a1) * 2 * u, 16.5 * u, h, a1); } }
  // 數據表：表頭＝兩邊的小名字（勝利者彩色、輸家灰）
  const cA = x0 + 34 * u, cB = x0 + 48 * u, y0 = 36 * u, pitch = 8.2 * u;
  const ah = fadeIn(t, T.rows - 0.15, 0.4);
  imgR(NAME[R.wKey], cA, y0, 2.3 * u, ah);
  imgR(NAME[R.lKey], cB, y0, 2.3 * u, ah * 0.4);
  const rows = [['hits', 'hits'], ['combo', 'maxCombo'], ['damage', 'dmg'], ['ko', 'ko'], ['time', null]];
  rows.forEach(([lbl, key], i) => {
    const ts = T.rows + i * T.row, a = fadeIn(t, ts, 0.35), y = y0 + 4.5 * u + i * pitch, mid = y + pitch * 0.5;
    if (a <= 0) return;
    const lh = 2.5 * u; img(LBL[lbl], x0 + (1 - a) * 1.5 * u, mid - lh / 2, lh, a * 0.85);
    const k = ease((t - ts) / T.count);
    if (key) {
      const wv = Math.round(R.ws[key] * k), lv = Math.round(R.ls[key] * k);
      drawNum(g, String(wv), cA, mid + 2.2 * u, 4.4 * u, a);
      drawNum(g, String(lv), cB, mid + 1.5 * u, 3.0 * u, a * 0.42);
    } else drawNum(g, fmtTime(R.time * k), cA, mid + 2.2 * u, 4.4 * u, a);
  });
  // 按鈕
  const ab = fadeIn(t, T.btn, 0.4); R.hit = [];
  if (ab > 0) {
    const bh = 3.0 * u, by = 86 * u; let x = x0;
    ['rematch', 'select'].forEach((k, i) => {
      const on = R.sel === i, o = LBL[k]; if (!o.ok) return;
      const w = img(null, x, by, bh, ab * (on ? 1 : 0.5), on ? redOf(k) : o.img);
      if (on) { g.globalAlpha = ab; g.fillStyle = RED; g.fillRect(x, by + bh + 0.9 * u, w, Math.max(2, 0.28 * u)); g.globalAlpha = 1; }   // 選到的：紅字＋底下一條紅線
      R.hit.push({ i, x0: x - u, x1: x + w + u, y0: by - u, y1: by + bh + 2 * u });
      x += w + 6 * u;
    });
  }
}

// 每一格（sumo.html 呼叫）：回傳 true＝結算畫面已經整個蓋住，比賽畫面不用更新、不用畫
export function stepResults(dt) {
  if (!R.on) return false;
  R.t += dt;
  root.style.opacity = fadeIn(R.t, 0, T.cover);
  if (R.t >= T.input) root.classList.add('live');
  if (RES_VIDEO) {
    vLose.style.opacity = fadeIn(R.t, T.lose, 0.9);
    vWin.style.opacity = fadeIn(R.t, T.win, 0.6);
    vWin.style.transform = `scale(${1.03 - 0.03 * fadeIn(R.t, T.win, 0.9)})`; vWin.style.transformOrigin = '50% 87%';
  } else {
    if (!R.staged && R.t >= T.cover) { R.staged = true; R.onStage && R.onStage(); }   // 全黑了：把兩人放回擂台
    const k = fadeIn(R.t, T.reveal, T.revealDur); blk.style.opacity = 1 - k; grad.style.opacity = k;
  }
  pollPads();
  draw();
  return RES_VIDEO && R.t >= T.cover;   // 影片版整個蓋住 → 比賽畫面不用畫；3D 版要繼續畫
}
