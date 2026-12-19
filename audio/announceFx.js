// 2026-12-19 使用者：「go 跟 game over 的頻率太低，你可以做一個可以讓我調整的工具嗎」
//   → 調音工具頁 dev/announce_tune.html 跟遊戲（audio/sfx.js）共用這支：同一個處理方式，工具裡聽到的＝遊戲裡聽到的
//   處理：音高（半音；可選「保持長度」）→ 切掉低頻 → 低音 → 高音（亮度）；音量在播的時候乘
//   數值存在這台電腦瀏覽器的 localStorage（ANN_KEY）；線上版沒有 localStorage 的設定 → 用 ANN_DEFAULT（要上線時把調好的數值寫進這裡）
export const ANN_KEY = 'sumo_announce_v1';
export const ANN_NAMES = { go: '開場 GO', game_over: '結束 GAME OVER' };
// st 音高（半音，+12＝高八度）、keep 保持長度（不變快）、hp 切掉這個頻率以下（Hz，0＝不切）、low 低音（dB）、high 高音（dB）、vol 音量倍率
// 2026-12-19 使用者在調音工具調好貼回來的（原本全部 0、音量 1）：
//   GO：+3 半音、切 300 Hz 以下、低音 -14 dB、高音 +3 dB、音量 ×0.6；GAME OVER：+1.5 半音、切 320 Hz 以下、低音 -12 dB、高音 +12 dB、音量 ×0.6
export const ANN_DEFAULT = {
  go: { st: 3, keep: false, hp: 300, low: -14, high: 3, vol: 0.6 },
  game_over: { st: 1.5, keep: false, hp: 320, low: -12, high: 12, vol: 0.6 },
};
export const annSaved = () => {
  let j = null; try { j = JSON.parse(localStorage.getItem(ANN_KEY) || 'null'); } catch (e) {}
  const o = {}; for (const k in ANN_DEFAULT) o[k] = { ...ANN_DEFAULT[k], ...(j && j[k] || {}) }; return o; };

// 「保持長度」：先把聲音拉長 r 倍（音高不變，WSOLA：每一小段都找跟上一段波形最接上的位置再疊，低沉人聲才不會互相抵消變糊），
//   再整段加快 r 倍播 → 長度回到原本、音高高 r 倍。找位置用左右聲道平均，各聲道用同一組位置（立體聲不會歪）
function stretchPos(mono, a) {
  const n = mono.length, N = 2048, Hs = N / 2, Ha = Hs / a, D = 400, out = [];
  const frames = Math.ceil((n * a) / Hs) + 1; let prev = 0;
  for (let k = 0; k < frames; k++) {
    const nom = Math.round(k * Ha); let best = nom;
    if (k > 0) {
      const tgt = prev + Hs; let bv = -Infinity;
      for (let d = -D; d <= D; d++) {
        const p = nom + d; if (p < 0 || p + N > n) continue;
        let s = 0; for (let i = 0; i < N; i += 8) { const t = tgt + i; s += mono[p + i] * (t < n ? mono[t] : 0); }
        if (s > bv) { bv = s; best = p; }
      }
    }
    out.push(best); prev = best;
  }
  return out;
}
function stretchWith(data, pos, len) {
  const n = data.length, N = 2048, Hs = N / 2, out = new Float32Array(len), ws = new Float32Array(len);
  const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
  pos.forEach((p, k) => { for (let i = 0; i < N; i++) { const y = k * Hs + i; if (y >= len) break; const x = p + i; out[y] += (x >= 0 && x < n ? data[x] : 0) * win[i]; ws[y] += win[i]; } });
  for (let i = 0; i < len; i++) if (ws[i] > 1e-3) out[i] /= ws[i];
  return out;
}

// 處理好一個聲音（回傳新的 AudioBuffer）；peak＞0.99 會自動壓下來避免破音（回傳的 b.__limited 記下壓了多少 dB）
export async function annRender(raw, c) {
  const r = Math.pow(2, (c.st || 0) / 12), sr = raw.sampleRate, ch = raw.numberOfChannels;
  let src = raw, rate = r;
  if (c.keep && Math.abs(r - 1) > 1e-4) {
    const C = window.OfflineAudioContext || window.webkitOfflineAudioContext, L = Math.ceil(raw.length * r), tmp = new C(ch, L, sr).createBuffer(ch, L, sr);
    const mono = new Float32Array(raw.length); for (let k = 0; k < ch; k++) { const d = raw.getChannelData(k); for (let i = 0; i < d.length; i++) mono[i] += d[i] / ch; }
    const pos = stretchPos(mono, r);
    for (let k = 0; k < ch; k++) tmp.copyToChannel(stretchWith(raw.getChannelData(k), pos, L), k);
    src = tmp;   // 拉長 r 倍，下面再加快 r 倍播
  }
  const len = Math.max(1, Math.ceil(src.length / rate) + 64);
  const C = window.OfflineAudioContext || window.webkitOfflineAudioContext, oc = new C(ch, len, sr);
  const s = oc.createBufferSource(); s.buffer = src; s.playbackRate.value = rate;
  let node = s;
  if (c.hp > 0) { const f = oc.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = c.hp; f.Q.value = 0.707; node.connect(f); node = f; }
  if (c.low) { const f = oc.createBiquadFilter(); f.type = 'lowshelf'; f.frequency.value = 250; f.gain.value = c.low; node.connect(f); node = f; }
  if (c.high) { const f = oc.createBiquadFilter(); f.type = 'highshelf'; f.frequency.value = 2500; f.gain.value = c.high; node.connect(f); node = f; }
  node.connect(oc.destination); s.start();
  const b = await oc.startRendering();
  let pk = 0; for (let k = 0; k < ch; k++) { const d = b.getChannelData(k); for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > pk) pk = v; } }
  b.__limited = 0;
  if (pk > 0.99) { const g = 0.99 / pk; for (let k = 0; k < ch; k++) { const d = b.getChannelData(k); for (let i = 0; i < d.length; i++) d[i] *= g; } b.__limited = +(20 * Math.log10(pk / 0.99)).toFixed(1); }
  return b;
}
