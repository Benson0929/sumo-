// 共用零件（2026-12-01 從各頁面搬出來；演算法沒改，畫面和原本一模一樣）
// 鏡頭與調色（電梯、走廊共用，兩段才像同一台攝影機拍的）
import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

// 變形鏡頭光條（Runway 參考）：畫面裡最亮的地方往左右拉出一條細長的藍光
//   taps＝往左右各取幾次樣；jitter＝每個像素錯開取樣位置（長條燈線才不會拉出一條條殘影）
export const FLARE = { amount: 0.6, threshold: 1.0, length: 0.28 };
export function flareShader({ taps = 40, jitter = false } = {}) {
  const N = taps.toFixed(1);
  return {
    uniforms: { tDiffuse: { value: null }, amount: { value: FLARE.amount }, thr: { value: FLARE.threshold }, len: { value: FLARE.length } },
    vertexShader: VERT,
    fragmentShader: `
    uniform sampler2D tDiffuse; uniform float amount, thr, len; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb, s = vec3(0.0);
      float jit = ${jitter ? 'fract(sin(dot(vUv * 1024.0, vec2(12.9898, 78.233))) * 43758.5453)' : '0.0'};
      for (int i = 1; i <= ${taps}; i++) {
        float f = (float(i) - jit) / ${N}, w = pow(1.0 - f, 2.0);
        vec3 a = texture2D(tDiffuse, vUv + vec2(f * len, 0.0)).rgb, b = texture2D(tDiffuse, vUv - vec2(f * len, 0.0)).rgb;
        s += (max(a - thr, 0.0) + max(b - thr, 0.0)) * w;
      }
      float l = dot(s, vec3(0.333));
      gl_FragColor = vec4(c + vec3(0.25, 0.5, 1.0) * l * amount / ${N}, 1.0);
    }`,
  };
}

// 調色（2026-11-27 使用者：整體做成 Runway 那張的畫面）：冷白偏藍、對比稍高、外面的黑維持純黑；紅色（地毯、LED）保留飽和
//   fade＝淡到全黑（0～1）；flash＝畫面微微一白（事件用，0＝沒有）
export const GRADE = { contrast: 1.04, sat: 0.84, redKeep: 1.0, lift: [0.012, 0.02, 0.028], gain: [0.92, 1.0, 1.05], gamma: 1.0 };
export function gradeShader() {
  return {
    uniforms: { tDiffuse: { value: null }, contrast: { value: GRADE.contrast }, sat: { value: GRADE.sat }, redKeep: { value: GRADE.redKeep },
      lift: { value: new THREE.Vector3(...GRADE.lift) }, fade: { value: 0 }, flash: { value: 0 }, gainC: { value: new THREE.Vector3(...GRADE.gain) }, gam: { value: GRADE.gamma }, floorLift: { value: 0 }, hiKeep: { value: 0 } },
    vertexShader: VERT,
    fragmentShader: `
    uniform sampler2D tDiffuse; uniform float contrast, sat, redKeep, gam, fade, flash, hiKeep, floorLift; uniform vec3 lift, gainC; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c += flash * vec3(1.0, 0.97, 0.95);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float red = clamp((c.r - max(c.g, c.b)) * 3.0, 0.0, 1.0);          // 紅色的地方少降飽和
      c = mix(vec3(l), c, mix(sat, 1.0, red * redKeep));
      float keepBlack = smoothstep(0.015, 0.2, l) * (1.0 - red);          // 外面的黑維持純黑；紅色不被冷色調洗淡
      c = mix(c, (c - 0.5) * contrast + 0.5, keepBlack);
      c = pow(max(c, 0.0), vec3(gam));
      vec3 gn = mix(gainC, vec3(1.0), hiKeep * smoothstep(0.3, 0.6, l));   // hiKeep：最亮的地方（發光螢幕）不偏青，預設 0＝不影響
      c = c * gn + lift * (1.0 - c) * keepBlack;                          // 亮部偏冷、暗部微提起帶藍
      c += floorLift * vec3(0.8, 0.95, 1.0) * (1.0 - c) * (1.0 - smoothstep(0.0, 0.25, l));   // floorLift：暗部不死黑（帶一點冷色），預設 0＝不影響
      gl_FragColor = vec4(clamp(c, 0.0, 1.0) * (1.0 - fade), 1.0);       // 淡到全黑
    }`,
  };
}
