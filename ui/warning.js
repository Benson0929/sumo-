// 開場警告卡＋螢幕撞碎（2026-12-01 使用者）
//   警告卡：照使用者自己排的版面——白底、紅字；上面 SUMO / 77（古典襯線字），下面 WARNING 和四行英文內文
//   （美術規則例外：開場警告卡可以白底，只有這一頁；見記憶 sumo-art-direction）
//   按任意鍵（兼當「瀏覽器要先按一次鍵才能播聲音」）→ 螢幕像被人撞上去一樣從左上碎開 →
//   裂痕往外放射、壞掉的線條（只用紅、白、黑）流下來、黑色從撞擊點漫開 → 閃幾下 → 全黑 → onDone()
//   笑點：警告卡才說「請勿推擠」，下一秒螢幕就被撞破
const RED = '#b0393a';   // 使用者版面上的紅（磚紅）；要改成擂台紅 #d8261b 改這裡
const LINE_RED = '#d8261b', WHITE = '#f4f4f2', BLACK = '#000';

const css = `
#warn { position: fixed; inset: 0; z-index: 50; background: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; cursor: pointer; user-select: none; }
#warn .logo { font: 400 clamp(48px, 7.5vw, 104px)/1 Cinzel, "Trajan Pro", "Times New Roman", serif; color: ${RED}; letter-spacing: .16em; margin-right: -.16em; }
#warn .n77 { font: 400 clamp(26px, 3.6vw, 50px)/1 Cinzel, "Times New Roman", serif; color: ${RED}; letter-spacing: .22em; margin: .25em -.22em 0 0; }
#warn .w { font: 400 clamp(30px, 3.9vw, 54px)/1 Inter, "Helvetica Neue", Arial, sans-serif; color: ${RED}; letter-spacing: .08em; margin-top: clamp(48px, 9vh, 110px); }
#warn .body { font: 400 clamp(12px, 1.3vw, 17px)/1.75 Inter, "Helvetica Neue", Arial, sans-serif; color: ${RED}; letter-spacing: .06em; text-align: center; margin-top: 1.6em; padding: 0 16px; }
#warn .press { position: absolute; bottom: clamp(24px, 6vh, 60px); font: 500 clamp(10px, 1vw, 13px)/1 Inter, "Helvetica Neue", Arial, sans-serif; color: ${RED}; letter-spacing: .3em; opacity: .75; }
#crack { position: fixed; inset: 0; width: 100%; height: 100%; z-index: 52; pointer-events: none; }
`;

// impact：ui/impact.js 的 prepareImpact()（Promise）。有的話，按下去先播角色一背部撞上螢幕，撞上那一點才裂開
export function showWarning(onDone, impact = null) {
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const fl = document.createElement('link'); fl.rel = 'stylesheet';
  fl.href = 'https://fonts.googleapis.com/css2?family=Cinzel:wght@400&family=Inter:wght@400;500&display=block'; document.head.appendChild(fl);
  const card = document.createElement('div'); card.id = 'warn';
  card.innerHTML = `<div class="logo">SUMO</div><div class="n77">77</div><div class="w">WARNING</div>
    <div class="body">All pushing, shoving and falling in this game is performed by trained professionals on floor -77.<br>
    Please do not attempt to push your colleagues out of the elevator.<br>
    Always check which floor you are on before stepping into the ring.<br>Thank you.</div>
    <div class="press">PRESS ANY KEY TO ACCEPT</div>`;
  document.body.appendChild(card);
  // 字型載好、版面排好之後，先把警告卡畫成背景交給 3D（預先上傳，按下去才不會卡）
  if (impact) document.fonts.ready.then(() => requestAnimationFrame(() => impact.then(r => r.setBackground(cardToCanvas(card))).catch(() => {})));
  let done = false;
  const accept = (e) => {
    if (done) return; done = true;
    if (e) e.preventDefault();
    removeEventListener('keydown', accept); card.removeEventListener('pointerdown', accept);
    let ready = null; if (impact) impact.then(v => { ready = v; }).catch(() => {});
    setTimeout(() => {                                   // 警告卡像訊號被干擾一樣閃兩下，再切到 3D
      if (!ready) { shatter(card, onDone); return; }     // 角色還沒載好：直接裂
      // 參考影片：背景（警告卡）一直留著，角色在裡面翻滾飛過來、貼上螢幕 → 裂開；停一下、滑下去之後才壞線條、黑掉
      ready.play((x, y, cv3d) => shatter(card, (cv) => { ready.dispose(); onDone && onDone(cv); }, { x, y }, [card, cv3d], 0.6), cardToCanvas(card));
    }, 0);
  };
  addEventListener('keydown', accept); card.addEventListener('pointerdown', accept);
}

