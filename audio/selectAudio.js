// 選角畫面的聲音（2026-12-15 使用者：「我想要用 imit_chihiro.wav 作為選角的背景音樂，可以小聲一點，
//   等到要吸進螢幕時加上那個『重擊』，『轟——』那團沙沙的雜音可以小聲一點」）
//   背景音樂＝assets/audio/select_bgm.m4a：照 imit_chihiro 做成可以無縫循環的一輪（110 BPM、四個和弦各兩小節＝32 拍＝17.4545 秒）
//   重擊＝assets/audio/select_impact.m4a：「轟」（沙沙雜音，已調小）＋低音「咚」＋殘響；放的那一刻音樂收掉
//   預設：重擊落在確定後鏡頭開始加速被吸進去的那一刻（推進 3.2 秒的 42%，約 1.3 秒）
//   2026-12-15 使用者：「重擊要慢慢淡出。然後音樂再小聲，這只是背景音樂，還會有角色發出聲音」
//     → 音樂 0.35 → 0.18 倍；重擊檔拉長到 5 秒、2.5 秒起平滑淡出；重擊改由外層 opening.html 播（地下室頁推到底就被拿掉，
//       在裡面播會被切斷），尾巴一路延續到比賽畫面淡入
//   網址：?selbgm=off 不放音樂；?selvol=0.18 音樂音量（0～1）；?selimp=confirm 重擊改在按確定那一下；?selimp=off 不放重擊
//   瀏覽器規定：要先按過鍵盤或點過畫面才能出聲（只用手把按的話，瀏覽器不算，會沒有聲音）
const Q = new URLSearchParams(location.search);
const num = (k, d) => (Q.has(k) && Q.get(k) !== '' && Number.isFinite(+Q.get(k)) ? +Q.get(k) : d);
const BGM_ON = Q.get('selbgm') !== 'off', IMP_MODE = (Q.get('selimp') || 'suck').toLowerCase();
const BGM_VOL = Math.max(0, Math.min(1, num('selvol', 0.18))), IMP_VOL = 0.9;
const IMP_K = IMP_MODE === 'confirm' ? 0 : 0.42;   // 推進進度到哪裡放重擊（0.42＝開始被吸進去）
const LOOP_LEN = 769745 / 44100;   // 一輪的長度（秒）：檔案多錄了 0.5 秒下一輪的開頭，循環只用前面這段
// 2026-12-19 使用者在 dev/sfx_pick3.html 挑的選單音效（Freesound CC0）：移動游標＝4F「Soft UI Button Click」by Jummit #528561、確定＝5A「Menu Select」by pumodi #150222
//   ?menusfx=off 關；?menuvol=1 音量倍率
const MENU_ON = Q.get('menusfx') !== 'off', MENU_K = Math.max(0, Math.min(3, num('menuvol', 1))), MENU_V = { move: 0.35, confirm: 0.6 };
const URLS = { move: new URL('../assets/audio/menu_move.wav?v=1', import.meta.url).href, confirm: new URL('../assets/audio/menu_confirm.wav?v=1', import.meta.url).href, bgm: new URL('../assets/audio/select_bgm.m4a?v=1', import.meta.url).href, imp: new URL('../assets/audio/select_impact.m4a?v=4', import.meta.url).href };   // 相對於這個檔案（地下室頁、首頁都能用）
const HOSTED = window.parent !== window;   // 在首頁的框裡：重擊交給首頁播
const HOST_BGM = HOSTED && Q.has('hostbgm');   // 2026-12-19 首頁從電梯就開始放選角音樂（selBgmHost）：這頁不自己放，只通知首頁「進選角了」「要停了」
const hostPost = (cmd, fade) => { try { window.parent.postMessage({ sumo: 'sel-bgm', cmd, fade }, location.origin); } catch (e) {} };
let hostFull = false;

let ctx = null, master = null, bgm = null, impSrc = null, impFired = false;
const bufs = {}, loading = {};
const getCtx = () => {
  if (ctx) return ctx; const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
  ctx = new C(); master = ctx.createGain(); master.connect(ctx.destination); an = ctx.createAnalyser(); an.fftSize = 2048; master.connect(an); return ctx; };
// 測試用：主控台打 __selAudio() 看狀態和現在的音量（分貝）
let an = null; const _ab = new Float32Array(2048);
window.__selAudio = () => { let db = -Infinity; if (an) { an.getFloatTimeDomainData(_ab); let e = 0; for (const v of _ab) e += v * v; db = 10 * Math.log10(e / _ab.length + 1e-12); }
  return { state: ctx && ctx.state, bgm: !!bgm, impFired, loaded: Object.keys(bufs).map(k => k + ' ' + bufs[k].duration.toFixed(3) + 's@' + bufs[k].sampleRate), db: +db.toFixed(1) }; };
