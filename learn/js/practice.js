/* 练习页：闯关式“看汉字写盲文 / 看盲文写汉字”，含关卡地图与错题集 */
(function () {
  'use strict';

  var S = window.Scheme, U = window.UI;
  var $ = U.$, $$ = U.$$, el = U.el;
  var LEVELS = window.LEVELS || [];
  var PKEY = 'braillePractice.progress.v1';
  var MKEY = 'braillePractice.mistakes.v1';
  var PAGE = document.body.getAttribute('data-practice-page') || 'levels';
  var FIXED_MODE = document.body.getAttribute('data-mode') || '';

  var MODE_NAME = { han2br: '看汉字写盲文', br2han: '看盲文写汉字' };

  var state = {
    mode: 'han2br',
    view: 'map',          // map | quiz | result
    drill: false,
    levelIdx: 0,
    questions: [],
    idx: 0,
    segIdx: 0,
    segAnswers: [],
    allAnswers: [],
    segErrors: [],
    dots: [],
    locked: false,
    answered: false,
    questionWrong: false,
    finished: false,
    qGen: 0,
    nextAction: null,
    results: [],
    drillIds: [],
    lastDrill: null,
    done: 0,
    right: 0,
    streak: 0,
    seconds: 0,
    started: false,
    timer: null
  };

  /* ---------- 本地存储 ---------- */
  var memStore = {};
  function readStore(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return memStore[key] || fallback;
    }
  }
  function writeStore(key, val) {
    memStore[key] = val;
    try { window.localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  /* ---------- 小工具 ---------- */
  function escapeHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function stripPunct(str) {
    var out = '';
    String(str).split('').forEach(function (ch) {
      if (!S.isPunctChar(ch)) out += ch;
    });
    return out;
  }
  function analysisListHTML(items) {
    var list = (items || []).filter(function (a) { return a && a.text; });
    if (!list.length) return '';
    return '<ul class="fb-analysis">' + list.map(function (a) {
      return '<li class="' + (a.type === 'tip' ? 'tip' : 'fb-err') + '">' + escapeHtml(a.text) + '</li>';
    }).join('') + '</ul>';
  }
  function fbBanner(ok, title) {
    return '<div class="fb-result"><span class="fb-icon" aria-hidden="true">' + (ok ? '✓' : '✕') + '</span><span class="fb-title">' + escapeHtml(title) + '</span></div>';
  }
  function fbAnswerCard(w, p, cells, label) {
    return '<div class="fb-answer-card">' +
      '<div class="fb-answer-head"><span class="fb-tag">' + escapeHtml(label || '正确答案') + '</span>' +
      (w ? '<span class="fb-answer-sub">' + escapeHtml(w) + '</span>' : '') +
      (p ? '<span class="fb-answer-py">' + escapeHtml(p) + '</span>' : '') + '</div>' +
      (cells && cells.length ? '<div class="answer-reveal"><span class="cells">' + U.cellsHTML(cells, { size: 'sm' }) + '</span></div>' : '') +
      '</div>';
  }
  function normalizePy(str) {
    return String(str).toLowerCase().replace(/[^a-zü]/g, '');
  }
  function levelById(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i];
    return null;
  }
  function levelIndex(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return i;
    return 0;
  }
  function levelStars(id) {
    var pg = readStore(PKEY, {});
    var rec = (pg[state.mode] || {})[id];
    var lv = levelById(id);
    if (!rec || !lv) return 0;
    var b = rec.best || 0;
    if (b >= 0.999) return 3;
    if (b >= 0.9) return 2;
    if (b >= lv.pass) return 1;
    return 0;
  }


  /* ---------- 题目构造 ---------- */
  /* 按标点切成分句，逐句作答，避免一次书写过长 */
  function splitSegments(w) {
    var out = [], buf = '';
    String(w).split('').forEach(function (ch) {
      buf += ch;
      if (S.isPunctChar(ch)) { out.push(buf); buf = ''; }
    });
    if (buf) out.push(buf);
    return out;
  }

  /* p 按空格分词，标点紧贴词尾；短题按标点分句，短文整段一次作答 */
  function buildQuestion(item) {
    var texts = item.lv === 'passage' ? [String(item.w)] : splitSegments(item.w);
    var tokens = String(item.p).trim().split(/\s+/);
    var chars = [];
    String(item.w).split('').forEach(function (ch) {
      if (!S.isPunctChar(ch)) chars.push(ch);
    });
    var segs = texts.map(function (t) {
      return { text: t, cells: [], tokens: [], tokenSet: {} };
    });
    var si = 0, ci = 0;
    tokens.forEach(function (tok, ti) {
      S.splitToken(tok).forEach(function (part) {
        if (si >= segs.length) si = segs.length - 1;
        var seg = segs[si];
        if (!seg.tokenSet[ti]) { seg.tokenSet[ti] = true; seg.tokens.push(tok); }
        if (part.kind === 'punct') {
          S.punctCells(part.text).forEach(function (pts) {
            seg.cells.push({ pts: pts, role: 'punct', sym: part.text, char: part.text, wordIdx: ti });
          });
          if (si < segs.length - 1) si++;
        } else {
          var ch = chars[ci] || '';
          S.tokenCells(part.text, ch).forEach(function (cell) {
            cell.wordIdx = ti;
            cell.charCode = ci;
            seg.cells.push(cell);
          });
          ci++;
        }
      });
    });
    var cells = [];
    segs.forEach(function (seg) {
      delete seg.tokenSet;
      seg.chars = seg.text.split('').filter(function (c) { return !S.isPunctChar(c); });
      seg.cells.forEach(function (c) { cells.push(c.pts); });
    });
    return { w: item.w, p: item.p, lv: item.lv, segs: segs, cells: cells };
  }

  function pinyinOf(seg) {
    return seg.tokens.map(function (tok) {
      return S.splitToken(tok).map(function (p) {
        return p.kind === 'punct' ? p.text : S.toneMark(p.text);
      }).join('');
    }).join(' ');
  }
  function pinyinOfAll(q) {
    return q.segs.map(pinyinOf).join(' ');
  }
  function syllableAt(q, charIdx) {
    for (var si = 0; si < q.segs.length; si++) {
      var cells = q.segs[si].cells;
      for (var i = 0; i < cells.length; i++) {
        var c = cells[i];
        if (c.charCode === charIdx && (c.role === 'initial' || c.role === 'final' || c.role === 'sign')) {
          return { char: c.char, token: c.token };
        }
      }
    }
    return null;
  }

  function current() { return state.questions[state.idx]; }
  function currentSeg() {
    var q = current();
    return q ? q.segs[state.segIdx] : null;
  }

  /* ---------- 地图 ---------- */
  function renderMap() {
    if (!LEVELS.length) return;
    $('#mapModeName').textContent = MODE_NAME[state.mode];
    $('#mapTip').textContent = state.mode === 'han2br'
      ? '各关可自由挑战：逐方点选点位，整题全对才算答对'
      : '各关可自由挑战：输入汉字即可，标点可省略';
    var pg = readStore(PKEY, {})[state.mode] || {};
    var totalStars = 0;
    var html = '';
    LEVELS.forEach(function (lv) {
      var stars = levelStars(lv.id);
      totalStars += stars;
      var done = stars >= 1;
      var rec = pg[lv.id];
      var bestTxt = rec ? Math.round((rec.best || 0) * 100) + '%' : '—';
      var starHtml = '';
      for (var k = 0; k < 3; k++) starHtml += '<span class="' + (k < stars ? 'on' : 'off') + '">★</span>';
      html += '<button class="level-card' + (done ? ' done' : '') + '" data-level="' + lv.id + '">' +
        '<span class="lv-no">第 ' + lv.no + ' 关</span>' +
        '<span class="lv-name">' + lv.name + '</span>' +
        '<span class="lv-desc">' + lv.desc + '</span>' +
        '<span class="lv-stars">' + starHtml + '</span>' +
        '<span class="lv-state">' + (done ? '已通关 · 最佳 ' + bestTxt : '可挑战 · ' + lv.round + ' 题') + '</span>' +
        '</button>';
    });
    $('#levelMap').innerHTML = html;
    $('#mapStars').textContent = '已获 ' + totalStars + ' / ' + (LEVELS.length * 3) + ' 星';
    $$('#levelMap .level-card').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (btn.disabled) return;
        startLevel(levelIndex(btn.dataset.level));
      });
    });
    updateMistakeCount();
    renderMistakes();
  }

  /* ---------- 错题集 ---------- */
  function getMistakes() { return readStore(MKEY, []); }
  function setMistakes(list) { writeStore(MKEY, list); updateMistakeCount(); }
  function updateMistakeCount() {
    var n = getMistakes().filter(function (m) { return !m.fixed; }).length;
    var node = $('#mistakeCount');
    if (node) node.textContent = n;
    var hubCount = $('#hubMistakes');
    if (hubCount) hubCount.textContent = n;
    var hubTop = $('#hubMistakesTop');
    if (hubTop) hubTop.textContent = n + ' 题';
  }

  function upsertMistake(rec) {
    var list = getMistakes();
    var idx = -1;
    for (var i = 0; i < list.length; i++) {
      if (list[i].mode === rec.mode && list[i].lv === rec.lv &&
          list[i].w === rec.w && list[i].p === rec.p) { idx = i; break; }
    }
    rec.fixed = false;
    rec.at = Date.now();
    if (idx >= 0) {
      rec.id = list[idx].id;
      rec.tries = (list[idx].tries || 1) + 1;
      list[idx] = rec;
    } else {
      rec.id = 'm' + Date.now() + Math.random().toString(36).slice(2, 6);
      rec.tries = 1;
      list.unshift(rec);
    }
    if (list.length > 100) list = list.slice(0, 100);
    setMistakes(list);
  }

  function mistakeCard(m) {
    var lv = levelById(m.lv);
    var q = buildQuestion({ w: m.w, p: m.p, lv: m.lv });
    var rows = '';
    if (m.mode === 'han2br') {
      var userCells = [];
      ((m.answer && m.answer.segs) || []).forEach(function (arr) { userCells = userCells.concat(arr || []); });
      var mine = '';
      var i2 = 0;
      q.segs.forEach(function (seg) {
        seg.cells.forEach(function (cell) {
          var got = userCells[i2] || [];
          var ok = U.samePoints(cell.pts, got);
          mine += '<span class="cell-compare ' + (ok ? 'ok' : 'bad') + '">' +
            U.cellHTML(got, { size: 'xs' }) + '</span>';
          i2++;
        });
        if (q.segs.length > 1) mine += '<span class="seg-gap"></span>';
      });
      rows = '<div class="mistake-row right-answer"><em>正确写法</em><span class="cells">' +
        U.cellsHTML(q.cells, { size: 'xs' }) + '</span></div>' +
        '<div class="mistake-row wrong-answer"><em>你的作答</em><span class="cells">' + mine + '</span></div>';
    } else {
      rows = '<div class="mistake-row wrong-answer"><em>你的答案</em><span class="ans-wrong">' +
        escapeHtml((m.answer && m.answer.text) || '（未作答）') + '</span></div>' +
        '<div class="mistake-row right-answer"><em>正确写法</em><span class="cells">' +
        U.cellsHTML(q.cells, { size: 'xs' }) + '</span></div>';
    }
    var analysis = (m.analysis || []).map(function (a) {
      return '<li class="' + (a.type === 'tip' ? 'tip' : '') + '">' + escapeHtml(a.text) + '</li>';
    }).join('');
    return '<article class="mistake-card">' +
      '<div class="mistake-top">' +
        '<span class="pill mode">' + MODE_NAME[m.mode] + '</span>' +
        '<span class="pill">' + (lv ? lv.name : '') + '</span>' +
        '<span class="pill bad">' + ((m.analysis || []).some(function (a) { return a.type === 'skip'; }) ? '未作答' : '回答错误') + '</span>' +
        (m.fixed ? '<span class="pill fixed">已订正</span>' : '') +
        (m.tries > 1 ? '<span class="pill">错 ' + m.tries + ' 次</span>' : '') +
        '<span class="spacer"></span>' +
        '<button class="mini-btn" data-act="drill" data-id="' + m.id + '">重练此题</button>' +
        '<button class="mini-btn" data-act="del" data-id="' + m.id + '">移除</button>' +
      '</div>' +
      '<div class="mistake-target"><b>' + escapeHtml(m.w) + '</b>' +
        '<span class="py">' + escapeHtml(pinyinOfAll(q)) + '</span></div>' +
      rows +
      (analysis ? '<ul class="mistake-analysis">' + analysis + '</ul>' : '') +
      '</article>';
  }

  function renderMistakes() {
    var box = $('#mistakeList');
    if (!box) return;
    var list = getMistakes();
    if (!list.length) {
      box.innerHTML = '<div class="empty-state">错题集还是空的。闯关时写错的题会自动收进这里，并附上错误分析与专项练习。</div>';
      return;
    }
    box.innerHTML = list.slice(0, 40).map(mistakeCard).join('');
    $$('#mistakeList [data-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var rec = getMistakes().filter(function (m) { return m.id === btn.dataset.id; })[0];
        if (!rec) return;
        if (btn.dataset.act === 'del') {
          setMistakes(getMistakes().filter(function (m) { return m.id !== rec.id; }));
          renderMistakes();
        } else {
          if (rec.mode !== state.mode) applyMode(rec.mode);
          startDrill([rec], rec.lv);
        }
      });
    });
  }

  /* ---------- 错题分析 ---------- */
  function analyzeSeg(seg, answer) {
    var out = [];
    var want = seg.cells;
    if (answer.length < want.length) {
      var lastWant = want[want.length - 1];
      if (lastWant && lastWant.role === 'tone') {
        out.push({ type: 'tone', text: '「' + lastWant.char + '」的声调符号漏写了：应为 ' + S.pointsLabel(lastWant.pts) + '（' + lastWant.sym + '）。' });
      } else {
        out.push({ type: 'missing', text: '漏写了 ' + (want.length - answer.length) + ' 方。' });
      }
    } else if (answer.length > want.length) {
      var extraCell = answer[answer.length - 1];
      var isTone = S.describePoints(extraCell).some(function (d) { return d.type === 'tone'; });
      if (isTone && want.length && want[want.length - 1].role !== 'tone') {
        out.push({ type: 'tone', text: '多写了一个声调符号：按第 10 节标调规则，这个音节省写声调。' });
      } else {
        out.push({ type: 'extra', text: '多写了 ' + (answer.length - want.length) + ' 方。' });
      }
    }
    var n = Math.min(want.length, answer.length);
    for (var i = 0; i < n; i++) {
      if (U.samePoints(want[i].pts, answer[i])) continue;
      out.push(cellError(want[i], answer[i]));
    }
    return out;
  }

  function cellError(want, got) {
    var roleName = { initial: '声母', final: '韵母', tone: '声调', punct: '标点', sign: '特殊符号' }[want.role] || '这一方';
    var owner;
    if (want.role === 'punct') owner = '标点「' + want.sym + '」';
    else if (want.role === 'sign') owner = '「' + want.char + '」的专用符号';
    else owner = '「' + want.char + '」的' + roleName;
    var symTxt = (want.role === 'initial' || want.role === 'final' || want.role === 'tone') ? '（' + want.sym + '）' : '';
    var gotTxt = got.length ? S.pointsLabel(got) : '空方';
    var missing = want.pts.filter(function (p) { return got.indexOf(p) === -1; });
    var extra = got.filter(function (p) { return want.pts.indexOf(p) === -1; });
    var diff;
    if (!extra.length && missing.length) diff = '少点了第 ' + missing.join('、') + ' 点';
    else if (!missing.length && extra.length) diff = '多点了第 ' + extra.join('、') + ' 点';
    else diff = '点位组合不对';
    var alt = '';
    if (want.role !== 'punct') {
      var names = [];
      S.describePoints(got).forEach(function (d) {
        if (d.type === want.role || d.type === 'initial' || d.type === 'final') names.push(d.name);
      });
      if (names.length) {
        var prefix = { initial: '声母 ', final: '韵母 ', tone: '声调 ' }[want.role] || '';
        alt = '（这个点位在方案里是' + prefix + names.join(' / ') + '）';
      }
    }
    return {
      type: want.role,
      text: owner + '应为 ' + S.pointsLabel(want.pts) + symTxt + '，你写成了 ' + gotTxt + '，' + diff + '。' + alt
    };
  }

  function tipFor(errs) {
    var counts = {};
    errs.forEach(function (e) {
      if (['initial', 'final', 'tone', 'punct'].indexOf(e.type) !== -1) {
        counts[e.type] = (counts[e.type] || 0) + 1;
      }
    });
    var parts = [];
    if (counts.initial) parts.push('声母 ' + counts.initial + ' 处（对照教学页“18 个声母符号”）');
    if (counts.final) parts.push('韵母 ' + counts.final + ' 处（对照“韵母符号”）');
    if (counts.tone) parts.push('声调 ' + counts.tone + ' 处（重点看第 10 节标调规则：哪些音节省写声调）');
    if (counts.punct) parts.push('标点 ' + counts.punct + ' 处（第 8 节标点符号）');
    if (!parts.length) return '';
    return '本次错误集中在：' + parts.join('；') + '。';
  }

  function analyzeText(q, val) {
    var out = [];
    var want = stripPunct(q.w).replace(/\s+/g, '');
    var got = stripPunct(val).replace(/\s+/g, '');
    if (normalizePy(val) === normalizePy(q.p)) {
      out.push({ type: 'pinyin', text: '拼音读对了（' + pinyinOfAll(q) + '），但本题要求写出汉字。' });
    }
    var n = Math.min(want.length, got.length);
    var first = -1;
    for (var i = 0; i < n; i++) {
      if (want.charAt(i) !== got.charAt(i)) { first = i; break; }
    }
    if (first === -1) {
      if (got.length < want.length) {
        out.push({ type: 'missing', text: '少了 ' + (want.length - got.length) + ' 个字，应为「' + want.slice(got.length) + '」。' });
      } else if (got.length > want.length) {
        out.push({ type: 'extra', text: '多写了「' + got.slice(want.length) + '」。' });
      }
    } else {
      out.push({ type: 'wrongChar', text: '第 ' + (first + 1) + ' 个字应为「' + want.charAt(first) + '」，你写成了「' + got.charAt(first) + '」。' });
      var pair = syllableAt(q, first);
      if (pair) out.push({ type: 'hint', text: '「' + pair.char + '」读作 ' + S.toneMark(pair.token) + '，可对照该音节的声母、韵母与声调。' });
    }
    out.push({ type: 'tip', text: '整句读法：' + pinyinOfAll(q) });
    return out;
  }

  /* ---------- 计时与统计 ---------- */
  function timeText() {
    var m = String(Math.floor(state.seconds / 60)).padStart(2, '0');
    var s = String(state.seconds % 60).padStart(2, '0');
    return m + ':' + s;
  }
  function startTimer() {
    if (state.started) return;
    state.started = true;
    state.timer = setInterval(function () {
      state.seconds++;
      var node = $('#stTime');
      if (node) node.textContent = timeText();
    }, 1000);
  }
  function resetStats() {
    clearInterval(state.timer);
    state.timer = null;
    state.started = false;
    state.seconds = 0;
    state.done = 0;
    state.right = 0;
    state.streak = 0;
    updateStats();
    var node = $('#stTime');
    if (node) node.textContent = '00:00';
  }
  function updateStats() {
    $('#stDone').textContent = state.done;
    $('#stRight').textContent = state.right;
    $('#stAcc').textContent = state.done ? Math.round(state.right / state.done * 100) + '%' : '—';
    $('#stStreak').textContent = state.streak;
  }

  /* ---------- 关卡流程 ---------- */
  function startLevel(idx) {
    var lv = LEVELS[idx];
    if (!lv) return;
    var pool = shuffle(window.WORDS.filter(function (it) { return it.lv === lv.id; }));
    if (!pool.length) return;
    state.drill = false;
    state.drillIds = [];
    state.lastDrill = null;
    state.levelIdx = idx;
    state.questions = pool.slice(0, lv.round).map(buildQuestion);
    beginRound();
  }

  function startDrill(records, lvId) {
    var use = records.slice(0, 10);
    if (!use.length) return;
    state.drill = true;
    state.lastDrill = use;
    state.levelIdx = Math.max(0, levelIndex(lvId || use[0].lv));
    state.drillIds = use.map(function (r) { return r.id; });
    state.questions = use.map(function (r) {
      var q = buildQuestion({ w: r.w, p: r.p, lv: r.lv });
      q.mode = r.mode;
      return q;
    });
    beginRound();
  }

  function beginRound() {
    resetStats();
    state.idx = 0;
    state.results = [];
    state.view = 'quiz';
    var mapView = $('#viewMap'), mistakeView = $('#viewMistakes');
    if (mapView) mapView.hidden = true;
    if (mistakeView) mistakeView.hidden = true;
    $('#viewQuiz').hidden = false;
    $('#stageHost').innerHTML = quizTemplate();
    bindQuiz();
    var lv = LEVELS[state.levelIdx];
    $('#goalLevel').textContent = state.drill ? '错题专项' : ('第 ' + lv.no + ' 关 · ' + lv.name);
    $('#goalTotal').textContent = state.questions.length + ' 题';
    $('#goalPass').textContent = Math.round((state.drill ? 0.8 : lv.pass) * 100) + '%';
    $('#goalHint').textContent = state.drill
      ? '答对的错题会标记为“已订正”，不再出现在新一轮专项练习中。'
      : '各关可自由挑战，不受顺序限制；通关后获得星星。';
    loadQuestion();
    document.body.classList.add('quiz-mode');
    document.body.classList.remove('result-mode');
    window.scrollTo(0, 0);
  }

  function goHome() {
    window.location.href = 'practice.html' + (state.mode === 'br2han' ? '#br2han' : '#han2br');
  }

  function backToMap() {
    clearInterval(state.timer);
    state.timer = null;
    state.started = false;
    if (PAGE === 'mistakes') {
      state.view = 'mistakes';
      document.body.classList.remove('quiz-mode');
      document.body.classList.remove('result-mode');
      $('#viewQuiz').hidden = true;
      var mView = $('#viewMistakes');
      if (mView) mView.hidden = false;
      renderMistakes();
      var embed = document.getElementById('mistakes');
      if (embed && embed.classList.contains('mistakes-embed')) {
        embed.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }
    goHome();
  }

  function quizTemplate() {
    return '' +
      '<div class="stage-top">' +
        '<button type="button" class="back-link" id="btnQuit">← ' + (PAGE === 'mistakes' ? '返回错题集' : '返回闯关练习') + '</button>' +
        '<div class="progress-dots" id="progressDots"></div>' +
        '<span id="qLevel">—</span>' +
      '</div>' +
      '<div id="modeHan2Br" hidden>' +
        '<div class="prompt">' +
          '<div class="seg-context" id="segContext" hidden></div>' +
          '<span class="hanzi" id="pHanzi"></span>' +
          '<span class="py" id="pPinyin"></span>' +
          '<span class="sub" id="pSyll"></span>' +
        '</div>' +
        '<div class="answer-zone">' +
          '<div class="cell-slots" id="slots"></div>' +
          '<div class="pad">' +
            '<div class="pad-cell" id="pad">' +
              '<button type="button" data-dot="1" aria-label="点位 1" aria-pressed="false"><i></i></button><button type="button" data-dot="4" aria-label="点位 4" aria-pressed="false"><i></i></button>' +
              '<button type="button" data-dot="2" aria-label="点位 2" aria-pressed="false"><i></i></button><button type="button" data-dot="5" aria-label="点位 5" aria-pressed="false"><i></i></button>' +
              '<button type="button" data-dot="3" aria-label="点位 3" aria-pressed="false"><i></i></button><button type="button" data-dot="6" aria-label="点位 6" aria-pressed="false"><i></i></button>' +
            '</div>' +
            '<div class="pad-actions">' +
              '<button class="btn small" id="btnCommit">确认此方（Enter）</button>' +
              '<button class="btn ghost small" id="btnBack">退格</button>' +
              '<button class="btn ghost small" id="btnSkip">跳过</button>' +
              '<button class="btn small" id="btnNext" hidden>下一题</button>' +
              '<span class="hintkey">键盘 1–6 点亮点位</span>' +
            '</div>' +
          '</div>' +
          '<div class="feedback" id="fbHan2Br"></div>' +
        '</div>' +
      '</div>' +
      '<div id="modeBr2Han" hidden>' +
        '<div class="prompt">' +
          '<div class="blind-display" id="blindDisplay"></div>' +
          '<span class="sub" id="bHint"></span>' +
        '</div>' +
        '<div class="answer-zone">' +
          '<div class="input-line">' +
            '<label class="sr-only" for="hanInput">输入汉字答案</label><input type="text" id="hanInput" name="hanAnswer" placeholder="按原文输入汉字，标点可省略，Enter 提交…" autocomplete="off" aria-label="输入汉字答案">' +
            '<button class="btn small" id="btnSubmitHan">提交</button>' +
          '</div>' +
          '<div class="answer-reveal" id="reveal"></div>' +
          '<div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center">' +
            '<button class="btn ghost small" id="btnPeek">看提示</button>' +
            '<button class="btn ghost small" id="btnSkip2">跳过</button>' +
            '<button class="btn small" id="btnNextHan" hidden>下一题</button>' +
          '</div>' +
          '<div class="feedback" id="fbBr2Han"></div>' +
        '</div>' +
      '</div>';
  }

  function bindQuiz() {
    $('#btnQuit').addEventListener('click', backToMap);
    $$('#pad button').forEach(function (b) {
      b.addEventListener('click', function () { toggleDot(Number(b.dataset.dot)); });
    });
    $('#btnCommit').addEventListener('click', commitCell);
    $('#btnBack').addEventListener('click', backspace);
    $('#btnSkip').addEventListener('click', skipHan);
    $('#btnNext').addEventListener('click', function () { if (state.nextAction) state.nextAction(); });
    $('#btnSubmitHan').addEventListener('click', submitHan);
    $('#hanInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') submitHan();
    });
    $('#btnPeek').addEventListener('click', peek);
    $('#btnSkip2').addEventListener('click', skipText);
    $('#btnNextHan').addEventListener('click', function () { if (state.nextAction) state.nextAction(); });
  }

  function loadQuestion() {
    var q = current();
    if (!q) { finishRound(); return; }
    /* 错题专项可能混合两个方向，按当前题目切换作答界面 */
    var mode = (state.drill && q.mode) ? q.mode : state.mode;
    if (mode !== state.mode) applyMode(mode);
    state.segIdx = 0;
    state.segAnswers = [];
    state.allAnswers = [];
    state.segErrors = [];
    state.dots = [];
    state.locked = false;
    state.answered = false;
    state.questionWrong = false;
    state.finished = false;
    state.qGen++;
    state.nextAction = null;
    var lv = LEVELS[state.levelIdx];
    $('#qLevel').textContent = (state.drill ? '错题专项 · ' : '第 ' + lv.no + ' 关 · ' + lv.name + ' · ') +
      '第 ' + (state.idx + 1) + ' / ' + state.questions.length + ' 题';
    renderProgress();
    if (state.mode === 'han2br') {
      $('#modeHan2Br').hidden = false;
      $('#modeBr2Han').hidden = true;
      renderSeg();
    } else {
      $('#modeHan2Br').hidden = true;
      $('#modeBr2Han').hidden = false;
      renderBr2Han();
    }
  }

  function renderProgress() {
    var box = $('#progressDots');
    if (!box) return;
    box.innerHTML = '';
    for (var i = 0; i < state.questions.length; i++) {
      var d = document.createElement('i');
      if (i < state.idx || (i === state.idx && state.results[i] === true)) {
        d.className = state.results[i] === false ? 'bad' : 'ok';
      } else if (i === state.idx) {
        d.className = 'cur';
      }
      box.appendChild(d);
    }
  }

  /* ---------- 看汉字写盲文 ---------- */
  function renderSeg() {
    var q = current(), seg = currentSeg();
    if (!seg) { finishRound(); return; }
    if (state.allAnswers[state.segIdx]) state.segAnswers = state.allAnswers[state.segIdx];
    else { state.segAnswers = []; state.allAnswers[state.segIdx] = state.segAnswers; }
    state.dots = [];
    state.locked = false;
    state.nextAction = null;
    $('#btnCommit').disabled = false;
    $('#btnSkip').disabled = false;
    $('#btnNext').hidden = true;
    $('#pHanzi').textContent = seg.text;
    $('#pHanzi').classList.toggle('long', seg.text.length > 12);
    $('#pPinyin').textContent = pinyinOf(seg);
    var sub = '共 ' + seg.cells.length + ' 方 · ' + seg.chars.length + ' 个音节';
    if (q.segs.length > 1) sub = '第 ' + (state.segIdx + 1) + ' / ' + q.segs.length + ' 句 · ' + sub;
    $('#pSyll').textContent = sub;
    renderSegContext();
    renderPad();
    renderSlots();
    var fb = $('#fbHan2Br');
    fb.className = 'feedback';
    fb.textContent = '';
  }

  function renderSegContext() {
    var q = current(), box = $('#segContext');
    if (!box) return;
    if (q.segs.length <= 1) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = q.segs.map(function (s, i) {
      return '<span class="seg' + (i === state.segIdx ? ' on' : '') + '">' + escapeHtml(s.text) + '</span>';
    }).join('');
  }

  function renderPad() {
    $$('#pad button').forEach(function (b) {
      var on = state.dots.indexOf(Number(b.dataset.dot)) !== -1;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function renderSlots() {
    var seg = currentSeg();
    var box = $('#slots');
    if (!seg || !box) return;
    box.innerHTML = '';
    box.classList.toggle('many', seg.cells.length > 12);
    var prevW = null;
    var answers = state.segAnswers;
    var active = null;
    seg.cells.forEach(function (cell, i) {
      if (prevW !== null && cell.wordIdx !== prevW) box.appendChild(el('span', 'word-gap'));
      prevW = cell.wordIdx;
      var slot = el('div', 'cell-slot');
      slot.dataset.i = i;
      if (i < answers.length) {
        slot.innerHTML = U.cellHTML(answers[i], { size: 'sm', bare: true });
      } else if (i === answers.length) {
        slot.innerHTML = U.cellHTML(state.dots, { size: 'sm', bare: true });
        slot.style.borderColor = 'var(--ink)';
        active = slot;
      } else {
        slot.textContent = i + 1;
      }
      box.appendChild(slot);
    });
    keepSlotVisible(box, active);
  }

  /* 作答区高于可视高度时，把当前这一方滚到中间，避免每次重绘跳回顶部 */
  function keepSlotVisible(box, slot) {
    if (!slot || box.scrollHeight <= box.clientHeight + 2) return;
    var b = box.getBoundingClientRect(), s = slot.getBoundingClientRect();
    if (s.top < b.top + 4 || s.bottom > b.bottom - 4) {
      box.scrollTop += (s.top - b.top) - (box.clientHeight - slot.offsetHeight) / 2;
    }
  }

  function toggleDot(n) {
    if (state.locked || state.view !== 'quiz') return;
    var i = state.dots.indexOf(n);
    if (i === -1) state.dots.push(n); else state.dots.splice(i, 1);
    state.dots.sort(function (a, b) { return a - b; });
    renderPad();
    renderSlots();
  }

  function backspace() {
    if (state.locked) return;
    if (state.segAnswers.length) state.segAnswers.pop();
    else state.dots = [];
    renderPad();
    renderSlots();
  }

  function commitCell() {
    if (state.locked || state.view !== 'quiz') return;
    var seg = currentSeg();
    if (!seg) return;
    if (!state.dots.length) {
      flash('请先点选点位，再确认此方', true);
      return;
    }
    if (state.segAnswers.length >= seg.cells.length) return;
    startTimer();
    state.segAnswers.push(state.dots.slice());
    state.dots = [];
    renderPad();
    renderSlots();
    if (state.segAnswers.length === seg.cells.length) evaluateSeg();
  }

  function evaluateSeg() {
    var q = current(), seg = currentSeg();
    var unit = q.lv === 'passage' ? '本段' : '本句';
    var ans = state.segAnswers.slice();
    var wrong = 0;
    $$('#slots .cell-slot').forEach(function (slot, i) {
      var ok = U.samePoints(seg.cells[i].pts, ans[i] || []);
      slot.innerHTML = U.cellHTML(ans[i] || [], { size: 'sm', bare: true }) +
        '<span class="slot-mark" aria-hidden="true">' + (ok ? '✓' : '✕') + '</span>';
      slot.classList.add(ok ? 'ok' : 'bad');
      slot.setAttribute('aria-label', '第 ' + (i + 1) + ' 方' + (ok ? '正确' : '错误'));
      slot.style.borderColor = '';
      if (!ok) wrong++;
    });
    state.locked = true;
    $('#btnCommit').disabled = true;
    $('#btnSkip').disabled = true;
    if (wrong) {
      state.questionWrong = true;
      var errs = analyzeSeg(seg, ans);
      state.segErrors[state.segIdx] = errs;
      var fb = $('#fbHan2Br');
      fb.className = 'feedback bad';
      fb.innerHTML = fbBanner(false, '回答错误') +
        '<p class="fb-note">' + unit + '有 <b class="fb-em">' + wrong + '</b> 方与方案不一致，本题记为错题，已收入错题集。</p>' +
        fbAnswerCard(seg.text, pinyinOf(seg), seg.cells.map(function (c) { return c.pts; })) +
        analysisListHTML(errs);
      if (state.segIdx + 1 < q.segs.length) {
        setNextAction(gotoNextSeg, '下一句');
      } else {
        finishQuestion();
      }
    } else {
      flash('回答正确 · ' + unit + '与方案一致', false);
      var gen = state.qGen;
      if (state.segIdx + 1 < q.segs.length) {
        setTimeout(function () { if (gen === state.qGen) gotoNextSeg(); }, 680);
      } else {
        setTimeout(function () { if (gen === state.qGen) finishQuestion(); }, 680);
      }
    }
  }

  function gotoNextSeg() {
    state.nextAction = null;
    var nb = $('#btnNext');
    if (nb) nb.hidden = true;
    state.segIdx++;
    renderSeg();
  }

  function collectSegAnalysis(q) {
    var analysis = [];
    q.segs.forEach(function (seg, si) {
      var errs = state.segErrors[si];
      if (!errs || !errs.length) return;
      if (q.segs.length > 1) {
        analysis.push({ type: 'head', text: '第 ' + (si + 1) + ' 句「' + seg.text + '」' });
      }
      analysis = analysis.concat(errs);
    });
    var tip = tipFor(analysis);
    if (tip) analysis.push({ type: 'tip', text: tip });
    return analysis;
  }

  function finishQuestion() {
    var q = current();
    if (state.finished) return;
    state.finished = true;
    state.locked = true;
    state.nextAction = null;
    if (!state.answered) {
      state.answered = true;
      state.done++;
      state.results[state.idx] = !state.questionWrong;
      if (!state.questionWrong) { state.right++; state.streak++; }
      else { state.streak = 0; }
      updateStats();
      if (state.questionWrong) recordHanMistake(q);
    }
    if (state.questionWrong) {
      var fb = $('#fbHan2Br');
      fb.className = 'feedback bad';
      fb.innerHTML = fbBanner(false, '回答错误') +
        '<p class="fb-note">本题记为错题，已收入错题集。</p>' +
        fbAnswerCard(q.w, pinyinOfAll(q), q.cells) +
        analysisListHTML(collectSegAnalysis(q));
      setNextAction(next, '下一题');
    } else {
      var gen = state.qGen;
      setTimeout(function () { if (gen === state.qGen) next(); }, 650);
    }
  }

  function recordHanMistake(q) {
    upsertMistake({
      mode: 'han2br',
      lv: q.lv,
      w: q.w,
      p: q.p,
      answer: { segs: state.allAnswers.map(function (a) { return a || []; }) },
      analysis: collectSegAnalysis(q),
      fixed: false
    });
  }

  function flash(msg, bad) {
    var fb = $('#fbHan2Br');
    if (!fb) return;
    fb.className = 'feedback ' + (bad ? 'bad' : 'good');
    fb.innerHTML = fbBanner(!bad, msg);
  }

  function skipHan() {
    if (state.answered || state.view !== 'quiz') return;
    var q = current();
    state.locked = true;
    state.answered = true;
    state.questionWrong = true;
    state.done++;
    state.streak = 0;
    state.results[state.idx] = false;
    updateStats();
    var fb = $('#fbHan2Br');
    fb.className = 'feedback bad';
    fb.innerHTML = fbBanner(false, '已跳过 · 本题未答对') +
      '<p class="fb-note">本题记为错题，已收入错题集。</p>' +
      fbAnswerCard(q.w, pinyinOfAll(q), q.cells);
    upsertMistake({
      mode: 'han2br', lv: q.lv, w: q.w, p: q.p,
      answer: { segs: state.allAnswers.map(function (a) { return a || []; }) },
      analysis: [{ type: 'skip', text: '本题为跳过作答。读法：' + pinyinOfAll(q) }],
      fixed: false
    });
    $('#btnCommit').disabled = true;
    $('#btnSkip').disabled = true;
    setNextAction(next, '下一题');
  }

  /* ---------- 看盲文写汉字 ---------- */
  function renderBr2Han() {
    var q = current();
    var box = $('#blindDisplay');
    box.innerHTML = '';
    box.classList.toggle('many', q.cells.length > 18);
    q.segs.forEach(function (seg, si) {
      if (si > 0) box.appendChild(el('span', 'seg-gap'));
      var prevW = null;
      seg.cells.forEach(function (cell) {
        if (prevW !== null && cell.wordIdx !== prevW) box.appendChild(el('span', 'word-gap'));
        prevW = cell.wordIdx;
        var wrap = el('span', 'cell-wrap');
        wrap.innerHTML = U.cellHTML(cell.pts, { size: 'lg' });
        box.appendChild(wrap);
      });
    });
    var scope = q.lv === 'passage' ? '整段 ' : (q.segs.length > 1 ? '共 ' + q.segs.length + ' 句、' : '共 ');
    $('#bHint').textContent = scope + q.cells.length + ' 方 · 按原文输入汉字，标点可省略';
    $('#hanInput').value = '';
    $('#hanInput').disabled = false;
    $('#reveal').innerHTML = '';
    var fb = $('#fbBr2Han');
    fb.className = 'feedback';
    fb.textContent = '';
    $('#btnSubmitHan').disabled = false;
    $('#btnSkip2').disabled = false;
    $('#btnNextHan').hidden = true;
    state.locked = false;
    state.answered = false;
    state.nextAction = null;
    $('#hanInput').focus();
  }

  function checkText(q, val) {
    var userHan = stripPunct(val).replace(/\s+/g, '');
    var wantHan = stripPunct(q.w).replace(/\s+/g, '');
    if (userHan === wantHan) return true;
    return normalizePy(val) === normalizePy(q.p);
  }

  function submitHan() {
    if (state.locked || state.view !== 'quiz') return;
    var q = current();
    var val = $('#hanInput').value.trim();
    if (!val) {
      var fb0 = $('#fbBr2Han');
      fb0.className = 'feedback bad';
      fb0.innerHTML = fbBanner(false, '请先输入答案');
      return;
    }
    startTimer();
    var ok = checkText(q, val);
    state.locked = true;
    state.answered = true;
    state.done++;
    state.results[state.idx] = ok;
    if (ok) { state.right++; state.streak++; }
    else { state.streak = 0; }
    updateStats();
    $('#hanInput').disabled = true;
    $('#btnSubmitHan').disabled = true;
    $('#btnSkip2').disabled = true;
    var fb = $('#fbBr2Han');
    if (ok) {
      fb.className = 'feedback good';
      fb.innerHTML = fbBanner(true, '回答正确') + fbAnswerCard(q.w, pinyinOfAll(q), q.cells);
      setTimeout(next, 800);
    } else {
      var analysis = analyzeText(q, val);
      fb.className = 'feedback bad';
      fb.innerHTML = fbBanner(false, '回答错误') +
        fbAnswerCard(q.w, pinyinOfAll(q), q.cells) +
        '<div class="fb-user-card"><span class="fb-tag fb-tag-bad">你的答案</span><span class="fb-user-answer">' + escapeHtml(val) + '</span></div>' +
        analysisListHTML(analysis);
      $('#reveal').innerHTML = '';
      upsertMistake({
        mode: 'br2han', lv: q.lv, w: q.w, p: q.p,
        answer: { text: val },
        analysis: analysis,
        fixed: false
      });
      setNextAction(next, '下一题');
    }
  }

  function peek() {
    var q = current();
    if (!q) return;
    var first = null;
    for (var si = 0; si < q.segs.length && !first; si++) {
      var cells = q.segs[si].cells;
      for (var i = 0; i < cells.length; i++) {
        if (cells[i].charCode != null && cells[i].role !== 'punct') { first = cells[i]; break; }
      }
    }
    var scope = q.lv === 'passage' ? '整段 ' : (q.segs.length > 1 ? '共 ' + q.segs.length + ' 句、' : '共 ');
    var txt = scope + q.cells.length + ' 方';
    if (first) txt += '；首字「' + first.char + '」读作 ' + S.toneMark(first.token);
    $('#reveal').textContent = txt;
  }

  function skipText() {
    if (state.answered || state.view !== 'quiz') return;
    var q = current();
    state.locked = true;
    state.answered = true;
    state.done++;
    state.streak = 0;
    state.results[state.idx] = false;
    updateStats();
    $('#hanInput').disabled = true;
    $('#btnSubmitHan').disabled = true;
    $('#btnSkip2').disabled = true;
    var fb = $('#fbBr2Han');
    fb.className = 'feedback bad';
    fb.innerHTML = fbBanner(false, '已跳过 · 本题未答对') +
      '<p class="fb-note">本题记为错题，已收入错题集。</p>' +
      fbAnswerCard(q.w, pinyinOfAll(q), q.cells);
    $('#reveal').innerHTML = '';
    upsertMistake({
      mode: 'br2han', lv: q.lv, w: q.w, p: q.p,
      answer: { text: '' },
      analysis: [{ type: 'skip', text: '本题为跳过作答。读法：' + pinyinOfAll(q) }],
      fixed: false
    });
    setNextAction(next, '下一题');
  }

  /* ---------- 结算 ---------- */
  function next() {
    if (state.view !== 'quiz') return;
    state.nextAction = null;
    if (state.idx + 1 >= state.questions.length) { finishRound(); return; }
    state.idx++;
    loadQuestion();
  }

  function saveProgress(id, acc) {
    var pg = readStore(PKEY, {});
    pg[state.mode] = pg[state.mode] || {};
    var rec = pg[state.mode][id] || { best: 0, plays: 0 };
    rec.plays = (rec.plays || 0) + 1;
    rec.best = Math.max(rec.best || 0, acc);
    pg[state.mode][id] = rec;
    writeStore(PKEY, pg);
  }

  function markDrillFixed() {
    var ids = {};
    state.results.forEach(function (ok, i) {
      if (ok && state.drillIds[i]) ids[state.drillIds[i]] = true;
    });
    var list = getMistakes();
    list.forEach(function (m) { if (ids[m.id]) m.fixed = true; });
    setMistakes(list);
  }

  function finishRound() {
    clearInterval(state.timer);
    state.timer = null;
    state.view = 'result';
    document.body.classList.add('result-mode');
    var total = state.questions.length;
    var acc = total ? state.right / total : 0;
    var passLine = state.drill ? 0.8 : (LEVELS[state.levelIdx] ? LEVELS[state.levelIdx].pass : 0.8);
    var pass = acc >= passLine;
    var stars = acc >= 0.999 ? 3 : acc >= 0.9 ? 2 : (pass ? 1 : 0);
    if (!state.drill) saveProgress(LEVELS[state.levelIdx].id, acc);
    if (state.drill) markDrillFixed();
    var lv = LEVELS[state.levelIdx];
    var starHtml = '';
    for (var i = 0; i < 3; i++) starHtml += '<span class="' + (i < stars ? 'on' : 'off') + '">★</span>';
    var nextIdx = state.levelIdx + 1;
    var canNext = !state.drill && nextIdx < LEVELS.length;
    var title = state.drill ? '错题专项完成' : ('第 ' + lv.no + ' 关 · ' + lv.name + (pass ? ' 通关' : ' 未通关'));
    $('#stageHost').innerHTML =
      '<div class="result-box">' +
        '<span class="eyebrow" style="justify-content:center">' + title + '</span>' +
        '<div class="result-stars">' + starHtml + '</div>' +
        '<h2 style="margin:10px 0 8px">答对 ' + state.right + ' / ' + total + ' 题</h2>' +
        '<p style="color:var(--ink-2)">正确率 ' + Math.round(acc * 100) + '%，用时 ' + timeText() + '。' +
          (pass
            ? (state.drill ? '答对的错题已标记为“已订正”。' : '可以继续挑战下一关。')
            : '再练一次，把正确率提到 ' + Math.round(passLine * 100) + '% 即可通关。') +
        '</p>' +
        '<div class="result-actions">' +
          '<button class="btn" id="btnAgain">再来一次</button>' +
          (canNext ? '<button class="btn" id="btnNextLevel">下一关</button>' : '') +
          '<button type="button" class="life-back" id="btnMap">← ' + (PAGE === 'mistakes' ? '返回错题集' : '返回闯关练习') + '</button>' +
        '</div>' +
      '</div>';
    $('#btnAgain').addEventListener('click', function () {
      if (state.drill && state.lastDrill) startDrill(state.lastDrill, state.lastDrill[0].lv);
      else startLevel(state.levelIdx);
    });
    if (canNext) {
      $('#btnNextLevel').addEventListener('click', function () { startLevel(nextIdx); });
    }
    $('#btnMap').addEventListener('click', backToMap);
  }

  function setNextAction(fn, label) {
    state.nextAction = fn;
    var a = $('#btnNext'), b = $('#btnNextHan');
    if (a) { a.textContent = label; a.hidden = state.mode !== 'han2br'; }
    if (b) { b.textContent = label; b.hidden = state.mode !== 'br2han'; }
  }

  /* ---------- 模式 ---------- */
  function applyMode(mode) {
    state.mode = mode;
  }

  /* ---------- 入口 ---------- */
  function init() {
    applyMode(FIXED_MODE === 'br2han' ? 'br2han' : 'han2br');

    var drillBtn = $('#btnDrill');
    if (drillBtn) {
      drillBtn.addEventListener('click', function () {
        var list = getMistakes().filter(function (m) { return !m.fixed; });
        if (!list.length) list = getMistakes();
        if (!list.length) {
          window.alert('错题集还是空的，先去闯关吧。');
          return;
        }
        startDrill(list, list[0].lv);
      });
    }

    var clearBtn = $('#btnClearMistakes');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        if (!getMistakes().length) return;
        if (window.confirm('确定清空错题集？此操作不可撤销。')) {
          setMistakes([]);
          renderMistakes();
        }
      });
    }

    document.addEventListener('keydown', function (e) {
      if (state.view !== 'quiz') return;
      var tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if (state.mode !== 'han2br') return;
      if (/^[1-6]$/.test(e.key)) { toggleDot(Number(e.key)); e.preventDefault(); }
      else if (e.key === 'Enter') {
        var nb = $('#btnNext');
        if (nb && !nb.hidden && state.nextAction) state.nextAction();
        else commitCell();
        e.preventDefault();
      } else if (e.key === 'Backspace') { backspace(); e.preventDefault(); }
    });

    if (PAGE === 'mistakes') {
      state.view = 'mistakes';
      updateMistakeCount();
      renderMistakes();
    } else {
      var lid = '';
      try { lid = new URLSearchParams(location.search).get('level') || ''; } catch (e) {}
      var idx = lid ? levelIndex(lid) : 0;
      if (idx < 0) idx = 0;
      startLevel(idx);
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
