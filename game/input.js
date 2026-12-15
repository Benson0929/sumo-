// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 輸入：鍵盤、手把 → 玩家的控制器（和 CPU 用同一種控制器）；選單、暫停的按鍵
import * as THREE from 'three';
import { resultsOn } from '../ui/results.js';   // 2026-12-14 結算畫面
import { endTutorial, tut } from '../ui/tutorial.js';
import { makeController } from "./controller.js";
import { P, ASSIST, TWO_P } from "./params.js";
import { getLang } from "../ui/i18n.js";
import { S } from "./state.js";
import { dev, setDev, onDev } from "./device.js";   // 2026-12-11 最後用的是鍵盤還是手把
// 從 sumo.html 傳進來的東西（bindInput(...) 一次設定）
let PICK_KEYS, fpsEl, framesOpen, game, openPick, isPaused, pickSel, renderPick, setPickMode, screenDir, setPaused, startMatch, toggleFrames;
export function bindInput(o) { ({ PICK_KEYS, fpsEl, framesOpen, game, openPick, isPaused, pickSel, renderPick, setPickMode, screenDir, setPaused, startMatch, toggleFrames } = o); }

// =====================================================================
// 輸入：玩家與 CPU 共用同一種「控制器」介面
//   mx, mz：移動方向（平台座標）；strongHeld、shieldHeld：按住狀態；take(name)：取用剛按下的鍵（有短暫緩衝）
// =====================================================================
export const keys = new Set();
export const human = makeController();
export const human2 = makeController();   // 雙人模式：第二支手把（2P，取代 CPU）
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
    const kb = !TWO_P;   // 雙人模式：鍵盤不能操作角色（只用手把），其他按鍵（R、Esc、H…）照常
    if (kb && (KEYMAP[e.code] || DIRKEYS[e.code])) setDev('kb');
    // 快速按兩下同一個方向鍵（0.28 秒內），接著 0.4 秒內按 J = 往那個方向突進
    if (kb && ARROWS.includes(e.code)) {
      const now = performance.now();
      if (tap.code === e.code && now - tap.time < 280) { tap.ready = now; tap.dir = e.code; }
      tap.code = e.code; tap.time = now;
    }
    if (kb && e.code === 'KeyJ' && performance.now() - tap.ready < 400) {
      const [sx, sy] = DIRKEYS[tap.dir] || [0, 0];
      const [lx, lz] = screenDir(sx, sy);
      human.lungeDir = { x: lx, z: lz };   // 螢幕方向 → 平台座標
      human.press('lunge'); tap.ready = -1e9;
    }
    else if (kb && KEYMAP[e.code]) human.press(KEYMAP[e.code], KEYMAP[e.code] === 'roll' ? 0.3 : 0.15);   // 翻滾的輸入多保留一下，被打中時提早按也有效
    if (e.code === 'KeyR') startMatch();
    if (e.code === 'Enter' && tut.active) endTutorial();
    if (e.code === 'KeyH') { const pn = document.getElementById('panel'); pn.classList.toggle('hidden'); pn.classList.toggle('open', !pn.classList.contains('hidden')); }
    if (e.code === 'KeyF') fpsEl.style.display = fpsEl.style.display === 'none' ? '' : 'none';
    if (e.code === 'KeyT') toggleFrames();
    if (e.code === 'KeyO') toggleAssist();   // 2026-12-09 輔助瞄準開關（畫面左下也有按鈕）
    if (e.code === 'KeyG') document.body.classList.toggle('showUi');   // 2026-12-11 使用者：左下角那排按鈕平常藏起來，按 G 才出現
    if (e.code === 'Escape' && !resultsOn()) { if (framesOpen()) toggleFrames(false); else setPaused(!isPaused()); }   // 結算畫面上不開暫停選單
  }
});
addEventListener('keyup', e => keys.delete(e.code));
// 2026-12-09 輔助瞄準：左下角按鈕（和 O 鍵同效果），按鈕上寫目前開或關
function assistLabel() { const b = document.getElementById('assistBtn'); if (!b) return;
  const zh = getLang() !== 'en'; b.textContent = (zh ? '輔助瞄準：' : 'Aim assist: ') + (ASSIST.on ? (zh ? '開' : 'ON') : (zh ? '關' : 'OFF')) + (dev.p1 === 'pad' ? (zh ? '（右搖桿）' : ' (R3)') : '（O）'); b.classList.toggle('on', ASSIST.on); }
