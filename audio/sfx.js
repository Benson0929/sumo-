// 戰鬥音效（2026-12-16 使用者：「你先把這些都用到試玩網址」）
//   聲音檔在 assets/audio/sfx/（來源、授權寫在 SOURCES.txt，全部 CC0）；使用者在 dev/sfx_pick2.html 挑的：
//     重擊出手＝2G、輕命中＝3D（12 連擊前 11 下也用）、重命中＝5H、12 連擊最後一下＝7F、
//     一般落地＝17H（使用者：「一般落地我想用空中下墜重擊落地的 H」）、下墜重擊砸地＝17F、翻滾＝第一版 A、神像塌陷跪下＝第一版 C
//   聽 game/events.js 的事件，game 這層不直接播聲音
//   網址：?lswap=off L／跳＋L 換回原本；?sfx=off 全部關掉；?sfxvol=0.8 總音量；?land=10d 一般落地改用 10D（使用者選單上也勾了 10D，兩個可以對照）
//   瀏覽器規定：要先按過鍵盤或點過畫面才能出聲（只按手把，瀏覽器不算）
import { on } from '../game/events.js';
import { SETTINGS as BAKED, FILES } from './sfx_settings.js';
import { ANN_KEY, ANN_NAMES, annSaved, annRender } from './announceFx.js?v=3';   // 2026-12-19 GO／GAME OVER 調音（工具頁 dev/announce_tune.html）   // 專案裡的音效設定（線上版用這一份）

const Q = new URLSearchParams(location.search);
const OFF = Q.get('sfx') === 'off';
const VOL = Math.max(0, Math.min(2, Number.isFinite(+Q.get('sfxvol')) && Q.get('sfxvol') !== null && Q.get('sfxvol') !== '' ? +Q.get('sfxvol') : 1));
const LAND = (Q.get('land') || '').toLowerCase() === '10d' ? 'land_10d' : 'land';
// 2026-12-16 使用者：「跳加 L 跟 L 的音效互換」→ L 出手＝低音轟（17F）、跳＋L 砸地＝低沉咻（2G）；?lswap=off 換回原本
const SWAP = Q.get('lswap') !== 'off';
const L_SND = SWAP ? 'slam_land' : 'whiff_heavy', SLAM_SND = SWAP ? 'whiff_heavy' : 'slam_land';
const NAMES = ['go', 'game_over', 'whiff_heavy', 'hit_light', 'hit_heavy', 'combo_fin', 'land', 'land_10d', 'slam_land', 'roll', 'collapse', 'kai_jump', 'kai_j', 'kai_charge', 'azra_j', 'azra_l', 'azra_charge', 'azra_land', 'azra_lout', 'kai_jhit'];
// 角色專屬（2026-12-16 使用者在 dev/sfx_kai.html 挑的；KAI＝fighter3）：
//   跳、二段跳（上升技）＝29 號 Item Sparkle，9 kHz 以上壓 9 dB（使用者：「把最尖銳的地方修一下」）；二段跳音高高一點
//   J（地面連段三下、空中 J）＝12 號 teleport，只留第一段（使用者：「只要前面那段，這個音效好像分成兩段」）
//   蓄力（按住 L）＝25 號 PowerUp（一聲 0.27 秒、往上滑兩次）；使用者：「不要只有兩聲，持續到蓄力完」→ 蓄力期間一個接一個無縫重複，音高跟著蓄力爬到 1.5 倍，放開／蓄滿／被打斷就收掉
// AZRA（fighter5）：普攻＝AZRA 頁 16 號 Magic Whoosh（剪掉前 0.1 秒醞釀讓咻早點出來；使用者「再厚跟悶一點點」→ 250 Hz +4 dB、4 kHz 以上 -7 dB，舊版 dev/_sfx_lib4/azra_j_v1.wav）；使用者：「azra 的 16 跟她現在的普攻接在一起」→ 跟打中的 3D 疊在一起，12 連擊前 11 下也一樣
// KAI 的普攻打中＝KAI 頁 61 號 Electric zap（0.22 秒短電擊），J 打中和 12 連擊前 11 下疊在打中聲上；使用者：「kai 的 61 可以疊在普攻上」
const PER = { fighter3: { jump: 'kai_jump', jab: 'kai_j', charge: 'kai_charge', jabHit: 'kai_jhit' }, fighter5: { jab: 'azra_j', strong: 'azra_l', charge: 'azra_charge', swell: true, land: 'azra_land', landVol: 0.5, lout: 'azra_lout' } };
// AZRA 的 L 打出去＝AZRA 頁 2 號 EMP Blast 加快 2 倍（取代大家共用的 17F，銅鑼 24 號照疊）；有蓄力的 L 是在蓄力完、打出去那一刻播，接在 27 號後面；使用者：「2 加快，變成 L 打出去的，如果是有蓄力的 L 就接在蓄力完後」
// AZRA 的一般落地＝AZRA 頁 8 號 DullThud（取代大家共用的 17H；跳＋L 砸地不變）；使用者：「8 給他的一般落地」
// AZRA 的 L＝AZRA 頁 24 號 BULGARIAN GONG（剪 1.5 秒），疊在大家共用的 L 聲（17F）上；使用者：「24 跟她現在的 L 接在一起」
// AZRA 的蓄力＝AZRA 頁 27 號反轉鈸＋玻璃共鳴：只播一次、最大聲對準蓄滿（1.75 秒），前段音量拉起來讓一按就聽得到；使用者：「27 給他的蓄力」（swell：不重複、不變音高）
// 管理頁（dev/sfx_board.html）用：每個聲音檔的中文說明（加新聲音時這裡也加一行）
export const LABEL = {
  whiff_heavy: '2G 低沉咻（共用）', hit_light: '3D 輕命中（共用）', hit_heavy: '5H 重命中（共用）', combo_fin: '7F 12 連擊最後一下（共用）',
  land: '17H 一般落地（共用）', land_10d: '10D 落地（?land=10d 對照）', slam_land: '17F 低音轟（共用）', roll: '翻滾 第一版 A（共用）', collapse: '神像塌陷 第一版 C',
  kai_jump: 'KAI 29 Item Sparkle', kai_j: 'KAI 12 teleport 前段', kai_charge: 'KAI 25 PowerUp', kai_jhit: 'KAI 61 Electric zap',
  azra_j: 'AZRA 16 Magic Whoosh（厚、悶）', azra_l: 'AZRA 24 銅鑼', azra_lout: 'AZRA 2 EMP Blast 加快 2 倍', azra_charge: 'AZRA 27 反轉鈸', azra_land: 'AZRA 8 DullThud',
};
// probe(fn)：執行 fn 裡送出的事件，但不出聲，只回傳「會播哪些聲音」（管理頁用來算每個角色每個技能接了什麼）
let PROBE = null;
export function probe(fn, extra) { const keep = USER; if (extra) USER = USER.concat(extra); const r = PROBE = []; PROBE_SL = []; try { fn(); } finally { PROBE = null; PROBE_SL = null; USER = keep; } return r; }   // extra：假裝多了這些「自己配的聲音」（管理頁貼上前先算音量）
// 管理頁：這一招會經過哪些用途（沒有聲音的用途也算），每個用途屬於哪一招（mv）→ 貼上時用
let PROBE_SL = null;
export function probeSlots(fn, extra) {   // extra：假裝多了這些「自己配的聲音」（看加了之後會不會經過那個用途）
  const keep = USER; if (extra) USER = USER.concat(extra);
  PROBE = []; const r = PROBE_SL = []; try { fn(); } finally { PROBE = null; PROBE_SL = null; USER = keep; } return r; }
