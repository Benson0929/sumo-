// 角色一（2026-12-01 使用者：用角色一，他的背部肌肉很適合）：在遠處翻滾著飛過來 → 背部貼上螢幕 → 停一下、順著玻璃滑下去
//   模型、貼圖、動作都用遊戲裡同一份（assets/fighter1v2.fbx、assets/anim.pack 的 launch＝Flying Back Death）
//   材質照規則：自然、霧面（像 Mixamo），不加特效；燈光由使用的頁面放（冷白主光＋擂台紅輪廓光）
//   rig 要掛在鏡頭底下（camera.add(rig)）：位置都是「相對鏡頭」算的
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';

const HEIGHT = 2.05;                 // 角色一總高（含牛角帽），= sumo.html 的 CHAR_SPEC
export const FLY = 1.5;              // 從遠處翻滾著一路飛到撞上螢幕的秒數（2026-12-03 使用者：要看得到從遠處飛來的過程，不再中途跳接）

async function loadAnimPack(url) {   // = sumo.html 的動作打包檔讀取
  const buf = await (await fetch(url)).arrayBuffer(), u8 = new Uint8Array(buf);
  const hl = new DataView(buf).getUint32(8, true), head = JSON.parse(new TextDecoder().decode(u8.subarray(12, 12 + hl)));
  let off = 12 + Math.ceil(hl / 4) * 4; const take = n => { const a = new Float32Array(buf, off, n); off += n * 4; return a; };
  const clips = {};
  for (const c of head.clips) {
    const times = c.times.map(take);
    clips[c.name] = new THREE.AnimationClip(c.name, c.duration, c.tracks.map(([name, ti, nv]) => new (/\.quaternion$/.test(name) ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack)(name, times[ti], take(nv))));
  }
  return clips;
}

// camera：要撞的那台鏡頭；hit：撞擊點（畫面比例 0～1）
// opts.turns：飛過來時翻幾圈；opts.far：從多遠（公尺）開始飛
export async function loadFighter1(camera, hit, base = '', { turns = 2.5, far = 20, size = 1 } = {}) {
  const loader = new FBXLoader();
  const [model, clips] = await Promise.all([loader.loadAsync(base + 'assets/fighter1v2.fbx'), loadAnimPack(base + 'assets/anim.pack')]);
  const tl = new THREE.TextureLoader(), tex = p => tl.load(base + p);
  model.traverse(o => {
    if (!o.isMesh) return; o.frustumCulled = false;
    const conv = m => { const mk = /F2_(\d+)/.exec(m.name || ''), idx = mk ? +mk[1] : 0;
      if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshStandardMaterial({ map: m.map || null, normalMap: tex(`assets/fighter1v2/f2_${idx}_normal.jpg`), roughnessMap: tex(`assets/fighter1v2/f2_${idx}_orm.jpg`), roughness: 1, metalness: 0, envMapIntensity: 0 }); };
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
  });
  const bb = new THREE.Box3().setFromObject(model), s = HEIGHT / (bb.max.y - bb.min.y);
  model.scale.setScalar(s);
  // 動作打包檔的髖部位移是照道服角色存的：換算成角色一的比例（= sumo.html 的做法）
  const hips = model.getObjectByName('mixamorigHips'), hp = clips.idle && clips.idle.tracks.find(t => /Hips\.position$/.test(t.name));
  const k = hips && hp ? hips.position.y / hp.values[1] : 1;
  const clip = (clips.launch || clips.knock || clips.hitH).clone();
  if (Number.isFinite(k) && Math.abs(k - 1) > 0.02) for (const tr of clip.tracks) if (/Hips\.position$/.test(tr.name)) { tr.values = Float32Array.from(tr.values); for (let i = 0; i < tr.values.length; i++) tr.values[i] *= k; }
  const rig = new THREE.Group(); rig.add(model); model.rotation.y = Math.PI;   // 背對鏡頭
  const mixer = new THREE.AnimationMixer(model), act = mixer.clipAction(clip); act.setLoop(THREE.LoopOnce); act.clampWhenFinished = true; act.play();

  // 貼上螢幕時：上背（Spine2）剛好在撞擊點、離鏡頭 DIST 公尺
  const DIST = 0.95 * Math.tan(THREE.MathUtils.degToRad(21)) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.25 / size,   // size：撞上時角色在畫面上的大小倍率
    CLIP0 = clip.duration * 0.12, CLIPSPAN = clip.duration * 0.26;
  const ROT = (e) => rig.rotation.set(-0.08 * e, 0.12 * (1 - e), 0.14 * e);
  const end = (() => {
    const tmp = new THREE.Group(); tmp.add(rig);
    rig.position.set(0, 0, 0); ROT(1); mixer.setTime(CLIP0 + CLIPSPAN); tmp.updateMatrixWorld(true);
    const spine = model.getObjectByName('mixamorigSpine2') || model.getObjectByName('mixamorigSpine1') || model;
    const off = spine.getWorldPosition(new THREE.Vector3());   // 在 rig 的上一層（＝鏡頭底下）的位置
    tmp.remove(rig);
    const th = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    return new THREE.Vector3((hit.x * 2 - 1) * th * camera.aspect * DIST, (1 - hit.y * 2) * th * DIST, -DIST).sub(off);
  })();
  const far0 = new THREE.Vector3(end.x + 1.5, end.y + 0.6, -far);   // 起點：遠處、偏右上一點
  const p = new THREE.Vector3();
  rig.visible = false;
  return {
    rig, dist: DIST,   // dist：撞上時上背離鏡頭多遠（玻璃面就在它前面一點）
    // 從遠處一路翻滾著飛到螢幕上 u：0→1。等速往鏡頭飛（越近長得越快）；翻滾在 u=1 剛好轉回撞上時的姿勢，接 posePress 不會跳
    poseFar(u) {
      rig.visible = true; const r = 1 - u;
      p.lerpVectors(far0, end, u); p.x += Math.sin(u * Math.PI) * 0.6 * r; p.y += Math.sin(u * Math.PI) * 0.8;   // 微微的拋物線
      rig.position.copy(p);
      rig.rotation.set(-0.08 - Math.PI * 2 * turns * r, 0.5 * r, 0.14 + Math.PI * 0.6 * r);
      model.scale.setScalar(s); mixer.setTime(CLIP0 + CLIPSPAN * u);
    },
    // 玻璃碎掉後角色淡進黑暗裡（參考影片碎玻璃後面是全黑）k：1→0
    fade(k) { model.traverse(o => { if (!o.isMesh) return; for (const m of [].concat(o.material)) { m.transparent = k < 1; m.opacity = k; m.depthWrite = k >= 1; } }); rig.visible = k > 0.001; },
    // 貼在螢幕上：撞上那一下被壓扁再彈回、停一下，然後被重力往下拉
    posePress(dt, hold = 0.45) {
      rig.visible = true; ROT(1); mixer.setTime(CLIP0 + CLIPSPAN);
      const fall = dt < hold ? 0.03 * (dt / hold) : 0.03 + 0.5 * 9.8 * 0.5 * Math.pow(dt - hold, 2);
      rig.position.set(end.x, end.y - fall, end.z);
      const sq = Math.exp(-dt * 10) * 0.12; model.scale.set(s * (1 + sq * 0.5), s * (1 + sq * 0.5), s * (1 - sq));
    },
  };
}
