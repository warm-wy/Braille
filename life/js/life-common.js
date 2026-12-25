/* 生活中的盲文 · 公共脚本
   依赖全局 UI（ui.js）；仅使用原生 JS，无构建、无外部依赖。 */
(function (global) {
  'use strict';

  var PREFIX = 'brailleLife.';
  var VERSION = '.v1';
  var TOAST_MS = 2500;

  var dialogTriggers = typeof WeakMap === 'function' ? new WeakMap() : null;
  var toastTimer = null;
  var toastNode = null;
  var initialized = false;

  /* ---------- 存储：统一 brailleLife.<name>.v1 ---------- */
  function storageKey(name) {
    var key = String(name == null ? '' : name);
    if (key.indexOf(PREFIX) === 0) key = key.slice(PREFIX.length);
    if (key.slice(-VERSION.length) === VERSION) key = key.slice(0, -VERSION.length);
    return PREFIX + key + VERSION;
  }

  function storeGet(name, fallback) {
    try {
      var raw = global.localStorage.getItem(storageKey(name));
      if (raw === null) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function storeSet(name, value) {
    try {
      var raw = JSON.stringify(value);
      if (raw === undefined) return false;
      global.localStorage.setItem(storageKey(name), raw);
      return true;
    } catch (e) {
      return false;
    }
  }

  function storeRemove(name) {
    try {
      global.localStorage.removeItem(storageKey(name));
      return true;
    } catch (e) {
      return false;
    }
  }

  var store = {
    key: storageKey,
    get: storeGet,
    set: storeSet,
    remove: storeRemove
  };

  /* ---------- 弹层：原生 <dialog> ---------- */
  function isVisibleFocusable(el) {
    if (!el || el.hasAttribute('hidden')) return false;
    if (el.getAttribute('aria-hidden') === 'true') return false;
    if (el.disabled) return false;
    var style = global.getComputedStyle ? global.getComputedStyle(el) : null;
    if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
    return true;
  }

  function focusableIn(root) {
    if (!root || !global.UI) return [];
    var selector = [
      'a[href]',
      'area[href]',
      'button:not([disabled])',
      'input:not([disabled]):not([type="hidden"])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      'iframe',
      'object',
      'embed',
      '[tabindex]:not([tabindex="-1"])',
      '[contenteditable="true"]'
    ].join(',');
    return global.UI.$$(selector, root).filter(isVisibleFocusable);
  }

  function getTrigger(dialog) {
    if (dialogTriggers) return dialogTriggers.get(dialog);
    return dialog._lifeTrigger || null;
  }

  function setTrigger(dialog, trigger) {
    if (dialogTriggers) dialogTriggers.set(dialog, trigger);
    else dialog._lifeTrigger = trigger;
  }

  function restoreFocus(dialog) {
    var trigger = getTrigger(dialog);
    if (trigger && typeof trigger.focus === 'function' && document.documentElement.contains(trigger)) {
      try { trigger.focus(); } catch (e) {}
    }
  }

  function cleanupFallback(dialog) {
    if (dialog && dialog._lifeFallbackEsc) {
      dialog.removeEventListener('keydown', dialog._lifeFallbackEsc);
      dialog._lifeFallbackEsc = null;
    }
  }

  function bindDialog(dialog) {
    if (!dialog || dialog._lifeDialogBound) return;
    dialog._lifeDialogBound = true;
    dialog.addEventListener('close', function () {
      cleanupFallback(dialog);
      restoreFocus(dialog);
    });
  }

  function openDialog(dialogEl, triggerEl) {
    if (!dialogEl) return null;
    bindDialog(dialogEl);

    var trigger = triggerEl || document.activeElement || null;
    setTrigger(dialogEl, trigger);

    if (!dialogEl.open) {
      var shown = false;
      if (typeof dialogEl.showModal === 'function') {
        try {
          dialogEl.showModal();
          shown = true;
        } catch (e) {
          shown = false;
        }
      }
      if (!shown) {
        dialogEl.setAttribute('open', '');
        if (!dialogEl.hasAttribute('tabindex')) dialogEl.setAttribute('tabindex', '-1');
        if (!dialogEl._lifeFallbackEsc) {
          dialogEl._lifeFallbackEsc = function (ev) {
            if (ev.key === 'Escape') {
              ev.preventDefault();
              closeDialog(dialogEl);
            }
          };
          dialogEl.addEventListener('keydown', dialogEl._lifeFallbackEsc);
        }
      }
    }

    var first = focusableIn(dialogEl)[0];
    if (first) {
      try { first.focus(); } catch (e) {}
    } else {
      if (!dialogEl.hasAttribute('tabindex')) dialogEl.setAttribute('tabindex', '-1');
      try { dialogEl.focus(); } catch (e) {}
    }
    return dialogEl;
  }

  function closeDialog(dialogEl) {
    if (!dialogEl) return false;
    var wasOpen = !!dialogEl.open || dialogEl.hasAttribute('open');
    try {
      if (typeof dialogEl.close === 'function' && dialogEl.open) dialogEl.close();
      else dialogEl.removeAttribute('open');
    } catch (e) {
      try { dialogEl.removeAttribute('open'); } catch (e2) {}
    }
    cleanupFallback(dialogEl);
    restoreFocus(dialogEl);
    return wasOpen;
  }

  /* ---------- Toast ---------- */
  function getToastRegion() {
    var region = global.UI.$('.life-toast-region', document);
    if (!region) {
      region = global.UI.el('div', 'life-toast-region');
      (document.body || document.documentElement).appendChild(region);
    }
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    region.setAttribute('aria-atomic', 'true');
    return region;
  }

  function toast(message, type) {
    if (!global.UI) return null;
    var region = getToastRegion();
    if (toastNode && toastNode.parentNode) toastNode.parentNode.removeChild(toastNode);
    if (toastTimer) {
      global.clearTimeout(toastTimer);
      toastTimer = null;
    }
    var kind = type ? String(type).replace(/[^a-z0-9_-]/gi, '') : '';
    toastNode = global.UI.el('div', 'life-toast' + (kind ? ' ' + kind : ''));
    toastNode.textContent = message == null ? '' : String(message);
    region.appendChild(toastNode);
    toastTimer = global.setTimeout(function () {
      if (toastNode && toastNode.parentNode) toastNode.parentNode.removeChild(toastNode);
      toastNode = null;
      toastTimer = null;
    }, TOAST_MS);
    return toastNode;
  }

  /* ---------- 跳转主内容 ---------- */
  function ensureSkipLink() {
    if (!global.UI || !document.body) return null;
    var link = global.UI.$('.life-skip', document);
    if (!link) {
      link = global.UI.el('a', 'life-skip');
      link.setAttribute('href', '#main');
      link.textContent = '跳到主内容';
      document.body.insertBefore(link, document.body.firstChild);
    } else {
      if (!link.getAttribute('href')) link.setAttribute('href', '#main');
      if (!String(link.textContent || '').trim()) link.textContent = '跳到主内容';
      if (document.body.firstElementChild !== link) {
        document.body.insertBefore(link, document.body.firstChild);
      }
    }
    if (!document.getElementById('main')) {
      var main = global.UI.$('main', document);
      if (main) main.id = 'main';
    }
    return link;
  }

  /* ---------- 当前页高亮 ---------- */
  function pageKey(pathname) {
    var value = String(pathname || '').replace(/\\/g, '/');
    try { value = decodeURIComponent(value); } catch (e) {}
    value = value.replace(/\/+$/, '');
    var parts = value.split('/');
    var last = parts[parts.length - 1] || 'index.html';
    return last.toLowerCase();
  }

  function highlightNav() {
    if (!global.UI) return;
    var links = global.UI.$$('.life-subnav a[href], .learn-subnav a[href]', document);
    if (!links.length) return;

    var here = global.location ? global.location.pathname : '';
    var hereDecoded = here;
    try { hereDecoded = decodeURIComponent(here); } catch (e) {}

    links.forEach(function (a) {
      a.classList.remove('on');
      a.removeAttribute('aria-current');

      var href = a.getAttribute('href');
      if (!href || href.charAt(0) === '#') return;

      var url;
      try {
        url = new URL(href, global.location.href);
      } catch (e) {
        return;
      }
      if (url.origin !== global.location.origin) return;

      var target = url.pathname;
      var targetDecoded = target;
      try { targetDecoded = decodeURIComponent(target); } catch (e) {}

      var matched = target === here ||
        targetDecoded === hereDecoded ||
        pageKey(targetDecoded) === pageKey(hereDecoded);

      if (matched) {
        a.classList.add('on');
        a.setAttribute('aria-current', 'page');
      }
    });
  }

  /* ---------- 初始化 ---------- */
  function init() {
    if (initialized) return;
    if (!global.UI) return;
    initialized = true;
    ensureSkipLink();
    highlightNav();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.LifeCommon = {
    PREFIX: PREFIX,
    VERSION: VERSION,
    TOAST_MS: TOAST_MS,
    key: storageKey,
    get: storeGet,
    set: storeSet,
    remove: storeRemove,
    store: store,
    openDialog: openDialog,
    closeDialog: closeDialog,
    toast: toast,
    ensureSkipLink: ensureSkipLink,
    highlightNav: highlightNav,
    init: init
  };

  /* 兼容直接调用；页面脚本也可使用 LifeCommon.openDialog / closeDialog */
  if (typeof global.openDialog !== 'function') global.openDialog = openDialog;
  if (typeof global.closeDialog !== 'function') global.closeDialog = closeDialog;
})(this);
