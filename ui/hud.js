// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// HUD：比賽畫面上的名字卡、量表格子、計時
import * as THREE from 'three';
import { GAUGE_COLS, GAUGE_ROWS, GAUGE_STEP, P, ROW_PTS, TWO_P } from "../game/params.js";
import { CHAR_MODE, FOE_MODE } from "../fighters/_common/model.js";
import { tr } from "./i18n.js";
import { dev, onDev } from "../game/device.js";
// 從 sumo.html 傳進來的東西（bindHud(...) 一次設定）
let fighters, game, player, cpu;
export function bindHud(o) { ({ fighters, game, player, cpu } = o); cards = makeCards(); }

// =====================================================================
// HUD
// =====================================================================
let cards;   // 名字卡：bindHud 之後才建（要先有 fighters）
// 2026-12-11 使用者：量表加回來，照參考圖（KAZUKI／KATANA LV.3 那種細長刀身）：dev/gauge_mock3.jpg 方案 A
//   一整條細長刀身（右端刀尖），分三段；一開始是空的（暗、半透明），被打越多，半透明的淡紅往前長
//   一段集滿（＝進入十二連擊）：十二連擊每打中一下，那一段就有 1/12 變成發光的熔岩（黃白→粉紅＋粉紅光暈），打完整段都是熔岩
//   玩家一在左下（從左往右長）、對手在右下（左右相反，從右往左長）
const NAMES = { fighter1: 'FIGHTER 1', fighter2: 'FIGHTER 2', fighter3: 'FIGHTER 3' };
const gst = document.createElement('style');
gst.textContent = `
#hud { z-index: 4; left: 0; right: 0; transform: none; top: 2.2vh; bottom: auto; justify-content: space-between; padding: 0 3.2vw; gap: 4vw; }   /* 2026-12-11 使用者：量表放在上面 */
#hud .card { background: none; padding: 0; min-width: 0; width: min(29vw, 480px);   /* 2026-12-11 使用者畫的大小：約畫面寬 29% */ text-align: left; }
#hud .card.flip { text-align: right; }
#hud .card .gtop { display: flex; align-items: baseline; justify-content: space-between; padding: 0 .4vw; color: #fff; }
#hud .card.flip .gtop { flex-direction: row-reverse; }
#hud .card .who { font: 300 clamp(13px, 2vh, 22px) "Helvetica Neue", Helvetica, Arial, sans-serif; letter-spacing: .14em; }   /* 細字 */
#hud .card .sub { font: 300 clamp(9px, 1.25vh, 13px) "Helvetica Neue", Helvetica, Arial, sans-serif; letter-spacing: .18em; opacity: .85; padding: 0 2vh; }
#hud .card .gbar { display: block; width: 100%; margin-top: .4vh; overflow: visible; }
#hud .card .wins { margin-top: .6vh; padding: 0 .3vw; }`;
document.head.appendChild(gst);
const makeCards = () => fighters.map((f, i) => {
  const el = document.getElementById('card' + i), flip = i % 2 === 1;
  el.classList.toggle('flip', flip);
  el.innerHTML = `<div class="gtop"><b class="who">${i === 0 ? '1P' : f === cpu && !TWO_P ? 'CPU' : '2P'}</b></div><canvas class="gbar"></canvas><div class="wins"></div>`;
  return { f, el, flip, cv: el.querySelector('.gbar'), wins: el.querySelector('.wins'), lastN: -1, lastWins: '', W: 0 };
});
// ── 刀身量表的畫法 ──
function rng(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }
let _molten = null;
function molten(w, h) {   // 熔岩材質（同一個尺寸只做一次）
  if (_molten && _molten.width === w && _molten.height === h) return _molten;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), R = rng(7);
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ff5fa0'); gr.addColorStop(.25, '#ffa860'); gr.addColorStop(.5, '#fff0a0'); gr.addColorStop(.75, '#ffae5a'); gr.addColorStop(1, '#ff5a96'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < w / 5; i++) { const x = R() * w, y = h * (0.3 + R() * 0.4), L = (15 + R() * 70) * h / 24; const s = g.createLinearGradient(x, 0, x + L, 0); s.addColorStop(0, 'rgba(255,255,230,0)'); s.addColorStop(.5, `rgba(255,255,230,${0.15 + R() * 0.35})`); s.addColorStop(1, 'rgba(255,255,230,0)'); g.fillStyle = s; g.fillRect(x, y, L, (1 + R() * 2.5) * h / 24); }
  return (_molten = c);
}
function blade(g, x, y, W, H, flip) {   // 刀身：左端微圓、上緣平直、右端上緣往下彎成刀尖
  const P2 = (px, py) => [flip ? x + W - px : x + px, y + py];
  g.beginPath(); g.moveTo(...P2(H * 0.35, 0)); g.lineTo(...P2(W - H * 2.6, 0)); g.quadraticCurveTo(...P2(W - H * 0.4, H * 0.05), ...P2(W, H * 0.95));
  g.lineTo(...P2(W - H * 0.3, H)); g.lineTo(...P2(H * 0.35, H)); g.quadraticCurveTo(...P2(0, H), ...P2(0, H * 0.6)); g.lineTo(...P2(0, H * 0.4)); g.quadraticCurveTo(...P2(0, 0), ...P2(H * 0.35, 0)); g.closePath();
}
function drawBar(c, v, lava) {   // v：累積（0～3 段）；lava：已經變熔岩的量（0～3 段）
  const cssW = c.el.clientWidth || 400, pr = Math.min(2, devicePixelRatio || 1), H = Math.max(6, Math.round(cssW / 48)), pad = 26;
  if (c.W !== cssW) { c.W = cssW; c.cv.width = Math.round((cssW + pad * 2) * pr); c.cv.height = Math.round((H + pad * 2) * pr); c.cv.style.width = (cssW + pad * 2) + 'px'; c.cv.style.height = (H + pad * 2) + 'px'; c.cv.style.margin = `${-pad}px ${-pad}px`; }
  const g = c.cv.getContext('2d'), W = cssW, x0 = pad, y0 = pad, seg = W / 3, flip = c.flip;
  g.setTransform(pr, 0, 0, pr, 0, 0); g.clearRect(0, 0, W + pad * 2, H + pad * 2);
  g.save(); g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 10; blade(g, x0, y0, W, H, flip); g.fillStyle = 'rgba(30,14,14,.75)'; g.fill(); g.restore();   // 空的部分：暗、半透明
  g.save(); blade(g, x0, y0, W, H, flip); g.clip();
  const fillW = Math.min(3, v) * seg, lavaW = Math.min(3, lava) * seg;
  if (fillW > 0) {   // 累積中：半透明淡紅
    const gr = g.createLinearGradient(0, y0, 0, y0 + H); gr.addColorStop(0, '#f0907a'); gr.addColorStop(.5, '#e06650'); gr.addColorStop(1, '#c84a3a');
    g.globalAlpha = 0.5; g.fillStyle = gr; g.fillRect(flip ? x0 + W - fillW : x0, y0, fillW, H); g.globalAlpha = 1;
  }
  if (lavaW > 0) { const m = molten(Math.round(W * pr), Math.round(H * pr)); const sx = flip ? W - lavaW : 0; g.drawImage(m, sx * pr, 0, lavaW * pr, H * pr, x0 + sx, y0, lavaW, H); }
  for (let s = 1; s < 3; s++) { const lx = flip ? x0 + W - s * seg : x0 + s * seg; g.fillStyle = 'rgba(255,90,90,.55)'; g.fillRect(lx - 1, y0, 2, H); }   // 分段細線
  g.restore();
  if (lavaW > 0) {   // 熔岩的粉紅光暈（只框住熔岩那一段）
    g.save(); g.beginPath(); g.rect(flip ? x0 + W - lavaW : x0 - pad, 0, lavaW + pad, H + pad * 2); g.clip();
    g.globalCompositeOperation = 'lighter'; g.shadowColor = 'rgba(255,90,150,.95)'; g.shadowBlur = 22; blade(g, x0, y0, W, H, flip); g.strokeStyle = 'rgba(255,160,190,.5)'; g.lineWidth = 1.5; g.stroke(); g.restore();
  }
}
const timerEl = document.getElementById('timer');
// 受傷值 → 0～36 格（每累積滿 4 點亮一格）
const gaugeCells = f => Math.min(GAUGE_COLS * GAUGE_ROWS, Math.floor(f.pct / GAUGE_STEP + 1e-6));
export function updateHud() {
  for (const c of cards) {
    // 集滿演出中：剛集滿的那一欄閃白光；進攻方每按一下就有一格變紅（量表本身就是計數器，不另外放介面）
    const pend = game.clash && game.clash.v === c.f, hits = pend ? Math.max(game.clash.hits, game.clash.presses || 0) : 0;
    const v = Math.min(GAUGE_ROWS, c.f.pct / ROW_PTS), lava = c.f.locked + (pend ? Math.min(game.clash.hits, GAUGE_COLS) / GAUGE_COLS : 0);   // 十二連擊每打中一下，那段多 1/12 變熔岩
    const key = Math.round(v * 200) + '/' + lava.toFixed(3) + '/' + (pend ? 1 : 0) + '/' + c.el.clientWidth;
    if (key !== c.lastN) {
      c.lastN = key;
      drawBar(c, v, Math.min(lava, GAUGE_ROWS));
      c.el.classList.toggle('clashing', !!pend && (game.clash.a === player || TWO_P));   /* 2026-12-11 雙人模式：2P 進攻時也提示 */    // 玩家是進攻方時，量表下方出現一行小字提示按鍵
      c.el.dataset.clash = tr(TWO_P || dev.p1 === 'pad' ? 'clashAtkPad' : 'clashAtk');   // 拿手把（或雙人模式）時提示手把按鍵
    }
    const w = `${c.f.wins}/${P.roundsToWin}`;
    if (w !== c.lastWins) {
      c.lastWins = w;
      c.wins.innerHTML = Array.from({ length: P.roundsToWin }, (_, k) => `<span class="${k < c.f.wins ? 'won' : ''}"></span>`).join('');
    }
  }
  const sc = `${player.wins} － ${cpu.wins}`;
  if (timerEl.textContent !== sc) timerEl.textContent = sc;   // 有變才改，避免每格重排版面
}

// 2026-12-11 左上角的按鍵說明：最後用的是手把就顯示手把按鍵（data-i18n 換掉，切換語言時也對）
function hintDev() { const el = document.getElementById('hint'); if (!el) return; el.dataset.i18n = dev.p1 === 'pad' ? 'hintPad' : 'hint'; el.innerHTML = tr(el.dataset.i18n); for (const c of cards || []) c.lastN = null; }
onDev(hintDev); hintDev();
