/* 本地版轻论坛：账号、点赞、评论、发布图鉴均保存在当前浏览器 */
(function () {
  'use strict';

  var STORAGE_KEY = 'braille_life_forum_v1';
  var DB_NAME = 'braille_life_forum_images';
  var STORE_NAME = 'images';
  var CURRENT_USER_ID = 'local_me';
  var MOCK_USERS = [
    { id: 'mock_lin', name: '林晓', color: '#b05f2d' },
    { id: 'mock_he', name: '阿禾', color: '#2f7d5d' },
    { id: 'mock_man', name: '小满', color: '#1f4a5c' },
    { id: 'mock_mo', name: '陈默', color: '#7a5c9e' },
    { id: 'mock_zhou', name: '周舟', color: '#9b4d20' },
    { id: 'mock_gu', name: '顾南', color: '#3f6f8f' },
    { id: 'mock_xu', name: '许宁', color: '#6b7a3a' },
    { id: 'mock_su', name: '苏禾', color: '#8a5a6b' },
    { id: 'mock_ye', name: '叶青', color: '#2f7d5d' },
    { id: 'mock_tang', name: '唐果', color: '#3f6f8f' },
    { id: 'mock_lu', name: '陆遥', color: '#1f4a5c' },
    { id: 'mock_shen', name: '沈知', color: '#7a5c9e' }
  ];
  var AVATAR_COLORS = ['#b05f2d', '#2f7d5d', '#1f4a5c', '#7a5c9e', '#9b4d20', '#3f6f8f', '#6b7a3a', '#8a5a6b'];

  var state = null;
  var dbPromise = null;

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function uid(prefix) {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function seedState() {
    var now = Date.now();
    var H = 3600 * 1000;
    var comments = [
      { id: 'seed_c1', targetId: 'cat:elevator', authorId: 'mock_lin', authorName: '林晓', authorColor: '#b05f2d', text: '机场那组电梯标识很实用，出口和登机口都写得很清楚。', createdAt: now - 3 * H },
      { id: 'seed_c2', targetId: 'cat:elevator', authorId: 'mock_he', authorName: '阿禾', authorColor: '#2f7d5d', text: '原来上下行按钮写错也会让人摸反，学到了。', createdAt: now - 2.2 * H },
      { id: 'seed_c3', targetId: 'cat:stairs', authorId: 'mock_man', authorName: '小满', authorColor: '#1f4a5c', text: '空方这个细节太容易忽略了，排版时真的要留意。', createdAt: now - 4 * H },
      { id: 'seed_c4', targetId: 'cat:guide', authorId: 'mock_mo', authorName: '陈默', authorColor: '#7a5c9e', text: '盲道不是盲文，这点以前经常有人搞混。', createdAt: now - 5 * H },
      { id: 'seed_c5', targetId: 'cat:sanitary', authorId: 'mock_lin', authorName: '林晓', authorColor: '#b05f2d', text: '日用品包装上有盲文真的很方便。', createdAt: now - 7 * H },
      { id: 'seed_c6', targetId: 'cat:medicine', authorId: 'mock_he', authorName: '阿禾', authorColor: '#2f7d5d', text: '药品包装如果能普及盲文，会安全很多。', createdAt: now - 9 * H },
      { id: 'seed_c7', targetId: 'cat:map', authorId: 'mock_man', authorName: '小满', authorColor: '#1f4a5c', text: '南外滩那张明盲导视图信息很全。', createdAt: now - 11 * H },
      { id: 'seed_c8', targetId: 'cat:restroom', authorId: 'mock_mo', authorName: '陈默', authorColor: '#7a5c9e', text: '卫生间的触摸平面图对独立出行很友好。', createdAt: now - 13 * H },
      { id: 'seed_c9', targetId: 'cat:bus', authorId: 'mock_lin', authorName: '林晓', authorColor: '#b05f2d', text: 'STOP 那个英文盲文很直观。', createdAt: now - 15 * H },
      { id: 'seed_c10', targetId: 'cat:train', authorId: 'mock_he', authorName: '阿禾', authorColor: '#2f7d5d', text: '高铁车厢平面图连开水器和卫生间都标了。', createdAt: now - 18 * H },
      { id: 'seed_c11', targetId: 'post:post_p_lin', authorId: 'mock_he', authorName: '阿禾', authorColor: '#2f7d5d', text: '登机口和休息室都有，信息量很足。', createdAt: now - 1.5 * H },
      { id: 'seed_c12', targetId: 'post:post_p_man', authorId: 'mock_mo', authorName: '陈默', authorColor: '#7a5c9e', text: '后海站厅这个细节不错。', createdAt: now - 2.5 * H },
      { id: 'seed_c13', targetId: 'post:post_p_mo', authorId: 'mock_lin', authorName: '林晓', authorColor: '#b05f2d', text: '科普图很清楚，终于分清了。', createdAt: now - 4.5 * H },
      { id: 'seed_c14', targetId: 'cat:bus', authorId: 'mock_zhou', authorName: '周舟', authorColor: '#9b4d20', text: '站牌边缘的触觉标识很实用，等车时摸一下就能确认线路。', createdAt: now - 6 * H },
      { id: 'seed_c15', targetId: 'cat:sanitary', authorId: 'mock_xu', authorName: '许宁', authorColor: '#6b7a3a', text: '包装上直接有盲文，日常分辨起来方便很多。', createdAt: now - 8 * H },
      { id: 'seed_c16', targetId: 'cat:restroom', authorId: 'mock_su', authorName: '苏禾', authorColor: '#8a5a6b', text: '触摸平面图把洗手台和隔间位置都标出来了，细节很到位。', createdAt: now - 10 * H },
      { id: 'seed_c17', targetId: 'cat:map', authorId: 'mock_gu', authorName: '顾南', authorColor: '#3f6f8f', text: '地图上的盲文和凸起路线配合起来，比单纯看文字更直观。', createdAt: now - 12 * H },
      { id: 'seed_c18', targetId: 'cat:stairs', authorId: 'mock_ye', authorName: '叶青', authorColor: '#2f7d5d', text: '楼梯扶手的提示很及时，拐角处如果能再多一处会更好。', createdAt: now - 14 * H },
      { id: 'seed_c19', targetId: 'cat:elevator', authorId: 'mock_tang', authorName: '唐果', authorColor: '#3f6f8f', text: '电梯按钮的盲文位置很规整，摸起来很容易分辨。', createdAt: now - 16 * H },
      { id: 'seed_c20', targetId: 'cat:medicine', authorId: 'mock_lu', authorName: '陆遥', authorColor: '#1f4a5c', text: '药盒上有盲文能减少拿错药的情况，希望更多药品跟进。', createdAt: now - 20 * H },
      { id: 'seed_c21', targetId: 'cat:train', authorId: 'mock_shen', authorName: '沈知', authorColor: '#7a5c9e', text: '高铁车厢平面图信息很全，连相邻车厢方向都标了。', createdAt: now - 22 * H }
    ];
    var posts = [
      {
        id: 'post_p_lin', authorId: 'mock_lin', authorName: '林晓', authorColor: '#b05f2d',
        title: '机场电梯里的盲文标识', categoryId: 'elevator', categoryName: '电梯',
        intro: '在机场拍到的一组电梯标识，出口、登机口和开关门都有盲文，配合触摸很直观。',
        images: ['url:img/real/elevator/5d1e8f275a2429ee405991595d11f58f.jpg', 'url:img/real/elevator/1676e43c49b67f9b2507bd67b65fb35f.jpg'],
        createdAt: now - 1.2 * H
      },
      {
        id: 'post_p_man', authorId: 'mock_man', authorName: '小满', authorColor: '#1f4a5c',
        title: '地铁扶手上的盲文提示', categoryId: 'stairs', categoryName: '楼梯',
        intro: '扶手上有 L1/L3 后海站厅的丝印和盲文，顺着扶手摸过去就能确认方向。',
        images: ['url:img/real/stairs/2b75265135db3f0db0b8935c52bbd06e.jpg'],
        createdAt: now - 2.1 * H
      },
      {
        id: 'post_p_mo', authorId: 'mock_mo', authorName: '陈默', authorColor: '#7a5c9e',
        title: '第一次认真看盲道', categoryId: 'guide', categoryName: '盲道',
        intro: '原来条形和圆点分工不一样，一个负责引路，一个负责提醒停步和转弯。',
        images: ['url:img/real/guide/40f7eae97cd90195489a6b3a21c28637.jpg'],
        createdAt: now - 3.8 * H
      }
    ];
    return {
      version: 2,
      user: { id: CURRENT_USER_ID, name: '访客', color: '#b5762f', gender: '', age: '', avatar: '' },
      liked: [],
      favorites: [],
      likes: {
        'cat:bus': 3, 'cat:sanitary': 2, 'cat:restroom': 4, 'cat:map': 5,
        'cat:stairs': 4, 'cat:elevator': 6, 'cat:guide': 8, 'cat:medicine': 3, 'cat:train': 3,
        'post:post_p_lin': 5, 'post:post_p_man': 3, 'post:post_p_mo': 6
      },
      comments: comments,
      posts: posts
    };
  }

  function migrateState(parsed) {
    var seeded = seedState();
    if (!parsed.user) parsed.user = seeded.user;
    ['gender', 'age', 'avatar'].forEach(function (k) {
      if (parsed.user[k] == null) parsed.user[k] = '';
    });
    if (!parsed.user.color || parsed.user.color === '#c64a2c' || parsed.user.color === '#2f6470') parsed.user.color = '#b5762f';
    if (!Array.isArray(parsed.liked)) parsed.liked = [];
    if (!Array.isArray(parsed.favorites)) parsed.favorites = [];
    parsed.likes = parsed.likes || {};
    if (!Array.isArray(parsed.comments)) parsed.comments = [];
    if (!Array.isArray(parsed.posts)) parsed.posts = [];
    if (parsed.version !== 2) {
      seeded.comments.forEach(function (c) {
        if (!parsed.comments.some(function (x) { return x.id === c.id; })) parsed.comments.push(c);
      });
      seeded.posts.forEach(function (p) {
        if (!parsed.posts.some(function (x) { return x.id === p.id; })) parsed.posts.push(p);
      });
      Object.keys(seeded.likes).forEach(function (k) {
        if (parsed.likes[k] == null) parsed.likes[k] = seeded.likes[k];
      });
      parsed.version = 2;
    }
    saveState(parsed);
    return parsed;
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.user && Array.isArray(parsed.comments) && Array.isArray(parsed.posts)) {
          return migrateState(parsed);
        }
      }
    } catch (e) {}
    var seeded = seedState();
    saveState(seeded);
    return seeded;
  }

  function saveState(s) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s || state)); } catch (e) {}
  }

  function init() {
    if (!state) state = loadState();
    return api;
  }

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('浏览器不支持 IndexedDB')); return; }
      var req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('IndexedDB 打开失败')); };
    });
    return dbPromise;
  }

  function putImage(id, dataUrl) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(dataUrl, id);
        tx.oncomplete = function () { resolve(id); };
        tx.onerror = function () { reject(tx.error || new Error('图片保存失败')); };
      });
    });
  }

  function getImage(id) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE_NAME, 'readonly');
        var req = tx.objectStore(STORE_NAME).get(id);
        req.onsuccess = function () { resolve(req.result || ''); };
        req.onerror = function () { reject(req.error || new Error('图片读取失败')); };
      });
    });
  }

  function deleteImage(id) {
    return openDB().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { resolve(); };
      });
    });
  }

  function clearImages() {
    return openDB().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { resolve(); };
      });
    }).catch(function () {});
  }

  function getUser() { return state.user; }

  function updateUser(patch) {
    patch = patch || {};
    if (patch.name != null) {
      var name = String(patch.name).trim().slice(0, 16);
      if (name) state.user.name = name;
    }
    if (patch.color) state.user.color = patch.color;
    if (patch.gender != null) state.user.gender = String(patch.gender).slice(0, 10);
    if (patch.age != null) state.user.age = String(patch.age).replace(/[^0-9]/g, '').slice(0, 3);
    if (patch.avatar != null) state.user.avatar = String(patch.avatar);
    state.comments.forEach(function (c) {
      if (c.authorId === state.user.id) { c.authorName = state.user.name; c.authorColor = state.user.color; }
    });
    state.posts.forEach(function (p) {
      if (p.authorId === state.user.id) { p.authorName = state.user.name; p.authorColor = state.user.color; }
    });
    saveState();
    return state.user;
  }

  function isLiked(targetId) { return state.liked.indexOf(targetId) !== -1; }
  function getLikeCount(targetId) { return state.likes[targetId] || 0; }

  function toggleLike(targetId) {
    var idx = state.liked.indexOf(targetId);
    var count = state.likes[targetId] || 0;
    if (idx === -1) {
      state.liked.push(targetId);
      count += 1;
    } else {
      state.liked.splice(idx, 1);
      count = Math.max(0, count - 1);
    }
    state.likes[targetId] = count;
    saveState();
    return { liked: idx === -1, count: count };
  }

  function isFavorite(targetId) {
    return (state.favorites || []).indexOf(targetId) !== -1;
  }
  function toggleFavorite(targetId) {
    if (!Array.isArray(state.favorites)) state.favorites = [];
    var idx = state.favorites.indexOf(targetId);
    if (idx === -1) state.favorites.push(targetId);
    else state.favorites.splice(idx, 1);
    saveState();
    return idx === -1;
  }
  function getMyFavorites() {
    return (state.favorites || []).map(function (id) {
      return { targetId: id, title: getTargetTitle(id), count: getLikeCount(id) };
    });
  }

  function getComments(targetId) {
    return state.comments.filter(function (c) { return c.targetId === targetId; })
      .sort(function (a, b) { return b.createdAt - a.createdAt; });
  }

  function getCommentCount(targetId) { return getComments(targetId).length; }

  function addComment(targetId, text) {
    var t = String(text || '').trim();
    if (!t) return { ok: false, error: '评论内容不能为空' };
    if (t.length > 300) t = t.slice(0, 300);
    var c = {
      id: uid('c'), targetId: targetId,
      authorId: state.user.id, authorName: state.user.name, authorColor: state.user.color,
      text: t, createdAt: Date.now()
    };
    state.comments.push(c);
    saveState();
    return { ok: true, comment: c };
  }

  function deleteComment(id) {
    var idx = state.comments.findIndex(function (c) { return c.id === id; });
    if (idx === -1) return false;
    if (state.comments[idx].authorId !== state.user.id) return false;
    state.comments.splice(idx, 1);
    saveState();
    return true;
  }

  function getPosts() {
    return state.posts.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
  }

  function getPost(id) {
    return state.posts.find(function (p) { return p.id === id; }) || null;
  }

  function compressImage(file, maxSide, quality) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\//.test(file.type)) { reject(new Error('不是图片文件')); return; }
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('图片读取失败')); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('图片解析失败')); };
        img.onload = function () {
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
          var m = Math.max(w, h);
          var limit = maxSide || 1400;
          if (m > limit) { w = Math.round(w * limit / m); h = Math.round(h * limit / m); }
          var canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          try {
            resolve(canvas.toDataURL('image/jpeg', quality || 0.82));
          } catch (e) { reject(new Error('图片压缩失败')); }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function createPost(data) {
    var title = String((data && data.title) || '').trim().slice(0, 40);
    var intro = String((data && data.intro) || '').trim().slice(0, 400);
    var categoryId = (data && data.categoryId) || 'other';
    var categoryName = (data && data.categoryName) || '其他';
    var imgs = (data && data.images) || [];
    if (!title) return Promise.reject(new Error('请填写标题'));
    if (!imgs.length) return Promise.reject(new Error('请至少选择一张图片'));
    var id = uid('post');
    var refs = [];
    var chain = Promise.resolve();
    imgs.slice(0, 9).forEach(function (dataUrl, i) {
      chain = chain.then(function () {
        var imgId = id + '_img_' + i;
        return putImage(imgId, dataUrl).then(function () { refs.push('idb:' + imgId); });
      });
    });
    return chain.then(function () {
      var post = {
        id: id,
        authorId: state.user.id, authorName: state.user.name, authorColor: state.user.color,
        title: title, categoryId: categoryId, categoryName: categoryName,
        intro: intro, images: refs, createdAt: Date.now()
      };
      state.posts.push(post);
      saveState();
      return post;
    });
  }

  function deletePost(id) {
    var idx = state.posts.findIndex(function (p) { return p.id === id; });
    if (idx === -1) return Promise.resolve(false);
    var post = state.posts[idx];
    if (post.authorId !== state.user.id) return Promise.resolve(false);
    state.posts.splice(idx, 1);
    saveState();
    var dels = post.images.map(function (ref) {
      if (ref.indexOf('idb:') === 0) return deleteImage(ref.slice(4));
      return Promise.resolve();
    });
    return Promise.all(dels).then(function () { return true; });
  }

  function resolvePostImages(post) {
    var refs = (post && post.images) || [];
    return Promise.all(refs.map(function (ref) {
      if (ref.indexOf('url:') === 0) return Promise.resolve(ref.slice(4));
      if (ref.indexOf('idb:') === 0) {
        return getImage(ref.slice(4)).catch(function () { return ''; });
      }
      return Promise.resolve(ref);
    }));
  }

  function getTargetTitle(targetId) {
    if (targetId.indexOf('cat:') === 0) {
      var cid = targetId.slice(4);
      var cats = (window.GALLERY_DATA && window.GALLERY_DATA.categories) || [];
      var cat = cats.find(function (c) { return c.id === cid; });
      return cat ? cat.name : cid;
    }
    if (targetId.indexOf('post:') === 0) {
      var pid = targetId.slice(5);
      var p = getPost(pid) || getPost(targetId);
      return p ? p.title : '发布的图鉴';
    }
    return targetId;
  }

  function getMyStats() {
    var uidNow = state.user.id;
    return {
      likes: state.liked.length,
      favorites: (state.favorites || []).length,
      comments: state.comments.filter(function (c) { return c.authorId === uidNow; }).length,
      posts: state.posts.filter(function (p) { return p.authorId === uidNow; }).length
    };
  }

  function getMyComments() {
    return state.comments.filter(function (c) { return c.authorId === state.user.id; })
      .sort(function (a, b) { return b.createdAt - a.createdAt; });
  }

  function getMyPosts() {
    return getPosts().filter(function (p) { return p.authorId === state.user.id; });
  }

  function getMyLikes() {
    return state.liked.slice().map(function (id) {
      return { targetId: id, title: getTargetTitle(id), count: getLikeCount(id) };
    });
  }

  function resetDemo() {
    localStorage.removeItem(STORAGE_KEY);
    state = seedState();
    saveState();
    return clearImages().then(function () { return true; });
  }

  function formatTime(ts) {
    var diff = Date.now() - ts;
    if (diff < 60 * 1000) return '刚刚';
    if (diff < 3600 * 1000) return Math.floor(diff / 60000) + ' 分钟前';
    if (diff < 24 * 3600 * 1000) return Math.floor(diff / 3600000) + ' 小时前';
    var d = new Date(ts);
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + mm + '-' + dd;
  }

  function socialHTML(targetId) {
    var user = state.user;
    var liked = isLiked(targetId);
    var count = getLikeCount(targetId);
    var comments = getComments(targetId);
    var list = comments.length ? comments.map(function (c) {
      var own = c.authorId === user.id;
      return '<div class="forum-comment">' +
        '<span class="forum-avatar forum-avatar-sm" style="background:' + esc(c.authorColor) + '">' + esc((c.authorName || '用').charAt(0)) + '</span>' +
        '<div class="forum-comment-main">' +
          '<div class="forum-comment-meta"><b>' + esc(c.authorName) + '</b><time>' + esc(formatTime(c.createdAt)) + '</time>' +
            (own ? '<button type="button" class="forum-text-btn" data-del-comment="' + esc(c.id) + '">删除</button>' : '') +
          '</div>' +
          '<p>' + esc(c.text) + '</p>' +
        '</div>' +
      '</div>';
    }).join('') : '<p class="forum-no-comment">还没有评论，来聊两句吧。</p>';
    var faved = isFavorite(targetId);
    return '<div class="forum-social-head">' +
        '<div class="forum-social-title">互动 <span>保存在当前浏览器</span></div>' +
        '<div class="forum-social-actions">' +
          '<button type="button" class="fav-btn' + (faved ? ' is-faved' : '') + '" data-fav aria-pressed="' + (faved ? 'true' : 'false') + '">' + (faved ? '已收藏' : '收藏') + '</button>' +
          '<button type="button" class="forum-like-btn' + (liked ? ' is-liked' : '') + '" data-like aria-pressed="' + (liked ? 'true' : 'false') + '">' +
            '<span aria-hidden="true">' + (liked ? '♥' : '♡') + '</span> 赞 <b>' + count + '</b>' +
          '</button>' +
        '</div>' +
      '</div>' +
      '<div class="forum-comment-count">评论 <b>' + comments.length + '</b></div>' +
      '<div class="forum-comments">' + list + '</div>' +
      '<form class="forum-comment-form">' +
        '<div class="forum-comment-as">以 <span class="forum-avatar forum-avatar-xs" style="background:' + esc(user.color) + '">' + esc((user.name || '用').charAt(0)) + '</span> <b>' + esc(user.name) + '</b> 的身份评论</div>' +
        '<textarea class="forum-textarea" maxlength="300" rows="2" placeholder="说点什么…（最多 300 字）" aria-label="评论内容"></textarea>' +
        '<div class="forum-form-row"><span class="forum-msg" data-msg></span><button type="submit" class="btn small">发表评论</button></div>' +
      '</form>';
  }

  function mountSocial(container, targetId, options) {
    if (!state) init();
    var sec = document.createElement('section');
    sec.className = 'forum-social';
    sec.setAttribute('aria-label', '本地互动：点赞与评论');
    container.appendChild(sec);
    var opts = options || {};

    function render() {
      sec.innerHTML = socialHTML(targetId);
      var likeBtn = sec.querySelector('[data-like]');
      if (likeBtn) {
        likeBtn.addEventListener('click', function () {
          toggleLike(targetId);
          render();
          if (opts.onChange) opts.onChange();
        });
      }
      var favBtn = sec.querySelector('[data-fav]');
      if (favBtn) {
        favBtn.addEventListener('click', function () {
          toggleFavorite(targetId);
          render();
          if (opts.onChange) opts.onChange();
        });
      }
      sec.querySelectorAll('[data-del-comment]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (!window.confirm('确定删除这条评论吗？')) return;
          if (deleteComment(btn.getAttribute('data-del-comment'))) {
            render();
            if (opts.onChange) opts.onChange();
          }
        });
      });
      var form = sec.querySelector('.forum-comment-form');
      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var ta = form.querySelector('.forum-textarea');
          var msg = form.querySelector('[data-msg]');
          var res = addComment(targetId, ta ? ta.value : '');
          if (!res.ok) {
            if (msg) msg.textContent = res.error || '评论失败';
            return;
          }
          render();
          if (opts.onChange) opts.onChange();
        });
      }
    }
    render();
    return sec;
  }

  var api = {
    init: init,
    getUser: getUser,
    updateUser: updateUser,
    avatarColors: AVATAR_COLORS,
    mockUsers: MOCK_USERS,
    isLiked: isLiked,
    getLikeCount: getLikeCount,
    toggleLike: toggleLike,
    isFavorite: isFavorite,
    toggleFavorite: toggleFavorite,
    getMyFavorites: getMyFavorites,
    getComments: getComments,
    getCommentCount: getCommentCount,
    addComment: addComment,
    deleteComment: deleteComment,
    getPosts: getPosts,
    getPost: getPost,
    createPost: createPost,
    deletePost: deletePost,
    resolvePostImages: resolvePostImages,
    compressImage: compressImage,
    getTargetTitle: getTargetTitle,
    getMyStats: getMyStats,
    getMyComments: getMyComments,
    getMyPosts: getMyPosts,
    getMyLikes: getMyLikes,
    resetDemo: resetDemo,
    formatTime: formatTime,
    mountSocial: mountSocial
  };

  window.LifeForum = api;
})();
