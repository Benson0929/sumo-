// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 扛擂台的人：一群人撐著平台，跟著平台傾斜蹲低、吃力、被震到；道服角色版
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LEG, FOOT_H, UPPER_ARM, FORE_ARM } from '../fighters/_common/body.js';
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { P, BEAR_K, UNDER, sz, CHAR_SCALE as CS } from "../game/params.js";
import { S } from "../game/state.js";
import { puff } from "../fx/particles.js";
import { debrisAtCorner } from '../fx/debris.js';
import { emit } from '../game/events.js';   // 2026-12-16 角落塌陷發事件（audio/sfx.js 播神像塌陷聲）
// 從 sumo.html 傳進來的東西（bindBearers(...) 一次設定）
let FLOOR, STAGE, camera, fighters, fill, fromUV, game, platform, scene, tilt, toU, toV;
export function bindBearers(o) { ({ FLOOR = FLOOR, STAGE = STAGE, camera = camera, fighters = fighters, fill = fill, fromUV = fromUV, game = game, platform = platform, scene = scene, tilt = tilt, toU = toU, toV = toV } = o); }

// =====================================================================
// =====================================================================
// 扛平台的人
//   他們是畫面效果，不參與平台的物理；只有「角落塌陷」會反映在他們身上。
// =====================================================================
const BEAR_S = 1.25;                       // 扛的人比選手高大一些
export const bearers = [];
export const giBear = { ready: false, src: null, rest: null };
// 載入進度：角色動作、扛平台的人、榻榻米都好了才開始比賽（第一次在網路上開啟要下載約 15 MB）
export const loadDone = { rig: false, bear: false, mat: false, shown: false, t0: performance.now() };   // 道服版扛人模型（見下方）
const bearGroup = new THREE.Group();
const bearGeo = {
  thigh: new THREE.CapsuleGeometry(0.12, LEG - 0.24, 4, 8),
  shin: new THREE.CapsuleGeometry(0.1, LEG - 0.2, 4, 8),
  upper: new THREE.CapsuleGeometry(0.075, UPPER_ARM - 0.15, 4, 8),
  fore: new THREE.CapsuleGeometry(0.065, FORE_ARM - 0.13, 4, 8),
  torso: new THREE.CapsuleGeometry(0.22, 0.24, 4, 10),
  head: new THREE.SphereGeometry(0.12, 12, 8),
  hair: new THREE.SphereGeometry(0.13, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5),
  hand: new THREE.SphereGeometry(0.06, 8, 6),
  foot: new THREE.BoxGeometry(0.12, 0.08, 0.26),
  cloth: new THREE.BoxGeometry(0.4, 0.24, 0.27),
};
const BEAR_SKINS = [0xc99a78, 0xb5865f, 0xa8795a, 0xd4a585, 0x8d5f42, 0x9c6b4c];
const BEAR_HAIR = [0x161616, 0x2a1d14, 0x161616, 0xd2691e, 0x3fa7d6, 0xe0c070, 0x161616];
const clothMat = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.9 });
const hairMats = BEAR_HAIR.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));

// 效能：扛平台的人不再一個零件一個物件（32 人 × 16 件 = 512 次繪製），
// 改成每種零件一個 InstancedMesh（共 10 次繪製）。骨架仍然用看不見的 Object3D 組成、照常擺姿勢，
// 每格把每個零件的位置複製到對應的 instance。
let bearSlots = [];                        // { obj, kind, b }
function bearSlot(parent, kind, b) {
  const o = new THREE.Object3D();
  parent.add(o);
  bearSlots.push({ obj: o, kind, b });
  return o;
}
function bearLimb(parent, kind, len, b) {
  const pivot = new THREE.Group();
  parent.add(pivot);
  const m = bearSlot(pivot, kind, b);
  m.position.y = -len / 2;
  return pivot;
}
function makeBearer() {
  const b = { skinColor: new THREE.Color(BEAR_SKINS[Math.floor(Math.random() * BEAR_SKINS.length)]),
    hairColor: new THREE.Color(BEAR_HAIR[Math.floor(Math.random() * BEAR_HAIR.length)]), glow: 0 };
  const skin = 'skin';
  const root = new THREE.Group();
  const hips = new THREE.Group();
  root.add(hips);
  bearSlot(hips, 'cloth', b);                                    // 兜襠布
  const legs = [-1, 1].map(s => {
    const thigh = bearLimb(hips, 'thigh', LEG, b);
    thigh.position.set(s * 0.12, -0.04, 0);
    const shin = bearLimb(thigh, 'shin', LEG, b);
    shin.position.y = -LEG;
    const foot = new THREE.Group();
    foot.position.y = -LEG;
    shin.add(foot);
    const sole = bearSlot(foot, 'foot', b);
    sole.position.set(0, -0.03, 0.06);
    return { s, thigh, shin, foot };
  });
  const spine = new THREE.Group();
  spine.position.y = 0.06;
  hips.add(spine);
  const torso = bearSlot(spine, 'torso', b);
  torso.position.y = 0.26; torso.scale.set(1.15, 1, 0.85);
  const neck = new THREE.Group();
  neck.position.y = 0.52;
  spine.add(neck);
  const head = bearSlot(neck, 'head', b);
  head.position.y = 0.14;
  const hair = bearSlot(neck, 'hair', b);
  hair.position.y = 0.16;
  const arms = [-1, 1].map(s => {
    const shoulder = bearLimb(spine, 'upper', UPPER_ARM, b);
    shoulder.position.set(s * 0.27, 0.44, 0);
    const elbow = bearLimb(shoulder, 'fore', FORE_ARM, b);
    elbow.position.y = -UPPER_ARM;
    const hand = bearSlot(elbow, 'hand', b);
    hand.position.y = -FORE_ARM;
    return { s, shoulder, elbow };
  });
  const sc = BEAR_S * (0.95 + Math.random() * 0.1);
  root.scale.setScalar(sc);
  bearGroup.add(root);
  return Object.assign(b, { root, sc, rig: { hips, spine, neck, legs, arms },
    x: 0, z: 0, yaw: 0, give: 0.12, load: 0, phase: Math.random() * 10 });   // give / load：目前的蹲低與手肘彎曲（平滑用）
}

