// 選單的兩張紙（2026-12-03 使用者：電梯開門後，紙被風吹到鏡頭前讓玩家選）
//   第一張＝模式（照 Kendrick Lamar 拼貼海報：黑白、手寫註記、底片邊碼；四塊先不放照片）
//   第二張＝選角（照 Penthaus Calling 海報：九格大頭照、下面襯線大標題）
//   美術規則：只用黑、白（紙）、擂台紅；紅色只用在「選到」的記號（紅筆圈、紅字）
//   畫法：紙底（纖維、斑、摺痕）一次畫好存起來；選取記號另外疊上去，變了才重畫

export const PW = 1536, PH = 2172;              // 紙的貼圖大小（A 系列 1:1.414）
export const RED = '#b3191c';                   // 擂台紅（紅筆）
const INK = '#141414';
export const FONTS = {
  serif: '"EB Garamond", "Times New Roman", serif',
  hand: '"Covered By Your Grace", "Comic Sans MS", cursive',
  mono: '"IBM Plex Mono", Menlo, monospace',
};
export async function loadFonts() {
  const l = document.createElement('link'); l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Covered+By+Your+Grace&family=EB+Garamond:ital,wght@0,400;0,500;1,400&family=IBM+Plex+Mono:wght@400;500&display=block';
  document.head.appendChild(l);
  await new Promise(r => { l.onload = r; l.onerror = r; setTimeout(r, 4000); });
  await Promise.all(['400 40px "EB Garamond"', 'italic 400 40px "EB Garamond"', '500 40px "EB Garamond"', '40px "Covered By Your Grace"', '400 40px "IBM Plex Mono"'].map(f => document.fonts.load(f).catch(() => {})));
}

