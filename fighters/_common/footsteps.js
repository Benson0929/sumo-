// 2026-12-17 跑步腳步聲：使用者「給我角色跑步很小的聲音，應該每隻角色都要有，可以用同一個」
//   只在跑步動作（M.key === 'run'）而且站在地上時：每隻腳的高度（換到角色自己的座標）往下踩到最低附近 → emit('step')
//   聲音在 audio/sfx.js（這裡只發事件）。用「最近這幾步的最高、最低」當標準，每隻角色腳抬多高都不用另外設
import * as THREE from 'three';
import { emit } from '../../game/events.js';
const _w = new THREE.Vector3();
const LOW = 0.22, ARM = 0.55, MIN_RANGE = 0.04;   // 踩到：降到這一圈高度的下 22%；再抬過 55% 才算下一步；腳幾乎沒抬（小於 0.04）不算
export function stepFeet(f, dt) {
  const M = f.model; if (!M || !M.model || !M.pivot) return;
  const st = M.feetSt ??= {};
  if (M.key !== 'run' || !f.ground || !(dt > 0)) { st.Left = st.Right = null; return; }
  M.pivot.updateMatrixWorld(true);
  for (const side of ['Left', 'Right']) {
    const fb = M.footB ??= {}, b = side in fb ? fb[side] : (fb[side] = M.model.getObjectByName('mixamorig' + side + 'Foot') || null);
    if (!b) continue;
    b.getWorldPosition(_w); M.pivot.worldToLocal(_w);
    const y = _w.y; let s = st[side];
    if (!s) { st[side] = { y, lo: y, hi: y, armed: false }; continue; }
    const a = Math.min(1, dt * 0.6);                        // 最高、最低慢慢跟著現在的高度（換角色動作、速度不同也會自己調）
    s.lo = Math.min(y, s.lo + (y - s.lo) * a); s.hi = Math.max(y, s.hi + (y - s.hi) * a);
    const r = s.hi - s.lo;
    if (r > MIN_RANGE) {
      if (y > s.lo + r * ARM) s.armed = true;
      else if (s.armed && y <= s.lo + r * LOW && y < s.y) { s.armed = false; emit('step', { f, side }); }
    }
    s.y = y;
  }
}