let charOf = () => null, isFoe = () => false;
export function bindSfx(o) { if (o.charOf) charOf = o.charOf; if (o.isFoe) isFoe = o.isFoe; }
// 2026-12-17 使用者：測 CORVUS 時聽到 AZRA 的聲音（電腦對手選到 AZRA）→ 網址加 ?foesfx=off：對手（電腦／2P）出招、落地都不出聲，只聽自己的角色
const FOE_OFF = Q.get('foesfx') === 'off';
const muted = f => FOE_OFF && !PROBE && !PROBE_SL && f && isFoe(f);
const per = f => PER[charOf(f)] || {};
const url = n => new URL(`../assets/audio/sfx/${n}.wav?v=1`, import.meta.url).href;

let ctx = null, master = null;
const bufs = {};
function init() {
  if (ctx || OFF) return ctx;
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
  ctx = new C(); master = ctx.createGain(); master.gain.value = VOL; master.connect(ctx.destination);
  for (const n of NAMES) fetch(url(n)).then(r => r.arrayBuffer()).then(ab => new Promise((ok, no) => ctx.decodeAudioData(ab, ok, no)))
    .then(b => { bufs[n] = b; }).catch(e => console.warn('[sfx] 讀不到', n, e));
  return ctx;
}
const unlock = () => { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); };
if (!OFF) {
  init(); for (const ev of ['keydown', 'keyup', 'pointerdown', 'mousedown', 'click', 'touchstart', 'touchend']) addEventListener(ev, unlock, true);   // Safari 要 click／touchend 這類才算
  // 2026-12-16 使用者：「KAI 專屬音效試玩沒聲音」→ 聲音還沒被瀏覽器允許時，畫面上方提示（只按手把瀏覽器不算，一定要按鍵盤或點畫面）
  if (!Q.has('view') && !Q.has('demo')) {
    const tip = document.createElement('div');
    tip.textContent = '按鍵盤任意鍵或點一下畫面，開啟聲音';
    tip.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:9999;padding:6px 14px;background:rgba(0,0,0,.75);color:#fff;font:14px/1.4 -apple-system,"PingFang TC",sans-serif;letter-spacing:.05em;border:1px solid rgba(255,255,255,.35);pointer-events:none;display:none';
    const add = () => document.body && !tip.isConnected && document.body.appendChild(tip);
    setInterval(() => { add(); tip.style.display = ctx && ctx.state !== 'running' && document.visibilityState === 'visible' && !Q.has('prewarm') ? 'block' : 'none'; }, 300);
  }
  // 從首頁 opening.html 進來時比賽頁在框裡：按鍵是按在外層／選角頁，這頁自己沒被按過。
  //   外層被按過之後瀏覽器就允許這個框出聲，但要有人叫一次 resume → 每秒試一次，啟動了就停
  const iv = setInterval(() => { if (!ctx || ctx.state === 'running') { clearInterval(iv); return; } unlock(); }, 1000);
}

// 播一個聲音：vol 音量、rate 音高（每次隨機一點點，同一個聲音連續出現不會像機器）
const recent = {};
//   ex（自己配的聲音的滑桿，2026-12-16）：when 延後幾秒、off 從第幾秒開始播（剪掉開頭）、len 只播幾秒（最後 0.06 秒淡出）
// 2026-12-16 使用者：「也有刪除某個音效的鍵」→ 管理頁某一格刪掉的聲音：TUNE 那一格寫 del: 1（只有那隻角色那一招不播）；gone＝自己配的聲音在這一格被刪
function play(n, vol = 1, rate = 1, jitter = 0.04, ex = null, gone = false) {
  if (!n.startsWith('u:')) { const tn = tuneOf(CURCH, CURMV, CUR, n); if (tn) { if (tn.del) gone = true; vol *= tn.vol ?? 1; rate *= tn.pitch || 1; ex = tEx(tn) || ex; } }   // 管理頁表格的滑桿（程式裡原本的聲音）
  if (PROBE) { PROBE.push({ n, vol, rate, slot: CUR, ch: CURCH, mv: mvKey(CUR), ex, del: gone }); return; }
  if (gone || !ctx || !bufs[n]) return;
  unlock(); if (ctx.state !== 'running') return;
  const now = ctx.currentTime;
  if (recent[n] && now - recent[n] < 0.03) return;   // 同一格兩人同時觸發（例如開場兩人一起落地）只播一次
  recent[n] = now;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = bufs[n]; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * jitter);
  g.gain.value = vol; s.connect(g); g.connect(master);
  const t = now + (ex && ex.when || 0), off = ex && ex.off ? Math.min(ex.off, Math.max(0, bufs[n].duration - 0.02)) : 0;
  s.start(t, off);
  if (ex && ex.len) { const e = t + ex.len; g.gain.setValueAtTime(vol, Math.max(t, e - 0.06)); g.gain.linearRampToValueAtTime(0, e); s.stop(e + 0.02); }
  LOG.push(n + ' ' + vol.toFixed(2)); if (LOG.length > 60) LOG.shift();   // 測試用：最近播過的聲音
}
const LOG = [];

