/* OCR 页面 Service Worker：缓存 PP-OCR / ONNX Runtime 模型与静态资源，第二次打开更快 */
var CACHE_NAME = 'braille-ocr-v1';
var VENDOR_RE = /\/life\/js\/vendor\/(ppocr|ort)\/|\/life\/js\/vendor\/ocr-vendor\.js$/;
var STATIC_RE = /\/assets\/(css|js|data|img)\/|\/life\/(css|js)\//;

self.addEventListener('install', function (event) {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k.indexOf('braille-ocr-') === 0 && k !== CACHE_NAME) return caches.delete(k);
        return Promise.resolve();
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  /* 模型、WASM、OCR 适配器：缓存优先，命中后不再重复下载 */
  if (VENDOR_RE.test(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(function (cache) {
        return cache.match(req).then(function (hit) {
          if (hit) return hit;
          return fetch(req).then(function (res) {
            if (res && res.ok) {
              try { cache.put(req, res.clone()); } catch (e) {}
            }
            return res;
          });
        });
      })
    );
    return;
  }

  /* 静态 CSS/JS/数据/图片：网络优先，离线回退缓存，避免更新后继续用旧样式 */
  if (STATIC_RE.test(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(function (cache) {
        return fetch(req).then(function (res) {
          if (res && res.ok) {
            try { cache.put(req, res.clone()); } catch (e) {}
          }
          return res;
        }).catch(function () {
          return cache.match(req);
        });
      })
    );
    return;
  }

  /* 页面导航：网络优先，失败时回退缓存 */
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); }).catch(function () {});
        }
        return res;
      }).catch(function () {
        return caches.match(req).then(function (hit) { return hit || caches.match('/life/ocr.html'); });
      })
    );
  }
});
