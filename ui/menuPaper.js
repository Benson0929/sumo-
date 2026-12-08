// 一張會被風吹的紙：網格每格重算彎曲（整張捲、波浪抖動、角落被風掀起、對摺的痕），正面印刷、背面透出反字
import * as THREE from 'three';
import { PW, PH, rng } from './menuArt.js?v=2';

export const SW = 1.0, SH = SW * PH / PW;            // 紙在 3D 裡的大小（公尺）
const NX = 44, NY = 62;

// 背面：同一張紙、沒有印刷，但正面的墨會透一點過來（左右相反）
function backCanvas(front, seed) {
  const c = document.createElement('canvas'); c.width = PW / 2; c.height = PH / 2; const g = c.getContext('2d');
  g.fillStyle = 'rgb(226,224,218)'; g.fillRect(0, 0, c.width, c.height);
  g.save(); g.translate(c.width, 0); g.scale(-1, 1); g.globalAlpha = 0.12; g.filter = 'blur(1.5px) grayscale(1)'; g.drawImage(front, 0, 0, c.width, c.height); g.restore();
  const r = rng(seed); g.globalAlpha = 1;
  for (let i = 0; i < 2500; i++) { const d = r() < 0.5 ? 80 : 255; g.fillStyle = `rgba(${d},${d},${d},${0.04 + r() * 0.05})`; g.fillRect(r() * c.width, r() * c.height, 1 + r() * 3, 1); }
  return c;
}
// 紙纖維的凹凸（法線貼圖用的高度 → 直接做成 normal map）
let FIBER = null;
function fiberNormal() {
  if (FIBER) return FIBER;
  const N = 512, h = new Float32Array(N * N), r = rng(77);
  for (let i = 0; i < N * N; i++) h[i] = r();
  for (let k = 0; k < 2; k++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; h[i] = (h[i] * 2 + h[y * N + ((x + 1) % N)] + h[((y + 1) % N) * N + x]) / 4; }
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), id = g.createImageData(N, N), d = id.data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)], dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
    const nx = -dx * 2.2, ny = -dy * 2.2, l = Math.hypot(nx, ny, 1);
    d[i * 4] = (nx / l * 0.5 + 0.5) * 255; d[i * 4 + 1] = (ny / l * 0.5 + 0.5) * 255; d[i * 4 + 2] = (1 / l * 0.5 + 0.5) * 255; d[i * 4 + 3] = 255;
  }
  g.putImageData(id, 0, 0);
  FIBER = new THREE.CanvasTexture(c); FIBER.wrapS = FIBER.wrapT = THREE.RepeatWrapping; FIBER.repeat.set(6, 6 * SH / SW);
  return FIBER;
}

