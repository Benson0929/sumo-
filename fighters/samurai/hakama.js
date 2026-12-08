// 2026-12-01 從 sumo.html 搬出來（內容沒改）
import * as THREE from 'three';
// 已刪除的銀髮老武士（模型檔 fighter2，2026-11-21 使用者刪掉）：袴（裙襬）晃動、背心往外推。程式先保留
let P = null; export function useParams(p) { P = p; }

// ---- 第二個鬥士的袴（裙子）----
//   Mixamo 把裙子當褲子綁：左半跟左腿、右半跟右腿，腳一張開裙子就被撕成一條條。
//   ① 把裙子頂點身上「腿骨」的權重全部移到「髖部」：裙子整件跟著腰轉，不再被兩腿拉開（腳在裙子下面照常走）
//   ② 裙襬分成 8 個扇形，每個扇形一個彈簧：身體動時落後再追上（甩動）；腳往外踢時把那一側的裙襬往外頂。
//      在著色器裡把位移加到頂點上，越靠下襬動越多
const SK_N = 8;
export function setupSkirt(f, mesh) {
  const g = mesh.geometry, mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const bi = mats.findIndex(m => /F3_0/.test((m.userData && m.userData.srcName) || m.name || ''));
  const bodyMat = bi >= 0 ? mats[bi] : null;
  if (!bodyMat) { console.warn('第二個鬥士：找不到身體材質，裙子不處理'); return; }
  const bones = mesh.skeleton.bones, bIdx = n => bones.findIndex(b => b.name === 'mixamorig' + n);
  const hipsI = bIdx('Hips'), hips = bones[hipsI];
  const legI = new Set(['LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'].map(bIdx).filter(i => i >= 0));
  mesh.updateWorldMatrix(true, false); hips.updateWorldMatrix(true, false);
  const inv3 = new THREE.Matrix3().setFromMatrix4(mesh.matrixWorld).invert();
  const up = new THREE.Vector3(0, 1, 0).applyMatrix3(inv3).normalize(), fwd = new THREE.Vector3(0, 0, 1).applyMatrix3(inv3).normalize(), side = new THREE.Vector3(1, 0, 0).applyMatrix3(inv3).normalize();
  const hipsL = mesh.worldToLocal(hips.getWorldPosition(new THREE.Vector3()));
  const pos = g.attributes.position, idx = g.index, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const vs = new Set();
  for (const gr of g.groups) if (gr.materialIndex === bi) for (let i = gr.start; i < gr.start + gr.count; i++) vs.add(idx ? idx.getX(i) : i);
  const hY = hipsL.dot(up), v = new THREE.Vector3();
  let hemY = Infinity; for (const i of vs) { const y = v.fromBufferAttribute(pos, i).dot(up); if (y < hemY) hemY = y; }
  const waistY = hY + (hY - hemY) * 0.12;          // 腰繩附近開始
  const aSk = new Float32Array(pos.count), aSec = new Float32Array(pos.count);
  let rHem = 0;
  if (!g.userData.skirtDone) {
    for (const i of vs) {
      v.fromBufferAttribute(pos, i); const y = v.dot(up);
      if (y > waistY) continue;
      const t = Math.min(1, Math.max(0, (waistY - y) / (waistY - hemY)));
      const a = Math.min(1, t / 0.15);               // 腰下一小段內逐漸把腿的權重移走，避免在腰上出現折痕
      // 腿骨的權重移到髖部
      const ids = [si.getX(i), si.getY(i), si.getZ(i), si.getW(i)], ws = [sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)];
      let moved = 0; for (let k = 0; k < 4; k++) if (legI.has(ids[k])) { moved += ws[k] * a; ws[k] *= 1 - a; }
      let hk = ids.indexOf(hipsI);
      if (hk < 0) { hk = ws.indexOf(Math.min(...ws)); moved += ws[hk]; ids[hk] = hipsI; ws[hk] = 0; }
      ws[hk] += moved;
      si.setXYZW(i, ids[0], ids[1], ids[2], ids[3]); sw.setXYZW(i, ws[0], ws[1], ws[2], ws[3]);
      const d = v.clone().sub(hipsL), ang = Math.atan2(d.dot(side), d.dot(fwd));
      aSk[i] = t * t; aSec[i] = ((ang / (Math.PI * 2) + 1) % 1) * SK_N;
      if (t > 0.9) rHem = Math.max(rHem, Math.hypot(d.dot(side), d.dot(fwd)));
    }
    si.needsUpdate = sw.needsUpdate = true;
    g.setAttribute('aSkirt', new THREE.BufferAttribute(aSk, 1)); g.setAttribute('aSkSec', new THREE.BufferAttribute(aSec, 1));
    g.userData.skirtDone = { hemY, rHem };
  }
  ({ hemY, rHem } = g.userData.skirtDone);
  // 每個扇形下襬中點：記在髖部骨頭的區域座標，之後每一格用骨頭換算世界位置
  const sec = [];
  for (let k = 0; k < SK_N; k++) {
    const ang = (k + 0.5) / SK_N * Math.PI * 2;
    const pL = hipsL.clone().add(up.clone().multiplyScalar(hemY - hY + (hY - hemY) * 0.15)).add(fwd.clone().multiplyScalar(Math.cos(ang) * rHem)).add(side.clone().multiplyScalar(Math.sin(ang) * rHem));
    const pW = mesh.localToWorld(pL.clone());
    sec.push({ local: hips.worldToLocal(pW.clone()), x: new THREE.Vector3(), v: new THREE.Vector3(), init: false });
  }
  const feet = ['LeftFoot', 'RightFoot'].map(n => bones[bIdx(n)]).filter(Boolean);
  const feetRest = feet.map(b => hips.worldToLocal(b.getWorldPosition(new THREE.Vector3())));
  const u = { uSk: { value: Array.from({ length: SK_N }, () => new THREE.Vector3()) } };
  const prev = bodyMat.onBeforeCompile;
  bodyMat.onBeforeCompile = (sh, r) => {
    prev && prev.call(bodyMat, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = `uniform vec3 uSk[${SK_N}]; attribute float aSkirt; attribute float aSkSec;\n` + sh.vertexShader.replace('#include <skinning_vertex>',
      `#include <skinning_vertex>
  { float s0 = floor(aSkSec - 0.5); float fr = aSkSec - 0.5 - s0; int i0 = int(mod(s0, ${SK_N}.0)); int i1 = int(mod(s0 + 1.0, ${SK_N}.0));
    transformed += mix(uSk[i0], uSk[i1], fr) * aSkirt; }`);
  };
  bodyMat.customProgramCacheKey = () => 'f2skirt';
  bodyMat.needsUpdate = true;
  f.skirt = { mesh, hips, sec, feet, feetRest, u, rHem: 0 };
}
const _sk1 = new THREE.Vector3(), _sk2 = new THREE.Vector3(), _sk3 = new THREE.Vector3(), _skM = new THREE.Matrix3(), _skQ = new THREE.Quaternion();
export function stepSkirt(f, dt) {
  const S = f.skirt; S.hips.updateWorldMatrix(true, false); S.mesh.updateWorldMatrix(true, false);
  const hc = S.hips.getWorldPosition(_sk3);
  // 彈簧在「角色自己的座標」裡算（扣掉整個人的位移）：不然一跑起來彈簧就一直落後、裙子整件往後飄。整個人的加速度另外加一點慣性
  const root = f.mesh.getWorldPosition(new THREE.Vector3());
  S.rootPrev ??= root.clone(); S.rootVel ??= new THREE.Vector3();
  const vel = root.clone().sub(S.rootPrev).divideScalar(Math.max(dt, 1e-4)); S.rootPrev.copy(root);
  const acc = vel.clone().sub(S.rootVel).divideScalar(Math.max(dt, 1e-4)); S.rootVel.copy(vel);
  if (acc.length() > 60) acc.setLength(60);
  const w = 2 * Math.PI * P.skFreq, K = w * w, C = 2 * P.skDamp * w, n = 4, h = Math.min(dt, 0.05) / n;
  // 腳往外移動的量（髖部區域座標 → 世界方向）
  const push = [];
  S.feet.forEach((b, i) => { const cur = S.hips.worldToLocal(b.getWorldPosition(new THREE.Vector3())); const dl = cur.sub(S.feetRest[i]);
    push.push(dl.applyQuaternion(S.hips.getWorldQuaternion(_skQ))); });
  _skM.setFromMatrix4(S.mesh.matrixWorld).invert();
  S.sec.forEach((s, k) => {
    const P0 = S.hips.localToWorld(_sk1.copy(s.local)).sub(root);
    const dir = _sk2.copy(P0).add(root).sub(hc); dir.y = 0; const r = dir.length() || 1; dir.divideScalar(r);
    const tgt = P0.clone();
    for (const pv of push) { const a = pv.x * dir.x + pv.z * dir.z; if (a > 0) tgt.addScaledVector(dir, Math.min(0.15, a * 0.7) * P.skFoot); }
    if (!s.init || s.x.distanceTo(tgt) > 2) { s.x.copy(tgt); s.v.set(0, 0, 0); s.init = true; }
    for (let i = 0; i < n; i++) { const a2 = tgt.clone().sub(s.x).multiplyScalar(K).addScaledVector(s.v, -C).addScaledVector(acc, -0.25); s.v.addScaledVector(a2, h); s.x.addScaledVector(s.v, h); }
    const off = s.x.clone().sub(P0).multiplyScalar(P.skSway).add(tgt.clone().sub(P0).multiplyScalar(1 - P.skSway));   // 腳頂的部分永遠套用，甩動的部分照幅度
    const inward = off.x * dir.x + off.z * dir.z; if (inward < 0) off.addScaledVector(dir, -inward * 0.8);   // 不往腿裡面縮
    off.y = Math.max(off.y, -0.05);
    if (off.length() > 0.2) off.setLength(0.2);
    S.u.uSk.value[k].copy(off).applyMatrix3(_skM);       // 世界 → 模型區域（含縮放）
  });
}
// 背心比裡面的和服貼得太近，降面數後和服會從背心穿出來（白色斑塊）：把背心的頂點沿法線往外推一點
export function f2PushVest(o) {
  const g = o.geometry; if (g.userData.vestPushed) return; g.userData.vestPushed = true;
  const mats = Array.isArray(o.material) ? o.material : [o.material];
  const vi = mats.findIndex(m => /F3_2/.test(m.name || ''));
  if (vi < 0 || !g.groups.length) return;
  g.computeBoundingBox(); const H = g.boundingBox.max.y - g.boundingBox.min.y, d = H / 2.097 * 0.007;   // 約 7 公釐（換成模型自己的單位）
  const pos = g.attributes.position, nor = g.attributes.normal, idx = g.index, done = new Set();
  for (const gr of g.groups) {
    if (gr.materialIndex !== vi) continue;
    for (let i = gr.start; i < gr.start + gr.count; i++) {
      const v = idx ? idx.getX(i) : i; if (done.has(v)) continue; done.add(v);
      pos.setXYZ(v, pos.getX(v) + nor.getX(v) * d, pos.getY(v) + nor.getY(v) * d, pos.getZ(v) + nor.getZ(v) * d);
    }
  }
  pos.needsUpdate = true;
}
