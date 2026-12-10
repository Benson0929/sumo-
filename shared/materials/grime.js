// 髒污／刮痕／鏽／積灰（2026-12-08 地下室質感）
// 不用 UV：用世界座標做三向投影（triplanar），所以合併過的幾何、方塊、管子都一樣能用，也不會在接縫斷掉。
// 只改材質的顏色／粗糙度／金屬度，不加繪圖次數；同一套 shader，所有材質共用一張 256×256 雜訊貼圖。
//   R＝大片髒污（多層雜訊）  G＝細碎斑點  B＝細刮痕（隨機細線）
import * as THREE from 'three';
import { mulberry, vnoise } from '../tex.js';

let NOISE = null;
function noiseTex() {
  if (NOISE) return NOISE;
  const S = 256, r = mulberry(2026);
  const a = vnoise(S, 4, r), b = vnoise(S, 8, r), c = vnoise(S, 16, r), d = vnoise(S, 32, r), e = vnoise(S, 64, r), f = vnoise(S, 128, r);
  // 刮痕：在畫布上畫很多細短線（會無縫重複：每條線往四個方向各畫一次）
  const sc = document.createElement('canvas'); sc.width = sc.height = S; const g = sc.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.lineCap = 'round';
  for (let i = 0; i < 260; i++) {
    const x = r() * S, y = r() * S, an = (r() < 0.6 ? (r() - 0.5) * 0.5 : r() * Math.PI), L = 6 + r() * 40, w = 0.4 + r() * 0.8;
    g.strokeStyle = `rgba(255,255,255,${0.25 + r() * 0.75})`; g.lineWidth = w;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(an) * L, y + oy + Math.sin(an) * L); g.stroke(); }
  }
  const sd = g.getImageData(0, 0, S, S).data;
  const out = document.createElement('canvas'); out.width = out.height = S; const og = out.getContext('2d'), im = og.createImageData(S, S);
  for (let i = 0; i < S * S; i++) {
    const big = 0.45 * a[i] + 0.27 * b[i] + 0.16 * c[i] + 0.08 * d[i] + 0.04 * e[i];
    const fine = 0.5 * e[i] + 0.5 * f[i];
    im.data[i * 4] = Math.max(0, Math.min(255, (big - 0.5) * 1.8 * 255 + 128));
    im.data[i * 4 + 1] = Math.max(0, Math.min(255, (fine - 0.5) * 2.2 * 255 + 128));
    im.data[i * 4 + 2] = sd[i * 4]; im.data[i * 4 + 3] = 255;
  }
  og.putImageData(im, 0, 0);
  NOISE = new THREE.CanvasTexture(out); NOISE.wrapS = NOISE.wrapT = THREE.RepeatWrapping; NOISE.anisotropy = 4; NOISE.generateMipmaps = true;
  return NOISE;
}

// 預設組合（數字都是 0～1 的「多少」）
//   scale：每公尺重複幾次（越大斑越小）  grime：髒污變暗  dust：朝上的面積灰  scratch：刮痕（金屬會亮、變光滑）
//   rust：鏽斑（暗褐、變粗糙、不反光）  streak：直立面往下流的水痕／鏽水  rustCol：鏽的顏色（線性色，壓得很暗）
export const GRIME = {
  metal:   { scale: 2.2, grime: 0.45, dust: 0.55, scratch: 0.9, rust: 0.35, streak: 0.35 },
  plastic: { scale: 2.6, grime: 0.4,  dust: 0.7,  scratch: 0.5, rust: 0,    streak: 0.2 },
  rusty:   { scale: 2.0, grime: 0.5,  dust: 0.4,  scratch: 0.5, rust: 0.75, streak: 0.45 },
  wall:    { scale: 0.7, grime: 0.4,  dust: 0,    scratch: 0.35, rust: 0.3, streak: 0.6 },
  pipe:    { scale: 1.2, grime: 0.4,  dust: 0.45, scratch: 0.3, rust: 0.4,  streak: 0.3 },
  cable:   { scale: 3.0, grime: 0.25, dust: 0.45, scratch: 0.2, rust: 0,    streak: 0 },
  glass:   { scale: 3.0, grime: 0.15, dust: 0.5,  scratch: 0.6, rust: 0,    streak: 0.2 },
};