const load = name => loading[name] || (loading[name] = fetch(URLS[name]).then(r => r.arrayBuffer())
  .then(ab => new Promise((ok, no) => getCtx().decodeAudioData(ab, ok, no))).then(b => (bufs[name] = b)).catch(e => { console.warn('選角聲音讀不到', name, e); }));
// AAC 檔開頭可能多一小段編碼器空白（有些瀏覽器解碼時不會剪掉）→ 用長度判斷要不要跳過
const lead = (b, len) => (b.duration > len + 0.03 ? 2112 / 44100 : 0);   // len＝原本的長度（秒）

export function selAudioPreload() { if (!getCtx()) return; if (MENU_ON) { load('move'); load('confirm'); } if (BGM_ON && !HOST_BGM) load('bgm'); if (IMP_MODE !== 'off' && !HOSTED) load('imp'); }
export function selAudioUnlock() { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); }

function bgmStart() {
  if (HOST_BGM) { if (!hostFull) { hostFull = true; hostPost('full'); } return; }   // 首頁在放：叫它 1.2 秒內補到選角的音量
  if (!BGM_ON || bgm || !getCtx()) return; const b = bufs.bgm; if (!b) { load('bgm'); return; }
  const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime, o = lead(b, 17.9545);
  s.buffer = b; s.loop = true; s.loopStart = o; s.loopEnd = o + LOOP_LEN;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(BGM_VOL, t + 1.2);   // 選角畫面浮出時慢慢進來
  s.connect(g); g.connect(master); s.start(t, o); bgm = { s, g }; }
function bgmStop(fade) {
  if (HOST_BGM) { hostFull = false; return; }   // 首頁在放：回到 PRESS START 畫面也不停（音樂從電梯就一直在）
  if (!bgm) return; const t = ctx.currentTime, { s, g } = bgm; bgm = null;
  g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade); s.stop(t + fade + 0.05); }
function impactPlay() {
  if (IMP_MODE === 'off' || !getCtx()) return; selAudioUnlock(); if (!bufs.imp) { load('imp'); return; }
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = bufs.imp; g.gain.value = IMP_VOL;
  s.connect(g); g.connect(master); s.start(ctx.currentTime, lead(bufs.imp, 5.0)); impSrc = { s, g }; }
function impact() {
  if (HOST_BGM) hostPost('stop', 0.12);
  bgmStop(0.12); if (IMP_MODE === 'off') return;
  if (HOSTED) { try { window.parent.postMessage({ sumo: 'sel-impact' }, location.origin); return; } catch (e) {} }
  impactPlay(); }
