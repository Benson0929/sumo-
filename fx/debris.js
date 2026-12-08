// 擂台底座的碎屑（2026-12-07 使用者：攻擊讓平台塌陷時掉一點屑屑）
//   使用者選：重擊累積角落壓力時掉一點，真的塌下去那一下掉最多；材質＝擂台底座的碎塊（深色木頭）；份量少、看得到就好
//   從那一角附近的平台底座邊緣掉出來，往下落進黑暗（12 公尺下的地板）。不發光、照場景的光（美術規範：材質寫實、不加光源）
import * as THREE from 'three';
import { P, UNDER } from '../game/params.js';

const MAX = 160;
const WOOD = 0xc4a27c;                       // 斷開的木頭內部（比底座表面的深色木頭 0x3a2a1e 淺）：擂台底下沒有光，深色碎屑在黑底上完全看不到
let mesh = null, scene = null, platform = null;
const bits = [];                             // { p: Vector3（世界座標）, v, q, w（轉速軸×角速度）, s: Vector3（大小）, life }
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _ax = new THREE.Vector3();

export function initDebris(o) {
  ({ scene, platform } = o);
  const geo = new THREE.IcosahedronGeometry(1, 0);           // 不規則的小碎塊（每塊用不同的長寬高拉成木屑）
  mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.85, metalness: 0 }), MAX);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = false;
  scene.add(mesh);
}

// 在平台上 (u, v) 座標的角附近掉碎屑：corner＝{ x, z, dx, dz }（match/bearers.js 的 corners），n 塊，spread＝沿著邊離角多遠以內（公尺）
export function debrisAtCorner(c, n, spread, power = 1) {
  if (!mesh) return;
  // 從檯面邊緣（木框側面）崩下來：鏡頭從上面看，從底座底下掉的會被平台本身擋住，看不到
  const y0 = 0, y1 = -P.thick - 0.1;
  for (let i = 0; i < n && bits.length < MAX; i++) {
    // 角往兩邊的邊上隨機一點（菱形的角：沿著往相鄰兩角的方向），再往外推一點點到框外面
    const side = Math.random() < 0.5 ? 1 : -1, d = Math.random() * spread;
    const ex = -c.dx + side * c.dz, ez = -c.dz - side * c.dx, el = Math.hypot(ex, ez) || 1;
    let lx = c.x + ex / el * d, lz = c.z + ez / el * d;
    const r = Math.hypot(lx, lz) || 1, ox = lx / r, oz = lz / r;           // 往外的方向（從平台中心往外）
    lx += ox * 0.06; lz += oz * 0.06;
    const ly = y0 + (y1 - y0) * Math.random();
    const p = platform.localToWorld(new THREE.Vector3(lx, ly, lz));
    const out = 0.8 + Math.random() * 2 * power;
    const sz = 0.025 + Math.random() * 0.05 * (0.6 + 0.4 * power);
    bits.push({
      p, v: new THREE.Vector3(ox * out + (Math.random() - 0.5) * 0.6, 0.3 + Math.random() * 1.5 * power, oz * out + (Math.random() - 0.5) * 0.6),   // 往外、稍微往上彈一下再掉
      q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6)),
      w: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(4 + Math.random() * 10),
      s: new THREE.Vector3(sz * (1 + Math.random() * 1.5), sz * (0.4 + Math.random() * 0.4), sz * (0.6 + Math.random() * 0.6)),
      life: 3,
    });
  }
}

export function stepDebris(dt) {
  if (!mesh || (!bits.length && !mesh.count)) return;
  const floorY = -14;                                        // 掉到地板附近就收掉（地板在擂台下約 12 公尺，下面全黑）
  let k = 0;
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i];
    b.life -= dt;
    b.v.y -= 18 * dt;                                        // 重力（跟遊戲的手感一樣偏快，落得乾脆）
    b.v.multiplyScalar(Math.max(0, 1 - 0.3 * dt));           // 一點空氣阻力
    b.p.addScaledVector(b.v, dt);
    const wl = b.w.length();
    if (wl > 0) { _q.setFromAxisAngle(_ax.copy(b.w).divideScalar(wl), wl * dt); b.q.premultiply(_q); }
    if (b.life <= 0 || b.p.y < floorY) { bits.splice(i, 1); continue; }
  }
  for (const b of bits) { _m.compose(b.p, b.q, b.s); mesh.setMatrixAt(k++, _m); }
  mesh.count = k;
  mesh.instanceMatrix.needsUpdate = true;
}
export function clearDebris() { bits.length = 0; if (mesh) mesh.count = 0; }
