// 2026-12-16 音效設定（使用者在音效管理頁 dev/sfx_board.html 調好的混音）
//   線上遊戲、還沒在這台電腦存過設定的瀏覽器都用這一份；只有改這個檔案（push 到 GitHub）才會變 → 只有作者能改
//   這台電腦的瀏覽器存過（localStorage）就用存的那一份（方便邊調邊聽）
//   FILES：自己配的聲音原本放在 dev 的挑選資料夾（不上線）→ 上線用的那一份放在 assets/audio/user/
export const SETTINGS = {
 "v": 1,
 "items": [
  {
   "ch": "fighter5",
   "slot": "dash",
   "mode": "add",
   "vol": 0.85,
   "src": "assets/audio/sfx/azra_j.wav",
   "label": "AZRA 16 Magic Whoosh（厚、悶）",
   "mv": "dash",
   "len": 850,
   "pitch": 1.03
  },
  {
   "ch": "fighter5",
   "slot": "comboFin",
   "mode": "add",
   "vol": 0.49,
   "src": "assets/audio/sfx/azra_j.wav",
   "label": "AZRA 16 Magic Whoosh（厚、悶）",
   "mv": "fin",
   "len": 850,
   "pitch": 1.03
  },
  {
   "ch": "fighter5",
   "slot": "strong",
   "mode": "add",
   "vol": 0.79,
   "src": "assets/audio/sfx/azra_j.wav",
   "label": "AZRA 16 Magic Whoosh（厚、悶）",
   "mv": "strong",
   "len": 2150,
   "pitch": 0.61
  },
  {
   "ch": "fighter5",
   "slot": "jump",
   "mode": "add",
   "vol": 0.81,
   "src": "assets/audio/sfx/whiff_heavy.wav",
   "label": "2G 低沉咻",
   "mv": "jump",
   "pitch": 0.76
  },
  {
   "ch": "fighter5",
   "slot": "slam",
   "mode": "add",
   "vol": 0.56,
   "src": "assets/audio/sfx/azra_j.wav",
   "label": "AZRA 16 Magic Whoosh（厚、悶）",
   "mv": "slam",
   "len": 2150,
   "pitch": 0.61
  },
  {
   "ch": "fighter5",
   "slot": "jump",
   "mode": "add",
   "vol": 0.7,
   "src": "assets/audio/sfx/whiff_heavy.wav",
   "label": "2G 低沉咻",
   "mv": "jump2",
   "pitch": 0.68
  },
  {
   "ch": "fighter5",
   "slot": "land",
   "mode": "add",
   "vol": 0.58,
   "src": "assets/audio/sfx/whiff_heavy.wav",
   "label": "2G 低沉咻",
   "mv": "land",
   "pitch": 0.76
  },
  {
   "ch": "fighter5",
   "slot": "intro",
   "mode": "add",
   "vol": 0.28,
   "src": "assets/audio/sfx/combo_fin.wav",
   "label": "7F 12 連擊最後一下",
   "mv": "intro",
   "len": 2000,
   "pitch": 1.96
  }
 ],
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
  },
  "fighter5|hitLight|hit_light": {
   "vol": 0.85,
   "len": 2000,
   "pitch": 1.33
  },
  "fighter5|jab1|hitLight|hit_light": {
   "vol": 0.55,
   "len": 2000,
   "pitch": 1.33
  },
  "fighter5|jab2|hitLight|hit_light": {
   "vol": 0.55,
   "len": 2000,
   "pitch": 1.33
  },
  "fighter5|air|jab|azra_j": {
   "vol": 1.2,
   "len": 850
  },
  "fighter5|air|hitLight|hit_light": {
   "vol": 0.05,
   "len": 1050,
   "pitch": 0.59
  },
  "fighter5|jab2|jab|azra_j": {
   "vol": 0.1,
   "len": 2000,
   "pitch": 1.33
  },
  "fighter5|dash|hitLight|hit_light": {
   "vol": 0.45,
   "len": 1700,
   "pitch": 0.97
  },
  "fighter5|combo|hitLight|hit_light": {
   "vol": 0.4,
   "len": 400,
   "pitch": 0.93
  },
  "fighter5|combo|jab|azra_j": {
   "vol": 0.7,
   "len": 600,
   "pitch": 0.97
  },
  "fighter5|fin|comboFin|u:assets/audio/sfx/azra_j.wav": {
   "vol": 0.5,
   "len": 2150,
   "pitch": 0.61
  },
  "fighter5|strong|strong|azra_l": {
   "del": 1
  },
  "fighter5|strong|strong|azra_lout": {
   "del": 1
  },
  "fighter5|strongC|strong|azra_l": {
   "del": 1
  },
  "fighter5|strongC|hitHeavy|hit_heavy": {
   "vol": 0.35,
   "len": 2000,
   "pitch": 1.33
  },
  "fighter5|strongC|strong|azra_lout": {
   "vol": 0.8,
   "len": 2150,
   "pitch": 0.61
  },
  "fighter5|jab3|jab|azra_j": {
   "vol": 0.75,
   "pitch": 1.2
  },
  "fighter5|jab3|hitLight|hit_light": {
   "vol": 0.85,
   "len": 2300,
   "pitch": 0.75
  },
  "fighter5|jab1|jab|azra_j": {
   "vol": 0.25,
   "len": 2000,
   "pitch": 1.33
  },
  "fighter5|fin|comboFin|combo_fin": {
   "vol": 0.25,
   "len": 2000,
   "pitch": 1.96
  },
  "fighter5|strong|hitHeavy|hit_heavy": {
   "vol": 0.3,
   "len": 1700,
   "pitch": 0.66
  },
  "fighter5|strongC|charge|azra_charge": {
   "vol": 0.2,
   "len": 2900,
   "pitch": 0.82
  },
  "fighter5|slam|slam|whiff_heavy": {
   "del": 1
  },
  "fighter5|slam|slam|u:assets/audio/sfx/azra_j.wav": {
   "len": 2150,
   "pitch": 0.61
  },
  "fighter5|slam|hitHeavy|hit_heavy": {
   "vol": 0.5,
   "len": 1250,
   "pitch": 0.64
  },
  "fighter5|jump|jump|u:assets/audio/sfx/whiff_heavy.wav": {
   "vol": 0.7,
   "pitch": 0.76
  },
  "fighter5|upSpec|hitLight|hit_light": {
   "del": 1
  },
  "fighter5|land|land|azra_land": {
   "vol": 0.55,
   "pitch": 0.57
  },
  "fighter5|land|land|u:assets/audio/sfx/whiff_heavy.wav": {
   "vol": 0.15,
   "len": 2450,
   "pitch": 0.76
  },
  "fighter5|intro|intro|azra_land": {
   "vol": 0.55,
   "len": 1400,
   "pitch": 0.5
  },
  "fighter5|intro|intro|u:assets/audio/sfx/combo_fin.wav": {
   "vol": 0.3,
   "len": 1300,
   "pitch": 1.49
  },
  "fighter5|roll|roll|roll": {
   "vol": 0.2
  }
 }
};
export const FILES = {};
