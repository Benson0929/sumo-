// 2026-12-01：鏡頭的共用狀態（原本是 sumo.html 裡分散的變數，鏡頭、物理、視窗大小都會讀寫）
export const V = {
  camYaw: 0,      // 鏡頭繞平台的轉角
  camLookY: 0,    // 鏡頭看的高度
  aspectK: 1,     // 畫面較窄時把鏡頭拉遠的倍率
};
