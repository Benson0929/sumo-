// 2026-12-10 使用者：12 連擊最後一擊的演出 = 對照圖「B 精緻版」
//   打中那一刻：畫面停住約 0.45 秒 → 鏡頭切到兩人側面特寫、背景全黑（只留兩個角色）、打擊點一顆暖白光把兩人邊緣照亮
//   疊一層 2D：上下電影黑邊、從拳頭射出的錐形紅線（靠中心白熱、往外變細變紅）、多層光暈＋十字閃光、火花、細震波環、暗角、顆粒
//   結束後一切還原，接原本的擊飛
//   網址：?fin=2 加強版（B2）、?fin=off 關掉
// 2026-12-11 使用者：改成著色器版（對照圖 dev/finisher_shader_compare.jpg）：紅線、青色碎片、打擊光、震波、火花都在 GPU 上算，
//   邊緣用雜訊溶解、會動（射出去 → 收掉）。另開一張 WebGL 畫布用「濾色（screen）」疊在遊戲上；2D 畫布只留閃白、暗角、黑邊
// 2026-12-10 使用者：這一擊「確定」會把對手打出場（game/combat.js 的 certainKO 預測）→ 更強烈的版本＋畫面震動（任何招式都會觸發）
import * as THREE from 'three';
import { S } from '../game/state.js';
import { borrowFlash } from './particles.js';
import { CLASH_NEED, FIN_WIND } from '../game/params.js';

const Q = new URLSearchParams(location.search).get('fin');
const ON = Q !== 'off', K0 = (Q === '2' ? 1.45 : 1.0) * 0.25;   // 2026-12-11 使用者：一般的最後一擊再減一半；確定出局＝一般的四倍   // 2026-12-10 使用者：12 連擊一般的最後一擊減弱一半（強的留給確定出局）
const KOJIT_CAM = new URLSearchParams(location.search).get('kojit') === 'cam';
const KOJIT_AMP = +(new URLSearchParams(location.search).get('kojita')) || 0.07;   // 被打的人抖動的幅度（公尺）
const EXTRA = 0.5;   // 2026-12-11 使用者：0.8 → 再減 0.3 秒；打中後多停留的秒數（特效在這段裡慢動作、不消失）
let K = K0, DUR = 0.62, HOLD = 0.45;      // 強度、整段長度、停格長度（秒，實際時間）；確定 KO 時加大
let scene, camera, platform, glCanvas, cv, g, F = null, fov0 = 30;
// 2026-12-11 使用者：第十二下跟前十一下的銜接要順 → 前面逐漸蓄勢（pre）、打中時從打擊點爆開（不再整個畫面閃白）、結束後鏡頭和場景慢慢回來（X）
let pre = 0, pulse = 0, lastHits = 0, X = null, lastPair = null;
const _q = new THREE.Quaternion(), _p2 = new THREE.Vector3();
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export function bindFinisher(o) {
  ({ scene, camera, platform } = o); glCanvas = o.renderer && o.renderer.domElement;
  cv = document.createElement('canvas'); cv.id = 'finFx';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:30;display:none';
  document.body.appendChild(cv); g = cv.getContext('2d');
  try { initGL(); } catch (e) { gl = null; }   // WebGL 開不起來就只剩 2D 的閃白、黑邊
}

