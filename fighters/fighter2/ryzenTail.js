// 2026-12-12 RYZEN（鬥士二，模型檔 fighter7）的長馬尾
//   模型：Tripo 另外生成的木簪＋綁環＋黑長馬尾（character_src/ponytail_warrior/ponytail_src.glb，492 萬面）→ Blender 減面成 assets/fighter7/ponytail.glb
//   2026-12-12 深夜使用者給原畫（瀟灑靈動）：馬尾綁在頭頂，根部硬、先往上翹，後段輕、擺動慢半拍，甩起來是 S 形
//   做法：
//   ① 載入時（綁定姿勢）找到髮髻（後腦最突出的地方），木簪中心放在髮髻頂
//   ② 把整條頭髮「彎」成原本的形狀：從髮髻往上（稍微往後）→ 往後彎 → 朝下垂；頭髮本身先彎好（不是只靠骨頭硬轉，不然彎的地方會扭扁）
//   ③ 沿著頭髮做 N 節骨頭，頂點照沿著頭髮的距離分給相鄰兩節（接縫平順）
//   ④ 每一格：木簪、綁環跟著頭；其他點用 Verlet：重力、阻尼、拉回原本的形狀（根部拉得很緊＝硬、往上翹；髮尾很鬆＝慢半拍）；每節長度固定；碰到頭、背、腰、臀的球就推出去
import * as THREE from 'three';