// 沿菱形四條邊排一圈人，面向外側
const bearSkinMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 });
const bearHairMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
let bearInst = {};                          // kind → { mesh, slots }
function buildBearerInstances() {
  bearGroup.updateMatrixWorld(true);
  for (const k in bearInst) { scene.remove(bearInst[k].mesh); bearInst[k].mesh.dispose(); }
  bearInst = {};
  for (const sl of bearSlots) (bearInst[sl.kind] ||= { slots: [] }).slots.push(sl);
  for (const k in bearInst) {
    const I = bearInst[k], mat = k === 'cloth' ? clothMat : k === 'hair' ? bearHairMat : bearSkinMat;
    I.mesh = new THREE.InstancedMesh(bearGeo[k], mat, I.slots.length);
    I.mesh.frustumCulled = false;            // instance 分散在整個平台四周，不用整體的包圍盒判斷
    if (k !== 'cloth') I.slots.forEach((sl, i) => I.mesh.setColorAt(i, k === 'hair' ? sl.b.hairColor : sl.b.skinColor));
    scene.add(I.mesh);
  }
}
// 測試用（dev/statues.js）：整群扛擂台的人藏起來／顯示
export function setBearersVisible(on) { bearersHidden = !on; bearGroup.visible = on; giGroup.visible = on; for (const k in bearInst) bearInst[k].mesh.visible = on; }
const _glowC = new THREE.Color(0xff3010), _tmpC = new THREE.Color();
function updateBearerInstances() {
  for (let bi = bearTick; bi < bearers.length; bi += 2) bearers[bi].root.updateMatrixWorld(true);   // 只更新這一格動過的人
  for (const k in bearInst) {
    const I = bearInst[k], skin = k !== 'cloth' && k !== 'hair';
    I.slots.forEach((sl, i) => {
      I.mesh.setMatrixAt(i, sl.obj.matrixWorld);
      if (skin) I.mesh.setColorAt(i, _tmpC.copy(sl.b.skinColor).lerp(_glowC, Math.min(0.75, sl.b.glow * 1.3)));   // 越吃力越紅
    });
    I.mesh.instanceMatrix.needsUpdate = true;
    if (skin && I.mesh.instanceColor) I.mesh.instanceColor.needsUpdate = true;
  }
}
export function buildBearers() {
  for (const b of bearers) bearGroup.remove(b.root);
  bearers.length = 0; bearSlots = [];
  const C = [[P.platW, 0], [0, -P.platD], [-P.platW, 0], [0, P.platD]];   // 菱形四個角（u, v）
  let avgLen = 0; for (let e = 0; e < 4; e++) avgLen += Math.hypot(C[(e + 1) % 4][0] - C[e][0], C[(e + 1) % 4][1] - C[e][1]) / 4;   // 平均邊長
  for (let e = 0; e < 4; e++) {
    const [ua, va] = C[e], [ub, vb] = C[(e + 1) % 4];
    const mu = (ua + ub) / 2, mv = (va + vb) / 2;
    let nu = Math.sign(mu) / P.platW, nv = Math.sign(mv) / P.platD;   // 邊的往外方向
    const nl = Math.hypot(nu, nv); nu /= nl; nv /= nl;
    const [nx, nz] = fromUV(nu, nv);
    const n = Math.max(2, Math.round(P.bearPerEdge * Math.hypot(ub - ua, vb - va) / avgLen));   // 長邊人多、短邊人少
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const [x0, z0] = fromUV(ua + (ub - ua) * t, va + (vb - va) * t), x = x0 * BEAR_K(), z = z0 * BEAR_K();   // 站在內收後的斜面底下
      const b = makeBearer();
      b.x = x - nx * 0.05; b.z = z - nz * 0.05;
      b.u = toU(b.x, b.z); b.v = toV(b.x, b.z);
      b.yaw = Math.atan2(nx, nz) + (Math.random() - 0.5) * 0.3;
      b.nx = nx; b.nz = nz;
      bearers.push(b);
    }
  }
  buildBearerInstances();
  placeCorners();
  if (giBear.ready) attachGiBearers();
}
// ---- 四個角的壓力與塌陷 ----
//   重擊、下墜重擊、被打飛摔落在角落附近會累積壓力；一陣子沒被攻擊會慢慢消退。
//   壓力滿了那一角的人跪倒，平台往那一角大幅傾斜 collapseTime 秒，之後被頂回來，並有保護時間。
const CORNER_R = 7;                         // 影響範圍（離角的距離）
export const corners = [0, 1, 2, 3].map(i => ({ i, x: 0, z: 0, dx: 0, dz: 0, p: 0, quiet: 0, down: 0, guard: 0 }));
function placeCorners() {
  const C = [[P.platW, 0], [0, -P.platD], [-P.platW, 0], [0, P.platD]];   // 右、遠、左、近
  corners.forEach((c, i) => {
    [c.x, c.z] = fromUV(C[i][0], C[i][1]);
    const l = Math.hypot(c.x, c.z) || 1; c.dx = c.x / l; c.dz = c.z / l;
  });
}
export function resetBearers() {
  placeCorners();
  for (const c of corners) Object.assign(c, { p: 0, quiet: 0, down: 0, guard: 0 });
}
export const cornerW = (c, x, z) => Math.max(0, 1 - Math.hypot(c.x - x, c.z - z) / CORNER_R);
export function hurtBearers(x, z, amt) {
  if (!(amt > 0) || game.state !== 'play') return;
  for (const c of corners) {
    const w = cornerW(c, x, z);
    if (w <= 0 || c.down > 0 || c.guard > 0) continue;
    c.p += amt * P.cornerHit * w;
    c.quiet = 0;
    if (c.p >= 100) collapse(c);
    else debrisAtCorner(c, 2 + Math.round(4 * w * Math.min(1, c.p / 100 + 0.3)), 2.5 + 3 * w, 0.6);   // 底座快撐不住了：掉幾塊碎屑（壓力越高掉越多）
  }
}
function collapse(c) {
  emit('collapse', { c });                        // 2026-12-16 音效：神像塌陷跪下
  STAGE.flash = P.colFlash;                       // 光板閃一下冷白光
  c.p = 100; c.down = P.collapseTime;
  // 瞬間往那一角倒：直接給平台一個很大的角速度
  tilt.vz += -c.dx * P.collapseAngle * 14;
  tilt.vx +=  c.dz * P.collapseAngle * 14;
  tilt.vy -= 3;
  S.shake = Math.max(S.shake, 0.6); S.hitStop = Math.max(S.hitStop, 0.06);
  debrisAtCorner(c, 22, 6, 1);                    // 塌下去那一下：底座碎屑掉最多（fx/debris.js）
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2;
    puff(c.x * 0.92, -0.2, c.z * 0.92, { color: 0xb8aea0, size: 0.35, life: 0.8, grow: 2.5, opacity: 0.45,
      vx: Math.cos(a) * 3, vy: 1 + Math.random() * 2, vz: Math.sin(a) * 3 });
  }
}
function recover(c) {
  c.p = 0; c.down = 0; c.guard = P.protectTime;
  for (const b of bearers) { const w = cornerW(c, b.x, b.z); if (w > 0) b.joltV = (b.joltV || 0) - 2.2 * w; }   // 一起往上頂
  // 一起把平台頂回來：站在那一角附近的人被彈起來、往中間推
  for (const f of fighters) {
    const w = cornerW(c, f.x, f.z);
    if (w > 0 && f.ground && f.dead <= 0 && !f.out) {
      f.ground = false; f.y = 0.02; f.vy = 4 + 6 * w;
      f.vx -= c.dx * 4 * w; f.vz -= c.dz * 4 * w;
    }
  }
  tilt.vz += c.dx * P.collapseAngle * 8;
  tilt.vx -= c.dz * P.collapseAngle * 8;
  S.shake = Math.max(S.shake, 0.35);
}
export function stepBearers(dt) {
  for (const c of corners) {
    if (c.down > 0) { c.down -= dt; if (c.down <= 0) recover(c); continue; }
    c.guard = Math.max(0, c.guard - dt);
    c.quiet += dt;
    if (c.quiet > 1.5) c.p = Math.max(0, c.p - 12 * dt);       // 一陣子沒被攻擊，壓力慢慢消退
  }
}
// 塌陷中的角對平台傾斜的貢獻（加在選手重量造成的傾斜上）
export function collapseTilt() {
  let tz = 0, tx = 0, ty = 0;
  for (const c of corners) if (c.down > 0) {
    tz += -c.dx * P.collapseAngle; tx += c.dz * P.collapseAngle; ty -= 0.5;
  }
  return { tz, tx, ty };
}
// 塌陷中的角：附近的人被往角落拉（回傳平台座標的向量）
export function sinkAt(x, z) {
  let sx = 0, sz = 0;
  for (const c of corners) if (c.down > 0) {
    const w = cornerW(c, x, z) * 0.6 + 0.4 * Math.max(0, 1 - Math.hypot(c.x - x, c.z - z) / (CORNER_R * 2));
    sx += c.dx * w; sz += c.dz * w;
  }
  return [sx, sz];
}
// 每個扛的人屬於最近的那個角，用來決定他的表演（發抖、發紅、跪倒）
export function bearerCorner(b) {
  let best = null, bw = 0;
  for (const c of corners) { const w = Math.max(0, 1 - Math.hypot(c.x - b.x, c.z - b.z) / (CORNER_R + 1)); if (w > bw) { bw = w; best = c; } }
  return [best, bw];
}