// 從 game/combat.js 呼叫：a 出拳的人、v 被打的人；o.ko = 這一擊確定出局（更強烈＋震動）
export function startFinisher(a, v, o = {}) {
  if (!ON || !cv || F) return;
  const KO = !!o.ko; K = KO ? 1.6 : K0; DUR = (KO ? 0.9 : 0.62) + EXTRA; HOLD = (KO ? 0.68 : 0.45) + EXTRA;   // 2026-12-11 使用者：打到的這下多停留 0.8 秒
  const s = a.size || 1;
  // 打擊點（平台座標 → 世界座標）：兩人中間、肩膀高
  const hit = platform.localToWorld(new THREE.Vector3((a.x * 0.42 + v.x * 0.58), a.y + 1.45 * s, (a.z * 0.42 + v.z * 0.58)));
  const pa = platform.localToWorld(new THREE.Vector3(a.x, a.y, a.z)), pv = platform.localToWorld(new THREE.Vector3(v.x, v.y, v.z));
  const mid = pa.clone().add(pv).multiplyScalar(0.5); mid.y = hit.y - 0.45 * s;
  // 側面特寫：垂直兩人連線、選靠近目前鏡頭那一邊，略低往上看
  const ab = pv.clone().sub(pa); ab.y = 0; ab.normalize();
  const side = new THREE.Vector3(-ab.z, 0, ab.x); if (side.dot(_v.copy(camera.position).sub(mid)) < 0) side.negate();
  const pos = mid.clone().addScaledVector(side, 3.6 * s).addScaledVector(ab, -0.5 * s); pos.y = mid.y - 0.25 * s;
  // 背景全黑：除了兩個角色，其他看得到的東西先藏起來（結束時還原）
  const keep = new Set(); for (const f of [a, v]) f.mesh.traverse(o => keep.add(o));
  const hid = []; hideRest(keep, hid);
  const bg = scene.background; scene.background = new THREE.Color(0x000000);
  // 打擊點的暖白光：照亮兩人面向拳頭那一側（＝輪廓光）
  const hl = platform.worldToLocal(hit.clone()); borrowFlash(hl.x, hl.y, hl.z, 26 * K);   // 借用打擊閃光燈（不新增燈 → 不重新編譯）
  fov0 = camera.fov;
  const seed = Math.random() * 100;   // 每一擊的紅線分布、青色碎片的形狀都不同
  F = { t: 0, hit, pos, mid, hid, keep, bg, hl, seed, a, v, ko: KO, pre0: pre, from: camera.position.clone(), q0: camera.quaternion.clone() };
  S.hitStop = Math.max(S.hitStop, HOLD);
  cv.style.display = 'block'; size(); if (gl) gl.dom.style.display = 'block';
  for (const id of ['tags', 'combo']) { const el = document.getElementById(id); if (el) el.style.visibility = 'hidden'; }   // 頭上的 1P / CPU 標籤、連擊標誌先藏
  if (glCanvas) glCanvas.style.filter = 'saturate(0.6) contrast(1.1)';   // 角色去飽和一點，讓紅色成為唯一的顏色
  renderer2D();
}
function hideRest(keep, hid) { scene.traverse(o => { if ((o.isMesh || o.isSprite || o.isPoints || o.isLine) && o.visible && !keep.has(o)) { o.visible = false; hid.push(o); } }); }
function size() { const pr = Math.min(2, devicePixelRatio || 1); const w = Math.round(innerWidth * pr), h = Math.round(innerHeight * pr); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } }
function end() {
  for (const o of F.hid) o.visible = true;
  scene.background = F.bg;   // 霧不動（camera.js 每格都會改霧的距離）
  borrowFlash();             // 打擊閃光燈還回去（亮度歸 0）
  if (F.ko) S.shake = Math.max(S.shake, 0.7);   // 確定 KO：回到原本鏡頭時繼續晃，接著被打飛
  X = { t: 0, dur: 0.7, pos: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov, a: F.a, v: F.v };   // 鏡頭從特寫慢慢回到原本的鏡頭
  camera.fov = fov0; camera.updateProjectionMatrix();
  for (const id of ['tags', 'combo']) { const el = document.getElementById(id); if (el) el.style.visibility = ''; }
  if (gl) gl.dom.style.display = 'none'; if (glCanvas) glCanvas.style.filter = ''; pre = 1; F = null;   // 2D 畫布留著：結束後的暗場慢慢打開
}