// 固定亂數（每次畫出來一樣）
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// ---------- 紙底：米白新聞紙、纖維、不均勻的斑、邊緣微暗、對摺痕 ----------
function paperBase(g, seed, tone = [233, 231, 225]) {
  const r = rng(seed);
  g.fillStyle = `rgb(${tone})`; g.fillRect(0, 0, PW, PH);
  // 大片不均勻（紙漿、受潮）
  for (let i = 0; i < 26; i++) {
    const x = r() * PW, y = r() * PH, rad = 200 + r() * 700, d = r() < 0.5 ? 0 : 255, a = 0.015 + r() * 0.03;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(${d},${d},${d * 0.95},${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // 纖維：很短的細線
  for (let i = 0; i < 9000; i++) {
    const x = r() * PW, y = r() * PH, a = r() * Math.PI, l = 2 + r() * 9, d = r() < 0.5 ? 70 : 255;
    g.strokeStyle = `rgba(${d},${d},${d},${0.03 + r() * 0.06})`; g.lineWidth = 0.6 + r() * 0.8;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  // 細顆粒
  const id = g.getImageData(0, 0, PW, PH), p = id.data;
  for (let i = 0; i < p.length; i += 4) { const n = (r() - 0.5) * 9; p[i] += n; p[i + 1] += n; p[i + 2] += n; }
  g.putImageData(id, 0, 0);
  // 邊緣微暗（舊紙）
  const e = g.createRadialGradient(PW / 2, PH / 2, PH * 0.35, PW / 2, PH / 2, PH * 0.78);
  e.addColorStop(0, 'rgba(60,50,30,0)'); e.addColorStop(1, 'rgba(60,50,30,0.16)'); g.fillStyle = e; g.fillRect(0, 0, PW, PH);
  // 對摺痕（橫的一道、直的一道）：一邊亮一邊暗
  const crease = (horiz, at) => {
    for (const [o, c] of [[-3, 'rgba(0,0,0,0.07)'], [0, 'rgba(0,0,0,0.12)'], [2, 'rgba(255,255,255,0.35)'], [5, 'rgba(255,255,255,0.12)']]) {
      g.fillStyle = c; if (horiz) g.fillRect(0, at + o, PW, 2); else g.fillRect(at + o, 0, 2, PH);
    }
  };
  crease(true, PH * 0.5); crease(false, PW * 0.5);
}

// ---------- 墨：印刷的字不會完美，墨有斑駁 ----------
function inkRough(c, seed, amt = 0.35) {
  const g = c.getContext('2d'), r = rng(seed);
  g.save(); g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 26000 * amt; i++) { g.fillStyle = `rgba(0,0,0,${0.25 + r() * 0.6})`; const s = 0.6 + r() * 1.6; g.fillRect(r() * c.width, r() * c.height, s, s); }
  g.restore();
}
// 影印的髒點、飛濺
function grime(g, seed, n = 1) {
  const r = rng(seed);
  for (let i = 0; i < 260 * n; i++) {   // 散落的小黑點（越靠邊越多）
    let x = r() * PW, y = r() * PH; if (r() < 0.6) { if (r() < 0.5) x = r() < 0.5 ? r() * 90 : PW - r() * 90; else y = r() < 0.5 ? r() * 90 : PH - r() * 90; }
    g.fillStyle = `rgba(20,20,20,${0.25 + r() * 0.6})`; g.beginPath(); g.ellipse(x, y, 0.8 + r() * 3.2, 0.8 + r() * 2.4, r() * 3, 0, 7); g.fill();
  }
  for (let k = 0; k < 4 * n; k++) {     // 墨水噴濺：一團小點
    const cx = r() < 0.5 ? r() * 200 + 30 : PW - r() * 200 - 30, cy = r() * PH;
    for (let i = 0; i < 40; i++) { const a = r() * 7, d = Math.pow(r(), 2) * 70; g.fillStyle = `rgba(15,15,15,${0.3 + r() * 0.6})`; g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0.6 + r() * (d < 10 ? 6 : 2.4), 0, 7); g.fill(); }
  }
  for (let k = 0; k < 3 * n; k++) {     // 影印機的刮痕（長長一條淡灰）
    const y = r() * PH; g.strokeStyle = `rgba(30,30,30,${0.05 + r() * 0.07})`; g.lineWidth = 1 + r() * 2;
    g.beginPath(); g.moveTo(r() * PW * 0.3, y); g.lineTo(PW * (0.6 + r() * 0.4), y + (r() - 0.5) * 30); g.stroke();
  }
}

// 手寫字：一個字一個字畫，每個字稍微歪一點、大小不一，像真的用麥克筆寫
export function hand(g, text, x, y, size, { color = INK, rot = 0, seed = 1, spread = 1, align = 'left' } = {}) {
  const r = rng(seed); g.save(); g.translate(x, y); g.rotate(rot);
  g.font = `${size}px ${FONTS.hand}`; g.fillStyle = color; g.textBaseline = 'alphabetic';
  let w = 0; const ws = [...text].map(ch => { const m = g.measureText(ch).width * spread; w += m; return m; });
  let cx = align === 'center' ? -w / 2 : align === 'right' ? -w : 0;
  [...text].forEach((ch, i) => {
    g.save(); g.translate(cx, (r() - 0.5) * size * 0.06); g.rotate((r() - 0.5) * 0.08);
    const s = 1 + (r() - 0.5) * 0.08; g.scale(s, s); g.fillText(ch, 0, 0);
    g.globalAlpha = 0.35; g.fillText(ch, 0.8, 0.4); g.restore();   // 筆劃稍粗、邊緣不齊
    cx += ws[i];
  });
  g.restore(); return w;
}
// 多行手寫
function handLines(g, lines, x, y, size, o = {}) { lines.forEach((t, i) => hand(g, t, x, y + i * size * 1.02, size, { ...o, seed: (o.seed || 1) + i * 7 })); }

// =====================================================================
// 第一張：模式（拼貼）
// =====================================================================
// 四塊的位置（紙的貼圖座標；中心、寬高、旋轉）——點擊判定也用這個
export const MODES = [
  { id: 'practice', name: 'PRACTICE', no: '01', cx: 520, cy: 690, w: 760, h: 560, rot: -0.04,
    note: ['the sandbag', 'never hits back'], nx: 150, ny: 1060, nrot: -0.05, cap: 'FLOOR B2 · SOLO', tape: [[-0.42, -0.5, -0.5], [0.4, -0.5, 0.35]] },
  { id: '1v1', name: '1 VS 1', no: '02', cx: 1150, cy: 560, w: 600, h: 460, rot: 0.055,
    note: ['loser takes', 'the stairs'], nx: 1130, ny: 900, nrot: 0.04, cap: 'FLOOR B7 · 2 PLAYERS', tape: [[0.02, -0.52, 0.06]] },
  { id: '4p', name: '4 PLAYERS', no: '03', cx: 590, cy: 1420, w: 660, h: 500, rot: 0.03,
    note: ['max load:', '4 persons'], nx: 170, ny: 1760, nrot: -0.03, cap: 'FLOOR B9 · 4 PLAYERS', tape: [[-0.45, 0.48, 0.5]] },
  { id: 'settings', name: 'SETTINGS', no: '04', cx: 1150, cy: 1290, w: 500, h: 380, rot: -0.06,
    note: ['adjust before', 'stepping in'], nx: 1030, ny: 1580, nrot: 0.03, cap: 'MAINTENANCE', tape: [[0.42, -0.5, 0.6]] },
];
// 半透明紙膠帶（兩端撕過的鋸齒）
function tape(g, x, y, w, h, rot, seed) {
  const r = rng(seed); g.save(); g.translate(x, y); g.rotate(rot);
  g.beginPath(); g.moveTo(-w / 2, -h / 2);
  for (let i = 0; i <= 8; i++) g.lineTo(-w / 2 + (w * i) / 8, -h / 2 + (r() - 0.5) * 4);
  for (let i = 0; i <= 6; i++) g.lineTo(w / 2 + (r() - 0.5) * 10, -h / 2 + (h * i) / 6);
  for (let i = 8; i >= 0; i--) g.lineTo(-w / 2 + (w * i) / 8, h / 2 + (r() - 0.5) * 4);
  for (let i = 6; i >= 0; i--) g.lineTo(-w / 2 + (r() - 0.5) * 10, -h / 2 + (h * i) / 6);
  g.closePath();
  g.fillStyle = 'rgba(214,210,196,0.72)'; g.fill();
  g.strokeStyle = 'rgba(120,115,100,0.25)'; g.lineWidth = 1.2; g.stroke();
  g.globalAlpha = 0.18; for (let i = 0; i < 40; i++) { g.fillStyle = r() < 0.5 ? '#fff' : '#777'; g.fillRect((r() - 0.5) * w, (r() - 0.5) * h, 2 + r() * 10, 1); }
  g.restore();
}
// 手畫箭頭（從註記指向照片）
function arrow(g, x0, y0, x1, y1, seed, color = INK) {
  const r = rng(seed); g.save(); g.strokeStyle = color; g.lineWidth = 4.2; g.lineCap = 'round'; g.lineJoin = 'round';
  const mx = (x0 + x1) / 2 + (r() - 0.5) * 60, my = (y0 + y1) / 2 + (r() - 0.5) * 60;
  g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1, y1); g.stroke();
  const a = Math.atan2(y1 - my, x1 - mx), L = 22;
  g.beginPath(); g.moveTo(x1 - Math.cos(a - 0.5) * L, y1 - Math.sin(a - 0.5) * L); g.lineTo(x1, y1); g.lineTo(x1 - Math.cos(a + 0.45) * L * 0.9, y1 - Math.sin(a + 0.45) * L * 0.9); g.stroke();
  g.restore();
}
// 一張「沖洗出來的照片」：白邊＋陰影＋裡面黑色（還沒放照片：只有編號和模式名）
function print(g, m, seed) {
  const r = rng(seed);
  g.save(); g.translate(m.cx, m.cy); g.rotate(m.rot);
  const w = m.w, h = m.h, b = 22, bb = 64;        // 白邊（下面比較寬，放小字）
  // 陰影（照片貼在紙上，微微翹起）
  g.save(); g.shadowColor = 'rgba(0,0,0,0.28)'; g.shadowBlur = 26; g.shadowOffsetX = 6; g.shadowOffsetY = 10;
  g.fillStyle = '#f4f3ef'; g.fillRect(-w / 2, -h / 2, w, h + bb - b); g.restore();
  // 相紙的微光澤
  const sh = g.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2); sh.addColorStop(0, 'rgba(255,255,255,0.25)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.04)');
  g.fillStyle = sh; g.fillRect(-w / 2, -h / 2, w, h + bb - b);
  // 照片區：黑色、帶一點顆粒和漏光（之後換成真的照片）
  const iw = w - b * 2, ih = h - b * 2, ix = -iw / 2, iy = -h / 2 + b;
  const ph = cv(iw, ih), pg = ph.getContext('2d');
  const bg = pg.createLinearGradient(0, 0, iw * 0.3, ih); bg.addColorStop(0, '#2a2a2a'); bg.addColorStop(1, '#0c0c0c'); pg.fillStyle = bg; pg.fillRect(0, 0, iw, ih);
  const lk = pg.createRadialGradient(iw * (0.15 + r() * 0.7), ih * 0.1, 0, iw * 0.5, ih * 0.2, iw * 0.8); lk.addColorStop(0, 'rgba(255,255,255,0.10)'); lk.addColorStop(1, 'rgba(255,255,255,0)'); pg.fillStyle = lk; pg.fillRect(0, 0, iw, ih);
  const idd = pg.getImageData(0, 0, iw, ih), q = idd.data;
  for (let i = 0; i < q.length; i += 4) { const n = (r() - 0.5) * 22; q[i] += n; q[i + 1] += n; q[i + 2] += n; }
  pg.putImageData(idd, 0, 0);
  // 模式名（白色襯線大字）＋編號
  pg.fillStyle = '#ecebe6'; pg.textAlign = 'center'; pg.textBaseline = 'middle';
  let fs = 112; pg.font = `500 ${fs}px ${FONTS.serif}`; while (pg.measureText(m.name).width > iw * 0.82) { fs -= 4; pg.font = `500 ${fs}px ${FONTS.serif}`; }
  pg.fillText(m.name, iw / 2, ih * 0.54);
  pg.font = `400 26px ${FONTS.mono}`; pg.globalAlpha = 0.7; pg.fillText(m.no, iw / 2, ih * 0.27);
  pg.globalAlpha = 0.45; pg.textAlign = 'left'; pg.font = `400 17px ${FONTS.mono}`; pg.fillText('▸ ' + m.no + 'A', 16, ih - 20);
  g.drawImage(ph, ix, iy);
  // 白邊下方的小字（像相紙背印、沖印店字樣）
  g.fillStyle = 'rgba(30,30,30,0.55)'; g.font = `400 15px ${FONTS.mono}`; g.textBaseline = 'middle';
  g.fillText(m.cap, ix, h / 2 + (bb - b) / 2 - 4);
  g.textAlign = 'right'; g.fillText('-77SUMO LAB  ' + m.no, -ix, h / 2 + (bb - b) / 2 - 4);
  g.restore();
}
// 底片邊碼（照參考：上緣一排、右緣直排）
function filmEdge(g) {
  g.fillStyle = 'rgba(20,20,20,0.85)'; g.textBaseline = 'alphabetic';
  const top = (x, y) => { g.font = `500 30px ${FONTS.mono}`; g.fillText('-77SUMO 400', x, y); g.font = `400 20px ${FONTS.mono}`; g.fillText('90 F11.0   ×   B77/2 120', x + 150, y + 24); };
  top(70, 74); top(560, 74);
  g.save(); g.translate(PW - 50, 1120); g.rotate(Math.PI / 2); g.font = `400 20px ${FONTS.mono}`;
  ['90 F11.0', '×', 'B77/2 120', '', '77', '90 F11.0', '×', 'B77/2 120'].reduce((x, t) => { g.font = t === '77' ? `500 30px ${FONTS.mono}` : `400 20px ${FONTS.mono}`; g.fillText(t, x, 0); return x + g.measureText(t).width + 46; }, -420);
  g.restore();
}
export function drawModePage(seed = 11) {
  const c = cv(PW, PH), g = c.getContext('2d');
  paperBase(g, seed);
  // 墨層：先畫在另一張，再做斑駁、用 multiply 疊上紙
  const ink = cv(PW, PH), k = ink.getContext('2d');
  filmEdge(k);
  hand(k, '-77SUMO', 92, 250, 150, { rot: -0.09, seed: 5, spread: 0.92 });                         // 簽名式標題
  hand(k, 'floor -77, tonight', 1080, 200, 46, { rot: 0.05, seed: 9 });
  hand(k, 'N°77', 1290, 1010, 40, { rot: -0.2, seed: 13 });
  hand(k, 'DON\'T', 1340, 1780, 42, { rot: 0.12, seed: 17 }); hand(k, 'PUSH', 1350, 1824, 42, { rot: 0.12, seed: 19 });
  for (const m of MODES) handLines(k, m.note, m.nx, m.ny, 48, { rot: m.nrot, seed: m.no * 3 });
  hand(k, 'PICK ONE.  STEP IN.', PW / 2, 2030, 66, { seed: 23, align: 'center', spread: 1.05 });
  hand(k, '(no refunds)', PW / 2 + 260, 2085, 34, { seed: 29, rot: 0.03 });
  inkRough(ink, seed + 1, 0.25);
  g.save(); g.globalCompositeOperation = 'multiply'; g.drawImage(ink, 0, 0); g.restore();
  // 照片（壓在墨的上面，像後來貼上去的）＋膠帶
  MODES.forEach((m, i) => {
    print(g, m, seed * 10 + i);
    (m.tape || []).forEach(([tx, ty, tr], j) => {
      const c = Math.cos(m.rot), s = Math.sin(m.rot), lx = tx * m.w, ly = ty * m.h;
      tape(g, m.cx + lx * c - ly * s, m.cy + lx * s + ly * c, 150, 46, m.rot + tr, seed + i * 9 + j);
    });
  });
  // 箭頭（墨水，畫在照片上面一點點）
  const ink2 = cv(PW, PH), k2 = ink2.getContext('2d');
  arrow(k2, 360, 1030, 400, 985, 3); arrow(k2, 1240, 875, 1210, 815, 5); arrow(k2, 1110, 1560, 1130, 1500, 9);
  inkRough(ink2, seed + 3, 0.2);
  g.save(); g.globalCompositeOperation = 'multiply'; g.drawImage(ink2, 0, 0); g.restore();
  grime(g, seed + 2, 1);
  return c;
}

