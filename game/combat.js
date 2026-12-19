// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 物理與戰鬥：出招、命中、擊飛、掛邊、平台傾斜、集滿演出（連打對決）
import { comboBreak, comboHit } from './combo.js';
import { emit } from './events.js';   // 2026-12-16 戰鬥音效（audio/sfx.js 聽）
import { koPillar, PILLAR_ON } from '../fx/koPillar.js';
import { gameOverStamp, FINAL } from '../ui/gameOverBrush.js';
import * as THREE from 'three';
import { slashFx } from '../fx/slash.js';
import { startFinisher } from '../fx/finisher.js';
import { rippleHit } from '../fx/ripple.js';
import { AIR_COUNTER_V, BODY_R, CLASH_NEED, CLASH_STARTUP, CLASH_STOP, CLASH_TIME, FIN_SNAP, FIN_WIND, GAUGE_MAX, GAUGE_ROWS, HANG_OFF, LEDGE_Y, MAX_FALL, MOVES, P, PARRY_DMG, PARRY_HOP, PARRY_PUSH, PARRY_SKIP, PARRY_STUN, PARRY_WIN, ROW_PTS, addDamage, gaugeRow, outOfBounds, sz } from './params.js';
import { S } from './state.js';
import { ASSIST, ASSIST_MOVES, HOME, TWO_P, CHAR_SCALE as CS } from './params.js';
import { makeController } from './controller.js';
import { ai, lvv } from './ai.js';
import { human, human2 } from './input.js';
import { rumble, triggerRumble, ATK_K } from './rumble.js';   // 2026-12-11 手把震動
import { impactFx, puff, spark } from '../fx/particles.js';
import { rigAssets } from '../fighters/_common/rig.js';
import { collapseTilt, corners, hurtBearers, joltBearers, sinkAt } from '../match/bearers.js';
// 從 sumo.html 傳進來的東西（bindCombat(...) 一次設定）
let BOX, CONTACT, boxCol, camFocus, camImpact, getCamYaw, camera, diag, edgeDist, edgeInfo, fighters, fill, game, hemi, player, rhombus, scene, spot, koDissolve, pushApart, stepFighter, turnTo;
export function bindCombat(o) { ({ BOX, CONTACT, boxCol, camFocus, camImpact, getCamYaw, camera, diag, edgeDist, edgeInfo, fighters, fill, game, hemi, player, rhombus, scene, spot, koDissolve, pushApart, stepFighter, turnTo } = o); }

// =====================================================================
// 物理與戰鬥
// =====================================================================
export const tilt = { x: 0, z: 0, vx: 0, vz: 0, y: 0, vy: 0 };   // y：平台整體下沉量
const clampV = (v, lim) => Math.max(-lim, Math.min(lim, v));
// 停格、震動、慢動作 → game/state.js 的 S（S.hitStop、S.shake、S.slowT）
// 擊飛的鏡頭晃動：擊飛力道越大（飛得越遠），晃得越大、越久。對手成立的欄越多，力道會跳一級，所以第三欄被打飛明顯比第一欄晃得厲害
//   QUAKE.from：力道低於這個值不額外晃（輕拳、小擊退）；QUAKE.full：到這個值就是最大晃動
export const QUAKE = { from: 4, full: 31, min: 0.12, max: 1.5, durMin: 0.22, durMax: 0.75, roll: 0.03 };
export const quake = { a: 0, t: 0, dur: 0.3, k: 0, ph: [0, 0, 0] };
function launchQuake(kb) {
  const k = Math.max(0, Math.min(1, (kb - QUAKE.from) / (QUAKE.full - QUAKE.from)));
  if (k <= 0) return;
  const a = QUAKE.min + (QUAKE.max - QUAKE.min) * Math.pow(k, 1.25);
  if (a < quake.a * Math.max(0, 1 - quake.t / quake.dur)) return;      // 還在晃、而且比這次大：不蓋掉
  quake.a = a; quake.t = 0; quake.k = k; quake.dur = QUAKE.durMin + (QUAKE.durMax - QUAKE.durMin) * k;
  quake.ph = [Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28];
}

export function stepTilt(dt) {
  // 平常：依選手位置輕微傾斜；角落塌陷時再加上往那一角的大幅傾斜
  let mx = 0, mz = 0;
  for (const f of fighters) if (f.ground && f.dead <= 0 && !f.out && !f.resPose) { mx += f.weight * f.x; mz += f.weight * f.z; }   // resPose：結算畫面站位不壓斜平台
  const col = collapseTilt();
  const targetZ = clampV(-P.tiltGain * mx, P.tiltMax) + col.tz;
  const targetX = clampV( P.tiltGain * mz, P.tiltMax) + col.tx;
  tilt.vz += (P.tiltStiff * (targetZ - tilt.z) - P.tiltDamp * tilt.vz) * dt;
  tilt.vx += (P.tiltStiff * (targetX - tilt.x) - P.tiltDamp * tilt.vx) * dt;
  tilt.vy += (P.tiltStiff * (col.ty - tilt.y) - P.tiltDamp * tilt.vy) * dt;
  tilt.z += tilt.vz * dt; tilt.x += tilt.vx * dt; tilt.y += tilt.vy * dt;
}
// 在 (x, z) 往下壓平台一下
function kickTilt(x, z, amt, cornerAmt = 0) {
  joltBearers(x, z, amt);                // 扛的人被震一下（膝蓋一軟再頂回來）
  tilt.vz += -P.landKick * x * amt;
  tilt.vx +=  P.landKick * z * amt;
  hurtBearers(x, z, cornerAmt);          // 角落壓力（站著、普通落地不算）
}

// 收招時間：打空（整段都沒打中）多加 whiff 的破綻；被防禦擋下另加 extraLag。rec：角色指定的收招（鬥士四的 J）
//   freeChain（鬥士四的 J1、J2，2026-12-13 使用者：「連段中不罰」）：已經按了下一段就不加打空的破綻 → 打空時三下也連成一串；沒接下一段照樣罰
export const recTime = m => { const d = m.def, r = m.rec ?? d.recovery ?? 0.3; return r + (d.whiff && !m.hit && !(m.freeChain && m.queued) ? d.whiff - (d.recovery ?? r) + (m.wl || 0) : 0) + (m.extraLag || 0); };
export const isInvuln = f => f.invuln > 0 ||
  (f.roll && f.roll.t > 0.04 && f.roll.t < 0.27) ||
  (f.dodge && f.dodge.t > 0.03 && f.dodge.t < 0.3) ||
  (f.ledge && f.ledge.climb);

