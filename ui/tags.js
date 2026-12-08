// 角色頭上的小標示（2026-12-06 使用者）：1P＝擂台紅、CPU＝白；之後有雙人模式再加 2P
//   美術規範：介面極簡、只用黑白紅、不要數位感 → 只有小字，沒有框、發光、圖示
import * as THREE from 'three';
import { game } from '../game/match.js';

let fighters, camera, labelOf;
const els = [], _box = new THREE.Box3(), _b2 = new THREE.Box3(), _p = new THREE.Vector3();
const wrap = document.createElement('div'); wrap.id = 'tags';
wrap.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4';   // 在底片顆粒（z 5）底下，跟遊戲畫面一起被「拍」到

// labelOf(f) → { text, color }；不傳就用 1P／CPU
export function bindTags(o) {
  ({ fighters, camera } = o);
  labelOf = o.labelOf || ((f, i) => (i === 0 ? { text: '1P', color: '#d8382c' } : { text: 'CPU', color: '#f2f2f2' }));
  document.body.appendChild(wrap);
  fighters.forEach(() => {
    const el = document.createElement('div');
    el.style.cssText = 'position:absolute;left:0;top:0;font:700 12px/1 Inter,-apple-system,"Helvetica Neue",sans-serif;letter-spacing:.12em;white-space:nowrap;text-shadow:0 0 1px #000,0 0 1px #000,0 0 2px #000,0 0 4px rgba(0,0,0,.9),0 0 8px rgba(0,0,0,.6);will-change:transform';
    wrap.appendChild(el); els.push({ el, model: undefined, top: 1.8, text: '' });
  });
}

export function updateTags() {
  if (!fighters) return;
  const hide = document.body.classList.contains('viewonly')    // 平台／角色預覽不顯示
    || game.state === 'intro' || game.state === 'count';          // 開場跳下來時不顯示，等比賽開始（GO）才出現（2026-12-07 使用者）
  wrap.style.display = hide ? 'none' : '';
  if (hide) return;
  camera.updateMatrixWorld();             // 用這一格的鏡頭位置（鏡頭轉很快時，例如開場 360 度環繞，用上一格的位置名牌會飄走）
  fighters.forEach((f, i) => {
    const t = els[i], { text, color } = labelOf(f, i);
    if (text !== t.text) { t.text = text; t.el.textContent = text; t.el.style.color = color; }
    if (!f.mesh.visible) { t.el.style.opacity = 0; return; }
    // 換角色（模型換了）才重新找頭：有骨架就跟著頭頂骨頭（蹲下、被打飛都對得上），沒有就量看得到的網格高度
    if (t.model !== f.model) {
      t.model = f.model; t.bone = null; t.boneUp = 0;
      f.mesh.traverse(o => { if (!t.bone && /HeadTop_End$/i.test(o.name)) { t.bone = o; t.boneUp = 0.06; } });
      if (!t.bone) f.mesh.traverse(o => { if (!t.bone && /(^|[_:])Head$/i.test(o.name)) { t.bone = o; t.boneUp = 0.22; } });
      if (!t.bone) {
        f.mesh.updateWorldMatrix(true, true); _box.makeEmpty();
        f.mesh.traverseVisible(o => { if (o.isMesh && o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); _box.union(_b2.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); } });
        if (!_box.isEmpty()) { const base = new THREE.Vector3().setFromMatrixPosition(f.mesh.matrixWorld); t.top = _box.max.y - base.y; }
      }
    }
    if (t.bone) { t.bone.getWorldPosition(_p); _p.y += t.boneUp; }
    else { f.mesh.getWorldPosition(_p); _p.y += t.top + 0.08; }
    _p.project(camera);
    if (_p.z > 1) { t.el.style.opacity = 0; return; }
    const x = (_p.x * 0.5 + 0.5) * innerWidth, y = (-_p.y * 0.5 + 0.5) * innerHeight;
    t.el.style.opacity = 0.9;
    t.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
  });
}
