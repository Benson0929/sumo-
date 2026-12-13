// 選角畫面名字的自製字（2026-12-13 使用者：「CORVUS 用第一張參考圖，棕色不用白邊；KAI 用第二張，一樣金黃色」）
//   不是字型檔、也不是從參考圖剪下來的：照參考圖的風格用程式「畫」字（第一張是付費商用字型樣張、第二張是別人的 logo，直接剪會有授權問題；用畫的放大也不會糊）
//   moon：圓頭等粗的幾何字（參考 Moonwalk 樣張：C 是左半圓＋上下橫線、O 正圓、R 直線＋右半圓＋斜腳、V 左邊直右邊斜、U、S 由橫線和半圓組成）
//   blade：尖角斜體、零件之間留細縫（參考 logo 圖：K 的直筆左上有尖角、斜臂和斜腳分開；字往右斜）
//   leaf：方塊字，用尖頭的彎刃／葉片形狀拼出字（參考使用者給的「Free Display Typeface」樣張）；AZRA（角色五）用
//   paper：手剪紙片字，粗短多角、每個字歪斜大小不一、邊緣毛毛的（參考使用者給的手寫剪紙 logo 圖；B、U、K 參考圖裡沒有，照那種感覺設計）；BULK 用
//   座標：字高＝1（上 0、基線 1），每個字有 w（字寬）；畫成白色，給 brush3D 當遮罩
const T = 0.09;   // moon 筆畫一半粗（整條 0.18 字高）

const moon = {
  sw: 0.18, sp: 0.12,
  C: { w: 0.80, d: g => { g.moveTo(0.71, T); g.lineTo(0.5, T); g.arc(0.5, 0.5, 0.41, -Math.PI / 2, Math.PI / 2, true); g.lineTo(0.71, 1 - T); } },
  O: { w: 1.00, d: g => { g.moveTo(0.91, 0.5); g.arc(0.5, 0.5, 0.41, 0, Math.PI * 2); } },
  R: { w: 0.74, d: g => { g.moveTo(T, 1 - T); g.lineTo(T, T); g.lineTo(0.415, T); g.arc(0.415, 0.325, 0.235, -Math.PI / 2, Math.PI / 2); g.lineTo(T, 0.56); g.moveTo(0.36, 0.56); g.lineTo(0.65, 1 - T); } },
  V: { w: 0.84, d: g => { g.moveTo(T + 0.03, T); g.arcTo(T, 1 - T, 0.75, T, 0.09); g.lineTo(0.75, T); } },   // 兩筆夾角很尖，圓角半徑要小（太大圓弧會跑到上面去）
  U: { w: 0.78, d: g => { g.moveTo(T, T); g.lineTo(T, 0.61); g.arc(0.39, 0.61, 0.30, Math.PI, 0, true); g.lineTo(0.69, T); } },
  S: { w: 0.86, d: g => { g.moveTo(0.77, T); g.lineTo(0.295, T); g.arc(0.295, 0.295, 0.205, -Math.PI / 2, Math.PI / 2, true); g.lineTo(0.565, 0.5); g.arc(0.565, 0.705, 0.205, -Math.PI / 2, Math.PI / 2); g.lineTo(T, 1 - T); } },
};

// blade：直接用斜的座標畫（字頂往右偏 0.55）；字身扁寬，像參考圖：K 的直筆左上有往左的尖角、斜臂往右上衝出字頂、斜腳往右下伸出基線；A 的橫槓往右刺出一個尖
//   f＝填滿的多邊形、cut＝挖掉的細縫（線）；y 範圍 -0.18～1.15（臂和腳會超出字高）
const blade = {
  sp: 0.06, gap: 0.05, y0: -0.18, y1: 1.15,
  K: { w: 1.75, f: [[[0.15, 0], [0.93, 0], [0.38, 1], [0, 1], [0.473, 0.14]],                     // 直筆（左上往左的尖角）
                  [[0.688, 0.44], [1.596, -0.15], [1.95, -0.15], [0.49, 0.80]],                    // 斜臂：往右上衝出字頂
                  [[0.62, 0.7155], [1.0, 0.4685], [1.482, 1.12], [0.92, 1.12]]],                   // 斜腳：往右下伸出基線
       cut: [[[0.36, 1.05], [0.96, -0.05]], [[0.42, 0.845], [2.0, -0.18]]] },                     // 直筆和臂分開、臂和腳分開
  A: { w: 1.72, f: [[[0, 1], [0.38, 1], [0.93, 0], [0.55, 0]],                                     // 左腳（跟 K 的直筆同斜度）
                  [[0.93, 0], [1.31, 0], [1.73, 1.12], [1.35, 1.12]],                              // 右腳：往右下伸出基線
                  [[0.58, 0.58], [1.64, 0.58], [1.44, 0.76], [0.49, 0.76]]],                       // 橫槓：右邊刺出去一個尖
       cut: [[[0.93, -0.05], [0.93, 0.12]]] },                                                      // 頂上一道細縫（兩隻腳分開的感覺）
  I: { w: 0.95, f: [[[0.15, 0], [0.93, 0], [0.38, 1], [0, 1], [0.473, 0.14]]] },
};

