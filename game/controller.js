// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 控制器：玩家和 CPU 共用同一種介面（mx、mz 移動方向；press 按下、take 取用剛按下的鍵，有短暫緩衝）
export function makeController() {
  const c = { mx: 0, mz: 0, strongHeld: false, shieldHeld: false, buf: {} };
  c.press = (n, t = 0.15) => { c.buf[n] = t; };
  c.take = n => { if (c.buf[n] > 0) { c.buf[n] = 0; return true; } return false; };
  c.tick = dt => { for (const k in c.buf) c.buf[k] -= dt; };
  return c;
}
