// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 可調參數與比賽規則：物理、量表、招式數值（DEFAULTS＝預設值，P＝目前值，調整面板會改 P）
import * as THREE from 'three';
import { statDmg } from './stats.js';   // 2026-12-14 結算畫面的數據
// 從 sumo.html 傳進來的東西（bindParams(...) 一次設定）
let edgeDist;
export function bindParams(o) { ({ edgeDist } = o); }


// =====================================================================
// 可調參數
// =====================================================================
export const DEFAULTS = {
  accel: 43, damping: 4, airControl: 0.5, jumpPower: 9, airG: 28,
  gravity: 12.5, tiltGain: 0.05, tiltMax: 0.2, tiltStiff: 7, tiltDamp: 8, tiltKB: 1.5, tiltLook: 1.25, landKick: 0.22,
  bearPerEdge: 5, cornerHit: 60, collapseTime: 7, protectTime: 4, collapseAngle: 0.23, collapsePull: 12,
  kbScale: 1, kbLaunch: 1.2, kbOther: 0.6,   /* 2026-12-11 使用者：太容易打飛 → 打飛招 1.5 × 0.8 = 1.2 */ kbH: 1.2, kbV: 1.0,   /* 2026-12-11 使用者：J 前兩段、一般招式是累積傷害用的（維持原本力道）；J 第三段、L 重擊、12 連擊最後一擊才是打飛用的 → 這些 ×1.5（kbLaunch）；太難被擊飛、常被打很高又飛回擂台 → 水平 0.75→1.2、高度 1.2→1.0 */ dmgScale: 1, hitstunScale: 1, blastDist: 22, ledgeWait: 3, ledgeSlow: 0.5, roundsToWin: 2,
  cpuLevel: 2,   // 2026-12-19 改成畫面上的等級 1～9（第 2 級＝原本的電腦；每一級的參數在 game/ai.js 的 LVT）
  platW: 13.1, platD: 7.8, thick: 0.35, heriH: 0.03, tatamiWear: 0.14, tatamiMess: 0.6, matWave: 0.05, matDamage: 0.4,
  openDark: 0, openPop: 0.5, colFlash: 1, colLean: 1, koFx: 1, koFxN: 12000, koFxTime: 3.4, koFxSpread: 1, bibSway: 1, bibFreq: 2.2, bibDamp: 0.35, tailSway: 1, tailFreq: 1.6, tailDamp: 0.3, f1Spd: 0.9, f1JabSU: 2, f1Whiff: 3, f2JabSU: 4, skSway: 1, skFoot: 1, skFreq: 1.6, skDamp: 0.4, f1Oil: 0.12, f1Sss: 0.4, f1Sheen: 0.4, f1Leather: 0.35, f1Rim: 0.35, f1Fill: 0.35, f1Shadow: 0.65, f1Muscle: 1, f1Cav: 0.5, f1Env: 0.55, cvLight: 0.5, fxGrade: 1, fxSat: 0.91, fxCon: 1.27, fxBri: 1.08, fxHue: -7, tatamiBump: 1.1, tatamiTone: 0.52, rimLight: 0.4, haze: 0.1, dust: 0.05, hiGlow: 0.05, hiT: 1.5, ripple: 1, slash: 1, armGhost: 1, slashCol: '#ff7ab4', fxGrain: 0.04, fxVig: 0.25, f1HatRed: 1, f1Pinky: 1, f1PinkySpread: 0, f1PinkyLift: 1, f1Vein: 0, f1Pore: 0,   /* 鬥士材質的數值：2026-11-20 使用者在角色預覽裡親自調好的 */
  cineOn: 1, cineDist: 46, cineH: 4, cineKO: 0.55, koFocus: 2.0,
  platInset: 0.8, wedgeH: 0.6, floorOn: 1, floorKO: 1,
  boxH: 36, boxLight: 1.15, boxWarm: 0.15, boxSoft: 0.35, boxAmbient: 0.9, underGlow: 0, bearSync: 0.85,
  brightness: 1.75, camY: 18.5, camDist: 27, camZoomMin: 0.38, animAmp: 1.35, resScale: 1.5, bloom: 0.28, autoRes: 0,   // 2026-12-08 使用者決定：解析度固定 ×1.50（原 1.60），自動降解析度關掉（自動降解析度要 58 FPS 以上才調回，目標 35–40 永遠停在 ×1.00）
 
};
export const CAM_Y_MIN = 1, CAM_Y_MAX = 60;
export const GROUPS = [
  ['畫面質感（後製：跟電梯、夜店選單共用同一套，讓兩邊看起來是同一個世界）', {
    fxGrade: ['套用後製（1 = 開）', 0, 1, 1], fxSat: ['飽和度（1 = 原本）', 0.5, 1.6, 0.01], fxCon: ['對比', 0.8, 1.5, 0.01], fxBri: ['亮度', 0.6, 1.2, 0.01], fxHue: ['色相偏移（負 = 紅往洋紅、少一點橘）', -20, 20, 1],
    tatamiBump: ['草蓆凹凸的明顯程度（1 = 原本）', 0, 3, 0.05], tatamiTone: ['擂台紅的深淺（1 = 原本，越小越深；不影響角色）', 0.4, 1.2, 0.01],
    rimLight: ['角色輪廓光（道服角色；鬥士用 f1Rim）', 0, 2, 0.05], haze: ['光柱裡的霧', 0, 2, 0.05], dust: ['光柱裡的灰塵', 0, 2, 0.05],
    hiGlow: ['高光光暈（0 = 關，較順）', 0, 1.2, 0.05], hiT: ['光暈門檻（越低越多東西會暈開）', 0.5, 2, 0.05], ripple: ['被打時肌肉波紋的強度', 0, 3, 0.05], slash: ['出招月牙殘影（0 = 關）', 0, 2, 0.05], armGhost: ['出拳抹痕（0 = 關）', 0, 2, 0.05],
    fxGrain: ['底片顆粒', 0, 0.25, 0.01], fxVig: ['暗角（畫面四角變暗）', 0, 1, 0.05] }],
  ['畫面', { resScale: ['畫面解析度（越低越順；超過 2 非常吃效能）', 0.6, 3, 0.05], autoRes: ['卡頓時自動降低解析度（1 = 開）', 0, 1, 1], brightness: ['亮度', 0.2, 2.5, 0.05], bloom: ['泛光強度（0 = 關閉，較順）', 0, 1.5, 0.05], camDist: ['鏡頭水平距離 Z / X', 8, 50, 0.5],
    camZoomMin: ['鏡頭最近距離（越小越近）', 0.4, 1.5, 0.01],
    animAmp: ['攻擊動作幅度（1 = 原始動作）', 1, 2, 0.05] }],
  ['戰鬥', {
    kbScale: ['擊飛力道倍率', 0.5, 4, 0.05], kbLaunch: ['打飛招（J 第三段、L 重擊、12 連擊最後一擊）額外倍率', 0.5, 4, 0.05], kbOther: ['一般招式（突進、空中迴旋踢、上升技）的擊飛倍率：累積傷害用、不容易打飛', 0.2, 1.5, 0.05], kbH: ['擊飛的水平距離（只縮水平、不影響往上飛的高度；1 = 原本）', 0.4, 1.2, 0.05], kbV: ['擊飛的高度（往上飛多高；1 = 原本，1.2 = 高 20%）', 0.6, 2, 0.05], dmgScale: ['傷害倍率', 0.5, 2, 0.05],
    hitstunScale: ['受擊硬直倍率', 0.5, 2, 0.05], blastDist: ['出界線離平台邊緣的距離', 4, 30, 0.5],
    ledgeWait: ['抓邊後攀爬時間（秒，期間可被震下）', 0.5, 4, 0.1],
    ledgeSlow: ['有人掛邊時的遊戲速度（1 = 不放慢）', 0.2, 1, 0.05],
    roundsToWin: ['贏幾局獲勝（下一場生效）', 1, 3, 1] }],
  ['CPU', { cpuLevel: ['CPU 等級', 1, 9, 1] }],
  ['移動', {
    accel: ['加速度', 10, 60, 1], damping: ['地面阻力', 1, 8, 0.1], airControl: ['空中控制', 0.1, 1, 0.05],
    jumpPower: ['跳躍力道', 5, 14, 0.5], airG: ['下墜重力', 10, 40, 1] }],
  ['角落塌陷', {
    cornerHit: ['重擊累積的壓力', 10, 150, 1], collapseTime: ['塌陷持續（秒）', 1, 10, 0.5],
    protectTime: ['恢復後的保護時間（秒）', 0, 10, 0.5], collapseAngle: ['塌陷傾斜角度', 0.05, 0.45, 0.01],
    collapsePull: ['塌陷時往角落拉的力量', 0, 40, 0.5], bearPerEdge: ['每邊扛的人數（畫面）', 3, 12, 1] }],
  ['平台傾斜', {
    tiltGain: ['傾斜靈敏度', 0, 0.1, 0.005], tiltMax: ['最大傾斜', 0.05, 0.5, 0.01],
    tiltKB: ['順著斜坡打的擊飛加成', 0, 4, 0.1], gravity: ['斜面重力', 0, 25, 0.5],
    tiltStiff: ['反應速度', 4, 80, 1], tiltDamp: ['晃動阻尼', 0.5, 20, 0.5], landKick: ['落地／重擊壓平台', 0, 0.5, 0.01], tiltLook: ['畫面上的傾斜倍率（只影響看起來斜多少，滑動不變；1 = 原本）', 0.5, 2, 0.05] }],
  ['事件節奏', {
    openDark: ['回合開始時全黑的秒數（0 = 不做）', 0, 2, 0.05], openPop: ['頂光亮起瞬間的閃亮程度', 0, 1.5, 0.05],
    colFlash: ['塌陷時光板閃白光的強度', 0, 2, 0.05], colLean: ['塌陷時頂光往那一角偏的程度', 0, 2, 0.05] }],
  ['出局點陣化', {
    koFx: ['出局時身體碎成紅色點雲（1 = 開）', 0, 1, 1], koFxN: ['點的數量', 2000, 20000, 500], koFxTime: ['持續時間（秒）', 1, 5, 0.1], koFxSpread: ['散開的範圍', 0.3, 2.5, 0.05] }],
  ['鬥士材質與光', {
    cvLight: ['角色預覽的燈光亮度（只影響角色預覽）', 0.3, 1.5, 0.05], f1Env: ['環境反射強度', 0, 1.5, 0.05], f1HatRed: ['帽子皮革改成短褲的鮮紅（0 = 原本的深酒紅）', 0, 1, 0.05], f1Vein: ['血管（前臂、上臂、小腿、胸口）', 0, 3, 0.05], f1Pore: ['毛孔細紋', 0, 3, 0.05], f1Cav: ['肉縫陰影（肌肉之間的凹處變暗）', 0, 1.5, 0.05], f1Muscle: ['肌肉紋理深淺（凹凸貼圖強度）', 0, 4, 0.1], f1Oil: ['皮膚油光', 0, 1.5, 0.05], f1Sss: ['皮膚紅潤透光', 0, 1.5, 0.05], f1Sheen: ['毛／帆布的絨面光澤', 0, 1.5, 0.05], f1Leather: ['皮革亮光漆', 0, 1.5, 0.05],
    f1Rim: ['輪廓光（只照鬥士）', 0, 3, 0.05], f1Fill: ['補光（只照鬥士）', 0, 1, 0.05], f1Shadow: ['身上自己的影子深淺（高解析）', 0, 1, 0.05] }],
  ['翹小指', {
    f1Pinky: ['翹小指（0 = 關、1 = 完全伸直翹起）', 0, 1, 0.05], f1PinkySpread: ['往外張開的角度（度）', 0, 60, 1], f1PinkyLift: ['往上翹的角度（度）', -20, 60, 1] }],
  ['袴（裙子）晃動', {
    skSway: ['身體動時裙襬甩動的幅度（0 = 不甩）', 0, 3, 0.05], skFoot: ['腳踢出去時把裙襬頂起來的程度', 0, 2, 0.05],
    skFreq: ['彈性（越大越硬）', 0.6, 4, 0.1], skDamp: ['阻尼（越大越快停）', 0.1, 1, 0.05] }],
  ['第一個鬥士的平衡（手長的代價）', {
    f1Spd: ['移動速度倍率（1 = 跟其他角色一樣）', 0.7, 1.1, 0.01], f1JabSU: ['輕拳一、二段起手多幾格（每秒 60 格）', 0, 6, 1], f1Whiff: ['輕拳打空多幾格破綻', 0, 8, 1], f2JabSU: ['鬥士二 J 一、二段起手多幾格（迴旋踢）', 0, 8, 1] }],
  ['馬尾晃動', {
    tailSway: ['晃動幅度（0 = 不晃）', 0, 2.5, 0.05], tailFreq: ['彈性（越大越硬、擺得越快）', 0.6, 4, 0.1], tailDamp: ['阻尼（越大越快停）', 0.1, 1, 0.05] }],
  ['圍兜下襬晃動', {
    bibSway: ['晃動幅度（0 = 不晃）', 0, 2.5, 0.05], bibFreq: ['彈性（越大越硬、擺得越快）', 0.8, 5, 0.1], bibDamp: ['阻尼（越大越快停）', 0.1, 1, 0.05] }],
  ['事件鏡頭', {
    cineOn: ['關鍵時刻切到低角度遠景（1 = 開）', 0, 1, 1], cineDist: ['遠景鏡頭距離', 25, 90, 1], cineH: ['遠景鏡頭高度（平台頂面 = 0）', -3, 12, 0.1],
    cineKO: ['（點陣化關閉時）KO 後幾秒切過去', 0, 1.5, 0.05], koFocus: ['KO 後鏡頭跟著出局者看完溶解的秒數，之後切到贏家', 1, 4, 0.05] }],
  ['鏡面地板與內收', {
    floorOn: ['地板（1 = 開；神像腳下的光暈）', 0, 1, 1], floorKO: ['掉到地板就出局（1 = 開）', 0, 1, 1],
    platInset: ['平台底部內收（扛擂台的人站的位置，越小越能斜）', 0.4, 1, 0.01], wedgeH: ['平台底部斜面的高度', 0, 2, 0.05] }],
  ['光之盒', {
    boxH: ['光板高度（往上出界線在 34）', 30, 60, 0.5], boxLight: ['頂光亮度', 0.2, 2.5, 0.05], boxWarm: ['光的暖度（0 = 冷白、1 = 暖黃白）', 0, 1, 0.05],
    boxSoft: ['光圈邊緣柔和度', 0.05, 1, 0.05], boxAmbient: ['暗部亮度（越低越像 MV 的強烈明暗）', 0, 1.5, 0.05],
    underGlow: ['平台下方的光暈', 0, 1.5, 0.05], bearSync: ['扛轎人動作的整齊度（下次載入生效）', 0, 1, 0.05] }],
  ['平台形狀', {
    platW: ['左右角長度（半長）', 6, 18, 0.1], platD: ['前後角長度（半長）', 4, 12, 0.1], thick: ['厚度', 0.05, 1, 0.05],
    matWave: ['草蓆波浪起伏的高度', 0, 0.1, 0.005], heriH: ['布邊凸起的高度', 0, 0.06, 0.002], tatamiWear: ['磨損的明顯程度（0 = 全新）', 0, 0.3, 0.01], tatamiMess: ['草蓆的雜亂程度（0 = 整齊平整）', 0, 1.5, 0.05], matDamage: ['每塊墊子平均幾處破損', 0, 4, 0.1] }],
];
export const P = { ...DEFAULTS };
// 2026-12-19 使用者：選角畫面調電腦強度（「目前的是 2，最強到 9」→ 選了「現在的強度叫第 2 級」）
//   同一天使用者：「電腦太弱，每個分級的差距要再大，等級 9 要真的很強」→ cpuLevel 直接就是畫面上的等級，每一級的參數改成 game/ai.js 的等級表 LVT
//   網址 ?lv=1～9（選角頁傳過來）；沒有就是第 2 級（＝原本的電腦）
export const cpuFromLv = L => Math.max(1, Math.min(9, Math.round(L)));
{ const lv = +new URLSearchParams(location.search).get('lv'); if (Number.isInteger(lv) && lv >= 1 && lv <= 9) P.cpuLevel = cpuFromLv(lv); }
// 鬥士的材質預設是「自然」（接近 Mixamo 預覽：霧面、柔光、不額外加血管毛孔）—— 2026-11-21 使用者選定，三隻鬥士都一樣。
// 網址加 ?look=tuned：改回之前在角色預覽裡手動調的那組（油光、亮光漆、輪廓光比較強）
if (new URLSearchParams(location.search).get('look') === 'tuned') Object.assign(P, { f1Muscle: 3.1, f1Vein: 2, f1Pore: 1.55, f1Cav: 1.15, f1Oil: 0.35, f1Leather: 1.45, f1Sheen: 1.25, f1Sss: 0.65, f1Rim: 2.15, f1Fill: 0.55, f1Env: 1 });
// 平台底部往內收成倒梯形，扛擂台的人站在內收後的位置、腳踩在鏡面地板上（離中心近，平台傾斜時頭頂的高低差小，撐得住）
if (new URLSearchParams(location.search).has('nofilm')) P.fxGrade = 0;   // 效能測試（2026-12-07）：關掉調色／顆粒／暗角（瀏覽器濾鏡），比較 FPS 用
export const VIEW_Q = new URLSearchParams(location.search).get('view');
export const UNDER_ON = VIEW_Q !== 'character';
export const UNDER = () => P.thick + (UNDER_ON ? P.wedgeH : 0);        // 平台頂面到底面（扛擂台的人手撐的地方）
export const BEAR_K = () => UNDER_ON ? P.platInset : 1;                 // 扛擂台的人站的位置：菱形縮放比例

