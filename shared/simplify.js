// 減面：只減少三角形（改索引），貼圖座標、法線、骨架權重全部沿用原本的
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptSimplifier } from 'https://cdn.jsdelivr.net/npm/meshoptimizer@0.22.0/meshopt_simplifier.module.js';

// 回傳簡化後的新幾何（原本的不動）。ratio = 留下的三角形比例
export async function simplifyGeometry(src, ratio, lockBorder = true) {
  await MeshoptSimplifier.ready;
  const g = src.index ? src.clone() : mergeVertices(src, 1e-6);
  const pos = g.attributes.position.array, idx = new Uint32Array(g.index.array);
  const groups = g.groups.length ? g.groups : [{ start: 0, count: idx.length, materialIndex: 0 }];
  const out = [], newGroups = [];
  for (const gr of groups) {   // 多材質：每個材質區塊分開簡化
    const sub = idx.slice(gr.start, gr.start + gr.count);
    const t = Math.floor(sub.length * ratio / 3) * 3;
    const [res] = MeshoptSimplifier.simplify(sub, pos, 3, t, 1, lockBorder ? ['LockBorder'] : []);
    newGroups.push({ start: out.length, count: res.length, materialIndex: gr.materialIndex });
    for (const v of res) out.push(v);
  }
  g.setIndex(out); g.clearGroups(); for (const gr of newGroups) g.addGroup(gr.start, gr.count, gr.materialIndex);
  return g;
}

// 整個模型裡的網格都換成簡化版（同一份幾何只算一次）
export async function simplifyModel(root, ratio) {
  const meshes = [], done = new Map(); root.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    if (!done.has(o.geometry)) done.set(o.geometry, await simplifyGeometry(o.geometry, ratio));
    o.geometry = done.get(o.geometry);
  }
}