// 出招序號 → S.moveSeq
// 角色專屬的招式時間：第一個鬥士手長，輕拳一、二段起手慢幾格、輕拳打空多幾格破綻（su、wl 單位：秒）
export function moveTune(f, id) {
  const jt = f.jabT && f.jabT[id];
  if (jt) {   // 指定時間的 J（鬥士四）：照動作檔的節奏 —— 起手＝第一拳之前的動作、判定涵蓋每一拳（每拳各開 active 秒）、收招＝最後一拳到收回；打兩拳的每拳傷害減半
    const d = MOVES[id], h = jt.hits, last = h[h.length - 1] - h[0];
    const su = jt.su ?? h[0] - jt.from;
    return { su: su - d.startup, wl: 0, act: last + d.active, rec: Math.max(0.05, jt.to - h[h.length - 1] - d.active),
      hits: h.map(x => x - h[0]), win: 0, hitK: -1, dmgK: 1 / h.length,
      noLean: !!jt.noLean,                                           // 打中時不要「往前貼上去」（見 hitContact）
      freeChain: !!jt.freeChain,                                     // 連段中打空不罰（見 recTime）
      glide: jt.glide || 0, gT: jt.glide ? su + (jt.glideAfter ?? 0.25) : 0, gt: 0 };   // 整段平順往前滑（取代開頭那一推，見 stepMove）
  }
  if (f.kickCombo) return { su: id === 'jab1' || id === 'jab2' ? P.f2JabSU / 60 : 0, wl: 0 };   // 鬥士二：J 一、二段是迴旋踢，起手慢幾格（2026-12-08 使用者「踢得太急」→ A）
  if (!f.heavy) return { su: 0, wl: 0 };
  return { su: id === 'jab1' || id === 'jab2' ? P.f1JabSU / 60 : 0, wl: id === 'jab1' || id === 'jab2' || id === 'jab3' ? P.f1Whiff / 60 : 0 };
}
// 2026-12-11 雙人模式：1P、2P 各自的輔助瞄準開關（單人時只有 1P 有）
export const assistOn = f => f === player ? ASSIST.on : TWO_P && f === fighters[1] ? ASSIST.on2 : false;
// 2026-12-09 輔助瞄準：出招那一刻（和判定開始那一刻）轉向最近的對手
function assistAim(f) {
  if (!assistOn(f) || !f.move || !ASSIST_MOVES.has(f.move.id)) return;
  let best = null, bd = ASSIST.range;
  for (const t of fighters) { if (t === f || t.dead > 0 || t.out || t.grabbedBy) continue; const d = Math.hypot(t.x - f.x, t.z - f.z); if (d < bd) { bd = d; best = t; } }
  if (!best || bd < 0.05) return;
  const want = Math.atan2(best.x - f.x, best.z - f.z); let dy = want - f.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  if (Math.abs(dy) <= ASSIST.turn) f.yaw = want;
}
// 2026-12-17 出招吸過去（預設開、?home=off 關，見 params.js HOME）：玩家（人，不含電腦）在地上出 J／L／衝刺攻擊／起身攻擊時，
//   最近的對手在攻擊距離外、但多走 HOME.max 公尺內 → 轉向他、起手這段平順滑過去（一路追著他現在的位置），停在攻擊距離的 75%
const HOME_MOVES = new Set(['jab1', 'jab2', 'jab3', 'dash', 'strong', 'getupAtk']);
function homeStart(f) {
  const m = f.move; if (!HOME || !m || !HOME_MOVES.has(m.id) || !f.ground || !(f === player || (TWO_P && f === fighters[1]))) return;
  let best = null, bd = Infinity;
  for (const t of fighters) { if (t === f || t.dead > 0 || t.out || t.grabbedBy || t.ledge) continue; const d = Math.hypot(t.x - f.x, t.z - f.z); if (d < bd) { bd = d; best = t; } }
  if (!best) return;
  const want = (m.def.reach * sz(f) + BODY_R * sz(best)) * HOME.ratio, need = bd - want;
  if (need <= 0 || need > HOME.max) return;
  const lead0 = m.def.startup + (m.su || 0), T = Math.max(lead0, Math.min(HOME.lead, need / HOME.v));
  m.su = (m.su || 0) + (T - lead0);                                  // 起手拉長（最多到 0.3 秒）：滑到了才打
  m.home = { t: best, want };
  f.yaw = Math.atan2(best.x - f.x, best.z - f.z);
}
function homeStep(f, dt) {
  const m = f.move, h = m && m.home; if (!h) return;
  if (m.phase !== 'startup' || !f.ground || h.t.dead > 0 || h.t.out) { m.home = null; return; }
  const dx = h.t.x - f.x, dz = h.t.z - f.z, d = Math.hypot(dx, dz); if (d < 0.01) return;
  f.yaw = Math.atan2(dx, dz);
  const need = d - h.want; if (need <= 0) return;
  const rem = m.def.startup + (m.su || 0) - (m.pt - dt);              // 還剩多久出手（這一格之前）
  const dd = Math.min(need, need * dt / Math.max(dt, rem));
  f.x += dx / d * dd; f.z += dz / d * dd; f.vx *= 0.5; f.vz *= 0.5;   // 原本跑步的速度收掉一點，不會衝過頭
}
export function startMove(f, id) {
  const d = MOVES[id];
  f.move = { id, def: d, phase: 'startup', pt: 0, hit: false, charge: 0, queued: false, uid: ++S.moveSeq, ...moveTune(f, id) };
  assistAim(f);
  homeStart(f);
  if (id === 'slam') { f.vy = 2.5; f.vx *= 0.4; f.vz *= 0.4; }
  if (d.step && f.ground && !f.move.glide && !f.move.home) { f.vx += Math.sin(f.yaw) * d.step; f.vz += Math.cos(f.yaw) * d.step; }
}
function enterActive(f, c) {
  const m = f.move, d = m.def;
  m.phase = 'active'; m.pt = 0;
  slashFx(f, m.id, d, m.charge);                                     // 月牙殘影（fx/slash.js）
  emit('swing', { f, id: m.id, charge: m.charge || 0 });            // 出手的那一刻（音效：重擊揮空聲）
  if (m.id === 'strong' && f.ground) {
    if (Math.hypot(c.mx, c.mz) > 0.3) f.yaw = Math.atan2(c.mx, c.mz);   // 不額外往前衝，保持「D 比 A 打得遠」
  }
  assistAim(f);   // 起手期間對手可能移動了：判定開始時再對準一次
  if (m.id === 'slam') { f.vy = d.plunge; f.vx = f.vz = 0; }
  if (m.id === 'upSpec') {
    f.ground = false; f.y = Math.max(f.y, 0.001); f.vy = d.rise; f.specUsed = true;
    f.vx = c.mx * 6.5; f.vz = c.mz * 6.5;   // 上升技可以帶比較多的水平距離，方便回場
  }
  if (m.id === 'strong') kickTilt(f.x, f.z, d.stomp * (1 + m.charge), m.charge * d.chargeMax >= armorCharge(d) ? 1 + m.charge : 0);   // 只有蓄到有霸體的重擊才算角落壓力
}
function releaseGrab(f) {
  if (f.opp.grabbedBy === f) f.opp.grabbedBy = null;
}
export function stepMove(f, c, dt) {
  const m = f.move, d = m.def;
  m.pt += dt;
  if (m.home) homeStep(f, dt);
  // 整段平順往前滑（鬥士四的 J3，2026-12-12 使用者：「很卡的瞬間往前位移，應該要流暢有全程」）：
  //   原本是出招第一格給一個速度（瞬間全速、之後慢慢停）＋打中時瞬間貼上去。改成從出招到打中後 glideAfter 秒，
  //   照 smoothstep 走完 glide 公尺：慢慢加速、出拳的時候最快、之後慢慢停
  if (m.glide && m.gt < m.gT && f.ground) {
    const e = x => x * x * (3 - 2 * x), a = e(m.gt / m.gT); m.gt = Math.min(m.gT, m.gt + dt);
    const dd = m.glide * (e(m.gt / m.gT) - a); f.x += Math.sin(f.yaw) * dd; f.z += Math.cos(f.yaw) * dd;
  }
  if (m.id === 'taunt') {                 // 嘲諷：跳到放開 P（至少 min 秒），或整段跳完
    m.phase = 'active';
    const len = (rigAssets.clips.taunt ? rigAssets.clips.taunt.duration / (d.speed || 1) : 1.6) * (d.loops || 1) - 0.1;   // 按住 P 最多連續跳 loops 次
    if ((m.pt >= d.min && !c.tauntHeld) || m.pt >= len) { f.move = null; f.lag = 0.1; }
    return;
  }
  // A：起手和蓄力時可以用方向鍵轉向；出手的瞬間朝按著的方向打出去
  if (m.id === 'strong' && (m.phase === 'startup' || m.phase === 'charge') && f.ground && Math.hypot(c.mx, c.mz) > 0.3)
    turnTo(f, Math.atan2(c.mx, c.mz), 10, dt);
  if (m.phase === 'startup') {
    if (m.pt >= d.startup + (m.su || 0)) {
      if (d.chargeMax && c.strongHeld) { m.phase = 'charge'; m.pt = 0; emit('chargeStart', { f, m }); } else enterActive(f, c);   // chargeStart：音效（KAI 蓄力聲一路響到蓄滿）
    }
  } else if (m.phase === 'charge') {
    m.charge = Math.min(1, m.pt / d.chargeMax);
    triggerRumble(f, m.charge >= 0.5 ? 0.55 + 0.45 * m.charge : 0.15 + 0.6 * m.charge);   // 右扳機跟著蓄力越震越強（過半＝身體發光，跳一級）
    if (!c.strongHeld || m.pt >= d.chargeMax) enterActive(f, c);
  } else if (m.phase === 'active') {
    if (d.next && c.take('atk')) m.queued = true;
    if (m.id === 'slam') {
      if (f.ground) { m.phase = 'recovery'; m.pt = 0; shakeLedge(f); kickTilt(f.x, f.z, d.stomp, 1.2); S.shake = Math.max(S.shake, 0.3); puff(f.x, 0.1, f.z, { size: 0.5, life: 0.3, grow: 6, opacity: 0.5 }); }
    } else if (m.pt >= (m.act ?? d.active)) { m.phase = 'recovery'; m.pt = 0; }
    else if (m.hits && m.win < m.hits.length - 1 && m.pt >= m.hits[m.win + 1]) { m.win++; slashFx(f, m.id, d, 0); emit('swing', { f, id: m.id, charge: 0, n: m.win }); }   // 一段裡的下一拳：再一道刀光＋再出一次聲（2026-12-17 使用者：CORVUS 的 J 打四拳，音效只有兩拳）
  } else if (m.phase === 'recovery') {
    if (d.next && c.take('atk')) m.queued = true;
    if (m.pt >= recTime(m)) {     // 重擊打空、被防禦擋下：收招更久
      if (m.queued && d.next && f.ground) startMove(f, d.next);
      else f.move = null;
    }
  } else if (m.phase === 'hold') {       // 抓住對手：0.45 秒後往按的方向投出
    if (m.pt >= 0.45) {
      const t = f.opp;
      let dx = c.mx, dz = c.mz, l = Math.hypot(dx, dz);
      if (l < 0.3) { dx = Math.sin(f.yaw); dz = Math.cos(f.yaw); l = 1; }
      dx /= l; dz /= l;
      f.yaw = Math.atan2(dx, dz);
      f.move = { id: 'throwRec', def: { recovery: 0.28 }, phase: 'recovery', pt: 0, hit: true };
      if (t.grabbedBy === f) {
        t.grabbedBy = null;
        t.x = f.x + dx * 0.7 * CS; t.z = f.z + dz * 0.7 * CS; t.y = f.y + 0.3 * CS; t.ground = false;
        applyHit(f, t, MOVES.throw, dx, dz, 0);
      }
    }
  }
}