// ===== 2026-12-16 使用者自己配的聲音（管理頁 dev/sfx_board.html「貼上 → 儲存」；使用者：「從 kai、azra 的頁面複製回這個頁面貼上，按儲存就是成功使用」）=====
//   存在這台電腦瀏覽器的 localStorage（同一個 localhost 網址的遊戲、選角、管理頁共用），不用改程式；線上版沒有這些設定，要上線時再寫進程式
//   每一筆：{ ch: 'fighter3'（角色）或 '*'（全部角色）, slot: 用在哪（SLOTS）, mode: 'add' 疊在原本的上面／'replace' 取代原本的, src: 'dev/_sfx_lib3/512471.mp3', label, vol: 音量倍率 }
//   聲音檔是挑選頁的原始檔：載入時自動剪掉前後的無聲、音量拉到跟其他聲音一樣（峰值 -1 dB）、太長的剪到該用途的最長秒數並淡出
export const USER_KEY = 'sumo_sfx_user_v1';
// 用途 → [中文名稱, 預設音量, 最長秒數, 預設疊加或取代]
export const SLOTS = {
  jab: ['J 出拳（揮）', 0.45, 1.0, 'add'],
  whiffLight: ['輕招揮出（J、空中 J、突進）', 0.45, 0.8, 'add'],
  slash: ['刀光（每次出招）', 0.45, 1.0, 'add'],
  jabHit: ['J 打中', 0.5, 1.2, 'add'],
  airHit: ['空中 J 打中', 0.5, 1.2, 'add'],
  dash: ['突進出手', 0.55, 1.0, 'add'],
  dashHit: ['突進打中', 0.5, 1.2, 'add'],
  strong: ['L 打出去', 0.75, 1.6, 'replace'],
  chargeRelease: ['蓄力後放開 L', 0.8, 1.6, 'add'],
  strongHit: ['L 打中', 0.75, 1.5, 'add'],
  fullHit: ['蓄滿 L 打中', 0.85, 1.8, 'add'],
  charge: ['L 按住蓄力', 0.6, 2.5, 'replace'],
  slam: ['跳＋L 砸地', 0.85, 1.6, 'replace'],
  slamHit: ['跳＋L 砸中人', 0.75, 1.5, 'add'],
  comboEach: ['12 連擊每一拳', 0.5, 0.8, 'add'],
  comboFin: ['12 連擊最後一下', 0.95, 2.5, 'replace'],
  hitLight: ['輕命中（輕招打中）', 0.65, 1.0, 'replace'],
  hitMid: ['中命中（J 第三下、空中 J、突進打中）', 0.7, 1.2, 'replace'],
  hitHeavy: ['重命中（L、砸地、震飛、投擲打中）', 0.85, 1.5, 'replace'],
  hitAny: ['每次打中都加一層', 0.45, 1.0, 'add'],
  jump: ['跳', 0.5, 1.0, 'replace'],
  jump2: ['空中再跳（上升技）', 0.55, 1.0, 'replace'],
  land: ['一般落地', 0.6, 1.0, 'replace'],
  intro: ['出場（開場從天而降）', 0.9, 2.0, 'replace'],
  roll: ['翻滾', 0.6, 1.0, 'replace'],
  climb: ['爬上平台', 0.6, 1.2, 'replace'],
  parry: ['彈反成功', 0.8, 1.5, 'replace'],
  collapse: ['神像塌陷跪下（場景）', 0.9, 3.0, 'replace'],
};
let USER = [];
// 2026-12-16 使用者：表格裡程式原本的聲音也要有滑桿 → TUNE['角色|用途|聲音'] = { vol, delay, trim, len, pitch }；角色 '*' ＝全部角色
let TUNE = {};
let CURCH = null;   // 現在在處理哪隻角色（slot() 裡設定）
// 2026-12-16 使用者：「我剛剛調我的 J 第三下後按下儲存，結果 J 第二下的也被覆蓋了」→ 滑桿數值改成每一招各存各的：
//   TUNE['角色|招|用途|聲音']（新，招＝jab1／jab2／jab3／air／dash／strong／strongC／slam／combo／fin／jump／jump2／land／intro／roll…）
//   舊的 TUNE['角色|用途|聲音'] 還是有效，當作「這一招沒有自己的數值時」的預設；刀光每一招共用（招＝''）
let CURMV = '';    // 現在在處理哪一招（每個事件一開始設定）
// 2026-12-17 使用者：「以後 j 的第一二下合併，這兩下聲音都會一樣」「蓄力的 L 只需要放蓄力的那段聲音，蓄力完的 L 跟 L 點一下的那個音效會一樣」
//   → J 第二下整個用 J 第一下的（招＝jab1：數值、自己配的聲音、程式原本的音量音高都一樣）；
//     L 不管有沒有蓄力，打出去、打中都用「L 點一下」（招＝strong；音量、音高不再跟著蓄力變，也不走「蓄力後放開 L」「蓄滿 L 打中」）；
//     「L 蓄力」（招＝strongC）只剩按住時的蓄力聲。網址加 ?sfxmerge=off 換回原本（第二下、蓄力 L 各自一格）
const MERGE = Q.get('sfxmerge') !== 'off';
export const SAMEMV = MERGE ? { jab2: 'jab1' } : {};   // 管理頁也用：哪一招跟哪一招是同一格
export const L_SAME = MERGE;
const mvId = id => SAMEMV[id] || id;
const L_TAP_DMG = 11;   // L 點一下的傷害（game/params.js strong.dmg）：蓄力 L 打中的聲音照這個算，跟點一下一樣大聲
export const mvKey = sl => sl === 'slash' ? '' : (CURMV || '');
// 查的順序：這隻角色這一招 → 這隻角色以前共用的 → 全部角色這一招 → 全部角色以前共用的（角色自己調過的永遠優先，「全部角色」不會蓋掉）
//   ALT：加了「空中 J 打中」「中命中」「空中再跳」「出場」「蓄滿 L 打中」之後，原本的聲音會改走那個用途 → 兩邊的數值互相找得到，不會因為多加一個聲音就失效
export const ALT = { airHit: 'jabHit', jabHit: 'airHit', hitMid: 'hitLight', hitLight: 'hitMid', jump2: 'jump', jump: 'jump2', intro: 'land', land: 'intro', fullHit: 'strongHit', strongHit: 'fullHit' };
const MVALSO = () => MERGE ? { jab1: 'jab2' } : {};   // 合併前存在 J 第二下的數值：J 第一下沒有自己的才用
const tKeys = (ch, m, sl, n) => { const s2 = ALT[sl], m2 = MVALSO()[m], k = []; for (const c of ch && ch !== '*' ? [ch, '*'] : ['*']) { k.push(`${c}|${m}|${sl}|${n}`); if (s2) k.push(`${c}|${m}|${s2}|${n}`); if (m2) { k.push(`${c}|${m2}|${sl}|${n}`); if (s2) k.push(`${c}|${m2}|${s2}|${n}`); } if (!n.startsWith('u:')) k.push(`${c}|${sl}|${n}`); } return k; };
const tuneOf = (ch, mv, sl, n) => { if (!sl) return null; const m = sl === 'slash' ? '' : (mv || ''); for (const k of tKeys(ch, m, sl, n)) if (TUNE[k]) return TUNE[k]; return null; };
// 自己配的聲音：這一招有自己的數值就整組用它（沒寫的＝預設），沒有就用那一筆自己的設定
const uTuneOf = (x, ch, mv, sl) => tuneOf(ch, mv, sl, uName(x)) || x;
const strongMv = c => !MERGE && c > 0.05 ? 'strongC' : 'strong';
const mvOn = (name, mv, fn) => on(name, d => { const p = CURMV; CURMV = mv(d) || ''; try { fn(d); } finally { CURMV = p; } });
const tEx = t => t.delay || t.trim || t.len ? { when: (t.delay || 0) / 1000, off: (t.trim || 0) / 1000, len: (t.len || 0) / 1000 } : null;
export const userItems = () => USER.map(x => ({ ...x }));
const uName = it => 'u:' + it.src;
const uUrl = src => new URL('../' + (FILES[src] || src), import.meta.url).href;   // FILES：上線用的那一份放在哪（audio/sfx_settings.js）
function prep(b, maxLen) {                      // 剪頭尾無聲、拉音量、太長就剪掉並淡出
  const C = b.numberOfChannels, len = b.length, sr = b.sampleRate, d = [];
  let peak = 0;
  for (let c = 0; c < C; c++) { const x = b.getChannelData(c); d.push(x); for (let i = 0; i < len; i++) { const v = Math.abs(x[i]); if (v > peak) peak = v; } }
  if (peak < 1e-5) return b;
  const loud = (i, th) => { for (let c = 0; c < C; c++) if (Math.abs(d[c][i]) > th) return true; return false; };
  let st = 0; while (st < len && !loud(st, peak * 0.02)) st++;
  st = Math.max(0, st - Math.floor(sr * 0.003));
  let en = len; while (en > st + 1 && !loud(en - 1, peak * 0.003)) en--;
  const cut = maxLen && en - st > maxLen * sr; if (cut) en = st + Math.floor(maxLen * sr);
  const n = Math.max(1, en - st), out = ctx.createBuffer(C, n, sr), g = 0.89 / peak;
  const fi = Math.floor(sr * 0.002), fo = Math.max(1, Math.floor(sr * (cut ? 0.2 : 0.02)));
  for (let c = 0; c < C; c++) { const o = out.getChannelData(c), x = d[c]; for (let i = 0; i < n; i++) { let v = x[st + i] * g; if (i < fi) v *= i / fi; if (i > n - fo) v *= (n - i) / fo; o[i] = v; } }
  return out;
}
let userReady = Promise.resolve();
const rawCache = {};   // 原始檔解碼一次就好（滑桿一動就重新存，不要每次重抓）
const rawOf = src => rawCache[src] || (rawCache[src] = fetch(uUrl(src)).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
  .then(ab => new Promise((ok, no) => ctx.decodeAudioData(ab, ok, no))).catch(e => { delete rawCache[src]; throw e; }));
