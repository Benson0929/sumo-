// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 角色移動：每一步的速度、重力、落地、出界、翻滾、掛邊、身體互相擠開
import * as THREE from 'three';
import { CHAR_SCALE as CS, BODY_R, CLIMB_DUR, EDGE_HOLD, GAUGE_DECAY, GAUGE_REST, GAUGE_STEP, LEDGE_Y, MAX_FALL, OFF_AIR, OFF_FALL, P, PARRY_MISS, PARRY_WIN, ROW_PTS, outOfBounds, sz } from './params.js';
import { S } from './state.js';
import { puff } from '../fx/particles.js';
import { ROLL_A_FROM, ROLL_A_LAG } from '../ui/tutorial.js';
import { sinkAt } from '../match/bearers.js';
import { ghostStep } from '../fx/koDissolve.js';
import { ko, land, releaseLedgeVisual, respawn, startMove, stepMove, tilt, tryLedge } from './combat.js';
// 從 sumo.html 傳進來的東西（bindMovement(...) 一次設定）
let game, rhombus;
export function bindMovement(o) { ({ game, rhombus } = o); }

export function turnTo(f, target, rate, dt) {
  let dy = target - f.yaw;
  dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  f.yaw += dy * Math.min(1, dt * rate);
}

export function stepFighter(f, c, dt, active) {
  const o = f.opp;
  for (const k of ['invuln', 'lag', 'shieldStun', 'ledgeCd']) f[k] = Math.max(0, f[k] - dt);
  if (f.out) return;
  if (f.dead > 0) { if (f.ghost > 0) ghostStep(f, dt); f.dead -= dt; if (f.dead <= 0) respawn(f); return; }
  if (active) {                          // 量表恢復：一段時間沒被打中 → 慢慢減少，但集滿的欄不會減少
    f.calm += dt;
    if (f.calm > GAUGE_REST) {
      f.pct = Math.max(f.locked * ROW_PTS, f.pct - GAUGE_STEP / GAUGE_DECAY * dt);
    }
  }
  if (game.state === 'intro') {
    if (f.introDelay > 0) { f.introDelay -= dt; f.vy = 0; return; }   // 錯開一點點落下
    if (f.ground) f.introT += dt;
  }
  if (f.grabbedBy) {                     // 被抓住：固定在對方身前
    const g = f.grabbedBy;
    f.x = g.x + Math.sin(g.yaw) * 0.8 * CS; f.z = g.z + Math.cos(g.yaw) * 0.8 * CS; f.y = g.y + 0.15 * CS;
    f.vx = f.vz = f.vy = 0; f.yaw = g.yaw + Math.PI; f.ground = false;
    return;
  }

  // ---- 掛在邊緣 ----
  if (f.ledge) {
    const L = f.ledge;
    L.t += dt * (L.climb ? 1 : S.ledgeClock); f.vx = f.vz = f.vy = 0; f.yaw = Math.atan2(L.nx, L.nz);
    if (L.climb) {                       // 爬上平台（全程無敵）
      L.ct += dt;
      const dur = CLIMB_DUR[L.getup || 'up'];
      const p = Math.min(1, L.ct / dur), e = p * p * (3 - 2 * p);
      if (f.model) { f.x = L.hx; f.z = L.hz; f.y = LEDGE_Y; }    // 骨架人物：身體由爬上來的動作帶上去，結束時才移到平台上
      else { f.x = L.hx + (L.ix - L.hx) * e; f.z = L.hz + (L.iz - L.hz) * e; f.y = LEDGE_Y * (1 - Math.min(1, p * 1.6)); }
      if (p >= 1) {
        f.ledge = null; f.y = 0; f.ground = true; f.ledgeCount = 0;
        if (f.model) {                   // 移到動作結束時身體所在的位置：站起來 → 平台內 1.08；出擊、翻滾 → 剛爬到邊緣
          const k = L.getup ? 0.68 : 1.15;   // 對準動作結束時身體實際所在的位置（爬上來的動作本身會往前移）
          f.x = L.hx + (L.ix - L.hx) * k; f.z = L.hz + (L.iz - L.hz) * k;
        }
        if (L.getup === 'atk') startMove(f, 'getupAtk');                       // D：上來的同時出一擊
        else if (L.getup === 'roll') f.roll = { t: 0, dx: L.nx, dz: L.nz };    // S：翻滾到平台內側
        else f.lag = 0.14;                                                     // 一般爬上來：有短暫空檔
      }
      return;
    }
    // 抓到的瞬間平滑移到掛邊位置
    const g = Math.min(1, L.t / 0.1);
    f.x = L.sx + (L.hx - L.sx) * g; f.z = L.sz + (L.hz - L.sz) * g; f.y = L.sy + (LEDGE_Y - L.sy) * g;
    if (!active) return;
    const inward = c.mx * L.nx + c.mz * L.nz;
    // 掛住後要等 ledgeWait 秒才能上來：對手有機會把人震下去，掛著的人也有時間決定要怎麼上來
    const ready = L.t >= P.ledgeWait;
    if (ready && !L.readyFx) { L.readyFx = true; puff(L.hx, 0.15, L.hz, { size: 0.12, life: 0.3, grow: 7, opacity: 0.8 }); }
    // 等待期間按下的 W／D／S 會先記住（最後按的算數），時間一到立刻執行；按下時手邊閃一下表示有收到
    const pick = c.take('jump') ? 'jump' : c.take('atk') ? 'atk' : c.take('roll') ? 'roll' : null;
    if (pick) { L.queue = pick; if (!ready) puff(L.hx, 0.2, L.hz, { color: 0xffe9a8, size: 0.1, life: 0.22, grow: 6, opacity: 0.9 }); }
    // 攀爬時間內角色一邊往上爬（可被震下）；時間到就執行記住的按鍵，沒有按就自動站上平台
    if (ready && L.queue === 'jump') {   // W：從邊緣跳上來
      releaseLedgeVisual(f);
      f.ledge = null; f.ledgeCd = 0.5; f.y = Math.max(f.y, LEDGE_Y) + 0.01;
      f.vy = P.jumpPower * 1.1; f.vx = L.nx * 2.5; f.vz = L.nz * 2.5;
    } else if (ready) { L.climb = true; L.ct = 0; L.getup = L.queue === 'atk' ? 'atk' : L.queue === 'roll' ? 'roll' : null; }
    else if (L.t > 0.25 && inward < -0.5) { releaseLedgeVisual(f); f.ledge = null; f.ledgeCd = 0.6; f.vy = -1; }   // 往外按：放手（隨時可以）
    return;
  }

  const stunned = f.hitstun > 0 || f.dizzy > 0;
  f.hitstun = Math.max(0, f.hitstun - dt);
  f.dizzy = Math.max(0, f.dizzy - dt);
  let ix = 0, iz = 0;

  // ---- 防禦 ----
  const wasShield = f.shielding;
  f.shielding = false;
  if (f.shieldStun > 0 && wasShield) f.shielding = true;
  else if (active && !stunned && !f.move && !f.roll && f.ground && f.lag <= 0 && c.shieldHeld) f.shielding = true;
  // 防禦（按住 S）：只能在地上、不能移動；沒有耐久值（D 系列會直接打穿）；放開後有 0.1 秒空檔
  if (f.shielding) {
    if (f.shieldStun <= 0 && c.take('roll')) {   // 防禦中連按方向 = 翻滾
      let dx = c.rollDir ? c.rollDir.x : c.mx, dz = c.rollDir ? c.rollDir.z : c.mz, l = Math.hypot(dx, dz);
      if (l < 0.3) { dx = f.x - o.x; dz = f.z - o.z; l = Math.hypot(dx, dz) || 1; }
      f.roll = { t: 0, dx: dx / l, dz: dz / l }; f.shielding = false;
    }
  } else if (wasShield && !f.roll && !f.move && f.ground) f.lag = Math.max(f.lag, 0.1);

  // ---- 彈反 ----
  f.parryOk = Math.max(0, f.parryOk - dt);
  if (stunned) c.take('parry');            // 被打中的硬直中按了不算（也不會留到硬直結束才生效）
  if (f.parry) { f.parry.t += dt; if (f.parry.t >= PARRY_WIN + PARRY_MISS) f.parry = null; }
  else if (active && !stunned && !f.move && !f.roll && !f.dodge && f.lag <= 0 && !f.shielding && c.take('parry')) {
    f.parry = { t: 0, uid: ++S.moveSeq }; f.parryUid = f.parry.uid;
    puff(f.x, f.y + 1.15 * CS, f.z, { color: 0xbfe3ff, size: 0.5, life: 0.2, grow: 2.2 });   // 按下的瞬間：身前一圈淡藍色的光，讓人看得出「現在在彈」
  }

  // ---- 可自由行動時：移動與出招 ----
  const free = active && !stunned && !f.move && !f.roll && !f.dodge && f.lag <= 0 && !f.shielding && !f.parry;
  if (free) {
    ix = c.mx; iz = c.mz;
    if (f.ground) {
      if (c.take('grab')) startMove(f, 'grab');
      else if (c.take('strong')) startMove(f, 'strong');
      else if (c.take('lunge')) {        // 突進：面向指定方向衝出去
        if (c.lungeDir) f.yaw = Math.atan2(c.lungeDir.x, c.lungeDir.z);
        startMove(f, 'dash');
      }
      else if (c.take('atk')) startMove(f, 'jab1');
      else if (c.take('taunt')) startMove(f, 'taunt');
      else if (c.take('jump')) { f.vy = P.jumpPower; f.ground = false; f.y = 0.001; }
      else if (c.take('roll')) {         // 翻滾閃避：往連按的方向（或正在按的方向）；都沒有就往面朝的方向
        let dx = c.rollDir ? c.rollDir.x : c.mx, dz = c.rollDir ? c.rollDir.z : c.mz, l = Math.hypot(dx, dz);
        if (l < 0.3) { dx = Math.sin(f.yaw); dz = Math.cos(f.yaw); l = 1; }
        f.roll = { t: 0, dx: dx / l, dz: dz / l };
        ix = iz = 0;
      }
    } else if (!f.helpless) {
      if (c.take('strong')) startMove(f, 'slam');
      else if (c.take('atk')) startMove(f, 'air');
      else if (c.take('jump')) {         // 空中再按一次跳躍鍵 = 上升技（落地或抓邊後才能再用）
        if (!f.specUsed) { startMove(f, 'upSpec'); puff(f.x, f.y, f.z, { size: 0.3, life: 0.25, grow: 5, opacity: 0.5 }); }
      }
    }
  } else if (active && !stunned && !f.ground && (f.helpless || (f.move && f.move.id !== 'slam') || f.dodge)) {
    ix = c.mx; iz = c.mz;                // 空中出招時仍可左右飄移
  }
  if (f.helpless) { ix *= 0.7; iz *= 0.7; }

  if (f.move) stepMove(f, c, dt);
  if (f.dodge) { f.dodge.t += dt; if (f.dodge.t >= 0.4) f.dodge = null; }

  // ---- 面向：空閒時自動面向對手 ----
  if (!f.move && !stunned && !f.roll && o.dead <= 0 && !o.out) turnTo(f, Math.atan2(o.x - f.x, o.z - f.z), 14, dt);

  // ---- 移動積分 ----
  const px = f.x, pz = f.z, py = f.y;
  if (f.roll) {                          // 翻滾：固定路徑、中段無敵
    const r = f.roll; r.t += dt;
    const s = 14 * Math.max(0, 1 - r.t / 0.38);
    f.vx = r.dx * s; f.vz = r.dz * s;
    if (r.t > ROLL_A_FROM && c.take('strong')) r.strong = true;          // 翻滾途中就按了 A：記下來，翻完馬上接
    if (r.t >= 0.38) {
      f.roll = null; f.vx = f.vz = 0;
      // 翻滾接重擊：空檔只有 ROLL_A_LAG（其他動作維持 0.14 秒）。翻滾中或翻完的瞬間按 A 都算
      if (r.strong || c.buf.strong > 0) { f.lag = ROLL_A_LAG; c.press('strong', ROLL_A_LAG + 0.12); }
      else f.lag = 0.14;
    }
  } else if (f.ground) {
    const [skx, skz] = sinkAt(f.x, f.z);  // 角落塌陷時被往那一角拉
    const acc = P.accel * (f.heavy ? P.f1Spd : 1);   // 第一個鬥士走得慢一點
    const ax = ix * acc - P.gravity * Math.sin(tilt.z) + skx * P.collapsePull;
    const az = iz * acc + P.gravity * Math.sin(tilt.x) + skz * P.collapsePull;
    f.vx += ax * dt; f.vz += az * dt;
    const d = Math.exp(-(f.hitstun > 0 ? 2 : P.damping) * dt);
    f.vx *= d; f.vz *= d;
  } else {
    const offStage = f.hitstun <= 0 && rhombus(f.x, f.z) > 1;
    const ac = P.accel * P.airControl * (offStage ? OFF_AIR : 1);
    f.vx += ix * ac * dt; f.vz += iz * ac * dt;
    const d = Math.exp(-(f.hitstun > 0 ? 0.55 : 2.2) * dt);
    f.vx *= d; f.vz *= d;
    f.vy -= P.airG * dt;
    const slamming = f.move && f.move.id === 'slam' && f.move.phase === 'active';
    const maxFall = offStage ? OFF_FALL : MAX_FALL;
    if (f.vy < -maxFall && !slamming) f.vy = Math.min(f.vy + 40 * dt, -maxFall);   // 超過上限時平順地減速，不會突然煞住
  }
  f.x += f.vx * dt; f.z += f.vz * dt;
  if (!f.ground) f.y += f.vy * dt;

  const k2 = rhombus(f.x, f.z);
  if (f.ground) {
    if (k2 > 1) {
      // 出招、翻滾、防禦中不會自己滑出平台；一般走動或被打退則會掉下去
      if ((f.roll || f.shielding || f.move) && f.hitstun <= 0) { f.x = px; f.z = pz; f.vx = f.vz = 0; }
      else if (f.hitstun <= 0 && f.edgeHold < EDGE_HOLD && Math.hypot(...sinkAt(f.x, f.z)) < 0.05) {
        // 邊緣保護：自己走到邊緣時先停住 0.3 秒（搖晃），繼續往外才會掉下去。被打退、角落塌陷的拉力不保護
        // 只有「按著往外」才會累積保護時間；只是被斜坡推過來、沒在操作時，就一直停在邊緣
        const ol = Math.hypot(f.x, f.z) || 1;
        if (f.edgeHold === 0 || (ix * f.x + iz * f.z) / ol > 0.3) f.edgeHold += dt;
        const sc = 0.999 / k2; f.x *= sc; f.z *= sc;
        const l = Math.hypot(f.x, f.z) || 1, nx = f.x / l, nz = f.z / l, vn = f.vx * nx + f.vz * nz;
        if (vn > 0) { f.vx -= vn * nx; f.vz -= vn * nz; }
      }
      else { f.ground = false; f.y = 0; f.vy = Math.min(f.vy, 0); f.edgeHold = 0; }
    } else if (f.edgeHold > 0 && k2 > 0.985) {
      // 還貼在邊緣並持續往外推：保護時間繼續倒數（不然每次被擋住之間的空檔會讓保護拖太久）
      const l = Math.hypot(f.x, f.z) || 1;
      if ((ix * f.x + iz * f.z) / l > 0.3) f.edgeHold += dt;
    } else if (k2 < 0.94) f.edgeHold = 0;        // 離開邊緣後重新計算
  } else {
    if (f.y <= 0 && py >= 0 && k2 <= 1 && f.vy <= 0) land(f);
    else if (f.y < 0 && k2 < 1) {        // 從側面或下方撞到平台：推回邊緣外
      const s = 1.001 / k2; f.x *= s; f.z *= s;
      const l = Math.hypot(f.x, f.z) || 1, nx = f.x / l, nz = f.z / l, vn = f.vx * nx + f.vz * nz;
      if (vn < 0) { f.vx -= vn * nx; f.vz -= vn * nz; }
    }
    if (active || game.state === 'over') tryLedge(f, dt);
  }

  // 被打飛時的殘影
  if (f.hitstun > 0 && Math.hypot(f.vx, f.vy, f.vz) > 8) {
    f.trailT -= dt;
    // 擊飛軌跡（大亂鬥的做法、寫實的素材）：身後拖出一道水氣／灰塵，飛得越快越濃、越長
    if (f.trailT <= 0) { const sp = Math.hypot(f.vx, f.vy, f.vz), k = Math.min(1, (sp - 8) / 14); f.trailT = 0.025;
      puff(f.x + (Math.random() - 0.5) * 0.3, f.y + (0.8 + Math.random() * 0.6) * CS, f.z + (Math.random() - 0.5) * 0.3, { color: 0xd3d9dc, size: 0.2 + k * 0.15, life: 0.5 + k * 0.4, grow: 1.8, opacity: 0.16 + k * 0.16, vy: 0.3, drag: 1 }); }
  }

  // ---- 出界 ----
  if (outOfBounds(f.x, f.y, f.z)) ko(f);
}

export function pushApart(a, b) {               // 身體互相擠開（不交換速度）
  if (a.dead > 0 || b.dead > 0 || a.out || b.out || a.grabbedBy || b.grabbedBy || a.roll || b.roll || a.ledge || b.ledge) return;
  if (Math.abs(a.y - b.y) > 1.2) return;
  let dx = b.x - a.x, dz = b.z - a.z;
  const dist = Math.hypot(dx, dz);
  const R2 = BODY_R * (sz(a) + sz(b));
  if (dist >= R2 || dist < 1e-4) return;
  dx /= dist; dz /= dist;
  const o = (R2 - dist) / 2;
  a.x -= dx * o; a.z -= dz * o; b.x += dx * o; b.z += dz * o;
}