// 扛的人只是畫面：手永遠貼著平台底面，身體跟著平台上下（背景全黑，看不出地面高低）
const _bp = new THREE.Vector3();
let bearTick = 0;
let bearersHidden = false;
export function animateBearers(dt) {
  // 效能（2026-12-07）：擂台底下換成神像時，扛擂台的人整群藏起來了 → 不再每格計算他們的骨架動作（畫面上看不到）
  if (bearersHidden) { platform.updateMatrixWorld(); return; }
  if (giBear.ready) { animateGiBearers(dt); return; }
  const t = performance.now() / 1000;
  platform.updateMatrixWorld();
  bearTick ^= 1;
  dt *= 2;                                   // 效能：每格只更新一半的人（每人每兩格一次），平滑速度補回來
  for (let bi = bearTick; bi < bearers.length; bi += 2) {
    const b = bearers[bi];
    const r = b.rig;
    const [c, cw] = bearerCorner(b);
    const down = c && c.down > 0 && cw > 0.25;
    const stress = c ? Math.min(1, (c.down > 0 ? 1 : c.p / 100) * cw * 1.4) : 0;
    const shakeA = (down ? 0.03 : stress * 0.08) * Math.sin(t * 40 + b.phase);
    // 目標姿勢：平常微蹲撐住；壓力越大蹲越低；塌陷時跪倒、彎腰、手肘彎到底
    const crouchT = down ? 1.25 : 0.12 + stress * 0.45;
    const elbowT = down ? 2.2 : stress * 0.5;
    const k = 1 - Math.exp(-dt * (down ? 14 : 6));
    b.give += (crouchT - b.give) * k;
    b.load += (elbowT - b.load) * k;
    const crouch = b.give, elbow = b.load;
    const hipY = FOOT_H + 2 * LEG * Math.cos(crouch);
    const lean = down ? 0.55 : 0.05;
    const armUp = 0.06 + 0.44 * Math.cos(lean) + UPPER_ARM + FORE_ARM * Math.cos(elbow);
    platform.localToWorld(_bp.set(b.x, -UNDER(), b.z));
    b.root.position.set(_bp.x, _bp.y - (hipY + armUp) * b.sc, _bp.z);
    b.root.rotation.y = b.yaw;
    r.legs.forEach(l => {
      l.thigh.rotation.x = -crouch + (down ? l.s * 0.3 : 0);
      l.thigh.rotation.z = l.s * (0.18 + stress * 0.15);
      l.shin.rotation.x = 2 * crouch;
      l.foot.rotation.x = -(l.thigh.rotation.x + l.shin.rotation.x);
    });
    r.hips.position.y = hipY;
    r.spine.rotation.x = lean + shakeA;
    r.spine.rotation.z = shakeA * 0.6;
    r.neck.rotation.x = down ? 0.6 : -0.45 * stress - 0.05;        // 吃力時仰頭、塌陷時低頭
    r.arms.forEach(a => {
      a.shoulder.rotation.x = -Math.PI + 0.12 + shakeA - lean;
      a.shoulder.rotation.z = a.s * (-0.12 + elbow * 0.25);
      a.elbow.rotation.x = -elbow;
    });
    // 壓力越大身體越紅、閃得越快，讓雙方都看得出哪一角快撐不住
    b.glow = down ? 0.3 : stress * stress * 0.55 * (0.65 + 0.35 * Math.sin(t * (6 + stress * 14) + b.phase));
  }
  updateBearerInstances();
}