// 掛邊計時 → S.ledgeClock   // 掛邊的計時用實際時間：遊戲放慢時，倒數條仍然是實際的 2 秒
// 有人掛在邊緣（還沒開始爬上來）
export const someoneHanging = () => fighters.some(f => f.ledge && !f.ledge.climb && f.dead <= 0);
const armorCharge = d => Math.max(0, d.armorAt - d.startup);   // 霸體需要的蓄力時間（armorAt 從按下按鍵算起）
export const isArmored = f => f.move && f.move.id === 'strong' && f.move.phase === 'charge' && f.move.pt >= armorCharge(f.move.def);
export function applyHit(a, t, d, dirx, dirz, charge) {
  comboHit(a, t);                         // 連擊計數（game/combo.js）
  const dmg = (d.dmgMax ? d.dmg + (d.dmgMax - d.dmg) * charge : d.dmg) * P.dmgScale * (a.move && a.move.def === d && a.move.dmgK || 1);   // dmgK：一段打兩拳的每拳傷害減半
  emit('hit', { a, t, fin: d === MOVES.clashFinish, light: !!d.light, dmg, id: a.move && a.move.def === d ? a.move.id : d === MOVES.shake ? 'shake' : a.move && a.move.id === 'throwRec' ? 'throw' : null, charge: (a.move && a.move.def === d && a.move.charge) || 0 });   // 音效：輕／重命中、12 連擊最後一下
  const row = gaugeRow(t);               // 被打之前已經集滿幾欄（決定跨欄加成）
  addDamage(t, dmg);
  // 這一擊剛好把一欄集滿：不擊飛，進入連打對決（對手要在平台上才會觸發；在場外就先停在差一點集滿）
  if (t.locked < GAUGE_ROWS && t.pct >= (t.locked + 1) * ROW_PTS - 1e-6 && d !== MOVES.clashFinish) {
    if (game.state === 'play' && !game.clash && rhombus(t.x, t.z) < 0.96 && rhombus(a.x, a.z) <= 1 && !a.ledge) { startClash(a, t); return; }
    t.pct = (t.locked + 1) * ROW_PTS - 0.5;
  }
  if (d.light && isArmored(t)) {         // 蓄力過半的重擊：被 D 系列打中只受傷、不會被打斷
    S.hitStop = 0.05; S.shake = Math.max(S.shake, 0.12);
    spark((a.x + t.x) / 2, t.y + 1.1 * CS, (a.z + t.z) / 2, 2, 0xffd27a);
    rumble(t, 0.3, 0.5, 90);              // 霸體擋下：輕輕一下
    if (ATK_K) rumble(a, 0.1 * ATK_K, 0.25 * ATK_K, 60);   // 2026-12-18 打中的人也微微一震
    return;
  }
  const kbg = d.kbgMax ? d.kbg + (d.kbgMax - d.kbg) * charge : d.kbg;
  // 跨欄加成（rowKB；輕拳一、二段以外的招式都有）：對手每集滿一欄，擊飛力道額外跳一級；rowKBCharge 是蓄滿時再多加的部分
  const rowKB = d.rowKB ? d.rowKB[row] + (d.rowKBCharge ? d.rowKBCharge[row] * charge : 0) : 0;
  let kb = (d.bkb + kbg * t.pct + rowKB) * P.kbScale / t.weight;
  if (d === MOVES.jab3 || d === MOVES.strong || d === MOVES.slam || d === MOVES.clashFinish) kb *= P.kbLaunch ?? 1;   // 打飛用的招式（J 第三段、L 重擊／空中 L、12 連擊最後一擊）
  else if (d === MOVES.dash || d === MOVES.air || d === MOVES.upSpec) kb *= P.kbOther ?? 1;   // 一般招式：累積傷害用，不容易打飛
  // 順著平台下沉的方向打，飛得更遠；逆著打則較近
  const [skx, skz] = sinkAt(t.x, t.z);   // 被打向塌陷的角，飛得更遠
  const along = dirx * -Math.sin(tilt.z) + dirz * Math.sin(tilt.x) + (dirx * skx + dirz * skz) * 0.5;
  kb *= Math.max(0.7, Math.min(1.6, 1 + P.tiltKB * along));
  if (a.move && a.move.def === d && a.move.dmgK) kb *= a.move.dmgK;   // 一段打兩拳（鬥士四的 J）：每拳擊退也減半，兩拳加起來跟別人打一拳一樣遠（不然 J3 時對手已經被推太遠）
  if (!Number.isFinite(kb)) { kb = 0; diag.pos++; }      // 防護：招式資料不完整時不會把無效數字帶進速度和畫面震動
  const ang = (d.angle || 0) * Math.PI / 180;
  const kh = P.kbH ?? 1;                  // 2026-12-07 使用者：飛出去的水平距離太遠 → 只縮水平速度，往上飛的高度不變
  t.vx = dirx * kb * Math.cos(ang) * kh; t.vz = dirz * kb * Math.cos(ang) * kh; t.vy = kb * Math.sin(ang) * (P.kbV ?? 1);   // kbV：高度倍率（實測：被打飛時有空氣阻力，高度大約跟往上速度成正比；開根號只多 10%）
  if (t.ground) { if (t.vy > 1.5) { t.ground = false; t.y = 0.02; } else t.vy = 0; }
  t.hitstun = d.hs ?? Math.min(1.6, 0.1 + kb * 0.035 * P.hitstunScale);
  if (t.move && t.move.id === 'hold') releaseGrab(t);
  t.move = null; t.roll = null; t.dodge = null; t.ledge = null; t.shielding = false; t.helpless = false; t.parry = null;
  t.specUsed = false;                    // 被打飛後一定還有一次上升技可以用來回場
  t.launched = true;                     // 被打飛中（落地或抓邊後取消）：鏡頭用來判斷要不要轉成側面視角
  t.yaw = Math.atan2(-dirx, -dirz);
  t.hitX = dirx * kb; t.hitZ = dirz * kb; t.hitT = 1; t.hitSeq++;
  // 受擊動作的種類：D 的前兩段＝稍微後退；其他招式＝打飛（沒有離地時用較大的受擊動作）
  t.hitSide = 0;
  t.hitKind = d === MOVES.jab1 || d === MOVES.jab2 ? 'light' : t.ground ? 'heavy' : 'launch';
  S.hitStop = Math.min(0.22, 0.045 + dmg * 0.009);   // 打擊停格：越重的招式頓得越久
  { // 手把震動（被打的人）：輕拳一、二段短短一下；其他招式跟擊飛力道成正比，被打飛（離地）最強最長
    const light = d === MOVES.jab1 || d === MOVES.jab2, s = light ? 0.4 : Math.max(0.45, Math.min(1, 0.3 + kb / 22));
    rumble(t, s, light ? 0.65 : 0.9, light ? 100 : !t.ground ? 260 + 300 * s : 160 + 160 * s);
    // 2026-12-18 使用者「打到人的時候手把也會微微震動」：出手的人也震，比被打的人弱很多、很短（輕拳一、二段最輕；重的招稍微強一點）
    if (ATK_K) rumble(a, (light ? 0.12 : 0.15 + 0.2 * s) * ATK_K, (light ? 0.3 : 0.35 + 0.1 * s) * ATK_K, light ? 70 : 90 + 40 * s);
  }
  S.shake = Math.max(S.shake, Math.min(0.45, kb * 0.022));
  if (!t.ground) launchQuake(kb);         // 真的被打飛（離地）才有擊飛的大晃動
  camImpact(dirx, dirz, kb);
  hitContact(a, t, d === MOVES.clashFinish && a.alt && a.alt.kick && a.alt.kick.gap ? undefined : CONTACT.get(d));   // 踢腿組的第 12 腳（2026-12-12 鬥士三）：不要「往前貼上去」——腳本來就伸到了，前傾會讓腿在最後一擊定格中穿進對手腰部
  { // 特效打在接觸點：對手身體朝向出招者的那一面
    const ax = t.x - a.x, az = t.z - a.z, al = Math.hypot(ax, az) || 1, hy = (d === MOVES.jab1 || d === MOVES.jab2 ? 1.45 : 1.2) * CS;
    impactFx(t.x - ax / al * 0.22, t.y + hy, t.z - az / al * 0.22, dirx, dirz, kb);
    rippleHit(t, t.x - ax / al * 0.22, t.y + hy, t.z - az / al * 0.22, Math.min(1, kb / 14));
  }
  // 2026-12-10 使用者：這一擊「確定」會把對手打出場 → 最後一擊演出的強烈版（fx/finisher.js）＋畫面震動
  if (game.state === 'play' && !game.clash && t.dead <= 0 && certainKO(t)) { startFinisher(a, t, { ko: true }); rumble(t, 1, 1, 900); rumble(a, 0.7, 0.8, 450); }   // 確定打出場：最長最強的震動
  // 千鈞一髮：這一擊足以出局（或飛到很難回來的位置）→ 短暫慢動作、鏡頭拉近被打飛的人
  if (game.state === 'play' && !t.closeCall && predictDanger(t)) {
    t.closeCall = true; S.slowT = Math.max(S.slowT, 0.45); camFocus.f = t; camFocus.t = 0.9;
  }
}