// =====================================================================
// 第二張：選角（九格大頭照）
// =====================================================================
export const GRID = { x0: 150, y0: 118, cols: 3, rows: 3, w: 380, h: 458, gx: 48, gy: 66 };
export function cellRect(i) { const c = i % 3, r = (i / 3) | 0; return { x: GRID.x0 + c * (GRID.w + GRID.gx), y: GRID.y0 + r * (GRID.h + GRID.gy), w: GRID.w, h: GRID.h }; }
// photos[i]：canvas（黑白大頭照）或 null（還沒有的角色＝TBA）
export function drawCastPage(photos, roster, seed = 31) {
  const c = cv(PW, PH), g = c.getContext('2d');
  paperBase(g, seed, [236, 235, 230]);
  const r = rng(seed + 5);
  for (let i = 0; i < 9; i++) {
    const R = cellRect(i), ph = photos[i];
    if (ph) { g.drawImage(ph, R.x, R.y, R.w, R.h); }
    else {   // 空位：灰背景（每格深淺、打光方向不同）、模糊的人形剪影（位置、大小、側身都不一樣）、TBA
      const tone = 150 + r() * 30, lx = R.x + R.w * (0.3 + r() * 0.4);
      const bg = g.createRadialGradient(lx, R.y + R.h * 0.35, 20, R.x + R.w / 2, R.y + R.h / 2, R.h * 0.8);
      bg.addColorStop(0, `rgb(${tone},${tone + 2},${tone + 3})`); bg.addColorStop(1, `rgb(${tone - 55},${tone - 52},${tone - 50})`); g.fillStyle = bg; g.fillRect(R.x, R.y, R.w, R.h);
      g.save(); g.beginPath(); g.rect(R.x, R.y, R.w, R.h); g.clip(); g.filter = `blur(${5 + r() * 6}px)`;
      const hx = R.x + R.w * (0.38 + r() * 0.24), hy = R.y + R.h * (0.36 + r() * 0.12), hs = 0.85 + r() * 0.35, tilt = (r() - 0.5) * 0.35;
      g.fillStyle = `rgba(30,32,34,${0.28 + r() * 0.2})`;
      g.beginPath(); g.ellipse(hx, hy, R.w * 0.15 * hs, R.h * 0.16 * hs, tilt, 0, 7); g.fill();
      g.beginPath(); g.ellipse(hx + (r() - 0.5) * 30, hy + R.h * 0.55 * hs, R.w * 0.45 * hs, R.h * 0.34 * hs, tilt * 0.5, Math.PI, 0); g.fill();
      g.restore();
      g.fillStyle = 'rgba(25,25,25,0.55)'; g.font = `400 22px ${FONTS.mono}`; g.textAlign = 'center'; g.fillText('TBA', R.x + R.w / 2, R.y + R.h - 26); g.textAlign = 'left';
      const idd = g.getImageData(R.x, R.y, R.w, R.h), q = idd.data;   // 照片顆粒
      for (let j = 0; j < q.length; j += 4) { const n = (r() - 0.5) * 16; q[j] += n; q[j + 1] += n; q[j + 2] += n; }
      g.putImageData(idd, R.x, R.y);
    }
    // 圖說（照參考：每張左下一個小編號）
    g.fillStyle = INK; g.font = `400 20px ${FONTS.serif}`; g.textBaseline = 'top';
    g.fillText('-77.0' + (i + 1), R.x, R.y + R.h + 12);
    if (roster[i]) { g.textAlign = 'right'; g.font = `italic 400 20px ${FONTS.serif}`; g.fillText(roster[i].tag, R.x + R.w, R.y + R.h + 12); g.textAlign = 'left'; }
  }
  // 下方：襯線大標題（置中）＋左下名單、日期
  const ink = cv(PW, PH), k = ink.getContext('2d'); k.fillStyle = INK; k.textAlign = 'center'; k.textBaseline = 'alphabetic';
  const y0 = GRID.y0 + 3 * (GRID.h + GRID.gy) + 60;
  k.font = `400 84px ${FONTS.serif}`; k.fillText('Floor −77 Presents', PW / 2, y0);
  k.font = `400 104px ${FONTS.serif}`; k.fillText('TONIGHT’S CARD', PW / 2, y0 + 100);
  k.font = `400 84px ${FONTS.serif}`; k.fillText('(Vol.1)', PW / 2, y0 + 188);
  k.textAlign = 'left'; k.font = `400 28px ${FONTS.serif}`;
  const ly = y0 + 250;
  roster.filter(Boolean).forEach((f, i) => k.fillText(f.line, GRID.x0, ly + i * 38));
  k.fillText('Dec 3, Floor −77', GRID.x0, ly + roster.filter(Boolean).length * 38 + 30);
  k.textAlign = 'right'; k.font = `500 19px ${FONTS.mono}`; k.globalAlpha = 0.8;
  k.fillText('ARROWS  ·  MOVE        J / ENTER  ·  PICK', PW - GRID.x0, ly + roster.filter(Boolean).length * 38 + 24);
  inkRough(ink, seed + 7, 0.18);
  g.save(); g.globalCompositeOperation = 'multiply'; g.drawImage(ink, 0, 0); g.restore();
  grime(g, seed + 9, 0.5);
  return c;
}

