/* 盲文 3D 交互演示
 * 复用全局 Scheme（GF 0019—2018 转换引擎）、UI 与 Three.js r128。
 * 纯程序化几何，无外部模型与纹理；1 个场景单位 = 1 mm。
 * 单页 120×180 mm；点距 2.5 mm；方中心距 6.5 mm；行中心距 10.5 mm；
 * 凸点直径 1.6 mm、高 0.6 mm。
 */
(function () {
  'use strict';

  var S = window.Scheme, U = window.UI, BU = window.BrailleUtil;
  if (!S || !U) return;
  var $ = U.$, $$ = U.$$;

  /* ================= 尺寸与常量（单位：mm） ================= */
  var PAGE_W = 120, PAGE_H = 180;
  var BASE_PAGE_T = 6.0;      // 左右两页纸叠底板的厚度（厚书质感）
  var LEAF_T = 0.72;          // 可翻动的内容书页厚度
  var SPINE_GAP = 6;          // 书脊缝隙
  var COVER_T = 3.2;          // 硬壳封面厚度

  var DOT_SPACING = 2.5;
  var CELL_PITCH = 6.5;
  var LINE_PITCH = 10.5;
  var DOT_DIAMETER = 1.6;
  var DOT_RADIUS = DOT_DIAMETER / 2;
  var DOT_HEIGHT = 0.6;

  var MARGIN_X = 10;          // 页边到最外列点位中心的距离
  var MARGIN_TOP = 19;        // 页顶到最上行点位中心的距离
  var COLS = 16;
  var LINES = 14;
  var MAX_CELLS = COLS * LINES;          // 224 方
  var MAX_DOTS = MAX_CELLS * 6;
  var MAX_INSTANCES = MAX_DOTS;          // 阅读面正面凸点实例数

  var MAX_INPUT = 120;        // 单页输入上限（超出页面容量时截断）

  /* 几何位置推导 */
  var PAGE_CENTER_X = SPINE_GAP / 2 + PAGE_W / 2;               // 63
  var PAGE_TOP_Y = COVER_T + BASE_PAGE_T;                       // 2.8
  var LEAF_CENTER_Y = PAGE_TOP_Y + 0.02 + LEAF_T / 2;           // 3.07
  var DOT_Y_FRONT = LEAF_T / 2 + 0.01;
  var DOT_Y_BACK = -LEAF_T / 2 - 0.01;
  var DOT_SCALE_Y = DOT_HEIGHT / DOT_RADIUS;                    // 0.75
  var DIMPLE_Y = -LEAF_T / 2 - 0.025;                           // 书写面凹点贴花略浮于纸背表面，避免与纸面深度冲突

  /* 合页双片式盲文板（下板承托 + 上板格栅，绕侧边合页轴开合） */
  var BOARD_T = 0.9;                                            // 单片板厚 0.9 mm
  var BOARD_GAP = 0.5;                                          // 合板后夹纸间隙（与纸厚一致）
  var SLATE_HINGE_X = -PAGE_W / 2 - 0.8;                       // 合页轴局部 x=-60.8（略偏出板边避免翻页擦碰）
  var SLATE_HINGE_Y = BOARD_T + BOARD_GAP + BOARD_T / 2;       // 合页轴局部 y=1.85
  var SLATE_OPEN_ANGLE = Math.PI * 0.975;                      // 上板翻开角度（约 175.5°）
  var SLATE_WORK_X = -PAGE_CENTER_X, SLATE_WORK_Y = PAGE_TOP_Y, SLATE_WORK_Z = 0;
  var LEAF_BOARD_Y = PAGE_TOP_Y + BOARD_T + LEAF_T / 2;        // 纸页落在下板承托面时的中心高度 3.95
  var SHEET_ON_BOARD_TOP_Y = LEAF_BOARD_Y + LEAF_T / 2;        // 板上纸页背面高度 4.20
  var SLATE_TOP_Y = PAGE_TOP_Y + BOARD_T * 2 + BOARD_GAP;      // 合板后上板顶面高度 5.10
  var STYLUS_DOWN_Y = SHEET_ON_BOARD_TOP_Y + 0.03;             // 扎点落针高度 4.23
  var STYLUS_HOVER_Y = SLATE_TOP_Y + 7;                        // 提笔悬停高度 12.10

  /* 道具静置位（书本右侧桌面）与盲文笔尺寸 */
  var SLATE_REST_X = 196, SLATE_REST_Y = 0, SLATE_REST_Z = 12;
  var STYLUS_REST_X = 132, STYLUS_REST_Y = 0.55, STYLUS_REST_Z = 119;
  var STYLUS_REST_ROT_Z = -1.39;

  /* 完整闭环动画节奏（1x，毫秒） */
  var T_PREP_FLIP = 460;        // 从书写静态重播时先把纸页翻回阅读侧
  var T_LEAD = 160;            // 起始短暂停顿
  var T_CAM_IN = 460;          // 相机切入书写视角
  var ANIM_SLATE_MOVE = 760;   // 步骤1：闭合盲文板平移就位
  var ANIM_SLATE_OPEN1 = 580;  // 步骤1：上板翻开
  var ANIM_WAIT_OPEN = 90;     // 步骤1：敞开静置等待放纸
  var ANIM_PAGE_DOWN = 780;    // 步骤2：书页翻落到下板承托面
  var ANIM_SLATE_CLOSE1 = 560; // 步骤3：上板扣合夹纸
  var ANIM_CLAMP_WAIT = 90;    // 步骤3：夹紧锁定停顿
  var ANIM_PICK_MS = 560;      // 步骤4：提笔到首个点位上方
  var ANIM_MOVE_MS = 100;
  var ANIM_DOWN_MS = 90;
  var ANIM_UP_MS = 85;
  var ANIM_ROW_MS = 100;
  var ANIM_FIRST_MS = 140;
  var ANIM_RETURN_MS = 560;    // 步骤5：放笔回原位
  var ANIM_SLATE_OPEN2 = 580;  // 步骤5：上板翻开松纸
  var ANIM_WAIT_RELEASE = 90;  // 步骤5：开板停顿
  var ANIM_PAGE_UP = 780;      // 步骤6：书页翻回阅读侧
  var ANIM_SLATE_CLOSE2 = 560; // 步骤7：上板闭合
  var ANIM_SLATE_RETURN = 760; // 步骤7：整板平移回归静置位
  var ANIM_CAM_OUT_DELAY = 380;// 步骤7：板体归位时相机回阅读视角
  var ANIM_CAM_OUT = 760;

  /* 相机 */
  var FOV = 34;
  var HALF_TAN = Math.tan((FOV * Math.PI / 180) / 2);
  var PHI0 = 0.62;
  var PHI_MIN = 0.20;                         // 俯视上限（约 79° 俯角）
  var PHI_MAX = Math.PI / 2 + 0.22;           // 允许平视到轻微仰视，再由安全高度约束防穿模
  var MIN_CAM_DIST = 28;                      // 最近观察距离：可拉近到单个盲文方级别
  var MAX_ZOOM = 2.0;                         // 原有最远拉远范围保持不变
  var FOCUS_DIST = 38;                        // 点击盲文方自动聚焦时的相机距离
  var FOCUS_TARGET_Y = LEAF_CENTER_Y + 0.5;   // 聚焦目标高度（凸点中上部）
  var CAM_MIN_Y = 0.35;                       // 相机最低高度（高于桌面，防穿模）
  var CAM_OVER_SCENE_Y = PAGE_TOP_Y + 0.65;   // 位于书本/道具上方时的最低安全高度（随书厚抬高）
  var PAN_RANGE_GUARD = 12;                   // 极端缩放下的平移范围数值保护（画面宽/高的倍数）
  var TARGET_Y = PAGE_TOP_Y;
  var CAM_WRITE_TARGET = { x: 55, y: PAGE_TOP_Y, z: 12 };
  var CAM_FLOW_TARGET = { x: -40, y: PAGE_TOP_Y, z: 0 };
  var CAM_WRITE_MARGIN = 1.05;
  /* 阅读视角：书本 + 右侧静置的盲文板与盲文笔一起入镜，外接盒同时用于平移边界 */
  var CAM_READ_TARGET = { x: 58, y: PAGE_TOP_Y, z: 12 };
  var CAM_READ_BOUNDS = [
    [-128, 0, -95], [128, 0, -95], [-128, 0, 95], [128, 0, 95],
    [-128, PAGE_TOP_Y + 1.8, -95], [128, PAGE_TOP_Y + 1.8, -95], [-128, PAGE_TOP_Y + 1.8, 95], [128, PAGE_TOP_Y + 1.8, 95],
    [SLATE_REST_X - 62, 0, SLATE_REST_Z - 92], [SLATE_REST_X + 62, 0, SLATE_REST_Z - 92],
    [SLATE_REST_X - 62, 2.8, SLATE_REST_Z - 92], [SLATE_REST_X + 62, 2.8, SLATE_REST_Z - 92],
    [SLATE_REST_X - 62, 0, SLATE_REST_Z + 92], [SLATE_REST_X + 62, 0, SLATE_REST_Z + 92],
    [SLATE_REST_X - 62, 2.8, SLATE_REST_Z + 92], [SLATE_REST_X + 62, 2.8, SLATE_REST_Z + 92],
    [STYLUS_REST_X, 0, STYLUS_REST_Z - 8], [STYLUS_REST_X + 36, 0, STYLUS_REST_Z - 8],
    [STYLUS_REST_X, 13, STYLUS_REST_Z - 8], [STYLUS_REST_X + 36, 13, STYLUS_REST_Z - 8],
    [STYLUS_REST_X, 0, STYLUS_REST_Z + 8], [STYLUS_REST_X + 36, 0, STYLUS_REST_Z + 8],
    [STYLUS_REST_X, 13, STYLUS_REST_Z + 8], [STYLUS_REST_X + 36, 13, STYLUS_REST_Z + 8]
  ];
  var CAM_WRITE_BOUNDS = [
    [-128, 0, -95], [128, 0, -95], [-128, 0, 95], [128, 0, 95],
    [-128, PAGE_TOP_Y + 0.8, -95], [128, PAGE_TOP_Y + 0.8, -95], [-128, PAGE_TOP_Y + 0.8, 95], [128, PAGE_TOP_Y + 0.8, 95],
    [-123, PAGE_TOP_Y + 1.15, -90], [-3, PAGE_TOP_Y + 1.15, -90], [-123, PAGE_TOP_Y + 1.15, 90], [-3, PAGE_TOP_Y + 1.15, 90],
    [SLATE_REST_X - 62, 2.4, SLATE_REST_Z - 90], [SLATE_REST_X + 62, 2.4, SLATE_REST_Z - 90],
    [SLATE_REST_X - 62, 2.4, SLATE_REST_Z + 90], [SLATE_REST_X + 62, 2.4, SLATE_REST_Z + 90],
    [STYLUS_REST_X, 0, STYLUS_REST_Z - 6.5], [STYLUS_REST_X + 34, 13, STYLUS_REST_Z - 6.5],
    [STYLUS_REST_X, 0, STYLUS_REST_Z + 6.5], [STYLUS_REST_X + 34, 13, STYLUS_REST_Z + 6.5]
  ];
  var CAM_FLOW_BOUNDS = [
    [-128, 0, -95], [128, 0, -95], [-128, 0, 95], [128, 0, 95],
    [-128, PAGE_TOP_Y + 0.8, -95], [128, PAGE_TOP_Y + 0.8, -95], [-128, PAGE_TOP_Y + 0.8, 95], [128, PAGE_TOP_Y + 0.8, 95],
    [-246, PAGE_TOP_Y, -90], [-246, PAGE_TOP_Y + 15.2, -90], [-246, PAGE_TOP_Y, 90], [-246, PAGE_TOP_Y + 15.2, 90],
    [-123, PAGE_TOP_Y, -90], [-123, PAGE_TOP_Y + 15.2, 90], [-124, 125.6, -90], [-124, 125.6, 90],
    [0, 127, -90], [0, 127, 90], [-123, PAGE_TOP_Y + 1.15, -90], [-123, PAGE_TOP_Y + 1.15, 90],
    [-120, 48, -80], [-5, 48, -80], [-120, 48, 80], [-5, 48, 80],
    [STYLUS_REST_X, 0, STYLUS_REST_Z - 6.5], [STYLUS_REST_X + 34, 13, STYLUS_REST_Z - 6.5],
    [STYLUS_REST_X, 0, STYLUS_REST_Z + 6.5], [STYLUS_REST_X + 34, 13, STYLUS_REST_Z + 6.5]
  ];

  /* ================= DOM ================= */
  var stage = $('#br3dStage');
  var canvas = $('#br3dCanvas');
  var fallbackEl = $('#br3dFallback');
  var input = $('#br3dInput');
  var confirmBtn = $('#br3dConfirm');
  var inputCount = $('#br3dInputCount');
  var msgEl = $('#br3dMsg');
  var readoutEl = $('#br3dReadout');
  var chipsEl = $('#br3dChips');
  var homophonesEl = $('#br3dHomophones');
  var viewSeg = $('#br3dViewSeg');
  var viewLabel = $('#br3dViewLabel');
  var hudView = $('#br3dHudView');
  var hudViewSub = $('#br3dHudViewSub');
  var scenesEl = $('#br3dScenes');
  var playBtn = $('#br3dPlay');
  var replayBtn = $('#br3dReplay');
  var speedEl = $('#br3dSpeed');
  var modeSeg = $('#br3dModeSeg');
  var modeTip = $('#br3dModeTip');

  if (!stage || !canvas || !input || !viewSeg) return;

  /* ================= 状态 ================= */
  var view = 'reading';
  var plan = { cells: [], layout: [], notes: [], dotCount: 0, empty: true };

  var THREE = window.THREE;
  var renderer = null;
  var scene = null;
  var camera = null;
  var pageGroup = null;
  var dotsMesh = null;
  var dimplesMesh = null;
  var fallbackMode = false;

  var rafId = 0;
  var needsRender = false;
  var dragging = false;
  var lastX = 0, lastY = 0;
  var yaw = 0, phi = PHI0, zoom = 1, baseR = 420;
  var camReadR = 340, camWriteR = 480, camFlowR = 548, viewBlend = 0, camFlowMix = 0;
  /* 视角聚焦与平滑补间（点击盲文方聚焦 / 空白与双击复位） */
  var focusPos = null, focusMix = 0, focusActive = false, camTween = null;
  /* 书本平移量：以画面宽度/高度比例表示，正值表示书本向画面右/下移动；不改变旋转与缩放 */
  var panX = 0, panY = 0;
  var raycaster = null, ndcVec = null;
  /* 指针手势状态：单指/鼠标旋转与俯仰、双指捏合缩放、轻点聚焦 */
  var activePointers = {};
  var pointerCount = 0;
  var pinchStartDist = 0, pinchStartZoom = 1, pinchAnchorDone = false;
  var pinchLastMidX = 0, pinchLastMidY = 0;
  var dragStartX = 0, dragStartY = 0, dragMoved = false, tapEligible = false, dragPointerId = -1;
  var camMode = 'rotate'; /* PC 左键模式：'rotate' 旋转视角 / 'pan' 平移书本 */
  var dragMode = 'rotate'; /* 当前手势模式：鼠标左键跟随 camMode；触屏单指固定旋转 */
  var lastTapTime = 0, lastTapX = 0, lastTapY = 0;

  var flipActive = false;
  var flipFrom = 0, flipTo = 0, flipStart = 0, flipDur = 0;
  var flipFromBlend = 0, flipToBlend = 0;
  var pendingSettle = false;
  var inTick = false;

  /* 盲文板 / 盲文笔 / 完整闭环动画状态 */
  var slateGroup = null;
  var slateUpperPivot = null;
  var stylusGroup = null;
  var slateRestShadow = null;
  var stylusRestShadow = null;
  var stylusRestQuat = null;
  var tmpStylusQuat = null;
  var dotTargets = [];
  var animActions = [];
  var animTotal = 0;
  var animTime = 0;
  var animCursor = 0;
  var animPlaying = false;
  var animFinished = true;
  var animLast = 0;
  var animSpeed = 1;
  var animWriteDur = 0;
  var flowT = null;
  var flowCamFromBlend = 0;
  var flowFrontShown = false;
  var flowBackShown = false;
  var viewLocked = false;

  var tmpPos = null, tmpQuatFront = null, tmpQuatBack = null, tmpQuatDimple = null, tmpScale = null, tmpScaleDimple = null, tmpMat = null;

  /* ================= 基础工具 ================= */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function now() {
    return (window.performance && performance.now) ? performance.now() : Date.now();
  }

  function uniqueList(arr) {
    var seen = {}, out = [];
    arr.forEach(function (x) {
      if (!seen[x]) { seen[x] = 1; out.push(x); }
    });
    return out;
  }

  /* ================= 规则与版式 ================= */
  function layoutCells(cells) {
    var out = [];
    var n = Math.min(cells.length, MAX_CELLS);
    for (var i = 0; i < n; i++) {
      var col = i % COLS;
      var line = Math.floor(i / COLS);
      /* 方中心位置（以内容页左上角为基准，单位 mm） */
      var centerX = MARGIN_X + DOT_SPACING / 2 + col * CELL_PITCH;
      var centerTop = MARGIN_TOP + DOT_SPACING + line * LINE_PITCH;
      var pts = cells[i].pts.slice().sort(function (a, b) { return a - b; });
      var dots = [];
      for (var j = 0; j < pts.length; j++) {
        var d = pts[j];
        var row = (d === 1 || d === 4) ? -1 : (d === 2 || d === 5) ? 0 : 1;
        dots.push({
          d: d,
          x: centerX + (d <= 3 ? -DOT_SPACING / 2 : DOT_SPACING / 2),
          top: centerTop + row * DOT_SPACING
        });
      }
      out.push({ index: i, col: col, line: line, cell: cells[i], dots: dots });
    }
    return out;
  }

  function buildPlan(rawText) {
    var raw = String(rawText == null ? '' : rawText).replace(/\u3000/g, ' ').trim();
    if (!raw) return { empty: true, cells: [], layout: [], notes: [], dotCount: 0 };
    if (!BU || typeof BU.convert !== 'function') {
      return {
        cells: [], layout: [], notes: [], dotCount: 0,
        error: '全局转换工具 BrailleUtil 未加载，无法生成盲文。'
      };
    }

    /* 统一交给全局工具层：汉字、数字、英文字母、标点、带调/不带调拼音自动识别 */
    var res = BU.convert(raw);
    if (!res.ok) {
      return {
        cells: [], layout: [], notes: res.notes || [], dotCount: 0,
        error: res.error || '无法生成盲文。'
      };
    }
    if (res.type === 'plain') {
      return {
        needsHomophone: true, homophones: res, plain: res.plain,
        cells: [], layout: [], notes: [], dotCount: 0, error: null
      };
    }

    var notes = (res.notes || []).slice();
    if (res.type === 'toned') notes.push('拼音模式不传汉字，不触发“他/它”特殊拼写');
    var cells = [];
    var truncated = false;
    var items = res.cellItems || [];
    for (var i = 0; i < items.length; i++) {
      if (cells.length >= MAX_CELLS) { truncated = true; break; }
      var c = items[i];
      cells.push({
        pts: c.pts.slice(), role: c.role, sym: c.sym,
        special: c.special, char: c.char || '', py: c.py || '', token: c.token || ''
      });
    }

    if (truncated) {
      notes.unshift('本页最多容纳 ' + MAX_CELLS + ' 方（' + COLS + ' 列 × ' + LINES + ' 行），已截断，仅显示前 ' + cells.length + ' 方。');
    }

    var layout = layoutCells(cells);
    var dotCount = 0;
    layout.forEach(function (la) { dotCount += la.dots.length; });

    return {
      cells: cells, layout: layout, notes: notes, dotCount: dotCount,
      truncated: truncated, text: raw, error: null
    };
  }

  function cellRoleLabel(c) {
    if (!c) return '';
    if (c.role === 'initial') return '声母 ' + (c.sym || '');
    if (c.role === 'final') return '韵母 ' + (c.sym || '');
    if (c.role === 'tone') return '声调 ' + (c.sym || '');
    if (c.role === 'digit') return '数字 ' + (c.sym || '');
    if (c.role === 'letter') return '字母 ' + (c.sym || '');
    if (c.role === 'sign') return c.sym === '数字符' ? '数字号' : (c.sym || '符号');
    if (c.role === 'punct') return '标点 ' + (c.sym || c.char || '');
    return c.char || (c.py ? S.toneMark(c.py) : '');
  }

  function mirrorPoints(pts) {
    var map = { 1: 4, 2: 5, 3: 6, 4: 1, 5: 2, 6: 3 };
    return (pts || []).map(function (p) { return map[p] || p; });
  }

  /* ================= 面板渲染 ================= */
  function updateInputCount() {
    if (!inputCount) return;
    inputCount.textContent = input.value.length + ' / ' + MAX_INPUT + ' 字';
  }

  function updateMessages(p) {
    if (!msgEl) return;
    if (p && p.error) {
      msgEl.className = 'br3d-msg is-error';
      msgEl.textContent = p.error;
      return;
    }
    if (!input.value.trim()) {
      msgEl.className = 'br3d-msg';
      msgEl.textContent = '输入汉字、数字、英文字母或拼音，点击「确定生成」查看点位与书写演示。';
      return;
    }
    if (p && p.needsHomophone && p.homophones) {
      msgEl.className = 'br3d-msg is-note';
      msgEl.textContent = '找到 ' + p.homophones.count + ' 个「' + p.plain + '」的同音字，请在下方选择具体汉字。';
      return;
    }
    var parts = [];
    if (p && p.cells && p.cells.length) {
      parts.push('已生成 ' + p.cells.length + ' 方 · ' + p.dotCount + ' 个凸点');
    }
    if (p && p.notes && p.notes.length) {
      parts = parts.concat(p.notes);
    }
    if (!parts.length) {
      msgEl.className = 'br3d-msg';
      msgEl.textContent = '没有可显示的盲文点位。';
      return;
    }
    msgEl.className = 'br3d-msg' + ((p && p.notes && p.notes.length) ? ' is-note' : ' is-ok');
    msgEl.textContent = parts.join('；');
  }

  /* 不带调拼音的同音字选择列表（选中后写入输入框，由用户再次确认生成） */
  function renderHomophones(p) {
    if (!homophonesEl) return;
    if (!p || !p.needsHomophone || !p.homophones || !p.homophones.items || !p.homophones.items.length) {
      if (!homophonesEl.hidden) {
        homophonesEl.hidden = true;
        homophonesEl.innerHTML = '';
      }
      return;
    }
    var res = p.homophones;
    var html = '<div class="br3d-homo-head">「' + esc(res.plain) + '」的同音字 · ' + res.count +
      ' 个<span>选择具体汉字后点击「确定生成」</span></div><div class="br3d-homo-list">';
    res.items.forEach(function (it) {
      var title = it.ok ? ('生成「' + it.char + '」· ' + S.toneMark(it.pinyin)) : (it.error || '无法生成盲文');
      html += '<button type="button" class="br3d-homo-btn" data-homo-char="' + it.char + '"' +
        (it.ok ? '' : ' disabled') + ' title="' + esc(title) + '">' +
        '<b>' + it.char + '</b><span>' + S.toneMark(it.pinyin) + '</span></button>';
    });
    html += '</div>';
    homophonesEl.innerHTML = html;
    homophonesEl.hidden = false;
  }

  function updateReadout(p) {
    if (!readoutEl) return;
    var cells = (p && p.cells) || [];
    if (!cells.length) {
      readoutEl.hidden = true;
      readoutEl.innerHTML = '';
      readoutEl.removeAttribute('data-text');
      return;
    }
    readoutEl.setAttribute('data-text', (p && p.text) || '');
    var html = '';
    for (var i = 0; i < cells.length; i++) {
      var c = cells[i];
      var label = cellRoleLabel(c);
      html += '<span class="br3d-ro-cell" title="第 ' + (i + 1) + ' 方 · ' + esc(label) +
        ' · 点位 ' + c.pts.join(' ') + '">' + U.cellHTML(c.pts, { size: 'xs' }) + '</span>';
    }
    readoutEl.innerHTML = html;
    readoutEl.hidden = false;
  }

  /* ================= 降级：平面点阵对照 ================= */
  function renderFallback(p) {
    if (!fallbackEl) return;
    fallbackEl.hidden = false;
    if (p && p.text) fallbackEl.setAttribute('data-text', p.text);
    else fallbackEl.removeAttribute('data-text');

    if (p && p.error) {
      fallbackEl.innerHTML = '<p class="br3d-fb-tip">当前浏览器未能启用 WebGL，已切换为平面点阵对照。</p>' +
        '<p class="br3d-fb-tip is-err">' + esc(p.error) + '</p>';
      return;
    }
    if (!p || !p.layout || !p.layout.length) {
      fallbackEl.innerHTML = '<p class="br3d-fb-tip">当前浏览器未能启用 WebGL，已切换为平面点阵对照。输入文字并点击「确定生成」后将在这里显示盲文点位。</p>';
      return;
    }

    var rows = [];
    p.layout.forEach(function (la) {
      (rows[la.line] = rows[la.line] || []).push(la);
    });

    function cellHtml(la, mirror) {
      var pts = mirror ? mirrorPoints(la.cell.pts) : la.cell.pts;
      var label = cellRoleLabel(la.cell);
      return '<span class="br3d-fb-cell" title="第 ' + (la.index + 1) + ' 方 · ' +
        esc(label) + ' · 点位 ' + pts.slice().sort(function (a, b) { return a - b; }).join(' ') + '">' +
        U.cellHTML(pts, { size: 'xs' }) + '</span>';
    }

    var readHtml = rows.map(function (row) {
      return '<div class="br3d-fb-row">' + row.map(function (la) { return cellHtml(la, false); }).join('') + '</div>';
    }).join('');

    var writeHtml = rows.map(function (row) {
      return '<div class="br3d-fb-row">' + row.slice().reverse().map(function (la) {
        return cellHtml(la, true);
      }).join('') + '</div>';
    }).join('');

    fallbackEl.innerHTML =
      '<p class="br3d-fb-tip">当前浏览器未能启用 WebGL，已切换为平面点阵对照。</p>' +
      '<div class="br3d-fb-block' + (view === 'reading' ? ' is-active' : '') + '">' +
        '<div class="br3d-fb-head"><b>阅读视角 · 正面</b><span>从左往右认读</span></div>' +
        readHtml +
      '</div>' +
      '<div class="br3d-fb-block' + (view === 'writing' ? ' is-active' : '') + '">' +
        '<div class="br3d-fb-head"><b>书写视角 · 背面</b><span>镜像 · 从右往左</span></div>' +
        writeHtml +
      '</div>';
  }

  /* ================= 程序化纹理与几何辅助 ================= */
  function applyAniso(tex, max) {
    if (!tex) return tex;
    try {
      var cap = renderer && renderer.capabilities ? renderer.capabilities.getMaxAnisotropy() : 1;
      tex.anisotropy = Math.min(max || 8, cap || 1);
    } catch (e) {}
    return tex;
  }

  function makePaperTexture() {
    var size = 512;
    var cv = document.createElement('canvas');
    cv.width = cv.height = size;
    var ctx = cv.getContext('2d');
    var img = ctx.createImageData(size, size);
    for (var i = 0; i < img.data.length; i += 4) {
      var n = (Math.random() - 0.5) * 8;
      img.data[i] = Math.max(0, Math.min(255, 247 + n));
      img.data[i + 1] = Math.max(0, Math.min(255, 236 + n * 0.9));
      img.data[i + 2] = Math.max(0, Math.min(255, 214 + n * 0.75));
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    /* 暖象牙纸：细密纸浆颗粒与轻微云斑 */
    for (var m = 0; m < 18; m++) {
      var mx = Math.random() * size, my = Math.random() * size;
      var mr = 30 + Math.random() * 60;
      var gr = ctx.createRadialGradient(mx, my, 0, mx, my, mr);
      gr.addColorStop(0, Math.random() < 0.5 ? 'rgba(255,246,226,0.07)' : 'rgba(158,122,82,0.035)');
      gr.addColorStop(1, 'rgba(255,246,226,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    }
    for (var k = 0; k < 720; k++) {
      var x = Math.random() * size, y = Math.random() * size;
      var len = 6 + Math.random() * 22;
      var ang = Math.random() * Math.PI * 2;
      ctx.strokeStyle = Math.random() < 0.55 ? 'rgba(150,112,68,0.05)' : 'rgba(255,248,232,0.24)';
      ctx.lineWidth = 0.5 + Math.random() * 0.55;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(
        x + Math.cos(ang) * len * 0.5 + (Math.random() - 0.5) * 4,
        y + Math.sin(ang) * len * 0.5 + (Math.random() - 0.5) * 4,
        x + Math.cos(ang) * len,
        y + Math.sin(ang) * len
      );
      ctx.stroke();
    }
    var tex = new THREE.CanvasTexture(cv);
    if ('encoding' in tex) tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1 / 60, 1 / 60);
    applyAniso(tex, 8);
    return tex;
  }

  function makeDeskTexture() {
    var size = 512;
    var cv = document.createElement('canvas');
    cv.width = cv.height = size;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#d4b487';
    ctx.fillRect(0, 0, size, size);
    /* 暖橡木桌面：柔和木纹、细颗粒与浅色包浆 */
    for (var i = 0; i < 9000; i++) {
      var v = Math.random();
      ctx.fillStyle = v < 0.5 ? 'rgba(255,240,212,0.06)' : 'rgba(116,78,44,0.045)';
      ctx.fillRect(Math.random() * size, Math.random() * size, 1.2, 1.2);
    }
    for (var k = 0; k < 300; k++) {
      var y = Math.random() * size;
      ctx.strokeStyle = Math.random() < 0.45 ? 'rgba(255,236,204,0.055)' : 'rgba(118,78,42,0.055)';
      ctx.lineWidth = 0.5 + Math.random() * 1.3;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.33, y + (Math.random() - 0.5) * 7, size * 0.66, y + (Math.random() - 0.5) * 7, size, y + (Math.random() - 0.5) * 4);
      ctx.stroke();
    }
    /* 少量木结与暖色云斑，避免桌面过于均匀 */
    for (var kk = 0; kk < 14; kk++) {
      var kx = Math.random() * size, ky = Math.random() * size;
      var kr = 16 + Math.random() * 34;
      var kg = ctx.createRadialGradient(kx, ky, 0, kx, ky, kr);
      kg.addColorStop(0, 'rgba(120,78,40,0.08)');
      kg.addColorStop(0.55, 'rgba(140,96,54,0.035)');
      kg.addColorStop(1, 'rgba(140,96,54,0)');
      ctx.fillStyle = kg;
      ctx.fillRect(kx - kr, ky - kr, kr * 2, kr * 2);
    }
    var tex = new THREE.CanvasTexture(cv);
    if ('encoding' in tex) tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    applyAniso(tex, 4);
    return tex;
  }

  function makeCoverTexture() {
    var size = 512;
    var cv = document.createElement('canvas');
    cv.width = cv.height = size;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#6b2130';
    ctx.fillRect(0, 0, size, size);
    /* 酒红色皮革书封：云状鞣制纹理 + 细密皮孔颗粒 + 柔和斜向光泽 */
    for (var m = 0; m < 78; m++) {
      var mx = Math.random() * size, my = Math.random() * size;
      var mr = 28 + Math.random() * 88;
      var mg = ctx.createRadialGradient(mx, my, 0, mx, my, mr);
      mg.addColorStop(0, Math.random() < 0.5 ? 'rgba(255,168,142,0.065)' : 'rgba(30,6,12,0.085)');
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mg;
      ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    }
    for (var k = 0; k < 10500; k++) {
      var gx = Math.random() * size, gy = Math.random() * size;
      ctx.fillStyle = Math.random() < 0.46 ? 'rgba(255,186,156,0.06)' : 'rgba(24,5,10,0.075)';
      ctx.fillRect(gx, gy, 1.2 + Math.random() * 1.1, 1.0 + Math.random() * 0.9);
    }
    /* 细浅皮纹折线 */
    for (var t = 0; t < 600; t++) {
      var tx = Math.random() * size, ty = Math.random() * size;
      var tl = 4 + Math.random() * 12;
      var ta = Math.random() * Math.PI;
      ctx.strokeStyle = Math.random() < 0.48 ? 'rgba(255,178,148,0.05)' : 'rgba(26,6,10,0.075)';
      ctx.lineWidth = 0.5 + Math.random() * 0.65;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.quadraticCurveTo(tx + Math.cos(ta) * tl * 0.5 + 1.2, ty + Math.sin(ta) * tl * 0.5 - 1.0, tx + Math.cos(ta) * tl, ty + Math.sin(ta) * tl);
      ctx.stroke();
    }
    var sheen = ctx.createLinearGradient(0, 0, size, size);
    sheen.addColorStop(0, 'rgba(255,178,150,0.075)');
    sheen.addColorStop(0.46, 'rgba(255,255,255,0)');
    sheen.addColorStop(1, 'rgba(20,4,8,0.12)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, size, size);
    var tex = new THREE.CanvasTexture(cv);
    if ('encoding' in tex) tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1 / 110, 1 / 110);
    applyAniso(tex, 8);
    return tex;
  }

  function makeSoftShadowTexture() {
    var size = 256;
    var cv = document.createElement('canvas');
    cv.width = cv.height = size;
    var ctx = cv.getContext('2d');
    var g = ctx.createRadialGradient(size / 2, size / 2, size * 0.12, size / 2, size / 2, size * 0.5);
    g.addColorStop(0, 'rgba(28,22,14,0.42)');
    g.addColorStop(0.55, 'rgba(28,22,14,0.24)');
    g.addColorStop(0.82, 'rgba(28,22,14,0.08)');
    g.addColorStop(1, 'rgba(28,22,14,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    var tex = new THREE.CanvasTexture(cv);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  }

  function roundedSlabGeometry(w, t, d, radius, bevel) {
    var shape = new THREE.Shape();
    var hw = w / 2, hd = d / 2;
    var r = Math.min(radius, hw, hd);
    shape.moveTo(-hw + r, -hd);
    shape.lineTo(hw - r, -hd);
    shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
    shape.lineTo(hw, hd - r);
    shape.quadraticCurveTo(hw, hd, hw - r, hd);
    shape.lineTo(-hw + r, hd);
    shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
    shape.lineTo(-hw, -hd + r);
    shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
    var bev = Math.min(bevel || 0, t * 0.3);
    var geo = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.01, t - bev * 2),
      bevelEnabled: bev > 0,
      bevelThickness: bev,
      bevelSize: bev,
      bevelSegments: 3,
      curveSegments: 6,
      steps: 1
    });
    geo.rotateX(-Math.PI / 2);
    geo.computeBoundingBox();
    var bb = geo.boundingBox;
    var sx = bb.max.x - bb.min.x, sy = bb.max.y - bb.min.y, sz = bb.max.z - bb.min.z;
    geo.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, -(bb.min.z + bb.max.z) / 2);
    if (sx > 0 && sy > 0 && sz > 0) geo.scale(w / sx, t / sy, d / sz);
    geo.computeVertexNormals();
    return geo;
  }

  /* 书脊书槽：实心纸叠书芯，顶部为自然下凹的弧形书槽，正面看不再是镂空方洞 */
  function buildGutterGeometry() {
    var half = SPINE_GAP / 2;
    var topY = PAGE_TOP_Y;
    var bottomY = COVER_T + 0.04;
    var depth = 1.2;
    var shape = new THREE.Shape();
    shape.moveTo(-half, bottomY);
    shape.lineTo(-half, topY);
    shape.quadraticCurveTo(0, topY - depth * 2, half, topY);
    shape.lineTo(half, bottomY);
    shape.closePath();
    var geo = new THREE.ExtrudeGeometry(shape, {
      depth: PAGE_H - 1.2,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 2,
      curveSegments: 16,
      steps: 1
    });
    geo.translate(0, 0, -(PAGE_H - 1.2) / 2);
    geo.computeVertexNormals();
    return geo;
  }

  function makeSlateTexture() {
    var W = 1024, H = 2048;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    var sx = W / PAGE_W, sy = H / PAGE_H;
    function rr(x, y, w, h, r) {
      r = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }
    function px(xReading) { return (PAGE_W - xReading) * sx; }
    function py(yTop) { return yTop * sy; }

    /* 哑光浅绿色硬质塑料底 */
    ctx.fillStyle = '#84c447';
    ctx.fillRect(0, 0, W, H);
    for (var i = 0; i < 2600; i++) {
      ctx.fillStyle = Math.random() < 0.5 ? 'rgba(240,255,210,0.07)' : 'rgba(38,78,14,0.06)';
      ctx.fillRect(Math.random() * W, Math.random() * H, 1.6, 1.6);
    }

    /* 外框与侧边卡槽装饰 */
    ctx.strokeStyle = 'rgba(236,255,204,0.50)';
    ctx.lineWidth = 1.0 * sx;
    rr(2.6 * sx, 2.6 * sy, (PAGE_W - 5.2) * sx, (PAGE_H - 5.2) * sy, 4.0 * sx);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(40,82,16,0.46)';
    ctx.lineWidth = 1.1 * sx;
    rr(4.4 * sx, 4.4 * sy, (PAGE_W - 8.8) * sx, (PAGE_H - 8.8) * sy, 3.2 * sx);
    ctx.stroke();
    ctx.fillStyle = 'rgba(72,132,34,0.20)';
    rr(6.2 * sx, 6.2 * sy, (PAGE_W - 12.4) * sx, (PAGE_H - 12.4) * sy, 2.4 * sx);
    ctx.fill();

    /* 定位卡扣槽口与角部螺钉标记 */
    [-52, 0, 52].forEach(function (zLocal) {
      var ySlot = py(PAGE_H / 2 + zLocal);
      [12.5, PAGE_W - 12.5].forEach(function (xReading) {
        var xSlot = px(xReading);
        ctx.fillStyle = 'rgba(42,84,18,0.42)';
        rr(xSlot - 1.7 * sx, ySlot - 3.6 * sy, 3.4 * sx, 7.2 * sy, 1.2 * sx);
        ctx.fill();
        ctx.strokeStyle = 'rgba(220,250,180,0.34)';
        ctx.lineWidth = 0.35 * sx;
        rr(xSlot - 1.35 * sx, ySlot - 3.25 * sy, 2.7 * sx, 6.5 * sy, 1.0 * sx);
        ctx.stroke();
      });
    });
    [[8.5, 9.5], [111.5, 9.5], [8.5, 170.5], [111.5, 170.5]].forEach(function (pt) {
      var cx = px(pt[0]), cy = py(pt[1]);
      ctx.fillStyle = 'rgba(52,98,22,0.55)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 1.55 * sx, 1.55 * sy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(160,214,104,0.75)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 0.78 * sx, 0.78 * sy, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    /* 16×14 个方形盲文格孔：格孔内保留绿色桥，孔位与点位严格对齐 */
    var holesOuter = [], holesInner = [];
    for (var line = 0; line < LINES; line++) {
      for (var col = 0; col < COLS; col++) {
        var cellCenterX = MARGIN_X + DOT_SPACING / 2 + col * CELL_PITCH;
        var cellCenterTop = MARGIN_TOP + DOT_SPACING + line * LINE_PITCH;
        var ccx = px(cellCenterX), ccy = py(cellCenterTop);
        var cw = 5.5, ch = 7.6;
        /* 方形格孔凹槽 */
        ctx.fillStyle = 'rgba(30,66,10,0.30)';
        rr(ccx - cw * sx / 2 - 0.45 * sx, ccy - ch * sy / 2 - 0.45 * sy, (cw + 0.9) * sx, (ch + 0.9) * sy, 1.5 * sx);
        ctx.fill();
        ctx.fillStyle = '#5f9f2d';
        rr(ccx - cw * sx / 2, ccy - ch * sy / 2, cw * sx, ch * sy, 1.25 * sx);
        ctx.fill();
        ctx.strokeStyle = 'rgba(28,62,10,0.55)';
        ctx.lineWidth = 0.38 * sx;
        rr(ccx - cw * sx / 2, ccy - ch * sy / 2, cw * sx, ch * sy, 1.25 * sx);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(200,240,150,0.26)';
        ctx.lineWidth = 0.3 * sx;
        rr(ccx - (cw / 2 - 0.3) * sx, ccy - (ch / 2 - 0.3) * sy, (cw - 0.6) * sx, (ch - 0.6) * sy, 1.05 * sx);
        ctx.stroke();

        /* 单方 1→6 点位桥孔：左列 1/2/3，右列 4/5/6 */
        for (var d = 1; d <= 6; d++) {
          var rowIdx = (d === 1 || d === 4) ? 0 : (d === 2 || d === 5) ? 1 : 2;
          var xr = MARGIN_X + (d > 3 ? DOT_SPACING : 0) + col * CELL_PITCH;
          var yr = MARGIN_TOP + rowIdx * DOT_SPACING + line * LINE_PITCH;
          holesOuter.push({ x: px(xr), y: py(yr) });
          holesInner.push({ x: px(xr), y: py(yr) });
        }
      }
    }
    /* 方形点位孔（圆角方孔）：与凸点一一对齐，孔间留细桥 */
    var holeW = 2.0, holeH = 2.2, holeR = 0.58;
    var rimW = 2.28, rimH = 2.46, rimR = 0.70;
    ctx.fillStyle = 'rgba(26,56,10,0.90)';
    for (var a = 0; a < holesOuter.length; a++) {
      rr(holesOuter[a].x - rimW * sx / 2, holesOuter[a].y - rimH * sy / 2, rimW * sx, rimH * sy, rimR * sx);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(182,228,130,0.30)';
    ctx.lineWidth = 0.28 * sx;
    for (var b = 0; b < holesOuter.length; b++) {
      rr(holesOuter[b].x - (rimW / 2 - 0.16) * sx, holesOuter[b].y - (rimH / 2 - 0.16) * sy,
        (rimW - 0.32) * sx, (rimH - 0.32) * sy, (rimR - 0.16) * sx);
      ctx.stroke();
    }
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    for (var c = 0; c < holesInner.length; c++) {
      rr(holesInner[c].x - holeW * sx / 2, holesInner[c].y - holeH * sy / 2, holeW * sx, holeH * sy, holeR * sx);
      ctx.fill();
    }
    ctx.restore();

    var tex = new THREE.CanvasTexture(cv);
    if ('encoding' in tex) tex.encoding = THREE.sRGBEncoding;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    applyAniso(tex, 8);
    return tex;
  }

  /* 书写面凹点贴花纹理：深色凹坑 + 左上内阴影、右下内高光，呈现向下凹入的扎点坑 */
  function makeDimpleTexture() {
    var S = 128;
    var cv = document.createElement('canvas');
    cv.width = S; cv.height = S;
    var ctx = cv.getContext('2d');
    var cx = S / 2, cy = S / 2, R = 60;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();
    var g = ctx.createRadialGradient(cx - 4, cy - 4, 1, cx, cy, R);
    g.addColorStop(0, '#1b0c04');
    g.addColorStop(0.46, '#371a09');
    g.addColorStop(0.78, '#6a3918');
    g.addColorStop(0.93, '#86502a');
    g.addColorStop(1, '#4d2911');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    /* 左上内壁阴影、右下内壁受光，强化向下凹陷的立体感 */
    var lin = ctx.createLinearGradient(cx - R * 0.85, cy - R * 0.85, cx + R * 0.85, cy + R * 0.85);
    lin.addColorStop(0, 'rgba(4, 2, 0, 0.72)');
    lin.addColorStop(0.42, 'rgba(16, 7, 2, 0.16)');
    lin.addColorStop(1, 'rgba(255, 224, 178, 0.42)');
    ctx.fillStyle = lin;
    ctx.fillRect(0, 0, S, S);
    ctx.restore();
    /* 坑口内缘暗环 */
    ctx.beginPath();
    ctx.arc(cx, cy, R - 1, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(34, 16, 6, 0.88)';
    ctx.lineWidth = 4.5;
    ctx.stroke();
    /* 左上内缘阴影 + 右下外唇受光，避免圆形贴花被误读为凸起 */
    ctx.beginPath();
    ctx.arc(cx, cy, R - 1.2, Math.PI * 0.92, Math.PI * 1.58);
    ctx.strokeStyle = 'rgba(12, 5, 1, 0.78)';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, R + 1.6, Math.PI * 0.04, Math.PI * 0.56);
    ctx.strokeStyle = 'rgba(255, 241, 216, 0.58)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, R + 1.4, Math.PI * 0.95, Math.PI * 1.52);
    ctx.strokeStyle = 'rgba(76, 44, 20, 0.55)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    var tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 1;
    return tex;
  }

  /* 下板（承托底板）纹理：平整哑光浅绿塑料，无通孔；每方 6 个圆形凹坑与点位严格对齐 */
  function makeSlateBaseTexture() {
    var W = 1024, H = 2048;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    var sx = W / PAGE_W, sy = H / PAGE_H;
    function rr(x, y, w, h, r) {
      r = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }
    function px(xReading) { return (PAGE_W - xReading) * sx; }
    function py(yTop) { return yTop * sy; }

    /* 哑光浅绿色硬质塑料底（完全不透明，无通孔） */
    ctx.fillStyle = '#84c447';
    ctx.fillRect(0, 0, W, H);
    for (var i = 0; i < 2600; i++) {
      ctx.fillStyle = Math.random() < 0.5 ? 'rgba(240,255,210,0.07)' : 'rgba(38,78,14,0.06)';
      ctx.fillRect(Math.random() * W, Math.random() * H, 1.6, 1.6);
    }

    /* 外框与侧边卡槽装饰 */
    ctx.strokeStyle = 'rgba(236,255,204,0.50)';
    ctx.lineWidth = 1.0 * sx;
    rr(2.6 * sx, 2.6 * sy, (PAGE_W - 5.2) * sx, (PAGE_H - 5.2) * sy, 4.0 * sx);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(40,82,16,0.46)';
    ctx.lineWidth = 1.1 * sx;
    rr(4.4 * sx, 4.4 * sy, (PAGE_W - 8.8) * sx, (PAGE_H - 8.8) * sy, 3.2 * sx);
    ctx.stroke();
    ctx.fillStyle = 'rgba(72,132,34,0.20)';
    rr(6.2 * sx, 6.2 * sy, (PAGE_W - 12.4) * sx, (PAGE_H - 12.4) * sy, 2.4 * sx);
    ctx.fill();

    /* 定位卡扣槽口与角部螺钉标记 */
    [-52, 0, 52].forEach(function (zLocal) {
      var ySlot = py(PAGE_H / 2 + zLocal);
      [12.5, PAGE_W - 12.5].forEach(function (xReading) {
        var xSlot = px(xReading);
        ctx.fillStyle = 'rgba(42,84,18,0.42)';
        rr(xSlot - 1.7 * sx, ySlot - 3.6 * sy, 3.4 * sx, 7.2 * sy, 1.2 * sx);
        ctx.fill();
        ctx.strokeStyle = 'rgba(220,250,180,0.34)';
        ctx.lineWidth = 0.35 * sx;
        rr(xSlot - 1.35 * sx, ySlot - 3.25 * sy, 2.7 * sx, 6.5 * sy, 1.0 * sx);
        ctx.stroke();
      });
    });
    [[8.5, 9.5], [111.5, 9.5], [8.5, 170.5], [111.5, 170.5]].forEach(function (pt) {
      var cx = px(pt[0]), cy = py(pt[1]);
      ctx.fillStyle = 'rgba(52,98,22,0.55)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 1.55 * sx, 1.55 * sy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(160,214,104,0.75)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 0.78 * sx, 0.78 * sy, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    /* 16×14 个方格浅凹槽与单方 6 个压点凹坑：与上板格孔及盲文点位坐标严格一致 */
    for (var line = 0; line < LINES; line++) {
      for (var col = 0; col < COLS; col++) {
        var cellCenterX = MARGIN_X + DOT_SPACING / 2 + col * CELL_PITCH;
        var cellCenterTop = MARGIN_TOP + DOT_SPACING + line * LINE_PITCH;
        var ccx = px(cellCenterX), ccy = py(cellCenterTop);
        var cw = 5.5, ch = 7.6;

        /* 方格浅凹槽：实心塑料，仅有高低明暗变化 */
        ctx.fillStyle = 'rgba(34,70,12,0.22)';
        rr(ccx - (cw / 2 + 0.5) * sx, ccy - (ch / 2 + 0.5) * sy, (cw + 1.0) * sx, (ch + 1.0) * sy, 1.5 * sx);
        ctx.fill();
        ctx.fillStyle = '#7dbe41';
        rr(ccx - cw * sx / 2, ccy - ch * sy / 2, cw * sx, ch * sy, 1.25 * sx);
        ctx.fill();
        ctx.strokeStyle = 'rgba(30,66,10,0.42)';
        ctx.lineWidth = 0.34 * sx;
        rr(ccx - cw * sx / 2, ccy - ch * sy / 2, cw * sx, ch * sy, 1.25 * sx);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(208,244,162,0.24)';
        ctx.lineWidth = 0.28 * sx;
        rr(ccx - (cw / 2 - 0.28) * sx, ccy - (ch / 2 - 0.28) * sy, (cw - 0.56) * sx, (ch - 0.56) * sy, 1.05 * sx);
        ctx.stroke();

        /* 单方 1→6 压点凹坑：左列 1/2/3，右列 4/5/6 */
        for (var d = 1; d <= 6; d++) {
          var rowIdx = (d === 1 || d === 4) ? 0 : (d === 2 || d === 5) ? 1 : 2;
          var xr = MARGIN_X + (d > 3 ? DOT_SPACING : 0) + col * CELL_PITCH;
          var yr = MARGIN_TOP + rowIdx * DOT_SPACING + line * LINE_PITCH;
          var cx = px(xr), cy = py(yr);
          var rad = 1.06 * sx;
          var grad = ctx.createRadialGradient(cx - 0.28 * sx, cy - 0.28 * sy, 0.1 * sx, cx, cy, rad);
          grad.addColorStop(0, 'rgba(42,84,16,0.92)');
          grad.addColorStop(0.62, 'rgba(64,112,28,0.72)');
          grad.addColorStop(1, 'rgba(166,214,112,0.46)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(216,248,172,0.32)';
          ctx.lineWidth = 0.26 * sx;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, -0.25, Math.PI * 1.05);
          ctx.stroke();
        }
      }
    }

    var tex = new THREE.CanvasTexture(cv);
    if ('encoding' in tex) tex.encoding = THREE.sRGBEncoding;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 1;
    return tex;
  }

  function buildStylus() {
    var g = new THREE.Group();
    var greenMat = new THREE.MeshStandardMaterial({ color: 0x84c447, roughness: 0.52, metalness: 0.02 });
    var greenDark = new THREE.MeshStandardMaterial({ color: 0x6ea436, roughness: 0.56, metalness: 0.02 });
    var metalMat = new THREE.MeshStandardMaterial({ color: 0x4a4f54, roughness: 0.28, metalness: 0.86 });
    var goldMat = new THREE.MeshStandardMaterial({ color: 0xc7a25b, roughness: 0.34, metalness: 0.72 });
    /* 细长尖锐金属针：尖端 y=0，向上到 y=16 */
    var needle = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.10, 16, 20, 1), metalMat);
    needle.position.y = 8;
    g.add(needle);
    /* 针座金属环 */
    var ferrule = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.0, 2.0, 20, 1), metalMat);
    ferrule.position.y = 15.4;
    g.add(ferrule);
    /* 短圆柱笔身：y 16..30，与握柄同为浅绿色塑料 */
    var body = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 1.95, 14, 28, 1), greenMat);
    body.position.y = 23;
    g.add(body);
    /* 笔身防滑环与细金圈 */
    [18.4, 20.6, 22.8, 25.0, 27.2].forEach(function (yy, idx) {
      var rr = 2.68 - idx * 0.11;
      var ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.12, 8, 28), greenDark);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = yy;
      g.add(ring);
    });
    var trim = new THREE.Mesh(new THREE.TorusGeometry(2.76, 0.10, 8, 32), goldMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 16.3;
    g.add(trim);
    /* 颈部衔接 */
    var collar = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.0, 2.6, 28, 1), greenMat);
    collar.position.y = 30.0;
    g.add(collar);
    var collarTrim = new THREE.Mesh(new THREE.TorusGeometry(3.56, 0.11, 8, 32), goldMat);
    collarTrim.rotation.x = Math.PI / 2;
    collarTrim.position.y = 30.9;
    g.add(collarTrim);
    /* 圆润蘑菇头握柄：扁圆伞状凸起 */
    var capGeo = new THREE.SphereGeometry(6.4, 28, 18);
    capGeo.scale(1, 0.56, 1);
    var cap = new THREE.Mesh(capGeo, greenMat);
    cap.position.y = 32.1;
    g.add(cap);
    var capTop = new THREE.Mesh(new THREE.SphereGeometry(2.3, 20, 12), greenDark);
    capTop.scale.set(1, 0.28, 1);
    capTop.position.y = 35.68;
    g.add(capTop);
    g.visible = false;
    return g;
  }

  /* ================= Three.js 场景 ================= */
  function computeBaseR(aspect) {
    var half = Math.tan((FOV * Math.PI / 180) / 2);
    var a = aspect > 0.55 ? aspect : 0.55;
    /* 封面半宽 128 mm、半深 95 mm；近边在透视下会被放大，需按近边留出边距 */
    var nearShift = 95 * Math.sin(PHI0) - 2 * Math.cos(PHI0);
    var needW = (128 * 1.08) / (half * a) + nearShift;
    var needH = (80 * 1.1) / half + 95 * Math.sin(PHI0);
    return Math.max(220, Math.min(950, Math.max(needW, needH)));
  }

  function computeBoundsR(bounds, target, aspect) {
    var half = Math.tan((FOV * Math.PI / 180) / 2);
    var a = aspect > 0.55 ? aspect : 0.55;
    var cf = Math.cos(PHI0), sf = Math.sin(PHI0);
    var tx = target.x, ty = target.y, tz = target.z;
    var best = 0;
    for (var i = 0; i < bounds.length; i++) {
      var p = bounds[i];
      var dx = p[0] - tx, dy = p[1] - ty, dz = p[2] - tz;
      var depthOffset = -dy * cf - dz * sf;
      var sx = dx;
      var sy = dy * sf - dz * cf;
      var needX = Math.abs(sx) * CAM_WRITE_MARGIN / (half * a) - depthOffset;
      var needY = Math.abs(sy) * CAM_WRITE_MARGIN / half - depthOffset;
      if (needX > best) best = needX;
      if (needY > best) best = needY;
    }
    return Math.max(320, Math.min(1250, best));
  }

  function clampPitch(v) {
    if (v < PHI_MIN) return PHI_MIN;
    if (v > PHI_MAX) return PHI_MAX;
    return v;
  }

  /* 相机位于书本/盲文板/笔所在区域上方时的安全高度：区域内抬升到书页之上，区域外平滑降回桌面之上 */
  function safeCamMinY(x, z) {
    var dx = x < -250 ? (-250 - x) : (x > 270 ? (x - 270) : 0);
    var dz = z < -115 ? (-115 - z) : (z > 140 ? (z - 140) : 0);
    var d = Math.sqrt(dx * dx + dz * dz);
    var t = d >= 90 ? 1 : easeSmooth(d / 90);
    return CAM_OVER_SCENE_Y + (CAM_MIN_Y - CAM_OVER_SCENE_Y) * t;
  }

  /* 当前视角（阅读/书写/流程 + 聚焦混合）对应的基准距离 */
  function effectiveBaseRadius() {
    var b = viewBlend;
    var wr = camWriteR + (camFlowR - camWriteR) * camFlowMix;
    var rb = camReadR + (wr - camReadR) * b;
    if (focusPos && focusMix > 0) {
      var f = easeSmooth(focusMix);
      rb = rb + (FOCUS_DIST - rb) * f;
    }
    return rb > 1 ? rb : 1;
  }

  /* 缩放范围：最远保持 2x，最近距离按 MIN_CAM_DIST 动态限制，可拉近到单方点位级别 */
  function clampZoomValue(z) {
    var minZ = MIN_CAM_DIST / effectiveBaseRadius();
    if (minZ > MAX_ZOOM) minZ = MAX_ZOOM;
    if (z < minZ) z = minZ;
    if (z > MAX_ZOOM) z = MAX_ZOOM;
    return z;
  }

  /* 立即清除聚焦与平移（进入完整流程 / 切换视角时使用，不重置用户原有 yaw/phi/zoom） */
  function clearFocusImmediate() {
    camTween = null;
    focusMix = 0;
    focusActive = false;
    panX = 0;
    panY = 0;
    if (focusPos) focusPos.set(0, TARGET_Y, 0);
  }

  var panEdgeList = [
    [0, 1], [2, 3], [4, 5], [6, 7],
    [0, 2], [1, 3], [4, 6], [5, 7],
    [0, 4], [1, 5], [2, 6], [3, 7]
  ];
  var panCornerX = [0, 0, 0, 0, 0, 0, 0, 0];
  var panCornerY = [0, 0, 0, 0, 0, 0, 0, 0];
  var panCornerZ = [0, 0, 0, 0, 0, 0, 0, 0];

  function getPanBounds() {
    if (flowT || animPlaying || viewLocked) return CAM_FLOW_BOUNDS;
    if (view === 'writing') return CAM_WRITE_BOUNDS;
    return CAM_READ_BOUNDS;
  }

  /*
   * 动态平移边界：按当前缩放/视角计算书写/阅读内容外接盒在相机空间中的实际边缘，
   * 限制各方向平移使书本边缘最多抵达画布中线（相机正前方平面 cx=0 / cy=0）。
   * 边界直接由实际几何尺寸与当前相机距离决定：放大时外接盒变大、可平移距离同步变大，
   * 缩小时同步变小；近平面裁剪处理放大到单方级别时部分角点位于相机后方的情况。
   */
  function clampPanDynamic(px, py, pz, cp, sp, syaw, cyaw, r) {
    var bounds = getPanBounds();
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
    var i, p;
    for (i = 0; i < bounds.length; i++) {
      p = bounds[i];
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1];
      if (p[1] > maxY) maxY = p[1];
      if (p[2] < minZ) minZ = p[2];
      if (p[2] > maxZ) maxZ = p[2];
    }
    var rx = cyaw, rz = -syaw;
    var ux = -cp * syaw, uy = sp, uz = -cp * cyaw;
    var fx = -sp * syaw, fy = -cp, fz = -sp * cyaw;
    for (i = 0; i < 8; i++) {
      var qx = (i & 1) ? maxX : minX;
      var qy = (i & 2) ? maxY : minY;
      var qz = (i & 4) ? maxZ : minZ;
      var vx = qx - px, vy = qy - py, vz = qz - pz;
      panCornerX[i] = vx * rx + vz * rz;
      panCornerY[i] = vx * ux + vy * uy + vz * uz;
      panCornerZ[i] = vx * fx + vy * fy + vz * fz;
    }
    var NEAR = 0.5;
    var minCx = 1e9, maxCx = -1e9, minCy = 1e9, maxCy = -1e9, count = 0;
    for (i = 0; i < 8; i++) {
      if (panCornerZ[i] > NEAR) {
        var cxv = panCornerX[i], cyv = panCornerY[i];
        if (cxv < minCx) minCx = cxv;
        if (cxv > maxCx) maxCx = cxv;
        if (cyv < minCy) minCy = cyv;
        if (cyv > maxCy) maxCy = cyv;
        count++;
      }
    }
    for (i = 0; i < panEdgeList.length; i++) {
      var a = panEdgeList[i][0], b = panEdgeList[i][1];
      var za = panCornerZ[a], zb = panCornerZ[b];
      if ((za - NEAR) * (zb - NEAR) >= 0) continue;
      var t = (NEAR - za) / (zb - za);
      var icx = panCornerX[a] + (panCornerX[b] - panCornerX[a]) * t;
      var icy = panCornerY[a] + (panCornerY[b] - panCornerY[a]) * t;
      if (icx < minCx) minCx = icx;
      if (icx > maxCx) maxCx = icx;
      if (icy < minCy) minCy = icy;
      if (icy > maxCy) maxCy = icy;
      count++;
    }
    if (!count || !isFinite(minCx) || !isFinite(maxCx) || !isFinite(minCy) || !isFinite(maxCy)) {
      if (panX < -0.5) panX = -0.5; else if (panX > 0.5) panX = 0.5;
      if (panY < -0.5) panY = -0.5; else if (panY > 0.5) panY = 0.5;
      return;
    }
    var aspect = camera.aspect || 1.6;
    var visH = 2 * r * HALF_TAN;
    var visW = visH * aspect;
    /* 向右拖：最左边缘抵达画布中线；向左拖：最右边缘抵达中线 */
    var maxPanX = -minCx / visW;
    var minPanX = -maxCx / visW;
    /* 向下拖：最上边缘抵达画布中线；向上拖：最下边缘抵达中线 */
    var maxPanY = maxCy / visH;
    var minPanY = minCy / visH;
    if (maxPanX < 0) maxPanX = 0;
    if (minPanX > 0) minPanX = 0;
    if (maxPanY < 0) maxPanY = 0;
    if (minPanY > 0) minPanY = 0;
    if (maxPanX > PAN_RANGE_GUARD) maxPanX = PAN_RANGE_GUARD;
    if (minPanX < -PAN_RANGE_GUARD) minPanX = -PAN_RANGE_GUARD;
    if (maxPanY > PAN_RANGE_GUARD) maxPanY = PAN_RANGE_GUARD;
    if (minPanY < -PAN_RANGE_GUARD) minPanY = -PAN_RANGE_GUARD;
    if (panX < minPanX) panX = minPanX;
    else if (panX > maxPanX) panX = maxPanX;
    if (panY < minPanY) panY = minPanY;
    else if (panY > maxPanY) panY = maxPanY;
  }

  function applyCamera() {
    if (!camera) return;
    var b = viewBlend;
    var wtx = CAM_WRITE_TARGET.x + (CAM_FLOW_TARGET.x - CAM_WRITE_TARGET.x) * camFlowMix;
    var wtz = CAM_WRITE_TARGET.z + (CAM_FLOW_TARGET.z - CAM_WRITE_TARGET.z) * camFlowMix;
    var wr = camWriteR + (camFlowR - camWriteR) * camFlowMix;
    var baseTx = CAM_READ_TARGET.x + (wtx - CAM_READ_TARGET.x) * b;
    var baseTz = CAM_READ_TARGET.z + (wtz - CAM_READ_TARGET.z) * b;
    var tx = baseTx, ty = TARGET_Y, tz = baseTz;
    var rb = camReadR + (wr - camReadR) * b;
    if (focusPos && focusMix > 0) {
      var fm = easeSmooth(focusMix);
      tx = baseTx + (focusPos.x - baseTx) * fm;
      ty = TARGET_Y + (focusPos.y - TARGET_Y) * fm;
      tz = baseTz + (focusPos.z - baseTz) * fm;
      rb = rb + (FOCUS_DIST - rb) * fm;
    }
    var r = rb * zoom;
    if (r < MIN_CAM_DIST) r = MIN_CAM_DIST;
    var sp = Math.sin(phi), cp = Math.cos(phi);
    var syaw = Math.sin(yaw), cyaw = Math.cos(yaw);
    var px = tx + r * sp * syaw;
    var py = ty + r * cp;
    var pz = tz + r * sp * cyaw;
    var floorY = safeCamMinY(px, pz);
    if (py < floorY) py = floorY;

    /* 左右/上下平移：按当前缩放动态限制边界后，沿相机右轴与上轴整体平移相机与目标，不改变朝向、俯仰与距离 */
    clampPanDynamic(px, py, pz, cp, sp, syaw, cyaw, r);
    if (panX !== 0 || panY !== 0) {
      var rx = cyaw, rz = -syaw;
      var ux = -cp * syaw, uy = sp, uz = -cp * cyaw;
      var visH = 2 * r * HALF_TAN;
      var visW = visH * (camera.aspect || 1.6);
      var offR = -panX * visW;
      var offU = panY * visH;
      var ox = rx * offR + ux * offU;
      var oy = uy * offU;
      var oz = rz * offR + uz * offU;
      tx += ox; ty += oy; tz += oz;
      px += ox; py += oy; pz += oz;
      var floorY2 = safeCamMinY(px, pz);
      if (py < floorY2) py = floorY2;
    }
    camera.position.set(px, py, pz);
    camera.lookAt(tx, ty, tz);
  }

  function updateCamTween() {
    if (!camTween) return;
    var c = camTween;
    var t = (now() - c.start) / c.dur;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    var e = easeSmooth(t);
    focusMix = c.fromMix + (c.toMix - c.fromMix) * e;
    if (focusPos && c.toFocus) focusPos.lerpVectors(c.fromFocus, c.toFocus, e);
    if (c.manageZoom) zoom = c.fromZoom + (c.toZoom - c.fromZoom) * e;
    if (c.managePan) {
      panX = c.fromPanX + (c.toPanX - c.fromPanX) * e;
      panY = c.fromPanY + (c.toPanY - c.fromPanY) * e;
    }
    if (c.hasRot) {
      yaw = c.fromYaw + (c.toYaw - c.fromYaw) * e;
      phi = clampPitch(c.fromPhi + (c.toPhi - c.fromPhi) * e);
    }
    needsRender = true;
    if (t >= 1) {
      focusMix = c.toMix;
      if (focusPos && c.toFocus) focusPos.copy(c.toFocus);
      if (c.hasRot) {
        yaw = c.toYaw;
        phi = clampPitch(c.toPhi);
      }
      if (c.managePan) {
        panX = c.toPanX;
        panY = c.toPanY;
      }
      if (c.toMix <= 0.001) {
        focusMix = 0;
        focusActive = false;
      }
      zoom = clampZoomValue(zoom);
      camTween = null;
    }
  }

  /* 点击盲文方：平滑聚焦到该方；点击空白或双击：平滑复位到默认完整书本视角 */
  function focusCellAt(x, y, z) {
    if (!focusPos || !THREE) return;
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      camTween = null;
      focusPos.set(x, y, z);
      focusMix = 1;
      focusActive = true;
      zoom = 1;
      panX = 0; panY = 0;
      applyCamera();
      invalidate();
      return;
    }
    var fromFocus = focusMix > 0.001 ? focusPos.clone() : new THREE.Vector3(x, y, z);
    camTween = {
      start: now(), dur: 560,
      fromMix: focusMix, toMix: 1,
      fromFocus: fromFocus, toFocus: new THREE.Vector3(x, y, z),
      manageZoom: true, fromZoom: zoom, toZoom: 1,
      managePan: true, fromPanX: panX, toPanX: 0, fromPanY: panY, toPanY: 0,
      hasRot: false, fromYaw: yaw, toYaw: yaw, fromPhi: phi, toPhi: phi
    };
    focusPos.copy(fromFocus);
    focusActive = true;
    invalidate();
  }

  /* 平滑回到默认正常视角：复位俯仰/水平角、缩放、平移与聚焦，不触碰点位与播放进度 */
  function startCameraResetTween(dur) {
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !focusPos) {
      clearFocusImmediate();
      yaw = 0; phi = PHI0; zoom = 1;
      applyCamera();
      invalidate();
      return;
    }
    camTween = {
      start: now(), dur: dur || 480,
      fromMix: focusMix, toMix: 0,
      fromFocus: focusPos.clone(), toFocus: null,
      manageZoom: true, fromZoom: zoom, toZoom: 1,
      managePan: true, fromPanX: panX, toPanX: 0, fromPanY: panY, toPanY: 0,
      hasRot: true, fromYaw: yaw, toYaw: 0, fromPhi: phi, toPhi: PHI0
    };
    focusActive = false;
    invalidate();
  }

  function resetViewCamera(smooth) {
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!smooth || reduced) {
      clearFocusImmediate();
      yaw = 0; phi = PHI0; zoom = 1;
      applyCamera();
      invalidate();
      return;
    }
    var fromFocus = focusPos ? focusPos.clone() : new THREE.Vector3(0, TARGET_Y, 0);
    camTween = {
      start: now(), dur: 480,
      fromMix: focusMix, toMix: 0,
      fromFocus: fromFocus, toFocus: null,
      manageZoom: true, fromZoom: zoom, toZoom: 1,
      managePan: true, fromPanX: panX, toPanX: 0, fromPanY: panY, toPanY: 0,
      hasRot: true, fromYaw: yaw, toYaw: 0, fromPhi: phi, toPhi: PHI0
    };
    focusActive = false;
    invalidate();
  }

  function resize() {
    if (!renderer || !camera) return;
    var w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    camReadR = computeBoundsR(CAM_READ_BOUNDS, CAM_READ_TARGET, camera.aspect);
    camWriteR = computeBoundsR(CAM_WRITE_BOUNDS, CAM_WRITE_TARGET, camera.aspect);
    camFlowR = computeBoundsR(CAM_FLOW_BOUNDS, CAM_FLOW_TARGET, camera.aspect);
    baseR = camReadR;
    applyCamera();
    invalidate();
  }

  function invalidate() {
    needsRender = true;
    if (!renderer || fallbackMode || document.hidden) return;
    if (!rafId && !inTick) rafId = window.requestAnimationFrame(tick);
  }

  function updatePropShadows() {
    if (slateRestShadow) {
      var sv = !!(slateGroup && slateGroup.visible);
      slateRestShadow.visible = sv;
      if (sv) {
        slateRestShadow.position.x = slateGroup.position.x + 2;
        slateRestShadow.position.z = slateGroup.position.z + 2;
      }
    }
    if (stylusRestShadow) {
      var tv = !!(stylusGroup && stylusGroup.visible);
      stylusRestShadow.visible = tv;
      if (tv) {
        stylusRestShadow.position.x = stylusGroup.position.x + 2;
        stylusRestShadow.position.z = stylusGroup.position.z + 2;
      }
    }
  }

  function tick() {
    rafId = 0;
    if (!renderer || fallbackMode) { needsRender = false; return; }
    inTick = true;
    if (flipActive) {
      var t = (now() - flipStart) / flipDur;
      if (t < 0) t = 0;
      if (t > 1) t = 1;
      var e = t * t * (3 - 2 * t);
      pageGroup.rotation.z = flipFrom + (flipTo - flipFrom) * e;
      pageGroup.position.y = LEAF_CENTER_Y;
      viewBlend = flipFromBlend + (flipToBlend - flipFromBlend) * e;
      applyCamera();
      needsRender = true;
      if (t >= 1) {
        pageGroup.rotation.z = flipTo;
        pageGroup.position.y = LEAF_CENTER_Y;
        viewBlend = flipToBlend;
        applyCamera();
        flipActive = false;
        if (pendingSettle) {
          pendingSettle = false;
          applyViewSettled();
        }
      }
    }
    if (camTween) updateCamTween();
    if (animPlaying) updateWritingAnim();
    if (renderer && camera) applyCamera();
    if (needsRender) {
      updatePropShadows();
      renderer.render(scene, camera);
      needsRender = false;
    }
    inTick = false;
    if ((flipActive || animPlaying || camTween) && !rafId) {
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function webglSupported() {
    try {
      if (!window.WebGLRenderingContext) return false;
      var test = document.createElement('canvas');
      var gl = test.getContext('webgl') || test.getContext('experimental-webgl');
      return !!gl;
    } catch (e) {
      return false;
    }
  }

  function initScene() {
    if (!THREE || !webglSupported()) return false;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance'
      });
      if (!renderer || (renderer.getContext && !renderer.getContext())) throw new Error('WebGL unavailable');
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setClearColor(0x000000, 0);
      if ('outputEncoding' in renderer) renderer.outputEncoding = THREE.sRGBEncoding;
      if ('toneMapping' in renderer) {
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.04;
      }

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(FOV, 1.6, 1, 4200);
      focusPos = new THREE.Vector3(0, TARGET_Y, 0);

      /* 正常质感光照：主光 + 冷暖补光 + 柔和轮廓光，突出纸面与凸点明暗 */
      scene.add(new THREE.HemisphereLight(0xffffff, 0x8e8572, 0.38));
      var key = new THREE.DirectionalLight(0xfff3e0, 0.72);
      key.position.set(260, 380, 180);
      scene.add(key);
      var fill = new THREE.DirectionalLight(0xdde9ff, 0.12);
      fill.position.set(-240, 180, -160);
      scene.add(fill);
      var rim = new THREE.DirectionalLight(0xffe9c8, 0.15);
      rim.position.set(-160, 250, -240);
      scene.add(rim);

      /* 桌面 */
      var deskTex = makeDeskTexture();
      var desk = new THREE.Mesh(
        new THREE.PlaneGeometry(1400, 1200),
        new THREE.MeshStandardMaterial({ color: 0xffffff, map: deskTex, roughness: 0.94, metalness: 0 })
      );
      desk.rotation.x = -Math.PI / 2;
      desk.position.y = -0.4;
      scene.add(desk);

      /* 纸张纹理：程序化极淡纤维噪点，无外部图片 */
      var paperTex = makePaperTexture();

      /* 书本封面（圆角、布面纹理、压脊与金色装饰线） */
      var coverTex = makeCoverTexture();
      var coverW = 2 * PAGE_W + SPINE_GAP + 10;
      var coverD = PAGE_H + 10;
      var cover = new THREE.Mesh(
        roundedSlabGeometry(coverW, COVER_T, coverD, 4, 0.42),
        new THREE.MeshStandardMaterial({ color: 0xffffff, map: coverTex, roughness: 0.6, metalness: 0.03 })
      );
      cover.position.set(0, COVER_T / 2, 0);
      scene.add(cover);

      /* 封面装饰：酒红皮革书脊、竹节凸棱、烫金细线、护角与铆钉（纯视觉，不参与交互） */
      var spineMat = new THREE.MeshStandardMaterial({ color: 0x3d1019, roughness: 0.58, metalness: 0.04 });
      var goldMat = new THREE.MeshStandardMaterial({ color: 0xe9c47c, roughness: 0.3, metalness: 0.5 });
      var spine = new THREE.Mesh(
        roundedSlabGeometry(SPINE_GAP + 8, 0.28, PAGE_H + 6, 2.0, 0.08),
        spineMat
      );
      spine.position.set(0, COVER_T + 0.14, 0);
      scene.add(spine);
      [-58, -29, 29, 58].forEach(function (bz) {
        var ridge = new THREE.Mesh(
          roundedSlabGeometry(SPINE_GAP + 10, 0.16, 5.2, 1.6, 0.055),
          spineMat
        );
        ridge.position.set(0, COVER_T + 0.31, bz);
        scene.add(ridge);
        var band = new THREE.Mesh(
          roundedSlabGeometry(SPINE_GAP + 11, 0.06, 2.0, 1.0, 0.022),
          goldMat
        );
        band.position.set(0, COVER_T + 0.41, bz);
        scene.add(band);
      });
      var spineDiamond = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.055, 2.8), goldMat);
      spineDiamond.rotation.y = Math.PI / 4;
      spineDiamond.position.set(0, COVER_T + 0.3, 0);
      scene.add(spineDiamond);

      /* 封面四周烫金双线框：在书页边缘外露的皮革边框上形成精致压印效果 */
      function addGoldRule(w, d, x, z, y) {
        var rule = new THREE.Mesh(new THREE.BoxGeometry(w, 0.045, d), goldMat);
        rule.position.set(x, y, z);
        scene.add(rule);
      }
      var ruleY = COVER_T + 0.035;
      [2.1, 3.35].forEach(function (inset, idx) {
        var thick = idx === 0 ? 0.46 : 0.22;
        addGoldRule(coverW - inset * 2, thick, 0, -(coverD / 2 - inset), ruleY);
        addGoldRule(coverW - inset * 2, thick, 0, (coverD / 2 - inset), ruleY);
        addGoldRule(thick, coverD - inset * 2, -(coverW / 2 - inset), 0, ruleY);
        addGoldRule(thick, coverD - inset * 2, (coverW / 2 - inset), 0, ruleY);
      });

      /* 四角不再使用护角，保留干净的皮革封面与烫金边框 */

      /* 柔和接触阴影：让书本、盲文板与盲文笔贴合桌面（纯视觉） */
      var shadowTex = makeSoftShadowTexture();
      function addContactShadow(w, d, x, z, opacity, y, order) {
        var sh = new THREE.Mesh(
          new THREE.PlaneGeometry(w, d),
          new THREE.MeshBasicMaterial({
            map: shadowTex, transparent: true, opacity: opacity || 0.9,
            depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
          })
        );
        sh.rotation.x = -Math.PI / 2;
        sh.position.set(x, y, z);
        sh.renderOrder = order || 1;
        scene.add(sh);
        return sh;
      }
      /* 抬高并错开阴影层，避免与桌面及彼此共面造成深度冲突闪烁 */
      addContactShadow(330, 250, 4, 2, 0.95, -0.27, 1);
      slateRestShadow = addContactShadow(158, 208, SLATE_REST_X + 2, SLATE_REST_Z + 2, 0.62, -0.25, 2);
      stylusRestShadow = addContactShadow(58, 58, STYLUS_REST_X + 2, STYLUS_REST_Z + 2, 0.5, -0.23, 3);

      /* 左右两页厚纸叠底板：8 层纸叠边缘，顶面高度仍严格等于 PAGE_TOP_Y，不影响盲文板与翻页定位 */
      var baseCapMat = new THREE.MeshStandardMaterial({ color: 0xf2e2c6, map: paperTex, bumpMap: paperTex, bumpScale: 0.012, roughness: 0.9, metalness: 0 });
      var baseEdgeMat = new THREE.MeshStandardMaterial({ color: 0xd6b98a, map: paperTex, roughness: 0.92, metalness: 0 });
      var baseLayerMatA = new THREE.MeshStandardMaterial({ color: 0xe3cba1, map: paperTex, roughness: 0.93, metalness: 0 });
      var baseLayerMatB = new THREE.MeshStandardMaterial({ color: 0xd5b88a, map: paperTex, roughness: 0.94, metalness: 0 });
      var baseBottomMat = new THREE.MeshStandardMaterial({ color: 0xc4a473, map: paperTex, roughness: 0.95, metalness: 0 });
      var baseGroup = new THREE.Group();
      baseGroup.position.set(0, COVER_T + BASE_PAGE_T / 2, 0);
      var pageLayerCount = 8;
      var pageLayerT = BASE_PAGE_T / pageLayerCount;
      for (var pli = 0; pli < pageLayerCount; pli++) {
        var isTop = pli === pageLayerCount - 1;
        var grow = 1.15 * (1 - pli / (pageLayerCount - 1)) + (pli % 2 ? 0.05 : 0);
        var capMat = isTop ? baseCapMat : (pli === 0 ? baseBottomMat : (pli % 2 ? baseLayerMatB : baseLayerMatA));
        var edgeMat = isTop ? baseEdgeMat : capMat;
        var layerGeo = roundedSlabGeometry(PAGE_W + grow, pageLayerT, PAGE_H + grow, 2.2, 0.07);
        var layerY = -BASE_PAGE_T / 2 + pageLayerT * (pli + 0.5);
        [-1, 1].forEach(function (side) {
          var page = new THREE.Mesh(layerGeo, [capMat, edgeMat]);
          page.position.set(side * (SPINE_GAP / 2 + PAGE_W / 2), layerY, 0);
          baseGroup.add(page);
        });
      }
      scene.add(baseGroup);

      /* 书脊书槽：实心弧形纸槽填平两页之间的缝隙，并加一道柔和折痕阴影区分中缝 */
      var gutter = new THREE.Mesh(
        buildGutterGeometry(),
        new THREE.MeshStandardMaterial({ color: 0xe0c79c, map: paperTex, bumpMap: paperTex, bumpScale: 0.01, roughness: 0.92, metalness: 0 })
      );
      scene.add(gutter);
      var crease = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.04, PAGE_H - 2.0),
        new THREE.MeshStandardMaterial({ color: 0xb08c60, roughness: 0.96, metalness: 0 })
      );
      crease.position.set(0, PAGE_TOP_Y - 1.2 + 0.025, 0);
      scene.add(crease);

      /* 可翻动的内容书页（正面阅读 / 背面书写） */
      pageGroup = new THREE.Group();
      pageGroup.position.set(0, LEAF_CENTER_Y, 0);
      pageGroup.rotation.z = 0;
      scene.add(pageGroup);

      var leafCapMat = new THREE.MeshStandardMaterial({ color: 0xf6e8cf, map: paperTex, bumpMap: paperTex, bumpScale: 0.014, roughness: 0.9, metalness: 0 });
      var leafEdgeMat = new THREE.MeshStandardMaterial({ color: 0xdcc094, map: paperTex, roughness: 0.92, metalness: 0 });
      var leaf = new THREE.Mesh(
        roundedSlabGeometry(PAGE_W, LEAF_T, PAGE_H, 2.2, 0.07),
        [leafCapMat, leafEdgeMat]
      );
      leaf.position.set(PAGE_CENTER_X, 0, 0);
      pageGroup.add(leaf);

      /* 阅读面凸点：InstancedMesh 上半球，正面朝上凸起，近距放大后轮廓保持圆润 */
      var dotGeo = new THREE.SphereGeometry(DOT_RADIUS, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
      var dotMat = new THREE.MeshStandardMaterial({ color: 0x6a3a18, roughness: 0.3, metalness: 0.22 });
      dotsMesh = new THREE.InstancedMesh(dotGeo, dotMat, MAX_INSTANCES);
      dotsMesh.count = 0;
      dotsMesh.frustumCulled = false;
      pageGroup.add(dotsMesh);

      /* 书写面凹点：纸背独立贴花实例，显示为向下凹入的圆形扎坑（与阅读面凸点自动区分） */
      var dimpleGeo = new THREE.CircleGeometry(DOT_RADIUS * 1.06, 36);
      var dimpleMat = new THREE.MeshBasicMaterial({
        map: makeDimpleTexture(), transparent: true, depthWrite: false,
        alphaTest: 0.02, side: THREE.DoubleSide
      });
      dimplesMesh = new THREE.InstancedMesh(dimpleGeo, dimpleMat, MAX_DOTS);
      dimplesMesh.count = 0;
      dimplesMesh.frustumCulled = false;
      dimplesMesh.renderOrder = 2;
      pageGroup.add(dimplesMesh);

      /* 合页双片式盲文板：下板承托 + 上板格栅绕侧边合页轴开合，格孔由程序化 alpha 纹理实现 */
      var slateSideMat = new THREE.MeshStandardMaterial({ color: 0x78b83f, roughness: 0.5, metalness: 0.02 });
      var slateTopMat = new THREE.MeshStandardMaterial({
        map: makeSlateTexture(), alphaTest: 0.5, roughness: 0.52, metalness: 0.02
      });
      /* 下板为不透明平整承托底板：同坐标凹坑，无通孔 */
      var slateBaseMat = new THREE.MeshStandardMaterial({
        map: makeSlateBaseTexture(), roughness: 0.56, metalness: 0.02
      });
      slateGroup = new THREE.Group();
      slateGroup.position.set(SLATE_REST_X, SLATE_REST_Y, SLATE_REST_Z);
      slateGroup.visible = false;
      scene.add(slateGroup);

      var boardGeo = new THREE.BoxGeometry(PAGE_W, BOARD_T, PAGE_H);
      var lowerBoard = new THREE.Mesh(
        boardGeo,
        [slateSideMat, slateSideMat, slateBaseMat, slateSideMat, slateSideMat, slateSideMat]
      );
      lowerBoard.position.y = BOARD_T / 2;
      slateGroup.add(lowerBoard);

      slateUpperPivot = new THREE.Group();
      slateUpperPivot.position.set(SLATE_HINGE_X, SLATE_HINGE_Y, 0);
      slateGroup.add(slateUpperPivot);
      var upperBoard = new THREE.Mesh(
        boardGeo,
        [slateSideMat, slateSideMat, slateTopMat, slateTopMat, slateSideMat, slateSideMat]
      );
      /* 闭合时上板中心与下板中心重合；开启时绕合页轴翻向左侧 */
      upperBoard.position.set(-SLATE_HINGE_X, 0, 0);
      slateUpperPivot.add(upperBoard);

      /* 合页筒与定位卡扣：低面数程序化几何，随板体一起移动 */
      var hardwareMat = new THREE.MeshStandardMaterial({ color: 0x6aa636, roughness: 0.52, metalness: 0.04 });
      var pinMat = new THREE.MeshStandardMaterial({ color: 0x9b9f9a, roughness: 0.3, metalness: 0.75 });
      var hingeGeo = new THREE.CylinderGeometry(0.98, 0.98, 15, 18, 1);
      var pinGeo = new THREE.CylinderGeometry(0.34, 0.34, 16.4, 12, 1);
      [-63, -21, 21, 63].forEach(function (hz) {
        var hinge = new THREE.Mesh(hingeGeo, hardwareMat);
        hinge.rotation.x = Math.PI / 2;
        hinge.position.set(SLATE_HINGE_X, SLATE_HINGE_Y, hz);
        slateGroup.add(hinge);
        var pin = new THREE.Mesh(pinGeo, pinMat);
        pin.rotation.x = Math.PI / 2;
        pin.position.set(SLATE_HINGE_X, SLATE_HINGE_Y, hz);
        slateGroup.add(pin);
      });
      var clipGeo = new THREE.BoxGeometry(1.6, 1.0, 9);
      [-52, 0, 52].forEach(function (cz) {
        var clipL = new THREE.Mesh(clipGeo, hardwareMat);
        clipL.position.set(PAGE_W / 2 - 0.2, BOARD_T * 0.55, cz);
        slateGroup.add(clipL);
        var clipU = new THREE.Mesh(clipGeo, hardwareMat);
        clipU.position.set(PAGE_W / 2 - 0.2, -0.05, cz);
        upperBoard.add(clipU);
      });

      /* 盲文笔：仅书写视角可见，静置于书本右侧桌面 */
      stylusGroup = buildStylus();
      scene.add(stylusGroup);

      tmpPos = new THREE.Vector3();
      tmpQuatFront = new THREE.Quaternion();
      tmpQuatBack = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, 0, 0));
      /* 凹点贴花：圆面默认法线 +Z，绕 X 旋转 +90° 后法线指向纸背外侧（局部 -Y） */
      tmpQuatDimple = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
      tmpScale = new THREE.Vector3(1, DOT_SCALE_Y, 1);
      tmpScaleDimple = new THREE.Vector3(1, 1, 1);
      tmpMat = new THREE.Matrix4();
      stylusRestQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, STYLUS_REST_ROT_Z));
      tmpStylusQuat = new THREE.Quaternion();
      applyStylusRest();

      /* 尺寸与相机 */
      resize();
      if (window.ResizeObserver) {
        var ro = new ResizeObserver(function () { resize(); });
        ro.observe(stage);
      }
      window.addEventListener('resize', resize);

      /* 上下文丢失时退回平面点阵 */
      canvas.addEventListener('webglcontextlost', function (e) {
        e.preventDefault();
        fallbackMode = true;
        flipActive = false;
        pendingSettle = false;
        animPlaying = false;
        viewLocked = false;
        if (slateGroup) slateGroup.visible = false;
        if (stylusGroup) stylusGroup.visible = false;
        stage.classList.add('is-fallback');
        if (fallbackEl) fallbackEl.hidden = false;
        updateAnimControls();
        updateViewLock();
        renderFallback(plan);
      }, false);

      return true;
    } catch (err) {
      if (renderer && renderer.dispose) { try { renderer.dispose(); } catch (e2) {} }
      renderer = null; scene = null; camera = null; pageGroup = null; dotsMesh = null; dimplesMesh = null;
      return false;
    }
  }

  function applyDots(layout) {
    dotTargets = [];
    if (!dotsMesh || !tmpMat) return 0;
    var idx = 0;
    for (var i = 0; i < layout.length; i++) {
      var dots = layout[i].dots;
      for (var j = 0; j < dots.length; j++) {
        var dot = dots[j];
        /* 内容页在书页组中的局部坐标：页面左上角 + (dot.x, dot.top) */
        var lx = PAGE_CENTER_X + (dot.x - PAGE_W / 2);
        var lz = dot.top - PAGE_H / 2;

        /* 阅读面（正面）向上凸起的凸点半球 */
        tmpPos.set(lx, DOT_Y_FRONT, lz);
        tmpScale.set(1, DOT_SCALE_Y, 1);
        tmpMat.compose(tmpPos, tmpQuatFront, tmpScale);
        dotsMesh.setMatrixAt(idx, tmpMat);

        /* 书写面（背面）向下凹入的凹点贴花，与阅读面共用同一套点位坐标 */
        if (dimplesMesh) {
          tmpPos.set(lx, DIMPLE_Y, lz);
          tmpScaleDimple.set(1, 1, 1);
          tmpMat.compose(tmpPos, tmpQuatDimple, tmpScaleDimple);
          dimplesMesh.setMatrixAt(idx, tmpMat);
        }

        /* 书写动画顺序：按行从右往左、每方按 1→6 点位；即 layout 原始顺序 */
        dotTargets.push({ frontIdx: idx, backIdx: idx, lx: lx, lz: lz, line: layout[i].line });
        idx++;
      }
    }
    dotsMesh.count = idx;
    dotsMesh.instanceMatrix.needsUpdate = true;
    if (dimplesMesh) {
      dimplesMesh.count = idx;
      dimplesMesh.instanceMatrix.needsUpdate = true;
    }
    return idx;
  }

  /* ================= 书写动画与盲文板 / 盲文笔联动 ================= */
  function writeFrontDot(i, progress) {
    if (!dotsMesh || !tmpMat) return;
    var dt = dotTargets[i];
    if (!dt) return;
    var p = Math.max(0, Math.min(1, progress));
    tmpPos.set(dt.lx, DOT_Y_FRONT, dt.lz);
    if (p <= 0.0001) tmpScale.set(0.0001, 0.0001, 0.0001);
    else tmpScale.set(1, DOT_SCALE_Y * p, 1);
    tmpMat.compose(tmpPos, tmpQuatFront, tmpScale);
    dotsMesh.setMatrixAt(dt.frontIdx, tmpMat);
    tmpScale.set(1, DOT_SCALE_Y, 1);
  }

  function writeBackDot(i, progress) {
    if (!dimplesMesh || !tmpMat) return;
    var dt = dotTargets[i];
    if (!dt) return;
    var p = Math.max(0, Math.min(1, progress));
    tmpPos.set(dt.lx, DIMPLE_Y, dt.lz);
    if (p <= 0.0001) tmpScaleDimple.set(0.0001, 0.0001, 0.0001);
    else tmpScaleDimple.set(p, p, p);
    tmpMat.compose(tmpPos, tmpQuatDimple, tmpScaleDimple);
    dimplesMesh.setMatrixAt(dt.backIdx, tmpMat);
    tmpScaleDimple.set(1, 1, 1);
  }

  function setAllBackDots(progress) {
    if (!dimplesMesh || !tmpMat) return;
    for (var i = 0; i < dotTargets.length; i++) writeBackDot(i, progress);
    dimplesMesh.instanceMatrix.needsUpdate = true;
  }

  function setAllDots(progress) {
    if (!dotsMesh || !tmpMat) return;
    for (var i = 0; i < dotTargets.length; i++) {
      writeFrontDot(i, progress);
      writeBackDot(i, progress);
    }
    dotsMesh.instanceMatrix.needsUpdate = true;
    if (dimplesMesh) dimplesMesh.instanceMatrix.needsUpdate = true;
  }

  function easeSmooth(u) {
    if (u < 0) u = 0;
    else if (u > 1) u = 1;
    return u * u * (3 - 2 * u);
  }

  function setLeafPose(angle, y) {
    if (!pageGroup) return;
    pageGroup.rotation.z = angle;
    pageGroup.position.y = y;
  }

  function setSlateRestClosed() {
    if (!slateGroup) return;
    slateGroup.position.set(SLATE_REST_X, SLATE_REST_Y, SLATE_REST_Z);
    if (slateUpperPivot) slateUpperPivot.rotation.z = 0;
  }

  function setSlateWorkPose(angle) {
    if (!slateGroup) return;
    slateGroup.position.set(SLATE_WORK_X, SLATE_WORK_Y, SLATE_WORK_Z);
    if (slateUpperPivot) slateUpperPivot.rotation.z = angle;
  }

  function setSlateMovePose(u, fromX, fromY, fromZ, toX, toY, toZ, arcH) {
    if (!slateGroup) return;
    var v = Math.min(1, Math.max(0, u));
    var e = easeSmooth(v);
    var arc = Math.sin(Math.PI * v) * (arcH || 0);
    slateGroup.position.set(
      fromX + (toX - fromX) * e,
      fromY + (toY - fromY) * e + arc,
      fromZ + (toZ - fromZ) * e
    );
    if (slateUpperPivot) slateUpperPivot.rotation.z = 0;
  }

  function applyStylusRest() {
    if (!stylusGroup) return;
    stylusGroup.position.set(STYLUS_REST_X, STYLUS_REST_Y, STYLUS_REST_Z);
    if (stylusRestQuat) stylusGroup.quaternion.copy(stylusRestQuat);
  }

  function setStylusPickPose(tx, ty, tz, u) {
    if (!stylusGroup) return;
    var v = Math.min(1, Math.max(0, u));
    var e = easeSmooth(v);
    stylusGroup.position.set(
      STYLUS_REST_X + (tx - STYLUS_REST_X) * e,
      STYLUS_REST_Y + (ty - STYLUS_REST_Y) * e + Math.sin(Math.PI * v) * 10,
      STYLUS_REST_Z + (tz - STYLUS_REST_Z) * e
    );
    tmpStylusQuat.copy(stylusRestQuat).slerp(tmpQuatFront, e);
    stylusGroup.quaternion.copy(tmpStylusQuat);
  }

  function setStylusReturnPose(fx, fy, fz, u) {
    if (!stylusGroup) return;
    var v = Math.min(1, Math.max(0, u));
    var e = easeSmooth(v);
    stylusGroup.position.set(
      fx + (STYLUS_REST_X - fx) * e,
      fy + (STYLUS_REST_Y - fy) * e + Math.sin(Math.PI * v) * 10,
      fz + (STYLUS_REST_Z - fz) * e
    );
    tmpStylusQuat.copy(tmpQuatFront).slerp(stylusRestQuat, e);
    stylusGroup.quaternion.copy(tmpStylusQuat);
  }

  function updateViewLock() {
    if (viewSeg) {
      $$('button', viewSeg).forEach(function (btn) {
        var isReading = btn.getAttribute('data-view') === 'reading';
        /* 流程锁定期间禁用阅读视角；第 6 步自动切回阅读后连同书写按钮一起锁定到流程结束 */
        var dis = !!viewLocked && (isReading || view === 'reading');
        btn.disabled = dis;
        if (dis) btn.setAttribute('aria-disabled', 'true');
        else btn.removeAttribute('aria-disabled');
      });
    }
    if (stage) stage.classList.toggle('view-locked', !!viewLocked);
    if (viewLabel) {
      if (viewLocked) viewLabel.textContent = '演示进行中 · 视角锁定';
      else viewLabel.textContent = view === 'reading' ? '阅读视角' : '书写视角';
    }
  }

  function buildAnimActions() {
    animActions = [];
    animWriteDur = 0;
    var t = 0;
    var prevX = 0, prevZ = 0, prevLine = -1;
    for (var k = 0; k < dotTargets.length; k++) {
      var dt = dotTargets[k];
      var wx = -dt.lx;          /* 书写视角书页在左侧，绕书脊翻转后世界 x 取反 */
      var wz = dt.lz;
      var move = k === 0 ? ANIM_FIRST_MS : ANIM_MOVE_MS + (dt.line !== prevLine ? ANIM_ROW_MS : 0);
      var act = {
        start: t,
        moveEnd: t + move,
        downEnd: 0,
        end: 0,
        dotIndex: k,
        x: wx,
        z: wz,
        fromX: k === 0 ? wx : prevX,
        fromZ: k === 0 ? wz : prevZ
      };
      act.downEnd = act.moveEnd + ANIM_DOWN_MS;
      act.end = act.downEnd + ANIM_UP_MS;
      t = act.end;
      animActions.push(act);
      prevX = wx; prevZ = wz; prevLine = dt.line;
    }
    animWriteDur = t;
  }

  function updateAnimControls() {
    var hasDots = dotTargets.length > 0;
    var canAnim = !!renderer && !fallbackMode && hasDots && view === 'writing' && !!slateGroup && slateGroup.visible;
    var idle = animFinished && !animPlaying;
    if (stage) stage.classList.toggle('anim-ready', canAnim);
    if (playBtn) {
      /* 播放/暂停只在流程进行中或暂停时可点；静态展示完成态仅「重播」可重新启动流程 */
      playBtn.disabled = !canAnim || idle;
      /* 书写视角下（含播放完毕后手动返回的静态展示）按钮显示「暂停」；流程暂停时显示「播放」 */
      playBtn.textContent = (animPlaying || (animFinished && view === 'writing')) ? '暂停' : '播放';
      playBtn.classList.toggle('primary', canAnim && !idle);
    }
    if (replayBtn) {
      replayBtn.disabled = !canAnim;
      replayBtn.classList.toggle('primary', canAnim && idle);
    }
    if (speedEl) {
      $$('button', speedEl).forEach(function (btn) {
        btn.disabled = !canAnim;
        var on = Math.abs(parseFloat(btn.getAttribute('data-speed')) - animSpeed) < 0.001;
        btn.classList.toggle('on', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
  }

  /* 完整闭环演示流程（1x）：
   * 准备归页 → ①板就位开盖 → ②翻页落纸 → ③合板夹纸 → ④提笔逐点扎写
   * → ⑤放笔开板松纸 → ⑥翻面回阅读 → ⑦闭合归位并解锁
   */
  function startWritingAnim() {
    if (!renderer || fallbackMode || !stylusGroup || !slateGroup || !pageGroup) return;
    buildAnimActions();
    animTime = 0;
    animCursor = 0;
    animFinished = false;
    flowFrontShown = false;
    flowBackShown = false;
    flipActive = false;
    pendingSettle = false;
    /* 自动进入书写动画默认取景：不保留用户之前的旋转/缩放/平移角度 */
    startCameraResetTween(460);

    if (!animActions.length) {
      animPlaying = false;
      animFinished = true;
      animTotal = 0;
      flowT = null;
      viewLocked = false;
      setAllDots(1);
      updateAnimControls();
      updateViewLock();
      needsRender = true;
      invalidate();
      return;
    }

    /* 记录起始纸页状态：若当前在书写侧（如从静态书写视角重播），先翻回阅读侧再走闭环 */
    var prepAngle = pageGroup.rotation.z;
    var prepY = pageGroup.position.y;
    var needPrep = Math.abs(prepAngle) > 0.02 || Math.abs(prepY - LEAF_CENTER_Y) > 0.02;
    if (!needPrep) setLeafPose(0, LEAF_CENTER_Y);

    slateGroup.visible = true;
    stylusGroup.visible = true;
    setSlateRestClosed();
    applyStylusRest();
    setAllDots(0);

    /* 自动切换到书写视角 UI；纸页不立即翻转，等待第 2 步翻页落到下板 */
    if (view !== 'writing') setViewChrome('writing');
    flowCamFromBlend = viewBlend;
    camFlowMix = 0;

    var ft = {};
    var t = 0;
    ft.prepFromAngle = prepAngle;
    ft.prepFromY = prepY;
    ft.prepEnd = needPrep ? T_PREP_FLIP : 0;
    t = ft.prepEnd;
    ft.leadEnd = t + T_LEAD; t = ft.leadEnd;
    ft.moveStart = t; ft.moveEnd = t + ANIM_SLATE_MOVE; t = ft.moveEnd;
    ft.open1Start = t; ft.open1End = t + ANIM_SLATE_OPEN1; t = ft.open1End;
    ft.wait1End = t + ANIM_WAIT_OPEN; t = ft.wait1End;
    ft.pageDownStart = t; ft.pageDownEnd = t + ANIM_PAGE_DOWN; t = ft.pageDownEnd;
    ft.close1Start = t; ft.close1End = t + ANIM_SLATE_CLOSE1; t = ft.close1End;
    ft.clampEnd = t + ANIM_CLAMP_WAIT; t = ft.clampEnd;
    ft.pickStart = t; ft.pickEnd = t + ANIM_PICK_MS; t = ft.pickEnd;
    ft.writeStart = t; ft.writeEnd = t + animWriteDur; t = ft.writeEnd;
    ft.returnStart = t; ft.returnEnd = t + ANIM_RETURN_MS; t = ft.returnEnd;
    ft.open2Start = t; ft.open2End = t + ANIM_SLATE_OPEN2; t = ft.open2End;
    ft.releaseEnd = t + ANIM_WAIT_RELEASE; t = ft.releaseEnd;
    ft.pageUpStart = t; ft.pageUpEnd = t + ANIM_PAGE_UP; t = ft.pageUpEnd;
    ft.close2Start = t; ft.close2End = t + ANIM_SLATE_CLOSE2; t = ft.close2End;
    ft.return2Start = t; ft.return2End = t + ANIM_SLATE_RETURN; t = ft.return2End;
    ft.camOutStart = ft.pageUpEnd + ANIM_CAM_OUT_DELAY;
    ft.camOutEnd = Math.min(ft.return2End, ft.camOutStart + ANIM_CAM_OUT);
    ft.total = t;
    flowT = ft;
    animTotal = ft.total;

    viewLocked = true;
    animPlaying = true;
    animLast = now();
    applyCamera();
    updateAnimControls();
    updateViewLock();
    needsRender = true;
    invalidate();
  }

  function finishWritingAnim() {
    animPlaying = false;
    animFinished = true;
    viewLocked = false;
    animTime = animTotal;
    flowFrontShown = true;
    flowBackShown = true;
    flowT = null;
    camFlowMix = 0;
    viewBlend = 0;
    /* 自动切回阅读视角后平滑复位到阅读默认正常视角 */
    startCameraResetTween(420);
    setAllDots(1);
    if (pageGroup) setLeafPose(0, LEAF_CENTER_Y);
    if (slateGroup) {
      setSlateRestClosed();
      slateGroup.visible = true;
    }
    if (stylusGroup) {
      applyStylusRest();
      stylusGroup.visible = true;
    }
    if (view !== 'reading') setViewChrome('reading');
    applyCamera();
    updateAnimControls();
    updateViewLock();
    needsRender = true;
    invalidate();
  }

  function updateWritingAnim() {
    if (!animPlaying || !stylusGroup || !slateGroup || !pageGroup || !flowT) { animPlaying = false; return; }
    var t = now();
    var dt = t - animLast;
    animLast = t;
    if (dt < 0) dt = 0;
    if (dt > 120) dt = 120;
    animTime += dt * animSpeed;
    if (animTime >= animTotal) {
      finishWritingAnim();
      return;
    }

    var tm = animTime;
    var ft = flowT;
    needsRender = true;

    /* 相机：切入书写取景 → 随板就位过渡到全流程取景 → 第 7 步翻面归位时回到阅读视角 */
    if (tm < T_CAM_IN) {
      viewBlend = flowCamFromBlend + (1 - flowCamFromBlend) * easeSmooth(tm / T_CAM_IN);
    } else if (tm < ft.camOutStart) {
      viewBlend = 1;
    } else if (tm < ft.camOutEnd) {
      viewBlend = 1 - easeSmooth((tm - ft.camOutStart) / (ft.camOutEnd - ft.camOutStart));
    } else {
      viewBlend = 0;
    }
    if (tm >= ft.open1End) camFlowMix = 1;
    else if (tm <= ft.moveStart) camFlowMix = 0;
    else camFlowMix = easeSmooth((tm - ft.moveStart) / (ft.open1End - ft.moveStart));

    /* 第 6 步翻面落位后自动切到阅读视角 UI（锁定保持到第 7 步结束） */
    if (tm >= ft.pageUpEnd && view !== 'reading') {
      setViewChrome('reading');
      updateAnimControls();
      updateViewLock();
    }

    /* 准备阶段：把位于书写侧的纸页翻回阅读侧（仅重播/静态切回时触发） */
    if (tm < ft.prepEnd) {
      var uPrep = tm / T_PREP_FLIP;
      var ePrep = easeSmooth(uPrep);
      setLeafPose(ft.prepFromAngle * (1 - ePrep), ft.prepFromY + (LEAF_CENTER_Y - ft.prepFromY) * ePrep);
      setSlateRestClosed();
      applyStylusRest();
      return;
    }

    /* 步骤 1：闭合盲文板平移就位 → 上板绕合页轴翻开 → 静置等待放纸 */
    if (tm < ft.moveStart) {
      setLeafPose(0, LEAF_CENTER_Y);
      setSlateRestClosed();
      applyStylusRest();
      return;
    }
    if (tm < ft.moveEnd) {
      setLeafPose(0, LEAF_CENTER_Y);
      setSlateMovePose((tm - ft.moveStart) / ANIM_SLATE_MOVE,
        SLATE_REST_X, SLATE_REST_Y, SLATE_REST_Z, SLATE_WORK_X, SLATE_WORK_Y, SLATE_WORK_Z, 12);
      applyStylusRest();
      return;
    }
    if (tm < ft.open1End) {
      setLeafPose(0, LEAF_CENTER_Y);
      slateGroup.position.set(SLATE_WORK_X, SLATE_WORK_Y, SLATE_WORK_Z);
      slateUpperPivot.rotation.z = SLATE_OPEN_ANGLE * easeSmooth((tm - ft.open1Start) / ANIM_SLATE_OPEN1);
      applyStylusRest();
      return;
    }
    if (tm < ft.wait1End) {
      setLeafPose(0, LEAF_CENTER_Y);
      setSlateWorkPose(SLATE_OPEN_ANGLE);
      applyStylusRest();
      return;
    }

    /* 步骤 2：当前书页绕书脊翻落，平铺在下板承托面上 */
    if (tm < ft.pageDownEnd) {
      var uDown = (tm - ft.pageDownStart) / ANIM_PAGE_DOWN;
      var eDown = easeSmooth(uDown);
      setLeafPose(Math.PI * eDown, LEAF_CENTER_Y + (LEAF_BOARD_Y - LEAF_CENTER_Y) * eDown);
      setSlateWorkPose(SLATE_OPEN_ANGLE);
      applyStylusRest();
      return;
    }
    if (tm < ft.close1Start) {
      setLeafPose(Math.PI, LEAF_BOARD_Y);
      setSlateWorkPose(SLATE_OPEN_ANGLE);
      applyStylusRest();
      return;
    }

    /* 步骤 3：上板绕合页轴向下扣合夹纸 */
    if (tm < ft.close1End) {
      setLeafPose(Math.PI, LEAF_BOARD_Y);
      slateGroup.position.set(SLATE_WORK_X, SLATE_WORK_Y, SLATE_WORK_Z);
      slateUpperPivot.rotation.z = SLATE_OPEN_ANGLE * (1 - easeSmooth((tm - ft.close1Start) / ANIM_SLATE_CLOSE1));
      applyStylusRest();
      return;
    }
    if (tm < ft.pickStart) {
      setLeafPose(Math.PI, LEAF_BOARD_Y);
      setSlateWorkPose(0);
      applyStylusRest();
      return;
    }

    /* 步骤 4：提笔 → 逐点扎写（点位随落笔逐个凸起） */
    if (tm < ft.pickEnd) {
      setLeafPose(Math.PI, LEAF_BOARD_Y);
      setSlateWorkPose(0);
      setStylusPickPose(animActions[0].x, STYLUS_HOVER_Y, animActions[0].z, (tm - ft.pickStart) / ANIM_PICK_MS);
      return;
    }
    if (tm < ft.writeEnd) {
      setLeafPose(Math.PI, LEAF_BOARD_Y);
      setSlateWorkPose(0);
      var dotsChanged = false;
      var wt = tm - ft.writeStart;
      while (animCursor < animActions.length - 1 && animActions[animCursor].end <= wt) {
        writeBackDot(animActions[animCursor].dotIndex, 1);
        animCursor++;
        dotsChanged = true;
      }
      var act = animActions[animCursor];
      var local = wt - act.start;
      var moveDur = act.moveEnd - act.start;
      var downDur = act.downEnd - act.moveEnd;
      var upDur = act.end - act.downEnd;
      var sx = act.x, sy = STYLUS_HOVER_Y, sz = act.z;
      if (local < moveDur) {
        var p = moveDur > 0 ? local / moveDur : 1;
        var e = easeSmooth(p);
        sx = act.fromX + (act.x - act.fromX) * e;
        sz = act.fromZ + (act.z - act.fromZ) * e;
      } else if (local < moveDur + downDur) {
        var q = downDur > 0 ? (local - moveDur) / downDur : 1;
        var ed = easeSmooth(q);
        sy = STYLUS_HOVER_Y + (STYLUS_DOWN_Y - STYLUS_HOVER_Y) * ed;
        var dq = q <= 0.2 ? 0 : (q - 0.2) / 0.8;
        writeBackDot(act.dotIndex, easeSmooth(dq));
        dotsChanged = true;
      } else {
        var r = upDur > 0 ? (local - moveDur - downDur) / upDur : 1;
        if (r > 1) r = 1;
        var eu = easeSmooth(r);
        sy = STYLUS_DOWN_Y + (STYLUS_HOVER_Y - STYLUS_DOWN_Y) * eu;
        writeBackDot(act.dotIndex, 1);
        dotsChanged = true;
      }
      stylusGroup.position.set(sx, sy, sz);
      stylusGroup.quaternion.set(0, 0, 0, 1);
      if (dotsChanged) {
        if (dotsMesh) dotsMesh.instanceMatrix.needsUpdate = true;
        if (dimplesMesh) dimplesMesh.instanceMatrix.needsUpdate = true;
      }
      return;
    }
    if (!flowBackShown) {
      setAllBackDots(1);
      flowBackShown = true;
    }

    /* 步骤 5：盲文笔放回旁边原位 → 上板再次绕合页轴翻开松纸 */
    if (tm < ft.returnEnd) {
      setLeafPose(Math.PI, LEAF_BOARD_Y);
      setSlateWorkPose(0);
      var lastAct = animActions[animActions.length - 1];
      setStylusReturnPose(lastAct.x, STYLUS_HOVER_Y, lastAct.z, (tm - ft.returnStart) / ANIM_RETURN_MS);
      return;
    }
    if (tm < ft.open2End) {
      setLeafPose(Math.PI, LEAF_BOARD_Y);
      slateGroup.position.set(SLATE_WORK_X, SLATE_WORK_Y, SLATE_WORK_Z);
      slateUpperPivot.rotation.z = SLATE_OPEN_ANGLE * easeSmooth((tm - ft.open2Start) / ANIM_SLATE_OPEN2);
      applyStylusRest();
      return;
    }
    if (tm < ft.pageUpStart) {
      setLeafPose(Math.PI, LEAF_BOARD_Y);
      setSlateWorkPose(SLATE_OPEN_ANGLE);
      applyStylusRest();
      return;
    }

    /* 步骤 6：书页绕书脊翻回阅读侧；翻离下板后正面点位随翻面显现，最终展示全部结果 */
    if (tm < ft.pageUpEnd) {
      var uUp = (tm - ft.pageUpStart) / ANIM_PAGE_UP;
      var eUp = easeSmooth(uUp);
      if (!flowFrontShown && uUp >= 0.5) {
        setAllDots(1);
        flowFrontShown = true;
      }
      setLeafPose(Math.PI * (1 - eUp), LEAF_BOARD_Y + (LEAF_CENTER_Y - LEAF_BOARD_Y) * eUp);
      setSlateWorkPose(SLATE_OPEN_ANGLE);
      applyStylusRest();
      return;
    }
    if (tm < ft.close2Start) {
      setLeafPose(0, LEAF_CENTER_Y);
      setSlateWorkPose(SLATE_OPEN_ANGLE);
      applyStylusRest();
      return;
    }

    /* 步骤 7：上板向下闭合 → 整板平移回到书本旁边静置位（相机同步回阅读视角） */
    if (tm < ft.close2End) {
      setLeafPose(0, LEAF_CENTER_Y);
      slateGroup.position.set(SLATE_WORK_X, SLATE_WORK_Y, SLATE_WORK_Z);
      slateUpperPivot.rotation.z = SLATE_OPEN_ANGLE * (1 - easeSmooth((tm - ft.close2Start) / ANIM_SLATE_CLOSE2));
      applyStylusRest();
      return;
    }
    if (tm < ft.return2End) {
      setLeafPose(0, LEAF_CENTER_Y);
      setSlateMovePose((tm - ft.return2Start) / ANIM_SLATE_RETURN,
        SLATE_WORK_X, SLATE_WORK_Y, SLATE_WORK_Z, SLATE_REST_X, SLATE_REST_Y, SLATE_REST_Z, 10);
      applyStylusRest();
      return;
    }
    setLeafPose(0, LEAF_CENTER_Y);
    setSlateRestClosed();
    applyStylusRest();
  }

  /* ================= 视角 ================= */
  function setViewChrome(next) {
    view = (next === 'writing') ? 'writing' : 'reading';
    $$('button', viewSeg).forEach(function (btn) {
      var on = btn.getAttribute('data-view') === view;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (viewLabel) viewLabel.textContent = view === 'reading' ? '阅读视角' : '书写视角';
    if (hudView) hudView.textContent = view === 'reading' ? '阅读视角 · 正面' : '书写视角 · 背面';
    if (hudViewSub) hudViewSub.textContent = view === 'reading' ? '书页正面朝上 · 从左往右' : '点位镜像 · 从右往左扎点';
    if (stage) stage.classList.toggle('view-writing', view === 'writing');
  }

  /* 手动切换视角落位后的静态状态：书写视角显示背面点位与静置道具，不自动播放流程 */
  function applyViewSettled() {
    if (!renderer || fallbackMode) { updateAnimControls(); updateViewLock(); return; }
    animPlaying = false;
    animFinished = true;
    animTime = 0;
    animTotal = 0;
    flowT = null;
    viewLocked = false;
    camFlowMix = 0;
    /* 若视图切换触发的默认相机复位补间仍在进行，交给补间自然完成，避免中途跳变 */
    if (!camTween) {
      focusMix = 0;
      focusActive = false;
      panX = 0;
      panY = 0;
      if (focusPos) focusPos.set(0, TARGET_Y, 0);
    }
    if (view === 'writing') {
      if (slateGroup) {
        slateGroup.visible = true;
        setSlateRestClosed();
      }
      if (stylusGroup) {
        stylusGroup.visible = true;
        applyStylusRest();
      }
      setLeafPose(Math.PI, LEAF_CENTER_Y);
      setAllDots(1);
      updateAnimControls();
      updateViewLock();
      needsRender = true;
      invalidate();
    } else {
      if (slateGroup) {
        setSlateRestClosed();
        slateGroup.visible = true;
      }
      if (stylusGroup) {
        applyStylusRest();
        stylusGroup.visible = true;
      }
      setLeafPose(0, LEAF_CENTER_Y);
      setAllDots(1);
      updateAnimControls();
      updateViewLock();
      invalidate();
    }
  }

  function setView(next, animate) {
    next = (next === 'writing') ? 'writing' : 'reading';
    if (viewLocked) return;
    animPlaying = false;
    animFinished = true;
    animTime = 0;
    animTotal = 0;
    flowT = null;
    viewLocked = false;
    camFlowMix = 0;
    setViewChrome(next);

    var targetAngle = view === 'writing' ? Math.PI : 0;
    var targetBlend = view === 'writing' ? 1 : 0;

    if (!renderer || fallbackMode) {
      clearFocusImmediate();
      yaw = 0; phi = PHI0; zoom = 1;
      viewBlend = targetBlend;
      flipFromBlend = targetBlend;
      flipToBlend = targetBlend;
      flipActive = false;
      pendingSettle = false;
      if (slateGroup) slateGroup.visible = false;
      if (stylusGroup) stylusGroup.visible = false;
      updateAnimControls();
      updateViewLock();
      if (fallbackMode) renderFallback(plan);
      return;
    }

    /* 手动切换视角期间先隐藏道具，待书页翻面落位后再展示 */
    pendingSettle = false;
    if (slateGroup) {
      slateGroup.visible = false;
      setSlateRestClosed();
    }
    if (stylusGroup) {
      stylusGroup.visible = false;
      applyStylusRest();
    }
    setAllDots(1);
    updateAnimControls();
    updateViewLock();

    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animate || reduced) {
      clearFocusImmediate();
      yaw = 0; phi = PHI0; zoom = 1;
      setLeafPose(targetAngle, LEAF_CENTER_Y);
      viewBlend = targetBlend;
      flipFromBlend = targetBlend;
      flipToBlend = targetBlend;
      flipActive = false;
      applyCamera();
      applyViewSettled();
      invalidate();
      return;
    }

    /* 切换阅读/书写视角：相机平滑回到该模式默认正常视角（居中、初始缩放与标准俯仰） */
    startCameraResetTween(520);
    flipFrom = pageGroup.rotation.z;
    flipTo = targetAngle;
    flipFromBlend = viewBlend;
    flipToBlend = targetBlend;
    if (Math.abs(flipTo - flipFrom) < 0.001) {
      setLeafPose(targetAngle, LEAF_CENTER_Y);
      viewBlend = targetBlend;
      applyCamera();
      applyViewSettled();
      invalidate();
      return;
    }
    flipStart = now();
    flipDur = Math.max(160, 620 * Math.abs(flipTo - flipFrom) / Math.PI);
    flipActive = true;
    pendingSettle = true;
    applyCamera();
    invalidate();
  }

  /* ================= 内容更新 ================= */
  /* 静态内容加载（初始化）：只呈现最终点位，不自动播放流程 */
  function updateContent() {
    updateInputCount();
    plan = buildPlan(input.value);
    updateMessages(plan);
    renderHomophones(plan);
    updateReadout(plan);
    if (dotsMesh) applyDots(plan.layout);
    if (fallbackMode) renderFallback(plan);

    animPlaying = false;
    animFinished = true;
    animTime = 0;
    animTotal = 0;
    animCursor = 0;
    flowT = null;
    flowFrontShown = false;
    flowBackShown = false;
    viewLocked = false;
    flipActive = false;
    pendingSettle = false;
    camFlowMix = 0;
    clearFocusImmediate();
    if (renderer && !fallbackMode) {
      viewBlend = view === 'writing' ? 1 : 0;
      setLeafPose(view === 'writing' ? Math.PI : 0, LEAF_CENTER_Y);
      if (slateGroup) {
        setSlateRestClosed();
        slateGroup.visible = true;
      }
      if (stylusGroup) {
        applyStylusRest();
        stylusGroup.visible = true;
      }
      setAllDots(1);
      applyCamera();
    }
    updateAnimControls();
    updateViewLock();
    invalidate();
  }

  /* 点击「确定生成」后的内容更新：统一校验反馈；通过后清零旧点位，自动切书写视角并播放完整闭环流程 */
  function applyInputContent() {
    updateInputCount();
    plan = buildPlan(input.value);
    updateMessages(plan);
    renderHomophones(plan);
    updateReadout(plan);
    if (dotsMesh) applyDots(plan.layout);

    if (fallbackMode) {
      renderFallback(plan);
      if (plan.dotCount > 0 && view === 'reading') setView('writing', true);
      updateAnimControls();
      updateViewLock();
      invalidate();
      return;
    }
    if (!renderer) {
      updateAnimControls();
      updateViewLock();
      invalidate();
      return;
    }

    var hasDots = plan.dotCount > 0;
    if (!hasDots) {
      animPlaying = false;
      animFinished = true;
      animTime = 0;
      animTotal = 0;
      animCursor = 0;
      flowT = null;
      flowFrontShown = false;
      flowBackShown = false;
      viewLocked = false;
      flipActive = false;
      pendingSettle = false;
      camFlowMix = 0;
      clearFocusImmediate();
      viewBlend = view === 'writing' ? 1 : 0;
      setLeafPose(view === 'writing' ? Math.PI : 0, LEAF_CENTER_Y);
      if (slateGroup) {
        setSlateRestClosed();
        slateGroup.visible = true;
      }
      if (stylusGroup) {
        applyStylusRest();
        stylusGroup.visible = true;
      }
      setAllDots(1);
      applyCamera();
      updateAnimControls();
      updateViewLock();
      invalidate();
      return;
    }

    /* 新点位先全部清零隐藏，由完整流程中第 4 步随落笔逐个凸起 */
    setAllDots(0);
    startWritingAnim();
  }

  /* 输入与快捷词只填充输入框，不解析、不触发生成 */
  function onInputChanged() {
    updateInputCount();
    if (homophonesEl && !homophonesEl.hidden) {
      homophonesEl.hidden = true;
      homophonesEl.innerHTML = '';
    }
  }

  /* 点击「确定生成」：统一解析、校验反馈并启动完整书写流程 */
  function confirmGenerate() {
    applyInputContent();
  }

  /* ================= 交互绑定 ================= */
  /* 屏幕坐标射线与当前可见点字页平面求交，返回页平面命中点 */
  function rayHitPage(clientX, clientY) {
    if (!camera) return null;
    if (!raycaster) {
      raycaster = new THREE.Raycaster();
      ndcVec = new THREE.Vector2();
    }
    var rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    ndcVec.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndcVec, camera);
    var o = raycaster.ray.origin, d = raycaster.ray.direction;
    if (Math.abs(d.y) <= 0.015) return null;
    var hitY = LEAF_CENTER_Y + 0.2;
    var tt = (hitY - o.y) / d.y;
    if (tt <= 0) return null;
    return { x: o.x + d.x * tt, z: o.z + d.z * tt };
  }

  function cellWorldCenter(la) {
    var cxRead = PAGE_CENTER_X + ((MARGIN_X + DOT_SPACING / 2 + la.col * CELL_PITCH) - PAGE_W / 2);
    return {
      x: view === 'writing' ? -cxRead : cxRead,
      z: (MARGIN_TOP + DOT_SPACING + la.line * LINE_PITCH) - PAGE_H / 2
    };
  }

  /* 命中盲文方（严格格区）；maxDist>0 时返回距离阈值内最近的盲文方，用于滚轮/捏合锚定 */
  function findCellAtPoint(hx, hz, maxDist) {
    var found = null;
    if (maxDist && maxDist > 0) {
      var bestD = maxDist * maxDist;
      for (var k = 0; k < plan.layout.length; k++) {
        var c = cellWorldCenter(plan.layout[k]);
        var dx = hx - c.x, dz = hz - c.z;
        var d2 = dx * dx + dz * dz;
        if (d2 <= bestD) { bestD = d2; found = c; }
      }
      return found;
    }
    var best = 1e9;
    for (var i = 0; i < plan.layout.length; i++) {
      var cc = cellWorldCenter(plan.layout[i]);
      var adx = Math.abs(hx - cc.x), adz = Math.abs(hz - cc.z);
      if (adx <= CELL_PITCH * 0.5 + 0.35 && adz <= LINE_PITCH * 0.5 + 0.35) {
        var dist2 = adx * adx + adz * adz;
        if (dist2 < best) { best = dist2; found = cc; }
      }
    }
    return found;
  }

  function findCellAtClient(clientX, clientY, maxDist) {
    var hit = rayHitPage(clientX, clientY);
    if (!hit) return null;
    return findCellAtPoint(hit.x, hit.z, maxDist);
  }

  /* 轻点/点击舞台：命中盲文方则平滑聚焦，命中空白且当前处于聚焦状态则复位到默认视角 */
  function handleStageTap(clientX, clientY) {
    if (fallbackMode || !renderer || !camera || !pageGroup) return;
    var t = now();
    /* 双击/双轻点复位（触屏与鼠标通用），同时切回旋转视角模式 */
    if (lastTapTime && (t - lastTapTime) <= 320 &&
        Math.abs(clientX - lastTapX) <= 28 && Math.abs(clientY - lastTapY) <= 28) {
      lastTapTime = 0;
      setCamMode('rotate');
      resetViewCamera(true);
      return;
    }
    lastTapTime = t;
    lastTapX = clientX;
    lastTapY = clientY;

    /* 完整流程/翻页期间只允许缩放、旋转、复位，不抢占流程相机做点位聚焦 */
    if (viewLocked || animPlaying || flipActive) return;

    var found = findCellAtClient(clientX, clientY, 0);
    if (found) {
      focusCellAt(found.x, FOCUS_TARGET_Y, found.z);
    } else if (focusActive || (focusPos && focusMix > 0.01) ||
               Math.abs(panX) > 0.005 || Math.abs(panY) > 0.005) {
      resetViewCamera(true);
    }
  }

  /* 切换 PC 左键拖拽模式，并同步按钮高亮与操作提示 */
  function setCamMode(mode) {
    camMode = (mode === 'pan') ? 'pan' : 'rotate';
    if (stage) stage.classList.toggle('mode-pan', camMode === 'pan');
    if (modeSeg) {
      var btns = modeSeg.querySelectorAll('button[data-mode]');
      for (var i = 0; i < btns.length; i++) {
        var b = btns[i];
        var on = b.getAttribute('data-mode') === camMode;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
    if (modeTip) {
      modeTip.textContent = camMode === 'pan'
        ? '左键拖拽平移书本 · 滚轮缩放 · 双击复位'
        : '左键拖拽旋转视角 · 滚轮缩放 · 双击复位';
    }
  }

  function startPinch() {
    var ids = Object.keys(activePointers);
    if (ids.length < 2) return;
    var a = activePointers[ids[0]], b = activePointers[ids[1]];
    var dx = a.x - b.x, dy = a.y - b.y;
    pinchStartDist = Math.sqrt(dx * dx + dy * dy) || 1;
    pinchStartZoom = zoom;
    pinchLastMidX = (a.x + b.x) * 0.5;
    pinchLastMidY = (a.y + b.y) * 0.5;
    pinchAnchorDone = false;
  }

  function bindStageControls() {
    stage.addEventListener('pointerdown', function (e) {
      if (fallbackMode || !renderer) return;
      var isMouse = e.pointerType === 'mouse';
      var isPen = e.pointerType === 'pen';
      /* 只绑定左键；右键完全保持浏览器默认行为，不拦截、不触发 3D 操作 */
      if ((isMouse || isPen) && e.button !== 0) return;
      /* 点击舞台内控制按钮时不启动拖拽/不捕获指针，避免吞掉按钮的 click 事件 */
      var target = e.target;
      if (target && target.closest && target.closest('button, a, input, select, textarea, [role="button"]')) return;
      e.preventDefault();
      if (stage.setPointerCapture) {
        try { stage.setPointerCapture(e.pointerId); } catch (err) {}
      }
      activePointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      pointerCount = Object.keys(activePointers).length;
      if (pointerCount === 1) {
        dragging = true;
        dragPointerId = e.pointerId;
        /* PC 鼠标左键跟随顶部模式切换；移动端单指固定为旋转 */
        dragMode = (isMouse || isPen) ? camMode : 'rotate';
        lastX = e.clientX;
        lastY = e.clientY;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        dragMoved = false;
        tapEligible = true;
        stage.classList.add('dragging');
      } else if (pointerCount === 2) {
        /* 进入双指手势：双指拖拽平移 + 捏合缩放，停止单指旋转并避免误触发轻点聚焦 */
        dragging = false;
        dragMoved = true;
        tapEligible = false;
        lastTapTime = 0;
        stage.classList.remove('dragging');
        startPinch();
      }
    });

    stage.addEventListener('pointermove', function (e) {
      if (fallbackMode || !renderer) return;
      var p = activePointers[e.pointerId];
      if (!p) return;
      p.x = e.clientX;
      p.y = e.clientY;
      if (pointerCount >= 2) {
        var ids = Object.keys(activePointers);
        if (ids.length >= 2) {
          var a = activePointers[ids[0]], b = activePointers[ids[1]];
          var pdx = a.x - b.x, pdy = a.y - b.y;
          var dist = Math.sqrt(pdx * pdx + pdy * pdy);
          var midX = (a.x + b.x) * 0.5;
          var midY = (a.y + b.y) * 0.5;
          if (pinchStartDist > 0.5) {
            /* 首次张开时若双指中点靠近某个盲文方，则平滑锚定到该方，便于单方级别观察 */
            if (!pinchAnchorDone && dist > pinchStartDist * 1.06) {
              pinchAnchorDone = true;
              if (!focusActive && !viewLocked && !animPlaying && !flipActive && !camTween) {
                var cell = findCellAtClient(midX, midY, 12);
                if (cell) {
                  focusCellAt(cell.x, FOCUS_TARGET_Y, cell.z);
                  if (camTween) {
                    camTween.manageZoom = false;
                    camTween.managePan = false; /* 缩放锚定不重置用户平移 */
                  }
                }
              }
            }
            if (camTween) {
              camTween.manageZoom = false;
              camTween.managePan = false;
            }
            /* 双指整体移动 → 平移书本；双指张开/合拢 → 缩放 */
            var stageW = stage.clientWidth || 852;
            var stageH = stage.clientHeight || 522;
            panX += (midX - pinchLastMidX) / stageW;
            panY += (midY - pinchLastMidY) / stageH;
            pinchLastMidX = midX;
            pinchLastMidY = midY;
            zoom = clampZoomValue(pinchStartZoom * pinchStartDist / dist);
            applyCamera();
            invalidate();
          }
        }
        return;
      }
      if (!dragging || e.pointerId !== dragPointerId) return;
      if (!dragMoved) {
        if (Math.abs(e.clientX - dragStartX) <= 5 && Math.abs(e.clientY - dragStartY) <= 5) return;
        dragMoved = true;
        lastTapTime = 0;
      }
      var dx = e.clientX - lastX;
      var dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      if (dragMode === 'pan') {
        /* 平移模式左键/双指拖拽：只做书本整体平移，不改变旋转与缩放 */
        if (camTween) camTween.managePan = false;
        var sw = stage.clientWidth || 852;
        var sh = stage.clientHeight || 522;
        panX += dx / sw;
        panY += dy / sh;
      } else {
        /* 左键/单指拖拽：只做视角旋转（水平 360° + 上下俯仰） */
        if (camTween) camTween.hasRot = false;
        yaw -= dx * 0.006;
        phi = clampPitch(phi - dy * 0.005);
      }
      applyCamera();
      invalidate();
    });

    function endPointer(e, allowTap) {
      if (!activePointers[e.pointerId]) return;
      delete activePointers[e.pointerId];
      pointerCount = Object.keys(activePointers).length;
      if (stage.releasePointerCapture) {
        try { stage.releasePointerCapture(e.pointerId); } catch (err2) {}
      }
      if (pointerCount === 0) {
        if (allowTap && dragging && tapEligible && !dragMoved && e.pointerId === dragPointerId) {
          handleStageTap(e.clientX, e.clientY);
        }
        dragging = false;
        tapEligible = false;
        dragMoved = false;
        dragPointerId = -1;
        dragMode = 'rotate';
        pinchStartDist = 0;
        stage.classList.remove('dragging');
      } else if (pointerCount === 1) {
        /* 双指松开一指后不立即转为拖拽，等待全部抬起 */
        dragging = false;
        tapEligible = false;
        dragMoved = true;
        pinchStartDist = 0;
        stage.classList.remove('dragging');
      } else if (pointerCount === 2) {
        startPinch();
      } else {
        pinchStartDist = 0;
      }
    }
    stage.addEventListener('pointerup', function (e) { endPointer(e, true); });
    stage.addEventListener('pointercancel', function (e) { endPointer(e, false); });
    stage.addEventListener('pointerleave', function (e) {
      if (pointerCount === 1 && dragging && e.buttons === 0) endPointer(e, false);
    });

    stage.addEventListener('wheel', function (e) {
      if (fallbackMode || !renderer) return;
      e.preventDefault();
      /* 未聚焦时在盲文方上向上滚轮：先平滑锚定该方，再继续按滚轮增量放大 */
      if (e.deltaY < 0 && !focusActive && !camTween && !viewLocked && !animPlaying && !flipActive) {
        var cell = findCellAtClient(e.clientX, e.clientY, 9);
        if (cell) {
          focusCellAt(cell.x, FOCUS_TARGET_Y, cell.z);
          if (camTween) {
            camTween.manageZoom = false;
            camTween.managePan = false; /* 缩放锚定不改变用户平移位置 */
          }
        }
      }
      if (camTween) camTween.manageZoom = false;
      zoom = clampZoomValue(zoom * Math.exp(e.deltaY * 0.0012));
      applyCamera();
      invalidate();
    }, { passive: false });

    stage.addEventListener('dblclick', function (e) {
      if (fallbackMode || !renderer) return;
      var target = e.target;
      if (target && target.closest && target.closest('button, a, input, select, textarea, [role="button"]')) return;
      setCamMode('rotate');
      resetViewCamera(true);
    });

    stage.addEventListener('keydown', function (e) {
      if (fallbackMode || !renderer) return;
      var handled = true;
      if (e.key === 'ArrowLeft') yaw += 0.12;
      else if (e.key === 'ArrowRight') yaw -= 0.12;
      else if (e.key === 'ArrowUp') phi = clampPitch(phi - 0.08);
      else if (e.key === 'ArrowDown') phi = clampPitch(phi + 0.08);
      else handled = false;
      if (handled) {
        e.preventDefault();
        if (camTween) camTween.hasRot = false;
        applyCamera();
        invalidate();
      }
    });
  }

  function bindQuickWords(el) {
    if (!el) return;
    el.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('button[data-word]') : null;
      if (!btn) return;
      input.value = btn.getAttribute('data-word') || '';
      onInputChanged();
      input.focus();
    });
  }

  function bindUI() {
    input.addEventListener('input', function () { onInputChanged(); });
    if (confirmBtn) confirmBtn.addEventListener('click', confirmGenerate);
    bindQuickWords(chipsEl);
    bindQuickWords(scenesEl);
    if (homophonesEl) {
      homophonesEl.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('button[data-homo-char]') : null;
        if (!btn || btn.disabled) return;
        var ch = btn.getAttribute('data-homo-char') || '';
        input.value = ch;
        onInputChanged();
        if (msgEl) {
          msgEl.className = 'br3d-msg is-note';
          msgEl.textContent = '已选择「' + ch + '」，点击「确定生成」开始演示。';
        }
        input.focus();
      });
    }

    viewSeg.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('button[data-view]') : null;
      if (!btn || btn.disabled) return;
      var next = btn.getAttribute('data-view');
      if (viewLocked || next === view) return;
      setView(next, true);
    });

    if (modeSeg) {
      modeSeg.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('button[data-mode]') : null;
        if (!btn) return;
        setCamMode(btn.getAttribute('data-mode'));
      });
      setCamMode('rotate');
    }

    if (playBtn) {
      playBtn.addEventListener('click', function () {
        if (!renderer || fallbackMode || !dotTargets.length || animFinished) return;
        if (animPlaying) {
          animPlaying = false;
          updateAnimControls();
          invalidate();
          return;
        }
        animPlaying = true;
        animLast = now();
        updateAnimControls();
        invalidate();
      });
    }
    if (replayBtn) {
      replayBtn.addEventListener('click', function () {
        if (!renderer || fallbackMode || !dotTargets.length) return;
        startWritingAnim();
      });
    }
    if (speedEl) {
      speedEl.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('button[data-speed]') : null;
        if (!btn) return;
        var s = parseFloat(btn.getAttribute('data-speed'));
        if (!s) return;
        animSpeed = s;
        updateAnimControls();
      });
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (rafId) { window.cancelAnimationFrame(rafId); rafId = 0; }
        if (flipActive) {
          if (pageGroup) {
            pageGroup.rotation.z = flipTo;
            pageGroup.position.y = LEAF_CENTER_Y;
          }
          viewBlend = flipToBlend;
          applyCamera();
          flipActive = false;
          needsRender = true;
          if (pendingSettle) {
            pendingSettle = false;
            applyViewSettled();
          }
        }
      } else {
        if (animPlaying) animLast = now();
        invalidate();
      }
    });
  }

  /* ================= 启动 ================= */
  function init() {
    /* 单页模式：每次打开/刷新均为空白演示状态 */
    input.value = '';

    bindUI();
    bindStageControls();

    var ok = initScene();
    if (!ok) {
      fallbackMode = true;
      stage.classList.add('is-fallback');
      if (fallbackEl) fallbackEl.hidden = false;
    }

    updateContent();
    setView('reading', false);
    if (ok) {
      resize();
      invalidate();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
