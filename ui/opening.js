// 開場（2026-12-01 使用者）：
//   1. 警告卡（2026-12-03 使用者版面）：紅底白字，上面 SUMO / 77（襯線），WARNING＋四行內文，最下面「Press any button」慢慢閃爍；按下後畫面慢慢變黑
//   2. 按任意鍵 → 慢慢變黑（2026-12-03 使用者：開場不要 3D 金屬 logo 了，警告卡上已經有 SUMO / 77）
//   3. 黑一下之後，角色一從遠處翻滾飛來，背部撞在畫面左中 → 從撞點裂開、停一下
//   4. 整面螢幕碎成一片片玻璃，翻滾著往鏡頭飛散，四周飄著細小的灰塵（使用者的參考影片）→ 全黑 → onDone()（接電梯）
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { loadFighter1, FLY } from './impact.js?v=4';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';   // 中性白的室內反射：讓翻滾的碎玻璃偶爾反到亮光、閃一下（參考影片是黑白、沒有紅光）

const Q = new URLSearchParams(location.search), num = (k, d) => (Q.has(k) && Q.get(k) !== '' && Number.isFinite(+Q.get(k)) ? +Q.get(k) : d);
const SLOW = num('slow', 1);
// ?draft：撞擊草稿模式（給 Runway 的動作底稿用）：跳過警告卡、播完不接電梯；下面這些數字都可以用網址調（dev/impactPanel.js 的面板）
export const REC = Q.has('record');                   // ?record：逐格輸出（給 Runway 的底稿影片）：固定 24 格／秒、1280×720，每格送到本機的收圖程式（127.0.0.1:8767）
export const DRAFT = Q.has('draft') || REC;
const FPS = 24, VW = REC ? 1920 : innerWidth, VH = REC ? 1080 : innerHeight;   // 輸出 1920×1080；內部用兩倍解析度算再縮小（超取樣），邊緣和細線比較乾淨
const RED = '#8f1f16';                       // 使用者版面上的紅（警告卡底色）
const CARD_FADE = 1.4;                       // 按下後警告卡慢慢變黑的秒數
const HIT = { x: num('hx', 0.22), y: num('hy', 0.5) };             // 撞擊點：左中（使用者）
const T = { spin: num('pre', 0.8), hold: num('hold', 1), shards: num('shards', 4.5), fade: 0.5 };
const FLYT = num('fly', FLY), SPEED = num('speed', 1);   // 飛行秒數、碎片飛散速度倍率
// T（秒）：變黑後停多久才飛來、貼在螢幕上多久、碎片飛多久、最後淡黑

const css = `
#op-warn { position: fixed; inset: 0; z-index: 50; background: ${RED}; color: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; cursor: pointer; user-select: none; }
#op-warn { padding-bottom: 7vh; box-sizing: border-box; }
#op-warn .logo { display: flex; flex-direction: column; align-items: center; margin-bottom: clamp(40px, 8vw, 110px); }
#op-warn .logo b { font: 400 clamp(44px, 8vw, 110px)/1 Cinzel, "Trajan Pro", "Times New Roman", serif; letter-spacing: .14em; margin-right: -.14em; }
#op-warn .logo i { font: 400 clamp(26px, 4.4vw, 60px)/1 Cinzel, "Times New Roman", serif; font-style: normal; letter-spacing: .22em; margin: .1em -.22em 0 0; }
#op-warn .w { font: 400 clamp(24px, 3.5vw, 48px)/1 Inter, "Helvetica Neue", Arial, sans-serif; letter-spacing: .08em; margin-right: -.08em; }
#op-warn .body { font: 400 clamp(12px, 1.45vw, 19px)/1.6 Inter, "Helvetica Neue", Arial, sans-serif; letter-spacing: .1em; text-align: center; margin-top: .55em; padding: 0 16px; }
#op-warn .press { position: absolute; bottom: clamp(24px, 5.5vh, 48px); font: 400 clamp(12px, 1.45vw, 19px)/1 Inter, "Helvetica Neue", Arial, sans-serif; letter-spacing: .1em; animation: op-blink 2.4s ease-in-out infinite; }
@keyframes op-blink { 0%, 100% { opacity: 1; } 50% { opacity: .15; } }
#op-3d, #op-crack, #op-black { position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; }
#op-3d { z-index: 40; } #op-crack { z-index: 52; } #op-black { z-index: 53; background: #000; opacity: 0; }
`;

