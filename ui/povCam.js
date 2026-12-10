// 2026-12-09 使用者：測試玩法——第一視角／第三視角（越肩）
//   V 鍵輪流切換：原本鏡頭 → 第三視角 → 第一視角；網址 ?cam=tp／?cam=fp 直接從那個視角開始
//   兩種都跟著玩家面對的方向（遊戲本來就自動面向對手 → 等於鎖定對手），W 往前、A/D 繞著對手轉
//   做法：原本的鏡頭算完之後再蓋掉；方向鍵的「畫面方向」改成跟玩家方向一致
import * as THREE from 'three';
import { V } from '../match/view.js';

const MODES = ['off', 'tp', 'fp'], LABEL = { off: '原本鏡頭', tp: '第三視角', fp: '第一視角' };
let mode = new URLSearchParams(location.search).get('cam'); if (!MODES.includes(mode)) mode = 'off';
let camera, platform, player, CAM_AZIM, fov0 = 30, near0 = 0.1, yawS = null;
const _p = new THREE.Vector3(), _t = new THREE.Vector3();

export function initPovCam(o) {
  ({ camera, platform, player, CAM_AZIM } = o); fov0 = camera.fov; near0 = camera.near;
  addEventListener('keydown', e => { if (e.code !== 'KeyV' || e.repeat) return; mode = MODES[(MODES.indexOf(mode) + 1) % 3]; toast(); if (mode === 'off') restore(); });
  if (mode !== 'off') setTimeout(toast, 1500);
}
function restore() { camera.fov = fov0; camera.near = near0; camera.updateProjectionMatrix(); player.mesh.visible = true; yawS = null; }
function toast() {
  let el = document.getElementById('povToast');
  if (!el) { el = document.createElement('div'); el.id = 'povToast';
    el.style.cssText = 'position:fixed;left:50%;top:18px;transform:translateX(-50%);font:600 15px/1.4 ui-monospace,monospace;color:#fff;background:rgba(0,0,0,.6);padding:4px 12px;border-radius:4px;pointer-events:none;z-index:50;transition:opacity .4s'; document.body.appendChild(el); }
  el.textContent = LABEL[mode] + '（V 切換）'; el.style.opacity = 1; clearTimeout(el._t); el._t = setTimeout(() => { el.style.opacity = 0; }, 1800);
}

// 每格在原本的鏡頭算完之後呼叫
export function stepPovCam(dt) {
  if (mode === 'off') return;
  const f = player, s = f.size || 1;
  if (yawS === null) yawS = f.yaw;                                   // 鏡頭方向稍微平滑，角色急轉時不會晃
  let d = f.yaw - yawS; d = Math.atan2(Math.sin(d), Math.cos(d)); yawS += d * Math.min(1, dt * (mode === 'fp' ? 14 : 8));
  const fx = Math.sin(yawS), fz = Math.cos(yawS);
  if (mode === 'fp') {
    _p.set(f.x + fx * 0.12 * s, f.y + 1.62 * s, f.z + fz * 0.12 * s);  // 眼睛：頭頂略低、往前一點（不會看到自己的頭）
    _t.set(f.x + fx * 4, f.y + 1.1 * s, f.z + fz * 4);
    camera.fov = 90; camera.near = 0.05;   // 2026-12-09 使用者：視野廣一點（原 70）
    f.mesh.visible = false;
  } else {
    _p.set(f.x - fx * 3.6 * s + fz * 0.7 * s, f.y + 2.7 * s, f.z - fz * 3.6 * s - fx * 0.7 * s);   // 2026-12-09 使用者：視野廣一點（原後 2.4、高 2.0、右 0.55）   // 斜後方、偏右肩
    _t.set(f.x + fx * 2.2, f.y + 0.9 * s, f.z + fz * 2.2);
    camera.fov = 65; camera.near = 0.05;   // 原 55
    f.mesh.visible = f.mesh.visible && true;
  }
  camera.updateProjectionMatrix();
  platform.updateMatrixWorld(); platform.localToWorld(_p); platform.localToWorld(_t);   // 角色座標是平台上的（平台會傾斜、下沉）
  camera.up.set(0, 1, 0); camera.position.copy(_p); camera.lookAt(_t);
  // 方向鍵：畫面的「上」= 玩家面對的方向（screenDir 用 CAM_AZIM + V.camYaw；上 = (-sin a, -cos a)）
  V.camYaw = yawS + Math.PI - CAM_AZIM;
}
export const povActive = () => mode !== 'off';
