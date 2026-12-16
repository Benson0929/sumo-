// 2026-12-16 音效設定（使用者在音效管理頁 dev/sfx_board.html 調好的混音）
//   線上遊戲、還沒在這台電腦存過設定的瀏覽器都用這一份；只有改這個檔案（push 到 GitHub）才會變 → 只有作者能改
//   這台電腦的瀏覽器存過（localStorage）就用存的那一份（方便邊調邊聽）
//   FILES：自己配的聲音原本放在 dev 的挑選資料夾（不上線）→ 上線用的那一份放在 assets/audio/user/
export const SETTINGS = {
 "v": 1,
 "items": [],
 "tune": {
  "fighter1|hitLight|hit_light": {
   "vol": 0.85,
   "len": 2000,
   "pitch": 1.33
  },
  "fighter2|hitLight|hit_light": {
   "vol": 0.85,
   "len": 2000,
   "pitch": 1.33
  },
  "fighter4|hitLight|hit_light": {
   "vol": 0.85,
   "len": 2000,
   "pitch": 1.33
  },
  "fighter5|hitLight|hit_light": {
   "vol": 0.85,
   "len": 2000,
   "pitch": 1.33
  },
  "fighter3|jab|kai_j": {
   "vol": 0.8,
   "len": 2050,
   "pitch": 1.23
  },
  "fighter3|jabHit|kai_jhit": {
   "vol": 0.65,
   "len": 2600,
   "pitch": 1.16
  },
  "fighter3|hitLight|hit_light": {
   "vol": 0.35,
   "len": 2000,
   "pitch": 1.33
  }
 }
};
export const FILES = {};
