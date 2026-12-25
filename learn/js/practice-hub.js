/* 闯关练习首页：方向切换、关卡地图与本地进度 */
(function () {
  'use strict';

  var LEVELS = window.LEVELS || [];
  var PKEY = 'braillePractice.progress.v1';
  var MKEY = 'braillePractice.mistakes.v1';
  var MODE_NAME = { han2br: '看汉字写盲文', br2han: '看盲文写汉字' };
  var MODE_TIP = {
    han2br: '各关可自由挑战：逐方点选点位，整题全对才算答对',
    br2han: '各关可自由挑战：输入汉字即可，标点可省略'
  };
  var MODE_URL = { han2br: 'practice-han2br.html', br2han: 'practice-br2han.html' };
  var state = { mode: 'han2br' };

  function read(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function levelStars(mode, id) {
    var lv = LEVELS.filter(function (x) { return x.id === id; })[0];
    if (!lv) return 0;
    var rec = (read(PKEY, {})[mode] || {})[id];
    if (!rec) return 0;
    var best = rec.best || 0;
    if (best >= 0.999) return 3;
    if (best >= 0.9) return 2;
    if (best >= lv.pass) return 1;
    return 0;
  }

  function totalStars() {
    var sum = 0;
    ['han2br', 'br2han'].forEach(function (mode) {
      LEVELS.forEach(function (lv) { sum += levelStars(mode, lv.id); });
    });
    return sum;
  }

  function render() {
    var pg = read(PKEY, {})[state.mode] || {};
    var modeStars = 0;
    var html = '';
    LEVELS.forEach(function (lv) {
      var stars = levelStars(state.mode, lv.id);
      modeStars += stars;
      var done = stars >= 1;
      var rec = pg[lv.id];
      var bestTxt = rec ? Math.round((rec.best || 0) * 100) + '%' : '—';
      var starHtml = '';
      for (var k = 0; k < 3; k++) starHtml += '<span class="' + (k < stars ? 'on' : 'off') + '">★</span>';
      html += '<a class="level-card' + (done ? ' done' : '') + '" href="' + MODE_URL[state.mode] + '?level=' + encodeURIComponent(lv.id) + '">' +
        '<span class="lv-no">第 ' + lv.no + ' 关</span>' +
        '<span class="lv-name">' + lv.name + '</span>' +
        '<span class="lv-desc">' + lv.desc + '</span>' +
        '<span class="lv-stars">' + starHtml + '</span>' +
        '<span class="lv-state">' + (done ? '已通关 · 最佳 ' + bestTxt : '可挑战 · ' + lv.round + ' 题') + '</span>' +
        '</a>';
    });

    var map = document.getElementById('hubLevelMap');
    if (map) map.innerHTML = html;
    var name = document.getElementById('hubModeName');
    if (name) name.textContent = MODE_NAME[state.mode];
    var tip = document.getElementById('hubTip');
    if (tip) tip.textContent = MODE_TIP[state.mode];
    var starsEl = document.getElementById('hubStars');
    if (starsEl) starsEl.textContent = '已获 ' + modeStars + ' / ' + (LEVELS.length * 3) + ' 星';
    var starsTop = document.getElementById('hubStarsTop');
    if (starsTop) starsTop.textContent = totalStars() + ' / ' + (LEVELS.length * 6);
    var pending = read(MKEY, []).filter(function (m) { return !m.fixed; }).length;
    var misEl = document.getElementById('hubMistakes');
    if (misEl) misEl.textContent = pending;
    var misTop = document.getElementById('hubMistakesTop');
    if (misTop) misTop.textContent = pending + ' 题';

    Array.prototype.forEach.call(document.querySelectorAll('[data-hub-mode]'), function (tab) {
      var on = tab.getAttribute('data-hub-mode') === state.mode;
      tab.classList.toggle('on', on);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }

  function setMode(mode, updateHash) {
    if (!MODE_NAME[mode]) return;
    state.mode = mode;
    if (updateHash && location.hash !== '#' + mode) {
      try { history.replaceState(null, '', '#' + mode); } catch (e) { location.hash = mode; }
    }
    render();
  }

  document.addEventListener('DOMContentLoaded', function () {
    var initial = (location.hash || '').replace('#', '');
    if (MODE_NAME[initial]) state.mode = initial;
    Array.prototype.forEach.call(document.querySelectorAll('[data-hub-mode]'), function (tab) {
      tab.addEventListener('click', function (e) {
        e.preventDefault();
        setMode(tab.getAttribute('data-hub-mode'), true);
      });
    });
    window.addEventListener('hashchange', function () {
      var m = (location.hash || '').replace('#', '');
      if (MODE_NAME[m]) setMode(m, false);
    });
    render();
  });
})();
