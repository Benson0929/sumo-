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
  out vec2 vUv; out float vA;
  uniform float uStretch;
  void main(){
    vUv = uv; vA = aSize.y;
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
  uniform sampler2D tTex; uniform vec3 uFront;
  in vec2 vUv; in float vA; out vec4 outColor;
  ${GLSL_COMMON}
  void main(){
    vec4 t = texture(tTex, rotDeg(vUv, vec2(0.5), -90.0));
    outColor = vec4(uFront, t.r * vA);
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
      g.instanceCount = P.sparkCount;
      this.sparkMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: SPARK_VS, fragmentShader: SPARK_FS, ...blend,
        uniforms: { tTex: { value: a.drop }, uFront: { value: new THREE.Vector3(...srgbToLin(P.sparkFront).toArray()).multiplyScalar(P.sparkHDR) }, uStretch: { value: P.sparkStretch } },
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
      const lin = srgbToLin([P.smokeColor, 0, 0]).r;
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
          this.smokeCol.setXYZW(i, lin, lin, lin, P.smokeAlpha * P.density * keys(P.smokeFade, a));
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
        const vz = P.sparkOrbit * (-x0 * c - z0 * sn) + w * 3.4 * Math.cos(s.ph[2] + tt * 3.4);
        this.sPos.setXYZ(i, x, y, -z); this.sVel.setXYZ(i, vx, vy, -vz);
        this.sSize.setXY(i, s.size, keys(P.sparkFade, a));
      }
      this.sPos.needsUpdate = this.sVel.needsUpdate = this.sSize.needsUpdate = true;
      this.spark.visible = n > 0;
      alive ||= n > 0;
    }
    return alive;
  }
}
