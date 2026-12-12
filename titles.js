/* =====================================================================
   🏅 도감 · 칭호 — 칭호 도감 100종 · 내 명판 · 주간 한정 (v3.62.0)
   =====================================================================
   · 카탈로그: titles-data.js (수아 님 100종 전원 keep 확정 · v4-trend)
   · 해금 규칙: titles-rules.js (앱이 실제로 셀 수 있는 것만 자동 해금,
     구매·오프라인처럼 앱이 잴 수 없는 조건은 잠금 상태로 조건만 보여 줍니다)
   · 저장: 이 기기(localStorage). 닉네임 #4자리 태그도 이 기기에서 만들어 씁니다.
   · 주간 한정 히든 칭호 UI 는 weekly.js 가 #wkMount 안에 그립니다.
   ===================================================================== */
(function (global) {
  'use strict';

  var D = global.DKT_DATA;
  if (!D) return;
  var RULES = global.DKT_RULES || {};

  var K_ME = 'dk.signal.titles.v1';
  var K_CT = 'dk.signal.titles.ct.v1';
  var K_TR = 'dk.signal.titles.tr.';

  var TITLES = D.titles;
  var BY_ID = {};
  TITLES.forEach(function (t) { BY_ID[t.id] = t; });

  var PLAYER_NAME = { doran: '도란', kanavi: '카나비', showmaker: '쇼메이커', smash: '스매쉬', delight: '딜라이트', duo: '듀오', all5: '5인' };
  /* 화면에 쓰는 선수 이름은 앱의 10개국어 이름(data.js PLAYERS)을 그대로 씁니다 */
  function pname(k) {
    if (k === 'duo') return T('dkt.plateDuo');
    if (k === 'all5') return T('dkt.plateAll5');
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
    return PLAYER_NAME[k] || '';
  }
  var PIN_OF = { doran: 'pin-doran', kanavi: 'pin-kanavi', showmaker: 'pin-showmaker', smash: 'pin-smash', delight: 'pin-delight' };
  var GRADE_PIN = { normal: 'pin-normal', rare: 'pin-rare', secret: 'pin-secret' };
  var GRADE_CLS = { normal: 'g-normal', rare: 'g-rare', secret: 'g-secret' };
  var GRADE_CHIP = { normal: 'is-n', rare: 'is-r', secret: 'is-s' };

  function T(key, vars) {
    try { return global.I18N ? global.I18N.t(key, vars) : key; } catch (e) { return key; }
  }
  function lang() { try { return global.I18N ? global.I18N.lang : 'ko'; } catch (e) { return 'ko'; } }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function get(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function nowIso() { return new Date().toISOString(); }

  /* ---------------- 내 프로필 ---------------- */
  var me = get(K_ME, null);
  if (!me || typeof me !== 'object') {
    me = { nick: '', tag: String(1000 + Math.floor(Math.random() * 9000)), owned: {}, equipped: '', slots: [], created: nowIso() };
    set(K_ME, me);
  }
  if (!me.owned || typeof me.owned !== 'object') me.owned = {};
  if (!Array.isArray(me.slots)) me.slots = [];
  if (!me.tag) me.tag = String(1000 + Math.floor(Math.random() * 9000));
  if (!me.nick) {
    var tn = '';
    try { tn = JSON.parse(localStorage.getItem('tk_nick') || '""'); } catch (e) {}
    me.nick = (typeof tn === 'string' && tn.trim()) ? tn.trim().slice(0, 10) : (lang() === 'ko' ? '도토리' : 'Dorotidan');
    set(K_ME, me);
  }

  /* ---------------- 카운터 ---------------- */
  var ct = get(K_CT, null);
  if (!ct || typeof ct !== 'object') ct = {};
  function val(path) {
    switch (path) {
      case 'owned': return Object.keys(me.owned).length;
      case 'hidden': return Object.keys(me.owned).filter(function (id) { return BY_ID[id] && BY_ID[id].cat === 'hd'; }).length;
      case 'wkMark5': return ['t001', 't003', 't005', 't007', 't009'].every(function (id) { return !!me.owned[id]; }) ? 1 : 0;
      case 'goods.uniqAll': return goodsUniqueAll();
    }
    return Number(ct[path] || 0);
  }
  function saveCt() { set(K_CT, ct); }

  function bump(path, n) {
    ct[path] = Number(ct[path] || 0) + (n == null ? 1 : n);
    saveCt();
    evaluate();
  }
  function setMax(path, v) {
    if (Number(v) > Number(ct[path] || 0)) { ct[path] = Number(v); saveCt(); evaluate(); }
  }

  /* 굿즈: 마킹·상품별 구매 기록 (mark:선수, uniq:선수 = 서로 다른 유니폼 수) */
  var goodsBuy = get('dk.signal.goods.buy.v1', {});
  function goodsUniqueAll() {
    var n = 0;
    ['doran', 'kanavi', 'showmaker', 'smash', 'delight'].forEach(function (p) {
      if (Object.keys(goodsBuy[p] || {}).length >= 3) n++;
    });
    return n;
  }

  /* ---------------- 해금 ---------------- */
  function passes(rule) {
    if (!rule) return false;
    var k = rule[0], a = rule[1], b = rule[2];
    if (k === 'c') return val(a) >= Number(b);
    if (k === 'all' || k === 'any') {
      var pairs = rule[1] || [];
      var ok = k === 'all';
      for (var i = 0; i < pairs.length; i += 2) {
        var hit = val(pairs[i]) >= Number(pairs[i + 1]);
        if (k === 'all' && !hit) return false;
        if (k === 'any' && hit) return true;
      }
      return ok;
    }
    return false;
  }
  function ownedCount() { return Object.keys(me.owned).length; }

  var pendingToast = [];
  function evaluate() {
    var got = [];
    TITLES.forEach(function (t) {
      if (me.owned[t.id]) return;
      if (!passes(RULES[t.no])) return;
      me.owned[t.id] = { at: nowIso(), g: t.g };
      got.push(t);
    });
    if (!got.length) return;
    if (!me.equipped) { me.equipped = got[0].id; }
    if (me.slots.length < 3) {
      got.forEach(function (t) { if (me.slots.length < 3 && me.slots.indexOf(t.id) < 0) me.slots.push(t.id); });
    }
    set(K_ME, me);
    got.forEach(function (t) { pendingToast.push(t); });
    if (isVisible()) render();
    flushToast();
  }

  function isVisible() {
    var p = $('#gpPaneTitle');
    return !!(p && !p.hidden);
  }

  /* ---------------- 글자 (번역) ----------------
     non-ko 사용자: 칭호 이름·조건·설명을 기존 앱 자동번역(/api/cheer?tr=1)으로
     한 번씩 옮겨 이 기기에 캐시합니다. 실패하면 한국어 원문 그대로. */
  var trCache = get(K_TR + lang(), {});
  var trBusy = false, trQueue = [];
  function trOn() {
    if (lang() === 'ko') return false;
    var pref = get('dk.signal.tr.on', null);
    return pref === null ? true : !!pref;
  }
  function trGet(text) {
    if (lang() === 'ko' || !trOn() || !text) return '';
    return trCache[text] || '';
  }
  function trAsk(text) {
    if (!text || trCache[text] !== undefined) return;
    trQueue.push(text);
    pumpTr();
  }
  function pumpTr() {
    if (trBusy || !trQueue.length) return;
    trBusy = true;
    var text = trQueue.shift();
    var url = '/api/cheer?tr=1&to=' + encodeURIComponent(lang()) + '&from=ko&text=' + encodeURIComponent(text);
    var done = function (t) {
      trCache[text] = t || '';
      set(K_TR + lang(), trCache);
      trBusy = false;
      if (t) paintTr(text);
      pumpTr();
    };
    try {
      fetch(url, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (d) {
        done(d && d.ok && d.text ? String(d.text).slice(0, 220) : '');
      }).catch(function () { done(''); });
    } catch (e) { done(''); }
    setTimeout(function () { if (trBusy) { trBusy = false; pumpTr(); } }, 9000);
  }
  function paintTr(text) {
    $$('[data-tr]').forEach(function (el) {
      var src = el.getAttribute('data-tr');
      if (src !== text) return;
      var t2 = trCache[src];
      if (t2) el.textContent = t2;
    });
  }

  /* ---------------- 명판 HTML ---------------- */
  function crestSVG(player) {
    var color = { doran: '#F6C544', kanavi: '#58ABF7', showmaker: '#88DBE1', smash: '#B18CFF', delight: '#FF8FBA' }[player] || '#88DBE1';
    var paths = {
      doran: '<path fill-rule="evenodd" d="M12.00 0.80 L2.30 6.40 L2.30 17.60 L12.00 23.20 L21.70 17.60 L21.70 6.40 Z M5.60 12.00 a6.40 6.40 0 1 0 12.80 0 a6.40 6.40 0 1 0 -12.80 0 Z"/>',
      kanavi: '<path fill-rule="evenodd" d="M12.00 0.80 L0.80 12.00 L12.00 23.20 L23.20 12.00 Z M5.40 12.00 a6.60 6.60 0 1 0 13.20 0 a6.60 6.60 0 1 0 -13.20 0 Z"/>',
      showmaker: '<path d="M12.00 0.60 L8.89 8.89 L0.60 12.00 L8.89 15.11 L12.00 23.40 L15.11 15.11 L23.40 12.00 L15.11 8.89 Z"/>',
      smash: '<path fill-rule="evenodd" d="M12.00 0.60 L8.86 4.42 L3.94 3.94 L4.42 8.86 L0.60 12.00 L4.42 15.14 L3.94 20.06 L8.86 19.58 L12.00 23.40 L15.14 19.58 L20.06 20.06 L19.58 15.14 L23.40 12.00 L19.58 8.86 L20.06 3.94 L15.14 4.42 Z M7.40 12.00 a4.60 4.60 0 1 0 9.20 0 a4.60 4.60 0 1 0 -9.20 0 Z"/>',
      delight: '<path fill-rule="evenodd" d="M12 1.6 L21.8 5.3 V12.3 C21.8 17.7 17.5 21.2 12 22.8 C6.5 21.2 2.2 17.7 2.2 12.3 V5.3 Z M5.80 12.10 a6.20 6.20 0 1 0 12.40 0 a6.20 6.20 0 1 0 -12.40 0 Z"/>'
    };
    return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" style="color:' + color + '">' + (paths[player] || paths.showmaker) + '</svg>';
  }
  function crownSVG() {
    return '<svg class="cp-crown" viewBox="0 0 32 20" aria-hidden="true" focusable="false"><path class="cb" d="M3.2 18 L3.2 7.6 Q3.2 5.9 4.9 6.6 L9.6 9.6 Q10.8 10.3 11.4 9.1 L14.9 3.5 Q16 1.6 17.1 3.5 L20.6 9.1 Q21.2 10.3 22.4 9.6 L27.1 6.6 Q28.8 5.9 28.8 7.6 L28.8 18 Q28.8 19 27.8 19 L4.2 19 Q3.2 19 3.2 18 Z"/><circle class="cs" cx="4.4" cy="6.2" r="2.2"/><circle class="cs" cx="16" cy="2.6" r="2.2"/><circle class="cs" cx="27.6" cy="6.2" r="2.2"/></svg>';
  }
  function bowSVG() {
    return '<svg class="cp-bow" viewBox="0 0 26 16" aria-hidden="true" focusable="false"><path d="M12.4 8 C12.4 4.2 9.4 1.6 6.2 1.6 C2.4 1.6 1.2 13.4 6.2 13.4 C9.4 13.4 12.4 11.8 12.4 8 Z"/><path d="M13.6 8 C13.6 4.2 16.6 1.6 19.8 1.6 C23.6 1.6 24.8 13.4 19.8 13.4 C16.6 13.4 13.6 11.8 13.6 8 Z"/><circle cx="13" cy="8" r="2.4"/></svg>';
  }
  function plateHTML(t, opt) {
    opt = opt || {};
    var pin = PIN_OF[t.player] || GRADE_PIN[t.g] || 'pin-normal';
    var title = opt.lockTitle ? '???' : (trGet(t.title) || t.title);
    var key = t.player ? pname(t.player) : '';
    var size = opt.size || 'cp--row';
    return '<span class="cp ' + size + ' ' + GRADE_CLS[t.g] + (t.player ? ' a-' + t.player : '') +
      (opt.lock ? ' is-lock' : '') + ' has-pin' + (opt.fill === false ? '' : ' is-fill') + '"' +
      (opt.ts ? ' style="--ts:' + opt.ts + '"' : '') + '>' +
      '<span class="cp-tl" aria-hidden="true"></span><span class="cp-tr" aria-hidden="true"></span>' +
      (t.g === 'secret' ? crownSVG() : '') + (t.g === 'rare' ? bowSVG() : '') +
      (t.g !== 'normal' ? '<span class="cp-sp a" aria-hidden="true"></span><span class="cp-sp b" aria-hidden="true"></span>' : '') +
      (t.g === 'secret' ? '<span class="cp-sp c" aria-hidden="true"></span>' : '') +
      '<span class="cp-pin" aria-hidden="true"><img src="./assets/pins/' + pin + '.webp" alt="" width="56" height="56" loading="lazy" decoding="async"></span>' +
      '<span class="cp-tx">' + (key ? '<span class="cp-k">' + esc(key) + '</span>' : '') +
      '<span class="cp-t"' + (opt.lockTitle ? '' : ' data-tr="' + esc(t.title) + '"') + '>' + esc(title) + '</span></span>' +
      '<span class="cp-m">' + esc(opt.lock ? T('dkt.lock') : T('dkt.grade.' + t.g)) + '</span></span>';
  }

  /* ---------------- 카드 ---------------- */
  var filter = get('dk.signal.titles.filter', 'all');
  var query = '';
  var PAGE = 24;
  var shown = PAGE;

  function countBy(g) {
    return TITLES.filter(function (t) { return t.g === g; }).length;
  }
  function ownedBy(g) {
    return TITLES.filter(function (t) { return t.g === g && me.owned[t.id]; }).length;
  }

  function cardHTML(t) {
    var got = !!me.owned[t.id];
    var mask = !got && t.g === 'secret';
    var title = mask ? '???' : (trGet(t.title) || t.title);
    var pin = PIN_OF[t.player] || GRADE_PIN[t.g] || 'pin-normal';
    var meta = got
      ? '<i class="cp-tag ' + GRADE_CHIP[t.g] + '">' + esc(T('dkt.grade.' + t.g)) + '</i>' +
        (t.player ? '<span class="cp-pl">' + esc(pname(t.player)) + '</span>' : '')
      : '<i class="cp-tag ' + GRADE_CHIP[t.g] + '">' + esc(T('dkt.lock')) + '</i>' +
        '<span class="cp-card-cond"' + (mask ? '' : '') + '>' + esc(trGet(t.cond) || t.cond) + '</span>';
    return '<article class="cp-card ' + GRADE_CLS[t.g] + (got ? ' has-pin' : ' is-lock') + '" data-title="' + t.id + '" tabindex="0" role="button" aria-label="' + esc(title) + '">' +
      '<span class="cp-card-no">#' + ('0' + t.no).slice(-2) + '</span><span class="cp-card-hole" aria-hidden="true"></span>' +
      '<span class="cp-card-pin"><img src="./assets/pins/' + pin + '.webp" alt="" width="56" height="56" loading="lazy" decoding="async"></span>' +
      '<b class="cp-card-t"' + (mask ? '' : ' data-tr="' + esc(t.title) + '"') + '>' + esc(title) + '</b>' +
      '<span class="cp-card-m">' + meta + '</span></article>';
  }

  function listTitles() {
    return TITLES.filter(function (t) {
      var got = !!me.owned[t.id];
      if (filter === 'own' && !got) return false;
      if (filter === 'lock' && got) return false;
      if (filter === 'normal' || filter === 'rare' || filter === 'secret') { if (t.g !== filter) return false; }
      if (query) {
        var hay = (t.title + ' ' + t.cond + ' ' + t.desc + ' ' + pname(t.player));
        if (hay.toLowerCase().indexOf(query.toLowerCase()) < 0) return false;
      }
      return true;
    });
  }

  function eqPlate(t) {
    if (!t) {
      return '<span class="cp cp--hero g-normal is-lock"><span class="cp-tx"><span class="cp-t">' + esc(T('dkt.noEq')) + '</span></span></span>';
    }
    return plateHTML(t, { size: 'cp--hero', ts: '17.2px' });
  }

  function render() {
    var wrap = $('#gpPaneTitle');
    if (!wrap) return;
    var badge = $('#gpTitleN');
    if (badge) badge.textContent = ownedCount() + '/' + TITLES.length;
    var meBox = $('#dktMe');
    if (meBox) {
      var eq = BY_ID[me.equipped];
      var own = ownedCount();
      var gradeChips = ['normal', 'rare', 'secret'].map(function (g) {
        return '<i class="cp-tag ' + GRADE_CHIP[g] + '">' + esc(T('dkt.grade.' + g)) + ' ' + ownedBy(g) + '/' + countBy(g) + '</i>';
      }).join('');
      var slots = '';
      for (var i = 0; i < 3; i++) {
        var st = BY_ID[me.slots[i]];
        slots += '<span class="cp-slot">' + (st ? plateHTML(st, { size: 'cp--slot', ts: '12.6px' }) :
          '<span class="cp cp--slot is-lock"><span class="cp-tx"><span class="cp-t">' + esc(T('dkt.slotEmpty')) + '</span></span></span>') + '</span>';
      }
      meBox.innerHTML =
        '<div class="cp-who">' +
          '<span class="cp-av" aria-hidden="true">' + esc((me.nick || '?').slice(0, 1)) + '</span>' +
          '<span class="cp-who-t"><b id="dktNick">' + esc(me.nick) + ' <em class="cp-hash">#' + esc(me.tag) + '</em></b>' +
            '<span>' + esc(T('dkt.whoSub')) + '</span></span>' +
          '<button class="cp-rate" type="button" id="dktNickBtn" aria-label="' + esc(T('dkt.nickEdit')) + '"><b>' + Math.round(own / TITLES.length * 100) + '%</b> ' + esc(T('dkt.collect')) + '</button>' +
        '</div>' +
        '<div class="cp-eq"><div class="cp-eq-h"><b>' + esc(T('dkt.eqTitle')) + '</b><em>' + esc(T('dkt.eqOn')) + '</em></div>' +
          '<div class="cp-hero-wrap">' + eqPlate(eq) + '</div>' +
          (eq ? '<p class="cp-cond" data-tr="' + esc(eq.cond) + '">' + esc(trGet(eq.cond) || eq.cond) + '</p>' : '') +
        '</div>' +
        '<div class="cp-slots"><span class="cp-slots-h"><b>' + esc(T('dkt.slots')) + '</b><span>' + esc(T('dkt.slotsSub')) + '</span></span>' + slots + '</div>' +
        '<div class="cp-sum"><span class="cp-sum-t"><b>' + esc(T('dkt.collectTitle')) + '</b><span><b>' + own + '</b> / ' + TITLES.length + '</span></span>' +
          '<span class="cp-bar" aria-hidden="true">' +
            '<i class="is-n" style="flex:' + ownedBy('normal') + '"></i><i class="is-r" style="flex:' + ownedBy('rare') + '"></i>' +
            '<i class="is-s" style="flex:' + ownedBy('secret') + '"></i><i class="is-e" style="flex:' + (TITLES.length - own) + '"></i></span>' +
          '<span class="cp-chips">' + gradeChips + '</span></div>';
    }

    var dex = $('#dktDex');
    if (dex) {
      var list = listTitles();
      var chips = [
        ['all', T('dkt.fAll') + ' ' + TITLES.length],
        ['normal', T('dkt.grade.normal') + ' ' + countBy('normal')],
        ['rare', T('dkt.grade.rare') + ' ' + countBy('rare')],
        ['secret', T('dkt.grade.secret') + ' ' + countBy('secret')],
        ['own', T('dkt.fOwn') + ' ' + ownedCount()],
        ['lock', T('dkt.fLock') + ' ' + (TITLES.length - ownedCount())]
      ].map(function (c) {
        return '<button class="cp-chip' + (filter === c[0] ? ' is-on' : '') + '" type="button" data-dkt-filter="' + c[0] + '">' + esc(c[1]) + '</button>';
      }).join('');
      var head = '<div class="cp-head"><h3>' + esc(T('dkt.dexTitle')) + '</h3><span class="cp-n">' + list.length + ' / ' + TITLES.length + '</span></div>' +
        '<p class="cp-sub">' + esc(T('dkt.dexSub')) + '</p>' +
        '<div class="cp-tabs" role="tablist">' + chips + '</div>' +
        '<div class="cp-search"><input id="dktSearch" type="search" value="' + esc(query) + '" placeholder="' + esc(T('dkt.search')) + '" aria-label="' + esc(T('dkt.search')) + '"></div>';
      var cards = list.slice(0, shown).map(cardHTML).join('');
      var more = list.length > shown ? '<button class="cp-more" type="button" id="dktMore">' + esc(T('dkt.more')) + '</button>' : '';
      dex.innerHTML = head + '<div class="cp-cards">' + (cards || '<p class="cp-sub">' + esc(T('dkt.empty')) + '</p>') + '</div>' + more;
      /* 보이는 카드의 이름·조건만 번역 요청 (최대 24개) */
      list.slice(0, shown).slice(0, 24).forEach(function (t) { if (!me.owned[t.id] || true) { trAsk(t.title); trAsk(t.cond); } });
    }
    bind();
  }

  /* ---------------- 상세 시트 ---------------- */
  function openDetail(id) {
    var t = BY_ID[id];
    if (!t) return;
    var got = !!me.owned[t.id];
    var mask = !got && t.g === 'secret';
    var sheet = $('#dktSheet');
    if (!sheet) return;
    var body = $('#dktSheetBody');
    body.innerHTML =
      '<div class="cp-dt-plate">' + plateHTML(t, { size: 'cp--hero', ts: '16px', lock: !got, lockTitle: mask }) + '</div>' +
      '<p class="cp-dt-desc" data-tr="' + esc(t.desc) + '">' + esc(trGet(t.desc) || t.desc) + '</p>' +
      '<div class="cp-dt-rows">' +
        '<div><span>' + esc(T('dkt.dtCond')) + '</span><b data-tr="' + esc(t.cond) + '">' + esc(trGet(t.cond) || t.cond) + '</b></div>' +
        '<div><span>' + esc(T('dkt.dtGrade')) + '</span><b>' + esc(T('dkt.grade.' + t.g)) + '</b></div>' +
        (t.player ? '<div><span>' + esc(T('dkt.dtPlayer')) + '</span><b>' + esc(pname(t.player)) + '</b></div>' : '') +
        '<div><span>' + esc(T('dkt.dtState')) + '</span><b>' + esc(got ? T('dkt.owned') : T('dkt.lock')) + '</b></div>' +
      '</div>' +
      (got
        ? '<div class="cp-dt-btns"><button class="cp-btn is-p" type="button" data-dkt-equip="' + t.id + '">' + esc(T('dkt.equip')) + '</button>' +
          '<button class="cp-btn" type="button" data-dkt-slot="' + t.id + '">' + esc(T('dkt.slotAdd')) + '</button></div>'
        : '<p class="cp-dt-note">' + esc(T('dkt.lockNote')) + '</p>');
    sheet.hidden = false;
    document.body.classList.add('is-sheet');
  }
  function closeDetail() {
    var sheet = $('#dktSheet');
    if (sheet) sheet.hidden = true;
    document.body.classList.remove('is-sheet');
  }

  /* ---------------- 닉네임 시트 ---------------- */
  function openNick() {
    var s = $('#dktNickSheet');
    if (!s) return;
    var inp = $('#dktNickInput');
    if (inp) inp.value = me.nick || '';
    s.hidden = false;
    document.body.classList.add('is-sheet');
    if (inp) setTimeout(function () { try { inp.focus({ preventScroll: true }); } catch (e) {} }, 80);
  }
  function closeNick() {
    var s = $('#dktNickSheet');
    if (s) s.hidden = true;
    document.body.classList.remove('is-sheet');
  }
  function saveNick() {
    var inp = $('#dktNickInput');
    var v = (inp ? inp.value : '').replace(/\s+/g, ' ').trim().slice(0, 10);
    if (v) me.nick = v;
    set(K_ME, me);
    closeNick();
    render();
    toast(T('dkt.nickSaved'), null);
  }

  /* ---------------- 토스트 ---------------- */
  var toastTimer = null;
  function flushToast() {
    if (!pendingToast.length) return;
    var t = pendingToast.shift();
    toast(T('dkt.gotToast') + ' · ' + T('dkt.grade.' + t.g), t);
    setTimeout(flushToast, 1200);
  }
  function toast(msg, t) {
    var el = $('#dktToast');
    if (!el) return;
    el.innerHTML = '<div class="cp-toast-h"><b>' + esc(msg) + '</b><button type="button" data-dkt-toast-go="' + (t ? t.id : '') + '">' + esc(T('dkt.view')) + '</button></div>' +
      (t ? plateHTML(t, { size: 'cp--row', ts: '13px' }) : '');
    el.hidden = false;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); setTimeout(function () { el.hidden = true; }, 350); }, 4200);
  }

  /* ---------------- 이벤트 ---------------- */
  function bind() {
    var panel = $('#gpPaneTitle');
    if (!panel) return;
    $$('[data-dkt-filter]', panel).forEach(function (b) {
      b.onclick = function () { filter = b.getAttribute('data-dkt-filter'); set('dk.signal.titles.filter', filter); shown = PAGE; render(); };
    });
    var more = $('#dktMore', panel);
    if (more) more.onclick = function () { shown += PAGE; render(); };
    var s = $('#dktSearch', panel);
    if (s) {
      s.oninput = function () { query = s.value.trim(); shown = PAGE; var pos = s.selectionStart; render(); var n = $('#dktSearch'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} } };
    }
    $$('[data-title]', panel).forEach(function (c) {
      c.onclick = function () { openDetail(c.getAttribute('data-title')); };
      c.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(c.getAttribute('data-title')); } };
    });
    var nb = $('#dktNickBtn', panel);
    if (nb) nb.onclick = openNick;
    var sh = $('#dktSheet');
    if (sh) {
      $$('[data-dkt-equip]', sh).forEach(function (b) {
        b.onclick = function () { me.equipped = b.getAttribute('data-dkt-equip'); set(K_ME, me); closeDetail(); render(); };
      });
      $$('[data-dkt-slot]', sh).forEach(function (b) {
        b.onclick = function () {
          var id = b.getAttribute('data-dkt-slot');
          var i = me.slots.indexOf(id);
          if (i >= 0) me.slots.splice(i, 1);
          else { me.slots.push(id); if (me.slots.length > 3) me.slots = me.slots.slice(-3); }
          set(K_ME, me); closeDetail(); render();
        };
      });
    }
    var ns = $('#dktNickSave');
    if (ns) ns.onclick = saveNick;
    var tst = $('#dktToast');
    if (tst && !tst._bound) {
      tst._bound = true;
      tst.onclick = function (e) {
        var go = e.target.closest ? e.target.closest('[data-dkt-toast-go]') : null;
        if (go && go.getAttribute('data-dkt-toast-go')) openDetail(go.getAttribute('data-dkt-toast-go'));
        tst.classList.remove('is-on');
        setTimeout(function () { tst.hidden = true; }, 320);
      };
    }
  }

  /* 바깥 클릭·Esc 닫기 */
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('[data-dkt-close]')) { closeDetail(); closeNick(); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var sh = $('#dktSheet'), ns = $('#dktNickSheet');
    if (sh && !sh.hidden) closeDetail();
    if (ns && !ns.hidden) closeNick();
  });

  /* ---------------- 방문·게임 기록 ---------------- */
  function markVisit() {
    var d = new Date();
    var day = today();
    var v = get('dk.signal.visit.v1', { days: [], dawn: {}, streak: 0, last: '' });
    if (!Array.isArray(v.days)) v.days = [];
    if (v.days.indexOf(day) < 0) v.days.push(day);
    if (v.days.length > 400) v.days = v.days.slice(-400);
    var y = new Date(d.getTime() - 86400000);
    var yd = y.getFullYear() + '-' + ('0' + (y.getMonth() + 1)).slice(-2) + '-' + ('0' + y.getDate()).slice(-2);
    if (v.last !== day) {
      v.streak = (v.last === yd) ? (Number(v.streak || 0) + 1) : 1;
      v.last = day;
    }
    var h = d.getHours();
    if (h >= 0 && h < 5) { v.dawn[day] = true; }
    set('dk.signal.visit.v1', v);
    ct['visit.days'] = v.days.length;
    ct['visit.streak'] = Math.max(Number(ct['visit.streak'] || 0), Number(v.streak || 0));
    if (h === 3) ct['visit.dawn3'] = 1;
    saveCt();
    evaluate();
  }

  /* 굿즈 오픈런 결과 (games/goods.html → postMessage) */
  function goodsResult(r) {
    if (!r) return;
    bump('goods.plays', 1);
    if (r.mode) {
      if (r.win) {
        bump('goods.win.' + r.mode, 1);
        bump('goods.wins', 1);
        var ws = Number(ct['goods.winStreak'] || 0) + 1;
        ct['goods.winStreak'] = ws;
        if (r.mode === 'real') ct['goods.winStreakReal'] = Number(ct['goods.winStreakReal'] || 0) + 1;
        else ct['goods.winStreakReal'] = 0;
        ct['goods.failStreak'] = 0;
        if (r.ms != null) { ct['goods.lastWinMs'] = Number(r.ms); if (r.ms <= 4000) bump('goods.fastWin4', 1); }
        if (r.afterRecords) bump('goods.afterRecords', 1);
        if (!r.refreshed) bump('goods.noRefreshWin', 1);
        if (r.cancel) bump('goods.cancelWin', 1);
        if (r.price) setMax('goods.price200k', Number(r.price) >= 200000 ? 1 : 0);
        if (r.price && Number(r.price) <= 50000) bump('goods.cheap', 1);
        if (r.mark) {
          bump('goods.mark.' + r.mark, 1);
          goodsBuy[r.mark] = goodsBuy[r.mark] || {};
          if (r.pid) goodsBuy[r.mark][r.pid] = 1;
          set('dk.signal.goods.buy.v1', goodsBuy);
          ct['goods.uniq.' + r.mark] = Object.keys(goodsBuy[r.mark]).length;
          ct['goods.uniqAll'] = goodsUniqueAll();
        }
        if (r.goalHit) bump('goods.goalHit', 1);
        if (r.wrong) bump('goods.wrongBuy', 1);
        if (r.quick) {
          if (r.quick <= 500) bump('goods.quick500', 1);
          if (r.quick <= 1000) bump('goods.quick1000', 1);
          if (r.quick <= 100) bump('goods.quick100', 1);
          if (r.quick <= 90) bump('goods.quick90', 1);
        }
        if (r.hellCancel) bump('goods.win.hell', 1);
        if (r.hour >= 0 && r.hour < 5) bump('goods.dawnWins', 1);
      } else {
        bump('goods.fail', 1);
        ct['goods.winStreak'] = 0;
        if (r.reason === 'soldout') bump('goods.soldout', 1);
        if (r.reason === 'payfail' || r.reason === 'timeout') { bump('goods.payFail', 1); ct['goods.payFailStreak'] = Number(ct['goods.payFailStreak'] || 0) + 1; }
        else ct['goods.payFailStreak'] = 0;
        if (r.reason === 'cart') bump('goods.cartFail', 1);
        if (r.reason === 'early') bump('goods.earlyClick', 1);
      }
    }
    if (r.refresh) setMax('goods.refreshMax', Number(r.refresh));
    if (r.goalChanges) setMax('goods.goalChange', Number(r.goalChanges));
    saveCt();
    evaluate();
  }

  /* 롤파크 티켓팅 결과 (games/ticketing.html → postMessage) */
  function ticketResult(r) {
    if (!r) return;
    bump('ticket.plays', 1);
    if (r.win) {
      bump('ticket.wins', 1);
      bump('ticket.win.' + (r.mode || 'practice'), 1);
      if (r.deadline3) bump('ticket.deadline3', 1);
    } else {
      if (r.reason === 'iseon') bump('ticket.iseonjwa', 1);
      if (r.reason === 'auto') bump('ticket.autoFail', 1);
    }
    if (r.queueDone) bump('ticket.queueDone', 1);
    evaluate();
  }

  /* 앱의 다른 기능에서 부르는 작은 기록들 */
  function track(key, n) { bump(key, n); }
  function setOnce(key) { if (!ct[key]) bump(key, 1); }

  function markPlayer(pid) {
    if (!pid) return;
    var m = get('dk.signal.mypick.v1', { hist: [], first: '' });
    if (!Array.isArray(m.hist)) m.hist = [];
    if (m.hist.indexOf(pid) < 0) m.hist.push(pid);
    if (!m.first) m.first = pid;
    set('dk.signal.mypick.v1', m);
    ct['mypick.all5'] = (m.hist.length >= 5) ? 1 : 0;
    var days = 0;
    try { days = Math.floor((Date.now() - new Date(m.since || Date.now()).getTime()) / 86400000); } catch (e) {}
    if (m.first === pid) {
      if (!m.since) { m.since = nowIso(); set('dk.signal.mypick.v1', m); }
      ct['mypick.sameDays'] = Math.max(Number(ct['mypick.sameDays'] || 0), days);
    }
    saveCt();
    evaluate();
  }

  /* ---------------- 초기화 ---------------- */
  function init() {
    markVisit();
    evaluate();
    if (global.I18N && global.I18N.onChange) {
      global.I18N.onChange(function () { trCache = get(K_TR + lang(), {}); if (isVisible()) render(); });
    }
    /* iframe 게임 결과 */
    global.addEventListener('message', function (e) {
      var d = e && e.data;
      if (!d || typeof d !== 'object') return;
      if (d.type === 'goods-result') goodsResult(d.r || d);
      else if (d.type === 'tk-result') ticketResult(d.r || d);
    });
    render();
  }

  global.DKT = {
    init: init,
    render: render,
    evaluate: evaluate,
    bump: bump,
    setMax: setMax,
    track: track,
    setOnce: setOnce,
    markPlayer: markPlayer,
    goodsResult: goodsResult,
    ticketResult: ticketResult,
    me: function () { return me; },
    counters: function () { return ct; },
    open: openDetail,
    lang: lang
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
