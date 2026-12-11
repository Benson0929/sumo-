// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 比賽流程：倒數、開打、回合結束、整場勝負、重新開始
import * as THREE from 'three';
import { INTRO, P, VIEW_Q } from './params.js';
import { S } from './state.js';
import { ai } from './ai.js';
import { human, human2 } from './input.js';
import { TWO_P } from './params.js';
import { tr } from '../ui/i18n.js';
import { rigAssets } from '../fighters/_common/rig.js';
import { resetBearers } from '../match/bearers.js';
import { dissolveEnd } from '../fx/koDissolve.js';
import { STAGE, tilt } from './combat.js';
// 從 sumo.html 傳進來的東西（bindMatch(...) 一次設定）
let cpu, fighters, fromUV, player, setPaused;
export function bindMatch(o) { ({ cpu, fighters, fromUV, player, setPaused } = o); }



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
  game.round++;
  game.state = 'intro'; game.t = 0; game.roundWinner = null;
  for (const f of fighters) {                // 從高處落下
    f.y = INTRO.height; f.vy = 0; f.ground = false; f.introT = 0;
    f.introDelay = (f === cpu ? INTRO.cpuDelay : 0) + (P.openDark > 0.01 && !VIEW_Q ? P.openDark + 0.15 : 0);   // 燈亮之後才落下
  }
  if (P.openDark > 0.01 && !VIEW_Q) { STAGE.dark = P.openDark; STAGE.pop = 0; }   // 回合開始：全黑，燈「啪」一聲亮起
  S.slowT = 0; S.hitStop = 0;
}
export function startMatch() {
  player.wins = 0; cpu.wins = 0;
  game.round = 0; game.winner = null;
  startRound();
  setPaused(false);
}
function endMatch(winner) {
  if (game.state === 'over') return;
  game.state = 'over'; game.winner = winner; game.t = 0;
}
export function updateGame(dt) {
  if (game.state === 'intro') {             // 兩人都落地、站穩之後才開始
    game.t += dt; showMsg('');
    const pullLen = rigAssets.clips.pull ? rigAssets.clips.pull.duration / INTRO.pullSpeed : 0.6;
    const done = fighters.every(f => f.ground && f.introT >= INTRO.smash + pullLen + INTRO.after);
    if (done || game.t > INTRO.maxTime + P.openDark) { game.state = 'play'; game.goT = 0.5; }
  } else if (game.state === 'play' && game.goT > 0) {
    game.goT -= dt; showMsg(game.goT > 0 ? 'GO' : '');
  } else if (game.state === 'count') {
    game.t -= dt;
    showMsg(game.t > 0.45 ? 'READY' : 'GO');
    if (game.t <= 0) { game.state = 'play'; showMsg(''); }
  } else if (game.state === 'roundEnd') {
    game.t += dt;
    const w = game.roundWinner;
    showMsg(tr('roundWin')(w === player ? (TWO_P ? 'p1' : 'you') : (TWO_P ? 'p2' : 'cpu')));
    if (game.t > 2.2 + (P.koFx >= 0.5 && P.cineOn >= 0.5 ? P.koFocus : 0)) {   // 有點陣化：多留時間看完溶解再看贏家
      if (w.wins >= P.roundsToWin) endMatch(w);
      else startRound();
    }
  } else if (game.state === 'over') {
    game.t += dt;
    const w = game.winner;
    showMsg(tr('matchWin')(w === player ? (TWO_P ? 'p1' : 'you') : (TWO_P ? 'p2' : 'cpu'), player.wins, cpu.wins));
  }
}