// =====================================================================
// 扛平台的人（道服角色版）
//   模型：assets/gi_bearer.glb（道服角色的減面版：3600 面、22 根骨頭，給 32 個人用）
//   動作不是預先做好的動畫，而是每格用「反向運動學（IK）」算出來：
//     手 → 永遠貼在平台底面；腳 → 永遠踩在地上（地面高度固定）
//     平台往這邊壓下來 → 自動蹲低、手肘彎；平台抬高 → 站直、手臂伸長
//   再加上：呼吸、重心左右換腳、東張西望、吃力發抖、被震到膝蓋一軟、角落塌陷時跪倒、恢復時一起往上頂、
//   有人掛在旁邊的邊緣時抬頭看他
// =====================================================================
const giGroup = new THREE.Group();
const GI_BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand',
  'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase',
  'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'];
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _v5 = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);
function giFindBones(root) {
  const map = {};
  root.traverse(o => { if (!o.isBone) return; const n = o.name.replace(/^mixamorig[:_]?/, ''); if (GI_BONES.includes(n) && !map[n]) map[n] = o; });
  return map;
}
// 把骨頭在世界座標下繞 axis 轉 angle
function rotBoneWorld(bone, axis, angle) {
  bone.getWorldQuaternion(_q1);
  _q2.setFromAxisAngle(axis, angle).multiply(_q1);
  bone.parent.getWorldQuaternion(_q3).invert();
  bone.quaternion.copy(_q3.multiply(_q2));
  bone.updateMatrixWorld(true);
}
// 讓骨頭（從自己指向 childPos 的方向）轉去指向 target
function aimBone(bone, childPos, target) {
  bone.getWorldPosition(_v1);
  _v2.subVectors(childPos, _v1).normalize();
  _v3.subVectors(target, _v1).normalize();
  if (_v2.dot(_v3) > 0.99999) return;
  _q2.setFromUnitVectors(_v2, _v3);
  bone.getWorldQuaternion(_q1);
  _q2.multiply(_q1);
  bone.parent.getWorldQuaternion(_q3).invert();
  bone.quaternion.copy(_q3.multiply(_q2));
  bone.updateMatrixWorld(true);
}
// 兩節 IK（上臂＋前臂、大腿＋小腿）：末端到 target，中間關節往 pole 方向彎
const _A = new THREE.Vector3(), _B = new THREE.Vector3(), _C = new THREE.Vector3(), _E = new THREE.Vector3(), _T = new THREE.Vector3(), _D = new THREE.Vector3(), _P = new THREE.Vector3();
function ik2(a, b, c, target, pole, l1, l2) {
  a.getWorldPosition(_A);
  _D.subVectors(target, _A);
  const dist = Math.min(Math.max(_D.length(), 0.05), (l1 + l2) * 0.999);
  _D.normalize();
  const cosA = Math.min(1, Math.max(-1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)));
  const sinA = Math.sqrt(1 - cosA * cosA);
  _P.copy(pole).addScaledVector(_D, -pole.dot(_D)).normalize();
  _E.copy(_A).addScaledVector(_D, l1 * cosA).addScaledVector(_P, l1 * sinA);
  b.getWorldPosition(_B);
  aimBone(a, _B, _E);
  _T.copy(_A).addScaledVector(_D, dist);
  c.getWorldPosition(_C);
  aimBone(b, _C, _T);
}
async function loadGiBearers() {
  try {
    const gltf = await new GLTFLoader().loadAsync('assets/gi_bearer.glb');
    const src = gltf.scene;
    src.updateMatrixWorld(true);
    const B = giFindBones(src);
    if (Object.keys(B).length < GI_BONES.length) throw new Error('骨頭不齊：' + Object.keys(B).length);
    const box = new THREE.Box3().setFromObject(src);
    const w = n => B[n].getWorldPosition(new THREE.Vector3());
    // 面向：腳尖在腳跟前面的方向
    const facing = Math.sign(w('LeftToeBase').z - w('LeftFoot').z) || 1;
    const R = {
      height: box.max.y - box.min.y, minY: box.min.y, facing,
      quat: {}, hipsPos: B.Hips.position.clone(),
      upper: w('LeftArm').distanceTo(w('LeftForeArm')), fore: w('LeftForeArm').distanceTo(w('LeftHand')),
      thigh: w('LeftUpLeg').distanceTo(w('LeftLeg')), shin: w('LeftLeg').distanceTo(w('LeftFoot')),
      shoulderY: w('LeftArm').y - box.min.y, shoulderX: Math.abs(w('LeftArm').x), hipY: w('Hips').y - box.min.y,
      foot: { L: w('LeftFoot'), R: w('RightFoot') },
    };
    for (const n of GI_BONES) R.quat[n] = B[n].quaternion.clone();
    // 手掌的方向（T 字站姿手心朝下）、手指的方向（前臂 → 手）：記在手的區域座標
    R.palm = {}; R.finger = {};
    for (const s of ['Left', 'Right']) {
      const hq = B[s + 'Hand'].getWorldQuaternion(new THREE.Quaternion()).invert();
      R.palm[s] = new THREE.Vector3(0, -1, 0).applyQuaternion(hq);
      R.finger[s] = w(s + 'Hand').sub(w(s + 'ForeArm')).normalize().applyQuaternion(hq);
      R.footQ = R.footQ || {}; R.footQ[s] = B[s + 'Foot'].getWorldQuaternion(new THREE.Quaternion());
    }
    src.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false; } });
    giBear.src = src; giBear.rest = R; giBear.ready = true;
    attachGiBearers();
  } catch (err) { console.warn('道服扛人模型載入失敗，沿用方塊人：', err); }
  loadDone.bear = true;
}
function attachGiBearers() {
  for (const o of [...giGroup.children]) giGroup.remove(o);
  const R = giBear.rest;
  for (const b of bearers) {
    const root = new THREE.Group();
    const model = SkeletonUtils.clone(giBear.src);
    const H = 1.85 * BEAR_S * (0.94 + Math.random() * 0.12);    // 比選手高大，每個人身高略有不同
    const s = H / R.height;
    model.scale.setScalar(s);
    model.position.y = -R.minY * s;
    if (R.facing < 0) model.rotation.y = Math.PI;
    root.add(model);
    let mat = null;
    model.traverse(o => {
      if (!o.isMesh) return;
      mat = o.material = o.material.clone();
      const tone = 0.86 + Math.random() * 0.14;                  // 道服白色有一點新舊差異
      mat.color.setRGB(tone, tone, tone * 0.98);
      mat.roughness = 0.85; mat.metalness = 0;
    });
    giGroup.add(root);
    b.gi = { root, model, bones: giFindBones(model), mat, s,
      phase: (1 - P.bearSync) * Math.random() * 100, sway: 0.8 + (1 - P.bearSync) * (Math.random() - 0.5) * 0.6, look: 0, lookV: 0 };   // 整齊度越高，所有人呼吸、換腳、東張西望的節奏越一致
    b.jolt = 0; b.joltV = 0; b.drop = 0.1;
  }
  for (const k in bearInst) bearInst[k].mesh.visible = false;   // 隱藏方塊人
}
// 附近的重擊、落地：扛的人被震一下
export function joltBearers(x, z, amt) {
  if (!(amt > 0)) return;
  for (const b of bearers) {
    const d = Math.hypot(b.x - x, b.z - z);
    if (d < 7) b.joltV = (b.joltV || 0) + Math.min(5, amt) * 0.16 * (1 - d / 7);
  }
}
const _cw = new THREE.Vector3(), _fw = new THREE.Vector3(), _lf = new THREE.Vector3(), _hl = new THREE.Vector3(), _hr = new THREE.Vector3();
const _pole = new THREE.Vector3(), _side = new THREE.Vector3(), _hipW = new THREE.Vector3(), _tgt = new THREE.Vector3(), _ft = new THREE.Vector3();
const _basisA = new THREE.Matrix4(), _basisB = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
let giTick = 0;
function animateGiBearers(dt) {
  const t = performance.now() / 1000;
  platform.updateMatrixWorld();
  giTick ^= 1;
  const R = giBear.rest;
  // 扛的人的動作每兩格更新一次（每格只更新一半的人），平滑速度補回來
  const dt2 = Math.min(0.1, dt * 2);
  for (let bi = giTick; bi < bearers.length; bi += 2) poseGiBearer(bearers[bi], dt2, t, R);
}
function poseGiBearer(b, dt, t, R) {
  const G = b.gi, B = G.bones, s = G.s;
  const [c, cw] = bearerCorner(b);
  const down = c && c.down > 0 && cw > 0.25;
  const stress = c ? Math.min(1, (c.down > 0 ? 1 : c.p / 100) * cw * 1.4) : 0;
  // ---- 平台底面的接觸點（世界座標） ----
  const inset = 0.28;
  platform.localToWorld(_cw.set(b.x - b.nx * inset, -UNDER(), b.z - b.nz * inset));
  _fw.set(b.nx, 0, b.nz).transformDirection(platform.matrixWorld); _fw.y = 0; _fw.normalize();   // 面向（往外）
  _lf.crossVectors(UP, _fw).normalize();                                                          // 角色的左手邊
  const half = R.shoulderX * s * 1.15;
  _hl.copy(_cw).addScaledVector(_lf, half);
  _hr.copy(_cw).addScaledVector(_lf, -half);
  // ---- 地面高度固定：平台壓下來就蹲、抬起來就站直 ----
  const L = (R.upper + R.fore) * s, sh = R.shoulderY * s;
  const back = 0.24;                                         // 身體站在接觸點外側一點（手往頭上後方撐）
  const horiz = Math.hypot(back, half - R.shoulderX * s);
  const vert = Math.sqrt(Math.max(0.01, (0.9 * L) ** 2 - horiz ** 2));
  const legLen = (R.thigh + R.shin) * s;
  // 平台這一邊被壓低／抬高了多少：小的部分用蹲低、站直吸收（看得到的反應），超過的部分整個人跟著平台移動（背景暗看不出地面）
  const delta = _cw.y + UNDER();
  const absorbed = Math.max(-0.36 * legLen, Math.min(0.07, delta * 0.55));
  const ground = FLOOR.fit ? FLOOR.y : -UNDER() - (sh - 0.08 + vert) + (delta - absorbed);   // 有地板：腳固定踩在地板上   // 平台水平時：膝蓋微彎、手肘微彎
  const need = _cw.y - ground;                               // 手要到的高度（離地）
  // 被震：彈簧（往下沉再彈回）
  b.joltV += (-90 * b.jolt - 11 * b.joltV) * dt;
  b.jolt += b.joltV * dt;
  // 目標蹲低量：手搆不到就蹲低、撐得很吃力再多蹲一點；塌陷時跪下
  let dropT = (sh + 0.93 * vert) - need + stress * 0.14 + Math.max(0, b.jolt);
  dropT = FLOOR.fit ? Math.min(legLen * 0.75, Math.max(down ? legLen * 0.4 : 0.02, dropT))     // 腳不能動：平台壓多低就蹲多低，塌陷那一角跪下
    : down ? legLen * 0.62 : Math.min(legLen * 0.42, Math.max(0.02, dropT));
  b.drop += (dropT - b.drop) * (1 - Math.exp(-dt * (down ? 9 : 12)));
  const lift = Math.max(0, -b.jolt) + Math.max(0, need - (sh + 0.98 * L) + b.drop * 0) * 0;   // 往上頂時踮腳
  // ---- 重置姿勢 ----
  for (const n of GI_BONES) B[n].quaternion.copy(R.quat[n]);
  B.Hips.position.copy(R.hipsPos);
  const root = G.root;
  root.position.set(_cw.x + _fw.x * back, ground + lift, _cw.z + _fw.z * back);
  root.rotation.set(0, Math.atan2(_fw.x, _fw.z), 0);
  root.updateMatrixWorld(true);
  // ---- 髖部：蹲低、重心左右換腳、發抖 ----
  const ph = G.phase + t;
  const tremble = (down ? 0.012 : stress * 0.02) * Math.sin(t * 38 + G.phase);
  const swayX = Math.sin(ph * 0.55 * G.sway) * 0.05 * (1 - stress * 0.6);
  B.Hips.getWorldPosition(_hipW);
  _hipW.y -= b.drop;
  _hipW.addScaledVector(_lf, swayX + tremble).addScaledVector(_fw, down ? 0.12 : -0.03 - b.drop * 0.15);
  B.Hips.parent.worldToLocal(_hipW);
  B.Hips.position.copy(_hipW);
  B.Hips.updateMatrixWorld(true);
  rotBoneWorld(B.Hips, _fw, -swayX * 1.4);                   // 換腳時骨盆跟著斜
  // ---- 脊椎：撐住時微微後仰挺胸、吃力時往前縮、塌陷時彎腰；加上呼吸 ----
  const breath = Math.sin(ph * 1.7) * 0.025;
  const lean = down ? 0.38 : -0.07 + stress * 0.12 + Math.max(0, b.jolt) * 0.5;
  for (const n of ['Spine', 'Spine1', 'Spine2']) rotBoneWorld(B[n], _lf, (lean + breath) / 3 + tremble);
  // ---- 腳：踩在地上（塌陷時左腳往後跪） ----
  const footY = R.foot.L.y * s;
  for (const side of ['Left', 'Right']) {
    const sg = side === 'Left' ? 1 : -1;
    const kneel = down && side === 'Left';
    const wide = (FLOOR.fit ? 0.0 : 0.04) + stress * 0.07 + (down ? 0.04 : 0);   // 有地板：雙腳與肩同寬站直
    _ft.set(0, 0, 0);
    root.localToWorld(_ft.set(R.foot[side === 'Left' ? 'L' : 'R'].x * s * (R.facing < 0 ? -1 : 1) + sg * wide, footY + (kneel ? 0.02 : 0), kneel ? -0.42 : 0.04 * sg * Math.sin(ph * 0.3)));
    _pole.copy(_fw).addScaledVector(_lf, sg * 0.25);
    if (kneel) _pole.addScaledVector(UP, -0.6);
    ik2(B[side + 'UpLeg'], B[side + 'Leg'], B[side + 'Foot'], _ft, _pole, R.thigh * s, R.shin * s);
    // 腳掌貼平地面
    B[side + 'Foot'].parent.getWorldQuaternion(_q3).invert();
    _q1.copy(root.quaternion);
    if (R.facing < 0) _q1.multiply(_q2.setFromAxisAngle(UP, Math.PI));
    _q1.multiply(R.footQ[side]);
    if (kneel) _q1.premultiply(_q2.setFromAxisAngle(_lf, 0.9));
    B[side + 'Foot'].quaternion.copy(_q3.multiply(_q1));
    B[side + 'Foot'].updateMatrixWorld(true);
  }
  // ---- 手：撐在平台底面（IK），手肘往外張；塌陷時手肘彎到底、手掌還搭著 ----
  for (const side of ['Left', 'Right']) {
    const sg = side === 'Left' ? 1 : -1;
    const tg = side === 'Left' ? _hl : _hr;
    _tgt.copy(tg);
    if (down) _tgt.y -= 0.0;
    _pole.copy(_lf).multiplyScalar(sg).addScaledVector(_fw, 0.35).addScaledVector(UP, -0.3);
    rotBoneWorld(B[side + 'Shoulder'], _fw, sg * (-0.18 - stress * 0.08));   // 聳肩把手抬高
    ik2(B[side + 'Arm'], B[side + 'ForeArm'], B[side + 'Hand'], _tgt, _pole, R.upper * s, R.fore * s);
    // 手掌朝上、平貼底面；手指朝平台內側
    const hand = B[side + 'Hand'];
    _y.copy(UP);
    _z.copy(_fw).negate();                                   // 手指方向：往平台內
    _x.crossVectors(_y, _z).normalize(); _z.crossVectors(_x, _y);
    _basisA.makeBasis(_x, _y, _z);                           // 想要的世界方向（以 y = 手心法線、z = 手指）
    _v4.copy(R.palm[side]).negate(); _v5.copy(R.finger[side]);
    _x.crossVectors(_v4, _v5).normalize(); _v5.crossVectors(_x, _v4).normalize();
    _basisB.makeBasis(_x, _v4, _v5);                         // 手的區域座標裡的同一組方向
    _q1.setFromRotationMatrix(_basisA.multiply(_basisB.transpose()));
    hand.parent.getWorldQuaternion(_q3).invert();
    hand.quaternion.copy(_q3.multiply(_q1));
    hand.updateMatrixWorld(true);
  }
  // ---- 頭：平常偶爾東張西望；吃力時仰頭咬牙；塌陷時低頭；有人掛在旁邊就抬頭看他 ----
  let lookYaw = Math.sin(ph * 0.21) * 0.35 + Math.sin(ph * 0.53) * 0.15, lookPitch = -0.1 - stress * 0.35;
  if (down) { lookYaw *= 0.2; lookPitch = 0.55; }
  for (const f of fighters) {
    if (!f.ledge || f.dead > 0) continue;
    const dx = f.x - b.x, dz = f.z - b.z, d = Math.hypot(dx, dz);
    if (d > 4) continue;
    const ang = Math.atan2(dx * b.nz - dz * b.nx, -(dx * b.nx + dz * b.nz));   // 他在我的左右哪邊
    lookYaw = Math.max(-1, Math.min(1, ang * 0.6)) * (1 - d / 4) + lookYaw * (d / 4); lookPitch = -0.55;
  }
  G.lookV += ((lookYaw - G.look) * 18 - G.lookV * 6) * dt; G.look += G.lookV * dt;
  rotBoneWorld(B.Neck, UP, G.look * 0.5);
  rotBoneWorld(B.Head, UP, G.look * 0.5);
  rotBoneWorld(B.Head, _lf, lookPitch + tremble * 2);
  // ---- 吃力發紅 ----
  b.glow = down ? 0.3 : stress * stress * 0.55 * (0.65 + 0.35 * Math.sin(t * (6 + stress * 14) + G.phase));
  if (G.mat) { G.mat.emissive.setRGB(0.9, 0.12, 0.05); G.mat.emissiveIntensity = Math.min(0.6, b.glow * 1.1); }
}

