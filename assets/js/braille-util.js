/* 全局盲文转换工具 BrailleUtil
 * 统一处理三类输入：汉字 / 带调拼音（mang2）/ 不带调拼音（mang）
 * 依赖：scheme.js（所有盲文点位完全由 Scheme 引擎生成）
 *       pinyinMap.js（PINYIN_MAP / PINYIN_POLYPHONES）
 *       pinyinToChars.js（PINYIN_TO_CHARS / PINYIN_CHAR_READINGS）
 */
(function (global) {
  'use strict';

  var S = global.Scheme;
  var MAP = global.PINYIN_MAP || {};
  var REV = global.PINYIN_TO_CHARS || {};
  var READINGS = global.PINYIN_CHAR_READINGS || {};

  var HAN_RE = /[\u4e00-\u9fa5]/;
  var MARK_MAP = {
    'ā': ['a', 1], 'á': ['a', 2], 'ǎ': ['a', 3], 'à': ['a', 4],
    'ō': ['o', 1], 'ó': ['o', 2], 'ǒ': ['o', 3], 'ò': ['o', 4],
    'ē': ['e', 1], 'é': ['e', 2], 'ě': ['e', 3], 'è': ['e', 4],
    'ī': ['i', 1], 'í': ['i', 2], 'ǐ': ['i', 3], 'ì': ['i', 4],
    'ū': ['u', 1], 'ú': ['u', 2], 'ǔ': ['u', 3], 'ù': ['u', 4],
    'ǖ': ['ü', 1], 'ǘ': ['ü', 2], 'ǚ': ['ü', 3], 'ǜ': ['ü', 4]
  };

  function isHanziChar(ch) {
    return typeof ch === 'string' && ch.length === 1 && HAN_RE.test(ch);
  }

  function isHanzi(text) {
    return HAN_RE.test(String(text == null ? '' : text));
  }

  /* 不带调拼音规范化：去空格转小写，v 视为 ü */
  function normalizePlain(raw) {
    var s = String(raw == null ? '' : raw).trim().toLowerCase().replace(/·/g, '');
    if (!s) return '';
    s = s.replace(/v/g, 'ü');
    return /^[a-zü]+$/.test(s) ? s : '';
  }

  /* 带调拼音规范化：支持数字声调（mang2）与声调符号（máng），输出数字声调 */
  function normalizePinyin(raw) {
    var s = String(raw == null ? '' : raw).trim().toLowerCase().replace(/·/g, '');
    if (!s) return '';
    if (/^[a-zvü]+[0-5]$/.test(s)) return s.replace(/v/g, 'ü');
    var tone = 0, out = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (MARK_MAP[ch]) { tone = MARK_MAP[ch][1]; out += MARK_MAP[ch][0]; }
      else out += ch;
    }
    if (!tone) return '';
    if (!/^[a-zvü]+$/.test(out)) return '';
    return out.replace(/v/g, 'ü') + tone;
  }

  function isPlainPinyin(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s || /\s/.test(s)) return false;
    return !!normalizePlain(s);
  }

  function isTonedPinyin(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s || /\s/.test(s)) return false;
    return !!normalizePinyin(s);
  }

  /* 反向索引兜底：若未加载 pinyinToChars.js，用 pinyinMap 主读音临时构建 */
  var fallbackRev = null;
  function revTable() {
    if (REV && typeof REV === 'object' && Object.keys(REV).length) return REV;
    if (!fallbackRev) {
      fallbackRev = {};
      for (var ch in MAP) {
        if (!Object.prototype.hasOwnProperty.call(MAP, ch)) continue;
        var base = MAP[ch].replace(/[1-5]$/, '');
        if (!fallbackRev[base]) fallbackRev[base] = [];
        fallbackRev[base].push(ch);
      }
    }
    return fallbackRev;
  }

  function getReadings(char) {
    var list = READINGS[char];
    if (list && list.length) return list.slice();
    var primary = MAP[char];
    return primary ? [primary] : [];
  }

  /* 在某个不带调拼音分组中，确定该字的读音（优先主读音，其次对应异读） */
  function readingForBase(char, plain) {
    var primary = MAP[char];
    if (primary && primary.replace(/[1-5]$/, '') === plain) return primary;
    var list = getReadings(char);
    for (var i = 0; i < list.length; i++) {
      if (list[i].replace(/[1-5]$/, '') === plain) return list[i];
    }
    return primary || '';
  }

  function decorateCells(cellItems, token) {
    return cellItems.map(function (c) {
      var o = {};
      for (var k in c) {
        if (Object.prototype.hasOwnProperty.call(c, k)) o[k] = c[k];
      }
      o.pts = (c.pts || []).slice();
      if (o.py == null) o.py = token;
      if (o.char == null) o.char = '';
      return o;
    });
  }

  function cellsOf(cellItems) {
    return cellItems.map(function (c) { return c.pts.slice(); });
  }

  function schemeReady() {
    return !!(S && typeof S.syllableCells === 'function');
  }

  /* ================= 1. 汉字 → 带调拼音 → 盲文 ================= */
  function fromChar(char) {
    var ch = String(char == null ? '' : char).trim();
    if (!isHanziChar(ch)) {
      return { ok: false, type: 'hanzi', input: ch, error: '请输入单个汉字。' };
    }
    var pinyin = MAP[ch];
    if (!pinyin) {
      return { ok: false, type: 'hanzi', input: ch, char: ch, error: '字表未收录「' + ch + '」。' };
    }
    if (!schemeReady()) {
      return { ok: false, type: 'hanzi', input: ch, char: ch, pinyin: pinyin, error: 'scheme.js 未加载，无法生成盲文。' };
    }
    var cellItems;
    try {
      cellItems = decorateCells(S.syllableCells(pinyin, ch), pinyin);
    } catch (e) {
      return {
        ok: false, type: 'hanzi', input: ch, char: ch, pinyin: pinyin,
        error: '无法生成盲文：' + (e && e.message ? e.message : '未知错误')
      };
    }
    return {
      ok: true, type: 'hanzi', input: ch, char: ch, pinyin: pinyin,
      cells: cellsOf(cellItems), cellItems: cellItems
    };
  }

  /* ================= 2. 带调拼音 → 盲文 ================= */
  function fromTonedPinyin(token, char) {
    var raw = String(token == null ? '' : token).trim();
    var tok = normalizePinyin(raw);
    if (!tok) {
      return {
        ok: false, type: 'toned', input: raw,
        error: '无法识别的拼音「' + raw + '」。请使用数字声调，如 mang2。'
      };
    }
    if (!schemeReady()) {
      return { ok: false, type: 'toned', input: raw, pinyin: tok, error: 'scheme.js 未加载，无法生成盲文。' };
    }
    var cellItems;
    try {
      cellItems = decorateCells(S.syllableCells(tok, char || undefined), tok);
    } catch (e) {
      return {
        ok: false, type: 'toned', input: raw, pinyin: tok,
        error: '无法生成盲文：' + (e && e.message ? e.message : '未知错误')
      };
    }
    return {
      ok: true, type: 'toned', input: raw, pinyin: tok, char: char || '',
      cells: cellsOf(cellItems), cellItems: cellItems
    };
  }

  /* ================= 3. 不带调拼音 → 同音字列表（含拼音与盲文） ================= */
  function fromPlainPinyin(raw) {
    var input = String(raw == null ? '' : raw).trim();
    var plain = normalizePlain(input);
    if (!plain) {
      if (/^[a-zvü]+(\s+[a-zvü]+)+$/i.test(input)) {
        return {
          ok: false, type: 'plain', input: input,
          error: '不带调拼音请输入单个音节（如 mang）；多个音节请改用带调拼音或汉字。'
        };
      }
      return {
        ok: false, type: 'plain', input: input,
        error: '无法识别的拼音「' + input + '」。请输入不带声调的拼音，如 mang。'
      };
    }
    var table = revTable();
    var chars = table[plain] || [];
    if (!chars.length) {
      return {
        ok: false, type: 'plain', input: input, plain: plain,
        error: '未找到拼音「' + plain + '」对应的常用字。'
      };
    }
    var items = [], list = [];
    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      var py = readingForBase(ch, plain);
      if (!py) continue;
      var r = fromTonedPinyin(py, ch);
      items.push({
        ok: r.ok, char: ch, pinyin: py,
        cells: r.cells || [], cellItems: r.cellItems || [],
        error: r.ok ? null : r.error
      });
      list.push(ch);
    }
    return {
      ok: true, type: 'plain', input: input, plain: plain,
      count: items.length, chars: list, items: items,
      cells: [], cellItems: []
    };
  }

  /* ================= 4. 数字 → 盲文（附录 B，由 scheme.js 引擎生成） ================= */
  function appendixReady(fnName) {
    return !!(S && typeof S[fnName] === 'function');
  }

  function fromDigits(text) {
    var s = String(text == null ? '' : text).trim();
    if (!/^[0-9]+$/.test(s)) {
      return { ok: false, type: 'digits', input: s, error: '请输入阿拉伯数字，如 123。' };
    }
    if (!appendixReady('digitsCells')) {
      return { ok: false, type: 'digits', input: s, error: 'scheme.js 未加载数字规则，无法生成盲文。' };
    }
    var cellItems;
    try {
      cellItems = decorateCells(S.digitsCells(s), '');
    } catch (e) {
      return {
        ok: false, type: 'digits', input: s,
        error: '无法生成数字盲文：' + (e && e.message ? e.message : '未知错误')
      };
    }
    return {
      ok: true, type: 'digits', input: s,
      cells: cellsOf(cellItems), cellItems: cellItems
    };
  }

  /* ================= 5. 英文字母 → 盲文（附录 C，由 scheme.js 引擎生成） ================= */
  function fromLetters(text) {
    var s = String(text == null ? '' : text).trim();
    if (!/^[A-Za-z]+$/.test(s)) {
      return { ok: false, type: 'letters', input: s, error: '请输入英文字母，如 abc 或 ABC。' };
    }
    if (!appendixReady('lettersCells')) {
      return { ok: false, type: 'letters', input: s, error: 'scheme.js 未加载字母规则，无法生成盲文。' };
    }
    var cellItems;
    try {
      cellItems = decorateCells(S.lettersCells(s), '');
    } catch (e) {
      return {
        ok: false, type: 'letters', input: s,
        error: '无法生成字母盲文：' + (e && e.message ? e.message : '未知错误')
      };
    }
    return {
      ok: true, type: 'letters', input: s,
      cells: cellsOf(cellItems), cellItems: cellItems
    };
  }

  /* ================= 6. 混合文本：汉字 / 数字 / 英文字母 / 标点 ================= */
  function parseMixedText(q) {
    var cells = [], cellItems = [], items = [], notes = [];
    var missed = [], ignored = [];
    var hasHan = false, hasDigit = false, hasLetter = false, hasPunct = false;
    var i = 0;

    function append(res) {
      items.push(res);
      cells = cells.concat(res.cells);
      cellItems = cellItems.concat(res.cellItems);
    }

    while (i < q.length) {
      var ch = q.charAt(i);
      if (/\s/.test(ch)) { i++; continue; }
      if (isHanziChar(ch)) {
        hasHan = true;
        var hr = fromChar(ch);
        if (!hr.ok) missed.push(ch); else append(hr);
        i++;
        continue;
      }
      if (/[0-9]/.test(ch)) {
        hasDigit = true;
        var dj = i;
        while (dj < q.length && /[0-9]/.test(q.charAt(dj))) dj++;
        var dtext = q.slice(i, dj);
        var dr = fromDigits(dtext);
        if (!dr.ok) missed.push(dtext); else append(dr);
        i = dj;
        continue;
      }
      if (/[A-Za-z]/.test(ch)) {
        hasLetter = true;
        var lj = i;
        while (lj < q.length && /[A-Za-z]/.test(q.charAt(lj))) lj++;
        var ltext = q.slice(i, lj);
        var lr = fromLetters(ltext);
        if (!lr.ok) missed.push(ltext); else append(lr);
        i = lj;
        continue;
      }
      if (S && S.PUNCT_CHARS && S.PUNCT_CHARS[ch]) {
        hasPunct = true;
        var pcs = S.punctCells(ch);
        var pcells = [], pcellItems = [];
        for (var p = 0; p < pcs.length; p++) {
          pcells.push(pcs[p].slice());
          pcellItems.push({ pts: pcs[p].slice(), role: 'punct', sym: ch, char: ch, py: '', token: ch });
        }
        append({ ok: true, type: 'punct', input: ch, cells: pcells, cellItems: pcellItems });
        i++;
        continue;
      }
      ignored.push(ch);
      i++;
    }

    if (missed.length) notes.push('未收录或无法生成，已跳过：' + missed.join('、'));
    if (ignored.length) notes.push('已忽略不支持的字符：' + ignored.join('、'));

    var type = 'mixed';
    if (hasHan && !hasDigit && !hasLetter && !hasPunct) type = 'hanzi';
    else if (!hasHan && !hasLetter && !hasPunct && hasDigit) type = 'digits';
    else if (!hasHan && !hasDigit && !hasPunct && hasLetter) type = 'letters';

    if (!cells.length) {
      return {
        ok: false, type: type, input: q, cells: [], cellItems: [], items: items,
        notes: notes, error: notes.length ? notes.join('；') : '没有可生成的盲文内容。'
      };
    }
    return {
      ok: true, type: type, input: q, cells: cells, cellItems: cellItems,
      items: items, notes: notes, error: null
    };
  }

  /* ================= 统一入口：自动识别汉字 / 数字 / 字母 / 拼音 ================= */
  function convert(raw) {
    var q = String(raw == null ? '' : raw).trim();
    if (!q) {
      return { ok: false, type: 'empty', input: '', error: '请输入汉字、数字、英文字母或拼音。' };
    }

    if (isHanziChar(q)) return fromChar(q);
    if (isHanzi(q)) return parseMixedText(q);
    /* 单个英文字母（含小写 a/e/o）优先按字母处理，避免与不带调拼音混淆 */
    if (/^[A-Za-z]$/.test(q)) return parseMixedText(q);

    var tokens = q.split(/\s+/).filter(Boolean);
    var hasDigit = /[0-9]/.test(q);
    var hasUpper = /[A-Z]/.test(q);

    /* 带调拼音（单个音节或空格分隔的多个音节）；不把含大写字母/数字串的混合文本误判为拼音 */
    if (!hasUpper && tokens.length > 0) {
      var allToned = tokens.every(function (t) { return !!normalizePinyin(t); });
      if (allToned) {
        var tCells = [], tCellItems = [], tItems = [], valid = true;
        for (var j = 0; j < tokens.length; j++) {
          var tr = fromTonedPinyin(tokens[j], undefined);
          if (!tr.ok) { valid = false; break; }
          tItems.push(tr);
          tCells = tCells.concat(tr.cells);
          tCellItems = tCellItems.concat(tr.cellItems);
        }
        if (valid) {
          return {
            ok: true, type: 'toned', input: q,
            pinyin: tokens.length === 1 ? tItems[0].pinyin : '',
            cells: tCells, cellItems: tCellItems, items: tItems,
            notes: [], error: null
          };
        }
      }
    }

    /* 不带调拼音：单个音节且反向索引存在 → 同音字列表；否则按英文字母处理 */
    if (!hasDigit && !hasUpper && tokens.length === 1 && isPlainPinyin(q)) {
      var pr = fromPlainPinyin(q);
      if (pr.ok) return pr;
    }

    /* 多个不带调拼音音节：保留原有明确提示；纯英文单词则走字母分支 */
    if (!hasDigit && !hasUpper && tokens.length > 1 &&
        tokens.every(function (t) { return !!normalizePlain(t); })) {
      var table = revTable();
      var anyKnown = tokens.some(function (t) {
        var plain = normalizePlain(t);
        return plain && (table[plain] || []).length > 0;
      });
      if (anyKnown) {
        return {
          ok: false, type: 'plain', input: q,
          error: '不带调拼音请输入单个音节（如 mang）；多个音节请改用带调拼音或汉字。'
        };
      }
    }

    /* 数字、英文字母、标点及混合文本统一走附录规则 */
    if (hasDigit || /[A-Za-z]/.test(q) || (S && S.PUNCT_CHARS && S.PUNCT_CHARS[q.charAt(0)])) {
      return parseMixedText(q);
    }

    return {
      ok: false, type: 'unknown', input: q,
      error: '无法识别「' + q + '」。请输入汉字、数字、英文字母或拼音。'
    };
  }

  /* 全局文本 → 点位数组：完整支持汉字、数字、英文字母、标点混合输入 */
  function textToCells(text) {
    var res = convert(text);
    if (!res.ok) throw new Error(res.error || '无法生成盲文。');
    return res.cells.map(function (c) { return c.slice(); });
  }

  function textToCellItems(text) {
    var res = convert(text);
    if (!res.ok) throw new Error(res.error || '无法生成盲文。');
    return res.cellItems.map(function (c) {
      var o = {};
      for (var k in c) if (Object.prototype.hasOwnProperty.call(c, k)) o[k] = c[k];
      o.pts = (c.pts || []).slice();
      return o;
    });
  }

  var BrailleUtil = {
    convert: convert,
    textToCells: textToCells,
    textToCellItems: textToCellItems,
    fromChar: fromChar,
    fromDigits: fromDigits,
    fromLetters: fromLetters,
    fromTonedPinyin: fromTonedPinyin,
    fromPlainPinyin: fromPlainPinyin,
    lookupPlain: fromPlainPinyin,
    getReadings: getReadings,
    normalizePinyin: normalizePinyin,
    normalizePlain: normalizePlain,
    isHanzi: isHanzi,
    isHanziChar: isHanziChar,
    isPlainPinyin: isPlainPinyin,
    isTonedPinyin: isTonedPinyin
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BrailleUtil;
  else global.BrailleUtil = BrailleUtil;
})(typeof window !== 'undefined' ? window : this);
