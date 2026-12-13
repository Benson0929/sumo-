// 刀光（移植自 Unity「Free Slash VFX」by MaykerStudio，Standard Unity Asset Store EULA：只能做進遊戲裡用，不能單獨散布素材）
//   2026-12-07 使用者：照白色煙版做，最濃大約到基準第 10–13 格（不用超級密）；另外要「光」與「透明空間模糊」兩種質感（原本是透明水流，使用者改成空間模糊）
//   基準：dev/slashvfx_ref/（Unity 原版 60fps 連續畫格）；對照頁：dev/slashvfx.html?compare
//   原版拆成幾層（數值都是從 Unity 直接讀出來的）：
//     主體月牙 main：Slash 著色器（主紋理沿 u 位移 → 月牙由尾往頭縮短；溶解雜訊捲動；漸層遮罩 × 數值雜訊）
//     閃邊 edge：Slash World 著色器（只活 0.2 秒；把背後畫面扭曲一點 + 加一層藍噪點亮邊）
//     煙絲 smoke（煙版）：50 團煙球（Trail 著色器，透明度＝裂紋 × 遮罩），延遲 0.1 秒從半圓邊往外飄
//     光點 sparks（光版）：100 顆小水滴形光點，從月牙表面冒出、繞圈、往下掉
//   座標：資料都是 Unity 空間（左手），轉成 three（右手）＝ z 取負：M_three = S·M_unity·S，S = diag(1,1,-1)
import * as THREE from 'three';

const BASE = new URL('../assets/fx/slashvfx/', import.meta.url).href;
const S = new THREE.Matrix4().makeScale(1, 1, -1);

// ── Unity 的數學 ──
const GLSL_COMMON = `
  uint hashTchou(uvec2 v){ v.y ^= 1103515245u; v.x += v.y; v.x *= v.y; v.x ^= v.x >> 5u; v.x *= 0x27d4eb2du; return v.x; }
  float hash21(vec2 i){ uvec2 v = uvec2(ivec2(round(i))); return float(hashTchou(v) >> 8u) * (1.0 / float(0x00ffffff)); }
  float valueNoise(vec2 uv){
    vec2 i = floor(uv), f = fract(uv); f = f * f * (3.0 - 2.0 * f);
    float r0 = hash21(i), r1 = hash21(i + vec2(1,0)), r2 = hash21(i + vec2(0,1)), r3 = hash21(i + vec2(1,1));
    return mix(mix(r0, r1, f.x), mix(r2, r3, f.x), f.y);
  }
  float simpleNoise(vec2 uv, float scale){
    return valueNoise(uv * scale) * 0.125 + valueNoise(uv * scale * 0.5) * 0.25 + valueNoise(uv * scale * 0.25) * 0.5;
  }
  vec2 rotDeg(vec2 uv, vec2 c, float deg){
    float r = radians(deg), s = sin(r), co = cos(r); uv -= c;
    return vec2(uv.x * co + uv.y * s, -uv.x * s + uv.y * co) + c;
  }`;
