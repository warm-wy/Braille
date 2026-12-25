/* 盲文方渲染与通用小工具 */
(function (global) {
  'use strict';

  var DOT_POS = [
    [1, 1], [1, 2], [2, 1], [2, 2], [3, 1], [3, 2]
  ];

  /* 一个盲文方；points 为点位数组，如 [1, 2, 4] */
  function cellHTML(points, opts) {
    opts = opts || {};
    var size = opts.size || '';
    var classes = 'bcell' + (size ? ' ' + size : '') + (opts.bare ? ' bare' : '');
    var set = {};
    (points || []).forEach(function (p) { set[p] = true; });
    var order = [1, 4, 2, 5, 3, 6];
    var dots = '';
    for (var r = 0; r < 3; r++) {
      for (var c = 0; c < 2; c++) {
        var n = order[r * 2 + c];
        dots += '<i class="' + (set[n] ? 'on' : '') + '"></i>';
      }
    }
    return '<div class="' + classes + '" aria-hidden="true">' + dots + '</div>';
  }

  function cellsHTML(cells, opts) {
    opts = opts || {};
    var out = '';
    for (var i = 0; i < cells.length; i++) {
      if (opts.gaps && opts.gaps[i] && i > 0) out += '<span class="cell-space"></span>';
      out += cellHTML(cells[i], opts);
    }
    return out;
  }

  /* 简易 DOM 工具 */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function samePoints(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    var x = a.slice().sort().join(','), y = b.slice().sort().join(',');
    return x === y;
  }

  global.UI = {
    DOT_POS: DOT_POS, cellHTML: cellHTML, cellsHTML: cellsHTML,
    $: $, $$: $$, el: el, samePoints: samePoints
  };

  /* 把 <span data-cells="1,3,4|2,3,6"> 渲染为盲文方 */
  document.addEventListener('DOMContentLoaded', function () {
    $$('[data-cells]').forEach(function (node) {
      var size = node.getAttribute('data-size') || '';
      var bare = node.hasAttribute('data-bare');
      var cells = node.getAttribute('data-cells').split('|').map(function (g) {
        return g.trim() ? g.trim().split(',').map(Number) : [];
      });
      node.innerHTML = cellsHTML(cells, { size: size, bare: bare });
    });
  });
})(this);
