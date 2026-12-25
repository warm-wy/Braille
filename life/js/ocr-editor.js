/* 图片裁剪、旋转、透视校正编辑器（纯前端 Canvas） */
(function () {
  'use strict';

  var dialog = document.getElementById('imageEditorDialog');
  var canvas = document.getElementById('editorCanvas');
  if (!dialog || !canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');

  var closeBtn = document.getElementById('editorCloseBtn');
  var cancelBtn = document.getElementById('editorCancelBtn');
  var applyBtn = document.getElementById('editorApplyBtn');
  var rotateLeftBtn = document.getElementById('editorRotateLeft');
  var rotateRightBtn = document.getElementById('editorRotateRight');
  var resetBtn = document.getElementById('editorReset');
  var hintEl = document.getElementById('editorHint');
  var modeBtns = Array.prototype.slice.call(dialog.querySelectorAll('[data-editor-mode]'));

  var workingCanvas = null;
  var mode = 'crop';
  var crop = { x0: 0.04, y0: 0.04, x1: 0.96, y1: 0.96 };
  var persp = [
    { x: 0.04, y: 0.04 },
    { x: 0.96, y: 0.04 },
    { x: 0.96, y: 0.96 },
    { x: 0.04, y: 0.96 }
  ];
  var dragIndex = -1;
  var activeCb = null;
  var lastFit = { w: 1, h: 1 };
  var busy = false;

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function setHint(msg) {
    if (hintEl) hintEl.textContent = msg || '';
  }

  function resetPoints() {
    crop = { x0: 0.04, y0: 0.04, x1: 0.96, y1: 0.96 };
    persp = [
      { x: 0.04, y: 0.04 },
      { x: 0.96, y: 0.04 },
      { x: 0.96, y: 0.96 },
      { x: 0.04, y: 0.96 }
    ];
  }

  function fitCanvas() {
    if (!workingCanvas) return;
    var maxW = Math.min(820, Math.max(280, window.innerWidth - 64));
    var maxH = Math.min(520, Math.max(220, window.innerHeight - 300));
    var scale = Math.min(maxW / workingCanvas.width, maxH / workingCanvas.height, 1);
    var dw = Math.max(1, Math.round(workingCanvas.width * scale));
    var dh = Math.max(1, Math.round(workingCanvas.height * scale));
    canvas.width = dw;
    canvas.height = dh;
    canvas.style.width = 'min(100%, ' + dw + 'px)';
    canvas.style.height = 'auto';
    lastFit = { w: dw, h: dh };
  }

  function setMode(next) {
    mode = next === 'persp' ? 'persp' : 'crop';
    modeBtns.forEach(function (b) {
      var on = b.getAttribute('data-editor-mode') === mode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    setHint(mode === 'crop'
      ? '拖动四个角调整裁剪范围；也可以切换到「透视校正」拖动四角校正倾斜拍摄。'
      : '按「左上 → 右上 → 右下 → 左下」拖动四角，把文字区域拉正后点击应用。');
    draw();
  }

  function draw() {
    if (!workingCanvas || !ctx) return;
    var W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(workingCanvas, 0, 0, W, H);
    ctx.save();
    ctx.fillStyle = 'rgba(16, 13, 9, 0.5)';
    if (mode === 'crop') {
      var x0 = crop.x0 * W, y0 = crop.y0 * H, x1 = crop.x1 * W, y1 = crop.y1 * H;
      ctx.fillRect(0, 0, W, y0);
      ctx.fillRect(0, y1, W, H - y1);
      ctx.fillRect(0, y0, x0, y1 - y0);
      ctx.fillRect(x1, y0, W - x1, y1 - y0);
      ctx.strokeStyle = '#fff7e6';
      ctx.lineWidth = 2;
      ctx.strokeRect(x0 + 1, y0 + 1, Math.max(0, x1 - x0 - 2), Math.max(0, y1 - y0 - 2));
      /* 三分参考线 */
      ctx.strokeStyle = 'rgba(255, 247, 230, 0.55)';
      ctx.lineWidth = 1;
      for (var i = 1; i <= 2; i++) {
        var gx = x0 + (x1 - x0) * i / 3;
        var gy = y0 + (y1 - y0) * i / 3;
        ctx.beginPath(); ctx.moveTo(gx, y0); ctx.lineTo(gx, y1); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x1, gy); ctx.stroke();
      }
      handles().forEach(function (h) {
        drawHandle(h.x * W, h.y * H);
      });
    } else {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      persp.forEach(function (p) { ctx.lineTo(p.x * W, p.y * H); });
      ctx.closePath();
      ctx.fillStyle = 'rgba(16, 13, 9, 0.45)';
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(persp[0].x * W, persp[0].y * H);
      for (var k = 1; k < 4; k++) ctx.lineTo(persp[k].x * W, persp[k].y * H);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(workingCanvas, 0, 0, W, H);
      ctx.restore();
      ctx.strokeStyle = '#fff7e6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(persp[0].x * W, persp[0].y * H);
      for (var j = 1; j < 4; j++) ctx.lineTo(persp[j].x * W, persp[j].y * H);
      ctx.closePath();
      ctx.stroke();
      persp.forEach(function (p) { drawHandle(p.x * W, p.y * H); });
    }
    ctx.restore();
  }

  function handles() {
    return [
      { x: crop.x0, y: crop.y0, i: 0 },
      { x: crop.x1, y: crop.y0, i: 1 },
      { x: crop.x1, y: crop.y1, i: 2 },
      { x: crop.x0, y: crop.y1, i: 3 }
    ];
  }

  function drawHandle(x, y) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#b5762f';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#b5762f';
    ctx.fill();
    ctx.restore();
  }

  function pointerPos(ev) {
    var rect = canvas.getBoundingClientRect();
    var x = (ev.clientX - rect.left) / Math.max(1, rect.width);
    var y = (ev.clientY - rect.top) / Math.max(1, rect.height);
    return { x: clamp(x, 0, 1), y: clamp(y, 0, 1) };
  }

  function hitHandle(pos) {
    var W = canvas.width, H = canvas.height;
    var list = mode === 'crop' ? handles().map(function (h) { return { x: h.x, y: h.y, i: h.i }; }) : persp.map(function (p, i) { return { x: p.x, y: p.y, i: i }; });
    var best = -1, bestD = 26;
    list.forEach(function (h) {
      var dx = (h.x - pos.x) * W, dy = (h.y - pos.y) * H;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < bestD) { bestD = d; best = h.i; }
    });
    return best;
  }

  function onPointerDown(ev) {
    if (busy) return;
    var pos = pointerPos(ev);
    dragIndex = hitHandle(pos);
    if (dragIndex < 0) return;
    ev.preventDefault();
    try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
  }

  function onPointerMove(ev) {
    if (dragIndex < 0 || busy) return;
    var pos = pointerPos(ev);
    ev.preventDefault();
    if (mode === 'crop') {
      var min = 0.05;
      if (dragIndex === 0) { crop.x0 = Math.min(pos.x, crop.x1 - min); crop.y0 = Math.min(pos.y, crop.y1 - min); }
      else if (dragIndex === 1) { crop.x1 = Math.max(pos.x, crop.x0 + min); crop.y0 = Math.min(pos.y, crop.y1 - min); }
      else if (dragIndex === 2) { crop.x1 = Math.max(pos.x, crop.x0 + min); crop.y1 = Math.max(pos.y, crop.y0 + min); }
      else if (dragIndex === 3) { crop.x0 = Math.min(pos.x, crop.x1 - min); crop.y1 = Math.max(pos.y, crop.y0 + min); }
      crop.x0 = clamp(crop.x0, 0, 1); crop.y0 = clamp(crop.y0, 0, 1);
      crop.x1 = clamp(crop.x1, 0, 1); crop.y1 = clamp(crop.y1, 0, 1);
    } else {
      persp[dragIndex].x = clamp(pos.x, 0, 1);
      persp[dragIndex].y = clamp(pos.y, 0, 1);
    }
    draw();
  }

  function onPointerUp(ev) {
    if (dragIndex < 0) return;
    dragIndex = -1;
    try { canvas.releasePointerCapture(ev.pointerId); } catch (e) {}
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);

  function rotate(dir) {
    if (!workingCanvas || busy) return;
    var src = workingCanvas;
    var out = document.createElement('canvas');
    out.width = src.height;
    out.height = src.width;
    var c = out.getContext('2d');
    c.translate(out.width / 2, out.height / 2);
    c.rotate(dir * Math.PI / 2);
    c.drawImage(src, -src.width / 2, -src.height / 2);
    workingCanvas = out;
    resetPoints();
    fitCanvas();
    draw();
  }

  function cropCanvas() {
    var sw = workingCanvas.width, sh = workingCanvas.height;
    var sx = Math.round(clamp(crop.x0, 0, 1) * sw);
    var sy = Math.round(clamp(crop.y0, 0, 1) * sh);
    var ex = Math.round(clamp(crop.x1, 0, 1) * sw);
    var ey = Math.round(clamp(crop.y1, 0, 1) * sh);
    var w = Math.max(16, ex - sx);
    var h = Math.max(16, ey - sy);
    var out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    var c = out.getContext('2d');
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, w, h);
    c.drawImage(workingCanvas, sx, sy, w, h, 0, 0, w, h);
    return out;
  }

  function solveLinear(A, b) {
    var n = b.length;
    var M = A.map(function (row, i) { return row.concat([b[i]]); });
    for (var col = 0; col < n; col++) {
      var pivot = col;
      for (var r = col + 1; r < n; r++) {
        if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
      }
      if (Math.abs(M[pivot][col]) < 1e-12) return null;
      if (pivot !== col) {
        var tmp = M[col]; M[col] = M[pivot]; M[pivot] = tmp;
      }
      var div = M[col][col];
      for (var j = col; j <= n; j++) M[col][j] /= div;
      for (var r2 = 0; r2 < n; r2++) {
        if (r2 === col) continue;
        var factor = M[r2][col];
        if (!factor) continue;
        for (var k = col; k <= n; k++) M[r2][k] -= factor * M[col][k];
      }
    }
    return M.map(function (row) { return row[n]; });
  }

  function homography(dstW, dstH, src) {
    /* 求 dest -> source 的单应矩阵（h33 = 1） */
    var A = [], b = [];
    var d = [[0, 0], [dstW, 0], [dstW, dstH], [0, dstH]];
    for (var i = 0; i < 4; i++) {
      var x = d[i][0], y = d[i][1], u = src[i].x, v = src[i].y;
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    var h = solveLinear(A, b);
    if (!h) return null;
    return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
  }

  function perspectiveCanvas() {
    var sw = workingCanvas.width, sh = workingCanvas.height;
    var src = persp.map(function (p) { return { x: clamp(p.x, 0, 1) * sw, y: clamp(p.y, 0, 1) * sh }; });
    var top = Math.hypot(src[1].x - src[0].x, src[1].y - src[0].y);
    var bottom = Math.hypot(src[2].x - src[3].x, src[2].y - src[3].y);
    var left = Math.hypot(src[3].x - src[0].x, src[3].y - src[0].y);
    var right = Math.hypot(src[2].x - src[1].x, src[2].y - src[1].y);
    var outW = Math.round(Math.max(32, (top + bottom) / 2));
    var outH = Math.round(Math.max(32, (left + right) / 2));
    var maxOut = 1600;
    if (Math.max(outW, outH) > maxOut) {
      var s = maxOut / Math.max(outW, outH);
      outW = Math.max(32, Math.round(outW * s));
      outH = Math.max(32, Math.round(outH * s));
    }
    /* 输出矩形坐标转回源图坐标（若输出被缩小，H 需按源尺寸与输出尺寸比例） */
    var dstW = outW, dstH = outH;
    /* 用归一化矩形 0..1 求 dest -> source 的单应矩阵，再乘以源尺寸，避免缩放错位 */
    var Hn = homography(1, 1, src.map(function (p) { return { x: p.x / sw, y: p.y / sh }; }));
    if (!Hn) return null;
    var srcCanvas = workingCanvas;
    var sctx = srcCanvas.getContext('2d');
    var sdata;
    try { sdata = sctx.getImageData(0, 0, sw, sh); } catch (e) { return null; }
    var sd = sdata.data;
    var out = document.createElement('canvas');
    out.width = dstW; out.height = dstH;
    var octx = out.getContext('2d');
    var odata = octx.createImageData(dstW, dstH);
    var od = odata.data;
    function sample(x, y, off) {
      x = clamp(x, 0, sw - 1.001); y = clamp(y, 0, sh - 1.001);
      var x0 = Math.floor(x), y0 = Math.floor(y);
      var fx = x - x0, fy = y - y0;
      var i00 = (y0 * sw + x0) * 4;
      var i10 = i00 + 4;
      var i01 = i00 + sw * 4;
      var i11 = i01 + 4;
      for (var c = 0; c < 3; c++) {
        var v = sd[i00 + c] * (1 - fx) * (1 - fy) + sd[i10 + c] * fx * (1 - fy) +
          sd[i01 + c] * (1 - fx) * fy + sd[i11 + c] * fx * fy;
        od[off + c] = v;
      }
      od[off + 3] = 255;
    }
    for (var y = 0; y < dstH; y++) {
      var v = (y + 0.5) / dstH;
      for (var x = 0; x < dstW; x++) {
        var u = (x + 0.5) / dstW;
        var den = Hn[6] * u + Hn[7] * v + Hn[8];
        if (!den) continue;
        var sx = (Hn[0] * u + Hn[1] * v + Hn[2]) / den * sw;
        var sy = (Hn[3] * u + Hn[4] * v + Hn[5]) / den * sh;
        sample(sx, sy, (y * dstW + x) * 4);
      }
    }
    octx.putImageData(odata, 0, 0);
    return out;
  }

  function exportCanvas(out, cb) {
    if (!out || typeof out.toBlob !== 'function') {
      cb(new Error('当前浏览器不支持图片导出。'));
      return;
    }
    out.toBlob(function (blob) {
      if (!blob) { cb(new Error('图片处理失败。')); return; }
      cb(null, blob, out.width, out.height);
    }, 'image/jpeg', 0.92);
  }

  function applyEdit() {
    if (!workingCanvas || busy) return;
    var out = mode === 'crop' ? cropCanvas() : perspectiveCanvas();
    if (!out) {
      setHint('透视区域无效，请重新调整四个角。');
      return;
    }
    busy = true;
    if (applyBtn) { applyBtn.disabled = true; applyBtn.textContent = '正在处理…'; }
    exportCanvas(out, function (err, blob, w, h) {
      busy = false;
      if (applyBtn) { applyBtn.disabled = false; applyBtn.textContent = '应用并重新识别'; }
      if (err) { setHint(err.message || '图片处理失败'); return; }
      var cb = activeCb;
      var note = mode === 'crop' ? '已裁剪' : '已透视校正';
      if (cb) cb({ blob: blob, width: w, height: h, note: note });
      closeDialog();
    });
  }

  function closeDialog() {
    dragIndex = -1;
    activeCb = null;
    if (dialog.open) {
      try { dialog.close(); } catch (e) { dialog.removeAttribute('open'); }
    }
  }

  function openDialog(opts, cb) {
    if (!opts || !opts.url) return;
    activeCb = cb || null;
    setHint('正在加载图片…');
    var img = new Image();
    img.onload = function () {
      var w = img.naturalWidth || img.width;
      var h = img.naturalHeight || img.height;
      workingCanvas = document.createElement('canvas');
      workingCanvas.width = w;
      workingCanvas.height = h;
      var c = workingCanvas.getContext('2d');
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, w, h);
      c.drawImage(img, 0, 0, w, h);
      resetPoints();
      mode = opts.mode === 'persp' ? 'persp' : 'crop';
      modeBtns.forEach(function (b) {
        var on = b.getAttribute('data-editor-mode') === mode;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      fitCanvas();
      setHint(mode === 'persp'
        ? '按「左上 → 右上 → 右下 → 左下」拖动四角，把文字区域拉正后点击应用。'
        : '拖动四个角调整裁剪范围；也可以切换到「透视校正」拖动四角校正倾斜拍摄。');
      if (typeof dialog.showModal === 'function') {
        try { dialog.showModal(); } catch (e) { dialog.setAttribute('open', ''); }
      } else {
        dialog.setAttribute('open', '');
      }
      draw();
    };
    img.onerror = function () {
      setHint('图片加载失败，请重新选择图片。');
    };
    img.src = opts.url;
  }

  modeBtns.forEach(function (b) {
    b.addEventListener('click', function () { setMode(b.getAttribute('data-editor-mode')); });
  });
  if (rotateLeftBtn) rotateLeftBtn.addEventListener('click', function () { rotate(-1); });
  if (rotateRightBtn) rotateRightBtn.addEventListener('click', function () { rotate(1); });
  if (resetBtn) resetBtn.addEventListener('click', function () { resetPoints(); draw(); });
  if (applyBtn) applyBtn.addEventListener('click', applyEdit);
  if (cancelBtn) cancelBtn.addEventListener('click', closeDialog);
  if (closeBtn) closeBtn.addEventListener('click', closeDialog);
  dialog.addEventListener('cancel', function (ev) {
    ev.preventDefault();
    closeDialog();
  });
  dialog.addEventListener('click', function (ev) {
    if (ev.target === dialog) closeDialog();
  });
  window.addEventListener('resize', function () {
    if (dialog.open && workingCanvas) { fitCanvas(); draw(); }
  });

  window.OcrEditor = {
    open: openDialog,
    close: closeDialog,
    isOpen: function () { return !!dialog.open; }
  };
})();
