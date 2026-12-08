// 汗水噴濺連續圖（2026-12-06 使用者：「1234都做」第 2 項）
//   Blender 流體模擬算出來的一段真的水花（dev/blender/splash.py）→ assets/fx/splash_sheet.png（6 欄 × 4 列，共 24 格）
//   打中的那一下在接觸點播一次：面向鏡頭，畫面裡的「右邊」轉到拳頭在畫面上的方向；黑底的圖用疊加貼上（只留水的反光）
//   跟著遊戲時間播：停格時幾乎不動（極慢地飄）、慢動作時變慢 → 看得到水冠碎成水珠
//   美術規範：水的顏色＝頂光的顏色，不另外上色、不發光（亮度不超過 1，泛光抓不到）
import * as THREE from 'three';

const COLS = 6, ROWS = 4, N = 24, DUR = 0.34;          // 24 格播 0.34 秒（遊戲時間）
const SHOT = 1.1;                                      // Blender 相機的取景寬度（公尺，dev/blender/splash_render.py）
const AX = 0.5 - 0.22 * Math.cos(0.611) / SHOT, AY = 0.5 - 0.06 / SHOT;  // 接觸點在圖裡的位置（相機斜 35 度拍）
const SIZE = SHOT * 2.0;                               // 圖的寬（公尺）：跟水珠一樣放大，鏡頭遠也看得到

let platform, camera, lightCol, base = null;
const live = [], pool = [];
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

export function bindSplash(o) {
  ({ platform, camera, lightCol } = o);
  new THREE.TextureLoader().load('assets/fx/splash_sheet.png', t => {
    t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter;
    t.repeat.set(1 / COLS, 1 / ROWS); base = t;
  });
}

// x,y,z 接觸點（平台座標）、dirx/dirz 拳頭方向、k 0～1 力道
export function splash(x, y, z, dirx, dirz, k) {
  if (!base) return;
  const s = pool.pop() || new THREE.Sprite(new THREE.SpriteMaterial({ map: base.clone(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  s.material.map.repeat.set(1 / COLS, 1 / ROWS);
  s.center.set(AX, AY); s.position.set(x, y, z);
  const sc = SIZE * (0.6 + 0.4 * k); s.scale.set(sc, sc, 1);
  s.renderOrder = 8; platform.add(s);
  live.push({ s, t: 0, dirx, dirz, k, flip: Math.random() < 0.5 });
}

export function stepSplash(dt) {
  for (let i = live.length - 1; i >= 0; i--) {
    const p = live[i]; p.t += dt;
    const f = Math.floor(p.t / DUR * N);
    if (f >= N) { platform.remove(p.s); pool.push(p.s); live.splice(i, 1); continue; }
    const m = p.s.material;
    m.map.offset.set((f % COLS) / COLS, 1 - (Math.floor(f / COLS) + 1) / ROWS);
    // 拳頭方向投影到畫面上 → 轉圖；有一半的機會上下翻（同一段水花看起來不會每次一樣）
    platform.localToWorld(_a.copy(p.s.position)); platform.localToWorld(_b.set(p.s.position.x + p.dirx * 0.3, p.s.position.y, p.s.position.z + p.dirz * 0.3));
    _a.project(camera); _b.project(camera);
    m.rotation = Math.atan2(_b.y - _a.y, (_b.x - _a.x) * camera.aspect);
    p.s.scale.y = Math.abs(p.s.scale.y) * (p.flip ? -1 : 1);
    m.color.copy(lightCol).multiplyScalar(0.5 + 0.5 * p.k);
    m.opacity = Math.min(1, (N - f) / 6);                 // 最後幾格淡掉
  }
}
