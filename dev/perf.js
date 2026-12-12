// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 效能：幀數顯示（F 鍵）、卡頓時自動降低解析度
import * as THREE from 'three';
import { P } from '../game/params.js';
import { tr } from '../ui/i18n.js';
import { loadDone } from '../match/bearers.js';
import { paused, resize } from '../ui/pause.js';
import { diag, postActive, renderer, targetPR } from '../match/arena.js';
import { pace } from '../match/pacing.js';

// 幀數顯示（F 鍵開關）：每 0.5 秒更新一次平均 FPS 與最慢的一格
export const fpsEl = document.getElementById('fps');
if (document.body.dataset.build === 'public') fpsEl.style.display = 'none';   // 朋友版預設不顯示 FPS（按 F 打開）
export const fpsStat = { n: 0, t: 0, worst: 0, last: performance.now() };
export function updateFps(now) {
  const ms = now - fpsStat.last; fpsStat.last = now;
  fpsStat.n++; fpsStat.t += ms; fpsStat.worst = Math.max(fpsStat.worst, ms);
  if (fpsStat.t >= 500) {
    fpsEl.textContent = `${Math.round(fpsStat.n * 1000 / fpsStat.t)} FPS　${tr('worst')} ${fpsStat.worst.toFixed(0)} ms` + `　×${renderer.getPixelRatio().toFixed(2)}` + (pace.mode === 'off' ? `　${tr('paceOff')}` : `　${tr('pace')} ${Math.round(pace.fps)}／${Math.round(pace.hz)}Hz`) + (diag.gl || diag.cam || diag.pos ? `　⚠ GL${diag.gl} cam${diag.cam} pos${diag.pos}` : '');
    fpsStat.n = 0; fpsStat.t = 0; fpsStat.worst = 0;
  }
}
// 自動解析度：連續卡頓（平均低於約 51 FPS）就把解析度降一階，順了一陣子再慢慢調回設定值；不會超過面板設定的解析度
export const autoRes = { cur: null, t: 0, n: 0, good: 0, lock: 0 };
export function stepAutoRes(ms, now) {
  const target = targetPR();
  if (!(P.autoRes > 0.5)) { if (autoRes.cur !== null) { autoRes.cur = null; renderer.setPixelRatio(target); resize(); } return; }
  if (autoRes.cur === null || autoRes.cur > target) autoRes.cur = target;
  if (ms > 120 || paused || document.hidden || !loadDone.shown) { autoRes.t = 0; autoRes.n = 0; return; }   // 切換分頁、暫停、載入中：不算
  if (postActive) return;                  // 命中特效那幾格走後製、本來就比較慢：不算，免得打一套連段解析度就被降下來
  autoRes.t += ms; autoRes.n++;
  if (autoRes.t < 1000) return;
  const avg = autoRes.t / autoRes.n; autoRes.t = 0; autoRes.n = 0;
  let next = autoRes.cur;
  if (avg > 19.5 && autoRes.cur > 1) { next = Math.max(1, autoRes.cur - (avg > 26 ? 0.2 : 0.1)); autoRes.lock = now + 20000; autoRes.good = 0; }
  else if (avg < 17.3 && autoRes.cur < target) { if (++autoRes.good >= 5 && now > autoRes.lock) { next = Math.min(target, autoRes.cur + 0.1); autoRes.good = 0; } }
  else autoRes.good = 0;
  if (Math.abs(next - autoRes.cur) > 1e-3) { autoRes.cur = next; renderer.setPixelRatio(next); resize(); }
}
