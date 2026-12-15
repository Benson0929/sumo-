// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 骨架人物：載入 Mixamo 模型與動作、套到選手身上，每格更新姿勢（誇張化、出拳瞄準、看對手、腳步 IK、翹小指）
import { STRIPE, newStripe, dropStripe } from '../fighter5/stripes.js';
import * as THREE from 'three';
import { addRim } from '../../shared/rim.js';
import { addRipple } from '../../fx/ripple.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { CHAR_SCALE, CLASH_STARTUP, CLIMB_DUR, FIN_SNAP, FIN_WIND, GAUGE_MAX, HANG_OFF, INTRO, LEDGE_Y, MOVES, P, PARRY_MISS, PARRY_PEAK, PARRY_RISE, PARRY_WIN } from '../../game/params.js';
import { S } from '../../game/state.js';
import { goldHair } from '../fighter3/hair.js';
import { CC_TO_MIXAMO, FLIP_SRC, buildSlamClip, cutClip, findImpact, findPunches, findRunSpeed, hipYaw, loadAnimPack, lockRoot, loopClip, straightenHips, mirrorClip, retargetCC, rigAssets, rigidFace, slamTimes } from './rig.js';
import { f1Cavity, f1Look, f1ShadowSetup, f1Tex, f1TexDrop, f1TexFetch } from '../fighter1/look.js';
import { setupBib } from '../fighter1/bib.js';
import { F_BONE_REF, attachParts, setupTail } from '../fighter2/ponytail.js';
import { f2PushVest, setupSkirt } from '../samurai/hakama.js';
import { setupF4Cloth } from '../fighter4/cloth.js';
import { setupRyzenTail } from '../fighter2/ryzenTail.js';
import { setupStripeRing } from '../fighter5/ring.js';
import { makeFist } from '../fighter5/fist.js';
import { handInfo, applyResHands } from './resHands.js';
import { setupRyzenCloth, fixRyzenCrotch } from '../fighter2/ryzenCloth.js';
import { smoothFaceNormals } from '../fighter2/ryzenFace.js';
import { hideMonocleSpokes } from '../fighter4/monocle.js';
import { loadDone } from '../../match/bearers.js';
import { ledgeClipTime, recTime } from '../../game/combat.js';
import { game } from '../../game/match.js';
import { BODY_Y } from './body.js';
const JGAP_OLD = /jgap=old/.test(location.search);   // 鬥士四 J2→J3 間隔：舊版對照
const F4_J12 = /jreach=old/.test(location.search) ? { lean: 0.16, fwd: 0.06 }
  : { lean: 0.26, fwd: 0.16, hold: 0.7, reach: { body: 0.23, max: 0.55, air: 0.3 }, far: { near: 0.88, far: 1.38, lean: 0.42, fwd: 0.34 } };
  // far：對手越遠、身體送得越前面（near～far：兩人相距幾公尺，未乘角色放大；到 far 時前傾、前送用這組）—— 手臂伸直最多到 0.9 公尺，判定最遠 1.8 公尺，剩下的靠身體   // reach（公尺、未乘角色放大）：body＝手腕停在離對手中心多遠、max＝最多伸多少、air＝前面沒人時伸多少
// 從 sumo.html 傳進來的東西（bindModel(...) 一次設定）
let CHAR_VIEW, cpu, fighters, platform, player, edgeDist;

// 合併重複頂點（2026-12-11，修電視上的微卡）：FBX 載入後每個三角形的三個角各存一份頂點、彼此不共用
//   （鬥士一 21.5 萬面 = 64.5 萬個頂點），顯示卡每格要把同一個點的骨架變形重算好幾次，而且要算三遍（主畫面、燈光陰影、鬥士自己的陰影）
//   → 兩個鬥士吃掉每格約 9 ms。這裡只合併「每個屬性的數值都一模一樣」的頂點（位置、法線、貼圖座標、骨架權重…逐位元比對），
//   三角形和順序都不變，所以畫面完全一樣（逐像素比對 0 差異），頂點運算量約剩 1/3～1/5。?noidx = 不合併（對照用）
const IDX_OFF = new URLSearchParams(location.search).has('noidx');
const idxCache = new WeakMap();           // 同一個模型檔兩邊都選（鏡像對戰）時共用同一份合併結果
// 換網格（2026-12-13 鬥士四）：Blender 輸出的 F4G1 檔（位置、法線、UV、權重、骨頭名稱、圍裙標記 aTag），骨架和綁定姿勢用 FBX 原本的
//   產生方式：character_src/fighter4/apron_fix/（Blender 背景模式腳本）；重綁骨架後要用新的 FBX 重跑一次
async function swapGeo(base, url) {
  let mesh = null; base.traverse(o => { if (o.isSkinnedMesh && (!mesh || o.geometry.attributes.position.count > mesh.geometry.attributes.position.count)) mesh = o; });
  if (!mesh) return;
  try {
    const buf = await (await fetch(url)).arrayBuffer(), dv = new DataView(buf);
    if (String.fromCharCode(...new Uint8Array(buf, 0, 4)) !== 'F4G1') throw new Error('格式不對');
    const hl = dv.getUint32(4, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl))), M = H.verts;
    let off = 8 + hl; const take = (T, n) => { const a = new T(buf, off, n); off += a.byteLength; off += (4 - off % 4) % 4; return a; };
    const pos = take(Float32Array, M * 3), nor = take(Int16Array, M * 3), uv = take(Uint16Array, M * 2), sw = take(Uint8Array, M * 4), si8 = take(Uint8Array, M * 4), tg = take(Uint8Array, M), idx = take(Uint32Array, H.idx);
    const names = mesh.skeleton.bones.map(b => b.name), map = H.bones.map(n => { const k = names.indexOf(n.replace(/:/g, '')); if (k < 0) console.warn('換網格：找不到骨頭', n); return Math.max(0, k); });
    const si = new Uint16Array(M * 4); for (let i = 0; i < M * 4; i++) si[i] = map[si8[i]];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
    g.setAttribute('aTag', new THREE.BufferAttribute(tg, 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingBox(); g.computeBoundingSphere();
    if (H.groups) {   // 選角專用高面數模型（?selhi，dev/_selhi_build.py）：一組一個材質；mats＝各組貼圖路徑（null＝遊戲原本的）→ 材質名稱加「@路徑」，matInfo 照著讀
      for (const [st, n, mi] of H.groups) g.addGroup(st, n, mi);
      const m0 = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      mesh.material = H.mats.map(tp => { const m = m0.clone(); if (tp) m.name = `${m0.name}@${tp}`; return m; });
    }
    mesh.geometry.dispose(); mesh.geometry = g;
  } catch (e) { console.warn('換網格失敗，用 FBX 原本的：', url, e); }
}

function indexGeo(g) {
  if (IDX_OFF || g.index || Object.keys(g.morphAttributes).length) return g;
  if (idxCache.has(g)) return idxCache.get(g);
  const names = Object.keys(g.attributes), N = g.attributes.position.count, views = [];
  for (const n of names) {
    const a = g.attributes[n]; if (a.isInterleavedBufferAttribute || a.count !== N) return g;
    const arr = a.array; views.push([arr instanceof Float32Array ? new Uint32Array(arr.buffer, arr.byteOffset, arr.length) : arr, a.itemSize]);   // 浮點數用位元比對：一模一樣才合併
  }
  let cap = 1; while (cap < N * 2) cap <<= 1;
  const table = new Int32Array(cap).fill(-1), mask = cap - 1, remap = new Uint32Array(N), rep = [];
  const same = (a, b) => { for (const [v, s] of views) { const oa = a * s, ob = b * s; for (let k = 0; k < s; k++) if (v[oa + k] !== v[ob + k]) return false; } return true; };
  for (let i = 0; i < N; i++) {
    let h = 2166136261; for (const [v, s] of views) { const o = i * s; for (let k = 0; k < s; k++) h = Math.imul(h ^ v[o + k], 16777619); }
    let p = (h >>> 0) & mask;
    for (;;) { const j = table[p]; if (j < 0) { table[p] = i; remap[i] = rep.length; rep.push(i); break; } if (same(i, j)) { remap[i] = remap[j]; break; } p = (p + 1) & mask; }
  }
  const M = rep.length; if (M > N * 0.9) { idxCache.set(g, g); return g; }   // 本來就沒什麼重複：不用換
  const out = new THREE.BufferGeometry(); out.name = g.name; out.userData = JSON.parse(JSON.stringify(g.userData));
  for (const gr of g.groups) out.addGroup(gr.start, gr.count, gr.materialIndex);   // 多材質（身體／臉／圍兜／帽子）的分段：三角形順序沒變，原本的範圍照用
  out.setDrawRange(g.drawRange.start, g.drawRange.count);
  for (const n of names) {
    const a = g.attributes[n], s = a.itemSize, src = a.array, dst = new src.constructor(M * s);
    for (let m = 0; m < M; m++) { const o = rep[m] * s, d = m * s; for (let k = 0; k < s; k++) dst[d + k] = src[o + k]; }
    out.setAttribute(n, new THREE.BufferAttribute(dst, s, a.normalized));
  }
  out.setIndex(new THREE.BufferAttribute(M > 65535 ? remap : new Uint16Array(remap), 1));
  idxCache.set(g, out); return out;
}
export function bindModel(o) { ({ CHAR_VIEW, cpu, fighters, platform, player, edgeDist } = o); }

// =====================================================================
// 網址加 ?char=xbot：改用早期版本的 Mixamo 預設人偶（X Bot）；?char=box：最早期的方塊人。拍迭代對比用
export let CHAR_MODE = new URLSearchParams(location.search).get('char');   // let：?prewarm 時由 setFighters 晚一點才設定（其他檔案 import 的是即時的值）
const CHAR_FILES = CHAR_MODE === 'xbot' ? ['character'] : ['gi', 'character'];   // 角色模型檔（assets/ 裡），依序嘗試
// 「踢腿組」動作（2026-12-08 原本是鬥士二的，使用者要留給鬥士三）：12 連擊踢、跳＋L Flip Kick、跑步 Sprint、J 迴旋踢×2＋MMA、L 跳踢
//   注意：gap（12 連擊距離）和 finAim（第 12 腳對準）是依模型身材量出來的，換模型要重量（dev/f2kick_shots.js 的 measure、finAim）
// kick：12 連擊改成踢（2026-12-08 使用者）：前 11 下用 Kicking 的左右兩腳輪流（停在空中踢），停頓後第 12 下用 Goalkeeper Drop Kick
// RYZEN 跳＋L（Martelo do Chão，2.07 秒）的時間點：蹲低開始起腳（0.55）→ 右腳舉到最高（1.05）→ 往下砸到地（1.22）→ 轉一圈收招（2.05）
const F2N_SLAM_SRC = { start: 0.55, apex: 1.05, impact: 1.22, end: 2.05 };
const KICKER_KIT = { kick: { combo: 'f2kick', fin: 'f2fin', slam: 'f2flip',
    finT: { from: 0.13, cock: 0.40, hit: 0.62, wind: 0.42, snap: 0.22, hold: 0.7 }, gap: 1.55,
    finAim: { yaw: -0.675, x: 1.31, z: -0.09 } },   // 第 12 腳對準對手：Drop Kick 原檔身體偏在旁邊、腳斜斜踢出去 → 整個人轉 -39°、平移，讓腳尖正好踢在對手身體前緣（2026-12-08 量測）   // gap：12 連擊時兩人的距離（公尺；出拳的是 1.1，踢的腳伸得遠，太近會穿進對手身體）
    run: { clip: 'f2sprint', loop: [0, 0.5], turn: [0.3, 1.0], cadence: 0.75 },
    jabs: { jab1: 'f2round', jab2: ['f2round', 'mirror'], jab3: 'f2mma', strong: 'f2strong' },   // J 三段（2026-12-08 使用者）：Roundhouse 右、左各一下，最後 Mma Kick；L：Kicking (1)
    win: { strong: { start: 0.45, charge: 0.72, lead: 0.02 } } };   // L 的蓄力停在起跳前蹲最低（0.72 秒），放開才跳起來踢   // 跑步（2026-12-08 使用者）：Sprint Turn 開頭直跑的一步循環當普通跑步；方向急轉時播後段的轉身（往右轉用左右相反版）   // 第 12 腳（Drop Kick 原檔秒數）：from 球已放下、cock 腳拉到最後面、hit 腳踢到最高；wind 蓄力、snap 出腳、hold 收招各幾秒   // slam：跳＋L（下墜重擊）的動作換成 Flip Kick；開場落地照舊
// ?char=fighter1：玩家用第一個鬥士（牛角飛行帽＋圍兜），對手照舊用道服角色。鬥士的體型放大 F1_SIZE 倍（只是外觀，碰撞範圍不變）
// 選角：?char= 是玩家的角色、?foe= 是對手的角色（沒寫 = 道服角色）。fighter1：第一個鬥士（第二版身體），fighter1old：舊版
// pick：選角時的亮相動作（2026-12-13 使用者給的動作檔；RIG_CLIPS 裡的名字）—— BULK＝戰吼、RYZEN＝鞠躬、KAI＝街舞、CORVUS＝站著端詳
// 2026-12-14 新 RYZEN 遊戲模型（使用者重生的 ryzen_v2：dev/_game_build.py 整隻減面＋兩區重展 UV＋從高模烘焙；骨架檔 assets/fighter7v2.fbx 只有骨架和極小網格）
//   ?ryzen=old：回舊 RYZEN（fighter7）對照。褲管飄動、褲襠權重修正照用；腰帶垂片 2026-12-14 改用模型檔裡的標記（新網格整隻一塊、UV 島太碎，用範圍挑不出來）
//   遊戲裡近拍臉上一塊一塊的亮暗＝擂台頂光的陰影精度（舊模型一樣有，遊戲鏡頭距離看不到），不是新模型的問題
const RYZEN_OLD = /[?&]ryzen=old\b/.test(location.search);
const RYZEN_TAIL = { file: 'assets/fighter7/ponytail.glb', rot: 0, anchor: 'back', inset: 0.15, lift: 0.05, len: 1.32, thick: 0.42,   // 新 RYZEN 的馬尾（同選角影片）
  shape: [[0, 30], [0.05, 55], [0.1, 130], [0.15, 170], [0.22, 185], [0.35, 192], [0.5, 195], [0.62, 188], [0.72, 178], [0.82, 163], [0.91, 148], [1, 135]] };
export const CHAR_SPEC = { fighter1: { file: 'fighter1v2', resHands: true, size: 2.05 / 1.85, heavy: true, pick: 'f1pick',   // 第一個鬥士：總高 205 公分（含牛角帽）
    // 2026-12-14 使用者：「把 bulk 的動作改成整組之前的殭屍動作，跳加 L 要雙手，不要你自己改的那個」→ 整組照舊鬥士二（fighter2old）的殭屍動作：
    //   平常、跑步、J 三段、L、12 連擊、跳＋L；跳＋L 用 Zombie Attack (1) 原檔（雙手），不套 zombieSlam（左手垂著、身體歪那版）
    //   原本 BULK 那套（共用的出拳）AZRA 照用；?bulk=old 回 BULK 原本的動作對照
    ...(/[?&]bulk=old\b/.test(location.search) ? {} : {
    // 2026-12-14 使用者：「十二連擊前十一下做得更流暢，現在每一下肩看起來很卡」→ 每拳只剪打的前後（0.30～0.66）、相鄰兩拳重疊 0.12 秒交叉淡入（xfadeSeq）；兩拳間隔 0.47 → 0.24 秒；
    //   身體左右扭只留 0.3 倍（symClip：原本換手時胸口一格轉 77～93 度，肩膀看起來一頓一頓）；?bsym= 試、?bcombo=old 回原本
    kick: { combo: 'f2zcombo', fin: 'f2zpunch', slam: 'f2zslam', part: 'Hand', hover: false, both: /[?&]bcombo=old\b/.test(location.search) ? { cut: [0.25, 0.72], hit: 0.47 } : { cut: [0.30, 0.66], hit: 0.47, xf: 0.12, sym: +((location.search.match(/[?&]bsym=([\d.]+)/) || [])[1] ?? 0.3) },
      finT: { from: 0.8, cock: 1.25, hit: 1.55, wind: 0.42, snap: 0.22, hold: 0.7 },
      finAim: { yaw: -0.524, x: 0, z: -0.1 } },   // z：BULK 比舊鬥士二高大、手長 → 原本 0.13 拳頭會穿進對手頭約 0.1 → 往後挪到拳頭停在臉的表面（2026-12-14 量）
    idle: { clip: 'f2zidle', loop: [0, 2.3] },
    run: { clip: 'f2zrun', cadence: 0.75 },
    jabs: { jab1: 'f2zatk', jab2: ['f2zatk', 'mirror'], jab3: 'f2zkick', strong: 'f2zpunch' },
    // 2026-12-14 使用者：「bulk j 不要那麼像殭屍，身體跟頭的晃動不要那麼大」→ J 三段：身體左右扭只留 sym 倍（symClip）、腰胸脖子頭的晃動再只留 k 倍（dampClip）；?jdamp=1&jsym=1 回原本
    jabDamp: { k: +((location.search.match(/[?&]jdamp=([\d.]+)/) || [])[1] ?? 0.5), sym: +((location.search.match(/[?&]jsym=([\d.]+)/) || [])[1] ?? 0.4), bones: ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] },
    win: { strong: { start: 0.8, charge: 1.25, lead: 0.02 } } }) },
  fighter1old: { file: 'fighter1', size: 1.25 },
  // 角色五（藍紋光頭，2026-12-13，名字待定）：Tripo（正背兩張圖多視角＋8K 貼圖）→ Mixamo，模型檔 fighter8、材質 F10_0；身高 175 公分
  //   招式先借 BULK（heavy：BULK 那套動作、走路稍慢、BULK 的刀光體型；使用者「借 bulk」）；選角亮相也先借 BULK 的戰吼
  //   身上藍色顏料在每次攻擊出手時發光（fighters/fighter5/stripes.js）
  fighter5: { file: 'fighter8', resHands: true, size: 1.85 / 1.85, heavy: true,   // 2026-12-13 使用者：175 → 185 公分
              pick: 'f5crouch', pickIntro: { clip: 'f5crouch' }, pickSeq: [{ clip: 'f5bounce' }], pickYaw: -20, pickWrist: { twist: 40 }, pickGlow: 2, handsStill: true, slash: 'f5',   // 選角（2026-12-13 使用者「接在一起作為 azra 的開場動畫」）：蹲著站起來一次 → 彈跳備戰一直循環   // slash：刀光＝藍紋發光的藍（fx/slashvfx.js SLASH_BUILD.f5）
    ring: { file: 'assets/fighter8/ring.glb', height: 1.85 },   // 背後懸空的青銅圓環（fighters/fighter5/ring.js）
    fistMesh: !/fist=off/.test(location.search),   // 握拳：載入時把手的網格捏成拳頭（fighters/fighter5/fist.js；?fist=off 對照原本的手）
  },   // handsStill：手指不動（Mixamo 手指骨綁錯，見下面 handsStill 說明）
  // 第二個鬥士＝2026-12-08 新模型（髒辮、彩色圍巾、SUMO77 褲，模型檔 fighter4；舊的前衛老人是 fighter3）：總高 180 公分。道服角色是 185 公分，所以倍率 = 1.80 / 1.85
  // 原本的第二個鬥士（銀髮老武士、紫色盔甲，模型檔 fighter2）2026-11-21 使用者決定刪掉，不再出現在選角裡
  // 鬥士二 RYZEN（2026-12-12 使用者）：綁髮髻＋長馬尾的年輕武者、無袖灰紫和服、超寬燈籠褲（Tripo → Mixamo，模型檔 fighter7，材質名 F9_0）；總高 178 公分、頭 0.95 倍
  //   招式：先沿用踢腿組（KICKER_KIT，跟 KAI 一樣），他自己的跑步、L、跳 L、第 12 下接好後逐項換掉；J 還沒給
  //   取代下面的舊鬥士二（髒辮），舊的改名 fighter2old 留著
  //   selFile／selGeo（2026-12-14，只在 ?selhi 錄選角影片時用；遊戲裡還是舊模型）：使用者重生的新 RYZEN（character_src/ryzen_v2，Mixamo 只綁出 33 根、大拇指 8 根是 Blender 補的）；肩膀以上 Tripo 原始高模、身體減面重烘焙
  fighter2: { file: RYZEN_OLD ? 'fighter7' : 'fighter7v2', resHands: true, ...(RYZEN_OLD ? {} : { geo: 'assets/fighter7v2/ryzen_game.bin' }), size: 1.78 / 1.85, headScale: 0.95, selFile: 'character_src/ryzen_v2/rigged41.fbx', selGeo: 'character_src/ryzen_v2/select/ryzen_sel.bin', selFace: { mask: 'character_src/ryzen_v2/select/head_nlmask.png', iters: 400 }, slash: 'f2', pick: 'f2nleftturn', pickSeq: [{ clip: 'f2nleftturn', speed: 0.5 }],   /* 2026-12-14 使用者看到揮手那段聳肩：「把它全部動作改成第二個動作放慢一直循環就好」→ 只留 Left Turn、0.5 倍、一直循環（揮手不屑、Standing Idle 不用了） */ pickPosture: { chest: 8, head: 8, up: 6, back: 8 },   /* 2026-12-14 使用者：「肩膀不要一直垂著，站得挺一點」「肩膀幅度只需要一點點挺就好」→ 用輕的那組 */   /* 選角（2026-12-14 使用者「第一個動作完把第二個動作刪除換我現在第一個動作，然後就接我現在第二個動作一直站著」）：揮手不屑 → Left Turn 各播一次 → Standing Idle 一直循環（原本第二段伸展台扭身拿掉） */ ...KICKER_KIT,   // 2026-12-12 使用者：身高 185 → 178、頭 90% → 95%
    // 第 12 下：Armada（2.67 秒）—— 往前一步（0.35）→ 轉身背對、左腳開始抬（cock 0.92）→ 左腳在高處橫掃一大圈（1.10 經過正前方時在對手頭上 1 公尺）
    //   → 往下掃到頭肩高度（hit 1.18）；finAim：整個人轉 -0.7（約 -40°），讓往下掃的那一格正好在正前方、腳尖打在對手頭的位置（2026-12-12 量測）
    //   打中後收招播 1.15 秒（蹲低再轉一圈、站穩在 2.25 秒）；跳＋L：Martelo do Chão（時間點見 F2N_SLAM_SRC）
    // 2026-12-14 使用者：「把 ryzen 的前十一下改成 azra 的雙拳打擊動作」→ 前 11 下用共用的 Punch Combo（左右拳輪流，AZRA 用的那套）、照出拳的角色站近一點打；
    //   第 12 下 Armada、跳＋L 不變（第 12 下開始時退回踢的距離 gap，finAim 照原本量的）；punch11 見 game/combat.js、updateModel
    kick: { ...KICKER_KIT.kick, combo: 'combo', part: 'Hand', hover: false, punch11: true, fin: 'f2nfin', slam: 'f2nslam', finT: { from: 0.35, cock: 0.92, hit: 1.18, wind: 0.5, snap: 0.2, hold: 1.1 },
      finAim: { yaw: -0.7, x: 0, z: -0.65 } },   // z 0.07：改 178 公分後腿變短，往前補約 9 公分（腳尖回到約 1.79）
      // 2026-12-14 前 11 下改出拳後兩人站近（約 1.02，原本踢的距離約 2.0）→ 第 12 下 Armada 腳會穿過對手約 0.6 → 第 12 下開始時身體平滑往後挪（z 0.07 → -0.65，約 0.9）
    // 2026-12-13 使用者給「Run Forward Arc Right」換掉 Sprint：往右轉彎的跑步（整段 0.9 秒剛好一圈循環、身體比 Sprint 直）
    //   原檔髖部朝向一圈轉 38° → yaw 0：每一格都轉回正前方；身體往右傾約 13° 照原檔保留（?runlean=0 扶正、0.5 留一半）
    // 2026-12-14 使用者：「把他換回忍者跑」→ 預設回到 Sprint（低身、往前傾）；?f2run=arc 看 Run Forward Arc Right
    // 2026-12-14 使用者：「跑步不要像駝背，上半身再低一點，但上半身是打直的」→ straight：腰到脖子打成一直線（1＝全直）、lean2：再往前壓幾度（straightBack）；使用者先選「只打直」（lean2 0），後來改要「蹲更低的那個」→ lean2 8（背約 75 度）；?rlean=0 只打直、?rstraight=0 回原本
    run: !/f2run=arc/.test(location.search) ? { clip: 'f2nrun', loop: [0, 0.633], cadence: 0.75, shoulders: -30, arms: -10,
        straight: +((location.search.match(/[?&]rstraight=([\d.]+)/) || [])[1] ?? 1), lean2: +((location.search.match(/[?&]rlean=(-?[\d.]+)/) || [])[1] ?? 8) }
      : { clip: 'f2nrun2', loop: [0, 0.9], blend: 1e-4, yaw: 0, cadence: 0.75, lean: +((location.search.match(/[?&]runlean=([\d.]+)/) || [])[1] ?? 1) },   // cadence 0.75：使用者「跑步腿不要動那麼快」（同踢腿組；KAI 0.65）
      // 跑步：Sprint 一步循環 0.633 秒（第 0 格和 0.633 秒姿勢完全一樣，接縫不跳）；原檔跑步時聳肩（鎖骨比站著高 25～35°）、上臂外張 50～57° → 肩膀太寬（使用者畫線）：鎖骨往下壓 30°、上臂再收 10°
    jabs: { ...KICKER_KIT.jabs, jab1: 'f2nkj', jab2: 'f2nkj', strong: 'f2nL' },   // L：Meia Lua de Compasso（1.73 秒，腳在 1.2 秒掃過正前方）；J 第三段還沒給 → 沿用踢腿組的 Mma Kick
    // J 前兩段（2026-12-12 使用者給 Knee Jab）：J1＝右手直拳（1.0 拉到最後 → 1.26 打到最遠）、J2＝雙手抱頭右膝往上頂（2.15 膝蓋最高、到胸口）
    //   su：起手總共花幾秒（原檔直拳 0.26 秒、膝擊前面有 0.65 秒在調整姿勢，太慢 → 加快）；J1 的 to ＝ J2 的 from，連按時姿勢接得上
    // 2026-12-14 使用者：「讓 RYZEN J 的三段空檔小一點」→ J1 收招 0.17 → 0.07 秒（to 1.5 → 1.40）、J2 起手 0.32 → 0.20、J2 收招 0.28 → 0.13（to 2.5 → 2.35）、
    //   連段中打空不罰（freeChain，同 CORVUS）：J1 打到 → J2 打到約 0.56 → 0.34 秒、J2 → J3 約 0.48 → 0.33 秒；?jgap=old 回原本
    jabT: JGAP_OLD ? { jab1: { from: 1.0, hits: [1.26], to: 1.5, su: 0.18 }, jab2: { from: 1.5, hits: [2.15], to: 2.5, su: 0.32 } }
      : { jab1: { from: 1.0, hits: [1.26], to: 1.40, su: 0.18, freeChain: true },
          jab2: { from: 1.5, hits: [2.15], to: 2.35, su: 0.20, freeChain: true } },
    fist: 'blade',   // 手：繃直的手刀（2026-12-12 照原畫的氣質：一樣有力，但不像握拳那麼街頭；見 A.fist）
    crotch: { a: 0.3, shin: 1, x: [0.02, 0.07], y: [0.15, 0.25, 0.5, 0.58] },   // 褲襠權重修正（ryzenCloth.js fixRyzenCrotch：小腿的權重移到大腿、腿的權重 30% 給髖骨）；2026-12-14 新模型換回忍者跑（大跨步）也會把褲襠拉成一片 → 新舊模型都套
    ...(RYZEN_OLD ? {
    cloth: { strip: { x: [-0.096, 0.054], y: [0.12, 0.6], z: 0.035, top: 0.44 } } } : { cloth: { strip: !/[?&]strip=on\b/.test(location.search) ? false : { tag: true, top: +(location.search.match(/striptop=([\d.]+)/) || [])[1] || 0.5 } } }),   // 新模型：垂片照模型檔裡的標記（2026-12-14，見 ryzenCloth.js）；還沒調好（跑步時一直被推到上限 23 公分）→ 預設關，?strip=on 開來測；top＝從哪個高度以下開始飄（× 身高），?striptop= 試   // 腰帶垂片、褲管飄動（fighters/fighter2/ryzenCloth.js）：垂片在哪（髖部中心為原點、× 身高：x 往左、z 往前、y 腳底＝0）、top＝從哪個高度以下開始飄
    tail: RYZEN_OLD ? { file: 'assets/fighter7/ponytail.glb', rot: 0, len: 1.75, thick: 0.75, rise: 5, turn: [0.1, 0.4] } : RYZEN_TAIL,   // 長馬尾（fighters/fighter2/ryzenTail.js）：2026-12-12 照原畫綁頭頂、先往上翹再往後彎下來；rot 0＝木簪左右橫插；len＝長度 × 髮髻到髖骨（原畫：往上約一個頭、彎過去、髮尾垂到肩膀）；thick＝粗細倍數（加長不要跟著變粗）；rise＝根部往後傾幾度；turn＝沿著頭髮從哪裡開始彎、到哪裡朝下
    // selTail（2026-12-14 新 RYZEN 選角模型，使用者畫紅線＋「接太高」「做細一點，看起來要很靈巧」）：根部在後腦橫著的髮髻、只往上往後翹一點，
    //   約四分之一長度內彎到朝下，中段稍微往背靠，髮尾在腰帶高度往後甩；粗細約原本的六成
    selTail: RYZEN_TAIL,
    jabLeg: { jab1: { amp: 0 }, jab2: { amp: 0 } },   // 照原檔大小、不套攻擊誇大（1.35 倍會讓膝擊時雙手舉過頭、身體往後仰）
    win: { strong: { start: 0.6, charge: 1.0, lead: 0.02 } } },   // L 蓄力：從蹲最低（0.6）慢慢轉身、停在背對對手（1.0）；放開＝打中（遊戲規則），動作直接接到腳掃到正前方（1.18），停格時腳在對手身上
  fighter2old: { file: 'fighter4', size: 1.80 / 1.85, slash: 'f2', ...KICKER_KIT,   // 新動作（2026-12-08 使用者）逐項換掉踢腿組；還沒換的先沿用
    kick: { combo: 'f2zcombo', fin: 'f2zpunch', slam: 'f2zslam', part: 'Hand', hover: false, zombie: { hang: 38, hips: 6, spine: 7, head: 16, nod: 18, flop: 35, knee: 45, drop: 0.12, side: 0.04 }, both: { cut: [0.25, 0.72], hit: 0.47 },   // 12 連擊：前 11 下 Zombie Punching (1)、第 12 下 Zombie Punching（用拳，找手的命中時間、不浮空）
      finT: { from: 0.8, cock: 1.25, hit: 1.55, wind: 0.42, snap: 0.22, hold: 0.7 },
      finAim: { yaw: -0.524, x: 0, z: 0.13 } },   // 第 12 拳：原檔拳頭往旁邊偏 30°、打不到 → 轉 -30°、往前 13 公分（2026-12-08 量測）
    idle: { clip: 'f2zidle', loop: [0, 2.3] },   // 平常姿勢：Zombie Transition 開頭 2.3 秒（駝背站著、幾乎不動）循環；之後是換姿勢的動作，不用
    run: { clip: 'f2zrun', cadence: 0.75 },   // 跑步：Zombie Running 整段循環，沒有轉身動作；步頻 0.75（同之前「腿不用動那麼快」）
    jabs: { jab1: 'f2zatk', jab2: ['f2zatk', 'mirror'], jab3: 'f2zkick', strong: 'f2zpunch' },
    win: { strong: { start: 0.8, charge: 1.25, lead: 0.02 } } },   // L：從 0.8 秒開始往後拉，蓄力停在右手拉到最後、身體蹲最低（1.25 秒）；放開直接接到出拳打到（1.55 秒）   // J：Zombie Attack 左右各一下，第三段 Zombie Kicking；L：Zombie Punching
  // 鬥士三（2026-12-12 使用者）：橘色刺蝟頭、金墨鏡、SUMO77 短褲疊超寬牛仔褲（Tripo → Mixamo，模型檔 fighter5，材質名 F6_0）；總高 180 公分（含頭髮）；踢腿組＋金色刀光（slash 'f3' = 鬥士二改紫色前的亮黃金）
  fighter3: { file: 'fighter5', resHands: true, size: 1.68 / 1.85, selGeo: 'character_src/fighter5/select/kai_sel.bin', slash: 'f3', pick: 'f3dance', pickSeq: [{ clip: 'f3dance' }],   // 2026-12-13 使用者：「kai 選角動畫改成這個跳舞，跳完就重新循環，她的選角就是一直跳舞」（原本 f3pick 只跳 4 秒接站姿）
  ...KICKER_KIT,   // KAI：總高 168 公分（2026-12-12 使用者「他只有 168」；原本 180）
    run: { ...KICKER_KIT.run, cadence: 0.65 }, jabLeg: { jab1: { amp: 0, cap: 1.15, clear: 0.24 }, jab2: { amp: 0, cap: 1.15, clear: 0.24 } },   // 2026-12-12 使用者試玩：「跑步腿可以動慢一點點」（步頻 0.75 → 0.65）；「J 前兩段腿踢太高，動作可以小一點」→ 不放大＋限高，使用者從頭／肩膀／胸口三種選了胸口（cap 1.15，腳踝約在對手胸口）
    kick: { ...KICKER_KIT.kick, finAim: { yaw: -0.585, x: 1.31, z: -0.15 }, freeze: true,   // z：-0.26 → -0.15（2026-12-12 KAI 縮成 168 公分、腳變短，往前補 0.14 公尺，腳尖回到約 1.86）
      finT: { from: 0.13, cock: 0.24, creep: 0.01, hit: 0.62, wind: 0.30, pause: 0.12, snap: 0.15, hold: 0.7 } } },   // 第 12 腳的節奏（2026-12-12 使用者「像踢球先往後蓄力再用力踢」）：量過 Drop Kick 原檔腳在 0.24 秒拉到最後面（原本 cock 0.40 其實已經往前擺）→ 0.30 秒拉到底、停 0.12 秒、0.15 秒越踢越快打中（總蓄力仍 0.42 秒，跟特寫鏡頭同步）   // 第 12 腳依鬥士三身材重量（2026-12-12：原本偏左 5° → 轉正；往後 0.17，腳尖停在對手胸口表面、不穿進去）；freeze：最後一擊定格時停在打中那一格（不然收招的腿會在定格中落進對手腰部），定格結束才接著收招
  // 鬥士四（2026-12-12 使用者）：黑白前衛、白金寸頭、黑刺毛領、前臂巨大圓筒護套各垂兩條皮帶、前後白圍裙、黑燈籠褲（Tripo → Mixamo，模型檔 fighter6，材質名 F7_0）；總高 190 公分
  //   招式還沒接（先用共用的拳）：J＝Quad Punch 兩拳×2＋Hook、L＝Smash、跑＝Standing Run Forward、12 連擊第 12 下＝Run Jump Attack（動作檔 assets/f4_*.fbx）
  fighter4: { file: 'fighter6', size: 1.90 / 1.85, headScale: 0.9, geo: 'assets/fighter6/f7_geo.bin', slash: /f4col=off/.test(location.search) ? null : 'f4', pick: 'f4pick', pickSeq: [{ clip: 'f4idle0' }, { clip: 'f4pick', from: 0.45 }],   // pickSeq：2026-12-13 使用者「Idle 接在 CORVUS 現在的動作前面，組成完整的一套」；站姿端詳從 0.45 秒開始（開頭會彈手）   // slash：黑＋咖啡色、細白邊的刀光（fx/slashvfx.js 的 SLASH_BUILD.f4）   // geo：Blender 把前後圍裙從褲子上切開、底下那層塗黑後的網格（2026-12-13，換掉 FBX 裡的網格，骨架不動）
      // headScale：頭縮成 0.9 倍（2026-12-12 使用者「頭調小 10%」；身體不變，頭頂低約 2 公分）
    run: { clip: 'f4run', cadence: 1, arms: 15 },   // 跑步：Standing Run Forward 整段循環（0.87 秒），沒有轉身動作；arms：手臂往外張 15°（手垂在身側，前臂的大護套會陷進燈籠褲；試過 12° 剛好離開、20° 太張）
    jabs: { jab1: 'f4quad', jab2: 'f4quad', jab3: 'f4j3', strong: 'f4cross' },
    // J 三段的時間（原檔秒數；2026-12-12 使用者）：from 起手、hits 每一拳打到、to 收回。一段裡打兩拳 → 兩拳都算、每拳傷害減半
    //   J1＝Quad Punch 前兩拳（左、右）、J2＝後兩拳（左、右），照原檔速度（一段約 0.4 秒；J1 的 to ＝ J2 的 from，連按時姿勢接得上）
    //   J3＝Knee Jabs To Uppercut：蹲低 → 0.77 秒右上勾拳（手最往前、到下巴高度）；su：起手總共花幾秒（蹲下那段加快約 2 倍，上勾拳照原速）
    // noLean：打中時不往前傾、不貼上去（2026-12-12 使用者：前兩段身體不自然前後擺、手短打不到沒關係；第三段那一下很卡）
    // smooth：動畫時間直接由招式時間換算（jabClipT）；freeChain：已經按了下一段就不加打空的破綻（2026-12-13 使用者：「連段中不罰」，見 game/combat.js recTime）
    // glide：J3 從出招到打中後 0.25 秒平順滑 0.62 公尺（＝原本開頭那一推的距離：速度 2.5 ÷ 地面阻力 4），取代開頭一推
    jabT: { jab1: { from: 0.25, hits: [0.40, 0.57], to: 0.67, noLean: true, smooth: true, freeChain: true },
            // 2026-12-13 使用者「前兩段跟第三段間隔變小，不然很容易被斷招」：J2 最後一拳 → J3 打到原本 0.44 秒、J2 硬直只有 0.28 秒 → 對手能還手
            //   J2 收招縮到 0.05 秒（to 1.15 → 1.09）、J3 從起手中段開始（from 0.25 → 0.50，速度不變約 ×2）→ 0.25 秒，在硬直內（?jgap=old 回原本）
            jab2: { from: 0.67, hits: [0.77, 0.97], to: JGAP_OLD ? 1.15 : 1.09, noLean: true, smooth: true, freeChain: true },
            jab3: { from: JGAP_OLD ? 0.25 : 0.50, hits: [0.77], to: 1.25, su: JGAP_OLD ? 0.26 : 0.13, v0: 3, noLean: true, smooth: true, glide: 0.62, glideAfter: JGAP_OLD ? 0.25 : 0.12 } },   // v0：起手一開始 3 倍（蹲下快）、慢慢降到上勾拳接近原速（見 jabClipT）
    // L：Cross Punch（2026-12-13）：0.2 秒開始往後扭、0.53 秒扭到最底（右手拉到頭後面、身體轉最多、蹲低）→ 蓄力停在這；放開直接接到 0.88（0.90 秒右拳伸到最遠＝打中）
    //   蓄力點 0.53 秒：2026-12-13 使用者看定格圖選的（候選 0.47／0.53／0.60）
    win: { strong: { start: 0.2, charge: 0.53, lead: 0.02 } },
    // 第 12 下（2026-12-13 使用者「改成跟 J 第三段一樣，動作可以大一點」）：膝擊接上勾拳（f4j3）—— 0.25 秒開始蹲 → 0.53 秒蹲最低（蓄力停這）→ 0.77 秒上勾拳打到
    //   wind：蓄力 0.42 秒（跟共用終結技一樣）、snap：0.12 秒灌出去；放大＝終結技本來就有的上半身 ×2.2 和整個人扭轉帶動（?fin=old 回共用的勾拳）
    // 出拳帶動（2026-12-13 使用者「用拳頭攻擊的動作都做大，現在看起來都只是手在動，要用髖部帶動胸椎到手整個一起」）：見 punchDrive
    //   sides：這一段每一拳是哪隻手（-1 左、+1 右）；hip／spine：髖部、胸椎轉多少；lean：出拳時上半身往前壓；fwd：重心往前送；drop：蓄力時坐低；coil：出拳前先往反方向扭多少（?drive=off 對照）
    //   2026-12-13 使用者：「J 前兩段現在太短了，揮拳看起來打到人很不合理。可以讓他揮拳段做大一點，往前」（量：手只伸到 0.5 公尺，判定最遠 1.8 公尺就算打到）
    //   → F4_J12：身體往前送、前傾都加大；hold：兩段之間不回正（整串一直壓在前面，不會前後晃）；reach：出拳那隻手伸直、伸到對手身上（見 reachPunch；?jreach=old 回原本）
    drive: { jab1: { sides: [-1, 1], hip: 0.85, spine: 0.85, drop: 0.035, ...F4_J12 },
             jab2: { sides: [-1, 1], hip: 0.85, spine: 0.85, drop: 0.035, ...F4_J12 },
             jab3: { sides: [1], hip: 1.0, spine: 0.9, lean: 0.12, fwd: 0.08, drop: 0.07, coil: 0.7 },
             strong: { sides: [1], hip: 0.9, spine: 0.8, lean: 0.2, fwd: 0.1, drop: 0.05, coil: 0.6 } },
    fin: /fin=old/.test(location.search) ? null : { clip: 'f4j3', finT: { from: 0.25, cock: 0.53, hit: 0.77, wind: 0.42, snap: 0.12, hold: 0.7 } } } };