export function startClash(a, v) {
  game.clash = { a, v, t: 0, hits: 0, presses: 0, id: ++S.moveSeq, cpuT: 0, ctl: makeController(), yaw0: getCamYaw() };
  for (const f of [a, v]) { if (f.move && f.move.id === 'hold') releaseGrab(f); f.roll = null; f.dodge = null; f.ledge = null; f.shielding = false; f.parry = null; f.hitstun = 0; f.lag = 0; }
  v.move = null; v.vx = v.vz = v.vy = 0; v.helpless = false; v.launched = false;
  v.yaw = Math.atan2(a.x - v.x, a.z - v.z); v.hitSeq++; v.hitKind = 'heavy'; v.hitSide = 0;
  a.move = null;
  // 在空中打滿：不用落地，兩個人直接停在空中打完（高度以被打的人為準）
  if (!v.ground && v.y > 0.3) { game.clash.air = true; game.clash.airY = Math.max(0.6 * CS, v.y); v.ground = false; }
  human.buf = {}; human2.buf = {}; ai.buf = {};
  rumble(v, 0.7, 0.8, 180); rumble(a, 0.5, 0.6, 140);   // 進入 12 連擊：兩人一震
  S.hitStop = 0.12; S.shake = Math.max(S.shake, 0.4); S.slowT = 0;
  spark(v.x, v.y + 1.2 * CS, v.z, 16, 0xffffff);
}
// 12 連擊的每一拳：連段動作不經過 startMove，刀光要自己叫（左拳 clashA、右拳 clashB；2026-12-07 使用者：每一拳也要有）
function clashSlash(a, side) { slashFx(a, (a.kickCombo && !a.punch11 ? 'kick' : 'clash') + (side < 0 ? 'A' : 'B'), side < 0 ? MOVES.clashA : MOVES.clashB, 0); }   // 踢的連段：刀光改成立起來、從下往上掃
// 演出中的每一步：被打的人定在原地（動作放慢），進攻方自動貼近；到面前後每按一下 A 或 D 就出一拳、算一下
export function stepClash(dt) {
  const k = game.clash, a = k.a, v = k.v;
  k.t += dt;
  v.vx = v.vz = 0; v.move = null; v.hitstun = 0.2;          // 維持受擊姿勢（動作放慢播放）
  if (k.air) {                                              // 空中版：兩人都浮在同一個高度，不受重力
    v.y += (k.airY - v.y) * Math.min(1, dt * 10); v.vy = 0; v.ground = false;
    a.y += (k.airY - a.y) * Math.min(1, dt * 12); a.vy = 0; a.vx = a.vz = 0; a.ground = false; a.helpless = false;
  } else { if (v.y > 0) { v.y = Math.max(0, v.y - 22 * dt); v.vy = 0; } if (v.y <= 0) { v.y = 0; v.ground = true; } }
  const KG = a.kickCombo && a.alt && a.alt.kick && a.alt.kick.gap && (!a.punch11 || k.fin);   // punch11（RYZEN）：前 11 下出拳站近，第 12 下（踢）才退到踢的距離                       // 踢的角色站遠一點（2026-12-08 使用者：12 連擊不要穿模）
  const dx = v.x - a.x, dz = v.z - a.z, dist = Math.hypot(dx, dz) || 1, c = k.ctl, inRange = dist < (KG ? KG * CS + 0.05 : 1.15 * CS);
  if (KG && dist < KG * CS) { const o = (KG * CS - dist) * Math.min(1, dt * 12); a.x -= dx / dist * o; a.z -= dz / dist * o; }   // 太近就往後退到踢得剛好碰到的距離
  c.tick(dt);
  c.mx = inRange ? 0 : dx / dist; c.mz = inRange ? 0 : dz / dist;
  if (!inRange && !a.move && a.ground) { a.vx = dx / dist * 11; a.vz = dz / dist * 11; }
  else if (inRange) { a.vx *= 0.5; a.vz *= 0.5; }            // 到面前就煞住，不會把對手撞開
  if (a.ground || k.air) a.yaw = Math.atan2(dx, dz);
  if (k.air && !inRange) { a.x += dx / dist * 11 * dt; a.z += dz / dist * 11 * dt; }   // 空中版：直接飛到對手面前
  // 這一步按了什麼：玩家按 A（重擊鍵）或 D（攻擊鍵）；CPU 進攻時自己連按
  let key = null;
  const hc = a === player ? human : TWO_P ? human2 : null;   // 雙人模式：2P 進攻時用第二支手把連打
  if (hc) key = hc.take('strong') ? 'A' : hc.take('atk') ? 'D' : null;
  else { k.cpuT += dt * lvv('mash') * (0.7 + 0.6 * Math.random());   /* 2026-12-19 每秒按幾下照 game/ai.js 的等級表 */   /* 新手等級按得比較慢，12 連擊不一定按得滿 */ if (k.cpuT >= 1) { k.cpuT -= 1; key = Math.random() < 0.5 ? 'A' : 'D'; } }
  for (const n of ['jump', 'roll', 'taunt', 'lunge', 'strong', 'atk', 'parry']) { human.take(n); human2.take(n); }   // 其他按鍵（和被打的人的按鍵）都不算
  // 一拳「打到」的那一刻：算一下、對手被打歪、特效和停格。按下後先揮拳（起手很短），拳頭到位才觸發，停格才會停在打中的姿勢
  const dirx = dx / dist, dirz = dz / dist;
  const landPunch = () => {
    const m = a.move; if (!m || !m.def.side || m.landed) return false;
    m.landed = true;
    k.hits++; comboHit(a, v); v.hitSeq++; v.hitKind = 'heavy'; v.hitT = 1; v.hitX = dirx * 3; v.hitZ = dirz * 3;
    emit('comboPunch', { a, v, n: k.hits, last: k.hits >= CLASH_NEED });   // 音效：12 連擊每一拳（第 12 下由最後一擊的 hit 播）
    v.hitSide = m.def.side;                                                          // 左拳、右拳：被打的人往不同邊倒
    camImpact(dirx, dirz, 6); S.shake = Math.max(S.shake, 0.24); S.hitStop = Math.max(S.hitStop, 0.05);
    { const b = k.hits / CLASH_NEED; rumble(v, 0.5 + 0.35 * b, 0.8, 100); rumble(a, 0.3 + 0.25 * b, 0.55, 80); }   // 每一拳兩人都短震，越後面越強
    hitContact(a, v, 0.62);                                                          // 貼得更近：拳頭是「灌進去」的
    const sx = -dirz * v.hitSide * 0.12, sz = dirx * v.hitSide * 0.12;               // 打在臉的左側或右側
    impactFx(v.x - dirx * 0.2 + sx, v.y + 1.5 * CS, v.z - dirz * 0.2 + sz, dirx - sx * 5, dirz - sz * 5, 5, 0xffd27a);
    rippleHit(v, v.x - dirx * 0.2 + sx, v.y + 1.5 * CS, v.z - dirz * 0.2 + sz, 5 / 14);   // 12 連擊每一拳也有肌肉波紋（強度同 impactFx 的 kb 5）
    return k.hits >= CLASH_NEED;
  };
  // ---- 連段演出（有 Punch Combo 動作時）----
  //   前 11 下：一整段連續的連段動作，每按一下就往下一拳推進（按得快就打得快，按得慢就停在蓄勢）；拳頭到位的那一刻才算打到
  //   第 12 下：特寫終結技（Hook Punch）—— 先慢慢蓄力再一口氣灌出去，不完全跟著按鍵的時間
  const H = (a.alt && a.alt.comboHits) || rigAssets.comboHits, C2 = rigAssets.clips;   // 有自己 12 連擊的角色（鬥士二：踢）用自己的命中時間
  if (H && H.length >= 2 && C2.combo && C2.clashR) {
    const idxOf = i => i < H.length ? i : H.length - 2 + ((i - H.length) % 2);          // 連段打完後，最後兩拳（左、右）一直循環
    const land = side => {
      k.hits++; comboHit(a, v); v.hitSeq++; v.hitKind = 'heavy'; v.hitT = 1; v.hitX = dirx * 3; v.hitZ = dirz * 3; v.hitSide = side;
      emit('comboPunch', { a, v, n: k.hits, last: k.hits >= CLASH_NEED });
      camImpact(dirx, dirz, 8); S.shake = Math.max(S.shake, 0.3); S.hitStop = Math.max(S.hitStop, CLASH_STOP);
      hitContact(a, v, 0.62);
      const sx = -dirz * side * 0.12, sz = dirx * side * 0.12;
      impactFx(v.x - dirx * 0.2 + sx, v.y + 1.42 * CS, v.z - dirz * 0.2 + sz, dirx - sx * 5, dirz - sz * 5, 5, 0xffd27a);
      rippleHit(v, v.x - dirx * 0.2 + sx, v.y + 1.42 * CS, v.z - dirz * 0.2 + sz, 5 / 14);   // 12 連擊每一拳也有肌肉波紋（2026-12-07 使用者）
    };
    a.move = null;
    if (!k.anim && inRange && (k.air ? Math.abs(a.y - k.airY) < 0.35 : a.ground)) { k.anim = true; k.animT = Math.max(0, H[0].t - 0.22); k.seq = 0; k.jumps = 0; k.alt = false; }
    if (key && inRange && k.presses < CLASH_NEED) k.presses++;
    if (k.fin) {                                                                         // 終結技：蓄力（慢）→ 灌出去（快）
      k.fin.t += dt;
      const imp = (a.alt && (a.alt.comboHits || a.alt.fin) ? a.alt.finImpact : rigAssets.impact.clashR) ?? 0.6, u = k.fin.t;
      const fk = (a.kickCombo && a.alt && a.alt.kick && a.alt.kick.finT) || (a.alt && a.alt.fin && a.alt.fin.finT) || null;   // 自己的第 12 下時間表（踢的見 kick.finT；鬥士四見 fin.finT）
      const W = fk ? fk.wind + (fk.pause || 0) : FIN_WIND, SN = fk ? fk.snap : FIN_SNAP;
      if (fk && fk.pause != null) {                                                      // 2026-12-12 使用者（鬥士三）：「像踢球，先往後有蓄力的感覺，然後用力踢下去」
        // 往後拉：先快後慢拉到最後面（cock = 腳在最後面那一格）→ 停一下蓄力（只再微微往後一點）→ 出腳越來越快，最快的時候打中
        if (u < fk.wind) { const e = u / fk.wind; k.finT = fk.from + (fk.cock - fk.from) * (1 - (1 - e) * (1 - e)); }
        else if (u < W) k.finT = fk.cock + (fk.creep || 0) * (u - fk.wind) / fk.pause;
        else { const e = Math.min(1, (u - W) / SN), c0 = fk.cock + (fk.creep || 0); k.finT = c0 + (fk.hit - c0) * e * e; }
      } else if (fk) {                                                                          // 2026-12-08 使用者：最後一腳慢一點、整個伸展開來 —— 從腳往後拉開始蓄力，一路踢到腳最高點才算打中
        const e = u < W ? u / W : Math.min(1, (u - W) / SN), ss = e * e * (3 - 2 * e);
        k.finT = u < W ? fk.from + (fk.cock - fk.from) * ss : fk.cock + (fk.hit - fk.cock) * (1 - (1 - e) * (1 - e));   // 蓄力慢慢拉、出腳先快後慢踢到頂
      } else k.finT = Math.max(0, u < FIN_WIND ? imp - 0.5 + 0.32 * (u / FIN_WIND) : Math.min(imp, imp - 0.18 + 0.18 * (u - FIN_WIND) / FIN_SNAP));
      k.aim = { side: 1, w: u < W ? 0 : (u - W) / SN };
      if (!k.fin.slash && u >= W) { k.fin.slash = true; slashFx(a, a.kickCombo ? 'kickFin' : 'clashFin', MOVES.clashB, 0); }   // 最後一下的大刀光（clashFin）：在「灌出去」那一刻才出；原本在蓄力開始就出，0.42 秒蓄力完刀光已經淡掉了
      if (u >= W + SN) { land(1); a.finHold = fk ? fk.hold : 0.5; a.finKey = 'fin' + k.id; endClash(true, dirx, dirz); return; }
    } else if (k.anim) {
      const pend = k.presses - k.hits;
      if (k.hits >= CLASH_NEED - 1) { if (pend > 0) k.fin = { t: 0 }; }
      else if (pend > 0) {                                                               // 出下一拳：先慢後快（蓄 → 爆發），拳頭到位的瞬間才算打到
        const cur = H[idxOf(k.seq)];
        if (!k.seg) { k.seg = { from: k.animT, e: 0, dur: pend > 1 ? 0.07 : CLASH_STARTUP }; clashSlash(a, cur.side); }   // 和其他招式一樣：固定的短起手（連按時再快一點）；每一拳開始揮就出刀光
        k.seg.e += dt;
        const u = Math.min(1, k.seg.e / k.seg.dur);
        k.animT = k.seg.from + (cur.t - k.seg.from) * (0.62 * u + 0.38 * u * u);              // 起手先慢後快，和其他招式同一條曲線
        if (u >= 1) {
          k.animT = cur.t; k.seg = null; land(cur.side); k.seq++; k.lastSide = cur.side; k.lastT = cur.t; k.rest = 0;
          if (k.seq >= H.length && idxOf(k.seq) < idxOf(k.seq - 1)) {                    // 循環：跳回「同一隻手剛打完」的那個姿勢，接著打下一拳
            const back = idxOf(k.seq) - 1;
            k.animT = back >= 0 ? H[back].t : Math.max(0, H[idxOf(k.seq)].t - 0.15); k.jumps++; k.alt = !k.alt; k.lastT = k.animT;
          }
        }
      } else {                                                                           // 沒在按：打到後頓一下，再把手收回來、往後拉好下一拳
        k.rest = (k.rest || 0) + dt;
        const hold = H[idxOf(k.seq)].t - 0.13;
        if (k.rest > 0.06 && k.animT < hold) k.animT = Math.min(hold, k.animT + Math.max(0.25, (hold - k.animT) * 9) * dt);   // 收手：先快後慢，穩穩收回來
      }
    }
    if (k.anim && !k.fin) {                                                              // 瞄準的強度：快打到（下一拳）和剛打到（上一拳）時最強
      const cur = H[idxOf(k.seq)], pend = k.presses - k.hits;
      const up = pend > 0 && k.hits < CLASH_NEED - 1 ? Math.max(0, 1 - (cur.t - k.animT) / 0.12) : 0, lastW = k.lastSide ? (1 - (k.animT - k.lastT) / 0.1) * Math.max(0, 1 - (pend > 0 ? 0 : (k.rest || 0) / 0.2)) : 0;   // 停下來不按：0.2 秒內收回、坐低，蓄好下一拳
      k.aim = up >= lastW || !k.lastSide ? { side: cur.side, w: Math.max(0, up) } : { side: k.lastSide, w: Math.max(0, lastW) };   // 還沒打出第一拳時沒有「上一拳」，一律看下一拳
      k.aim.next = cur.side;
    }
    if (!k.air) stepFighter(a, c, dt, true);
    const px = v.x, pz = v.z;
    pushApart(a, v);
    a.x -= v.x - px; a.z -= v.z - pz; v.x = px; v.z = pz;
    if (k.t >= CLASH_TIME && k.presses < CLASH_NEED) endClash(false);                    // 12 下都按到了就不會失敗，剩下的拳會打完
    return;
  }
  if (a.move && a.move.def.side && a.move.phase !== 'startup' && landPunch()) { endClash(true, dirx, dirz); return; }
  if (key && inRange && a.ground) {
    if (landPunch()) { endClash(true, dirx, dirz); return; }                         // 上一拳還在揮就按了下一下：上一拳直接算打到（每按一下一定算一下）
    a.move = null; startMove(a, key === 'D' ? 'clashB' : 'clashA');                  // A = 左拳（Left Hook）、D = 右拳（Hook Punch）
  }
  stepFighter(a, c, dt, true);
  const px = v.x, pz = v.z;
  pushApart(a, v);
  a.x -= v.x - px; a.z -= v.z - pz; v.x = px; v.z = pz;      // 被打的人定在原地：擠開的距離全部算在進攻方身上
  if (k.t >= CLASH_TIME) { if (landPunch()) { endClash(true, dirx, dirz); return; } endClash(false); }
}
function endClash(ok, dirx, dirz) {
  const k = game.clash, a = k.a, v = k.v;
  game.clash = null;
  if (k.air) for (const f of [a, v]) { f.airJumps = 1; f.specUsed = false; f.dodgeUsed = false; f.helpless = false; }   // 空中版結束：兩人都拿回一次空中跳和上升技，才回得了平台
  a.move = null; a.lag = ok ? 0.45 : 0.2;   // 演出用的那一拳立刻結束（不然演出一結束它會被當成真正的攻擊）
  if (ok) {                              // 成立：這一欄變紅鎖定，最後一擊把人打飛
    v.locked = Math.min(GAUGE_ROWS, v.locked + 1); v.pct = v.locked * ROW_PTS;
    if (dirx === undefined) { const d = Math.hypot(v.x - a.x, v.z - a.z) || 1; dirx = (v.x - a.x) / d; dirz = (v.z - a.z) / d; }
    applyHit(a, v, MOVES.clashFinish, dirx, dirz, 0);
    S.hitStop = 0.16; S.shake = Math.max(S.shake, 0.6);
    rumble(v, 1, 1, 600); rumble(a, 0.85, 0.9, 450);   // 最後一擊大震（確定打出場的話上面已經是更長的 900ms，這裡不會蓋掉）
    startFinisher(a, v);   // 2026-12-10 最後一擊演出（B 精緻版；停格會拉長到 0.45 秒）
  } else {                               // 失敗：這一欄退回一半，被打的人恢復行動、短暫無敵，攻擊方被彈開
    a.move = null;
    v.pct = v.locked * ROW_PTS + ROW_PTS / 2; v.calm = 0;
    v.invuln = 1.0; v.hitstun = 0;
    const d = Math.hypot(a.x - v.x, a.z - v.z) || 1;
    a.vx = (a.x - v.x) / d * 9; a.vz = (a.z - v.z) / d * 9; a.lag = 0.45;
    spark(v.x, v.y + 1.1 * CS, v.z, 12, 0xbfe3ff);
    saved(v);
  }
  human.buf = {}; human2.buf = {}; ai.buf = {};
}
// 命中的畫面處理：出招的人往前貼上去（只是畫面，不改變實際位置）、被打的人閃白
const LEAN_MAX = 0.46 * CS, SLIDE_MAX = 0.18 * CS, LEAN_H = 1.45 * CS;   // 前傾最多補多少距離、最多滑多少、肩膀高度
function hitContact(a, t, contact) {
  const dx = t.x - a.x, dz = t.z - a.z, dist = Math.hypot(dx, dz);
  t.flashAt = performance.now() / 1000;
  if (contact === undefined || dist < 0.05 || Math.abs(t.y - a.y) > 0.9 || (a.move && a.move.noLean)) { a.lunge = 0; return; }   // noLean：鬥士四的 J（一段兩拳，每拳一前傾一回正 → 身體前後晃；使用者：手短打不到沒關係）
  // 拳頭和對手之間的空隙：先用「身體往前傾」補（腳留在原地，不會滑），補不滿的部分才稍微往前移一點點
  const gap = Math.max(0, dist - (contact * sz(a) + BODY_R * (sz(t) - 1)));
  a.leanAmt = Math.min(gap, LEAN_MAX); a.lunge = Math.min(gap - a.leanAmt, SLIDE_MAX) + 1e-4; a.lungeX = dx / dist; a.lungeZ = dz / dist;
  a.lungeAt = performance.now() / 1000; a.lungeRel = 0;
}
export function processHits(a, t) {
  const m = a.move;
  if (!m || m.phase !== 'active') return;
  const d = m.def;
  let k = -1;                             // 一段打兩拳（鬥士四的 J）：現在是第幾拳的判定（每拳各開 active 秒），每拳只能打中一次
  if (m.hits) { for (let i = m.hits.length - 1; i >= 0; i--) if (m.pt >= m.hits[i]) { k = i; break; } if (k < 0 || m.pt > m.hits[k] + d.active || k <= m.hitK) return; }
  else if (m.hit) return;
  if (!d.dmg && !d.grab) return;
  if (t.dead > 0 || t.out || t.grabbedBy || isInvuln(t)) return;
  if (t.ledge && m.id === 'slam') return;   // 下墜重擊對掛邊的人只有「震落」，不造成傷害
  // 跳 J 克制跳 L：對手正在出空中攻擊（起手或判定中）時，下墜重擊打不到他；反過來空中攻擊打下墜重擊的人，上下的範圍放寬，比較容易把他從空中打下來
  const tm = t.move;
  if (m.id === 'slam' && tm && tm.id === 'air' && tm.phase !== 'recovery') return;
  const counter = m.id === 'air' && tm && tm.id === 'slam';
  const dx = t.x - a.x, dz = t.z - a.z, dist = Math.hypot(dx, dz);
  if (dist > d.reach * sz(a) + BODY_R * sz(t)) return;
  if (Math.abs(t.y - (a.y + (d.yOff || 0) * sz(a))) > d.v * Math.max(sz(a), sz(t)) + (counter ? AIR_COUNTER_V : 0)) return;
  if (d.arc < Math.PI && dist > 0.05) {
    if ((dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw)) / dist < Math.cos(Math.min(Math.PI, d.arc + (assistOn(a) ? ASSIST.arc : 0)))) return;
  }
  m.hit = true; if (m.hits) m.hitK = k;
  const dirx = dist > 0.05 ? dx / dist : Math.sin(a.yaw), dirz = dist > 0.05 ? dz / dist : Math.cos(a.yaw);
  if (game.clash) return;                // 集滿演出中的出拳只是演出，下數由按鍵決定
  if (d.grab) {                          // 抓取：無視防禦
    if (t.move && t.move.id === 'hold') releaseGrab(t);
    t.grabbedBy = a; t.move = null; t.roll = null; t.shielding = false; t.hitstun = 0; t.ledge = null;
    a.move = { id: 'hold', def: {}, phase: 'hold', pt: 0, hit: true };
    return;
  }
  // 防禦：D 系列（light）直接打穿；其他招式被擋下 → 不會被打飛，量表只累積一半；
  //        防禦方稍微往後滑（在邊緣一直防禦還是會被慢慢推出去）；攻擊方被彈開並多 0.25 秒收招，防禦方可以反擊
  if (t.parry && t.parry.t <= PARRY_WIN && !PARRY_SKIP.has(m.id)) { comboBreak(a); parryHit(a, t, d, m, dirx, dirz); return; }   // 彈反成功
  if (t.shielding && !d.light) {
    comboBreak(a);                       // 被擋下：連擊歸零
    const dmg = (d.dmgMax ? d.dmg + (d.dmgMax - d.dmg) * m.charge : d.dmg) * P.dmgScale;
    addDamage(t, dmg * 0.5);
    t.shieldStun = 0.12 + dmg * 0.01;
    t.vx += dirx * (1.8 + dmg * 0.15); t.vz += dirz * (1.8 + dmg * 0.15);
    a.vx -= dirx * 3; a.vz -= dirz * 3;
    m.extraLag = m.id === 'strong' ? 0.22 : 0.25;   // A 被擋下：多 0.22 秒收招（仍然來得及被 D 反擊）
    S.hitStop = 0.07; S.shake = Math.max(S.shake, 0.2);
    hitContact(a, t, (CONTACT.get(d) ?? 0.85) + 0.3); t.flashAt = 0;
    impactFx(t.x - dirx * 0.55, t.y + 1.15 * CS, t.z - dirz * 0.55, -dirx, -dirz, 5, 0xbfe3ff);
    return;
  }
  applyHit(a, t, d, dirx, dirz, m.charge);
  if (counter && !game.clash) { S.hitStop = Math.max(S.hitStop, 0.14); S.shake = Math.max(S.shake, 0.3); spark(t.x, t.y + 1.1 * CS, t.z, 12, 0xfff2c0); }   // 克制成功：停格和火花加重一點
}
// 彈反成功：出招的人被彈開一小段（短暫硬直）、吃到自己這一擊一半的傷害；彈的人馬上可以行動
//   反彈的傷害不會把量表集滿一欄，所以不會觸發 12 連擊（最多停在差一點集滿）
function parryHit(a, t, d, m, dirx, dirz) {
  const dmg = (d.dmgMax ? d.dmg + (d.dmgMax - d.dmg) * (m.charge || 0) : d.dmg) * P.dmgScale * PARRY_DMG;
  const before = a.pct, cap = a.locked < GAUGE_ROWS ? (a.locked + 1) * ROW_PTS - 0.5 : GAUGE_MAX;
  addDamage(a, dmg); a.pct = Math.max(before, Math.min(a.pct, cap));
  if (a.move && a.move.id === 'hold') releaseGrab(a);
  a.move = null; a.roll = null; a.dodge = null; a.helpless = false; a.specUsed = false; a.launched = false;
  a.vx = -dirx * PARRY_PUSH; a.vz = -dirz * PARRY_PUSH; a.vy = PARRY_HOP;
  if (a.ground) { a.ground = false; a.y = 0.02; }
  a.hitstun = PARRY_STUN;
  a.hitX = -dirx * PARRY_PUSH; a.hitZ = -dirz * PARRY_PUSH; a.hitT = 1; a.hitSeq++; a.hitSide = 0; a.hitKind = 'heavy';
  a.flashAt = performance.now() / 1000;
  t.parry = null; t.parryOk = 0.4; t.lag = 0;                 // 不給無敵（無敵會讓角色閃爍，看不到彈反的姿勢）；對手被彈開後有硬直，來不及馬上再打
  S.hitStop = 0.13; S.shake = Math.max(S.shake, 0.32);
  emit('parry', { f: t, a });   // 2026-12-16 音效：彈反成功（f＝彈的人）
  camImpact(-dirx, -dirz, PARRY_PUSH);
  impactFx(t.x - dirx * 0.5, t.y + 1.2 * CS, t.z - dirz * 0.5, -dirx, -dirz, 8, 0xbfe3ff);
  spark(t.x - dirx * 0.5, t.y + 1.2 * CS, t.z - dirz * 0.5, 10, 0xbfe3ff);
}
function breakShield(f) {                // 破防：彈起後暈眩
  f.shielding = false; f.shieldStun = 0; f.shield = 40;
  f.dizzy = 2.6; f.ground = false; f.y = 0.02; f.vy = 5.5; f.vx = f.vz = 0;
  S.shake = Math.max(S.shake, 0.4);
  spark(f.x, 1.2, f.z, 8, f.accent);
}

