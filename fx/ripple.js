// 肌肉衝擊波（2026-12-06 打擊特效重做）：拳頭打中的地方肉先凹下去，接著一圈波紋往外擴散、慢慢平息
//   寫實的素材取代發光圖形；超大肌肉的鬥士被打時「肉在晃」，荒謬又有打擊感
//   做法：角色材質的頂點著色器裡，依「離命中點多遠、命中後幾秒」把表面沿法線推出／壓進去（不多畫任何東西）
//   時間用真實時間：停格時畫面凍住，但肉的波紋照樣在跑（像大亂鬥停格時命中火花還在動）
import * as THREE from 'three';
import { P } from '../game/params.js';

let platform;
const _w = new THREE.Vector3();
export function bindRipple(o) { ({ platform } = o); }

// 每個角色一組（命中點、命中後經過時間、強度）
function uni(f) { return (f.rip ??= { uHitP: { value: new THREE.Vector3(0, -99, 0) }, uHitT: { value: 9 }, uHitK: { value: 0 }, t0: -99 }); }

export function addRipple(f, mat) {
  const U = uni(f), prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uHitP = U.uHitP; sh.uniforms.uHitT = U.uHitT; sh.uniforms.uHitK = U.uHitK;
    sh.vertexShader = 'uniform vec3 uHitP; uniform float uHitT, uHitK;\n' + sh.vertexShader.replace('#include <skinning_vertex>', `#include <skinning_vertex>
      if (uHitK > 0.001) {
        vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz;
        float d = distance(wp, uHitP), tt = uHitT;
        float ring = exp(-pow((d - tt * 2.4) / 0.09, 2.0));            // 往外跑的一圈（每秒約 2.4 公尺）
        float dent = exp(-pow(d / 0.13, 2.0)) * exp(-tt * 18.0);       // 打中的那一點先凹下去
        float wob = sin(d * 30.0 - tt * 55.0) * exp(-pow(d / 0.35, 2.0)); // 附近的肉跟著抖
        float amp = uHitK * exp(-tt * 4.5);
        float disp = (ring * 0.028 - dent * 0.06 + wob * 0.008) * amp;   // 公尺
        transformed += normalize(objectNormal) * disp / max(1e-5, length(modelMatrix[0].xyz));
      }`);
  };
  mat.customProgramCacheKey = () => prevKey() + '|rip1';
  mat.needsUpdate = true;
}

// 命中：x, y, z 是平台座標（跟特效一樣），k = 0～1 的力道
export function rippleHit(f, x, y, z, k) {
  const U = uni(f); platform.localToWorld(_w.set(x, y, z));
  U.uHitP.value.copy(_w); U.t0 = performance.now() / 1000; U.uHitK.value = (P.ripple ?? 1) * (0.35 + 0.65 * k); U.uHitT.value = 0;
}
// 每格：更新經過時間；跑完就關掉（著色器裡直接跳過）
export function stepRipple(fighters) {
  const now = performance.now() / 1000;
  for (const f of fighters) { const U = f.rip; if (!U) continue; U.uHitT.value = now - U.t0; if (U.uHitT.value > 1.2) U.uHitK.value = 0; }
}