export let FOE_MODE = new URLSearchParams(location.search).get('foe');
let P_SPEC = CHAR_SPEC[CHAR_MODE] || null, C_SPEC = new URLSearchParams(location.search).get('view') === 'character' ? null : CHAR_SPEC[FOE_MODE] || null;   // 角色預覽沒有對手，不用讀
// 動作檔對照表。lockY：連上下位移也鎖住（跳躍、下墜、爬上來的高度由遊戲物理控制）
const BOW_K = +((location.search.match(/[?&]bow=([\d.]+)/) || [])[1] ?? 2.5);   // RYZEN 鞠躬放大倍率（?bow=1＝原檔）
const RIG_CLIPS = {
  idle:   { file: 'idle' },          // Fighting Idle
  run:    { file: 'run' },           // Running
  jab1:   { file: 'jab1',  impact: 'reach' },   // Punching
  // win：這個動作要播的區段（原檔秒數）：start 起手開始、impact 命中、end 收手；amp：幅度放大的額外倍率
  jab2:   { file: 'jab2',  win: { start: 0.08, impact: 0.5, end: 0.95 }, amp: 1.6 },   // Hook：最大轉身在 0.5 秒
  jab3:   { file: 'jab3',  impact: 'reach' },   // Side Kick
  lunge:  { file: 'lunge', impact: 'reach' },   // Mutant Swiping
  strong: { file: 'strong', impact: 'reach' },  // Uppercut（備用：買來的 Push Punch R 載入失敗時才用）
  air:    { file: 'air',   win: { start: 0.28, impact: 0.48, end: 1.58 }, amp: 1.4, ampLegsOnly: true, lockY: true },   // Hurricane Kick：連續旋轉，播約一圈半
  slam:   { file: 'slam',  custom: true },          // Jump Attack（另外處理，見 buildSlamClip）
  jump:   { file: 'jump',  lockY: true },       // Jumping Up
  roll:   { file: 'roll' },          // Sprinting Forward Roll
  hit:    { file: 'hit' },           // Hit Reaction
  knock:  { file: 'knock', lockY: true },       // Falling Back
  clashL: { file: 'clash_l', impact: 'reach' }, // Left Hook：集滿演出的左拳（A）
  clashR: { file: 'clash_r', impact: 'reach' }, // Hook Punch：集滿演出的右拳（D）
  combo:  { file: 'clash_combo' },              // Punch Combo：集滿演出的前 11 拳（一整段連續動作）
  hitL:   { file: 'hit_light' },                // Hit To Body：被 D 的前兩段打中，稍微後退
  hitH:   { file: 'hit_heavy' },                // Head Hit：集滿演出中被連打，幅度較大
  launch: { file: 'launch', lockY: true },      // Flying Back Death：被打飛
  pull:   { file: 'pull' },
  taunt:  { file: 'taunt' },                     // Silly Dancing：空白鍵嘲諷                      // Sumo High Pull：開場落地後蹲低站穩
  climb:  { file: 'climb', keepRoot: true },     // Freehang Climb：保留身體往上、往前的位移
  parry:  { file: 'parry' },                     // Inward Block：彈反時手臂往內撥開
  block:  { file: 'character' },                 // Body Block（附在 X Bot 的檔案裡）：彈反時雙臂擋在身前
  // stand：原檔站姿的髖部高度（公分）。這三個檔是用比較高的 Mixamo 人偶匯出的（約 139.5，平常的動作檔較矮），載入時換算成一樣的比例，不然整個人會被抬高
  f2kick: { file: 'f2_kick', stand: 139.5 },     // 鬥士二 12 連擊的前 11 下：Kicking（跳起的左、右前踢，循環）
  f2fin:  { file: 'f2_dropkick', stand: 139.5 },               // 鬥士二 12 連擊的第 12 下：Goalkeeper Drop Kick
  f2flip: { file: 'f2_flipkick', custom: FLIP_SRC, stand: 139.5 },
  f2sprint: { file: 'f2_sprint', stand: 139.5 },
  f2round:  { file: 'f2_roundhouse', stand: 139.5 },            // 鬥士二 J 第一、二段：Roundhouse Kick（右腳；第二段用左右相反版）
  f2mma:    { file: 'f2_mma', stand: 139.5 },                   // 鬥士二 J 第三段：Mma Kick
  f2zatk:   { file: 'f2_zattack', stand: 54.3 },               // 新鬥士二 J 第一、二段：Zombie Attack（第二段用左右相反版；用新鬥士二的骨架匯出，站姿髖高 54.3）
  f2zkick:  { file: 'f2_zkick', stand: 54.3 },                 // 新鬥士二 J 第三段：Zombie Kicking
  f2zpunch: { file: 'f2_zpunch', stand: 54.3 },                // 新鬥士二 L（重擊）：Zombie Punching，也是 12 連擊第 12 下
  f2zcombo: { file: 'f2_zcombo', stand: 54.3 },                // 新鬥士二 12 連擊前 11 下：Zombie Punching (1)（只有右拳：接上左右相反版變成右、左兩拳循環）
  f2zrun:   { file: 'f2_zrun', stand: 54.3 },                  // 新鬥士二跑步：Zombie Running
  f2zidle:  { file: 'f2_zidle', stand: 54.3 },                 // 新鬥士二平常姿勢：Zombie Transition
  f2zslam:  { file: 'f2_zslam', custom: { start: 0.45, apex: 0.95, impact: 1.38, end: 2.3 }, stand: 54.3 },   // 新鬥士二跳＋L：Zombie Attack (1)（0.95 秒撐到最高 → 1.38 秒往下砸到最低）
  f4quad:   { file: 'f4_quadpunch', stand: 0.59 },             // 鬥士四 J 第一、二段：Quad Punch（左右左右四拳；stand＝這個檔骨架的髖部高度，公尺）
  f4j3:     { file: 'f4_j3', stand: 0.63, center: true },      // 鬥士四 J 第三段：Knee Jabs To Uppercut（用鬥士四自己的骨架匯出；center：髖部水平位置對齊待機，見下面）
  f4cross:  { file: 'f4_cross', stand: 0.651 },                // 鬥士四 L：Cross Punch（1.57 秒；用腿比較長的 Mixamo 人偶匯出，站直髖高 0.651，2026-12-13 在 Blender 量骨架）
  // 選角亮相（2026-12-13 使用者）：三個檔都是用同一個 Mixamo 人偶匯出（33 根骨頭、沒有手指，站直髖高 0.651 公尺）
  f1pick:   { file: 'f1_pick', stand: 0.651 },                 // BULK：Standing Taunt Battlecry（3.63 秒）
  f4pick:   { file: 'f4_pick', stand: 0.651 },                 // CORVUS：Standing Idle 03 Examine（3.6 秒）—— 也是四隻角色亮相完之後共用的站姿（PICK_IDLE）
  // boost（2026-12-13 使用者「放大鞠躬」）：原檔鞠躬很含蓄（脊椎三節加起來才 14°、主要只是低頭 18°）→ 脊椎相對第一格的轉動放大 BOW_K 倍
  f2npick:  { file: 'f2n_pick', stand: 0.651, boost: { bones: /Spine\d?\.quaternion$/, k: BOW_K } },   // RYZEN：Quick Formal Bow（6.87 秒）
  f3pick:   { file: 'f3_pick', stand: 0.651 },                 // KAI：Hip Hop Dancing（舊的，2026-12-13 換成 f3dance）
  f3dance:  { file: 'f3_dance', stand: 0.651 },                // KAI 選角（2026-12-13 使用者換）：另一段 Hip Hop Dancing，整段一直循環
  f4idle0:  { file: 'f4_idle0', stand: 0.651 },                // CORVUS 選角前半（2026-12-13 使用者）：Idle → 接 f4pick（站姿端詳）組成一套循環
  resclap:  { file: 'res_clap', stand: 0.651 },               // 結算畫面贏家：Clapping（2.27 秒，2026-12-14 使用者給）
  ressad:   { file: 'res_sad', stand: 0.651 },                // 結算畫面輸家：Sad Idle（4.47 秒）
  f5crouch: { file: 'f5_crouch', stand: 0.651 },               // AZRA 選角開場（2026-12-13 使用者）：Crouched To Standing 播一次 → 接 f5bounce
  f5bounce: { file: 'f5_bounce', stand: 0.651 },               // AZRA 選角：Bouncing Fight Idle 一直循環
  f2ndismiss: { file: 'f2n_dismiss', stand: 0.651 },           // RYZEN 選角（2026-12-13 使用者）：Dismissing Gesture → 接 f2ncatwalk，整套循環
  f2ncatwalk: { file: 'f2n_catwalk', stand: 0.651 },           // RYZEN 選角：Catwalk Idle To Twist R（2026-12-14 不用了，換成 f2nleftturn）
  f2nleftturn: { file: 'f2n_leftturn', stand: 63.74 },         // stand 是 0.6374 公尺 ×100：這兩個檔的單位是其他動作檔的 100 倍（匯出設定不同）； RYZEN 選角（2026-12-14 使用者）：Left Turn（2.2 秒，頭和上身往左轉再轉回來，腳不動）→ 接 f2nstandidle
  f2nstandidle: { file: 'f2n_standidle', stand: 63.74 },       // 單位同上 ×100； RYZEN 選角：Standing Idle 一直循環（3.5 秒）
  f4run:    { file: 'f4_run', stand: 0.59 },                   // 鬥士四跑步：Standing Run Forward
  f2nrun2:  { file: 'f2n_run2', stand: 0.651 },                // RYZEN 跑步（2026-12-13 換）：Run Forward Arc Right（0.9 秒一圈）
  f2nrun:   { file: 'f2n_run', stand: 0.63 },                  // RYZEN 跑步：Sprint（動作檔骨架的髖部高度 0.63 公尺）
  f2nL:     { file: 'f2n_meialua', stand: 0.63 },              // RYZEN L：Meia Lua de Compasso
  f2nfin:   { file: 'f2n_finisher', stand: 0.63 },             // RYZEN 第 12 下：Armada
  f2nslam:  { file: 'f2n_slam', custom: F2N_SLAM_SRC, stand: 0.6411 },
  f2nkj:    { file: 'f2n_kneejab', stand: 0.63 },   // RYZEN 的 J 前兩段（Knee Jab，2.5 秒）：1.26 秒右拳、2.15 秒抱頭右膝   // RYZEN 跳＋L：Martelo do Chão（空中段髖部固定，砸地前接回原本的下蹲）
  f2strong: { file: 'f2_strong', stand: 139.5 },                // 鬥士二 L（重擊）：Kicking (1)（蹲低 → 跳起右腳踢 → 落地蹲低）               // 鬥士二的跑步：Sprint Turn（衝刺中往左轉約 50°，1 秒） // 鬥士二的跳＋L：Flip Kick（後空翻踢，處理方式同 Jump Attack）
};
for (const s of ['L', 'R']) for (const [cc, mx] of [['Thumb', 'Thumb'], ['Index', 'Index'], ['Mid', 'Middle'], ['Ring', 'Ring'], ['Pinky', 'Pinky']])
  for (let i = 1; i <= 3; i++) CC_TO_MIXAMO[`${s}_${cc}${i}`] = `${s === 'L' ? 'Left' : 'Right'}Hand${mx}${i}`;


