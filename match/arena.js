// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 場景：渲染器、燈光、擂台平台與榻榻米、光之盒、黑色鏡面地板、後製（泛光、畫面質感）
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RIM } from '../shared/rim.js';
import { stepHaze } from '../fx/haze.js';
import { slashCopyList } from '../fx/slash.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { BEAR_K, P, UNDER, UNDER_ON, VIEW_Q } from '../game/params.js';
import { glowFx } from '../fx/glow.js';
import { renderF1Shadows } from '../fighters/fighter1/look.js';
import { bearerCorner, bearers, corners, giBear, loadDone } from './bearers.js';
import { stepKoFx } from '../fx/koDissolve.js';
import { stepKoPillar } from '../fx/koPillar.js';
import { stepStage, tilt } from '../game/combat.js';
import { V } from './view.js';
import { S } from '../game/state.js';

// =====================================================================
// 場景
// =====================================================================
// 效能（2026-12-11）：畫布本身不開 4× 多重取樣抗鋸齒（MSAA）。每一格都走後製，最後一步是一個蓋滿整個畫面的三角形，
//   抗鋸齒由 FXAA 負責 —— 畫布的多重取樣對它完全沒作用（三角形內部每個取樣點顏色都一樣），只是每個像素多存四份、每格還要合併一次。
//   畫面逐像素一樣。比對用：網址加 ?aa 改回原本（開多重取樣）
export const CANVAS_AA = new URLSearchParams(location.search).has('aa');
export const renderer = new THREE.WebGLRenderer({ antialias: CANVAS_AA, powerPreference: 'high-performance' });   // 有獨立顯示卡的電腦：要求使用獨立顯示卡
// 實際的畫面解析度倍率：
//   2 以下：不超過螢幕本身的像素密度（一般螢幕是 1、Retina 是 2），超過也只是白算
//   超過 2：刻意用比螢幕更高的解析度來畫再縮小（超取樣），邊緣和細紋更細緻，但像素數是平方成長，非常吃顯示卡
export const targetPR = () => P.resScale > 2 ? P.resScale : Math.min(devicePixelRatio, P.resScale);
renderer.setPixelRatio(targetPR());
// 2026-12-19 效能測試（展覽當天，使用者：遊戲內也要順）：?osort=depth 不透明物件改成由近到遠畫（three.js 預設照材質順序畫，後面的東西可能先整片算完才被前面蓋掉）
//   深度測試會讓結果跟原本一樣，只是被擋住的像素不用算光影；先做成開關讓使用者在自己電腦上按 F 比每秒格數，確定有用再改預設
if (new URLSearchParams(location.search).get('osort') === 'depth') renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id);
renderer.shadowMap.enabled = true;
// 診斷用：畫面異常時記下原因，顯示在右下角 FPS 旁邊（GL = 顯示卡的繪圖環境中斷；cam = 鏡頭數值壞掉後已自動重設；pos = 角色位置壞掉後已自動重設）
export const diag = { gl: 0, cam: 0, pos: 0 };
renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); diag.gl++; });      // 允許瀏覽器之後把繪圖環境還回來
renderer.domElement.addEventListener('webglcontextrestored', () => { diag.gl += 1000; });
renderer.shadowMap.type = THREE.BasicShadowMap;    // 效能：2026-12-08 使用者看過對比圖選「陰影硬邊」（原本 PCF：每個像素多取樣幾次讓邊緣柔一點；整片平台每個像素都要算陰影）
renderer.shadowMap.autoUpdate = false;             // 陰影的更新時機由 draw 控制（每格都更新，見 draw）
document.body.appendChild(renderer.domElement);
// ---- 畫面質感（後製）：調色用 CSS 濾鏡套在畫布上，顆粒和暗角是蓋在畫面上的一層，不進 WebGL，幾乎不花效能。
//   之後電梯、夜店選單的背景圖和影片也套同一個 filmLook()，兩邊的色調、顆粒才會一致
const fxEl = document.createElement('div'); fxEl.id = 'filmfx';
fxEl.innerHTML = '<div class="vig"></div><div class="grain"></div>';
document.body.appendChild(fxEl);
const grainEl = fxEl.querySelector('.grain'), fxVigEl = fxEl.querySelector('.vig');
let grainCanvas = null;
{ const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), im = g.createImageData(256, 256);
  for (let i = 0; i < im.data.length; i += 4) { const v = 128 + (Math.random() + Math.random() + Math.random() - 1.5) * 120; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); grainEl.style.backgroundImage = `url(${c.toDataURL()})`; grainCanvas = c; }
let fxKey = '', grainT = 0;
function filmLook(el) { return `saturate(${P.fxSat}) contrast(${P.fxCon}) brightness(${P.fxBri}) hue-rotate(${P.fxHue || 0}deg)`; }
// 效能（2026-12-07）：調色＋暗角＋底片顆粒原本是瀏覽器濾鏡（CSS filter、mix-blend-mode），瀏覽器每格用螢幕原生解析度（2560×1600）再處理整個畫面
//   → 使用者實測關掉後 25 → 35 FPS。改成在後製最後一步用同樣的公式畫（GRADE，遊戲的解析度）。沒走後製的那幾格才退回瀏覽器濾鏡
const _gq = new URLSearchParams(location.search);
// 廣色域螢幕（例如 MacBook）上，Chrome 的瀏覽器濾鏡是在螢幕的 Display P3 色彩空間裡算的 → 調色也在 P3 裡算、畫布直接輸出 P3，顏色才跟原本一樣
//   （2026-12-07 使用者比對 sRGB／P3／加飽和度三個版本，選 P3 最像原本）。一般螢幕照 sRGB 算（原本在那種螢幕上也是 sRGB）
//   比對用網址：?gp3／?nogp3 強制開關；?gsat=1.1 飽和度再乘一點；?gradecss 原本的瀏覽器濾鏡（慢）
const GRADE_P3 = _gq.has('nogp3') ? false : _gq.has('gp3') || matchMedia('(color-gamut: p3)').matches, GRADE_SAT_K = parseFloat(_gq.get('gsat')) || 1;
if (_gq.has('gradecss')) window.__gradeCSS = true;
if (GRADE_P3) try { renderer.getContext().drawingBufferColorSpace = 'display-p3'; } catch (e) {}
let gradeGL = false;                     // 上一格是不是在 WebGL 裡做了調色
const grainOff = new THREE.Vector2();
export function stepFilmFx(now) {
  const on = P.fxGrade > 0.5 && !document.body.classList.contains('viewonly');   // 平台預覽、角色預覽（白底）不套
  const css = on && !gradeGL;
  const key = css + '|' + on + '|' + P.fxSat + '|' + P.fxCon + '|' + P.fxBri + '|' + P.fxHue + '|' + P.tatamiBump + '|' + P.tatamiTone + '|' + P.fxGrain + '|' + P.fxVig;
  if (key !== fxKey) {
    fxKey = key;
    renderer.domElement.style.filter = css ? filmLook() : '';
    fxEl.style.display = css ? '' : 'none';
    grainEl.style.opacity = P.fxGrain; fxVigEl.style.opacity = P.fxVig;
    slabTop.normalScale.setScalar(P.tatamiBump ?? 1);   // 草蓆凹凸：面板拉了馬上看得到
    slabTop.color.setScalar(P.tatamiTone ?? 1);          // 擂台紅壓深（只動草蓆，角色的白不受影響）
  }
  if (on && P.fxGrain > 0 && now - grainT > 41) {       // 顆粒每秒換 24 次位置（像底片一格一格不同）
    grainT = now; grainOff.set((Math.random() * 256) | 0, (Math.random() * 256) | 0);
    if (css) grainEl.style.backgroundPosition = `${grainOff.x}px ${grainOff.y}px`;
  }
}
// 跟瀏覽器濾鏡同樣的公式（Filter Effects 規範的矩陣，在 sRGB 數值上算；Chrome 把連續的濾鏡合成一個矩陣，中間不截斷，最後才截在 0~1）＋暗角（radial-gradient 45%→100%、最深 0.85）＋顆粒（overlay 混合）
// 調色函式：舊的分開步驟（GradeShader）和合併後的最後一步（FinalShader）共用同一段程式，公式保證一樣
//   c = 這個像素的顏色（線性），uv = 畫面座標 0～1，fc = 像素座標（跟 gl_FragCoord 一樣，像素中心是 .5）
const GRADE_DECL = 'uniform sampler2D tGrain; uniform float uSat, uCon, uBri, uHue, uVig, uGrain, uPR, uOutSRGB; uniform vec2 uGrainOff, uRes;';
const GRADE_FN = `
    vec3 gradeColor(vec3 c, vec2 uv, vec2 fc) {
      // 效能：原本另外一步「輸出轉換」（OutputPass：線性 → sRGB）併進這裡，少一次全畫面讀寫。公式跟 three.js 的 sRGBTransferOETF 一字不差
      if (uOutSRGB > 0.5) c = mix(pow(c, vec3(0.41666)) * 1.055 - vec3(0.055), c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
      c = clamp(c, 0.0, 1.0);
      #ifdef GRADE_P3
        vec3 l = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
        l = mat3(0.8225, 0.0332, 0.0171, 0.1774, 0.9669, 0.0724, 0.0, 0.0, 0.9108) * l;   // sRGB → Display P3（線性）
        c = mix(l * 12.92, 1.055 * pow(l, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, l));
      #endif
      float s = uSat;
      mat3 SAT = mat3(0.213 + 0.787 * s, 0.213 - 0.213 * s, 0.213 - 0.213 * s,
                      0.715 - 0.715 * s, 0.715 + 0.285 * s, 0.715 - 0.715 * s,
                      0.072 - 0.072 * s, 0.072 - 0.072 * s, 0.072 + 0.928 * s);
      c = SAT * c;
      c = c * uCon + (0.5 - 0.5 * uCon);
      c = c * uBri;
      float co = cos(uHue), si = sin(uHue);
      mat3 HUE = mat3(0.213 + co * 0.787 - si * 0.213, 0.213 - co * 0.213 + si * 0.143, 0.213 - co * 0.213 - si * 0.787,
                      0.715 - co * 0.715 - si * 0.715, 0.715 + co * 0.285 + si * 0.140, 0.715 - co * 0.715 + si * 0.715,
                      0.072 - co * 0.072 + si * 0.928, 0.072 - co * 0.072 - si * 0.283, 0.072 + co * 0.928 + si * 0.072);
      c = clamp(HUE * c, 0.0, 1.0);
      vec2 d = (uv - 0.5) * 2.0; float t = length(d) / sqrt(2.0);              // 橢圓、通過四個角（farthest-corner）
      c *= 1.0 - uVig * 0.85 * clamp((t - 0.45) / 0.55, 0.0, 1.0);
      vec2 px = vec2(fc.x, uRes.y - fc.y) / uPR - uGrainOff;  // CSS 像素、跟畫面左上角對齊
      float g = texture2D(tGrain, px / 256.0).r;
      vec3 ov = mix(2.0 * c * g, 1.0 - 2.0 * (1.0 - c) * (1.0 - g), step(0.5, c));
      return mix(c, ov, uGrain);
    }`;
