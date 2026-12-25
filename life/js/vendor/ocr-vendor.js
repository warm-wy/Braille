/* 生活中的盲文 · 本地 PP-OCR 适配器
 * 在用户选图/拍照后由 ocr.html 自动动态注入；首屏不加载本文件。
 * 使用 onnxruntime-web + PP-OCRv6 检测/识别模型，完全在浏览器本地处理，不上传图片。
 */
(function (global) {
  'use strict';

  var ORT_DIR = 'js/vendor/ort/';
  var MODEL_DIR = 'js/vendor/ppocr/';
  var DET_URL = MODEL_DIR + 'PP-OCRv6_det_small.onnx';
  var REC_URL = MODEL_DIR + 'PP-OCRv6_rec_small.onnx';
  var DICT_URL = MODEL_DIR + 'ppocrv6_dict.txt';

  var state = {
    cancelled: false,
    detSession: null,
    recSession: null,
    dict: null,
    loading: null,
    xhrs: []
  };

  function detectSupport() {
    if (typeof global.Worker === 'undefined' || typeof global.WebAssembly === 'undefined') {
      return {
        ok: false,
        reason: '当前浏览器不支持 WebAssembly，无法运行本地 PP-OCR；请直接使用手动输入。'
      };
    }
    if (global.location && global.location.protocol === 'file:') {
      return {
        ok: false,
        reason: '当前页面无法加载本地识别模型；请通过网站地址打开本页后重试，或直接使用手动输入。'
      };
    }
    return { ok: true, reason: '' };
  }

  function absUrl(path) {
    try {
      return new URL(path, document.baseURI).href;
    } catch (e) {
      return path;
    }
  }

  function loadScriptOnce(src, marker) {
    return new Promise(function (resolve, reject) {
      var existing = document.querySelector('script[' + marker + ']');
      if (existing) {
        if (existing.getAttribute('data-loaded') === '1') { resolve(); return; }
        existing.addEventListener('load', function () { resolve(); });
        existing.addEventListener('error', function () { reject(new Error(src + ' 加载失败')); });
        return;
      }
      var script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.setAttribute(marker, '1');
      script.onload = function () {
        script.setAttribute('data-loaded', '1');
        resolve();
      };
      script.onerror = function () {
        if (script.parentNode) script.parentNode.removeChild(script);
        reject(new Error(src + ' 加载失败'));
      };
      document.head.appendChild(script);
    });
  }

  function ensureOrt() {
    if (global.ort && global.ort.InferenceSession) return Promise.resolve(global.ort);
    return loadScriptOnce(ORT_DIR + 'ort.min.js', 'data-life-ocr-ort').then(function () {
      if (!global.ort || !global.ort.InferenceSession) {
        throw new Error('ONNX Runtime 脚本已加载，但未提供推理接口。');
      }
      return global.ort;
    });
  }

  function configureOrt(ort) {
    try {
      if (ort.env && ort.env.wasm) {
        ort.env.wasm.wasmPaths = absUrl(ORT_DIR);
        ort.env.wasm.numThreads = 1;
        ort.env.wasm.simd = true;
      }
      if (ort.env) ort.env.logLevel = 'error';
    } catch (e) {}
  }

  function fetchBuffer(url, onProgress) {
    return new Promise(function (resolve, reject) {
      if (state.cancelled) { reject(new Error('已取消识别')); return; }
      var xhr = new XMLHttpRequest();
      state.xhrs.push(xhr);
      xhr.open('GET', url, true);
      xhr.responseType = 'arraybuffer';
      xhr.onprogress = function (e) {
        if (e && e.lengthComputable && typeof onProgress === 'function') {
          onProgress(e.loaded / e.total);
        }
      };
      xhr.onload = function () {
        var idx = state.xhrs.indexOf(xhr);
        if (idx >= 0) state.xhrs.splice(idx, 1);
        if (xhr.status >= 200 && xhr.status < 300 && xhr.response) {
          resolve(xhr.response);
        } else {
          reject(new Error('模型文件加载失败（' + xhr.status + '）：' + url));
        }
      };
      xhr.onerror = function () {
        var idx = state.xhrs.indexOf(xhr);
        if (idx >= 0) state.xhrs.splice(idx, 1);
        reject(new Error('模型文件加载失败：' + url));
      };
      xhr.onabort = function () {
        var idx = state.xhrs.indexOf(xhr);
        if (idx >= 0) state.xhrs.splice(idx, 1);
        reject(new Error('已取消识别'));
      };
      xhr.send();
    });
  }

  function loadDict() {
    if (state.dict) return Promise.resolve(state.dict);
    return fetch(DICT_URL).then(function (res) {
      if (!res.ok) throw new Error('字典加载失败（' + res.status + '）');
      return res.text();
    }).then(function (text) {
      var lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
      if (lines.length && lines[lines.length - 1] === '') lines.pop();
      state.dict = lines;
      return lines;
    });
  }

  function loadModels(ort, onProgress) {
    if (state.detSession && state.recSession && state.dict) {
      if (typeof onProgress === 'function') onProgress(1, '模型已就绪');
      return Promise.resolve({ det: state.detSession, rec: state.recSession, dict: state.dict });
    }
    if (state.loading) return state.loading;

    var progress = typeof onProgress === 'function' ? onProgress : function () {};
    state.loading = Promise.all([
      loadDict(),
      fetchBuffer(DET_URL, function (p) { progress(0.02 + p * 0.25, '正在加载检测模型'); }),
      fetchBuffer(REC_URL, function (p) { progress(0.30 + p * 0.45, '正在加载识别模型'); })
    ]).then(function (arr) {
      var dict = arr[0], detBuf = arr[1], recBuf = arr[2];
      if (state.cancelled) throw new Error('已取消识别');
      progress(0.78, '正在初始化检测模型');
      return ort.InferenceSession.create(detBuf, {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'all'
      }).then(function (det) {
        if (state.cancelled) throw new Error('已取消识别');
        progress(0.88, '正在初始化识别模型');
        return ort.InferenceSession.create(recBuf, {
          executionProviders: ['wasm'],
          graphOptimizationLevel: 'all'
        }).then(function (rec) {
          state.detSession = det;
          state.recSession = rec;
          state.dict = dict;
          state.loading = null;
          progress(1, '模型已就绪');
          return { det: det, rec: rec, dict: dict };
        });
      });
    }).catch(function (err) {
      state.loading = null;
      throw err;
    });
    return state.loading;
  }

  function blobToCanvas(blob) {
    return new Promise(function (resolve, reject) {
      function fromImage(img, revoke) {
        try {
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
          if (!w || !h) throw new Error('图片尺寸无效');
          var canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          var ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) throw new Error('当前浏览器不支持 Canvas');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          if (revoke) { try { URL.revokeObjectURL(revoke); } catch (e) {} }
          resolve({ canvas: canvas, ctx: ctx, width: w, height: h });
        } catch (err) {
          if (revoke) { try { URL.revokeObjectURL(revoke); } catch (e) {} }
          reject(err);
        }
      }
      if (typeof createImageBitmap === 'function') {
        createImageBitmap(blob).then(function (bmp) {
          fromImage(bmp, null);
          try { if (bmp.close) bmp.close(); } catch (e) {}
        }).catch(function () {
          var url = URL.createObjectURL(blob);
          var img = new Image();
          img.onload = function () { fromImage(img, url); };
          img.onerror = function () {
            try { URL.revokeObjectURL(url); } catch (e) {}
            reject(new Error('无法解码图片'));
          };
          img.src = url;
        });
      } else {
        var url = URL.createObjectURL(blob);
        var img = new Image();
        img.onload = function () { fromImage(img, url); };
        img.onerror = function () {
          try { URL.revokeObjectURL(url); } catch (e) {}
          reject(new Error('无法解码图片'));
        };
        img.src = url;
      }
    });
  }

  function resizeCanvas(srcCanvas, dstW, dstH) {
    var c = document.createElement('canvas');
    c.width = dstW;
    c.height = dstH;
    var ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, dstW, dstH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(srcCanvas, 0, 0, dstW, dstH);
    return c;
  }

  function roundTo32(v, min) {
    var n = Math.max(min || 32, Math.round(v / 32) * 32);
    return n;
  }

  function normalizeDet(canvas, mean, std) {
    var w = canvas.width, h = canvas.height;
    var ctx = canvas.getContext('2d', { willReadFrequently: true });
    var data = ctx.getImageData(0, 0, w, h).data;
    var size = w * h;
    var out = new Float32Array(size * 3);
    var rMean = mean[0], gMean = mean[1], bMean = mean[2];
    var rStd = std[0], gStd = std[1], bStd = std[2];
    for (var i = 0, p = 0; i < data.length; i += 4, p++) {
      out[p] = (data[i] / 255 - rMean) / rStd;
      out[size + p] = (data[i + 1] / 255 - gMean) / gStd;
      out[size * 2 + p] = (data[i + 2] / 255 - bMean) / bStd;
    }
    return out;
  }

  function normalizeRec(canvas) {
    var w = canvas.width, h = canvas.height;
    var ctx = canvas.getContext('2d', { willReadFrequently: true });
    var data = ctx.getImageData(0, 0, w, h).data;
    var size = w * h;
    var out = new Float32Array(size * 3);
    for (var i = 0, p = 0; i < data.length; i += 4, p++) {
      out[p] = data[i] / 127.5 - 1;
      out[size + p] = data[i + 1] / 127.5 - 1;
      out[size * 2 + p] = data[i + 2] / 127.5 - 1;
    }
    return out;
  }

  function findTextBoxes(prob, mapW, mapH, origW, origH, scaleX, scaleY) {
    var threshold = 0.3;
    var mask = new Uint8Array(mapW * mapH);
    for (var i = 0; i < mask.length; i++) mask[i] = prob[i] > threshold ? 1 : 0;
    var visited = new Uint8Array(mapW * mapH);
    var boxes = [];
    var stack = new Int32Array(mapW * mapH);
    var dirs = [-1, 1, -mapW, mapW, -mapW - 1, -mapW + 1, mapW - 1, mapW + 1];
    for (var start = 0; start < mask.length; start++) {
      if (!mask[start] || visited[start]) continue;
      var sp = 0;
      stack[sp++] = start;
      visited[start] = 1;
      var minX = mapW, maxX = 0, minY = mapH, maxY = 0, count = 0;
      while (sp > 0) {
        var idx = stack[--sp];
        var x = idx % mapW;
        var y = (idx - x) / mapW;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        count++;
        for (var d = 0; d < 8; d++) {
          var ni = idx + dirs[d];
          if (ni < 0 || ni >= mask.length) continue;
          if (d >= 2) {
            var nx = ni % mapW;
            if (Math.abs(nx - x) > 1) continue;
          }
          if (mask[ni] && !visited[ni]) {
            visited[ni] = 1;
            stack[sp++] = ni;
          }
        }
      }
      if (count < 6) continue;
      var bw = maxX - minX + 1;
      var bh = maxY - minY + 1;
      if (bw < 3 || bh < 3) continue;
      boxes.push({
        x0: minX * scaleX,
        y0: minY * scaleY,
        x1: (maxX + 1) * scaleX,
        y1: (maxY + 1) * scaleY,
        area: count
      });
    }
    // 将同一行的相邻文本块合并，避免一行被拆成多个片段
    boxes.sort(function (a, b) {
      var ay = (a.y0 + a.y1) / 2, by = (b.y0 + b.y1) / 2;
      if (Math.abs(ay - by) > Math.min(a.y1 - a.y0, b.y1 - b.y0) * 0.6) return ay - by;
      return a.x0 - b.x0;
    });
    var merged = [];
    boxes.forEach(function (b) {
      var m = null;
      for (var i = 0; i < merged.length; i++) {
        var c = merged[i];
        var overlapY = Math.min(c.y1, b.y1) - Math.max(c.y0, b.y0);
        var minH = Math.min(c.y1 - c.y0, b.y1 - b.y0);
        var gapX = Math.max(0, Math.max(c.x0, b.x0) - Math.min(c.x1, b.x1));
        if (overlapY > minH * 0.35 && gapX < Math.max(c.y1 - c.y0, b.y1 - b.y0) * 1.8) {
          m = c;
          break;
        }
      }
      if (m) {
        m.x0 = Math.min(m.x0, b.x0);
        m.y0 = Math.min(m.y0, b.y0);
        m.x1 = Math.max(m.x1, b.x1);
        m.y1 = Math.max(m.y1, b.y1);
      } else {
        merged.push({ x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 });
      }
    });
    merged.sort(function (a, b) {
      var ay = (a.y0 + a.y1) / 2, by = (b.y0 + b.y1) / 2;
      if (Math.abs(ay - by) > Math.min(a.y1 - a.y0, b.y1 - b.y0) * 0.6) return ay - by;
      return a.x0 - b.x0;
    });
    return merged.map(function (b) {
      var padX = Math.max(2, (b.x1 - b.x0) * 0.015);
      var padY = Math.max(2, (b.y1 - b.y0) * 0.12);
      return {
        x0: Math.max(0, Math.floor(b.x0 - padX)),
        y0: Math.max(0, Math.floor(b.y0 - padY)),
        x1: Math.min(origW, Math.ceil(b.x1 + padX)),
        y1: Math.min(origH, Math.ceil(b.y1 + padY))
      };
    }).filter(function (b) {
      return (b.x1 - b.x0) > 4 && (b.y1 - b.y0) > 4;
    });
  }

  function tokenProbAt(data, offset, classes, bestIdx) {
    var max = -Infinity;
    var sum = 0;
    for (var c = 0; c < classes; c++) {
      var v = data[offset + c];
      if (v > max) max = v;
      sum += v;
    }
    // 兼容模型直接输出 softmax 概率或输出 logits 两种情况
    if (max <= 1.0001 && sum <= 1.0001 && sum >= 0.5) {
      return Math.max(0, Math.min(1, data[offset + bestIdx]));
    }
    var denom = 0;
    for (var i = 0; i < classes; i++) denom += Math.exp(data[offset + i] - max);
    return denom > 0 ? 1 / denom : 0;
  }

  function ctcDecode(data, dims, dict, offset) {
    var steps = dims[1];
    var classes = dims[2];
    var chars = [];
    var probs = [];
    var prev = -1;
    for (var t = 0; t < steps; t++) {
      var off = t * classes;
      var best = 0;
      var bestVal = -Infinity;
      for (var c = 0; c < classes; c++) {
        var v = data[off + c];
        if (v > bestVal) { bestVal = v; best = c; }
      }
      if (best !== 0 && best !== prev) {
        var prob = tokenProbAt(data, off, classes, best);
        var chIdx = best - offset;
        if (chIdx >= 0 && chIdx < dict.length) {
          chars.push(dict[chIdx]);
          probs.push(prob);
        }
      }
      prev = best;
    }
    var text = chars.join('');
    var conf = probs.length ? probs.reduce(function (a, b) { return a + b; }, 0) / probs.length : 0;
    return { text: text, confidence: Math.round(conf * 1000) / 10 };
  }

  function cropForRec(srcCanvas, box) {
    var w = Math.max(1, box.x1 - box.x0);
    var h = Math.max(1, box.y1 - box.y0);
    var targetH = 48;
    var targetW = Math.max(16, Math.round(w * targetH / h));
    // 过长的行分段识别，避免单次输入过宽
    var maxW = 720;
    if (targetW <= maxW) {
      var c = document.createElement('canvas');
      c.width = targetW;
      c.height = targetH;
      var ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(srcCanvas, box.x0, box.y0, w, h, 0, 0, targetW, targetH);
      return [c];
    }
    var chunks = [];
    var overlap = Math.min(48, Math.floor(w * 0.08));
    var chunkW = Math.floor(maxW * h / targetH);
    var step = Math.max(1, chunkW - overlap);
    for (var sx = box.x0; sx < box.x1; sx += step) {
      var ex = Math.min(box.x1, sx + chunkW);
      if (ex - sx < 8) break;
      var cw = Math.max(16, Math.round((ex - sx) * targetH / h));
      var cc = document.createElement('canvas');
      cc.width = cw;
      cc.height = targetH;
      var cctx = cc.getContext('2d', { willReadFrequently: true });
      cctx.fillStyle = '#ffffff';
      cctx.fillRect(0, 0, cw, targetH);
      cctx.imageSmoothingEnabled = true;
      cctx.imageSmoothingQuality = 'high';
      cctx.drawImage(srcCanvas, sx, box.y0, ex - sx, h, 0, 0, cw, targetH);
      chunks.push(cc);
      if (ex >= box.x1) break;
    }
    return chunks.length ? chunks : [];
  }

  function recognize(blob, options) {
    options = options || {};
    var support = detectSupport();
    if (!support.ok) return Promise.reject(new Error(support.reason));
    var onProgress = typeof options.onProgress === 'function' ? options.onProgress : function () {};
    state.cancelled = false;
    state.xhrs = [];
    var ort = null;

    return ensureOrt().then(function (o) {
      ort = o;
      configureOrt(ort);
      return loadModels(ort, function (p, label) {
        onProgress(p, label || '正在加载本地 PP-OCR 模型');
      });
    }).then(function (models) {
      if (state.cancelled) throw new Error('已取消识别');
      onProgress(0.9, '正在检测文字区域');
      return blobToCanvas(blob).then(function (img) {
        if (state.cancelled) throw new Error('已取消识别');
        var origW = img.width, origH = img.height;
        var maxSide = 1280;
        var scale = Math.min(1, maxSide / Math.max(origW, origH));
        var detW = roundTo32(Math.max(32, origW * scale), 32);
        var detH = roundTo32(Math.max(32, origH * scale), 32);
        var detCanvas = resizeCanvas(img.canvas, detW, detH);
        var detInput = normalizeDet(detCanvas, [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]);
        var detTensor = new ort.Tensor('float32', detInput, [1, 3, detH, detW]);
        return models.det.run({ x: detTensor }).then(function (detOut) {
          if (state.cancelled) throw new Error('已取消识别');
          var outName = models.det.outputNames[0];
          var out = detOut[outName];
          var dims = out.dims;
          var mapH = dims[dims.length - 2];
          var mapW = dims[dims.length - 1];
          var prob = out.data;
          if (prob.length !== mapW * mapH) {
            throw new Error('检测模型输出尺寸异常');
          }
          var boxes = findTextBoxes(prob, mapW, mapH, origW, origH, origW / mapW, origH / mapH);
          if (!boxes.length) {
            // 没检测到文本区域时，直接对整图做一次识别作为兜底
            boxes = [{ x0: 0, y0: 0, x1: origW, y1: origH }];
          }
          var lineResults = [];
          var queue = [];
          var lineGroups = [];
          boxes.forEach(function (box, idx) {
            lineGroups[idx] = { texts: [], confs: [], box: box };
            cropForRec(img.canvas, box).forEach(function (cropCanvas, chunkIdx) {
              queue.push({ box: box, canvas: cropCanvas, order: idx, chunk: chunkIdx });
            });
          });
          function mergeChunkTexts(texts) {
            var out = '';
            texts.forEach(function (t) {
              t = String(t || '');
              if (!t) return;
              if (!out) { out = t; return; }
              var maxOverlap = Math.min(out.length, t.length, 12);
              var overlap = 0;
              for (var k = maxOverlap; k >= 1; k--) {
                if (out.slice(-k) === t.slice(0, k)) { overlap = k; break; }
              }
              out += t.slice(overlap);
            });
            return out;
          }
          function next(i) {
            if (i >= queue.length) return Promise.resolve();
            if (state.cancelled) return Promise.reject(new Error('已取消识别'));
            var item = queue[i];
            var recInput = normalizeRec(item.canvas);
            var recTensor = new ort.Tensor('float32', recInput, [1, 3, item.canvas.height, item.canvas.width]);
            return models.rec.run({ x: recTensor }).then(function (recOut) {
              if (state.cancelled) throw new Error('已取消识别');
              var recName = models.rec.outputNames[0];
              var recData = recOut[recName];
              var dims2 = recData.dims;
              var classes = dims2[dims2.length - 1];
              var steps = dims2[dims2.length - 2];
              var offset = classes > models.dict.length ? 1 : 0;
              var decoded = ctcDecode(recData.data, [1, steps, classes], models.dict, offset);
              if (decoded.text) {
                var g = lineGroups[item.order];
                if (g) {
                  g.texts[item.chunk] = decoded.text;
                  g.confs[item.chunk] = decoded.confidence;
                }
              }
              onProgress(0.92 + 0.08 * ((i + 1) / queue.length), '正在识别文字 ' + (i + 1) + '/' + queue.length);
              return next(i + 1);
            });
          }
          return next(0).then(function () {
            lineGroups.forEach(function (g) {
              if (!g || !g.texts || !g.texts.length) return;
              var texts = [];
              var confs = [];
              for (var k = 0; k < g.texts.length; k++) {
                if (g.texts[k]) { texts.push(g.texts[k]); confs.push(g.confs[k] || 0); }
              }
              if (!texts.length) return;
              var mergedText = mergeChunkTexts(texts);
              var conf = confs.reduce(function (a, b) { return a + b; }, 0) / confs.length;
              if (mergedText && conf >= 30) {
                lineResults.push({
                  text: mergedText,
                  confidence: Math.round(conf * 10) / 10,
                  box: g.box
                });
              }
            });
            lineResults.sort(function (a, b) {
              var ay = (a.box.y0 + a.box.y1) / 2, by = (b.box.y0 + b.box.y1) / 2;
              if (Math.abs(ay - by) > Math.min(a.box.y1 - a.box.y0, b.box.y1 - b.box.y0) * 0.6) return ay - by;
              return a.box.x0 - b.box.x0;
            });
            var text = lineResults.map(function (l) { return l.text; }).join('\n');
            var totalChars = 0;
            var confSum = 0;
            lineResults.forEach(function (l) {
              var n = Math.max(1, l.text.length);
              totalChars += n;
              confSum += l.confidence * n;
            });
            var confidence = totalChars ? Math.round(confSum / totalChars * 10) / 10 : null;
            return {
              text: text,
              confidence: confidence,
              retried: false,
              lines: lineResults
            };
          });
        });
      });
    });
  }

  function cancel() {
    state.cancelled = true;
    state.xhrs.slice().forEach(function (xhr) {
      try { xhr.abort(); } catch (e) {}
    });
    state.xhrs = [];
  }

  var support = detectSupport();
  global.LifeOcrVendor = {
    name: 'life-ocr-ppocr',
    available: support.ok,
    reason: support.reason,
    recognize: recognize,
    cancel: cancel,
    support: detectSupport
  };
})(typeof window !== 'undefined' ? window : this);
