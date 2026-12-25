/* 学习页工具：字典查询、章节测试与右栏联动
   依赖 ui.js / scheme.js / words.js / learn.js 暴露的全局对象 */
(function () {
  'use strict';

  var S = window.Scheme, U = window.UI, BU = window.BrailleUtil;
  var $ = U.$, $$ = U.$$;

  /* ================= 通用小工具 ================= */
  function rnd(n) { return Math.floor(Math.random() * n); }
  function pick(a) { return a[rnd(a.length)]; }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function ptsText(pts) { return '（' + pts.join(' ') + '）'; }
  function cellsHTML(cells, size) {
    return '<span class="cells">' + U.cellsHTML(cells, { size: size || 'sm' }) + '</span>';
  }
  function stepHTML(cells, size) {
    return U.cellsHTML(cells, { size: size || 'sm' });
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /* 单选题：正确答案 + 干扰项，最终固定 4 个选项 */
  function choiceQ(q, correctHtml, distractors, why, extra) {
    var opts = [{ html: correctHtml, ok: true }];
    var seen = {};
    seen[correctHtml] = 1;
    distractors.forEach(function (d) {
      if (opts.length >= 4 || !d || seen[d]) return;
      seen[d] = 1;
      opts.push({ html: d, ok: false });
    });
    while (opts.length < 4) opts.push({ html: '<span class="opt-tag">—</span>', ok: false });
    var item = { q: q, options: shuffle(opts), why: why };
    if (extra) for (var k in extra) item[k] = extra[k];
    return item;
  }

  /* 二选一（省写 / 不省写 等） */
  function binaryQ(q, correctHtml, otherHtml, why, extra) {
    var item = {
      q: q,
      options: shuffle([{ html: correctHtml, ok: true }, { html: otherHtml, ok: false }]),
      why: why,
      two: true
    };
    if (extra) for (var k in extra) item[k] = extra[k];
    return item;
  }

  /* ================= 字典 ================= */
  var CHAR_PY = {}, WORD_PY = {};

  (function buildCorpus() {
    (window.WORDS || []).forEach(function (it) {
      WORD_PY[it.w] = it.p;
      var chars = it.w.match(/[\u4e00-\u9fa5]/g) || [];
      var toks = it.p.match(/[a-zü]+[0-5]/g) || [];
      if (!chars.length || chars.length !== toks.length) return;
      for (var i = 0; i < chars.length; i++) {
        if (!CHAR_PY[chars[i]]) CHAR_PY[chars[i]] = toks[i];
      }
    });
  })();

  /* 标调拼音 → 数字调（无法判断声调时返回空串）；统一走 BrailleUtil */
  function normalizePinyin(raw) {
    if (BU && BU.normalizePinyin) return BU.normalizePinyin(raw);
    return '';
  }

  function toneState(token) {
    var p = S.parseSyllable(token);
    var sp = S.splitSyllable(p.pinyin);
    return {
      p: p,
      sp: sp,
      omitted: S.isToneOmitted(sp.initial, sp.final, p.tone, p.pinyin),
      tone: S.TONES[p.tone]
    };
  }

  function breakHTML(token, char) {
    var st = toneState(token);
    /* 9.4 “他、它”特殊拼写：他 = t + a；它 = 它字符(4) + t + a，均不标声调 */
    var special = (st.p.pinyin === 'ta' && st.p.tone === '1' && (char === '他' || char === '它')) ? char : '';
    var out = '';
    if (special === '它') {
      out += '<span class="dl">符号</span><span class="dv">它字符</span><span class="dp">（4）</span>';
    }
    out += '<span class="dl">声母</span><span class="dv">' + (st.sp.initial || '无') + '</span>' +
      '<span class="dp">' + (st.sp.initial ? '（' + S.INITIALS[st.sp.initial].join(' ') + '）' : '韵母自成音节') + '</span>';
    out += '<span class="dl">韵母</span><span class="dv">' + (st.sp.final || '省略') + '</span>' +
      '<span class="dp">' + (st.sp.final ? '（' + S.FINALS[st.sp.final].join(' ') + '）' : '声母自成音节') + '</span>';
    if (special) {
      out += '<span class="dl">声调</span><span class="dv">' + st.tone.name + '</span>' +
        '<span class="dp">' + special + '的特殊拼写，不标声调</span>';
    } else if (st.p.tone === '0') {
      out += '<span class="dl">声调</span><span class="dv">轻声</span><span class="dp">不设符号</span>';
    } else if (st.omitted) {
      out += '<span class="dl">声调</span><span class="dv">' + st.tone.name + '</span><span class="dp">省写</span>';
    } else {
      out += '<span class="dl">声调</span><span class="dv">' + st.tone.name + '</span>' +
        '<span class="dp">（' + st.tone.points.join(' ') + '）</span>';
    }
    return out;
  }

  function syllableBlock(token, char) {
    var cells;
    try {
      cells = S.syllableToCells(token, char);
    } catch (e) {
      return '<p class="dict-err">' + escapeHtml(e.message) + '</p>';
    }
    return '<div class="dict-row" data-token="' + token + '">' +
      '<div class="dict-head">' +
      '<div class="dict-top">' +
      (char ? '<b>' + char + '</b>' : '') +
      '<span>' + S.toneMark(token) + '</span>' +
      '</div>' +
      '<div class="dict-cells">' + stepHTML(cells, 'sm') + '</div>' +
      '</div>' +
      '<div class="dict-break">' + breakHTML(token, char) + '</div>' +
      '</div>';
  }

  function wordBlock(word, p) {
    var chars = word.match(/[\u4e00-\u9fa5]/g) || [];
    var toks = p.match(/[a-zü]+[0-5]/g) || [];
    var cells = [], lines = [];
    for (var i = 0; i < toks.length; i++) {
      try {
        cells = cells.concat(S.syllableToCells(toks[i], chars[i]));
      } catch (e) {
        return '<p class="dict-err">' + escapeHtml(e.message) + '</p>';
      }
      var st = toneState(toks[i]);
      var ch = chars[i];
      var special = (ch === '他' || ch === '它') && st.p.pinyin === 'ta' && st.p.tone === '1';
      var toneText = special ? st.tone.name + '·特殊拼写不标'
        : (st.p.tone === '0' ? '轻声' : (st.omitted ? st.tone.name + '·省' : st.tone.name));
      lines.push('<span class="dl">' + (ch || '·') + '</span>' +
        '<span class="dv">' + S.toneMark(toks[i]) + '</span>' +
        '<span class="dp">' + (special && ch === '它' ? '它字符 + ' : '') +
        (st.sp.initial || '无') + ' + ' + (st.sp.final || '无') + ' + ' + toneText + '</span>');
    }
    return '<div class="dict-row">' +
      '<div class="dict-head"><div class="dict-top"><b>' + word + '</b>' +
      '<span>' + S.wordToneMarks(p) + '</span></div></div>' +
      '<div class="dict-word-cells">' + stepHTML(cells, 'sm') + '</div>' +
      '<div class="dict-break">' + lines.join('') + '</div>' +
      '</div>';
  }

  /* 不带调拼音查询结果：同音字列表（按一级字表顺序），每项带拼音与盲文 */
  function homophoneListHTML(res) {
    var html = '<div class="dict-homo-head">拼音 <b>' + escapeHtml(res.plain) + '</b> · 共 ' +
      res.count + ' 个同音字（按《通用规范汉字表》一级字表顺序）</div>' +
      '<div class="dict-homo-grid">';
    res.items.forEach(function (it) {
      html += '<div class="dict-homo-item">' +
        '<b>' + it.char + '</b>' +
        '<span class="dh-py">' + S.toneMark(it.pinyin) + '</span>' +
        (it.ok
          ? '<span class="dh-cells">' + stepHTML(it.cells, 'sm') + '</span>'
          : '<span class="dh-err">无法生成盲文</span>') +
        '</div>';
    });
    html += '</div>';
    return html;
  }

  function cellItemRoleText(c) {
    if (!c) return '';
    if (c.role === 'digit') return '数字 ' + (c.sym || '');
    if (c.role === 'letter') return '字母 ' + (c.sym || '');
    if (c.role === 'sign') return c.sym === '数字符' ? '数字号' : (c.sym || '符号');
    if (c.role === 'punct') return '标点 ' + (c.sym || c.char || '');
    if (c.role === 'initial') return '声母 ' + (c.sym || '');
    if (c.role === 'final') return '韵母 ' + (c.sym || '');
    if (c.role === 'tone') return '声调 ' + (c.sym || '');
    return c.sym || c.char || '';
  }

  function appendixBlock(it) {
    var kind = it.type === 'digits' ? '阿拉伯数字'
      : it.type === 'letters' ? '英文字母'
      : it.type === 'punct' ? '标点' : '文本';
    var cells = it.cells || [];
    var lines = '';
    (it.cellItems || []).forEach(function (c) {
      lines += '<span class="dl">' + escapeHtml(cellItemRoleText(c)) + '</span>' +
        '<span class="dp">（' + (c.pts || []).join(' ') + '）</span>';
    });
    return '<div class="dict-row">' +
      '<div class="dict-head"><div class="dict-top"><b>' + escapeHtml(it.input || '') + '</b>' +
      '<span>' + kind + '</span></div>' +
      '<div class="dict-cells">' + stepHTML(cells, 'sm') + '</div></div>' +
      '<div class="dict-break">' + lines + '</div>' +
      '</div>';
  }

  function textBlock(q) {
    var res = BU ? BU.convert(q) : null;
    if (!res || !res.ok) {
      return '<p class="dict-err">' + escapeHtml((res && res.error) || ('无法识别「' + q + '」。')) + '</p>';
    }
    var html = '';
    (res.items || []).forEach(function (it) {
      if (it.type === 'hanzi') html += syllableBlock(it.pinyin, it.char);
      else html += appendixBlock(it);
    });
    if (res.notes && res.notes.length) {
      html += '<p class="dict-err">' + escapeHtml(res.notes.join('；')) + '</p>';
    }
    return html || '<p class="dict-empty">没有可显示的盲文。</p>';
  }

  function renderDict(raw) {
    var out = $('#dictOut');
    var q = String(raw || '').trim();
    if (!q) {
      out.innerHTML = '<p class="dict-empty">输入汉字、数字、英文字母、带调拼音或不带调拼音，回车查询。</p>';
      return;
    }
    if (WORD_PY[q] && q.length > 1 && !/[0-9A-Za-z]/.test(q)) { out.innerHTML = wordBlock(q, WORD_PY[q]); return; }

    var chars = q.match(/[\u4e00-\u9fa5]/g);
    if (chars && chars.join('') === q) {
      // 单字优先给出逐项拆解；多字词给出整词写法
      if (chars.length === 1) {
        var one = BU ? BU.fromChar(q) : null;
        if (one && !one.ok) {
          out.innerHTML = '<p class="dict-err">' + escapeHtml(one.error) + '</p>';
          return;
        }
        var tokOne = one && one.ok ? one.pinyin : CHAR_PY[q];
        if (tokOne) {
          out.innerHTML = syllableBlock(tokOne, q);
          return;
        }
      }
      var html = '', miss = [];
      chars.forEach(function (ch) {
        var tok = '';
        if (BU && BU.fromChar) {
          var r = BU.fromChar(ch);
          if (r.ok) tok = r.pinyin;
        }
        if (!tok) tok = CHAR_PY[ch] || '';
        if (!tok) { miss.push(ch); return; }
        html += syllableBlock(tok, ch);
      });
      if (miss.length) {
        html += '<p class="dict-err">字表暂无：' + miss.join('、') + '。可改用带调拼音查询。</p>';
      }
      out.innerHTML = html || '<p class="dict-empty">字表里还没有这个字，试试带调拼音。</p>';
      return;
    }

    var hasUpper = /[A-Z]/.test(q);
    var hasDigit = /[0-9]/.test(q);

    /* 不带调拼音：列出全部同音字及对应盲文（纯字母且反向索引命中） */
    if (BU && !hasDigit && !hasUpper && !/^[A-Za-z]$/.test(q)) {
      var pr = BU.fromPlainPinyin(q);
      if (pr.ok) {
        out.innerHTML = homophoneListHTML(pr);
        return;
      }
    }

    /* 带调拼音：单音节或空格分隔多音节；无效则交给混合文本分支 */
    var parts = q.split(/\s+/).filter(Boolean);
    if (BU && !hasUpper && parts.length > 0) {
      var tonedAll = parts.every(function (t) { return !!normalizePinyin(t); });
      if (tonedAll) {
        var blocks = [], okAll = true;
        for (var i = 0; i < parts.length; i++) {
          var tok = normalizePinyin(parts[i]);
          var vr = BU.fromTonedPinyin(tok, '');
          if (!vr.ok) { okAll = false; break; }
          blocks.push(syllableBlock(tok, ''));
        }
        if (okAll) {
          out.innerHTML = blocks.join('');
          return;
        }
      }
    }

    /* 数字、英文字母、标点及汉字混合文本：统一由 BrailleUtil.convert 生成 */
    if (BU && typeof BU.convert === 'function') {
      out.innerHTML = textBlock(q);
      return;
    }

    out.innerHTML = '<p class="dict-err">无法识别「' + escapeHtml(q) + '」。请输入汉字、数字、英文字母或拼音。</p>';
  }

  function initDict() {
    var input = $('#dictInput');
    if (!input) return;
    function run() { renderDict(input.value); }
    $('#dictBtn').addEventListener('click', run);
    var chips = $('#dictChips');
    if (chips) {
      chips.addEventListener('click', function (e) {
        var b = e.target.closest('[data-dict]');
        if (!b) return;
        input.value = b.dataset.dict;
        renderDict(input.value);
      });
    }
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); run(); }
    });
    renderDict('');
  }

  /* ================= 章节测试 ================= */
  var CHAPTERS = {};
  var SCORE_KEY = 'braille.chapterQuiz.v1';
  var quiz = { chapter: '', qs: [], idx: 0, right: 0, answered: false };

  function loadScores() {
    try { return JSON.parse(localStorage.getItem(SCORE_KEY)) || {}; } catch (e) { return {}; }
  }
  function saveBest(id, score) {
    var s = loadScores();
    if (!(id in s) || score > s[id]) s[id] = score;
    try { localStorage.setItem(SCORE_KEY, JSON.stringify(s)); } catch (e) {}
    return s[id];
  }

  var GEN_S1, GEN_S2, GEN_S3, GEN_S4, GEN_S5, GEN_S6, GEN_S7, GEN_S8, GEN_S9, GEN_S10, GEN_S11, GEN_S12;

  /* 本章测试：3 · 方与点位 */
  GEN_S1 = function () {
    var pool = [];
    var symbols = [
      { label: 'b', pts: S.INITIALS.b }, { label: 'm', pts: S.INITIALS.m },
      { label: 'zh', pts: S.INITIALS.zh }, { label: 'a', pts: S.FINALS.a },
      { label: 'ai', pts: S.FINALS.ai }, { label: 'ong', pts: S.FINALS.ong },
      { label: '上声', pts: S.TONES['3'].points }, { label: '去声', pts: S.TONES['4'].points }
    ];
    shuffle(symbols).slice(0, 3).forEach(function (item) {
      var others = shuffle(symbols.filter(function (x) {
        return x.pts.join() !== item.pts.join();
      })).slice(0, 3).map(function (x) { return '<span>' + ptsText(x.pts) + '</span>'; });
      pool.push(choiceQ('这一方的点位读法是？', '<span>' + ptsText(item.pts) + '</span>', others,
        '点位按左列 1 2 3、右列 4 5 6 的顺序称说，这一方读作' + ptsText(item.pts) + '。',
        { cells: [item.pts] }));
    });
    var pos = [['1', '左列上'], ['2', '左列中'], ['3', '左列下'],
      ['4', '右列上'], ['5', '右列中'], ['6', '右列下']];
    shuffle(pos).slice(0, 2).forEach(function (p) {
      var others = shuffle(pos.filter(function (x) { return x[0] !== p[0]; }))
        .slice(0, 3).map(function (x) { return '<span>' + x[1] + '</span>'; });
      pool.push(choiceQ('第 ' + p[0] + ' 点位于哪一行哪一列？', '<span>' + p[1] + '</span>', others,
        '左列自上而下 1、2、3；右列自上而下 4、5、6。'));
    });
    return pool;
  };

  var UNIQUE_INITIALS = ['b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'zh', 'ch', 'sh', 'r', 'z', 'c', 's'];

  /* 5 · 声母符号 */
  GEN_S2 = function () {
    var pool = [];
    shuffle(UNIQUE_INITIALS).slice(0, 2).forEach(function (k) {
      var others = shuffle(UNIQUE_INITIALS.filter(function (x) { return x !== k; }))
        .slice(0, 3).map(function (x) { return '<span>' + x + '</span>'; });
      pool.push(choiceQ('这一方是哪个声母？', '<span>' + k + '</span>', others,
        '声母 ' + k + ' 的点位是' + ptsText(S.INITIALS[k]) + '。', { cells: [S.INITIALS[k]] }));
    });
    var forward = shuffle(UNIQUE_INITIALS.concat(['g', 'j', 'k', 'q', 'h', 'x'])).slice(0, 3);
    forward.forEach(function (k) {
      var right = cellsHTML([S.INITIALS[k]]);
      var d = shuffle(UNIQUE_INITIALS.filter(function (x) {
        return S.INITIALS[x].join() !== S.INITIALS[k].join();
      })).slice(0, 3).map(function (x) { return cellsHTML([S.INITIALS[x]]); });
      pool.push(choiceQ('声母 ' + k + ' 的盲文是？', right, d,
        '声母 ' + k + '：' + ptsText(S.INITIALS[k]) + '。'));
    });
    return pool;
  };

  /* 6 · 韵母符号 */
  GEN_S3 = function () {
    var pool = [];
    var all = Object.keys(S.FINALS);
    var unique = all.filter(function (k) { return k !== 'o' && k !== 'e' && k !== 'ueng'; });
    shuffle(unique).slice(0, 2).forEach(function (k) {
      var others = shuffle(unique.filter(function (x) { return x !== k; }))
        .slice(0, 3).map(function (x) { return '<span>' + x + '</span>'; });
      pool.push(choiceQ('这一方是哪个韵母？', '<span>' + k + '</span>', others,
        '韵母 ' + k + ' 的点位是' + ptsText(S.FINALS[k]) + '。', { cells: [S.FINALS[k]] }));
    });
    shuffle(all).slice(0, 3).forEach(function (k) {
      var right = cellsHTML([S.FINALS[k]]);
      var d = shuffle(all.filter(function (x) {
        return S.FINALS[x].join() !== S.FINALS[k].join();
      })).slice(0, 3).map(function (x) { return cellsHTML([S.FINALS[x]]); });
      pool.push(choiceQ('韵母 ' + k + ' 的盲文是？', right, d,
        '韵母 ' + k + '：' + ptsText(S.FINALS[k]) + '。'));
    });
    return pool;
  };

  /* 7 · 四声与轻声 */
  GEN_S4 = function () {
    var pool = [];
    var names = [['1', '阴平'], ['2', '阳平'], ['3', '上声'], ['4', '去声']];
    shuffle(names).slice(0, 3).forEach(function (t) {
      var right = cellsHTML([S.TONES[t[0]].points]);
      var d = shuffle(names.filter(function (x) { return x[0] !== t[0]; }))
        .slice(0, 3).map(function (x) { return cellsHTML([S.TONES[x[0]].points]); });
      pool.push(choiceQ(t[1] + '的盲文是？', right, d,
        t[1] + '：' + ptsText(S.TONES[t[0]].points) + '。'));
    });
    pool.push(choiceQ('轻声的盲文写法是？', '<span>不设符号</span>', [
      cellsHTML([S.TONES['1'].points]), cellsHTML([S.TONES['2'].points]), cellsHTML([S.TONES['3'].points])
    ], '轻声不标声调符号，直接写声母、韵母。'));
    pool.push(binaryQ('判断：轻声也要写声调符号。', '<span>不正确</span>', '<span>正确</span>',
      '方案 7：轻声不设声调符号。'));
    return pool;
  };

  /* 8 · 标点与专用符号 */
  GEN_S5 = function () {
    var pool = [];
    var names = ['句号', '逗号', '顿号', '分号', '问号', '叹号', '冒号', '破折号', '省略号', '间隔号'];
    var items = S.PUNCT.filter(function (p) { return names.indexOf(p.name) !== -1; });
    shuffle(items).slice(0, 3).forEach(function (p) {
      var right = cellsHTML(p.cells, 'xs');
      var d = shuffle(items.filter(function (x) {
        return x !== p && JSON.stringify(x.cells) !== JSON.stringify(p.cells);
      })).slice(0, 3).map(function (x) { return cellsHTML(x.cells, 'xs'); });
      pool.push(choiceQ('「' + p.mark + '」的盲文是？', right, d,
        p.name + '：' + p.cells.map(ptsText).join('') + '。'));
    });
    shuffle(items).slice(0, 2).forEach(function (p) {
      var others = shuffle(items.filter(function (x) { return x !== p; }))
        .slice(0, 3).map(function (x) { return '<span>' + x.name + '</span>'; });
      pool.push(choiceQ('这一串盲文是什么符号？', '<span>' + p.name + '</span>', others,
        p.mark + ' 写作' + p.cells.map(ptsText).join('') + '。', { cells: p.cells }));
    });
    return pool;
  };

  var SPELL_TRIES = [['zhong1', '中'], ['guo2', '国'], ['he2', '和'], ['ai4', '爱'],
    ['ren2', '人'], ['ba4', '坝'], ['er2', '而'], ['wo3', '我'], ['shu1', '书'], ['xin1', '心']];

  /* 9 · 音节拼写 */
  GEN_S6 = function () {
    var pool = [];
    shuffle(SPELL_TRIES).slice(0, 3).forEach(function (item) {
      var token = item[0], ch = item[1];
      var roles;
      try { roles = S.syllableCells(token, ch); } catch (e) { return; }
      var correct = roles.map(function (c) { return c.pts; });
      var variants = [];
      var noTone = correct.filter(function (p, i) { return roles[i].role !== 'tone'; });
      if (noTone.length !== correct.length) variants.push(noTone);
      roles.forEach(function (r, i) {
        if (r.role === 'initial') {
          var other = pick(UNIQUE_INITIALS.filter(function (x) {
            return S.INITIALS[x].join() !== r.pts.join();
          }));
          if (other) {
            var v = correct.map(function (c) { return c.slice(); });
            v[i] = S.INITIALS[other];
            variants.push(v);
          }
        }
        if (r.role === 'final') {
          var fs = Object.keys(S.FINALS).filter(function (x) {
            return S.FINALS[x].join() !== r.pts.join();
          });
          var f = pick(fs);
          if (f) {
            var v2 = correct.map(function (c) { return c.slice(); });
            v2[i] = S.FINALS[f];
            variants.push(v2);
          }
        }
      });
      // 声调本应省写时，补一个多写声调的错误写法
      var hasTone = roles.some(function (r) { return r.role === 'tone'; });
      if (!hasTone) {
        variants.push(correct.concat([S.TONES[pick(['1', '2', '3', '4'])].points]));
      }
      // 次序颠倒
      variants.push(correct.slice().reverse());
      var seen = {};
      var d = [];
      variants.forEach(function (v) {
        var key = JSON.stringify(v);
        if (key === JSON.stringify(correct) || seen[key]) return;
        seen[key] = 1;
        d.push(cellsHTML(v, 'xs'));
      });
      pool.push(choiceQ('「' + ch + '」（' + S.toneMark(token) + '）的盲文是？',
        cellsHTML(correct, 'xs'), d,
        '按方案第 9、10 章依次写声母、韵母、声调；声调是否省写见第 10 章。'));
    });
    pool.push(binaryQ('判断：音节 zhi、chi、shi、ri、zi、ci、si 省略韵母 i，声母自成音节。',
      '<span>正确</span>', '<span>不正确</span>', '方案 9.2：这类音节省略韵母 i，只写声母。'));
    pool.push(binaryQ('判断：「他」和「她」的盲文写法相同。',
      '<span>不正确</span>', '<span>正确</span>',
      '「他」按 9.4 特殊拼写写作 ⠞⠁；「她」还要加声调符号 ⠁。'));
    return pool;
  };

  var OMIT_TRIES = [['ba4', '坝'], ['ci2', '词'], ['fen1', '芬'], ['wo3', '我'], ['wo4', '沃'],
    ['tian2', '田'], ['he2', '和'], ['kuai4', '快'], ['er2', '而'], ['er4', '二'],
    ['zhong4', '重'], ['tou2', '头'], ['le4', '乐'], ['zi4', '字']];

  function omitReason(token) {
    var st = toneState(token);
    var p = st.p, sp = st.sp, init = sp.initial;
    if (p.tone === '0') return '轻声不设声调符号，属省写。';
    if (!init) {
      if (st.omitted) return '零声母音节省写去声，或属于 yī、ér、wǒ、yě、yǒu 等例外情形。';
      return '零声母音节中，e 以及 yì、èr、wò、yè、yòu 不省写。';
    }
    if (st.omitted) {
      if (init === 'f' && p.tone === '1') return '声母 f 省写阴平。';
      if (['p', 'm', 't', 'n', 'h', 'q', 'ch', 'r', 'c'].indexOf(init) !== -1 && p.tone === '2') {
        return '声母 ' + init + ' 省写阳平（tóu 除外）。';
      }
      if (['b', 'd', 'l', 'g', 'k', 'j', 'x', 'zh', 'sh', 'z', 's'].indexOf(init) !== -1 && p.tone === '4') {
        return '声母 ' + init + ' 省写去声（lè、zì 除外）。';
      }
    }
    if (init === 't' && sp.final === 'ou' && p.tone === '2') return '音节 tóu 是阳平省写的例外，声调不省。';
    if (init === 'l' && sp.final === 'e' && p.tone === '4') return '音节 lè 是去声省写的例外，声调不省。';
    if (init === 'z' && p.pinyin === 'zi' && p.tone === '4') return '音节 zì 是去声省写的例外，声调不省。';
    return '每个声母只对一种声调省写，这个声调要写出。';
  }

  /* 10 · 标调与省写 */
  GEN_S7 = function () {
    var pool = [];
    shuffle(OMIT_TRIES).slice(0, 5).forEach(function (item) {
      var token = item[0], ch = item[1];
      var st = toneState(token);
      pool.push(binaryQ('「' + ch + '」（' + S.toneMark(token) + '）的声调符号要省写吗？',
        st.omitted ? '<span>省写</span>' : '<span>不省写</span>',
        st.omitted ? '<span>不省写</span>' : '<span>省写</span>',
        omitReason(token)));
    });
    return pool;
  };

  /* 11 · 常用字简写 */
  GEN_S8 = function () {
    var pool = [];
    var rows = window.BRAILLE_JIANXIE || [];
    shuffle(rows).slice(0, 3).forEach(function (r) {
      var right = cellsHTML(r.short, 'xs');
      var d = [cellsHTML(r.full, 'xs')].concat(shuffle(rows.filter(function (x) { return x !== r; }))
        .slice(0, 2).map(function (x) { return cellsHTML(x.short, 'xs'); }));
      pool.push(choiceQ('「' + r.w + '」的简写形式是？', right, d,
        '「' + r.w + '」简写为' + r.short.map(ptsText).join('') + '。'));
    });
    pool.push(binaryQ('判断：「他」在「他用」里可以简写。',
      '<span>不正确</span>', '<span>正确</span>',
      '方案 11.2：后面连写韵母自成的音节时，不能简写。'));
    pool.push(binaryQ('判断：「她」的简写形式与「他」相同。',
      '<span>不正确</span>', '<span>正确</span>',
      '「她」的简写保留韵母 a 的一方，写作 ⠞⠁ 两方；「他」简写只有 ⠞ 一方。'));
    return pool;
  };

  /* 12 · 分词连写 */
  GEN_S9 = function () {
    var pool = [];
    var words = [['盲文', ['mang2', 'wen2']], ['中国', ['zhong1', 'guo2']], ['读书', ['du2', 'shu1']]];
    words.forEach(function (w) {
      var cells = [];
      w[1].forEach(function (t) { cells = cells.concat(S.syllableToCells(t)); });
      var gap = w[1][0] ? S.syllableToCells(w[1][0]).length : 2;
      var wrong1 = '<span class="cells">' + stepHTML(cells.slice(0, gap), 'xs') +
        '<span class="cell-space"></span>' + stepHTML(cells.slice(gap), 'xs') + '</span>';
      var wrong2 = '<span class="cells">' + stepHTML(cells.slice(0, 1), 'xs') +
        '<span class="cell-space"></span>' + stepHTML(cells.slice(1), 'xs') + '</span>';
      var wrong3 = '<span class="cells">' + stepHTML(cells.slice().reverse(), 'xs') + '</span>';
      pool.push(choiceQ('「' + w[0] + '」的正确写法是？', cellsHTML(cells, 'xs'),
        [wrong1, wrong2, wrong3], '词内各音节连写，词与词之间才分开。'));
    });
    pool.push(binaryQ('判断：单音节词重叠（人人、看看、条条）要连写。',
      '<span>正确</span>', '<span>不正确</span>', '方案 12.2.4：单音节词重叠连写。'));
    pool.push(binaryQ('判断：双音节词重叠（研究研究、雪白雪白）也要连写。',
      '<span>不正确</span>', '<span>正确</span>', '方案 12.2.4：双音节词重叠要分写。'));
    return pool;
  };


  /* 附录 A · 布莱尔盲文符号排列顺序 */
  GEN_S12 = function () {
    var pool = [];
    var rows = window.BRAILLE_ORDER_ROWS || [];
    var r1 = rows[0] || [[1], [1, 2], [1, 4], [1, 4, 5], [1, 5]];
    pool.push(choiceQ('《国家通用盲文方案》附录 A 把 63 个盲文符号分成几行？', '<span>7 行</span>',
      ['<span>6 行</span>', '<span>8 行</span>', '<span>10 行</span>'],
      '附录 A 按第一行到第七行排列，共 7 行 63 个符号。'));
    pool.push(choiceQ('附录 A 第六行有多少个符号？', '<span>6 个</span>',
      ['<span>5 个</span>', '<span>7 个</span>', '<span>10 个</span>'],
      '各行数量依次为 10、10、10、10、10、6、7。'));
    pool.push(choiceQ('附录 A 第七行有多少个符号？', '<span>7 个</span>',
      ['<span>6 个</span>', '<span>8 个</span>', '<span>10 个</span>'],
      '各行数量依次为 10、10、10、10、10、6、7。'));
    pool.push(choiceQ('附录 A 第一行的第一个符号是？', cellsHTML([r1[0]], 'xs'),
      [cellsHTML([[2]], 'xs'), cellsHTML([[1, 2]], 'xs'), cellsHTML([[1, 4]], 'xs')],
      '第一行第一个符号的点位是 1。'));
    pool.push(choiceQ('附录 A 第一行的第二个符号是？', cellsHTML([r1[1]], 'xs'),
      [cellsHTML([[2]], 'xs'), cellsHTML([[1, 4]], 'xs'), cellsHTML([[1, 3]], 'xs')],
      '第一行第二个符号的点位是 1 2。'));
    pool.push(choiceQ('附录 A 第二行的第一个符号是？', cellsHTML([[1, 3]], 'xs'),
      [cellsHTML([[1, 6]], 'xs'), cellsHTML([[2]], 'xs'), cellsHTML([[3, 4]], 'xs')],
      '第二行从点位 1 3 开始。'));
    pool.push(binaryQ('判断：附录 A 中的 63 个符号互不重复。',
      '<span>正确</span>', '<span>不正确</span>',
      '附录 A 共 63 个符号，覆盖全部非空六点盲文方，互不重复。'));
    pool.push(choiceQ('附录 A 第三行的第一个符号是？',
      cellsHTML([[1, 3, 6]], 'xs'),
      [cellsHTML([[1, 3]], 'xs'), cellsHTML([[1, 6]], 'xs'), cellsHTML([[2]], 'xs')],
      '第三行从点位 1 3 6 开始。'));
    return pool;
  };

  /* 附录 B · 数字盲文 */
  GEN_S10 = function () {
    var pool = [];
    var digit = function (d) { return S.DIGITS[d].slice(); };
    var d123 = BU.fromDigits('123').cells;
    pool.push(choiceQ('数字串「123」的正确盲文写法是？', cellsHTML(d123, 'xs'),
      [cellsHTML([digit('1'), digit('2'), digit('3')], 'xs'),
       cellsHTML([S.DIGIT_SIGN.slice(), digit('1'), S.DIGIT_SIGN.slice(), digit('2'), S.DIGIT_SIGN.slice(), digit('3')], 'xs'),
       cellsHTML(BU.fromDigits('124').cells, 'xs')],
      '数字号只写在数字串最前面一次，后面依次写 1、2、3 的数字点位。'));
    pool.push(choiceQ('连续书写多位数（如 123）时，数字号应怎样写？', '<span>只在最前面写一次</span>',
      ['<span>每个数字前都写一次</span>', '<span>只在最后一个数字前写</span>', '<span>不需要写数字号</span>'],
      '数字号写在数字串之前，连续数字只在最前面写一次。'));
    pool.push(choiceQ('数字 7 的盲文点位是？', cellsHTML([digit('7')], 'xs'),
      [cellsHTML([digit('1')], 'xs'), cellsHTML([digit('4')], 'xs'), cellsHTML([digit('9')], 'xs')],
      '数字 7 对应英文字母 g 的点位。'));
    pool.push(choiceQ('数字 0 的盲文点位与哪个英文字母相同？', '<span>j</span>',
      ['<span>i</span>', '<span>h</span>', '<span>a</span>'],
      '数字 1—9 对应 a—i，数字 0 对应 j。'));
    pool.push(binaryQ('判断：数字 1 与英文字母 a 点位相同，所以书写数字时可以省略数字号。',
      '<span>不正确</span>', '<span>正确</span>',
      '两者点位相同，正因如此数字前必须加数字号，才能与字母区分。'));
    pool.push(choiceQ('混合文本「北京1号」中，数字 1 前面应添加什么？', '<span>数字号</span>',
      ['<span>大写号</span>', '<span>小写号</span>', '<span>什么都不加</span>'],
      '数字串前加数字号；汉字部分按汉字规则书写，数字部分按数字规则书写。'));
    pool.push(choiceQ('数字串「7105」的正确盲文写法是？', cellsHTML(BU.fromDigits('7105').cells, 'xs'),
      [cellsHTML([digit('7'), digit('1'), digit('0'), digit('5')], 'xs'),
       cellsHTML([S.DIGIT_SIGN.slice(), digit('7'), S.DIGIT_SIGN.slice(), digit('1'), S.DIGIT_SIGN.slice(), digit('0'), S.DIGIT_SIGN.slice(), digit('5')], 'xs'),
       cellsHTML(BU.fromDigits('7150').cells, 'xs')],
      '7105 只在 7 前写一次数字号，1、0、5 直接写数字点位。'));
    pool.push(binaryQ('判断：数字与汉字混排时，数字串前仍需要写数字号。',
      '<span>正确</span>', '<span>不正确</span>',
      '数字号用于标明后面的点位按数字读取，与前后是否为汉字无关。'));
    return pool;
  };

  /* 附录 C · 字母盲文 */
  GEN_S11 = function () {
    var pool = [];
    var letter = function (ch) { return S.ENGLISH[ch.toLowerCase()].slice(); };
    var lowerSign = BU.fromLetters('a').cellItems[0].pts.slice();
    var upperSign = BU.fromLetters('A').cellItems[0].pts.slice();
    var abc = BU.fromLetters('abc').cells;
    var ABC = BU.fromLetters('ABC').cells;
    pool.push(choiceQ('小写字母串「abc」的正确盲文写法是？', cellsHTML(abc, 'xs'),
      [cellsHTML(ABC, 'xs'),
       cellsHTML([letter('a'), letter('b'), letter('c')], 'xs'),
       cellsHTML([lowerSign, letter('a'), lowerSign, letter('b'), lowerSign, letter('c')], 'xs')],
      '小写字母串只在串首加一次小写号，后面依次写 a、b、c 的字母点位。'));
    pool.push(choiceQ('大写字母串「ABC」的正确盲文写法是？', cellsHTML(ABC, 'xs'),
      [cellsHTML(abc, 'xs'),
       cellsHTML([letter('a'), letter('b'), letter('c')], 'xs'),
       cellsHTML([upperSign, letter('a'), upperSign, letter('b'), upperSign, letter('c')], 'xs')],
      '大写字母串在串首加大写号，后面依次写 A、B、C 的字母点位。'));
    pool.push(choiceQ('大写字母 A 前面的字母引导符是？', cellsHTML([upperSign], 'xs'),
      [cellsHTML([lowerSign], 'xs'), cellsHTML([S.DIGIT_SIGN.slice()], 'xs'), cellsHTML([letter('a')], 'xs')],
      '大写字母前加大写号；小写字母前加小写号。'));
    pool.push(choiceQ('小写字母 a 前面的字母引导符是？', cellsHTML([lowerSign], 'xs'),
      [cellsHTML([upperSign], 'xs'), cellsHTML([S.DIGIT_SIGN.slice()], 'xs'), cellsHTML([letter('a')], 'xs')],
      '小写字母前加小写号。'));
    pool.push(choiceQ('字母「z」的盲文点位是？', cellsHTML([letter('z')], 'xs'),
      [cellsHTML([letter('x')], 'xs'), cellsHTML([letter('y')], 'xs'), cellsHTML([letter('r')], 'xs')],
      '字母 z 的盲文点位见本章字母对照表。'));
    pool.push(choiceQ('混合文本「1F」的正确盲文写法是？', cellsHTML(BU.textToCells('1F'), 'xs'),
      [cellsHTML(BU.textToCells('1f'), 'xs'),
       cellsHTML([S.DIGIT_SIGN.slice(), S.DIGITS['1'].slice(), letter('f')], 'xs'),
       cellsHTML([upperSign, letter('f'), S.DIGIT_SIGN.slice(), S.DIGITS['1'].slice()], 'xs')],
      '数字 1 前加数字号，大写字母 F 前加大写号。'));
    pool.push(binaryQ('判断：大小写字母点位相同，所以大写号和小写号可以混用。',
      '<span>不正确</span>', '<span>正确</span>',
      '大小写字母点位相同，但引导符不同：大写用大写号，小写用小写号，不能混用。'));
    pool.push(binaryQ('判断：同一大小写连续字母只在串首加一次字母号；大小写切换时应补写对应字母号。',
      '<span>正确</span>', '<span>不正确</span>',
      '连续同大小写字母共用一个引导符；大小写切换时补写新的字母号。'));
    return pool;
  };

  var GENERATORS = {
    s1: GEN_S1, s2: GEN_S2, s3: GEN_S3, s4: GEN_S4, s5: GEN_S5,
    s6: GEN_S6, s7: GEN_S7, s8: GEN_S8, s9: GEN_S9,
    s10: GEN_S10, s11: GEN_S11, s12: GEN_S12
  };

  function buildChapters() {
    $$('#bookToc [data-target]').forEach(function (btn) {
      var id = btn.dataset.target;
      if (!GENERATORS[id]) return;
      var noEl = btn.querySelector('i'), nameEl = btn.querySelector('span');
      var sec = document.getElementById(id);
      var h = sec && (sec.querySelector('.sec-head h2') || sec.querySelector('h2'));
      CHAPTERS[id] = {
        id: id,
        no: noEl ? noEl.textContent.trim() : '',
        name: nameEl ? nameEl.textContent.trim() : '',
        title: h ? h.textContent.trim() : (nameEl ? nameEl.textContent.trim() : ''),
        gen: GENERATORS[id]
      };
    });
  }

  function starHTML(n, total) {
    var out = '';
    for (var i = 0; i < total; i++) out += '<span class="' + (i < n ? 'on' : 'off') + '">★</span>';
    return out;
  }

  var CHAPTER_PASS = 3;
  var TOC_STATE_TEXT = { passed: '已通过', failed: '未通过', pending: '未测试' };

  function chapterState(id, scores) {
    if (!(id in scores)) return 'pending';
    return scores[id] >= CHAPTER_PASS ? 'passed' : 'failed';
  }

  function updateTocStatus(scores) {
    $$('#bookToc [data-target]').forEach(function (link) {
      var id = link.dataset.target;
      var state = chapterState(id, scores);
      var mark = link.querySelector('.toc-state');
      if (!mark) {
        mark = document.createElement('em');
        mark.className = 'toc-state';
        link.appendChild(mark);
      }
      if (!mark.querySelector('.toc-state-text')) {
        mark.innerHTML = '<span class="toc-state-icon" aria-hidden="true"></span>' +
          '<span class="toc-state-text"></span>';
      }
      var label = TOC_STATE_TEXT[state];
      mark.classList.toggle('passed', state === 'passed');
      mark.classList.toggle('failed', state === 'failed');
      mark.setAttribute('aria-label', label);
      mark.title = label;
      var txt = mark.querySelector('.toc-state-text');
      if (txt) txt.textContent = label;
    });
  }

  function updateRail() {
    var scores = loadScores();
    updateTocStatus(scores);
    $$('[data-cta-score]').forEach(function (el) {
      var cta = el.closest('[data-cta]');
      var id = cta ? cta.dataset.cta : '';
      var s = scores[id];
      el.textContent = (s != null) ? '已完成测试 · 可再测一次' : '5 题 · 检验本章要点';
      el.classList.toggle('cta-best', s != null);
    });
  }

  function setChapter() {
    updateRail();
  }

  /* ---- 弹层渲染 ---- */
  function openQuiz(id) {
    var meta = CHAPTERS[id];
    if (!meta) return;
    quiz.chapter = id;
    quiz.qs = shuffle(meta.gen()).slice(0, 5);
    quiz.idx = 0;
    quiz.right = 0;
    quiz.answered = false;
    $('#cqTitle').textContent = meta.title;
    $('#cqKicker').textContent = '本章测试 · ' + meta.no;
    $('#cqNext').hidden = false;
    $('#chapterQuiz').hidden = false;
    document.body.classList.add('quiz-open');
    renderQuestion();
    $('#cqClose').focus();
  }

  function closeQuiz() {
    $('#chapterQuiz').hidden = true;
    document.body.classList.remove('quiz-open');
  }

  function renderQuestion() {
    var item = quiz.qs[quiz.idx];
    if (!item) return;
    quiz.answered = false;
    var body = $('#cqBody');
    $('#cqBar').style.width = (quiz.idx / quiz.qs.length * 100) + '%';
    $('#cqCount').textContent = (quiz.idx + 1) + ' / ' + quiz.qs.length;
    var sub = item.cells ? '<div class="cq-sub">' + stepHTML(item.cells, 'lg') + '</div>' : '';
    var opts = item.options.map(function (o, i) {
      return '<button class="cq-opt" type="button" data-i="' + i + '">' + o.html + '</button>';
    }).join('');
    body.innerHTML = '<p class="cq-q">' + item.q + '</p>' +
      (item.hint ? '<p class="cq-hint">' + item.hint + '</p>' : '') +
      sub +
      '<div class="cq-options"' + (item.two ? ' style="grid-template-columns:1fr 1fr"' : '') + '>' + opts + '</div>' +
      '<p class="cq-feedback" id="cqFeedback" role="status" aria-live="polite" hidden></p>' +
      (item.why ? '<p class="cq-why" id="cqWhy" hidden>' + item.why + '</p>' : '');
    var next = $('#cqNext');
    next.disabled = true;
    next.textContent = quiz.idx === quiz.qs.length - 1 ? '查看结果' : '下一题';
    body.scrollTop = 0;
  }

  function answerOption(i) {
    if (quiz.answered) return;
    var item = quiz.qs[quiz.idx];
    var chosen = item.options[i];
    if (!chosen) return;
    quiz.answered = true;
    var correctIdx = -1;
    $$('#cqBody .cq-opt').forEach(function (btn, k) {
      btn.disabled = true;
      var isOk = !!item.options[k].ok;
      if (isOk) { correctIdx = k; btn.classList.add('ok'); }
      if (k === i) btn.classList.add('picked');
      if (k === i && !isOk) btn.classList.add('bad');
      if (k === i && !isOk) {
        btn.insertAdjacentHTML('beforeend', '<span class="cq-mark cq-mark-bad"><b aria-hidden="true">✕</b>你的选择</span>');
      }
    });
    if (chosen.ok) quiz.right++;
    var correctOpt = item.options[correctIdx] || {};
    var fb = $('#cqFeedback');
    if (fb) {
      fb.hidden = false;
      fb.className = 'cq-feedback ' + (chosen.ok ? 'good' : 'bad');
      fb.innerHTML =
        '<div class="cq-fb-head"><span class="cq-fb-icon" aria-hidden="true">' + (chosen.ok ? '✓' : '✕') + '</span>' +
        '<span class="cq-fb-title">' + (chosen.ok ? '回答正确' : '回答错误') + '</span></div>' +
        '<div class="cq-answer-row cq-answer-right"><span class="cq-answer-label">正确答案</span><span class="cq-answer-value">' + (correctOpt.html || '') + '</span></div>' +
        (chosen.ok ? '' : '<div class="cq-answer-row cq-answer-wrong"><span class="cq-answer-label">你的选择</span><span class="cq-answer-value">' + (chosen.html || '') + '</span></div>');
    }
    var why = $('#cqWhy');
    if (why) {
      why.hidden = false;
      why.className = 'cq-why ' + (chosen.ok ? 'good' : 'bad');
    }
    $('#cqNext').disabled = false;
  }

  function nextQuestion() {
    if (!quiz.answered) return;
    if (quiz.idx < quiz.qs.length - 1) {
      quiz.idx++;
      renderQuestion();
    } else {
      showResult();
    }
  }

  function showResult() {
    var n = quiz.qs.length, r = quiz.right;
    var best = saveBest(quiz.chapter, r);
    var meta = CHAPTERS[quiz.chapter];
    var stars = r === n ? 3 : r >= Math.ceil(n * 0.8) ? 2 : r >= Math.ceil(n * 0.6) ? 1 : 0;
    $('#cqBar').style.width = '100%';
    $('#cqCount').textContent = '完成';
    $('#cqNext').hidden = true;
    $('#cqBody').innerHTML = '<div class="cq-result">' +
      '<span class="eyebrow" style="justify-content:center">本章测试 · ' + escapeHtml(meta.no) + '</span>' +
      '<div class="cq-score">' + r + ' / ' + n + '</div>' +
      '<div class="cq-stars">' + starHTML(stars, 3) + '</div>' +
      '<p>' + (r === n ? '全对，本章要点已经掌握。' : '错的题可回本章正文复习，或去闯关练习继续巩固。') + '</p>' +
      '<p style="margin-top:6px;color:var(--muted)">本章最好成绩 ' + best + ' / ' + n + '</p>' +
      '<div class="cq-actions">' +
      '<button class="btn small" type="button" data-cq-again>再测一次</button>' +
      '<button class="btn ghost small" type="button" data-cq-close>关闭</button>' +
      '</div></div>';
    updateRail();
  }

  function initQuiz() {
    var modal = $('#chapterQuiz');
    if (!modal) return;
    $('#cqNext').addEventListener('click', nextQuestion);
    $('#cqClose').addEventListener('click', closeQuiz);
    modal.addEventListener('click', function (e) {
      if (e.target.closest('[data-cq-close]')) { closeQuiz(); return; }
      if (e.target.closest('[data-cq-again]')) { openQuiz(quiz.chapter); return; }
      var opt = e.target.closest('.cq-opt');
      if (opt) answerOption(Number(opt.dataset.i));
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !modal.hidden) closeQuiz();
    });
    document.addEventListener('click', function (e) {
      var start = e.target.closest('[data-cq-start]');
      if (start) openQuiz(start.dataset.cqStart);
    });
  }

  /* ================= 初始化 ================= */
  document.addEventListener('DOMContentLoaded', function () {
    buildChapters();
    initDict();
    initQuiz();

    var current = document.body.getAttribute('data-chapter') || '';
    var active = $('#bookPages > section.on');
    setChapter(current || (active ? active.id : 'cover'));

    window.addEventListener('storage', function (e) {
      if (e.key === SCORE_KEY) updateRail();
    });
  });
})();