const prepped = {};    // src → 已經處理過的最長秒數（一樣就不用重做）
// 存好的設定（localStorage）；管理頁還沒按儲存的調整不在這裡
//   這個瀏覽器沒存過 → 用專案裡的那一份（audio/sfx_settings.js，線上版就是這一份）
export const localSaved = () => { try { return localStorage.getItem(USER_KEY) != null; } catch (e) { return false; } };
export const bakedUser = () => JSON.parse(JSON.stringify({ items: BAKED.items || [], tune: BAKED.tune || {} }));
// ?sfxbaked（2026-12-17）：不管這個瀏覽器存過什麼，一律用專案裡的預設（測試「已經裝好的音效」用）
const BAKED_ONLY = Q.has('sfxbaked');
export function savedUser() {
  if (!localSaved() || BAKED_ONLY) return bakedUser();
  try { const j = JSON.parse(localStorage.getItem(USER_KEY) || '{}'); return { items: Array.isArray(j.items) ? j.items : [], tune: j.tune && typeof j.tune === 'object' ? j.tune : {} }; } catch (e) { return { items: [], tune: {} }; }
}
export const reloadUser = () => useUser(savedUser());
// 2026-12-16 使用者：「每個音效有一個存取紐，我固定好就可以按存取確定下來」→ 管理頁拉滑桿只在那一頁試聽（不存），按儲存才寫進 localStorage、遊戲才用
export const draftUser = (items, tune) => useUser(JSON.parse(JSON.stringify({ items, tune })));
function useUser(j) {
  USER = Array.isArray(j.items) ? j.items.filter(x => x && x.src && SLOTS[x.slot]) : []; TUNE = j.tune && typeof j.tune === 'object' ? j.tune : {};
  for (const k of Object.keys(LABEL)) if (k.startsWith('u:')) delete LABEL[k];
  const need = {};
  for (const it of USER) { LABEL[uName(it)] = it.label || it.src; need[it.src] = Math.max(need[it.src] || 0, SLOTS[it.slot][2]); }
  if (!init()) return (userReady = Promise.resolve());
  userReady = Promise.all(Object.entries(need).map(([src, maxLen]) => prepped[src] === maxLen && bufs['u:' + src] ? null : rawOf(src).then(b => { bufs['u:' + src] = prep(b, maxLen); prepped[src] = maxLen; })
    .catch(e => console.warn('[sfx] 自己配的聲音讀不到', src, e))));
  return userReady;
}
export const userLoaded = () => userReady;

