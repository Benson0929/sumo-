// 2026-12-01 從 sumo.html 搬出來（內容沒改）
// 暫停畫面、幀數表、鏡頭按鍵、調整面板（滑桿）、鏡頭高度軌
import * as THREE from 'three';
import { CAM_Y_MAX, CAM_Y_MIN, DEFAULTS, GROUPS, P } from '../game/params.js';
import { human, keys } from '../game/input.js';
import { getLang } from './i18n.js';
import { buildBearers } from '../match/bearers.js';
import { V } from '../match/view.js';
import { msgEl } from '../game/match.js';
// 從 sumo.html 傳進來的東西（bindPause(...) 一次設定）
let FLOOR, applyLighting, autoRes, buildLightBox, buildMats, buildSlab, camera, getComposer, floorApply, heriMat, loadTatami, makeHeriTex, renderer, sizeComposer, targetPR, updateCamBase;
export function bindPause(o) { ({ FLOOR, applyLighting, autoRes, buildLightBox, buildMats, buildSlab, camera, getComposer, floorApply, heriMat, loadTatami, makeHeriTex, renderer, sizeComposer, targetPR, updateCamBase } = o); }
let wearTimer = 0;   // 榻榻米磨損滑桿：停手一下才重畫

// =====================================================================
// 暫停、鏡頭按鍵、面板
// =====================================================================
export let paused = false;
const pauseEl = document.getElementById('pause');
export function setPaused(v) {
  paused = v;
  pauseEl.classList.toggle('on', v);
  msgEl.style.visibility = v ? 'hidden' : '';
  human.buf = {};
}
// 幀數表：遊戲內的面板（T 鍵或左下角按鈕）。打開時暫停；內容是 frames.html，直接讀這裡的 MOVES
const framesOv = document.getElementById('framesOv'), framesFrame = document.getElementById('framesFrame');
export const framesOpen = () => framesOv.classList.contains('on');
let framesWasPaused = false;
export function toggleFrames(v = !framesOpen()) {
  if (v === framesOpen()) return;
  framesOv.classList.toggle('on', v);
  if (v) { framesWasPaused = paused; setPaused(true); framesFrame.src = 'frames.html?embed=1&lang=' + getLang(); }
  else { if (!framesWasPaused) setPaused(false); window.focus(); }
}
const camHold = { elev: 0, dist: 0 };
export function cameraKeys(dt) {
  const elev = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0) + camHold.elev;
  const dist = (keys.has('KeyX') ? 1 : 0) - (keys.has('KeyZ') ? 1 : 0) + camHold.dist;
  if (!elev && !dist) return;
  P.camY = Math.max(CAM_Y_MIN, Math.min(CAM_Y_MAX, P.camY + elev * 15 * dt));
  P.camDist = Math.round(Math.max(8, Math.min(50, P.camDist + dist * 15 * dt)) * 10) / 10;
  inputs.camDist.value = P.camDist;
  refreshLabels();
  resize();
}

const slidersEl = document.getElementById('sliders');
const inputs = {}, valueEls = {};
const capture = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch {} };
function holdButton(b, axis, dir) {
  b.addEventListener('pointerdown', e => { camHold[axis] = dir; capture(b, e); });
  const stop = () => { camHold[axis] = 0; b.blur(); };
  b.addEventListener('pointerup', stop);
  b.addEventListener('pointercancel', stop);
}
function refreshLabels() { for (const k in valueEls) valueEls[k].textContent = P[k]; }

export function resize() {
  const w = innerWidth, h = innerHeight;
  if (!w || !h) return;                       // 視窗被縮到看不見時（大小 0）先不更新，避免鏡頭比例變成無效值
  renderer.setSize(w, h);
  if (getComposer()) sizeComposer(w, h);
  camera.aspect = w / h;
  updateCamBase();
  V.aspectK = Math.max(1, 2.0 / camera.aspect);   // 畫面較窄時把鏡頭拉遠
  camera.updateProjectionMatrix();
  updateRail();
}

// 左側鏡頭升降軌
const railTrack = document.querySelector('#camRail .track');
const railThumb = document.querySelector('#camRail .thumb');
const railFill = document.querySelector('#camRail .fill');
const railVal = document.getElementById('camYVal');
function updateRail() {
  const f = (P.camY - CAM_Y_MIN) / (CAM_Y_MAX - CAM_Y_MIN);
  railThumb.style.bottom = `calc(${f * 100}% - 9px)`;
  railFill.style.height = `${f * 100}%`;
  railVal.textContent = P.camY.toFixed(1);
}
function railFromPointer(e) {
  const r = railTrack.getBoundingClientRect();
  const f = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height));
  P.camY = CAM_Y_MIN + f * (CAM_Y_MAX - CAM_Y_MIN);
  resize();
}
let railDrag = false;