// 連踢停在空中：Kicking 原本每踢一輪就跳起、落地；循環時改成升到半空後一直浮著（只改髖部高度，腳的動作不變）
//   0.3→0.6 秒升起、之後停在 HOVER 高度，1.3→1.6 秒才落回去（循環在 0.6～1.2 秒之間，所以連踢時一直浮著）
const HOVER = 0.18;   // 浮起的高度（相對站姿髖部高度的比例，約 25 公分）
// 兩段動作接起來（同樣的骨頭軌道，第二段時間往後推）
function joinClips(a, b, name) {
  const tracks = [];
  for (const ta of a.tracks) {
    const tb = b.tracks.find(t => t.name === ta.name); if (!tb) { tracks.push(ta.clone()); continue; }
    const n = ta.getValueSize(), times = new Float32Array(ta.times.length + tb.times.length), values = new Float32Array(ta.values.length + tb.values.length);
    times.set(ta.times); times.set(tb.times.map(t => t + a.duration + 1e-4), ta.times.length);
    values.set(ta.values); values.set(tb.values, ta.values.length);
    tracks.push(new ta.constructor(ta.name, times, values));
  }
  return new THREE.AnimationClip(name, a.duration + b.duration, tracks);
}
// 幾段動作依序接起來，每段的最後 B 秒慢慢融合到下一段的第一格（接縫不會跳）；四元數用線性內插再正規化
function seqClip(pieces, name, B = 0.12, fps = 30) {
  const total = pieces.reduce((a, c) => a + c.duration, 0), N = Math.round(total * fps);
  const tracks = pieces[0].tracks.map(tr0 => {
    const its = pieces.map(c => { const tr = c.tracks.find(t => t.name === tr0.name) || tr0; return tr.createInterpolant(); });
    const n = tr0.getValueSize(), isQ = /quaternion$/.test(tr0.name), times = new Float32Array(N + 1), vals = new Float32Array((N + 1) * n);
    for (let i = 0; i <= N; i++) {
      let t = i / fps, k = 0; while (k < pieces.length - 1 && t > pieces[k].duration) { t -= pieces[k].duration; k++; }
      const a = its[k].evaluate(Math.min(t, pieces[k].duration)).slice(0, n), left = pieces[k].duration - t;
      if (k < pieces.length - 1 && left < B) {
        const b = its[k + 1].evaluate(0).slice(0, n), w0 = 1 - left / B, w = w0 * w0 * (3 - 2 * w0);
        let dot = 0; if (isQ) for (let j = 0; j < 4; j++) dot += a[j] * b[j];
        for (let j = 0; j < n; j++) a[j] = a[j] * (1 - w) + (isQ && dot < 0 ? -b[j] : b[j]) * w;
        if (isQ) { const l = Math.hypot(a[0], a[1], a[2], a[3]) || 1; for (let j = 0; j < 4; j++) a[j] /= l; }
      }
      times[i] = i / fps; vals.set(a, i * n);
    }
    return new (tr0.constructor)(tr0.name, times, vals);
  });
  return new THREE.AnimationClip(name, total, tracks);
}
// 幾段動作依序接起來，相鄰兩段重疊 O 秒、重疊時兩段都照常播（交叉淡入）：前一拳收手的同時下一拳已經在蓄力，不會停一下再動
//   （2026-12-14 使用者：BULK 12 連擊「每一下肩看起來很卡」→ seqClip 是融合到下一段「停住的第一格」，收手變慢、接縫突然加速、蓄力又從零開始）
function xfadeSeq(pieces, name, O, fps = 30) {
  const starts = []; let s0 = 0; for (const c of pieces) { starts.push(s0); s0 += c.duration - O; }
  const total = s0 + O, N = Math.round(total * fps);
  const tracks = pieces[0].tracks.map(tr0 => {
    const its = pieces.map(c => (c.tracks.find(t => t.name === tr0.name) || tr0).createInterpolant());
    const n = tr0.getValueSize(), isQ = /quaternion$/.test(tr0.name), times = new Float32Array(N + 1), vals = new Float32Array((N + 1) * n);
    for (let i = 0; i <= N; i++) {
      const t = i / fps; let k = 0; while (k < pieces.length - 1 && t >= starts[k + 1]) k++;
      const a = its[k].evaluate(Math.min(t - starts[k], pieces[k].duration)).slice(0, n);
      if (k > 0 && t - starts[k] < O) {                                   // 還在和前一段重疊：兩段都在動，慢慢從前一段換到這一段
        const p = its[k - 1].evaluate(Math.min(t - starts[k - 1], pieces[k - 1].duration)).slice(0, n), w0 = (t - starts[k]) / O, w = w0 * w0 * (3 - 2 * w0);
        let dot = 0; if (isQ) for (let j = 0; j < 4; j++) dot += a[j] * p[j];
        for (let j = 0; j < n; j++) a[j] = p[j] * (1 - w) + (isQ && dot < 0 ? -a[j] : a[j]) * w;
        if (isQ) { const l = Math.hypot(a[0], a[1], a[2], a[3]) || 1; for (let j = 0; j < 4; j++) a[j] /= l; }
      }
      times[i] = t; vals.set(a, i * n);
    }
    return new (tr0.constructor)(tr0.name, times, vals);
  });
  return new THREE.AnimationClip(name, total, tracks);
}
// 動作裡某幾根骨頭的轉動「晃小一點」：每一格都往這段動作的平均姿勢拉回去，只留 k 倍的晃動（姿勢大方向不變）
//   （2026-12-14 使用者：BULK 的 J「不要那麼像殭屍，身體跟頭的晃動不要那麼大」）
function dampClip(c, bones, k) {
  const ref = new THREE.Quaternion(), q = new THREE.Quaternion();
  for (const tr of c.tracks) {
    const m = tr.name.match(/^mixamorig(\w+)\.quaternion$/); if (!m || !bones.includes(m[1])) continue;
    const v = tr.values, n = v.length / 4, mean = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) { const sg = v[i * 4] * v[0] + v[i * 4 + 1] * v[1] + v[i * 4 + 2] * v[2] + v[i * 4 + 3] * v[3] < 0 ? -1 : 1; for (let j = 0; j < 4; j++) mean[j] += sg * v[i * 4 + j]; }
    ref.set(mean[0], mean[1], mean[2], mean[3]).normalize();
    const out = new Float32Array(v.length);
    for (let i = 0; i < n; i++) { q.fromArray(v, i * 4); q.copy(ref.clone().slerp(q, k)); q.toArray(out, i * 4); }
    tr.values = out;
  }
}
// 左右對稱化：身體（髖、腰、胸、脖子、頭）往「自己的左右相反版」拉近，只留 k 倍的左右扭動（前後的動作不變）
//   左右相反接著打的動作（右拳 → 左拳）身體不會從一邊整個扭到另一邊；用在 BULK 12 連擊、J 一二段（2026-12-14：量到換手時胸口一格轉 77～93 度）
const TORSO = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'];
function symClip(c, bones, k) {
  const m = mirrorClip(c, c.name + '_m'), u = 0.5 + 0.5 * k, a = new THREE.Quaternion(), b = new THREE.Quaternion();
  for (const tr of c.tracks) {
    const mt = tr.name.match(/^mixamorig(\w+)\.(quaternion|position)$/); if (!mt || !bones.includes(mt[1])) continue;
    const tm = m.tracks.find(t => t.name === tr.name); if (!tm || tm.values.length !== tr.values.length) continue;
    const v = tr.values, w = tm.values, out = new Float32Array(v.length);
    if (mt[2] === 'quaternion') for (let i = 0; i < v.length; i += 4) { a.fromArray(w, i); b.fromArray(v, i); a.slerp(b, u).toArray(out, i); }
    else for (let i = 0; i < v.length; i++) out[i] = w[i] * (1 - u) + v[i] * u;
    tr.values = out;
  }
}
// 殭屍跳＋L（2026-12-08 使用者選 B「身體歪斜、不對稱」）：左手整段垂著跟著身體甩、身體與頭往左歪、落地時左膝軟掉往下沉
//   全部是在原本 Zombie Attack (1) 上疊加的骨頭旋轉；角度方向用休息姿勢把「角色空間的軸」換到每根骨頭自己的座標
function zombieSlam(c, base, Z, T) {
  base.updateMatrixWorld(true);
  const rq = new THREE.Quaternion(); base.getWorldQuaternion(rq);
  const axis = (bone, v) => { const b = base.getObjectByName('mixamorig' + bone); if (!b) return null; const q = new THREE.Quaternion(); b.getWorldQuaternion(q); return v.clone().applyQuaternion(rq).applyQuaternion(q.invert()).normalize(); };
  const FWD = new THREE.Vector3(0, 0, 1), SIDE = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0);
  const ss = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  const D = c.duration, imp = T.impact;
  const lean = t => ss(t / 0.35) * (1 - 0.5 * ss((t - imp - 0.35) / 0.5));                     // 歪：起跳就歪，落地後回一半
  const buck = t => { const u = t - imp; return u < 0 ? 0 : ss(u / 0.08) * (1 - ss((u - 0.25) / 0.45)); };   // 落地腿軟：很快沉下去，再慢慢撐起來
  const flop = t => { const u = t - imp; return u < 0 ? 0 : Math.exp(-u * 4) * Math.sin(u * 15); };          // 落地後垂著的手甩兩下
  const hang = t => ss(t / 0.15) * (1 - ss((t - (D - 0.3)) / 0.3));                               // 左手垂下的比例（頭尾融合回原動作）
  const rot = { // 骨頭: [[角色空間軸, 角度(度), 曲線]...]
    Hips: [[FWD, -Z.hips, lean]],
    Spine: [[FWD, -Z.spine, lean]], Spine1: [[FWD, -Z.spine, lean]], Spine2: [[FWD, -Z.spine, lean]],
    Neck: [[FWD, -Z.head * 0.4, lean]], Head: [[FWD, -Z.head, lean], [SIDE, Z.nod, buck]],
    LeftUpLeg: [[SIDE, -Z.knee * 0.6, buck]], LeftLeg: [[SIDE, Z.knee, buck]],
    RightUpLeg: [[SIDE, -Z.knee * 0.25, buck]], RightLeg: [[SIDE, Z.knee * 0.4, buck]],
  };
  const dq = new THREE.Quaternion(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion();
  const HANG = { LeftForeArm: [SIDE, -12] };                                                     // 垂著的手：肩、手肘用休息姿勢（手肘微彎）；上臂另外算成朝地面垂（見下面）
  const hangQ = bone => { const b = base.getObjectByName('mixamorig' + bone); if (!b) return null; const r = b.quaternion.clone(), h = HANG[bone];
    if (h) { const ax = axis(bone, h[0]); if (ax) r.multiply(new THREE.Quaternion().setFromAxisAngle(ax, h[1] * Math.PI / 180)); } return r; };
  const fps = 30, N = Math.round(D * fps);
  c.tracks = c.tracks.map(tr => {
    const m = /^mixamorig(\w+)\.(quaternion|position)$/.exec(tr.name); if (!m) return tr;
    const bone = m[1], isArm = /^Left(Shoulder|ForeArm|Hand)$/.test(bone);
    if (m[2] === 'position') {
      if (bone !== 'Hips') return tr;
      const it = tr.createInterpolant(), y0 = tr.values[1], times = new Float32Array(N + 1), vals = new Float32Array((N + 1) * 3);
      for (let i = 0; i <= N; i++) { const t = i / fps, v = it.evaluate(t); times[i] = t; vals.set([v[0] + y0 * Z.side * lean(t), v[1] - y0 * Z.drop * buck(t), v[2]], i * 3); }
      return new THREE.VectorKeyframeTrack(tr.name, times, vals);
    }
    const list = (rot[bone] || []).map(([v, deg, fn]) => [axis(bone, v), deg * Math.PI / 180, fn]).filter(x => x[0]);
    if (!list.length && !isArm) return tr;
    const it = tr.createInterpolant(), di = isArm && hangQ(bone), times = new Float32Array(N + 1), vals = new Float32Array((N + 1) * 4);
    for (let i = 0; i <= N; i++) {
      const t = i / fps; q.fromArray(it.evaluate(t));
      if (di) { q2.copy(di); q.slerp(q2, hang(t)); }
      for (const [ax, ang, fn] of list) { dq.setFromAxisAngle(ax, ang * fn(t)); q.multiply(dq); }
      times[i] = t; vals.set(q.toArray(), i * 4);
    }
    return new THREE.QuaternionKeyframeTrack(tr.name, times, vals);
  });
  // 上臂：每一格照身體實際的姿勢算，讓手永遠朝地面垂（身體彎下去時才不會往後翹），落地時再往前甩兩下
  const ai = c.tracks.findIndex(t => t.name === 'mixamorigLeftArm.quaternion'), arm0 = base.getObjectByName('mixamorigLeftArm');
  if (ai >= 0 && arm0) {
    const rig = SkeletonUtils.clone(base), mx = new THREE.AnimationMixer(rig); mx.clipAction(c).play();
    const arm = rig.getObjectByName('mixamorigLeftArm'), rr = new THREE.Quaternion(), pw = new THREE.Quaternion(), w = new THREE.Quaternion();
    rig.updateMatrixWorld(true); rig.getWorldQuaternion(rr);
    const restRel = rq.clone().invert().multiply(arm0.getWorldQuaternion(new THREE.Quaternion()));
    const down = new THREE.Quaternion().setFromAxisAngle(FWD, -Z.hang * Math.PI / 180), sw = new THREE.Quaternion();
    const it = c.tracks[ai].createInterpolant(), times = new Float32Array(N + 1), vals = new Float32Array((N + 1) * 4);
    for (let i = 0; i <= N; i++) {
      const t = i / fps; mx.setTime(t); rig.updateMatrixWorld(true); arm.parent.getWorldQuaternion(pw);
      sw.setFromAxisAngle(SIDE, -Z.flop * Math.PI / 180 * flop(t));
      w.copy(rr).multiply(sw).multiply(down).multiply(restRel);                                   // 想要的上臂世界方向
      q2.copy(pw.invert()).multiply(w);                                                          // 換回上臂自己的旋轉
      q.fromArray(it.evaluate(t)).slerp(q2, hang(t)); times[i] = t; vals.set(q.toArray(), i * 4);
    }
    mx.stopAllAction(); mx.uncacheRoot(rig);
    c.tracks[ai] = new THREE.QuaternionKeyframeTrack(c.tracks[ai].name, times, vals);
  }
  return c;
}
function hoverKick(c) {
  const tr = c.tracks.find(t => /Hips\.position$/.test(t.name)); if (!tr) return c;
  const v = tr.values = Float32Array.from(tr.values), y0 = v[1], top = y0 * (1 + HOVER);
  const ss = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  for (let i = 0; i < tr.times.length; i++) { const t = tr.times[i], w = ss((t - 0.3) / 0.3) * (1 - ss((t - 1.3) / 0.3)); v[i * 3 + 1] = v[i * 3 + 1] * (1 - w) + top * w; }
  return c;
}

// 材質名稱 → 版本、零件種類、貼圖路徑（attachModel 和 ?prewarm 先下載貼圖共用；2026-12-13 從 attachModel 搬出來，內容沒改）
const STRIPE_TEST = new URLSearchParams(location.search).has('stripetest');
let _white = null;
const whiteTex = () => _white || (_white = Object.assign(new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1), { needsUpdate: true }));   // 測試：整片當顏料、不當布料
function matInfo(name) {
  const m = { name };
    // 材質名稱 → 凹凸貼圖和粗糙度貼圖（從 Meshy 原檔取出）。舊版 F1_0～3＝身體、臉、圍兜、帽子；第二版 F2_0～3＝身體、臉、帽子、圍兜
    const mk = /F(10|[1234679])_(\d+)/.exec(m.name || '') || (/^tripo_material/.test(m.name || '') ? [0, '5', '0'] : null), ver = mk ? mk[1] : '1', idx = mk ? +mk[2] : 0;   // F5（tripo_material）＝ 新鬥士二（2026-12-08，模型檔 fighter4）：只有一張貼圖；F6 ＝ 鬥士三（2026-12-12，模型檔 fighter5），同樣只有一張
    // k[1] = 零件種類：0 身體、1 臉、2 圍兜（會晃）、3 其他（帽子、皮革、盔甲…不套皮膚效果）。第三組 F3 = 第二個鬥士：0 身體、1 頭，其餘都是 3
    // 第四組 F4 = 第三個鬥士：0 上半身（衣服＋脖子＋手：5＝衣服但皮膚部分套皮膚效果）、1 褲子、2 頭、3 馬尾
    const k = mk ? [0, (ver === '2' ? [0, 1, 3, 2][idx] : ver === '3' ? (idx === 1 ? 1 : 4) : ver === '4' ? [5, 4, 1, 4][idx] : ver === '5' || ver === '6' || ver === '7' || ver === '9' || ver === '10' ? 5 : idx) + ''] : null;   // 4 = 第二個鬥士的衣服和盔甲（不套第一隻帽子的換色）
    const tp = ver === '10' ? `fighter8/f10_${idx}` : ver === '9' ? `fighter7/f9_${idx}` :   // F10＝角色五（藍紋光頭，2026-12-13，模型檔 fighter8）
       ver === '7' ? `fighter6/f7_${idx}` :   // F9＝新鬥士二 RYZEN（2026-12-12，模型檔 fighter7；F8 留給銅像）
       ver === '6' ? `fighter5/f6_${idx}` :   // F7＝鬥士四（2026-12-12，模型檔 fighter6）
       ver === '5' ? `fighter4/f5_${idx}` : ver === '4' ? `fighter3/f4_${idx}` : ver === '3' ? `fighter2/f3_${idx}` : ver === '2' ? `fighter1v2/f2_${idx}` : `fighter1/f1_${idx}`;
  const at = (m.name || '').indexOf('@');   // 「F6_0@路徑」：選角專用模型的另一組貼圖（swapGeo）
  return { mk, ver, idx, k, tp: at >= 0 ? m.name.slice(at + 1) : tp };
}
function attachModel(f) {
  dropStripe(f);   // 換角色：上一隻的藍紋發光收掉（不然泛光的計數會留著）
  f.sring = null;  // 換角色：上一隻的圓環（掛在舊模型上，跟著舊模型一起拿掉）
  const A = f.alt || null;   // 這個人選的角色（?char= 玩家、?foe= 對手）
  const file = A ? A.file : rigAssets.charFile, CL = A ? A.clips : rigAssets.clips;
  const model = SkeletonUtils.clone(A ? A.base : rigAssets.base);
  model.scale.setScalar(A ? A.scale : rigAssets.scale);
  if (A && A.headScale !== 1) { const hb = model.getObjectByName('mixamorigHead'); if (hb) hb.scale.setScalar(A.headScale); }   // 頭縮小：動作只改旋轉，骨頭的縮放會一直留著
  if (A && A.parts) { attachParts(model, A.parts, F_BONE_REF[A.file]); setupTail(f, model); }
  model.traverse(o => {
    if (!o.isMesh) return;
    if (o.geometry) o.geometry = indexGeo(o.geometry);   // 合併重複頂點（見 indexGeo）：要在下面各種處理之前做，之後的處理都在合併後的模型上
    if (o.isSkinnedMesh) rigidFace(o);
    o.castShadow = true; o.frustumCulled = false;
    const src = Array.isArray(o.material) ? o.material[0] : o.material;
    let mt;
    if (/^fighter/.test(file) && src && (src.map || /@/.test(src.name || ''))) {   // 「@路徑」＝換過網格、貼圖在外部（新 RYZEN 的骨架檔沒有內嵌貼圖）
      let bibMat = null;
      if (!f.f1sh) f1ShadowSetup(f);   // 第一個鬥士：身體、臉、圍兜、帽子各有一張貼圖（一個模型多個材質）；CPU 只輕微染色
      const one = m => { if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
        const { ver, idx, k, tp } = matInfo(m.name);   // 材質名稱 → 版本、零件種類、貼圖路徑（見 matInfo）
        // 金屬度一律 0：Meshy 會把皮革標成半金屬，場景沒有環境反射時會變黑。亮光漆（clearcoat）和絨面光澤（sheen）只開著，實際用多少由著色器依顏色決定
        const x = new THREE.MeshPhysicalMaterial({ map: m.map || null, color: f === cpu ? 0xd8dcf0 : 0xffffff, roughness: 1, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.3, sheen: 1, sheenRoughness: 0.6, sheenColor: 0xffffff });
        x.name = m.name || '';
        if (ver === '5' || ver === '6' || ver === '7' || ver === '9' || ver === '10') { x.map = f1Tex(`${tp}_basecolor`); x.map.colorSpace = THREE.SRGBColorSpace; }   // 新鬥士二：Mixamo 檔內嵌貼圖的路徑壞掉，改讀外部的底色貼圖
        if (k) { x.normalMap = f1Tex(`${tp}_normal`); x.roughnessMap = f1Tex(`${tp}_orm`); x.normalScale.set(1, 1); }
        else x.roughness = 0.62;
        if (ver === '9') x.userData.noBlk = true;
        if (ver === '10' || (STRIPE_TEST && ver === '6')) {   // 角色五：藍色顏料出手時發光（fighters/fighter5/stripes.js）。?stripetest：先拿 KAI 全身皮膚測（新模型還沒綁好時用）
          if (!f.stripe) newStripe(f);
          o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox;   // 模型座標 → 公尺（毛孔大小要用真實尺寸；T 字站姿時高度是 y、z 裡比較長的那個）
          const objM = 1.75 / Math.max(bb.max.y - bb.min.y, bb.max.z - bb.min.z, 1e-6);
          x.userData.paint = { map: ver === '10' ? f1Tex(`${tp}_paint.png`) : whiteTex(),   // png：紅＝顏料、綠＝布料，JPG 會把兩種混在邊緣
          glow: f.stripe.u, col: STRIPE.col, objM };
        }   // RYZEN：壓黑的褲子是布，不要被當成黑皮革上亮光漆（2026-12-12）
        f1Look(x, k ? +k[1] : 0, f);
        if (ver === '6') goldHair(o, x);        // 鬥士三：頭髮稍微調亮金（fighters/fighter3/hair.js）
        if (k && k[1] === '2') bibMat = x;     // 圍兜
        f.mats.push(x); return x; };
      if (file === 'fighter2' && o.isSkinnedMesh) f2PushVest(o);
      o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
      f1Cavity(o.geometry);
      o.receiveShadow = true;               // 自己的影子：帽簷落在臉上、圍兜落在肚子上
      if (bibMat) setupBib(f, o, bibMat);
      if (file === 'fighter2' && o.isSkinnedMesh) setupSkirt(f, o);
      if (file === 'fighter6' && o.isSkinnedMesh) setupF4Cloth(f, o, 'assets/fighter6/f7_0_basecolor.jpg');   // 鬥士四：護套、皮帶、圍裙（fighters/fighter4/cloth.js）
      if (file === 'fighter6' && o.isSkinnedMesh) hideMonocleSpokes(o.geometry);   // 鬥士四：拿掉單片眼鏡裡的 X 支架（fighters/fighter4/monocle.js）
      return;
    } else if (src && src.map) {                  // 有貼圖的角色（道服）：保留貼圖，CPU 整體染一點顏色以便分辨
      src.map.colorSpace = THREE.SRGBColorSpace;
      mt = new THREE.MeshStandardMaterial({ map: src.map, color: f.look.gi ?? 0xffffff, roughness: 0.85 });
    } else {                               // 沒貼圖的 X Bot：用兩種顏色
      const joint = /joint/i.test(o.name) || /joint/i.test((src && src.name) || '');
      mt = new THREE.MeshStandardMaterial({ color: joint ? f.look.bottom : f.look.top, roughness: 0.6 });
    }
    addRim(mt);                            // 輪廓光：道服角色邊緣一圈亮邊（鬥士在 f1Look 裡另有一套）
    o.material = mt; f.mats.push(mt);
  });
  for (const m of f.mats) addRipple(f, m);  // 肌肉衝擊波：被打中時肉凹下去、波紋往外擴散（fx/ripple.js）
  if (A && A.fistMesh) f.fistInfo = makeFist(model);   // 角色五握拳（形狀切換，綁定姿勢時算）
  if (A && A.ringGltf) setupStripeRing(f, model, A.ringGltf, A.ring && A.ring.height);   // 角色五背後的圓環：綁定姿勢時找後頸、背的位置
  if (A && A.tailGltf) setupRyzenTail(f, model, A.tailGltf, { ...A.tail, tint: f === cpu ? 0xd8dcf0 : 0xffffff });   // RYZEN 的長馬尾：綁定姿勢時掛上（要在材質轉換之後，不然會被當成身體套錯貼圖）
  if (A && A.crotch && !/crotch=off/.test(location.search)) fixRyzenCrotch(model, A.crotch);   // RYZEN 褲襠蒙皮權重修正（大跨步時褲襠不再被拉成灰色平面；?crotch=off 對照）；要在褲管飄動之前（飄動用腿的權重）
  if (A && A.cloth && !/cloth=off/.test(location.search)) setupRyzenCloth(f, model, A.cloth);   // RYZEN 前面垂的腰帶布條、褲管飄動（fighters/fighter2/ryzenCloth.js；?cloth=off 對照）
  const pivot = new THREE.Group();          // 繞身體中心轉：移動時轉向前進方向、上升技時旋轉
  pivot.position.y = BODY_Y; model.position.y = -BODY_Y;
  pivot.add(model); f.mesh.add(pivot);
  const mixer = new THREE.AnimationMixer(model), actions = {};
  for (const n in CL) actions[n] = mixer.clipAction(CL[n]);
  f.model = { pivot, model, mixer, actions, cur: null, key: '', yawOff: 0, wasGround: true, airSeq: 0 };
  if (/^fighter1/.test(file)) f.model.pinky = setupPinky(model);   // 第一個鬥士：永遠翹小指
  soleSetup(f, CL.idle);                    // 鞋底貼地：整個人抬到剛好踩在墊子上，並記下鞋底的位置（見 soleSetup）
  if (CL.climb && !CLIMB_FIX_OFF) climbWarpSetup(f, CL.climb).catch(err => console.warn('爬上平台的位置修正沒算出來：', err));
  f.rig.body.visible = false;               // 隱藏方塊人
}