// ===== 2026-12-17 比賽背景音樂 =====
//   使用者：「這個（Audiio Marscott - Ready and Go / Speed Outburst 純音樂）可以幫我作為比賽開始的遊戲音樂嗎？可以小聲一點像大亂鬥一樣當背景音樂」
//   比賽開始（startMatch，含重來）從頭播、一直循環；最後一擊（GAME OVER）1.5 秒淡出。原檔 164 秒，最後約 5 秒是無聲 → 循環只到 159 秒
//   ?bgm=off 關掉；?bgmvol=0.04 改音量（預設 0.04：整首平均 -12 dB → 約 -40 dB）
const BGM_SRC = 'assets/audio/bgm/match_speed_outburst.m4a', BGM_END = 159, BGM_OFF = Q.get('bgm') === 'off' || Q.has('view');
const BGM_V = Math.max(0, Math.min(1, Q.get('bgmvol') !== null && Number.isFinite(+Q.get('bgmvol')) ? +Q.get('bgmvol') : 0.04));   // 2026-12-17 使用者：0.15「太大聲了」→ 0.07 →「再小聲一點」→ 0.04
let bgmBuf = null, bgmLoading = false, bgmNode = null, bgmGain = null, bgmWant = false;
function bgmLoad() {
  if (bgmBuf || bgmLoading || !init()) return; bgmLoading = true;
  fetch(new URL('../' + BGM_SRC, import.meta.url).href).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then(ab => new Promise((ok, no) => ctx.decodeAudioData(ab, ok, no))).then(b => { bgmBuf = b; if (bgmWant) bgmStart(); })
    .catch(e => { bgmLoading = false; console.warn('[sfx] 背景音樂讀不到', e); });
}
function bgmStop(fade = 0.05) {
  if (!bgmNode) return; const n = bgmNode, g = bgmGain, t = ctx.currentTime; bgmNode = bgmGain = null;
  g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade); try { n.stop(t + fade + 0.05); } catch (e) {}
}
function bgmStart() {
  bgmStop(); if (!bgmBuf || !ctx) return;
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = bgmBuf; s.loop = true; s.loopStart = 0; s.loopEnd = Math.min(BGM_END, bgmBuf.duration);
  g.gain.value = BGM_V; s.connect(g); g.connect(master); s.start(); bgmNode = s; bgmGain = g;
}
if (!BGM_OFF && !OFF) {
  bgmLoad();
  on('matchStart', () => { bgmWant = true; if (bgmBuf) bgmStart(); else bgmLoad(); });
  on('matchEnd', () => { bgmWant = false; bgmStop(1.5); });
}
export const bgmState = () => ({ loaded: !!bgmBuf, playing: !!bgmNode, vol: BGM_V });
// 2026-12-19 使用者在 dev/sfx_pick3.html 挑的（Freesound CC0）：開場 GO＝1I「Go!.wav」by 8bitmyketison #699852；結束 GAME OVER＝2D「Game Over 02, Voices」by LilMati #435202
//   GO：毛筆 GO 一出來就喊（字 0.2 秒撞在一起，人聲稍微提早）；GAME OVER：跟毛筆字同時開始（等出局的定格結束）
//   ?announce=off 兩個都關；?announcevol=0.9 音量
const ANN_OFF = Q.get('announce') === 'off' || Q.has('view'), ANN_V = Math.max(0, Math.min(2, Q.get('announcevol') !== null && Number.isFinite(+Q.get('announcevol')) ? +Q.get('announcevol') : 0.9));
// 2026-12-19 使用者：「go 跟 game over 的頻率太低，你可以做一個可以讓我調整的工具嗎」→ 調音工具頁存的數值（音高、低頻、低音、高音、音量）
//   載入後先處理好一份（bufs['go_t']），工具頁按儲存時（storage 事件）重新處理；還沒處理好就先播原始的
let ANN = annSaved();
const annPrep = () => { for (const n of Object.keys(ANN_NAMES)) if (bufs[n]) annRender(bufs[n], ANN[n]).then(b => { bufs[n + '_t'] = b; }).catch(e => console.warn('[sfx] GO／GAME OVER 調音失敗', n, e)); };
const annPlay = (n, when) => { CUR = null; CURCH = null; CURMV = ''; play(bufs[n + '_t'] ? n + '_t' : n, ANN_V * (ANN[n].vol ?? 1), 1, 0, { when }); };
if (!ANN_OFF && !OFF) {
  const iv = setInterval(() => { if (bufs.go && bufs.game_over) { clearInterval(iv); annPrep(); } }, 300);
  addEventListener('storage', e => { if (e.key === ANN_KEY) { ANN = annSaved(); annPrep(); } });
  on('go', () => annPlay('go', 0.08));
  on('gameOver', ({ delay = 0 } = {}) => annPlay('game_over', delay + 0.1));
}
export const annState = () => ({ cfg: ANN, raw: Object.keys(ANN_NAMES).filter(n => bufs[n]), ready: Object.keys(ANN_NAMES).filter(n => bufs[n + '_t']) });

// ===== 2026-12-17 角色配音（狀聲詞）：跟音效設定分開，不受管理頁存檔影響 =====
//   使用者：「我想把這個聲音（配音 4 號）給 bulk」「基本上我只需要被打出去的叫聲跟續力的出招聲」「順便幫我加續力吼叫的聲音」
//   charge：蓄力的 L 放開出招那一下吼一聲（蓄到 VOX_MIN 以上才算；點一下 L 不吼）；?voxat=start 改成一開始蓄力就吼；?vox=off 關掉配音
//   聲音檔載入時一樣剪掉開頭無聲、拉到峰值 -1 dB（prep）
const VOX = {};   // 2026-12-17 BULK 試過 4 號、K7 當蓄力出招聲 → 使用者：「我搞錯了，不要 k7」→ 先拿掉（被打飛的慘叫還沒挑；格式 { fighter1: { charge: 'assets/audio/vox/xxx.mp3' } }）
const VOX_OFF = Q.get('vox') === 'off', VOX_AT = Q.get('voxat') === 'start' ? 'start' : 'release', VOX_MIN = 0.2, VOX_V = 0.85;
if (!VOX_OFF && init()) for (const v of Object.values(VOX)) for (const src of Object.values(v))
  rawOf(src).then(b => { bufs['v:' + src] = prep(b, 2.5); }).catch(e => console.warn('[sfx] 配音讀不到', src, e));
function vox(f, k) {
  if (VOX_OFF || PROBE || PROBE_SL || muted(f)) return;
  const src = (VOX[charOf(f)] || {})[k]; if (src) play('v:' + src, VOX_V, 1, 0.02);
}
export function saveUser(items, tune = savedUser().tune) { localStorage.setItem(USER_KEY, JSON.stringify({ v: 1, saved: new Date().toISOString(), items, tune })); return reloadUser(); }
export const userTune = () => JSON.parse(JSON.stringify(TUNE));
export const saveTune = tune => saveUser(savedUser().items, tune);
if (typeof localStorage !== 'undefined') { reloadUser(); addEventListener('storage', e => { if (e.key === USER_KEY) reloadUser(); }); }   // 管理頁存了之後，開著的遊戲分頁自動換上

