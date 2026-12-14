/* =====================================================================
   🗓️ 주간 한정 히든 칭호 — 매주 월요일 20:00 · 선착순 50개 (v3.62.0)
   =====================================================================
   · 서버(/api/ticketing?weekly=1)가 주차·잔여·내 순번을 내려 줍니다.
     오픈 전·마감 뒤 미보유 주차는 서버가 이름 자체를 비워서 보냅니다.
   · 구매(POST { action:'weekly', week, device })는 Redis INCR 로 정확히 50명.
   · 시안: work/dk-v362-cute-mockup/weekly-mockup/ — 클래스 이름을 그대로 씁니다.
   ===================================================================== */
(function (global) {
  'use strict';

  /* v3.63 — 수아 님 지시(12-12): 주간 한정 칭호를 다시 켭니다.
   *  · 12/14(월) 20:00 오픈 전에는 서버가 이름을 비워 보내므로 '🔒 ???' 로 보입니다.
   *  · 주인장 모드(수아 님 기기)에서만 12주 전체가 미리보기로 보입니다. */
  var WEEK_VISIBLE = true;
  if (!WEEK_VISIBLE) { try { var _m = document.getElementById('wkMount'); if (_m) _m.hidden = true; } catch (e) {} return; }

  var K = 'dk.signal.weekly.v1';
  var state = { loading: false, data: null, err: '', busy: false, tick: null };

  /* W01 — 2026-12-12 수아 님 최종 확정 이름의 10개국어 표기 */
  var W01 = {
    ko: ['1호 시크릿 티켓', '딮기 시그널 첫 번째 한정판의 주인, 단 50자리'],
    en: ['Secret Ticket No. 1', "Owner of DK Signal's first limited edition — only 50 seats"],
    ja: ['1番目のシークレットチケット', 'DKシグナル初の限定版の持ち主、たった50席'],
    zh: ['1号秘密门票', 'DK Signal首个限定版的主人，仅50席'],
    tw: ['1號祕密門票', 'DK Signal首個限定版的主人，僅50席'],
    vi: ['Vé Bí Mật Số 1', 'Chủ nhân phiên bản giới hạn đầu tiên của DK Signal, chỉ 50 suất'],
    es: ['Ticket secreto N.º 1', 'El dueño de la primera edición limitada de DK Signal, solo 50 plazas'],
    pt: ['Ingresso Secreto Nº 1', 'O dono da primeira edição limitada do DK Signal, apenas 50 vagas'],
    th: ['ตั๋วลับใบที่ 1', 'เจ้าของลิมิเต็ดชั่วแรกของ DK Signal เพียง 50 ที่นั่ง'],
    id: ['Tiket Rahasia No. 1', 'Pemilik edisi terbatas pertama DK Signal, hanya 50 kursi']
  };
  function w01Title(ko) {
    if (ko !== '1호 시크릿 티켓') return ko;
    var L = global.I18N ? global.I18N.lang : 'ko';
    return (W01[L] || W01.en)[0];
  }
  /* v3.63.4 — 12주 이름 모두 10개국어 (i18n-titles.js dkt.wt.*) */
  function weekTitle(w) {
    if (!w) return '???';
    var k = 'dkt.wt.' + w.id;
    var v = '';
    try { v = global.I18N ? global.I18N.t(k) : ''; } catch (e) { v = ''; }
    return (v && v !== k) ? v : (w.title || '???');
  }
  function w01Desc(ko) {
    if (!ko || ko.indexOf('딮기 시그널 첫') < 0) return ko;
    var L = global.I18N ? global.I18N.lang : 'ko';
    return (W01[L] || W01.en)[1];
  }

  function T(k, v) { try { return global.I18N ? global.I18N.t(k, v) : k; } catch (e) { return k; } }
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function pad(n) { return ('0' + n).slice(-2); }
  function device() {
    try {
      var d = JSON.parse(localStorage.getItem('dk.signal.device') || '""');
      if (typeof d === 'string' && d) return d;
    } catch (e) {}
    var v = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    try { localStorage.setItem('dk.signal.device', JSON.stringify(v)); } catch (e) {}
    return v;
  }
  function local(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function setLocal(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  function left(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    var d = Math.floor(s / 86400); s -= d * 86400;
    var h = Math.floor(s / 3600); s -= h * 3600;
    var m = Math.floor(s / 60); s -= m * 60;
    return (d > 0 ? d + T('dkt.dayShort') + ' ' : '') + pad(h) + ':' + pad(m) + ':' + pad(s);
  }

  /* titles.js 는 JSON.stringify 로 저장합니다 — 따옴표를 벗겨야 헤더 서명이 맞습니다 */
  function ownerToken() {
    try {
      var v = localStorage.getItem('dk.signal.owner.token');
      if (!v) return '';
      try { v = JSON.parse(v); } catch (e) { /* 옛 값은 그대로 */ }
      return String(v || '').replace(/^"|"$/g, '');
    } catch (e) { return ''; }
  }
  function fetchStatus() {
    if (state.loading) return;
    state.loading = true;
    render();
    var url = '/api/ticketing?weekly=1&device=' + encodeURIComponent(device()) + '&_=' + Date.now();
    var h = {};
    var tk = ownerToken();
    if (tk) h['X-Owner-Token'] = tk;   /* v3.63 — 주인장 모드면 12주 전체를 미리보기 */
    fetch(url, { cache: 'no-store', headers: h }).then(function (r) { return r.json(); }).then(function (d) {
      state.loading = false;
      if (!d || !d.ok) { state.err = (d && d.error) || 'error'; }
      else { state.data = d; state.err = ''; }
      render();
    }).catch(function () { state.loading = false; state.err = 'network'; render(); });
  }

  function claim(week) {
    if (state.busy) return;
    state.busy = true;
    var btn = $('#wkClaim');
    if (btn) { btn.disabled = true; }
    fetch('/api/ticketing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-App-Version': '3.62.0' },
      body: JSON.stringify({ action: 'weekly', week: week, device: device() })
    }).then(function (r) { return r.json(); }).then(function (d) {
      state.busy = false;
      if (d && d.ok) {
        var hist = local(K, {});
        if (!hist || typeof hist !== 'object' || hist.week) hist = {};
        hist[week] = { seq: d.seq, at: new Date().toISOString() };
        setLocal(K, hist);
        fetchStatus();
        toast(T('dkt.wkGot', { n: d.seq }));
      } else {
        toast(d && d.error === 'soldout' ? T('dkt.wkSoldout') : T('dkt.wkFail'));
        fetchStatus();
      }
    }).catch(function () { state.busy = false; toast(T('dkt.wkFail')); render(); });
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

  /* 주차 전용 핀(서버가 공개된 주차에만 내려 줍니다) → 없으면 이모지 코인 */
  function coin(cur, d) {
    if (cur.pin) {
      return '<img src="./assets/pins/' + esc(cur.pin) + '.webp" alt="" width="56" height="56" loading="lazy" decoding="async">';
    }
    if (cur.emoji) return '<span class="wk-emo" aria-hidden="true">' + esc(cur.emoji) + '</span>';
    return '<img src="./assets/pins/pin-secret.webp" alt="" width="56" height="56" loading="lazy" decoding="async">';
  }

  function heroHTML(d) {
    var cur = d.weeks[d.current] || d.weeks[0];
    /* v3.63 — 주인장 모드: 아직 안 열린 주차도 이름·핀을 미리 봅니다 */
    /* v3.63 — 오픈 전(잠금) 주차는 이름·핀을 숨긴 채 '오픈까지' 카운트다운만 보여 줍니다.
     *  주인장 모드(preview)에서는 이름까지 미리 보입니다. */
    var pre = cur.state === 'preview' || cur.state === 'lock';
    var mine = d.mySeq > 0;
    var sold = cur.remaining <= 0;
    var pct = Math.round(cur.sold / d.limit * 100);
    /* v3.67.3 — 오픈 중에는 '받을 수 있는' 시각(화 00:00 · endsAt)까지 보여 줍니다.
     *  예전에는 다음 주 오픈(closesAt)까지라 '마감까지 6일' 처럼 실제와 달랐습니다. */
    var cdAt = pre ? cur.opensAt : ((Number(cur.endsAt) || 0) > Date.now() ? cur.endsAt : cur.closesAt);
    var cta = pre
      ? '<button class="wk-btn is-main" type="button" disabled>' + esc(T(d.owner ? 'dkt.wkPreview' : 'dkt.wkPreOpen')) + '</button>'
      : (mine
        ? '<button class="wk-btn is-main is-got" type="button" disabled>' + esc(T('dkt.wkMine', { n: d.mySeq })) + '</button>'
        : (sold
          ? '<button class="wk-btn is-main" type="button" disabled>' + esc(T('dkt.wkSoldoutBtn')) + '</button>'
          : '<button class="wk-btn is-main" type="button" id="wkGo">' + esc(T('dkt.wkGoGoods')) + ' <span aria-hidden="true">›</span></button>'));
    return '' +
      '<section class="wk-hero card" aria-labelledby="wkHeroT">' +
        '<span class="wk-bg" aria-hidden="true"></span>' +
        '<div class="wk-line">' +
          '<span class="wk-badge"><span class="wk-flame" aria-hidden="true">🔥</span><b id="wkHeroT">' + esc(T('dkt.wkKicker')) + '</b>' +
            '<i class="wk-pill">' + esc(T('dkt.wkLimit', { n: d.limit })) + '</i></span>' +
          '<span class="wk-season">S' + d.season + ' · <b>' + esc(cur.id) + '</b></span>' +
        '</div>' +
        '<p class="wk-open"><span aria-hidden="true">🗓️</span> ' + esc(T('dkt.wkSub')) + '</p>' +
        '<div class="wk-body">' +
          '<div class="wk-plate' + (cur.title ? '' : ' wk-plate--lock') + '">' +
            '<span class="cp cp--hero g-secret' + (cur.title ? '' : ' is-lock') + ' has-pin">' +
              '<span class="cp-tl" aria-hidden="true"></span><span class="cp-tr" aria-hidden="true"></span>' +
              '<span class="cp-pin" aria-hidden="true">' + coin(cur, d) + '</span>' +
              '<span class="cp-tx"><span class="cp-k">SEASON 0' + d.season + ' · ' + esc(cur.id) + ' · ' + esc(T('dkt.grade.secret')) + '</span>' +
              '<span class="cp-t">' + esc(cur.title ? weekTitle(cur) : '???') + '</span></span>' +
              (mine ? '<span class="cp-m">#' + pad(d.mySeq) + '/' + d.limit + '</span>' : '') +
            '</span>' +
          '</div>' +
          '<div class="wk-side">' +
            '<div class="wk-cd-row">' +
              '<span class="wk-cd-l"><span class="wk-live" aria-hidden="true"></span><b>' + esc(pre ? T('dkt.wkUntilOpen') : (mine || sold ? T('dkt.wkClosedAt') : T('dkt.wkUntil'))) + '</b></span>' +
              '<b class="wk-cd" id="wkCd" data-at="' + cdAt + '">--:--:--</b>' +
            '</div>' +
            '<div class="wk-gauge">' +
              '<div class="wk-gauge-h"><span>' + esc(T('dkt.wkLeft')) + '</span><b>' + cur.remaining + '</b><i>/ ' + d.limit + '</i>' +
                '<em>' + esc(T('dkt.wkSoldN', { n: cur.sold })) + '</em></div>' +
              '<span class="wk-bar" role="img" aria-label="' + cur.remaining + ' / ' + d.limit + '"><i style="width:' + pct + '%"></i></span>' +
              (cur.desc ? '<p class="wk-gauge-n">' + esc(w01Desc(cur.desc)) + '</p>' : '') +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="wk-acts">' + cta + '</div>' +
        '<p class="wk-cap">' + esc(T('dkt.wkGoNote')) + '</p>' +
      '</section>';
  }

  function weekName(w) {
    if (w.title) return w.emoji + ' ' + weekTitle(w);
    return '🔒 ???';
  }

  function archHTML(d) {
    var tiles = d.weeks.map(function (w) {
      var cls = w.state === 'now' || w.state === 'mine' ? 'is-now' : (w.seq === d.current + 1 ? 'is-next' : 'is-lock');
      var label = w.state === 'now' ? T('dkt.wkTileNow') : (w.state === 'mine' ? '#' + pad(w.mine) :
        (w.seq === d.current + 1 ? T('dkt.wkTileLock') : (w.state === 'soldout' ? T('dkt.wkTileOut') : '???')));
      return '<span class="wk-tile ' + cls + '"><b>' + esc(w.id) + '</b><i aria-hidden="true">' + esc(w.emoji || '?') + '</i><em>' + esc(label) + '</em></span>';
    }).join('');
    /* 아카이브 줄은 지금·다음 주·지난/획득 주차만 — 잠긴 9주는 위 타일로 충분합니다.
     *  v3.63 주인장 모드는 12주 전체를 보여 줍니다. */
    var rows = d.weeks.filter(function (w) { return d.owner || w.state !== 'lock' || w.seq === d.current + 1; }).map(function (w) {
      var mine = w.mine > 0;
      var pre = w.state === 'preview';
      var cls = mine || w.state === 'now' ? 'is-now' : (w.state === 'lock' ? 'is-next' : (w.state === 'soldout' ? 'is-miss' : 'is-past'));
      var chip = mine ? '#' + pad(w.mine) + '/' + d.limit : (w.state === 'now' && w.remaining > 0 ? w.remaining + ' ' + T('dkt.wkLeftShort') : (w.state === 'lock' ? '🔒' : (pre ? T('dkt.wkPreview') : '50/50')));
      var em = w.state === 'lock' ? T('dkt.wkRowLock') : (mine ? T('dkt.wkRowMine', { n: w.mine }) : (pre ? T('dkt.wkPreview') : (w.remaining > 0 ? T('dkt.wkRowOpen', { n: w.remaining }) : T('dkt.wkRowOut'))));
      return '<div class="wk-row ' + cls + '">' +
        '<span class="wk-w">' + esc(w.id) + '</span>' +
        '<span class="wk-row-t"><b>' + esc(mine ? (w.emoji + ' ' + weekTitle(w)) : weekName(w)) + '</b><em>' + esc(em) + '</em>' +
          (w.state === 'now' && w.remaining > 0 ? '<span class="wk-row-bar" aria-hidden="true"><i style="width:' + Math.round(w.sold / d.limit * 100) + '%"></i></span>' : '') +
        '</span>' +
        '<span class="wk-chip ' + (mine ? 'is-gold' : (w.state === 'now' ? 'is-live' : (w.state === 'lock' ? 'is-lock' : 'is-miss'))) + '">' + esc(chip) + '</span>' +
      '</div>';
    }).join('');
    return '<section class="wk-arch card" aria-labelledby="wkArchH">' +
      '<div class="wk-arch-h"><h3 id="wkArchH">' + esc(T('dkt.wkArch')) + '</h3><span class="wk-n">' + esc(T('dkt.wkArchN')) + '</span></div>' +
      '<p class="wk-flow"><span class="wk-step"><i class="wk-num" aria-hidden="true">1</i>' + esc(T('dkt.wkStep1')) + '</span><span class="wk-arrow" aria-hidden="true">→</span>' +
        '<span class="wk-step is-2"><i class="wk-num" aria-hidden="true">2</i>' + esc(T('dkt.wkStep2')) + '</span><span class="wk-arrow" aria-hidden="true">→</span>' +
        '<span class="wk-step is-3"><i class="wk-num" aria-hidden="true">3</i>' + esc(T('dkt.wkStep3')) + '</span></p>' +
      '<div class="wk-tiles">' + tiles + '</div>' +
      '<div class="wk-rows">' + rows + '</div>' +
      '<p class="wk-foot">' + esc(T('dkt.wkFoot')) + '</p>' +
    '</section>';
  }

  function render() {
    var mount = $('#wkMount');
    if (!mount) return;
    if (!state.data) {
      mount.innerHTML = '<section class="wk-hero card wk-hero--load"><p class="wk-open">' +
        (state.err ? esc(T('dkt.wkErr')) : esc(T('dkt.wkLoading'))) + '</p>' +
        (state.err ? '<div class="wk-acts"><button class="wk-btn is-main" type="button" id="wkRetry">' + esc(T('dkt.wkRetry')) + '</button></div>' : '') + '</section>';
      var rb = $('#wkRetry');
      if (rb) rb.onclick = function () { state.err = ''; fetchStatus(); };
      return;
    }
    var d = state.data;
    mount.innerHTML = heroHTML(d) + archHTML(d);
    var b = $('#wkClaim');
    if (b) b.onclick = function () { claim(d.weeks[d.current] ? d.weeks[d.current].id : 'W01'); };
    /* v3.64.0 — 받는 곳은 🛍️ 굿즈 오픈런 화면 하나. 도감은 받은 뒤 저장되는 곳입니다. */
    var go = $('#wkGo');
    if (go) go.onclick = function () {
      try { if (global.DKG && global.DKG.open) { global.DKG.open(); return; } } catch (e) {}
      try { global.dispatchEvent(new CustomEvent('dk-goods-open')); } catch (e) {}
    };
    tickClock();
    if (!state.tick) state.tick = setInterval(tickClock, 1000);
  }

  function tickClock() {
    var el = $('#wkCd');
    if (!el) return;
    var at = Number(el.getAttribute('data-at')) || 0;
    el.textContent = left(at - Date.now());
  }

  /* 보이는 순간에만 1회 조회하고, 탭을 떠나면 시계를 멈춥니다(폴링 없음) */
  var loadedAt = 0;
  /* v3.63 — 주인장 모드로 바뀌면 12주 전체를 다시 받아 미리보기로 그립니다 */
  try {
    document.addEventListener('dk-owner-changed', function () {
      state.data = null; loadedAt = 0;
      if (!document.getElementById('wkMount')) return;
      fetchStatus();
    });
  } catch (e) {}
  function open() {
    var mount = $('#wkMount');
    if (!mount) return;
    var stale = !loadedAt || Date.now() - loadedAt > 60000;
    if (!state.data || stale) { loadedAt = Date.now(); fetchStatus(); }
    else render();
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (state.tick) { clearInterval(state.tick); state.tick = null; } }
    else if ($('#gpPaneTitle') && !$('#gpPaneTitle').hidden) { loadedAt = 0; open(); }
  });

  if (global.I18N && global.I18N.onChange) global.I18N.onChange(function () { if (state.data) render(); });

  /* v3.64.0 — 굿즈 오픈런에서 주간 한정을 받으면 도감 쪽 숫자도 바로 맞춥니다 */
  try {
    global.addEventListener('message', function (e) {
      var d = e && e.data;
      if (!d || typeof d !== 'object' || d.type !== 'weekly-claim') return;
      state.data = null; loadedAt = 0;
      if (document.getElementById('wkMount')) fetchStatus();
    });
  } catch (e) {}

  global.DKW = { open: open, render: render, claim: claim, state: state };
})(window);
