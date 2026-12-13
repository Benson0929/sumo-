// 月牙殘影（2026-12-06 使用者：參考圖的刀光 → 「混合：月牙形的殘影，用參考圖的粉紅色」；不要花瓣）
//   出招打出去的瞬間，手腳掃過的路徑留下一道月牙：中間是半透明、一絲一絲的殘影（像慢快門拍到的動作），
//   最外圈一條很亮的邊（亮到被泛光抓到，有一點發光）；頭往前掃、尾巴慢慢淡掉
//   形狀跟著招式：半徑＝招式的距離（reach）、掃過的角度＝招式的判定角度（arc）；輕拳橫掃、重擊斜劈、空中招整圈、上升技往上、下墜往下
//   使用者 2026-12-06：這個特效不受美術規範限制
import { stripeFire } from '../fighters/fighter5/stripes.js';
import * as THREE from 'three';
import { P } from '../game/params.js';
import { glowAdd, glowRelease } from './glow.js';
import { loadSlashVfx, SlashVfx, SLASH_MOVES, SLASH_BUILD, ringCenterDeg } from './slashvfx.js';

let platform, FX_GLOW = 4.6;
// 測試中：移植自 Unity 的刀光（fx/slashvfx.js）。網址加 ?slash=blur（透明空間模糊）／light／smoke 就換成新的，不加維持舊的月牙
// 2026-12-07：預設用「光」版（鬥士一定案的樣子）；?slash=off 回到舊月牙
const VFX = (q => q === 'off' ? null : (q || 'light'))(new URLSearchParams(location.search).get('slash'));
let vfxAssets = null;
const _sd = new THREE.Vector3();
// 影子投影方向（擂台座標）：跟擂台頂燈一樣直直往下 → 刀光正下方的地板變暗（像角色腳下的影子）
//   試過沿鏡頭視線投影：影子剛好藏在刀光背後，幾乎看不到
function shadowDir() { return _sd.set(0, -1, 0); }
let vfxReady = null;                                               // 刀光素材載入中的 promise（預熱等同一個，不重複下載）
export function bindSlash(o) {
  ({ platform } = o); FX_GLOW = o.FX_GLOW ?? FX_GLOW;
  if (VFX) vfxReady = loadSlashVfx().then(a => (vfxAssets = a));
}
// 2026-12-12（Bruno PR #1）預熱（shared/warmup.js）：每種刀光外觀各做一份，載入時畫一次 → 第一刀不用臨時編譯著色器、上傳貼圖
//   外觀照 SLASH_BUILD 自動列出（鬥士一、二、三都包含，之後新增的鬥士也會自動算進去）
export async function slashWarmExtras() {
  if (!VFX) return [];
  vfxAssets = await (vfxReady ?? loadSlashVfx());
  const looks = [{}, ...Object.values(SLASH_BUILD).filter(b => b.opt && VFX === 'light').map(b => b.opt)];
  return looks.flatMap(o => { const fx = new SlashVfx(vfxAssets, { preset: VFX, seed: 1, ring: true, arc: 170, thick: 1, ...o }); return [fx.group, fx.shadowGroup].filter(Boolean); });
}

