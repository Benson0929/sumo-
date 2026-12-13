// 角色五握拳（2026-12-13 使用者：「角色五出拳要做成握拳」）
//   問題：Mixamo 沒認出 Tripo 模型分開的手指，手指骨放錯（「中指」只有 3.5 公分、權重把四根手指都算給食指）→ 手指不能用骨頭彎（model.js handsStill）
//   做法：模型本身四根手指和大拇指是分開的 → 載入時直接在網格上算出「握拳」的形狀，做成 morph（形狀切換，0＝原本的手、1＝拳頭）
//     ① 手的頂點＝權重大部分在手、手指骨的頂點；手的方向用頂點分布算（最長＝手指方向 u、最薄＝手心方向 n，手心朝身體中線）
//     ② 大拇指＝權重主要在拇指骨的頂點；其他分成四根手指（手指末段照左右位置分四群，每群擬一條中心線）
//     ③ 每根手指從指尖往回量出三個關節（掌指、近端、遠端），由遠到近依序繞「左右軸」往手心彎；關節附近平滑過渡
//     ④ 大拇指繞根部往手心、往手指那邊收，再彎第二節
import * as THREE from 'three';

export const FIST = {
  len: 0.52,                 // 掌指關節到中指指尖 × 手長（手腕到最長指尖）
  fingLen: [1.0, 1.0, 0.95, 0.8],   // 四根手指的長度比例（從拇指那側開始：食指、中指、無名指、小指）——實際用各自的指尖位置往回量
  joints: [0, 0.45, 0.73],   // 三個關節在「掌指 → 指尖」上的位置
  ang: [80, 95, 60],         // 三個關節彎幾度
  blend: 0.22,               // 關節附近平滑過渡的寬度（× 那一節的長度）
  thumbIP: 55,               // 大拇指第二節彎幾度
  thumbLift: 0.04,           // 大拇指中心離捲起來的手指表面多遠 × 手長（＝大約半個拇指厚）
};

const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 3×3 對稱矩陣的特徵向量（Jacobi）：回傳 [值, 向量] 由大到小
function eig3(C) {
  const a = C.map(r => r.slice()), V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let it = 0; it < 50; it++) {
    let p = 0, q = 1; if (Math.abs(a[0][2]) > Math.abs(a[p][q])) { p = 0; q = 2; } if (Math.abs(a[1][2]) > Math.abs(a[p][q])) { p = 1; q = 2; }
    if (Math.abs(a[p][q]) < 1e-14) break;
    const th = 0.5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p]), c = Math.cos(th), s = Math.sin(th);
    for (let k = 0; k < 3; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
    for (let k = 0; k < 3; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
    for (let k = 0; k < 3; k++) { const vkp = V[k][p], vkq = V[k][q]; V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq; }
  }
  return [0, 1, 2].map(i => [a[i][i], new THREE.Vector3(V[0][i], V[1][i], V[2][i])]).sort((x, y) => y[0] - x[0]);
}

// model：剛載入、綁定姿勢的模型。回傳說明文字（除錯用）
export function makeFist(model) {
  let body = null; model.traverse(o => { if (o.isSkinnedMesh && (!body || o.geometry.attributes.position.count > body.geometry.attributes.position.count)) body = o; });
  if (!body) return '沒有身體網格';
  const g = body.geometry;
  if (!g.userData.fist) g.userData.fist = buildFist(body);
  body.updateMorphTargets(); if (body.morphTargetInfluences && body.morphTargetInfluences.length) body.morphTargetInfluences[0] = 1;
  return g.userData.fist;
}

