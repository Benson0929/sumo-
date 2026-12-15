// 結算鼓掌的手（2026-12-14 使用者：「你看 corvus 手掌角度是對的，後面兩隻的角度都錯了」「（BULK、AZRA）要，然後手要跟 corvus 手掌角度一樣」）
//   問題：共用動作是照骨頭名稱直接套（不換算綁定姿勢），每隻角色手骨綁定時「捲」的角度不同 → 同一個手腕旋轉，掌心朝向不一樣
//     RYZEN、BULK 掌心朝前（差約 90°）；KAI、AZRA 兩手交疊穿過去；BULK 肩膀寬、胸大，兩手碰不到（手腕最近 0.66 公尺）
//   做法：拿 CORVUS 當標準（CLAP_REF：他鼓掌時每一格、兩隻手對身體的掌心方向、手指方向，和兩手左右間距÷手長）
//     ① 手臂 IK：兩手左右間距照 CORVUS 同一格（照各自手長換算），上臂、前臂轉到手腕到位（手肘留在原本那一側）
//     ② 手掌：整隻手的方向直接設成 CORVUS 同一格的方向（掌心、手指都一樣）
//   掌心方向用綁定時的網格算（handInfo）：手＋手指的頂點最薄的方向＝手掌法線；正負用大拇指分（沒有大拇指的 CORVUS：綁定是 T 字掌心朝下）
//   只在 ?res（錄結算影片的預覽）播鼓掌時套用；CHAR_SPEC 的 resHands: true 才套（CORVUS 自己不用）
import * as THREE from 'three';

export function handInfo(root) {
  let mesh = null; root.traverse(o => { if (o.isSkinnedMesh && o.skeleton.bones.some(b => /LeftHand$/.test(b.name)) && (!mesh || o.geometry.attributes.position.count > mesh.geometry.attributes.position.count)) mesh = o; });
  if (!mesh) return null;
  const sk = mesh.skeleton, pos = mesh.geometry.attributes.position, si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight;
  const bindOf = name => { const i = sk.bones.findIndex(b => b.name === name); if (i < 0) return null; const p = new THREE.Vector3(), q = new THREE.Quaternion(); sk.boneInverses[i].clone().invert().decompose(p, q, new THREE.Vector3()); return { b: sk.bones[i], p, q }; };
  const verts = re => { const ids = new Set(); sk.bones.forEach((b, k) => { if (re.test(b.name)) ids.add(k); }); const P = [], v = new THREE.Vector3();
    for (let k = 0; k < pos.count; k++) { let w = 0; for (let c = 0; c < 4; c++) if (ids.has(si.getComponent(k, c))) w += sw.getComponent(k, c); if (w > 0.6) { v.fromBufferAttribute(pos, k).applyMatrix4(mesh.bindMatrix); P.push(v.clone()); } }
    const m = new THREE.Vector3(); P.forEach(p => m.add(p)); return { P, m: m.divideScalar(P.length || 1) }; };
  const out = { mesh };
  for (const s of ['Left', 'Right']) {
    const H0 = bindOf('mixamorig' + s + 'Hand'), F0 = bindOf('mixamorig' + s + 'ForeArm'), A0 = bindOf('mixamorig' + s + 'Arm');
    if (!H0 || !F0 || !A0) return null;
    const H = verts(new RegExp('mixamorig' + s + 'Hand')), T = verts(new RegExp('mixamorig' + s + 'HandThumb'));
    const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (const p of H.P) { const d = [p.x - H.m.x, p.y - H.m.y, p.z - H.m.z]; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) C[r][c] += d[r] * d[c]; }
    const tr = C[0][0] + C[1][1] + C[2][2], n = new THREE.Vector3(0.3, 0.9, 0.2);   // 最小特徵向量：(tr·I − C) 的冪次迭代
    for (let it = 0; it < 300; it++) { const x = n.x, y = n.y, z = n.z; n.set(tr * x - (C[0][0] * x + C[0][1] * y + C[0][2] * z), tr * y - (C[1][0] * x + C[1][1] * y + C[1][2] * z), tr * z - (C[2][0] * x + C[2][1] * y + C[2][2] * z)).normalize(); }
    const f = H.m.clone().sub(H0.p).normalize();
    if (T.P.length > 20) { const r = T.m.clone().sub(H.m); r.addScaledVector(f, -r.dot(f)).normalize(); const want = s === 'Right' ? r.clone().cross(f) : f.clone().cross(r); if (n.dot(want) < 0) n.negate(); }
    else if (n.y > 0) n.negate();   // 沒有大拇指（CORVUS）：綁定是 T 字掌心朝下
    n.addScaledVector(f, -n.dot(f)).normalize();
    let len = 0; for (const p of H.P) len = Math.max(len, p.clone().sub(H0.p).dot(f));
    const inv = H0.q.clone().invert();
    out[s] = { hand: H0.b, fore: F0.b, arm: A0.b, nL: n.applyQuaternion(inv), fL: f.applyQuaternion(inv), handK: len / H0.p.distanceTo(F0.p) };   // handK：手長÷前臂長（換算成現在的世界長度用）
  }
  return out;
}

