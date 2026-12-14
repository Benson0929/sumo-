// 2026-12-12 RYZEN（鬥士二，模型檔 fighter7）前面垂的腰帶布條、寬褲管的飄動（使用者：照原畫要「瀟灑靈動」，一半靠衣服飄）
//   不動骨架、不改原本的蒙皮權重（每個頂點本來就常用滿 4 根骨頭），全部在身體材質的頂點著色器裡做：
//   ① 垂片：腰帶下面那條長布原本整條綁在右大腿上（跟著腿走、不會晃）。沿著垂片做一條 Verlet 鏈（跟馬尾同一套）：
//      每個節點的目標＝原本蒙皮的位置（照模型本來的樣子貼著褲子），模擬只加「慢半拍」的位移（慣性、一點重力），
//      位移不能往腿裡面跑（只能往外甩、往旁邊甩）→ 腿往前時垂片被帶著走，腿往後收、急停時垂片往前飄出去
//      著色器裡垂片的頂點照「沿著鏈的位置」加上相鄰兩個節點的位移
//      （試過整條改掛在髖骨上自己垂：待機時右腿的寬褲管鼓在前面，垂片穿進褲子被藏住、只剩尾端翹出來一個鉤子）
//      垂片怎麼找：網格整個連在一起分不開，但垂片是好幾條細長的貼圖座標島（UV 島），整塊都在右腿前面那個範圍裡 → 這些島就是垂片
//   ② 褲管：每段腿（左右大腿、小腿）一個「慢半拍」的點，用彈簧追著骨頭中點；褲子外圈離骨頭越遠的布，越跟著那個點的落後量移動
//      → 腿快速擺動時外圈的布拖在後面、停下來再盪回來；貼著腿的地方、褲腳束口不動
//   兩個 RYZEN 共用同一份網格（SkeletonUtils.clone），頂點資料只算一次（geometry.userData.rcloth），每個鬥士各自一組模擬和 uniform
import * as THREE from 'three';

export const CLOTH_P = {
  seg: 4,          // 垂片幾節
  meters: 0.36,    // 垂片真實長度（公尺）：換算重力用
  gravity: 0.6,    // 垂片的重力倍率：腿抬高時垂片往下垂一點
  damp: 3,         // 垂片阻尼（每秒衰減）
  stiff: 40,       // 拉回原本位置的力量：小＝飄、慢半拍；大＝硬、跟緊
  iters: 3,        // 長度、不穿進腿的修正次數
  maxD: 0.1,       // 垂片最多離開原本位置多遠（× 身高）
  // 褲管
  freq: 2.8,       // 慢半拍的點的彈簧頻率（每秒幾次）
  zeta: 0.35,      // 阻尼比（越小盪越久）
  gain: 1.0,       // 落後量 × 多少
  maxOff: 0.035,   // 最多落後多少（× 身高）：0.045 時跑步一直頂到上限，褲子像整個被往後拖
  swayR: [0.035, 0.09],   // 離腿骨多遠開始飄、多遠飄最多（× 身高）
  swayTop: [0.5, 0.58],   // 腰附近不飄：從這個高度開始減少、到這裡完全不飄（× 身高，腳底＝0）
};

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion();
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const segDist = (p, a, b) => { _a.subVectors(b, a); const t = Math.max(0, Math.min(1, _w.subVectors(p, a).dot(_a) / (_a.lengthSq() || 1e-9))); return _w.copy(a).addScaledVector(_a, t).distanceTo(p); };
// 褲襠的影子（2026-12-13）：大跨步時兩腿中間被撐開的那片布會反光成一整片灰（貼圖本身是黑緞面，不是顏色問題）
//   w：兩腿權重較小的那邊從 w[0] 到 w[1] 算這片（0～1）；ang：兩條大腿夾角從 ang[0] 到 ang[1] 度，壓暗從 0 到 dark
//   量過：待機 36°、跑步 76～99°、L 89°；試過 w [0.04, 0.2]＋dark 0.6：被撐開的那條過渡帶只壓到一半、還是灰。?web=off 對照、?web=show 標紅
export const WEB = { w: [0.01, 0.08], ang: [15, 60], dark: 0.75 };
const WEB_W = WEB.w;
const LEGS = [['LeftUpLeg', 'LeftLeg'], ['LeftLeg', 'LeftFoot'], ['RightUpLeg', 'RightLeg'], ['RightLeg', 'RightFoot']];

