// 選單（2026-12-03 使用者）：電梯開門（全黑）→ 一陣風把一疊紙吹到鏡頭前
//   第一張＝選模式（PRACTICE／1 VS 1／4 PLAYERS／SETTINGS）→ 選好被風吹走 → 露出第二張＝選角（九格大頭照）→ 選好也被吹走 → 全黑
//   畫面：黑色虛空、一盞從上面打下來的冷白光（往下往外變暗）、空氣裡的灰塵被風帶著走；紅色只在紅筆記號
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PW, PH, MODES, GRID, cellRect, drawModePage, drawCastPage, drawScrap, redCircle, redTick, hand, loadFonts, RED, rng } from './menuArt.js?v=2';
import { makeSheet, SW, SH } from './menuPaper.js?v=3';
import { shootPortraits } from './menuPortraits.js?v=3';

const Q = new URLSearchParams(location.search);
const BASE = '../';
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp01 = x => Math.max(0, Math.min(1, x));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = t => 1 - Math.pow(1 - clamp01(t), 3);
const easeIn = t => Math.pow(clamp01(t), 2.2);
function bez(p0, p1, p2, p3, t) { const u = 1 - t; return p0.clone().multiplyScalar(u * u * u).add(p1.clone().multiplyScalar(3 * u * u * t)).add(p2.clone().multiplyScalar(3 * u * t * t)).add(p3.clone().multiplyScalar(t * t * t)); }

// 角色名單（九格的前四格；其他是 TBA）
const ROSTER = [
  { key: 'fighter1', file: 'fighter1v2', height: 2.05, tag: 'No.01', line: 'No.01 — Fighter One (205 cm)', shot: { lift: 0.12, zoom: 1.12, drop: 0.03, seed: 3, bg: 0x8b8f92 } },
  { key: 'fighter2', file: 'fighter7', height: 1.78, headScale: 0.95, tag: 'No.02', line: 'No.02 — Fighter Two (178 cm)', shot: { lift: 0.04, zoom: 1.05, drop: 0.06, seed: 5, bg: 0x93979a } },
  { key: 'fighter3', file: 'fighter5', height: 1.68, tag: 'No.03', line: 'No.03 — Fighter Three (168 cm)', shot: { lift: 0.04, zoom: 1.05, drop: 0.06, seed: 7, bg: 0x8f9396 } },
  { key: 'fighter4', file: 'fighter6', height: 1.90, headScale: 0.9, tag: 'No.04', line: 'No.04 — Fighter Four (190 cm)', shot: { lift: 0.14, zoom: 1.2, drop: 0.06, seed: 9, bg: 0x6f7274, expo: 1.3 } },   // 2026-12-13 CORVUS：個子高、羽毛領高 → 鏡頭往上（不然頭頂被切掉）；深膚色＋全黑服裝印出來糊成一片 → 提亮 1.3 倍、背景先調暗同樣倍數（印出來跟其他格一樣灰）
];

