// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 特效：小粒子（煙、火花、衝擊圈），用完回收再用
import * as THREE from 'three';
import { glowAdd, glowRelease } from "./glow.js";
import { sweatBurst } from "./sweat.js";
import { splash } from "./splash.js";
// 從 sumo.html 傳進來的東西（bindParticles(...) 一次設定）
let FX_GLOW, camera, platform, sz;
export function bindParticles(o) { ({ FX_GLOW, camera, platform, sz } = o); }

// =====================================================================
// 特效（小粒子）
// =====================================================================
const fxGeo = new THREE.SphereGeometry(1, 8, 6);
export const fx = [];
const _fxZ = new THREE.Vector3(0, 0, 1), _fxV = new THREE.Vector3();
const ringGeo = new THREE.RingGeometry(0.82, 1, 40), ringThin = new THREE.RingGeometry(0.955, 1, 64), ringPool = [];   // 細的那個：擊飛時套在飛行路線上的空氣衝擊圈（2026-12-14）
const fxPool = [], softPool = [];           // 用完的粒子回收再用，不每次都新建材質（避免偶發卡頓）
// 柔邊的霧（2026-12-06 打擊特效重做）：一般的 puff 改成邊緣柔和的一團，不再是實心圓球（看起來像圓盤）
const SOFT = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
// 2026-12-14 使用者：人飛出去的煙要清楚（參考圖：一整條厚實的白煙）→ 一團一團有形狀的雲（邊緣是好幾個圓疊出來的起伏、上亮下暗的光影），
//   取代原本邊緣全糊掉的柔霧。做三種形狀輪流用，看起來才不會一樣
const CLOUDS = [0, 1, 2].map(v => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  let sd = 7 + v * 13; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;   // 固定的亂數：每次載入形狀都一樣
  g.filter = 'blur(2.5px)'; g.fillStyle = '#fff';
  for (let i = 0; i < 10; i++) { const a = rnd() * 6.283, r = rnd() * 24, rad = 17 + rnd() * 15; g.beginPath(); g.arc(64 + Math.cos(a) * r, 66 + Math.sin(a) * r * 0.75, rad, 0, 6.283); g.fill(); }
  g.filter = 'none'; g.globalCompositeOperation = 'source-atop';
  const gr = g.createLinearGradient(0, 24, 0, 108); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.55, '#e6e2de'); gr.addColorStop(1, '#8f8983'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
});
// 2026-12-14 第二版（使用者：特效廉價，要做到參考的水準）：參考的煙是「順著飛的方向拉長、連成一條會流動的氣流」，
//   亮面白、暗面帶粉紅，邊緣是一團一團的起伏 → 拉長的雲（寬是高的兩倍），亮面在上、往下漸漸變粉紅再變玫瑰色；
//   每一團都沿著它在畫面上飛的方向拉長（cloudPuff 的 o.dir）
const CLOUDS_LONG = [0, 1, 2].map(v => {
  const W = 256, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  let sd = 31 + v * 17; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  g.filter = 'blur(3px)'; g.fillStyle = '#fff';
  for (let i = 0; i < 16; i++) {   // 一串大小不一的圓沿著橫的方向排：中間粗、兩頭細（頭比較圓、尾巴比較尖）
    const u = rnd(), x = 30 + u * 196, thick = Math.sin(Math.PI * Math.pow(u, 0.8)), rad = (12 + rnd() * 16) * (0.45 + 0.55 * thick);
    g.beginPath(); g.arc(x, 66 + (rnd() - 0.5) * 22 * thick, rad, 0, 6.283); g.fill();
  }
  g.filter = 'none'; g.globalCompositeOperation = 'source-atop';
  const gr = g.createLinearGradient(0, 22, 0, 110);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.36, '#fff0ee'); gr.addColorStop(0.62, '#eeb8bd'); gr.addColorStop(1, '#bb7882');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // 亮面再加幾團柔和的高光（一團一團的立體感）
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 7; i++) { const x = 40 + rnd() * 176, y = 46 + rnd() * 18, r = 10 + rnd() * 14, hg = g.createRadialGradient(x, y, 0, x, y, r);
    hg.addColorStop(0, 'rgba(255,255,255,.9)'); hg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = hg; g.fillRect(x - r, y - r, r * 2, r * 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
});
const cloudPool = [];
let cloudN = 0;
const _cp0 = new THREE.Vector3(), _cp1 = new THREE.Vector3();
export function puff(x, y, z, o = {}) {
  if (o.cloud) return cloudPuff(x, y, z, o);
  const soft = !o.stretch && !o.solid;
  const m = soft ? (softPool.pop() || new THREE.Sprite(new THREE.SpriteMaterial({ map: SOFT, transparent: true, depthWrite: false })))
                 : (fxPool.pop() || new THREE.Mesh(fxGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })));
  m.material.color.setHex(o.color ?? 0xffffff); m.material.opacity = o.opacity ?? 0.9;
  if (o.add) m.material.color.multiplyScalar(FX_GLOW);                 // 發光特效：亮度超過 1，泛光才抓得到
  m.material.blending = o.add ? THREE.AdditiveBlending : THREE.NormalBlending;
  m.position.set(x, y, z); m.quaternion.identity();
  m.scale.setScalar((o.size ?? 0.15) * (soft ? 2.2 : 1));              // 柔邊的一團外圈是透明的 → 放大一點，看起來跟原本一樣大
  if (o.stretch) {                         // 拉長：順著飛行方向（像相機快門拍到的動態模糊）
    const l = Math.hypot(o.vx, o.vy, o.vz) || 1;
    m.quaternion.setFromUnitVectors(_fxZ, _fxV.set(o.vx / l, o.vy / l, o.vz / l));
    m.scale.z *= o.stretch;
  }
  platform.add(m);
  if (o.add) glowAdd();
  fx.push({ m, glow: !!o.add, pool: soft ? softPool : fxPool, drag: o.drag ?? 0, g: o.g ?? 0, life: o.life ?? 0.25, max: o.life ?? 0.25, grow: o.grow ?? 2, vx: o.vx ?? 0, vy: o.vy ?? 0, vz: o.vz ?? 0, op: o.opacity ?? 0.9 });
  if (o.pre) { const p = fx[fx.length - 1]; m.position.x += p.vx * o.pre; m.position.y += p.vy * o.pre; m.position.z += p.vz * o.pre; }   // 一出現就已經散開一點（停格時看得到水珠凍在空中）
}
// 有形狀的雲（擊飛軌跡用）：o.hold＝前面多少比例的時間維持濃度，之後才淡掉（不像柔霧一出現就開始變淡）
function cloudPuff(x, y, z, o) {
  const m = cloudPool.pop() || new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
  m.material.color.setHex(o.color ?? 0xffffff); m.material.opacity = o.opacity ?? 0.8; m.material.blending = THREE.NormalBlending;
  m.position.set(x, y, z); m.scale.setScalar((o.size ?? 0.4) * 1.7);
  if (o.dir) {   // 拉長的雲：算出飛的方向在畫面上的角度（亮面保持在上面：角度限制在 ±90° 內）
    m.material.map = CLOUDS_LONG[cloudN++ % 3];
    platform.localToWorld(_cp0.set(x, y, z)).project(camera); platform.localToWorld(_cp1.set(x + o.dir[0], y + o.dir[1], z + o.dir[2])).project(camera);
    let a = Math.atan2(_cp1.y - _cp0.y, (_cp1.x - _cp0.x) * camera.aspect);
    if (a > Math.PI / 2) a -= Math.PI; else if (a <= -Math.PI / 2) a += Math.PI;
    m.material.rotation = a + (Math.random() - 0.5) * 0.12;
    m.scale.x *= o.long ?? 2;
  } else { m.material.map = CLOUDS[cloudN++ % 3]; m.material.rotation = (Math.random() - 0.5) * 0.5; }
  platform.add(m);
  fx.push({ m, glow: false, pool: cloudPool, drag: o.drag ?? 0, g: 0, life: o.life ?? 1, max: o.life ?? 1, grow: o.grow ?? 1, vx: o.vx ?? 0, vy: o.vy ?? 0, vz: o.vz ?? 0, op: o.opacity ?? 0.8, hold: o.hold ?? 0 });
}
// 過曝：接觸點一盞很短的白光（打中的那一下亮一瞬間，像相機閃光）；一開始就放在場景裡、亮度 0（之後不用重新編譯材質）
let flash = null, flashK = 0, flashBase = 0;
function ensureFlash() { if (!flash) { flash = new THREE.PointLight(0xfff6ea, 0, 4.5, 2); platform.add(flash); } }
export function initImpactLight() { ensureFlash(); }
// 12 連擊最後一擊（fx/finisher.js）借用這盞燈當打擊點的暖光：不另外加燈，才不會讓整個場景重新編譯材質（2026-12-10 卡頓原因）
let borrowed = false;
export function borrowFlash(x, y, z, intensity, color = 0xffe6dc) {
  ensureFlash();
  if (intensity == null) { borrowed = false; flash.intensity = 0; flashK = 0; flash.color.setHex(0xfff6ea); flash.distance = 4.5; flash.decay = 2; return; }
  borrowed = true; flash.position.set(x, y, z); flash.intensity = intensity; flash.color.setHex(color); flash.distance = 4.5; flash.decay = 1.6;
}
// 汗水／水氣噴濺：小水珠（不發光，被頂光照亮的顏色）＋一團很淡的水氣
export function spark(x, y, z, power, color = 0xdfe6ea) {
  const a = Math.random() * Math.PI * 2;
  sweatBurst(x, y, z, Math.cos(a), Math.sin(a), Math.min(1, power / 16));   // 立體水珠（fx/sweat.js）
  puff(x, y, z, { color: 0xcfd6da, size: 0.16 + power * 0.01, life: 0.4, grow: 2.2, opacity: 0.18 });
}
// 衝擊環：面向鏡頭、快速擴散的一圈光
export function ring(x, y, z, o = {}) {
  const m = ringPool.pop() || new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  m.material.color.setHex(o.color ?? 0xffffff); m.material.opacity = o.opacity ?? 0.8;
  m.material.color.multiplyScalar(FX_GLOW);
  m.geometry = o.normal ? ringThin : ringGeo;
  m.position.set(x, y, z);
  if (o.normal) { const l = Math.hypot(...o.normal) || 1; m.quaternion.setFromUnitVectors(_fxZ, _fxV.set(o.normal[0] / l, o.normal[1] / l, o.normal[2] / l)); }   // 圈面垂直於這個方向（2026-12-14 擊飛的空氣衝擊圈）
  else m.quaternion.copy(camera.quaternion);
  m.scale.setScalar(o.size ?? 0.2);
  platform.add(m);
  glowAdd();
  fx.push({ m, glow: true, pool: ringPool, drag: 0, life: o.life ?? 0.2, max: o.life ?? 0.2, grow: o.grow ?? 12, vx: 0, vy: 0, vz: 0, op: o.opacity ?? 0.8 });
}
// 命中特效（2026-12-06 重做：借大亂鬥的節奏、用寫實的素材）：
//   不再畫發光的圓盤、光環、光條。改成：過曝一瞬間（接觸點白光）＋汗水水珠順著擊飛方向噴出＋一團水氣；力道越大越多
//   打擊感主要靠停格、被打的人抖動、肌肉衝擊波（fx/ripple.js）、擊飛軌跡
export function impactFx(x, y, z, dirx, dirz, kb, color) {
  const k = Math.min(1, kb / 14);                                  // 0 = 輕拳，1 = 很重的一擊
  ensureFlash(); flash.position.set(x, y, z); flashK = 1; flashBase = 6 + k * 18; flash.intensity = flashBase;
  sweatBurst(x, y, z, dirx, dirz, k);                                // 汗水：立體水珠＋落地濕點（fx/sweat.js）
  if (k > 0.2) splash(x, y, z, dirx, dirz, k);                       // 中重擊：再加一段 Blender 算的真實水花（fx/splash.js）
  // 水氣：一團很淡、慢慢散開的霧（重擊才明顯）
  puff(x + dirx * 0.1, y, z + dirz * 0.1, { color: 0xd6dde0, size: 0.12 + k * 0.18, life: 0.45 + k * 0.3, grow: 1.6, opacity: 0.04 + k * 0.07, vx: dirx * 1.2, vy: 0.2, vz: dirz * 1.2, drag: 2 });
}
export function stepFx(dt) {
  if (flash && flashK > 0 && !borrowed) { flashK = Math.max(0, flashK - dt * 14); flash.intensity = flashBase * flashK * flashK; }   // 閃光在停格結束後很快熄掉
  for (let i = fx.length - 1; i >= 0; i--) {
    const p = fx[i];
    p.life -= dt;
    if (p.life <= 0) { if (p.glow) glowRelease(); platform.remove(p.m); (p.pool || fxPool).push(p.m); fx.splice(i, 1); continue; }
    if (p.drag) { const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
    if (p.g) p.vy -= p.g * dt;
    p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
    p.m.scale.multiplyScalar(Math.max(0.01, 1 + p.grow * dt));
    p.m.material.opacity = p.op * (p.hold ? Math.min(1, (p.life / p.max) / (1 - p.hold)) : p.life / p.max);
  }
}