export const BODY_R = 0.38;        // 身體互相擠開的半徑
// 2026-12-11 使用者：擂台太大、容易變成追逐戰 → 所有角色放大 1.3 倍（外觀、身體半徑、攻擊距離、掛邊高度一起）；移動速度、跳躍、擊飛照舊（公尺）
//   f.size 已經包含這個倍率（fighters.js、model.js 設定）；寫死的身體高度（特效位置、鏡頭看的高度…）乘 CHAR_SCALE
// 2026-12-17 使用者用手把玩：「兩個玩家都一直跑來跑去，太難打到人」→ 再放大 1.2 倍：1.3 × 1.2 ＝ 1.56（?cs=1.3 看前一版）
export const CHAR_SCALE = +(new URLSearchParams(location.search).get('cs')) || 1.56;   // 網址 ?cs=1 看原本大小（比較用）
export const sz = f => f.size || 1;   // 角色體型倍率（第一個鬥士 = F1_SIZE）：身體半徑、攻擊距離、拳頭伸到的位置都跟著放大
export const MAX_FALL = 13;
const BLAST_DOWN = 12, BLAST_UP = 34;   // 往下、往上的出界線
// 場外救援：人在平台外的空中（硬直結束後）水平移動更快、下墜更慢，飛很遠也有機會靠方向鍵＋上升技回來
export const OFF_AIR = 1.5, OFF_FALL = 9;
// 出界：四個方向都是「離平台邊緣固定距離」，不再因為前後角比較短就特別容易出局
export const outOfBounds = (x, y, z) => edgeDist(x, z) < -P.blastDist || y < floorKOY() || y > BLAST_UP;
// 掉到鏡面地板就出局（相撲：落地即輸）；地板關掉時照舊掉到深處才出局
function floorKOY() { const FLOOR = window.__FLOOR; return (FLOOR && FLOOR.fit && P.floorOn >= 0.5 && P.floorKO >= 0.5) ? FLOOR.y + 0.12 : -BLAST_DOWN; }
export const EDGE_HOLD = 0.3;      // 走到邊緣時的保護時間（秒）
export const LEDGE_Y = -2.0 * CHAR_SCALE;   // 掛邊時腳底的高度（角色放大，手才搆得到平台）
// 開場：兩人從天而降（下墜重擊的動作），落地重擊後接 Sumo High Pull 站穩，比賽才開始
export const INTRO = { height: 22, cpuDelay: 0, smash: 0.22, pullSpeed: 0.8, after: 0.15, maxTime: 6 };   // height：開場從多高落下（2026-12-07 使用者：從更高的地方跳下來 → 11 → 22 → 32 → 30 → 22；同一天：兩人要同時落地 → cpuDelay 0.22 → 0）
// 2026-12-14 使用者：第一回合開場 → 鏡頭先在擂台底下繞神像半圈，再往上接到兩人從空中跳下來；兩人落地站穩後毛筆字 GO 才開始。不能跳過、全長約 4 秒
//   orbit：繞半圈的秒數；rise：往上接到兩人的秒數；fallAt：開場後幾秒兩人開始往下掉（要在 4 秒內落地＋站起來，所以鏡頭還在底下時人就已經在掉）
//   r／y／lookY：繞圈的半徑、高度、看的高度（神像腳在 -12、擂台在 0）
//   同一天使用者：把開場運鏡改回來 → 預設關掉（回到原本只有從天上落下）；網址 ?open=on 還看得到這版
export const OPEN = { on: new URLSearchParams(location.search).get('open') === 'on', orbit: 1.5, rise: 0.75, fallAt: 0.4, r: 11, y: -7, lookY: -5, fov: 40 };
export const CLIMB_DUR = { up: 0.35, atk: 0.2, roll: 0.2 };   // 攀爬時間到之後，最後一步站上平台的時間（全程無敵）：一般／出擊／翻滾
export const HANG_OFF = { y: -0.31, z: 0.62 };   // 骨架人物掛邊時的位置修正（往下、往平台內）   // 爬上來的時間（全程無敵）：一般／出擊／翻滾       // 抓邊時腳的高度（手剛好搭在平台邊緣）
// 量表：3 欄 × 12 格 = 36 格，每格 = 4 點內部受傷值（滿 = 144）
//   6 秒沒被打中就開始慢慢減少；集滿 12 格的那一欄變紅並鎖定，不會再減少，之後的受傷累積在下一欄
export const GAUGE_STEP = 6, GAUGE_COLS = 12, GAUGE_ROWS = 3, GAUGE_MAX = GAUGE_STEP * GAUGE_COLS * GAUGE_ROWS;
export const GAUGE_REST = 6;       // 幾秒沒被打中後開始減少
export const GAUGE_DECAY = 1.5;    // 減少的速度：每幾秒少一格
export const ROW_PTS = GAUGE_STEP * GAUGE_COLS;
export const gaugeRow = f => Math.min(GAUGE_ROWS - 1, f.locked);   // 已經成立（變紅、鎖定）的欄數，決定跨欄加成
// 集滿演出：一欄集滿的瞬間觸發。進攻方在 CLASH_TIME 秒內按滿 CLASH_NEED 下 A 或 D → 該欄成立（變紅、鎖定），最後一下把人打飛
//   被打的人只能被動；每按一下，量表上那一欄就有一格變紅（一欄剛好 12 格 = 12 下）。時間到沒按滿 → 該欄退回一半（6 格）
export const CLASH_STARTUP = 0.09, CLASH_STOP = 0.09;   // 連段每一拳：起手時間、打到的停格（和 D 第三段同一級）
export const FIN_WIND = 0.42, FIN_SNAP = 0.07;    // 終結技：蓄力多久、灌出去多快（秒）
// 彈反（I）：隨時可以按（被打中的硬直中除外）。按下後 PARRY_WIN 秒內被打到 = 成功：對手被彈開一小段、吃到自己這一擊一半的傷害；
//   沒彈到就多 PARRY_MISS 秒不能動。J 的前兩段、跳 + J、跳 + L 彈不了，照常被打中
export const PARRY_WIN = 0.4, PARRY_MISS = 0.35, PARRY_DMG = 0.5, PARRY_PUSH = 7.5, PARRY_HOP = 3.2, PARRY_STUN = 0.45;
export const PARRY_RISE = 0.1, PARRY_PEAK = 0.5;  // 彈反動作：按下後幾秒擋到位；Inward Block 這段動作裡「手擋到最前面」的時間點（秒）
export const PARRY_SKIP = new Set(['jab1', 'jab2', 'air', 'slam']);
export const AIR_COUNTER_V = 0.9;               // 空中攻擊打「下墜重擊中的人」時，上下多放寬的範圍
export const PARRY_CPU = 4;                     // CPU 這個等級以上才會用彈反
export const CLASH_TIME = 4, CLASH_NEED = GAUGE_COLS, CLASH_SLOW = 0.2;
export function addDamage(t, dmg) { const b = t.pct; t.pct = Math.min(GAUGE_MAX, (t.locked + 1) * ROW_PTS, t.pct + dmg); t.calm = 0; statDmg(t.opp, t.pct - b); }   // statDmg：結算畫面的「造成傷害」算給對手   // 最多加到「目前這一欄剛好集滿」

