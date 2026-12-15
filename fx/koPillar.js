// 2026-12-14 出局特效（第八版：噴濺）
//   第七版先照大亂鬥出局截圖做到一樣（一整片平行筆刷帶＋整個畫面染色）→ 使用者：「夠像，改成噴濺」
//   （第七版留在 dev/_koPillar_v7_ref.js 對照）
//   第八版：同樣的顏色層次（白熱核心 → 粉白 → 珊瑚紅 → 擂台紅）和整個畫面染色，但不再是一整根帶子，
//     而是從死掉的那一點往擂台中間「錐形噴出」（使用者之前畫的草圖：一堆大小不一的圓＋短線）：
//     ・尖頭筆刷：頭尖、尾巴拖長，順著飛的方向；飛得快的時候長（動態模糊）、慢下來就縮短變小；少數很大、很多中小的
//     ・圓點：大小不一的圓，中間白、邊緣紅
//     ・紅色光點：跟原本出局身體散開的光點一樣（小、會閃爍、慢慢熄滅），夾在裡面
//     ・一開始很多大筆刷疊在出局點附近（一瞬間像一大團光），接著散開成一片噴濺；0.2 秒內陸續噴出
//     ・一下噴到位、慢下來、變小、淡掉（約 1.75 秒）；最後一次出局 ts＝0.5 一起放慢
//   鏡頭在出局那一刻停住（match/camera.js）。網址 ?kofx=dots 換回原本的身體散成紅點
import * as THREE from 'three';
import { S } from '../game/state.js';
import { glowAdd, glowRelease } from './glow.js';

// 2026-12-14 使用者：「出局噴濺我在測試，其他推上去」→ 線上版（<body data-build="public">）預設關＝照舊身體散成紅點；本機預設開
//   ?kofx=spray 強制開（線上也能看）、?kofx=dots 強制關
const KOFX_Q = new URLSearchParams(location.search).get('kofx');
export const PILLAR_ON = KOFX_Q !== 'dots';   // 2026-12-15 使用者「可以，推上線」→ 線上本機都預設開；?kofx=dots 看原本的紅點散開
export const PILLARS = [];
const quad = new THREE.PlaneGeometry(1, 1);
let scene, platform, camera, renderer;
export function bindKoPillar(o) {
  ({ scene, platform, camera, renderer } = o);
  try {   // 先編譯好著色器（不然第一次出局會頓一下）
    const tmp = new THREE.Scene(); tmp.add(new THREE.InstancedMesh(quad, splatMat(), 1), new THREE.Mesh(quad, washMat()), new THREE.Points(dotGeo(8), dotMat()));
    renderer && renderer.compile(tmp, camera);
  } catch (e) { console.warn('[koPillar] warm fail', e); }
}

// 2026-12-14 使用者：「噴濺太強烈了，可以範圍小一點」→ 飛的距離／長度 ×0.55、錐形 0.4→0.32、數量約 3/4、寬 ×0.8（?kospan=1 看原本的大小）
const SPAN_Q = +new URLSearchParams(location.search).get('kospan');
const SPAN = SPAN_Q > 0 ? SPAN_Q : 0.55, BIG = SPAN_Q >= 1;
const DUR = 1.75, DRAG = 3.6, CONE = BIG ? 0.4 : 0.32;   // 整段時間、阻力（越大越快停）、錐形半角（弧度）
const NS = BIG ? 70 : 52, ND = BIG ? 75 : 56, NP = BIG ? 2400 : 1700;   // 筆刷、墨滴（約一半跟在大筆刷後面成群）、光點數
const WS = BIG ? 1 : 0.8;                   // 筆刷、墨滴粗細
const GRAV = 0.3;                           // 墨滴往下掉的重力（×D）
const RED = new THREE.Color(0xd8261b);
const WASH = new URLSearchParams(location.search).get('kowash') === '1';   // 2026-12-14 使用者：「畫面不要變紅」→ 整個畫面染紅那層預設關（?kowash=1 對照）