// slot()：一個「用途」要播的聲音 = 程式裡原本的（common 大家共用的、own 這隻角色專屬的）＋使用者自己配的
//   這隻角色有「取代」→ 只播這隻角色自己配的；全部角色有「取代」→ 不播共用的原本聲音（角色專屬的照播）；都沒有 → 原本的＋自己配的全部疊在一起
let CUR = null;   // 管理頁用：probe 時記下聲音是哪個用途
function itemsFor(f, sl) {
  const ch = f ? charOf(f) : null;
  const m = mvKey(sl), okMv = x => !x.mv || mvId(x.mv) === m;   // 有 mv 的＝只加在那一招（合併的招：J 第二下的算 J 第一下）
  const pick = c => { const l = USER.filter(x => x.slot === sl && x.ch === c && okMv(x)); return l.filter(x => x.mv || !l.some(y => y.mv && y.src === x.src)); };   // 同一個檔案兩筆（一筆只在這一招）：只播一次
  const isGone = x => !!(tuneOf(ch, CURMV, sl, uName(x)) || {}).del;   // 管理頁在這一格刪掉的（不播、也不算「取代」）
  const own = ch ? pick(ch) : [], com = pick('*');
  return { own: own.filter(x => !isGone(x)), com: com.filter(x => !isGone(x)), gone: own.concat(com).filter(isGone) };
}
// 滑桿：delay 延後毫秒、trim 剪掉開頭毫秒、len 只播幾毫秒（0＝整段）、pitch 音高倍率、vol 音量倍率
const uEx = x => x.delay || x.trim || x.len ? { when: (x.delay || 0) / 1000, off: (x.trim || 0) / 1000, len: (x.len || 0) / 1000 } : null;
const has = (f, sl) => { const r = itemsFor(f, sl); return r.own.length + r.com.length > 0; };
// ===== 2026-12-17 跑步腳步聲（fighters/_common/footsteps.js 發 'step'）=====
//   使用者：「給我角色跑步很小的聲音，應該每隻角色都要有，可以用同一個」→ 每隻角色共用一組，每步隨機換一個（不連續同一個）、音高小變化
//   ?step=1（預設：木頭地板＋球鞋，近）｜2（木頭地板快跑）｜3（木頭地板赤腳）｜off；?stepvol=0.1 改音量
const STEP_Q = Q.get('step'), STEP_SET = /^[123]$/.test(STEP_Q || '') ? STEP_Q : '1', STEP_OFF = STEP_Q === 'off';
const STEP_V = Math.max(0, Math.min(1, Q.get('stepvol') !== null && Number.isFinite(+Q.get('stepvol')) ? +Q.get('stepvol') : 0.1));
const STEP_SRC = Array.from({ length: 8 }, (_, i) => `assets/audio/step/s${STEP_SET}_${i + 1}.m4a`);
if (!STEP_OFF && !OFF && init()) for (const src of STEP_SRC) rawOf(src).then(b => { bufs['s:' + src] = prep(b, 0.4); }).catch(e => console.warn('[sfx] 腳步聲讀不到', src, e));
const stepLast = new WeakMap();
on('step', ({ f }) => {
  if (STEP_OFF || OFF || PROBE || PROBE_SL || muted(f)) return;
  let i = Math.floor(Math.random() * STEP_SRC.length); if (i === stepLast.get(f)) i = (i + 1) % STEP_SRC.length; stepLast.set(f, i);
  play('s:' + STEP_SRC[i], STEP_V, 1, 0.06);
});

// ===== 2026-12-17 輪流播：某個聲音每次觸發時跟另外幾個聲音輪流（同一隻角色的 L、J 第三下、12 連擊最後一下共用一個順序）=====
//   使用者：「43（被打飛慘叫第二版 43 號，R15-29 Man Grunting in Pain）跟 bulk 現在那幾個像 L 那些打到人的聲音交替使用，增加多樣性」
//   寫在這裡、不寫進管理頁設定：管理頁怎麼改都不會弄丟；只要那個聲音還在，就會輪流。?rot=off 關掉
const ROT = { fighter1: { 'dev/_sfx_lib8/675930.mp3': ['assets/audio/user/vox2_483253_1.m4a'] } };
const ROT_OFF = Q.get('rot') === 'off', rotN = new WeakMap();
if (!ROT_OFF && !OFF && init()) for (const v of Object.values(ROT)) for (const alts of Object.values(v)) for (const src of alts)
  rawOf(src).then(b => { bufs['r:' + src] = prep(b, 2.5); }).catch(e => console.warn('[sfx] 輪流的聲音讀不到', src, e));
function rotOf(f, x) {
  if (ROT_OFF || PROBE || PROBE_SL || !f || !x.src) return null;
  const alts = (ROT[charOf(f)] || {})[x.src]; if (!alts) return null;
  const m = rotN.get(f) || {}; rotN.set(f, m); const i = m[x.src] = ((m[x.src] ?? -1) + 1) % (alts.length + 1);
  return i ? 'r:' + alts[i - 1] : null;   // 0＝原本的聲音
}
function slot(f, sl, base = {}, k = 1, rate = 1) {
  if (muted(f)) return;
  const prev = CUR, prevCh = CURCH; CUR = sl; CURCH = f ? charOf(f) : null;
  const { own, com, gone } = itemsFor(f, sl), ownRep = own.some(x => x.mode === 'replace'), comRep = com.some(x => x.mode === 'replace');
  if (!ownRep) { if (!comRep && base.common) base.common(); if (base.own) base.own(); }
  if (PROBE_SL) PROBE_SL.push({ slot: sl, mv: mvKey(sl), ch: CURCH });
  for (const x of ownRep ? own : com.concat(own)) { const t = uTuneOf(x, CURCH, CURMV, sl), r = rotOf(f, x);
    if (r) { play(r, SLOTS[sl][1] * (t.vol ?? 1) * k, rate, 0.04); continue; }   // 輪流：這次換播另一個聲音（音量跟原本一樣，不套原本的剪短／音高）
    play(uName(x), SLOTS[sl][1] * (t.vol ?? 1) * k, rate * (t.pitch || 1), 0.04, uEx(t)); }
  if (PROBE) for (const x of gone) play(uName(x), 0, 1, 0, null, true);   // 管理頁列出「已刪除」那一行（遊戲裡不播）
  CUR = prev; CURCH = prevCh;
}