// 量表從 4 點改成 6 點亮一格，kbg（每 1 點量表增加的擊飛）跟著乘上 4/6：同樣的格數，飛得和以前一樣遠；差別只在集滿一欄要打 1.5 倍的次數
// 招式表：startup 起手、active 判定、recovery 收招（秒）；bkb 基礎擊飛、kbg 每 1% 增加的擊飛；angle 擊飛仰角
export const MOVES = {
  // D 系列（light）：距離長、出手快、傷害累積用，擊飛成長低，不太能把人打出去
  //   whiff：打空時的收招；hs：被打中的人固定的硬直。打中後下一段會比對手的反擊早 2 幀到（打中有回報），
  //   但硬直仍在下一段到之前結束，留 2 幀可以用 S 翻滾逃開（2026-11-17 依幀數表調整；舊值在 sumo_before_balance.html）
  jab1:   { startup: .06, active: .07, recovery: .12, whiff: .25, hs: .25, dmg: 4, bkb: 2.2, kbg: .00667, angle: 15, reach: 1.45, arc: 1.0, v: 1.2, step: 1.5, next: 'jab2', light: true },
  jab2:   { startup: .10, active: .07, recovery: .12, whiff: .25, hs: .28, dmg: 4, bkb: 2.2, kbg: .00667, angle: 15, reach: 1.45, arc: 1.0, v: 1.2, step: 1.5, next: 'jab3', light: true },
  jab3:   { startup: .13, active: .09, recovery: .28, whiff: .40, dmg: 7,  bkb: 5.5, kbg: .02,  rowKB: [0, 5, 12], angle: 35, reach: 1.6,  arc: 1.0, v: 1.2, step: 2.5, light: true },
  // 突進（快速按兩下方向鍵 + D）：往那個方向衝出去，把人往前推飛一段
  dash:   { startup: .08, active: .16, recovery: .32, whiff: .45, dmg: 6, bkb: 7.5, kbg: .02, rowKB: [0, 5, 11], angle: 28, reach: 1.35, arc: 1.1, v: 1.2, step: 6.5, light: true },
  // 跨欄加成 rowKB（2026-11-17 用模擬對齊；輕拳一、二段沒有）：對手每集滿一欄，每招的結果升一級
  //   重擊：第一欄留在平台／集滿一欄：中央飛出平台、邊緣出局／集滿兩欄：中央也出局
  //   輕拳三段、突進、空中：第一欄邊緣掛邊／集滿一欄：邊緣飛出平台／集滿兩欄：邊緣出局、中央飛出平台
  // A 重擊：距離短、起手慢、打空破綻大；低 % 打不遠，高 % 的擊飛成長很高，負責收尾
  strong: { startup: .25, active: .10, recovery: .30, whiff: .50, dmg: 11, dmgMax: 17, bkb: 4.5, kbg: .03667, kbgMax: .04333, angle: 38, rowKB: [0, 13, 19], rowKBCharge: [0, 0, 3.5],
            reach: 1.2, arc: 0.9, v: 1.3, step: 1.5, chargeMax: 1.75, armorAt: 0.25, stomp: 1 },   // 按住 A 共 2 秒蓄滿（0.25 起手 + 1.75 蓄力）；按住滿 armorAt 秒後有霸體（0.25 = 起手一結束、開始蓄力就有）；step：出招時往前踏多少
  air:    { startup: .07, active: .22, recovery: .16, dmg: 7,  bkb: 5,   kbg: .03333,  rowKB: [0, 5, 11], angle: 38, reach: 1.35, arc: Math.PI, v: 1.3, light: true },
  slam:   { startup: .20, active: 9,   recovery: .36, dmg: 12, bkb: 7.5, kbg: .06,  rowKB: [0, 7, 13], angle: 65, reach: 1.3,  arc: Math.PI, v: 1.6, yOff: -0.5, plunge: -18, stomp: 2.5 },
  // 集滿演出專用：進攻方每按一下出的一拳（A = 左、D = 右），只是演出、不造成傷害和擊飛（動作之後可能換成專用的）
  clashA: { startup: .08, active: .05, recovery: .12, reach: 1.7, arc: 1.3, v: 1.6, amp: 2.4, side: -1 },   // 沒有 dmg：命中判定會直接略過
  clashB: { startup: .08, active: .05, recovery: .12, reach: 1.7, arc: 1.3, v: 1.6, amp: 2.4, side: 1 },    // amp：動作幅度加倍；side：左拳／右拳
  clashFinish: { dmg: 0, bkb: 4.5, kbg: .03667, rowKB: [0, 13, 19], angle: 38 },   // 對決成立的最後一擊：用新一欄的力道把人打飛
  taunt:  { startup: 0, active: 99, recovery: 0, min: 0.6, speed: 1.6, amp: 2.3, loops: 3 },   // 嘲諷：至少跳 0.6 秒，按住 P 就繼續跳；沒有攻擊判定，被打會中斷。speed：動作播放速度；amp：動作幅度
  getupAtk: { startup: .03, active: .12, recovery: .30, dmg: 7, bkb: 8.5, kbg: .02, rowKB: [0, 4, 8], angle: 32, reach: 1.8, arc: 1.5, v: 1.2, light: true },   // 從邊緣爬上來的同時出一擊，把守邊的人打退
  shake:  { dmg: 15, bkb: 6, kbg: .02667, rowKB: [0, 4, 8], angle: 48 },   // 被震飛：量表加 15 點（2 格半），之後更容易被打飛   // 下墜重擊震到掛邊的人：把他往外打飛
  upSpec: { startup: .05, active: .32, recovery: .12, dmg: 6,  bkb: 6,   kbg: .03333,  rowKB: [0, 4, 9], angle: 72, reach: 1.2,  arc: Math.PI, v: 1.5, yOff: 0.5, rise: 15 },
  grab:   { startup: .10, active: .07, recovery: .36, reach: 1.15, arc: 0.8, v: 1.0, grab: true },
  throw:  { dmg: 8, bkb: 8.5, kbg: .04, rowKB: [0, 5, 10], angle: 42 },
};