// 真的皺紙掃描（ambientCG Paper003，CC0）：法線＋粗糙度。每張紙錯開一點取樣位置，兩張的皺痕才不會一樣
let CRUMPLE = null;
function crumpleMaps() {
  if (CRUMPLE) return CRUMPLE;
  const tl = new THREE.TextureLoader(), url = f => new URL(`../assets/menu/${f}`, import.meta.url).href;
  const n = tl.load(url('paper_crumple_normal.jpg')), r = tl.load(url('paper_crumple_rough.jpg'));
  for (const t of [n, r]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  return (CRUMPLE = { n, r });
}
function crumpleFor(seed) {
  const { n, r } = crumpleMaps(), q = rng(seed * 7 + 3), ox = q(), oy = q();
  return [n, r].map(t => { const c = t.clone(); c.repeat.set(0.85, 0.85 * SH / SW); c.offset.set(ox, oy); c.needsUpdate = true; return c; });
}

// 紙的邊：不是完美直線——細細的毛邊、幾個小缺口、角微微磨圓
function edgeAlpha(seed) {
  const W = 1024, H = Math.round(1024 * PH / PW), c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), r = rng(seed * 13 + 1);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const M = 2.2, pts = [], jag = () => (r() - 0.5) * 1.6;
  const side = (x0, y0, x1, y1, n) => { for (let i = 0; i < n; i++) { const t = i / n; let x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; const nx = -(y1 - y0), ny = x1 - x0, l = Math.hypot(nx, ny); let d = jag(); if (r() < 0.012) d -= 3 + r() * 5; x += nx / l * d; y += ny / l * d; pts.push([x, y]); } };
  const R = 7;   // 角的圓
  side(M + R, M, W - M - R, M, 220); side(W - M, M + R, W - M, H - M - R, 300); side(W - M - R, H - M, M + R, H - M, 220); side(M, H - M - R, M, M + R, 300);
  g.fillStyle = '#fff'; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

export function makeSheet(front, renderer, seed = 1, topo = null) {
  // 正面貼圖用另一張畫布：底圖＋紅筆記號疊在上面（記號變了才重畫）
  const live = document.createElement('canvas'); live.width = PW; live.height = PH; live.getContext('2d').drawImage(front, 0, 0);
  const tex = new THREE.CanvasTexture(live); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const btex = new THREE.CanvasTexture(backCanvas(front, seed)); btex.colorSpace = THREE.SRGBColorSpace; btex.anisotropy = tex.anisotropy;
  // topo：Blender 模擬用的網格（頂點順序、UV、三角形）；有的話用它，播模擬時才對得上
  let geo;
  if (topo) {
    geo = new THREE.BufferGeometry(); const n = topo.nv, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (topo.uv[i * 2] - 0.5) * SW; pos[i * 3 + 1] = (topo.uv[i * 2 + 1] - 0.5) * SH; }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(topo.uv), 2)); geo.setIndex(topo.index);
    geo.computeVertexNormals();
  } else geo = new THREE.PlaneGeometry(SW, SH, NX, NY);
  const base = geo.attributes.position.array.slice();
  const [nm, rm] = crumpleFor(seed), am = edgeAlpha(seed);
  const NS = 0.18;  // 皺的深淺：參考海報（Penthaus）幾乎沒皺，只留一點點紙面起伏
  const fm = new THREE.MeshStandardMaterial({ map: tex, roughness: 1, roughnessMap: rm, metalness: 0, normalMap: nm, normalScale: new THREE.Vector2(NS, NS), alphaMap: am, alphaTest: 0.5, side: THREE.FrontSide });
  const bm = new THREE.MeshStandardMaterial({ map: btex, roughness: 1, roughnessMap: rm, metalness: 0, normalMap: nm, normalScale: new THREE.Vector2(NS, -NS), alphaMap: am, alphaTest: 0.5, side: THREE.BackSide });
  const fMesh = new THREE.Mesh(geo, fm), bMesh = new THREE.Mesh(geo, bm);
  for (const m of [fMesh, bMesh]) { m.castShadow = true; m.receiveShadow = true; }
  const group = new THREE.Group(); group.add(fMesh, bMesh);
  const r = rng(seed), ph = [r() * 6, r() * 6, r() * 6, r() * 6];
  // d：彎曲參數（每格由動畫設定）
  const d = { curlX: 0, curlY: 0, flutter: 0, fspeed: 1, peel: 0, peelU: 0.5, peelV: -0.5, crease: 0.012, twist: 0, t: 0 };
  function deform(time) {
    const p = geo.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      const x = base[i], y = base[i + 1], u = x / SW, v = y / SH;                 // -0.5～0.5
      let z = d.curlX * (u * u - 1 / 12) * 1.2 + d.curlY * (v * v - 1 / 12) * 1.2 + d.twist * u * v * 1.4;
      // 抖動：幾個方向不同的波，越靠邊越大（中間被空氣撐著比較穩）
      const edge = 0.25 + Math.min(1, Math.abs(u) * 1.6 + Math.abs(v) * 1.1);
      const T = time * d.fspeed;
      z += d.flutter * edge * (Math.sin(u * 7.1 + v * 2.3 - T * 6.3 + ph[0]) * 0.55 + Math.sin(v * 9.3 - u * 3.1 - T * 8.7 + ph[1]) * 0.3 + Math.sin((u + v) * 13 - T * 12.5 + ph[2]) * 0.15);
      // 角落被風掀起：離那個角越近抬越高（二次方，像紙自然翹起）
      if (d.peel) { const du = (u - d.peelU), dv = (v - d.peelV), dist = Math.hypot(du * 1.0, dv * 0.75), k = Math.max(0, 1 - dist / 0.85); z += d.peel * k * k * 0.55; }
      // 對摺過的紙：摺線那裡微微隆起
      z += d.crease * (0.5 - Math.abs(u)) * 0.6 + d.crease * (0.5 - Math.abs(v)) * 0.25;
      p[i] = x; p[i + 1] = y; p[i + 2] = z;
    }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
  }
  // 播 Blender 的布料模擬（世界座標）：frames＝Float32Array（每格 nv*3），f＝第幾格（可以有小數）
  //   toRest：0～1，往「停好的樣子」（group 的 rest 矩陣 × 現在的微彎）混過去——模擬的頭尾接到程式動畫不會跳
  const _v = new THREE.Vector3();
  function playSim(frames, nv, f, toRest, restMatrix, time) {
    deform(time);                                            // 先算出停好時的形狀（本地座標）
    const p = geo.attributes.position.array, nf = frames.length / (nv * 3);
    const f0 = Math.max(0, Math.min(nf - 1, Math.floor(f))), f1 = Math.min(nf - 1, f0 + 1), a = Math.max(0, Math.min(1, f - f0));
    const o0 = f0 * nv * 3, o1 = f1 * nv * 3;
    for (let i = 0; i < nv; i++) {
      const j = i * 3;
      _v.set(p[j], p[j + 1], p[j + 2]).applyMatrix4(restMatrix);
      const sx = frames[o0 + j] + (frames[o1 + j] - frames[o0 + j]) * a, sy = frames[o0 + j + 1] + (frames[o1 + j + 1] - frames[o0 + j + 1]) * a, sz = frames[o0 + j + 2] + (frames[o1 + j + 2] - frames[o0 + j + 2]) * a;
      p[j] = sx + (_v.x - sx) * toRest; p[j + 1] = sy + (_v.y - sy) * toRest; p[j + 2] = sz + (_v.z - sz) * toRest;
    }
    group.position.set(0, 0, 0); group.rotation.set(0, 0, 0); group.updateMatrixWorld(true);
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
  }
  return {
    group, front: fMesh, d, deform, playSim, live, tex, baseArt: front,
    // 重畫正面：底圖＋記號（draw(g) 畫記號）
    redraw(draw) { const g = live.getContext('2d'); g.drawImage(this.baseArt, 0, 0); if (draw) draw(g); tex.needsUpdate = true; },
    setArt(c) { this.baseArt = c; this.redraw(); },
  };
}
