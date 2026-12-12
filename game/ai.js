// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// CPU：電腦對手怎麼想、怎麼出招（用和玩家一樣的控制器）
import * as THREE from 'three';
import { makeController } from "./controller.js";
import { CHAR_SCALE } from './params.js';
// 從 sumo.html 傳進來的東西（bindAI(...) 一次設定）
let BODY_R, P, PARRY_CPU, PARRY_SKIP, TUT_STEPS, cornerW, corners, cpu, edgeDist, edgeInfo, game, gaugeRow, isInvuln, rhombus, sz, tut;
export function bindAI(o) { ({ BODY_R, P, PARRY_CPU, PARRY_SKIP, TUT_STEPS, cornerW, corners, cpu, edgeDist, edgeInfo, game, gaugeRow, isInvuln, rhombus, sz, tut } = o); }

// =====================================================================
// CPU
// =====================================================================
export const ai = Object.assign(makeController(), { lungeAtk: 0, rollDir: null, airSlam: 0, think: 0, shieldT: 0, chargeT: 0, ledgeT: 0, seen: null, jabs: 0, airAtk: 0, roll: null, hold: null });
export function updateAI(dt) {
  const c = ai, me = cpu, o = me.opp, s = (P.cpuLevel - 1) / 8;
  const e = Math.max(0, 1 - (P.cpuLevel - 1) / 3);   // 新手讓分：等級 1 = 1、等級 2 = 0.67、等級 3 = 0.33、等級 4 以上 = 0（和原本一樣強）
  c.tick(dt);
  if (tut.active) {                        // 教程中：對手站著不動當沙包
    c.mx = c.mz = 0; c.shieldHeld = false; c.shieldT = 0;
    const ts = TUT_STEPS[tut.step];
    if (ts && ts.id === 'parry' && tut.phase === 'run' && game.state === 'play' && !game.clash) {
      // 彈反這一步：沙包走到玩家面前，用固定的節奏出「蓄力 0.6 秒的重擊」——看得到蓄力發光，出拳的時機每次都一樣，好抓
      c.chargeT -= dt; c.strongHeld = c.chargeT > 0; c.tutT = (c.tutT ?? 1.2) - dt;
      const dx = o.x - me.x, dz = o.z - me.z, d = Math.hypot(dx, dz) || 1;
      if (me.ground && !me.move && me.hitstun <= 0 && me.lag <= 0 && me.dead <= 0 && !me.out) {
        if (d > 1.05 * CHAR_SCALE) { c.mx = dx / d; c.mz = dz / d; }
        else if (c.tutT <= 0 && o.ground && !(o.hitstun > 0) && !o.parry) { me.yaw = Math.atan2(dx, dz); c.press('strong'); c.chargeT = 0.6; c.strongHeld = true; c.tutT = 2.0; }
      }
      return;
    }
    c.strongHeld = false; c.buf = {}; c.chargeT = 0; c.tutT = 1.2; return;
  }
  c.chargeT -= dt; c.shieldT -= dt;
  c.strongHeld = c.chargeT > 0;
  c.shieldHeld = c.shieldT > 0;
  c.rollDir = null;
  c.mx = c.mz = 0;
  if (me.dead > 0 || me.out || game.state !== 'play') return;
  const cl = Math.hypot(me.x, me.z) || 1, tcx = -me.x / cl, tcz = -me.z / cl;   // 往中心的方向
  const k = rhombus(me.x, me.z);

  if (me.ledge) {                       // 掛在邊緣：等一下再爬上來或跳上來
    c.ledgeT += dt;
    if (c.ledgeT > P.ledgeWait + 0.05 + (1 - s) * 0.6) {
      if (!c.ledgeAct) {                  // 只決定一次：爬、跳、出擊、翻滾；對手站在邊緣時比較常出擊或翻滾
        const near = Math.hypot(me.opp.x - me.x, me.opp.z - me.z) < 2.4, r = Math.random();
        c.ledgeAct = near ? (r < 0.35 ? 'atk' : r < 0.65 ? 'roll' : r < 0.85 ? 'jump' : 'climb')
                          : (r < 0.45 ? 'climb' : r < 0.7 ? 'jump' : r < 0.85 ? 'roll' : 'atk');
      }
      if (c.ledgeAct === 'jump') { if (!(c.buf.jump > 0)) c.press('jump'); }
      else if (c.ledgeAct === 'atk') { if (!(c.buf.atk > 0)) c.press('atk'); }
      else if (c.ledgeAct === 'roll') { if (!(c.buf.roll > 0)) c.press('roll'); }
      else { c.mx = me.ledge.nx; c.mz = me.ledge.nz; }
    }
    return;
  }
  c.ledgeT = 0; c.ledgeAct = null;

  if (!me.ground && (k > 1 || me.y < 0)) {    // 在場外：回場
    c.mx = tcx; c.mz = tcz;
    if (me.hitstun <= 0 && !me.move) {
      c.think -= dt;
      if (c.think <= 0) {
        c.think = 0.06 + (1 - s) * 0.25 + e * 0.25;      // 新手等級：回場的反應比較慢
        if (!me.specUsed && me.vy < 0 && (k > 1.2 || me.y < -0.8)) c.press('jump');   // 空中按跳躍 = 上升技
      }
    }
    return;
  }
  if (o.dead > 0 || o.out) { if (cl > 2) { c.mx = tcx; c.mz = tcz; } return; }

  // 2026-12-11 角色放大 1.3 倍：下面所有距離判斷用「角色身長」為單位（d 已除以倍率），CPU 才會在新的攻擊距離出手
  const dx = o.x - me.x, dz = o.z - me.z, dr = Math.hypot(dx, dz) || 1, ux = dx / dr, uz = dz / dr, d = dr / CHAR_SCALE;
  const om = o.move;

  // 剋制循環：對手蓄力 → 翻滾到他背後；對手翻滾剛結束 → 用 D 反擊；對手在 D 距離外起手重擊 → 先用 D 戳
  if (om && om.id === 'strong' && (om.phase === 'charge' || (om.phase === 'startup' && om.pt > 0.08)) && om !== c.dodged && d < 3 && me.ground && me.hitstun <= 0 && (!me.move || me.move.phase === 'recovery')) {
    c.dodged = om;
    if (Math.random() < (0.15 + 0.7 * s) * (1 - e)) { c.roll = { x: ux, z: uz, t: 0.08 }; c.press('roll'); }   // 看到蓄力：滾到背後
  }
  if (o.roll === null && o.lag > 0.05 && d < 1.9 && me.ground && !me.move && me.hitstun <= 0 && Math.random() < (0.1 + 0.4 * s) * (1 - e)) { c.press('atk'); c.jabs = 2; }
  if (om && om.id === 'strong' && om.phase === 'startup' && d < 1.85 && d > 1.2 && me.ground && !me.move && me.hitstun <= 0 && Math.random() < (0.05 + 0.25 * s) * (1 - e)) { c.press('atk'); c.jabs = 0; }
  // 被 D 的前兩段打中：依等級在空檔翻滾逃開
  if (om && (om.id === 'jab1' || om.id === 'jab2') && om.hit && om !== c.escaped && me.hitstun > 0) {
    c.escaped = om;
    if (Math.random() < (0.15 + 0.6 * s) * (1 - e)) { const behind = Math.random() < 0.4 ? 1 : -1; c.roll = { x: ux * behind, z: uz * behind, t: 0.12 }; c.press('roll', 0.3); }
  }
  // 看到對手出招：依等級決定是否後退或跳開
  if (om && om !== c.seen && om.phase !== 'recovery' && om.id !== 'strong') {
    c.seen = om;
    if (d < 2.6 && me.ground && !me.move && me.hitstun <= 0) {
      const r = Math.random() + e;       // 新手等級：看到對手出招不會閃
      if (r < 0.05 + 0.3 * s) { c.press('jump'); c.roll = { x: -ux, z: -uz, t: 0.3 }; }
      else if (r < 0.1 + 0.45 * s) {     // 翻滾：多半往後，偶爾滾到對手背後
        const behind = Math.random() < 0.3 ? 1 : -1;
        c.roll = { x: ux * behind, z: uz * behind, t: 0.1 }; c.press('roll');
      }
      else if (r < 0.1 + 0.6 * s) c.roll = { x: -ux, z: -uz, t: 0.25 };
    }
  }
  if (c.roll) { c.roll.t -= dt; c.mx = c.roll.x; c.mz = c.roll.z; if (c.roll.t <= 0) c.roll = null; return; }
  if (c.shieldT > 0) { c.mx = c.mz = 0; return; }                              // 防禦中：站穩，不做其他決定
  if (c.airAtk > 0) { c.airAtk -= dt; if (c.airAtk <= 0 && !me.ground) c.press('atk'); }
  if (c.airSlam > 0) { c.airSlam -= dt; if (c.airSlam <= 0 && !me.ground) c.press('strong'); }

  const oOff = o.ledge || (!o.ground && (rhombus(o.x, o.z) > 1 || o.y < 0));
  const canDecide = me.ground && !me.move && me.hitstun <= 0 && me.lag <= 0 && me.dizzy <= 0 && !me.parry;
  // 彈反（等級 PARRY_CPU 以上）：對手出了彈得掉的招、快打到時按；等級越高越常彈。對手按住蓄力重擊時只能用猜的，常常會被騙
  if (P.cpuLevel >= PARRY_CPU && canDecide && o.move && o.move.def.dmg && !PARRY_SKIP.has(o.move.id) && Math.hypot(o.x - me.x, o.z - me.z) < o.move.def.reach * sz(o) + BODY_R * sz(me) + 0.7) {
    const m = o.move, chance = 0.15 + 0.5 * (P.cpuLevel - PARRY_CPU) / (9 - PARRY_CPU);
    if (m.phase === 'startup' && m.def.startup + (m.su || 0) - m.pt <= 0.11 && c.parrySeen !== m.uid) {
      c.parrySeen = m.uid;
      if (Math.random() < chance) { c.press('parry'); c.mx = c.mz = 0; return; }
    } else if (m.phase === 'charge' && m.pt > 0.25 && c.parryGuess !== m.uid && Math.random() < dt * 0.6) {
      c.parryGuess = m.uid;
      if (Math.random() < chance) { c.press('parry'); c.mx = c.mz = 0; return; }
    }
  }

  if (oOff) {                            // 守邊：站在對手要回來的邊緣內側
    const E = edgeInfo(o.x, o.z);
    const tx = E.px - E.nx * 1.3, tz = E.pz - E.nz * 1.3;
    const ex = tx - me.x, ez = tz - me.z, el = Math.hypot(ex, ez);
    if (el > 0.4) { c.mx = ex / el; c.mz = ez / el; }
    c.think -= dt;
    // 對手掛在邊緣：跳起來用下墜重擊把他震下去
    if (canDecide && c.think <= 0 && d > 5 && edgeDist(me.x, me.z) > 2.5 && Math.random() < 0.06) { c.think = 1; c.press('taunt'); return; }   // 對手離很遠：偶爾嘲諷
    if (canDecide && c.think <= 0 && o.ledge && !o.ledge.climb && Math.hypot(o.ledge.hx - me.x, o.ledge.hz - me.z) < 1.9 && Math.random() < (0.25 + 0.5 * s) * (1 - e)) {
      c.think = 0.9; c.press('jump'); c.airSlam = 0.2; c.mx = c.mz = 0;
      return;
    }
    if (canDecide && c.think <= 0 && d < 1.8 && Math.abs(o.y - me.y) < 1.3 && !isInvuln(o) && !o.ledge) {
      c.think = 0.2 + (1 - s) * 0.4 + e * 0.7;
      if (Math.random() < 0.55 * e) return;                                     // 新手等級：守邊時常常只是站著
      if (Math.random() < 0.4 + 0.3 * s) { c.press('strong'); c.chargeT = 0.05; } else { c.press('atk'); c.jabs = e > 0.4 ? 0 : 2; }
    }
    return;
  }

  // 自己在塌陷中的角附近：先離開
  for (const cc of corners) if (cc.down > 0 && cornerW(cc, me.x, me.z) > 0.2) { c.mx = -cc.dx; c.mz = -cc.dz; return; }
  // 一般對峙：接近到出手距離，太近就退
  const walk = 1 - 0.3 * e;             // 新手等級：走得比較慢
  if (d > 1.4) { c.mx = ux * walk; c.mz = uz * walk; } else if (d < 0.7) { c.mx = -ux * walk; c.mz = -uz * walk; }
  if (edgeDist(me.x, me.z) < 1.0) {       // 自己靠近邊緣：往中心靠
    c.mx += tcx * 0.9; c.mz += tcz * 0.9;
    const l = Math.hypot(c.mx, c.mz) || 1; c.mx /= l; c.mz /= l;
  }
  // 連段：打中了就繼續按
  if (me.move && me.move.id.startsWith('jab') && me.move.hit && c.jabs > 0 && !(c.buf.atk > 0)) { c.press('atk'); c.jabs--; }

  c.think -= dt;
  if (!canDecide || c.think > 0) return;
  c.think = 0.1 + (1 - s) * 0.45 + Math.random() * 0.15 + e * (0.3 + Math.random() * 0.35);   // 新手等級：想比較久才出手
  if (Math.random() < 0.22 * e) return;   // 新手等級：有時候想完也不出手
  const combo = e > 0.4 ? (Math.random() < 0.6 ? 0 : 1) : 2;   // 輕拳連段會接幾下：新手等級通常只打一、兩下，不常打完三段
  const vuln = o.dizzy > 0 || (om && om.phase === 'recovery') || o.lag > 0.1;
  const r = Math.random();
  if (d < 1.85 && Math.abs(o.y - me.y) < 1.0) {
    const nearHot = corners.some(cc => (cc.down > 0 || cc.p > 35) && cornerW(cc, o.x, o.z) > 0.25);
    if (o.shielding) { c.press('atk'); c.jabs = combo; return; }                    // 對手防禦：用 D 打穿
    const finish = gaugeRow(o) >= 1;                                                    // 高 % 才用重擊收尾
    if (nearHot && r < (0.3 + 0.5 * s) * (1 - e)) { c.press('strong'); c.chargeT = 0.85 + Math.random() * 0.35; }   // 對手在快塌的角：蓄力過半的重擊（按住時間含 0.16 秒起手）
    else if (vuln && d < 1.4 && r < (0.4 + 0.4 * s) * (1 - e)) { c.press(finish ? 'strong' : 'atk'); c.chargeT = 0.05; c.jabs = 2; }   // 對手有破綻：懲罰
    else if (finish && d < 1.4 && r < 0.45 * (1 - 0.6 * e)) { c.press('strong'); c.chargeT = e > 0.4 ? 0.05 : Math.random() < 0.4 ? 0.95 : 0.1; }   // 新手等級：不蓄力
    else if (r < 0.75) { c.press('atk'); c.jabs = combo; }                        // 平常用輕拳累積傷害
    else if (r < 0.82) { c.press('strong'); c.chargeT = e > 0.4 ? 0.05 : Math.random() < 0.35 ? 2.05 : 0.95; }   // 偶爾蓄力硬吃（新手等級不蓄力，所以沒有霸體）
    else c.roll = { x: -ux, z: -uz, t: 0.3 };                                    // 偶爾後退拉開距離
  } else if (d > 2 && d < 4 && r < 0.35 * (1 - 0.7 * e)) {
    c.lungeDir = { x: ux, z: uz }; c.press('lunge');   // 中距離：朝對手突進
  } else if (!o.ground && d < 2.4 && o.y > 0.8 && r < 0.3 + 0.4 * s) {
    c.press('jump'); c.airAtk = 0.18;     // 對手在空中：跳起來追打
  }
}
