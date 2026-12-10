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
const ringGeo = new THREE.RingGeometry(0.82, 1, 40), ringPool = [];
const fxPool = [], softPool = [];           // 用完的粒子回收再用，不每次都新建材質（避免偶發卡頓）
// 柔邊的霧（2026-12-06 打擊特效重做）：一般的 puff 改成邊緣柔和的一團，不再是實心圓球（看起來像圓盤）
const SOFT = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
export function puff(x, y, z, o = {}) {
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
  m.position.set(x, y, z); m.quaternion.copy(camera.quaternion);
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
    p.m.material.opacity = p.op * (p.life / p.max);
  }
}