export function land(f) {
  const impact = Math.min(1.5, -f.vy / 10);
  emit('land', { f, impact, slam: !!(f.move && f.move.id === 'slam'), intro: game.state === 'intro' });   // 音效：一般落地／下墜重擊砸地
  f.y = 0; f.vy = 0; f.ground = true;
  f.airJumps = 1; f.specUsed = false; f.dodgeUsed = false; f.helpless = false; f.launched = false; f.dodge = null;
  f.landT = Math.min(1, impact);
  if (game.state === 'intro') {            // 開場落地：地面震動、揚起塵土
    S.shake = Math.max(S.shake, 0.8); S.hitStop = Math.max(S.hitStop, 0.05);   // 2026-12-07 使用者：落地的震動稍微大一點 → 0.55 → 0.8
    if (!(S.platWob > 0.5)) S.platWobAng = Math.random() * Math.PI * 2;   // 平台晃動（只影響畫面，match/arena.js platformVisual）；兩人同一格落地只起一次
    S.platWob = 1; S.platWobT = 0;
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      puff(f.x, 0.1, f.z, { color: 0xc8beb0, size: 0.28, life: 0.6, grow: 2.5, opacity: 0.5, vx: Math.cos(a) * 4, vy: 0.8, vz: Math.sin(a) * 4 });
    }
  }
  f.ledgeCount = 0;
  if (f.closeCall) saved(f);
  kickTilt(f.x, f.z, impact);            // 落地不算角落壓力
  if (f.hitstun > 0) { f.hitstun = Math.min(f.hitstun, 0.3); f.lag = Math.max(f.lag, 0.25); }
  if (f.move && f.move.id !== 'slam') {
    if (f.move.id === 'air') f.lag = Math.max(f.lag, 0.1);
    if (f.move.id === 'upSpec') f.lag = Math.max(f.lag, 0.22);
    if (!f.move.def.step) f.move = null;       // 空中招式落地取消
  }
}

