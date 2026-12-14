// RYZEN 選角專用模型（?selhi）的法令紋（2026-12-14 使用者：「臉上的法令紋還是有點明顯，你可以進影片在用 three.js 修嗎」）
//   模型本身的凹槽在遊戲的頂光下照出深色線。做法：遮罩範圍裡的頂點法線換成「把凹槽抹平後」的方向 ——
//   遮罩外的法線固定不動，遮罩內一直跟鄰居平均（像在兩邊之間繃一層膜），凹槽兩側的明暗就接成平順的漸層。
//   只改打光用的法線，形狀（輪廓）、貼圖都不動；載入時算一次。?face=off 關掉對照
//   遮罩：UV 空間的灰階圖（character_src/ryzen_v2/select/head_nlmask.png，Blender 從原始高模算，鼻翼外側到嘴角外下方兩條，避開鼻子、人中、嘴唇）
import * as THREE from 'three';

export async function smoothFaceNormals(base, opt) {
  let mesh = null; base.traverse(o => { if (o.isSkinnedMesh && o.geometry.groups.length && (!mesh || o.geometry.attributes.position.count > mesh.geometry.attributes.position.count)) mesh = o; });
  if (!mesh) return null;
  const img = await new THREE.ImageLoader().loadAsync(opt.mask);
  const W = img.width, H = img.height, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0); const px = ctx.getImageData(0, 0, W, H).data;
  const g = mesh.geometry, pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, idx = g.index.array, N = pos.count;
  const sample = (u, v) => {   // 雙線性；UV 的 v 往上、圖片的列往下
    const x = u * W - 0.5, y = (1 - v) * H - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const at = (i, j) => (i < 0 || j < 0 || i >= W || j >= H) ? 0 : px[(j * W + i) * 4] / 255;
    return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
  };
  // 只看頭那一組（第 0 組）的三角形
  const g0 = g.groups.find(q => q.materialIndex === 0) || g.groups[0], T0 = g0.start, T1 = g0.start + g0.count;
  const m = new Float32Array(N), seen = new Uint8Array(N);
  for (let j = T0; j < T1; j++) { const i = idx[j]; if (seen[i]) continue; seen[i] = 1; m[i] = sample(uv.getX(i), uv.getY(i)); }
  // 用到的三角形：至少一個角在遮罩裡
  const tris = []; for (let j = T0; j < T1; j += 3) { const a = idx[j], b = idx[j + 1], c = idx[j + 2]; if (m[a] > 0 || m[b] > 0 || m[c] > 0) tris.push(a, b, c); }
  // 同一個位置的頂點（UV 接縫拆開的）當成同一點，抹平才不會在接縫斷開
  const key = new Map(), node = new Map(); let U = 0;
  const id = i => { let u = node.get(i); if (u !== undefined) return u; const k = Math.round(pos.getX(i) * 1e5) + ',' + Math.round(pos.getY(i) * 1e5) + ',' + Math.round(pos.getZ(i) * 1e5);
    u = key.get(k); if (u === undefined) { u = U++; key.set(k, u); } node.set(i, u); return u; };
  for (const i of tris) id(i);
  const n0 = new Float32Array(U * 3), mw = new Float32Array(U), cnt = new Float32Array(U);
  for (const [i, u] of node) { n0[u * 3] += nor.getX(i); n0[u * 3 + 1] += nor.getY(i); n0[u * 3 + 2] += nor.getZ(i); mw[u] = Math.max(mw[u], m[i]); cnt[u]++; }
  for (let u = 0; u < U; u++) { const o = u * 3, l = Math.hypot(n0[o], n0[o + 1], n0[o + 2]) || 1; n0[o] /= l; n0[o + 1] /= l; n0[o + 2] /= l; }
  const nb = Array.from({ length: U }, () => new Set());
  for (let t = 0; t < tris.length; t += 3) { const a = node.get(tris[t]), b = node.get(tris[t + 1]), c = node.get(tris[t + 2]); nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
  const adj = nb.map(s => Int32Array.from(s));
  // 膜：遮罩裡的點一直取鄰居平均（Jacobi），遮罩外的點不動
  let A = n0.slice(), B = n0.slice(); const free = []; for (let u = 0; u < U; u++) if (mw[u] > 0) free.push(u);
  for (let it = 0; it < (opt.iters || 400); it++) {
    for (const u of free) { let x = 0, y = 0, z = 0; for (const v of adj[u]) { x += A[v * 3]; y += A[v * 3 + 1]; z += A[v * 3 + 2]; }
      const l = Math.hypot(x, y, z) || 1; B[u * 3] = x / l; B[u * 3 + 1] = y / l; B[u * 3 + 2] = z / l; }
    const t = A; A = B; B = t;
  }
  // 混回去：遮罩強度 × k（邊緣自然接上原本的法線）
  const k = opt.k ?? 1; let moved = 0, maxDeg = 0;
  for (const [i, u] of node) {
    const w = Math.min(1, m[i] * k); if (w <= 0) continue;
    let x = nor.getX(i) * (1 - w) + A[u * 3] * w, y = nor.getY(i) * (1 - w) + A[u * 3 + 1] * w, z = nor.getZ(i) * (1 - w) + A[u * 3 + 2] * w;
    const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    const d = Math.acos(Math.min(1, x * nor.getX(i) + y * nor.getY(i) + z * nor.getZ(i))) * 180 / Math.PI; if (d > maxDeg) maxDeg = d;
    nor.setXYZ(i, x, y, z); moved++;
  }
  nor.needsUpdate = true;
  return { 頂點: moved, 點: U, 最大轉動: +maxDeg.toFixed(1) };
}