// ---- 爬上平台不穿模（2026-12-12）----
// 問題：爬上來的動作（Mixamo Freehang Climb）是給「很薄的邊緣」用的：掛著時頭和胸口就在邊緣正下方、
//   甩腿上來時腿從邊緣底下掃過去、蹲在邊上時一條腿垂在邊緣裡面。我們的平台有 35 公分厚 → 這些都穿進平台
// 解法（不換動作）：載入後把整段攀爬每隔一小段時間擺一次姿勢，算出「身體要往外、往上挪多少才剛好不碰到平台」，
//   連成一條平滑的曲線（climbWarpSetup）；遊戲裡照動作播到哪裡把身體挪過去，抓著邊緣的手用手臂 IK 留在原處
// ?climbfix=off 關掉（對照用）
const CLIMB_FIX_OFF = new URLSearchParams(location.search).get('climbfix') === 'off';
const CW_GAP = 0.015;                     // 身體和平台之間至少留多少（公尺）
const CW_SLICE = 4;                       // 載入後在背景算：每一格畫面最多算幾毫秒（畫完這一格才算下一段）
const cwNextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
const ARM_RE = [/Left(Arm|ForeArm|Hand)/, /Right(Arm|ForeArm|Hand)/];
const LEG_RE = /(Left|Right)(Leg|Foot|ToeBase|Toe_End)$/;   // 小腿、腳（目前只做標記；身體挪動照樣算進去，剩下的由 climbLegs 的腿部 IK 補）
async function climbWarpSetup(f, clip) {
  const M = f.model, real = M.model, gs = f.mesh.scale.y, T = P.thick;
  // 複製一份模型，照遊戲裡掛邊時的擺法放好：角色群組（放大 gs）→ 身體中心（往下、往平台內 HANG_OFF）→ 模型
  //   群組的原點 = 掛邊點（平台邊緣往外 0.28×CS、高度 LEDGE_Y），群組的 +z = 往平台內
  const model = SkeletonUtils.clone(real), pv = new THREE.Group(), grp = new THREE.Group();
  model.position.set(0, -BODY_Y + (M.soleLift || 0), 0); model.quaternion.identity(); model.scale.copy(real.scale);
  pv.position.set(0, BODY_Y + HANG_OFF.y, HANG_OFF.z); grp.scale.setScalar(gs);
  pv.add(model); grp.add(pv);
  const mx = new THREE.AnimationMixer(model); mx.clipAction(clip).play();
  grp.updateMatrixWorld(true);
  // 取樣的頂點：每個網格最多約 7000 個；記下綁定姿勢的位置、骨頭、權重，和屬於哪一邊的手臂（手抓著邊緣時手臂不算）
  const pts = [];                                            // { m（網格）, b（綁定空間位置）, si, sw, arm: 0 身體 / 1 左手臂 / 2 右手臂 }
  const _b = new THREE.Vector3();
  grp.traverse(o => {
    if (!o.isMesh || !o.geometry || o.userData.noClimb) return;   // 頭髮（RYZEN 的馬尾）不算
    const pos = o.geometry.attributes.position, N = pos.count, step = Math.max(1, Math.floor(N / 7000));
    if (o.isSkinnedMesh) {
      const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight, bones = o.skeleton.bones;
      for (let i = 0; i < N; i += step) {
        _b.fromBufferAttribute(pos, i).applyMatrix4(o.bindMatrix);
        let bw = 0, bn = ''; const ix = [], wt = [];
        for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); ix.push(si.getComponent(i, k)); wt.push(w); if (w > bw) { bw = w; bn = bones[si.getComponent(i, k)].name; } }
        pts.push({ m: o, b: [_b.x, _b.y, _b.z], ix, wt, arm: ARM_RE[0].test(bn) ? 1 : ARM_RE[1].test(bn) ? 2 : 0, hand: /Hand/.test(bn), shin: LEG_RE.test(bn) });
      }
    } else {
      let bn = ''; for (let a = o.parent; a; a = a.parent) if (a.isBone) { bn = a.name; break; }
      for (let i = 0; i < N; i += step) pts.push({ m: o, b: [pos.getX(i), pos.getY(i), pos.getZ(i)], ix: null, wt: null, arm: ARM_RE[0].test(bn) ? 1 : ARM_RE[1].test(bn) ? 2 : 0, hand: /Hand/.test(bn), shin: LEG_RE.test(bn) });
    }
  });
  const bone = n => model.getObjectByName('mixamorig' + n);
  const B = { hand: [bone('LeftHand'), bone('RightHand')], arm: [bone('LeftArm'), bone('RightArm')], fore: [bone('LeftForeArm'), bone('RightForeArm')] };
  if (!B.hand[0] || !B.hand[1] || !B.arm[0] || !B.arm[1] || !B.fore[0] || !B.fore[1]) return;
  // 取樣時間：照「實際經過的時間」取（掛邊 3 秒內每 1/30 秒、爬上來 0.35 秒內每 1/60 秒），換成動作檔的時間
  const samples = [];
  for (let rt = 0; rt <= P.ledgeWait + 1e-6; rt += 1 / 30) samples.push({ rt, ct: ledgeClipTime({ t: rt }) });
  const CD = CLIMB_DUR.up;
  for (let u = 1 / 60; u <= CD + 1e-6; u += 1 / 60) samples.push({ rt: P.ledgeWait + u, ct: 3.6 + 1.8 * (u / CD) });
  const xIn = z => z - 0.28 * CHAR_SCALE, yTop = y => y + LEDGE_Y;   // 群組座標 → 「離平台側面往內多遠」、「比平台表面高多少」
  const NB = 200, YB0 = -1.4, BIN = 0.01, maxX = new Float32Array(NB);
  const WX = Array.from({ length: 31 }, (_, j) => -0.03 * j), WY = Array.from({ length: 46 }, (_, k) => -0.3 + 0.02 * k);   // 往內（負 = 往外）、往上的格點
  const mats = new Map(), _v = new THREE.Vector3(), _m = new THREE.Matrix4();
  let t0 = performance.now(), busy = 0; const tStart = t0;
  for (const sm of samples) {
    mx.setTime(sm.ct); grp.updateMatrixWorld(true);
    mats.clear();
    // 手：手的骨頭離平台表面 0.2 公尺以內、在邊緣附近 → 算「抓著」（1），0.45 公尺以上不算（0）
    const hd = [0, 1].map(i => {
      const h = B.hand[i].getWorldPosition(new THREE.Vector3()), a = B.arm[i].getWorldPosition(new THREE.Vector3()), fo = B.fore[i].getWorldPosition(new THREE.Vector3());
      const yy = yTop(h.y), xx = xIn(h.z), near = xx > -0.35 && xx < 1.6;
      const w = near ? Math.max(0, Math.min(1, (0.45 - yy) / 0.25)) : 0;
      return { h, a, len: a.distanceTo(fo) + fo.distanceTo(h), w: w * w * (3 - 2 * w) };
    });
    maxX.fill(-Infinity);
    let minIn = Infinity;                                    // 在平台範圍內（往內 5 公分以上）最低的點：站上來的那一段用來對齊平台表面
    const handMin = [Infinity, Infinity];                    // 抓著邊緣的手（含手指）在平台範圍內最低的點：手要放到平台表面上
    for (const p of pts) {
      let x = 0, y = 0, z = 0;
      if (p.ix) {
        for (let k = 0; k < 4; k++) {
          const w = p.wt[k]; if (!w) continue;
          const bi = p.ix[k]; let arr = mats.get(p.m); if (!arr) mats.set(p.m, arr = []);   // 每個網格自己的骨頭矩陣（各網格的 boneInverses 可能不同）
          let me = arr[bi];
          if (!me) { _m.multiplyMatrices(p.m.skeleton.bones[bi].matrixWorld, p.m.skeleton.boneInverses[bi]); me = arr[bi] = Float32Array.from(_m.elements); }
          const [bx, by, bz] = p.b;
          x += w * (me[0] * bx + me[4] * by + me[8] * bz + me[12]); y += w * (me[1] * bx + me[5] * by + me[9] * bz + me[13]); z += w * (me[2] * bx + me[6] * by + me[10] * bz + me[14]);
        }
      } else { _v.set(p.b[0], p.b[1], p.b[2]).applyMatrix4(p.m.matrixWorld); x = _v.x; y = _v.y; z = _v.z; }
      const xi = xIn(z), yt = yTop(y);
      if (p.arm && hd[p.arm - 1].w > 0.5) { if (p.hand && xi > -0.03 && yt < handMin[p.arm - 1]) handMin[p.arm - 1] = yt; continue; }   // 抓著邊緣的手臂：手由 IK 放在平台上，不跟著身體挪
      if (xi > 0.05 && yt < minIn) minIn = yt;
      const bi = Math.floor((yt - YB0) / BIN); if (bi >= 0 && bi < NB && xi > maxX[bi]) maxX[bi] = xi;
    }
    if (sm === samples[0]) M.armR = armRadii(pts, mats, B);   // 上臂、前臂的粗細（遊戲裡檢查手臂穿模用）
    // 每個往上挪的量（dy，-0.3 ～ +0.6，每 2 公分一格）各記下：平台厚度範圍內（含 CW_GAP）最靠平台內的點有多深 → 至少要往外挪多少
    sm.mxX = new Float32Array(WY.length);
    for (let k = 0; k < WY.length; k++) {
      const dy = WY[k], b0 = Math.max(0, Math.floor((-T - CW_GAP - dy - YB0) / BIN)), b1 = Math.min(NB - 1, Math.floor((CW_GAP - dy - YB0) / BIN));
      let mxX = -Infinity; for (let b = b0; b <= b1; b++) if (maxX[b] > mxX) mxX = maxX[b];
      sm.mxX[k] = mxX;
    }
    // 手要往上抬多少才會在平台表面上（手原本陷在平台角落裡的話）
    const lift = handMin.map(m => Number.isFinite(m) ? Math.max(0, CW_GAP - m) : 0);
    sm.lL = lift[0]; sm.lR = lift[1];
    sm.hd = hd.map((h, i) => ({ w: h.w, hx: h.h.x - h.a.x, hy: h.h.y + lift[i] - h.a.y, hz: h.h.z - h.a.z, len: h.len }));
    sm.minIn = minIn; sm.wL = hd[0].w; sm.wR = hd[1].w;
    if (performance.now() - t0 > CW_SLICE) { busy += performance.now() - t0; await cwNextFrame(); t0 = performance.now(); grp.updateMatrixWorld(true); }   // 分段算：每一格畫面只算一小段，不要讓畫面卡住
  }
  mx.stopAllAction(); mx.uncacheRoot(model);
  // 整段一起找一條路徑（動態規劃）：每一格的挪動 (dx, dy) 從格點裡選，
  //   花費 = 挪動量 + 穿進平台的深度（很重）+ 抓著邊緣的手搆不到 + 站起來最後一段腳沒踩在平台上；相鄰兩格之間挪動的變化也要花費（不能抖、不能跳）
  const NX = WX.length, NY = WY.length, NS = NX * NY, n = samples.length;
  let prev = new Float32Array(NS), cur = new Float32Array(NS);
  const from = samples.map(() => new Int16Array(NS));
  const nodeCost = (sm, j, k) => {
    const dx = WX[j], dy = WY[k], dt = sm.dt * 30;
    const pen = Math.max(0, dx + sm.mxX[k] + CW_GAP);
    let c = dx * dx + 1.5 * dy * dy + 400 * pen * pen;
    for (const h of sm.hd) if (h.w > 0.5) { const d = Math.hypot(h.hx, h.hy - dy, h.hz - dx), ex = Math.max(0, d - 0.98 * h.len); c += 60 * ex * ex; }
    if (sm.ct >= 4.9 && Number.isFinite(sm.minIn)) c += 30 * (sm.minIn + dy - SOLE_Y) ** 2;
    return c * dt;
  };
  for (let i = 0; i < n; i++) samples[i].dt = i ? samples[i].rt - samples[i - 1].rt : 1 / 30;
  for (let j = 0; j < NX; j++) for (let k = 0; k < NY; k++) prev[j * NY + k] = nodeCost(samples[0], j, k);
  for (let i = 1; i < n; i++) {
    const sm = samples[i], fr = from[i], R = 3, wv = 1 / sm.dt;
    for (let j = 0; j < NX; j++) for (let k = 0; k < NY; k++) {
      let bc = Infinity, bi = 0;
      for (let a = Math.max(0, j - R); a <= Math.min(NX - 1, j + R); a++) for (let b = Math.max(0, k - R); b <= Math.min(NY - 1, k + R); b++) {
        const ddx = WX[j] - WX[a], ddy = WY[k] - WY[b], c = prev[a * NY + b] + (ddx * ddx + ddy * ddy) * wv;
        if (c < bc) { bc = c; bi = a * NY + b; }
      }
      cur[j * NY + k] = bc + nodeCost(sm, j, k); fr[j * NY + k] = bi;
    }
    [prev, cur] = [cur, prev];
    if (performance.now() - t0 > CW_SLICE) { busy += performance.now() - t0; await cwNextFrame(); t0 = performance.now(); }
  }
  let bi = 0; for (let q = 1; q < NS; q++) if (prev[q] < prev[bi]) bi = q;
  for (let i = n - 1; i >= 0; i--) { samples[i].dx = WX[(bi / NY) | 0]; samples[i].dy = WY[bi % NY]; if (i) bi = from[i][bi]; }
  // 再輕輕抹平（格點是 3 公分、2 公分一格，抹掉階梯感）
  const blur = key => { const a0 = samples.map(q => q[key]); for (let i = 0; i < n; i++) { let a = 0, w = 0; for (let q = -2; q <= 2; q++) { const ww = Math.exp(-q * q / 2); a += a0[Math.max(0, Math.min(n - 1, i + q))] * ww; w += ww; } samples[i][key] = a / w; } };
  blur('dx'); blur('dy'); blur('lL'); blur('lR');
  M.warp = Object.fromEntries(['ct', 'dx', 'dy', 'wL', 'wR', 'lL', 'lR'].map(k => [k, Float32Array.from(samples, q => q[k])]));
  M.warpRaw = samples;
  M.warpMs = { busy: Math.round(busy + performance.now() - t0), total: Math.round(performance.now() - tStart) };
}
// 手臂粗細：上臂、前臂的頂點離骨頭中線的距離（取 90%，公尺，已含角色放大）
function armRadii(pts, mats, B) {
  const seg = [[B.arm, B.fore], [B.fore, B.hand]], out = [[], []], a = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3();
  for (const pt of pts) {
    if (!pt.ix || !pt.arm || pt.hand) continue;
    const bn = pt.m.skeleton.bones[pt.ix[pt.wt.indexOf(Math.max(...pt.wt))]].name, k = /ForeArm$/.test(bn) ? 1 : /Arm$/.test(bn) ? 0 : -1;
    if (k < 0) continue;
    let x = 0, y = 0, z = 0; const arr = mats.get(pt.m);
    for (let j = 0; j < 4; j++) { const w = pt.wt[j], me = w && arr && arr[pt.ix[j]]; if (!me) continue; const [bx, by, bz] = pt.b; x += w * (me[0] * bx + me[4] * by + me[8] * bz + me[12]); y += w * (me[1] * bx + me[5] * by + me[9] * bz + me[13]); z += w * (me[2] * bx + me[6] * by + me[10] * bz + me[14]); }
    const side = pt.arm - 1; seg[k][0][side].getWorldPosition(a); seg[k][1][side].getWorldPosition(b);
    p.set(x, y, z); const l = b.clone().sub(a), u = Math.max(0, Math.min(1, p.clone().sub(a).dot(l) / l.lengthSq()));
    out[k].push(p.distanceTo(q.copy(a).addScaledVector(l, u)));
  }
  const pc = arr => { if (!arr.length) return 0.06; arr.sort((m, n) => m - n); return arr[Math.floor(arr.length * 0.9)]; };
  return { up: pc(out[0]), fore: pc(out[1]) };
}
// 遊戲裡：照「爬上來」動作播到哪裡，查出身體要挪多少（在掛邊位置的座標：往平台內、往上，公尺）
function warpAt(W, t) {
  const c = W.ct, n = c.length; if (t <= c[0]) return 0; if (t >= c[n - 1]) return n - 1;
  let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= t) lo = m; else hi = m; }
  return lo + (t - c[lo]) / Math.max(1e-6, c[hi] - c[lo]);
}
const lerpA = (a, u) => { const i = Math.floor(u), j = Math.min(a.length - 1, i + 1), k = u - i; return a[i] + (a[j] - a[i]) * k; };
function climbWarp(f, dt) {
  const M = f.model, W = M.warp;
  let dx = 0, dy = 0, wL = 0, wR = 0, lL = 0, lR = 0;
  const climbing = f.ledge && W && M.cur && M.cur.getClip().name === 'climb';
  if (climbing) {
    const u = warpAt(W, M.cur.time);
    dx = lerpA(W.dx, u); dy = lerpA(W.dy, u); wL = lerpA(W.wL, u); wR = lerpA(W.wR, u); lL = lerpA(W.lL, u); lR = lerpA(W.lR, u);
    if (!f.ledge.climb && f.ledge.t < 0.1) { const g = f.ledge.t / 0.1, e = g * g * (3 - 2 * g); dx *= e; dy *= e; }   // 剛抓到：和移到掛邊位置一樣 0.1 秒淡入（game/movement.js），不要跳一下
    M.wvDone = M.cur.time >= W.ct[W.ct.length - 1] - 0.08;     // 爬到最後了：接下來站上平台的位置已經對準，挪動直接歸零
  } else if (M.wv && !M.wvDone) {                           // 中途放手、被震下：挪動在 0.12 秒內收回（不要瞬間跳回去）
    const k = Math.min(1, dt / 0.12); dx = M.wv.dx * (1 - k); dy = M.wv.dy * (1 - k);
    if (Math.abs(dx) + Math.abs(dy) < 0.003) dx = dy = 0;
  }
  if (!dx && !dy && !climbing) { M.wv = null; return; }
  const gs = f.mesh.scale.y;
  M.pivot.position.z += dx / gs; M.pivot.position.y += dy / gs;
  M.wv = { dx, dy, wL, wR, lL, lR, climbing };
}
const _wq = new THREE.Quaternion(), _wo = new THREE.Vector3(), _wT = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, _wA = new THREE.Vector3(), _wB = new THREE.Vector3(), _wC = new THREE.Vector3(), _wP = new THREE.Vector3(), _wN = new THREE.Vector3(), _wU = new THREE.Vector3(), _w0 = new THREE.Vector3();
// 抓著邊緣的手：
//   1. 手的目標 = 身體挪動之前手在的位置（抓在邊緣上），陷進平台表面的話往上抬
//   2. 手臂 IK 之後檢查上臂、前臂有沒有穿進平台（平台很厚：身體掛在外面、手抓在上面時，手臂會斜斜穿過平台的角）
//      有的話把手往外移（手腕扣在平台邊角上，前臂貼著平台側面往下），再做一次 IK；最多三次
//   往外移的量逐格平滑，不要一格一格跳
function climbArms(f, dt) {
  const M = f.model, V = M.wv;
  if (!V || (V.wL < 0.01 && V.wR < 0.01)) { M.armFix = null; return; }
  const A = M.arms ??= [['LeftArm', 'LeftForeArm', 'LeftHand'], ['RightArm', 'RightForeArm', 'RightHand']].map(a => a.map(n => M.model.getObjectByName('mixamorig' + n)));
  if (A.some(a => a.some(b => !b))) return;
  const L = f.ledge, R = M.armR || { up: 0.06, fore: 0.05 }, T = P.thick, G = CW_GAP;
  const fix = M.armFix ??= [0, 0];
  f.mesh.updateMatrixWorld(true);
  f.mesh.getWorldQuaternion(_wq);
  _wU.set(0, 1, 0).transformDirection(platform.matrixWorld);
  if (L) _wN.set(-L.nx, 0, -L.nz).transformDirection(platform.matrixWorld);   // 往平台外（世界座標）
  [V.wL, V.wR].forEach((w, i) => {
    if (w < 0.01) return;
    const [up, el, hand] = A[i];
    touch(M, up); touch(M, el); touch(M, hand);
    _wo.set(0, V.dy - (i ? V.lR : V.lL), V.dx).applyQuaternion(_wq);   // 身體被挪了多少，扣掉手要往上抬到平台表面的量（世界座標）
    hand.getWorldPosition(_w0).addScaledVector(_wo, -w); hand.getWorldQuaternion(_wT.q);
    let need = 0;
    for (let it = 0; it < 3; it++) {
      _wT.p.copy(_w0); if (L) _wT.p.addScaledVector(_wN, Math.max(fix[i], need));
      legIK(up, el, hand, _wT);
      if (!L || !edgeDist) break;
      // 檢查上臂、前臂：中線上各取幾個點，加上手臂粗細
      platform.worldToLocal(up.getWorldPosition(_wA)); platform.worldToLocal(el.getWorldPosition(_wB)); platform.worldToLocal(hand.getWorldPosition(_wC));
      let more = 0;
      const test = (a, b, r, n0) => { for (let k = n0; k <= 4; k++) { _wP.lerpVectors(a, b, k / 4); if (_wP.y < G + r && _wP.y > -T - r - G) { const xi = edgeDist(_wP.x, _wP.z); if (xi > -r - G) more = Math.max(more, xi + r + G); } } };
      test(_wA, _wB, R.up, 1); test(_wB, _wC, R.fore, 0);
      if (more < 0.005) break;
      need = Math.max(fix[i], need) + more;
    }
    const k = Math.min(1, dt * 14); fix[i] += (Math.min(0.5, need) - fix[i]) * k;
  });
}
// 掛著、爬的時候：小腿、腳如果穿進平台（平台側面往內、厚度範圍內），把那隻腳往上（放到平台表面）或往外推，用腿部 IK
//   檢查的點：鞋底的點（soleSetup 記的）＋ 膝蓋到腳踝之間 4 個點（小腿粗細 SHIN_R）
const SHIN_R = 0.07, _lgA = new THREE.Vector3(), _lgB = new THREE.Vector3(), _lgP = new THREE.Vector3(), _lgN = new THREE.Vector3(), _lgT = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
function climbLegs(f, dt) {
  const M = f.model, L = f.ledge;
  const B = M.lb ??= Object.fromEntries(['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'].map(n => [n, M.model.getObjectByName('mixamorig' + n)]));
  for (const n in B) if (!B[n]) return;
  const fix = M.legFix ??= [{ up: 0, out: 0 }, { up: 0, out: 0 }];
  const legs = [[B.LeftUpLeg, B.LeftLeg, B.LeftFoot], [B.RightUpLeg, B.RightLeg, B.RightFoot]], T = P.thick, G = CW_GAP;
  f.mesh.updateMatrixWorld(true);
  for (let i = 0; i < 2; i++) {
    let needUp = 0, needOut = 0;
    const test = (p, r) => {                                   // p：平台座標
      const xi = edgeDist ? edgeDist(p.x, p.z) : -1;
      if (xi > -r - G && p.y < G + r && p.y > -T - r - G) { needUp = Math.max(needUp, G + r - p.y); needOut = Math.max(needOut, xi + r + G); }
    };
    if (L) {
      for (const s of M.soles || []) if (s.side === i) test(platform.worldToLocal(_lgP.copy(s.p).applyMatrix4(s.bone.matrixWorld)), 0);
      platform.worldToLocal(legs[i][1].getWorldPosition(_lgA)); platform.worldToLocal(legs[i][2].getWorldPosition(_lgB));
      for (let k = 0; k <= 3; k++) test(_lgP.lerpVectors(_lgA, _lgB, k / 3), SHIN_R);
    }
    // 往上或往外：選要挪比較少的那個；平滑變化（不要一格一格跳）
    const wantUp = needUp && needUp <= needOut * 1.3 ? needUp : 0, wantOut = needOut && !wantUp ? needOut : 0;
    const k = Math.min(1, dt * 18); fix[i].up += (Math.min(0.6, wantUp) - fix[i].up) * k; fix[i].out += (Math.min(0.6, wantOut) - fix[i].out) * k;
    if (fix[i].up < 0.003 && fix[i].out < 0.003) continue;
    const [up, knee, foot] = legs[i];
    touch(M, up); touch(M, knee); touch(M, foot);
    _lgN.set(0, 1, 0).transformDirection(platform.matrixWorld);
    foot.getWorldPosition(_lgT.p).addScaledVector(_lgN, fix[i].up); foot.getWorldQuaternion(_lgT.q);
    if (fix[i].out && L) { _lgN.set(-L.nx, 0, -L.nz).transformDirection(platform.matrixWorld); _lgT.p.addScaledVector(_lgN, fix[i].out); }
    legIK(up, knee, foot, _lgT);
  }
  if (!L && fix[0].up + fix[0].out + fix[1].up + fix[1].out < 0.006) M.legFix = null;   // 爬完、修正收回了：之後不用再檢查
}