const gradeUniforms = () => ({ uSat: { value: 1 }, uCon: { value: 1 }, uBri: { value: 1 }, uHue: { value: 0 }, uVig: { value: 0 }, uGrain: { value: 0 },
  tGrain: { value: null }, uGrainOff: { value: grainOff }, uPR: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) }, uOutSRGB: { value: 0 } });
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, ...gradeUniforms() },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; ${GRADE_DECL} varying vec2 vUv;
    ${GRADE_FN}
    void main() { gl_FragColor = vec4(gradeColor(texture2D(tDiffuse, vUv).rgb, vUv, gl_FragCoord.xy), 1.0); }`,
};
// 效能（2026-12-11）：最後三步 ——「泛光疊回畫面」「調色＋暗角＋顆粒」「FXAA 抗鋸齒」—— 原本各自把整個畫面讀一次、寫一次
//   （×1.50 時每次約 470 萬個像素）。合併成一步：FXAA 要看某個鄰近像素時，就當場算出那個像素「疊上泛光、調完色」的顏色。
//   每個像素算出來的結果跟原本三步一樣（FXAA 程式直接用 three.js 原本的，只換掉讀取像素的那一行）。
//   比對用：網址加 ?nofinal 改回分開三步
let FinalShader = null;
try {
  const FX = FXAAShader.fragmentShader, TOP = '#define FxaaTexTop(t, p) texture2D(t, p, -100.0)', OFF = '#define FxaaTexOff(t, p, o, r) texture2D(t, p + (o * r), -100.0)', DECL = 'uniform sampler2D tDiffuse;';
  if (!FX.includes(TOP) || !FX.includes(OFF) || !FX.includes(DECL)) throw new Error('FXAA 程式跟預期的不一樣');
  FinalShader = {
    uniforms: { tDiffuse: { value: null }, tBloom: { value: null }, uBloomOn: { value: 0 }, resolution: { value: new THREE.Vector2(1, 1) }, ...gradeUniforms() },
    vertexShader: FXAAShader.vertexShader,
    fragmentShader: FX.replace(DECL, `uniform sampler2D tDiffuse, tBloom; uniform float uBloomOn; ${GRADE_DECL}
      ${GRADE_FN}
      // 某個像素「疊上泛光、調完色」的顏色。泛光：原本是用加法混合（SRC_ALPHA, ONE）疊回畫面 → 畫面 + 泛光.rgb × 泛光.a
      vec4 G(vec2 p) {
        vec3 c = texture2D(tDiffuse, p).rgb;
        if (uBloomOn > 0.5) { vec4 b = texture2D(tBloom, p); c += b.rgb * b.a; }
        return vec4(gradeColor(c, p, floor(p * uRes) + 0.5), 1.0);   // 像素座標取到像素中心，跟原本每個像素自己的 gl_FragCoord 一樣
      }`).replace(TOP, '#define FxaaTexTop(t, p) G(p)').replace(OFF, '#define FxaaTexOff(t, p, o, r) G(p + (o * r))'),
  };
} catch (e) { console.warn('合併後製無法使用，改用分開的步驟', e); }
const FINAL_OFF = new URLSearchParams(location.search).has('nofinal');
let gradePass = null, outputPass = null, fxaaPass = null, finalPass = null, skipBloomBlend = false;
if (new URLSearchParams(location.search).has('nomerge')) window.__noMergeOut = true;   // 比對用：網址加 ?nomerge = 改回分開兩步
// 泛光（後製）：只有「比白色還亮」的東西會發光 —— 命中閃光、衝擊環、光條、被打中的閃白、霸體金光。
//   一般的場景和角色亮度不超過門檻，所以不會整個畫面糊成一片。P.bloom = 0 時不算泛光（畫布沒開多重取樣時仍走後製做調色和 FXAA）
const BLOOM_T = 3.2;                     // 泛光門檻：白色道服在最亮的燈光下也不會超過，只有特效會
export const FX_GLOW = 4.6;                     // 發光特效的亮度倍率（超過 1 的部分才會被泛光抓到）
export let composer = null, bloomPass = null;
export function sizeComposer(w, h) {
  const pr = renderer.getPixelRatio();
  // 抗鋸齒：2026-12-08 使用者選 FXAA（看過對比圖）—— 原本的 MSAA（多重取樣）在內建顯示晶片上每格約 9 毫秒，改成最後一步 FXAA 處理邊緣
  composer.renderTarget1.samples = composer.renderTarget2.samples = 0;
  composer.setPixelRatio(pr); composer.setSize(w, h);
  if (fxaaPass) fxaaPass.uniforms.resolution.value.set(1 / Math.max(1, Math.round(w * pr)), 1 / Math.max(1, Math.round(h * pr)));
  const bp = Math.min(pr, 2) * 0.25;                   // 泛光解析度：2026-12-08 使用者選「四分之一」（原本 0.5）。泛光本來就是模糊的
  bloomPass.setSize(w * bp, h * bp);
}
let shadowTick = 0; const SHADOW_HALF = new URLSearchParams(location.search).has('shadow2');
// 效能：泛光的後製很貴（整個畫面要多處理好幾次，高解析度時 FPS 會直接減半）。
//   但會發光的只有命中的閃光、衝擊環、光條，而且只出現一瞬間 —— 所以畫面上沒有發光特效時直接畫，不走後製；有的時候才走
// 畫面上還活著的發光特效數量 → fx/glow.js（glowAdd 加一、glowRelease 減一）
export let postActive = false, postWarm = false;   // 這一格有沒有走後製；後製是否已經預先跑過一次（避免第一次命中時卡一下）
export function draw() {
  stepKoFx(); stepKoPillar(); stepStage();
  renderF1Shadows();   // 鬥士自己的高解析陰影（要在主陰影的更新旗標設定之前畫，不然會被清掉）
  // 陰影每格都更新。2026-12-11 修：原本為了效能每兩格才更新一次，結果跑動、出招時隔一格的陰影停在上一格的位置
  //   → 手臂、頭投在背上的影子一格錯、一格對，背部一直閃（電視上 30 FPS 時更明顯）。每格多約 1.2 ms
  //   ?shadow2 = 回到舊的每兩格更新（對照用）
  renderer.shadowMap.needsUpdate = !SHADOW_HALF || (shadowTick++ & 1) === 0;
  // 光影氛圍：輪廓光、光柱裡的霧和灰塵（顏色跟頂光一樣）
  RIM.uRimK.value = P.rimLight ?? 0; RIM.uRimC.value.copy(boxCol);
  stepHaze(scene, performance.now() / 1000, boxCol, P.boxH, Math.max(P.platW, P.platD) * 0.55, renderer.getPixelRatio());
  // 高光光暈（P.hiGlow）：平常也走後製，用比較低的門檻讓最亮的地方（道服高光、光柱）微微暈開；有命中特效時換回特效的門檻
  const amb = (P.hiGlow ?? 0) > 0.01 && P.bloom > 0.01;
  const sl = slashCopyList(), slOn = !!(sl && sl.length);         // 測試中的空間模糊刀光：要走後製那條路
  // 畫布沒開多重取樣（CANVAS_AA，見最上面）時一律走後製，抗鋸齒才有 FXAA 負責（預設的設定本來就每格都走後製）
  if (CANVAS_AA && (!(P.bloom > 0.01) || (glowFx <= 0 && postWarm && !amb && !slOn))) { postActive = false; gradeGL = false; renderer.render(scene, camera); return; }
  postActive = glowFx > 0; postWarm = true;
  if (!composer) {
    try {
      const rt = new THREE.WebGLRenderTarget(innerWidth || 2, innerHeight || 2, { type: THREE.HalfFloatType, samples: 0 });   // 不用多重取樣：抗鋸齒改由最後的 FXAA 處理（見 sizeComposer）
      composer = new EffectComposer(renderer, rt);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth || 2, innerHeight || 2), P.bloom, 0.4, BLOOM_T);
      composer.addPass(bloomPass); composer.addPass(outputPass = new OutputPass());
      gradePass = new ShaderPass(GradeShader);
      if (GRADE_P3) { gradePass.material.defines.GRADE_P3 = ''; gradePass.material.needsUpdate = true; }
      const gt = new THREE.CanvasTexture(grainCanvas); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.magFilter = gt.minFilter = THREE.NearestFilter; gt.generateMipmaps = false; gt.colorSpace = THREE.NoColorSpace;
      gradePass.uniforms.tGrain.value = gt;
      composer.addPass(gradePass);
      fxaaPass = new ShaderPass(FXAAShader); composer.addPass(fxaaPass);   // 抗鋸齒放在最後（FXAA 本來就是設計給最終畫面用的）
      if (FinalShader) {                                   // 合併後的最後一步（見 FinalShader）：調色數值、FXAA 解析度跟舊的步驟共用同一份
        finalPass = new ShaderPass(FinalShader);
        if (GRADE_P3) { finalPass.material.defines.GRADE_P3 = ''; finalPass.material.needsUpdate = true; }
        for (const k in gradeUniforms()) finalPass.uniforms[k] = gradePass.uniforms[k];
        finalPass.uniforms.resolution = fxaaPass.uniforms.resolution;
        finalPass.enabled = false; composer.addPass(finalPass);
        const q = bloomPass.fsQuad, r0 = q.render.bind(q);   // 合併模式：泛光只算到它自己的小圖，不疊回畫面（改由最後一步疊）
        q.render = rr => { if (skipBloomBlend && q.material === bloomPass.blendMaterial) return; r0(rr); };
      }
      sizeComposer(innerWidth || 2, innerHeight || 2);
    } catch (err) { console.warn('泛光無法使用，改用一般畫面', err); P.bloom = 0; composer = null; gradeGL = false; renderer.render(scene, camera); return; }
  }
  bloomPass.enabled = P.bloom > 0.01;                // 泛光強度 0：不算泛光（只剩調色和 FXAA）
  if (glowFx > 0 || !amb) { bloomPass.strength = P.bloom; bloomPass.threshold = BLOOM_T; bloomPass.radius = 0.4; }
  else { bloomPass.strength = P.hiGlow; bloomPass.threshold = P.hiT; bloomPass.radius = 0.6; }
  if (slOn) {                                                       // 先拍一張不含刀光的畫面副本，刀光讀它來抹開背後
    const w = composer.renderTarget1.width, h = composer.renderTarget1.height;
    if (!slashRT) slashRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
    if (slashRT.width !== w || slashRT.height !== h) slashRT.setSize(w, h);
    const su = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false;
    for (const p of sl) p.fx.group.visible = false;
    renderer.setRenderTarget(slashRT); renderer.render(scene, camera); renderer.setRenderTarget(null);
    for (const p of sl) { p.fx.group.visible = true; p.fx.setScene(slashRT.texture, w, h); }
    renderer.shadowMap.needsUpdate = su;
  }
  const gOn = P.fxGrade > 0.5 && !document.body.classList.contains('viewonly') && !window.__gradeCSS, U = gradePass.uniforms;   // __gradeCSS：除錯用，強制改回瀏覽器濾鏡（比對畫面）
  gradePass.enabled = gOn || GRADE_P3;                       // 廣色域模式：畫布是 P3，就算不調色也要轉色彩空間
  if (!gOn) { U.uSat.value = U.uCon.value = U.uBri.value = 1; U.uHue.value = U.uVig.value = U.uGrain.value = 0; U.uPR.value = renderer.getPixelRatio(); }
  if (gOn) {
    U.uSat.value = P.fxSat * GRADE_SAT_K; U.uCon.value = P.fxCon; U.uBri.value = P.fxBri; U.uHue.value = (P.fxHue || 0) * Math.PI / 180;
    U.uVig.value = P.fxVig; U.uGrain.value = P.fxGrain; U.uPR.value = renderer.getPixelRatio();
  }
  renderer.getDrawingBufferSize(U.uRes.value);
  // 輸出轉換併進調色：沒有色調映射、輸出是 sRGB 時，調色那一步順便做線性 → sRGB，OutputPass 關掉（調色關掉時照舊由 OutputPass 負責）
  const mergeOut = gradePass.enabled && renderer.toneMapping === THREE.NoToneMapping && renderer.outputColorSpace === THREE.SRGBColorSpace && !window.__noMergeOut;
  outputPass.enabled = !mergeOut; U.uOutSRGB.value = mergeOut ? 1 : 0;
  // 合併最後三步（見 FinalShader）：一般比賽畫面（有調色、輸出 sRGB）才用；其他情況照舊分開
  const fin = !!finalPass && mergeOut && !FINAL_OFF && !window.__noFinal;   // __noFinal：除錯用，執行中切回分開三步（逐像素比對）
  if (finalPass) finalPass.enabled = fin;
  fxaaPass.enabled = !fin; skipBloomBlend = fin;
  if (fin) { gradePass.enabled = false; finalPass.uniforms.tBloom.value = bloomPass.renderTargetsHorizontal[0].texture; finalPass.uniforms.uBloomOn.value = bloomPass.enabled ? 1 : 0; }
  composer.render();
  gradeGL = gOn;
}
let slashRT = null;

export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);          // 光之盒：全黑的虛空
scene.fog = new THREE.Fog(0x000000, 42, 105);

export const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
export const CAM_AZIM = 45 * Math.PI / 180;
const CAM_BASE = new THREE.Vector3();
// 鏡頭看的高度、窄畫面時拉遠的倍率 → match/view.js 的 V（V.camLookY、V.aspectK）
export function updateCamBase() {
  CAM_BASE.set(Math.sin(CAM_AZIM) * P.camDist, P.camY, Math.cos(CAM_AZIM) * P.camDist);
  const elevDeg = Math.atan2(P.camY, P.camDist) * 180 / Math.PI;
  V.camLookY = Math.max(0, 2.4 - (elevDeg - 20) * 0.1);
}

export const hemi = new THREE.HemisphereLight(0xfff3e6, 0x0a0806, 1);     // 光之盒：光從正上方來，地面幾乎不反光
export const fill = new THREE.DirectionalLight(0xe4ecff, 1);
fill.position.set(12, 8, 12);
scene.add(hemi, fill);
export const spot = new THREE.SpotLight(0xfff7f0, 1, 80, Math.PI / 5.2, 0.9, 2);   // 頂光：柔和的大光圈，中間亮、往邊緣暗下去
spot.position.set(2, 24, 2);
spot.castShadow = true;
spot.shadow.mapSize.set(2048, 2048);
spot.shadow.bias = -0.0004;
scene.add(spot, spot.target);
// 環境光（反射）：一個看不見的深藍色道場空間，天花板有一大片柔和的白光。
// 所有材質（榻榻米、道服、皮膚）都會反射到它 → 暗部不會死黑、表面有柔和的光澤，比較接近參考的遊戲畫面
{
  const env = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(60, 30, 60), new THREE.MeshBasicMaterial({ color: 0x050505, side: THREE.BackSide }));
  room.position.y = 12; env.add(room);
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 3.15, 2.85), side: THREE.DoubleSide }));
  sky.rotation.x = Math.PI / 2; sky.position.y = 26; env.add(sky);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(env, 0.04).texture;
  pm.dispose();
}
// 光之盒：平台正上方一片和平台一樣大的發光板，是整個場景唯一的光源（頂光從光板中心往下，均勻照亮整個平台、邊緣外立刻變黑）
export const boxCol = new THREE.Color();
const _IS_CV = new URLSearchParams(location.search).get('view') === 'character';
export function applyLighting() {
  const b = P.brightness * (_IS_CV ? P.cvLight : 1), H = P.boxH,   // b：角色預覽（白底）另外調暗
  R = Math.max(P.platW, P.platD) * 1.02;
  boxCol.setRGB(1, 0.93 - 0.1 * P.boxWarm, 0.86 - 0.24 * P.boxWarm);
  spot.color.copy(boxCol); spot.position.set(0, H, 0); spot.target.position.set(0, 0, 0); spot.target.updateMatrixWorld();
  spot.decay = 0; spot.distance = 0;
  spot.angle = Math.atan(R / H) * (1 + 0.5 * P.boxSoft); spot.penumbra = P.boxSoft;
  spot.intensity = 4.6 * b * P.boxLight;
  spot.shadow.radius = 4; spot.shadow.camera.near = H - 30; spot.shadow.camera.far = H + 20; spot.shadow.camera.updateProjectionMatrix();
  hemi.intensity = 0.25 * b * P.boxAmbient; fill.intensity = 0.2 * b * P.boxAmbient; fill.color.copy(boxCol);
  if (window.__boxReady) updateLightBox();
}
applyLighting();

// 平台：菱形。u = 螢幕右方、v = 往鏡頭方向
export const platform = new THREE.Group();
scene.add(platform);
const SC = Math.cos(CAM_AZIM), SS = Math.sin(CAM_AZIM);
// 鏡頭目前繞著平台轉了多少（有人被擊飛時會自動旋轉）；方向鍵永遠照「畫面上的方向」換算
// 鏡頭繞平台的轉角 → V.camYaw
export const screenDir = (sx, sy) => { const a = CAM_AZIM + V.camYaw, c = Math.cos(a), sn = Math.sin(a); return [sx * c + sy * sn, -sx * sn + sy * c]; };
export const toU = (x, z) => x * SC - z * SS;
export const toV = (x, z) => x * SS + z * SC;
export const fromUV = (u, v) => [u * SC + v * SS, -u * SS + v * SC];
// 平台形狀：菱形（左右角 platW、前後角 platD，u = 畫面右方、v = 往鏡頭方向）
// 換成「菱形座標」a = u/W + v/D、b = u/W − v/D 之後，平台就是 |a| ≤ 1、|b| ≤ 1 的正方形：
//   榻榻米的格線就是 a、b 等於固定值的線（和菱形的邊平行）
export const rhombus = (x, z) => Math.abs(toU(x, z)) / P.platW + Math.abs(toV(x, z)) / P.platD;   // <1 在平台上
export const edgeDist = (x, z) => (1 - rhombus(x, z)) / Math.hypot(1 / P.platW, 1 / P.platD);     // 平台內為正
// 離 (x, z) 最近的邊緣：邊緣上的點 (px, pz)、往外的方向 (nx, nz)（和那條邊垂直）
export function edgeInfo(x, z) {
  const u = toU(x, z), v = toV(x, z);
  const su = Math.sign(u) || 1, sv = Math.sign(v) || 1;
  let nu = su / P.platW, nv = sv / P.platD;
  const nl = Math.hypot(nu, nv); nu /= nl; nv /= nl;
  const d = edgeDist(x, z);                                   // 沿法線走 d 就到邊上
  let eu = u + nu * d, ev = v + nv * d;
  // 不要超出那條邊的兩端
  eu = su * Math.min(P.platW, Math.max(0, su * eu)); ev = sv * Math.min(P.platD, Math.max(0, sv * ev));
  const [px, pz] = fromUV(eu, ev), [nx, nz] = fromUV(nu, nv);
  return { px, pz, nx, nz };
}
export const platScreenW = () => 2 * P.platW;                         // 平台在畫面上的寬度（鏡頭遠近用）

// 平台表面：紅色榻榻米（照真實榻榻米的質感）
//   每一塊墊子都是獨立的厚塊：邊緣圓潤、墊子之間有小縫
//   表面：一條條隆起的草蓆紋（跟黑布邊平行），草紋細節來自 ambientCG 的 Tatami001（真實掃描，CC0），染成紅色
//   兩條邊包著黑色布邊（heri），從表面一路包到側面
const MAT_N = 5;                         // 5 × 5 塊（格線和菱形的邊平行）
const MAT_H = 0.14;                      // 墊子厚度
const MAT_GAP = 0.03;                    // 墊子之間的縫
const HERI = 0.05;                       // 黑布邊寬度（佔墊子的比例）
const TATAMI_BUMP = 1.1, TATAMI_ROUGH = 0.6;   // 掃描貼圖的凹凸、粗糙度要疊多少（0 = 不用，只靠程式算的草紋）
const RIBS = 64;                         // 每塊墊子的草紋條數（比真實少，遠處鏡頭也看得出一條條）
const slabTop = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0.45, vertexColors: true });   // 反光少一點，紅色才不會被洗淡
// 平台本體（墊子底下）：木框 → 內縮的暗層 → 底樑，側面看是一層一層的木作，不是一片平的
// 木紋和布邊的紋樣都是程式畫的（不用另外下載貼圖）
function makeWoodTex() {
  const W = 512, H = 128, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'); let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  c.fillStyle = '#6b4526'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) {                         // 順著長邊的木紋：深淺不一的細線，微微彎曲
    const y = rnd() * H, a = 0.05 + rnd() * 0.16, dark = rnd() < 0.7;
    c.strokeStyle = dark ? `rgba(38,20,8,${a})` : `rgba(190,140,90,${a * 0.7})`; c.lineWidth = 0.5 + rnd() * 1.6;
    c.beginPath(); c.moveTo(0, y); const w1 = (rnd() - 0.5) * 7, w2 = (rnd() - 0.5) * 7;
    c.bezierCurveTo(W * 0.33, y + w1, W * 0.66, y + w2, W, y); c.stroke();
  }
  for (let i = 0; i < 3; i++) {                           // 幾個木節
    const x = rnd() * W, y = 20 + rnd() * (H - 40), r = 5 + rnd() * 7, g = c.createRadialGradient(x, y, 0, x, y, r * 2.2);
    g.addColorStop(0, 'rgba(30,14,5,0.55)'); g.addColorStop(1, 'rgba(30,14,5,0)'); c.fillStyle = g; c.beginPath(); c.ellipse(x, y, r * 2.4, r, 0, 0, Math.PI * 2); c.fill();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.45, 2.2);
  t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); return t;   // 效能：2026-12-08 斜看的貼圖過濾 16 → 4（使用者看過對比圖）
}
export function makeHeriTex() {                                    // 榻榻米布邊的織紋：深色底上一排排暗金色的菱形小紋，加上使用過的痕跡
  const W = 1024, H = 64, cv = document.createElement('canvas'); cv.width = W; cv.height = H;   // 很長的一條（32 個菱形），每一段的磨損都不一樣
  const c = cv.getContext('2d');
  c.fillStyle = '#0b0b10'; c.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 2) { c.fillStyle = y % 4 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.25)'; c.fillRect(0, y, W, 1); }   // 布的織線
  const dia = (x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); c.fill(); };
  for (let i = 0; i < W / 32; i++) {
    const x = 16 + i * 32;
    dia(x, 32, 11, '#6f5621'); dia(x, 32, 7, '#0b0b10'); dia(x, 32, 3.2, '#8a6c2a');
    dia(x + 16, 12, 3, '#4d3c18'); dia(x + 16, 52, 3, '#4d3c18');
  }
  c.fillStyle = '#5b4619'; c.fillRect(0, 3, W, 1.5); c.fillRect(0, H - 4.5, W, 1.5);      // 上下各一條細金線
  // ---- 磨損（強度跟著「磨損的明顯程度」）----
  const k = Math.min(2.2, P.tatamiWear / 0.14);              // 1 = 預設的磨損程度
  if (k > 0.01) {
    let sd = 733; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    // 刮痕：斜斜的淺色細線
    c.lineCap = 'round';
    for (let i = 0; i < 150 * k; i++) {
      const x = rnd() * W, y = rnd() * H, len = 6 + rnd() * 26, a = (rnd() - 0.5) * 1.4;
      c.strokeStyle = `rgba(190,178,160,${(0.06 + rnd() * 0.16) * Math.min(1.4, k)})`; c.lineWidth = 0.5 + rnd() * 0.9;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); c.stroke();
    }
    const mkN = (rx, ry) => { const g = new Float32Array(rx * ry); for (let i = 0; i < g.length; i++) g[i] = rnd();   // 平滑的亂數場 0 ~ 1（左右可以無縫接起來）
      return (x, y) => { const fx = x / W * rx, fy = Math.min(ry - 1.001, y / H * (ry - 1)), x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const i0 = x0 % rx, i1 = (x0 + 1) % rx; return (g[y0 * rx + i0] * (1 - sx) + g[y0 * rx + i1] * sx) * (1 - sy) + (g[(y0 + 1) * rx + i0] * (1 - sx) + g[(y0 + 1) * rx + i1] * sx) * sy; }; };
    const nBig = mkN(14, 3), nMid = mkN(60, 5), nFine = mkN(400, 24);
    const im = c.getImageData(0, 0, W, H), d = im.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const q = (y * W + x) * 4, big = nBig(x, y), mid = nMid(x, y), fine = nFine(x, y);
      // 褪色：一片一片不規則的地方，黑色變成灰撲撲的褐色，金色的紋樣也被磨淡
      const fade = Math.max(0, Math.min(1, (big * 0.65 + mid * 0.35 - 0.44) * 3.2)) * Math.min(1, 0.8 * k) * (0.75 + fine * 0.5);
      // 邊緣：布邊的兩側最常被踩、被掃，磨得比中間嚴重，線頭露出來
      const eg = Math.min(y, H - 1 - y), edge = eg < 7 ? (1 - eg / 7) * (0.3 + mid * 0.7) * Math.min(1, 0.8 * k) : 0;
      const w = Math.min(0.85, fade + edge);
      d[q] += (74 + fine * 26 - d[q]) * w; d[q + 1] += (66 + fine * 22 - d[q + 1]) * w; d[q + 2] += (58 + fine * 18 - d[q + 2]) * w;
      // 磨穿的小洞：最嚴重的幾個點露出底下的草色
      const hole = Math.max(0, Math.min(1, (big * 0.5 + mid * 0.5 - (0.86 - 0.05 * Math.min(2, k))) * 14)) * (fine > 0.35 ? 1 : 0.3);
      if (hole > 0) { d[q] += (150 - d[q]) * hole * 0.8; d[q + 1] += (116 - d[q + 1]) * hole * 0.8; d[q + 2] += (74 - d[q + 2]) * hole * 0.8; }
    }
    c.putImageData(im, 0, 0);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); return t;   // 效能：2026-12-08 斜看的貼圖過濾 16 → 4（使用者看過對比圖）
}
const slabSide = new THREE.MeshStandardMaterial({ color: 0xffffff, map: makeWoodTex(), roughness: 0.62, envMapIntensity: 0.5 });   // 木框、底樑
const slabDark = new THREE.MeshStandardMaterial({ color: 0x120c08, roughness: 0.95 });                                           // 兩層木頭之間內縮的暗層
export const heriMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: makeHeriTex(), roughness: 0.82, envMapIntensity: 0.35, side: THREE.DoubleSide });  // 榻榻米的布邊
export function loadTatami() {
  // 三張掃描貼圖：顏色（必要）、凹凸方向、粗糙度（後兩張讀不到就只用程式算的，不影響遊戲）
  const load = url => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });
  Promise.all([load('assets/tatami/color.jpg'), load('assets/tatami/normal.jpg'), load('assets/tatami/roughness.jpg')]).then(([img, nImg, rImg]) => {
    if (!img) { loadDone.mat = true; return; }
    const N = 1024, n = N * N;
    const pixels = im => { const cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d'); c.drawImage(im, 0, 0, N, N); return c.getImageData(0, 0, N, N).data; };
    const raw = pixels(img), nRaw = nImg ? pixels(nImg) : null, rRaw = rImg ? pixels(rImg) : null;
    let rMean = 0; if (rRaw) { for (let k = 0; k < n; k++) rMean += rRaw[k * 4]; rMean /= n * 255; }
    const inHeriRow = new Uint8Array(N);
    // 磨損：幾片不規則的區域，磨得多的地方顏色淺一點、表面比較光滑；另外有幾處小小的深色污漬
    const wear = new Float32Array(n);
    { let ws = 77; const wr = () => (ws = (ws * 16807) % 2147483647) / 2147483647;
      const blob = (cx, cy, r, amt) => { const r2 = r * r; for (let y = Math.max(0, cy - r | 0); y < Math.min(N, cy + r | 0); y++) for (let x = Math.max(0, cx - r | 0); x < Math.min(N, cx + r | 0); x++) { const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy); if (d2 < r2) { const f = 1 - d2 / r2; wear[y * N + x] += amt * f * f; } } };
      for (let i = 0; i < 9; i++) blob(wr() * N, wr() * N, 90 + wr() * 170, P.tatamiWear * (0.5 + wr() * 0.5));          // 淺色的磨損
      for (let i = 0; i < 2; i++) blob(wr() * N, wr() * N, 16 + wr() * 26, -P.tatamiWear * (0.4 + wr() * 0.3));        // 深色的小污漬（少量、淡淡的）
    }
    let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const H = new Float32Array(n), C = new Float32Array(n * 3), R = new Float32Array(n);
    const ribPx = N / RIBS, border = Math.round(N * HERI);
    const ribVar = Array.from({ length: RIBS + 3 }, () => (rnd() - 0.5) * 0.12);
    // ---- 手工草蓆的不規則感（強度 = P.tatamiMess，0 = 整齊平整）----
    //   草條彎彎曲曲、粗細高低不一；表面有大片的起伏；編織的線斜斜地一上一下穿過草條；到處有翹起來的零散草稈
    const MESS = P.tatamiMess;
    const mkNoise = res => {                               // 平滑的亂數場（可無縫重複）：回傳 -1 ~ 1
      const g = new Float32Array(res * res); for (let i = 0; i < g.length; i++) g[i] = rnd() * 2 - 1;
      return (x, y) => {
        const fx = x / N * res, fy = y / N * res, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), i0 = (x0 % res + res) % res, j0 = (y0 % res + res) % res, i1 = (i0 + 1) % res, j1 = (j0 + 1) % res;
        return (g[j0 * res + i0] * (1 - sx) + g[j0 * res + i1] * sx) * (1 - sy) + (g[j1 * res + i0] * (1 - sx) + g[j1 * res + i1] * sx) * sy;
      };
    };
    const nWarp = mkNoise(20), nWarp2 = mkNoise(48), nFine = mkNoise(120), nLump = mkNoise(5), nLump2 = mkNoise(13), nTear = mkNoise(11);
    const ribH = Array.from({ length: RIBS + 3 }, () => 0.72 + rnd() * 0.5);          // 每一條草的高度（粗細）不同
    const ribPhase = Array.from({ length: RIBS + 3 }, () => rnd() * 6.28);
    // 零散的草稈：亮的（翹起來、反光）畫在紅色通道，暗的（縫隙、陰影）畫在綠色通道
    const strawCv = document.createElement('canvas'); strawCv.width = strawCv.height = N;
    const stc = strawCv.getContext('2d'); stc.fillStyle = '#000'; stc.fillRect(0, 0, N, N); stc.globalCompositeOperation = 'lighter'; stc.lineCap = 'round';
    for (let i = 0; i < 2600; i++) {
      const x = rnd() * N, y = border + rnd() * (N - 2 * border), len = 18 + rnd() * 110, ang = (rnd() - 0.5) * (rnd() < 0.2 ? 2.2 : 0.7), bright = rnd() < 0.8;
      stc.strokeStyle = bright ? `rgba(255,0,0,${0.4 + rnd() * 0.6})` : `rgba(0,255,0,${0.35 + rnd() * 0.6})`; stc.lineWidth = 1 + rnd() * 2.6;
      stc.beginPath(); stc.moveTo(x, y); stc.quadraticCurveTo(x + Math.cos(ang) * len * 0.5 + (rnd() - 0.5) * 8, y + Math.sin(ang) * len * 0.5 + (rnd() - 0.5) * 8, x + Math.cos(ang) * len, y + Math.sin(ang) * len); stc.stroke();
    }
    const straw = stc.getImageData(0, 0, N, N).data;
    const threadGap = N / 22 * 2.6, threadW = 4.5;      // 間隔越大，白色的編織線越少                // 編織線：間隔、粗細（像素）
    for (let y = 0; y < N; y++) {
      const ph = (y % ribPx) / ribPx;                       // 0 ~ 1：一條草紋從邊到邊
      const rib = Math.pow(Math.sin(Math.PI * ph), 0.8);    // 中間鼓起、條與條之間凹下
      const ribTone = ribVar[Math.floor(y / ribPx)];        // 每一條草的顏色略有不同（天然材料）
      const inHeri = y < border || y >= N - border; inHeriRow[y] = inHeri ? 1 : 0;
      for (let x = 0; x < N; x++) {
        const k = y * N + x, l = (0.3 * raw[k * 4] + 0.59 * raw[k * 4 + 1] + 0.11 * raw[k * 4 + 2]) / 255;
        if (inHeri) {                                       // 黑布邊：細布紋
          const cloth = ((x >> 1) + (y >> 1)) % 2 ? 0.02 : -0.02;
          H[k] = 0.55 + cloth + (rnd() - 0.5) * 0.02;
          const c = 0.012 + cloth * 0.12 + (rnd() - 0.5) * 0.004;
          C[k * 3] = c; C[k * 3 + 1] = c; C[k * 3 + 2] = c * 1.15; R[k] = 0.97;
        } else {
          const d = (l - 0.62) * 2.2;                       // 原本掃描的細編織
          let ribV = rib, toneV = ribTone, thr = 0, sL = 0, sD = 0, lump = 0;
          if (MESS > 0.001) {
            // 草條彎曲：把「這個點屬於哪一條草」的位置上下扭動，草條就會彎、會擠在一起、會岔開
            const yw = y + MESS * ribPx * (nWarp(x, y) * 0.9 + nWarp2(x, y) * 0.8 + nFine(x, y) * 0.35 + Math.sin(x * 0.012 + ribPhase[Math.floor(y / ribPx)]) * 0.25);
            const ri = Math.max(0, Math.min(RIBS + 1, Math.floor(yw / ribPx) + 1)), ph2 = yw / ribPx - Math.floor(yw / ribPx);
            const hh = 1 + (ribH[ri] - 1) * MESS;
            ribV = Math.pow(Math.sin(Math.PI * ph2), 0.8) * hh; toneV = ribVar[ri] * (1 + MESS);
            lump = (nLump(x, y) * 0.5 + nLump2(x, y) * 0.22) * MESS;          // 大片的高低起伏
            // 編織線：斜斜地走，每隔一條草才露出來（一上一下），所以看起來是一段一段斜的短線
            const u = x * 0.42 + yw + nWarp2(y, x) * 2.5 * MESS, ti = Math.floor(u / threadGap), tp = u - ti * threadGap;   // 線的走向：斜斜的、比較接近草條的方向，所以每一段露出來的線是長長的斜線
            if (tp < threadW && ((ri + ti) & 1) === 0) { const e = 1 - Math.abs(tp / threadW * 2 - 1); thr = Math.min(1, e * 2.2) * Math.min(1, Math.sin(Math.PI * ph2) * 2.2) * Math.min(1, MESS * 1.3); }
            sL = straw[k * 4] / 255 * MESS; sD = straw[k * 4 + 1] / 255 * MESS;
            // 破損：一塊一塊不規則的地方草稈斷掉、脫落，露出底下深色的草芯；破口的邊緣是翹起來的斷草（比較亮）
            const tn = nTear(x, y) * 0.7 + nWarp2(x, y) * 0.3, tear = Math.max(0, Math.min(1, (tn - (0.74 - 0.2 * Math.min(1.4, MESS))) / 0.12));   // 門檻越高，破損的深色缺口越少
            if (tear > 0) { const rim = tear * (1 - tear) * 4; sD = Math.min(1.6, sD + tear * 0.85); sL += rim * 0.9; ribV *= 1 - tear * 0.7; }
          }
          // 縫線：把草蓆勒出一段一段的鼓起（和墊子的波浪對齊）；縫線的位置凹下去、顏色深（不畫白色的線）
          { const fr = x / N * MAT_WAVES, dv = Math.abs(fr - Math.round(fr)) * (N / MAT_WAVES);
            if (dv < 7) { const e = 1 - dv / 7; lump -= e * 0.55; sD += e * 0.5; } }
          H[k] = ribV * 0.7 + d * 0.45 + lump + thr * 0.5 + sL * 0.42 - sD * 0.3;
          const v = Math.max(0, Math.min(1.3, 0.4 + ribV * 0.32 + d * 0.65 + toneV + wear[k] + lump * 0.22 + sL * 0.5 - sD * 0.24));
          // 紅色草蓆；編織線是褪色的淺色線
          C[k * 3] = 0.5 * v * (1 - thr) + 0.7 * thr; C[k * 3 + 1] = 0.035 * v * (1 - thr) + 0.36 * thr; C[k * 3 + 2] = 0.025 * v * (1 - thr) + 0.29 * thr;
          R[k] = 0.96 - Math.min(1, ribV) * 0.16 - sL * 0.12 + thr * 0.03;    // 鼓起的地方稍微有光澤（草的自然光澤，不像塑膠）
          if (rRaw) R[k] += (rRaw[k * 4] / 255 - rMean) * TATAMI_ROUGH;
          R[k] -= Math.max(0, wear[k]) * 0.9;                 // 磨過的地方比較光滑   // 掃描的粗糙度：每一根草的光澤略有不同
        }
      }
    }
    // 布邊內側：一條細細的壓線陰影
    for (const yb of [border, N - border - 1]) for (let x = 0; x < N; x++) { const k = yb * N + x; H[k] -= 0.3; }
    const mk = fill => { const cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d'); const im = c.createImageData(N, N); fill(im.data); c.putImageData(im, 0, 0); return cv; };
    const colCv = mk(d => { for (let k = 0; k < n; k++) { d[k * 4] = Math.min(255, Math.pow(C[k * 3], 1 / 2.2) * 255); d[k * 4 + 1] = Math.min(255, Math.pow(C[k * 3 + 1], 1 / 2.2) * 255); d[k * 4 + 2] = Math.min(255, Math.pow(C[k * 3 + 2], 1 / 2.2) * 255); d[k * 4 + 3] = 255; } });
    const nrmCv = mk(d => {                                 // 高度 → 法線（凹凸）
      const S = 2.6;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const k = y * N + x;
        const dx = (H[y * N + Math.min(N - 1, x + 1)] - H[y * N + Math.max(0, x - 1)]) * S;
        const dy = (H[Math.min(N - 1, y + 1) * N + x] - H[Math.max(0, y - 1) * N + x]) * S;
        let nx = -dx, ny = dy, nz = 1;
        if (nRaw && !inHeriRow[y]) {                         // 疊上掃描的凹凸：草蓆一根一根編織的細節（布邊不套用）
          nx += (nRaw[k * 4] / 255 * 2 - 1) * TATAMI_BUMP; ny += (nRaw[k * 4 + 1] / 255 * 2 - 1) * TATAMI_BUMP;
        }
        const L = Math.hypot(nx, ny, nz);
        d[k * 4] = (nx / L * 0.5 + 0.5) * 255; d[k * 4 + 1] = (ny / L * 0.5 + 0.5) * 255; d[k * 4 + 2] = (nz / L * 0.5 + 0.5) * 255; d[k * 4 + 3] = 255;
      }
    });
    const tex = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    for (const k of ['map', 'normalMap', 'roughnessMap']) if (slabTop[k]) slabTop[k].dispose();   // 重新產生時先釋放舊的貼圖
    slabTop.map = tex(colCv, true); slabTop.normalMap = tex(nrmCv);
    slabTop.roughnessMap = null; slabTop.roughness = 0.9;   // 效能：2026-12-08 草蓆光澤貼圖拿掉、改固定 0.9（使用者看過對比圖；草蓆本來就霧面，看不出差別）
    slabTop.normalScale.setScalar(P.tatamiBump ?? 1); slabTop.needsUpdate = true;
    loadDone.mat = true;
  });
}
const slab = new THREE.Mesh(undefined, slabSide);              // 平台本體（在墊子底下）
slab.receiveShadow = slab.castShadow = true;
platform.add(slab);
const slabWedge = new THREE.Mesh(undefined, new THREE.MeshStandardMaterial({ color: 0x3a2a1e, roughness: 0.7, metalness: 0.05, side: THREE.DoubleSide }));   // 平台底下往內收的斜面（深色木頭）
slabWedge.castShadow = slabWedge.receiveShadow = true; platform.add(slabWedge);
const slabGap = new THREE.Mesh(undefined, slabDark), slabBeam = new THREE.Mesh(undefined, slabSide);   // 內縮的暗層、底樑（含一排樑頭）
for (const m of [slabGap, slabBeam]) { m.receiveShadow = m.castShadow = true; platform.add(m); }
const matsMesh = new THREE.Mesh(undefined, slabTop);           // 25 塊墊子合成一個物件（一次繪製）
matsMesh.receiveShadow = true; matsMesh.castShadow = false;   // 效能：2026-12-08 草蓆不畫進陰影圖（底座照樣投影，神像上的影子不變）
platform.add(matsMesh);
// 2026-12-16 使用者：「平台上很多莫名其妙的淺色稻草，移除」→ 散落、翹起的 3D 草稈預設不畫（網址加 ?straw=on 才有，對照用）
const STRAW_ON = new URLSearchParams(location.search).get('straw') === 'on';
const strawMesh = new THREE.Mesh(undefined, new THREE.MeshStandardMaterial({ color: 0xb8402c, roughness: 0.75, side: THREE.DoubleSide }));   // 散落、翹起的草稈
strawMesh.receiveShadow = true; if (STRAW_ON) platform.add(strawMesh);
const heriMesh = new THREE.Mesh(undefined, heriMat);           // 所有墊子的布邊（稍微凸起的實體，合成一個物件）
heriMesh.receiveShadow = true;
platform.add(heriMesh);
// 菱形座標 (a, b) → 平台座標 (x, z)；a、b 都在 −1 ~ 1
const abToXZ = (a, b) => fromUV(P.platW * (a + b) / 2, P.platD * (a - b) / 2);
const xzToAB = (x, z) => { const u = toU(x, z) / P.platW, v = toV(x, z) / P.platD; return [u + v, u - v]; };
// 一塊榻榻米：頂面是細分的網格，順著草條的方向有一鼓一鼓的波浪（縫線把草蓆勒出一段一段的鼓起），邊緣往下收圓
const MAT_WAVES = 6;                     // 每塊墊子有幾段鼓起
// 墊子表面的高度：fa、fb 是在這塊墊子裡的位置（0 ~ 1）。縫線的位置凹下去、兩條縫線中間鼓起來，靠近邊緣往下收
function matY(fa, fb) {
  const sm = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const puff = Math.pow(Math.abs(Math.sin(Math.PI * fa * MAT_WAVES)), 0.55);
  const ef = sm(0, 0.03, Math.min(fa, 1 - fa)) * sm(0, 0.07, Math.min(fb, 1 - fb));
  return [P.matWave * (puff - 0.6) * ef - (1 - ef) * 0.032, ef];
}
// 破損是「結構上的凹陷」：把那一塊的表面往下壓（草被磨掉、少了一層），不是另外貼一片東西上去
//   dents：這塊墊子上的破損（位置、大小、亂數種子）。有破損的墊子網格切得比較細，凹陷的邊緣才會不規則
const dentNoise = (x, y) => {                              // 便宜的平滑亂數（-1 ~ 1）
  const h = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
  const x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
  return (h(x0, y0) * (1 - sx) + h(x0 + 1, y0) * sx) * (1 - sy) + (h(x0, y0 + 1) * (1 - sx) + h(x0 + 1, y0 + 1) * sx) * sy;
};
const DENT_RIM = 0.45;                   // 破口邊緣加深的程度（0 = 不加深）
const DENT_DEPTH = 0.06;                // 凹陷最深的地方比表面低多少
const DENT_COLOR = [0.5, 0.42, 0.42];    // 凹陷處的顏色倍率：比草蓆面更深的紅（露出底下顏色比較深的草）
function matGeo(a0, b0, step, shrink, dents = []) {
  const NU = dents.length ? 72 : 36, NV = dents.length ? 30 : 8, aL = a0 + shrink, aR = a0 + step - shrink, bL = b0 + shrink, bR = b0 + step - shrink;
  const sm = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  let hs = (Math.round((a0 + 2) * 977) * 31 + Math.round((b0 + 2) * 613) * 17 + 7) % 2147483647 || 1; const hr = () => (hs = (hs * 16807) % 2147483647) / 2147483647;
  // 每一塊墊子用同一張貼圖的不同部分：隨機左右翻、前後翻，再順著草條的方向錯開幾段（錯開的量是一段鼓起的整數倍，凹槽才會對齊）
  //   2 × 2 × 6 = 24 種排法，所以每塊的污漬、破損、編織線位置都不一樣，不用多產生貼圖
  const flipU = hr() < 0.5, flipV = hr() < 0.5, shiftU = Math.floor(hr() * MAT_WAVES) / MAT_WAVES;
  const P0 = [], UV = [], CL = [];
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
    const fa = i / NU, fb = j / NV, a = aL + (aR - aL) * fa, b = bL + (bR - bL) * fb, [x, z] = abToXZ(a, b);
    const [yb, ef] = matY(fa, fb);
    let dw = 0, rim = 0;                                     // 這個點凹陷的程度（0 ~ 1）、是不是在破口的邊緣
    for (const dt of dents) {
      const dx = (fa - dt.ca) / (dt.w / 2), dy = (fb - dt.cb) / (dt.h / 2);
      if (Math.abs(dx) > 1.9 || Math.abs(dy) > 1.9) continue;
      // 邊界不規則：兩層大小不同的亂數，再加上「每一根草裂開的長短不同」（順著草條方向的毛邊）
      const inside = 1 - Math.hypot(dx, dy) + dentNoise(fa * 9 + dt.seed, fb * 9 + dt.seed) * 0.5 + dentNoise(fa * 31 + dt.seed, fb * 31) * 0.2 + dentNoise(dt.seed * 3.7, fb * 160) * 0.28;
      dw = Math.max(dw, sm(0, 0.45, inside));
      rim = Math.max(rim, sm(-0.16, 0.03, inside) * (1 - sm(0.03, 0.3, inside)));        // 破口邊緣的一圈：剛好在凹下去的斜面上
    }
    const y = yb + (hr() - 0.5) * P.matWave * 0.22 * ef - dw * DENT_DEPTH * ef * (1 + dentNoise(fa * 70, fb * 70) * 0.25);   // 凹陷的底也不是平的
    const sh = 1 - rim * DENT_RIM;                           // 邊緣加深：像破口邊緣的陰影，俯視時輪廓才清楚
    CL.push([(1 + (DENT_COLOR[0] - 1) * dw) * sh, (1 + (DENT_COLOR[1] - 1) * dw) * sh, (1 + (DENT_COLOR[2] - 1) * dw) * sh]);
    const tu = Math.min(1, Math.max(0, (a - a0) / step)), tv = Math.min(1, Math.max(0, (b - b0) / step));
    P0.push([x, y, z]); UV.push([(flipU ? 1 - tu : tu) + shiftU, flipV ? 1 - tv : tv]);
  }
  const at = (i, j) => P0[Math.max(0, Math.min(NV, j)) * (NU + 1) + Math.max(0, Math.min(NU, i))];
  const NR = P0.map((_, k) => {                               // 每個點的法線：用左右、前後鄰居的高度差算
    const i = k % (NU + 1), j = (k - i) / (NU + 1), A = at(i - 1, j), B = at(i + 1, j), C = at(i, j - 1), D = at(i, j + 1);
    const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [D[0] - C[0], D[1] - C[1], D[2] - C[2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; if (n[1] < 0) n = n.map(v => -v);
    const l = Math.hypot(...n) || 1; return n.map(v => v / l);
  });
  const pos = [], nor = [], uv = [], col = [];
  const tri = (ks, n) => { for (const k of ks) { pos.push(...P0[k]); nor.push(...(n || NR[k])); uv.push(...UV[k]); col.push(...CL[k]); } };
  const up = (() => { const A = P0[0], B = P0[1], C = P0[NU + 1]; return ((B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2])) > 0; })();   // 三角形要朝上
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    const k0 = j * (NU + 1) + i, k1 = k0 + 1, k2 = k0 + NU + 1, k3 = k2 + 1;
    if (up) { tri([k0, k1, k3]); tri([k0, k3, k2]); } else { tri([k0, k3, k1]); tri([k0, k2, k3]); }
  }
  // 側面：沿著外圈往下拉到墊子底部
  const ring = [];
  for (let i = 0; i < NU; i++) ring.push(i); for (let j = 0; j < NV; j++) ring.push(j * (NU + 1) + NU);
  for (let i = NU; i > 0; i--) ring.push(NV * (NU + 1) + i); for (let j = NV; j > 0; j--) ring.push(j * (NU + 1));
  const cx = (P0[0][0] + P0[P0.length - 1][0]) / 2, cz = (P0[0][2] + P0[P0.length - 1][2]) / 2;
  for (let r = 0; r < ring.length; r++) {
    const A = P0[ring[r]], B = P0[ring[(r + 1) % ring.length]], A2 = [A[0], -MAT_H, A[2]], B2 = [B[0], -MAT_H, B[2]];
    let n = [-(B[2] - A[2]), 0, B[0] - A[0]]; const l = Math.hypot(n[0], n[2]) || 1; n = [n[0] / l, 0, n[2] / l];
    const out = n[0] * ((A[0] + B[0]) / 2 - cx) + n[2] * ((A[2] + B[2]) / 2 - cz) > 0; if (!out) n = [-n[0], 0, -n[2]];
    const ua = UV[ring[r]], ub = UV[ring[(r + 1) % ring.length]];
    const quad = out ? [[A, ua], [A2, ua], [B2, ub], [A, ua], [B2, ub], [B, ub]] : [[A, ua], [B2, ub], [A2, ua], [A, ua], [B, ub], [B2, ub]];
    for (const [pt, t] of quad) { pos.push(...pt); nor.push(...n); uv.push(...t); col.push(1, 1, 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
export function buildMats() {
  let msd = 23; const matRnd = () => (msd = (msd * 16807) % 2147483647) / 2147483647;   // 固定的亂數：每次重建顏色都一樣
  const heriQuads = [];
  let dsd = 9157; const dmgRnd = () => (dsd = (dsd * 16807) % 2147483647) / 2147483647;   // 破損用自己的亂數，改破損數量不會動到其他東西的位置
  // 破損的總數是固定的（墊子數 × P.matDamage，四捨五入），再隨機分給各塊墊子 —— 數量不會因為運氣忽多忽少
  const dentCount = new Array(MAT_N * MAT_N).fill(0), dentSpots = [];
  for (let q = Math.round(MAT_N * MAT_N * P.matDamage); q > 0; q--) dentCount[Math.floor(dmgRnd() * MAT_N * MAT_N)]++;
  const gradA = Math.hypot(1 / P.platW, 1 / P.platD);           // 1 個世界單位 = 多少 a（或 b）
  const bevel = 0.035;
  const shrink = (MAT_GAP / 2 + 0.01) * gradA;                  // 墊子的邊緣現在是往下收圓的，不用再留倒角的寬度
  const step = 2 / MAT_N, parts = [];
  for (let i = 0; i < MAT_N; i++) for (let j = 0; j < MAT_N; j++) {
    const a0 = -1 + i * step, b0 = -1 + j * step;
    // 破損：每塊墊子隨機 0 ~ 數處（平均 P.matDamage 處），位置和大小隨機，不會壓到布邊
    const dents = [], cnt = dentCount[i * MAT_N + j];
    let msd = 4001 + (i * MAT_N + j) * 7919; const mr = () => (msd = (msd * 16807) % 2147483647) / 2147483647;   // 每塊墊子自己的亂數：之後增減破損的數量，已經在的不會移位
    for (let q = 0; q < cnt; q++) { const w = 0.1 + mr() * 0.13, h = 0.12 + mr() * 0.16; dents.push({ w, h, ca: 0.08 + w / 2 + mr() * (0.84 - w), cb: HERI + 0.05 + h / 2 + mr() * (0.9 - 2 * HERI - h), seed: mr() * 50 }); }
    const g = matGeo(a0, b0, step, shrink, dents);
    for (const dt of dents) dentSpots.push(abToXZ(a0 + step * dt.ca, b0 + step * dt.cb));
    // 每一塊墊子的顏色略有不同（新舊、日曬不一），靠近平台中央、踩得多的顏色淺一點
    const centre = 1 - Math.min(1, Math.hypot(a0 + step / 2, b0 + step / 2) / 1.1);
    g.userData.tint = 0.9 + centre * 0.12 + (matRnd() - 0.5) * 0.1;
    parts.push(g);
    // 布邊：沿著墊子的兩條邊各一條，比草蓆面高一點點
    for (const [bA, bB] of [[b0 + shrink, b0 + HERI * step], [b0 + step - HERI * step, b0 + step - shrink]]) heriQuads.push([a0 + shrink, a0 + step - shrink, bA, bB]);
  }
  // 合併
  let total = 0; for (const g of parts) total += g.attributes.position.count;
  const P3 = new Float32Array(total * 3), N3 = new Float32Array(total * 3), U2 = new Float32Array(total * 2), C3 = new Float32Array(total * 3);
  let o = 0;
  for (const g of parts) {
    const gi = g.index ? g.toNonIndexed() : g;
    P3.set(gi.attributes.position.array, o * 3); N3.set(gi.attributes.normal.array, o * 3); U2.set(gi.attributes.uv.array, o * 2);
    { const cs = gi.attributes.color.array, t = g.userData.tint; for (let q = 0; q < cs.length; q++) C3[o * 3 + q] = cs[q] * t; }
    o += gi.attributes.position.count;
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(P3.subarray(0, o * 3), 3));
  m.setAttribute('normal', new THREE.BufferAttribute(N3.subarray(0, o * 3), 3));
  m.setAttribute('uv', new THREE.BufferAttribute(U2.subarray(0, o * 2), 2));
  m.setAttribute('color', new THREE.BufferAttribute(C3.subarray(0, o * 3), 3));
  if (matsMesh.geometry) matsMesh.geometry.dispose();
  matsMesh.geometry = m; matsMesh.userData.dentSpots = dentSpots;      // 破損的位置（除錯、檢查用）
  // 布邊的實體：每條是一個很扁的長條（頂面 + 四個斜的側面），貼上織紋
  {
    const hp = [], hn = [], hu = [], gx = Math.hypot(1 / P.platW, 1 / P.platD);
    let hsd = 611; const heriRnd = () => (hsd = (hsd * 16807) % 2147483647) / 2147483647;
    const quad = (pts, uvs) => {                              // 兩個三角形；法線由三個點算出來
      const [A, B, C2, D] = pts, e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [D[0] - A[0], D[1] - A[1], D[2] - A[2]];
      let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...n) || 1; n = n.map(v => v / l);
      for (const k of [0, 1, 2, 0, 2, 3]) { hp.push(...pts[k]); hn.push(...n); hu.push(...uvs[k]); }
    };
    for (const [a1, a2, b1, b2] of heriQuads) {
      const sl = P.heriH * 0.9 * gx;                           // 側面往外斜出去一點（倒角）
      const top = [[a1, b1], [a1, b2], [a2, b2], [a2, b1]].map(([a, b]) => { const [x, z] = abToXZ(a, b); return [x, P.heriH, z]; });
      const base = [[a1 - sl, b1 - sl], [a1 - sl, b2 + sl], [a2 + sl, b2 + sl], [a2 + sl, b1 - sl]].map(([a, b]) => { const [x, z] = abToXZ(a, b); return [x, -0.04, z]; });
      const len = Math.hypot(top[3][0] - top[0][0], top[3][2] - top[0][2]), rep = len / 4, uo = heriRnd();      // 貼圖很長（4 個單位），每條布邊從不同的地方開始取，磨損的位置才會各不相同
      const flip = top[1][0] * 0 + ((top[1][2] - top[0][2]) * (top[3][0] - top[0][0]) - (top[1][0] - top[0][0]) * (top[3][2] - top[0][2])) < 0;   // 讓頂面朝上
      const T = flip ? [top[0], top[3], top[2], top[1]] : top, Bs = flip ? [base[0], base[3], base[2], base[1]] : base;
      const tuv = flip ? [[uo, 0], [uo + rep, 0], [uo + rep, 1], [uo, 1]] : [[uo, 0], [uo, 1], [uo + rep, 1], [uo + rep, 0]];
      quad(T, tuv);
      for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; quad([T[k2], T[k], Bs[k], Bs[k2]], [tuv[k2], tuv[k], tuv[k], tuv[k2]]); }
    }
    const hg = new THREE.BufferGeometry();
    hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3)); hg.setAttribute('normal', new THREE.Float32BufferAttribute(hn, 3)); hg.setAttribute('uv', new THREE.Float32BufferAttribute(hu, 2));
    if (heriMesh.geometry) heriMesh.geometry.dispose();
    heriMesh.geometry = hg;
  }
  // 翹起來、脫落的草稈：一根一根真的躺在墊子上（有些伸出墊子邊緣、橫跨縫隙），輪廓才會有破損的感覺（預設關，?straw=on 才畫）
  if (STRAW_ON) {
    const sp = [], sn = [], stepW = 2 / MAT_N, per = Math.round(9 * P.tatamiMess);
    for (let i = 0; i < MAT_N; i++) for (let j = 0; j < MAT_N; j++) for (let q = 0; q < per; q++) {
      const a = -1 + (i + matRnd() * 1.06 - 0.03) * stepW, b = -1 + (j + matRnd() * 1.06 - 0.03) * stepW;
      if (Math.abs(a) > 0.985 || Math.abs(b) > 0.985) continue;
      const [x, z] = abToXZ(a, b), [x2, z2] = abToXZ(a + 0.05, b);                // 草條的方向（順著 a）
      const base = Math.atan2(z2 - z, x2 - x), ang = base + (matRnd() - 0.5) * (matRnd() < 0.25 ? 2.4 : 0.9);
      const len = 0.18 + matRnd() * 0.55, w = 0.008 + matRnd() * 0.014, y0 = 0.006 + P.matWave * 0.35 + matRnd() * 0.01, y1 = y0 + (matRnd() < 0.4 ? matRnd() * 0.07 : 0.004);
      const dx = Math.cos(ang) * len / 2, dz = Math.sin(ang) * len / 2, px = -Math.sin(ang) * w, pz = Math.cos(ang) * w;
      const A = [x - dx - px, y0, z - dz - pz], B = [x - dx + px, y0, z - dz + pz], C = [x + dx + px, y1, z + dz + pz], D = [x + dx - px, y1, z + dz - pz];
      for (const pt of [A, B, C, A, C, D]) { sp.push(...pt); sn.push(0, 1, 0); }
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute('normal', new THREE.Float32BufferAttribute(sn, 3));
    if (strawMesh.geometry) strawMesh.geometry.dispose();
    strawMesh.geometry = sg;
  }
}
export function buildSlab() {
  // 菱形往內縮 t（世界單位）後擠出一層；bevel：邊緣的小斜面（倒角），會接到光
  const gradA = Math.hypot(1 / P.platW, 1 / P.platD);
  const layer = (inset, yTop, h, bevel) => {
    const b = Math.min(bevel, h * 0.45), k = Math.max(0.05, 1 - (inset + b) * gradA);
    const shape = new THREE.Shape();
    [[P.platW * k, 0], [0, -P.platD * k], [-P.platW * k, 0], [0, P.platD * k]].forEach(([u, v], i) => { const [x, z] = fromUV(u, v); i ? shape.lineTo(x, -z) : shape.moveTo(x, -z); });
    const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.005, h - 2 * b), bevelEnabled: b > 0.002, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 1 });
    geo.rotateX(-Math.PI / 2); geo.translate(0, yTop - h + b, 0);
    return geo;
  };
  const depth = Math.max(0.05, P.thick - MAT_H), y0 = -MAT_H;
  const set = (mesh, geo) => { if (mesh.geometry) mesh.geometry.dispose(); mesh.geometry = geo; mesh.visible = true; };
  if (depth < 0.12) {                                           // 平台調得很薄：只做一層木框
    set(slab, layer(0, y0, depth, 0.012)); slabGap.visible = slabBeam.visible = false;
  } else {
    const hF = depth * 0.44, hG = depth * 0.2, hB = depth - hF - hG, inG = 0.11, inB = 0.03;
    set(slab, layer(0, y0, hF, 0.022));                         // 上層木框：和平台邊緣切齊
    set(slabGap, layer(inG, y0 - hF, hG, 0));                   // 中間：內縮的暗層（一道陰影線）
    // 底樑 + 沿著四條邊排列、從暗層伸出來的樑頭
    const beam = layer(inB, y0 - hF - hG, hB, 0.018), parts = [beam.index ? beam.toNonIndexed() : beam];
    const corners = [[P.platW, 0], [0, -P.platD], [-P.platW, 0], [0, P.platD]].map(([u, v]) => fromUV(u, v));
    for (let e = 0; e < 4; e++) {
      const [x1, z1] = corners[e], [x2, z2] = corners[(e + 1) % 4], L = Math.hypot(x2 - x1, z2 - z1), n = Math.max(3, Math.round(L / 1.15));
      const dx = (x2 - x1) / L, dz = (z2 - z1) / L, mx = (x1 + x2) / 2, mz = (z1 + z2) / 2, ml = Math.hypot(mx, mz) || 1, nx = mx / ml, nz = mz / ml;   // 邊的方向、往外的方向
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, bw = 0.2, bd = inG - 0.012, bh = hG * 0.82;
        const g = new THREE.BoxGeometry(bw, bh, bd);
        g.rotateY(Math.atan2(dx, dz) + Math.PI / 2);
        g.translate(x1 + (x2 - x1) * t - nx * (bd / 2 + 0.014) * 1.0, y0 - hF - hG / 2, z1 + (z2 - z1) * t - nz * (bd / 2 + 0.014) * 1.0);
        parts.push(g.toNonIndexed());
      }
    }
    let tot = 0; for (const g of parts) tot += g.attributes.position.count;
    const P3 = new Float32Array(tot * 3), N3 = new Float32Array(tot * 3), U2 = new Float32Array(tot * 2); let o = 0;
    for (const g of parts) { P3.set(g.attributes.position.array, o * 3); N3.set(g.attributes.normal.array, o * 3); U2.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(P3, 3)); mg.setAttribute('normal', new THREE.BufferAttribute(N3, 3)); mg.setAttribute('uv', new THREE.BufferAttribute(U2, 2));
    set(slabBeam, mg);
  }
  if (slabWedge.geometry) slabWedge.geometry.dispose();
  if (UNDER_ON && P.wedgeH > 0.01) {
    const gA = Math.hypot(1 / P.platW, 1 / P.platD), k0 = 1 - 0.09 * gA, k1 = BEAR_K(), yA = -P.thick, yB = -UNDER();
    const ring = (k, y) => [[P.platW, 0], [0, -P.platD], [-P.platW, 0], [0, P.platD]].map(([u, v]) => { const [x, z] = fromUV(u * k, v * k); return [x, y, z]; });
    const A = ring(k0, yA), Bq = ring(k1, yB), pos = [];
    const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let e = 0; e < 4; e++) { const j2 = (e + 1) % 4; quad(A[e], Bq[e], Bq[j2], A[j2]); }
    quad(Bq[0], Bq[3], Bq[2], Bq[1]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    slabWedge.geometry = g; slabWedge.visible = true;
  } else slabWedge.visible = false;
  buildMats();
}
buildSlab();

// ---- 光之盒：光板（在往上出界線之上，鏡頭從上往下看時大多在畫面外）、平台邊緣一圈金屬框、平台下方的光暈 ----
export const BOX = { group: new THREE.Group() };
scene.add(BOX.group);
{
  BOX.panelMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false, side: THREE.DoubleSide });
  BOX.frameMat = new THREE.MeshStandardMaterial({ color: 0x8c857c, metalness: 1, roughness: 0.28 });
  BOX.frameMat.color.multiplyScalar(0.5);   // 2026-12-07 使用者：平台邊緣的銀色框反光太亮 → 降低 50%（全金屬材質的反光＝顏色，線性空間乘 0.5）
  BOX.panel = new THREE.Mesh(undefined, BOX.panelMat); BOX.group.add(BOX.panel);
  BOX.panelBack = new THREE.Mesh(undefined, new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.6, metalness: 0.4 })); BOX.group.add(BOX.panelBack);
  BOX.rim = new THREE.Mesh(undefined, BOX.frameMat); BOX.rim.castShadow = false; BOX.rim.receiveShadow = true; platform.add(BOX.rim);
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,236,210,0.55)'); gr.addColorStop(0.45, 'rgba(255,220,180,0.18)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  BOX.glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
  BOX.glow.rotation.x = -Math.PI / 2; BOX.group.add(BOX.glow);
}
// 菱形（u, v）的四個角，縮放 k
const rhombusPts = k => [[P.platW * k, 0], [0, -P.platD * k], [-P.platW * k, 0], [0, P.platD * k]].map(([u, v]) => fromUV(u, v));
function rhombusGeo(k, y) {
  const shape = new THREE.Shape();
  rhombusPts(k).forEach(([x, z], i) => i ? shape.lineTo(x, -z) : shape.moveTo(x, -z));
  const g = new THREE.ShapeGeometry(shape); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return g;
}
export function buildLightBox() {
  for (const m of [BOX.panel, BOX.panelBack, BOX.rim]) if (m.geometry) m.geometry.dispose();
  const H = P.boxH;
  BOX.panel.geometry = rhombusGeo(1.02, 0); BOX.panel.geometry.rotateX(Math.PI); BOX.panel.position.y = H;   // 發光面朝下
  const back = new THREE.ExtrudeGeometry((() => { const sh = new THREE.Shape(); rhombusPts(1.06).forEach(([x, z], i) => i ? sh.lineTo(x, -z) : sh.moveTo(x, -z)); return sh; })(), { depth: 0.8, bevelEnabled: false });
  back.rotateX(-Math.PI / 2); back.translate(0, H + 0.02, 0); BOX.panelBack.geometry = back;
  // 平台頂面邊緣一圈細金屬框
  const pts = rhombusPts(1.0), parts = [];
  for (let e = 0; e < 4; e++) {
    const [x1, z1] = pts[e], [x2, z2] = pts[(e + 1) % 4], L = Math.hypot(x2 - x1, z2 - z1);
    const bx = new THREE.BoxGeometry(L + 0.12, 0.09, 0.09);
    bx.rotateY(-Math.atan2(z2 - z1, x2 - x1)); bx.translate((x1 + x2) / 2, 0.03, (z1 + z2) / 2);
    parts.push(bx.toNonIndexed());
  }
  let n = 0; for (const p of parts) n += p.attributes.position.count;
  const P3 = new Float32Array(n * 3), N3 = new Float32Array(n * 3); let o = 0;
  for (const p of parts) { P3.set(p.attributes.position.array, o * 3); N3.set(p.attributes.normal.array, o * 3); o += p.attributes.position.count; }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(P3, 3)); rg.setAttribute('normal', new THREE.BufferAttribute(N3, 3));
  BOX.rim.geometry = rg;
  updateLightBox();
}
function updateLightBox() {
  BOX.panel.position.y = P.boxH;
  BOX.panelMat.color.copy(boxCol).multiplyScalar(2.2 * P.boxLight);
  BOX.glow.position.y = window.__FLOOR && window.__FLOOR.group.visible ? window.__FLOOR.y + 0.03 : -P.thick - 7;
  BOX.glow.scale.setScalar(Math.max(P.platW, P.platD) * 3.2);
  BOX.glow.material.opacity = P.underGlow; BOX.glow.visible = P.underGlow > 0.001;
  BOX.glow.material.color.copy(boxCol);
}
window.__boxReady = true;
buildLightBox();

// ---- 地板：扛擂台的人（神像）腳踩的高度。原本是一整片黑色鏡面（倒映擂台和神像）——
//   2026-12-08 使用者決定整個取消：一般比賽鏡頭下完全看不到倒影（逐像素比對相同），只有 KO／勝負遠景看得到神像腳下淡淡的倒影，
//   卻每格要把整個場景多畫一次（×1.60 約 6.5 毫秒）。現在地板本身不畫東西（背景就是全黑），只留高度給神像、出局判定、光暈用
export const FLOOR = { y: -3.6, fit: false, group: new THREE.Group() };
window.__FLOOR = FLOOR;
scene.add(FLOOR.group);
export function floorApply() {
  const on = P.floorOn >= 0.5 && VIEW_Q !== 'character';
  FLOOR.group.visible = on;
  FLOOR.group.position.y = FLOOR.y;
  // 光之盒的光暈貼在地板上
  if (BOX && BOX.glow) BOX.glow.position.y = on ? FLOOR.y + 0.03 : -P.thick - 7;
}
// 地板高度 = 平台水平時扛擂台的人腳踩的地方（用道服扛人的身材算，再往上一點：平常膝蓋微彎，往上往下都有空間）
FLOOR.REST = -0.08;                // 平常站直、膝蓋微彎（越小站得越直、平台越高）
export function floorFit() {
  if (FLOOR.fit || !giBear.ready || !bearers.length || !bearers[0].gi) return;
  const R = giBear.rest; let sum = 0;
  for (const b of bearers) {
    const s = b.gi.s, L = (R.upper + R.fore) * s, half = R.shoulderX * s * 1.15;
    const horiz = Math.hypot(0.24, half - R.shoulderX * s), vert = Math.sqrt(Math.max(0.01, (0.9 * L) ** 2 - horiz ** 2));
    sum += -UNDER() - (R.shoulderY * s - 0.08 + vert);
  }
  FLOOR.y = sum / bearers.length + FLOOR.REST;
  const s0 = bearers.reduce((a, b) => a + b.gi.s, 0) / bearers.length, legLen = (R.thigh + R.shin) * s0;
  FLOOR.U = 0.12;                                             // 平台能抬多高：手臂伸直、踮腳
  FLOOR.D = legLen * 0.42 - FLOOR.REST + 0.28;                // 能壓多低：蹲低＋手肘彎
  FLOOR.Dcol = legLen * 0.72 - FLOOR.REST + 0.2;              // 塌陷那一角：跪下
  FLOOR.fit = true;
  floorApply();
}
// 畫面上的平台傾斜：遊戲手感（斜坡重力、滑動）照 tilt 算；畫面只斜到扛擂台的人撐得住的範圍，塌陷那一角放寬
const _pvC = [[1, 0], [0, -1], [-1, 0], [0, 1]], _pvPts = [];
// 底下是神像時（match/statues.js），畫面傾斜的上限改照神像撐得住的範圍：[x, z, 能壓多低, 能抬多高, ...]（平台座標）
export const PV_SUPPORT = { pts: null };
const PLAT_WOB = { rock: 0.035, drop: 0.12, freq: 2.6, decay: 2.4 };   // 開場落地的晃動：搖的角度（弧度）、下沉幾公尺、每秒幾下、多快停下來
let pvRx = 0, pvRz = 0, pvRy = 0;
export function platformVisual(dt) {
  let rx = tilt.x, rz = tilt.z, ry = tilt.y;
  if (FLOOR.fit && P.floorOn >= 0.5) {
    _pvPts.length = 0;
    const collapsing = corners.some(c => c.down > 0);
    if (PV_SUPPORT.pts) _pvPts.push(...PV_SUPPORT.pts);
    else for (const b of bearers) {
      const [c, cw] = bearerCorner(b), down = c && c.down > 0 && cw > 0.25;
      _pvPts.push(b.x, b.z, down ? FLOOR.Dcol : FLOOR.D, collapsing ? 1.2 : FLOOR.U);
    }
    const kb = BEAR_K(), tipB = -UNDER() - FLOOR.y - 0.06;   // 斜面底面的角：最多壓到地板
    for (const [cu, cv] of _pvC) { const [x, z] = fromUV(cu * P.platW * kb, cv * P.platD * kb); _pvPts.push(x, z, tipB, 99); }
    { const tipT = -P.thick - FLOOR.y - 0.06; for (const [cu, cv] of _pvC) { const [x, z] = fromUV(cu * P.platW, cv * P.platD); _pvPts.push(x, z, tipT, 99); } }   // 平台外緣：不能插進地板
    const sx = Math.sin(rx), cx = Math.cos(rx), sz = Math.sin(rz), ry0 = ry * 0.3;
    const range = f => {
      let lo = -1e9, hi = 1e9;
      for (let i = 0; i < _pvPts.length; i += 4) {
        const h = f * (_pvPts[i] * sz * cx - _pvPts[i + 1] * sx);
        lo = Math.max(lo, -_pvPts[i + 2] - h); hi = Math.min(hi, _pvPts[i + 3] - h);
      }
      return [lo, hi];
    };
    let f = 1, [lo, hi] = range(1);
    if (lo > hi) { let a = 0, bb = 1; for (let k = 0; k < 14; k++) { const m = (a + bb) / 2, [l, h] = range(m); if (l <= h) a = m; else bb = m; } f = a; [lo, hi] = range(f); }
    rx *= f; rz *= f; ry = Math.min(hi, Math.max(lo, ry0));
    const k = 1 - Math.exp(-dt * 14);
    pvRx += (rx - pvRx) * k; pvRz += (rz - pvRz) * k; pvRy += (ry - pvRy) * k;
    rx = pvRx; rz = pvRz; ry = pvRy;
  }
  // 2026-12-07 使用者：畫面上的傾斜加大 25%，但滑動（摩擦力）不變 → 只放大畫面（放在扛擂台的人撐得住的範圍之後），遊戲手感照原本的 tilt 算
  // 開場兩人落地：平台被砸得上下彈、前後搖幾下再停（2026-12-07 使用者：角色跳下來到平台後平台要晃動）
  //   只改畫面，不改遊戲裡的傾斜和滑動。兩人左右對稱落地，原本的落地下壓會互相抵消，所以另外加一段會回彈的晃動
  if (S.platWob > 0) {
    S.platWobT = (S.platWobT || 0) + dt;
    const t = S.platWobT, e = Math.exp(-t * PLAT_WOB.decay), a = S.platWobAng || 0;
    if (e < 0.01) S.platWob = 0;
    else {
      const rock = PLAT_WOB.rock * e * Math.sin(t * Math.PI * 2 * PLAT_WOB.freq);
      rx += Math.cos(a) * rock; rz += Math.sin(a) * rock;
      ry -= PLAT_WOB.drop * e * Math.cos(t * Math.PI * 2 * PLAT_WOB.freq * 1.15);   // 一開始往下沉，再彈上來
    }
  }
  const tl = P.tiltLook ?? 1;
  platform.rotation.set(rx * tl, 0, rz * tl);
  platform.position.y = ry;
}
floorApply();
loadTatami();