// leaf：每個字在一個方塊裡（寬約 0.92），外框是直線、裡面是兩條弧線夾出的尖刃；p＝路徑（M 起點、L 直線、Q 二次曲線）
const leaf = {
  sp: 0.09,
  A: { w: 0.92, p: [['M', 0.74, 0, 'L', 0.92, 0, 'L', 0.92, 1, 'L', 0.74, 1],                                          // 右邊直筆
                  ['M', 0, 1, 'Q', 0, 0.02, 0.74, 0, 'L', 0.74, 0.08, 'Q', 0.17, 0.12, 0.17, 1],                         // 左邊：從左下彎到右上的月牙（往上越來越細）
                  ['M', 0.17, 0.63, 'Q', 0.46, 0.53, 0.74, 0.55, 'L', 0.74, 0.66, 'Q', 0.46, 0.62, 0.17, 0.63],          // 橫槓：左邊收成尖
                  ['M', 0.17, 1, 'Q', 0.45, 0.80, 0.74, 0.75, 'L', 0.74, 1]] },                                        // 底下的葉片
  Z: { w: 0.92, p: [['M', 0, 0, 'L', 0.92, 0, 'L', 0.92, 0.09, 'L', 0, 0.09],                                           // 上橫
                  ['M', 0, 0.09, 'L', 0.26, 0.09, 'Q', 0.05, 0.2, 0.02, 0.52, 'L', 0, 0.52],                             // 左上垂下來的尖刃
                  ['M', 0.90, 0.09, 'Q', 0.30, 0.28, 0.02, 0.91, 'Q', 0.62, 0.72, 0.90, 0.09],                           // 斜筆：兩頭尖、中間粗的葉片（S 形）
                  ['M', 0, 0.91, 'L', 0.92, 0.91, 'L', 0.92, 1, 'L', 0, 1],                                             // 下橫
                  ['M', 0.92, 0.91, 'L', 0.66, 0.91, 'Q', 0.87, 0.8, 0.90, 0.48, 'L', 0.92, 0.48]] },                    // 右下往上的尖刃
  R: { w: 0.90, p: [['M', 0, 0, 'L', 0.21, 0, 'Q', 0.12, 0.5, 0.10, 1, 'L', 0, 1],                                       // 直筆：上粗下細
                  ['M', 0.21, 0, 'L', 0.90, 0, 'L', 0.90, 0.07, 'L', 0.21, 0.07],                                       // 上橫
                  ['M', 0.90, 0, 'Q', 0.88, 0.52, 0.13, 0.57, 'Q', 0.64, 0.42, 0.67, 0.07, 'L', 0.90, 0.07],             // 碗：右上粗、往左下收成尖
                  ['M', 0.13, 0.59, 'Q', 0.62, 0.62, 0.90, 1, 'L', 0.62, 1, 'Q', 0.52, 0.73, 0.13, 0.59]] },             // 腳：右下粗、往左上收成尖
};

// paper：多邊形（像剪刀剪的），畫的時候邊緣加細碎鋸齒；每個字有自己的歪斜 r（度）、大小 k、上下 dy
const paper = {
  sp: 0.05, y0: -0.12, y1: 1.12, rough: true,
  B: { w: 0.88, r: -6, k: 1.06, dy: 0.02,
       f: [[[0.0, 0.03], [0.30, 0.0], [0.31, 1.0], [0.03, 0.97]],                                                         // 直筆
           [[0.29, 0.0], [0.70, 0.05], [0.80, 0.22], [0.63, 0.45], [0.30, 0.47]],                                        // 上半
           [[0.30, 0.45], [0.75, 0.49], [0.88, 0.72], [0.71, 0.97], [0.30, 1.0]]],                                        // 下半
       hole: [[[0.38, 0.13], [0.58, 0.16], [0.53, 0.33], [0.39, 0.35]], [[0.40, 0.59], [0.66, 0.62], [0.67, 0.80], [0.40, 0.87]]] },
  U: { w: 0.86, r: 5, k: 0.92, dy: -0.04,
       f: [[[0.0, 0.0], [0.29, 0.03], [0.31, 0.70], [0.52, 0.73], [0.57, 0.02], [0.86, 0.0], [0.81, 0.88], [0.63, 1.0], [0.18, 0.98], [0.04, 0.85]]] },
  L: { w: 0.84, r: -3, k: 1.1, dy: -0.06,
       f: [[[0.06, 0.0], [0.34, 0.05], [0.31, 0.74], [0.03, 0.97]],                                                       // 直筆（往下收）
           [[0.0, 1.0], [0.30, 0.76], [0.84, 0.70], [0.80, 1.0]]] },                                                     // 腳（另一片紙）
  K: { w: 0.94, r: 7, k: 1.0, dy: 0.03,
       f: [[[0.0, 0.0], [0.29, 0.03], [0.27, 1.0], [0.02, 0.97]],                                                         // 直筆
           [[0.31, 0.46], [0.68, 0.0], [0.94, 0.05], [0.42, 0.58]],                                                       // 斜臂
           [[0.40, 0.60], [0.58, 0.52], [0.94, 1.0], [0.64, 1.0]]] },                                                     // 斜腳
};

