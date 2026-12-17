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
  },
  {
   "ch": "fighter4",
   "slot": "airHit",
   "mode": "add",
   "vol": 1,
   "src": "dev/_sfx_lib5/799184.mp3",
   "label": "CORVUS 36 gongcrash 1 short",
   "mv": "air"
  },
  {
   "ch": "fighter4",
   "slot": "jab",
   "mode": "add",
   "vol": 1,
   "src": "dev/_sfx_lib5/693582.mp3",
   "label": "CORVUS 73 drop-item-heavy2.mp3",
   "mv": "jab1"
  },
  {
   "ch": "fighter4",
   "slot": "jab",
   "mode": "add",
   "vol": 1,
   "src": "dev/_sfx_lib5/693582.mp3",
   "label": "CORVUS 73 drop-item-heavy2.mp3",
   "mv": "jab3"
  },
  {
   "ch": "fighter4",
   "slot": "airHit",
   "mode": "add",
   "vol": 1,
   "src": "dev/_sfx_lib5/693582.mp3",
   "label": "CORVUS 73 drop-item-heavy2.mp3",
   "mv": "air"
  },
  {
   "ch": "fighter4",
   "slot": "dash",
   "mode": "add",
   "vol": 1,
   "src": "dev/_sfx_lib5/693582.mp3",
   "label": "CORVUS 73 drop-item-heavy2.mp3",
   "mv": "dash"
  },
  {
   "ch": "fighter4",
   "slot": "comboEach",
   "mode": "add",
   "vol": 1,
   "src": "dev/_sfx_lib5/693582.mp3",
   "label": "CORVUS 73 drop-item-heavy2.mp3",
   "mv": "combo"
  },
  {
   "ch": "fighter4",
   "slot": "comboFin",
   "mode": "add",
   "vol": 0.74,
   "src": "assets/audio/sfx/slam_land.wav",
   "label": "17F 低音轟",
   "mv": "fin"
  },
  {
   "ch": "fighter4",
   "slot": "charge",
   "mode": "replace",
   "vol": 1,
   "src": "dev/_sfx_lib5/532290.mp3",
   "label": "CORVUS 67 Power on",
   "mv": "strongC"
  },
  {
   "ch": "fighter4",
   "slot": "intro",
   "mode": "add",
   "vol": 0.3,
   "src": "assets/audio/sfx/combo_fin.wav",
   "label": "7F 12 連擊最後一下",
   "mv": "intro",
   "len": 1300,
   "pitch": 1.49
  },
  {
   "ch": "fighter4",
   "slot": "intro",
   "mode": "add",
   "vol": 1.5,
   "src": "assets/audio/sfx/hit_heavy.wav",
   "label": "5H 重命中",
   "mv": "intro",
   "pitch": 0.5
  },
  {
   "ch": "fighter4",
   "slot": "jump",
   "mode": "replace",
   "vol": 1,
   "src": "dev/_sfx_lib5/435695.mp3",
   "label": "CORVUS 107 big boom",
   "mv": "jump"
  },
  {
   "ch": "fighter4",
   "slot": "jump",
   "mode": "add",
   "vol": 0.7,
   "src": "assets/audio/sfx/whiff_heavy.wav",
   "label": "2G 低沉咻",
   "mv": "jump",
   "pitch": 0.76
  },
  {
   "ch": "fighter4",
   "slot": "jump",
   "mode": "add",
   "vol": 0.6,
   "src": "dev/_sfx_lib5/435695.mp3",
   "label": "CORVUS 107 big boom",
   "mv": "jump2",
   "pitch": 0.89
  },
  {
   "ch": "fighter4",
   "slot": "jump",
   "mode": "add",
   "vol": 0.7,
   "src": "assets/audio/sfx/whiff_heavy.wav",
   "label": "2G 低沉咻",
   "mv": "jump2",
   "pitch": 0.68
  },
  {
   "ch": "fighter4",
   "slot": "comboFin",
   "mode": "add",
   "vol": 0.93,
   "src": "assets/audio/sfx/hit_heavy.wav",
   "label": "5H 重命中",
   "mv": "fin"
  },
  {
   "ch": "fighter4",
   "slot": "jab",
   "mode": "add",
   "vol": 1.97,
   "src": "assets/audio/sfx/hit_heavy.wav",
   "label": "5H 重命中",
   "mv": "jab1"
  },
  {
   "ch": "fighter4",
   "slot": "jab",
   "mode": "add",
   "vol": 1.97,
   "src": "assets/audio/sfx/hit_heavy.wav",
   "label": "5H 重命中",
   "mv": "jab3",
   "pitch": 1.06
  },
  {
   "ch": "fighter4",
   "slot": "dash",
   "mode": "add",
   "vol": 1.61,
   "src": "assets/audio/sfx/hit_heavy.wav",
   "label": "5H 重命中",
   "mv": "dash"
  },
  {
   "ch": "fighter4",
   "slot": "comboEach",
   "mode": "add",
   "vol": 1.77,
   "src": "assets/audio/sfx/hit_heavy.wav",
   "label": "5H 重命中",
   "mv": "combo",
   "pitch": 0.95
  },
  {
   "ch": "fighter2",
   "slot": "jabHit",
   "mode": "add",
   "vol": 1,
   "src": "dev/_sfx_lib6/691985.mp3",
   "label": "RYZEN 15 Bag of rubble impact",
   "mv": "jab1"
  },
  {
   "ch": "fighter2",
   "slot": "jab",
   "mode": "add",
   "vol": 1,
   "src": "dev/_sfx_lib6/724653.mp3",
   "label": "RYZEN 59 Whump",
   "mv": "jab3"
  },
  {
   "ch": "fighter2",
   "slot": "strong",
   "mode": "replace",
   "vol": 1,
   "src": "dev/_sfx_lib6/607250.mp3",
   "label": "RYZEN 49 Swoosh 3",
   "mv": "strong"
  },
  {
   "ch": "fighter2",
   "slot": "jab",
   "mode": "add",
   "vol": 1.33,
   "src": "dev/_sfx_lib6/607250.mp3",
   "label": "RYZEN 49 Swoosh 3",
   "mv": "jab1"
  },
  {
   "ch": "fighter2",
   "slot": "jab",
   "mode": "add",
   "vol": 1.33,
   "src": "dev/_sfx_lib6/607250.mp3",
   "label": "RYZEN 49 Swoosh 3",
   "mv": "jab3",
   "pitch": 1.06
  },
  {
   "ch": "fighter2",
   "slot": "airHit",
   "mode": "add",
   "vol": 1.2,
   "src": "dev/_sfx_lib6/607250.mp3",
   "label": "RYZEN 49 Swoosh 3",
   "mv": "air"
  },
  {
   "ch": "fighter2",
   "slot": "airHit",
   "mode": "add",
   "vol": 1.77,
   "src": "assets/audio/sfx/hit_heavy.wav",
   "label": "5H 重命中",
   "mv": "air"
  },
  {
   "ch": "fighter2",
   "slot": "dash",
   "mode": "add",
   "vol": 0.82,
   "src": "dev/_sfx_lib6/724653.mp3",
   "label": "RYZEN 59 Whump",
   "mv": "dash",
   "len": 1750,
   "pitch": 0.61
  },
  {
   "ch": "fighter2",
   "slot": "dash",
   "mode": "add",
   "vol": 1.09,
   "src": "dev/_sfx_lib6/607250.mp3",
   "label": "RYZEN 49 Swoosh 3",
   "mv": "dash"
  },
  {
   "ch": "fighter2",
   "slot": "hitLight",
   "mode": "add",
   "vol": 1.13,
   "src": "assets/audio/sfx/hit_light.wav",
   "label": "3D 輕命中",
   "mv": "dash",
   "len": 2000,
   "pitch": 1.33
  },
  {
   "ch": "fighter2",
   "slot": "comboFin",
   "mode": "add",
   "vol": 0.63,
   "src": "dev/_sfx_lib6/607250.mp3",
   "label": "RYZEN 49 Swoosh 3",
   "mv": "fin"
  },
  {
   "ch": "fighter2",
   "slot": "comboFin",
   "mode": "add",
   "vol": 0.88,
   "src": "assets/audio/sfx/hit_heavy.wav",
   "label": "5H 重命中",
   "mv": "fin",
   "len": 1400,
   "pitch": 0.98
  },
  {
   "ch": "fighter2",
   "slot": "jab",
   "mode": "add",
   "vol": 0.56,
   "src": "dev/_sfx_lib6/607250.mp3",
   "label": "RYZEN 49 Swoosh 3",
   "mv": "combo",
   "len": 1250,
   "pitch": 0.67
  },
  {
   "ch": "fighter2",
   "slot": "jabHit",
   "mode": "add",
   "vol": 1.11,
   "src": "dev/_sfx_lib6/691985.mp3",
   "label": "RYZEN 15 Bag of rubble impact",
   "mv": "combo",
   "pitch": 1.16
  },
  {
   "ch": "fighter2",
   "slot": "hitLight",
   "mode": "add",
   "vol": 1,
   "src": "assets/audio/sfx/hit_light.wav",
   "label": "3D 輕命中",
   "mv": "combo",
   "len": 2000,
   "pitch": 1.8
  },
  {
   "ch": "fighter2",
   "slot": "charge",
   "mode": "replace",
   "vol": 1,
   "src": "dev/_sfx_lib6/880777.mp3",
   "label": "RYZEN 66 Magic Vortex Swirl",
   "mv": "strongC"
  },
  {
   "ch": "fighter2",
   "slot": "slam",
   "mode": "add",
   "vol": 0.71,
   "src": "dev/_sfx_lib6/607250.mp3",
   "label": "RYZEN 49 Swoosh 3",
   "mv": "slam"
  },
  {
   "ch": "fighter2",
   "slot": "jump",
   "mode": "add",
   "vol": 1.21,
   "src": "dev/_sfx_lib6/607250.mp3",
   "label": "RYZEN 49 Swoosh 3",
   "mv": "jump"
  },
  {
   "ch": "fighter2",
   "slot": "jump",
   "mode": "add",
   "vol": 0.8,
   "src": "dev/_sfx_lib6/607250.mp3",
   "label": "RYZEN 49 Swoosh 3",
   "mv": "jump2",
   "len": 2100,
   "pitch": 1.3
  },
  {
   "ch": "fighter2",
   "slot": "intro",
   "mode": "add",
   "vol": 0.44,
   "src": "dev/_sfx_lib6/607250.mp3",
   "label": "RYZEN 49 Swoosh 3",
   "mv": "intro",
   "len": 2100,
   "pitch": 1.46
  },
  {
   "ch": "fighter2",
   "slot": "roll",
   "mode": "add",
   "vol": 0.67,
   "src": "dev/_sfx_lib6/607250.mp3",
   "label": "RYZEN 49 Swoosh 3",
   "mv": "roll",
   "len": 2100,
   "pitch": 1.46
  },
  {
   "ch": "fighter2",
   "slot": "intro",
   "mode": "add",
   "vol": 1,
   "src": "assets/audio/sfx/hit_heavy.wav",
   "label": "5H 重命中",
   "mv": "intro",
   "pitch": 0.5
  },
  {
   "ch": "fighter1",
   "slot": "jab",
   "mode": "add",
   "vol": 1,
   "src": "dev/_sfx_lib7/434147.mp3",
   "label": "BULK 21 Punch",
   "mv": "jab3",
   "pitch": 1.06
  },
  {
   "ch": "fighter1",
   "slot": "jab",
   "mode": "add",
   "vol": 0.25,
   "src": "assets/audio/sfx/hit_heavy.wav",
   "label": "5H 重命中",
   "mv": "jab3",
   "len": 2500,
   "pitch": 1.06
  },
  {
   "ch": "fighter1",
   "slot": "jab",
   "mode": "add",
   "vol": 0.28,
   "src": "assets/audio/sfx/hit_heavy.wav",
   "label": "5H 重命中",
   "mv": "combo",
   "len": 1800,
   "pitch": 0.79
  },
  {
   "ch": "fighter1",
   "slot": "jab",
   "mode": "add",
   "vol": 1.11,
   "src": "dev/_sfx_lib7/434147.mp3",
   "label": "BULK 21 Punch",
   "mv": "combo",
   "pitch": 0.84
  },
  {
   "ch": "fighter1",
   "slot": "jab",
   "mode": "add",
   "vol": 1,
   "src": "dev/_sfx_lib8/238472.mp3",
   "label": "BULK 2 15 punch5",
   "mv": "jab1"
  },
  {
   "ch": "fighter1",
   "slot": "jab",
   "mode": "add",
   "vol": 1,
   "src": "dev/_sfx_lib8/238472.mp3",
   "label": "BULK 2 15 punch5",
   "mv": "jab3"
  },
  {
   "ch": "fighter1",
   "slot": "airHit",
   "mode": "add",
   "vol": 1,
   "src": "dev/_sfx_lib7/434147.mp3",
   "label": "BULK 21 Punch",
   "mv": "air"
  },
  {
   "ch": "fighter1",
   "slot": "dash",
   "mode": "add",
   "vol": 0.49,
   "src": "dev/_sfx_lib8/238472.mp3",
   "label": "BULK 2 15 punch5",
   "mv": "dash",
   "pitch": 0.94
  },
  {
   "ch": "fighter1",
   "slot": "comboEach",
   "mode": "add",
   "vol": 1.87,
   "src": "dev/_sfx_lib8/238472.mp3",
   "label": "BULK 2 15 punch5",
   "mv": "combo",
   "pitch": 1.02
  },
  {
   "ch": "fighter1",
   "slot": "comboFin",
   "mode": "add",
   "vol": 0.93,
   "src": "assets/audio/sfx/hit_heavy.wav",
   "label": "5H 重命中",
   "mv": "fin"
  },
  {
   "ch": "fighter1",
   "slot": "comboFin",
   "mode": "add",
   "vol": 0.28,
   "src": "dev/_sfx_lib8/238472.mp3",
   "label": "BULK 2 15 punch5",
   "mv": "fin",
   "len": 1400,
   "pitch": 1.38
  },
  {
   "ch": "fighter1",
   "slot": "strong",
   "mode": "replace",
   "vol": 1,
   "src": "dev/_sfx_lib8/675930.mp3",
   "label": "BULK 2 60 S03-14 Punch & body fall; short.wav",
   "mv": "strong"
  },
  {
   "ch": "fighter1",
   "slot": "strong",
   "mode": "add",
   "vol": 1.17,
   "src": "assets/audio/sfx/slam_land.wav",
   "label": "17F 低音轟",
   "mv": "strong"
  },
  {
   "ch": "fighter1",
   "slot": "slam",
   "mode": "add",
   "vol": 0.71,
   "src": "dev/_sfx_lib8/675930.mp3",
   "label": "BULK 2 60 S03-14 Punch & body fall; short.wav",
   "mv": "slam",
   "len": 550,
   "pitch": 1.16
  },
  {
   "ch": "fighter1",
   "slot": "intro",
   "mode": "add",
   "vol": 0.67,
   "src": "dev/_sfx_lib8/675930.mp3",
   "label": "BULK 2 60 S03-14 Punch & body fall; short.wav",
   "mv": "intro",
   "len": 550,
   "pitch": 1.16
  },
  {
   "ch": "fighter1",
   "slot": "intro",
   "mode": "add",
   "vol": 0.3,
   "src": "assets/audio/sfx/combo_fin.wav",
   "label": "7F 12 連擊最後一下",
   "mv": "intro",
   "len": 1300,
   "pitch": 1.49
  },
  {
   "ch": "fighter1",
   "slot": "land",
   "mode": "add",
   "vol": 0.45,
   "src": "assets/audio/sfx/combo_fin.wav",
   "label": "7F 12 連擊最後一下",
   "mv": "land",
   "len": 1300,
   "pitch": 1.49
  },
  {
   "ch": "fighter1",
   "slot": "jump",
   "mode": "add",
   "vol": 1.21,
   "src": "dev/_sfx_lib8/675930.mp3",
   "label": "BULK 2 60 S03-14 Punch & body fall; short.wav",
   "mv": "jump",
   "len": 550,
   "pitch": 1.16
  },
  {
   "ch": "fighter1",
   "slot": "jump",
   "mode": "add",
   "vol": 0.7,
   "src": "assets/audio/sfx/whiff_heavy.wav",
   "label": "2G 低沉咻",
   "mv": "jump",
   "pitch": 0.76
  },
  {
   "ch": "fighter3",
   "slot": "jab",
   "mode": "add",
   "vol": 1,
   "src": "dev/_sfx_lib3/11221.mp3",
   "label": "KAI 3 67 Zap.flac",
   "mv": "jab3"
  },
  {
   "ch": "fighter3",
   "slot": "airHit",
   "mode": "add",
   "vol": 1,
   "src": "dev/_sfx_lib3/116751.mp3",
   "label": "KAI 3 72 Shock.wav",
   "mv": "air"
  },
  {
   "ch": "fighter3",
   "slot": "jab",
   "mode": "add",
   "vol": 0.8,
   "src": "assets/audio/sfx/kai_j.wav",
   "label": "KAI 12 teleport 前段",
   "mv": "air",
   "len": 2050,
   "pitch": 0.92
  },
  {
   "ch": "fighter3",
   "slot": "dash",
   "mode": "add",
   "vol": 0.82,
   "src": "dev/_sfx_lib3/11221.mp3",
   "label": "KAI 3 67 Zap.flac",
   "mv": "dash",
   "pitch": 0.94
  },
  {
   "ch": "fighter3",
   "slot": "jab",
   "mode": "add",
   "vol": 1.11,
   "src": "dev/_sfx_lib3/11221.mp3",
   "label": "KAI 3 67 Zap.flac",
   "mv": "combo",
   "pitch": 0.94
  },
  {
   "ch": "fighter3",
   "slot": "comboFin",
   "mode": "add",
   "vol": 0.93,
   "src": "assets/audio/sfx/hit_heavy.wav",
   "label": "5H 重命中",
   "mv": "fin"
  },
  {
   "ch": "fighter3",
   "slot": "comboFin",
   "mode": "add",
   "vol": 0.18,
   "src": "assets/audio/sfx/kai_j.wav",
   "label": "KAI 12 teleport 前段",
   "mv": "fin",
   "len": 2050,
   "pitch": 0.73
  },
  {
   "ch": "fighter3",
   "slot": "comboFin",
   "mode": "add",
   "vol": 0.05,
   "src": "dev/_sfx_lib3/11221.mp3",
   "label": "KAI 3 67 Zap.flac",
   "mv": "fin",
   "len": 800,
   "pitch": 0.58
  },
  {
   "ch": "fighter3",
   "slot": "charge",
   "mode": "replace",
   "vol": 1,
   "src": "dev/_sfx_lib3/882288.mp3",
   "label": "KAI 2 42 Cartoon Spin Whirl",
   "mv": "strongC"
  },
  {
   "ch": "fighter3",
   "slot": "charge",
   "mode": "add",
   "vol": 0.08,
   "src": "dev/_sfx_lib3/11221.mp3",
   "label": "KAI 3 67 Zap.flac",
   "mv": "strongC",
   "len": 800,
   "pitch": 0.58
  },
  {
   "ch": "fighter3",
   "slot": "slam",
   "mode": "add",
   "vol": 0.06,
   "src": "dev/_sfx_lib3/11221.mp3",
   "label": "KAI 3 67 Zap.flac",
   "mv": "slam",
   "len": 800,
   "pitch": 0.58
  },
  {
   "ch": "fighter3",
   "slot": "jump",
   "mode": "add",
   "vol": 0.1,
   "src": "dev/_sfx_lib3/11221.mp3",
   "label": "KAI 3 67 Zap.flac",
   "mv": "jump",
   "len": 800,
   "pitch": 0.58
  },
  {
   "ch": "fighter3",
   "slot": "roll",
   "mode": "add",
   "vol": 0.08,
   "src": "dev/_sfx_lib3/11221.mp3",
   "label": "KAI 3 67 Zap.flac",
   "mv": "roll",
   "len": 800,
   "pitch": 0.58
  },
  {
   "ch": "fighter3",
   "slot": "intro",
   "mode": "add",
   "vol": 0.05,
   "src": "assets/audio/sfx/kai_jhit.wav",
   "label": "KAI 61 Electric zap",
   "mv": "intro",
   "len": 2150,
   "pitch": 0.71
  },
  {
   "ch": "fighter3",
   "slot": "intro",
   "mode": "add",
   "vol": 1,
   "src": "assets/audio/sfx/hit_heavy.wav",
   "label": "5H 重命中",
   "mv": "intro",
   "pitch": 0.5
  },
  {
   "ch": "fighter3",
   "slot": "strong",
   "mode": "add",
   "vol": 0.28,
   "src": "assets/audio/sfx/kai_j.wav",
   "label": "KAI 12 teleport 前段",
   "mv": "strong",
   "len": 2050,
   "pitch": 0.73
  },
  {
   "ch": "fighter3",
   "slot": "strong",
   "mode": "add",
   "vol": 1.25,
   "src": "assets/audio/sfx/hit_light.wav",
   "label": "3D 輕命中",
   "mv": "strong",
   "len": 2000,
   "pitch": 1.33
  },
  {
   "ch": "fighter3",
   "slot": "strong",
   "mode": "add",
   "vol": 0.07,
   "src": "dev/_sfx_lib3/11221.mp3",
   "label": "KAI 3 67 Zap.flac",
   "mv": "strong",
   "len": 800,
   "pitch": 0.58
  },
  {
   "ch": "fighter1",
   "slot": "jab",
   "mode": "add",
   "vol": 1.67,
   "src": "dev/_sfx_lib8/675930.mp3",
   "label": "BULK 2 60 S03-14 Punch & body fall; short.wav（跟點一下 L 一樣）",
   "mv": "jab3",
   "len": 550,
   "pitch": 1.16
  },
  {
   "ch": "fighter1",
   "slot": "jab",
   "mode": "add",
   "vol": 0.25,
   "src": "assets/audio/sfx/slam_land.wav",
   "label": "17F 低音轟（跟點一下 L 一樣）",
   "mv": "jab3"
  },
  {
   "ch": "fighter1",
   "slot": "comboFin",
   "mode": "add",
   "vol": 0.79,
   "src": "dev/_sfx_lib8/675930.mp3",
   "label": "BULK 2 60 S03-14 Punch & body fall; short.wav（跟點一下 L 一樣）",
   "mv": "fin",
   "len": 550,
   "pitch": 1.16
  },
  {
   "ch": "fighter1",
   "slot": "comboFin",
   "mode": "add",
   "vol": 0.12,
   "src": "assets/audio/sfx/slam_land.wav",
   "label": "17F 低音轟（跟點一下 L 一樣）",
   "mv": "fin"
  }
 ],
 "tune": {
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
  },
  "fighter4|hitLight|hit_light": {
   "vol": 0.85,
   "len": 2000,
   "pitch": 1.33
  },
  "fighter4|jab3|hitLight|hit_light": {
   "del": 1
  },
  "fighter4|jab1|jab|u:dev/_sfx_lib5/799184.mp3": {
   "vol": 0.25,
   "len": 1100,
   "pitch": 0.9
  },
  "fighter4|jab3|hitLight|u:assets/audio/sfx/hit_light.wav": {
   "vol": 0.35,
   "len": 2850,
   "pitch": 0.5
  },
  "fighter4|jab3|jab|u:dev/_sfx_lib5/799184.mp3": {
   "vol": 0.8,
   "len": 900,
   "pitch": 0.8
  },
  "fighter4|air|hitLight|hit_light": {
   "vol": 0.25,
   "len": 2700,
   "pitch": 1.33
  },
  "fighter4|dash|hitLight|hit_light": {
   "vol": 0.35,
   "len": 1550,
   "pitch": 1.33
  },
  "fighter4|air|airHit|u:dev/_sfx_lib5/799184.mp3": {
   "vol": 0.35,
   "pitch": 0.75
  },
  "fighter4|dash|dash|u:dev/_sfx_lib5/693582.mp3": {
   "vol": 0.85
  },
  "fighter4|combo|comboEach|u:dev/_sfx_lib5/693582.mp3": {
   "len": 850,
   "pitch": 0.81
  },
  "fighter4|jab1|hitLight|hit_light": {
   "vol": 0.55,
   "len": 2000,
   "pitch": 0.79,
   "del": 1
  },
  "fighter4|fin|comboFin|u:dev/_sfx_lib5/726486.mp3": {
   "vol": 0.45,
   "len": 1750,
   "pitch": 0.66
  },
  "fighter4|strongC|charge|u:dev/_sfx_lib5/532290.mp3": {
   "pitch": 0.81
  },
  "fighter4|slam|slam|whiff_heavy": {
   "vol": 0.35
  },
  "fighter4|slam|hitHeavy|hit_heavy": {
   "vol": 1.5,
   "pitch": 0.5
  },
  "fighter4|land|land|land": {
   "vol": 0.65,
   "len": 1950
  },
  "fighter4|intro|intro|u:assets/audio/sfx/hit_heavy.wav": {
   "pitch": 0.5
  },
  "fighter4|upSpec|hitLight|hit_light": {
   "del": 1
  },
  "fighter4|jab1|jab|u:dev/_sfx_lib5/693582.mp3": {
   "vol": 0.35
  },
  "fighter4|jab3|jab|u:dev/_sfx_lib5/693582.mp3": {
   "pitch": 1.35
  },
  "fighter4|combo|hitLight|hit_light": {
   "del": 1
  },
  "fighter4|combo|comboEach|u:assets/audio/sfx/hit_heavy.wav": {
   "vol": 1.75,
   "len": 1400,
   "pitch": 0.95
  },
  "fighter4|fin|comboFin|combo_fin": {
   "vol": 0.4
  },
  "fighter4|fin|comboFin|u:assets/audio/sfx/slam_land.wav": {
   "vol": 0.4
  },
  "fighter4|jump|jump|u:dev/_sfx_lib5/435695.mp3": {
   "vol": 0.6,
   "pitch": 1.64
  },
  "fighter4|jump2|jump|u:dev/_sfx_lib5/435695.mp3": {
   "vol": 0.6,
   "pitch": 1.64
  },
  "fighter2|hitLight|hit_light": {
   "vol": 0.85,
   "len": 2000,
   "pitch": 1.33
  },
  "fighter2|jab1|whiffLight|u:dev/_sfx_lib6/691985.mp3": {
   "vol": 0.3,
   "pitch": 1.16
  },
  "fighter2|strong|hitHeavy|hit_heavy": {
   "vol": 0.8,
   "delay": 215,
   "len": 2500
  },
  "fighter2|jab1|jab|u:dev/_sfx_lib6/607250.mp3": {
   "vol": 0.5,
   "len": 1250,
   "pitch": 0.67
  },
  "fighter2|jab3|jab|u:dev/_sfx_lib6/724653.mp3": {
   "len": 1750,
   "pitch": 0.65
  },
  "fighter2|air|hitLight|hit_light": {
   "del": 1
  },
  "fighter2|air|airHit|u:dev/_sfx_lib6/607250.mp3": {
   "vol": 1.2,
   "pitch": 0.72
  },
  "fighter2|air|airHit|u:assets/audio/sfx/hit_heavy.wav": {
   "vol": 0.35,
   "delay": 280,
   "len": 2300
  },
  "fighter2|dash|hitLight|hit_light": {
   "del": 1
  },
  "fighter2|dash|dash|u:dev/_sfx_lib6/724653.mp3": {
   "vol": 1.35,
   "len": 2000,
   "pitch": 0.61
  },
  "fighter2|dash|dash|u:dev/_sfx_lib6/607250.mp3": {
   "vol": 1.1,
   "len": 1750
  },
  "fighter2|dash|hitLight|u:assets/audio/sfx/hit_light.wav": {
   "vol": 1.15,
   "delay": 170,
   "len": 2000,
   "pitch": 1.33
  },
  "fighter2|fin|comboFin|combo_fin": {
   "vol": 0.5,
   "delay": 115
  },
  "fighter2|fin|comboFin|u:assets/audio/sfx/hit_heavy.wav": {
   "vol": 0.9,
   "delay": 115,
   "len": 1400,
   "pitch": 0.98
  },
  "fighter2|combo|hitLight|hit_light": {
   "del": 1
  },
  "fighter2|combo|jabHit|u:dev/_sfx_lib6/691985.mp3": {
   "vol": 1.1,
   "pitch": 0.78
  },
  "fighter2|strongC|charge|u:dev/_sfx_lib6/880777.mp3": {
   "len": 2050,
   "pitch": 0.5
  },
  "fighter2|slam|slam|whiff_heavy": {
   "delay": 240
  },
  "fighter2|slam|hitHeavy|hit_heavy": {
   "vol": 0.2,
   "delay": 300,
   "pitch": 0.55
  },
  "fighter2|jump|jump|u:dev/_sfx_lib6/607250.mp3": {
   "vol": 0.8,
   "len": 2100,
   "pitch": 1.46
  },
  "fighter2|upSpec|hitLight|hit_light": {
   "del": 1
  },
  "fighter2|intro|intro|land": {
   "delay": 85
  },
  "fighter2|intro|intro|u:dev/_sfx_lib6/607250.mp3": {
   "vol": 0.5,
   "len": 400,
   "pitch": 0.78
  },
  "fighter2|roll|roll|roll": {
   "vol": 0.5,
   "delay": 125
  },
  "fighter2|intro|intro|u:assets/audio/sfx/hit_heavy.wav": {
   "vol": 0.3,
   "delay": 115,
   "pitch": 1.43
  },
  "fighter2|jab1|jabHit|u:dev/_sfx_lib6/691985.mp3": {
   "vol": 0.6,
   "pitch": 1.16
  },
  "fighter2|jab1|hitLight|hit_light": {
   "vol": 0.2,
   "len": 2000,
   "pitch": 1.26
  },
  "fighter2|roll|roll|u:dev/_sfx_lib6/607250.mp3": {
   "vol": 0.15,
   "len": 800,
   "pitch": 0.82
  },
  "fighter1|hitLight|hit_light": {
   "vol": 0.85,
   "len": 2000,
   "pitch": 1.33
  },
  "fighter1|jab3|hitLight|hit_light": {
   "del": 1
  },
  "fighter1|jab3|jab|u:dev/_sfx_lib7/434147.mp3": {
   "pitch": 0.89
  },
  "fighter1|jab3|jab|u:assets/audio/sfx/hit_heavy.wav": {
   "vol": 0.7,
   "len": 2500,
   "pitch": 0.78
  },
  "fighter1|combo|hitLight|hit_light": {
   "del": 1
  },
  "fighter1|jab1|jab|u:assets/audio/sfx/hit_heavy.wav": {
   "vol": 0.05,
   "len": 1800,
   "pitch": 0.79
  },
  "fighter1|jab1|jab|u:dev/_sfx_lib7/434147.mp3": {
   "vol": 0.3,
   "len": 400,
   "pitch": 0.84
  },
  "fighter1|jab3|jab|u:dev/_sfx_lib8/238472.mp3": {
   "vol": 0.6
  },
  "fighter1|jab1|jab|u:dev/_sfx_lib8/238472.mp3": {
   "vol": 0.45
  },
  "fighter1|jab1|hitLight|hit_light": {
   "vol": 0.2,
   "len": 2000,
   "pitch": 0.62
  },
  "fighter1|dash|hitLight|hit_light": {
   "del": 1
  },
  "fighter1|dash|dash|u:dev/_sfx_lib8/238472.mp3": {
   "vol": 1.7,
   "pitch": 1.07
  },
  "fighter1|combo|jab|u:assets/audio/sfx/hit_heavy.wav": {
   "vol": 0.05,
   "len": 1800,
   "pitch": 0.79
  },
  "fighter1|combo|jab|u:dev/_sfx_lib7/434147.mp3": {
   "vol": 0.55,
   "len": 300,
   "pitch": 0.84
  },
  "fighter1|combo|comboEach|u:dev/_sfx_lib8/238472.mp3": {
   "vol": 0.55,
   "len": 1400,
   "pitch": 1.34
  },
  "fighter1|fin|comboFin|combo_fin": {
   "vol": 0.5
  },
  "fighter1|fin|comboFin|u:assets/audio/sfx/hit_heavy.wav": {
   "vol": 0.3
  },
  "fighter1|fin|comboFin|u:dev/_sfx_lib8/238472.mp3": {
   "vol": 0.85,
   "pitch": 1.38
  },
  "fighter1|strong|strong|u:dev/_sfx_lib8/675930.mp3": {
   "len": 550,
   "pitch": 1.16
  },
  "fighter1|strong|strong|u:assets/audio/sfx/slam_land.wav": {
   "vol": 0.15
  },
  "fighter1|strong|hitHeavy|hit_heavy": {
   "vol": 0.45
  },
  "fighter1|slam|hitHeavy|hit_heavy": {
   "delay": 115
  },
  "fighter1|intro|intro|u:dev/_sfx_lib8/675930.mp3": {
   "vol": 0.3,
   "len": 550,
   "pitch": 1.16
  },
  "fighter1|land|land|u:assets/audio/sfx/combo_fin.wav": {
   "vol": 0.15,
   "len": 1300,
   "pitch": 1.49
  },
  "fighter1|jump|jump|u:dev/_sfx_lib8/675930.mp3": {
   "vol": 0.2,
   "len": 550,
   "pitch": 1.16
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
  "fighter3|jab2|jab|kai_j": {
   "vol": 0.8,
   "len": 2050,
   "pitch": 1.61
  },
  "fighter3|jab2|jabHit|kai_jhit": {
   "vol": 0.1,
   "len": 2150,
   "pitch": 0.88
  },
  "fighter3|jab1|jabHit|kai_jhit": {
   "vol": 0.05,
   "len": 2150,
   "pitch": 0.71,
   "del": 1
  },
  "fighter3|jab3|jabHit|kai_jhit": {
   "vol": 0.35,
   "len": 2100,
   "pitch": 0.92,
   "del": 1
  },
  "fighter3|jab1|jab|kai_j": {
   "vol": 0.25,
   "len": 2050,
   "pitch": 1.85
  },
  "fighter3|air|jabHit|kai_jhit": {
   "vol": 0.1,
   "len": 1800,
   "pitch": 0.8,
   "del": 1
  },
  "fighter3|jab3|jab|kai_j": {
   "vol": 0.8,
   "len": 2050,
   "pitch": 1.01
  },
  "fighter3|air|jab|kai_j": {
   "del": 1
  },
  "fighter3|air|hitLight|hit_light": {
   "vol": 0.25,
   "len": 2000,
   "pitch": 1.33
  },
  "fighter3|air|airHit|u:dev/_sfx_lib3/116751.mp3": {
   "pitch": 1.53
  },
  "fighter3|upSpec|hitLight|hit_light": {
   "del": 1
  },
  "fighter3|land|land|land": {
   "vol": 0.65
  },
  "fighter3|air|jab|u:assets/audio/sfx/kai_j.wav": {
   "vol": 0.8,
   "len": 2050,
   "pitch": 1.55
  },
  "fighter3|dash|hitLight|hit_light": {
   "del": 1
  },
  "fighter3|combo|jabHit|kai_jhit": {
   "del": 1
  },
  "fighter3|combo|hitLight|hit_light": {
   "vol": 0.35,
   "len": 2000,
   "pitch": 0.89
  },
  "fighter3|combo|jab|kai_j": {
   "vol": 0.45,
   "len": 2050,
   "pitch": 0.73
  },
  "fighter3|combo|jab|u:dev/_sfx_lib3/11221.mp3": {
   "vol": 0.1,
   "len": 800,
   "pitch": 0.58
  },
  "fighter3|fin|comboFin|combo_fin": {
   "vol": 0.5
  },
  "fighter3|fin|comboFin|u:assets/audio/sfx/hit_heavy.wav": {
   "vol": 0.45
  },
  "fighter3|jump|jump|u:dev/_sfx_lib3/116751.mp3": {
   "vol": 0.5
  },
  "fighter3|strong|hitHeavy|hit_heavy": {
   "del": 1
  },
  "fighter3|strong|strong|slam_land": {
   "vol": 0.35,
   "del": 1
  },
  "fighter3|strong|strong|u:assets/audio/sfx/hit_light.wav": {
   "vol": 0.5,
   "len": 2000,
   "pitch": 0.73
  },
  "fighter3|strongC|charge|u:dev/_sfx_lib3/882288.mp3": {
   "vol": 0.35,
   "len": 1300
  },
  "fighter3|slam|hitHeavy|hit_heavy": {
   "del": 1
  }
 }
};
export const FILES = {
 "dev/_sfx_lib5/799184.mp3": "assets/audio/user/lib5_799184.mp3",
 "dev/_sfx_lib5/693582.mp3": "assets/audio/user/lib5_693582.mp3",
 "dev/_sfx_lib5/532290.mp3": "assets/audio/user/lib5_532290.mp3",
 "dev/_sfx_lib5/435695.mp3": "assets/audio/user/lib5_435695.mp3",
 "dev/_sfx_lib6/691985.mp3": "assets/audio/user/lib6_691985.mp3",
 "dev/_sfx_lib6/724653.mp3": "assets/audio/user/lib6_724653.mp3",
 "dev/_sfx_lib6/607250.mp3": "assets/audio/user/lib6_607250.mp3",
 "dev/_sfx_lib6/880777.mp3": "assets/audio/user/lib6_880777.mp3",
 "dev/_sfx_lib7/434147.mp3": "assets/audio/user/lib7_434147.mp3",
 "dev/_sfx_lib8/238472.mp3": "assets/audio/user/lib8_238472.mp3",
 "dev/_sfx_lib8/675930.mp3": "assets/audio/user/lib8_675930.mp3",
 "dev/_sfx_lib3/11221.mp3": "assets/audio/user/lib3_11221.mp3",
 "dev/_sfx_lib3/116751.mp3": "assets/audio/user/lib3_116751.mp3",
 "dev/_sfx_lib3/882288.mp3": "assets/audio/user/lib3_882288.mp3"
};
