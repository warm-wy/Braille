/* 国家通用盲文（GF 0019—2018）规则数据与转换引擎
 * 依据：《语言文字规范 国家通用盲文方案》中华人民共和国教育部等发布，2018-07-01 实施
 * 表中点位均照录方案第 5、6、7、8 节及附录 A、B、C
 */
(function (global) {
  'use strict';

  /* ---------- 声母符号（第 5 节） ---------- */
  var INITIALS = {
    'b': [1, 2], 'p': [1, 2, 3, 4], 'm': [1, 3, 4], 'f': [1, 2, 4],
    'd': [1, 4, 5], 't': [2, 3, 4, 5], 'n': [1, 3, 4, 5], 'l': [1, 2, 3],
    'g': [1, 2, 4, 5], 'k': [1, 3], 'h': [1, 2, 5],
    'j': [1, 2, 4, 5], 'q': [1, 3], 'x': [1, 2, 5],
    'zh': [3, 4], 'ch': [1, 2, 3, 4, 5], 'sh': [1, 5, 6],
    'r': [2, 4, 5], 'z': [1, 3, 5, 6], 'c': [1, 4], 's': [2, 3, 4]
  };

  /* ---------- 韵母符号（第 6 节） ---------- */
  var FINALS = {
    'a': [3, 5], 'o': [2, 6], 'e': [2, 6], 'i': [2, 4], 'u': [1, 3, 6],
    'ü': [3, 4, 6], 'er': [1, 2, 3, 5],
    'ai': [2, 4, 6], 'ao': [2, 3, 5], 'ei': [2, 3, 4, 6], 'ou': [1, 2, 3, 5, 6],
    'ia': [1, 2, 4, 6], 'iao': [3, 4, 5], 'ie': [1, 5], 'iou': [1, 2, 5, 6],
    'ua': [1, 2, 3, 4, 5, 6], 'uai': [1, 3, 4, 5, 6], 'uei': [2, 4, 5, 6],
    'uo': [1, 3, 5], 'üe': [2, 3, 4, 5, 6],
    'an': [1, 2, 3, 6], 'ang': [2, 3, 6], 'en': [3, 5, 6], 'eng': [3, 4, 5, 6],
    'ian': [1, 4, 6], 'iang': [1, 3, 4, 6], 'in': [1, 2, 6], 'ing': [1, 6],
    'uan': [1, 2, 4, 5, 6], 'uang': [2, 3, 5, 6], 'uen': [2, 5],
    'ong': [2, 5, 6], 'ueng': [2, 5, 6], 'üan': [1, 2, 3, 4, 6],
    'ün': [4, 5, 6], 'iong': [1, 4, 5, 6]
  };

  /* ---------- 声调符号（第 7 节）；轻声不设符号 ---------- */
  var TONES = {
    '1': { name: '阴平', points: [1] },
    '2': { name: '阳平', points: [2] },
    '3': { name: '上声', points: [3] },
    '4': { name: '去声', points: [2, 3] },
    '0': { name: '轻声', points: [] }
  };

  /* ---------- 标点符号（第 8 节） ---------- */
  var PUNCT = [
    { name: '句号', mark: '。', cells: [[5], [2, 3]] },
    { name: '逗号', mark: '，', cells: [[5]] },
    { name: '顿号', mark: '、', cells: [[4]] },
    { name: '分号', mark: '；', cells: [[5, 6]] },
    { name: '问号', mark: '？', cells: [[5], [3]] },
    { name: '叹号', mark: '！', cells: [[5, 6], [2]] },
    { name: '冒号', mark: '：', cells: [[3, 6]] },
    { name: '双引号', mark: '“”', cells: [[4, 5], [4, 5]] },
    { name: '单引号', mark: '‘’', cells: [[4, 5], [4, 5], [4, 5], [4, 5]] },
    { name: '圆括号', mark: '（）', cells: [[5, 6], [3]], tail: [[6], [2, 3]] },
    { name: '方括号', mark: '［］', cells: [[5, 6], [2, 3]], tail: [[5, 6], [2, 3]] },
    { name: '破折号', mark: '——', cells: [[6], [3, 6]] },
    { name: '省略号', mark: '……', cells: [[5], [5], [5]] },
    { name: '连接号', mark: '—', cells: [[3, 6]] },
    { name: '着重号', mark: '．', cells: [[5]] },
    { name: '双书名号', mark: '《》', cells: [[5], [3, 6]], tail: [[3, 6], [2]] },
    { name: '单书名号', mark: '〈〉', cells: [[5], [3]], tail: [[6], [2]] },
    { name: '间隔号', mark: '·', cells: [[6], [3]] },
    { name: '注释号', mark: '＊', cells: [[2, 3, 5, 6], [3, 5]] },
    { name: '换行连写号', mark: '（行首）', cells: [[3, 6]] },
    { name: '拉丁字母大写号', mark: 'A', cells: [[6]] },
    { name: '拉丁字母小写号', mark: 'a', cells: [[5, 6]] },
    { name: '希腊字母大写号', mark: 'Α', cells: [[4, 5, 6]] },
    { name: '希腊字母小写号', mark: 'α', cells: [[4, 6]] }
  ];

  /* 第 8 节：逐字符标点表，供练习文本逐字书写使用 */
  var PUNCT_CHARS = {
    '。': [[5], [2, 3]],
    '，': [[5]],
    '、': [[4]],
    '；': [[5, 6]],
    '？': [[5], [3]],
    '！': [[5, 6], [2]],
    '：': [[3, 6]]
  };

  /* ---------- 数字（附录 B）：数字符 ⠼ 加英文字母 ---------- */
  var DIGIT_SIGN = [3, 4, 5, 6];
  var DIGITS = { '1': [1], '2': [1, 2], '3': [1, 4], '4': [1, 4, 5], '5': [1, 5],
    '6': [1, 2, 4], '7': [1, 2, 4, 5], '8': [1, 2, 5], '9': [2, 4], '0': [2, 4, 5] };

  /* ---------- 英文字母（附录 C） ---------- */
  var ENGLISH = {
    a: [1], b: [1, 2], c: [1, 4], d: [1, 4, 5], e: [1, 5], f: [1, 2, 4],
    g: [1, 2, 4, 5], h: [1, 2, 5], i: [2, 4], j: [2, 4, 5], k: [1, 3],
    l: [1, 2, 3], m: [1, 3, 4], n: [1, 3, 4, 5], o: [1, 3, 5], p: [1, 2, 3, 4],
    q: [1, 2, 3, 4, 5], r: [1, 2, 3, 5], s: [2, 3, 4], t: [2, 3, 4, 5],
    u: [1, 3, 6], v: [1, 2, 3, 6], w: [2, 4, 5, 6], x: [1, 3, 4, 6],
    y: [1, 3, 4, 5, 6], z: [1, 3, 5, 6]
  };

  /* ================= 拼写规则（第 9 节） ================= */

  var INITIAL_LIST = ['zh', 'ch', 'sh', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l',
    'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's'];

  // 9.2 声母自成音节（省略韵母 i）
  var SYLLABIC_INITIALS = { 'zhi': 'zh', 'chi': 'ch', 'shi': 'sh', 'ri': 'r',
    'zi': 'z', 'ci': 'c', 'si': 's' };

  // 分解带调号的拼音音节，如 "zhong1"
  function parseSyllable(token) {
    var m = String(token).trim().toLowerCase().match(/^([a-zü]+)([0-5])$/);
    if (!m) return null;
    var py = m[1].replace(/v/g, 'ü');
    var tone = m[2] === '5' ? '0' : m[2];
    return { pinyin: py, tone: tone };
  }

  // 把拼音音节拆成声母与韵母，并按方案规则还原韵母（9.2、9.3 及 y、w 的拼写）
  function splitSyllable(py) {
    if (SYLLABIC_INITIALS[py]) {
      return { initial: SYLLABIC_INITIALS[py], final: '' };
    }
    var init = '';
    for (var i = 0; i < INITIAL_LIST.length; i++) {
      var t = INITIAL_LIST[i];
      if (py.indexOf(t) === 0 && py.length > t.length) { init = t; break; }
    }
    var fin = py.slice(init.length);
    if (!init) {
      // 零声母：还原 y、w 拼写
      var zeroMap = {
        'yi': 'i', 'ya': 'ia', 'ye': 'ie', 'yao': 'iao', 'you': 'iou',
        'yan': 'ian', 'yin': 'in', 'yang': 'iang', 'ying': 'ing', 'yong': 'iong',
        'yu': 'ü', 'yue': 'üe', 'yuan': 'üan', 'yun': 'ün',
        'wu': 'u', 'wa': 'ua', 'wo': 'uo', 'wai': 'uai', 'wei': 'uei',
        'wan': 'uan', 'wen': 'uen', 'wang': 'uang', 'weng': 'ueng',
        'yo': 'io'
      };
      fin = zeroMap[py] || py;
    } else if (init === 'j' || init === 'q' || init === 'x') {
      // j、q、x 后的 u 实际为 ü；iu 实际为 iou
      if (fin === 'u') fin = 'ü';
      else if (fin === 'ue') fin = 'üe';
      else if (fin === 'uan') fin = 'üan';
      else if (fin === 'un') fin = 'ün';
      else if (fin === 'iu') fin = 'iou';
    } else {
      if (fin === 'iu') fin = 'iou';
      else if (fin === 'ui') fin = 'uei';
      else if (fin === 'un') fin = 'uen';
    }
    return { initial: init, final: fin };
  }

  /* 10.2 声调省写规则：返回 true 表示该音节省略声调符号 */
  function isToneOmitted(initial, final, tone, py) {
    if (tone === '0') return true; // 轻声不设符号
    // 10.2.5、10.2.6 零声母的特别规定
    if (!initial) {
      if (final === 'e') return false;                 // 10.2.6 e 不省写
      if (final === 'o') return true;                  // 10.2.6 o 省写
      if (final === 'i' && tone === '1') return true;  // yī
      if (final === 'i' && tone === '4') return false; // yì 不省
      if (final === 'er' && tone === '2') return true; // ér
      if (final === 'er' && tone === '4') return false;// èr 不省
      if (final === 'uo' && tone === '3') return true; // wǒ
      if (final === 'uo' && tone === '4') return false;// wò 不省
      if (final === 'ie' && tone === '3') return true; // yě
      if (final === 'ie' && tone === '4') return false;// yè 不省
      if (final === 'iou' && tone === '3') return true; // yǒu
      if (final === 'iou' && tone === '4') return false;// yòu 不省
      // 10.2.4 韵母自成音节，省写去声符号
      if (tone === '4') return true;
      return false;
    }
    // 10.2.1 声母为 f 的音节，省写阴平
    if (initial === 'f' && tone === '1') return true;
    // 10.2.2 声母为 p、m、t、n、h、q、ch、r、c，省写阳平（音节 tóu 除外）
    var groupYang = ['p', 'm', 't', 'n', 'h', 'q', 'ch', 'r', 'c'];
    if (groupYang.indexOf(initial) !== -1) {
      if (tone === '2' && !(initial === 't' && final === 'ou')) return true;
    }
    // 10.2.3 声母为 b、d、l、g、k、j、x、zh、sh、z、s，省写去声（lè、zì 除外）
    var groupQu = ['b', 'd', 'l', 'g', 'k', 'j', 'x', 'zh', 'sh', 'z', 's'];
    if (groupQu.indexOf(initial) !== -1) {
      if (tone === '4' && !(initial === 'l' && final === 'e') &&
          !(initial === 'z' && final === '' && py === 'zi')) return true;
    }
    return false;
  }

  /* 一个带调音节 → 带角色标注的盲文方
   * 每方 { pts, role: initial|final|tone|sign, sym, token, char, special? }
   * char 用于 9.4 “他、它” 特殊拼写 */
  function syllableCells(token, char) {
    var p = parseSyllable(token);
    if (!p) throw new Error('无法识别的拼音：' + token);
    var s = splitSyllable(p.pinyin);
    var out = [];
    function push(pts, role, sym, extra) {
      var c = { pts: pts.slice(), role: role, sym: sym, token: token, char: char };
      if (extra) for (var k in extra) c[k] = extra[k];
      out.push(c);
    }
    if (p.pinyin === 'ta' && p.tone === '1' && char === '他') {
      push([2, 3, 4, 5], 'initial', 't', { special: '他' });
      push([3, 5], 'final', 'a', { special: '他' });
      return out;
    }
    if (p.pinyin === 'ta' && p.tone === '1' && char === '它') {
      push([4], 'sign', '它字符', { special: '它' });
      push([2, 3, 4, 5], 'initial', 't', { special: '它' });
      push([3, 5], 'final', 'a', { special: '它' });
      return out;
    }
    if (s.initial) push(INITIALS[s.initial], 'initial', s.initial);
    if (s.final) {
      if (!FINALS[s.final]) throw new Error('无法识别的韵母：' + p.pinyin);
      push(FINALS[s.final], 'final', s.final);
    }
    if (!isToneOmitted(s.initial, s.final, p.tone, p.pinyin)) {
      var tp = TONES[p.tone].points;
      if (tp.length) push(tp, 'tone', TONES[p.tone].name, { tone: p.tone });
    }
    return out;
  }

  /* 一个带调音节 → 盲文方数组（每方为点位数组） */
  function syllableToCells(token, char) {
    return syllableCells(token, char).map(function (c) { return c.pts; });
  }

  /* 词（空格分隔的带调拼音） → 盲文方数组；chars 为对应汉字（逐字，可选） */
  function textToCells(text, chars) {
    var words = String(text).trim().split(/\s+/);
    var cells = [];
    var ci = 0;
    for (var i = 0; i < words.length; i++) {
      var part = syllableToCells(words[i], chars ? chars[ci] : undefined);
      cells = cells.concat(part);
      ci += 1;
    }
    return cells;
  }

  /* ---------- 练习文本解析：音节与标点混排 ---------- */

  function isPunctChar(ch) { return !!PUNCT_CHARS[ch]; }

  function punctCells(ch) {
    return (PUNCT_CHARS[ch] || []).map(function (pts) { return pts.slice(); });
  }

  /* 一个 token 拆成音节段与标点段，如 "le5，" → [{syl le5}, {punct ，}] */
  function splitToken(tok) {
    var parts = [];
    var buf = '';
    for (var i = 0; i < tok.length; i++) {
      var ch = tok.charAt(i);
      if (PUNCT_CHARS[ch]) {
        if (buf) { parts.push({ kind: 'syl', text: buf }); buf = ''; }
        parts.push({ kind: 'punct', text: ch });
      } else {
        buf += ch;
      }
    }
    if (buf) parts.push({ kind: 'syl', text: buf });
    return parts;
  }

  /* token（可含尾随标点） → 带角色标注的盲文方 */
  function tokenCells(token, char) {
    var out = [];
    splitToken(token).forEach(function (part) {
      if (part.kind === 'punct') {
        punctCells(part.text).forEach(function (pts) {
          out.push({ pts: pts, role: 'punct', sym: part.text, token: part.text, char: part.text });
        });
      } else {
        out = out.concat(syllableCells(part.text, char));
      }
    });
    return out;
  }

  /* 点位反查：返回同点位符号 [{type, name}]，用于错题分析 */
  var SYM_INDEX = null;
  function symbolIndex() {
    if (SYM_INDEX) return SYM_INDEX;
    SYM_INDEX = {};
    function add(type, name, points) {
      var k = points.join(',');
      (SYM_INDEX[k] = SYM_INDEX[k] || []).push({ type: type, name: name });
    }
    Object.keys(INITIALS).forEach(function (k) { add('initial', k, INITIALS[k]); });
    Object.keys(FINALS).forEach(function (k) { add('final', k, FINALS[k]); });
    Object.keys(TONES).forEach(function (k) {
      if (TONES[k].points.length) add('tone', TONES[k].name, TONES[k].points);
    });
    Object.keys(PUNCT_CHARS).forEach(function (k) {
      if (PUNCT_CHARS[k].length === 1) add('punct', k, PUNCT_CHARS[k][0]);
    });
    return SYM_INDEX;
  }

  function describePoints(points) {
    return (symbolIndex()[points.join(',')] || []).slice();
  }

  function pointsLabel(points) {
    if (!points || !points.length) return '空方';
    return pointsToUnicode(points) + '（' + points.join('、') + '点）';
  }

  /* 点位 → Unicode 盲文（仅用于复制与无障碍朗读） */
  function pointsToUnicode(points) {
    var bits = 0;
    var map = { 1: 1, 2: 2, 3: 4, 4: 8, 5: 16, 6: 32 };
    for (var i = 0; i < points.length; i++) bits += map[points[i]] || 0;
    return String.fromCharCode(0x2800 + bits);
  }

  /* 带调号拼音（数字调）→ 带声调符号的拼音显示 */
  function toneMark(token) {
    var p = parseSyllable(token);
    if (!p) return token;
    var marks = { a: 'āáǎà', o: 'ōóǒò', e: 'ēéěè', i: 'īíǐì', u: 'ūúǔù', 'ü': 'ǖǘǚǜ' };
    var t = parseInt(p.tone, 10);
    if (!t) return p.pinyin;
    var py = p.pinyin.split('');
    var idx = -1, k;
    for (k = 0; k < py.length; k++) if ('aoe'.indexOf(py[k]) !== -1) { idx = k; break; }
    if (idx === -1) {
      for (k = 0; k < py.length; k++) if ('iuü'.indexOf(py[k]) !== -1) idx = k;
      if (idx === -1) idx = py.length - 1;
    }
    py[idx] = marks[py[idx]][t - 1];
    return py.join('');
  }

  function wordToneMarks(text) {
    return String(text).trim().split(/\s+/).map(toneMark).join(' ');
  }

  /* ---------- 附录 B/C：数字与拉丁字母点位生成 ----------
   * 仅使用本文件已有的 DIGIT_SIGN / DIGITS / ENGLISH / PUNCT 表生成，
   * 不新增或改动任何国标点位、声母韵母及声调省写规则。 */
  function punctByName(name) {
    for (var i = 0; i < PUNCT.length; i++) {
      if (PUNCT[i] && PUNCT[i].name === name) return PUNCT[i];
    }
    return null;
  }

  function letterSignPoints(upper) {
    var def = punctByName(upper ? '拉丁字母大写号' : '拉丁字母小写号');
    if (!def || !def.cells || !def.cells.length) {
      throw new Error('引擎缺少' + (upper ? '大写号' : '小写号') + '定义');
    }
    return def.cells[0].slice();
  }

  function digitsCells(text) {
    var s = String(text == null ? '' : text);
    if (!/^[0-9]+$/.test(s)) throw new Error('无法识别的数字：' + text);
    var out = [];
    out.push({
      pts: DIGIT_SIGN.slice(), role: 'sign', sym: '数字符',
      token: s, char: ''
    });
    for (var i = 0; i < s.length; i++) {
      var d = s.charAt(i);
      if (!DIGITS[d]) throw new Error('数字点位缺失：' + d);
      out.push({
        pts: DIGITS[d].slice(), role: 'digit', sym: d,
        token: s, char: ''
      });
    }
    return out;
  }

  function lettersCells(text) {
    var s = String(text == null ? '' : text);
    if (!/^[A-Za-z]+$/.test(s)) throw new Error('无法识别的英文字母：' + text);
    var out = [];
    var curUpper = null;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      var upper = ch >= 'A' && ch <= 'Z';
      if (upper !== curUpper) {
        out.push({
          pts: letterSignPoints(upper), role: 'sign',
          sym: upper ? '大写号' : '小写号', token: s, char: ''
        });
        curUpper = upper;
      }
      var low = ch.toLowerCase();
      if (!ENGLISH[low]) throw new Error('字母点位缺失：' + ch);
      out.push({
        pts: ENGLISH[low].slice(), role: 'letter', sym: ch,
        token: s, char: ''
      });
    }
    return out;
  }

  var Scheme = {
    INITIALS: INITIALS, FINALS: FINALS, TONES: TONES, PUNCT: PUNCT,
    DIGIT_SIGN: DIGIT_SIGN, DIGITS: DIGITS, ENGLISH: ENGLISH,
    parseSyllable: parseSyllable, splitSyllable: splitSyllable,
    isToneOmitted: isToneOmitted, syllableToCells: syllableToCells,
    syllableCells: syllableCells, textToCells: textToCells,
    digitsCells: digitsCells, lettersCells: lettersCells,
    pointsToUnicode: pointsToUnicode, toneMark: toneMark,
    wordToneMarks: wordToneMarks,
    PUNCT_CHARS: PUNCT_CHARS, isPunctChar: isPunctChar, punctCells: punctCells,
    splitToken: splitToken, tokenCells: tokenCells,
    describePoints: describePoints, pointsLabel: pointsLabel
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Scheme;
  else global.Scheme = Scheme;
})(this);