// ---------------------------------------------------------------- 筆刷＋墨滴（一個 InstancedMesh）
//   aInfo：x＝種類（0 筆刷、1 墨滴）、y＝色調（0 白熱核心、1 珊瑚紅、2 擂台紅）、z＝濃度、w＝亂數
//   aAge：x＝壽命進度 0～1、y＝速度（1＝剛噴出、0＝停了）
// 2026-12-14 使用者：「噴濺效果不錯，再做得精緻一點，現在很明顯看得出來就是用程式碼做的」
//   原本每一筆都是同一個光滑對稱的數學形狀、完美的圓、整根一起淡掉 → 改成：
//   ・筆刷：邊緣毛邊、寬度一段粗一段細、中線微彎、裡面有順著方向的乾筆紋；消失時從尾巴開始斷成碎塊（不是整根淡掉）
//   ・墨滴：不規則的邊、順著飛的方向拉長成水滴形；邊緣一圈深紅
//   ・形狀每 1/12 秒換一次雜訊（手繪動畫的線條抖動），抖得很小
const NOISE = `float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
  float fbm(vec2 p){ return .55 * vn(p) + .3 * vn(p * 2.13 + 7.3) + .15 * vn(p * 4.37 + 3.1); }`;
const SW = 1.7;   // 筆刷的面比筆畫寬 1.7 倍（留空間給彎曲、毛邊）
const splatMat = () => new THREE.ShaderMaterial({
  uniforms: { uRed: { value: RED }, uBoil: { value: 0 } },
  vertexShader: `attribute vec4 aInfo; attribute vec2 aAge; varying vec2 vUv; varying vec4 vI; varying vec2 vAge;
    void main(){ vUv = uv; vI = aInfo; vAge = aAge; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`,
  fragmentShader: `varying vec2 vUv; varying vec4 vI; varying vec2 vAge; uniform vec3 uRed; uniform float uBoil;
  ${NOISE}
  void main(){
    if (vI.z < .003) discard;
    float s = vI.w * 37.1, bo = uBoil * 1.37, u = vAge.x, d, a, edge;
    if (vI.x < .5) {                                     // 筆刷：x 0＝尾巴、1＝頭
      float x = vUv.x;
      float yc = (vUv.y - .5) * ${SW.toFixed(2)} - (vn(vec2(x * 2.3 + s, s + bo * .21)) - .5) * .5 * (1.15 - x);   // 中線：往尾巴越彎
      float prof = pow(x, 1.3) * (1. - pow(x, 10.)) / .67;
      prof *= .62 + .7 * vn(vec2(x * 6.5 + s, s * 1.7 + bo * .13));                  // 寬度一段粗一段細
      d = abs(yc) * 2. / max(prof, .001);
      edge = .8 + .32 * (fbm(vec2(x * 22. + s, yc * 5. + bo * .29)) - .5) * 2.;       // 毛邊
      if (d > edge) discard;
      a = smoothstep(edge, edge * .55, d) * pow(x, .5);
      float streak = fbm(vec2(x * 1.8 + s, yc * 13. + s * 3.));                         // 乾筆紋：順著筆刷方向的紋路（邊緣比較明顯）
      a *= mix(1., .3 + .9 * streak, .25 + .5 * smoothstep(.25, .95, d));
      float er = fbm(vec2(x * 7. + s, yc * 4. + s * .5)) + x * .95;                   // 消失：從尾巴開始斷成碎塊
      float th = -.25 + 1.75 * pow(u, 1.6);
      a *= smoothstep(th, th + .14, er);
    } else {                                             // 墨滴：順著飛的方向拉長（面已經拉長），前圓後尖
      vec2 q = vUv - .5; q.x *= q.x < 0. ? .78 : 1.08;
      float ang = atan(q.y, q.x);
      d = length(q) * 2.;
      edge = 1. - .3 * vn(vec2(ang * 1.9 + s, s + bo * .17)) - .12 * vn(vec2(ang * 5.3 + s * 2., bo * .31));
      if (d > edge) discard;
      a = smoothstep(edge, edge * .72, d);
      a *= smoothstep(-.2 + 1.3 * pow(u, 1.8), -.05 + 1.3 * pow(u, 1.8), fbm(vUv * 5. + s) + .15);   // 消失：一塊一塊乾掉
      d /= edge;
    }
    vec3 hot = vec3(1., .97, .95), pink = vec3(1., .8, .78), coral = vec3(.98, .4, .32), deep = vec3(.33, .01, .02);
    float t = vI.y;
    vec3 c0 = t < .5 ? hot : (t < 1.5 ? coral : uRed), c1 = t < .5 ? coral : (t < 1.5 ? uRed : deep);
    vec3 col = mix(c0, c1, smoothstep(.3, .95, d));      // 每一筆自己也是中間亮、邊緣深
    if (t < .5) col = mix(col, pink, smoothstep(.12, .45, d) * (1. - smoothstep(.45, .9, d)));
    if (vI.x < .5) col = mix(col, t < .5 ? pink : deep, (1. - smoothstep(.15, .8, vUv.x)) * .45);   // 筆刷尾巴：白的轉粉、紅的轉深
    col = mix(col, deep, smoothstep(.82, 1., d) * .55);  // 邊緣一圈深紅（輪廓比較有手繪感）
    col *= .88 + .24 * vn(vUv * vec2(9., 3.) + s);        // 顏色本身也有一點深淺不均
    float al = a * vI.z * (t < .5 ? .8 : .9);            // 白的半透明一點：疊在一起才不會糊成一整片死白
    gl_FragColor = vec4(col * al, al * .92);
  }`,
  transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false });