// ---- 鞋底貼地（2026-12-12）----
// 問題：鬥士一的鞋底比腳的骨頭低很多（厚底鞋），站著時鞋子陷進墊子 5～7 公分、跑步時最多陷 15 公分
// 解法兩步：
//   1. 載入時（soleSetup）：擺出站姿（待機動作第一格），量整個人最低的點，把模型上下移到鞋底剛好踩在墊子表面（SOLE_Y）
//      同時在兩隻腳的鞋底各記十幾個點（從腳跟到腳尖、內側外側），之後每一格拿來檢查
//   2. 每一格（soleFloor）：鞋底還有點低於墊子表面的話，用腿部 IK 把那隻腳抬上來（膝蓋多彎一點，腳掌角度不變）
// ?sole=off 關掉（對照用）
const SOLE_OFF = new URLSearchParams(location.search).get('sole') === 'off';
const SOLE_Y = 0.02;                      // 鞋底該在的高度（平台座標）：墊子表面鼓起的地方約 +0.02、縫線約 -0.03（arena.js 的 matY）
const SOLE_BONE = /(Left|Right)(Foot|ToeBase|Toe_End)$/;
const _soV = new THREE.Vector3(), _soM = new THREE.Matrix4(), _soI = new THREE.Matrix4();
function soleSetup(f, idle) {
  const M = f.model, real = M.model;
  if (SOLE_OFF || !idle) return;
  const model = SkeletonUtils.clone(real);                 // 在複製品上擺姿勢、量（不動到正在用的模型）
  model.position.set(0, 0, 0); model.quaternion.identity();
  const mx = new THREE.AnimationMixer(model); mx.clipAction(idle).play(); mx.update(0);
  // 注意：要用 updateMatrixWorld（不是 updateWorldMatrix），蒙皮網格才會一起更新反向綁定矩陣，算出來的頂點位置才對
  model.updateMatrixWorld(true);
  _soI.copy(model.matrixWorld).invert();                 // 世界座標 → 模型自己的座標
  let minY = Infinity; const cand = [];                    // cand：腳上的點 [左右, 骨頭, 模型座標 x, y, z, 世界座標]
  model.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    const pos = o.geometry.attributes.position, N = pos.count;
    let bone = null; if (!o.isSkinnedMesh) for (let a = o.parent; a; a = a.parent) if (a.isBone) { bone = a; break; }   // 掛在骨頭上的零件
    const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
    for (let i = 0; i < N; i += 2) {
      let b = bone;
      if (o.isSkinnedMesh) { o.getVertexPosition(i, _soV); let bw = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; b = o.skeleton.bones[si.getComponent(i, k)]; } } }
      else _soV.fromBufferAttribute(pos, i);
      _soV.applyMatrix4(o.matrixWorld); const wx = _soV.x, wy = _soV.y, wz = _soV.z;
      _soV.applyMatrix4(_soI);
      if (_soV.y < minY) minY = _soV.y;
      const m = b && SOLE_BONE.exec(b.name);
      if (m) cand.push([m[1] === 'Left' ? 0 : 1, b, _soV.x, _soV.y, _soV.z, wx, wy, wz]);
    }
  });
  if (!Number.isFinite(minY)) { mx.stopAllAction(); mx.uncacheRoot(model); return; }
  // 待機動作會上下彈（拳擊手踮腳），整個循環裡鞋底的高度會變：取 12 個時間點各自最低的點，用中間值當基準
  //   → 大部分時間剛好踩在墊子上，偶爾往下沉的那幾格由 soleFloor 的腿部 IK 抬回來（不會為了最低的那一格讓人整個浮起來）
  const feet = []; model.traverse(o => { if (o.isSkinnedMesh) feet.push(o); });
  const footIdx = feet.map(o => { const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight, out = [];
    for (let i = 0; i < o.geometry.attributes.position.count; i += 2) { let bw = 0, b = null; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; b = o.skeleton.bones[si.getComponent(i, k)]; } } if (b && SOLE_BONE.test(b.name)) out.push(i); }
    return out; });
  const mins = [minY];
  for (let s = 1; s < 12; s++) {
    mx.setTime(idle.duration * s / 12); model.updateMatrixWorld(true);
    let m = Infinity;
    feet.forEach((o, j) => { for (const i of footIdx[j]) { o.getVertexPosition(i, _soV); _soV.applyMatrix4(o.matrixWorld).applyMatrix4(_soI); if (_soV.y < m) m = _soV.y; } });
    if (Number.isFinite(m)) mins.push(m);
  }
  mins.sort((a, b) => a - b);
  const refY = mins[mins.length >> 1];
  mx.setTime(0); model.updateMatrixWorld(true);       // 鞋底的點用第一格的姿勢記（下面）
  mx.stopAllAction(); mx.uncacheRoot(model);
  const gs = f.mesh.scale.y, ms = model.scale.y;           // 角色群組的放大倍率、模型本身的縮放
  M.soleLift = SOLE_Y / gs - ms * refY;                     // 模型要上下移多少（模型上一層的單位）
  real.position.y = -BODY_Y + M.soleLift;
  // 鞋底的點：每隻腳從腳跟到腳尖切 10 段 × 內、中、外 3 條，每格取最低的點（就是那一段鞋底的底面）
  //   不能只取「離最低點幾公分以內」的點：待機是踮腳的，腳跟離地好幾公分，這樣會漏掉腳跟（出拳時腳跟踩下去就陷進墊子）
  M.soles = [];
  for (const side of [0, 1]) {
    const c = cand.filter(p => p[0] === side); if (!c.length) continue;
    let z0 = Infinity, z1 = -Infinity, x0 = Infinity, x1 = -Infinity;
    for (const p of c) { z0 = Math.min(z0, p[4]); z1 = Math.max(z1, p[4]); x0 = Math.min(x0, p[2]); x1 = Math.max(x1, p[2]); }
    const best = new Map();
    for (const p of c) {
      const key = Math.min(9, Math.floor((p[4] - z0) / Math.max(1e-6, z1 - z0) * 10)) * 3 + Math.min(2, Math.floor((p[2] - x0) / Math.max(1e-6, x1 - x0) * 3));
      if (!best.has(key) || p[3] < best.get(key)[3]) best.set(key, p);
    }
    for (const p of best.values()) {
      const rb = real.getObjectByName(p[1].name); if (!rb) continue;
      _soM.copy(p[1].matrixWorld).invert();
      // 站姿時的位置 → 骨頭自己的座標：之後骨頭怎麼轉，這個點都跟著鞋子走（換到正在用的模型上同名的骨頭）
      M.soles.push({ side, bone: rb, p: new THREE.Vector3(p[5], p[6], p[7]).applyMatrix4(_soM) });
    }
  }
}
const _soUp = new THREE.Vector3(), _soT = [{ p: new THREE.Vector3(), q: new THREE.Quaternion() }, { p: new THREE.Vector3(), q: new THREE.Quaternion() }];
function soleFloor(f) {
  const M = f.model;
  if (!M.soles || !M.soles.length || f.ledge || f.out || f.y > 1.5 || f.y < -0.5) return;
  const B = M.lb ??= Object.fromEntries(['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'].map(n => [n, M.model.getObjectByName('mixamorig' + n)]));
  for (const n in B) if (!B[n]) return;
  f.mesh.updateMatrixWorld(true);
  const def = [0, 0];                                        // 兩隻腳各要抬多少（平台座標，公尺）
  for (const s of M.soles) {
    platform.worldToLocal(_soV.copy(s.p).applyMatrix4(s.bone.matrixWorld));
    if (edgeDist && edgeDist(_soV.x, _soV.z) < 0) continue;  // 這個點已經在平台外（踩在邊緣上、掛邊）：底下沒有墊子
    const d = SOLE_Y - _soV.y; if (d > def[s.side]) def[s.side] = d;
  }
  M.soleDef = def;                                           // 這一格兩隻腳各抬了多少（量測用）
  if (def[0] < 0.002 && def[1] < 0.002) return;
  _soUp.set(0, 1, 0).transformDirection(platform.matrixWorld);
  const legs = [[B.LeftUpLeg, B.LeftLeg, B.LeftFoot], [B.RightUpLeg, B.RightLeg, B.RightFoot]];
  for (let i = 0; i < 2; i++) {
    if (def[i] < 0.002) continue;
    const [up, knee, foot] = legs[i], t = _soT[i];
    touch(M, up); touch(M, knee); touch(M, foot);
    foot.getWorldPosition(t.p).addScaledVector(_soUp, Math.min(0.3, def[i])); foot.getWorldQuaternion(t.q);
    legIK(up, knee, foot, t);
  }
}
async function loadRig() {
  try {
    const loader = new FBXLoader();
    // 角色模型：先用道服角色（gi.fbx），讀不到才用 X Bot
    let base;
    for (const file of CHAR_FILES) {
      try { base = await loader.loadAsync(`assets/${file}.fbx`); rigAssets.charFile = file; break; }
      catch (err) { console.warn(`角色 ${file}.fbx 載入失敗`, err); }
    }
    if (!base) throw new Error('沒有角色模型');
    const longest = obj => obj.animations.reduce((a, b) => (b.duration > a.duration ? b : a));   // 有些檔案會附帶一個空動作
    rigAssets.base = base;
    rigAssets.alts = {};
    // 2026-12-13 ?prewarm（使用者：選角時就先載入比賽，兩隻角色以外的東西先載）：動作包先讀，等選好角色（setFighters）才讀兩隻角色
    const packEarly = PREWARM && new URLSearchParams(location.search).get('nopack') !== '1' ? loadAnimPack('assets/anim.pack') : null;
    if (packEarly) packEarly.catch(() => {});   // 錯誤留到下面真的用的時候再處理
    // 2026-12-13 使用者「繼續做載入」：等選角色的時候，四隻可選的角色也先讀（模型、零件、馬尾、貼圖下載），一隻讀完才讀下一隻，中間讓畫面喘口氣；
    //   選好之後只留那兩隻，其他丟掉。貼圖只下載不上傳到顯示卡（4096 的貼圖一隻約 250 MB 顯示記憶體，四隻都上傳太多）
    if (PREWARM) {
      let chain = Promise.resolve();
      for (const key of PICKABLE) {
        const spec = CHAR_SPEC[key]; if (!spec) continue;
        const p = chain.then(() => loadAlt(loader, spec)); PRE_ALTS[key] = p; p.catch(err => console.warn(`[prewarm] ${key} 先讀失敗，選到時再讀`, err));
        chain = p.then(A => preTex(A), () => {}).then(() => new Promise(r => setTimeout(r, 30)));
      }
      chain.then(() => { PRELOAD.fighters = true; });
    }
    if (FIGHTER_GATE) await FIGHTER_GATE;
    if (PREWARM) for (const spec of [P_SPEC, C_SPEC]) { const key = PICKABLE.find(k => CHAR_SPEC[k] === spec); if (key && PRE_ALTS[key]) PRE_ALTS[key].then(A => preTex(A, true), () => {}); }   // 選好的兩隻：貼圖馬上開始背景解碼
    for (const [who, spec] of [[player, P_SPEC], [cpu, C_SPEC]]) {
      if (!spec) continue;
      try {
        const akey = Object.keys(CHAR_SPEC).find(k => CHAR_SPEC[k] === spec) || spec.file;   // 依角色分開（鬥士二、三可能共用模型檔但動作不同）
        let A = rigAssets.alts[akey];
        if (!A) {
          A = (PRE_ALTS[akey] && await PRE_ALTS[akey].catch(() => null)) || await loadAlt(loader, spec);   // ?prewarm：電梯時已經先讀好
          rigAssets.alts[akey] = A;
        }
        if (spec.kick) A.kick = spec.kick;
        if (spec.fin) A.fin = spec.fin;
        if (spec.pick) A.pick = spec.pick;
        if (spec.pickLen) A.pickLen = spec.pickLen;
        if (spec.pickSeq) A.pickSeq = spec.pickSeq;
        if (spec.pickYaw) A.pickYaw = spec.pickYaw; if (spec.pickPosture) A.pickPosture = spec.pickPosture; if (spec.pickWrist) A.pickWrist = spec.pickWrist; if (spec.pickGlow) A.pickGlow = spec.pickGlow;   // 選角亮相：身體轉角、手腕、藍紋常亮（AZRA，見 pickTweak）
        if (spec.pickIntro) A.pickIntro = spec.pickIntro;
        if (spec.drive) A.drive = spec.drive;
        if (spec.run) A.run = spec.run;
        if (spec.idle) A.idle = spec.idle;
        if (spec.jabs) A.jabs = spec.jabs;
        if (spec.jabDamp) A.jabDamp = spec.jabDamp;
        if (spec.jabT) A.jabT = spec.jabT;
        A.headScale = spec.headScale || 1;
        if (spec.jabLeg) A.jabLeg = spec.jabLeg;
        if (spec.win) A.win = spec.win;
        if (spec.fist) A.fist = spec.fist;
        if (spec.handsStill) A.handsStill = true;
        if (spec.tail) A.tail = SELHI && spec.selFile && spec.selTail ? spec.selTail : spec.tail;   // 新 RYZEN 選角模型用自己的馬尾形狀
        if (spec.ring) A.ring = spec.ring;
        if (spec.fistMesh) A.fistMesh = true;
        if (spec.resHands) A.resHands = true;   // 結算鼓掌：手掌角度、兩手間距照 CORVUS（fighters/_common/resHands.js）
        const newMesh = SELHI && spec.selFile;   // 新 RYZEN 選角模型：褲襠修正、布條位置是照舊網格量的，先不套
        if (spec.crotch && !newMesh) A.crotch = spec.crotch;   // RYZEN 褲襠權重修正
        if (spec.cloth && !newMesh) A.cloth = spec.cloth;   // RYZEN 腰帶垂片、褲管飄動
        who.alt = A; who.jabT = spec.jabT || null; who.kickCombo = !!spec.kick; who.punch11 = !!(spec.kick && spec.kick.punch11); who.size = (spec.size || 1) * CHAR_SCALE; who.heavy = !!spec.heavy; who.slashBuild = spec.slash || (spec.heavy ? 'heavy' : null);   // 刀光體型（fx/slashvfx.js 的 SLASH_BUILD）
      }
      catch (err) { console.warn(`角色 ${spec.file}.fbx 載入失敗，改用道服角色`, err); }
    }
    rigAssets.alt = player.alt || null;
    if (PREWARM) {   // 沒選到的角色：放掉（模型讓瀏覽器回收、下載好的貼圖丟掉）
      const used = new Set(Object.values(rigAssets.alts));
      for (const k of Object.keys(PRE_ALTS)) { PRE_ALTS[k].then(A => { if (A && !used.has(A)) f1TexDrop(A.file + '/'); }, () => {}); delete PRE_ALTS[k]; }
    }
    const clips = {};
    if (base.animations.length) { clips.block = lockRoot(longest(base)); clips.block.name = 'block'; }   // X Bot 檔附帶的 Body Block
    const names = Object.keys(RIG_CLIPS);
    // 動作資料：優先讀打包檔 assets/anim.pack（遊戲專用格式，裡面是已經處理好的動作，不是原始的動作檔）。
    //   讀不到、或網址加上 ?nopack=1 時，才從原始的 FBX 一個一個讀進來處理 —— 開發時加了新動作，就用這條路重新產生打包檔
    let pack = null;
    if (new URLSearchParams(location.search).get('nopack') !== '1' && CHAR_MODE !== 'xbot') {   // X Bot 的身材比例不同：動作從原始檔重新換算
      try { pack = await (packEarly || loadAnimPack('assets/anim.pack')); } catch (err) { console.warn('動作打包檔讀不到，改讀原始動作檔：', err.message || err); }
    }
    if (pack) {
      Object.assign(clips, pack.clips); Object.assign(rigAssets, pack.extras); rigAssets.fromPack = true;
      {   // 打包檔的髖部位移是照道服角色的比例存的；換成別的角色時，依新角色的髖部高度換算（道服角色本身 ≈ 1，不會變）
        const restHips = base.getObjectByName('mixamorigHips'), hp = clips.idle && clips.idle.tracks.find(t => /Hips\.position$/.test(t.name));
        const k = restHips && hp ? restHips.position.y / hp.values[1] : 1;
        rigAssets.packHipK = k;
        if (Number.isFinite(k) && k > 0 && Math.abs(k - 1) > 0.02) for (const n in clips) for (const tr of clips[n].tracks) if (/Hips\.position$/.test(tr.name)) { tr.values = Float32Array.from(tr.values); for (let i = 0; i < tr.values.length; i++) tr.values[i] *= k; }
      }
      for (const n of names) if (!clips[n]) rigAssets.missing.push(n);
      if (!clips.idle) throw new Error('缺少待機動作');
    } else {
      const res = await Promise.allSettled(names.map(n => loader.loadAsync(`assets/${RIG_CLIPS[n].file}.fbx`)));
      const raw = {};
      res.forEach((r, i) => {
        const n = names[i];
        if (r.status !== 'fulfilled' || !r.value.animations.length) { rigAssets.missing.push(n); return; }
        raw[n] = longest(r.value);
      });
      if (!raw.idle) throw new Error('缺少待機動作');
      // 動作檔（X Bot，公分）和角色骨架的單位、腿長可能不同：把髖部位移換算成這個角色的比例
      {
        const restHips = base.getObjectByName('mixamorigHips');
        const idleHp = raw.idle.tracks.find(t => /Hips\.position$/.test(t.name));
        const k = restHips && idleHp ? restHips.position.y / idleHp.values[1] : 1;
        rigAssets.hipK = k;
        if (Math.abs(k - 1) > 0.02) for (const n in raw) for (const tr of raw[n].tracks) if (/Hips\.position$/.test(tr.name)) for (let i = 0; i < tr.values.length; i++) tr.values[i] *= k;
      }
      // 以待機動作的髖部位置當作基準點
      const hp = raw.idle.tracks.find(t => /Hips\.position$/.test(t.name));
      const ref = { x: hp.values[0], y: hp.values[1], z: hp.values[2] };
      const k0 = rigAssets.hipK || 1;
      for (const n in raw) { const st = RIG_CLIPS[n].stand; if (!st) continue;   // 用別的人偶匯出的動作：髖部位移換算成待機動作的比例
        const m = ref.y / (st * k0); for (const tr of raw[n].tracks) if (/Hips\.position$/.test(tr.name)) tr.values = Float32Array.from(tr.values, v => v * m); }
      for (const n in raw) {
        const c = RIG_CLIPS[n].custom ? buildSlamClip(raw[n], ref, RIG_CLIPS[n].custom === true ? undefined : RIG_CLIPS[n].custom, n) : lockRoot(raw[n], RIG_CLIPS[n].lockY, RIG_CLIPS[n].keepRoot);
        c.name = n; clips[n] = c;
      }
      if (clips.hitH) clips.hitHm = mirrorClip(clips.hitH, 'hitHm');     // Head Hit 的左右相反版：集滿演出中依左、右拳往不同邊倒
      // A 的重擊：使用 ActorCore 的 Push Punch R（Reallusion 骨架），轉到 Mixamo 骨架上
      try {
        const src = await loader.loadAsync('assets/strong_src.fbx');
        const c = lockRoot(retargetCC(src, longest(src), 'strong'));
        clips.strong = c; rigAssets.strongSource = 'Push Punch R';
      } catch (err) { console.warn('Push Punch R 轉換失敗，A 沿用 Uppercut：', err); rigAssets.strongSource = 'Uppercut'; }
      rigAssets.packNames = Object.keys(clips);       // 要放進打包檔的動作（到這裡為止都是「從檔案讀進來並處理好」的；之後的是程式再衍生的）
    }
    // 掛邊：取「爬上來」動作最開頭的姿勢停住
    if (clips.climb) clips.hang = THREE.AnimationUtils.subclip(clips.climb, 'hang', 0, 2, 30);
    if (clips.climb) {                    // 爬上來動作的身體位移（相對於一開始），給「被震下／放手」時決定位置用
      const tr = clips.climb.tracks.find(t => /Hips\.position$/.test(t.name));
      const T = tr.times, v = tr.values, s = rigAssets.scale || 1;
      let j0 = 0; while (j0 < T.length - 1 && T[j0] < 0.3) j0++;
      rigAssets.climbRoot = t => {
        let i = 0; while (i < T.length - 2 && T[i + 1] < t) i++;
        const a = Math.max(0, Math.min(1, (t - T[i]) / (T[i + 1] - T[i] || 1)));
        const y = v[i * 3 + 1] + (v[(i + 1) * 3 + 1] - v[i * 3 + 1]) * a, z = v[i * 3 + 2] + (v[(i + 1) * 3 + 2] - v[i * 3 + 2]) * a;
        return { dy: (y - v[j0 * 3 + 1]) * rigAssets.scale, dz: (z - v[j0 * 3 + 2]) * rigAssets.scale };
      };
    }
    if (clips.jump) { clips.upSpec = clips.jump.clone(); clips.upSpec.name = 'upSpec'; }   // 上升技用獨立的一份，發動時才能平滑銜接
    // center：匯出時人偶不站在原點（鬥士四 J3 整段往前偏 0.47 ≈ 遊戲裡 1 公尺）→ 出招瞬間整個人往前跳、收招再滑回來（2026-12-13 使用者：J 要更流暢）
    //   髖部的水平位置整段換成待機的位置（打包檔、原始檔兩條路都會經過這裡；只改水平，上下照原本）
    { const ih = clips.idle && clips.idle.tracks.find(t => /Hips\.position$/.test(t.name));
      if (ih) for (const n in RIG_CLIPS) if (RIG_CLIPS[n].center && clips[n] && !/center=off/.test(location.search))
        for (const tr of clips[n].tracks) if (/Hips\.position$/.test(tr.name)) for (let i = 0; i < tr.values.length; i += 3) { tr.values[i] = ih.values[0]; tr.values[i + 2] = ih.values[2]; } }
    // boost：動作本身幅度太小 → 指定的骨頭「相對這個動作第一格」的轉動放大 k 倍（改在動作資料上，所有角色、打包檔和原始檔兩條路都一樣）
    for (const n in RIG_CLIPS) { const B = RIG_CLIPS[n].boost; if (!B || !clips[n] || !(B.k > 0) || B.k === 1) continue;
      const q0 = new THREE.Quaternion(), q = new THREE.Quaternion(), d = new THREE.Quaternion();
      for (const tr of clips[n].tracks) { if (!B.bones.test(tr.name)) continue;
        tr.values = Float32Array.from(tr.values); q0.fromArray(tr.values, 0);
        for (let i = 0; i < tr.values.length; i += 4) {
          q.fromArray(tr.values, i); d.copy(q0).invert().multiply(q); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);   // d＝這一格相對第一格轉了多少
          const ang = 2 * Math.acos(Math.min(1, d.w)), sn = Math.sin(ang / 2);
          if (ang > 1e-5) { const na = Math.min(Math.PI * 0.9, ang * B.k); d.set(d.x / sn * Math.sin(na / 2), d.y / sn * Math.sin(na / 2), d.z / sn * Math.sin(na / 2), Math.cos(na / 2)); }
          q.copy(q0).multiply(d).toArray(tr.values, i); } } }
    // 玩家專用角色（第一個鬥士）：動作另外複製一份 —— 髖部位移依它自己的髖部高度換算，骨頭照它自己有的保留（手指比道服角色完整）
    for (const A of Object.values(rigAssets.alts)) {
      const have = new Set(); A.base.traverse(o => have.add(o.name));
      const restHips = A.base.getObjectByName('mixamorigHips'), hp = clips.idle.tracks.find(t => /Hips\.position$/.test(t.name));
      const k = restHips && hp ? restHips.position.y / hp.values[1] : 1;
      A.clips = {};
      // fist（RYZEN，2026-12-12 使用者「攻擊手看起來軟綿綿」）：他自己的動作檔手指資料不完整（只有食指、沒有大拇指 → 拇指回到 T 字姿勢直直伸出、手指垂著）
      //   → 手指軌比待機少的動作，手指一律換成待機的握拳（每一格都放同一個姿勢，剪接、循環後也不會掉）
      const FING = /Hand(Thumb|Index|Middle|Ring|Pinky)\d\.quaternion$/;
      let fistT = A.fist && clips.idle ? clips.idle.tracks.filter(t => FING.test(t.name) && have.has(t.name.slice(0, t.name.lastIndexOf('.')))) : [];
      // fist: 'blade'＝手刀：四指照綁定姿勢伸直併攏（T 字時手指是直的）、大拇指照待機的握拳收在掌邊；每個動作（包括待機）都換掉
      const blade = A.fist === 'blade';
      if (blade) fistT = fistT.map(t => { const bn = t.name.slice(0, t.name.lastIndexOf('.')), b = A.base.getObjectByName(bn);
        return /Thumb/.test(bn) || !b ? t : new THREE.QuaternionKeyframeTrack(t.name, [0], b.quaternion.toArray()); });
      for (const n in clips) {
        const c = clips[n].clone(); c.name = n;
        c.tracks = c.tracks.filter(tr => have.has(tr.name.slice(0, tr.name.lastIndexOf('.'))));
        for (const tr of c.tracks) if (/Hips\.position$/.test(tr.name)) tr.values = Float32Array.from(tr.values, v => v * k);
        // handsStill（角色五，2026-12-13 使用者：手指翹起來）：Mixamo 沒認出 Tripo 模型分開的手指，手指骨放錯
        //   （「中指」只有 3.5 公分、起點在食指第二節下面），任何手指動作都會扭成一團、指縫的皮被拉開
        //   → 手指軌全拿掉：手指停在模型原本雕好的手形（自然微彎），整隻手跟著手腕動
        if (A.handsStill) c.tracks = c.tracks.filter(t => !FING.test(t.name));
        if (fistT.length && c.tracks.length && (blade || c.tracks.filter(t => FING.test(t.name)).length < fistT.length)) {
          const times = c.tracks[0].times;
          c.tracks = c.tracks.filter(t => !FING.test(t.name)).concat(fistT.map(t => { const v = new Float32Array(times.length * 4); for (let i = 0; i < times.length; i++) v.set(t.values.subarray(0, 4), i * 4); return new THREE.QuaternionKeyframeTrack(t.name, Float32Array.from(times), v); }));
        }
        A.clips[n] = c;
      }
      if (A.kick && A.clips[A.kick.combo] && A.clips[A.kick.fin]) {   // 這個角色有自己的 12 連擊：換掉共用的拳（連段＝combo、終結技＝clashR）
        // both：只有一隻手的動作 → 剪出「蓄 → 打 → 收一點」那段 [a, b]，接成 右、左（相反版）、右 三拳；
        //   第三拳和第一拳姿勢一樣 → 連段循環跳回去時不會跳（2026-12-08 使用者：前 11 下太僵硬）
        const KB = A.kick.both, both = c => { if (!KB) return c; const r = cutClip(c, KB.cut[0], KB.cut[1], 'r'); if (KB.sym != null) symClip(r, TORSO, KB.sym); return KB.xf ? xfadeSeq([r, mirrorClip(r, 'l'), r], 'combo', KB.xf) : seqClip([r, mirrorClip(r, 'l'), r], 'combo'); };   // xf：相鄰兩拳重疊幾秒（交叉淡入）
        A.clips.combo = A.kick.hover === false ? both(A.clips[A.kick.combo].clone()) : hoverKick(A.clips[A.kick.combo].clone()); A.clips.combo.name = 'combo';
        A.clips.clashR = A.clips[A.kick.fin].clone(); A.clips.clashR.name = 'clashR';
        A.comboHits = KB ? [0, 1, 2].map(i => ({ t: (KB.cut[1] - KB.cut[0] - (KB.xf || 0)) * i + KB.hit - KB.cut[0], side: i === 1 ? -1 : 1 })) : A.kick.hits || findPunches(A.kick.both ? both(clips[A.kick.combo]) : clips[A.kick.combo], A.kick.part || 'Foot');   // hits：自己指定每一拳打到的時間（自動找會在接縫多抓到兩下）
        A.finImpact = findImpact(clips[A.kick.fin], 'reach');
      }
      if (A.fin && A.clips[A.fin.clip] && !(A.kick && A.clips[A.kick.fin])) {   // 只換第 12 下（前 11 下還是共用的拳）
        A.clips.clashR = A.clips[A.fin.clip].clone(); A.clips.clashR.name = 'clashR'; A.finImpact = A.fin.finT.hit;
      }
      if (A.kick && A.kick.slam && A.clips[A.kick.slam]) { A.clips.slamMove = A.clips[A.kick.slam].clone(); A.clips.slamMove.name = 'slamMove'; A.slamT = slamTimes(typeof RIG_CLIPS[A.kick.slam].custom === 'object' ? RIG_CLIPS[A.kick.slam].custom : FLIP_SRC, A.clips.slamMove.duration); if (A.kick.zombie && !/zslam=off/.test(location.search)) zombieSlam(A.clips.slamMove, A.base, A.kick.zombie, A.slamT); }   // 下墜重擊的三個時間點跟著該動作自己的設定
      if (A.idle && A.clips[A.idle.clip]) { const [i0, ip] = A.idle.loop || [0, A.clips[A.idle.clip].duration]; A.clips.idle = loopClip(A.clips[A.idle.clip], i0, ip, 'idle', 0.4); }   // 自己的平常姿勢（接縫用 0.4 秒融合）
      if (A.run && A.clips[A.run.clip]) {                // 這個角色有自己的跑步：直跑循環＋轉身（左、右）
        const src = A.clips[A.run.clip], [l0, lp] = A.run.loop || [0, src.duration];
        A.clips.run = loopClip(src, l0, lp, 'run', A.run.blend, undefined, A.run.yaw);   // blend：原檔頭尾本來就接得上的動作不用融合（給很小的值）
        if (A.run.lean != null && A.run.lean !== 1) straightenHips(A.clips.run, A.run.lean);
        A.runRaw = findRunSpeed(loopClip(clips[A.run.clip], l0, lp, 'run', A.run.blend, undefined, A.run.yaw));
      if (A.run.turn) {                             // 有轉身動作才做（Zombie Running 沒有）
        const [u0, u1] = A.run.turn;
                A.clips.turnL = cutClip(src, u0, u1, 'turnL'); A.clips.turnR = mirrorClip(A.clips.turnL, 'turnR');
        const y0 = hipYaw(A.clips.turnL, 0); A.turnYaw = [];
        for (let i = 0; i <= Math.round((u1 - u0) * 30); i++) { let d = hipYaw(A.clips.turnL, i / 30) - y0; A.turnYaw.push(Math.atan2(Math.sin(d), Math.cos(d))); }
        A.turnDur = u1 - u0; A.turnTotal = A.turnYaw[A.turnYaw.length - 1];
        }
      }
      if (A.jabs) {                                       // 這個角色自己的 J 三段：換掉共用的 jab1～3，命中時間自己算（腳伸到最前面）
        A.impact = {};
        for (const [n, v] of Object.entries(A.jabs)) {
          const [src, mode] = Array.isArray(v) ? v : [v]; if (!A.clips[src]) continue;
          const jt = A.jabT && A.jabT[n];
          if (jt) { A.clips[n] = cutClip(A.clips[src], jt.from, jt.to, n); A.impact[n] = jt.hits[0] - jt.from; continue; }   // 指定時間的（鬥士四）：剪出 from～to 那段，命中＝第一拳
          A.clips[n] = mode === 'mirror' ? mirrorClip(A.clips[src], n) : A.clips[src].clone(); A.clips[n].name = n;
          if (A.jabDamp && /^jab/.test(n)) { if (A.jabDamp.sym != null) symClip(A.clips[n], TORSO, A.jabDamp.sym); dampClip(A.clips[n], A.jabDamp.bones, A.jabDamp.k); }   // 身體、頭晃小一點（BULK 的 J，L 不動）
          A.impact[n] = findImpact(clips[src], 'reach');      // 左右相反只是換腳，時間一樣
          if (A.jabLeg && A.jabLeg[n]) A.jabLeg[n] = { ...A.jabLeg[n], side: kickSide(A.clips[n], A.impact[n]) };   // 哪一隻腳在踢（命中時大腿轉最多的那邊）
        }
      }
      if (A.clips.combo) { A.clips.comboB = A.clips.combo.clone(); A.clips.comboB.name = 'comboB'; }
      A.base.animations = [];
      A.base.updateMatrixWorld(true);
      const bx = new THREE.Box3().setFromObject(A.base);
      A.scale = 1.85 / (bx.max.y - bx.min.y) * A.size;
    }
    // 角色身上沒有的骨頭（例如道服角色少了部分手指）：把那些動作軌道拿掉，避免大量警告
    {
      const have = new Set(); base.traverse(o => have.add(o.name));
      for (const n in clips) clips[n].tracks = clips[n].tracks.filter(tr => have.has(tr.name.slice(0, tr.name.lastIndexOf('.'))));
    }
    rigAssets.clips = clips;
    base.animations = [];
    base.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(base);
    rigAssets.height = box.max.y - box.min.y;
    rigAssets.scale = 1.85 / rigAssets.height;        // 和方塊人一樣高（約 1.85）
    for (const n of names) if (clips[n] && RIG_CLIPS[n].impact) rigAssets.impact[n] = findImpact(clips[n], RIG_CLIPS[n].impact);
    for (const n of names) if (clips[n] && RIG_CLIPS[n].win) rigAssets.impact[n] = RIG_CLIPS[n].win.impact;
    if (clips.combo) { clips.comboB = clips.combo.clone(); clips.comboB.name = 'comboB'; }   // 同一段動作的第二份：循環時兩份互相淡入淡出，接點才不會跳
    if (clips.run) rigAssets.runRaw = findRunSpeed(clips.run);
    if (clips.combo) { rigAssets.comboHits = findPunches(clips.combo); rigAssets.comboDur = clips.combo.duration; }
    // 待機動作第一格的各關節旋轉，作為「誇大攻擊動作」的基準
    {
      const tmp = SkeletonUtils.clone(base), mx = new THREE.AnimationMixer(tmp);
      mx.clipAction(clips.idle).play(); mx.setTime(0);
      rigAssets.refPose = {};
      tmp.traverse(o => { if (o.isBone) rigAssets.refPose[o.name] = o.quaternion.clone(); });
    }
    for (const f of fighters) attachModel(f);
    rigAssets.ready = true;
    if (rigAssets.missing.length) console.warn('這些動作沒有載入，會用其他動作代替：', rigAssets.missing.join(', '));
  } catch (err) { console.warn('骨架人物載入失敗，沿用方塊人：', err); }
  loadDone.rig = true;
}

