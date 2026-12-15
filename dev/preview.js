// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 預覽模式（開發用）：?view=platform 只看平台、?view=character 只看自己的鬥士
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { charViewUrl } from '../ui/pick.js';
import { DEFAULTS, P } from '../game/params.js';
import { tilt } from '../game/combat.js';
import { V } from '../match/view.js';
import { game } from '../game/match.js';
import { paused, setPaused } from '../ui/pause.js';
import { CAM_AZIM, camera, fill, hemi, platform, renderer, scene, spot } from '../match/arena.js';
import { cpu, fighters, player } from '../fighters/_common/fighters.js';
import { CHAR_MODE } from '../fighters/_common/model.js';

// ---- 平台預覽模式：只看平台，可以自己轉、縮放、平移；調整面板的滑桿照常可用 ----
export const VIEW_MODE = new URLSearchParams(location.search).get('view');
export const VIEW_ONLY = VIEW_MODE === 'platform';
export const CHAR_VIEW = VIEW_MODE === 'character';     // 角色預覽：白色空地上只有玩家角色，照常可以出招
// ---- 角色預覽模式：白色背景＋白色空地，只留玩家角色；遊戲的出招邏輯照跑（沒有對手、不會出界、平台不會晃） ----
let charGround = null;
const _cvPrev = new THREE.Vector3();
export function initCharView() {
  document.body.classList.add('viewonly', 'charview');
  { const pn = document.getElementById('panel'); pn.classList.add('hidden'); pn.classList.remove('open'); }   // 調整面板先收起來（按 H 打開），不擋住角色
  document.getElementById('viewHelp').innerHTML = '<b>角色預覽</b>　WASD 移動 · 空白鍵 跳躍 · J 攻擊 · K 翻滾 · L 重擊（可按住蓄力）· I 彈反 · P 嘲諷<br>'
    + '左鍵拖曳：旋轉　·　滾輪：縮放　·　右鍵拖曳：平移　·　R：回到中央　·　H：調整面板<br>'
    + '<a href="character.html">T 字站姿／線框</a>　<a id="viewBack2" href="#">回到遊戲</a><br>'
    + '角色：<a class="charPick" data-char="">道服</a>　<a class="charPick" data-char="fighter1">第一個鬥士</a>　<a class="charPick" data-char="fighter2">第二個鬥士</a>';
  { const q = new URLSearchParams(location.search); q.delete('view'); const qs = q.toString();
    document.getElementById('viewBack2').href = (location.pathname.split('/').pop() || 'index.html') + (qs ? '?' + qs : ''); }   // 回到遊戲：保留選好的角色
  // 切換預覽的角色：換網址的 char 參數重新載入（每隻角色的模型、貼圖、動作換算都不同）
  for (const a of document.querySelectorAll('.charPick')) {
    const q = new URLSearchParams(location.search);
    if (a.dataset.char) q.set('char', a.dataset.char); else q.delete('char');
    a.href = (location.pathname.split('/').pop() || 'index.html') + '?' + q.toString();
    if ((CHAR_MODE || '') === a.dataset.char) { a.style.fontWeight = '700'; a.style.background = '#111'; a.style.color = '#fff'; }
  }
  scene.background = new THREE.Color(0xffffff); scene.fog.near = 900; scene.fog.far = 1000;
  P.bloom = 0;                                              // 白底不需要泛光（後製會讓白色變灰）
  for (const o of scene.children) if (!o.isLight && o !== platform && o !== spot.target) o.visible = false;   // 抬轎的人
  for (const o of platform.children) if (o !== player.mesh) o.visible = false;                               // 平台本體、對手
  charGround = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: 0.25 }));   // 地面和背景一樣白，只接影子
  charGround.rotation.x = -Math.PI / 2; charGround.position.y = 0.012; charGround.receiveShadow = true; scene.add(charGround);
  hemi.color.set(0xffffff); hemi.groundColor.set(0xdcdcdc); fill.color.set(0xffffff);
  spot.castShadow = false;                                  // 頂光有光圈範圍，白地上會出現一圈暗角 → 改用平行光打影子，走到哪都一樣亮
  fill.castShadow = true; fill.shadow.mapSize.set(2048, 2048); fill.shadow.bias = -0.0005; fill.shadow.radius = 5;
  Object.assign(fill.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 0.5, far: 30 }); fill.shadow.camera.updateProjectionMatrix();
  scene.add(fill.target);
  camera.fov = 30; camera.near = 0.05; camera.updateProjectionMatrix();
  camera.position.set(player.x + 2.8, 1.9, player.z + 7.4);
  orbit = new OrbitControls(camera, renderer.domElement);
  orbit.enableDamping = true; orbit.dampingFactor = 0.12; orbit.target.set(player.x, 0.95, player.z); orbit.minDistance = 0.5; orbit.maxDistance = 40; orbit.zoomSpeed = 3;
  orbit.maxPolarAngle = Math.PI / 2 - 0.02;                 // 鏡頭不鑽到地面下
  _cvPrev.set(player.x, 0, player.z);
  if (/[?&]pick=1/.test(location.search)) player.showPick = true;   // 預覽選角亮相動作（2026-12-13）
}
export function charViewSim() {                    // 每個物理步：只有玩家在動；走到平台邊緣前就擋住，不會掉下去
  game.state = 'play'; game.clash = null;
  cpu.x = 500; cpu.z = 500; cpu.y = 0; cpu.vx = cpu.vy = cpu.vz = 0; cpu.mesh.visible = false;
  Object.assign(tilt, { x: 0, z: 0, vx: 0, vz: 0, y: 0, vy: 0 });
  P.platW = P.platD = 4000;                 // 可以走的範圍放到非常大：實際上走不到邊，不會掉下去
  for (const o of platform.children) if (o !== player.mesh && o.visible) o.visible = false;
}
export function stepCharCam() {                    // 鏡頭跟著角色平移；方向鍵的「上下左右」跟著目前的視角
  if (paused) setPaused(false);
  const b = P.brightness / DEFAULTS.brightness;
  spot.intensity = 0; hemi.intensity = 1.5 * b; fill.intensity = 2.2 * b;
  fill.position.set(player.x + 3, 7, player.z + 4.5); fill.target.position.set(player.x, 0.8, player.z);
  const dx = player.x - _cvPrev.x, dz = player.z - _cvPrev.z;
  camera.position.x += dx; camera.position.z += dz; orbit.target.x += dx; orbit.target.z += dz;
  _cvPrev.set(player.x, 0, player.z);
  orbit.update();
  V.camYaw = Math.atan2(camera.position.x - orbit.target.x, camera.position.z - orbit.target.z) - CAM_AZIM;
}
let orbit = null;
export const charOrbit = () => orbit;   // 2026-12-14 錄結算影片（dev/_rec.js）要整個平移鏡頭取景
export function stepPlatformView() {
  if (!orbit) {
    document.body.classList.add('viewonly');
    camera.fov = 35; camera.near = 0.05; camera.updateProjectionMatrix(); camera.position.set(15, 14, 26);
    orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = true; orbit.dampingFactor = 0.12; orbit.target.set(0, -0.1, 0); orbit.minDistance = 0.6; orbit.maxDistance = 70; orbit.zoomSpeed = 11.5; orbit.zoomToCursor = true;   // 縮放快一點，而且往滑鼠指的地方拉近
    scene.fog.near = 300; scene.fog.far = 600;               // 預覽時不要霧，拉遠也看得清楚
  }
  for (const o of scene.children) if (!o.isLight && o !== platform && o !== spot.target) o.visible = false;   // 抬轎的人、特效都不顯示
  for (const f of fighters) f.mesh.visible = false;
  platform.rotation.set(0, 0, 0); platform.position.y = 0;
  orbit.update();
}
{ const self = location.pathname.split('/').pop() || 'index.html';
  document.getElementById('viewBack').href = self;
  document.getElementById('viewBtn').addEventListener('click', () => { location.href = self + '?view=platform'; });
  document.getElementById('charBtn').addEventListener('click', () => { location.href = charViewUrl(); }); }
