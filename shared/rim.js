// 輪廓光（2026-12-06 使用者：「光影氛圍」）：角色邊緣一圈亮邊，讓人從黑底裡跳出來
//   美術規範：鬥士可以另加輪廓光／補光（2026-11-20 使用者）；場景其他東西不加
//   做法：材質著色器裡加一項「越靠近輪廓越亮、上半身比下半身亮（光從頂上來）」，不多一盞燈，幾乎不花效能
import * as THREE from 'three';

export const RIM = { uRimK: { value: 0.6 }, uRimC: { value: new THREE.Color(1, 0.95, 0.88) } };

export function addRim(mat) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uRimK = RIM.uRimK; sh.uniforms.uRimC = RIM.uRimC;
    sh.fragmentShader = 'uniform float uRimK; uniform vec3 uRimC;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
      {
        vec3 vd = normalize(vViewPosition);
        float fr = pow(1.0 - clamp(dot(normal, vd), 0.0, 1.0), 3.0);
        vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        float top = clamp(dot(normal, upV) * 0.6 + 0.55, 0.0, 1.0);
        outgoingLight += uRimC * fr * top * uRimK;
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'rim1';
  mat.needsUpdate = true;
  return mat;
}
