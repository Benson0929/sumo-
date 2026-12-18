// 2026-12-11 使用者：手把震動回饋（強度「明顯一點」）
//   被打中：被打的人震，招越重越強、被打飛最強
//   12 連擊：開始時兩人一震；每一拳兩人都短震（被打的人比較強）；最後一擊大震，確定打出場更長
//   扳機震動：按住重擊蓄力時，右扳機（RT）裡的馬達跟著蓄力越震越強
// 第一支手把＝1P；雙人模式第二支＝2P。CPU 沒有手把就不震。網址 ?rumble=0 關掉
import { TWO_P } from './params.js';

const OFF = new URLSearchParams(location.search).get('rumble') === '0';
// 2026-12-18 使用者：「加上打到人的時候手把也會微微震動」→ 原本只有被打的人震（單人打電腦時，打中的人手把完全不震）
//   出手打中的人也輕輕震一下（比被打的人弱很多）；網址 ?atkrum=off 關、?atkrum=2 強兩倍（調手感用）
export const ATK_K = (q => q === 'off' || q === '0' ? 0 : q !== null && Number.isFinite(+q) && +q > 0 ? +q : 1)(new URLSearchParams(location.search).get('atkrum'));
let player = null, cpu = null;
export function bindRumble(o) { ({ player, cpu } = o); }

function padOf(f) {
  if (OFF || !navigator.getGamepads) return null;
  const n = f === player ? 0 : TWO_P && f === cpu ? 1 : -1;
  if (n < 0) return null;
  const list = [...navigator.getGamepads()].filter(g => g && g.connected);   // 跟 input.js 的 padFor 一樣：第 n 支連上的手把
  return list[n] || null;
}
// 每支手把記住正在震的強度和結束時間：比較弱的震動不會蓋掉正在進行的大震
const busy = new Map();
export function rumble(f, strong, weak, ms) {
  const g = padOf(f), a = g && g.vibrationActuator; if (!a) return;
  const now = performance.now(), b = busy.get(g.index);
  if (b && now < b.until && strong < b.level) return;
  busy.set(g.index, { until: now + ms, level: strong });
  a.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }).catch(() => {});
}
// 扳機震動（Xbox 手把才有）：蓄力中每一小段時間重送一次，放開或出手後自己停
const trigT = new Map();
export function triggerRumble(f, right) {
  const g = padOf(f), a = g && g.vibrationActuator; if (!a || !(a.effects || []).includes('trigger-rumble')) return;
  const now = performance.now();
  if (now - (trigT.get(g.index) || 0) < 80) return;
  const b = busy.get(g.index); if (b && now < b.until) return;   // 正在震（例如剛被打中）就不插進來
  trigT.set(g.index, now);
  a.playEffect('trigger-rumble', { duration: 120, rightTrigger: Math.min(1, right), leftTrigger: 0, strongMagnitude: 0, weakMagnitude: 0 }).catch(() => {});
}
