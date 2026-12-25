/* 生活中的盲文 · 盲文适配层
 * 只做「识别 + 串接 + 拆解 + 告警」：
 *   - 点位全部来自 assets/js/scheme.js 的现成表（声母/韵母/声调/标点/数字/字母）；
 *   - 不修改 scheme.js，不自动分词，不手写任何点位；
 *   - 输入使用 life-data.js 的预分词 words 结构；
 *   - 全部原生 JS，可直接在 file:// 下运行。
 */
(function (global) {
  'use strict';

  var S = global.Scheme;
  var MAP = global.PINYIN_MAP || null;

  var HAN_RE = /[\u3400-\u4dbf\u4e00-\u9fff]/;
  var DIGIT_RE = /[0-9]/;
  var LETTER_RE = /[A-Za-z]/;
  var GREEK_RE = /[\u0370-\u03ff\u1f00-\u1fff]/;
  var CIRCLED_RE = /[\u2460-\u2473\u24ea\u24f5-\u24fd\u2776-\u2793\u3251-\u325f\u32b1-\u32bf]/;

  /* 第 11.1 条简写候选字：本板块只告警、不启用简写 */
  var SHORT_11 = { '的': true, '么': true, '你': true, '他': true, '她': true, '它': true };
  var SPECIAL_94 = { '他': true, '它': true };

  /* 字符 → Scheme.PUNCT 的 name（第 8 章，24 项全部可用）
   * 注意：这里只存名称，不存任何点位；点位运行时从 Scheme.PUNCT 查 cells / tail。 */
  var PUNCT_MAP = {
    '。': '句号',
    '，': '逗号',
    '、': '顿号',
    '；': '分号',
    '？': '问号',
    '！': '叹号',
    '：': '冒号',
    '“': '双引号',
    '”': '双引号',
    '‘': '单引号',
    '’': '单引号',
    '（': '圆括号',
    '）': '圆括号',
    '［': '方括号',
    '］': '方括号',
    '——': '破折号',
    '……': '省略号',
    '—': '连接号',
    '·': '间隔号',
    '《': '双书名号',
    '》': '双书名号',
    '〈': '单书名号',
    '〉': '单书名号',
    '＊': '注释号',
    '．': '着重号',
    '\n': '换行连写号',
    '↵': '换行连写号',
    '⏎': '换行连写号',
    '␤': '换行连写号',
    '（行首）': '换行连写号'
  };

  /* 成对符号的开合标记；开用 cells，合用 tail（引号类无 tail 时按 mark 均分 cells） */
  var PUNCT_SIDE = {
    '“': 'open', '”': 'close',
    '‘': 'open', '’': 'close',
    '（': 'open', '）': 'close',
    '［': 'open', '］': 'close',
    '《': 'open', '》': 'close',
    '〈': 'open', '〉': 'close'
  };

  var PAIRED_NAMES = {
    '双引号': true, '单引号': true,
    '圆括号': true, '方括号': true,
    '双书名号': true, '单书名号': true
  };

  /* 多字符标点按最长匹配处理 */
  var MULTI_PUNCT = ['（行首）', '——', '……'];

  /* 数字附属符号：不进数字串，按标点分支处理；PDF 未列写法，最终会告警并跳过 */
  var NUM_PUNCT = { '.': true, ',': true, '%': true };

  var NOTE_MIXED_GAP = '数字/字母与汉字混排的空方，PDF 第 12 章未逐条明确，按通行书写处理';
  var NOTE_NUM_PUNCT = 'PDF 未列该数字附属符号的写法，暂按独立标点处理';
  var WARN_SHORT = '按全拼生成';
  var WARN_CIRCLED = '附录 B 的带圈数字需数字方降位，本板块未实现';
  var WARN_GREEK = '暂不支持希腊字母转写';
  var NOTE_LETTER_SIGN = '9.2 注：不产生混淆时字母号可省略，本板块默认加';
  var NOTE_SPECIAL_NUM = '人民币专用盲文面额标记不等同附录 B 通用数字写法，不生成通用数字符点位';

  function hasOwn(obj, key) {
    return !!obj && Object.prototype.hasOwnProperty.call(obj, key);
  }

  function clonePts(pts) {
    return (pts || []).slice();
  }

  function cloneCells(cells) {
    var out = [];
    for (var i = 0; i < (cells || []).length; i++) out.push(clonePts(cells[i]));
    return out;
  }

  function cloneCellItem(item) {
    var o = {};
    for (var k in item) {
      if (hasOwn(item, k)) o[k] = item[k];
    }
    o.pts = clonePts(item.pts);
    return o;
  }

  function ptsText(pts) {
    return (pts || []).join('');
  }

  function pushWarn(ctx, msg) {
    if (!msg) return;
    if (ctx.warns.indexOf(msg) === -1) ctx.warns.push(msg);
  }

  function addUnsupported(ctx, text) {
    if (text == null || text === '') return;
    var t = String(text);
    if (ctx.unsupported.indexOf(t) === -1) ctx.unsupported.push(t);
  }

  function isHanChar(ch) {
    return HAN_RE.test(ch);
  }

  function isCircledDigit(ch) {
    return CIRCLED_RE.test(ch);
  }

  function isGreekChar(ch) {
    return GREEK_RE.test(ch);
  }

  function makeCtx() {
    return {
      warns: [],
      unsupported: [],
      meta: {
        engine: 'assets/js/scheme.js',
        schemeVersion: 'GF 0019—2018',
        autoSegment: false,
        shorthand: false,
        numericNotation: 'standard',
        special: false,
        specialNote: ''
      }
    };
  }

  function normalizeWords(words) {
    if (Array.isArray(words)) return words;
    if (typeof words === 'string') return [{ text: words, chars: [] }];
    if (words && typeof words === 'object') return [words];
    return [];
  }

  /* 输入中是否含数字/拉丁字母（用于判断 special 场景是否涉及通用数字符点位） */
  function hasAlnumWords(words) {
    var list = normalizeWords(words);
    for (var i = 0; i < list.length; i++) {
      var w = list[i];
      var s = typeof w === 'string' ? w : (w ? (String(w.raw || '') + String(w.text || '')) : '');
      if (/[0-9A-Za-z]/.test(s)) return true;
    }
    return false;
  }

  /* 查找 Scheme.PUNCT 中的标点定义（只按 name 查，不写点位） */
  function findPunct(name) {
    if (!S || !Array.isArray(S.PUNCT)) return null;
    for (var i = 0; i < S.PUNCT.length; i++) {
      if (S.PUNCT[i].name === name) return S.PUNCT[i];
    }
    return null;
  }

  /* 从 Scheme.PUNCT 取单个标点字符的点位：
   *   - 普通标点：取 cells；
   *   - 成对且带 tail：开取 cells，合取 tail；
   *   - 引号类无 tail：Scheme.PUNCT 的 cells 记录整对，按 mark 字数均分；
   * 全部是引擎表的切片/克隆，不手写点位。 */
  function punctPts(name, text) {
    var p = findPunct(name);
    if (!p) return null;
    var side = PUNCT_SIDE[text] || '';
    var cells;
    if (PAIRED_NAMES[name]) {
      if (p.tail) {
        cells = side === 'close' ? p.tail : p.cells;
      } else {
        var markLen = String(p.mark || '').length;
        if (markLen > 1 && p.cells.length % markLen === 0) {
          var per = p.cells.length / markLen;
          cells = side === 'close' ? p.cells.slice(per, per * 2) : p.cells.slice(0, per);
        } else {
          cells = p.cells;
        }
      }
    } else {
      cells = p.cells;
    }
    return cloneCells(cells);
  }

  function makePunctItems(name, text, cells) {
    var items = [];
    for (var i = 0; i < cells.length; i++) {
      items.push({
        pts: clonePts(cells[i]),
        role: 'punct',
        sym: text,
        token: text,
        char: text,
        name: name,
        index: i + 1
      });
    }
    return items;
  }

  /* ================= 输入识别：按预分词 word 扫描，不自动分词 ================= */

  function takeCharEntry(ch, chars, state) {
    var i;
    if (state.idx < chars.length && chars[state.idx] && chars[state.idx].c === ch) {
      var e = chars[state.idx++];
      return { c: ch, p: e.p, toneKeep: !!e.toneKeep };
    }
    for (i = state.idx; i < chars.length; i++) {
      if (chars[i] && chars[i].c === ch) {
        var e2 = chars[i];
        state.idx = i + 1;
        return { c: ch, p: e2.p, toneKeep: !!e2.toneKeep };
      }
    }
    if (MAP && hasOwn(MAP, ch)) {
      return { c: ch, p: MAP[ch], toneKeep: false };
    }
    if (!MAP) {
      return { c: ch, p: '', toneKeep: false, noMap: true };
    }
    return null;
  }

  function tokenizeWord(word) {
    var tokens = [];
    if (word == null) return tokens;
    if (typeof word === 'string') word = { text: word, chars: [] };
    var chars = Array.isArray(word.chars) ? word.chars : [];
    var state = { idx: 0 };
    var text = word.text != null ? String(word.text) : '';
    if (!text) {
      var rawText = word.raw != null ? String(word.raw) : '';
      var charText = '';
      for (var ci = 0; ci < chars.length; ci++) charText += (chars[ci] && chars[ci].c ? chars[ci].c : '');
      text = rawText + charText;
    } else if (word.raw != null && word.notation && !chars.length) {
      /* 兼容直接传入 Q5 选项对象：选项 text 是说明文案，raw 才是待渲染数字串 */
      text = String(word.raw);
    }

    var i = 0;
    while (i < text.length) {
      var ch = text.charAt(i);

      /* 代理对（扩展 B 区等非 BMP 汉字）：合并成一个字符，避免拆成两个乱码 */
      if (ch >= '\uD800' && ch <= '\uDBFF' && i + 1 < text.length) {
        var low = text.charAt(i + 1);
        if (low >= '\uDC00' && low <= '\uDFFF') {
          var pair = ch + low;
          var cp = (ch.charCodeAt(0) - 0xD800) * 0x400 + (low.charCodeAt(0) - 0xDC00) + 0x10000;
          tokens.push({ kind: (cp >= 0x20000 && cp <= 0x2FA1F) ? 'han-missing' : 'unmapped', text: pair });
          i += 2;
          continue;
        }
      }

      /* 换行连写号：\r\n 视为一个；换行不是空白，不能跳过 */
      if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text.charAt(i + 1) === '\n') i++;
        tokens.push({ kind: 'punct', text: '\n', name: '换行连写号', note: '' });
        i++;
        continue;
      }
      if (/\s/.test(ch)) {
        i++;
        continue;
      }

      /* 连续阿拉伯数字 → 一个数字串 */
      if (DIGIT_RE.test(ch)) {
        var j = i + 1;
        while (j < text.length && DIGIT_RE.test(text.charAt(j))) j++;
        tokens.push({ kind: 'number', text: text.slice(i, j), notation: word.notation || '' });
        i = j;
        continue;
      }

      /* 连续拉丁字母 → 一个字母串 */
      if (LETTER_RE.test(ch)) {
        var k = i + 1;
        while (k < text.length && LETTER_RE.test(text.charAt(k))) k++;
        tokens.push({ kind: 'letter', text: text.slice(i, k) });
        i = k;
        continue;
      }

      /* 带圈数字：不支持 */
      if (isCircledDigit(ch)) {
        var m = i + 1;
        while (m < text.length && isCircledDigit(text.charAt(m))) m++;
        tokens.push({ kind: 'circled', text: text.slice(i, m) });
        i = m;
        continue;
      }

      /* 希腊字母：不支持 */
      if (isGreekChar(ch)) {
        var g = i + 1;
        while (g < text.length && isGreekChar(text.charAt(g))) g++;
        tokens.push({ kind: 'greek', text: text.slice(i, g) });
        i = g;
        continue;
      }

      /* 多字符标点优先：—— / …… / （行首） */
      var matched = '';
      for (var mi = 0; mi < MULTI_PUNCT.length; mi++) {
        var seq = MULTI_PUNCT[mi];
        if (text.substr(i, seq.length) === seq) {
          matched = seq;
          break;
        }
      }
      if (matched) {
        tokens.push({ kind: 'punct', text: matched, name: PUNCT_MAP[matched], note: '' });
        i += matched.length;
        continue;
      }

      /* 第 8 章标点映射 */
      if (hasOwn(PUNCT_MAP, ch)) {
        tokens.push({ kind: 'punct', text: ch, name: PUNCT_MAP[ch], note: '' });
        i++;
        continue;
      }

      /* 小数点 / 千分位逗号 / 百分号：按标点分支处理并注明 PDF 缺口 */
      if (hasOwn(NUM_PUNCT, ch)) {
        tokens.push({ kind: 'punct-unmapped', text: ch, note: NOTE_NUM_PUNCT });
        i++;
        continue;
      }

      /* 汉字：优先使用预分词 chars 中的拼音；否则查 pinyinMap */
      if (isHanChar(ch)) {
        var entry = takeCharEntry(ch, chars, state);
        if (entry) {
          tokens.push({
            kind: 'han',
            text: ch,
            char: ch,
            pinyin: entry.p,
            toneKeep: !!entry.toneKeep
          });
        } else {
          tokens.push({ kind: 'han-missing', text: ch });
        }
        i++;
        continue;
      }

      /* 其余未映射字符（~ ^ & @ 等）：不静默丢弃 */
      tokens.push({ kind: 'unmapped', text: ch });
      i++;
    }
    return tokens;
  }

  /* ================= 汉字：逐字调用 Scheme.syllableCells + 拆解说明 ================= */

  /* 根据方案第 10 章给省略的声调标注条款号 */
  function toneClause(initial, final, tone, pinyin) {
    if (tone === '0') return '第 7 章';
    if (!initial) {
      if (pinyin === 'o' || final === 'o' || final === 'e') return '10.2.6';
      if ((pinyin === 'yi' && tone === '1') || (pinyin === 'er' && tone === '2') ||
          (pinyin === 'wo' && tone === '3') || (pinyin === 'ye' && tone === '3') ||
          (pinyin === 'you' && tone === '3')) return '10.2.5';
      if (tone === '4') return '10.2.4';
      return '10.2';
    }
    if (initial === 'f' && tone === '1') return '10.2.1';
    var yang = ['p', 'm', 't', 'n', 'h', 'q', 'ch', 'r', 'c'];
    if (yang.indexOf(initial) !== -1 && tone === '2') return '10.2.2';
    var qu = ['b', 'd', 'l', 'g', 'k', 'j', 'x', 'zh', 'sh', 'z', 's'];
    if (qu.indexOf(initial) !== -1 && tone === '4') return '10.2.3';
    return '10.2';
  }

  /* 单字渲染：返回 { ok, cells, detail }；失败不抛异常，由调用方记入 unsupported/warns */
  function buildHanChar(entry, ctx) {
    var ch = entry.c;
    var p = String(entry.p == null ? '' : entry.p).trim();
    var toneKeep = !!entry.toneKeep;
    var token = p;
    var parsed = null;
    var split = { initial: '', final: '' };
    if (S && typeof S.parseSyllable === 'function') {
      parsed = S.parseSyllable(p);
      if (parsed) {
        token = parsed.pinyin;
        if (typeof S.splitSyllable === 'function') split = S.splitSyllable(parsed.pinyin);
      }
    }
    var tone = parsed ? parsed.tone : '';
    var toneName = (S && S.TONES && S.TONES[tone] && S.TONES[tone].name) ? S.TONES[tone].name : '';

    var result = null;
    var err = null;
    try {
      result = S.syllableCells(p, ch);
    } catch (e) {
      err = e && e.message ? e.message : '未知错误';
    }
    if (err || !result || !result.length) {
      var msg = err || '无法生成盲文';
      return {
        ok: false,
        error: '「' + ch + '」' + (p ? '（' + p + '）' : '') + '：' + msg,
        detail: ch + ' ' + token + ' → 生成失败：' + msg,
        cells: []
      };
    }

    result = result.slice();
    var hasTone = false;
    var hasSpecial = false;
    for (var i = 0; i < result.length; i++) {
      if (result[i].role === 'tone') hasTone = true;
      if (result[i].special) hasSpecial = true;
    }

    /* 10.2.8 语义例外：数据标了 toneKeep，但引擎按省写规则没有给声调方 → 从引擎声调表补回 */
    var restored = false;
    if (toneKeep && tone !== '0' && !hasTone) {
      var toneDef = S.TONES && S.TONES[tone];
      if (toneDef && toneDef.points && toneDef.points.length) {
        result.push({
          pts: clonePts(toneDef.points),
          role: 'tone',
          sym: toneDef.name || toneName || '声调',
          token: p,
          char: ch,
          tone: tone,
          restored: true
        });
        hasTone = true;
        restored = true;
      }
    }

    var parts = [];
    for (var j = 0; j < result.length; j++) {
      var c = result[j];
      var label = c.sym || c.role || '';
      var pt = ptsText(c.pts);
      if (c.role === 'initial') {
        parts.push('声母 ' + label + '(' + pt + ')');
      } else if (c.role === 'final') {
        parts.push('韵母 ' + label + '(' + pt + ')');
      } else if (c.role === 'tone') {
        parts.push((c.restored ? '补回' : '') + (label || '声调') + '(' + pt + ')');
      } else if (c.role === 'sign') {
        parts.push((label || '符号') + '(' + pt + ')');
      } else {
        parts.push(label + '(' + pt + ')');
      }
    }

    if (!hasTone && tone !== '0' && toneName && !hasSpecial) {
      parts.push(toneName + '省略（' + toneClause(split.initial, split.final, tone, parsed ? parsed.pinyin : '') + '）');
    } else if (tone === '0') {
      parts.push('轻声不设符号');
    }
    if (hasSpecial) parts.push('9.4 特殊拼写');
    if (restored) {
      parts.push('10.2.8 需区分音义/提供点位参照，不省写');
    } else if (toneKeep && hasTone) {
      parts.push('toneKeep 标记；按 10.2.8 语义例外核对，未省略声调');
    }

    /* 第 11.1 条简写候选字：只告警、按现有引擎全拼（他/它为 9.4 特殊拼写） */
    if (SHORT_11[ch]) {
      var shortNote = '属于 11.1 简写范围';
      if (SPECIAL_94[ch]) shortNote += '（当前按 9.4 特殊拼写生成，未启用简写）';
      else shortNote += '（当前按全拼生成，未启用简写）';
      parts.push(shortNote);
      pushWarn(ctx, WARN_SHORT);
    }

    var detail = ch + ' ' + p + ' → ' + parts.join(' + ');
    return { ok: true, cells: result, detail: detail };
  }

  /* ================= 数字（附录 B） ================= */

  function buildNumberGroup(token, notation) {
    var text = token.text;
    var mode = notation || token.notation || 'standard';
    if (mode === 'missing' || mode === 'no-sign' || mode === 'no-digit-sign' || mode === 'without-sign') mode = 'missing-sign';
    if (mode === 'each' || mode === 'every-sign' || mode === 'each-digit-sign' ||
        mode === 'digit-sign-each' || mode === 'every') mode = 'sign-each';
    var group = { text: text, type: 'number', cells: [], cellItems: [], chars: [], detail: [] };
    var signPts = clonePts(S.DIGIT_SIGN);
    var bits = [];

    function pushSign() {
      group.cells.push(clonePts(signPts));
      group.cellItems.push({
        pts: clonePts(signPts), role: 'sign', sym: '数字符', token: text, char: text
      });
    }

    if (mode === 'missing-sign') {
      bits.push('数字串「' + text + '」→ 缺数字符（错误写法）');
    } else if (mode === 'sign-each') {
      bits.push('数字串「' + text + '」→ 每位重复数字符（错误写法）');
    } else {
      pushSign();
      bits.push('数字串「' + text + '」→ 数字符(' + ptsText(signPts) + ')');
    }

    for (var i = 0; i < text.length; i++) {
      var d = text.charAt(i);
      var dPts = S.DIGITS && S.DIGITS[d];
      if (!dPts) continue;
      if (mode === 'sign-each') {
        pushSign();
        bits.push('数字符(' + ptsText(signPts) + ')');
      }
      group.cells.push(clonePts(dPts));
      group.cellItems.push({
        pts: clonePts(dPts), role: 'digit', sym: d, token: text, char: d
      });
      bits.push('数字 ' + d + '(' + ptsText(dPts) + ')');
    }
    group.detail.push(bits.join(' + '));
    return group;
  }

  /* ================= 字母（附录 C） ================= */

  function buildLetterGroup(token) {
    var text = token.text;
    var group = { text: text, type: 'letter', cells: [], cellItems: [], chars: [], detail: [] };
    var bits = ['字母串「' + text + '」→'];
    var curUpper = null;
    var mixedCase = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      var isUpper = ch >= 'A' && ch <= 'Z';
      if (curUpper !== null && isUpper !== curUpper) mixedCase = true;
      if (isUpper !== curUpper) {
        var signName = isUpper ? '拉丁字母大写号' : '拉丁字母小写号';
        var signDef = findPunct(signName);
        var signPts = signDef && signDef.cells && signDef.cells.length ? clonePts(signDef.cells[0]) : null;
        if (signPts) {
          group.cells.push(clonePts(signPts));
          group.cellItems.push({
            pts: clonePts(signPts), role: 'sign', sym: isUpper ? '大写号' : '小写号', token: text, char: ch
          });
          bits.push((isUpper ? '大写号' : '小写号') + '(' + ptsText(signPts) + ')');
        }
        curUpper = isUpper;
      }
      var pts = S.ENGLISH && S.ENGLISH[ch.toLowerCase()];
      if (!pts) continue;
      group.cells.push(clonePts(pts));
      group.cellItems.push({
        pts: clonePts(pts), role: 'letter', sym: ch, token: text, char: ch
      });
      bits.push(ch + '(' + ptsText(pts) + ')');
    }
    var detail = bits.join(' ');
    if (mixedCase) detail += '；大小写切换时补写对应字母号';
    detail += '；' + NOTE_LETTER_SIGN;
    group.detail.push(detail);
    return group;
  }

  /* ================= 标点：并入前一个 group，标点后空方 ================= */

  function appendPunct(groups, token, ctx) {
    var cells = punctPts(token.name, token.text);
    if (!cells) {
      noteUnsupported(groups, ctx, token.text, '未找到标点「' + token.name + '」的点位定义，已跳过', 'punct');
      return;
    }
    var items = makePunctItems(token.name, token.text, cells);
    var side = PUNCT_SIDE[token.text] || '';
    var sideLabel = side === 'open' ? '（开）' : side === 'close' ? '（合）' : '';
    var ptsList = [];
    for (var i = 0; i < cells.length; i++) ptsList.push(ptsText(cells[i]));
    var detail = '标点「' + token.text + '」→ ' + token.name + sideLabel +
      '：' + ptsList.join(' / ') + '（' + cells.length + ' 方）';

    var target = groups.length ? groups[groups.length - 1] : null;
    if (!target || (!target.cells.length && target.type !== 'punct')) {
      target = { text: '', type: 'punct', cells: [], cellItems: [], chars: [], detail: [] };
      groups.push(target);
    }
    target.text += token.text;
    target.cells = target.cells.concat(cloneCells(cells));
    target.cellItems = target.cellItems.concat(items);
    target.detail.push(detail);
  }

  function handlePunctUnmapped(groups, token, ctx) {
    var note = token.note || '未映射字符「' + token.text + '」，已跳过';
    pushWarn(ctx, token.note ? '未映射字符「' + token.text + '」：' + token.note : note);
    addUnsupported(ctx, token.text);
    var target = groups.length ? groups[groups.length - 1] : null;
    if (!target) {
      target = { text: '', type: 'punct', cells: [], cellItems: [], chars: [], detail: [] };
      groups.push(target);
    }
    target.text += token.text;
    target.detail.push(note);
  }

  function noteUnsupported(groups, ctx, text, msg, type) {
    addUnsupported(ctx, text);
    pushWarn(ctx, msg);
    var target = groups.length ? groups[groups.length - 1] : null;
    if (!target) {
      target = { text: text, type: type || 'punct', cells: [], cellItems: [], chars: [], detail: [] };
      groups.push(target);
    }
    target.detail.push(text + '：' + msg);
  }

  /* 数字/字母与汉字混排时，在相关 group 的 detail 里注明空方依据缺口 */
  function addMixedGapNotes(groups) {
    var contentTypes = { han: true, number: true, letter: true };
    var hasHan = false, hasNum = false, hasLetter = false;
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      if (!g.cells || !g.cells.length) continue;
      if (g.type === 'han') hasHan = true;
      else if (g.type === 'number') hasNum = true;
      else if (g.type === 'letter') hasLetter = true;
    }
    var mixed = (hasHan && (hasNum || hasLetter)) || (hasNum && hasLetter);
    if (!mixed) return;
    for (var j = 0; j < groups.length; j++) {
      var grp = groups[j];
      if (!contentTypes[grp.type] || !grp.cells || !grp.cells.length) continue;
      if (grp.detail.indexOf(NOTE_MIXED_GAP) === -1) grp.detail.push(NOTE_MIXED_GAP);
    }
  }

  /* ================= 主入口：render ================= */

  function render(words, opts) {
    opts = opts || {};
    var ctx = makeCtx();
    var specialText = typeof opts.special === 'string' ? opts.special : '';
    var numericNotation = opts.numericNotation || (opts.special === true ? 'special' : 'standard');
    var specialNumeric = numericNotation === 'special' || opts.special === true ||
      /人民币|专用简化|面额标记/.test(specialText) ||
      (!!specialText && hasAlnumWords(words));

    ctx.meta.special = !!(specialText || opts.special || numericNotation === 'special');
    ctx.meta.specialNote = specialText;
    ctx.meta.numericNotation = specialNumeric ? 'special' : numericNotation;

    if (specialText) pushWarn(ctx, specialText);

    /* 人民币等专用简化场景：不生成通用数字符点位，只返回提示文案 */
    if (specialNumeric) {
      ctx.meta.notice = NOTE_SPECIAL_NUM;
      pushWarn(ctx, NOTE_SPECIAL_NUM);
      return { groups: [], cells: [], gaps: [], warns: ctx.warns, unsupported: ctx.unsupported, meta: ctx.meta };
    }

    if (!S || typeof S.syllableCells !== 'function') {
      pushWarn(ctx, 'scheme.js 未加载，无法生成盲文');
      return { groups: [], cells: [], gaps: [], warns: ctx.warns, unsupported: ctx.unsupported, meta: ctx.meta };
    }

    var list = normalizeWords(words);
    var groups = [];

    for (var wi = 0; wi < list.length; wi++) {
      var tokens = tokenizeWord(list[wi]);
      var canAppendHan = false;
      for (var ti = 0; ti < tokens.length; ti++) {
        var tok = tokens[ti];

        if (tok.kind === 'han') {
          if (MAP && !hasOwn(MAP, tok.char)) {
            noteUnsupported(groups, ctx, tok.char, '字表未收录「' + tok.char + '」，已跳过', 'han');
            canAppendHan = false;
            continue;
          }
          var p = tok.pinyin || (MAP && MAP[tok.char]) || '';
          if (!p) {
            noteUnsupported(groups, ctx, tok.char, '字表未收录「' + tok.char + '」，已跳过', 'han');
            canAppendHan = false;
            continue;
          }
          var built = buildHanChar({ c: tok.char, p: p, toneKeep: tok.toneKeep }, ctx);
          if (!built.ok) {
            noteUnsupported(groups, ctx, tok.char, built.error, 'han');
            canAppendHan = false;
            continue;
          }
          var g = (canAppendHan && groups.length && groups[groups.length - 1].type === 'han')
            ? groups[groups.length - 1] : null;
          if (!g) {
            g = { text: '', type: 'han', cells: [], cellItems: [], chars: [], detail: [] };
            groups.push(g);
          }
          g.text += tok.char;
          g.chars.push({ c: tok.char, p: p, toneKeep: !!tok.toneKeep });
          for (var ci = 0; ci < built.cells.length; ci++) {
            g.cells.push(clonePts(built.cells[ci].pts));
            g.cellItems.push(cloneCellItem(built.cells[ci]));
          }
          g.detail.push(built.detail);
          canAppendHan = true;
          continue;
        }

        if (tok.kind === 'number') {
          groups.push(buildNumberGroup(tok, opts.notation));
          canAppendHan = false;
          continue;
        }
        if (tok.kind === 'letter') {
          groups.push(buildLetterGroup(tok));
          canAppendHan = false;
          continue;
        }
        if (tok.kind === 'punct') {
          appendPunct(groups, tok, ctx);
          canAppendHan = false;
          continue;
        }
        if (tok.kind === 'punct-unmapped') {
          handlePunctUnmapped(groups, tok, ctx);
          canAppendHan = false;
          continue;
        }
        if (tok.kind === 'circled') {
          noteUnsupported(groups, ctx, tok.text, WARN_CIRCLED, 'number');
          canAppendHan = false;
          continue;
        }
        if (tok.kind === 'greek') {
          noteUnsupported(groups, ctx, tok.text, WARN_GREEK, 'letter');
          canAppendHan = false;
          continue;
        }
        if (tok.kind === 'han-missing') {
          noteUnsupported(groups, ctx, tok.text, '字表未收录「' + tok.text + '」，已跳过', 'han');
          canAppendHan = false;
          continue;
        }
        noteUnsupported(groups, ctx, tok.text, '未映射字符「' + tok.text + '」，已跳过', 'punct');
        canAppendHan = false;
      }
    }

    addMixedGapNotes(groups);

    /* 扁平化 cells / gaps：第一方 false；组内 false；组间第一方 true */
    var cells = [];
    var gaps = [];
    var cellIndex = 0;
    for (var gi = 0; gi < groups.length; gi++) {
      var grp = groups[gi];
      grp.cells = grp.cells || [];
      grp.cellItems = grp.cellItems || [];
      grp.chars = grp.chars || [];
      grp.detail = grp.detail || [];
      if (!grp.cells.length) continue;
      for (var ci2 = 0; ci2 < grp.cells.length; ci2++) {
        cells.push(clonePts(grp.cells[ci2]));
        gaps.push(cellIndex === 0 ? false : (ci2 === 0));
        cellIndex++;
      }
    }

    return {
      groups: groups,
      cells: cells,
      gaps: gaps,
      warns: ctx.warns,
      unsupported: ctx.unsupported,
      meta: ctx.meta
    };
  }

  /* ================= 辅助 API ================= */

  function toUnicode(cells) {
    if (!Array.isArray(cells)) return '';
    var out = '';
    for (var i = 0; i < cells.length; i++) {
      var cell = cells[i];
      if (cell && !Array.isArray(cell) && Array.isArray(cell.pts)) cell = cell.pts;
      if (!cell || !cell.length) {
        out += '\u2800';
        continue;
      }
      if (!S || typeof S.pointsToUnicode !== 'function') {
        out += '\u2800';
        continue;
      }
      out += S.pointsToUnicode(cell);
    }
    return out;
  }

  function toneMarks(words) {
    if (!S || typeof S.wordToneMarks !== 'function') return '';
    var list = normalizeWords(words);
    var tokens = [];
    for (var i = 0; i < list.length; i++) {
      var w = list[i];
      if (typeof w === 'string') {
        if (w.trim()) tokens.push(w.trim());
        continue;
      }
      if (!w) continue;
      var chars = Array.isArray(w.chars) ? w.chars : [];
      for (var j = 0; j < chars.length; j++) {
        var c = chars[j];
        if (!c) continue;
        var p = c.p || (MAP && MAP[c.c]) || '';
        if (p) tokens.push(p);
      }
    }
    return S.wordToneMarks(tokens.join(' '));
  }

  /* ================= 自检：46 / 7105 / 100 / 1F ================= */

  function expectDigits(text) {
    var arr = [clonePts(S.DIGIT_SIGN)];
    for (var i = 0; i < text.length; i++) {
      var d = text.charAt(i);
      if (S.DIGITS && S.DIGITS[d]) arr.push(clonePts(S.DIGITS[d]));
    }
    return arr;
  }

  function assertions() {
    if (!S || typeof S.syllableCells !== 'function') {
      return [{
        id: 'scheme', name: 'Scheme 引擎', ok: false, pass: false,
        expected: [], actual: [], expectedUnicode: '', actualUnicode: '',
        message: 'Scheme 未加载'
      }];
    }
    var upperDef = findPunct('拉丁字母大写号');
    var upperPts = upperDef && upperDef.cells && upperDef.cells.length ? clonePts(upperDef.cells[0]) : [];
    var exp1F = [clonePts(S.DIGIT_SIGN), clonePts(S.DIGITS['1']), upperPts, clonePts(S.ENGLISH['f'])];

    function run(id, words, expected) {
      var r = render(words);
      var actual = [];
      for (var i = 0; i < r.cells.length; i++) actual.push(clonePts(r.cells[i]));
      var pass = JSON.stringify(actual) === JSON.stringify(expected);
      return {
        id: id,
        name: id,
        ok: pass,
        pass: pass,
        expected: expected.map(clonePts),
        actual: actual,
        expectedUnicode: toUnicode(expected),
        actualUnicode: toUnicode(actual),
        gaps: r.gaps.slice(),
        warns: r.warns.slice(),
        unsupported: r.unsupported.slice()
      };
    }

    return [
      run('46', [{ text: '46', chars: [], raw: '46' }], expectDigits('46')),
      run('7105', [{ text: '7105', chars: [], raw: '7105' }], expectDigits('7105')),
      run('100', [{ text: '100', chars: [], raw: '100' }], expectDigits('100')),
      run('1F', [{ text: '1F', chars: [], raw: '1F' }], exp1F)
    ];
  }

  var LifeBraille = {
    render: render,
    toUnicode: toUnicode,
    toneMarks: toneMarks,
    assertions: assertions
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = LifeBraille;
  global.LifeBraille = LifeBraille;
})(typeof window !== 'undefined' ? window : this);