// 每格在原本的鏡頭算完之後呼叫（實際時間）
export function stepFinisher(dt) {
  if (!F) { stepAmbient(dt); return; }
  F.t += dt; if (window.__finFreeze != null) F.t = window.__finFreeze;   // 截圖用：把時間定住
  if (F.t >= DUR) { end(); stepAmbient(0); return; }   // 同一格就開始混回去，鏡頭不會跳一格
  hideRest(F.keep, F.hid);   // 演出中新冒出來的水氣、水珠也藏
  // 鏡頭：前 0.08 秒從原本位置猛推過去，之後停在特寫、極輕微推進
  const k = Math.min(1, F.t / 0.16), e = k * k * (3 - 2 * k);   // 從對決時的鏡頭平順地推到側面特寫（原本 0.08 秒硬切）
  _w.copy(F.pos).lerp(F.mid, Math.min(0.12, F.t * 0.18));
  camera.position.copy(F.from).lerp(_w, e); camera.up.set(0, 1, 0); camera.lookAt(F.mid.x, F.mid.y + 0.25, F.mid.z); _q.copy(camera.quaternion); camera.quaternion.copy(F.q0).slerp(_q, e);
  camera.fov = fov0 + (38 - fov0) * e;
  // 2026-12-14 使用者（參考影片）：確定出局 → 定格時畫面不動，只有被打的人在原地左右抖（順著被打的方向來回，每格換邊、越抖越小），定格結束才飛出去
  //   網址 ?kojit=cam 換回原本的整個畫面晃
  if (F.ko && !KOJIT_CAM && F.t < HOLD) {
    const v = F.v, l = Math.hypot(v.hitX || 0, v.hitZ || 0) || 1, u = F.t / HOLD;
    const a = KOJIT_AMP * (v.size || 1) * Math.pow(1 - u, 0.7) * (Math.floor(F.t * 30) % 2 ? 1 : -1);
    v.mesh.position.x += (v.hitX || 0) / l * a; v.mesh.position.z += (v.hitZ || 0) / l * a;
    v.mesh.position.y += Math.abs(a) * 0.25 * (Math.random() * 2 - 1);
  }
  if (F.ko && (KOJIT_CAM || F.t >= HOLD)) {   // 確定 KO：畫面震動（前段最猛、慢慢收），位置＋一點滾轉（2026-12-14 起只在定格結束後）
    const amp = F.t < 0.035 ? 0 : 0.16 * Math.pow(Math.max(0, 1 - F.t / DUR), 1.5), r = () => (Math.random() * 2 - 1) * amp;
    camera.position.x += r(); camera.position.y += r(); camera.position.z += r(); camera.rotateZ(r() * 0.25); camera.fov += amp * 8 * Math.random();
  }
  camera.updateProjectionMatrix();
  borrowFlash(F.hl.x, F.hl.y, F.hl.z, 26 * K * (F.t < 0.05 ? 1.6 : 1) * (F.t > HOLD ? Math.max(0, 1 - (F.t - HOLD) / (DUR - HOLD)) : 1));
  renderer2D();
}

