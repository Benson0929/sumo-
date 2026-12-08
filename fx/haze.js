// 光柱裡的空氣（2026-12-06 使用者：「光影氛圍」）：頂光照下來的那一柱裡有很淡的霧、飄著灰塵
//   美術規範：霧和灰塵只在光裡（光柱外維持全黑、黑色七成）；光只跟著事件動 → 這裡的光本身不閃，只有灰塵慢慢飄
import * as THREE from 'three';
import { P } from '../game/params.js';

let cone, coneMat, dust, dustMat, built = '';
const N_DUST = 700;

// 光柱：上窄下寬的錐（光板 → 平台），越往中間越濃、越靠近平台越淡（不把紅色洗白）
function buildCone(scene, H, R0, R1) {
  coneMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uK: { value: 0 }, uT: { value: 0 }, uC: { value: new THREE.Color() }, uH: { value: H } },
    vertexShader: `varying vec3 vN, vV, vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uK, uT, uH; uniform vec3 uC; varying vec3 vN, vV, vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        float face = abs(dot(normalize(vN), vV));               // 看穿光柱中間＝穿過的空氣多 → 濃；邊緣薄
        float y = clamp(vW.y / uH, 0.0, 1.0);
        float vert = smoothstep(0.0, 0.35, y) * (1.0 - 0.45 * y); // 貼近平台那段淡掉
        float wisp = 0.65 + 0.35 * n(vec2(atan(vW.z, vW.x) * 3.0 + uT * 0.05, vW.y * 0.25 - uT * 0.08));
        gl_FragColor = vec4(uC * face * face * vert * wisp * uK, 1.0);
      }`,
  });
  cone = new THREE.Mesh(new THREE.CylinderGeometry(R0, R1, H, 48, 1, true), coneMat);
  cone.position.y = H / 2; cone.renderOrder = 5; cone.frustumCulled = false;
  scene.add(cone);
}

// 灰塵：光柱裡的小亮點，慢慢往下飄、左右晃，靠近光柱邊緣就暗掉
function buildDust(scene, H, R1) {
  const pos = new Float32Array(N_DUST * 3), seed = new Float32Array(N_DUST);
  for (let i = 0; i < N_DUST; i++) { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R1; pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = 0.3 + Math.random() * H * 0.6; pos[i * 3 + 2] = Math.sin(a) * r; seed[i] = Math.random(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  dustMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uK: { value: 0 }, uT: { value: 0 }, uC: { value: new THREE.Color() }, uR: { value: R1 }, uH: { value: H }, uPx: { value: 1 } },
    vertexShader: `attribute float seed; uniform float uT, uR, uH, uPx; varying float vA;
      void main(){
        vec3 p = position;
        p.y = mod(p.y - uT * (0.08 + seed * 0.12), uH * 0.6) + 0.3;
        p.x += sin(uT * (0.2 + seed * 0.3) + seed * 40.0) * 0.6; p.z += cos(uT * (0.17 + seed * 0.25) + seed * 23.0) * 0.6;
        float r = length(p.xz) / (uR * (0.45 + 0.55 * p.y / uH));
        vA = (1.0 - smoothstep(0.7, 1.0, r)) * (0.35 + 0.65 * fract(seed * 7.3)) * (0.6 + 0.4 * sin(uT * (0.8 + seed) + seed * 60.0));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (2.0 + seed * 3.5) * uPx * (30.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float uK; uniform vec3 uC; varying float vA;
      void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(uC * vA * uK * (1.0 - d * 2.0), 1.0); }`,
  });
  dust = new THREE.Points(g, dustMat); dust.frustumCulled = false; dust.renderOrder = 6;
  scene.add(dust);
}

// 每格呼叫：t 秒、col 光的顏色（跟頂光一樣）、H 光板高度、R 平台半徑
export function stepHaze(scene, t, col, H, R, pxRatio) {
  const key = H.toFixed(2) + '|' + R.toFixed(2);
  if (key !== built) {
    for (const o of [cone, dust]) if (o) { scene.remove(o); o.geometry.dispose(); o.material.dispose(); }
    buildCone(scene, H, R * 0.62, R * 1.08); buildDust(scene, H, R * 1.0); built = key;
  }
  const hk = P.haze ?? 0, dk = P.dust ?? 0;
  cone.visible = hk > 0.001; dust.visible = dk > 0.001;
  coneMat.uniforms.uK.value = hk * 0.3; coneMat.uniforms.uT.value = t; coneMat.uniforms.uC.value.copy(col);
  dustMat.uniforms.uK.value = dk * 3.0; dustMat.uniforms.uT.value = t; dustMat.uniforms.uC.value.copy(col); dustMat.uniforms.uPx.value = pxRatio;
}
