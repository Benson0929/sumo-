// 汗水（2026-12-06 使用者：「汗水做得不夠真實」→ 四項都做）
//   1. 立體水珠：小顆的透明水珠，被頂光照到才看得見（亮點＋邊緣一圈反光），越快拉得越長（像快門拍到的動態模糊）
//      大小差很多：很多極小的水霧＋少數幾顆大水珠；從被打的皮膚貼著表面往外甩，大部分順著拳頭方向，少數彈回打人的那一側
//   2. （Blender 流體噴濺連續圖 → fx/splash.js）
//   3. 地上的濕點：水珠落在榻榻米上留下深色水漬，大顆的再濺起幾顆小水珠；幾秒後慢慢乾掉
//   4. 停格時不完全凍住：水珠用極慢的速度繼續飄（看得到水珠懸在空中散開）；慢動作時跟著變慢
//   美術規範：不發光、不上色（水的顏色＝頂光的顏色）；只在被打中時出現
import * as THREE from 'three';

let platform, onPlat, lightCol;
export function bindSweat(o) { ({ platform, onPlat, lightCol } = o); build(); }

const MAX = 260;                       // 同時最多幾顆水珠
const drops = [];                      // { x,y,z, vx,vy,vz, r, life, max }
let mesh, mat;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _d = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1);

