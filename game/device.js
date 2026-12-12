// 2026-12-11 使用者：不拆「電腦／手把」兩個模式，改成看 1P 最後碰的是鍵盤還是手把，自動切換
//   會跟著換的：畫面上的按鍵提示（左上角、教程、12 連擊提示、輔助瞄準提示）、輔助瞄準預設（手把＝開、鍵盤＝關；自己按過開關就照自己的）
import { TWO_P } from './params.js';
export const dev = { p1: TWO_P ? 'pad' : 'kb' };
const subs = [];
export const onDev = fn => subs.push(fn);
export function setDev(d) {
  if (dev.p1 === d) return;
  dev.p1 = d;
  document.body.classList.toggle('dev-pad', d === 'pad');
  for (const fn of subs) fn(d);
}
export const isPad = () => dev.p1 === 'pad';
if (TWO_P) document.body.classList.add('dev-pad');