// 受擊動作的播放速度（Ts）和起始秒數（At）
export const HITANIM = { lightTs: 1.3, lightAt: 0, heavyTs: 1.3, heavyAt: 0, launchTs: 1, launchAt: 0 };
// 命中時拳腳實際伸得到的距離（從身體中心算）。判定距離比這個長，所以命中瞬間把出招的人「畫面上」往前帶，讓拳頭真的碰到對手
export const CONTACT = new Map([[MOVES.jab1, 0.8], [MOVES.jab2, 0.8], [MOVES.jab3, 1.05], [MOVES.dash, 0.85], [MOVES.strong, 0.85], [MOVES.air, 0.9], [MOVES.getupAtk, 1.05], [MOVES.clashFinish, 0.8]]);
// 招式 → 動作
const MOVE_CLIP = { clashA: 'clashL', clashB: 'clashR', jab1: 'jab1', jab2: 'jab2', jab3: 'jab3', dash: 'lunge', getupAtk: 'jab3', air: 'air', slam: 'slam', upSpec: 'upSpec' };
// 依遊戲狀態決定要播哪個動作。回傳 { want, key, loop, ts, startAt, yaw, spin }
// 跑步急轉彎：前進方向和身體朝向差超過 40° → 播一次轉身（Sprint Turn 後段）
//   身體朝向＝模型朝向＋動作裡髖部自己的轉動；讓身體照動作的轉身節奏，從原本的方向轉到新的方向（轉的角度按比例放大縮小）
let turnSeq = 0;
function runTurn(f, M, A, r) {
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), push = M.inMag > P.accel * 0.5;   // 有在按方向
  if (!M.turn) {
    if (M.key !== 'run' || !push || M.face === undefined) return;
    const d = wrap(M.inDir - M.face);
    if (Math.abs(d) < 0.7) return;
    M.turn = { t: 0, from: M.face, to: M.inDir, sg: Math.sign(d) === Math.sign(A.turnTotal) ? 1 : -1, id: ++turnSeq };
  }
  const T = M.turn; T.t += M.dt || 0;
  if (push) T.to = M.inDir;                          // 轉到一半又換方向：跟著新的方向
  if (T.t >= A.turnDur) { M.turn = null; return; }
  const c = A.turnYaw[Math.min(A.turnYaw.length - 1, Math.round(T.t * 30))], s = c / A.turnTotal, delta = wrap(T.to - T.from);
  Object.assign(r, { want: T.sg > 0 ? 'turnL' : 'turnR', key: 'turn' + T.id, loop: false, ts: 1, fade: 0.08, yaw: T.from + delta * s - T.sg * c });
}
const RES_VIEW = { win: 'resclap', lose: 'ressad' }[new URLSearchParams(location.search).get('res')] || null;
const PICK_IDLE = 'f4pick';   // 選角亮相播完之後大家共用的站姿：Standing Idle 03 Examine
function pickClip(f) {
  const M = f.model, m = f.move, C = rigAssets.clips, sp = Math.hypot(f.vx, f.vz);
  const r = { want: 'idle', key: 'idle', loop: true, ts: 1, startAt: 0, yaw: null, spin: false, fade: 0.15 };
  // 2026-12-14 結算畫面的影片要先錄好（使用者：每隻角色預錄鼓掌／垂頭喪氣，依輸贏放進去）→ 角色預覽頁加 ?res=win（Clapping）／?res=lose（Sad Idle）一直循環
  // 2026-12-14 結算畫面（比賽裡）：f.resPose＝'resclap'（勝利者）／'ressad'（輸家），站在擂台上一直循環
  if (f.resPose && f.ground && f.alt && f.alt.clips && f.alt.clips[f.resPose]) { Object.assign(r, { want: f.resPose, key: 'res' + f.resPose, loop: true, fade: 0.05 }); return r; }
  if (RES_VIEW && f.showPick && f.ground && f.alt && f.alt.clips && f.alt.clips[RES_VIEW]) { Object.assign(r, { want: RES_VIEW, key: 'res' + (f.showPick === true ? '' : f.showPick), loop: true, fade: 0.2 }); return r; }   // showPick 換數字＝從頭播（錄影從這裡開始算格數）
  const once = (want, key, ts = 1, startAt = 0, fade = 0.06) => Object.assign(r, { want, key, loop: false, ts, startAt, fade });
  // 選角亮相（選角畫面設 f.showPick；開發預覽：?view=character&pick=1）：
  //   先播這個角色自己的亮相動作一次 → 播完接共用的站姿 PICK_IDLE 一直循環（2026-12-13 使用者：「四隻角色做完選角動作後就都進入這個動作」）
  //   f.showPick 可以給數字：每換一個數字就從頭再播一次（選角時切到這個角色）
  if (f.showPick && f.ground && f.alt && f.alt.clips) {
    const AC = f.alt.clips, own = f.alt.pick && f.alt.pick !== PICK_IDLE && AC[f.alt.pick], id = 'pick' + (f.showPick === true ? '' : f.showPick);
    if (f.pickId !== id) { f.pickId = id; f.pickT = 0; }
    f.pickT += M.dt || 0;
    // pickSeq：選角時一直循環的一套動作（一段接一段、最後一段接回第一段；每段結束前 0.3 秒就淡入下一段，接點不會跳）
    //   pickIntro：循環之前先播一次的開場（例：AZRA 蹲著站起來）；可以是陣列＝好幾段依序各播一次（例：RYZEN 揮手不屑 → Left Turn）
    //   每段可以給 speed（播放速度，0.5＝慢一半；段長照實際秒數算）
    const seg = s => s && AC[s.clip] ? { ...s, len: Math.max(0.5, (AC[s.clip].duration - (s.from || 0)) / (s.speed || 1) - 0.3) } : null;
    const seq = f.alt.pickSeq && f.alt.pickSeq.map(seg).filter(Boolean), intros = [].concat(f.alt.pickIntro || []).map(seg).filter(Boolean), introLen = intros.reduce((a, s) => a + s.len, 0);
    if (seq && seq.length && f.pickT < introLen) { let t = f.pickT, i = 0; while (i < intros.length - 1 && t >= intros[i].len) { t -= intros[i].len; i++; }
      Object.assign(r, { want: intros[i].clip, key: id + 'in' + i, loop: false, ts: intros[i].speed || 1, startAt: intros[i].from || 0, fade: i ? 0.3 : 0.2 }); return r; }
    if (seq && seq.length) { const tq = f.pickT - introLen, P = seq.reduce((a, s) => a + s.len, 0), cyc = Math.floor(tq / P); let t = tq - cyc * P, i = 0;
      while (i < seq.length - 1 && t >= seq[i].len) { t -= seq[i].len; i++; }
      Object.assign(r, { want: seq[i].clip, key: id + 's' + cyc + '_' + i, loop: false, ts: seq[i].speed || 1, startAt: seq[i].from || 0, fade: 0.3 }); return r; }
    const ownEnd = f.alt.pickLen ? Math.min(f.alt.pickLen, own ? own.duration - 0.3 : 0) : (own ? own.duration - 0.3 : 0);   // 有設 pickLen：只播這麼久
    if (own && f.pickT < ownEnd) { Object.assign(r, { want: f.alt.pick, key: id, loop: false, fade: 0.2 }); return r; }
    if (AC[PICK_IDLE]) { Object.assign(r, { want: PICK_IDLE, key: id + 'idle', loop: true, fade: 0.3 }); return r; }
  } else if (!f.showPick) f.pickId = null;
  if (game.state === 'intro' && f.introT !== undefined) {
    if (!f.ground) Object.assign(r, { want: 'slam', key: 'intro' + game.round, loop: false, fade: 0.05, slam: 'active' });   // 往下砸
    else if (f.introT < INTRO.smash) Object.assign(r, { want: 'slam', key: 'intro' + game.round, loop: false, slam: 'recovery' });   // 落地重擊
    else once('pull', 'pull' + game.round, INTRO.pullSpeed, 0, 0.18);   // 蹲低、拉起站穩
    return r;
  }
  if (f.ledge) {
    once('climb', 'climb' + f.ledgeCount, 0, 0.3, 0.1);
    if (f.ledge.climb) { r.climb = Math.min(1, f.ledge.ct / CLIMB_DUR[f.ledge.getup || 'up']); r.getup = f.ledge.getup; }
    else r.climbT = ledgeClipTime(f.ledge);          // 攀爬時間內：一邊往上爬
  } else if (f.hitstun > 0) {
    // 三種受擊：light（D 前兩段）→ Hit To Body；heavy（集滿演出的連打）→ Head Hit；launch（被打飛）→ Flying Back Death
    const kind = f.hitKind || (f.ground ? 'light' : 'launch');
    if (kind === 'launch') { if (C.launch) once('launch', 'launch' + f.hitSeq, HITANIM.launchTs, HITANIM.launchAt, 0.05); else once('knock', 'knock' + f.hitSeq, 1.2); }
    else if (kind === 'heavy') { if (C.hitH) once(f.hitSide < 0 && C.hitHm ? 'hitHm' : 'hitH', 'hitH' + f.hitSeq, HITANIM.heavyTs, HITANIM.heavyAt, 0.05); else once('hit', 'hit' + f.hitSeq, 1.4); }
    else if (C.hitL) once('hitL', 'hitL' + f.hitSeq, HITANIM.lightTs, HITANIM.lightAt, 0.05);
    else once('hit', 'hit' + f.hitSeq, 1.4);
  } else if (game.clash && game.clash.a === f && game.clash.anim) {                     // 集滿演出的進攻方：連段／終結技（時間由演出控制）
    const k = game.clash;
    if (k.fin) Object.assign(r, { want: 'clashR', key: 'fin' + k.id, loop: false, fade: 0.1, setT: k.finT ?? 0, amp: f.kickCombo ? 1 : 2.2, upper: true });   // 踢的角色不放大身體：照原檔伸展開（2026-12-08）
    else Object.assign(r, { want: k.alt ? 'comboB' : 'combo', key: 'combo' + k.id + '_' + k.jumps, loop: false, fade: 0.07, setT: k.animT, amp: 1.5, upper: true });
  } else if (f.finHold > 0 && C.clashR) {                                               // 終結技打完：把收招播完
    const fz = S.hitStop > 0 && f.alt && f.alt.kick && f.alt.kick.freeze && f.alt.kick.finT;   // 鬥士三：最後一擊定格中停在打中那一格
    Object.assign(r, { want: 'clashR', key: f.finKey, loop: false, fade: 0.1, ...(fz ? { setT: fz.hit } : { free: true }), amp: f.kickCombo ? 1 : 2.2, upper: true });
  } else if (f.roll) {
    once('roll', 'roll' + f.roll.dx.toFixed(2) + f.roll.dz.toFixed(2) + (f.roll.t < 0.03 ? 'a' : 'b'), C.roll ? C.roll.duration / 0.4 : 1);
    r.key = 'roll'; r.yaw = Math.atan2(f.roll.dx, f.roll.dz);
  } else if (f.parry || f.parryOk > 0) {
    if (C.parry) {                                                      // 彈反：Inward Block。按下後很快擋到位（PARRY_RISE 秒），判定時間內停在擋住的姿勢，之後才收手
      const D = C.parry.duration, pk = Math.min(D, PARRY_PEAK);
      const t = f.parry ? f.parry.t : 0;
      const ct = f.parry ? (t < PARRY_RISE ? pk * t / PARRY_RISE : t < PARRY_WIN ? pk : pk + (D - pk) * Math.min(1, (t - PARRY_WIN) / PARRY_MISS))
                         : pk + (D - pk) * Math.max(0, 1 - f.parryOk / 0.4);   // 彈反成功：從擋住的姿勢收手
      Object.assign(r, { want: 'parry', key: 'parry' + f.parryUid, loop: false, fade: 0.04, setT: ct });
    }
    else Object.assign(r, { want: 'block', key: 'parry', fade: 0.05 });   // 沒有專用動作時：雙臂擋在身前（Body Block）
  } else if (f.shielding) {
    Object.assign(r, { want: 'block', key: 'guard', fade: 0.06 });      // 防禦：Body Block
  } else if (m && m.id === 'taunt') {
    Object.assign(r, { want: 'taunt', key: 'taunt' + m.uid, loop: true, ts: m.def.speed || 1, startAt: 0, fade: 0.1 });   // 嘲諷：Silly Dancing（加快、幅度放大；按住會重複跳）
    r.amp = m.def.amp || 1;
  } else if (m && m.id === 'strong') {
    if (m.phase === 'startup' || m.phase === 'charge') {              // 蓄力：上勾拳的蓄勢姿勢慢慢往後拉，停在出拳前
      const ow = f.alt && f.alt.win && f.alt.win.strong;                 // 角色自己的 L（鬥士二：蹲低停住蓄力）
      const imp = (f.alt && f.alt.impact && f.alt.impact.strong) ?? rigAssets.impact.strong ?? 0.5;
      Object.assign(r, { want: 'strong', key: 'strong' + m.uid, loop: false, ts: 0.35, startAt: ow ? ow.start : Math.max(0, imp - 0.35), fade: 0.08 });
      r.charge = ow ? ow.charge : imp - 0.1;
    } else attack('strong', m, 0.04);
  } else if (m && m.id === 'slam') {
    Object.assign(r, { want: f.alt && f.alt.slamT ? 'slamMove' : 'slam', key: 'slam' + m.uid, loop: false, fade: 0.08, slam: m.phase });   // 鬥士二：Flip Kick
  } else if (m && MOVE_CLIP[m.id]) {
    attack(MOVE_CLIP[m.id], m, (m.def.startup || 0.05) + (m.su || 0));
    if (m.id === 'upSpec') r.spin = true;
  } else if (!f.ground) {
    once('jump', 'air' + M.airSeq, 1.3, C.jump ? C.jump.duration * 0.3 : 0, 0.1);   // 略過起跳前的下蹲
    r.fadeOut = 0.06;
  } else if (sp > 1.2) {
    const rs = ((f.alt && f.alt.runRaw) || rigAssets.runRaw || 0) * (rigAssets.scale || 1);            // 跑步動作原速時的前進速度
    const cad = (f.alt && f.alt.run && f.alt.run.cadence) || 1;   // 步頻倍率（鬥士二 0.75：2026-12-08 使用者「腿不用動那麼快」）
    Object.assign(r, { want: 'run', key: 'run', ts: (rs > 1 ? Math.max(0.45, Math.min(1.9, sp / rs)) : Math.max(0.6, sp / 5.5)) * cad, yaw: Math.atan2(f.vx, f.vz) });   // 跑步時轉向前進方向
    if (f.alt && f.alt.turnYaw) runTurn(f, M, f.alt, r);
  }
  if (M.turn && r.want !== 'turnL' && r.want !== 'turnR') M.turn = null;   // 轉身被別的動作打斷（出招、跳、停下來）
  return r;
  // 攻擊動作：讓「命中瞬間」對上判定開始；收招部分依招式長度加快
  //   起手：從命中前 0.3 秒開始播（保留蓄勢的動作），加速到剛好在判定開始時打到最遠
  //   收招：從命中點往後播 0.4 秒（把手腳收回來），長度配合招式的判定＋收招時間，之後接下一段或待機
  function attack(name, mv, lead) {
    const own = f.alt && f.alt.impact && f.alt.impact[name] != null;   // 角色自己的動作（鬥士二的踢）：用自己的命中時間，不套共用動作的視窗、放大
    const n = C[name] || own ? name : 'jab1', imp = own ? f.alt.impact[n] : rigAssets.impact[n] ?? 0.3, win = !own && RIG_CLIPS[n] && RIG_CLIPS[n].win;
    const dur = own ? f.alt.clips[n].duration : C[n].duration;
    const ow = own && f.alt.win && f.alt.win[n];
    const jt = own && f.jabT && f.jabT[n];                // 指定時間的 J（鬥士四）：整段都播、照原速
    const start = ow ? ow.charge : win ? win.start : jt ? 0 : Math.max(0, imp - 0.3), follow = win ? win.end - imp : jt ? dur - imp : Math.min(0.4, dur - imp);
    const act = mv.act ?? mv.def.active, recv = mv.rec ?? mv.def.recovery;
    const elapsed = mv.phase === 'startup' ? mv.pt : lead;         // 中途接上時（例如連段）不要重播起手
    const ts1 = Math.max(1, Math.min(6, (imp - start) / Math.max(0.04, lead)));
    const ts2 = Math.max(0.8, Math.min(3.2, follow / ((act || 0.1) + (recv || 0.3))));
    once(n, name + mv.uid, ts1, Math.min(imp, start + elapsed * ts1), 0.09);
    // 收手動作剛好播到招式結束（打空、被擋時收招較久，動作就放慢），不會提早播完後定格
    const rec = recTime(mv);
    const left = mv.phase === 'recovery' ? rec - mv.pt : mv.phase === 'active' && act < 5 ? act - mv.pt + rec : null;
    if (ow && mv.phase !== 'startup' && mv.phase !== 'charge') r.jumpTo = imp - (ow.lead ?? 0.12);   // 放開就打中：動畫直接接到快踢到的姿勢（中間起跳的部分來不及播）
    r.atk = { left, imp, ts1, ts2, start, end: imp + follow, amp: own ? 1 : mv.def.amp || (RIG_CLIPS[n] && RIG_CLIPS[n].amp) || 1, legsOnly: !own && !!(RIG_CLIPS[n] && RIG_CLIPS[n].ampLegsOnly), jabLeg: own && f.alt.jabLeg ? f.alt.jabLeg[n] || null : null };
    if (jt && jt.smooth && mv.hits && !JMAP_OFF) r.atk.setT = jabClipT(jt, mv, imp, dur);   // smooth（鬥士四的 J）：動畫時間直接跟著招式走（見 jabClipT）；RYZEN 的 J 照原本
  }
}
// 誇大攻擊動作：以待機姿勢為基準，把上半身、手臂、腿的旋轉幅度乘上 animAmp
const AMP_BONES = ['Spine', 'Spine1', 'Spine2', 'Neck', 'LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm',
  'LeftForeArm', 'RightForeArm', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg'].map(n => 'mixamorig' + n);
const _q = new THREE.Quaternion(), _qi = new THREE.Quaternion();
// 程式對骨頭做的額外調整（放大、轉腰、腿、瞄準）每一幀都要從「動作檔原本的姿勢」開始算。
//   動作停在同一格時（蓄力、連段等按鍵），動畫系統不會重寫骨頭，上一幀的調整會留著、越疊越多（身體一直下沉、一直轉）。
//   所以：改一根骨頭之前先記下原值（touch），下一幀開始時全部還原（untouch）
// ---- 翹小指 ----
//   在所有動作和程式調整之後，把兩手小指的三節骨頭換成「伸直」的姿勢，只在第一節（指根）往外張開、往手背方向翹起，整根手指保持一直線。
//   不管握拳、出拳、被打飛，小指都一直翹著（其他手指照動作握拳）。
//   角度用綁定姿勢（T 字站姿，手心朝下、手指沿著 ±x）算：張開 = 繞「手心法線」轉、翹起 = 繞「前後軸」轉
function setupPinky(model) {
  model.updateMatrixWorld(true);
  const mq = model.getWorldQuaternion(new THREE.Quaternion()).invert();
  const out = [];
  for (const [side, sgn] of [['Left', 1], ['Right', -1]]) {
    // 第二版身體的手只有拇指＋三根手指（Meshy 把手指併在一起生成），Mixamo 綁出來沒有小指 → 用最外側的「無名指」當小指
    let bones = [1, 2, 3].map(i => model.getObjectByName(`mixamorig${side}HandPinky${i}`));
    if (bones.some(b => !b)) bones = [1, 2, 3].map(i => model.getObjectByName(`mixamorig${side}HandRing${i}`));
    if (bones.some(b => !b)) continue;
    const bindW = mq.clone().multiply(bones[0].getWorldQuaternion(new THREE.Quaternion()));   // 第一節在模型座標裡的朝向
    const toLocal = axis => axis.clone().applyQuaternion(bindW.clone().invert()).normalize();
    out.push({ bones, bind: bones.map(b => b.quaternion.clone()), sgn,
      spreadAxis: toLocal(new THREE.Vector3(0, 1, 0)), liftAxis: toLocal(new THREE.Vector3(0, 0, 1)) });
  }
  return out;
}
const _pq = new THREE.Quaternion(), _pq2 = new THREE.Quaternion();
function applyPinky(M) {
  if (!M.pinky || !(P.f1Pinky > 0)) return;
  const k = P.f1Pinky, sp = P.f1PinkySpread * Math.PI / 180 * k, lf = P.f1PinkyLift * Math.PI / 180 * k;
  for (const h of M.pinky) {
    h.bones.forEach((b, i) => {
      touch(M, b);
      // 從動作的姿勢往「伸直」拉（k = 1 時完全伸直）
      b.quaternion.slerp(h.bind[i], k);
      if (i === 0) {
        _pq.setFromAxisAngle(h.spreadAxis, sp * h.sgn); _pq2.setFromAxisAngle(h.liftAxis, lf * h.sgn);
        b.quaternion.multiply(_pq).multiply(_pq2);
      }                                   // 第二、三節完全伸直（不再彎，彎了看起來像骨折）
    });
  }
}
function touch(M, b, pos) {
  const sv = M.sv ??= [], i = M.svN = (M.svN || 0) + 1;
  const e = sv[i - 1] ??= { b: null, q: new THREE.Quaternion(), p: new THREE.Vector3(), hasP: false };
  e.b = b; e.q.copy(b.quaternion); e.hasP = !!pos; if (pos) e.p.copy(b.position);
}
// 手臂往外張（繞身體的前後軸轉上臂）：鬥士四跑步時前臂的大護套不陷進燈籠褲
const _saQ = new THREE.Quaternion(), _saR = new THREE.Quaternion(), _saI = new THREE.Quaternion(), _saV = new THREE.Vector3();
function spreadArms(M, deg, sh = 0) {   // deg：上臂繞身體前方軸往外張（負＝往內收）；sh：鎖骨（肩膀）同一個軸轉（負＝肩膀往下壓、變窄；手臂會跟著一起轉）
  M.model.getWorldQuaternion(_saQ); _saV.set(0, 0, 1).applyQuaternion(_saQ).normalize();   // 身體前方（模型面向 +z）
  for (const [n, s] of [['Left', 1], ['Right', -1]]) for (const [part, d] of [['Shoulder', sh], ['Arm', deg]]) {
    if (!d) continue;
    const b = (M.armB ??= {})[n + part] ??= M.model.getObjectByName(`mixamorig${n}${part}`); if (!b) continue;
    touch(M, b); b.parent.getWorldQuaternion(_saQ); _saI.copy(_saQ).invert();
    _saR.setFromAxisAngle(_saV, s * d * Math.PI / 180);
    b.quaternion.premultiply(_saI.multiply(_saR).multiply(_saQ));   // 世界座標的轉動換成骨頭自己的：P⁻¹ R P
  }
}
// 跑步時背打直（2026-12-14 RYZEN 使用者：「跑步的時候不要像駝背的感覺，上半身再低一點，但是上半身是打直的」＋畫線「腰桿要像這樣打直」）
//   做法：腰（Spine）到脖子拉一條直線，三節脊椎（Spine、Spine1、Spine2）各自轉到對齊這條線 → 背是一直線、不拱；頭維持原本朝向（眼睛照樣看前面）
//   k：打直的程度（1＝完全一直線）；lean：這條線再往前壓幾度（上半身更低）
const _sbA = new THREE.Vector3(), _sbB = new THREE.Vector3(), _sbC = new THREE.Vector3(), _sbH = new THREE.Quaternion(), _sbI = new THREE.Quaternion();
function straightBack(M, k, lean) {
  const B = M.armB ??= {}, g = n => B[n] ??= M.model.getObjectByName(`mixamorig${n}`);
  const ch = ['Spine', 'Spine1', 'Spine2', 'Neck'].map(g), head = g('Head'); if (ch.some(b => !b) || !head) return;
  M.model.updateMatrixWorld(true);
  head.getWorldQuaternion(_sbH);                                                         // 頭原本的朝向：最後還原
  ch[0].getWorldPosition(_sbA); ch[3].getWorldPosition(_sbC); _sbC.sub(_sbA).normalize();   // 腰到脖子的連線
  if (lean) { M.model.getWorldQuaternion(_saQ); _saV.set(1, 0, 0).applyQuaternion(_saQ).normalize(); _sbC.applyAxisAngle(_saV, lean * Math.PI / 180); }   // 繞身體左右軸：正＝往前壓
  for (let i = 0; i < 3; i++) {
    const b = ch[i]; b.getWorldPosition(_sbA); ch[i + 1].getWorldPosition(_sbB); _sbB.sub(_sbA).normalize();
    _saR.setFromUnitVectors(_sbB, _sbC); if (k < 1) _saR.slerp(_sbI, 1 - k);
    touch(M, b); b.parent.getWorldQuaternion(_saQ); _saI.copy(_saQ).invert();
    b.quaternion.premultiply(_saI.multiply(_saR).multiply(_saQ));                        // 世界座標的轉動換成骨頭自己的：P⁻¹ R P
    b.updateMatrixWorld(true);
  }
  touch(M, head); head.parent.getWorldQuaternion(_saQ); head.quaternion.copy(_saQ.invert().multiply(_sbH)); head.updateMatrixWorld(true);
}
// 選角亮相的微調（2026-12-13 使用者看 AZRA 選角影片：「拳頭角度不對，手腕再轉一點」「整個身體往畫面左邊轉一點」）
//   pickYaw：整個身體繞垂直軸轉幾度（負＝往畫面左邊轉；AZRA 用 −20）
//   藍紋常亮：pickGlow（fighters/fighter5/stripes.js；AZRA 用 2，出手最亮是 6）；背後圓環的綠鏽本來就跟著藍紋一起亮
//   pickWrist：{ twist, roll, flex } 幾度，左右手鏡像：twist＝繞前臂轉（正＝拳頭往外翻；使用者從對照圖挑 twist +40）、roll＝繞身體前方軸轉（正＝拳頭上緣往中線倒）、flex＝繞左右軸轉（正＝手腕往手背那邊折）
const _ptQ = new THREE.Quaternion(), _ptP = new THREE.Quaternion(), _ptI = new THREE.Quaternion(), _ptA = new THREE.Vector3(), _ptF = new THREE.Vector3(), _ptS = new THREE.Vector3();
function pickTweak(M, A) {
  if (A.pickYaw) M.pivot.rotation.y += A.pickYaw * Math.PI / 180;
  if (A.pickPosture) pickPosture(M, A.pickPosture);
  const W = A.pickWrist; if (!W) return;
  M.pivot.updateMatrixWorld(true);
  M.model.getWorldQuaternion(_ptQ); _ptF.set(0, 0, 1).applyQuaternion(_ptQ).normalize(); _ptS.set(1, 0, 0).applyQuaternion(_ptQ).normalize();   // 身體前方、身體左邊（模型面向 +z）
  for (const [n, s] of [['Left', 1], ['Right', -1]]) {
    const b = (M.armB ??= {})[n + 'Hand'] ??= M.model.getObjectByName('mixamorig' + n + 'Hand'); if (!b) continue;
    touch(M, b);
    for (const [k, axis] of [['flex', _ptS], ['roll', _ptF], ['twist', null]]) {
      const d = W[k]; if (!d) continue;
      b.parent.getWorldQuaternion(_ptP); _ptI.copy(_ptP).invert();
      if (axis) _ptA.copy(axis); else { b.getWorldQuaternion(_ptQ); _ptA.set(0, 1, 0).applyQuaternion(_ptQ).normalize(); }   // twist：手骨自己的長軸（手腕 → 手指）
      const sg = k === 'flex' ? 1 : s;
      b.quaternion.premultiply(_ptI.clone().multiply(new THREE.Quaternion().setFromAxisAngle(_ptA, sg * d * Math.PI / 180)).multiply(_ptP));   // 世界座標的轉動換成骨頭自己的：P⁻¹ R P
      b.updateMatrixWorld(true);
    }
  }
}
// 選角站姿修正（2026-12-14 使用者看 RYZEN 選角影片：「肩膀不要一直垂著，站得挺一點」）—— 動作原檔不動，選角時每格疊上去：
//   chest：胸椎往後挺幾度（平均分給 Spine、Spine1、Spine2）；head：脖子、頭往前補回幾度（不然整個人往後仰、下巴抬高，平視要跟 chest 差不多）
//   up：鎖骨往上抬幾度（肩膀不垂）；back：鎖骨往後收幾度（肩膀不往前圓）。網址 ?posture=胸,頭,抬,收 可以試別的值
const _ppU = new THREE.Vector3(), _ppS = new THREE.Vector3(), _ppQ = new THREE.Quaternion(), _ppP = new THREE.Quaternion(), _ppR = new THREE.Quaternion();
const POSTURE_QS = (() => { const v = new URLSearchParams(location.search).get('posture'); if (!v) return null; const [chest, head, up, back] = v.split(',').map(Number); return { chest, head, up, back }; })();
function pickPosture(M, P0) {
  const P = POSTURE_QS || P0; M.pivot.updateMatrixWorld(true);
  M.model.getWorldQuaternion(_ppQ); _ppS.set(1, 0, 0).applyQuaternion(_ppQ).normalize(); _ppU.set(0, 1, 0).applyQuaternion(_ppQ).normalize();   // 身體左邊、身體上方（模型面向 +z）
  const turn = (name, axis, deg) => { if (!deg) return; const b = (M.armB ??= {})[name] ??= M.model.getObjectByName('mixamorig' + name); if (!b) return;
    touch(M, b); b.parent.getWorldQuaternion(_ppP); const inv = _ppP.clone().invert();
    b.quaternion.premultiply(inv.multiply(_ppR.setFromAxisAngle(axis, deg * Math.PI / 180)).multiply(_ppP)); b.updateMatrixWorld(true); };   // 世界座標的轉動換成骨頭自己的：P⁻¹ R P
  for (const n of ['Spine', 'Spine1', 'Spine2']) turn(n, _ppS, -(P.chest || 0) / 3);   // 繞身體左右軸：負＝往後挺
  turn('Neck', _ppS, (P.head || 0) * 0.5); turn('Head', _ppS, (P.head || 0) * 0.5);
  turn('LeftShoulder', _ppU, P.back || 0); turn('RightShoulder', _ppU, -(P.back || 0));   // 繞上下軸：左鎖骨正＝往後、右鎖骨相反
  M.model.getWorldQuaternion(_ppQ); const F = new THREE.Vector3(0, 0, 1).applyQuaternion(_ppQ).normalize();
  turn('LeftShoulder', F, P.up || 0); turn('RightShoulder', F, -(P.up || 0));   // 繞前後軸：正＝往上抬（同 spreadArms 的 sh）
  // 上臂轉回原本的方向：肩膀（關節位置）往上、往後移，手臂還是照動作自然垂著（不然整隻手跟著往外張開）
  turn('LeftArm', F, -(P.up || 0)); turn('RightArm', F, P.up || 0); turn('LeftArm', _ppU, -(P.back || 0)); turn('RightArm', _ppU, P.back || 0);
}
function untouch(M) {
  const sv = M.sv; if (!sv) return;
  for (let i = (M.svN || 0) - 1; i >= 0; i--) { const e = sv[i]; e.b.quaternion.copy(e.q); if (e.hasP) e.b.position.copy(e.p); }   // 反向還原：同一根骨頭被記了兩次時回到最早的值
  M.svN = 0;
}
// 哪一隻腳在踢：命中時間大腿相對開頭轉最多的那邊（左右相反版自動換腳）
function kickSide(clip, t) {
  const ang = sd => { const tr = clip.tracks.find(k => k.name === `mixamorig${sd}UpLeg.quaternion`); if (!tr) return 0;
    const it = tr.createInterpolant(), a = new THREE.Quaternion().fromArray(it.evaluate(0)); return a.angleTo(new THREE.Quaternion().fromArray(it.evaluate(t))); };
  return ang('Left') > ang('Right') ? 'Left' : 'Right';
}
// 踢腿限高（鬥士三的 J 前兩下）：踢的那隻腳踝超過 cap（公尺 × 體型倍率，從腳底算）的部分壓縮成 soft 倍 —— 整條腿繞髖關節往下轉，膝蓋彎法不變
//   只動超過的那段：起腳、收腳照原檔；w 平滑進出
const _k1 = new THREE.Vector3(), _k2 = new THREE.Vector3(), _k3 = new THREE.Vector3(), _kq = new THREE.Quaternion(), _kp = new THREE.Quaternion();
function capKick(f, J, w) {
  const M = f.model, bn = n => (M.bones ??= {})[n] ??= M.model.getObjectByName('mixamorig' + n);
  const up = bn(J.side + 'UpLeg'), foot = bn(J.side + 'Foot');
  if (!up || !foot || !platform || w < 0.01) return;
  f.mesh.updateMatrixWorld(true);
  up.getWorldPosition(_k1); foot.getWorldPosition(_k2); platform.worldToLocal(_k1); platform.worldToLocal(_k2);
  const H = f.y + J.cap * f.size, fy = _k2.y;
  if (fy <= H) return;
  const want = fy - (fy - H) * (1 - (J.soft ?? 0.2)) * Math.min(1, w);
  _k2.sub(_k1); const L = _k2.length(), hl = Math.hypot(_k2.x, _k2.z);
  if (L < 1e-3 || hl < 1e-3) return;
  const dy = Math.max(-0.98 * L, Math.min(0.98 * L, want - _k1.y)), nh = Math.sqrt(L * L - dy * dy);
  _k3.set(_k2.x / hl * nh, dy, _k2.z / hl * nh);
  _kq.setFromUnitVectors(_k2.normalize(), _k3.normalize());            // 平台座標裡的轉動
  platform.getWorldQuaternion(_kp); _kq.premultiply(_kp).multiply(_kp.invert());   // → 世界座標
  touch(M, up);
  up.parent.getWorldQuaternion(_kp);
  up.quaternion.premultiply(_kp).premultiply(_kq).premultiply(_kp.invert());     // 世界座標的轉動 → 換回骨頭自己的座標
}
// 踢腿不穿進對手（鬥士三的 J 前兩下壓低後）：腳踝沿兩人連線超過「對手胸口 − clear」的部分，膝蓋多彎把腳收回來（近距離出腿的樣子）
const _kt = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
function clearKick(f, J) {
  const M = f.model, bn = (m, n) => (m.bones ??= {})[n] ??= m.model.getObjectByName('mixamorig' + n);
  let o = null, od = Infinity;
  for (const g of fighters) { if (g === f || !g.model || g.dead > 0 || g.out) continue; const d = Math.hypot(g.x - f.x, g.z - f.z); if (d < od) { od = d; o = g; } }
  if (!o || od < 0.05) return;
  const up = bn(M, J.side + 'UpLeg'), knee = bn(M, J.side + 'Leg'), foot = bn(M, J.side + 'Foot'), chest = bn(o.model, 'Spine2');
  if (!up || !knee || !foot || !chest) return;
  f.mesh.updateMatrixWorld(true); o.mesh.updateMatrixWorld(true);
  const ux = (o.x - f.x) / od, uz = (o.z - f.z) / od;
  foot.getWorldPosition(_k2); platform.worldToLocal(_k1.copy(_k2));
  chest.getWorldPosition(_k3); platform.worldToLocal(_k3);
  if (_k1.y < o.y + 0.45 * o.size || _k1.y > o.y + 1.55 * o.size) return;          // 腳不在對手身體的高度（腰到肩膀）
  const lim = (_k3.x - f.x) * ux + (_k3.z - f.z) * uz - J.clear * o.size, along = (_k1.x - f.x) * ux + (_k1.z - f.z) * uz;
  if (along <= lim) return;
  _k1.x -= ux * (along - lim); _k1.z -= uz * (along - lim);
  _kt.p.copy(platform.localToWorld(_k1)); foot.getWorldQuaternion(_kt.q);
  touch(M, up); touch(M, knee); touch(M, foot);
  legIK(up, knee, foot, _kt);
}
function exaggerate(f, dt) {
  const M = f.model;
  M.amp = (M.amp ?? 0) + ((M.isAtk ? 1 : 0) - (M.amp ?? 0)) * Math.min(1, dt * 12);   // 平滑進出，不會突然變形
  // jabLeg（鬥士三的 J 前兩下，2026-12-12 使用者「腿踢太高了，動作可以小一點」）：amp 取代放大倍率（0 = 照原檔、不放大）
  const J = M.jabLeg, k = 1 + (P.animAmp - 1) * (J ? J.amp ?? 1 : M.atkAmp || 1) * M.amp;
  if (k <= 1.001 || !rigAssets.refPose) return;
  if (!M.ampBones) M.ampBones = AMP_BONES.map(n => M.model.getObjectByName(n)).filter(Boolean);
  for (const b of M.ampBones) {
    if (M.legsOnly && !/Leg/.test(b.name)) continue;
    if (M.upperOnly && !/Spine|Neck/.test(b.name)) continue;   // 只放大軀幹：手臂和腿照原本的動作 —— 手不會亂甩、腳留在地上，力道從身體來
    const ref = rigAssets.refPose[b.name];
    if (!ref) continue;
    _qi.copy(ref).invert();
    _q.copy(_qi).multiply(b.quaternion);            // 相對於待機姿勢的轉動
    if (_q.w < 0) { _q.x = -_q.x; _q.y = -_q.y; _q.z = -_q.z; _q.w = -_q.w; }
    const ang = 2 * Math.acos(Math.min(1, _q.w));
    if (ang < 1e-4) continue;
    // 大角度的轉動（例如旋轉踢）放大會翻轉變形：60° 以內完整放大，超過後逐漸減弱，140° 以上不放大
    const fall = Math.max(0, Math.min(1, 1 - (ang - 1.05) / 1.4));
    const s = Math.sin(ang / 2), na = Math.min(Math.PI * 0.92, ang * (1 + (k - 1) * fall));
    _q.set(_q.x / s * Math.sin(na / 2), _q.y / s * Math.sin(na / 2), _q.z / s * Math.sin(na / 2), Math.cos(na / 2));
    touch(M, b); b.quaternion.copy(ref).multiply(_q);
  }
}
// 瞄準：把出拳那隻手的上臂轉向對手的臉，拳頭才會打在頭上（原本的動作加上幅度放大後，拳頭會揮到頭頂上方）
//   w：0 = 不修正，1 = 完全對準；只在拳頭快打到和剛打到的那一小段時間作用，其他時候是原本的動作
const _aq = new THREE.Quaternion(), _ap = new THREE.Quaternion(), _a1 = new THREE.Vector3(), _a2 = new THREE.Vector3(), _a3 = new THREE.Vector3();
function aimPunch(f, v, side, w) {
  const M = f.model, vm = v.model; if (!M || !vm) return;
  const bn = (m, n) => (m.bones ??= {})[n] ??= m.model.getObjectByName('mixamorig' + n);
  const arm = bn(M, side < 0 ? 'LeftArm' : 'RightArm'), hand = bn(M, side < 0 ? 'LeftHand' : 'RightHand'), head = bn(vm, 'Head');
  if (!arm || !hand || !head) return;
  f.mesh.updateMatrixWorld(true);
  arm.getWorldPosition(_a1); hand.getWorldPosition(_a2); head.getWorldPosition(_a3);
  _a3.y += AIM_Y;
  _a2.sub(_a1); _a3.sub(_a1);
  if (_a2.lengthSq() < 1e-6 || _a3.lengthSq() < 1e-6) return;
  _aq.setFromUnitVectors(_a2.normalize(), _a3.normalize());
  const ang = 2 * Math.acos(Math.min(1, Math.abs(_aq.w)));
  _aq.slerp(_ap.identity(), 1 - Math.max(0, Math.min(1, w)) * (ang > 1.5 ? 1.5 / ang : 1));   // 最多修正約 86°，不會把手臂扭壞
  touch(M, arm);
  arm.parent.getWorldQuaternion(_ap);
  arm.quaternion.premultiply(_ap).premultiply(_aq).premultiply(_ap.invert());           // 世界座標的轉動 → 換回骨頭自己的座標
}
// 鬥士四的 J（指定時間的 J）：動畫時間直接由「招式進行到哪」換算（2026-12-13 使用者：三下 J 要整個更流暢）
//   原本跟其他招式一樣用「速度去追」：起手先慢後快（0.6→1.3 倍）、打中後再調速度配合收招、播完了還沒輪到下一段就停著等
//   → 每段一慢一快、段和段之間頓一下；J3 上勾拳 2.8 倍之後突然變 1 倍。
//   改成錨點對應：出招 ↔ 動作 0、第一拳 ↔ 命中、之後每一拳 ↔ 每一拳、收招結束 ↔ 動作結束，中間用單調三次曲線連（速度連續）
//   打中時 J1、J2 剛好是原速（遊戲時間本來就照動作檔訂的）、J1 結束的姿勢＝J2 開始的姿勢 → 連起來是一整串
//   jt.v0：起手一開始的速度（J3 蹲下那段快、越接近上勾拳越接近原速）。jabT 有 smooth 的才用（RYZEN 的 J 使用者看過了、照原本）。?jmap=off 回原本的做法
const JMAP_OFF = /jmap=off/.test(location.search);
const DRIVE_OFF = /drive=off/.test(location.search);
// 出拳帶動：回傳 { sp：胸椎往哪轉（-1..1，正＝右拳那邊甩出去）、hp：髖部（比胸椎早開始轉）、w：出拳程度 0..1、c：蓄力程度 0..1 }
//   起手：先往反方向扭緊（coil），出拳前 lead 秒開始甩；一段打兩拳：打完第一拳停在那邊（正好是下一拳的蓄力方向），接近下一拳時甩向另一邊
function punchDrive(m, D) {
  const d = m.def, S0 = (d.startup || 0) + (m.su || 0), sides = D.sides, hits = m.hits || [0], L = D.lead ?? 0.10, coil = D.coil ?? 0.45;
  const ADV_S = 0.06, ADV_H = 0.10;   // 提前量：彈簧追目標會慢一點 → 目標提早到位，「打到的那一格」髖和胸都已經轉過去（2026-12-13 量：沒提前時打到瞬間胸椎還是 0）
  const ramp = (t, lead) => { const x = Math.max(0, Math.min(1, 1 - t / Math.max(lead, 1e-3))); return x * x * (3 - 2 * x); };   // t：離打到還有幾秒
  let a, b, tn;                                                                  // a：現在停在哪、b：下一拳要甩去哪、tn：離下一拳幾秒
  if (m.phase === 'startup' || m.phase === 'charge') { a = -sides[0] * coil; b = sides[0]; tn = m.phase === 'charge' ? Infinity : S0 - m.pt; }
  else if (m.phase === 'active') { let k = 0; while (k + 1 < hits.length && m.pt >= hits[k + 1]) k++;
    const s = sides[Math.min(k, sides.length - 1)];
    if (k + 1 < hits.length) { a = s * 0.7; b = sides[Math.min(k + 1, sides.length - 1)]; tn = hits[k + 1] - m.pt; } else { a = b = s; tn = 0; } }
  else { a = b = sides[sides.length - 1] * 0.3; tn = 0; }
  const wS = tn === Infinity ? 0 : ramp(tn - ADV_S, L), wH = tn === Infinity ? 0 : ramp(tn - ADV_H, L), wind = m.phase === 'startup' || m.phase === 'charge';
  // 伸手（D.reach）：每一拳快打到時那隻手往前伸（提前 0.04 秒到位）、打到後停 0.05 秒再用 0.10 秒收回；左右手各自算（rl、rr：0～1）
  let rl = 0, rr = 0;
  if (D.reach) {
    const add = (s, v) => { if (s < 0) rl = Math.max(rl, v); else rr = Math.max(rr, v); };
    const fall = e => { const x = Math.max(0, Math.min(1, (e - 0.05) / 0.10)); return 1 - x * x * (3 - 2 * x); };
    if (m.phase === 'startup') add(sides[0], ramp(S0 - m.pt - 0.04, 0.09));
    else if (m.phase === 'active') { let k = 0; while (k + 1 < hits.length && m.pt >= hits[k + 1]) k++;
      add(sides[Math.min(k, sides.length - 1)], fall(m.pt - hits[k]));
      if (k + 1 < hits.length) add(sides[Math.min(k + 1, sides.length - 1)], ramp(hits[k + 1] - m.pt - 0.04, 0.09)); }
    else if (m.phase !== 'charge') add(sides[sides.length - 1], fall((m.act ?? d.active) - hits[hits.length - 1] + m.pt));
  }
  return { sp: a + (b - a) * wS, hp: a + (b - a) * wH, w: Math.max(D.hold || 0, wind ? wS : m.phase === 'active' ? 1 : 0.2), c: wind ? 1 - wS : 0, rl, rr };   // hold：起手、收招時也至少壓在前面這麼多（連按時不回正）
}
// 對手離多遠 → 0（近）～1（判定最遠）；前面沒人＝0.5。平滑過，對手被打退時不會跳
function driveFar(f, F, dt) {
  const M = f.model, o = f.opp; let t = 0.5;
  if (o && !(o.dead > 0) && !o.out) t = Math.max(0, Math.min(1, (Math.hypot(o.x - f.x, o.z - f.z) / CHAR_SCALE - F.near) / (F.far - F.near)));
  M.driveFar ??= t; sdamp(M, 'driveFar', t, 0.08, dt); return M.driveFar;
}
// 伸手打到人：出拳那隻手的手腕往前推（手臂兩節 IK：手肘伸直到剛好、上臂帶過去、手掌角度不變），推到對手身上為止；前面沒人就伸固定的長度
const _rT = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, _rd = new THREE.Vector3(), _rp = new THREE.Vector3(), _ro = new THREE.Vector3();
function reachPunch(f, dv, D, dt) {
  const M = f.model; M.reachL ??= 0; M.reachR ??= 0;
  sdamp(M, 'reachL', dv ? dv.rl : 0, 0.03, dt); sdamp(M, 'reachR', dv ? dv.rr : 0, 0.03, dt);
  if (D && D.reach) M.reachCfg = D.reach;
  const R = M.reachCfg; if (!R || (M.reachL < 0.01 && M.reachR < 0.01)) return;
  const bn = n => (M.bones ??= {})[n] ??= M.model.getObjectByName('mixamorig' + n);
  f.mesh.updateMatrixWorld(true); f.mesh.getWorldPosition(_rp);
  f.mesh.getWorldDirection(_rd); _rd.y = 0; if (_rd.lengthSq() < 1e-6) return; _rd.normalize();
  const o = f.opp; let dist = Infinity;
  if (o && o.mesh && !(o.dead > 0) && !o.out) { o.mesh.getWorldPosition(_ro); const dx = _ro.x - _rp.x, dz = _ro.z - _rp.z, d = Math.hypot(dx, dz);
    if (d > 0.05 && (dx * _rd.x + dz * _rd.z) / d > 0.6 && Math.abs(_ro.y - _rp.y) < 0.9 && d < 2.6 * CHAR_SCALE) { dist = d; _rd.set(dx / d, 0, dz / d); } }
  for (const side of [-1, 1]) {
    const w = side < 0 ? M.reachL : M.reachR; if (w < 0.01) continue;
    const S = side < 0 ? 'Left' : 'Right', arm = bn(S + 'Arm'), fore = bn(S + 'ForeArm'), hand = bn(S + 'Hand'); if (!arm || !fore || !hand) continue;
    hand.getWorldPosition(_rT.p); hand.getWorldQuaternion(_rT.q);
    const along = (_rT.p.x - _rp.x) * _rd.x + (_rT.p.z - _rp.z) * _rd.z;
    const need = dist < Infinity ? dist - R.body * CHAR_SCALE - along : R.air * CHAR_SCALE;
    const ext = Math.max(0, Math.min(R.max * CHAR_SCALE, need)) * w; if (ext < 0.005) continue;
    _rT.p.addScaledVector(_rd, ext);
    touch(M, arm); touch(M, fore); touch(M, hand);
    legIK(arm, fore, hand, _rT);
  }
}
function jabClipT(jt, mv, imp, dur) {
  const d = mv.def, S0 = (d.startup || 0) + (mv.su || 0), act = mv.act ?? d.active;
  const tau = mv.phase === 'startup' ? mv.pt : mv.phase === 'active' ? S0 + mv.pt : S0 + act + mv.pt;
  const X = [0, S0], Y = [0, imp];
  for (let i = 1; i < mv.hits.length; i++) { X.push(S0 + mv.hits[i]); Y.push(imp + mv.hits[i]); }   // 一段裡的第二拳：遊戲時間和動作時間間隔一樣
  X.push(Math.max(X[X.length - 1] + 0.02, S0 + act + recTime(mv))); Y.push(dur);
  const n = X.length, sec = [], tan = [];
  for (let i = 0; i < n - 1; i++) sec.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i]));
  for (let i = 0; i < n; i++) {
    if (i === 0) tan.push(Math.min(jt.v0 ?? sec[0], 3 * sec[0]));
    else if (i === n - 1) tan.push(sec[n - 2]);
    else tan.push(sec[i - 1] > 0 && sec[i] > 0 ? 2 * sec[i - 1] * sec[i] / (sec[i - 1] + sec[i]) : 0);   // 調和平均：單調、不會衝過頭
  }
  if (tau <= 0) return 0;
  if (tau >= X[n - 1]) return dur;
  let k = 0; while (k < n - 2 && tau > X[k + 1]) k++;
  const h = X[k + 1] - X[k], t = (tau - X[k]) / h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * Y[k] + (t3 - 2 * t2 + t) * h * tan[k] + (-2 * t3 + 3 * t2) * Y[k + 1] + (t3 - t2) * h * tan[k + 1];
}
// 動作銜接用：記下每一根骨頭的姿勢（切換動作時從這個姿勢過渡），以及過渡中的混合
const BLEND_K = 1.25;                    // 過渡時間的倍率（相對於原本設定的淡入時間）
const _bq = new THREE.Quaternion();
function blendPose(M, dt) {
  const bones = M.allBones ??= (() => { const a = []; M.model.traverse(o => { if (o.isBone) a.push(o); }); return a; })();
  const n = bones.length, pose = M.pose ??= new Float32Array(n * 4 + 3), hips = M.hipsBone ??= M.model.getObjectByName('mixamorigHips');
  if (M.blendDur > 0 && M.snap) {
    M.blendT += dt;
    const u = Math.min(1, M.blendT / M.blendDur), e = 1 - u * u * (3 - 2 * u), sn = M.snap;      // e：還保留多少舊姿勢
    if (u >= 1) M.blendDur = 0;
    else {
      for (let i = 0; i < n; i++) {
        const b = bones[i], j = i * 4;
        _bq.set(sn[j], sn[j + 1], sn[j + 2], sn[j + 3]);
        touch(M, b, b === hips); b.quaternion.slerp(_bq, e);
      }
      if (hips) { const j = n * 4; hips.position.x += (sn[j] - hips.position.x) * e; hips.position.y += (sn[j + 1] - hips.position.y) * e; hips.position.z += (sn[j + 2] - hips.position.z) * e; }
    }
  }
  for (let i = 0; i < n; i++) { const q = bones[i].quaternion, j = i * 4; pose[j] = q.x; pose[j + 1] = q.y; pose[j + 2] = q.z; pose[j + 3] = q.w; }
  if (hips) { const j = n * 4; pose[j] = hips.position.x; pose[j + 1] = hips.position.y; pose[j + 2] = hips.position.z; }
}
// 細節層：視線跟著對手（脖子和頭各轉一半），最多轉約 50°
const _lkA = new THREE.Vector3(), _lkB = new THREE.Vector3(), _lkC = new THREE.Vector3(), _lkQ = new THREE.Quaternion(), _lkI = new THREE.Quaternion();
function lookAtOpp(f, w) {
  const M = f.model, o = f.opp, om = o && o.model; if (!om || w < 0.01 || CHAR_VIEW) return;
  const head = M.headB ??= M.model.getObjectByName('mixamorigHead'), neck = M.neckB ??= M.model.getObjectByName('mixamorigNeck');
  const oh = om.headB ??= om.model.getObjectByName('mixamorigHead');
  if (!head || !neck || !oh) return;
  f.mesh.updateMatrixWorld(true);
  head.getWorldPosition(_lkA); oh.getWorldPosition(_lkB);
  _lkB.sub(_lkA); if (_lkB.lengthSq() < 0.04) return;
  _lkB.normalize();
  head.getWorldQuaternion(_lkQ); _lkC.set(0, 0, 1).applyQuaternion(_lkQ);                 // 頭現在面向哪裡
  _lkQ.setFromUnitVectors(_lkC, _lkB);
  const ang = 2 * Math.acos(Math.min(1, Math.abs(_lkQ.w)));
  if (ang < 0.02 || !Number.isFinite(ang)) return;
  _lkQ.slerp(_lkI.identity(), 1 - 0.5 * w * Math.min(1, 0.9 / ang));                      // 一半給脖子、一半給頭
  touch(M, neck); worldRot(neck, _lkQ); neck.updateMatrixWorld(true);
  touch(M, head); worldRot(head, _lkQ);
}
const STEP_DIST = 0.11, STEP_TIME = 0.13, STEP_LIFT = 0.05;   // 站立踏步：偏離多遠就重踩、一步花多久、抬多高
// 下半身發力：轉動髖部、把重心往前送／往下坐，同時用腿部 IK 把兩隻腳釘在原本踩的位置（膝蓋自動彎曲、伸直）
const _lbA = new THREE.Vector3(), _lbB = new THREE.Vector3(), _lbC = new THREE.Vector3(), _lbD = new THREE.Vector3(), _lbE = new THREE.Vector3(), _lbQ = new THREE.Quaternion();
const _legT = [{ p: new THREE.Vector3(), q: new THREE.Quaternion() }, { p: new THREE.Vector3(), q: new THREE.Quaternion() }];
function sdamp(o, key, tgt, st, dt) {    // 臨界阻尼彈簧：o[key] 平滑地追 tgt，st ≈ 多久追上
  if (!Number.isFinite(o[key])) { if (!sdamp.warned2) { sdamp.warned2 = true; console.warn('sdamp: invalid state', key, o[key], o['v_' + key], tgt, st, dt); } o[key] = 0; o['v_' + key] = 0; }        // 防護：數值壞掉就歸零重來
  if (!Number.isFinite(o['v_' + key])) o['v_' + key] = 0;
  if (!Number.isFinite(tgt) || !Number.isFinite(st) || !Number.isFinite(dt)) { if (!sdamp.warned) { sdamp.warned = true; console.warn('sdamp: invalid input', key, tgt, st, dt); } return; }
  const om = 2 / Math.max(1e-4, st), x = om * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const ch = o[key] - tgt, v = o['v_' + key] || 0, tmp = (v + om * ch) * dt;
  o['v_' + key] = (v - om * tmp) * e; o[key] = tgt + (ch + tmp) * e;
}
function worldRot(bone, q) {             // 對一根骨頭套用「世界座標」的轉動
  bone.parent.getWorldQuaternion(_ap);
  bone.quaternion.premultiply(_ap).premultiply(q).premultiply(_ap.invert());
}
function legIK(up, knee, foot, t) {
  up.getWorldPosition(_lbA); knee.getWorldPosition(_lbB); foot.getWorldPosition(_lbC);
  const l1 = _lbA.distanceTo(_lbB), l2 = _lbB.distanceTo(_lbC);
  if (l1 < 1e-4 || l2 < 1e-4) return;
  const d = Math.max(Math.abs(l1 - l2) + 1e-3, Math.min((l1 + l2) * 0.999, _lbA.distanceTo(t.p)));
  _lbD.subVectors(_lbA, _lbB); _lbE.subVectors(_lbC, _lbB);
  const cur = _lbD.angleTo(_lbE), want = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2))));
  _lbD.cross(_lbE);
  if (_lbD.lengthSq() > 1e-10) { _lbQ.setFromAxisAngle(_lbD.normalize(), want - cur); worldRot(knee, _lbQ); up.updateMatrixWorld(true); }   // 膝蓋：彎到剛好的角度
  foot.getWorldPosition(_lbC);
  _lbD.subVectors(_lbC, _lbA).normalize(); _lbE.subVectors(t.p, _lbA).normalize();
  _lbQ.setFromUnitVectors(_lbD, _lbE); worldRot(up, _lbQ); up.updateMatrixWorld(true);                                                      // 大腿：把腳帶回原位
  foot.parent.getWorldQuaternion(_ap); foot.quaternion.copy(_ap.invert()).multiply(t.q);                                                 // 腳掌：維持原本踩地的角度
}
function lowerBody(f, yaw, fwd, drop, side = 0, feet = null, k = 1, pin = null) {
  const M = f.model;
  const B = M.lb ??= Object.fromEntries(['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'].map(n => [n, M.model.getObjectByName('mixamorig' + n)]));
  for (const n in B) if (!B[n]) return;
  f.mesh.updateMatrixWorld(true);
  touch(M, B.Hips, true); for (const n of ['LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot']) touch(M, B[n]);
  B.LeftFoot.getWorldPosition(_legT[0].p); B.LeftFoot.getWorldQuaternion(_legT[0].q);
  B.RightFoot.getWorldPosition(_legT[1].p); B.RightFoot.getWorldQuaternion(_legT[1].q);
  if (pin && pin.k > 0.005) {
    // 站立時的腳步：腳釘在平台上（座標跟著平台，平台傾斜時腳也跟著）。身體被推動、慢慢滑、轉身，
    //   讓「動作檔裡腳該在的位置」離釘住的位置超過一小段時，就抬起那隻腳、踏到新的位置。一次只抬一隻腳
    for (let i = 0; i < 2; i++) {
      const t = pin.ft[i], tp = _legT[i].p, other = pin.ft[1 - i];
      platform.worldToLocal(_lbA.copy(tp));                               // 動作檔裡這隻腳現在的位置（平台座標）
      if (!t.init) { t.p.copy(_lbA); t.init = true; t.u = 1; }
      if (t.u < 1) {
        t.u = Math.min(1, t.u + pin.dt / STEP_TIME); const e = t.u * t.u * (3 - 2 * t.u);
        t.p.lerpVectors(t.from, t.to, e); t.up = STEP_LIFT * Math.sin(Math.PI * t.u);
      } else {
        t.up = 0;
        const d = Math.hypot(_lbA.x - t.p.x, _lbA.z - t.p.z);
        if (d > STEP_DIST && (other.u >= 1 || d > STEP_DIST * 2.4)) { t.from.copy(t.p); t.to.set(_lbA.x + pin.vx * 0.1, 0, _lbA.z + pin.vz * 0.1); t.u = 0; }   // 落點往移動方向多踏一點
      }
      t.p.y = _lbA.y;
      platform.localToWorld(_lbB.copy(t.p));
      tp.x += (_lbB.x - tp.x) * pin.k; tp.z += (_lbB.z - tp.z) * pin.k; tp.y += t.up * pin.k;
    }
  }
  B.Hips.rotateY(yaw);
  _lbA.set(0, 0, 1).transformDirection(f.mesh.matrixWorld);               // 角色面向的方向
  _lbE.set(1, 0, 0).transformDirection(f.mesh.matrixWorld);               // 角色的側向
  if (feet) for (let i = 0; i < 2; i++) { _legT[i].p.addScaledVector(_lbA, feet[i].v * k); _legT[i].p.y += feet[i].up * k; }   // 小碎步：腳的落點往前、往後移，移動中抬起來
  B.Hips.getWorldPosition(_lbB); _lbB.addScaledVector(_lbA, fwd).addScaledVector(_lbE, side); _lbB.y -= drop;
  B.Hips.parent.worldToLocal(_lbB); B.Hips.position.copy(_lbB);
  B.Hips.updateMatrixWorld(true);
  legIK(B.LeftUpLeg, B.LeftLeg, B.LeftFoot, _legT[0]);
  legIK(B.RightUpLeg, B.RightLeg, B.RightFoot, _legT[1]);
}
const SPINE_LEAN = 0.9;                  // 前傾有多少做在脊椎上
const AIM_Y = 0.04;                      // 瞄準點：頭部骨頭往上一點（大約是臉的高度）
export function updateModel(f, dt, spinX, spinY) {
  const M = f.model, C = rigAssets.clips;
  M.dt = dt;
  if (dt > 0) {                                     // 玩家想去的方向：從速度變化反推加速度（扣掉地面阻力）→ 急轉彎一按就知道，不用等速度轉過來
    const ax = (f.vx - (M.pvx ?? f.vx)) / dt + P.damping * f.vx, az = (f.vz - (M.pvz ?? f.vz)) / dt + P.damping * f.vz;
    M.inMag = Math.hypot(ax, az); M.inDir = Math.atan2(ax, az); M.pvx = f.vx; M.pvz = f.vz;
  }
  if (M.wasGround && !f.ground) M.airSeq++;
  M.wasGround = f.ground;
  const r = pickClip(f);
  if (!C[r.want] && !M.actions[r.want]) { r.want = C.jab1 && !r.loop ? 'jab1' : 'idle'; }      // 缺少的動作用現有的代替（角色自己的動作，例如鬥士二的 slamMove，只在它自己身上）
  if (r.key !== M.key) {
    M.key = r.key;
    const act = M.actions[r.want];
    act.reset(); act.enabled = true;
    act.setLoop(r.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); act.clampWhenFinished = !r.loop;
    act.time = r.startAt; act.timeScale = r.ts;
    act.play();
    const prev = M.cur ? M.cur.getClip().name : '';
    const settle = r.want === 'idle' || r.want === 'run' ? (/^(hit|knock|hitL|hitH|hitHm|launch)$/.test(prev) ? 0.24 : prev === 'roll' ? 0.2 : M.isAtk ? 0.2 : r.fade) : r.fade;   // 回到站姿／跑步：慢一點融合
    const fade = prev === 'jump' && f.ground ? 0.06 : settle;   // 落地時快一點接回站姿，腳才不會懸空
    // 爬上來的動作帶有往上的位移：結束時立刻切換，不淡出，否則身體會短暫停在半空中
    // 動作銜接：不用兩個動作互相淡入淡出，改成「從畫面上當下的姿勢，平滑地過渡到新動作」。
    //   好處：同一個動作重播（連續被打）、淡入到一半又被打斷，都是從眼前的姿勢接過去，不會跳
    const hard = M.cur && M.cur.getClip().name === 'climb' && !f.ledge;   // 爬上來的動作帶位移：立刻切換
    if (M.cur && M.cur !== act) M.cur.stop();
    act.setEffectiveWeight(1);
    if (M.pose && !hard) { (M.snap ??= new Float32Array(M.pose.length)).set(M.pose); M.blendT = 0; M.blendDur = Math.max(0.05, fade * (r.atk ? 0.8 : BLEND_K)); }   // 出招的過渡要短，命中時拳頭才伸得直
    else M.blendDur = 0;
    M.cur = act;
  }
  if (r.jumpTo !== undefined && M.cur.time < r.jumpTo) {                  // 跳到指定的時間點：直接切過去（打中就停格，停格中過渡會卡在原本的姿勢）
    M.cur.time = r.jumpTo; M.blendDur = 0;
  }
  if (r.want === 'run') M.cur.timeScale = r.ts;                           // 跑步速度跟著移動速度
  if (r.climbT !== undefined) { M.cur.time = r.climbT; M.cur.timeScale = 0; }
  if (r.setT !== undefined) { M.cur.time = r.setT; M.cur.timeScale = 0; }
  if (r.free) M.cur.timeScale = 1;
  if (r.charge !== undefined && M.cur.time >= r.charge) M.cur.timeScale = 0;   // 蓄力：停在出拳前
  if (r.climb !== undefined) {                                           // 爬上來：拉上去 → 快速帶過跪在邊緣的部分 → 站起來
    const map = r.getup ? [[0, 3.6], [1, 4.2]]      // 出擊／翻滾：剛站起就接下一個動作
                        : [[0, 3.6], [1, 5.4]];     // 站上平台
    let t = map[map.length - 1][1];
    for (let i = 1; i < map.length; i++) if (r.climb <= map[i][0]) { const [p0, t0] = map[i - 1], [p1, t1] = map[i]; t = t0 + (t1 - t0) * (r.climb - p0) / (p1 - p0); break; }
    M.cur.time = Math.min(t, M.cur.getClip().duration - 0.01); M.cur.timeScale = 0;
  }
  if (r.atk && r.atk.setT != null) { M.cur.time = r.atk.setT; M.cur.timeScale = 0; }   // 鬥士四的 J：動畫時間由招式時間換算好了
  else if (r.atk) {                                                       // 攻擊：起手快、收招配合招式時間，播到收手的位置就停住
    const a = M.cur;
    const fit = r.atk.left != null ? Math.max(0.3, Math.min(3.2, (r.atk.end - a.time) / Math.max(0.03, r.atk.left))) : r.atk.ts2;
    M.atkTs = (M.atkKey === M.key ? M.atkTs : fit) + (fit - (M.atkKey === M.key ? M.atkTs : fit)) * Math.min(1, dt * 18);   // 速度平滑變化（打中後收招變短時不會突然加速）
    M.atkKey = M.key;
    // 起手：先慢後快（蓄力 → 爆發），總時間不變，所以命中的時間點和幀數表一致
    const prog = r.atk.imp > r.atk.start ? Math.max(0, Math.min(1, (a.time - r.atk.start) / (r.atk.imp - r.atk.start))) : 1;
    a.timeScale = a.time < r.atk.imp ? r.atk.ts1 * (0.62 + 0.8 * prog) : a.time < r.atk.end ? M.atkTs : 0.05;
  }
  M.isAtk = !!r.atk || !!r.amp; M.atkAmp = r.atk ? r.atk.amp : r.amp || M.atkAmp || 1; M.legsOnly = r.atk ? r.atk.legsOnly : false; M.upperOnly = !!r.upper; M.jabLeg = r.atk ? r.atk.jabLeg : null;
  if (S.hitStop > 0) dt *= 0.05;                                            // 打擊停格：動作也一起停住
  if (r.slam && rigAssets.slamT) {                                       // 下墜重擊：三段配合遊戲的實際時間
    const T = r.want === 'slamMove' ? f.alt.slamT : rigAssets.slamT, a = M.cur, def = MOVES.slam;
    if (r.slam === 'startup') a.timeScale = T.apex / def.startup;          // 起跳到最高點
    else if (r.slam === 'active') {                                        // 下墜：剛好在落地瞬間揮到底
      const fall = Math.max(0.05, f.y / Math.max(4, -f.vy));
      a.timeScale = Math.max(0.25, Math.min(3, (T.impact - 0.02 - a.time) / fall));
      if (a.time >= T.impact - 0.02) a.timeScale = 0.02;
    } else {                                                               // 落地：從重擊瞬間接著播完收招
      if (a.time < T.impact) a.time = T.impact;
      a.timeScale = (T.end - T.impact) / (def.recovery + 0.25);
    }
  }
  untouch(M);                             // 先把上一幀程式加的調整全部還原，再讓動畫更新
  M.mixer.update(dt);
  exaggerate(f, dt);
  if (M.jabLeg && M.jabLeg.cap && M.jabLeg.side) { capKick(f, M.jabLeg, 1); if (M.jabLeg.clear) clearKick(f, M.jabLeg); }   // 一開始就全壓（迴旋踢起腳很快，等平滑進來腳已經踢到頂）；在記錄姿勢之前：切換動作時從壓低後的姿勢過渡，腿不會彈上去
  if (M.key === 'run' && f.alt && f.alt.run && (f.alt.run.arms || f.alt.run.shoulders)) spreadArms(M, f.alt.run.arms || 0, f.alt.run.shoulders || 0);
  if (M.key === 'run' && f.alt && f.alt.run && (f.alt.run.straight || f.alt.run.lean2)) straightBack(M, f.alt.run.straight || 0, f.alt.run.lean2 || 0);   // 跑步背打直（RYZEN）   // 在記錄姿勢之前：切換動作時跟著平滑過渡
  blendPose(M, dt);                       // 從切換前的姿勢平滑過渡過來，並記下這一幀的基本姿勢
  // 身體朝向：跑步和翻滾時轉向移動方向，其他時候面向對手
  let target = r.yaw === null ? 0 : r.yaw - f.yaw;
  target = Math.atan2(Math.sin(target), Math.cos(target));
  let d = target - M.yawOff; d = Math.atan2(Math.sin(d), Math.cos(d));
  M.yawOff += d * Math.min(1, dt * 14);
  const tw = (f.hitSide || 0) * f.hitT * f.hitT;                         // 集滿演出：被左、右拳打中時身體再往那一邊扭、歪
  // 集滿演出的出拳：整個身體甩進去 —— 起手先往後扭、蓄勢，出拳時轉腰、上半身往前壓
  let pwT = 0, plT = 0;
  const cm = f.move && f.move.def.side ? f.move : null;
  if (cm) { const wind = cm.phase === 'startup'; pwT = cm.def.side * (wind ? -0.55 : 0.75); plT = wind ? -0.12 : 0.34; }
  const kf = game.clash && game.clash.a === f && !f.kickCombo ? game.clash.fin : null;   /* 踢的 12 連擊（kickCombo）照動作原樣播，不套用出拳的身體帶動 */                   // 終結技：先往後扭、蓄力，再整個人轉進去
  if (kf) { const wind = kf.t < FIN_WIND; pwT = wind ? -0.6 : 0.8; plT = wind ? -0.14 : 0.36; }
  else if (f.finHold > 0.25 && !f.kickCombo) { pwT = 0.8; plT = 0.36; }
  const punchNow = !f.kickCombo || (f.punch11 && !(game.clash && game.clash.fin));   // punch11（RYZEN 2026-12-14）：前 11 下是出拳 → 照出拳的角色帶動身體；第 12 下照踢的
  const ka = !kf && punchNow && game.clash && game.clash.a === f && game.clash.anim ? game.clash.aim : null;   // 連段的每一拳：轉腰、送肩、重心往前
  if (ka) { const w = Math.max(0, Math.min(1, ka.w)), coil = -(ka.next || ka.side) * 0.2; pwT = coil + (ka.side * 0.5 - coil) * w; plT = -0.05 + 0.3 * w; }   // 沒出拳時往反方向蓄（扭緊），出拳時整個甩出去
  // 一般招式的重心移動：起手時身體先往後收一點，出招的瞬間往前壓，收招時回正（空中、旋轉的招式不套用）
  const DV = f.alt && f.alt.drive, dm = !DRIVE_OFF && DV && !cm && !kf && !ka && f.move && DV[f.move.id] && f.ground ? f.move : null;   // 出拳帶動（鬥士四的 J、L）：髖 → 胸椎 → 手
  const dv = dm ? punchDrive(dm, DV[dm.id]) : null;
  const farK = dv && DV[dm.id].far ? driveFar(f, DV[dm.id].far, dt) : 0;
  if (dv) { const D = DV[dm.id], ln = D.far ? D.lean + (D.far.lean - D.lean) * farK : D.lean; pwT = dv.sp * D.spine; plT = ln * dv.w - 0.04 * dv.c; }
  const gm = !dm && !cm && !kf && !ka && r.atk && f.move && f.ground && !r.spin && f.move.id !== 'slam' && !(f.move.noLean && !JMAP_OFF) ? f.move : null;   // noLean（鬥士四的 J）：不套起手後仰、出拳前傾（每段一前一後 → 身體前後晃；動作檔自己有身體的動作）
  if (gm) { const heavy = gm.id === 'strong' ? 1.6 : gm.id === 'jab3' || gm.id === 'dash' ? 1.25 : 1; plT = (gm.phase === 'startup' || gm.phase === 'charge' ? -0.07 : gm.phase === 'active' ? 0.17 : 0.05) * heavy; }
  const fast = cm || ka || gm ? 30 : kf ? (kf.t < FIN_WIND ? 7 : 34) : 9;
  // 發力線：腳蹬地 → 髖部先轉 → 腰和肩膀跟上 → 手臂最後出去。所以髖部反應最快，脊椎慢半拍
  //   下半身的目標：hipFwd 重心往前送多少、hipDrop 髖部下沉多少（蓄力時坐低、往後；出拳時蹬起來、往前送）
  let fwdT = 0, dropT = 0;
  let sideT = 0, stepDur = 0.1; const stepT = [0, 0];                     // 重心往哪一側移、兩腳（左、右）各自往前踏多少
  let hipT = pwT;                                                         // 髖部的轉動目標：出拳時比上半身早一步轉到位
  if (ka) { const w = Math.max(0, Math.min(1, ka.w)), wh = Math.min(1, w * 1.8), coil = -(ka.next || ka.side) * 0.2; hipT = coil + (ka.side * 0.5 - coil) * wh; fwdT = -0.03 + 0.12 * wh; dropT = 0.065 - 0.045 * wh;
    if (w > 0.04 && f.ground) { const li = ka.side < 0 ? 0 : 1; stepT[li] = 0.085; stepT[1 - li] = -0.05; sideT = ka.side * 0.035; stepDur = CLASH_STARTUP; } }
  else if (kf) { const wind = kf.t < FIN_WIND; fwdT = wind ? -0.08 : 0.13; dropT = wind ? 0.11 : 0.03;
    stepT[1] = wind ? -0.1 : 0.14; stepT[0] = wind ? 0.03 : 0; sideT = wind ? -0.04 : 0.05; stepDur = wind ? 0.22 : FIN_SNAP + 0.04; }   // 終結技：右腳先往後撤一步蓄力，灌出去時大步踏進去
  else if (f.finHold > 0.25 && !f.kickCombo) { fwdT = 0.13; dropT = 0.03; stepT[1] = 0.14; sideT = 0.05; }
  if (dv) { const D = DV[dm.id], fw = D.far ? D.fwd + (D.far.fwd - D.fwd) * farK : D.fwd; hipT = dv.hp * D.hip; fwdT = fw * dv.w - 0.03 * dv.c; dropT = D.drop * dv.c + 0.012 * dv.w; }   // 髖部比胸椎早轉；蓄力時坐低、往後，出拳時往前送
  if (![pwT, hipT, plT, fwdT, dropT, sideT].every(Number.isFinite)) {      // 防護：目標值壞掉就當成不動
    if (!updateModel.warned) { updateModel.warned = true; const k = game.clash || {}; console.warn('body targets invalid', JSON.stringify({ pwT, hipT, plT, fwdT, dropT, sideT, aim: k.aim, animT: k.animT, lastT: k.lastT, lastSide: k.lastSide, seq: k.seq, rest: k.rest, fin: k.fin, finHold: f.finHold, who: f === player ? 'player' : 'cpu' })); }
    pwT = hipT = plT = fwdT = dropT = sideT = 0;
  }
  if (!f.ground) { stepT[0] = stepT[1] = 0; sideT = 0; }                  // 在空中不踏步
  const legs = !!(ka || kf || dv || (f.finHold > 0 && !f.kickCombo));                             // 這一幀要不要帶動下半身
  // 用彈簧追目標（起步柔、收尾穩，速度連續），髖部 → 脊椎一路傳上去才會順，不會一格一格地跳
  const slow = kf && kf.t < FIN_WIND;                                     // 終結技蓄力：慢慢扭緊
  const stHip = dv ? 0.035 : legs ? (slow ? 0.22 : 0.05) : 1.6 / fast, stSp = dv ? 0.05 : legs ? (slow ? 0.26 : 0.075) : 1.6 / fast;   // 出拳帶動（dv）：一段 0.17 秒打一拳，彈簧要快
  for (const n of ['punchTw', 'spineTw', 'punchLean', 'hipFwd', 'hipDrop', 'hipSide']) M[n] ??= 0;
  sdamp(M, 'punchTw', hipT, stHip, dt);                                   // 髖部：最早
  sdamp(M, 'spineTw', pwT, stSp, dt);                                     // 脊椎：跟在髖部後面
  sdamp(M, 'punchLean', plT, stSp, dt);
  sdamp(M, 'hipFwd', fwdT, stHip, dt); sdamp(M, 'hipDrop', dropT, stHip, dt); sdamp(M, 'hipSide', sideT, stHip * 1.2, dt);
  // 腳步：像拳擊手一樣小碎步。出哪一隻手，同一側的腳就往前踏一小步（打到的瞬間落地），另一隻腳往後帶；停下來時兩腳收回站姿
  M.feet ??= [{ v: 0, from: 0, to: 0, u: 1, dur: 0.1, lift: 0, up: 0 }, { v: 0, from: 0, to: 0, u: 1, dur: 0.1, lift: 0, up: 0 }];
  for (let i = 0; i < 2; i++) {
    const ft = M.feet[i], want = stepT[i];
    if (Math.abs(want - ft.to) > 0.012) { ft.from = ft.v; ft.to = want; ft.u = 0; ft.dur = stepDur; ft.lift = want > ft.from ? 0.062 : 0.028; }   // 往前踏：抬高一點；往後帶：貼著地面
    if (ft.u < 1) { ft.u = Math.min(1, ft.u + dt / ft.dur); const e = ft.u * ft.u * (3 - 2 * ft.u); ft.v = ft.from + (ft.to - ft.from) * e; ft.up = ft.lift * Math.sin(Math.PI * ft.u); }
    else { ft.v = ft.to; ft.up = 0; }
  }
  M.legK = (M.legK || 0) + ((legs ? 1 : 0) - (M.legK || 0)) * Math.min(1, dt * 12);                       // 下半身帶動的比例：平滑進出
  const lk = M.legK, hipYaw = M.punchTw * 0.45 * lk;
  M.pivot.rotation.set(M.punchLean * 0.3 - Math.abs(tw) * 0.2, M.yawOff + (r.spin ? spinY : 0) - tw * 0.7 + M.punchTw * 0.3 * (1 - lk), tw * 0.24);
  if (f.showPick && f.alt && !RES_VIEW && !f.resPose) pickTweak(M, f.alt);
  if ((f.resPose || RES_VIEW) === 'resclap' && f.alt && f.alt.resHands && /^res/.test(M.key || '') && M.actions.resclap && !/reshand=off/.test(location.search)) {   // 結算鼓掌：手照 CORVUS（?reshand=off 對照原本）
    if (M.resHI === undefined) M.resHI = handInfo(M.model);
    if (M.resHI) { applyResHands(M, M.resHI, M.actions.resclap.time); const mi = M.resHI.mesh.morphTargetInfluences; if (f.alt.fistMesh && mi && mi.length) mi[0] = 0; }   // AZRA：鼓掌要張開手（握拳關掉）
  }   // 選角亮相：整個身體轉一點、手腕轉（AZRA）；錄結算影片（?res）時不套（鼓掌手腕不能轉、垂頭喪氣不能挺胸）
  // 掛邊、爬上來：把身體往下、往平台方向移，讓雙手剛好搭在平台邊緣（只在掛邊時套用，爬完瞬間取消）
  const hangK = f.ledge ? (f.ledge.climb ? 1 : Math.min(1, f.ledge.t / 0.1)) : 0;
  const fa = f.alt && f.alt.kick && f.alt.kick.finAim, finOn = fa && (r.want === 'clashR') ? 1 : 0;   // 第 12 腳的對準：進出都平滑
  M.finK = (M.finK || 0) + (finOn - (M.finK || 0)) * Math.min(1, dt * 12);
  const fk = fa ? M.finK : 0;
  if (fk) M.pivot.rotation.y += fa.yaw * fk;
  M.pivot.position.set(fa ? fa.x * fk : 0, BODY_Y + HANG_OFF.y * hangK, HANG_OFF.z * hangK + Math.sin((M.punchLean || 0) * 0.3) * BODY_Y + (fa ? fa.z * fk : 0));   // 前傾、後收時把身體補回來：腳留在原地不滑
  climbWarp(f, dt);                                                       // 爬上平台：身體往外、往上挪開，不穿進平台（見 climbWarpSetup）
  M.bobT = (M.bobT || 0) + dt;                                            // 輕微的彈跳：拳擊手不會站死，會在腳尖上輕輕上下
  const bob = legs && !kf ? 0.016 * Math.sin(M.bobT * Math.PI * 2 * 2.8) : 0;
  const stepping = M.feet.some(ft => Math.abs(ft.v) > 0.003 || ft.up > 0.001);
  // ---- 腳步固定：站著不動（待機）時把兩隻腳釘住；人移動超過一點點或轉身，就放開、重新踩好 ----
  const spd = Math.hypot(f.vx, f.vz), inClash = game.clash && (game.clash.a === f || game.clash.v === f);
  const calm = f.ground && !(f.hitstun > 0) && !f.roll && !f.ledge && !f.shielding && !f.parry && !f.move && !inClash && game.state !== 'intro';
  const planted = calm && r.want === 'idle';                              // 播放站姿的時候（包含被平台帶著慢慢滑、被擠開）
  const bodyYaw = f.yaw + M.yawOff;
  M.face = bodyYaw;                                 // 給下一格判斷急轉彎用
  const mk = () => ({ p: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), u: 1, up: 0, init: false });
  const pin = M.pin ??= { k: 0, dt: 0, vx: 0, vz: 0, ft: [mk(), mk()] };
  sdamp(pin, 'k', planted ? 1 : 0, planted ? 0.1 : 0.06, dt);
  pin.dt = dt; pin.vx = f.vx; pin.vz = f.vz;
  if (!planted && pin.k < 0.02) { pin.ft[0].init = pin.ft[1].init = false; }
  // ---- 落地緩衝：落地的瞬間髖部往下沉、膝蓋彎曲吸收，再站起來 ----
  const landK = f.ground && !inClash ? f.landT * f.landT : 0;
  if (lk > 0.01 && (stepping || Math.abs(hipYaw) > 0.003 || Math.abs(M.hipFwd) > 0.003 || Math.abs(M.hipDrop) > 0.003) || pin.k > 0.01 || landK > 0.004)
    lowerBody(f, hipYaw, (M.hipFwd + (M.feet[0].v + M.feet[1].v) * 0.5) * lk, (M.hipDrop + bob) * lk + 0.17 * landK, M.hipSide * lk, M.feet, lk, pin);
  // ---- 細節層：呼吸、移動時身體傾斜、落地前傾 ----
  M.spine ??= ['Spine', 'Spine1', 'Spine2'].map(n => M.model.getObjectByName('mixamorig' + n)).filter(Boolean);
  M.breathT = (M.breathT || 0) + dt * (0.26 + 0.3 * Math.min(1, f.pct / GAUGE_MAX)) * Math.PI * 2;   // 量表越滿喘得越快
  const breath = Math.sin(M.breathT) * (0.012 + 0.012 * Math.min(1, f.pct / GAUGE_MAX));
  // 加速度 → 傾斜：起跑往前傾、煞車往後仰、橫移時往移動的方向側傾
  const rdt = Math.max(1e-3, dt);
  const ax = (f.vx - (M.pvx ?? f.vx)) / rdt, az = (f.vz - (M.pvz ?? f.vz)) / rdt; M.pvx = f.vx; M.pvz = f.vz;
  const sy = Math.sin(bodyYaw), cy = Math.cos(bodyYaw), aF = ax * sy + az * cy, aS = ax * cy - az * sy;
  const tiltOn = calm && S.hitStop <= 0;
  M.accF ??= 0; M.accS ??= 0;
  sdamp(M, 'accF', tiltOn ? Math.max(-0.1, Math.min(0.13, aF * 0.0045)) : 0, 0.14, dt);
  sdamp(M, 'accS', tiltOn ? Math.max(-0.1, Math.min(0.1, aS * 0.0045)) : 0, 0.14, dt);
  const exX = breath * (calm ? 1 : 0.4) + M.accF + 0.14 * landK, exZ = -M.accS;
  if (M.spine.length && (Math.abs(exX) > 0.001 || Math.abs(exZ) > 0.001))
    for (const b of M.spine) { touch(M, b); b.rotateX(exX / M.spine.length); b.rotateZ(exZ / M.spine.length); }
  const spTw = M.spineTw * (0.7 - 0.15 * lk);
  if (Math.abs(spTw) > 0.005 || Math.abs(M.punchLean) > 0.01) {           // 轉腰、前傾做在脊椎上
    M.spine ??= ['Spine', 'Spine1', 'Spine2'].map(n => M.model.getObjectByName('mixamorig' + n)).filter(Boolean);
    for (const b of M.spine) { touch(M, b); b.rotateY(spTw / M.spine.length); b.rotateX(M.punchLean * SPINE_LEAN / M.spine.length); }
  }
  // 視線：平常一直看著對手（跑開、轉身時頭會轉回來看）；被打、翻滾、掛邊、出招中不看
  const lookOn = f.opp && !(f.hitstun > 0) && !f.roll && !f.ledge && !r.spin && !f.move && !(inClash && game.clash.v === f) && f.opp.dead <= 0 && !f.opp.out && game.state !== 'intro';
  M.lookK ??= 0; sdamp(M, 'lookK', lookOn ? 0.85 : 0, 0.16, dt);
  lookAtOpp(f, M.lookK);
  // 瞄準要在身體都轉完之後做：最後才把出拳的手臂對準對手的臉
  if ((!f.kickCombo || (f.punch11 && !(game.clash && game.clash.fin))) && game.clash && game.clash.a === f && game.clash.aim && game.clash.aim.w > 0.01) aimPunch(f, game.clash.v, game.clash.aim.side, game.clash.aim.w);
  if ((dv && DV[dm.id].reach) || M.reachL > 0.01 || M.reachR > 0.01) reachPunch(f, dv && DV[dm.id].reach ? dv : null, dm ? DV[dm.id] : null, dt);   // 伸手：也在身體都轉完之後
  if (M.wv) climbArms(f, dt);              // 爬上平台：身體挪開了，抓著邊緣的手留在原處（手臂 IK）
  if (!CLIMB_FIX_OFF && (f.ledge || M.legFix)) climbLegs(f, dt);   // 爬上平台：小腿、腳不穿進平台（腿部 IK）
  if (!SOLE_OFF) soleFloor(f);            // 鞋底貼地：腳陷進墊子的話把腳抬上來（見 soleFloor）
  applyPinky(M);                          // 翹小指：最後做，蓋過動作裡的手指
}