function build() {
  mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uC: { value: new THREE.Color(1, 0.96, 0.9) } },
    vertexShader: `attribute float aFade; varying vec3 vN, vV; varying float vF;
      void main(){
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vV = normalize(cameraPosition - w.xyz); vF = aFade;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    // 水珠：本身幾乎透明 → 只有「頂光的反射亮點」和「邊緣的反光」看得到，中間透出一點暗（折射到背後較暗的東西）
    fragmentShader: `uniform vec3 uC; varying vec3 vN, vV; varying float vF;
      void main(){
        vec3 n = normalize(vN), v = normalize(vV), L = vec3(0.0, 1.0, 0.0);
        float ndv = clamp(dot(n, v), 0.0, 1.0);
        float fr = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);                       // 水的菲涅耳：邊緣反光多
        float spec = pow(max(dot(reflect(-L, n), v), 0.0), 24.0) * 2.5;      // 頂光的小亮點
        float back = pow(max(dot(-n, L), 0.0), 2.0) * 0.25;                  // 光從頂上穿過水珠、在下緣聚起來的一點亮
        vec3 col = uC * (spec + fr * 1.2 + back + 0.08);
        float a = clamp(0.1 + fr * 0.8 + spec, 0.0, 1.0) * vF;
        gl_FragColor = vec4(col, a);
      }`,
  });
  const geo = new THREE.SphereGeometry(1, 10, 8);
  geo.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1));
  mesh = new THREE.InstancedMesh(geo, mat, MAX);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 7;
  platform.add(mesh);
  buildWet();
}

function add(x, y, z, vx, vy, vz, r, life) {
  if (drops.length >= MAX) drops.shift();
  drops.push({ x, y, z, vx, vy, vz, r, life, max: life });
}

// 被打中：x,y,z 接觸點（平台座標），dirx/dirz 拳頭的方向，k 0～1 力道
export function sweatBurst(x, y, z, dirx, dirz, k) {
  const l = Math.hypot(dirx, dirz) || 1; dirx /= l; dirz /= l;
  const px = -dirz, pz = dirx;                                       // 跟拳頭方向垂直（水平）
  const n = 14 + Math.floor(k * 46);
  for (let i = 0; i < n; i++) {
    const u = Math.random();
    // 大小：大部分是極小的水霧，少數大水珠（大小分佈拉開，看起來才像真的水）
    // 尺寸比真的汗大幾倍（鏡頭在 12 公尺外，真實大小不到一個像素）；誇張的是大小，材質和光照仍是真的水
    const big = Math.random() < 0.14, r = big ? 0.016 + Math.random() * 0.014 : 0.005 + Math.pow(Math.random(), 2) * 0.007;
    let vx, vy, vz;
    const a = Math.random() * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    if (u < 0.55) {            // 一圈「水冠」：從皮膚被震開，往四周（跟拳頭垂直的平面）甩出去，帶一點往前
      const s = 1.8 + Math.random() * (2 + k * 4.5), f = 0.6 + Math.random() * (1.2 + k * 2);
      vx = (px * ca) * s + dirx * f; vz = (pz * ca) * s + dirz * f; vy = sa * s * 0.8 + 0.6;
    } else if (u < 0.85) {     // 順著拳頭方向直直噴出去（最快的那幾道）
      const s = 3 + Math.random() * (3 + k * 7);
      vx = dirx * s + px * ca * 0.9; vz = dirz * s + pz * ca * 0.9; vy = 0.4 + Math.random() * 1.6 + sa * 0.5;
    } else {                   // 少數彈回打人的那一側（比較慢）
      const s = 1 + Math.random() * 2;
      vx = -dirx * s + px * ca; vz = -dirz * s + pz * ca; vy = 0.5 + Math.random() * 1.2;
    }
    if (!big) { vx *= 1.25; vy *= 1.25; vz *= 1.25; }             // 小水霧比較快、比較散
    const j = 0.05;                                                // 從接觸點附近一小片皮膚出來，不是同一個點
    add(x + (Math.random() - 0.5) * j, y + (Math.random() - 0.5) * j, z + (Math.random() - 0.5) * j, vx, vy, vz, r, (big ? 1.6 : 0.5 + Math.random() * 0.5));
    const d = drops[drops.length - 1], pre = 0.012 + Math.random() * 0.02; d.x += vx * pre; d.y += vy * pre; d.z += vz * pre;   // 一出現就已經散開一點（停格時水珠懸在空中）
  }
}

// 每格：creep = 停格中（極慢地飄）
export function stepSweat(dt) {
  if (!mesh) return;
  if (lightCol) mat.uniforms.uC.value.copy(lightCol).multiplyScalar(1.15);
  stepWet(dt);
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    d.life -= dt;
    const drag = Math.max(0, 1 - (d.r < 0.009 ? 2.0 : 0.5) * dt);   // 小水霧被空氣拖慢得多
    d.vx *= drag; d.vz *= drag; d.vy = d.vy * drag - 9.8 * dt;
    d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
    if (d.y <= 0 && d.vy < 0 && onPlat(d.x, d.z)) {                 // 落在榻榻米上：留下濕點；大顆的濺起幾顆小的
      wet(d.x, d.z, d.r);
      if (d.r > 0.015 && d.vy < -1.5) for (let j = 0; j < 3; j++) { const a = Math.random() * 6.283, s = 0.4 + Math.random() * 0.8; add(d.x, 0.005, d.z, Math.cos(a) * s, 0.6 + Math.random() * 0.9, Math.sin(a) * s, 0.004 + Math.random() * 0.004, 0.4); }
      drops.splice(i, 1); continue;
    }
    if (d.life <= 0 || d.y < -6) drops.splice(i, 1);
  }
  const fade = mesh.geometry.attributes.aFade;
  for (let i = 0; i < drops.length; i++) {
    const d = drops[i], sp = Math.hypot(d.vx, d.vy, d.vz);
    // 動態模糊：順著速度拉長（快門約 1/120 秒）
    const st = 1 + sp * 0.0083 / d.r * 0.5;
    if (sp > 0.01) _q.setFromUnitVectors(_z, _d.set(d.vx / sp, d.vy / sp, d.vz / sp)); else _q.identity();
    _m.compose(_p.set(d.x, d.y, d.z), _q, _s.set(d.r, d.r, d.r * Math.min(st, 9)));
    mesh.setMatrixAt(i, _m);
    fade.array[i] = Math.min(1, d.life / 0.25) / Math.sqrt(Math.min(st, 9));   // 拉長的水珠比較淡（光被分散了）
  }
  mesh.count = drops.length; mesh.instanceMatrix.needsUpdate = true; fade.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// 地上的濕點：深色、邊緣不規則的小水漬，貼在榻榻米上；5 秒後慢慢乾掉
// ---------------------------------------------------------------------------
const WET_MAX = 140, wets = [];
let wetMesh, wetMat;
function buildWet() {
  // 水漬的形狀：幾個重疊的小圓（不規則），邊緣柔一點；中間比邊緣淡（水漬乾的時候邊緣深）
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 6; i++) {
    const a = Math.random() * 6.283, rr = i ? 6 + Math.random() * 8 : 16, cx = 32 + (i ? Math.cos(a) * 9 : 0), cy = 32 + (i ? Math.sin(a) * 9 : 0);
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rr); gr.addColorStop(0, 'rgba(200,200,200,1)'); gr.addColorStop(0.75, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, rr, 0, 6.283); g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  wetMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { uMap: { value: tex } },
    vertexShader: `attribute float aA; varying vec2 vU; varying float vA; void main(){ vU = uv; vA = aA; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D uMap; varying vec2 vU; varying float vA; void main(){ float m = texture2D(uMap, vU).r; gl_FragColor = vec4(0.0, 0.0, 0.0, m * vA); }`,   // 只把底下壓暗（濕掉的草蓆顏色變深）
  });
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  geo.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(WET_MAX), 1));
  wetMesh = new THREE.InstancedMesh(geo, wetMat, WET_MAX);
  wetMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); wetMesh.count = 0; wetMesh.frustumCulled = false; wetMesh.renderOrder = 1;
  platform.add(wetMesh);
}
function wet(x, z, r) {
  if (wets.length >= WET_MAX) wets.shift();
  wets.push({ x, z, s: r * (6 + Math.random() * 5), rot: Math.random() * 6.283, t: 0, life: 5 + Math.random() * 3 });
  wetDirty = true;
}
let wetDirty = false;
function stepWet(dt) {
  for (let i = wets.length - 1; i >= 0; i--) { const w = wets[i]; w.t += dt; if (w.t > w.life) { wets.splice(i, 1); wetDirty = true; } }
  if (!wets.length && !wetDirty) return;
  const aA = wetMesh.geometry.attributes.aA;
  for (let i = 0; i < wets.length; i++) {
    const w = wets[i], spread = Math.min(1, w.t / 0.15);           // 落下後 0.15 秒內擴散開
    _q.setFromAxisAngle(_d.set(0, 1, 0), w.rot);
    _m.compose(_p.set(w.x, 0.002, w.z), _q, _s.set(w.s * (0.6 + 0.4 * spread), 1, w.s * (0.6 + 0.4 * spread)));
    wetMesh.setMatrixAt(i, _m);
    aA.array[i] = 0.42 * Math.min(1, (w.life - w.t) / 2.5);         // 最後 2.5 秒慢慢乾掉
  }
  wetMesh.count = wets.length; wetMesh.instanceMatrix.needsUpdate = true; aA.needsUpdate = true; wetDirty = false;
}
export function clearSweat() { drops.length = 0; wets.length = 0; if (mesh) mesh.count = 0; if (wetMesh) wetMesh.count = 0; }