// f：鬥士；model：剛載入、還在綁定姿勢的模型；opt.strip：垂片在哪（髖部中心為原點、身高為單位：x 往左、z 往前、y 腳底＝0）
//   { x: [左右範圍], y: [高度範圍], z: 前面至少多少, top: 從哪個高度以下開始飄 }；strip: false＝不做垂片、只做褲管飄動
//   （2026-12-14 新 RYZEN 遊戲模型：整隻是一塊、UV 島被重展切得很碎，「整個 UV 島都在範圍裡」挑不出垂片）
//   strip.tag：照網格的 aTag 標記（模型檔裡先標好：255＝垂片本體、1～254＝四周淡出，跟著動的比例＝標記 / 255；dev/_stripmap.js 算、dev/_ryzen_striptag.py 寫進去）
//     新模型的垂片上半段跟褲子前片黏在一起（同一片網格），下半段懸空在褲子前面 5～8 公分 → 本體整片跟著鏈走，黏住的邊緣往外三圈淡出，不會撕開
export function setupRyzenCloth(f, model, opt = {}) {
  model.updateMatrixWorld(true);
  let body = null; model.traverse(o => { if (o.isSkinnedMesh && o.name !== 'ryzenTail' && (!body || o.geometry.attributes.position.count > body.geometry.attributes.position.count)) body = o; });
  const bone = n => model.getObjectByName('mixamorig' + n);
  const hips = bone('Hips'), legB = LEGS.map(([a, b]) => [bone(a), bone(b)]);
  if (!body || !hips || legB.some(([a, b]) => !a || !b)) return;
  const P = CLOTH_P, K = P.seg, g = body.geometry, MW = body.matrixWorld, MWi = MW.clone().invert();
  const wp = o => o.getWorldPosition(new THREE.Vector3());
  const msW = model.getWorldScale(new THREE.Vector3()).x;
  const NOSTRIP = opt.strip === false, TAG = !NOSTRIP && !!(opt.strip && opt.strip.tag) && !!g.attributes.aTag;
  let D = g.userData.rcloth;
  if (!D) {   // 頂點資料（共用網格只算一次）
    const pa = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, NV = pa.count, bones = body.skeleton.bones;
    const pw = new Float32Array(NV * 3); let ymin = Infinity, ymax = -Infinity;
    for (let i = 0; i < NV; i++) { _v.fromBufferAttribute(pa, i).applyMatrix4(MW); pw[i * 3] = _v.x; pw[i * 3 + 1] = _v.y; pw[i * 3 + 2] = _v.z; ymin = Math.min(ymin, _v.y); ymax = Math.max(ymax, _v.y); }
    const H = ymax - ymin;
    const side = wp(bone('LeftUpLeg')).sub(wp(bone('RightUpLeg'))); side.y = 0; side.normalize();
    const fwd = new THREE.Vector3().crossVectors(side, new THREE.Vector3(0, 1, 0)).normalize();
    const hipI = bones.indexOf(hips), dom = i => { let b = 0, bi = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > b) { b = w; bi = si.getComponent(i, k); } } return bi; };
    const hc = new THREE.Vector3(); let hn = 0; for (let i = 0; i < NV; i += 3) if (dom(i) === hipI) { hc.x += pw[i * 3]; hc.z += pw[i * 3 + 2]; hn++; } hc.multiplyScalar(1 / Math.max(1, hn));
    const nx = new Float32Array(NV), ny = new Float32Array(NV), nz = new Float32Array(NV);
    for (let i = 0; i < NV; i++) { _v.set(pw[i * 3] - hc.x, 0, pw[i * 3 + 2] - hc.z); nx[i] = _v.dot(side) / H; nz[i] = _v.dot(fwd) / H; ny[i] = (pw[i * 3 + 1] - ymin) / H; }
    // ① 垂片：範圍裡的三角形連成島（不合併同位置的頂點＝UV 接縫切開）；有任何一個三角形伸出範圍的島不算
    const S = opt.strip || {}, sx = S.x || [-0.096, 0.054], sy = S.y || [0.12, 0.6], sz = S.z ?? 0.035, top = S.top ?? 0.44;
    const inB = i => nx[i] > sx[0] && nx[i] < sx[1] && ny[i] > sy[0] && ny[i] < sy[1] && nz[i] > sz;
    const par = new Int32Array(NV).map((_, i) => i), find = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    const idx = g.index ? g.index.array : null, NT = idx ? idx.length / 3 : NV / 3, tv = t => idx ? [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]] : [t * 3, t * 3 + 1, t * 3 + 2];
    const bad = new Uint8Array(NV);
    for (let t = 0; t < NT; t++) { const [a, b, c] = tv(t), ia = inB(a), ib = inB(b), ic = inB(c); if (ia && ib && ic) { par[find(b)] = find(a); par[find(c)] = find(a); } }
    for (let t = 0; t < NT; t++) { const [a, b, c] = tv(t), ia = inB(a), ib = inB(b), ic = inB(c); if ((ia || ib || ic) && !(ia && ib && ic)) for (const q of [a, b, c]) if (inB(q)) bad[find(q)] = 1; }
    const strip = new Uint8Array(NV), follow = new Float32Array(NV); let sn = 0, ybot = Infinity;
    if (TAG) { const ta = g.attributes.aTag; for (let i = 0; i < NV; i++) { const t = ta.getX(i); if (!t) continue; follow[i] = t / 255; if (t === 255) { strip[i] = 1; sn++; ybot = Math.min(ybot, ny[i]); } } }
    else if (!NOSTRIP) for (let i = 0; i < NV; i++) if (inB(i) && !bad[find(i)]) { strip[i] = 1; follow[i] = 1; sn++; ybot = Math.min(ybot, ny[i]); }
    // 鏈的節點：從 top 到垂片最下面平均分，每個節點＝那個高度垂片頂點的中心（綁定姿勢、網格自己的座標）
    const yb = ybot + 0.01, nodesML = [];
    for (let k = 0; k <= K && !NOSTRIP; k++) {
      const y = top + (yb - top) * k / K; let n = 0; const c = new THREE.Vector3();
      for (let band = 0.02; n < 8 && band < 0.2; band *= 2) { n = 0; c.set(0, 0, 0); for (let i = 0; i < NV; i++) if (strip[i] && Math.abs(ny[i] - y) < band) { c.x += pw[i * 3]; c.y += pw[i * 3 + 1]; c.z += pw[i * 3 + 2]; n++; } }
      c.multiplyScalar(1 / Math.max(1, n)); c.y = ymin + y * H; nodesML.push(c.applyMatrix4(MWi));
    }
    // 頂點：aStrip＝（沿著鏈的位置 0～K、跟著鏈的比例 0～1）
    const aStrip = new Float32Array(NV * 2);
    for (let i = 0; i < NV; i++) if (follow[i] > 0 && ny[i] < top) { aStrip[i * 2] = Math.max(0, Math.min(K, (top - ny[i]) / (top - yb) * K)); aStrip[i * 2 + 1] = follow[i]; }   // 節點 0 的位移固定是 0 → 上端自然接上，不用漸變
    // 每個節點的錨點：離節點最近的垂片頂點（每格用它的蒙皮位置當目標）
    const anchor = nodesML.map(c => { const cw = c.clone().applyMatrix4(MW); let bi = -1, bd = Infinity; for (let i = 0; i < NV; i++) if (strip[i] || ny[i] >= top - 0.005) { if (!strip[i] && (TAG || !inB(i))) continue; const d = (pw[i * 3] - cw.x) ** 2 + (pw[i * 3 + 1] - cw.y) ** 2 + (pw[i * 3 + 2] - cw.z) ** 2; if (d < bd) { bd = d; bi = i; } } return bi; });
    // ② 褲管：aSway＝離腿骨的距離（越外圈越大）× 四段腿各自的蒙皮權重；腰附近、垂片不算
    const segW = LEGS.map(([a, b]) => [wp(bone(a)), wp(bone(b))]), legI = LEGS.map(([a]) => bones.indexOf(bone(a)));
    const aSway = new Float32Array(NV * 4), r0 = P.swayR[0] * H, r1 = P.swayR[1] * H;
    for (let i = 0; i < NV; i++) {
      let lw = 0; const ws = [0, 0, 0, 0];
      for (let k = 0; k < 4; k++) { const b = si.getComponent(i, k), w = sw.getComponent(i, k), j = legI.indexOf(b); if (j >= 0 && w > 0) { ws[j] += w; lw += w; } }
      if (lw < 1e-3) continue;
      _v.set(pw[i * 3], pw[i * 3 + 1], pw[i * 3 + 2]); let d = Infinity; for (const [a, b] of segW) d = Math.min(d, segDist(_v, a, b));
      const s = ss(r0, r1, d) * (1 - ss(P.swayTop[0], P.swayTop[1], ny[i])) * (1 - aStrip[i * 2 + 1]);
      for (let j = 0; j < 4; j++) aSway[i * 4 + j] = s * ws[j];
    }
    g.setAttribute('aStrip', new THREE.BufferAttribute(aStrip, 2)); g.setAttribute('aSway', new THREE.BufferAttribute(aSway, 4));
    D = g.userData.rcloth = { nodesML, anchor, H: H / msW, strip: sn };
  }
  // 每個鬥士：鏈的模擬（跟馬尾一樣在擂台座標裡算）、著色器 uniform
  const nodesW = D.nodesML.map(p => p.clone().applyMatrix4(MW));
  const segL = []; for (let k = 0; k < K && nodesW.length; k++) segL.push(nodesW[k + 1].distanceTo(nodesW[k]) / msW);
  const U = { uStripD: { value: Array.from({ length: K + 1 }, () => new THREE.Vector3()) }, uSwayD: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
    uWebK: { value: 0 }, uWebDbg: { value: /web=show/.test(location.search) ? 1 : 0 } };
  for (const mat of [].concat(body.material)) {
    const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
    mat.onBeforeCompile = (sh, r) => {
      if (prev) prev(sh, r);
      sh.uniforms.uStripD = U.uStripD; sh.uniforms.uSwayD = U.uSwayD; sh.uniforms.uWebK = U.uWebK; sh.uniforms.uWebDbg = U.uWebDbg;
      sh.fragmentShader = 'uniform float uWebK; uniform float uWebDbg; varying float vWeb;\n' + sh.fragmentShader
        .replace('#include <opaque_fragment>', 'outgoingLight *= 1.0 - uWebK * vWeb; if (uWebDbg > 0.5) outgoingLight = mix(outgoingLight, vec3(1.0, 0.0, 0.0), vWeb);\n#include <opaque_fragment>');
      sh.vertexShader = `#define RC_K ${K}\nattribute vec4 aSway; attribute vec2 aStrip; attribute float aWeb; varying float vWeb; uniform vec3 uStripD[RC_K + 1]; uniform vec3 uSwayD[4];\n` + sh.vertexShader
        .replace('#include <skinning_vertex>', `#include <skinning_vertex>
          vWeb = aWeb;
          transformed += aSway.x * uSwayD[0] + aSway.y * uSwayD[1] + aSway.z * uSwayD[2] + aSway.w * uSwayD[3];
          if (aStrip.y > 0.0) { float rcT = clamp(aStrip.x, 0.0, float(RC_K) - 0.001); int rcJ = int(floor(rcT)); transformed += aStrip.y * mix(uStripD[rcJ], uStripD[rcJ + 1], rcT - float(rcJ)); }`);
    };
    mat.customProgramCacheKey = () => prevKey() + '|rcloth2';
    mat.needsUpdate = true;
  }
  let fwdH = null;   // 新模型（標記）：往外＝身體正前方（髖骨座標），見 stepRyzenCloth
  if (TAG) { const sd = wp(bone('LeftUpLeg')).sub(wp(bone('RightUpLeg'))); sd.y = 0; sd.normalize(); fwdH = new THREE.Vector3().crossVectors(sd, new THREE.Vector3(0, 1, 0)).normalize().applyQuaternion(hips.getWorldQuaternion(new THREE.Quaternion()).invert()); }
  f.rcloth = { noStrip: !D.nodesML.length, liveLen: TAG, fwdH, hips, body, model, legB, U, K, anchor: D.anchor, segL, H: D.H, total: segL.reduce((a, b) => a + b, 0), tg: nodesW.map(p => p.clone()), nrm: nodesW.map(() => new THREE.Vector3()),
    x: nodesW.map(p => p.clone()), px: nodesW.map(p => p.clone()), sp: [0, 1, 2, 3].map(() => ({ p: new THREE.Vector3(), v: new THREE.Vector3() })), init: false };
}

