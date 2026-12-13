// 2026-12-12 鬥士四（模型檔 fighter6）：護套、四條皮帶、前後圍裙
//   Mixamo 自動綁骨的問題（綁完量過）：
//   - 護套：約 89% 跟前臂，其餘分給上臂和手 → 手腕一轉、手肘一彎，硬的圓筒就被扭到
//   - 皮帶：99% 跟前臂（整條死黏在護套上）→ 模型是 T 字站姿、皮帶朝下；手臂一放下或舉起，皮帶會跟著轉成橫的翹出去
//   - 前後圍裙：被當成褲子綁（約 90% 在兩條腿上）→ 抬腿時圍裙被撕開
//   做法（載入後在遊戲裡改，不用回 Blender、不用重傳 Mixamo）：
//   ① 護套範圍的頂點全部改成 100% 跟前臂 → 整塊硬的
//   ② 每條皮帶做成鐘擺：上端固定在護套上，整條繞上端轉，永遠往下垂；手臂動、身體動會甩
//   ③ 圍裙（用底色貼圖的白色挑出來）把腿的權重移到髖部，前、後兩片像門片一樣繞腰帶那條線轉：
//      大腿往前抬 → 前片跟著翻開（不讓膨褲穿出來）；往後踢 → 後片翻開；跑步往後飄、加速和被打會甩、左右移動會擺
import * as THREE from 'three';

const STRAP_G = 9.8;          // 皮帶的重力（公尺／秒²）
const STRAP_DAMP = 3.2;       // 皮帶擺動的阻尼（越大越快停）
const AP_FREQ = 1.8, AP_DAMP = 0.3;   // 圍裙彈簧：頻率（次／秒）、阻尼
const AP_GAIN = 1.0, AP_LEAD = 0.06;  // 大腿抬幾度，圍裙就被頂開幾度，再多 3 度（膨褲比大腿粗）
const AP_MAX = 1.75, AP_ROLL = 0.7;   // 最多往前／後翻 100 度（踢腿大腿會抬到 90～110 度）、往左右擺 40 度（側躺時往下垂）
const AP_DRAG = 0.15;                 // 移動時往後飄：每秒移動一個身高 → 9 度
const AP_FOLLOW = 0.12;              // 跟著大腿版：大腿放下時圍裙慢慢落回去（秒）；抬起來時馬上跟（不會被腿穿過）
const AP_WX = 0.12;                  // 左右兩半各跟哪條腿：離中線 ±AP_WX（× 身高）以外完全跟同一邊，中間漸變
const AP_FLOOR = 0.6;                // 另一邊至少也被帶起 60%（膝蓋在中線附近，左右分太開會從中間裂開、大腿露出來）
const AP_REACH = 1.6;                // 圍裙下襬離髖關節多遠（× 大腿長；2026-12-13 量：到小腿中段）→ 這範圍內的小腿也會把圍裙頂開（跑步時後腳往上踢，膨褲才不會穿出後片）
const AP_DOOR = /apmode=door/.test(location.search);   // 舊版：整片像門一樣繞腰帶轉（跑步時包到臀部的布邊會翹成尖角、褲子會跑到圍裙前面）
const AP_SIDEK = +((location.search.match(/apside=([\d.]+)/) || [])[1] ?? 0.35);   // 左右飄只留 35%（2026-12-13：跑步時髖部跟跑的方向差 30 度，整片往旁邊甩 36 度 → 側面看像白色尖刺；?apside=1 回原本）
const AP_INERT = 3.5;                 // 加速、減速、被打時甩的量（約等於 1／圍裙長度）
// 2026-12-12 使用者「CORVUS 太暗，黑人皮膚可以做一點反光，身上的金屬手臂也可以反光」（鬥士一般是霧面，這兩處是使用者指定的例外，保持自然不誇張）
//   護套（下面 ① 挑出來的前臂圓筒）：金屬，反射角色用的環境（頭頂暖白光板、底下擂台紅）；皮膚：多一層薄薄的油光（亮光漆）
//   數值放在 F4LOOK，開發時可以直接改 .value 看效果
// 2026-12-13 褲子不准穿過圍裙：圍裙內面的位置記在一張小貼圖（左右 × 高度，每格 1% 身高），褲子的點超過就往後推
//   原因：圍裙跟髖部、膨褲跟腿，腿一動膨褲就鼓到圍裙前面（使用者：前後圍裙穿模，要完全不會）
const AP_GRID = { x0: -0.22, xw: 0.44, z0: 0.14, zw: 0.40, nx: 44, nz: 40 }, AP_MARGIN = 0.005;
export const F4LOOK = { uF4Metal: { value: 0.85 }, uF4MetalRough: { value: 0.32 }, uF4MetalLift: { value: 1.5 }, uF4Oil: { value: 0.55 }, uF4OilRough: { value: 0.24 } };