// 開始載入角色（bindModel 之後在 sumo.html 原本的位置呼叫）
// ?prewarm：開場頁在電梯時就在背景開比賽頁；角色等外層傳來（sumo.html 收到 set-fighters 時呼叫 setFighters）
export const PREWARM = new URLSearchParams(location.search).has('prewarm');
let gateOpen = null; const FIGHTER_GATE = PREWARM ? new Promise(r => { gateOpen = r; }) : null;
const SELHI = /[?&]selhi\b/.test(location.search);
const PICKABLE = ['fighter1', 'fighter2', 'fighter3', 'fighter4', 'fighter5'], PRE_ALTS = {};
export const PRELOAD = { fighters: !PREWARM };   // ?prewarm：四隻角色都先讀好了沒
// 讀一隻角色的模型、零件、馬尾（還沒套到人身上；動作、材質在後面處理）
async function loadAlt(loader, spec) {
  const A = { file: spec.file, size: spec.size, base: await loader.loadAsync(SELHI && spec.selFile ? spec.selFile : `assets/${spec.file}.fbx`) };   // selFile：選角專用模型自己的骨架（新 RYZEN）
  if (SELHI && spec.selGeo) await swapGeo(A.base, spec.selGeo);   // ?selhi：錄選角影片用的高面數模型（肩膀以上不減面；檔案在 character_src，不上線）
  if (SELHI && spec.selGeo && spec.selFace && !/face=off/.test(location.search)) A.faceFix = await smoothFaceNormals(A.base, spec.selFace).catch(e => { console.warn('法令紋修正失敗：', e); return null; });   // 選角模型的法令紋（fighters/fighter2/ryzenFace.js；?face=off 對照）
  else if (spec.geo && !/apgeo=off/.test(location.search)) await swapGeo(A.base, spec.geo);
  if (spec.file === 'fighter2' || spec.file === 'fighter3') A.parts = await new GLTFLoader().loadAsync(`assets/${spec.file}_parts.glb`);   // 硬零件：盔甲、刀、馬尾（名稱裡寫著要掛的骨頭）
  if (spec.ring) A.ringGltf = await new GLTFLoader().loadAsync(spec.ring.file);   // 角色五背後的青銅圓環（fighters/fighter5/ring.js）
  if (spec.tail) A.tailGltf = await new GLTFLoader().loadAsync(spec.tail.file);   // RYZEN 的長馬尾（fighters/fighter2/ryzenTail.js）
  return A;
}
// 先下載這隻角色會用到的貼圖（只下載壓縮檔，跟 attachModel 用同一套名稱規則；選好角色、套上去時才解碼）
//   decode＝true：選好角色了，直接開始在背景解碼（f1Tex），不用等套模型時才開始
function preTex(A, decode = false) {
  if (!A || !/^fighter/.test(A.file)) return;
  const get = decode ? f1Tex : f1TexFetch;
  A.base.traverse(o => { if (!o.isMesh) return;
    const src = Array.isArray(o.material) ? o.material[0] : o.material; if (!src || !src.map) return;
    for (const m of [o.material].flat()) { const { ver, k, tp } = matInfo(m.name);
      if (ver === '5' || ver === '6' || ver === '7' || ver === '9') get(`${tp}_basecolor`);
      if (k) { get(`${tp}_normal`); get(`${tp}_orm`); } } });
}
export function setFighters(c, f) { CHAR_MODE = c; FOE_MODE = f; P_SPEC = CHAR_SPEC[c] || null; C_SPEC = CHAR_SPEC[f] || null; if (gateOpen) gateOpen(); }
export function initModel() { if (CHAR_MODE === 'box') loadDone.rig = true; else loadRig(); }