// 2026-12-13 褲襠：大跨步（跑步、重擊）時褲襠中間被拉成一大片灰色平面
//   原因：自動綁骨架把褲襠中間的頂點也綁到兩邊的「小腿」（平均約 0.34），腿一張開褲襠就被扯向膝蓋
//   修法（載入時改一次蒙皮權重，共用網格只改一次）：中線附近的頂點 → 小腿的權重全部移到同一邊的大腿、腿的權重再拿 a 給髖骨
//   試過 a＝0.7：跑步像真的寬褲襠布，但抬腿、重擊時褲襠變成一大片往後翹的蹼；a＝0.3＋小腿移走在跑步、重擊、膝擊、下砸都最好
//   座標：模型原點為中線、× 身高；x＝離中線多遠 [開始減少, 完全不改]；y＝腳底＝0 [開始, 全改, 開始減少, 不改]
export function fixRyzenCrotch(model, opt = {}) {
  model.updateMatrixWorld(true);
  let body = null; model.traverse(o => { if (o.isSkinnedMesh && o.name !== 'ryzenTail' && (!body || o.geometry.attributes.position.count > body.geometry.attributes.position.count)) body = o; });
  const bone = n => model.getObjectByName('mixamorig' + n);
  if (!body || body.geometry.userData.rcrotch) return; body.geometry.userData.rcrotch = true;
  const g = body.geometry, pa = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bones = body.skeleton.bones;
  const a = opt.a ?? 0.3, shin = opt.shin ?? 1, X = opt.x || [0.02, 0.07], Y = opt.y || [0.15, 0.25, 0.5, 0.58];
  const hip = bones.indexOf(bone('Hips')), LEG = ['LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg'].map(n => bones.indexOf(bone(n)));
  if (hip < 0 || LEG.some(i => i < 0)) return;
  const UP = { [LEG[1]]: LEG[0], [LEG[3]]: LEG[2] };
  const mo = model.getWorldPosition(new THREE.Vector3()), MW = body.matrixWorld, NV = pa.count;
  let ymin = Infinity, ymax = -Infinity; const pw = new Float32Array(NV * 3);
  for (let i = 0; i < NV; i++) { _v.fromBufferAttribute(pa, i).applyMatrix4(MW); pw[i * 3] = _v.x; pw[i * 3 + 1] = _v.y; pw[i * 3 + 2] = _v.z; ymin = Math.min(ymin, _v.y); ymax = Math.max(ymax, _v.y); }
  // 左右方向：左大腿為主的頂點中心 − 右大腿為主的頂點中心（骨頭位置算出來的方向會偏約 4°）
  const dom = i => { let b = 0, bi = -1; for (let k = 0; k < 4; k++) { const ww = sw.getComponent(i, k); if (ww > b) { b = ww; bi = si.getComponent(i, k); } } return bi; };
  const cL = new THREE.Vector3(), cR = new THREE.Vector3(); let nL = 0, nR = 0;
  for (let i = 0; i < NV; i++) { const d = dom(i); if (d === LEG[0]) { cL.x += pw[i * 3]; cL.z += pw[i * 3 + 2]; nL++; } else if (d === LEG[2]) { cR.x += pw[i * 3]; cR.z += pw[i * 3 + 2]; nR++; } }
  const side = cL.multiplyScalar(1 / Math.max(1, nL)).sub(cR.multiplyScalar(1 / Math.max(1, nR))); side.y = 0; side.normalize();
  const H = ymax - ymin, w = new Map();
  for (let i = 0; i < NV; i++) {
    const x = Math.abs((pw[i * 3] - mo.x) * side.x + (pw[i * 3 + 2] - mo.z) * side.z) / H, y = (pw[i * 3 + 1] - ymin) / H;
    const c = (1 - ss(X[0], X[1], x)) * ss(Y[0], Y[1], y) * (1 - ss(Y[2], Y[3], y)); if (c <= 0) continue;
    w.clear(); for (let k = 0; k < 4; k++) { const b = si.getComponent(i, k), ww = sw.getComponent(i, k); if (ww > 0) w.set(b, (w.get(b) || 0) + ww); }
    if (!LEG.some(L => w.has(L))) continue;
    for (const L of [LEG[1], LEG[3]]) if (w.has(L)) { const d = w.get(L) * shin * c; w.set(L, w.get(L) - d); w.set(UP[L], (w.get(UP[L]) || 0) + d); }
    let moved = 0; for (const L of LEG) if (w.has(L)) { const d = w.get(L) * a * c; w.set(L, w.get(L) - d); moved += d; }
    if (moved > 0) w.set(hip, (w.get(hip) || 0) + moved);
    const top = [...w.entries()].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((p, q) => p + q[1], 0);
    for (let k = 0; k < 4; k++) { const e = top[k]; si.setComponent(i, k, e ? e[0] : 0); sw.setComponent(i, k, e ? e[1] / sum : 0); }
  }
  si.needsUpdate = sw.needsUpdate = true;
  // 褲襠的影子（2026-12-13）：兩條腿都拉得到的頂點＝大跨步時被撐開的那片布（aWeb 0～1）；著色器照腿張開的程度把這片壓暗（stepRyzenCloth 算 uWebK）
  const side2 = n => new Set(['UpLeg', 'Leg', 'Foot', 'ToeBase'].map(b => bones.indexOf(bone(n + b))).filter(k => k >= 0));
  const LS = side2('Left'), RS = side2('Right'), web = new Float32Array(NV);
  for (let i = 0; i < NV; i++) { let lw = 0, rw = 0; for (let k = 0; k < 4; k++) { const b = si.getComponent(i, k), ww = sw.getComponent(i, k); if (LS.has(b)) lw += ww; else if (RS.has(b)) rw += ww; }
    web[i] = ss(WEB_W[0], WEB_W[1], Math.min(lw, rw)); }
  g.setAttribute('aWeb', new THREE.BufferAttribute(web, 1));
}

