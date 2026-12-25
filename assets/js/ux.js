/* 全站体验增强：主题切换、全局头像、指纹点击反馈、文字与盲文语音朗读 */
(function () {
  'use strict';

  var path = (location.pathname || '').replace(/\\/g, '/');
  var body = document.body;
  var inSub = /\/(learn|demo|life)\//.test(path);
  var prefix = inSub ? '../' : '';
  var THEME_KEY = 'braille.theme.v1';
  var FORUM_KEY = 'braille_life_forum_v1';

  if (body) {
    var pageClass = '';
    if (/\/learn\/chapter-[^/]+\.html$/.test(path)) pageClass = 'page-chapter';
    else if (/\/learn\/learn\.html$/.test(path)) pageClass = 'page-learn';
    else if (/\/learn\/dictionary\.html$/.test(path)) pageClass = 'page-dict';
    else if (/\/learn\/practice(?:-[^/]+)?\.html$/.test(path)) pageClass = 'page-practice';
    else if (/\/demo\/resources\.html$/.test(path)) pageClass = 'page-demo';
    else if (/\/life\/gallery\.html$/.test(path)) pageClass = 'page-gallery';
    else if (/\/life\/ocr\.html$/.test(path)) pageClass = 'page-ocr';
    else if (/\/profile\.html$/.test(path)) pageClass = 'page-profile';
    else if (/\/index\.html$/.test(path) || /\/$/.test(path)) pageClass = 'page-home';
    if (pageClass) body.classList.add(pageClass);
  }

  /* ---------- 主题切换 ---------- */
  function currentTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }
  function themeIcon(theme) {
    if (theme === 'dark') {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/></svg>';
    }
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/></svg>';
  }
  function syncThemeButton() {
    var btn = document.getElementById('globalThemeToggle');
    if (!btn) return;
    var t = currentTheme();
    btn.innerHTML = themeIcon(t);
    btn.setAttribute('aria-label', t === 'dark' ? '切换为浅色主题' : '切换为深色主题');
    btn.title = t === 'dark' ? '切换为浅色主题' : '切换为深色主题';
    btn.setAttribute('aria-pressed', t === 'dark' ? 'true' : 'false');
  }
  function syncThemeColor() {
    var t = currentTheme();
    var meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.content = t === 'dark' ? '#151411' : '#f4efe4';
  }
  function toggleTheme() {
    var next = currentTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    syncThemeButton();
    syncThemeColor();
  }

  /* ---------- 全局头像 ---------- */
  function readUser() {
    try {
      var raw = localStorage.getItem(FORUM_KEY);
      if (!raw) return null;
      var s = JSON.parse(raw);
      return s && s.user ? s.user : null;
    } catch (e) { return null; }
  }
  function renderGlobalAvatar() {
    var link = document.getElementById('globalAvatar');
    if (!link) return;
    var u = readUser() || { name: '访客', color: '#b5762f', avatar: '' };
    var initial = (u.name || '访').charAt(0);
    if (u.avatar) {
      link.innerHTML = '<img src="' + String(u.avatar).replace(/"/g, '&quot;') + '" alt="个人头像" width="32" height="32">';
    } else {
      link.innerHTML = '<span class="forum-avatar" style="background:' + (u.color || '#b5762f') + '">' + initial.replace(/</g, '&lt;') + '</span>';
    }
    link.setAttribute('aria-label', '个人中心 · ' + (u.name || '访客'));
    link.title = '个人中心 · ' + (u.name || '访客');
  }

  function setupHeader() {
    var wrap = document.querySelector('.site-head .wrap');
    if (!wrap) return;
    var nav = wrap.querySelector('.nav');
    var right = wrap.querySelector('.head-right');
    var oldAvatar = document.getElementById('avatarBtn');
    if (oldAvatar && oldAvatar.parentNode) oldAvatar.parentNode.removeChild(oldAvatar);
    if (!right) {
      right = document.createElement('div');
      right.className = 'head-right';
      if (nav) {
        nav.parentNode.insertBefore(right, nav);
        right.appendChild(nav);
      } else {
        wrap.appendChild(right);
      }
    }
    if (!document.getElementById('globalThemeToggle')) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'globalThemeToggle';
      btn.className = 'theme-toggle';
      btn.addEventListener('click', toggleTheme);
      right.appendChild(btn);
    }
    if (!document.getElementById('globalAvatar')) {
      var a = document.createElement('a');
      a.id = 'globalAvatar';
      a.className = 'global-avatar forum-avatar-btn';
      a.href = prefix + 'profile.html';
      right.appendChild(a);
    }
    syncThemeButton();
    syncThemeColor();
    renderGlobalAvatar();
  }

  function setupSkipLink() {
    var main = document.querySelector('main');
    if (main && !main.id) main.id = 'main';
    if (!main || document.querySelector('.skip-link, .life-skip')) return;
    var link = document.createElement('a');
    link.className = 'skip-link';
    link.href = '#main';
    link.textContent = '跳到主内容';
    document.body.insertBefore(link, document.body.firstChild);
  }

  function initGlobalUi() {
    setupSkipLink();
    setupHeader();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initGlobalUi);
  else initGlobalUi();
  window.addEventListener('storage', function (e) {
    if (e.key === FORUM_KEY) renderGlobalAvatar();
    if (e.key === THEME_KEY) { syncThemeButton(); syncThemeColor(); }
  });
  window.addEventListener('life-profile-updated', renderGlobalAvatar);
  window.addEventListener('life-theme-updated', function () { syncThemeButton(); syncThemeColor(); });

  /* ---------- 文字 / 盲文点击朗读 ---------- */
  var synth = window.speechSynthesis;
  var canSpeak = !!(synth && window.SpeechSynthesisUtterance);
  var hud = null;
  var hudLabel = null;
  var currentEl = null;
  var currentRingEls = [];
  var currentFocusBox = null;
  var currentUtter = null;
  var hideTimer = null;

  function ensureHud() {
    if (hud) return hud;
    hud = document.createElement('div');
    hud.id = 'ttsHud';
    hud.className = 'tts-hud';
    hud.setAttribute('data-no-tts', '');
    hud.hidden = true;
    hud.innerHTML = '<span class="tts-wave" aria-hidden="true"><i></i><i></i><i></i></span>' +
      '<span class="tts-label" id="ttsHudLabel">朗读中</span>' +
      '<button type="button" class="tts-stop" aria-label="停止朗读">停止</button>';
    document.body.appendChild(hud);
    hud.querySelector('.tts-stop').addEventListener('click', function () { stopSpeak(); });
    hudLabel = hud.querySelector('#ttsHudLabel');
    return hud;
  }

  function showHud(text) {
    ensureHud();
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    hudLabel.textContent = text.length > 24 ? text.slice(0, 24) + '…' : text;
    hud.hidden = false;
    hud.classList.add('is-on');
  }

  function hideHud(delay) {
    if (!hud) return;
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(function () {
      if (!hud) return;
      hud.classList.remove('is-on');
      hud.hidden = true;
    }, delay == null ? 0 : delay);
  }

  function ensureFocusBox() {
    if (currentFocusBox && document.body.contains(currentFocusBox)) return currentFocusBox;
    var box = document.createElement('div');
    box.id = 'ttsFocusBox';
    box.className = 'tts-focus-box';
    box.setAttribute('data-no-tts', '');
    box.setAttribute('aria-hidden', 'true');
    box.hidden = true;
    document.body.appendChild(box);
    currentFocusBox = box;
    return box;
  }

  function hideFocusBox() {
    if (currentFocusBox) {
      currentFocusBox.hidden = true;
      currentFocusBox.classList.remove('is-on');
    }
  }

  function positionFocusBox() {
    if (!currentFocusBox || !currentRingEls.length) return;
    var left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    currentRingEls.forEach(function (cell) {
      if (!cell || !document.body.contains(cell)) return;
      var r = cell.getBoundingClientRect();
      if (!r.width && !r.height) return;
      if (r.left < left) left = r.left;
      if (r.top < top) top = r.top;
      if (r.right > right) right = r.right;
      if (r.bottom > bottom) bottom = r.bottom;
    });
    if (!isFinite(left) || !isFinite(top) || right <= left || bottom <= top) {
      hideFocusBox();
      return;
    }
    var pad = 2;
    currentFocusBox.style.left = (left - pad) + 'px';
    currentFocusBox.style.top = (top - pad) + 'px';
    currentFocusBox.style.width = (right - left + pad * 2) + 'px';
    currentFocusBox.style.height = (bottom - top + pad * 2) + 'px';
    currentFocusBox.hidden = false;
    currentFocusBox.classList.add('is-on');
  }

  function clearRing() {
    currentRingEls = [];
    hideFocusBox();
  }

  function setRing(cells) {
    clearRing();
    if (!cells || !cells.length) return;
    var uniq = [];
    cells.forEach(function (cell) {
      if (cell && uniq.indexOf(cell) === -1) uniq.push(cell);
    });
    if (!uniq.length) return;
    currentRingEls = uniq;
    ensureFocusBox();
    positionFocusBox();
  }

  window.addEventListener('scroll', function () {
    if (currentRingEls.length) positionFocusBox();
  }, true);
  window.addEventListener('resize', function () {
    if (currentRingEls.length) positionFocusBox();
  });

  function clearHighlight() {
    clearRing();
    if (currentEl) { currentEl.classList.remove('tts-speaking'); currentEl = null; }
  }

  function stopSpeak() {
    currentUtter = null;
    if (synth) { try { synth.cancel(); } catch (e) {} }
    clearHighlight();
    hideHud(0);
  }

  function pickVoice() {
    if (!synth || !synth.getVoices) return null;
    var voices = synth.getVoices() || [];
    for (var i = 0; i < voices.length; i++) {
      var v = voices[i];
      if (/zh[-_]CN|zh[-_]Hans|cmn|Chinese/i.test((v.lang || '') + ' ' + (v.name || ''))) return v;
    }
    return null;
  }

  function speakParts(parts, el) {
    parts = (parts || []).map(function (t) {
      if (t && typeof t === 'object') {
        var sp = String(t.speak != null ? t.speak : (t.label || '')).replace(/\s+/g, ' ').trim();
        var lb = String(t.label != null ? t.label : sp).replace(/\s+/g, ' ').trim();
        return {
          speak: sp,
          label: lb || sp,
          cells: Array.isArray(t.cells) ? t.cells.filter(Boolean) : []
        };
      }
      var v = String(t || '').replace(/\s+/g, ' ').trim();
      return { speak: v, label: v, cells: [] };
    }).filter(function (p) { return p.speak; });
    if (!parts.length) return;
    if (!canSpeak) {
      showHud('当前浏览器不支持语音朗读');
      hideHud(1800);
      return;
    }
    stopSpeak();
    clearHighlight();
    var hasRing = parts.some(function (p) { return p.cells && p.cells.length; });
    if (!hasRing && el) { currentEl = el; el.classList.add('tts-speaking'); }
    var idx = 0;
    function next() {
      if (idx >= parts.length) {
        currentUtter = null;
        clearHighlight();
        hideHud(0);
        return;
      }
      var item = parts[idx++];
      var clean = item.speak;
      if (clean.length > 600) clean = clean.slice(0, 600) + '…';
      var u = new SpeechSynthesisUtterance(clean);
      u.lang = 'zh-CN';
      u.rate = 0.96;
      u.pitch = 1;
      var voice = pickVoice();
      if (voice) u.voice = voice;
      currentUtter = u;
      if (item.cells && item.cells.length) {
        setRing(item.cells);
      } else {
        clearRing();
        if (!hasRing && el) {
          if (currentEl && currentEl !== el) currentEl.classList.remove('tts-speaking');
          currentEl = el;
          el.classList.add('tts-speaking');
        }
      }
      showHud(item.label || clean);
      u.onend = function () {
        if (currentUtter !== u) return;
        next();
      };
      u.onerror = function () {
        if (currentUtter !== u) return;
        currentUtter = null;
        clearHighlight();
        hideHud(0);
      };
      try { synth.speak(u); } catch (e) { currentUtter = null; clearHighlight(); hideHud(0); }
    }
    next();
  }

  function speak(text, el) {
    speakParts([text], el);
  }

  /* ---------- 盲文读音 ---------- */
  var POINT_ORDER = [1, 4, 2, 5, 3, 6];
  var INITIAL_SAY = { b: '玻', p: '坡', m: '摸', f: '佛', d: '得', t: '特', n: '讷', l: '勒', g: '哥', k: '科', h: '喝', j: '鸡', q: '七', x: '西', zh: '知', ch: '吃', sh: '诗', r: '日', z: '资', c: '雌', s: '思' };
  var FINAL_SAY = {
    a: '啊', o: '哦', e: '鹅', i: '衣', u: '乌', 'ü': '迂', er: '儿',
    ai: '哀', ao: '熬', ei: '诶', ou: '欧', ia: '呀', iao: '腰', ie: '耶', iou: '优',
    ua: '哇', uai: '歪', uei: '威', uo: '窝', 'üe': '约', an: '安', ang: '昂', en: '恩',
    eng: '鞥', ian: '烟', iang: '央', in: '因', ing: '英', uan: '弯', uang: '汪', uen: '温',
    ong: '翁', ueng: '翁', 'üan': '冤', 'ün': '晕', iong: '雍'
  };
  var TONE_SAY = { '1': '一声', '2': '二声', '3': '三声', '4': '四声' };
  var TONE_MARK_MAP = {
    'ā': ['a', '1'], 'á': ['a', '2'], 'ǎ': ['a', '3'], 'à': ['a', '4'],
    'ō': ['o', '1'], 'ó': ['o', '2'], 'ǒ': ['o', '3'], 'ò': ['o', '4'],
    'ē': ['e', '1'], 'é': ['e', '2'], 'ě': ['e', '3'], 'è': ['e', '4'],
    'ī': ['i', '1'], 'í': ['i', '2'], 'ǐ': ['i', '3'], 'ì': ['i', '4'],
    'ū': ['u', '1'], 'ú': ['u', '2'], 'ǔ': ['u', '3'], 'ù': ['u', '4'],
    'ǖ': ['ü', '1'], 'ǘ': ['ü', '2'], 'ǚ': ['ü', '3'], 'ǜ': ['ü', '4']
  };
  var POINT_ROLES = null;

  function pointKey(points) {
    return (points || []).slice().sort(function (a, b) { return a - b; }).join(',');
  }

  function samePts(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    return pointKey(a) === pointKey(b);
  }

  function buildPointRoles() {
    if (POINT_ROLES) return POINT_ROLES;
    POINT_ROLES = {};
    function add(kind, key, pts, extra) {
      var k = pointKey(pts);
      if (!POINT_ROLES[k]) POINT_ROLES[k] = [];
      var item = { kind: kind, key: key };
      if (extra) for (var x in extra) item[x] = extra[x];
      POINT_ROLES[k].push(item);
    }
    var S = window.Scheme;
    if (!S) return POINT_ROLES;
    Object.keys(S.INITIALS || {}).forEach(function (k) { add('initial', k, S.INITIALS[k]); });
    Object.keys(S.FINALS || {}).forEach(function (k) { add('final', k, S.FINALS[k]); });
    Object.keys(S.TONES || {}).forEach(function (k) {
      if (S.TONES[k] && S.TONES[k].points && S.TONES[k].points.length) {
        add('tone', k, S.TONES[k].points, { name: S.TONES[k].name });
      }
    });
    return POINT_ROLES;
  }

  function getCellPoints(cell) {
    var dots = [];
    if (!cell) return dots;
    var kids = cell.querySelectorAll('i');
    if (kids.length) {
      kids.forEach(function (k, idx) {
        var on = k.classList.contains('on') || k.classList.contains('dot') || k.getAttribute('aria-pressed') === 'true';
        if (on) {
          var n = k.getAttribute('data-dot') || k.getAttribute('data-point') || String(POINT_ORDER[idx] || (idx + 1));
          dots.push(Number(n));
        }
      });
      if (dots.length) return dots;
    }
    var raw = cell.getAttribute('data-cells') || '';
    if (raw) {
      var first = raw.split('|')[0];
      dots = first.split(',').map(function (x) { return Number(x.trim()); }).filter(Boolean);
    }
    return dots;
  }

  function toneMarkedToToken(text) {
    var raw = String(text || '').trim().toLowerCase();
    if (!raw) return '';
    var base = '';
    var tone = '';
    for (var i = 0; i < raw.length; i++) {
      var ch = raw.charAt(i);
      if (TONE_MARK_MAP[ch]) {
        base += TONE_MARK_MAP[ch][0];
        tone = TONE_MARK_MAP[ch][1];
      } else if (/[a-zü]/.test(ch)) {
        base += ch;
      } else if (/[1-5]/.test(ch) && base && !tone) {
        tone = ch;
      }
    }
    if (!base) return '';
    return base + (tone || '5');
  }

  function splitPyTokens(text) {
    return String(text || '').replace(/\|/g, ' ').split(/\s+/).map(function (t) {
      return t.trim().toLowerCase();
    }).filter(function (t) { return /^[a-zü]+[0-5]$/.test(t); });
  }

  function getCellPointsForRole(role, sym, tone) {
    var S = window.Scheme;
    if (!S) return null;
    if (role === 'initial' && S.INITIALS[sym]) return S.INITIALS[sym];
    if (role === 'final' && S.FINALS[sym]) return S.FINALS[sym];
    if (role === 'tone' && S.TONES[tone] && S.TONES[tone].points && S.TONES[tone].points.length) return S.TONES[tone].points;
    return null;
  }

  function letterSignInfo(points) {
    var S = window.Scheme;
    if (!S || !S.PUNCT) return null;
    for (var i = 0; i < S.PUNCT.length; i++) {
      var p = S.PUNCT[i];
      if (!p || !/字母[大小]写号$/.test(p.name || '')) continue;
      if (!p.cells || !p.cells.length || !samePts(points, p.cells[0])) continue;
      var upper = /大写/.test(p.name);
      var greek = /^希腊/.test(p.name);
      return {
        mode: upper ? 'letter-upper' : 'letter-lower',
        label: greek ? (upper ? '希腊大写字母号' : '希腊小写字母号') : (upper ? '大写字母号' : '小写字母号')
      };
    }
    return null;
  }

  function chooseAmbiguous(cands, ctx) {
    if (!cands || !cands.length) return null;
    if (cands.length === 1) return cands[0];
    var kind = cands[0].kind;
    var set = kind === 'initial' ? ctx.initialSet : ctx.finalSet;
    for (var i = 0; i < cands.length; i++) {
      if (set && set[cands[i].key]) return cands[i];
    }
    var raw = ctx.rawPy || '';
    function find(key) {
      for (var j = 0; j < cands.length; j++) if (cands[j].key === key) return cands[j];
      return null;
    }
    if (kind === 'initial') {
      if (find('g') && find('j')) return raw.indexOf('j') !== -1 ? find('j') : find('g');
      if (find('k') && find('q')) return raw.indexOf('q') !== -1 ? find('q') : find('k');
      if (find('h') && find('x')) return raw.indexOf('x') !== -1 ? find('x') : find('h');
    } else if (kind === 'final') {
      if (find('o') && find('e')) return raw.indexOf('e') !== -1 ? find('e') : find('o');
      if (find('ong') && find('ueng')) return raw.indexOf('ueng') !== -1 ? find('ueng') : find('ong');
    }
    return cands[0];
  }

  function initialPart(sym) {
    return { label: '声母 ' + sym, speak: '声母 ' + (INITIAL_SAY[sym] || sym) };
  }
  function finalPart(sym) {
    return { label: '韵母 ' + sym, speak: '韵母 ' + (FINAL_SAY[sym] || sym) };
  }
  function tonePart(tone, name) {
    var say = TONE_SAY[tone] || name || '声调';
    return { label: say, speak: say };
  }
  function digitPart(sym) {
    return { label: '数字 ' + sym, speak: '数字 ' + sym };
  }
  function letterPart(sym, mode) {
    var raw = String(sym || '');
    var upperMode = mode === 'letter-upper' || (!mode && /[A-Z]/.test(raw));
    var lowerMode = mode === 'letter-lower' || (!mode && /[a-z]/.test(raw));
    var prefix = '字母 ';
    var show = raw.toUpperCase();
    if (upperMode) { prefix = '大写字母 '; show = raw.toUpperCase(); }
    else if (lowerMode) { prefix = '小写字母 '; show = raw.toLowerCase(); }
    return { label: prefix + show, speak: prefix + show };
  }

  function describeCell(points, ctx, state) {
    if (!points || !points.length || !window.Scheme) return null;
    var S = window.Scheme;
    if (S.DIGIT_SIGN && samePts(points, S.DIGIT_SIGN)) {
      state.mode = 'digit';
      return { label: '数字号', speak: '数字号' };
    }
    var ls = letterSignInfo(points);
    if (ls) {
      state.mode = ls.mode;
      return { label: ls.label, speak: ls.label };
    }
    if (state.mode === 'digit') {
      for (var d in S.DIGITS) if (samePts(points, S.DIGITS[d])) return digitPart(d);
    }
    if (state.mode === 'letter' || state.mode === 'letter-upper' || state.mode === 'letter-lower') {
      for (var l in S.ENGLISH) if (samePts(points, S.ENGLISH[l])) return letterPart(l, state.mode);
    }
    if (ctx.whole && ctx.whole.indexOf('它') !== -1 && samePts(points, [4])) {
      return { label: '它字符', speak: '它字符' };
    }
    var roles = buildPointRoles()[pointKey(points)] || [];
    var inits = [], fins = [], tones = [];
    roles.forEach(function (r) {
      if (r.kind === 'initial') inits.push(r);
      else if (r.kind === 'final') fins.push(r);
      else if (r.kind === 'tone') tones.push(r);
    });
    if (inits.length) {
      var ic = chooseAmbiguous(inits, ctx);
      if (ic) return initialPart(ic.key);
    }
    if (fins.length) {
      var fc = chooseAmbiguous(fins, ctx);
      if (fc) return finalPart(fc.key);
    }
    if (tones.length) {
      var tc = tones[0];
      return tonePart(tc.key, tc.name);
    }
    for (var k in S.DIGITS) if (samePts(points, S.DIGITS[k])) return digitPart(k);
    for (var e in S.ENGLISH) if (samePts(points, S.ENGLISH[e])) return letterPart(e, 'letter');
    if (S.PUNCT) {
      for (var i = 0; i < S.PUNCT.length; i++) {
        var p = S.PUNCT[i];
        if (p && p.cells && p.cells.length && samePts(points, p.cells[0])) {
          return { label: p.name, speak: p.name };
        }
      }
    }
    return null;
  }

  function findBrailleHost(el) {
    if (!el) return null;
    var host = el.closest('.cells, .dict-word-cells, .dh-cells, .dict-cells, .life-cells, .life-ocr-group-cells, .br3d-readout, .br3d-fb-row, .cell-demo, .b3d-card, .example, .word-row, tr');
    if (!host) host = el.closest('.bcell') || el;
    return host;
  }

  function contextWhole(el) {
    var c = el.closest('.example, .word-row, .cell-demo, .b3d-card, .example-row, .chip, .dict-row, .dict-homo-item, tr, .life-ocr-group');
    if (!c) {
      if (el.closest && (el.closest('#br3dReadout') || el.closest('#br3dFallback'))) {
        var box = el.closest('#br3dReadout') || el.closest('#br3dFallback');
        var dt = box ? box.getAttribute('data-text') : '';
        if (dt) return dt;
        var inp = document.getElementById('br3dInput');
        return inp ? inp.value : '';
      }
      return '';
    }
    if (c.classList.contains('life-ocr-group')) {
      var gt = c.querySelector('.life-ocr-group-text');
      if (gt && gt.textContent.trim()) return gt.textContent.trim();
    }
    if (c.classList.contains('dict-homo-item')) {
      var hb = c.querySelector('b');
      if (hb) return hb.textContent.trim();
    }
    if (c.classList.contains('dict-row')) {
      var top = c.querySelector('.dict-top b') || c.querySelector('.dict-top span');
      if (top) return top.textContent.trim();
    }
    if (c.classList.contains('chip')) {
      var first = c.querySelector(':scope > span:not(.cells)');
      if (first) return first.textContent.trim();
    }
    var han = c.querySelector('.hanzi, .ch-hanzi, .word');
    if (han && han.textContent.trim()) return han.textContent.trim();
    var py = c.querySelector('.py, .pinyin');
    if (py && py.textContent.trim()) return py.textContent.trim();
    if (c.tagName === 'TR') {
      var tb = c.querySelector('td b, td strong');
      if (tb && tb.textContent.trim()) return tb.textContent.trim();
    }
    return '';
  }

  function getPinyinContext(el, host) {
    var whole = contextWhole(el);
    var tokens = [];
    var rawPy = '';
    var S = window.Scheme;
    var ex = el.closest('.example[data-py]');
    if (ex) tokens = splitPyTokens(ex.getAttribute('data-py'));
    var dr = el.closest('.dict-row');
    if (!tokens.length && dr) {
      var tok = dr.getAttribute('data-token');
      if (tok) tokens = splitPyTokens(tok);
      else {
        dr.querySelectorAll('.dict-break .dv').forEach(function (dv) {
          var t = toneMarkedToToken(dv.textContent);
          if (t) tokens.push(t);
        });
      }
    }
    if (!tokens.length) {
      var hi = el.closest('.dict-homo-item');
      if (hi) {
        var hp = hi.querySelector('.dh-py');
        var ht = toneMarkedToToken(hp ? hp.textContent : '');
        if (ht) tokens.push(ht);
      }
    }
    if (!tokens.length) {
      var grp = el.closest('.life-ocr-group');
      if (grp) {
        grp.querySelectorAll('.life-ocr-char-py').forEach(function (py) {
          var t = toneMarkedToToken(py.textContent);
          if (t) tokens.push(t);
        });
      }
    }
    if (!tokens.length && whole && window.BrailleUtil && typeof window.BrailleUtil.convert === 'function') {
      try {
        var conv = window.BrailleUtil.convert(whole);
        if (conv && conv.ok && conv.items && conv.items.length) {
          conv.items.forEach(function (it) {
            if (it && it.pinyin) {
              var tk = toneMarkedToToken(window.Scheme && window.Scheme.toneMark ? window.Scheme.toneMark(it.pinyin) : it.pinyin);
              if (!tk && /^[a-zü]+[0-5]$/i.test(it.pinyin)) tk = it.pinyin.toLowerCase();
              if (tk) tokens.push(tk);
            }
          });
        }
      } catch (e) {}
    }
    if (!tokens.length) {
      var pyEl = el.closest('.example, .word-row, .chip, .dict-row, .dict-homo-item, tr');
      var pEl = pyEl ? pyEl.querySelector('.py, .pinyin, .dh-py, .dict-top span') : null;
      if (pEl) rawPy = pEl.textContent || '';
      if (!rawPy && dr) {
        var ts = dr.querySelector('.dict-top span');
        if (ts) rawPy = ts.textContent || '';
      }
    }
    var initialSet = {}, finalSet = {};
    tokens.forEach(function (t) {
      try {
        var p = S && S.parseSyllable ? S.parseSyllable(t) : null;
        if (!p) return;
        var sp = S.splitSyllable(p.pinyin);
        if (sp.initial) initialSet[sp.initial] = true;
        if (sp.final) finalSet[sp.final] = true;
      } catch (e) {}
    });
    var rawNorm = '';
    if (tokens.length) {
      rawNorm = tokens.map(function (t) { return t.replace(/[0-5]$/, ''); }).join(' ');
    } else {
      rawNorm = String(rawPy || '').replace(/[（(][^）)]*[）)]/g, ' ').toLowerCase();
      rawNorm = rawNorm.replace(/[^a-zü'\s]/g, ' ');
    }
    var roles = [];
    var chars = (String(whole || '').match(/[一-龥]/g) || []);
    if (tokens.length && S && S.syllableCells) {
      tokens.forEach(function (tok, idx) {
        try {
          var sc = S.syllableCells(tok, chars[idx]);
          sc.forEach(function (c) { roles.push(c); });
        } catch (e) {}
      });
    }
    return {
      whole: whole,
      tokens: tokens,
      roles: roles,
      rawPy: rawNorm,
      initialSet: initialSet,
      finalSet: finalSet
    };
  }

  function cleanWholeText(text) {
    return String(text || '').replace(/[（(][^）)]*[）)]/g, '').replace(/\s+/g, ' ').trim();
  }

  function isLongSpeech(text) {
    return !text || text.length > 7 || /[。！？；，,!?;]/.test(text) || /\s/.test(text);
  }

  function initialMode(whole, host) {
    var w = String(whole || '').trim();
    if (/^[0-9]+$/.test(w)) return 'digit';
    if (/^[A-Za-z]+$/.test(w)) return 'letter';
    if (host) {
      if (host.closest && host.closest('[data-braille-letters]')) return 'letter';
      if (host.getAttribute && host.getAttribute('data-braille-letters')) return 'letter';
    }
    return '';
  }

  function roleToPart(c) {
    if (!c) return null;
    if (c.role === 'initial') return initialPart(c.sym);
    if (c.role === 'final') return finalPart(c.sym);
    if (c.role === 'tone') return tonePart(c.tone, c.sym);
    if (c.role === 'digit') return digitPart(c.sym);
    if (c.role === 'letter') return letterPart(c.sym);
    if (c.role === 'sign') {
      if (c.sym === '数字符') return { label: '数字号', speak: '数字号' };
      if (/^大写号|小写号$/.test(c.sym || '')) {
        var nm = c.sym === '大写号' ? '大写字母号' : '小写字母号';
        return { label: nm, speak: nm };
      }
      if (c.sym === '它字符') return { label: '它字符', speak: '它字符' };
      return { label: c.sym || '符号', speak: c.sym || '符号' };
    }
    if (c.role === 'punct') return null;
    return null;
  }

  function buildLongParts(whole, cells) {
    if (!window.BrailleUtil || typeof window.BrailleUtil.convert !== 'function') return null;
    var res;
    try { res = window.BrailleUtil.convert(whole); } catch (e) { return null; }
    if (!res || !res.ok || !res.items || !res.cellItems) return null;
    if (res.cellItems.length !== cells.length) return null;
    for (var vi = 0; vi < cells.length; vi++) {
      if (!samePts(getCellPoints(cells[vi]), res.cellItems[vi].pts)) return null;
    }
    var parts = [];
    var buffer = '';
    var segmentCells = [];
    var itemIdx = 0;
    var cellPos = 0;
    function flush() {
      var s = buffer.replace(/\s+/g, ' ').trim();
      if (s && /[^\s。！？!?；;，,、：:.]/.test(s)) {
        parts.push({ speak: s, label: s, cells: segmentCells.slice() });
      }
      buffer = '';
      segmentCells = [];
    }
    function isHan(ch) { return /[\u4e00-\u9fa5]/.test(ch); }
    function isBoundary(ch) { return /[。！？!?；;.]/.test(ch); }
    var i = 0;
    while (i < whole.length) {
      var ch = whole.charAt(i);
      if (/\s/.test(ch)) {
        flush();
        i++;
        continue;
      }
      var item = res.items[itemIdx];
      if (!item) return null;
      var unitText = ch;
      var unitType = item.type;
      if (isHan(ch)) {
        if (item.type !== 'hanzi' || item.char !== ch) return null;
        i++;
      } else if (/[0-9]/.test(ch)) {
        var dj = i;
        while (dj < whole.length && /[0-9]/.test(whole.charAt(dj))) dj++;
        unitText = whole.slice(i, dj);
        if (item.type !== 'digits' || item.input !== unitText) return null;
        i = dj;
      } else if (/[A-Za-z]/.test(ch)) {
        var lj = i;
        while (lj < whole.length && /[A-Za-z]/.test(whole.charAt(lj))) lj++;
        unitText = whole.slice(i, lj);
        if (item.type !== 'letters' || item.input !== unitText) return null;
        i = lj;
      } else if (window.Scheme && window.Scheme.PUNCT_CHARS && window.Scheme.PUNCT_CHARS[ch]) {
        if (item.type !== 'punct' || (item.char || item.input) !== ch) return null;
        i++;
      } else {
        return null;
      }
      var uCells = item.cellItems || [];
      if (cellPos + uCells.length > cells.length) return null;
      var unitStart = cellPos;
      cellPos += uCells.length;
      var uDom = cells.slice(unitStart, unitStart + uCells.length);
      itemIdx++;
      if (item.type === 'punct') {
        buffer += ch;
        segmentCells = segmentCells.concat(uDom);
        if (isBoundary(ch)) flush();
        continue;
      }
      uCells.forEach(function (c, ci) {
        var p = roleToPart(c);
        if (p) {
          p.cells = uDom[ci] ? [uDom[ci]] : [];
          parts.push(p);
        }
      });
      var spoken = item.type === 'hanzi' ? ch : unitText;
      parts.push({ speak: spoken, label: spoken, cells: uDom.slice() });
      buffer += spoken;
      segmentCells = segmentCells.concat(uDom);
    }
    if (cellPos !== cells.length) return null;
    flush();
    return parts;
  }

  function alignedCellParts(whole, cells) {
    if (!whole || !window.BrailleUtil || typeof window.BrailleUtil.convert !== 'function') return null;
    var res;
    try { res = window.BrailleUtil.convert(whole); } catch (e) { return null; }
    if (!res || !res.ok || !res.cellItems || res.cellItems.length !== cells.length) return null;
    for (var i = 0; i < cells.length; i++) {
      if (!samePts(getCellPoints(cells[i]), res.cellItems[i].pts)) return null;
    }
    var parts = [];
    for (var j = 0; j < cells.length; j++) {
      var p = roleToPart(res.cellItems[j]);
      if (!p) return null;
      p.cells = [cells[j]];
      parts.push(p);
    }
    return parts;
  }

  function rolesToParts(roles, cells) {
    if (!roles || !roles.length || roles.length !== cells.length) return null;
    var parts = [];
    for (var i = 0; i < roles.length; i++) {
      var r = roles[i];
      var pts = getCellPoints(cells[i]);
      if (r.role === 'sign') {
        if (r.sym === '它字符') {
          if (!samePts(pts, [4])) return null;
          parts.push({ label: '它字符', speak: '它字符', cells: [cells[i]] });
        } else {
          return null;
        }
        continue;
      }
      var expected = getCellPointsForRole(r.role, r.sym, r.tone);
      if (expected && !samePts(pts, expected)) return null;
      var part = null;
      if (r.role === 'initial') part = initialPart(r.sym);
      else if (r.role === 'final') part = finalPart(r.sym);
      else if (r.role === 'tone') part = tonePart(r.tone, r.sym);
      else return null;
      part.cells = [cells[i]];
      parts.push(part);
    }
    return parts;
  }

  function brailleParts(el) {
    var host = findBrailleHost(el);
    var cells = [];
    if (host) {
      if (host.classList && host.classList.contains('bcell')) cells = [host];
      else cells = Array.prototype.slice.call(host.querySelectorAll('.bcell'));
    }
    // 某些容器由 data-cells 渲染时会形成嵌套 .bcell，只保留最内层
    cells = cells.filter(function (c) { return !c.querySelector('.bcell'); });
    if (!cells.length && el && el.classList && el.classList.contains('bcell')) cells = [el];
    var ctx = getPinyinContext(el, host);
    var whole = cleanWholeText(ctx.whole);
    if (whole && isLongSpeech(whole)) {
      var longParts = buildLongParts(whole, cells);
      if (longParts && longParts.length) return longParts;
      return [{ speak: whole, label: whole, cells: cells.slice() }];
    }
    var parts = rolesToParts(ctx.roles, cells);
    if (!parts) parts = alignedCellParts(whole, cells);
    if (!parts) {
      var state = { mode: initialMode(whole, host) };
      parts = [];
      cells.forEach(function (c) {
        var p = describeCell(getCellPoints(c), ctx, state);
        if (p) {
          p.cells = [c];
          parts.push(p);
        }
      });
    }
    var combined = '';
    if (whole) combined = whole;
    else if (ctx.tokens.length && window.Scheme && window.Scheme.toneMark) {
      combined = ctx.tokens.map(function (t) {
        try { return window.Scheme.toneMark(t); } catch (e) { return t; }
      }).join(' ');
    }
    if (combined) {
      var last = parts.length ? parts[parts.length - 1] : null;
      var sameAsLast = last && (last.speak === combined || last.label === combined);
      if (!sameAsLast) parts.push({ speak: combined, label: combined, cells: cells.slice() });
    }
    if (!parts.length) {
      var aria = el.getAttribute('aria-label') || el.getAttribute('title') || '';
      if (aria && !/点位/.test(aria)) return [{ speak: aria, label: aria }];
    }
    return parts;
  }

  function getSpeakText(el) {
    if (!el) return '';
    if (el.classList.contains('hanzi') || el.classList.contains('py')) {
      return el.textContent || '';
    }
    var dataTts = el.getAttribute('data-tts');
    if (dataTts) return dataTts;
    var ariaLabel = el.getAttribute('aria-label');
    if (ariaLabel && !el.innerText.trim()) return ariaLabel;
    return el.innerText || el.textContent || '';
  }

  function isTtsBlocked(target) {
    if (!target || !target.closest) return true;
    if (document.body.classList.contains('practice')) return true;
    if (target.closest('[data-no-tts], #ttsHud, #chapterQuiz, .chapter-quiz, .practice-layout, #viewQuiz, .quiz-modal, .level-map, .mistake-list, .pad-cell, .cell-slot, .result-box')) return true;
    if (target.closest('input, textarea, select, option, button, a[href], summary, [role="button"], [contenteditable="true"], label')) return true;
    return false;
  }

  var TEXT_SELECTOR = '.bcell, .cells, .hanzi, .py, h1, h2, h3, h4, h5, h6, p, li, dt, dd, blockquote, figcaption, td, th, .life-note, .dict-empty, .note, .lead';

  document.addEventListener('click', function (e) {
    var target = e.target;
    if (!(target instanceof Element)) return;
    if (isTtsBlocked(target)) return;
    var brailleEl = target.closest('.bcell, .cells');
    if (brailleEl) {
      if (brailleEl.closest('[data-no-tts], #chapterQuiz, .chapter-quiz, .practice-layout, #viewQuiz')) return;
      var bp = brailleParts(brailleEl);
      if (bp.length) speakParts(bp, brailleEl);
      return;
    }
    var el = target.closest(TEXT_SELECTOR);
    if (!el) return;
    if (el.closest('[data-no-tts], #chapterQuiz, .chapter-quiz, .practice-layout, #viewQuiz')) return;
    var text = getSpeakText(el);
    if (!text) return;
    speak(text, el);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && currentUtter) stopSpeak();
  });

  window.addEventListener('beforeunload', function () {
    if (synth) { try { synth.cancel(); } catch (e) {} }
  });

  /* 已注册过 Service Worker 时主动检查更新，避免继续使用旧缓存 */
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.getRegistration().then(function (reg) {
      if (reg) { try { reg.update(); } catch (e) {} }
    }).catch(function () {});
  }
})();