// 2026-12-09 使用者：展覽觀眾容易上手 → 出招輔助瞄準（O 鍵開關；網址 ?noassist 預設關）
//   on：開關；range：對手在幾公尺內才自動轉過去；turn：最多轉幾度（弧度，太背對的不轉，免得逃跑時被拉回去）；arc：打擊判定左右各多放寬多少（弧度）
//   只幫玩家，電腦不吃
// 2026-12-11 使用者：雙人同機模式（兩支外接手把才能玩）：網址 ?p2=1（選角畫面把「對手」切成 2P 會自動加上）
//   第一支手把＝1P、第二支＝2P（取代 CPU）；鍵盤不能操作角色；輔助瞄準各自開關（手把按右搖桿 R3）
export const TWO_P = new URLSearchParams(location.search).get('p2') === '1';
export const ASSIST = { manual: new URLSearchParams(location.search).has('assist'), manual2: false, on2: TWO_P, on: TWO_P || new URLSearchParams(location.search).has('assist'),   /* 2026-12-11 使用者：拿手把預設開（雙人模式兩人都開；單人看最後用的裝置，game/device.js） */   /* 2026-12-11 使用者：輔助瞄準預設關（O 打開；網址 ?assist 預設開） */ range: 3.0, turn: 2.1, arc: 0.22 };
export const ASSIST_MOVES = new Set(['jab1', 'jab2', 'jab3', 'dash', 'strong', 'air', 'grab', 'getupAtk']);
// 2026-12-17 出招吸過去（預設開，?home=off 關；?home=4 ＝最多多走 4 公尺）：使用者「這個 3D 遊戲沒那麼容易對準到人出招，展覽沒玩過的玩家要很容易上手」
//   2026-12-18 使用者「用吸過來，然後上線」→ 改成預設開
//   max：比攻擊距離遠、但多走這麼多公尺以內的對手才吸（照角色放大倍率換算，數字是 ×1.3 時的公尺）；ratio：停在攻擊距離的 75%（對手還在動也打得到）
//   lead：起手最多拉長到 0.3 秒（出拳動作的蓄勢剛好 0.3 秒，動作還對得上；更遠就滑得更快）
export const HOME = (() => { const q = new URLSearchParams(location.search); if (q.get('home') === 'off' || q.get('home') === '0') return null;
  const v = +q.get('home'); return { max: (v > 0 ? v : 3) * CHAR_SCALE / 1.3, ratio: 0.75, lead: 0.3, v: 12 * CHAR_SCALE / 1.3 }; })();