const _cap = [[new THREE.Vector3(), new THREE.Vector3()], [new THREE.Vector3(), new THREE.Vector3()], [new THREE.Vector3(), new THREE.Vector3()], [new THREE.Vector3(), new THREE.Vector3()]];
export function stepRyzenCloth(f, dt) {
  const T = f.rcloth; if (!T) return; const P = CLOTH_P, K = T.K, x = T.x, px = T.px, tg = T.tg;
  T.model.updateWorldMatrix(true, true); T.body.skeleton.update();
  const W = f.mesh.parent, toL = W ? _m.copy(W.matrixWorld).invert() : _m.identity();
  const ms = T.model.getWorldScale(_v).x / (W ? W.getWorldScale(_w).x : 1);
  for (let j = 0; j < 4; j++) { const [a, b] = T.legB[j]; a.getWorldPosition(_cap[j][0]).applyMatrix4(toL); b.getWorldPosition(_cap[j][1]).applyMatrix4(toL); }
  { const dl = _v.subVectors(_cap[0][1], _cap[0][0]).normalize(), dr = _w.subVectors(_cap[2][1], _cap[2][0]).normalize();   // 褲襠的影子：兩條大腿的夾角
    const ang = Math.acos(Math.max(-1, Math.min(1, dl.dot(dr)))) * 57.2958; T.U.uWebK.value = /web=off/.test(location.search) ? 0 : WEB.dark * ss(WEB.ang[0], WEB.ang[1], ang); }
  // 垂片每個節點的目標：錨點頂點原本蒙皮的位置；往外的方向：離最近那段腿骨的方向（位移不能往裡面跑）
  //   新模型（標記）：垂片上段綁髖骨、下段綁大腿，忍者跑抬腿時「離腿骨的方向」會變成朝下朝後 → 跑步的落後量沒被擋掉，整片被拉進褲子裡（2026-12-14）
  //   → 往外改用身體正前方（髖骨轉到哪、前方就跟到哪）：垂片只能往前、往旁邊飄，往後貼著褲子
  if (T.fwdH) { T.hips.getWorldQuaternion(_q); _a.copy(T.fwdH).applyQuaternion(_q).transformDirection(toL); for (let k = 0; k <= K; k++) T.nrm[k].copy(_a); }
  for (let k = 0; k <= K && !T.noStrip; k++) {
    T.body.getVertexPosition(T.anchor[k], tg[k]); T.body.localToWorld(tg[k]).applyMatrix4(toL);
    if (T.fwdH) continue;
    let bd = Infinity; for (let j = 0; j < 4; j++) { const [a, b] = _cap[j]; _a.subVectors(b, a); const t = Math.max(0, Math.min(1, _w.subVectors(tg[k], a).dot(_a) / (_a.lengthSq() || 1e-9))); _w.copy(a).addScaledVector(_a, t); const d = _w.distanceTo(tg[k]); if (d < bd) { bd = d; T.nrm[k].subVectors(tg[k], _w).normalize(); } }
  }
  const h = Math.min(dt, 1 / 30);
  // 重新開始、瞬間移動：直接擺回原本的形狀
  const jump = !T.init || !T.noStrip && tg[0].distanceTo(x[0]) > T.total * ms * 1.5;
  if (jump) { for (let i = 0; i <= K && !T.noStrip; i++) { x[i].copy(tg[i]); px[i].copy(tg[i]); } for (let j = 0; j < 4; j++) { T.sp[j].p.addVectors(_cap[j][0], _cap[j][1]).multiplyScalar(0.5); T.sp[j].v.set(0, 0, 0); } T.init = true; }
  // ① 垂片：慣性＋一點重力＋拉回原本位置；每節長度固定；不往腿裡面跑；離原本位置太遠就拉回來
  const g = 9.8 * T.total * ms / P.meters * h * h * P.gravity, keep = Math.exp(-P.damp * h), pull = 1 - Math.exp(-P.stiff * h * h), maxD = P.maxD * T.H * ms;
  _a.set(0, -1, 0).transformDirection(toL);
  if (!T.noStrip) { x[0].copy(tg[0]); px[0].copy(tg[0]); }
  for (let i = 1; i <= K && !T.noStrip; i++) { const p = x[i]; _v.subVectors(p, px[i]).multiplyScalar(keep); px[i].copy(p); p.add(_v).addScaledVector(_a, g); p.addScaledVector(_w.subVectors(tg[i], p), pull); }
  for (let it = 0; it < P.iters && !T.noStrip; it++) for (let i = 1; i <= K; i++) {
    // 每節長度：舊模型垂片整條綁在大腿上（長度不變）→ 綁定姿勢量的固定長度；新模型（標記）垂片上段綁髖骨、下段綁大腿，跑步時本身會被拉長壓短 0.55～1.36 倍
    //   → 用當下錨點之間的長度，不然固定長度一直跟目標互相拉扯、站著不動也被推開 10 公分以上（2026-12-14）
    const L = T.liveLen ? tg[i].distanceTo(tg[i - 1]) : T.segL[i - 1] * ms;
    _v.subVectors(x[i], x[i - 1]); x[i].copy(x[i - 1]).addScaledVector(_v, L / (_v.length() || 1e-6));
    _v.subVectors(x[i], tg[i]); const dn = _v.dot(T.nrm[i]); if (dn < 0) _v.addScaledVector(T.nrm[i], -dn);   // 不往腿裡面跑
    if (_v.length() > maxD) _v.setLength(maxD); x[i].copy(tg[i]).add(_v);
  }
  // ② 褲管：每段腿中點的彈簧（半隱式尤拉，分兩步）
  const om = 2 * Math.PI * P.freq, kk = om * om, cc = 2 * P.zeta * om, hs = h / 2, maxO = P.maxOff * T.H * ms;
  const toML = _m2.copy(T.body.matrixWorld).invert(); if (W) toML.multiply(W.matrixWorld);   // 擂台座標 → 網格座標
  for (let j = 0; j < 4; j++) {
    const s = T.sp[j], c = _w.addVectors(_cap[j][0], _cap[j][1]).multiplyScalar(0.5);
    for (let n = 0; n < 2; n++) { _v.subVectors(c, s.p).multiplyScalar(kk).addScaledVector(s.v, -cc); s.v.addScaledVector(_v, hs); s.p.addScaledVector(s.v, hs); }
    _v.subVectors(s.p, c).multiplyScalar(P.gain); if (_v.length() > maxO) _v.setLength(maxO);
    T.U.uSwayD.value[j].copy(_v.add(c).applyMatrix4(toML)).sub(c.applyMatrix4(toML));   // 落後量（網格座標）
  }
  // 垂片每個節點的位移（網格座標）
  for (let k = 0; k <= K && !T.noStrip; k++) T.U.uStripD.value[k].copy(_v.copy(x[k]).applyMatrix4(toML)).sub(_w.copy(tg[k]).applyMatrix4(toML));
}