function buildFist(body) {
  const g = body.geometry, pos = g.attributes.position, nrm = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, NV = pos.count;
  const bones = body.skeleton.bones, BI = body.skeleton.boneInverses;
  const bpos = i => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(BI[i]).invert().premultiply(body.bindMatrixInverse));
  const bi = n => bones.findIndex(b => b.name === 'mixamorig' + n);
  const P = new Float32Array(pos.array), Nn = nrm ? new Float32Array(nrm.array) : null;
  const hipI = bi('Hips'); const hip = hipI >= 0 ? bpos(hipI) : new THREE.Vector3();
  const report = [];
  for (const sd of ['Left', 'Right']) {
    const hI = bi(sd + 'Hand'); if (hI < 0) continue;
    const handSet = new Set(), thumbSet = new Set();
    bones.forEach((b, i) => { if (b.name.startsWith('mixamorig' + sd + 'Hand')) handSet.add(i); if (b.name.startsWith('mixamorig' + sd + 'HandThumb')) thumbSet.add(i); });
    const vs = [], isThumb = [];
    for (let i = 0; i < NV; i++) { let wh = 0, wt = 0; for (let k = 0; k < 4; k++) { const j = si.getComponent(i, k), w = sw.getComponent(i, k); if (handSet.has(j)) wh += w; if (thumbSet.has(j)) wt += w; }
      if (wh > 0.5) { vs.push(i); isThumb.push(wt > 0.5 * wh); } }
    if (vs.length < 50) continue;
    const Hp = bpos(hI), v = new THREE.Vector3();
    // ① 方向：頂點分布的主軸
    const c = new THREE.Vector3(); for (const i of vs) c.add(v.fromArray(P, i * 3)); c.divideScalar(vs.length);
    const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (const i of vs) { v.fromArray(P, i * 3).sub(c); const a = v.toArray(); for (let r = 0; r < 3; r++) for (let s = 0; s < 3; s++) C[r][s] += a[r] * a[s]; }
    const E = eig3(C); const u = E[0][1].clone().normalize(); if (c.clone().sub(Hp).dot(u) < 0) u.negate();
    const n = E[2][1].clone().normalize(); const toMid = hip.clone().sub(Hp); toMid.addScaledVector(u, -toMid.dot(u)); if (toMid.dot(n) < 0) n.negate();   // 手心朝身體中線
    const w = new THREE.Vector3().crossVectors(u, n).normalize();
    const UWN = i => { v.fromArray(P, i * 3).sub(Hp); return [v.dot(u), v.dot(w), v.dot(n)]; };
    const fing = vs.filter((_, k) => !isThumb[k]), thumb = vs.filter((_, k) => isThumb[k]);
    const FU = fing.map(UWN); let Umax = -Infinity; for (const p of FU) Umax = Math.max(Umax, p[0]);
    const handLen = Umax;
    // ② 四根手指：末段（離指尖 30% 手長以內）照左右位置分四群（1D k-means），擬中心線 W = a + b·U
    const dist = FU.map((p, k) => [p, k]).filter(([p]) => p[0] > Umax - 0.3 * handLen);
    let Wmin = Infinity, Wmax = -Infinity; for (const [p] of dist) { Wmin = Math.min(Wmin, p[1]); Wmax = Math.max(Wmax, p[1]); }
    let cen = [0, 1, 2, 3].map(k => Wmin + (Wmax - Wmin) * (k + 0.5) / 4), lines = cen.map(cw => [cw, 0]);
    const lineW = (L, U) => L[0] + L[1] * U;
    const near = p => { let b = 0, bd = Infinity; for (let f = 0; f < 4; f++) { const d = Math.abs(p[1] - lineW(lines[f], p[0])); if (d < bd) { bd = d; b = f; } } return b; };
    for (let it = 0; it < 8; it++) {
      const S = [0, 1, 2, 3].map(() => ({ n: 0, su: 0, sw: 0, suu: 0, suw: 0 }));
      for (const [p] of dist) { const f = near(p), s = S[f]; s.n++; s.su += p[0]; s.sw += p[1]; s.suu += p[0] * p[0]; s.suw += p[0] * p[1]; }
      lines = S.map((s, f) => { if (s.n < 10) return lines[f]; const den = s.n * s.suu - s.su * s.su; const b = it < 2 || Math.abs(den) < 1e-12 ? 0 : (s.n * s.suw - s.su * s.sw) / den; return [(s.sw - b * s.su) / s.n, b]; });
    }
    // 拇指那側＝第 0 根（食指）
    let tw = 0; for (const i of thumb) tw += UWN(i)[1]; tw /= Math.max(1, thumb.length);
    const order = [0, 1, 2, 3].sort((a, b) => lineW(lines[a], Umax) - lineW(lines[b], Umax)); if (Math.abs(tw - lineW(lines[order[0]], Umax)) > Math.abs(tw - lineW(lines[order[3]], Umax))) order.reverse();
    lines = order.map(f => lines[f]);
    // 各指：指尖 U、三個關節的 U 和關節中心的 N（那一段手指上下的中間）
    const F = lines.map(() => ({ tip: -Infinity, J: [] }));
    const asg = FU.map(p => near(p));
    FU.forEach((p, k) => { const f = asg[k]; if (p[0] > F[f].tip) F[f].tip = p[0]; });
    const midN = (f, U, r) => { let lo = Infinity, hi = -Infinity; FU.forEach((p, k) => { if ((f < 0 || asg[k] === f) && Math.abs(p[0] - U) < r) { lo = Math.min(lo, p[2]); hi = Math.max(hi, p[2]); } }); return lo < hi ? (lo + hi) / 2 : 0; };
    const L0 = FIST.len * handLen;
    F.forEach((F1, f) => {   // 掌指關節＝最長那根指尖往回 L0（四根手指的掌指關節大致在同一條線上），各指長度＝自己的指尖到那條線
      const base = Umax - L0, Lf = F1.tip - base;
      F1.J = FIST.joints.map(t => { const U = base + Lf * t; return { U, N: midN(t === 0 ? -1 : f, U, 0.04 * handLen), r: FIST.blend * Lf * 0.45 }; }); F1.L = Lf; });
    // ③ 彎手指（由遠到近）
    const rot = (p, Uc, Nc, th) => { const du = p[0] - Uc, dn = p[2] - Nc, cs = Math.cos(th), sn = Math.sin(th); p[0] = Uc + du * cs - dn * sn; p[2] = Nc + du * sn + dn * cs; };
    const rad = Math.PI / 180;
    let moved = 0;
    fing.forEach((i, k) => { const p = FU[k].slice(), f = asg[k], J = F[f].J; let tot = 0;
      for (let j = 2; j >= 0; j--) { const th = FIST.ang[j] * rad * ss(J[j].U - J[j].r, J[j].U + J[j].r, FU[k][0]); if (th > 1e-4) { rot(p, J[j].U, J[j].N, th); tot += th; } }
      if (tot < 1e-4) return; moved++;
      const o = Hp.clone().addScaledVector(u, p[0]).addScaledVector(w, p[1]).addScaledVector(n, p[2]); o.toArray(P, i * 3);
      // 法線：繞 w（＝u × n）轉 +θ（u 往 n 轉，跟上面 2D 一樣）
      if (Nn) { const q = new THREE.Quaternion().setFromAxisAngle(w, tot); v.fromArray(Nn, i * 3).applyQuaternion(q).toArray(Nn, i * 3); } });
    // ④ 大拇指：壓在捲起來的食指、中指「中間那節」前面（真的握拳時拇指的位置）
    //   目標點＝中指中間那節（彎之前在第一、二關節之間的點）彎完後的平均位置，再往手心方向（拳頭正面）推出一個拇指的厚度
    //   先彎拇指第二節（在原本的姿勢裡），再整根從根部轉過去對準目標；根部附近平滑過渡
    const t1 = bi(sd + 'HandThumb1'); let tdone = 0, tinfo = '';
    if (t1 >= 0 && thumb.length) {
      const T0 = bpos(t1); let tip = T0.clone(), td = -Infinity;
      for (const i of thumb) { v.fromArray(P, i * 3); const d = v.distanceTo(T0); if (d > td) { td = d; tip = v.clone(); } }
      const tdir = tip.clone().sub(T0).normalize();
      const X = new THREE.Vector3(); let cnt = 0;
      fing.forEach((i, k) => { const f = asg[k]; if (f !== 1) return; const J = F[f].J, U = FU[k][0]; if (U > J[1].U - 0.3 * (J[1].U - J[0].U) && U < J[2].U) { X.add(v.fromArray(P, i * 3)); cnt++; } });
      if (cnt) {
        X.divideScalar(cnt);
        let front = -Infinity; fing.forEach((i, k) => { if (asg[k] < 0 || asg[k] > 2) return; v.fromArray(P, i * 3); if (v.distanceTo(X) < 0.012 * handLen / 0.104) front = Math.max(front, v.clone().sub(X).dot(n)); });
        X.addScaledVector(n, Math.max(0, front) + FIST.thumbLift * handLen);
        const ax1 = new THREE.Vector3().crossVectors(tdir, n).normalize(), ipC = T0.clone().addScaledVector(tdir, td * 0.62), qIP = new THREE.Quaternion().setFromAxisAngle(ax1, FIST.thumbIP * rad);
        const tipB = tip.clone().sub(ipC).applyQuaternion(qIP).add(ipC);   // 第二節彎完之後的指尖 → 用它對準目標（拇指比到目標的距離長，直接對準會凸出去）
        const aim = X.clone().sub(T0).normalize(), qT = new THREE.Quaternion().setFromUnitVectors(tipB.sub(T0).normalize(), aim);
        for (const i of thumb) { v.fromArray(P, i * 3); const sN = v.clone().sub(T0).dot(tdir) / td, k1 = ss(-0.05, 0.25, sN), k2 = ss(0.52, 0.72, sN);
          const q2 = new THREE.Quaternion().slerp(qIP, k2), q1 = new THREE.Quaternion().slerp(qT, k1);
          v.sub(ipC).applyQuaternion(q2).add(ipC).sub(T0).applyQuaternion(q1).add(T0); v.toArray(P, i * 3);
          if (Nn) { v.fromArray(Nn, i * 3).applyQuaternion(q2).applyQuaternion(q1).toArray(Nn, i * 3); }
          tdone++; }
        tinfo = `拇指長 ${td.toFixed(4)}、到目標 ${X.distanceTo(T0).toFixed(4)}、轉 ${(2 * Math.acos(Math.min(1, Math.abs(qT.w))) / rad).toFixed(0)} 度`;
      }
    }
    report.push(`${sd}：手 ${vs.length} 點（拇指 ${thumb.length}）、手長 ${handLen.toFixed(4)}、指尖 ${F.map(x => x.tip.toFixed(3)).join('/')}、彎了 ${moved} 點、拇指 ${tdone} 點（${tinfo}）`);
  }
  g.morphAttributes.position = [new THREE.Float32BufferAttribute(P, 3)];
  if (Nn) g.morphAttributes.normal = [new THREE.Float32BufferAttribute(Nn, 3)];
  g.morphTargetsRelative = false;
  return report.join('；');
}
