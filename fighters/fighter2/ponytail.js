// 2026-12-01 從 sumo.html 搬出來（內容沒改）
import * as THREE from 'three';
// 第二個鬥士（前衛老人，模型檔 fighter3）：馬尾晃動、硬零件（名稱寫著要掛哪根骨頭）
// 調整參數 P 由 sumo.html 用 useParams(P) 傳進來
let P = null; export function useParams(p) { P = p; }

// 第二個鬥士的硬零件：GLB 裡每個物件叫 P__<骨頭>__<零件>，座標跟 Mixamo 綁好的身體（Blender 裡 Z 朝上、公尺）一樣。
//   用兩根骨頭的位置算出 GLB → 模型的縮放和位移，在綁定姿勢時用 bone.attach() 掛上去（保持世界位置），之後就跟著骨頭整塊動、不變形
export const F_BONE_REF = {   // Blender 量到的骨頭位置（換成 Y 朝上），每個角色不同
  fighter2: { Hips: new THREE.Vector3(0, 1.169, 0.021), Head: new THREE.Vector3(0, 1.836, -0.008), LeftArm: new THREE.Vector3(0.296, 1.629, -0.023) },
  fighter3: { Hips: new THREE.Vector3(0, 1.462, -0.002), Head: new THREE.Vector3(0, 2.071, -0.037), LeftArm: new THREE.Vector3(0.327, 1.856, -0.071) },
};
// ---- 馬尾晃動：馬尾是硬零件（掛在頭骨上）。在它的根部（頭頂綁起來的地方）加一個轉軸，
//   用彈簧追一個「髮尾」點：頭往哪邊動，髮尾慢半拍跟上，轉軸就朝那邊轉 → 整條馬尾跟著甩
const _tp = new THREE.Vector3(), _tt = new THREE.Vector3(), _ta = new THREE.Vector3(), _tq = new THREE.Quaternion();
export function setupTail(f, model) {
  let node = null; model.traverse(o => { if (!node && /^P__Head__Ponytail/.test(o.name)) node = o; });
  if (!node) return;
  const bone = node.parent; model.updateMatrixWorld(true);
  const pts = []; node.traverse(o => { if (!o.isMesh) return; const pa = o.geometry.attributes.position;
    for (let i = 0; i < pa.count; i += 7) pts.push(new THREE.Vector3().fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld)); });
  // 馬尾是往上翹再彎下來的形狀：根部＝最靠近頭頂的那一截（綁在頭上的地方），髮尾＝離根部最遠的那一截
  const avg = sel => { const a = new THREE.Vector3(); let n = 0; for (const v of pts) if (sel(v)) { a.add(v); n++; } return a.multiplyScalar(1 / Math.max(1, n)); };
  const ht = model.getObjectByName('mixamorigHeadTop_End') || bone, H = ht.getWorldPosition(new THREE.Vector3());
  let d0 = Infinity, d1 = 0; for (const v of pts) { const d = v.distanceTo(H); d0 = Math.min(d0, d); d1 = Math.max(d1, d); }
  const top = avg(v => v.distanceTo(H) < d0 + (d1 - d0) * 0.08);
  let r1 = 0; for (const v of pts) r1 = Math.max(r1, v.distanceTo(top));
  const tip = avg(v => v.distanceTo(top) > r1 * 0.85);
  const g = new THREE.Group(); bone.add(g); g.position.copy(bone.worldToLocal(top.clone())); g.updateMatrixWorld(true);
  g.attach(node);
  const tipL = bone.worldToLocal(tip.clone()).sub(g.position);
  f.tail = { g, bone, dir: tipL.clone().normalize(), len: tipL.length(), x: new THREE.Vector3(), v: new THREE.Vector3(), init: false };
}
export function stepTail(f, dt) {
  const T = f.tail; T.g.quaternion.identity();
  T.bone.updateWorldMatrix(true, false);
  T.bone.localToWorld(_tp.copy(T.g.position));                                       // 根部（世界座標）
  T.bone.localToWorld(_tt.copy(T.dir).multiplyScalar(T.len).add(T.g.position));      // 髮尾「該在」的位置
  if (!T.init || T.x.distanceTo(_tt) > 2) { T.x.copy(_tt); T.v.set(0, 0, 0); T.init = true; }
  const w = 2 * Math.PI * P.tailFreq, K = w * w, C = 2 * P.tailDamp * w, n = 4, h = Math.min(dt, 0.05) / n;
  for (let i = 0; i < n; i++) { _ta.subVectors(_tt, T.x).multiplyScalar(K).addScaledVector(T.v, -C); T.v.addScaledVector(_ta, h); T.x.addScaledVector(T.v, h); }
  _ta.subVectors(T.x, _tt).multiplyScalar(P.tailSway).add(_tt);                     // 甩動幅度
  T.bone.worldToLocal(_ta).sub(T.g.position).normalize();
  _tq.setFromUnitVectors(T.dir, _ta);
  const ang = 2 * Math.acos(Math.min(1, Math.abs(_tq.w)));
  if (ang > 0.7) _tq.slerp(new THREE.Quaternion(), 1 - 0.7 / ang);                  // 最多轉 40 度：不會甩進頭裡或翻上天
  T.g.quaternion.copy(_tq);
}
export function attachParts(model, gltf, F2_BONE_REF) {
  model.updateMatrixWorld(true);
  const bw = n => model.getObjectByName('mixamorig' + n).getWorldPosition(new THREE.Vector3());
  const hips = bw('Hips'), head = bw('Head');
  const k = (head.y - hips.y) / (F2_BONE_REF.Head.y - F2_BONE_REF.Hips.y);
  const root = gltf.scene.clone(true);
  root.scale.setScalar(k); root.position.copy(hips).addScaledVector(F2_BONE_REF.Hips, -k);
  root.updateMatrixWorld(true);
  const err = bw('LeftArm').distanceTo(F2_BONE_REF.LeftArm.clone().multiplyScalar(k).add(root.position));
  if (err > 0.05 * k) console.warn('第二個鬥士：零件對位誤差偏大', err / k, '公尺');
  for (const node of [...root.children]) {
    const m = /^P__([A-Za-z0-9]+)__/.exec(node.name); if (!m) continue;
    const bone = model.getObjectByName('mixamorig' + m[1]);
    if (bone) bone.attach(node); else console.warn('找不到骨頭', m[1]);
  }
}