function toggleAssist(who = 1) { if (who === 2) { ASSIST.on2 = !ASSIST.on2; ASSIST.manual2 = true; } else { ASSIST.on = !ASSIST.on; ASSIST.manual = true; } assistLabel(); assistToast(who); }
// 2026-12-11 使用者：拿手把玩時輔助瞄準預設開、用鍵盤預設關；自己按過開關（O、按鈕、右搖桿）之後就照自己的選擇
onDev(d => { if (!ASSIST.manual) { ASSIST.on = d === 'pad'; assistLabel(); } });
{ const b = document.getElementById('assistBtn'); if (b) b.addEventListener('click', e => { e.currentTarget.blur(); toggleAssist(); }); assistLabel();
  document.getElementById('langBtn')?.addEventListener('click', () => setTimeout(assistLabel, 0)); }
// 輔助瞄準開關的提示：左下角淡淡一行，1.6 秒後淡出
function assistToast(who = 1) {
  let el = document.getElementById('assistToast');
  if (!el) { el = document.createElement('div'); el.id = 'assistToast';
    el.style.cssText = 'position:fixed;left:16px;bottom:12px;font:600 15px/1.4 ui-monospace,monospace;color:#fff;background:rgba(0,0,0,.6);padding:4px 10px;border-radius:4px;pointer-events:none;z-index:50;transition:opacity .4s'; document.body.appendChild(el); }
  const on = who === 2 ? ASSIST.on2 : ASSIST.on, zh = getLang() !== 'en';
  el.textContent = (TWO_P ? (who === 2 ? '2P ' : '1P ') : '') + (zh ? '輔助瞄準：' : 'Aim assist: ') + (on ? (zh ? '開' : 'ON') : (zh ? '關' : 'OFF')) + (TWO_P || dev.p1 === 'pad' ? (zh ? '（按右搖桿）' : ' (R3)') : '（O）');
  el.style.left = who === 2 ? 'auto' : '16px'; el.style.right = who === 2 ? '16px' : 'auto'; el.style.opacity = 1;
  clearTimeout(el._t); el._t = setTimeout(() => { el.style.opacity = 0; }, 1600);
}
addEventListener('blur', () => { keys.clear(); if (game.state === 'play') setPaused(true); });

