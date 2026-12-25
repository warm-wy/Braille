/* 学习板块总览：读取本机成绩，渲染学习进度与章节测试状态 */
(function () {
  'use strict';

  var SCORE_KEY = 'braille.chapterQuiz.v1';
  var PRACTICE_KEY = 'braillePractice.progress.v1';
  var MISTAKE_KEY = 'braillePractice.mistakes.v1';
  var CHAPTER_IDS = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9', 's10', 's11', 's12'];

  function read(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function setBar(name, ratio) {
    var bar = document.querySelector('[data-bar="' + name + '"] i');
    if (!bar) return;
    bar.style.width = Math.max(0, Math.min(1, ratio)) * 100 + '%';
  }

  document.addEventListener('DOMContentLoaded', function () {
    var scores = read(SCORE_KEY, {});
    var tested = 0;

    CHAPTER_IDS.forEach(function (id) {
      var score = scores[id];
      var node = document.querySelector('[data-chapter-score="' + id + '"]');
      if (score == null) return;
      tested++;
      if (node) {
        node.textContent = '✓ 已完成';
        node.classList.add('done');
      }
    });

    var progress = read(PRACTICE_KEY, {});
    var levels = window.LEVELS || [];
    var passCount = 0;
    var stars = 0;
    ['han2br', 'br2han'].forEach(function (mode) {
      var recs = progress[mode] || {};
      levels.forEach(function (lv) {
        var rec = recs[lv.id];
        if (!rec) return;
        var best = rec.best || 0;
        if (best >= lv.pass) passCount++;
        if (best >= 0.999) stars += 3;
        else if (best >= 0.9) stars += 2;
        else if (best >= lv.pass) stars += 1;
      });
    });

    var levelTotal = levels.length * 2 || 10;
    var mistakes = read(MISTAKE_KEY, []).filter(function (m) { return !m.fixed; }).length;

    var chEl = document.getElementById('pgChapters');
    if (chEl) chEl.textContent = tested + ' / ' + CHAPTER_IDS.length;
    var lvEl = document.getElementById('pgLevels');
    if (lvEl) lvEl.textContent = passCount + ' / ' + levelTotal;
    var starEl = document.getElementById('pgStars');
    if (starEl) starEl.textContent = stars + ' / ' + levelTotal * 3;
    var misEl = document.getElementById('pgMistakes');
    if (misEl) misEl.textContent = mistakes + ' 题';

    setBar('chapters', tested / CHAPTER_IDS.length);
    setBar('levels', passCount / levelTotal);
    setBar('stars', stars / (levelTotal * 3));
  });
})();
