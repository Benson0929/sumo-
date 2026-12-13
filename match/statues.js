// 擂台底下的四尊大神像（2026-12-07 起為正式版預設；sumo.html?bearers 換回扛擂台的人）
//   2026-12-07 使用者：扛擂台的人換成四尊大尺寸日本神像（每一面一尊），把擂台架高，
//   讓掉出擂台後有時間救回來（以前出界線在擂台下 12 公尺，掉到底約 1.5 秒；現在地板只在 3.6 公尺下，約 0.56 秒）
//   使用者草圖：四尊都站在擂台底下靠中間、臉朝外，雙手舉過頭（手肘往兩側彎）用手掌托住擂台底
//   正式模型 assets/statues/statue.glb（有骨架，會跟著擂台蹲／跪）；讀不到時退回 three.js 基本形狀拼的神像。擂台傾斜的玩法暫時照舊
//   參數：?statues=12（地板深度，預設 12）  ?bearers（不用神像、換回扛擂台的人）  &sk=0.7（往中心縮：1 = 站在邊的正中間底下）  &ssat=0.4（顏色飽和度：1 = 原本的銅綠、0 = 全灰）  &prim（基本形狀版）  &box（方塊）
import * as THREE from 'three';
import { P, UNDER } from '../game/params.js';
import { setBearersVisible, loadDone } from './bearers.js';
import { PV_SUPPORT } from './arena.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { simplifyModel } from '../shared/simplify.js';