// 各個事件的音量（之後依使用者試聽再調）
const J_K = 0.6;   // 普攻聲（KAI 的 12 號）音量倍率：普攻和 12 連擊前 11 下共用
const JABV = { jab1: [0.6, 1], jab2: [0.62, 1.06], jab3: [0.75, 0.94], air: [0.65, 1.03] };   // 普攻揮出：音量、音高（第二、三段變化一點）
const LIGHT_SW = { jab1: 1, jab2: 1, jab3: 1, air: 1, dash: 1, getupAtk: 1 };
const SLASH_IDS = { jab1: 1, jab2: 1, jab3: 1, air: 1, dash: 1, strong: 1, slam: 1, getupAtk: 1 };
const jabOwn = (f, v, r) => () => { const s = per(f).jab; if (s) play(s, v, r); };
mvOn('swing', d => d.id === 'strong' ? strongMv(d.charge || 0) : mvId(d.id), ({ f, id, charge: charge0 = 0 }) => {
  const charge = L_SAME ? 0 : charge0;   // 蓄力完的 L＝L 點一下（聲音不跟著蓄力變）
  const jv = JABV[mvId(id)];
  // J：有專屬聲音的角色才出聲（KAI 的 12 號）；2026-12-16 使用者：「普攻是把兩個聲音疊在一起，這很好，但我希望 12 的聲音再小一點」→ ×0.6（約 -4 dB），打中的聲音（3D）不變
  if (jv) slot(f, 'jab', { own: jabOwn(f, jv[0] * J_K, jv[1]) }, 1, jv[1]);
  if (LIGHT_SW[id]) slot(f, 'whiffLight', {}, 1, jv ? jv[1] : 1);
  if (id === 'dash') slot(f, 'dash');
  if (SLASH_IDS[id]) slot(f, 'slash', {}, id === 'strong' ? 0.8 + 0.2 * charge : 1);
  if (id === 'strong') {   // L 出手：蓄越久越大聲、越低
    const lo = per(f).lout, s = per(f).strong;   // lout：角色自己的 L 打出去聲（AZRA，取代共用的）；strong：角色專屬疊上去的（AZRA 的銅鑼）
    slot(f, 'strong', {
      common: () => { if (!lo) play(L_SND, (SWAP ? 0.7 : 0.55) + (SWAP ? 0.3 : 0.35) * charge, 1 - 0.08 * charge); },
      own: () => { if (lo) play(lo, (SWAP ? 0.7 : 0.55) + (SWAP ? 0.3 : 0.35) * charge, 1 - 0.08 * charge); if (s) play(s, 0.6 + 0.35 * charge, 1 - 0.06 * charge); },
    }, 0.8 + 0.2 * charge, 1 - 0.06 * charge);
    if (charge > 0.05) slot(f, 'chargeRelease', {}, 0.8 + 0.2 * charge);
    if (VOX_AT === 'release' && charge0 >= VOX_MIN) vox(f, 'charge');
  }
});
mvOn('jump', d => d.air ? 'jump2' : 'jump', ({ f, air }) => {   // 跳／二段跳（目前只有 KAI 有專屬的）；沒配「空中再跳」就用「跳」的聲音、音高高一點
  const sl = air && has(f, 'jump2') ? 'jump2' : 'jump', r = air && sl === 'jump' ? 1.12 : 1;
  slot(f, sl, { own: () => { const s = per(f).jump; if (s) play(s, air ? 0.6 : 0.5, air ? 1.12 : 1); } }, 1, r);
});
const JABS = { jab1: 1, jab2: 1, jab3: 1, air: 1 };
mvOn('hit', d => d.fin ? 'fin' : d.id === 'strong' ? strongMv(d.charge || 0) : mvId(d.id || 'hit'), ({ a, fin, light, dmg: dmg0, id, charge: charge0 = 0 }) => {
  const charge = L_SAME ? 0 : charge0, dmg = L_SAME && id === 'strong' ? L_TAP_DMG : dmg0;   // 蓄力完的 L 打中＝L 點一下打中
  if (JABS[id]) {   // 角色專屬的普攻打中（KAI 61 號電擊）疊在打中聲上
    const r = id === 'jab3' ? 0.94 : 1;
    slot(a, id === 'air' && has(a, 'airHit') ? 'airHit' : 'jabHit', { own: () => { const jh = per(a).jabHit; if (jh) play(jh, 0.45, r); } }, 1, r);
  }
  if (id === 'dash') slot(a, 'dashHit');
  if (id === 'strong') slot(a, charge >= 0.98 && has(a, 'fullHit') ? 'fullHit' : 'strongHit');
  if (id === 'slam') slot(a, 'slamHit');
  slot(a, 'hitAny');
  if (fin) { slot(a, 'comboFin', { common: () => play('combo_fin', 1.0, 1, 0) }); return; }   // 12 連擊最後一擊
  if (light || dmg < 10) {   // J 一二三段、突進、空中、上升技…（有配「中命中」時，J 第三下、空中 J、突進打中改用中命中）
    const mid = light && dmg >= 6 && has(a, 'hitMid');
    slot(a, mid ? 'hitMid' : 'hitLight', { common: () => play('hit_light', 0.6 + Math.min(0.3, dmg / 25)) }, 0.9 + Math.min(0.3, dmg / 25) / 2);
  } else slot(a, 'hitHeavy', { common: () => play('hit_heavy', Math.min(1, 0.7 + dmg / 60)) }, Math.min(1.1, 0.85 + dmg / 80));   // L 重擊、下墜重擊、震飛、投擲
});
mvOn('comboPunch', () => 'combo', ({ a, n, last }) => {   // 12 連擊前 11 下：越後面越大聲、越高一點
  if (last) return;
  const r = n % 2 ? 1 : 1.06;
  // 2026-12-16 使用者：「十一連擊也跟普攻聲音一樣」→ 每一拳也疊上 J 出拳、J 打中的聲音（KAI 的 12 號、61 號；自己配的 J 聲音也算），左右拳音高交替
  slot(a, 'comboEach', {
    common: () => slot(a, 'hitLight', { common: () => play('hit_light', 0.55 + 0.03 * n, 1 + 0.01 * n) }, 0.85 + 0.03 * n, 1 + 0.01 * n),   // 換了「輕命中」的話每一拳也跟著換
    own: () => {
      slot(a, 'jab', { own: jabOwn(a, 0.62 * J_K, r) }, 0.9, r);
      slot(a, 'jabHit', { own: () => { const jh = per(a).jabHit; if (jh) play(jh, 0.4, n % 2 ? 1 : 1.05); } }, 0.9, n % 2 ? 1 : 1.05);
    },
  }, 0.9 + 0.02 * n, 1 + 0.01 * n);
});
mvOn('land', d => d.slam ? 'slam' : d.intro ? 'intro' : 'land', ({ f, impact, slam, intro }) => {
  if (slam) { slot(f, 'slam', { common: () => play(SLAM_SND, SWAP ? 0.9 : 1.0, 1, 0.02) }); return; }   // 跳＋L 砸地
  const LD = per(f).land, LV = per(f).landVol || 1;   // 角色專屬的一般落地（目前只有 AZRA）；landVol：2026-12-16 使用者「落地的聲音改到一半就好」→ AZRA 音量減半
  const base = v => ({ common: () => { if (!LD) play(LAND, v); }, own: () => { if (LD) play(LD, v * LV); } });
  if (intro) { slot(f, has(f, 'intro') ? 'intro' : 'land', base(0.9), has(f, 'intro') ? 1 : 1.3); return; }   // 開場從天而降（沒配「出場」就用落地的聲音）
  if (impact < 0.15) return;                                                  // 很小的落地（走下小坡之類）不出聲
  const v = Math.min(0.75, 0.3 + impact * 0.35);
  slot(f, 'land', base(v), v / 0.65);
});
mvOn('roll', () => 'roll', ({ f }) => slot(f, 'roll', { common: () => play('roll', 0.6) }));
mvOn('climb', () => 'climb', ({ f }) => slot(f, 'climb'));   // 2026-12-16 爬上平台（遊戲新送出的時機）
mvOn('parry', () => 'parry', ({ f }) => slot(f, 'parry'));   // 2026-12-16 彈反成功（f＝彈的人）
// 蓄力聲：一段播完接下一段（音高 = 1 + 0.5 × 蓄力進度）；swell 的角色（AZRA）只播一次、不變音高；每 30 毫秒檢查還在不在蓄力，不在就 40 毫秒淡出
//   自己配的蓄力聲：0.6 秒以下的短聲音一個接一個重複、音高往上爬；比較長的只播一次
function chargeLoop(f, m, n, swell, gain, pk = 1, ex = null) {
  if (n && !n.startsWith('u:')) { const tn = tuneOf(f ? charOf(f) : null, CURMV, 'charge', n); if (tn) { gain *= tn.vol ?? 1; pk *= tn.pitch || 1; ex = tEx(tn) || ex; } }
  if (PROBE) { PROBE.push({ n, vol: gain, rate: pk, slot: 'charge', ch: f ? charOf(f) : null, mv: CURMV, mode: swell ? '只播一次，最大聲對準蓄滿' : '蓄力中一直重複、音高往上爬' }); return; }
  if (!n || !ctx || !bufs[n]) return;
  unlock(); if (ctx.state !== 'running') return;
  const still = () => f.move === m && m.phase === 'charge';
  const g = ctx.createGain(); g.gain.value = gain; g.connect(master);
  let src = null, done = false, first = true;
  const off = ex && ex.off ? Math.min(ex.off, Math.max(0, bufs[n].duration - 0.02)) : 0, len = ex && ex.len || 0;
  const next = () => {
    if (done || !still()) return stop();
    src = ctx.createBufferSource(); src.buffer = bufs[n]; src.playbackRate.value = (swell ? 1 : 1 + 0.5 * Math.min(1, m.charge || 0)) * pk;
    const t0 = ctx.currentTime + (first && ex && ex.when || 0); first = false;   // 延後只有第一段
    src.connect(g); src.onended = swell ? null : next; src.start(t0, off); if (len) src.stop(t0 + len); LOG.push(n + ' x' + src.playbackRate.value.toFixed(2)); if (LOG.length > 60) LOG.shift();
  };
  const stop = () => { if (done) return; done = true; clearInterval(iv); const t = ctx.currentTime; g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.04); if (src) { src.onended = null; try { src.stop(t + 0.05); } catch (e) {} } };
  const iv = setInterval(() => { if (!still()) stop(); }, 30);
  next();
}
mvOn('chargeStart', () => 'strongC', ({ f, m }) => {
  if (muted(f)) return;
  if (VOX_AT === 'start') vox(f, 'charge');
  const { own, com } = itemsFor(f, 'charge'), ownRep = own.some(x => x.mode === 'replace'), comRep = com.some(x => x.mode === 'replace');
  const n = per(f).charge, swell = !!per(f).swell;
  if (!ownRep && n) chargeLoop(f, m, n, swell, swell ? 0.75 : 0.5);   // 程式裡原本的（KAI 25 號、AZRA 27 號）；共用的原本沒有蓄力聲，comRep 不影響
  if (PROBE_SL) PROBE_SL.push({ slot: 'charge', mv: CURMV, ch: f ? charOf(f) : null });
  for (const x of ownRep ? own : com.concat(own)) { const b = bufs[uName(x)], t = uTuneOf(x, f ? charOf(f) : null, CURMV, 'charge'); chargeLoop(f, m, uName(x), b ? b.duration >= 0.6 : true, SLOTS.charge[1] * (t.vol ?? 1), t.pitch || 1, uEx(t)); }
});
mvOn('collapse', () => 'collapse', () => slot(null, 'collapse', { common: () => play('collapse', 0.9, 1, 0.02) }));

