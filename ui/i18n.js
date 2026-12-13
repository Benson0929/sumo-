// 介面文字（2026-12-01 從 sumo.html 搬出來；內容沒改）
// 中英文切換：畫面上給玩家看的文字都在這裡（調整面板是開發用的，維持中文）
// 用法：HTML 元素加 data-i18n="鍵"，程式裡用 tr('鍵')；目前語言用 getLang()
export const I18N = {
  zh: {
    you: '你', cpu: 'CPU', loading: '載入中…', paused: '暫停', resume: '按 Esc 繼續<br><span style="font-size:.85em;opacity:.75">手把：≡ 繼續 · Y 重新開始 · ⧉ 幀數表 · X 選角色</span>',
    hint: 'Esc 暫停　·　R 重新開始　·　T 幀數表',
    hintPad: '≡ 暫停（暫停中 Y 重新開始、⧉ 幀數表、X 選角色）　·　⧉ 顯示按鈕',
    keysTitle: '操作說明',
    hintKeys: '<b>W A S D</b>　移動（同方向快按兩下 + J = 突進）<br><b>空白鍵</b>　跳躍（空中再按 = 上升技）<br><b>J</b>　攻擊（連按連段／空中迴旋踢）<br>' +
              '<b>L</b>　重擊（按住蓄力，可用 W A S D 轉向；空中為下墜重擊）<br><b>K</b>　翻滾<br><b>I</b>　彈反（抓準被打到的瞬間按；J 前兩段和空中招彈不了）<br><b>P</b>　嘲諷（按住繼續跳）<br>' +
              '抓邊後自動攀爬，期間可先按 空白鍵／J／K 決定上來方式',
    roundWin: w => `${w === 'you' ? '你' : w === 'p1' ? '1P' : w === 'p2' ? '2P' : 'CPU'} 拿下這局`,
    matchWin: (w, a, b) => `${w === 'you' ? '你贏了' : w === 'p1' ? '1P 獲勝' : w === 'p2' ? '2P 獲勝' : 'CPU 獲勝'}　${a} － ${b}\n按 R 再來一場`,
    tutBtn: '教程', tutSkip: '跳過教程（Enter）', tutSkipPad: '跳過教程（≡）', tutOk: '✓ 完成', tutStep: (a, b) => `教程　${a} / ${b}`, tutEnd: '教程完成！', tutEndD: '接下來是正式對戰，祝你好運。',
    tut: {
      move:   ['移動', '用 W A S D 在平台上跑動。'],
      jump:   ['跳躍', '按空白鍵跳起來。'],
      up:     ['空中上升技', '跳起來之後，在空中再按一次空白鍵。會往上衝並攻擊，被打飛時也靠它飛回平台。'],
      roll:   ['翻滾', '按 K 翻滾，翻滾中不會被打到。搭配 W A S D 可以決定往哪邊滾。'],
      jab:    ['輕拳連段', '靠近對手，連按三下 J。第三下會把對手打飛。'],
      strong: ['重擊', '靠近對手按 L。出手比較慢，但打飛的力道很大。'],
      charge: ['蓄力重擊', '按住 L 不放，等身體發光再放開。蓄力中可以用 W A S D 轉向，發光後不會被輕拳打斷。'],
      dash:   ['突進攻擊', 'W A S D 的同一個方向快按兩下，接著馬上按 J，往那個方向衝過去攻擊。'],
      air:    ['空中迴旋踢', '按空白鍵跳起來，在空中按 J。'],
      slam:   ['下墜重擊', '按空白鍵跳起來，在空中按 L，往下砸。'],
      parry:  ['彈反', '對手會蓄力出重擊。在他出拳、快打到你的瞬間按 I，把他彈開。太早或太晚按都會被打中。'],
      clash:  ['集滿演出・12 連擊', '對手的量表快滿了。先打中他把這一欄集滿，接著 4 秒內連按 J 或 L 共 12 下。'],
    },
    tutPad: {   // 2026-12-11 拿手把時的教程說明（Xbox 按鍵）
      move:   '推左搖桿在平台上跑動（推到約六成就是全速）。',
      jump:   '按 A 跳起來。',
      up:     '跳起來之後，在空中再按一次 A。會往上衝並攻擊，被打飛時也靠它飛回平台。',
      roll:   '按 B 翻滾，翻滾中不會被打到。搭配左搖桿可以決定往哪邊滾。',
      jab:    '靠近對手，連按三下 X。第三下會把對手打飛。',
      strong: '靠近對手按 Y。出手比較慢，但打飛的力道很大。',
      charge: '按住 Y（或 RT）不放，等身體發光再放開。蓄力中可以用左搖桿轉向，發光後不會被輕拳打斷。',
      dash:   '把左搖桿從中間快速推到底，接著馬上按 X，往那個方向衝過去攻擊。',
      air:    '按 A 跳起來，在空中按 X。',
      slam:   '按 A 跳起來，在空中按 Y，往下砸。',
      parry:  '對手會蓄力出重擊。在他出拳、快打到你的瞬間按 RB，把他彈開。太早或太晚按都會被打中。',
      clash:  '對手的量表快滿了。先打中他把這一欄集滿，接著 4 秒內連按 X 或 Y 共 12 下。',
    },
    worst: '最慢', pace: '節奏', paceOff: '節奏不鎖', langBtn: 'EN', frameBtn: '幀數表', clashAtk: '連按 J 或 L', clashAtkPad: '連按 X 或 Y',
    pickBtn: '選角色', pickTitle: '選角色', pickYou: '你', pickFoe: '對手', pickMode: '對手是', pickCpu: '電腦', pick2P: '2P（雙人）', pickP1: '1P', pickP2: '2P', pickReady: '準備好了',
    pickNeedPads: n => `雙人模式要接兩支手把（現在偵測到 ${n} 支）。接上後在手把上按任一鍵，瀏覽器才會偵測到。`,
    pick2PHelp: '1P 用第一支手把、2P 用第二支手把：左右選角色，選好按 A；兩人都按 A 就開始。B 取消。鍵盤不能操作角色。', pickGo: '開始對戰', pickView: '看我的角色', pickCancel: '取消',
    charNames: ['道服', '第一個鬥士', '第二個鬥士', '第三個鬥士', '第四個鬥士', '角色五'],
  },
  en: {
    you: 'YOU', cpu: 'CPU', loading: 'Loading…', paused: 'PAUSED', resume: 'Press Esc to resume<br><span style="font-size:.85em;opacity:.75">Controller: ≡ resume · Y restart · ⧉ frame data · X characters</span>',
    hint: 'Esc Pause　·　R Restart　·　T Frame Data',
    hintPad: '≡ Pause (then Y restart, ⧉ frame data, X characters)　·　⧉ show buttons',
    keysTitle: 'Controls',
    hintKeys: '<b>W A S D</b>　Move (double-tap + J = Dash)<br><b>Space</b>　Jump (again in air = Rising Special)<br><b>J</b>　Attack (combo / air Spin Kick)<br>' +
              '<b>L</b>　Heavy (hold to charge, steer with W A S D; in air = Slam)<br><b>K</b>　Roll<br><b>I</b>　Parry (press just before a hit lands; first two J hits and air moves cannot be parried)<br><b>P</b>　Taunt (hold to keep dancing)<br>' +
              'On the ledge you climb up automatically — press Space / J / K early to choose how',
    roundWin: w => `${w === 'you' ? 'YOU TAKE' : w === 'p1' ? '1P TAKES' : w === 'p2' ? '2P TAKES' : 'CPU TAKES'} THE ROUND`,
    matchWin: (w, a, b) => `${w === 'you' ? 'YOU WIN' : w === 'p1' ? '1P WINS' : w === 'p2' ? '2P WINS' : 'CPU WINS'}　${a} – ${b}\nPress R for a rematch`,
    tutBtn: 'Tutorial', tutSkip: 'Skip tutorial (Enter)', tutSkipPad: 'Skip tutorial (≡)', tutOk: '✓ DONE', tutStep: (a, b) => `TUTORIAL　${a} / ${b}`, tutEnd: 'Tutorial complete!', tutEndD: 'The real match starts now. Good luck.',
    tut: {
      move:   ['Move', 'Run around the platform with W A S D.'],
      jump:   ['Jump', 'Press Space to jump.'],
      up:     ['Rising Special', 'After jumping, press Space again in the air. You shoot upward and attack — it is also how you fly back when launched.'],
      roll:   ['Roll', 'Press K to roll. You cannot be hit while rolling. Hold W A S D to choose the direction.'],
      jab:    ['Jab Combo', 'Get close and press J three times. The third hit launches.'],
      strong: ['Heavy', 'Get close and press L. Slower, but it launches hard.'],
      charge: ['Charged Heavy', 'Hold L until your body glows, then release. You can turn with W A S D while charging; once glowing, jabs cannot interrupt you.'],
      dash:   ['Dash Attack', 'Double-tap one of W A S D, then press J right away to dash that way and attack.'],
      air:    ['Air Spin Kick', 'Press Space to jump, then press J in the air.'],
      slam:   ['Slam', 'Press Space to jump, then press L in the air to plunge down.'],
      parry:  ['Parry', 'The opponent will charge a Heavy. Press I just as the punch is about to land to knock them back. Too early or too late and you get hit.'],
      clash:  ['Row Full · 12-Hit Rush', 'The opponent\'s gauge is almost full. Hit them to fill the row, then mash J or L 12 times within 4 seconds.'],
    },
    tutPad: {
      move:   'Push the left stick to run around the platform (about 60% is full speed).',
      jump:   'Press A to jump.',
      up:     'After jumping, press A again in the air. You shoot upward and attack — it is also how you fly back when launched.',
      roll:   'Press B to roll. You cannot be hit while rolling. Use the left stick to choose the direction.',
      jab:    'Get close and press X three times. The third hit launches.',
      strong: 'Get close and press Y. Slower, but it launches hard.',
      charge: 'Hold Y (or RT) until your body glows, then release. You can turn with the left stick while charging; once glowing, jabs cannot interrupt you.',
      dash:   'Flick the left stick quickly from center to the edge, then press X right away to dash that way and attack.',
      air:    'Press A to jump, then press X in the air.',
      slam:   'Press A to jump, then press Y in the air to plunge down.',
      parry:  'The opponent will charge a Heavy. Press RB just as the punch is about to land to knock them back. Too early or too late and you get hit.',
      clash:  'The opponent\'s gauge is almost full. Hit them to fill the row, then mash X or Y 12 times within 4 seconds.',
    },
    worst: 'worst', pace: 'pace', paceOff: 'pace off', langBtn: '中文', frameBtn: 'Frame Data', clashAtk: 'MASH J or L', clashAtkPad: 'MASH X or Y',
    pickBtn: 'Characters', pickTitle: 'CHOOSE FIGHTERS', pickYou: 'You', pickFoe: 'Opponent', pickMode: 'Opponent is', pickCpu: 'CPU', pick2P: '2P (versus)', pickP1: '1P', pickP2: '2P', pickReady: 'READY',
    pickNeedPads: n => `Versus mode needs two controllers (${n} detected). After plugging in, press any button on each so the browser sees it.`,
    pick2PHelp: 'Controller 1 is 1P, controller 2 is 2P: left/right to choose, A when ready; the match starts when both are ready. B cancels. Keyboard does not control fighters.', pickGo: 'Fight', pickView: 'View my fighter', pickCancel: 'Cancel',
    charNames: ['Gi', 'Fighter 1', 'Fighter 2', 'Fighter 3', 'Fighter 4', 'Fighter 5'],
  },
};
let LANG = (() => {
  try { const v = localStorage.getItem('sumo-lang'); if (v === 'zh' || v === 'en') return v; } catch (e) {}
  return /^zh/i.test(navigator.language || '') ? 'zh' : 'en';      // 第一次開：跟著瀏覽器語言
})();
export const getLang = () => LANG;
export const tr = k => I18N[LANG][k];
export function applyLang() {
  document.documentElement.lang = LANG === 'zh' ? 'zh-Hant' : 'en';
  document.querySelectorAll('[data-i18n]').forEach(el => { el.innerHTML = tr(el.dataset.i18n); });
  const b = document.getElementById('langBtn'); if (b) b.textContent = tr('langBtn');
}
// 語言按鈕：切換後重畫文字，再叫 onToggle（例如重畫教學框）
export function initLang(onToggle) {
  const b = document.getElementById('langBtn');
  if (b) b.addEventListener('click', e => {
    LANG = LANG === 'zh' ? 'en' : 'zh';
    try { localStorage.setItem('sumo-lang', LANG); } catch (err) {}
    applyLang(); if (onToggle) onToggle();
    e.currentTarget.blur();
  });
  applyLang();
}
