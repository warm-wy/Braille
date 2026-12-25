/* 教学页：表格生成、示例渲染、试写器 */
(function () {
  'use strict';

  var S = window.Scheme, U = window.UI;
  var $ = U.$, $$ = U.$$;

  /* 《国家通用盲文方案》PDF 附录 A：布莱尔盲文符号国际通用排列顺序（7 行，10/10/10/10/10/6/7） */
  var BRAILLE_ORDER_ROWS = [
    [[1], [1, 2], [1, 4], [1, 4, 5], [1, 5], [1, 2, 4], [1, 2, 4, 5], [1, 2, 5], [2, 4], [2, 4, 5]],
    [[1, 3], [1, 2, 3], [1, 3, 4], [1, 3, 4, 5], [1, 3, 5], [1, 2, 3, 4], [1, 2, 3, 4, 5], [1, 2, 3, 5], [2, 3, 4], [2, 3, 4, 5]],
    [[1, 3, 6], [1, 2, 3, 6], [1, 3, 4, 6], [1, 3, 4, 5, 6], [1, 3, 5, 6], [1, 2, 3, 4, 6], [1, 2, 3, 4, 5, 6], [1, 2, 3, 5, 6], [2, 3, 4, 6], [2, 3, 4, 5, 6]],
    [[1, 6], [1, 2, 6], [1, 4, 6], [1, 4, 5, 6], [1, 5, 6], [1, 2, 4, 6], [1, 2, 4, 5, 6], [1, 2, 5, 6], [2, 4, 6], [2, 4, 5, 6]],
    [[2], [2, 3], [2, 5], [2, 5, 6], [2, 6], [2, 3, 5], [2, 3, 5, 6], [2, 3, 6], [3, 5], [3, 5, 6]],
    [[3, 4], [3, 4, 5], [3, 4, 6], [3, 4, 5, 6], [3], [3, 6]],
    [[4], [4, 5], [4, 5, 6], [5], [4, 6], [5, 6], [6]]
  ];
  window.BRAILLE_ORDER_ROWS = BRAILLE_ORDER_ROWS;

  /* ---------- 声母表 ---------- */
  function buildShengmu() {
    var box = $('#tblShengmu');
    if (!box) return;
    var rows = [
      [['b'], ['p']], [['m'], ['f']], [['d'], ['t']],
      [['n'], ['l']], [['g', 'j'], ['k', 'q']], [['h', 'x'], ['zh']],
      [['ch'], ['sh']], [['r'], ['z']], [['c'], ['s']]
    ];
    function cellGroup(g) {
      var pts = S.INITIALS[g[0]];
      return '<td>' + U.cellHTML(pts, { size: 'sm' }) + '</td>' +
        '<td class="py">（' + pts.join(' ') + '）</td>' +
        '<td><b>' + g.join('、') + '</b></td>';
    }
    var html = '<thead><tr>' +
      '<th style="width:80px">盲文</th><th style="width:72px">点位</th><th style="width:70px">声母</th>' +
      '<th style="width:80px">盲文</th><th style="width:72px">点位</th><th style="width:70px">声母</th>' +
      '</tr></thead><tbody>';
    rows.forEach(function (pair) {
      html += '<tr>' + cellGroup(pair[0]) + cellGroup(pair[1]) + '</tr>';
    });
    html += '</tbody>';
    box.innerHTML = html;
  }

  /* ---------- 韵母表 ---------- */
  function buildYunmu() {
    var box = $('#tblYunmu');
    if (!box) return;
    var rows = [
      [['a'], ['o', 'e']], [['i'], ['u']], [['ü'], ['er']],
      [['ai'], ['ao']], [['ei'], ['ou']], [['ia'], ['iao']],
      [['ie'], ['iou']], [['ua'], ['uai']], [['uei'], ['uo']],
      [['üe'], ['an']], [['ang'], ['en']], [['eng'], ['ian']],
      [['iang'], ['in']], [['ing'], ['uan']], [['uang'], ['uen']],
      [['ong', 'ueng'], ['üan']], [['ün'], ['iong']]
    ];
    function cellGroup(g) {
      var pts = S.FINALS[g[0]];
      return '<td>' + U.cellHTML(pts, { size: 'sm' }) + '</td>' +
        '<td class="py">（' + pts.join(' ') + '）</td>' +
        '<td><b>' + g.join('、') + '</b></td>';
    }
    var html = '<thead><tr>' +
      '<th style="width:80px">盲文</th><th style="width:72px">点位</th><th style="width:70px">韵母</th>' +
      '<th style="width:80px">盲文</th><th style="width:72px">点位</th><th style="width:70px">韵母</th>' +
      '</tr></thead><tbody>';
    rows.forEach(function (pair) {
      html += '<tr>' + cellGroup(pair[0]) + cellGroup(pair[1]) + '</tr>';
    });
    html += '</tbody>';
    box.innerHTML = html;
  }

  /* ---------- 声调表 ---------- */
  function buildShengdiao() {
    var box = $('#tblShengdiao');
    if (!box) return;
    var rows = [
      ['阴平', '1'], ['阳平', '2'], ['上声', '3'], ['去声', '4']
    ];
    var html = '<thead><tr><th style="width:110px">盲文</th><th style="width:110px">点位</th><th>声调</th></tr></thead><tbody>';
    rows.forEach(function (r) {
      var pts = S.TONES[r[1]].points;
      html += '<tr><td>' + U.cellHTML(pts, { size: 'sm' }) + '</td>' +
        '<td class="py">（' + pts.join(' ') + '）</td>' +
        '<td><b>' + r[0] + '</b></td></tr>';
    });
    html += '<tr><td><span style="color:var(--muted);font-size:13px">不设符号</span></td><td class="py">—</td><td><b>轻声</b></td></tr>';
    html += '</tbody>';
    box.innerHTML = html;
  }

  /* ---------- 标点表 ---------- */
  function buildPunct() {
    var box = $('#tblPunct');
    if (!box) return;
    var html = '<thead><tr><th style="width:120px">名称</th><th style="width:90px">标点</th><th style="width:280px">盲文（起 / 止）</th><th>点位</th></tr></thead><tbody>';
    S.PUNCT.forEach(function (p) {
      var cells = p.cells.concat(p.tail && p.tail.length ? ['／'] : []).concat(p.tail || []);
      var cellsHTML = '';
      p.cells.forEach(function (c) { cellsHTML += U.cellHTML(c, { size: 'xs' }); });
      if (p.tail && p.tail.length) {
        cellsHTML += '<span style="color:var(--dot-empty);margin:0 6px">/</span>';
        p.tail.forEach(function (c) { cellsHTML += U.cellHTML(c, { size: 'xs' }); });
      }
      var ptsText = p.cells.map(function (c) { return '（' + c.join(' ') + '）'; }).join('');
      if (p.tail && p.tail.length) {
        ptsText += '　' + p.tail.map(function (c) { return '（' + c.join(' ') + '）'; }).join('');
      }
      var noMark = /^(拉丁|希腊)字母[大小]写号$/.test(p.name);
      html += '<tr><td><b>' + p.name + '</b></td><td>' + (noMark ? '' : p.mark) + '</td>' +
        '<td><div class="cells" style="gap:4px">' + cellsHTML + '</div></td>' +
        '<td class="py">' + ptsText + '</td></tr>';
    });
    html += '</tbody>';
    box.innerHTML = html;
  }

  /* ---------- 简写表（11.1） ---------- */
  function buildJianxie() {
    var box = $('#tblJianxie');
    if (!box) return;
    var rows = [
      { w: '的', py: 'de', full: [[1, 4, 5], [2, 6]], short: [[1, 4, 5]] },
      { w: '么', py: 'me', full: [[1, 3, 4], [2, 6]], short: [[1, 3, 4]] },
      { w: '你', py: 'nǐ', full: [[1, 3, 4, 5], [2, 4], [3]], short: [[1, 3, 4, 5]] },
      { w: '他', py: 'tā', full: [[2, 3, 4, 5], [3, 5]], short: [[2, 3, 4, 5]] },
      { w: '她', py: 'tā', full: [[2, 3, 4, 5], [3, 5], [1]], short: [[2, 3, 4, 5], [3, 5]] },
      { w: '它', py: 'tā', full: [[4], [2, 3, 4, 5], [3, 5]], short: [[4], [2, 3, 4, 5]] }
    ];
    var html = '<thead><tr><th style="width:90px">词语</th><th style="width:120px">读音</th><th>完整写法</th><th>简写形式</th></tr></thead><tbody>';
    rows.forEach(function (r) {
      html += '<tr><td><b>' + r.w + '</b></td><td class="py">' + r.py + '</td>' +
        '<td><div class="cells">' + U.cellsHTML(r.full, { size: 'xs' }) + '</div></td>' +
        '<td><div class="cells">' + U.cellsHTML(r.short, { size: 'xs' }) + '</div></td></tr>';
    });
    html += '</tbody>';
    box.innerHTML = html;
    window.BRAILLE_JIANXIE = rows;
  }

  /* ---------- 数字表 ---------- */
  function buildDigits() {
    var box = $('#tblDigits');
    if (!box) return;
    var html = '<thead><tr><th>数字</th><th>盲文</th><th>点位</th><th>数字</th><th>盲文</th><th>点位</th></tr></thead><tbody>';
    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
    for (var i = 0; i < keys.length; i += 2) {
      var a = keys[i], b = keys[i + 1];
      html += '<tr><td><b>' + (a === '0' ? '0' : a) + '</b></td><td>' + U.cellHTML(S.DIGITS[a], { size: 'xs' }) + '</td>' +
        '<td class="py">（' + S.DIGITS[a].join(' ') + '）</td>' +
        '<td><b>' + (b === '0' ? '0' : b) + '</b></td><td>' + (b ? U.cellHTML(S.DIGITS[b], { size: 'xs' }) : '') + '</td>' +
        '<td class="py">' + (b ? '（' + S.DIGITS[b].join(' ') + '）' : '') + '</td></tr>';
    }
    html += '</tbody>';
    box.innerHTML = html;
  }

  /* ---------- 英语字母表 ---------- */
  function buildEnglish() {
    var box = $('#tblEnglish');
    if (!box) return;
    var letters = 'abcdefghijklmnopqrstuvwxyz'.split('');
    var html = '<thead><tr><th>字母</th><th>盲文</th><th>字母</th><th>盲文</th><th>字母</th><th>盲文</th></tr></thead><tbody>';
    for (var i = 0; i < letters.length; i += 3) {
      html += '<tr>';
      for (var j = i; j < i + 3; j++) {
        var L = letters[j];
        if (!L) { html += '<td></td><td></td>'; continue; }
        html += '<td><b>' + L + '</b></td><td>' + U.cellHTML(S.ENGLISH[L], { size: 'xs' }) + '</td>';
      }
      html += '</tr>';
    }
    html += '</tbody>';
    box.innerHTML = html;
  }

  /* ---------- 附录 A 排列顺序 ---------- */
  function buildOrder() {
    var box = $('#tblOrder');
    if (box) {
      var rowNames = ['第一行', '第二行', '第三行', '第四行', '第五行', '第六行', '第七行'];
      box.innerHTML = BRAILLE_ORDER_ROWS.map(function (row, ri) {
        var cells = row.map(function (pts) {
          return '<div class="order-cell" title="点位 ' + pts.join(' ') + '">' +
            U.cellHTML(pts, { size: 'xs' }) + '</div>';
        }).join('');
        return '<div class="order-row"><span class="order-label">' + rowNames[ri] + '</span>' +
          '<div class="cells order-cells">' + cells + '</div></div>';
      }).join('');
    }
    var binary = $('#tblOrderBinary');
    if (binary) {
      var out = '';
      for (var bits = 1; bits < 64; bits++) {
        var pts = [];
        for (var d = 1; d <= 6; d++) if (bits & (1 << (d - 1))) pts.push(d);
        out += '<div class="order-cell" title="点位 ' + pts.join(' ') + '">' +
          U.cellHTML(pts, { size: 'xs' }) + '</div>';
      }
      binary.innerHTML = '<div class="cells order-cells">' + out + '</div>';
    }
  }

  /* ---------- 附录 B/C 示例：全部由 BrailleUtil → scheme.js 引擎生成 ---------- */
  function renderBrailleAttrs() {
    var BU = window.BrailleUtil;
    if (!BU) return;
    function fail(el, msg) {
      el.innerHTML = '<span style="color:var(--bad);font-size:13px">' + msg + '</span>';
    }
    $$('[data-braille-digits]').forEach(function (el) {
      var r = BU.fromDigits(el.getAttribute('data-braille-digits'));
      if (!r.ok) { fail(el, r.error || '无法生成数字盲文'); return; }
      el.innerHTML = U.cellsHTML(r.cells, { size: el.getAttribute('data-size') || 'sm' });
    });
    $$('[data-braille-letters]').forEach(function (el) {
      var r = BU.fromLetters(el.getAttribute('data-braille-letters'));
      if (!r.ok) { fail(el, r.error || '无法生成字母盲文'); return; }
      el.innerHTML = U.cellsHTML(r.cells, { size: el.getAttribute('data-size') || 'sm' });
    });
    $$('[data-braille-text]').forEach(function (el) {
      var r = BU.convert(el.getAttribute('data-braille-text'));
      if (!r.ok || !r.cells.length) { fail(el, r.error || '无法生成盲文'); return; }
      el.innerHTML = U.cellsHTML(r.cells, { size: el.getAttribute('data-size') || 'sm' });
    });
    $$('[data-braille-sign]').forEach(function (el) {
      var kind = el.getAttribute('data-braille-sign');
      var pts = null;
      if (kind === 'digit') {
        var dr = BU.fromDigits('0');
        if (dr.ok) pts = dr.cellItems[0].pts;
      } else if (kind === 'upper' || kind === 'lower') {
        var lr = BU.fromLetters(kind === 'upper' ? 'A' : 'a');
        if (lr.ok) pts = lr.cellItems[0].pts;
      }
      if (!pts) { fail(el, '无法生成引导符'); return; }
      el.innerHTML = U.cellsHTML([pts], { size: el.getAttribute('data-size') || 'sm' });
    });
  }

  /* ---------- 示例渲染 ---------- */
  function renderExamples() {
    $$('.example').forEach(function (item) {
      var target = item.querySelector('.cells');
      if (!target || !item.dataset.py) return;
      var groups = item.dataset.py.split('|');
      var isRaw = item.dataset.raw === '1';
      var size = item.dataset.size || 'sm';
      var cells = [];
      var gaps = [];
      try {
        groups.forEach(function (group, gi) {
          var tokens = group.trim().split(/\s+/).filter(Boolean);
          if (!tokens.length) return;
          if (gi > 0 && cells.length) gaps[cells.length] = true;
          tokens.forEach(function (tk) {
            if (tk === '他' || tk === '它' || tk === '她') {
              cells = cells.concat(S.syllableToCells('ta1', tk));
            } else if (isRaw) {
              cells = cells.concat(rawSyllable(tk));
            } else {
              cells = cells.concat(S.syllableToCells(tk));
            }
          });
        });
        target.innerHTML = U.cellsHTML(cells, { size: size, gaps: gaps });
        target.title = cells.map(S.pointsToUnicode).join('');
      } catch (e) {
        target.innerHTML = '<span style="color:var(--bad);font-size:13px">' + e.message + '</span>';
      }
    });
  }

  // 9.2 条原文写法：不省写声调
  function rawSyllable(tk) {
    var p = S.parseSyllable(tk);
    if (!p) return [];
    var sp = S.splitSyllable(p.pinyin);
    var cells = [];
    if (sp.initial) cells.push(S.INITIALS[sp.initial].slice());
    if (sp.final) cells.push(S.FINALS[sp.final].slice());
    var tp = S.TONES[p.tone].points;
    if (tp.length) cells.push(tp.slice());
    return cells;
  }

  /* ---------- 试写器 ---------- */
  function initConverter() {
    var input = $('#convInput'), out = $('#convOut'), btn = $('#convBtn');
    if (!input || !out || !btn) return;
    function run() {
      var text = input.value.trim();
      out.innerHTML = '';
      if (!text) return;
      var tokens = text.split(/\s+/);
      var rows = [];
      try {
        tokens.forEach(function (tk) {
          var isChar = tk === '他' || tk === '它' || tk === '她';
          var cells = isChar ? S.syllableToCells('ta1', tk) : S.syllableToCells(tk);
          var py = isChar ? 'ta1' : tk;
          rows.push({ py: py, show: isChar ? tk : S.toneMark(tk), cells: cells });
        });
      } catch (e) {
        out.innerHTML = '<div class="err">' + e.message + '<br>请使用带数字声调的拼音，例如 zhong1 guo2。</div>';
        return;
      }
      var html = '';
      rows.forEach(function (r) {
        var uni = r.cells.map(S.pointsToUnicode).join('');
        html += '<div class="line"><span class="py">' + r.show + '</span>' +
          U.cellsHTML(r.cells, { size: 'sm' }) +
          '<span class="py" style="min-width:auto">' + uni + '</span></div>';
      });
      out.innerHTML = html;
    }
    btn.addEventListener('click', run);
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') run(); });
    $('#convClear').addEventListener('click', function () { input.value = ''; out.innerHTML = ''; input.focus(); });
    $$('[data-try]').forEach(function (b) {
      b.addEventListener('click', function () { input.value = b.dataset.try; run(); });
    });
    run();
  }

  /* ---------- 声母/声调小演示 ---------- */
  function buildDemos() {
    var g = $('#shengmuDemo');
    if (g) {
      g.innerHTML = '<div class="chip-row">' +
        [['g', 'gāo（高）'], ['j', 'jī（机）'], ['k', 'kāi（开）'], ['q', 'qīng（青）'], ['h', 'hǎo（好）'], ['x', 'xīn（心）']]
          .map(function (p) {
            return '<span class="chip">' + p[0] + ' ' + p[1] + ' ' + U.cellHTML(S.INITIALS[p[0]], { size: 'xs' }) + '</span>';
          }).join('') + '</div>';
    }
    var t = $('#shengdiaoDemo');
    if (t) {
      t.innerHTML = '<div class="chip-row">' +
        [['mā', 'ma1'], ['má', 'ma2'], ['mǎ', 'ma3'], ['mà', 'ma4']].map(function (p) {
          var cells = S.syllableToCells(p[1]);
          return '<span class="chip"><span>' + p[0] + '</span><span class="cells">' +
            U.cellsHTML(cells, { size: 'xs' }) + '</span></span>';
        }).join('') + '</div>';
    }
  }

  /* ---------- 读本式翻页 ---------- */
  function initBook() {
    var book = $('#book'), pages = $$('#bookPages > section');
    if (!book || !pages.length) return;
    var tocBtns = $$('#bookToc button');
    var current = 0;

    function pageTitle(page) {
      var h = page.querySelector('.sec-head h2') || page.querySelector('h1');
      return h ? h.textContent.trim() : '封面';
    }
    function scrollBook() {
      book.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    function show(i, updateHash) {
      if (i < 0 || i >= pages.length) return;
      current = i;
      pages.forEach(function (p, k) { p.classList.toggle('on', k === i); });
      tocBtns.forEach(function (b) {
        b.classList.toggle('on', pages[i].id === b.dataset.target);
      });
      $('#bookPageNo').textContent = (i + 1) + ' / ' + pages.length;
      $('#bookRunChapter').textContent = pageTitle(pages[i]);
      $('#bookProgressText').textContent = '第 ' + (i + 1) + ' / ' + pages.length + ' 页';
      $('#bookProgressBar').style.width = ((i + 1) / pages.length * 100) + '%';
      $('#bookPrev').disabled = i === 0;
      $('#bookNext').disabled = i === pages.length - 1;
      if (updateHash !== false) {
        try {
          if (pages[i].id === 'cover') {
            history.replaceState(null, '', location.pathname + location.search);
          } else {
            history.replaceState(null, '', '#' + pages[i].id);
          }
        } catch (e) {}
      }
      document.dispatchEvent(new CustomEvent('book:page', {
        detail: { id: pages[i].id, title: pageTitle(pages[i]), index: i }
      }));
    }
    function go(id) {
      for (var k = 0; k < pages.length; k++) {
        if (pages[k].id === id) { show(k); scrollBook(); return; }
      }
    }

    tocBtns.forEach(function (b) {
      b.addEventListener('click', function () { go(b.dataset.target); });
    });
    $('#bookPrev').addEventListener('click', function () { show(current - 1); scrollBook(); });
    $('#bookNext').addEventListener('click', function () { show(current + 1); scrollBook(); });
    $('#coverStart').addEventListener('click', function () { go('s1'); });

    document.addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.target.closest && e.target.closest('#b3dStage')) return;
      if (document.body.classList.contains('quiz-open')) return;
      if (e.key === 'ArrowRight') { show(current + 1); scrollBook(); }
      else if (e.key === 'ArrowLeft') { show(current - 1); scrollBook(); }
    });

    var start = -1;
    var hash = (location.hash || '').replace('#', '');
    for (var k = 0; k < pages.length; k++) {
      if (pages[k].id === hash) { start = k; break; }
    }
    show(start === -1 ? 0 : start, false);
  }

  /* ---------- 3D 盲文方教具（three.js） ---------- */
  function initBraille3D() {
    var stage = $('#b3dStage'), canvas = $('#b3dCanvas'), pad = $('#b3dPad');
    if (!stage || !canvas) return;
    var dotsOn = { 1: true, 2: false, 3: true, 4: false, 5: false, 6: true };
    var padBtns = pad ? $$('button', pad) : [];

    function readout() {
      var pts = [];
      for (var n = 1; n <= 6; n++) if (dotsOn[n]) pts.push(n);
      padBtns.forEach(function (b) {
        var state = !!dotsOn[Number(b.dataset.dot)];
        b.classList.toggle('on', state);
        b.setAttribute('aria-pressed', state ? 'true' : 'false');
      });
      $('#b3dPoints').textContent = pts.length ? '点位 ' + pts.join('、') : '无凸点';
      $('#b3dUnicode').textContent = S.pointsToUnicode(pts);
    }

    var THREE = window.THREE;
    var renderer = null;
    if (THREE) {
      try {
        renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
      } catch (e) {
        renderer = null;
      }
    }
    if (!renderer) {
      var fb = $('#b3dFallback');
      if (fb) fb.hidden = false;
      canvas.style.display = 'none';
      padBtns.forEach(function (b) {
        b.addEventListener('click', function () {
          dotsOn[Number(b.dataset.dot)] = !dotsOn[Number(b.dataset.dot)];
          readout();
        });
      });
      readout();
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if ('outputEncoding' in renderer) renderer.outputEncoding = THREE.sRGBEncoding;

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(34, 1, 1, 5000);
    camera.position.set(0, 42, 820);
    camera.lookAt(0, 0, 0);

    var pivot = new THREE.Group();
    pivot.rotation.set(-0.2, 0.34, 0);
    scene.add(pivot);

    scene.add(new THREE.HemisphereLight(0xffffff, 0xc9c0ad, 1.0));
    var key = new THREE.DirectionalLight(0xffffff, 0.85);
    key.position.set(-230, 300, 460);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -280;
    key.shadow.camera.right = 280;
    key.shadow.camera.top = 320;
    key.shadow.camera.bottom = -320;
    key.shadow.camera.near = 100;
    key.shadow.camera.far = 1400;
    key.shadow.bias = -0.0006;
    scene.add(key);
    var fill = new THREE.DirectionalLight(0xffffff, 0.3);
    fill.position.set(260, -160, 320);
    scene.add(fill);

    function roundedRect(w, h, r) {
      var s = new THREE.Shape();
      var x = -w / 2, y = -h / 2;
      s.moveTo(x + r, y);
      s.lineTo(x + w - r, y);
      s.quadraticCurveTo(x + w, y, x + w, y + r);
      s.lineTo(x + w, y + h - r);
      s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      s.lineTo(x + r, y + h);
      s.quadraticCurveTo(x, y + h, x, y + h - r);
      s.lineTo(x, y + r);
      s.quadraticCurveTo(x, y, x + r, y);
      return s;
    }

    var plateGeo = new THREE.ExtrudeGeometry(roundedRect(260, 360, 20), {
      depth: 12, steps: 1, curveSegments: 22,
      bevelEnabled: true, bevelThickness: 4, bevelSize: 4, bevelSegments: 4
    });
    plateGeo.computeBoundingBox();
    var bb = plateGeo.boundingBox;
    plateGeo.translate(0, 0, -(bb.max.z + bb.min.z) / 2);
    var front = (bb.max.z - bb.min.z) / 2;

    var plate = new THREE.Mesh(plateGeo, new THREE.MeshStandardMaterial({
      color: 0xfffdf7, roughness: 0.9, metalness: 0
    }));
    plate.castShadow = true;
    plate.receiveShadow = true;
    pivot.add(plate);

    function holeTexture() {
      var c = document.createElement('canvas');
      c.width = c.height = 128;
      var ctx = c.getContext('2d');
      var grd = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
      grd.addColorStop(0, '#4b4338');
      grd.addColorStop(0.5, '#6d6353');
      grd.addColorStop(1, '#c9bfae');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(64, 64, 62, 0, Math.PI * 2);
      ctx.fill();
      var tex = new THREE.CanvasTexture(c);
      if ('encoding' in tex) tex.encoding = THREE.sRGBEncoding;
      return tex;
    }

    var dotMat = new THREE.MeshStandardMaterial({ color: 0xc4422a, roughness: 0.36, metalness: 0.02 });
    var holeMat = new THREE.MeshStandardMaterial({ map: holeTexture(), roughness: 1, metalness: 0 });
    var dots = {};
    var hitObjects = [];
    var OFF = front - 44;

    function makeDot(n, x, y) {
      var hole = new THREE.Mesh(new THREE.CircleGeometry(25, 40), holeMat);
      hole.position.set(x, y, front + 0.12);
      hole.userData.dot = n;
      pivot.add(hole);
      hitObjects.push(hole);

      var g = new THREE.Group();
      var cyl = new THREE.Mesh(new THREE.CylinderGeometry(22, 23, 12, 36), dotMat);
      cyl.rotation.x = Math.PI / 2;
      cyl.position.z = 6;
      var dome = new THREE.Mesh(
        new THREE.SphereGeometry(22, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2), dotMat
      );
      dome.rotation.x = Math.PI / 2;
      dome.position.z = 12;
      [cyl, dome].forEach(function (m) {
        m.castShadow = true;
        m.receiveShadow = true;
        m.userData.dot = n;
        g.add(m);
      });
      g.position.set(x, y, OFF);
      pivot.add(g);
      hitObjects.push(g);
      dots[n] = { group: g, target: OFF };
    }

    var colX = [-48, 48];
    var rowY = [116, 0, -116];
    makeDot(1, colX[0], rowY[0]);
    makeDot(4, colX[1], rowY[0]);
    makeDot(2, colX[0], rowY[1]);
    makeDot(5, colX[1], rowY[1]);
    makeDot(3, colX[0], rowY[2]);
    makeDot(6, colX[1], rowY[2]);

    var labels = {};
    function numberSprite(n, text, x, y) {
      var c = document.createElement('canvas');
      c.width = c.height = 64;
      var ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 34px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 32, 35);
      var tex = new THREE.CanvasTexture(c);
      if ('encoding' in tex) tex.encoding = THREE.sRGBEncoding;
      var spr = new THREE.Sprite(new THREE.SpriteMaterial({
        map: tex, color: 0x8b8375, transparent: true, depthWrite: false
      }));
      spr.scale.set(32, 32, 1);
      spr.position.set(x, y, front + 0.6);
      pivot.add(spr);
      labels[n] = spr;
    }
    numberSprite(1, '1', -112, rowY[0]);
    numberSprite(2, '2', -112, rowY[1]);
    numberSprite(3, '3', -112, rowY[2]);
    numberSprite(4, '4', 112, rowY[0]);
    numberSprite(5, '5', 112, rowY[1]);
    numberSprite(6, '6', 112, rowY[2]);

    function syncDots() {
      for (var n = 1; n <= 6; n++) {
        if (dots[n]) dots[n].target = dotsOn[n] ? front + 0.4 : OFF;
        if (labels[n]) labels[n].material.color.set(dotsOn[n] ? 0xb84c2b : 0x8b8375);
      }
      readout();
    }
    function toggleDot(n) {
      dotsOn[n] = !dotsOn[n];
      syncDots();
    }

    padBtns.forEach(function (b) {
      b.addEventListener('click', function () { toggleDot(Number(b.dataset.dot)); });
    });

    var drag = null, moved = false;
    var raycaster = new THREE.Raycaster();
    var pointer = new THREE.Vector2();

    function dotFromObject(obj) {
      while (obj) {
        if (obj.userData && obj.userData.dot) return obj.userData.dot;
        obj = obj.parent;
      }
      return 0;
    }
    function hitDot(e) {
      var rect = canvas.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      var hits = raycaster.intersectObjects(hitObjects, true);
      return hits.length ? dotFromObject(hits[0].object) : 0;
    }

    stage.addEventListener('pointerdown', function (e) {
      stage.focus({ preventScroll: true });
      drag = { x: e.clientX, y: e.clientY, rx: pivot.rotation.x, ry: pivot.rotation.y };
      moved = false;
      stage.classList.add('dragging');
      if (stage.setPointerCapture) stage.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    stage.addEventListener('pointermove', function (e) {
      if (drag) {
        var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
        pivot.rotation.y = drag.ry + dx * 0.008;
        pivot.rotation.x = Math.max(-1.15, Math.min(1.15, drag.rx + dy * 0.006));
        return;
      }
      stage.style.cursor = hitDot(e) ? 'pointer' : '';
    });
    stage.addEventListener('pointerleave', function () {
      if (!drag) stage.style.cursor = '';
    });
    function endDrag(e) {
      if (!drag) return;
      stage.classList.remove('dragging');
      if (stage.hasPointerCapture && stage.hasPointerCapture(e.pointerId)) {
        stage.releasePointerCapture(e.pointerId);
      }
      if (!moved) {
        var n = hitDot(e);
        if (n) toggleDot(n);
      }
      drag = null;
    }
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);

    function resetView() {
      pivot.rotation.set(-0.2, 0.34, 0);
    }
    stage.addEventListener('dblclick', resetView);
    stage.addEventListener('keydown', function (e) {
      if (/^[1-6]$/.test(e.key)) { toggleDot(Number(e.key)); e.preventDefault(); return; }
      if (e.key === 'ArrowLeft') pivot.rotation.y -= 0.1;
      else if (e.key === 'ArrowRight') pivot.rotation.y += 0.1;
      else if (e.key === 'ArrowUp') pivot.rotation.x += 0.08;
      else if (e.key === 'ArrowDown') pivot.rotation.x -= 0.08;
      else return;
      pivot.rotation.x = Math.max(-1.15, Math.min(1.15, pivot.rotation.x));
      e.preventDefault();
    });

    $('#b3dReset').addEventListener('click', resetView);
    $('#b3dClear').addEventListener('click', function () {
      for (var n = 1; n <= 6; n++) dotsOn[n] = false;
      syncDots();
    });

    function resize() {
      var r = stage.getBoundingClientRect();
      var w = Math.max(1, Math.round(r.width));
      var h = Math.max(1, Math.round(r.height));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    resize();
    setTimeout(resize, 300);
    if (window.ResizeObserver) new ResizeObserver(resize).observe(stage);
    else window.addEventListener('resize', resize);

    syncDots();
    var last = performance.now();
    function loop(now) {
      var dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      for (var n = 1; n <= 6; n++) {
        var d = dots[n];
        if (d) d.group.position.z += (d.target - d.group.position.z) * Math.min(1, dt * 9);
      }
      if (stage.offsetParent !== null) renderer.render(scene, camera);
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }

  document.addEventListener('DOMContentLoaded', function () {
    buildShengmu();
    buildYunmu();
    buildShengdiao();
    buildPunct();
    buildJianxie();
    buildDigits();
    buildEnglish();
    buildOrder();
    buildDemos();
    renderExamples();
    renderBrailleAttrs();
    initConverter();
    initBraille3D();
    initBook();
  });
})();
