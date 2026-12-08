// 調色控制器（2026-12-06 使用者）：按 C 開關（或網址加 ?color）
//   只放跟顏色、光影有關的數值；拉了馬上看到。調好按「複製數值」貼給 Claude，就能寫回預設值
import { P, DEFAULTS, GROUPS } from '../game/params.js';

const KEYS = [
  ['擂台顏色', ['tatamiTone', 'fxHue', 'fxSat']],
  ['明暗', ['fxCon', 'fxBri', 'boxLight', 'boxAmbient', 'boxWarm']],
  ['光影氛圍', ['rimLight', 'f1Rim', 'haze', 'dust', 'hiGlow', 'hiT']],
  ['質感', ['tatamiBump', 'fxGrain', 'fxVig']],
  ['打擊', ['slash', 'armGhost', 'ripple']],
];

export function initColorPanel() {
  const spec = {};
  for (const [, g] of GROUPS) Object.assign(spec, g);
  const el = document.createElement('div'); el.id = 'colorPanel';
  el.style.cssText = 'position:fixed;left:16px;top:16px;width:250px;max-height:calc(100% - 190px);overflow-y:auto;box-sizing:border-box;z-index:30;background:rgba(12,12,12,.9);border:1px solid #333;border-radius:8px;padding:12px 14px;font:12px/1.4 -apple-system,"PingFang TC",sans-serif;color:#ddd;display:none;user-select:none';
  let html = '<div style="display:flex;justify-content:space-between;margin-bottom:6px;font-weight:600"><span>調色控制器</span><span style="opacity:.5;font-weight:400">C 關閉</span></div>';
  for (const [title, keys] of KEYS) {
    html += `<div style="margin:8px 0 2px;color:#d8382c;font-size:11px;letter-spacing:.08em">${title}</div>`;
    for (const k of keys) {
      const s = spec[k]; if (!s) continue;
      const [label, min, max, step] = s;
      html += `<label style="display:block;margin:4px 0 0"><div style="display:flex;justify-content:space-between;gap:8px"><span style="opacity:.8">${label}</span><b data-v="${k}" style="font-weight:500;font-variant-numeric:tabular-nums">${P[k]}</b></div>
        <input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${P[k]}" style="width:100%;accent-color:#d8382c"></label>`;
    }
  }
  html += '<div style="display:flex;gap:6px;margin-top:12px"><button data-act="copy" style="flex:1">複製數值</button><button data-act="reset" style="flex:1">還原預設</button></div><div data-msg style="opacity:.6;margin-top:6px;min-height:1em"></div>';
  el.innerHTML = html; document.body.appendChild(el);

  const all = KEYS.flatMap(([, k]) => k).filter(k => spec[k]);
  const sync = () => all.forEach(k => { el.querySelector(`[data-k="${k}"]`).value = P[k]; el.querySelector(`[data-v="${k}"]`).textContent = P[k]; });
  el.addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; P[k] = +e.target.value; el.querySelector(`[data-v="${k}"]`).textContent = P[k]; });
  // 拉桿上按方向鍵不要讓角色跟著動
  el.addEventListener('keydown', e => e.stopPropagation());
  el.addEventListener('click', async e => {
    const act = e.target.dataset.act, msg = el.querySelector('[data-msg]');
    if (act === 'copy') {
      const txt = all.map(k => `${k}: ${P[k]}`).join(', ');
      try { await navigator.clipboard.writeText(txt); msg.textContent = '已複製，貼給 Claude 就能存成預設'; } catch (err) { msg.textContent = txt; }
    } else if (act === 'reset') { all.forEach(k => { P[k] = DEFAULTS[k]; }); sync(); msg.textContent = '已還原'; }
  });
  const toggle = on => { el.style.display = (on ?? el.style.display === 'none') ? '' : 'none'; if (el.style.display === '') sync(); };
  addEventListener('keydown', e => { if (e.code === 'KeyC' && !e.repeat && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) toggle(); });
  if (new URLSearchParams(location.search).has('color')) toggle(true);
}
