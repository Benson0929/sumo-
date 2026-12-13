// 2026-12-12 鬥士四（CORVUS）的單片眼鏡：拿掉鏡片裡的 X 形支架（使用者選的修法）、鏡框縮小一點
//   眼睛維持原本灰白的樣子（使用者：「我就是要原本灰白眼，不要虹膜」；畫虹膜的版本試過、被否決，貼圖沒改）
//   支架、鏡框、臉在模型上是連成一整塊的，只能靠貼圖座標（UV）分開：
//   - 支架在貼圖上是 7 小塊，整隻角色只有支架用到這 7 塊（量過：每塊挑到的三角形數 = 那一塊本身的數量，沒有別的地方）
//   - 但支架末端是長在鏡框裡的，整塊拿掉鏡框會破洞 → 只拿掉「鏡框內圈以內」的部分，末端留著當固定點
//   - 鏡框內圈：用鏡框的 3 塊擬合出圓心、法線、內半徑（模型自己的座標）
//   只用貼圖座標和模型本身的形狀判斷，跟骨架、載入方向無關：重新到 Mixamo 綁骨（UV 不變）也照樣有效
import * as THREE from 'three';

// 貼圖座標範圍 [u0, u1, v0, v1]（2026-12-12 從 fighter6.fbx 量出來）
const SPOKES = [[0.0258, 0.0372, 0.9308, 0.9366], [0.0088, 0.0146, 0.2005, 0.2076], [0.0100, 0.0185, 0.4728, 0.4783], [0.9209, 0.9277, 0.9911, 0.9969],
                [0.9880, 0.9942, 0.3036, 0.3123], [0.0060, 0.0086, 0.7377, 0.7427], [0.0047, 0.0083, 0.9673, 0.9705]];
const RINGS = [[0.8191, 0.8334, 0.0342, 0.0447], [0.2683, 0.2806, 0.9732, 0.9823], [0.0232, 0.0355, 0.7693, 0.7759]];
const K = 0.99;   // 拿掉鏡框內半徑 99% 以內的支架（試過：整塊拿掉 → 鏡框左下破洞；99% → 鏡框完整，只剩幾個看不出來的小固定點）
// 鏡框縮成幾倍（使用者「鏡框縮小一點」；試過 0.85、0.75，先用 0.85）
//   鏡框有一段跟臉的皮膚畫在同一塊貼圖、頂點也跟臉連在一起，沒辦法單獨挑出來 → 用「離鏡框圓管中心線多遠」決定移多少：
//   圓管上（≤ RING_K0 倍管半徑）整圈照比例往圓心收（只收平面方向，前後深度不變）；到 RING_K1 倍漸漸變成不動，周圍皮膚只被輕輕帶一下
const RING_SCALE = 0.85, RING_K0 = 1.3, RING_K1 = 2.6;