export const TAIL_P = {
  seg: 10,         // 幾節
  meters: 0.8,     // 馬尾的真實長度（公尺）：換算重力用（模型的單位和公尺不同）
  gravity: 1.0,    // 根部的重力倍率
  gravTip: 0.75,   // 髮尾的重力倍率（後段輕一點 → 比較飄；0.55 太輕，轉身時會被甩到頭頂豎起來）
  damp: 4,         // 根部的阻尼（每秒衰減）
  dampTip: 7,      // 髮尾的阻尼＝空氣阻力：慢半拍但不會一直彈（3.5 時急停、轉身後晃一兩秒都停不下來）
  stiff: 350,      // 根部拉回原本形狀的力量（硬：撐住往上翹的形狀）
  stiffTip: 25,    // 髮尾拉回的力量（軟：跟不上身體、慢半拍 → 甩起來是 S 形）
  follow: 0.6,     // 每一格頭髮先跟著頭的動作走多少（0＝完全靠慣性，轉身時整條被甩飛；1＝跟頭黏在一起不會甩）
  soft: [0.3, 0.85],   // 沿著頭髮從哪裡開始變軟、到哪裡最軟（0＝木簪、1＝髮尾）：往上翹、彎過去那段要硬才撐得住
  iters: 4,        // 長度、碰撞修正的次數
  margin: 0.01,    // 頭髮和身體之間再多留多少（× 頭髮長度；頭髮本身的粗細另外算）
};

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// f：鬥士；model：剛載入、還在綁定姿勢的模型（還沒放進場景）；gltf：馬尾檔
// opt：rot（木簪方向：繞頭髮轉幾度；0＝左右橫插）、len（頭髮長度 × 髮髻到髖骨的高度）、rise（根部往後傾幾度，0＝直直往上）、
//      turn（沿著頭髮從哪裡開始往後彎、到哪裡彎到朝下）、thick（粗細倍數：加長時不要跟著變粗）、inset／sink（木簪中心從髮髻後緣往前收、從髮髻頂往下沉多少，× 頭半徑）、tint
//      anchor: 'back'（2026-12-14 新 RYZEN：髮髻橫在後腦、往後突出）＝木簪中心放在髮髻後緣往前收 inset、往上 lift（× 頭半徑），不找髮髻頂（會找到頭頂）
//      shape（2026-12-14 照使用者紅線）：沿著頭髮的方向控制點 [[沿著頭髮的比例 0～1, 角度(度)], ...]（0＝往上、90＝往後、180＝往下、超過 180＝往背靠），中間線性內插；有寫就取代 rise／turn
export function setupRyzenTail(f, model, gltf, opt = {}) {
  model.updateMatrixWorld(true);
  let body = null; model.traverse(o => { if (o.isSkinnedMesh && (!body || o.geometry.attributes.position.count > body.geometry.attributes.position.count)) body = o; });
  const bone = n => model.getObjectByName('mixamorig' + n);
  const head = bone('Head'), hips = bone('Hips'); if (!body || !head || !hips) return;
  const wp = o => o.getWorldPosition(new THREE.Vector3());
  // 角色的方向（綁定姿勢）
  const up = new THREE.Vector3(0, 1, 0);
  const side = wp(bone('LeftUpLeg')).sub(wp(bone('RightUpLeg'))); side.y = 0; side.normalize();   // 往左
  const fwd = new THREE.Vector3().crossVectors(side, up).normalize();
  // ① 髮髻：頭部（主要骨頭＝Head）上半部的頂點，最往後的 1.5% 取平均 → 髮髻後緣；往前收到髮髻中心，高度放在髮髻頂
  const g = body.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, NV = g.attributes.position.count;
  const bones = body.skeleton.bones, domOf = i => { let b = 0, bi = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > b) { b = w; bi = si.getComponent(i, k); } } return bi; };
  const hi = bones.indexOf(head), H0 = wp(head);
  const hv = []; for (let i = 0; i < NV; i += 2) if (domOf(i) === hi) { body.getVertexPosition(i, _v); hv.push(body.localToWorld(_v.clone())); }
  let top = -Infinity; for (const p of hv) top = Math.max(top, p.y);
  const upper = hv.filter(p => p.y > H0.y + (top - H0.y) * 0.35);
  upper.sort((a, b) => a.clone().sub(H0).dot(fwd) - b.clone().sub(H0).dot(fwd));
  const k = Math.max(5, Math.floor(upper.length * 0.015)), bunBack = new THREE.Vector3(); for (let i = 0; i < k; i++) bunBack.add(upper[i]); bunBack.divideScalar(k);
  const headR = top - H0.y;                                      // 大約一個頭的半徑（頭骨到頭頂）
  const bunC = bunBack.clone().addScaledVector(fwd, headR * (opt.inset ?? 0.3));
  let bunTop = -Infinity; for (const p of hv) if (Math.hypot(p.x - bunC.x, p.z - bunC.z) < headR * 0.25) bunTop = Math.max(bunTop, p.y);   // 髮髻正上方最高的地方
  const anchor = opt.anchor === 'back' ? bunBack.clone().addScaledVector(fwd, headR * (opt.inset ?? 0.2)).addScaledVector(up, headR * (opt.lift ?? 0))
    : bunC.clone().setY(bunTop - headR * (opt.sink ?? 0.1));
  // 馬尾模型：合成一份形狀（Y 朝上，木簪在最上面、髮尾在 y 最小）
  const src = []; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse(o => { if (o.isMesh) src.push(o); });
  const geo = src[0].geometry.clone().applyMatrix4(src[0].matrixWorld);
  const ap = geo.attributes.position, an = geo.attributes.normal; let ymin = Infinity, ymax = -Infinity; for (let i = 0; i < ap.count; i++) { const y = ap.getY(i); ymin = Math.min(ymin, y); ymax = Math.max(ymax, y); }
  const AL = ymax - ymin;
  // 原檔的中心線（每個高度的中心）：頂點的位置改用「離中心線多遠」記，之後沿著新的彎曲中心線擺回去
  const NB = 64, bx = new Float32Array(NB), bz = new Float32Array(NB), bn = new Float32Array(NB), bin = y => Math.max(0, Math.min(NB - 1, Math.floor((y - ymin) / AL * NB)));
  for (let i = 0; i < ap.count; i++) { const b = bin(ap.getY(i)); bx[b] += ap.getX(i); bz[b] += ap.getZ(i); bn[b]++; }
  for (let b = 0; b < NB; b++) if (bn[b]) { bx[b] /= bn[b]; bz[b] /= bn[b]; }
  for (let b = 0; b < NB; b++) if (!bn[b]) { let j = 1; while (!bn[Math.max(0, b - j)] && !bn[Math.min(NB - 1, b + j)] && j < NB) j++; const o = bn[Math.max(0, b - j)] ? Math.max(0, b - j) : Math.min(NB - 1, b + j); bx[b] = bx[o]; bz[b] = bz[o]; }
  const cAt = y => { const t = Math.max(0, Math.min(NB - 1.001, (y - ymin) / AL * NB - 0.5)), b = Math.floor(t), fr = t - b; return [bx[b] + (bx[b + 1] - bx[b]) * fr, bz[b] + (bz[b + 1] - bz[b]) * fr]; };
  let pinY = 0, pn = 0; for (let i = 0; i < ap.count; i++) { const y = ap.getY(i); if (y > ymax - AL * 0.06) { pinY += y; pn++; } } pinY /= pn;   // 木簪中心的高度
  const thick = y => { const [cx, cz] = cAt(y), d = []; for (let i = 0; i < ap.count; i++) { const yy = ap.getY(i); if (Math.abs(yy - y) < AL * 0.03) d.push(Math.hypot(ap.getX(i) - cx, ap.getZ(i) - cz)); } d.sort((a, b) => a - b); return d.length ? d[Math.floor(d.length * 0.6)] : 0; };   // 這個高度的頭髮多粗
  // ② 彎曲的中心線（綁定姿勢、世界座標）：s＝沿著頭髮離木簪中心的距離；方向 θ：0＝往上、90°＝往後、180°＝往下
  const Lw = (opt.len ?? 1.0) * (anchor.y - wp(hips).y), sc = Lw / (pinY - ymin), scT = sc * (opt.thick ?? 1);   // 頭髮長度、長度的放大倍數、粗細的放大倍數
  const rise = (opt.rise ?? 8) * Math.PI / 180, turn = opt.turn ?? [0.15, 0.55];
  const shape = opt.shape ? opt.shape.map(([u, d]) => [u, d * Math.PI / 180]) : null;
  const thAt = shape ? s => { const u = s / Lw; if (u <= shape[0][0]) return shape[0][1];
      for (let i = 1; i < shape.length; i++) if (u <= shape[i][0]) { const [u0, a0] = shape[i - 1], [u1, a1] = shape[i]; return a0 + (a1 - a0) * (u - u0) / (u1 - u0); }
      return shape[shape.length - 1][1]; }
    : s => rise + (Math.PI - rise) * ss(turn[0], turn[1], s / Lw);
  const dir = (th, out) => out.copy(up).multiplyScalar(Math.cos(th)).addScaledVector(fwd, -Math.sin(th));    // 沿著頭髮往前的方向
  const nrm = (th, out) => out.copy(fwd).multiplyScalar(Math.cos(th)).addScaledVector(up, Math.sin(th));     // 跟著轉的「前」
  const NS = 400, Cs = [anchor.clone()]; { const p = anchor.clone(), d = new THREE.Vector3(); for (let j = 1; j <= NS; j++) { p.addScaledVector(dir(thAt((j - 0.5) / NS * Lw), d), Lw / NS); Cs.push(p.clone()); } }
  const C = (s, out) => { if (s <= 0) return out.copy(anchor).addScaledVector(dir(thAt(0), _w), s); const t = Math.min(NS - 0.001, s / Lw * NS), j = Math.floor(t); return out.copy(Cs[j]).lerp(Cs[j + 1], t - j); };
  // 頂點：原檔（繞頭髮轉 rot）→ 沿著中心線擺：x → 左右、往髮尾 → 沿著頭髮、z → 跟著轉的前後（翻過來保持右手座標，法線一起轉）
  const rot = opt.rot ?? 0, cr = Math.cos(rot), sr = Math.sin(rot);
  const pos = new Float32Array(ap.count * 3), nor = new Float32Array(ap.count * 3), sA = new Float32Array(ap.count);
  const D = new THREE.Vector3(), Fv = new THREE.Vector3(), P = new THREE.Vector3();
  for (let i = 0; i < ap.count; i++) {
    const y = ap.getY(i), [cx, cz] = cAt(y), ox = ap.getX(i) - cx, oz = ap.getZ(i) - cz;
    const rx = ox * cr + oz * sr, rz = -ox * sr + oz * cr, s = (pinY - y) * sc; sA[i] = s;
    const th = thAt(Math.max(0, s)); dir(th, D); nrm(th, Fv);
    C(s, P).addScaledVector(side, rx * scT).addScaledVector(Fv, -rz * scT); pos.set([P.x, P.y, P.z], i * 3);
    if (an) { const nx = an.getX(i), ny = an.getY(i), nz = an.getZ(i), mx = nx * cr + nz * sr, mz = -nx * sr + nz * cr;
      P.copy(side).multiplyScalar(mx).addScaledVector(D, -ny).addScaledVector(Fv, -mz).normalize(); nor.set([P.x, P.y, P.z], i * 3); }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); if (an) geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  // ③ 骨頭的點：0＝木簪中心、1＝綁環上面頭髮開始的地方（這兩點固定在頭上），其他平均分到髮尾
  const N = TAIL_P.seg, s1 = AL * 0.12 * sc, sEnd = Lw - AL * 0.02 * sc, sk = [0, s1];
  for (let i = 2; i <= N; i++) sk.push(s1 + (sEnd - s1) * (i - 1) / (N - 1));
  const restW = sk.map(s => C(s, new THREE.Vector3()));
  const hairR = sk.map((s, i) => i < 2 ? 0 : thick(pinY - s / sc) * scT);   // 每個點頭髮的粗細（世界）
  // 頂點權重：沿著頭髮的位置 sp（0～N），每節骨頭在自己那一段的中間最強，往兩邊和鄰居平分
  const skI = new Uint16Array(ap.count * 4), skW = new Float32Array(ap.count * 4);
  for (let i = 0; i < ap.count; i++) {
    const s = sA[i]; let sp;
    if (s <= s1) sp = 0.5 * Math.max(0, s) / s1;                     // 木簪、綁環：只跟第 0 節
    else { let j = 1; while (j < N && s > sk[j + 1]) j++; sp = j + (s - sk[j]) / (sk[Math.min(N, j + 1)] - sk[j] || 1); }
    const u = Math.max(0, Math.min(N - 1, sp - 0.5)), j0 = Math.floor(u), fr = u - j0;
    skI[i * 4] = j0; skI[i * 4 + 1] = Math.min(N - 1, j0 + 1); skW[i * 4] = 1 - fr; skW[i * 4 + 1] = fr;
  }
  // 形狀換到身體網格自己的座標，跟身體掛在同一層、同樣的擺法：KO 溶解用「網格自己的座標」量高度，兩個不同座標的話馬尾會比身體晚好幾拍才散掉（身體散光了馬尾還浮在空中）
  const toModel = model.matrixWorld.clone().invert(), toBody = body.matrixWorld.clone().invert();
  geo.applyMatrix4(toBody);
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skI, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skW, 4));
  geo.computeBoundingSphere();
  const tb = []; for (let i = 0; i < N; i++) { const b = new THREE.Bone(); b.name = 'ryzenTail' + i; b.position.copy(restW[i]).applyMatrix4(toModel); model.add(b); tb.push(b); }
  // 材質：原檔的粗糙度貼圖很亮（平均 0.27，看起來像濕的塑膠）→ 不用，統一 0.65（跟頭上原本的頭髮差不多，自然霧面、只有淡淡的光澤）
  const sm = src[0].material, mat = new THREE.MeshStandardMaterial({ map: sm.map, normalMap: sm.normalMap || null, roughness: 0.65, metalness: 0, envMapIntensity: 0.55, side: THREE.DoubleSide, color: opt.tint ?? 0xffffff });
  if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.SkinnedMesh(geo, mat); mesh.name = 'ryzenTail'; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.noClimb = true;
  (body.parent || model).add(mesh); mesh.position.copy(body.position); mesh.quaternion.copy(body.quaternion); mesh.scale.copy(body.scale);
  model.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(tb));
  f.mats.push(mat);                                              // 被打中閃白、蓄力金光跟身體一起（不加肌肉波紋）
  // ④ 碰撞（綁定姿勢量）：頭一顆球（頭部頂點的中心、一半頂點在裡面的半徑）；脖子～屁股每根骨頭一顆「大」球：
  //   球心放在骨頭前面，球的後緣剛好是背（含衣服）的表面 → 背的弧度平緩，頭髮甩到旁邊時順著滑過去
  //   頭髮自己也有厚度：每個點的碰撞半徑＝球＋頭髮在那個位置的粗細
  const msW = model.getWorldScale(new THREE.Vector3()).x;
  const bw = []; for (let i = 0; i < NV; i += 2) { body.getVertexPosition(i, _v); bw.push({ p: body.localToWorld(_v.clone()), b: bones[domOf(i)].name }); }
  const pct = (a, q) => { if (!a.length) return 0; a.sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * q))]; };
  const balls = [];
  { const c = new THREE.Vector3(); for (const p of hv) c.add(p); c.divideScalar(hv.length);
    balls.push({ bone: head, off: head.worldToLocal(c.clone()), rW: pct(hv.map(p => p.distanceTo(c)), 0.5) / msW }); }
  const TOR = ['Neck', 'Spine2', 'Spine1', 'Spine', 'Hips'].map(bone).filter(Boolean), ty = TOR.map(b => wp(b).y);
  const band = [];                                                // 每根骨頭管的高度範圍（上、下）
  TOR.forEach((b, j) => {
    const c = wp(b), yHi = ((j ? ty[j - 1] : H0.y) + ty[j]) / 2, yLo = j < TOR.length - 1 ? (ty[j] + ty[j + 1]) / 2 : ty[j] - (ty[j - 1] - ty[j]) / 2;
    band.push([yHi, yLo]);
    const inB = bw.filter(q => q.p.y <= yHi && q.p.y >= yLo);
    const back = pct(inB.filter(q => Math.abs(_v.subVectors(q.p, anchor).dot(side)) < headR * 0.35).map(q => -_v.subVectors(q.p, c).dot(fwd)), 0.97);   // 背中間那條最後面的表面
    const halfW = pct(inB.filter(q => !/Arm|Hand|Shoulder/.test(q.b)).map(q => Math.abs(_v.subVectors(q.p, c).dot(side))), 0.9);                       // 身體半寬（T 字的手臂不算）
    const R = Math.max(back, halfW * 0.9);
    balls.push({ bone: b, off: b.worldToLocal(c.clone().addScaledVector(fwd, R - back)), rW: R / msW });
  });
  const gap = TAIL_P.margin * Lw;
  // 「原本的形狀」：彎的那段（往上翹、往後彎）照中心線、跟著頭；垂下來的那段碰到背就貼著背（綁定姿勢先算好）
  const uK = sk.map(s => s / Lw);
  let arcEnd = turn[1] + 0.05; if (shape) { let u = 0; while (u < 1 && thAt(u * Lw) < Math.PI * 0.94) u += 0.005; arcEnd = u + 0.05; }   // shape：彎到快朝下的地方
  const tg = restW.map(p => p.clone()), segL = []; for (let i = 0; i < N; i++) segL.push(restW[i + 1].distanceTo(restW[i]));
  for (let it = 0; it < 30; it++) for (let i = 2; i <= N; i++) {
    if (uK[i] <= arcEnd) continue;
    _w.subVectors(tg[i], tg[i - 1]); tg[i].copy(tg[i - 1]).addScaledVector(_w, segL[i - 1] / (_w.length() || 1e-6));
    for (const b of balls) { const c = b.bone.localToWorld(b.off.clone()), rr = b.rW * msW + hairR[i] + gap; _w.subVectors(tg[i], c); const d = _w.length(); if (d < rr) tg[i].copy(c).addScaledVector(_w, rr / (d || 1e-6)); }
  }
  // 每個點跟著哪根骨頭：彎的那段跟頭；垂下來的照高度跟脖子～屁股（頭轉向時頭髮不會整條跟著扭）
  const own = tg.map((p, i) => { if (uK[i] <= arcEnd || p.y > band[0][0]) return head; for (let j = 0; j < TOR.length; j++) if (p.y >= band[j][1]) return TOR[j]; return TOR[TOR.length - 1]; });
  const tL = tg.map((p, i) => own[i].worldToLocal(p.clone()));
  const qMi = model.getWorldQuaternion(new THREE.Quaternion()).invert(), qB = own.map(o => qMi.clone().multiply(o.getWorldQuaternion(new THREE.Quaternion())));
  const restDir = []; for (let i = 0; i < N; i++) restDir.push(restW[i + 1].clone().sub(restW[i]).transformDirection(toModel));   // 每節綁定時的方向（模型座標）
  // 每個點的硬度、重力：根部硬（撐住往上翹）、髮尾軟又輕（慢半拍、飄）
  const wS = uK.map(u => ss(TAIL_P.soft[0], TAIL_P.soft[1], u));
  f.rtail = { mesh, bones: tb, model, balls, own, tL, qB, restDir, N, wS, len: segL.map(l => l / msW), hR: hairR.map(r => r / msW), gap: gap / msW,
    x: tg.map(p => p.clone()), px: tg.map(p => p.clone()), init: false, total: segL.reduce((a, b) => a + b, 0) / msW };
}