// =====================================================================
// 碎紙：舊傳單的一角（灰灰的小字欄位），被風吹過鏡頭前用
// =====================================================================
export function drawScrap(seed) {
  const c = cv(PW, PH), g = c.getContext('2d'), r = rng(seed);
  paperBase(g, seed, [228, 226, 219]);
  const ink = cv(PW, PH), k = ink.getContext('2d'); k.fillStyle = INK;
  // 大字標題的一部分（看不出寫什麼）
  k.font = `400 ${180 + r() * 80}px ${FONTS.serif}`; k.fillText(['−77', 'SUMO', 'FLOOR', 'VOL.'][(r() * 4) | 0], 90 + r() * 200, 300 + r() * 200);
  // 三欄假文字（細灰線）
  for (let col = 0; col < 3; col++) for (let y = 620; y < PH - 120; y += 34) {
    if (r() < 0.06) { y += 40; continue; }
    const x = 100 + col * 460, w = 400 * (y % 7 === 0 ? 0.6 : 0.9 + r() * 0.1);
    k.globalAlpha = 0.5 + r() * 0.3; k.fillRect(x, y, w, 9);
  }
  k.globalAlpha = 1; inkRough(ink, seed + 1, 0.4);
  g.save(); g.globalCompositeOperation = 'multiply'; g.drawImage(ink, 0, 0); g.restore();
  grime(g, seed + 2, 1.4);
  return c;
}