export function applyGrime(mat, p) {
  if (!mat || mat.userData.grime) return mat;
  mat.userData.grime = true;
  const P = { scale: 2, grime: 0, dust: 0, scratch: 0, rust: 0, streak: 0, rustCol: [0.035, 0.018, 0.011], dustCol: [0.06, 0.06, 0.057], ...p };
  const uni = {
    gTex: { value: noiseTex() },
    gA: { value: new THREE.Vector4(P.scale, P.grime, P.dust, P.scratch) },
    gB: { value: new THREE.Vector2(P.rust, P.streak) },
    gRust: { value: new THREE.Color().setRGB(...P.rustCol, THREE.LinearSRGBColorSpace) },
    gDust: { value: new THREE.Color().setRGB(...P.dustCol, THREE.LinearSRGBColorSpace) },
  };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, rr) => {
    if (prev) prev(sh, rr);
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGW; varying vec3 vGN;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vGW = (modelMatrix * vec4(transformed, 1.0)).xyz; vGN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vGW; varying vec3 vGN;
uniform sampler2D gTex; uniform vec4 gA; uniform vec2 gB; uniform vec3 gRust; uniform vec3 gDust;
float gDustM = 0.0, gRustM = 0.0, gScrM = 0.0, gN = 0.5;
vec3 gTri(vec3 p, vec3 n, float s) {
  vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x + w.y + w.z + 1e-5);
  return texture2D(gTex, p.zy * s).rgb * w.x + texture2D(gTex, p.xz * s).rgb * w.y + texture2D(gTex, p.xy * s).rgb * w.z;
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 n = normalize(vGN);
  vec3 A = gTri(vGW, n, gA.x), B = gTri(vGW + 17.3, n, gA.x * 3.7);
  gN = A.r * 0.65 + B.r * 0.35;
  float fine = B.g;
  gScrM = max(A.b, B.b * 0.8) * gA.w;
  float side = 1.0 - abs(n.y);
  // 直立面：往下流的痕（x、z 方向密、y 方向拉很長）
  float st = texture2D(gTex, vec2((vGW.x + vGW.z) * gA.x * 2.3, vGW.y * gA.x * 0.18)).g;
  float streak = smoothstep(0.5, 0.85, st) * side * gB.y;
  // 髒污：大片暗斑＋細碎斑點
  diffuseColor.rgb *= 1.0 - gA.y * (0.75 * smoothstep(0.35, 0.85, gN) + 0.25 * smoothstep(0.55, 0.9, fine));
  diffuseColor.rgb *= 1.0 - 0.6 * streak;
  // 鏽：髒污最重的地方長出暗褐色的鏽，邊緣有細碎斑
  gRustM = gB.x * smoothstep(0.58, 0.78, gN + 0.15 * (fine - 0.5) + 0.25 * streak);
  diffuseColor.rgb = mix(diffuseColor.rgb, gRust * (0.7 + 0.6 * fine), gRustM);
  // 積灰：朝上的面，斑斑駁駁
  gDustM = gA.z * smoothstep(0.55, 0.95, n.y) * smoothstep(0.25, 0.7, fine * 0.6 + gN * 0.4);
  diffuseColor.rgb = mix(diffuseColor.rgb, gDust, gDustM * 0.85);
  // 刮痕：底下的金屬／塑膠被刮亮一點
  diffuseColor.rgb += gScrM * 0.025 * (1.0 - gRustM);
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = clamp(roughnessFactor + (gN - 0.5) * 0.3 * gA.y + gDustM * 0.45 + gRustM * 0.5 - gScrM * 0.35, 0.05, 1.0);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
  metalnessFactor *= 1.0 - 0.85 * gRustM - 0.6 * gDustM;`);
  };
  mat.customProgramCacheKey = () => 'grime';
  mat.needsUpdate = true;
  return mat;
}
