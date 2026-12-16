// 遊戲事件（2026-12-16 接戰鬥音效時加的）：game 只發事件，audio／fx 聽事件自己反應
//   emit('land', { f, impact })：game 這層不知道誰在聽，也不直接播聲音
//   之後做 rollback 時：倒帶重算的那幾格不要 emit（或在這裡擋掉），才不會重複播
const L = {};
export const on = (name, fn) => { (L[name] || (L[name] = [])).push(fn); return fn; };
export const emit = (name, data) => {
  const a = L[name]; if (!a) return;
  for (const fn of a) { try { fn(data); } catch (e) { console.warn('[events]', name, e); } }
};