export function setupF4Cloth(f, mesh, texUrl) {
  const g = mesh.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, N = pos.count;
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const bones = mesh.skeleton.bones, bI = n => bones.findIndex(b => b.name === 'mixamorig' + n);
  const hipsI = bI('Hips'); if (hipsI < 0) return;
  // 綁定姿勢（T 字）下的骨頭位置：模型自己的座標
  const bindPos = i => new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert()).applyMatrix4(mesh.bindMatrixInverse);
  mesh.updateWorldMatrix(true, false);
  const m3 = new THREE.Matrix3().setFromMatrix4(mesh.matrixWorld).invert();
  const up = new THREE.Vector3(0, 1, 0).applyMatrix3(m3).normalize();
  const side = bindPos(bI('LeftUpLeg')).sub(bindPos(bI('RightUpLeg'))); side.addScaledVector(up, -side.dot(up)).normalize();   // 角色的左邊
  const fwd = new THREE.Vector3().crossVectors(side, up).normalize();                                                         // 角色的前方（用骨架算，不靠載入時面向哪裡）
  const v = new THREE.Vector3(), w = new THREE.Vector3();
  let y0 = Infinity, y1 = -Infinity; for (let i = 0; i < N; i++) { const y = v.fromBufferAttribute(pos, i).dot(up); if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const H = y1 - y0, yN = p => (p.dot(up) - y0) / H;           // 高度換成「身高的幾分之幾」（0 = 腳底、1 = 頭頂）
  const hipsL = bindPos(hipsI);
  const setOnly = (i, b) => { si.setXYZW(i, b, 0, 0, 0); sw.setXYZW(i, 1, 0, 0, 0); };
  const aStrap = new Float32Array(N), aAp = new Float32Array(N), aApSide = new Float32Array(N), aMetal = new Float32Array(N);
  const done = g.userData.f4cloth;                                 // 同一份形狀（玩家、對手都選鬥士四）只改一次權重
  const straps = [];

  for (const side of ['Left', 'Right']) {
    const eI = bI(side + 'ForeArm'), hI = bI(side + 'Hand'); if (eI < 0 || hI < 0) continue;
    const E = bindPos(eI), Wr = bindPos(hI), ax = Wr.clone().sub(E), L2 = ax.lengthSq();
    const strapV = [];
    for (let i = 0; i < N; i++) {
      v.fromBufferAttribute(pos, i).sub(E); const t = v.dot(ax) / L2; if (t < -0.05 || t > 1.0) continue;
      w.copy(ax).multiplyScalar(t); const off = v.clone().sub(w), r = off.length() / H, down = -off.dot(up) / H;
      if (r < 0.075 && t >= 0.15 && t <= 0.96 && down < 0.055) {   // ① 護套（和裡面的前臂）：100% 跟前臂；靠手肘那頭 0.15～0.22 漸變，接縫不會裂
        aMetal[i] = Math.max(aMetal[i], THREE.MathUtils.smoothstep(t, 0.15, 0.22));   // 護套是金屬（裡面的前臂被包住看不到）
        if (done) continue;
        const a = THREE.MathUtils.smoothstep(t, 0.15, 0.22);
        if (a >= 0.999) { setOnly(i, eI); continue; }
        const ids = [si.getX(i), si.getY(i), si.getZ(i), si.getW(i)], ws = [sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)];
        let k = ids.indexOf(eI); if (k < 0) { k = ws.indexOf(Math.min(...ws)); ids[k] = eI; ws[k] = 0; }
        for (let j = 0; j < 4; j++) if (j !== k) ws[j] *= 1 - a;
        ws[k] = 1 - ws.reduce((s, x, j) => s + (j === k ? 0 : x), 0);
        si.setXYZW(i, ids[0], ids[1], ids[2], ids[3]); sw.setXYZW(i, ws[0], ws[1], ws[2], ws[3]);
      } else if (down >= 0.04 && down < 0.2 && r < 0.22 && t <= 0.95 && (t >= 0.12 || down >= 0.058)) strapV.push([i, t]);
      // ② 護套底下垂下來的：皮帶。大拇指（t > 0.95）不算；靠手肘那頭（t < 0.12）只算護套底下的部分，手肘的環不算
      //   （2026-12-12 第一版把 t < 0.12 整段切掉，結果靠手肘那條皮帶的邊沒挑到 → 皮帶垂下時邊緣留在原地，拉出一大片三角形）
    }
    if (strapV.length < 20) continue;
    // 每隻手兩條：沿著手臂方向（t）找最大的空隙分成兩條
    strapV.sort((p, q) => p[1] - q[1]);
    let gap = 0, cut = strapV.length >> 1; for (let k = 1; k < strapV.length; k++) { const d = strapV[k][1] - strapV[k - 1][1]; if (d > gap) { gap = d; cut = k; } }
    for (const grp of [strapV.slice(0, cut), strapV.slice(cut)]) {
      if (grp.length < 10) continue;
      let top = -Infinity, bot = Infinity; for (const [i] of grp) { const y = yN(v.fromBufferAttribute(pos, i)); if (y > top) top = y; if (y < bot) bot = y; }
      const piv = new THREE.Vector3(); let n = 0; for (const [i] of grp) { v.fromBufferAttribute(pos, i); if (yN(v) > top - 0.012) { piv.add(v); n++; } } piv.divideScalar(n);
      const id = straps.length + 1;
      for (const [i] of grp) { aStrap[i] = id; if (!done) setOnly(i, eI); }
      // 上端固定點、原本往下的方向：記在前臂骨頭的區域座標
      const toBone = new THREE.Matrix4().multiplyMatrices(mesh.skeleton.boneInverses[eI], mesh.bindMatrix);
      const pL = piv.clone().applyMatrix4(toBone), dL = up.clone().negate().transformDirection(toBone);
      straps.push({ bone: bones[eI], pL, dL, len: (top - bot) * H, x: new THREE.Vector3(), vel: new THREE.Vector3(), init: false });
    }
  }
  si.needsUpdate = sw.needsUpdate = true;
  g.setAttribute('aStrap', new THREE.BufferAttribute(aStrap, 1));
  if (!g.attributes.aMetal) g.setAttribute('aMetal', new THREE.BufferAttribute(aMetal, 1));
  if (!g.attributes.aAp) { g.setAttribute('aAp', new THREE.BufferAttribute(aAp, 1)); g.setAttribute('aApSide', new THREE.BufferAttribute(aApSide, 1)); g.setAttribute('aApN', new THREE.BufferAttribute(new Float32Array(N), 1)); g.setAttribute('aApW', new THREE.BufferAttribute(new Float32Array(N).fill(0.5), 1)); }

  const u = { uStrapP: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) }, uStrapQ: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 1)) },
    uApP: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uApQ: { value: [new THREE.Vector4(0, 0, 0, 1), new THREE.Vector4(0, 0, 0, 1)] },
    uApTex: { value: null }, uApOn: { value: 0 }, uApFrame: { value: new THREE.Matrix4() }, uApFwdB: { value: new THREE.Vector3() }, uHips: { value: new THREE.Matrix4() }, uHipsInv: { value: new THREE.Matrix4() },
    uApMode: { value: AP_DOOR ? 0 : 1 }, uApT: { value: new THREE.Vector2() }, uApR: { value: new THREE.Vector2() }, uLegF: { value: new THREE.Vector2() }, uLegB: { value: new THREE.Vector2() }, uApAx: { value: new THREE.Vector3(1, 0, 0) }, uApFw: { value: new THREE.Vector3(0, 0, 1) } };
  const ROT = 'vec3 f4rot(vec4 q, vec3 d) { return d + 2.0 * cross(q.xyz, cross(q.xyz, d) + q.w * d); }\n'
    // 圍裙每個頂點轉多少（2026-12-13 跟著大腿版）：繞兩個髖關節的連線轉；角度＝max（彈簧自己晃的角度, 這個頂點後面那條大腿的角度）
    //   aApW：這個頂點偏左邊多少（0＝右大腿、1＝左大腿、中間漸變）→ 左半邊跟左腿、右半邊跟右腿，中間平順過渡（像布被膝蓋頂起來）
    + 'uniform float uApMode; uniform vec2 uApT, uApR, uLegF, uLegB; uniform vec3 uApAx, uApFw; attribute float aApW;\n'
    + 'vec4 f4qaa(vec3 a, float t) { return vec4(a * sin(0.5 * t), cos(0.5 * t)); }\n'
    + 'vec4 f4qmul(vec4 a, vec4 b) { return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }\n'
    + 'vec4 f4apq(int sd, float wl) { if (uApMode < 0.5) return uApQ[sd];\n'
    + '  float wL = mix(' + AP_FLOOR.toFixed(2) + ', 1.0, wl), wR = mix(' + AP_FLOOR.toFixed(2) + ', 1.0, 1.0 - wl);\n'
    + '  float th = sd == 0 ? max(uApT.x, max(uLegF.x * wL, uLegF.y * wR)) : min(uApT.y, min(uLegB.x * wL, uLegB.y * wR));\n'
    + '  return f4qmul(f4qaa(uApAx, th), f4qaa(uApFw, sd == 0 ? uApR.x : uApR.y)); }\n';
  for (const mat of mats) {
    const prev = mat.onBeforeCompile, pk = mat.customProgramCacheKey && mat.customProgramCacheKey.bind(mat);
    mat.onBeforeCompile = (sh, r) => {
      prev && prev.call(mat, sh, r);
      Object.assign(sh.uniforms, u, F4LOOK);
      // 圍裙：每個頂點轉的角度＝整片的角度 × aAp（腰帶下一小段從 0 漸變到 1，接縫不會裂）
      const APQ = 'vec4 f4q = normalize(mix(vec4(0.0, 0.0, 0.0, 1.0), f4apq(int(aApSide + 0.5), aApW), aAp));';
      if (AP_DBG) { sh.vertexShader = 'varying float vApDbg; varying float vApW;\n' + sh.vertexShader; sh.fragmentShader = 'varying float vApDbg; varying float vApW;\n' + sh.fragmentShader.replace('#include <opaque_fragment>',
        'if (vApDbg > 0.5) outgoingLight = vApDbg < 1.5 ? mix(vec3(0.1, 0.9, 0.2), vec3(0.9, 0.95, 0.2), vApW) : vApDbg < 2.5 ? mix(vec3(0.1, 0.8, 0.9), vec3(0.2, 0.3, 0.9), vApW) : vApDbg < 3.5 ? vec3(1.0, 0.1, 0.1) : vec3(0.15, 0.25, 1.0);\n'
        + 'else if (dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) > 0.4 && vF4Metal < 0.5 && f1Skin < 0.5) outgoingLight = vec3(1.0, 0.9, 0.0);\n#include <opaque_fragment>'); }
      sh.vertexShader = 'uniform vec3 uStrapP[4]; uniform vec4 uStrapQ[4]; uniform vec3 uApP[2]; uniform vec4 uApQ[2]; attribute float aStrap; attribute float aAp; attribute float aApSide; attribute float aMetal; varying float vF4Metal;\n'
        + 'uniform sampler2D uApTex; uniform float uApOn; uniform mat4 uApFrame; uniform vec3 uApFwdB; uniform mat4 uHips; uniform mat4 uHipsInv; attribute float aApN;\n' + ROT + sh.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vF4Metal = aMetal;' + (AP_DBG ? '\n  vApDbg = aAp > 0.0 ? (aApSide > 0.5 ? 2.0 : 1.0) : aApN > 0.5 ? 2.0 + aApN : 0.0; vApW = aApW;' : ''))
        .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
  if (aStrap > 0.5) objectNormal = f4rot(uStrapQ[int(aStrap + 0.5) - 1], objectNormal);
  else if (aAp > 0.0) { ${APQ} objectNormal = f4rot(f4q, objectNormal); }`)
        .replace('#include <skinning_vertex>', `#include <skinning_vertex>
  if (aStrap > 0.5) { int k = int(aStrap + 0.5) - 1; transformed = uStrapP[k] + f4rot(uStrapQ[k], transformed - uStrapP[k]); }
  else if (aAp > 0.0) { ${APQ} vec3 f4p = uApP[int(aApSide + 0.5)]; transformed = f4p + f4rot(f4q, transformed - f4p); }
  else if (aApN > 0.5 && uApOn > 0.5) {   // 褲子（跟腿走）不准穿過圍裙：轉回「圍裙沒翻開」→ 換回綁定姿勢的座標 → 查圍裙內面在哪 → 超過就往後推
    int sd = int(aApN + 0.5) - 1; vec4 aq = f4apq(sd, aApW); vec3 aP = uApP[sd];
    vec3 pb = (uHipsInv * vec4(aP + f4rot(vec4(-aq.xyz, aq.w), transformed - aP), 1.0)).xyz;
    vec3 c = (uApFrame * vec4(pb, 1.0)).xyz;   // x：左右、y：高度、z：往前（× 身高）
    vec2 tc = vec2((c.x - ${AP_GRID.x0.toFixed(3)}) / ${AP_GRID.xw.toFixed(3)}, (c.y - ${AP_GRID.z0.toFixed(3)}) / ${AP_GRID.zw.toFixed(3)});
    if (tc.x > 0.0 && tc.x < 1.0 && tc.y > 0.0 && tc.y < 1.0) {
      vec4 hf = texture2D(uApTex, tc);   // r：前片內面（褲子要在它後面）、g：後片內面（褲子要在它前面）、b／a：前／後片的範圍
      float dd = sd == 0 ? min(0.0, hf.r - c.z) * hf.b : max(0.0, hf.g - c.z) * hf.a;
      if (dd != 0.0) transformed += f4rot(aq, mat3(uHips) * (uApFwdB * dd));
    }
  }`);
      // 金屬護套、皮膚油光（f1Skin 是 fighter1/look.js 依顏色算的皮膚程度）
      sh.fragmentShader = 'uniform float uF4Metal, uF4MetalRough, uF4MetalLift, uF4Oil, uF4OilRough; varying float vF4Metal;\n' + sh.fragmentShader
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      metalnessFactor = mix(metalnessFactor, uF4Metal, vF4Metal);
      roughnessFactor = mix(roughnessFactor, uF4MetalRough, vF4Metal);
      diffuseColor.rgb *= mix(1.0, uF4MetalLift, vF4Metal);          // 金屬反射的顏色＝底色：原本的深灰太暗、反射看不出來，提亮一點（像槍鐵）`)
        .replace('#include <lights_fragment_begin>', `{ float oil = f1Skin * (1.0 - vF4Metal);
        material.clearcoat = max(material.clearcoat, oil * uF4Oil);
        material.clearcoatRoughness = mix(material.clearcoatRoughness, uF4OilRough, oil);
        material.roughness = clamp(material.roughness * (1.0 - 0.4 * oil * uF4Oil), 0.06, 1.0); }   // 皮膚本身也滑一點（油光不只一個小亮點）
      #include <lights_fragment_begin>`);
    };
    mat.customProgramCacheKey = () => (pk ? pk() : '') + '|f4cloth';
    mat.needsUpdate = true;
  }
  // 圍裙：轉軸（腰帶那條線）記在髖部骨頭的區域座標；兩條大腿在 T 字站姿時往前的角度（之後量「比原本多抬了幾度」）
  const hips = bones[hipsI];
  const toHips = new THREE.Matrix4().multiplyMatrices(mesh.skeleton.boneInverses[hipsI], mesh.bindMatrix);
  const legs = [['LeftUpLeg', 'LeftLeg', 'LeftFoot'], ['RightUpLeg', 'RightLeg', 'RightFoot']].map(([a, b, c]) => {
    const d = bindPos(bI(b)).sub(bindPos(bI(a)));
    return { hip: bones[bI(a)], knee: bones[bI(b)], foot: bones[bI(c)], p0: Math.atan2(d.dot(fwd), -d.dot(up)) };
  }).filter(l => l.hip && l.knee);
  const aps = [0, 1].map(() => ({ t: 0, tv: 0, r: 0, rv: 0 }));                  // t：往前翻的角度（負＝往後）、r：往左右擺的角度
  f.f4cloth = { mesh, straps, u, hips, hipsI, aps, legs, toHips, H, upH: up.clone().transformDirection(toHips), fwdH: fwd.clone().transformDirection(toHips), sideH: side.clone().transformDirection(toHips) };
  if (!done) g.userData.f4cloth = true;
  // ③ 圍裙：底色貼圖讀進來以後，挑出腰帶以下的白色布片（褲子是黑的）
  if (!done) pickApron(g, texUrl, { up, fwd, side, y0, H, hipsL, hipsI, bones, bI }).catch(err => console.warn('鬥士四圍裙沒挑出來：', err));
}