// 掛邊倒數條：顯示還要多久才能上來（面向鏡頭）
const gripGeo = new THREE.PlaneGeometry(1, 1);
export function updateGrip(f) {
  const L = f.ledge, G = f.grip;
  G.g.visible = !!L && !L.climb && f.dead <= 0;
  if (!G.g.visible) return;
  const k = Math.min(1, L.t / Math.max(0.01, P.ledgeWait));       // 0 → 1：填滿就可以上來
  platform.localToWorld(G.g.position.set(f.x, f.y + 3.1 * CS, f.z));   // CS：角色放大後，掛邊進度條也往上移
  G.g.quaternion.copy(camera.quaternion);
  G.fill.scale.set(1.2 * k, 0.09, 1);
  G.fill.position.x = -0.6 * (1 - k);
  G.fill.material.color.setHex(k >= 1 ? 0xffe37a : 0xffffff);
}

// 載入時要做的事（加進場景、建好扛的人、開始載道服角色、每個選手的抓握面）：bindBearers 之後在 sumo.html 原本的位置呼叫
export function initBearers() {
  bearGroup.matrixWorldAutoUpdate = false;   // 效能：扛平台的人自己更新位置，渲染時不用再走一遍
  scene.add(bearGroup);
  buildBearers();
  scene.add(giGroup);
  loadGiBearers();
  for (const f of fighters) {
    const g = new THREE.Group();
    const back = new THREE.Mesh(gripGeo, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6, depthTest: false }));
    back.scale.set(1.3, 0.16, 1);
    const fill = new THREE.Mesh(gripGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false }));
    g.add(back, fill); g.visible = false; g.renderOrder = 10;
    scene.add(g);
    f.grip = { g, fill };
  }
}
