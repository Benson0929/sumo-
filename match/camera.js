// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 鏡頭：自動把雙方框在畫面裡、電影感運鏡、事件鏡頭（KO、勝負時切側面遠景）
import * as THREE from 'three';
import { V } from './view.js';
import { CLASH_TIME, INTRO, P, VIEW_Q, CHAR_SCALE as CS } from '../game/params.js';   // CS：角色放大倍率（2026-12-11）
import { S } from '../game/state.js';
import { KOFX } from '../fx/koDissolve.js';
import { QUAKE, quake, someoneHanging, vigEl } from '../game/combat.js';
// 從 sumo.html 傳進來的東西（bindCamera(...) 一次設定）
let CAM_AZIM, camera, diag, edgeDist, fighters, game, platScreenW, platform, rhombus, scene, toU;
export function bindCamera(o) { ({ CAM_AZIM, camera, diag, edgeDist, fighters, game, platScreenW, platform, rhombus, scene, toU } = o); }

// =====================================================================
// 鏡頭：自動把雙方都框在畫面裡
// =====================================================================
const camMid = new THREE.Vector3(0, 0, 0), camPos = new THREE.Vector3();
let camZoom = 1, camAir = 0, introSnap = false;
const camLock = { f: null, side: 0, rel: 0 };
let camFlat = 0;                       // 0 = 平常的俯視斜角，1 = 擊飛時的平視側面
const CAM_FLAT_ELEV = 4 * Math.PI / 180;
const INTRO_CLOSE_Y = 5; // 開場特寫：兩人都還在擂台上方這個高度以上才特寫，低於就拉回一般鏡頭
const INTRO_SPIN = 60;         // 開場下落時鏡頭慢慢繞兩人轉幾度（等速；2026-12-07 使用者：稍微緩慢的旋轉）
const INTRO_CLOSE_DIST = 1.8;   // 開場環繞鏡頭的遠近倍數（2026-12-07 使用者：鏡頭再遠一點 → 1 → 1.35；再遠一點 → 1.8）
const CAM_FLY_DIST = 2.5;              // 被打飛到離平台邊緣多遠，鏡頭才轉成側面視角（2026-12-07 使用者：4 → 2.5，水平擊飛縮短後 4 公尺幾乎碰不到）
export const camFocus = { f: null, t: 0 };
const _v = new THREE.Vector3();
// ---- 電影感運鏡 ----
// 緩動：用「臨界阻尼彈簧」追目標（起步柔、收尾穩，不會拖泥帶水）；st = 大約多久追上
const camVel = { zoom: 0, yaw: 0, flat: 0, drama: 0, x: 0, y: 0, z: 0 };
function smoothDamp(cur, tgt, key, st, dt) {
  const om = 2 / Math.max(0.0001, st), x = om * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const ch = cur - tgt, tmp = (camVel[key] + om * ch) * dt;
  camVel[key] = (camVel[key] - om * tmp) * e;
  return tgt + (ch + tmp) * e;
}
let camDrama = 0;                      // 0 = 平常；1 = 大特寫（鏡頭壓低、靠近、廣角 → 透視變強）
let camOrbit = null;                   // 分出勝負後繞著贏家轉的角度
// 命中衝擊：鏡頭順著打擊方向被推一下再彈回（kick）、瞬間推近（punch）、微微歪斜（roll）
const camHit = { x: 0, z: 0, vx: 0, vz: 0, punch: 0, roll: 0, rollV: 0 };
export function camImpact(dirx, dirz, kb) {
  const s = Math.min(16, kb * 0.75);
  camHit.vx += dirx * s; camHit.vz += dirz * s;
  camHit.punch = Math.min(0.16, camHit.punch + kb * 0.006);
  camHit.rollV += (Math.random() < 0.5 ? -1 : 1) * Math.min(1.3, kb * 0.05);
}
const _camN = new THREE.Vector3(), _camD = new THREE.Vector3();
const CAM_MIN_OVER = Math.sin(3.5 * Math.PI / 180);   // 視線至少要比平台表面高這個角度（平台水平時的側面視角是 4 度，不受影響）
export function updateCamera(dt) {
  const pts = fighters.filter(f => !f.out && f.dead <= 0)
    .map(f => platform.localToWorld(_v.set(f.x, Math.max(f.y, -4) + 0.9 * CS, f.z).clone()));
  const mid = new THREE.Vector3();
  let spreadW = 0;
  if (pts.length) {
    for (const p of pts) mid.add(p);
    mid.multiplyScalar(1 / pts.length);
    if (pts.length > 1) spreadW = pts[0].distanceTo(pts[1]);
  }
  // 有人被擊飛到平台外：鏡頭繞著平台旋轉，讓飛出去的人和對手在畫面上左右對齊
  //   從左半邊的兩個邊飛出去 → 飛出去的人在左、對手在右；從右半邊 → 相反。回到平台（或出局）後轉回原本的角度
  //   只在「被打飛」而且飛出邊緣 CAM_FLY_DIST 以上才觸發；自己跳出去、在邊緣被輕輕推出去都不轉
  const fly = fighters.filter(f => !f.out && f.dead <= 0 && !f.ledge && !f.ground && f.launched && edgeDist(f.x, f.z) < -CAM_FLY_DIST);
  if (fly.length) {
    const far = fly.reduce((a, b) => (edgeDist(a.x, a.z) < edgeDist(b.x, b.z) ? a : b));
    if (camLock.f !== far) { camLock.f = far; camLock.side = toU(far.x, far.z) < 0 ? -1 : 1; }
    camLock.rel = 0;
  } else if (camLock.f && !(camLock.f.ledge && camLock.f.dead <= 0 && !camLock.f.out)) {   // 掛邊時維持；站回平台後停一拍再轉回去
    camLock.rel += dt;
    if (camLock.rel > 0.45 || camLock.f.dead > 0 || camLock.f.out) camLock.f = null;
  }
  // 開場特寫（兩人都還在高處落下）：鏡頭轉到兩人左右並排、降到接近平視
  const introClose = game.state === 'intro' && fighters.every(f => !f.ground && f.y > INTRO_CLOSE_Y);
  let yawT = 0;
  if (introClose) {
    const a = fighters[0], b = fighters[1], dx = b.x - a.x, dz = b.z - a.z;
    if (Math.hypot(dx, dz) > 1) yawT = Math.atan2(-dz, dx) - CAM_AZIM;
    // 2026-12-07：試過 360 度環繞（太快）→ 不要旋轉 → 使用者：改成稍微緩慢的旋轉
    //   跟著下落的進度等速轉 INTRO_SPIN 度，轉完剛好停在兩人並排的角度（再拉回一般鏡頭）
    const yAvg = (a.y + b.y) / 2, prog = Math.min(1, Math.max(0, (INTRO.height - yAvg) / (INTRO.height - INTRO_CLOSE_Y)));
    yawT -= INTRO_SPIN * Math.PI / 180 * (1 - Math.sqrt(prog));   // 開方：自由落體的下落距離跟時間平方成正比，這樣轉速在時間上才是等速
    V.camYaw = Math.atan2(Math.sin(yawT), Math.cos(yawT));   // 直接設定（開場一開始就到位）
  }
  if (camLock.f && game.state === 'play') {
    const a = camLock.f, b = a.opp, dx = (b.x - a.x) * -camLock.side, dz = (b.z - a.z) * -camLock.side;
    if (Math.hypot(dx, dz) > 1) yawT = Math.atan2(-dz, dx) - CAM_AZIM;
  }
  // 連打對決：貼近兩人，3 秒內繞一整圈
  if (game.clash) yawT = game.clash.yaw0 + Math.PI * 2 * Math.min(1, game.clash.t / CLASH_TIME);
  // 分出勝負：鏡頭慢慢繞著贏家轉
  const winner = game.state === 'over' ? game.winner : game.state === 'roundEnd' ? game.roundWinner : null;
  const showWin = winner && winner.dead <= 0 && !winner.out && game.t > 0.5;
  if (showWin) { camOrbit = (camOrbit ?? V.camYaw) + dt * 0.32; yawT = camOrbit; } else camOrbit = null;
  let dYaw = yawT - V.camYaw; dYaw = Math.atan2(Math.sin(dYaw), Math.cos(dYaw));
  V.camYaw = smoothDamp(V.camYaw, V.camYaw + dYaw, 'yaw', game.clash ? 0.12 : showWin ? 0.5 : camLock.f ? 0.3 : 0.55, dt);
  V.camYaw = Math.atan2(Math.sin(V.camYaw), Math.cos(V.camYaw));
  // 同時把鏡頭降到接近平視：從側面看，平台變成一條水平的台子，飛出去的人在一邊、對手在另一邊
  camFlat = smoothDamp(camFlat, (camLock.f && game.state === 'play') || introClose ? 1 : 0, 'flat', camLock.f ? 0.34 : 0.6, dt);
  if (introClose && !introSnap) camFlat = 1;
  // 有人在場外（或掛在邊緣）：鏡頭對準兩人中間並拉近；平常最近只拉到 camZoomMin，焦點偏向平台中心
  const off = fighters.some(f => !f.out && f.dead <= 0 && (f.ledge || (!f.ground && (rhombus(f.x, f.z) > 1 || f.y < -0.2))));
  const CAM_REF_W = 30.2;                  // 鏡頭遠近當初是照菱形平台（寬 26.2）調的：以它為基準
  let zoomT, rate = 3.5, dramaT = 0;
  if (off) {
    zoomT = Math.max(0.42, Math.min(1.7, (spreadW + 9) / CAM_REF_W)); mid.y -= 0.8; rate = 5;
    // 有人被打飛到平台外的空中：鏡頭拉很遠，同時看得到飛出去的人和整個平台
    if (fly.length) {
      // 取景範圍：從飛出去的人，到平台另一側（越過中心再 11 的距離）→ 人和整個平台都在畫面裡
      const a = camLock.f || fly[0], fl = Math.hypot(a.x, a.z) || 1;
      const fw = platform.localToWorld(_v.set(a.x, Math.max(a.y, -4) + 0.9 * CS, a.z).clone());
      const qw = platform.localToWorld(_v.set(-a.x / fl * 11, 0.9, -a.z / fl * 11).clone());
      zoomT = Math.max(0.95, Math.min(3.0, (fw.distanceTo(qw) + 7) / CAM_REF_W)); rate = 6;
      mid.copy(fw).add(qw).multiplyScalar(0.5);
    }
    // 有人掛在邊緣（慢動作）：鏡頭偏向掛著的人並再放大
    const hang = fighters.find(f => f.ledge && !f.ledge.climb && f.dead <= 0);
    if (hang && game.state === 'play') {
      const hp = platform.localToWorld(_v.set(hang.x, Math.max(hang.y, -4) + 0.9 * CS, hang.z).clone());
      mid.lerp(hp, 0.3); zoomT = Math.max(0.32, zoomT * 0.8);   // 幅度以「對手仍留在畫面內」為限
      dramaT = 0.35;
    }
  }
  else {
    // 鏡頭跟著兩人的距離縮放：貼身時拉到最近（camZoomMin），拉開就退遠
    zoomT = Math.max(P.camZoomMin, Math.min(1.7, (spreadW * 1.12 + 10.5) / CAM_REF_W));
    // 兩個人都在空中：鏡頭再往兩人放大一點，焦點完全對準兩人（平滑進出，短暫的小跳不會讓鏡頭抖）
    const alive = fighters.filter(f => !f.out && f.dead <= 0);
    const bothAir = alive.length > 1 && alive.every(f => !f.ground && f.y > 0.3);
    camAir += ((bothAir ? 1 : 0) - camAir) * (1 - Math.exp(-dt * (bothAir ? 6 : 3)));
    zoomT = Math.max(P.camZoomMin * 0.9, zoomT * (1 - 0.16 * camAir));
    // 拉近時焦點對準兩人中間（才不會把人切到畫面外）；退遠時偏向平台中心，看得到整個平台
    const near = Math.max(camAir, Math.min(1, (0.95 - zoomT) / 0.4));
    mid.multiplyScalar(0.55 + 0.4 * near).add(_v.set(0, -0.6 + 0.5 * near, 0));
    dramaT = 0.42 * near;                 // 貼身對打：鏡頭略低、略廣角
  }
  // 千鈞一髮：短暫把鏡頭偏向被打飛的人並再拉近一點
  camFocus.t -= dt;
  if (camFocus.t > 0 && camFocus.f && camFocus.f.dead <= 0) {
    const fp = platform.localToWorld(_v.set(camFocus.f.x, Math.max(camFocus.f.y, -4) + 0.9 * CS, camFocus.f.z).clone());
    mid.lerp(fp, 0.5); zoomT = Math.max(0.28, zoomT * 0.7); rate = 8;
    dramaT = 1;
  }
  // 蓄力重擊：慢慢推近蓄力的人，透視逐漸變強
  const charger = game.state === 'play' && fighters.find(f => f.move && f.move.id === 'strong' && f.move.phase === 'charge' && f.dead <= 0);
  if (charger && !camLock.f) {
    const ch = charger.move.charge, cp = platform.localToWorld(_v.set(charger.x, charger.y + 1.0 * CS, charger.z).clone());
    mid.lerp(cp, 0.25 * ch); zoomT *= 1 - 0.2 * ch; dramaT = Math.max(dramaT, 0.25 + 0.5 * ch);
  }
  if (S.slowT > 0 && game.state === 'play') dramaT = Math.max(dramaT, 0.8);
  // 分出勝負：大特寫贏家
  if (showWin) {
    mid.copy(platform.localToWorld(_v.set(winner.x, winner.y + 1.25 * CS, winner.z).clone()));
    zoomT = 0.25; dramaT = 0.9; rate = 2.2;
  }
  if (game.clash) {
    const k = game.clash;
    mid.copy(platform.localToWorld(_v.set((k.a.x + k.v.x) / 2, 1.05 + (k.a.y + k.v.y) / 2, (k.a.z + k.v.z) / 2).clone()));
    zoomT = 0.2 + Math.min(0.12, Math.hypot(k.a.x - k.v.x, k.a.z - k.v.z) * 0.03); dramaT = 0.85; rate = 9;
    if (k.fin) { zoomT = 0.15; dramaT = 1; mid.y += 0.25; }                   // 終結技：再推近一點的大特寫
  }
  // 開場：兩人從高處落下 → 鏡頭貼近、把兩人一起框住跟著往下掉；快落地時放開，交回一般鏡頭（拉遠看兩人砸在擂台上）
  //   2026-12-07 使用者選 A「兩人同框跟著掉」（另一個選項是輪流特寫）
  //   開場一開始就直接跳到特寫位置（不從一般鏡頭慢慢推近，落下只有一秒多，來不及）；透視不加廣角，人才夠大
  if (introClose) {
    mid.set(0, 0, 0); for (const p of pts) mid.add(p); mid.multiplyScalar(1 / pts.length);   // 焦點就是兩人正中間（不要一般鏡頭「偏向平台中心」的修正，跳得越高偏越多，人會跑到畫面上緣）
    zoomT = Math.max(0.22, (spreadW + 2) / CAM_REF_W) * INTRO_CLOSE_DIST; rate = 9; dramaT = 0;
    if (!introSnap) { introSnap = true; camMid.copy(mid); camZoom = zoomT; camDrama = 0; }
  }
  if (game.state !== 'intro') introSnap = false;
  if (camFlat > 0.5) dramaT = 0;         // 側面平視時不用廣角，平台才不會變形
  vigEl.style.opacity = game.state !== 'play' ? 0 : S.slowT > 0 || game.clash ? 1 : (someoneHanging() && P.ledgeSlow < 1 ? 0.6 : 0);
  // 防護：目標值如果不是正常數字（例如角色位置壞掉），先換成安全的值，鏡頭才不會跟著壞掉
  if (![mid.x, mid.y, mid.z].every(Number.isFinite)) { mid.set(0, 0.5, 0); diag.cam++; }
  if (!Number.isFinite(zoomT)) { zoomT = 1; diag.cam++; }
  if (!Number.isFinite(dramaT)) dramaT = 0;
  // 位置、遠近、透視各自緩動（位置跟得快、遠近慢半拍，轉場才有層次）
  const st = 1.25 / rate;
  camMid.set(smoothDamp(camMid.x, mid.x, 'x', st, dt), smoothDamp(camMid.y, mid.y, 'y', st, dt), smoothDamp(camMid.z, mid.z, 'z', st, dt));
  if (introClose) camMid.copy(mid);       // 開場環繞：焦點直接鎖在兩人中間（下落很快，緩動會讓人跑出畫面）
  camZoom = smoothDamp(camZoom, zoomT * (0.68 + 0.32 * (platScreenW() + 4) / CAM_REF_W), 'zoom', st * 1.35, dt);   // 平台越小鏡頭越近，畫面裡平台的大小維持一樣
  camDrama = smoothDamp(camDrama, dramaT, 'drama', dramaT > camDrama ? 0.22 : 0.5, dt);
  if (!Number.isFinite(S.shake)) { S.shake = 0; diag.cam++; }
  S.shake = Math.max(0, S.shake - dt * 2.5);
  // 防護：限制範圍；任何一個鏡頭數值壞掉就整組重設（不然會一直黑畫面）
  camZoom = Math.max(0.1, Math.min(3.6, camZoom)); camDrama = Math.max(0, Math.min(1, camDrama)); camFlat = Math.max(0, Math.min(1, camFlat));
  for (const k of ['x', 'z']) camHit[k] = Math.max(-3, Math.min(3, camHit[k]));
  camHit.roll = Math.max(-0.25, Math.min(0.25, camHit.roll)); camHit.punch = Math.max(0, Math.min(0.2, camHit.punch));
  if (![camMid.x, camMid.y, camMid.z, camZoom, V.camYaw, camFlat, camDrama, ...Object.values(camHit), ...Object.values(camVel)].every(Number.isFinite)) {
    camMid.copy(mid); camZoom = Math.max(0.1, Math.min(3.6, zoomT)); V.camYaw = 0; camFlat = 0; camDrama = 0;
    for (const k in camHit) camHit[k] = 0;
    for (const k in camVel) camVel[k] = 0;
    diag.cam++;
  }
  // 命中衝擊的彈簧
  for (let i = 0, n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n; i < n; i++) {   // 小步計算：畫面卡頓（一幀很長）時彈簧也不會爆掉
    camHit.vx += (-190 * camHit.x - 17 * camHit.vx) * h; camHit.vz += (-190 * camHit.z - 17 * camHit.vz) * h;
    camHit.x += camHit.vx * h; camHit.z += camHit.vz * h;
    camHit.rollV += (-130 * camHit.roll - 13 * camHit.rollV) * h; camHit.roll += camHit.rollV * h;
  }
  camHit.punch *= Math.exp(-dt * 7);
  // 平常的漂浮與呼吸：很慢、很小的位移和遠近變化，畫面不會死板
  const tt = performance.now() / 1000, calm = (1 - camFlat * 0.6) * (S.hitStop > 0 ? 0 : 1);
  const fx = Math.sin(tt * 0.47) * 0.22 * calm, fy = Math.sin(tt * 0.31 + 1.3) * 0.14 * calm, breathe = 1 + Math.sin(tt * 0.62) * 0.012 * calm;
  scene.fog.near = 42 * Math.max(1, camZoom); scene.fog.far = 105 * Math.max(1, camZoom);   // 鏡頭拉遠時霧也跟著退，畫面不會變黑
  // 透視：drama 越高 → 視角越廣、鏡頭越近（主體大小不變，但近大遠小更強烈）、角度越低
  const fov = Math.max(26, Math.min(58, 30 + 27 * camDrama));
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  const dolly = Math.tan(15 * Math.PI / 180) / Math.tan(fov * Math.PI / 360);
  const camR = Math.hypot(P.camDist, P.camY), elev0 = Math.atan2(P.camY, P.camDist);
  const elevN = Math.max(0.2, elev0 - 0.3 * camDrama);
  const elev = elevN + (CAM_FLAT_ELEV - elevN) * camFlat, az = CAM_AZIM + V.camYaw;
  const dist = camR * V.aspectK * camZoom * (1 - 0.12 * camFlat) * dolly * breathe * (1 - camHit.punch);   // 側面看時兩人排成一橫列，可以靠近一點
  // 鏡頭一定要在榻榻米這一面的上方：平台傾斜或角落塌陷時，如果鏡頭壓得比平台的斜度還低，就會從側面甚至底下看到平台的黑色底面。
  //   做法：算出平台表面朝上的方向，視線和平台表面的夾角太小（或鏡頭低於平台表面）就把鏡頭往上抬，直到看得到正面為止
  _camN.set(0, 1, 0).applyQuaternion(platform.quaternion);
  for (let e = elev, i = 0; i < 40; i++, e += 0.03) {
    _camD.set(Math.sin(az) * Math.cos(e), Math.sin(e), Math.cos(az) * Math.cos(e));
    camPos.copy(_camD).multiplyScalar(dist).add(camMid);
    const above = (camPos.x - platform.position.x) * _camN.x + (camPos.y - platform.position.y) * _camN.y + (camPos.z - platform.position.z) * _camN.z;
    if ((_camD.dot(_camN) >= CAM_MIN_OVER && above >= 1) || e > 1.35) break;
  }
  // 畫面的「右」方向（漂浮和衝擊用）
  const rx = Math.cos(az), rz = -Math.sin(az), fs = camZoom * dolly;
  // 擊飛的晃動：一開始最大，之後快速衰減；左右、上下用不同的頻率抖，看起來是震動而不是雜訊。鏡頭拉遠時幅度跟著放大，畫面上看到的晃動才一致
  let qx = 0, qy = 0, qr = 0;
  if (quake.a > 0) {
    quake.t += dt;
    const u = quake.t / quake.dur;
    if (u >= 1) quake.a = 0;
    else {
      const env = (1 - u) * (1 - u), amp = quake.a * env * Math.max(0.7, Math.min(3, dist / 26)), T = quake.t;
      qx = amp * (Math.sin(T * 61 + quake.ph[0]) * 0.65 + Math.sin(T * 97 + quake.ph[1]) * 0.35);
      qy = amp * (Math.sin(T * 73 + quake.ph[1]) * 0.65 + Math.sin(T * 113 + quake.ph[2]) * 0.35) * 0.8;
      qr = QUAKE.roll * quake.k * env * Math.sin(T * 47 + quake.ph[2]);
    }
  }
  camera.position.copy(camPos).add(_v.set(
    rx * fx * fs + camHit.x + (Math.random() - 0.5) * S.shake + rx * qx,
    fy * fs + (Math.random() - 0.5) * S.shake + qy,
    rz * fx * fs + camHit.z + (Math.random() - 0.5) * S.shake + rz * qx));
  camera.lookAt(camMid.x + camHit.x * 0.55, camMid.y + V.camLookY * camZoom * dolly * (1 - camFlat), camMid.z + camHit.z * 0.55);
  camera.rotateZ(camHit.roll + Math.sin(tt * 0.23) * 0.004 * calm + qr);
  cineCamera(dt);
}
// ---- 事件鏡頭：KO、整場勝負時（回合開始不切），直接切到側面低角度的遠景，讓「黑暗中被一群人撐起的發光擂台」整個入鏡 ----
//   比賽進行中不會切（玩起來要看得清楚）。切過去是硬切（電影剪接），之後鏡頭很慢地往前推或繞
const CINE = { on: false, t: 0, kind: '', az: 0 };
const _cnP = new THREE.Vector3(), _cnT = new THREE.Vector3();
function cineWanted() {
  if (!(P.cineOn >= 0.5) || VIEW_Q) return '';
  // 用真實時間計（KO 後有慢動作，遊戲時間走得慢）
  if (game.state === 'roundEnd') { if (CINE.koAt == null) CINE.koAt = performance.now() / 1000; } else CINE.koAt = null;
  const sinceKO = CINE.koAt == null ? 0 : performance.now() / 1000 - CINE.koAt;
  if (game.state === 'roundEnd' && P.koFx >= 0.5 && sinceKO < P.koFocus && KOFX.length) return 'focus';
  if (game.state === 'roundEnd' && (P.koFx >= 0.5 ? sinceKO >= P.koFocus : game.t > P.cineKO)) return 'ko';
  if (game.state === 'over') return 'over';
  return '';
}
function cineCamera(dt) {
  const want = cineWanted();
  if (want !== CINE.kind) {                      // 換鏡頭：從擂台的某一個斜角看過去（每次換一個角度）
    CINE.kind = want; CINE.on = !!want; CINE.t = 0; CINE.ft = null;
    if (want) {
      const w = want === 'intro' ? null : (game.state === 'over' ? game.winner : game.roundWinner);
      // 勝利者那一側在前景：從勝利者往外的方向看回擂台
      const base = w ? Math.atan2(w.x, w.z) : CAM_AZIM + V.camYaw;
      CINE.az = base + (want === 'intro' ? 0.0 : 0.35);
    }
  }
  if (!CINE.on) return;
  CINE.t += dt;
  if (CINE.kind === 'focus') {                    // 跟著出局的人：從目前的鏡頭位置滑順地靠近，看他整個溶解、散成光點
    const lo = game.roundWinner ? game.roundWinner.opp : null;
    if (lo) {
      if (CINE.t <= dt * 1.5) { CINE.from = camera.position.clone(); CINE.fromT = (CINE.lastT || _cnT).clone(); }
      const p = platform.localToWorld(_cnT.set(lo.x, lo.y + 0.9 * CS, lo.z));
      if (!CINE.ft) CINE.ft = p.clone(); CINE.ft.lerp(p, 1 - Math.exp(-dt * 5));   // 目標平滑跟隨
      const dir = _cnP.copy(CINE.from).sub(CINE.ft); dir.y = 0; dir.normalize();
      const want = CINE.ft.clone().addScaledVector(dir, 11 - 1.2 * Math.min(1, CINE.t / 2)).add(new THREE.Vector3(0, 3, 0));
      const k = THREE.MathUtils.smoothstep(CINE.t, 0, 0.6);
      camera.position.copy(CINE.from).lerp(want, k);
      camera.up.set(0, 1, 0); camera.lookAt(CINE.ft);
      if (Math.abs(camera.fov - 38) > 0.01) { camera.fov = 38; camera.updateProjectionMatrix(); }
      scene.fog.near = 60; scene.fog.far = 140;
    }
    return;
  }
  CINE.ft = null;
  const t = CINE.t, D = P.cineDist;
  // 很慢的運鏡：開場往前推、KO 稍微繞、整場勝負慢慢環繞
  const push = CINE.kind === 'intro' ? 1.12 - 0.12 * Math.min(1, t / 4) : CINE.kind === 'over' ? 1 : 1.04 - 0.04 * Math.min(1, t / 2.5);
  const az = CINE.az + (CINE.kind === 'over' ? t * 0.08 : CINE.kind === 'ko' ? t * 0.03 : 0);
  const floorY = window.__FLOOR && window.__FLOOR.fit ? window.__FLOOR.y : -3;
  _cnT.set(0, (floorY + 0.6) * 0.45, 0);                         // 看擂台與底下人群的中間
  _cnP.set(Math.sin(az) * D * push, P.cineH, Math.cos(az) * D * push);
  camera.position.copy(_cnP);
  camera.up.set(0, 1, 0);
  camera.lookAt(_cnT);
  if (Math.abs(camera.fov - 30) > 0.01) { camera.fov = 30; camera.updateProjectionMatrix(); }
  scene.fog.near = D * 2.2; scene.fog.far = D * 4;                 // 遠景時霧往後退，擂台不會被霧蓋黑
}
