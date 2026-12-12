// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 兩位選手：方塊人身體（模型載入前或沒有模型時用）、每位選手的狀態資料（位置、速度、量表、出招…）
import * as THREE from 'three';
import { platform } from '../../match/arena.js';
import { BODY_Y, FORE_ARM, LEG, UPPER_ARM } from './body.js';
import { CHAR_SCALE } from '../../game/params.js';


// =====================================================================
// 角色骨架
// =====================================================================
// 角色面向自己的 +Z。肢體往 -Y 垂下：rotation.x 為負 = 往前抬；脊椎 rotation.x 為正 = 前傾。
// 身體尺寸（腿長、腳高、上臂、前臂、身體中心高）→ fighters/_common/body.js

function limb(parent, len, radius, mat) {
  const pivot = new THREE.Group();
  parent.add(pivot);
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(radius, Math.max(0.01, len - 2 * radius), 6, 12), mat);
  m.position.y = -len / 2;
  m.castShadow = true;
  pivot.add(m);
  return pivot;
}

function makeFighter(o) {
  const g = new THREE.Group();
  g.scale.setScalar(CHAR_SCALE);   // 2026-12-11 角色整體放大 1.3 倍（模型、骨架、掛邊位置都在這個群組裡，一起放大）
  const M = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 });
  const skin = M(o.skin), top = M(o.top), bottom = M(o.bottom), shoe = M(o.shoe), hair = M(o.hair);
  const mats = [skin, top, bottom, shoe, hair];
  const sh = m => { m.castShadow = true; return m; };

  const body = new THREE.Group();      // 翻滾、被打飛時整個身體繞這裡旋轉
  body.position.y = BODY_Y;
  g.add(body);
  const hips = new THREE.Group();
  body.add(hips);
  hips.add(sh(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.24), bottom)));

  const legs = [-1, 1].map(s => {
    const thigh = limb(hips, LEG, 0.12, bottom);
    thigh.position.set(s * 0.11, -0.04, 0);
    const shin = limb(thigh, LEG, 0.11, bottom);
    shin.position.y = -LEG;
    const foot = new THREE.Group();
    foot.position.y = -LEG;
    shin.add(foot);
    const sole = sh(new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.28), shoe));
    sole.position.set(0, -0.035, 0.06);
    foot.add(sole);
    return { s, thigh, shin, foot };
  });

  const spine = new THREE.Group();
  spine.position.y = 0.06;
  hips.add(spine);
  const torso = sh(new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.26, 6, 14), top));
  torso.position.y = 0.26; torso.scale.set(1.05, 1, 0.75);
  spine.add(torso);
  const neck = new THREE.Group();
  neck.position.y = 0.52;
  spine.add(neck);
  const head = sh(new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), skin));
  head.position.y = 0.15; head.scale.set(0.9, 1.05, 0.95);
  neck.add(head);
  const hairCap = sh(new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hair));
  hairCap.position.set(0, 0.17, -0.015); hairCap.scale.set(1.05, 1.1, 1.05);
  neck.add(hairCap);

  const arms = [-1, 1].map(s => {
    const shoulder = limb(spine, UPPER_ARM, 0.07, top);
    shoulder.position.set(s * 0.25, 0.44, 0);
    const elbow = limb(shoulder, FORE_ARM, 0.06, top);
    elbow.position.y = -UPPER_ARM;
    const hand = sh(new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), skin));
    hand.position.y = -FORE_ARM;
    elbow.add(hand);
    return { s, shoulder, elbow };
  });

  // 防禦罩：耐久越低越小
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16),
    new THREE.MeshBasicMaterial({ color: o.accent, transparent: true, opacity: 0.3, depthWrite: false }));
  bubble.position.y = 0.95; bubble.visible = false;
  g.add(bubble);

  platform.add(g);
  return {
    name: o.name, mesh: g, size: CHAR_SCALE, accent: o.accent, weight: o.weight || 1, look: o, model: null, hitSeq: 0,
    rig: { body, hips, spine, neck, legs, arms, bubble }, mats, glow: 0,
    x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, yaw: 0, ground: true,
    pct: 0, calm: 0, locked: 0, wins: 0, out: false, dead: 0,
    airJumps: 1, specUsed: false, dodgeUsed: false, helpless: false,
    move: null, hitstun: 0, dizzy: 0, lag: 0, invuln: 0,
    shield: 100, shielding: false, shieldStun: 0, parry: null, parryOk: 0,
    roll: null, dodge: null, ledge: null, ledgeCd: 0, grabbedBy: null,
    walk: 0, spin: 0, hitT: 0, hitX: 0, hitZ: 0, landT: 0, trailT: 0, opp: null,
    edgeHold: 0, ledgeCount: 0, closeCall: false,
  };
}
export const player = makeFighter({ name: '你', gi: 0xffffff, skin: 0xc99a78, top: 0x7a3a2c, bottom: 0x8d8a84, shoe: 0x141414, hair: 0xb08a3c, accent: 0xe8a07a });
export const cpu = makeFighter({ name: 'CPU', gi: 0x8fa8e0, skin: 0xa8795a, top: 0x1d2a44, bottom: 0x2c2c2e, shoe: 0x0c0c0c, hair: 0x161616, accent: 0x5b82c0 });
player.opp = cpu; cpu.opp = player;
export const fighters = [player, cpu];