// ---------- 螢幕撞碎（Canvas 2D，約 1.5 秒） ----------
function shatter(card, onDone, hit = null, shakeEl = null, delay = 0) {   // delay：裂開後過幾秒才開始壞線條、黑掉（讓角色先貼著、滑下去）
  const cv = document.createElement('canvas'); cv.id = 'crack'; document.body.appendChild(cv);
  const dpr = 1, W = innerWidth, H = innerHeight;   // 效能：裂痕層用 1 倍解析度
  cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext('2d'); g.scale(dpr, dpr);
  let seed = 77; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const P = hit || { x: W * 0.27, y: H * 0.3 };   // 撞擊點：偏左上（使用者）；有角色撞上時＝他的背撞到的位置
  const D = Math.hypot(W, H);

  // 放射狀裂痕：每條是一串鋸齒小段，偶爾分岔
  const rays = [];
  const nRays = 18;
  for (let i = 0; i < nRays; i++) {
    let a = (i / nRays) * Math.PI * 2 + (rnd() - 0.5) * 0.3, x = P.x, y = P.y; const pts = [[x, y]]; let len = 0;
    while (x > -50 && x < W + 50 && y > -50 && y < H + 50) {
      const s = 14 + rnd() * 46; a += (rnd() - 0.5) * 0.35; x += Math.cos(a) * s; y += Math.sin(a) * s; len += s; pts.push([x, y, len]);
      if (rnd() < 0.07) rays.push(branch(x, y, a + (rnd() < 0.5 ? 0.6 : -0.6), len));
    }
    rays.push({ pts, total: len });
  }
  function branch(x, y, a, start) {
    const pts = [[x, y, start]]; let len = start;
    for (let k = 0, n = 4 + (rnd() * 8 | 0); k < n; k++) { const s = 12 + rnd() * 30; a += (rnd() - 0.5) * 0.5; x += Math.cos(a) * s; y += Math.sin(a) * s; len += s; pts.push([x, y, len]); }
    return { pts, total: len };
  }
  // 撞擊中心：密密麻麻的碎紋
  const shards = []; for (let i = 0; i < 70; i++) { const a = rnd() * Math.PI * 2, r0 = rnd() * 26, r1 = r0 + 6 + rnd() * 30; shards.push([P.x + Math.cos(a) * r0, P.y + Math.sin(a) * r0, P.x + Math.cos(a + (rnd() - 0.5) * 0.6) * r1, P.y + Math.sin(a + (rnd() - 0.5) * 0.6) * r1]); }
  // 同心圈裂紋（連接相鄰放射線）
  const rings = [55, 120, 210, 330].map(R => ({ R, jag: Array.from({ length: nRays + 1 }, () => (rnd() - 0.5) * 18) }));
  // 液晶壞掉的直線（紅、白、黑）：靠近撞擊點的那一側比較密
  const VL = []; for (let i = 0; i < 190; i++) {
    const near = rnd() < 0.55, x = near ? P.x + (rnd() - 0.3) * W * 0.55 : rnd() * W;
    VL.push({ x, w: rnd() < 0.85 ? 1 + rnd() * 1.5 : 3 + rnd() * 8, c: [LINE_RED, WHITE, BLACK, LINE_RED][rnd() * 4 | 0], t0: 0.08 + rnd() * 0.65, top: rnd() < 0.3 ? rnd() * H * 0.6 : 0, a: 0.55 + rnd() * 0.45 });
  }
  const HL = []; for (let i = 0; i < 45; i++) HL.push({ y: rnd() * H, h: rnd() < 0.8 ? 1 + rnd() * 2 : 4 + rnd() * 10, c: [LINE_RED, WHITE, BLACK][rnd() * 3 | 0], t0: 0.2 + rnd() * 0.7, x0: rnd() < 0.5 ? 0 : rnd() * W * 0.5, a: 0.5 + rnd() * 0.5 });
  // 從撞擊點漫開的黑（像液晶漏液）：邊緣不規則
  const lobes = Array.from({ length: 48 }, () => 0.6 + rnd() * 0.8);

  const t0 = performance.now();
  (function frame() {
    const t = (performance.now() - t0) / 1000;
    g.clearRect(0, 0, W, H);
    // 撞擊那一下：整個畫面微微一震（卡片跟著抖）
    const shake = t < 0.25 ? (1 - t / 0.25) * 10 : 0;
    for (const el of [].concat(shakeEl || card)) el.style.transform = `translate(${(rnd() - 0.5) * shake}px, ${(rnd() - 0.5) * shake}px)`;
    const tt = t - delay;   // 壞線條、黑色漫開、最後的閃爍都往後延
    // 黑色漫開
    const spread = Math.pow(Math.max(0, (tt - 0.12) / 1.0), 1.6) * D * 1.15;
    if (spread > 0) {
      g.fillStyle = BLACK; g.beginPath();
      for (let i = 0; i <= lobes.length; i++) { const a = i / lobes.length * Math.PI * 2, r = spread * lobes[i % lobes.length]; const x = P.x + Math.cos(a) * r, y = P.y + Math.sin(a) * r; i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.fill();
    }
    // 液晶線
    const fadeL = tt > 1.15 ? Math.max(0, 1 - (tt - 1.15) / 0.25) : 1;
    for (const l of VL) if (tt > l.t0) { const k = Math.min(1, (tt - l.t0) / 0.12); g.globalAlpha = l.a * fadeL * (0.7 + 0.3 * rnd()); g.fillStyle = l.c; g.fillRect(l.x, l.top, l.w, (H - l.top) * k); }
    for (const l of HL) if (tt > l.t0 && rnd() < 0.85) { g.globalAlpha = l.a * fadeL; g.fillStyle = l.c; g.fillRect(l.x0, l.y, W - l.x0, l.h); }
    g.globalAlpha = 1;
    // 裂痕：撞上去的 0.18 秒內從中心一路裂到畫面邊緣；黑線＋旁邊一條細白（玻璃斷面的反光）
    const grow = Math.min(1, t / 0.18) * D;
    const strokeRays = (color, w, off) => {
      g.strokeStyle = color; g.lineWidth = w; g.beginPath();
      for (const r of rays) { const p0 = r.pts[0]; g.moveTo(p0[0] + off, p0[1] + off); for (let k = 1; k < r.pts.length; k++) { if ((r.pts[k][2] || 0) > grow) break; g.lineTo(r.pts[k][0] + off, r.pts[k][1] + off); } }
      for (const s of shards) { g.moveTo(s[0] + off, s[1] + off); g.lineTo(s[2] + off, s[3] + off); }
      for (const ring of rings) if (grow > ring.R) { for (let i = 0; i < nRays; i++) { const a0 = i / nRays * Math.PI * 2, a1 = (i + 1) / nRays * Math.PI * 2; if (rnd() < 0.25) continue;
        g.moveTo(P.x + Math.cos(a0) * (ring.R + ring.jag[i]) + off, P.y + Math.sin(a0) * (ring.R + ring.jag[i]) + off); g.lineTo(P.x + Math.cos(a1) * (ring.R + ring.jag[i + 1]) + off, P.y + Math.sin(a1) * (ring.R + ring.jag[i + 1]) + off); } }
      g.stroke();
    };
    if (tt < 1.3) { g.globalAlpha = fadeL; strokeRays('rgba(0,0,0,0.85)', 1.6, 0); strokeRays('rgba(255,255,255,0.9)', 0.8, 1.2); g.globalAlpha = 1; }
    // 撞擊閃白
    if (t < 0.08) { g.fillStyle = `rgba(255,255,255,${1 - t / 0.08})`; g.fillRect(0, 0, W, H); }
    // 最後：一下黑一下亮地閃幾下，然後全黑
    if (tt > 0.95) { const k = (tt - 0.95) / 0.4; if (k >= 1 || rnd() < 0.3 + 0.7 * k) { g.fillStyle = BLACK; g.fillRect(0, 0, W, H); } }
    if (tt < 1.5) requestAnimationFrame(frame);
    else { g.fillStyle = BLACK; g.fillRect(0, 0, W, H); card.remove(); onDone && onDone(cv); }
  })();
}

// 把警告卡照原樣畫成一張圖（同字型、同位置），當 3D 畫面的背景——角色就像飛在卡片裡面
function cardToCanvas(card) {
  const dpr = Math.min(2, devicePixelRatio || 1), c = document.createElement('canvas');
  c.width = innerWidth * dpr; c.height = innerHeight * dpr; const g = c.getContext('2d'); g.scale(dpr, dpr);
  g.fillStyle = '#fff'; g.fillRect(0, 0, innerWidth, innerHeight);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const el of card.children) {
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; g.fillStyle = cs.color; g.globalAlpha = +cs.opacity;
    g.letterSpacing = cs.letterSpacing;
    const lines = el.innerText.split('\n'), lh = lines.length > 1 ? parseFloat(cs.lineHeight) : r.height;
    const ls = parseFloat(cs.letterSpacing) || 0;   // 字距會加在最後一個字後面：往右補一半才置中
    lines.forEach((ln, i) => g.fillText(ln, r.left + r.width / 2 + ls / 2, r.top + lh * (i + 0.5)));
  }
  g.globalAlpha = 1; return c;
}