async function pickApron(g, url, o) {
  const img = await createImageBitmap(await (await fetch(url)).blob(), { resizeWidth: 512, resizeHeight: 512 });
  const cv = new OffscreenCanvas(512, 512), cx = cv.getContext('2d'); cx.drawImage(img, 0, 0); const px = cx.getImageData(0, 0, 512, 512).data;
  const pos = g.attributes.position, uv = g.attributes.uv, N = pos.count;
  const side = o.side;
  const legI = new Set(['LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'].map(o.bI).filter(i => i >= 0));
  const lum = i => { const x = Math.min(511, Math.max(0, Math.floor(uv.getX(i) * 512))), y = Math.min(511, Math.max(0, Math.floor((1 - uv.getY(i)) * 512))), k = (y * 512 + x) * 4; return (px[k] * 0.3 + px[k + 1] * 0.59 + px[k + 2] * 0.11) / 255; };
  const v = new THREE.Vector3(), TOP = 0.495, HEM = 0.22;        // 腰帶下緣、下襬（身高比例；2026-12-12 量 fighter6）
  const LG = 0.8, WHITE = 0.45 ** LG, NOTBLK = 0.25 ** LG;         // 2026-12-12 底色貼圖提亮過（衣服亮度 v → v^0.8，使用者「CORVUS 太暗」）：門檻跟著換算，挑出來的範圍跟原本一樣
  const sel = new Uint8Array(N), TOPS = [TOP, TOP];
  // 2026-12-13：模型已在 Blender 照圍裙薄殼切開（assets/fighter6/f7_geo.bin，aTag 1＝前片、2＝後片）→ 直接用，不用再照貼圖猜、也不用剪
  const tagA = g.attributes.aTag;
  if (tagA) { for (let i = 0; i < N; i++) { const t = tagA.getX(i); if (t === 1 || t === 2) { sel[i] = t; const y = (v.fromBufferAttribute(pos, i).dot(o.up) - o.y0) / o.H; if (y < 0.6) TOPS[t - 1] = TOPS[t - 1] === TOP ? y : Math.max(TOPS[t - 1], y); } } }
  else for (let i = 0; i < N; i++) {
    v.fromBufferAttribute(pos, i); const y = (v.dot(o.up) - o.y0) / o.H; if (y > TOP || y < HEM) continue;
    const d = v.clone().sub(o.hipsL), x = Math.abs(d.dot(side)) / o.H, z = d.dot(o.fwd) / o.H;
    if (x < (z > 0 ? 0.09 : 0.14) && lum(i) > WHITE) sel[i] = z > 0 ? 1 : 2;
  }
  // 從白色布片往外填滿：相連、不是黑色褲子（亮度 0.25 以上）、在圍裙範圍附近的頂點都算
  //   布片邊緣烤得比較暗、中間那條金線比白布暗，都要包進來（只長兩圈的版本金線沒挑到 → 剪開後圍裙上一個個破洞）
  const idx = g.index, vi = idx ? t => idx.getX(t) : t => t, TC = idx ? idx.count : N;   // 沒合併頂點的模型（測試頁直接讀 FBX）也能用
  const box = new Uint8Array(N), zs = new Int8Array(N);              // 圍裙範圍附近（前片／後片）
  for (let i = 0; i < N; i++) { v.fromBufferAttribute(pos, i); const y = (v.dot(o.up) - o.y0) / o.H; if (y > TOP + 0.005 || y < HEM - 0.03) continue;
    const d = v.sub(o.hipsL), x = Math.abs(d.dot(side)) / o.H, z = d.dot(o.fwd); zs[i] = z > 0 ? 1 : 2; if (x < (z > 0 ? 0.12 : 0.17)) box[i] = 1; }
  const deg = new Uint32Array(N + 1); for (let t = 0; t < TC; t++) deg[vi(t) + 1]++; for (let i = 0; i < N; i++) deg[i + 1] += deg[i];   // 每個頂點用到哪些三角形
  const tris = new Uint32Array(TC); { const fill = deg.slice(0, N); for (let t = 0; t < TC; t++) tris[fill[vi(t)]++] = t - t % 3; }
  const nbrs = (i, fn) => { for (let k = deg[i]; k < deg[i + 1]; k++) { const t = tris[k]; fn(vi(t)); fn(vi(t + 1)); fn(vi(t + 2)); } };
  if (!tagA) { const queue = []; for (let i = 0; i < N; i++) if (sel[i]) queue.push(i);
    while (queue.length) { const i = queue.pop(), s = sel[i]; nbrs(i, q => { if (!sel[q] && box[q] && zs[q] === s && lum(q) > NOTBLK) { sel[q] = s; queue.push(q); } }); } }
  // 補洞：範圍裡沒挑到、而且從外面的褲子走不過去的頂點（被白布包住的金線暗紋、黑點）也算圍裙
  if (idx && !tagA) { const out = new Uint8Array(N), queue = [];                // 沒合併頂點的模型每個三角形各自分開，判斷不了「包住」，跳過
    for (let i = 0; i < N; i++) if (!sel[i] && !box[i]) nbrs(i, q => { if (!sel[q] && box[q] && !out[q]) { out[q] = 1; queue.push(q); } });
    while (queue.length) nbrs(queue.pop(), q => { if (!sel[q] && box[q] && !out[q]) { out[q] = 1; queue.push(q); } });
    // 只補小塊（金線暗紋、黑點）；大塊的是藏在圍裙後面那層褲子，不能跟著翻（會變成一片片黑色碎片）
    const seen = new Uint8Array(N), sizes = [];
    for (let i = 0; i < N; i++) { if (!box[i] || sel[i] || out[i] || seen[i]) continue;
      const isl = [i]; seen[i] = 1; for (let k = 0; k < isl.length; k++) nbrs(isl[k], q => { if (box[q] && !sel[q] && !out[q] && !seen[q]) { seen[q] = 1; isl.push(q); } });
      sizes.push(isl.length); if (isl.length <= 120) for (const q of isl) sel[q] = zs[q]; }
    g.userData.f4holes = sizes.sort((a, b) => b - a).slice(0, 12); }
  // 把圍裙從褲子上剪開：圍裙和褲子共用的邊界頂點複製一份給褲子用（權重照原本跟腿）
  //   不剪的話，圍裙一翻開，連到褲子的三角形會被拉成一片片黑色碎片（2026-12-12 遊戲裡看到的）
  if (idx && !tagA) {
    const need = new Int32Array(N).fill(-1); let extra = 0;
    for (let t = 0; t < TC; t += 3) { const tri = [vi(t), vi(t + 1), vi(t + 2)], n = tri.filter(q => sel[q]).length; if (n === 0 || n === 3) continue; for (const q of tri) if (sel[q] && need[q] < 0) need[q] = N + extra++; }
    if (extra) {
      for (const name of Object.keys(g.attributes)) {
        const at = g.attributes[name], s = at.itemSize, src = at.array, dst = new src.constructor((N + extra) * s); dst.set(src);
        for (let i = 0; i < N; i++) if (need[i] >= 0) dst.copyWithin(need[i] * s, i * s, i * s + s);
        g.setAttribute(name, new THREE.BufferAttribute(dst, s, at.normalized));
      }
      const ia = N + extra > 65535 && !(idx.array instanceof Uint32Array) ? new Uint32Array(idx.array) : idx.array.slice();
      for (let t = 0; t < TC; t += 3) { const tri = [ia[t], ia[t + 1], ia[t + 2]], n = tri.filter(q => sel[q]).length; if (n === 0 || n === 3) continue; for (let j = 0; j < 3; j++) if (sel[tri[j]]) ia[t + j] = need[tri[j]]; }
      g.setIndex(new THREE.BufferAttribute(ia, 1));
    }
    g.userData.f4split = extra;
  }
  // （試過把圍裙後面那層灰白表面改讀褲子黑布的貼圖位置：平常站著時圍裙上會冒出黑點 → 2026-12-12 撤掉）
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;   // 剪開後屬性換成新的，這時才拿
  const aAp = g.attributes.aAp, aSide = g.attributes.aApSide; let n = 0;
  const hinge = [new THREE.Vector3(), new THREE.Vector3()], hn = [0, 0];   // 轉軸：前、後片最上緣的中間
  for (let i = 0; i < N; i++) {
    if (!sel[i]) continue; n++;
    const T0 = TOPS[sel[i] - 1], y = (v.fromBufferAttribute(pos, i).dot(o.up) - o.y0) / o.H, t = Math.min(1, Math.max(0, (T0 - y) / (T0 - HEM)));
    const a = Math.min(1, t / 0.12);                                // 腰帶下一小段逐漸把腿的權重移走
    const ids = [si.getX(i), si.getY(i), si.getZ(i), si.getW(i)], ws = [sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)];
    let moved = 0; for (let k = 0; k < 4; k++) if (legI.has(ids[k])) { moved += ws[k] * a; ws[k] *= 1 - a; }
    let hk = ids.indexOf(o.hipsI); if (hk < 0) { hk = ws.indexOf(Math.min(...ws)); moved += ws[hk]; ids[hk] = o.hipsI; ws[hk] = 0; }
    ws[hk] += moved; si.setXYZW(i, ids[0], ids[1], ids[2], ids[3]); sw.setXYZW(i, ws[0], ws[1], ws[2], ws[3]);
    const r = Math.min(1, t / 0.15); aAp.setX(i, r * r * (3 - 2 * r)); aSide.setX(i, sel[i] === 2 ? 1 : 0);   // 腰帶下 15% 漸變，下面整片一起轉
    if (y > T0 - 0.02) { hinge[sel[i] - 1].add(v); hn[sel[i] - 1]++; }
  }
  { const aW = g.attributes.aApW, P2 = g.attributes.position;   // 偏左多少（褲子也要：④ 推褲子時用同樣的角度）
    let c0 = Infinity, c1 = -Infinity; for (let i = 0; i < P2.count; i++) { const x = v.fromBufferAttribute(P2, i).dot(side); if (x < c0) c0 = x; if (x > c1) c1 = x; }
    const cx = (c0 + c1) / 2;                                        // 身體左右的正中間（用網格本身量；骨頭的綁定位置跟網格座標差一截）
    if (aW) { for (let i = 0; i < aW.count; i++) { const x = (v.fromBufferAttribute(P2, i).dot(side) - cx) / o.H, r = Math.min(1, Math.max(0, (x + AP_WX) / (2 * AP_WX))); aW.setX(i, r * r * (3 - 2 * r)); } aW.needsUpdate = true; } }
  g.userData.f4hinge = hinge.map((h, k) => (hn[k] ? h.divideScalar(hn[k])
    : o.hipsL.clone().addScaledVector(o.up, TOP * o.H + o.y0 - o.hipsL.dot(o.up)).addScaledVector(o.fwd, (k ? -0.1 : 0.1) * o.H)).toArray());
  si.needsUpdate = sw.needsUpdate = aAp.needsUpdate = aSide.needsUpdate = true;
  g.userData.f4apron = n; g.userData.f4tops = TOPS;
  // ④ 圍裙內面高度表＋要檢查的褲子頂點（aApN：1＝前片前面那些、2＝後片後面那些；只算主要跟腿走的頂點，腰帶、手不算）
  { const G = AP_GRID, NX = G.nx, NZ = G.nz, lim = [new Float32Array(NX * NZ).fill(NaN), new Float32Array(NX * NZ).fill(NaN)];
    const fr = o2 => { const d = v.clone().sub(o.hipsL); return [d.dot(side) / o.H, (v.dot(o.up) - o.y0) / o.H, d.dot(o.fwd) / o.H]; };
    for (let i = 0; i < N; i++) { if (!sel[i]) continue; v.fromBufferAttribute(pos, i); const [x, z, d] = fr();
      const cx = Math.floor((x - G.x0) / G.xw * NX), cz = Math.floor((z - G.z0) / G.zw * NZ); if (cx < 0 || cx >= NX || cz < 0 || cz >= NZ) continue;
      const k = sel[i] - 1, c = cz * NX + cx, L = lim[k]; L[c] = isNaN(L[c]) ? d : k === 0 ? Math.min(L[c], d) : Math.max(L[c], d); }
    const foot = lim.map(L => Float32Array.from(L, x => isNaN(x) ? 0 : 1));
    for (const [k, L] of lim.entries()) for (let it = 0; it < 8; it++) { const P = L.slice();   // 空格用旁邊的值補（內插時邊緣不會抓到怪數字）
      for (let cz = 0; cz < NZ; cz++) for (let cx = 0; cx < NX; cx++) { const c = cz * NX + cx; if (!isNaN(P[c])) continue; let s = 0, n2 = 0;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x2 = cx + a, z2 = cz + b; if (x2 < 0 || x2 >= NX || z2 < 0 || z2 >= NZ) continue; const q = P[z2 * NX + x2]; if (!isNaN(q)) { s += q; n2++; } }
        if (n2) L[c] = s / n2; } }
    const data = new Uint16Array(NX * NZ * 4), H16 = THREE.DataUtils.toHalfFloat;
    for (let c = 0; c < NX * NZ; c++) { data[c * 4] = H16(isNaN(lim[0][c]) ? 9 : lim[0][c] - AP_MARGIN); data[c * 4 + 1] = H16(isNaN(lim[1][c]) ? -9 : lim[1][c] + AP_MARGIN); data[c * 4 + 2] = H16(foot[0][c]); data[c * 4 + 3] = H16(foot[1][c]); }
    const tex = new THREE.DataTexture(data, NX, NZ, THREE.RGBAFormat, THREE.HalfFloatType); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.flipY = false; tex.needsUpdate = true;
    const fm = new THREE.Matrix4().set(side.x / o.H, side.y / o.H, side.z / o.H, -o.hipsL.dot(side) / o.H, o.up.x / o.H, o.up.y / o.H, o.up.z / o.H, -o.y0 / o.H, o.fwd.x / o.H, o.fwd.y / o.H, o.fwd.z / o.H, -o.hipsL.dot(o.fwd) / o.H, 0, 0, 0, 1);
    const aN = g.attributes.aApN, pos2 = g.attributes.position; let nn = 0;   // 剪開後頂點變多：用新的位置屬性
    for (let i = 0; i < aN.count; i++) { if (i < N && sel[i]) continue; let lw = 0; for (let k = 0; k < 4; k++) if (legI.has(si.getComponent(i, k))) lw += sw.getComponent(i, k); if (lw < 0.5) continue;
      v.fromBufferAttribute(pos2, i); const [x, z, d] = fr(); if (z < G.z0 || z > G.z0 + G.zw || Math.abs(x) > 0.22) continue; aN.setX(i, d > 0 ? 1 : 2); nn++; }
    aN.needsUpdate = true;
    g.userData.f4apGrid = { tex, frame: fm, fwdB: o.fwd.clone().multiplyScalar(o.H), n: nn, cells: foot.map(F => F.reduce((a, b) => a + b, 0)) }; }
}