export function runOpening({ base = '', onDone } = {}) {
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const fl = document.createElement('link'); fl.rel = 'stylesheet';
  fl.href = 'https://fonts.googleapis.com/css2?family=Cinzel:wght@400;700&family=Inter:wght@400;500&display=block'; document.head.appendChild(fl);
  const card = document.createElement('div'); card.id = 'op-warn';
  card.innerHTML = `<div class="logo"><b>SUMO</b><i>77</i></div>
    <div class="w">WARNING</div>
    <div class="body">All pushing, shoving and falling in this game is performed by trained professionals on floor -77.<br>
    Please do not hit your colleagues or attempt to push them out of the elevator.<br>
    Always check which floor you are on before stepping into the ring.<br>Thank you.</div>
    <div class="press">Press any button</div>`;
  document.body.appendChild(card);
  const black = document.createElement('div'); black.id = 'op-black'; document.body.appendChild(black);

  // ---------- 3D（在警告卡後面先準備好；不能 display:none，不然第一次真正的繪製會拖到顯示那一刻、卡住） ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(REC ? 2 : Math.min(1.5, devicePixelRatio || 1)); renderer.setSize(VW, VH);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.75;   // = ui/logo.html
  const cv = renderer.domElement; cv.id = 'op-3d'; document.body.appendChild(cv);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(30, VW / VH, 0.05, 100); camera.position.set(0, 0, 13); scene.add(camera);
  // 燈（給角色一）：冷白主光、擂台紅輪廓光（曝光 0.75，所以燈開亮一點）
  const hemi = new THREE.HemisphereLight(0xdfe6ee, 0x0a0a0a, 0.7); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xf2f6ff, 3.6); key.position.set(-2.5, 3.5, 17); scene.add(key);
  const rim = new THREE.DirectionalLight(0xff1a0a, 2.2); rim.position.set(2, 1.5, 9); scene.add(rim);
  const composer = new EffectComposer(renderer); composer.setSize(VW, VH);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(VW, VH), 0.12, 0.4, 1.1); composer.addPass(bloom);   // = ui/logo.html；碎玻璃時加強（反光的光暈）
  const glassEnv = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  composer.addPass(new OutputPass());

  let fighter = null;
  const fighterP = loadFighter1(camera, HIT, base, { turns: num('turns', 0.75), far: num('far', 60), size: num('size', 0.6) });
  fighterP.then(f => { fighter = f; camera.add(f.rig); f.poseFar(0.5); f.rig.visible = true; composer.render(); f.rig.visible = false; composer.render(); });

  // ---------- 按鍵 ----------
  let t0 = 0, started = false;
  const accept = (e) => {
    if (started) return; started = true; if (e) e.preventDefault();
    removeEventListener('keydown', accept); card.removeEventListener('pointerdown', accept);
    // 慢慢變黑：黑幕蓋上警告卡；全黑之後拿掉黑幕（後面的 3D 也是黑的），角色從黑裡飛來
    black.style.transition = `opacity ${CARD_FADE}s ease-in`; black.style.opacity = '1';
    setTimeout(() => {
      card.remove(); black.style.transition = 'none'; black.style.opacity = '0';
      t0 = performance.now(); requestAnimationFrame(frame);
    }, CARD_FADE * 1000 + 150);
  };
  if (DRAFT) { card.remove(); fighterP.then(() => setTimeout(() => { started = true; t0 = performance.now(); REC ? frame() : requestAnimationFrame(frame); }, 300)); }
  else { addEventListener('keydown', accept); card.addEventListener('pointerdown', accept); }

  // ---------- 主時間軸 ----------
  let hitAt = -1, crack = null, shards = null;
  const tSpinEnd = T.spin;
  function frame() {
    const t = REC ? recN / FPS : (performance.now() - t0) / 1000 / SLOW;   // ?slow=4：慢動作檢查用；?record：照格數算時間
    // 角色一：黑畫面停 T.spin 秒之後飛來（角色還沒載好就多等一下）
    if (fighter && t >= tSpinEnd && hitAt < 0) { const u = (t - tSpinEnd) / FLYT; if (u < 1) fighter.poseFar(u); else { hitAt = t; crack = makeCrack(VW * HIT.x, VH * HIT.y); } }
    if (hitAt >= 0) {
      const dt = t - hitAt; fighter.posePress(dt, T.hold + 0.2);
      if (shards) { const k = 1 - Math.min(1, (t - shards.t0) / 0.35); fighter.fade(k); hemi.intensity = 0.25 * k; key.intensity = rim.intensity = 0; }   // 玻璃碎開後角色很快淡進黑暗；燈也關掉，玻璃只靠反射發亮（不然會反到紅色輪廓光）
      const shake = (dt < 0.25 ? (1 - dt / 0.25) * 10 : 0) + (shards ? 0 : crack.jolt(dt, T.hold) * 5);   // 撞上那一下大震；之後裂痕每跳一次小震一下 cv.style.transform = crack.cv.style.transform = `translate(${(Math.random() - 0.5) * shake}px, ${(Math.random() - 0.5) * shake}px)`;
      if (!shards && dt >= T.hold) {   // 整面玻璃碎開：裂痕圍出的每一塊變成真的 3D 玻璃片
        shards = makeGlass(camera, crack, fighter.dist - 0.25, glassEnv); shards.t0 = t;
        crack.cv.style.display = 'none'; cv.style.transform = ''; bloom.strength = 0.6; bloom.threshold = 0.9; bloom.radius = 0.55;
      }
      if (shards && !shards.step(t - shards.t0)) { composer.render(); if (REC) return capture(0, true); return finish(); }
      composer.render(); if (!shards) crack.draw(dt, T.hold);
      if (REC) return capture(shake, false);
    } else composer.render();
    if (REC) return capture(0, false);
    requestAnimationFrame(frame);
  }
  // 逐格輸出：3D 畫面＋裂痕層（含震動位移）合成一張，送出去，送完才畫下一格
  let recN = 0; const recCv = document.createElement('canvas'); recCv.width = VW; recCv.height = VH; const recG = recCv.getContext('2d'); recG.imageSmoothingQuality = 'high';
  let seedS = 3; const rndS = () => ((seedS = (seedS * 16807) % 2147483647) / 2147483647 - 0.5);
  function capture(shake, last) {
    const ox = rndS() * shake, oy = rndS() * shake;
    recG.fillStyle = '#000'; recG.fillRect(0, 0, VW, VH); recG.drawImage(cv, ox, oy, VW, VH);
    if (crack && crack.cv.style.display !== 'none') recG.drawImage(crack.cv, ox, oy, VW, VH);
    const n = recN++;
    recCv.toBlob(b => fetch(`http://127.0.0.1:8767/?name=rec_${String(n).padStart(4, '0')}.jpg`, { method: 'POST', body: b })
      .then(() => { document.title = last ? `REC DONE ${n + 1}` : `REC ${n + 1}`; if (!last) setTimeout(frame, 0); }), 'image/jpeg', 0.98);
  }
  function finish() { black.style.transition = `opacity ${T.fade}s`; black.style.opacity = '1';
    setTimeout(() => { cv.remove(); crack && crack.cv.remove(); onDone && onDone(black); }, T.fade * 1000); }
}