export function hideMonocleSpokes(g) {
  if (g.userData.noSpokes) return 0;   // 玩家、對手都選鬥士四時共用同一份形狀：只做一次
  g.userData.noSpokes = true;
  const pos = g.attributes.position, uv = g.attributes.uv; if (!uv) return 0;
  if (!g.index) g.setIndex([...Array(pos.count).keys()]);
  const idx = g.index, T = idx.count / 3, inB = (u, w, b) => u >= b[0] && u <= b[1] && w >= b[2] && w <= b[3];
  const V = i => new THREE.Vector3().fromBufferAttribute(pos, i);
  const ringP = [], cand = [];
  for (let t = 0; t < T; t++) {
    const a = idx.getX(t * 3), b = idx.getX(t * 3 + 1), c = idx.getX(t * 3 + 2);
    const u = (uv.getX(a) + uv.getX(b) + uv.getX(c)) / 3, w = (uv.getY(a) + uv.getY(b) + uv.getY(c)) / 3;
    if (RINGS.some(r => inB(u, w, r))) ringP.push(V(a), V(b), V(c));
    else if (SPOKES.some(r => inB(u, w, r))) cand.push(t);
  }
  if (ringP.length < 60 || !cand.length) return 0;   // 換了模型、UV 對不上：什麼都不做
  // 鏡框的平面：最扁的方向＝法線（對 tr·I − 共變異數 做冪次迭代，取最大特徵向量）
  const C = ringP.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(ringP.length), cov = new Array(9).fill(0);
  for (const p of ringP) { const d = [p.x - C.x, p.y - C.y, p.z - C.z]; for (let i = 0; i < 9; i++) cov[i] += d[i / 3 | 0] * d[i % 3]; }
  const tr = cov[0] + cov[4] + cov[8], N = new THREE.Vector3(0.3, 0.5, 0.8);
  for (let it = 0; it < 80; it++) { const { x, y, z } = N; N.set(tr * x - cov[0] * x - cov[1] * y - cov[2] * z, tr * y - cov[3] * x - cov[4] * y - cov[5] * z, tr * z - cov[6] * x - cov[7] * y - cov[8] * z).normalize(); }
  const A = Math.abs(N.x) > 0.8 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0); A.addScaledVector(N, -A.dot(N)).normalize();
  const B = new THREE.Vector3().crossVectors(N, A);
  // 圓心：在平面上擬合圓（Kasa 法：x² + y² + Dx + Ey + F = 0 的最小平方解）。鏡框的貼圖塊只有約 3/4 圈，不能直接取平均
  const S = new Array(9).fill(0), R = [0, 0, 0];
  for (const p of ringP) { const d = p.clone().sub(C), x = d.dot(A), y = d.dot(B), q = [x, y, 1], z = -(x * x + y * y); for (let i = 0; i < 3; i++) { R[i] += q[i] * z; for (let j = 0; j < 3; j++) S[i * 3 + j] += q[i] * q[j]; } }
  const m = new THREE.Matrix3().set(...S).invert().elements;   // elements 是欄優先
  const D = m[0] * R[0] + m[3] * R[1] + m[6] * R[2], E = m[1] * R[0] + m[4] * R[1] + m[7] * R[2];
  const O = C.clone().addScaledVector(A, -D / 2).addScaledVector(B, -E / 2);
  const rad = p => { const d = p.clone().sub(O); return d.addScaledVector(N, -d.dot(N)).length(); };
  let rIn = Infinity; for (const p of ringP) rIn = Math.min(rIn, rad(p));
  // 內圈以內的支架三角形：三個角都指到同一個頂點 → 面積 0，畫不出來（不刪三角形，其他依三角形編號的處理不受影響）
  let n = 0;
  for (const t of cand) {
    const a = idx.getX(t * 3), b = idx.getX(t * 3 + 1), c = idx.getX(t * 3 + 2);
    if (rad(V(a).add(V(b)).add(V(c)).divideScalar(3)) >= rIn * K) continue;
    idx.setX(t * 3 + 1, a); idx.setX(t * 3 + 2, a); n++;
  }
  idx.needsUpdate = true;
  if (RING_SCALE !== 1) scaleRing(pos, ringP, O, N, A, B, rIn);
  return n;
}

// 鏡框縮小（見 RING_SCALE）。改的是綁定姿勢的頂點位置，骨架權重不動：鏡框照樣跟著頭動
function scaleRing(pos, ringP, O, N, A, B, rIn) {
  let rOut = 0, hc = 0; const d = new THREE.Vector3();
  for (const p of ringP) { d.copy(p).sub(O); const h = d.dot(N); hc += h; rOut = Math.max(rOut, d.addScaledVector(N, -h).length()); }
  hc /= ringP.length;                                   // 圓管中心線的深度
  const Rm = (rIn + rOut) / 2, tube = (rOut - rIn) / 2;  // 圓管中心線半徑、管半徑
  for (let i = 0; i < pos.count; i++) {
    d.fromBufferAttribute(pos, i).sub(O); if (d.length() > Rm * RING_K1) continue;
    const h = d.dot(N), x = d.dot(A), y = d.dot(B), dT = Math.hypot(Math.hypot(x, y) - Rm, h - hc) / tube;
    if (dT >= RING_K1) continue;
    const w = dT <= RING_K0 ? 1 : 1 - THREE.MathUtils.smoothstep(dT, RING_K0, RING_K1), f = 1 - (1 - RING_SCALE) * w;
    d.copy(O).addScaledVector(A, x * f).addScaledVector(B, y * f).addScaledVector(N, h);
    pos.setXYZ(i, d.x, d.y, d.z);
  }
  pos.needsUpdate = true;
}