const MESH_VS = `
  out vec2 vUv;
  void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// 主體月牙（Slash 著色器）：顏色 = 背景×c + c（c = _Color × 粒子顏色），透明度 = 主紋理 × 溶解 × 遮罩
const _flat = new THREE.Matrix4(), _dn = new THREE.Vector3(0, -1, 0);
const MAIN_FS = `
  precision highp float; precision highp int;
  uniform sampler2D tMain, tDiss, tMask;
  uniform float uTime, uAge, uOpacity, uVA, uSmooth;   // uAge = 粒子年齡 0..1（custom1.xy 都等於它）
  uniform vec3 uCol, uBg, uCoreCol, uDarkCol;
  uniform float uRim, uRimPx, uRimSide; uniform vec3 uRimCol;   // uRim > 0：實心刀光外緣一圈固定像素寬的細線（2026-12-13 CORVUS：黑＋咖啡色刀光要「很細微的白邊」才看得出來）
  uniform float uMetalBand;   // 反光帶強度（1 = 熔金原本那條亮帶；CORVUS 的黑咖啡不要亮帶 → 0）
  uniform float uMetal; uniform vec3 uMetalDark, uMetalLight;   // uMetal > 0：熔金（2026-12-08 鬥士二對比 B）—— 不透明、用畫面上的厚度起伏算假反光
  uniform float uCore, uDark, uShadow;   // uShadow > 0：這是壓在地板上的影子那一份（只輸出深色）   // 自己加的（0 = 原版）：uCore 中心白熱、uDark 外緣深色描邊（在紅地板上把刀光切出來）
  in vec2 vUv; out vec4 outColor;
  ${GLSL_COMMON}
  void main(){
    // uSmooth（自己加的，0 = 原版）：主紋理取模糊一點的層級 → 條紋變柔；碎邊（溶解、雜訊遮罩）減弱 → 邊緣圓潤
    float mainR = texture(tMain, clamp(vUv + vec2(uAge, 0.0), 0.0, 1.0), uSmooth * 3.0).r;
    float a = uVA * clamp(mainR * uOpacity, 0.0, 1.0);
    float d = 1.0 - texture(tDiss, vUv + vec2(fract(-uTime), 0.0)).r;
    float diss = clamp(d * (1.0 - uAge) + step(uAge, d), 0.0, 1.0);
    diss = mix(diss, 1.0 - smoothstep(0.6, 1.0, uAge), uSmooth);
    float maskR = texture(tMask, vUv).r;
    float n = simpleNoise(vUv + vec2(fract(uTime), 0.0), 30.0);
    float m2 = texture(tMask, vec2(maskR * n)).r;
    m2 = mix(m2, smoothstep(0.0, 0.35, maskR), uSmooth);
    float shape = a * diss * m2;
    vec3 col = mix(uCol, uCoreCol, uCore * smoothstep(0.45, 0.9, mainR));
    float rim = uDark * smoothstep(0.01, 0.08, shape) * (1.0 - smoothstep(0.15, 0.4, shape));   // 只在最外圈的淡邊，不滲進中間
    col = mix(col, uDarkCol, rim);
    outColor = vec4(uBg * col + col, clamp(shape + rim * 0.8, 0.0, 1.0));
    if (uMetal > 0.0) {
      // 熔金（2026-12-08 使用者選 B；第二版：反光改成大塊平滑，不要像火）
      //   形狀：月牙橫切面當成一條圓管（中間鼓、兩緣薄），只疊一點點很糊的主紋理流紋 → 畫面上求斜率當法線
      //   反光：假的環境（上亮下暗的漸層＋一條很亮的地平線反光帶）—— 液態金屬看起來像「把周圍反射成幾道大色塊」
      float tube = sin(3.14159 * clamp(vUv.y / 0.8, 0.0, 1.0));
      float flow = textureLod(tMain, clamp(vUv + vec2(uAge, 0.0), 0.0, 1.0), 5.0).r;
      float h = tube * 0.85 + flow * 0.15;
      vec3 nrm = normalize(vec3(-dFdx(h) * 18.0, -dFdy(h) * 18.0, 1.0));      // 畫面上的斜率當法線
      vec3 r = reflect(vec3(0.0, 0.0, -1.0), nrm);                          // 視線反射到哪（畫面座標，y 往上）
      float env = smoothstep(-0.35, 0.55, r.y);                              // 上亮下暗（暗部用中古銅 uMetalDark，不會黑成影子）
      float band = exp(-pow((r.y - 0.18) / 0.07, 2.0));                      // 一條亮的反光帶（像擂台正上方的燈）
      vec3 gold = mix(uMetalDark * 0.6, uMetalLight, env);
      gold += vec3(1.0, 0.93, 0.75) * band * 1.4 * uMetalBand;
      gold = mix(gold, uMetalDark * 0.5, pow(1.0 - tube, 3.0) * 0.4);         // 兩緣收暗，看得出厚度
      float aM = smoothstep(0.08, 0.25, shape) * (1.0 - smoothstep(0.74, 0.8, vUv.y));   // 外形照原本的月牙（尾巴有流紋）；最外圈凸起的邊不畫
      outColor = vec4(gold * uMetal, aM);
      if (uRim > 0.0) {   // 細白邊：沿著外形的等高線畫一條固定像素寬的線（跟刀光大小、鏡頭遠近無關，永遠一樣細）
        //   用整個外形（aM：含外弧那道截斷）的 0.5 等高線 → 外弧、內弧、尾巴都有線（只用 shape 的話外弧沒有線）
        float e = abs(aM - 0.5) / max(fwidth(aM), 1e-4);
        float line = (1.0 - smoothstep(uRimPx * 0.5, uRimPx, e)) * uRim * mix(1.0, smoothstep(0.6, 0.74, vUv.y), uRimSide);   // uRimSide 1：只留外弧（刀鋒）那一道
        outColor = vec4(mix(outColor.rgb, uRimCol, line), max(aM, line));
      }
    }
    if (uShadow > 0.0) {   // 影子：主紋理做大範圍平均（很糊）→ 一塊柔軟的暗影，不帶刀光的條紋
      vec2 uv0 = vUv + vec2(uAge, 0.0); float acc = 0.0;
      for (int i = -3; i <= 3; i++) for (int j = -2; j <= 2; j++)
        acc += texture(tMain, clamp(uv0 + vec2(float(i) * 0.04, float(j) * 0.08), 0.0, 1.0)).r;
      acc /= 35.0;
      float band = pow(sin(3.14159 * clamp(vUv.y / 0.82, 0.0, 1.0)), 1.5);   // 內外兩緣都淡掉（不要網格的硬邊）
      float sa = smoothstep(0.02, 0.4, acc) * band * (1.0 - smoothstep(0.5, 1.0, uAge));
      outColor = vec4(uDarkCol * 0.6, min(sa * uShadow, 0.6));
    }
  }`;

// 閃邊（Slash World 著色器）：顏色 = 背景 + 藍噪點 × 粒子顏色 × 3；透明度 = 粒子透明度
//   原版的「背景」是扭曲過的畫面（折射）；在這裡先用 uBg，接進遊戲時再換成畫面副本
const EDGE_FS = `
  precision highp float;
  uniform sampler2D tEdge; uniform float uOff, uVA, uPow; uniform vec3 uCol, uBg;
  in vec2 vUv; out vec4 outColor;
  void main(){
    vec4 t = texture(tEdge, clamp(vUv + vec2(uOff, 0.0), 0.0, 1.0));
    outColor = vec4(t.rgb * uCol * uPow * uVA, 1.0);   // 加亮（＝原版的「背後畫面 + 亮邊」，先不做折射）
  }`;

// 煙絲（Trail 著色器；_Strech/_StrechY = 1、_DistortionPower = 0 → 位移恆為 (1,1)）
const SMOKE_VS = `
  in vec4 aCol;
  out vec2 vUv; out vec4 vCol;
  void main(){ vUv = uv; vCol = aCol; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`;
const SMOKE_FS = `
  precision highp float; precision highp int;
  uniform sampler2D tTex, tMask;
  uniform float uTime, uTexPow; uniform vec3 uFront;
  in vec2 vUv; in vec4 vCol; out vec4 outColor;
  ${GLSL_COMMON}
  void main(){
    vec2 uv = rotDeg(vUv, vec2(0.5), 90.0) + vec2(1.0) + vec2(0.0, fract(uTime));
    vec4 tex = texture(tTex, uv);
    vec3 col = uFront * pow(tex.rgb, vec3(uTexPow)) * vCol.rgb;
    float m = texture(tMask, rotDeg(vUv, vec2(0.5), 90.0)).r;
    outColor = vec4(col, tex.r * m * vCol.a);       // 透明度＝裂紋 × 遮罩 × 粒子透明度
  }`;

// 光點（Trail 著色器，拉長的面向鏡頭小片；水滴貼圖、_TexPower 0.001 ≈ 實心）
const SPARK_VS = `
  in vec3 aPos; in vec3 aVel; in vec2 aSize;        // aSize = (寬, 透明度)
  in float aTint;                                   // 0 = sparkFront2（深色）→ 1 = sparkFront（亮色）；沒設 sparkFront2 時兩個一樣
  out vec2 vUv; out float vA; out float vT;
  uniform float uStretch;
  void main(){
    vUv = uv; vA = aSize.y; vT = aTint;
    vec4 c = modelViewMatrix * vec4(aPos, 1.0);
    vec3 v = (modelViewMatrix * vec4(aVel, 0.0)).xyz;
    vec2 dir = length(v.xy) > 1e-5 ? normalize(v.xy) : vec2(0.0, 1.0);
    float len = aSize.x * (1.0 + length(v.xy) * uStretch / max(aSize.x, 1e-4));
    vec2 side = vec2(-dir.y, dir.x);
    c.xy += side * position.x * aSize.x + dir * position.y * len;
    gl_Position = projectionMatrix * c;
  }`;
const SPARK_FS = `
  precision highp float;
  uniform sampler2D tTex; uniform vec3 uFront, uFront2; uniform float uShard, uDrop, uClock;
  in vec2 vUv; in float vA; in float vT; out vec4 outColor;
  ${GLSL_COMMON}
  float edgeFn(vec2 p, vec2 a, vec2 b){ return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x); }
  void main(){
    vec4 t = texture(tTex, rotDeg(vUv, vec2(0.5), -90.0));
    vec3 c = mix(uFront2, uFront, vT);
    float a = t.r * vA;
    if (uShard > 0.0) {   // 金屬碎片（對比 C）：每片一個不規則三角形，翻轉時一閃一閃反光
      float r1 = fract(vT * 91.7), r2 = fract(vT * 37.3), r3 = fract(vT * 13.9);
      vec2 A = vec2(0.05 + 0.3 * r1, 0.02), B = vec2(0.95, 0.15 + 0.5 * r2), C = vec2(0.1 + 0.5 * r3, 0.98);
      float e0 = edgeFn(vUv, A, B), e1 = edgeFn(vUv, B, C), e2 = edgeFn(vUv, C, A);
      float inside = step(0.0, e0) * step(0.0, e1) * step(0.0, e2) + step(e0, 0.0) * step(e1, 0.0) * step(e2, 0.0);
      float glint = 0.5 + 0.5 * sin(vT * 60.0 + uClock * (14.0 + 10.0 * r2));
      c = mix(uFront2, uFront, glint) + vec3(1.0, 0.9, 0.6) * pow(glint, 12.0) * 1.2;
      a = inside * step(0.01, vA);
    }
    if (uDrop > 0.0) {    // 熔金液滴（對比 B）：實心，上緣一點亮光
      float body = smoothstep(0.35, 0.6, t.r);
      c = mix(uFront2, uFront, 0.6 + 0.4 * smoothstep(0.3, 0.9, vUv.x)) + vec3(1.0, 0.92, 0.7) * smoothstep(0.75, 0.95, vUv.x) * 0.8;
      a = body * step(0.01, vA);
    }
    outColor = vec4(c, a);
  }`;

// 透明空間模糊版（自己設計，原版沒有）：完全透明、沒有顏色、沒有亮邊；
//   月牙經過的地方，背後畫面沿月牙弧線方向被「拖長、抹開」（像動態模糊），再加一點點泛白
//   tScene = 不含刀光的畫面副本（線性色），uRes = 畫面像素大小；uLen = 拖長長度（畫面高度的比例）
const BLUR_FS = `
  precision highp float; precision highp int;
  uniform sampler2D tMain, tDiss, tMask, tScene;
  uniform float uTime, uAge, uOpacity, uVA, uLen, uHaze, uTintK;
  uniform vec2 uRes; uniform vec3 uTint;
  in vec2 vUv; out vec4 outColor;
  ${GLSL_COMMON}
  void main(){
    float a = uVA * clamp(texture(tMain, clamp(vUv + vec2(uAge, 0.0), 0.0, 1.0)).r * uOpacity, 0.0, 1.0);
    float d = 1.0 - texture(tDiss, vUv + vec2(fract(-uTime), 0.0)).r;
    float diss = clamp(d * (1.0 - uAge) + step(uAge, d), 0.0, 1.0);
    float maskR = texture(tMask, vUv).r;
    float n = simpleNoise(vUv + vec2(fract(uTime), 0.0), 30.0);
    float m2 = texture(tMask, vec2(maskR * n)).r;
    float s = a * diss * m2;
    vec2 du = vec2(dFdx(vUv.x), dFdy(vUv.x));                 // 月牙弧線（uv 的 u）在畫面上的方向
    vec2 dir = length(du) > 1e-7 ? normalize(du) : vec2(1.0, 0.0);
    float L = uLen * uRes.y * s;
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 24; i++) {
      float k = float(i) / 23.0 - 0.5;
      acc += texture(tScene, clamp((gl_FragCoord.xy + dir * k * L) / uRes, 0.0, 1.0)).rgb;
    }
    acc /= 24.0;
    vec3 col = mix(acc, acc * uTint, uTintK);                  // 染色（藍色半透明）：被抹開的背後乘上顏色
    col += uHaze * mix(vec3(1.0) - acc, uTint, uTintK);        // 一點點泛白／泛色
    outColor = vec4(col, clamp(s * 1.5, 0.0, 1.0));
  }`;

function meshFromJson(j) {
  const g = new THREE.BufferGeometry();
  const p = new Float32Array(j.pos), n = new Float32Array(j.nrm);
  for (let i = 2; i < p.length; i += 3) { p[i] = -p[i]; n[i] = -n[i]; }   // Unity → three
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(j.uv), 2));
  g.setIndex(j.idx);
  g.userData.unity = j;                                  // 保留原始資料（光點從表面取點用）
  return g;
}
// Unity 的 Euler（度）＋位置＋縮放 → three 的矩陣
function unityTRS(pos, eulerDeg, scale, out = new THREE.Matrix4()) {
  const e = new THREE.Euler(...eulerDeg.map(THREE.MathUtils.degToRad), 'YXZ');
  out.compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(e), new THREE.Vector3(...(Array.isArray(scale) ? scale : [scale, scale, scale])));
  return out.premultiply(S).multiply(S);
}
// 只算 Unity 空間的矩陣（不轉換），粒子模擬用
function unityMat(pos, eulerDeg, scale) {
  const e = new THREE.Euler(...eulerDeg.map(THREE.MathUtils.degToRad), 'YXZ');
  return new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(e), new THREE.Vector3(scale, scale, scale));
}

// 可調弧長／粗細的月牙（照 Unity 模型的結構重建）
//   Unity 的模型：一個 270° 的環（u 0.008→0.992 對到 0°→-270°），兩層：
//     平面環 v 0.005（半徑 0.366）→ v 0.798（半徑 0.725）＋ 一條凸起的邊 v 0.826／0.912／0.999（半徑 0.652／0.688／0.652，z -0.032／0／0.032）
//   主紋理在 u 方向只亮一段（約 170°），所以「看得到的弧長」跟環的總角度成正比：總角度 = 270 × 弧長 / 170
//   arc = 看得到的弧長（度）；thick = 粗細倍數（1 = 原版；內緣往內／往外推）
const RING_ROWS = [[0.005, 0.366, 0, 0.008], [0.798, 0.725, 0, 0.008], [0.826, 0.652, -0.032, 0], [0.912, 0.688, 0, 0], [0.999, 0.652, 0.032, 0]];
const ringCache = new Map();
export function ringGeometry(arc = 170, thick = 1) {
  const key = arc + '_' + thick; if (ringCache.has(key)) return ringCache.get(key);
  const S = 270 * arc / 170, N = Math.max(24, Math.ceil(S / 11.25));
  // 粗細：從外緣往內加寬（大小不變）；寬到內緣碰到中心時，外緣往外推、再整個縮回原本的外半徑
  //   2026-12-07 試過「往外長大」（出拳三倍粗）→ 使用者：太大，改回
  const R0 = Math.max(0.725, 0.05 + (0.725 - 0.366) * thick), K = 0.725 / R0;
  const pos = [], uv = [], idx = [];
  for (const [v, r, z, du] of RING_ROWS) {
    const rr = (R0 - (0.725 - r) * thick) * K;
    for (let i = 0; i <= N; i++) {
      const f = i / N, u = du + (1 - 2 * du) * f, th = -S * f * Math.PI / 180;
      pos.push(rr * Math.sin(th), -rr * Math.cos(th), z); uv.push(u, v);
    }
  }
  const row = k => k * (N + 1);
  for (const [a, b] of [[0, 1], [2, 3], [3, 4]]) for (let i = 0; i < N; i++) {
    const p = row(a) + i, q = row(b) + i; idx.push(p, q, p + 1, p + 1, q, q + 1);
  }
  const g = meshFromJson({ pos, nrm: new Array(pos.length).fill(0), uv, idx });
  ringCache.set(key, g); return g;
}
// 看得到的那段月牙，中心在 three 空間的哪個角度（0 = +z，正值往 +x）：原版 170° 時約 -106°，跟弧長成比例
export const ringCenterDeg = (arc = 170) => -22 - 0.311 * (270 * arc / 170);

// 每招的刀光樣子（2026-12-07 使用者同意的表：越用力、掃得越開 → 越大、越長；size 是倍數，stretch = 前後拉長、左右壓扁；tilt = 覆寫 fx/slash.js 裡弧面立起的角度）
export const SLASH_MOVES = {
  jab1:     { label: '輕拳 1', size: 0.6, arc: 90, thick: 1.0, h: 1.45, fwd: 0.4, tilt: 12 },   // h：刀光高度（公尺，再乘角色身高倍率）；原本 1.1 在腰部，鬥士一身體大，刀光被身體擋住只剩一條線 → 抬到拳頭高度     // 2026-12-07 使用者：出拳的粗一點（0.6 → 1.0）；試過三倍粗太大，改回 1.0；fwd：圓心往前推 0.4 公尺，刀光才會在拳頭前面、不被身體吃掉
  jab2:     { label: '輕拳 2', size: 0.6, arc: 90, thick: 1.0, h: 1.45, fwd: 0.4, tilt: -12 },   // tilt：原本斜 38 度，鏡頭在高處往下看時剛好側對鏡頭、只剩一條線 → 放平到 12 度，從上面看是一片弧
  clashA:   { label: '12 連擊（左拳）', size: 0.6, arc: 90, thick: 1.0, h: 1.45, fwd: 0.4, tilt: -12 },   // 2026-12-07 使用者：12 連擊的每一拳也加（跟輕拳一樣）
  clashB:   { label: '12 連擊（右拳）', size: 0.6, arc: 90, thick: 1.0, h: 1.45, fwd: 0.4, tilt: 12 },
  kickA:    { label: '12 連踢（左腳）', size: 0.7, arc: 100, thick: 1.0, h: 1.3, fwd: 0.4 },   // 鬥士二踢的 12 連擊（2026-12-08）：弧立起來（tilt 照 fx/slash.js 的 SHAPE）
  kickB:    { label: '12 連踢（右腳）', size: 0.7, arc: 100, thick: 1.0, h: 1.4, fwd: 0.4 },
  kickFin:  { label: '12 連踢（最後一腳）', size: 1.0, arc: 150, thick: 1.15, h: 1.3, fwd: 0.4 },
  clashFin: { label: '12 連擊（最後一下）', size: 1.0, arc: 150, thick: 1.15, h: 1.45, fwd: 0.4, tilt: 12 },   // 2026-12-07 使用者：最後一下特效大一點（一般拳 0.6／90° → 1.0／150°）
  jab3:     { label: '連段第三下', size: 0.85, arc: 150, thick: 1.1 },  // 0.85 → 1.1（試過三倍 3.3 太大，改回）
  dash:     { label: '突進', size: 1.0, arc: 150, thick: 0.85, stretch: [1.3, 0.8] },
  getupAtk: { label: '起身攻擊', size: 0.75, arc: 140, thick: 0.6 },
  strong:   { label: '重擊', size: 1.2, arc: 220, thick: 1.15 },
  upSpec:   { label: '上升技（直立往上）', size: 1.0, arc: 200, thick: 0.85 },
  slam:     { label: '下墜重擊（直立往下）', size: 1.5, arc: 300, thick: 1.15, keepArc: true },   // 2026-12-07 使用者：跳＋L 垂下來的特效加大（1.0 → 1.5）；之後：只有半圈，應該要整圈 → arc 180 → 300（同空中迴旋踢，330 會頭尾疊在一起）；keepArc：不乘角色體型的弧長倍率（鬥士一 ×0.75 會又變回半圈多）
  air:      { label: '空中迴旋踢', size: 1.2, arc: 300, thick: 0.85, tilt: 0 },   // tilt 0：橫向一圈（2026-12-07 使用者：跳＋J 應該是橫的，不是直的）   // 設 300：實際看得到的會比設定長一點，330 會頭尾疊在一起
};

// 每個角色的刀光體型（乘在上面那張表上）
//   2026-12-07 使用者：紅色刀光細長像揮刀，鬥士一很魁武 → 要胖一點；先選 C（加粗 ×1.6、opacity 2.5、弧 ×0.85）
//   之後：「後面散開的粒子減少，這隻角色的調性不適合；再肥厚圓潤一點」→ 選 B：加粗 ×2.2、弧 ×0.75、身體實心（opacity 4）、粒子 100 → 20
//   thick／arc／size 乘在每招的表上；opt 直接蓋過刀光的參數（只對光版有效的參數在空間模糊版會被忽略）
export const SLASH_BUILD = {
  heavy: { thick: 2.2, arc: 0.75, opt: { opacity: 4, sparkCount: 20 } },
  // 鬥士二（刺蝟頭）：2026-12-07 使用者選 B「細長月牙＋往外炸的綠色尖片」（A 只有尖片沒選）；角色模型接進來時在 CHAR_SPEC 寫 slash: 'f2'
  f2: { thick: 0.8, opt: null },
};

let assets = null;
export async function loadSlashVfx() {
  if (assets) return assets;
  const tl = new THREE.TextureLoader();
  const tex = (f, wrap) => new Promise(r => tl.load(BASE + f, t => {
    t.wrapS = t.wrapT = wrap; t.colorSpace = THREE.SRGBColorSpace;   // Unity 匯入設定都是 sRGB
    t.anisotropy = 4; r(t);
  }));
  const C = THREE.ClampToEdgeWrapping, R = THREE.RepeatWrapping;
  const [main, diss, grad4, crack, grad2, edge, drop, mSlash, mSmoke] = await Promise.all([
    tex('main_swirl.png', C), tex('dissolve_noise.png', R), tex('mask_grad4.png', C),
    tex('smoke_crack.png', R), tex('mask_grad2.png', C), tex('edge_bluenoise.png', C), tex('spark_droplet.png', C),
    fetch(BASE + 'mesh_slash.json').then(r => r.json()), fetch(BASE + 'mesh_smoke.json').then(r => r.json()),
  ]);
  assets = { main, diss, grad4, crack, grad2, edge, drop, gSlash: meshFromJson(mSlash), gSmoke: meshFromJson(mSmoke) };
  return assets;
}

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const lerp = (a, b, t) => a + (b - a) * t;
function keys(k, t) {                                    // [[時間, 值], ...] 線性內插
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (t <= k[i][0]) {
    const [t0, v0] = k[i - 1], [t1, v1] = k[i]; return lerp(v0, v1, (t - t0) / (t1 - t0));
  }
  return k[k.length - 1][1];
}
const srgbToLin = c => new THREE.Color(...c).convertSRGBToLinear();

// ── 三種質感的預設值（煙、光是 Unity 原版的數值；空間模糊是自己設計的）──
const COMMON = {
  life: 0.5, mainScale: 2, mainEuler: [90, 0, 0], colorHDR: 8.574, opacity: 5.32,
  mainFade: [[0, 1], [0.65, 1], [1, 0]],
  edgeLife: 0.2, edgeEuler: [90, 0, -25.44], edgeOffset: 0.68, edgePow: 3,
};
// 鬥士一的刀光顏色：暗紅（使用者選 B、再偏粉一點）上面疊加原本的亮粉 50%（2026-12-07 使用者）
const F1_DARK = [0.6, 0.02, 0.14], F1_PINK = [1.0, 0.18, 0.28], F1_PINK_MIX = 0.5;
const F1_RED = F1_DARK.map((d, k) => d + (F1_PINK[k] - d) * F1_PINK_MIX);   // = [0.8, 0.1, 0.21]
// 鬥士二（刺蝟頭）：同一套刀光（使用者：不要重做特效，用刀光來改），月牙＋細長尖片往外炸（2026-12-07 使用者選 B）
//   顏色：2026-12-08 新造型沒有綠色 → 使用者改成金色（配金墨鏡、金手套、金飾）。配色公式同鬥士一：深古銅為底、疊亮金一半；尖片深淺不一
//   舊的綠色：深綠 [0.03, 0.28, 0.07]、萊姆綠 [0.62, 0.95, 0.12]
export const F2_DARK = [0.30, 0.13, 0.01], F2_LIGHT = [1.0, 0.78, 0.22];
export const F2_GOLD = F2_DARK.map((d, k) => d + (F2_LIGHT[k] - d) * 0.5);
export const F2_OPT = {
  mainColor: F2_GOLD, edgeColor: F2_GOLD,
  sparkCount: 70, sparkFront: F2_LIGHT, sparkFront2: F2_DARK, sparkTintPow: 1.4, sparkHDR: 1.4,
  sparkBurst: [2, 7], sparkDrag: 4, sparkBurstY: 1, sparkStretch: 0.3, sparkSize: [0.03, 0.07],
  sparkLife: [0.25, 0.6], sparkOrbit: 0, sparkNoise: 0.15, sparkGravity: [0, 0.2],
};
// 2026-12-08 使用者：鬥士二要「不透明的金色」→ 三種做對比（dev/f2fx_compare.js 的 goldShots）
//   A 不透明光版：同一片月牙，實心不透光、不過亮；尖片照舊
//   B 熔金液體：實心月牙＋假的金屬反光（畫面上的厚度起伏當法線）＋往外甩、往下掉的金液滴
//   C 金屬碎片：月牙只留很淡的一道，主角是一片片不規則的金屬碎片往外炸、翻轉時一閃一閃
export const F2_GOLD_VARIANTS = {
  A: { mainAlpha: 1, opacity: 4, colorHDR: 1.15, core: 0, edgeAlpha: 0.5 },
  B: { mainAlpha: 1, opacity: 4, metal: 1, smooth: 1, edgeAlpha: 0, floorShadow: 0.8, metalDark: [0.42, 0.22, 0.04], metalLight: [1.0, 0.82, 0.35],
       sparkCount: 36, sparkDrop: true, sparkSize: [0.04, 0.09], sparkStretch: 0.03, sparkBurst: [1.2, 3.5], sparkDrag: 3,
       sparkGravity: [1.2, 1.8], sparkLife: [0.35, 0.7], sparkHDR: 1.0, sparkNoise: 0.05 },
  C: { mainAlpha: 0.35, opacity: 2, colorHDR: 1.0, edgeAlpha: 0,
       sparkCount: 90, sparkShard: true, sparkSize: [0.05, 0.12], sparkStretch: 0.02, sparkBurst: [2, 6], sparkDrag: 4,
       sparkGravity: [0.5, 1.0], sparkLife: [0.35, 0.7], sparkHDR: 1.0, sparkNoise: 0.1 },
};
// 2026-12-08 使用者試玩後：特效改成跟鬥士一一樣（光版月牙＋同樣的粗壯體型），只是鬥士一是不同紅色組成、鬥士二改成不同金色組成
//   → 體型、參數全照 heavy；顏色＝深古銅底疊亮金 50%（F2_GOLD），光點同色。熔金 B 版保留在上面（F2_GOLD_VARIANTS.B），之前測試版用的是它
//   金色：使用者在三種裡選 B 亮黃金（暗金 [0.45, 0.30, 0.03] 疊亮黃金 [1.0, 0.88, 0.30] 一半）；A 古銅＋亮金（F2_GOLD）在紅擂台上偏橘、C 香檳金偏淡
export const F2_SLASH_GOLD = [0.45, 0.30, 0.03].map((d, k) => d + ([1.0, 0.88, 0.30][k] - d) * 0.5);
//   試玩後：細 20%（粗 2.2 → 1.76）、主體完全不透明（mainAlpha 0.7 → 1；使用者在 0.85／1.0 裡選 1.0，dev/f2_slash_thin.jpg）
SLASH_BUILD.f2 = { ...SLASH_BUILD.heavy, thick: SLASH_BUILD.heavy.thick * 0.8, opt: { ...SLASH_BUILD.heavy.opt, mainAlpha: 1, mainColor: F2_SLASH_GOLD, edgeColor: F2_SLASH_GOLD, sparkFront: F2_SLASH_GOLD },
  moves: { slam: { thick: 0.4 } } };   // 2026-12-08 使用者：跳＋L（Flip Kick）的刀光細 50%，試玩後再細 20%（0.5 → 0.4）
// 鬥士三（2026-12-12 使用者：「金色特效」）：沿用鬥士二改紫色之前那套亮黃金（上面這組，原本大小）；鬥士二之後的紫霧、縮小只改 f2，不影響 f3
SLASH_BUILD.f3 = { ...SLASH_BUILD.f2, opt: { ...SLASH_BUILD.f2.opt }, moves: { slam: { ...SLASH_BUILD.f2.moves.slam } } };
// 2026-12-08 使用者：攻擊特效改紫色，先做「霧」「液體」兩種測試版比較（參考圖 dev/f2_purple_ref.jpg）
//   網址加 ?f2fx=liquid（紫色液體）或 ?f2fx=gold（金色）可以切回舊的測試版；?f2fx=mist 回到定案的紫霧。選過會記住（換角色、重新整理都還在）
export const F2_PURPLE_DARK = [0.22, 0.04, 0.38], F2_PURPLE_LIGHT = [0.78, 0.45, 1.0];
export const F2_PURPLE = F2_PURPLE_DARK.map((d, k) => d + (F2_PURPLE_LIGHT[k] - d) * 0.5);
const F2_FX = (() => {
  try {
    const q = new URLSearchParams(location.search).get('f2fx');
    if (q) localStorage.setItem('sumo_f2fx3', q);                 // 2026-12-13 預設改成 kai 後再換一次記憶名稱（之前選過的 mist 不沿用）
    return q || localStorage.getItem('sumo_f2fx3') || 'kai';
  } catch { return 'kai'; }
})();
// 2026-12-08 使用者定案：紫霧（預設）。煙選「1 淡霧」（煙的濃度約減半，dev/f2_smoke_light_compare.jpg），
//   刀光要有實體感 → 選「B 實心紫」：亮度 8.6 → 1.6（中間不再發白）、完全不透明、亮邊減半（dev/f2_smoke_solid_compare.jpg）
//   之後：「霧裡像筆刷的太強烈，透明度調低、柔和一點、融在霧裡」→ 選「B 再淡加柔邊」：主體 1 → 0.45、柔邊 0.5（dev/f2_brush_soft_compare.jpg）
// 2026-12-13 使用者：「RYZEN 的刀光我想做白紫色」→ 主體改成帶一點紫的白、亮邊留亮紫、霧改淡紫白（?f2col=old 回原本的中紫）
const F2_COL_OLD = /f2col=old/.test(location.search);
export const F2_WHITE_PURPLE = [0.94, 0.90, 1.0];
if (F2_FX === 'mist') SLASH_BUILD.f2.opt = { preset: 'smoke', opacity: 8, mainAlpha: 0.45, smooth: 0.5, colorHDR: 1.6, edgeAlpha: 0.5, mainColor: F2_COL_OLD ? F2_PURPLE : F2_WHITE_PURPLE, edgeColor: F2_PURPLE_LIGHT,
  sparkCount: 0, smokeRGB: F2_COL_OLD ? [0.62, 0.40, 0.85] : [0.80, 0.70, 0.96], smokeAlpha: 0.3, density: 0.7 };
// 2026-12-08 使用者：鬥士二的特效（月牙＋紫煙）整體縮小 → 在 現在／85%／75%／65% 裡選 65%（dev/f2_size_compare.jpg）；每招的大小比例不變
SLASH_BUILD.f2.size = 0.65;
// 2026-12-13 使用者：「RYZEN 的特效應該要跟 KAI 一樣，但是改成白紫色」→ 預設（kai）：整套照 KAI（光版月牙、同粗細、同大小、同光點數），只換顏色：
//   主體＝帶一點紫的白、亮邊和光點＝亮紫。大小也回到跟 KAI 一樣（1；0.65 是當初紫霧版的縮小）。?f2fx=mist 回白紫霧、?f2fx=gold 金色
//   ?f2col=lilac：主體改淡紫（白紫在光版裡亮到接近純白，紫只剩尾端；給使用者比較用）
if (F2_FX === 'kai') { SLASH_BUILD.f2.opt = { ...SLASH_BUILD.f3.opt, mainColor: /f2col=lilac/.test(location.search) ? [0.80, 0.62, 1.0] : F2_WHITE_PURPLE, edgeColor: F2_PURPLE_LIGHT, sparkFront: F2_PURPLE_LIGHT }; SLASH_BUILD.f2.size = 1; }
if (F2_FX === 'liquid') SLASH_BUILD.f2.opt = { ...F2_GOLD_VARIANTS.B, mainColor: F2_PURPLE, edgeColor: F2_PURPLE, sparkFront: F2_PURPLE,
  metalDark: [0.20, 0.04, 0.33], metalLight: [0.85, 0.6, 1.0] };
// 角色五（藍紋光頭，2026-12-13 使用者：「角色特效跟他發光的顏色一樣」）：整套照 KAI（光版月牙、同粗細、同大小），只換顏色：
//   主體＝淺藍（下面 F5_LIGHT_BLUE，跟藍紋發光同色）、亮邊和光點＝較深的藍
//   跳＋L 用 BULK 的下墜重擊，不套 KAI 那個踢腿變細的設定
export const F5_BLUE = [0.22, 0.5, 1.0], F5_BLUE_WHITE = [0.72, 0.86, 1.0];
// 2026-12-13 使用者：「特效太偏白了，再淺藍一點」→ 主體改淺藍。光版刀光亮度乘 8.6 倍，藍白的紅綠也一起爆掉變白；
//   淺藍要把紅壓低（紅 0.30）才會留住藍色。?f5col=white 回原本的藍白、?f5col=deep 更藍一點（給使用者比較）
const F5_COL = (location.search.match(/f5col=(\w+)/) || [])[1];
export const F5_LIGHT_BLUE = F5_COL === 'white' ? F5_BLUE_WHITE : F5_COL === 'deep' ? [0.15, 0.48, 1.0] : [0.30, 0.62, 1.0];
SLASH_BUILD.f5 = { ...SLASH_BUILD.f3, opt: { ...SLASH_BUILD.f3.opt, mainColor: F5_LIGHT_BLUE, edgeColor: F5_BLUE, sparkFront: F5_BLUE }, moves: {} };
// 鬥士四 CORVUS（2026-12-13 使用者：「黑色與咖啡色，但要加很細微的白邊，不然看不出來」）：
//   實心兩色刀光（熔金那套 metal：暗部＝近黑、亮部＝咖啡色，不透明、不發光）＋外面一圈很細的白色亮邊；體型照 heavy（?f4col=off 回沒有專屬刀光）
export const F4_BLACK = [0.03, 0.025, 0.02], F4_BROWN = [0.38, 0.21, 0.09];
//   粗細跟 KAI、RYZEN 一樣（heavy 的 80%）：實心深色不透光，太粗會整片蓋住角色的頭（J 第三段）
// 2026-12-13 使用者：「CORVUS 白邊太顯眼了，但如果沒白邊會不會看不到特效？」→ 邊線做成幾種可以切換比較（?f4rim=…），預設先用 soft：
//   old ＝原本的純白整圈；soft＝奶茶色、細一點、淡一點（整圈都還有輪廓）；edge＝只留外弧（刀鋒）一條細線；off＝沒有邊、咖啡色提亮三成
const F4_RIMS = {
  old:  { rim: 0.85, rimPx: 1.6, rimColor: [1, 1, 1] },
  soft: { rim: 0.5, rimPx: 1.1, rimColor: [0.80, 0.66, 0.50] },
  edge: { rim: 0.6, rimPx: 1.2, rimColor: [0.85, 0.72, 0.56], rimSide: 1 },
  off:  { rim: 0, mainColor: F4_BROWN.map(v => v * 1.3), metalLight: F4_BROWN.map(v => v * 1.3) },
};
export const F4_RIM = (() => { const q = (location.search.match(/[?&]f4rim=(\w+)/) || [])[1]; return F4_RIMS[q] ? q : 'soft'; })();
SLASH_BUILD.f4 = { ...SLASH_BUILD.heavy, thick: SLASH_BUILD.heavy.thick * 0.8, opt: { opacity: 4, mainAlpha: 1, metal: 1, metalBand: 0, smooth: 1, colorHDR: 1, mainColor: F4_BROWN, metalDark: F4_BLACK, metalLight: F4_BROWN,
  edgeColor: [1, 1, 1], edgeAlpha: 0, floorShadow: 0.8, sparkCount: 8, sparkFront: [0.55, 0.36, 0.2], sparkHDR: 1.0, ...F4_RIMS[F4_RIM] } };
export const PRESETS = {
  // 白煙版（Slash VFX）
  smoke: {
    ...COMMON, mainColor: [0.349, 0.349, 0.349], mainAlpha: 0.788,
    edgeColor: [0.557, 0.557, 0.557], edgeAlpha: 1, edgeDelay: 0,
    density: 0.7,                                        // 煙的濃度（1 = 原版；使用者要「不用超級密」）
    smokeCount: 50, smokeDelay: 0.1, smokeLife: [0.1, 0.5], smokeSpeed: [0.1, 1], smokeRadius: 1, smokeSize: 0.46,
    smokeOffset: [-0.21, 0, 0], smokeSysEuler: [90, 90, 0],
    smokeColor: 0.302, smokeAlpha: 0.447, smokeFront: 5.189, smokeTexPow: 0.55,
    smokeFade: [[0, 0], [0.24, 1], [0.77, 1], [1, 0]],
    sparkCount: 0,
  },
  // 光版（結構照 Slash Water VFX：主體換成彩色、沒有煙、加光點）
  //   2026-12-07 使用者：不要高亮藍 → 紅色、半透明、不要過亮（參考圖：粉紅月牙、看得到背後、亮邊細）
  light: {
    //   使用者選 C：身體很薄有條紋（opacity 1.2）、亮邊 1.5
    //   2026-12-07 使用者選 B「更深的暗紅」（原本 [1.0, 0.18, 0.28] 偏粉紅、alpha 0.5）：擂台上比較看得出來；亮邊、光點同色；之後：再偏粉一點、暗度不變 → [0.6, 0.01, 0.05] → [0.6, 0.02, 0.14]；再疊加原本的亮粉 50%（見 F1_RED）
    ...COMMON, mainColor: F1_RED, mainAlpha: 0.7, colorHDR: 1.6, opacity: 1.2,
    core: 0.05, dark: 0, floorShadow: 3,   // 2026-12-07 使用者：刀光底下地板變暗＋中心白熱只要原本的 5%（core 1 → 0.2 → 0.05）；外緣深色刪除（紅刀光在紅草蓆上才分得開）；外緣深色（dark）使用者刪除：會讓刀光偏深紅、髒、像血或布
    edgeColor: F1_RED, edgeAlpha: 1, edgeDelay: 0.1, edgePow: 1.5,
    smokeCount: 0, density: 1,
    sparkCount: 100, sparkLife: [0.1, 1], sparkSize: [0.0075, 0.05], sparkGravity: [0, 0.5], sparkOrbit: -0.5,
    sparkNoise: 0.5, sparkStretch: 0.1, sparkFront: F1_RED, sparkHDR: 1.0,
    sparkFade: [[0, 1], [0.85, 1], [1, 0]], sparkEuler: [90, 0, -37.04], sparkScale: 2,
  },
  // 透明空間模糊版（原版沒有；2026-12-07 使用者：完全透明、像空間模糊不是水、沿揮刀方向拖長、一點點泛白）
  blur: {
    ...COMMON, blur: true, mainColor: [1, 1, 1], mainAlpha: 1, colorHDR: 1, opacity: 2.5,
    blurLen: 0.08, haze: 0.06,
    tint: [0.35, 0.62, 1.0], tintK: 0.6,                         // 2026-12-07 使用者：改成藍色半透明模糊
    edgeColor: [1, 1, 1], edgeAlpha: 0, edgeDelay: 0.1,
    smokeCount: 0, sparkCount: 0, density: 1,
  },
};

// 一道刀光
export class SlashVfx {
  constructor(a, opt = {}) {
    const preset = PRESETS[opt.preset ?? 'smoke'];
    this.p = { ...preset, ...opt };
    const P = this.p;
    this.group = new THREE.Group();
    this.group.matrixAutoUpdate = false;
    const R = rng(opt.seed ?? 7);
    const bg = new THREE.Vector3();
    const blend = { transparent: true, depthWrite: false, side: THREE.DoubleSide };

    // 主體月牙
    this.sceneU = { tScene: { value: null }, uRes: { value: new THREE.Vector2(1, 1) } };   // 模糊版共用
    this.mainMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: MESH_VS, fragmentShader: P.blur ? BLUR_FS : MAIN_FS, ...blend,
      uniforms: {
        tMain: { value: a.main }, tDiss: { value: a.diss }, tMask: { value: a.grad4 },
        uTime: { value: 0 }, uAge: { value: 0 }, uOpacity: { value: P.opacity }, uVA: { value: P.mainAlpha }, uSmooth: { value: P.smooth ?? 0 },
        uCol: { value: new THREE.Vector3() }, uBg: { value: bg },
        uLen: { value: P.blurLen ?? 0 }, uHaze: { value: P.haze ?? 0 },
        uTint: { value: new THREE.Vector3(...srgbToLin(P.tint ?? [1, 1, 1]).toArray()) }, uTintK: { value: P.tintK ?? 0 }, ...this.sceneU,
        uCore: { value: P.core ?? 0 }, uCoreCol: { value: new THREE.Vector3(...srgbToLin(P.coreColor ?? [1, 0.92, 0.9]).toArray()).multiplyScalar(P.coreHDR ?? 2) },
        uRim: { value: P.rim ?? 0 }, uRimPx: { value: P.rimPx ?? 1.5 }, uRimSide: { value: P.rimSide ?? 0 }, uRimCol: { value: new THREE.Vector3(...srgbToLin(P.rimColor ?? [1, 1, 1]).toArray()) }, uMetalBand: { value: P.metalBand ?? 1 },
        uMetal: { value: P.metal ?? 0 }, uMetalDark: { value: new THREE.Vector3(...srgbToLin(P.metalDark ?? [0.3, 0.13, 0.01]).toArray()) }, uMetalLight: { value: new THREE.Vector3(...srgbToLin(P.metalLight ?? [1, 0.78, 0.22]).toArray()) },
        uDark: { value: P.dark ?? 0 }, uShadow: { value: 0 }, uDarkCol: { value: new THREE.Vector3(...srgbToLin(P.darkColor ?? [0.12, 0.0, 0.02]).toArray()) },
      },
    });
    const geo = (P.ring || (P.arc ?? 170) !== 170 || (P.thick ?? 1) !== 1) ? ringGeometry(P.arc ?? 170, P.thick ?? 1) : a.gSlash;
    this.main = new THREE.Mesh(geo, this.mainMat);
    this.main.matrixAutoUpdate = false;
    unityTRS([0, 0, 0], P.mainEuler, P.mainScale, this.main.matrix);
    this.group.add(this.main);

    // 地板影子（自己加的）：同一片刀光壓扁貼在地板上、只輸出深色 → 刀光底下的地板變暗，刀光浮起來
    this.shadowGroup = null;
    if (P.floorShadow > 0 && !P.blur) {
      const sm = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: MESH_VS, fragmentShader: MAIN_FS, ...blend,
        uniforms: { ...this.mainMat.uniforms, uShadow: { value: P.floorShadow } } });   // 共用主體的 uniform → 形狀、消散完全同步
      const sh = new THREE.Mesh(geo, sm); sh.matrixAutoUpdate = false; sh.matrix.copy(this.main.matrix);
      this.shadowGroup = new THREE.Group(); this.shadowGroup.matrixAutoUpdate = false; this.shadowGroup.add(sh);
    }

    // 閃邊
    this.edgeMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: MESH_VS, fragmentShader: EDGE_FS, ...blend, blending: THREE.AdditiveBlending,
      uniforms: { tEdge: { value: a.edge }, uOff: { value: 0 }, uVA: { value: 1 }, uPow: { value: P.edgePow }, uCol: { value: new THREE.Vector3() }, uBg: { value: bg } },
    });
    this.edge = new THREE.Mesh(geo, this.edgeMat);
    this.edge.matrixAutoUpdate = false;
    unityTRS([0, 0, 0], P.edgeEuler, P.mainScale, this.edge.matrix);
    this.group.add(this.edge);

    // 煙
    this.puffs = [];
    this.sysQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(P.smokeSysEuler ?? [0, 0, 0]).map(THREE.MathUtils.degToRad), 'YXZ'));
    for (let i = 0; i < P.smokeCount; i++) {
      // 圓形發射器，半圓（arc 180）、從邊緣往外；這個半圓落在 x < 偏移點 的那一側（Unity 取樣驗證過）
      const phi = Math.PI * 0.5 + R() * Math.PI;
      const dir = new THREE.Vector3(Math.cos(phi), 0, Math.sin(phi));
      this.puffs.push({
        start: new THREE.Vector3(...P.smokeOffset).addScaledVector(dir, P.smokeRadius),
        vel: dir.clone().multiplyScalar(lerp(P.smokeSpeed[0], P.smokeSpeed[1], R())),
        life: lerp(P.smokeLife[0], P.smokeLife[1], R()),
        rot: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), R() * Math.PI * 2),
        wob: [R() * 6.28, R() * 6.28],
      });
    }
    if (P.smokeCount) {
      this.smokeMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: SMOKE_VS, fragmentShader: SMOKE_FS, ...blend,
        uniforms: {
          tTex: { value: a.crack }, tMask: { value: a.grad2 }, uTime: { value: 0 },
          uTexPow: { value: P.smokeTexPow }, uFront: { value: new THREE.Vector3().setScalar(P.smokeFront) },
        },
      });
      const g = a.gSmoke.clone();
      this.smokeCol = new THREE.InstancedBufferAttribute(new Float32Array(P.smokeCount * 4), 4);
      g.setAttribute('aCol', this.smokeCol);
      this.smoke = new THREE.InstancedMesh(g, this.smokeMat, P.smokeCount);
      this.smoke.frustumCulled = false;
      this.group.add(this.smoke);
    }

    // 光點：從月牙表面隨機取點（Unity 的 Mesh 形狀發射器）
    this.sparks = [];
    if (P.sparkCount) {
      const j = geo.userData.unity, M = unityMat([0, 0, 0], P.sparkEuler, P.sparkScale);
      const tri = j.idx.length / 3, v = i => new THREE.Vector3(j.pos[i * 3], j.pos[i * 3 + 1], j.pos[i * 3 + 2]);
      for (let i = 0; i < P.sparkCount; i++) {
        const t = Math.floor(R() * tri); let u = R(), w = R(); if (u + w > 1) { u = 1 - u; w = 1 - w; }
        const A = v(j.idx[t * 3]), B = v(j.idx[t * 3 + 1]), C = v(j.idx[t * 3 + 2]);
        const p = A.clone().addScaledVector(B.clone().sub(A), u).addScaledVector(C.clone().sub(A), w).applyMatrix4(M);
        this.sparks.push({
          start: p, life: lerp(P.sparkLife[0], P.sparkLife[1], R()), size: lerp(P.sparkSize[0], P.sparkSize[1], R()),
          grav: lerp(P.sparkGravity[0], P.sparkGravity[1], R()) * 9.81, ph: [R() * 6.28, R() * 6.28, R() * 6.28],
          delay: P.sparkDelay ? lerp(P.sparkDelay[0], P.sparkDelay[1], R()) : 0,
          // 往外炸（鬥士二加的；鬥士一沒設 = 0）：從月牙圓心往外衝，有阻力很快停下；配 sparkStretch 拉成細長尖片
          out: p.clone().setY(p.y * (P.sparkBurstY ?? 1)).normalize(), burst: P.sparkBurst ? lerp(P.sparkBurst[0], P.sparkBurst[1], Math.pow(R(), 0.7)) : 0,
          tint: Math.pow(R(), P.sparkTintPow ?? 1),
        });
      }
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      this.sPos = new THREE.InstancedBufferAttribute(new Float32Array(P.sparkCount * 3), 3);
      this.sVel = new THREE.InstancedBufferAttribute(new Float32Array(P.sparkCount * 3), 3);
      this.sSize = new THREE.InstancedBufferAttribute(new Float32Array(P.sparkCount * 2), 2);
      g.setAttribute('aPos', this.sPos); g.setAttribute('aVel', this.sVel); g.setAttribute('aSize', this.sSize);
      g.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(this.sparks.map(s => s.tint)), 1));
      g.instanceCount = P.sparkCount;
      this.sparkMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: SPARK_VS, fragmentShader: SPARK_FS, ...blend,
        uniforms: { tTex: { value: a.drop }, uFront: { value: new THREE.Vector3(...srgbToLin(P.sparkFront).toArray()).multiplyScalar(P.sparkHDR) },
          uFront2: { value: new THREE.Vector3(...srgbToLin(P.sparkFront2 ?? P.sparkFront).toArray()).multiplyScalar(P.sparkHDR) }, uStretch: { value: P.sparkStretch },
          uShard: { value: P.sparkShard ? 1 : 0 }, uDrop: { value: P.sparkDrop ? 1 : 0 }, uClock: { value: 0 } },
      });
      this.spark = new THREE.Mesh(g, this.sparkMat);
      this.spark.frustumCulled = false;
      this.group.add(this.spark);
    }
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3();
    this.setColor();
  }

  // 換顏色（光版：角色色；煙版維持灰）。rgb 是 sRGB 0..1
  setColor(main = this.p.mainColor, edge = this.p.edgeColor) {
    const P = this.p;
    this.mainMat.uniforms.uCol.value.set(...srgbToLin(main).toArray()).multiplyScalar(P.colorHDR);
    this.edgeMat.uniforms.uCol.value.set(...srgbToLin(edge).toArray());
  }
  // 影子跟著刀光：沿方向 d（擂台座標，往下）把刀光斜投影到地板 y = floorY（跟 group 同一個父座標）
  syncShadow(floorY = 0.02, d = _dn) {
    if (!this.shadowGroup) return;
    const kx = d.x / d.y, kz = d.z / d.y;   // 點 p → p − d·(p.y − floorY)/d.y
    _flat.set(1, -kx, 0, kx * floorY,  0, 0, 0, floorY,  0, -kz, 1, kz * floorY,  0, 0, 0, 1);
    this.shadowGroup.matrix.multiplyMatrices(_flat, this.group.matrix); this.shadowGroup.matrixWorldNeedsUpdate = true;
  }
  setBg(rgbLinear) { this.mainMat.uniforms.uBg.value.set(...rgbLinear); }
  // 模糊版：給「不含刀光的畫面副本」（線性色 render target 的 texture）和它的像素大小
  setScene(tex, w, h) { this.sceneU.tScene.value = tex; this.sceneU.uRes.value.set(w, h); }
  // 2026-12-12（Bruno PR #1，改過）：刀光結束時釋放這道刀光自己做的形狀（光點、煙；原本每出一招就多一份、永遠不釋放）
  //   主體弧形不釋放：ringGeometry 有快取，同形狀的刀光共用同一份（釋放會害還在播的刀光重新上傳）
  //   材質也不釋放：留著，著色器才會一直保持編譯好，下一刀不用重編
  dispose() {
    this.spark?.geometry.dispose();
    if (this.smoke) { this.smoke.geometry.dispose(); this.smoke.dispose(); }
  }

  place(pos = [0, 1, 0], euler = [0, 0, 0], scale = 1) { unityTRS(pos, euler, scale, this.group.matrix); this.group.matrixWorldNeedsUpdate = true; }

  // t = 出招後經過的秒數；clock = 全域時間（原版的雜訊捲動用）
  update(t, clock = t) {
    const P = this.p;
    let alive = false;
    // 主體
    const age = t / P.life;
    this.main.visible = age >= 0 && age < 1;
    this.mainMat.uniforms.uAge.value = Math.min(Math.max(age, 0), 1);
    this.mainMat.uniforms.uTime.value = clock;
    this.mainMat.uniforms.uVA.value = P.mainAlpha * keys(P.mainFade, age);
    alive ||= this.main.visible;
    // 閃邊
    const ea = (t - P.edgeDelay) / P.edgeLife;
    this.edge.visible = ea >= 0 && ea < 1 && P.edgeAlpha > 0;
    this.edgeMat.uniforms.uOff.value = P.edgeOffset * Math.min(Math.max(ea, 0), 1);
    this.edgeMat.uniforms.uVA.value = P.edgeAlpha;
    alive ||= this.edge.visible || ea < 0;
    // 煙
    if (this.smoke) {
      this.smokeMat.uniforms.uTime.value = clock;
      const lin = srgbToLin([P.smokeColor, 0, 0]).r, sc = P.smokeRGB ? srgbToLin(P.smokeRGB) : { r: lin, g: lin, b: lin };   // smokeRGB：有顏色的煙（2026-12-08 紫色試做）
      const ts = t - P.smokeDelay;
      let n = 0;
      for (let i = 0; i < this.puffs.length; i++) {
        const f = this.puffs[i], a = ts / f.life;
        if (ts < 0 || a >= 1) { this._m.makeScale(0, 0, 0); this.smokeCol.setXYZW(i, 0, 0, 0, 0); }
        else {
          n++;
          const p = this._v.copy(f.start).addScaledVector(f.vel, ts);
          const k = Math.min(ts * 4, 1);                  // noise 模組（strength 0.1）的晃動
          p.x += 0.1 * Math.sin(f.wob[0] + ts * 6.0) * k;
          p.y += 0.05 * Math.sin(f.wob[1] + ts * 5.0) * k;
          this._q.copy(this.sysQ).multiply(f.rot);
          const e = new THREE.Euler().setFromQuaternion(this._q, 'YXZ');
          unityTRS([p.x, p.y, p.z], [e.x, e.y, e.z].map(THREE.MathUtils.radToDeg), P.smokeSize, this._m);
          this.smokeCol.setXYZW(i, sc.r, sc.g, sc.b, P.smokeAlpha * P.density * keys(P.smokeFade, a));
        }
        this.smoke.setMatrixAt(i, this._m);
      }
      this.smoke.instanceMatrix.needsUpdate = true;
      this.smokeCol.needsUpdate = true;
      this.smoke.visible = n > 0;
      alive ||= n > 0 || ts < 0;
    }
    // 光點（位置在 Unity 空間算，最後 z 取負）
    if (this.spark) {
      this.sparkMat.uniforms.uClock.value = t;
      let n = 0;
      for (let i = 0; i < this.sparks.length; i++) {
        const s = this.sparks[i], tt = t - s.delay, a = tt / s.life;
        if (tt < 0 || a >= 1) { this.sSize.setXY(i, 0, 0); if (tt < 0) alive = true; continue; }
        n++;
        // 繞 y 軸公轉（orbital y = -0.5 rad/s）、重力往下、雜訊晃動（strength 0.5、頻率 0.5）
        const ang = P.sparkOrbit * tt, c = Math.cos(ang), sn = Math.sin(ang);
        const x0 = s.start.x, z0 = s.start.z;
        let x = x0 * c + z0 * sn, z = -x0 * sn + z0 * c, y = s.start.y - 0.5 * s.grav * tt * tt;
        const w = P.sparkNoise * 0.25;
        x += w * Math.sin(s.ph[0] + tt * 3.1); y += w * Math.sin(s.ph[1] + tt * 2.7); z += w * Math.sin(s.ph[2] + tt * 3.4);
        const vx = P.sparkOrbit * (-x0 * sn + z0 * c) + w * 3.1 * Math.cos(s.ph[0] + tt * 3.1);
        const vy = -s.grav * tt + w * 2.7 * Math.cos(s.ph[1] + tt * 2.7);
        let vz = P.sparkOrbit * (-x0 * c - z0 * sn) + w * 3.4 * Math.cos(s.ph[2] + tt * 3.4);
        let bvx = 0, bvy = 0, bvz = 0;
        if (s.burst) {
          const dr = P.sparkDrag ?? 6, dist = s.burst * (1 - Math.exp(-dr * tt)) / dr, bv = s.burst * Math.exp(-dr * tt);
          x += s.out.x * dist; y += s.out.y * dist; z += s.out.z * dist; bvx = s.out.x * bv; bvy = s.out.y * bv; vz += s.out.z * bv;
        }
        this.sPos.setXYZ(i, x, y, -z); this.sVel.setXYZ(i, vx + bvx, vy + bvy, -vz);
        this.sSize.setXY(i, s.size, keys(P.sparkFade, a));
      }
      this.sPos.needsUpdate = this.sVel.needsUpdate = this.sSize.needsUpdate = true;
      this.spark.visible = n > 0;
      alive ||= n > 0;
    }
    return alive;
  }
}
