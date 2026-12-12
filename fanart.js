/* =====================================================================
   🎨 메시지북 · 팬아트 / 손그림 (v3.62.0)
   =====================================================================
   · 📖 다섯 코너 | 🎨 팬아트 · 손그림 2단 스위치 (기존 코너 화면은 그대로)
   · 손그림 패드(캔버스) 또는 그림 파일 → 긴 변 900px WebP 로 압축 →
     관리자 승인 뒤 공개. 신고·내 그림 내리기 포함.
   · 서버: /api/cheer?fa=list · ?fa=img&id= · {action:'fanart'…}
   ===================================================================== */
(function (global) {
  'use strict';

  var API = '/api/cheer';
  var K_TOKEN = 'dk.signal.fanart.mine.v1';
  var K_LIKE = 'dk.signal.fanart.like.v1';

  var st = { items: [], total: 0, offset: 0, hasMore: false, loading: false, player: 'all', err: '',
             tab: 'corner', draw: null, pending: null, file: null, fileMeta: null, busy: false };

  var PLAYERS = [['all', '전체'], ['doran', '도란'], ['kanavi', '카나비'], ['showmaker', '쇼메이커'], ['smash', '스매쉬'], ['delight', '딜라이트']];
  var PCOLOR = { doran: '#F6C544', kanavi: '#58ABF7', showmaker: '#88DBE1', smash: '#B18CFF', delight: '#FF8FBA', all: '#88DBE1' };
  var PALETTE = ['#F6C544', '#58ABF7', '#88DBE1', '#B18CFF', '#FF8FBA', '#20262B', '#FFFFFF'];

  function T(k, v) { try { return global.I18N ? global.I18N.t(k, v) : k; } catch (e) { return k; } }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function get(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function device() {
    var d = get('dk.signal.device', '');
    if (typeof d === 'string' && d) return d;
    var v = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    set('dk.signal.device', v);
    return v;
  }
  function ago(ts) {
    var s = Math.max(1, Math.floor((Date.now() - Number(ts || 0)) / 1000));
    if (s < 60) return T('dkt.justNow');
    if (s < 3600) return Math.floor(s / 60) + T('dkt.minAgo');
    if (s < 86400) return Math.floor(s / 3600) + T('dkt.hourAgo');
    return Math.floor(s / 86400) + T('dkt.dayAgo');
  }

  /* ---------------- 스위치 ---------------- */
  function setTab(tab) {
    st.tab = tab === 'fa' ? 'fa' : 'corner';
    var pane = $('#fcPaneBook');
    if (pane) pane.classList.toggle('is-fa', st.tab === 'fa');
    $$('[data-bk-tab]').forEach(function (b) {
      var on = b.getAttribute('data-bk-tab') === st.tab;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', String(on));
    });
    var fa = $('#faPane');
    if (fa) fa.hidden = st.tab !== 'fa';
    if (st.tab === 'fa') load(true);
  }

  /* ---------------- 목록 ---------------- */
  function load(reset) {
    if (st.loading) return;
    st.loading = true;
    if (reset) { st.offset = 0; st.items = []; }
    if (reset) render();
    var url = API + '?fa=list&offset=' + st.offset + '&limit=9&_=' + Date.now();
    fetch(url, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (d) {
      st.loading = false;
      if (!d || !d.ok) { st.err = (d && d.error) || 'error'; render(); return; }
      st.err = '';
      st.total = d.total || 0;
      st.hasMore = !!d.hasMore;
      st.items = st.items.concat(d.items || []);
      st.offset = st.items.length;
      render();
      updateBadge();
    }).catch(function () { st.loading = false; st.err = 'network'; render(); });
  }

  function updateBadge() {
    var b = $('#faCount');
    if (b) b.textContent = st.total;
    var c = $('#faCnt');
    if (c) c.textContent = String(st.total);
  }

  function cardHTML(it) {
    var mine = (get(K_TOKEN, {})[it.id] || null);
    var like = get(K_LIKE, {})[it.id] ? ' is-on' : '';
    return '<article class="fa-card" data-fa-id="' + esc(it.id) + '">' +
      '<button class="fa-thumb" type="button" data-fa-open="' + esc(it.id) + '" aria-label="' + esc(T('dkt.faOpen')) + '">' +
        '<img src="' + esc(it.thumb) + '" alt="" loading="lazy" decoding="async">' +
        '<span class="fa-tag" style="--pc:' + (PCOLOR[it.player] || PCOLOR.all) + '">' + esc(playerName(it.player)) + '</span>' +
        '<span class="fa-kind">' + esc(it.kind === 'file' ? T('dkt.faKindFile') : T('dkt.faKindDraw')) + '</span>' +
      '</button>' +
      '<div class="fa-meta"><span class="fa-nick">' + esc(it.nick) + '</span>' +
        '<button class="fa-heart' + like + '" type="button" data-fa-heart="' + esc(it.id) + '" aria-label="' + esc(T('dkt.faHeart')) + '">♥ <b>' + (Number(it.hearts) || 0) + '</b></button>' +
        '<button class="fa-more" type="button" data-fa-more="' + esc(it.id) + '" aria-label="' + esc(T('dkt.faMore')) + '">⋯</button></div>' +
      (mine ? '<span class="fa-mine">' + esc(T('dkt.faMinePending')) + '</span>' : '') +
      '</article>';
  }
  function playerName(k) {
    if (k === 'all' || !k) return T('dkt.plateAll5');
    try {
      if (typeof PLAYERS !== 'undefined') {
        var p = PLAYERS.filter(function (x) { return x.key === k; })[0];
        if (p) {
          var L = lang();
          if (L === 'ko') return p.nameKo;
          if (L === 'ja') return p.nameJa || p.nameIntl;
          if (L === 'zh') return p.nameZh || p.nameIntl;
          if (L === 'tw') return p.nameTw || p.nameZh || p.nameIntl;
          return p.nameIntl;
        }
      }
    } catch (e) {}
    return k;
  }
  function relabelFilters() {
    $$('[data-fa-filter]').forEach(function (b) {
      var k = b.getAttribute('data-fa-filter');
      var color = (b.style && b.style.getPropertyValue('--pc')) || PCOLOR[k] || PCOLOR.all;
      b.innerHTML = '<i aria-hidden="true" style="background:' + color + '"></i><span></span>';
      b.querySelector('span').textContent = playerName(k);
    });
    $$('.fa-pchip').forEach(function (b) {
      b.textContent = playerName(b.getAttribute('data-fa-player'));
    });
  }

  function render() {
    var wrap = $('#faGrid');
    if (!wrap) return;
    var head = $('#faHeadCount');
    if (head) head.textContent = st.total ? String(st.total) : '0';
    if (st.loading && !st.items.length) { wrap.innerHTML = '<p class="fa-empty">' + esc(T('dkt.faLoading')) + '</p>'; return; }
    if (st.err) {
      wrap.innerHTML = '<p class="fa-empty">' + esc(T('dkt.faErr')) + '</p><button class="fa-retry" type="button" id="faRetry">' + esc(T('dkt.wkRetry')) + '</button>';
      var rb = $('#faRetry'); if (rb) rb.onclick = function () { load(true); };
      return;
    }
    if (!st.items.length) {
      wrap.innerHTML = '<div class="fa-empty"><b>' + esc(T('dkt.faEmptyT')) + '</b><span>' + esc(T('dkt.faEmptyS')) + '</span>' +
        '<button class="fa-cta2" type="button" data-fa-up="1">✏️ ' + esc(T('dkt.faCta')) + '</button></div>';
      bind();
      return;
    }
    wrap.innerHTML = st.items.map(cardHTML).join('');
    var more = $('#faMore');
    if (more) more.hidden = !st.hasMore;
    bind();
  }

  /* ---------------- 상세(큰 그림) ---------------- */
  function openImage(id) {
    var it = st.items.filter(function (x) { return x.id === id; })[0];
    var box = $('#faView');
    if (!box) return;
    box.innerHTML = '<div class="fa-view-bd" data-fa-close="1"></div><div class="fa-view-card" role="dialog" aria-modal="true">' +
      '<button class="fa-view-x" type="button" data-fa-close="1" aria-label="' + esc(T('dkt.close')) + '">✕</button>' +
      '<div class="fa-view-img" id="faViewImg"><span class="fa-loading">' + esc(T('dkt.faLoading')) + '</span></div>' +
      '<div class="fa-view-meta"><b>' + esc(it ? it.nick : '') + '</b><span>' + esc(it ? playerName(it.player) : '') + (it && it.comment ? ' · ' + esc(it.comment) : '') + '</span></div>' +
      '<div class="fa-view-btns"><button class="fa-btn" type="button" data-fa-report="' + esc(id) + '">' + esc(T('dkt.faReport')) + '</button></div>' +
      '</div>';
    box.hidden = false;
    document.body.classList.add('is-sheet');
    fetch(API + '?fa=img&id=' + encodeURIComponent(id) + '&_=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.json(); }).then(function (d) {
        var holder = $('#faViewImg');
        if (!holder) return;
        holder.innerHTML = (d && d.ok) ? '<img src="' + esc(d.img) + '" alt="">' : '<span class="fa-loading">' + esc(T('dkt.faErr')) + '</span>';
      }).catch(function () {});
    bind();
  }
  function closeImage() {
    var box = $('#faView');
    if (box) box.hidden = true;
    document.body.classList.remove('is-sheet');
  }

  /* ---------------- 내 그림 내리기 · 신고 ---------------- */
  function myToken(id) { return (get(K_TOKEN, {})[id] || ''); }
  function delMine(id) {
    var token = myToken(id);
    if (!token) return;
    fetch(API, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'fanartDel', id: id, token: token, device: device() })
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (d && d.ok) {
        var m = get(K_TOKEN, {}); delete m[id]; set(K_TOKEN, m);
        st.items = st.items.filter(function (x) { return x.id !== id; });
        st.total = Math.max(0, st.total - 1);
        render(); updateBadge();
      }
    }).catch(function () {});
  }
  function report(id) {
    fetch(API, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'fanartReport', id: id, reason: 'report', device: device() })
    }).then(function (r) { return r.json(); }).then(function () {
      closeImage();
      toast(T('dkt.faReported'));
    }).catch(function () {});
  }
  function heart(id) {
    fetch(API, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'fanartHeart', id: id, device: device() })
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (!d || !d.ok) return;
      var like = get(K_LIKE, {});
      if (d.added) like[id] = 1; else delete like[id];
      set(K_LIKE, like);
      var it = st.items.filter(function (x) { return x.id === id; })[0];
      if (it) it.hearts = d.hearts;
      render();
    }).catch(function () {});
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $('#dktToast');
    if (!el) return;
    el.innerHTML = '<div class="cp-toast-h"><b>' + esc(msg) + '</b></div>';
    el.hidden = false;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); setTimeout(function () { el.hidden = true; }, 350); }, 3600);
  }

  /* ---------------- 올리기 시트 ---------------- */
  function openUpload() {
    var s = $('#faUp');
    if (!s) return;
    s.hidden = false;
    document.body.classList.add('is-sheet');
    setMode('draw');
    initPad();
  }
  function closeUpload() {
    var s = $('#faUp');
    if (s) s.hidden = true;
    document.body.classList.remove('is-sheet');
  }
  function setMode(m) {
    st.mode = m === 'file' ? 'file' : 'draw';
    $$('[data-fa-mode]').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-fa-mode') === st.mode); });
    var d = $('#faPadWrap'), f = $('#faFileWrap');
    if (d) d.hidden = st.mode !== 'draw';
    if (f) f.hidden = st.mode !== 'file';
    paintPreview();
  }

  /* --- 손그림 패드 --- */
  var pad = { cv: null, ctx: null, drawing: false, color: '#20262B', width: 6, undo: [], base: null };
  function initPad() {
    var cv = $('#faCanvas');
    if (!cv || pad.cv === cv) return;
    pad.cv = cv;
    pad.ctx = cv.getContext('2d');
    pad.ctx.fillStyle = '#FFFDF6';
    pad.ctx.fillRect(0, 0, cv.width, cv.height);
    pad.base = cv.toDataURL('image/webp', 0.8);
    var pos = function (e) {
      var r = cv.getBoundingClientRect();
      var t = e.touches ? e.touches[0] : e;
      return { x: (t.clientX - r.left) * cv.width / r.width, y: (t.clientY - r.top) * cv.height / r.height };
    };
    var down = function (e) {
      e.preventDefault();
      pad.drawing = true;
      pad.undo.push(cv.toDataURL('image/webp', 0.7));
      if (pad.undo.length > 12) pad.undo.shift();
      var p = pos(e);
      pad.ctx.beginPath();
      pad.ctx.moveTo(p.x, p.y);
      pad.ctx.lineWidth = pad.width;
      pad.ctx.lineCap = 'round';
      pad.ctx.lineJoin = 'round';
      pad.ctx.strokeStyle = pad.color;
      paintPreview();
    };
    var move = function (e) {
      if (!pad.drawing) return;
      e.preventDefault();
      var p = pos(e);
      pad.ctx.lineTo(p.x, p.y);
      pad.ctx.stroke();
    };
    var up = function () { pad.drawing = false; paintPreview(); };
    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointerleave', up);
    cv.addEventListener('touchstart', down, { passive: false });
    cv.addEventListener('touchmove', move, { passive: false });
    cv.addEventListener('touchend', up);
    $$('[data-fa-color]').forEach(function (b) {
      b.onclick = function () {
        var c = b.getAttribute('data-fa-color');
        if (c === 'eraser') { pad.color = '#FFFDF6'; pad.width = 26; }
        else { pad.color = c; pad.width = pad.width > 20 ? 6 : pad.width; }
        $$('[data-fa-color]').forEach(function (x) { x.classList.toggle('is-on', x === b); });
      };
    });
    $$('[data-fa-w]').forEach(function (b) {
      b.onclick = function () {
        pad.width = Number(b.getAttribute('data-fa-w')) || 6;
        $$('[data-fa-w]').forEach(function (x) { x.classList.toggle('is-on', x === b); });
      };
    });
    var un = $('#faUndo');
    if (un) un.onclick = function () {
      var last = pad.undo.pop();
      if (!last) return;
      var img = new Image();
      img.onload = function () {
        pad.ctx.clearRect(0, 0, cv.width, cv.height);
        pad.ctx.drawImage(img, 0, 0);
        paintPreview();
      };
      img.src = last;
    };
    var clear = $('#faClear');
    if (clear) clear.onclick = function () {
      pad.undo.push(cv.toDataURL('image/webp', 0.7));
      pad.ctx.fillStyle = '#FFFDF6';
      pad.ctx.fillRect(0, 0, cv.width, cv.height);
      paintPreview();
    };
  }

  /* --- 파일 --- */
  function readFile(file) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) { toast(T('dkt.faBadFile')); return; }
    if (file.size > 10 * 1024 * 1024) { toast(T('dkt.faTooBig')); return; }
    var fr = new FileReader();
    fr.onload = function () {
      var img = new Image();
      img.onload = function () {
        var c = compress(img, 900);
        st.fileMeta = { img: c, w: img.width, h: img.height };
        var p = $('#faFilePrev');
        if (p) p.innerHTML = '<img src="' + c + '" alt=""><span>' + Math.round(file.size / 1024) + 'KB → ' + Math.round(c.length * 0.75 / 1024) + 'KB</span>';
        paintPreview();
      };
      img.src = String(fr.result);
    };
    fr.readAsDataURL(file);
  }
  function compress(img, maxEdge) {
    var w = img.width, h = img.height;
    var k = Math.min(1, maxEdge / Math.max(w, h));
    var cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w * k));
    cv.height = Math.max(1, Math.round(h * k));
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
    return cv.toDataURL('image/webp', 0.72);
  }

  function paintPreview() {
    var box = $('#faPrev');
    if (!box) return;
    if (st.mode === 'file') {
      box.innerHTML = st.fileMeta ? '<img src="' + st.fileMeta.img + '" alt="">' : '<span>' + esc(T('dkt.faNoFile')) + '</span>';
    } else if (pad.cv) {
      box.innerHTML = '<img src="' + pad.cv.toDataURL('image/webp', 0.6) + '" alt="">';
    }
  }

  function submit() {
    if (st.busy) return;
    var nick = ($('#faNick') ? $('#faNick').value : '').trim().slice(0, 10);
    var comment = ($('#faComment') ? $('#faComment').value : '').trim().slice(0, 40);
    var player = ($('.fa-pchip.is-on') || {}).getAttribute ? $('.fa-pchip.is-on').getAttribute('data-fa-player') : 'all';
    var agree = $('#faAgree');
    if (!agree || !agree.checked) { toast(T('dkt.faNeedAgree')); return; }
    var img = '', w = 0, h = 0;
    if (st.mode === 'file') {
      if (!st.fileMeta) { toast(T('dkt.faNoFile')); return; }
      img = st.fileMeta.img; w = st.fileMeta.w; h = st.fileMeta.h;
    } else {
      if (!pad.cv) return;
      img = pad.cv.toDataURL('image/webp', 0.72);
      w = pad.cv.width; h = pad.cv.height;
    }
    /* 썸네일 360px */
    var tmp = new Image();
    st.busy = true;
    if ($('#faSubmit')) { $('#faSubmit').disabled = true; $('#faSubmit').textContent = T('dkt.faSending'); }
    tmp.onload = function () {
      var thumb = compress(tmp, 360);
      fetch(API, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'fanart', device: device(),
          data: { nick: nick || '익명', comment: comment, player: player, kind: st.mode === 'file' ? 'file' : 'draw',
                  img: img, thumb: thumb, w: w, h: h }
        })
      }).then(function (r) { return r.json(); }).then(function (d) {
        st.busy = false;
        if ($('#faSubmit')) { $('#faSubmit').disabled = false; $('#faSubmit').textContent = T('dkt.faSubmit'); }
        if (d && d.ok) {
          var m = get(K_TOKEN, {}); m[d.id] = d.token; set(K_TOKEN, m);
          closeUpload();
          toast(T('dkt.faSent'));
        } else {
          toast(d && d.error === 'too_large' ? T('dkt.faTooBig') : d && d.error === 'daily_limit' ? T('dkt.faDaily') : T('dkt.faFail'));
        }
      }).catch(function () {
        st.busy = false;
        if ($('#faSubmit')) { $('#faSubmit').disabled = false; $('#faSubmit').textContent = T('dkt.faSubmit'); }
        toast(T('dkt.faFail'));
      });
    };
    tmp.src = img;
  }

  /* ---------------- 이벤트 ---------------- */
  function bind() {
    $$('[data-bk-tab]').forEach(function (b) { b.onclick = function () { setTab(b.getAttribute('data-bk-tab')); }; });
    $$('[data-fa-open]').forEach(function (b) { b.onclick = function () { openImage(b.getAttribute('data-fa-open')); }; });
    $$('[data-fa-heart]').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); heart(b.getAttribute('data-fa-heart')); }; });
    $$('[data-fa-more]').forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        var id = b.getAttribute('data-fa-more');
        if (myToken(id)) { delMine(id); return; }
        report(id);
      };
    });
    $$('[data-fa-up]').forEach(function (b) { b.onclick = openUpload; });
    $$('[data-fa-close]').forEach(function (b) { b.onclick = function () { closeImage(); closeUpload(); }; });
    $$('[data-fa-report]').forEach(function (b) { b.onclick = function () { report(b.getAttribute('data-fa-report')); }; });
    $$('[data-fa-mode]').forEach(function (b) { b.onclick = function () { setMode(b.getAttribute('data-fa-mode')); }; });
    $$('[data-fa-filter]').forEach(function (b) {
      b.onclick = function () {
        st.player = b.getAttribute('data-fa-filter');
        $$('[data-fa-filter]').forEach(function (x) { x.classList.toggle('is-on', x === b); });
        render();
      };
    });
    $$('.fa-pchip').forEach(function (b) {
      b.onclick = function () { $$('.fa-pchip').forEach(function (x) { x.classList.toggle('is-on', x === b); }); };
    });
    var more = $('#faMore');
    if (more) more.onclick = function () { load(false); };
    var sub = $('#faSubmit'); if (sub) sub.onclick = submit;
    var fi = $('#faFile'); if (fi) fi.onchange = function () { readFile(fi.files && fi.files[0]); };
    var drop = $('#faDrop');
    if (drop) {
      drop.ondragover = function (e) { e.preventDefault(); drop.classList.add('is-over'); };
      drop.ondragleave = function () { drop.classList.remove('is-over'); };
      drop.ondrop = function (e) { e.preventDefault(); drop.classList.remove('is-over'); readFile(e.dataTransfer.files && e.dataTransfer.files[0]); };
    }
  }

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var v = $('#faView'), u = $('#faUp');
    if (v && !v.hidden) closeImage();
    if (u && !u.hidden) closeUpload();
  });
  if (global.I18N && global.I18N.onChange) global.I18N.onChange(function () { relabelFilters(); render(); });

  function init() { bind(); updateBadge(); relabelFilters(); }
  global.DKFA = { init: init, open: function () { setTab('fa'); }, render: render, load: load, setTab: setTab };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
