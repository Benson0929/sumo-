// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 比賽流程：倒數、開打、回合結束、整場勝負、重新開始
import * as THREE from 'three';
import { INTRO, OPEN, P, VIEW_Q } from './params.js';
import { S } from './state.js';
import { ai } from './ai.js';
import { human, human2 } from './input.js';
import { TWO_P } from './params.js';
import { tr } from '../ui/i18n.js';
import { goStamp } from '../ui/goBrush.js';
import { emit } from './events.js';   // 2026-12-17 比賽背景音樂（audio/sfx.js 聽 matchStart／matchEnd）
import { rigAssets } from '../fighters/_common/rig.js';
import { resetBearers } from '../match/bearers.js';
import { dissolveEnd } from '../fx/koDissolve.js';
import { clearKoPillars, PILLARS } from '../fx/koPillar.js';
import { clearGameOver, overDone } from '../ui/gameOverBrush.js';
import { STAGE, tilt } from './combat.js';
import { resetStats } from './stats.js';                                              // 2026-12-14 結算畫面的數據
import { hideResults, prepResults, RES_OFF, showResults } from '../ui/results.js';     // 2026-12-14 結算畫面
import { stageResults, unstageResults } from '../match/camera.js';                   // 2026-12-14 結算畫面：兩人站回擂台＋低角度鏡頭
// 從 sumo.html 傳進來的東西（bindMatch(...) 一次設定）
let cpu, fighters, fromUV, player, setPaused, charKeys;
export function bindMatch(o) { ({ cpu, fighters, fromUV, player, setPaused, charKeys } = o); }   // charKeys()：[玩家的角色, 對手的角色]（fighter1～5）



// =====================================================================
// 比賽流程
// =====================================================================
export const msgEl = document.getElementById('msg');
function showMsg(t) { msgEl.textContent = t; msgEl.style.opacity = t ? 1 : 0; }
export const game = { state: 'count', t: 0, round: 0, winner: null, roundWinner: null, clash: null };