export function tryLedge(f, dt) {
  if (f.ground || f.vy > 4 || f.hitstun > 0.15 || f.ledgeCd > 0 || f.dizzy > 0) return;
  if (f.move && f.move.id === 'slam') return;
  const ed = edgeDist(f.x, f.z);
  // 吸附：下墜時靠近邊緣，會被輕輕拉向抓邊的位置
  if (f.vy < 0 && ed < 0 && ed > -2.2 && f.y < 0.4 && f.y > LEDGE_Y - 2 * CS) {
    const l = Math.hypot(f.x, f.z) || 1;
    f.vx -= f.x / l * 9 * dt; f.vz -= f.z / l * 9 * dt;
  }
  if (f.y < LEDGE_Y - 1.3 * CS || f.y > LEDGE_Y + 1.7 * CS) return;       // 上下範圍（原本 -0.7 ～ +1.2）
  if (ed > 0.1 || ed < -1.2) return;                             // 左右範圍（原本 0.75）
  const o = f.opp;
  if (o.ledge && Math.hypot(o.x - f.x, o.z - f.z) < 1.5) return;   // 邊緣已經有人
  const E = edgeInfo(f.x, f.z), px = E.px, pz = E.pz;
  const nx = -E.nx, nz = -E.nz;           // 往平台內的方向（和邊垂直）
  f.ledge = { t: 0, climb: false, ct: 0, getup: null, hx: px - nx * 0.28 * CS, hz: pz - nz * 0.28 * CS, ix: px + nx * 0.8 * CS, iz: pz + nz * 0.8 * CS, nx, nz,
    sx: f.x, sy: f.y, sz: f.z };          // sx/sy/sz：抓到時的位置，用來平滑移到掛邊位置
  f.vx = f.vz = f.vy = 0; f.move = null; f.dodge = null; f.hitstun = 0;
  f.airJumps = 1; f.specUsed = false; f.dodgeUsed = false; f.helpless = false; f.launched = false;
  // 連續抓邊（中間沒踩回平台）無敵時間遞減，避免一直掛著拖時間
  f.invuln = Math.max(f.invuln, [0.6, 0.3, 0][Math.min(2, f.ledgeCount)]);
  f.ledgeCount++;
  if (f.closeCall) saved(f);
}
// 下墜重擊落在邊緣附近：把掛在那裡的人震飛出去（無視抓邊無敵；飛多遠看他的量表）
function shakeLedge(a) {
  const o = a.opp, L = o.ledge;
  if (!L || L.climb || L.t < 0.3) return;                         // 剛抓到 0.3 秒內不會被震下
  if (Math.hypot(a.x - L.hx, a.z - L.hz) > 2.2) return;
  releaseLedgeVisual(o);
  applyHit(a, o, MOVES.shake, -L.nx, -L.nz, 0);                    // 往平台外、往上打飛
  o.ledgeCd = 0.8; o.invuln = 0;
  o.specUsed = false; o.helpless = false;                          // 被震飛的人還能用一次上升技回場
  S.shake = Math.max(S.shake, 0.5);
  spark(L.hx, 0.1, L.hz, 8);
}