export async function runMenu() {
  const PRE = 0.9, IN = 2.9;                       // 開頭黑多久、紙飛進來多久
  // ---------- 畫面 ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.05, 60); camera.position.set(0, 0, 0);
  const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
  const bokeh = new BokehPass(scene, camera, { focus: 3, aperture: 0.004, maxblur: 0.009 }); composer.addPass(bokeh);   // 景深：只有正中那張紙清楚，飛過鏡頭前的碎紙是糊的
  composer.addPass(new OutputPass());
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); });

  // 紙停下來的位置：紙高約佔畫面 78%（四周留黑）
  const DIST = SH / 0.78 / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  const REST = new THREE.Vector3(0, 0.0, -DIST);
  bokeh.uniforms.focus.value = DIST;
  // 轉視角看紙（?orbit 或按 O 切換）：滑鼠拖曳旋轉、滾輪縮放、右鍵平移；這時關掉景深和手持晃動，滑鼠不點選單（鍵盤照常）
  const orbit = new OrbitControls(camera, renderer.domElement); orbit.target.copy(REST); orbit.enableDamping = true; orbit.dampingFactor = 0.08;
  orbit.minDistance = 0.4; orbit.maxDistance = 9; orbit.enabled = false; orbit.rotateSpeed = 0.35; orbit.zoomSpeed = 0.6;
  orbit.minAzimuthAngle = -1.4; orbit.maxAzimuthAngle = 1.4; orbit.minPolarAngle = 0.35; orbit.maxPolarAngle = Math.PI - 0.35;   // 最多轉到側邊約 80°，不繞到背面（背面沒打光，全黑）
  function setOrbit(on) {
    orbit.enabled = on; bokeh.enabled = !on;
    if (on) { camera.position.set(0, 0, 0); orbit.target.copy(REST); orbit.update(); }
    if (hint) hint.textContent = on ? '轉視角模式：左鍵拖曳旋轉　滾輪縮放　右鍵平移　O 回到遊戲鏡頭　R 重播' : HINT;
  }

  // 光：一盞冷白聚光從上前方打下來（紙的上半亮、往下慢慢暗）＋極弱的補光
  const spot = new THREE.SpotLight(0xf2f5f7, 0, 12, 0.27, 1.0, 1.1);
  spot.position.set(0.35, 2.6, REST.z + 1.9); spot.target.position.set(-0.03, 0.32, REST.z); scene.add(spot, spot.target);
  spot.castShadow = true; spot.shadow.mapSize.set(2048, 2048); spot.shadow.bias = -0.0004; spot.shadow.normalBias = 0.01; spot.shadow.radius = 6;
  // 同一盞燈往外散的柔光（很寬、很弱）：紙飛進來的路上也看得到
  const spill = new THREE.SpotLight(0xf2f5f7, 0, 16, 0.95, 1.0, 1.0); spill.position.copy(spot.position); spill.target.position.set(-0.6, 0.2, REST.z - 1.5); scene.add(spill, spill.target);
  const fill = new THREE.PointLight(0xdfe6ee, 0, 8, 1.6); fill.position.set(-0.8, -0.6, -0.2); scene.add(fill);
  scene.add(new THREE.AmbientLight(0xffffff, 0.015));

  // 灰塵：被風帶著走，只有靠近光的那幾顆看得到
  const DN = 900, dpos = new Float32Array(DN * 3), dseed = new Float32Array(DN), dr = rng(99);
  for (let i = 0; i < DN; i++) { dpos[i * 3] = (dr() - 0.5) * 6; dpos[i * 3 + 1] = (dr() - 0.5) * 3.6; dpos[i * 3 + 2] = REST.z + (dr() - 0.5) * 3.2; dseed[i] = dr(); }
  const dgeo = new THREE.BufferGeometry(); dgeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3)); dgeo.setAttribute('seed', new THREE.BufferAttribute(dseed, 1));
  const dmat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uL: { value: spot.position }, uT: { value: spot.target.position }, uA: { value: 0 }, uPR: { value: renderer.getPixelRatio() } },
    vertexShader: `attribute float seed; varying float vB; uniform vec3 uL, uT; uniform float uA, uPR;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * mv;
        vec3 ax = normalize(uT - uL); vec3 d = position - uL; float along = dot(d, ax); float off = length(d - ax*along);
        float beam = smoothstep(0.55, 0.0, off / max(0.4, along*0.42));
        vB = uA * (0.15 + 0.85*beam) * (0.35 + 0.65*seed);
        gl_PointSize = (0.7 + seed*1.9) * uPR * (2.2 / -mv.z); }`,
    fragmentShader: `varying float vB; void main(){ float r = length(gl_PointCoord-.5); if(r>.5) discard; gl_FragColor = vec4(vec3(.85,.9,.95)*vB*smoothstep(.5,.0,r), 1.); }` });
  const dust = new THREE.Points(dgeo, dmat); scene.add(dust);

  // 暗角＋提示（開發用、很淡）
  const vig = document.createElement('div'); vig.style.cssText = 'position:fixed;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 45%,rgba(0,0,0,0) 45%,rgba(0,0,0,.55) 100%)'; document.body.appendChild(vig);
  const hint = document.createElement('div'); hint.style.cssText = 'position:fixed;left:16px;bottom:12px;color:#555;font:12px/1.4 -apple-system,"PingFang TC",sans-serif;pointer-events:none;letter-spacing:.04em';
  const HINT = '方向鍵／WASD 移動　J／Enter 選擇　滑鼠也可以　O 轉視角　R 重播'; hint.textContent = HINT; document.body.appendChild(hint);
  if (Q.has('orbit')) setOrbit(true);
  const endMsg = document.createElement('div'); endMsg.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);color:#777;font:13px/1.8 "IBM Plex Mono",Menlo,monospace;text-align:center;opacity:0;transition:opacity .8s;pointer-events:none'; document.body.appendChild(endMsg);

  // ---------- 紙 ----------
  // Blender 布料模擬（紙被吹進來、被吹走）：每格的頂點位置
  const [simMeta] = await Promise.all([fetch(BASE + 'assets/menu/paper_sim.json').then(r => r.json()), loadFonts()]);
  const SIM = {};
  await Promise.all(simMeta.map(async m => { SIM[m.name] = { ...m, data: new Float32Array(await (await fetch(BASE + `assets/menu/${m.name}.bin`)).arrayBuffer()) }; }));
  const INEND = PRE + 0.16 + (SIM.Sheet2.frames - 1) / 24;   // 兩張紙都停好的時間
  const modeArt = drawModePage();
  const blankPhotos = Array(9).fill(null);
  const castArt0 = drawCastPage(blankPhotos, ROSTER);
  const s1 = makeSheet(modeArt, renderer, 1, SIM.Sheet1), s2 = makeSheet(castArt0, renderer, 2, SIM.Sheet1);
  s2.group.renderOrder = 0; scene.add(s2.group, s1.group);
  // 碎紙：開場和每次刮風時，有幾張小碎紙從鏡頭前飛過（比較近、比較快、是糊的）
  const scrapArt = [drawScrap(5), drawScrap(8)];
  const scraps = [0, 1, 2, 3].map(i => { const sh = makeSheet(scrapArt[i % 2], renderer, 20 + i); sh.group.scale.setScalar(0.32 + (i % 3) * 0.08); sh.group.visible = false; scene.add(sh.group);
    for (const m of sh.group.children) { m.material.emissive = new THREE.Color(0xffffff); m.material.emissiveMap = m.material.map; m.material.emissiveIntensity = 0; }   // 光照不到的地方也看得到一點（紙反射回來的光）
    return sh; });
  const flights = [];   // { s, t0, dur, p0, p1, p2, spin }
  function launchScraps(t0, dir, n = 2) {
    const r = rng(Math.floor(t0 * 100));
    for (let i = 0; i < n; i++) {
      const s = scraps.find(x => !flights.some(f => f.s === x)); if (!s) return;
      const z = REST.z + 0.6 + r() * 1.6, y0 = (r() - 0.5) * 1.6;
      flights.push({ s, t0: t0 + i * (0.15 + r() * 0.25), dur: 1.1 + r() * 0.7,
        p0: new THREE.Vector3(-3.2 * dir, y0 - 0.4, z - 0.4), p1: new THREE.Vector3(0, y0 + 0.5 + r() * 0.5, z + 0.3), p2: new THREE.Vector3(3.4 * dir, y0 + 0.9 * (r() - 0.3), z - 0.2),
        spin: [3 + r() * 5, 2 + r() * 4, 1 + r() * 3].map(v => v * (r() < 0.5 ? -1 : 1)), ph: r() * 6 });
    }
  }
  let scrapGlow = 0;
  function stepScraps(t) {
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i], u = (t - f.t0) / f.dur, s = f.s;
      if (u < 0) { s.group.visible = false; continue; }
      if (u > 1) { s.group.visible = false; flights.splice(i, 1); continue; }
      const a = 1 - u; s.group.visible = true;
      s.group.position.set(a * a * f.p0.x + 2 * a * u * f.p1.x + u * u * f.p2.x, a * a * f.p0.y + 2 * a * u * f.p1.y + u * u * f.p2.y, a * a * f.p0.z + 2 * a * u * f.p1.z + u * u * f.p2.z);
      s.group.rotation.set(f.ph + f.spin[0] * u, f.spin[1] * u, f.spin[2] * u);
      s.d.flutter = 0.08; s.d.fspeed = 1.6; s.d.curlX = 0.35 * Math.sin(t * 5 + f.ph); s.d.curlY = 0.2 * Math.sin(t * 4 + f.ph); s.d.twist = 0.3 * Math.sin(t * 3); s.d.peel = 0;
      for (const m of s.group.children) m.material.emissiveIntensity = 0.09 * scrapGlow;
      s.deform(t + f.ph);
    }
  }
  // 大頭照晚一點拍好再換上去（不擋開場）
  shootPortraits(renderer, ROSTER.map(r => ({ file: r.file, height: r.height, headScale: r.headScale, ...r.shot })), BASE).then(ph => {
    const photos = Array(9).fill(null); ph.forEach((c, i) => photos[i] = c);
    s2.setArt(drawCastPage(photos, ROSTER)); drawMarks2();
  }).catch(e => console.warn('大頭照失敗', e));

  // ---------- 狀態 ----------
  const st = { phase: 'intro', t: 0, mode: null, hover1: 0, hover2: 0, picks: [], need: 1, conf1: -1, confT: 0, h1T: 0, h2T: 0, gust: 0, flash: 0 };
  let clock = 0;
                         // 開頭黑多久、紙飛進來多久
  // 兩張紙進場的路徑（從左下遠處被風捲進來，繞一下停在鏡頭前；第二張晚一點、疊在後面歪一點）
  const paths = [
    { d: 0.0, p: [new THREE.Vector3(-2.9, -2.1, REST.z - 7), new THREE.Vector3(2.6, 1.9, REST.z - 4.2), new THREE.Vector3(-1.1, 0.8, REST.z - 0.9), REST.clone()], rest: new THREE.Euler(-0.03, 0.04, -0.012), spin: [6.6, 2.2, 1.5], ph: 0 },
    { d: 0.16, p: [new THREE.Vector3(-3.4, -1.6, REST.z - 7.6), new THREE.Vector3(2.0, 2.5, REST.z - 4.8), new THREE.Vector3(-1.4, 0.4, REST.z - 1.2), REST.clone().add(new THREE.Vector3(0.035, -0.02, -0.025))], rest: new THREE.Euler(-0.02, 0.03, 0.045), spin: [6.0, -2.6, 1.9], ph: 1.7 },
  ];
  const sheets = [s1, s2];

  // 進場時的姿勢
  function introPose(i, t) {
    const P = paths[i], s = sheets[i], u = clamp01((t - PRE - P.d) / IN);
    const e = easeOut(u), k = 1 - e;
    const pos = bez(...P.p, e);
    // 停下來時的小彈跳（空氣墊著）
    const after = Math.max(0, t - PRE - P.d - IN);
    pos.z += Math.sin(after * 7.5) * Math.exp(-after * 3.2) * 0.02;
    pos.y += Math.sin(t * 0.9 + P.ph) * 0.006 * e;
    s.group.position.copy(pos);
    const ka = Math.pow(k, 1.7);
    s.group.rotation.set(P.rest.x + ka * P.spin[0] + Math.sin(t * 3.1 + P.ph) * 0.35 * k, P.rest.y + ka * P.spin[1] * Math.sin(t * 2.3 + P.ph), P.rest.z + ka * P.spin[2]);
    s.d.flutter = 0.11 * Math.pow(k, 0.8) + 0.003 + Math.exp(-after * 2.5) * 0.012 * (after > 0 ? 1 : 0);
    s.d.fspeed = 0.7 + k * 0.9;
    s.d.curlX = 0.28 * k * Math.sin(t * 4.3 + P.ph); s.d.curlY = 0.22 * k * Math.sin(t * 3.7 + P.ph * 2) + 0.012; s.d.twist = 0.25 * k * Math.sin(t * 2.9 + P.ph);
    s.d.peel = 0;
    s.group.visible = u > 0 || t > PRE + P.d;
  }
  // 停在鏡頭前時（呼吸般的微動）
  function restPose(s, P, t, amp = 1) {
    // 停好之後還有一點風：慢慢起伏的「微風強度」br（約 0.4～1），偶爾大一點，紙跟著輕輕飄
    const br = 0.7 + 0.18 * Math.sin(t * 0.31 + P.ph) + 0.12 * Math.sin(t * 0.83 + P.ph * 2.1);
    s.group.position.copy(P.p[3]); s.group.position.y += Math.sin(t * 0.9 + P.ph) * 0.018 * amp; s.group.position.x += Math.sin(t * 0.53 + P.ph) * 0.012 * amp; s.group.position.z += Math.sin(t * 0.41 + P.ph) * 0.022 * amp * br;
    s.group.rotation.set(P.rest.x + Math.sin(t * 0.7 + P.ph) * 0.04 * amp * br, P.rest.y + Math.sin(t * 0.47 + P.ph) * 0.055 * amp * br, P.rest.z + Math.sin(t * 0.37) * 0.014 * amp);
    s.d.flutter = 0.016 * amp * br; s.d.fspeed = 0.55; s.d.curlX = 0.05 * br * Math.sin(t * 0.6 + P.ph); s.d.curlY = 0.012 + 0.018 * Math.sin(t * 0.44 + P.ph); s.d.twist = 0.04 * br * Math.sin(t * 0.5); s.d.peel = 0.04 + 0.07 * br * (0.5 + 0.5 * Math.sin(t * 0.8 + P.ph));   // 右下角一直被風掀起
  }
  // 被吹走：先右下角被掀起來，然後整張往左上翻滾飛出畫面
  function gustPose(s, P, t0, t) {
    const u = (t - t0) / 1.55, a = sm(0, 0.22, u), b = easeIn((u - 0.12) / 0.88);
    const pos = P.p[3].clone().add(new THREE.Vector3(-4.2 * b - 0.05 * a, 1.5 * b + 0.04 * a, 0.9 * b - 0.04 * a));
    s.group.position.copy(pos);
    s.group.rotation.set(P.rest.x - 1.9 * b - 0.12 * a, P.rest.y + 2.6 * b + 0.15 * a, P.rest.z + 1.3 * b + 0.05 * a);
    s.d.peel = 0.5 * a + 0.3 * b; s.d.peelU = 0.5; s.d.peelV = -0.5;
    s.d.flutter = 0.02 + 0.09 * a + 0.05 * b; s.d.fspeed = 1.4; s.d.curlX = -0.18 * a + 0.3 * b * Math.sin(t * 6); s.d.curlY = 0.1 * a; s.d.twist = 0.3 * b;
    s.group.visible = u < 1.05;
    return u >= 1;
  }
  // 第二張從後面補到正中間（第一張被吹走時跟著被風帶一下）
  function promotePose(s, t0, t) {
    const u = sm(0.42, 1.0, (t - t0) / 1.5), P = paths[1], front = paths[0];   // 等前一張差不多飛走了才補上來（不然會穿過它）
    const pos = P.p[3].clone().lerp(front.p[3], u); pos.z -= 0.12 * (1 - u) * sm(0, 0.12, t - t0);   // 風一來先往後退一點（前一張被吹得往後凹，不能穿過來）
    s.group.position.copy(pos); s.group.position.y += Math.sin(t * 0.9 + P.ph) * 0.006;
    const r = new THREE.Euler(lerp(P.rest.x, front.rest.x, u), lerp(P.rest.y, front.rest.y, u), lerp(P.rest.z, front.rest.z * 0.4, u));
    const w = Math.exp(-Math.max(0, t - t0 - 0.2) * 2.5) * sm(0, 0.3, t - t0);   // 風掃過的那一下
    s.group.rotation.set(r.x + w * 0.05 * Math.sin(t * 9), r.y + w * 0.06, r.z);
    s.d.flutter = 0.0035 + w * 0.05; s.d.fspeed = 1.1; s.d.peel = 0.02 + w * 0.25; s.d.curlX = w * 0.06 * Math.sin(t * 7); s.d.curlY = 0.012; s.d.twist = 0;
  }

  // 被吹走＝播 Blender 模擬（前 4 格從停好的樣子混進來）；播完回傳 true
  function simOut(sh, P, t) {
    const S = SIM.SheetOut, f = (t - st.outT) * 24;
    restPose(sh, P, t); sh.group.updateMatrix();
    sh.sim = true; sh.playSim(S.data, S.nv, Math.min(f, S.frames - 1), 1 - sm(0, 5, f), sh.group.matrix.clone(), t);
    if (f >= S.frames - 1) { sh.group.visible = false; return true; }
    return false;
  }
  // ---------- 紅筆記號 ----------
  // 第一張：游標圈（換一個就重新畫出來）、確定時打勾
  function modeRect(i) { const m = MODES[i]; return m; }
  function drawMarks1() {
    s1.redraw(g => {
      const m = MODES[st.hover1], k = clamp01(st.h1T / 0.32);
      if (st.phase === 'mode' || st.phase === 'modeOut' || st.phase === 'modeWait') {
        g.save(); g.translate(m.cx, m.cy); g.rotate(m.rot);
        redCircle(g, 0, 10, m.w * 0.6, m.h * 0.62, k, 7 + st.hover1);
        g.restore();
      }
      if (st.conf1 >= 0) {
        const c = MODES[st.conf1], q = clamp01(st.confT / 0.3);
        redTick(g, c.cx + c.w * 0.36, c.cy - c.h * 0.62, 120, q, 5);
        if (c.id === 'settings' && q >= 1) hand(g, 'not yet.', c.cx - 30, c.cy + c.h * 0.78, 52, { color: RED, rot: -0.06, seed: 41 });
      }
    });
  }
  // 第二張：九格（只有前兩格有人）；每個玩家一個紅圈＋P1/P2…
  function drawMarks2() {
    s2.redraw(g => {
      st.picks.forEach((ci, pi) => {
        const R = cellRect(ci), j = pi % 2;
        redCircle(g, R.x + R.w / 2, R.y + R.h / 2, R.w * 0.56 - pi * 8, R.h * 0.55 - pi * 8, 1, 30 + pi);
        hand(g, 'P' + (pi + 1), R.x + (j ? R.w - 70 : 18), R.y + 70 + pi * 6, 74, { color: RED, rot: j ? 0.12 : -0.12, seed: 50 + pi });
      });
      if (st.phase === 'cast' && st.picks.length < st.need) {
        const R = cellRect(st.hover2), k = clamp01(st.h2T / 0.32), pi = st.picks.length;
        redCircle(g, R.x + R.w / 2, R.y + R.h / 2, R.w * 0.56 - pi * 8, R.h * 0.55 - pi * 8, k, 30 + pi);
        if (k >= 1) { g.save(); g.globalAlpha = 0.55; hand(g, 'P' + (pi + 1) + '?', R.x + R.w - 92, R.y + R.h - 26, 50, { color: RED, seed: 60 + pi }); g.restore(); }
        if (!ROSTER[st.hover2] && k >= 1) hand(g, 'not here yet', R.x + 40, R.y + R.h * 0.3, 44, { color: RED, rot: -0.08, seed: 70 });
      }
    });
  }

  // ---------- 輸入 ----------
  const go = (dx, dy) => {
    if (st.phase === 'mode' && st.conf1 < 0) { const c = st.hover1 % 2, r = (st.hover1 / 2) | 0; const n = Math.max(0, Math.min(1, r + dy)) * 2 + Math.max(0, Math.min(1, c + dx)); if (n !== st.hover1) { st.hover1 = n; st.h1T = 0; } }
    if (st.phase === 'cast' && st.picks.length < st.need) { const c = st.hover2 % 3, r = (st.hover2 / 3) | 0; const n = Math.max(0, Math.min(2, r + dy)) * 3 + Math.max(0, Math.min(2, c + dx)); if (n !== st.hover2) { st.hover2 = n; st.h2T = 0; } }
  };
  const confirm = () => {
    if (st.phase === 'mode' && st.conf1 < 0) {
      const m = MODES[st.hover1];
      st.conf1 = st.hover1; st.confT = 0; st.press = clock; st.pressAt = MODES[st.hover1];
      if (m.id === 'settings') { setTimeout(() => { st.conf1 = -1; drawMarks1(); }, 1600); return; }   // 設定還沒做：寫「not yet.」就留在這一張
      st.mode = m.id; st.need = m.id === '4p' ? 4 : m.id === '1v1' ? 2 : 1; st.phase = 'modeWait'; st.waitT = clock;
    } else if (st.phase === 'cast' && st.picks.length < st.need) {
      if (!ROSTER[st.hover2]) { st.wiggle = clock; return; }   // 空位不能選：紙抖一下
      st.picks.push(st.hover2); st.h2T = 0; st.press = clock; const R = cellRect(st.hover2); st.pressAt = { cx: R.x + R.w / 2, cy: R.y + R.h / 2 };
      if (st.picks.length >= st.need) { st.phase = 'castWait'; st.waitT = clock; }
    }
  };
  addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (k === 'r') { location.reload(); return; }
    if (k === 'o') { setOrbit(!orbit.enabled); return; }
    if (k === 'arrowleft' || k === 'a') go(-1, 0); else if (k === 'arrowright' || k === 'd') go(1, 0);
    else if (k === 'arrowup' || k === 'w') go(0, -1); else if (k === 'arrowdown' || k === 's') go(0, 1);
    else if (k === 'enter' || k === 'j' || k === ' ') { if (st.phase === 'intro') clock = Math.max(clock, INEND + 0.05); else confirm(); }   // 開場時按：直接快轉到紙停好
  });
  // 滑鼠：射線打到紙 → 貼圖座標 → 哪一塊
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  function pickAt(ev) {
    mouse.set(ev.clientX / innerWidth * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1); ray.setFromCamera(mouse, camera);
    const sheet = st.phase === 'mode' ? s1 : st.phase === 'cast' ? s2 : null; if (!sheet) return -1;
    const hit = ray.intersectObject(sheet.front)[0]; if (!hit) return -1;
    const x = hit.uv.x * PW, y = (1 - hit.uv.y) * PH;
    if (sheet === s1) { for (let i = MODES.length - 1; i >= 0; i--) { const m = MODES[i], c = Math.cos(-m.rot), s = Math.sin(-m.rot), dx = x - m.cx, dy = y - m.cy, lx = dx * c - dy * s, ly = dx * s + dy * c; if (Math.abs(lx) < m.w / 2 && ly > -m.h / 2 && ly < m.h / 2 + 40) return i; } }
    else { for (let i = 0; i < 9; i++) { const R = cellRect(i); if (x > R.x && x < R.x + R.w && y > R.y && y < R.y + R.h) return i; } }
    return -1;
  }
  addEventListener('pointermove', ev => { if (orbit.enabled) return; const i = pickAt(ev); if (i < 0) return; if (st.phase === 'mode' && st.conf1 < 0 && i !== st.hover1) { st.hover1 = i; st.h1T = 0; } if (st.phase === 'cast' && i !== st.hover2) { st.hover2 = i; st.h2T = 0; } document.body.style.cursor = 'pointer'; });
  addEventListener('pointerdown', ev => { if (orbit.enabled) return; const i = pickAt(ev); if (i < 0) return; if (st.phase === 'mode') { if (i !== st.hover1) { st.hover1 = i; st.h1T = 0.32; } confirm(); } else if (st.phase === 'cast') { if (i !== st.hover2) { st.hover2 = i; st.h2T = 0.32; } confirm(); } });

  // ---------- 主迴圈 ----------
  let last = performance.now(), lastMark1 = '', lastMark2 = '';
  launchScraps(PRE + 0.5, 1, 3);
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt; const t = clock;
    // 光：開頭從黑慢慢亮（電梯門打開後，前方的燈）
    const lightK = sm(0.05, PRE + 0.6, t) * (st.phase === 'end' ? Math.max(0, 1 - (t - st.endT) / 0.9) : 1);
    spot.intensity = 24 * lightK; spill.intensity = 5 * lightK; scrapGlow = Math.max(lightK, sm(PRE, PRE + 0.6, t) * 0.7); fill.intensity = 0.25 * lightK; dmat.uniforms.uA.value = 0.55 * lightK;
    // 風：開場一陣、吹走時各一陣；灰塵跟著風跑
    const windX = 0.08 + st.gust * 2.4 + (t < PRE + IN ? 1.2 * Math.exp(-Math.max(0, t - PRE) * 0.9) : 0);
    st.gust = Math.max(0, st.gust - dt * 0.8);
    for (let i = 0; i < DN; i++) {
      const sd = dseed[i];
      dpos[i * 3] += (windX * (0.5 + sd) * (i % 7 === 0 ? -0.4 : 1) * (st.phase === 'intro' ? 1 : -1) * 0.6 + Math.sin(t * 0.7 + sd * 40) * 0.02) * dt;
      dpos[i * 3 + 1] += (Math.sin(t * 0.5 + sd * 23) * 0.03 + windX * 0.12 * (sd - 0.4)) * dt;
      dpos[i * 3 + 2] += Math.cos(t * 0.4 + sd * 31) * 0.02 * dt;
      if (dpos[i * 3] > 3.2) dpos[i * 3] -= 6.4; if (dpos[i * 3] < -3.2) dpos[i * 3] += 6.4;
    }
    dgeo.attributes.position.needsUpdate = true;

    // 各階段
    if (st.phase === 'intro') {
      // 播模擬；最後 1 秒慢慢混進「停好的樣子」（之後接選單的微動）
      [[s1, 0, 'Sheet1'], [s2, 1, 'Sheet2']].forEach(([sh, i, nm]) => {
        const S = SIM[nm], f = (t - PRE - paths[i].d) * 24;
        sh.group.visible = f >= 0; sh.sim = true;
        restPose(sh, paths[i], t); sh.group.updateMatrix();
        sh.playSim(S.data, S.nv, Math.max(0, f), sm(S.frames - 26, S.frames - 2, f), sh.group.matrix.clone(), t + i * 3.1);
      });
      if (t > INEND + 0.05) { st.phase = 'mode'; st.h1T = 0; s1.sim = s2.sim = false; }
    } else if (st.phase === 'mode') {
      restPose(s1, paths[0], t); restPose(s2, paths[1], t);
    } else if (st.phase === 'modeWait') {
      restPose(s1, paths[0], t); restPose(s2, paths[1], t);
      if (t - st.waitT > 0.75) { st.phase = 'modeOut'; st.outT = t; st.gust = 1; launchScraps(t + 0.1, -1, 2); }
    } else if (st.phase === 'modeOut') {
      const done = simOut(s1, paths[0], t); promotePose(s2, st.outT, t);
      if (t - st.outT > 1.3 && st.phase === 'modeOut' && !st.castReady) { st.castReady = true; }
      if (done) { st.phase = 'cast'; s1.group.visible = false; st.h2T = 0; st.castT = t; }
    } else if (st.phase === 'cast' || st.phase === 'castWait') {
      const P = { p: [0, 0, 0, paths[0].p[3]], rest: new THREE.Euler(paths[0].rest.x, paths[0].rest.y, paths[0].rest.z * 0.4), ph: paths[1].ph };
      restPose(s2, P, t);
      if (st.wiggle && t - st.wiggle < 0.4) { const w = Math.sin((t - st.wiggle) * 50) * (0.4 - (t - st.wiggle)) * 0.05; s2.group.rotation.z += w; s2.group.position.x += w * 0.2; }
      if (st.phase === 'castWait' && t - st.waitT > 0.9) { st.phase = 'castOut'; st.outT = t; st.gust = 1; launchScraps(t + 0.1, -1, 3); }
    } else if (st.phase === 'castOut') {
      const P = { p: [0, 0, 0, paths[0].p[3]], rest: new THREE.Euler(paths[0].rest.x, paths[0].rest.y, paths[0].rest.z * 0.4) };
      if (simOut(s2, P, t)) {
        st.phase = 'end'; st.endT = t;
        const names = st.picks.map((c, i) => `P${i + 1} ${ROSTER[c].tag}`).join('   ');
        endMsg.innerHTML = `${MODES.find(m => m.id === st.mode).name}<br>${names}<br><span style="color:#444">→ 比賽（之後接上）　R 重播</span>`;
        endMsg.style.opacity = 1; console.log('選單結果', { mode: st.mode, picks: st.picks.map(c => ROSTER[c].key) });
      }
    }
    // 紅筆記號（變了才重畫）
    st.h1T += dt; st.h2T += dt; if (st.conf1 >= 0) st.confT += dt;
    const k1 = `${st.phase}|${st.hover1}|${Math.min(1, st.h1T / 0.32).toFixed(2)}|${st.conf1}|${Math.min(1, st.confT / 0.3).toFixed(2)}`;
    if (k1 !== lastMark1 && (st.phase === 'mode' || st.phase === 'modeWait')) { lastMark1 = k1; drawMarks1(); }
    const k2 = `${st.phase}|${st.hover2}|${Math.min(1, st.h2T / 0.32).toFixed(2)}|${st.picks.join(',')}`;
    if (k2 !== lastMark2 && (st.phase === 'cast' || st.phase === 'castWait' || st.phase === 'modeOut')) { lastMark2 = k2; drawMarks2(); }

    // 筆壓下去：紙在筆尖那一點往後凹一下、整張微微晃（確定的手感）
    if (st.press != null && t - st.press < 0.6) {
      const k = t - st.press, w = Math.exp(-k * 9) * Math.sin(k * 30) * 0.5 + Math.exp(-k * 12) * 0.5;
      const sh = (st.phase === 'cast' || st.phase === 'castWait') ? s2 : s1, a = st.pressAt || { cx: PW / 2, cy: PH / 2 };
      sh.group.position.z -= 0.012 * w;
      sh.group.rotation.x += 0.03 * w * ((a.cy / PH) - 0.5); sh.group.rotation.y -= 0.03 * w * ((a.cx / PW) - 0.5);
    }
    if (!s1.sim) s1.deform(t); if (!s2.sim) s2.deform(t + 3.1); stepScraps(t);
    // 鏡頭：很輕的手持晃動
    if (orbit.enabled) orbit.update();
    else { camera.position.set(Math.sin(t * 0.37) * 0.006 + Math.sin(t * 1.13) * 0.002, Math.sin(t * 0.29 + 1) * 0.005, 0); camera.lookAt(0, Math.sin(t * 0.23) * 0.004, REST.z); }
    composer.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.__menu = { st, s1, s2, spot, camera, orbit, setOrbit, renderer, scene, seek: v => { clock = v; if (v < INEND + 0.05) st.phase = 'intro'; }, get t() { return clock; } };   // 除錯：跳到某個時間
}