export function resetFighter(f, side) {
  if (f.dis) dissolveEnd(f);
  f.ghost = 0;
  Object.assign(f, {
    vx: 0, vz: 0, vy: 0, y: 0, ground: true, pct: 0, calm: 0, locked: 0, out: false, dead: 0,
    airJumps: 1, specUsed: false, dodgeUsed: false, helpless: false, move: null, hitstun: 0, dizzy: 0, lag: 0, invuln: 0,
    shield: 100, shielding: false, shieldStun: 0, parry: null, parryOk: 0, roll: null, dodge: null, ledge: null, ledgeCd: 0, grabbedBy: null,
    spin: 0, hitT: 0, landT: 0, edgeHold: 0, ledgeCount: 0, closeCall: false, launched: false,
  });
  [f.x, f.z] = fromUV(side * 3, 0);       // 每局開始：左右分開站
  f.yaw = Math.atan2(-f.x, -f.z);
}
// 每一局：雙方回到起始位置，短暫 READY 後開打
function startRound() {
  resetFighter(player, -1); resetFighter(cpu, 1);
  Object.assign(tilt, { x: 0, z: 0, vx: 0, vz: 0, y: 0, vy: 0 });
  resetBearers();
  Object.assign(ai, { think: 0.5, shieldT: 0, chargeT: 0, roll: null, jabs: 0, buf: {} });
  human.buf = {}; human2.buf = {};
  clearKoPillars();                          // 上一局的出局光柱還沒收完（例如按 R 重來）就直接清掉
  clearGameOver(); game.finalKO = false;
  game.round++;
  game.state = 'intro'; game.t = 0; game.roundWinner = null;
  for (const f of fighters) {                // 從高處落下
    f.y = INTRO.height; f.vy = 0; f.ground = false; f.introT = 0;
    f.introDelay = (f === cpu ? INTRO.cpuDelay : 0) + (P.openDark > 0.01 && !VIEW_Q ? P.openDark + 0.15 : 0);   // 燈亮之後才落下
  }
  if (P.openDark > 0.01 && !VIEW_Q) { STAGE.dark = P.openDark; STAGE.pop = 0; }   // 回合開始：全黑，燈「啪」一聲亮起
  // 第一回合：鏡頭先在底下繞神像（camera.js 的 openCam），兩人晚一點才開始往下掉；之後的回合照舊只有落下
  game.openCam = OPEN.on && game.round === 1 && !VIEW_Q ? { t: 0 } : null;
  if (game.openCam) for (const f of fighters) f.introDelay += OPEN.fallAt;
  S.slowT = 0; S.slowK = 0.3; S.hitStop = 0;
}
const LASTKO = new URLSearchParams(location.search).get('lastko') === '1';   // 測試用：開場兩邊都只差一局，下一次出局就是最後一擊（看慢動作＋GAME OVER）
export function startMatch(silent = false) {   // silent：頁面剛載入時先擺好的那一次（還看不到、選角時在背景預載）不放背景音樂
  player.wins = 0; cpu.wins = 0;
  if (LASTKO) player.wins = cpu.wins = P.roundsToWin - 1;
  game.round = 0; game.winner = null;
  resetStats(fighters); game.matchT = 0; hideResults();   // 2026-12-14 結算畫面：數據歸零、按 R 重來時把結算畫面收掉
  for (const f of fighters) { f.resPose = null; dimFighter(f, false); } unstageResults();
  startRound();
  setPaused(false);
  if (!silent) emit('matchStart');
}
function endMatch(winner) {
  if (game.state === 'over') return;
  game.state = 'over'; game.winner = winner; game.t = 0;
  emit('matchEnd');
  const loser = winner === player ? cpu : player;
  showResults({ winner, loser, wKey: keyOf(winner), lKey: keyOf(loser), time: game.matchT || 0,
    onStage: () => stageEnd(winner, loser),
    onRematch: () => startMatch(),
    onSelect: () => { (window.top || window).location.href = new URL('opening.html?arcade' + (TWO_P ? '&p2=1' : ''), location.href).href; } });   // 換角色：回遊戲機選角（跳過警告卡和電梯）
}
// 結算畫面全黑的那一下：兩人站回擂台（勝利者前面鼓掌、輸家右後方垂頭喪氣、顏色壓暗），擂台擺平、出局特效清掉
function stageEnd(w, l) {
  clearKoPillars(); clearGameOver();
  resetFighter(w, -1); resetFighter(l, 1);
  Object.assign(tilt, { x: 0, z: 0, vx: 0, vz: 0, y: 0, vy: 0 }); resetBearers();
  w.resPose = 'resclap'; l.resPose = 'ressad';
  stageResults(w, l);
  dimFighter(l, true);
}
// 輸家顏色變暗：每個材質的顏色、自發光，連反光（環境反射、光澤、鍍膜、高光）一起乘 RES_DIM——只壓顏色的話反光還是亮的，看起來不會暗；再來一場時還原
//   只改數值、不把任何一項變成 0（變成 0 會讓材質重新編譯）
const RES_DIM = 0.3, RES_DIM_F1 = 0.22, DIM = new Map();   // RES_DIM：其他材質（頭髮、配件）乘的倍數；RES_DIM_F1：鬥士材質最後的亮度（0.4 試過：畫面調色把差異壓掉，看不太出暗）
const DIM_COL = ['color', 'emissive', 'sheenColor', 'specularColor'], DIM_NUM = ['envMapIntensity', 'specularIntensity', 'clearcoat', 'emissiveIntensity'];
function dimFighter(f, on) {
  if (!f || !f.mesh) return;
  f.mesh.traverse(o => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!m) continue;
      if (m.userData && m.userData.uDim) { m.userData.uDim.value = on ? RES_DIM_F1 : 1; continue; }   // 鬥士材質：著色器最後整個乘（輪廓光、補光、反光是共用設定，每格會被重設，改材質數值沒用）
      if (on) {
        if (!DIM.has(m)) { const d = {}; for (const k of DIM_COL) if (m[k] && m[k].isColor) d[k] = m[k].clone(); for (const k of DIM_NUM) if (typeof m[k] === 'number') d[k] = m[k]; DIM.set(m, d); }
        const d = DIM.get(m);
        for (const k of DIM_COL) if (d[k]) m[k].copy(d[k]).multiplyScalar(RES_DIM);
        for (const k of DIM_NUM) if (d[k] !== undefined) m[k] = d[k] * RES_DIM;
      } else if (DIM.has(m)) {
        const d = DIM.get(m);
        for (const k of DIM_COL) if (d[k]) m[k].copy(d[k]);
        for (const k of DIM_NUM) if (d[k] !== undefined) m[k] = d[k];
        DIM.delete(m);
      }
    }
  });
}
const keyOf = f => { const [a, b] = charKeys ? charKeys() : []; return f === player ? a : b; };
export function updateGame(dt) {
  if (game.state === 'play') game.matchT = (game.matchT || 0) + dt;   // 結算畫面的比賽時間：只算真的在打的時間
  if (game.state === 'intro') {             // 兩人都落地、站穩之後才開始
    game.t += dt; showMsg('');
    const pullLen = rigAssets.clips.pull ? rigAssets.clips.pull.duration / INTRO.pullSpeed : 0.6;
    const done = fighters.every(f => f.ground && f.introT >= INTRO.smash + pullLen + INTRO.after);
    if (done || game.t > INTRO.maxTime + P.openDark + (game.openCam ? OPEN.fallAt : 0)) { game.state = 'play'; game.goT = 0.5; goStamp(); emit('go'); }   // 2026-12-14：GO 換成毛筆字（ui/goBrush.js）
  } else if (game.state === 'play' && game.goT > 0) {
    game.goT -= dt; showMsg('');
  } else if (game.state === 'count') {
    game.t -= dt;
    if (game.t <= 0.45 && !game.goShown) { game.goShown = true; goStamp(); }
    showMsg(game.t > 0.45 ? 'READY' : '');
    if (game.t <= 0) { game.state = 'play'; showMsg(''); }
  } else if (game.state === 'roundEnd') {
    game.t += dt;
    const w = game.roundWinner;
    if (game.finalKO) prepResults(keyOf(w), keyOf(w === player ? cpu : player));   // 最後一擊：先把結算影片載進來
    showMsg(game.finalKO ? '' : tr('roundWin')(w === player ? (TWO_P ? 'p1' : 'you') : (TWO_P ? 'p2' : 'cpu')));   // 最後一次出局：畫面上只留 GAME OVER
    // 最後一次出局：等 GAME OVER 收完、出局速度線也流完才結束（參考影片：字消失後光再流一下才切畫面；之後是結算畫面）；保險：遊戲時間 6 秒
    if (game.finalKO ? (overDone() && !PILLARS.length) || game.t > 6 : game.t > 2.2 + (P.koFx >= 0.5 && P.cineOn >= 0.5 ? P.koFocus : 0)) {   // 有點陣化：多留時間看完溶解再看贏家
      if (w.wins >= P.roundsToWin) endMatch(w);
      else startRound();
    }
  } else if (game.state === 'over') {
    game.t += dt;
    const w = game.winner;
    if (!RES_OFF) showMsg(''); else showMsg(tr('matchWin')(w === player ? (TWO_P ? 'p1' : 'you') : (TWO_P ? 'p2' : 'cpu'), player.wins, cpu.wins));
  }
}
