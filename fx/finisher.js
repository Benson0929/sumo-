// 2026-12-10 使用者：12 連擊最後一擊的演出 = 對照圖「B 精緻版」
//   打中那一刻：畫面停住約 0.45 秒 → 鏡頭切到兩人側面特寫、背景全黑（只留兩個角色）、打擊點一顆暖白光把兩人邊緣照亮
//   疊一層 2D：上下電影黑邊、從拳頭射出的錐形紅線（靠中心白熱、往外變細變紅）、多層光暈＋十字閃光、火花、細震波環、暗角、顆粒
//   結束後一切還原，接原本的擊飛
//   網址：?fin=2 加強版（B2）、?fin=off 關掉
import * as THREE from 'three';
import { S } from '../game/state.js';

const Q = new URLSearchParams(location.search).get('fin');
const ON = Q !== 'off', K = Q === '2' ? 1.45 : 1.0;
const DUR = 0.62, HOLD = 0.45;            // 整段長度、停格長度（秒，實際時間）
let scene, camera, platform, glCanvas, cv, g, F = null, fov0 = 30;
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export function bindFinisher(o) {
  ({ scene, camera, platform } = o); glCanvas = o.renderer && o.renderer.domElement;
  cv = document.createElement('canvas'); cv.id = 'finFx';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:30;display:none';
  document.body.appendChild(cv); g = cv.getContext('2d');
}

// 從 game/combat.js 的 12 連擊成立那一下呼叫：a 出拳的人、v 被打的人
export function startFinisher(a, v) {
  if (!ON || !cv || F) return;
  const s = a.size || 1;
  // 打擊點（平台座標 → 世界座標）：兩人中間、肩膀高
  const hit = platform.localToWorld(new THREE.Vector3((a.x * 0.42 + v.x * 0.58), a.y + 1.45 * s, (a.z * 0.42 + v.z * 0.58)));
  const pa = platform.localToWorld(new THREE.Vector3(a.x, a.y, a.z)), pv = platform.localToWorld(new THREE.Vector3(v.x, v.y, v.z));
  const mid = pa.clone().add(pv).multiplyScalar(0.5); mid.y = hit.y - 0.45 * s;
  // 側面特寫：垂直兩人連線、選靠近目前鏡頭那一邊，略低往上看
  const ab = pv.clone().sub(pa); ab.y = 0; ab.normalize();
  const side = new THREE.Vector3(-ab.z, 0, ab.x); if (side.dot(_v.copy(camera.position).sub(mid)) < 0) side.negate();
  const pos = mid.clone().addScaledVector(side, 3.6 * s).addScaledVector(ab, -0.5 * s); pos.y = mid.y - 0.25 * s;
  // 背景全黑：除了兩個角色，其他看得到的東西先藏起來（結束時還原）
  const keep = new Set(); for (const f of [a, v]) f.mesh.traverse(o => keep.add(o));
  const hid = []; scene.traverse(o => { if ((o.isMesh || o.isSprite || o.isPoints || o.isLine) && o.visible && !keep.has(o)) { o.visible = false; hid.push(o); } });
  const bg = scene.background; scene.background = new THREE.Color(0x000000);
  // 打擊點的暖白光：照亮兩人面向拳頭那一側（＝輪廓光）
  const light = new THREE.PointLight(0xffe6dc, 26 * K, 4.5, 1.6); light.position.copy(hit); scene.add(light);
  const redL = new THREE.PointLight(0xff2a14, 9 * K, 6, 1.4); redL.position.copy(hit).addScaledVector(side, -0.8); scene.add(redL);
  fov0 = camera.fov;
  // 亂數固定：每次火花、線條的分布在這一段裡不跳動
  let seed = (Math.random() * 1e6) | 0 || 1; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rays = [], sparks = [];
  for (let k = 0; k < Math.round(34 * K); k++) rays.push({ a: R() * 6.283, s: 0.4 + R(), e: 0.35 + R() * R() * 1.1, w: 3.2 * (0.35 + R()), c: '205,30,20', al: 0.75 * K * (0.45 + R() * 0.55) });
  for (let k = 0; k < Math.round(10 * K); k++) rays.push({ a: R() * 6.283, s: 0.4 + R(), e: (0.35 + R() * R() * 1.1) * 0.7, w: 1.4 * (0.35 + R()), c: '255,225,215', al: 0.55 * K * (0.45 + R() * 0.55) });
  for (let k = 0; k < Math.round(9 * K); k++) rays.push({ a: R() * 6.283, s: 1.6 + R(), e: (0.35 + R() * R() * 1.1) * 0.75, w: 1.6 * (0.35 + R()), c: '230,40,26', al: 0.65 * K * (0.45 + R() * 0.55) });
  for (let k = 0; k < Math.round(46 * K); k++) sparks.push({ a: R() * 6.283, r: 40 + R() * 300 * K, l: 6 + R() * 26, v: 0.6 + R() * 0.8, red: R() > 0.6, w: 1 + R() * 1.6 });
  F = { t: 0, hit, pos, mid, hid, bg, light, redL, rays, sparks, a, v };
  S.hitStop = Math.max(S.hitStop, HOLD);
  cv.style.display = 'block'; size();
  const tg = document.getElementById('tags'); if (tg) tg.style.visibility = 'hidden';   // 頭上的 1P / CPU 標籤先藏
  if (glCanvas) glCanvas.style.filter = 'saturate(0.6) contrast(1.1)';   // 角色去飽和一點，讓紅色成為唯一的顏色
  renderer2D();
}
function size() { const pr = Math.min(2, devicePixelRatio || 1); const w = Math.round(innerWidth * pr), h = Math.round(innerHeight * pr); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } }
function end() {
  for (const o of F.hid) o.visible = true;
  scene.background = F.bg;   // 霧不動（camera.js 每格都會改霧的距離） scene.remove(F.light); scene.remove(F.redL); F.light.dispose(); F.redL.dispose();
  camera.fov = fov0; camera.updateProjectionMatrix();
  const tg = document.getElementById('tags'); if (tg) tg.style.visibility = '';
  cv.style.display = 'none'; if (glCanvas) glCanvas.style.filter = ''; F = null;
}

