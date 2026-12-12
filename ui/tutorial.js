// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 教學：第一次打開網頁時照著指示把每個動作做一次（可以跳過）
import * as THREE from 'three';
import { tr, getLang } from "./i18n.js";
import { spark } from "../fx/particles.js";
import { dev, onDev } from "../game/device.js";   // 2026-12-11 拿手把時改顯示手把按鍵
// 從 sumo.html 傳進來的東西（bindTutorial(...) 一次設定）
let CLASH_NEED, ROW_PTS, cpu, edgeDist, fromUV, game, human, keys, player, resetFighter, startMatch, toU;
export function bindTutorial(o) { ({ CLASH_NEED, ROW_PTS, cpu, edgeDist, fromUV, game, human, keys, player, resetFighter, startMatch, toU } = o); }

// =====================================================================
// 教程：第一次打開網頁時，照著指示把每個動作做一次（可以跳過；左下角按鈕可以重看）
//   對手站著不動當沙包，雙方的量表不會累積，掉出平台會被放回來，所以教程中不會分出勝負
// =====================================================================
export const TUT_STEPS = [
  { id: 'move',   keys: ['W', 'A', 'S', 'D'], pad: ['LS'], need: 1 },   // need：要做幾次（沒寫 = TUT_NEED 次）
  { id: 'jump',   keys: ['Space'], pad: ['A'] },
  { id: 'up',     keys: ['Space', '+', 'Space'], pad: ['A', '+', 'A'] },
  { id: 'roll',   keys: ['K'], pad: ['B'] },
  { id: 'jab',    keys: ['J', 'J', 'J'], pad: ['X', 'X', 'X'] },
  { id: 'strong', keys: ['L'], pad: ['Y'] },
  { id: 'charge', keys: ['L'], pad: ['Y'], hold: true },
  { id: 'dash',   keys: ['D', 'D', 'J'], pad: ['LS!', '+', 'X'] },
  { id: 'air',    keys: ['Space', '+', 'J'], pad: ['A', '+', 'X'] },
  { id: 'slam',   keys: ['Space', '+', 'L'], pad: ['A', '+', 'Y'] },
  { id: 'parry',  keys: ['I'], pad: ['RB'] },
  { id: 'clash',  keys: ['J', '/', 'L'], pad: ['X', '/', 'Y'], times: 12 },
];
export const ROLL_A_LAG = 0.03, ROLL_A_FROM = 0.1;   // 翻滾後接 A 的空檔（秒）；翻滾開始多久之後按的 A 才會被記下來
const TUT_NEED = 2;                      // 除了移動以外，每個動作要做幾次才算過
const TUT_CHARGE = 0.2;                 // 蓄力重擊這一步要蓄到多少才算（0.2 ≈ 按住約 0.6 秒，身體已經發光）
export const tut = { active: false, step: 0, phase: 'run', t: 0, prog: 0, lit: 0, idleT: 0, wasGround: true, px: 0, pz: 0, count: 0 };
const tutEl = document.getElementById('tut');
export function tutWanted() {
  const q = new URLSearchParams(location.search).get('tut');     // 網址加 ?tut=1 強制顯示、?tut=0 不顯示
  if (q === '0') return false; if (q === '1') return true;
  try { return !localStorage.getItem('sumo-tut-done'); } catch (e) { return true; }
}
export function renderTut() {
  if (!tut.active) return;
  const end = tut.step >= TUT_STEPS.length, st = TUT_STEPS[Math.min(tut.step, TUT_STEPS.length - 1)];
  const need = end ? 1 : st.need || TUT_NEED;
  tutEl.querySelector('.tstep').textContent = tr('tutStep')(Math.min(tut.step + 1, TUT_STEPS.length), TUT_STEPS.length) + (need > 1 ? `　·　${Math.min(tut.count, need)} / ${need}` : '');
  tutEl.querySelector('.ttitle').textContent = end ? tr('tutEnd') : tr('tut')[st.id][0];
  const pad = dev.p1 === 'pad';
  tutEl.querySelector('.tdesc').textContent = end ? tr('tutEndD') : pad ? tr('tutPad')[st.id] : tr('tut')[st.id][1];
  const sk = document.getElementById('tutSkip'); sk.dataset.i18n = pad ? 'tutSkipPad' : 'tutSkip'; sk.textContent = tr(sk.dataset.i18n);
  const kb = tutEl.querySelector('.tkeys'); kb.textContent = '';
  if (!end) {
    const zh = getLang() === 'zh', padName = { LS: zh ? '左搖桿' : 'L-Stick', 'LS!': zh ? '左搖桿推到底' : 'Flick L-Stick' };
    (pad ? st.pad.map(k => padName[k] || k) : st.keys).forEach(k => { const e = document.createElement(k === '+' || k === '/' ? 'span' : 'kbd'); e.textContent = k; kb.appendChild(e); });
    if (st.hold) { const e = document.createElement('span'); e.textContent = getLang() === 'zh' ? '按住' : 'hold'; kb.insertBefore(e, kb.firstChild); }
    if (st.times) { const e = document.createElement('span'); e.textContent = '× ' + st.times; kb.appendChild(e); }
  }
  tutEl.classList.toggle('done', tut.phase === 'done' || tut.phase === 'again' || end);
}
function tutPlaceCpu() {                   // 把沙包放回玩家面前（平台中央附近）
  const [x, z] = fromUV(toU(player.x, player.z) > 0.3 ? -1.3 : 1.3, 0);
  Object.assign(cpu, { x, z, y: 0, vx: 0, vz: 0, vy: 0, ground: true, move: null, hitstun: 0, lag: 0, roll: null, ledge: null, helpless: false, launched: false, out: false, dead: 0, invuln: 0 });
  cpu.yaw = Math.atan2(player.x - cpu.x, player.z - cpu.z);
  spark(cpu.x, 1.0, cpu.z, 6, 0xbfe3ff);
}
function tutSetStep(i) {
  tut.step = i; tut.phase = i >= TUT_STEPS.length ? 'end' : 'run'; tut.t = 0; tut.prog = 0; tut.lit = 0; tut.idleT = 0; tut.count = 0;
  if (i < TUT_STEPS.length && !game.clash) {
    cpu.pct = TUT_STEPS[i].id === 'clash' ? ROW_PTS - 4 : 0; cpu.locked = 0;
    if (!cpu.ground || cpu.hitstun > 0 || Math.hypot(cpu.x - player.x, cpu.z - player.z) > 3.2 || edgeDist(cpu.x, cpu.z) < 1.4) tutPlaceCpu();
  }
  renderTut();
}
export function beginTutorial() { tut.active = true; tutEl.classList.add('on'); tutSetStep(0); }
export function endTutorial() {
  tut.active = false; tutEl.classList.remove('on', 'done');
  try { localStorage.setItem('sumo-tut-done', '1'); } catch (e) {}
  startMatch();
}
export function stepTutorial(dt) {
  const p = player, st = TUT_STEPS[tut.step], bar = tutEl.querySelector('.tbar i');
  if (game.state !== 'play') { tut.wasGround = p.ground; tut.px = p.x; tut.pz = p.z; return; }
  // 教程中不分勝負：玩家的量表不累積；掉出去就放回平台
  p.pct = 0; p.locked = 0;
  if (edgeDist(p.x, p.z) < -3 || p.y < -4) { resetFighter(p, -1); p.pct = 0; }
  if (!game.clash && (edgeDist(cpu.x, cpu.z) < -0.6 || cpu.y < -2 || cpu.ledge)) tutPlaceCpu();
  if (tut.phase === 'end') { tut.t += dt; if (tut.t > 2.2) endTutorial(); return; }
  if (tut.phase === 'done') { tut.t += dt; if (tut.t > 0.9) tutSetStep(tut.step + 1); return; }
  if (tut.phase === 'again') {             // 做完一次：等這個動作結束、人回到地面，再做下一次
    tut.t += dt;
    if (!game.clash) { if (st.id === 'clash') { cpu.locked = 0; cpu.pct = ROW_PTS - 4; } else { cpu.pct = 0; cpu.locked = 0; } }
    if (tut.t > 0.7 && !p.move && !p.roll && p.ground && !(p.hitstun > 0) && !game.clash && !(p.finHold > 0)) {
      if (!cpu.ground || cpu.hitstun > 0 || Math.hypot(cpu.x - p.x, cpu.z - p.z) > 3.2 || edgeDist(cpu.x, cpu.z) < 1.4) tutPlaceCpu();
      tut.phase = 'run'; tut.prog = 0; tut.lit = 0; tut.idleT = 0; tut.wasGround = true; tut.px = p.x; tut.pz = p.z;
      tutEl.querySelector('.tbar i').style.width = '0%';
      tutEl.querySelectorAll('.tkeys kbd').forEach(e => e.classList.remove('lit'));
      renderTut();
    }
    return;
  }
  const m = p.move, id = st.id;
  let done = false, prog = 0;
  if (!game.clash && id !== 'clash') { cpu.pct = 0; cpu.locked = 0; }      // 練習時對手的量表不累積（不會意外觸發 12 連擊）
  if (id === 'move') {
    if (p.ground && (human.mx || human.mz)) tut.prog += Math.hypot(p.x - tut.px, p.z - tut.pz);
    prog = tut.prog / 5; done = prog >= 1;
  } else if (id === 'jump') done = tut.wasGround && !p.ground && p.vy > 2 && !(p.hitstun > 0);
  else if (id === 'up') done = !!m && m.id === 'upSpec';
  else if (id === 'roll') done = !!p.roll;
  else if (id === 'jab') {
    const n = m && m.hit ? (m.id === 'jab1' ? 1 : m.id === 'jab2' ? 2 : m.id === 'jab3' ? 3 : 0) : 0;
    if (n) { tut.lit = Math.max(tut.lit, n); tut.idleT = 0; } else if (!m) { tut.idleT += dt; if (tut.idleT > 0.7) tut.lit = 0; }
    prog = tut.lit / 3; done = tut.lit >= 3;
  } else if (id === 'strong') done = !!m && m.id === 'strong' && m.hit;
  else if (id === 'charge') {
    if (m && m.id === 'strong') { tut.prog = Math.max(m.phase === 'charge' ? 0 : tut.prog, m.charge || 0); prog = Math.min(1, (m.charge || 0) / TUT_CHARGE); done = m.phase !== 'startup' && m.phase !== 'charge' && (m.charge || 0) >= TUT_CHARGE; }
  } else if (id === 'dash') done = !!m && m.id === 'dash';
  else if (id === 'air') done = !!m && m.id === 'air';
  else if (id === 'slam') done = !!m && m.id === 'slam';
  else if (id === 'parry') done = p.parryOk > 0;                       // 彈反成功（對手的重擊被彈開）
  else if (id === 'clash') {
    if (!game.clash && cpu.locked === 0 && cpu.pct < ROW_PTS - 4) cpu.pct = ROW_PTS - 4;     // 量表固定在「差一格就滿」：不會隨時間減少，沒按滿 12 下也會補回來再試一次
    prog = game.clash ? Math.min(1, (game.clash.presses || 0) / CLASH_NEED) : 0; done = cpu.locked >= 1 && !game.clash;
  }
  tut.wasGround = p.ground; tut.px = p.x; tut.pz = p.z;
  bar.style.width = Math.round(Math.max(0, Math.min(1, prog)) * 100) + '%';
  if (id === 'jab') tutEl.querySelectorAll('.tkeys kbd').forEach((e, i) => e.classList.toggle('lit', i < tut.lit));
  if (done) { tut.count++; tut.phase = tut.count >= (st.need || TUT_NEED) ? 'done' : 'again'; tut.t = 0; renderTut(); }
}
document.getElementById('tutSkip').addEventListener('click', e => { endTutorial(); e.currentTarget.blur(); });
document.getElementById('tutBtn').addEventListener('click', e => { e.currentTarget.blur(); startMatch(); beginTutorial(); });

onDev(() => renderTut());   // 換了鍵盤／手板：教程上的按鍵跟著換
