// 2026-12-01 從 sumo.html 搬出來（內容沒改）
import * as THREE from 'three';
// 第一個鬥士：圍兜晃動
// 調整參數 P 由 sumo.html 用 useParams(P) 傳進來
let P = null; export function useParams(p) { P = p; }

// ---- 圍兜下襬晃動 ----
//   胸口骨頭往下一段距離的點當作「下襬該在的位置」，用一個彈簧去追它；彈簧落後的距離 = 下襬甩出去的量。
//   在著色器裡把這個位移加到圍兜的頂點上：領口（上方）不動，越往下襬動得越多。被打、被撞飛、停格都會自然反應
export function setupBib(f, mesh, mat) {
  const g = mesh.geometry, pos = g.attributes.position, idx = g.index;
  const gr = g.groups.find(q => mesh.material[q.materialIndex] === mat);
  if (!gr) return;
  // 模型檔裡的頂點座標不一定是 Y 朝上（FBX 會把軸向轉換放在物件的旋轉裡）：先算出「往上」在模型座標裡是哪個方向
  mesh.updateWorldMatrix(true, false);
  const up = new THREE.Vector3(0, 1, 0).applyMatrix3(new THREE.Matrix3().setFromMatrix4(mesh.matrixWorld).invert()).normalize();
  let y0 = Infinity, y1 = -Infinity;                       // 圍兜在綁定姿勢裡的上下範圍
  const pv = new THREE.Vector3();
  for (let i = gr.start; i < gr.start + gr.count; i++) { const y = pv.fromBufferAttribute(pos, idx ? idx.getX(i) : i).dot(up); if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const u = { uBibOff: { value: new THREE.Vector3() }, uBibUp: { value: up }, uBibY: { value: new THREE.Vector2(y1 - (y1 - y0) * 0.3, y0) } };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'uniform vec3 uBibOff; uniform vec3 uBibUp; uniform vec2 uBibY;\n' + sh.vertexShader.replace('#include <skinning_vertex>',
      '#include <skinning_vertex>\n  { float bw = smoothstep(uBibY.x, uBibY.y, dot(position, uBibUp)); transformed += uBibOff * bw * bw; }');
  };
  mat.customProgramCacheKey = () => 'f1bib';
  let bone = null; mesh.skeleton.bones.forEach(b => { if (/Spine2$/.test(b.name)) bone = b; });
  if (!bone) return;
  f.bib = { mesh, u, bone, x: new THREE.Vector3(), v: new THREE.Vector3(), init: false };
}
const _bt = new THREE.Vector3(), _bo = new THREE.Vector3(), _bf = new THREE.Vector3(), _bm = new THREE.Matrix3(), _bs = new THREE.Vector3();
export function stepBib(f, dt) {
  const B = f.bib, P_ = P;
  B.bone.updateWorldMatrix(true, false);
  const s = B.bone.getWorldScale(_bs).y || 1;
  B.bone.localToWorld(_bt.set(0, -0.45 / s, 0));          // 胸口往下約 45 公分：下襬中段該在的位置
  if (!B.init || B.x.distanceTo(_bt) > 2) { B.x.copy(_bt); B.v.set(0, 0, 0); B.init = true; }   // 第一次、或瞬間移動（重新開局）：直接放到位
  const w = 2 * Math.PI * P_.bibFreq, K = w * w, C = 2 * P_.bibDamp * w, n = 4, h = Math.min(dt, 0.05) / n;
  for (let i = 0; i < n; i++) {
    _bo.subVectors(_bt, B.x).multiplyScalar(K).addScaledVector(B.v, -C);
    B.v.addScaledVector(_bo, h); B.x.addScaledVector(B.v, h);
  }
  _bo.subVectors(B.x, _bt).multiplyScalar(P_.bibSway);
  _bf.set(0, 0, 1).transformDirection(B.bone.matrixWorld);                 // 身體正前方：往身體裡面擺的量大幅減少（不會穿進肚子）
  const back = _bo.dot(_bf); if (back < 0) _bo.addScaledVector(_bf, -back * 0.85);
  if (_bo.length() > 0.35) _bo.setLength(0.35);
  B.mesh.updateWorldMatrix(true, false);
  _bm.setFromMatrix4(B.mesh.matrixWorld).invert();                         // 世界座標的位移 → 模型自己的座標（含縮放）
  B.u.uBibOff.value.copy(_bo).applyMatrix3(_bm);
}
