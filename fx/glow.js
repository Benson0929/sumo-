// 2026-12-01 從 sumo.html 搬出來：畫面上還活著的發光特效數量（大於 0 才開泛光，省效能）
export let glowFx = 0;
export const glowAdd = () => { glowFx++; };
export const glowRelease = () => { glowFx = Math.max(0, glowFx - 1); };
