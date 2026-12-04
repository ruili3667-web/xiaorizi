/* 小日子 · 站点脚本
   文章清单格式（posts.txt）：日期|分类|标题|文件名|摘要
   照片清单格式（photos.txt）：日期|图片路径|标题
   视频清单格式（videos.txt）：日期|视频链接|标题
*/
(function () {
  'use strict';

  var CATEGORIES = ['随笔', '孩子成长', '小幸福', '投资笔记'];

  /* ============ Giscus 评论配置 ============
     上线后按《使用指南》第七节操作：
     1. 注册 GitHub 账号并新建一个公开仓库（例如 xiaorizi）
     2. 在仓库 Settings → Features 里开启 Discussions
     3. 打开 https://giscus.app 按提示填入仓库，复制生成的四个值填到下面
     在没填好之前，文章页会显示"评论功能还没启用"的提示，不影响其它功能。 */
  var GISCUS = {
    repo: 'ruili3667-web/xiaorizi',
    repoId: 'R_kgDOWG63sA',
    category: 'Announcements',
    categoryId: 'DIC_kwDOWG63sM4DMqTt'
  };

  /* ============ 公共工具 ============ */

  function parseLines(text) {
    var items = [];
    text.split(/\r?\n/).forEach(function (line) {
      line = line.trim();
      if (!line || line.charAt(0) === '#') return;
      var parts = line.split('|');
      if (parts.length < 3) return;
      items.push(parts.map(function (p) { return p.trim(); }));
    });
    return items;
  }

  function loadManifest() {
    return fetch('posts.txt')
      .then(function (res) {
        if (!res.ok) throw new Error('posts.txt 加载失败');
        return res.text();
      })
      .then(function (text) {
        var posts = [];
        parseLines(text).forEach(function (parts) {
          if (parts.length < 5) return;
          posts.push({
            date: parts[0],
            category: parts[1],
            title: parts[2],
            file: parts[3],
            summary: parts[4]
          });
        });
        posts.sort(function (a, b) { return b.date.localeCompare(a.date); });
        return posts;
      });
  }

  function formatDate(iso) {
    if (!iso) return '';
    var parts = iso.split('-');
    if (parts.length !== 3) return iso;
    return parts[0] + ' 年 ' + parseInt(parts[1], 10) + ' 月 ' + parseInt(parts[2], 10) + ' 日';
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ============ 首页：文章列表 + 分类筛选 + 全文搜索 ============ */

  var fullTextCache = {};
  function getFullText(post) {
    if (fullTextCache[post.file] !== undefined) return Promise.resolve(fullTextCache[post.file]);
    return fetch('posts/' + encodeURIComponent(post.file))
      .then(function (res) { return res.ok ? res.text() : ''; })
      .then(function (t) { fullTextCache[post.file] = t; return t; })
      .catch(function () { fullTextCache[post.file] = ''; return ''; });
  }

  function renderHome(posts) {
    var grid = document.getElementById('post-grid');
    if (!grid) return;

    var current = '全部';
    var keyword = '';
    var searchTimer = null;
    var searchInfo = document.getElementById('search-info');

    function cardHtml(p) {
      var badgeClass = p.category === '孩子成长' ? 'badge is-child' : 'badge';
      return (
        '<a class="post-card" href="article.html?post=' + encodeURIComponent(p.file) + '">' +
          '<p class="post-card-meta">' +
            '<span class="' + badgeClass + '">' + escapeHtml(p.category) + '</span>' +
            '<time>' + escapeHtml(formatDate(p.date)) + '</time>' +
          '</p>' +
          '<h2>' + escapeHtml(p.title) + '</h2>' +
          '<p class="summary">' + escapeHtml(p.summary) + '</p>' +
        '</a>'
      );
    }

    function showList(list) {
      if (!list.length) {
        grid.innerHTML = '<p class="empty-hint">' +
          (keyword ? '没有找到和「' + escapeHtml(keyword) + '」相关的文章，换个词试试～' : '这个分类还没有文章，敬请期待～') +
          '</p>';
        return;
      }
      grid.innerHTML = list.map(cardHtml).join('');
    }

    function applyQuickFilter(list) {
      if (!keyword) return list;
      var kw = keyword.toLowerCase();
      return list.filter(function (p) {
        return (p.title + p.summary + p.category + p.date).toLowerCase().indexOf(kw) !== -1;
      });
    }

    function render() {
      var byCat = current === '全部' ? posts : posts.filter(function (p) { return p.category === current; });
      var kw = keyword; // 快照，防止搜索过程中关键词变了导致旧结果覆盖新结果
      if (!kw) {
        showList(byCat);
        if (searchInfo) searchInfo.textContent = '';
        return;
      }
      var quick = applyQuickFilter(byCat);
      // 全文搜索：把每篇文章正文取回来再筛一遍
      Promise.all(byCat.map(function (p) { return getFullText(p).then(function (t) { return { post: p, text: t }; }); }))
        .then(function (entries) {
          if (keyword !== kw) return; // 结果已过期，丢弃
          var kwl = kw.toLowerCase();
          var matched = entries.filter(function (e) {
            if (quick.indexOf(e.post) !== -1) return true;
            return e.text.toLowerCase().indexOf(kwl) !== -1;
          }).map(function (e) { return e.post; });
          showList(matched);
          if (searchInfo) searchInfo.textContent = '找到 ' + matched.length + ' 篇相关文章';
        });
    }

    var buttons = document.querySelectorAll('.filter-btn');
    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        current = btn.getAttribute('data-cat');
        buttons.forEach(function (b) {
          var active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        render();
      });
    });

    var input = document.getElementById('search-input');
    if (input) {
      input.addEventListener('input', function () {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () {
          keyword = input.value.trim();
          render();
        }, 300);
      });
    }

    render();
  }

  /* ============ 文章页：渲染 markdown + 评论 ============ */

  function initGiscus() {
    var box = document.getElementById('comments-box');
    if (!box) return;
    var configured = GISCUS.repo && GISCUS.repo !== 'ruili3667-web/xiaorizi' &&
      GISCUS.repoId && GISCUS.repoId !== 'R_kgDOWG63sA' && GISCUS.categoryId !== 'DIC_kwDOWG63sM4DMqTt';
    if (!configured) {
      box.innerHTML = '<p class="comments-hint">评论功能还没启用。等网站上线后，按照《使用指南》里的步骤填好 Giscus 配置，这里就能留言了。</p>';
      return;
    }
    box.innerHTML = '<p class="comments-hint">评论区已启用 v3 · 登录 GitHub 账号后即可留言。</p>';
    var s = document.createElement('script');
    s.src = 'https://giscus.app/client.js';
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.setAttribute('data-repo', GISCUS.repo);
    s.setAttribute('data-repo-id', GISCUS.repoId);
    s.setAttribute('data-category', GISCUS.category);
    s.setAttribute('data-category-id', GISCUS.categoryId);
    s.setAttribute('data-mapping', 'pathname');
    s.setAttribute('data-strict', '0');
    s.setAttribute('data-reactions-enabled', '1');
    s.setAttribute('data-emit-metadata', '0');
    s.setAttribute('data-input-position', 'top');
    s.setAttribute('data-theme', 'preferred_color_scheme');
    s.setAttribute('data-lang', 'zh-CN');
    s.setAttribute('data-loading', 'lazy');
    box.appendChild(s);
  }

  function renderArticle() {
    var body = document.getElementById('article-body');
    if (!body) return;

    var params = new URLSearchParams(window.location.search);
    var file = params.get('post');
    var titleEl = document.getElementById('article-title');
    var dateEl = document.getElementById('article-date');
    var catEl = document.getElementById('article-category');

    if (!file) {
      body.innerHTML = '<p class="empty-hint">没有指定文章，<a href="index.html">回首页</a>看看吧。</p>';
      if (titleEl) titleEl.textContent = '文章没有找到';
      return;
    }

    loadManifest().then(function (posts) {
      var meta = null;
      for (var i = 0; i < posts.length; i++) {
        if (posts[i].file === file) { meta = posts[i]; break; }
      }

      if (meta) {
        if (titleEl) titleEl.textContent = meta.title;
        if (dateEl) dateEl.textContent = formatDate(meta.date);
        if (catEl) catEl.textContent = meta.category;
        document.title = meta.title + ' · 小日子';
        var og = document.querySelector('meta[property="og:title"]');
        if (og) og.setAttribute('content', meta.title + ' · 小日子');
        var ogDesc = document.querySelector('meta[property="og:description"]');
        if (ogDesc) ogDesc.setAttribute('content', meta.summary);
      } else {
        throw new Error('这篇文章不在清单里');
      }

      return fetch('posts/' + encodeURIComponent(file)).then(function (res) {
        if (!res.ok) throw new Error('文章文件加载失败');
        return res.text();
      });
    }).then(function (md) {
      marked.setOptions({ gfm: true, breaks: false });
      body.innerHTML = marked.parse(md);
      initGiscus();
    }).catch(function (err) {
      body.innerHTML = '<p class="empty-hint">文章加载失败了（' + escapeHtml(err.message) + '），回<a href="index.html">首页</a>看看吧。</p>';
    });
  }

  /* ============ 照片墙：照片 + 视频 + 灯箱 ============ */

  function biliEmbed(url) {
    var bv = url.match(/BV[0-9A-Za-z]{10}/);
    if (bv) return 'https://player.bilibili.com/player.html?bvid=' + bv[0] + '&page=1&high_quality=1';
    var av = url.match(/av(\d+)/i);
    if (av) return 'https://player.bilibili.com/player.html?aid=' + av[1] + '&page=1&high_quality=1';
    return null;
  }

  function renderPhotos() {
    var photoGrid = document.getElementById('photo-grid');
    var videoGrid = document.getElementById('video-grid');
    if (!photoGrid || !videoGrid) return;

    var photos = [];
    var currentIndex = 0;

    /* 照片 */
    fetch('photos.txt')
      .then(function (res) { return res.ok ? res.text() : ''; })
      .then(function (text) {
        photos = parseLines(text).map(function (parts) {
          return { date: parts[0], src: parts[1], title: parts[2] || '' };
        });
        if (!photos.length) {
          photoGrid.innerHTML = '<p class="empty-hint">照片墙还空着。把照片放进 images/photos 文件夹，再在 photos.txt 里登记一行，就能出现在这里了。</p>';
          return;
        }
        photoGrid.innerHTML = photos.map(function (p, i) {
          return (
            '<button class="photo-card" type="button" data-index="' + i + '" aria-label="查看大图：' + escapeHtml(p.title) + '">' +
              '<img src="' + escapeHtml(p.src) + '" alt="' + escapeHtml(p.title) + '" loading="lazy" decoding="async">' +
              '<span class="photo-cap">' + escapeHtml(p.title) + ' · ' + escapeHtml(formatDate(p.date)) + '</span>' +
            '</button>'
          );
        }).join('');
        photoGrid.querySelectorAll('.photo-card').forEach(function (btn) {
          btn.addEventListener('click', function () {
            openLightbox(parseInt(btn.getAttribute('data-index'), 10));
          });
        });
      })
      .catch(function () {
        photoGrid.innerHTML = '<p class="empty-hint">照片清单加载失败，检查一下 photos.txt 是否存在。</p>';
      });

    /* 视频 */
    fetch('videos.txt')
      .then(function (res) { return res.ok ? res.text() : ''; })
      .then(function (text) {
        var videos = parseLines(text).map(function (parts) {
          return { date: parts[0], url: parts[1], title: parts[2] || '' };
        });
        if (!videos.length) {
          videoGrid.innerHTML = '<p class="empty-hint">还没有视频。把视频传到 B 站后，在 videos.txt 里登记一行链接，就能在这里播放了。</p>';
          return;
        }
        videoGrid.innerHTML = videos.map(function (v) {
          var embed = biliEmbed(v.url);
          var frame = embed
            ? '<div class="video-frame"><iframe src="' + escapeHtml(embed) + '" title="' + escapeHtml(v.title) + '" allowfullscreen loading="lazy"></iframe></div>'
            : '<p class="video-card-link"><a href="' + escapeHtml(v.url) + '" target="_blank" rel="noopener">点击观看：' + escapeHtml(v.title) + '</a></p>';
          return (
            '<div class="video-card">' + frame +
              '<p class="video-card-title">' + escapeHtml(v.title) + '</p>' +
              '<p class="video-card-date">' + escapeHtml(formatDate(v.date)) + '</p>' +
            '</div>'
          );
        }).join('');
      })
      .catch(function () {
        videoGrid.innerHTML = '<p class="empty-hint">视频清单加载失败，检查一下 videos.txt 是否存在。</p>';
      });

    /* 灯箱 */
    var lightbox = document.getElementById('lightbox');
    var lbImg = document.getElementById('lb-img');
    var lbCap = document.getElementById('lb-cap');

    function openLightbox(i) {
      if (!photos[i] || !lightbox) return;
      currentIndex = i;
      updateLightbox();
      lightbox.hidden = false;
      document.body.style.overflow = 'hidden';
      var closeBtn = document.getElementById('lb-close');
      if (closeBtn) closeBtn.focus();
    }

    function updateLightbox() {
      var p = photos[currentIndex];
      lbImg.src = p.src;
      lbImg.alt = p.title;
      lbCap.textContent = p.title + ' · ' + formatDate(p.date) + '（' + (currentIndex + 1) + ' / ' + photos.length + '）';
    }

    function closeLightbox() {
      if (!lightbox) return;
      lightbox.hidden = true;
      document.body.style.overflow = '';
    }

    function step(delta) {
      currentIndex = (currentIndex + delta + photos.length) % photos.length;
      updateLightbox();
    }

    var lbClose = document.getElementById('lb-close');
    var lbPrev = document.getElementById('lb-prev');
    var lbNext = document.getElementById('lb-next');
    if (lbClose) lbClose.addEventListener('click', closeLightbox);
    if (lbPrev) lbPrev.addEventListener('click', function () { step(-1); });
    if (lbNext) lbNext.addEventListener('click', function () { step(1); });
    if (lightbox) {
      lightbox.addEventListener('click', function (e) {
        if (e.target === lightbox) closeLightbox();
      });
    }
    document.addEventListener('keydown', function (e) {
      if (!lightbox || lightbox.hidden) return;
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowRight') step(1);
    });
  }

  /* ============ 启动 ============ */

  document.addEventListener('DOMContentLoaded', function () {
    if (document.getElementById('article-body')) {
      renderArticle();
    } else if (document.getElementById('photo-grid')) {
      renderPhotos();
    } else {
      loadManifest().then(renderHome).catch(function (err) {
        var grid = document.getElementById('post-grid');
        if (grid) grid.innerHTML = '<p class="empty-hint">文章列表加载失败：' + escapeHtml(err.message) + '</p>';
      });
    }
  });
})();
