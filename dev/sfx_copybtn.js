// 2026-12-16 使用者：「像這樣選一個音效，我應該要有一個可以複製的按鈕，我可以把它複製到某個角色的某一招上」
//   挑選頁（sfx_kai／kai2／kai3／azra／pick2）每張卡片加「複製」→ 存在 localStorage（同一台電腦、同一個 localhost 共用）
//   → 音效管理頁（sfx_board.html）表格裡每一格出現「貼上」，選用在哪、給誰，按「加上並儲存」
const CLIP_KEY = 'sumo_sfx_clip_v1';
const PAGES = { 'sfx_kai.html': 'KAI 1', 'sfx_kai2.html': 'KAI 2', 'sfx_kai3.html': 'KAI 3', 'sfx_azra.html': 'AZRA', 'sfx_corvus.html': 'CORVUS', 'sfx_ryzen.html': 'RYZEN', 'sfx_bulk.html': 'BULK', 'sfx_bulk2.html': 'BULK 2', 'sfx_pick2.html': '共用音效 第二版' };
const page = PAGES[location.pathname.split('/').pop()] || document.title;
const css = document.createElement('style');
css.textContent = `.card .btns button{white-space:nowrap;flex:none} .card .btns select{min-width:0;flex:1 1 auto}
.card button.cpy{margin-left:auto}
.card button.cpy.done{background:#d8261b;border-color:#d8261b;color:#fff}
#cpyToast{position:fixed;left:50%;top:14px;transform:translateX(-50%);background:#000;border:1px solid #d8261b;color:#fff;padding:9px 14px;font-size:14px;z-index:99;display:none;max-width:90vw}
#cpyToast a{color:#fff;margin-left:10px}`;
document.head.appendChild(css);
const toast = document.createElement('div'); toast.id = 'cpyToast'; document.body.appendChild(toast);
let tt = 0;
function mark() {   // 現在複製的是哪一張（別的分頁複製了別的也會跟著變）
  let c = null; try { c = JSON.parse(localStorage.getItem(CLIP_KEY) || 'null'); } catch (e) {}
  for (const b of document.querySelectorAll('.card button.cpy')) { const on = !!c && c.src === b.dataset.src; b.classList.toggle('done', on); b.textContent = on ? '已複製' : '複製'; }
}
for (const card of document.querySelectorAll('.card')) {
  const au = card.querySelector('audio'), row = card.querySelector('.btns'); if (!au || !row) continue;
  const num = card.dataset.n || card.dataset.k || '';
  const path = decodeURIComponent(new URL(au.getAttribute('src'), location.href).pathname);
  const src = path.slice(path.indexOf('/dev/') + 1);   // 例如 dev/_sfx_lib3/512471.mp3（線上網址前面多一段 /sumo-/，要拿掉）
  const sp = card.querySelectorAll('.src span'), name = sp.length ? sp[sp.length - 1].textContent.trim() : '';
  const b = document.createElement('button'); b.className = 'cpy'; b.textContent = '複製'; b.dataset.src = src;
  b.title = '複製這個聲音，到音效管理頁某個角色某一招的格子按「貼上」';
  row.appendChild(b);
  b.addEventListener('click', e => {
    e.stopPropagation();   // 點卡片會播放，按複製不要播
    const sel = card.querySelector('select'), use = sel && sel.selectedIndex > 0 ? sel.value : (card.dataset.use || '');   // data-use：這張卡片所在那一區的動作（CORVUS 頁）
    const sec = /^\d+/.test(num) && card.dataset.k ? +num.match(/^\d+/)[0] : null;   // 共用音效頁：第幾題
    const label = `${page} ${card.dataset.k ? card.dataset.k : num} ${name}`.trim();
    localStorage.setItem(CLIP_KEY, JSON.stringify({ src, label, page, n: num, use, sec, t: Date.now() }));
    mark();
    toast.innerHTML = `已複製「${label.replace(/</g, '&lt;')}」→ 到音效管理頁，在某個角色某一招那一格按「貼上」<a href="sfx_board.html" target="sfx_board">打開音效管理頁</a>`;
    toast.style.display = 'block'; clearTimeout(tt); tt = setTimeout(() => toast.style.display = 'none', 4500);
  });
}
mark();
addEventListener('storage', e => { if (e.key === CLIP_KEY) mark(); });
