// 選角表的大頭照：用遊戲裡同一份模型，在小攝影棚裡拍一張（正面、上半身），轉成黑白、加顆粒
//   照參考（Penthaus Calling）：素色背景、正面柔光、胸口以上；我們只能黑白（介面只用黑白紅）
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { rng } from './menuArt.js?v=2';
import { goldHair } from '../fighters/fighter3/hair.js';
import { hideMonocleSpokes } from '../fighters/fighter4/monocle.js';

async function loadAnimPack(url) {   // = sumo.html 的動作打包檔讀取（同 ui/impact.js）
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

// spec：{ file:'fighter1v2', height:2.05, yaw, tilt, zoom, look }
export async function shootPortraits(renderer, specs, base, W = 408 * 2, H = 492 * 2) {
  const loader = new FBXLoader(), tl = new THREE.TextureLoader();
  const clips = await loadAnimPack(base + 'assets/anim.pack').catch(() => ({}));
  const rt = new THREE.WebGLRenderTarget(W, H, { samples: 8, colorSpace: THREE.SRGBColorSpace });
  const out = [];
  for (const sp of specs) {
    const model = await loader.loadAsync(base + `assets/${sp.file}.fbx`);
    const waits = [];   // 貼圖都讀完才拍（不然拍到全黑的剪影）
    const waitImg = t => { const im = t && t.image; if (im && im.complete === false) waits.push(new Promise(r => { im.addEventListener('load', r, { once: true }); im.addEventListener('error', r, { once: true }); })); };
    model.traverse(o => {
      if (!o.isMesh) return; o.frustumCulled = false;
      const conv = m => {
        const mk = /F([1234679])_(\d+)/.exec(m.name || '') || (/^tripo_material/.test(m.name || '') ? [0, '5', '0'] : null), ver = mk ? mk[1] : '2', idx = mk ? +mk[2] : 0;
        const tp = ver === '9' ? `fighter7/f9_${idx}` : ver === '7' ? `fighter6/f7_${idx}` : ver === '6' ? `fighter5/f6_${idx}` :   // F9＝RYZEN、F7＝CORVUS（2026-12-12）
           ver === '5' ? `fighter4/f5_${idx}` : ver === '4' ? `fighter3/f4_${idx}` : ver === '3' ? `fighter2/f3_${idx}` : `fighter1v2/f2_${idx}`;
        if (m.map) { m.map.colorSpace = THREE.SRGBColorSpace; waitImg(m.map); }
        const mat = new THREE.MeshStandardMaterial({ map: m.map || null, roughness: 1, metalness: 0 });
        if (ver === '5' || ver === '6' || ver === '7' || ver === '9') waits.push(tl.loadAsync(base + `assets/${tp}_basecolor.jpg`).then(t => { t.colorSpace = THREE.SRGBColorSpace; mat.map = t; mat.needsUpdate = true; }).catch(() => {}));   // 新鬥士二：內嵌貼圖路徑壞掉
        waits.push(tl.loadAsync(base + `assets/${tp}_normal.jpg`).then(t => { mat.normalMap = t; mat.needsUpdate = true; }).catch(() => {}));
        waits.push(tl.loadAsync(base + `assets/${tp}_orm.jpg`).then(t => { mat.roughnessMap = t; mat.needsUpdate = true; }).catch(() => {}));
        if (ver === '6') goldHair(o, mat);   // 鬥士三：頭髮稍微調亮金（跟遊戲裡一樣）
        if (ver === '7' && o.geometry) hideMonocleSpokes(o.geometry);   // CORVUS：拿掉單片眼鏡裡的 X 支架（跟遊戲裡一樣）
        return mat;
      };
      o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
    });
    await Promise.all(waits);
    // FBX 內嵌貼圖有時候是 image 物件還沒填好：再等一格
    await new Promise(r => setTimeout(r, 50));
    const bb = new THREE.Box3().setFromObject(model); model.scale.setScalar(sp.height / (bb.max.y - bb.min.y));
    const sc = new THREE.Scene(); sc.add(model);
    // 姿勢：站著（idle 的某一格），不要 T-pose
    const clip = clips.idle; if (clip) { const mx = new THREE.AnimationMixer(model); mx.clipAction(clip).play(); mx.setTime(sp.poseT ?? 0.4); }
    if (sp.headScale) { const hb = model.getObjectByName('mixamorigHead'); if (hb) hb.scale.setScalar(sp.headScale); }   // 頭縮小（跟遊戲 CHAR_SPEC.headScale 一樣）
    model.rotation.y = sp.yaw || 0; model.updateMatrixWorld(true);
    const head = model.getObjectByName('mixamorigHead') || model, neck = model.getObjectByName('mixamorigNeck') || head;
    const hp = head.getWorldPosition(new THREE.Vector3()), np = neck.getWorldPosition(new THREE.Vector3());
    const aim = hp.clone().lerp(np, 0.35).add(new THREE.Vector3(0, sp.lift || 0, 0));
    // 攝影棚：素色灰背景（不同角色背景深淺微差，像同一卷底片不同張）、大面柔光主燈＋反光板補光＋背後一點分離光
    sc.background = new THREE.Color(sp.bg || 0x8d9194);
    const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(-1.4, 1.6, 2.2).add(aim); key.target.position.copy(aim); sc.add(key, key.target);
    const fill = new THREE.DirectionalLight(0xffffff, 0.9); fill.position.set(1.8, 0.2, 1.6).add(aim); fill.target.position.copy(aim); sc.add(fill, fill.target);
    const rim = new THREE.DirectionalLight(0xffffff, 1.6); rim.position.set(0.6, 1.2, -2).add(aim); rim.target.position.copy(aim); sc.add(rim, rim.target);
    sc.add(new THREE.HemisphereLight(0xffffff, 0x404040, 0.55));
    const cam = new THREE.PerspectiveCamera(sp.fov || 22, W / H, 0.05, 50);
    const dist = (sp.zoom || 1.15);
    cam.position.copy(aim).add(new THREE.Vector3(Math.sin(sp.camYaw || 0) * dist, sp.camUp ?? 0.02, Math.cos(sp.camYaw || 0) * dist));
    cam.lookAt(aim.clone().add(new THREE.Vector3(0, -(sp.drop ?? 0.08), 0)));
    renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(null);
    const px = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
    out.push(sp.color ? toColor(px, W, H) : toPrint(px, W, H, sp.seed || 1, sp.expo || 1));   // color：彩色原片（2026-12-08 大頭貼測試用）
    model.traverse(o => { if (o.isMesh) { o.geometry.dispose(); [].concat(o.material).forEach(m => m.dispose()); } });
  }
  rt.dispose();
  return out;
}

// 彩色原片：只把上下翻正
function toColor(px, W, H) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), id = g.createImageData(W, H);
  for (let y = 0; y < H; y++) id.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  g.putImageData(id, 0, 0); return c;
}
// 黑白照片：轉灰階（略偏紅通道＝膚色亮一點）、S 曲線、暗角、顆粒
function toPrint(px, W, H, seed, expo = 1) {   // expo：轉黑白前先提亮幾倍（深膚色＋全黑服裝的角色印出來會糊成一片黑）
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const id = g.createImageData(W, H), d = id.data, r = rng(seed);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const s = ((H - 1 - y) * W + x) * 4, t = (y * W + x) * 4;   // WebGL 讀出來是上下顛倒
    let v = Math.min(1, (px[s] * 0.42 + px[s + 1] * 0.46 + px[s + 2] * 0.12) / 255 * expo);
    v = v < 0.5 ? 2 * v * v : 1 - 2 * (1 - v) * (1 - v);        // S 曲線（對比）
    v = v * 0.55 + Math.pow(v, 0.9) * 0.45;
    const dx = x / W - 0.5, dy = y / H - 0.45, vig = 1 - Math.min(1, (dx * dx + dy * dy) * 0.9);
    v = v * (0.78 + 0.22 * vig) + (r() - 0.5) * 0.07;
    const o = Math.max(0, Math.min(255, v * 255));
    d[t] = o; d[t + 1] = o; d[t + 2] = o * 0.985; d[t + 3] = 255;
  }
  g.putImageData(id, 0, 0);
  return c;
}
