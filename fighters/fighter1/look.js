// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 第一個鬥士的材質與光：皮膚、帽子、圍兜的著色、凹凸、自己的影子
import * as THREE from 'three';
// 從 sumo.html 傳進來的東西（bindF1Look(...) 一次設定）
let P, fighters, renderer, spot;
export function bindF1Look(o) { ({ P, fighters, renderer, spot } = o); }

// ---- 第一個鬥士的材質與光 ----
//   每個零件只有一張顏色貼圖，皮膚、皮革、毛、帆布混在同一張裡 → 在著色器裡依顏色分辨（皮革：深酒紅；皮膚：橘粉；毛／帆布／牛角：低彩度亮色；皮帶：近黑）
//   皮膚：薄油光（亮光漆）＋紅潤的透光感；皮革：拋光亮光漆；毛和帆布：絨面光澤。
//   另外只打在鬥士身上的兩道光（在著色器裡算，不照到平台）：輪廓光（從後上方勾出身體邊緣）和補光（從鏡頭這一側淡淡打亮暗面）
export const F1U = { uHatRed: { value: 1 }, uVein: { value: 1 }, uPore: { value: 0.6 }, uCav: { value: 0.7 }, uOil: { value: 0.6 }, uSss: { value: 0.6 }, uSheen: { value: 0.6 }, uLeather: { value: 0.7 }, uRim: { value: 0.8 }, uFill: { value: 0.25 },
  uRimDir: { value: new THREE.Vector3(0.55, 0.75, -0.35).normalize() }, uFillDir: { value: new THREE.Vector3(-0.5, 0.25, 0.83).normalize() },
  uRimCol: { value: new THREE.Color(1.0, 0.92, 0.84) }, uFillCol: { value: new THREE.Color(0.85, 0.9, 1.0) } };
