// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 選角畫面：選自己和對手的鬥士，開始比賽或看自己的鬥士
import * as THREE from 'three';
import { tr } from './i18n.js';
import { paused, setPaused } from './pause.js';
import { CHAR_MODE, CHAR_SPEC, FOE_MODE } from '../fighters/_common/model.js';
import { TWO_P } from '../game/params.js';
// 2026-12-11 雙人同機模式：「對手是」電腦／2P；2P 要偵測到兩支手把才能選
export const padCount = () => navigator.getGamepads ? [...navigator.getGamepads()].filter(g => g && g.connected).length : 0;

// ---- 選角 ----
// 選好之後換網址重新載入：?char= 玩家、?foe= 對手（每隻角色的模型、貼圖、動作換算都要重新讀）
export const PICK_KEYS = ['', 'fighter1', 'fighter2', 'fighter3', 'fighter4', 'fighter5'];   // 2026-12-13 加 fighter5（角色五，藍紋光頭）   // 2026-12-13 加 fighter4（CORVUS）
export const pickSel = { char: CHAR_SPEC[CHAR_MODE] ? CHAR_MODE : '', foe: CHAR_SPEC[FOE_MODE] ? FOE_MODE : '', mode: TWO_P ? 'p2' : 'cpu', ready: [false, false] };
function gameUrl(extra) {
  const q = new URLSearchParams(location.search);
  for (const k of ['char', 'foe']) { if (pickSel[k]) q.set(k, pickSel[k]); else q.delete(k); }
  if (pickSel.mode === 'p2') q.set('p2', '1'); else q.delete('p2');
  q.delete('view'); if (extra) for (const k in extra) q.set(k, extra[k]);
  const qs = q.toString();
  return (location.pathname.split('/').pop() || 'index.html') + (qs ? '?' + qs : '');
}
export function charViewUrl() { return gameUrl({ view: 'character' }); }
const pickEl = document.getElementById('pick');
export function setPickMode(m) {
  if (m === 'p2' && padCount() < 2) { pickSel.hintNeed = true; renderPick(); return false; }
  pickSel.mode = m; pickSel.ready = [false, false]; pickSel.hintNeed = false; renderPick(); return true;
}
export function renderPick() {
  const p2 = pickSel.mode === 'p2', T = tr;
  for (const lab of pickEl.querySelectorAll('.lab')) {
    const side = lab.dataset.side, r = side === 'char' ? pickSel.ready[0] : side === 'foe' ? pickSel.ready[1] : false;
    lab.innerHTML = '';
    lab.append(side === 'char' ? T(p2 ? 'pickP1' : 'pickYou') : side === 'foe' ? T(p2 ? 'pickP2' : 'pickFoe') : T('pickMode'));
    if (p2 && r) { const sp = document.createElement('span'); sp.className = 'rdy'; sp.textContent = '✓ ' + T('pickReady'); lab.append(sp); }
  }
  for (const box of pickEl.querySelectorAll('.opts')) {
    const side = box.dataset.side; box.innerHTML = '';
    if (side === 'mode') {
      [['cpu', T('pickCpu')], ['p2', T('pick2P')]].forEach(([k, txt]) => {
        const b = document.createElement('button'); b.textContent = txt;
        if (pickSel.mode === k) b.classList.add('sel');
        if (k === 'p2' && padCount() < 2) b.classList.add('off');
        b.addEventListener('click', () => setPickMode(k));
        box.appendChild(b);
      });
      continue;
    }
    PICK_KEYS.forEach((k, i) => {
      const b = document.createElement('button'); b.textContent = tr('charNames')[i];
      if (pickSel[side] === k) b.classList.add('sel');
      b.addEventListener('click', () => { pickSel[side] = k; renderPick(); });
      box.appendChild(b);
    });
  }
  const n = padCount(), hint = pickEl.querySelector('.phint');
  hint.textContent = p2 ? (n < 2 ? T('pickNeedPads')(n) : T('pick2PHelp')) : pickSel.hintNeed ? T('pickNeedPads')(n) : '';
}
addEventListener('gamepadconnected', () => { if (pickEl.classList.contains('on')) renderPick(); });
addEventListener('gamepaddisconnected', () => { if (pickEl.classList.contains('on')) renderPick(); });
let pickWasPaused = false;
export function openPick(v) {
  if (v) { pickWasPaused = paused; setPaused(true); pickSel.ready = [false, false]; pickSel.hintNeed = false; renderPick(); }
  else if (!pickWasPaused) setPaused(false);
  pickEl.classList.toggle('on', v);
}
document.getElementById('pickBtn').addEventListener('click', e => { e.currentTarget.blur(); openPick(true); });
document.getElementById('pickCancel').addEventListener('click', () => {
  pickSel.char = CHAR_SPEC[CHAR_MODE] ? CHAR_MODE : ''; pickSel.foe = CHAR_SPEC[FOE_MODE] ? FOE_MODE : ''; pickSel.mode = TWO_P ? 'p2' : 'cpu'; openPick(false); });
document.getElementById('pickGo').addEventListener('click', () => { location.href = gameUrl(); });
document.getElementById('pickView').addEventListener('click', () => { location.href = charViewUrl(); });
pickEl.addEventListener('click', e => { if (e.target === pickEl) document.getElementById('pickCancel').click(); });
addEventListener('keydown', e => {                 // 選角畫面開著時，按鍵不傳給遊戲；Esc 關閉、Enter 開始
  if (!pickEl.classList.contains('on')) return;
  e.stopImmediatePropagation(); e.preventDefault();
  if (e.code === 'Escape') document.getElementById('pickCancel').click();
  else if (e.code === 'Enter') document.getElementById('pickGo').click();
}, true);
