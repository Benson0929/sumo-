// 角色五（藍紋光頭）背後懸空的青銅圓環（2026-12-13 使用者：「昨天那個圓環加到這角色背後，懸空」「圓環偏青銅的部分也跟身體斑紋一樣會發光」）
//   模型：銅像鬥士那時 Tripo 生成的銅環（character_src/bronze/ring_dec.glb，4 萬面）→ assets/fighter8/ring.glb（貼圖 1024；綠鏽遮罩放在 emissive 貼圖）
//   位置：照銅像鬥士選的「A 小圈」——直徑＝身高 × RING_P.dia，中心在後頸高度、離背 RING_P.gap 公尺；圓環的面朝前（洞對著前後）
//   跟著上背（Spine2）走，慢一點點跟上（像浮著），再加很輕的上下飄；發光＝藍紋同一個數值（fighters/fighter5/stripes.js）
import * as THREE from 'three';
import { STRIPE } from './stripes.js';

export const RING_P = {
  dia: 0.367,      // 外徑 × 身高（銅像時選的 A 小圈是 0.48；2026-12-13 使用者：再小 15% → 0.408，再小 10% → 0.367）
  gap: 0.06,       // 離背多遠（公尺）
  lift: 0,         // 中心比後頸高多少（公尺）
  follow: 22,      // 跟上背的速度（每秒；越大越黏在背上）
  bob: 0.012,      // 上下飄的幅度（公尺）
  bobHz: 0.45,     // 上下飄的頻率
  glow: 1.0,       // 綠鏽發光 × 藍紋發光的數值
  metal: 0.35,     // 金屬度 × 貼圖（Tripo 給 1＝整個是亮金屬，場景沒什麼可以反射 → 整圈變黑；鏽和綠鏽本來就不是亮金屬）
};

const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();

// f：鬥士；model：剛載入、還在綁定姿勢的模型；gltf：圓環檔；heightM：角色身高（公尺）
export function setupStripeRing(f, model, gltf, heightM = 1.75) {
  model.updateMatrixWorld(true);
  const bone = n => model.getObjectByName('mixamorig' + n);
  const spine = bone('Spine2'), neck = bone('Neck'), hips = bone('Hips'); if (!spine || !neck || !hips) return;
  let body = null; model.traverse(o => { if (o.isSkinnedMesh && (!body || o.geometry.attributes.position.count > body.geometry.attributes.position.count)) body = o; });
  if (!body) return;
  const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const loc = o => o.getWorldPosition(new THREE.Vector3()).applyMatrix4(toModel);   // 模型自己的座標
  // 角色方向（綁定姿勢）：左右＝兩條大腿，前＝左右 × 上
  const up = new THREE.Vector3(0, 1, 0), side = loc(bone('LeftUpLeg')).sub(loc(bone('RightUpLeg'))); side.y = 0; side.normalize();
  const fwd = new THREE.Vector3().crossVectors(side, up).normalize();
  // 身高（模型單位）與公尺換算
  const box = new THREE.Box3().setFromObject(body).applyMatrix4(toModel), H = box.max.y - box.min.y, mU = H / heightM;
  // 背的表面：後頸高度上下 4 公分內的身體頂點，最往後的那幾個
  const N0 = loc(neck), g = body.geometry, NV = g.attributes.position.count; let back = 0;
  const bw = new THREE.Matrix4().copy(toModel).multiply(body.matrixWorld);
  for (let i = 0; i < NV; i += 3) { body.getVertexPosition(i, _p); _p.applyMatrix4(bw);
    if (Math.abs(_p.y - N0.y) < 0.04 * mU) back = Math.max(back, -(_p.clone().sub(N0).dot(fwd))); }
  // 圓環模型：最薄的那個軸＝洞的方向 → 轉成朝前；外徑縮放到 dia × 身高
  const src = gltf.scene.clone(true); src.updateMatrixWorld(true);
  const rb = new THREE.Box3().setFromObject(src), rs = rb.getSize(new THREE.Vector3()), rc = rb.getCenter(new THREE.Vector3());
  const thin = rs.x <= rs.y && rs.x <= rs.z ? new THREE.Vector3(1, 0, 0) : rs.y <= rs.z ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
  const outer = Math.max(rs.x, rs.y, rs.z), k = RING_P.dia * H / outer;
  const inner = new THREE.Group(); src.position.copy(rc).multiplyScalar(-1); inner.add(src);   // 圓環中心放在原點
  inner.quaternion.setFromUnitVectors(thin, fwd); inner.scale.setScalar(k);
  const ring = new THREE.Group(); ring.add(inner); ring.name = 'stripeRing';
  const mats = [];
  src.traverse(o => { if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true;
    const m = o.material = o.material.clone(); m.emissive = STRIPE.col.clone(); m.emissiveIntensity = 0; m.metalness = RING_P.metal; mats.push(m); });
  // 中心：後頸往後（背的表面 ＋ 距離 ＋ 圓環厚度一半）
  const center = N0.clone().addScaledVector(fwd, -(back + RING_P.gap * mU + Math.min(rs.x, rs.y, rs.z) * k * 0.5)).addScaledVector(up, RING_P.lift * mU);
  // 存成「相對上背（Spine2）」的位置和方向，每一格照上背現在的姿勢擺
  const S0 = new THREE.Matrix4().copy(toModel).multiply(spine.matrixWorld), S0i = S0.clone().invert();
  const rel = new THREE.Matrix4().compose(center, new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)).premultiply(S0i);
  model.add(ring); ring.position.copy(center);
  f.sring = { ring, mats, spine, model, rel, mU, t: Math.random() * 10, init: false };
}

export function stepStripeRing(f, dt) {
  const R = f.sring; if (!R) return;
  R.t += dt;
  // 上背現在的姿勢（模型座標）× 綁定時的相對位置 → 圓環該在的位置、方向
  _m.copy(R.model.matrixWorld).invert().multiply(R.spine.matrixWorld).multiply(R.rel); _m.decompose(_p, _q, _s);
  _p.y += Math.sin(R.t * Math.PI * 2 * RING_P.bobHz) * RING_P.bob * R.mU;
  const a = R.init ? 1 - Math.exp(-RING_P.follow * dt) : 1; R.init = true;
  if (R.ring.position.distanceTo(_p) > 0.5 * R.mU) R.ring.position.copy(_p); else R.ring.position.lerp(_p, a);   // 瞬間移位（重新開始）就直接跳過去
  R.ring.quaternion.slerp(_q, a);
  const glow = f.stripe ? f.stripe.u.value * RING_P.glow : 0;
  for (const m of R.mats) m.emissiveIntensity = glow;
}
