// 2026-12-14 使用者：「結束可以像這樣把對手死亡瞬間變成慢動作一下，然後一樣加上毛筆英文字的 GAME OVER，然後再結束跳轉到結算頁面」
//   參考影片（大亂鬥 GAME!）：出局的光慢動作流過畫面、大字蓋上去停約 1.2 秒、字消失、光再流一下 → 切到下一個畫面
//   這裡：最後一次出局 → 整個遊戲放慢（FINAL）、出局速度線也放慢（fx/koPillar.js）→ 紅色毛筆字 GAME / OVER 一個字一個字蓋下去
//         （跟 GO 同一套毛筆字、同一個紅）→ 停住 → 字散成墨點淡掉 → 結算畫面（game/match.js 等 overDone()）
//   字取自 dev/brush/letters.png（切字程式在 scratchpad 的 cutletters.swift）→ assets/ui/gameover_brush.png（白字透明底、放大 3 倍）
//   墨汁比照 GO 減弱後的量（使用者：GO 的墨汁再弱一點）；美術規範：只用紅和黑、不用白光
import { S } from '../game/state.js';

export const FINAL = { slowT: 2.6, slowK: 0.2 };   // 最後一次出局：慢動作幾秒（真實時間）、放慢成幾倍（一般出局是 0.9 秒、0.3 倍）
const ATLAS = { G: [0, 0, 348, 435], A: [356, 0, 321, 393], M: [685, 0, 420, 387], E: [1113, 0, 267, 480], O: [1388, 0, 363, 420], V: [1759, 0, 315, 387], R: [2082, 0, 276, 459] };
const TOP = { G: 24, A: 45, M: 21, E: 0, O: 0, V: 18, R: 0 };   // 原圖同一排字的頂端高低差（放大後的像素）：照原本毛筆字的高低擺
const LINES = ['GAME', 'OVER'];
const HK = 0.2;                        // 字高（以 G 為準）佔畫面高度；2026-12-14 使用者：「game over 可以小一點」0.29 → 0.2
const KERN = 0.9;
const RED = '#d8261b', RED_DK = '#9e140c';
const STAG = 0.06, IN = 0.1, HOLD_END = 1.85, OUT = 0.35, END = HOLD_END + OUT + 0.15;

const cv = document.createElement('canvas'); cv.id = 'overBrush';
cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:31;display:none';
document.body.appendChild(cv);
const st = document.createElement('style'); st.textContent = 'body.viewonly #overBrush { display: none !important; }'; document.head.appendChild(st);
const g = cv.getContext('2d');

let rs = 5309; const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
// 墨點圖（跟 GO 同樣的畫法：不規則主墨團＋墨絲＋小墨珠，中間紅邊緣深）
function tint(c) { const x = c.getContext('2d'); x.globalCompositeOperation = 'source-in';
  const gr = x.createRadialGradient(c.width / 2, c.height / 2, 0, c.width / 2, c.height / 2, c.width / 2); gr.addColorStop(0, RED); gr.addColorStop(0.55, RED); gr.addColorStop(1, RED_DK);
  x.fillStyle = gr; x.fillRect(0, 0, c.width, c.height); return c; }
const SPLATS = Array.from({ length: 6 }, () => {
  const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), C = N / 2; x.fillStyle = '#fff';
  for (let i = 0; i < 6; i++) { const a = rnd() * 6.283, r = rnd() * 11; x.beginPath(); x.arc(C + Math.cos(a) * r, C + Math.sin(a) * r, 12 + rnd() * 11, 0, 6.283); x.fill(); }
  for (let i = 0; i < 3 + rnd() * 4; i++) {
    const a = rnd() * 6.283, Ln = 22 + rnd() * 30, w = 1.5 + rnd() * 3, ca = Math.cos(a), sa = Math.sin(a), px = -sa, py = ca;
    x.beginPath(); x.moveTo(C + px * w, C + py * w); x.lineTo(C + ca * (18 + Ln), C + sa * (18 + Ln)); x.lineTo(C - px * w, C - py * w); x.fill();
    x.beginPath(); x.arc(C + ca * (20 + Ln), C + sa * (20 + Ln), 1.2 + rnd() * 2.8, 0, 6.283); x.fill();
  }
  return tint(c);
});
// 紅字圖集
let RED_ATLAS = null;
const img = new Image();
img.onload = () => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d');
  x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = RED; x.fillRect(0, 0, c.width, c.height); RED_ATLAS = c; };
img.src = 'assets/ui/gameover_brush.png';

let A = null, started = false;
// 從 game/combat.js 的 ko() 呼叫（最後一次出局）：delay＝幾秒後開始蓋字（等出局的定格結束）
export function gameOverStamp(delay = 0) {
  started = true;
  A = { t0: performance.now() / 1000 + delay, hit: {}, ink: [], out: false };
  cv.style.display = '';
  requestAnimationFrame(tick);
}
export const overDone = () => started && !A;
export function clearGameOver() { A = null; started = false; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); cv.style.display = 'none'; }