// ---- 手把 ----
const PAD_DEAD = 0.18;                          // 搖桿死區：小於這個量當作沒推
function padFor(n) {                            // 第 n 支連上的手把（不管瀏覽器給的編號是幾號）
  const list = navigator.getGamepads ? [...navigator.getGamepads()].filter(g => g && g.connected) : [];
  return list[n] || null;
}
const pickOpen = () => { const el = document.getElementById('pick'); return !!(el && el.classList.contains('on')); };
// 選單操作：跟遊戲的物理步分開，每個畫面讀一次（暫停中也要能讀）
//   Menu ≡ 暫停／繼續、暫停中 Y 重新開始、⧉ View 幀數表、X 選角色；選角畫面：左右換角色、上下換「你／對手」、A 開始、B 取消
const menuPad = { b: [], dir: '', row: 'char' }, menuPad2 = { b: [], dir: '' };
function padRead(gp, st) {            // 一支手把這一格的選單輸入：hit(i) 剛按下、newDir 剛推的方向
  const b = i => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
  const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
  const dir = b(14) || ax < -0.6 ? 'L' : b(15) || ax > 0.6 ? 'R' : b(12) || ay < -0.6 ? 'U' : b(13) || ay > 0.6 ? 'D' : '';
  const r = { hit: i => b(i) && !st.b[i], newDir: dir && dir !== st.dir ? dir : '' };
  r.done = () => { st.dir = dir; for (let i = 0; i < gp.buttons.length; i++) st.b[i] = b(i); };
  return r;
}
const cycleChar = (side, d) => { const i = PICK_KEYS.indexOf(pickSel[side]), n = PICK_KEYS.length; pickSel[side] = PICK_KEYS[(i + (d === 'R' ? 1 : n - 1)) % n]; };
function pollMenuPad() {
  requestAnimationFrame(pollMenuPad);
  const gp = padFor(0), gp2 = padFor(1);
  const p1 = gp ? padRead(gp, menuPad) : null;
  const p2 = gp2 && (TWO_P || pickOpen()) ? padRead(gp2, menuPad2) : null;   // 第二支手把：雙人模式、或選角畫面（選 2P 時）才讀
  if (!gp) menuPad.b = []; if (!gp2) menuPad2.b = [];
  if (pickOpen()) {
    const two = pickSel.mode === 'p2';
    // 第一支手把＝1P：上下換行（你／對手是／對手；雙人時沒有「對手」那行，2P 自己選）、左右換、A 確定
    const rows = two ? ['char', 'mode'] : ['char', 'mode', 'foe'];
    if (!rows.includes(menuPad.row)) menuPad.row = 'char';
    let dirty = false;
    if (p1) {
      const nd = p1.newDir;
      if ((nd === 'U' || nd === 'D') && !pickSel.ready[0]) { const i = rows.indexOf(menuPad.row); menuPad.row = rows[(i + (nd === 'D' ? 1 : rows.length - 1)) % rows.length]; dirty = true; }
      if ((nd === 'L' || nd === 'R') && !pickSel.ready[0]) {
        if (menuPad.row === 'mode') setPickMode(pickSel.mode === 'p2' ? 'cpu' : 'p2'); else cycleChar(menuPad.row, nd);
        dirty = true;
      }
      if (p1.hit(0)) {
        if (pickSel.mode === 'p2') { pickSel.ready[0] = true; dirty = true; }
        else document.getElementById('pickGo').click();
      } else if (p1.hit(1) || p1.hit(9)) {
        if (pickSel.mode === 'p2' && pickSel.ready[0]) { pickSel.ready[0] = false; dirty = true; }
        else document.getElementById('pickCancel').click();
      }
    }
    // 第二支手把＝2P（只在選了雙人時）：左右換自己的角色、A 準備、B 取消準備
    if (p2 && pickSel.mode === 'p2') {
      if ((p2.newDir === 'L' || p2.newDir === 'R') && !pickSel.ready[1]) { cycleChar('foe', p2.newDir); dirty = true; }
      if (p2.hit(0)) { pickSel.ready[1] = true; dirty = true; }
      else if (p2.hit(1)) { pickSel.ready[1] = false; dirty = true; }
    }
    if (dirty) renderPick();
    for (const box of document.querySelectorAll('#pick .opts')) box.classList.toggle('focus', box.dataset.side === menuPad.row || (pickSel.mode === 'p2' && box.dataset.side === 'foe' && !pickSel.ready[1]));
    if (pickSel.mode === 'p2' && pickSel.ready[0] && pickSel.ready[1]) { pickSel.ready = [false, false]; document.getElementById('pickGo').click(); }
  } else if (p1 || p2) {
    const any = i => (p1 && p1.hit(i)) || (p2 && p2.hit(i));
    if (framesOpen()) { if (p1 && (p1.hit(8) || p1.hit(9) || p1.hit(1))) toggleFrames(false); }
    else if (tut.active && p1 && p1.hit(9)) endTutorial();
    else if (!isPaused() && any(8)) document.body.classList.toggle('showUi');   // 2026-12-11 使用者：手把上也要有跟 G 一樣的鍵 → ⧉ View 鍵（比賽中）顯示／隱藏左下角按鈕
    else if (any(9)) { if (!resultsOn()) setPaused(!isPaused()); }   // 結算畫面上不開暫停選單                       // 雙人模式：兩支手把的 ≡ 都能暫停
    else if (isPaused() && p1) {
      if (p1.hit(3)) { setPaused(false); startMatch(); }
      else if (p1.hit(8)) toggleFrames(true);
      else if (p1.hit(2)) { menuPad.row = 'char'; openPick(true); }
      else if (p1.hit(0)) setPaused(false);
    }
  }
  if (p1) p1.done(); if (p2) p2.done();
  padWaitCheck();
}
requestAnimationFrame(pollMenuPad);
// 一支手把 → 一個控制器
//   Xbox 手把（瀏覽器的標準配置；PS 手把位置相同）：左搖桿／十字鍵 移動（推到約六成就是全速）、A 跳躍（空中再按＝上升技）、
//   X 攻擊、Y 重擊（按住蓄力；RT 也可以）、B 翻滾（LB 也可以）、RB 彈反、LT 嘲諷（按住繼續跳）；快速把搖桿推到底 + X ＝ 突進
//   右搖桿按下（R3）＝自己的輔助瞄準開關（2026-12-11 雙人模式各自開關）
// 2026-12-11 使用者：電視上用手把很難打到人 → 按鍵改成高頻率讀取（setInterval 4ms，跟畫面幾格無關、打擊停格時也照讀），
//   一按下就放進控制器的緩衝（跟鍵盤事件一樣），快速點按和停格中按的鍵不會再漏掉。搖桿方向還是每一步讀最新的
const PAD_FULL = 0.6;                           // 搖桿推到這個量就是全速（原本要推到 0.9）
const PAD_MAP = [[0, 'jump'], [2, 'atk'], [3, 'strong'], [7, 'strong'], [1, 'roll'], [4, 'roll'], [5, 'parry'], [6, 'taunt'], [11, 'assist']];
const padStates = [{ b: [], full: false, calmT: 0, flickT: -1e9, flickDir: [0, 0] }, { b: [], full: false, calmT: 0, flickT: -1e9, flickDir: [0, 0] }];
const padBtn = (gp, i) => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
function padStick(gp) {                         // 左搖桿（十字鍵優先）→ [螢幕右, 螢幕下, 原始推的量, 原始 x, 原始 y]
  let ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
  const dx = (padBtn(gp, 15) ? 1 : 0) - (padBtn(gp, 14) ? 1 : 0), dy = (padBtn(gp, 13) ? 1 : 0) - (padBtn(gp, 12) ? 1 : 0);
  if (dx || dy) { ax = dx; ay = dy; }
  const mag = Math.hypot(ax, ay);
  if (mag < PAD_DEAD) return [0, 0, mag, ax, ay];
  const k = Math.min(1, (mag - PAD_DEAD) / (PAD_FULL - PAD_DEAD)) / mag;
  return [ax * k, ay * k, mag, ax, ay];
}
function padEdges(gp, ctl, st, who, live) {     // 按鍵「剛按下」→ 放進控制器；彈搖桿偵測也在這裡（要準確的時間）
  const now = performance.now(), [, , mag, ax, ay] = padStick(gp);
  if (mag < 0.3) st.calmT = now;
  const full = mag > 0.85;
  if (full && !st.full && now - (st.calmT || 0) < 120) { st.flickT = now; st.flickDir = [ax / mag, ay / mag]; }   // 從中間在 0.12 秒內推到底
  st.full = full;
  let used = mag > 0.5;
  for (const [i, act] of PAD_MAP) {
    const down = padBtn(gp, i);
    if (down && !st.b[i]) {
      used = true;
      if (!live) { /* 暫停、選角中：不放進遊戲 */ }
      else if (act === 'assist') toggleAssist(who);
      else if (act === 'atk' && now - (st.flickT || -1e9) < 400) {
        const [lx, lz] = screenDir(st.flickDir[0], st.flickDir[1]);
        ctl.lungeDir = { x: lx, z: lz }; ctl.press('lunge'); st.flickT = -1e9;
      } else ctl.press(act, act === 'roll' ? 0.3 : 0.15);
    }
    st.b[i] = down;
  }
  if (used && who === 1 && !TWO_P) setDev('pad');
}
function pollPadButtons() {
  if (!game) return;                            // 還沒 bindInput
  const live = !isPaused() && !pickOpen();
  const gp = padFor(0);
  if (gp) padEdges(gp, human, padStates[0], 1, live); else padStates[0].b = [];
  const gp2 = TWO_P ? padFor(1) : null;
  if (gp2) padEdges(gp2, human2, padStates[1], 2, live); else padStates[1].b = [];
}
setInterval(pollPadButtons, 4);
export function updateHuman(dt) {
  pollPadButtons();                             // 這一步也讀一次（計時器被瀏覽器延後時不會漏）
  human.tick(dt); human2.tick(dt);
  let sx = 0, sy = 0;
  if (!TWO_P) for (const k in DIRKEYS) if (keys.has(k)) { sx += DIRKEYS[k][0]; sy += DIRKEYS[k][1]; }
  sx = Math.max(-1, Math.min(1, sx)); sy = Math.max(-1, Math.min(1, sy));
  human.strongHeld = !TWO_P && keys.has('KeyL');
  human.tauntHeld = !TWO_P && keys.has('KeyP');
  human2.strongHeld = false; human2.tauntHeld = false;
  const live = !isPaused() && !pickOpen();
  const gp = padFor(0);
  if (gp && live) {
    const [px, py, mag] = padStick(gp);
    if (mag >= PAD_DEAD) { sx = px; sy = py; }
    if (padBtn(gp, 3) || padBtn(gp, 7)) human.strongHeld = true;
    if (padBtn(gp, 6)) human.tauntHeld = true;
  }
  setMove(human, sx, sy);
  let tx = 0, ty = 0;
  const gp2 = TWO_P ? padFor(1) : null;
  if (gp2 && live) {
    [tx, ty] = padStick(gp2);
    if (padBtn(gp2, 3) || padBtn(gp2, 7)) human2.strongHeld = true;
    if (padBtn(gp2, 6)) human2.tauntHeld = true;
  }
  setMove(human2, tx, ty);
}
function setMove(c, sx, sy) {
  const l = Math.hypot(sx, sy);
  if (l > 1) { sx /= l; sy /= l; }
  [c.mx, c.mz] = screenDir(sx, sy);      // 螢幕方向 → 平台座標（跟著鏡頭目前的方向）
}
export const padCount = () => navigator.getGamepads ? [...navigator.getGamepads()].filter(g => g && g.connected).length : 0;

