// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 骨架姿勢：方塊人（和沒有模型時）的走路、出招、受擊、掛邊姿勢
import * as THREE from 'three';
import { P } from '../../game/params.js';
import { S } from '../../game/state.js';
import { syncF1 } from '../fighter1/look.js';
import { stepBib } from '../fighter1/bib.js';
import { stepTail } from '../fighter2/ponytail.js';
import { stepSkirt } from '../samurai/hakama.js';
import { stepF4Cloth } from '../fighter4/cloth.js';
import { stepRyzenTail } from '../fighter2/ryzenTail.js';
import { stepStripes } from '../fighter5/stripes.js';
import { stepStripeRing } from '../fighter5/ring.js';
import { stepRyzenCloth } from '../fighter2/ryzenCloth.js';
import { LEAN_H, isArmored, tilt } from '../../game/combat.js';
import { BODY_Y, FOOT_H, LEG } from './body.js';
import { stepFeet } from './footsteps.js';   // 2026-12-17 跑步腳步聲（只發事件）
// 從 sumo.html 傳進來的東西（bindPose(...) 一次設定）
let edgeDist, updateModel;
export function bindPose(o) { ({ edgeDist, updateModel } = o); }

// =====================================================================
// 骨架姿勢
// =====================================================================
const clampA = (v, a) => Math.max(-a, Math.min(a, v));
export function animateFighter(f, dt) {
  const rig = f.rig, t = performance.now() / 1000;
  if ((f.dead > 0 && !(f.ghost > 0)) || f.out) { f.mesh.visible = false; return; }
  f.mesh.visible = !(f.invuln > 0 && Math.floor(t * 16) % 2 === 0);   // 無敵時閃爍（點陣化中身體照樣顯示，由溶解材質從腳往上消失）
  f.mesh.position.set(f.x, f.y, f.z);
  f.mesh.rotation.y = f.yaw;
  f.mesh.rotation.order = 'YXZ'; f.mesh.rotation.x = 0;
  if (f.finHold > 0 && !(S.hitStop > 0 && f.alt && f.alt.kick && f.alt.kick.freeze)) f.finHold -= dt;   // 鬥士三：定格中收招不倒數（停在打中那一格）
  if (f.lunge > 0) {                       // 命中瞬間貼上去：以腳為支點整個人往前傾（腳不動），之後回正
    const e = t - f.lungeAt;
    if (!f.lungeRel && S.hitStop <= 0 && e > 0.07) f.lungeRel = t;
    const out = f.lungeRel ? Math.min(1, (t - f.lungeRel) / 0.28) : 0;
    const k = Math.min(1, 0.75 + e / 0.03 * 0.25) * (1 - out * out * (3 - 2 * out));
    f.mesh.rotation.x = Math.asin(Math.min(0.5, (f.leanAmt || 0) * k / LEAN_H));
    f.mesh.position.x += f.lungeX * f.lunge * k; f.mesh.position.z += f.lungeZ * f.lunge * k;
    if (out >= 1) f.lunge = 0;
  }
  if (f.hitSide && f.hitT > 0) {           // 集滿演出：每一拳都把人往後、往側邊打歪一下（只是畫面，實際位置不動）
    const l = Math.hypot(f.hitX, f.hitZ) || 1, k = f.hitT * f.hitT, dx = f.hitX / l, dz = f.hitZ / l;
    f.mesh.position.x += (dx * 0.3 + dz * f.hitSide * 0.14) * k; f.mesh.position.z += (dz * 0.3 - dx * f.hitSide * 0.14) * k;   // 往拳頭揮過去的方向歪
  }
  if (S.hitStop > 0 && f.hitT > 0.55) {      // 停格時被打的人顫動（大亂鬥的做法：越重的一擊抖得越大，打人的不抖）
    const l = Math.hypot(f.hitX, f.hitZ) || 1, w = Math.sin(t * 110) * (0.03 + Math.min(1, l / 14) * 0.06);
    f.mesh.position.x += f.hitX / l * w; f.mesh.position.z += f.hitZ / l * w;
  }

  const fs = Math.sin(f.yaw), fc = Math.cos(f.yaw);
  const local = (x, z) => [x * fc - z * fs, x * fs + z * fc];   // 平台座標 → [側向, 前方]
  const sp = Math.hypot(f.vx, f.vz);
  f.hitT = Math.max(0, f.hitT - dt * 2.5);
  f.landT = Math.max(0, f.landT - dt * 4);

  // 預設：格鬥架式
  let crouch = 0.2, spread = 0.08, spineX = 0.1, spineZ = 0, spineY = 0, neckX = 0, spinX = 0, spinY = 0;
  const swing = [0, 0], knee = [0, 0];
  const arm = [{ x: -0.75, z: 0.15, el: -1.6 }, { x: -0.55, z: 0.15, el: -1.4 }];
  const both = o => { Object.assign(arm[0], o); Object.assign(arm[1], o); };
  let speed = 16, opacity = 1;
  const m = f.move;

  if (f.grabbedBy) {                          // 被抓住：癱軟
    both({ x: 0.3, z: 0.3, el: -0.3 }); crouch = 0.1; spineX = -0.25; neckX = -0.3;
    swing[0] = 0.2; swing[1] = -0.1;
  } else if (f.ledge) {
    if (f.ledge.climb) { both({ x: -1.2, z: 0.2, el: -1.2 }); crouch = 0.7; spineX = 0.5; }
    else {                                           // 掛在邊緣：雙手高舉、身體懸空
      both({ x: -3.0, z: 0.1, el: -0.1 }); crouch = 0.05; spineX = 0.05;
      if (f.ledge.t < P.ledgeWait) {                 // 還不能上來：雙腳亂踢、掙扎
        swing[0] = Math.sin(t * 9) * 0.45; swing[1] = -swing[0]; knee[0] = knee[1] = 0.35;
      } else {                                       // 可以上來了：收腿準備
        swing[0] = swing[1] = -0.7; knee[0] = knee[1] = 1.2; both({ x: -2.8, z: 0.1, el: -0.6 });
      }
    }
  } else if (f.hitstun > 0) {
    if (!f.ground) {                                 // 被打飛：翻滾、手腳亂揮
      f.spin += dt * 11; spinX = -f.spin;
      for (let i = 0; i < 2; i++) { arm[i] = { x: -1.6 + Math.sin(t * 14 + i * 3) * 0.8, z: 1.0, el: -0.5 }; swing[i] = Math.sin(t * 12 + i * 3) * 0.6; knee[i] = 0.7; }
      crouch = 0.1; speed = 22;
    } else {                                         // 地面受擊：上半身往後甩
      const [hs, hw] = local(f.hitX, f.hitZ);
      spineX += clampA(-hw * 0.1, 0.7); spineZ += clampA(hs * 0.1, 0.6); neckX = clampA(hw * 0.06, 0.4);
      both({ x: -0.4, z: 0.7, el: -0.8 }); crouch = 0.3; speed = 26;
    }
  } else if (f.dizzy > 0) {                          // 破防暈眩：搖晃、雙手下垂
    both({ x: 0.1, z: 0.2, el: -0.2 }); crouch = 0.35; spineX = 0.35; neckX = 0.4;
    spineZ = Math.sin(t * 5) * 0.25; speed = 8;
  } else if (f.roll) {                               // 翻滾：縮成一團轉一圈
    spinX = (f.roll.t / 0.38) * Math.PI * 2;
    both({ x: -1.3, z: -0.3, el: -2.0 }); crouch = 1.0; spineX = 0.6; speed = 30;
  } else if (f.dodge) {                              // 空中閃避：縮身、半透明
    both({ x: -1.0, z: -0.3, el: -1.9 }); swing[0] = swing[1] = -0.8; knee[0] = knee[1] = 1.4;
    spinY = f.dodge.t / 0.4 * Math.PI * 2; opacity = 0.45; speed = 26;
  } else if (m) {
    speed = 30;
    const act = m.phase === 'active', pre = m.phase === 'startup' || m.phase === 'charge';
    if (m.id === 'jab1' || m.id === 'jab2') {        // 直拳：左右交替
      const i = m.id === 'jab1' ? 0 : 1;
      arm[i] = pre ? { x: -0.2, z: 0.2, el: -2.2 } : act ? { x: -1.55, z: -0.05, el: -0.05 } : { x: -1.2, z: 0, el: -0.7 };
      spineY = (i ? 1 : -1) * (pre ? 0.3 : -0.45); spineX = 0.2;
      swing[i] = -0.3; swing[1 - i] = 0.25;
    } else if (m.id === 'jab3') {                    // 第三段：前踢
      swing[0] = pre ? 0.3 : act ? -1.5 : -0.7; knee[0] = pre ? 1.2 : 0.1;
      spineX = act ? -0.25 : 0.1; both({ x: -0.5, z: 0.5, el: -1.4 });
    } else if (m.id === 'getupAtk') {                // 爬上來的掃擊
      spineX = 0.5; spineY = act ? -0.6 : 0.4; crouch = 0.45;
      arm[0] = { x: -1.4, z: act ? -0.5 : 0.9, el: -0.2 }; arm[1] = { x: -0.4, z: 0.4, el: -1.2 };
    } else if (m.id === 'dash') {                    // 衝刺攻擊：肩撞
      spineX = 0.75; spineY = 0.5; crouch = 0.35;
      arm[0] = { x: -1.2, z: -0.5, el: -1.9 }; arm[1] = { x: 0.6, z: 0.3, el: -0.6 };
      swing[0] = -0.8; knee[0] = 0.3; swing[1] = 0.6;
    } else if (m.id === 'strong') {
      if (pre) {                                     // 蓄力：雙手後拉、身體下沉並顫抖
        const j = m.phase === 'charge' ? Math.sin(t * 60) * 0.04 * (1 + m.charge) : 0;
        both({ x: 0.5 + j, z: 0.25, el: -2.0 }); crouch = 0.5 + m.charge * 0.15; spineX = -0.2 + j; spread = 0.2;
      } else {                                       // 出手：雙掌前推
        both({ x: -1.55, z: -0.1, el: -0.05 }); spineX = act ? 0.65 : 0.4; crouch = 0.3;
        swing[0] = -0.8; knee[0] = 0.3; swing[1] = 0.6;
      }
    } else if (m.id === 'air') {                     // 空中迴旋踢
      spinY = act ? m.pt / m.def.active * Math.PI * 2 : 0;
      swing[0] = -1.3; knee[0] = 0.1; swing[1] = 0.7; knee[1] = 0.9;
      both({ x: -0.3, z: 1.3, el: -0.3 });
    } else if (m.id === 'slam') {
      if (pre) { both({ x: -2.6, z: 0.3, el: -0.6 }); swing[0] = swing[1] = -1.0; knee[0] = knee[1] = 1.6; }
      else if (act) { both({ x: -2.9, z: 0.25, el: -0.1 }); crouch = 0; spineX = -0.05; }        // 雙腳併攏下墜
      else { both({ x: -0.9, z: 0.4, el: -0.3 }); crouch = 0.85; spineX = 0.5; spread = 0.25; }   // 落地重蹲
    } else if (m.id === 'upSpec') {                  // 上升技：單手上勾、旋轉上升
      arm[0] = { x: -3.0, z: 0.05, el: -0.05 }; arm[1] = { x: 0.3, z: 0.3, el: -0.8 };
      swing[0] = 0.2; swing[1] = -0.5; knee[1] = 0.9; crouch = 0;
      spinY = act ? m.pt / m.def.active * Math.PI * 4 : 0;
    } else if (m.id === 'grab') {                    // 抓取：雙手往前撲
      both(pre ? { x: -1.0, z: 0.7, el: -0.6 } : { x: -1.45, z: act ? 0.1 : 0.4, el: -0.3 });
      spineX = 0.45; swing[0] = -0.5; swing[1] = 0.3;
    } else if (m.id === 'hold') {
      both({ x: -1.35, z: 0.05, el: -0.5 }); spineX = 0.2; crouch = 0.3; spread = 0.18;
    } else if (m.id === 'throwRec') {
      both({ x: -1.7, z: 0.2, el: -0.1 }); spineX = 0.55; swing[0] = -0.7; swing[1] = 0.5;
    }
  } else if (f.shielding || f.parry) {               // 防禦／彈反：蹲低、雙臂交叉
    both({ x: -1.2, z: -0.4, el: -1.6 }); crouch = 0.55; spread = 0.26; spineX = 0.25; neckX = 0.15; speed = 24;
  } else if (!f.ground) {
    if (f.helpless) { both({ x: -0.3, z: 0.6, el: -0.4 }); swing[0] = -0.2; swing[1] = 0.2; knee[0] = knee[1] = 0.5; spineX = -0.1; }
    else {
      const rising = f.vy > 0;                       // 上升收腿、下降伸腳
      swing[0] = rising ? -1.0 : -0.3; swing[1] = rising ? -0.5 : 0.1;
      knee[0] = rising ? 1.5 : 0.5; knee[1] = rising ? 1.1 : 0.4;
      both({ x: rising ? -1.9 : -1.1, z: 0.5, el: -0.6 }); crouch = 0; spineX = 0.12;
    }
  } else {
    // 走動：依實際移動方向擺腿（面向對手時可能是後退或橫移）
    const [vs, vw] = local(f.vx, f.vz);
    const amp = Math.min(1, sp / 6);
    f.walk += sp * dt * 2.2 * (vw < -0.5 ? -1 : 1);
    swing[0] = Math.sin(f.walk) * 0.65 * amp; swing[1] = -swing[0];
    knee[0] = Math.max(0, -Math.cos(f.walk)) * 0.9 * amp;
    knee[1] = Math.max(0, Math.cos(f.walk)) * 0.9 * amp;
    arm[0].x += swing[1] * 0.4; arm[1].x += swing[0] * 0.4;
    spineX += clampA(vw * 0.03, 0.3); spineZ -= clampA(vs * 0.04, 0.3);
    spineX += Math.sin(t * 2.2 + f.x) * 0.02;
    if (f.lag > 0) crouch += 0.2;
    // 靠近邊緣且沒在移動：揮手平衡
    const ed = edgeDist(f.x, f.z);
    if (f.edgeHold > 0 || (ed < 0.6 && sp < 2)) {
      const w = f.edgeHold > 0 ? 1 : (0.6 - ed) / 0.6;
      if (f.edgeHold > 0) { spineX -= 0.35; crouch += 0.15; }      // 邊緣保護中：身體後仰、搖晃
      for (let i = 0; i < 2; i++) { arm[i].x = -1.3 + Math.sin(t * 16 + i * Math.PI) * 1.3 * w; arm[i].z = 0.4 + 0.8 * w; arm[i].el = -0.4; }
    }
  }

  if (f.ground && !f.roll) {
    // 平台傾斜時往高處傾；落地時屈膝緩衝
    const [us, uw] = local(Math.sin(tilt.z), -Math.sin(tilt.x));
    spineX += uw * 1.2; spineZ -= us * 1.2;
    crouch += f.landT * 0.45;
  }
  if (!(f.hitstun > 0 && !f.ground)) f.spin = 0;

  // ---- 套用 ----
  const k = 1 - Math.exp(-dt * speed);
  const to = (obj, prop, v) => { obj[prop] += (v - obj[prop]) * k; };
  let hipY = 0;
  rig.legs.forEach((l, i) => {
    to(l.thigh.rotation, 'x', -crouch + swing[i]);
    to(l.thigh.rotation, 'z', l.s * spread);
    to(l.shin.rotation, 'x', 2 * crouch + knee[i]);
    l.foot.rotation.x = -(l.thigh.rotation.x + l.shin.rotation.x);
    const a1 = l.thigh.rotation.x, a2 = a1 + l.shin.rotation.x;
    hipY = Math.max(hipY, LEG * Math.cos(a1) * Math.cos(l.thigh.rotation.z) + LEG * Math.cos(a2));
  });
  rig.hips.position.y = FOOT_H + hipY - BODY_Y;
  rig.body.rotation.x = spinX; rig.body.rotation.y = spinY;
  to(rig.spine.rotation, 'x', clampA(spineX, 1.1));
  to(rig.spine.rotation, 'z', clampA(spineZ, 0.8));
  to(rig.spine.rotation, 'y', spineY);
  to(rig.neck.rotation, 'x', clampA(neckX - spineX * 0.4, 0.8));
  rig.arms.forEach((a, i) => {
    to(a.shoulder.rotation, 'x', arm[i].x);
    to(a.shoulder.rotation, 'z', a.s * arm[i].z);
    to(a.elbow.rotation, 'x', arm[i].el);
  });
  // 蓄力過半（可以硬吃 D）時身體發出金光
  const flash = f.flashAt ? Math.max(0, 1 - (t - f.flashAt) / 0.13) : 0;          // 被打中的瞬間全身閃白
  const glow = flash > 0 ? flash * 0.3 : isArmored(f) ? 0.35 + 0.15 * Math.sin(t * 30) : 0;
  if (glow !== f.glow) { f.glow = glow; for (const mt of f.mats) { mt.emissive.setHex(flash > 0 ? 0xffffff : 0xffb040); mt.emissiveIntensity = glow; } }
  rig.bubble.visible = f.shielding;
  if (f.shielding) rig.bubble.material.opacity = f.shieldStun > 0 ? 0.35 : 0.16;
  if (f.shielding) rig.bubble.scale.setScalar(0.6 + 0.5 * Math.max(0, f.shield) / 100);
  if (f.model) { updateModel(f, dt, spinX, spinY); stepFeet(f, dt); }
  if (f.bib) stepBib(f, S.hitStop > 0 ? dt * 0.05 : dt);
  if (f.skirt) stepSkirt(f, S.hitStop > 0 ? dt * 0.05 : dt);
  if (f.f4cloth) stepF4Cloth(f, S.hitStop > 0 ? dt * 0.05 : dt);
  if (f.tail) stepTail(f, S.hitStop > 0 ? dt * 0.05 : dt);
  if (f.rtail) stepRyzenTail(f, S.hitStop > 0 ? dt * 0.05 : dt);
  if (f.stripe) stepStripes(f, S.hitStop > 0 ? dt * 0.05 : dt);
  if (f.sring) stepStripeRing(f, S.hitStop > 0 ? dt * 0.05 : dt);   // 角色五背後的圓環：跟上背、輕飄、跟藍紋一起亮   // 角色五：藍紋出手發光（fighters/fighter5/stripes.js）
  if (f.rcloth) stepRyzenCloth(f, S.hitStop > 0 ? dt * 0.05 : dt);
  if (f.f1sh) syncF1(f);   // 圍兜下襬晃動（停格時一起停）
  if (f.opacity !== opacity) {           // 空中閃避時半透明
    f.opacity = opacity;
    rig.body.traverse(o => { if (o.isMesh) { o.material.transparent = opacity < 1; o.material.opacity = opacity; } });
  }
}
