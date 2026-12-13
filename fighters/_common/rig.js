// 2026-12-01 從 sumo.html 搬出來（內容沒改）
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
// 角色共用：動作資料（打包檔讀寫、左右鏡射、原地播放、找命中瞬間、別的骨架轉成 Mixamo）、臉綁死在頭上
// rigAssets：載入好的模型和動作（sumo.html 的 loadRig 會把東西放進來）

export const rigAssets = { ready: false, base: null, clips: {}, impact: {}, scale: 1, missing: [] };
// 左右鏡射一個動作（Mixamo 骨架左右對稱）：左右骨頭互換，旋轉和位移對 X 軸鏡射
export function mirrorClip(clip, name) {
  const swap = n => n.replace(/mixamorig(Left|Right)/, (m, sd) => 'mixamorig' + (sd === 'Left' ? 'Right' : 'Left'));
  const tracks = clip.tracks.map(tr => {
    const t = tr.clone(); t.name = swap(tr.name); const v = t.values;
    if (/\.quaternion$/.test(t.name)) for (let i = 0; i < v.length; i += 4) { v[i + 1] = -v[i + 1]; v[i + 2] = -v[i + 2]; }
    else if (/\.position$/.test(t.name)) for (let i = 0; i < v.length; i += 3) v[i] = -v[i];
    return t;
  });
  return new THREE.AnimationClip(name, clip.duration, tracks);
}
// 髖部的朝向（繞垂直軸的角度，弧度）：t 秒時
const _hq = new THREE.Quaternion(), _hv = new THREE.Vector3();
export function hipYaw(clip, t) {
  const tr = clip.tracks.find(x => /Hips\.quaternion$/.test(x.name)); if (!tr) return 0;
  const it = tr.createInterpolant(), v = it.evaluate(t); _hq.set(v[0], v[1], v[2], v[3]);
  _hv.set(0, 0, 1).applyQuaternion(_hq); return Math.atan2(_hv.x, _hv.z);
}
// 從一段動作切出 [t0, t0+P]，做成可以循環的動作（2026-12-08 鬥士二的 Sprint Turn 直跑部分）
//   ① 髖部朝向的漂移（原檔一邊跑一邊開始轉彎）扣掉：每一格都轉回開頭的朝向，頭尾朝向一致
//   ② 接縫：開頭 B 秒從「P 秒之後的姿勢」慢慢過渡到原本的姿勢 → 結尾和開頭完全接得上
//   yawTo（2026-12-13 RYZEN 的轉彎跑）：髖部朝向不是轉回開頭，而是轉到指定角度（0＝正前方）—— 原檔開頭就已經偏了 12°
export function loopClip(clip, t0, P, name, B = 0.12, fps = 30, yawTo = null) {
  const y0 = yawTo ?? hipYaw(clip, t0);   // 這段的髖部朝向全部轉回開頭的方向（原檔直跑時髖部幾乎不扭，後面開始轉彎）
  const N = Math.round(P * fps), q = new THREE.Quaternion(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const tracks = clip.tracks.map(tr => {
    const it = tr.createInterpolant(), n = tr.getValueSize(), times = new Float32Array(N + 1), vals = new Float32Array((N + 1) * n);
    const hipQ = /Hips\.quaternion$/.test(tr.name);
    const get = (t, out) => { const v = it.evaluate(t); if (hipQ) { const d = hipYaw(clip, t) - y0; q.setFromAxisAngle(up, -d).multiply(_hq.set(v[0], v[1], v[2], v[3])); out.copy(q); } else out.set(...v); return out; };
    for (let i = 0; i <= N; i++) {
      const t = i / fps; times[i] = t;
      const w = Math.min(1, t / B), e = w * w * (3 - 2 * w);
      if (n === 4) { get(t0 + t, qa); if (e < 1) { get(t0 + P + t, qb); qa.copy(qb.slerp(qa, e)); } vals.set([qa.x, qa.y, qa.z, qa.w], i * 4); }
      else { const a = Array.from(it.evaluate(t0 + t)), b = e < 1 ? Array.from(it.evaluate(t0 + P + t)) : a; for (let k = 0; k < n; k++) vals[i * n + k] = b[k] + (a[k] - b[k]) * e; }
    }
    return new (tr.constructor)(tr.name, times, vals);
  });
  return new THREE.AnimationClip(name, P, tracks);
}
// 髖部的側傾（整個人往左或往右歪）只留 keep 倍：扣掉的是整段的平均側傾，跑步時髖部自然的左右擺動照舊（2026-12-13 轉彎跑動作直跑時的對照用）
export function straightenHips(clip, keep = 0) {
  const tr = clip.tracks.find(x => /Hips\.quaternion$/.test(x.name)); if (!tr) return clip;
  const q = new THREE.Quaternion(), r = new THREE.Quaternion(), up = new THREE.Vector3(), f = new THREE.Vector3(), side = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const axes = i => { q.fromArray(tr.values, i); up.set(0, 1, 0).applyQuaternion(q); f.set(0, 0, 1).applyQuaternion(q); f.y = 0; f.normalize(); side.crossVectors(Y, f); return Math.atan2(up.dot(side), up.y); };
  let mean = 0; const n = tr.values.length / 4; for (let i = 0; i < n; i++) mean += axes(i * 4); mean /= n;
  for (let i = 0; i < n; i++) { axes(i * 4); r.setFromAxisAngle(f, mean * (1 - keep)).multiply(q).toArray(tr.values, i * 4); }
  return clip;
}
// 從一段動作切出 [t0, t1]（時間歸零）
export function cutClip(clip, t0, t1, name, fps = 30) {
  const N = Math.round((t1 - t0) * fps);
  const tracks = clip.tracks.map(tr => {
    const it = tr.createInterpolant(), n = tr.getValueSize(), times = new Float32Array(N + 1), vals = new Float32Array((N + 1) * n);
    for (let i = 0; i <= N; i++) { times[i] = i / fps; vals.set(it.evaluate(t0 + i / fps).slice(0, n), i * n); }
    return new (tr.constructor)(tr.name, times, vals);
  });
  return new THREE.AnimationClip(name, t1 - t0, tracks);
}
export function lockRoot(clip, lockY, keepRoot) {   // 動作原地播放：鎖住髖部的水平位移（必要時連上下也鎖）；keepRoot 只鎖左右
  for (const tr of clip.tracks) {
    if (/Hips\.position$/.test(tr.name)) {
      const v = tr.values;
      for (let i = 3; i < v.length; i += 3) { v[i] = v[0]; if (keepRoot) continue; v[i + 2] = v[2]; if (lockY) v[i + 1] = v[1]; }
    }
  }
  return clip;
}
// 找出動作的「命中瞬間」，用來和招式的判定時間對齊。
//   reach：手或腳伸到最前面的時間點；low：雙手揮到最低的時間點（往下砸的動作）
// 找出連段動作裡「每一拳打到」的時間點：左右手各自往前伸到最遠的瞬間。回傳 [{ t, side }]（side：-1 左手、1 右手）
//   part = 'Foot'：改找每一腳（踢的連段）
export function findPunches(clip, part = 'Hand') {
  const tmp = SkeletonUtils.clone(rigAssets.base);
  const mixer = new THREE.AnimationMixer(tmp);
  mixer.clipAction(clip).play();
  const hips = tmp.getObjectByName('mixamorigHips'), hands = [['mixamorigLeft' + part, -1], ['mixamorigRight' + part, 1]].map(([n, sd]) => [tmp.getObjectByName(n), sd]);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), out = [], N = Math.floor(clip.duration * 60);
  for (const [h, side] of hands) {
    if (!h) continue;
    const z = [];
    for (let i = 0; i <= N; i++) { mixer.setTime(i / 60); tmp.updateMatrixWorld(true); hips.getWorldPosition(b); z.push(h.getWorldPosition(a).z - b.z); }
    const lo = Math.min(...z), hi = Math.max(...z), need = lo + (hi - lo) * 0.62;
    for (let i = 2; i < z.length - 2; i++) {
      if (z[i] < need || z[i] < z[i - 1] || z[i] < z[i + 1]) continue;
      let pre = z[i]; for (let j = i; j >= Math.max(0, i - 18); j--) pre = Math.min(pre, z[j]);        // 這一拳之前手有先收回來，才算一拳
      if (z[i] - pre < (hi - lo) * 0.3) continue;
      const last = out[out.length - 1];
      if (last && last.side === side && i / 60 - last.t < 0.18) { if (z[i] > last.z) { last.t = i / 60; last.z = z[i]; } continue; }
      out.push({ t: i / 60, side, z: z[i] });
    }
  }
  return out.sort((p, q) => p.t - q.t);
}
// 跑步動作本身「一秒跑多遠」：腳踩在地上往後蹬的速度。用來讓跑步動作的快慢剛好配合實際移動速度，腳才不會在地上滑
export function findRunSpeed(clip) {
  const tmp = SkeletonUtils.clone(rigAssets.base);
  const mixer = new THREE.AnimationMixer(tmp);
  mixer.clipAction(clip).play();
  const hips = tmp.getObjectByName('mixamorigHips'), feet = ['mixamorigLeftFoot', 'mixamorigRightFoot'].map(n => tmp.getObjectByName(n)).filter(Boolean);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), N = Math.floor(clip.duration * 60);
  let sum = 0, cnt = 0;
  for (const ft of feet) {
    const z = [], y = [];
    for (let i = 0; i <= N; i++) { mixer.setTime(i / 60); tmp.updateMatrixWorld(true); hips.getWorldPosition(b); ft.getWorldPosition(a); z.push(a.z - b.z); y.push(a.y); }
    const lo = Math.min(...y), hi = Math.max(...y);
    for (let i = 1; i < z.length; i++) if (y[i] < lo + (hi - lo) * 0.18 && z[i] < z[i - 1]) { sum += (z[i - 1] - z[i]) * 60; cnt++; }   // 腳在最低點（踩地）而且正在往後移
  }
  return cnt ? sum / cnt : 0;
}
export function findImpact(clip, mode) {
  const tmp = SkeletonUtils.clone(rigAssets.base);
  const mixer = new THREE.AnimationMixer(tmp);
  mixer.clipAction(clip).play();
  const hips = tmp.getObjectByName('mixamorigHips');
  const pick = names => names.map(n => tmp.getObjectByName(n)).filter(Boolean);
  const hands = pick(['mixamorigRightHand', 'mixamorigLeftHand']);
  const ends = hands.concat(pick(['mixamorigRightFoot', 'mixamorigLeftFoot']));
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  let best = -Infinity, bt = 0;
  for (let t = 0; t < clip.duration; t += 1 / 60) {
    mixer.setTime(t); tmp.updateMatrixWorld(true);
    hips.getWorldPosition(b);
    if (mode === 'low') { for (const h of hands) { const v = -(h.getWorldPosition(a).y - b.y); if (v > best) { best = v; bt = t; } } }
    else for (const h of ends) { const v = h.getWorldPosition(a).z - b.z; if (v > best) { best = v; bt = t; } }
  }
  return bt;
}
// Jump Attack：檔案開頭 0.45 秒是錯誤資料（身體在別的位置），而且原本是「原地起跳 → 往前跳 → 落地」。
// 只取空中到落地的部分，並重新整理髖部位移：
//   空中：高度固定在站立高度（實際高度交給遊戲物理），前後左右固定在原點 → 不會跑位
//   落地之後：保留原本的下蹲（重擊落地的重量感）
export const SLAM_SRC = { start: 1.0, apex: 1.2, impact: 1.68, end: 2.5 };   // 原檔的時間點（秒）
// 鬥士二的跳＋L：Flip Kick（2026-12-08 使用者）。0.3 起跳、0.75 翻到最高點倒立踢、1.15 落地、之後蹲低收招
export const FLIP_SRC = { start: 0.3, apex: 0.75, impact: 1.15, end: 1.63 };
export const slamTimes = (src, dur) => ({ apex: src.apex - src.start, impact: src.impact - src.start, end: dur });
export function buildSlamClip(raw, ref, SRC = SLAM_SRC, name = 'slam') {
  const c = THREE.AnimationUtils.subclip(raw, name, Math.round(SRC.start * 30), Math.round(SRC.end * 30), 30);
  const imp = SRC.impact - SRC.start;
  for (const tr of c.tracks) {
    if (!/Hips\.position$/.test(tr.name)) continue;
    const v = tr.values;
    for (let i = 0; i < tr.times.length; i++) {
      const t = tr.times[i];
      v[i * 3] = ref.x; v[i * 3 + 2] = ref.z;
      const w = Math.min(1, Math.max(0, (t - (imp - 0.08)) / 0.1));   // 落地前 0.08 秒開始接回原本的下蹲
      v[i * 3 + 1] = ref.y * (1 - w) + v[i * 3 + 1] * w;
    }
  }
  if (name === 'slam') rigAssets.slamT = slamTimes(SRC, c.duration);
  return c;
}
// ---- 把其他骨架（Reallusion / ActorCore）的動作轉到 Mixamo 骨架 ----
// 做法：兩邊都以第一格的 T 字站姿為基準，算出每根骨頭「相對於 T 字站姿」的世界旋轉，再套到對應的 Mixamo 骨頭上
export const CC_TO_MIXAMO = {
  Hip: 'Hips', Waist: 'Spine', Spine01: 'Spine1', Spine02: 'Spine2', NeckTwist01: 'Neck', Head: 'Head',
  L_Clavicle: 'LeftShoulder', L_Upperarm: 'LeftArm', L_Forearm: 'LeftForeArm', L_Hand: 'LeftHand',
  R_Clavicle: 'RightShoulder', R_Upperarm: 'RightArm', R_Forearm: 'RightForeArm', R_Hand: 'RightHand',
  L_Thigh: 'LeftUpLeg', L_Calf: 'LeftLeg', L_Foot: 'LeftFoot', L_ToeBase: 'LeftToeBase',
  R_Thigh: 'RightUpLeg', R_Calf: 'RightLeg', R_Foot: 'RightFoot', R_ToeBase: 'RightToeBase',
};
export function retargetCC(srcObj, srcClip, name, skipFrames = 2) {
  const tgt = SkeletonUtils.clone(rigAssets.base);          // 目標：Mixamo 骨架（未套動作 = T 字站姿）
  tgt.updateMatrixWorld(true);
  const mixer = new THREE.AnimationMixer(srcObj);
  mixer.clipAction(srcClip).play();
  const pairs = [];                                          // 依目標骨架的層級順序（先父後子）
  const seen = new Set();                                    // 人物檔裡有兩套同名骨架：只用第一套（也就是動作實際綁定的那套）
  tgt.traverse(b => {
    if (!b.isBone || seen.has(b.name)) return;
    seen.add(b.name);
    const key = Object.keys(CC_TO_MIXAMO).find(k => 'mixamorig' + CC_TO_MIXAMO[k] === b.name);
    const src = key && srcObj.getObjectByName('CC_Base_' + key);
    if (src) pairs.push({ tgt: b, src });
  });
  const q = () => new THREE.Quaternion(), v = () => new THREE.Vector3();
  // 基準（T 字站姿）：來源第 0 格、目標的預設姿勢
  mixer.setTime(0); srcObj.updateMatrixWorld(true);
  for (const p of pairs) { p.srcRef = p.src.getWorldQuaternion(q()); p.tgtRef = p.tgt.getWorldQuaternion(q()); p.restLocal = p.tgt.quaternion.clone(); }
  // 兩邊的「上方、正前方」可能不同：用髖部→頭（上）與左右肩（側）建立座標系，求出對齊旋轉
  const frame = (o, hips, head, ls, rs) => {
    const up = o.getObjectByName(head).getWorldPosition(v()).sub(o.getObjectByName(hips).getWorldPosition(v())).normalize();
    const side = o.getObjectByName(rs).getWorldPosition(v()).sub(o.getObjectByName(ls).getWorldPosition(v()));
    const fwd = v().crossVectors(up, side).normalize(); side.crossVectors(fwd, up).normalize();
    return new THREE.Matrix4().makeBasis(side, up, fwd);
  };
  const Ms = frame(srcObj, 'CC_Base_Hip', 'CC_Base_Head', 'CC_Base_L_Upperarm', 'CC_Base_R_Upperarm');
  const Mt = frame(tgt, 'mixamorigHips', 'mixamorigHead', 'mixamorigLeftArm', 'mixamorigRightArm');
  const align = q().setFromRotationMatrix(Mt.clone().multiply(Ms.clone().invert())), alignInv = align.clone().invert();
  const sHips = srcObj.getObjectByName('CC_Base_Hip'), tHips = tgt.getObjectByName('mixamorigHips');
  const sHip0 = sHips.getWorldPosition(v()), tHip0 = tHips.getWorldPosition(v());
  const sFoot = srcObj.getObjectByName('CC_Base_L_Foot').getWorldPosition(v()), tFoot = tgt.getObjectByName('mixamorigLeftFoot').getWorldPosition(v());
  const ratio = (tHip0.y - tFoot.y) / Math.max(1e-6, sHip0.distanceTo(sFoot));
  const fps = 30, n = Math.floor(srcClip.duration * fps) + 1, times = [], qv = new Map(), hp = [];
  for (const p of pairs) qv.set(p, []);
  const tmpQ = q(), parentQ = q(), wq = q(), d = v();
  for (let i = skipFrames; i < n; i++) {
    const t = i / fps; mixer.setTime(t); srcObj.updateMatrixWorld(true);
    times.push((i - skipFrames) / fps);
    for (const p of pairs) {
      // 目標世界旋轉 = 對齊 · (來源現在 · 來源基準⁻¹) · 對齊⁻¹ · 目標基準
      p.src.getWorldQuaternion(wq);
      tmpQ.copy(wq).multiply(q().copy(p.srcRef).invert());
      tmpQ.premultiply(align).multiply(alignInv).multiply(p.tgtRef);
      p.tgt.parent.getWorldQuaternion(parentQ);
      p.tgt.quaternion.copy(parentQ.invert().multiply(tmpQ));
      p.tgt.updateMatrixWorld(true);
      qv.get(p).push(...p.tgt.quaternion.toArray());
    }
    // 髖部位移（換算成目標的身高比例）
    d.copy(sHips.getWorldPosition(v())).sub(sHip0).applyQuaternion(align).multiplyScalar(ratio);
    const w = tHip0.clone().add(d);
    tHips.parent.worldToLocal(w);
    hp.push(w.x, w.y, w.z);
  }
  const tracks = pairs.map(p => new THREE.QuaternionKeyframeTrack(p.tgt.name + '.quaternion', times, qv.get(p)));
  tracks.push(new THREE.VectorKeyframeTrack('mixamorigHips.position', times, hp));
  return new THREE.AnimationClip(name, -1, tracks);
}
// ---- 動作打包檔 ----
// 格式：8 個位元組的標記 + 標頭長度 + 標頭（JSON：每個動作的名稱、長度、有哪些軌道）+ 一長串數值（時間點和每一格的旋轉／位移）
export const PACK_MAGIC = 'SUMOANI1';
export async function loadAnimPack(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const buf = await res.arrayBuffer(), u8 = new Uint8Array(buf);
  if (new TextDecoder().decode(u8.subarray(0, 8)) !== PACK_MAGIC) throw new Error('不是動作打包檔');
  const hl = new DataView(buf).getUint32(8, true);
  const head = JSON.parse(new TextDecoder().decode(u8.subarray(12, 12 + hl)));
  let off = 12 + Math.ceil(hl / 4) * 4;
  const take = n => { const a = new Float32Array(buf, off, n); off += n * 4; return a; };
  const clips = {};
  for (const c of head.clips) {
    const times = c.times.map(take);
    const tracks = c.tracks.map(([name, ti, nv]) => new (/\.quaternion$/.test(name) ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack)(name, times[ti], take(nv)));
    clips[c.name] = new THREE.AnimationClip(c.name, c.duration, tracks);
  }
  return { clips, extras: head.extras || {} };
}
// 開發用：把目前從 FBX 讀進來、處理好的動作做成打包檔（要用 ?nopack=1 開啟遊戲才有資料）
export function makeAnimPack() {
  if (!rigAssets.packNames) throw new Error('要用 ?nopack=1 開啟才能產生打包檔');
  const head = { extras: { hipK: rigAssets.hipK, slamT: rigAssets.slamT, strongSource: rigAssets.strongSource }, clips: [] }, data = [];
  const same = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
  for (const name of rigAssets.packNames) {
    const clip = rigAssets.clips[name]; if (!clip) continue;
    const uniq = [], entry = { name, duration: clip.duration, times: [], tracks: [] }, vals = [];
    for (const tr of clip.tracks) {
      let ti = uniq.findIndex(t => same(t, tr.times));
      if (ti < 0) { ti = uniq.length; uniq.push(tr.times); }
      entry.tracks.push([tr.name, ti, tr.values.length]); vals.push(tr.values);
    }
    entry.times = uniq.map(t => t.length);
    data.push(...uniq, ...vals); head.clips.push(entry);
  }
  const hb = new TextEncoder().encode(JSON.stringify(head)), pad = Math.ceil(hb.length / 4) * 4;
  const total = 12 + pad + data.reduce((n, a) => n + a.length * 4, 0);
  const out = new Uint8Array(total); out.set(new TextEncoder().encode(PACK_MAGIC), 0);
  new DataView(out.buffer).setUint32(8, hb.length, true); out.set(hb, 12);
  let off = 12 + pad;
  for (const a of data) { out.set(new Uint8Array(a.buffer, a.byteOffset, a.length * 4), off); off += a.length * 4; }
  return out;
}
// ---- 臉不要被脖子拉歪 ----
//   Mixamo 自動綁骨時，下半張臉（下巴、嘴、鬍子）有一部分綁在「脖子」骨頭上。脖子和頭轉的角度不一樣時
//   （待機晃動、轉頭看對手），下巴就被拖向一邊，眼睛卻不動 → 整張臉看起來是歪的。所有角色都有這個問題。
//   做法：臉的頂點把「脖子」（第一個鬥士還有「胸口」）的權重全部移到「頭」，整顆頭變成一個硬塊；只留脖子下段慢慢過渡，接縫不會裂開。
//   有獨立「頭」材質的角色（F1_1／F2_1／F3_1）：整個頭部材質都綁死在頭上；沒有的（道服角色）：用高度判斷
export function rigidFace(mesh) {
  const g = mesh.geometry; if (g.userData.rigidFace) return; g.userData.rigidFace = true;
  const bones = mesh.skeleton.bones, find = n => bones.findIndex(b => b.name === 'mixamorig' + n);
  const hI = find('Head'), nI = find('Neck'); if (hI < 0 || nI < 0) return;
  // 綁定姿勢下脖子、頭骨頭的位置（模型自己的座標）
  const bindPos = i => new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert()).applyMatrix4(mesh.bindMatrixInverse);
  const N = bindPos(nI), H = bindPos(hI), ax = H.clone().sub(N), L = ax.length(); ax.normalize();
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const headMat = mats.findIndex(m => /F[123]_1(\b|_|$)|F4_2(\b|_|$)/.test(m.name || ''));
  const inHead = new Uint8Array(g.attributes.position.count);
  if (headMat >= 0 && g.groups.length) for (const gr of g.groups) if (gr.materialIndex === headMat) for (let i = gr.start; i < gr.start + gr.count; i++) inHead[g.index ? g.index.getX(i) : i] = 1;
  const pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, v = new THREE.Vector3();
  let moved = 0;
  for (let i = 0; i < pos.count; i++) {
    if (inHead[i]) { si.setXYZW(i, hI, 0, 0, 0); sw.setXYZW(i, 1, 0, 0, 0); moved++; continue; }   // 頭部材質：整個綁在頭上（有的角色連胸口骨頭都分到臉上的權重）
    const ids = [si.getX(i), si.getY(i), si.getZ(i), si.getW(i)];
    const kN = ids.indexOf(nI); if (kN < 0) continue;
    const ws = [sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)]; if (ws[kN] <= 0) continue;
    let a;
    { const h = v.fromBufferAttribute(pos, i).sub(N).dot(ax) / L; a = Math.min(1, Math.max(0, (h - 0.35) / 0.25)); a = a * a * (3 - 2 * a); }
    if (a <= 0) continue;
    let kH = ids.indexOf(hI);
    let amt = ws[kN] * a; ws[kN] -= amt;
    if (kH < 0) {                                  // 頭骨頭不在這個頂點的 4 個欄位裡：挪一個欄位給它
      if (ws[kN] <= 1e-6) kH = kN;
      else { let km = -1; for (let k = 0; k < 4; k++) if (k !== kN && (km < 0 || ws[k] < ws[km])) km = k; amt += ws[km]; kH = km; }
      ids[kH] = hI; ws[kH] = 0;
    }
    ws[kH] += amt;
    si.setXYZW(i, ids[0], ids[1], ids[2], ids[3]); sw.setXYZW(i, ws[0], ws[1], ws[2], ws[3]); moved++;
  }
  si.needsUpdate = sw.needsUpdate = true;
  console.log('臉綁死在頭上：調整了', moved, '個頂點', headMat >= 0 ? '（用頭部材質）' : '（用高度判斷）');
}