// ---------- 裂痕（2D，疊在 3D 上）：從撞點放射出去、一圈圈連起來；玻璃裂紋＝白細線 ----------
function makeCrack(px, py) {
  const cv = document.createElement('canvas'); cv.id = 'op-crack'; document.body.appendChild(cv);
  const W = VW, H = VH; cv.width = W; cv.height = H; const g = cv.getContext('2d');
  let seed = 77; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const nRays = 16, rays = [], D = Math.hypot(W, H);
  for (let i = 0; i < nRays; i++) {
    let a = (i / nRays) * Math.PI * 2 + (rnd() - 0.5) * 0.3, x = px, y = py, len = 0; const pts = [[x, y, 0]];
    while (x > -60 && x < W + 60 && y > -60 && y < H + 60) { const s = 14 + rnd() * 46; a += (rnd() - 0.5) * 0.3; x += Math.cos(a) * s; y += Math.sin(a) * s; len += s; pts.push([x, y, len]); }
    rays.push({ pts, a0: (i / nRays) * Math.PI * 2 });
  }
  const RINGS = [45, 110, 200, 320, 480, 700, 980, 1400, 2000].map(R => ({ R, jag: Array.from({ length: nRays + 1 }, () => (rnd() - 0.5) * R * 0.12) }));
  const shard = []; for (let i = 0; i < 60; i++) { const a = rnd() * Math.PI * 2, r0 = rnd() * 22, r1 = r0 + 6 + rnd() * 26; shard.push([px + Math.cos(a) * r0, py + Math.sin(a) * r0, px + Math.cos(a) * r1, py + Math.sin(a) * r1]); }
  // 一條放射線在半徑 R 的位置（沿著它的折線找）
  const rayAt = (i, R) => { const p = rays[i % nRays].pts; for (let k = 1; k < p.length; k++) { const d0 = Math.hypot(p[k - 1][0] - px, p[k - 1][1] - py), d1 = Math.hypot(p[k][0] - px, p[k][1] - py); if (d1 >= R) { const f = (R - d0) / Math.max(1e-6, d1 - d0); return [p[k - 1][0] + (p[k][0] - p[k - 1][0]) * f, p[k - 1][1] + (p[k][1] - p[k - 1][1]) * f]; } } const l = p[p.length - 1]; return [l[0], l[1]]; };
  // 裂痕慢慢變大（2026-12-03 使用者：撞上後裂痕慢慢變大、最後才裂開）：玻璃受力裂開是一段一段「跳」出去的，不是平順長大
  //   STEPS：[在 hold 的哪個時間點跳, 跳到畫面對角線的多少]；每跳一次 0.07 秒長完
  const STEPS = [[0, 0.05], [0.18, 0.12], [0.38, 0.22], [0.55, 0.36], [0.72, 0.55], [0.86, 0.8], [0.96, 1.1]];
  const growAt = (t, hold) => { let r = 0; for (const [at, R] of STEPS) { const t0 = at * hold; if (t < t0) break; const prev = r; r = prev + (R - prev) * Math.min(1, (t - t0) / 0.07); } return r * D; };
  const jolt = (t, hold) => { let j = 0; for (const [at] of STEPS.slice(1)) { const d = t - at * hold; if (d >= 0 && d < 0.12) j = Math.max(j, 1 - d / 0.12); } return j; };
  function draw(t, hold = 0.16) {
    g.clearRect(0, 0, W, H);
    const grow = growAt(t, hold);
    const stroke = (col, w, off) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath();
      for (const r of rays) { g.moveTo(r.pts[0][0] + off, r.pts[0][1] + off); for (let k = 1; k < r.pts.length; k++) { if (r.pts[k][2] > grow) break; g.lineTo(r.pts[k][0] + off, r.pts[k][1] + off); } }
      for (const s of shard) { g.moveTo(s[0] + off, s[1] + off); g.lineTo(s[2] + off, s[3] + off); }
      for (const ring of RINGS) if (grow > ring.R) for (let i = 0; i < nRays; i++) { const a = rayAt(i, ring.R + ring.jag[i]), b = rayAt(i + 1, ring.R + ring.jag[i + 1]); g.moveTo(a[0] + off, a[1] + off); g.lineTo(b[0] + off, b[1] + off); }
      g.stroke(); };
    stroke('rgba(0,0,0,0.6)', 1.6, 0); stroke('rgba(255,255,255,0.85)', 0.9, 1);
    if (t < 0.08) { g.fillStyle = `rgba(255,255,255,${1 - t / 0.08})`; g.fillRect(0, 0, W, H); }   // 撞上那一下閃白
  }
  // 碎片的形狀：相鄰兩條放射線 × 相鄰兩圈 圍出的一塊
  const cells = [];
  const radii = [0, ...RINGS.map(r => r.R)];
  for (let j = 0; j < radii.length - 1; j++) for (let i = 0; i < nRays; i++) {
    const jag = (jj, ii) => jj === 0 ? 0 : RINGS[jj - 1].jag[ii];
    const poly = j === 0 ? [[px, py], rayAt(i, radii[1] + jag(1, i)), rayAt(i + 1, radii[1] + jag(1, i + 1))]
      : [rayAt(i, radii[j] + jag(j, i)), rayAt(i + 1, radii[j] + jag(j, i + 1)), rayAt(i + 1, radii[j + 1] + jag(j + 1, i + 1)), rayAt(i, radii[j + 1] + jag(j + 1, i))];
    const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length, cy = poly.reduce((a, p) => a + p[1], 0) / poly.length;
    if (cx < -200 || cx > W + 200 || cy < -200 || cy > H + 200) continue;
    cells.push({ poly, cx, cy, r: Math.hypot(cx - px, cy - py) });
  }
  return { cv, draw, jolt, cells, px, py, W, H };
}