// 載入時要做的事（建滑桿、綁按鈕、第一次調整畫面大小）：bindPause 之後呼叫
export function initPause() {
  document.getElementById('frameBtn').addEventListener('click', e => { e.currentTarget.blur(); toggleFrames(); });
  document.getElementById('framesClose').addEventListener('click', () => toggleFrames(false));
  framesOv.addEventListener('click', e => { if (e.target === framesOv) toggleFrames(false); });
  addEventListener('message', e => { if (e.source === framesFrame.contentWindow && e.data === 'sumo-frames-close') toggleFrames(false); });
  for (const [title, items] of GROUPS) {
    const h = document.createElement('h4'); h.textContent = title; slidersEl.appendChild(h);
    for (const [k, [name, min, max, step]] of Object.entries(items)) {
      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = `<label><span>${name}</span><span></span></label>
        <input type="range" min="${min}" max="${max}" step="${step}">`;
      const input = row.querySelector('input');
      valueEls[k] = row.querySelector('label span:last-child');
      input.value = P[k];
      input.addEventListener('input', () => {
        P[k] = +input.value; refreshLabels();
        if (k === 'platW' || k === 'platD' || k === 'thick' || k === 'bearPerEdge' || k === 'platInset' || k === 'wedgeH') { buildSlab(); buildBearers(); buildLightBox(); applyLighting(); FLOOR.fit = false; }
        if (k === 'floorOn') floorApply();
        if (/^box|^underGlow/.test(k)) { if (k === 'boxH') buildLightBox(); applyLighting(); }
        if (k === 'heriH' || k === 'matWave' || k === 'tatamiMess' || k === 'matDamage') buildMats();
        if (k === 'tatamiWear' || k === 'tatamiMess') { clearTimeout(wearTimer); wearTimer = setTimeout(() => { loadTatami(); if (heriMat.map) heriMat.map.dispose(); heriMat.map = makeHeriTex(); heriMat.needsUpdate = true; }, 200); }   // 貼圖要重新算，拉滑桿停下來才更新
        if (k === 'brightness' || k === 'cvLight') applyLighting();
        if (k === 'camDist') resize();
        if (k === 'resScale') {                // 自己動手調解析度：照你調的，不再自動往下降（要恢復自動，把下面那條滑桿拉回 1）
          P.autoRes = 0; if (inputs.autoRes) inputs.autoRes.value = 0; refreshLabels();
          autoRes.cur = null; renderer.setPixelRatio(targetPR()); resize();
        }
      });
      input.addEventListener('keydown', e => e.preventDefault());
      input.addEventListener('pointerup', () => input.blur());
      inputs[k] = input;
      slidersEl.appendChild(row);
    }
    if (title === '畫面') {
      const box = document.createElement('div');
      box.className = 'camBtns';
      for (const [label, dir] of [['＋ 鏡頭拉近（Z）', -1], ['－ 鏡頭拉遠（X）', 1]]) {
        const b = document.createElement('button');
        b.textContent = label;
        holdButton(b, 'dist', dir);
        box.appendChild(b);
      }
      slidersEl.appendChild(box);
    }
  }
  document.getElementById('resetParams').addEventListener('click', e => {
    Object.assign(P, DEFAULTS);
    for (const k in inputs) inputs[k].value = P[k];
    refreshLabels(); buildSlab(); buildBearers(); buildLightBox(); applyLighting(); FLOOR.fit = false; floorApply(); resize(); loadTatami(); if (heriMat.map) heriMat.map.dispose(); heriMat.map = makeHeriTex(); e.target.blur();
  });
  refreshLabels();
  railTrack.addEventListener('pointerdown', e => { railDrag = true; railFromPointer(e); capture(railTrack, e); });
  railTrack.addEventListener('pointermove', e => { if (railDrag) railFromPointer(e); });
  railTrack.addEventListener('pointerup', () => { railDrag = false; });
  railTrack.addEventListener('pointercancel', () => { railDrag = false; });
  railTrack.addEventListener('wheel', e => {
    e.preventDefault();
    P.camY = Math.max(CAM_Y_MIN, Math.min(CAM_Y_MAX, P.camY - e.deltaY * 0.02));
    resize();
  }, { passive: false });
  for (const b of document.querySelectorAll('#camRail button')) holdButton(b, 'elev', +b.dataset.d);
  addEventListener('resize', resize);
  resize();
}
