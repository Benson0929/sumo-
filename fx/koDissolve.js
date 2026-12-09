// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 出局點陣化：角色一碰到地板（或飛出界），當下的姿勢變成上萬個紅點散開
import * as THREE from 'three';
import { P } from '../game/params.js';
import { S } from '../game/state.js';
import { glowAdd, glowRelease } from './glow.js';
import { saved } from '../game/combat.js';
// 從 sumo.html 傳進來的東西（bindKoFx(...) 一次設定）
let fighters, platform, renderer, scene;
export function bindKoFx(o) { ({ fighters, platform, renderer, scene } = o); }



// =====================================================================
// 出局點陣化：角色一碰到地板（或飛出界），當下的姿勢變成上萬個紅色的點——先維持人形一瞬間，
// 接著從腳底開始一層層往上散開、往外飄，碰到鏡面地板的點會沿著地面濺開；點會閃爍、越飄越慢、慢慢熄滅。
// 點取自角色模型表面（含骨架變形後的位置），所以散開前的人形和最後一刻的動作一模一樣
// =====================================================================
export const KOFX = [];
const _kv = new THREE.Vector3(), _km = new THREE.Matrix4(), _kw = new THREE.Vector3();
// 出局後身體繼續照物理飛、落地（看不到，由光點代替），讓還沒散開的光點跟著動作走
export function ghostStep(f, dt) {
  f.ghost -= dt;
  f.vy -= P.airG * dt;
  f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
  const FL = window.__FLOOR, fy = FL && FL.fit && FL.group.visible ? FL.y - platform.position.y : -1e4;
  if (f.y < fy) { f.y = fy; f.vy = Math.abs(f.vy) * 0.2; f.vx *= 0.75; f.vz *= 0.75; }   // 落在鏡面上：彈一下、滑一段
}