// 銅綠斑駁的貼圖（畫在 canvas 上）：底色偏暗的青綠，混一些銅褐色斑塊
function patinaTexture() {
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d');
  g.fillStyle = '#4d6559'; g.fillRect(0, 0, N, N);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const blot = (cols, n, rMin, rMax, a) => {
    for (let i = 0; i < n; i++) {
      const x = rnd() * N, y = rnd() * N, r = rMin + rnd() * (rMax - rMin);
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, cols[(rnd() * cols.length) | 0]); grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = a; g.fillStyle = grd;
      for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { g.save(); g.translate(dx, dy); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.restore(); }   // 四方連續
    }
  };
  blot(['#6b4a36', '#5a3f2e', '#7a5a40'], 40, 10, 40, 0.55);   // 銅褐色
  blot(['#5f8a78', '#6f9a86', '#3f5a4e'], 90, 6, 26, 0.5);    // 青綠
  blot(['#2c3631'], 60, 3, 12, 0.35);                            // 暗斑
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 用基本形狀拼一尊神像：腳底在 y = 0、臉朝 +z、高度單位 S（腳底到頭頂約 1.04 S，舉起的手掌頂在 1.17 S）
function buildStatue(S, mat) {
  const g = new THREE.Group();
  const add = (geo, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x * S, y * S, z * S); m.scale.set(sx, sy, sz); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const up = new THREE.Vector3(0, 1, 0);
  const limb = (a, b, r1, r2) => {                     // 兩點之間的圓柱（a 端半徑 r1、b 端 r2）
    const A = new THREE.Vector3(...a).multiplyScalar(S), B = new THREE.Vector3(...b).multiplyScalar(S), d = B.clone().sub(A);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r2 * S, r1 * S, d.length(), 20), mat);
    m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(up, d.normalize());
    m.castShadow = m.receiveShadow = true; g.add(m);
    const j = new THREE.Mesh(new THREE.SphereGeometry(r1 * S, 18, 12), mat); j.position.copy(A); g.add(j);   // 關節圓球，接縫才不會斷開
    return m;
  };
  const ring = (y, r, tube, sx = 1, sz = 1, tilt = 0) => { const m = add(new THREE.TorusGeometry(r * S, tube * S, 10, 40), 0, y, 0, sx, 1, sz); m.rotation.x = Math.PI / 2 + tilt; return m; };

  add(new THREE.BoxGeometry(0.46 * S, 0.035 * S, 0.3 * S), 0, 0.0175, 0.01);                 // 台座
  for (const s of [-1, 1]) {
    add(new THREE.SphereGeometry(0.045 * S, 18, 12), s * 0.06, 0.06, 0.035, 1, 0.6, 1.5);        // 腳
    limb([s * 0.06, 0.06, 0], [s * 0.062, 0.27, 0.005], 0.036, 0.05);                         // 小腿（綁腿）
    ring(0.075, 0.04, 0.007).position.x = s * 0.06 * S;                                        // 腳踝的環
    add(new THREE.SphereGeometry(0.055 * S, 18, 12), s * 0.063, 0.29, 0.01);                   // 膝蓋（燈籠褲鼓起）
    limb([s * 0.063, 0.29, 0.01], [s * 0.07, 0.46, 0], 0.055, 0.065);                          // 大腿
    ring(0.25, 0.048, 0.006).position.x = s * 0.062 * S;
  }
  add(new THREE.CylinderGeometry(0.13 * S, 0.16 * S, 0.15 * S, 28), 0, 0.42, 0, 1, 1, 0.75);   // 下裙
  add(new THREE.CylinderGeometry(0.12 * S, 0.14 * S, 0.12 * S, 28), 0, 0.53, 0, 1, 1, 0.78);   // 上裙
  ring(0.585, 0.115, 0.016, 1, 0.78);                                                          // 腰上的繩結
  ring(0.53, 0.09, 0.013, 1, 0.5, -0.9).position.z = 0.07 * S;                                 // 垂在前面的繩圈
  add(new THREE.CylinderGeometry(0.135 * S, 0.11 * S, 0.24 * S, 28), 0, 0.71, 0, 1, 1, 0.68);  // 軀幹（胸甲）
  add(new THREE.SphereGeometry(0.135 * S, 24, 14), 0, 0.81, 0, 1, 0.45, 0.68);                 // 肩膀圓頂
  for (const y of [0.835, 0.855]) ring(y, 0.06 - (y - 0.835), 0.008);                          // 領口的環
  add(new THREE.CylinderGeometry(0.038 * S, 0.042 * S, 0.06 * S, 18), 0, 0.86, 0);              // 脖子
  add(new THREE.SphereGeometry(0.068 * S, 28, 20), 0, 0.93, 0.005, 0.9, 1.12, 0.95);            // 頭
  add(new THREE.SphereGeometry(0.06 * S, 24, 14), 0, 0.965, -0.008, 1, 0.55, 1);               // 髮髻（螺髮）
  add(new THREE.SphereGeometry(0.032 * S, 18, 12), 0, 1.01, -0.008);                            // 肉髻
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.012 * S, 0.05 * S, 0.02 * S), s * 0.064, 0.915, 0);   // 長耳
  add(new THREE.SphereGeometry(0.008 * S, 10, 8), 0, 0.955, 0.064);                             // 白毫
  for (const s of [-1, 1]) {
    const sh = [s * 0.15, 0.8, 0], el = [s * 0.3, 0.92, 0.01], wr = [s * 0.2, 1.12, 0];
    add(new THREE.SphereGeometry(0.062 * S, 18, 12), sh[0], sh[1], sh[2], 1.05, 0.8, 1);         // 肩甲
    limb(sh, el, 0.05, 0.045);                                                                   // 上臂（往外、略往上）
    limb(el, wr, 0.045, 0.035);                                                                  // 前臂（往上）
    ring(1.06, 0.04, 0.008).position.x = s * 0.22 * S;                                          // 手腕的環
    const hand = add(new THREE.BoxGeometry(0.075 * S, 0.028 * S, 0.1 * S), s * 0.195, 1.15, 0);    // 手掌朝上托著
    hand.rotation.z = s * 0.15;
  }
  return g;
}

