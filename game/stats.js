// 戰鬥數據（2026-12-14 結算畫面用，使用者選的五項）：有效打擊、最高連擊、造成傷害、擊飛次數（＝贏的局數，每一局都是把人打出場才結束）、比賽時間
//   打中：game/combo.js 的 comboHit（一般招式、12 連擊每一拳都會經過）
//   傷害：game/params.js 的 addDamage（被打的人量表實際漲了多少，算給對手；擋住的削血、彈反彈回去的也算）
//   比賽時間：game/match.js 在 'play' 狀態累加（game.matchT）
export function statsOf(f) { return f.stats || (f.stats = { hits: 0, maxCombo: 0, dmg: 0 }); }
export function resetStats(fs) { for (const f of fs) f.stats = { hits: 0, maxCombo: 0, dmg: 0 }; }
export function statHit(a, comboN) { const s = statsOf(a); s.hits++; if (comboN > s.maxCombo) s.maxCombo = comboN; }
export function statDmg(a, d) { if (a && d > 0) statsOf(a).dmg += d; }