// 在擂台自己的座標裡算（f.mesh 的上一層）：擂台在世界裡會晃、會轉，用世界座標算的話擂台一動頭髮就被甩；這樣只對鬥士自己的動作反應
const _m2 = new THREE.Matrix4(), _g = new THREE.Vector3(), _mh = new THREE.Matrix4(), _md = new THREE.Matrix4(), _a = new THREE.Vector3();
export function stepRyzenTail(f, dt) {
  const T = f.rtail; if (!T) return; const P = TAIL_P, N = T.N, x = T.x, px = T.px;
  T.model.updateWorldMatrix(true, true);
  const W = f.mesh.parent, toL = W ? _m.copy(W.matrixWorld).invert() : _m.identity();
  const ms = T.model.getWorldScale(_v).x / (W ? W.getWorldScale(_w).x : 1);   // 模型在擂台座標裡的縮放
  const tgt = (i, out) => T.own[i].localToWorld(out.copy(T.tL[i])).applyMatrix4(toL);
  // 第一次、或瞬間移動（重新開始、復活）：直接擺回原本形狀
  _mh.multiplyMatrices(toL, T.own[0].matrixWorld);                  // 頭（擂台座標）
  if (!T.init || tgt(0, _w).distanceTo(x[0]) > T.total * ms * 0.8) { for (let i = 0; i <= N; i++) { tgt(i, x[i]); px[i].copy(x[i]); } T.init = true; T.mh = _mh.clone(); }
  // 頭這一格怎麼動（移動＋轉動），頭髮先跟著走 follow 那麼多（位置和上一格一起搬 → 速度不變，只是少感受一點甩動）
  _md.multiplyMatrices(_mh, T.mh.invert()); T.mh.copy(_mh);
  for (let i = 2; i <= N; i++) { x[i].lerp(_a.copy(x[i]).applyMatrix4(_md), P.follow); px[i].lerp(_a.copy(px[i]).applyMatrix4(_md), P.follow); }
  const h = Math.min(dt, 1 / 30), g = 9.8 * T.total * ms / P.meters * h * h;
  _g.set(0, -1, 0).transformDirection(toL);                         // 重力方向（擂台歪的時候也是往世界的下面）
  for (let i = 0; i < 2; i++) { tgt(i, x[i]); px[i].copy(x[i]); }   // 木簪、綁環跟著頭
  for (let i = 2; i <= N; i++) {
    const p = x[i], w = T.wS[i], stiff = P.stiff + (P.stiffTip - P.stiff) * w, pull = 1 - Math.exp(-stiff * h * h), keep = Math.exp(-(P.damp + (P.dampTip - P.damp) * w) * h);
    _v.subVectors(p, px[i]).multiplyScalar(keep); px[i].copy(p);
    p.add(_v).addScaledVector(_g, g * (P.gravity + (P.gravTip - P.gravity) * w)); p.addScaledVector(tgt(i, _w).sub(p), pull);
  }
  const bc = T.balls.map(b => ({ c: b.bone.localToWorld(b.off.clone()).applyMatrix4(toL), r: b.rW * ms }));
  for (let it = 0; it < P.iters; it++) for (let i = 2; i <= N; i++) {
    _v.subVectors(x[i], x[i - 1]); x[i].copy(x[i - 1]).addScaledVector(_v, T.len[i - 1] * ms / (_v.length() || 1e-6));
    const rr = (T.hR[i] + T.gap) * ms;
    for (const b of bc) { _w.subVectors(x[i], b.c); const d = _w.length(), r = b.r + rr; if (d < r) x[i].copy(b.c).addScaledVector(_w, r / (d || 1e-6)); }
  }
  // 骨頭：每節先跟著它的身體骨頭轉（帶到扭轉），再轉到模擬出來的方向
  const qmi = T.model.getWorldQuaternion(_q).invert(), toM = _m2.copy(T.model.matrixWorld).invert();
  if (W) toM.multiply(W.matrixWorld);                                // 擂台座標 → 模型座標
  for (let i = 0; i < N; i++) {
    const b = T.bones[i]; b.position.copy(x[i]).applyMatrix4(toM);
    const delta = _q2.copy(qmi).multiply(T.own[i].getWorldQuaternion(new THREE.Quaternion())).multiply(T.qB[i].clone().invert());
    const d0 = T.restDir[i].clone().applyQuaternion(delta).normalize();
    const d1 = _w.subVectors(x[i + 1], x[i]).transformDirection(toM);
    b.quaternion.setFromUnitVectors(d0, d1).multiply(delta);
  }
}