// 實體溶解：角色的材質換成會從腳往上消失的版本，消失的邊緣是一條發亮的紅線，和光點脫離身體的時間同步
function dissolveStart(f, meshes, rMin, rH, T) {
  const u = { uCut: { value: -0.1 }, uMin: { value: rMin }, uH: { value: rH } };
  f.dis = { u, T, t0: performance.now() / 1000 + Math.max(0, S.hitStop), saved: [] };   // 停格結束後才開始溶解
  for (const m of meshes) {
    const orig = m.material, list = Array.isArray(orig) ? orig : [orig];
    const repl = list.map(mt => {
      const c = mt.clone();
      c.onBeforeCompile = sh => {
        if (mt.onBeforeCompile && mt.onBeforeCompile !== c.onBeforeCompile) try { mt.onBeforeCompile(sh); } catch (e) {}
        sh.uniforms.uCut = u.uCut; sh.uniforms.uMin = u.uMin; sh.uniforms.uH = u.uH;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vDisH; varying vec3 vDisP;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDisH = position.y; vDisP = position;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
          varying float vDisH; varying vec3 vDisP; uniform float uCut, uMin, uH;
          float dh(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
          float dn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(mix(dh(i), dh(i + vec3(1,0,0)), f.x), mix(dh(i + vec3(0,1,0)), dh(i + vec3(1,1,0)), f.x), f.y),
                       mix(mix(dh(i + vec3(0,0,1)), dh(i + vec3(1,0,1)), f.x), mix(dh(i + vec3(0,1,1)), dh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
          .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          float hN = (vDisH - uMin) / uH + (dn(vDisP / uH * 14.0) - 0.5) * 0.12;   // 邊緣不規則
          if (hN < uCut) discard;`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += vec3(1.0, 0.12, 0.05) * smoothstep(0.06, 0.0, hN - uCut) * 3.0;`);   // 溶解邊緣發紅光
      };
      c.customProgramCacheKey = () => 'dissolve' + mt.uuid;
      return c;
    });
    f.dis.saved.push([m, orig]);
    m.material = Array.isArray(orig) ? repl : repl[0];
  }
}
function dissolveStep(f) {
  const d = f.dis; if (!d) return;
  const t = performance.now() / 1000 - d.t0;
  d.u.uCut.value = -0.1 + 1.25 * Math.min(1, t / d.T);
  if (t > d.T + 0.15) dissolveEnd(f);
}
export function dissolveEnd(f) {
  const d = f.dis; if (!d) return;
  for (const [m, orig] of d.saved) { const r = m.material; (Array.isArray(r) ? r : [r]).forEach(x => x.dispose()); m.material = orig; }
  f.dis = null; f.ghost = 0; f.mesh.visible = false;
}
// The KO's red points (moved here unchanged from koDissolve, so the warm-up can make one at load)
function koPointsMaterial(floorY) {
  return new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uDur: { value: P.koFxTime }, uFloor: { value: floorY + 0.03 }, uPx: { value: renderer.getPixelRatio() } },
    vertexShader: `
      attribute vec3 aVel; attribute vec3 aSeed;
      uniform float uT, uDur, uFloor, uPx;
      varying float vA; varying vec3 vC;
      void main() {
        float s = aSeed.x, d = aSeed.z;
        float t = max(0.0, uT - d);                         // 離開身體之前：跟著身體的動作走（位置每格由 CPU 更新）
        float k = t * t / (t + 0.55);                       // 滑順地起步，之後持續往外飄
        vec3 p = position + aVel * k * 0.55;
        p.y += t * t * 0.22;
        p += vec3(sin(uT * 2.1 + s * 40.0), sin(uT * 1.7 + s * 23.0), cos(uT * 1.9 + s * 31.0)) * 0.08 * k;
        if (p.y < uFloor) { p.y = uFloor; }
        float life = clamp(uT / uDur, 0.0, 1.0);
        float twinkle = 0.55 + 0.45 * sin(uT * (9.0 + s * 18.0) + s * 60.0);
        vA = (1.0 - smoothstep(0.5, 1.0, life)) * mix(1.0, twinkle, smoothstep(0.0, 0.6, t));
        vec3 deep = vec3(0.55, 0.02, 0.02), hot = vec3(1.0, 0.16, 0.08), white = vec3(1.0, 0.75, 0.68);
        vC = mix(deep, hot, s * s) * (1.05 - 0.45 * life);
        if (s > 0.985) vC = white * 1.6 * (1.0 - life);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float sz = (0.02 + 0.035 * fract(s * 7.13)) * (1.0 - 0.4 * life);
        gl_PointSize = clamp(sz * uPx * 900.0 / -mv.z, 1.0, 7.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying float vA; varying vec3 vC;
      void main() {
        vec2 c = gl_PointCoord - 0.5; float r = length(c);
        float a = smoothstep(0.5, 0.0, r); a *= a;
        if (a * vA < 0.003) discard;
        gl_FragColor = vec4(vC * a * vA, 1.0);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false,
  });
}
// Warm-up (shared/warmup.js): the KO compiles its own shaders the first time it happens, mid-match. At load, put the
// dissolving copies on the fighter for the hidden frame and make one set of red points. The copies are kept, never
// disposed, so every later KO finds its shaders ready. koPrepare returns a function that puts the normal materials back.
const KEEP = [];
export function koPrepare(f) {
  const meshes = []; f.mesh.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
  if (!meshes.length) f.mesh.traverse(o => { if (o.isMesh && o.geometry && o.geometry.attributes.position) meshes.push(o); });
  dissolveStart(f, meshes, 0, 1, 1); const d = f.dis; f.dis = null;
  return () => { for (const [m, orig] of d.saved) { KEEP.push(m.material); m.material = orig; } };
}
export function koWarmPoints() {
  const g = new THREE.BufferGeometry();
  for (const n of ["position", "aVel", "aSeed"]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3), 3));
  return new THREE.Points(g, koPointsMaterial(0));
}
export function koDissolve(f) {
  const meshes = [];
  f.mesh.updateMatrixWorld(true);
  f.mesh.traverse(o => { if (o.isSkinnedMesh && o.visible !== false) meshes.push(o); });
  const skinned = meshes.length > 0;
  if (!skinned) f.mesh.traverse(o => { if (o.isMesh && o.visible !== false && o.geometry && o.geometry.attributes.position) meshes.push(o); });
  if (!meshes.length) return false;
  let total = 0; for (const m of meshes) total += m.geometry.attributes.position.count;
  const N = Math.round(P.koFxN), start = new Float32Array(N * 3), vel = new Float32Array(N * 3), seed = new Float32Array(N * 3);
  const bone = new Int32Array(N), boneOf = [], off = new Float32Array(N * 3), restH = new Float32Array(N);
  let minY = 1e9, maxY = -1e9; const cx = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    let r = Math.floor(Math.random() * total), m = meshes[0];
    for (const mm of meshes) { const c = mm.geometry.attributes.position.count; if (r < c) { m = mm; break; } r -= c; }
    restH[i] = m.geometry.attributes.position.getY(r);
    if (m.isSkinnedMesh) m.getVertexPosition(r, _kv); else _kv.fromBufferAttribute(m.geometry.attributes.position, r);
    _kv.applyMatrix4(m.matrixWorld);
    _kv.x += (Math.random() - 0.5) * 0.03; _kv.y += (Math.random() - 0.5) * 0.03; _kv.z += (Math.random() - 0.5) * 0.03;
    start[i * 3] = _kv.x; start[i * 3 + 1] = _kv.y; start[i * 3 + 2] = _kv.z;
    cx.add(_kv); minY = Math.min(minY, _kv.y); maxY = Math.max(maxY, _kv.y);
    // 這個點跟著哪根骨頭動：影響最大的那根；記下它在骨頭座標裡的位置
    bone[i] = -1;
    if (m.isSkinnedMesh && m.geometry.attributes.skinIndex) {
      const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight;
      let best = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = sw.getComponent(r, k); if (w > bw) { bw = w; best = si.getComponent(r, k); } }
      const bn = m.skeleton.bones[best];
      if (bn) {
        let id = boneOf.indexOf(bn); if (id < 0) { boneOf.push(bn); id = boneOf.length - 1; }
        bone[i] = id;
        _km.copy(bn.matrixWorld).invert(); _kw.copy(_kv).applyMatrix4(_km);
        off[i * 3] = _kw.x; off[i * 3 + 1] = _kw.y; off[i * 3 + 2] = _kw.z;
      }
    }
  }
  cx.multiplyScalar(1 / N);
  const sp = P.koFxSpread, H = Math.max(0.5, maxY - minY);
  let rMin = 1e9, rMax = -1e9; for (let i = 0; i < N; i++) { rMin = Math.min(rMin, restH[i]); rMax = Math.max(rMax, restH[i]); }
  const rH = Math.max(1e-4, rMax - rMin), DIS_T = f.ghost * 0.85;
  dissolveStart(f, meshes, rMin, rH, DIS_T);
  for (let i = 0; i < N; i++) {
    const dx = start[i * 3] - cx.x, dz = start[i * 3 + 2] - cx.z, dl = Math.hypot(dx, dz) || 1;
    const a = Math.random() * Math.PI * 2, out = (2.5 + Math.random() * Math.random() * 11) * sp;   // 散得誇張：少數點飛很遠
    vel[i * 3] = (dx / dl * 0.6 + Math.cos(a) * 0.7) * out;
    vel[i * 3 + 1] = (Math.random() * 4.5 - 0.4) * sp;
    vel[i * 3 + 2] = (dz / dl * 0.6 + Math.sin(a) * 0.7) * out;
    seed[i * 3] = Math.random();
    seed[i * 3 + 1] = Math.min(1, Math.max(0, (restH[i] - rMin) / rH));          // 在身體上的高度（站姿時：0 = 腳底、1 = 頭頂）
    seed[i * 3 + 2] = Math.max(0, seed[i * 3 + 1] + (seed[i * 3] - 0.5) * 0.08) * DIS_T;   // 何時離開身體：和實體溶解的那條線同步   // 何時離開身體：腳先、頭最後（身體還在動的那段時間內陸續散開）
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(start, 3));
  g.setAttribute('aVel', new THREE.BufferAttribute(vel, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
  const floorY = window.__FLOOR && window.__FLOOR.fit && window.__FLOOR.group.visible ? window.__FLOOR.y : -1e4;
  const mat = koPointsMaterial(floorY);
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 6;
  scene.add(pts);
  KOFX.push({ pts, t0: performance.now() / 1000 + Math.max(0, S.hitStop), f, bone, boneOf, off, rel: seed.slice(), N, lastV: new THREE.Vector3() });
  glowAdd();
  return true;
}
export function stepKoFx() {
  for (const f of fighters) if (f.dis) dissolveStep(f);
  if (!KOFX.length) return;
  const now = performance.now() / 1000;
  for (let i = KOFX.length - 1; i >= 0; i--) {
    const e = KOFX[i], t = now - e.t0, u = e.pts.material.uniforms;
    u.uT.value = t;
    if (e.boneOf.length && t < 2) {                 // 還沒離開身體的點：跟著骨頭（身體的動作）移動；離開的那一刻帶著身體的速度
      for (const bn of e.boneOf) bn.updateMatrixWorld(true);
      const pos = e.pts.geometry.attributes.position, vel = e.pts.geometry.attributes.aVel, P3 = pos.array, V3 = vel.array;
      platform.localToWorld(_kw.set(e.f.vx, e.f.vy, e.f.vz)).sub(platform.localToWorld(_kv.set(0, 0, 0)));
      let any = false;
      for (let j = 0; j < e.N; j++) {
        const id = e.bone[j]; if (id < 0) continue;
        const d = e.rel[j * 3 + 2];
        if (d < 0) continue;                         // 已經放開
        _kv.set(e.off[j * 3], e.off[j * 3 + 1], e.off[j * 3 + 2]).applyMatrix4(e.boneOf[id].matrixWorld);
        P3[j * 3] = _kv.x; P3[j * 3 + 1] = _kv.y; P3[j * 3 + 2] = _kv.z;
        if (t >= d) {                                // 這一格放開：加上身體當下的速度（一部分），之後由著色器飄散
          V3[j * 3] += _kw.x * 0.5; V3[j * 3 + 1] += _kw.y * 0.3; V3[j * 3 + 2] += _kw.z * 0.5;
          e.rel[j * 3 + 2] = -1;
          any = true;
        }
      }
      // 著色器用 aSeed.z 當離開時間：已放開的點要保留原本的時間 → 另存
      pos.needsUpdate = true; if (any) vel.needsUpdate = true;
    }
    if (t > u.uDur.value + 0.1) {
      scene.remove(e.pts); e.pts.geometry.dispose(); e.pts.material.dispose(); KOFX.splice(i, 1);
      glowRelease();
    }
  }
}
