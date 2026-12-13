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
  /* v3.63 — 장착 칭호의 표시 문구를 다른 화면(랭킹·응원)이 그대로 쓸 수 있게 저장 */
  var K_BADGE = 'dk.signal.titles.badge';
  /* v3.63 — 주인장(운영자) 모드: 관리자 PIN 을 한 번 확인하고 받은 서명 토큰 */
  var K_OWNER = 'dk.signal.owner';
  var K_OWNER_TOKEN = 'dk.signal.owner.token';

  var TITLES = D.titles;
  /* v3.63 — 🚗 딮붕이1 은 100종 도감 밖의 '완주 칭호'(D.special). 목록 맨 앞에 보여 줍니다. */
  var SPECIAL = D.special || [];
  var ALL = SPECIAL.concat(TITLES);
  /* v3.64.0 — 주간 한정 히든 12주. 101종 집계(ALL)에는 넣지 않고,
   *  굿즈 오픈런에서 받은 주차만 이 기기의 '가진 칭호'로 도감 카드에 나타납니다. */
  var WK_PIN = {
    W01: 'wk/w01-ticket', W02: 'pin-doran', W03: 'pin-kanavi', W04: 'pin-showmaker',
    W05: 'pin-smash', W06: 'pin-delight', W07: 'wk/w07-rabbit', W08: 'wk/w08-mood',
    W09: 'wk/w09-watch', W10: 'wk/w10-flame', W11: 'wk/w11-goldticket', W12: 'wk/w12-roster'
  };
  var WEEKLY = (D.weekly || []).map(function (w) {
    return { id: w.id, no: 0, emoji: w.emoji, title: w.title, g: 'secret', grade: '시크릿', wk: true, seq: w.seq, player: '', cond: '', desc: '', pin: WK_PIN[w.id] || 'pin-secret' };
  });
  var BY_ID = {};
  ALL.forEach(function (t) { BY_ID[t.id] = t; });
  WEEKLY.forEach(function (t) { BY_ID[t.id] = t; });

  /* ---------------- v3.64.2 칭호 이름 역매핑 (101종 × 10개국어 + 주간 12주) --------------
   *  응원 글에는 칭호 이름이 '쓴 사람의 언어' 문자열로 저장돼 있습니다
   *  (딮붕이1 · Ddimbungi 1 · ドトリ団 入団 …). 보는 사람의 UI 언어가 다르면
   *  그 글만 다른 언어로 튀어 보이므로, 이름 표를 거꾸로 훑어 ID 를 찾아
   *  지금 언어의 이름으로 다시 그립니다(이제 저장하는 글은 titleId 도 함께 남습니다).
   *  비교는 공백·이모지·대소문자를 지운 뒤 합니다('딮붕이 1' == '딮붕이1'). */
  function normName(s) {
    var t = String(s == null ? '' : s).toLowerCase();
    var out = '';
    for (var i = 0; i < t.length; i++) {
      var ch = t.charAt(i);
      if (/[0-9a-z\u00c0-\u024f\u0e00-\u0e7f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7a3]/.test(ch)) out += ch;
    }
    return out;
  }
  var REV = {};
  function revAdd(name, id) {
    var k = normName(name);
    if (k && !REV[k]) REV[k] = id;
  }
  ALL.forEach(function (t) { revAdd(t.title, t.id); });
  var TI = global.DKT_TI18N || {}, WI = global.DKT_WI18N || {};
  Object.keys(TI).forEach(function (id) {
    var row = TI[id] || {};
    (row.t || []).forEach(function (n) { revAdd(n, id); });
  });
  Object.keys(WI).forEach(function (id) {
    (WI[id] || []).forEach(function (n) { revAdd(n, id); });
  });
  /* 예전 표기·로마자 차이 — 모두 같은 칭호로 */
  [['딮붕이 1', 's101'], ['Ddimbungi 1', 's101'], ['Ddimbungi1', 's101'], ['DKBungi1', 's101'],
   ['ディムブンイ 1', 's101'], ['t101', 's101'], ['s101', 's101']]
    .forEach(function (p) { revAdd(p[0], p[1]); });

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

  /* ---------------- 주인장(운영자) 모드 (v3.63) ---------------- */
  var OWNER_RE = /(주인장|딮그널|운영자|관리자|운영진|운영팀|어드민|admin|owner|official|공식)/;
  function ownerToken() { return String(get(K_OWNER_TOKEN, '') || ''); }
  function isOwner() { return get(K_OWNER, false) === true && !!ownerToken(); }
  function ownerHeaders(h) { h = h || {}; var t = ownerToken(); if (t) h['X-Owner-Token'] = t; return h; }
  function setOwner(on) { set(K_OWNER, !!on); if (!on) { try { localStorage.removeItem(K_OWNER_TOKEN); } catch (e) {} } }
  /* 토큰이 아직 살아 있는지 서버에 확인 */
  function ownerCheck() {
    if (!ownerToken()) { setOwner(false); return Promise.resolve(false); }
    return fetch('/api/ticketing?owner=1&_=' + Date.now(), { cache: 'no-store', headers: ownerHeaders() })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var ok = !!(d && d.ok && d.owner);
        setOwner(ok);
        if (!ok) { try { localStorage.removeItem(K_OWNER_TOKEN); } catch (e) {} }
        return ok;
      })
      .catch(function () { return isOwner(); });
  }
  /* PIN → SHA-256 해시 → 서버 확인 → 1년 서명 토큰 (PIN 원문은 보내지 않습니다)
   *  · 관리자 앱과 같은 방식: sha256('dk-signal-admin:v1:' + PIN) */
  var OWNER_SALT = 'dk-signal-admin:v1:';
  function ownerLogin(pin) {
    var raw = String(pin || '').replace(/[^0-9a-zA-Z]/g, '');
    if (!raw) return Promise.resolve({ ok: false, error: 'empty' });
    if (!(global.crypto && global.crypto.subtle)) return Promise.resolve({ ok: false, error: 'no_crypto' });
    return global.crypto.subtle.digest('SHA-256', new TextEncoder().encode(OWNER_SALT + raw)).then(function (h) {
      var hex = Array.prototype.map.call(new Uint8Array(h), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      return fetch('/api/ticketing', {
        method: 'POST', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-Admin-Pin': hex },
        body: JSON.stringify({ action: 'owner' })
      });
    }).then(function (r) { return r.ok ? r.json() : { ok: false, error: 'pin' }; })
      .then(function (d) {
        if (d && d.ok && d.token) { set(K_OWNER_TOKEN, d.token); setOwner(true); return { ok: true, exp: d.exp }; }
        setOwner(false);
        return { ok: false, error: (d && d.error) || 'pin' };
      })
      .catch(function () { return { ok: false, error: 'network' }; });
  }
  /* 예약어 닉네임 — 주인장 모드에서만 통과 */
  function nickReserved(v) {
    var k = String(v || '').toLowerCase().replace(/\s+/g, '');
    if (!OWNER_RE.test(k)) return '';
    return isOwner() ? '' : 'owner_only';
  }
  /* v3.63.3 — 주인장 PIN 줄은 평소 숨김.
   *  · 닉네임 칸에 '딮그널 주인장'을 쳤을 때(또는 이 닉네임으로 저장을 시도할 때)만 PIN 줄이 나타납니다.
   *  · 이미 인증된 기기에서는 PIN 버튼 대신 해제 버튼만 깔끔하게 보입니다. */
  var ownerReveal = false;
  function ownerTrigger(v) {
    var k = String(v || '').toLowerCase().replace(/\s+/g, '');
    return k.indexOf('딮그널') === 0 && k.indexOf('주인장') > -1;
  }
  function syncOwner() {
    var line = $('#dktOwnerLine'), btn = $('#dktOwnerBtn'), st = $('#dktOwnerState'), off = $('#dktOwnerOff');
    var box = $('#dktOwnerBox'), msg = $('#dktOwnerMsg');
    if (!line) return;
    var owner = isOwner();
    var inp = $('#dktNickInput');
    var show = owner || ownerReveal || (inp ? ownerTrigger(inp.value) : false);
    line.hidden = !show;
    if (st) {
      st.textContent = owner ? T('dkt.ownerOn') : T('dkt.ownerOff');
      st.className = 'cp-owner-state' + (owner ? ' is-on' : '');
    }
    if (btn) { btn.hidden = owner; btn.classList.toggle('is-on', owner); }
    if (off) off.hidden = !owner;
    if (!show) {
      if (box) box.hidden = true;
      if (msg) msg.hidden = true;
    }
  }
  /* 🐾 친구들 도감 7종 완주 — 🚗 딮붕이1 완주 칭호의 해금 조건 */
  function dexCount() {
    try {
      var d = JSON.parse(localStorage.getItem('dk.signal.dex') || '{}') || {};
      var got = d.got || {};
      var ids = ['doran', 'kanavi', 'showmaker', 'smash', 'delight', 'car', 'fan'];
      var n = 0;
      for (var i = 0; i < ids.length; i++) if (got[ids[i]]) n++;
      return n;
    } catch (e) { return 0; }
  }
  function dexDone() { return dexCount() === 7; }
  /* 내가 가진(입을 수 있는) 칭호인가 — 주인장 모드는 100종 + 완주 칭호를 전부 열어 봅니다 */
  function gotOf(t) { return !!(t && (me.owned[t.id] || isOwner())); }
  /* 장착 칭호의 표시 문구를 저장 — 랭킹·응원·굿즈가 그대로 읽어 닉네임 옆에 답니다 */
  function saveBadge() {
    var t = BY_ID[me.equipped];
    var text = '';
    /* v3.63.4 — 장착 칭호 문구도 지금 언어로 (언어를 바꾸면 saveBadge 가 다시 저장) */
    if (t && gotOf(t)) text = (t.emoji ? t.emoji + ' ' : '') + String(titleName(t) || '');
    set(K_BADGE, { id: t ? t.id : '', text: text.slice(0, 24) });
  }

  /* ---------------- v3.63.5 칭호 해금 기록 ----------------
   *  칭호를 처음 열면 이 기기 도감(me.owned)에 저장되는 그 순간, 서버에 한 줄을 남깁니다.
   *  서버 기록은 관리자 앱 '🏅 칭호 해금 현황'에서만 보입니다(닉네임·칭호·시각·기기 해시 앞 10자). */
  function devId() {
    var v = '';
    try { v = localStorage.getItem('dk.signal.device') || ''; } catch (e) {}
    v = String(v).trim().replace(/^"|"$/g, '');
    if (v.length >= 8) return v;
    v = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    try { localStorage.setItem('dk.signal.device', v); } catch (e) {}
    return v;
  }
  var K_SYNC = 'dk.signal.titles.sync';
  function reportTitles(items, full) {
    if (!items || !items.length) return;
    try {
      fetch('/api/ticketing', {
        method: 'POST', keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'titleLog', device: devId(), nick: me.nick, tag: me.tag, items: items.slice(0, 140), full: !!full })
      }).catch(function () {});
    } catch (e) {}
  }
  /* ---------------- v3.64.0 주간 한정 히든 · 해금 기록 ----------------
   *  굿즈 오픈런(games/goods.html)에서 좌석을 확정하면 부모 화면으로 postMessage 가 옵니다.
   *  그때 이 기기의 도감(me.owned)에 그 주차 칭호를 저장하고, 서버에 해금 한 줄을 남깁니다.
   *  서버 기록은 관리자 앱 '🏅 칭호 해금 현황'에서만 보입니다. */
  function weeklyOwned() {
    var m = get('dk.signal.weekly.v1', {});
    if (!m || typeof m !== 'object') return {};
    if (m.week && typeof m.week === 'string') { var one = {}; one[m.week] = { seat: Number(m.seq) || 0, at: '' }; return one; }
    return m;
  }
  function weeklyClaim(id, seq, at) {
    var t = BY_ID[id];
    if (!t || !t.wk) return false;
    var stamp = String(at || '') || nowIso();
    var already = !!me.owned[id];
    me.owned[id] = { at: me.owned[id] && me.owned[id].at ? me.owned[id].at : stamp, g: 'secret', wk: Number(seq) || 0 };
    if (!me.equipped) me.equipped = id;
    set(K_ME, me);
    try { saveBadge(); } catch (e) {}
    if (!already) {
      pendingToast.push(t);
      reportTitles([{ id: id, at: me.owned[id].at }], false);
    }
    render();
    flushToast();
    return true;
  }
  function weeklyMerge() {
    var m = weeklyOwned();
    var changed = false;
    Object.keys(m).forEach(function (id) {
      if (!BY_ID[id] || !BY_ID[id].wk) return;
      if (me.owned[id]) return;
      var v = m[id] || {};
      me.owned[id] = { at: v.at || nowIso(), g: 'secret', wk: Number(v.seat || v.seq) || 0 };
      changed = true;
    });
    if (changed) {
      if (!me.equipped) me.equipped = Object.keys(m)[0] || '';
      set(K_ME, me);
    }
    return changed;
  }

  /* 이미 가진 칭호는 기기당 한 번만 서버에 올립니다(관리자 현황의 출발점). */
  function syncTitlesOnce() {
    if (get(K_SYNC, 0)) return;
    var items = [];
    Object.keys(me.owned).forEach(function (id) {
      if (!BY_ID[id]) return;
      var o = me.owned[id] || {};
      items.push({ id: id, at: o.at || nowIso() });
    });
    if (!items.length) { set(K_SYNC, 1); return; }
    reportTitles(items, true);
    set(K_SYNC, 1);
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
  function ownedCount() { return ALL.filter(function (t) { return gotOf(t); }).length; }

  var pendingToast = [];
  function evaluate() {
    var got = [];
    ALL.forEach(function (t) {
      if (me.owned[t.id]) return;
      /* v3.63 — 🚗 딮붕이1 은 🐾 친구들 도감 7종 완주로 해금 */
      if (t.id === 's101') {
        if (!dexDone()) return;
        me.owned[t.id] = { at: nowIso(), g: t.g };
        got.push(t);
        return;
      }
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
    /* v3.63.5 — 새로 연 칭호는 관리자 현황으로 한 줄 보냅니다 */
    try { reportTitles(got.map(function (t) { return { id: t.id, at: (me.owned[t.id] || {}).at || nowIso() }; }), false); } catch (e) {}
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
  /* v3.63.4 — 칭호 이름·조건·설명은 i18n(10개국어)에 정적으로 들어 있어 언어를 바꾸면 즉시 바뀝니다.
   *  (v362/i18n-titles.js · 없으면 기존 자동번역 캐시 → 한국어 원문 순서로) */
  function i18nText(key, fallback) {
    var v = T(key);
    return (v && v !== key) ? v : fallback;
  }
  function titleName(t) { return i18nText((t.wk ? 'dkt.wt.' : 'dkt.tt.') + t.id, trGet(t.title) || t.title); }
  /* v3.64.2 — 글에 저장된 칭호(이름 문자열 또는 ID)를 '지금 보는 언어'의 배지 문구로.
   *  · titleId 가 있으면 그 칭호의 이모지 + 지금 언어 이름
   *  · 이름만 있으면 역매핑(101종×10개국어)으로 ID 를 찾아 같은 방식으로
   *  · 표에 없는 문구(사용자 지정 등)는 저장된 그대로 돌려줍니다. */
  function titleById(id) {
    var k = String(id == null ? '' : id).trim();
    if (k === 't101') k = 's101';
    return BY_ID[k] || null;
  }
  function titleBadge(rec) {
    if (!rec || typeof rec !== 'object') return '';
    var raw = String(rec.title || '');
    var t = titleById(rec.titleId) || titleById(raw);
    if (!t) {
      var hit = REV[normName(raw)];
      if (hit) t = BY_ID[hit];
    }
    if (!t) return raw;
    var name = String(titleName(t) || t.title || '');
    return (t.emoji ? t.emoji + ' ' : '') + name;
  }
  function titleCond(t) {
    if (t.wk) return i18nText('dkt.wkCond', '주간 한정 오픈런 성공 · 선착순 50');
    return i18nText('dkt.tc.' + t.id, trGet(t.cond) || t.cond);
  }
  function titleDesc(t) {
    if (t.wk) return i18nText('dkt.wkDesc', '매주 월 20:00, 굿즈 오픈런에서 선착순 50명에게만 열리는 칭호');
    return i18nText('dkt.td.' + t.id, trGet(t.desc) || t.desc);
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
    var pin = t.pin || PIN_OF[t.player] || GRADE_PIN[t.g] || 'pin-normal';
    var title = opt.lockTitle ? '???' : titleName(t);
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

  /* v3.63.4 — 등급 합계도 101종(일반 37 · 레어 45 · 시크릿 19)과 정확히 맞춥니다.
   *  🚗 딮붕이1(시크릿)을 포함하고, 주인장 모드에서는 화면에 열려 보이는 그대로 셉니다. */
  function countBy(g) {
    return ALL.filter(function (t) { return t.g === g; }).length;
  }
  function ownedBy(g) {
    return ALL.filter(function (t) { return t.g === g && gotOf(t); }).length;
  }

  function cardHTML(t) {
    var got = gotOf(t);
    var mask = !got && t.g === 'secret';
    var title = mask ? '???' : titleName(t);
    var pin = t.pin || PIN_OF[t.player] || GRADE_PIN[t.g] || 'pin-normal';
    var meta = got
      ? '<i class="cp-tag ' + GRADE_CHIP[t.g] + '">' + esc(T('dkt.grade.' + t.g)) + '</i>' +
        (t.player ? '<span class="cp-pl">' + esc(pname(t.player)) + '</span>' : '')
      : '<i class="cp-tag ' + GRADE_CHIP[t.g] + '">' + esc(T('dkt.lock')) + '</i>' +
        '<span class="cp-card-cond"' + (mask ? '' : '') + '>' + esc(titleCond(t)) + '</span>';
    var noTxt = t.wk ? t.id : (t.no ? ('0' + t.no).slice(-2) : '★');
    return '<article class="cp-card ' + GRADE_CLS[t.g] + (got ? ' has-pin' : ' is-lock') + (t.id === 's101' ? ' is-final' : '') + '" data-title="' + t.id + '" tabindex="0" role="button" aria-label="' + esc(title) + '">' +
      '<span class="cp-card-no">#' + noTxt + '</span><span class="cp-card-hole" aria-hidden="true"></span>' +
      '<span class="cp-card-pin"><img src="./assets/pins/' + pin + '.webp" alt="" width="56" height="56" loading="lazy" decoding="async"></span>' +
      '<b class="cp-card-t"' + (mask ? '' : ' data-tr="' + esc(t.title) + '"') + '>' + esc(title) + '</b>' +
      '<span class="cp-card-m">' + meta + '</span></article>';
  }

  function listTitles() {
    return ALL.concat(WEEKLY).filter(function (t) {
      var got = gotOf(t);
      /* 완주 칭호는 완주(또는 주인장 모드) 전에는 목록에 넣지 않습니다 */
      if (t.id === 's101' && !got) return false;
      /* 주간 한정은 받은 주차만 (주인장 모드는 미리보기로 전부) */
      if (t.wk && !got) return false;
      if (filter === 'own' && !got) return false;
      if (filter === 'lock' && got) return false;
      if (filter === 'normal' || filter === 'rare' || filter === 'secret') { if (t.g !== filter) return false; }
      if (query) {
        var hay = (t.title + ' ' + t.cond + ' ' + t.desc + ' ' + titleName(t) + ' ' + titleCond(t) + ' ' + pname(t.player));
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
    if (badge) badge.textContent = ownedCount() + '/' + ALL.length;
    /* v3.63.3 — 주인장 PIN 줄은 기본 숨김(syncOwner) — 일반 팬에게는 아예 보이지 않습니다 */
    syncOwner();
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
          '<span class="cp-who-t"><b id="dktNick">' + esc(me.nick) + ' <em class="cp-hash">#' + esc(me.tag) + '</em>' +
            '<button class="cp-edit" type="button" id="dktNickBtn2" aria-label="' + esc(T('dkt.nickEdit')) + '">✏️</button></b>' +
            '<span>' + esc(T('dkt.whoSub')) + '</span></span>' +
          '<button class="cp-rate" type="button" id="dktNickBtn" aria-label="' + esc(T('dkt.nickEdit')) + '"><b>' + Math.round(own / ALL.length * 100) + '%</b> ' + esc(T('dkt.collect')) + '</button>' +
        '</div>' +
        (isOwner() ? '<div class="cp-owner-row">👑 ' + esc(T('dkt.ownerOn')) + ' · <span>' + esc(T('dkt.ownerAll')) + '</span></div>' : '') +
        '<div class="cp-eq"><div class="cp-eq-h"><b>' + esc(T('dkt.eqTitle')) + '</b><em>' + esc(T('dkt.eqOn')) + '</em></div>' +
          '<div class="cp-hero-wrap">' + eqPlate(eq) + '</div>' +
          (eq ? '<p class="cp-cond" data-tr="' + esc(eq.cond) + '">' + esc(titleCond(eq)) + '</p>' : '') +
        '</div>' +
        '<div class="cp-slots"><span class="cp-slots-h"><b>' + esc(T('dkt.slots')) + '</b><span>' + esc(T('dkt.slotsSub')) + '</span></span>' + slots + '</div>' +
        '<div class="cp-sum"><span class="cp-sum-t"><b>' + esc(T('dkt.collectTitle')) + '</b><span><b>' + own + '</b> / ' + ALL.length + '</span></span>' +
          '<span class="cp-bar" aria-hidden="true">' +
            '<i class="is-n" style="flex:' + ownedBy('normal') + '"></i><i class="is-r" style="flex:' + ownedBy('rare') + '"></i>' +
            '<i class="is-s" style="flex:' + ownedBy('secret') + '"></i><i class="is-e" style="flex:' + (ALL.length - own) + '"></i></span>' +
          '<span class="cp-chips">' + gradeChips + '</span></div>';
    }

    var dex = $('#dktDex');
    if (dex) {
      var list = listTitles();
      var chips = [
        ['all', T('dkt.fAll') + ' ' + ALL.length],
        ['normal', T('dkt.grade.normal') + ' ' + countBy('normal')],
        ['rare', T('dkt.grade.rare') + ' ' + countBy('rare')],
        ['secret', T('dkt.grade.secret') + ' ' + countBy('secret')],
        ['own', T('dkt.fOwn') + ' ' + ownedCount()],
        ['lock', T('dkt.fLock') + ' ' + (ALL.length - ownedCount())]
      ].map(function (c) {
        return '<button class="cp-chip' + (filter === c[0] ? ' is-on' : '') + '" type="button" data-dkt-filter="' + c[0] + '">' + esc(c[1]) + '</button>';
      }).join('');
      /* v3.63.4 — 도감 제목 옆 숫자도 '획득 / 전체' 한 가지 기준으로 (수집 현황과 동일). */
      var head = '<div class="cp-head"><h3>' + esc(T('dkt.dexTitle')) + '</h3><span class="cp-n">' + ownedCount() + ' / ' + ALL.length + '</span></div>' +
        '<p class="cp-sub">' + esc(T('dkt.dexSub')) + '</p>' +
        '<div class="cp-tabs" role="tablist">' + chips + '</div>' +
        '<div class="cp-search"><input id="dktSearch" type="search" value="' + esc(query) + '" placeholder="' + esc(T('dkt.search')) + '" aria-label="' + esc(T('dkt.search')) + '"></div>';
      var cards = list.slice(0, shown).map(cardHTML).join('');
      var more = list.length > shown ? '<button class="cp-more" type="button" id="dktMore">' + esc(T('dkt.more')) + '</button>' : '';
      dex.innerHTML = head + '<div class="cp-cards">' + (cards || '<p class="cp-sub">' + esc(T('dkt.empty')) + '</p>') + '</div>' + more;
      /* 보이는 카드의 이름·조건만 번역 요청 (최대 24개) */
      list.slice(0, shown).slice(0, 24).forEach(function (t) { if (!me.owned[t.id] || true) { trAsk(t.title); trAsk(t.cond); } });
    }
    /* 장착 칭호의 표시 문구를 다른 화면(랭킹·응원)이 쓸 수 있게 저장 */
    try { saveBadge(); } catch (e) {}
    bind();
  }

  /* ---------------- 상세 시트 ---------------- */
  function openDetail(id) {
    var t = BY_ID[id];
    if (!t) return;
    var got = gotOf(t);
    var mask = !got && t.g === 'secret';
    var sheet = $('#dktSheet');
    if (!sheet) return;
    var body = $('#dktSheetBody');
    trAsk(t.desc);
    body.innerHTML =
      '<div class="cp-dt-plate">' + plateHTML(t, { size: 'cp--hero', ts: '16px', lock: !got, lockTitle: mask }) + '</div>' +
      '<p class="cp-dt-desc" data-tr="' + esc(t.desc) + '">' + esc(titleDesc(t)) + '</p>' +
      '<div class="cp-dt-rows">' +
        '<div><span>' + esc(T('dkt.dtCond')) + '</span><b data-tr="' + esc(t.cond) + '">' + esc(titleCond(t)) + '</b></div>' +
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
    /* v3.63 — 상세 시트의 [대표로 장착]·[전시 칸] 버튼은 그릴 때마다 다시 묶어야 눌립니다 */
    bind();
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
    /* v3.63.3 — 주인장 PIN 줄은 매번 기본 숨김에서 시작합니다 */
    ownerReveal = false;
    var box = $('#dktOwnerBox'), msg = $('#dktOwnerMsg'), pin = $('#dktOwnerPin');
    if (box) box.hidden = true;
    if (msg) msg.hidden = true;
    if (pin) pin.value = '';
    syncOwner();
    if (inp) setTimeout(function () { try { inp.focus({ preventScroll: true }); } catch (e) {} }, 80);
  }
  function closeNick() {
    var s = $('#dktNickSheet');
    if (s) s.hidden = true;
    document.body.classList.remove('is-sheet');
  }
  function saveNick() {
    var inp = $('#dktNickInput');
    var err = $('#dktNickErr');
    var v = (inp ? inp.value : '').replace(/\s+/g, ' ').trim().slice(0, 10);
    /* v3.63 — 운영자 사칭 닉네임은 주인장 모드에서만 저장됩니다 */
    if (v && nickReserved(v)) {
      /* v3.63.3 — '딮그널 주인장'으로 저장을 시도하면 그때 PIN 줄을 열어 줍니다 */
      if (ownerTrigger(v)) { ownerReveal = true; syncOwner(); }
      if (err) {
        err.hidden = false;
        err.textContent = T('dkt.ownerOnly');
      }
      if (inp) { try { inp.focus(); } catch (e) {} }
      return;
    }
    if (err) err.hidden = true;
    if (v) me.nick = v;
    set(K_ME, me);
    closeNick();
    render();
    toast(T('dkt.nickSaved'), null);
  }

  /* ---------------- 주인장(운영자) 로그인 ---------------- */
  function bindOwner() {
    var btn = $('#dktOwnerBtn');
    var box = $('#dktOwnerBox');
    var go = $('#dktOwnerGo');
    var pin = $('#dktOwnerPin');
    var msg = $('#dktOwnerMsg');
    var off = $('#dktOwnerOff');
    if (btn && box) {
      btn.onclick = function () {
        box.hidden = !box.hidden;
        if (!box.hidden && pin) setTimeout(function () { try { pin.focus({ preventScroll: true }); } catch (e) {} }, 60);
      };
    }
    /* v3.63.3 — 닉네임 칸에 '딮그널 주인장'을 치면 PIN 줄이 나타나고, 지우면 다시 숨습니다 */
    var nickInp = $('#dktNickInput');
    if (nickInp) nickInp.addEventListener('input', function () {
      var e = $('#dktNickErr');
      if (e && !e.hidden && !nickReserved(nickInp.value)) e.hidden = true;
      if (!isOwner()) syncOwner();
    });
    if (off) {
      off.onclick = function () {
        setOwner(false);
        ownerReveal = false;
        if (pin) pin.value = '';
        if (box) box.hidden = true;
        if (msg) msg.hidden = true;
        syncOwner();
        render();
        try { document.dispatchEvent(new CustomEvent('dk-owner-changed')); } catch (e) {}
      };
    }
    if (go) {
      go.onclick = function () {
        if (!pin) return;
        go.disabled = true;
        if (msg) { msg.hidden = false; msg.textContent = T('dkt.ownerWait'); }
        ownerLogin(pin.value).then(function (r) {
          go.disabled = false;
          if (r && r.ok) {
            if (msg) { msg.hidden = false; msg.textContent = T('dkt.ownerDone'); }
            pin.value = '';
            if (box) box.hidden = true;
            ownerReveal = false;
            syncOwner();
            render();
            /* 주간 한정 12주 미리보기도 곧바로 다시 받습니다 */
            try { document.dispatchEvent(new CustomEvent('dk-owner-changed')); } catch (e) {}
          } else if (msg) {
            msg.hidden = false;
            msg.textContent = (r && r.error === 'pin') ? T('dkt.ownerFail') : T('dkt.ownerFail');
          }
        });
      };
      if (pin) pin.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go.click(); } });
    }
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
    /* v3.63 ✏️ — 닉네임 옆 아이콘을 눌러도 바로 바꿀 수 있게 */
    var nb2 = $('#dktNickBtn2', panel);
    if (nb2) nb2.onclick = openNick;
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
    weeklyMerge();
    evaluate();
    syncTitlesOnce();
    bindOwner();
    /* v3.63 — 주인장 토큰이 아직 살아 있는지 확인(만료되면 일반 모드로) */
    ownerCheck().then(function () { if (isVisible()) render(); });
    if (global.I18N && global.I18N.onChange) {
      global.I18N.onChange(function () { trCache = get(K_TR + lang(), {}); try { saveBadge(); } catch (e) {} if (isVisible()) render(); });
    }
    /* iframe 게임 결과 */
    global.addEventListener('message', function (e) {
      var d = e && e.data;
      if (!d || typeof d !== 'object') return;
      if (d.type === 'goods-result') goodsResult(d.r || d);
      else if (d.type === 'tk-result') ticketResult(d.r || d);
      /* v3.64.0 — 굿즈 오픈런에서 주간 한정 히든을 받음 · 대표 칭호 장착 · 도감 열기 */
      else if (d.type === 'weekly-claim') {
        var r = d.r || d;
        weeklyClaim(String(r.week || ''), r.seq, r.at);
      } else if (d.type === 'title-equip') {
        var tid = String((d.r && d.r.id) || d.id || '');
        if (tid && BY_ID[tid] && me.owned[tid]) { me.equipped = tid; set(K_ME, me); saveBadge(); render(); }
      } else if (d.type === 'open-titles') {
        try { document.dispatchEvent(new CustomEvent('dk-open-titles', { detail: { id: (d.r && d.r.id) || d.id || '' } })); } catch (e) {}
      }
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
    weeklyClaim: weeklyClaim,
    openNick: function () { try { var b = document.getElementById('dktNickBtn'); if (b) b.click(); } catch (e) {} },
    isOwner: isOwner,
    ownerLogin: ownerLogin,
    ownerCheck: ownerCheck,
    ownerHeaders: ownerHeaders,
    nickReserved: nickReserved,
    dexDone: dexDone,
    saveBadge: saveBadge,
    badge: function () { return get(K_BADGE, null); },
    /* v3.64.2 — 응원 글의 칭호 배지를 보는 사람 언어로 ({ titleId, title } → '🚗 딮붕이1' / '🚗 DKBungi1') */
    titleBadge: titleBadge,
    titleById: titleById,
    me: function () { return me; },
    counters: function () { return ct; },
    open: openDetail,
    lang: lang
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