// 單隻手在「身體座標」（模型面向 +z、左邊 +x）裡的掌心、手指方向；左右間距（左手 − 右手 的 x）÷ 手長
const _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
export function sampleHands(M, I) {
  M.model.updateMatrixWorld(true); M.model.getWorldQuaternion(_r); const ri = _r.clone().invert(), X = new THREE.Vector3(1, 0, 0).applyQuaternion(_r);
  const o = {};
  for (const s of ['Left', 'Right']) { const h = I[s]; h.hand.getWorldQuaternion(_q);
    o[s] = { n: h.nL.clone().applyQuaternion(_q).applyQuaternion(ri), f: h.fL.clone().applyQuaternion(_q).applyQuaternion(ri) }; }
  const hl = I.Left.hand.getWorldPosition(new THREE.Vector3()), hr = I.Right.hand.getWorldPosition(new THREE.Vector3());
  const len = I.Left.handK * hl.distanceTo(I.Left.fore.getWorldPosition(_a));
  o.gap = hl.clone().sub(hr).dot(X) / len;
  return o;
}

// CORVUS 鼓掌（resclap）整段平均切 rows.length 格（約每 1/30 秒）：[左掌 n xyz, 左手指 f xyz, 右掌 n xyz, 右手指 f xyz, 間距÷手長]（dev/_clapref.js 量的）
export const CLAP_REF = { dur: 2.2667, rows: [
  [-0.961,-0.236,0.146,-0.144,0.874,0.465,0.966,-0.254,-0.052,0.233,0.76,0.606,0.598],
  [-0.947,-0.267,0.179,-0.158,0.873,0.461,0.964,-0.267,-0.017,0.224,0.773,0.593,0.663],
  [-0.938,-0.273,0.215,-0.148,0.873,0.465,0.964,-0.267,0.013,0.21,0.784,0.584,0.76],
  [-0.932,-0.267,0.244,-0.125,0.871,0.475,0.966,-0.256,0.037,0.188,0.794,0.578,0.875],
  [-0.932,-0.247,0.266,-0.09,0.867,0.489,0.972,-0.229,0.058,0.155,0.802,0.576,1.002],
  [-0.936,-0.213,0.28,-0.045,0.862,0.505,0.98,-0.185,0.077,0.108,0.809,0.578,1.129],
  [-0.944,-0.167,0.285,0.005,0.855,0.518,0.987,-0.129,0.094,0.051,0.812,0.582,1.24],
  [-0.952,-0.118,0.283,0.051,0.85,0.525,0.992,-0.066,0.109,-0.01,0.811,0.586,1.319],
  [-0.96,-0.073,0.271,0.083,0.848,0.524,0.993,-0.004,0.121,-0.068,0.805,0.589,1.352],
  [-0.968,-0.041,0.246,0.095,0.851,0.516,0.991,0.047,0.128,-0.114,0.798,0.592,1.335],
  [-0.979,-0.016,0.204,0.091,0.858,0.505,0.989,0.073,0.127,-0.135,0.792,0.595,1.264],
  [-0.989,0.001,0.146,0.073,0.866,0.495,0.991,0.066,0.12,-0.125,0.792,0.597,1.147],
  [-0.997,0.005,0.08,0.044,0.87,0.492,0.994,0.024,0.111,-0.086,0.798,0.597,1.002],
  [-1,-0.007,0.028,0.008,0.866,0.5,0.994,-0.046,0.102,-0.024,0.804,0.594,0.853],
  [-0.999,-0.04,0.015,-0.026,0.853,0.521,0.987,-0.128,0.095,0.048,0.806,0.59,0.722],
  [-0.995,-0.092,0.036,-0.057,0.835,0.547,0.975,-0.202,0.089,0.112,0.801,0.588,0.629],
  [-0.987,-0.148,0.057,-0.09,0.82,0.566,0.963,-0.257,0.083,0.161,0.793,0.588,0.583],
  [-0.982,-0.185,0.048,-0.125,0.811,0.571,0.956,-0.284,0.076,0.187,0.786,0.589,0.586],
  [-0.981,-0.193,0.004,-0.157,0.811,0.563,0.955,-0.288,0.071,0.192,0.783,0.592,0.633],
  [-0.982,-0.183,-0.047,-0.178,0.815,0.551,0.959,-0.274,0.07,0.179,0.78,0.6,0.719],
  [-0.983,-0.169,-0.071,-0.18,0.82,0.544,0.965,-0.251,0.072,0.156,0.775,0.613,0.834],
  [-0.986,-0.157,-0.051,-0.159,0.822,0.547,0.972,-0.224,0.077,0.127,0.767,0.629,0.964],
  [-0.99,-0.14,-0.001,-0.117,0.823,0.556,0.977,-0.196,0.084,0.096,0.757,0.646,1.097],
  [-0.992,-0.111,0.059,-0.059,0.826,0.561,0.981,-0.169,0.092,0.067,0.747,0.661,1.22],
  [-0.99,-0.076,0.12,0.004,0.829,0.559,0.985,-0.145,0.098,0.042,0.739,0.672,1.319],
  [-0.984,-0.042,0.175,0.062,0.834,0.549,0.986,-0.129,0.102,0.026,0.733,0.679,1.381],
  [-0.976,-0.018,0.216,0.102,0.84,0.532,0.987,-0.126,0.1,0.024,0.731,0.682,1.393],
  [-0.972,-0.008,0.236,0.118,0.849,0.514,0.987,-0.133,0.093,0.035,0.733,0.68,1.35],
  [-0.974,-0.008,0.228,0.11,0.859,0.5,0.985,-0.147,0.087,0.051,0.739,0.672,1.251],
  [-0.979,-0.024,0.202,0.081,0.864,0.497,0.983,-0.166,0.08,0.073,0.749,0.659,1.107],
  [-0.982,-0.068,0.178,0.033,0.86,0.509,0.979,-0.19,0.072,0.1,0.758,0.644,0.939],
  [-0.977,-0.133,0.166,-0.025,0.847,0.532,0.975,-0.215,0.064,0.127,0.767,0.629,0.775],
  [-0.967,-0.2,0.158,-0.082,0.83,0.552,0.97,-0.234,0.061,0.148,0.774,0.616,0.64],
  [-0.957,-0.248,0.147,-0.127,0.82,0.557,0.967,-0.247,0.061,0.161,0.78,0.604,0.555],
  [-0.958,-0.26,0.122,-0.156,0.827,0.539,0.964,-0.257,0.066,0.169,0.785,0.596,0.529],
  [-0.971,-0.23,0.061,-0.169,0.848,0.502,0.962,-0.263,0.079,0.167,0.789,0.591,0.559],
  [-0.983,-0.182,-0.019,-0.171,0.872,0.459,0.959,-0.263,0.103,0.155,0.795,0.587,0.634],
  [-0.986,-0.156,-0.049,-0.162,0.889,0.427,0.955,-0.264,0.132,0.14,0.799,0.585,0.742],
  [-0.987,-0.163,0.002,-0.148,0.898,0.415,0.951,-0.265,0.16,0.123,0.799,0.588,0.871],
  [-0.98,-0.18,0.088,-0.128,0.9,0.417,0.948,-0.261,0.182,0.105,0.797,0.595,1.006],
  [-0.968,-0.187,0.167,-0.1,0.899,0.427,0.949,-0.249,0.195,0.084,0.793,0.604,1.135],
  [-0.955,-0.184,0.234,-0.066,0.897,0.437,0.953,-0.229,0.201,0.06,0.788,0.612,1.247],
  [-0.943,-0.169,0.286,-0.027,0.896,0.442,0.957,-0.206,0.203,0.038,0.786,0.617,1.33],
  [-0.936,-0.146,0.32,0.01,0.898,0.441,0.96,-0.19,0.205,0.023,0.785,0.619,1.373],
  [-0.936,-0.118,0.331,0.04,0.901,0.432,0.96,-0.188,0.205,0.022,0.786,0.618,1.369],
  [-0.944,-0.09,0.318,0.054,0.906,0.419,0.958,-0.203,0.205,0.035,0.786,0.617,1.312],
  [-0.958,-0.069,0.278,0.052,0.912,0.407,0.952,-0.23,0.201,0.059,0.784,0.619,1.203],
  [-0.975,-0.055,0.215,0.037,0.915,0.401,0.947,-0.261,0.187,0.092,0.778,0.622,1.054],
  [-0.99,-0.043,0.134,0.015,0.913,0.407,0.944,-0.289,0.161,0.129,0.769,0.626,0.885],
  [-0.993,-0.063,0.105,-0.011,0.897,0.442,0.943,-0.307,0.125,0.164,0.76,0.629,0.725],
  [-0.984,-0.118,0.133,-0.037,0.867,0.496,0.945,-0.316,0.087,0.193,0.75,0.632,0.598],
  [-0.975,-0.162,0.151,-0.059,0.847,0.528,0.946,-0.319,0.053,0.214,0.742,0.635,0.525],
  [-0.971,-0.178,0.157,-0.071,0.85,0.522,0.947,-0.321,0.03,0.229,0.736,0.636,0.51],
  [-0.975,-0.171,0.142,-0.078,0.863,0.499,0.947,-0.321,0.019,0.236,0.734,0.637,0.553],
  [-0.985,-0.143,0.093,-0.082,0.875,0.476,0.949,-0.315,0.019,0.231,0.735,0.637,0.643],
  [-0.993,-0.109,0.041,-0.079,0.887,0.454,0.954,-0.3,0.025,0.216,0.739,0.638,0.764],
  [-0.996,-0.085,0.021,-0.067,0.894,0.443,0.961,-0.276,0.031,0.193,0.744,0.64,0.899],
  [-0.995,-0.081,0.062,-0.045,0.894,0.446,0.969,-0.243,0.035,0.165,0.751,0.64,1.032],
  [-0.985,-0.091,0.145,-0.014,0.886,0.464,0.978,-0.207,0.038,0.136,0.758,0.638,1.149],
  [-0.967,-0.11,0.229,0.017,0.871,0.49,0.984,-0.175,0.04,0.11,0.764,0.636,1.236],
  [-0.945,-0.138,0.297,0.038,0.855,0.518,0.987,-0.156,0.041,0.095,0.768,0.634,1.282],
  [-0.923,-0.176,0.341,0.037,0.843,0.537,0.987,-0.156,0.041,0.096,0.771,0.629,1.282],
  [-0.907,-0.218,0.361,0.014,0.84,0.543,0.984,-0.173,0.038,0.112,0.774,0.623,1.234],
  [-0.899,-0.252,0.359,-0.025,0.846,0.532,0.98,-0.197,0.033,0.135,0.775,0.617,1.14],
  [-0.9,-0.275,0.337,-0.071,0.857,0.51,0.975,-0.219,0.024,0.16,0.775,0.611,1.014],
  [-0.91,-0.286,0.3,-0.113,0.867,0.485,0.972,-0.236,0.009,0.182,0.773,0.608,0.878],
  [-0.925,-0.285,0.25,-0.143,0.873,0.465,0.969,-0.246,-0.009,0.2,0.77,0.606,0.753],
  [-0.942,-0.272,0.194,-0.159,0.875,0.458,0.967,-0.252,-0.03,0.218,0.765,0.606,0.651]
] };