const _s = new THREE.Vector3(), _t = new THREE.Vector3();
const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qm = new THREE.Quaternion(), _qi = new THREE.Quaternion();
const AP_DBG = /apdbg/.test(location.search);   // 除錯：圍裙前片綠、後片青、要推的褲子紅／藍、沒算進圍裙的白布黃
export function stepF4Cloth(f, dt) {
  const C = f.f4cloth, M = C.mesh; M.updateWorldMatrix(true, false);
  const h = Math.min(dt, 0.05) / 4;
  M.getWorldQuaternion(_qm); _qi.copy(_qm).invert();
  // ② 皮帶：鐘擺（末端是一個點，被重力往下拉、跟上端保持固定長度）
  C.straps.forEach((s, k) => {
    s.bone.updateWorldMatrix(true, false);
    const P0 = _p.copy(s.pL).applyMatrix4(s.bone.matrixWorld);
    const len = s.len * M.getWorldScale(_r).y;
    const rigid = _d.copy(s.dL).transformDirection(s.bone.matrixWorld);           // 皮帶如果死黏在前臂上會指的方向
    if (!s.init || s.x.distanceTo(P0) > len * 3) { s.x.copy(P0).addScaledVector(new THREE.Vector3(0, -1, 0), len); s.vel.set(0, 0, 0); s.init = true; }
    for (let i = 0; i < 4; i++) {
      s.vel.y -= STRAP_G * h; s.vel.multiplyScalar(Math.exp(-STRAP_DAMP * h));
      const prev = s.x.clone(); s.x.addScaledVector(s.vel, h);
      _r.subVectors(s.x, P0); if (_r.lengthSq() < 1e-8) _r.copy(rigid);
      // 不擋「擺進護套」：手腕翻過來、掛點轉到護套上面時，擋了皮帶會被卡成橫的；不擋只是上端一小段藏在護套裡（2026-12-12）
      s.x.copy(P0).addScaledVector(_r.normalize(), len);
      s.vel.subVectors(s.x, prev).divideScalar(h);
    }
    const dir = _r.subVectors(s.x, P0).normalize();
    _q.setFromUnitVectors(rigid, dir);                                              // 死黏的方向 → 實際垂下的方向
    const q = _q.premultiply(_qi).multiply(_qm);                                     // 世界 → 模型自己的座標
    C.u.uStrapQ.value[k].set(q.x, q.y, q.z, q.w);
    C.u.uStrapP.value[k].copy(M.worldToLocal(P0.clone()));
  });
  // ③ 圍裙：前、後兩片繞腰帶那條線轉（往前後翻＋往左右擺），各一個彈簧
  const hg = M.geometry.userData.f4hinge; if (!hg || !C.legs.length) return;      // 底色貼圖還沒讀完、圍裙還沒挑出來
  const AG = M.geometry.userData.f4apGrid;
  if (AG && !/apclip=off/.test(location.search)) {                                 // ④ 褲子不准穿過圍裙：髖部的蒙皮矩陣（網格自己的座標）
    if (!C.u.uApOn.value) { C.u.uApTex.value = AG.tex; C.u.uApFrame.value.copy(AG.frame); C.u.uApFwdB.value.copy(AG.fwdB); C.u.uApOn.value = 1; }
    C.hips.updateWorldMatrix(true, false);
    const Mh = C.u.uHips.value.multiplyMatrices(C.hips.matrixWorld, M.skeleton.boneInverses[C.hipsI]).premultiply(M.bindMatrixInverse).multiply(M.bindMatrix);
    C.u.uHipsInv.value.copy(Mh).invert();
  }
  C.hingeL ??= hg.map(a => new THREE.Vector3().fromArray(a).applyMatrix4(C.toHips));
  const root = f.mesh.getWorldPosition(new THREE.Vector3());
  C.rootPrev ??= root.clone(); C.rootVel ??= new THREE.Vector3();
  const vel = root.clone().sub(C.rootPrev).divideScalar(Math.max(dt, 1e-4)); C.rootPrev.copy(root);
  const acc = vel.clone().sub(C.rootVel).divideScalar(Math.max(dt, 1e-4)); C.rootVel.copy(vel);
  C.hips.updateWorldMatrix(true, false); const HW = C.hips.matrixWorld;
  const upW = C.upH.clone().transformDirection(HW), fwdW = C.fwdH.clone().transformDirection(HW), sideW = C.sideH.clone().transformDirection(HW);
  // 大腿比 T 字站姿多往前（後）抬了幾度：抬最多的那條把前（後）片頂開
  let pF = 0, pB = 0; const pk = [0, 0];
  const pkF = [0, 0], pkB = [0, 0];
  C.legs.forEach((l, k) => { const d = l.knee.getWorldPosition(_d).sub(l.hip.getWorldPosition(_p)); const p = Math.atan2(d.dot(fwdW), -d.dot(upW)) - l.p0; pk[k] = p; if (p > pF) pF = p; if (p < pB) pB = p;
    pkF[k] = pkB[k] = p;
    if (!AP_DOOR && l.foot) {   // 小腿上離髖關節在圍裙長度以內的點（膝蓋往下 1/4、1/2）：後腳往上踢時把後片頂開
      const R = AP_REACH * d.length(), K = l.knee.getWorldPosition(_r), Fo = l.foot.getWorldPosition(_s), H0 = l.hip.getWorldPosition(_p);
      for (const a of [0.25, 0.5]) { _t.copy(K).lerp(Fo, a).sub(H0); if (_t.length() > R) continue; const q = Math.atan2(_t.dot(fwdW), -_t.dot(upW)) - l.p0; if (q > pkF[k]) pkF[k] = q; if (q < pkB[k]) pkB[k] = q; }
    } });
  if (!AP_DOOR) {   // 跟著大腿版：每條腿一個「抬起來馬上跟、放下慢慢落」的角度（前片、後片各一）
    C.legFol ??= [[0, 0], [0, 0]]; const rel = 1 - Math.exp(-Math.min(dt, 0.05) / AP_FOLLOW);
    pk.forEach((_, k) => { const p = pkF[k], pb = pkB[k], fT = Math.min(AP_MAX, Math.max(0, p) * AP_GAIN + AP_LEAD * Math.min(1, Math.max(0, p) / 0.2)), bT = Math.max(-AP_MAX, Math.min(0, pb) * AP_GAIN - AP_LEAD * Math.min(1, Math.max(0, -pb) / 0.2)), F = C.legFol[k];
      F[0] = fT > F[0] ? fT : F[0] + (fT - F[0]) * rel; F[1] = bT < F[1] ? bT : F[1] + (bT - F[1]) * rel; });
    const fl = C.legFol, L = C.legs.length > 1 ? 1 : 0;
    C.u.uLegF.value.set(fl[0][0], fl[L][0]); C.u.uLegB.value.set(fl[0][1], fl[L][1]);   // x：左腿、y：右腿
  }
  const push = [Math.min(AP_MAX, pF * AP_GAIN + AP_LEAD * Math.min(1, pF / 0.2)), Math.max(-AP_MAX, pB * AP_GAIN - AP_LEAD * Math.min(1, -pB / 0.2))];
  const bodyH = M.getWorldScale(_r).y * C.H;                                         // 換成「每秒幾個身高」，角色放大縮小都一樣
  const vF = vel.dot(fwdW) / bodyH, vS = vel.dot(sideW) / bodyH;
  let aF = acc.dot(fwdW) / bodyH, aS = acc.dot(sideW) / bodyH; aF = THREE.MathUtils.clamp(aF, -40, 40); aS = THREE.MathUtils.clamp(aS, -40, 40);
  const w = 2 * Math.PI * AP_FREQ, K = w * w, D = 2 * AP_DAMP * w;
  const negSide = sideW.clone().negate();
  // 重力：身體傾斜（彎腰、後仰、橫躺、被擊飛）時，圍裙往地面垂（換成髖部座標裡的角度）
  const gP = Math.atan2(-fwdW.y, upW.y), gR = Math.atan2(-sideW.y, upW.y);
  C.aps.forEach((s, k) => {
    const tp = gP - AP_DRAG * vF, tr = gR - AP_DRAG * AP_SIDEK * vS;                            // 目標：往地面垂＋移動時往後（旁邊）飄；被大腿頂開由下面的限制處理
    for (let i = 0; i < 4; i++) {
      s.tv += (K * (tp - s.t) - D * s.tv - AP_INERT * aF) * h; s.t += s.tv * h;
      s.rv += (K * (tr - s.r) - D * s.rv - AP_INERT * AP_SIDEK * aS) * h; s.r += s.rv * h;
      // 不讓腿穿出來：前片不能比大腿更往後、後片不能比大腿更往前
      if (AP_DOOR && k === 0 && s.t < push[0]) { s.t = push[0]; if (s.tv < 0) s.tv = 0; }   // 跟著大腿版：彈簧只管自己晃（重力、往後飄、甩），被腿頂開在著色器裡逐點取大的
      if (AP_DOOR && k === 1 && s.t > push[1]) { s.t = push[1]; if (s.tv > 0) s.tv = 0; }
      s.t = THREE.MathUtils.clamp(s.t, -AP_MAX, AP_MAX); s.r = THREE.MathUtils.clamp(s.r, -AP_ROLL, AP_ROLL);
    }
    // 往前翻＝繞「角色右邊」轉（下襬往前）；往左擺＝繞「前方」轉（下襬往左）
    _q.setFromAxisAngle(negSide, s.t).multiply(_q2.setFromAxisAngle(fwdW, s.r));
    const q = _q.premultiply(_qi).multiply(_qm); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);   // 世界 → 模型自己的座標
    C.u.uApQ.value[k].set(q.x, q.y, q.z, q.w);
    C.u.uApP.value[k].copy(M.worldToLocal(C.hips.localToWorld(C.hingeL[k].clone())));
    if (!AP_DOOR) { C.u.uApT.value.setComponent(k, s.t); C.u.uApR.value.setComponent(k, s.r); }
  });
  if (!AP_DOOR && C.legs.length) {   // 轉軸：兩個髖關節的連線（大腿自己繞的那條）；軸的方向換成模型自己的座標
    if (!/appivot=belt/.test(location.search)) { const a = C.legs[0].hip.getWorldPosition(_p), b = C.legs[C.legs.length - 1].hip.getWorldPosition(_d), mid = a.add(b).multiplyScalar(0.5);
      const pv = M.worldToLocal(mid); C.u.uApP.value[0].copy(pv); C.u.uApP.value[1].copy(pv); }   // 轉軸＝兩個髖關節的中點（2026-12-13 比過：繞腰帶轉 J3 膝擊時下襬會破；?appivot=belt 對照）
    C.u.uApAx.value.copy(negSide).applyQuaternion(_qi).normalize(); C.u.uApFw.value.copy(fwdW).applyQuaternion(_qi).normalize();
  }
}