// 攀爬中被震下或放手：把角色的位置移到身體實際所在的地方（爬到一半的高度），避免瞬間掉回原本掛著的位置
export function releaseLedgeVisual(f) {
  const L = f.ledge;
  if (!L || L.climb || !f.model || !rigAssets.climbRoot) return;
  const off = rigAssets.climbRoot(ledgeClipTime(L));
  const k = Math.min(1, L.t / 0.1);
  f.y = LEDGE_Y + (HANG_OFF.y * k + off.dy) * CS;
  const fwd = Math.min(HANG_OFF.z * k + off.dz, 0.25) * CS;      // 不要直接把人放進平台裡
  f.x = L.hx + L.nx * fwd; f.z = L.hz + L.nz * fwd;
}
// 攀爬時間內播放到「爬上來」動作的哪裡：拉上去（約一半時間）→ 跪在邊緣、準備站起
const LEDGE_MAP = [[0, 0.3], [0.55, 1.6], [1, 3.6]];
export function ledgeClipTime(L) {
  const p = Math.min(1, L.t / Math.max(0.01, P.ledgeWait));
  for (let i = 1; i < LEDGE_MAP.length; i++) if (p <= LEDGE_MAP[i][0]) { const [p0, t0] = LEDGE_MAP[i - 1], [p1, t1] = LEDGE_MAP[i]; return t0 + (t1 - t0) * (p - p0) / (p1 - p0); }
  return LEDGE_MAP[LEDGE_MAP.length - 1][1];
}