export const SEL_FONTS = { moon, blade, leaf, paper };

// 一個字排成白色遮罩：H＝字高（像素）、ax＝橫向壓縮（螢幕貼圖會被拉寬，先壓回來）、pad＝四周留白
export function wordWidth(font, text) { const F = SEL_FONTS[font]; return [...text].reduce((a, ch) => a + F[ch].w + F.sp, -F.sp) + 0.3; }
export function drawWord(font, text, H, ax, pad) {
  const F = SEL_FONTS[font], c = document.createElement('canvas'), y0 = F.y0 || 0, y1 = F.y1 || 1;
  c.width = Math.ceil(wordWidth(font, text) * H * ax) + pad * 2; c.height = Math.ceil(H * (y1 - y0)) + pad * 2;
  const g = c.getContext('2d'); g.fillStyle = g.strokeStyle = '#fff';
  let x = 0.1;
  for (const ch of text) {
    const gl = F[ch]; g.save(); g.translate(pad, pad - y0 * H); g.scale(H * ax, H); g.translate(x, 0);
    if (F === moon) { g.lineWidth = F.sw; g.lineCap = g.lineJoin = 'round'; g.beginPath(); gl.d(g); g.stroke(); }
    else if (F === leaf) {
      for (const p of gl.p) { g.beginPath(); for (let i = 0; i < p.length;) { const k = p[i]; if (k === 'M') { g.moveTo(p[i + 1], p[i + 2]); i += 3; } else if (k === 'L') { g.lineTo(p[i + 1], p[i + 2]); i += 3; } else { g.quadraticCurveTo(p[i + 1], p[i + 2], p[i + 3], p[i + 4]); i += 5; } } g.closePath(); g.fill(); }
    } else if (F === paper) {   // 每個字繞自己的中心歪一點、大小不一；邊緣每 0.02 一段、往內外亂偏一點（剪紙的毛邊）
      let sd = [...text].indexOf(ch) * 97 + ch.charCodeAt(0) * 13 + 7; const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
      g.translate(gl.w / 2, 0.5 + gl.dy); g.rotate(gl.r * Math.PI / 180); g.scale(gl.k, gl.k); g.translate(-gl.w / 2, -0.5);
      const rough = p => { g.beginPath(); p.forEach(([x0, y0], i) => { const [x1, y1] = p[(i + 1) % p.length], L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(L / 0.02)), nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
        for (let j = 0; j < n; j++) { const t = j / n, o = j ? (rnd() - 0.5) * 0.014 : 0, px = x0 + (x1 - x0) * t + nx * o, py = y0 + (y1 - y0) * t + ny * o; i || j ? g.lineTo(px, py) : g.moveTo(px, py); } }); g.closePath(); };
      for (const p of gl.f) { rough(p); g.fill(); }
      g.globalCompositeOperation = 'destination-out'; for (const p of gl.hole || []) { rough(p); g.fill(); } g.globalCompositeOperation = 'source-over';
    } else {
      const path = p => { g.beginPath(); p.forEach(([px, py], i) => i ? g.lineTo(px, py) : g.moveTo(px, py)); g.closePath(); };
      g.lineJoin = 'round'; g.lineWidth = 0.025; for (const p of gl.f) { path(p); g.fill(); g.stroke(); }   // 描一圈細邊：尖角稍微磨圓（參考圖的角是小圓角）
      g.globalCompositeOperation = 'destination-out'; g.lineWidth = F.gap; g.lineCap = 'butt';
      for (const ln of gl.cut || []) { g.beginPath(); ln.forEach(([px, py], i) => i ? g.lineTo(px, py) : g.moveTo(px, py)); g.stroke(); }
      g.globalCompositeOperation = 'source-over';
    }
    g.restore(); x += gl.w + F.sp;
  }
  c.capTop = pad - y0 * H; c.capH = H;   // 字頂（y＝0）在畫布裡的位置、字高
  return c;
}
