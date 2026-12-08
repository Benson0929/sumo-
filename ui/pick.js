// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 選角畫面：選自己和對手的鬥士，開始比賽或看自己的鬥士
import * as THREE from 'three';
import { tr } from './i18n.js';
import { paused, setPaused } from './pause.js';
import { CHAR_MODE, CHAR_SPEC, FOE_MODE } from '../fighters/_common/model.js';

// ---- 選角 ----
// 選好之後換網址重新載入：?char= 玩家、?foe= 對手（每隻角色的模型、貼圖、動作換算都要重新讀）
export const PICK_KEYS = ['', 'fighter1', 'fighter2'];
export const pickSel = { char: CHAR_SPEC[CHAR_MODE] ? CHAR_MODE : '', foe: CHAR_SPEC[FOE_MODE] ? FOE_MODE : '' };
function gameUrl(extra) {
  const q = new URLSearchParams(location.search);
  for (const k of ['char', 'foe']) { if (pickSel[k]) q.set(k, pickSel[k]); else q.delete(k); }
  q.delete('view'); if (extra) for (const k in extra) q.set(k, extra[k]);
  const qs = q.toString();
  return (location.pathname.split('/').pop() || 'index.html') + (qs ? '?' + qs : '');
}
export function charViewUrl() { return gameUrl({ view: 'character' }); }
const pickEl = document.getElementById('pick');
export function renderPick() {
  for (const box of pickEl.querySelectorAll('.opts')) {
    const side = box.dataset.side; box.innerHTML = '';
    PICK_KEYS.forEach((k, i) => {
      const b = document.createElement('button'); b.textContent = tr('charNames')[i];
      if (pickSel[side] === k) b.classList.add('sel');
      b.addEventListener('click', () => { pickSel[side] = k; renderPick(); });
      box.appendChild(b);
    });
  }
}
let pickWasPaused = false;
export function openPick(v) {
  if (v) { pickWasPaused = paused; setPaused(true); renderPick(); }
  else if (!pickWasPaused) setPaused(false);
  pickEl.classList.toggle('on', v);
}
document.getElementById('pickBtn').addEventListener('click', e => { e.currentTarget.blur(); openPick(true); });
document.getElementById('pickCancel').addEventListener('click', () => {
  pickSel.char = CHAR_SPEC[CHAR_MODE] ? CHAR_MODE : ''; pickSel.foe = CHAR_SPEC[FOE_MODE] ? FOE_MODE : ''; openPick(false); });
document.getElementById('pickGo').addEventListener('click', () => { location.href = gameUrl(); });
document.getElementById('pickView').addEventListener('click', () => { location.href = charViewUrl(); });
pickEl.addEventListener('click', e => { if (e.target === pickEl) document.getElementById('pickCancel').click(); });
addEventListener('keydown', e => {                 // 選角畫面開著時，按鍵不傳給遊戲；Esc 關閉、Enter 開始
  if (!pickEl.classList.contains('on')) return;
  e.stopImmediatePropagation(); e.preventDefault();
  if (e.code === 'Escape') document.getElementById('pickCancel').click();
  else if (e.code === 'Enter') document.getElementById('pickGo').click();
}, true);
