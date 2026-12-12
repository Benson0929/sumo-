// 畫格節奏（2026-12-12）：畫不到螢幕的刷新率時，自動鎖在「每 k 次刷新畫一格」的穩定節奏
//   問題：這台 MacBook 接 4K 電視畫一格要約 30 ms，螢幕 60Hz（每 16.7 ms 刷新一次）→ 不鎖的話每格間隔 16／33／50 ms 混在一起，
//         FPS 數字是 30，但看起來微卡（節奏不平均）
//   做法（不用針對哪台螢幕調整，換螢幕、換電視、換電腦都會自己重新判斷）：
//   1. 偵測螢幕刷新間隔 T：rAF 最快每次刷新呼叫一次，所以最常出現的最短間隔就是刷新間隔（60Hz = 16.7 ms、120Hz = 8.3 ms）
//   2. 一開始先鎖在最接近 30 FPS 的檔位（60Hz → 每 2 次刷新畫一格；120Hz → 每 4 次；144Hz → 每 5 次）
//   3. 往上試：每畫完一格放一個「顯示卡做完了沒」的記號（WebGL2 fence），在下一檔的時限檢查；最近 60 格有七成以上來得及 → 真的升一檔試試看（例如 30 → 60）
//      （這個記號在 Chrome 裡會晚一點才更新，只拿來判斷「值不值得試」；能不能撐住看實際有沒有晚到）
//   4. 往下退：最近的格有超過一成晚到 → 降一檔（最低就是最接近 30 的那檔，不會鎖到更低）；剛升上去就撐不住 → 一段時間內不再試（20 秒起，每次加倍）
//   這台 MacBook 接電視一格要約 30 ms，記號幾乎都來不及 → 不會去試 60（不會多出卡頓）
//   不改畫質、不改遊戲邏輯（邏輯照樣固定 60Hz，畫面用 rAF 的時間戳推進）
//   ?pace=off：回到不鎖（2026-12-11 以前的做法）；?pace=60、?pace=30：強制某個 FPS（對照用）
import { renderer } from './arena.js';

const Q = new URLSearchParams(location.search).get('pace');
const OFF = Q === 'off', FORCE = Q && !OFF ? +Q || 0 : 0;
const KNOWN = [240, 165, 144, 120, 100, 90, 75, 60, 50, 30].map(h => 1000 / h);   // 常見的螢幕刷新率
export const pace = { T: 1000 / 60, k: 2, mode: OFF ? 'off' : FORCE ? 'force' : 'auto',
  get fps() { return 1000 / (this.k * this.T); }, get hz() { return 1000 / this.T; } };
window.__pace = pace;   // 除錯用
pace.dbg = () => ({ fast: fast.length + ':' + fast.reduce((x, y) => x + y, 0), late: late.length + ':' + late.reduce((x, y) => x + y, 0), fenceChecked, hasFence: !!fence, noUpUntil, now: performance.now() });

let gl = null; const G = () => gl ??= renderer.getContext();
let lastCb = -1, lastRender = -1e9;
const cbIv = [];          // 最近 rAF 與 rAF 的間隔（找刷新間隔用）
let late = [], fast = [];
let fence = null, fenceChecked = true;
let upAt = -1e9, noUpUntil = 0, cool = 20000;

const kMax = () => Math.max(1, Math.round((1000 / 30) / pace.T));     // 最接近 30 FPS 的檔位
function setK(k) { pace.k = Math.min(Math.max(1, k), kMax()); late = []; fast = []; }
function snapT(t) { let best = t, bd = 1e9; for (const c of KNOWN) { const d = Math.abs(c - t) / c; if (d < bd) { bd = d; best = c; } } return bd < 0.08 ? best : t; }
let tCand = 0, tVote = 0;
function detectT() {                      // 最短那一群間隔的中位數 = 刷新間隔（時間戳會抖 ±1 ms，所以取一群的中位數，再對到常見的刷新率）
  if (cbIv.length < 20) return;
  const s = [...cbIv].sort((a, b) => a - b), lo = s[2], grp = s.filter(v => v < lo * 1.35);
  const t = snapT(grp[grp.length >> 1]);
  if (Math.abs(t - pace.T) / pace.T < 0.1) { tVote = 0; return; }
  if (tCand && Math.abs(t - tCand) / tCand < 0.05) {
    if (++tVote >= 30) { pace.T = t; tVote = 0; if (pace.mode === 'auto') setK(kMax()); }   // 連續約一秒都是新的刷新率 = 換了螢幕：從最接近 30 的檔位重新往上試
  } else { tCand = t; tVote = 1; }
}

// 每次 rAF 一開始呼叫：回傳 true = 這次不畫（等下一次刷新）
export function paceSkip(now) {
  if (lastCb >= 0) { const d = now - lastCb; if (d > 3 && d < 100) { cbIv.push(d); if (cbIv.length > 60) cbIv.shift(); } }
  lastCb = now;
  if (OFF) return false;
  const k = FORCE ? Math.max(1, Math.round(1000 / FORCE / pace.T)) : pace.k;
  const target = k * pace.T, el = now - lastRender;
  if (el >= 0 && el < target - pace.T * 0.5) {
    // 不畫。如果是下一格要畫之前的最後一次 → 看上一格顯示卡做完沒：做完了 = 下一檔（少等一次刷新）也來得及
    if (!fenceChecked && el >= target - pace.T * 1.5) { fenceChecked = true; if (fence) fast.push(G().getSyncParameter(fence, G().SYNC_STATUS) === G().SIGNALED ? 1 : 0); if (fast.length > 60) fast.shift(); }
    return true;
  }
  return false;
}
// 要畫這一格時呼叫（在畫之前）：記錄間隔、判斷要不要換檔
export function paceRendered(now) {
  window.__paceLog?.push(now);           // 測試用：有這個陣列時記下每一格實際畫的時間
  const d = now - lastRender; lastRender = now;
  detectT();
  if (pace.mode !== 'auto' || !(d > 0 && d < 200)) return;   // 切換分頁回來等等：不算
  if (!fenceChecked) { fenceChecked = true; fast.push(0); if (fast.length > 60) fast.shift(); }   // 沒機會檢查（中間沒有空檔）= 當成來不及
  late.push(d > (pace.k + 0.5) * pace.T ? 1 : 0); if (late.length > 60) late.shift();
  const sum = a => a.reduce((x, y) => x + y, 0);
  if (late.length >= 30 && sum(late) > late.length * 0.1 && pace.k < kMax()) {           // 撐不住 → 降一檔
    if (now - upAt < 6000) { noUpUntil = now + cool; cool = Math.min(cool * 2, 160000); }   // 剛升上去就撐不住：過一陣子再試
    setK(pace.k + 1); return;
  }
  if (pace.k > 1 && fast.length >= 60 && sum(fast) >= 42 && now > noUpUntil) { upAt = now; setK(pace.k - 1); }   // 七成以上來得及 → 升一檔試試看
}
// 這一格畫完後呼叫：放一個「顯示卡做完了沒」的記號，下一檔的時限到時檢查
export function paceFence() {
  if (pace.mode !== 'auto' || pace.k <= 1) return;
  const g = G(); if (typeof g.fenceSync !== 'function') return;
  if (fence) g.deleteSync(fence);
  fence = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); g.flush(); fenceChecked = false;
}