// 管理頁：單獨試聽一個聲音，套用這隻角色、這個用途的滑桿（自己配的聲音用它自己的設定）
export function preview(n, ch, sl, mv = '') {
  const pc = CUR, pch = CURCH, pm = CURMV; CUR = sl || null; CURCH = ch || null; CURMV = mv || '';
  try {
    if (n.startsWith('u:')) { const src = n.slice(2), okm = i => !i.mv || i.mv === (sl === 'slash' ? '' : mv), x = USER.find(i => i.src === src && i.slot === sl && i.ch === ch && okm(i)) || USER.find(i => i.src === src && i.slot === sl && okm(i)) || USER.find(i => i.src === src);
      if (x) { const t = uTuneOf(x, ch, mv, x.slot); play(n, SLOTS[x.slot][1] * (t.vol ?? 1), t.pitch || 1, 0, uEx(t)); } else play(n, 1, 1, 0); }
    else play(n, 1, 1, 0);
  } finally { CUR = pc; CURCH = pch; CURMV = pm; }
}
// 測試用：主控台打 __sfx() 看狀態；__sfx('hit_heavy') 直接播
window.__sfx = n => { if (n) { play(n, 1, 1, 0); } return { state: ctx && ctx.state, off: OFF, vol: VOL, land: LAND, loaded: Object.keys(bufs), log: LOG.slice(-20) }; };
