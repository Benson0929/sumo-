// 連擊標誌（2026-12-08 使用者）：連續打中 3 下以上，畫面兩側固定位置跳出「3 COMBOS」（玩家一左上、玩家二右上）
//   樣式（使用者選 A）：Cinzel、白色、小、字距拉開——跟警告卡的 SUMO / 77 同一套字（dev/combo_dirs.jpg）
//   試過被否決：Maelstrom、Bluu Next 紫煙版、LED 點陣、雜誌圖說
//   每打中一下數字輕輕放大再縮回；連擊斷掉（隔超過 1.5 秒、被擋、被彈反）就淡出
//   計數在 game/combo.js（f.combo），這裡只負責畫（一般 HTML 文字，幾乎不花效能）
if (!document.querySelector('link[href*="family=Cinzel"]')) {
  const fl = document.createElement('link'); fl.rel = 'stylesheet';
  fl.href = 'https://fonts.googleapis.com/css2?family=Cinzel:wght@400&display=block'; document.head.appendChild(fl);
}
const st = document.createElement('style');
st.textContent = `
#combo .cb { position: fixed; top: 7vh; display: flex; align-items: baseline; gap: .9vw; color: #fff; font-family: Cinzel, "Trajan Pro", "Times New Roman", serif; font-weight: 400;
  text-shadow: 0 0 6px rgba(0,0,0,.6); opacity: 0; transition: opacity .45s ease-out; pointer-events: none; z-index: 5; }
#combo .cb.left { left: 4vw; } #combo .cb.right { right: 4vw; }
#combo .cb.on { opacity: 1; transition: opacity .08s; }
#combo .n { font-size: clamp(44px, 7.5vh, 96px); line-height: 1; display: inline-block; transform-origin: 50% 80%; }
#combo .t { font-size: clamp(11px, 1.75vh, 22px); letter-spacing: .45em; margin-right: -.45em; }
#combo .n.pop { animation: cbpop .22s ease-out; }
@keyframes cbpop { 0% { transform: scale(1.18); } 100% { transform: scale(1); } }`;
document.head.appendChild(st);

let fighters = [], root = null;
const badges = new Map();
export function bindCombo(o) {
  fighters = o.fighters;
  root = document.createElement('div'); root.id = 'combo';
  document.body.appendChild(root);
}
function badgeOf(f) {
  let b = badges.get(f); if (b) return b;
  const el = document.createElement('div'); el.className = 'cb ' + (fighters.indexOf(f) % 2 === 0 ? 'left' : 'right');
  el.innerHTML = '<span class="n"></span><span class="t">COMBOS</span>';
  root.appendChild(el);
  b = { el, n: el.firstChild, shown: 0, seq: -1, on: false }; badges.set(f, b); return b;
}
export function updateCombo() {
  if (!root) return;
  for (const f of fighters) {
    const c = f.combo, on = !!(c && c.n >= 3), b = badges.get(f) || (on ? badgeOf(f) : null);
    if (!b) continue;
    if (on && c.n !== b.shown) { b.shown = c.n; b.n.textContent = c.n; }
    if (on && c.seq !== b.seq) { b.seq = c.seq; b.n.classList.remove('pop'); void b.n.offsetWidth; b.n.classList.add('pop'); }   // 每打中一下：重播放大
    if (on !== b.on) { b.on = on; b.el.classList.toggle('on', on); }
  }
}
// 測試用：直接讓某個鬥士顯示 n 下（dev）
export function _debugShow(f, n) { f.combo = { n, t: 0, seq: (f.combo?.seq || 0) + 1, v: null }; updateCombo(); return badges.get(f); }
