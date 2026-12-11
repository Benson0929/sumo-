// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 輸入：鍵盤、手把 → 玩家的控制器（和 CPU 用同一種控制器）；選單、暫停的按鍵
import * as THREE from 'three';
import { endTutorial, tut } from '../ui/tutorial.js';
import { makeController } from "./controller.js";
import { P, ASSIST } from "./params.js";
import { getLang } from "../ui/i18n.js";
import { S } from "./state.js";
// 從 sumo.html 傳進來的東西（bindInput(...) 一次設定）
let PICK_KEYS, fpsEl, framesOpen, game, openPick, isPaused, pickSel, renderPick, screenDir, setPaused, startMatch, toggleFrames;
export function bindInput(o) { ({ PICK_KEYS, fpsEl, framesOpen, game, openPick, isPaused, pickSel, renderPick, screenDir, setPaused, startMatch, toggleFrames } = o); }

// =====================================================================
// 輸入：玩家與 CPU 共用同一種「控制器」介面
//   mx, mz：移動方向（平台座標）；strongHeld、shieldHeld：按住狀態；take(name)：取用剛按下的鍵（有短暫緩衝）
// =====================================================================
export const keys = new Set();
export const human = makeController();
// 抓取、防禦、空中閃避已停用：不綁按鍵，CPU 也不使用（引擎裡的處理保留，之後想加回來只要重新綁鍵）
// W：地面 = 跳躍，空中 = 上升技（每次離地一次）；D：攻擊；A：重擊
// S：翻滾閃避（往方向鍵的方向；沒按方向就往面朝的方向）
// S：翻滾閃避（往按著的方向；沒按就往面朝的方向）；快速按兩下方向鍵 + D = 突進
// 按鍵配置：W A S D 移動（方向鍵也可以）、空白鍵 跳躍、J 攻擊、K 翻滾、L 重擊、I 彈反、P 嘲諷
const KEYMAP = { Space: 'jump', KeyJ: 'atk', KeyL: 'strong', KeyK: 'roll', KeyP: 'taunt', KeyI: 'parry' };
const DIRKEYS = { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };   // [螢幕右方, 螢幕下方]
const ARROWS = Object.keys(DIRKEYS);
const tap = { code: '', time: -1e9, ready: -1e9, dir: '' };
addEventListener('keydown', e => {
  if (e.code in KEYMAP || ARROWS.includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (!e.repeat) {
    // 快速按兩下同一個方向鍵（0.28 秒內），接著 0.4 秒內按 J = 往那個方向突進
    if (ARROWS.includes(e.code)) {
      const now = performance.now();
      if (tap.code === e.code && now - tap.time < 280) { tap.ready = now; tap.dir = e.code; }
      tap.code = e.code; tap.time = now;
    }
    if (e.code === 'KeyJ' && performance.now() - tap.ready < 400) {
      const [sx, sy] = DIRKEYS[tap.dir] || [0, 0];
      const [lx, lz] = screenDir(sx, sy);
      human.lungeDir = { x: lx, z: lz };   // 螢幕方向 → 平台座標
      human.press('lunge'); tap.ready = -1e9;
    }
    else if (KEYMAP[e.code]) human.press(KEYMAP[e.code], KEYMAP[e.code] === 'roll' ? 0.3 : 0.15);   // 翻滾的輸入多保留一下，被打中時提早按也有效
    if (e.code === 'KeyR') startMatch();
    if (e.code === 'Enter' && tut.active) endTutorial();
    if (e.code === 'KeyH') { const pn = document.getElementById('panel'); pn.classList.toggle('hidden'); pn.classList.toggle('open', !pn.classList.contains('hidden')); }
    if (e.code === 'KeyF') fpsEl.style.display = fpsEl.style.display === 'none' ? '' : 'none';
    if (e.code === 'KeyT') toggleFrames();
    if (e.code === 'KeyO') toggleAssist();   // 2026-12-09 輔助瞄準開關（畫面左下也有按鈕）
    if (e.code === 'KeyG') document.body.classList.toggle('showUi');   // 2026-12-11 使用者：左下角那排按鈕平常藏起來，按 G 才出現
    if (e.code === 'Escape') { if (framesOpen()) toggleFrames(false); else setPaused(!isPaused()); }
  }
});
addEventListener('keyup', e => keys.delete(e.code));
// 2026-12-09 輔助瞄準：左下角按鈕（和 O 鍵同效果），按鈕上寫目前開或關
function assistLabel() { const b = document.getElementById('assistBtn'); if (!b) return;
  const zh = getLang() !== 'en'; b.textContent = (zh ? '輔助瞄準：' : 'Aim assist: ') + (ASSIST.on ? (zh ? '開' : 'ON') : (zh ? '關' : 'OFF')) + '（O）'; b.classList.toggle('on', ASSIST.on); }
function toggleAssist() { ASSIST.on = !ASSIST.on; assistLabel(); assistToast(); }
{ const b = document.getElementById('assistBtn'); if (b) b.addEventListener('click', e => { e.currentTarget.blur(); toggleAssist(); }); assistLabel();
  document.getElementById('langBtn')?.addEventListener('click', () => setTimeout(assistLabel, 0)); }
// 輔助瞄準開關的提示：左下角淡淡一行，1.6 秒後淡出
function assistToast() {
  let el = document.getElementById('assistToast');
  if (!el) { el = document.createElement('div'); el.id = 'assistToast';
    el.style.cssText = 'position:fixed;left:16px;bottom:12px;font:600 15px/1.4 ui-monospace,monospace;color:#fff;background:rgba(0,0,0,.6);padding:4px 10px;border-radius:4px;pointer-events:none;z-index:50;transition:opacity .4s'; document.body.appendChild(el); }
  el.textContent = '輔助瞄準：' + (ASSIST.on ? '開' : '關') + '（O）'; el.style.opacity = 1;
  clearTimeout(el._t); el._t = setTimeout(() => { el.style.opacity = 0; }, 1600);
}
addEventListener('blur', () => { keys.clear(); if (game.state === 'play') setPaused(true); });

// ---- 手把 ----
const PAD_DEAD = 0.18;                          // 搖桿死區：小於這個量當作沒推
const padPrev = { b: [], full: false, calmT: 0, flickT: -1e9, flickDir: [0, 0] };
function padFor(n) {                            // 第 n 支連上的手把（不管瀏覽器給的編號是幾號）
  const list = navigator.getGamepads ? [...navigator.getGamepads()].filter(g => g && g.connected) : [];
  return list[n] || null;
}
const pickOpen = () => { const el = document.getElementById('pick'); return !!(el && el.classList.contains('on')); };
// 選單操作：跟遊戲的物理步分開，每個畫面讀一次（暫停中也要能讀）
//   Menu ≡ 暫停／繼續、暫停中 Y 重新開始、⧉ View 幀數表、X 選角色；選角畫面：左右換角色、上下換「你／對手」、A 開始、B 取消
const menuPad = { b: [], dir: '', row: 'char' };
function pollMenuPad() {
  requestAnimationFrame(pollMenuPad);
  const gp = padFor(0); if (!gp) { menuPad.b = []; return; }
  const b = i => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
  const hit = i => b(i) && !menuPad.b[i];
  const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
  const dir = b(14) || ax < -0.6 ? 'L' : b(15) || ax > 0.6 ? 'R' : b(12) || ay < -0.6 ? 'U' : b(13) || ay > 0.6 ? 'D' : '';
  const newDir = dir && dir !== menuPad.dir ? dir : '';
  if (pickOpen()) {
    if (newDir === 'U' || newDir === 'D') menuPad.row = menuPad.row === 'char' ? 'foe' : 'char';
    if (newDir === 'L' || newDir === 'R') {
      const i = PICK_KEYS.indexOf(pickSel[menuPad.row]), n = PICK_KEYS.length;
      pickSel[menuPad.row] = PICK_KEYS[(i + (newDir === 'R' ? 1 : n - 1)) % n];
    }
    if (newDir) renderPick();
    for (const box of document.querySelectorAll('#pick .opts')) box.classList.toggle('focus', box.dataset.side === menuPad.row);
    if (hit(0)) document.getElementById('pickGo').click();
    else if (hit(1) || hit(9)) document.getElementById('pickCancel').click();
  } else if (framesOpen()) {
    if (hit(8) || hit(9) || hit(1)) toggleFrames(false);
  } else if (tut.active && hit(9)) endTutorial();
  else if (hit(9)) setPaused(!isPaused());
  else if (isPaused()) {
    if (hit(3)) { setPaused(false); startMatch(); }
    else if (hit(8)) toggleFrames(true);
    else if (hit(2)) { menuPad.row = 'char'; openPick(true); }
    else if (hit(0)) setPaused(false);
  }
  menuPad.dir = dir;
  for (let i = 0; i < gp.buttons.length; i++) menuPad.b[i] = b(i);
}
requestAnimationFrame(pollMenuPad);
export function updateHuman(dt) {
  human.tick(dt);
  let sx = 0, sy = 0;
  for (const k in DIRKEYS) if (keys.has(k)) { sx += DIRKEYS[k][0]; sy += DIRKEYS[k][1]; }
  sx = Math.max(-1, Math.min(1, sx)); sy = Math.max(-1, Math.min(1, sy));
  human.strongHeld = keys.has('KeyL');
  human.tauntHeld = keys.has('KeyP');
  // Xbox 手把（瀏覽器的標準配置；PS 手把位置相同）：左搖桿／十字鍵 移動（推一半走、推到底跑）、A 跳躍（空中再按＝上升技）、
  //   X 攻擊、Y 重擊（按住蓄力；RT 也可以）、B 翻滾（LB 也可以）、RB 彈反、LT 嘲諷（按住繼續跳）；快速把搖桿推到底 + X ＝ 突進
  const gp = padFor(0);
  if (gp && !isPaused() && !pickOpen()) {
    const b = i => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
    let ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    const dx = (b(15) ? 1 : 0) - (b(14) ? 1 : 0), dy = (b(13) ? 1 : 0) - (b(12) ? 1 : 0);
    if (dx || dy) { ax = dx; ay = dy; }
    let mag = Math.hypot(ax, ay);
    if (mag < PAD_DEAD) mag = 0; else { const k = Math.min(1, (mag - PAD_DEAD) / (0.9 - PAD_DEAD)) / Math.hypot(ax, ay); sx = ax * k; sy = ay * k; }
    // 彈搖桿：從中間在 0.12 秒內推到底 → 0.4 秒內按 X 就是突進（往推的方向）
    const now = performance.now();
    if (mag < 0.3) padPrev.calmT = now;
    const full = mag > 0.85;
    if (full && !padPrev.full && now - (padPrev.calmT || 0) < 120) { padPrev.flickT = now; padPrev.flickDir = [ax / mag, ay / mag]; }
    padPrev.full = full;
    const MAP = [[0, 'jump'], [2, 'atk'], [3, 'strong'], [7, 'strong'], [1, 'roll'], [4, 'roll'], [5, 'parry'], [6, 'taunt']];
    for (const [i, act] of MAP) {
      const down = b(i);
      if (down && !padPrev.b[i]) {
        if (act === 'atk' && now - (padPrev.flickT || -1e9) < 400) {
          const [lx, lz] = screenDir(padPrev.flickDir[0], padPrev.flickDir[1]);
          human.lungeDir = { x: lx, z: lz }; human.press('lunge'); padPrev.flickT = -1e9;
        } else human.press(act, act === 'roll' ? 0.3 : 0.15);
      }
      padPrev.b[i] = down;
    }
    if (b(3) || b(7)) human.strongHeld = true;
    if (b(6)) human.tauntHeld = true;
  } else padPrev.b = [];
  const l = Math.hypot(sx, sy);
  if (l > 1) { sx /= l; sy /= l; }
  [human.mx, human.mz] = screenDir(sx, sy);      // 螢幕方向 → 平台座標（跟著鏡頭目前的方向）
}

// 2026-12-11 使用者：左下角按鈕（輔助瞄準、選角色、教程、幀數表、語言）平常看不到，按 G 切換
{ const st = document.createElement('style'); st.textContent = 'body:not(.showUi) #assistBtn, body:not(.showUi) #pickBtn, body:not(.showUi) #tutBtn, body:not(.showUi) #frameBtn, body:not(.showUi) #langBtn { display: none !important; }'; document.head.appendChild(st); }