export function syncF1(f) {
  for (const m of f.mats) if (m.userData.f1Kind !== undefined) m.envMapIntensity = P.f1Env;
  for (const m of f.mats) if (m.normalMap && m.userData.f1Kind !== undefined) { const k = m.userData.f1Kind <= 1 ? P.f1Muscle : 1; if (m.normalScale.x !== k) m.normalScale.set(k, k); }   // 肌肉紋理深淺：只調身體和臉（皮革、帽子、圍兜照舊）
  F1U.uHatRed.value = P.f1HatRed; F1U.uVein.value = P.f1Vein; F1U.uPore.value = P.f1Pore; F1U.uCav.value = P.f1Cav; F1U.uOil.value = P.f1Oil; F1U.uSss.value = P.f1Sss; F1U.uSheen.value = P.f1Sheen; F1U.uLeather.value = P.f1Leather;
  F1U.uRim.value = P.f1Rim; F1U.uFill.value = P.f1Fill;
}
// 鬥士專用的反射環境：和場景的一樣（黑色空間＋頭頂一片暖白光板），再加上腳下一片被照亮的紅色擂台 → 皮革、腿的下半部會帶到一點擂台的紅
let _f1Env = null;
export function f1Env() {
  if (_f1Env) return _f1Env;
  const env = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(60, 30, 60), new THREE.MeshBasicMaterial({ color: 0x050505, side: THREE.BackSide }));
  room.position.y = 12; env.add(room);
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 3.15, 2.85), side: THREE.DoubleSide }));
  sky.rotation.x = Math.PI / 2; sky.position.y = 26; env.add(sky);
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.07, 0.06), side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = -1.2; env.add(ring);
  const pm = new THREE.PMREMGenerator(renderer);
  _f1Env = pm.fromScene(env, 0.04).texture; pm.dispose();
  return _f1Env;
}
// 鬥士專用的高解析陰影：每個鬥士一張只涵蓋自己身體周圍（約 3 公尺見方）的陰影圖，從頂光的方向拍。
//   只用來讓鬥士身上的影子（帽簷、圍兜、手臂落在身上的影子）清楚；平台上的影子照舊由頂光負責
const F1SH_N = 1024, F1SH_R = 1.5;
let _f1DepthMat = null;
export function f1ShadowSetup(f) {
  const dt = new THREE.DepthTexture(F1SH_N, F1SH_N); dt.type = THREE.UnsignedIntType;
  const rt = new THREE.WebGLRenderTarget(F1SH_N, F1SH_N, { depthTexture: dt, depthBuffer: true });
  const cam = new THREE.OrthographicCamera(-F1SH_R, F1SH_R, F1SH_R, -F1SH_R, 1, 20);
  f.f1sh = { rt, cam, uShMap: { value: dt }, uShMat: { value: new THREE.Matrix4() }, uShK: { value: 0.85 } };
}
const _f1c = new THREE.Vector3(), _f1d = new THREE.Vector3();
export function renderF1Shadows() {
  if (!_f1DepthMat) _f1DepthMat = new THREE.MeshDepthMaterial({ colorWrite: false });
  for (const f of fighters) {
    const S = f.f1sh; if (!S || !f.model) continue;
    S.uShK.value = P.f1Shadow;
    if (!(P.f1Shadow > 0) || !f.mesh.visible) continue;
    f.model.pivot.getWorldPosition(_f1c);
    _f1d.copy(spot.position).sub(_f1c).normalize();
    S.cam.position.copy(_f1c).addScaledVector(_f1d, 10); S.cam.lookAt(_f1c); S.cam.updateMatrixWorld();
    S.uShMat.value.multiplyMatrices(S.cam.projectionMatrix, S.cam.matrixWorldInverse);
    const M = f.model.model, keep = [];
    M.traverse(o => { if (o.isMesh) { keep.push([o, o.material]); o.material = _f1DepthMat; } });
    const prevT = renderer.getRenderTarget();
    renderer.setRenderTarget(S.rt); renderer.clear(); renderer.render(M, S.cam); renderer.setRenderTarget(prevT);
    for (const [o, m] of keep) o.material = m;
  }
}
// 肉縫陰影：不靠烘焙貼圖（Meshy 的貼圖切得太碎，烘焙會出錯），直接用模型本身的形狀算 ——
//   把表面「抹平」幾次，原本比抹平後的表面低的地方就是凹處（肌肉之間的溝、腹肌之間、斜方肌和脖子交界）。
//   每個頂點記一個 0～1 的凹陷程度，著色器裡讓這些地方吃到比較少的光
export function f1Cavity(geo) {
  if (geo.attributes.aCav) return;
  const pos = geo.attributes.position, nor = geo.attributes.normal, N = pos.count, idx = geo.index;
  const ids = new Int32Array(N), map = new Map(); let U = 0;
  for (let i = 0; i < N; i++) {           // 貼圖接縫會把同一個點拆成好幾個頂點：位置一樣的當成同一個點
    const k = Math.round(pos.getX(i) * 2e4) + ',' + Math.round(pos.getY(i) * 2e4) + ',' + Math.round(pos.getZ(i) * 2e4);
    let u = map.get(k); if (u === undefined) { u = U++; map.set(k, u); } ids[i] = u;
  }
  const P0 = new Float32Array(U * 3), Nn = new Float32Array(U * 3);
  for (let i = 0; i < N; i++) { const u = ids[i] * 3; P0[u] = pos.getX(i); P0[u + 1] = pos.getY(i); P0[u + 2] = pos.getZ(i); }
  // 法線按「三角形的角」累加（不是按頂點）：模型合併重複頂點之後（model.js 的 indexGeo），算出來的凹陷值跟合併前一模一樣
  if (nor) for (let j = 0, T0 = idx ? idx.count : N; j < T0; j++) { const i = idx ? idx.getX(j) : j, u = ids[i] * 3; Nn[u] += nor.getX(i); Nn[u + 1] += nor.getY(i); Nn[u + 2] += nor.getZ(i); }
  const T = idx ? idx.count : N, deg = new Int32Array(U + 1);
  const tri = j => ids[idx ? idx.getX(j) : j];
  for (let j = 0; j < T; j += 3) { const a = tri(j), b = tri(j + 1), c = tri(j + 2); deg[a] += 2; deg[b] += 2; deg[c] += 2; }
  const start = new Int32Array(U + 1); for (let u = 0; u < U; u++) start[u + 1] = start[u] + deg[u];
  const adj = new Int32Array(start[U]), fill = start.slice(0, U);
  for (let j = 0; j < T; j += 3) { const a = tri(j), b = tri(j + 1), c = tri(j + 2); adj[fill[a]++] = b; adj[fill[a]++] = c; adj[fill[b]++] = a; adj[fill[b]++] = c; adj[fill[c]++] = a; adj[fill[c]++] = b; }
  let A = P0.slice(), B = new Float32Array(U * 3);
  for (let it = 0; it < 18; it++) {         // 抹平 18 次 ≈ 幾公分的範圍：肌肉之間的溝會浮現，皮膚的細紋不會
    for (let u = 0; u < U; u++) {
      const s0 = start[u], s1 = start[u + 1]; if (s1 === s0) { B[u * 3] = A[u * 3]; B[u * 3 + 1] = A[u * 3 + 1]; B[u * 3 + 2] = A[u * 3 + 2]; continue; }
      let x = 0, y = 0, z = 0; for (let e = s0; e < s1; e++) { const v = adj[e] * 3; x += A[v]; y += A[v + 1]; z += A[v + 2]; }
      const n = s1 - s0; B[u * 3] = x / n; B[u * 3 + 1] = y / n; B[u * 3 + 2] = z / n;
    }
    const t = A; A = B; B = t;
  }
  const cav = new Float32Array(U);
  for (let u = 0; u < U; u++) {
    const o = u * 3, l = Math.hypot(Nn[o], Nn[o + 1], Nn[o + 2]) || 1;
    const d = ((A[o] - P0[o]) * Nn[o] + (A[o + 1] - P0[o + 1]) * Nn[o + 1] + (A[o + 2] - P0[o + 2]) * Nn[o + 2]) / l;   // > 0：這一點比抹平後的表面低 = 凹處
    const t = Math.min(1, Math.max(0, (d - 0.0015) / 0.012)); cav[u] = t * t * (3 - 2 * t);
  }
  const out = new Float32Array(N); for (let i = 0; i < N; i++) out[i] = cav[ids[i]];
  geo.setAttribute('aCav', new THREE.BufferAttribute(out, 1));
}
export function f1Look(mat, kind, f) {
  mat.envMap = f1Env(); mat.envMapIntensity = P.f1Env; mat.userData.f1Kind = kind;
  const uKind = { value: kind };   // 0 身體＋短褲、1 臉、2 圍兜、3 帽子
  const uNoBlk = { value: mat.userData.noBlk ? 1 : 0 };
  const PT = mat.userData.paint || null;   // 角色五：藍紋 { map 遮罩貼圖（白＝顏料）, glow 亮度（每隻鬥士自己一份）, col 顏色 }（fighters/fighter5/stripes.js）   // 1＝很暗的顏色不當成黑皮革（RYZEN 的黑褲是布，不要亮光漆）
  const S = f.f1sh;
  const uDim = mat.userData.uDim || (mat.userData.uDim = { value: 1 });   // 2026-12-14 結算畫面：輸家整個變暗（每個材質自己一份；1＝原本）—— 輪廓光、補光、反光都在這之前，一起變暗
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, F1U, { uKind, uNoBlk, uShMap: S.uShMap, uShMat: S.uShMat, uShK: S.uShK, uDim });
    sh.vertexShader = 'varying vec3 vF1W; attribute float aCav; varying float vCav; varying vec3 vObjP;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vF1W = (modelMatrix * vec4(transformed, 1.0)).xyz; vCav = aCav; vObjP = position;');
    if (PT) Object.assign(sh.uniforms, { uPaintMap: { value: PT.map }, uPaintGlow: PT.glow, uPaintCol: { value: PT.col }, uObjM: { value: PT.objM || 1 } });
    sh.fragmentShader = (PT ? '#define F1_PAINT\nuniform sampler2D uPaintMap; uniform float uPaintGlow, uObjM; uniform vec3 uPaintCol;\n' : '') + `uniform float uOil, uSss, uSheen, uLeather, uRim, uFill, uKind, uShK, uNoBlk; uniform vec3 uRimDir, uFillDir, uRimCol, uFillCol;
      uniform sampler2D uShMap; uniform mat4 uShMat; varying vec3 vF1W; varying float vCav; uniform float uCav; uniform float uDim;
      varying vec3 vObjP; uniform float uVein, uPore, uHatRed; float f1VeinM;
      float f1h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float f1n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(f1h3(i), f1h3(i + vec3(1,0,0)), f.x), mix(f1h3(i + vec3(0,1,0)), f1h3(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(f1h3(i + vec3(0,0,1)), f1h3(i + vec3(1,0,1)), f.x), mix(f1h3(i + vec3(0,1,1)), f1h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      // 皮膚表面的高度（公尺）：血管（前臂、上臂、小腿的長條隆起）＋毛孔（很細的凹凸）。用綁定姿勢的座標算，所以會黏在身上跟著動
      //   模型座標：z 朝上、x 往兩側（T 字站姿時手臂沿著 x），-y 是正面、+y 是背面（Blender 原始座標）
      float f1SkinH(vec3 p, float skin) {
        float ax = abs(p.x);
        float arm = smoothstep(0.30, 0.40, ax) * (1.0 - smoothstep(0.86, 0.92, ax));            // 上臂到手背
        float calf = (1.0 - smoothstep(0.30, 0.42, ax)) * smoothstep(0.08, 0.14, p.z) * (1.0 - smoothstep(0.42, 0.52, p.z)) * smoothstep(-0.01, 0.03, p.y);   // 小腿後側
        float pec = (1.0 - smoothstep(0.20, 0.30, ax)) * smoothstep(1.28, 1.34, p.z) * (1.0 - smoothstep(1.42, 1.48, p.z)) * (1.0 - smoothstep(-0.03, 0.01, p.y)) * 0.6;   // 胸肌上緣、肩膀前側淡淡幾條
        float back = (1.0 - smoothstep(0.30, 0.38, ax)) * smoothstep(1.04, 1.10, p.z) * (1.0 - smoothstep(1.50, 1.58, p.z)) * smoothstep(0.0, 0.04, p.y);   // 背：背闊肌、下背、斜方肌
        float region = max(max(max(arm, calf), pec), back) * skin;
        float h = 0.0;
        if (region > 0.001) {
          // 分支網狀：座標先用低頻雜訊扭彎（主幹會彎曲），主幹的粗細沿路變化；再疊一層較細、較密的支脈，只在主幹附近出現（看起來像從主幹分出去）
          vec3 q = arm > 0.01 ? vec3(ax * 3.2, p.y * 16.0, p.z * 16.0)
                 : back > 0.01 ? vec3(ax * 11.0 + p.z * 5.0, p.y * 16.0, p.z * 14.0 - ax * 8.0)       // 背：斜斜地往外上方走（沿著背闊肌的方向）
                 : vec3(p.x * 16.0, p.y * 16.0, p.z * 3.6);
          vec3 w = vec3(f1n3(q * 0.6), f1n3(q * 0.6 + 3.1), f1n3(q * 0.6 + 6.7)) - 0.5;
          vec3 qa = q + w * 1.8;
          float r1 = 1.0 - abs(2.0 * f1n3(qa) - 1.0);
          float thick = mix(0.86, 0.955, f1n3(q * 0.45 + 11.0));                  // 粗細：有的段落鼓起來、有的細到快看不見
          float trunk = pow(smoothstep(thick, 0.996, r1), 1.4);
          vec3 qb = qa * 2.3 + w * 1.3 + 5.0;
          float r2 = 1.0 - abs(2.0 * f1n3(qb) - 1.0);
          float branch = pow(smoothstep(0.925, 0.997, r2), 1.5) * smoothstep(0.5, 0.82, r1);
          float r3 = 1.0 - abs(2.0 * f1n3(qa * 4.6 + w * 2.0 + 9.0) - 1.0);
          float twig = pow(smoothstep(0.965, 0.998, r3), 1.6) * smoothstep(0.6, 0.85, max(r1, r2));
          // 密度：前臂最密（主幹＋支脈＋細枝）、上臂一兩條主要的、小腿稀疏、胸口淡
          float fore = smoothstep(0.52, 0.6, ax) * arm, upper = (1.0 - smoothstep(0.52, 0.6, ax)) * arm;
          float v = fore * (trunk + 0.6 * branch + 0.3 * twig)
                  + upper * (trunk * 1.0 + 0.35 * branch)
                  + calf * (trunk * 0.8 + 0.4 * branch)
                  + pec * (trunk * 0.7)
                  + back * (pow(smoothstep(thick - 0.05, 0.996, r1), 1.2) * 1.1 + 0.7 * branch + 0.35 * twig) * mix(0.6, 1.0, smoothstep(0.08, 0.22, ax));   // 背：兩側背闊肌和下背比中間的脊椎溝多
          f1VeinM = min(v, 1.2) * skin;
          h += f1VeinM * 0.0017 * (1.0 + 0.7 * back) * uVein;   // 背：皮膚面積大、光很平，血管要再鼓一點才看得到
        }
        h -= skin * f1n3(p * 650.0) * 0.00012 * uPore;           // 毛孔
        return h;
      }\n
      float f1Skin, f1Lea, f1Blk, f1Clo;
      float f1Shadow(vec3 wn) {
        vec4 sc = uShMat * vec4(vF1W + wn * 0.015, 1.0); vec3 q = sc.xyz / sc.w * 0.5 + 0.5;
        if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0 || q.z > 1.0) return 1.0;
        float s = 0.0; vec2 tx = vec2(1.0 / ${F1SH_N}.0);
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += step(q.z - 0.0012, texture2D(uShMap, q.xy + vec2(float(i), float(j)) * tx * 1.25).x);
        return s / 9.0;
      }\n` + sh.fragmentShader
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { float shf = mix(1.0, f1Shadow(normalize((vec4(normal, 0.0) * viewMatrix).xyz)), uShK);
        reflectedLight.directDiffuse *= shf; reflectedLight.directSpecular *= shf;
        float cv = clamp(vCav * uCav * (1.0 - step(abs(uKind - 2.0), 0.5)), 0.0, 0.92);   // 圍兜不套肉縫陰影（布上的皺褶不是肌肉）   // 肉縫陰影：凹處吃到的環境光、反光都變少，直射光也少一些
        reflectedLight.indirectDiffuse *= 1.0 - cv; reflectedLight.indirectSpecular *= 1.0 - cv * 0.8;
        reflectedLight.directDiffuse *= 1.0 - cv * 0.6; reflectedLight.directSpecular *= 1.0 - cv * 0.5; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      if (uKind > 2.5 && uKind < 3.5 && uHatRed > 0.0) {      // 帽子：皮革從深酒紅調成跟短褲、靴子一樣的鮮紅（毛邊、牛角不動）
        vec3 c0 = diffuseColor.rgb; float mx0 = max(c0.r, max(c0.g, c0.b)), mn0 = min(c0.r, min(c0.g, c0.b));
        float lea0 = smoothstep(2.5, 4.0, c0.r / (c0.g + 1e-3)) * smoothstep(0.45, 0.65, (mx0 - mn0) / (mx0 + 1e-4));
        diffuseColor.rgb *= mix(vec3(1.0), vec3(6.7, 5.3, 3.4), lea0 * uHatRed);
      }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      f1VeinM = 0.0;
      if (uKind < 1.5 && (uVein > 0.0 || uPore > 0.0)) {
        vec3 c0 = diffuseColor.rgb; float L0 = dot(c0, vec3(0.2126, 0.7152, 0.0722)), rg0 = c0.r / (c0.g + 1e-3);
        float skin0 = smoothstep(1.25, 1.6, rg0) * (1.0 - smoothstep(3.0, 4.5, rg0)) * smoothstep(0.015, 0.05, L0);
        skin0 *= 1.0 - smoothstep(0.47, 0.56, vObjP.z) * (1.0 - smoothstep(0.98, 1.04, vObjP.z)) * (1.0 - smoothstep(0.34, 0.40, abs(vObjP.x))) * step(uKind, 0.5);   // 短褲範圍：皮革上亮的地方顏色接近皮膚，不要長毛孔
        float H = f1SkinH(vObjP, skin0);
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx);
        float det = dot(sx, R1); vec2 dH = vec2(dFdx(H), dFdy(H));
        vec3 g = sign(det) * (dH.x * R1 + dH.y * R2);
        normal = normalize(abs(det) * normal - g);
        diffuseColor.rgb *= 1.0 - f1VeinM * uVein * vec3(0.10, 0.16, 0.10);   // 血管：皮下透出一點點偏冷的暗色
      }
      #ifdef F1_PAINT
      {   // 角色五：毛孔（遮罩：紅＝顏料、綠＝布料，這兩種地方沒有毛孔）
        vec2 pmk = texture2D(uPaintMap, vMapUv).rg;
        vec3 c0 = diffuseColor.rgb; float L0 = dot(c0, vec3(0.2126, 0.7152, 0.0722)), rg0 = c0.r / (c0.g + 1e-3);
        float sk = smoothstep(1.2, 1.5, rg0) * smoothstep(0.01, 0.04, L0) * (1.0 - max(pmk.r, pmk.g));
        vec3 pp = vObjP * uObjM;                                         // 公尺
        float fw = length(fwidth(pp));                                   // 一個像素蓋住幾公尺
        sk *= 1.0 - smoothstep(0.0005, 0.0014, fw);
        if (sk > 0.001) {
          float H = -sk * (f1n3(pp * 800.0) * 0.00009 + f1n3(pp * 2100.0) * 0.00004) * uPore;
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx);
          float det = dot(sx, R1); vec2 dH = vec2(dFdx(H), dFdy(H));
          normal = normalize(abs(det) * normal - sign(det) * (dH.x * R1 + dH.y * R2));
        }
      }
      #endif`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      {
        vec3 c = diffuseColor.rgb; float L = dot(c, vec3(0.2126, 0.7152, 0.0722));
        float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), sat = (mx - mn) / (mx + 1e-4), rg = c.r / (c.g + 1e-3);
        f1Lea = smoothstep(3.5, 6.0, rg) * smoothstep(0.55, 0.8, sat);
        f1Skin = smoothstep(1.25, 1.6, rg) * (1.0 - smoothstep(3.0, 4.5, rg)) * smoothstep(0.015, 0.05, L);
        f1Blk = (1.0 - smoothstep(0.012, 0.035, L)) * (1.0 - smoothstep(0.35, 0.6, sat)) * (1.0 - uNoBlk);
        f1Clo = (1.0 - smoothstep(0.18, 0.4, sat)) * smoothstep(0.05, 0.16, L);
        if (uKind > 0.5 && uKind < 1.5) { f1Lea = 0.0; f1Blk = 0.0; f1Clo *= 0.3; }      // 臉：鬍子不要亮光
        if (uKind > 1.5 && uKind < 4.5) f1Skin = 0.0;
        #ifdef F1_PAINT
        vec2 pmc = texture2D(uPaintMap, vMapUv).rg; float pm = pmc.r, cl = pmc.g;   // 角色五：紅＝藍色顏料、綠＝布料（短褲、纏布）
        f1Skin *= 1.0 - max(pm, cl); f1Lea *= 1.0 - cl; f1Blk *= 1.0 - cl; f1Clo = max(f1Clo * (1.0 - cl), cl);
        #endif                                  // 5 = 衣服裡露出來的脖子、手：照樣套皮膚效果                                                 // 圍兜、帽子沒有皮膚
        material.clearcoat = clamp(f1Skin * uOil * 0.55 + f1Lea * uLeather + f1Blk * uLeather * 0.6, 0.0, 1.0);
        material.clearcoatRoughness = mix(0.38, 0.2, f1Lea + f1Blk * 0.5);
        material.roughness = clamp(material.roughness * (1.0 - 0.25 * f1Skin * uOil), 0.06, 1.0);
        material.sheenColor = f1Skin * vec3(0.6, 0.16, 0.1) * uSss + f1Clo * vec3(0.85, 0.83, 0.8) * uSheen;
        material.sheenRoughness = mix(0.45, 0.85, f1Clo);
        totalEmissiveRadiance += f1Skin * uSss * diffuseColor.rgb * vec3(0.16, 0.04, 0.025);   // 皮膚暗面的紅潤（光在皮下散開的感覺）
        #ifdef F1_PAINT
        {
          // 油光只在貼圖標成油光的地方（額頭、鼻樑、顴骨、頭頂：粗糙度貼圖在那裡比較低），其他皮膚只留淡淡一層（2026-12-13 使用者：要真實、不要整片油亮）
          material.clearcoat *= mix(0.3, 1.0, 1.0 - smoothstep(0.3, 0.5, material.roughness));
          material.roughness = mix(material.roughness, max(material.roughness, 0.85), pm);   // 藍色顏料：霧面
          material.roughness = mix(material.roughness, max(material.roughness, 0.9), cl);    // 布料：霧面棉布（使用者：現在太油亮）
          material.clearcoat *= (1.0 - pm) * (1.0 - cl);
          totalEmissiveRadiance += uPaintCol * (pm * uPaintGlow);                              // 出手時發光（fighters/fighter5/stripes.js）
        }
        #endif
      }`)
      .replace('#include <opaque_fragment>', `{
        vec3 V = normalize(vViewPosition); float nv = clamp(dot(normal, V), 0.0, 1.0);
        float fres = pow(1.0 - nv, 2.6);
        float side = clamp(dot(normal, uRimDir) * 0.6 + 0.4, 0.0, 1.0);
        vec3 tint = mix(vec3(1.0), diffuseColor.rgb / max(0.04, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))), 0.55);
        outgoingLight += uRimCol * tint * fres * side * uRim * (0.35 + 0.65 * (f1Skin + f1Lea + f1Clo));
        outgoingLight += diffuseColor.rgb * uFillCol * clamp(dot(normal, uFillDir), 0.0, 1.0) * uFill * (1.0 - clamp(vCav * uCav * (1.0 - step(abs(uKind - 2.0), 0.5)), 0.0, 0.9));
      }
      outgoingLight *= uDim;
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => PT ? 'f1look_paint' : 'f1look';
}
// 第一個鬥士的凹凸／粗糙度貼圖（glTF 格式：綠色＝粗糙度、藍色＝金屬度）
const _f1Tex = {};
// 2026-12-13 ?prewarm（選角時先載入比賽）：貼圖改在背景執行緒解碼（createImageBitmap），不卡畫面。
//   實測：選好角色後第一次畫角色，上傳貼圖卡 1.8 秒，大多是 4096 貼圖在主執行緒解碼。
//   電梯時只先下載壓縮檔（f1TexFetch，四隻約 40 MB）；選好角色才解碼那兩隻（解碼後一張 4096 貼圖 64 MB，四隻都解碼太多）
//   結果跟一般讀圖一樣：解碼時先上下翻（＝一般讀圖的 flipY）、不做色彩轉換（貼圖內嵌的是 sRGB，轉了也一樣）
const BITMAP = new URLSearchParams(location.search).has('prewarm') && typeof createImageBitmap === 'function';
const _blob = {}, _pend = new Set();
const texUrl = name => /\.(png|jpg|webp)$/.test(name) ? `assets/${name}` : `assets/${name}.jpg`;   // 沒寫副檔名＝jpg；遮罩這類不能失真的用 png（2026-12-13 角色五：JPG 把紅綠兩種標記混在邊緣）
export function f1TexFetch(name) {
  if (!BITMAP || _blob[name]) return;
  _blob[name] = fetch(texUrl(name)).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); });
  _blob[name].catch(() => {});
}
export function f1Tex(name) {
  if (_f1Tex[name]) return _f1Tex[name];
  let t;
  if (BITMAP) {
    t = new THREE.Texture(); t.flipY = false;
    f1TexFetch(name);
    const p = _blob[name].then(b => createImageBitmap(b, { imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))
      .then(bmp => { t.image = bmp; t.needsUpdate = true; })
      .catch(err => new Promise(res => {   // 背景解碼失敗：改回一般讀圖
        console.warn('[prewarm] 背景解碼失敗，改用一般讀圖', name, err);
        new THREE.ImageLoader().load(texUrl(name), img => { t.image = img; t.flipY = true; t.needsUpdate = true; res(); }, undefined, () => res());
      }));
    _pend.add(p); p.finally(() => _pend.delete(p));
  } else t = new THREE.TextureLoader().load(texUrl(name));
  t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
  return (_f1Tex[name] = t);
}
// 背景解碼中的貼圖都好了（最多等 ms 毫秒）
export function f1TexReady(ms = 8000) { return Promise.race([Promise.all([..._pend]), new Promise(r => setTimeout(r, ms))]); }
// ?prewarm：先下載的四隻角色貼圖，沒選到的丟掉
export function f1TexDrop(prefix) {
  for (const n in _f1Tex) if (n.startsWith(prefix)) { _f1Tex[n].dispose(); delete _f1Tex[n]; }
  for (const n in _blob) if (n.startsWith(prefix)) delete _blob[n];
}