// =====================================================================
// 紅筆記號（疊在紙上）
// =====================================================================
// 紅筆圈：不封口、轉一圈多一點、線條粗細不一（prog 0→1 畫出來的進度）
export function redCircle(g, cx, cy, rx, ry, prog, seed = 1, width = 9) {
  const r = rng(seed), a0 = -2.2 + r() * 0.6, turns = 1.12 + r() * 0.1, N = 90;
  const n = Math.max(2, Math.floor(N * Math.min(1, prog)));
  const wob = [r(), r(), r()].map(v => v * 6);
  g.save(); g.strokeStyle = RED; g.lineCap = 'round'; g.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++) {   // 兩層：主線＋偏一點的淡線（麥克筆吃墨不均）
    g.globalAlpha = pass ? 0.35 : 0.9; g.lineWidth = width * (pass ? 0.6 : 1);
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const t = i / N, a = a0 + t * Math.PI * 2 * turns, grow = 1 + t * 0.07 + Math.sin(t * 7 + wob[0]) * 0.025;
      const x = cx + Math.cos(a) * rx * grow + (pass ? 3 : 0), y = cy + Math.sin(a) * ry * grow * (1 + Math.sin(t * 3 + wob[1]) * 0.03) + (pass ? 2 : 0);
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.stroke();
  }
  g.restore();
}
// 打勾＋底線（確定）
export function redTick(g, x, y, s, prog, seed = 3) {
  const r = rng(seed); g.save(); g.strokeStyle = RED; g.lineWidth = s * 0.11; g.lineCap = 'round'; g.lineJoin = 'round'; g.globalAlpha = 0.92;
  const p = Math.min(1, prog * 2), q = Math.max(0, Math.min(1, prog * 2 - 1));
  g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * 0.32 * p, y + s * 0.38 * p);
  if (q > 0) g.lineTo(x + s * 0.32 + s * 0.7 * q, y + s * 0.38 - s * (0.85 + r() * 0.1) * q);
  g.stroke(); g.restore();
}
