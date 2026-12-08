// 撞擊草稿的調整面板（opening.html?draft）：2026-12-03 使用者要自己調角色撞螢幕、玻璃碎裂的動作，之後當 Runway 影片轉影片的底稿
//   每個滑桿放開就把數字寫進網址、從頭重播；按 H 藏起面板（錄影時用）
const ITEMS = [
  ['hx', '撞擊點・左右', 0.05, 0.95, 0.01, 0.22],
  ['hy', '撞擊點・上下', 0.1, 0.9, 0.01, 0.5],
  ['far', '從多遠飛來（公尺）', 6, 80, 1, 60],
  ['fly', '飛行時間（秒）', 0.3, 3, 0.05, 1.5],
  ['turns', '翻滾圈數', 0, 5, 0.25, 0.75],
  ['size', '撞上時角色大小', 0.3, 1.5, 0.05, 0.6],
  ['hold', '裂痕變大到碎開（秒）', 0.05, 5, 0.05, 1],
  ['shards', '碎片飛散時間（秒）', 1.5, 8, 0.1, 4.5],
  ['speed', '碎片飛散速度', 0.3, 3, 0.1, 1],
  ['pre', '開頭黑畫面停留（秒）', 0, 4, 0.1, 0.8],
  ['slow', '慢動作倍數', 1, 8, 0.5, 1],
];

export function initImpactPanel() {
  const Q = new URLSearchParams(location.search);
  const st = document.createElement('style');
  st.textContent = `
#imp-panel { position: fixed; top: 12px; right: 12px; z-index: 60; width: 260px; max-height: calc(100vh - 24px); overflow: auto; box-sizing: border-box;
  background: rgba(20,20,20,.88); color: #ddd; font: 12px/1.4 -apple-system, "PingFang TC", sans-serif; padding: 12px; border-radius: 8px; }
#imp-panel h4 { margin: 0 0 8px; font-size: 13px; color: #fff; font-weight: 600; }
#imp-panel label { display: block; margin: 7px 0 2px; }
#imp-panel label span { float: right; color: #fff; font-variant-numeric: tabular-nums; }
#imp-panel input[type=range] { width: 100%; margin: 0; }
#imp-panel .row { display: flex; gap: 6px; margin-top: 10px; flex-wrap: wrap; }
#imp-panel button { flex: 1; background: #333; color: #eee; border: 1px solid #555; border-radius: 4px; padding: 5px 6px; font: inherit; cursor: pointer; }
#imp-panel button:hover { background: #444; }
#imp-panel .tip { color: #888; margin-top: 8px; }
#imp-panel textarea { width: 100%; box-sizing: border-box; margin-top: 6px; background: #111; color: #ccc; border: 1px solid #444; font: 11px/1.3 ui-monospace, Menlo, monospace; height: 44px; display: none; }`;
  document.head.appendChild(st);
  const box = document.createElement('div'); box.id = 'imp-panel';
  box.innerHTML = '<h4>撞擊草稿調整</h4>' + ITEMS.map(([k, name, lo, hi, step, def]) => {
    const v = Q.has(k) ? +Q.get(k) : def;
    return `<label>${name}<span id="imp-v-${k}">${v}</span></label><input type="range" data-k="${k}" min="${lo}" max="${hi}" step="${step}" value="${v}">`;
  }).join('') + `
    <label style="margin-top:10px"><input type="checkbox" id="imp-loop" ${Q.get('loop') === '0' ? '' : 'checked'}> 播完自動重播</label>
    <div class="row"><button id="imp-replay">重播</button><button id="imp-reset">還原預設</button><button id="imp-copy">複製參數</button></div>
    <textarea id="imp-out" readonly></textarea>
    <div class="tip">滑桿放開就會從頭重播。按 H 藏起／打開面板。</div>`;
  document.body.appendChild(box);

  const go = () => { location.search = Q.toString(); };
  for (const r of box.querySelectorAll('input[type=range]')) {
    r.addEventListener('input', () => { document.getElementById('imp-v-' + r.dataset.k).textContent = r.value; });
    r.addEventListener('change', () => { Q.set(r.dataset.k, r.value); go(); });
  }
  document.getElementById('imp-loop').addEventListener('change', e => { if (e.target.checked) Q.delete('loop'); else Q.set('loop', '0'); history.replaceState(null, '', '?' + Q.toString()); });
  document.getElementById('imp-replay').addEventListener('click', go);
  document.getElementById('imp-reset').addEventListener('click', () => { location.search = '?draft'; });
  document.getElementById('imp-copy').addEventListener('click', () => {
    const out = document.getElementById('imp-out'), txt = ITEMS.map(([k, name, , , , def]) => `${name}：${Q.has(k) ? Q.get(k) : def}`).join('\n');
    out.style.display = 'block'; out.value = txt; out.select();
    try { navigator.clipboard.writeText(txt); } catch (_) {}
  });
  addEventListener('keydown', e => { if (e.key === 'h' || e.key === 'H') box.style.display = box.style.display === 'none' ? '' : 'none'; });
  // 播完：要不要自動重播
  return { done() { if (document.getElementById('imp-loop').checked) setTimeout(go, 800); } };
}
