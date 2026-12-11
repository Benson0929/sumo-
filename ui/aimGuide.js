// 2026-12-09 使用者：展覽觀眾「距離抓不準、不知道自己面對哪個方向」→ 玩家腳下一道扇形
//   方向 = 角色面對的方向；長度 = 輕拳打得到的距離（含輔助瞄準放寬的角度）；對手走進射程時扇形變亮
//   跟「輔助瞄準」同一個開關（按鈕／O 鍵）；只畫玩家自己的
//   樣式先做兩種給使用者比較：預設白色細線（使用者選定）／?aimui=red 暗紅
import * as THREE from 'three';
import { ASSIST, MOVES, BODY_R, sz, TWO_P } from '../game/params.js';

const STYLE = new URLSearchParams(location.search).get('aimui') === 'red' ? 'red' : 'white';   // 2026-12-09 使用者選白線版（暗紅在紅草蓆上看不到）；?aimui=red 看暗紅
let mesh, mat, player, fighters, game, k = 0;
let mesh2 = null, k2 = 0;   // 2026-12-11 雙人模式：2P 也有自己的扇形（各自跟自己的輔助瞄準開關）

function fan(arc) {   // 扇形：前方 = +z（和角色 mesh.rotation.y = yaw 同一套）；uv.x = 角度 0..1、uv.y = 半徑 0..1
  const NA = 40, NR = 12, pos = [], uv = [], idx = [];
  for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) {
    const a = -arc + 2 * arc * i / NA, r = j / NR;
    pos.push(Math.sin(a) * r, 0, Math.cos(a) * r); uv.push(i / NA, r);
  }
  for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) {
    const p = j * (NA + 1) + i, q = p + NA + 1; idx.push(p, q, p + 1, p + 1, q, q + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

export function initAimGuide(o) {
  ({ player, fighters, game } = o);
  mat = new THREE.ShaderMaterial({
    uniforms: { k: { value: 0 } }, transparent: true, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide,   // smoothstep 的邊界要由小到大（反過來在有些顯卡是 0，整片不見）
    blending: STYLE === 'red' ? THREE.AdditiveBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: STYLE === 'red'
      // 暗紅：從腳邊往外漸強，到射程邊緣收掉；左右兩側柔邊。k = 0.25（平常）～1（對手在射程內）
      ? `uniform float k; varying vec2 vUv;
         void main(){ float side = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));
           float rad = smoothstep(0.12, 0.85, vUv.y) * (1.0 - smoothstep(0.9, 1.0, vUv.y));
           float a = side * rad * k; gl_FragColor = vec4(vec3(0.75, 0.2, 0.13) * a, 1.0);   // 紅蓆上加純紅看不出來 → 偏暖的紅光（紅綠藍都加一點，草蓆被照亮） }`
      // 白線：射程邊緣一道細弧＋兩側淡淡的邊
      : `uniform float k; varying vec2 vUv;
         void main(){ float arc = smoothstep(0.93, 0.965, vUv.y) * (1.0 - smoothstep(0.975, 1.0, vUv.y));
           float edge = (1.0 - smoothstep(0.0, 0.012, vUv.x) + smoothstep(0.988, 1.0, vUv.x)) * smoothstep(0.2, 0.6, vUv.y) * 0.5;
           float side = smoothstep(0.0, 0.06, vUv.x) * (1.0 - smoothstep(0.94, 1.0, vUv.x));
           float a = (arc * side + edge) * k; gl_FragColor = vec4(vec3(0.95), a); }`,
  });
  mesh = new THREE.Mesh(fan(1), mat); mesh.renderOrder = 3; mesh.visible = false; mesh.frustumCulled = false;
  o.platform.add(mesh);
  if (TWO_P) { mesh2 = new THREE.Mesh(fan(1), mat.clone()); mesh2.renderOrder = 3; mesh2.visible = false; mesh2.frustumCulled = false; o.platform.add(mesh2); }
}

const lastArc = new Map();
export function stepAimGuide(dt) {
  if (!mesh) return;
  k = stepOne(mesh, player, ASSIST.on, k, dt);
  if (mesh2) k2 = stepOne(mesh2, fighters[1], ASSIST.on2, k2, dt);
}
function stepOne(mesh, f, on, k, dt) {
  const show = !(window.__fin && window.__fin.finisherActive()) && on && game.state === 'play' && !game.clash && f.dead <= 0 && !f.out && f.ground && !f.ledge;
  mesh.visible = show; if (!show) return 0;
  const d = MOVES.jab1, arc = Math.min(Math.PI, d.arc + ASSIST.arc), reach = d.reach * sz(f);
  if (arc !== lastArc.get(mesh)) { mesh.geometry.dispose(); mesh.geometry = fan(arc); lastArc.set(mesh, arc); }
  // 對手在射程內：距離 ≤ 打得到的距離＋對手身體半徑，而且在扇形角度裡
  let inRange = false;
  for (const t of fighters) {
    if (t === f || t.dead > 0 || t.out) continue;
    const dx = t.x - f.x, dz = t.z - f.z, dist = Math.hypot(dx, dz);
    if (dist > reach + BODY_R * sz(t)) continue;
    if (dist < 0.05 || (dx * Math.sin(f.yaw) + dz * Math.cos(f.yaw)) / dist >= Math.cos(arc)) { inRange = true; break; }
  }
  k += ((inRange ? 1 : 0.28) - k) * Math.min(1, dt * 10);
  mesh.material.uniforms.k.value = k * (STYLE === 'red' ? 1 : 0.85);
  mesh.position.set(f.x, f.y + 0.09, f.z); mesh.rotation.y = f.yaw; mesh.scale.setScalar(reach);   // y +0.09：草蓆有凹凸，太貼地會被蓋住
  mesh.updateMatrix();   // 平台底下的東西關掉了自動更新矩陣（效能），要自己更新
  return k;
}