function renderer2D() {
  size(); const W = cv.width, H = cv.height, sc = H / 1152;
  camera.updateMatrixWorld();   // 鏡頭剛被移過，矩陣要先更新，不然投影會用到上一格的鏡頭
  _v.copy(F.hit).project(camera); const HX = (_v.x * 0.5 + 0.5) * W, HY = (-_v.y * 0.5 + 0.5) * H;
  const t = F.t, grow = 0.85 + 0.2 * Math.min(1, t / HOLD), fade = t > HOLD ? Math.max(0, 1 - (t - HOLD) / (DUR - HOLD)) : 1;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.globalAlpha = 1;
  // 打中的第一格：整個畫面閃白
  if (t < 0.12) { g.fillStyle = `rgba(255,250,245,${(F.ko ? 0.85 : 0.6) * (1 - t / 0.12)})`; g.fillRect(0, 0, W, H); }   // 打中一瞬間的閃白（短、很快淡掉）
  if (F.ko && t < 0.14) { const rg = g.createRadialGradient(HX, HY, 0, HX, HY, H * (0.3 + 3 * t)); const al = 0.5 * (1 - t / 0.14); rg.addColorStop(0, `rgba(220,30,16,${al})`); rg.addColorStop(1, 'rgba(120,10,6,0)'); g.fillStyle = rg; g.fillRect(0, 0, W, H); }   // 確定 KO：從打擊點擴散的一圈紅（原本整個畫面閃一格紅）
  drawGL(HX / W, 1 - HY / H, W / H);
  // 暗角＋上下電影黑邊
  const vg = g.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.92); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  const bar = H * 0.08 * Math.max(F.pre0, Math.min(1, t / 0.06));   // 前面蓄勢時黑邊已經滑進來，這裡接著；結束後由 stepAmbient 慢慢收 g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, W, bar); g.fillRect(0, H - bar, W, bar);
}
// ── 著色器圖層（另一個 WebGL 畫布；跟遊戲的 renderer 分開，所以不會讓遊戲重新編譯材質）──
//   解析度用 CSS 像素（Retina 上等於一半）：都是柔和的光，看不出差別，Intel 顯示卡也跑得動
let gl = null;
function initGL() {
  const dom = document.createElement('canvas'); dom.id = 'finGL';
  dom.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:29;display:none;mix-blend-mode:screen';
  document.body.appendChild(dom);
  const r = new THREE.WebGLRenderer({ canvas: dom, alpha: false, antialias: false, powerPreference: 'high-performance' });
  r.setPixelRatio(1); r.setClearColor(0x000000, 1); r.outputColorSpace = THREE.LinearSRGBColorSpace;
  const mat = new THREE.ShaderMaterial({
    uniforms: { hit: { value: new THREE.Vector2(0.5, 0.5) }, asp: { value: 1.33 }, p: { value: 0 }, fs: { value: 0.7 }, K: { value: 1 }, seed: { value: 1 }, tt: { value: 0 }, amp: { value: 1 }, pre: { value: 0 }, pulse: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: FRAG, depthTest: false, depthWrite: false });
  const sc = new THREE.Scene(); sc.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  gl = { r, mat, sc, cam: new THREE.Camera(), dom };
  r.setSize(64, 48, false); r.render(sc, gl.cam);   // 先編譯好著色器（不然第一次最後一擊會頓一下）
}
function drawGL(hx, hy, asp) {
  if (!gl) return;
  const w = innerWidth, h = innerHeight; if (gl.dom.width !== w || gl.dom.height !== h) gl.r.setSize(w, h, false);
  const u = gl.mat.uniforms; u.hit.value.set(hx, hy); u.asp.value = asp; const H0 = HOLD - EXTRA, tq = F.t < H0 * 0.6 ? F.t : F.t < H0 * 0.6 + EXTRA ? H0 * 0.6 + (F.t - H0 * 0.6) * 0.12 : F.t - EXTRA * 0.88;   // 特效爆開後進入 0.8 秒慢動作停留，再照原本速度收掉
  u.p.value = tq / (DUR - EXTRA); u.fs.value = H0 / (DUR - EXTRA);
  u.K.value = F.ko ? 1.0 : 0.5; u.seed.value = F.seed; u.tt.value = F.t; u.amp.value = F.ko ? 1.0 : 0.25; u.pre.value = 0;   // 整體亮度：一般 0.25、確定出局 1.0（四倍）；關掉蓄勢模式
  gl.r.render(gl.sc, gl.cam);
}
const FRAG = `
precision highp float; varying vec2 vUv; uniform vec2 hit; uniform float asp, p, fs, K, seed, tt, pre, pulse, amp;
float h1(float x){ return fract(sin(x*127.1+seed)*43758.5453); }
float h2(vec2 x){ return fract(sin(dot(x,vec2(127.1,311.7))+seed)*43758.5453); }
float n2(vec2 x){ vec2 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 x){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n2(x); x=x*2.03+vec2(1.7,9.2); a*=.5; } return s; }
float fbm3(vec2 x){ float s=0.,a=.5; for(int i=0;i<3;i++){ s+=a*n2(x); x=x*2.03+vec2(1.7,9.2); a*=.5; } return s/.875; }
float an(float a, float f, float r){ vec2 c=vec2(cos(a),sin(a))*f; return fbm3(c+vec2(r,0.)); }   // 繞一圈接得起來的角度雜訊
void main(){
  vec2 uv=vUv, d=(uv-hit)*vec2(asp,1.); float rr=length(d), a=atan(d.y,d.x);
  if (pre > 0.) {   // 蓄勢：接觸點一團暗紅光，每打一拳亮一下
    vec3 c=vec3(.9,.12,.06)*exp(-rr*7.)*(.22*pre+.45*pulse)+vec3(1.,.86,.8)*exp(-rr*rr*1500.)*(.5*pulse+.35*pre*pre)+vec3(.5,.05,.03)*exp(-rr*2.5)*.18*pre;
    gl_FragColor=vec4(1.-exp(-c*1.6),1.); return; }
  float th0=1.18+(h1(1.)-.5)*.3; float vv=abs(dot(d,vec2(-sin(th0),cos(th0))));
  if (rr > 1.35*(.85+.4*K) && vv > .25) { gl_FragColor=vec4(0.,0.,0.,1.); return; }   // 打擊點很遠、又不在青色碎片上：不用算
  float eo=1.-pow(1.-clamp(p*2.2,0.,1.),3.);            // 爆開：前段快、後段慢
  float fade=1.-smoothstep(fs,1.,p);
  // 紅色放射線：角度上的細紋、每道長度不同、往外推進、外圍先溶解
  float fine=an(a,38.,seed)*.6+an(a,90.,seed+3.)*.4;
  float streak=pow(smoothstep(.42,.9,fine),1.8);
  float len=(.25+.95*pow(an(a,6.,seed+7.),1.5))*eo*(.85+.4*K);
  float body=smoothstep(len,len*.55,rr)*smoothstep(.0,.04,rr);
  float diss=smoothstep(.25,.65,fbm(vec2(a*6.,rr*9.-p*4.))+(1.-rr/max(len,1e-3))*.6);
  float rays=streak*body*diss, hot=exp(-rr*9.);
  vec3 rayCol=mix(vec3(.85,.07,.04),vec3(1.,.82,.74),hot);
  float wide=pow(smoothstep(.35,.9,an(a,9.,seed+11.)),1.5)*smoothstep(len*1.1,0.,rr)*.55;
  // 青色碎片：斜軸、邊緣撕裂、內部有裂縫、中線最亮；像裂縫一樣快速裂開
  float th=1.18+(h1(1.)-.5)*.3; vec2 ax=vec2(cos(th),sin(th)), nm=vec2(-ax.y,ax.x);
  float u=dot(d,ax), v=dot(d,nm);
  float L=(u>0.?.62:.5)*(1.-pow(1.-clamp(p*3.,0.,1.),2.))*(.8+.25*K);
  float env=pow(max(0.,1.-abs(u)/max(L,1e-3)),.7);
  float wv=(.022+.03*fbm(vec2(u*9.,seed))+.1*pow(fbm(vec2(u*5.,seed+4.)),3.))*env*(.7+.35*K);
  float edge=fbm(vec2(u*40.,v*12.+seed))*.018, side=v>0.?1.:.75;
  float shard=1.-smoothstep(wv*side-.004,wv*side+.004+edge*.3,abs(v)-edge*env);
  shard*=smoothstep(.3,.55,fbm(vec2(u*14.,v*30.)-p*2.)+env*.5);
  float core=exp(-abs(v)/(wv*.35+1e-4))*env;
  vec3 cyan=mix(vec3(.25,.85,.92),vec3(.85,1.,1.),core*.9);
  // 打擊光：白熱核心＋光暈＋十字星芒
  float flare=exp(-rr*rr*900.)*1.6+exp(-rr*14.)*.55+exp(-rr*4.)*.18;
  float star=(exp(-abs(d.y)*260.)*exp(-abs(d.x)*5.)+exp(-abs(d.x)*260.)*exp(-abs(d.y)*7.))*.7;
  vec2 rd=mat2(.94,.34,-.34,.94)*d; star+=(exp(-abs(rd.y)*400.)*exp(-abs(rd.x)*9.)+exp(-abs(rd.x)*400.)*exp(-abs(rd.y)*11.))*.35;
  // 震波環（細、會抖、有斷續）
  float R0=.08+.32*eo, ring=exp(-pow((rr-R0-(fbm(vec2(a*5.,p*3.))-.5)*.02)/.0022,2.))*(.35+.65*smoothstep(.3,.7,an(a,4.,seed+2.)))*(1.-smoothstep(.3,.9,p));
  // 火花：極座標格子裡的小亮點，往外飛
  vec2 pg=vec2(a*30./6.2832,(rr-eo*.15)*28.); vec2 cell=floor(pg); float sp=h2(cell*1.3+7.);
  vec2 fp=fract(pg)-.5; float spark=step(.93,sp)*exp(-dot(fp*vec2(3.,.7),fp*vec2(3.,.7))*30.)*smoothstep(.65,.1,rr);
  vec3 add=rayCol*rays*2.6*K + vec3(.9,.07,.04)*wide*K + vec3(1.,.92,.88)*flare*K + vec3(1.,.95,.9)*star*K
          + vec3(1.,.9,.88)*ring*.4 + mix(vec3(1.,.4,.3),vec3(1.),h2(cell))*spark*1.2 + vec3(.7,.05,.03)*exp(-rr*3.5)*.7*K;
  float boom=exp(-tt*22.);   // 打中的瞬間：白光從打擊點爆開再收進去（取代整個畫面閃白）
  add+=vec3(1.,.95,.9)*(exp(-rr*2.2)*1.1+exp(-rr*rr*250.)*2.5)*boom;
  add=add*amp*2.+cyan*shard*1.6*(.75+.25*amp);   // 青色碎片不跟著減弱（2026-12-11 使用者：還是要有青色）
  vec3 col=1.-exp(-add*fade*1.6);                      // 柔和的高光壓縮（亮的地方暈開，不會硬切）
  gl_FragColor=vec4(col,1.);
}`;
// 沒在演出的時候：對決中逐漸蓄勢、演出結束後慢慢回來
function stepAmbient(dt) {
  const game = window.__sumo && window.__sumo.game, k = game && game.clash;
  let target = 0, pair = null;
  if (k && k.a && k.v) {
    pair = [k.a, k.v];
    const b = Math.min(1, Math.max(0, k.hits / (CLASH_NEED - 1))), fp = k.fin ? Math.min(1, k.fin.t / FIN_WIND) : 0;
    target = Math.min(1, 0.7 * Math.pow(b, 1.3) + 0.3 * fp);
    if (k.hits > lastHits) pulse = 1; lastHits = k.hits;
  } else lastHits = 0;
  pulse = Math.max(0, pulse - dt * 6);
  let veil = 0;
  if (X) {   // 鏡頭從特寫混回原本的鏡頭（原本的鏡頭這一格已經算好了）
    X.t += dt; const u = Math.min(1, X.t / X.dur), e = u * u * (3 - 2 * u);
    _p2.copy(camera.position); camera.position.copy(X.pos).lerp(_p2, e);
    _q.copy(camera.quaternion); camera.quaternion.copy(X.q).slerp(_q, e);
    camera.fov = X.fov + (camera.fov - X.fov) * e; camera.updateProjectionMatrix();
    veil = 1 - e; pair = pair || [X.a, X.v];
    if (u >= 1) X = null;
  }
  pre += (target - pre) * Math.min(1, dt * (target > pre ? 5 : 3));
  const lv = Math.max(pre, veil);
  if (pair) lastPair = pair;
  if (lv < 0.004 || !lastPair || !cv) { if (cv && cv.style.display !== 'none') { cv.style.display = 'none'; if (gl) gl.dom.style.display = 'none'; } return; }
  cv.style.display = 'block'; size();
  const [a, v] = lastPair, s = a.size || 1, W = cv.width, H = cv.height;
  _w.set(a.x * 0.42 + v.x * 0.58, a.y + 1.45 * s, a.z * 0.42 + v.z * 0.58); platform.localToWorld(_w);
  camera.updateMatrixWorld(); _v.copy(_w).project(camera); const cx = (_v.x * 0.5 + 0.5) * W, cy = (-_v.y * 0.5 + 0.5) * H;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  // 周圍慢慢暗下去，只剩兩個人（越接近第十二下，亮的範圍越小）
  const r0 = H * (0.85 - 0.3 * lv), vg = g.createRadialGradient(cx, cy, r0 * 0.7, cx, cy, r0 + H * 0.45);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(0,0,0,${0.55 * lv})`); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  g.fillStyle = `rgba(0,0,0,${0.08 * lv})`; g.fillRect(0, 0, W, H);   // 整體也壓暗一點
  const bar = H * 0.08 * lv; g.fillStyle = '#000'; g.fillRect(0, 0, W, bar); g.fillRect(0, H - bar, W, bar);   // 黑邊慢慢滑進來／收回去
  if (gl && pre > 0.01 && k) {   // 接觸點的暗紅光（只有蓄勢時）
    gl.dom.style.display = 'block'; const w = innerWidth, h = innerHeight; if (gl.dom.width !== w || gl.dom.height !== h) gl.r.setSize(w, h, false);
    const U = gl.mat.uniforms; U.hit.value.set(cx / W, 1 - cy / H); U.asp.value = W / H; U.pre.value = Math.max(0.001, pre); U.pulse.value = pulse; U.seed.value = 1;
    gl.r.render(gl.sc, gl.cam);
  } else if (gl) gl.dom.style.display = 'none';
}
export const finisherActive = () => !!F;
export const finisherState = () => F;