// ---- 確定出局 ----
// 照 movement.js 的空中物理一格一格算（固定 60Hz）。被打的人硬直剩 0.15 秒以上時完全不能動、也抓不了邊；
// 只要在「還不能自救」的時間內就越過出界線（或掉到地板），就是確定出局。硬直一結束還沒出界 → 不算（還有機會回場）
export function certainKO(t) {
  let x = t.x, z = t.z, y = t.y, vx = t.vx, vz = t.vz, vy = t.vy, hs = t.hitstun, ground = t.ground;
  const h = 1 / 60;
  for (let i = 0; i < 240 && hs > 0; i++) {
    hs = Math.max(0, hs - h);
    const py = y;
    if (ground) {
      const d = Math.exp(-(hs > 0 ? 2 : P.damping) * h); vx *= d; vz *= d;
    } else {
      const d = Math.exp(-(hs > 0 ? 0.55 : 2.2) * h); vx *= d; vz *= d;
      vy -= P.airG * h;
      if (vy < -MAX_FALL) vy = Math.min(vy + 40 * h, -MAX_FALL);
    }
    x += vx * h; z += vz * h; if (!ground) y += vy * h;
    const k = rhombus(x, z);
    if (ground) { if (k > 1) { ground = false; y = 0; vy = Math.min(vy, 0); } }
    else if (y <= 0 && py >= 0 && k <= 1 && vy <= 0) return false;        // 落回平台
    else if (y < 0 && k < 1) { const sc = 1.001 / k; x *= sc; z *= sc; }  // 撞到平台側面：推回外面
    if (outOfBounds(x, y, z)) {
      const ed = edgeDist(x, z), canGrab = hs <= 0.15 && ed > -2.2 && y < 0.4 && y > LEDGE_Y - 2 * CS;
      return !canGrab;
    }
  }
  return false;
}

// ---- 千鈞一髮 ----
// 預估這一擊會不會讓對方出局或飛到很難回來的位置（不考慮回場操作）
function predictDanger(t) {
  let x = t.x, z = t.z, y = t.y, vx = t.vx, vz = t.vz, vy = t.vy, hs = t.hitstun;
  const h = 1 / 60, T = hs + 0.35;
  for (let tt = 0; tt < T; tt += h) {
    const d = Math.exp(-(hs > 0 ? 0.55 : 2.2) * h);
    vx *= d; vz *= d; vy = Math.max(-MAX_FALL, vy - P.airG * h);
    x += vx * h; z += vz * h; y += vy * h; hs -= h;
    if (y <= 0 && vy < 0 && rhombus(x, z) <= 1) return false;          // 會落回平台
    if (outOfBounds(x, y, z)) return true;
  }
  return rhombus(x, z) > 1 && (edgeDist(x, z) < -14 || y < -6);   // 飛到很難回來的距離才算千鈞一髮
}
const flashEl = document.getElementById('flash'), vigEl = document.getElementById('vig');
export function saved(f) {                       // 救回來了：畫面閃白、角色身邊一圈光
  f.closeCall = false;
  flashEl.style.transition = 'none'; flashEl.style.opacity = 0.55;
  requestAnimationFrame(() => { flashEl.style.transition = ''; flashEl.style.opacity = 0; });
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; puff(f.x, f.y + 1, f.z, { color: 0xffffff, size: 0.12, life: 0.45, grow: 1, vx: Math.cos(a) * 4, vy: 1.5, vz: Math.sin(a) * 4 }); }
}

export function ko(f) {
  // 2026-12-14 使用者：出局改成光柱（fx/koPillar.js）：身體在出局那一刻被光吞掉（不再散成紅點）；?kofx=dots 換回紅點
  // 2026-12-14 使用者：結束時對手死亡瞬間慢動作一下＋毛筆 GAME OVER → 再到結算畫面（ui/gameOverBrush.js）
  const final = game.state === 'play' && f.opp.wins + 1 >= P.roundsToWin;
  const pillar = P.koFx >= 0.5 && PILLAR_ON && koPillar(f, final);
  f.ghost = 0;
  if (P.koFx >= 0.5 && !pillar) f.ghost = 1.1;
  if (!pillar && !(P.koFx >= 0.5 && koDissolve(f))) {
    f.ghost = 0;           // 出局：身體碎成紅色點雲（關掉時用原本的火花）
    spark(f.x, Math.max(f.y, -2) + 1, f.z, 14, f.accent);
    for (let i = 0; i < 10; i++) puff(f.x, f.y + 1, f.z, { color: f.accent, size: 0.3, life: 0.6, grow: 3, vy: 6 + Math.random() * 8, vx: (Math.random() - 0.5) * 3, vz: (Math.random() - 0.5) * 3 });
  }
  S.shake = 0.8;
  if (f.move && f.move.id === 'hold') releaseGrab(f);
  if (f.grabbedBy) { f.grabbedBy.move = null; f.grabbedBy = null; }
  f.move = null; f.roll = null; f.dodge = null; f.ledge = null; f.dizzy = 0; f.shielding = false; f.parry = null;
  if (f.ghost > 0) { f.hitstun = Math.max(f.hitstun, 1); } else { f.hitstun = 0; f.vx = f.vz = f.vy = 0; }   // 點陣化中：身體照原本的動作繼續飛、繼續動
  f.dead = 999;                          // 這一局不再出現，等下一局重新站上平台
  if (game.state === 'play') {           // 先掉下去的人輸這一局
    f.opp.wins++;
    game.state = 'roundEnd'; game.t = 0; game.roundWinner = f.opp;
    S.slowT = 0.9; S.slowK = 0.3;
    game.finalKO = final;
    if (final) { S.slowT = FINAL.slowT; S.slowK = FINAL.slowK; gameOverStamp(Math.max(0, S.hitStop) + 0.2); emit('gameOver', { delay: Math.max(0, S.hitStop) + 0.2 }); emit('matchEnd'); }   // matchEnd：最後一擊背景音樂就收掉（跟大亂鬥 GAME! 一樣）
  }
}
export function respawn(f) {}


// ---- 事件節奏：KO 時畫面被紅色籠罩、塌陷時光板閃冷白光、頂光往塌陷的那一角偏 ----
export const STAGE = { dark: 0, pop: 0, tint: 0, tintHold: 0, flash: 0, lean: new THREE.Vector3(), last: 0, baseCol: new THREE.Color() };
export function stepStage() {
  const now = performance.now() / 1000, dt = Math.min(0.1, STAGE.last ? now - STAGE.last : 0); STAGE.last = now;
  // KO 紅色：停格期間維持，之後約 0.6 秒退掉
  if (STAGE.tintHold > 0) STAGE.tintHold -= dt; else STAGE.tint = Math.max(0, STAGE.tint - dt / 0.6);
  // 只染遊戲畫面（介面不受影響）：鏡頭前一片乘法混合的板子，白→紅、黑還是黑
  if (!STAGE.veil) {
    STAGE.veil = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    STAGE.veil.position.z = -0.2; STAGE.veil.renderOrder = 999; STAGE.veil.frustumCulled = false; camera.add(STAGE.veil);
    if (!camera.parent) scene.add(camera);
  }
  STAGE.veil.visible = STAGE.tint > 0.002;
  STAGE.veil.material.color.setRGB(1, 1, 1).lerp(_stRed, STAGE.tint);
  // 塌陷閃光：一瞬間亮起、0.35 秒退掉
  STAGE.flash = Math.max(0, STAGE.flash - dt / 0.35);
  // 頂光往塌陷的那一角偏
  let tx = 0, tz = 0;
  for (const c of corners) if (c.down > 0) { tx += c.x * 0.35 * P.colLean; tz += c.z * 0.35 * P.colLean; }
  STAGE.lean.x += (tx - STAGE.lean.x) * (1 - Math.exp(-dt * 3)); STAGE.lean.z += (tz - STAGE.lean.z) * (1 - Math.exp(-dt * 3));
  spot.target.position.set(STAGE.lean.x, 0, STAGE.lean.z); spot.target.updateMatrixWorld();
  spot.position.x = STAGE.lean.x * 0.4; spot.position.z = STAGE.lean.z * 0.4;
  // 回合開始：全黑 → 燈一下子亮起（先過亮一點再回到正常）
  let on = 1;
  if (STAGE.dark > 0) { STAGE.dark -= dt; on = 0; if (STAGE.dark <= 0) STAGE.pop = 1; }
  STAGE.pop = Math.max(0, (STAGE.pop || 0) - dt / 0.3);
  const pop = 1 + P.openPop * STAGE.pop * STAGE.pop;
  const b = P.brightness, fl = STAGE.flash * STAGE.flash;
  hemi.intensity = 0.25 * b * P.boxAmbient * on; fill.intensity = 0.2 * b * P.boxAmbient * on;
  if (!STAGE.env && scene.environment) STAGE.env = scene.environment;
  scene.environment = on ? STAGE.env : null;                   // 全黑時連環境反光也關掉
  spot.intensity = 4.6 * b * P.boxLight * (1 + 1.6 * fl) * on * pop;
  if (BOX && BOX.panelMat) BOX.panel.visible = on > 0;
  spot.color.copy(boxCol).lerp(_stCold, Math.min(1, fl));
  if (BOX && BOX.panelMat) BOX.panelMat.color.copy(spot.color).multiplyScalar(2.2 * P.boxLight * (1 + 1.6 * fl));
}
const _stCold = new THREE.Color(0.86, 0.93, 1.0), _stRed = new THREE.Color(1.0, 0.1, 0.06);
export { LEAN_H };
export { vigEl };