// ---------- 碎玻璃（2026-12-03 使用者：照參考影片重做）----------
// 參考影片：黑底裡一片片「真的玻璃」——有厚度、深色半透明、邊緣一圈亮線，翻到某個角度會反到光、閃一下帶光暈；
//   從撞點炸開、一開始快、很快慢下來，慢慢翻著往鏡頭和四周飄；滿畫面細小灰塵，近處有幾顆大的模糊光點；玻璃先淡掉，灰塵留久一點
// 玻璃片掛在鏡頭底下、放在角色背後貼著的那一面（距離 G 公尺）
function makeGlass(camera, crack, G, env) {
  const grp = new THREE.Group(); camera.add(grp);
  const th = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), hH = th * G, hW = th * camera.aspect * G;
  const toW = (x, y) => [(x / crack.W * 2 - 1) * hW, (1 - y / crack.H * 2) * hH];
  const [hx, hy] = toW(crack.px, crack.py);
  let seed = 9; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x2a3238, metalness: 0.9, roughness: 0.05, envMap: env, envMapIntensity: 1.3, emissive: 0x07090b, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: true });   // depthWrite：玻璃面擋住自己背面的邊線，看起來是一片有厚度的玻璃、不是線框
  const DEPTH = 0.006 * G, D = Math.hypot(crack.W, crack.H);
  const list = [];
  for (const c of crack.cells) {
    const [cx, cy] = toW(c.cx, c.cy);
    if (Math.abs(cx) > hW * 1.25 || Math.abs(cy) > hH * 1.25) continue;
    const shape = new THREE.Shape(c.poly.map(([x, y]) => { const [wx, wy] = toW(x, y); return new THREE.Vector2(wx - cx, wy - cy); }));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: false }); geo.translate(0, 0, -DEPTH / 2);
    const mat = glassMat.clone();
    const edgeMat = new THREE.LineBasicMaterial({ color: 0xf2f8ff, transparent: true, opacity: 0.8, toneMapped: false, depthWrite: false });
    const g = new THREE.Group(); g.add(new THREE.Mesh(geo, mat), new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), edgeMat));
    g.position.set(cx, cy, -G); grp.add(g);
    const near = 1 - Math.min(1, c.r / (D * 0.6));                         // 離撞點越近，炸得越猛
    const out = new THREE.Vector2(cx - hx, cy - hy); const ol = out.length() || 1; out.divideScalar(ol);
    list.push({ g, mat, edgeMat, p0: new THREE.Vector3(cx, cy, -G),
      v: new THREE.Vector3(out.x * (0.04 + rnd() * 0.16 + near * 0.22), out.y * (0.04 + rnd() * 0.16 + near * 0.22) + (rnd() - 0.45) * 0.08, 0.12 + rnd() * 0.35 + near * 0.35).multiplyScalar(G * SPEED),
      drift: new THREE.Vector3((rnd() - 0.5) * 0.03, -0.01 - rnd() * 0.025, 0.02 + rnd() * 0.05).multiplyScalar(G * SPEED),
      ax: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), w0: (1.5 + rnd() * 3) * (0.5 + near), w1: 0.25 + rnd() * 0.7,
      delay: (c.r / D) * 0.12 + rnd() * 0.03 });
  }
  // 灰塵：圓點貼圖（小的清楚、大的模糊＝離鏡頭很近的光點）
  const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const dustLayer = (n, size, opacity, z0, z1) => {
    const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const z = -(z0 + rnd() * (z1 - z0)) * G; a[i * 3] = (rnd() * 2 - 1) * th * camera.aspect * -z * 1.1; a[i * 3 + 1] = (rnd() * 2 - 1) * th * -z * 1.1; a[i * 3 + 2] = z; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(a, 3));
    const m = new THREE.PointsMaterial({ map: dot, color: 0xffffff, size: size * G, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(geo, m); grp.add(pts); return { pts, m, opacity };
  };
  const dust = [dustLayer(450, 0.0045, 0.75, 0.3, 1.6), dustLayer(10, 0.045, 0.12, 0.15, 0.5)];
  const q = new THREE.Quaternion(), nz = new THREE.Vector3(), K = 1.8;    // K：速度衰減（一開始快、很快慢下來）
  const glassOut = T.shards - 1.2;                                         // 玻璃從這時開始淡掉，灰塵留到最後
  return {
    t0: 0,
    step(t) {
      const gf = 1 - THREE.MathUtils.smoothstep(t, glassOut, glassOut + 0.9);
      for (const s of list) {
        const u = Math.max(0, t - s.delay), e = (1 - Math.exp(-K * u)) / K;   // 衰減後走的距離
        s.g.position.copy(s.p0).addScaledVector(s.v, e).addScaledVector(s.drift, u);
        q.setFromAxisAngle(s.ax, s.w0 * e + s.w1 * u); s.g.quaternion.copy(q);
        // 側面對著鏡頭（快要變成一條線）時邊緣最亮
        nz.set(0, 0, 1).applyQuaternion(q); const edgeOn = 1 - Math.abs(nz.z);
        s.edgeMat.opacity = (0.45 + 0.55 * edgeOn) * gf; s.mat.opacity = 0.6 * gf; s.mat.envMapIntensity = 1.3 * Math.min(1, 0.25 + t * 1.5);   // 剛碎開時整片還正對鏡頭，反光先壓低
        s.g.visible = s.g.position.z < -0.08 && gf > 0.001;
      }
      const df = Math.min(1, t * 3) * (1 - THREE.MathUtils.smoothstep(t, T.shards - 0.6, T.shards));
      for (const d of dust) { d.m.opacity = d.opacity * df; d.pts.position.z = t * 0.06 * G; d.pts.rotation.z = t * 0.02; }
      if (t >= T.shards) return false;
      return true;
    },
  };
}