const _w = new THREE.Quaternion(), _p = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
function setWorldQ(b, qw) { b.parent.getWorldQuaternion(_p); b.quaternion.copy(_p.invert().multiply(qw)); b.updateMatrixWorld(true); }
function rotateBone(b, from, to) {   // 世界座標：把方向 from 轉到 to（最小旋轉）
  _w.setFromUnitVectors(from, to); b.getWorldQuaternion(_q); setWorldQ(b, _w.multiply(_q));
}
// 兩節 IK：上臂、前臂轉到手腕到 T；手肘留在原本那一側
function ik(h, T) {
  const S = h.arm.getWorldPosition(new THREE.Vector3()), E = h.fore.getWorldPosition(new THREE.Vector3()), H = h.hand.getWorldPosition(new THREE.Vector3());
  const a = S.distanceTo(E), bl = E.distanceTo(H), ST = T.clone().sub(S); let c = ST.length();
  c = Math.min(a + bl - 1e-4, Math.max(Math.abs(a - bl) + 1e-4, c)); const u = ST.normalize();
  const v = E.clone().sub(S); v.addScaledVector(u, -v.dot(u)); if (v.lengthSq() < 1e-10) return; v.normalize();
  const x = (a * a - bl * bl + c * c) / (2 * c), y = Math.sqrt(Math.max(0, a * a - x * x));
  const E2 = S.clone().addScaledVector(u, x).addScaledVector(v, y);
  rotateBone(h.arm, E.clone().sub(S).normalize(), E2.clone().sub(S).normalize());
  const E3 = h.fore.getWorldPosition(new THREE.Vector3()), H3 = h.hand.getWorldPosition(new THREE.Vector3());
  rotateBone(h.fore, H3.sub(E3).normalize(), S.clone().addScaledVector(u, c).sub(E3).normalize());
}
function frameQ(n, f, out) {   // 正交基底 [f, n, f×n] → 旋轉
  const F = f.clone().normalize(), N = n.clone().addScaledVector(F, -n.dot(F)).normalize(), Z = F.clone().cross(N);
  _m2.makeBasis(F, N, Z); return out.setFromRotationMatrix(_m2);
}
export function applyResHands(M, I, t, k = 1) {
  const R = CLAP_REF.rows; if (!I) return;
  const N = R.length, x = ((t / CLAP_REF.dur * N) % N + N) % N, i0 = Math.floor(x), i1 = (i0 + 1) % N, w = x - i0;
  const L = j => R[i0][j] * (1 - w) + R[i1][j] * w;
  M.model.updateMatrixWorld(true); M.model.getWorldQuaternion(_r);
  const X = new THREE.Vector3(1, 0, 0).applyQuaternion(_r);
  // ① 兩手左右間距照 CORVUS
  const hl = I.Left.hand.getWorldPosition(new THREE.Vector3()), hr = I.Right.hand.getWorldPosition(new THREE.Vector3());
  const len = I.Left.handK * hl.distanceTo(I.Left.fore.getWorldPosition(_a));
  const s = hl.clone().sub(hr).dot(X), sw = L(12) * len, d = (s - sw) / 2 * k;
  ik(I.Left, hl.clone().addScaledVector(X, -d)); ik(I.Right, hr.clone().addScaledVector(X, d));
  // ② 手掌方向照 CORVUS
  for (const [sd, o] of [['Left', 0], ['Right', 6]]) {
    const h = I[sd];
    const nT = _b.set(L(o), L(o + 1), L(o + 2)).applyQuaternion(_r), fT = _c.set(L(o + 3), L(o + 4), L(o + 5)).applyQuaternion(_r);
    const qT = frameQ(nT, fT, new THREE.Quaternion()), qL = frameQ(h.nL, h.fL, new THREE.Quaternion());
    const want = qT.multiply(qL.invert());   // 世界方向：把手骨自己的 (f, n) 對到 CORVUS 的 (f, n)
    if (k < 1) { h.hand.getWorldQuaternion(_q); want.copy(_q.slerp(want, k)); }
    setWorldQ(h.hand, want);
  }
}
