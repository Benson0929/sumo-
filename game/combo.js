// 連擊計數（2026-12-08 使用者）：一方連續打中另一方，每一下間隔 1.5 秒內就算連擊；3 下以上畫面兩側顯示「3 COMBOS」（ui/combo.js）
//   純邏輯，不碰畫面：每個鬥士身上存 f.combo = { n 打中幾下, t 距離上一下過了幾秒, seq 每打中一下 +1（畫面用來做放大的節奏）, v 打的是誰 }
//   時間跟著遊戲邏輯走（打擊停格、暫停時不算），所以停格不會把連擊吃掉
import { P } from './params.js';
import { statHit } from './stats.js';   // 2026-12-14 結算畫面的數據

export const COMBO_GAP = () => P.comboGap ?? 1.5;   // 每一下最多隔幾秒

const box = f => f.combo || (f.combo = { n: 0, t: 99, seq: 0, v: null });

// 打中一下（applyHit、12 連擊每一拳都算）
export function comboHit(a, v) {
  const c = box(a);
  if (c.v === v && c.t <= COMBO_GAP()) c.n++; else c.n = 1;
  c.v = v; c.t = 0; c.seq++;
  statHit(a, c.n);
  const cv = box(v); cv.n = 0; cv.t = 99;            // 被打的人自己的連擊斷掉
}
// 被擋下、被彈反：連擊歸零
export function comboBreak(a) { const c = box(a); c.n = 0; c.t = 99; }
// 每一個邏輯格呼叫一次
export function stepCombo(fighters, dt) {
  for (const f of fighters) { const c = box(f); if (c.t < 99) { c.t += dt; if (c.t > COMBO_GAP()) { c.n = 0; c.t = 99; } } }
}
export function resetCombos(fighters) { for (const f of fighters) f.combo = null; }