// ---------------------------------------------------------------- 紅色光點（照 fx/koDissolve.js 原本出局的紅點）
const dotGeo = n => { const g = new THREE.BufferGeometry(); for (const k of ['position', 'aVel', 'aSeed']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), 3)); return g; };
const dotMat = () => new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uO: { value: new THREE.Vector3() }, uK: { value: DRAG }, uPx: { value: 1 }, uD: { value: 15 } },
  vertexShader: `attribute vec3 aVel; attribute vec3 aSeed; uniform float uT, uK, uPx, uD; uniform vec3 uO; varying float vA; varying vec3 vC;
    void main() {
      float s = aSeed.x, life = aSeed.z, t = uT - aSeed.y;
      if (t <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vA = 0.0; vC = vec3(0.0); return; }
      vec3 p = uO + aVel * (1.0 - exp(-uK * t)) / uK;
      p.y += t * t * 0.012 * uD;
      float u = clamp(t / life, 0.0, 1.0), twinkle = 0.55 + 0.45 * sin(uT * (9.0 + s * 18.0) + s * 60.0);
      vA = (1.0 - smoothstep(0.45, 1.0, u)) * mix(1.0, twinkle, smoothstep(0.0, 0.25, t));
      vC = mix(vec3(0.55, 0.02, 0.02), vec3(1.0, 0.16, 0.08), sqrt(s)) * (1.05 - 0.45 * u);
      if (s > 0.96) vC = vec3(1.0, 0.75, 0.68) * 1.5 * (1.0 - u);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      float sz = (0.0025 + 0.006 * pow(fract(s * 7.13), 2.5)) * uD * (1.0 - 0.35 * u);
      gl_PointSize = clamp(sz * uPx * 900.0 / -mv.z, 1.5, 12.0);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `varying float vA; varying vec3 vC;
    void main() { float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, r); a *= a; if (a * vA < 0.003) discard; gl_FragColor = vec4(vC * a * vA, 1.0); }`,
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });

// ---------------------------------------------------------------- 整個畫面染色（第七版照參考做的那層，留著）
const washMat = () => new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uA: { value: new THREE.Vector2() }, uDir: { value: new THREE.Vector2(1, 0) }, uBW: { value: 0.4 }, uAsp: { value: 1.6 }, uRed: { value: RED } },
  vertexShader: 'varying vec2 vP; void main(){ vP = position.xy * 2.; gl_Position = vec4(vP, 0., 1.); }',
  fragmentShader: `varying vec2 vP; uniform float uT, uBW, uAsp; uniform vec2 uA, uDir; uniform vec3 uRed;
  void main(){
    vec2 q = vec2(vP.x * uAsp, vP.y) - vec2(uA.x * uAsp, uA.y);
    float d = abs(q.x * uDir.y - q.y * uDir.x), along = dot(q, uDir);
    float k = (.18 + .6 * exp(-d * d / (uBW * uBW * 2.2))) * smoothstep(-.5, .15, along);
    float env = smoothstep(0., .06, uT) * (1. - smoothstep(1.1, ${DUR.toFixed(2)}, uT));
    vec3 c = mix(uRed, vec3(1., .55, .58), .35) * k * env;
    gl_FragColor = vec4(c * .42, k * env * .1);
  }`,
  transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  depthWrite: false, depthTest: false, toneMapped: false });

const _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _c = new THREE.Vector3(), _p = new THREE.Vector3(), _w = new THREE.Vector3();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
// 噴的方向：從出局點往擂台中心（真的 3D 方向）；跟鏡頭視線太接近（快要正對鏡頭）時，往「出局點 → 畫面中間」的畫面方向偏，直到在畫面上看得出長度
function sprayDir(e, out) {
  out.copy(e.target).sub(e.origin).normalize();
  camera.getWorldDirection(_f); _r.crossVectors(_f, camera.up).normalize(); _u.crossVectors(_r, _f).normalize();
  _p.copy(e.origin).project(camera);
  const k = _p.z > 1 ? -1 : 1; let sx = -_p.x * k * camera.aspect, sy = -_p.y * k; const l = Math.hypot(sx, sy);
  if (l < 0.15) { sx = 1; sy = 0.25; }
  _c.copy(_r).multiplyScalar(sx).addScaledVector(_u, sy).normalize();
  for (let i = 0; i <= 10; i++) {
    _w.copy(out).lerp(_c, i / 10).normalize();
    if (_w.clone().addScaledVector(_f, -_w.dot(_f)).length() >= 0.6) return out.copy(_w);
  }
  return out.copy(_c);
}
// 錐形裡挑一個方向（偏向中線：中間密、外圍疏）
function coneDir(d, spread, out) {
  const up = Math.abs(d.y) < 0.9 ? _w.set(0, 1, 0) : _w.set(1, 0, 0);
  const a1 = _a.crossVectors(d, up).normalize(), a2 = _b.crossVectors(d, a1).normalize();
  const th = spread * Math.pow(Math.random(), 0.8), ph = Math.random() * Math.PI * 2;
  return out.copy(d).multiplyScalar(Math.cos(th)).addScaledVector(a1, Math.sin(th) * Math.cos(ph)).addScaledVector(a2, Math.sin(th) * Math.sin(ph)).normalize();
}
// 從 game/combat.js 的 ko() 呼叫：f＝出局的人；slow＝最後一次出局（跟著慢動作放慢）
export function koPillar(f, slow = false) {
  if (!scene) return false;
  const origin = platform.localToWorld(new THREE.Vector3(f.x, f.y + 1.0, f.z));
  const target = platform.localToWorld(new THREE.Vector3(0, 1.4, 0));
  const splats = new THREE.InstancedMesh(quad, splatMat(), NS + ND); splats.frustumCulled = false; splats.renderOrder = 8;
  splats.geometry = quad.clone(); splats.geometry.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array((NS + ND) * 4), 4));
  splats.geometry.setAttribute('aAge', new THREE.InstancedBufferAttribute(new Float32Array((NS + ND) * 2), 2));
  const wash = new THREE.Mesh(quad, washMat()); wash.frustumCulled = false; wash.renderOrder = 6;
  const dots = new THREE.Points(dotGeo(NP), dotMat()); dots.frustumCulled = false; dots.renderOrder = 7;
  splats.visible = wash.visible = dots.visible = false;
  scene.add(dots, splats); if (WASH) scene.add(wash);
  PILLARS.push({ splats, wash, dots, origin, target, dir: new THREE.Vector3(), ang: null, parts: null, glow: false, ts: slow ? 0.5 : 1, t0: performance.now() / 1000 + Math.max(0, S.hitStop) });   // 定格（抖動）結束後才噴出來
  S.shake = Math.max(S.shake, 0.9);
  return true;
}
// 噴出那一刻：決定每一筆、每一點的方向、速度、大小、顏色
function build(e) {
  const D = e.D, P = [], v = new THREE.Vector3();
  for (let i = 0; i < NS + ND; i++) {
    const drop = i >= NS, r = Math.random();
    const big = !drop && r < 0.16, mid = !drop && !big && r < 0.5;
    const k = DRAG * (0.7 + 0.65 * Math.random());                                         // 每一顆減速快慢不一樣
    const lead = drop && i - NS < ND * 0.55 ? P[Math.floor(Math.random() * NS * 0.5)] : null;   // 一半的墨滴跟在某一筆後面（成群）
    let reach, dl;
    if (lead) {
      v.copy(lead.dir); coneDir(v, 0.07, v);
      reach = lead.reach * (0.55 + 0.4 * Math.random()); dl = lead.d + 0.01 + Math.random() * 0.06;
    } else {
      coneDir(e.dir, (big ? 0.6 : 1) * CONE * (Math.random() < 0.88 ? 1 : 1.5), v);
      reach = D * SPAN * (big ? 0.35 + Math.random() * 0.6 : 0.15 + Math.random() * 1.05);   // 最後停在離出局點多遠
      dl = big ? Math.random() * 0.02 : Math.pow(Math.random(), 1.5) * 0.2;               // 大筆刷一開始就噴、其他 0.2 秒內陸續
    }
    const tone = Math.random() < (big ? 0.6 : 0.38) ? 0 : (Math.random() < 0.7 ? 1 : 2);
    const lat = lead ? lead.lat.clone().multiplyScalar(reach / lead.reach) : coneDir(v, 1.4, new THREE.Vector3()).sub(v).normalize().multiplyScalar(reach * (0.06 + 0.14 * Math.random()));   // 路徑輕輕彎一下（停下來就不再彎）；跟著筆刷的墨滴照同一條彎
    P.push({ drop, lat, dir: v.clone(), reach, k, v: v.clone().multiplyScalar(reach * k), d: dl, life: (big ? 1.1 : 0.7) + Math.random() * 0.6, tone, seed: Math.random(),
      len: D * SPAN * (big ? 0.4 + Math.random() * 0.25 : mid ? 0.2 + Math.random() * 0.12 : 0.08 + Math.random() * 0.08),   // 細長：長是寬的 12～20 倍
      w: D * WS * (big ? 0.025 + Math.random() * 0.015 : mid ? 0.011 + Math.random() * 0.007 : 0.004 + Math.random() * 0.004),
      rad: D * WS * (lead ? 0.002 + 0.005 * Math.pow(Math.random(), 2) : 0.003 + 0.011 * Math.pow(Math.random(), 3)) });   // 墨滴大多小、少數大；跟著筆刷的更小
  }
  // 光點
  const g = e.dots.geometry, vel = g.attributes.aVel.array, sd = g.attributes.aSeed.array;
  for (let i = 0; i < NP; i++) {
    coneDir(e.dir, CONE * (Math.random() < 0.88 ? 1 : 1.5), v);
    const d = Math.pow(Math.random(), 1.6) * 0.25, sp = D * SPAN * DRAG * (0.15 + 1.2 * Math.random()) * (1 - d * 1.6);
    vel[i * 3] = v.x * sp; vel[i * 3 + 1] = v.y * sp; vel[i * 3 + 2] = v.z * sp;
    sd[i * 3] = Math.random(); sd[i * 3 + 1] = d; sd[i * 3 + 2] = 0.8 + Math.random() * 0.9;
  }
  g.attributes.aVel.needsUpdate = g.attributes.aSeed.needsUpdate = true;
  const DU = e.dots.material.uniforms; DU.uO.value.copy(e.origin); DU.uD.value = D; DU.uPx.value = renderer ? renderer.getPixelRatio() : 1;
  return P;
}
export function stepKoPillar() {
  if (!PILLARS.length) return;
  const now = performance.now() / 1000;
  for (let i = PILLARS.length - 1; i >= 0; i--) {
    const e = PILLARS[i];
    if (window.__koFreeze != null) e.t0 = now - window.__koFreeze / e.ts;   // 截圖用：把時間定住
    const t = Math.max(0, (now - e.t0) * e.ts), live = now >= e.t0;
    e.splats.visible = e.wash.visible = e.dots.visible = live;
    if (!live) continue;
    if (e.ang == null) {   // 方向、大小在噴出那一刻決定（鏡頭這時已經停住）
      sprayDir(e, e.dir); e.ang = 1;
      e.D = Math.max(6, camera.position.distanceTo(platform.localToWorld(_p.set(0, 1, 0))));
      e.parts = build(e);
      if (!e.glow) { glowAdd(); e.glow = true; }
    }
    e.dots.material.uniforms.uT.value = t;
    // 筆刷、圓點：位置用公式直接算（定住時間、慢動作都準）
    const info = e.splats.geometry.attributes.aInfo.array, age = e.splats.geometry.attributes.aAge.array;
    e.splats.material.uniforms.uBoil.value = Math.floor(t * 12);   // 形狀每 1/12 秒抖一次（手繪動畫的線條抖動）
    for (let k = 0; k < e.parts.length; k++) {
      const o = e.parts[k], te = t - o.d;
      if (te <= 0) { info[k * 4 + 2] = 0; _m.makeScale(0, 0, 0); e.splats.setMatrixAt(k, _m); continue; }
      const ex = Math.exp(-o.k * te), sp0 = o.v.length(), travel = sp0 * (1 - ex) / o.k;
      _p.copy(e.origin).addScaledVector(o.v, (1 - ex) / o.k).addScaledVector(o.lat, (1 - ex) * (1 - ex));   // 側向偏移：一開始 0、飛到底時最大
      const u = Math.min(1, te / o.life), al = (1 - THREE.MathUtils.smoothstep(u, 0.6, 1)) * Math.min(1, te / 0.03);
      info[k * 4] = o.drop ? 1 : 0; info[k * 4 + 1] = o.tone; info[k * 4 + 2] = al; info[k * 4 + 3] = o.seed;
      age[k * 2] = u; age[k * 2 + 1] = ex;
      _w.copy(camera.position).sub(_p);
      if (o.drop) {   // 墨滴：受重力往下掉一點、順著當下飛的方向拉長（快的時候長、停下來變圓）
        _p.y -= 0.5 * GRAV * e.D * te * te;
        _x.copy(o.v).addScaledVector(o.lat, 2 * o.k * (1 - ex)).multiplyScalar(ex); _x.y -= GRAV * e.D * te;
        const spd = _x.length(); _x.normalize();
        const s = o.rad * 2 * (1 - 0.25 * u), st = 1 + Math.min(2.2, spd / (e.D * 1.2));
        _y.crossVectors(_x, _w).normalize(); _z.crossVectors(_x, _y).normalize();
        _m.makeBasis(_x, _y, _z); _m.scale(_a.set(s * st, s, 1)); _m.setPosition(_p);
      } else {        // 筆刷：順著飛的方向；快的時候長、慢下來縮短（但不會比已經飛的距離長太多）
        const len = Math.min(o.len * (0.6 + 0.4 * ex), travel + o.len * 0.2), w = o.w * (1 - 0.4 * u) * (0.55 + 0.45 * ex);   // 慢下來：稍微縮短、變細（不會變短胖）
        _x.copy(o.v).addScaledVector(o.lat, 2 * o.k * (1 - ex)).normalize();   // 順著當下飛的方向（路徑彎，筆刷跟著轉）
        _y.crossVectors(_x, _w).normalize(); _z.crossVectors(_x, _y).normalize();
        _m.makeBasis(_x, _y, _z); _m.scale(_a.set(len, w * SW, 1)); _m.setPosition(_p.addScaledVector(_x, -len / 2));
      }
      e.splats.setMatrixAt(k, _m);
    }
    e.splats.instanceMatrix.needsUpdate = true; e.splats.geometry.attributes.aInfo.needsUpdate = true; e.splats.geometry.attributes.aAge.needsUpdate = true;
    // 染色：出局點、方向換成畫面座標
    const WU = e.wash.material.uniforms, W = 0.3 * e.D;
    _a.copy(e.origin).project(camera); _b.copy(e.origin).addScaledVector(e.dir, W * 2).project(camera);
    _w.copy(camera.position).sub(e.origin); _y.crossVectors(e.dir, _w).normalize();
    _c.copy(e.origin).addScaledVector(e.dir, W * 2).addScaledVector(_y, W * 0.5).project(camera);
    const asp = camera.aspect, dx = (_b.x - _a.x) * asp, dy = _b.y - _a.y, dl = Math.hypot(dx, dy) || 1;
    WU.uT.value = t; WU.uAsp.value = asp; WU.uA.value.set(_a.x, _a.y); WU.uDir.value.set(dx / dl, dy / dl);
    WU.uBW.value = Math.max(0.15, Math.hypot((_c.x - _b.x) * asp, _c.y - _b.y));
    if (t > DUR && window.__koFreeze == null) { drop(e); PILLARS.splice(i, 1); }
  }
}
function drop(e) {
  scene.remove(e.splats, e.wash, e.dots);
  e.splats.material.dispose(); e.splats.geometry.dispose(); e.wash.material.dispose(); e.dots.material.dispose(); e.dots.geometry.dispose();
  if (e.glow) glowRelease(); e.glow = false;
}
export function clearKoPillars() { for (const e of PILLARS) drop(e); PILLARS.length = 0; }