// 2026-12-11 使用者：左下角按鈕（輔助瞄準、選角色、教程、幀數表、語言）平常看不到，按 G 切換
{ const st = document.createElement('style'); st.textContent = 'body:not(.showUi) #assistBtn, body:not(.showUi) #pickBtn, body:not(.showUi) #tutBtn, body:not(.showUi) #frameBtn, body:not(.showUi) #langBtn { display: none !important; }'; document.head.appendChild(st); }

// 2026-12-11 雙人模式：沒有兩支手把（或比賽中拔掉一支）→ 暫停，畫面中間說明要接兩支手把
//   瀏覽器要等手把上按過一個鍵才會「看到」它，所以剛開頁面時也會先停在這裡
let padWaitEl = null;
function padWaitCheck() {
  if (!TWO_P) return;
  const n = padCount(), need = n < 2 && !pickOpen();
  if (need && !isPaused() && game.state !== 'over') setPaused(true);
  if (!padWaitEl) {
    padWaitEl = document.createElement('div'); padWaitEl.id = 'padWait';
    padWaitEl.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:70;padding:18px 26px;background:rgba(0,0,0,.82);border:1px solid #444;border-radius:8px;color:#eee;font:400 15px/1.7 "Helvetica Neue",sans-serif;text-align:center;pointer-events:none;display:none;white-space:pre-line';
    document.body.appendChild(padWaitEl);
  }
  padWaitEl.style.display = need ? '' : 'none';
  if (need) {
    const zh = getLang() !== 'en', t = zh
      ? `雙人模式：請接上兩支手把\n現在偵測到 ${n} 支——接上後在每支手把上按任一鍵\n兩支都偵測到後，按 A 繼續`
      : `Versus mode: connect two controllers\n${n} detected — press any button on each controller\nThen press A to continue`;
    if (padWaitEl.textContent !== t) padWaitEl.textContent = t;
  }
}