// 選單音效：name＝'move'（換格、取消）／'confirm'（PRESS START、確定、2P 加入）
export function selSfx(name) {
  if (!MENU_ON || !getCtx() || ctx.state !== 'running') return; const b = bufs[name]; if (!b) { load(name); return; }
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = (MENU_V[name] || 0.5) * MENU_K; s.connect(g); g.connect(master); s.start(); }
// 2026-12-19 使用者：「把電梯的音效改掉，從電梯就開始播選角音樂，但一開始很小聲，會一直逐漸變大聲直到選角動畫的那個音量」
//   → 首頁（opening.html）呼叫 selBgmHost()：音樂改由首頁放（地下室頁、選角頁都在框裡，換來換去音樂不會斷），電梯一開始就放
//   音量：從選角音量的 -30 dB 開始，每秒加一樣多 dB（聽起來是等速變大），電梯開始後 28 秒剛好到選角的音量（BGM_VOL）
//     電梯 14 秒＋地下室走 5 秒 → 走到遊戲機前大約是選角音量的 -10 dB，在 PRESS START 畫面繼續慢慢變大
//   跳過開場（直接到遊戲機前）→ 0.5 秒內追到「走到遊戲機前」該有的大小；進選角畫面時還沒到 → 1.2 秒補到選角的音量
//   瀏覽器還不准出聲（還沒按過鍵盤／點過畫面）：等准了才開始放，音量照那時候該有的大小
//   網址：?elevbgm=off 換回原本（電梯有自己的聲音、進選角才放音樂）；?bgmramp=28 幾秒變到選角音量；?bgmfrom=-30 一開始小幾 dB
const RAMP = Math.max(1, num('bgmramp', 28)), FROM_DB = Math.min(0, num('bgmfrom', -30)), CAB_AT = 19;   // CAB_AT：電梯開始後大約幾秒走到遊戲機前
export function selBgmHost() {
  if (!BGM_ON || !getCtx()) return null;
  const g = ctx.createGain(); g.gain.value = 0; g.connect(master);
  let story0 = null, src = null, full = false, stopped = false;
  const tiny = 1e-4, top = Math.max(tiny, BGM_VOL);
  const gainAt = u => Math.max(tiny, BGM_VOL * Math.pow(10, FROM_DB * (1 - Math.min(1, Math.max(0, u) / RAMP)) / 20));
  const storyT = () => (story0 === null ? 0 : (performance.now() - story0) / 1000);
  const sched = fade => {   // 從現在的大小，接到曲線上該有的大小，再照曲線排到選角音量
    const t = ctx.currentTime, p = g.gain, cur = Math.max(tiny, p.value), u = storyT();
    p.cancelScheduledValues(t); p.setValueAtTime(cur, t);
    if (full) { p.linearRampToValueAtTime(BGM_VOL, t + 1.2); return; }
    p.exponentialRampToValueAtTime(gainAt(u + fade), t + fade);
    const rest = RAMP - (u + fade); if (rest > 0) p.exponentialRampToValueAtTime(top, t + fade + rest);
  };
  const tryStart = () => {
    if (stopped || src || story0 === null || !bufs.bgm || ctx.state !== 'running') return;
    const b = bufs.bgm, o = lead(b, 17.9545); src = ctx.createBufferSource(); src.buffer = b; src.loop = true; src.loopStart = o; src.loopEnd = o + LOOP_LEN;
    src.connect(g); src.start(ctx.currentTime, o); sched(0.3);
  };
  ctx.addEventListener('statechange', tryStart); load('bgm').then(tryStart);
  for (const ev of ['keydown', 'pointerdown']) addEventListener(ev, selAudioUnlock, true);
  const api = {
    start(at = 0) { if (story0 !== null) return; story0 = performance.now() - at * 1000; tryStart(); },   // 電梯開始（at＝從故事的第幾秒開始）
    skip() { if (story0 === null || storyT() < CAB_AT) story0 = performance.now() - CAB_AT * 1000; if (src) sched(0.5); else tryStart(); },   // 跳到遊戲機前
    full() { full = true; if (story0 === null) story0 = performance.now() - RAMP * 1000; if (src) sched(0); else tryStart(); },   // 進選角畫面
    stop(f = 0.12) { stopped = true; if (!src) return; const t = ctx.currentTime, p = g.gain; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(0, t + f); src.stop(t + f + 0.05); src = null; },
    state: () => ({ ctx: ctx.state, playing: !!src, gain: +g.gain.value.toFixed(4), db: +(20 * Math.log10(Math.max(tiny, g.gain.value) / top)).toFixed(1), story: +storyT().toFixed(1), full }),   // db：比選角音量小幾 dB
  };
  addEventListener('message', e => { if (e.origin !== location.origin || !e.data || e.data.sumo !== 'sel-bgm') return;
    if (e.data.cmd === 'full') api.full(); else if (e.data.cmd === 'stop') api.stop(e.data.fade || 0.12); });
  window.__selBgm = api;   // 測試用
  return api;
}
// 首頁（opening.html）呼叫：先讀好重擊，收到地下室頁的 sel-impact 就播（完整淡出，不會被換頁切斷）
export function selImpactHost() {
  if (IMP_MODE === 'off' || !getCtx()) return; load('imp');
  for (const ev of ['keydown', 'pointerdown']) addEventListener(ev, selAudioUnlock, true);
  addEventListener('message', e => { if (e.origin === location.origin && e.data && e.data.sumo === 'sel-impact') impactPlay(); }); }

// 每一格呼叫：select＝選角畫面在不在；zoomK＝確定後推進的進度（0～1，還沒確定＝-1）
export function selAudioFrame(select, zoomK) {
  if (!ctx) return;
  if (!select) { bgmStop(0.4); impFired = false; return; }
  if (zoomK < 0) { impFired = false; bgmStart(); return; }   // 還在選：放音樂（?poptest 播完回到選角也會重新開始）
  if (!impFired && zoomK >= IMP_K) { impFired = true; impact(); }
  if (impSrc && !HOSTED && zoomK >= 0.9) { const t = ctx.currentTime, g = impSrc.g.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + 0.3); impSrc = null; }   // 單獨開地下室頁（沒有首頁）時：推到底就換頁，尾巴先收掉
}
