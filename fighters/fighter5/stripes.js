// 角色五（藍紋光頭，2026-12-13）：身上的藍色顏料在「每次攻擊出手」時亮起來（使用者選的時機；美術規範：光只跟著事件動）
//   出手＝招式進入攻擊判定的那一刻（game/combat.js enterActive → fx/slash.js slashFx → 這裡的 stripeFire）
//   亮法：0.035 秒衝到最亮 → 慢慢暗掉（蓄力越久越亮、暗得越慢）；連續出拳會一直重新點亮
//   遮罩：哪裡是顏料由貼圖決定（assets/fighter8/f10_0_paint.png，紅＝顏料、綠＝布料），亮度在材質裡（fighters/fighter1/look.js 的 F1_PAINT）
//   泛光（光往外暈開）只在畫面上有發光的東西時才開（fx/glow.js），所以亮著的時候要算一個
import * as THREE from 'three';
import { glowAdd, glowRelease } from '../../fx/glow.js';
// 2026-12-13 使用者：刀光改淺藍之後「藍紋也改淺藍」→ 發光顏色＝刀光主體的淺藍（sRGB 0.30, 0.62, 1.0 換成線性 0.073, 0.343, 1.0）
//   原本 (0.22, 0.5, 1.0) 乘最亮 6 倍後紅綠也爆掉，看起來接近白；把紅綠壓低才留得住藍。?stripecol=old 回原本的
const OLD_COL = typeof location !== 'undefined' && /stripecol=old/.test(location.search);
export const STRIPE = { peak: 6, rise: 0.035, decay: 0.22, col: OLD_COL ? new THREE.Color(0.22, 0.5, 1.0) : new THREE.Color(0.073, 0.343, 1.0) };
export function newStripe(f) { dropStripe(f); return (f.stripe = { u: { value: 0 }, t: 99, k: 1, on: false }); }
export function dropStripe(f) { const s = f.stripe; if (!s) return; if (s.on) glowRelease(); s.on = false; s.u.value = 0; f.stripe = null; }
export function stripeFire(f, charge = 0) {
  const s = f && f.stripe; if (!s) return;
  s.t = 0; s.k = 1 + 0.6 * Math.min(1, charge || 0);
  if (!s.on) { s.on = true; glowAdd(); }
}
export function stepStripes(f, dt) {
  const s = f.stripe; if (!s) return;
  // 選角亮相（2026-12-13 使用者：AZRA 選角「身上藍色斑紋發光」）：一直亮著（f.alt.pickGlow＝亮度，出手最亮是 STRIPE.peak）
  const pg = f.showPick && f.alt && f.alt.pickGlow;
  if (pg) { if (!s.on) { s.on = true; glowAdd(); } s.pick = true; s.t = 99; s.u.value = pg; return; }
  if (s.pick) { s.pick = false; s.on = false; s.u.value = 0; glowRelease(); return; }
  if (!s.on) return;
  s.t += dt; const D = STRIPE.decay * (0.8 + 0.4 * s.k);
  const v = s.t < STRIPE.rise ? s.t / STRIPE.rise : Math.exp(-(s.t - STRIPE.rise) / D);
  s.u.value = v * s.k * STRIPE.peak;
  if (s.t > STRIPE.rise + D * 5) { s.on = false; s.u.value = 0; glowRelease(); }
}