// 共用的格子：u 沿著弧（0 起點 → 1 終點）、v 橫跨寬度（0 內緣 → 1 外緣）；真正的形狀在著色器裡算
const SEG = 72;
const geo = (() => {
  const g = new THREE.BufferGeometry(), uv = [], idx = [];
  for (let i = 0; i <= SEG; i++) for (let j = 0; j <= 1; j++) uv.push(i / SEG, j);
  for (let i = 0; i < SEG; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((SEG + 1) * 2 * 3), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
})();

const VS = `uniform float uR, uW, uA0, uA1; varying vec2 vUv;
  void main(){
    vUv = uv;
    float a = mix(uA0, uA1, uv.x);
    float w = uW * pow(sin(3.14159 * uv.x), 0.7);                 // 月牙：中間最寬、兩頭尖
    float r = uR - w * (1.0 - uv.y);
    vec3 p = vec3(sin(a) * r, 0.0, cos(a) * r);                    // 弧在自己的水平面上，角度 0 = 正前方
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;
const FS = `uniform float uHead, uLife, uK, uGlow, uSeed; uniform vec3 uC; varying vec2 vUv;
  float h(float x){ return fract(sin(x * 91.7 + uSeed) * 43758.5); }
  void main(){
    float u = vUv.x, v = vUv.y;
    if (u > uHead) discard;
    float behind = uHead - u;
    float trail = exp(-behind * 2.6);                              // 越靠近頭越亮，尾巴淡掉
    // 一絲一絲的殘影：橫跨寬度的細條紋（每條亮度不同），沿著弧方向微微斷續
    float k = v * 26.0, id = floor(k), f = fract(k);
    float fil = (0.35 + 0.65 * h(id)) * smoothstep(0.0, 0.25, f) * smoothstep(1.0, 0.55, f);
    fil *= 0.75 + 0.25 * sin(u * 40.0 + h(id) * 6.28);
    float body = fil * smoothstep(0.0, 0.55, v) * 2.2;            // 內緣柔、往外變實
    float edge = smoothstep(0.86, 0.97, v) * smoothstep(1.0, 0.975, v);   // 最外圈的亮邊
    float tip = smoothstep(0.0, 0.05, u) * (uHead >= 1.0 ? 1.0 : smoothstep(0.0, 0.03, behind));   // 起點和正在掃的頭都是柔的
    float hot = exp(-behind * 9.0);                                // 正在掃的頭最熱：偏白、亮到泛光
    vec3 col = mix(uC, vec3(1.0), 0.3 * v) * body * (1.0 + hot * uGlow * 0.35) + mix(uC, vec3(1.0), 0.65) * edge * uGlow;  // 亮邊偏白（最熱的地方）、超過 1 → 泛光
    gl_FragColor = vec4(col * trail * tip * uLife * uK, 1.0);
  }`;

// 每招的樣子：tilt＝弧的平面往側邊立起多少（0 水平、90° 直立）；a0→a1 從哪掃到哪（0 = 正前方，正值 = 角色的左側）
const DEG = Math.PI / 180;
const SHAPE = {
  jab1:  { tilt: 38, from: -95, to: 15, h: 1.1 },
  jab2:  { tilt: -38, from: 95, to: -15, h: 1.1 },
  jab3:  { tilt: 50, from: -120, to: 30, h: 1.1, big: 1.15 },
  dash:  { tilt: 8, from: -110, to: 40, h: 1.2, big: 1.1 },
  strong:{ tilt: 62, from: -110, to: 45, h: 1.3, big: 1.35 },
  air:   { tilt: 90, from: -170, to: 170, h: 1.0, big: 1.1 },
  slam:  { tilt: 90, from: 160, to: -10, h: 0.9, big: 1.2 },
  upSpec:{ tilt: 90, from: -40, to: 150, h: 0.9, big: 1.1 },
  getupAtk: { tilt: 10, from: -120, to: 40, h: 1.1 },
  clashA:{ tilt: -38, from: 95, to: -15, h: 1.1 },
  clashB:{ tilt: 38, from: -95, to: 15, h: 1.1 },
  clashFin:{ tilt: 38, from: -95, to: 15, h: 1.1, big: 1.3 },
  kickA: { tilt: -72, from: 100, to: -10, h: 1.15 },              // 鬥士二踢的 12 連擊：左腳、右腳、最後一腳（立起來的弧）
  kickB: { tilt: 72, from: -100, to: 10, h: 1.25 },
  kickFin:{ tilt: 75, from: -115, to: 25, h: 1.2, big: 1.35 },
};

const live = [], pool = [];
const _e = new THREE.Euler();

function make() {
  const mat = new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uR: { value: 1 }, uW: { value: 0.3 }, uA0: { value: 0 }, uA1: { value: 1 }, uHead: { value: 0 }, uLife: { value: 1 }, uK: { value: 1 }, uGlow: { value: 1 }, uSeed: { value: 0 }, uC: { value: new THREE.Color() } },
  });
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 9;
  return m;
}

// ── 新刀光（測試）──
//   Unity 的月牙模型是水平的一圈（外半徑 1.45）；看得到的那段從角度 -190° 掃到 -22°（0 = 正前方 +z，正值往 +x），中心約 -106°
//   對到舊的 SHAPE：轉到同一個中心；掃的方向相反就左右鏡像；再照舊的方式立起來（tilt）、轉到面向（yaw）
const VFX_R = 1.45;
const vlive = [];
const _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _q = new THREE.Quaternion();
function vfxPlace(p) {
  const { fx, f, s, dir, off, sc, st, tilt, h, fwd } = p;
  _e.set(0, f.yaw, -tilt * DEG, 'YXZ');
  // fwd：圓心往角色前方推（出拳的小刀光如果圓心在身體中間，會整個被魁武的身體擋住）
  _m.compose(_v.set(f.x + Math.sin(f.yaw) * fwd, f.y + h, f.z + Math.cos(f.yaw) * fwd), _q.setFromEuler(_e), _one);
  _r.makeScale(st[1], 1, st[0]); _m.multiply(_r);                  // 突進：前後拉長、左右壓扁（角色自己的前後）
  _r.makeRotationY(off); _m.multiply(_r);
  _r.makeScale(sc * dir, sc, sc); _m.multiply(_r);
  fx.group.matrix.copy(_m); fx.group.matrixWorldNeedsUpdate = true;
}
const _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
function vfxSpawn(f, id, s, def, charge) {
  // 大小／弧長／粗細照每招的表（SLASH_MOVES），再乘角色體型（SLASH_BUILD：鬥士一比較胖）；蓄力越久越大
  const mv = SLASH_MOVES[id] ?? { size: 1, arc: 170, thick: 1 }, b = (f.slashBuild && SLASH_BUILD[f.slashBuild]) || (f.heavy && SLASH_BUILD.heavy) || {};
  const arc = Math.round(mv.arc * (mv.keepArc ? 1 : (b.arc ?? 1))), thick = mv.thick * (b.thick ?? 1) * ((b.moves && b.moves[id] && b.moves[id].thick) ?? 1);   // b.moves：這個角色個別招式再調（例如鬥士二的跳＋L 細一半）
  const reach = (def.reach || 1.3) * mv.size * (b.size ?? 1) * (1 + charge * 0.35);
  const sweep = s.to - s.from, dir = sweep >= 0 ? 1 : -1;
  const c = (s.from + s.to) / 2 * DEG, C0 = ringCenterDeg(arc) * DEG;
  const o = { preset: VFX, seed: (Math.random() * 1e6) | 0, ring: true, arc, thick };
  if (b.opt && VFX === 'light') Object.assign(o, b.opt);
  const fx = new SlashVfx(vfxAssets, o);
  // 光版用預設的紅色（使用者選的紅色半透明）；之後每個角色換色再接 P.slashCol
  fx.group.traverse(o => { o.frustumCulled = false; o.renderOrder = 9; });
  platform.add(fx.group); if (fx.shadowGroup) { fx.shadowGroup.traverse(o => { o.frustumCulled = false; o.renderOrder = 8; }); platform.add(fx.shadowGroup); }
  if (VFX !== 'blur') glowAdd();                                     // 走後製那條路（泛光＋正確的顏色轉換）；模糊版自己會開
  const p = { fx, f, s, t: 0, dir, off: c - C0 * dir, sc: reach / VFX_R, st: mv.stretch ?? [1, 1], tilt: mv.tilt ?? s.tilt, h: (mv.h ?? s.h) * (f.size ?? 1), fwd: (mv.fwd ?? 0) * (f.size ?? 1), follow: Math.max(0.05, Math.min(0.14, def.active || 0.08)) };
  vfxPlace(p); p.fx.syncShadow(0.02, shadowDir()); vlive.push(p);
}
// 給畫面用：還活著的新刀光（空間模糊版要先拍一張「不含刀光」的畫面副本）
export function slashCopyList() { return VFX === 'blur' ? vlive : null; }
export const slashVfxLive = vlive;                              // 除錯用

// 出招的瞬間呼叫：f 出招的人、id 招式、charge 0～1 蓄力
export function slashFx(f, id, def, charge = 0) {
  stripeFire(f, charge);                                           // 角色五：藍紋跟著出手亮（fighters/fighter5/stripes.js；跟刀光開關無關）
  const K = P.slash ?? 1; if (K <= 0.001) return;
  if (VFX) { const s = SHAPE[id]; if (vfxAssets && s && def) vfxSpawn(f, id, s, def, charge); return; }
  if (f.heavy) return;                                             // 鬥士一不用舊月牙（2026-12-07 舊的抹痕 fx/smudge.js 已拿掉，改試新刀光 ?slash=）
  const s = SHAPE[id]; if (!s || !def) return;
  const m = pool.pop() || make(), U = m.material.uniforms;
  const big = (s.big || 1) * (1 + charge * 0.35), reach = (def.reach || 1.3) * big;
  U.uR.value = reach; U.uW.value = reach * (0.32 + charge * 0.1);
  const span = Math.max(Math.abs(s.to - s.from), (def.arc || 1) / DEG * 0.9) * Math.sign(s.to - s.from);   // 判定角度大的招式掃得比較開
  U.uA0.value = s.from * DEG; U.uA1.value = (s.from + span) * DEG;
  U.uC.value.set(P.slashCol || '#ff7ab4'); U.uK.value = K * (0.8 + charge * 0.5);
  U.uGlow.value = FX_GLOW * 0.6; U.uSeed.value = Math.random() * 100;
  U.uHead.value = 0; U.uLife.value = 1;
  platform.add(m); glowAdd();
  live.push({ m, f, s, t: 0, sweep: Math.max(0.05, Math.min(0.14, def.active || 0.08)), fade: 0.22 + charge * 0.1 });
  place(live[live.length - 1]);
}

function place(p) {
  const { m, f, s } = p;
  m.position.set(f.x, f.y + s.h, f.z);
  _e.set(0, f.yaw, -s.tilt * DEG, 'YXZ');                         // 先轉到面向，再把弧的平面繞「前方」立起來
  m.rotation.copy(_e);
}

export function stepSlash(dt) {
  for (let i = vlive.length - 1; i >= 0; i--) {
    const p = vlive[i]; p.t += dt;
    if (p.t < p.follow) vfxPlace(p);
    p.fx.syncShadow(0.02, shadowDir());                             // 地板影子：沿視線投到擂台面（角色站地上時 y = 0）
    if (!p.fx.update(p.t, performance.now() / 1000)) { platform.remove(p.fx.group); if (p.fx.shadowGroup) platform.remove(p.fx.shadowGroup); p.fx.dispose(); vlive.splice(i, 1); if (VFX !== 'blur') glowRelease(); }
  }
  for (let i = live.length - 1; i >= 0; i--) {
    const p = live[i], U = p.m.material.uniforms;
    p.t += dt;
    if (p.t < p.sweep) place(p);                                     // 掃的時候跟著人走；掃完就留在原地淡掉（像殘影）
    U.uHead.value = Math.min(1, p.t / p.sweep);
    const ft = p.t - p.sweep;
    U.uLife.value = ft <= 0 ? 1 : Math.max(0, 1 - ft / p.fade);
    if (ft > p.fade) { platform.remove(p.m); pool.push(p.m); live.splice(i, 1); glowRelease(); }
  }
}