// ── 真模型（Tripo 生成 → Blender 減面到 6 萬面、綁骨架 → assets/statues/statue.glb）──
//   骨頭：hips spine chest neck head、upperarm/forearm/hand_L|R、thigh/shin/foot_L|R（L = +x）；模型高 1、腳底在 0、臉朝 +z
//   動作（2026-12-07 使用者選）：活過來的銅像、塌陷最嚴重時單膝跪地、平常完全不動
//   做法：手掌一直貼著擂台底面（手臂用 IK 自己伸縮），擂台壓下來就整個人蹲下去，再更低就單膝跪地
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const POSE_KEYS = [                       // p = 0 站直、1 深蹲、2 單膝跪（數字是模型高度的比例）
  { hy: 0,    hz: 0,     hp: 0,    sp: 0,    kneel: 0 },
  { hy: 0.12, hz: -0.04, hp: 0.18, sp: -0.1, kneel: 0 },
  { hy: 0.19, hz: -0.01, hp: 0.08, sp: 0,    kneel: 1 },
];
function poseAt(p) {
  const i = Math.min(1, Math.floor(p)), f = Math.min(1, Math.max(0, p - i)), a = POSE_KEYS[i], b = POSE_KEYS[i + 1], o = {};
  const e = f * f * (3 - 2 * f);
  for (const k in a) o[k] = a[k] + (b[k] - a[k]) * e;
  return o;
}
// 兩節 IK（根節點空間）：A 起點、T 目標、L1 L2 兩節長、pole 彎的方向 → [關節位置, 實際末端]
function ik2(A, T, L1, L2, pole) {
  const d0 = T.clone().sub(A), D = d0.length(), dir = d0.normalize();
  const d = Math.min(L1 + L2 - 1e-4, Math.max(Math.abs(L1 - L2) + 1e-4, D));
  const a = (L1 * L1 + d * d - L2 * L2) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const pp = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
  return [A.clone().addScaledVector(dir, a).addScaledVector(pp, h), A.clone().addScaledVector(dir, d)];
}
function makeRig(root, model, h) {
  const bone = n => model.getObjectByName(n);
  const names = ['hips', 'spine', 'chest', 'neck', 'head'];
  for (const s of ['L', 'R']) names.push('upperarm_' + s, 'forearm_' + s, 'hand_' + s, 'thigh_' + s, 'shin_' + s, 'foot_' + s);
  const B = {}; for (const n of names) { B[n] = bone(n); if (!B[n]) throw new Error('statue bone missing ' + n); }
  const rest = {}; for (const n of names) rest[n] = { q: B[n].quaternion.clone(), p: B[n].position.clone() };
  const rootQ = new THREE.Quaternion(), rootQi = new THREE.Quaternion();
  const rp = b => root.worldToLocal(b.getWorldPosition(new THREE.Vector3()));         // 骨頭在根節點空間的位置
  const reset = () => { for (const n of names) { B[n].quaternion.copy(rest[n].q); B[n].position.copy(rest[n].p); } model.updateMatrixWorld(true); };
  root.updateMatrixWorld(true); root.getWorldQuaternion(rootQ); rootQi.copy(rootQ).invert();
  reset();
  // 根節點空間的旋轉 → 套在骨頭的世界旋轉上
  const rotRoot = (b, qRoot) => {
    const qW = rootQ.clone().multiply(qRoot).multiply(rootQi);
    const bw = b.getWorldQuaternion(new THREE.Quaternion()), pw = b.parent.getWorldQuaternion(new THREE.Quaternion());
    b.quaternion.copy(pw.invert().multiply(qW.multiply(bw))); b.updateMatrixWorld(true);
  };
  const setWorldQ = (b, qw) => { const pw = b.parent.getWorldQuaternion(new THREE.Quaternion()); b.quaternion.copy(pw.invert().multiply(qw)); b.updateMatrixWorld(true); };
  const aim = (b, child, want) => {                    // 把骨頭轉到讓子骨頭的起點對準 want
    const o = rp(b), from = rp(child).sub(o).normalize(), to = want.clone().sub(o).normalize();
    rotRoot(b, new THREE.Quaternion().setFromUnitVectors(from, to));
  };
  const X = new THREE.Vector3(1, 0, 0);
  const R = {}; for (const s of ['L', 'R']) R[s] = {
    sh: rp(B['upperarm_' + s]), el: rp(B['forearm_' + s]), wr: rp(B['hand_' + s]),
    hip: rp(B['thigh_' + s]), kn: rp(B['shin_' + s]), an: rp(B['foot_' + s]),
    handWQ: B['hand_' + s].getWorldQuaternion(new THREE.Quaternion()), footWQ: B['foot_' + s].getWorldQuaternion(new THREE.Quaternion()),
  };
  for (const s of ['L', 'R']) { const r = R[s]; r.La1 = r.el.distanceTo(r.sh); r.La2 = r.wr.distanceTo(r.el); r.Ll1 = r.kn.distanceTo(r.hip); r.Ll2 = r.an.distanceTo(r.kn); }
  const hipsRest = rp(B.hips);
  const KNEEL = 'R';
  function body(p) {
    const k = poseAt(p);
    const hp = hipsRest.clone().add(new THREE.Vector3(0, -k.hy * h, k.hz * h));
    B.hips.position.copy(B.hips.parent.worldToLocal(root.localToWorld(hp)));
    B.hips.updateMatrixWorld(true);
    rotRoot(B.hips, new THREE.Quaternion().setFromAxisAngle(X, k.hp));
    rotRoot(B.spine, new THREE.Quaternion().setFromAxisAngle(X, k.sp));
    for (const s of ['L', 'R']) {
      const r = R[s], kn = s === KNEEL ? k.kneel : 0, fr = s === KNEEL ? 0 : k.kneel;
      const T = r.an.clone();
      T.y += (0.035 * h - r.an.y) * kn; T.z += -0.16 * h * kn + 0.06 * h * fr;
      const [E, T2] = ik2(rp(B['thigh_' + s]), T, r.Ll1, r.Ll2, new THREE.Vector3(0, 0, 1));
      aim(B['thigh_' + s], B['shin_' + s], E); aim(B['shin_' + s], B['foot_' + s], T2);
      // 腳掌：站著時貼地；跪的那隻腳跟著小腿往後躺
      const planted = r.footWQ.clone(), follow = B['shin_' + s].getWorldQuaternion(new THREE.Quaternion()).multiply(rest['foot_' + s].q);
      setWorldQ(B['foot_' + s], planted.slerp(follow, kn));
    }
    return k;
  }
  function arms(targets) {
    for (const s of ['L', 'R']) {
      const r = R[s], sg = s === 'L' ? 1 : -1;
      const [E, T2] = ik2(rp(B['upperarm_' + s]), targets[s], r.La1, r.La2, new THREE.Vector3(sg, -0.25, -0.1).normalize());
      aim(B['upperarm_' + s], B['forearm_' + s], E); aim(B['forearm_' + s], B['hand_' + s], T2);
      setWorldQ(B['hand_' + s], r.handWQ.clone());                // 手掌保持水平
    }
  }
  // 身體下沉量（肩膀往下多少）對 p 的表，用來反查「要蹲多深」
  const table = [];
  for (let i = 0; i <= 40; i++) {
    const p = i / 20; reset(); body(p);
    table.push((R.L.sh.y + R.R.sh.y) / 2 - (rp(B.upperarm_L).y + rp(B.upperarm_R).y) / 2);
  }
  reset();
  const pFor = drop => {                              // drop（公尺）→ p
    if (drop <= 0) return 0;
    for (let i = 1; i < table.length; i++) if (table[i] >= drop) return (i - 1 + (drop - table[i - 1]) / Math.max(1e-6, table[i] - table[i - 1])) / 20;
    return 2;
  };
  return { B, R, reset, body, arms, pFor, maxDrop: table[table.length - 1], p: 0 };
}