const fly = (v0, k, t) => v0 * (1 - Math.exp(-k * t)) / k;     // 有空氣阻力的位移（用時間直接算，定格截圖也對）
function addInk(list, x, y, H, n, nd, spd, t) {
  for (let i = 0; i < n; i++) { const a = rnd() * 6.283; list.push({ k: 's', x, y, a, sp: (0.25 + rnd() * 0.6) * spd * H, r: (0.012 + rnd() * rnd() * 0.02) * H, img: (rnd() * 6) | 0, rot: rnd() * 6.283, drag: 8 + rnd() * 4, t0: t }); }
  for (let i = 0; i < nd; i++) { const a = rnd() * 6.283; list.push({ k: 'd', x, y, a, sp: (0.3 + rnd() * 1.1) * spd * H, r: (0.0015 + rnd() * rnd() * 0.005) * H, drag: 6 + rnd() * 5, t0: t }); }
}
function tick() { if (!A) return; requestAnimationFrame(tick); renderGameOver(); }
export function renderGameOver() {   // 畫一格（截圖工具接管畫格時直接呼叫）
  if (!A) return;
  const now = performance.now() / 1000;
  if (window.__overFreeze != null) A.t0 = now - window.__overFreeze;   // 截圖用：把時間定住
  const t = now - A.t0;
  if (t >= END && window.__overFreeze == null) { A = null; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); cv.style.display = 'none'; return; }
  const pr = Math.min(1.5, devicePixelRatio || 1), W = Math.round(innerWidth * pr), H = Math.round(innerHeight * pr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.globalAlpha = 1;
  if (t < 0 || !RED_ATLAS) return;
  const sc = H * HK / ATLAS.G[3];
  const top0 = H * (0.465 - HK * 1.05), lineTop = [top0, top0 + H * HK * 1.1];   // 兩行整塊的中心維持在原本的位置
  const outU = Math.max(0, (t - HOLD_END) / OUT);
  if (outU > 0 && !A.out) { A.out = true; }
  let k = 0;
  LINES.forEach((word, li) => {
    const ws = [...word].map(c => ATLAS[c][2] * sc), tot = ws.reduce((s, w, i) => s + w * (i < ws.length - 1 ? KERN : 1), 0);
    let x = W / 2 - tot / 2 + (li ? 1 : -1) * H * HK * 0.14;   // 兩行左右錯開一點（毛筆字的手寫感）
    [...word].forEach((c, i) => {
      const [ax, ay, aw, ah] = ATLAS[c], w = aw * sc, h = ah * sc, y = lineTop[li] + TOP[c] * sc;
      const d = k * STAG + li * 0.08, u = (t - d) / IN, key = li + c + i;
      const cx = x + w / 2, cy = y + h * 0.5;
      if (u >= 1 && !A.hit[key]) {   // 蓋下去：一點點墨噴出去、畫面輕震
        A.hit[key] = true; S.shake = Math.max(S.shake || 0, 0.25);
        if (window.__overFreeze == null || t - (d + IN) < 0.02) addInk(A.ink, cx, cy, H, 2, 7, 0.5, d + IN);
      }
      if (u > 0) {
        let s = 1, sx = 1, sy = 1, a = 1;
        if (u < 1) { s = 1 + 0.9 * (1 - u) * (1 - u); a = Math.sqrt(u); }
        else { const tt = t - d - IN; sx = 1 + 0.08 * Math.exp(-tt / 0.06); sy = 1 - 0.07 * Math.exp(-tt / 0.06); s = 1 + 0.03 * Math.min(1, tt / HOLD_END); }
        if (outU > 0) { const o = Math.min(1, Math.max(0, outU * 1.4 - k * 0.04)); a *= 1 - o; s *= 1 + 0.1 * o; }
        if (a > 0.003) {
          g.setTransform(s * sx, 0, 0, s * sy, cx, cy); g.globalAlpha = a;
          g.drawImage(RED_ATLAS, ax, ay, aw, ah, -w / 2, -h / 2, w, h);
        }
      }
      if (A.out === true && !A['ex' + key]) { A['ex' + key] = true; addInk(A.ink, cx, cy, H, 1, 6, 0.8, HOLD_END); }   // 退場：每個字再散一點墨珠
      x += w * KERN; k++;
    });
  });
  // 墨點：快的拉長、慢下來停在畫面上，最後跟著字一起淡掉
  g.setTransform(1, 0, 0, 1, 0, 0);
  const inkA = outU > 0 ? Math.max(0, 1 - outU) : 1;
  for (const p of A.ink) {
    const tt = t - p.t0; if (tt < 0) continue;
    const dist = fly(p.sp, p.drag, tt), v = p.sp * Math.exp(-p.drag * tt), ca = Math.cos(p.a), sa = Math.sin(p.a);
    const x = p.x + ca * dist, y = p.y + sa * dist + 0.04 * H * tt * tt;
    g.globalAlpha = inkA;
    if (p.k === 's') { const st = 1 + Math.min(1.5, v / H * 2); g.setTransform(ca * st, sa * st, -sa, ca, x, y); g.rotate(p.rot * 0); g.drawImage(SPLATS[p.img], -p.r, -p.r, p.r * 2, p.r * 2); g.setTransform(1, 0, 0, 1, 0, 0); }
    else { g.fillStyle = RED; g.beginPath(); g.ellipse(x, y, p.r * (1 + Math.min(3, v / H * 6)), p.r, p.a, 0, 6.283); g.fill(); }
  }
  g.globalAlpha = 1;
}