// 每格在原本的鏡頭算完之後呼叫（實際時間）
export function stepFinisher(dt) {
  if (!F) return;
  F.t += dt; if (window.__finFreeze != null) F.t = window.__finFreeze;   // 截圖用：把時間定住
  if (F.t >= DUR) { end(); return; }
  // 鏡頭：前 0.08 秒從原本位置猛推過去，之後停在特寫、極輕微推進
  const k = Math.min(1, F.t / 0.08), e = 1 - Math.pow(1 - k, 3);
  _w.copy(F.pos).lerp(F.mid, Math.min(0.12, F.t * 0.18));
  camera.position.lerp(_w, e); camera.up.set(0, 1, 0); camera.lookAt(F.mid.x, F.mid.y + 0.25, F.mid.z);
  camera.fov = fov0 + (38 - fov0) * e; camera.updateProjectionMatrix();
  F.light.intensity = 26 * K * (F.t < 0.05 ? 1.6 : 1) * (F.t > HOLD ? Math.max(0, 1 - (F.t - HOLD) / (DUR - HOLD)) : 1);
  renderer2D();
}

function renderer2D() {
  size(); const W = cv.width, H = cv.height, sc = H / 1152;
  camera.updateMatrixWorld();   // 鏡頭剛被移過，矩陣要先更新，不然投影會用到上一格的鏡頭
  _v.copy(F.hit).project(camera); const HX = (_v.x * 0.5 + 0.5) * W, HY = (-_v.y * 0.5 + 0.5) * H;
  const t = F.t, grow = 0.85 + 0.2 * Math.min(1, t / HOLD), fade = t > HOLD ? Math.max(0, 1 - (t - HOLD) / (DUR - HOLD)) : 1;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.globalAlpha = 1;
  // 打中的第一格：整個畫面閃白
  if (t < 0.035) { g.fillStyle = 'rgba(255,248,242,0.9)'; g.fillRect(0, 0, W, H); return; }
  g.globalAlpha = fade; g.globalCompositeOperation = 'lighter';
  const glow = (r, stops) => { const gr = g.createRadialGradient(HX, HY, 0, HX, HY, r); stops.forEach(([o, c]) => gr.addColorStop(o, c)); g.fillStyle = gr; g.fillRect(0, 0, W, H); };
  glow(520 * K * sc, [[0, `rgba(150,18,10,${0.38 * K})`], [0.5, `rgba(90,8,5,${0.18 * K})`], [1, 'rgba(0,0,0,0)']]);
  for (const r of F.rays) {   // 錐形線：中心粗、外面細；白熱 → 紅 → 透明
    const s = (r.s < 1.5 ? r.s * 50 : (r.s - 1.5 + 0.4) * 120) * sc * grow, e = s + r.e * 760 * K * sc * grow, ca = Math.cos(r.a), sa = Math.sin(r.a);
    const x0 = HX + ca * s, y0 = HY + sa * s, x1 = HX + ca * e, y1 = HY + sa * e, w = r.w * sc * 1.3;
    const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, `rgba(255,236,226,${r.al})`); gr.addColorStop(0.18, `rgba(${r.c},${r.al})`); gr.addColorStop(1, `rgba(${r.c},0)`);
    g.fillStyle = gr; g.beginPath(); g.moveTo(x0 - sa * w, y0 + ca * w); g.lineTo(x1, y1); g.lineTo(x0 + sa * w, y0 - ca * w); g.closePath(); g.fill();
  }
  glow(260 * K * sc, [[0, `rgba(255,110,80,${0.22 * K})`], [1, 'rgba(0,0,0,0)']]);
  glow(70 * sc, [[0, 'rgba(255,252,248,1)'], [0.35, 'rgba(255,225,210,0.45)'], [1, 'rgba(0,0,0,0)']]);
  const star = (len, w, rot, al) => { g.save(); g.translate(HX, HY); g.rotate(rot); for (let k = 0; k < 4; k++) { g.rotate(Math.PI / 2); const L = len * (k % 2 ? 0.55 : 1); const gr = g.createLinearGradient(0, 0, L, 0); gr.addColorStop(0, `rgba(255,250,245,${al})`); gr.addColorStop(1, 'rgba(255,250,245,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, -w); g.lineTo(L, 0); g.lineTo(0, w); g.closePath(); g.fill(); } g.restore(); };
  star(230 * K * sc * grow, 5 * sc, 0.35, 0.9); star(120 * K * sc * grow, 2.5 * sc, 1.1, 0.6);
  for (const p of F.sparks) {   // 火花：慢慢往外飛
    const r = (p.r + t * 260 * p.v) * sc, x = HX + Math.cos(p.a) * r, y = HY + Math.sin(p.a) * r, l = p.l * sc;
    g.strokeStyle = p.red ? 'rgba(255,90,60,0.9)' : 'rgba(255,240,230,0.9)'; g.lineWidth = p.w * sc; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(p.a) * l, y + Math.sin(p.a) * l); g.stroke();
  }
  // 震波環：慢慢擴大、變淡
  g.globalCompositeOperation = 'source-over';
  const rr = (120 + 120 * Math.min(1, t / HOLD)) * K * sc, ra = (1 - Math.min(1, t / (HOLD + 0.1))) * fade;
  g.strokeStyle = `rgba(255,235,228,${0.55 * K * ra})`; g.lineWidth = 2 * sc; g.beginPath(); g.ellipse(HX, HY, rr, rr * 0.85, -0.3, 0, 6.283); g.stroke();
  g.strokeStyle = `rgba(216,38,27,${0.35 * K * ra})`; g.lineWidth = 6 * sc; g.beginPath(); g.ellipse(HX, HY, rr * 1.05, rr * 0.9, -0.3, 0, 6.283); g.stroke();
  // 暗角＋上下電影黑邊
  const vg = g.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.92); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(0,0,0,${0.92 * fade})`); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  const bar = H * 0.08 * Math.min(1, t / 0.06) * fade; g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, W, bar); g.fillRect(0, H - bar, W, bar);
}
export const finisherActive = () => !!F;
export const finisherState = () => F;
