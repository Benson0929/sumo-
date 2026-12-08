// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// HUD：比賽畫面上的名字卡、量表格子、計時
import * as THREE from 'three';
import { GAUGE_COLS, GAUGE_ROWS, GAUGE_STEP, P } from "../game/params.js";
import { tr } from "./i18n.js";
// 從 sumo.html 傳進來的東西（bindHud(...) 一次設定）
let fighters, game, player, cpu;
export function bindHud(o) { ({ fighters, game, player, cpu } = o); cards = makeCards(); }

// =====================================================================
// HUD
// =====================================================================
let cards;   // 名字卡：bindHud 之後才建（要先有 fighters）
const makeCards = () => fighters.map((f, i) => {
  const el = document.getElementById('card' + i);
  const gauge = el.querySelector('.gauge');
  gauge.innerHTML = '<span></span>'.repeat(GAUGE_COLS * GAUGE_ROWS);
  return { f, el, gauge, cells: [...gauge.children], wins: el.querySelector('.wins'), lastN: -1, lastWins: '' };
});
const timerEl = document.getElementById('timer');
// 受傷值 → 0～36 格（每累積滿 4 點亮一格）
const gaugeCells = f => Math.min(GAUGE_COLS * GAUGE_ROWS, Math.floor(f.pct / GAUGE_STEP + 1e-6));
export function updateHud() {
  for (const c of cards) {
    // 集滿演出中：剛集滿的那一欄閃白光；進攻方每按一下就有一格變紅（量表本身就是計數器，不另外放介面）
    const pend = game.clash && game.clash.v === c.f, hits = pend ? Math.max(game.clash.hits, game.clash.presses || 0) : 0;
    const n = gaugeCells(c.f), key = n + '/' + c.f.locked + '/' + (pend ? 1 : 0) + '/' + hits;
    if (key !== c.lastN) {
      c.lastN = key;
      const fullTo = c.f.locked * GAUGE_COLS;                                // 成立的欄：紅色
      c.cells.forEach((el, k) => { el.classList.toggle('on', k < n); el.classList.toggle('full', k < fullTo + hits); el.classList.toggle('pend', !!pend && k >= fullTo + hits && k < fullTo + GAUGE_COLS); });
      c.el.classList.toggle('clashing', !!pend && game.clash.a === player);    // 玩家是進攻方時，量表下方出現一行小字提示按鍵
      c.el.dataset.clash = tr('clashAtk');
      c.gauge.classList.toggle('danger', n >= GAUGE_COLS * (GAUGE_ROWS - 1));   // 進入最後一欄：閃爍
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