const satU = { value: 0.4 };
function grayPatch(mat) {                             // 降低飽和度：銅綠 → 偏灰（2026-12-07 使用者：太綠跟紅擂台不搭）
  mat.onBeforeCompile = sh => {
    sh.uniforms.uSat = satU;
    sh.fragmentShader = 'uniform float uSat;\n' + sh.fragmentShader.replace('#include <map_fragment>',
      '#include <map_fragment>\n{ float l = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)); diffuseColor.rgb = mix(vec3(l), diffuseColor.rgb, uSat); }');
  };
  mat.needsUpdate = true;
}

export function initStatues({ FLOOR, floorApply, scene, fromUV, platform }) {
  const q = new URLSearchParams(location.search);
  const DROP = parseFloat(q.get('statues')) || 12, K = parseFloat(q.get('sk')) || 0.7, BOX = q.has('box'), PRIM = q.has('prim');
  if (q.has('ssat')) satU.value = parseFloat(q.get('ssat'));
  const tex = patinaTexture(); tex.repeat.set(2, 2);
  const mat = new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 0.72, metalness: 0.35 });
  grayPatch(mat);
  const group = new THREE.Group(); scene.add(group);
  const rigs = [];
  let built = false, model = null, loadFail = BOX || PRIM, last = performance.now();
  if (!loadFail) new GLTFLoader().load('assets/statues/statue.glb', async g => {
    // 效能（2026-12-08，使用者看過對比圖後同意）：面數減半，遊戲／中景／近看都看不出差別，約省 1.8 ms。?slod=1 看原版
    const r = parseFloat(new URLSearchParams(location.search).get('slod') ?? '0.5');
    if (r < 1) try { await simplifyModel(g.scene, r); } catch (e) { console.warn('[statues] simplify fail', e); }
    model = g.scene;
  }, undefined, e => { console.warn('[statues] load fail', e); loadFail = true; });
  window.__statues = { rigs, satU };
  (function tick() {
    setBearersVisible(false);                                   // 扛擂台的人會重建，每格都確認藏著
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!built && FLOOR.fit && (model || loadFail)) {
      built = true;
      FLOOR.y = -DROP; floorApply();                           // 地板（＝碰到就出局的高度）降下去
      const top = -UNDER() - 0.02, h = top - FLOOR.y;
      const C = [[P.platW, 0], [0, -P.platD], [-P.platW, 0], [0, P.platD]];   // 菱形四個角（u, v）
      for (let e = 0; e < 4; e++) {
        const [ua, va] = C[e], [ub, vb] = C[(e + 1) % 4];
        const [x, z] = fromUV((ua + ub) / 2 * K, (va + vb) / 2 * K);        // 邊的中點，往中心縮
        const [x1, z1] = fromUV(ua, va), [x2, z2] = fromUV(ub, vb);
        let nx = z2 - z1, nz = -(x2 - x1); const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
        if (nx * x + nz * z < 0) { nx = -nx; nz = -nz; }        // 法線朝外
        const root = new THREE.Group(); root.position.set(x, FLOOR.y, z); root.rotation.y = Math.atan2(nx, nz);   // 臉朝外（+z 對準法線）
        group.add(root);
        if (model) {
          const m = cloneSkinned(model); m.scale.setScalar(h);
          m.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; o.frustumCulled = false;   /* 效能（2026-12-07）：神像在擂台正下方、整個在擂台的影子裡，自己投的影子看不到（實測畫面差異＝雜訊）→ 不投影，陰影每次少算約 24 萬個三角形 */ if (!o.material.userData.gray) { o.material.userData.gray = 1; grayPatch(o.material); } } });
          root.add(m); scene.updateMatrixWorld(true);
          const rig = makeRig(root, m, h); rig.root = root; rig.h = h; rigs.push(rig);
          // 效能（2026-12-08）：不在畫面裡的神像不畫（一般鏡頭常有一兩尊在畫面外，實測畫面差異 0）。
          //   骨架模型的範圍要用擺好姿勢後的頂點算；蹲、跪、手臂伸縮都在附近，所以範圍再放大 1.3 倍保險
          m.traverse(o => { if (o.isSkinnedMesh) { o.computeBoundingSphere(); o.boundingSphere.radius *= 1.3; o.frustumCulled = true; } });
        } else if (BOX) { const m = new THREE.Mesh(new THREE.BoxGeometry(2.8, h, 2.2), mat); m.position.y = h / 2; root.add(m); }
        else root.add(buildStatue(h / 1.165, mat));
      }
      // 擂台畫面傾斜的上限：改成神像手掌的位置、能壓多低＝蹲到單膝跪＋手肘彎（再除以畫面傾斜倍率，放大後剛好到極限）
      if (rigs.length) {
        const tl = P.tiltLook ?? 1, pts = [];
        for (const r of rigs) for (const sd of ['L', 'R']) { const w = r.root.localToWorld(r.R[sd].wr.clone()); pts.push(w.x, w.z, (r.maxDrop + 0.8) / tl, 0.5 / tl); }
        PV_SUPPORT.pts = pts;
      }
      console.log('[statues] floor', FLOOR.y, 'height', h.toFixed(2), 'inset', K, model ? 'model' : 'primitive', rigs[0] ? 'maxDrop ' + rigs[0].maxDrop.toFixed(2) : '');
      loadDone.statues = true;                                 // 2026-12-12：神像蓋好了 → 載入畫面才拿掉、先預熱（不然神像貼圖在比賽開始後才第一次上傳，卡約 0.17 秒）
    }
    if (rigs.length) {
      platform.updateMatrixWorld(true);
      const n = new THREE.Vector3(0, 1, 0).applyQuaternion(platform.getWorldQuaternion(_q)), p0 = platform.localToWorld(new THREE.Vector3(0, -UNDER() - 0.02, 0));
      for (const rig of rigs) {
        // 擂台底面在兩隻手正上方的高度 → 手腕要去的位置（手掌頂面貼著底面）
        const tg = {}; let drop = 0;
        for (const s of ['L', 'R']) {
          const r = rig.R[s], w = rig.root.localToWorld(r.wr.clone());
          const yP = p0.y - (n.x * (w.x - p0.x) + n.z * (w.z - p0.z)) / n.y;
          tg[s] = rig.root.worldToLocal(new THREE.Vector3(w.x, yP - (rig.h - r.wr.y), w.z));
          drop += (r.wr.y - tg[s].y) / 2;
        }
        // 平常完全不動：小晃動不蹲（手臂自己吸收）；壓下來才蹲、再低就跪
        const pT = rig.pFor(Math.max(0, drop - 0.03 * rig.h));
        rig.p += (pT - rig.p) * (1 - Math.exp(-dt * (pT > rig.p ? 7 : 3)));   // 被壓下去快、站起來慢（重）
        rig.reset(); rig.body(rig.p); rig.arms(tg);
      }
    }
    requestAnimationFrame(tick);
  })();
}
