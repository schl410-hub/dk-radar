/* 딮기 시그널 · DK SIGNAL 앱 로직 (프레임워크 없이 동작)
 * KO · EN · JA 다국어, 테마, 5인 보드, 공식 일정(생중계·VOD·하이라이트), 선수 방송국·전적, 대표 하이라이트
 */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var T = function (key, vars) { return window.I18N.t(key, vars); };
  var lang = function () { return window.I18N.lang; };

  /* { ko, en, ja, zh, tw, vi, es … } 묶음에서 현재 언어 값을 꺼냅니다.
   * data.js 의 문장형 내용은 5개 언어(ko·en·ja·zh·vi)만 있고, 나머지는 아래 순서로 대쳬합니다:
   * tw → zh(간체) → en / es·pt·th·id → en → ko */
  var LANG_FALLBACK = { tw: ['zh'], es: ['en'], pt: ['en'], th: ['en'], id: ['en'] };
  function pickLang(map) {
    if (map == null) return '';
    if (typeof map === 'string') return map;
    var l = lang();
    if (map[l] != null) return map[l];
    var fb = LANG_FALLBACK[l] || [];
    for (var i = 0; i < fb.length; i++) if (map[fb[i]] != null) return map[fb[i]];
    if (map.en != null) return map.en;
    return map.ko != null ? map.ko : '';
  }
  function L(value) { return pickLang(value); }

  var THEME_KEY = 'dk.signal.theme';      /* v3.30.0 이전(dark|mint) — 2단으로 이어받을 때만 읽습니다 */
  var BASE_KEY = 'dk.signal.base';        /* black | amoled | white */
  var POINT_KEY = 'dk.signal.point';      /* signal | gongt | damwon | lime */
  var FS_KEY = 'dk.signal.fs';            /* v3.42.0 normal | big — 이 기기에만 */
  var CHEER_KEY = 'dk.signal.cheer.';
  var MYPICK_KEY = 'dk.signal.mypick';
  var DEFAULT_PICK = 'doran';

  var state = {
    player: 'doran',
    tab: 'feed',
    filter: 'all',
    acct: 'all',        /* v3.40.0 경기로그 계정 필터 — 'all' 이면 계정 전적 통합 */
    mode: 'all',        /* v3.67.43 경기로그 모드 필터 — 'all' | 'solo' | 'aram' (❄️ 칼바람) */
    videoPlayer: 'all',
    videoCat: 'all',
    videoChamp: 'all',
    videoQuery: '',
    videoSort: 'player',
    videoView: 'live',
    checked: new Date(LAST_CHECKED)
  };

  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };

  /* v3.30.0 2단 테마 — 베이스(블랙·화이트) × 포인트 4종.
   * CSS 토큰(styles.css)과 캔버스 카드(app.js)가 같은 값을 쓰도록 여기에 한 번 적어 둡니다. */
  var THEME_POINTS = {
    signal: { key: 'theme.ptSignal', c1: '#88DBE1', c2: '#5CC4CC', ink: '#0E7883', ink2: '#0B6570' },
    gongt: { key: 'theme.ptGongt', c1: '#43D1C3', c2: '#92E1E6', ink: '#0F766E', ink2: '#0C6660' },
    damwon: { key: 'theme.ptDamwon', c1: '#0EC7B5', c2: '#06A294', ink: '#00685E', ink2: '#005A51' },
    lime: { key: 'theme.ptLime', c1: '#E2EE83', c2: '#C6D65E', ink: '#5A6B0C', ink2: '#4C5B09' }
  };
  var themeBase = 'black';
  var themePoint = 'signal';
  var fontSize = 'normal';   /* v3.42.0 보통(normal) | 크게(big · +15%) */
  var swReg = null;

  /* 내 최애(MY PICK): 저장된 선수를 첫 화면 기본값으로 씁니다. 없거나 알 수 없는 값이면 도란. */
  var myPick = (function () {
    var saved = store.get(MYPICK_KEY, DEFAULT_PICK);
    for (var i = 0; i < PLAYERS.length; i++) if (PLAYERS[i].key === saved) return saved;
    return DEFAULT_PICK;
  })();
  state.player = myPick;
  /* 경기로그 계정 필터(대표·추가 · Riot ID)는 이 기기에 저장하고 '전체'가 기본입니다. */
  var SOLO_ACCT_KEY = 'dk.signal.soloAcct';
  state.acct = store.get(SOLO_ACCT_KEY, 'all') || 'all';

  /* 찜한 영상(⭐): 이 폰 브라우저의 localStorage 에만 저장합니다. 로그인·서버 없음. */
  var FAV_KEY = 'dk.signal.favs';
  var favs = (function () {
    try {
      var raw = JSON.parse(store.get(FAV_KEY, '[]'));
      if (!Array.isArray(raw)) return [];
      var out = [];
      raw.forEach(function (id) {
        if (typeof id === 'string' && id && out.indexOf(id) < 0) out.push(id);
      });
      return out;
    } catch (e) { return []; }
  })();
  function saveFavs() { store.set(FAV_KEY, JSON.stringify(favs)); }
  function isFav(id) { return !!id && favs.indexOf(id) > -1; }
  function toggleFav(id) {
    if (!id) return false;
    var i = favs.indexOf(id);
    if (i > -1) favs.splice(i, 1); else favs.push(id);
    saveFavs();
    return i < 0;
  }

  /* ---------- 나만의 재생목록 · 내 링크 (localStorage · 로그인 없음) ----------
   *  mine.folders: [{ id, name, ids: [videoId] }] — name 이 비면 '나만의 재생목록'(기본 폴더)
   *  mine.active : 'all' 이면 아카이브 전체 보기 + 기본 폴더에 담기, 폴더 id 면 그 폴더만 보기/담기
   *  links       : [{ id, title, added }] — 사용자가 붙여넣은 유튜브 링크 */
  var MINE_KEY = 'dk.signal.mine';
  var LINKS_KEY = 'dk.signal.links';
  var DEFAULT_FOLDER = 'f-default';

  function uid(prefix) {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  var links = (function () {
    try {
      var raw = JSON.parse(store.get(LINKS_KEY, '[]'));
      if (!Array.isArray(raw)) return [];
      var out = [];
      raw.forEach(function (row) {
        if (!row || typeof row.id !== 'string' || !row.id) return;
        if (out.some(function (x) { return x.id === row.id; })) return;
        out.push({ id: row.id, title: String(row.title || ''), added: Number(row.added) || Date.now() });
      });
      return out;
    } catch (e) { return []; }
  })();

  var mine = (function () {
    var raw = null;
    try { raw = JSON.parse(store.get(MINE_KEY, 'null')); } catch (e) { raw = null; }
    if (!raw || !Array.isArray(raw.folders)) raw = { folders: [], active: 'all' };
    var folders = [];
    raw.folders.forEach(function (f) {
      if (!f || typeof f.id !== 'string' || !f.id) return;
      if (folders.some(function (x) { return x.id === f.id; })) return;
      folders.push({
        id: f.id,
        name: String(f.name || ''),
        ids: Array.isArray(f.ids) ? f.ids.filter(function (id, i, arr) {
          return typeof id === 'string' && id && arr.indexOf(id) === i;
        }) : []
      });
    });
    if (!folders.length) folders.push({ id: DEFAULT_FOLDER, name: '', ids: [] });
    var active = typeof raw.active === 'string' ? raw.active : 'all';
    if (active !== 'all' && !folders.some(function (f) { return f.id === active; })) active = 'all';
    var target = typeof raw.target === 'string' ? raw.target : '';
    if (!folders.some(function (f) { return f.id === target; })) target = folders[0].id;
    return { folders: folders, active: active, target: target };
  })();

  function saveMine() { store.set(MINE_KEY, JSON.stringify(mine)); }
  function saveLinks() { store.set(LINKS_KEY, JSON.stringify(links)); }
  function folderName(f) { return (f && f.name) || T('mine.default'); }
  function folderById(id) {
    for (var i = 0; i < mine.folders.length; i++) if (mine.folders[i].id === id) return mine.folders[i];
    return null;
  }
  /* 담기 대상 폴더: 마지막에 고른 폴더(없으면 기본 폴더) */
  function targetFolder() {
    return folderById(mine.target) || mine.folders[0];
  }
  function inTargetFolder(id) {
    var f = targetFolder();
    return !!f && f.ids.indexOf(id) > -1;
  }
  function inAnyFolder(id) {
    return mine.folders.some(function (f) { return f.ids.indexOf(id) > -1; });
  }
  function playlistIds() {
    if (mine.active !== 'all') {
      var f = folderById(mine.active);
      return f ? f.ids.slice() : [];
    }
    var out = [];
    mine.folders.forEach(function (f) {
      f.ids.forEach(function (id) { if (out.indexOf(id) < 0) out.push(id); });
    });
    return out;
  }
  /* 내 링크 영상 → 아카이브 카드와 같은 모양의 entry 로 */
  function linkEntries() {
    return links.map(function (l) {
      var title = l.title || ('YouTube · ' + l.id);
      var d = new Date(l.added || Date.now());
      return {
        p: null,
        v: {
          id: l.id, len: '', channel: '', team: '', cat: 'mine', mine: true,
          year: isNaN(d.getTime()) ? new Date().getFullYear() : d.getFullYear(),
          match: { ko: title, en: title, ja: title, zh: title, vi: title },
          event: { ko: T('mine.srcLabel'), en: T('mine.srcLabel'), ja: T('mine.srcLabel'), zh: T('mine.srcLabel'), vi: T('mine.srcLabel') }
        }
      };
    });
  }
  function archiveById(id) {
    var all = archiveItems();
    for (var i = 0; i < all.length; i++) if (all[i].v.id === id) return all[i];
    return null;
  }
  /* 담기/빼기 — 담기는 곳(마지막으로 고른 폴더)에 넣고 뺍니다. */
  function toggleMineVideo(id) {
    if (!id) return false;
    var f = targetFolder();
    if (!f) return false;
    var at = f.ids.indexOf(id);
    var added;
    if (at > -1) {
      f.ids.splice(at, 1);
      added = false;
      toast(T('mine.removeOk', { name: folderName(f) }));
    } else {
      f.ids.push(id);
      added = true;
      toast(T('mine.addOk', { name: folderName(f) }));
    }
    saveMine();
    renderMineRow();
    renderVideoList();
    return added;
  }

  /* 알림 설정: 선수별 푸시 알림 + DK 공식 경기 알림 (각각 localStorage 저장)
   * v3.20.0 부터 선수별로 두 가지를 따로 켜고 끕니다.
   *   ① 🔔 푸시 알림  — 그 선수의 솔랭·인게임·방송·방송국 공지 (기본 전체 ON, 서버가 발송을 거릅니다)
   *   ② 🃏 홈 카드 — 홈에 그 선수의 인게임 카드를 띄울지 (기본 전체 ON, 이 기기에서만)
   * 예전 버전의 '선수별 솔랭 알림'(도란만 기본 ON)을 저장해 둔 기기는 그 값을 푸시 설정으로 이어받습니다. */
  var OFFICIAL_KEY = 'dk.signal.official';
  var SOLO_KEY = 'dk.signal.solo.';       /* 예전 버전 키 — 이어받기용으로만 읽습니다 */
  var PUSH_KEY = 'dk.signal.push.';
  var CARD_KEY = 'dk.signal.igCard.';
  function soloKey(k) { return SOLO_KEY + k; }
  function pushKey(k) { return PUSH_KEY + k; }
  function cardKey(k) { return CARD_KEY + k; }
  function isPushOn(k) {
    var saved = store.get(pushKey(k), null);
    if (saved === null) {
      var legacy = store.get(soloKey(k), null);
      return legacy === null ? true : legacy === '1';
    }
    return saved === '1';
  }
  function isCardOn(k) { return store.get(cardKey(k), '1') === '1'; }
  var officialOn = store.get(OFFICIAL_KEY, '1') === '1';
  /* 라이브 방송 알림: 선수가 SOOP·CHZZK에서 방송을 켰을 때 (기본 켜짐) */
  var LIVE_KEY = 'dk.signal.live';
  var liveAlerts = store.get(LIVE_KEY, '1') === '1';
  /* 방송국 공지 알림: SOOP 방송국에 새 공지가 올라왔을 때 (기본 켜짐) */
  var NOTICE_KEY = 'dk.signal.notice';
  var noticeAlerts = store.get(NOTICE_KEY, '1') === '1';
  /* v3.58.0 🙈 스포일러 방지 — 경기·솔랭 '결과' 알림만 서버에서 빼고 보내지 않습니다.
   *  · 경기 시작·일정 알림은 그대로 오고, 홈에 보이는 결과는 강제로 숨기지 않습니다(선택형 안내만).
   *  · 값은 푸시 구독(prefs.spoilerBlock)으로 서버에 함께 올라갑니다. */
  var SPOILER_KEY = 'dk.signal.spoiler';
  var spoilerOn = store.get(SPOILER_KEY, '0') === '1';

  /* ---------- 데이터 헬퍼 ---------- */
  function player(key) {
    for (var i = 0; i < PLAYERS.length; i++) if (PLAYERS[i].key === key) return PLAYERS[i];
    return PLAYERS[0];
  }
  function current() { return player(state.player); }

  /* 라이브 방송 상태 (/api/live): 방송 중이면 그 선수의 정보를 돌려줍니다. */
  function liveOf(key) {
    var d = LIVE.live;
    if (!d || !d.ok || !d.players) return null;
    var row = d.players[key];
    return row && row.live ? row : null;
  }
  function liveBadge(key, cls) {
    var row = liveOf(key);
    if (!row) return '';
    return '<span class="onair' + (cls ? ' ' + cls : '') + '"><i></i>' + T('live.badge') + '</span>';
  }

  /* =========================================================================
     계정 표시 (v3.67.41 — Riot ID만 표시)
     서버는 5인의 계정 약 20개를 모두 확인하지만,
     화면에는 '지금 쓰는 계정'(인게임·최근 활동)만 보여 줍니다.
     역할 라벨((부계정)·본계·부계 등) 없이 Riot ID(Smash#KR2)만 표시합니다.
     ========================================================================= */
  function acctName(a) { return a && a.riotId ? a.riotId : ''; }
  function acctIsLive(a) { return !!(a && (a.live || a.inGame)); }
  function acctTagHTML(a, cls) {
    if (!a || !a.riotId) return '';
    var alt = a.role === 'alt';
    return '<span class="acct-tag' + (acctIsLive(a) ? ' is-live' : '') + (alt ? ' is-alt' : '') + (cls ? ' ' + cls : '') + '">' +
      (acctIsLive(a) ? '<i class="acct-dot" aria-hidden="true"></i>' : '') +
      '<span class="acct-id">' + esc(a.riotId) + '</span>' +
      '</span>';
  }
  function acctByRiotId(p, id) {
    var list = (p && p.accounts) || [];
    for (var i = 0; i < list.length; i++) if (list[i].riotId === id) return list[i];
    return null;
  }
  /* '지금 쓰는 계정' — 인게임·최근 활동 중인 계정의 맨 마지막이 now 입니다. */
  function acctNow(p) {
    var list = (p && p.accounts) || [];
    for (var i = 0; i < list.length; i++) if (list[i].now || list[i].live) return list[i];
    return list[0] || null;
  }
  /* 화면에 올릴 계정 = 지금 인게임·최근 활동 계정만 (없으면 첫 계정 하나) */
  function acctVisible(p) {
    var list = (p && p.accounts) || [];
    var g = p ? liveGameOf(p.key) : null;
    var out = list.filter(function (a) {
      return a.now || a.live || (g && g.acct && g.acct.riotId === a.riotId);
    });
    if (!out.length) out = list.slice(0, 1);
    return out;
  }
  /* 계정 필터 제목에 쓸 "KR 계정 N개" — 서버 mergedAccounts 가 있으면 그 수를 씁니다. */
  function mergedAcctCount(p) {    if (p && Array.isArray(p.mergedAccounts) && p.mergedAccounts.length) return p.mergedAccounts.length;
    var n = ((p && p.accounts) || []).filter(function (a) { return (a.region || 'KR') === 'KR' && a.ranked; }).length;
    return n || 1;
  }
  /* 서버(/api/solo)가 계정의 ranked·mergedAccounts 를 내려주기 전(data.js 첫 화면)에는
   * 저장된 계정 필터를 지우지 않습니다 — 그러지 않으면 새로고침 때마다 '전체'로 돌아갑니다. */
  function acctMetaKnown(p) {
    if (p && Array.isArray(p.mergedAccounts) && p.mergedAccounts.length) return true;
    return ((p && p.accounts) || []).some(function (a) { return typeof a.ranked === 'boolean'; });
  }
  /* 인게임 카드는 서버가 보낸 liveGame.acct 를 먼저 쓰고, 없으면 data.js 계정 표에서 찾습니다. */
  function igAcct(g, p) {
    var a = g && g.acct;
    if (a && a.riotId) {
      var known = acctByRiotId(p, a.riotId);
      return known ? { riotId: a.riotId, role: a.role || known.role, live: true } : { riotId: a.riotId, role: a.role, live: true };
    }
    return acctNow(p);
  }

  function pName(p) {
    if (lang() === 'ko') return p.nameKo;
    if (lang() === 'ja') return p.nameJa || p.nameIntl || p.nameKo;
    if (lang() === 'zh') return p.nameZh || p.nameIntl || p.nameKo;
    if (lang() === 'tw') return p.nameTw || p.nameZh || p.nameIntl || p.nameKo;
    return p.nameIntl || p.nameEn || p.nameKo;
  }
  /* 캘린더 셀 배지용 이름: 한 칸이 45px 남짓이라 일본어는 카타카나 대신 라틴 표기를 씁니다. */
  function pBarName(p) {
    return lang() === 'ko' ? p.nameKo
      : ((lang() === 'zh' || lang() === 'tw') ? (pName(p) || p.nameIntl || p.nameKo)
        : (p.nameIntl || p.nameEn || p.nameKo));
  }
  /* ShowMaker 처럼 긴 라틴 이름은 낱말 경계(대문자 앞)에서 줄이 바뀔 수 있게 <wbr> 를 넣습니다. */
  function barNameHTML(name) {
    return esc(name).replace(/([a-z])([A-Z])/g, '$1<wbr>$2');
  }
  /* 영어 서수: 1st · 2nd · 3rd · 9th */
  function enOrdinal(n) {
    var m = n % 100;
    if (m >= 11 && m <= 13) return n + 'th';
    return n + ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
  }
  function pReal(p) {
    if (lang() === 'ko') return p.real;
    if (lang() === 'ja') return p.realJa || p.realEn || p.real;
    if (lang() === 'zh') return p.realZh || p.realEn || p.real;
    if (lang() === 'tw') return p.realTw || p.realZh || p.realEn || p.real;
    return p.realEn || p.real;
  }
  /* v3.60.2 — 아바타 1글자 배지는 화면 언어와 상관없이 영문 앞글자로 (수아 님 2026-12-11).
   *  도란 D · 카나비 K · 쇼메이커 S · 스매쉬 S · 딜라이트 D — 같은 글자는 5인 고유 컬러로 구분합니다. */
  function pAvatar(p) {
    var n = String(p.nameIntl || p.nameEn || '').trim();
    if (!n) n = pName(p) || '?';
    n = n.replace(/^[^A-Za-z]+/, '');
    return n ? n.charAt(0).toUpperCase() : '?';
  }
  function pPos(p) { return T('pos.' + (p.pos || 'TOP')); }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /* '11. 25.' 같은 경기 날짜 표기 → 언어별 */
  function matchDate(str) { return window.I18N.matchDate(str); }

  /* v3.40.0 — 경기 행의 상대 시간. 오래된 판(10.16. 같은 날짜)이 최근 경기처럼 보이지 않게
   * '방금 전 · 오늘 · N일 전 · N주 전 · N개월 전'을 날짜 옆에 붙입니다. KST 자정 기준입니다. */
  function kstDayNo(ms) { return Math.floor((Number(ms) + 9 * 3600000) / 86400000); }
  function matchTsOf(m) {
    var ts = Number(m && m.ts);
    if (ts > 0) return ts;
    var d = parseMatchDate(m && m.d);
    return d ? d.getTime() : 0;
  }
  function matchAgoText(m) {
    var ts = matchTsOf(m);
    if (!ts) return '';
    var now = Date.now();
    var diff = now - ts;
    /* 24시간 안쪽은 날짜가 바뀌었어도 '방금 전 / 오늘' — 자정 직후 지난 판이 '1일 전'으로 보이지 않게. */
    if (diff < 3600000) return T('solo.agoNow');
    if (diff < 86400000) return T('solo.agoToday');
    var days = Math.max(1, kstDayNo(now) - kstDayNo(ts));
    if (days < 7) return T('solo.agoDays', { n: days });
    if (days < 56) return T('solo.agoWeeks', { n: Math.floor(days / 7) });
    if (days < 365) return T('solo.agoMonths', { n: Math.floor(days / 30) });
    return T('solo.agoYears', { n: Math.floor(days / 365) });
  }
  function matchAgoHTML(m) {
    var t = matchAgoText(m);
    return t ? '<span class="si-rel">' + esc(t) + '</span>' : '';
  }

  function parseMatchDate(str) {
    var m = /^\s*(\d{1,2})\.\s*(\d{1,2})\.\s*$/.exec(str || '');
    if (!m) return null;
    return new Date(state.checked.getFullYear(), Number(m[1]) - 1, Number(m[2]));
  }
  function relDay(str) {
    var d = parseMatchDate(str);
    if (!d) return matchDate(str);
    /* v3.27.0 — 기준일을 '앱을 만든 날'(2026-11-26)로 고정해 두어서, 시간이 지나면
     * 11.23 판이 '3일 전'처럼 어긋나 보였습니다. 오늘 0시를 기준으로 셉니다. */
    var now = new Date();
    var base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var diff = Math.round((base - d) / 86400000);
    if (diff <= 0) return T('day.today');
    if (diff === 1) return T('day.yesterday');
    if (diff <= 7) return T(pk('time.day', diff), { n: diff });
    return matchDate(str);
  }
  function recent(p, n) { return p.matches.slice(0, n || 5); }
  function tally(list) {
    var w = 0, l = 0, k = 0, d = 0, a = 0;
    list.forEach(function (m) {
      m.win ? w++ : l++;
      var parts = m.kda.split('/').map(Number);
      k += parts[0] || 0; d += parts[1] || 0; a += parts[2] || 0;
    });
    return {
      g: list.length, w: w, l: l, k: k, d: d, a: a,
      rate: list.length ? Math.round((w / list.length) * 100) : 0,
      kda: d ? ((k + a) / d).toFixed(1) : '-'
    };
  }
  function wl(w, l) { return T('pick.wl', { w: w, l: l }); }
  function barHeight(m) {
    var parts = m.kda.split('/').map(Number);
    var involvement = (parts[0] || 0) + (parts[2] || 0);
    return Math.max(4, Math.min(14, 4 + Math.round(involvement / 4)));
  }
  function relTime(ts) {
    var diff = Date.now() - ts;
    if (diff < 60000) return T('time.just');
    if (diff < 3600000) return T('time.min', { n: Math.floor(diff / 60000) });
    if (diff < 86400000) return T('time.hour', { n: Math.floor(diff / 3600000) });
    if (diff < 604800000) { var dd = Math.floor(diff / 86400000); return T(pk('time.day', dd), { n: dd }); }
    return T('time.old');
  }

  /* 티어·전적 표기: 서버가 숫자/키를 주면 언어별로, 없으면 넘어온 문자열 그대로 */
  function tierText(p) {
    if (p.tierKey) {
      var name = T('tier.' + String(p.tierKey).toUpperCase());
      var rank = p.tierRank && ['MASTER', 'GRANDMASTER', 'CHALLENGER'].indexOf(String(p.tierKey).toUpperCase()) < 0
        ? ' ' + p.tierRank : '';
      return name + rank;
    }
    return p.tier || T('tier.UNRANKED');
  }
  function tierShort(p) {
    if (p.tierKey && String(p.tierKey).toUpperCase() === 'DIAMOND') return T('tier.short.DIAMOND') + (p.tierRank ? ' ' + p.tierRank : '');
    return tierText(p);
  }
  function lpText(p) {
    if (p.lpValue != null) return p.lpValue + ' LP';
    return p.lp || '-';
  }
  function recordText(p) {
    if (p.wins != null && p.losses != null) {
      var total = p.wins + p.losses;
      var rate = total ? Math.round((p.wins / total) * 100) : 0;
      return wl(p.wins, p.losses) + ' · ' + T('winrate', { r: rate });
    }
    return p.record || '';
  }
  function winRateText(p) {
    if (p.wins != null && p.losses != null) {
      var total = p.wins + p.losses;
      var rate = total ? Math.round((p.wins / total) * 100) : 0;
      return T('winrate', { r: rate });
    }
    return (p.record || '').split('·')[1] ? (p.record.split('·')[1] || '').trim() : '';
  }

  /* 챔피언 이름: 데이터는 한국어, Riot API 는 영어로 줍니다. 표에서 각 언어 칸을 찾아 바꿉니다. */
  var CHAMP_INDEX = null;
  function normChamp(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
  function champIndex() {
    if (CHAMP_INDEX) return CHAMP_INDEX;
    CHAMP_INDEX = { ko: {}, en: {}, ja: {}, zh: {}, tw: {}, vi: {}, es: {}, pt: {}, th: {}, id: {} };
    Object.keys(CHAMPIONS || {}).forEach(function (id) {
      var row = CHAMPIONS[id];
      if (!row || !row.length) return;
      CHAMP_INDEX.ko[row[0]] = row;
      CHAMP_INDEX.en[normChamp(row[1])] = row;
      CHAMP_INDEX.ja[row[2]] = row;
      ['zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'].forEach(function (code, i) {
        var name = row[3 + i];
        if (name) CHAMP_INDEX[code][name] = row;
      });
      /* v3.67.20 — Riot 내부 ID(예: 'MonkeyKing')는 영문 이름('Wukong')과 달라 표에서 못 찾습니다.
       * 객체 key 도 영문 칸에 함께 색인해 '오공' 처럼 화면 언어 이름으로 나오게 합니다. (이미 있으면 그대로 둠) */
      var key = normChamp(id);
      if (key && !CHAMP_INDEX.en[key]) CHAMP_INDEX.en[key] = row;
    });
    return CHAMP_INDEX;
  }
  /* 언어별 챔피언 이름이 들어 있는 표 칸 (ko·en·ja 다음 7개 언어는 같은 순서) */
  var CHAMP_COL = { ko: 0, en: 1, ja: 2, zh: 3, tw: 4, vi: 5, es: 6, pt: 7, th: 8, id: 9 };
  function champText(name) {
    if (name == null) return '';
    var idx = champIndex();
    var row = idx.ko[name] || idx.en[normChamp(name)] || idx.ja[name] || idx.zh[name];
    if (!row) {
      for (var k in idx) { if (idx[k][name]) { row = idx[k][name]; break; } }
    }
    if (!row) return name;
    var col = CHAMP_COL[lang()];
    return row[col] || row[1] || row[0];
  }

  function avatar(p) { return '<span class="pav">' + pAvatar(p) + '<span class="badge-pos">' + pPos(p) + '</span></span>'; }

  /* 경기 행의 포지션: 데이터는 한국어('탑')나 Riot 키('TOP') 둘 다 올 수 있어 하나로 맞춥니다. */
  var ROLE_KEY = { '탑': 'TOP', '정글': 'JGL', '미드': 'MID', '원딜': 'BOT', '서폿': 'SUP', 'TOP': 'TOP', 'JUNGLE': 'JGL', 'JGL': 'JGL', 'MIDDLE': 'MID', 'MID': 'MID', 'BOTTOM': 'BOT', 'BOT': 'BOT', 'ADC': 'BOT', 'UTILITY': 'SUP', 'SUPPORT': 'SUP', 'SUP': 'SUP' };
  function roleText(role) {
    var key = ROLE_KEY[role];
    return key ? T('pos.' + key) : (role || '');
  }

  /* ---------- 정적 문구(HTML) 다국어 ---------- */
  function applyStatic() {
    $$('[data-i18n]').forEach(function (el) {
      var key = el.getAttribute('data-i18n');
      el.textContent = T(key);
    });
    /* 문장 안에 강조 칩(<span class="gh-k">)이 섞인 문구는 innerHTML 로 넣습니다.
       이 문구들은 i18n.js 사전에 직접 쓴 것이라 바깥에서 들어온 값이 아닙니다. */
    $$('[data-i18n-html]').forEach(function (el) {
      el.innerHTML = T(el.getAttribute('data-i18n-html'));
    });
    $$('[data-i18n-attr]').forEach(function (el) {
      el.getAttribute('data-i18n-attr').split(';').forEach(function (pair) {
        var i = pair.indexOf(':');
        if (i < 1) return;
        var attr = pair.slice(0, i).trim();
        var key = pair.slice(i + 1).trim();
        if (attr && key) el.setAttribute(attr, T(key));
      });
    });
    $$('.tab').forEach(function (tab) {
      var key = 'tab.' + tab.getAttribute('data-tab');
      var span = tab.querySelector('span');
      if (span) span.textContent = T(key);
    });
    var cheerInput = $('#cheerInput');
    if (cheerInput) cheerInput.setAttribute('aria-label', T('cheer.aria'));
    var cheerSend = $('.cheer-send');
    if (cheerSend) cheerSend.setAttribute('aria-label', T('cheer.send'));
    var pillsSolo = $('#pillsSolo');
    if (pillsSolo) pillsSolo.setAttribute('aria-label', T('solo.pickerAria'));
    var pillsRecords = $('#pillsRecords');
    if (pillsRecords) pillsRecords.setAttribute('aria-label', T('solo.pickerAria'));
    var footAbout = $('#footAbout');
    if (footAbout) footAbout.innerHTML = T('foot.about');
    var seasonMeta = $('#seasonMeta');
    if (seasonMeta) seasonMeta.innerHTML = T('official.seasonMeta');
    var seasonNote = $('#seasonNote');
    if (seasonNote) seasonNote.textContent = T('official.seasonNote');
    var lolesports = $('#lolesportsLink');
    if (lolesports) lolesports.href = L(CHANNELS.lolesportsSchedule);
  }

  /* ---------- 언어 전환 컨트롤 (10개국어 · 헤더 버튼 + 팝오버) ---------- */
  var GLOBE_IC = '<svg class="gl" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.4" stroke="currentColor" stroke-width="1.6"/><path d="M3.6 12h16.8M12 3.6c2.25 2.3 3.4 5.3 3.4 8.4s-1.15 6.1-3.4 8.4c-2.25-2.3-3.4-5.3-3.4-8.4S9.75 5.9 12 3.6Z" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
  var CHEV_IC = '<svg class="chev" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m7.5 10 4.5 4.5L16.5 10" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var OK_IC = '<svg class="lp-ok" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m5 12.7 4.4 4.4L19 7.3" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var INFO_IC = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.6" stroke="currentColor" stroke-width="1.7"/><path d="M12 10.6v6" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="12" cy="7.6" r="1.05" fill="currentColor"/></svg>';
  var langPopOpen = false;

  function langMetaOf(code) {
    var list = window.I18N.LANGS;
    for (var i = 0; i < list.length; i++) if (list[i].code === code) return list[i];
    return list[0];
  }

  /* 버튼 위치에 맞춰 팝오버를 붙입니다. 좁은 화면에서는 헤더 바로 아래 시트로. */
  function placeLangPop() {
    var btn = $('#langBtn'), pop = $('#langPop'), bar = document.querySelector('.appbar');
    if (!btn || !pop) return;
    var r = btn.getBoundingClientRect();
    var vw = window.innerWidth, vh = window.innerHeight;
    var narrow = vw <= 520;
    var w = narrow ? Math.min(vw - 20, 400) : 356;
    pop.style.width = w + 'px';
    var left = r.right - w;
    if (left < 10) left = 10;
    if (left + w > vw - 10) left = vw - w - 10;
    var top = narrow && bar ? Math.round(bar.getBoundingClientRect().bottom + 8) : Math.round(r.bottom + 10);
    pop.classList.toggle('is-sheet', narrow);
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = top + 'px';
    var cx = Math.round(r.left + r.width / 2 - left);
    cx = Math.max(18, Math.min(w - 18, cx));
    pop.style.setProperty('--caret-x', cx + 'px');
    if (!narrow) {
      var h = pop.getBoundingClientRect().height;
      if (top + h > vh - 12) {
        pop.classList.add('is-up');
        pop.style.top = Math.max(12, Math.round(r.top - h - 12)) + 'px';
        pop.style.setProperty('--pop-origin', 'bottom right');
      } else {
        pop.classList.remove('is-up');
        pop.style.setProperty('--pop-origin', 'top right');
      }
    }
  }

  function openLangPop(focusIt) {
    var pop = $('#langPop'), btn = $('#langBtn');
    if (!pop || !btn) return;
    langPopOpen = true;
    pop.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    placeLangPop();
    if (focusIt) {
      var on = pop.querySelector('.lp-item.is-on') || pop.querySelector('.lp-item');
      if (on) on.focus();
    }
  }

  function closeLangPop(refocus) {
    var pop = $('#langPop'), btn = $('#langBtn');
    if (!pop || !langPopOpen) return;
    langPopOpen = false;
    pop.hidden = true;
    if (btn) {
      btn.setAttribute('aria-expanded', 'false');
      if (refocus) btn.focus();
    }
  }

  function renderLangSwitch() {
    var host = $('#langSwitch'), pop = $('#langPop');
    if (!host || !pop) return;
    var cur = lang();
    var meta = langMetaOf(cur);

    if (!host.firstElementChild) {
      host.innerHTML =
        '<button class="lang-trigger" id="langBtn" type="button" aria-haspopup="listbox" aria-expanded="false">' +
          GLOBE_IC +
          '<span class="ls-code">' + meta.label + '</span>' +
          CHEV_IC +
        '</button>';
      pop.innerHTML =
        '<div class="lp-head">' + GLOBE_IC + '<b class="lp-title"></b><span class="lp-count"></span></div>' +
        '<div class="lp-grid">' +
          window.I18N.LANGS.map(function (l) {
            return '<button class="lp-item" type="button" role="option" aria-selected="false"' +
              ' data-lang="' + l.code + '" lang="' + l.htmlLang + '" title="' + l.name + '">' +
                '<span class="lp-name">' + l.name + '</span>' +
                '<span class="lp-code">' + l.label + '</span>' +
                OK_IC +
              '</button>';
          }).join('') +
        '</div>' +
        '<div class="lp-foot">' + INFO_IC + '<span class="lp-foot-txt"></span></div>';

      $('#langBtn').addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        if (langPopOpen) closeLangPop(false); else openLangPop(false);
      });
      $('#langBtn').addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          /* 문서 쪽 ↑↓ 핸들러까지 올라가면 한 번에 두 칸씩 움직여, 여기서 멈춥니다. */
          e.preventDefault(); e.stopPropagation();
          openLangPop(true);
        }
      });
      pop.addEventListener('click', function (e) {
        var item = e.target.closest('[data-lang]');
        if (!item) return;
        var code = item.getAttribute('data-lang');
        closeLangPop(false);
        if (code !== lang()) window.I18N.setLang(code);
      });
      document.addEventListener('click', function (e) {
        if (!langPopOpen) return;
        if (e.target.closest('#langPop') || e.target.closest('#langSwitch')) return;
        closeLangPop(false);
      });
      document.addEventListener('keydown', function (e) {
        if (!langPopOpen) return;
        if (e.key === 'Escape') { e.preventDefault(); closeLangPop(true); return; }
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
        var items = [].slice.call(pop.querySelectorAll('.lp-item'));
        var i = items.indexOf(document.activeElement);
        e.preventDefault();
        if (e.key === 'Home') i = 0;
        else if (e.key === 'End') i = items.length - 1;
        else i = i < 0 ? 0 : (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items[i].focus();
      });
      window.addEventListener('resize', function () { if (langPopOpen) placeLangPop(); });
      window.addEventListener('scroll', function () { if (langPopOpen) closeLangPop(false); }, { passive: true });
    }

    var btn = $('#langBtn');
    if (btn) {
      btn.querySelector('.ls-code').textContent = meta.label;
      btn.setAttribute('aria-label', T('lang.label') + ' · ' + meta.name);
    }
    var title = pop.querySelector('.lp-title');
    if (title) title.textContent = T('lang.label');
    var count = pop.querySelector('.lp-count');
    if (count) count.textContent = T('lang.count');
    var foot = pop.querySelector('.lp-foot-txt');
    if (foot) foot.textContent = T('lang.saved');
    pop.setAttribute('aria-label', T('lang.menuAria'));
    [].slice.call(pop.querySelectorAll('.lp-item')).forEach(function (item) {
      var on = item.getAttribute('data-lang') === cur;
      item.classList.toggle('is-on', on);
      item.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }

  /* ---------- 테마 ---------- */
  /* ---------- 테마 (2단: 베이스 × 포인트) ---------- */
  /* 저장된 값을 읽어 옵니다. 예전 dk.signal.theme(dark|mint)은 black/white 로 이어받습니다. */
  function loadTheme() {
    var base = store.get(BASE_KEY, '');
    var point = store.get(POINT_KEY, '');
    if (base !== 'black' && base !== 'amoled' && base !== 'white') {
      base = store.get(THEME_KEY, '') === 'mint' ? 'white' : 'black';
      store.set(BASE_KEY, base);
      if (!point) point = 'signal';
      store.set(POINT_KEY, point);
      store.del(THEME_KEY);
    }
    if (!THEME_POINTS[point]) {
      point = 'signal';
      store.set(POINT_KEY, point);
    }
    themeBase = base;
    themePoint = point;
  }

  /* 베이스 라벨 키 — 블랙 / 완전 블랙 / 화이트 */
  function themeBaseKey(base) {
    return base === 'white' ? 'theme.baseWhite' : (base === 'amoled' ? 'theme.baseAmoled' : 'theme.baseBlack');
  }

  function themeLabel() {
    return T(themeBaseKey(themeBase)) + ' + ' + T(THEME_POINTS[themePoint].key);
  }

  /* 상단 상태바·브라우저 UI 색 — 베이스 바탕과 같은 값으로 맞춥니다(회색 띠 방지) */
  function themeColorOf(base) {
    return base === 'white' ? '#F7FAFB' : (base === 'amoled' ? '#000000' : '#0B1117');
  }

  function updateThemeUI() {
    var root = document.documentElement;
    root.setAttribute('data-base', themeBase);
    root.setAttribute('data-point', themePoint);

    var btn = $('#themeBtn');
    if (btn) {
      btn.setAttribute('aria-label', T('theme.open') + ' · ' + themeLabel());
      btn.setAttribute('title', T('theme.open'));
    }
    var meta = $('#themeColor');
    if (meta) meta.setAttribute('content', themeColorOf(themeBase));
    var iosBar = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (iosBar) iosBar.setAttribute('content', themeBase === 'white' ? 'default' : 'black-translucent');

    var modal = $('#themeModal');
    if (modal) {
      [].slice.call(modal.querySelectorAll('[data-th-base]')).forEach(function (b) {
        var on = b.getAttribute('data-th-base') === themeBase;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      [].slice.call(modal.querySelectorAll('[data-th-point]')).forEach(function (b) {
        var on = b.getAttribute('data-th-point') === themePoint;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      var nw = modal.querySelector('.th-new');
      if (nw) nw.hidden = store.get('dk.signal.newSeen', '') === 'amoled';
    }
    syncFontSizeUI();
    var now = $('#thNowLabel');
    if (now) now.textContent = themeLabel();
  }

  function setTheme(base, point) {
    if (base === 'black' || base === 'amoled' || base === 'white') {
      themeBase = base;
      store.set(BASE_KEY, base);
      /* 'NEW' 배지는 완전 블랙을 한 번 골라 보면 사라집니다 */
      if (base === 'amoled') { try { store.set('dk.signal.newSeen', 'amoled'); } catch (e) {} }
    }
    if (THEME_POINTS[point]) {
      themePoint = point;
      store.set(POINT_KEY, point);
    }
    updateThemeUI();
  }

  /* ---------- v3.42.0 ② 글씨 크기 (보통 · 크게 +15%) ----------
   * 저장값이 없으면 새 기본(보통), 'big' 이면 크게. 화면은 html[data-fs] 만 바꿔
   * CSS 의 calc(<기본>px * var(--fs)) 가 글자만 키우게 합니다(카드 폭·여백 그대로). */
  function loadFontSize() {
    fontSize = store.get(FS_KEY, '') === 'big' ? 'big' : 'normal';
    document.documentElement.setAttribute('data-fs', fontSize);
  }
  function setFontSize(v) {
    fontSize = v === 'big' ? 'big' : 'normal';
    store.set(FS_KEY, fontSize);
    document.documentElement.setAttribute('data-fs', fontSize);
    syncFontSizeUI();
  }
  function syncFontSizeUI() {
    var modal = $('#themeModal');
    if (!modal) return;
    [].slice.call(modal.querySelectorAll('[data-th-fs]')).forEach(function (b) {
      var on = b.getAttribute('data-th-fs') === fontSize;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  /* 헤더 팔레트 버튼 → 아래에서 올라오는 2단 테마 시트 */
  function openThemeSheet() {
    var host = $('#themeModal');
    var btn = $('#themeBtn');
    if (!host) return;
    updateThemeUI();
    host.hidden = false;
    if (btn) btn.setAttribute('aria-expanded', 'true');
    document.body.classList.add('is-sheet');
    var sheet = host.querySelector('.th-sheet');
    if (sheet) { try { sheet.focus({ preventScroll: true }); } catch (e) { sheet.focus(); } }
  }
  function closeThemeSheet() {
    var host = $('#themeModal');
    var btn = $('#themeBtn');
    if (!host || host.hidden) return;
    host.hidden = true;
    if (btn) { btn.setAttribute('aria-expanded', 'false'); try { btn.focus({ preventScroll: true }); } catch (e) {} }
    document.body.classList.remove('is-sheet');
  }
  function toggleTheme() { openThemeSheet(); }

  /* ---------- 알림 배너 ---------- */
  var banner = $('#pushBanner'), bannerTimer = null;
  function showBanner(title, text, stay) {
    if (!banner) return;
    $('#pbTitle').textContent = title;
    $('#pbText').textContent = text;
    banner.hidden = false;
    void banner.offsetWidth;
    banner.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(hideBanner, stay || 6500);
  }
  function hideBanner() {
    if (!banner) return;
    banner.classList.remove('show');
    setTimeout(function () { banner.hidden = true; }, 260);
  }
  if (banner) {
    banner.addEventListener('click', function (e) {
      if (e.target.closest('.pb-close')) return hideBanner();
      hideBanner();
      window.open(current().opgg, '_blank');
    });
    var closeBtn = $('#pbClose');
    if (closeBtn) closeBtn.addEventListener('click', function (e) { e.stopPropagation(); hideBanner(); });
  }

  /* ---------- 공통 뷰 ---------- */
  function pillsHTML() {
    return PLAYERS.map(function (p) {
      return '<button class="pill' + (p.key === state.player ? ' is-active' : '') + '" type="button" role="tab" aria-selected="' +
        (p.key === state.player) + '" data-player="' + p.key + '">' + pName(p) +
        '<span class="pos">' + p.pos + '</span></button>';
    }).join('');
  }

  function renderPills() {
    ['#pillsSolo'].forEach(function (sel) {
      var host = $(sel);
      if (host) host.innerHTML = pillsHTML();
    });
  }

  function dotsHTML(list) {
    return list.map(function (m) { return '<i class="' + (m.win ? 'w' : 'l') + '"></i>'; }).join('');
  }

  function bellBtn(key, extraClass) {
    var on = isPushOn(key);
    var p = player(key);
    return '<button class="' + (extraClass || 'bell-mini') + (on ? '' : ' is-off') + '" type="button" data-push-toggle="' + key + '"' +
      ' role="switch" aria-checked="' + on + '" aria-label="' + T(on ? 'notify.pushToggleOn' : 'notify.pushToggleOff', { name: pName(p) }) + '">' +
      '<svg class="b-on" viewBox="0 0 20 20" width="13" height="13" fill="none" aria-hidden="true">' +
        '<path d="M4.7 13.2V9.4a5.3 5.3 0 0 1 10.6 0v3.8l1.2 1.5H3.5l1.2-1.5Z" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>' +
        '<path d="M8.3 16.6a1.85 1.85 0 0 0 3.4 0" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>' +
      '<svg class="b-off" viewBox="0 0 20 20" width="13" height="13" fill="none" aria-hidden="true">' +
        '<path d="M4.7 13.2V9.4a5.3 5.3 0 0 1 10.6 0v3.8l1.2 1.5H3.5l1.2-1.5Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>' +
        '<path d="M8.3 16.6a1.85 1.85 0 0 0 3.4 0" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>' +
        '<path d="M3.4 3.4l13.2 13.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>';
  }

  /* ---------- 최애 포커스 배너 ---------- */
  var STAR_ON = '<svg class="st" viewBox="0 0 20 20" width="10" height="10" aria-hidden="true"><path d="M10 2.3l2.4 4.86 5.36.78-3.88 3.78.92 5.34L10 14.53l-4.8 2.53.92-5.34L2.24 7.94l5.36-.78L10 2.3Z" fill="currentColor"/></svg>';
  var STAR_OFF = '<svg class="st" viewBox="0 0 20 20" width="10" height="10" aria-hidden="true"><path d="M10 2.3l2.4 4.86 5.36.78-3.88 3.78.92 5.34L10 14.53l-4.8 2.53.92-5.34L2.24 7.94l5.36-.78L10 2.3Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';

  function objParticle(name) {
    var c = name.charCodeAt(name.length - 1);
    return (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 !== 0) ? '을' : '를';
  }
  function topicParticle(name) {
    var c = name.charCodeAt(name.length - 1);
    return (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 !== 0) ? '은' : '는';
  }
  /* v3.42.0 — 이름 받침에 따른 조사. ko 문장에서만 {wa}{ga}{neun}{eul} 로 쓰고, 다른 언어는 쓰지 않습니다.
   *  받침 있음(도란): 과 · 이 · 은 · 을   /   받침 없음(카나비·스매쉬): 와 · 가 · 는 · 를 */
  function hasJong(name) {
    var s = String(name || '').trim();
    if (!s) return false;
    var c = s.charCodeAt(s.length - 1);
    return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 !== 0;
  }
  function waParticle(name) { return hasJong(name) ? '과' : '와'; }
  /* 질문 문구 토큰 — {name} {year} {nextYear} + 한국어 조사 4종 */
  function qVars(p, name, year, nextYear) {
    var n = (p && p.nameKo) ? p.nameKo : String(name || '');
    var ko = lang() === 'ko';
    var jong = ko && hasJong(n);
    return {
      name: name, year: year, nextYear: nextYear,
      wa: ko ? (jong ? '과' : '와') : '',
      ga: ko ? (jong ? '이' : '가') : '',
      neun: ko ? (jong ? '은' : '는') : '',
      eul: ko ? (jong ? '을' : '를') : ''
    };
  }

  /* 화면 아래에 잠깐 뜨는 확인 문구 */
  var toastTimer = null;
  function toast(msg) {
    var el = document.getElementById('appToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'appToast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }

  /* 배너 안 선수 퀵 스위처 (내 최애 칩에는 별 표시) */
  function pickSwitchHTML() {
    return '<div class="pick-switch" role="tablist" aria-label="' + T('pick.switchAria') + '">' +
      PLAYERS.map(function (pp) {
        var on = pp.key === state.player;
        var fav = pp.key === myPick;
        return '<button class="psw' + (on ? ' is-active' : '') + (fav ? ' is-fav' : '') + '" type="button" role="tab"' +
          ' aria-selected="' + on + '" data-player="' + pp.key + '"' +
          ' aria-label="' + T('pick.viewAria', { name: pName(pp) }) + (fav ? T('pick.favSuffix') : '') + '">' +
          (fav ? STAR_ON : '') + '<span>' + pName(pp) + '</span></button>';
      }).join('') +
    '</div>';
  }

  function pinBtnHTML(pinned) {
    return '<button class="pin-btn' + (pinned ? ' is-on' : '') + '" type="button" data-pin="1"' +
      ' aria-pressed="' + pinned + '"' +
      ' aria-label="' + T(pinned ? 'pick.pinAriaOn' : 'pick.pinAriaOff') + '"' +
      ' title="' + T(pinned ? 'pick.pinAriaOn' : 'pick.pinAriaOff') + '">' +
      (pinned ? STAR_ON : STAR_OFF) + '<span>' + T(pinned ? 'pick.pinned' : 'pick.pin') + '</span></button>';
  }

  function pinPlayer(key) {
    var p = player(key);
    if (key === myPick) {
      toast(T('pick.toastSame', { name: pName(p), topic: lang() === 'ko' ? topicParticle(p.nameKo) : '' }));
      return;
    }
    myPick = key;
    store.set(MYPICK_KEY, key);
    state.player = key;
    try { if (window.DKT) DKT.markPlayer(key); } catch (e) {}
    chbFollowMypick();   /* v3.42.0 — 최애를 바꾸면 홈 응원 카드도 새 최애로 돌아갑니다 */
    renderAll();
    toast(T('pick.toastNew', { name: pName(p), obj: lang() === 'ko' ? objParticle(p.nameKo) : '' }));
  }

  /* ---------- 방송국·전적 링크 ---------- */
  var PLATFORM = {
    chzzk: { label: 'CHZZK', cls: 'is-chzzk' },
    soop: { label: 'SOOP', cls: 'is-soop' }
  };

  function streamLinksHTML(p, withStats) {
    var out = '';
    (p.streams || []).forEach(function (s) {
      var meta = PLATFORM[s.platform] || { label: s.platform.toUpperCase(), cls: '' };
      out += '<a class="link-chip ' + meta.cls + '" href="' + s.url + '" target="_blank" rel="noopener"' +
        ' title="' + (s.handle || meta.label) + '">' +
        '<i class="dot"></i>' + meta.label + '<em>' + T('links.stream') + '</em></a>';
    });
    if (withStats !== false) {
      out += '<a class="link-chip is-stats" href="' + p.opgg + '" target="_blank" rel="noopener">' + p.statsLabel + '</a>';
    }
    return out;
  }

  function linksHTML(p, extraClass) {
    return '<div class="link-row ' + (extraClass || '') + '">' + streamLinksHTML(p) + '</div>' +
      '<p class="link-note">' + T('links.note') + '</p>';
  }

  /* MY PICK 안의 '지금 게임 중' 줄 — 누르면 양 팀 챔피언 시트가 열립니다. */
  function pickLiveHTML(p) {
    var g = liveGameOf(p.key);
    if (g) {
      return '<button class="pick-live" type="button" data-live="' + p.key + '" aria-label="' + esc(T('ingame.openAria', { name: pName(p) })) + '">' +
        '<i class="pl-dot" aria-hidden="true"></i><b class="pl-text">' + esc(liveBadgeText(g)) + '</b>' +
        '<span class="pl-go">' + T('ingame.detail') + ' ›</span></button>';
    }
    if (p.inGame) {
      return '<span class="pick-live is-plain"><i class="pl-dot" aria-hidden="true"></i><b class="pl-text">' + esc(T('ingame.mode.other')) + '</b></span>';
    }
    return '';
  }

  /* ---------- MY PICK · 이 선수의 다음 기념일 · 일정 D-DAY 한 줄 ----------
   * 생일과 데뷔일 중 가까운 쪽을 크게, 나머지 하나는 잔글씨에 D-day 와 함께 둡니다.
   * 진행 중인 투표에 이 선수가 후보로 있으면 그 투표도 같은 줄에 붙습니다.
   * 누르면 캘린더 탭으로 이동합니다(data-tab="official"). */
  function pickDDayHTML(p) {
    var b = nextBirthday(p.birthday);
    var db = nextAnniversary(p.debut);
    if (!b && !db) return '';
    var byBirthday = !!b && (!db || b.days <= db.days);
    var main = byBirthday ? b : db;
    if (!main || !main.date) return '';
    var by = /^(\d{4})/.exec(String(p.birthday || ''));
    var age = (b && by) ? (b.date.getFullYear() - Number(by[1])) : null;
    var icon = byBirthday ? '🎂' : '🎉';
    var title = byBirthday
      ? T('event.birthday', { name: pName(p) })
      : T('event.debut', { name: pName(p), n: db.years });
    /* 한글·한자·일본어는 2027.07.22 (목) 꼴, 라틴·태국·베트남어는 짧은 날짜 + 연도 */
    var l = lang();
    var dateTxt = (l === 'ko' || l === 'ja' || l === 'zh' || l === 'tw')
      ? window.I18N.feedDate(main.date)
      : (window.I18N.shortDate(main.date) + ' ' + main.date.getFullYear());
    var parts = [];
    /* 큰 줄이 생일이면 잔글씨에 데뷔 N주년 D-day, 큰 줄이 데뷔면 잔글씨에 생일 D-day 를 둡니다. */
    if (age != null) parts.push('<b>' + esc(T('home.ddAge', { n: age })) + '</b>');
    if (byBirthday) {
      if (db) parts.push('<span>' + esc(T('home.ddDebutOnly', { n: db.years })) + ' ' + esc(ddayText(db.days)) + '</span>');
    } else {
      if (b) parts.push('<span>' + esc(T('home.ddBirthdayOnly')) + ' ' + esc(ddayText(b.days)) + '</span>');
    }
    /* 진행 중인 투표에 이 선수가 후보면 함께 (예: 쇼메이커 인기상 · 스매쉬 신인상) */
    var names = [p.nameKo, p.real, p.nameIntl, p.nameEn].filter(Boolean);
    var vote = null;
    openVotes().forEach(function (v) {
      if (vote) return;
      var cand = String(L(v.candidate) || '').toLowerCase();
      var hit = names.some(function (n) { return cand.indexOf(String(n).toLowerCase()) > -1; });
      if (hit) vote = v;
    });
    var voteTag = vote
      ? '<span class="dd-vote">🗳️ ' + esc(L(vote.title)) + ' ' + esc(ddayText(voteDaysUntil(vote.deadline))) + '</span>'
      : '';
    var sub = parts.join('<span class="dd-sep" aria-hidden="true"></span>') + voteTag;
    return '<button class="hm-dday" type="button" data-tab="official"' +
      ' aria-label="' + esc(T('home.ddAria', { title: title, date: dateTxt, n: Math.max(0, main.days) })) + '">' +
      '<span class="dd-ic" aria-hidden="true">' + icon + '</span>' +
      '<span class="dd-tx">' +
        '<span class="dd-top"><b class="dd-t">' + esc(title) +
          '<span class="dd-date">' + esc(dateTxt) + '</span></b>' +
          '<span class="dd-d">' + esc(ddayText(main.days)) + '</span></span>' +
        (sub ? '<span class="dd-s">' + sub + '</span>' : '') +
      '</span>' +
      '<span class="dd-go" aria-hidden="true">›</span>' +
    '</button>';
  }

  function renderPick() {
    var host = $('#pickBanner');
    if (!host) return;
    var p = current();
    var acct = acctNow(p);
    var pinned = p.key === myPick;
    var fav = player(myPick);
    var lv = liveOf(p.key);
    host.setAttribute('data-p', p.key);
    host.innerHTML =
      '<div class="pick-head">' +
        (pinned
          ? '<span class="mypick">' + STAR_ON + '<span class="mp-tx">' + T('pick.mypick', { name: pName(p) }) + '</span></span>'
          : '<span class="mypick is-preview"><i></i><span class="mp-tx">' + T('pick.preview', { name: pName(p) }) + '</span></span>') +
        '<div class="pick-tools">' +
          pinBtnHTML(pinned) +
          bellBtn(p.key) +
        '</div>' +
      '</div>' +
      pickSwitchHTML() +
      '<div class="pick-main">' +
        avatar(p) +
        '<div class="pick-id">' +
          '<div class="pick-name">' + pName(p) + '<em>' + pReal(p) + '</em>' + liveBadge(p.key, 'pick-onair') +
            (acct && acct.role === 'alt' ? acctTagHTML(acct, 'is-pick') : '') + '</div>' +
          (lv
            ? '<div class="pick-stline is-live"><i class="st-dot" aria-hidden="true"></i>' +
                T('home.rowLive', { platform: platformText(lv.platform) }) +
                (lv.startedAt ? '<span class="st-sep">·</span>' + T('live.startedAt', { time: clockOf(new Date(lv.startedAt)) }) : '') +
              '</div>'
            : '') +
          '<div class="pick-tier">' + tierText(p) + '<span class="sep">·</span><span class="lp">' + lpText(p) + '</span><span class="sep">·</span>' + winRateText(p) + '</div>' +
        '</div>' +
      '</div>' +
      pickDDayHTML(p) +
      pickLiveHTML(p) +
      pickTagsHTML(p) +
      '<div class="pick-links">' + streamLinksHTML(p) + '</div>';
    if (!pinned) {
      var hint = document.createElement('p');
      hint.className = 'pick-hint';
      hint.innerHTML = T('pick.hint', { fav: pName(fav), name: pName(p), obj: lang() === 'ko' ? objParticle(p.nameKo) : '' });
      host.appendChild(hint);
    }
  }

  /* ---------- 5인 라이브 & 공지 보드 ----------
   * 방송 중 → `SOOP 방송 중 · 21:00`, 오늘 공지 → `방송 공지 · 19시`, 둘 다 없으면 `방송 없음`.
   * 행을 누르면 그 선수가 MY PICK 으로 바뀌고, 🔔 로 선수 솔랭 알림을 켜고 끕니다. */
  function renderBoard() {
    var host = $('#statusGrid');
    if (!host) return;
    var today = ymd(new Date());
    var notes = {};
    var noteCount = 0;
    calNotices().forEach(function (n) {
      if (!calPlayer(n.player)) return;
      /* 본문에서 읽은 일정이 있는 공지는 그 날짜에만 (글 쓴 날에 걸지 않음) */
      var sch = castSchedules(n);
      var hit = sch ? castDaySchedule(n, today) : (n.date === today ? n : null);
      if (!hit) return;
      noteCount++;
      if (!notes[n.player]) notes[n.player] = n;
    });
    var liveCount = 0;
    host.innerHTML = PLAYERS.map(function (p) {
      var me = p.key === state.player;
      var lv = liveOf(p.key);
      var ig = liveGameOf(p.key);
      if (lv) liveCount++;
      var nt = notes[p.key];
      var st;
      if (lv) {
        st = '<i class="d-live"></i>' + esc(T('home.rowLive', { platform: platformText(lv.platform) })) +
          (lv.startedAt ? '<span class="hr-dim">· ' + esc(clockOf(new Date(lv.startedAt))) + '</span>' : '');
      } else if (ig) {
        /* 게임 중이면 어떤 모드인지(솔랭·자유랭·칼바람·아레나) 바로 보이게 — 부계정은 Riot ID 표시 */
        var igA = (ig.acct && (acctByRiotId(p, ig.acct.riotId) || ig.acct)) || acctNow(p);
        st = '<i class="d-live"></i>' + esc(liveBadgeText(ig)) +
          (igA && igA.role === 'alt' && igA.riotId ? '<span class="hr-acct">' + esc(igA.riotId) + '</span>' : '');
      } else if (nt) {
        var t = castDayTimeText(nt, today);
        st = '<i class="d-note"></i>' + esc(T('home.rowNotice')) +
          '<span class="hr-dim">· ' + esc(t || T('cal.today')) + '</span>';
      } else {
        var last = p.matches[0];
        st = '<i class="d-off"></i>' + esc(T('home.rowOff')) +
          (last ? '<span class="hr-dim">· ' + esc(T('home.lastSolo', { d: relDay(last.d) })) + '</span>' : '');
      }
      return '<li class="hm-row' + ((lv || ig) ? ' is-live' : (nt ? ' is-note' : ' is-off')) + (me ? ' is-me' : '') + '" data-p="' + p.key + '">' +
        '<button class="hr-open" type="button" data-player="' + p.key + '"' +
          ' aria-label="' + esc(T('pick.viewAria', { name: pName(p) }) + (p.key === myPick ? T('pick.favSuffix') : '')) + '">' +
          '<span class="hr-av" aria-hidden="true">' + esc(pAvatar(p)) + '</span>' +
          '<span class="hr-tx">' +
            '<span class="hr-nm">' + esc(pName(p)) + '<em>' + esc(pReal(p)) + '</em>' +
              (p.key === myPick ? '<i class="hr-star" aria-hidden="true">★</i>' : '') + '</span>' +
            '<span class="hr-st">' + st + '</span>' +
          '</span>' +
        '</button>' +
        bellBtn(p.key) +
      '</li>';
    }).join('');
    var sub = $('#boardSub');
    if (sub) sub.textContent = T('home.boardSub', { live: liveCount, note: noteCount });
  }

  /* ---------- 🎁 팬 서포트 (쇼메이커 9주년 · 스매쉬 2주년) ----------
   * 진입 팝업(서포트마다 따로 — 1/2 → 2/2 로 이어짐) · 홈 '다가오는 일정 & 투표' 카드 · 캘린더 기간 배지가 같은 값을 씁니다.
   * 값(이름·기간·링크·포스터)은 data.js `SUPPORTS`, 문구는 i18n.js `sup.*`(10개국어). */
  var SUP_POP_KEY = 'dk.signal.supPop.hide';      /* 예전 한 건짜리 키 — 오늘 하루 전체 숨김으로 계속 동작 */
  var SUP_HIDE_KEY = 'dk.signal.supPop.hide.';    /* 서포트별 '오늘 하루 보지 않기' */
  var SUP_SEEN_KEY = 'dk.signal.supPop.seen.';    /* v3.63.4 영구 차단 — v3.67.24 부터 쓰지 않음(기존 값은 시작할 때 한 번 지움) */
  var supSeen = {};          /* 이번 화면에서 이미 띄운 서포트 id */
  var supActiveId = '';      /* 지금 팝업에 열려 있는 서포트 id */
  var supChain = false;      /* 이 팝업을 닫으면 다음 서포트(2/2)로 이어서 띄울지 — 진입 안내에서만 true */

  function supportList() { return (typeof SUPPORTS !== 'undefined') ? SUPPORTS : []; }
  /* id 없이 부르면 첫 서포트 — 예전 한 건짜리 호출과 호환 */
  function supportSrc(id) {
    var list = supportList();
    if (!list.length) return null;
    for (var i = 0; i < list.length; i++) if (id && list[i].id === id) return list[i];
    return list[0];
  }
  /* 서포트 기간(모금 마감까지) 안이면 남은 일수, 밖이면 null */
  function supportDaysOf(s) {
    if (!s || !s.fund) return null;
    var start = dateOf(s.fund.start), end = dateOf(s.fund.end);
    if (!start || !end) return null;
    var t = startOfDay(new Date());
    if (t < startOfDay(start) || t > startOfDay(end)) return null;
    return Math.round((startOfDay(end) - t) / 86400000);
  }
  /* 지금 모금이 돌고 있는 서포트만 — 홈 카드 · 진입 팝업 · 캘린더 배지 */
  function supportsLive() {
    return supportList().filter(function (s) { return supportDaysOf(s) != null; });
  }
  /* 진행 중인 서포트를 모금 시작 순으로 — 진입 팝업 1/2 · 2/2 순서도 이 순서입니다. */
  function supOrdered() {
    return supportsLive().slice().sort(function (a, b) {
      var x = a.fund.start || '', y = b.fund.start || '';
      if (x !== y) return x < y ? -1 : 1;
      return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0);
    });
  }
  /* 이번 해면 12.28, 해가 바뀌면 2027.01.03 처럼 연도를 붙입니다. */
  function supMd(iso) {
    var d = dateOf(iso);
    if (!d) return '';
    return d.getFullYear() === new Date().getFullYear()
      ? calMd(d)
      : d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate());
  }
  function supDate(iso) {
    var d = dateOf(iso);
    return d ? d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()) : '';
  }
  /* 메시지북 줄 — 시작일이 없는 서포트(스매쉬)는 마감만 보여 줍니다. */
  function supMbRange(s) {
    if (!s || !s.messagebook || !s.messagebook.end) return '';
    return s.messagebook.start
      ? supDate(s.messagebook.start) + ' ~ ' + supDate(s.messagebook.end)
      : '~ ' + supDate(s.messagebook.end);
  }
  /* 팝업·캘린더 상세가 함께 쓰는 줄(모금 · 메시지북 · (있으면) 팬아트·사진 · 드랍 전달) */
  function supLinesHTML(id) {
    var s = supportSrc(id);
    if (!s) return '';
    var fundDd = daysUntil(s.fund.end), msgDd = daysUntil(s.messagebook.end);
    /* v3.67.46 — 팬아트·사진 마감은 있는 서포트만(쇼메이커 9주년 · 12.28 연장) */
    var fanart = (s.fanart && s.fanart.end)
      ? '<li><span>' + esc(T('sup.fanart')) + '</span><b>' + esc('~ ' + supDate(s.fanart.end)) + '</b>' +
          '<i>' + esc(T('sup.due', { dday: ddayText(daysUntil(s.fanart.end)) })) + '</i></li>'
      : '';
    var deliver = (s.deliver && s.deliver.date)
      ? '<li><span>' + esc(T('sup.deliverLabel')) + '</span><b>' + esc(supDate(s.deliver.date)) + '</b>' +
          '<i class="is-note">' + esc(L(s.deliver.note) || T('sup.deliverNote')) + '</i></li>'
      : '<li><span>' + esc(T('sup.deliverLabel')) + '</span><b>' + esc(T('sup.deliverTbd')) + '</b>' +
          '<i class="is-note">' + esc(L(s.deliver && s.deliver.note) || '') + '</i></li>';
    return '<li><span>' + esc(T('sup.fund')) + '</span><b>' + esc(supDate(s.fund.start) + ' ~ ' + supDate(s.fund.end)) + '</b>' +
        '<i>' + esc(T('sup.due', { dday: ddayText(fundDd) })) + '</i></li>' +
      '<li><span>' + esc(T('sup.messagebook')) + '</span><b>' + esc(supMbRange(s)) + '</b>' +
        '<i>' + esc(T('sup.due', { dday: ddayText(msgDd) })) + '</i></li>' +
      fanart +
      deliver;
  }

  /* 참여 링크 — data.js `forms` 에 있는 것만 버튼으로 (입금폼 · 메시지북) */
  function supFormsHTML(s) {
    var f = (s && s.forms) || {};
    var btns = '';
    var sid = esc(s.id);
    if (f.deposit) {
      btns += '<a class="sup-cta" href="' + esc(f.deposit) + '" target="_blank" rel="noopener"' +
        ' data-sup-id="' + sid + '" data-sup-kind="deposit">' +
        '<span aria-hidden="true">📝</span>' + esc(T('sup.depositForm')) + ' ↗</a>';
    }
    if (f.messagebook) {
      btns += '<a class="sup-cta is-msg" href="' + esc(f.messagebook) + '" target="_blank" rel="noopener"' +
        ' data-sup-id="' + sid + '" data-sup-kind="msgbook">' +
        '<span aria-hidden="true">💌</span>' + esc(T('sup.messagebookForm')) + ' ↗</a>';
    }
    if (!btns) return '';
    /* 💌 메시지북은 Google 로그인이 필요한 Google Form 이라, 버튼 바로 아래에 한 줄로 알려 줍니다. */
    var note = f.messagebook
      ? '<p class="sup-form-note">' + esc(T('sup.googleLoginNote')) + '</p>'
      : '';
    return '<div class="sup-block sup-forms">' +
      '<span class="sup-bl">' + esc(T('sup.join')) + '</span>' +
      '<div class="sup-cta-row">' + btns + '</div>' + note +
    '</div>';
  }

  /* 입금계좌·(특전)·안내·참여 링크 — 팝업과 캘린더 상세가 같은 마크업을 씁니다 (계좌 정보가 있는 서포트만).
   *  · 특전은 주최자 공지에 적힌 서포트만 (account.perks) — 스매쉬 원문에는 특전 안내가 없습니다.
   *  · 안내는 문의 이메일이 있으면 쇼메이커 문구, 없으면 주최자 DM 안내(스매쉬)를 씁니다. */
  function supInfoHTML(id, opts) {
    var s = supportSrc(id);
    if (!s || !s.account) return '';
    var a = s.account;
    var showPerks = !(opts && opts.perks === false);
    var html = '<div class="sup-info">' +
      '<div class="sup-block">' +
        '<span class="sup-bl">' + esc(T('sup.accounts')) + '</span>' +
        '<div class="sup-kv"><span>' + esc(L(a.bank) || T('sup.bank')) + '</span><b>' + esc(a.bankNo) + '</b></div>' +
        (a.paypal ? '<div class="sup-kv"><span>PayPal</span><b>' + esc(a.paypal) + '</b></div>' : '') +
        (a.minKrw ? '<i class="sup-note">' + esc(T('sup.accNote', { n: Number(a.minKrw).toLocaleString('en-US') })) + '</i>' : '') +
      '</div>';
    if (showPerks && a.perks) {
      html += '<div class="sup-block">' +
        '<span class="sup-bl">' + esc(T('sup.perks')) + '</span>' +
        '<div class="sup-kv"><span class="sup-dot">·</span><b>' + esc(T('sup.perk1')) + '</b></div>' +
        '<div class="sup-kv"><span class="sup-dot">·</span><b>' + esc(T('sup.perk2')) + '</b></div>' +
      '</div>';
    }
    html += '<div class="sup-block">' +
      '<span class="sup-bl">' + esc(T('sup.guide')) + '</span>' +
      (a.email
        ? '<div class="sup-kv"><span class="sup-dot">·</span><b>' + esc(T('sup.guide1')) + '</b></div>' +
          '<div class="sup-kv"><span class="sup-dot">·</span><b>' + esc(T('sup.guide2', { email: a.email })) + '</b></div>'
        : '<div class="sup-kv"><span class="sup-dot">·</span><b>' + esc(T('sup.guideDm', { host: L(s.host) })) + '</b></div>') +
      /* v3.67.46 — 주최자 공지: 팬아트·사진은 폼 마감 후 이메일로 · 메시지북은 응원 메시지만 써도 OK */
      (s.fanart && s.fanart.end
        ? '<div class="sup-kv"><span class="sup-dot">·</span><b>' + esc(T('sup.fanartNote', { date: supMd(s.fanart.end), email: s.fanart.email || a.email })) + '</b></div>' +
          '<div class="sup-kv"><span class="sup-dot">·</span><b>' + esc(T('sup.msgNote')) + '</b></div>'
        : '') +
    '</div>';
    html += supFormsHTML(s);
    return html + '</div>';
  }

  /* ---------- 홈 · 다가오는 일정 & 투표 ----------
   * 진행 중인 투표(마감 가까운 순)와 오늘 방송 공지를 두 장으로 보여 주고,
   * 둘 다 없으면 가장 가까운 공식 일정을 띄웁니다. 누르면 캘린더 탭으로 갑니다. */
  function homeSchedHTML() {
    var cards = [];
    var today = ymd(new Date());
    /* 🎁 팬 서포트 — 진행 중이면 맨 위에. 두 건 이상이면 한 장에 줄로 묶고,
     * 줄을 누르면 그 서포트 단독 팝업이 열립니다. (투표 묶음 카드와 같은 모양) */
    var supLive = supOrdered();
    if (supLive.length === 1) {
      var sup = supLive[0];
      var supDd = daysUntil(sup.messagebook.end);
      cards.push('<button class="hm-ev is-support" type="button" data-sup-open="' + esc(sup.id) + '">' +
        '<span class="hm-ev-top"><span class="hm-ev-k">🎁 ' + esc(L(sup.name)) + '</span>' +
          '<span class="hm-ev-d">' + esc(supDd == null ? '' : ddayText(supDd)) + '</span></span>' +
        '<b class="hm-ev-t">' + esc(T('sup.homeSub', { msg: supMd(sup.messagebook.end), fund: supMd(sup.fund.end) })) + '</b>' +
        '<span class="hm-ev-s">' + esc(L(sup.host) + (sup.deliver && sup.deliver.date ? ' · ' + T('sup.deliverShort', { date: supDate(sup.deliver.date) }) : '')) + '</span>' +
      '</button>');
    } else if (supLive.length > 1) {
      var nearest = supLive.slice().sort(function (x, y) {
        return (daysUntil(x.messagebook.end) == null ? 999 : daysUntil(x.messagebook.end)) -
               (daysUntil(y.messagebook.end) == null ? 999 : daysUntil(y.messagebook.end));
      })[0];
      var nearestDd = daysUntil(nearest.messagebook.end);
      cards.push('<article class="hm-ev is-support is-multi">' +
        '<div class="hm-ev-top">' +
          '<span class="hm-ev-k">🎁 ' + esc(T('sup.homeGroup')) + ' <b class="hv-n">' + supLive.length + '</b></span>' +
          '<span class="hm-ev-d">' + esc(nearestDd == null ? '' : ddayText(nearestDd)) + '</span>' +
        '</div>' +
        '<div class="hv-groups">' + supLive.map(function (x) {
          var dd = daysUntil(x.messagebook.end);
          return '<button class="hv-row sup-row" type="button" data-sup-open="' + esc(x.id) + '">' +
            '<span class="hv-t"><b>' + esc(L(x.name)) + '</b><span class="hv-d">' + esc(dd == null ? '' : ddayText(dd)) + '</span></span>' +
            '<span class="hv-c">' + esc(T('sup.homeSub', { msg: supMd(x.messagebook.end), fund: supMd(x.fund.end) })) +
              ' · ' + esc(L(x.host)) + '</span>' +
          '</button>';
        }).join('') + '</div>' +
      '</article>');
    }
    var open = openVotes();
    if (open.length) {
      /* 2026 b.stage Awards 대상 본선(도란)은 순위 바·광고 투표권 안내가 붙은 카드로,
       * 나머지 투표(하이원 인기상·신인상)는 마감이 가까운 순으로 한 장에 묶습니다. */
      var bs = open.filter(function (v) { return !!(v.bstage || v.heart); })[0];
      if (bs) cards.push(bs.heart ? voteHeartBannerHTML(bs) : voteBstageCardHTML(bs));
      var rest = open.filter(function (v) { return v !== bs; });
      if (rest.length) cards.push(voteGroupCardHTML(rest));
    }
    var casts = calNotices().filter(function (n) {
      if (!calPlayer(n.player)) return false;
      return castSchedules(n) ? !!castDaySchedule(n, today) : n.date === today;
    });
    if (casts.length) {
      var names = casts.map(function (n) {
        var p = calPlayer(n.player);
        var t = castDayTimeText(n, today);
        return pName(p) + (t ? ' ' + t : '');
      }).join(' · ');
      cards.push('<button class="hm-ev is-cast" type="button" data-tab="official">' +
        '<span class="hm-ev-top"><span class="hm-ev-k">📣 ' + esc(T('home.castToday')) + '</span>' +
          '<span class="hm-ev-d is-today">' + esc(T('cal.today')) + '</span></span>' +
        '<b class="hm-ev-t">' + esc(names) + '</b>' +
        '<span class="hm-ev-s">' + esc(T('home.castSub')) + '</span>' +
      '</button>');
    }
    if (!cards.length) {
      var next = null;
      (typeof EVENTS !== 'undefined' ? EVENTS : []).forEach(function (ev) {
        var n = daysUntil(ev.date);
        if (n === null || n < 0) return;
        if (!next || n < next.n) next = { ev: ev, n: n };
      });
      if (next) {
        var icon = next.ev.kind === 'awards' ? '🏆' : (next.ev.kind === 'vote' ? '🗳️' : '📅');
        cards.push('<button class="hm-ev" type="button" data-tab="official">' +
          '<span class="hm-ev-top"><span class="hm-ev-k">' + icon + ' ' + esc(L(next.ev.title)) + '</span>' +
            '<span class="hm-ev-d">' + esc(ddayText(next.n)) + '</span></span>' +
          '<b class="hm-ev-t">' + esc(L(next.ev.sub)) + '</b>' +
          (next.ev.note ? '<span class="hm-ev-s">' + esc(L(next.ev.note)) + '</span>' : '') +
        '</button>');
      }
    }
    if (!cards.length) return '<p class="hm-empty">' + esc(T('home.noSched')) + '</p>';
    return cards.slice(0, 3).join('');
  }
  /* 홈 · b.stage 본선 카드 (순위 바 + 광고 투표권 안내 + 공식 페이지 CTA) */
  function voteBstageCardHTML(v) {
    var dd = daysUntil(v.deadline);
    return '<article class="hm-ev is-vote is-bstage">' +
      '<div class="hm-ev-top">' +
        '<span class="hm-ev-k">🗳️ ' + esc(L(v.event)) + '</span>' +
        '<span class="vp-new">' + esc(T('vote.new')) + '</span>' +
        '<span class="hm-ev-d">' + esc(dd == null ? '' : ddayText(dd)) + '</span>' +
      '</div>' +
      '<b class="hm-ev-t">' + esc(L(v.title)) + '</b>' +
      '<span class="vcard-cand">' + (v.dk ? '<em class="vote-dk">DK</em>' : '') +
        '<b>' + esc(L(v.candidate)) + '</b>' +
        (L(v.candidateNote) ? '<span>' + esc(L(v.candidateNote)) + '</span>' : '') + '</span>' +
      voteRankHTML() +
      '<span class="vcard-meta">' + esc(votePeriodText(v)) +
        (L(v.phase) ? ' <i>· ' + esc(L(v.phase)) + '</i>' : '') + '</span>' +
      '<span class="vcard-meta is-upd">' + esc(voteUpdatedText()) + '</span>' +
      voteMethodHTML(v) +
      '<a class="vgo" href="' + esc(v.url) + '" target="_blank" rel="noopener">' + esc(T('vote.cta')) + '</a>' +
    '</article>';
  }
  /* 홈 · 나머지 투표 묶음 카드 (하이원 인기상·신인상 등 같은 대회끼리)
   *  대회가 섞이면(하이원 + 명예의 전당 등) 대회별로 묶은 목록 카드로 그립니다 —
   *  한 카드에 다른 대회를 섞어 쓰면 머리글의 대회명이 실제와 달라지기 때문입니다. */
  function voteGroupCardHTML(list) {
    var events = {};
    list.forEach(function (v) { events[L(v.event)] = true; });
    if (Object.keys(events).length > 1) return voteMultiCardHTML(list);
    var first = list[0];
    var dd = daysUntil(first.deadline);
    var names = list.map(function (v) { return L(v.candidate); }).join(' · ');
    var titles = list.map(function (v) { return L(v.title); }).join(' · ');
    var rule = [L(first.method)].filter(Boolean).join('');
    return '<article class="hm-ev is-vote">' +
      '<div class="hm-ev-top">' +
        '<span class="hm-ev-k">🗳️ ' + esc(L(first.event)) + '</span>' +
        '<span class="hm-ev-d is-plain">' + esc(dd == null ? '' : ddayText(dd)) + '</span>' +
      '</div>' +
      '<b class="hm-ev-t">' + esc(titles) + '</b>' +
      '<span class="vcard-cand"><em class="vote-dk">DK</em><b>' + esc(names) + '</b>' +
        (rule ? '<span>' + esc(rule) + '</span>' : '') + '</span>' +
      '<span class="vcard-meta">' + esc(votePeriodFullText(first)) + ' <i>· ' + esc(T('vote.ends')) + '</i></span>' +
      '<a class="vgo is-sub" href="' + esc(first.url) + '" target="_blank" rel="noopener">' + esc(T('vote.cta')) + '</a>' +
    '</article>';
  }
  /* 홈 · 대회가 여러 개일 때: 대회 이름 아래에 투표를 한 줄씩 (누르면 각 투표 페이지로) */
  function voteMultiCardHTML(list) {
    var dd = daysUntil(list[0].deadline);
    var groups = [];
    list.forEach(function (v) {
      var key = L(v.event);
      var g = null;
      for (var i = 0; i < groups.length; i++) if (groups[i].event === key) g = groups[i];
      if (!g) { g = { event: key, items: [] }; groups.push(g); }
      g.items.push(v);
    });
    var body = groups.map(function (g) {
      return '<div class="hv-g">' +
        '<span class="hv-glab">' + esc(g.event) + '</span>' +
        g.items.map(function (v) {
          var d = daysUntil(v.deadline);
          return '<a class="hv-row" href="' + esc(v.url) + '" target="_blank" rel="noopener">' +
            '<span class="hv-t"><b>' + esc(L(v.title)) + '</b><span class="hv-d">' + esc(ddayText(d)) + '</span></span>' +
            '<span class="hv-c">' + (v.dk ? '<em class="vote-dk">DK</em>' : '') + esc(L(v.candidate)) + '</span>' +
          '</a>';
        }).join('') +
      '</div>';
    }).join('');
    return '<article class="hm-ev is-vote is-multi">' +
      '<div class="hm-ev-top">' +
        '<span class="hm-ev-k">🗳️ ' + esc(T('vote.ongoing')) + ' <b class="hv-n">' + list.length + '</b></span>' +
        '<span class="hm-ev-d">' + esc(dd == null ? '' : ddayText(dd)) + '</span>' +
      '</div>' +
      '<div class="hv-groups">' + body + '</div>' +
    '</article>';
  }
  function renderHomeSched() {
    var host = $('#homeSched');
    if (!host) return;
    host.innerHTML = homeSchedHTML();
  }

  /* ---------- 홈 · 지금 뜨는 하이라이트 (최신 아카이브 2편 → 영상 탭/인앱 재생) ---------- */
  function renderHomeHL() {
    var host = $('#homeHl');
    if (!host) return;
    var list = archiveItems().filter(function (e) { return e.v && e.v.id; });
    list.sort(function (a, b) {
      if ((b.v.year || 0) !== (a.v.year || 0)) return (b.v.year || 0) - (a.v.year || 0);
      return 0;
    });
    var pick = list.slice(0, 2);
    if (!pick.length) { host.innerHTML = '<p class="hm-empty">' + esc(T('video.empty')) + '</p>'; return; }
    host.innerHTML = pick.map(function (e) {
      var v = e.v;
      var title = L(v.point) || L(v.match);
      /* 부제: 선수 이름이 이미 경기명에 있으면(예: '도란 · 도베사') 한 번만 씁니다. */
      var who = whoText(e);
      var where = L(v.match) || '';
      var sub = (!where || where.toLowerCase().indexOf(String(who).toLowerCase()) > -1) ? where : (who + ' · ' + where);
      var tags = videoChamps(e).slice(0, 3).map(function (k) {
        return '<i>#' + esc(tagText(k)) + '</i>';
      }).join('');
      return '<button class="hm-hrow" type="button" data-play="' + esc(v.id) + '" data-title="' + esc(title) + '"' +
        ' aria-label="' + esc(T('home.hlOpen') + ' · ' + title) + '">' +
        '<span class="hm-hthumb"><img loading="lazy" src="' + ytThumb(v.id) + '" alt="" width="208" height="124">' +
          '<i class="hm-hplay" aria-hidden="true">▶</i>' + (v.len ? '<i class="hm-hlen">' + esc(v.len) + '</i>' : '') + '</span>' +
        '<span class="hm-hb"><b>' + esc(title) + '</b>' +
          (sub ? '<span>' + esc(sub) + '</span>' : '') +
          (tags ? '<span class="hm-htags">' + tags + '</span>' : '') + '</span>' +
      '</button>';
    }).join('');
  }

  /* =========================================================================
     v3.17 · ⚙️ 홈 꾸미기 — 카드 9종 · 원클릭 프리셋 · 순서/표시 설정
     - 고정 카드: MY PICK(1열 맨 위) · 5인 라이브&공지(2열 맨 위)
     - 편집 카드 9종은 정한 순서대로 '지금 가장 짧은 열'에 담아 3열 높이를 맞춥니다.
     - 설정은 이 기기 브라우저(localStorage)에만 저장됩니다. (다른 팬에게 적용되지 않음)
     - v3.17.1: 기념일 카드 2안(전체·🎉 데뷔일·🎂 생일) · 🎁 쇼메이커 9주년 서포트 카드
     - v3.17.2: 알림 설정 시트 맨 아래 갤럭시 알림 도움말(10개국어) · 테스트 알림 소리·진동 옵션
     ========================================================================= */
  var HOME_KEY = 'dk.signal.homeCards';

  var HOME_CARDS = [
    { id: 'notice', em: '📢', tone: 'is-cast',  name: 'hc.notice', sub: 'hc.noticeSub', h: 330 },
    { id: 'cal',    em: '📅', tone: 'is-cal',   name: 'hc.cal',    sub: 'hc.calSub',    h: 440 },
    { id: 'score',  em: '🏆', tone: 'is-score', name: 'hc.score',  sub: 'hc.scoreSub',  h: 330 },
    /* v3.61.0 홈 슬림화(A안) — 아래 네 장은 '기본은 꺼짐'. 홈 편집에서 한 번에 켜고 끕니다. */
    { id: 'video',  em: '🎬', tone: 'is-video', name: 'hc.video',  sub: 'hc.videoSub',  h: 400, offDefault: true },
    { id: 'sched',  em: '🗓️', tone: 'is-sched', name: 'home.schedTitle', sub: 'home.schedSub', h: 280, offDefault: true },
    { id: 'hot',    em: '🔥', tone: 'is-hot',   name: 'home.hlTitle', sub: 'hc.hotSub',    h: 400, offDefault: true },
    { id: 'anni',   em: '🎂', tone: 'is-anni',  name: 'hc.anni',   sub: 'hc.anniSub',   h: 330, offDefault: true },
    /* v3.24.1: 🔔 알림 설정 카드는 홈에서 뺐습니다 — 상단 🔔 지난 알림 시트 아래 ⚙️ 알림 설정으로 모았습니다. */
    { id: 'solo',   em: '⚔️', tone: 'is-solo',  name: 'hc.solo',   sub: 'hc.soloSub',   h: 250, baseOff: true },
    /* v3.58.0 — 설문 1·4번: 홈에 있던 한 줄 배너 3종과 💬 오늘의 질문도 목록에서 켜고 끕니다.
     *  fixed: 홈에서 자리(위치)가 정해진 블록이라 순서는 바꾸지 않고 표시만 고릅니다. */
    { id: 'dday',   em: '🗳️', tone: 'is-vote',   name: 'hc.cdDday',   sub: 'hc.cdDdaySub',   fixed: true },
    { id: 'game',   em: '🎟️', tone: 'is-game',   name: 'hc.cdGame',   sub: 'hc.cdGameSub',   fixed: true },
    { id: 'survey', em: '📝', tone: 'is-survey', name: 'hc.cdSurvey', sub: 'hc.cdSurveySub', fixed: true },
    { id: 'q',      em: '💬', tone: 'is-q',      name: 'hc.cdQ',      sub: 'hc.cdQSub',      fixed: true }
  ];

  /* 원클릭 프리셋 — 선택형(5인 솔랭)은 프리셋에서 뺍니다. */
  var HOME_PRESETS = [
    /* v3.61.0 — 맨 앞이 '기본 5개'(처음 들어온 기기의 기본값과 같은 구성) */
    { id: 'slim',  em: '🎯', label: 'hc.presetSlim',  on: ['notice', 'cal', 'score'] },
    { id: 'all',   em: '✨', label: 'hc.presetAll',   on: ['notice', 'cal', 'score', 'video', 'sched', 'hot', 'anni', 'dday', 'game', 'survey', 'q'] },
    { id: 'light', em: '⚡', label: 'hc.presetLight', on: ['notice', 'cal', 'score', 'sched', 'q'] },
    { id: 'media', em: '🎥', label: 'hc.presetMedia', on: ['notice', 'video', 'hot'] }
  ];

  function homeCardMeta(id) {
    for (var i = 0; i < HOME_CARDS.length; i++) if (HOME_CARDS[i].id === id) return HOME_CARDS[i];
    return null;
  }
  /* v3.58.0 저장 모델 — '표시 목록(on)'이 아니라 '숨긴 id 목록(hidden)'입니다.
   *  나중에 새 박스가 추가돼도 저장값에 없으면 기본 ON 이라 기본값 유지 원칙이 지켜집니다. */
  function homeDefault() {
    return {
      order: HOME_CARDS.map(function (c) { return c.id; }),
      hidden: HOME_CARDS.filter(function (c) { return !!c.baseOff || !!c.offDefault; }).map(function (c) { return c.id; })
    };
  }
  /* 저장된 설정 → 없거나 깨졌으면 기본 구성으로 되돌립니다.
   *  v3.58.0 이전 값({ order, on })은 hidden 으로 옮겨 받습니다(기존 사용자 설정 유지). */
  var homeCfg = (function () {
    var base = homeDefault();
    var raw = null;
    try { raw = JSON.parse(store.get(HOME_KEY, 'null')); } catch (e) { raw = null; }
    if (!raw || (!Array.isArray(raw.order) && !Array.isArray(raw.hidden))) return base;
    var seen = {}, order = [], oldIds = [];
    (Array.isArray(raw.order) ? raw.order : []).forEach(function (id) {
      if (!id || seen[id] || !homeCardMeta(id)) return;
      seen[id] = true; order.push(id); oldIds.push(id);
    });
    HOME_CARDS.forEach(function (c) { if (!seen[c.id]) order.push(c.id); });
    var hidden = [];
    if (Array.isArray(raw.hidden)) {
      raw.hidden.forEach(function (id) { if (id && homeCardMeta(id) && hidden.indexOf(id) < 0) hidden.push(id); });
    } else if (raw.on && typeof raw.on === 'object') {
      /* v3.58.0 이전 값 — 그때 있던 박스(oldIds)만 봅니다.
       * 새로 추가된 한 줄 배너·오늘의 질문은 값이 없으므로 기본 ON 으로 둡니다. */
      oldIds.forEach(function (id) { if (!raw.on[id]) hidden.push(id); });
    } else {
      HOME_CARDS.forEach(function (c) { if (c.baseOff) hidden.push(c.id); });
    }
    return { order: order, hidden: hidden };
  })();
  function saveHomeCfg(cfg) {
    homeCfg = { order: cfg.order.slice(), hidden: cfg.hidden.slice() };
    store.set(HOME_KEY, JSON.stringify(homeCfg));
  }
  /* 이 박스를 홈에 보일지 — 저장값(hidden)에 없으면 보입니다(새 박스 기본 ON). */
  function homeOn(id, cfg) {
    var c = cfg || homeCfg;
    return (c.hidden || []).indexOf(id) < 0;
  }
  /* 홈 위 안내 줄에 셀 개수 — 기본이 꺼짐인 박스(5인 솔랭)는 '숨김 설정'으로 세지 않습니다.
   *  그래야 한 번도 안 건드린 기기에 '숨김 설정 1개'가 뜨는 오해가 없습니다. */
  function homeHiddenCount() {
    return (homeCfg.hidden || []).filter(function (id) {
      var c = homeCardMeta(id);
      return !(c && c.baseOff);
    }).length;
  }
  function homeActiveSet(cfg) {
    return cfg.order.filter(function (id) { return homeOn(id, cfg); }).sort().join(',');
  }
  function homePresetOf(cfg) {
    var cur = homeActiveSet(cfg);
    for (var i = 0; i < HOME_PRESETS.length; i++) {
      if (HOME_PRESETS[i].on.slice().sort().join(',') === cur) return HOME_PRESETS[i].id;
    }
    return null;
  }
  /* 미저장 변경이 있는지 — 닫기 전 확인에 씁니다. */
  function homeCfgDirty(cfg) {
    if (!cfg) return false;
    var a = cfg.order.join(','), b = homeCfg.order.join(',');
    var c = cfg.hidden.slice().sort().join(','), d = homeCfg.hidden.slice().sort().join(',');
    return a !== b || c !== d;
  }

  var homeNodes = {};      /* id → 카드 엘리먼트 (한 번 만들고 계속 씁니다) */
  var homeLaneH = {};      /* id → 실측 높이(px) — 3열 배치에 씁니다 */
  var homeCalShift = 0;    /* 미니 캘린더: 이번 달 기준 ±개월 */
  var homeMatchCache = {}; /* 경기 id → /api/match 상세 (세트 시간·POM) */
  var homeMatchTried = {};

  function homeLive() { return (LIVE && LIVE.showtube) || []; }
  function showtubeChannels() {
    return homeLive().filter(function (c) { return c && Array.isArray(c.videos) && c.videos.length; });
  }
  function showtubeOne() {
    var list = showtubeChannels();
    return list[0] || null;
  }
  function showtubeVideos(n) {
    var out = [];
    showtubeChannels().forEach(function (ch) {
      ch.videos.slice(0, n || 2).forEach(function (v) { out.push({ ch: ch, v: v }); });
    });
    return out;
  }

  /* ---------- 카드 노드 · 3열 배치 ---------- */
  function makeHomeCard(c) {
    var el = document.createElement('section');
    el.className = 'hm-block hc-card';
    el.setAttribute('data-card', c.id);
    el.setAttribute('aria-label', window.I18N.t(c.name));
    return el;
  }
  function isWideHome() {
    return !!(window.matchMedia && window.matchMedia('(min-width: 1024px)').matches);
  }
  function homeEstimate(id) {
    if (homeLaneH[id]) return homeLaneH[id];
    var c = homeCardMeta(id);
    return (c && c.h) || 300;
  }
  function homeCols() {
    var grid = $('#homeGrid');
    if (!grid) return null;
    return [grid.querySelector('[data-col="a"]'), grid.querySelector('[data-col="b"]'), grid.querySelector('[data-col="c"]')];
  }
  function packHomeLanes(cols, list) {
    var pick = $('#pickBanner');
    var dday = $('#ddayBn');
    var gbn = $('#gameBn');
    var chb = $('#cheerBn');
    var board = $('.hm-block-board');
    var install = $('#installCard');
    var ig = $('#igHomeCard');
    var gd = $('#guideBn');
    [pick, gd, dday, gbn, chb, install, board, ig].concat(list).forEach(function (el) { if (el) el.style.order = ''; });
    /* v3.65.2 — 인게임 중 카드: 홈 맨 꼭대기(1열 첫 칸 = 그리드 최상단) */
    if (ig && !ig.hidden) cols[0].appendChild(ig);
    if (pick) cols[0].appendChild(pick);
    /* v3.61.0 — 한 줄 통합 안내는 MY PICK 바로 아래 */
    if (gd) cols[0].appendChild(gd);
    /* 오늘 마감 투표 한 줄 배너 (v3.45.0) — MY PICK 바로 아래 */
    if (dday) cols[0].appendChild(dday);
    /* 🎟️ 롤파크 티켓팅 연습 배너 (v3.56.0) — MY PICK 바로 아래 */
    if (gbn) cols[0].appendChild(gbn);
    /* MY PICK 바로 아래 컴팩트 응원 배너 (v3.33.0) */
    if (chb) cols[0].appendChild(chb);
    if (install) cols[0].appendChild(install);
    if (board) cols[1].appendChild(board);
    var h = [360 + (dday && !dday.hidden ? 78 : 0) + (gbn && !gbn.hidden ? 64 : 0) + (install && !install.hidden ? 96 : 0) + (ig && !ig.hidden ? 620 : 0), 430, 0];
    list.forEach(function (el) {
      var id = el.getAttribute('data-card');
      var li = 0;
      for (var i = 1; i < 3; i++) if (h[i] < h[li] - 1) li = i;
      cols[li].appendChild(el);
      h[li] += homeEstimate(id);
    });
  }
  function measureHomeLanes(list) {
    var changed = false;
    $$('#homeGrid [data-card]').forEach(function (el) {
      var id = el.getAttribute('data-card');
      var h = Math.round(el.getBoundingClientRect().height);
      if (h > 0 && Math.abs((homeLaneH[id] || 0) - h) > 28) { homeLaneH[id] = h; changed = true; }
    });
    if (changed && list && list.length) {
      var cols = homeCols();
      if (cols) packHomeLanes(cols, list);
    }
    return changed;
  }
  function layoutHome() {
    var cols = homeCols();
    if (!cols || !cols[0] || !cols[1] || !cols[2]) return;
    var list = [];
    homeCfg.order.forEach(function (id) {
      if (!homeOn(id)) return;
      var c = homeCardMeta(id);
      if (!c) return;
      /* v3.59.2 — fixed: true 4종(오늘 마감 투표·티켓팅·설문·오늘의 질문)은 홈에서 자리가 정해진
       *  한 줄 배너/블록이라 3열 카드로 만들지 않습니다. (v3.58.0 에서 이들을 목록에 넣은 뒤로
       *  홈 맨 아래에 빈 .hc-card 4개가 그려지던 버그) 표시/숨김은 applyHomeBlocks 가 맡습니다. */
      if (c.fixed) return;
      if (!homeNodes[id]) homeNodes[id] = makeHomeCard(c);
      list.push(homeNodes[id]);
    });
    /* 꺼 둔 카드는 화면에서 뺍니다 (다시 켜면 그 자리에 다시 붙습니다). */
    Object.keys(homeNodes).forEach(function (id) {
      var el = homeNodes[id];
      if (list.indexOf(el) < 0 && el.parentNode) el.parentNode.removeChild(el);
    });

    if (!isWideHome()) {
      /* 모바일 1열 (v3.65.2): (인게임 중이면 홈 맨 꼭대기 인게임 카드) → MY PICK → 한 줄 통합 안내 → 오늘 마감 투표 → 티켓팅 → 응원(메시지북) 배너 → 5인 라이브&공지 → 설치 배너 → 카드 순서 */
      var pick = $('#pickBanner'), dday = $('#ddayBn'), gbn = $('#gameBn'), chb = $('#cheerBn'), board = $('.hm-block-board'), install = $('#installCard'), igHome = $('#igHomeCard'), gdHome = $('#guideBn');
      /* v3.65.2 — 인게임 중 카드만 홈 최상단(응원·메시지북 배너·MY PICK 보다 위) · 평소엔 hidden 이라 자리를 차지하지 않습니다 */
      if (igHome) { igHome.style.order = '0'; cols[0].appendChild(igHome); }
      if (pick) { pick.style.order = '1'; cols[0].appendChild(pick); }
      /* v3.61.0 한 줄 통합 안내 — MY PICK 다음 */
      if (gdHome) { gdHome.style.order = '2'; cols[0].appendChild(gdHome); }
      if (dday) { dday.style.order = '2'; cols[0].appendChild(dday); }
      /* v3.56.0 — 🎟️ 티켓팅 레이스 배너는 MY PICK 바로 아래(오늘 마감 투표 다음) */
      if (gbn) { gbn.style.order = '3'; cols[0].appendChild(gbn); }
      if (chb) { chb.style.order = '4'; cols[0].appendChild(chb); }
      if (board) { board.style.order = '6'; cols[1].appendChild(board); }
      if (install) { install.style.order = '7'; cols[0].appendChild(install); }
      list.forEach(function (el, i) { el.style.order = String(i + 8); cols[2].appendChild(el); });
      return;
    }
    packHomeLanes(cols, list);
  }

  /* ---------- 카드 헤더 ---------- */
  function hcHead(id, sub, right) {
    var c = homeCardMeta(id);
    if (!c) return '';
    return '<div class="hm-sec">' +
      '<span class="hs-left">' +
        '<b class="hc-title"><i class="hc-em ' + c.tone + '" aria-hidden="true">' + c.em + '</i>' + esc(T(c.name)) + '</b>' +
        (sub ? '<span class="hs-sub">' + esc(sub) + '</span>' : '') +
      '</span>' + (right || '') +
    '</div>';
  }

  /* ---------- ① 오늘의 방송 공지 · 최근 소식 ---------- */
  function noticeTitleOf(n) {
    if (!n) return '';
    /* v3.55.0 — 서버(/api/notices?lang=)가 제목을 화면 언어로 옮겨 주면 그 값을 씁니다.
     *  · trLang 이 지금 화면 언어와 같을 때만 — 언어를 바꿔도 엇갈린 언어가 남지 않게.
     *  · 그다음은 data.js 스냅샷의 번역 제목, 마지막이 SOOP 원문(titleName). */
    var tr = (n.titleTr && (!n.trLang || n.trLang === lang())) ? n.titleTr : '';
    return tr || L(n.title) || n.titleName || T('hc.noticeTitle');
  }
  function noticeWhen(n) {
    var d = n && n.posted ? dateOf(n.posted) : null;
    return d ? window.I18N.shortDate(d) : '';
  }
  function renderHomeNotice() {
    var card = homeNodes.notice;
    if (!card) return;
    var today = ymd(new Date());
    var list = calNotices().slice().sort(function (a, b) {
      return String(b.posted || '').localeCompare(String(a.posted || ''));
    });
    var todays = list.filter(function (n) {
      return castSchedules(n) ? !!castDaySchedule(n, today) : n.date === today;
    });
    var feat = todays[0] || list[0] || null;
    var featToday = !!feat && (castSchedules(feat) ? !!castDaySchedule(feat, today) : feat.date === today);
    var rest = list.filter(function (n) { return n !== feat; }).slice(0, 2);
    var html = hcHead('notice',
      T('hc.noticeSubN', { today: todays.length, past: Math.max(0, list.length - todays.length) }),
      '<span class="hc-tag">' + esc(window.I18N.dayLabel(new Date())) + '</span>');

    if (feat) {
      var p = calPlayer(feat.player);
      var name = p ? pName(p) : (feat.player || '');
      var st = p ? soopOf(p) : null;
      var t = castDayTimeText(feat, today);
      var meta = t ? t + ' ' + T('hc.cast') : '';
      html += '<a class="mn-feat" href="' + esc(feat.url || '#') + '" target="_blank" rel="noopener">' +
        '<div class="mn-feat-top">' +
          '<span class="mn-av" aria-hidden="true">' + esc(String(name).slice(0, 1)) + '</span>' +
          '<span class="mn-who"><b>' + esc(name) + ' <i>SOOP</i></b><span>' + esc(meta) + '</span></span>' +
          (featToday ? '<span class="mn-today">' + esc(T('cal.today')) + '</span>' : '') +
        '</div>' +
        '<span class="mn-title">' + esc(noticeTitleOf(feat)) + '</span>' +
        '<div class="mn-feat-foot"><em>' + esc(T('hc.noticePosted', { d: noticeWhen(feat) })) + '</em>' +
          '<span class="mn-feat-go">' + esc(T('hc.noticeOpen')) + ' ↗</span></div>' +
      '</a>';
      if (rest.length) {
        html += '<ul class="mn-list">' + rest.map(function (n) {
          var pp = calPlayer(n.player);
          var src = pp && soopOf(pp) && /chzzk/i.test(soopOf(pp).platform) ? 'is-chzzk' : 'is-soop';
          return '<li><span class="mn-src ' + src + '" aria-hidden="true"></span>' +
            '<span class="mn-p">' + esc(pp ? pName(pp) : (n.player || '')) + '</span>' +
            '<span class="mn-t">' + esc(noticeTitleOf(n)) + '</span>' +
            '<span class="mn-d">' + esc(noticeWhen(n)) + '</span></li>';
        }).join('') + '</ul>';
      }
      html += '<p class="mn-note">ⓘ <span>' + esc(T('hc.noticeNote')) + '</span></p>';
    } else {
      /* 공지가 아직 없을 때: DK 공식 유튜브 최신 소식으로 채웁니다. */
      var vids = (LIVE.dkYt && Array.isArray(LIVE.dkYt.videos) ? LIVE.dkYt.videos : []).slice(0, 2);
      if (!vids.length) { html += '<p class="hc-empty">' + esc(T('hc.noticeEmpty')) + '</p>'; }
      else {
        html += '<div class="fl-glab"><b>' + esc(T('hc.recentNews')) + '</b><span>DK 공식 유튜브</span></div>' +
          '<div class="fl-vids">' + vids.map(function (v) { return homeVidRow(v, { ch: 'DK', isTube: false }); }).join('') + '</div>';
      }
    }
    card.innerHTML = html;
  }

  /* 홈 카드에서 쓰는 일정 종류 이름 */
  function homeCatLabel(ev) {
    if (!ev) return '';
    if (ev.cat === 'vote') return T('hc.vote');
    if (ev.cat === 'match') return T('hc.match');
    if (ev.cat === 'anniv') return T('hc.anniv');
    if (ev.cat === 'support') return T('sup.tag');
    return T('hc.cast');
  }

  /* ---------- ② 이번 달 미니 캘린더 ---------- */
  function homeCalShiftBy(delta) {
    homeCalShift += delta;
    renderHomeCal();
  }
  function renderHomeCal() {
    var card = homeNodes.cal;
    if (!card) return;
    var now = new Date();
    var base = new Date(now.getFullYear(), now.getMonth() + homeCalShift, 1);
    var y = base.getFullYear(), m = base.getMonth();
    var todayKey = ymd(new Date());
    var events = calEvents(y).filter(function (ev) { return calInMonth(ev, y, m); });

    var byDay = {};
    events.forEach(function (ev) {
      var start = ev.startDate, end = ev.endDate;
      var first = new Date(y, m, 1);
      var d = start > first ? new Date(start.getTime()) : first;
      for (; d <= end && d.getMonth() === m; d.setDate(d.getDate() + 1)) {
        var k = ymd(d);
        if (!byDay[k]) byDay[k] = [];
        if (byDay[k].indexOf(ev.cat) < 0) byDay[k].push(ev.cat);
      }
    });

    var right = '<span class="mn-month">' +
      '<button type="button" data-hc-cal="-1" aria-label="' + esc(T('hc.prevMonth')) + '">' + '‹' + '</button>' +
      '<b>' + esc(window.I18N.monthLabel(base)) + '</b>' +
      '<button type="button" data-hc-cal="1" aria-label="' + esc(T('hc.nextMonth')) + '">' + '›' + '</button>' +
    '</span>';

    var dow = window.I18N.wdShort();
    var firstDow = new Date(y, m, 1).getDay();
    var days = new Date(y, m + 1, 0).getDate();
    var cells = '';
    for (var i = 0; i < firstDow; i++) cells += '<span class="mn-day is-out"></span>';
    for (var d = 1; d <= days; d++) {
      var key = y + '-' + pad2(m + 1) + '-' + pad2(d);
      var wd = (firstDow + d - 1) % 7;
      var cats = byDay[key] || [];
      var cls = 'mn-day' + (wd === 0 ? ' sun' : (wd === 6 ? ' sat' : '')) + (key === todayKey ? ' is-today' : '') + (cats.length ? ' has-ev' : '');
      cells += '<span class="' + cls + '">' + d +
        (cats.length ? '<span class="dots">' + cats.map(function (c) { return '<i class="mn-d-' + esc(c) + '"></i>'; }).join('') + '</span>' : '') +
      '</span>';
    }
    var trail = (7 - ((firstDow + days) % 7)) % 7;
    for (var t2 = 0; t2 < trail; t2++) cells += '<span class="mn-day is-out"></span>';

    /* 오늘 일정 → 없으면 이번 달에서 가장 가까운 일정 */
    var pickEv = null;
    for (var e1 = 0; e1 < events.length; e1++) if (events[e1].startDate <= new Date() && events[e1].endDate >= new Date()) pickEv = pickEv || events[e1];
    if (!pickEv) {
      for (var e2 = 0; e2 < events.length; e2++) {
        if (events[e2].startDate >= new Date()) { pickEv = events[e2]; break; }
      }
    }
    var pickLine = pickEv
      ? '<button class="mn-pick" type="button" data-tab="official" aria-label="' + esc(pickEv.title) + '">' +
          '<span class="mn-pk-today">' + esc(homeCatLabel(pickEv)) + '</span>' +
          '<span class="mn-pk-t">' + esc(pickEv.title) + '</span><span class="mn-pk-go" aria-hidden="true">›</span></button>'
      : '';

    /* 다가오는 일정 2건 (투표 마감 · 기념일 · 경기) — 해를 넘기는 목록(올해+내년)에서 같은 일정은 한 번만 */
    var soonSeen = {};
    var soon = calEvents(y).concat(calEvents(y + 1)).filter(function (ev) {
      var dd = Math.round((startOfDay(ev.endDate) - startOfDay(new Date())) / 86400000);
      if (dd < 0) return false;
      var key = ev.cat + '|' + ev.title + '|' + ev.start + '|' + ev.end;
      if (soonSeen[key]) return false;
      soonSeen[key] = true;
      return true;
    }).sort(function (a, b) { return a.endDate - b.endDate; });
    var soonHtml = soon.slice(0, 2).map(function (ev) {
      var dd = Math.round((startOfDay(ev.endDate) - startOfDay(new Date())) / 86400000);
      var kind = homeCatLabel(ev);
      var when = window.I18N.shortDate(ev.endDate) + (ev.cat === 'vote' ? ' ' + T('hc.due') : '');
      return '<li><span class="fl-nk">' + esc(kind) + '</span>' +
        '<span class="fl-nt">' + esc(ev.title) + '</span>' +
        '<span class="fl-nd">' + esc(dd === 0 ? T('event.today') : ddayText(dd)) + ' · ' + esc(when) + '</span></li>';
    }).join('');

    card.innerHTML = hcHead('cal', T('hc.calSubN', { n: events.length }), right) +
      '<div class="mn-dow">' + dow.map(function (w) { return '<span>' + esc(w) + '</span>'; }).join('') + '</div>' +
      '<div class="mn-grid">' + cells + '</div>' +
      '<div class="mn-legend">' +
        '<span><i class="mn-d-match"></i>' + esc(T('hc.match')) + '</span>' +
        '<span><i class="mn-d-anniv"></i>' + esc(T('hc.anniv')) + '</span>' +
        '<span><i class="mn-d-vote"></i>' + esc(T('hc.vote')) + '</span>' +
        '<span><i class="mn-d-cast"></i>' + esc(T('hc.cast')) + '</span>' +
      '</div>' +
      pickLine +
      (soonHtml ? '<ul class="fl-news">' + soonHtml + '</ul>' : '') +
      '<button class="hc-more" type="button" data-tab="official"><span>' + esc(T('home.schedMore')) + '</span><span aria-hidden="true">›</span></button>';
  }

  /* ---------- ③ 공식 경기 스코어보드 ---------- */
  function mmss(sec) {
    var n = Number(sec);
    if (!Number.isFinite(n) || n <= 0) return '';
    var m = Math.floor(n / 60), s = Math.round(n % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function ensureHomeMatch(id) {
    if (!id || homeMatchTried[id] || !canUseApi() || LIVE.offline) return;
    homeMatchTried[id] = true;
    apiGet('./api/match?id=' + encodeURIComponent(id) + '&lang=' + lang()).then(function (d) {
      if (d && d.ok) { homeMatchCache[id] = d; renderHomeScore(); }
    });
  }
  function renderHomeScore() {
    var card = homeNodes.score;
    if (!card) return;
    var off = LIVE.official;
    var recent = (off && off.ok && Array.isArray(off.recent)) ? off.recent.filter(function (g) { return g.state === 'completed'; }) : [];
    var g = recent[0] || null;
    var head = hcHead('score', T('hc.scoreSub'),
      g ? '<span class="hc-tag is-dim">' + esc(blockText(g.block) || leagueName(g.league) || '') + '</span>' : '');
    if (!g) {
      card.innerHTML = head + '<p class="hc-empty">' + esc(T('hc.scoreEmpty')) + '</p>';
      return;
    }
    var opp = g.opponent || {};
    var oppCode = opp.code || opp.name || 'TBD';
    var d = homeMatchCache[g.id] || null;
    if (!d) ensureHomeMatch(g.id);
    var sets = (d && Array.isArray(d.sets)) ? d.sets : [];
    var lastSet = sets.length ? sets[sets.length - 1] : null;
    var pom = d ? scPomOf(d, lastSet) : null;
    var score = String(g.score || '').replace(/\s*:\s*/, ' : ');
    var parts = score.split(':');
    var dkWins = (parts[0] || '').trim();
    var opWins = (parts[1] || '').trim();
    var dkLogo = (g.dk && g.dk.image) ? '<img class="mn-l-dk" src="' + esc(mtHttps(g.dk.image)) + '" alt="Dplus KIA" loading="lazy">' : '<span class="mn-tl">DK</span>';
    var opLogo = opp.image ? '<img class="mn-l-opp" src="' + esc(mtHttps(opp.image)) + '" alt="' + esc(oppCode) + '" loading="lazy">' : '<span class="mn-tl">' + esc(oppCode) + '</span>';
    var meta = [eventDate(g), g.time, blockText(g.block), g.bo ? 'BO' + g.bo : ''].filter(Boolean).join(' · ');
    var res = g.win === true ? '<b class="is-w">' + esc(T('result.win')) + '</b>' : (g.win === false ? '<b class="is-l">' + esc(T('result.lose')) + '</b>' : '');

    var setsHtml = sets.length
      ? '<div class="mn-sets">' + sets.map(function (s) {
          return '<span class="mn-set' + (s.win ? ' is-win' : '') + '"><em>SET ' + esc(s.number) + '</em>' + esc(mmss(s.duration) || '-') + '</span>';
        }).join('') + '</div>'
      : '';
    var pomHtml = pom
      ? '<div class="mn-pom"><span class="mn-pom-k">' + esc(T('hc.pom')) + '</span><b>' + esc(pom.team + ' ' + pom.name) + '</b>' +
          (pom.champion ? '<span>· ' + esc(champText(pom.champion)) + '</span>' : '') + '</div>'
      : '';
    var next = (off && off.next) ? off.next : null;
    var nextHtml = next
      ? '<div class="mn-next"><span class="mn-nx-k">' + esc(T('hc.nextLabel')) + '</span>' +
          '<span>DK vs ' + esc((next.opponent && (next.opponent.code || next.opponent.name)) || 'TBD') + ' · ' + esc(eventDate(next)) + (next.time ? ' ' + esc(next.time) : '') + '</span></div>'
      : '<div class="mn-next"><span class="mn-nx-k">' + esc(T('hc.nextLabel')) + '</span><span>' + esc(T('hc.nextTbd')) + '</span></div>';

    card.innerHTML = head +
      '<div class="mn-sc">' +
        '<div class="mn-sc-meta"><span>' + esc(meta) + '</span>' + res + '</div>' +
        '<div class="mn-sc-row">' +
          '<div class="mn-team">' + dkLogo + '<span class="mn-tn"><b>DK</b><span>Dplus KIA</span></span></div>' +
          '<div class="mn-score"><b class="' + (g.win === false ? 'is-lose' : '') + '">' + esc(dkWins || '-') + '</b><i>:</i><b>' + esc(opWins || '-') + '</b></div>' +
          '<div class="mn-team is-r">' + opLogo + '<span class="mn-tn"><b>' + esc(oppCode) + '</b><span>' + esc(opp.name || '') + '</span></span></div>' +
        '</div>' +
        setsHtml + pomHtml +
      '</div>' +
      nextHtml +
      '<button class="hc-more" type="button" data-tab="solo"><span>' + esc(T('hc.scoreMore')) + '</span><span aria-hidden="true">›</span></button>';
  }

  /* ---------- ④ 내 재생목록 · DK & 쇼튜브 영상 ---------- */
  function homeVidRow(v, opt) {
    var o = opt || {};
    var chLabel = o.ch || 'DK';
    var meta = [window.I18N.shortDate(new Date(v.published))]
      .concat(v.views ? [compactViews(v.views) + (lang() === 'ko' || lang() === 'ja' ? '' : '')] : [])
      .filter(Boolean).join(' · ');
    return '<button class="mn-vid" type="button" data-play="' + esc(v.id) + '" data-title="' + esc(v.title) + '"' +
        ' aria-label="' + esc(v.title) + '">' +
      '<span class="mn-vthumb"><img loading="lazy" src="' + ytThumb(v.id) + '" alt="" width="160" height="90">' +
        '<span class="mn-vplay"><i></i></span></span>' +
      '<span class="mn-vbody"><b>' + esc(v.title) + '</b>' +
        '<span class="mn-vmeta"><span class="mn-vch' + (o.isTube ? ' is-tube' : '') + '">' + esc(chLabel) + '</span>' +
          '<span>' + esc(meta) + '</span>' + (o.isNew ? '<span class="mn-new">NEW</span>' : '') + '</span></span>' +
    '</button>';
  }
  function isNewUpload(iso, days) {
    var t = Date.parse(iso || '');
    if (!t) return false;
    return (Date.now() - t) < (days || 3) * 86400000;
  }
  function renderHomeVideo() {
    var card = homeNodes.video;
    if (!card) return;
    var seen = {}, total = 0;
    mine.folders.forEach(function (f) {
      f.ids.forEach(function (id) { if (!seen[id]) { seen[id] = 1; total++; } });
    });
    var folders = mine.folders.slice(0, 3).map(function (f) {
      return '<span class="mn-folder' + (mine.active === f.id ? ' is-on' : '') + '">' + esc(folderName(f)) + ' <i>' + f.ids.length + '</i></span>';
    }).join('');
    folders += '<button class="mn-folder is-add" type="button" data-tab="video">' + esc(T('mine.newFolder')) + '</button>';

    var dkVids = (LIVE.dkYt && Array.isArray(LIVE.dkYt.videos) ? LIVE.dkYt.videos : []).slice(0, 2);
    var tube = showtubeOne();
    var tubeVids = tube ? tube.videos.slice(0, 2) : [];
    var html = hcHead('video', T('hc.videoSubN', { n: total }), '<button class="hc-tag is-btn" type="button" data-tab="video">' + esc(T('hc.videoOpen')) + ' ↗</button>') +
      '<div class="mn-folders">' + folders + '</div>';

    html += '<div class="fl-glab"><b>' + esc(T('hc.dkChannel')) + '</b><span class="fl-gtag">@DplusKia_LOL</span></div>' +
      (dkVids.length
        ? '<div class="fl-vids">' + dkVids.map(function (v) { return homeVidRow(v, { ch: 'DK', isNew: isNewUpload(v.published, 3) }); }).join('') + '</div>'
        : '<p class="hc-empty">' + esc(T('hc.videoEmpty')) + '</p>');

    if (tube) {
      html += '<div class="fl-rule"></div>' +
        '<div class="fl-glab"><b>' + esc(tube.label || '쇼튜브') + ' · ' + esc(tube.nameKo || '') + '</b>' +
          '<span class="fl-gtag is-tube">SHOWTUBE</span>' +
          '<a class="fl-go" href="' + esc(tube.url) + '" target="_blank" rel="noopener">' + esc(T('showtube.open')) + ' ↗</a></div>' +
        '<div class="fl-vids">' + tubeVids.map(function (v) {
          return homeVidRow(v, { ch: tube.label || '쇼튜브', isTube: true, isNew: isNewUpload(v.published, 3) });
        }).join('') + '</div>';
    }
    html += '<button class="hc-more" type="button" data-tab="video"><span>' + esc(T('hc.videoMore')) + '</span><span aria-hidden="true">›</span></button>';
    card.innerHTML = html;
  }

  /* ---------- ⑤ 다가오는 일정 & 투표 (기존 홈 카드 내용) ---------- */
  /* 마감이 가장 급한 투표 — 카드 머리글에 '어떤 투표 마감인지'를 같이 적습니다. */
  function nearestOpenVote() {
    var best = null;
    openVotes().forEach(function (v) {
      var t = Date.parse(v.deadline);
      if (isNaN(t)) return;
      if (!best || t < best.t) best = { v: v, t: t };
    });
    return best ? best.v : null;
  }
  function homeSchedSub() {
    var v = nearestOpenVote();
    if (!v) return T('home.schedSub');
    return T('home.schedSubVote', { name: L(v.short) || L(v.event), md: voteMd(v) });
  }
  function renderHomeSchedCard() {
    var card = homeNodes.sched;
    if (!card) return;
    card.innerHTML = hcHead('sched', homeSchedSub()) +
      '<div class="hm-sched" id="homeSched"></div>' +
      '<button class="hc-more" type="button" data-tab="official"><span>' + esc(T('home.schedMore')) + '</span><span aria-hidden="true">›</span></button>';
    renderHomeSched();
  }

  /* ---------- ⑥ 지금 뜨는 하이라이트 ---------- */
  function renderHomeHLCard() {
    var card = homeNodes.hot;
    if (!card) return;
    card.innerHTML = hcHead('hot', T('hc.hotSub'),
      '<button class="hc-tag is-btn" type="button" data-tab="video">' + esc(T('home.hlMore')) + ' ↗</button>') +
      '<div class="hm-hl-list" id="homeHl"></div>';
    renderHomeHL();
  }

  /* ---------- ⑦ 5인 다가오는 기념일 (2안 — 전체 · 🎉 데뷔일 · 🎂 생일) ----------
   *  · 전체: 선수 5명을 로스터 순으로 한 줄씩, 🎉 데뷔 N주년과 🎂 생일을 나란히 두고 가장 가까운 하나만 강조.
   *  · 데뷔일 / 생일: 가까운 순으로 5명. 데뷔일은 그 선수의 데뷔 대회(data.js debutNote)까지 함께.
   *  · 칩 선택은 이 기기(localStorage)에만 저장됩니다. */
  var ANVIEW_KEY = 'dk.signal.anniView';
  function anniViewName(v) { return (v === 'debut' || v === 'birthday') ? v : 'all'; }
  var anniView = anniViewName(store.get(ANVIEW_KEY, 'all'));

  /* 선수 한 명의 '다음 데뷔 기념일 · 다음 생일' — 오늘 기준으로 남은 날과 주년·만 나이를 함께 셉니다. */
  function anniOf(p) {
    var b = nextBirthday(p.birthday);
    var db = nextAnniversary(p.debut);
    return {
      p: p,
      birthday: b ? { md: b.md, days: b.days,
                      age: b.date.getFullYear() - Number(String(p.birthday).slice(0, 4)) } : null,
      debut: db ? { md: db.md, days: db.days, years: db.years } : null
    };
  }
  /* 10건(데뷔 5 + 생일 5) 중 가장 가까운 하나 — 같은 날이면 데뷔일을 먼저. */
  function anniNearest(list) {
    var best = null;
    list.forEach(function (a) {
      if (!a) return;
      if (a.debut && (!best || a.debut.days < best.days)) best = { a: a, kind: 'debut', days: a.debut.days };
      if (a.birthday && (!best || a.birthday.days < best.days)) best = { a: a, kind: 'birthday', days: a.birthday.days };
    });
    return best;
  }
  function homeAnniList() {
    return PLAYERS.map(anniOf).filter(function (a) { return a && (a.debut || a.birthday); });
  }
  function anniChipsHTML() {
    var items = [['all', 'an.all', ''], ['debut', 'an.debut', '🎉'], ['birthday', 'an.birth', '🎂']];
    return '<div class="view-switch an-sw" role="tablist" aria-label="' + esc(T('an.aria')) + '">' +
      items.map(function (it) {
        var on = it[0] === anniView;
        return '<button class="vs-btn' + (on ? ' is-on' : '') + '" type="button" role="tab" aria-selected="' + on + '"' +
            ' data-an-view="' + it[0] + '">' +
          (it[2] ? '<span class="vs-ico" aria-hidden="true">' + it[2] + '</span>' : '') +
          '<span>' + esc(T(it[1])) + '</span></button>';
      }).join('') + '</div>';
  }
  /* 전체 보기의 한 칸: 아이콘 · (데뷔 N주년 / 생일 + 날짜) · D-DAY */
  function anniPillHTML(kind, o, isNext) {
    var cls = 'an-p' + (isNext ? ' is-next' : '');
    var title = kind === 'debut' ? T('an.debutN', { n: o.years }) : T('hc.birthday');
    var sub = kind === 'debut' ? o.md : o.md + ' · ' + T('an.age', { n: o.age });
    return '<span class="' + cls + '">' +
      '<i class="an-ic" aria-hidden="true">' + (kind === 'debut' ? '🎉' : '🎂') + '</i>' +
      '<span class="an-tx"><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></span>' +
      '<em>' + esc(ddayText(o.days)) + '</em></span>';
  }
  function anniAllHTML(list, nk) {
    return '<div class="an-list">' + list.map(function (a) {
      if (!a) return '';
      return '<div class="an-row" title="' + esc(pName(a.p) + ' · ' + pPos(a.p)) + '">' +
        '<span class="an-who"><b>' + esc(pName(a.p)) + '</b></span>' +
        '<span class="an-pills">' +
          (a.debut ? anniPillHTML('debut', a.debut, !!(nk && nk.a === a && nk.kind === 'debut')) : '') +
          (a.birthday ? anniPillHTML('birthday', a.birthday, !!(nk && nk.a === a && nk.kind === 'birthday')) : '') +
        '</span>' +
      '</div>';
    }).join('') + '</div>';
  }
  /* 데뷔일 / 생일 보기: 가까운 순 5명 (기존 hc-row 모양 그대로) */
  function anniListHTML(kind, list) {
    var rows = list.filter(function (a) { return a && a[kind]; })
      .sort(function (x, y) { return x[kind].days - y[kind].days; });
    return rows.map(function (a) {
      var o = a[kind];
      var meta = kind === 'debut'
        ? T('an.debutMeta', { n: o.years, md: o.md, event: L(a.p.debutNote) })
        : T('an.birthMeta', { md: o.md, age: o.age });
      var dcls = o.days <= 0 ? ' is-today' : (o.days <= 30 ? ' is-soon' : '');
      return '<div class="hc-row">' +
        '<span class="hc-r-ic" aria-hidden="true">' + (kind === 'debut' ? '🎉' : '🎂') + '</span>' +
        '<span class="hc-r-tx"><b>' + esc(pName(a.p)) + '<i class="an-pos">' + esc(pPos(a.p)) + '</i></b>' +
          '<span class="an-meta">' + esc(meta) + '</span></span>' +
        '<span class="hc-r-d' + dcls + '">' + esc(ddayText(o.days)) + '</span>' +
      '</div>';
    }).join('');
  }
  function renderHomeAnni() {
    var card = homeNodes.anni;
    if (!card) return;
    var list = homeAnniList();
    var nk = anniNearest(list);
    var sub = T('an.subAll'), right = '';
    if (anniView === 'debut') {
      sub = T('an.subDebut');
      var nDebut = list.filter(function (a) { return a.debut; }).length;
      right = '<span class="hc-tag">' + esc(T(pk('an.count', nDebut), { n: nDebut })) + '</span>';
    } else if (anniView === 'birthday') {
      sub = T('an.subBirth');
      var nBday = list.filter(function (a) { return a.birthday; }).length;
      right = '<span class="hc-tag">' + esc(T(pk('an.count', nBday), { n: nBday })) + '</span>';
    } else if (nk) {
      right = '<span class="hc-tag is-next">' + esc(T('an.next', { name: pName(nk.a.p), dday: ddayText(nk.days) })) + '</span>';
    }
    var html = hcHead('anni', sub, right);
    if (!list.length) {
      card.innerHTML = html + '<p class="hc-empty">' + esc(T('hc.anniEmpty')) + '</p>';
      return;
    }
    html += anniChipsHTML();
    html += anniView === 'all' ? anniAllHTML(list, nk) : anniListHTML(anniView, list);
    card.innerHTML = html;
  }
  /* 칩을 누르면 그 보기로 다시 그리고, PC 3열은 높이가 달라진 만큼 다시 나눕니다. */
  function setAnniView(v) {
    anniView = anniViewName(v);
    store.set(ANVIEW_KEY, anniView);
    renderHomeAnni();
    if (!isWideHome()) return;
    var order = homeCfg.order.filter(function (id) { return homeOn(id) && !!homeNodes[id]; })
      .map(function (id) { return homeNodes[id]; });
    window.requestAnimationFrame(function () { measureHomeLanes(order); });
  }

  /* ---------- ⑧ 알림 설정 카드 — v3.24.1 부터 홈에 두지 않습니다 ---
   * 상단 🔔 지난 알림 시트 맨 아래 ⚙️ 알림 설정 버튼이 같은 역할을 합니다.
   * 토글 렌더링은 알림 설정 시트(#alertSheet)의 renderNotify() 가 담당합니다. */

  /* ---------- ⑨ 5인 최근 솔랭 현황 (기본 OFF) ---------- */
  function renderHomeSoloMini() {
    var card = homeNodes.solo;
    if (!card) return;
    var html = hcHead('solo', T('hc.soloSub'));
    html += PLAYERS.map(function (p) {
      var m = p.matches && p.matches[0];
      var t = tally(recent(p, 5));
      var last = m
        ? '<span class="hc-r-wl ' + (m.win ? 'is-w' : 'is-l') + '">' + esc(m.win ? T('result.win') : T('result.lose')) + '</span>' +
          '<span class="hc-r-d">' + esc(champText(m.champ)) + ' · ' + esc(m.kda) + '</span>'
        : '<span class="hc-r-d">' + esc(T('hc.soloNone')) + '</span>';
      return '<div class="hc-row">' +
        '<span class="hc-r-av" aria-hidden="true">' + esc(String(pName(p)).slice(0, 1)) + '</span>' +
        '<span class="hc-r-tx"><b>' + esc(pName(p)) + '</b><span>' + esc(tierShort(p) + ' · ' + lpText(p)) + ' · ' + esc(wl(t.w, t.l)) + '</span></span>' +
        (m ? '<span class="hc-r-wl ' + (m.win ? 'is-w' : 'is-l') + '">' + esc(m.win ? T('result.win') : T('result.lose')) + '</span>' +
             '<span class="hc-r-d">' + esc(champText(m.champ)) + '</span>' : '') +
      '</div>';
    }).join('');
    card.innerHTML = html;
  }

  /* ---------- 홈 카드 전체 렌더 ---------- */
  function applyHomeBlocks() {
    /* v3.61.0 홈 슬림화(A안) — 설문·투표·티켓팅은 MY PICK 아래 '한 줄 통합 안내'(#guideBn)의
     *  칩으로 모였습니다. 예전 세 배너는 홈에서 그리지 않고(중복 방지) 숨깁니다.
     *  홈 편집의 세 스위치는 그대로 살아 있어 guideBn 에서 어느 칩을 보일지 정합니다. */
    var gbn = $('#gameBn');
    if (gbn) gbn.hidden = true;
    var chb = $('#cheerBn');
    if (chb) chb.classList.toggle('is-hide-q', !homeOn('q'));
    renderGuideBanner();
    /* 언어를 바꿔도 'N개 더 켜기' 줄이 새 언어로 다시 그려지게 여기서 함께 갱신합니다. */
    renderHomeHiddenLine();
  }
  function renderHomeCards() {
    layoutHome();
    applyHomeBlocks();
    /* v3.58.0 — 홈 편집에서 한 줄 배너(투표·설문)를 다시 켜면 그 자리에서 다시 그립니다. */
    renderDdayBanner();
    renderSurveyBanner();
    renderHomeNotice();
    renderHomeCal();
    renderHomeScore();
    renderHomeVideo();
    renderHomeSchedCard();
    renderHomeHLCard();
    renderHomeAnni();
    renderHomeSoloMini();
    renderPick();
    renderBoard();
    renderIgHome();
    if (isWideHome()) {
      var order = homeCfg.order.filter(function (id) { return homeOn(id) && !!homeNodes[id]; })
        .map(function (id) { return homeNodes[id]; });
      requestAnimationFrame(function () { measureHomeLanes(order); });
    }
  }

  /* =========================================================================
     ⚙️ 홈 꾸미기 모달 / 바텀시트
     ========================================================================= */
  var hcDraft = null;   /* 열려 있는 동안의 임시 구성 — 저장을 눌러야 적용됩니다. */

  var HC_UP = '<svg viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2.6 7.6 6 4.2l3.4 3.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var HC_DOWN = '<svg viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2.6 4.4 6 7.8l3.4-3.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function hcRowHTML(id, i, n) {
    var c = homeCardMeta(id);
    if (!c) return '';
    var on = homeOn(id, hcDraft);
    var order = hcDraft.order.filter(function (x) { return !(homeCardMeta(x) || {}).fixed; });
    var oi = order.indexOf(id);
    return '<li class="hc-row' + (on ? '' : ' is-off') + (c.fixed ? ' is-fixed' : '') + '" data-hc-id="' + esc(c.id) + '">' +
      '<span class="hc-n">' + (c.fixed ? '' : (oi + 1)) + '</span>' +
      '<span class="hc-em2 ' + c.tone + '" aria-hidden="true">' + c.em + '</span>' +
      '<span class="hc-txt"><b>' + esc(T(c.name)) + '</b><span>' + esc(T(c.sub)) +
        (!on ? '<i class="hc-off-chip' + (c.baseOff ? ' is-base' : '') + '">' + esc(T(c.baseOff ? 'hc.baseOff' : 'hc.hiddenChip')) + '</i>' : '') +
      '</span></span>' +
      (c.fixed
        ? '<span class="hc-fixpos">' + esc(T('hc.fixedPos')) + '</span>'
        : '<span class="hc-ord">' +
            '<button type="button" data-hc-move="up" aria-label="' + esc(T('hc.moveUp')) + '"' + (oi <= 0 ? ' disabled' : '') + '>' + HC_UP + '</button>' +
            '<button type="button" data-hc-move="down" aria-label="' + esc(T('hc.moveDown')) + '"' + (oi === order.length - 1 ? ' disabled' : '') + '>' + HC_DOWN + '</button>' +
          '</span>') +
      '<button class="hc-sw' + (on ? ' is-on' : '') + '" type="button" role="switch" aria-checked="' + on + '"' +
        ' data-hc-sw="' + esc(c.id) + '" aria-label="' + esc(T('hc.showCard', { name: T(c.name) })) + '"><i></i></button>' +
    '</li>';
  }

  function renderHomeCustom() {
    if (!hcDraft) return;
    var list = $('#hcList');
    if (list) list.innerHTML = hcDraft.order.map(function (id, i) { return hcRowHTML(id, i, hcDraft.order.length); }).join('');
    var on = 0;
    HOME_CARDS.forEach(function (c) { if (homeOn(c.id, hcDraft)) on++; });
    var sum = $('#hcSum');
    if (sum) {
      sum.innerHTML = T('hc.summary', { total: HOME_CARDS.length, on: on }) +
        (on < HOME_CARDS.length ? ' <span class="hc-off-n">· ' + T('hc.summaryOff', { n: HOME_CARDS.length - on }) + '</span>' : '');
    }
    var active = homePresetOf(hcDraft);
    $$('#hcChips .hc-chip').forEach(function (ch) {
      var pid = ch.getAttribute('data-preset');
      ch.classList.toggle('is-on', pid === active);
      ch.setAttribute('aria-pressed', String(pid === active));
    });
    var nEl = $('#hcCardsN');
    if (nEl) nEl.textContent = T('hc.cardsN', { n: HOME_CARDS.length });
    var cf = $('#hcConfirm');
    if (cf) cf.hidden = true;
  }

  function renderHcChips() {
    var host = $('#hcChips');
    if (!host) return;
    host.innerHTML = HOME_PRESETS.map(function (p) {
      return '<button class="hc-chip" type="button" data-preset="' + p.id + '" aria-pressed="false">' +
        '<span class="c-em" aria-hidden="true">' + p.em + '</span>' + esc(T(p.label)) + '</button>';
    }).join('');
  }

  function openHomeCustom() {
    var wrap = $('#homeCustom');
    if (!wrap) return;
    hcDraft = { order: homeCfg.order.slice(), hidden: homeCfg.hidden.slice() };
    renderHcChips();
    renderHomeCustom();
    wrap.classList.add('is-open');
    wrap.setAttribute('aria-hidden', 'false');
    document.body.classList.add('hc-open');
    var btn = $('#homeCustomBtn');
    if (btn) { btn.classList.add('is-on'); setHomeNew(false); }
    var x = wrap.querySelector('.hc-x');
    if (x) { try { x.focus(); } catch (e) {} }
  }
  function closeHomeCustom(force) {
    var wrap = $('#homeCustom');
    if (!wrap) return;
    /* v3.58.0 — 저장하지 않고 닫으려 하면 한 번 더 물어봅니다(작은 확인 막대). */
    if (!force && hcDraft && homeCfgDirty(hcDraft)) {
      var cf = $('#hcConfirm');
      if (cf && cf.hidden) { cf.hidden = false; try { cf.scrollIntoView({ block: 'nearest' }); } catch (e) {} return; }
    }
    hcDraft = null;
    wrap.classList.remove('is-open');
    wrap.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('hc-open');
    var btn = $('#homeCustomBtn');
    if (btn) { btn.classList.remove('is-on'); try { btn.focus(); } catch (e) {} }
  }
  function saveHomeCustom() {
    if (!hcDraft) return;
    saveHomeCfg(hcDraft);
    renderHomeCards();
    renderHomeHiddenLine();
    closeHomeCustom(true);
    toast(T('hc.saved'));
  }

  /* v3.58.0 — 숨긴 박스가 있으면 홈 위에 '숨김 설정 N개 · ⚙️ 홈 편집에서 다시 켜기' 한 줄.
   *  줄 전체를 누르면 편집 시트가 열립니다(다시 켜는 진입점). */
  function renderHomeHiddenLine() {
    var host = $('#hcHiddenLine');
    if (!host) return;
    var n = homeHiddenCount();
    if (!n) { host.hidden = true; host.innerHTML = ''; return; }
    host.hidden = false;
    host.innerHTML = '<button class="hcl-in" type="button" id="hcHiddenGo">' +
      '<span class="hcl-ico" aria-hidden="true">⚙️</span>' +
      '<span class="hcl-t">' + esc(T('hc.moreOn', { n: n })) + '</span>' +
      '<span class="hcl-go" aria-hidden="true">›</span></button>';
  }

  /* ---------- v3.61.0 홈 한 줄 통합 안내 (설문 · 투표 · 티켓팅) ----------
   *  MY PICK 바로 아래 한 줄. 홈 편집에서 켜 둔 것만 칩으로 나옵니다.
   *  · 설문: 아직 안 한 기기에만(svAllowed)   · 투표: 오늘 마감 투표가 있을 때 + 남은 시간
   *  · 티켓팅: 늘 있음 — 누르면 게임 화면이 바로 열립니다. */
  function renderGuideBanner() {
    renderHeartVoteBanner();
    var host = $('#guideBn');
    if (!host) return;
    var chips = [];
    if (homeOn('survey') && svAllowed()) {
      chips.push({ k: 'survey', ic: '📝', label: T('gd.survey'), tag: T('gd.surveyTag'), hot: false });
    }
    if (homeOn('dday')) {
      var list = voteDdayList();
      if (list.length) {
        var pend = list.filter(function (v) { return !voteIsDone(v); })[0] || list[0];
        var done = voteIsDone(pend);
        chips.push({ k: 'vote', ic: '🗳️', label: T('gd.vote'), tag: done ? '' : voteLeftText(pend), hot: !done });
      }
    }
    if (homeOn('game')) {
      chips.push({ k: 'game', ic: '🎟️', label: T('gd.game'), tag: T('gd.gameTag'), hot: false });
    }
    if (!chips.length) { host.hidden = true; host.innerHTML = ''; return; }
    host.hidden = false;
    host.innerHTML = '<div class="gd-row" role="group" aria-label="' + esc(T('gd.aria')) + '">' +
      chips.map(function (c) {
        return '<button class="gd-chip' + (c.hot ? ' is-hot' : '') + '" type="button" data-gd="' + c.k + '">' +
          '<span class="gd-ic" aria-hidden="true">' + c.ic + '</span><b>' + esc(c.label) + '</b>' +
          (c.tag ? '<em>' + esc(c.tag) + '</em>' : '') + '</button>';
      }).join('') + '</div>';
  }

  var homeCustomBtn = $('#homeCustomBtn');
  if (homeCustomBtn) homeCustomBtn.addEventListener('click', openHomeCustom);
  /* ⚙️ 라벨의 NEW 배지 — 시트를 처음 열면 사라집니다(v3.58.0). */
  var HC_NEW_KEY = 'dk.signal.hcSeen';
  function setHomeNew(on) {
    var b = $('#homeCustomBtn');
    if (!b) return;
    var chip = b.querySelector('.g-new');
    if (on) { if (!chip) { chip = document.createElement('em'); chip.className = 'g-new'; chip.textContent = 'NEW'; b.appendChild(chip); } }
    else if (chip) chip.parentNode.removeChild(chip);
    if (!on) store.set(HC_NEW_KEY, '1');
  }
  var hcSaveBtn = $('#hcSave');
  if (hcSaveBtn) hcSaveBtn.addEventListener('click', saveHomeCustom);
  var hcResetBtn = $('#hcReset');
  if (hcResetBtn) hcResetBtn.addEventListener('click', function () {
    if (!hcDraft) return;
    hcDraft = homeDefault();
    renderHomeCustom();
  });
  /* 숨김 안내 줄 · '그냥 닫기' · '계속 편집' */
  document.addEventListener('click', function (e) {
    if (e.target.closest('#hcHiddenGo')) { openHomeCustom(); return; }
    if (e.target.closest('[data-hc-discard]')) { closeHomeCustom(true); return; }
    if (e.target.closest('[data-hc-keep]')) {
      var cf = $('#hcConfirm');
      if (cf) cf.hidden = true;
      return;
    }
  });
  var hcWrap = $('#homeCustom');
  if (hcWrap) {
    hcWrap.addEventListener('click', function (e) {
      if (!hcDraft) return;
      if (e.target.closest('[data-hc-close]')) { closeHomeCustom(); return; }
      var preset = e.target.closest('[data-preset]');
      if (preset) {
        var pid = preset.getAttribute('data-preset');
        var p = null;
        for (var i = 0; i < HOME_PRESETS.length; i++) if (HOME_PRESETS[i].id === pid) p = HOME_PRESETS[i];
        if (p) {
          hcDraft.hidden = HOME_CARDS.filter(function (c) { return p.on.indexOf(c.id) < 0; }).map(function (c) { return c.id; });
          renderHomeCustom();
        }
        return;
      }
      var row = e.target.closest('[data-hc-id]');
      if (!row) return;
      var id = row.getAttribute('data-hc-id');
      var idx = hcDraft.order.indexOf(id);
      if (idx < 0) return;
      if (e.target.closest('[data-hc-sw]')) {
        var hi = hcDraft.hidden.indexOf(id);
        if (hi > -1) hcDraft.hidden.splice(hi, 1); else hcDraft.hidden.push(id);
        renderHomeCustom();
        return;
      }
      var mv = e.target.closest('[data-hc-move]');
      if (mv) {
        /* 순서는 자리 고정 블록(fixed)이 아닌 카드끼리만 바꿉니다. */
        var dir = mv.getAttribute('data-hc-move');
        var orderIds = hcDraft.order.filter(function (x) { return !(homeCardMeta(x) || {}).fixed; });
        var oi = orderIds.indexOf(id);
        var target = orderIds[oi + (dir === 'up' ? -1 : 1)];
        if (!target) return;
        var a = hcDraft.order.indexOf(id), b2 = hcDraft.order.indexOf(target);
        if (a < 0 || b2 < 0) return;
        var tmp = hcDraft.order[a];
        hcDraft.order[a] = hcDraft.order[b2];
        hcDraft.order[b2] = tmp;
        renderHomeCustom();
        var focusBtn = $('#hcList [data-hc-id="' + id + '"] [data-hc-move="' + dir + '"]');
        if (focusBtn && !focusBtn.disabled) { try { focusBtn.focus(); } catch (err) {} }
      }
    });
  }
  document.addEventListener('keydown', function (e) {
    if ((e.key === 'Escape' || e.key === 'Esc') && hcDraft) closeHomeCustom();
  });
  /* 미니 캘린더 ‹ › (모달 밖 카드) */
  document.addEventListener('click', function (e) {
    var cal = e.target.closest('[data-hc-cal]');
    if (!cal) return;
    homeCalShiftBy(Number(cal.getAttribute('data-hc-cal')) || 1);
  });

  /* 창 폭이 바뀌면 3열/1열 배치를 다시 맞춥니다. */
  var homeResizeTimer = null;
  window.addEventListener('resize', function () {
    if (homeResizeTimer) clearTimeout(homeResizeTimer);
    homeResizeTimer = setTimeout(function () {
      layoutHome();
      if (isWideHome()) requestAnimationFrame(function () {
        measureHomeLanes(homeCfg.order.filter(function (id) { return homeOn(id) && !!homeNodes[id]; })
          .map(function (id) { return homeNodes[id]; }));
      });
    }, 200);
  });

  /* ---------- 알림 설정 시트 ---------- */
  function openAlertSheet() {
    var host = $('#alertSheet');
    if (!host) return;
    host.hidden = false;
    document.body.classList.add('is-sheet');
    var close = $('#alertSheetClose');
    if (close) close.focus();
    /* v3.67.28 — 시트를 열 때마다 서버 정본 명단(dk:subs) 등록 상태를 새로 확인해 박스에 그립니다. */
    if (typeof refreshPushDiag === 'function') refreshPushDiag();
  }
  function closeAlertSheet() {
    var host = $('#alertSheet');
    if (!host) return;
    host.hidden = true;
    document.body.classList.remove('is-sheet');
  }

  /* ---------- v3.24.0 지난 알림(알림 보관함) ----------
   * 서버(/api/check)가 알림을 보낼 때 Redis 에 남긴 목록(30일 · 최대 120건)을 /api/config 의 notifRecent 로 받아
   * 상단 🔔 시트에 날짜별 타임라인으로 그립니다. 한 번에 15건씩 보여 주고 「이전 알림 더보기」로 이어 그립니다.
   * 발송 성공/실패 수치는 팬 화면에 넣지 않습니다.
   * 읽음은 이 기기에만 저장합니다(localStorage) — 기기마다 따로 표시됩니다. */
  var NF_READ_AT = 'dk.signal.notif.readAt';
  var NF_READ_IDS = 'dk.signal.notif.readIds';
  var NF_LOCAL = 'dk.signal.notif.local';   /* 앱을 열어 둔 동안 도착한 푸시(SW → postMessage) */
  var NF_CACHE = 'dk.signal.notif.cache';   /* 마지막으로 받은 서버 목록(오프라인 대비) */
  /* v3.47.0 — 이 기기에서만 숨긴 알림 id. 서버 notifRecent 는 팬 공용 데이터라 손대지 않고
   * 목록에서만 빼서 그립니다(새로고침·다른 기기·다른 팬 화면은 그대로). */
  var NF_HIDDEN = 'dk.signal.notif.hidden';
  var NF_PAGE = 15;                          /* 한 번에 보여 주는 건수 · 더보기로 15건씩 이어 붙임 */
  var NF_KEEP_DAYS = 30;                     /* 서버 보관 기간과 맞춥니다(오프라인 캐시 정리 기준) */
  var NF_HIDDEN_MAX = 400;                   /* 숨긴 id 상한 — 무한히 쌓이지 않게 */
  var notifState = { player: 'all', limit: NF_PAGE };
  var nfHiddenIds = null;   /* 이 기기에서 숨긴 id(메모리 사본 · localStorage 를 못 쓰는 브라우저의 폴백) */
  var nfUndoIds = [];       /* 마지막으로 숨긴 묶음 — 토스트 「되돌리기」가 되살립니다 */
  var nfUndoTimer = null;   /* 5초 타이머 · 연속 숨김은 합산하고 타이머를 다시 셉니다 */

  /* localStorage 에는 JSON 으로 저장하지만, 예전에 콤마로 이어 저장된 값도 읽어 줍니다. */
  function nfArr(key) {
    var raw = store.get(key, null);
    if (raw == null) return [];
    if (Array.isArray(raw)) return raw.slice();
    var s = String(raw);
    if (!s) return [];
    try { var p = JSON.parse(s); if (Array.isArray(p)) return p; } catch (e) {}
    return s.split(',').filter(function (x) { return x && x !== '[object Object]'; });
  }

  function nfTime(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function nfDayKey(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  /* 제목 앞 이모지를 떼어 문장만 남깁니다(서버가 보낸 한국어 제목을 다른 언어에서도 읽기 좋게). */
  function nfPlain(s) { return String(s || '').replace(/^[^0-9A-Za-z가-힣]+/, '').trim(); }

  function nfServerList() {
    var out = [];
    if (LIVE.config && Array.isArray(LIVE.config.notifRecent)) out = LIVE.config.notifRecent.slice();
    else out = nfArr(NF_CACHE).filter(function (e) { return e && e.id && e.at; });
    if (out.length) store.set(NF_CACHE, JSON.stringify(out.slice(0, 120)));
    return out;
  }

  function nfAll() {
    var seen = {};
    var all = [];
    nfServerList().concat(nfArr(NF_LOCAL)).forEach(function (e) {
      if (!e || !e.at || !e.id || seen[e.id]) return;
      seen[e.id] = true;
      all.push(e);
    });
    all.sort(function (a, b) { return Date.parse(b.at) - Date.parse(a.at); });
    /* 서버가 오래된 기록을 지워 주지만, 오프라인 캐시에 남은 것도 같은 기간으로 정리합니다. */
    var cut = Date.now() - NF_KEEP_DAYS * 86400000;
    return all.filter(function (e) { return Date.parse(e.at) >= cut; });
  }

  /* v3.47.0 — 숨긴 알림 id: 읽기·저장·정리 */
  function nfHiddenLoad() {
    if (nfHiddenIds) return nfHiddenIds;
    nfHiddenIds = nfArr(NF_HIDDEN).filter(function (x) { return typeof x === 'string' && x; });
    return nfHiddenIds;
  }
  function nfHiddenSave() {
    while (nfHiddenIds.length > NF_HIDDEN_MAX) nfHiddenIds.shift();
    store.set(NF_HIDDEN, JSON.stringify(nfHiddenIds));
  }
  /* 서버 목록(30일·120건)에서 이미 사라진 id 는 함께 정리합니다.
   * 목록을 한 건도 못 받은 순간(오프라인 첫 진입 등)에는 지우지 않습니다 — 숨김 기록을 잃지 않게. */
  function nfHiddenPrune(all) {
    var h = nfHiddenLoad();
    if (!h.length || !all || !all.length) return h;
    var alive = {};
    all.forEach(function (e) { alive[e.id] = 1; });
    var keep = h.filter(function (id) { return alive[id]; });
    if (keep.length !== h.length) { nfHiddenIds = keep; nfHiddenSave(); }
    return nfHiddenIds;
  }
  /* 숨기기 전 전체(all)와 지금 보이는 목록(list), 숨긴 id(hidden)를 한 번에 */
  function nfSplit() {
    var all = nfAll();
    var hidden = nfHiddenPrune(all);
    var list = hidden.length ? all.filter(function (e) { return hidden.indexOf(e.id) < 0; }) : all;
    return { all: all, list: list, hidden: hidden };
  }
  function nfEntries() { return nfSplit().list; }

  function nfReadIds() {
    return nfArr(NF_READ_IDS);
  }
  function nfIsNew(e) {
    if (nfReadIds().indexOf(e.id) > -1) return false;
    return Date.parse(e.at) > (Number(store.get(NF_READ_AT, 0)) || 0);
  }
  function nfUnread(list) {
    return (list || nfEntries()).filter(nfIsNew).length;
  }
  /* {n} 이 들어가는 문구는 언어별 복수형 키를 고릅니다(en·es·pt 만 one/many 가 다름).
   * v3.50.0 — i18n.js 의 pluralKey(같은 규칙)를 그대로 쓰고, 여기서는 그것을 감싸기만 합니다. */
  function nfPluralKey(base, n) {
    if (window.I18N && I18N.pluralKey) return I18N.pluralKey(base, n);
    var one = n === 1;
    try { one = new Intl.PluralRules(window.I18N.lang).select(n) === 'one'; } catch (e) {}
    return base + (one ? 'One' : 'Many');
  }
  /* v3.50.0 — 플레이리스트·메시지북·캘린더처럼 {n} 이 들어가는 일반 문구도 같은 규칙을 씁니다. */
  function pk(base, n) { return nfPluralKey(base, n); }

  /* 모드 배지: Riot queueId 키(solo·flex·aram·arena·normal…)와 알림 종류를 10개국어 문구로 */
  var NF_MODE = {
    solo: { key: 'nf.mSolo', cls: 'is-solo', icon: '⚔️' },
    flex: { key: 'nf.mFlex', cls: 'is-flex', icon: '🛡️' },
    aram: { key: 'nf.mAram', cls: 'is-aram', icon: '❄️' },
    arena: { key: 'nf.mArena', cls: 'is-arena', icon: '🏟️' },
    normal: { key: 'nf.mNormal', cls: 'is-flex', icon: '🎮' },
    other: { key: 'nf.mIngame', cls: '', icon: '🎮' }
  };
  /* 제목용 모드 이름 — 배지(nf.mAram '칼바람 나락')와 달리 제목은 '칼바람'처럼 짧게 씁니다.
   * 여기에 없는 모드(urf·ofa·custom·other…)는 제목에서 모드를 빼고 '{선수} · {챔피언} 게임 시작'으로 둡니다. */
  var NF_TMODE = {
    solo: 'nf.tmSolo',
    flex: 'nf.tmFlex',
    aram: 'nf.tmAram',
    arena: 'nf.tmArena',
    normal: 'nf.tmNormal',
    clash: 'nf.tmClash'
  };
  var NF_KIND = {
    live: { key: 'nf.mLive', cls: 'is-live', icon: '📺' },
    notice: { key: 'nf.mNotice', cls: 'is-notice', icon: '📢' },
    official: { key: 'nf.mOfficial', cls: 'is-official', icon: '🏆' },
    broadcast: { key: 'nf.mBroadcast', cls: 'is-notice', icon: '📢' }
  };
  function nfBadge(e) {
    if (e.kind === 'ingame' || e.kind === 'solo') {
      /* 시안 — 아레나 3v3(queueId 1750)는 '🏟️ 아레나 3v3' 배지 */
      if (e.mode === 'arena' && Number(e.queueId) === 1750) return { key: 'nf.mArena3', cls: 'is-arena', icon: '🏟️' };
      var m = NF_MODE[e.mode] || (e.kind === 'solo' ? NF_MODE.solo : NF_MODE.other);
      return m;
    }
    return NF_KIND[e.kind] || { key: 'nf.mNotice', cls: '', icon: '🔔' };
  }
  function nfPlayerOf(e) {
    if (!e.player) return null;
    var p = calPlayer(e.player);
    return p || null;
  }
  /* v3.24.2 — 인게임 알림 제목에 모드까지: '스매쉬 · 아지르 · 칼바람 게임 시작'
   * 모드 정보가 없는 옛 기록은 '· {mode}' 없이 '{선수} · {챔피언} 게임 시작'으로 그립니다. */
  function nfModeText(e) {
    var key = e && NF_TMODE[e.mode];
    if (e && e.mode === 'arena' && Number(e.queueId) === 1750) key = 'nf.tmArena3';
    return key ? T(key) : '';
  }
  /* v3.28.3 — 예전에 저장된 알림 제목에 영문 챔피언명이 그대로 남아 있으면 화면 언어의 이름으로 바꿔 그립니다.
   * ('🏁 도란 · Ambessa 승리!' → 한국어 화면 '🏁 도란 · 암베사 승리!') */
  function nfChampFixed(e) {
    var title = nfPlain(e.title);
    var champ = e && e.champ;
    if (!title || !champ) return title;
    var ko = champText(champ);
    if (!ko || ko === champ) return title;
    return title.split(champ).join(ko);
  }
  /* v3.39.0 — 솔로랭크 결과·여러 판·공식 경기·모드 없는 옛 인게임도 화면 언어로 다시 그립니다.
   * 서버(notiflog)는 한국어 원문 한 벌만 보관하고, 값(kda·win·count·mins)이 있으면 그 값을,
   * 예전 기록이면 제목 문자열에서 읽어 씁니다. */
  function nfPick(re, s) {
    var m = re.exec(String(s || ''));
    return m ? m[1] : '';
  }
  function nfTitle(e) {
    var p = nfPlayerOf(e);
    var name = p ? pName(p) : '';
    if (e.kind === 'ingame') {
      if (name && e.champ) {
        var mode = nfModeText(e);
        var champ = champText(e.champ);
        return mode ? T('nf.igTitle', { name: name, champ: champ, mode: mode })
                    : T('nf.igTitleNoMode', { name: name, champ: champ });
      }
      /* 모드·챔피언이 없는 옛 기록: '카나비 · 게임 시작' */
      if (name) return T('nf.igStarted', { name: name });
    }
    if (e.kind === 'solo' && name) {
      var soloChamp = e.champ ? champText(e.champ) : '';
      if (soloChamp) {
        var kda = e.kda || nfPick(/\(([0-9\/ ]{3,20})\)/, e.title);
        var win = (typeof e.win === 'boolean') ? e.win : /승리/.test(String(e.title || ''));
        return T(win ? 'nf.soloWin' : 'nf.soloLose', { name: name, champ: soloChamp, kda: kda || '-' });
      }
      var cnt = e.count || Number(nfPick(/(\d+)\s*경기/, e.title)) || 1;
      return T('nf.soloBatch', { name: name, n: cnt });
    }
    if (e.kind === 'official') {
      var mins = e.mins || Number(nfPick(/(\d+)\s*분\s*전/, e.title)) || 0;
      return mins ? T('nf.officialSoon', { n: mins }) : T('nf.officialNew');
    }
    if (e.kind === 'live' && name) return T('nf.liveTitle', { name: name });
    if (e.kind === 'notice' && name) return T('nf.noticeTitle', { name: name });
    var plain = nfChampFixed(e);
    return plain || (name && e.champ ? T('nf.igTitleNoMode', { name: name, champ: champText(e.champ) }) : (plain || name));
  }
  function nfWhen(e) {
    var t = Date.parse(e.at);
    if (!t) return '';
    var diff = Date.now() - t;
    if (diff < 60000) return T('nf.now');
    if (diff < 3600000) return T('nf.minAgo', { n: Math.max(1, Math.round(diff / 60000)) });
    if (nfDayKey(e.at) === nfDayKey(new Date().toISOString())) return T('nf.today') + ' ' + nfTime(e.at);
    var y = new Date(Date.now() - 86400000).toISOString();
    if (nfDayKey(e.at) === nfDayKey(y)) return T('nf.yesterday') + ' ' + nfTime(e.at);
    return T('nf.dayAgo', { n: Math.max(1, Math.round(diff / 86400000)) });
  }
  function nfAction(e) {
    if (e.kind === 'live') return T('nf.goStream');
    if (e.kind === 'notice' || e.kind === 'broadcast') return T('nf.goNotice');
    if (e.kind === 'official') return T('nf.goMatch');
    return T('nf.goGame');
  }
  function nfDayLabel(key, iso) {
    var d = new Date(iso);
    var today = nfDayKey(new Date().toISOString());
    var yest = nfDayKey(new Date(Date.now() - 86400000).toISOString());
    var label = window.I18N.dayLabel(d);
    if (key === today) return T('nf.today') + ' · ' + label;
    if (key === yest) return T('nf.yesterday') + ' · ' + label;
    return label;
  }

  function renderNotifBell() {
    var bell = $('#notifBell'), dot = $('#notifDot'), badge = $('#notifBadge');
    if (!bell) return;
    var n = nfUnread();
    bell.setAttribute('aria-label', T('nf.bellAria') + (n ? ' · ' + T('nf.newCount', { n: n }) : ''));
    if (dot) dot.hidden = !n;
    if (badge) {
      badge.hidden = n < 1;
      badge.textContent = n > 9 ? '9+' : String(n);
    }
  }

  /* v3.47.0 — 숨기기 · 되돌리기 · 다시 보기 */
  function nfHideIds(ids) {
    var h = nfHiddenLoad();
    var added = [];
    (ids || []).forEach(function (id) {
      if (id && h.indexOf(id) < 0) { h.push(id); added.push(id); }
    });
    if (!added.length) return 0;
    nfHiddenIds = h;
    nfHiddenSave();
    /* 연속으로 숨기면 한 묶음으로 합산하고 토스트 타이머를 다시 셉니다 */
    nfUndoIds = nfUndoIds.concat(added);
    renderNotifHub();
    nfToastShow();
    return added.length;
  }
  function nfHideOne(id) { nfHideIds([id]); }
  function nfHideShown() {
    var list = nfSplit().list;
    var shown = notifState.player === 'all' ? list
      : list.filter(function (e) { return e.player === notifState.player; });
    if (!shown.length) return;
    nfHideIds(shown.map(function (e) { return e.id; }));
  }
  function nfToastShow() {
    var host = $('#nfToast');
    if (!host) return;
    var t = $('#nfToastText');
    var n = nfUndoIds.length;
    if (t) {
      t.textContent = T(nfPluralKey('nf.hidN', n), { n: n });
      var sub = t.parentElement && t.parentElement.querySelector('.nf-toast-sub');
      if (sub) sub.textContent = T('nf.toastLocal');
    }
    host.hidden = false;
    clearTimeout(nfUndoTimer);
    nfUndoTimer = setTimeout(nfToastHide, 5000);
  }
  function nfToastHide() {
    clearTimeout(nfUndoTimer);
    nfUndoTimer = null;
    nfUndoIds = [];
    var host = $('#nfToast');
    if (host) host.hidden = true;
  }
  function nfUndoNow() {
    if (!nfUndoIds.length) return;
    var gone = nfUndoIds;
    nfHiddenIds = nfHiddenLoad().filter(function (id) { return gone.indexOf(id) < 0; });
    nfHiddenSave();
    nfToastHide();
    renderNotifHub();
  }
  function nfRestoreAll() {
    var n = nfHiddenLoad().length;
    if (!n) return;
    nfHiddenIds = [];
    nfHiddenSave();
    nfToastHide();
    renderNotifHub();
    toast(T(nfPluralKey('nf.restored', n), { n: n }));
  }

  function renderNotifHub() {
    var parts = nfSplit();
    var list = parts.list;
    var host = $('#nfList');
    var chips = $('#nfChips');
    if (!host || !chips) return;

    /* 필터 칩: 전체 + 5인 (각자 개수) */
    var counts = { all: list.length };
    PLAYERS.forEach(function (p) { counts[p.key] = 0; });
    list.forEach(function (e) { if (counts[e.player] != null) counts[e.player]++; });
    if (notifState.player !== 'all' && counts[notifState.player] == null) notifState.player = 'all';
    chips.innerHTML = '<button class="nf-chip' + (notifState.player === 'all' ? ' is-on' : '') + '" type="button" data-nf-player="all" role="tab" aria-selected="' + (notifState.player === 'all') + '">' +
        esc(T('nf.all')) + ' <em>' + counts.all + '</em></button>' +
      PLAYERS.map(function (p) {
        var on = notifState.player === p.key;
        return '<button class="nf-chip' + (on ? ' is-on' : '') + '" type="button" data-nf-player="' + p.key + '" role="tab" aria-selected="' + on + '">' +
          esc(pName(p)) + '</button>';
      }).join('');

    var shown = notifState.player === 'all' ? list : list.filter(function (e) { return e.player === notifState.player; });
    /* 이 필터 안에서 숨긴 건수 — 빈 화면을 「알림 없음」과 「숨겨서 없음」으로 나눕니다 */
    var hiddenInScope = notifState.player === 'all' ? parts.hidden.length
      : parts.all.filter(function (e) { return e.player === notifState.player && parts.hidden.indexOf(e.id) > -1; }).length;

    /* 15건씩 보여 주고 「더보기」로 이어 그립니다 (필터를 바꾸면 처음 15건으로 돌아감). */
    if (!(notifState.limit > 0)) notifState.limit = NF_PAGE;
    var visible = shown.slice(0, notifState.limit);
    var hasMore = shown.length > visible.length;

    /* 머리말: N NEW · 기간 */
    var unread = nfUnread(list);
    var nfNew = $('#nfNew');
    if (nfNew) {
      nfNew.hidden = unread < 1;
      nfNew.textContent = T('nf.newBadge', { n: unread });
    }
    var sub = $('#nfSub');
    if (sub) {
      var dates = list.map(function (e) { return Date.parse(e.at); }).filter(Boolean);
      var from = dates.length ? window.I18N.shortDate(new Date(Math.min.apply(null, dates))) : '';
      var to = dates.length ? window.I18N.shortDate(new Date(Math.max.apply(null, dates))) : '';
      sub.textContent = T('nf.sub', { from: from || '–', to: to || '–' });
    }
    var line = $('#nfLine');
    if (line) {
      line.innerHTML = unread
        ? '<b>' + esc(T('nf.newLine', { n: unread })) + '</b>'
        : esc(T('nf.total', { n: shown.length }));
    }
    var empty = $('#nfEmpty');
    if (empty) {
      empty.hidden = shown.length > 0;
      if (!shown.length) {
        var et = $('#nfEmptyT'), esub = $('#nfEmptySub');
        if (et) et.textContent = T(hiddenInScope ? 'nf.emptyHidden' : 'nf.empty');
        if (esub) esub.textContent = T(hiddenInScope ? 'nf.emptyHiddenSub' : 'nf.emptySub');
      }
    }

    /* 날짜별 타임라인 — 숨긴 알림은 목록에서 빠지므로 하루치를 다 숨기면 날짜 줄도 함께 사라집니다 */
    var html = '';
    var lastDay = '';
    visible.forEach(function (e) {
      var day = nfDayKey(e.at);
      if (day !== lastDay) {
        lastDay = day;
        var dayNew = visible.filter(function (x) { return nfDayKey(x.at) === day && nfIsNew(x); }).length;
        html += '<p class="nf-day">' + esc(nfDayLabel(day, e.at)) +
          (dayNew ? '<em>' + esc(T('nf.newCount', { n: dayNew })) + '</em>' : '') + '</p>';
      }
      var b = nfBadge(e);
      var p = nfPlayerOf(e);
      var isNew = nfIsNew(e);
      /* 카드 전체가 버튼이면 안쪽 × 버튼과 중첩되므로, div 행 + (이동 버튼 / 숨기기 버튼) 형제 구조로 그립니다. */
      html += '<div class="nf-item' + (isNew ? ' is-new' : '') + '">' +
        '<button class="nf-open" type="button" data-nf-go="' + esc(e.id) + '">' +
          '<span class="nf-ic" aria-hidden="true">' + b.icon + '</span>' +
          '<span class="nf-body">' +
            '<span class="nf-tags"><span class="nf-tag ' + b.cls + '">' + esc(T(b.key)) + '</span>' +
              (p ? '<span class="nf-who">' + esc(pName(p)) + '</span>' : '') +
              (e.champ ? '<span class="nf-who">' + esc(champText(e.champ)) + '</span>' : '') +
              /* 부계정으로 뛴 판만 Riot ID 배지를 붙입니다(역할 라벨 없이 계정명만 — v3.67.41) */
              (e.acct && e.acct.role === 'alt' ? acctTagHTML({ role: 'alt', riotId: e.acct.riotId }, 'is-row') : '') +
            '</span>' +
            '<span class="nf-title">' + esc(nfTitle(e)) + '</span>' +
            ((e.pros && e.pros.length) ? '<span class="nf-pros">' + e.pros.slice(0, 3).map(function (pr) {
              return '<span class="nf-pro' + (pr.ally ? ' is-with' : '') + '">' +
                (pr.ally ? '🤝 with ' : '⚔️ vs ') + esc(pr.name) + '</span>';
            }).join('') + '</span>' : '') +
            '<span class="nf-time">' + esc(nfWhen(e)) + '</span>' +
          '</span>' +
          '<span class="nf-go">' + esc(nfAction(e)) + ' →</span>' +
        '</button>' +
        '<button class="nf-hide" type="button" data-nf-hide="' + esc(e.id) + '" aria-label="' + esc(T('nf.hideAria', { title: nfTitle(e) })) + '" title="' + esc(T('nf.hide')) + '">' +
          '<span class="nf-hide-dot" aria-hidden="true">' +
            '<svg viewBox="0 0 24 24" fill="none"><path d="M3 3l18 18" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M10.6 6.2c.46-.07.93-.1 1.4-.1 4.6 0 8.1 3.4 9.3 5.1.2.3.2.6 0 .9-.5.7-1.6 2.1-3.2 3.2M6.3 7.9C4.5 9.2 3.4 10.9 2.7 11.9c-.2.3-.2.6 0 .9C4 14.5 7.4 17.9 12 17.9c1.7 0 3.3-.5 4.6-1.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M9.9 10.1a3 3 0 0 0 4.1 4.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>' +
          '</span>' +
        '</button>' +
      '</div>';
    });
    /* 목록 끝 — 이전 알림이 더 있으면 더보기, 다 봤으면 안내 한 줄 */
    if (hasMore) {
      html += '<div class="nf-more-wrap"><button class="nf-more" id="nfMore" type="button" data-nf-more="1">' +
        esc(T('nf.more')) + '<em>+' + Math.min(NF_PAGE, shown.length - visible.length) + '</em></button></div>';
    } else if (shown.length > NF_PAGE) {
      html += '<p class="nf-end">' + esc(T('nf.moreEnd')) + '</p>';
    }
    host.innerHTML = html;

    /* 목록이 비었으면 스크롤 영역을 접어 빈 상태 안내가 바로 아래에 오게 합니다 */
    host.hidden = shown.length === 0;

    /* 머리말 버튼 — 필터가 걸려 있으면 「현재 목록 비우기」로 범위를 숨기지 않고 그대로 말합니다. */
    var readBtn = $('#nfReadAll');
    if (readBtn) readBtn.disabled = unread < 1;
    var clearBtn = $('#nfClearAll');
    if (clearBtn) {
      var clearLabel = $('#nfClearLabel');
      var ck = notifState.player === 'all' ? 'nf.hideAll' : 'nf.hideShown';
      if (clearLabel) clearLabel.textContent = T(ck);
      clearBtn.disabled = shown.length < 1;
      clearBtn.setAttribute('aria-label', T(ck));
    }
    /* 복구 진입점 — 토스트 5초가 지나도 숨긴 알림을 되살릴 수 있게 상시 노출 */
    var restore = $('#nfRestore');
    if (restore) {
      var hn = parts.hidden.length;
      restore.hidden = hn < 1;
      var rl = $('#nfRestoreLabel');
      if (rl) rl.textContent = T(nfPluralKey('nf.restore', hn), { n: hn });
    }
    /* 처음 숨기기 전 한 번만 보여 주는 안내(숨긴 뒤에는 위 「다시 보기」가 그 자리를 대신합니다) */
    var hint = $('#nfHint');
    if (hint) hint.hidden = !(parts.hidden.length === 0 && shown.length > 0);
    /* 토스트가 떠 있는 동안 언어가 바뀌면 문구만 맞춰 줍니다(타이머는 그대로) */
    var toastText = $('#nfToastText');
    if (toastText && nfUndoIds.length) toastText.textContent = T(nfPluralKey('nf.hidN', nfUndoIds.length), { n: nfUndoIds.length });
    nfFitHead();
    renderNotifBell();
  }

  /* v3.47.0 — 머리말 한 줄에 다 들어가지 않는 언어(인도네시아어·포르투갈어 등)는
   * 전체 읽음·비우기 두 버튼만 둘째 줄로 내립니다. 들어가면 시안대로 한 줄을 유지합니다. */
  function nfFitHead() {
    var head = $('#notifHub .nf-head');
    if (!head || $('#notifHub').hidden) return;
    head.classList.remove('is-2row');
    /* v3.50.0 — 제목이 `ellipsis` 라 헤더가 넘치는 일이 없어(그래서 늘 안 켜졌습니다),
     * 제목이 잘렸는지(t.scrollWidth > t.clientWidth)를 먼저 신호로 씁니다.
     * 두 버튼이 둘째 줄로 내려가면 제목 줄이 넓어지고, 그래도 길면 두 줄까지 접힙니다. */
    var title = $('#nfTitle');
    var clipped = !!title && title.scrollWidth > title.clientWidth + 1;
    if (clipped || head.scrollWidth > head.clientWidth + 1) head.classList.add('is-2row');
  }

  function openNotifHub() {
    var host = $('#notifHub');
    if (!host) return;
    host.hidden = false;
    document.body.classList.add('is-sheet');
    var bell = $('#notifBell');
    if (bell) bell.classList.add('is-on');
    notifState.limit = NF_PAGE;   /* 다시 열면 최근 15건부터 */
    nfToastHide();                /* 지난번에 떠 있던 토스트는 닫고 시작 */
    renderNotifHub();
    /* 웹폰트(Pretendard)가 늦게 도착하면 라벨 폭이 달라지므로 한 번 더 맞춥니다 */
    if (window.requestAnimationFrame) requestAnimationFrame(function () { nfFitHead(); });
    try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { nfFitHead(); }); } catch (e) {}
    var close = $('#nfClose');
    if (close) { try { close.focus({ preventScroll: true }); } catch (e) {} }
  }
  function closeNotifHub() {
    var host = $('#notifHub');
    if (host) host.hidden = true;
    nfToastHide();                /* 시트를 닫으면 토스트·되돌리기 묶음도 함께 정리(복구는 「다시 보기」) */
    document.body.classList.remove('is-sheet');
    var bell = $('#notifBell');
    if (bell) bell.classList.remove('is-on');
  }
  function nfMarkAllRead() {
    store.set(NF_READ_AT, Date.now());
    store.set(NF_READ_IDS, []);
    renderNotifHub();
  }
  function nfGo(id) {
    var list = nfEntries();
    var hit = null;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) { hit = list[i]; break; }
    if (!hit) return;
    /* 누른 알림은 읽음으로 (이 기기에서만) */
    var ids = nfReadIds();
    if (ids.indexOf(hit.id) < 0) { ids.push(hit.id); store.set(NF_READ_IDS, ids.slice(-200)); }
    renderNotifHub();
    var url = String(hit.url || '');
    if (/^https?:\/\//.test(url)) {
      window.open(url, '_blank', 'noopener');
      return;
    }
    closeNotifHub();
    var tab = /[?&]tab=([a-z]+)/.exec(url);
    if (tab) { switchTab(tab[1]); return; }
    if (hit.kind === 'official') { switchTab('official'); return; }
    if (hit.kind === 'live') { switchTab('feed'); return; }
    switchTab('solo');
  }

  /* 앱을 열어 둔 동안 도착한 푸시(sw.js → postMessage)를 이 기기 목록에 바로 더합니다. */
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', function (ev) {
      var d = ev.data || {};
      if (d.type !== 'dk-push' || !d.payload) return;
      var p = d.payload;
      var id = String(p.id || '') || (p.kind + '-' + Date.now());
      var entry = {
        id: id, at: new Date().toISOString(), kind: p.kind || '',
        player: p.player || '', mode: p.mode || '', champ: p.champ || '',
        title: p.title || '', body: p.body || '', url: p.url || '',
        pros: Array.isArray(p.pros) ? p.pros.slice(0, 8) : []
      };
      var local = store.get(NF_LOCAL, []);
      local = Array.isArray(local) ? local : [];
      var next = [entry].concat(local.filter(function (x) { return x && x.id !== id; }))
        .filter(function (x) { return Date.parse(x.at) >= Date.now() - 7 * 86400000; })
        .slice(0, 60);
      store.set(NF_LOCAL, next);
      renderNotifBell();
      var hub = $('#notifHub');
      if (hub && !hub.hidden) renderNotifHub();
    });
  }

  /* ---------- 이벤트 · D-DAY ---------- */
  function isoDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  function daysUntil(iso) {
    var t = isoDate(iso);
    if (!t) return null;
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((t - today) / 86400000);
  }
  /* 생일은 해마다 돌아오므로 다음 생일까지 남은 날을 셉니다. */
  function nextBirthday(iso) {
    var m = /^\d{4}-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!m) return null;
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var t = new Date(now.getFullYear(), Number(m[1]) - 1, Number(m[2]));
    if (t < today) t = new Date(now.getFullYear() + 1, Number(m[1]) - 1, Number(m[2]));
    return { days: Math.round((t - today) / 86400000), md: window.I18N.shortDate(t), date: t };
  }
  function ddayText(n) { return n <= 0 ? T('event.today') : T('event.dday', { n: n }); }

  /* 데뷔 기념일: 해마다 돌아오므로 다음 기념일까지 남은 날과 몇 주년인지 함께 셉니다. */
  function nextAnniversary(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!m) return null;
    var born = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var t = new Date(now.getFullYear(), Number(m[2]) - 1, Number(m[3]));
    if (t < today) t = new Date(now.getFullYear() + 1, Number(m[2]) - 1, Number(m[3]));
    return {
      days: Math.round((t - today) / 86400000),
      years: t.getFullYear() - born.getFullYear(),
      date: t,
      md: window.I18N.shortDate(t),
      year: born.getFullYear()
    };
  }

  function eventCardHTML(ev, n) {
    var icon = ev.kind === 'awards' ? '🏆' : (ev.kind === 'vote' ? '🗳️' : '📅');
    return '<a class="ev-card is-' + ev.kind + (ev.tentative ? ' is-est' : '') + '" href="' + esc(ev.url) + '" target="_blank" rel="noopener">' +
      '<span class="ev-top"><span class="ev-kind"><i aria-hidden="true">' + icon + '</i>' + esc(L(ev.title)) +
        (ev.tentative ? '<em class="ev-est-tag">' + T('event.tentative') + '</em>' : '') + '</span>' +
        '<b class="ev-dd">' + ddayText(n) + '</b></span>' +
      '<span class="ev-sub">' + esc(L(ev.sub)) + '</span>' +
      (ev.note ? '<span class="ev-note">' + esc(L(ev.note)) + '</span>' : '') +
      '<span class="ev-go">' + T('event.link') + '</span>' +
    '</a>';
  }

  function birthdayCardHTML(p, b) {
    return '<div class="ev-card is-birthday">' +
      '<span class="ev-top"><span class="ev-kind"><i aria-hidden="true">🎂</i>' + esc(T('event.birthday', { name: pName(p) })) + '</span>' +
        '<b class="ev-dd">' + ddayText(b.days) + '</b></span>' +
      '<span class="ev-sub">' + esc(T('event.birthdaySub', { md: b.md })) + '</span>' +
    '</div>';
  }

  function debutCardHTML(p, a) {
    return '<div class="ev-card is-debut">' +
      '<span class="ev-top"><span class="ev-kind"><i aria-hidden="true">🎉</i>' +
        esc(T('event.debut', { name: pName(p), n: a.years })) + '</span>' +
        '<b class="ev-dd">' + ddayText(a.days) + '</b></span>' +
      '<span class="ev-sub">' + esc(T('event.debutSub', { md: a.md, year: a.year, event: L(p.debutNote) })) + '</span>' +
    '</div>';
  }

  function renderEvents() {
    var host = $('#eventStrip');
    if (!host) return;
    var cards = [];
    (typeof EVENTS !== 'undefined' ? EVENTS : []).forEach(function (ev) {
      var n = daysUntil(ev.date);
      if (n === null || n < 0) return; /* 지난 일정은 자동으로 숨김 */
      cards.push({ days: n, html: eventCardHTML(ev, n) });
    });
    var best = null;
    PLAYERS.forEach(function (p) {
      var b = nextBirthday(p.birthday);
      if (!b) return;
      if (!best || b.days < best.b.days) best = { p: p, b: b };
    });
    if (best) cards.push({ days: best.b.days, html: birthdayCardHTML(best.p, best.b), keep: true });

    /* 다가오는 데뷔 기념일: 가까운 두 명을 함께 보여줍니다. */
    var debuts = [];
    PLAYERS.forEach(function (p) {
      var a = nextAnniversary(p.debut);
      if (!a) return;
      debuts.push({ days: a.days, html: debutCardHTML(p, a) });
    });
    debuts.sort(function (a, b) { return a.days - b.days; });
    debuts.slice(0, 2).forEach(function (c) { cards.push(c); });

    cards.sort(function (a, b) { return a.days - b.days; });
    /* 생일 카드는 이벤트가 늘어도 항상 보이게 하고, 나머지를 날짜 순으로 6장까지 채웁니다. */
    var show = cards.filter(function (c) { return c.keep; }).slice(0, 1);
    cards.forEach(function (c) {
      if (show.length < 6 && show.indexOf(c) < 0) show.push(c);
    });
    show.sort(function (a, b) { return a.days - b.days; });
    host.innerHTML = show.map(function (c) { return c.html; }).join('');
    host.hidden = !show.length;
  }

  /* ---------- 🗳️ 투표 모아보기 (일정&투표 탭의 카드) ----------
   *  홈 상단 버튼·시트는 사용자 요청으로 빼고, 일정&투표 탭(리스트·캘린더)에서
   *  진행 중/마감 투표를 카드 한 장으로 모아 보여줍니다. */
  function voteClosed(v) {
    var t = Date.parse(v.deadline);
    return isNaN(t) ? false : Date.now() > t;
  }
  /* v3.67.32 — 아직 시작 전(start 시각이 미래)인 투표는 열리기 전까지 목록·배너·달력에 내지 않습니다.
   *  최애돌셀럽 투표(12.21 00:00)는 b.stage 본선(12.20 23:59)이 끝난 직후 자동으로 열립니다. */
  function voteNotStarted(v) {
    var t = Date.parse(v && v.start);
    return !isNaN(t) && Date.now() < t;
  }
  /* pinned(새로 시작한 큰 투표)는 맨 위, 나머지는 마감이 가까운 순. */
  function openVotes() {
    return (typeof VOTES !== 'undefined' ? VOTES : []).filter(function (v) { return !voteClosed(v) && !voteNotStarted(v); })
      .sort(function (a, b) {
        if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
        return Date.parse(a.deadline) - Date.parse(b.deadline);
      });
  }

  /* ---------- 🗳️ 오늘 마감(D-DAY) 투표 강조 + '참여 완료' 체크 (v3.31.0) ----------
   *  2026-12-05 수아 님 결정: 2차 시안(배지 옆 작은 체크) 그대로 + 체크 옆에 '참여 완료' 문구.
   *  · 오늘 마감 = 마감일이 오늘(기기 날짜)이고 아직 마감 전인 '진행 중' 투표
   *  · 참여 완료는 이 폰 브라우저(localStorage)에만 저장하고 날짜가 바뀌면 자동으로 비웁니다.
   *  · 카드 전체가 <a class="vote-link"> 라서 버튼을 그 안에 넣지 않고 카드 우상단에 겹쳐 둡니다
   *    (HTML 규칙 위반 없이 탭하면 체크만 바뀌고 투표 페이지로 넘어가지 않게 preventDefault). */
  var VOTE_DONE_KEY = 'dk.signal.voteDone';
  /* v3.67.32 — 매일 참여 체크는 기기 시간대가 아니라 한국(KST) 자정 기준으로 초기화합니다.
   *  해외 팬도 한국 자정에 함께 리셋되도록 UTC+9 날짜를 씁니다. */
  function voteDayKey() {
    var d = new Date(Date.now() + 9 * 3600 * 1000);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }
  /* KST 날짜 기준 남은 일수 — 기기 시간대와 무관하게 같은 D-DAY 를 보여 줍니다. */
  function voteDaysUntil(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!m) return null;
    var k = new Date(Date.now() + 9 * 3600 * 1000);
    var t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    var today = Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate());
    return Math.round((t - today) / 86400000);
  }
  function voteDoneAll() {
    var raw = store.get(VOTE_DONE_KEY, '');
    var obj = null;
    try { obj = raw ? JSON.parse(raw) : null; } catch (e) { obj = null; }
    if (!obj || typeof obj !== 'object' || obj.date !== voteDayKey()) return {};
    if (!obj.ids || typeof obj.ids !== 'object') return {};
    return obj.ids;
  }
  function voteDoneSave(ids) {
    try {
      if (!ids || !Object.keys(ids).length) store.del(VOTE_DONE_KEY);
      else store.set(VOTE_DONE_KEY, JSON.stringify({ date: voteDayKey(), ids: ids }));
    } catch (e) {}
  }
  function voteIsDone(v) { return !!(v && v.id && voteDoneAll()[v.id]); }
  function voteIsDday(v) { return !!v && !voteClosed(v) && !voteNotStarted(v) && voteDaysUntil(v.deadline) === 0; }
  /* v3.45.0 — 같은 체크를 투표 목록·홈 배너·진입 팝업 어디서 눌러도 함께 바뀌도록,
   *  다시 그린 뒤 누른 자리(srcHost) 안의 같은 체크로 포커스를 돌려 줍니다. */
  function voteToggleDone(id, srcHost) {
    if (!id) return;
    var ids = voteDoneAll();
    if (ids[id]) delete ids[id]; else ids[id] = 1;
    voteDoneSave(ids);
    renderVotes();
    renderDdayBanner();
    /* v3.61.0 — 홈 한 줄 통합 안내의 🗳️ 칩(참여 완료 → 차분한 상태)도 같이 갱신 */
    renderGuideBanner();
    var pop = $('#votePop');
    if (pop && !pop.hidden) renderVotePop();
    var host = srcHost || $('#votesHost');
    var again = host ? host.querySelector('[data-vote-done="' + id + '"]') : null;
    if (again && again.focus) { try { again.focus({ preventScroll: true }); } catch (e) { again.focus(); } }
  }
  /* '오늘 마감 · 23:59 KST' — 마감 시각이 적혀 있으면 함께 보여 줍니다. */
  function voteDdayBadge(v) {
    var t = /T(\d{2}:\d{2})/.exec(String(v.deadline || ''));
    var time = (t && t[1] !== '00:00') ? ' · ' + t[1] + ' KST' : '';
    return T('vote.ddayBadge') + time;
  }
  /* 남은 시간: '1시간 45분 남음' · '45분 남음' · '곧 마감' */
  function voteLeftMinutes(v) {
    return Math.max(0, Math.floor((Date.parse(v.deadline) - Date.now()) / 60000));
  }
  function voteLeftText(v) {
    var mins = voteLeftMinutes(v);
    return mins < 1 ? T('vote.ddaySoon')
      : (mins < 60 ? T('vote.ddayLeftM', { m: mins })
        : T('vote.ddayLeftHm', { h: Math.floor(mins / 60), m: mins % 60 }));
  }
  function voteLeftHTML(v) {
    var soon = voteLeftMinutes(v) < 60;
    return '<span class="vote-dday-left' + (soon ? ' is-soon' : '') + '">' +
      '<svg class="vdl-ic" viewBox="0 0 24 24" width="8" height="8" fill="none" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="8.6" stroke="currentColor" stroke-width="2.6"/>' +
      '<path d="M12 7.4V12l3.3 2.1" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>' +
      '<span class="vdl-t">' + esc(voteLeftText(v)) + '</span></span>';
  }
  /* 오늘 마감 투표 — 마감이 가까운 순. 홈 배너·진입 팝업이 같은 목록을 씁니다 (v3.45.0). */
  function voteDdayList() {
    return openVotes().filter(voteIsDday)
      .sort(function (a, b) { return Date.parse(a.deadline) - Date.parse(b.deadline); });
  }
  function voteById(id) {
    return (typeof VOTES !== 'undefined' ? VOTES : []).filter(function (v) { return v.id === id; })[0] || null;
  }
  /* '23:59 KST' — 마감 시각이 00:00 이면 표기하지 않습니다. */
  function voteDeadlineTime(v) {
    var t = /T(\d{2}:\d{2})/.exec(String((v && v.deadline) || ''));
    return (t && t[1] !== '00:00') ? t[1] + ' KST' : '';
  }
  /* 후보에서 괄호 안 본명을 빼 한 줄에 들어가게 — '카나비 (서진혁) · 딜라이트 (유환중)' → '카나비 · 딜라이트' */
  function voteShortWho(v) {
    return String(L(v.candidate) || '').replace(/\s*[（(][^）)]*[）)]/g, '')
      .replace(/\s*·\s*/g, ' · ').trim();
  }
  function voteShortName(v) { return L(v.short) || L(v.title) || L(v.event); }
  /* 배지 옆 체크 + 문구: 아직이면 '참여 완료', 눌러서 완료한 뒤에는 '해제' */
  function voteMarkHTML(v, done) {
    var label = T(done ? 'vote.markUndo' : 'vote.markDone');
    var aria = T(done ? 'vote.markUndoAria' : 'vote.markDoneAria');
    return '<button class="vote-dday-ck' + (done ? ' is-on' : '') + '" type="button" role="checkbox"' +
      ' aria-checked="' + (done ? 'true' : 'false') + '" aria-label="' + esc(aria) + '" title="' + esc(aria) + '"' +
      ' data-vote-done="' + esc(v.id) + '">' +
      '<span class="vck-box" aria-hidden="true"><svg viewBox="0 0 24 24" width="9" height="9" fill="none">' +
      '<path d="M4.6 12.6l4.6 4.6L19.4 6.8" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg></span>' +
      '<span class="vck-txt" aria-hidden="true">' + esc(label) + '</span>' +
    '</button>';
  }
  /* ---------- v3.45.0 홈 한 줄 배너 — 오늘 마감 투표 (MY PICK 바로 아래) ----------
   *  시안(downloads/dk-signal/mockup-vote-dday-home-popup.png) 그대로:
   *  앰버 테두리 + 좌상단 글로우 · 🗳️ 타일 · '오늘 마감 투표' + ⏱ 남은 시간 칩 ·
   *  '명예의 전당 스타즈 · 카나비 · 딜라이트 · 23:59 KST' · 우측 '투표하기 › / ☐ 참여 완료'.
   *  참여 완료를 누르면 앰버를 풀고 민트 체크로 차분해지며 남은 시간 칩이 사라집니다. */
  var DD_CLOCK_SVG = '<svg viewBox="0 0 24 24" width="9" height="9" fill="none" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="8.6" stroke="currentColor" stroke-width="2.6"/>' +
    '<path d="M12 7V12l3.4 2.2" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
  var DD_CHEV_SVG = '<svg viewBox="0 0 24 24" width="9" height="9" fill="none" aria-hidden="true">' +
    '<path d="M9 5.5l6.5 6.5L9 18.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var DD_CHECK_SVG = '<svg viewBox="0 0 24 24" width="9" height="9" fill="none">' +
    '<path d="M4.6 12.6l4.6 4.6L19.4 6.8" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  /* v3.61.0 홈 슬림화 — 홈의 설문·투표·티켓팅은 MY PICK 아래 '한 줄 통합 안내'(#guideBn)로 모였습니다.
   *  예전 한 줄 배너를 다시 쓰려면 이 값을 true 로 바꾸면 됩니다(두 렌더 함수가 그대로 살아 있음). */
  var HOME_LEGACY_BANNERS = false;
  function renderDdayBanner() {
    var host = $('#ddayBn');
    if (!host) return;
    if (!HOME_LEGACY_BANNERS) { host.hidden = true; host.innerHTML = ''; return; }
    var list = voteDdayList();
    if (!list.length || !homeOn('dday')) {
      host.hidden = true;
      host.innerHTML = '';
      return;
    }
    /* 아직 표시 안 한 투표를 먼저 — 모두 표시했으면 그대로 차분한 상태로 남깁니다. */
    var pending = list.filter(function (v) { return !voteIsDone(v); });
    var v = pending[0] || list[0];
    var done = voteIsDone(v);
    var time = voteDeadlineTime(v);
    var who = voteShortWho(v);
    var aria = T(done ? 'vote.markUndoAria' : 'vote.markDoneAria');
    host.hidden = false;
    host.className = 'dd-bn' + (done ? ' is-done' : '');
    host.innerHTML =
      '<div class="dd-in">' +
        '<span class="dd-ic" aria-hidden="true">🗳️</span>' +
        '<div class="dd-tx">' +
          '<div class="dd-l1"><b class="dd-now" id="ddTitle">' + esc(T('vote.ddTitle')) + '</b>' +
            (done ? '' : '<span class="dd-chip">' + DD_CLOCK_SVG +
              '<span class="dd-cd-t">' + esc(voteLeftText(v)) + '</span></span>') +
          '</div>' +
          '<div class="dd-l2">' +
            '<span class="dd-ev">' + esc(voteShortName(v)) + '</span>' +
            (who ? ' · <span class="dd-who">' + esc(who) + '</span>' : '') +
            (time ? ' · <b class="dd-time">' + esc(time) + '</b>' : '') +
          '</div>' +
        '</div>' +
        '<div class="dd-rt">' +
          '<button class="dd-go" type="button" data-dd-go>' + esc(T('vote.ddGo')) + DD_CHEV_SVG + '</button>' +
          '<button class="dd-ck' + (done ? ' is-on' : '') + '" type="button" role="checkbox"' +
            ' aria-checked="' + (done ? 'true' : 'false') + '"' +
            ' aria-label="' + esc(aria) + '" title="' + esc(aria) + '"' +
            ' data-vote-done="' + esc(v.id) + '">' +
            '<span class="dd-box" aria-hidden="true">' + DD_CHECK_SVG + '</span>' +
            '<span class="dd-cktxt" aria-hidden="true">' + esc(T('vote.markDone')) + '</span>' +
          '</button>' +
        '</div>' +
      '</div>';
    if (!host.__ddBound) {
      host.__ddBound = true;
      host.addEventListener('click', function (e) {
        if (!e.target || !e.target.closest) return;
        var ck = e.target.closest('[data-vote-done]');
        if (ck) {
          e.preventDefault();
          e.stopPropagation();
          voteToggleDone(ck.getAttribute('data-vote-done'), host);
          return;
        }
        /* 투표하기 · 배너 본문 → 진행 중인 투표 팝업 */
        if (e.target.closest('[data-dd-go]') || e.target.closest('.dd-in')) {
          e.preventDefault();
          openVotePop();
        }
      });
    }
  }

  /* 카드 목록은 다시 그려지므로, 한 번만 위임 리스너를 붙입니다. */
  function bindVoteDoneHost(host) {
    if (!host || host.__ddayBound) return;
    host.__ddayBound = true;
    host.addEventListener('click', function (e) {
      var el = e.target;
      if (!el || !el.closest) return;
      var btn = el.closest('.vote-dday-ck');
      if (btn) {
        e.preventDefault();
        e.stopPropagation();
        voteToggleDone(btn.getAttribute('data-vote-done'));
        return;
      }
      if (el.closest('.vote-dday-banner')) {
        e.preventDefault();
        var first = host.querySelector('.vote-item.is-dday');
        if (first && first.scrollIntoView) {
          try { first.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (err) { first.scrollIntoView(); }
        }
      }
    });
  }

  /* ---------- 🗳️ b.stage 본선 순위 (서버 /api/config → bstageVote) ----------
   *  b.stage+ 는 로그인 없이도 순위 JSON 을 주지만 앱이 매번 부르지 않도록,
   *  서버가 10분마다 확인해 Redis 에 담아 둔 값을 받아 그립니다.
   *  서버 응답이 없을 때(오프라인)는 마지막으로 확인된 값을 그대로 씁니다. */
  var BSTAGE_FALLBACK = { rank: 1, pct: 97.8, votes: 6844, totalVotes: 6995, updatedAt: '12.11 10:20' };
  function bstageVote() {
    var v = LIVE && LIVE.config && LIVE.config.bstageVote;
    if (!v || !Number(v.rank)) return BSTAGE_FALLBACK;
    return {
      rank: Number(v.rank) || 1,
      pct: Number(v.pct) || 0,
      votes: Number(v.votes) || 0,
      totalVotes: Number(v.totalVotes) || 0,
      updatedAt: String(v.updatedAt || '')
    };
  }
  /* 7,035 처럼 세 자리 쉼표 (기기 로캘과 무관하게 같은 표기) */
  function countText(n) {
    return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function pctText(n) {
    var v = Math.round((Number(n) || 0) * 10) / 10;
    return String(v);
  }
  /* '12.01 19:11 집계 · 10분마다 자동 갱신' — 숫자가 스스로 갱신된다는 것을 함께 알려 줍니다. */
  function voteUpdatedText(time) {
    var t = String(time || bstageVote().updatedAt || '');
    return T('vote.updated', { time: t }) + ' · ' + T('vote.autoEvery');
  }
  /* 순위 바: ★ 1위 · 46.5% · 진행 바 · 10,668표 */
  function voteRankHTML() {
    var b = bstageVote();
    var pct = Math.max(0, Math.min(100, Number(b.pct) || 0));
    return '<span class="vrank">' +
      '<span class="vrank-k"><i aria-hidden="true">★</i>' + esc(T('vote.rank', { n: b.rank })) + '</span>' +
      '<span class="vrank-p">' + esc(pctText(pct)) + '%</span>' +
      '<span class="vrank-bar"><i style="width:' + pct + '%"></i></span>' +
      '<span class="vrank-v"><b>' + esc(countText(b.votes)) + '</b>' + esc(T('vote.votesSuffix')) + '</span>' +
    '</span>';
  }
  /* 참여 방법 칩: [▶ 광고 보고 투표권 받기] b.stage+ 로그인 필요 */
  function voteMethodHTML(v) {
    var m = L(v.method), r = L(v.rule);
    if (!m && !r) return '';
    return '<span class="vmethod">' +
      (m ? '<em><svg class="vm-ic" viewBox="0 0 24 24" width="9" height="9" fill="none" aria-hidden="true">' +
        '<rect x="2.6" y="6.6" width="13.2" height="10.8" rx="2.4" stroke="currentColor" stroke-width="2.2"/>' +
        '<path d="M16.6 12.4 21 9.6v4.8l-4.4-2Z" fill="currentColor"/></svg>' + esc(m) + '</em>' : '') +
      (r ? '<span>' + esc(r) + '</span>' : '') +
    '</span>';
  }
  /* ---------- 🗳️ v3.67.32 — 최애돌셀럽 2026 Heart Choice Awards (도란 · 스매시 2인 동시 후보) ----------
   *  기존 b.stage 순위 바(.vrank) 한 줄을 후보 수만큼(.vrank-duo) 쌓되,
   *  후보 색(--who)은 점·순위칩·득표율·바에만 쓰고 카드 틀은 딮기 시그널 민트를 유지합니다.
   *  순위·득표수는 서버(/api/config → heartChoiceVote)가 10분마다 themepick/212 에서 읽어 내려주고,
   *  서버 값이 없거나 망가졌으면 data.js 의 마지막 확인값을 그대로 씁니다.
   *  바 길이 = 1위 득표수 대비 비율 (15명 중 득표율을 그대로 그리면 너무 짧아집니다). */
  function heartVoteView(v) {
    var cands = (v && v.cands) || [];
    var view = {
      cands: cands,
      totalVotes: Number(v && v.totalVotes) || 0,
      topVotes: Number(v && v.topVotes) || 0,
      updatedAt: String((v && v.updatedAt) || '')
    };
    var srv = LIVE && LIVE.config && LIVE.config.heartChoiceVote;
    if (!srv || !Array.isArray(srv.cands) || !srv.cands.length || !cands.length) return view;
    var byKey = {};
    srv.cands.forEach(function (c) { if (c && c.key) byKey[String(c.key)] = c; });
    var merged = [];
    for (var i = 0; i < cands.length; i++) {
      var c0 = cands[i];
      var s = byKey[String(c0.key)];
      var rank = s ? Number(s.rank) : 0;
      var votes = s ? Number(s.votes) : NaN;
      var pct = s ? Number(s.pct) : NaN;
      if (!s || !isFinite(rank) || rank < 1 || !isFinite(votes) || votes < 0 || !isFinite(pct)) return view;
      merged.push({ key: c0.key, name: c0.name, color: c0.color, rank: Math.round(rank), votes: Math.round(votes), pct: Math.round(pct * 10) / 10 });
    }
    var top = Number(srv.topVotes);
    var tot = Number(srv.totalVotes);
    var second = Number(srv.secondVotes);
    if (isFinite(top) && top > 0) view.topVotes = Math.round(top);
    if (isFinite(tot) && tot > 0) view.totalVotes = Math.round(tot);
    if (isFinite(second) && second > 0) view.secondVotes = Math.round(second);
    if (srv.updatedAt) view.updatedAt = String(srv.updatedAt);
    view.cands = merged;
    return view;
  }
  function heartTopVotes(v, view) {
    var vw = view || heartVoteView(v);
    if (Number(vw.topVotes) > 0) return Number(vw.topVotes);
    var top = 0;
    (vw.cands || []).forEach(function (c) { top = Math.max(top, Number(c.votes) || 0); });
    return top || 1;
  }
  /* v3.67.40 — 1위·2위와의 표 차이 칩 (이름·1위 표수 없이 차이만) */
  function heartGapInfo(c, view) {
    var votes = Number(c && c.votes) || 0;
    var rank = Number(c && c.rank) || 0;
    if (rank === 1) {
      var second = Number(view && view.secondVotes) || 0;
      if (second <= 0) return null;
      var ahead = Math.max(0, votes - second);
      return { dir: ahead > 0 ? 'up' : 'tie', key: ahead > 0 ? 'vote.gapAhead' : 'vote.gapTie', n: ahead };
    }
    var top = Number(view && view.topVotes) || 0;
    if (top <= 0) return null;
    var behind = Math.max(0, top - votes);
    return { dir: behind > 0 ? 'down' : 'tie', key: behind > 0 ? 'vote.gapBehind' : 'vote.gapTie', n: behind };
  }
  function heartGapHTML(c, view) {
    var g = heartGapInfo(c, view);
    if (!g) return '';
    var ic = g.dir === 'up'
      ? '<path d="M12 19V5M6.5 10.5 12 5l5.5 5.5" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'
      : (g.dir === 'down'
        ? '<path d="M12 5v14M6.5 13.5 12 19l5.5-5.5" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'
        : '<path d="M5 12h14M8.5 8.5 5 12l3.5 3.5M15.5 8.5 19 12l-3.5 3.5" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>');
    return '<span class="vgap is-' + g.dir + '">' +
      '<svg class="vgap-ic" viewBox="0 0 24 24" aria-hidden="true">' + ic + '</svg>' +
      '<span class="vgap-t">' + esc(T(g.key, { n: countText(g.n) })) + '</span></span>';
  }
  function heartRowsHTML(v) {
    var view = heartVoteView(v);
    var top = heartTopVotes(v, view);
    return '<span class="vrank-duo">' + (view.cands || []).map(function (c) {
      var pct = Math.max(0, Math.min(100, Number(c.pct) || 0));
      var bar = Math.max(4, Math.min(100, Math.round((Number(c.votes) || 0) / top * 100)));
      return '<span class="vrank-grp is-who" style="--who:' + esc(c.color) + '">' +
        '<span class="vrank is-who" style="--who:' + esc(c.color) + '">' +
          '<span class="vrank-who"><i class="who-dot" aria-hidden="true"></i><b>' + esc(L(c.name)) + '</b></span>' +
          '<span class="vrank-k"><i aria-hidden="true">★</i>' + esc(T('vote.rank', { n: c.rank })) + '</span>' +
          '<span class="vrank-p">' + esc(pctText(pct)) + '%</span>' +
          '<span class="vrank-bar"><i style="width:' + bar + '%"></i></span>' +
          '<span class="vrank-v"><b>' + esc(countText(c.votes)) + '</b>' + esc(T('vote.votesSuffix')) + '</span>' +
        '</span>' +
        heartGapHTML(c, view) +
      '</span>';
    }).join('') + '</span>';
  }
  function heartUpdatedText(v) {
    var view = heartVoteView(v);
    return T('vote.updated', { time: view.updatedAt || '' }) + ' · ' + T('vote.autoEvery');
  }
  /* '12.21 00:00 ~ 12.24 23:59' — 시작이 00:00이어도 시각을 그대로 적습니다. */
  function heartDateTime(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(iso || ''));
    if (!m) return '';
    var l = lang();
    var d = l === 'en' ? (m[2] + '/' + m[3])
      : ((l === 'vi' || l === 'th' || l === 'id' || l === 'es' || l === 'pt') ? (m[3] + '/' + m[2]) : (m[2] + '.' + m[3]));
    return d + ' ' + m[4] + ':' + m[5];
  }
  function heartPeriodText(v) {
    return T('votePop.period', { start: heartDateTime(v.start), end: heartDateTime(v.deadline) });
  }
  /* '3일 23시간 남음' — 4일짜리 투표라 시간 대신 일·시간으로 셉니다. */
  function heartLeftMinutes(v) {
    return Math.max(0, Math.floor((Date.parse(v.deadline) - Date.now()) / 60000));
  }
  function heartLeftText(v) {
    var mins = heartLeftMinutes(v);
    if (mins < 60) return mins < 1 ? T('vote.ddaySoon') : T('vote.ddayLeftM', { m: mins });
    var d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
    if (d > 0) return T('vote.ddayLeftDH', { d: d, h: h });
    return T('vote.ddayLeftHm', { h: h, m: m });
  }
  function heartLeftHTML(v) {
    return '<span class="vote-dday-left' + (heartLeftMinutes(v) < 60 ? ' is-soon' : '') + '">' +
      '<svg class="vdl-ic" viewBox="0 0 24 24" width="8" height="8" fill="none" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="8.6" stroke="currentColor" stroke-width="2.6"/>' +
      '<path d="M12 7.4V12l3.3 2.1" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>' +
      '<span class="vdl-t">' + esc(heartLeftText(v)) + '</span></span>';
  }
  function heartMethodHTML(v) {
    var m = L(v.method), r = L(v.rule);
    return '<span class="vmethod is-heart">' +
      (m ? '<em><svg class="vm-ic" viewBox="0 0 24 24" width="9" height="9" fill="none" aria-hidden="true">' +
        '<path d="M4 9.6h16v9.2a1.2 1.2 0 0 1-1.2 1.2H5.2A1.2 1.2 0 0 1 4 18.8V9.6Z" stroke="currentColor" stroke-width="2"/>' +
        '<path d="M3 6.4h18v3.2H3zM12 6.4v13.6M12 6.4C10.4 3.2 6.6 3 6.6 5.4c0 1.4 1.8 1 5.4 1ZM12 6.4c1.6-3.2 5.4-3.4 5.4-1 0 1.4-1.8 1-5.4 1Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>' + esc(m) + '</em>' : '') +
      (r ? '<span>' + esc(r) + '</span>' : '') +
    '</span>';
  }
  function heartCheckHTML(v, done) {
    var aria = T(done ? 'vote.markUndoAria' : 'vote.markDoneAria');
    return '<button class="hbn-ck' + (done ? ' is-on' : '') + '" type="button" role="checkbox"' +
      ' aria-checked="' + (done ? 'true' : 'false') + '" aria-label="' + esc(aria) + '" title="' + esc(aria) + '"' +
      ' data-vote-done="' + esc(v.id) + '">' +
      '<span class="hbn-box" aria-hidden="true">' + DD_CHECK_SVG + '</span>' +
      '<span class="hbn-cktxt" aria-hidden="true">' + esc(T(done ? 'vote.markUndo' : 'vote.markDone')) + '</span>' +
    '</button>';
  }
  /* 홈 · 투표 배너 (기존 voteBstageCardHTML 골격 그대로 + 후보 2인 순위 바) */
  function voteHeartBannerHTML(v) {
    var dd = voteDaysUntil(v.deadline);
    var done = voteIsDone(v);
    return '<article class="hm-ev is-vote is-bstage is-heart' + (done ? ' is-done' : '') + '">' +
      '<div class="hm-ev-top">' +
        '<span class="hm-ev-k">🗳️ ' + esc(L(v.event)) + '</span>' +
        '<span class="vp-new">' + esc(T('vote.new')) + '</span>' +
        '<span class="hm-ev-d">' + esc(dd == null ? '' : ddayText(dd)) + '</span>' +
      '</div>' +
      '<div class="hbn-title">' +
        '<b class="hm-ev-t">' + esc(L(v.title)) + '</b>' +
        heartCheckHTML(v, done) +
      '</div>' +
      '<span class="vcard-cand">' + (v.dk ? '<em class="vote-dk">DK</em>' : '') +
        '<b>' + esc(L(v.candidate)) + '</b>' +
        (L(v.candidateNote) ? '<span>' + esc(L(v.candidateNote)) + '</span>' : '') + '</span>' +
      heartRowsHTML(v) +
      '<span class="vcard-meta">' + esc(heartPeriodText(v)) + ' <i>· ' + esc(heartUpdatedText(v)) + '</i></span>' +
      heartMethodHTML(v) +
      '<a class="vgo" href="' + esc(v.url) + '" target="_blank" rel="noopener">' + esc(T('vote.cta')) + '</a>' +
      '<span class="vp-dest">' + esc(L(v.dest) || '') + '</span>' +
    '</article>';
  }
  /* 홈에서 가장 먼저 보이는 투표 배너 — 한 줄 안내(#guideBn) 바로 아래.
   *  최애돌셀럽(heart) 투표가 진행 중일 때만 나타납니다(12.21 00:00 자동 노출). */
  function renderHeartVoteBanner() {
    var host = $('#heartVoteBn');
    if (!host) {
      var gd = $('#guideBn');
      if (!gd) return;
      host = document.createElement('section');
      host.id = 'heartVoteBn';
      host.className = 'hbn';
      host.style.order = '3';
      gd.parentNode.insertBefore(host, gd.nextSibling);
      host.addEventListener('click', function (e) {
        if (!e.target || !e.target.closest) return;
        var ck = e.target.closest('[data-vote-done]');
        if (ck) { e.preventDefault(); e.stopPropagation(); voteToggleDone(ck.getAttribute('data-vote-done'), host); }
      });
    }
    var v = openVotes().filter(function (x) { return !!x.heart; })[0];
    if (!v) { host.hidden = true; host.innerHTML = ''; return; }
    host.hidden = false;
    host.innerHTML = voteHeartBannerHTML(v);
  }
  /* '12.01 10:00' — 언어별 표기는 votePopMd 와 같게 맞춥니다. */
  function voteDateTime(iso, withTime) {
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(String(iso || ''));
    if (!m) return '';
    var l = lang();
    var date;
    if (l === 'vi' || l === 'th' || l === 'id' || l === 'es' || l === 'pt') date = m[3] + '/' + m[2];
    else if (l === 'en') date = m[2] + '/' + m[3];
    else date = m[2] + '.' + m[3];
    return (withTime && m[4] && m[4] !== '00') ? date + ' ' + m[4] + ':' + m[5] : date;
  }
  function votePeriodText(v) {
    var start = voteDateTime(v.start, v.timed) || voteDateTime(v.deadline, false);
    var end = voteDateTime(v.deadline, v.timed);
    return T('votePop.period', { start: start, end: end });
  }
  /* 마감 시각까지 항상 보이는 기간: '11.23 ~ 12.04 23:59' */
  function votePeriodFullText(v) {
    var start = voteDateTime(v.start, false) || voteDateTime(v.deadline, false);
    return T('votePop.period', { start: start, end: voteDateTime(v.deadline, true) });
  }
  function voteMd(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v.deadline || ''));
    if (!m) return '';
    var l = lang();
    if (l === 'vi' || l === 'th' || l === 'id' || l === 'es' || l === 'pt') return m[3] + '/' + m[2];
    if (l === 'en') return m[2] + '/' + m[3];
    return m[2] + '.' + m[3];
  }
  function voteDeadlineText(v) {
    var t = /T(\d{2}:\d{2})/.exec(String(v.deadline || ''));
    var md = voteMd(v);
    if (!md) return '';
    return T('vote.deadline', { md: md, time: t ? t[1] : '' });
  }
  function voteItemHTML(v, closed) {
    /* 오늘 마감이면 앰버 강조 + 카운트다운 + 배지 옆 '참여 완료' 체크, 완료하면 민트로 차분하게 */
    var done = !closed && voteIsDone(v);
    var dday = !closed && !done && voteIsDday(v);
    var dd = closed ? T('vote.closed')
      : (dday ? voteDdayBadge(v)
        : (done ? T('vote.doneBadge') : (T('vote.ongoing') + ' ' + ddayText(voteDaysUntil(v.deadline)))));
    var rule = [L(v.method), L(v.rule)].filter(function (s) { return !!s; }).join(' · ');
    var daily = !closed && !!v.daily;
    var rank = (!closed && (v.bstage || v.heart)) ? (v.heart ? heartRowsHTML(v) : voteRankHTML()) : '';
    var badgeCls = 'vote-badge' + (closed ? ' is-closed' : '') + (dday ? ' is-dday' : '') + (done ? ' is-done' : '');
    return '<li class="vote-item ' + (closed ? 'is-closed' : 'is-open') + (v.bstage ? ' is-bstage' : '') +
        (v.heart ? ' is-heart' : '') + (daily ? ' is-daily' : '') +
        (dday ? ' is-dday' : '') + (done ? ' is-ddone' : '') + '">' +
      '<a class="vote-link" href="' + esc(v.url) + '" target="_blank" rel="noopener">' +
        '<span class="vote-top"><span class="vote-event">' + esc(L(v.event)) + '</span>' +
          (v.pinned && !closed ? '<span class="vp-new">' + esc(T('vote.new')) + '</span>' : '') +
          '<span class="' + badgeCls + '">' + esc(dd) + '</span></span>' +
        '<span class="vote-name">' + esc(L(v.title)) + '</span>' +
        '<span class="vote-cand">' + (v.dk ? '<em class="vote-dk">DK</em>' : '') + esc(L(v.candidate)) +
          '<i class="vote-cand-note">' + esc(L(v.candidateNote)) + '</i></span>' +
        rank +
        (rule ? '<span class="vote-rule">' + esc(rule) + '</span>' : '') +
        '<span class="vote-foot">' +
          (dday ? voteLeftHTML(v) + '<span class="vote-dday-dot">·</span>' : '') +
          '<span class="vote-when">' + esc(v.heart ? heartPeriodText(v) : (v.bstage ? votePeriodText(v) : voteDeadlineText(v))) +
          (rank ? ' <i>· ' + esc(v.heart ? heartUpdatedText(v) : voteUpdatedText()) + '</i>' : '') + '</span>' +
          '<span class="vote-go">' + esc(T(closed ? 'vote.closedCta' : 'vote.cta')) + '</span></span>' +
      '</a>' +
      ((dday || done || daily) ? voteMarkHTML(v, done) : '') +
    '</li>';
  }
  /* 🗳️ 투표 보기 한 곳에 진행 중·마감 투표를 그립니다. */
  function renderVotes() {
    var hosts = ['#votesHost'].map(function (sel) { return $(sel); }).filter(Boolean);
    if (!hosts.length) return;
    var all = (typeof VOTES !== 'undefined' ? VOTES : []).filter(function (v) { return !voteNotStarted(v); });
    var open = openVotes();
    var shut = all.filter(voteClosed).sort(function (a, b) { return Date.parse(b.deadline) - Date.parse(a.deadline); });
    /* 오늘 마감인데 아직 '참여 완료'로 표시하지 않은 투표가 있을 때만 한 줄 배너 */
    var pending = open.filter(function (v) { return voteIsDday(v) && !voteIsDone(v); });
    var banner = pending.length
      ? '<button type="button" class="vote-dday-banner">' +
          '<span class="vdb-ic" aria-hidden="true">' +
            '<svg viewBox="0 0 24 24" width="10" height="10" fill="none">' +
            '<circle cx="12" cy="12" r="8.6" stroke="currentColor" stroke-width="2.3"/>' +
            '<path d="M12 7.4V12l3.3 2.1" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/></svg>' +
          '</span>' +
          '<span class="vdb-txt">' + esc(T('vote.banner', { n: pending.length })) + '</span>' +
          '<b class="vdb-go">' + esc(T('vote.bannerGo')) + '</b>' +
        '</button>'
      : '';
    var html = banner + '<div class="vote-sec">' +
      '<div class="vote-head"><b>' + esc(T('vote.ongoing')) + '</b><em>' + open.length + '</em>' +
        (open.length ? '<span>' + esc(T('vote.ongoingSub')) + '</span>' : '') + '</div>' +
      (open.length ? '<ul class="vote-list">' + open.map(function (v) { return voteItemHTML(v, false); }).join('') + '</ul>'
                   : '<p class="vote-empty">' + esc(T('vote.empty')) + '</p>') +
      '</div>';
    if (shut.length) {
      html += '<div class="vote-sec is-shut">' +
        '<div class="vote-head"><b>' + esc(T('vote.closedHead')) + '</b><em>' + shut.length + '</em></div>' +
        '<ul class="vote-list">' + shut.map(function (v) { return voteItemHTML(v, true); }).join('') + '</ul></div>';
    }
    html += '<p class="vote-note">' + esc(T('vote.note')) + '</p>';
    hosts.forEach(function (host) { host.innerHTML = html; bindVoteDoneHost(host); });
    ['#voteCountBadge', '#vsVoteCount'].forEach(function (sel) {
      var badge = $(sel);
      if (!badge) return;
      badge.hidden = !open.length;
      badge.textContent = open.length;
      badge.setAttribute('aria-label', T('vote.hubAria', { n: open.length }));
    });
  }
  /* D-DAY 카운트다운과 자정 넘김(진행 중 → 마감됨 · 참여 완료 초기화)을 1분마다 다시 그립니다.
   * v3.45.0 — 캘린더 투표 목록 · 홈 한 줄 배너 · 진입 팝업 세 곳을 같은 주기로 맞춥니다.
   *  배너·팝업은 글자만 바꾸고(포커스·스크롤 유지), 상태가 바뀔 때만 다시 그립니다. */
  function voteMinuteTick() {
    /* ① 캘린더 > 투표 목록 — 화면에 보이고 D-DAY 표시가 있을 때만 */
    var host = $('#votesHost');
    if (host && host.offsetParent) {
      var shown = host.querySelector('.vote-dday-banner, .vote-item.is-dday, .vote-item.is-ddone, .vote-dday-left');
      if (shown || openVotes().some(voteIsDday)) renderVotes();
    }
    /* ② 홈 한 줄 배너 */
    var bn = $('#ddayBn');
    if (bn && !bn.hidden) {
      var list = voteDdayList();
      var lead = list.filter(function (v) { return !voteIsDone(v); })[0] || list[0];
      var ck = bn.querySelector('[data-vote-done]');
      if (!lead || !ck || ck.getAttribute('data-vote-done') !== lead.id) renderDdayBanner();
      else {
        var t = bn.querySelector('.dd-cd-t');
        if (t) t.textContent = voteLeftText(lead);
      }
    }
    /* ②-1 v3.61.0 홈 한 줄 통합 안내의 🗳️ 칩 남은 시간도 같은 주기로 */
    var gd = $('#guideBn');
    if (gd && !gd.hidden) renderGuideBanner();
    /* ③ 진입 투표 팝업 */
    var pop = $('#votePop');
    if (pop && !pop.hidden) {
      var stale = false;
      $$('#votePopList .vp-item').forEach(function (li) {
        var v = voteById(li.getAttribute('data-vote-id'));
        if (!v) return;
        var isDd = voteIsDday(v), isDone = voteIsDone(v);
        if (li.classList.contains('is-dd') !== (isDd && !isDone) ||
            li.classList.contains('is-dd-done') !== (isDd && isDone)) { stale = true; return; }
        var t = li.querySelector('.vdl-t');
        if (t) t.textContent = v.heart ? heartLeftText(v) : voteLeftText(v);
      });
      if (stale) renderVotePop();
    }
  }
  setInterval(function () {
    if (document.hidden) return;
    voteMinuteTick();
  }, 60000);

  /* ---------- 📅 월간 캘린더 (일정&투표 탭) ----------
   *  기념일은 PLAYERS 의 birthday·debut 에서 그 해 기준으로 계산하고,
   *  경기는 MATCH_LOG + /api/official(다음·최근), 투표는 VOTES(시작일~마감일),
   *  방송은 EVENTS(시상식) · CAL_EXTRA · SOOP 방송국 공지에서 모읍니다. */
  var OFFICIAL_VIEW_KEY = 'dk.signal.officialView';
  /* 보기는 리스트 · 캘린더 · 투표 세 가지입니다. */
  function officialViewName(v) { return v === 'list' || v === 'votes' ? v : 'calendar'; }
  var calState = {
    view: officialViewName(store.get(OFFICIAL_VIEW_KEY, 'calendar')),
    year: null, month: null, sel: null, cat: 'all'
  };
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function dateOf(value) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
  }
  function sameDay(a, b) {
    return !!a && !!b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }
  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function calMd(d) {
    if (lang() === 'ko') return pad2(d.getMonth() + 1) + '.' + pad2(d.getDate());
    return window.I18N.shortDate(d);
  }
  function bornLabel(iso) {
    var d = dateOf(iso);
    if (!d) return '';
    var y = d.getFullYear(), mo = d.getMonth() + 1, da = d.getDate();
    if (lang() === 'ko') return y + '년 ' + mo + '월 ' + da + '일';
    if (lang() === 'ja' || lang() === 'zh' || lang() === 'tw') return y + '年' + mo + '月' + da + '日';
    if (lang() === 'vi') return da + '/' + mo + '/' + y;
    return window.I18N.shortDate(d) + ', ' + y;
  }
  function calPlayer(key) {
    for (var i = 0; i < PLAYERS.length; i++) if (PLAYERS[i].key === key) return PLAYERS[i];
    return null;
  }
  function soopOf(p) {
    var st = (p && p.streams) || [];
    for (var i = 0; i < st.length; i++) if (st[i].platform === 'soop') return st[i];
    return null;
  }

  /* 선수 SOOP 공지: data.js 기본값 + /api/notices 가 준 최신 공지 (제목_no 가 큰 쪽) */
  function calNotices() {
    var out = [];
    function merge(item) {
      for (var i = 0; i < out.length; i++) {
        if (out[i].player !== item.player) continue;
        var prev = out[i];
        if (Number(item.titleNo) === Number(prev.titleNo) && prev.title) {
          /* 같은 공지면 번역해 둔 제목(data.js)을 그대로 살립니다.
           * 다만 방송 시간은 원문 제목에만 있으므로 titleName 은 새 값으로 채웁니다. */
          prev.posted = item.posted || prev.posted;
          prev.url = item.url || prev.url;
          if (item.titleName) prev.titleName = item.titleName;
          /* 제목에서 읽은 방송 날짜가 있으면 그 날짜로 (오래된 스냅샷 날짜에 묶이지 않게) */
          if (item.date) prev.date = item.date;
          /* v3.55.0 — 화면 언어로 옮긴 제목이 오면 함께 바꿉니다(다른 언어 값은 지움). */
          prev.titleTr = (item.trLang && item.trLang === lang()) ? item.titleTr : '';
          prev.trLang = prev.titleTr ? item.trLang : '';
          /* 본문에서 읽은 방송 예정 날짜(/api/notices 의 schedules)도 최신 값으로 */
          if (item.schedules && item.schedules.length) prev.schedules = item.schedules;
          return;
        }
        if (Number(item.titleNo || 0) >= Number(prev.titleNo || 0)) out[i] = item;
        return;
      }
      out.push(item);
    }
    (typeof SOOP_NOTICES !== 'undefined' ? SOOP_NOTICES : []).forEach(function (n) {
      merge({ player: n.player, titleNo: n.titleNo, posted: n.posted, date: n.date || n.posted,
        title: n.title, titleName: '', url: n.url, schedules: n.schedules || [] });
    });
    (LIVE.notices || []).forEach(function (n) {
      var p = calPlayer(n.player);
      if (!p) return;
      var name = n.titleName || '';
      var sch = (n.schedules && n.schedules.length) ? n.schedules : [];
      var m = /(\d{1,2})\s*월\s*(\d{1,2})\s*일/.exec(name);
      var day = (m && n.posted) ? n.posted.slice(0, 4) + '-' + pad2(m[1]) + '-' + pad2(m[2]) : (n.posted || '');
      /* 본문에 방송 예정 날짜가 적혀 있으면 작성일 대신 그 날짜부터 (12/3 공지 → 12/4·12/6) */
      if (sch.length && sch[0].date) day = sch[0].date;
      merge({ player: n.player, titleNo: n.titleNo, posted: n.posted, date: day,
        title: null, titleName: name, titleTr: n.titleTr || '', trLang: n.trLang || '', url: n.url, schedules: sch });
    });
    return out;
  }

  /* ---------- SOOP 방송 공지 짧은 표기 ----------
   * 공지 제목에 방송 시간이 있으면 `쇼메이커 19시 방송`, 없으면 `쇼메이커 방송 공지`.
   * 19시 · 저녁 7시 · 오후 8시 · 20:00 · 19시 30분 같은 표기를 읽습니다. */
  function noticeTime(text) {
    var s = String(text || '');
    if (!s) return null;
    var m;
    m = /(오전|오후|아침|점심|저녁|밤|새벽)\s*(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분)?/.exec(s);
    if (m) {
      var h1 = Number(m[2]); var mi1 = Number(m[3] || 0);
      if (h1 > 12) return null;
      if ((m[1] === '오후' || m[1] === '저녁' || m[1] === '밤') && h1 < 12) h1 += 12;
      if ((m[1] === '오전' || m[1] === '새벽') && h1 === 12) h1 = 0;
      if (h1 > 23 || mi1 > 59) return null;
      return { h: h1, m: mi1 };
    }
    m = /(?:^|[^\d])(\d{1,2})\s*[:：]\s*(\d{2})(?:[^\d]|$)/.exec(s);
    if (m) {
      var h2 = Number(m[1]); var mi2 = Number(m[2]);
      if (h2 <= 23 && mi2 <= 59) return { h: h2, m: mi2 };
    }
    m = /(?:^|[^\d])(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분)?/.exec(s);
    if (m) {
      var h3 = Number(m[1]); var mi3 = Number(m[2] || 0);
      if (h3 <= 23 && mi3 <= 59) return { h: h3, m: mi3 };
    }
    return null;
  }

  function noticeTimeText(t) {
    var l = lang();
    var mm = t.m || 0;
    if (l === 'ko') return t.h + '시' + (mm ? ' ' + mm + '분' : '');
    if (l === 'ja') return t.h + '時' + (mm ? mm + '分' : '');
    if (l === 'zh') return t.h + '点' + (mm ? mm + '分' : '');
    if (l === 'tw') return t.h + '點' + (mm ? mm + '分' : '');
    return pad(t.h) + ':' + pad(mm);
  }

  /* 공지 본문에서 읽은 방송 예정 날짜 — 없으면 null (제목·작성일 기준 기존 동작) */
  function castSchedules(n) {
    return (n && n.schedules && n.schedules.length) ? n.schedules : null;
  }
  function castDaySchedule(n, dayKey) {
    var list = castSchedules(n);
    if (!list || !dayKey) return null;
    for (var i = 0; i < list.length; i++) if (list[i].date === dayKey) return list[i];
    return null;
  }

  /* 공지 제목에서 방송 시간만 뽑아 둡니다(목록·팝업용과 칸용 문구가 함께 씁니다). */
  function castNoticeTime(n) {
    var cands = [n.titleName];
    if (n.title) {
      if (typeof n.title === 'string') cands.push(n.title);
      else { cands.push(n.title.ko); cands.push(L(n.title)); }
    }
    for (var i = 0; i < cands.length; i++) {
      var t = noticeTime(cands[i]);
      if (t) return t;
    }
    return null;
  }

  /* 그날의 방송 시간 — 본문에서 읽은 일정이 있는 날이면 그 시간('05:00' · '22:00'),
   * 아니면 제목에서 읽어 기존 표기('19시')로. */
  function castDayTimeText(n, dayKey) {
    var s = dayKey ? castDaySchedule(n, dayKey) : null;
    if (s && s.time) return String(s.time);
    var t = castNoticeTime(n);
    return t ? noticeTimeText(t) : '';
  }

  /* 일정 줄의 부제 — 본문 발췌(summary)에서 제목에 이미 쓴 시간("05:00 ")은 덜어 냅니다. */
  function castScheduleSub(s, handle) {
    /* v3.55.0 — 본문 발췌는 한국어 원문이라, 서버가 옮긴 summaryTr 이 있으면 그걸 씁니다. */
    var text = String((s && (s.summaryTr || s.summary)) || '').trim();
    var m = /^(\d{1,2})[:：](\d{2})\s+/.exec(text);
    if (m && s && s.time) {
      var parts = String(s.time).split(':');
      if (Number(m[1]) === Number(parts[0]) && Number(m[2]) === Number(parts[1])) text = text.slice(m[0].length);
    }
    return text || T('cal.castSub', { handle: handle });
  }

  /* 목록·팝업: '쇼메이커 19시 방송' / '쇼메이커 방송 공지' */
  function castNoticeLabel(p, n, dayKey) {
    var name = pName(p);
    var time = castDayTimeText(n, dayKey);
    if (!time) return T('cal.castNotice', { name: name });
    return T('cal.castAt', { name: name, time: time });
  }

  /* 달력 칸(좁은 배지): 이름이 길면 낱말 경계에서 줄이 바뀌게 <wbr> 를 넣습니다. */
  function castNoticeBarHTML(p, n, dayKey) {
    var name = barNameHTML(pBarName(p));
    var time = castDayTimeText(n, dayKey);
    if (!time) return T('cal.castBarNotice', { name: name + '<br>' });
    /* 좁은 칸에서는 이름과 시간을 각각 한 줄로 두어 두 줄 안에 들어가게 합니다. */
    return T('cal.castBarAt', { name: name + '<br>', time: time });
  }

  /* 투표는 같은 대회·같은 기간을 한 묶음으로 보여줍니다 (인기상·신인상 → 하이원 본선 투표). */
  function calVoteGroups() {
    var groups = {};
    (typeof VOTES !== 'undefined' ? VOTES : []).forEach(function (v) {
      if (voteNotStarted(v)) return;
      var end = dateOf(v.deadline);
      if (!end) return;
      var start = dateOf(v.start) || end;
      var key = L(v.event) + '|' + ymd(start) + '|' + ymd(end);
      var g = groups[key];
      if (!g) g = groups[key] = { event: v.event, start: start, end: end, items: [], url: v.url, label: v.calLabel || v.event };
      g.items.push(v);
      if (!g.label && v.calLabel) g.label = v.calLabel;
    });
    return Object.keys(groups).map(function (k) { return groups[k]; });
  }

  var calCache = { year: null, lang: null, list: null };
  function invalidateCalendar() { calCache.year = null; calCache.lang = null; calCache.list = null; }

  function calEvents(year) {
    /* 언어가 바뀌면 제목·부제를 다시 만들어야 합니다. */
    if (calCache.year === year && calCache.lang === lang() && calCache.list) return calCache.list;
    var list = [];
    function push(ev) {
      var s = dateOf(ev.start), e = dateOf(ev.end || ev.start);
      if (!s || !e) return;
      ev.startDate = s; ev.endDate = e;
      ev.start = ymd(s); ev.end = ymd(e);
      list.push(ev);
    }

    /* 1) 기념일 — 생일·데뷔일 */
    PLAYERS.forEach(function (p) {
      var b = dateOf(p.birthday);
      if (b) push({
        cat: 'anniv', start: ymd(new Date(year, b.getMonth(), b.getDate())), end: ymd(new Date(year, b.getMonth(), b.getDate())),
        bar: '🎂 ' + pName(p),
        title: T('cal.birthdayTitle', { name: pName(p) }) + ' 🎂',
        sub: T('cal.birthdaySub', { real: pReal(p), date: bornLabel(p.birthday) }),
        emoji: '🎂'
      });
      var db = dateOf(p.debut);
      if (!db || year < db.getFullYear()) return;
      var n = year - db.getFullYear();
      var dd = new Date(year, db.getMonth(), db.getDate());
      push({
        cat: 'anniv', start: ymd(dd), end: ymd(dd),
        /* 칸이 좁아 배지는 '🎉 이름'으로만, 전체 문구('데뷔 N주년')는 목록·팝업 제목에 있습니다. */
        bar: '🎉 ' + pBarName(p),
        barHtml: '🎉 ' + barNameHTML(pBarName(p)),
        title: T('cal.debutTitle', { name: pName(p), n: n }) + ' 🎉',
        sub: T('cal.debutSub', { real: pReal(p), note: L(p.debutNote) }),
        emoji: '🎉'
      });
    });

    /* 2) 경기 — 저장된 2026 월즈 기록 + 서버 공식 일정 */
    (typeof MATCH_LOG !== 'undefined' ? MATCH_LOG : []).forEach(function (g) {
      /* 같은 날짜의 공식 일정(getSchedule) 경기가 있으면 그 id 를 붙여
       * 캘린더에서 '밴픽 보기'로 경기로그 공식 경기에 바로 갈 수 있게 합니다. */
      var omHit = null;
      var offNow = LIVE.official;
      if (offNow && offNow.ok && Array.isArray(offNow.recent)) {
        omHit = offNow.recent.filter(function (r) {
          return r.startIso && String(r.startIso).slice(0, 10) === String(g.date).slice(0, 10);
        })[0] || null;
      }
      push({
        cat: 'match', start: g.date, end: g.date,
        bar: g.opp + ' ' + g.score.replace(/\s*:\s*/, ':') + (g.win ? ' W' : ' L'),
        title: L(g.league) + ' ' + L(g.round) + ' · DK ' + g.score + ' ' + g.opp,
        sub: T(g.win ? 'cal.gameWin' : 'cal.gameLoss', { opp: g.opp, score: g.score }),
        url: g.url, action: 'cal.matchLink', matchId: omHit ? omHit.id : ''
      });
    });
    var off = LIVE.official;
    var seen = {};
    list.forEach(function (ev) { if (ev.cat === 'match') seen[ev.start] = true; });
    if (off && off.ok && off.next && off.next.startIso) {
      var nd = dateOf(off.next.startIso);
      if (nd) {
        var oppN = (off.next.opponent && (off.next.opponent.code || off.next.opponent.name)) || 'TBD';
        push({
          cat: 'match', start: ymd(nd), end: ymd(nd),
          bar: 'DK vs ' + oppN,
          title: 'DK vs ' + oppN,
          sub: [leagueName(off.next.league), blockText(off.next.block), off.next.time].filter(Boolean).join(' · '),
          url: 'https://lolesports.com/ko-KR/schedule', action: 'cal.matchLink', matchId: off.next.id
        });
        seen[ymd(nd)] = true;
      }
    }
    if (off && off.ok && Array.isArray(off.recent)) {
      off.recent.forEach(function (g) {
        var d = dateOf(g.startIso);
        if (!d || seen[ymd(d)]) return;
        var opp = (g.opponent && (g.opponent.code || g.opponent.name)) || '';
        push({
          cat: 'match', start: ymd(d), end: ymd(d),
          bar: opp + ' ' + String(g.score || '').replace(/\s*:\s*/, ':'),
          title: (leagueName(g.league) || 'LCK') + ' ' + (blockText(g.block) || '') + ' · DK ' + (g.score || '') + ' ' + opp,
          sub: g.win === true ? T('cal.gameWin', { opp: opp, score: g.score || '' })
            : (g.win === false ? T('cal.gameLoss', { opp: opp, score: g.score || '' }) : ''),
          url: 'https://lolesports.com/ko-KR/schedule', action: 'cal.matchLink', matchId: g.id
        });
        seen[ymd(d)] = true;
      });
    }

    /* 3) 투표 — 시작일 ~ 마감일 */
    calVoteGroups().forEach(function (g) {
      var closed = Date.now() > Date.parse(String(g.items[0].deadline));
      var first = g.items[0];
      var last = new Date(g.end.getFullYear(), g.end.getMonth(), g.end.getDate(), 23, 59);
      var dd = Math.round((startOfDay(last) - startOfDay(new Date())) / 86400000);
      push({
        cat: 'vote', start: ymd(g.start), end: ymd(g.end),
        bar: L(first.calLabel) || T('cal.voteBar'),
        title: L(first.calTitle) || T('cal.voteTitle', { event: L(g.event) }),
        sub: L(first.calSub) || (sameDay(g.start, g.end)
          ? T('cal.voteSame', { md: voteMd(first) })
          : T('cal.voteRange', { from: calMd(g.start), to: calMd(g.end) })),
        url: g.url, action: 'vote.cta',
        closed: closed, dday: closed ? null : dd,
        voteShort: L(first.short) || '', voteEvent: L(g.event),
        voteTime: (function () { var t = /T(\d{2}:\d{2})/.exec(String(first.deadline || '')); return t ? t[1] : ''; })()
      });
    });

    /* 4) 팬 서포트 — 진행 중인 서포트마다 모금 기간 배지 + (있는 경우) 드랍 전달 예정일.
     *    두 서포트가 같은 날 겹치면 캘린더가 lane 을 늘려 두 줄로 나란히 그립니다. */
    (typeof SUPPORTS !== 'undefined' ? SUPPORTS : []).forEach(function (supData) {
      var supStart = dateOf(supData.fund.start), supEnd = dateOf(supData.fund.end);
      if (supStart && supEnd && year >= supStart.getFullYear() && year <= supEnd.getFullYear()) {
        push({
          cat: 'support', start: supData.fund.start, end: supData.fund.end,
          bar: '🎁 ' + L(supData.short),
          title: L(supData.name) + ' (' + L(supData.host) + ')',
          sub: T('sup.homeSub', { msg: supMd(supData.messagebook.end), fund: supMd(supData.fund.end) }),
          url: supData.url, action: 'sup.ctaX', support: supData.id
        });
      }
      var supDeliver = dateOf(supData.deliver && supData.deliver.date);
      if (supDeliver && year === supDeliver.getFullYear()) {
        push({
          cat: 'support', start: supData.deliver.date, end: supData.deliver.date,
          bar: '🎁 ' + L(supData.short) + ' ' + T('sup.deliverLabel'),
          title: L(supData.name) + ' · ' + T('sup.deliverLabel'),
          sub: L(supData.deliver.note) || T('sup.deliverNote'),
          url: supData.url, action: 'sup.ctaX', support: supData.id
        });
      }
    });

    /* 5) 방송 — 시상식 일정 + SOOP 방송국 공지 */
    (typeof EVENTS !== 'undefined' ? EVENTS : []).forEach(function (ev) {
      if (ev.kind !== 'awards') return;
      push({ cat: 'cast', start: ev.date, end: ev.date, bar: L(ev.title),
        title: L(ev.title), sub: L(ev.sub), url: ev.url, action: 'cal.noticeLink' });
    });
    (typeof CAL_EXTRA !== 'undefined' ? CAL_EXTRA : []).forEach(function (ev) {
      push({ cat: 'cast', start: ev.date, end: ev.date, bar: L(ev.title),
        title: L(ev.title), sub: L(ev.sub), url: ev.url, action: 'cal.noticeLink' });
    });
    calNotices().forEach(function (n) {
      var p = calPlayer(n.player);
      if (!p || !n.date) return;
      var st = soopOf(p);
      var handle = (st && st.handle) || n.soop;
      var sch = castSchedules(n);
      if (sch) {
        /* 본문에 방송 예정 날짜가 적힌 공지 — 그 날짜마다 따로 걸고, 글 쓴 날에는 걸지 않습니다.
         * (12/3 에 올린 "12월 4일·12월 6일" 공지가 12/3 방송으로 뜨던 것을 바로잡음) */
        sch.forEach(function (s) {
          if (!s || !s.date) return;
          var label = castNoticeLabel(p, n, s.date);
          push({ cat: 'cast', start: s.date, end: s.date,
            bar: label, barHtml: castNoticeBarHTML(p, n, s.date), title: label,
            sub: castScheduleSub(s, handle),
            url: n.url, action: 'cal.noticeLink' });
        });
        return;
      }
      var label = castNoticeLabel(p, n);
      push({ cat: 'cast', start: n.date, end: n.date,
        bar: label, barHtml: castNoticeBarHTML(p, n), title: label,
        sub: T('cal.castSub', { handle: handle }),
        url: n.url, action: 'cal.noticeLink' });
    });

    list.sort(function (a, b) {
      if (a.start !== b.start) return a.start < b.start ? -1 : 1;
      return a.cat < b.cat ? -1 : (a.cat > b.cat ? 1 : 0);
    });
    calCache = { year: year, lang: lang(), list: list };
    return list;
  }

  function calInMonth(ev, y, m) {
    var first = new Date(y, m, 1), last = new Date(y, m + 1, 0);
    return ev.startDate <= last && ev.endDate >= first;
  }

  /* 한 주 안의 이벤트를 겹치지 않게 레인에 배치합니다 (최대 6줄 — 넘으면 아래 목록에서). */
  function calWeekBars(week, events, maxLanes) {
    var lanes = [];
    var placed = [];
    var hidden = 0;
    var cap = maxLanes || 6;
    events.forEach(function (ev) {
      var s = ev.startDate > week[0] ? ev.startDate : week[0];
      var e = ev.endDate < week[6] ? ev.endDate : week[6];
      if (s > e) return;
      var cs = Math.round((startOfDay(s) - startOfDay(week[0])) / 86400000);
      var ce = Math.round((startOfDay(e) - startOfDay(week[0])) / 86400000);
      var lane = -1;
      for (var i = 0; i < lanes.length; i++) {
        var free = true;
        for (var j = 0; j < lanes[i].length; j++) {
          if (!(ce < lanes[i][j][0] || cs > lanes[i][j][1])) { free = false; break; }
        }
        if (free) { lane = i; break; }
      }
      if (lane < 0) { lane = lanes.length; lanes.push([]); }
      /* v3.67.15 — 한 주의 줄 수는 calWeekBars 가 정합니다(기본 6줄 · v3.67.16 에서 PC 도 6줄로 복원).
       *  넘치는 일정은 그 날짜를 누르면 아래 카드에 전부 나옵니다. */
      if (lane >= cap) { hidden++; return; }
      lanes[lane].push([cs, ce]);
      placed.push({ ev: ev, cs: cs, ce: ce, lane: lane });
    });
    return { placed: placed, rows: Math.min(cap, lanes.length), hidden: hidden };
  }

  function renderCalendar() {
    var wrap = $('#officialCalView');
    if (!wrap) return;
    var now = new Date();
    if (calState.year == null || calState.month == null) {
      calState.year = now.getFullYear();
      calState.month = now.getMonth();
    }
    if (!calState.sel) calState.sel = ymd(now);
    var y = calState.year, m = calState.month;
    var first = new Date(y, m, 1);
    var monthEl = $('#calMonth');
    if (monthEl) monthEl.textContent = window.I18N.monthLabel(first);
    var dow = $('#calDow');
    if (dow) {
      dow.innerHTML = window.I18N.wdShort().map(function (w, i) {
        return '<span' + (i === 0 ? ' class="is-sun"' : (i === 6 ? ' class="is-sat"' : '')) + '>' + esc(w) + '</span>';
      }).join('');
    }

    var events = calEvents(y).filter(function (ev) {
      return calInMonth(ev, y, m) && (calState.cat === 'all' || ev.cat === calState.cat);
    });
    var selDate = dateOf(calState.sel) || now;
    var today = startOfDay(now);
    var gridStart = new Date(y, m, 1 - first.getDay());
    var grid = $('#calGrid');
    var html = '';
    for (var w = 0; w < 6; w++) {
      var week = [];
      for (var d = 0; d < 7; d++) week.push(new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + w * 7 + d));
      if (w === 5 && week[0].getMonth() !== m) break;
      var bars = calWeekBars(week, events);
      /* 모바일은 배지 두 줄 높이를 항상 확보해 셀이 납작해지거나 배지가 잘리지 않게 합니다. */
      var minLanes = (window.matchMedia && window.matchMedia('(max-width: 600px)').matches) ? 2 : 0;
      var rows = 1 + Math.max(minLanes, bars.rows);
      var cells = week.map(function (day, i) {
        var out = day.getMonth() !== m;
        var cls = 'cal-cell' + (out ? ' is-out' : '') + (sameDay(day, today) ? ' is-today' : '') + (ymd(day) === calState.sel ? ' is-sel' : '');
        var ncls = 'cal-num' + (day.getDay() === 0 ? ' is-sun' : (day.getDay() === 6 ? ' is-sat' : '')) + (out ? ' is-out' : '') + (sameDay(day, today) ? ' is-today' : '');
        return '<button type="button" class="' + cls + '" data-cal-day="' + ymd(day) + '"' +
          ' style="grid-area:1 / ' + (i + 1) + ' / span ' + rows + ' / span 1;"' +
          ' aria-label="' + esc(window.I18N.dayLabel(day)) + '">' +
          '<span class="' + ncls + '">' + day.getDate() + '</span></button>';
      }).join('');
      var barHTML = bars.placed.map(function (b) {
        var openL = b.ev.startDate < week[0];
        var openR = b.ev.endDate > week[6];
        var label = (openL ? '‹ ' : '') + (b.ev.barHtml || esc(b.ev.bar)) +
          (openR ? ' ~' + esc(calMd(b.ev.endDate)) : '');
        return '<span class="cal-bar cat-' + b.ev.cat + '" style="grid-area:' + (2 + b.lane) + ' / ' + (b.cs + 1) + ' / span 1 / span ' + (b.ce - b.cs + 1) + ';">' + label + '</span>';
      }).join('');
      /* v3.67.16 — '+N' 배지는 걷어냈습니다. PC 도 모바일처럼 그 주의 일정을 최대 6줄까지
       * 모두 그립니다(v3.67.15 의 PC 2줄 압축 때문에 12월 장기 일정 2개가 2줄을 다 먹어
       * 경기·투표가 '+6' 뒤로 숨던 문제). */
      html += '<div class="cal-week">' + cells + barHTML + '</div>';
    }
    if (grid) grid.innerHTML = html;

    var countEl = $('#calCount');
    if (countEl) countEl.textContent = T('cal.foot', { today: window.I18N.dayLabel(now), n: events.length });

    renderCalDay(selDate, events);
    renderCalMonth(y, m, events);
  }

  var CAL_ORDER = { support: 0, cast: 1, match: 2, vote: 3, anniv: 4 };
  /* 하루 일정 목록 — 아래 SELECTED DAY 카드와 날짜 탭 팝업이 같은 마크업을 씁니다. */
  function calDayItemsHTML(day, sel) {
    if (!day.length) return '<li class="cal-empty">' + esc(T('cal.emptyDay')) + '</li>';
    return day.map(function (ev) {
      /* 투표는 마감일 당일에만 '마감'을 붙입니다. 기간 중인 날에는 '~12.10 23:59까지'로 보여 줍니다. */
      var title = ev.title, sub = ev.sub;
      if (ev.cat === 'vote' && ev.voteShort && sel && ev.endDate && !sameDay(sel, ev.endDate)) {
        title = T('cal.voteTitle', { event: ev.voteEvent || '' });
        sub = T('cal.voteUntil', { md: calMd(ev.endDate), time: ev.voteTime || '' });
      }
      if (ev.cat === 'support') {
        /* 팬 서포트는 기간 3줄 + 포스터 썸네일 + (계좌 정보가 있으면) 입금계좌·특전·안내까지 한 카드에.
         * 머리(태그·이름·D-day)를 누르면 그 서포트 단독 팝업이 바로 열립니다. */
        var supEv = supportSrc(ev.support);
        return (ev.support && supEv
          ? '<li class="cal-day-item sup-item">' +
              '<button class="sup-head" type="button" data-sup-open="' + esc(supEv.id) + '"' +
                ' aria-label="' + esc(T('sup.openPop', { name: L(supEv.name) })) + '">' +
                '<span class="sup-tag">🎁 ' + esc(T('sup.tag')) + '</span>' +
                '<b class="sup-title">' + esc(L(supEv.name)) + ' <em>(' + esc(L(supEv.host)) + ')</em></b>' +
                '<span class="sup-dd">' + esc(ddayText(daysUntil(supEv.messagebook.end))) + '</span>' +
                '<span class="sup-more" aria-hidden="true">›</span>' +
              '</button>' +
              '<div class="sup-media">' +
                '<a class="sup-thumb" href="' + esc(supEv.poster) + '" target="_blank" rel="noopener"' +
                  ' aria-label="' + esc(T('sup.posterView')) + '">' +
                  '<img src="' + esc(supEv.poster) + '" alt="' + esc(T('sup.posterAltN', { name: L(supEv.name) })) + '" loading="lazy" decoding="async"></a>' +
                '<ul class="sup-rows">' + supLinesHTML(supEv.id) + '</ul>' +
              '</div>' +
              supInfoHTML(supEv.id) +
              '<div class="sup-foot"><span class="sup-host">' + esc(T('sup.host', { host: L(supEv.host) })) + '</span>' +
                '<a class="sup-go" href="' + esc(supEv.url) + '" target="_blank" rel="noopener"' +
                  ' data-sup-id="' + esc(supEv.id) + '" data-sup-kind="source">' + esc(T('sup.ctaX')) + ' ↗</a></div>' +
            '</li>'
          : '<li class="cal-day-item">' +
              '<span class="cal-tag is-support">' + esc(T('sup.tag')) + '</span>' +
              '<span class="cal-day-body"><b>' + esc(ev.title) + '</b><span>' + esc(ev.sub) + '</span></span>' +
              (ev.url ? '<a class="cal-day-go" href="' + esc(ev.url) + '" target="_blank" rel="noopener">' + esc(T(ev.action || 'sup.ctaX')) + '</a>' : '') +
            '</li>');
      }
      var tag = T('cal.' + ev.cat);
      if (ev.cat === 'vote') {
        /* 날짜 상세는 고른 날 기준으로 셉니다 — 마감일에는 '마감일', 그 전에는 '진행 중 D-n'. */
        if (ev.closed) tag = T('cal.voteClosed');
        else if (sel && ev.endDate) {
          var dn = Math.round((ev.endDate - sel) / 86400000);
          tag = dn <= 0 ? T('cal.voteEndDay') : (T('cal.voteOngoing') + ' ' + ddayText(dn));
        } else {
          tag = T('cal.voteOngoing') + (ev.dday != null ? ' ' + ddayText(ev.dday) : '');
        }
      }
      return '<li class="cal-day-item">' +
        '<span class="cal-tag is-' + ev.cat + '">' + esc(tag) + '</span>' +
        '<span class="cal-day-body"><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></span>' +
        (ev.matchId ? '<button class="cal-day-go is-om" type="button" data-om-open="' + esc(ev.matchId) + '">' +
          esc(T('cal.watchMatch')) + '</button>'
          : (ev.url ? '<a class="cal-day-go" href="' + esc(ev.url) + '" target="_blank" rel="noopener">' +
          esc(T(ev.action || (ev.cat === 'cast' ? 'cal.noticeLink' : 'vote.cta'))) + '</a>' : '')) +
      '</li>';
    }).join('');
  }

  function renderCalDay(selDate, events) {
    var titleEl = $('#calDayTitle'), listEl = $('#calDayList'), countEl = $('#calDayCount');
    if (titleEl) titleEl.textContent = window.I18N.dayLabel(selDate);
    var day = events.filter(function (ev) { return ev.startDate <= selDate && ev.endDate >= selDate; });
    day.sort(function (a, b) { return (CAL_ORDER[a.cat] || 0) - (CAL_ORDER[b.cat] || 0); });
    if (countEl) countEl.textContent = T(pk('cal.dayCount', day.length), { n: day.length });
    if (!listEl) return;
    listEl.innerHTML = calDayItemsHTML(day, selDate);
  }

  /* 날짜 칸/배지를 누르면 그 자리에서 바로 뜨는 상세 팝업(바텀시트) */
  function calDayEventsFor(sel) {
    var events = calEvents(calState.year).filter(function (ev) {
      return calInMonth(ev, calState.year, calState.month) && (calState.cat === 'all' || ev.cat === calState.cat);
    });
    return events.filter(function (ev) { return ev.startDate <= sel && ev.endDate >= sel; });
  }

  function openCalSheet(key) {
    var host = $('#calSheet');
    if (!host) return;
    var sel = dateOf(key) || new Date();
    var day = calDayEventsFor(sel);
    day.sort(function (a, b) { return (CAL_ORDER[a.cat] || 0) - (CAL_ORDER[b.cat] || 0); });
    var title = $('#calSheetTitle'), sub = $('#calSheetSub'), list = $('#calSheetList');
    if (title) title.textContent = window.I18N.dayLabel(sel);
    if (sub) sub.textContent = T(pk('cal.dayCount', day.length), { n: day.length });
    if (list) list.innerHTML = calDayItemsHTML(day, sel);
    host.hidden = false;
    document.body.classList.add('is-sheet');
  }

  function closeCalSheet() {
    var host = $('#calSheet');
    if (host) host.hidden = true;
    document.body.classList.remove('is-sheet');
  }

  function renderCalMonth(y, m, events) {
    var titleEl = $('#calMonthTitle'), listEl = $('#calMonthList');
    if (titleEl) titleEl.textContent = T('cal.monthHead', { month: window.I18N.monthShort(new Date(y, m, 1)) });
    if (!listEl) return;
    if (!events.length) { listEl.innerHTML = '<li class="cal-empty">' + esc(T('cal.emptyMonth')) + '</li>'; return; }
    listEl.innerHTML = events.map(function (ev) {
      var dateText = sameDay(ev.startDate, ev.endDate)
        ? calMd(ev.startDate)
        : (calMd(ev.startDate) + ' ~ ' + calMd(ev.endDate));
      return '<li><button class="cal-row cat-' + ev.cat + '" type="button" data-cal-day="' + ev.start + '">' +
        '<span class="cal-row-date">' + esc(dateText) + '</span>' +
        '<b class="cal-row-title">' + esc(ev.title) + '</b>' +
        '<span class="cal-row-tag">' + esc(T('cal.' + ev.cat)) + '</span>' +
      '</button></li>';
    }).join('');
  }

  function renderOfficialView() {
    var wrap = $('#officialCalView'), list = $('#officialListView'), votes = $('#officialVotesView');
    var showCal = calState.view === 'calendar';
    var showVotes = calState.view === 'votes';
    $$('[data-official-view]').forEach(function (btn) {
      var on = btn.getAttribute('data-official-view') === calState.view;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-selected', String(on));
    });
    if (wrap) wrap.hidden = !showCal;
    if (list) list.hidden = showCal || showVotes;
    if (votes) votes.hidden = !showVotes;
    if (showCal) renderCalendar();
    if (showVotes) renderVotes();
  }

  /* ---------- 인게임 레이더 (Spectator-V5) ---------- */
  function liveGameOf(key) {
    var list = (LIVE.solo && LIVE.solo.liveGames) || [];
    for (var i = 0; i < list.length; i++) if (list[i].playerKey === key) return list[i];
    return null;
  }
  function liveMinutes(g) {
    if (!g || !g.gameStartTime) return 0;
    return Math.max(0, Math.floor((Date.now() - Number(g.gameStartTime)) / 60000));
  }
  function liveBadgeText(g) {
    var champ = (g && (g.champion || (g.me && g.me.champion))) || '';
    var n = liveMinutes(g);
    var mode = liveModeText(g);
    return champ ? T('ingame.badge', { mode: mode, champ: champText(champ), n: n }) : T('ingame.modeTime', { mode: mode, n: n });
  }
  /* 게임 모드 — queueId(420 솔랭 · 440 자유랭 · 450/2400 칼바람 · 1700/1710/1740/1750 아레나 · 그 외 일반/기타)
   * 시안 — 아레나 변종(1700 2v2 · 1710 16인 · 1740 Bravery · 1750 3v3)을 모두 'arena' 로 묶습니다. */
  var ARENA_QS = { 1700: 1, 1710: 1, 1740: 1, 1750: 1 };
  function isArenaGame(g) {
    if (!g) return false;
    return g.queueKey === 'arena' || !!ARENA_QS[Number(g.queueId)];
  }
  function isArena3(g) { return Number(g && g.queueId) === 1750; }
  /* 1750 Arena 3x6·1740 Bravery Arena = 6팀×3인(18명) / 1700·1710 = 8팀×2인(16명) */
  function arenaFormat(g) {
    var q = Number(g && g.queueId) || 0;
    return (q === 1750 || q === 1740) ? { teams: 6, size: 3, n: 18 } : { teams: 8, size: 2, n: 16 };
  }
  function liveModeKey(g) {
    if (isArenaGame(g)) return 'arena';
    var k = (g && g.queueKey) || 'other';
    if (k === 'solo' || k === 'flex' || k === 'aram' || k === 'arena' || k === 'normal') return k;
    return 'other';
  }
  function liveModeText(g) {
    if (isArenaGame(g)) return T(isArena3(g) ? 'ingame.mode.arena3' : 'ingame.mode.arena');
    return T('ingame.mode.' + liveModeKey(g));
  }
  function champImg(name) {
    if (!name) return '';
    /* 한글·일본어·중국어 챔피언 이름이 들어와도 Data Dragon 파일 이름으로 바꿔 부릅니다.
     * (스냅샷 fallback 처럼 이름이 번역어로 올 때 아이콘이 깨지지 않게 — v3.20.0) */
    return (typeof DD_CDN !== 'undefined' ? DD_CDN : '') + '/img/champion/' + encodeURIComponent(champKey(name)) + '.png';
  }
  /* Data Dragon 파일 이름(= CHAMPIONS 키)을 이름표에서 찾습니다.
   * Leaguepedia 밴 데이터는 "Lee Sin" 처럼 표시 이름으로 오기 때문에 필요합니다. */
  var CHAMP_KEYS = null;
  function champKey(name) {
    if (!name) return '';
    if (!CHAMP_KEYS) {
      CHAMP_KEYS = {};
      Object.keys(CHAMPIONS || {}).forEach(function (k) {
        var row = CHAMPIONS[k];
        /* 키 이름 자체가 Data Dragon 파일 이름입니다. */
        CHAMP_KEYS[k] = k;
        if (!row) return;
        /* 번역 이름은 '자이라'처럼 한글이면 normChamp 가 전부 지워 ''가 되므로,
         * 원문 그대로 먼저 넣고, 영문 이름만 normChamp 로 띄어쓰기·기호를 지운 열쇠를 더합니다.
         * (예전엔 CHAMP_KEYS[''] 가 마지막 챔피언(Zyra)으로 덮여 모든 한글 챔피언이 자이라가 됐습니다.) */
        row.forEach(function (label) {
          if (!label) return;
          CHAMP_KEYS[label] = k;
          var norm = normChamp(label);
          if (norm) CHAMP_KEYS[norm] = k;
        });
      });
    }
    if (CHAMP_KEYS[name]) return CHAMP_KEYS[name];
    var norm = normChamp(name);
    return (norm && CHAMP_KEYS[norm]) || name;
  }
  function spellImg(name) {
    if (!name) return '';
    var file = (typeof SPELL_IMG !== 'undefined' && SPELL_IMG[name]) ? SPELL_IMG[name] : name;
    var label = (typeof SPELLS !== 'undefined' && SPELLS[name]) ? (SPELLS[name][lang() === 'ko' ? 0 : (lang() === 'ja' ? 2 : ((lang() === 'zh' || lang() === 'tw') ? 3 : 1))] || name) : name;
    return '<img class="lg-spell-ico" src="' + (typeof DD_CDN !== 'undefined' ? DD_CDN : '') + '/img/spell/' + encodeURIComponent(file) + '.png" alt="' + esc(label) + '" title="' + esc(label) + '" loading="lazy">';
  }
  function playerNameByKey(key) {
    for (var i = 0; i < PLAYERS.length; i++) if (PLAYERS[i].key === key) return pName(PLAYERS[i]);
    return key || '';
  }
  function proLabel(pro) {
    if (!pro) return '';
    if (typeof pro === 'string') return pro;
    var name = lang() === 'ko' ? (pro.nameKo || pro.name) : pro.name;
    return pro.team ? name + ' (' + pro.team + ')' : name;
  }

  /* 같은 판 매치업 배지 — 내전/듀오는 DK 5인끼리, with/vs 는 타 팀 프로 선수 */
  /* MY PICK 매치업 배지 — 인게임이면 '지금 그 판'의 프로만, 아니면 과거 전적임을 밝혀서 보여 줍니다.
   * (예전에는 인게임 중에도 지난 솔랭 상대가 그대로 붙어 지금 판에 그 선수가 있는 것처럼 보였습니다.) */
  function pickTagsHTML(p) {
    if (!p) return '';
    if (p.inGame) {
      var g = liveGameOf(p.key);
      var live = (g && g.tags) || [];
      if (!live.length) return '';
      return '<div class="pick-tags is-live-tags">' + live.map(function (t) { return tagHTML(t); }).join('') + '</div>';
    }
    if (!p.tag) return '';
    return '<div class="pick-tags is-past">' +
      '<span class="pt-when">' + esc(T('pick.tagPast')) + '</span>' + tagHTML(p.tag) + '</div>';
  }

  function tagHTML(tag, compact) {
    if (!tag) return '';
    var a, b;
    if (tag.type === 'duo' || tag.type === 'rival') {
      var ks = tag.keys || (tag.key ? [tag.key] : []);
      a = playerNameByKey(ks[0]);
      b = playerNameByKey(ks[1]);
      if (!b && tag.nameKo) b = tag.nameKo;
      if (!a && tag.nameKo) a = tag.nameKo;
      if (!compact) {
        return '<span class="mu mu-' + tag.type + '">' +
          T(tag.type === 'duo' ? 'mu.duo' : 'mu.rival', { a: a, b: b }) + '</span>';
      }
      return '<span class="mu mu-' + tag.type + '">' +
        (tag.type === 'duo' ? '🤝 ' + a + '·' + b : '🔥 ' + a + ' vs ' + b) + '</span>';
    }
    if (tag.type === 'with' || tag.type === 'vs') {
      var pro = (tag.pro && typeof tag.pro === 'object') ? tag.pro : { slug: tag.pro, name: tag.name, nameKo: tag.nameKo, team: tag.team };
      if (!compact) return '<span class="mu mu-' + tag.type + '">' + T(tag.type === 'with' ? 'mu.with' : 'mu.vs', { pro: proLabel(pro) }) + '</span>';
      return '<span class="mu mu-' + tag.type + '">' + (tag.type === 'with' ? '🤝 with ' : '⚔️ vs ') + esc(lang() === 'ko' ? (pro.nameKo || pro.name) : pro.name) + '</span>';
    }
    return '';
  }

  function matchTagsHTML(matchId) {
    var box = (LIVE.solo && LIVE.solo.matchups) || {};
    var list = (matchId && box[matchId]) || [];
    if (!list.length) return '';
    var seen = {};
    var out = [];
    list.forEach(function (t) {
      var sig = t.type + ':' + (t.keys ? t.keys.slice().sort().join('-') : (t.pro ? t.pro.slug : ''));
      if (seen[sig]) return;
      seen[sig] = 1;
      out.push(tagHTML(t, true));
    });
    return '<span class="mu-row">' + out.slice(0, 2).join('') + '</span>';
  }

  /* difficulty: v3.65.0 — 📺 솔랭 리플레이(유튜브 일부공개)
   *  서버 색인(/api/solo 응답의 replays)에 실제로 있는 판에만 칩을 그립니다.
   *  없으면 '' → 영상이 없는 판에는 아무 버튼도 뜨지 않습니다(가짜 금지).
   *  접힌 카드의 줄은 <button> 안이라 <a> 를 넣을 수 없어 span + 클릭 위임으로 엽니다. */
  function replayOf(matchId) {
    if (!matchId) return null;
    var box = (LIVE.solo && LIVE.solo.replays) || {};
    /* v3.67.13 — 2페이지 이후 판은 메인 응답(최근 10판)에 없어 siMore 가 받은 색인(SI_REPLAYS)에서,
     *  영상 탭에서 전체 색인을 이미 받아 뒀으면 REPLAYS.data 에서 찾습니다. */
    var more = SI_REPLAYS || {};
    var full = (REPLAYS && REPLAYS.data) || null;
    return box[matchId] || more[matchId] || (full && full[matchId]) || null;
  }

  function replayURL(matchId) {
    var r = replayOf(matchId);
    if (!r) return '';
    return r.url || ('https://www.youtube.com/watch?v=' + r.videoId);
  }

  function replayTagHTML(matchId) {
    if (!replayOf(matchId)) return '';
    return '<span class="si-replay-tag" role="link" tabindex="0" data-replay="' + esc(matchId) + '"' +
      ' title="' + esc(T('solo.replayAria')) + '" aria-label="' + esc(T('solo.replayAria')) + '">📺 ' + esc(T('solo.replayTag')) + '</span>';
  }

  function siReplayHTML(matchId) {
    if (!replayOf(matchId)) return '';
    /* v3.66.0 — 새 창 대신 인앱 바텀시트로 바로 재생 */
    return '<button class="si-replay-btn" type="button" data-replay="' + esc(matchId) + '">' +
      '📺 ' + esc(T('solo.replayBtn')) + '</button>';
  }

  /* v3.67.6 — 시안 C-2(민트 강조 바): 접힌 판 카드의 발치에 풀폭 리플레이 바를 둡니다.
   *  · 제목 줄의 작은 '📺 리플레이' 태그를 대신하는 자리라 si-l1 안이 아니라 si-head 바깥에 그립니다.
   *  · 오른쪽 시간은 카드가 이미 쓰는 판 길이(m.dur)이고, 없을 때만 영상 길이로 대체합니다.
   *  · 클릭은 아래 [data-replay] 위임 핸들러가 받아 인앱 시트(openReplay)를 엽니다. */
  function siReplayBarHTML(m) {
    if (!m || !m.matchId) return '';
    var r = replayOf(m.matchId);
    if (!r) return '';
    var dur = m.dur || (r.durationSec ? rpDur(r.durationSec) : '');
    /* v3.67.15 — PC 에서 이 판의 풀영상이 오른쪽 패널에 열려 있으면 바가 '풀영상 닫기' 활성 상태가 됩니다. */
    var on = !!(siVid.open && siVid.match === m.matchId && siIsPC());
    var label = T(on ? 'solo.watchReplayClose' : 'solo.watchReplay');
    return '<button class="si-replay-bar' + (on ? ' is-on' : '') + '" type="button" data-replay="' + esc(m.matchId) + '"' +
      ' aria-pressed="' + on + '" aria-label="' + esc(label) + '">' +
      '<span class="sr-play" aria-hidden="true"><svg viewBox="0 0 10 10"><path d="M1 0.6 9 5 1 9.4Z" fill="currentColor"/></svg></span>' +
      '<span class="sr-txt">' + esc(label) + '</span>' +
      (dur ? '<span class="sr-dur">' + esc(dur) + '</span>' : '') +
      '<span class="sr-ar" aria-hidden="true">›</span>' +
    '</button>';
  }

  /* ---------- v3.66.0 · 📺 솔랭 리플레이 인앱 바텀시트 ----------
   * 전적·기록의 [📺 리플레이] 와 영상 탭의 리플레이 카드가 모두 이 시트로 모입니다.
   * 영상은 유튜브 일부공개(embed) 로 앱 안에서 바로 재생하고, 하단에 '유튜브에서 열기'를 둡니다. */
  var REPLAYS = { data: null, at: 0, busy: false, filter: 'all', modeFilter: 'all' };
  /* v3.67.13 — 더 보기로 받은 2페이지 이후 판의 📺 리플레이 색인.
   *  LIVE.solo 는 주기 갱신 때 응답으로 통째로 바뀌므로(다시 최근 10판만) 여기에 남겨 둡니다. */
  var SI_REPLAYS = {};
  var RP_CACHE_MS = 60000;
  var RP_P_COLOR = { doran: '#F6C544', kanavi: '#58ABF7', showmaker: '#88DBE1', smash: '#B18CFF', delight: '#FF8FBA' };
  /* v3.67.39 — 카드 제목에서 선수 이름을 5인 고유 컬러로 묶어 보여 주기 위한 표기 */
  var RP_P_FULL = { doran: '도란(Doran)', kanavi: '카나비(Kanavi)', showmaker: '쇼메이커(ShowMaker)', smash: '스매쉬(Smash)', delight: '딜라이트(Delight)' };

  /* v3.67.39 — ❄️ 칼바람 나락(mode:'aram') vs 솔로랭크(mode:'solo' · mode 없는 예전 38편은 solo) */
  function replayModeOf(x) { return x && x.mode === 'aram' ? 'aram' : 'solo'; }

  function replayAll() {
    var d = REPLAYS.data;
    if (!d) return [];
    var out = [];
    Object.keys(d).forEach(function (k) {
      var x = d[k];
      if (x && x.videoId) out.push(x);
    });
    out.sort(function (a, b) { return String(b.uploadedAt || '').localeCompare(String(a.uploadedAt || '')); });
    return out;
  }

  function replayByVideoId(id) {
    var list = replayAll();
    for (var i = 0; i < list.length; i++) if (list[i].videoId === id) return list[i];
    return null;
  }

  function loadReplays(force, cb) {
    if (REPLAYS.busy) return;
    if (!force && REPLAYS.data && Date.now() - REPLAYS.at < RP_CACHE_MS) { if (cb) cb(); return; }
    if (!canUseApi()) { renderReplayPane(); return; }
    REPLAYS.busy = true;
    fetch('/api/solo?replays=1&_=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        REPLAYS.busy = false;
        if (!d || !d.ok || !d.replays) { renderReplayPane(); return; }
        REPLAYS.data = d.replays;
        REPLAYS.at = Date.now();
        renderReplayPane();
        if (cb) cb();
      })
      .catch(function () { REPLAYS.busy = false; renderReplayPane(); });
  }

  function rpDur(sec) {
    var s = Math.max(0, Math.round(Number(sec) || 0));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }

  /* v3.66.1 — 카드 썸네일: 유튜브 자동 캡처(i.ytimg.com) 대신 라이엇 공식 챔피언 스플래시(16:9).
   * 스플래시는 버전 없는 /cdn 경로만 열리고(igChampSplash), 챔피언 이름은 champKey 로 정규화합니다.
   * 챔피언 정보가 없는 판이나 스플래시가 안 뜨면(onerror) 예전 유튜브 캡처로 조용히 돌아갑니다. */
  function rpThumbFallback(img) {
    var yt = img && img.getAttribute('data-yt');
    if (!yt) return;
    img.removeAttribute('data-yt');
    img.removeAttribute('onerror');
    img.src = yt;
  }
  try { window.rpThumbFallback = rpThumbFallback; } catch (e) {}
  /* v3.67.39 — 카드 썸네일 좌하단 KDA 알약(5/2/19) · 모드 배지(❄️ 칼바람 / 솔로랭크) · 실제 YouTube 제목 */
  function rpKdaHTML(kda) {
    var s = String(kda || '').trim();
    if (!s) return '';
    var p = s.split('/');
    if (p.length < 3) return '<em class="rp-kda"><span class="lbl">KDA</span><span class="si-kda-v">' + esc(s) + '</span></em>';
    return '<em class="rp-kda"><span class="lbl">KDA</span><span class="si-kda-v"><b>' + esc(p[0]) + '</b><i>/</i><em>' + esc(p[1]) + '</em><i>/</i><b>' + esc(p[2]) + '</b></span></em>';
  }
  function rpTitleHTML(x) {
    var h = esc(x.title || '');
    if (h.indexOf('[DK SIGNAL]') === 0) h = '<span class="rp-brand">[DK SIGNAL]</span>' + h.slice('[DK SIGNAL]'.length);
    var pfull = x.player && RP_P_FULL[x.player];
    if (pfull && h.indexOf(pfull) >= 0) h = h.replace(pfull, '<span class="rp-who">' + pfull + '</span>');
    /* '리 신' 처럼 여러 낱말 챔피언 이름은 줄바꿈으로 끊기지 않게 묶습니다.
     * YouTube 제목은 늘 한국어라, 화면 언어와 무관하게 한국어 챔피언 이름으로 찾습니다. */
    var koChamp = '';
    if (x.champion) {
      var idx = champIndex();
      var crow = idx.ko[x.champion] || idx.en[normChamp(x.champion)] || idx.en[x.champion] || null;
      koChamp = crow ? String(crow[0] || '') : '';
    }
    if (koChamp && /\s/.test(koChamp) && h.indexOf(koChamp) >= 0) h = h.replace(koChamp, '<span class="nw">' + koChamp + '</span>');
    return h;
  }
  function rpCardHTML(x) {
    var who = x.player ? playerNameByKey(x.player) : '';
    var champ = x.champion ? champText(x.champion) : '';
    var title = (who && champ) ? (who + ' · ' + champ) : (champ || x.title || T('video.replayTitle'));
    var meta = [];
    if (x.uploadedAt) meta.push(dkDate(x.uploadedAt));
    if (x.durationSec) meta.push(rpDur(x.durationSec));
    var pc = x.player && RP_P_COLOR[x.player] ? ' style="--pc:' + RP_P_COLOR[x.player] + '"' : '';
    var isAram = replayModeOf(x) === 'aram';
    var ytThumb = 'https://i.ytimg.com/vi/' + x.videoId + '/hqdefault.jpg';
    var splash = x.champion ? igChampSplash(x.champion) : '';
    var thumb = splash
      ? '<img loading="lazy" src="' + esc(splash) + '" alt="" data-yt="' + esc(ytThumb) + '" onerror="rpThumbFallback(this)">'
      : '<img loading="lazy" src="' + esc(ytThumb) + '" alt="">';
    var badge = isAram
      ? '<em class="rp-mode is-aram"><span class="sf" aria-hidden="true">❄️</span>' + esc(T('video.replayBadgeAram')) + '</em>'
      : '<em class="rp-mode is-solo">' + esc(T('video.replayBadgeSolo')) + '</em>';
    var ttHTML = x.title ? rpTitleHTML(x)
      : (who ? '<span class="rp-who">' + esc(who) + '</span> · ' + esc(champ || T('video.replayTitle')) : esc(title));
    return '<button class="rp-item" type="button" data-rp="' + esc(x.videoId) + '" data-mode="' + (isAram ? 'aram' : 'solo') + '"' + pc +
        ' aria-label="' + esc((x.title || title) + ' · YouTube') + '">' +
      '<span class="rp-thumb">' + thumb + badge +
        '<i class="rp-play" aria-hidden="true">▶</i>' + rpKdaHTML(x.kda) +
        (x.durationSec ? '<em class="rp-dur">' + esc(rpDur(x.durationSec)) + '</em>' : '') +
      '</span>' +
      '<span class="rp-body">' +
        '<b class="rp-tt">' + ttHTML + '</b>' +
        '<span class="rp-meta">' + esc(meta.join(' · ')) + '</span>' +
      '</span></button>';
  }

  function renderReplayPane() {
    var grid = $('#rpGrid');
    if (!grid) return;
    var all = replayAll();
    var nAram = 0;
    all.forEach(function (x) { if (replayModeOf(x) === 'aram') nAram++; });
    /* v3.67.39 — 모드 필터 칩 줄(전체 N · 솔랭 N · ❄️ 칼바람 N) · 선수 칩 줄 위 */
    var modes = $('#rpModes');
    if (modes) {
      var mopts = [
        { k: 'all', label: T('video.replayAll'), n: all.length, cls: '' },
        { k: 'solo', label: T('video.replayModeSolo'), n: all.length - nAram, cls: '' },
        { k: 'aram', label: '❄️ ' + T('video.replayModeAram'), n: nAram, cls: ' is-aram' }
      ];
      modes.innerHTML = mopts.map(function (o) {
        var on = REPLAYS.modeFilter === o.k;
        return '<button class="rp-chip' + o.cls + (on ? ' is-on' : '') + '" type="button" role="tab" aria-selected="' + on +
          '" data-rp-mode="' + o.k + '">' + esc(o.label) + '<span class="rp-n">' + o.n + '</span></button>';
      }).join('');
    }
    var chips = $('#rpFilters');
    if (chips) {
      var opts = [{ k: 'all', label: T('video.replayAll') }];
      PLAYERS.forEach(function (p) { opts.push({ k: p.key, label: pName(p) }); });
      chips.innerHTML = opts.map(function (o) {
        var on = REPLAYS.filter === o.k;
        var pc = o.k !== 'all' && RP_P_COLOR[o.k] ? ' style="--pc:' + RP_P_COLOR[o.k] + '"' : '';
        return '<button class="rp-chip' + (on ? ' is-on' : '') + '" type="button" role="tab" aria-selected="' + on +
          '" data-rp-p="' + o.k + '"' + pc + '>' +
          (o.k !== 'all' ? '<i aria-hidden="true"></i>' : '') + esc(o.label) + '</button>';
      }).join('');
    }
    var list = all.filter(function (x) {
      if (REPLAYS.modeFilter !== 'all' && replayModeOf(x) !== REPLAYS.modeFilter) return false;
      return REPLAYS.filter === 'all' || x.player === REPLAYS.filter;
    });
    grid.innerHTML = list.map(rpCardHTML).join('');
    /* v3.67.43 — 오른쪽 위 개수 배지는 필터와 무관하게 실제 리플레이 전체(replayAll) 수와 맞춥니다. */
    var cnt = $('#rpCount');
    if (cnt) cnt.textContent = all.length ? T('video.replayCount', { n: all.length }) : '';
    var empty = $('#rpEmpty');
    if (empty) empty.hidden = !(REPLAYS.data && list.length === 0);
  }

  /* 바텀시트 열기/닫기 */
  function openReplaySheet(e) {
    var host = $('#rpSheet');
    if (!host || !e || !e.videoId) return;
    var who = e.player ? playerNameByKey(e.player) : '';
    var champ = e.champion ? champText(e.champion) : '';
    var t = $('#rpSheetTitle');
    if (t) t.textContent = (who && champ) ? (who + ' · ' + champ) : (champ || e.title || T('video.replayTitle'));
    var m = $('#rpSheetMeta');
    if (m) {
      var bits = [];
      if (e.uploadedAt) bits.push(dkDate(e.uploadedAt));
      if (e.durationSec) bits.push(rpDur(e.durationSec));
      if (e.privacy === 'unlisted') bits.push('YouTube · ' + T('video.replayUnlisted'));
      m.textContent = bits.join(' · ');
    }
    var open = $('#rpOpen');
    if (open) open.href = e.url || ('https://www.youtube.com/watch?v=' + e.videoId);
    var frame = $('#rpFrame');
    if (frame) frame.src = vpSrc('video', e.videoId);
    host.hidden = false;
    document.body.classList.add('rp-locked');
    requestAnimationFrame(function () { host.classList.add('on'); });
  }

  function closeReplaySheet() {
    var host = $('#rpSheet');
    if (!host || host.hidden) return;
    host.classList.remove('on');
    document.body.classList.remove('rp-locked');
    var frame = $('#rpFrame');
    setTimeout(function () {
      host.hidden = true;
      if (frame) frame.src = 'about:blank';
    }, 240);
  }

  /* 전적·기록의 [📺 리플레이] — 이제 새 창 대신 인앱 바텀시트에서 바로 재생 */
  function openReplay(matchId) {
    var r = replayOf(matchId) || (function () {
      var all = replayAll();
      for (var i = 0; i < all.length; i++) if (all[i].matchId === matchId) return all[i];
      return null;
    })();
    if (!r) {
      var url = replayURL(matchId);
      if (!url) return;
      var a = document.createElement('a');
      a.href = url; a.target = '_blank'; a.rel = 'noopener';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      return;
    }
    openReplaySheet(r);
  }

  /* =========================================================================
     v3.67.15 · PC 전적·기록 오른쪽 패널 '풀영상' 플레이어 (사용자 확정 2번 방식)
     - 왼쪽 판 카드의 [솔랭 풀영상 보기] 를 누르면 새 탭/시트 대신 오른쪽 패널 맨 위
       (10명 상세 바로 위)에 유튜브 플레이어 카드가 펼쳐집니다.
     - 평소엔 16:9 + 경기 요약을 나란히(컴팩트). ▶ 재생(IFrame API onStateChange === PLAYING)
       이나 [크게 보기] 를 누르면 오른쪽 칸 가로를 꽉 채우고, [작게 보기]/[접기 ✕] 로 되돌립니다.
     - 모바일(<1024px)은 지금처럼 인앱 바텀시트(openReplaySheet)를 그대로 씁니다(동작 변화 없음).
     ========================================================================= */
  var siVid = {
    open: false,      /* 오른쪽 패널에 플레이어 카드가 펼쳐졌는지 */
    match: '',        /* 어느 판의 영상인지 */
    videoId: '',
    wide: false,      /* 가로 꽉 차게 */
    userShrunk: false,/* 사용자가 직접 '작게'를 눌렀는지 — 그러면 재생해도 다시 커지지 않음 */
    player: null,     /* YT.Player */
    node: null,       /* 패널 사이에 옮겨 다니는 실제 iframe */
    makeTimer: 0
  };
  var siYt = { busy: false, cbs: [] };

  function siIsPC() {
    return !!(window.matchMedia && window.matchMedia('(min-width: 1024px)').matches);
  }

  /* 유튜브 IFrame API — 처음 한 번만 불러오고, 준비되면 대기한 콜백을 모두 깨웁니다. */
  function siYtAPI(cb) {
    if (window.YT && window.YT.Player) { cb(window.YT); return; }
    siYt.cbs.push(cb);
    if (siYt.busy) return;
    siYt.busy = true;
    var prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = function () {
      siYt.busy = false;
      if (typeof prev === 'function') { try { prev(); } catch (e) {} }
      var list = siYt.cbs.slice();
      siYt.cbs.length = 0;
      list.forEach(function (fn) { try { fn(window.YT); } catch (e) {} });
    };
    var s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    s.onerror = function () { siYt.busy = false; var l = siYt.cbs.slice(); siYt.cbs.length = 0;
      l.forEach(function (fn) { try { fn(null); } catch (e) {} }); };
    document.head.appendChild(s);
  }

  function siVidReset() {
    siVid.open = false;
    siVid.match = '';
    siVid.videoId = '';
    siVid.wide = false;
    siVid.userShrunk = false;
    if (siVid.makeTimer) { clearTimeout(siVid.makeTimer); siVid.makeTimer = 0; }
    try { if (siVid.player && siVid.player.destroy) siVid.player.destroy(); } catch (e) {}
    siVid.player = null;
    siVid.node = null;
  }

  function siVidClose() {
    siVidReset();
    if ($('#soloInline')) renderSoloInline();
  }

  function siVidOpen(matchId) {
    var r = replayOf(matchId);
    if (!r || !matchId) return;
    if (siVid.open && siVid.match === matchId) { siVidClose(); return; }
    siVidReset();
    siVid.open = true;
    siVid.match = matchId;
    siVid.videoId = r.videoId || (r.url ? String(r.url).split('v=')[1] || '' : '');
    /* 영상과 오른쪽 10명 상세가 같은 판을 보게 맞춥니다. */
    siState.openId = matchId;
    siState.closed = false;
    siEnsureDetail(matchId);
    if ($('#soloInline')) renderSoloInline();
    siVidScroll();
  }

  /* 패널이 화면 밖이면 영상 카드가 보이게 부드럽게 — 상단 고정 헤더에 가리지 않게 여유를 둡니다. */
  function siVidScroll() {
    var host = $('#soloDetail');
    if (!host || !host.scrollIntoView) return;
    try {
      var box = host.getBoundingClientRect();
      if (box.top < 90 || box.top > window.innerHeight - 180) {
        host.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } catch (e) {}
  }

  function siVidSetWide(on) {
    siVid.wide = !!on;
    var card = $('#siVid');
    if (card) card.classList.toggle('is-wide', siVid.wide);
    var btn = $('[data-vid-size]');
    if (btn) {
      btn.textContent = T(siVid.wide ? 'solo.vidSmall' : 'solo.vidWide');
      btn.setAttribute('aria-pressed', String(siVid.wide));
    }
  }

  function siVidHTML(m) {
    var r = replayOf(m.matchId);
    if (!r) return '';
    var when = ((m.d || '') + ' ' + (m.t || '')).trim();
    var dur = m.dur || (r.durationSec ? rpDur(r.durationSec) : '');
    var yt = r.url || ('https://www.youtube.com/watch?v=' + r.videoId);
    var rows = [
      { k: T('solo.vidResult'), v: T(m.win ? 'result.win' : 'result.lose'), cls: m.win ? 'win' : 'lose' },
      { k: T('solo.vidKda'), v: m.kda || '-' },
      { k: T('solo.vidChamp'), v: champText(m.champ) + (m.role ? ' · ' + roleText(m.role) : '') },
      { k: T('solo.vidWhen'), v: when + (dur ? ' · ' + dur : '') }
    ];
    return '<section class="si-vid' + (siVid.wide ? ' is-wide' : '') + '" id="siVid" data-vmatch="' + esc(m.matchId) + '" aria-label="' + esc(T('solo.vidTitle')) + '">' +
        '<div class="si-vid-head">' +
          '<span class="si-vid-k"><i class="si-vid-ico" aria-hidden="true">▶</i><b>' + esc(T('solo.vidTitle')) + '</b>' +
            '<em>' + esc(champText(m.champ) + (dur ? ' · ' + dur : '')) + '</em></span>' +
          '<span class="si-vid-tools">' +
            '<a class="si-vid-tool is-yt" href="' + esc(yt) + '" target="_blank" rel="noopener">' + esc(T('solo.vidYt')) + '</a>' +
            '<button class="si-vid-tool" type="button" data-vid-size aria-pressed="' + siVid.wide + '">' +
              esc(T(siVid.wide ? 'solo.vidSmall' : 'solo.vidWide')) + '</button>' +
            '<button class="si-vid-x" type="button" data-vid-close aria-label="' + esc(T('solo.watchReplayClose')) + '">✕</button>' +
          '</span>' +
        '</div>' +
        '<div class="si-vid-body">' +
          '<div class="si-vid-frame" id="siVidFrame"></div>' +
          '<ul class="si-vid-sum">' + rows.map(function (x) {
            return '<li><em>' + esc(x.k) + '</em><b' + (x.cls ? ' class="' + x.cls + '"' : '') + '>' + esc(x.v) + '</b></li>';
          }).join('') + '</ul>' +
        '</div>' +
        '<p class="si-vid-hint">' + esc(T('solo.vidHint')) + '</p>' +
      '</section>';
  }

  /* 플레이어를 패널 안에 붙입니다. 이미 만든 iframe 은 재렌더 때 잠깐 떼었다가 그대로 다시 붙여
   * 재생이 끊기지 않게 합니다(10명 상세를 불러오면 패널이 다시 그려지기 때문). */
  function siVidAttach() {
    var frame = $('#siVidFrame');
    if (!frame) return;
    if (siVid.node) { frame.appendChild(siVid.node); return; }
    var holder = document.createElement('div');
    holder.className = 'si-vid-embed';
    holder.id = 'siVidEmbed';
    frame.appendChild(holder);
    var vid = siVid.videoId;
    if (!vid) return;

    /* API 가 늦거나 막히면 4초 뒤 평범한 iframe 으로 대체(그때는 [크게 보기] 로만 펼칩니다). */
    siVid.makeTimer = setTimeout(function () {
      if (siVid.node || !siVid.open) return;
      var ph = $('#siVidEmbed');
      if (!ph) return;
      var f = document.createElement('iframe');
      f.src = vpSrc('video', vid) + '&autoplay=0';
      f.title = 'YouTube player';
      f.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share');
      f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      f.setAttribute('allowfullscreen', '');
      f.className = 'si-vid-iframe';
      ph.parentNode.replaceChild(f, ph);
      siVid.node = f;
    }, 4000);

    siYtAPI(function (YT) {
      if (!YT || !siVid.open || siVid.node) return;
      var ph = $('#siVidEmbed');
      if (!ph) { if (siVid.makeTimer) { clearTimeout(siVid.makeTimer); siVid.makeTimer = 0; } return; }
      try {
        siVid.player = new YT.Player(ph, {
          videoId: vid,
          playerVars: { rel: 0, playsinline: 1, modestbranding: 1 },
          events: {
            onReady: function () {
              if (siVid.makeTimer) { clearTimeout(siVid.makeTimer); siVid.makeTimer = 0; }
              try { siVid.node = siVid.player.getIframe(); } catch (e) {}
              if (siVid.node) siVid.node.classList.add('si-vid-iframe');
            },
            onStateChange: function (ev) {
              /* 1 = PLAYING — 재생이 시작되면 가로 꽉 차게 (사용자가 '작게'를 누른 뒤에는 그대로) */
              if (ev && ev.data === 1 && !siVid.userShrunk && !siVid.wide) siVidSetWide(true);
            }
          }
        });
      } catch (e) {
        siVid.player = null;
      }
    });
  }

  /* 인게임 시트(모달) */
  var lgOpenKey = null;
  function lgTeamHTML(team, ally, arenaLab) {
    var rows = (team.players || []).map(function (pl) {
      var cls = 'lg-p';
      var who = '';
      if (pl.who && pl.who.kind === 'dk') {
        cls += ' is-dk' + (pl.me ? ' is-me' : '');
        who = 'DK ' + playerNameByKey(pl.who.key);
      } else if (pl.who && pl.who.kind === 'pro') {
        cls += ' is-pro';
        who = (pl.who.team ? pl.who.team + ' ' : '') + (lang() === 'ko' ? (pl.who.nameKo || pl.who.name) : pl.who.name);
      }
      return '<li class="' + cls + '">' +
        (pl.champion ? '<img class="lg-ch" src="' + champImg(pl.champion) + '" alt="' + esc(champText(pl.champion)) + '" loading="lazy">' : '<span class="lg-ch"></span>') +
        '<span class="lg-pc"><b>' + esc(champText(pl.champion)) + '</b>' +
          '<span class="lg-sp">' + spellImg(pl.spell1) + spellImg(pl.spell2) + '</span></span>' +
        (who ? '<span class="lg-who">' + esc(who) + '</span>' : '') +
      '</li>';
    }).join('');
    return '<section class="lg-team ' + (ally ? 'is-ally' : 'is-enemy') + ' is-' + (team.side === 'blue' ? 'blue' : (team.side === 'red' ? 'red' : 'other')) + '">' +
      '<div class="lg-team-head"><span>' + T(arenaLab ? 'ingame.participants' : (ally ? 'ingame.ally' : 'ingame.enemy')) + '</span><em>' + (arenaLab ? 'ARENA' : (team.side === 'blue' ? 'BLUE' : (team.side === 'red' ? 'RED' : 'TEAM'))) + '</em></div>' +
      '<ul>' + rows + '</ul>' +
    '</section>';
  }

  function openLive(key) {
    var host = $('#lgModal');
    var body = $('#lgBody');
    if (!host || !body) return;
    var g = liveGameOf(key);
    if (!g) { closeLive(); return; }
    lgOpenKey = key;
    var p = player(key);
    $('#lgTitle').textContent = '🔴 ' + T('ingame.title') + ' · ' + pName(p);
    var myTeam = (g.me && g.me.teamId) || 100;
    var ally = (g.teams || []).filter(function (t) { return t.teamId === myTeam; })[0];
    var foes = (g.teams || []).filter(function (t) { return t.teamId !== myTeam; });
    var tags = (g.tags || []).map(function (t) { return tagHTML(t); }).join('');
    body.innerHTML =
      '<p class="lg-live"><i class="lg-dot" aria-hidden="true"></i><b>' + esc(liveModeText(g)) + '</b><span>' + esc(T('ingame.elapsed', { n: liveMinutes(g) })) + '</span></p>' +
      (tags ? '<div class="lg-tags">' + tags + '</div>' : '') +
      '<div class="lg-grid">' +
        (ally ? lgTeamHTML(ally, true, isArenaGame(g)) : '') +
        foes.map(function (t) { return lgTeamHTML(t, false, isArenaGame(g)); }).join('') +
      '</div>' +
      '<p class="lg-note">' + esc(T('ingame.note')) + '</p>';
    host.hidden = false;
    document.body.classList.add('is-sheet');
    var close = $('#lgClose');
    if (close) close.focus();
  }

  function closeLive() {
    var host = $('#lgModal');
    if (!host) return;
    host.hidden = true;
    lgOpenKey = null;
    document.body.classList.remove('is-sheet');
  }

  /* =========================================================================
     🏠 홈 인게임 카드 (v3.20.0) — 스플래시 히어로 + 지금 판 10인
     - 인게임 중인 선수가 있을 때만 MY PICK 바로 아래에 나타나고, 경기가 끝나면 사라집니다.
     - 헤더를 누르면 접기/펼치기(localStorage 저장). 여러 명이 동시에 인게임이면 칩으로 전환.
     - 액션은 '이미지 저장' + 'X에 바로 올리기' 두 개만 (OP.GG 는 뺐습니다).
     ========================================================================= */
  var IG_FOLD_KEY = 'dk.signal.igFold';
  var IG_WHO_KEY = 'dk.signal.igWho';

  function igFolded() { return store.get(IG_FOLD_KEY, '0') === '1'; }
  function igSetFolded(on) { store.set(IG_FOLD_KEY, on ? '1' : '0'); renderIgHome(); }
  function igGames() { return (LIVE.solo && LIVE.solo.liveGames) || []; }
  function igByKey(key) {
    for (var i = 0; i < PLAYERS.length; i++) if (PLAYERS[i].key === key) return PLAYERS[i];
    return null;
  }
  /* 여러 명이 인게임이면 마지막으로 고른 선수를, 없으면 첫 번째를 보여 줍니다. */
  function igSelected() {
    var list = igGames().filter(function (g) { return isCardOn(g.playerKey); });
    if (!list.length) return null;
    var want = store.get(IG_WHO_KEY, '');
    for (var i = 0; i < list.length; i++) if (list[i].playerKey === want) return list[i];
    return list[0];
  }

  function igEnemyPlayers(g) {
    var my = (g && g.me && g.me.teamId) || 100;
    var out = [];
    ((g && g.teams) || []).forEach(function (t) {
      if (t.teamId === my) return;
      (t.players || []).forEach(function (pl) { out.push(pl); });
    });
    return out;
  }
  /* 맞라인 상대·적군 5인 패널은 v3.20.0 개편에서 걷어냈습니다 — 카드는 스플래시 히어로 + 10인 아이콘으로만 구성합니다. */

  function igDkCount(g) {
    return 1 + (((g.dk && g.dk.allies) || []).length) + (((g.dk && g.dk.enemies) || []).length);
  }
  function igProCount(g) { return ((g && g.pros) || []).length; }
  /* 이번 판에서 만난 프로 — 상대 팀(⚔️ vs)과 같은 팀(🤝 with)을 모두 넣습니다.
   * v3.24.0: 칼바람·솔랭·자랭 구분 없이 같은 팀 프로도 카드에 나란히 보여 줍니다. */
  function igMatchPros(g) {
    var out = [];
    ((g && g.pros) || []).forEach(function (x) {
      if (!x) return;
      var id = (x.ally ? 'with:' : 'vs:') + (x.slug || x.name || '');
      for (var i = 0; i < out.length; i++) if (out[i].__id === id) return;
      try { x.__id = id; } catch (e) {}
      out.push(x);
    });
    return out;
  }
  /* 예전 이름 그대로 쓰는 곳이 있어 남겨 둡니다(상대 팀 프로만). */
  function igVsPros(g) {
    return igMatchPros(g).filter(function (x) { return !x.ally; });
  }
  /* v3.22.0 — 카드 안에 '⚔️ vs 킹겐 (NS)'. 만난 프로가 없는 일반 판에서는 아무것도 그리지 않습니다.
   * v3.24.0 — 같은 팀 프로는 민트 '🤝 with 페이커 (T1)' 로 나란히 붙습니다.
   * 카드에는 두 명까지 크게 보이고, 더 있으면 '+N' 으로만 표시합니다(줄바꿈으로 카드가 길어지지 않게). */
  function igVsRowHTML(g, max) {
    var list = igMatchPros(g);
    var shown = list.slice(0, max || 2);
    var html = shown.map(function (x) {
      var pro = { slug: x.slug, name: x.name, nameKo: x.nameKo, team: x.team };
      var full = proLabel(pro);
      var ally = !!x.ally;
      return '<span class="ig-vs' + (ally ? ' is-with' : '') + '" data-pro="' + esc(x.slug || x.name || '') + '" title="' +
        esc(T('ig.vsAria', { pro: full })) + '">' + T(ally ? 'mu.with' : 'mu.vs', { pro: esc(full) }) + '</span>';
    }).join('');
    if (max && list.length > shown.length) html += '<span class="ig-vs is-more">+' + (list.length - shown.length) + '</span>';
    return html;
  }
  /* 챔피언 스플래시(16:9) — Data Dragon 은 스플래시만 버전 없는 경로에 있습니다.
   * (버전이 붙은 /cdn/16.23.1/img/champion/splash/... 는 403) CORS 도 열려 있어 카드 PNG 로 그릴 수 있습니다. */
  function igChampSplash(name) {
    if (!name) return '';
    var base = (typeof DD_CDN !== 'undefined' ? DD_CDN : '').replace(/\/cdn\/[0-9.]+$/, '/cdn');
    return base + '/img/champion/splash/' + encodeURIComponent(champKey(name)) + '_0.jpg';
  }
  /* LIVE 경과 시간 mm:ss (14:22) */
  function igClock(g) {
    if (!g || !g.gameStartTime) return '00:00';
    var s = Math.max(0, Math.floor((Date.now() - Number(g.gameStartTime)) / 1000));
    return (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + pad(Math.floor((s % 3600) / 60)) + ':' + pad(s % 60);
  }
  function igStartClock(g) {
    if (!g || !g.gameStartTime) return '';
    return clockOf(new Date(Number(g.gameStartTime)));
  }
  /* 카드의 '갱신' 시각 — /api/solo 응답이 언제 것인지. 20분 넘게 낡았으면 지금 시각으로 표시합니다
   * (스냅샷 fallback 처럼 오래된 값이 '17:07 갱신'으로 남아 헷갈리지 않게). */
  function igUpdatedClock() {
    var at = LIVE.solo && LIVE.solo.fetchedAt ? Date.parse(LIVE.solo.fetchedAt) : 0;
    if (!at || !isFinite(at) || (Date.now() - at) > 20 * 60 * 1000) return clockOf(new Date());
    return clockOf(new Date(at));
  }
  function igSpellIcon(name) {
    if (!name) return '';
    var file = (typeof SPELL_IMG !== 'undefined' && SPELL_IMG[name]) ? SPELL_IMG[name] : name;
    return '<img class="vb-ico" src="' + esc((typeof DD_CDN !== 'undefined' ? DD_CDN : '') + '/img/spell/' + encodeURIComponent(file) + '.png') + '" alt="" loading="lazy">';
  }
  function igRuneIcon(path) {
    if (!path) return '';
    var base = (typeof DD_CDN !== 'undefined' ? DD_CDN : '').replace(/\/cdn\/[0-9.]+$/, '/cdn');
    return '<img class="vb-ico vb-rune" src="' + esc(base + '/img/' + path) + '" alt="" loading="lazy">';
  }
  function igRunesHTML(perks) {
    if (!perks) return '';
    if (SI_RUNE_MAP === null || SI_STYLE_MAP === null) siLoadRunes();
    var a = (SI_RUNE_MAP && perks.keystone) ? SI_RUNE_MAP[perks.keystone] : '';
    var b = (SI_STYLE_MAP && perks.subStyle) ? SI_STYLE_MAP[perks.subStyle] : '';
    if (!a && !b) return '';
    return igRuneIcon(a) + igRuneIcon(b);
  }

  /* 포지션 아이콘 — 외부 이미지 없이 그리는 SVG (탑·정글·미드·원딜·서폿) */
  var IG_POS_SVG = {
    TOP: '<path d="M12 3.2 14.3 8v9.1H9.7V8z"/><path d="M7.7 11.7h8.6"/><path d="M12 17.1v3.7"/>',
    JGL: '<path d="M20.1 4.2C11.4 4.8 5.4 9.6 5.4 15.3c0 1.7.5 3 1.2 3.9 1.3-6.4 5.7-10.6 11.3-12.1"/><path d="M4.9 20.1 12.6 12"/>',
    JUNGLE: '<path d="M20.1 4.2C11.4 4.8 5.4 9.6 5.4 15.3c0 1.7.5 3 1.2 3.9 1.3-6.4 5.7-10.6 11.3-12.1"/><path d="M4.9 20.1 12.6 12"/>',
    MID: '<path d="M12 3.1 13.9 9.5 20.4 12l-6.5 2.5L12 20.9 10.1 14.5 3.6 12l6.5-2.5z"/>',
    BOT: '<circle cx="12" cy="12" r="6.1"/><path d="M12 2.7v3.3M12 18v3.3M2.7 12H6M18 12h3.3"/>',
    SUP: '<path d="M12 3.3 18.9 6v5.5c0 4.2-2.8 7.6-6.9 9.2-4.1-1.6-6.9-5-6.9-9.2V6z"/><path d="M12 9v5.4M9.3 11.7h5.4"/>'
  };
  function igPosIcon(pos) {
    var key = String(pos || 'TOP').toUpperCase();
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      (IG_POS_SVG[key] || IG_POS_SVG.TOP) + '</svg>';
  }

  /* 티어 엠블럼 — 색만 티어별로 바꾼 작은 보석 SVG */
  var IG_TIER_COLOR = {
    IRON: '#8A8F98', BRONZE: '#B87B4C', SILVER: '#C6D0DA', GOLD: '#E3B24A', PLATINUM: '#58C7B6',
    EMERALD: '#3FC98A', DIAMOND: '#7EA6FF', MASTER: '#B36BE0', GRANDMASTER: '#E0485E',
    CHALLENGER: '#7CE0F0', UNRANKED: '#94A3B8'
  };
  function igTierEmblem(p) {
    var key = String((p && (p.tierKey || p.tier)) || '').toUpperCase();
    var color = IG_TIER_COLOR[key] || IG_TIER_COLOR.UNRANKED;
    return '<svg class="vb-emb" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M12 1.9 20.4 8.6 12 22.1 3.6 8.6z" fill="' + color + '"/>' +
      '<path d="M12 1.9 20.4 8.6H3.6z" fill="#FFFFFF" opacity=".30"/>' +
      '<path d="M12 1.9v20.2l8.4-13.5z" fill="#000000" opacity=".20"/>' +
    '</svg>';
  }

  /* 히어로 부제 — 실제로 가진 판 기록만 씁니다(없는 숫자는 만들지 않음).
   *  ① 인게임 챔피언이 최근 판에 2판 이상 있으면 그 챔피언 성적
   *  ② 없으면 최근 솔랭 전체 집계  ③ 그것도 없으면 null */
  function igRecentLine(p, champ) {
    var ms = (p && Array.isArray(p.matches)) ? p.matches : [];
    if (!ms.length) return null;
    var key = champ ? champKey(champ) : '';
    var n = 0, w = 0;
    ms.forEach(function (m) {
      if (m && m.champ && key && champKey(m.champ) === key) { n++; if (m.win) w++; }
    });
    if (n >= 2) return T('ig.champRecent', { n: n, w: w, r: Math.round((w / n) * 100) });
    var all = ms.filter(function (m) { return m && m.champ; });
    if (!all.length) return null;
    var w2 = all.filter(function (m) { return !!m.win; }).length;
    return T('ig.soloRecent', { n: all.length, w: w2, r: Math.round((w2 / all.length) * 100) });
  }

  /* 티어 · LP · 승률 · 전적 한 줄 */
  function igTierLine(p) {
    var parts = [esc(tierText(p)), esc(lpText(p))];
    var rec = '';
    if (p.wins != null && p.losses != null) {
      var total = p.wins + p.losses;
      parts.push(esc(T('winrate', { r: total ? Math.round((p.wins / total) * 100) : 0 })));
      rec = '(' + esc(wl(p.wins, p.losses)) + ')';
    } else if (p.record) {
      return esc(String(p.record).split('·')[0].trim());
    }
    return parts.join(' · ') + (rec ? ' ' + rec : '');
  }

  var IG_INFO_IC = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.4" stroke="currentColor" stroke-width="1.9"/><path d="M12 8.2v4.6M12 15.6v.2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>';
  var IG_TEN_IC = '<svg class="ic" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="9" cy="8.4" r="3.1" stroke="currentColor" stroke-width="1.9"/><path d="M3.4 19.2c0-3 2.5-5.1 5.6-5.1s5.6 2.1 5.6 5.1" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M16.2 6.1a3 3 0 0 1 0 5.6M17.4 14.6c1.9.5 3.2 2.2 3.2 4.6" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>';
  var IG_CAM_IC = '<svg class="ic" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4.2 8.7A2.7 2.7 0 0 1 6.9 6h1.2l1-1.7h5.8l1 1.7h1.2a2.7 2.7 0 0 1 2.7 2.7v7.6A2.7 2.7 0 0 1 17.1 19H6.9a2.7 2.7 0 0 1-2.7-2.7z" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><circle cx="12" cy="12.4" r="3.2" stroke="currentColor" stroke-width="1.9"/></svg>';
  var IG_X_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.1 3h4.7l4.2 5.6L16.9 3h3.6l-6.6 8.2L21.3 21h-4.7l-4.5-6-5.4 6H3.1l7.1-8.6z" fill="currentColor"/></svg>';

  function igCardHTML(g) {
    var p = igByKey(g.playerKey) || current();
    var me = g.me || {};
    var champ = me.champion || '';
    var champName = champText(champ);
    var fold = igFolded();
    var list = igGames().filter(function (row) { return isCardOn(row.playerKey); });
    var foes = igEnemyPlayers(g);
    var pos = pPos(p);
    var sub = [liveModeText(g), pos, champName].filter(Boolean).join(' · ');

    var html = '<button class="ig-head" type="button" data-ig-fold aria-expanded="' + (!fold) + '"' +
      ' aria-label="' + esc(T(fold ? 'ig.unfoldAria' : 'ig.foldAria')) + '">' +
      '<span class="ig-hl">' +
        '<b class="hc-title"><i class="hc-em is-ig" aria-hidden="true"><i class="ig-em-dot"></i></i>' + esc(T('ig.title', { name: pName(p) })) +
          ((function (a) { return a && a.role === 'alt' ? acctTagHTML(a, 'is-head') : ''; })(igAcct(g, p))) + '</b>' +
        '<span class="hs-sub">' + esc(sub) + '</span>' +
      '</span>' +
      '<span class="ig-fold">' + esc(T(fold ? 'ig.unfold' : 'ig.fold')) + '<i aria-hidden="true">' + (fold ? '▾' : '▴') + '</i></span>' +
    '</button>';

    /* 여러 명이 동시에 인게임이면 선수 전환 칩 */
    if (list.length > 1) {
      html += '<div class="ig-switch" role="tablist" aria-label="' + esc(T('ig.switchAria')) + '">' +
        list.map(function (row) {
          var rp = igByKey(row.playerKey);
          var on = row.playerKey === g.playerKey;
          return '<button class="ig-chip' + (on ? ' is-on' : '') + '" type="button" role="tab" aria-selected="' + on + '"' +
            ' data-ig-who="' + esc(row.playerKey) + '">' + esc(rp ? pName(rp) : row.playerKey) + '</button>';
        }).join('') +
      '</div>';
    }

    var vsHTML = igVsRowHTML(g, 2);
    var hero = '<div class="vb-hero">' +
      '<img class="vb-art" src="' + esc(igChampSplash(champ)) + '" alt="" aria-hidden="true">' +
      '<span class="vb-veil" aria-hidden="true"></span>' +
      '<div class="vb-top">' +
        (liveModeKey(g) === 'aram' ? '<span class="vb-mode">❄️ ' + esc(T('nf.mAram')) + '</span>' : '') +
        (isArenaGame(g) ? '<span class="vb-mode is-arena">🏟️ ' + esc(T(isArena3(g) ? 'nf.mArena3' : 'nf.mArena')) + '</span>' : '') +
        '<span class="vb-live"><i class="live-dot" aria-hidden="true"></i>LIVE <b>' + esc(igClock(g)) + '</b></span>' +
        (igStartClock(g) ? '<span class="vb-start">' + esc(T('ig.start', { time: igStartClock(g) })) + '</span>' : '') +
      '</div>' +
      /* v3.22.0 — 챔피언명·알약·매치업·선수·티어를 하단 어두운 영역으로 내렸습니다.
       *   위에는 🔴 LIVE · 시작 시각만 남겨 챔피언 얼굴과 상반신을 가리지 않습니다.
       * v3.24.0 — 같은 팀 프로까지 두 명이 되면 320~360px 에서도 한 줄로: .is-wide */
      '<div class="vb-stack">' +
        (champName ? '<b class="vb-champ">' + esc(champName) + '</b>' : '') +
        '<span class="vb-tags' + (igMatchPros(g).length > 1 ? ' is-wide' : '') + '">' + vsHTML +
          (liveModeKey(g) === 'aram' ? '' : (isArenaGame(g)
            ? '<i>' + esc(pos) + '</i><i class="is-arena-tag">🏟️ ' + esc(T(isArena3(g) ? 'nf.mArena3' : 'nf.mArena')) + '</i>'
            : '<i>' + esc(pos) + '</i><i>' + esc(liveModeText(g)) + '</i>')) + '</span>' +
        '<div class="vb-center">' +
          '<span class="vb-pos" title="' + esc(pos) + '" aria-label="' + esc(pos) + '">' + igPosIcon(p.pos) + '</span>' +
          '<div class="vb-id"><b class="vb-tm">DK</b>' + esc(pName(p)) + '<img class="vb-dk" src="./logo/dpluskia.svg" alt="" aria-hidden="true">' + '</div>' +
        '</div>' +
        '<span class="vb-tier">' + igTierEmblem(p) + '<span>' + igTierLine(p) + '</span></span>' +
      '</div>' +
      '<div class="vb-bot">' +
        '<span class="vb-cl">' + igSpellIcon(me.spell1) + igSpellIcon(me.spell2) + '</span>' +
        '<span class="vb-cl">' + igRunesHTML(me.perks) + '</span>' +
      '</div>' +
    '</div>';

    var meta = '<div class="vb-meta">' +
      '<i class="dotp" aria-hidden="true"></i>' + esc(T('ig.metaDk', { n: igDkCount(g) })) +
      '<i class="dotp pro" aria-hidden="true"></i>' + esc(T('ig.metaPro', { n: igProCount(g) })) +
      '<span class="vb-upd">' + esc(T('ig.updated', { time: igUpdatedClock() })) + '</span>' +
    '</div>';

    /* 시안 — 아레나(6팀×3인=18명 등)는 10인 고정 문구 대신 모드 인원으로 셉니다
     * (Spectator-V5 는 아레나에서 팀 구분을 주지 않아 참가자 18명을 한 팀으로 내려줌 → '아군 5 · 적군 0' 오류). */
    var arenaF = isArenaGame(g) ? arenaFormat(g) : null;
    var tenLbl = arenaF ? T('ig.tenArena', { n: arenaF.n }) : T('ig.ten');
    var tenSub = arenaF ? T('ig.tenSubArena', { t: arenaF.teams, s: arenaF.size, n: arenaF.n })
                         : T('ig.tenSub', { a: 5, b: foes.length });

    /* v3.22.0 — 홈 안에서 펼치지 않고 경기로그 탭의 그 선수 '지금 인게임' 섹션으로 보냅니다. */
    var ten = '<button class="vb-ten" type="button" data-ig-log="' + esc(g.playerKey) + '">' +
      IG_TEN_IC + '<b>' + esc(tenLbl) + '</b>' +
      '<span class="n">' + esc(tenSub) + '</span>' +
      '<span class="go">' + esc(T('ig.tenGo')) + '<i aria-hidden="true">→</i></span>' +
    '</button>';
    var arenaNote = arenaF
      ? '<p class="ig-arena-note"><span class="ian-ic" aria-hidden="true">🏟️</span><b>' + esc(T('ig.arenaNote')) + '</b><span class="sub">' + esc(T('ig.arenaNoteSub')) + '</span></p>'
      : '';

    /* v3.22.0 — 📸 이미지 저장 · 𝕏 X 바로 올리기 (경기가 끝나면 카드 전체와 함께 사라집니다) */
    var acts = '<div class="ig-acts">' +
      '<button class="ig-act" type="button" data-ig-save aria-label="' + esc(T('ig.saveAria')) + '">' +
        IG_CAM_IC + '<span>' + esc(T('ig.save')) + '</span></button>' +
      '<button class="ig-act is-x" type="button" data-ig-share aria-label="' + esc(T('ig.shareAria')) + '">' +
        IG_X_IC + '<span>' + esc(T('ig.share')) + '</span></button>' +
    '</div>';

    html += '<div class="ig-body"' + (fold ? ' hidden' : '') + '>' + hero + arenaNote + meta + ten + acts +
      '<p class="ig-auto">' + IG_INFO_IC + '<span>' + esc(T('ig.auto')) + '</span></p>' +
    '</div>';
    return html;
  }

  var igLastHTML = '';
  function renderIgHome() {
    var host = $('#igHomeCard');
    if (!host) return;
    var g = igSelected();
    if (!g) {
      if (!host.hidden) { host.hidden = true; host.innerHTML = ''; }
      igLastHTML = '';
      return;
    }
    var html = igCardHTML(g);
    if (html !== igLastHTML) { host.innerHTML = html; igLastHTML = html; }
    host.hidden = false;
    host.classList.add('has-live');
    /* X 공유 시트가 한 번에 뜨도록 카드 PNG 를 미리 그려 둡니다(백그라운드). */
    igWarmCanvas(g);
    /* 다른 카드가 자리를 잡은 뒤 높이가 바뀌었을 수 있어 PC 3열 배치를 한 번 다시 맞춥니다. */
    if (isWideHome()) {
      var list = homeCfg.order.filter(function (id) { return homeOn(id) && !!homeNodes[id]; })
        .map(function (id) { return homeNodes[id]; });
      requestAnimationFrame(function () { measureHomeLanes(list); });
    }
  }

  /* =========================================================================
     경기로그의 '지금 인게임' 섹션 (v3.22.0)
     - 홈 카드의 '지금 판 10인 보기 →' 를 누르면 경기로그 탭의 그 선수 섹션으로 보냅니다.
     - 홈 카드 안에서 길게 펼치지 않고, 경기로그에서 같은 10인 정보를 봅니다.
     ========================================================================= */
  function renderLogIg() {
    var host = $('#logIgCard');
    if (!host) return;
    var p = current();
    var g = liveGameOf(p.key);
    if (!g) {
      if (!host.hidden) { host.hidden = true; host.innerHTML = ''; }
      return;
    }
    var me = g.me || {};
    var myTeam = me.teamId || 100;
    var ally = (g.teams || []).filter(function (t) { return t.teamId === myTeam; })[0];
    var foes = (g.teams || []).filter(function (t) { return t.teamId !== myTeam; });
    var vsHTML = igVsRowHTML(g, 3);
    host.innerHTML =
      '<div class="log-ig-head">' +
        '<b class="log-ig-t"><i class="log-ig-dot" aria-hidden="true"></i>' + esc(T('logig.title', { name: pName(p) })) + '</b>' +
        '<span class="log-ig-mode">' + esc([liveModeText(g), champText(me.champion || ''), igClock(g)].filter(Boolean).join(' · ')) + '</span>' +
      '</div>' +
      (vsHTML ? '<div class="log-ig-vs">' + vsHTML + '</div>' : '') +
      '<div class="lg-grid">' +
        (ally ? lgTeamHTML(ally, true, isArenaGame(g)) : '') +
        foes.map(function (t) { return lgTeamHTML(t, false, isArenaGame(g)); }).join('') +
      '</div>' +
      '<p class="ig-auto">' + IG_INFO_IC + '<span>' + esc(T('logig.note')) + '</span></p>';
    host.hidden = false;
  }

  /* 홈 카드 → 경기로그 이동: 그 선수를 고르고, 경기로그(솔로랭크)를 열고, 인게임 섹션으로 스크롤합니다. */
  function igGoLog(key) {
    if (key && igByKey(key)) selectPlayer(key);
    if (mtState.view !== 'solo') mtSetView('solo');
    renderLogIg();
    switchTab('solo', { keepScroll: true });
    setTimeout(function () {
      var card = $('#logIgCard');
      if (!card || card.hidden) return;
      /* 상단 고정 내비(브랜드 줄 + 탭)에 가리지 않게 그 높이만큼 빼고 내려갑니다. */
      var nav = document.querySelector('.tabs');
      var gap = nav ? Math.max(0, nav.getBoundingClientRect().bottom) : 0;
      var top = card.getBoundingClientRect().top + window.scrollY - gap - 10;
      try { window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' }); } catch (e) { window.scrollTo(0, Math.max(0, top)); }
      card.classList.add('is-flash');
      setTimeout(function () { card.classList.remove('is-flash'); }, 1800);
    }, 90);
  }

  /* =========================================================================
     📸 인게임 카드 PNG (1080×1350) · 𝕏 X 바로 올리기 (v3.22.0)
     - 화면 카드와 같은 재료(스플래시 · 챔피언명 · vs 프로 · 스펠/룬 · 티어 · 10인)로 공유용 카드를 그립니다.
     - 모바일은 navigator.share(이미지+글), 공유가 없는 브라우저는 이미지 저장 + X 글쓰기 창.
     ========================================================================= */
  function igTierPlain(p) {
    var parts = [tierText(p), lpText(p)];
    if (p.wins != null && p.losses != null) {
      var total = p.wins + p.losses;
      parts.push(T('winrate', { r: total ? Math.round((p.wins / total) * 100) : 0 }));
      parts.push('(' + wl(p.wins, p.losses) + ')');
    } else if (p.record) {
      return String(p.record).split('·')[0].trim();
    }
    return parts.filter(Boolean).join(' · ');
  }

  function igShareText(g) {
    var p = igByKey(g.playerKey) || current();
    var me = g.me || {};
    return T('ig.shareText', {
      name: pName(p), champ: champText(me.champion || ''), mode: liveModeText(g),
      n: igClock(g), tier: igTierPlain(p), lp: '', url: 'https://dk-signal.vercel.app'
    }).replace(/\s+$/, '');
  }

  function igShareFileName(g) {
    var p = igByKey(g.playerKey) || current();
    var me = g.me || {};
    return 'dk-signal-ingame-' + (p.key || 'player') + '-' + (champKey(me.champion || '') || 'pick') + '.png';
  }

  /* 공유 카드용 이미지 로더 — DDragon 은 CORS 를 열어 주지만 crossOrigin 을 지정하지 않으면
   * 캔버스가 오염(tainted)되어 PNG 로 내보낼 수 없습니다. */
  function igLoadImage(src) {
    return new Promise(function (resolve) {
      if (!src) { resolve(null); return; }
      var im = new Image();
      im.crossOrigin = 'anonymous';
      im.decoding = 'async';
      im.onload = function () { resolve(im); };
      im.onerror = function () { resolve(null); };
      im.src = src;
    });
  }

  /* 공유 카드에 필요한 이미지 — 스플래시 · 로고 · 스펠 2 · 룬 2 · 10인 챔피언 아이콘 */
  function igCardAssets(g) {
    var me = g.me || {};
    var dd = (typeof DD_CDN !== 'undefined' ? DD_CDN : '');
    var base = dd.replace(/\/cdn\/[0-9.]+$/, '/cdn');
    function spellUrl(name) {
      if (!name) return Promise.resolve(null);
      var file = (typeof SPELL_IMG !== 'undefined' && SPELL_IMG[name]) ? SPELL_IMG[name] : name;
      return igLoadImage(dd + '/img/spell/' + encodeURIComponent(file) + '.png');
    }
    function runeUrl(path) { return path ? igLoadImage(base + '/img/' + path) : Promise.resolve(null); }
    if (SI_RUNE_MAP === null || SI_STYLE_MAP === null) siLoadRunes();
    var perks = me.perks || {};
    var runeA = (SI_RUNE_MAP && perks.keystone) ? SI_RUNE_MAP[perks.keystone] : '';
    var runeB = (SI_STYLE_MAP && perks.subStyle) ? SI_STYLE_MAP[perks.subStyle] : '';
    var icons = [];
    (g.teams || []).forEach(function (t) {
      (t.players || []).forEach(function (pl) { if (pl.champion) icons.push(igLoadImage(champImg(pl.champion))); });
    });
    return Promise.all([
      igLoadImage(igChampSplash(me.champion)), igLoadImage('./logo/dpluskia.svg'),
      spellUrl(me.spell1), spellUrl(me.spell2), runeUrl(runeA), runeUrl(runeB)
    ].concat(icons)).then(function (res) {
      return {
        art: res[0], logo: res[1], spell1: res[2], spell2: res[3], runeA: res[4], runeB: res[5],
        champs: res.slice(6)
      };
    });
  }

  function igDrawShare(ctx, g, C, A) {
    var W = 1080, H = 1350;
    var p = igByKey(g.playerKey) || current();
    var me = g.me || {};
    var champ = champText(me.champion || '');
    var pos = pPos(p);
    var heroX = 64, heroY = 196, heroW = 952, heroH = 857, heroR = 30;
    var heroB = heroY + heroH;

    scBg(ctx, W, H);
    scHeader(ctx, A.logo, C, T('ig.kicker'), window.I18N.feedDate(new Date()));

    /* 스플래시 히어로 */
    ctx.save();
    roundRect(ctx, heroX, heroY, heroW, heroH, heroR);
    ctx.clip();
    ctx.fillStyle = '#08131A';
    ctx.fillRect(heroX, heroY, heroW, heroH);
    if (A.art) {
      var iw = A.art.naturalWidth || A.art.width || 1;
      var ih = A.art.naturalHeight || A.art.height || 1;
      var s = Math.max(heroW / iw, heroH / ih);
      var dw = iw * s, dh = ih * s;
      ctx.drawImage(A.art, heroX + (heroW - dw) / 2, heroY + (heroH - dh) * 0.18, dw, dh);
    }
    var veil = ctx.createLinearGradient(0, heroY, 0, heroB);
    veil.addColorStop(0, 'rgba(4,12,16,.55)');
    veil.addColorStop(.20, 'rgba(4,12,16,.05)');
    veil.addColorStop(.40, 'rgba(4,12,16,0)');
    veil.addColorStop(.60, 'rgba(4,12,16,.26)');
    veil.addColorStop(.78, 'rgba(4,12,16,.66)');
    veil.addColorStop(1, 'rgba(4,12,16,.95)');
    ctx.fillStyle = veil;
    ctx.fillRect(heroX, heroY, heroW, heroH);
    ctx.restore();

    /* LIVE · 시작 시각 */
    var cy = heroY + 36;
    var liveTxt = 'LIVE ' + igClock(g);
    ctx.font = scFont(20, 900);
    var lw = ctx.measureText(liveTxt).width + 60;
    roundRect(ctx, heroX + 22, cy - 18, lw, 36, 18);
    ctx.fillStyle = 'rgba(255,60,80,.94)';
    ctx.fill();
    ctx.fillStyle = '#FFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.beginPath(); ctx.arc(heroX + 42, cy, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillText(liveTxt, heroX + 56, cy + 1);
    if (igStartClock(g)) {
      var st = T('ig.start', { time: igStartClock(g) });
      ctx.font = scFont(18, 700);
      var stw = ctx.measureText(st).width + 34;
      roundRect(ctx, heroX + heroW - 22 - stw, cy - 17, stw, 34, 17);
      ctx.fillStyle = 'rgba(6,14,18,.58)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.92)';
      ctx.fillText(st, heroX + heroW - 22 - stw + 17, cy + 1);
    }
    ctx.textBaseline = 'alphabetic';

    /* v3.22.0 — 글자는 모두 하단 어두운 영역으로 (상단에는 LIVE · 시작만) */
    ctx.textBaseline = 'alphabetic';

    /* 하단 스택: 챔피언명 → 매치업/알약 → DK 선수 · 로고 → 티어 */
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFF';
    ctx.font = scFont(50, 900);
    ctx.fillText(fitText(ctx, champ, heroW - 260, 50, 900), heroX + heroW / 2, heroB - 206);

    /* ⚔️ vs 프로 — 이번 판에 다른 팀 프로가 없으면 아무것도 그리지 않습니다. */
    var pros = igVsPros(g).slice(0, 2);
    var tagRowY = heroB - 132;
    if (pros.length) {
      ctx.font = scFont(21, 900);
      var labels = pros.map(function (x) { return 'vs ' + proLabel(x); });
      var ws = labels.map(function (t) { return ctx.measureText(t).width + 40; });
      var total = ws.reduce(function (a, b) { return a + b; }, 0) + (labels.length - 1) * 10;
      var bx = heroX + (heroW - total) / 2;
      labels.forEach(function (t, i) {
        roundRect(ctx, bx, heroB - 190, ws[i], 38, 19);
        ctx.fillStyle = 'rgba(255,176,92,.22)'; ctx.fill();
        ctx.strokeStyle = 'rgba(255,196,107,.55)'; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.fillStyle = '#FFD79A';
        ctx.textAlign = 'center';
        ctx.fillText(t, bx + ws[i] / 2, heroB - 164);
        bx += ws[i] + 10;
      });
    }

    /* 포지션 · 모드 */
    var tags = [pos, liveModeText(g)].filter(Boolean);
    ctx.font = scFont(19, 800);
    var tws = tags.map(function (t) { return ctx.measureText(t).width + 32; });
    var ttotal = tws.reduce(function (a, b) { return a + b; }, 0) + (tags.length - 1) * 8;
    var tx = heroX + (heroW - ttotal) / 2;
    tags.forEach(function (t, i) {
      roundRect(ctx, tx, tagRowY - 15, tws[i], 30, 15);
      ctx.fillStyle = 'rgba(6,14,18,.5)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.20)'; ctx.lineWidth = 1.3; ctx.stroke();
      ctx.fillStyle = '#DFF8F5';
      ctx.textAlign = 'center';
      ctx.fillText(t, tx + tws[i] / 2, tagRowY + 7);
      tx += tws[i] + 8;
    });

    /* 스펠(좌하) · 룬(우하) */
    var ico = 58, gap = 10;
    var icoY = heroB - 26 - ico;
    [A.spell1, A.spell2].forEach(function (im, i) {
      if (!im) return;
      var ix = heroX + 26 + i * (ico + gap);
      ctx.save();
      roundRect(ctx, ix, icoY, ico, ico, ico / 2); ctx.clip();
      ctx.drawImage(im, ix, icoY, ico, ico);
      ctx.restore();
      ctx.beginPath(); ctx.arc(ix + ico / 2, icoY + ico / 2, ico / 2 - 1, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,.30)'; ctx.lineWidth = 2; ctx.stroke();
    });
    [A.runeA, A.runeB].forEach(function (im, i) {
      if (!im) return;
      var ix = heroX + heroW - 26 - ico - i * (ico + gap);
      ctx.save();
      roundRect(ctx, ix, icoY, ico, ico, ico / 2); ctx.clip();
      ctx.drawImage(im, ix, icoY, ico, ico);
      ctx.restore();
      ctx.beginPath(); ctx.arc(ix + ico / 2, icoY + ico / 2, ico / 2 - 1, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(136,219,225,.46)'; ctx.lineWidth = 2; ctx.stroke();
    });

    /* 하단 중앙: DK · 선수명 · 로고 / 티어 · LP · 승률 */
    var name = pName(p);
    ctx.font = scFont(38, 900);
    var nameW = ctx.measureText(name).width;
    ctx.font = scFont(30, 900);
    var dkW = ctx.measureText('DK').width;
    /* 로고(484×205)는 비율을 지켜 그립니다 — 늘리면 납작한 흰 네모처럼 보입니다. */
    var logoH = A.logo ? 20 : 0;
    var logoW = (A.logo && (A.logo.naturalWidth || A.logo.width)) ? logoH * ((A.logo.naturalWidth || A.logo.width) / (A.logo.naturalHeight || A.logo.height || 1)) : 0;
    var totalW = dkW + 14 + nameW + (logoW ? 14 + logoW : 0);
    var cx = heroX + heroW / 2;
    var sx = cx - totalW / 2;
    ctx.textAlign = 'left';
    ctx.font = scFont(30, 900); ctx.fillStyle = scPoint().c1;
    ctx.fillText('DK', sx, heroB - 64);
    ctx.font = scFont(38, 900); ctx.fillStyle = '#FFF';
    ctx.fillText(name, sx + dkW + 14, heroB - 63);
    if (logoW) {
      ctx.save();
      try { ctx.filter = 'brightness(0) invert(1)'; } catch (e) {}
      ctx.drawImage(A.logo, sx + dkW + 14 + nameW + 14, heroB - 68, logoW, logoH);
      ctx.restore();
    }
    ctx.textAlign = 'center';
    ctx.font = scFont(19, 700);
    ctx.fillStyle = 'rgba(255,255,255,.82)';
    ctx.fillText(fitText(ctx, igTierPlain(p), heroW - 250, 19, 700), cx, heroB - 30);

    /* 메타 줄 */
    var metaY = heroB + 42;
    ctx.textAlign = 'left';
    ctx.font = scFont(21, 700);
    var dkMeta = T('ig.metaDk', { n: igDkCount(g) });
    var proMeta = T('ig.metaPro', { n: igProCount(g) });
    ctx.beginPath(); ctx.arc(heroX + 6, metaY - 7, 5, 0, Math.PI * 2); ctx.fillStyle = C.mint; ctx.fill();
    ctx.fillStyle = C.ink2; ctx.fillText(dkMeta, heroX + 20, metaY);
    var mw = ctx.measureText(dkMeta).width;
    ctx.beginPath(); ctx.arc(heroX + 44 + mw, metaY - 7, 5, 0, Math.PI * 2); ctx.fillStyle = C.red; ctx.fill();
    ctx.fillStyle = C.ink2; ctx.fillText(proMeta, heroX + 58 + mw, metaY);
    ctx.textAlign = 'right';
    ctx.font = scFont(18, 600); ctx.fillStyle = C.dim;
    ctx.fillText(T('ig.updated', { time: igUpdatedClock() }), heroX + heroW, metaY);

    /* 지금 판 10인 */
    ctx.textAlign = 'left';
    ctx.font = scFont(22, 800); ctx.fillStyle = C.ink;
    ctx.fillText(T('ig.tenHead'), heroX + 4, metaY + 48);
    var imgs = (A.champs || []).filter(Boolean);
    var isz = 62, igp = 7, div = 26;
    var rowW = imgs.length * isz + Math.max(0, imgs.length - 1) * igp + (imgs.length > 5 ? div - igp : 0);
    var ix0 = heroX + (heroW - rowW) / 2;
    var iy0 = metaY + 64;
    imgs.forEach(function (im, i) {
      var ix = ix0 + i * (isz + igp) + (i >= 5 ? div - igp : 0);
      ctx.save();
      roundRect(ctx, ix, iy0, isz, isz, 12); ctx.clip();
      ctx.fillStyle = C.panel; ctx.fillRect(ix, iy0, isz, isz);
      ctx.drawImage(im, ix, iy0, isz, isz);
      ctx.restore();
      roundRect(ctx, ix, iy0, isz, isz, 12);
      ctx.strokeStyle = i === 0 ? C.mint : C.line2;
      ctx.lineWidth = i === 0 ? 2 : 1.2;
      ctx.stroke();
    });

    /* 꼬리말 */
    var fy = iy0 + isz + 72;
    ctx.strokeStyle = C.line; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(heroX, fy - 34); ctx.lineTo(heroX + heroW, fy - 34); ctx.stroke();
    ctx.textAlign = 'left';
    ctx.font = scFont(24, 900); ctx.fillStyle = C.ink;
    ctx.fillText('DK SIGNAL', heroX, fy);
    var bw = ctx.measureText('DK SIGNAL').width;
    ctx.font = scFont(19, 600); ctx.fillStyle = C.dim;
    ctx.fillText('dk-signal.vercel.app', heroX + bw + 14, fy);
    ctx.textAlign = 'right';
    ctx.font = scFont(19, 800); ctx.fillStyle = C.mint;
    ctx.fillText('#DK #딮기시그널', heroX + heroW, fy);
  }

  /* 같은 판이면 같은 그림을 다시 그리지 않도록 1분 단위로만 재사용합니다(경과 시간 표시). */
  var igCardCache = { key: '', canvas: null };
  function igCanvasKey(g) {
    return [g.playerKey, g.gameId || 0, (g.me && g.me.champion) || '', igVsPros(g).length, lang(),
      Math.floor(Date.now() / 60000)].join('|');
  }
  function igShareCanvas(g) {
    var key = igCanvasKey(g);
    if (igCardCache.key === key && igCardCache.canvas) return Promise.resolve(igCardCache.canvas);
    return ensureFont().then(function () { return igCardAssets(g); }).then(function (A) {
      var canvas = document.createElement('canvas');
      canvas.width = 1080; canvas.height = 1350;
      igDrawShare(canvas.getContext('2d'), g, scColors(), A);
      igCardCache = { key: key, canvas: canvas };
      return canvas;
    });
  }

  var igWarmTimer = 0;
  function igWarmCanvas(g) {
    if (igWarmTimer) clearTimeout(igWarmTimer);
    igWarmTimer = setTimeout(function () {
      igWarmTimer = 0;
      try { igShareCanvas(g).catch(function () {}); } catch (e) {}
    }, 1500);
  }

  function igSaveImage(g) {
    igShareCanvas(g).then(function (canvas) {
      if (!canvas.toBlob) { toast(T('ig.saveFail')); return; }
      canvas.toBlob(function (blob) {
        if (!blob) { toast(T('ig.saveFail')); return; }
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = igShareFileName(g);
        document.body.appendChild(a); a.click();
        setTimeout(function () { a.remove(); URL.revokeObjectURL(url); }, 4000);
        toast(T('ig.saved'));
      }, 'image/png');
    }).catch(function (e) { if (window.console) console.warn('igSave', e && e.message, e && e.stack); toast(T('ig.saveFail')); });
  }

  function igOpenX(text) {
    try { window.open('https://x.com/intent/post?text=' + encodeURIComponent(text), '_blank', 'noopener'); } catch (e) {}
  }

  function igShareToX(g) {
    var text = igShareText(g);
    var canFiles = !!(navigator.canShare && navigator.share);
    if (!canFiles) {
      /* 공유 시트가 없는 브라우저: 이미지를 저장하고 X 글쓰기 창을 엽니다. */
      igSaveImage(g);
      igOpenX(text);
      toast(T('ig.shareSaved'));
      return;
    }
    igShareCanvas(g).then(function (canvas) {
      if (!canvas.toBlob) { igOpenX(text); return; }
      canvas.toBlob(function (blob) {
        if (!blob) { igOpenX(text); return; }
        try {
          var file = new File([blob], igShareFileName(g), { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            navigator.share({ files: [file], text: text }).catch(function () {});
            return;
          }
        } catch (e) {}
        igOpenX(text);
      }, 'image/png');
    }).catch(function () { igOpenX(text); });
  }

  /* ---------- 영상 탭 (생중계 · 방송국 · 하이라이트 · 다시보기) ---------- */
  function ytWatch(id) { return 'https://www.youtube.com/watch?v=' + id; }
  function ytThumb(id) { return 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg'; }

  /* 공식 채널 4곳 (2026-11-27 확인) */
  var VIDEO_CHANNELS = [
    { url: CHANNELS.lckChzzk, name: 'CHZZK', cls: 'is-chzzk', sub: 'video.chanLckChzzk', aria: 'video.chzzkAria' },
    { url: CHANNELS.lckSoop, name: 'SOOP', cls: 'is-soop', sub: 'video.chanLckSoop', aria: 'video.soopAria' },
    { url: CHANNELS.lckYoutube, name: 'YouTube', cls: 'is-youtube', sub: 'video.chanLckYt', aria: 'video.youtubeAria' },
    { url: CHANNELS.dkYoutube, name: 'YouTube', cls: 'is-youtube', sub: 'video.chanDkYt', aria: 'video.dkYtAria' }
  ];

  function renderVideoChannels() {
    var host = $('#videoChannels');
    if (host) {
      host.innerHTML = VIDEO_CHANNELS.map(function (c) {
        return '<a class="chan ' + c.cls + '" href="' + c.url + '" target="_blank" rel="noopener" aria-label="' + esc(T(c.aria)) + '">' +
          '<span class="chan-top"><i class="dot"></i>' + c.name + '<span class="chan-go" aria-hidden="true">↗</span></span>' +
          '<span class="chan-sub">' + esc(T(c.sub)) + '</span>' +
        '</a>';
      }).join('');
    }

    var data = LIVE.official;
    var line = $('#videoNextLine');
    if (line) {
      var next = data && data.ok ? data.next : null;
      if (next) {
        var opp = (next.opponent && (next.opponent.code || next.opponent.name)) || 'TBD';
        line.className = 'next-line';
        line.innerHTML = '<i class="nl-dot" aria-hidden="true"></i><b>' + T('official.next') + '</b> DK vs ' + esc(opp) +
          '<span class="nl-sub">' + esc(eventDate(next)) + ' ' + esc(next.time || '') + '</span>';
      } else {
        line.className = 'next-line is-empty';
        line.innerHTML = '<b>' + T('official.next') + '</b><span class="nl-sub">' + T('video.noNext') + '</span>';
      }
    }

    /* 방송 중인 선수는 위 LIVE NOW 히어로(#liveHero)가 맡습니다. */
  }

  /* ---------- ③ LIVE NOW · 선수 방송 히어로 ----------
   * /api/live 가 방송 중이라고 하면 방제·썬네일·시청자·경과 시간을 크게 보여 주고,
   * 전원 오프라인이면 같은 자리에 컴팩트한 오프라인 바를 둡니다. */
  function fmtCount(n) {
    var v = Number(n) || 0;
    var loc = lang() === 'ko' ? 'ko-KR' : (lang() === 'ja' ? 'ja-JP' : (lang() === 'zh' ? 'zh-CN' : (lang() === 'tw' ? 'zh-TW' : (lang() === 'es' ? 'es-ES' : (lang() === 'pt' ? 'pt-BR' : (lang() === 'th' ? 'th-TH' : (lang() === 'id' ? 'id-ID' : 'en-US')))))));
    try { return v.toLocaleString(loc); } catch (e) { return String(v); }
  }

  /* 방송 시작 후 경과 시간 (01:42:08 / 42:08) */
  function elapsedText(iso) {
    var t = Date.parse(iso || '');
    if (!iso || isNaN(t)) return '';
    var s = Math.max(0, Math.floor((Date.now() - t) / 1000));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return (h > 0 ? p(h) + ':' : '') + p(m) + ':' + p(sec);
  }

  /* 플랫폼이 주는 방송 카테고리 이름 — 널리 쓰이는 것만 4개 국어로, 나머지는 준 값 그대로 */
  var LIVE_CATS = [
    { re: /리그\s*오브\s*레전드|league\s*of\s*legends|^lol$|英雄联盟|リーグ・オブ・レジェンド/i,
      t: { ko: '리그 오브 레전드', en: 'League of Legends', ja: 'リーグ・オブ・レジェンド', zh: '英雄联盟' } }
  ];
  function liveCatText(raw) {
    var s = String(raw || '');
    if (!s) return '';
    for (var i = 0; i < LIVE_CATS.length; i++) {
      if (LIVE_CATS[i].re.test(s)) return L(LIVE_CATS[i].t);
    }
    return s;
  }

  function platformText(platform) {
    if (platform === 'chzzk') return T('video.chzzk');
    if (platform === 'soop') return T('video.soop');
    return String(platform || '').toUpperCase();
  }

  function stationChipHTML(p, cls) {
    var s = (p.streams || [])[0];
    if (!s) return '';
    var label = platformText(s.platform);
    var meta = PLATFORM[s.platform] || { cls: '' };
    return '<a class="lh-chip ' + (cls != null ? cls : meta.cls) + '" href="' + esc(s.url) + '" target="_blank" rel="noopener"' +
      ' aria-label="' + esc(T('video.liveOpenAria', { name: pName(p), platform: label })) + '">' +
      '<i class="lh-dot"></i>' + esc(pName(p)) + '<em>' + esc(label) + '</em></a>';
  }

  function renderLiveHero() {
    var host = $('#liveHeroBody');
    if (!host) return;
    var timer = $('#liveHeroTimer');
    var rows = PLAYERS.map(function (p) { return { p: p, lv: liveOf(p.key) }; });
    var onAir = rows.filter(function (r) { return r.lv; })
      .sort(function (a, b) { return (Number(b.lv.viewers) || 0) - (Number(a.lv.viewers) || 0); });
    if (timer) timer.textContent = T(onAir.length ? 'video.liveCheckLive' : 'video.liveCheckOff');
    var hero = $('#liveHero');
    if (hero) hero.classList.toggle('is-off', !onAir.length);

    if (!onAir.length) {
      host.innerHTML =
        '<div class="lh-offbar"><i class="lh-dot" aria-hidden="true"></i>' +
          '<b>' + esc(T('video.liveAllOff')) + '</b>' +
          '<span>· ' + esc(T('video.liveCheckOff')) + '</span>' +
        '</div>' +
        '<div class="lh-chips" role="group" aria-label="' + esc(T('video.stationsAria')) + '">' +
          rows.map(function (r) { return stationChipHTML(r.p); }).join('') +
        '</div>';
      return;
    }

    var top = onAir[0];
    var lv = top.lv;
    var others = rows.filter(function (r) { return !r.lv; });
    var extraLive = onAir.slice(1);
    /* v3.55.0 — 서버가 방송 제목을 화면 언어로 옮겨 주면 그 값을 씁니다(lv.title 은 한국어 원문). */
    var lvTr = (lv.titleTr && (!lv.titleTrLang || lv.titleTrLang === lang())) ? lv.titleTr : '';
    var title = lvTr || lv.title || (pName(top.p) + ' ' + T('live.badge'));
    var metaParts = [esc(pName(top.p))];
    if (lv.category) metaParts.push(esc(liveCatText(lv.category)));
    if (lv.startedAt && elapsedText(lv.startedAt)) {
      metaParts.push('<span id="lhElapsed" data-start="' + esc(lv.startedAt) + '">' + esc(elapsedText(lv.startedAt)) + '</span>');
    }
    var meta = metaParts.join(' · ');
    var foot = others.map(function (r) {
      return '<i>' + esc(pName(r.p)) + '</i>';
    }).join('') + extraLive.map(function (r) {
      return '<i class="is-live">● ' + esc(pName(r.p)) + '</i>';
    }).join('');
    var noThumb = !lv.thumb;
    host.innerHTML =
      '<div class="lh-card' + (noThumb ? ' is-nothumb' : '') + '">' +
        '<a class="lh-thumb' + (noThumb ? ' is-nothumb' : '') + '" href="' + esc(lv.url || '#') + '" target="_blank" rel="noopener"' +
          ' aria-label="' + esc(T('video.liveOpenAria', { name: pName(top.p), platform: platformText(lv.platform) })) + '">' +
          (lv.thumb ? '<img src="' + esc(lv.thumb) + '" alt="" loading="lazy">' : '') +
          '<span class="lh-scrim" aria-hidden="true"></span>' +
          '<span class="lh-live">' + esc(T('live.badge')) + '</span>' +
          '<span class="lh-plat is-' + esc(lv.platform || '') + '">' + esc(platformText(lv.platform)) + '</span>' +
          '<span class="lh-cap"><b>' + esc(title) + '</b>' +
            '<span>' + meta +
              (lv.viewers ? ' <i class="lh-vdot" aria-hidden="true">●</i> ' + esc(T('video.liveViewers', { n: fmtCount(lv.viewers) })) : '') +
            '</span>' +
          '</span>' +
        '</a>' +
        '<div class="lh-foot">' +
          (foot ? '<span class="lh-off">' + esc(T('video.liveOffline')) + ' ' + foot + '</span>' : '') +
          '<a class="lh-go" href="' + esc(lv.url || '#') + '" target="_blank" rel="noopener">' +
            esc(T('video.liveGo')) + ' ↗</a>' +
        '</div>' +
      '</div>';
    var img = host.querySelector('.lh-thumb img');
    if (img) {
      img.addEventListener('error', function () {
        /* v3.57.4 — 썸네일 주소가 깨져도 16:9 빈 박스를 남기지 않고 슬림 배너로 */
        var box = img.parentNode;
        if (img.parentNode) img.parentNode.removeChild(img);
        if (box && box.classList) box.classList.add('is-nothumb');
        var card = host.querySelector('.lh-card');
        if (card && card.classList) card.classList.add('is-nothumb');
      });
    }
  }

  function renderVideoStations() {
    var host = $('#videoStations');
    if (!host) return;
    host.innerHTML = PLAYERS.map(function (p) {
      var lv = liveOf(p.key);
      var handles = (p.streams || []).map(function (s) { return s.handle; }).filter(Boolean).join(' · ');
      var chips = (p.streams || []).map(function (s) {
        var meta = PLATFORM[s.platform] || { label: String(s.platform || '').toUpperCase(), cls: '' };
        var label = s.platform === 'chzzk' ? T('video.chzzk') : (s.platform === 'soop' ? T('video.soop') : meta.label);
        var on = lv && lv.platform === s.platform ? ' is-onair' : '';
        return '<a class="link-chip ' + meta.cls + on + '" href="' + s.url + '" target="_blank" rel="noopener"' +
          ' title="' + esc(s.handle || label) + '"' +
          ' aria-label="' + esc(T('video.stationAria', { name: pName(p), platform: label })) + '">' +
          '<i class="dot"></i>' + label + '<em>' + (on ? T('live.stream') : T('links.stream')) + '</em></a>';
      }).join('');
      return '<li class="st-row' + (lv ? ' is-onair' : '') + '">' +
        '<span class="st-head">' +
          '<span class="st-av" aria-hidden="true">' + pAvatar(p) + '</span>' +
          '<span class="st-id"><b>' + pName(p) + '<em>' + pReal(p) + '</em><span class="st-pos">' + p.pos + '</span></b>' +
            (lv && (lv.titleTr || lv.title) ? '<span class="st-title">' + esc((lv.titleTrLang && lv.titleTrLang !== lang() ? '' : lv.titleTr) || lv.title) + '</span>' : '') +
            '<span class="st-handle">' + esc(handles || p.riotId) + '</span>' +
          '</span>' +
          (lv ? '<span class="onair st-onair"><i></i>' + T('live.badge') + '</span>' : '') +
        '</span>' +
        '<span class="st-links">' + (chips || '<span class="st-none">' + T('links.noStream') + '</span>') + '</span>' +
      '</li>';
    }).join('');
  }

  /* ---------- 영상 아카이브 (5인 + 디플러스 기아 공식) ----------
   * data.js 의 PLAYERS[].highlights(5인 33편) + DK_VIDEOS(DK 공식 12편) 를 한 줄로 폅니다.
   * 검색 · 챔피언 칩 · 종류 칩 · 선수 칩으로 걸러요. */
  function archiveItems() {
    var out = [];
    PLAYERS.forEach(function (p) {
      (p.highlights || []).forEach(function (v) { out.push({ p: p, v: v }); });
    });
    (typeof DK_VIDEOS !== 'undefined' ? DK_VIDEOS : []).forEach(function (v) {
      out.push({ p: null, v: v });
    });
    /* 내가 붙여넣은 링크는 맨 앞에 (최근 추가 순) */
    linkEntries().forEach(function (e) { out.unshift(e); });
    return out;
  }

  function videoCat(entry) { return entry.v.cat || 'highlight'; }
  function videoChamps(entry) { return entry.v.champ || []; }
  /* 선수 필터에 쓰는 키: 5인은 자기 키, DK 공식 영상은 v.player(있으면) 아니면 'dk' */
  function videoWhoKey(entry) {
    if (entry.p) return entry.p.key;
    return entry.v.player || 'dk';
  }

  function tagText(key) {
    var t = typeof HL_TAGS !== 'undefined' ? HL_TAGS[key] : null;
    if (!t) return key;
    return pickLang(t) || key;
  }
  function catText(key) {
    var c = typeof HL_CATS !== 'undefined' ? HL_CATS[key] : null;
    if (!c) return key;
    return pickLang(c) || key;
  }
  function whoText(entry) {
    if (entry.p) return pName(entry.p);
    if (entry.v.mine) return T('mine.srcLabel');
    if (entry.v.player) {
      for (var i = 0; i < PLAYERS.length; i++) if (PLAYERS[i].key === entry.v.player) return pName(PLAYERS[i]);
    }
    return T('video.teamName');
  }

  /* 추천 챔피언 칩: 아카이브에 실제로 태그된 챔피언만, 많이 나온 순서로 */
  function champKeys() {
    var count = {}, out = [];
    archiveItems().forEach(function (e) {
      videoChamps(e).forEach(function (k) {
        if (!count[k]) { count[k] = 0; out.push(k); }
        count[k]++;
      });
    });
    /* 추천 6종은 시안 순서 그대로 앞에, 나머지는 편수 많은 순서로 */
    var order = ['ambessa', 'gnar', 'azir', 'kaisa', 'leblanc', 'jayce'];
    out.sort(function (a, b) {
      var ai = order.indexOf(a), bi = order.indexOf(b);
      if (ai > -1 || bi > -1) {
        if (ai < 0) return 1;
        if (bi < 0) return -1;
        return ai - bi;
      }
      if (count[b] !== count[a]) return count[b] - count[a];
      return a < b ? -1 : (a > b ? 1 : 0);
    });
    return out;
  }

  function renderVideoFilters() {
    var host = $('#videoFilters');
    if (!host) return;
    var cur = state.videoPlayer;
    var chips = [{ key: 'all', label: T('video.filterAll') }].concat(PLAYERS.map(function (p) {
      return { key: p.key, label: pName(p) };
    }));
    host.innerHTML = chips.map(function (c) {
      var on = c.key === cur;
      return '<button class="chip' + (on ? ' is-active' : '') + '" type="button" role="tab" aria-selected="' + on + '"' +
        ' data-video-filter="' + c.key + '">' + esc(c.label) + '</button>';
    }).join('');
  }

  function renderVideoCats() {
    var host = $('#videoCats');
    if (!host) return;
    var cats = Object.keys(typeof HL_CATS !== 'undefined' ? HL_CATS : { highlight: 1 });
    var all = '<button class="chip' + (state.videoCat === 'all' ? ' is-active' : '') + '" type="button" role="tab" aria-selected="' +
      (state.videoCat === 'all') + '" data-video-cat="all">' + esc(T('video.filterAll')) + '</button>';
    var favOn = state.videoCat === 'fav';
    var fav = '<button class="chip is-fav' + (favOn ? ' is-active' : '') + '" type="button" role="tab" aria-selected="' + favOn +
      '" data-video-cat="fav">' + esc(T('video.favChip', { n: favs.length })) + '</button>';
    /* 내 링크가 있을 때만 '내 링크' 칩 (기본 상태의 칩 목록·검증을 건드리지 않도록) */
    var mineChip = links.length
      ? '<button class="chip' + (state.videoCat === 'mine' ? ' is-active' : '') + '" type="button" role="tab" aria-selected="' +
        (state.videoCat === 'mine') + '" data-video-cat="mine">' + esc(T('mine.srcLabel')) + ' ' + links.length + '</button>'
      : '';
    host.innerHTML = all + fav + mineChip + cats.map(function (key) {
      var on = key === state.videoCat;
      return '<button class="chip' + (on ? ' is-active' : '') + '" type="button" role="tab" aria-selected="' + on + '"' +
        ' data-video-cat="' + key + '">' + esc(catText(key)) + '</button>';
    }).join('');
  }

  function renderVideoChamps() {
    var host = $('#videoChampChips');
    if (!host) return;
    host.innerHTML = champKeys().map(function (key) {
      var on = key === state.videoChamp;
      return '<button class="tag-chip' + (on ? ' is-active' : '') + '" type="button" aria-pressed="' + on + '"' +
        ' data-video-champ="' + key + '">#' + esc(tagText(key)) + '</button>';
    }).join('');
  }

  /* 검색은 화면 언어와 상관없이 4개 국어 제목·포인트·태그·선수 이름·챔피언 이름을 모두 훑습니다. */
  function hlHaystack(entry) {
    var p = entry.p, v = entry.v;
    var out = [v.channel, v.year, v.len, catText(videoCat(entry))];
    if (p) out.push(p.key, p.nameKo, p.nameEn, p.nameIntl, p.nameJa, p.nameZh, p.real, p.pos);
    else out.push('dplus kia', 'dk', T('video.teamName'));
    [v.match, v.event, v.point].forEach(function (o) {
      if (!o) return;
      Object.keys(o).forEach(function (k) { out.push(o[k]); });
    });
    (v.tags || []).concat(videoChamps(entry)).forEach(function (key) {
      out.push(key);
      var t = typeof HL_TAGS !== 'undefined' ? HL_TAGS[key] : null;
      if (t) Object.keys(t).forEach(function (k) { out.push(t[k]); });
    });
    return out.join(' ').toLowerCase();
  }

  /* 검색어: 앞의 # 은 떼고, 띄어쓰기 무관하게도 찾습니다 (한국어 IME 조합 중에도 안전) */
  function hlTokens(query) {
    return String(query == null ? '' : query)
      .toLowerCase()
      .split(/\s+/)
      .map(function (w) { return w.replace(/^#+/, '').trim(); })
      .filter(function (w) { return w.length > 0; });
  }

  function hlMatches(entry, query) {
    var tokens = hlTokens(query);
    if (!tokens.length) return true;
    var hay = hlHaystack(entry);
    var flat = hay.replace(/\s+/g, '');
    return tokens.every(function (w) {
      return hay.indexOf(w) > -1 || flat.indexOf(w.replace(/\s+/g, '')) > -1;
    });
  }

  function videoItemHTML(entry) {
    var v = entry.v;
    var champs = videoChamps(entry);
    var champTags = champs.map(function (key) {
      return '<span class="vc-tag is-champ">' + esc(tagText(key)) + '</span>';
    }).join('');
    var team = v.team
      ? '<span class="vc-team' + (v.team === 'DK' ? ' is-now' : '') + '">' + esc(v.team) + '</span>'
      : '';
    var who = whoText(entry);
    var champLine = champs.map(tagText).join(' · ');
    var title = L(v.point) || L(v.match);
    var on = isFav(v.id);
    var inMine = inTargetFolder(v.id);
    return '<li class="vc-row">' +
      '<button class="vc-item" type="button" data-play="' + esc(v.id) + '" data-title="' + esc(title) + '">' +
        '<span class="vc-thumb"><img loading="lazy" src="' + ytThumb(v.id) + '" alt="" width="168" height="94">' +
          '<i class="vc-play" aria-hidden="true">▶</i>' + (v.len ? '<i class="vc-len">' + esc(v.len) + '</i>' : '') + '</span>' +
        '<span class="vc-body">' +
          '<span class="vc-who' + (entry.p ? '' : ' is-team') + '">' + esc(who) +
            (entry.p ? '<i>' + esc(entry.p.pos) + '</i>' : '<i>OFFICIAL</i>') +
            (champLine ? '<b class="vc-champ">' + esc(champLine) + '</b>' : '') + '</span>' +
          '<b class="vc-title">' + esc(title) + '</b>' +
          '<span class="vc-meta">' + esc(L(v.match)) + ' · ' + esc(L(v.event)) + '</span>' +
          '<span class="vc-tags"><span class="vc-cat vc-cat-' + esc(videoCat(entry)) + '">' + esc(catText(videoCat(entry))) + '</span>' +
            champTags + team + '<span class="vc-yr">' + esc(v.year) + '</span></span>' +
        '</span>' +
      '</button>' +
      '<button class="vc-add' + (inMine ? ' is-on' : '') + '" type="button" data-add="' + esc(v.id) + '"' +
        ' aria-pressed="' + inMine + '" aria-label="' + esc(T(inMine ? 'mine.added' : 'mine.add')) + '">' +
        '<i aria-hidden="true">' + (inMine ? '✓' : '＋') + '</i>' + esc(T(inMine ? 'mine.added' : 'mine.add')) + '</button>' +
      '<button class="vc-fav' + (on ? ' is-on' : '') + '" type="button" data-fav="' + esc(v.id) + '"' +
        ' aria-pressed="' + on + '" aria-label="' + esc(T(on ? 'video.favRemove' : 'video.favAdd')) + '"' +
        ' title="' + esc(T(on ? 'video.favRemove' : 'video.favAdd')) + '">' + (on ? '★' : '☆') + '</button>' +
    '</li>';
  }

  /* 묶음 머리: 선수 · 지난 소속 → DK 2027 · 편수 */
  function hlGroupHead(p, n) {
    var teams = [];
    (p.highlights || []).forEach(function (h) {
      if (h.team && h.team !== 'DK' && teams.indexOf(h.team) < 0) teams.push(h.team);
    });
    var arc = teams.length ? teams.join(' · ') + ' → DK 2027' : 'DK 2027';
    return '<li class="hl-group">' +
      '<span class="hl-g-name">' + pName(p) + '<i>' + p.pos + '</i></span>' +
      '<span class="hl-g-arc">' + esc(arc) + '</span>' +
      '<span class="hl-g-n">' + esc(T('video.count', { n: n })) + '</span>' +
    '</li>';
  }

  function dkGroupHead(n) {
    return '<li class="hl-group">' +
      '<span class="hl-g-name">' + esc(T('video.teamName')) + '<i>OFFICIAL</i></span>' +
      '<span class="hl-g-arc">' + esc(T('video.teamGroupNote')) + '</span>' +
      '<span class="hl-g-n">' + esc(T('video.count', { n: n })) + '</span>' +
    '</li>';
  }

  function mineGroupHead(n) {
    return '<li class="hl-group">' +
      '<span class="hl-g-name">' + esc(T('mine.srcLabel')) + '<i>MY LINK</i></span>' +
      '<span class="hl-g-arc">' + esc(T('mine.title')) + '</span>' +
      '<span class="hl-g-n">' + esc(T('video.count', { n: n })) + '</span>' +
    '</li>';
  }

  function byYearSort(a, b) { return b.v.year - a.v.year; }
  function playerRank(e) {
    var order = PLAYERS.map(function (p) { return p.key; }).concat(['dk']);
    var i = order.indexOf(videoWhoKey(e));
    return i < 0 ? order.length : i;
  }

  /* 지금 고른 필터·검색을 그대로 적용한 목록 — 화면과 연속 재생 대기열이 같은 순서를 씁니다. */
  function videoListEntries() {
    var list = archiveItems();
    /* 나만의 재생목록 폴더를 보고 있으면 그 폴더 순서대로 */
    var folderView = mine.active !== 'all';
    if (folderView) {
      var ids = playlistIds();
      var rank = {};
      ids.forEach(function (id, i) { rank[id] = i; });
      list = list.filter(function (e) { return ids.indexOf(e.v.id) > -1; })
        .sort(function (a, b) { return rank[a.v.id] - rank[b.v.id]; });
    }
    if (state.videoPlayer !== 'all') {
      list = list.filter(function (e) { return videoWhoKey(e) === state.videoPlayer; });
    }
    if (state.videoCat === 'fav') {
      /* 찜 목록은 찜한 순서 그대로 */
      var rank = {};
      favs.forEach(function (id, i) { rank[id] = i; });
      list = list.filter(function (e) { return isFav(e.v.id); })
        .sort(function (a, b) { return rank[a.v.id] - rank[b.v.id]; });
    } else if (state.videoCat !== 'all') {
      list = list.filter(function (e) { return videoCat(e) === state.videoCat; });
    }
    if (state.videoChamp !== 'all') {
      list = list.filter(function (e) { return videoChamps(e).indexOf(state.videoChamp) > -1; });
    }
    var q = state.videoQuery;
    if (q) list = list.filter(function (e) { return hlMatches(e, q); });
    return list;
  }

  function renderVideoList() {
    var host = $('#videoList');
    if (!host) return;
    var list = videoListEntries();
    var q = state.videoQuery;
    var html = '';

    if (state.videoCat === 'fav') {
      /* 찜 목록은 묶음 없이 찜한 순서대로 */
      html = list.map(videoItemHTML).join('');
    } else if (mine.active !== 'all') {
      /* 나만의 재생목록 폴더: 담은 순서 그대로 한 줄기로 */
      html = list.map(videoItemHTML).join('');
    } else if (state.videoSort === 'recent') {
      list = list.slice().sort(function (a, b) {
        if (b.v.year !== a.v.year) return b.v.year - a.v.year;
        return playerRank(a) - playerRank(b);
      });
      html = list.map(videoItemHTML).join('');
    } else if (state.videoPlayer !== 'all') {
      /* 선수를 고르면 그 선수 영상만 한 묶음으로 보여 줍니다 (팀 영상 포함). */
      var one = player(state.videoPlayer);
      list = list.slice().sort(byYearSort);
      html = (list.length ? hlGroupHead(one, list.length) : '') + list.map(videoItemHTML).join('');
    } else {
      PLAYERS.forEach(function (p) {
        var rows = list.filter(function (e) { return e.p && e.p.key === p.key; }).sort(byYearSort);
        if (!rows.length) return;
        html += hlGroupHead(p, rows.length) + rows.map(videoItemHTML).join('');
      });
      var mineRows = list.filter(function (e) { return e.v.mine; });
      if (mineRows.length) html += mineGroupHead(mineRows.length) + mineRows.map(videoItemHTML).join('');
      var dkRows = list.filter(function (e) { return !e.p && !e.v.mine; }).sort(byYearSort);
      if (dkRows.length) html += dkGroupHead(dkRows.length) + dkRows.map(videoItemHTML).join('');
    }

    if (!list.length) {
      var empty = state.videoCat === 'fav' ? T('video.favEmpty')
        : (mine.active !== 'all' ? T('mine.emptyTitle') + ' ' + T('mine.emptyBody')
        : (q ? T('video.searchEmpty', { q: q }) : T('video.empty')));
      html = '<li class="vc-empty">' + esc(empty) + '</li>';
    }
    host.innerHTML = html;
    var count = $('#videoCount');
    if (count) count.textContent = T('video.count', { n: list.length });
    var clear = $('#videoSearchClear');
    if (clear) clear.hidden = !q;
    $$('[data-video-sort]').forEach(function (b) {
      var on = b.getAttribute('data-video-sort') === state.videoSort;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    renderFavBar();
    renderYtSearch();
  }

  function renderFavBar() {
    var bar = $('#favBar');
    if (!bar) return;
    bar.hidden = favs.length === 0;
    var sub = $('#favBarSub');
    if (sub) sub.textContent = T('video.favBarSub', { n: favs.length });
  }

  /* 검색어가 있으면 유튜브에서도 바로 찾아볼 수 있게 링크를 답니다. */
  function renderYtSearch() {
    var a = $('#videoYtSearch');
    if (!a) return;
    var q = String(state.videoQuery || '').trim();
    a.hidden = !q;
    if (!q) { a.href = '#'; a.textContent = ''; return; }
    a.href = ytSearch(q);
    a.textContent = T('video.ytSearch', { q: q }) + ' ↗';
  }

  /* 찜한 영상만 같은 순서로 (플레이어 MY LIST 대기열) */
  function favEntries() {
    var map = {};
    archiveItems().forEach(function (e) { map[e.v.id] = e; });
    return favs.map(function (id) { return map[id]; }).filter(Boolean);
  }

  /* ---------- 디플러스 기아 공식 재생목록 ---------- */
  function renderPlaylists() {
    var host = $('#plGrid');
    if (!host) return;
    var lists = typeof DK_PLAYLISTS !== 'undefined' ? DK_PLAYLISTS : [];
    host.innerHTML = lists.map(function (pl) {
      var name = L(pl.title);
      return '<button class="pl-item" type="button" data-playlist="' + esc(pl.id) + '" data-title="' + esc(name) + '">' +
        '<span class="pl-thumb"><img loading="lazy" src="' + ytThumb(pl.thumb) + '" alt="" width="320" height="180">' +
          '<i class="pl-play" aria-hidden="true">▶</i>' +
          (pl.n ? '<i class="pl-n">' + esc(T('video.plCount', { n: pl.n })) + '</i>' : '') + '</span>' +
        '<b class="pl-title">' + esc(name) + '</b>' +
      '</button>';
    }).join('');
  }

  /* =====================================================================
     v3.12 · 나만의 재생목록 레일 · 내 링크 추가 · 오늘 요약 카드 · 투표 팝업
     ===================================================================== */

  /* ---------- 나만의 재생목록 레일 ---------- */
  function renderMineRow() {
    var host = $('#mineChips');
    if (!host) return;
    var seen = {};
    var total = 0;
    mine.folders.forEach(function (f) {
      f.ids.forEach(function (id) { if (!seen[id]) { seen[id] = 1; total++; } });
    });
    var html = '<button class="mine-chip' + (mine.active === 'all' ? ' is-on' : '') + '" type="button"' +
      ' data-mine="all" aria-pressed="' + (mine.active === 'all') + '">' +
      esc(T('mine.all')) + ' <b>' + total + '</b></button>';
    mine.folders.forEach(function (f) {
      var on = mine.active === f.id;
      html += '<button class="mine-chip' + (on ? ' is-on' : '') + '" type="button" data-mine="' + esc(f.id) + '"' +
        ' aria-pressed="' + on + '">' + esc(folderName(f)) + ' <b>' + f.ids.length + '</b>' +
        (f.name ? '<i class="mx" data-mine-del="' + esc(f.id) + '" aria-hidden="true">✕</i>' : '') +
        '</button>';
    });
    if (mine.folders.length < 6) {
      html += '<button class="mine-chip is-new" type="button" data-mine-new="1">' + esc(T('mine.newFolder')) + '</button>';
    }
    host.innerHTML = html;
    var play = $('#minePlay');
    if (play) play.hidden = playlistIds().length === 0;
    var newBtn = $('#mineNew');
    if (newBtn) newBtn.hidden = mine.folders.length >= 6;
    var hint = $('#mineHint');
    if (hint) {
      if (mine.active === 'all') {
        hint.hidden = false;
        hint.textContent = T('mine.hint', { name: folderName(targetFolder()) });
      } else {
        hint.hidden = true;
      }
    }
  }

  function openFolderForm() {
    var form = $('#mineForm');
    if (!form) return;
    form.hidden = false;
    var input = $('#mineFolderName');
    if (input) { input.value = ''; try { input.focus(); } catch (e) {} }
  }
  function closeFolderForm() {
    var form = $('#mineForm');
    if (form) form.hidden = true;
  }

  function addFolder(name) {
    var nm = String(name || '').trim().slice(0, 20);
    if (!nm) return null;
    var f = { id: uid('f-'), name: nm, ids: [] };
    mine.folders.push(f);
    /* 새 폴더는 '담기는 곳'이 되고, 화면은 전체 영상 보기로 돌아가 바로 담을 수 있게 합니다. */
    mine.active = 'all';
    mine.target = f.id;
    saveMine();
    renderMineRow();
    renderVideoList();
    toast(T('mine.folderMade', { name: nm }));
    return f;
  }

  function removeFolder(id) {
    var f = folderById(id);
    if (!f) return;
    mine.folders = mine.folders.filter(function (x) { return x.id !== id; });
    if (!mine.folders.length) mine.folders.push({ id: DEFAULT_FOLDER, name: '', ids: [] });
    if (mine.active === id) mine.active = 'all';
    if (mine.target === id) mine.target = mine.folders[0].id;
    saveMine();
    renderMineRow();
    renderVideoList();
    toast(T('mine.folderGone', { name: folderName(f) }));
  }

  function playMine() {
    var ids = playlistIds();
    var queue = [];
    ids.forEach(function (id) {
      var e = archiveById(id);
      if (e) queue.push(e);
    });
    if (!queue.length) { toast(T('mine.emptyTitle')); return; }
    openPlayer('video', queue[0].v.id, '', queue, 0);
  }

  /* ---------- 내 링크 추가 ---------- */
  var linkLookupTimer = null;

  /* ⛔ 유튜브 차단 채널 — 서버 api/_lib/video-blocklist.js 와 같은 목록입니다(비하·렉카).
   * 채널을 더하면 video-blocklist.js 도 함께 고쳐 주세요 — tools/api_smoke.js 가 두 목록의 channelId 를 비교합니다. */
  var BLOCKED_YT_CHANNELS = [
    { id: 'UCM81CAJ2_Y42-bvK1OQnAAA', name: '정글선생 진 영준', keywords: ['정글선생 진 영준', '정글선생', '진영준'] },
    { id: 'UCWi8CHiFIIs6GPzm-HE0MAg', name: '최텐텐', keywords: ['최텐텐'] },
    { id: 'UCFrKhWvZ8oeJQTNP5ZabgJw', name: '궁복동 유튜브', keywords: ['궁복동 유튜브', '궁복동유튜브', '궁복동'] }
  ];
  var linkMeta = {}; /* videoId → { title, author, authorUrl } — 한 번 확인한 채널명을 기억 */

  /* 채널명 비교용 정규화 — 퍼센트 인코딩 · 자모 분리 · 공백·기호 차이를 지웁니다 (서버 normName 과 같은 규칙) */
  function blockNorm(s) {
    var v = String(s == null ? '' : s);
    try { v = decodeURIComponent(v); } catch (e) {}
    try { if (v.normalize) v = v.normalize('NFKC'); } catch (e) {}
    return v.replace(/<[^>]*>/g, ' ').toLowerCase()
      .replace(/[\s\u00a0\u3000·・|/\\_\-.·'"“”‘’`()\[\]{}<>~!?,:;+*&^%$#@]/g, '');
  }

  /* 작성자명(oEmbed author_name)·채널 주소(@handle)가 차단 목록과 맞으면 그 채널명을 돌려줍니다. */
  function ytBlockedBy(author, authorUrl) {
    var nm = blockNorm(author);
    var raw = String(authorUrl || '');
    try { raw = decodeURIComponent(raw); } catch (e) {}
    var m = /youtube\.com\/@([^/?#\s]+)/i.exec(raw) || /^@([^/?#\s]+)$/.exec(String(author || '').trim());
    var hd = m ? blockNorm(m[1]) : '';
    for (var i = 0; i < BLOCKED_YT_CHANNELS.length; i++) {
      var c = BLOCKED_YT_CHANNELS[i];
      for (var j = 0; j < c.keywords.length; j++) {
        var k = blockNorm(c.keywords[j]);
        if (!k) continue;
        if (nm && nm.indexOf(k) > -1) return c.name;
        if (hd && hd.indexOf(k) > -1) return c.name;
      }
    }
    return '';
  }

  /* 유튜브 주소에서 videoId 추출 (watch·youtu.be·shorts·embed·live) */
  function parseVideoId(raw) {
    var s = String(raw || '').trim();
    if (!s) return '';
    if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
    var m = /(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/|\/v\/)([A-Za-z0-9_-]{11})/.exec(s);
    return m ? m[1] : '';
  }

  /* oEmbed 로 제목과 채널(작성자)을 함께 읽습니다. 둘 다 못 읽으면 null. */
  function fetchLinkMeta(id) {
    var watch = ytWatch(id);
    var primary = 'https://www.youtube.com/oembed?url=' + encodeURIComponent(watch) + '&format=json';
    var backup = 'https://noembed.com/embed?url=' + encodeURIComponent(watch);
    function grab(url) {
      return fetch(url, { cache: 'no-store' }).then(function (r) {
        return r.ok ? r.json() : Promise.reject(new Error('http'));
      }).then(function (j) {
        var title = (j && (j.title || j.title_name)) || '';
        var author = (j && (j.author_name || j.author)) || '';
        var authorUrl = (j && (j.author_url || j.authorUrl)) || '';
        if (!title && !author) return Promise.reject(new Error('empty'));
        return { title: String(title), author: String(author), authorUrl: String(authorUrl) };
      });
    }
    return grab(primary).catch(function () { return grab(backup); }).catch(function () { return null; });
  }

  function openAddLink() {
    var modal = $('#addLinkModal');
    if (!modal) return;
    var url = $('#addLinkUrl'), title = $('#addLinkTitle'), err = $('#addLinkErr'), pv = $('#addLinkPreview');
    if (url) url.value = '';
    if (title) title.value = '';
    if (err) err.textContent = '';
    if (pv) pv.hidden = true;
    modal.hidden = false;
    try { if (url) url.focus(); } catch (e) {}
  }
  function closeAddLink() {
    var modal = $('#addLinkModal');
    if (modal) modal.hidden = true;
  }

  function updateLinkPreview() {
    var url = $('#addLinkUrl'), pv = $('#addLinkPreview'), thumb = $('#addLinkThumb');
    var idBox = $('#addLinkId'), err = $('#addLinkErr'), title = $('#addLinkTitle');
    if (!url) return '';
    var raw = url.value;
    var id = parseVideoId(raw);
    clearTimeout(linkLookupTimer);
    /* 이미 차단으로 확인된 영상이면 경고를 지우지 않고 그대로 둡니다 */
    var knownMeta = linkMeta[id];
    var stillBlocked = !!(knownMeta && ytBlockedBy(knownMeta.author, knownMeta.authorUrl));
    if (err && !stillBlocked) err.textContent = '';
    if (!raw.trim()) {
      if (pv) pv.hidden = true;
      return '';
    }
    if (!id) {
      if (pv) pv.hidden = true;
      if (err) err.textContent = T('addLink.bad');
      return '';
    }
    if (pv) pv.hidden = false;
    if (thumb) thumb.src = ytThumb(id);
    if (idBox) idBox.textContent = 'youtu.be/' + id;
    /* 제목이 비어 있으면 oEmbed 로 채우고, 어느 쪽이든 채널(작성자)을 확인해 차단 채널이면 미리 알려 줍니다 (0.6초 멈춤 뒤 한 번만) */
    var titleFilled = !!(title && title.value.trim());
    var note = $('#addLinkPvNote');
    if (note && !titleFilled) note.textContent = T('addLink.titleLoading');
    linkLookupTimer = setTimeout(function () {
      if (parseVideoId(url.value) !== id) return;
      fetchLinkMeta(id).then(function (meta) {
        if (parseVideoId(url.value) !== id) return;
        if (meta) linkMeta[id] = meta;
        var bad = meta ? ytBlockedBy(meta.author, meta.authorUrl) : '';
        if (bad) {
          if (note) note.textContent = '';
          if (err) err.textContent = T('addLink.blocked', { name: bad });
          return;
        }
        if (meta && meta.title && title && !title.value.trim()) title.value = meta.title.slice(0, 120);
        if (note && !titleFilled) note.textContent = meta ? T('addLink.found') : T('addLink.titleFail');
      });
    }, 600);
    return id;
  }

  function submitAddLink() {
    var url = $('#addLinkUrl'), title = $('#addLinkTitle'), err = $('#addLinkErr');
    if (!url) return;
    var id = parseVideoId(url.value);
    if (!id) { if (err) err.textContent = T('addLink.bad'); return; }
    if (links.some(function (l) { return l.id === id; })) {
      if (err) err.textContent = T('addLink.dup');
      return;
    }
    /* 이미 확인한 채널이 차단 목록이면 서버·앱 어디에도 넣지 않습니다. */
    var known = linkMeta[id];
    var knownBad = known ? ytBlockedBy(known.author, known.authorUrl) : '';
    if (knownBad) {
      var kb = T('addLink.blocked', { name: knownBad });
      if (err) err.textContent = kb;
      toast(kb);
      return;
    }
    var name = (title && title.value.trim()) || '';
    function finish(finalTitle) {
      links.unshift({ id: id, title: finalTitle, added: Date.now() });
      saveLinks();
      renderVideoCats();
      renderVideoList();
      closeAddLink();
      var e = archiveById(id);
      toast(T('addLink.ok'));
      if (e && mine.active !== 'all') toggleMineVideo(id);
    }
    /* 저장 전에 채널명을 한 번 확인합니다 — 차단 채널이면 추가하지 않고 안내 토스트 */
    var saveBtn = $('#addLinkSave');
    if (saveBtn) saveBtn.disabled = true;
    fetchLinkMeta(id).then(function (meta) {
      if (saveBtn) saveBtn.disabled = false;
      if (meta) linkMeta[id] = meta;
      var bad = meta ? ytBlockedBy(meta.author, meta.authorUrl) : '';
      if (bad) {
        var msg = T('addLink.blocked', { name: bad });
        if (err) err.textContent = msg;
        toast(msg);
        return;
      }
      finish(((name || (meta && meta.title)) || ('YouTube · ' + id)).slice(0, 120));
    });
  }

  /* ---------- 오늘의 DK 요약 카드 (1080×1350 PNG) ---------- */
  var scImage = null;

  function loadImage(src) {
    return new Promise(function (resolve) {
      var im = new Image();
      im.onload = function () { resolve(im); };
      im.onerror = function () { resolve(null); };
      im.src = src;
    });
  }

  function ensureFont() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return document.fonts.load('800 40px Pretendard')
      .then(function () { return document.fonts.ready; })
      .catch(function () {});
  }

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function fitText(ctx, txt, max, size, weight) {
    var s = String(txt == null ? '' : txt);
    ctx.font = (weight || 700) + ' ' + size + 'px ' + SC_FONT;
    if (ctx.measureText(s).width <= max) return s;
    var out = s;
    while (out.length > 1 && ctx.measureText(out + '…').width > max) out = out.slice(0, -1);
    return out + '…';
  }

  var SC_FONT = 'Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';

  function scFont(size, weight) { return (weight || 700) + ' ' + size + 'px ' + SC_FONT; }

  function summaryData() {
    var rows = PLAYERS.map(function (p) {
      var list = recent(p, 5);
      return { p: p, m: list, t: tally(list) };
    });
    var w = 0, l = 0;
    rows.forEach(function (r) { w += r.t.w; l += r.t.l; });
    var next = LIVE.official && LIVE.official.ok ? LIVE.official.next : null;
    var nextMain = '', nextSub = '';
    if (next) {
      var opp = next.opponent || {};
      nextMain = 'DK vs ' + (opp.code || opp.name || 'TBD');
      nextSub = [eventDate(next), next.time || '', leagueName(next.league), blockText(next.block)]
        .filter(Boolean).join(' · ');
    } else {
      nextMain = T('summary.nextTbd');
      nextSub = T('summary.nextOff');
    }
    var notices = calNotices().slice().sort(function (a, b) {
      return String(b.posted || b.date || '').localeCompare(String(a.posted || a.date || ''));
    });
    var notice = '';
    if (notices.length) {
      var np = calPlayer(notices[0].player);
      notice = np ? castNoticeLabel(np, notices[0])
        : (notices[0].title ? L(notices[0].title) : (notices[0].titleName || ''));
    }
    return { rows: rows, w: w, l: l, nextMain: nextMain, nextSub: nextSub, notice: notice };
  }

  function drawSummaryCard(logo) {
    var W = 1080, H = 1350;
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    var d = summaryData();
    var now = new Date();
    var C = scColors();
    scBg(ctx, W, H);

    /* 머리: 로고 · 워드마크 · DAILY REPORT */
    if (logo) {
      ctx.save();
      try { ctx.filter = C.logoFilter; } catch (e) {}
      ctx.drawImage(logo, 64, 56, 124, 72);
      ctx.restore();
    } else {
      ctx.fillStyle = 'rgba(255,255,255,.10)';
      roundRect(ctx, 64, 56, 124, 72, 14); ctx.fill();
      ctx.fillStyle = C.ink; ctx.font = scFont(34, 900); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('DK', 126, 92);
      ctx.textAlign = 'left';
    }
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.ink; ctx.font = scFont(32, 900);
    ctx.fillText('DK', 212, 96);
    var dkW = ctx.measureText('DK ').width;
    ctx.fillStyle = C.mint; ctx.fillText('SIGNAL', 212 + dkW, 96);
    ctx.fillStyle = C.muted; ctx.font = scFont(18, 600);
    ctx.fillText(T('brand.sub'), 213, 124);

    ctx.textAlign = 'right';
    ctx.fillStyle = C.mint; ctx.font = scFont(17, 800);
    ctx.fillText('●  ' + T('summary.kicker'), 1016, 78);
    ctx.fillStyle = C.ink; ctx.font = scFont(26, 800);
    ctx.fillText(window.I18N.feedDate(now), 1016, 116);
    ctx.textAlign = 'left';

    ctx.strokeStyle = C.line; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(64, 168); ctx.lineTo(1016, 168); ctx.stroke();

    /* 제목 */
    var title = T('summary.title');
    var parts = title.split('DK');
    ctx.font = scFont(62, 900);
    var tx = 64;
    if (parts.length > 1) {
      ctx.fillStyle = C.ink; ctx.fillText(parts[0], tx, 262);
      tx += ctx.measureText(parts[0]).width;
      ctx.fillStyle = C.mint; ctx.fillText('DK', tx, 262);
      tx += ctx.measureText('DK').width;
      ctx.fillStyle = C.ink; ctx.fillText(parts.slice(1).join('DK'), tx, 262);
    } else {
      ctx.fillStyle = C.ink; ctx.fillText(title, tx, 262);
    }
    ctx.textAlign = 'right'; ctx.fillStyle = C.muted; ctx.font = scFont(21, 600);
    ctx.fillText(T('summary.sub', { w: d.w, l: d.l }), 1016, 256);
    ctx.textAlign = 'left';

    /* 5인 패널 */
    var px = 64, pw = 952, py = 306, rh = 168, gap = 8;
    var ph = rh * 5 + gap * 2;
    var panelGrad = ctx.createLinearGradient(px, py, px + pw, py + ph);
    panelGrad.addColorStop(0, 'rgba(9,38,34,.84)'); panelGrad.addColorStop(1, 'rgba(5,22,22,.80)');
    ctx.fillStyle = panelGrad;
    roundRect(ctx, px, py, pw, ph, 30); ctx.fill();
    ctx.strokeStyle = 'rgba(136,219,225,.20)'; ctx.lineWidth = 1.6;
    roundRect(ctx, px, py, pw, ph, 30); ctx.stroke();

    d.rows.forEach(function (row, i) {
      var y = py + 8 + i * rh;
      var p = row.p, t = row.t;
      if (i) {
        ctx.strokeStyle = 'rgba(255,255,255,.06)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(px + 22, y - 4); ctx.lineTo(px + pw - 22, y - 4); ctx.stroke();
      }
      var cy = y + 76;
      /* 아바타 */
      var ring = ctx.createLinearGradient(96, cy - 46, 184, cy + 46);
      ring.addColorStop(0, 'rgba(136,219,225,.55)'); ring.addColorStop(1, 'rgba(136,219,225,.12)');
      ctx.beginPath(); ctx.arc(140, cy, 44, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(136,219,225,.10)'; ctx.fill();
      ctx.strokeStyle = ring; ctx.lineWidth = 2.4; ctx.stroke();
      var initial = (p.nameKo || p.nameEn || '?').slice(0, 1);
      ctx.fillStyle = C.mint; ctx.font = scFont(40, 900);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(initial, 140, cy + 2);
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'center'; ctx.fillStyle = C.dim; ctx.font = scFont(14, 800);
      ctx.fillText(p.pos || '', 140, y + 152);
      ctx.textAlign = 'left';

      /* 이름 + MY PICK */
      ctx.fillStyle = C.ink; ctx.font = scFont(40, 900);
      ctx.fillText(pName(p), 210, y + 58);
      var nameW = ctx.measureText(pName(p)).width;
      if (p.key === myPick) {
        var cw = 118, chh = 30, cx = 210 + nameW + 14, cyy = y + 32;
        ctx.fillStyle = 'rgba(136,219,225,.16)';
        roundRect(ctx, cx, cyy, cw, chh, 15); ctx.fill();
        ctx.strokeStyle = 'rgba(136,219,225,.5)'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.fillStyle = C.mint; ctx.font = scFont(15, 900);
        ctx.fillText('★ MY PICK', cx + 13, cyy + 21);
      }

      ctx.fillStyle = C.muted; ctx.font = scFont(21, 600);
      ctx.fillText(pReal(p) + ' · ' + T('pos.' + (p.pos || 'TOP')), 210, y + 94);

      ctx.fillStyle = C.ink2; ctx.font = scFont(23, 700);
      ctx.fillText(tierText(p), 210, y + 132);
      var tw = ctx.measureText(tierText(p)).width;
      ctx.fillStyle = C.mint; ctx.font = scFont(23, 800);
      ctx.fillText(lpText(p), 210 + tw + 14, y + 132);
      var lw = ctx.measureText(lpText(p)).width;
      ctx.fillStyle = C.dim; ctx.font = scFont(19, 600);
      ctx.fillText('· ' + winRateText(p), 210 + tw + 14 + lw + 12, y + 132);

      /* 최근 5경기 막대 (막대 = 관여도, 최신 →) */
      ctx.fillStyle = C.dim; ctx.font = scFont(15, 700);
      ctx.fillText(T('summary.recent'), 510, y + 36);
      var bw = 34, bgap = 12, baseY = y + 112;
      var bars = row.m.slice().reverse();
      bars.forEach(function (m, bi) {
        var bx = 510 + bi * (bw + bgap);
        var hgt = barHeight(m) * 4.6;
        var grd = ctx.createLinearGradient(bx, baseY - hgt, bx, baseY);
        if (m.win) { grd.addColorStop(0, scMint()); grd.addColorStop(1, scMint2()); }
        else { grd.addColorStop(0, '#FF8C97'); grd.addColorStop(1, '#C44756'); }
        ctx.fillStyle = grd;
        roundRect(ctx, bx, baseY - hgt, bw, hgt, 7); ctx.fill();
        ctx.fillStyle = C.dim; ctx.font = scFont(12, 600);
        ctx.textAlign = 'center';
        ctx.fillText(String(m.kda || ''), bx + bw / 2, y + 136);
        ctx.textAlign = 'left';
      });

      /* 승·패 */
      var full = T('summary.winLose', { w: t.w, l: t.l });
      ctx.font = scFont(36, 900);
      var fm = full.match(/^(.*?\d+\D+?)(\d+\D*)$/);
      if (fm) {
        var w1 = ctx.measureText(fm[1]).width, w2 = ctx.measureText(fm[2]).width;
        var sx = 992 - (w1 + w2);
        ctx.fillStyle = t.w >= t.l ? C.mint : C.ink;
        ctx.fillText(fm[1], sx, y + 66);
        ctx.fillStyle = t.l > t.w ? C.red : C.ink2;
        ctx.fillText(fm[2], sx + w1, y + 66);
      } else {
        ctx.textAlign = 'right'; ctx.fillStyle = C.ink;
        ctx.fillText(full, 992, y + 66); ctx.textAlign = 'left';
      }
      var lastM = row.m[0];
      var lastD = '';
      if (lastM && lastM.date) {
        var pm = /(\d{4})-(\d{2})-(\d{2})/.exec(String(lastM.date));
        if (pm) lastD = pm[2] + '.' + pm[3];
      }
      ctx.textAlign = 'right'; ctx.fillStyle = C.dim; ctx.font = scFont(16, 600);
      ctx.fillText(lastD ? T('summary.lastGame', { date: lastD }) : '', 992, y + 104);
      ctx.textAlign = 'left';
    });

    /* 꼬리: 다음 경기 · 최신 공지 · 주소 */
    var fy = 1206;
    ctx.fillStyle = 'rgba(255,255,255,.035)';
    roundRect(ctx, 64, fy, 730, 104, 20); ctx.fill();
    ctx.strokeStyle = 'rgba(136,219,225,.22)'; ctx.lineWidth = 1.4;
    roundRect(ctx, 64, fy, 730, 104, 20); ctx.stroke();
    ctx.fillStyle = C.mint; ctx.font = scFont(13, 800);
    ctx.fillText(T('summary.next'), 92, fy + 32);
    ctx.fillStyle = C.ink; ctx.font = scFont(25, 800);
    ctx.fillText(fitText(ctx, d.nextMain, 310, 25, 800), 92, fy + 64);
    ctx.fillStyle = C.dim; ctx.font = scFont(14, 600);
    ctx.fillText(fitText(ctx, d.nextSub, 310, 14, 600), 92, fy + 88);
    ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(430, fy + 18); ctx.lineTo(430, fy + 86); ctx.stroke();
    ctx.fillStyle = C.mint; ctx.font = scFont(13, 800);
    ctx.fillText(T('summary.notice'), 456, fy + 32);
    ctx.fillStyle = C.ink2; ctx.font = scFont(20, 700);
    ctx.fillText(fitText(ctx, d.notice || T('summary.noticeNone'), 300, 20, 700), 456, fy + 66);

    ctx.textAlign = 'right';
    ctx.fillStyle = C.mint; ctx.font = scFont(18, 800);
    ctx.fillText('dk-signal.vercel.app', 1016, fy + 36);
    ctx.fillStyle = C.dim; ctx.font = scFont(12, 600);
    ctx.fillText(T('summary.basis', { time: pad(now.getHours()) + ':' + pad(now.getMinutes()) }), 1016, fy + 62);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.font = scFont(11, 600);
    ctx.fillText('DK SIGNAL · ' + window.I18N.feedDate(now), 64, fy + 132);

    return canvas;
  }

  /* ---------- 카드 3종: 경기 없는 날 · 경기 전 · 경기 결과(세트별) ---------- */
  var SC_THEME_KEY = 'dk.signal.sc.theme';
  var SC_COMMENT_KEY = 'dk.signal.sc.comment';   /* 경기·세트별 코멘트 (이 기기에만) */
  var scTheme = store.get(SC_THEME_KEY, 'dark') === 'light' ? 'light' : 'dark';
  var SC_PICK_KEY = 'dk.signal.sc.pick';   /* 마지막으로 고른 경기 — 이 기기에만 */
  var scState = { mode: 'solo', matchId: '', pick: String(store.get(SC_PICK_KEY, '') || ''), picked: false, sets: [], idx: 0, loading: false, failed: '' };   /* v3.25.0: 고른 경기를 기억 */

  /* 내 한 줄 코멘트 — 경기·세트별로 이 기기에만 저장합니다. */
  function scCommentId() {
    var m = summaryMatch();
    var base = (m && m.id) ? String(m.id) : 'solo';
    var set = scState.mode === 'result' ? summarySet() : null;
    return base + (set ? ':' + set.number : '');
  }
  function scComment() {
    return String(store.get(SC_COMMENT_KEY + '.' + scCommentId(), '') || '');
  }
  function setScComment(text) {
    store.set(SC_COMMENT_KEY + '.' + scCommentId(), String(text || '').slice(0, 60));
  }
  function setScTheme(theme) {
    scTheme = theme === 'light' ? 'light' : 'dark';
    store.set(SC_THEME_KEY, scTheme);
    var host = $('#scTheme');
    if (host) {
      $$('#scTheme [data-sc-theme]').forEach(function (b) {
        var on = b.getAttribute('data-sc-theme') === scTheme;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', String(on));
      });
    }
  }

  /* 공식 POM(경기 MVP) — 지금 세트의 5인 중 같은 이름의 선수를 찾아 챔피언·KDA 를 붙입니다. */
  function scPomOf(d, set) {
    if (!d || !d.pom || !d.pom.name) return null;
    var np = normChamp(d.pom.name);
    var all = ((set && set.players) || []).concat((set && set.oppPlayers) || []);
    var row = null;
    for (var i = 0; i < all.length; i++) {
      var n = normChamp(all[i].player);
      if (n && (n === np || (np.length > 2 && (n.indexOf(np) === 0 || np.indexOf(n) === 0)))) { row = all[i]; break; }
    }
    var app = row && row.key ? calPlayer(row.key) : null;
    return {
      name: app ? pName(app) : (row ? row.player : d.pom.name),
      team: d.pom.team === 'opp'
        ? ((d.opponent && (d.opponent.code || d.opponent.name)) || '')
        : ((d.dk && d.dk.code) || 'DK'),
      isOpp: d.pom.team === 'opp',
      champion: row ? row.champion : '',
      role: row ? row.role : '',
      kda: row ? (row.k + '/' + row.d + '/' + row.a) : ''
    };
  }

  function kstTodayKey() {
    var n = new Date();
    return n.getFullYear() + '-' + pad(n.getMonth() + 1) + '-' + pad(n.getDate());
  }
  /* 가장 최근에 끝난 공식 경기 — 경기 없는 날에도 결과 카드(공식 POM 포함)를 만들 수 있게. */
  function scRecentMatch() {
    var list = mtList().filter(function (g) { return g.state === 'completed'; });
    return list[0] || null;
  }
  function summaryMatch() {
    /* v3.22.1: '오늘의 5인 카드' 탭을 없애 최근 경기 카드 하나만 만듭니다.
       오늘 경기가 있으면 그 경기(경기 전·진행 중·결과), 없으면 가장 최근에 끝난 공식 경기,
       둘 다 없을 때만 기존 5인 카드로 대체합니다 — 탭이 없어진 만큼 빈 시트가 뜨지 않게.
       v3.25.0: 이번에 직접 고른 경기(picked)가 있으면 그 경기, 없으면 오늘 경기가 우선이고,
       오늘 경기가 없는 날에는 지난번에 고른 경기(localStorage)를 그대로 보여 줍니다. */
    var today = kstTodayKey();
    var list = mtList();
    if (scState.pick && (scState.picked || !hasTodayMatch(list, today))) {
      for (var j = 0; j < list.length; j++) {
        if (String(list[j].id) === String(scState.pick)) return list[j];
      }
    }
    for (var i = 0; i < list.length; i++) {
      var iso = String(list[i].startIso || '');
      if (iso.slice(0, 10) === today) return list[i];
    }
    if (scState.pick) {
      for (var k = 0; k < list.length; k++) {
        if (String(list[k].id) === String(scState.pick)) return list[k];
      }
    }
    return scRecentMatch();
  }
  function hasTodayMatch(list, today) {
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].startIso || '').slice(0, 10) === today) return true;
    }
    return false;
  }
  function summarySet() {
    if (!scState.sets.length) return null;
    var idx = Math.max(0, Math.min(scState.sets.length - 1, scState.idx));
    return scState.sets[idx];
  }

  /* ---------- 경기 선택: 딮기가 실제로 뛴 날만 (v3.25.0) ---------- */
  function scMatchDays() {
    var seen = {}, out = [];
    mtList().forEach(function (g) {
      if (!g || g.state !== 'completed') return;
      var key = String(g.startIso || g.date || '').slice(0, 10);
      if (!key || seen[key]) return;
      seen[key] = true;
      out.push({ key: key, m: g });
    });
    return out;
  }
  /* 리그 약칭 — 월즈는 팬들이 부르는 이름(T('sc.worlds')), LCK 는 그대로, 나머지는 leagueName() */
  function scLeagueShort(m) {
    var slug = String((m.league && m.league.slug) || '').toLowerCase();
    if (slug === 'worlds') return T('sc.worlds');
    if (slug === 'lck') return 'LCK';
    return leagueName(m.league) || '';
  }
  function scDateParts(g) {
    var mm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(g.key || ''));
    return mm ? { y: mm[1], mo: mm[2], d: mm[3] } : { y: '', mo: '', d: '' };
  }
  function scDayText(g) {
    var p = scDateParts(g);
    return p.y ? p.y + '.' + p.mo + '.' + p.d : String(g.m.date || m0(g));
  }
  function m0(g) { return (g && g.m && g.m.date) || ''; }
  function scBlock(m) { return String((m && m.block) || '').trim(); }
  function scLeagueLabel(m) {
    return [scLeagueShort(m), m && m.block ? blockText(m.block) : ''].filter(Boolean).join(' ');
  }
  /* 시트 행의 '리그 · 스테이지' — 서버 언어와 무관하게 다시 표기합니다 */
  function scRowLeague(m) {
    return [leagueName(m && m.league), m && m.block ? blockText(m.block) : ''].filter(Boolean).join(' · ');
  }
  function scOpp(m) {
    return (m.opponent && (m.opponent.code || m.opponent.name)) || 'TBD';
  }
  /* 요일은 서버 문구 대신 경기 날짜(KST)로 다시 계산 — 언어를 바꿔도 바로 따라갑니다 (v3.25.0) */
  function scWeekday(m) {
    var mm = /^(\d{4})-(\d{2})-(\d{2})/.exec(String((m && m.startIso) || ''));
    if (!mm) return (m && m.weekday) || '';
    return window.I18N.weekday(new Date(Number(mm[1]), Number(mm[2]) - 1, Number(mm[3])));
  }
  function scResultText(m) {
    var r = m.win === true ? T('mt.win') : m.win === false ? T('mt.lose') : '';
    var sc = String(m.score || '').replace(/\s*:\s*/g, ':');
    return (sc + (r ? ' ' + r : '')).trim();
  }
  function scPickLabel() {
    var m = summaryMatch();
    if (!m) return { t: T('sc.none'), s: '' };
    var g = { key: String(m.startIso || '').slice(0, 10), m: m };
    return {
      t: scDayText(g) + ' (' + scWeekday(m) + ') · ' + scLeagueLabel(m),
      s: 'vs ' + scOpp(m) + ' · ' + scResultText(m)
    };
  }
  function scPickRow(g, curId) {
    var m = g.m;
    var on = String(curId || '') === String(m.id);
    var p = scDateParts(g);
    return '<button class="sc-pk-row' + (on ? ' is-on' : '') + '" type="button"' +
      ' aria-pressed="' + on + '" data-sc-pick="' + esc(m.id) + '">' +
      '<span class="sc-pk-l">' +
      '<span class="sc-pk-d">' + (on ? '<i class="sc-pk-check" aria-hidden="true">✓</i>' : '') +
      esc(p.y + '.' + p.mo + '.' + p.d) + ' <em>(' + esc(scWeekday(m)) + ')</em> <u>' + esc(m.time || '') + '</u></span>' +
      '<span class="sc-pk-m">' + esc(scRowLeague(m)) + ' · vs ' + esc(scOpp(m)) + '</span>' +
      '</span>' +
      '<span class="sc-pk-badge ' + (m.win ? 'is-w' : 'is-l') + '">' + esc(scResultText(m)) + '</span>' +
      '</button>';
  }
  function scPickGroups(days) {
    var out = [], cur = '';
    days.forEach(function (g) {
      var p = scDateParts(g);
      var label = scMonthLabel(p);
      if (label !== cur) { cur = label; out.push({ label: label, rows: [] }); }
      out[out.length - 1].rows.push(g);
    });
    return out;
  }
  /* 월 머리글 — '2026년 11월' / 'November 2026' / '11月 2026' … */
  function scMonthLabel(p) {
    var mon = '';
    if (p.y && p.mo) {
      mon = window.I18N.monthShort(new Date(Number(p.y), Number(p.mo) - 1, 1));
    }
    return T('sc.month', { y: p.y, m: String(Number(p.mo) || ''), mon: mon });
  }
  function renderScDates() {
    var days = scMatchDays();
    var bar = $('#scPickBar');
    if (bar) bar.hidden = days.length === 0;
    if (!days.length) {
      var empty = $('#scPickList');
      if (empty) empty.innerHTML = '';
      return;
    }
    if (!scState.pick || !days.some(function (g) { return String(g.m.id) === String(scState.pick); })) {
      /* 저장해 둔 경기가 이제 목록에 없으면(일정 창이 넘어감) 지우고, 기본은 오늘/최근 경기 */
      if (scState.pick) { scState.pick = ''; scState.picked = false; store.del(SC_PICK_KEY); }
    }
    var lab = scPickLabel();
    var tEl = $('#scPickTitle'), sEl = $('#scPickSub');
    if (tEl) tEl.textContent = lab.t;
    if (sEl) sEl.textContent = lab.s;
    var list = $('#scPickList');
    if (list) {
      var curMatch = summaryMatch();
      var curId = curMatch ? curMatch.id : '';
      list.innerHTML = scPickGroups(days).map(function (grp) {
        return '<div class="sc-pk-grp"><div class="sc-pk-gh">' + esc(grp.label) + '</div>' +
          grp.rows.map(function (g) { return scPickRow(g, curId); }).join('') + '</div>';
      }).join('');
      var n = $('#scPickCount');
      if (n) n.textContent = T('sc.count', { n: days.length });
    }
  }
  function openScPick() {
    var host = $('#scPicker');
    if (!host) return;
    host.hidden = false;
    var on = host.querySelector('.sc-pk-row.is-on');
    if (on && on.scrollIntoView) {
      try { on.scrollIntoView({ block: 'center' }); } catch (e) {}
    }
  }
  function closeScPick() {
    var host = $('#scPicker');
    if (host) host.hidden = true;
  }
  /* 카드에 적는 날짜 — 오늘이 아니라 그 경기가 열린 날 */
  function scMatchDate(m) {
    var iso = String((m && m.startIso) || '');
    var mm = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    if (!mm) return window.I18N.feedDate(new Date());
    return mm[1] + '.' + mm[2] + '.' + mm[3] + (scWeekday(m) ? ' (' + scWeekday(m) + ')' : '');
  }

  /* 챔피언 아이콘은 Data Dragon 이 CORS 를 허용해 캔버스에 그릴 수 있습니다. */
  var SC_IMG_CACHE = {};
  function loadImageCors(src) {
    if (!src) return Promise.resolve(null);
    if (SC_IMG_CACHE[src]) return Promise.resolve(SC_IMG_CACHE[src]);
    return new Promise(function (resolve) {
      var im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = function () { SC_IMG_CACHE[src] = im; resolve(im); };
      im.onerror = function () { resolve(null); };
      im.src = src;
    });
  }
  function loadChampIcons(names) {
    var uniq = {};
    (names || []).forEach(function (n) { if (n) uniq[n] = true; });
    var keys = Object.keys(uniq);
    return Promise.all(keys.map(function (n) { return loadImageCors(champImg(champKey(n))); })).then(function (list) {
      var map = {};
      keys.forEach(function (n, i) { map[n] = list[i]; });
      return map;
    });
  }

  function scBg(ctx, W, H) {
    if (scTheme === 'light') {
      var lb = ctx.createLinearGradient(0, 0, W, H);
      lb.addColorStop(0, '#F6FFFC'); lb.addColorStop(.45, '#EAFAF4'); lb.addColorStop(1, '#DFF6EE');
      ctx.fillStyle = lb; ctx.fillRect(0, 0, W, H);
      var lg = ctx.createRadialGradient(980, 60, 20, 980, 60, 640);
      lg.addColorStop(0, 'rgba(' + scMintRGB() + ',.16)'); lg.addColorStop(1, 'rgba(' + scMintRGB() + ',0)');
      ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H);
      var lg2 = ctx.createRadialGradient(70, 1260, 20, 70, 1260, 520);
      lg2.addColorStop(0, 'rgba(' + scMint2RGB() + ',.14)'); lg2.addColorStop(1, 'rgba(' + scMint2RGB() + ',0)');
      ctx.fillStyle = lg2; ctx.fillRect(0, 0, W, H);
      return;
    }
    var bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#04120F'); bg.addColorStop(.42, '#061A1A'); bg.addColorStop(1, '#03251F');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    var glow = ctx.createRadialGradient(960, 40, 20, 960, 40, 620);
    glow.addColorStop(0, 'rgba(' + scMintRGB() + ',.20)'); glow.addColorStop(1, 'rgba(' + scMintRGB() + ',0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    var glow2 = ctx.createRadialGradient(80, 1240, 20, 80, 1240, 520);
    glow2.addColorStop(0, 'rgba(' + scMint2RGB() + ',.10)'); glow2.addColorStop(1, 'rgba(' + scMint2RGB() + ',0)');
    ctx.fillStyle = glow2; ctx.fillRect(0, 0, W, H);
  }

  /* 선택한 테마 포인트(4종)를 캔버스 색으로 — CSS 토큰과 같은 값입니다. */
  function hexRGB(h) {
    var s = String(h || '').replace('#', '');
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    var n = parseInt(s, 16);
    if (!isFinite(n)) return '136,219,225';
    return ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255);
  }
  function scPoint() { return THEME_POINTS[themePoint] || THEME_POINTS.signal; }
  function scMint() { return scTheme === 'light' ? scPoint().ink : scPoint().c1; }
  function scMint2() { return scTheme === 'light' ? scPoint().ink2 : scPoint().c2; }
  function scMintRGB() { return hexRGB(scMint()); }
  function scMint2RGB() { return hexRGB(scMint2()); }
  /* 다크 / 라이트 카드 팔레트 — 캔버스는 CSS 변수를 못 쓰므로 여기서 직접 고릅니다. */
  function scColors() {
    if (scTheme === 'light') {
      return {
        ink: '#0E2C26', ink2: '#2F5750', muted: '#5F7D76', dim: '#7A968F',
        mint: scMint(), mint2: scMint2(), red: '#C9485A', line: 'rgba(18,60,52,.12)',
        mintRGB: scMintRGB(), glowRGB: scMint2RGB(), redRGB: '201,72,90',
        panel: 'rgba(255,255,255,.72)', track: 'rgba(18,60,52,.12)',
        lineSoft: 'rgba(18,60,52,.12)', line2: 'rgba(18,60,52,.18)', dot: 'rgba(18,60,52,.30)',
        softPanel: 'rgba(255,255,255,.78)',
        gradA: 'rgba(255,255,255,.94)', gradB: 'rgba(233,251,245,.96)',
        statsA: 'rgba(255,255,255,.92)', statsB: 'rgba(235,251,246,.94)',
        logoFilter: 'brightness(0)', pageInk: '#FFFFFF'
      };
    }
    return {
      ink: '#EAF6F3', ink2: '#A9C3BD', muted: '#78938D', dim: '#5A736D',
      mint: scMint(), mint2: scMint2(), red: '#FF6B7A', line: 'rgba(255,255,255,.09)',
      mintRGB: scMintRGB(), glowRGB: scMint2RGB(), redRGB: '255,107,122',
      panel: 'rgba(255,255,255,.035)', track: 'rgba(255,255,255,.06)',
      lineSoft: 'rgba(255,255,255,.08)', line2: 'rgba(255,255,255,.10)', dot: 'rgba(255,255,255,.18)',
      softPanel: 'rgba(13,22,33,.62)',
      gradA: 'rgba(9,32,30,.92)', gradB: 'rgba(6,20,20,.96)',
      statsA: 'rgba(9,38,34,.84)', statsB: 'rgba(5,22,22,.80)',
      logoFilter: 'brightness(0) invert(1)', pageInk: '#04120F'
    };
  }
  function scHeader(ctx, logo, C, kicker, dateStr) {
    var W = 1080;
    if (logo) {
      ctx.save();
      try { ctx.filter = C.logoFilter; } catch (e) {}
      ctx.drawImage(logo, 64, 56, 124, 72);
      ctx.restore();
    } else {
      ctx.fillStyle = C.line2;
      roundRect(ctx, 64, 56, 124, 72, 14); ctx.fill();
      ctx.fillStyle = C.ink; ctx.font = scFont(34, 900); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('DK', 126, 92);
      ctx.textAlign = 'left';
    }
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.ink; ctx.font = scFont(32, 900);
    ctx.fillText('DK', 212, 96);
    var dkW = ctx.measureText('DK ').width;
    ctx.fillStyle = C.mint; ctx.fillText('SIGNAL', 212 + dkW, 96);
    ctx.fillStyle = C.muted; ctx.font = scFont(18, 600);
    ctx.fillText(T('brand.sub'), 213, 124);

    ctx.textAlign = 'right';
    ctx.fillStyle = C.mint; ctx.font = scFont(17, 800);
    ctx.fillText('●  ' + kicker, 1016, 78);
    ctx.fillStyle = C.ink; ctx.font = scFont(26, 800);
    ctx.fillText(dateStr, 1016, 116);
    ctx.textAlign = 'left';

    ctx.strokeStyle = C.line; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(64, 168); ctx.lineTo(1016, 168); ctx.stroke();
    void W;
  }
  /* 상대팀은 이미지 CORS 가 막혀 있어 팀 코드 배지로 그립니다. */
  function scTeamBadge(ctx, C, label, x, y, w, h, accent) {
    ctx.fillStyle = accent ? 'rgba(' + C.redRGB + ',.12)' : 'rgba(' + C.mintRGB + ',.10)';
    roundRect(ctx, x, y, w, h, Math.min(18, h / 2)); ctx.fill();
    ctx.strokeStyle = accent ? 'rgba(' + C.redRGB + ',.42)' : 'rgba(' + C.mintRGB + ',.42)';
    ctx.lineWidth = 1.6;
    roundRect(ctx, x, y, w, h, Math.min(18, h / 2)); ctx.stroke();
    ctx.fillStyle = accent ? C.red : C.mint;
    ctx.font = scFont(Math.min(46, h * 0.5), 900);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(label || '').toUpperCase(), x + w / 2, y + h / 2 + 1);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }

  /* 경기 있는 날(경기 전): D-DAY · 시간 · 상대팀 + 오늘의 5인 솔랭 요약 */
  function drawMatchDayCard(logo, m, d) {
    var W = 1080, H = 1350;
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    var C = scColors();
    var now = new Date();
    scBg(ctx, W, H);
    scHeader(ctx, logo, C, T('summary.mkicker'), window.I18N.feedDate(now));

    /* TODAY'S MATCH 패널 */
    var px = 64, pw = 952, py = 186, ph = 212;
    var g = ctx.createLinearGradient(px, py, px + pw, py + ph);
    g.addColorStop(0, 'rgba(' + C.mintRGB + ',.10)'); g.addColorStop(.5, C.gradA); g.addColorStop(1, C.gradB);
    ctx.fillStyle = g;
    roundRect(ctx, px, py, pw, ph, 28); ctx.fill();
    ctx.strokeStyle = 'rgba(' + C.mintRGB + ',.32)'; ctx.lineWidth = 1.8;
    roundRect(ctx, px, py, pw, ph, 28); ctx.stroke();

    ctx.fillStyle = C.mint; ctx.font = scFont(15, 900);
    ctx.fillText('●  ' + T('summary.todayMatch'), px + 30, py + 36);
    var league = [leagueName(m.league), blockText(m.block)].filter(Boolean).join(' · ');
    if (league) {
      ctx.font = scFont(17, 800);
      var lw = ctx.measureText(league).width;
      ctx.fillStyle = 'rgba(' + C.mintRGB + ',.10)';
      roundRect(ctx, px + pw - 30 - lw - 30, py + 16, lw + 30, 34, 17); ctx.fill();
      ctx.strokeStyle = 'rgba(' + C.mintRGB + ',.34)'; ctx.lineWidth = 1.4;
      roundRect(ctx, px + pw - 30 - lw - 30, py + 16, lw + 30, 34, 17); ctx.stroke();
      ctx.fillStyle = C.mint; ctx.textAlign = 'center';
      ctx.fillText(league, px + pw - 30 - lw / 2 - 15, py + 39);
      ctx.textAlign = 'left';
    }

    /* 왼쪽 DK */
    if (logo) {
      ctx.save();
      try { ctx.filter = C.logoFilter; } catch (e) {}
      ctx.drawImage(logo, px + 66, py + 46, 138, 80);
      ctx.restore();
    }
    ctx.fillStyle = C.ink2; ctx.font = scFont(16, 800); ctx.textAlign = 'center';
    ctx.fillText((m.dk && m.dk.name) || 'DPLUS KIA', px + 137, py + 150);
    ctx.textAlign = 'left';

    /* 가운데 시간 */
    var cx = px + pw / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = C.mint; ctx.font = scFont(16, 900);
    ctx.fillText('V S', cx, py + 58);
    ctx.fillStyle = C.ink; ctx.font = scFont(74, 900);
    ctx.fillText(m.time || 'TBD', cx, py + 126);
    ctx.fillStyle = C.muted; ctx.font = scFont(17, 800);
    ctx.fillText([m.bo ? T('mt.bo', { n: m.bo }) : '', scWeekday(m) ? '(' + scWeekday(m) + ')' : ''].filter(Boolean).join('  '), cx, py + 154);
    ctx.textAlign = 'left';

    /* 오른쪽 상대 */
    var opp = m.opponent || {};
    var oppLabel = opp.code || opp.name || 'TBD';
    scTeamBadge(ctx, C, oppLabel, px + pw - 212, py + 46, 150, 84, true);
    ctx.fillStyle = C.ink2; ctx.font = scFont(16, 800); ctx.textAlign = 'center';
    ctx.fillText(String(opp.name || oppLabel), px + pw - 137, py + 150);
    ctx.textAlign = 'left';

    /* 아래줄: WATCH + 시작까지 */
    ctx.strokeStyle = C.lineSoft; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(px + 24, py + ph - 42); ctx.lineTo(px + pw - 24, py + ph - 42); ctx.stroke();
    ctx.fillStyle = C.mint; ctx.font = scFont(13, 900);
    ctx.fillText(T('summary.watch'), px + 30, py + ph - 16);
    ctx.fillStyle = C.muted; ctx.font = scFont(15, 700);
    ctx.fillText(T('summary.watchLine'), px + 118, py + ph - 16);
    var left = m.startIso ? Date.parse(m.startIso) - Date.now() : NaN;
    var countdown = T('summary.startsSoon');
    if (Number.isFinite(left) && left > 0) {
      var hh = Math.floor(left / 3600000), mm = Math.round((left % 3600000) / 60000);
      countdown = hh > 0 ? T('summary.startsIn', { h: hh, m: mm }) : T('summary.startsSoon');
    } else if (Number.isFinite(left)) {
      countdown = T('summary.liveNow');
    }
    ctx.font = scFont(16, 900);
    var cw2 = ctx.measureText(countdown).width;
    ctx.fillStyle = 'rgba(' + C.mintRGB + ',.12)';
    roundRect(ctx, px + pw - 30 - cw2 - 32, py + ph - 40, cw2 + 32, 32, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(' + C.mintRGB + ',.44)'; ctx.lineWidth = 1.4;
    roundRect(ctx, px + pw - 30 - cw2 - 32, py + ph - 40, cw2 + 32, 32, 16); ctx.stroke();
    ctx.fillStyle = C.mint; ctx.textAlign = 'center';
    ctx.fillText(countdown, px + pw - 30 - cw2 / 2 - 16, py + ph - 19);
    ctx.textAlign = 'left';

    /* 오늘의 DK 요약 */
    var ty = 452;
    ctx.font = scFont(52, 900);
    ctx.fillStyle = C.ink;
    var base = T('summary.title');
    var parts = base.split('DK');
    var tx = 64;
    if (parts.length > 1) {
      ctx.fillStyle = C.ink; ctx.fillText(parts[0], tx, ty);
      tx += ctx.measureText(parts[0]).width;
      ctx.fillStyle = C.mint; ctx.fillText('DK', tx, ty);
      tx += ctx.measureText('DK').width;
      ctx.fillStyle = C.ink; ctx.fillText(parts.slice(1).join('DK'), tx, ty);
    } else {
      ctx.fillStyle = C.ink; ctx.fillText(base, tx, ty);
    }
    ctx.textAlign = 'right'; ctx.fillStyle = C.muted; ctx.font = scFont(20, 700);
    ctx.fillText(T('summary.sub', { w: d.w, l: d.l }), 1016, ty - 4);
    ctx.textAlign = 'left';

    scPlayerRows(ctx, C, d, 64, 488, 952, 148, 6);
    scFoot(ctx, C, d, 1252, true, m);
    return canvas;
  }

  /* 5인 솔로랭크 요약줄 (두 카드가 같이 씀) */
  function scPlayerRows(ctx, C, d, px, py, pw, rh, gap) {
    var ph = rh * 5 + gap * 2;
    var panelGrad = ctx.createLinearGradient(px, py, px + pw, py + ph);
    panelGrad.addColorStop(0, C.statsA); panelGrad.addColorStop(1, C.statsB);
    ctx.fillStyle = panelGrad;
    roundRect(ctx, px, py, pw, ph, 28); ctx.fill();
    ctx.strokeStyle = 'rgba(' + C.mintRGB + ',.20)'; ctx.lineWidth = 1.6;
    roundRect(ctx, px, py, pw, ph, 28); ctx.stroke();

    var k = rh / 168;
    d.rows.forEach(function (row, i) {
      var y = py + 7 + i * rh;
      var p = row.p, t = row.t;
      if (i) {
        ctx.strokeStyle = C.track; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(px + 22, y - 4); ctx.lineTo(px + pw - 22, y - 4); ctx.stroke();
      }
      var cy = y + 76 * k;
      var ring = ctx.createLinearGradient(96, cy - 46, 184, cy + 46);
      ring.addColorStop(0, 'rgba(' + C.mintRGB + ',.55)'); ring.addColorStop(1, 'rgba(' + C.mintRGB + ',.12)');
      ctx.beginPath(); ctx.arc(140, cy, 44 * k, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(' + C.mintRGB + ',.10)'; ctx.fill();
      ctx.strokeStyle = ring; ctx.lineWidth = 2.4; ctx.stroke();
      var initial = (p.nameKo || p.nameEn || '?').slice(0, 1);
      ctx.fillStyle = C.mint; ctx.font = scFont(40 * k, 900);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(initial, 140, cy + 2);
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'center'; ctx.fillStyle = C.dim; ctx.font = scFont(14, 800);
      ctx.fillText(p.pos || '', 140, y + 152 * k);
      ctx.textAlign = 'left';

      ctx.fillStyle = C.ink; ctx.font = scFont(40 * k, 900);
      ctx.fillText(pName(p), 210, y + 58 * k);
      var nameW = ctx.measureText(pName(p)).width;
      if (p.key === myPick) {
        var cw = 118, chh = 30, cx = 210 + nameW + 14, cyy = y + 32 * k;
        ctx.fillStyle = 'rgba(' + C.mintRGB + ',.16)';
        roundRect(ctx, cx, cyy, cw, chh, 15); ctx.fill();
        ctx.strokeStyle = 'rgba(' + C.mintRGB + ',.5)'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.fillStyle = C.mint; ctx.font = scFont(15, 900);
        ctx.fillText('★ MY PICK', cx + 13, cyy + 21);
      }

      ctx.fillStyle = C.muted; ctx.font = scFont(21 * k, 600);
      ctx.fillText(pReal(p) + ' · ' + T('pos.' + (p.pos || 'TOP')), 210, y + 94 * k);
      ctx.fillStyle = C.ink2; ctx.font = scFont(23 * k, 700);
      ctx.fillText(tierText(p), 210, y + 132 * k);
      var tw = ctx.measureText(tierText(p)).width;
      ctx.fillStyle = C.mint; ctx.font = scFont(23 * k, 800);
      ctx.fillText(lpText(p), 210 + tw + 14, y + 132 * k);
      var lw = ctx.measureText(lpText(p)).width;
      ctx.fillStyle = C.dim; ctx.font = scFont(19 * k, 600);
      ctx.fillText('· ' + winRateText(p), 210 + tw + 14 + lw + 12, y + 132 * k);

      ctx.fillStyle = C.dim; ctx.font = scFont(15, 700);
      ctx.fillText(T('summary.recent'), 510, y + 36 * k);
      var bw = 34, bgap = 12, baseY = y + 112 * k;
      row.m.slice().reverse().forEach(function (mg, bi) {
        var bx = 510 + bi * (bw + bgap);
        var hgt = barHeight(mg) * 4.6 * k;
        var grd = ctx.createLinearGradient(bx, baseY - hgt, bx, baseY);
        if (mg.win) { grd.addColorStop(0, scMint()); grd.addColorStop(1, scMint2()); }
        else { grd.addColorStop(0, '#FF8C97'); grd.addColorStop(1, '#C44756'); }
        ctx.fillStyle = grd;
        roundRect(ctx, bx, baseY - hgt, bw, hgt, 7); ctx.fill();
        ctx.fillStyle = C.dim; ctx.font = scFont(12, 600);
        ctx.textAlign = 'center';
        ctx.fillText(String(mg.kda || ''), bx + bw / 2, y + 136 * k);
        ctx.textAlign = 'left';
      });

      var full = T('summary.winLose', { w: t.w, l: t.l });
      ctx.font = scFont(36 * k, 900);
      var fm = full.match(/^(.*?\d+\D+?)(\d+\D*)$/);
      if (fm) {
        var w1 = ctx.measureText(fm[1]).width, w2 = ctx.measureText(fm[2]).width;
        var sx = 992 - (w1 + w2);
        ctx.fillStyle = t.w >= t.l ? C.mint : C.ink;
        ctx.fillText(fm[1], sx, y + 66 * k);
        ctx.fillStyle = t.l > t.w ? C.red : C.ink2;
        ctx.fillText(fm[2], sx + w1, y + 66 * k);
      } else {
        ctx.textAlign = 'right'; ctx.fillStyle = C.ink;
        ctx.fillText(full, 992, y + 66 * k); ctx.textAlign = 'left';
      }
      var lastM = row.m[0];
      var lastD = '';
      if (lastM && lastM.date) {
        var pm = /(\d{4})-(\d{2})-(\d{2})/.exec(String(lastM.date));
        if (pm) lastD = pm[2] + '.' + pm[3];
      }
      ctx.textAlign = 'right'; ctx.fillStyle = C.dim; ctx.font = scFont(16, 600);
      ctx.fillText(lastD ? T('summary.lastGame', { date: lastD }) : '', 992, y + 104 * k);
      ctx.textAlign = 'left';
    });
  }

  function scFoot(ctx, C, d, fy, withAlert, m) {
    ctx.fillStyle = C.panel;
    roundRect(ctx, 64, fy, 730, 78, 20); ctx.fill();
    ctx.strokeStyle = 'rgba(' + C.mintRGB + ',.22)'; ctx.lineWidth = 1.4;
    roundRect(ctx, 64, fy, 730, 78, 20); ctx.stroke();
    ctx.fillStyle = C.mint; ctx.font = scFont(12, 900);
    ctx.fillText(withAlert ? T('summary.matchAlert') : T('summary.next'), 92, fy + 28);
    ctx.fillStyle = C.ink; ctx.font = scFont(21, 800);
    if (withAlert && m) {
      ctx.fillText(fitText(ctx, 'DK vs ' + ((m.opponent && (m.opponent.code || m.opponent.name)) || 'TBD') + ' · ' + (m.time || 'TBD'), 320, 21, 800), 92, fy + 58);
    } else {
      ctx.fillText(fitText(ctx, d.nextMain, 320, 21, 800), 92, fy + 56);
      ctx.fillStyle = C.dim; ctx.font = scFont(13, 600);
      ctx.fillText(fitText(ctx, d.nextSub, 320, 13, 600), 92, fy + 74);
    }
    ctx.strokeStyle = C.lineSoft; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(430, fy + 14); ctx.lineTo(430, fy + 64); ctx.stroke();
    var cmt = scComment();
    ctx.fillStyle = C.mint; ctx.font = scFont(12, 900);
    ctx.fillText(cmt ? '✍️ ' + T('summary.myComment') : (T('summary.noticeTitle') || T('summary.notice')), 456, fy + 28);
    ctx.fillStyle = C.ink2; ctx.font = scFont(18, 700);
    ctx.fillText(fitText(ctx, cmt || d.notice || T('summary.noticeNone'), 300, 18, 700), 456, fy + 58);

    ctx.textAlign = 'right';
    ctx.fillStyle = C.mint; ctx.font = scFont(17, 800);
    ctx.fillText('dk-signal.vercel.app', 1016, fy + 32);
    ctx.fillStyle = C.dim; ctx.font = scFont(12, 600);
    var now = new Date();
    ctx.fillText(T('summary.basis', { time: pad(now.getHours()) + ':' + pad(now.getMinutes()) }), 1016, fy + 56);
    ctx.textAlign = 'left';
  }

  /* 경기 결과(세트 선택): 진영 · 양 팀 밴 · DK 5인 픽 · K/D/A · 팀 내 딜 비중 */
  function drawMatchResultCard(logo, m, d, set, icons) {
    var W = 1080, H = 1350;
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    var C = scColors();
    var now = new Date();
    scBg(ctx, W, H);
    scHeader(ctx, logo, C, T('summary.rkicker'), window.I18N.feedDate(now));

    var px = 64, pw = 952;
    var dkWins = d.dk && d.dk.wins != null ? d.dk.wins : (m.dk && m.dk.gameWins);
    var opWins = d.opponent && d.opponent.wins != null ? d.opponent.wins : (m.opponent && m.opponent.gameWins);
    var outcome = d.win != null ? d.win : m.win;

    /* FINAL 패널 */
    var py = 182, ph = 212;
    var g = ctx.createLinearGradient(px, py, px + pw, py + ph);
    g.addColorStop(0, 'rgba(' + C.mintRGB + ',.10)'); g.addColorStop(.5, C.gradA); g.addColorStop(1, C.gradB);
    ctx.fillStyle = g;
    roundRect(ctx, px, py, pw, ph, 28); ctx.fill();
    ctx.strokeStyle = 'rgba(' + C.mintRGB + ',.32)'; ctx.lineWidth = 1.8;
    roundRect(ctx, px, py, pw, ph, 28); ctx.stroke();

    ctx.fillStyle = C.mint; ctx.font = scFont(15, 900);
    ctx.fillText('●  ' + T('summary.finalTag'), px + 30, py + 36);
    var league = [leagueName(m.league), blockText(m.block), m.bo ? T('mt.bo', { n: m.bo }) : ''].filter(Boolean).join(' · ');
    if (league) {
      ctx.font = scFont(16, 800);
      var lw = ctx.measureText(league).width;
      ctx.fillStyle = 'rgba(' + C.mintRGB + ',.10)';
      roundRect(ctx, px + pw - 30 - lw - 30, py + 16, lw + 30, 32, 16); ctx.fill();
      ctx.strokeStyle = 'rgba(' + C.mintRGB + ',.34)'; ctx.lineWidth = 1.4;
      roundRect(ctx, px + pw - 30 - lw - 30, py + 16, lw + 30, 32, 16); ctx.stroke();
      ctx.fillStyle = C.mint; ctx.textAlign = 'center';
      ctx.fillText(league, px + pw - 30 - lw / 2 - 15, py + 38);
      ctx.textAlign = 'left';
    }

    if (logo) {
      ctx.save();
      try { ctx.filter = C.logoFilter; } catch (e) {}
      ctx.drawImage(logo, px + 66, py + 44, 138, 80);
      ctx.restore();
    }
    ctx.fillStyle = C.ink2; ctx.font = scFont(16, 800); ctx.textAlign = 'center';
    ctx.fillText((m.dk && m.dk.name) || 'DPLUS KIA', px + 137, py + 150);
    ctx.textAlign = 'left';

    var cx = px + pw / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = C.dim; ctx.font = scFont(13, 900);
    ctx.fillText(T('summary.finalScore'), cx, py + 48);
    ctx.fillStyle = C.ink; ctx.font = scFont(66, 900);
    ctx.fillText((dkWins == null ? '-' : dkWins) + ' : ' + (opWins == null ? '-' : opWins), cx - 26, py + 114);
    if (outcome != null) {
      ctx.font = scFont(16, 900);
      var wtxt = T(outcome ? 'mt.dkWin' : 'mt.dkLoss');
      var ww = ctx.measureText(wtxt).width;
      ctx.fillStyle = outcome ? C.mint : C.red;
      roundRect(ctx, cx + 52, py + 88, ww + 22, 28, 14); ctx.fill();
      ctx.fillStyle = '#04120F'; ctx.textAlign = 'left';
      ctx.fillText(wtxt, cx + 63, py + 108);
      ctx.textAlign = 'center';
    }
    ctx.fillStyle = C.muted; ctx.font = scFont(15, 700);
    var subline = [m.bo ? T('mt.bo', { n: m.bo }) : '', set ? T('mt.setN', { n: set.number }) + ' · ' + mtDur(set.duration || 0) : ''].filter(Boolean).join(' · ');
    ctx.fillText(subline, cx, py + 142);
    ctx.textAlign = 'left';

    var opp = m.opponent || {};
    scTeamBadge(ctx, C, opp.code || opp.name || 'TBD', px + pw - 212, py + 44, 150, 84, true);
    ctx.fillStyle = C.ink2; ctx.font = scFont(16, 800); ctx.textAlign = 'center';
    ctx.fillText(String(opp.name || opp.code || ''), px + pw - 137, py + 150);
    ctx.textAlign = 'left';

    /* KILL / GOLD / 시간 */
    ctx.strokeStyle = C.lineSoft; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(px + 24, py + ph - 40); ctx.lineTo(px + pw - 24, py + ph - 40); ctx.stroke();
    ctx.fillStyle = C.mint; ctx.font = scFont(12, 900);
    ctx.fillText('VOD', px + 30, py + ph - 15);
    ctx.fillStyle = C.muted; ctx.font = scFont(14, 700);
    ctx.fillText(T('summary.watchLine'), px + 78, py + ph - 15);
    ctx.textAlign = 'right'; ctx.fillStyle = C.ink2; ctx.font = scFont(13, 800);
    var t = set && set.team && set.team.dk ? set.team.dk : null;
    var o = set && set.team && set.team.opp ? set.team.opp : null;
    var objLine = t ? ('K ' + t.kills + ' : ' + (o ? o.kills : '-') + '   GOLD ' + (t.gold / 1000).toFixed(1) + 'k : ' + (o ? (o.gold / 1000).toFixed(1) + 'k' : '-')) : '';
    ctx.fillText(objLine + (m.time ? '   ·   ' + m.time + ' ' + T('mt.kst') : ''), px + pw - 30, py + ph - 15);
    ctx.textAlign = 'left';

    /* BAN / PICK 패널 (밴 기록이 없으면 한 줄짜리 안내로 줄입니다) */
    var hasBans = !!(set && set.bans && ((set.bans.dk && set.bans.dk.length) || (set.bans.opp && set.bans.opp.length)));
    /* 밴 두 줄 사이: DK 밴 챔피언 이름 라벨과 상대 팀 밴 아이콘이 붙지 않게 4~6px 여유를 둡니다. */
    var by = py + ph + 14, bh = hasBans ? 200 : 118; var banGap = 74;
    ctx.fillStyle = C.softPanel;
    roundRect(ctx, px, by, pw, bh, 24); ctx.fill();
    ctx.strokeStyle = C.lineSoft; ctx.lineWidth = 1.4;
    roundRect(ctx, px, by, pw, bh, 24); ctx.stroke();

    ctx.fillStyle = C.mint; ctx.font = scFont(14, 900);
    ctx.fillText('BAN / PICK', px + 26, by + 32);
    ctx.fillStyle = C.ink; ctx.font = scFont(20, 900);
    var banTitle = T('mt.banTitle', { n: set ? set.number : 1 });
    ctx.fillText(banTitle, px + 138, by + 33);
    ctx.fillStyle = C.dim; ctx.font = scFont(13, 700);
    ctx.fillText(T('mt.banSub') + (set && set.dkSide ? ' · ' + (set.dkSide === 'blue' ? '🔵 ' + T('mt.blue') : '🔴 ' + T('mt.red')) : ''), px + 26 + 138 + ctx.measureText(banTitle).width + 16, by + 33);

    /* 오른쪽 세트 탭 */
    var tabs = d.sets || [];
    var tabW = 86, tabH = 32, gapT = 6;
    var tx0 = px + pw - 26 - (tabs.length * (tabW + gapT) - gapT);
    tabs.forEach(function (s, i) {
      var on = set && Number(s.number) === Number(set.number);
      var x = tx0 + i * (tabW + gapT);
      ctx.fillStyle = on ? 'rgba(' + C.mintRGB + ',.22)' : C.panel;
      roundRect(ctx, x, by + 14, tabW, tabH, 9); ctx.fill();
      ctx.strokeStyle = on ? 'rgba(' + C.mintRGB + ',.5)' : C.lineSoft; ctx.lineWidth = 1.2;
      roundRect(ctx, x, by + 14, tabW, tabH, 9); ctx.stroke();
      ctx.fillStyle = on ? C.ink : C.muted; ctx.font = scFont(12, 800); ctx.textAlign = 'center';
      var label = T('mt.setN', { n: s.number }) + (s.win == null ? '' : ' ' + T(s.win ? 'mt.shortWin' : 'mt.shortLose'));
      ctx.fillText(label, x + tabW / 2, by + 34);
      ctx.textAlign = 'left';
    });

    /* 밴 5:5 */
    var rowY = by + 64;
    if (hasBans) {
      scBanRow(ctx, C, (d.dk && (d.dk.code || 'DK')) || 'DK', px + 26, rowY, set.bans.dk, icons, false);
      scBanRow(ctx, C, opp.code || opp.name || 'TBD', px + 26, rowY + banGap, set.bans.opp, icons, true);
    } else {
      ctx.fillStyle = C.dim; ctx.font = scFont(16, 600);
      ctx.fillText(T('mt.banNone'), px + 26, rowY + 4);
    }

    /* 공식 POM 히어로 — Leaguepedia `MatchSchedule.MVP`. 없으면 이 영역을 그리지 않습니다. */
    var pomInfo = scPomOf(d, set);
    var pomH = 0;
    if (pomInfo) {
      pomH = 58;
      var py2 = by + bh + 12;
      var pg = ctx.createLinearGradient(px, py2, px + pw, py2 + pomH);
      pg.addColorStop(0, 'rgba(' + C.mintRGB + ',.20)');
      pg.addColorStop(1, 'rgba(' + C.mintRGB + ',.04)');
      ctx.fillStyle = pg;
      roundRect(ctx, px, py2, pw, pomH, 18); ctx.fill();
      ctx.strokeStyle = 'rgba(' + C.mintRGB + ',.46)'; ctx.lineWidth = 1.6;
      roundRect(ctx, px, py2, pw, pomH, 18); ctx.stroke();
      ctx.fillStyle = C.mint; ctx.font = scFont(13, 900);
      ctx.fillText('🏆 ' + T('summary.pom'), px + 24, py2 + 24);
      ctx.fillStyle = C.ink; ctx.font = scFont(23, 900);
      ctx.fillText(fitText(ctx, pomInfo.name, 300, 23, 900), px + 24, py2 + 48);
      ctx.fillStyle = C.muted; ctx.font = scFont(14, 700);
      var pomSub = pomInfo.champion
        ? champText(pomInfo.champion) + ' · ' + roleText(pomInfo.role) + '   ' + pomInfo.kda
        : T('summary.pomSub');
      ctx.fillText(fitText(ctx, pomSub, 420, 14, 700), px + 232, py2 + 46);
      scTeamBadge(ctx, C, pomInfo.team, px + pw - 146, py2 + 11, 122, 36, !pomInfo.isOpp);
    }

    /* 5인 경기 스탯 */
    var ty = by + bh + 44 + (pomH ? pomH + 12 : 0);
    ctx.font = scFont(38, 900);
    ctx.fillStyle = C.ink; ctx.fillText('5 ', 64, ty);
    ctx.fillStyle = C.mint; ctx.fillText(T('mt.statsTitle'), 64 + ctx.measureText('5 ').width, ty);
    ctx.textAlign = 'right'; ctx.fillStyle = C.muted; ctx.font = scFont(15, 700);
    ctx.fillText(T('mt.statsSub', { n: set ? set.number : 1 }), 1016, ty);
    ctx.textAlign = 'left';

    var ry0 = ty + 16, rh = 98, gap2 = 5;
    var ph2 = rh * 5 + gap2 * 2;
    var grad = ctx.createLinearGradient(64, ry0, 1016, ry0 + ph2);
    grad.addColorStop(0, C.statsA); grad.addColorStop(1, C.statsB);
    ctx.fillStyle = grad;
    roundRect(ctx, 64, ry0, 952, ph2, 26); ctx.fill();
    ctx.strokeStyle = 'rgba(' + C.mintRGB + ',.20)'; ctx.lineWidth = 1.6;
    roundRect(ctx, 64, ry0, 952, ph2, 26); ctx.stroke();

    (set && set.players ? set.players : []).forEach(function (p, i) {
      var y = ry0 + 6 + i * rh;
      if (i) {
        ctx.strokeStyle = C.track; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(86, y - 3); ctx.lineTo(994, y - 3); ctx.stroke();
      }
      var isPick = p.key && p.key === myPick;
      if (isPick) {
        ctx.fillStyle = 'rgba(' + C.mintRGB + ',.10)';
        roundRect(ctx, 70, y + 2, 940, rh - 6, 14); ctx.fill();
      }
      var ix = 90, iy = y + 16, isz = 66;
      var icon = icons && p.champion ? icons[p.champion] : null;
      if (icon) {
        ctx.save();
        roundRect(ctx, ix, iy, isz, isz, 14); ctx.clip();
        ctx.drawImage(icon, ix, iy, isz, isz);
        ctx.restore();
        ctx.strokeStyle = isPick ? 'rgba(' + C.mintRGB + ',.7)' : 'rgba(' + C.mintRGB + ',.34)'; ctx.lineWidth = 1.6;
        roundRect(ctx, ix, iy, isz, isz, 14); ctx.stroke();
      } else {
        ctx.fillStyle = C.track;
        roundRect(ctx, ix, iy, isz, isz, 14); ctx.fill();
      }
      var app = p.key ? calPlayer(p.key) : null;
      var nm = app ? pName(app) : p.player;
      ctx.fillStyle = C.ink; ctx.font = scFont(30, 900);
      ctx.fillText(nm, 186, y + 50);
      var nw = ctx.measureText(nm).width;
      if (isPick) {
        ctx.fillStyle = 'rgba(' + C.mintRGB + ',.16)';
        roundRect(ctx, 186 + nw + 12, y + 28, 104, 26, 13); ctx.fill();
        ctx.strokeStyle = 'rgba(' + C.mintRGB + ',.5)'; ctx.lineWidth = 1.2;
        roundRect(ctx, 186 + nw + 12, y + 28, 104, 26, 13); ctx.stroke();
        ctx.fillStyle = C.mint; ctx.font = scFont(13, 900);
        ctx.fillText('★ MY PICK', 186 + nw + 21, y + 46);
      }
      ctx.fillStyle = C.muted; ctx.font = scFont(17, 600);
      ctx.fillText(fitText(ctx, champText(p.champion) + ' · ' + roleText(p.role), 330, 17, 600), 186, y + 78);

      /* K/D/A */
      ctx.textAlign = 'center';
      var kx = 634;
      ctx.font = scFont(30, 900);
      var kstr = String(p.k) + ' / ' + String(p.d) + ' / ' + String(p.a);
      var kParts = [[String(p.k), C.ink], [' / ', C.dim], [String(p.d), C.red], [' / ', C.dim], [String(p.a), C.ink]];
      ctx.font = scFont(30, 900);
      var total = 0;
      kParts.forEach(function (pp) { total += ctx.measureText(pp[0]).width; });
      var kx0 = kx - total / 2;
      kParts.forEach(function (pp) {
        ctx.fillStyle = pp[1]; ctx.textAlign = 'left';
        ctx.fillText(pp[0], kx0, y + 60);
        kx0 += ctx.measureText(pp[0]).width;
      });
      ctx.textAlign = 'center'; ctx.fillStyle = C.dim; ctx.font = scFont(11, 800);
      ctx.fillText('K D A', kx, y + 84);

      /* 딜 비중 */
      var sx = 716, sw = 268;
      ctx.textAlign = 'left';
      ctx.fillStyle = C.mint; ctx.font = scFont(26, 900);
      ctx.fillText(p.damageShare == null ? '–' : p.damageShare + '%', sx, y + 56);
      ctx.fillStyle = C.dim; ctx.font = scFont(11, 800);
      ctx.textAlign = 'right';
      ctx.fillText(T('mt.share'), sx + sw, y + 50);
      ctx.textAlign = 'left';
      ctx.fillStyle = C.line2;
      roundRect(ctx, sx, y + 70, sw, 7, 4); ctx.fill();
      if (p.damageShare != null) {
        var wpx = Math.max(4, Math.min(sw, sw * (p.damageShare / 34)));
        var bg2 = ctx.createLinearGradient(sx, 0, sx + wpx, 0);
        bg2.addColorStop(0, scMint2()); bg2.addColorStop(1, scMint());
        ctx.fillStyle = bg2;
        roundRect(ctx, sx, y + 70, wpx, 7, 4); ctx.fill();
      }
      void kstr;
    });

    /* 꼬리 */
    var fy = Math.min(1240, ry0 + ph2 + 18);
    ctx.fillStyle = C.panel;
    roundRect(ctx, 64, fy, 730, 62, 18); ctx.fill();
    ctx.strokeStyle = 'rgba(' + C.mintRGB + ',.22)'; ctx.lineWidth = 1.4;
    roundRect(ctx, 64, fy, 730, 62, 18); ctx.stroke();
    var mvp = null;
    (set && set.players ? set.players : []).forEach(function (p) {
      if (mvp == null || (p.damageShare || 0) > (mvp.damageShare || 0)) mvp = p;
    });
    var mvpApp = mvp && mvp.key ? calPlayer(mvp.key) : null;
    ctx.fillStyle = C.mint; ctx.font = scFont(12, 900);
    ctx.fillText(pomInfo ? '🏆 ' + T('summary.pom') : 'SET MVP', 92, fy + 24);
    ctx.fillStyle = C.ink; ctx.font = scFont(19, 800);
    var mvpText = pomInfo
      ? (pomInfo.name + (pomInfo.champion ? ' · ' + champText(pomInfo.champion) + ' ' + pomInfo.kda : ''))
      : (mvp ? (mvpApp ? pName(mvpApp) : mvp.player) + ' · ' + champText(mvp.champion) + ' ' + mvp.k + '/' + mvp.d + '/' + mvp.a : '–');
    ctx.fillText(fitText(ctx, mvpText, 320, 19, 800), 92, fy + 48);
    ctx.strokeStyle = C.lineSoft; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(430, fy + 12); ctx.lineTo(430, fy + 50); ctx.stroke();
    var cmt = scComment();
    ctx.fillStyle = C.mint; ctx.font = scFont(12, 900);
    ctx.fillText(cmt ? '✍️ ' + T('summary.myComment') : T('summary.matchAlert'), 456, fy + 24);
    ctx.fillStyle = C.ink2; ctx.font = scFont(16, 700);
    ctx.fillText(fitText(ctx, cmt || T('summary.alertBody'), 300, 16, 700), 456, fy + 48);

    ctx.textAlign = 'right';
    ctx.fillStyle = C.mint; ctx.font = scFont(17, 800);
    ctx.fillText('dk-signal.vercel.app', 1016, fy + 24);
    ctx.fillStyle = C.dim; ctx.font = scFont(12, 600);
    ctx.fillText(T('summary.basis', { time: pad(now.getHours()) + ':' + pad(now.getMinutes()) }), 1016, fy + 48);
    ctx.textAlign = 'left';
    return canvas;
  }

  /* 밴 한 줄: 팀 코드 + 5개 챔피언 (흑백 + 붉은 사선) */
  function scBanRow(ctx, C, team, x, y, bans, icons, isOpp) {
    ctx.fillStyle = C.mint; ctx.font = scFont(12, 900);
    ctx.fillText(String(team || '').toUpperCase(), x, y + 12);
    ctx.fillStyle = C.dim; ctx.font = scFont(10, 800);
    ctx.fillText('BAN', x, y + 28);
    var bx = x + 74, size = 52, gap = 10;
    var list = bans || [];
    if (!list.length) {
      ctx.fillStyle = C.dim; ctx.font = scFont(14, 700);
      ctx.fillText(T('mt.banEmpty'), bx, y + 16);
      return;
    }
    list.slice(0, 5).forEach(function (b, i) {
      var ix = bx + i * (size + gap);
      var icon = icons && b ? icons[b] : null;
      if (icon) {
        ctx.save();
        roundRect(ctx, ix, y - 18, size, size, 11); ctx.clip();
        try { ctx.filter = 'grayscale(.85) brightness(.9)'; } catch (e) {}
        ctx.drawImage(icon, ix, y - 18, size, size);
        ctx.restore();
      } else {
        ctx.fillStyle = C.track;
        roundRect(ctx, ix, y - 18, size, size, 11); ctx.fill();
      }
      ctx.strokeStyle = isOpp ? 'rgba(' + C.redRGB + ',.32)' : 'rgba(' + C.mintRGB + ',.28)'; ctx.lineWidth = 1.2;
      roundRect(ctx, ix, y - 18, size, size, 11); ctx.stroke();
      ctx.strokeStyle = 'rgba(' + C.redRGB + ',.85)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ix + 8, y - 18 + size - 8);
      ctx.lineTo(ix + size - 8, y - 18 + 8);
      ctx.stroke();
      ctx.fillStyle = C.muted; ctx.font = scFont(11, 600); ctx.textAlign = 'center';
      ctx.fillText(fitText(ctx, champText(b), size, 11, 600), ix + size / 2, y + 48);
      ctx.textAlign = 'left';
    });
  }

  /* ---------- v3.24.0 · 오늘 요약 카드 「혼합안(C안)」 ----------
   * 대형 스코어 + TEAM TOTAL 띠 + 5:5 선수 비교 + 독립 POM 박스 + 5:5 한 줄 밴픽.
   * 데이터 정합성(클로드 피드백): TEAM TOTAL 킬은 '선수 5인의 킬 합계'로 계산해 화면 안에서
   * 100% 일치시킵니다. (라이브 데이터에서 팀 표기 킬과 선수 합이 1개 어긋나는 판이 있었습니다.)
   * 선수 5인이 없을 때만 팀 표기 값으로 대체합니다. */
  function mixTotals(players, team) {
    var list = Array.isArray(players) ? players : [];
    var five = list.length >= 5;
    var kills = 0, gold = 0;
    list.forEach(function (p) { kills += Number(p.k) || 0; gold += Number(p.gold) || 0; });
    return {
      kills: five ? kills : (Number(team && team.kills) || kills),
      gold: five ? gold : (Number(team && team.gold) || gold),
      dragons: Number(team && team.dragons) || 0,
      barons: Number(team && team.barons) || 0
    };
  }
  function mixK(n) {
    n = Number(n) || 0;
    return (n / 1000).toFixed(1) + 'k';
  }
  function mixDur(sec) {
    var s = Math.max(0, Math.round(Number(sec) || 0));
    return Math.floor(s / 60) + ':' + pad(s % 60);
  }
  function drawMatchMixCard(logo, m, d, set, icons) {
    var W = 1080, H = 1350;
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    var C = scColors();
    var now = new Date();
    scBg(ctx, W, H);
    scHeader(ctx, logo, C, T('summary.rkicker'), scMatchDate(m));

    var px = 64, pw = 952;
    var dkRows = (set && set.players) || [];
    var opRows = (set && set.oppPlayers) || [];
    var team = set && set.team ? set.team : {};
    var totDK = mixTotals(dkRows, team.dk);
    var totOP = mixTotals(opRows, team.opp);
    var opp = m.opponent || {};
    var oppCode = String(opp.code || opp.name || 'TBD');
    var dkCode = String((m.dk && (m.dk.code || 'DK')) || 'DK');
    var dkWins = d && d.dk && d.dk.wins != null ? d.dk.wins : (m.dk && m.dk.gameWins);
    var opWins = d && d.opponent && d.opponent.wins != null ? d.opponent.wins : (opp.wins != null ? opp.wins : opp.gameWins);
    var dkWon = d && d.win != null ? d.win : m.win;
    var pom = scPomOf(d, set);
    var pomRow = null;
    if (pom) {
      var all = dkRows.concat(opRows);
      for (var i = 0; i < all.length; i++) {
        var nm = all[i].player || '';
        var app = all[i].key ? calPlayer(all[i].key) : null;
        if (normChamp(nm) === normChamp(pom.name) || (app && normChamp(pName(app)) === normChamp(pom.name))) { pomRow = all[i]; break; }
      }
    }
    /* 공식 POM 이 없으면 그 세트 딜 비중 1위를 '세트 MVP'로 (박스는 그대로 보여 줍니다). */
    var pomFallback = false;
    if (!pom) {
      var best = null;
      dkRows.concat(opRows).forEach(function (r) {
        if (!best || (Number(r.damageShare) || 0) > (Number(best.damageShare) || 0)) best = r;
      });
      if (best) {
        pomFallback = true;
        var app2 = best.key ? calPlayer(best.key) : null;
        var inDk = dkRows.indexOf(best) > -1;
        pom = {
          name: app2 ? pName(app2) : best.player,
          team: inDk ? dkCode : oppCode,
          isOpp: !inDk,
          champion: best.champion || '',
          role: best.role || '',
          kda: (best.k || 0) + '/' + (best.d || 0) + '/' + (best.a || 0)
        };
        pomRow = best;
      }
    }

    /* ===== 1) 대형 스코어 패널 ===== */
    var py = 182, ph = 230;
    var g = ctx.createLinearGradient(px, py, px + pw, py + ph);
    g.addColorStop(0, 'rgba(' + C.mintRGB + ',.10)'); g.addColorStop(.5, C.gradA); g.addColorStop(1, C.gradB);
    ctx.fillStyle = g;
    roundRect(ctx, px, py, pw, ph, 28); ctx.fill();
    ctx.strokeStyle = 'rgba(' + C.mintRGB + ',.32)'; ctx.lineWidth = 1.8;
    roundRect(ctx, px, py, pw, ph, 28); ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = C.mint; ctx.font = scFont(15, 900);
    ctx.fillText(T('summary.finalScore').split('').join('\u200A'), px + pw / 2, py + 30);

    /* DK 로고 상자 · 상대 팀 코드 상자 */
    var boxW = 136, boxH = 84, boxY = py + 44;
    if (logo) {
      ctx.save();
      ctx.fillStyle = 'rgba(' + C.mintRGB + ',.08)';
      roundRect(ctx, px + 56, boxY, boxW, boxH, 22); ctx.fill();
      ctx.strokeStyle = 'rgba(' + C.mintRGB + ',.30)'; ctx.lineWidth = 1.6;
      roundRect(ctx, px + 56, boxY, boxW, boxH, 22); ctx.stroke();
      try { ctx.filter = C.logoFilter; } catch (e) {}
      ctx.drawImage(logo, px + 56 + (boxW - 108) / 2, boxY + (boxH - 62) / 2, 108, 62);
      ctx.restore();
    } else {
      scTeamBadge(ctx, C, dkCode, px + 56, boxY, boxW, boxH, false);
    }
    ctx.fillStyle = C.ink2; ctx.font = scFont(15, 800);
    ctx.fillText(String((m.dk && m.dk.name) || 'DPLUS KIA').toUpperCase(), px + 56 + boxW / 2, boxY + boxH + 22);
    scTeamBadge(ctx, C, oppCode, px + pw - 56 - boxW, boxY, boxW, boxH, true);
    ctx.fillStyle = C.ink2; ctx.font = scFont(15, 800);
    ctx.fillText(String(opp.name || oppCode).toUpperCase(), px + pw - 56 - boxW / 2, boxY + boxH + 22);

    /* 스코어 — 진 쪽 숫자는 흐리게 */
    var cx = px + pw / 2;
    var sDK = dkWins == null ? '-' : String(dkWins);
    var sOP = opWins == null ? '-' : String(opWins);
    ctx.font = scFont(104, 900);
    var wDK = ctx.measureText(sDK).width, wColon = ctx.measureText(' : ').width, wOP = ctx.measureText(sOP).width;
    var sx = cx - (wDK + wColon + wOP) / 2;
    ctx.textAlign = 'left';
    ctx.fillStyle = dkWon === false ? C.dim : C.ink;
    ctx.fillText(sDK, sx, py + 128);
    ctx.fillStyle = C.dim; ctx.fillText(' : ', sx + wDK, py + 128);
    ctx.fillStyle = dkWon === true ? C.dim : C.ink;
    ctx.fillText(sOP, sx + wDK + wColon, py + 128);

    /* 승리 팀 · DK WIN/LOSE 알약 */
    ctx.textAlign = 'center';
    var winCode = dkWon ? dkCode : oppCode;
    var winTxt = winCode + ' ' + T('sc.win');
    var pillTxt = dkWon ? T('sc.dkWon') : T('sc.dkLost');
    ctx.font = scFont(16, 900);
    var wWin = ctx.measureText(winTxt).width;
    ctx.font = scFont(13, 900);
    var wPill = ctx.measureText(pillTxt).width + 26;
    var lineX = cx - (wWin + 10 + wPill) / 2;
    ctx.textAlign = 'left';
    ctx.font = scFont(16, 900);
    ctx.fillStyle = dkWon ? C.mint : C.red;
    ctx.fillText(winTxt, lineX, py + 158);
    ctx.font = scFont(13, 900);
    ctx.fillStyle = dkWon ? 'rgba(' + C.mintRGB + ',.16)' : 'rgba(' + C.redRGB + ',.14)';
    roundRect(ctx, lineX + wWin + 10, py + 143, wPill, 22, 11); ctx.fill();
    ctx.strokeStyle = dkWon ? 'rgba(' + C.mintRGB + ',.55)' : 'rgba(' + C.redRGB + ',.55)'; ctx.lineWidth = 1.3;
    roundRect(ctx, lineX + wWin + 10, py + 143, wPill, 22, 11); ctx.stroke();
    ctx.fillStyle = dkWon ? C.mint : C.red;
    ctx.fillText(pillTxt, lineX + wWin + 10 + 13, py + 158);

    /* 메타 줄: 리그 · 단계 · BO · 세트 시간 */
    var meta = [leagueName(m.league), blockText(m.block), m.bo ? T('mt.bo', { n: m.bo }) : '',
      T('mt.setN', { n: set ? set.number : 1 }) + (set && set.duration ? ' ' + mixDur(set.duration) : '')].filter(Boolean).join(' · ');
    ctx.textAlign = 'center';
    ctx.fillStyle = C.muted; ctx.font = scFont(14, 700);
    ctx.fillText(fitText(ctx, meta, pw - 120, 14, 700), cx, py + 178);

    /* TEAM TOTAL 띠 */
    var bandY = py + ph - 40;
    ctx.strokeStyle = C.lineSoft; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(px + 22, bandY); ctx.lineTo(px + pw - 22, bandY); ctx.stroke();
    ctx.textAlign = 'left';
    var tx = px + 30, baseY = bandY + 27;
    ctx.fillStyle = C.mint; ctx.font = scFont(12, 900);
    ctx.fillText(T('sc.teamTotal'), tx, baseY);
    tx += ctx.measureText(T('sc.teamTotal')).width + 26;
    function bandStat(label, a, b, colored) {
      ctx.fillStyle = C.dim; ctx.font = scFont(11, 900);
      ctx.fillText(label, tx, baseY);
      tx += ctx.measureText(label).width + 9;
      ctx.fillStyle = colored ? C.ink : C.ink2; ctx.font = scFont(15, 900);
      ctx.fillText(String(a), tx, baseY);
      tx += ctx.measureText(String(a)).width + 4;
      ctx.fillStyle = C.dim; ctx.font = scFont(13, 900);
      ctx.fillText(':', tx, baseY);
      tx += ctx.measureText(':').width + 4;
      ctx.fillStyle = colored ? C.ink : C.ink2; ctx.font = scFont(15, 900);
      ctx.fillText(String(b), tx, baseY);
      tx += ctx.measureText(String(b)).width + 22;
    }
    bandStat(T('sc.totalKill'), totDK.kills, totOP.kills, true);
    bandStat(T('sc.gold'), mixK(totDK.gold), mixK(totOP.gold), true);
    if (tx < px + pw - 240) bandStat(T('sc.dragon'), totDK.dragons, totOP.dragons, true);
    if (tx < px + pw - 150) bandStat(T('sc.baron'), totDK.barons, totOP.barons, true);

    /* ===== 2) 5:5 선수 비교 ===== */
    var colHeadY = py + ph + 30;
    var panelW = 466, gapP = 20;
    var leftX = px, rightX = px + panelW + gapP;
    var colX = [300, 372, 452];   /* KDA · CS · GOLD 의 오른쪽 끝(패널 기준) */
    function colHeads(x, code, name, isOppSide) {
      ctx.textAlign = 'left';
      ctx.fillStyle = isOppSide ? C.red : C.mint; ctx.font = scFont(17, 900);
      ctx.fillText(code, x + 4, colHeadY);
      var cw = ctx.measureText(code).width;
      ctx.fillStyle = C.muted; ctx.font = scFont(13, 800);
      ctx.fillText(fitText(ctx, name, panelW - cw - 90, 13, 800), x + 8 + cw, colHeadY);
      ctx.textAlign = 'right'; ctx.fillStyle = C.dim; ctx.font = scFont(10, 900);
      ctx.fillText(T('sc.kdaLabel'), x + colX[0], colHeadY);
      ctx.fillText(T('sc.cs'), x + colX[1], colHeadY);
      ctx.fillText(T('sc.gold'), x + colX[2], colHeadY);
      ctx.textAlign = 'left';
    }
    colHeads(leftX, dkCode, String((m.dk && m.dk.name) || '').toUpperCase(), false);
    colHeads(rightX, oppCode, String(opp.name || '').toUpperCase(), true);

    var py0 = colHeadY + 12, rh = 100, rowsH = rh * 5 + 10;
    var grad = ctx.createLinearGradient(leftX, py0, rightX + panelW, py0 + rowsH);
    grad.addColorStop(0, C.statsA); grad.addColorStop(1, C.statsB);
    ctx.fillStyle = grad;
    roundRect(ctx, leftX, py0, panelW, rowsH, 26); ctx.fill();
    roundRect(ctx, rightX, py0, panelW, rowsH, 26); ctx.fill();
    ctx.strokeStyle = 'rgba(' + C.mintRGB + ',.18)'; ctx.lineWidth = 1.6;
    roundRect(ctx, leftX, py0, panelW, rowsH, 26); ctx.stroke();
    roundRect(ctx, rightX, py0, panelW, rowsH, 26); ctx.stroke();

    function playerRows(rows, x, isOppSide) {
      rows.slice(0, 5).forEach(function (p, i) {
        var y = py0 + 5 + i * rh;
        if (i) {
          ctx.strokeStyle = C.track; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(x + 14, y - 3); ctx.lineTo(x + panelW - 14, y - 3); ctx.stroke();
        }
        var isPom = pomRow && p === pomRow;
        if (isPom) {
          ctx.fillStyle = 'rgba(240,198,116,.08)';
          roundRect(ctx, x + 7, y + 2, panelW - 14, rh - 7, 16); ctx.fill();
          ctx.strokeStyle = 'rgba(240,198,116,.62)'; ctx.lineWidth = 1.8;
          roundRect(ctx, x + 7, y + 2, panelW - 14, rh - 7, 16); ctx.stroke();
        }
        /* 챔피언 초상화 74px */
        var ix = x + 14, iy = y + 14, isz = 74;
        var icon = icons && p.champion ? icons[p.champion] : null;
        if (icon) {
          ctx.save();
          roundRect(ctx, ix, iy, isz, isz, 15); ctx.clip();
          ctx.drawImage(icon, ix, iy, isz, isz);
          ctx.restore();
          ctx.strokeStyle = isOppSide ? 'rgba(' + C.redRGB + ',.34)' : 'rgba(' + C.mintRGB + ',.36)';
          ctx.lineWidth = 1.6;
          roundRect(ctx, ix, iy, isz, isz, 15); ctx.stroke();
        } else {
          ctx.fillStyle = C.track;
          roundRect(ctx, ix, iy, isz, isz, 15); ctx.fill();
        }
        /* 이름 · 챔피언/포지션 · 딜 비중 바 */
        var app = p.key ? calPlayer(p.key) : null;
        var nm = app ? pName(app) : String(p.player || '');
        ctx.textAlign = 'left';
        ctx.fillStyle = C.ink; ctx.font = scFont(27, 900);
        ctx.fillText(fitText(ctx, nm, 150, 27, 900), ix + isz + 12, y + 44);
        ctx.fillStyle = C.muted; ctx.font = scFont(13, 700);
        ctx.fillText(fitText(ctx, [champText(p.champion), roleText(p.role)].filter(Boolean).join(' · '), 168, 13, 700), ix + isz + 12, y + 66);
        var barX = ix + isz + 12, barY = y + 78, barW = 108;
        ctx.fillStyle = C.line2;
        roundRect(ctx, barX, barY, barW, 5, 3); ctx.fill();
        if (p.damageShare != null) {
          var bw = Math.max(3, Math.min(barW, barW * (Number(p.damageShare) / 34)));
          var bg2 = ctx.createLinearGradient(barX, 0, barX + bw, 0);
          if (isOppSide) { bg2.addColorStop(0, '#C99B4E'); bg2.addColorStop(1, '#F0C674'); }
          else { bg2.addColorStop(0, scMint2()); bg2.addColorStop(1, scMint()); }
          ctx.fillStyle = bg2;
          roundRect(ctx, barX, barY, bw, 5, 3); ctx.fill();
        }
        ctx.fillStyle = isOppSide ? '#F0C674' : C.mint; ctx.font = scFont(11, 900);
        ctx.fillText(T('sc.dmg') + ' ' + (p.damageShare == null ? '–' : Number(p.damageShare).toFixed(1) + '%'), barX + barW + 8, barY + 5);

        /* KDA · CS · GOLD */
        ctx.textAlign = 'right';
        ctx.font = scFont(21, 900);
        var kstr = String(p.k) + ' / ' + String(p.d) + ' / ' + String(p.a);
        var parts = [[String(p.k), C.ink], [' / ', C.dim], [String(p.d), C.red], [' / ', C.dim], [String(p.a), C.ink]];
        var totalW = 0;
        parts.forEach(function (pp) { totalW += ctx.measureText(pp[0]).width; });
        var kx = x + colX[0] - totalW;
        ctx.textAlign = 'left';
        parts.forEach(function (pp) { ctx.fillStyle = pp[1]; ctx.fillText(pp[0], kx, y + 52); kx += ctx.measureText(pp[0]).width; });
        ctx.textAlign = 'right';
        ctx.fillStyle = C.ink2; ctx.font = scFont(21, 800);
        ctx.fillText(String(p.cs == null ? '-' : p.cs), x + colX[1], y + 52);
        ctx.font = scFont(20, 800);
        ctx.fillText(p.gold ? mixK(p.gold) : '-', x + colX[2], y + 52);
        ctx.textAlign = 'left';
      });
    }
    playerRows(dkRows, leftX, false);
    playerRows(opRows, rightX, true);

    /* ===== 3) 독립 POM 하이라이트 박스 ===== */
    var pomY = py0 + rowsH + 14, pomH = 100;
    if (pom) {
      var pg = ctx.createLinearGradient(px, pomY, px + pw, pomY + pomH);
      pg.addColorStop(0, 'rgba(' + C.mintRGB + ',.20)');
      pg.addColorStop(.62, 'rgba(' + C.mintRGB + ',.05)');
      pg.addColorStop(1, 'rgba(240,198,116,.10)');
      ctx.fillStyle = pg;
      roundRect(ctx, px, pomY, pw, pomH, 22); ctx.fill();
      ctx.strokeStyle = 'rgba(' + C.mintRGB + ',.46)'; ctx.lineWidth = 1.7;
      roundRect(ctx, px, pomY, pw, pomH, 22); ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#F0C674'; ctx.font = scFont(13, 900);
      ctx.fillText('🏆 ' + T('summary.pom'), px + 26, pomY + 34);
      ctx.fillStyle = C.muted; ctx.font = scFont(11, 800);
      ctx.fillText(pomFallback ? T('sc.setMvp') : T('summary.pomSub'), px + 26, pomY + 56);

      var pomIcon = icons && pom.champion ? icons[pom.champion] : null;
      var pix = px + 190, piy = pomY + 14, pisz = 72;
      if (pomIcon) {
        ctx.save();
        roundRect(ctx, pix, piy, pisz, pisz, 16); ctx.clip();
        ctx.drawImage(pomIcon, pix, piy, pisz, pisz);
        ctx.restore();
      } else {
        ctx.fillStyle = C.track;
        roundRect(ctx, pix, piy, pisz, pisz, 16); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(240,198,116,.7)'; ctx.lineWidth = 2;
      roundRect(ctx, pix, piy, pisz, pisz, 16); ctx.stroke();

      ctx.fillStyle = C.ink; ctx.font = scFont(34, 900);
      ctx.fillText(fitText(ctx, pom.name, 330, 34, 900), pix + pisz + 20, pomY + 52);
      ctx.fillStyle = C.muted; ctx.font = scFont(15, 700);
      var pomSub = [pom.champion ? champText(pom.champion) : '', roleText(pom.role), pom.team].filter(Boolean).join(' · ');
      ctx.fillText(fitText(ctx, pomSub || T('summary.pomSub'), 400, 15, 700), pix + pisz + 20, pomY + 76);

      /* 오른쪽: KDA + 팀 배지 + OFFICIAL POM */
      ctx.textAlign = 'right';
      ctx.font = scFont(30, 900);
      ctx.fillStyle = C.ink; ctx.fillText(pom.kda || '', px + pw - 190, pomY + 54);
      ctx.textAlign = 'left';
      scTeamBadge(ctx, C, pom.team, px + pw - 168, pomY + 16, 74, 34, pom.isOpp);
      ctx.textAlign = 'right';
      ctx.fillStyle = C.dim; ctx.font = scFont(9, 900);
      ctx.fillText(pomFallback ? T('sc.setMvp') : T('sc.officialPom'), px + pw - 26, pomY + 76);
      ctx.textAlign = 'left';
    }

    /* ===== 4) BAN / PICK (5:5 한 줄) ===== */
    var by = pom ? pomY + pomH + 18 : py0 + rowsH + 22;
    var hasBans = !!(set && set.bans && ((set.bans.dk && set.bans.dk.length) || (set.bans.opp && set.bans.opp.length)));
    ctx.textAlign = 'left';
    ctx.fillStyle = C.mint; ctx.font = scFont(14, 900);
    ctx.fillText(T('sc.banPick'), px, by + 16);
    var bpW = ctx.measureText(T('sc.banPick')).width;
    ctx.fillStyle = C.ink; ctx.font = scFont(20, 900);
    ctx.fillText(T('mt.banTitle', { n: set ? set.number : 1 }), px + bpW + 12, by + 17);
    var btW = ctx.measureText(T('mt.banTitle', { n: set ? set.number : 1 })).width;
    ctx.fillStyle = C.dim; ctx.font = scFont(12, 700);
    ctx.fillText(T('mt.banSub') + (set && set.dkSide ? ' · ' + (set.dkSide === 'blue' ? '🔵 ' + T('mt.blue') : '🔴 ' + T('mt.red')) : ''), px + bpW + 22 + btW, by + 17);

    /* 세트 탭 (오른쪽) */
    var tabs = (d && d.sets) || [];
    var tabW = 70, tabH = 26, gapT = 5;
    var tx0 = px + pw - (tabs.length * (tabW + gapT) - gapT);
    tabs.forEach(function (s, i) {
      var on = set && Number(s.number) === Number(set.number);
      var x = tx0 + i * (tabW + gapT);
      ctx.fillStyle = on ? 'rgba(' + C.mintRGB + ',.22)' : C.panel;
      roundRect(ctx, x, by, tabW, tabH, 8); ctx.fill();
      ctx.strokeStyle = on ? 'rgba(' + C.mintRGB + ',.5)' : C.lineSoft; ctx.lineWidth = 1.2;
      roundRect(ctx, x, by, tabW, tabH, 8); ctx.stroke();
      ctx.fillStyle = on ? C.ink : C.muted; ctx.font = scFont(11, 800); ctx.textAlign = 'center';
      ctx.fillText(T('mt.setN', { n: s.number }), x + tabW / 2, by + 17);
      ctx.textAlign = 'left';
    });

    var banY = by + 44, banSize = 50, banGap = 11, nameY = banY + banSize + 16;
    ctx.fillStyle = C.mint; ctx.font = scFont(11, 900);
    ctx.fillText(T('sc.banTag', { team: dkCode.toUpperCase() }), px, banY - 8);
    ctx.textAlign = 'right'; ctx.fillStyle = C.red;
    ctx.fillText(T('sc.banTag', { team: oppCode.toUpperCase() }), px + pw, banY - 8);
    ctx.textAlign = 'left';
    if (hasBans) {
      scBanLine(ctx, C, (set.bans && set.bans.dk) || [], px, banY, banSize, banGap, icons, false);
      scBanLine(ctx, C, (set.bans && set.bans.opp) || [], px + pw - (5 * (banSize + banGap) - banGap), banY, banSize, banGap, icons, true);
    } else {
      ctx.fillStyle = C.dim; ctx.font = scFont(14, 600);
      ctx.fillText(T('mt.banNone'), px, banY + 26);
    }

    /* ===== 5) 꼬리: 내 한 줄 코멘트 + 주소 ===== */
    var fy = Math.min(1244, nameY + 16);
    ctx.fillStyle = C.panel;
    roundRect(ctx, px, fy, 730, 74, 18); ctx.fill();
    ctx.strokeStyle = 'rgba(' + C.mintRGB + ',.22)'; ctx.lineWidth = 1.4;
    roundRect(ctx, px, fy, 730, 74, 18); ctx.stroke();
    var cmt = scComment();
    ctx.fillStyle = C.mint; ctx.font = scFont(12, 900);
    ctx.fillText('✍️ ' + T('summary.myComment'), px + 24, fy + 28);
    ctx.fillStyle = cmt ? C.ink2 : C.dim; ctx.font = scFont(cmt ? 18 : 15, cmt ? 700 : 600);
    ctx.fillText(fitText(ctx, cmt || T('sc.commentHint'), 660, cmt ? 18 : 15, cmt ? 700 : 600), px + 24, fy + 56);

    ctx.textAlign = 'right';
    ctx.fillStyle = C.mint; ctx.font = scFont(17, 800);
    ctx.fillText('dk-signal.vercel.app', px + pw, fy + 30);
    ctx.fillStyle = C.dim; ctx.font = scFont(12, 600);
    ctx.fillText(T('summary.basis', { time: pad(now.getHours()) + ':' + pad(now.getMinutes()) }), px + pw, fy + 54);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.font = scFont(11, 600);
    ctx.fillText('DK SIGNAL · ' + scMatchDate(m) + ' · ' + T('mt.setN', { n: set ? set.number : 1 }), px, fy + 96);
    return canvas;
  }

  /* 밴 5개를 한 줄로 — 흑백 + 붉은 사선 (C안 하단) */
  function scBanLine(ctx, C, bans, x, y, size, gap, icons, isOpp) {
    (bans || []).slice(0, 5).forEach(function (b, i) {
      var ix = x + i * (size + gap);
      var icon = icons && b ? icons[b] : null;
      if (icon) {
        ctx.save();
        roundRect(ctx, ix, y, size, size, 11); ctx.clip();
        try { ctx.filter = 'grayscale(.85) brightness(.9)'; } catch (e) {}
        ctx.drawImage(icon, ix, y, size, size);
        ctx.restore();
      } else {
        ctx.fillStyle = C.track;
        roundRect(ctx, ix, y, size, size, 11); ctx.fill();
      }
      ctx.strokeStyle = isOpp ? 'rgba(' + C.redRGB + ',.32)' : 'rgba(' + C.mintRGB + ',.28)'; ctx.lineWidth = 1.2;
      roundRect(ctx, ix, y, size, size, 11); ctx.stroke();
      ctx.strokeStyle = 'rgba(' + C.redRGB + ',.85)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ix + 8, y + size - 8);
      ctx.lineTo(ix + size - 8, y + 8);
      ctx.stroke();
      ctx.fillStyle = C.muted; ctx.font = scFont(10, 700); ctx.textAlign = 'center';
      ctx.fillText(fitText(ctx, champText(b), size + 6, 10, 700), ix + size / 2, y + size + 14);
      ctx.textAlign = 'left';
    });
  }

  function renderSummaryPreview() {
    var stage = $('#scStage'), img = $('#scImg'), loading = $('#scLoading');
    if (!stage) return;
    renderScDates();
    renderScTools();
    if (loading) loading.hidden = false;
    if (img) img.hidden = true;

    var m = summaryMatch();
    scState.failed = '';
    if (!m) {
      scState.mode = 'solo';
      scState.sets = [];
      drawSoloPreview();
      return;
    }
    if (m.state !== 'completed') {
      scState.mode = 'matchday';
      scState.sets = [];
      drawMatchDayPreview(m);
      return;
    }
    scState.mode = 'result';
    var hit = mtCache[m.id];
    if (hit) {
      scState.sets = (hit.sets || []).filter(function (s) { return s.state === 'completed'; });
      scState.idx = Math.min(scState.idx, Math.max(0, scState.sets.length - 1));
      drawResultPreview(m, hit);
      return;
    }
    if (scState.loading) return;
    scState.loading = true;
    apiGet('./api/match?id=' + encodeURIComponent(m.id) + '&lang=' + lang()).then(function (d) {
      scState.loading = false;
      if (d && d.ok) {
        mtCache[m.id] = d;
        scState.sets = (d.sets || []).filter(function (s) { return s.state === 'completed'; });
        scState.idx = 0;
        renderSummaryPreview();
      } else {
        scState.failed = T('mt.loadFail');
        drawMatchDayPreview(m);
      }
    }).catch(function () {
      scState.loading = false;
      scState.failed = T('mt.loadFail');
      drawMatchDayPreview(m);
    });
  }

  /* 시트 안: 공식 POM 표시 · 내 한 줄 코멘트 · 카드 테마 */
  function renderScTools() {
    var pomHost = $('#scPom');
    if (pomHost) {
      var m = summaryMatch();
      var d = scState.mode === 'result' ? mtCache[m && m.id] : null;
      var pom = d ? scPomOf(d, summarySet()) : null;
      pomHost.hidden = !pom;
      if (pom) {
        pomHost.innerHTML = '<span class="sc-pom-k">🏆 ' + esc(T('summary.pom')) + '</span>' +
          '<b class="sc-pom-n">' + esc(pom.name) + '</b>' +
          '<span class="sc-pom-s">' + esc([pom.champion ? champText(pom.champion) : '', pom.kda].filter(Boolean).join(' · ') || T('summary.pomSub')) + '</span>' +
          '<span class="sc-pom-t' + (pom.isOpp ? ' is-opp' : '') + '">' + esc(pom.team) + '</span>' +
          '<span class="sc-pom-h">' + esc(T('summary.pomFrom')) + '</span>';
      }
    }
    var input = $('#scComment');
    if (input && document.activeElement !== input) input.value = scComment();
    var cnt = $('#scCommentCount');
    if (cnt) cnt.textContent = String(Array.from(scComment()).length) + ' / 60';
    var host = $('#scTheme');
    if (host) {
      $$('#scTheme [data-sc-theme]').forEach(function (b) {
        var on = b.getAttribute('data-sc-theme') === scTheme;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', String(on));
      });
    }
  }

  function finishPreview(canvas) {
    var img = $('#scImg'), loading = $('#scLoading');
    var url = canvas.toDataURL('image/png');
    scImage = { canvas: canvas, url: url };
    if (loading) loading.hidden = true;
    if (img) { img.src = url; img.hidden = false; }
    var save = $('#scSave');
    if (save) save.disabled = false;
    renderScSets();
    renderScTools();
  }

  function drawSoloPreview() {
    Promise.all([ensureFont(), loadImage('./logo/dpluskia.svg')]).then(function (res) {
      var canvas;
      try {
        canvas = drawSummaryCard(res[1]);
      } catch (e) {
        var loading = $('#scLoading');
        if (loading) { loading.textContent = T('summary.saveFail'); loading.hidden = false; }
        return;
      }
      finishPreview(canvas);
    });
  }

  function drawMatchDayPreview(m) {
    Promise.all([ensureFont(), loadImage('./logo/dpluskia.svg')]).then(function (res) {
      var canvas;
      try {
        canvas = drawMatchDayCard(res[1], m, summaryData());
      } catch (e) {
        var loading = $('#scLoading');
        if (loading) { loading.textContent = T('summary.saveFail'); loading.hidden = false; }
        return;
      }
      finishPreview(canvas);
    });
  }

  function drawResultPreview(m, d) {
    var set = summarySet();
    if (!set) { drawMatchDayPreview(m); return; }
    var names = [];
    (d.sets || []).forEach(function (s) {
      (s.players || []).forEach(function (p) { if (p.champion) names.push(p.champion); });
      /* v3.24.0 C안: 상대 5인 초상화와 POM 초상화도 그려야 합니다. */
      (s.oppPlayers || []).forEach(function (p) { if (p.champion) names.push(p.champion); });
      if (s.bans) { s.bans.dk.forEach(function (b) { names.push(b); }); s.bans.opp.forEach(function (b) { names.push(b); }); }
    });
    Promise.all([ensureFont(), loadImage('./logo/dpluskia.svg'), loadChampIcons(names)]).then(function (res) {
      var canvas;
      try {
        /* v3.24.0: 경기 결과 카드는 「혼합안(C안)」 으로 그립니다. */
        canvas = drawMatchMixCard(res[1], m, d, set, res[2]);
      } catch (e) {
        var loading = $('#scLoading');
        if (loading) { loading.textContent = T('summary.saveFail'); loading.hidden = false; }
        return;
      }
      finishPreview(canvas);
    });
  }

  function renderScSets() {
    var host = $('#scSets');
    var note = $('#scNote');
    if (!host) return;
    var show = scState.mode === 'result' && scState.sets.length > 0;
    host.hidden = !show;
    if (note) {
      note.textContent = scState.failed || (show ? T('summary.cardHint') : T('summary.note'));
    }
    if (!show) { host.innerHTML = ''; return; }
    host.innerHTML = scState.sets.map(function (s, i) {
      var on = i === scState.idx;
      return '<button class="sc-set' + (on ? ' is-on' : '') + '" type="button" role="tab" aria-selected="' + on + '" data-sc-set="' + i + '">' +
        T('summary.setCard', { n: s.number }) +
        (s.win == null ? '' : '<em class="' + (s.win ? 'is-w' : 'is-l') + '">' + esc(T(s.win ? 'mt.win' : 'mt.lose')) + '</em>') +
      '</button>';
    }).join('');
  }

  function openSummary() {
    var modal = $('#summaryModal');
    if (!modal) return;
    modal.hidden = false;
    document.body.classList.add('is-sheet');
    renderSummaryPreview();
    var sheet = modal.querySelector('.lg-sheet');
    if (sheet) { try { sheet.focus({ preventScroll: true }); } catch (e) {} }
  }
  function closeSummary() {
    closeScPick();
    var modal = $('#summaryModal');
    if (modal) modal.hidden = true;
    document.body.classList.remove('is-sheet');
  }

  function summaryFileName() {
    var d = new Date();
    var base = 'dk-signal-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
    /* v3.25.0: 지난 경기를 골라 카드를 만든 경우 파일명도 그 경기 날짜로 — 같은 날 여러 경기 카드가 겹치지 않게 */
    var m = summaryMatch();
    var mm = /^(\d{4})-(\d{2})-(\d{2})/.exec(String((m && m.startIso) || ''));
    if (mm && scState.mode !== 'solo') base = 'dk-signal-' + mm[1] + mm[2] + mm[3];
    if (scState.mode === 'result') {
      var s = summarySet();
      if (s) base += '-s' + s.number;
    } else if (scState.mode === 'matchday') {
      base += '-matchday';
    }
    return base + '.png';
  }

  function saveSummary(silent) {
    if (!scImage) return;
    var canvas = scImage.canvas;
    try {
      if (canvas.toBlob) {
        canvas.toBlob(function (blob) {
          if (!blob) { if (!silent) toast(T('summary.saveFail')); return; }
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url; a.download = summaryFileName();
          document.body.appendChild(a);
          a.click();
          setTimeout(function () { a.remove(); URL.revokeObjectURL(url); }, 4000);
          if (!silent) toast(T('summary.saved'));
        }, 'image/png');
        return;
      }
      var a2 = document.createElement('a');
      a2.href = scImage.url; a2.download = summaryFileName();
      document.body.appendChild(a2); a2.click(); a2.remove();
      if (!silent) toast(T('summary.saved'));
    } catch (e) { if (!silent) toast(T('summary.saveFail')); }
  }

  /* =========================================================================
     v3.22.2 — 요약 카드 𝕏 바로 올리기 (홈 인게임 카드 v3.22.0 과 같은 동작)
     - 모바일: navigator.share(이미지 + 글)로 공유 시트에 한 번에 넘깁니다.
     - PC·공유 미지원: PNG 를 저장하고 X 글쓰기 창(x.com/intent/post)을 엽니다.
     ========================================================================= */
  function summaryShareHead() {
    var m = summaryMatch();
    var opp = (m && m.opponent && (m.opponent.code || m.opponent.name)) || 'TBD';
    if (scState.mode === 'result' && m) {
      var d = mtCache[m.id] || {};
      var a = d.dk && d.dk.wins != null ? d.dk.wins : (m.dk && m.dk.gameWins);
      var b = d.opponent && d.opponent.wins != null ? d.opponent.wins : (m.opponent && m.opponent.gameWins);
      var set = summarySet();
      return 'DK vs ' + opp + ' ' + (a == null ? '-' : a) + ':' + (b == null ? '-' : b) +
        (set ? ' · ' + T('mt.setN', { n: set.number }) : '');
    }
    if (scState.mode === 'matchday' && m) {
      return ['DK vs ' + opp, eventDate(m), m.time].filter(Boolean).join(' · ');
    }
    var rows = summaryData();
    return T('summary.shareSolo', { w: rows.w, l: rows.l });
  }

  function summaryShareText() {
    return T('summary.shareText', {
      head: summaryShareHead(),
      url: 'https://dk-signal.vercel.app'
    }).replace(/\s+$/, '');
  }

  function postSummaryX() {
    if (!scImage) return;
    var text = summaryShareText();
    var canvas = scImage.canvas;
    function fallback() {
      saveSummary(true);
      try { window.open('https://x.com/intent/post?text=' + encodeURIComponent(text), '_blank', 'noopener'); } catch (e) {}
      toast(T('ig.shareSaved'));
    }
    if (!canvas || !canvas.toBlob || !navigator.canShare || !navigator.share) { fallback(); return; }
    try {
      canvas.toBlob(function (blob) {
        if (!blob) { fallback(); return; }
        try {
          var file = new File([blob], summaryFileName(), { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            navigator.share({ files: [file], text: text }).catch(function () {});
            return;
          }
        } catch (e) {}
        fallback();
      }, 'image/png');
    } catch (e) { fallback(); }
  }

  /* ---------- 진입 팝업 집계 (v3.27.0 · 언어별 v3.28.2) ----------
   * 서포트·투표 팝업의 노출·클릭·숨김을 서버에 한 줄로 알립니다(숫자만 · 개인정보 없음).
   * 화면 언어(10개국어)를 함께 보내 관리자 화면에서 언어별로 볼 수 있습니다.
   * sendBeacon 은 페이지를 떠나는 순간에도 전송되고 응답을 보지 않습니다.
   * 실패해도 화면 동작(팝업 열기·닫기)에는 영향이 없습니다. */
  function popPing(popId, event) {
    if (!popId) return;
    var code = '';
    try { code = String(lang() || ''); } catch (e) {}
    if (!code) { try { code = String(localStorage.getItem('dk.signal.lang') || ''); } catch (e) {} }
    try {
      var body = JSON.stringify({ popId: popId, event: event, lang: code || 'unknown' });
      if (navigator.sendBeacon) {
        var blob = new Blob([body], { type: 'text/plain;charset=UTF-8' });
        if (navigator.sendBeacon('./api/pop', blob)) return;
      }
      if (window.fetch) {
        fetch('./api/pop', {
          method: 'POST', body: body, keepalive: true,
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' }
        }).catch(function () {});
      }
    } catch (e) { /* 집계 실패는 조용히 넘어갑니다 */ }
  }


  /* =========================================================================
     v3.38.0 · 30초 팬 설문 — 홈 상단 배너 1곳 + 바텀시트 4문항
     · 기간 2026-12-06 00:00 ~ 2026-12-20 23:59:59 KST (최종 판정은 서버)
     · 배너: 날짜 줄 아래 · MY PICK 위. 참여 완료 → 이 기기에서 영구 소멸,
             '오늘 그만 보기' → 그날만 숨김(날짜가 바뀌면 다시 보임)
     · 익명: 이 브라우저가 만든 무작위 토큰만 보내고 서버는 SHA-256 해시로만 저장합니다.
     ========================================================================= */
  var SV_KEY_DONE = 'dk.signal.survey.done';
  var SV_KEY_HIDE = 'dk.signal.survey.hide';
  var SV_KEY_ID = 'dk.signal.survey.id';
  var SV_START = Date.parse('2026-12-06T00:00:00+09:00');
  var SV_END = Date.parse('2026-12-21T00:00:00+09:00');   /* 12-20 23:59:59 KST 까지 */
  var SV_Q1 = ['notif', 'cal', 'qcheer', 'vote', 'records', 'video', 'theme'];
  var SV_Q2 = ['report', 'card', 'notifdetail'];
  var SV_Q3 = ['good', 'toomany', 'more', 'onlysome', 'off'];
  var SV_TR = ['ok', 'awkward', 'na'];
  var SV_EM = {
    notif: '🔔', cal: '🗓️', qcheer: '💌', vote: '🗳️', records: '🏆', video: '▶️', theme: '🎨',
    report: '📊', card: '🃏', notifdetail: '⚙️', other: '✏️'
  };
  var SV_KEY_ICON = '<svg viewBox="0 0 24 24" fill="none"><rect x="4.9" y="4.3" width="14.2" height="16" rx="3.3" stroke="currentColor" stroke-width="1.85"/><path d="M9.1 4.3v-.7A1.3 1.3 0 0 1 10.4 2.3h3.2a1.3 1.3 0 0 1 1.3 1.3v.7" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/><path d="M9 10.5h6M9 13.9h6M9 17.3h3.7" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/></svg>';

  var sv = {
    q1: [], q2: '', q2text: '', q3: '', tr: '', text: '',
    order: [], sending: false, opened: false, noteSent: false
  };

  /* KST 오늘 날짜 문자열 */
  function svToday() {
    var d = new Date(Date.now() + 9 * 3600 * 1000);
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
  function svPhase() {
    var t = Date.now();
    if (t < SV_START) return 'upcoming';
    if (t >= SV_END) return 'closed';
    return 'open';
  }
  function svDone() { return store.get(SV_KEY_DONE, '') === '1'; }
  function svHiddenToday() { return store.get(SV_KEY_HIDE, '') === svToday(); }
  function svAllowed() { return svPhase() === 'open' && !svDone() && !svHiddenToday(); }

  /* 이 브라우저의 익명 토큰 — 다른 기기와 겹치지 않을 만큼만 무작위(개인정보 아님) */
  function svToken() {
    var t = store.get(SV_KEY_ID, '');
    if (/^[A-Za-z0-9_-]{16,64}$/.test(t)) return t;
    var buf = '';
    try {
      if (window.crypto && window.crypto.getRandomValues) {
        var arr = new Uint8Array(16);
        window.crypto.getRandomValues(arr);
        for (var i = 0; i < arr.length; i++) buf += ('0' + arr[i].toString(16)).slice(-2);
      }
    } catch (e) {}
    if (!buf) buf = (Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).slice(0, 32);
    store.set(SV_KEY_ID, buf);
    return buf;
  }

  /* ---------- ① 배너 ---------- */
  function renderSurveyBanner() {
    var host = $('#surveyBn');
    if (!host) return;
    if (!HOME_LEGACY_BANNERS) { host.hidden = true; host.innerHTML = ''; return; }
    if (!svAllowed() || !homeOn('survey')) { host.hidden = true; host.innerHTML = ''; return; }
    /* v3.57.0 — 2단 카드에서 '티켓팅 연습' 배너 같은 슬림 1줄로 (2026-12-08 수아 님) */
    host.innerHTML =
      '<button class="sv-bn-in" id="svBnGo" type="button">' +
        '<span class="sv-bn-ic" aria-hidden="true">' + SV_KEY_ICON + '</span>' +
        '<span class="sv-bn-t">' +
          '<b>' + esc(T('sv.bnTitle')) + '</b>' +
          '<span class="sv-bn-sub">' + esc(T('sv.bnSub')) + '</span>' +
        '</span>' +
        '<span class="sv-bn-go">' + esc(T('sv.bnGo')) + ' <span class="ar" aria-hidden="true">›</span></span>' +
      '</button>' +
      '<button class="sv-bn-hide" id="svBnHide" type="button" aria-label="' + esc(T('sv.bnHide')) + '">' +
        '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>' +
      '</button>';
    host.hidden = false;
  }
  function dismissSurveyToday() {
    store.set(SV_KEY_HIDE, svToday());
    renderSurveyBanner();
    renderGuideBanner();
  }

  /* 2번 문항 1~3 은 열 때마다 순서가 달라지고, '기타'는 언제나 맨 끝 */
  function svShuffleQ2() {
    var list = SV_Q2.slice();
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = list[i]; list[i] = list[j]; list[j] = t;
    }
    return list.concat(['other']);
  }

  function svQ1HTML() {
    return SV_Q1.map(function (id) {
      return '<button class="sv-opt' + (id === 'theme' ? ' wide' : '') + '" type="button" data-sv-q1="' + id + '" aria-pressed="false">' +
        '<span aria-hidden="true">' + SV_EM[id] + '</span><span class="sv-t">' + esc(T('sv.o1.' + id)) + '</span>' +
        '<i class="sv-ck" aria-hidden="true">✓</i></button>';
    }).join('');
  }
  function svQ2HTML() {
    return sv.order.map(function (id) {
      if (id === 'other') {
        return '<button class="sv-row is-dash" type="button" data-sv-q2="other" aria-pressed="false">' +
          '<span class="sv-ric" aria-hidden="true">' + SV_EM.other + '</span>' +
          '<span class="sv-row-t">' + esc(T('sv.o2.other')) + '</span><span class="sv-rad" aria-hidden="true"></span></button>';
      }
      return '<button class="sv-row" type="button" data-sv-q2="' + id + '" aria-pressed="false">' +
        '<span class="sv-ric" aria-hidden="true">' + SV_EM[id] + '</span>' +
        '<span class="sv-row-t">' + esc(T('sv.o2.' + id)) +
          (id === 'notifdetail' ? ' <s>' + esc(T('sv.o2.notifdetailHint')) + '</s>' : '') +
        '</span><span class="sv-rad" aria-hidden="true"></span></button>';
    }).join('');
  }
  function svQ3HTML() {
    return SV_Q3.map(function (id) {
      return '<button class="sv-row" type="button" data-sv-q3="' + id + '" aria-pressed="false">' +
        '<span class="sv-row-t">' + esc(T('sv.o3.' + id)) + '</span><span class="sv-rad" aria-hidden="true"></span></button>';
    }).join('');
  }
  function svTrHTML() {
    return SV_TR.map(function (id) {
      var key = id === 'ok' ? 'sv.trOk' : id === 'awkward' ? 'sv.trAwk' : 'sv.trNa';
      return '<button class="sv-pill" type="button" data-sv-tr="' + id + '" aria-pressed="false">' +
        '<i class="sv-pdot" aria-hidden="true"></i>' + esc(T(key)) + '</button>';
    }).join('');
  }

  function svSheetHTML() {
    return '<div class="lg-veil" id="svVeil"></div>' +
      '<div class="lg-sheet sv-sheet" role="dialog" aria-modal="true" aria-labelledby="svTitle" tabindex="-1">' +
        '<div class="sv-handle" aria-hidden="true"></div>' +
        '<div class="lg-head">' +
          '<div class="vp-head-txt">' +
            '<span class="vp-kicker"><span class="sv-em">📋</span> ' + esc(T('sv.kicker')) + '</span>' +
            '<b class="sv-title" id="svTitle">' + esc(T('sv.title')) + '</b>' +
          '</div>' +
          '<button class="lg-close" id="svClose" type="button" aria-label="' + esc(T('sv.close')) + '">✕</button>' +
        '</div>' +
        '<p class="sv-sub">' + esc(T('sv.sub')) + '</p>' +

        '<div class="sv-q">' +
          '<div class="sv-qh"><i>1</i><b>' + esc(T('sv.q1')) + '</b><em>' + esc(T('sv.q1tag')) + '</em></div>' +
          '<div class="sv-grid">' + svQ1HTML() + '</div>' +
        '</div>' +

        '<div class="sv-q">' +
          '<div class="sv-qh"><i>2</i><b>' + esc(T('sv.q2')) + '</b><em>' + esc(T('sv.q2tag')) + '</em></div>' +
          '<div class="sv-rows">' + svQ2HTML() + '</div>' +
          '<div class="sv-other" id="svOtherWrap" hidden>' +
            '<input id="svOther" type="text" maxlength="60" autocomplete="off" placeholder="' + esc(T('sv.otherPh')) + '">' +
          '</div>' +
          '<p class="sv-hint">' + esc(T('sv.q2hint')) + '</p>' +
        '</div>' +

        '<div class="sv-q">' +
          '<div class="sv-qh"><i>3</i><b>' + esc(T('sv.q3')) + '</b><em>' + esc(T('sv.q3tag')) + '</em></div>' +
          '<div class="sv-q3rows">' + svQ3HTML() + '</div>' +
        '</div>' +

        '<div class="sv-q">' +
          '<div class="sv-qh"><i>4</i><b>' + esc(T('sv.q4')) + '</b><em class="opt">' + esc(T('sv.q4tag')) + '</em></div>' +
          '<div class="sv-ta">' +
            '<textarea id="svText" maxlength="100" aria-label="' + esc(T('sv.q4')) + '" placeholder="' + esc(T('sv.ph')) + '"></textarea>' +
            '<span class="cnt" id="svCnt">0 / 100</span>' +
          '</div>' +
          '<div class="sv-tr">' +
            '<div class="sv-tr-h"><span aria-hidden="true">🌐</span><b>' + esc(T('sv.trTitle')) + '</b><em>' + esc(T('sv.trOpt')) + '</em></div>' +
            '<div class="sv-pills">' + svTrHTML() + '</div>' +
            '<p class="sv-trh">' + esc(T('sv.trHint')) + '</p>' +
          '</div>' +
          '<p class="sv-priv"><span aria-hidden="true">🔒</span><span><b>' + esc(T('sv.priv')) + '</b></span></p>' +
        '</div>' +

        '<div class="sv-foot">' +
          '<button class="sv-submit" id="svSubmit" type="button">' + esc(T('sv.submit')) + '</button>' +
          '<p class="sv-note">' + esc(T('sv.note')) + '</p>' +
        '</div>' +
      '</div>';
  }

  function openSurvey() {
    if (svPhase() !== 'open') { renderSurveyBanner(); return; }
    var modal = $('#svSheet');
    if (!modal) return;
    sv.q1 = []; sv.q2 = ''; sv.q2text = ''; sv.q3 = ''; sv.tr = ''; sv.text = '';
    sv.sending = false;
    sv.order = svShuffleQ2();
    modal.innerHTML = svSheetHTML();
    modal.hidden = false;
    sv.opened = true;
    document.body.classList.add('is-sheet');

    var ta = $('#svText');
    if (ta) {
      ta.addEventListener('input', function () {
        sv.text = String(ta.value || '').slice(0, 100);
        var cnt = $('#svCnt');
        if (cnt) cnt.textContent = sv.text.length + ' / 100';
      });
    }
    var oi = $('#svOther');
    if (oi) {
      oi.addEventListener('input', function () {
        sv.q2text = String(oi.value || '').slice(0, 60);
      });
    }
    var sheet = modal.querySelector('.lg-sheet');
    if (sheet) { try { sheet.focus({ preventScroll: true }); } catch (e) {} }

    /* '열림' 집계 — 한 번 연 뒤에는 같은 화면에서 다시 보내지 않습니다 */
    if (!sv.noteSent) { sv.noteSent = true; svNote('open'); }
  }

  function closeSurvey() {
    var modal = $('#svSheet');
    if (modal) { modal.hidden = true; modal.innerHTML = ''; }
    sv.opened = false;
    document.body.classList.remove('is-sheet');
  }

  function svMark(el, on) {
    if (!el) return;
    if (on) el.classList.add('is-on'); else el.classList.remove('is-on');
    el.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function svToggleQ1(id) {
    var i = sv.q1.indexOf(id);
    if (i > -1) sv.q1.splice(i, 1); else sv.q1.push(id);
    var btn = $('#svSheet [data-sv-q1="' + id + '"]');
    svMark(btn, sv.q1.indexOf(id) > -1);
  }
  function svSetQ2(id) {
    sv.q2 = id;
    $$('#svSheet [data-sv-q2]').forEach(function (b) {
      svMark(b, b.getAttribute('data-sv-q2') === id);
    });
    var wrap = $('#svOtherWrap');
    if (wrap) wrap.hidden = id !== 'other';
    if (id === 'other') { var oi = $('#svOther'); if (oi) { try { oi.focus(); } catch (e) {} } }
  }
  function svSetQ3(id) {
    sv.q3 = id;
    $$('#svSheet [data-sv-q3]').forEach(function (b) {
      svMark(b, b.getAttribute('data-sv-q3') === id);
    });
  }
  function svSetTr(id) {
    sv.tr = (sv.tr === id) ? '' : id;   /* 한 번 더 누르면 해제 (선택 문항) */
    $$('#svSheet [data-sv-tr]').forEach(function (b) {
      svMark(b, b.getAttribute('data-sv-tr') === sv.tr);
    });
  }

  /* 열림/제출을 서버에 알립니다 — 열림은 응답을 기다리지 않고, 제출은 성공을 확인한 뒤에만 완료 처리 */
  function svNote(event) {
    var body = { kind: 'survey', event: event, token: svToken(), lang: lang() };
    if (event === 'done') {
      body.answers = { q1: sv.q1, q2: sv.q2, q2text: sv.q2text, q3: sv.q3, tr: sv.tr, text: sv.text };
    }
    return fetch('./api/pop', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: event === 'open'
    });
  }

  function svFinish(msgKey) {
    sv.sending = false;
    store.set(SV_KEY_DONE, '1');
    closeSurvey();
    renderSurveyBanner();
    /* v3.61.0 — 참여를 마치면 홈 한 줄 통합 안내의 📝 칩도 바로 사라집니다. */
    renderGuideBanner();
    toast(T(msgKey));
  }

  function svSubmit() {
    if (sv.sending) return;
    if (!sv.q2 || !sv.q3) { toast(T('sv.need')); return; }
    var btn = $('#svSubmit');
    sv.sending = true;
    if (btn) { btn.disabled = true; btn.textContent = T('sv.sending'); }
    svNote('done')
      .then(function (res) {
        return res.json().catch(function () { return null; }).then(function (json) { return { res: res, json: json }; });
      })
      .then(function (out) {
        var j = out.json;
        if (out.res.ok && j && j.ok) { svFinish(j.duplicate ? 'sv.already' : 'sv.done'); return; }
        if (out.res.status === 403 && j && j.error === 'closed') { svFinish('sv.closed'); return; }
        throw new Error((j && j.error) || ('http_' + out.res.status));
      })
      .catch(function () {
        sv.sending = false;
        var b = $('#svSubmit');
        if (b) { b.disabled = false; b.textContent = T('sv.submit'); }
        toast(T('sv.fail'));
      });
  }

  /* ---------- 진행 중인 투표 팝업 ---------- */
  var VOTE_POP_KEY = 'dk.signal.votePop.hide';
  /* v3.67.24 — 수아 님 지시(12-18): 진입 팝업은 '오늘 하루 보지 않기'로만 기억합니다.
   *  · 예전 v3.63.4 의 영구 차단(`dk.signal.votePop.seen` = 투표 id@마감일)은 없앴습니다.
   *    한 번 닫으면 사진·안내가 새로 붙은 투표도 영영 안 떠서(12-11~16 에 닫은 기기는
   *    도란 감사 인사 사진 팝업이 안 뜸) 이게 지금 팝업이 안 뜨던 원인이었습니다.
   *  · 이제 ✕·닫기·바깥을 눌러도 오늘 날짜만 저장되어, 같은 날 새로고침에는 안 뜨고
   *    다음 날 앱을 열면 다시 한 번 뜹니다(마감 전까지). */

  function votePopMd(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!m) return '';
    var l = lang();
    if (l === 'vi' || l === 'th' || l === 'id' || l === 'es' || l === 'pt') return m[3] + '/' + m[2];
    if (l === 'en') return m[2] + '/' + m[3];
    return m[2] + '.' + m[3];
  }

  function heartPopItemHTML(v) {
    var done = voteIsDone(v);
    var dd = voteDaysUntil(v.deadline);
    var markAria = T(done ? 'vote.markUndoAria' : 'vote.markDoneAria');
    var mark = '<button class="vp-ck' + (done ? ' is-on' : '') + '" type="button" role="checkbox"' +
      ' aria-checked="' + (done ? 'true' : 'false') + '" aria-label="' + esc(markAria) + '" title="' + esc(markAria) + '"' +
      ' data-vote-done="' + esc(v.id) + '">' +
      '<span class="vp-box" aria-hidden="true">' + DD_CHECK_SVG + '</span>' +
      '<span class="vp-cktxt" aria-hidden="true">' + esc(T(done ? 'vote.markUndo' : 'vote.markDone')) + '</span></button>';
    return '<li class="vp-item is-new is-heart' + (done ? ' is-done' : '') + '" data-vote-id="' + esc(v.id) + '">' +
      '<span class="vp-top"><span class="vp-event is-bstage">' + esc(L(v.event)) + '</span>' +
        (v.pinned ? '<span class="vp-new">' + esc(T('vote.new')) + '</span>' : '') +
        '<span class="vp-dday">' + esc(dd == null ? '' : ddayText(dd)) + '</span></span>' +
      '<span class="vp-name-row"><span class="vp-name">' + esc(L(v.popTitle || v.title)) + '</span>' + mark + '</span>' +
      '<span class="vp-cand">' + (v.dk ? '<em class="vote-dk">DK</em>' : '') + esc(L(v.candidate)) +
        (L(v.candidateNote) ? '<i>' + esc(L(v.candidateNote)) + '</i>' : '') + '</span>' +
      heartRowsHTML(v) +
      '<span class="vp-when is-heart">' +
        heartLeftHTML(v) + '<i> · </i>' + esc(heartPeriodText(v)) +
        '<i> · ' + esc(heartUpdatedText(v)) + '</i></span>' +
      heartMethodHTML(v) +
      '<a class="vp-go" href="' + esc(v.url) + '" target="_blank" rel="noopener">' + esc(T('vote.cta')) + '</a>' +
      '<span class="vp-dest">' + esc(L(v.dest) || '') + '</span>' +
    '</li>';
  }
  function votePopItemHTML(v) {
    if (v.heart) return heartPopItemHTML(v);
    var start = voteDateTime(v.start, v.timed) || votePopMd(v.deadline);
    var end = voteDateTime(v.deadline, v.timed) || votePopMd(v.deadline);
    /* b.stage 처럼 시각까지 표기하는 투표는 시작~마감을, 나머지는 마감 시각까지(23:59) 보여 줍니다. */
    /* v3.57.2 — 하루만 하는 투표(SLL 12/09)는 '12.09 ~ 12.09 23:59'처럼 같은 날짜가 두 번 나오지 않게
     *  마감 안내 한 줄('12.09 23:59 마감')로 적습니다. */
    var sameDayVote = String(v.start || '').slice(0, 10) === String(v.deadline || '').slice(0, 10);
    var period = sameDayVote ? voteDeadlineText(v)
      : (v.timed ? T('votePop.period', { start: start, end: end }) : votePeriodFullText(v));
    var isDd = voteIsDday(v);
    var done = isDd && voteIsDone(v);
    var dday = isDd && !done;
    /* v3.45.0 — 오늘 마감이면 'D-DAY' 대신 '오늘 마감 · 23:59 KST' 앰버 뱃지,
     *  참여 완료 뒤에는 '✓ 참여 완료' 민트 뱃지로 차분하게 (시안 컷2). */
    /* v3.67.33 — b.stage 대상 본선 마감 1시간 전(22:59~) · 30분 전(23:29~) 강조 배지 */
    var lastStage = voteLastStage(v);
    var dd = lastStage ? T(lastStage === 'half' ? 'votePop.lastHalfBadge' : 'votePop.lastHourBadge')
      : (dday ? voteDdayBadge(v)
        : (done ? T('vote.doneBadge') : ddayText(daysUntil(v.deadline))));
    var bs = v.bstage ? bstageVote() : null;
    /* b.stage 가 아닌 투표는 참여 방법(예: '구글 폼으로 투표 · 1인당 1회 · 최대 6명 선택')을 한 줄로 적습니다. */
    var howTo = bs ? '' : [L(v.method), L(v.rule)].filter(function (s) { return !!s; }).join(' · ');
    var markAria = T(done ? 'vote.markUndoAria' : 'vote.markDoneAria');
    var mark = (dday || done)
      ? '<button class="vp-ck' + (done ? ' is-on' : '') + '" type="button" role="checkbox"' +
          ' aria-checked="' + (done ? 'true' : 'false') + '" aria-label="' + esc(markAria) + '" title="' + esc(markAria) + '"' +
          ' data-vote-done="' + esc(v.id) + '">' +
          '<span class="vp-box" aria-hidden="true">' + DD_CHECK_SVG + '</span>' +
          '<span class="vp-cktxt" aria-hidden="true">' + esc(T(done ? 'vote.markUndo' : 'vote.markDone')) + '</span>' +
        '</button>'
      : '';
    return '<li class="vp-item' + (v.bstage ? ' is-new' : '') + (dday ? ' is-dd' : '') +
        (done ? ' is-dd-done' : '') + (lastStage ? ' is-last-' + lastStage : '') + '" data-vote-id="' + esc(v.id) + '">' +
      '<span class="vp-top"><span class="vp-event' + (v.bstage ? ' is-bstage' : '') + '">' + esc(L(v.event)) + '</span>' +
        (v.pinned ? '<span class="vp-new">' + esc(T('vote.new')) + '</span>' : '') +
        '<span class="vp-dday">' + esc(dd) + '</span></span>' +
      '<span class="vp-name-row"><span class="vp-name">' + esc(L(v.popTitle || v.title)) + '</span>' + mark + '</span>' +
      '<span class="vp-cand">' + (v.dk ? '<em class="vote-dk">DK</em>' : '') + esc(L(v.candidate)) +
        (L(v.candidateNote) ? '<i>' + esc(L(v.candidateNote)) + '</i>' : '') + '</span>' +
      /* v3.67.18 — 예선 1등 감사 인사 사진 (진입 팝업의 b.stage 카드) */
      (v.popPhoto ? '<span class="vp-photo"><img src="' + esc(v.popPhoto) + '" alt="' +
        esc(L(v.candidate) + ' ' + T('votePop.photoAlt')) + '" decoding="async"></span>' : '') +
      (bs ? voteRankHTML() : '') +
      '<span class="vp-when">' +
        (dday ? voteLeftHTML(v) + '<i> · </i>' : '') + esc(period) +
        (bs ? '<i> · ' + esc(voteUpdatedText(bs.updatedAt)) + '</i>'
          : (sameDayVote ? '' : ' <i>· ' + esc(T('vote.ends')) + '</i>')) + '</span>' +
      (howTo ? '<span class="vp-rule">' + esc(howTo) + '</span>' : '') +
      (v.bstage ? voteMethodHTML(v) : '') +
      '<a class="vp-go" href="' + esc(v.url) + '" target="_blank" rel="noopener">' + esc(T('vote.cta')) + '</a>' +
      (v.bstage ? '<span class="vp-dest">' + esc(T('vote.dest')) + '</span>' : '') +
    '</li>';
  }

  function renderVotePop() {
    var list = $('#votePopList');
    var sub = $('#votePopSub');
    var count = $('#votePopCount');
    var open = openVotes();
    if (list) list.innerHTML = open.map(votePopItemHTML).join('');
    /* v3.67.32 — 최애돌셀럽 투표 하나만 열려 있으면 그 투표 안내 문구를 보여 줍니다. */
    var hnote = $('#votePop .vp-note');
    if (hnote) hnote.textContent = (open.length === 1 && open[0].heart) ? T('votePop.heartNote') : T('votePop.note');
    /* v3.67.33 — 마감 1시간 전 · 30분 전에는 독려 문구를 먼저 보여 줍니다. */
    var lastHit = voteLastTarget();
    if (sub) sub.textContent = lastHit
      ? T(lastHit.stage === 'half' ? 'votePop.lastHalfSub' : 'votePop.lastHourSub')
      : ((open.length === 1 && open[0].popPhoto)
        ? T('votePop.thanksSub') : T('votePop.sub', { n: open.length }));
    if (count) { count.textContent = open.length; count.hidden = !open.length; }
  }

  /* chain — 진입 안내 순서(서포트 → 투표 → 업데이트)로 떠서, 닫으면 다음 안내가 이어서 뜹니다.
   *  홈·캘린더에서 직접 연 경우엔 false 라 뒤에 다른 팝업을 이어서 띄우지 않습니다. */
  var voteChain = false;
  function openVotePop(chain) {
    if (!openVotes().length) return;
    var modal = $('#votePop');
    if (!modal) return;
    renderVotePop();
    voteChain = !!chain;
    modal.hidden = false;
    document.body.classList.add('is-sheet');
    popPing('vote', 'open');
    var sheet = modal.querySelector('.lg-sheet');
    if (sheet) { try { sheet.focus({ preventScroll: true }); } catch (e) {} }
  }
  function closeVotePop() {
    var modal = $('#votePop');
    var chain = voteChain;
    if (modal) modal.hidden = true;
    document.body.classList.remove('is-sheet');
    /* v3.67.24 — 닫으면 '오늘 하루 보지 않기'만 (내일 다시 안내) */
    store.set(VOTE_POP_KEY, ymd(new Date()));
    voteChain = false;
    if (chain) entryChain('up', 700);
  }
  function hideVotePopToday() {
    store.set(VOTE_POP_KEY, ymd(new Date()));
    popPing('vote', 'hide');
    closeVotePop();
  }
  /* ---------- 진입 팝업 순서 (v3.26.1 · v3.67.24) ----------
   * ① 팬 서포트 안내 → ② 진행 중인 투표 팝업 → ③ 업데이트 안내.
   *  뜰 안내를 하나씩 띄우고, 닫으면 다음 안내가 이어서 뜹니다(한 번에 하나만).
   *  각 팝업은 닫은 날짜만 기억해 '오늘 하루 보지 않기'처럼 동작합니다. */
  function votePopAllowed() {
    if (!openVotes().length) return false;
    return store.get(VOTE_POP_KEY, '') !== ymd(new Date());
  }

  /* ---------- v3.67.33 ⏰🚨 b.stage 대상 본선 마감 임박 팝업 ----------
   *  · 마감 1시간 전(22:59~23:28) 과 30분 전(23:29~23:59) 에 진입 팝업을 다시 엽니다.
   *  · 기기 시간대와 무관하게 마감 시각(deadline)과 지금 시각의 차이로 계산합니다(KST 기준).
   *  · '오늘 하루 보지 않기'(VOTE_POP_KEY)로 이미 닫았어도 구간마다 한 번은 열리고,
   *    구간별 localStorage 키에 구간·투표 id 를 남겨 한 구간에서 두 번 열리지 않습니다. */
  var VOTE_LAST_KEY_HOUR = 'dk.signal.votePop.lastHour';
  var VOTE_LAST_KEY_HALF = 'dk.signal.votePop.lastHalf';
  function voteLastStage(v) {
    if (!v || !v.bstage) return '';
    var t = Date.parse(v.deadline);
    if (isNaN(t) || voteNotStarted(v)) return '';
    var rem = t - Date.now();
    if (rem <= 0) return '';
    if (rem <= 30 * 60000) return 'half';
    if (rem <= 60 * 60000) return 'hour';
    return '';
  }
  function voteLastTarget() {
    var list = openVotes();
    for (var i = 0; i < list.length; i++) {
      var st = voteLastStage(list[i]);
      if (st) return { vote: list[i], stage: st };
    }
    return null;
  }
  function voteLastSeenKey(stage) { return stage === 'half' ? VOTE_LAST_KEY_HALF : VOTE_LAST_KEY_HOUR; }
  function voteLastAlreadyShown(stage, id) {
    return store.get(voteLastSeenKey(stage), '') === voteDayKey() + '|' + id;
  }
  function voteLastMarkShown(stage, id) {
    try { store.set(voteLastSeenKey(stage), voteDayKey() + '|' + id); } catch (e) {}
  }
  function voteLastDeadlineCheck() {
    if (document.hidden) return;
    var hit = voteLastTarget();
    if (!hit) return;
    var id = hit.vote.id;
    var modal = $('#votePop');
    if (modal && !modal.hidden) {
      /* 이미 열려 있으면 새 구간 배지·문구로 다시 그리고, 연 것으로 칩니다. */
      voteLastMarkShown(hit.stage, id);
      renderVotePop();
      return;
    }
    if (voteLastAlreadyShown(hit.stage, id)) return;
    /* v3.67.36 — 앱 업데이트 안내 팝업이 떠 있으면 겹치지 않게 15초 뒤 점검에서 다시 시도 */
    var apkUpNow = $('#apkUpPop');
    if (apkUpNow && !apkUpNow.hidden) return;
    /* v3.67.37 — 안드로이드 앱 출시 안내 팝업과도 동시 노출 차단 */
    var apkLaunchNow = $('#apkLaunchPop');
    if (apkLaunchNow && !apkLaunchNow.hidden) return;
    /* v3.67.45 — 칼바람 공지 팝업과도 동시 노출 차단 */
    var arnNow = $('#aramNoticePop');
    if (arnNow && !arnNow.hidden) return;
    voteLastMarkShown(hit.stage, id);
    openVotePop(false);
  }
  /* ---------- v3.58.0 ✨ 업데이트 안내 팝업 (버전당 1회) ----------
   * · 저장 키: dk.signal.update.seen = '3.67.5' — 같은 버전에서는 다시 뜨지 않습니다.
   * · '오늘 하루 보지 않기': dk.signal.update.hideUntil 에 24시간 뒤 시각(ms)을 저장합니다.
   * · 순서: 진입 팝업(서포트 → 투표)이 떠 있으면 그게 닫힌 뒤에 이어서 뜹니다.
   * · 네 줄을 누르면 팝업을 닫고 그 화면(영상 › 리플레이 · 자유게시판 · 게임 랭킹 · 굿즈 오픈런)으로 갑니다.
   * · v3.67.5 — 버전 숫자는 화면에 쓰지 않고 저장 키로만 씁니다(배지는 '✨ WHAT'S NEW'). */
  var UP_KEY = 'dk.signal.update.seen';
  var UP_HIDE_KEY = 'dk.signal.update.hideUntil';
  var UP_VER = '3.67.7';
  /* v3.62.1 — 수아 님 지시(12-12): 굿즈 오픈런·주간 한정을 완성해 다시 열 때 함께 띄우려고
   * 지금은 업데이트 안내 팝업을 내려 둡니다. 다시 켤 때 이 값만 true 로. */
  var UP_POP_ON = true;
  /* '오늘 하루 보지 않기' 24시간 스누즈가 아직 안 끝났는지 */
  function updatePopSnoozed() {
    var until = Number(store.get(UP_HIDE_KEY, 0));
    return isFinite(until) && until > Date.now();
  }
  function updatePopSeen() { return UP_POP_ON !== true || store.get(UP_KEY, '') === UP_VER || updatePopSnoozed(); }
  /* 배지에는 버전 숫자를 쓰지 않습니다 — v3.67.5 수아 님 지시(12-15): 배지는 '✨ WHAT'S NEW' 만.
   *  UP_VER 은 '이 버전 안내를 봤다'(dk.signal.update.seen) 저장 키로만 쓰고, 화면에는 쓰지 않습니다.
   *  예전 버전이 그리던 .up-ver 자리가 남아 있으면 지웁니다. */
  function renderUpdateVer() {
    var el = $('#upPopVer');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }
  function openUpdatePop() {
    var modal = $('#upPop');
    if (!modal || updatePopSeen() || !modal.hidden) return false;
    var vote = $('#votePop');
    if (vote && !vote.hidden) return false;
    var sup = $('#supPop');
    if (sup && !sup.hidden) return false;
    renderUpdateVer();
    modal.hidden = false;
    document.body.classList.add('is-sheet');
    var sheet = modal.querySelector('.lg-sheet');
    if (sheet) { try { sheet.focus({ preventScroll: true }); } catch (e) {} }
    return true;
  }
  function closeUpdatePop() {
    var modal = $('#upPop');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    store.set(UP_KEY, UP_VER);
    markEntryClosed();
    document.body.classList.remove('is-sheet');
    entryChain('apkup', 350);
  }
  /* '오늘 하루 보지 않기' — 이 버전 확인으로는 저장하지 않고 24시간만 조용히 있습니다(내일 다시 안내). */
  function snoozeUpdatePop() {
    var modal = $('#upPop');
    try { store.set(UP_HIDE_KEY, String(Date.now() + 24 * 3600 * 1000)); } catch (e) {}
    if (modal && !modal.hidden) {
      modal.hidden = true;
      markEntryClosed();
      document.body.classList.remove('is-sheet');
    }
    entryChain('apkup', 350);
  }
  /* 앞 순서 팝업이 열려 있으면 잠시 뒤 다시 시도합니다(최대 3회). */
  function queueUpdatePop(delay, tries) {
    if (updatePopSeen()) return;
    var n = typeof tries === 'number' ? tries : 3;
    setTimeout(function () {
      if (document.hidden || updatePopSeen()) return;
      var vote = $('#votePop');
      var sup = $('#supPop');
      var busy = !!(vote && !vote.hidden) || !!(sup && !sup.hidden);
      if (busy) {
        if (n > 0) queueUpdatePop(900, n - 1);
        return;
      }
      openUpdatePop();
    }, delay || 400);
  }
  /* ---------- v3.67.36 📲 안드로이드 앱 업데이트 안내 팝업 (구버전 네이티브 앱 전용) ----------
   * · window.DKAndroid(네이티브 WebView) 안에서만 동작합니다 — 웹·iOS·데스크톱은 절대 뜨지 않습니다.
   * · 지금 앱 버전: DKAndroid.getAppVersion() (없으면 UA 의 DKSignalAndroid/x.y.z)
   * · config.androidApp.latestVersion 과 숫자 배열로 비교해 '미만'일 때만 표시. 버전을 못 읽으면 표시하지 않습니다.
   * · [나중에] · 닫기(✕·배경·Esc) → dk.signal.apkup.hideUntil 에 24시간 스누즈.
   * · [⬇ 업데이트 받기] → config.androidApp.downloadUrl (외부 호스트 · 새 탭 · rel=noopener).
   * · 진입 팝업 체인(서포트 → 투표 → 업데이트 안내) 다음 순서로 뜨고, 다른 팝업과 겹치지 않습니다. */
  var APKUP_HIDE_KEY = 'dk.signal.apkup.hideUntil';
  var APKUP_HIDE_MS = 24 * 3600 * 1000;
  var apkupShown = false;
  function apkupParseVer(v) {
    var m = String(v == null ? '' : v).trim().match(/^v?(\d+(?:\.\d+)*)/i);
    if (!m) return null;
    return m[1].split('.').map(function (n) { return parseInt(n, 10) || 0; });
  }
  function apkupCmp(a, b) {
    var n = Math.max(a.length, b.length);
    for (var i = 0; i < n; i++) {
      var x = a[i] || 0, y = b[i] || 0;
      if (x !== y) return x < y ? -1 : 1;
    }
    return 0;
  }
  function apkupNativeVer() {
    if (typeof window.DKAndroid === 'undefined' || !window.DKAndroid) return '';
    try {
      if (typeof window.DKAndroid.getAppVersion === 'function') {
        var v = window.DKAndroid.getAppVersion();
        if (v != null && String(v).trim()) return String(v).trim();
      }
    } catch (e) {}
    var m = String(navigator.userAgent || '').match(/DKSignalAndroid\/([0-9.]+)/);
    return m ? m[1] : '';
  }
  function apkupTarget() {
    if (typeof window.DKAndroid === 'undefined' || !window.DKAndroid) return null;
    var cfg = LIVE && LIVE.config && LIVE.config.androidApp;
    if (!cfg || !cfg.latestVersion || !cfg.downloadUrl) return null;
    var cur = apkupParseVer(apkupNativeVer());
    var latest = apkupParseVer(cfg.latestVersion);
    if (!cur || !latest) return null;          /* 버전을 못 읽으면 절대 표시하지 않음 */
    if (apkupCmp(cur, latest) >= 0) return null;
    return {
      currentText: 'v' + cur.join('.'),
      latestText: 'v' + latest.join('.'),
      latestRaw: String(cfg.latestVersion).replace(/^v/i, ''),
      downloadUrl: String(cfg.downloadUrl)
    };
  }
  function apkupSnoozed() {
    var until = Number(store.get(APKUP_HIDE_KEY, 0));
    return isFinite(until) && until > Date.now();
  }
  function apkupBusy() {
    var ids = ['#supPop', '#votePop', '#upPop', '#wkPop', '#apkLaunchPop', '#aramNoticePop'];
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (el && !el.hidden) return true;
    }
    return false;
  }
  function renderApkUpdatePop() {
    var t = apkupTarget();
    var modal = $('#apkUpPop');
    if (!t || !modal) return null;
    var sub = $('#apkUpSub');
    if (sub) sub.innerHTML = T('apkup.sub', { ver: t.latestRaw });
    var n1 = $('#apkUpNote1');
    if (n1) n1.innerHTML = T('apkup.note1');
    var now = $('#apkUpNowVer'); if (now) now.textContent = t.currentText;
    var nw = $('#apkUpNewVer'); if (nw) nw.textContent = t.latestText;
    var pv = $('#apkUpPvVer'); if (pv) pv.textContent = t.latestText;
    var go = $('#apkUpGo');
    if (go) {
      go.setAttribute('href', t.downloadUrl);
      go.setAttribute('target', '_blank');
      go.setAttribute('rel', 'noopener');
    }
    return t;
  }
  function openApkUpdatePop() {
    var modal = $('#apkUpPop');
    if (!modal || !modal.hidden) return false;
    if (apkupShown || apkupSnoozed()) return false;
    if (!renderApkUpdatePop()) return false;
    if (apkupBusy()) return false;
    modal.hidden = false;
    document.body.classList.add('is-sheet');
    apkupShown = true;
    var sheet = modal.querySelector('.lg-sheet');
    if (sheet) { try { sheet.focus({ preventScroll: true }); } catch (e) {} }
    return true;
  }
  function closeApkUpdatePop() {
    var modal = $('#apkUpPop');
    if (modal) modal.hidden = true;
    try { store.set(APKUP_HIDE_KEY, String(Date.now() + APKUP_HIDE_MS)); } catch (e) {}
    document.body.classList.remove('is-sheet');
    /* v3.67.45 — 다음 순서는 칼바람 공지 팝업 */
    queueAramNoticePop(400, 4);
  }
  function snoozeApkUpdatePop() {
    try { store.set(APKUP_HIDE_KEY, String(Date.now() + APKUP_HIDE_MS)); } catch (e) {}
    var modal = $('#apkUpPop');
    if (modal && !modal.hidden) {
      modal.hidden = true;
      document.body.classList.remove('is-sheet');
    }
    /* v3.67.45 — 다음 순서는 칼바람 공지 팝업 */
    queueAramNoticePop(400, 4);
  }
  function queueApkUpdatePop(delay, tries) {
    if (typeof window.DKAndroid === 'undefined' || !window.DKAndroid) return false;
    if (apkupShown || apkupSnoozed()) return false;
    var n = typeof tries === 'number' ? tries : 4;
    setTimeout(function () {
      if (document.hidden) return;
      if (apkupShown || apkupSnoozed()) { entryChain('aramnotice', 0); return; }
      if (!LIVE.config) { if (n > 0) queueApkUpdatePop(700, n - 1); else entryChain('apklaunch', 0); return; }  /* 설정이 먼저 도착해야 판정할 수 있음 */
      /* v3.67.45 — 업데이트가 없어도 다음 단계(앱 출시 → 칼바람 공지)로 이어서 체인이 끊기지 않게 */
      if (!apkupTarget()) { entryChain('apklaunch', 0); return; }              /* 최신 버전 · 웹 등 → 표시 안 함 */
      if (apkupBusy()) { if (n > 0) queueApkUpdatePop(900, n - 1); else entryChain('aramnotice', 0); return; }
      openApkUpdatePop();
    }, delay || 400);
    return true;
  }
  /* ---------- v3.67.45 ❄️ 칼바람 나락 업데이트 공지 팝업 (#aramNoticePop · A안 전적·기록 미리보기 카드형) ----------
   * · 모든 사용자(웹·PWA·안드로이드 앱) · 기기당 1회 — 진입 팝업 체인 마지막 순서:
   *   wkPop → supPop → votePop → upPop → apkUpPop → apkLaunchPop → aramNoticePop (한 번에 하나씩 · 닫으면 다음)
   * · 저장 키: 닫기(✕·닫기·배경·Esc) → dk.signal.aramnotice.seen = 'aram-26744' (버전당 1회 · 버전을 올리면 새 공지 가능)
   *           [다시 보지 않기] → dk.signal.aramnotice.hideAll = '1' (앞으로 칼바람 공지도 영구 숨김)
   * · [❄️ 전적·기록 바로가기 ›] → seen 저장 후 전적·기록 > 솔로랭크(switchTab('solo') · mtSetView('solo'))로 이동.
   * · 미리보기 카드의 챔피언 이름은 champText() 로 화면 언어에 맞춰 채우고, 긴 언어에서 시트가 넘치면 .arn-tight 로 압축합니다. */
  var ARAMNOTICE_KEY = 'dk.signal.aramnotice.seen';
  var ARAMNOTICE_HIDE_KEY = 'dk.signal.aramnotice.hideAll';
  var ARAMNOTICE_VER = 'aram-26744';
  function aramNoticeSeen() { return store.get(ARAMNOTICE_KEY, '') === ARAMNOTICE_VER; }
  function aramNoticeHideAll() { return store.get(ARAMNOTICE_HIDE_KEY, '') === '1'; }
  function aramNoticeHidden() { return aramNoticeSeen() || aramNoticeHideAll(); }
  function aramNoticeBusy() {
    var ids = ['#supPop', '#votePop', '#upPop', '#wkPop', '#apkUpPop', '#apkLaunchPop'];
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (el && !el.hidden) return true;
    }
    return false;
  }
  function fitAramNoticePop() {
    var modal = $('#aramNoticePop');
    var sheet = $('#aramNoticeSheet');
    if (!modal || !sheet || modal.hidden) return;
    sheet.classList.remove('arn-tight');
    if (sheet.scrollHeight > sheet.clientHeight + 1) sheet.classList.add('arn-tight');
  }
  function renderAramNoticePop() {
    var c1 = $('#arnChamp1'); if (c1) c1.textContent = champText('조이');
    var c2 = $('#arnChamp2'); if (c2) c2.textContent = champText('아지르');
    fitAramNoticePop();
    /* 태국어·베트남어 등 웹폰트가 늦게 붙어 높이가 달라질 수 있어 한 번 더 맞춥니다. */
    setTimeout(fitAramNoticePop, 120);
    setTimeout(fitAramNoticePop, 500);
    try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitAramNoticePop); } catch (e) {}
  }
  function openAramNoticePop() {
    var modal = $('#aramNoticePop');
    if (!modal || !modal.hidden) return false;
    if (aramNoticeHidden() || aramNoticeBusy()) return false;
    renderAramNoticePop();
    modal.hidden = false;
    document.body.classList.add('is-sheet');
    var sheet = modal.querySelector('.lg-sheet');
    if (sheet) { try { sheet.focus({ preventScroll: true }); } catch (e) {} }
    fitAramNoticePop();
    setTimeout(fitAramNoticePop, 80);
    try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitAramNoticePop); } catch (e) {}
    return true;
  }
  /* 닫기(✕·닫기·배경·Esc) — 이 버전 공지는 이 기기에서 다시 띄우지 않음 */
  function closeAramNoticePop() {
    var modal = $('#aramNoticePop');
    if (modal) modal.hidden = true;
    try { store.set(ARAMNOTICE_KEY, ARAMNOTICE_VER); } catch (e) {}
    document.body.classList.remove('is-sheet');
  }
  /* [다시 보지 않기] — 앞으로 칼바람 공지도 영구 숨김 */
  function neverAramNoticePop() {
    var modal = $('#aramNoticePop');
    if (modal) modal.hidden = true;
    try { store.set(ARAMNOTICE_HIDE_KEY, '1'); } catch (e) {}
    document.body.classList.remove('is-sheet');
  }
  /* [❄️ 전적·기록 바로가기 ›] — seen 저장 후 전적·기록 > 솔로랭크 */
  function aramNoticeGo() {
    var modal = $('#aramNoticePop');
    if (modal) modal.hidden = true;
    try { store.set(ARAMNOTICE_KEY, ARAMNOTICE_VER); } catch (e) {}
    document.body.classList.remove('is-sheet');
    switchTab('solo');
    mtSetView('solo');
  }
  function queueAramNoticePop(delay, tries) {
    if (aramNoticeHidden()) return false;
    var n = typeof tries === 'number' ? tries : 4;
    setTimeout(function () {
      if (document.hidden || aramNoticeHidden()) return;
      if (aramNoticeBusy()) { if (n > 0) queueAramNoticePop(900, n - 1); return; }
      openAramNoticePop();
    }, delay || 400);
    return true;
  }
  /* ---------- v3.67.37 📱 안드로이드 웹 접속자용 앱 출시 안내 팝업 (큰 팝업 · #apkLaunchPop) ----------
   * · 안드로이드 모바일 웹 접속자에게만 — shouldShowAndroidApkBanner() 와 같은 조건:
   *   !DK_NATIVE && !window.DKAndroid && /Android/i.test(UA). PC · iOS · APK 앱(window.DKAndroid)은 절대 안 뜹니다.
   * · 저장 키: [오늘 하루 보지 않기] → dk.signal.apklaunch.hideUntil 에 24시간 스누즈(ms)
   *           닫기(✕·닫기·배경·Esc) → dk.signal.apklaunch.seen = '1' (한 번 크게 보고 나면 다시 띄우지 않음 — 상단 슬림 배너가 남음)
   * · 진입 팝업 체인(서포트 → 투표 → 업데이트 안내 → 앱 업데이트 안내) 다음 마지막 순서로 한 번만 뜨고,
   *   주간 한정·마감 임박 팝업과 겹치지 않습니다.
   * · CTA → ./dk-signal.apk 직접 다운로드 (버전 숫자는 config.androidApp.latestVersion · 없으면 1.0.2). */
  var APKLAUNCH_KEY = 'dk.signal.apklaunch.seen';
  var APKLAUNCH_HIDE_KEY = 'dk.signal.apklaunch.hideUntil';
  var APKLAUNCH_HIDE_MS = 24 * 3600 * 1000;
  var APKLAUNCH_VER_FALLBACK = '1.0.2';
  function apklaunchSeen() { return store.get(APKLAUNCH_KEY, '') === '1'; }
  function apklaunchSnoozed() {
    var until = Number(store.get(APKLAUNCH_HIDE_KEY, 0));
    return isFinite(until) && until > Date.now();
  }
  function apklaunchHidden() { return apklaunchSeen() || apklaunchSnoozed(); }
  function apklaunchBusy() {
    var ids = ['#supPop', '#votePop', '#upPop', '#wkPop', '#apkUpPop', '#aramNoticePop'];
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (el && !el.hidden) return true;
    }
    return false;
  }
  function apklaunchVer() {
    var cfg = LIVE && LIVE.config && LIVE.config.androidApp;
    var v = cfg && cfg.latestVersion ? String(cfg.latestVersion).replace(/^v/i, '').trim() : '';
    return v || APKLAUNCH_VER_FALLBACK;
  }
  /* 긴 문장 언어(es·pt·vi·id·en …)에서도 스크롤 없이 한 화면에: 내용이 시트 상한(660px)을 넘으면
   * 압축 레이아웃(.apkl-tight)으로 한 단계 줄입니다. 언어·창 크기를 바꿀 때마다 다시 측정합니다. */
  function fitApkLaunchPop() {
    var modal = $('#apkLaunchPop');
    var sheet = $('#apkLaunchSheet');
    if (!modal || !sheet || modal.hidden) return;
    sheet.classList.remove('apkl-tight');
    if (sheet.scrollHeight > sheet.clientHeight + 1) sheet.classList.add('apkl-tight');
  }
  function renderApkLaunchPop() {
    var ver = apklaunchVer();
    var vEl = $('#apkLaunchVer'); if (vEl) vEl.textContent = 'v' + ver;
    var go = $('#apkLaunchGoLabel'); if (go) go.textContent = T('apkl.go', { ver: ver });
    fitApkLaunchPop();
    /* 언어를 바꿀 때 새 문자(태국어·베트남어 등)의 웹폰트가 늦게 붙어 높이가 달라질 수 있어 한 번 더 맞춥니다. */
    setTimeout(fitApkLaunchPop, 120);
    setTimeout(fitApkLaunchPop, 500);
    try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitApkLaunchPop); } catch (e) {}
  }
  function openApkLaunchPop() {
    var modal = $('#apkLaunchPop');
    if (!modal || !modal.hidden) return false;
    if (!shouldShowAndroidApkBanner()) return false;
    if (apklaunchHidden() || apklaunchBusy()) return false;
    renderApkLaunchPop();
    modal.hidden = false;
    document.body.classList.add('is-sheet');
    var sheet = modal.querySelector('.lg-sheet');
    if (sheet) { try { sheet.focus({ preventScroll: true }); } catch (e) {} }
    fitApkLaunchPop();
    setTimeout(fitApkLaunchPop, 80);
    try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitApkLaunchPop); } catch (e) {}
    return true;
  }
  function closeApkLaunchPop() {
    var modal = $('#apkLaunchPop');
    if (modal) modal.hidden = true;
    try { store.set(APKLAUNCH_KEY, '1'); } catch (e) {}
    document.body.classList.remove('is-sheet');
    /* v3.67.45 — 다음 순서는 칼바람 공지 팝업 */
    queueAramNoticePop(400, 4);
  }
  function snoozeApkLaunchPop() {
    try { store.set(APKLAUNCH_HIDE_KEY, String(Date.now() + APKLAUNCH_HIDE_MS)); } catch (e) {}
    var modal = $('#apkLaunchPop');
    if (modal && !modal.hidden) {
      modal.hidden = true;
      document.body.classList.remove('is-sheet');
    }
    /* v3.67.45 — 다음 순서는 칼바람 공지 팝업 */
    queueAramNoticePop(400, 4);
  }
  function queueApkLaunchPop(delay, tries) {
    if (!shouldShowAndroidApkBanner()) return false;
    if (apklaunchHidden()) return false;
    var n = typeof tries === 'number' ? tries : 4;
    setTimeout(function () {
      if (document.hidden || apklaunchHidden()) return;
      if (!shouldShowAndroidApkBanner()) return;
      if (apklaunchBusy()) { if (n > 0) queueApkLaunchPop(900, n - 1); else queueAramNoticePop(400, 4); return; }
      openApkLaunchPop();
    }, delay || 400);
    return true;
  }

  /* 팝업의 바로가기 — 닫고 해당 화면·시트를 엽니다. */
  function updateGo(what) {
    closeUpdatePop();
    setTimeout(function () {
      if (what === 'replay') {
        /* v3.66.1 — 📺 영상 › 리플레이: 5인 솔로랭크 리플레이를 모아 둔 칸으로 */
        switchTab('video');
        setVideoView('replay');
      } else if (what === 'board') {
        /* v3.67.0 — 📋 팬 응원 › 자유게시판 */
        switchTab('cheer');
        fcSetView('board');
      } else if (what === 'cheer') {
        /* v3.66.1 — 🌍 팬 응원: 칭호가 내 언어로 번역돼 보이는 곳 */
        switchTab('cheer');
        fcSetView('cheer');
      } else if (what === 'home') {
        switchTab('feed');
        openHomeCustom();
      } else if (what === 'spoiler') {
        openAlertSheet();
      } else if (what === 'translate') {
        switchTab('cheer');
        fcOpenTrBar();
      } else if (what === 'game' || what === 'goods') {
        switchTab('game');
        gpSetView('ticket');
        if (what === 'goods') setTimeout(function () { gdOpen(); }, 420);
      } else if (what === 'title') {
        switchTab('game');
        gpSetView('title');
      } else if (what === 'weekly') {
        switchTab('game');
        gpSetView('title');
        setTimeout(function () {
          var w = document.getElementById('wkMount');
          if (w) { try { w.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { w.scrollIntoView(); } }
        }, 460);
      } else if (what === 'fanart') {
        switchTab('cheer');
        fcSetView('book');
        setTimeout(function () { try { if (window.DKFA) window.DKFA.open(); } catch (e) {} }, 420);
      } else if (what === 'playlist') {
        switchTab('cheer');
        fcSetView('playlist');
      }
    }, 260);
  }

  /* v3.63.4 — 진입 팝업은 한 번에 하나만.
   *  v3.67.24 — '하루 1개' 대신 각 팝업이 닫은 날짜만 기억합니다(오늘 하루 보지 않기).
   *  남은 키는 주간 한정 팝업·업데이트 팝업이 씁니다. */
  var ENTRY_KEY = 'dk.signal.entryPop.closed';
  /* v3.67.24 — 진입 팝업 1일 1개 규칙은 없앴습니다(각 팝업이 스스로 '오늘 하루'만 기억).
   *  주간 한정 팝업·업데이트 팝업이 쓰는 키는 그대로 남겨 둡니다. */
  function entryClosedToday() { return store.get(ENTRY_KEY, '') === ymd(new Date()); }
  function markEntryClosed() { try { store.set(ENTRY_KEY, ymd(new Date())); } catch (e) {} }

  /* v3.67.24 — 예전 '영구 차단' 저장값(투표 팝업·서포트 팝업)은 더 이상 쓰지 않습니다.
   *  기존 기기에 남아 있어도 무시하고, 한 번만 지워 둡니다(수아 님 지시 12-18). */
  var POP_SEEN_PURGE_KEY = 'dk.signal.popSeenPurged';
  function purgeOldPopSeen() {
    if (store.get(POP_SEEN_PURGE_KEY, '') === '2') return;
    try {
      var drop = ['dk.signal.votePop.seen'];
      for (var i = localStorage.length - 1; i >= 0; i--) {
        var k = localStorage.key(i);
        if (k && k.indexOf('dk.signal.supPop.seen') === 0) drop.push(k);
      }
      drop.forEach(function (key) { store.del(key); });
    } catch (e) {}
    store.set(POP_SEEN_PURGE_KEY, '2');
  }
  /* ---------- v3.64.0 🔒 주간 한정 히든 팝업 ----------
   *  v3.67.3 — 수아 님 지적(12-14) 반영:
   *   ① 19:30~19:59 안내의 카운트다운이 00:00 이 되면 새로고침 없이 팝업 안에서 바로
   *      오픈 상태(문구·버튼·핀)로 바뀝니다.
   *   ② 20:00~24:00 에 앱을 열면(새로고침 포함) 오픈 안내가 뜹니다 — 이번 주 오픈 안내를
   *      닫기 전까지 매번. (예전에는 19:30~19:59 밖이면 아예 뜨지 않았습니다.)
   *   ③ '30분 뒤' 고정 문구 대신 실제 남은 분({m})으로, 오픈 뒤에는 입장 문구로 바뀝니다.
   *   ④ 버튼은 '시크릿 티켓 받으러 가기'(오픈) / '굿즈 드롭 입장하기'(오픈 전) ·
   *      누르면 굿즈 화면의 주간 한정 화면으로 바로 들어갑니다.
   *  · 시계·상태 판정은 weekpop.js(DKWP) — 서버 weekly.js 의 visible 창과 같은 시각입니다.
   *  · 닫으면 그 주에는 다시 뜨지 않습니다(오픈 전: dk.signal.weekly.pop.seen · 오픈: …pop.openSeen). */
  var WK_POP_KEY = 'dk.signal.weekly.pop.seen';           /* 오픈 전 안내를 닫은 주 */
  var WK_POP_OPEN_KEY = 'dk.signal.weekly.pop.openSeen';  /* 오픈 안내를 닫은 주 */
  var WK_POP_ON = true;                  /* 12-14(월) 20:00 첫 오픈부터 */
  var wkPopTimer = null;                 /* 1초 카운트다운 */
  var wkPopExact = null;                 /* 00:00 정각에 한 번 더 깨우는 타이머 */
  var wkPopFetchFor = '';                /* 오픈 상태를 서버에서 받아 온 주차 */
  var wkPopStatus = null;                /* { phase, remaining, pin, mine } */

  function wkPopTarget(now) {
    return (WK_POP_ON === true && window.DKWP) ? window.DKWP.target(now) : null;
  }
  function wkPopSeenKey(phase) { return phase === 'open' ? WK_POP_OPEN_KEY : WK_POP_KEY; }
  function wkPopSeen(t) {
    if (!t) return true;
    return store.get(wkPopSeenKey(t.phase), '') === t.week;
  }
  function wkPopBusy() {
    var ids = ['#supPop', '#votePop', '#upPop', '#apkUpPop', '#apkLaunchPop', '#aramNoticePop'];
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (el && !el.hidden) return true;
    }
    return false;
  }
  /* weekly.js · games/goods.html 과 같은 기기 id — 저장 형식(JSON 문자열 '"d…"')까지 같게 맞춥니다.
   *  (다른 형식으로 저장하면 주간 한정 화면과 기기 id 가 갈라져 내 티켓을 못 찾습니다.) */
  function wkDevice() {
    var raw = store.get('dk.signal.device', '');
    if (raw) {
      try { var v = JSON.parse(raw); if (typeof v === 'string' && v) return v; } catch (e) {}
      if (String(raw).length > 7 && raw.charAt(0) !== '"') return String(raw);
    }
    var d = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    try { store.set('dk.signal.device', JSON.stringify(d)); } catch (e) {}
    return d;
  }
  /* 상태에 맞는 문구 — 오픈 전은 주차별 문구(남은 분 {m}), 오픈 뒤는 입장/완판 문구 */
  function wkPopCopy(t, now) {
    if (!t) return null;
    if (t.phase === 'pre') {
      var m = window.DKWP.minsLeft(now, t.at);
      return {
        title: T('dkt.wk3.c.' + t.week + '.ot', { m: m }),
        body: T('dkt.wk3.c.' + t.week + '.ob', { m: m }),
        note: T('dkt.wk3.popNote'),
        cta: T('dkt.wk3.popGoPre'),
        pin: 'pin-secret',
        chip: ''
      };
    }
    var sold = wkPopStatus && (wkPopStatus.phase === 'soldout' || wkPopStatus.remaining === 0);
    if (sold) {
      return {
        title: T('dkt.wk3.popSoldTitle'),
        body: T('dkt.wk3.popSoldBody'),
        note: T('dkt.wk3.popSoldNote'),
        cta: T('dkt.wk3.popGoSold'),
        pin: (wkPopStatus && wkPopStatus.pin) || 'pin-secret',
        chip: '50 / 50'
      };
    }
    return {
      title: T('dkt.wk3.popOpenTitle'),
      body: T('dkt.wk3.popOpenBody'),
      note: T('dkt.wk3.popOpenNote'),
      cta: T('dkt.wk3.popGo'),
      pin: (wkPopStatus && wkPopStatus.pin) || 'pin-secret',
      chip: T('dkt.wk3.openNow')
    };
  }
  function paintWeeklyPop(t) {
    var m = $('#wkPop');
    if (!m || !t) return;
    var c = wkPopCopy(t, Date.now());
    m.setAttribute('data-week', t.week);
    m.setAttribute('data-phase', t.phase);
    m.setAttribute('data-open', String(t.open));
    m.setAttribute('data-cd', t.phase === 'pre' ? 'pre' : (c.chip === '50 / 50' ? 'sold' : 'open'));
    var tv = document.getElementById('wkPopTitle'); if (tv) tv.textContent = c.title;
    var bv = document.getElementById('wkPopBody'); if (bv) bv.textContent = c.body;
    var nv = document.getElementById('wkPopNote'); if (nv) nv.textContent = c.note;
    var gv = document.getElementById('wkPopGo'); if (gv) gv.textContent = c.cta;
    var pv = document.getElementById('wkPopPin');
    if (pv) {
      var src = './assets/pins/' + c.pin + '.webp';
      if (pv.getAttribute('src') !== src) pv.setAttribute('src', src);
    }
    var cd = $('#wkPopCd');
    if (cd) cd.hidden = t.phase !== 'pre';
    var chip = $('#wkPopNow');
    if (chip) { chip.hidden = t.phase === 'pre'; chip.textContent = c.chip || ''; }
    if (t.phase === 'pre') wkPopTick();
  }
  /* 오픈 안내일 때만 서버 상태(완판·핀·내 티켓)를 한 번 확인합니다. */
  function wkPopSync(t) {
    wkPopStatus = null;
    if (!t || t.phase !== 'open' || wkPopFetchFor === t.week) return;
    wkPopFetchFor = t.week;
    var url = '/api/ticketing?weekly=1&device=' + encodeURIComponent(wkDevice()) + '&_=' + Date.now();
    /* 검증용 모의 시계(E2E 전용 · 운영 서버는 이 값을 무시합니다) */
    if (window.__DK_SIM_TIME) url += '&now=' + Date.now();
    fetch(url, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (d) {
      if (!d || !d.ok) return;
      var i = Number(d.focus) >= 0 ? Number(d.focus) : Number(d.current);
      var cur = (d.weeks && d.weeks[i]) || null;
      wkPopStatus = cur ? { phase: d.phase, remaining: Number(cur.remaining) || 0, pin: cur.pin || '', mine: Number(d.mySeq) || 0 } : null;
      var m = $('#wkPop');
      if (!m || m.hidden || m.getAttribute('data-phase') !== 'open') return;
      paintWeeklyPop(wkPopTarget(Date.now()));
      /* 이미 이번 주 티켓을 받은 기기에는 오픈 안내를 띄우지 않습니다(조용히 닫고 그 주는 기억). */
      if (wkPopStatus && wkPopStatus.mine > 0) closeWeeklyPop({ quiet: true, seen: true });
    }).catch(function () {});
  }
  function openWeeklyPop(t) {
    var m = $('#wkPop');
    if (!m || !m.hidden || wkPopBusy() || !t) return false;
    wkPopFetchFor = '';
    wkPopStatus = null;
    paintWeeklyPop(t);
    m.hidden = false;
    document.body.classList.add('is-sheet');
    var sheet = m.querySelector('.lg-sheet');
    if (sheet) { try { sheet.focus({ preventScroll: true }); } catch (e) {} }
    wkPopTick();
    if (!wkPopTimer) wkPopTimer = setInterval(wkPopTick, 1000);
    wkPopSync(t);
    return true;
  }
  function wkPopTick() {
    var m = $('#wkPop');
    if (!m || m.hidden) return;
    var now = Date.now();
    var t = wkPopTarget(now);
    if (!t) { closeWeeklyPop({ seen: false }); return; }          /* 화 00:00 — 안내 창이 끝남 */
    if (m.getAttribute('data-phase') !== t.phase) {                /* 00:00 → 오픈 상태로 그 자리에서 */
      paintWeeklyPop(t);
      wkPopSync(t);
      return;
    }
    var cd = $('#wkPopCd');
    if (t.phase === 'pre' && cd) {
      var c = window.DKWP.clock(now, t.at);
      cd.innerHTML = '<b>' + c.mm + '</b>:<b>' + c.ss + '</b>';
      /* 00:00 정각에 정확히 한 번 더 깨워 다음 초를 기다리지 않게 */
      if (c.left <= 1200 && !wkPopExact) {
        wkPopExact = setTimeout(function () {
          wkPopExact = null;
          wkPopTick();
        }, Math.max(30, c.left + 20));
      }
    }
  }
  function closeWeeklyPop(opts) {
    var o = opts || {};
    var m = $('#wkPop');
    if (!m || m.hidden) return;
    var phase = m.getAttribute('data-phase') || 'pre';
    var week = m.getAttribute('data-week') || '';
    m.hidden = true;
    document.body.classList.remove('is-sheet');
    if (wkPopTimer) { clearInterval(wkPopTimer); wkPopTimer = null; }
    if (wkPopExact) { clearTimeout(wkPopExact); wkPopExact = null; }
    wkPopStatus = null;
    wkPopFetchFor = '';
    if (o.seen === false) return;                 /* 화 00:00 — 창이 끝나 닫힌 것은 기억하지 않음 */
    try { store.set(wkPopSeenKey(phase), week); } catch (e) {}
    /* 사용자가 직접 닫았을 때만 '오늘은 1개' 규칙을 적용합니다.
     *  (이미 티켓을 받은 기기에서 조용히 닫는 경우에는 다른 진입 팝업을 막지 않습니다.) */
    if (!o.quiet) markEntryClosed();
    /* v3.67.36 — 주간 한정 팝업이 닫힌 뒤 구버전 앱 업데이트 안내를 이어서 */
    /* v3.67.45 — 그 다음 앱 출시 안내 → 칼바람 공지 팝업까지 한 번에 하나씩 이어서 */
    if (!queueApkUpdatePop(400, 4) && !queueApkLaunchPop(400, 4)) queueAramNoticePop(400, 4);
  }
  /* 팝업의 버튼 — 굿즈 화면을 열고 그 안 주간 한정 화면으로 들어갑니다(오픈이면 대기열부터). */
  function wkPopGo() {
    closeWeeklyPop();
    setTimeout(function () {
      if (window.DKG && window.DKG.open) window.DKG.open({ weekly: true });
      else { switchTab('game'); gpSetView('ticket'); }
    }, 200);
  }
  /* 뜰 수 있는 상태가 될 때까지 최대 tries 번 다시 시도합니다(다른 팝업이 닫히면 이어서). */
  function queueWeeklyPop(delay, tries) {
    var t = wkPopTarget(Date.now());
    if (!t || wkPopSeen(t)) return false;
    var n = typeof tries === 'number' ? tries : 4;
    setTimeout(function () {
      if (document.hidden) return;
      var cur = wkPopTarget(Date.now());
      if (!cur || wkPopSeen(cur)) return;
      if (wkPopBusy()) { if (n > 0) queueWeeklyPop(1200, n - 1); return; }
      openWeeklyPop(cur);
    }, delay || 700);
    return true;
  }
  /* 언어를 바꾸면 열려 있는 팝업 문구도 그 자리에서 새 언어로 다시 그립니다. */
  function wkPopRepaint() {
    var m = $('#wkPop');
    if (!m || m.hidden) return;
    var t = wkPopTarget(Date.now());
    if (!t) { closeWeeklyPop({ seen: false }); return; }
    paintWeeklyPop(t);
  }
  try { if (window.I18N && window.I18N.onChange) window.I18N.onChange(wkPopRepaint); } catch (e) {}

  /* 앱 진입 — 서포트 → 투표 → 업데이트 안내 순, 오늘 이미 닫았으면 아무것도 띄우지 않습니다. */
  /* 진입 팝업을 순서대로 하나씩 — 닫으면 다음 안내로 이어집니다
   * (최대 6개: 서포트 → 투표 → 업데이트 안내 → 앱 업데이트 → 앱 출시 안내 → 칼바람 공지). */
  var entryHops = 0;
  function entryChain(step, delay) {
    if (entryHops >= 6) return;
    setTimeout(function () {
      if (document.hidden) return;
      var v = $('#votePop'), s = $('#supPop'), u = $('#upPop'), a = $('#apkUpPop'), l = $('#apkLaunchPop'), an = $('#aramNoticePop');
      if ((v && !v.hidden) || (s && !s.hidden) || (u && !u.hidden) || (a && !a.hidden) || (l && !l.hidden) || (an && !an.hidden)) return;
      if (step === 'sup') {
        var id = nextSupId();
        if (id) { entryHops++; openSupportPop(id, true); return; }
        entryChain('vote', 0);
      } else if (step === 'vote') {
        if (votePopAllowed()) { entryHops++; openVotePop(true); return; }
        entryChain('up', 0);
      } else if (step === 'up') {
        if (!updatePopSeen()) { entryHops++; openUpdatePop(); return; }
        entryChain('apkup', 0);
      } else if (step === 'apkup') {
        /* v3.67.36 — 구버전 안드로이드 앱이면 업데이트 안내 팝업 (설정이 늦게 와도 기다렸다가 판정)
         * v3.67.45 — 업데이트가 없어도 다음 단계(앱 출시 → 칼바람 공지)로 이어집니다(queueApkUpdatePop 안에서 처리) */
        if (queueApkUpdatePop(0, 8)) entryHops++;
        else entryChain('apklaunch', 0);
      } else if (step === 'apklaunch') {
        /* v3.67.37 — 안드로이드 웹 접속자에게 앱 출시 안내 팝업 */
        if (queueApkLaunchPop(0, 8)) entryHops++;
        else entryChain('aramnotice', 0);
      } else if (step === 'aramnotice') {
        /* v3.67.45 — 모든 사용자에게 칼바람 공지 팝업 (진입 체인 마지막 순서) */
        if (queueAramNoticePop(0, 8)) entryHops++;
      }
    }, delay || 0);
  }
  function initEntryPopups() {
    /* v3.64.0 — 월 19:30~19:59 사이에 앱을 열었으면 '오픈 30분 전' 안내를,
     *  v3.67.3 — 20:00~24:00 사이에 열었으면 '지금 오픈' 안내를 먼저 띄웁니다.
     *  다른 진입 팝업과 겹치지 않게, 이 안내를 띄운 날은 나머지 진입 팝업을 건너뜁니다. */
    purgeOldPopSeen();
    if (queueWeeklyPop(700, 4)) return;
    entryChain('sup', 900);
  }

  /* ---------- 🎁 팬 서포트 안내 (서포트마다 따로 뜨는 단독 팝업 · 1/2 → 2/2) ---------- */
  /* 이 서포트를 오늘은 안 띄우기로 했는지 (예전 한 건짜리 키는 전체 숨김으로 계속 동작) */
  function supHiddenToday(id) {
    var today = ymd(new Date());
    if (store.get(SUP_POP_KEY, '') === today) return true;
    return !!id && store.get(SUP_HIDE_KEY + id, '') === today;
  }
  function supPopAllowed(id) {
    if (!id || supSeen[id] || supHiddenToday(id)) return false;
    /* v3.67.24 — 예전 영구 차단(`dk.signal.supPop.seen.{id}`)은 더 이상 보지 않습니다.
     *  이제 닫으면 '오늘 하루 보지 않기'(SUP_HIDE_KEY + id = 오늘 날짜)만 남습니다. */
    return true;
  }
  /* 아직 안 띄운 서포트 중 순서상 첫 번째 — 팝업은 언제나 모금이 빨리 시작한 서포트부터 */
  function nextSupId() {
    var list = supOrdered();
    for (var i = 0; i < list.length; i++) if (supPopAllowed(list[i].id)) return list[i].id;
    return '';
  }
  function supKickerText(id) {
    var list = supOrdered(), n = list.length, at = 0;
    for (var i = 0; i < n; i++) if (list[i].id === id) { at = i + 1; break; }
    return T('sup.kickerSeq', { i: at || 1, n: n || 1 });
  }
  function renderSupPop() {
    var s = supportSrc(supActiveId);
    if (!s) return;
    var lines = $('#supPopLines'), dd = $('#supPopDday');
    if (lines) lines.innerHTML = supLinesHTML(s.id);
    /* 팝업에는 계좌·안내·참여 링크까지 — 특전은 캘린더 상세에만 (팝업이 길어지지 않게) */
    var info = $('#supPopInfo');
    if (info) info.innerHTML = supInfoHTML(s.id, { perks: false });
    if (dd) dd.textContent = ddayText(daysUntil(s.messagebook.end));
    var go = $('#supPopGo'); if (go) go.href = s.url;
    var kick = $('#supPopKicker'); if (kick) kick.textContent = supKickerText(s.id);
    var title = $('#supPopTitleText'); if (title) title.textContent = L(s.name);
    var em = $('#supPopTitleEm'); if (em) em.textContent = '(' + L(s.host) + ')';
    var sub = $('#supPopSub'); if (sub) sub.textContent = T('sup.subPop', { host: L(s.host), fund: supMd(s.fund.end) });
    var link = $('#supPosterLink'), img = $('#supPoster');
    if (link) link.href = s.poster;
    if (img && img.getAttribute('src') !== s.poster) img.src = s.poster;
    if (img) img.alt = T('sup.posterAltN', { name: L(s.name) });

    /* v3.33.0 💌 앱에서 바로 응원 남기기 — 메시지북 마감(D-0) 이후에는 버튼과 기념일 태그를 숨깁니다. */
    var cheerBox = $('#supPopCheer');
    if (cheerBox) {
      var dd = daysUntil(s.messagebook.end);
      var cheerOpen = dd != null && dd >= 0;
      cheerBox.hidden = !cheerOpen;
      if (cheerOpen) {
        var btn = $('#supCheerBtn');
        var p = player(s.player);
        if (btn) {
          btn.setAttribute('data-sup-id', s.id);
          btn.setAttribute('data-sup-player', s.player);
          btn.setAttribute('aria-label', T('sup.cheerAria', { name: p ? pName(p) : s.player }));
        }
        var note = $('#supCheerNote');
        if (note) {
          var tag = s.anniversary === 'debut'
            ? '<span class="ann debut sc-tag">' + esc(T('fc.bookDebut')) + '</span>'
            : '';
          note.innerHTML = tag + '<span>' + esc(T('sup.cheerNote', { dday: ddayText(dd) })) + '</span>';
        }
      }
    }
  }
  /* 홈 카드·캘린더에서 그 서포트를 누르면 그 서포트 단독 팝업이 바로 열립니다.
   * chain 이 true 인 건 앱 진입 안내라서, 닫을 때 다음 서포트로 이어집니다. */
  function openSupportPop(id, chain) {
    var modal = $('#supPop');
    if (!modal) return;
    var want = id || supActiveId || nextSupId() || (supOrdered()[0] || {}).id || '';
    if (!want) return;
    supActiveId = want;
    supChain = !!chain;
    renderSupPop();
    supSeen[want] = true;
    modal.hidden = false;
    document.body.classList.add('is-sheet');
    popPing(want, 'open');
    var sheet = modal.querySelector('.lg-sheet');
    if (sheet) { try { sheet.focus({ preventScroll: true }); } catch (e) {} }
  }
  /* 진입 안내로 띄운 팝업을 닫으면 오늘 안 본 다른 서포트(2/2)가 이어서 —
   * '오늘 하루 보지 않기' 한 서포트는 건너뜁니다. 홈·캘린더에서 하나만 열어 본 경우엔 그냥 닫힙니다. */
  function closeSupportPop() {
    var modal = $('#supPop');
    if (modal) modal.hidden = true;
    document.body.classList.remove('is-sheet');
    /* v3.63.4 — 한 번 닫은 서포트 안내는 이 기기에 기억해 다시 뜨지 않습니다.
     *  진입 팝업은 한 번에 하나만 — 닫을 때 다른 팝업을 이어서 띄우지 않습니다. */
    if (supActiveId) {
      /* v3.67.24 — 닫으면 '오늘 하루 보지 않기'만 남깁니다(내일 다시 안내).
       *  예전 영구 차단(SUP_SEEN_KEY)은 메시지북 모집 안내가 다시 안 뜨던 원인이라 없앴습니다. */
      try { store.set(SUP_HIDE_KEY + supActiveId, ymd(new Date())); } catch (e) {}
    }
    /* 진입 안내로 떴을 때만 '오늘 진입 팝업 닫음' — 홈·캘린더에서 직접 열어 본 경우는
     * 나중에 진입 팝업(투표·업데이트 안내)을 볼 기회를 남겨 둡니다. */
    var chain = supChain;
    supActiveId = '';
    supChain = false;
    /* v3.67.24 — 진입 안내로 떴을 때만 다음 순서(투표 팝업)가 이어서 뜹니다. */
    if (chain) entryChain('vote', 700);
  }
  function hideSupportPopToday() {
    if (supActiveId) {
      store.set(SUP_HIDE_KEY + supActiveId, ymd(new Date()));
      popPing(supActiveId, 'hide');
    }
    closeSupportPop();
  }
  /* 아직 안 띄운 서포트를 차례대로 띄웁니다 (진입 안내에서는 이게 투표 팝업보다 먼저). */
  function queueSupportPop(delay) {
    if (!nextSupId()) return;
    setTimeout(function () {
      if (document.hidden) return;
      var vote = $('#votePop');
      if (vote && !vote.hidden) return;      /* 투표 팝업이 열려 있으면 그게 닫힐 때 이어서 */
      var sup = $('#supPop');
      if (sup && !sup.hidden) return;
      var next = nextSupId();
      if (!next) return;
      openSupportPop(next, true);
    }, delay || 400);
  }

  /* ---------- 인앱 유튜브 플레이어 (찜 목록 연속 재생 · 다음 영상 · MY LIST) ---------- */
  var vpLastFocus = null;
  var vp = { kind: 'video', id: '', title: '', queue: [], index: 0 };

  function vpSrc(kind, id) {
    var base = kind === 'list'
      ? 'https://www.youtube.com/embed/videoseries?list=' + encodeURIComponent(id) + '&'
      : 'https://www.youtube.com/embed/' + encodeURIComponent(id) + '?';
    var origin = '';
    try {
      if (location.origin && location.origin.indexOf('http') === 0) origin = '&origin=' + encodeURIComponent(location.origin);
    } catch (e) {}
    return base + 'autoplay=1&rel=0&playsinline=1&modestbranding=1&enablejsapi=1' + origin;
  }

  function vpCurrent() {
    return vp.queue.length ? vp.queue[vp.index] : null;
  }
  function vpCurrentId() {
    var cur = vpCurrent();
    return cur ? cur.v.id : (vp.kind === 'video' ? vp.id : '');
  }
  function vpCurrentTitle() {
    var cur = vpCurrent();
    return cur ? (L(cur.v.point) || L(cur.v.match)) : vp.title;
  }

  function openPlayer(kind, id, title, entries, index) {
    var modal = $('#vpModal');
    if (!modal || !id) return;
    vpLastFocus = document.activeElement;
    vp = { kind: kind, id: id, title: title || '', queue: [], index: 0 };
    if (kind === 'video' && Array.isArray(entries) && entries.length) {
      var at = typeof index === 'number' ? index : -1;
      if (at < 0) {
        for (var i = 0; i < entries.length; i++) {
          if (entries[i] && entries[i].v && entries[i].v.id === id) { at = i; break; }
        }
      }
      if (at > -1) { vp.queue = entries.slice(); vp.index = at; }
    }
    modal.hidden = false;
    document.body.classList.add('vp-locked');
    playCurrent();
    var close = $('#vpClose');
    if (close) { try { close.focus(); } catch (e) {} }
  }

  /* 대기열의 현재 영상을 틀고 플레이어 주변(제목·다음·MY LIST)을 다시 그립니다. */
  function playCurrent() {
    var frame = $('#vpFrame');
    if (frame) {
      if (vp.kind === 'list') {
        frame.title = vp.title || T('video.playerTitle');
        frame.src = vpSrc('list', vp.id);
      } else {
        var id = vpCurrentId();
        frame.title = vpCurrentTitle() || T('video.playerTitle');
        frame.src = id ? vpSrc('video', id) : 'about:blank';
      }
    }
    renderPlayerChrome();
  }

  function vpMove(delta) {
    if (!vp.queue.length) return;
    var i = vp.index + delta;
    if (i < 0 || i >= vp.queue.length) return;
    vp.index = i;
    playCurrent();
  }

  /* 찜 목록 전체를 대기열로 (현재 영상이 찜 안에 있으면 그 자리부터) */
  function playQueueFrom(entries, id) {
    if (!entries || !entries.length) return;
    var at = 0;
    for (var i = 0; i < entries.length; i++) if (entries[i].v.id === id) { at = i; break; }
    openPlayer('video', entries[at].v.id, '', entries, at);
  }

  function renderPlayerChrome() {
    var cur = vpCurrent();
    var id = vpCurrentId();
    var mode = $('#vpModeText');
    if (mode) {
      mode.textContent = T(vp.queue.length ? 'video.playing' : (vp.kind === 'list' ? 'video.playlistMode' : 'video.videoMode'));
    }
    var pos = $('#vpPos');
    if (pos) {
      pos.hidden = !vp.queue.length;
      pos.textContent = vp.queue.length ? ((vp.index + 1) + ' / ' + vp.queue.length) : '';
    }
    var head = $('#vpTitle');
    if (head) head.textContent = vpCurrentTitle() || '';

    var meta = $('#vpMeta');
    var tags = $('#vpTags');
    if (!cur) {
      if (meta) meta.textContent = vp.kind === 'list' ? T('video.playlistMode') : '';
      if (tags) tags.innerHTML = '';
    } else {
      var v = cur.v;
      if (meta) {
        meta.textContent = [whoText(cur), v.channel, v.year].filter(Boolean).join(' · ');
      }
      if (tags) {
        tags.innerHTML =
          '<span class="vc-cat vc-cat-' + esc(videoCat(cur)) + '">' + esc(catText(videoCat(cur))) + '</span>' +
          videoChamps(cur).map(function (key) { return '<span class="vc-tag is-champ">' + esc(tagText(key)) + '</span>'; }).join('') +
          (v.team ? '<span class="vc-team' + (v.team === 'DK' ? ' is-now' : '') + '">' + esc(v.team) + '</span>' : '') +
          '<span class="vc-yr">' + esc(v.year) + '</span>' +
          (isFav(v.id) && favs.length > 1
            ? '<button class="vc-tag vp-use-queue" type="button" id="vpUseQueue" style="font-family:inherit;cursor:pointer">' +
              esc(T('video.myList')) + ' ▶</button>' : '');
      }
    }

    var star = $('#vpStar');
    var on = isFav(id);
    if (star) {
      star.classList.toggle('is-on', on);
      star.setAttribute('aria-pressed', on ? 'true' : 'false');
      star.textContent = T(on ? 'video.favDone' : 'video.favAdd');
      star.hidden = !id;
    }

    var open = $('#vpOpen');
    if (open) {
      open.href = vp.kind === 'list'
        ? ('https://www.youtube.com/playlist?list=' + encodeURIComponent(vp.id))
        : ytWatch(id || vp.id);
    }

    /* 다음 영상 미리보기 */
    var nextBox = $('#vpNext');
    if (nextBox) {
      var next = vp.queue.length && vp.index + 1 < vp.queue.length ? vp.queue[vp.index + 1] : null;
      var showNext = !!vp.queue.length;
      nextBox.hidden = !showNext;
      if (showNext) {
        var nt = $('#vpNextThumb'), ntB = $('#vpNextTitle'), ntM = $('#vpNextMeta'), nBtn = $('#vpNextBtn');
        if (next) {
          if (nt) { nt.src = ytThumb(next.v.id); nt.parentNode.hidden = false; }
          if (ntB) ntB.textContent = L(next.v.point) || L(next.v.match);
          if (ntM) ntM.textContent = [whoText(next), next.v.len].filter(Boolean).join(' · ');
          if (nBtn) nBtn.hidden = false;
        } else {
          if (nt) { nt.parentNode.hidden = true; nt.removeAttribute('src'); }
          if (ntB) ntB.textContent = T('video.lastOne');
          if (ntM) ntM.textContent = (vp.index + 1) + ' / ' + vp.queue.length;
          if (nBtn) nBtn.hidden = true;
        }
      }
    }

    /* MY LIST · 찜 목록 */
    var qBox = $('#vpQueue');
    var qList = $('#vpQueueList');
    var qCount = $('#vpQueueCount');
    var list = favEntries();
    if (qBox) qBox.hidden = list.length === 0;
    if (qCount) qCount.textContent = list.length ? T('video.count', { n: list.length }) : '';
    if (qList) {
      qList.innerHTML = list.map(function (e, i) {
        var now = e.v.id === id;
        return '<li><button class="vp-qitem' + (now ? ' is-now' : '') + '" type="button" data-queue-play="' + esc(e.v.id) + '"' +
            ' aria-current="' + (now ? 'true' : 'false') + '">' +
          '<span class="vp-qn">' + (i + 1) + '</span>' +
          '<span class="vp-qthumb"><img loading="lazy" src="' + ytThumb(e.v.id) + '" alt=""></span>' +
          '<span class="vp-qbody"><b>' + esc(L(e.v.point) || L(e.v.match)) + '</b>' +
            '<span>' + esc([whoText(e), videoChamps(e).map(tagText).join(' · '), e.v.team].filter(Boolean).join(' · ')) + '</span></span>' +
          '<span class="vp-qend">' + (now
            ? '<span class="vp-qlive" aria-hidden="true"><i></i><i></i><i></i></span>'
            : '<span class="vp-qstar" aria-hidden="true">★</span>') +
            '<span class="vp-qlen">' + esc(e.v.len) + '</span></span>' +
        '</button></li>';
      }).join('');
    }
    var note = $('#vpNote');
    if (note) note.textContent = T('video.embedNote');
  }

  /* 닫을 때 iframe src 를 비워 소리가 이어지지 않게 합니다. */
  function closePlayer() {
    var modal = $('#vpModal');
    if (!modal || modal.hidden) return;
    var frame = $('#vpFrame');
    if (frame) frame.src = 'about:blank';
    modal.hidden = true;
    document.body.classList.remove('vp-locked');
    vp = { kind: 'video', id: '', title: '', queue: [], index: 0 };
    if (vpLastFocus && vpLastFocus.focus) { try { vpLastFocus.focus(); } catch (e) {} }
    vpLastFocus = null;
  }

  /* YouTube iframe 이 보내는 "재생 끝" 신호로 다음 영상을 자동 재생합니다. */
  (function watchVpEnd() {
    window.addEventListener('message', function (ev) {
      var host = '';
      try { host = new URL(ev.origin).hostname; } catch (e) { return; }
      if (!/(^|\.)youtube(-nocookie)?\.com$/.test(host)) return;
      var data = ev.data;
      try { if (typeof data === 'string') data = JSON.parse(data); } catch (e) { return; }
      if (!data || data.event !== 'infoDelivery' || !data.info) return;
      if (Number(data.info.playerState) === 0) vpMove(1);
    });
    var frame = $('#vpFrame');
    if (frame) {
      frame.addEventListener('load', function () {
        try {
          frame.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*');
        } catch (e) {}
      });
    }
  })();

  /* ---------- 디플러스 기아 공식 유튜브 최신 영상 (/api/dk-youtube) ---------- */
  function dkDate(iso) {
    var d = new Date(iso);
    if (!iso || isNaN(d.getTime())) return '';
    var y = d.getFullYear(), mo = d.getMonth() + 1, da = d.getDate();
    if (lang() === 'en') return window.I18N.shortDate(d) + ', ' + y;
    if (lang() === 'ja' || lang() === 'zh' || lang() === 'tw') return y + '年' + mo + '月' + da + '日';
    return y + '. ' + mo + '. ' + da + '.';
  }

  function compactViews(n) {
    var v = Number(n) || 0;
    if (lang() === 'ko' || lang() === 'ja') {
      if (v >= 10000) return (Math.round(v / 1000) / 10) + (lang() === 'ko' ? '만' : '万');
    } else if (v >= 1000000) {
      return (Math.round(v / 100000) / 10) + 'M';
    } else if (v >= 1000) {
      return (Math.round(v / 100) / 10) + 'K';
    }
    return String(v);
  }

  function renderDkYoutube() {
    var host = $('#dkYtGrid');
    if (!host) return;
    var data = LIVE.dkYt;
    var note = $('#dkYtNote');
    var count = $('#dkYtCount');
    var list = data && Array.isArray(data.videos) ? data.videos : [];

    if (!list.length) {
      var msg = (LIVE.offline || !canUseApi() || (data && data.ok === false)) ? 'video.dkFallback' : 'video.dkEmpty';
      host.innerHTML = '<p class="dy-empty">' + esc(T(msg)) + '</p>';
      if (count) count.textContent = '';
      if (note) note.textContent = '';
      return;
    }

    host.innerHTML = list.slice(0, 10).map(function (v) {
      return '<button class="dy-item" type="button" data-play="' + esc(v.id) + '" data-title="' + esc(v.title) + '"' +
          ' aria-label="' + esc(v.title) + '">' +
        '<span class="dy-thumb"><img loading="lazy" src="' + esc(v.thumb) + '" alt="" width="320" height="180">' +
          '<i class="dy-play" aria-hidden="true">▶</i></span>' +
        '<b class="dy-title">' + esc(v.title) + '</b>' +
        '<span class="dy-meta"><span class="dy-date">' + esc(dkDate(v.published)) + '</span>' +
          (v.views ? '<span class="dy-views">' + esc(T('video.dkViews', { n: compactViews(v.views) })) + '</span>' : '') + '</span>' +
      '</button>';
    }).join('');

    if (count) count.textContent = T('video.count', { n: Math.min(list.length, 10) });
    if (note) {
      if (data.stale || data.source === 'snapshot') note.textContent = T('video.dkFallback');
      else if (data.fetchedAt) note.textContent = T('video.dkNote', { time: window.I18N.stamp(new Date(data.fetchedAt)) });
      else note.textContent = '';
    }
  }

  /* 최근 공식 경기 다시보기: /api/official recent + 풀영상 VOD·하이라이트 */
  function renderVideoVod() {
    var host = $('#videoVodList');
    if (!host) return;
    var data = LIVE.official;
    var rows = data && data.ok && Array.isArray(data.recent) ? data.recent : [];
    var note = $('#videoVodNote');
    var hint = $('#videoVodHint');

    if (!rows.length) {
      /* 서버 연결 전: 저장해 둔 2026 월즈 여정에 유튜브 검색 링크만 붙입니다. */
      host.innerHTML = DK_PATH.map(function (g) {
        var q = [T('video.worldsQuery'), 'DK vs ' + g.opp, L(g.date), T('video.highlight')].join(' ');
        return '<li class="path-row has-vid">' +
          '<div class="p-line">' +
            '<span class="p-round">' + L(g.round) + '</span>' +
            '<span class="p-teams">DK <b class="' + (g.win ? 'w' : 'l') + '">' + esc(g.score) + '</b> ' + esc(g.opp) + '</span>' +
            '<span class="p-res ' + (g.win ? 'w' : 'l') + '">' + (g.win ? T('result.win') : T('result.lose')) + ' · ' + L(g.date) + '</span>' +
          '</div>' +
          '<div class="p-vid"><a class="vid-chip is-hl" href="' + ytSearch(q) + '" target="_blank" rel="noopener">' + T('video.highlight') + ' ↗</a></div>' +
        '</li>';
      }).join('');
      if (note) note.textContent = T('video.vodFallbackNote');
      if (hint) hint.hidden = true;
      return;
    }

    host.innerHTML = rows.slice(0, 6).map(function (g) {
      var opp = g.opponent || {};
      var win = g.win === true ? 'w' : (g.win === false ? 'l' : '');
      var res = g.win === true ? T('result.win') : (g.win === false ? T('result.lose') : '');
      return '<li class="path-row has-vid">' +
        '<div class="p-line">' +
          '<span class="p-round">' + esc(blockText(g.block) || leagueName(g.league) || '') + '</span>' +
          '<span class="p-teams">DK <b class="' + win + '">' + esc(g.score || '-') + '</b> ' + esc(opp.code || opp.name || '') + '</span>' +
          '<span class="p-res ' + win + '">' + (res ? res + ' · ' : '') + esc(eventDate(g)) + '</span>' +
        '</div>' +
        '<div class="p-vid">' + matchVideosHTML(g) + '</div>' +
      '</li>';
    }).join('');
    if (note) {
      note.textContent = T('video.vodNote', { time: data.fetchedAt ? clockOf(new Date(data.fetchedAt)) : '?' });
    }
    if (hint) {
      hint.hidden = false;
      hint.textContent = T('video.searchNote');
    }
  }

  /* ---------- 선수 개인 유튜브(쇼튜브) — /api/dk-youtube 의 players ----------
   * api/_lib/showtube.js CHANNELS 에 채널을 추가하면 이 카드에 그대로 늘어납니다. */
  function renderShowtube() {
    var host = $('#showtubeWrap');
    if (!host) return;
    var count = $('#showtubeCount');
    var open = $('#showtubeOpen');
    var list = showtubeChannels();
    if (!list.length) {
      var msg = (LIVE.offline || !canUseApi()) ? T('showtube.empty') : T('showtube.empty');
      host.innerHTML = '<div class="dy-grid"><p class="dy-empty">' + esc(msg) + '</p></div>';
      if (count) count.textContent = '';
      return;
    }
    if (open) open.href = list[0].url || open.href;
    var total = 0;
    list.forEach(function (ch) { total += ch.videos.length; });
    if (count) count.textContent = T('showtube.count', { n: total });
    host.innerHTML = list.map(function (ch) {
      var head = list.length > 1
        ? '<div class="st-chan"><b>' + esc(ch.label || '') + ' · ' + esc(ch.nameKo || '') + '</b>' +
            (ch.subscribers ? '<span>' + esc(T('showtube.subs', { n: ch.subscribers })) + '</span>' : '') +
            '<a href="' + esc(ch.url) + '" target="_blank" rel="noopener">' + esc(T('showtube.open')) + ' ↗</a></div>'
        : '';
      var items = ch.videos.map(function (v) {
        return '<button class="dy-item" type="button" data-play="' + esc(v.id) + '" data-title="' + esc(v.title) + '"' +
            ' aria-label="' + esc(v.title) + '">' +
          '<span class="dy-thumb"><img loading="lazy" src="' + esc(v.thumb) + '" alt="" width="320" height="180">' +
            '<i class="dy-play" aria-hidden="true">▶</i></span>' +
          '<b class="dy-title">' + esc(v.title) + '</b>' +
          '<span class="dy-meta"><span class="dy-date">' + esc(dkDate(v.published)) + '</span>' +
            (v.views ? '<span class="dy-views">' + esc(T('video.dkViews', { n: compactViews(v.views) })) + '</span>' : '') +
            (isNewUpload(v.published, 3) ? '<span class="dy-new">' + esc(T('showtube.new')) + '</span>' : '') + '</span>' +
        '</button>';
      }).join('');
      return head + '<div class="dy-grid">' + (items || '<p class="dy-empty">' + esc(T('showtube.empty')) + '</p>') + '</div>';
    }).join('');
  }

  /* ---------- 영상 탭 4개 전환줄 (v3.29.0): 생중계 · 공식 유튜브 · 아카이브 · 팬튜브 ----------
   * 예전에는 한 화면에 세로로 이어 붙였는데, 생중계/공식 유튜브/아카이브/팬튜브 네 덩어리로 나눠
   * 누른 탭의 내용만 보여 줍니다. 고른 탭은 이 기기에 저장합니다. */
  var VIDEO_VIEW_KEY = 'dk.signal.videoView';
  var VIDEO_VIEWS = { live: 'videoPaneLive', official: 'videoPaneOfficial', archive: 'videoPaneArchive', fans: 'videoPaneFan', replay: 'videoPaneReplay' };
  function videoViewName(v) { return VIDEO_VIEWS[v] ? v : 'live'; }
  state.videoView = videoViewName(store.get(VIDEO_VIEW_KEY, 'live'));

  function renderVideoView() {
    var view = videoViewName(state.videoView);
    $$('[data-video-view]').forEach(function (btn) {
      var on = btn.getAttribute('data-video-view') === view;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-selected', String(on));
    });
    Object.keys(VIDEO_VIEWS).forEach(function (k) {
      var pane = $('#' + VIDEO_VIEWS[k]);
      if (pane) pane.hidden = k !== view;
    });
  }

  function setVideoView(v) {
    state.videoView = videoViewName(v);
    store.set(VIDEO_VIEW_KEY, state.videoView);
    renderVideoView();
    if (state.videoView === 'fans') renderFanTube();
    /* v3.66.0 — 📺 리플레이 칸: 처음 열 때 서버 색인을 한 번 받아 그립니다 */
    if (state.videoView === 'replay') { renderReplayPane(); loadReplays(false); }
    /* 긴 아카이브를 보다가 탭을 바꾸면 전환줄이 화면 밖에 있으니 다시 올려 줍니다 */
    var sw = $('#videoViews');
    if (sw) {
      var top = sw.getBoundingClientRect().top;
      if (top < -4) {
        var y = Math.max(0, top + window.scrollY - 8);
        try { window.scrollTo({ top: y, behavior: 'auto' }); } catch (e) { window.scrollTo(0, y); }
      }
    }
  }

  /* ---------- 팬튜브 · 팬 추천 채널 DK Insight ----------
   * 운영자 허락 조건(2026-12-04): 채널명은 'DK Insight' 로만 표기, 영상은 내려받지 않고 원본 유튜브 링크로 연결.
   * 그래서 인앱 재생·임베드 없이 카드 전체가 youtube.com/watch?v=… 새 창 링크입니다. */
  function renderFanTube() {
    var chan = $('#fanChannel');
    var grid = $('#fanGrid');
    if (!chan || !grid || typeof DK_INSIGHT === 'undefined') return;
    var d = DK_INSIGHT;
    var subs = d.subscribers >= 1000
      ? (Math.round(d.subscribers / 100) / 10) + (lang() === 'ko' ? '천' : (lang() === 'ja' ? '千' : 'K'))
      : String(d.subscribers);

    chan.innerHTML = '<a class="fan-chan" href="' + esc(d.url) + '" target="_blank" rel="noopener noreferrer">' +
      '<span class="fan-av"><img src="' + esc(d.avatar) + '" alt="" width="52" height="52"' +
        ' onerror="this.style.display=\'none\'"><i aria-hidden="true">DK</i></span>' +
      '<span class="fan-id">' +
        '<b>DK Insight</b>' +
        '<span class="fan-handle">' + esc(d.handle) + '</span>' +
        '<span class="fan-tag">' + esc(T('video.fanTagline')) + '</span>' +
        '<span class="fan-meta">' + esc(T('video.fanStats', { subs: subs, n: d.videoCount })) + '</span>' +
      '</span>' +
      '<span class="fan-open">' + esc(T('video.fanOpen')) + '</span>' +
    '</a>';

    grid.innerHTML = d.picks.map(function (v) {
      var url = 'https://www.youtube.com/watch?v=' + encodeURIComponent(v.id);
      return '<a class="fan-item' + (v.feat ? ' is-feat' : '') + '" href="' + url + '"' +
          ' target="_blank" rel="noopener noreferrer"' +
          ' aria-label="' + esc(v.title + ' · YouTube') + '">' +
        '<span class="fan-thumb"><img loading="lazy" src="https://i.ytimg.com/vi/' + esc(v.id) + '/hqdefault.jpg"' +
          ' alt="" width="480" height="360"><i class="fan-play" aria-hidden="true">▶</i>' +
          '<em class="fan-yt">YouTube ↗</em></span>' +
        '<span class="fan-body"><b class="fan-tt">' + esc(v.title) + '</b>' +
          '<span class="fan-meta">' + esc(dkDate(v.published)) +
            (v.views ? ' · ' + esc(T('video.dkViews', { n: compactViews(v.views) })) : '') + '</span></span>' +
      '</a>';
    }).join('');
  }

  function renderVideoPanel() {
    renderVideoView();
    renderFanTube();
    renderReplayPane();
    /* v3.67.7 — 수아 님 제보(12-15): 기기에 '영상 › 리플레이'가 저장된 채로 앱을 새로 열면
     * renderReplayPane() 만 돌아 REPLAYS.data 가 null 인 빈 칸으로 남았습니다.
     * 그 화면이면 색인을 한 번 받아 옵니다. (loadReplays 안에 busy·data·캐시 가드가 있어
     *  여러 번 불려도 요청이 겹치지 않고, 실패해도 다시 부르지 않도록 data 가 있을 때만 건너뜁니다.) */
    if (videoViewName(state.videoView) === 'replay' && !REPLAYS.data) loadReplays(false);
    var more = $('#videoMore');
    if (more) more.href = CHANNELS.dkYoutube;
    var search = $('#videoSearch');
    if (search && search.value !== state.videoQuery) search.value = state.videoQuery;
    renderLiveHero();
    renderVideoChannels();
    renderVideoStations();
    renderDkYoutube();
    renderShowtube();
    renderPlaylists();
    renderVideoChamps();
    renderVideoCats();
    renderVideoFilters();
    renderMineRow();
    renderVideoList();
    renderVideoVod();
    var hint = $('#videoArchiveHint');
    if (hint) hint.textContent = T('video.archiveHint');
    var note = $('#vpNote');
    if (note) note.textContent = T('video.embedNote');
    var close = $('#vpClose');
    if (close) close.setAttribute('aria-label', T('video.close'));
    if (!$('#vpModal').hidden) renderPlayerChrome();
  }

  /* ---------- 한 줄 응원 ---------- */
  function getCheers() {
    try {
      var raw = localStorage.getItem(CHEER_KEY + state.player);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) { return []; }
  }
  function setCheers(list) {
    store.set(CHEER_KEY + state.player, JSON.stringify(list.slice(0, 5)));
  }
  function renderCheer() {
    var p = current();
    var input = $('#cheerInput');
    if (input) input.placeholder = T('cheer.placeholder', { name: pName(p) });
    var list = getCheers();
    var host = $('#cheerList');
    var empty = $('#cheerEmpty');
    var count = $('#cheerCount');
    if (count) {
      count.textContent = lang() === 'en'
        ? (list.length === 1 ? '1 line' : list.length + ' lines')
        : T('cheer.count', { n: list.length });
    }
    if (empty) {
      empty.hidden = list.length > 0;
      empty.textContent = T('cheer.empty');
    }
    if (!host) return;
    host.innerHTML = '';
    list.forEach(function (ch, i) {
      var li = document.createElement('li');
      li.className = 'cheer-item';
      var b = document.createElement('span');
      b.className = 'cb';
      b.textContent = pAvatar(p);
      var txt = document.createElement('span');
      txt.className = 'ct';
      txt.textContent = ch.text;
      var when = document.createElement('span');
      when.className = 'cd';
      when.textContent = relTime(ch.t || Date.now());
      var del = document.createElement('button');
      del.className = 'cx';
      del.type = 'button';
      del.setAttribute('data-cheer', String(i));
      del.setAttribute('aria-label', T('cheer.delete'));
      del.textContent = '×';
      li.appendChild(b); li.appendChild(txt); li.appendChild(when); li.appendChild(del);
      host.appendChild(li);
    });
  }
  function addCheer(text) {
    var list = getCheers();
    list.unshift({ t: Date.now(), text: text });
    setCheers(list);
    renderCheer();
  }

  /* ---------- 알림 설정 ---------- */
  /* v3.58.0 — 스포일러 방지를 켠 직후: "홈에도 결과가 보여요 [스코어보드 숨기기]" 선택형 한 줄.
   *  강제로 숨기지 않고, 누를 때만 홈 스코어보드 박스를 끕니다(홈 편집과 같은 hidden 목록). */
  function spoilerToast() {
    var el = document.getElementById('appToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'appToast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.innerHTML = '<span class="ts-msg">' + esc(T('sp.toastTitle')) + '</span>' +
      '<button class="ts-act" type="button" data-sp-hide-score>' + esc(T('sp.toastAction')) + '</button>';
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show', 'has-act');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show', 'has-act'); }, 7000);
  }
  function hideScoreCard() {
    var el = document.getElementById('appToast');
    if (el) el.classList.remove('show', 'has-act');
    if (homeOn('score')) {
      homeCfg.hidden = homeCfg.hidden.concat(['score']);
      saveHomeCfg(homeCfg);
      renderHomeCards();
      renderHomeHiddenLine();
    }
    toast(T('sp.hiddenToast'));
  }
  function renderNotify() {
    var host = $('#soloNotifyList');
    if (host) {
      host.innerHTML = PLAYERS.map(function (p) {
        var t = tally(recent(p, 5));
        var push = isPushOn(p.key);
        var card = isCardOn(p.key);
        return '<li class="nr" data-nr="' + p.key + '">' +
          '<span class="nr-av">' + pAvatar(p) + '</span>' +
          '<span class="nr-text"><b>' + pName(p) + '<em>' + p.pos + '</em></b><span>' + T('notify.soloRow', { w: t.w, l: t.l }) + '</span></span>' +
          '<span class="nr-sw">' +
            '<button class="toggle sm" type="button" data-push-toggle="' + p.key + '" role="switch" aria-checked="' + push + '"' +
              ' aria-label="' + T(push ? 'notify.pushToggleOn' : 'notify.pushToggleOff', { name: pName(p) }) + '"><span></span></button>' +
            '<i>🔔 ' + esc(T('notify.pushChip')) + '</i>' +
          '</span>' +
          '<span class="nr-sw">' +
            '<button class="toggle sm" type="button" data-card-toggle="' + p.key + '" role="switch" aria-checked="' + card + '"' +
              ' aria-label="' + T(card ? 'notify.cardToggleOn' : 'notify.cardToggleOff', { name: pName(p) }) + '"><span></span></button>' +
            '<i>🃏 ' + esc(T('notify.cardChip')) + '</i>' +
          '</span>' +
        '</li>';
      }).join('');
    }
    $$('[data-official-toggle]').forEach(function (btn) {
      btn.setAttribute('aria-checked', String(officialOn));
      btn.setAttribute('aria-label', T(officialOn ? 'notify.officialToggleOn' : 'notify.officialToggleOff'));
    });
    /* v3.58.0 🙈 스포일러 방지 — 스위치·안내·두 결과 줄 */
    $$('[data-spoiler-toggle]').forEach(function (btn) {
      btn.setAttribute('aria-checked', String(spoilerOn));
      btn.classList.toggle('is-on', spoilerOn);
    });
    var spNote = $('#spNote');
    if (spNote) spNote.textContent = T(spoilerOn ? 'sp.onNote' : 'sp.offNote');
    var sugg = $('#spSugg');
    if (sugg) sugg.hidden = !(spoilerOn && homeOn('score'));
    var spRows = $('#spRows');
    if (spRows) {
      var state = T(spoilerOn ? 'sp.held' : 'sp.live');
      spRows.innerHTML = ['sp.rowSolo', 'sp.rowOfficial'].map(function (k) {
        return '<span class="sp-row' + (spoilerOn ? ' is-held' : '') + '"><span class="sp-dot" aria-hidden="true"></span>' +
          esc(T(k)) + '<em>' + esc(state) + '</em></span>';
      }).join('');
    }
    $$('[data-live-toggle]').forEach(function (btn) {
      btn.setAttribute('aria-checked', String(liveAlerts));
      btn.setAttribute('aria-label', T(liveAlerts ? 'notify.liveToggleOn' : 'notify.liveToggleOff'));
    });
    $$('[data-notice-toggle]').forEach(function (btn) {
      btn.setAttribute('aria-checked', String(noticeAlerts));
      btn.setAttribute('aria-label', T(noticeAlerts ? 'notify.noticeToggleOn' : 'notify.noticeToggleOff'));
    });
    var sum = $('#notifySummary');
    if (sum) {
      var n = PLAYERS.filter(function (p) { return isPushOn(p.key); }).length + (officialOn ? 1 : 0) + (liveAlerts ? 1 : 0) + (noticeAlerts ? 1 : 0);
      sum.textContent = n ? T('notify.summaryOn', { n: n }) : T('notify.summaryOff');
    }
    setNote('');
    /* v3.67.28 — 알림 설정 시트를 열어 둔 채 언어·설정이 바뀌면 서버 명단 박스 문구도 다시 그립니다(마지막 응답 기준 · 요청 없음) */
    if (typeof alertSheetOpen === 'function' && alertSheetOpen()) renderPushDiag();
  }

  function notifyStatusText() {
    /* v3.67.21 — 예전엔 MY PICK 한 명(current())만 봐서 5명 모두 켜져 있어도 '{한 명} 솔랭'만 떴습니다.
     * 이제 실제로 푸시가 켜진 선수를 모두 세어 5명이면 '5인 솔랭', 1~4명이면 '도란·쇼메이커 솔랭'으로 적습니다. */
    var on = PLAYERS.filter(function (p) { return isPushOn(p.key); });
    if (on.length) {
      var all = on.length === PLAYERS.length;
      var names = on.map(pName).join('·');
      var both = all ? T('notify.statusAllBoth') : T('notify.statusBoth', { name: names });
      var solo = all ? T('notify.statusAllSolo') : T('notify.statusSolo', { name: names });
      if (officialOn && liveAlerts) return both + ' · ' + T('notify.statusLive');
      if (officialOn || liveAlerts) return both;
      return solo;
    }
    if (officialOn) return T('notify.statusOfficial');
    if (liveAlerts) return T('notify.statusLive');
    return T('notify.statusNone');
  }

  /* ---------- 솔로랭크 카드 ---------- */
  function metaText(p) {
    /* v3.40.0 — KR 계정 통합 목록이 있으면 '최근 N경기'도 그 목록 전체(최대 10판) 기준입니다.
     * v3.67.43 — 칼바람 판이 섞여도 티어·승패 집계는 솔로랭크 판만 셉니다. */
    var r = (p.riotMatches && p.riotMatches.length)
      ? p.riotMatches.filter(function (m) { return siModeOf(m) === 'solo'; }).slice(0, 10)
      : recent(p, 5);
    var t = tally(r);
    var src = LIVE.soloSource === 'riot' ? T('solo.srcRiot') : T('solo.srcSnapshot');
    /* 계정 이름은 '계정' 줄의 칩이 보여 주므로 여기선 티어·전적으로 시작합니다. */
    var a = acctNow(p);
    /* v3.39.0 — 서버가 준 계정 행의 tier 는 한국어('마스터')뿐이라 화면 언어로 바꿉니다.
     * 계정 병합(mergeSolo)이 tierKey 를 옮기지 않으므로, 지금 쓰는 계정이면 선수 값으로 보충합니다. */
    var tierSrc = a ? {
      tier: a.tier, lp: a.lp, lpValue: a.lpValue,
      tierKey: a.tierKey || ((a.now || a.live) ? p.tierKey : ''),
      tierRank: a.tierRank || ((a.now || a.live) ? p.tierRank : '')
    } : null;
    var tier = tierSrc
      ? [tierText(tierSrc), (tierSrc.lpValue != null ? tierSrc.lpValue + ' LP' : (tierSrc.lp && tierSrc.lp !== '-' ? tierSrc.lp : ''))].filter(Boolean).join(' ')
      : '';
    if (tier) {
      return T('solo.metaAcct', {
        tier: tier, n: r.length, w: t.w, l: t.l,
        stamp: window.I18N.stamp(state.checked), src: src
      });
    }
    return T('solo.meta', {
      riotId: p.riotId, n: r.length, w: t.w, l: t.l,
      stamp: window.I18N.stamp(state.checked), src: src
    });
  }

  function tierHTML(p) {
    return '<span class="tier-chip"><span class="tier-dot"></span>' + tierText(p) + '<span class="tc-sep">·</span>' + lpText(p) + '</span>' +
      '<span class="tier-meta">' + recordText(p) + '</span>';
  }

  function tableHTML(p, filter) {
    var rows = p.matches.filter(function (m) {
      return filter === 'all' || (filter === 'win' ? m.win : !m.win);
    });
    if (!rows.length) return '<p class="empty">' + T('solo.empty') + '</p>';
    var body = rows.map(function (m) {
      /* 홈의 전적 행을 누르면 경기로그의 그 판 상세로 이어집니다. */
      var go = m.matchId ? ' class="is-go" data-si-open="' + esc(m.matchId) + '" data-si-player="' + esc(p.key) + '"' : '';
      return '<tr' + go + '>' +
        '<td class="c-when">' + matchDate(m.d) + ' ' + m.t + (m.srv ? '<span class="srv">' + m.srv + '</span>' : '') + '</td>' +
        '<td class="c-champ">' + champText(m.champ) + matchTagsHTML(m.matchId) + '</td>' +
        '<td class="c-role">' + roleText(m.role) + '</td>' +
        '<td class="c-res"><span class="badge ' + (m.win ? 'win' : 'lose') + '">' + T(m.win ? 'result.win' : 'result.lose') + '</span></td>' +
        '<td class="c-kda">' + m.kda + (m.perfect ? '<span class="perfect" title="' + T('solo.perfect') + '">P</span>' : '') + '</td>' +
        '<td class="c-dur">' + m.dur + '</td>' +
      '</tr>';
    }).join('');
    return '<table class="matches"><thead><tr>' +
      '<th class="c-when">' + T('solo.thWhen') + '</th><th class="c-champ">' + T('solo.thChamp') + '</th><th class="c-role">' + T('solo.thRole') + '</th>' +
      '<th class="c-res">' + T('solo.thResult') + '</th><th class="c-kda">' + T('solo.thKda') + '</th><th class="c-dur">' + T('solo.thDur') + '</th>' +
      '</tr></thead><tbody>' + body + '</tbody></table>';
  }

  function renderSolo() {
    var p = current();
    var moreLabel = p.key === 'delight' ? T('solo.moreUgg') : T('solo.moreOpgg');
    /* 홈의 솔로랭크 카드는 v3.16 에서 뺐습니다 — 경기로그 탭 카드만 갱신합니다. */
    if ($('#soloMeta')) $('#soloMeta').textContent = metaText(p);
    if ($('#tierRow')) $('#tierRow').innerHTML = tierHTML(p);
    if ($('#soloTable')) $('#soloTable').innerHTML = tableHTML(p, 'all');
    if ($('#soloOpgg')) { $('#soloOpgg').textContent = p.statsLabel; $('#soloOpgg').href = p.opgg; }
    if ($('#soloMore')) { $('#soloMore').href = p.opgg; $('#soloMore').textContent = moreLabel; }
    if ($('#soloNoteFeed')) $('#soloNoteFeed').textContent = L(p.note) || '';

    var links = $('#soloLinks');
    if (links) links.innerHTML = streamLinksHTML(p);

    var meta2 = $('#soloMeta2');
    if (meta2) {
      meta2.textContent = metaText(p);
      renderAcctRow(p);
      renderSoloInline();
      $('#soloOpgg2').textContent = p.statsLabel;
      $('#soloOpgg2').href = p.opgg;
      $('#soloMore2').href = p.opgg;
      $('#soloMore2').textContent = moreLabel;
      $('#soloNote').textContent = L(p.note) || '';
      $('#soloPanelMeta').textContent = T('solo.panelMetaMerged', { name: pName(p), c: mergedAcctCount(p), n: siRows().length });
      if ($('#soloScope')) $('#soloScope').textContent = T('solo.scopeNote');
    }
    var title = $('#soloTitle');
    if (title) title.textContent = T('solo.title');
  }

  /* ---------- 계정 필터 칩 (v3.40.0 시안) ----------
   * 한 선수의 KR 계정 전적을 시간순으로 합친 목록에서, 계정별로 골라 봅니다.
   *  - 칩 한 줄 가로 스크롤(모바일에서 두 줄로 접혀 세로 공간을 먹지 않도록)
   *  - 각 칩에 그 계정의 경기 수 · '전체'가 기본(localStorage 기억)
   *  - 칩에는 Riot ID만 표시합니다 (v3.67.41 — 역할 라벨 제거) */
  function acctFilterList(p) {
    var rows = siBaseRows();
    var counts = {};
    rows.forEach(function (m) { if (m && m.acct && m.acct.riotId) counts[m.acct.riotId] = (counts[m.acct.riotId] || 0) + 1; });
    /* KR 계정만 · 이 목록에 판이 있는 계정 + 지금 쓰는(대표) 계정. 0판 계정 칩은 숨깁니다. */
    var list = (p.accounts || []).filter(function (a) {
      if ((a.region || 'KR') !== 'KR') return false;
      return !!(counts[a.riotId] || a.active || a.now || a.live);
    }).map(function (a) {
      return Object.assign({}, a, { count: counts[a.riotId] || 0 });
    });
    list.sort(function (a, b) {
      var an = a.now || a.live || a.active ? 1 : 0;
      var bn = b.now || b.live || b.active ? 1 : 0;
      if (bn !== an) return bn - an;
      if ((b.count || 0) !== (a.count || 0)) return (b.count || 0) - (a.count || 0);
      return String(a.riotId).localeCompare(String(b.riotId));
    });
    return { list: list, total: rows.length };
  }

  function renderAcctRow(p) {
    var host = $('#soloAcctRow');
    if (!host) return;
    var pack = acctFilterList(p);
    var ids = {};
    pack.list.forEach(function (a) { ids[a.riotId] = true; });
    if (acctMetaKnown(p) && state.acct !== 'all' && !ids[state.acct]) state.acct = 'all';

    var html = '<span class="acct-lead">' + esc(T('acct.lead')) + '</span>';
    html += '<span class="acct-chips" role="tablist" aria-label="' + esc(T('acct.filterAria')) + '">';
    html += '<button class="acct-chip is-filter' + (state.acct === 'all' ? ' is-on' : '') + '" type="button" role="tab"' +
      ' aria-selected="' + (state.acct === 'all') + '" data-acct-filter="all">' +
      esc(T('solo.filter.all')) + '<em class="acct-n">' + pack.total + '</em></button>';
    html += pack.list.map(function (a) {
      var on = state.acct === a.riotId;
      var alt = a.role === 'alt';
      return '<button class="acct-chip is-filter' + (on ? ' is-on' : '') + (alt ? ' is-alt' : '') + (acctIsLive(a) ? ' is-live' : '') + '"' +
        ' type="button" role="tab" aria-selected="' + on + '" data-acct-filter="' + esc(a.riotId) + '"' +
        ' aria-label="' + esc(T('acct.filterItemAria', { id: a.riotId, n: a.count })) + '">' +
        (acctIsLive(a) ? '<i class="acct-dot" aria-hidden="true"></i>' : '') +
        '<span class="acct-id">' + esc(a.riotId) + '</span>' +
        '<em class="acct-n">' + a.count + '</em></button>';
    }).join('');
    html += '</span>';
    host.innerHTML = html;
  }

  /* ---------- 솔로랭크 인라인 상세 (최근 1판 기본 펼침 · 10명 상세 · 페이지 넘김) ----------
   * v3.67.8 — '더 보기'로 끝없이 쌓던 목록을 페이지 넘김(10판씩)으로 바꿨습니다.
   *  · 페이지 = 지금까지 받아 둔 판을 필터한 결과를 10판씩 자른 것
   *  · 다음 페이지가 아직 안 받은 판이면 '다음'을 누를 때 한 번만 더 받아 이어집니다(로딩 표시). */
  var SI_PER_PAGE = 10;
  var siState = {
    player: '',        /* 지금 목록을 그린 선수 */
    openId: '',        /* 선택한 판 */
    closed: false,     /* openId 판을 사용자가 접었는지 */
    detail: {},        /* matchId → 상세 응답 */
    loading: {},       /* matchId → 불러오는 중 */
    err: {},           /* matchId → 오류 문구 */
    extra: {},         /* playerKey → 더 받아 둔 판 */
    moreStart: {},     /* playerKey → 다음 start */
    moreEnd: {},       /* playerKey → 더 없음 */
    moreBusy: false,
    moreErr: '',
    page: 1,           /* 지금 페이지(1부터) */
    pendingPage: 0,    /* 판을 더 받은 뒤에 넘어갈 페이지 */
    autoBudget: 4,     /* 한 번의 사용자 동작에서 스스로 채워 볼 판 수(최대 4묶음) */
    suppressAuto: false /* 페이지를 넘긴 직후에는 첫 판을 자동으로 펼치지 않습니다 */
  };
  var SI_RUNE_MAP = null, SI_RUNE_ASKED = false;
  var SI_STYLE_MAP = null;   /* 룬 계열(정복자·결의 등) 아이콘 — 홈 인게임 카드 히어로에 씁니다 */

  /* ---------- v3.67.43 · ❄️ 칼바람 나락(ARAM) 전적 합치기 ----------
   * GET /api/solo?aram=1 (서버 120초 캐시 · Riot 추가 호출 0)을 이 기기에서도 120초 캐시합니다.
   *  · 전적·기록 > 솔로랭크 탭이 보일 때만 부릅니다(document.hidden 이면 부르지 않음).
   *  · 솔로랭크 목록(p.riotMatches)은 그대로 두고, 칼바람 판은 mode:'aram' 으로 합쳐 시간순 정렬.
   *  · 상단 티어·승률·LP 집계(metaText)는 지금처럼 솔로랭크만 기준입니다. */
  var SI_ARAM_KEY = 'dk.signal.aram.v1';
  var SI_ARAM_TTL = 120000;
  var siAram = { data: null, at: 0, busy: false, read: false };

  function siAramReadCache() {
    if (siAram.read) return;
    siAram.read = true;
    try {
      var raw = store.get(SI_ARAM_KEY, '');
      if (!raw) return;
      var box = JSON.parse(raw);
      if (box && box.at && Array.isArray(box.players)) {
        siAram.data = { ok: true, players: box.players };
        siAram.at = Number(box.at) || 0;
      }
    } catch (e) {}
  }

  function siAramStale() {
    siAramReadCache();
    return !siAram.data || !siAram.at || (Date.now() - siAram.at >= SI_ARAM_TTL);
  }

  function siAramEnsure(force) {
    siAramReadCache();
    if (siAram.busy) return;
    if (!force && !siAramStale()) return;
    if (document.hidden) return;   /* 백그라운드·숨김 화면에서는 부르지 않습니다 */
    if (!canUseApi()) return;
    siAram.busy = true;
    apiGet('./api/solo?aram=1').then(function (d) {
      siAram.busy = false;
      if (!d || !d.ok || !Array.isArray(d.players)) return;
      siAram.data = { ok: true, players: d.players };
      siAram.at = Date.now();
      store.set(SI_ARAM_KEY, JSON.stringify({ at: siAram.at, players: d.players }));
      var p = current();
      if (p && state.tab === 'solo' && mtState.view === 'solo') {
        renderSoloInline();
        renderAcctRow(p);
        if ($('#soloPanelMeta')) {
          $('#soloPanelMeta').textContent = T('solo.panelMetaMerged', {
            name: pName(p), c: mergedAcctCount(p), n: siRows().length
          });
        }
      }
    });
  }

  function siAramMatches(p) {
    siAramReadCache();
    var list = (siAram.data && siAram.data.players) || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && p && list[i].key === p.key) return (list[i].matches || []).slice();
    }
    return [];
  }

  /* ---------- v3.67.48 · 🏟️ 아레나(1700/1710/1740/1750) 전적 합치기 ----------
   * GET /api/solo?arena=1 (서버 120초 캐시 · check.js 인게임 기록 dk:arena:live_log 기반)을
   * 칼바람과 같은 방식으로 이 기기에서도 120초 캐시합니다. */
  var SI_ARENA_KEY = 'dk.signal.arena.v1';
  var siArena = { data: null, at: 0, busy: false, read: false };

  function siArenaReadCache() {
    if (siArena.read) return;
    siArena.read = true;
    try {
      var raw = store.get(SI_ARENA_KEY, '');
      if (!raw) return;
      var box = JSON.parse(raw);
      if (box && box.at && Array.isArray(box.players)) {
        siArena.data = { ok: true, players: box.players };
        siArena.at = Number(box.at) || 0;
      }
    } catch (e) {}
  }

  function siArenaStale() {
    siArenaReadCache();
    return !siArena.data || !siArena.at || (Date.now() - siArena.at >= SI_ARAM_TTL);
  }

  function siArenaEnsure(force) {
    siArenaReadCache();
    if (siArena.busy) return;
    if (!force && !siArenaStale()) return;
    if (document.hidden) return;
    if (!canUseApi()) return;
    siArena.busy = true;
    apiGet('./api/solo?arena=1').then(function (d) {
      siArena.busy = false;
      if (!d || !d.ok || !Array.isArray(d.players)) return;
      siArena.data = { ok: true, players: d.players };
      siArena.at = Date.now();
      store.set(SI_ARENA_KEY, JSON.stringify({ at: siArena.at, players: d.players }));
      var p = current();
      if (p && state.tab === 'solo' && mtState.view === 'solo') {
        renderSoloInline();
        renderAcctRow(p);
        if ($('#soloPanelMeta')) {
          $('#soloPanelMeta').textContent = T('solo.panelMetaMerged', {
            name: pName(p), c: mergedAcctCount(p), n: siRows().length
          });
        }
      }
    });
  }

  function siArenaMatches(p) {
    siArenaReadCache();
    var list = (siArena.data && siArena.data.players) || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && p && list[i].key === p.key) return (list[i].matches || []).slice();
    }
    return [];
  }

  /* ❄️ 칼바람 나락 판인지 / 🏟️ 아레나 판인지 (서버가 mode·queueKey·queueId 를 붙입니다)
   * 시안 — 지금은 mode/queueKey 가 없고 queueId 도 안 내려와 아레나 판이 '솔로랭크' 로 보입니다. */
  function siModeOf(m) {
    if (!m) return 'solo';
    if (m.mode === 'aram' || m.queueKey === 'aram') return 'aram';
    if (m.mode === 'arena' || m.queueKey === 'arena' || !!ARENA_QS[Number(m.queueId)]) return 'arena';
    return 'solo';
  }

  /* v3.67.44 — 결과 미확정 행(증강 칼바람 인게임 기록 등) 안전 표시.
   *  win === true 승 · win === false 패 · 그 외(null/undefined)는 '종료' 로 그립니다(패배로 오해되지 않게). */
  function siResultKey(m) {
    if (m && m.win === true) return 'win';
    if (m && m.win === false) return 'lose';
    return 'ended';
  }
  function siResultLabel(m) {
    var k = siResultKey(m);
    return k === 'win' ? T('result.win') : (k === 'lose' ? T('result.lose') : T('solo.aramEnded'));
  }
  /* Match-V5 상세가 없는 인게임 기반 행(check.js 가 인게임에서만 잡은 증강 칼바람 2400 등) */
  function siIsIngameRow(m) { return !!(m && m.source === 'ingame'); }

  function siBaseRows() {
    var p = current();
    var rows = (p.riotMatches && p.riotMatches.length ? p.riotMatches : p.matches).slice();
    (siState.extra[p.key] || []).forEach(function (m) {
      var dup = false;
      for (var i = 0; i < rows.length; i++) if (rows[i].matchId && rows[i].matchId === m.matchId) { dup = true; break; }
      if (!dup) rows.push(m);
    });
    /* v3.67.43 — ❄️ 칼바람 판을 합칩니다(같은 판은 한 번만). */
    siAramMatches(p).forEach(function (m) {
      if (!m) return;
      for (var i = 0; i < rows.length; i++) if (m.matchId && rows[i].matchId === m.matchId) return;
      rows.push(m);
    });
    /* v3.67.48 — 🏟️ 아레나 판도 합칩니다(같은 판은 한 번만). */
    siArenaMatches(p).forEach(function (m) {
      if (!m) return;
      for (var i = 0; i < rows.length; i++) if (m.matchId && rows[i].matchId === m.matchId) return;
      rows.push(m);
    });
    /* v3.40.0 — 여러 계정을 합친 목록은 ts 내림차순이 기준입니다(더 보기로 붙은 판까지 같은 순서). */
    rows.sort(function (a, b) { return (Number(b.ts) || 0) - (Number(a.ts) || 0); });
    return rows;
  }

  function siRows() { return siBaseRows(); }

  function siFiltered() {
    return siRows().filter(function (m) {
      if (state.mode !== 'all' && siModeOf(m) !== state.mode) return false;
      if (state.acct !== 'all' && !(m.acct && m.acct.riotId === state.acct)) return false;
      /* v3.67.44 — 결과 미확정(win === null) 행은 승리·패배 필터 어느 쪽에도 넣지 않습니다(전체에서만 보임). */
      if (state.filter === 'all') return true;
      return state.filter === 'win' ? m.win === true : m.win === false;
    });
  }

  function siFind(id) {
    var rows = siRows();
    for (var i = 0; i < rows.length; i++) if (rows[i].matchId === id) return rows[i];
    return null;
  }

  /* 선수가 바뀌거나 목록에 없는 판이 선택돼 있으면 그 목록의 가장 최근 1판을 펼칩니다. */
  function siSyncPlayer() {
    var p = current();
    if (siState.player !== p.key) {
      siState.player = p.key;
      siState.openId = '';
      siState.closed = false;
      siState.moreErr = '';
      siState.page = 1;          /* 선수가 바뀌면 1페이지부터 */
      siState.pendingPage = 0;
      siState.autoBudget = 4;
    }
    /* 저장된 계정 필터가 이 선수의 계정이 아니면 '전체'로 돌아갑니다(서버 계정 정보가 온 뒤에만 판정). */
    if (acctMetaKnown(p) && state.acct !== 'all') {
      var hasAcct = false;
      (p.accounts || []).forEach(function (a) { if (a.riotId === state.acct) hasAcct = true; });
      if (!hasAcct) { state.acct = 'all'; store.set(SOLO_ACCT_KEY, 'all'); }
    }
    var rows = siFiltered();
    var has = false;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].matchId && rows[i].matchId === siState.openId) { has = true; break; }
    }
    if (!has) {
      siState.openId = '';
      siState.closed = false;
      /* v3.67.8 — 페이지 넘김으로 목록이 바뀐 직후에는 첫 판을 임의로 펼치지 않습니다. */
      if (!siState.suppressAuto) {
        for (var j = 0; j < rows.length; j++) {
          if (rows[j].matchId) { siState.openId = rows[j].matchId; break; }
        }
      }
    }
    siState.suppressAuto = false;
  }

  function siShort(n) {
    var v = Number(n) || 0;
    if (v >= 1000) return (v / 1000).toFixed(1) + 'k';
    return String(Math.round(v));
  }

  function siKdaHTML(kda) {
    var parts = String(kda || '').split('/');
    if (parts.length < 3) return '<span class="si-kda-v">' + esc(kda || '') + '</span>';
    return '<span class="si-kda-v"><b>' + esc(parts[0]) + '</b><i>/</i><em>' + esc(parts[1]) + '</em><i>/</i><b>' + esc(parts[2]) + '</b></span>';
  }

  /* 핵심 룬 아이콘: Data Dragon runesReforged 를 한 번만 받아 id→경로 표를 만듭니다. */
  function siLoadRunes() {
    if (SI_RUNE_ASKED) return;
    SI_RUNE_ASKED = true;
    fetch((typeof DD_CDN !== 'undefined' ? DD_CDN : '') + '/data/en_US/runesReforged.json', { cache: 'force-cache' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (list) {
        var map = {};
        var styles = {};
        (list || []).forEach(function (tree) {
          if (tree && tree.id) styles[tree.id] = tree.icon;
          (tree.slots || []).forEach(function (slot) {
            (slot.runes || []).forEach(function (r) { if (r && r.id) map[r.id] = r.icon; });
          });
        });
        SI_RUNE_MAP = map;
        SI_STYLE_MAP = styles;
        if ($('#soloInline')) renderSoloInline();
        renderIgHome();
      })
      .catch(function () { SI_RUNE_MAP = {}; SI_STYLE_MAP = {}; });
  }

  function siRuneHTML(id) {
    if (!id) return '';
    if (SI_RUNE_MAP === null) { siLoadRunes(); return '<span class="si-rune is-ph" aria-hidden="true"></span>'; }
    var path = SI_RUNE_MAP[id];
    if (!path) return '';
    var base = (typeof DD_CDN !== 'undefined' ? DD_CDN : '').replace(/\/cdn\/[0-9.]+$/, '/cdn');
    return '<img class="si-rune" src="' + esc(base + '/img/' + path) + '" alt="" loading="lazy">';
  }

  function siItemHTML(id) {
    if (!id) return '';
    return '<img class="si-it" src="' + esc((typeof DD_CDN !== 'undefined' ? DD_CDN : '') + '/img/item/' + id + '.png') + '" alt="" loading="lazy">';
  }

  function siBansHTML(list) {
    if (!list || !list.length) return '<span class="si-ban-empty">' + esc(T('mt.banEmpty')) + '</span>';
    return list.map(function (b) {
      return '<span class="si-ban" title="' + esc(champText(b)) + '"><img src="' + esc(champImg(champKey(b))) + '" alt="' + esc(champText(b)) + '" loading="lazy"></span>';
    }).join('');
  }

  /* 10인 상세의 '같은 팀' 기준 — 지금 보고 있는 선수(★ MY PICK)가 이 판에서 속한 팀.
   * 서버는 참가자마다 DK 키를 주므로, 그 줄이 들어 있는 팀 블록의 teamId 를 기준으로 삼습니다.
   * (v3.27.1 — 도란 판 커즈처럼 같은 팀인 프로가 'vs 커즈'로 뜨던 것을 바로잡음) */
  function siAllyTeamId(d) {
    var mine = null, any = null;
    ['blue', 'red'].forEach(function (side) {
      var block = d && d[side];
      if (!block) return;
      (block.players || []).forEach(function (p) {
        if (!p.dkKey) return;
        if (any == null) any = block.teamId;
        if (mine == null && p.dkKey === state.player) mine = block.teamId;
      });
    });
    return mine != null ? mine : any;
  }

  function siPlayerHTML(p, maxDmg, teamId, allyTeamId) {
    var star = p.dkKey && p.dkKey === state.player;
    var badges = '';
    if (p.dkKey) {
      badges += '<span class="si-badge is-dk">' + esc(star ? T('solo.siMyPick') : T('solo.siDk', { name: playerNameByKey(p.dkKey) })) + '</span>';
    }
    if (p.pro && (p.pro.name || p.pro.nameKo)) {
      var proName = lang() === 'ko' ? (p.pro.nameKo || p.pro.name) : p.pro.name;
      /* 같은 팀이면 🤝 with(민트), 상대 팀이면 ⚔️ vs(골드) — 위쪽 배지와 같은 기준입니다. */
      var withMe = allyTeamId != null && teamId != null && teamId === allyTeamId;
      badges += '<span class="si-badge is-pro' + (withMe ? ' is-with' : '') + '">' +
        esc(T(withMe ? 'solo.siWithPro' : 'solo.siVsPro', { pro: proName })) + '</span>';
    }
    var pct = maxDmg ? Math.max(2, Math.round((p.dmg / maxDmg) * 100)) : 0;
    var items = (p.items || []).map(siItemHTML).join('');
    var spell = function (key, i) {
      if (!key) return '';
      var file = (typeof SPELL_IMG !== 'undefined' && SPELL_IMG[key]) ? SPELL_IMG[key] : key;
      return '<img class="si-sp" src="' + esc((typeof DD_CDN !== 'undefined' ? DD_CDN : '') + '/img/spell/' + file + '.png') + '" alt="' + esc(key) + '" loading="lazy">';
    };
    return '<div class="si-prow' + (p.dkKey ? (star ? ' is-me' : ' is-dk') : '') + (p.pro ? ' is-pro' : '') + '">' +
      '<span class="si-champ"><span class="si-spells">' + spell((p.spellKeys || [])[0], 0) + spell((p.spellKeys || [])[1], 1) + '</span>' +
        '<span class="si-chwrap"><img class="si-ch" src="' + esc(champImg(champKey(p.champion))) + '" alt="' + esc(champText(p.champion)) + '" loading="lazy">' + siRuneHTML(p.rune) + '</span></span>' +
      '<span class="si-p1"><span class="si-nm">' + esc(p.name || '') + (p.tag ? '<em>#' + esc(p.tag) + '</em>' : '') + '</span>' + badges +
        '<span class="si-pkda">' + siKdaHTML(p.k + '/' + p.d + '/' + p.a) + '<em class="si-kav">' + (p.kda == null ? '-' : p.kda) + '</em></span></span>' +
      '<span class="si-p2"><b>' + esc(champText(p.champion)) + '</b>' + (p.role ? '<i>·</i>' + esc(roleText(p.role)) : '') +
        '<span class="si-cs">CS ' + (p.cs || 0) + '</span></span>' +
      '<span class="si-items">' + items + (p.trinket ? siItemHTML(p.trinket).replace('class="si-it"', 'class="si-it is-trinket"') : '') + '</span>' +
      '<span class="si-dmg"><span class="si-bar"><i style="width:' + pct + '%"></i></span><b>' + siShort(p.dmg) + '</b><em>' + esc(T('solo.siDmg')) + '</em></span>' +
    '</div>';
  }

  function siTeamHTML(team, side, maxDmg, allyTeamId) {
    var isBlue = side === 'blue';
    var teamId = team.teamId != null ? team.teamId : (isBlue ? 100 : 200);
    var rows = (team.players || []).map(function (p) {
      return siPlayerHTML(p, maxDmg, p.teamId != null ? p.teamId : teamId, allyTeamId);
    }).join('');
    return '<div class="si-team is-' + side + '">' +
      '<div class="si-thead">' +
        '<span class="si-side is-' + side + '"><i></i>' + esc(T(isBlue ? 'solo.siBlue' : 'solo.siRed')) + '</span>' +
        '<span class="si-tres ' + (team.win ? 'win' : 'lose') + '">' + esc(T(team.win ? 'result.win' : 'result.lose')) + '</span>' +
        '<span class="si-tstat"><b>' + (team.kills || 0) + '</b> ' + esc(T('solo.siKills')) + ' <i>·</i> <b>' + siShort(team.gold) + '</b> ' + esc(T('solo.siGold')) + '</span>' +
      '</div>' +
      '<p class="si-obj">' + esc(T('solo.siDragons')) + ' ' + (team.dragons || 0) + ' · ' + esc(T('solo.siBarons')) + ' ' + (team.barons || 0) + ' · ' + esc(T('solo.siTowers')) + ' ' + (team.towers || 0) + '</p>' +
      rows + '</div>';
  }

  function siDetailHTML(m, d) {
    var blue = d.blue || { players: [], bans: [] };
    var red = d.red || { players: [], bans: [] };
    var maxDmg = 0;
    [blue, red].forEach(function (t) { (t.players || []).forEach(function (p) { if (p.dmg > maxDmg) maxDmg = p.dmg; }); });
    var modeKeyD = siModeOf(m);
    var info = [modeKeyD === 'aram' ? T('video.replayModeAram') : (modeKeyD === 'arena' ? '🏟️ ' + T('solo.modeArena') : T('mt.tabSolo')), d.duration ? mtDur(d.duration) : '', d.patch ? T('solo.siPatch', { v: d.patch }) : '', ((d.d || m.d) + ' ' + (d.t || m.t)).trim()]
      .filter(Boolean).join(' · ');
    var bans = (blue.bans || []).length + (red.bans || []).length;
    var allyTeamId = siAllyTeamId(d);
    /* v3.67.48 — 🏟️ 아레나 판: 팀 구분(subteam)이 없거나 여러 팀이 섞여 한 목록으로 보여 줍니다(밴 없음). */
    if (modeKeyD === 'arena' || d.arena) {
      return '<div class="si-top">' +
          '<span class="si-top-res ' + (m.win ? 'win' : 'lose') + '">' + esc(T(m.win ? 'result.win' : 'result.lose')) + '</span>' +
          '<span class="si-top-info">' + esc(info) + '</span>' +
        '</div>' +
        siReplayHTML(m.matchId) +
        '<div class="si-team is-arena">' +
          '<div class="si-thead"><span class="si-side is-blue"><i></i>' + esc(T('ingame.participants')) + '</span><em class="si-arena-em">ARENA</em>' +
            (d.subteams ? '<span class="si-tstat"><b>' + d.subteams + '</b> teams</span>' : '') + '</div>' +
          (blue.players || []).map(function (p) { return siPlayerHTML(p, maxDmg, p.teamId != null ? p.teamId : 100, allyTeamId); }).join('') +
        '</div>';
    }
    return '<div class="si-top">' +
        '<span class="si-top-res ' + (m.win ? 'win' : 'lose') + '">' + esc(T(m.win ? 'result.win' : 'result.lose')) + '</span>' +
        '<span class="si-top-k"><b>' + (blue.kills || 0) + '</b><i>:</i><b>' + (red.kills || 0) + '</b><em>KILLS</em></span>' +
        '<span class="si-top-info">' + esc(info) + '</span>' +
      '</div>' +
      siReplayHTML(m.matchId) +
      '<div class="si-bans">' +
        '<span class="si-ban-side">' + siBansHTML(blue.bans) + '</span>' +
        '<span class="si-ban-mid">BAN ' + (blue.bans || []).length + ' : ' + (red.bans || []).length + '</span>' +
        '<span class="si-ban-side is-red">' + siBansHTML(red.bans) + '</span>' +
      '</div>' +
      siTeamHTML(blue, 'blue', maxDmg, allyTeamId) + siTeamHTML(red, 'red', maxDmg, allyTeamId) +
      (bans ? '' : '<p class="si-src">' + esc(T('solo.siBanNone')) + '</p>');
  }

  /* v3.67.44 — 인게임에서만 잡은 칼바람 판(증강 칼바람 2400 등) 상세.
   *  Riot 이 결과·KDA·10명 상세를 공개하지 않아(비공개 모드), 아는 것(챔피언·계정·시각·길이)만 깔끔하게 보여 줍니다. */
  function siIngameRowBodyHTML(m) {
    var info = [m.dur || '', ((m.d || '') + ' ' + (m.t || '')).trim()].filter(Boolean).join(' · ');
    return '<div class="si-top">' +
        '<span class="si-top-res ended">' + esc(T('solo.aramEnded')) + '</span>' +
        '<span class="si-top-info">' + esc(champText(m.champ) + (info ? ' · ' + info : '')) + '</span>' +
      '</div>' +
      '<p class="si-src si-ingame-note">' + esc(T('solo.aramNoDetail')) + '</p>';
  }

  function siBodyHTML(m) {
    if (!m || !m.matchId) return '<div class="si-state"><p>' + esc(T('solo.msgNoKey')) + '</p></div>';
    if (siIsIngameRow(m)) return siIngameRowBodyHTML(m);   /* Match-V5 상세 요청 없이 바로 표시 */
    var d = siState.detail[m.matchId];
    if (!d) {
      if (siState.err[m.matchId]) {
        return '<div class="si-state is-err"><p>' + esc(siState.err[m.matchId]) + '</p>' +
          '<button class="ghost-btn" type="button" data-si-retry="' + esc(m.matchId) + '">' + esc(T('mt.retry')) + '</button></div>';
      }
      return '<div class="si-state"><span class="si-spin" aria-hidden="true"></span><p>' + esc(T('solo.siLoading')) + '</p></div>';
    }
    return siDetailHTML(m, d);
  }

  function siItemHTMLCard(m) {
    var open = !!m.matchId && m.matchId === siState.openId && !siState.closed;
    var bar = siReplayBarHTML(m);
    var isAram = siModeOf(m) === 'aram';
    var isArena = siModeOf(m) === 'arena';
    /* v3.67.44 — queueId 2400(증강 칼바람)은 '증강 칼바람 · ARAM: Mayhem' 배지로 구분합니다. */
    var mayhem = isAram && Number(m.queueId) === 2400;
    /* 시안 — 아레나(1700·1710·1740·1750)는 '🏟️ 아레나' 배지 */
    var modeBadge = isArena
      ? '<em class="si-mode is-arena"><span class="sf" aria-hidden="true">🏟️</span>' + esc(T('solo.modeArena')) + '</em>'
      : (isAram
      ? '<em class="si-mode is-aram"><span class="sf" aria-hidden="true">❄️</span>' + esc(mayhem ? T('solo.aramMayhem') : T('video.replayModeAram')) + '</em>'
      : '<em class="si-mode is-solo">' + esc(T('video.replayModeSolo')) + '</em>');
    var hasKda = !!String(m.kda || '').trim();
    return '<article class="si-item' + (open ? ' is-open' : '') + (bar ? ' has-replay' : '') + (siIsIngameRow(m) ? ' is-ingame' : '') + '" role="listitem">' +
      '<button class="si-head" type="button" data-si-toggle="' + esc(m.matchId || '') + '" aria-expanded="' + open + '"' +
        (open ? ' aria-controls="siBody"' : '') + '>' +
        '<span class="si-res ' + siResultKey(m) + '">' + esc(siResultLabel(m)) + '</span>' +
        '<span class="si-champ-sm"><img src="' + esc(champImg(champKey(m.champ))) + '" alt="" loading="lazy"></span>' +
        '<span class="si-info">' +
          '<span class="si-l1">' + modeBadge + '<b>' + esc(champText(m.champ)) + '</b>' +
            (m.role ? '<span class="si-role">' + esc(roleText(m.role)) + '</span>' : '') + matchTagsHTML(m.matchId) +
            (open ? '<span class="si-open-tag">' + esc(T('solo.siOpenTag')) + '</span>' : '') + '</span>' +
          '<span class="si-l2">' + esc(matchDate(m.d)) + ' ' + esc(m.t || '') + (m.dur ? ' · ' + esc(m.dur) : '') + matchAgoHTML(m) + '</span>' +
          (m.acct && m.acct.riotId ? '<span class="si-l3">' + acctTagHTML(m.acct, 'is-row') + '</span>' : '') +
        '</span>' +
        '<span class="si-kda">' + (hasKda ? siKdaHTML(m.kda) : '<span class="si-kda-v is-none">—</span>') + (m.perfect ? '<span class="perfect">P</span>' : '') + '</span>' +
        '<span class="si-chev" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' +
      '</button>' +
      bar +
      (open ? '<div class="si-body" id="siBody" role="region" aria-label="' + esc(T('solo.siDetailAria')) + '">' + siBodyHTML(m) + '</div>' : '') +
    '</article>';
  }

  function renderSiDetailPanel() {
    var host = $('#soloDetail');
    if (!host) return;
    /* v3.67.15 — 풀영상 플레이어 iframe 은 재렌더 때 잠깐 떼어 두었다가 새 패널에 그대로 다시 붙입니다. */
    if (siVid.node && siVid.node.parentNode) siVid.node.parentNode.removeChild(siVid.node);
    var m = siState.closed ? null : siFind(siState.openId);
    /* 영상은 오른쪽 10명 상세 위에 붙으므로, 상세를 ｫ접은ｻ 상태여도 영상은 그대로 보입니다. */
    var vMatch = (siVid.open && siIsPC()) ? (siFind(siVid.match) || m) : null;
    var vid = (vMatch && replayOf(vMatch.matchId)) ? siVidHTML(vMatch) : '';
    var body;
    if (!m) {
      body = '<div class="si-panel-empty"><p>' + esc(T('solo.siPickHint')) + '</p></div>';
    } else {
      body = '<div class="si-panel" data-si-match="' + esc(m.matchId) + '">' + siBodyHTML(m) + '</div>';
    }
    host.innerHTML = '<div class="si-stage' + (vid ? ' has-vid' : '') + '">' + vid + body + '</div>';
    if (vid) siVidAttach();
  }

  /* 지금까지 받아 둔 판 중 필터를 통과한 판 수로 만든 페이지 수 */
  function siPageCount(rows) {
    rows = rows || siFiltered();
    return Math.max(1, Math.ceil(rows.length / SI_PER_PAGE));
  }

  /* 아직 서버에 더 받을 판이 남았는지 */
  function siHasMore() {
    /* v3.67.43 — 칼바람만 보기에서는 더 받을 칼바람 판이 없으니 '더 보기/다음'을 닫습니다. */
    /* v3.67.48 — 아레나만 보기도 마찬가지(더 보기는 솔랭 목록만 이어 받음). */
    if (state.mode === 'aram' || state.mode === 'arena') return false;
    return !siState.moreEnd[current().key];
  }

  /* 페이지 번호 — 데스크톱(>=980px)에서만 보입니다(CSS). 최대 7칸: 1 … 4 5 6 … 12 */
  function siPageNumsHTML(page, pages) {
    var slots = [];
    if (pages <= 7) {
      for (var i = 1; i <= pages; i++) slots.push(i);
    } else {
      slots.push(1);
      var from = Math.max(2, page - 1), to = Math.min(pages - 1, page + 1);
      if (from > 2) slots.push('gap');
      for (var j = from; j <= to; j++) slots.push(j);
      if (to < pages - 1) slots.push('gap');
      slots.push(pages);
    }
    return slots.map(function (s) {
      if (s === 'gap') return '<span class="si-pg-gap" aria-hidden="true">…</span>';
      var on = s === page;
      return '<button class="si-pg-num' + (on ? ' is-on' : '') + '" type="button" data-si-page="' + s + '"' +
        ' aria-label="' + esc(T('solo.pgGo', { a: s })) + '"' + (on ? ' aria-current="page"' : '') + '>' + s + '</button>';
    }).join('');
  }

  /* 페이지 바 — 모바일은 ‹ 3 / 12 › , 데스크톱은 ‹ 1 … 4 5 6 … 12 ›  3 / 12 한 줄 */
  function siPagerHTML(page, pages) {
    var busy = !!siState.moreBusy;
    var more = siHasMore();
    /* 서버에 더 남은 판이 있으면 전체 페이지 수가 아직 확정이 아니므로 '1 / 1+' 처럼 + 를 붙입니다. */
    var total = pages + (more ? '+' : '');
    var canPrev = page > 1 && !busy;
    var canNext = (page < pages || more) && !busy;
    var chev = function (dir) {
      var d = dir === 'prev' ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6';
      return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="' + d +
        '" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    };
    return '<button class="si-pg-arrow" type="button" data-si-page="prev" aria-label="' + esc(T('solo.pgPrev')) + '"' +
        (canPrev ? '' : ' disabled') + '>' + chev('prev') + '</button>' +
      '<span class="si-pg-nums">' + siPageNumsHTML(page, pages) + '</span>' +
      '<span class="si-pg-status' + (busy ? ' is-busy' : '') + '" aria-label="' + esc(T('solo.pgStatus', { a: page, b: total })) + '">' +
        (busy ? esc(T('solo.moreLoading')) : page + ' / ' + total) + '</span>' +
      '<button class="si-pg-arrow" type="button" data-si-page="next" aria-label="' + esc(T('solo.pgNext')) + '"' +
        (canNext ? '' : ' disabled') + '>' + chev('next') + '</button>';
  }

  /* v3.67.43 — 모드 필터 탭 줄 (전체 N · 솔랭 N · ❄️ 칼바람 N · 🏟️ 아레나 N) — 리플레이 탭 #rpModes 와 같은 .rp-chip */
  function renderSiModes() {
    var host = $('#siModes');
    if (!host) return;
    var base = siBaseRows();
    var nAram = 0, nArena = 0;
    base.forEach(function (m) { var k = siModeOf(m); if (k === 'aram') nAram++; else if (k === 'arena') nArena++; });
    var opts = [
      { k: 'all', label: T('solo.filter.all'), n: base.length, cls: '' },
      { k: 'solo', label: T('video.replayModeSolo'), n: base.length - nAram - nArena, cls: '' },
      { k: 'aram', label: '❄️ ' + T('video.replayModeAram'), n: nAram, cls: ' is-aram' },
      { k: 'arena', label: '🏟️ ' + T('solo.modeArena'), n: nArena, cls: ' is-arena' }
    ];
    host.innerHTML = opts.map(function (o) {
      var on = state.mode === o.k;
      return '<button class="rp-chip' + o.cls + (on ? ' is-on' : '') + '" type="button" role="tab" aria-selected="' + on +
        '" data-si-mode="' + o.k + '">' + esc(o.label) + '<span class="rp-n">' + o.n + '</span></button>';
    }).join('');
  }

  function renderSoloInline() {
    var host = $('#soloList');
    if (!host) return;
    var p = current();
    siSyncPlayer();
    renderSiModes();
    var rows = siFiltered();
    var pages = siPageCount(rows);
    /* 필터·계정을 바꿔 판이 줄면 지금 페이지가 사라질 수 있습니다 — 마지막 페이지로 당깁니다. */
    if (siState.page > pages) siState.page = pages;
    if (siState.page < 1) siState.page = 1;
    var start = (siState.page - 1) * SI_PER_PAGE;
    var pageRows = rows.slice(start, start + SI_PER_PAGE);
    /* v3.67.15 — PC 는 오른쪽 패널이 비지 않게, 지금 페이지에 선택된 판이 없으면
     * 그 페이지 1번째 판을 자동으로 선택합니다(진입 직후 · 페이지를 넘긴 직후 모두).
     * 모바일은 예전처럼 아코디언 동작 그대로라 이 규칙을 타지 않습니다. */
    if (siIsPC() && pageRows.length && !siState.closed) {
      var onPage = false;
      for (var k = 0; k < pageRows.length; k++) {
        if (pageRows[k].matchId && pageRows[k].matchId === siState.openId) { onPage = true; break; }
      }
      if (!onPage && pageRows[0].matchId) siState.openId = pageRows[0].matchId;
    }
    /* 영상이 열려 있는데 오른쪽 상세가 다른 판으로 바뀌었으면 플레이어는 접습니다. */
    if (siVid.open && (!siIsPC() || (siState.openId && siVid.match !== siState.openId))) siVidReset();
    var openCard = false;
    for (var i = 0; i < pageRows.length; i++) if (pageRows[i].matchId && pageRows[i].matchId === siState.openId) openCard = true;
    if (!pageRows.length) {
      host.innerHTML = '<p class="empty">' + esc(T('solo.empty')) + '</p>';
    } else {
      /* v3.40.0 — 계정 배지는 모든 행에 붙입니다(어느 계정으로 치른 판인지가 필터와 연결됨). */
      host.innerHTML = pageRows.map(function (m) {
        return siItemHTMLCard(m);
      }).join('');
    }
    host.setAttribute('aria-busy', siState.moreBusy ? 'true' : 'false');
    renderSiDetailPanel();

    /* 페이지 바 — 한 페이지뿐이고 더 받을 판도 없으면 숨깁니다 */
    var pager = $('#soloPager');
    if (pager) {
      pager.hidden = !rows.length || (pages <= 1 && !siHasMore());
      pager.setAttribute('aria-busy', siState.moreBusy ? 'true' : 'false');
      pager.innerHTML = pager.hidden ? '' : siPagerHTML(siState.page, pages);
    }
    var end = $('#soloMoreEnd'), err = $('#soloMoreErr');
    if (end) {
      /* v3.67.43 — 칼바람만 보기에는 더 받을 목록이 없으므로 '모두 봤어요' 안내를 숨깁니다. */
      end.hidden = state.mode === 'aram' || state.mode === 'arena' || siHasMore() || !rows.length;
      end.textContent = T('solo.moreEnd', { n: siRows().length });
    }
    if (err) {
      err.hidden = !siState.moreErr;
      err.textContent = siState.moreErr || '';
    }
    if (openCard && !siState.closed && siState.openId) siEnsureDetail(siState.openId);
    siAutoFill();
  }

  /* 지금 페이지를 채우기 위해 아직 안 받은 판이 있으면 스스로 한 묶음 받습니다.
   * 한 번의 사용자 동작당 autoBudget(4묶음)까지만 — 승·패 필터처럼 받아도 페이지가
   * 안 차는 경우에 요청이 끝없이 이어지지 않게 합니다. */
  function siAutoFill() {
    if (!siState.autoBudget || siState.moreBusy || siState.pendingPage) return;
    if (state.mode === 'aram' || state.mode === 'arena') return;   /* v3.67.43 — 칼바람만 보기: 더 받아도 칼바람 판이 늘지 않음 · v3.67.48 아레나 동일 */
    if (siState.moreEnd[current().key]) return;
    if (siFiltered().length >= siState.page * SI_PER_PAGE) return;
    siState.autoBudget--;
    siMore();
  }

  /* 페이지 넘김 — 아직 안 받은 다음 페이지면 한 묶음 받은 뒤 그 페이지로 갑니다. */
  function siGoPage(n) {
    if (siState.moreBusy) return;
    var pages = siPageCount();
    if (n === 'prev') n = siState.page - 1;
    else if (n === 'next') n = siState.page + 1;
    n = Number(n) || 1;
    if (n > pages) {
      if (n === pages + 1 && siHasMore()) {
        siState.pendingPage = n;
        siState.moreErr = '';
        siMore();
      }
      return;
    }
    if (n < 1 || n === siState.page) return;
    siState.page = n;
    /* 페이지가 바뀌면 펼친 판은 접습니다(그 판이 화면에 없으므로). */
    siState.openId = '';
    siState.closed = false;
    siState.suppressAuto = true;
    siState.autoBudget = 4;
    renderSoloInline();
    siScrollListTop();
  }

  /* 목록 맨 위로 부드럽게 — 상단 바에 가리지 않게 scroll-margin-top 은 styles.css 의 #soloList.
   *  카드·이미지가 늦게 자리 잡으면 문서 높이가 바뀌어 한 번에 못 맞으므로 조금 뒤 한 번 더 맞춥니다. */
  function siScrollListTop() {
    var el = $('#soloList');
    if (!el) return;
    var reduce = false;
    try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    var go = function (smooth) {
      try { el.scrollIntoView({ behavior: (smooth && !reduce) ? 'smooth' : 'auto', block: 'start' }); } catch (e2) {}
    };
    go(true);
    try { el.focus({ preventScroll: true }); } catch (e3) {}
    setTimeout(function () { go(true); }, 420);
  }

  function siEnsureDetail(id) {
    if (!id || siState.detail[id] || siState.loading[id] || siState.err[id]) return;
    /* v3.67.44 — 인게임 기반 행은 Match-V5 상세(403)를 부르지 않고 siBodyHTML 이 바로 그립니다. */
    if (siIsIngameRow(siFind(id))) return;
    siState.loading[id] = true;
    apiGet('./api/solo?detail=' + encodeURIComponent(id)).then(function (d) {
      siState.loading[id] = false;
      if (d && d.ok) siState.detail[id] = d;
      else siState.err[id] = (d && d.error) || T('solo.siLoadFail');
      if ($('#soloInline')) renderSoloInline();
    }).catch(function () {
      siState.loading[id] = false;
      siState.err[id] = T('solo.siLoadFail');
      if ($('#soloInline')) renderSoloInline();
    });
  }

  function siToggle(id) {
    if (!id) return;
    if (siState.openId === id) {
      siState.closed = !siState.closed;
    } else {
      siState.openId = id;
      siState.closed = false;
    }
    renderSoloInline();
    if (!siState.closed) siEnsureDetail(siState.openId);
  }

  /* v3.67.12 — 경계 누락 방지: 페이지를 이어 받을 때 앞의 2판을 겹쳐 다시 받습니다.
   *  1페이지를 띄운 뒤 서버에 새 판이 1~2판 쌓이면 통합 목록이 그만큼 밀려서
   *  start=10 을 그대로 요청하면 경계 1판이 건너뛰어졌습니다(12.14 01:53 제이스 누락).
   *  겹쳐 받은 판은 matchId 로 걸러 내고, 다음 오프셋은 이번에 받은 마지막 위치 다음부터 잡습니다. */
  var SI_OVERLAP = 2;

  function siMore() {
    var p = current();
    if (siState.moreBusy || siState.moreEnd[p.key]) return;
    var extra = siState.extra[p.key] || [];
    /* v3.40.0 — 통합 목록의 처음 길이(서버가 내린 판 수)부터 이어 받습니다. */
    var base = (p.riotMatches && p.riotMatches.length) ? p.riotMatches.length : (p.matches || []).length;
    var start = siState.moreStart[p.key] != null ? siState.moreStart[p.key] : (base + extra.length);
    /* v3.67.12 — 새 판이 앞에 끼어 목록이 밀려도 건너뛰지 않게 앞의 2판을 겹쳐 요청합니다. */
    var reqStart = start > 0 ? Math.max(0, start - SI_OVERLAP) : 0;
    siState.moreBusy = true;
    siState.moreErr = '';
    renderSoloInline();
    /* v3.67.8 — 한 페이지(10판) 단위로 받습니다(서버 상한 MAX_COUNT=10). */
    apiGet('./api/solo?player=' + encodeURIComponent(p.key) + '&start=' + reqStart + '&count=' + SI_PER_PAGE).then(function (d) {
      siState.moreBusy = false;
      if (!d || !d.ok) {
        siState.moreErr = (d && d.error) || T('solo.siLoadFail');
        siState.pendingPage = 0;   /* 실패하면 페이지는 그대로 두고 다시 시도할 수 있게 */
        if ($('#soloInline')) renderSoloInline();
        return;
      }
      /* v3.67.13 — 이 페이지 판들의 📺 리플레이 색인을 LIVE.solo 에 합칩니다(새로 그릴 때 바로 버튼이 뜨게).
       *  LIVE.solo 는 주기 갱신 때 통째로 새 응답(최근 10판)으로 바뀌므로 SI_REPLAYS 에도 남겨 둡니다. */
      if (d.replays) {
        var rbox = LIVE.solo && LIVE.solo.replays;
        Object.keys(d.replays).forEach(function (mid) {
          SI_REPLAYS[mid] = d.replays[mid];
          if (rbox) rbox[mid] = d.replays[mid];
        });
      }
      var got = d.matches || [];
      /* v3.67.14 — 서버가 start 를 잘라 내면(아카이브 상한 500판) 더 받을 판이 없습니다.
       *  그대로 두면 같은 페이지를 되풀이해 요청하게 되어 목록을 닫습니다. */
      if (typeof d.start === 'number' && d.start !== reqStart) {
        siState.moreEnd[p.key] = true;
        siState.pendingPage = 0;
        if ($('#soloInline')) renderSoloInline();
        return;
      }
      var seen = {};
      ((p.matches && p.matches.length ? p.matches : (p.riotMatches || []))).concat(extra).forEach(function (m) { if (m.matchId) seen[m.matchId] = true; });
      var added = 0;
      got.forEach(function (m) {
        if (m.matchId && seen[m.matchId]) return;   /* v3.67.12 — 겹쳐 받은 판·이미 받은 판은 버립니다 */
        extra.push(m);
        if (m.matchId) seen[m.matchId] = true;
        added++;
      });
      siState.extra[p.key] = extra;
      /* v3.67.12 — 다음 오프셋은 '이번 응답의 마지막 위치 다음'입니다(겹친 구간은 다음 요청에서 또 겹칩니다).
       *  뒤로 가지 않게(next <= start) 막고, 더 받을 판이 없으면 hasMore 를 닫아 무한 요청을 끊습니다. */
      var len = got.length;
      var next = reqStart + len;
      siState.moreStart[p.key] = next > start ? next : (start + added);
      if (!d.hasMore || !len || (!added && (len < SI_PER_PAGE || next <= start))) siState.moreEnd[p.key] = true;
      /* '다음'을 눌러 받은 경우 — 받은 뒤에 그 페이지로 넘어갑니다(실패하면 그대로). */
      var jump = 0;
      if (siState.pendingPage) {
        jump = siState.pendingPage;
        siState.pendingPage = 0;
        siState.page = Math.min(jump, siPageCount());
        siState.openId = '';
        siState.closed = false;
        siState.suppressAuto = true;
        siState.autoBudget = 4;
      }
      if ($('#soloInline')) renderSoloInline();
      if (jump) siScrollListTop();
    }).catch(function () {
      siState.moreBusy = false;
      siState.moreErr = T('solo.siLoadFail');
      siState.pendingPage = 0;
      if ($('#soloInline')) renderSoloInline();
    });
  }

  /* 홈 전적 행 → 경기로그의 그 판 상세로 이동 */
  function openSoloMatch(key, id) {
    if (key && key !== state.player) selectPlayer(key);
    siState.openId = id || '';
    siState.closed = false;
    /* v3.67.8 — 페이지 넘김: 그 판이 2페이지 뒤에 있으면 그 페이지를 열어 줍니다. */
    var idx = -1;
    if (id) {
      /* v3.67.43 — 모드 필터 때문에 그 판이 가려지면 '전체'로 돌려놓고 찾습니다. */
      var allRows = siRows();
      for (var j = 0; j < allRows.length; j++) {
        if (allRows[j].matchId === id && state.mode !== 'all' && siModeOf(allRows[j]) !== state.mode) { state.mode = 'all'; break; }
      }
      var rows = siFiltered();
      for (var i = 0; i < rows.length; i++) if (rows[i].matchId === id) { idx = i; break; }
    }
    siState.page = idx >= 0 ? Math.floor(idx / SI_PER_PAGE) + 1 : 1;
    mtState.view = 'solo';
    store.set(MT_VIEW_KEY, 'solo');
    switchTab('solo');
    renderMatchLog();
    renderSoloInline();
    setTimeout(function () {
      var el = $('#soloInlineCard');
      if (el && el.scrollIntoView) {
        try { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (err) { el.scrollIntoView(); }
      }
    }, 90);
  }

  /* ================= 경기로그: 솔로랭크 | 공식 경기 ================= */
  var MT_VIEW_KEY = 'dk.signal.matchView';
  var MT_ID_KEY = 'dk.signal.matchId';
  var mtCache = {};
  var mtState = {
    /* v3.56.0 — '전적·기록' 탭의 3단 보기: solo(솔로랭크) | official(공식 경기) | records(기록실) */
    view: (function () {
      var v = store.get(MT_VIEW_KEY, 'solo');
      return (v === 'official' || v === 'records') ? v : 'solo';
    })(),
    id: store.get(MT_ID_KEY, ''),
    set: 0,
    loading: false,
    error: '',
    tried: {}
  };

  function mtOfficial() { return LIVE.official && LIVE.official.ok ? LIVE.official : null; }

  /* 최근 공식 경기(최신순) + 아직 안 끝난 다음 경기 */
  function mtList() {
    var off = mtOfficial();
    if (!off) return [];
    var out = [];
    var seen = {};
    function add(g) {
      if (!g || !g.id || seen[g.id]) return;
      seen[g.id] = true;
      out.push(g);
    }
    if (off.next) add(off.next);
    (off.recent || []).forEach(add);
    return out;
  }
  function mtFind(id) {
    var list = mtList();
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i];
    return null;
  }
  function mtDefaultId() {
    var list = mtList();
    if (!list.length) return '';
    var done = list.filter(function (g) { return g.state === 'completed'; });
    return (done[0] || list[0]).id;
  }
  function mtCurrentId() {
    if (mtState.id && mtFind(mtState.id)) return mtState.id;
    return mtDefaultId();
  }
  function mtCurrent() { return mtFind(mtCurrentId()); }
  function mtDetail() { return mtCache[mtCurrentId()] || null; }

  function mtTeamLabel(code, name) { return code || name || 'TBD'; }
  function mtHttps(url) { return String(url || '').replace(/^http:\/\//, 'https://'); }
  function mtLogo(t, cls) {
    if (!t) return '';
    var label = mtTeamLabel(t.code, t.name);
    var img = t.image ? '<img class="' + cls + '" src="' + esc(mtHttps(t.image)) + '" alt="' + esc(label) + '" loading="lazy">' : '';
    return '<span class="om-team' + (img ? ' has-img' : '') + '"><span class="om-code">' + esc(label) + '</span>' + img + '</span>';
  }
  function mtSetWin(set) {
    if (!set || set.win == null) return '';
    return '<span class="om-wl ' + (set.win ? 'is-w' : 'is-l') + '">' + esc(T(set.win ? 'mt.win' : 'mt.lose')) + '</span>';
  }

  /* v3.39.0 — 공식 경기 카드 날짜를 화면 언어로. 서버 date·weekday 는 한국어라(KST),
   * startIso 의 연·월·일로 다시 만들어 요일까지 그 언어로 씁니다(나라별 시간대 차이로 날짜가 밀리지 않게).
   * feedDate 는 연도까지 넣는 표기라 예전 카드('2026.11.06 (금)')와 정보량이 같습니다. */
  function mtCardDate(g) {
    var mm = /^(\d{4})-(\d{2})-(\d{2})/.exec(String((g && g.startIso) || ''));
    if (mm) return window.I18N.feedDate(new Date(Number(mm[1]), Number(mm[2]) - 1, Number(mm[3])));
    return (g && g.date) || '';
  }

  function mtPoolHTML() {
    var list = mtList();
    if (!list.length) return '';
    var cur = mtCurrentId();
    var head = '<div class="om-pool-hd"><b>' + esc(T('mt.poolTitle')) + '</b><span>' + esc(T(pk('mt.poolCount', list.length), { n: list.length })) + '</span></div>';
    var cards = list.map(function (g) {
      var opp = g.opponent || {};
      var oppLabel = mtTeamLabel(opp.code, opp.name);
      var done = g.state === 'completed';
      var score = done ? String(g.score || '').replace(/\s*:\s*/, ' : ') : T('mt.vsShort');
      var sub = [mtCardDate(g), g.weekday && !g.startIso ? '(' + g.weekday + ')' : ''].filter(Boolean).join(' ');
      var tag = blockText(g.block) || (done ? T('mt.doneTag') : T('mt.nextTag'));
      return '<button class="om-mc' + (String(g.id) === String(cur) ? ' is-on' : '') + '" type="button" role="tab" aria-selected="' + (String(g.id) === String(cur)) + '" data-om-match="' + esc(g.id) + '">' +
        '<span class="om-mc-top"><span>' + esc(leagueName(g.league) || 'LCK') + '</span><em>' + esc(tag) + '</em></span>' +
        '<span class="om-mc-mid"><b class="om-mc-dk">DK</b><b class="om-mc-sc">' + esc(score) + '</b><b class="om-mc-op">' + esc(oppLabel) + '</b></span>' +
        '<span class="om-mc-bot">' + esc(sub) + '</span>' +
      '</button>';
    }).join('');
    return '<section class="card om-pool-card">' + head + '<div class="om-pool" role="tablist" data-i18n-attr="aria-label:mt.poolAria" aria-label="' + esc(T('mt.poolAria')) + '">' + cards + '</div></section>';
  }

  function mtBarHTML() {
    var m = mtCurrent();
    var d = mtDetail();
    if (!m) return '';
    var opp = m.opponent || {};
    var caption = [leagueName(m.league), blockText(m.block), m.bo ? T('mt.bo', { n: m.bo }) : ''].filter(Boolean).join(' · ');
    var mid;
    if (m.state === 'completed' || (d && d.state === 'completed')) {
      var dkWins = (d && d.dk && d.dk.wins != null) ? d.dk.wins : (m.dk && m.dk.gameWins);
      var opWins = (d && d.opponent && d.opponent.wins != null) ? d.opponent.wins : (opp.gameWins);
      var outcome = (d && d.win != null) ? d.win : m.win;
      var chip = outcome == null ? '' : '<em class="' + (outcome ? 'is-w' : 'is-l') + '">' + esc(T(outcome ? 'mt.dkWin' : 'mt.dkLoss')) + '</em>';
      mid = '<div class="om-score"><b>' + esc(dkWins == null ? '-' : dkWins) + '</b><i>:</i><b>' + esc(opWins == null ? '-' : opWins) + '</b>' + chip + '</div>';
    } else {
      mid = '<div class="om-score is-vs"><b>' + esc(m.time || 'TBD') + '</b><em class="is-live">' + esc(T('mt.kst')) + '</em></div>';
    }
    /* 공식 POM (Leaguepedia MatchSchedule.MVP) — 스코어 바 아래에 배지로 붙입니다. */
    var pom = (d && d.pom && d.pom.name) ? scPomOf(d, mtSetOf(d)) : null;
    var pomBar = pom
      ? '<div class="om-pom-bar">' +
          '<span class="om-pom-k">🏆 ' + esc(T('mt.pomLabel')) + '</span>' +
          '<b class="om-pom-n">' + esc(pom.name) + '</b>' +
          (pom.champion ? '<span class="om-pom-s">' + esc(champText(pom.champion)) + (pom.kda ? ' · ' + esc(pom.kda) : '') + '</span>' : '') +
          '<span class="om-pom-t' + (pom.isOpp ? ' is-opp' : '') + '">' + esc(pom.team) + '</span>' +
        '</div>'
      : '';
    return '<section class="card om-bar-card">' +
      '<div class="om-bar">' +
        '<div class="om-side">' + mtLogo(m.dk || { code: 'DK' }, 'om-logo') + '<b>DK</b></div>' +
        '<div class="om-mid">' + mid + '<div class="om-cap">' + esc(caption || '') + '</div></div>' +
        '<div class="om-side is-r"><b>' + esc(mtTeamLabel(opp.code, opp.name)) + '</b>' + mtLogo(opp, 'om-logo') + '</div>' +
      '</div>' + pomBar +
    '</section>';
  }

  function mtSetsHTML() {
    var d = mtDetail();
    if (!d || !d.sets || !d.sets.length) return '';
    var cur = Number(mtState.set) || (d.sets[d.sets.length - 1] || {}).number;
    return '<div class="om-sets" role="tablist" data-i18n-attr="aria-label:mt.setAria" aria-label="' + esc(T('mt.setAria')) + '">' + d.sets.map(function (s) {
      var on = Number(s.number) === Number(cur);
      var side = s.dkSide === 'blue' ? '<span class="om-side-b is-blue">🔵 ' + esc(T('mt.blue')) + '</span>'
        : (s.dkSide === 'red' ? '<span class="om-side-b is-red">🔴 ' + esc(T('mt.red')) + '</span>' : '');
      return '<button class="om-set' + (on ? ' is-on' : '') + '" type="button" role="tab" aria-selected="' + on + '" data-om-set="' + esc(s.number) + '">' +
        '<span class="om-set-l"><b>' + esc(T('mt.setN', { n: s.number })) + '</b>' + mtSetWin(s) + '</span>' +
        '<span class="om-set-s">' + side + (s.duration ? '<span class="om-dur">' + esc(mtDur(s.duration)) + '</span>' : '') + '</span>' +
      '</button>';
    }).join('') + '</div>';
  }

  function mtDur(sec) {
    var m = Math.floor(Number(sec) / 60), s = Math.round(Number(sec) % 60);
    if (!Number.isFinite(m)) return '';
    return T('mt.duration', { m: m, s: (s < 10 ? '0' : '') + s });
  }

  function mtBanRow(team, side, bans, cls) {
    var items = (bans || []).map(function (b) {
      var key = champKey(b);
      return '<span class="om-ban"><img class="om-ban-img" src="' + esc(champImg(key)) + '" alt="' + esc(champText(b)) + '" loading="lazy"><i class="om-sl"></i><em>' + esc(champText(b)) + '</em></span>';
    }).join('');
    if (!items) items = '<span class="om-ban-empty">' + esc(T('mt.banEmpty')) + '</span>';
    return '<div class="om-ban-row ' + (cls || '') + '">' +
      '<span class="om-who">' + mtLogo(team, 'om-mini') + '<b>' + esc(mtTeamLabel(team && team.code, team && team.name)) + '</b><em>' + esc(T('mt.ban')) + '</em></span>' +
      '<span class="om-bans">' + items + '</span>' +
    '</div>';
  }

  function mtBanHTML() {
    var d = mtDetail();
    if (!d) return '';
    var m = mtCurrent() || {};
    var s = mtSetOf(d);
    if (!s) return '';
    var head = '<div class="om-ban-hd"><span class="om-eyebrow">BAN</span><b>' + esc(T('mt.banTitle', { n: s.number })) + '</b><span class="om-ban-sub">' + esc(T('mt.banSub')) + '</span></div>';
    var body = s.bans
      ? mtBanRow(d.dk || m.dk, 'dk', s.bans.dk, 'is-dk') + mtBanRow(d.opponent || m.opponent, 'opp', s.bans.opp, 'is-opp')
      : '<p class="om-note">' + esc(T('mt.banNone')) + '</p>';
    var foot = s.bans ? '<p class="om-src">' + esc(T('mt.banFrom')) + '</p>' : '';
    return '<section class="card om-ban-card">' + head + body + foot + '</section>';
  }

  function mtSetOf(d) {
    if (!d || !d.sets || !d.sets.length) return null;
    var cur = Number(mtState.set);
    for (var i = 0; i < d.sets.length; i++) if (Number(d.sets[i].number) === cur) return d.sets[i];
    return d.sets[d.sets.length - 1];
  }

  /* ---------- 공식 경기 · 10명 한눈에 (2안) ----------
   * 한 카드에 두 팀 5인을 위아래(데스크톱은 좌우 2열)로 놓고,
   * 맨 위에 킬·골드·드래곤·바론 `DK : 상대` 비교 바를 둡니다. */
  function mtCrowHTML(p, isOpp, pomName) {
    var app = p.key ? calPlayer(p.key) : null;
    var name = app ? pName(app) : p.player;
    var share = p.damageShare == null ? null : p.damageShare;
    var pick = (p.key && p.key === myPick) ? ' is-pick' : '';
    var isPom = !!pomName && normChamp(p.player) === normChamp(pomName);
    return '<div class="om-crow' + (isOpp ? ' is-opp' : '') + pick + (isPom ? ' is-pom' : '') + '">' +
      '<span class="om-cchamp"><img src="' + esc(champImg(champKey(p.champion))) + '" alt="' + esc(champText(p.champion)) + '" loading="lazy"></span>' +
      '<span class="om-cid"><b>' + esc(name) + (isPom ? '<i class="om-pom-b">🏆 POM</i>' : '') + '</b><span>' + esc(champText(p.champion)) + ' · ' + esc(roleText(p.role)) +
        '<span class="om-cx"> · CS ' + esc(p.cs) + '</span></span></span>' +
      '<span class="om-ckda"><b>' + esc(p.k) + '</b><i>/</i><b class="d">' + esc(p.d) + '</b><i>/</i><b>' + esc(p.a) + '</b></span>' +
      '<span class="om-csh"><b>' + (share == null ? '–' : esc(share) + '%') + '</b>' +
        '<i class="om-cbar"><i style="width:' + Math.max(2, Math.min(100, (share || 0) * 2.94)) + '%"></i></i></span>' +
    '</div>';
  }

  function mtTeamBlockHTML(team, code, side, list, isOpp, pomName) {
    var sideTxt = side === 'blue' ? T('mt.sideBlue') : (side === 'red' ? T('mt.sideRed') : '');
    var rows = (list || []).length
      ? list.map(function (p) { return mtCrowHTML(p, isOpp, pomName); }).join('')
      : '<p class="om-note">' + esc(T('mt.noStats')) + '</p>';
    return '<div class="om-tb' + (isOpp ? ' is-opp' : '') + '">' +
      '<div class="om-tb-hd">' + mtLogo(team, 'om-tb-logo') + '<b>' + esc(code) + '</b>' +
        (sideTxt ? '<span class="om-tb-side">' + esc(sideTxt) + '</span>' : '') +
      '</div>' + rows +
    '</div>';
  }

  function mtBoardHTML() {
    var d = mtDetail();
    if (!d) return '';
    var s = mtSetOf(d);
    if (!s) return '';
    var m = mtCurrent() || {};
    var dkTeam = d.dk || m.dk || { code: 'DK' };
    var oppTeam = d.opponent || m.opponent || {};
    var oppCode = mtTeamLabel(oppTeam.code, oppTeam.name);
    var t = s.team || {};
    var tk = t.dk || {};
    var to = t.opp || {};
    function cell(label, a, b) {
      return '<span class="om-h2c"><em>' + esc(label) + '</em><span class="om-h2v"><b>' +
        esc(a == null ? '-' : a) + '</b><i>:</i><b class="is-opp">' + esc(b == null ? '-' : b) + '</b></span></span>';
    }
    var hasTeam = tk.kills != null || to.kills != null;
    var h2h = hasTeam
      ? '<div class="om-h2h" role="group" aria-label="' + esc(T('mt.bothAria')) + '">' +
          cell(T('mt.oKill'), tk.kills, to.kills) +
          cell(T('mt.oGold'), (Number(tk.gold) / 1000).toFixed(1) + 'k', (Number(to.gold) / 1000).toFixed(1) + 'k') +
          cell(T('mt.oDragon'), tk.dragons, to.dragons) +
          cell(T('mt.oBaron'), tk.barons, to.barons) +
        '</div>'
      : '';
    var note = (s.players || []).some(function (p) { return !p.key; })
      ? '<p class="om-note">' + esc(T('mt.rosterNote')) + '</p>' : '';
    return '<section class="card om-board-card om-opt2">' +
      '<div class="om-board-hd"><b>5 : 5 <em>' + esc(T('mt.bothStats')) + '</em></b>' +
        '<span>' + esc(T('mt.bothSub', { n: s.number })) + '</span></div>' +
      h2h +
      '<div class="om-duo">' +
        mtTeamBlockHTML(dkTeam, 'DK', s.dkSide, s.players, false, d.pom && d.pom.name) +
        mtTeamBlockHTML(oppTeam, oppCode, s.oppSide, s.oppPlayers, true, d.pom && d.pom.name) +
      '</div>' + note +
    '</section>';
  }

  function mtVodHTML() {
    var d = mtDetail();
    if (!d || !d.vod || !d.vod.url) return '';
    return '<a class="om-vod" href="' + esc(d.vod.url) + '" target="_blank" rel="noopener">' + esc(T('mt.vod')) + ' ↗</a>';
  }

  function renderOfficialPane() {
    var host = $('#officialPane');
    if (!host) return;
    if (mtState.view !== 'official') return;
    var list = mtList();
    if (!LIVE.official) {
      host.innerHTML = '<section class="card om-empty"><p>' + esc(T('mt.loading')) + '</p></section>';
      return;
    }
    if (!list.length) {
      host.innerHTML = '<section class="card om-empty"><div class="eyebrow">OFFICIAL MATCH</div><h3 class="card-title">' + esc(T('mt.emptyTitle')) + '</h3>' +
        '<p class="om-note">' + esc(T('mt.emptyNote')) + '</p>' +
        '<a class="ghost-btn om-empty-go" href="https://lolesports.com/ko-KR/schedule" target="_blank" rel="noopener">' + esc(T('mt.emptyCta')) + ' ↗</a></section>';
      return;
    }
    var cur = mtCurrent();
    var need = mtCurrentId();
    /* 아직 불러오지 않은 경기면 한 번 부릅니다 (renderOfficialPane → loadMatch 는 다시 그리지 않음) */
    if (need && !mtCache[need] && !mtState.loading && !mtState.tried[need]) {
      mtState.tried[need] = true;
      mtState.loading = true;
      apiGet('./api/match?id=' + encodeURIComponent(need) + '&lang=' + lang()).then(function (d) {
        mtState.loading = false;
        if (d && d.ok) mtCache[need] = d;
        else mtState.error = (d && d.error) || T('mt.loadFail');
        if (mtCache[need]) mtState.set = (mtCache[need].sets[mtCache[need].sets.length - 1] || {}).number || 0;
        if (mtState.view === 'official') renderOfficialPane();
      }).catch(function () {
        mtState.loading = false;
        mtState.error = T('mt.loadFail');
        if (mtState.view === 'official') renderOfficialPane();
      });
    }
    var d = mtDetail();
    /* 왼쪽 = 경기 목록 · 스코어 · 밴 / 오른쪽 = 세트 · 5인 스탯 (데스크톱 2열) */
    var left = mtPoolHTML() + mtBarHTML();
    var right = '';
    if (mtState.loading && !d) {
      right = '<section class="card om-empty"><p>' + esc(T('mt.loading')) + '</p></section>';
    } else if (mtState.error && !d) {
      right = '<section class="card om-empty"><p>' + esc(mtState.error) + '</p><button class="ghost-btn" type="button" data-om-retry="1">' + esc(T('mt.retry')) + '</button></section>';
    } else if (d) {
      if (d.sets && d.sets.length) {
        right = mtSetsHTML() + mtBoardHTML();
        left += mtBanHTML();
      } else {
        right = '<section class="card om-empty"><p>' + esc(T('mt.beforeNote')) + '</p>' + mtVodHTML() + '</section>';
      }
    }
    var html = '<div class="om-feed"><div class="om-col-a">' + left + '</div><div class="om-col-b">' + right + '</div></div>';
    if (d && d.vod) html += '<div class="om-vod-row">' + mtVodHTML() + '</div>';
    if (d) html += '<p class="om-src om-src-foot">' + esc(T('mt.source')) + '</p>';
    host.innerHTML = html;
  }

  function renderMatchLog() {
    var sw = $('#matchSwitch');
    var solo = $('#soloPane');
    var off = $('#officialPane');
    var meta = $('#soloPanelMeta');
    if (sw) {
      $$('#matchSwitch [data-match-view]').forEach(function (b) {
        var on = b.getAttribute('data-match-view') === mtState.view;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-selected', String(on));
      });
    }
    if (meta) {
      meta.textContent = mtState.view === 'official' ? T('mt.panelSub')
        : (mtState.view === 'records' ? T('records.sub')
          : T('solo.panelMetaMerged', { name: pName(current()), c: mergedAcctCount(current()), n: siRows().length }));
    }
    if (solo) solo.hidden = mtState.view !== 'solo';
    if (off) off.hidden = mtState.view !== 'official';
    /* v3.56.0 — 기록실(시즌 기록)은 같은 탭 안 3번째 보기입니다. */
    var rec = $('#recordsPane');
    if (rec) rec.hidden = mtState.view !== 'records';
    if (mtState.view === 'official') renderOfficialPane();
    /* v3.67.43 — 전적·기록 > 솔로랭크가 실제로 보일 때만 칼바람 목록을 확인합니다(120초 캐시). */
    if (mtState.view === 'solo' && state.tab === 'solo') { siAramEnsure(); siArenaEnsure(); }
  }

  function mtSetView(view) {
    mtState.view = (view === 'official' || view === 'records') ? view : 'solo';
    store.set(MT_VIEW_KEY, mtState.view);
    renderMatchLog();
  }

  function mtSelect(id, opts) {
    if (!id) return;
    mtState.id = id;
    store.set(MT_ID_KEY, id);
    mtState.error = '';
    mtState.set = 0;
    var hit = mtCache[id];
    if (hit) mtState.set = (hit.sets[hit.sets.length - 1] || {}).number || 0;
    if (opts && opts.view !== false) mtSetView('official');
    renderMatchLog();
  }

  function renderRoster() {
    var host = $('#rosterList');
    if (!host) return;
    host.innerHTML = PLAYERS.map(function (p) {
      return '<li><button class="roster-row' + (p.key === state.player ? ' is-active' : '') + '" type="button" data-player="' + p.key + '">' +
        '<span class="r-pos">' + p.pos + '</span>' +
        '<span class="r-name">' + pName(p) + ' <em>' + pReal(p) + '</em></span>' +
        '<span class="r-note">' + (ROSTER_NOTES[p.key] || '') + '</span></button></li>';
    }).join('');
  }

  /* ---------- 공식일정 탭 ---------- */
  function renderSeason() {
    var host = $('#seasonPath');
    if (!host) return;
    host.innerHTML = SEASON_2027.map(function (s) {
      return '<li class="season-row">' +
        '<span class="s-no">' + s.no + '</span>' +
        '<span class="s-body"><b>' + L(s.name) + '</b><span>' + L(s.note) + '</span></span>' +
        '<span class="s-side">' + L(s.host) + '</span>' +
      '</li>';
    }).join('');
  }

  function renderOfficial() {
    renderSeason();
    renderNextCard();
    renderOfficialRecent();
    var list = $('#officialList');
    if (list) {
      list.innerHTML = PLAYERS.map(function (p) {
        return '<li><button class="official-row" type="button" data-player="' + p.key + '">' +
          '<span class="of-name">' + pName(p) + '<em>' + p.pos + '</em></span>' +
          '<span class="of-match">' + p.official.team + ' <b>' + p.official.score + '</b> ' + p.official.opp + '</span>' +
          '<span class="of-stage">' + L(p.official.stage) + ' · ' + L(p.official.date) + '</span>' +
        '</button></li>';
      }).join('');
    }
  }

  /* ---------- 기록실 탭 ---------- */
  /* ---------- 기록실: 선수 기본 정보(생일·데뷔일) ---------- */
  function ageOf(iso) {
    var b = isoDate(iso);
    if (!b) return null;
    var now = new Date();
    var age = now.getFullYear() - b.getFullYear();
    if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) age--;
    return age;
  }
  function daysSince(iso) {
    var t = isoDate(iso);
    if (!t) return null;
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((today - t) / 86400000) + 1;
  }
  function fmtDays(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function recordsProfileHTML(p) {
    var rows = '';
    var age = ageOf(p.birthday);
    var b = nextBirthday(p.birthday);
    if (p.birthday) {
      rows += '<li class="rec-pf">' +
        '<span class="pf-ico" aria-hidden="true">🎂</span>' +
        '<span class="pf-body"><b>' + esc(T('records.birthday')) + '</b>' +
          '<span>' + esc(T('records.birthdayValue', { date: p.birthday, age: age })) + '</span></span>' +
        '<span class="pf-tag">' + ddayText(b ? b.days : 0) + '</span>' +
      '</li>';
    }
    if (p.debut) {
      var days = daysSince(p.debut);
      var a = nextAnniversary(p.debut);
      var tag = '';
      if (a && a.years > 0) {
        tag = a.days === 0
          ? T('records.debutToday', { n: a.years })
          : T('records.debutUpcoming', { n: a.years, d: a.days });
      }
      rows += '<li class="rec-pf is-debut">' +
        '<span class="pf-ico" aria-hidden="true">🎉</span>' +
        '<span class="pf-body"><b>' + esc(T('records.debut')) + '</b>' +
          '<span>' + esc(T('records.debutValue', { date: p.debut, days: fmtDays(days) })) + '</span>' +
          '<i class="pf-note">' + esc(L(p.debutNote)) + '</i></span>' +
        (tag ? '<span class="pf-tag is-years">' + esc(tag) + '</span>' : '') +
      '</li>';
    }
    return rows;
  }

  /* =========================================================================
     v3.59.0 — 기록실 3화면 (📊 통산 리포트 · 🏆 챔피언 도감 · 📚 시즌 책장)
     - 데이터: career.js 정적 번들(window.CAREER)만 씁니다. 서버·Redis 호출 0회.
     - 선수 포인트 컬러: --pc 계열(도란 노랑 · 카나비 파랑 · 쇼메이커 민트 · 스매쉬 보라 · 딜라이트 핑크).
     - 2026 시즌 소속과 2027 DK 로스터를 화면에서 구분해 표기합니다.
     ========================================================================= */
  var RC_VIEW_KEY = 'dk.signal.rc.view';
  var RC = {
    view: 'report',     /* report | dex | shelf */
    all: false,         /* 도감·책장의 '전체 5인' */
    cmp: false,         /* 통산 리포트의 '5인 비교' */
    champ: null,        /* ⚡ 한 장 점등에서 고른 챔피언 */
    year: null,         /* 시즌 책장에서 펼친 연도 */
    more: 16,           /* 도감 그리드 더보기 */
    lockAll: false,     /* 미수집 챔피언 전체 보기 */
    topMore: false,     /* 모스트 픽 전체 보기 */
    lastPlayer: ''
  };
  (function () {
    try {
      var v = store.get(RC_VIEW_KEY, 'report');
      if (v === 'dex' || v === 'shelf') RC.view = v;
    } catch (e) {}
  })();

  function rcD() { return window.CAREER || null; }
  function rcP(id) { var d = rcD(); return d && d.players ? d.players[id] : null; }
  function rcNum(n) { return String(n == null ? 0 : n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function rcPct(v) { return (Math.round((Number(v) || 0) * 10) / 10).toFixed(1) + '%'; }
  function rcPctInt(v) { return Math.round(Number(v) || 0) + '%'; }
  function rcChampName(c) { return lang() === 'ko' ? (c.ko || c.en || c.key) : (c.en || c.key); }
  function rcChampImg(key) {
    var base = (typeof DD_CDN !== 'undefined' ? DD_CDN : 'https://ddragon.leagueoflegends.com/cdn/16.23.1');
    return base + '/img/champion/' + encodeURIComponent(key) + '.png';
  }
  function rcSplash(key) {
    /* 스플래시는 버전 없는 /cdn 경로에만 있습니다(버전 경로는 403). */
    var base = (typeof DD_CDN !== 'undefined' ? DD_CDN : 'https://ddragon.leagueoflegends.com/cdn/16.23.1').replace(/\/cdn\/[0-9.]+$/, '/cdn');
    return base + '/img/champion/splash/' + encodeURIComponent(key) + '_0.jpg';
  }
  var RC_TEAM = {
    'Griffin': { ko: '그리핀', short: '그리핀', en: 'Griffin' },
    'DRX (DragonX)': { ko: 'DRX', short: 'DRX', en: 'DRX' },
    'DRX': { ko: 'DRX', short: 'DRX', en: 'DRX' },
    'KT Rolster': { ko: 'kt 롤스터', short: 'kt', en: 'KT' },
    'Gen.G': { ko: '젠지', short: '젠지', en: 'Gen.G' },
    'Hanwha Life Esports': { ko: '한화생명', short: '한화', en: 'HLE' },
    'T1': { ko: 'T1', short: 'T1', en: 'T1' },
    'T1 (1군)': { ko: 'T1', short: 'T1', en: 'T1' },
    'Dplus Kia': { ko: '디플러스 기아', short: 'DK', en: 'DK' },
    'DWG KIA': { ko: 'DWG KIA', short: 'DWG', en: 'DWG' },
    'DAMWON Gaming': { ko: '담원 게이밍', short: 'DWG', en: 'DWG' },
    'JD Gaming': { ko: 'JD Gaming', short: 'JDG', en: 'JDG' },
    'Top Esports': { ko: 'Top Esports', short: 'TES', en: 'TES' },
    'Fredit BRION': { ko: '프레딧 브리온', short: 'BRO', en: 'BRO' },
    'T1 Rookies': { ko: 'T1 루키즈', short: 'T1R', en: 'T1R' },
    'T1 Challengers': { ko: 'T1 챌린저스', short: 'T1C', en: 'T1C' },
    'T1 Esports Academy': { ko: 'T1 아카데미', short: 'T1A', en: 'T1A' },
    'Seoul': { ko: '서울', short: '서울', en: 'Seoul' }
  };
  function rcTeamName(t) { var m = RC_TEAM[t]; return m ? (lang() === 'ko' ? m.ko : (m.en || t)) : t; }
  function rcTeamShort(t) { var m = RC_TEAM[t]; return m ? (lang() === 'ko' ? m.short : (m.en || t)) : String(t || '').slice(0, 5); }
  function rcTeamKey(t) {
    if (t === 'DRX (DragonX)') return 'DRX';
    if (t === 'T1 (1군)') return 'T1';
    return t;
  }
  var RC_ACADEMY = /Rookies|Challengers|Academy|아카데미/i;

  function rcPlace(place, placeKo) {
    if (lang() === 'ko') return placeKo || place;
    var p = String(place || '');
    if (p === '1') return T('rc.pl1');
    if (p === '2') return T('rc.pl2');
    if (p === '3') return T('rc.pl3');
    if (p === '4') return T('rc.pl4');
    if (p === '3-4') return T('rc.plTop4');
    if (p === '5-8' || p === '5-6') return T('rc.plTop8');
    if (p === 'Q') return T('rc.plQ');
    return p;
  }

  /* 그 해 가장 많이 뛴 팀 (1군 팀 역사에 있는 팀을 우선) */
  function rcYearTeam(y, p) {
    var list = (y.teams || []).slice().sort(function (a, b) { return b.games - a.games; });
    if (!list.length) return null;
    /* 1군 연도에는 아카데미·루키즈·챌린저스보다 1군 팀을 먼저 보여 줍니다. */
    if (y.lvl !== 'tier2') {
      for (var k = 0; k < list.length; k++) {
        if (!RC_ACADEMY.test(list[k].team) && list[k].games > 0) return list[k];
      }
    }
    return list[0];
  }

  /* ---------- 선수 선택 그리드 (3열 × 2줄) ---------- */
  function rcWhoHTML(mode) {
    var out = '<div class="rc-who" role="group" aria-label="' + esc(T('rc.whoAria')) + '">';
    if (mode !== 'report') {
      out += '<button class="rc-p is-all' + (RC.all ? ' is-on' : '') + '" type="button" data-rc-all="1" aria-pressed="' + (RC.all ? 'true' : 'false') + '">' +
        '<span class="rc-av" aria-hidden="true">5</span>' +
        '<span class="rc-pn">' + esc(T('rc.all')) + '</span>' +
        '<span class="rc-pr">' + esc(T('rc.allPicks')) + '</span>' +
        '<span class="rc-pc">' + rcNum(mode === 'shelf' ? PLAYERS.reduce(function (n, x) { var c = rcP(x.key); return n + (c ? c.years.length : 0); }, 0) : rcD().unionTier1) + '</span></button>';
    }
    PLAYERS.forEach(function (pl) {
      var cp = rcP(pl.key);
      if (!cp) return;
      var on = !RC.all && pl.key === state.player && !(mode === 'report' && RC.cmp);
      var cnt = mode === 'shelf' ? cp.years.length : cp.career.uniqueChampions;
      var sub = mode === 'shelf' ? T('rc.seasonsN', { n: cp.years.length }) : T('rc.champsN', { n: rcNum(cnt) });
      out += '<button class="rc-p' + (on ? ' is-on' : '') + '" type="button" data-p="' + pl.key + '" data-rc-p="' + pl.key + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        '<span class="rc-av" aria-hidden="true">' + esc(pAvatar(pl)) + '</span>' +
        '<span class="rc-pn">' + esc(pName(pl)) + '</span>' +
        '<span class="rc-pr">' + esc(roleText(cp.role)) + '</span>' +
        '<span class="rc-pc">' + (mode === 'shelf' ? cp.years.length : rcNum(cnt)) + '</span></button>';
    });
    if (mode === 'report') {
      out += '<button class="rc-p is-all' + (RC.cmp ? ' is-on' : '') + '" type="button" data-rc-cmp="1" aria-pressed="' + (RC.cmp ? 'true' : 'false') + '">' +
        '<span class="rc-av" aria-hidden="true">👥</span>' +
        '<span class="rc-pn">' + esc(T('rc.cmp')) + '</span>' +
        '<span class="rc-pr">' + esc(T('rc.cmpSub')) + '</span></button>';
    }
    return out + '</div>';
  }

  /* ---------- 승률 링 ---------- */
  function rcRingHTML(pct, label, cls) {
    var r = 26, c = 2 * Math.PI * r;
    var dash = (c * Math.max(0, Math.min(100, pct)) / 100).toFixed(1);
    return '<div class="rc-ring' + (cls ? ' ' + cls : '') + '">' +
      '<svg viewBox="0 0 62 62" aria-hidden="true">' +
        '<circle class="rg-bg" cx="31" cy="31" r="' + r + '"></circle>' +
        '<circle class="rg-fg" cx="31" cy="31" r="' + r + '" stroke-dasharray="' + dash + ' ' + c.toFixed(1) + '"></circle>' +
      '</svg>' +
      '<span class="rg-tx"><b>' + rcPct(pct) + '</b><span>' + esc(label) + '</span></span></div>';
  }

  /* ---------- 연도 차트 (막대=연간 경기, 선=연도별 챔피언 폭) ---------- */
  function rcChartHTML(rows, opt) {
    opt = opt || {};
    var W = 340, H = 152, pl = 8, pr = 8, pt = 20, pb = 22;
    var iw = W - pl - pr, ih = H - pt - pb;
    var n = rows.length || 1;
    var step = iw / n;
    var maxG = 1, maxU = 1;
    rows.forEach(function (r) { maxG = Math.max(maxG, r.games || 0); maxU = Math.max(maxU, r.uniq || 0); });
    if (opt.sum) maxG = Math.max(maxG, 1);
    var s = '<div class="rc-ch">' + (opt.title ? '<h4>' + esc(opt.title) + '</h4>' : '') +
      '<span>' + esc(opt.range || '') + '</span></div>';
    s += '<svg class="rc-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(opt.aria || '') + '">';
    /* 가로 기준선 */
    for (var g = 0; g < 3; g++) {
      var gy = pt + ih - (ih * (g + 1) / 3);
      s += '<line class="' + (g === 2 ? 'ax' : 'axd') + '" x1="' + pl + '" y1="' + gy.toFixed(1) + '" x2="' + (W - pr) + '" y2="' + gy.toFixed(1) + '"></line>';
    }
    var pts = [];
    rows.forEach(function (r, i) {
      var cx = pl + step * i + step / 2;
      var bw = Math.min(step * 0.46, 26);
      var bh = ih * (r.games || 0) / maxG;
      var on = r.on ? ' is-on' : '';
      var t2 = r.lvl === 'tier2' ? ' is-t2' : '';
      if (bh > 0.6) {
        s += '<rect class="bar' + t2 + on + '" x="' + (cx - bw / 2).toFixed(1) + '" y="' + (pt + ih - bh).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="3"></rect>';
      }
      if (opt.line && r.uniq) {
        var ly = pt + ih - ih * r.uniq / maxU;
        pts.push({ x: cx, y: ly, u: r.uniq, on: r.on, t2: r.lvl === 'tier2' });
      }
      s += '<text class="y' + on + '" x="' + cx.toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + String(r.y).slice(2) + '</text>';
    });
    if (pts.length) {
      var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1); }).join(' ');
      s += '<path class="ln" d="' + d + '"></path>';
      pts.forEach(function (p) {
        s += '<circle class="pt' + (p.on ? ' pt-h' : '') + '" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (p.on ? 3.4 : 2.6) + '"></circle>';
        s += '<text class="v' + (p.on ? ' is-on' : (p.t2 ? ' is-t2' : '')) + '" x="' + p.x.toFixed(1) + '" y="' + (p.y - 6).toFixed(1) + '" text-anchor="middle">' + p.u + '</text>';
      });
    }
    s += '</svg>';
    s += '<div class="rc-legend">' + (opt.line ? '<span><i class="lg-l"></i>' + esc(T('rc.legChamp')) + '</span>' : '') +
      '<span><i class="lg-b"></i>' + esc(opt.barLabel || T('rc.legGames')) + '</span></div>';
    return s;
  }

  /* ---------- ① 통산 리포트 ---------- */
  function rcReportHTML() {
    var d = rcD();
    if (!d) return '<p class="rc-empty">' + esc(T('rc.noData')) + '</p>';
    var out = rcWhoHTML('report');
    if (RC.cmp) return out + rcCompareHTML();
    var cp = rcP(state.player) || rcP('doran');
    var pl = player(cp.id);
    var y0 = cp.years[0].y, y1 = cp.years[cp.years.length - 1].y;
    var sig = cp.champs[0];
    var cg = cp.career;

    /* 시그니처 스플래시 히어로 */
    out += '<section class="rc-hero" data-p="' + cp.id + '">' +
      '<div class="rc-splash' + (sig ? '' : ' is-none') + '"' + (sig ? ' style="background-image:url(\'' + rcSplash(sig.key) + '\')"' : '') + '>' +
        '<div class="rc-sp-top">' +
          '<span class="rc-sp-tag">SIGNATURE PICK</span>' +
          '<span class="rc-sp-range">' + y0 + '–' + y1 + '</span>' +
        '</div>' +
        '<div class="rc-sp-body">' +
          '<b class="rc-sp-name">' + esc(sig ? rcChampName(sig) : pName(pl)) + '</b>' +
          '<span class="rc-sp-line"><i class="rc-dot"></i>' + esc(T('rc.sigLine', {
            name: pName(pl), role: roleText(cp.role), picks: sig ? sig.picks : 0, wr: sig ? rcPct(sig.wr) : '0.0%'
          })) + '</span>' +
          '<div class="rc-sp-stats">' +
            '<span class="rc-stat"><b>' + rcNum(cg.games) + '</b><span>' + esc(T('rc.heroGames')) + '</span></span>' +
            '<span class="rc-stat"><b>' + rcNum(cg.uniqueChampions) + '</b><span>' + esc(T('rc.heroChamps')) + '</span></span>' +
            '<span class="rc-stat is-w"><b>' + rcNum(cg.wins) + '</b><span>' + esc(T('rc.wins')) + '</span></span>' +
            '<span class="rc-stat is-l"><b>' + rcNum(cg.losses) + '</b><span>' + esc(T('rc.losses')) + '</span></span>' +
            rcRingHTML(cg.winRate, T('rc.winRate')) +
          '</div>' +
        '</div>' +
      '</div></section>';

    /* 커리어 타임라인 */
    /* 팀 구간은 계약 날짜가 아니라 실제로 뛴 연도(years[].teams)로 적습니다.
     * (예: 2018-12 계약한 Griffin 은 2019년부터 — '2018–19' 로 보이지 않게) */
    var yearTeams = {};
    cp.years.forEach(function (v) {
      (v.teams || []).forEach(function (t) {
        if (!t.games) return;
        var tk = rcTeamKey(t.team);
        (yearTeams[tk] = yearTeams[tk] || []).push(v.y);
      });
    });
    var chips = '';
    var lastY = cp.years[cp.years.length - 1].y;
    (cp.teams || []).forEach(function (t) {
      var ys = (yearTeams[rcTeamKey(t.team)] || []).slice().sort(function (a, b) { return a - b; });
      var now = t.team === cp.teamNow;
      var a, label;
      if (ys.length) {
        a = ys[0];
        var b = ys[ys.length - 1];
        label = rcTeamName(t.team) + ' ' + a + (b !== a ? '–' + String(b).slice(2) : '');
        if (now && b >= lastY) label = rcTeamName(t.team) + ' ' + a + '–';
      } else {
        a = now ? 2027 : String(t.start || '').slice(0, 4);
        label = rcTeamName(t.team) + ' ' + a + (now ? '–' : '');
      }
      chips += '<span class="rc-team' + (now ? ' is-now' : '') + '"><i></i>' + esc(label) + '</span>';
    });
    var rows = cp.years.map(function (y) {
      return { y: y.y, games: y.lvl === 'tier2' ? y.gamesAll : y.games, uniq: y.lvl === 'tier2' ? y.uniqAll : y.uniq, lvl: y.lvl, on: y.y === y1 };
    });
    out += '<section class="card rc-card" data-p="' + cp.id + '">' +
      '<div class="rc-ch"><h4>' + esc(T('rc.timeline')) + '</h4><span>' + y0 + '–' + y1 + '</span></div>' +
      '<div class="rc-teamrow">' + chips + '</div>' +
      rcChartHTML(rows, { line: true, title: '', range: '', aria: T('rc.chartAria', { name: pName(pl) }) }) +
    '</section>';

    /* 모스트 픽 */
    var show = RC.topMore ? cp.champs.length : Math.min(6, cp.champs.length);
    var tops = '';
    cp.champs.slice(0, show).forEach(function (c, i) {
      tops += '<div class="rc-tp">' +
        '<span class="im"><img src="' + rcChampImg(c.key) + '" alt="" loading="lazy" decoding="async" onerror="this.style.display=\'none\'"><span class="no">' + (i + 1) + '</span></span>' +
        '<span class="bd"><span class="nm">' + esc(rcChampName(c)) + '</span>' +
          '<span class="sb"><span class="pk">' + esc(T('rc.picksN', { n: c.picks })) + '</span><span class="wr">' + rcPct(c.wr) + '</span></span>' +
          '<span class="br"><i style="width:' + Math.min(100, c.wr) + '%"></i></span></span>' +
      '</div>';
    });
    out += '<section class="card rc-card" data-p="' + cp.id + '">' +
      '<div class="rc-ch"><h4>' + esc(T('rc.mostPicks')) + '</h4><span>' + esc(T('rc.mostPicksSub')) + '</span></div>' +
      '<div class="rc-top">' + tops + '</div>' +
      (cp.champs.length > 6
        ? '<button class="rc-more" type="button" data-rc-topmore="1">' + esc(RC.topMore ? T('rc.collapse') : T('rc.moreN', { n: cp.champs.length - 6 })) + '</button>'
        : '') +
      rcInsightHTML(cp) +
    '</section>';

    out += '<p class="rc-src">' + esc(T('rc.src', { dd: d.dd, date: d.asOf })) + '</p>';
    return out;
  }

  function rcInsightHTML(cp) {
    if (!cp.champs.length) return '';
    var best = cp.years.slice().sort(function (a, b) { return (b.uniqAll || b.uniq) - (a.uniqAll || a.uniq); })[0];
    var top = cp.champs.slice(0, 3);
    var picks = top.reduce(function (s, c) { return s + c.picks; }, 0);
    var share = cp.career.games ? Math.round(picks / cp.career.games * 1000) / 10 : 0;
    return '<p class="rc-insight">📈 ' + esc(T('rc.insight', {
      year: best.y, n: best.uniqAll || best.uniq,
      names: top.map(rcChampName).join(' · '), share: rcPct(share)
    })) + '</p>';
  }

  /* 5인 비교 */
  function rcCompareHTML() {
    var list = PLAYERS.map(function (pl) { return rcP(pl.key); }).filter(Boolean);
    var maxG = Math.max.apply(null, list.map(function (c) { return c.career.games; }));
    var maxU = Math.max.apply(null, list.map(function (c) { return c.career.uniqueChampions; }));
    function rowsHTML(val, max, fmt) {
      var s = '';
      list.forEach(function (cp) {
        var v = val(cp);
        s += '<div class="rc-cmp-row" data-p="' + cp.id + '">' +
          '<span class="rc-cmp-who"><span class="rc-av">' + esc(pAvatar(player(cp.id))) + '</span><b>' + esc(pName(player(cp.id))) + '</b></span>' +
          '<span class="rc-cmp-bar"><i style="width:' + Math.max(3, Math.round(v / max * 100)) + '%"></i></span>' +
          '<span class="rc-cmp-v">' + esc(fmt(v)) + '</span></div>';
      });
      return s;
    }
    var tags = '';
    list.forEach(function (cp) {
      var sig = cp.champs[0];
      tags += '<span class="rc-tag" data-p="' + cp.id + '">' + esc(pName(player(cp.id))) + ' · ' + esc(sig ? rcChampName(sig) : '-') + ' ' + (sig ? sig.picks : 0) + '</span>';
    });
    return '<section class="card rc-card">' +
      '<div class="rc-ch"><h4>' + esc(T('rc.cmpTitle')) + '</h4><span>' + esc(T('rc.cmpNote')) + '</span></div>' +
      '<div class="rc-ch" style="margin:2px 0 0"><h4 style="font-size:calc(10.6px * var(--fs))">' + esc(T('rc.cmpGames')) + '</h4></div>' +
      rowsHTML(function (c) { return c.career.games; }, maxG, rcNum) +
      '<div class="rc-ch" style="margin:10px 0 0"><h4 style="font-size:calc(10.6px * var(--fs))">' + esc(T('rc.cmpWr')) + '</h4></div>' +
      rowsHTML(function (c) { return c.career.winRate; }, 100, rcPct) +
      '<div class="rc-ch" style="margin:10px 0 0"><h4 style="font-size:calc(10.6px * var(--fs))">' + esc(T('rc.cmpUniq')) + '</h4></div>' +
      rowsHTML(function (c) { return c.career.uniqueChampions; }, maxU, rcNum) +
      '<div class="rc-cmp-sub">' + tags + '</div>' +
      '<p class="rc-src">' + esc(T('rc.cmpFoot')) + '</p>' +
    '</section>';
  }

  /* ---------- ② 챔피언 도감 ---------- */
  function rcAllChampMap() {
    var map = {};
    PLAYERS.forEach(function (pl) {
      var cp = rcP(pl.key);
      if (!cp) return;
      cp.champs.forEach(function (c) {
        if (c.picks <= 0) return;
        if (!map[c.key]) map[c.key] = { key: c.key, ko: c.ko, en: c.en, picks: 0, wins: 0 };
        map[c.key].picks += c.picks;
        map[c.key].wins += c.wins;
      });
    });
    (rcD().never || []).forEach(function (c) {
      if (!map[c.key]) map[c.key] = { key: c.key, ko: c.ko, en: c.en || c.key, picks: 0, wins: 0 };
    });
    return map;
  }
  function rcDexList(all) {
    if (!all) {
      var cp = rcP(state.player) || rcP('doran');
      return cp.champs.filter(function (c) { return c.picks > 0; });
    }
    var map = rcAllChampMap();
    var list = Object.keys(map).map(function (k) {
      var o = map[k];
      o.wr = o.picks ? Math.round(o.wins / o.picks * 1000) / 10 : 0;
      return o;
    }).filter(function (c) { return c.picks > 0; });
    list.sort(function (a, b) { return b.picks - a.picks; });
    return list;
  }
  function rcMissingList(all) {
    var map = rcAllChampMap();
    if (all) {
      return Object.keys(map).map(function (k) { return map[k]; }).filter(function (c) { return c.picks === 0; });
    }
    var have = {};
    (rcP(state.player) || { champs: [] }).champs.forEach(function (c) { if (c.picks > 0) have[c.key] = 1; });
    return Object.keys(map).map(function (k) { return map[k]; }).filter(function (c) { return !have[c.key]; });
  }
  function rcLightList() {
    var map = {};
    var out = [];
    PLAYERS.forEach(function (pl) {
      var cp = rcP(pl.key);
      if (!cp) return;
      cp.champs.forEach(function (c) {
        if (c.picks <= 0) return;
        if (!map[c.key]) map[c.key] = { key: c.key, ko: c.ko, en: c.en, total: 0, who: 0 };
        map[c.key].total += c.picks;
        map[c.key].who++;
      });
    });
    Object.keys(map).forEach(function (k) { if (map[k].who >= 2) out.push(map[k]); });
    out.sort(function (a, b) { return b.total - a.total || b.who - a.who; });
    return out.slice(0, 16);
  }
  function rcDexHTML() {
    var d = rcD();
    if (!d) return '<p class="rc-empty">' + esc(T('rc.noData')) + '</p>';
    var cp = RC.all ? null : (rcP(state.player) || rcP('doran'));
    var list = rcDexList(RC.all);
    var count = list.length;
    var pct = Math.round(count / d.total * 1000) / 10;
    var out = rcWhoHTML('dex');

    /* 도감 머리 */
    out += '<section class="card rc-card rc-dex-head" data-p="' + (cp ? cp.id : '') + '">' +
      '<div class="rc-dex-top"><span class="eyebrow">CHAMPION DEX</span>' + rcRingHTML(pct, T('rc.dexPct'), 'is-ink') + '</div>' +
      '<div class="rc-dex-big"><b>' + rcNum(count) + '</b><span>/ ' + d.total + esc(T('rc.kinds')) + '</span></div>' +
      '<div class="rc-dex-bar"><i style="width:' + Math.max(1.5, pct) + '%"></i></div>' +
      '<div class="rc-dex-chips">' + PLAYERS.map(function (pl) {
        var c2 = rcP(pl.key);
        var on = !RC.all && pl.key === state.player;
        return '<button class="rc-dex-chip' + (on ? ' is-on' : '') + '" type="button" data-p="' + pl.key + '" data-rc-p="' + pl.key + '">' + esc(pName(pl)) + ' <b>' + c2.career.uniqueChampions + '</b></button>';
      }).join('') + '</div>' +
      '<p class="rc-dex-note">' + esc(RC.all
        ? T('rc.dexNoteAll', { n: count, total: d.total, miss: rcMissingList(true).length })
        : T('rc.dexNotePlayer', { name: pName(player(cp.id)), n: count, total: d.total, miss: rcMissingList(false).length })) + '</p>' +
    '</section>';

    /* ⚡ 한 장 점등 */
    var cands = rcLightList();
    if (cands.length) {
      if (!RC.champ || !cands.some(function (c) { return c.key === RC.champ; })) RC.champ = cands[0].key;
      var chipHTML = cands.map(function (c) {
        return '<button class="rc-lc' + (c.key === RC.champ ? ' is-on' : '') + '" type="button" data-rc-champ="' + c.key + '">' +
          '<img src="' + rcChampImg(c.key) + '" alt="" loading="lazy" decoding="async">' + esc(rcChampName(c)) + '</button>';
      }).join('');
      var tiles = '', lit = 0, tg = 0, tw = 0;
      PLAYERS.forEach(function (pl) {
        var c2 = rcP(pl.key);
        var hit = null;
        c2.champs.forEach(function (c) { if (c.key === RC.champ && c.picks > 0) hit = c; });
        if (hit) { lit++; tg += hit.picks; tw += hit.wins; }
        tiles += '<div class="rc-lit' + (hit ? '' : ' is-off') + '" data-p="' + pl.key + '">' +
          '<span class="an">' + esc(pName(pl)) + '</span>' +
          '<span class="pk">' + (hit ? esc(T('rc.picksN', { n: hit.picks })) : esc(T('rc.lightOff'))) + '</span>' +
          '<span class="wr">' + (hit ? rcPct(hit.wr) : '—') + '</span></div>';
      });
      var chosen = cands.filter(function (c) { return c.key === RC.champ; })[0];
      out += '<section class="card rc-card" data-p="' + (cp ? cp.id : '') + '">' +
        '<div class="rc-ch"><h4>⚡ ' + esc(T('rc.light')) + '</h4><span>' + esc(T('rc.lightSub')) + '</span></div>' +
        '<div class="rc-light-chips">' + chipHTML + '</div>' +
        '<div class="rc-light-grid">' + tiles + '</div>' +
        '<div class="rc-light-sum"><span>' + esc(T('rc.lightSum', { name: rcChampName(chosen), n: lit, games: rcNum(tg), wr: rcPct(tg ? tw / tg * 100 : 0) })) + '</span></div>' +
      '</section>';
    }

    /* 수집한 챔피언 */
    var show = Math.min(RC.more, list.length);
    var grid = list.slice(0, show).map(function (c) {
      return '<div class="rc-dx">' +
        '<img src="' + rcChampImg(c.key) + '" alt="' + esc(rcChampName(c)) + '" loading="lazy" decoding="async">' +
        '<span class="ov"><span class="nm">' + esc(rcChampName(c)) + '</span>' +
        '<span class="mt"><span>' + esc(T('rc.picksShort', { n: c.picks })) + '</span><b>' + rcPct(c.wr) + '</b></span></span></div>';
    }).join('');
    out += '<section class="card rc-card" data-p="' + (cp ? cp.id : '') + '">' +
      '<div class="rc-ch"><h4>' + esc(T('rc.collected')) + '</h4><span>' + esc(T('rc.collectedSub')) + '</span></div>' +
      '<div class="rc-dex-grid">' + grid + '</div>' +
      (list.length > 16
        ? '<button class="rc-more" type="button" data-rc-dexmore="1">' + esc(RC.more >= list.length ? T('rc.collapse') : T('rc.moreN', { n: list.length - show })) + '</button>'
        : '') +
    '</section>';

    /* 미수집 챔피언 */
    var miss = rcMissingList(RC.all);
    if (miss.length) {
      var mShow = RC.lockAll ? miss.length : Math.min(4, miss.length);
      var locks = miss.slice(0, mShow).map(function (c) {
        return '<div class="rc-dx is-lock" title="' + esc(rcChampName(c)) + '">' +
          '<span class="lk"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="4.5" y="10" width="15" height="10" rx="2.6" stroke="currentColor" stroke-width="1.8"/><path d="M8 10V7.6a4 4 0 0 1 8 0V10" stroke="currentColor" stroke-width="1.8"/></svg>' +
          '<span>' + esc(T('rc.lock')) + '</span>' + (RC.lockAll ? '<b>' + esc(rcChampName(c)) + '</b>' : '') + '</span></div>';
      }).join('');
      out += '<section class="card rc-card" data-p="' + (cp ? cp.id : '') + '">' +
        '<div class="rc-ch"><h4>' + esc(T('rc.lockTitle')) + '</h4><span>' + esc(T('rc.lockSub', { n: miss.length })) + '</span></div>' +
        '<div class="rc-dex-grid">' + locks + '</div>' +
        '<button class="rc-more" type="button" data-rc-lockmore="1">' + esc(RC.lockAll ? T('rc.collapse') : T('rc.lockSeeAll', { n: miss.length })) + '</button>' +
      '</section>';
    }

    out += '<button class="rc-share" type="button" data-rc-share="1"' + (cp ? ' data-p="' + cp.id + '"' : '') + '><span aria-hidden="true">🖼️</span><span>' + esc(T('rc.shareBtn')) + '</span></button>';
    out += '<p class="rc-src">' + esc(T('rc.src', { dd: d.dd, date: d.asOf })) + '</p>';
    return out;
  }

  /* ---------- ③ 시즌 책장 (v3.61.0) ----------
   *  · 책 두께·높이 = 그 해 1군 경기 수(최소값을 넉넉히 두고 '경기 수 비례 차이' 위주로)
   *  · 얇은 책(2018·2019)도 손가락으로 쉽게 누르게 최소 34px 폭 + 44px 히트 영역,
   *    책장은 가로 스크롤(overflow-x:auto)이고 고른 책은 가운데로 옮겨 줍니다.
   *  · 2027 DK 는 '신간'(0경기) 책으로 봉인 표시 — 2026 T1 책과 배지·라벨로 구분합니다.
   *  · 아래 상세는 제본 그림자·책갈피 리본이 있는 펼친 책 두 쪽. 연도는 한 번만 적습니다. */
  var RC_TEAM_CODE = {
    'Seoul': 'SEO', 'Griffin': 'GRF', 'DRX (DragonX)': 'DRX', 'DRX': 'DRX', 'KT Rolster': 'KT',
    'Gen.G': 'GEN', 'Hanwha Life Esports': 'HLE', 'T1': 'T1', 'T1 (1군)': 'T1', 'Dplus Kia': 'DK',
    'DWG KIA': 'DWG', 'DAMWON Gaming': 'DWG', 'JD Gaming': 'JDG', 'Top Esports': 'TES',
    'Fredit BRION': 'BRO', 'T1 Rookies': 'T1R', 'T1 Challengers': 'T1C', 'T1 Esports Academy': 'T1A'
  };
  var RC_TEAM_COL = {
    'Seoul': '#8C9EAF', 'Griffin': '#2E7D4F', 'DRX (DragonX)': '#00A3E0', 'DRX': '#00A3E0',
    'KT Rolster': '#FF3B3B', 'Gen.G': '#C9A227', 'Hanwha Life Esports': '#F37321', 'T1': '#E4002B',
    'T1 (1군)': '#E4002B', 'Dplus Kia': '#88DBE1', 'DWG KIA': '#0FA3A3', 'DAMWON Gaming': '#0FA3A3',
    'JD Gaming': '#C8102E', 'Top Esports': '#E03A2F', 'Fredit BRION': '#2E6B4F',
    'T1 Rookies': '#B0553A', 'T1 Challengers': '#B0553A', 'T1 Esports Academy': '#B0553A'
  };
  function rcTeamCode(t) {
    var m = RC_TEAM_CODE[t];
    if (m) return m;
    var nm = RC_TEAM[t];
    if (nm) return String(nm.en || nm.short || t).slice(0, 3).toUpperCase();
    return String(t || '').slice(0, 3).toUpperCase();
  }
  function rcTeamColor(t) { return RC_TEAM_COL[t] || '#5B6B78'; }
  /* 경기 수 → 책 폭·높이. 폭 34~58px(최소 34px), 높이 96~142px(최소 96px).
   *  선반 받침과 그림자가 잘리지 않게 스크롤 상자 안에 위아래 여백을 둡니다. */
  function rcBookBox(g, max) {
    var r = Math.max(0, Math.min(1, (Number(g) || 0) / (max || 1)));
    return {
      w: Math.round(34 + 24 * Math.pow(r, 0.6)),
      h: Math.round(96 + 46 * Math.pow(r, 0.5))
    };
  }
  function rcYearGamesOf(v) { return v.lvl === 'tier2' ? (v.gamesAll || 0) : (v.games || 0); }

  /* v3.61.1 — PC(≥1024px)는 책장을 1단(2018~2022)·2단(2023~신간) 두 단으로 나눕니다.
   *  모바일은 두 단 묶음을 CSS display:contents 로 풀어 v3.61.0 과 똑같이 한 줄 가로 스크롤입니다.
   *  책 폭·높이는 --bw/--bh 로 넘겨 PC에서만 폭을 1.2배로 키웁니다(두께 비례 유지). */
  var RC_SHELF_SPLIT = 2022;

  function rcSpineHTML(v, cp, maxG) {
    var tm = rcYearTeam(v, cp);
    var on = v.y === RC.year;
    var g = rcYearGamesOf(v);
    var box = rcBookBox(g, maxG);
    var col = tm ? rcTeamColor(tm.team) : '#5B6B78';
    var code = tm ? rcTeamCode(tm.team) : '—';
    var segs = (v.teams || []).filter(function (t) { return Number(t.games) > 0; });
    var band = segs.length > 1
      ? segs.map(function (t) { return '<i style="flex:' + Math.max(1, Number(t.games) || 1) + ';background:' + rcTeamColor(t.team) + '"></i>'; }).join('')
      : '<i style="flex:1;background:' + col + '"></i>';
    var label = v.y + ' ' + (tm ? rcTeamName(tm.team) : '-') + ' · ' + T('rc.yearGames') + ' ' + rcNum(g);
    return '<button class="rc-spine' + (on ? ' is-on' : '') + (v.lvl === 'tier2' ? ' is-t2' : '') + '" type="button" data-rc-year="' + v.y + '"' +
      ' aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + esc(label) + '" title="' + esc(label) + '"' +
      ' style="--bw:' + box.w + ';--bh:' + box.h + ';--tc:' + col + '">' +
      '<span class="sp" aria-hidden="true"></span>' +
      '<span class="band" aria-hidden="true">' + band + '</span>' +
      '<span class="yy" aria-hidden="true">' + String(v.y).split('').map(function (ch) { return '<i>' + ch + '</i>'; }).join('') + '</span>' +
      (v.lvl === 'tier2' ? '<span class="t2" aria-hidden="true">' + esc(T('rc.tier2')) + '</span>' : '') +
      '<span class="gm" aria-hidden="true">' + rcNum(g) + '</span>' +
      '<span class="tm" aria-hidden="true">' + esc(code) + '</span>' +
      '<span class="bandb" aria-hidden="true" style="background:' + col + '"></span>' +
    '</button>';
  }

  function rcNewBookHTML(ny, ntm) {
    var aria = T('rc.newBookAria', { year: ny, team: rcTeamName(ntm), n: 0 });
    return '<button class="rc-spine is-new" type="button" data-rc-next="1"' +
      ' aria-label="' + esc(aria) + '"' +
      ' title="' + esc(aria) + '"' +
      ' style="--bw:36;--bh:106;--tc:#88DBE1">' +
      '<span class="sp" aria-hidden="true"></span>' +
      '<span class="dash" aria-hidden="true"></span>' +
      '<span class="yy" aria-hidden="true">' + String(ny).split('').map(function (ch) { return '<i>' + ch + '</i>'; }).join('') + '</span>' +
      '<span class="seal" aria-hidden="true"></span>' +
      '<span class="tm" aria-hidden="true">' + esc(rcTeamCode(ntm)) + '</span>' +
      '<span class="newtag" aria-hidden="true">' + esc(T('rc.newBook')) + '</span>' +
    '</button>';
  }

  function rcShelfHTML() {
    var d = rcD();
    if (!d) return '<p class="rc-empty">' + esc(T('rc.noData')) + '</p>';
    if (RC.all) return rcWhoHTML('shelf') + rcShelfAllHTML();
    var cp = rcP(state.player) || rcP('doran');
    var pl = player(cp.id);
    var years = cp.years;
    if (!RC.year || !years.some(function (y) { return y.y === RC.year; })) RC.year = years[years.length - 1].y;
    var y = years.filter(function (v) { return v.y === RC.year; })[0];
    var births = nextBirthday(cp.birth);
    var age = ageOf(cp.birth);
    var deb = cp.debut;
    var dDays = deb ? daysSince(deb.iso) : null;
    var s2026 = years.filter(function (v) { return v.y === 2026; })[0];
    var out = rcWhoHTML('shelf');

    /* 프로필 카드 */
    out += '<section class="card rc-card rc-pf" data-p="' + cp.id + '">' +
      '<span class="rc-av-big" aria-hidden="true">' + esc(pAvatar(pl)) + '</span>' +
      '<span class="rc-pf-id"><span class="rc-pf-nm"><b>' + esc(pName(pl)) + '</b><em>' + esc(pReal(pl)) + '</em></span>' +
        '<span class="rc-pf-role">' + esc(roleText(cp.role)) + ' · ' + esc(T('rc.seasonN', { n: years.length })) + '</span></span>' +
      '<span class="rc-pf-games"><b>' + rcNum(cp.career.games) + '</b><span>' + esc(T('rc.careerGames')) + '</span></span>' +
      '<div class="rc-pf-rows" style="width:100%">' +
        '<div class="rc-pf-row"><b>' + esc(T('rc.birth')) + '</b><span>' + esc(String(cp.birth).replace(/-/g, '.')) + ' · ' + esc(T('rc.age', { n: age })) + '</span>' +
          (births ? '<span class="rc-tag">' + esc(ddayText(births.days)) + '</span>' : '') + '</div>' +
        '<div class="rc-pf-row"><b>' + esc(T('rc.debut')) + '</b><span>' + esc(deb ? String(deb.date).replace(/\./g, '.') + ' · ' + L({ ko: deb.tourKo, en: deb.tour }) : '-') + '</span>' +
          (dDays ? '<span class="rc-tag">' + esc(T('rc.daysN', { n: rcNum(dDays) })) + '</span>' : '') + '</div>' +
        '<div class="rc-pf-row"><b>2026</b><span>' + esc(cp.team2026) + (s2026 ? ' · ' + esc(T('rc.recLine', { g: s2026.games, w: s2026.wins, l: s2026.losses })) : '') + '</span><span class="rc-tag">' + esc(T('rc.season2026')) + '</span></div>' +
        '<div class="rc-pf-row"><b>2027</b><span>' + esc(cp.teamNow) + ' · ' + esc(T('rc.roster2027')) + '</span><span class="rc-tag">' + esc(T('rc.dplus')) + '</span></div>' +
      '</div>' +
    '</section>';

    /* ① 책등 선반 — 두께/높이 = 경기 수 · 2027 신간 한 권
     *  모바일: 한 줄 가로 스크롤 (v3.61.0 그대로)
     *  PC: 1단 2018~2022 / 2단 2023~2027 신간 두 단 + 단마다 선반 받침줄·명패 */
    var maxG = 1;
    years.forEach(function (v) { var g = rcYearGamesOf(v); if (g > maxG) maxG = g; });
    var ny = (years[years.length - 1] && years[years.length - 1].y ? years[years.length - 1].y : 2026) + 1;
    var ntm = cp.teamNow || 'Dplus KIA';
    var spinesA = '', spinesB = '';
    years.forEach(function (v) {
      if (v.y <= RC_SHELF_SPLIT) spinesA += rcSpineHTML(v, cp, maxG);
      else spinesB += rcSpineHTML(v, cp, maxG);
    });
    spinesB += rcNewBookHTML(ny, ntm);
    var tierA = years.filter(function (v) { return v.y <= RC_SHELF_SPLIT; });
    var rows = '';
    if (spinesA) {
      rows += '<div class="rc-row" data-row="1">' +
        '<div class="rc-rowbooks">' + spinesA + '</div>' +
        '<div class="rc-rowboard" aria-hidden="true"><span class="rc-rowplate">' +
          tierA[0].y + ' — ' + tierA[tierA.length - 1].y + '</span></div>' +
      '</div>';
    }
    rows += '<div class="rc-row" data-row="2">' +
      '<div class="rc-rowbooks">' + spinesB + '</div>' +
      '<div class="rc-rowboard" aria-hidden="true"><span class="rc-rowplate">' +
        esc(pName(pl)) + ' · ' + esc(pReal(pl)) + '</span></div>' +
    '</div>';

    out += '<section class="card rc-card rc-shelf" data-p="' + cp.id + '">' +
      '<div class="rc-ch"><h4>SEASON SHELF</h4><span>' + years[0].y + ' → ' + ny + ' · ' + esc(T('rc.booksN', { n: years.length })) + ' + ' + esc(T('rc.newBook')) + '</span></div>' +
      '<p class="rc-shelf-hint">' + esc(T('rc.shelfHint', { year: RC.year })) + '</p>' +
      '<div class="rc-shelf2">' +
        '<div class="rc-shelfbox">' +
          '<div class="rc-shelfback" aria-hidden="true"></div>' +
          '<div class="rc-shelfscroll" id="rcShelfScroll" role="group" aria-label="' + esc(T('rc.tabShelf')) + '">' +
            '<div class="rc-spines">' + rows + '</div>' +
          '</div>' +
          '<div class="rc-spine-sill"><span class="rc-sill-plate">' + esc(pName(pl)) + ' · ' + esc(pReal(pl)) + '</span></div>' +
        '</div>' +
        '<div class="rc-year">' + rcYearHTML(cp, y) + '</div>' +
      '</div>' +
    '</section>';

    /* 연도별 챔피언 폭 */
    var rows = years.map(function (v) {
      return { y: v.y, games: v.lvl === 'tier2' ? v.gamesAll : v.games, uniq: v.lvl === 'tier2' ? v.uniqAll : v.uniq, lvl: v.lvl, on: v.y === RC.year };
    });
    out += '<section class="card rc-card" data-p="' + cp.id + '">' +
      rcChartHTML(rows, { line: true, title: T('rc.widthTitle'), range: '', aria: T('rc.chartAria', { name: pName(pl) }) }) +
    '</section>';
    out += '<p class="rc-src">' + esc(T('rc.src', { dd: d.dd, date: d.asOf })) + '</p>';
    return out;
  }

  /* 다음 권 카드(NEXT VOLUME)로 이동 + 잠깐 강조 — 2027 신간 책을 눌렀을 때 */
  function rcFlashNext(delay) {
    setTimeout(function () {
      var nb = $('.rc-nextbook');
      if (!nb) return;
      if (nb.scrollIntoView) { try { nb.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { nb.scrollIntoView(); } }
      nb.classList.add('is-flash');
      setTimeout(function () { nb.classList.remove('is-flash'); }, 1600);
    }, delay || 0);
  }

  /* 고른 책을 책장 가운데로 — renderRecords 가 책장을 그린 뒤 한 번 부릅니다. */
  function rcShelfCenter() {
    var box = $('#rcShelfScroll');
    if (!box) return;
    var on = box.querySelector('.rc-spine.is-on');
    if (!on) return;
    var left = on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2;
    try { box.scrollLeft = Math.max(0, Math.round(left)); }
    catch (e) { if (on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' }); }
  }

  /* ② 펼친 책 두 쪽 — 왼쪽: 그 해 · 오른쪽: 시즌 요약 + 다음 권 */
  function rcYearHTML(cp, y) {
    var tm = rcYearTeam(y, cp);
    var idx = cp.years.map(function (v) { return v.y; }).indexOf(y.y) + 1;
    var games = y.lvl === 'tier2' ? y.gamesAll : y.games;
    var wins = y.lvl === 'tier2' ? (y.winsAll == null ? y.wins : y.winsAll) : y.wins;
    var losses = y.lvl === 'tier2' ? (y.lossesAll == null ? y.losses : y.lossesAll) : y.losses;
    var uniq = y.lvl === 'tier2' ? y.uniqAll : y.uniq;
    var wr = y.lvl === 'tier2' ? y.wrAll : y.wr;
    var sig = y.sig;
    var col = tm ? rcTeamColor(tm.team) : '#5B6B78';
    var teamName = tm ? rcTeamName(tm.team) : '-';
    var res = (y.res || []).map(function (r) {
      var win = String(r.place) === '1';
      return '<span class="rc-res' + (win ? ' is-win' : '') + '">' + esc(T('rc.res', { g: r.g, n: lang() === 'ko' ? r.ko : r.n, p: rcPlace(r.place, r.placeKo) })) + '</span>';
    }).join('');
    /* 오른쪽 페이지 미니 바 — 해마다 경기 수 */
    var maxG = 1;
    cp.years.forEach(function (v) { var g = rcYearGamesOf(v); if (g > maxG) maxG = g; });
    var bars = cp.years.map(function (v) {
      var h = Math.max(8, Math.round(rcYearGamesOf(v) / maxG * 100));
      return '<i class="' + (v.y === y.y ? 'is-on' : '') + '" style="height:' + h + '%"></i>';
    }).join('');
    var yrs = cp.years.map(function (v) {
      return '<span class="' + (v.y === y.y ? 'is-on' : '') + '">' + String(v.y).slice(2) + '</span>';
    }).join('');
    var isLast = idx === cp.years.length;
    var next = isLast
      ? '<span class="rc-nextbook">' +
          '<span class="rc-nb-k">' + esc(T('rc.nextVol')) + '</span>' +
          '<b>' + esc(T('rc.nextVolTitle')) + '</b>' +
          '<span class="rc-nb-note">' + esc(T('rc.nextVolNote')) + '</span>' +
        '</span>'
      : '';
    return '<span class="rc-ribbon" aria-hidden="true"></span>' +
      '<span class="rc-pages">' +
        '<span class="rc-pg is-l">' +
          '<span class="rc-pg-frame" aria-hidden="true"></span>' +
          '<span class="rc-pg-k">' + esc(T('rc.volIdx', { n: ('0' + idx).slice(-2) })) + ' · ' + esc(T(y.lvl === 'tier2' ? 'rc.tier2' : 'rc.tier1')) + '</span>' +
          '<b class="rc-pg-year">' + y.y + '</b>' +
          '<span class="rc-pg-team"><i style="background:' + col + '"></i><b>' + esc(teamName) + '</b><em>' + esc(roleText(cp.role)) + '</em></span>' +
          '<span class="rc-pg-rule"></span>' +
          (sig ? '<span class="rc-sigpick"><img src="' + rcChampImg(sig.key) + '" alt="" loading="lazy" decoding="async">' +
            '<span class="tx"><b>' + esc(T('rc.sigYear', { name: rcChampName(sig) })) + '</b>' +
            '<span>' + esc(T('rc.sigYearSub', { picks: sig.picks, wr: rcPct(sig.wr) })) + '</span></span></span>' : '') +
          '<span class="rc-reslist">' + (res || '<span class="rc-pg-note">' + esc(T('rc.noRes')) + '</span>') + '</span>' +
          '<span class="rc-pg-foot">DK SIGNAL · ' + esc(teamName) + '</span>' +
        '</span>' +
        '<span class="rc-pg is-r">' +
          '<span class="rc-pg-frame" aria-hidden="true"></span>' +
          '<span class="rc-pg-k">' + esc(T('rc.seasonSummary')) + '</span>' +
          '<span class="rc-stat"><b>' + rcNum(games) + '<small>' + esc(T('rc.gamesUnit')) + '</small></b>' +
            '<em>' + rcNum(wins) + esc(T('rc.wins')) + ' · ' + rcNum(losses) + esc(T('rc.losses')) + '</em></span>' +
          '<span class="rc-wrbar"><i style="width:' + Math.max(1.5, Math.min(100, Number(wr) || 0)) + '%"></i><b style="left:50%"></b></span>' +
          '<span class="rc-wrleg"><b>' + esc(T('rc.wrBar', { pct: rcPct(wr) })) + '</b><em>' + esc(T('rc.midLine')) + '</em></span>' +
          '<span class="rc-pg-rule"></span>' +
          '<span class="rc-stat"><b>' + uniq + '<small>' + esc(T('rc.champUnit')) + '</small></b><em>' + esc(T('rc.champSub')) + '</em></span>' +
          next +
          '<span class="rc-minibars"><span class="rc-mb-k">' + esc(T('rc.seasonGames', { from: cp.years[0].y, to: cp.years[cp.years.length - 1].y })) + '</span>' +
            '<span class="rc-mb-row">' + bars + '</span><span class="rc-mb-yrs">' + yrs + '</span></span>' +
          '<span class="rc-pageno" aria-hidden="true">— ' + idx + ' —</span>' +
        '</span>' +
      '</span>' +
      (y.gamesAll && y.gamesAll > games ? '<p class="rc-dex-note">' + esc(T('rc.withTier2', { n: y.gamesAll })) + '</p>' : '');
  }

  function rcShelfAllHTML() {
    var d = rcD();
    var list = PLAYERS.map(function (pl) { return rcP(pl.key); }).filter(Boolean);
    var seasons = list.reduce(function (n, c) { return n + c.years.length; }, 0);
    var out = '<section class="card rc-card">' +
      '<div class="rc-ch"><h4>' + esc(T('rc.allTitle')) + '</h4><span>' + esc(T('rc.allSub', { n: seasons })) + '</span></div>';
    list.forEach(function (cp) {
      out += '<div class="rc-cmp-row" data-p="' + cp.id + '" style="grid-template-columns:1fr 64px 58px">' +
        '<span class="rc-cmp-who"><span class="rc-av">' + esc(pAvatar(player(cp.id))) + '</span><b>' + esc(pName(player(cp.id))) + '</b></span>' +
        '<span class="rc-cmp-v" style="font-size:calc(9.4px * var(--fs));font-weight:800">' + esc(T('rc.booksN', { n: cp.years.length })) + '</span>' +
        '<span class="rc-cmp-v">' + rcNum(cp.career.games) + '</span></div>';
    });
    out += '<p class="rc-src">' + esc(T('rc.allFoot')) + '</p></section>';

    /* 5인 합산 연도 경기 */
    var from = Math.min.apply(null, list.map(function (c) { return c.years[0].y; }));
    var to = Math.max.apply(null, list.map(function (c) { return c.years[c.years.length - 1].y; }));
    var rows = [];
    for (var yy = from; yy <= to; yy++) {
      var g = 0, w = 0;
      list.forEach(function (cp) {
        cp.years.forEach(function (v) { if (v.y === yy) { g += v.gamesAll || v.games; w += v.wins; } });
      });
      rows.push({ y: yy, games: g, uniq: null });
    }
    out += '<section class="card rc-card">' +
      rcChartHTML(rows, { line: false, title: T('rc.allChart'), range: from + '–' + to, barLabel: T('rc.allBar'), aria: T('rc.allChart') }) +
    '</section>';
    out += '<p class="rc-src">' + esc(T('rc.src', { dd: d.dd, date: d.asOf })) + '</p>';
    return out;
  }

  /* ---------- 도감 공유 카드 (canvas) ---------- */
  function rcShareData() {
    var cp = RC.all ? null : (rcP(state.player) || rcP('doran'));
    var list = rcDexList(RC.all);
    return { cp: cp, list: list, count: list.length, pct: Math.round(list.length / rcD().total * 1000) / 10 };
  }
  function rcOpenShare() {
    var data = rcShareData();
    var W = 1080, H = 1350;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    var pl = data.cp ? player(data.cp.id) : null;
    var accent = data.cp ? rcAccent(data.cp.id) : rcAccent('');
    function drawBase() {
      ctx.clearRect(0, 0, W, H);
      var bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#0A1016'); bg.addColorStop(.55, '#0B1319'); bg.addColorStop(1, '#060A0E');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      var gl = ctx.createRadialGradient(W * .82, H * .06, 20, W * .82, H * .06, W * .82);
      gl.addColorStop(0, rcRgba(accent, .30)); gl.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gl; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = accent;
      ctx.fillRect(72, 96, 54, 8);
      ctx.font = '800 30px Pretendard, sans-serif';
      ctx.fillStyle = 'rgba(226,240,244,.72)';
      ctx.fillText('DK SIGNAL · CHAMPION DEX', 72, 84);
      ctx.font = '900 84px Pretendard, sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(data.cp ? pName(pl) : T('rc.allShare'), 72, 210);
      ctx.font = '700 30px Pretendard, sans-serif';
      ctx.fillStyle = 'rgba(200,220,228,.72)';
      ctx.fillText((data.cp ? roleText(data.cp.role) + ' · ' : '') + T('rc.shareSub'), 72, 258);
      /* 큰 숫자 */
      ctx.font = '900 168px Pretendard, sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(rcNum(data.count), 72, 470);
      var tw = ctx.measureText(rcNum(data.count)).width;
      ctx.font = '800 44px Pretendard, sans-serif';
      ctx.fillStyle = 'rgba(200,220,228,.62)';
      ctx.fillText('/ ' + rcD().total + T('rc.kinds'), 72 + tw + 18, 470);
      /* 승률 링 */
      ctx.save();
      ctx.translate(W - 150, 400);
      ctx.lineWidth = 18;
      ctx.strokeStyle = 'rgba(255,255,255,.13)';
      ctx.beginPath(); ctx.arc(0, 0, 78, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, 78, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * data.pct / 100); ctx.stroke();
      ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center';
      ctx.font = '900 42px Pretendard, sans-serif';
      ctx.fillText(rcPct(data.pct), 0, 8);
      ctx.font = '700 22px Pretendard, sans-serif';
      ctx.fillStyle = 'rgba(200,220,228,.7)';
      ctx.fillText(T('rc.dexPct'), 0, 40);
      ctx.restore();
      ctx.textAlign = 'left';
      /* 진행 바 */
      ctx.fillStyle = 'rgba(255,255,255,.10)';
      ctx.fillRect(72, 520, W - 144, 10);
      ctx.fillStyle = accent;
      ctx.fillRect(72, 520, (W - 144) * Math.max(.02, data.pct / 100), 10);
      ctx.font = '800 26px Pretendard, sans-serif';
      ctx.fillStyle = 'rgba(200,220,228,.62)';
      ctx.fillText(T('rc.shareTop', { n: 8 }), 72, 576);
      /* 챔피언 8칸 (4×2) — 칸 200px · 줄 간격 214px */
      var top = data.list.slice(0, 8);
      var cw = 200, chh = 200, gap = 16, x0 = 72, y0 = 606;
      top.forEach(function (c, i) {
        var col = i % 4, row = Math.floor(i / 4);
        var x = x0 + col * (cw + gap), y = y0 + row * (chh + 62);
        ctx.fillStyle = rcRgba(accent, .10);
        rcRound(ctx, x, y, cw, chh, 18); ctx.fill();
        var im = rcImgCache[c.key];
        if (im && im.complete && im.naturalWidth) {
          ctx.save(); rcRound(ctx, x, y, cw, chh, 18); ctx.clip();
          ctx.drawImage(im, x, y, cw, chh); ctx.restore();
        }
        ctx.fillStyle = '#F2FAF8';
        ctx.font = '800 25px Pretendard, sans-serif';
        ctx.fillText(rcChampName(c), x, y + chh + 28);
        ctx.fillStyle = accent;
        ctx.font = '900 23px Pretendard, sans-serif';
        ctx.fillText(rcPct(c.wr), x, y + chh + 55);
        ctx.fillStyle = 'rgba(200,220,228,.55)';
        ctx.font = '700 21px Pretendard, sans-serif';
        ctx.fillText(T('rc.picksN', { n: c.picks }), x + 92, y + chh + 55);
      });
      /* 5인 도감 수 — 5칸 고정 폭 */
      var by = 1212;
      PLAYERS.forEach(function (p2, i) {
        var c2 = rcP(p2.key);
        var bx = 72 + i * 190;
        ctx.fillStyle = rcRgba(rcAccent(p2.key), .95);
        ctx.font = '900 34px Pretendard, sans-serif';
        ctx.fillText(String(c2.career.uniqueChampions), bx, by);
        ctx.fillStyle = 'rgba(200,220,228,.66)';
        ctx.font = '800 21px Pretendard, sans-serif';
        ctx.fillText(pName(p2), bx, by + 30);
      });
      ctx.fillStyle = accent;
      ctx.fillRect(72, by + 58, 120, 6);
      ctx.font = '700 22px Pretendard, sans-serif';
      ctx.fillStyle = 'rgba(160,182,192,.5)';
      ctx.fillText('dk-signal.vercel.app · Leaguepedia · Data Dragon ' + rcD().dd + ' · ' + rcD().asOf, 72, H - 30);
    }
    drawBase();
    /* 챔피언 초상화 로드 후 다시 그리기 */
    var need = data.list.slice(0, 8);
    Promise.all(need.map(function (c) {
      return new Promise(function (res) {
        if (rcImgCache[c.key]) { res(); return; }
        var im = new Image();
        im.crossOrigin = 'anonymous';
        im.onload = function () { rcImgCache[c.key] = im; res(); };
        im.onerror = function () { res(); };
        im.src = rcChampImg(c.key);
      });
    })).then(function () { drawBase(); openShareSheet(cv, data); });
  }
  var rcImgCache = {};
  function rcAccent(id) {
    var map = { doran: '#F6C544', kanavi: '#58ABF7', showmaker: '#88DBE1', smash: '#B18CFF', delight: '#FF8FBA' };
    return map[id] || '#88DBE1';
  }
  function rcRgba(hex, a) {
    var h = hex.replace('#', '');
    var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }
  function rcRound(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function rcShareName() {
    var cp = RC.all ? null : (rcP(state.player) || rcP('doran'));
    return 'dk-signal-dex-' + (cp ? cp.id : 'all-5') + '-' + rcDexList(RC.all).length + '.png';
  }
  function rcSaveShare(cv) {
    if (!cv.toBlob) { toast(T('rc.shareFail')); return; }
    cv.toBlob(function (blob) {
      if (!blob) { toast(T('rc.shareFail')); return; }
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = rcShareName();
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 4000);
      toast(T('rc.shareSaved'));
    }, 'image/png');
  }
  function rcShareImage(cv) {
    if (!cv.toBlob || !navigator.canShare || !navigator.share) { rcSaveShare(cv); return; }
    cv.toBlob(function (blob) {
      if (!blob) { rcSaveShare(cv); return; }
      try {
        var f = new File([blob], rcShareName(), { type: 'image/png' });
        if (navigator.canShare({ files: [f] })) {
          navigator.share({ files: [f], text: T('rc.shareText') }).catch(function () {});
          return;
        }
      } catch (e) {}
      rcSaveShare(cv);
    }, 'image/png');
  }
  function openShareSheet(cv, data) {
    var old = $('#rcShareVeil');
    if (old) old.parentNode.removeChild(old);
    var veil = document.createElement('div');
    veil.className = 'rc-share-veil';
    veil.id = 'rcShareVeil';
    veil.innerHTML = '<div class="rc-share-box" role="dialog" aria-modal="true" aria-label="' + esc(T('rc.shareTitle')) + '">' +
      '<h4>' + esc(T('rc.shareTitle')) + '</h4>' +
      '<canvas id="rcShareCv" width="1080" height="1350"></canvas>' +
      '<div class="rc-share-btns"><button type="button" class="is-primary" id="rcShareSave">' + esc(T('rc.shareSave')) + '</button>' +
      '<button type="button" id="rcShareDo">' + esc(T('rc.shareShare')) + '</button>' +
      '<button type="button" id="rcShareClose">' + esc(T('rc.shareClose')) + '</button></div></div>';
    document.body.appendChild(veil);
    var c2 = $('#rcShareCv');
    c2.getContext('2d').drawImage(cv, 0, 0);
    veil.addEventListener('click', function (e) {
      if (e.target === veil || e.target.closest('#rcShareClose')) {
        if (veil.parentNode) veil.parentNode.removeChild(veil);
      } else if (e.target.closest('#rcShareSave')) {
        rcSaveShare(c2);
      } else if (e.target.closest('#rcShareDo')) {
        rcShareImage(c2);
      }
    });
  }

  /* ---------- 렌더 ---------- */
  function rcSetView(v) {
    RC.view = (v === 'dex' || v === 'shelf') ? v : 'report';
    store.set(RC_VIEW_KEY, RC.view);
    if (RC.view === 'report') { RC.all = false; }
    renderRecords();
    var host = $('#recordsPane');
    if (host) {
      var top = host.getBoundingClientRect().top + window.pageYOffset - 70;
      if (window.pageYOffset > top) window.scrollTo({ top: top, behavior: 'smooth' });
    }
  }

  function renderRecords() {
    var pr = $('#rcPaneReport'), pd = $('#rcPaneDex'), ps = $('#rcPaneShelf');
    if (!pr || !pd || !ps) return;
    var key = state.player;
    if (RC.lastPlayer !== key) {
      RC.lastPlayer = key;
      RC.year = null;
      RC.more = 16;
      RC.lockAll = false;
      RC.topMore = false;
    }
    $$('#rcTabs [data-rc-tab]').forEach(function (b) {
      var on = b.getAttribute('data-rc-tab') === RC.view;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', String(on));
    });
    pr.hidden = RC.view !== 'report';
    pd.hidden = RC.view !== 'dex';
    ps.hidden = RC.view !== 'shelf';
    if (RC.view === 'report') pr.innerHTML = rcReportHTML();
    else if (RC.view === 'dex') pd.innerHTML = rcDexHTML();
    else {
      ps.innerHTML = rcShelfHTML();
      /* v3.61.0 — 고른 책이 책장 한가운데 오도록(가로 스크롤) */
      setTimeout(rcShelfCenter, 30);
    }
    /* 기록실이 열려 있으면 화면 이름표도 새 문구로 */
    var meta = $('#soloPanelMeta');
    if (meta && mtState.view === 'records') meta.textContent = T('records.sub');
  }

  /* 기록실 안 조작 — 한 곳에서 위임합니다 */
  document.addEventListener('click', function (e) {
    var t = e.target;
    var tab = t.closest && t.closest('[data-rc-tab]');
    if (tab) { e.preventDefault(); rcSetView(tab.getAttribute('data-rc-tab')); return; }
    var who = t.closest && t.closest('[data-rc-p]');
    if (who) {
      e.preventDefault();
      var id = who.getAttribute('data-rc-p');
      RC.all = false;
      RC.cmp = false;
      RC.more = 16; RC.lockAll = false; RC.topMore = false;
      if (id !== state.player) selectPlayer(id);
      else renderRecords();
      return;
    }
    if (t.closest && t.closest('[data-rc-all]')) {
      e.preventDefault(); RC.all = true; RC.cmp = false; RC.year = null;
      renderRecords(); return;
    }
    if (t.closest && t.closest('[data-rc-cmp]')) {
      e.preventDefault(); RC.cmp = !RC.cmp; renderRecords(); return;
    }
    var ch = t.closest && t.closest('[data-rc-champ]');
    if (ch) { e.preventDefault(); RC.champ = ch.getAttribute('data-rc-champ'); renderRecords(); return; }
    var yr = t.closest && t.closest('[data-rc-year]');
    if (yr) { e.preventDefault(); RC.year = Number(yr.getAttribute('data-rc-year')); renderRecords(); return; }
    /* v3.61.0 — 2027 신간 책을 누르면 마지막 시즌(2026) 상세의 NEXT VOLUME 카드로 안내 */
    if (t.closest && t.closest('[data-rc-next]')) {
      e.preventDefault();
      var cpN = rcP(state.player);
      var ys = cpN ? cpN.years : [];
      var lastY = ys.length ? ys[ys.length - 1].y : null;
      if (!$('.rc-nextbook') && lastY && RC.year !== lastY) {
        RC.year = lastY;
        renderRecords();
      }
      rcFlashNext(0);
      return;
    }
    if (t.closest && t.closest('[data-rc-dexmore]')) {
      e.preventDefault();
      var list = rcDexList(RC.all);
      RC.more = RC.more >= list.length ? 16 : list.length;
      renderRecords(); return;
    }
    if (t.closest && t.closest('[data-rc-topmore]')) { e.preventDefault(); RC.topMore = !RC.topMore; renderRecords(); return; }
    if (t.closest && t.closest('[data-rc-lockmore]')) { e.preventDefault(); RC.lockAll = !RC.lockAll; renderRecords(); return; }
    if (t.closest && t.closest('[data-rc-share]')) { e.preventDefault(); rcOpenShare(); return; }
  });

  /* ---------- 기록실 · 팬 응원 FAN CHEER (v3.33.0) ----------
   * 서버 공용 게시판입니다. 글·공감·신고·⚡ 1초 응원은 /api/cheer 로 나가고,
   * 화면은 기록실 안 [시즌 기록 | 팬 응원] 2단 탭으로 나뉩니다.
   * 시안 v3.5: 선수 칩·상단 카운터 = 💬, 개별 글 공감·인기순 = ♥,
   *            메시지북 수록 동의는 기본 해제(opt-in) · 켰을 때만 유형 칩.
   * v3.33.0: ⚡ 1초 응원(글 응원과 분리 집계) · 💬 오늘의 질문 + 힌트 칩 ·
   *            홈 MY PICK 아래 컴팩트 배너 · 서포트 팝업 💌 CTA · 익명/닉네임 한 줄 */
  var FC = {
    /* v3.46.0 — 팬 응원 단독 탭의 3칸: cheer(응원·질문) | playlist(플레이리스트) | book(메시지북) */
    view: 'cheer',
    player: 'doran',
    sort: 'new',
    items: [],
    total: 0,
    today: 0,
    counts: null,
    loaded: false,
    loading: false,
    sending: false,
    err: '',
    msg: '',
    /* v3.35.0 — 내가 쓴 글 id → editToken (localStorage). 토큰이 있는 글에만 제외/삭제 버튼 */
    mine: {},
    voteBusy: 0,
    delAsk: '',
    draft: { text: '', nick: '' },
    tr: {},                    /* id → { state: 'loading' | 'ok' | 'fail', text } */
    report: { id: '', player: '', nick: '', text: '', reason: '', detail: '' },
    /* v3.33.0 */
    react: { today: 0, byKind: {}, mine: {} },   /* ⚡ 1초 응원 — 글 응원과 합산 금지 */
    rx: '',                    /* '' | 'done' | 'already' | 'fail' | 'rate' */
    q: { idx: 0, no: 0, date: '', total: 48, counts: [0, 0, 0, 0] },   /* 💬 오늘의 질문 (서버가 고른 번호 · 칸별 수) */
    chip: 0,                   /* v3.34.0 고른 칸 1·2·3·4(기타) — 등록 성공 때만 집계 */
    nickOpen: false,           /* 익명/닉네임 한 줄 → 입력창 펼침 */
    hint: '',                  /* 힌트 칩이 채운 문장(선수 변경·등록 시 비움) */
    notice: null,              /* 서포트 팝업에서 들어왔을 때 안내 바 { id, dday } */
    /* v3.41.0 🎵 노래 추천 */
    kind: 'cheer',             /* 작성 모드 — cheer | song */
    kindFilter: 'all',         /* 목록 필터 — all | q(오늘의 질문) | cheer(일반 응원) | song(노래 추천) · 서버 기준 */
    trQ: [],                   /* 번역 자동 펼침 대기열(외국어 글 id) */
    trBusy: 0
  };
  var FC_HEART_KEY = 'dk.signal.cheer.heart';
  var FC_REPORT_KEY = 'dk.signal.cheer.report';
  var FC_MINE_KEY = 'dk.signal.cheer.mine';
  /* v3.35.0 — 서버가 X-App-Version 으로 메시지북 안내 버전(noticeVersion)을 정합니다. */
  var FC_APP_VERSION = '3.63.3';
  var FC_PAGE = 20;
  var FC_TEXT_MAX = 300;
  var FC_SONG_MAX = 60;               /* 옛 한 줄 노래 추천 상한(옛 앱 호환 — 파싱용) */
  var FC_SONG_REASON_MAX = 100;       /* v3.51.1 노래 추천 '추천 이유' 칸 상한(플레이리스트와 같은 값) */
  var FC_NICK_MAX = 10;
  var FC_LANG_LABEL = { ko: '한국어', en: 'EN', ja: '日本語', zh: '中文', tw: '繁中', vi: 'VI', es: 'ES', pt: 'PT', th: 'ไทย', id: 'ID' };
  var FC_BUBBLE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4.6 4.4h14.8a1.6 1.6 0 0 1 1.6 1.6v8.4a1.6 1.6 0 0 1-1.6 1.6h-9.1l-4.1 3.6v-3.6H4.6A1.6 1.6 0 0 1 3 14.4V6a1.6 1.6 0 0 1 1.6-1.6Z"/></svg>';
  /* v3.33.0 ⚡ 1초 응원 버튼 4종 — 서버 api/_lib/cheer.js REACT_KINDS 와 같은 순서·이름 */
  var FC_RX = [
    { k: 'fight', em: '🔥', key: 'fc.rxFight' },
    { k: 'miss', em: '💙', key: 'fc.rxMiss' },
    { k: 'win', em: '🏆', key: 'fc.rxWin' },
    { k: 'effort', em: '💪', key: 'fc.rxEffort' }
  ];
  var FC_HEART = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 20.4 4.6 13a4.9 4.9 0 0 1 7-6.9l.4.4.4-.4a4.9 4.9 0 0 1 7 6.9Z"/></svg>';
  var FC_ANON = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="8.6" r="3.1" stroke="currentColor" stroke-width="1.8"/><path d="M6.2 19c.7-3 3-4.6 5.8-4.6s5.1 1.6 5.8 4.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

  /* v3.44.0 💬 오늘의 질문 배지 — 질문 칸으로 남긴 글에만 붙입니다.
   *  v3.45.0부터 수아 님 요청으로 질문 번호까지 붙입니다('💬 오늘의 질문 · Q4').
   *  문구는 fc.qBadge(번호 없음) · fc.qBadgeNo(번호 포함) 10개국어로 이미 들어 있습니다. */
  var FC_QBADGE_NO = true;   /* v3.45.0 — 목록 배지에 '💬 오늘의 질문 · Q4'처럼 질문 번호까지 */
  function fcQBadgeHTML(it) {
    if (!it || !it.q) return '';
    var no = Number(it.q.no) || 0;
    var label = FC_QBADGE_NO && no ? T('fc.qBadgeNo', { n: no }) : T('fc.qBadge');
    return '<span class="ann qb">' + esc(label) + '</span>';
  }

  function fcDevice() {
    var d = store.get('dk.signal.device', '');
    if (!d || d.length < 8) {
      d = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
      store.set('dk.signal.device', d);
    }
    return d;
  }
  function fcMap(key) {
    try { return JSON.parse(store.get(key, '{}')) || {}; } catch (e) { return {}; }
  }
  function fcMark(key, id) {
    var m = fcMap(key);
    m[id] = 1;
    store.set(key, JSON.stringify(m));
  }
  function fcHearted(id) { return !!fcMap(FC_HEART_KEY)[id]; }
  function fcReported(id) { return !!fcMap(FC_REPORT_KEY)[id]; }
  function fcPlayerName(key) {
    var p = PLAYERS.filter(function (x) { return x.key === key; })[0];
    return p ? pName(p) : key;
  }
  function fcPlayerAv(key) {
    var p = PLAYERS.filter(function (x) { return x.key === key; })[0];
    return p ? pAvatar(p) : '?';
  }
  function fcLangLabel(code) { return FC_LANG_LABEL[code] || String(code || '').toUpperCase(); }

  /* ---------- v3.58.0 🌐 자동 번역 설정 (설문 3번 · 이 기기에만 저장) ----------
   *  on   : 자동 번역(해외 팬 글을 내 언어로) — 기본 ON(예전과 같은 화면)
   *  orig : 원문도 함께 보기 — 기본 ON. 끄면 번역문만 크게 보여 줍니다.
   *  skip : 번역에서 빼기로 고른 언어 — 그 언어 글은 자동 번역하지 않습니다(글별 🌐 버튼은 그대로).
   *  전역 설정과 글별 접기 상태는 서로 덮어쓰지 않습니다. */
  var TR_KEY = 'dk.signal.tr';
  var TR_LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];
  var TR = (function () {
    var base = { on: true, orig: true, skip: [] };
    var raw = null;
    try { raw = JSON.parse(store.get(TR_KEY, 'null')); } catch (e) { raw = null; }
    if (!raw || typeof raw !== 'object') return base;
    return {
      on: raw.on !== false,
      orig: raw.orig !== false,
      skip: Array.isArray(raw.skip) ? raw.skip.filter(function (x) { return TR_LANGS.indexOf(x) > -1; }) : []
    };
  })();
  function trSave() { try { store.set(TR_KEY, JSON.stringify(TR)); } catch (e) {} }

  /* ---------- v3.67.30 💾 자동번역 기기 캐시 (localStorage · 24시간) ----------
   *  FC.tr/BD.tr 메모리 캐시는 세션 한정이라, 앱을 다시 열면 같은 글을 또 번역(?tr=1)했습니다.
   *  번역은 텍스트+받는 언어로만 정해지므로 그 키로 localStorage 에 24시간 보관해
   *  재방문 때 요청 자체를 0으로 만듭니다(서버 번역 캐시와 같은 24시간 TTL).
   *  · 서버 번역 규칙이 바뀌면 TRC_KEY 의 버전을 올려 예전 값을 버립니다.
   *    v3.67.47 — 'Fighting Doran' → '도란과 싸우기' 오역 등이 기기에 24시간 남지 않게 v2 로 올렸습니다.
   *  · 용량 안전: 항목 수(240)·전체 글자 수(18만) 상한 · 넘치면 오래된 것부터 · 500자 초과 결과는 안 담습니다. */
  var TRC_KEY = 'dk.signal.tr.cache.v2';
  /* v3.67.47 — 번역 API 주소에 붙이는 규칙 버전. 서버 CDN 캐시(1시간)도 URL 마다 따로 잡히므로
   *  값을 올리면 예전 오역이 CDN 에 남아 있어도 즉시 새 번역을 받아 옵니다. */
  var TRV = '2b';
  function trApiUrl(src, to, from) {
    return '?tr=1&to=' + encodeURIComponent(to) + '&from=' + encodeURIComponent(from || '') +
      '&text=' + encodeURIComponent(src) + '&v=' + TRV;
  }
  var TRC_TTL = 24 * 3600 * 1000;
  var TRC_MAX = 240;
  var TRC_CHARS = 180000;
  var TRC = null;
  var TRC_TIMER = null;
  function trcHash(s) {
    /* 두 32비트 해시(FNV-1a · djb2 변형) + 길이 — 다른 텍스트가 같은 칸에 닿지 않게 */
    var h1 = 0x811c9dc5, h2 = 5381;
    var t = String(s || '');
    for (var i = 0; i < t.length; i++) {
      var c = t.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = (((h2 << 5) + h2) + c) >>> 0;
    }
    return t.length + '-' + h1.toString(36) + '-' + h2.toString(36);
  }
  function trcKeyOf(text, to) { return String(to || '') + '|' + trcHash(text); }
  function trcLoad() {
    if (TRC) return TRC;
    TRC = {};
    try {
      var raw = JSON.parse(store.get(TRC_KEY, '{}'));
      if (raw && raw.v === 2 && raw.m && typeof raw.m === 'object') TRC = raw.m;
    } catch (e) { TRC = {}; }
    return TRC;
  }
  function trcGet(text, to) {
    if (!text) return '';
    try {
      var m = trcLoad();
      var k = trcKeyOf(text, to);
      var row = m[k];
      if (!row || typeof row.t !== 'string' || !row.t) return '';
      if (!(Number(row.at) > 0) || (Date.now() - Number(row.at)) > TRC_TTL) { delete m[k]; return ''; }
      return row.t;
    } catch (e) { return ''; }
  }
  function trcSaveSoon() {
    if (TRC_TIMER) return;
    TRC_TIMER = setTimeout(function () {
      TRC_TIMER = null;
      try {
        var m = TRC || {};
        if (!Object.keys(m).length) { store.del(TRC_KEY); return; }
        store.set(TRC_KEY, JSON.stringify({ v: 2, m: m }));
      } catch (e) { /* 저장 실패(용량·사생활 모드)는 무시 — 메모리 캐시는 그대로 */ }
    }, 400);
  }
  function trcPut(text, to, out) {
    var t = String(out || '');
    if (!text || !t || t.length > 500) return;
    try {
      var m = trcLoad();
      m[trcKeyOf(text, to)] = { t: t, at: Date.now() };
      var now = Date.now();
      var keys = Object.keys(m);
      var total = 0;
      keys.forEach(function (k) {
        if (!(m[k] && Number(m[k].at) > 0) || now - Number(m[k].at) > TRC_TTL) { delete m[k]; return; }
        total += (m[k].t || '').length;
      });
      keys = Object.keys(m);
      if (keys.length > TRC_MAX || total > TRC_CHARS) {
        keys.sort(function (a, b) { return Number(m[a].at) - Number(m[b].at); });
        var i = 0;
        while (i < keys.length && (keys.length - i > TRC_MAX || total > TRC_CHARS)) {
          total -= (m[keys[i]].t || '').length;
          delete m[keys[i]];
          i++;
        }
      }
      trcSaveSoon();
    } catch (e) {}
  }

  function fcTrSkipped(it) {
    if (!it) return false;
    var src = fcTrSource(it);
    var actual = fcLangGuess(src) || it.lang || '';
    return !!actual && TR.skip.indexOf(actual) > -1;
  }
  function renderTrChips() {
    var host = $('#tlChips');
    if (!host) return;
    var mine = lang();
    var list = (window.I18N.LANGS || []).filter(function (l) { return l.code !== mine; });
    host.innerHTML = list.map(function (l) {
      var out = TR.skip.indexOf(l.code) > -1;
      return '<button class="tl-chip' + (out ? ' is-out' : '') + '" type="button" data-tl-lang="' + esc(l.code) + '"' +
        ' aria-pressed="' + out + '" aria-label="' + esc(T(out ? 'tl.chipBack' : 'tl.chipAria', { lang: l.name })) + '">' +
        '<span class="tc-n">' + esc(l.name) + '</span>' +
        '<span class="tc-x" aria-hidden="true">' + (out ? '+' : '✕') + '</span></button>';
    }).join('');
  }
  function renderTrBar() {
    var st = $('#tlState');
    if (st) st.textContent = T(TR.on ? 'tl.on' : 'tl.off');
    /* v3.58.1 — 큰 막대 대신 제목 옆 소형 알약(.tl-pill) 하나만 상태를 표시합니다. */
    var pill = $('#tlPill');
    if (pill) pill.classList.toggle('is-off', !TR.on);
    var a = $('#tlAuto');
    if (a) { a.classList.toggle('is-on', TR.on); a.setAttribute('aria-checked', String(TR.on)); }
    var o = $('#tlOrig');
    if (o) {
      o.classList.toggle('is-on', TR.orig);
      o.setAttribute('aria-checked', String(TR.orig));
      o.disabled = !TR.on;
      o.classList.toggle('is-disabled', !TR.on);
    }
    var note = $('#tlOffNote');
    if (note) note.hidden = TR.on;
    renderTrChips();
  }
  /* v3.58.1 — 설정은 바텀시트(#trSheet)에서. 홈 편집·알림 설정과 같은 방식(hidden + body.is-sheet)으로 엽니다. */
  function trSheetIsOpen() { var s = $('#trSheet'); return !!(s && !s.hidden); }
  function openTrSheet() {
    var host = $('#trSheet');
    if (!host) return;
    renderTrBar();
    host.hidden = false;
    document.body.classList.add('is-sheet');
    var pill = $('#tlPill');
    if (pill) pill.setAttribute('aria-expanded', 'true');
    var close = $('#trSheetClose');
    if (close) { try { close.focus({ preventScroll: true }); } catch (e) {} }
  }
  function closeTrSheet() {
    var host = $('#trSheet');
    if (!host || host.hidden) return;
    host.hidden = true;
    document.body.classList.remove('is-sheet');
    var pill = $('#tlPill');
    if (pill) { pill.setAttribute('aria-expanded', 'false'); try { pill.focus({ preventScroll: true }); } catch (e) {} }
  }
  /* 팝업·다른 화면에서 '자동 번역 설정'으로 들어올 때 — 팬 응원 탭으로 옮긴 뒤 시트를 엽니다. */
  function fcOpenTrBar() {
    fcSetView('cheer');
    openTrSheet();
  }
  /* 설정을 바꾸면 지금 목록에 바로 반영합니다(이미 받은 번역은 그대로 재사용). */
  function trChanged() {
    trSave();
    renderTrBar();
    if (!TR.on) {
      /* 전역 OFF — 글별 접힘 상태는 초기화하지 않고, 자동으로 펼쳐 둔 것만 접습니다. */
      Object.keys(FC.tr).forEach(function (id) { var t = FC.tr[id]; if (t && t.auto) t.open = false; });
    }
    fcRenderList();
  }
  /* v3.41.0 🎵 노래 추천 — 작성 모드별 상한(응원 300 · 노래 한 줄 60) */
  function fcKindOf(it) { return it && it.kind === 'song' ? 'song' : 'cheer'; }
  /* v3.56.4 — 목록 칩 4칸: 전체 · 💬 오늘의 질문 · 💌 일반 응원 · 🎵 노래 추천 */
  function fcFilterOf(it) {
    if (fcKindOf(it) === 'song') return 'song';
    return (it && it.q) ? 'q' : 'cheer';
  }
  function fcMatchFilter(it) { return FC.kindFilter === 'all' || fcFilterOf(it) === FC.kindFilter; }
  function fcFilterTotal() {
    var c = FC.counts || {};
    var p = FC.player;
    if (FC.kindFilter === 'song') return Number((c.songByPlayer || {})[p]) || 0;
    if (FC.kindFilter === 'q') return Number((c.qByPlayer || {})[p]) || 0;
    if (FC.kindFilter === 'cheer') return Number((c.plainByPlayer || {})[p]) || 0;
    return Number((c.players || {})[p]) || 0;
  }
  function fcMax() { return FC.kind === 'song' ? FC_SONG_MAX : FC_TEXT_MAX; }
  function fcLen(s) { return Array.from(String(s == null ? '' : s)).length; }
  function fcNum(n) { return String(n == null ? 0 : n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function fcText(text) { return esc(text).replace(/\n/g, '<br>'); }
  /* v3.41.1 🎧 노래 추천 질문 — 접속자 로컬 시각(아침·낮·저녁·새벽)에 맞는 한 줄 */
  function fcSongAsk(nameHTML) { return T(window.I18N.songAskKey(), { name: nameHTML }); }
  /* 라벨 자리를 노래 모드용(여러 줄)으로 바꾸고, 응원 모드면 원래 '남기기' 라벨로 돌립니다. */
  function fcSetToLabel(tx, on, nameHTML) {
    if (!tx) return;
    tx.classList.toggle('is-song', !!on);
    if (tx.parentNode && tx.parentNode.classList) tx.parentNode.classList.toggle('is-song', !!on);
    tx.innerHTML = on ? fcSongAsk(nameHTML) : T('fc.freeTo', { name: nameHTML });
  }

  /* 서버 응답 — 실패해도 화면은 살아 있게(오류 문구만) */
  function fcFetch(path, opts) {
    if (!canUseApi()) return Promise.reject(new Error('offline'));
    return fetch('./api/cheer' + path, Object.assign({ cache: 'no-store' }, opts || {}))
      .then(function (r) { return r.json().catch(function () { return null; }); })
      .then(function (d) {
        if (!d) throw new Error('bad');
        return d;
      });
  }
  function fcPost(body) {
    var h = { 'Content-Type': 'application/json', 'X-App-Version': FC_APP_VERSION };
    /* v3.63 — 주인장 모드면 '딮그널 주인장' 같은 예약어 닉네임도 쓸 수 있게 토큰을 함께 보냅니다 */
    try { if (window.DKT && DKT.ownerHeaders) h = DKT.ownerHeaders(h); } catch (e) {}
    return fcFetch('', {
      method: 'POST',
      headers: h,
      body: JSON.stringify(Object.assign({ device: fcDevice() }, body))
    });
  }
  /* v3.35.0 — 사후 철회는 PATCH/DELETE (같은 /api/cheer) */
  function fcSend2(method, body) {
    return fcFetch('', {
      method: method,
      headers: { 'Content-Type': 'application/json', 'X-App-Version': FC_APP_VERSION },
      body: JSON.stringify(Object.assign({ device: fcDevice() }, body))
    });
  }
  /* GET 에도 기기를 붙입니다 — ⚡ 1초 응원의 '내가 오늘 누른 버튼' 표시용 */
  function fcQuery(qs) {
    return qs + (qs.indexOf('?') > -1 ? '&' : '?') + 'device=' + encodeURIComponent(fcDevice());
  }

  /* ---------- 화면 전환 (v3.67.38 · 3칸 통합: 💬 응원·플리 | 📋 자유게시판 | 📖 메시지북) ---------- */
  var FC_VIEW_KEY = 'dk.signal.cheerView';
  /* v3.67.38 — 칸 순서를 화면과 같게: 💬 응원·플리(기본) · 📋 자유게시판 · 📖 메시지북
   *  · 기존 🎧 플레이리스트 칸은 응원·플리 안 필터 칩(🎧 플리 = kindFilter 'song')으로 합쳤습니다.
   *  · 예전 저장값·딥링크(?sub=playlist · 팝업 바로가기)는 응원·플리 + 🎧 플리 필터로 이어받습니다. */
  var FC_VIEWS = ['cheer', 'board', 'book'];
  var FC_PANES = ['cheer', 'board', 'book'];
  function fcNormView(v) {
    var x = String(v || '');
    /* 기록실 안 '팬 응원'으로 들어오던 예전 상태·딥링크 호환 */
    if (x === 'season' || x === 'records') return 'cheer';
    /* v3.67.38 — 합쳐진 플레이리스트 칸은 응원·플리로 */
    if (x === 'playlist') return 'cheer';
    /* v3.67.38 — 값이 없거나 모르는 값이면 기본 칸은 💬 응원·플리 */
    return FC_VIEWS.indexOf(x) > -1 ? x : 'cheer';
  }
  function fcSetView(view, opts) {
    var rawView = String(view || '');
    FC.view = fcNormView(view);
    if (rawView === 'playlist') {
      /* 예전 플레이리스트 바로가기 → 응원·플리 + 🎧 플리 필터 */
      if (FC.kindFilter !== 'song') { FC.kindFilter = 'song'; FC.items = []; FC.tr = {}; FC.loaded = false; }
      if (FC.kind !== 'song') FC.kind = 'song';
    }
    FC_PANES.forEach(function (v) {
      var el = $('#fcPane' + v.charAt(0).toUpperCase() + v.slice(1));
      if (el) el.hidden = FC.view !== v;
    });
    /* v3.67.38 — 합쳐져 더는 탭으로 열리지 않는 #fcPanePlaylist 는 항상 숨김 */
    var plOld = $('#fcPanePlaylist');
    if (plOld) plOld.hidden = true;
    /* v3.54.0 — 세 탭 모두 서브탭 위의 테마 배너를 그대로 씁니다. 탭을 옮겨도 배너는 숨기지 않고, 부제만 그 탭에 맞게 다시 그립니다.
     * v3.67.0 — 자유게시판은 선수와 상관없는 공용 게시판입니다.
     * v3.67.1 — 표지 배너(#bkCover)는 📖 메시지북 칸 안으로 옮겼습니다(위쪽 공통 배너가 메시지북 탭과 겹친다는 지적).
     *  그래서 칸을 옮길 때마다 배너를 다시 그리되 숨기지는 않고, 선수 선택은 세 칸 모두에서 맞춰 줍니다. */
    bkRenderCover();
    var pillHint = $('.fc-pillhint');
    if (pillHint) pillHint.hidden = FC.view === 'board';
    $$('#fcTabs .fp').forEach(function (b) {
      var on = b.getAttribute('data-fc-view') === FC.view;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', String(on));
    });
    /* 마지막으로 보던 칸을 기기에 기억 — 팬 응원 탭을 다시 열면 그 칸으로 */
    try { store.set(FC_VIEW_KEY, FC.view); } catch (e) {}
    if (FC.view === 'cheer') {
      if (!FC.loaded) fcLoad(true);
      else fcRenderMeta();
    } else if (FC.view === 'board') {
      /* v3.67.0 📋 자유게시판 — 처음 열 때 한 번만 받고, 다시 열면 지금 값으로 다시 그림 */
      if (!BD.loaded) bdLoad(true);
      else bdRender();
    } else if (FC.view === 'playlist') {
      if (!PL.loaded) plLoad(true);
      else plRenderAll();
    } else if (FC.view === 'book') {
      if (!BK.player || BK.player !== FC.player) { BK.loaded = false; }
      bkRenderCover();
      bkRenderCorners();
      if (!BK.loaded) bkLoad(true);
      else bkRenderAll();
    }
    if (opts && opts.scroll) {
      setTimeout(function () {
        var host = $('#fcTabs');
        if (host) { try { host.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {} }
      }, 60);
    }
  }

  function fcErrText(code) {
    var map = {
      nick_length: 'fc.errNickLength', nick_blank: 'fc.errNickBlank',
      nick_reserved: 'fc.errNickReserved', nick_word: 'fc.errNickWord',
      empty: 'fc.errEmpty', length: 'fc.errLength', link: 'fc.errLink',
      word: 'fc.errWord', spam: 'fc.errSpam', player: 'fc.errSend',
      cooldown: 'fc.errCooldown', question_changed: 'fc.qChanged',
      duplicate: 'fc.sheetDup', pending: 'fc.sheetDup', token: 'fc.mineFail',
      length: (FC.kind === 'song' ? 'fc.errSongLength' : 'fc.errLength')
    };
    return T(map[code] || 'fc.errSend');
  }

  /* ---------- 불러오기 ---------- */
  function fcLoad(reset) {
    if (FC.loading) return;
    if (!canUseApi()) {
      FC.loaded = true;
      FC.err = 'fc.errLoad';
      fcRenderMeta();
      fcRenderList();
      return;
    }
    var offset = reset ? 0 : FC.items.length;
    FC.loading = true;
    FC.err = '';
    if (reset) FC.items = [];
    fcSyncForm();
    fcFetch(fcQuery('?player=' + encodeURIComponent(FC.player) + '&sort=' + FC.sort + '&kind=' + FC.kindFilter + '&offset=' + offset + '&limit=' + FC_PAGE))
      .then(function (d) {
        FC.loading = false;
        FC.loaded = true;
        if (!d.ok) { FC.err = 'fc.errLoad'; return; }
        FC.items = reset ? d.items : FC.items.concat(d.items || []);
        FC.total = Number(d.total) || 0;
        FC.today = Number(d.today) || 0;
        FC.counts = d.counts || FC.counts;
        /* v3.33.0 — ⚡ 1초 응원(분리 집계) · 💬 오늘의 질문 번호 */
        fcTakeReact(d.react);
        fcTakeQuestion(d.question);
        fcRenderAll();
      })
      .catch(function () {
        FC.loading = false;
        FC.loaded = true;
        FC.err = 'fc.errLoad';
        fcRenderAll();
      });
  }

  /* ---------- 그리기 ---------- */
  function fcRenderPicks() {
    var host = $('#fcPick');
    if (!host) return;
    host.innerHTML = PLAYERS.map(function (p, i) {
      var on = p.key === FC.player;
      var n = FC.counts && FC.counts.players ? (FC.counts.players[p.key] || 0) : 0;
      var fav = p.key === (store.get(MYPICK_KEY, DEFAULT_PICK) || DEFAULT_PICK);
      return '<button class="mp' + (on ? ' on' : '') + '" type="button" role="radio" aria-checked="' + on + '"' +
        ' data-fc-player="' + p.key + '" aria-label="' + esc(pName(p) + ' · ' + T('fc.pickOne', { n: fcNum(n) })) + '">' +
        '<span class="mp-av" aria-hidden="true">' + esc(pAvatar(p)) + '<i class="mp-check">✓</i></span>' +
        '<span class="mp-nm">' + (fav ? '<i class="mp-fav" aria-hidden="true">★</i>' : '') + esc(pName(p)) + '</span>' +
        '<span class="mp-ct">' + FC_BUBBLE + fcNum(n) + '</span>' +
      '</button>';
    }).join('');
  }

  function fcRenderMeta() {
    var meta = $('#fcMeta');
    if (meta) {
      meta.innerHTML = T(pk('fc.meta', FC.today), { n: '<b>' + fcNum(FC.today) + '</b>' });
      /* {n} 자리에 <b> 를 넣었으므로 태그가 살아 있도록 textContent 대신 innerHTML — 값은 숫자뿐입니다. */
    }
    var total = $('#fcTotal');
    if (total) {
      total.innerHTML = FC_BUBBLE + fcNum(FC.counts ? FC.counts.total : 0);
      var nTotal = Number(FC.counts ? FC.counts.total : 0) || 0;
      total.title = T(pk('fc.totalAria', nTotal), { n: fcNum(nTotal) });
    }
    var where = $('#fcWhere');
    if (where) {
      /* v3.56.4 — 지금 보는 종류에 맞는 줄 (전체·오늘의 질문·일반 응원·노래 추천) */
      var whereKey = FC.kindFilter === 'song' ? 'fc.whereSong'
        : FC.kindFilter === 'q' ? 'fc.whereQ'
        : FC.kindFilter === 'cheer' ? 'fc.whereCheer' : 'fc.where';
      where.innerHTML = T(whereKey, { name: esc(fcPlayerName(FC.player)) })
        .replace('{n}', '<b>' + fcNum(FC.total) + '</b>');
    }
    /* v3.41.0 — 종류 필터 칩 숫자(서버 기준 · 삭제·숨김·신고 제외)
     *  v3.56.4 — 전체 · 💬 오늘의 질문 · 💌 일반 응원 · 🎵 노래 추천 */
    var fcCnt = FC.counts || {};
    var setChip = function (sel, n) { var el = $(sel); if (el) el.textContent = fcNum(Number(n) || 0); };
    setChip('#fcFAll', (fcCnt.players || {})[FC.player]);
    setChip('#fcFQ', (fcCnt.qByPlayer || {})[FC.player]);
    setChip('#fcFCheer', (fcCnt.plainByPlayer || {})[FC.player]);
    setChip('#fcFSong', (fcCnt.songByPlayer || {})[FC.player]);
    $$('#fcFilter [data-fc-filter]').forEach(function (b) {
      var on = b.getAttribute('data-fc-filter') === FC.kindFilter;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', String(on));
    });
    var more = $('#fcMore');
    var rest = Math.max(0, FC.total - FC.items.length);
    if (more) {
      more.hidden = rest <= 0;
      more.innerHTML = '<span>' + T('fc.more', { name: esc(fcPlayerName(FC.player)) }).replace('{n}', '<span class="fc-num">' + fcNum(rest) + '</span>') + '</span>' +
        '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 9.5 12 15.5 18 9.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }
    var empty = $('#fcEmpty');
    if (empty) {
      empty.hidden = !(FC.loaded && !FC.items.length);
      var emptyKey = FC.kindFilter === 'song' ? 'fc.emptySong'
        : FC.kindFilter === 'q' ? 'fc.emptyQ'
        : FC.kindFilter === 'cheer' ? 'fc.emptyCheer' : 'fc.empty';
      empty.textContent = FC.err ? T(FC.err) : T(emptyKey, { name: fcPlayerName(FC.player) });
    }
    fcRenderTabCounts();
  }

  /* v3.64.2 — 응원 글의 칭호 배지: titles.js 의 역매핑으로 지금 언어에 맞춰 다시 그립니다.
   *  (titles.js 가 없거나 표에 없는 문구면 저장된 문자열 그대로) */
  function fcTitleBadge(it) {
    if (!it || (!it.title && !it.titleId)) return '';
    try {
      if (window.DKT && DKT.titleBadge) return String(DKT.titleBadge(it) || '');
    } catch (e) {}
    return String(it.title || '');
  }

  function fcItemHTML(it) {
    var nick = it.nick ? it.nick : '';
    var av = nick ? '<span class="cb" aria-hidden="true">' + esc(Array.from(nick)[0] || '?') + '</span>'
      : '<span class="cb anon" aria-hidden="true">' + FC_ANON + '</span>';
    var who = nick
      ? '<b>' + esc(nick) + '</b>' + (it.tag ? ' <em class="fc-hash">#' + esc(it.tag) + '</em>' : '')
      : '<b class="anon-nm">' + esc(T('fc.anon')) + '</b>';
    var ann = '';
    /* v3.63 🏅 칭호 도감에서 장착한 칭호 — 닉네임 옆에 그대로
     *  v3.64.2 — 글에 저장된 칭호(이름 문자열 또는 ID)를 '지금 보는 언어'로 다시 그립니다.
     *    (예전 글의 Ddimbungi 1 · ドトリ団 入団 같은 타 언어 표기도 지금 언어로) */
    var tBadge = fcTitleBadge(it);
    if (tBadge) ann += '<span class="ann cpw" aria-hidden="true">' + esc(tBadge) + '</span>';
    /* v3.57.0 🚗 딮붕이1 — 7종 완주 팬이 남긴 글 (서버가 badge 를 함께 내려 줍니다) */
    if (it.badge === DKF_TITLE_BADGE && !tBadge) ann += '<span class="ann dkb1" aria-hidden="true">🚗 ' + esc(T('dkf.titleName')) + '</span>';
    if (it.bookType === 'birthday') ann += '<span class="ann bday">' + esc(T('fc.bookBirthday')) + '</span>';
    else if (it.bookType === 'debut') ann += '<span class="ann debut">' + esc(T('fc.bookDebut')) + '</span>';
    /* v3.41.0 🎵 앰버 배지 — 언어·생일 배지와 flex-wrap 한 줄에서 겹치지 않게 */
    if (fcKindOf(it) === 'song') ann += '<span class="ann song"><span class="em" aria-hidden="true">🎵</span>' + esc(T('fc.songBadge')) + '</span>';
    if (it.dupSong) ann += '<span class="ann dup">' + esc(T('fc.dupSong')) + '</span>';
    /* v3.44.0 💬 오늘의 질문 — 질문 칸으로 남긴 글에만, 언어 배지 바로 앞 */
    ann += fcQBadgeHTML(it);
    var lng = it.lang && it.lang !== lang() ? '<span class="lng">' + esc(fcLangLabel(it.lang)) + '</span>' : '';

    var hearts = Number(it.hearts) || 0;
    var on = fcHearted(it.id);
    var tr = FC.tr[it.id];
    var needTr = fcTrNeeded(it);
    var skipped = fcTrSkipped(it);
    /* v3.58.0 — 전역 자동 번역이 켜져 있고, 이 언어를 빼지 않았으면 번역문을 기본으로 펼칩니다.
     *  꺼 두었거나 뺀 언어는 글별 🌐 번역 보기로 직접 열 수 있어요(글별 상태 보존). */
    var trOpen = tr && tr.open !== undefined ? tr.open !== false : (TR.on && !skipped);
    var trBtn = '';
    if (needTr) {
      var trLoad = tr && tr.state === 'loading';
      trBtn = '<button class="act tr-btn' + (trOpen && tr && tr.state === 'ok' ? ' is-open' : '') + (trOpen ? ' is-auto' : '') + '" type="button" data-fc-tr="' + it.id + '"' +
        (trLoad ? ' disabled' : '') + '>' +
        '🌐 ' + esc(trLoad ? T('fc.trLoading') : (trOpen ? T('fc.trHide') : T('fc.trShow'))) +
        '</button>';
    }
    /* v3.41.0 — 🌐 를 누르지 않아도 원문 아래 번역문이 기본으로 펼쳐집니다(토글은 '번역 접기').
     *  노래 추천은 가수·곡명을 원문 그대로 두고 추천 이유만 번역해 보여 줍니다.
     *  v3.58.0 — '원문도 함께 보기'를 끄면 번역문만 보이고 원문 줄은 접힙니다. */
    var trBox = '';
    var trOnly = !!(!TR.orig && trOpen && tr && tr.state === 'ok');
    if (needTr && trOpen && tr && tr.state === 'ok') {
      var trBody = '';
      if (it.song && it.song.reason) {
        trBody = '<span class="tr-keep">' + esc(String(it.song.artist || '') + ' - ' + String(it.song.title || '')) + '</span>' +
          '<span class="tr-tag">' + esc(T('fc.trKeep')) + '</span>' +
          (tr.text ? ' · ' + fcText(tr.text) : '');
      } else {
        trBody = fcText(tr.text);
      }
      trBox = '<div class="tr-box is-auto"><span class="tr-k">' + esc(T('fc.trLabel', { lang: fcLangLabel(lang()) })) +
        (trOnly ? '' : ' <em>· ' + esc(it.song && it.song.reason ? T('fc.trKeepNote') : T('fc.trAuto')) + '</em>') + '</span>' +
        '<p class="tr-t">' + trBody + '</p></div>';
    } else if (needTr && trOpen && tr && tr.state === 'fail') {
      trBox = '<p class="fc-msg is-err">' + esc(T('fc.trFail')) + '</p>';
    }

    var mine = fcMyToken(it.id) ? ' is-mine' : '';
    var mineActs = '';
    if (mine) {
      var asking = FC.delAsk === it.id;
      mineActs = '<div class="ci-mine">' +
        '<span class="cim-tag">' + esc(T('fc.mineTag')) + '</span>' +
        '<button class="act cim' + (it.bookExclude ? ' is-off' : '') + '" type="button" data-fc-mine="' + it.id + '"' +
          ' aria-pressed="' + (it.bookExclude ? 'true' : 'false') + '">' +
          esc(it.bookExclude ? T('fc.mineBookOn') : T('fc.mineBookOff')) + '</button>' +
        (asking
          ? '<span class="cim-ask">' + esc(T('fc.mineDelAsk')) +
            '<button class="act cim-cancel" type="button" data-fc-mine-cancel="' + it.id + '">' + esc(T('fc.mineDelNo')) + '</button>' +
            '<button class="act cim-del" type="button" data-fc-mine-del="' + it.id + '">' + esc(T('fc.mineDelYes')) + '</button></span>'
          : '<button class="act cim-del" type="button" data-fc-mine-ask="' + it.id + '">' + esc(T('fc.mineDel')) + '</button>') +
      '</div>';
    }

    return '<li class="ci' + mine + (trOnly ? ' is-tronly' : '') + '" data-fc-id="' + esc(it.id) + '">' +
      '<div class="ci-top">' + av +
        '<div class="ci-body">' +
          '<div class="ci-who">' + who + ann + lng + '<span class="cd">' + esc(relTime(it.ts)) + '</span></div>' +
          '<p class="ct' + (lng ? ' orig' : '') + '">' + fcText(it.text) + '</p>' + trBox +
        '</div>' +
      '</div>' +
      '<div class="ci-acts">' +
        '<button class="act heart' + (on ? '' : ' is-off') + '" type="button" data-fc-heart="' + it.id + '"' +
          ' aria-pressed="' + on + '" aria-label="' + esc(T('fc.heartAria', { n: hearts })) + '">' + FC_HEART + hearts + '</button>' +
        trBtn +
        '<button class="act rep" type="button" data-fc-report="' + it.id + '">🚩 ' + esc(T('fc.report')) + '</button>' +
      '</div>' +
      mineActs +
    '</li>';
  }

  function fcRenderList() {
    var host = $('#fcList');
    if (!host) return;
    /* v3.67.30 — 기기 번역 캐시에 있는 글은 그리기 전에 채워 두어(요청 0) 대기열을 차지하지 않게 */
    fcPrefillTr();
    host.innerHTML = FC.items.map(fcItemHTML).join('');
    fcAutoTr();
  }

  /* ---------- 번역 자동 펼침 (v3.41.0) ----------
   * 해외 팬 글(일반 · 노래 추천 모두)은 🌐 를 누르지 않아도 원문 아래 번역문을 기본으로 보여 줍니다.
   *  · 한 번에 최대 8건만 미리 받고(서버 24시간 캐시), 나머지는 원할 때 🌐 로
   *  · 노래 추천은 가수·곡명을 번역하지 않고 추천 이유만 번역합니다.
   *  · 같은 언어 글은 번역하지 않습니다. */
  /* ---------- v3.52.0 번역 스마트 숨김 — 글 본문의 실제 언어 ----------
   * 작성자가 고른 언어(it.lang)와 본문이 실제로 쓰인 언어는 다를 수 있습니다
   * (예: EN 으로 설정한 외국인이 한국어로 글을 쓴 경우).
   *  · 한글 음절이 주를 이루면 ko · 가나가 있으면 ja · 태국 문자가 주를 이루면 th
   *  · 한자가 주를 이루면 번체 전용 글자 비율로 zh/tw
   *  · 라틴 문자는 흔한 단어가 두 개 이상 걸릴 때만 en/es/pt/vi/id
   *  · 판단이 서지 않으면 '' — 작성자 언어(it.lang)로 되돌립니다.
   *  (서버 api/_lib/cheer.js 의 guessLang 과 같은 규칙 · tools/api_smoke.js 가 둘을 함께 확인)
   * 언어 배지(lng)는 작성자가 고른 언어 그대로 두고, 번역 버튼·자동 번역만 이 판별로 숨깁니다. */
  var FC_TRAD_ONLY = '們個這說愛時誰為對開關點歡樂還嗎麼樣無讓給沒發現實應該會來國車東長門風飛馬鳥魚龍';
  var FC_LATIN_HINTS = {
    en: ['the', 'you', 'and', 'that', 'with', 'for', 'have', 'this', 'are', 'not', 'was', 'all', 'but', 'from', 'they', 'your', 'when', 'what', 'love', 'know'],
    es: ['que', 'por', 'para', 'pero', 'como', 'cuando', 'corazón', 'amor', 'quiero', 'nunca', 'siempre', 'estoy', 'está', 'más', 'tú', 'yo', 'eres', 'todo', 'nada'],
    pt: ['que', 'não', 'você', 'meu', 'minha', 'está', 'estou', 'porque', 'coração', 'amor', 'quero', 'sempre', 'nunca', 'quando', 'também', 'aqui', 'muito', 'vou', 'para', 'com'],
    vi: ['của', 'và', 'là', 'không', 'anh', 'em', 'tôi', 'người', 'những', 'được', 'cho', 'một', 'trong', 'khi', 'như', 'nếu', 'mình', 'yêu'],
    id: ['yang', 'dan', 'aku', 'kamu', 'tidak', 'dengan', 'untuk', 'dari', 'ini', 'itu', 'kita', 'kau', 'cinta', 'akan', 'sudah', 'masih', 'hanya', 'saja']
  };
  function fcLangGuess(text) {
    var raw = String(text || '');
    var s = raw.replace(/\s+/g, '');
    var n = s.length || 1;
    function cnt(re) { var m = s.match(re); return m ? m.length : 0; }
    if (cnt(/[\uAC00-\uD7A3\u1100-\u11FF\u3130-\u318F]/g) / n > 0.12) return 'ko';
    if (cnt(/[\u3040-\u30FF]/g) / n > 0.02) return 'ja';
    if (cnt(/[\u0E00-\u0E7F]/g) / n > 0.08) return 'th';
    var han = cnt(/[\u4E00-\u9FFF]/g);
    if (han / n > 0.12) {
      var trad = 0;
      for (var i = 0; i < s.length; i++) { if (FC_TRAD_ONLY.indexOf(s.charAt(i)) > -1) trad++; }
      return trad / han > 0.03 ? 'tw' : 'zh';
    }
    var low = raw.toLowerCase();
    if (/[ăâđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/.test(low)) return 'vi';
    var words = low.replace(/[^a-zà-öø-ÿ0-9'\s]/g, ' ').split(/\s+/).filter(Boolean);
    if (!words.length) return '';
    var seen = {};
    words.forEach(function (w) { seen[w] = 1; });
    var best = '';
    var bestScore = 0;
    var second = 0;
    Object.keys(FC_LATIN_HINTS).forEach(function (k) {
      var sc = 0;
      FC_LATIN_HINTS[k].forEach(function (w) { if (seen[w]) sc++; });
      if (sc > bestScore) { second = bestScore; bestScore = sc; best = k; }
      else if (sc > second) second = sc;
    });
    /* v3.67.47 — 서버 guessLang 과 같은 규칙: 짧은 라틴 응원글('Fighting Doran' 등)은 흔한 단어가
     *  하나만 걸려도 그 언어로, 하나도 안 걸려도 낱말 2개 이상인 라틴 문장은 영어(en)로 봅니다. */
    if (bestScore >= 1 && bestScore > second) return best;
    if (words.length >= 2) return 'en';
    return '';
  }

  function fcTrNeeded(it) {
    if (!it) return false;
    if (it.song && !it.song.reason) return false;   /* 곡 이름만 있으면 번역할 문장이 없습니다 */
    var src = fcTrSource(it);
    if (!src) return false;
    /* 본문의 실제 언어를 먼저 보고, 판단이 서지 않을 때만 작성자가 고른 언어로 */
    var actual = fcLangGuess(src) || it.lang || '';
    if (!actual) return false;
    return actual !== lang();
  }
  function fcTrSource(it) {
    return it.song && it.song.reason ? it.song.reason : String(it.text || '');
  }
  /* v3.67.30 — 기기 번역 캐시(localStorage)에서 FC.tr[id] 를 미리 채움. 캐시에 없으면 false
   *  · 자동 번역(TR.on)이 켜져 있고, 빼기로 고른 언어(fcTrSkipped)가 아닐 때만 — 수동 🌐 버튼은
   *    fcFetchTr 이 같은 캐시로 즉시 답합니다. */
  function fcTrFill(it) {
    if (!it || FC.tr[it.id] || !TR.on || !fcTrNeeded(it) || fcTrSkipped(it)) return false;
    var to = lang();
    var hit = trcGet(fcTrSource(it), to);
    if (!hit) return false;
    FC.tr[it.id] = { state: 'ok', text: hit, open: true, to: to, auto: true, cached: true };
    return true;
  }
  function fcPrefillTr() {
    for (var i = 0; i < FC.items.length; i++) fcTrFill(FC.items[i]);
  }
  function fcFetchTr(it) {
    if (!fcTrNeeded(it)) return Promise.resolve();
    var id = it.id;
    var to = lang();
    var auto = TR.on && !fcTrSkipped(it);
    var src = fcTrSource(it);
    /* v3.67.30 — 기기 캐시(24시간)에 있으면 서버를 부르지 않습니다 */
    var hitC = trcGet(src, to);
    if (hitC) {
      FC.tr[id] = { state: 'ok', text: hitC, open: true, to: to, auto: auto, cached: true };
      fcRenderList();
      return Promise.resolve();
    }
    FC.tr[id] = { state: 'loading', text: '', open: true, to: to, auto: auto };
    fcRenderList();
    /* v3.67.47 — from 은 작성자 태그(it.lang)가 아니라 본문에서 읽은 실제 언어를 보냅니다 */
    return fcFetch(trApiUrl(src, to, fcLangGuess(src) || it.lang || ''))
      .then(function (d) {
        if (lang() !== to) return;   /* 그사이 언어를 바꿨으면 버립니다 */
        if (d && d.ok && d.text) trcPut(src, to, d.text);
        FC.tr[id] = { state: d && d.ok ? 'ok' : 'fail', text: d && d.ok ? d.text : '', open: true, to: to, auto: auto };
        fcRenderList();
      })
      .catch(function () {
        FC.tr[id] = { state: 'fail', text: '', open: true, to: to, auto: auto };
        fcRenderList();
      });
  }
  function fcAutoTr() {
    if (!TR.on) return;   /* 전역 자동 번역 OFF — 글별 🌐 버튼으로만 번역합니다 */
    var queue = [];
    for (var i = 0; i < FC.items.length && queue.length < 8; i++) {
      var it = FC.items[i];
      if (fcTrNeeded(it) && !FC.tr[it.id] && !fcTrSkipped(it)) queue.push(it);
    }
    if (!queue.length) return;
    var k = 0;
    var pump = function () {
      if (k >= queue.length) return;
      var it = queue[k++];
      if (FC.tr[it.id]) { pump(); return; }
      fcFetchTr(it).then(pump, pump);
    };
    setTimeout(pump, 120);
  }

  /* ---------- ⚡ 1초 응원 (v3.33.0) ----------
   * 글 없이 숫자만 올리는 응원입니다. 글 응원(💬 칩·배너 오늘 N개)과 절대 합산하지 않고,
   * 서버가 KST 0시 기준·기기 1일 1회/버튼으로 막습니다. 다시 누르면 '이미 응원했어요'만 안내(취소 없음). */
  function fcTakeReact(r) {
    if (!r) return;
    FC.react = { today: Number(r.today) || 0, byKind: r.byKind || {}, mine: {} };
    (r.mine || []).forEach(function (k) { FC.react.mine[k] = true; });
  }

  function fcRenderReact() {
    var grid = $('#fcRxGrid');
    if (grid) {
      grid.innerHTML = FC_RX.map(function (b) {
        var n = Number(FC.react.byKind && FC.react.byKind[b.k]) || 0;
        var on = !!FC.react.mine[b.k];
        var label = T(b.key);
        return '<button class="rx-btn' + (on ? ' is-on' : '') + '" type="button" data-fc-react="' + b.k + '"' +
          ' aria-pressed="' + on + '" aria-label="' + esc(T('fc.rxAria', { label: label, n: n })) + '">' +
          '<span class="rx-em" aria-hidden="true">' + b.em + '</span>' +
          '<span class="rx-lb">' + esc(label) + '</span>' +
          '<span class="rx-n">' + fcNum(n) + '</span>' +
        '</button>';
      }).join('');
    }
    var today = $('#fcRxToday');
    if (today) today.textContent = T('fc.rxToday', { n: fcNum(FC.react.today) });
    var note = $('#fcRxNote');
    if (note) {
      note.classList.remove('is-err', 'is-done');
      if (FC.rx === 'done') {
        note.classList.add('is-done');
        note.innerHTML = '<span class="rxn-ok">' + esc(T('fc.rxDone')) + '</span> ' +
          '<button class="rxn-go" type="button" id="fcRxWrite">' + esc(T('fc.rxDoneGo')) + '</button>';
      } else if (FC.rx === 'already') {
        note.textContent = T('fc.rxAlready');
      } else if (FC.rx === 'rate') {
        note.classList.add('is-err');
        note.textContent = T('fc.rxRate');
      } else if (FC.rx === 'fail') {
        note.classList.add('is-err');
        note.textContent = T('fc.rxFail');
      } else {
        note.textContent = T('fc.rxNote');
      }
    }
  }

  function fcReact(kind) {
    if (!canUseApi()) { FC.rx = 'fail'; fcRenderReact(); return; }
    fcPost({ action: 'react', player: FC.player, kind: kind }).then(function (d) {
      if (!d || !d.ok) {
        FC.rx = d && d.error === 'rate' ? 'rate' : 'fail';
        fcRenderReact();
        return;
      }
      fcTakeReact(d.react);
      FC.rx = d.already ? 'already' : 'done';
      fcRenderReact();
      /* '이미 응원했어요'는 잠깐만 보여 주고 기본 안내로 돌아갑니다 */
      if (FC.rx === 'already') {
        setTimeout(function () { if (FC.rx === 'already') { FC.rx = ''; fcRenderReact(); } }, 3200);
      }
    }).catch(function () { FC.rx = 'fail'; fcRenderReact(); });
  }

  /* ---------- 💬 오늘의 질문 (v3.35.0 · 48문항 · 칩 원탭) ----------
   * 서버가 KST 날짜로 48문항 풀(공통 30 + 시즌/비시즌 9)을 돌리고, 문구·칩은 i18n 이 10개국어로 그립니다.
   * v3.35.0 — 칩 3개는 누르면 글 자동 채움·키보드 없이 바로 참여 +1(기기 1일 1회).
   *  ✏️ 기타(4)만 입력창 포커스 — 카운트 없이 직접 쓰는 칸입니다.
   *  같은 날 원탭한 칸으로 글을 쓰면 서버가 counted:false 로 숫자를 한 번만 셉니다. */
  function fcQNo() { return Number(FC.q && FC.q.no) || 1; }
  function fcQTotal() { return Number(FC.q && FC.q.total) || 48; }
  function fcQTokens() {
    var y = 0;
    var s = String((FC.q && FC.q.date) || '');
    var m = /^(\d{4})-/.exec(s);
    y = m ? Number(m[1]) : new Date().getFullYear();
    return qVars(player(FC.player), fcPlayerName(FC.player), y, y + 1);
  }
  function fcQChipLabel(i) { return T('fc.q' + fcQNo() + 'h' + i, fcQTokens()); }
  function fcQCounts() {
    var c = (FC.q && FC.q.counts) || [];
    return [0, 1, 2, 3].map(function (k) { return Math.max(0, Number(c[k]) || 0); });
  }
  function fcQSum() { return fcQCounts().reduce(function (a, b) { return a + b; }, 0); }
  function fcQMine() { return (FC.q && FC.q.mine) || []; }
  function fcQVoted(i) { return fcQMine().indexOf(i) > -1; }
  function fcTakeQuestion(q) {
    if (!q || q.no == null) return;
    FC.q = q;
    /* 서버가 알려 준 '내가 오늘 참여한 칸'을 쓰기 칸으로도 잡아 둡니다 */
    var mine = (q.mine || [])[0];
    if (mine) FC.chip = mine;
  }

  function fcQDateText() {
    var s = String((FC.q && FC.q.date) || '');
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    var date = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date();
    return window.I18N.shortDate(date) + ' (' + window.I18N.weekday(date) + ')';
  }

  function fcRenderQuestion() {
    var q = $('#fcQText');
    if (q) q.textContent = 'Q. ' + T('fc.q' + fcQNo(), fcQTokens());
    var no = $('#fcQNo');
    if (no) no.textContent = T('fc.qCount', { n: fcQNo(), total: fcQTotal() });
    var d = $('#fcQDate');
    if (d) d.textContent = fcQDateText();
    var counts = fcQCounts();
    var host = $('#fcQHints');
    if (host) {
      var chips = [1, 2, 3].map(function (i) {
        var n = counts[i - 1];
        var label = fcQChipLabel(i);
        var voted = fcQVoted(i);
        return '<button class="q-chip' + (voted ? ' is-voted' : '') + (FC.chip === i ? ' is-on' : '') + '" type="button" data-fc-hint="' + i + '"' +
          ' aria-pressed="' + voted + '" aria-label="' + esc(voted ? T('fc.qChipAria', { label: label, n: n }) : T('fc.bnVoteAria', { label: label, n: n })) + '">' +
          '<span class="q-cl">' + esc(label) + '</span>' +
          '<span class="q-n' + (n === 0 ? ' is-zero' : '') + '">' + n + '</span>' +
        '</button>';
      });
      chips.push('<button class="q-etc' + (FC.chip === 4 ? ' is-on' : '') + '" type="button" data-fc-hint="4"' +
        ' aria-pressed="' + (FC.chip === 4) + '" aria-label="' + esc(T('fc.qEtcAria', { n: counts[3] })) + '">' +
        '<span class="q-cl">' + esc(T('fc.qOther')) + '</span>' +
        '<span class="q-n' + (counts[3] === 0 ? ' is-zero' : '') + '">' + counts[3] + '</span>' +
      '</button>');
      host.innerHTML = chips.join('');
    }
    /* 원탭 뒤 한 줄 — ✓ 참여했어요! · 한마디도 남길래요? › */
    var voted = $('#fcQVoted');
    if (voted) {
      var mine = fcQMine()[0];
      voted.hidden = !mine;
      if (mine) {
        voted.innerHTML = '<b class="qv-ok">' + esc(T('fc.qVoted')) + '</b>' +
          '<button class="qv-go" type="button" id="fcQWrite">' + esc(T('fc.qVotedGo')) + '</button>';
      }
    }
    var note = $('#fcQNote');
    if (note) {
      note.textContent = fcQSum() === 0 ? T('fc.qZeroNote') : T('fc.qSub');
      note.classList.toggle('is-zero', fcQSum() === 0);
    }
  }

  /* 칩 원탭 — 글 자동 채움·키보드 없이 바로 +1 (기기 1일 1회 · 서버 원자적)
   * 질문이 바뀌었으면(409) 새 질문으로 바꾸고 쓰던 글은 그대로 둡니다. */
  function fcVote(i) {
    if (FC.voteBusy || !(i >= 1 && i <= 3)) return;
    if (!canUseApi()) { FC.err = 'fc.qVoteFail'; fcSyncForm(); return; }
    FC.voteBusy = i;
    FC.msg = '';
    FC.err = '';
    fcSyncForm();
    var day = String((FC.q && FC.q.date) || '');
    fcPost({
      action: 'vote', player: FC.player, chip: i, qNo: fcQNo(), dateKey: day,
      idem: 'v|' + fcDevice() + '|' + day + '|' + FC.player + '|' + i
    }).then(function (d) {
      FC.voteBusy = 0;
      if (d && d.error === 'question_changed') {
        fcTakeQuestion(d.question);
        FC.err = '';
        FC.msg = 'fc.qChanged';
        fcSyncForm();
        return;
      }
      if (!d || !d.ok) { FC.err = 'fc.qVoteFail'; fcSyncForm(); return; }
      fcTakeQuestion(d.question);
      FC.chip = i;
      FC.msg = 'fc.qVoted';
      FC.err = '';
      fcSyncForm();
      chbClear();   /* 홈 배너 숫자도 다음에 그릴 때 다시 받습니다 */
    }).catch(function () { FC.voteBusy = 0; FC.err = 'fc.qVoteFail'; fcSyncForm(); });
  }

  /* 칩 이벤트 — 1~3 은 원탭 참여, ✏️ 기타(4)만 입력창 포커스(카운트 없음) */
  function fcHint(i, opts) {
    var o = opts || {};
    if (i >= 1 && i <= 3) { fcVote(i); return; }
    FC.chip = 4;
    var box = $('#fcText');
    FC.msg = 'fc.qOtherNote';
    FC.err = '';
    if (box) { try { box.focus(); box.setSelectionRange(box.value.length, box.value.length); } catch (e) {} }
    fcSyncForm();
  }

  /* ---------- 익명 · 닉네임 한 줄 (v3.33.0) ---------- */
  function fcRenderNick() {
    var line = $('#fcNickLine');
    var wrap = $('#fcNickWrap');
    var tx = $('#fcNickLineTx');
    var go = $('#fcNickLineGo');
    /* v3.63 — 🏅 칭호 도감 프로필의 닉네임을 응원 기본 닉네임으로 한 번만 채웁니다 */
    if (!FC.nickPrefilled) {
      FC.nickPrefilled = true;
      try {
        var me = window.DKT ? DKT.me() : null;
        if (!FC.draft.nick && me && me.nick) FC.draft.nick = String(me.nick).slice(0, FC_NICK_MAX);
      } catch (e) {}
    }
    var nick = String(FC.draft.nick || '').trim();
    var open = FC.nickOpen || !!nick;
    if (tx) tx.textContent = nick ? nick : T('fc.nickAnon');
    if (go) go.textContent = nick ? T('fc.nickEdit') : T('fc.nickAdd');
    if (line) line.setAttribute('aria-expanded', String(!!open));
    if (wrap) wrap.hidden = !open;
    var input = $('#fcNick');
    if (input && input !== document.activeElement) input.value = FC.draft.nick || '';
  }

  /* ---------- 서포트 팝업에서 들어왔을 때 안내 바 ---------- */
  function fcRenderNotice() {
    var el = $('#fcNotice');
    if (!el) return;
    var n = FC.notice;
    if (!n) { el.hidden = true; el.innerHTML = ''; return; }
    var s = supportSrc(n.id);
    el.hidden = false;
    /* 서포트 이름(name)에는 '서포트'가 들어 있어 짧은 이름(short)으로 문장을 만듭니다. */
    var supName = s ? (s.short ? L(s.short) : L(s.name)) : fcPlayerName(FC.player);
    el.innerHTML = '<span class="fn-ic" aria-hidden="true">💌</span>' +
      '<span class="fn-tx">' + esc(T('fc.noticeSup', {
        name: supName,
        dday: n.dday == null ? '' : ddayText(n.dday)
      })).replace(/D-(\d)/g, 'D&#8209;$1') + '</span>' +
      '<button class="fn-x" type="button" id="fcNoticeX" aria-label="' + esc(T('fc.noticeClose')) + '">✕</button>';
  }

  /* 기념일 태그(🎂·🏆) 열림 여부 — v3.35.0 부속 정보(옛 화면 호환용 · 지금은 유형 토글이 없어 쓰지 않음) */
  function fcBookOpen(type) {
    if (type === 'general') return true;
    var a = FC.counts && FC.counts.anniv ? FC.counts.anniv[FC.player] : null;
    if (!a || !a[type]) return true;   /* 상태를 아직 못 받았으면 숨기지 않습니다(서버가 한 번 더 막음) */
    return !!a[type].open;
  }


  function fcSyncForm() {
    var p = FC.player;
    var av = $('#fcCmpAv');
    if (av) av.textContent = fcPlayerAv(p);
    var tx = $('#fcCmpTx');
    if (tx) fcSetToLabel(tx, FC.kind === 'song', '<b>' + esc(fcPlayerName(p)) + '</b>');
    var text = $('#fcText');
    var nick = $('#fcNick');
    if (nick && nick !== document.activeElement) nick.value = FC.draft.nick;
    /* v3.51.1 — 노래 모드는 3칸(가수·곡명·추천 이유), 응원 모드는 한 칸 */
    var sf = $('#fcSongForm');
    if (sf) sf.hidden = FC.kind !== 'song';
    var cf = document.querySelector('#fcFree .cheer-form');
    if (cf) cf.hidden = FC.kind === 'song';
    var max = fcMax();
    if (text) {
      if (text !== document.activeElement) text.value = FC.draft.text;
      /* 모드를 바꿔도 쓰던 글은 자르지 않고, 상한만 바꿉니다(넘치면 붉게 안내 + 전송 잠금) */
      text.setAttribute('maxlength', String(max));
      text.setAttribute('placeholder', T(FC.kind === 'song' ? 'fc.songPh' : (FC.chip === 4 ? 'fc.qEtcPh' : 'fc.freePh')));
      text.setAttribute('aria-label', T(FC.kind === 'song' ? 'fc.songAria' : 'fc.textAria'));
      fcCount();
      fcAutoGrow(text);
    }
    /* v3.41.0 모드 칩 — 노래 모드에서는 ⚡ 1초 응원 · 💬 오늘의 질문 블록을 숨깁니다 */
    $$('#fcMode [data-fc-kind]').forEach(function (b) {
      var on = b.getAttribute('data-fc-kind') === FC.kind;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', String(on));
    });
    var hint = $('#fcModeHint');
    if (hint) {
      hint.hidden = FC.kind !== 'song';
      /* v3.51.1 — 3칸(가수·곡명·추천 이유) 안내로 바꿈(플레이리스트와 같은 문구) */
      hint.textContent = FC.kind === 'song' ? T('pl.writeSub') : '';
    }
    var modeNote = $('#fcModeNote');
    if (modeNote) modeNote.hidden = FC.kind !== 'song';
    var rxBox = $('#fcRx');
    if (rxBox) rxBox.hidden = FC.kind === 'song';
    var qBox = $('#fcQ');
    if (qBox) qBox.hidden = FC.kind === 'song';
    /* v3.44.0 A안 — 질문이 없는 노래 모드에서는 구분선도 숨기고, 자유 응원 카드 머리를 노래 질문으로 바꿉니다 */
    var sepBox = $('#fcQSep');
    if (sepBox) sepBox.hidden = FC.kind === 'song';
    var freeBox = $('#fcFree');
    if (freeBox) {
      freeBox.classList.toggle('is-free', FC.kind !== 'song');
      freeBox.classList.toggle('is-song', FC.kind === 'song');
    }
    var send = $('#fcSend');
    if (send) {
      send.disabled = FC.sending || fcOver() || !fcHasText();
      send.setAttribute('aria-label', T(FC.kind === 'song' ? 'fc.songSend' : 'fc.send'));
    }
    var msg = $('#fcMsg');
    if (msg) {
      /* 원탭 참여 안내는 칩 아래 전용 줄(#fcQVoted)이 보여 주므로 여기서는 숨깁니다 */
      var show = !!FC.err || (!!FC.msg && FC.msg !== 'fc.qVoted');
      msg.hidden = !show;
      msg.textContent = show ? (FC.msg && FC.msg !== 'fc.qVoted' ? T(FC.msg) : (FC.err ? T(FC.err) : '')) : '';
      msg.classList.toggle('is-err', !FC.msg && !!FC.err);
      msg.classList.toggle('is-hint', FC.msg === 'fc.qChanged');
    }
    if (FC.voteBusy) { if (msg) { msg.hidden = false; msg.textContent = T('fc.qVoted'); } }
    var sortBtns = $$('.sortset button');
    sortBtns.forEach(function (b) {
      var on = b.getAttribute('data-fc-sort') === FC.sort;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', String(on));
    });
    /* v3.33.0 — ⚡ 1초 응원 · 💬 오늘의 질문 · 익명/닉네임 한 줄 · 안내 바 · 메시지북 */
    fcRenderReact();
    fcRenderQuestion();
    fcRenderNick();
    fcRenderNotice();
  }

  function fcRenderAll() {
    fcRenderPicks();
    fcRenderMeta();
    fcRenderList();
    fcSyncForm();
    /* v3.61.0 — 메시지북 참여 배너·이번 주 앙케이트 카드 */
    bkLoadPoll(false);
  }

  /* 선수 칩을 바꾸면 ⚡ 1초 응원 수·안내 바를 초기화합니다(메시지북은 안내+사후 철회로 바뀌어 동의 상태가 없음). */
  function fcResetForPlayer() {
    FC.react = { today: 0, byKind: {}, mine: {} };
    FC.rx = '';
    FC.notice = null;
    FC.nickOpen = false;
    FC.draft.nick = '';
    FC.msg = '';
    FC.err = '';
    FC.hint = '';
    FC.chip = 0;
    FC.q.counts = [0, 0, 0, 0];
    FC.q.mine = [];
    var nk = $('#fcNick');
    if (nk) nk.value = '';
    var t = $('#fcText');
    if (t) { FC.draft.text = ''; t.value = ''; fcCount(); fcAutoGrow(t); }
  }

  function fcRenderFanCheer() {
    if (!$('#recCheer')) return;
    /* v3.46.0 — 다른 칸(플레이리스트·메시지북)에서는 응원 목록을 다시 그리지 않습니다. */
    if (state.tab !== 'cheer') { fcRenderTabCounts(); return; }
    fcSyncForm();
    /* v3.67.1 — 표지 배너는 📖 메시지북 칸 안에만 있지만, 언어를 바꾸면(다른 칸에 있어도)
     *  배너 문구와 세 칸의 선수 선택 줄을 그 언어로 다시 그립니다. */
    bkRenderCover();
    if (FC.view !== 'cheer') {
      if (FC.view === 'book') bkRenderCorners();
      /* v3.67.0 — 자유게시판도 언어를 바꾸면 제목·칩·번역 줄을 그 언어로 다시 그립니다 */
      if (FC.view === 'board') { BD.tr = {}; BD.ctr = {}; bdRender(); }
      fcRenderTabCounts(); return;
    }
    fcRenderPicks();
    fcRenderMeta();
    fcRenderList();
    /* v3.61.0 — 응원·질문 화면을 열 때마다 배너·앙케이트 카드를 지금 값으로(이미 받았으면 다시 안 부름) */
    bkLoadPoll(false);
  }

  /* v3.51.1 — 응원·질문 탭의 🎵 노래 추천도 플레이리스트와 같은 3칸(가수 · 곡명 · 추천 이유)으로 씁니다. */
  function fcSongFields() {
    var a = $('#fcSongArtist'), t = $('#fcSongTitle'), r = $('#fcSongReason');
    var n = function (v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); };
    return { artist: a ? n(a.value) : '', title: t ? n(t.value) : '', reason: r ? n(r.value) : '' };
  }
  function fcSongJoined() {
    var f = fcSongFields();
    var head = f.artist && f.title ? f.artist + ' - ' + f.title : (f.title || f.artist);
    return [head, f.reason].filter(Boolean).join(' · ');
  }
  function fcSongReady() {
    var f = fcSongFields();
    return !!(f.artist && f.title) && fcLen(f.reason) <= FC_SONG_REASON_MAX;
  }
  function fcSongClear() {
    ['#fcSongArtist', '#fcSongTitle', '#fcSongReason'].forEach(function (sel) {
      var el = $(sel);
      if (el) el.value = '';
    });
    fcCount();
  }

  function fcCount() {
    var text = $('#fcText');
    /* 노래 모드 — 3칸: 추천 이유 글자 수 · 가수·곡명이 차야 전송 */
    if (FC.kind === 'song') {
      var el0 = $('#fcCount');
      var f0 = fcSongFields();
      var n0 = fcLen(f0.reason);
      if (el0) {
        el0.textContent = n0 + ' / ' + FC_SONG_REASON_MAX;
        el0.classList.remove('is-max');
        el0.classList.toggle('is-hot', n0 >= Math.ceil(FC_SONG_REASON_MAX * 0.9) && n0 <= FC_SONG_REASON_MAX);
        el0.classList.toggle('is-over', n0 > FC_SONG_REASON_MAX);
      }
      var ovr0 = $('#fcOvr');
      if (ovr0) ovr0.hidden = true;
      var sb = $('#fcSongSend');
      if (sb) sb.disabled = FC.sending || !fcSongReady();
      var tb = $('#fcSend');
      if (tb) tb.disabled = true;
      return;
    }
    var el = $('#fcCount');
    if (!text || !el) return;
    var max = fcMax();
    var n = fcLen(text.value || '');
    el.textContent = n + ' / ' + max;
    /* 한도에 딱 닿으면 응원 모드는 기존처럼 is-max, 노래는 앰버(is-hot)로 — 60/60 도아직 전송 가능 */
    el.classList.toggle('is-max', n >= max && FC.kind !== 'song');
    el.classList.toggle('is-hot', n >= Math.ceil(max * 0.9) && n <= max);
    el.classList.toggle('is-over', n > max);
    var over = n > max;
    var ovr = $('#fcOvr');
    if (ovr) ovr.hidden = !over;
    var tx = $('#fcOvrTx');
    if (tx && over) tx.innerHTML = T('fc.over', { n: '<b>' + (n - max) + '</b>' });
    var send = $('#fcSend');
    if (send) send.disabled = FC.sending || over || !fcHasText();
  }
  /* v3.44.0 A안 — 자유 응원 입력이 비어 있으면 보내기 버튼은 회색 테두리만(글을 쓰기 시작하면 민트) */
  function fcHasText() {
    if (FC.kind === 'song') return fcSongReady();
    var t = $('#fcText');
    return !!String(t ? t.value : FC.draft.text || '').trim();
  }
  function fcOver() {
    return FC.kind === 'song' && fcLen(fcSongFields().reason) > FC_SONG_REASON_MAX;
  }
  function fcAutoGrow(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(132, Math.max(38, el.scrollHeight)) + 'px';
  }

  /* ---------- 글쓰기 · 공감 ---------- */
  /* 내 글 editToken 보관 — 서버에는 해시만 있고, 이 기기에만 토큰이 남습니다. */
  function fcRememberMine(id, token) {
    if (!id || !token) return;
    FC.mine[id] = token;
    var m = fcMap(FC_MINE_KEY);
    m[id] = token;
    store.set(FC_MINE_KEY, JSON.stringify(m));
  }
  function fcMyToken(id) {
    if (FC.mine[id]) return FC.mine[id];
    var m = fcMap(FC_MINE_KEY);
    if (m[id]) { FC.mine[id] = m[id]; return m[id]; }
    return '';
  }
  function fcForgetMine(id) {
    delete FC.mine[id];
    var m = fcMap(FC_MINE_KEY);
    delete m[id];
    store.set(FC_MINE_KEY, JSON.stringify(m));
  }

  function fcSend() {
    if (FC.sending) return;
    var textEl = $('#fcText');
    var nickEl = $('#fcNick');
    var nick = (nickEl ? nickEl.value : '').trim();
    var text = '';
    var songIn = null;
    FC.msg = ''; FC.err = '';
    if (FC.kind === 'song') {
      /* v3.51.1 — 가수 · 곡명은 꼭, 추천 이유는 하고 싶을 때(플레이리스트와 같은 규칙) */
      var f = fcSongFields();
      if (!f.artist || !f.title) {
        FC.err = 'pl.needSong';
        fcSyncForm();
        var miss = $(!f.artist ? '#fcSongArtist' : '#fcSongTitle');
        if (miss) miss.focus();
        return;
      }
      if (fcLen(f.reason) > FC_SONG_REASON_MAX) { FC.err = 'fc.errSongLength'; fcSyncForm(); return; }
      text = fcSongJoined();
      songIn = { artist: f.artist, title: f.title, reason: f.reason };
    } else {
      text = (textEl ? textEl.value : '').trim();
      if (!text) { FC.err = 'fc.errEmpty'; fcSyncForm(); if (textEl) textEl.focus(); return; }
      if (fcLen(text) > fcMax()) { FC.err = 'fc.errLength'; fcSyncForm(); return; }
    }
    if (Array.from(nick).length > FC_NICK_MAX) { FC.err = 'fc.errNickLength'; fcSyncForm(); return; }

    FC.sending = true;
    FC.idem = 'p|' + fcDevice() + '|' + Date.now().toString(36) + '|' + Math.random().toString(36).slice(2, 8);
    fcSyncForm();
    var usedChip = FC.chip === 4 ? 4 : 0;
    /* v3.44.0 A안 — 자유 응원 칸에 쓴 글은 질문 배지를 달지 않습니다.
     *  1~3 칩은 '투표'만 하고(글 없이 끝), 질문에 직접 쓴 ✏️ 기타(4)만 질문 글로 남깁니다. */
    var payload = {
      action: 'post',
      player: FC.player,
      nick: nick,
      text: text,
      kind: FC.kind,
      lang: lang(),
      chip: usedChip,
      qNo: fcQNo(),
      idem: FC.idem,
      /* v3.57.0 🚗 딮붕이1 — 7종 완주 + 칭호 켜짐이면 닉네임 옆 배지도 함께 보냅니다 */
      badge: dkfTitleOn() ? DKF_TITLE_BADGE : '',
      /* v3.63 🏅 칭호 도감 프로필 — #태그·장착 칭호 이름도 함께
       *  v3.64.2 — 칭호는 ID 도 함께 저장합니다(보는 사람 언어로 다시 그리기 위해).
       *    배지 문구는 titleBadge 칸으로 — 노래 추천의 title(곡명)과 섮이지 않게. */
      tag: (function () { try { return window.DKT ? String(DKT.me().tag || '') : ''; } catch (e) { return ''; } })(),
      titleBadge: (function () { try { var b = window.DKT ? DKT.badge() : null; return b && b.text ? String(b.text) : ''; } catch (e) { return ''; } })(),
      titleId: (function () { try { var b = window.DKT ? DKT.badge() : null; return b && b.id ? String(b.id) : ''; } catch (e) { return ''; } })()
    };
    /* 3칸 값을 그대로 보냅니다 — 서버가 이 값으로 저장하고 text 는 같은 한 줄로 맞춥니다. */
    if (songIn) { payload.artist = songIn.artist; payload.title = songIn.title; payload.reason = songIn.reason; }
    fcPost(payload).then(function (d) {
      FC.sending = false;
      if (d && d.error === 'question_changed') {
        /* 작성한 글은 그대로 두고 새 질문만 반영합니다 */
        fcTakeQuestion(d.question);
        FC.chip = 0;
        FC.msg = 'fc.qChanged';
        FC.err = '';
        fcSyncForm();
        return;
      }
      if (!d || !d.ok) {
        FC.msg = '';
        fcSyncForm();
        /* 서버가 준 사유(쿨다운·링크·금칙어·닉네임·길이·중복)를 그대로 안내합니다. */
        var m = $('#fcMsg');
        if (m) {
          m.hidden = false;
          m.textContent = d && d.error ? fcErrText(d.error) : T('fc.errSend');
          m.classList.add('is-err');
        }
        return;
      }
      if (d.editToken) fcRememberMine(d.item.id, d.editToken);
      /* v3.62.0 — 칭호 카운터 (응원·노래 추천·5인 올응원) */
      try {
        if (window.DKT) {
          DKT.track('cheer.posts', 1);
          if (FC.kind === 'song') DKT.track('song.posts', 1);
          DKT.track('cheer.p.' + FC.player, 1);
          var every5 = ['doran', 'kanavi', 'showmaker', 'smash', 'delight'].every(function (k) { return Number(DKT.counters()['cheer.p.' + k] || 0) > 0; });
          if (every5) DKT.setOnce('cheer.all5');
          if (FC.chip === 4) DKT.track('survey.done', 1);
        }
      } catch (e) {}
      fcWroteSet((d.question && d.question.date) || FC.q.date, FC.player);
      FC.draft.text = '';
      FC.hint = '';
      FC.chip = 0;
      FC.idem = '';
      if (d.question) fcTakeQuestion(d.question);
      else if (d.qchips && d.qchips.length === 4) FC.q.counts = d.qchips.map(function (n) { return Number(n) || 0; });
      if (songIn) fcSongClear();
      else if (textEl) textEl.value = '';
      fcRenderQuestion();
      fcCount();
      fcAutoGrow(textEl);
      FC.msg = d.bookAdjusted ? 'fc.bookClosed' : 'fc.sent';
      FC.err = '';
      /* 지금 보이는 필터와 다른 종류를 쓰면 항목은 서버에서 다시 받습니다 */
      var showIt = fcMatchFilter(d.item);
      if (showIt) FC.items.unshift(d.item);
      FC.counts = d.counts || FC.counts;
      FC.total = fcFilterTotal();
      FC.today = Number(d.counts && d.counts.today) || FC.today;
      /* 홈 배너의 '오늘 N개'·미리보기도 새 글에 맞춰 다음에 그릴 때 다시 받습니다 */
      chbClear();
      fcRenderAll();
      if (!showIt) { FC.loaded = false; fcLoad(true); }
      setTimeout(function () { if (FC.msg === 'fc.sent' || FC.msg === 'fc.bookClosed') { FC.msg = ''; fcSyncForm(); } }, 5000);
    }).catch(function () {
      FC.sending = false;
      FC.idem = '';
      FC.err = 'fc.errSend';
      fcSyncForm();
    });
  }

  /* v3.35.0 — 내 글 사후 철회: 메시지북 제외/다시 포함(PATCH) · 삭제(DELETE)
   * 토큰은 이 기기에만 있고, 서버는 해시로 대조합니다. */
  function fcMineExclude(it, btn) {
    var token = fcMyToken(it.id);
    if (!token) { FC.err = 'fc.mineFail'; fcSyncForm(); return; }
    var next = !it.bookExclude;
    if (btn) btn.disabled = true;
    fcSend2('PATCH', { action: 'exclude', player: FC.player, id: it.id, token: token, exclude: next }).then(function (d) {
      if (btn) btn.disabled = false;
      if (!d || !d.ok) { FC.err = 'fc.mineFail'; fcSyncForm(); return; }
      it.bookExclude = d.bookExclude === true;
      FC.msg = it.bookExclude ? 'fc.mineBookDone' : 'fc.mineBackDone';
      FC.err = '';
      fcRenderList();
      fcSyncForm();
      setTimeout(function () { if (FC.msg === 'fc.mineBookDone' || FC.msg === 'fc.mineBackDone') { FC.msg = ''; fcSyncForm(); } }, 3600);
    }).catch(function () { if (btn) btn.disabled = false; FC.err = 'fc.mineFail'; fcSyncForm(); });
  }

  function fcMineDelete(it) {
    var token = fcMyToken(it.id);
    if (!token) { FC.err = 'fc.mineFail'; fcSyncForm(); return; }
    FC.delAsk = '';
    fcSend2('DELETE', { action: 'author-delete', player: FC.player, id: it.id, token: token }).then(function (d) {
      if (!d || !d.ok) { FC.err = 'fc.mineFail'; fcRenderList(); fcSyncForm(); return; }
      FC.items = FC.items.filter(function (x) { return x.id !== it.id; });
      FC.total = Math.max(0, FC.total - 1);
      FC.today = Math.max(0, FC.today - 1);
      if (FC.counts && FC.counts.players) FC.counts.players[FC.player] = Math.max(0, (Number(FC.counts.players[FC.player]) || 0) - 1);
      fcForgetMine(it.id);
      FC.msg = 'fc.mineDone';
      FC.err = '';
      chbClear();
      fcRenderAll();
      setTimeout(function () { if (FC.msg === 'fc.mineDone') { FC.msg = ''; fcSyncForm(); } }, 3600);
    }).catch(function () { FC.err = 'fc.mineFail'; FC.renderList; fcRenderList(); fcSyncForm(); });
  }

  function fcHeart(id, btn) {
    var it = FC.items.filter(function (x) { return x.id === id; })[0];
    if (!it || !btn) return;
    btn.disabled = true;
    fcPost({ action: 'heart', player: FC.player, id: id }).then(function (d) {
      btn.disabled = false;
      if (!d || !d.ok) return;
      it.hearts = d.hearts;
      if (d.on) fcMark(FC_HEART_KEY, id);
      else {
        var m = fcMap(FC_HEART_KEY);
        delete m[id];
        store.set(FC_HEART_KEY, JSON.stringify(m));
      }
      btn.innerHTML = FC_HEART + it.hearts;
      btn.classList.toggle('is-off', !d.on);
      btn.setAttribute('aria-pressed', String(!!d.on));
    }).catch(function () { btn.disabled = false; });
  }

  /* ---------- 번역 (원문은 항상 함께 · 가수·곡명은 원문 보존) ---------- */
  function fcTranslate(id) {
    var it = FC.items.filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    var cur = FC.tr[id];
    if (!cur || cur.state === 'fail') { fcFetchTr(it); return; }
    if (cur.state === 'loading') return;
    /* 열려 있었으면 접기, 접혀 있었으면 펼치기(이미 받은 번역은 다시 받지 않습니다) */
    cur.open = cur.open === false;
    fcRenderList();
  }

  /* ---------- 신고 팝업 ---------- */
  function fcOpenReport(id) {
    var it = FC.items.filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    FC.report = { id: id, player: FC.player, nick: it.nick || '', text: it.text, reason: '', detail: '' };
    var host = $('#fcReport');
    var target = $('#fcReportTarget');
    if (target) {
      target.innerHTML = '<b>' + esc(fcPlayerName(FC.player)) + '</b>' +
        '<span class="qt">' + esc((it.nick ? it.nick + ' · ' : T('fc.anon') + ' · ') + it.text.replace(/\s+/g, ' ').slice(0, 46)) + '</span>';
    }
    var etc = $('#fcEtc');
    var etcText = $('#fcEtcText');
    if (etc) etc.hidden = true;
    if (etcText) etcText.value = '';
    var cnt = $('#fcEtcCount');
    if (cnt) cnt.textContent = '0 / 100';
    var msg = $('#fcReportMsg');
    if (msg) { msg.hidden = true; msg.textContent = ''; }
    $$('#fcReasons .reason').forEach(function (r) {
      r.classList.remove('on');
      r.setAttribute('aria-checked', 'false');
    });
    fcReportBtn();
    if (host) { host.classList.add('is-open'); host.setAttribute('aria-hidden', 'false'); }
    document.body.classList.add('fc-report-open');
  }
  function fcCloseReport() {
    var host = $('#fcReport');
    if (host) { host.classList.remove('is-open'); host.setAttribute('aria-hidden', 'true'); }
    document.body.classList.remove('fc-report-open');
  }
  function fcReportBtn() {
    var btn = $('#fcReportSend');
    if (!btn) return;
    var ok = !!FC.report.reason && (FC.report.reason !== 'other' || !!FC.report.detail.trim());
    btn.disabled = !ok;
  }
  function fcSendReport() {
    var btn = $('#fcReportSend');
    if (!btn || btn.disabled) return;
    var rep = FC.report;
    btn.disabled = true;
    /* v3.67.0 — 📋 자유게시판 글 신고는 board 저장소(action:'boardReport')로 보냅니다. */
    var isBoard = rep.section === 'board';
    var sending = isBoard
      ? fcPost({ action: 'boardReport', id: rep.id, reason: rep.reason, detail: rep.detail })
      : fcPost({ action: 'report', player: rep.player, id: rep.id, reason: rep.reason, detail: rep.detail });
    sending
      .then(function (d) {
        var msg = $('#fcReportMsg');
        if (d && d.ok) {
          if (!d.duplicate) fcMark(FC_REPORT_KEY, rep.id);
          fcCloseReport();
          /* v3.67.0 — 자유게시판 글 신고 결과는 게시판 위 상태줄로 */
          if (isBoard) {
            if (!d.duplicate) bdMark(BD_REPORT_KEY, rep.id, true);
            BD.msg = d.duplicate ? 'fc.reportDup' : 'bd.reported';
            BD.err = '';
            bdRender();
            setTimeout(function () { if (BD.msg === 'bd.reported' || BD.msg === 'fc.reportDup') { BD.msg = ''; bdRender(); } }, 4000);
            return;
          }
          /* v3.51.3 — 03 첫인상 카드에서 신고했으면 그 카드에 바로 반영(일반 응원 폼 문구는 건드리지 않음) */
          if (rep.section === 'firstimp') {
            bkFiNote(T(d.duplicate ? 'fc.reportDup' : 'fc.reportDone'));
            bkRenderFirstImp();
            setTimeout(function () { bkFiNote(''); }, 5000);
            return;
          }
          /* v3.52.0 — 04 맛집 카드 신고도 그 카드에 바로 반영 */
          if (rep.section === 'map') {
            mpMsg(T(d.duplicate ? 'fc.reportDup' : 'fc.reportDone'));
            mpRenderList();
            setTimeout(function () { if (MP.msg) mpMsg(''); }, 5000);
            return;
          }
          FC.msg = d.duplicate ? 'fc.reportDup' : 'fc.reportDone';
          FC.err = '';
          fcSyncForm();
          setTimeout(function () { if (FC.msg) { FC.msg = ''; fcSyncForm(); } }, 4000);
          return;
        }
        btn.disabled = false;
        fcReportBtn();
        if (msg) {
          msg.hidden = false;
          msg.textContent = T(d && d.duplicate ? 'fc.reportDup' : 'fc.reportFail');
        }
      })
      .catch(function () {
        btn.disabled = false;
        fcReportBtn();
        var msg = $('#fcReportMsg');
        if (msg) { msg.hidden = false; msg.textContent = T('fc.reportFail'); }
      });
  }

  /* =====================================================================
   * v3.67.0 📋 팬 자유게시판 — 팬 응원 안 네 번째 칸
   *
   *  확정 시안 1번(가벼운 텍스트·댓글형) + 2번 시안의 🏆 내 게임 기록 첨부만 가져왔습니다.
   *  · 서버: /api/cheer?board=1 (목록·펼치기) · action:'boardPost'|'boardComment'|'boardLike'|'boardReport'|'boardDelete'
   *  · 선수와 상관없는 공용 게시판이라 5인 테마 배너(#bkCover)는 이 칸에서 숨깁니다.
   *  · 글·댓글 모두 10개국어 자동 번역(기존 🌐 자동 번역 설정을 그대로 따름).
   *  · 🏆 기록 첨부: 이 기기에 저장된 티켓팅(tk_best)·굿즈 오픈런(dk-goods-best-v2) 최고 기록에서
   *    하나를 골라 { game, mode, sec, rank? } 만 서버에 보냅니다(사진·용량 없음).
   *  · 대역폭: 목록은 최근 글만, 댓글은 글을 펼칠 때 한 번만 받습니다.
   * ===================================================================== */
  var BD = {
    loaded: false,
    loading: false,
    items: [],
    total: 0,
    today: 0,
    fans: 0,
    counts: { all: 0, game: 0, solo: 0, guide: 0, talk: 0 },
    cat: 'all',
    open: '',                 /* 펼친 글 id */
    err: '',
    msg: '',
    tr: {},                   /* 글 id → { state:'loading'|'ok'|'fail', text, open } */
    ctr: {},                  /* 댓글 id → { state, text, open } */
    cm: {},                   /* 글 id → { state:'loading'|'ok'|'fail', items:[], cc } */
    draft: { cat: 'talk', title: '', text: '', nick: '', rec: null },
    nickOpen: false,
    sheet: false,
    recBox: false,
    sending: false,
    cmtSending: false,
    ctext: {},                /* 글 id → 댓글 입력 중인 글자 */
    delAsk: '',
    cmDelAsk: ''
  };
  var BD_MINE_KEY = 'dk.signal.board.mine';
  var BD_HEART_KEY = 'dk.signal.board.heart';
  var BD_REPORT_KEY = 'dk.signal.board.report';
  var BD_DRAFT_KEY = 'dk.signal.board.draft';
  var BD_PAGE = 10;
  var BD_TITLE_MAX = 60;
  var BD_TEXT_MAX = 600;
  var BD_CMT_MAX = 200;
  var BD_CATS = ['game', 'solo', 'guide', 'talk'];
  var BD_AV = ['d1', 'd2', 'd3', 'd4', 'd5'];   /* 5인 고유 컬러를 면으로만 */

  function bdMap(key) {
    try { return JSON.parse(store.get(key, '{}')) || {}; } catch (e) { return {}; }
  }
  function bdMark(key, id, on) {
    var m = bdMap(key);
    if (on === false) delete m[id]; else m[id] = 1;
    store.set(key, JSON.stringify(m));
  }
  function bdHearted(id) { return !!bdMap(BD_HEART_KEY)[id]; }
  function bdReported(id) { return !!bdMap(BD_REPORT_KEY)[id]; }
  function bdMyToken(id) { return bdMap(BD_MINE_KEY)[id] || ''; }
  function bdRememberMine(id, token) {
    if (!id || !token) return;
    var m = bdMap(BD_MINE_KEY);
    m[id] = token;
    store.set(BD_MINE_KEY, JSON.stringify(m));
  }
  function bdForgetMine(id) {
    var m = bdMap(BD_MINE_KEY);
    delete m[id];
    store.set(BD_MINE_KEY, JSON.stringify(m));
  }
  function bdCatLabel(cat) { return T('bd.cat.' + (BD_CATS.indexOf(cat) > -1 ? cat : 'talk')); }
  function bdCatOf(it) { return BD_CATS.indexOf(it && it.cat) > -1 ? it.cat : 'talk'; }
  function bdModeLabel(rec) {
    if (!rec) return '';
    var m = String(rec.mode || '');
    return m ? T('bd.mode.' + m) : '';
  }
  function bdLen(s) { return Array.from(String(s || '')).length; }
  function bdAvClass(seed) {
    var s = String(seed || '');
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 997;
    return BD_AV[h % BD_AV.length];
  }
  function bdAvatar(it) {
    var nick = it && it.nick ? String(it.nick) : '';
    var cls = 'bd-av ' + (nick ? bdAvClass(nick) : 'anon');
    var ch = nick ? esc(Array.from(nick)[0] || '?') : '👤';
    return '<span class="' + cls + '" aria-hidden="true">' + ch + '</span>';
  }
  function bdBadge(it) {
    if (!it) return '';
    var text = '';
    try { if (window.DKT && DKT.titleBadge) text = String(DKT.titleBadge({ title: it.badgeText || '', titleId: it.titleId || '' }) || ''); } catch (e) {}
    if (!text) text = String(it.badgeText || '');
    return text;
  }
  function bdNickHTML(it, cls) {
    var nick = it && it.nick ? String(it.nick) : '';
    var badge = bdBadge(it);
    var out = nick
      ? '<b class="bd-nick">' + esc(nick) + '</b>' + (it.tag ? '<em class="bd-hash">#' + esc(it.tag) + '</em>' : '')
      : '<b class="bd-nick anon-nm">' + esc(T('fc.anon')) + '</b>';
    if (badge) out += '<span class="bd-ann">' + esc(badge) + '</span>';
    return '<span class="bd-who' + (cls ? ' ' + cls : '') + '">' + out + '</span>';
  }
  function bdLangChip(it) {
    if (!it || !it.lang || it.lang === lang()) return '';
    return '<span class="bd-lng" aria-hidden="true">' + esc(fcLangLabel(it.lang)) + '</span>';
  }

  /* ---------- 🏆 이 기기에 저장된 내 게임 기록 ---------- */
  function bdMyRecords() {
    var out = [];
    try {
      var t = JSON.parse(store.get('tk_best', 'null'));
      if (t && Number(t.total) > 0) {
        out.push({
          game: 'ticketing',
          mode: String(t.diff || t.mode || ''),
          sec: Math.round(Number(t.total) * 10) / 10,
          raw: t
        });
      }
    } catch (e) {}
    try {
      var g = JSON.parse(store.get('dk-goods-best-v2', '{}')) || {};
      ['practice', 'real', 'hell'].forEach(function (m) {
        var r = g[m] && g[m].best;
        if (r && Number(r.ms) > 0) {
          out.push({
            game: 'goods',
            mode: m,
            sec: Math.round(Number(r.ms) / 100) / 10,
            rank: Number(r.rank) || 0,
            raw: r
          });
        }
      });
    } catch (e) {}
    return out;
  }
  function bdRecKey(r) { return r ? (r.game + '|' + r.mode + '|' + r.sec) : ''; }
  function bdSecText(sec) {
    var v = Number(sec) || 0;
    return (Math.round(v * 10) / 10).toFixed(1);
  }

  function bdRecordHTML(rec) {
    if (!rec) return '';
    var game = String(rec.game || '') === 'goods' ? T('bd.recGoods') : T('bd.recTicketing');
    var em = String(rec.game || '') === 'goods' ? '🛍️' : '🎟️';
    var mode = bdModeLabel(rec);
    var rank = Number(rec.rank) > 0
      ? '<span class="bd-rec-rk">' + esc(T('bd.rankPill', { n: fcNum(rec.rank) })) + '</span>' : '';
    return '<div class="bd-rec">' +
      '<div class="bd-rec-top"><span class="bd-rec-k"><i aria-hidden="true">' + em + '</i>' + esc(game) + '</span>' +
        (mode ? '<span class="bd-rec-d">' + esc(mode) + '</span>' : '') +
      '</div>' +
      '<div class="bd-rec-main"><b>' + esc(bdSecText(rec.sec)) + '</b><span class="bd-rec-u">' + esc(T('bd.secUnit')) + '</span>' + rank + '</div>' +
      '<div class="bd-rec-foot"><span>' + esc(T('bd.recMine')) + '</span><span class="bd-rec-sp"></span><span class="bd-rec-bm">DK SIGNAL</span></div>' +
    '</div>';
  }

  /* ---------- 번역 (기존 🌐 자동 번역 설정을 그대로 따름) ---------- */
  function bdTrNeeded(it) {
    if (!it) return false;
    var src = bdTrSource(it);
    if (!src) return false;
    var actual = fcLangGuess(src) || it.lang || '';
    if (!actual) return false;
    return actual !== lang();
  }
  function bdTrSource(it) {
    var t = String(it && it.title ? it.title : '').trim();
    var b = String(it && it.text ? it.text : '').trim();
    return t ? (t + '\n' + b) : b;
  }
  function bdCmtTrNeeded(c) {
    if (!c) return false;
    var actual = fcLangGuess(c.text) || c.lang || '';
    return !!actual && actual !== lang();
  }
  function bdFetchTr(it) {
    if (!bdTrNeeded(it)) return Promise.resolve();
    var id = it.id;
    var to = lang();
    var src = bdTrSource(it).slice(0, 480);
    /* v3.67.30 — 기기 번역 캐시(24시간)에 있으면 서버를 부르지 않습니다 */
    var hitC = trcGet(src, to);
    if (hitC) {
      BD.tr[id] = { state: 'ok', text: hitC, open: true, to: to, cached: true };
      bdRender();
      return Promise.resolve();
    }
    BD.tr[id] = { state: 'loading', text: '', open: true, to: to };
    bdRender();
    return fcFetch(trApiUrl(src, to, fcLangGuess(src) || it.lang || ''))
      .then(function (d) {
        if (lang() !== to) return;
        if (d && d.ok && d.text) trcPut(src, to, d.text);
        BD.tr[id] = { state: d && d.ok ? 'ok' : 'fail', text: d && d.ok ? d.text : '', open: true, to: to };
        bdRender();
      })
      .catch(function () {
        BD.tr[id] = { state: 'fail', text: '', open: true, to: to };
        bdRender();
      });
  }
  function bdFetchCmtTr(c) {
    if (!bdCmtTrNeeded(c)) return Promise.resolve();
    var id = c.id;
    var to = lang();
    var src = String(c.text || '');
    var hitC = trcGet(src, to);
    if (hitC) {
      BD.ctr[id] = { state: 'ok', text: hitC, cached: true };
      bdRender();
      return Promise.resolve();
    }
    BD.ctr[id] = { state: 'loading', text: '' };
    bdRender();
    return fcFetch(trApiUrl(src, to, fcLangGuess(src) || c.lang || ''))
      .then(function (d) {
        if (lang() !== to) return;
        if (d && d.ok && d.text) trcPut(src, to, d.text);
        BD.ctr[id] = { state: d && d.ok ? 'ok' : 'fail', text: d && d.ok ? d.text : '' };
        bdRender();
      })
      .catch(function () { BD.ctr[id] = { state: 'fail', text: '' }; bdRender(); });
  }
  /* v3.67.30 — 기기 번역 캐시에서 BD.tr/BD.ctr 를 그리기 전에 미리 채웁니다(요청 0 · 자동 번역 켤 때만) */
  function bdTrFill(it) {
    if (!it || BD.tr[it.id] || !TR.on || !bdTrNeeded(it) || BD.catSkip(it) === true) return false;
    var to = lang();
    var hit = trcGet(bdTrSource(it).slice(0, 480), to);
    if (!hit) return false;
    BD.tr[it.id] = { state: 'ok', text: hit, open: true, to: to, cached: true };
    return true;
  }
  function bdPrefillTr() {
    if (!BD.catSkip || !TR.on) return;
    for (var i = 0; i < BD.items.length; i++) bdTrFill(BD.items[i]);
    var it = BD.items.filter(function (x) { return x.id === BD.open; })[0];
    if (!it) return;
    var cm = BD.cm[it.id];
    if (!cm || cm.state !== 'ok') return;
    var to = lang();
    (cm.items || []).forEach(function (c) {
      if (!c || BD.ctr[c.id] || !bdCmtTrNeeded(c)) return;
      var hit = trcGet(String(c.text || ''), to);
      if (hit) BD.ctr[c.id] = { state: 'ok', text: hit, cached: true };
    });
  }
  function bdAutoTr() {
    if (!TR.on) return;
    var q = [];
    for (var i = 0; i < BD.items.length && q.length < 6; i++) {
      var it = BD.items[i];
      if (bdTrNeeded(it) && !BD.tr[it.id] && BD.catSkip(it) !== true) q.push(it);
    }
    if (!q.length) return;
    var k = 0;
    var pump = function () {
      if (k >= q.length) return;
      var it = q[k++];
      if (BD.tr[it.id]) { pump(); return; }
      bdFetchTr(it).then(pump, pump);
    };
    setTimeout(pump, 60);
  }
  function bdAutoCmtTr() {
    if (!TR.on) return;
    var it = BD.items.filter(function (x) { return x.id === BD.open; })[0];
    if (!it) return;
    var cm = BD.cm[it.id];
    if (!cm || cm.state !== 'ok') return;
    var q = cm.items.filter(function (c) { return bdCmtTrNeeded(c) && !BD.ctr[c.id]; }).slice(0, 6);
    if (!q.length) return;
    var k = 0;
    var pump = function () {
      if (k >= q.length) return;
      var c = q[k++];
      if (BD.ctr[c.id]) { pump(); return; }
      bdFetchCmtTr(c).then(pump, pump);
    };
    setTimeout(pump, 60);
  }

  /* 자동 번역에서 빼 둔 언어인지(설정 그대로) */
  BD.catSkip = function (it) {
    var src = bdTrSource(it);
    var actual = fcLangGuess(src) || (it && it.lang) || '';
    return !!actual && TR.skip.indexOf(actual) > -1;
  };

  /* ---------- 불러오기 ---------- */
  function bdLoad(reset) {
    if (BD.loading) return;
    if (!canUseApi()) {
      BD.loaded = true;
      BD.err = 'bd.errLoad';
      bdRender();
      return;
    }
    var offset = reset ? 0 : BD.items.length;
    BD.loading = true;
    BD.err = '';
    if (reset) { BD.items = []; BD.cm = {}; BD.tr = {}; BD.ctr = {}; BD.open = ''; }
    bdRender();
    fcFetch(fcQuery('?board=1&cat=' + encodeURIComponent(BD.cat) + '&offset=' + offset + '&limit=' + BD_PAGE))
      .then(function (d) {
        BD.loading = false;
        BD.loaded = true;
        if (!d || !d.ok) { BD.err = 'bd.errLoad'; bdRender(); return; }
        BD.items = reset ? (d.items || []) : BD.items.concat(d.items || []);
        BD.total = Number(d.total) || 0;
        BD.today = Number(d.today) || 0;
        BD.fans = Number(d.fans) || 0;
        BD.counts = d.counts || BD.counts;
        bdRender();
      })
      .catch(function () {
        BD.loading = false;
        BD.loaded = true;
        BD.err = 'bd.errLoad';
        bdRender();
      });
  }

  /* ---------- 그리기 ---------- */
  function bdRenderMeta() {
    var meta = $('#bdMeta');
    if (meta) {
      /* v3.67.0 — 글이 하나도 없으면 '팬 N명'은 남은 숫자만 보여 어색하니 숨기고 번역 안내만 */
      var all = Number(BD.counts && BD.counts.all) || 0;
      meta.innerHTML = (all > 0
        ? esc(T('bd.meta', { fans: fcNum(BD.fans), today: fcNum(BD.today) })) + ' <em>·</em> '
        : '') + '<b>' + esc(T('bd.autoTr')) + '</b>';
    }
    var n = $('#bdTabN');
    if (n) n.textContent = fcNum(Number(BD.counts && BD.counts.all) || 0);
  }

  function bdRenderChips() {
    var host = $('#bdChips');
    if (!host) return;
    var list = ['all'].concat(BD_CATS);
    host.innerHTML = list.map(function (c) {
      var on = BD.cat === c;
      var n = c === 'all' ? (BD.counts.all || 0) : (BD.counts[c] || 0);
      return '<button class="bd-chip' + (on ? ' is-on' : '') + '" type="button" role="tab" aria-selected="' + on + '"' +
        ' data-bd-cat="' + esc(c) + '">' + esc(c === 'all' ? T('bd.cat.all') : bdCatLabel(c)) +
        '<i class="n">' + esc(fcNum(n)) + '</i></button>';
    }).join('');
  }

  function bdCmtHTML(it, c) {
    var tr = BD.ctr[c.id];
    var trBox = '';
    if (tr && tr.state === 'ok' && tr.text) {
      trBox = '<p class="bd-cmt-tr">' + fcText(tr.text) + '</p>';
    } else if (tr && tr.state === 'loading') {
      trBox = '<p class="bd-cmt-tr is-load">' + esc(T('bd.trLoading')) + '</p>';
    }
    return '<li class="bd-cmt" data-bd-cmt="' + esc(c.id) + '">' + bdAvatar(c) +
      '<div class="bd-cmt-b"><div class="bd-cmt-w">' + bdNickHTML(c) + bdLangChip(c) +
        '<span class="bd-cmt-ago">' + esc(relTime(c.ts)) + '</span></div>' +
        '<p class="bd-cmt-t">' + fcText(c.text) + '</p>' + trBox +
      '</div></li>';
  }

  function bdItemHTML(it) {
    var isOpen = BD.open === it.id;
    var tr = BD.tr[it.id];
    var needTr = bdTrNeeded(it);
    var skipped = BD.catSkip(it);
    var trOpen = tr && tr.open !== undefined ? tr.open !== false : (TR.on && !skipped);
    var cm = BD.cm[it.id];
    var cc = Number(it.cc) || 0;
    var hearts = Number(it.hearts) || 0;
    var on = bdHearted(it.id);
    var mine = !!bdMyToken(it.id);

    var trBtn = '';
    if (needTr) {
      var loading = tr && tr.state === 'loading';
      trBtn = '<button class="bd-act tr' + (trOpen && tr && tr.state === 'ok' ? ' is-on' : '') + '" type="button"' +
        (loading ? ' disabled' : '') + ' data-bd-tr="' + esc(it.id) + '">🌐 ' +
        esc(loading ? T('bd.trLoading') : (trOpen ? T('bd.trHide') : T('bd.trShow'))) + '</button>';
    }
    var trBox = '';
    if (needTr && trOpen && tr && tr.state === 'ok' && tr.text) {
      trBox = '<div class="bd-trbox"><span class="k">' + esc(T('bd.trLabel', { lang: fcLangLabel(lang()) })) +
        ' <em>· ' + esc(T('bd.trAuto')) + '</em></span><p>' + fcText(tr.text) + '</p></div>';
    } else if (needTr && trOpen && tr && tr.state === 'fail') {
      trBox = '<p class="bd-trfail">' + esc(T('bd.trFail')) + '</p>';
    }

    var body = isOpen
      ? '<div class="bd-body">' + fcText(it.text) + '</div>'
      : '<p class="bd-prev">' + fcText(it.text) + '</p>';

    var cmBlock = '';
    if (isOpen) {
      var listHTML = '';
      var moreHTML = '';
      if (cm && cm.state === 'ok') {
        listHTML = (cm.items || []).map(function (c) { return bdCmtHTML(it, c); }).join('');
        if (!listHTML) listHTML = '<li class="bd-cmt-empty">' + esc(T('bd.cmtEmpty')) + '</li>';
        if (cm.cc > (cm.items || []).length) {
          moreHTML = '<li class="bd-cmt-more">' + esc(T('bd.cmtMore', { n: fcNum(cm.cc - (cm.items || []).length) })) + '</li>';
        }
      } else if (cm && cm.state === 'fail') {
        listHTML = '<li class="bd-cmt-empty is-err">' + esc(T('bd.cmtFail')) + '</li>';
      } else {
        listHTML = '<li class="bd-cmt-empty">' + esc(T('bd.cmtLoading')) + '</li>';
      }
      cmBlock = '<div class="bd-cmts">' +
        '<div class="bd-cmt-h"><b>💬 ' + esc(T('bd.cmtHead', { n: fcNum(cc) })) + '</b><span>' +
          esc(T('bd.autoTrShort')) + '</span></div>' +
        '<ul class="bd-cmt-list">' + listHTML + moreHTML + '</ul>' +
        '<div class="bd-cmt-in">' +
          '<input id="bdCmtIn" class="bd-cmt-ipt" type="text" maxlength="' + BD_CMT_MAX + '" autocomplete="off"' +
            ' data-bd-cmt-in="' + esc(it.id) + '" value="' + esc(BD.ctext[it.id] || '') + '"' +
            ' data-i18n-attr="placeholder:bd.cmtPh;aria-label:bd.cmtPh"' +
            ' placeholder="' + esc(T('bd.cmtPh')) + '" aria-label="' + esc(T('bd.cmtPh')) + '">' +
          '<button class="bd-cmt-go" type="button" data-bd-cmt-send="' + esc(it.id) + '">' + esc(T('bd.cmtSend')) + '</button>' +
        '</div>' +
      '</div>';
    }

    var mineActs = '';
    if (mine) {
      var asking = BD.delAsk === it.id;
      mineActs = '<div class="bd-mine">' +
        (asking
          ? '<span class="bd-mine-ask">' + esc(T('bd.delAsk')) +
            '<button class="bd-act" type="button" data-bd-del-cancel="' + esc(it.id) + '">' + esc(T('fc.mineDelNo')) + '</button>' +
            '<button class="bd-act del" type="button" data-bd-del="' + esc(it.id) + '">' + esc(T('fc.mineDelYes')) + '</button></span>'
          : '<button class="bd-act" type="button" data-bd-del-ask="' + esc(it.id) + '">' + esc(T('fc.mineDel')) + '</button>') +
      '</div>';
    }

    return '<li class="bd-post' + (isOpen ? ' is-open' : '') + '" data-bd-id="' + esc(it.id) + '">' +
      '<div class="bd-top">' +
        '<span class="bd-cat c-' + esc(bdCatOf(it)) + '">' + esc(bdCatLabel(bdCatOf(it))) + '</span>' +
        '<span class="bd-ago">' + esc(relTime(it.ts)) + '</span>' +
        '<span class="bd-sp"></span>' +
        (isOpen ? '<span class="bd-pin"><i aria-hidden="true"></i>' + esc(T('bd.pin')) + '</span>'
                : (it.record ? '<span class="bd-pin quiet">🏆 ' + esc(T('bd.recBadge')) + '</span>' : '')) +
      '</div>' +
      '<h4 class="bd-title" data-bd-open="' + esc(it.id) + '">' + esc(it.title) + '</h4>' +
      '<div class="bd-open-zone" data-bd-open="' + esc(it.id) + '">' + body + '</div>' +
      bdRecordHTML(it.record) +
      trBox +
      '<div class="bd-auth">' + bdAvatar(it) + bdNickHTML(it) + bdLangChip(it) + '</div>' +
      '<div class="bd-acts">' +
        '<button class="bd-act heart' + (on ? ' is-on' : '') + '" type="button" data-bd-heart="' + esc(it.id) + '"' +
          ' aria-pressed="' + on + '" aria-label="' + esc(T('bd.heartAria', { n: hearts })) + '">♥ ' + esc(fcNum(hearts)) + '</button>' +
        '<button class="bd-act cmt" type="button" data-bd-open="' + esc(it.id) + '">💬 ' + esc(fcNum(cc)) + '</button>' +
        trBtn +
        '<button class="bd-act rep" type="button" data-bd-report="' + esc(it.id) + '">🚩 ' + esc(T('bd.report')) + '</button>' +
      '</div>' +
      mineActs +
      cmBlock +
    '</li>';
  }

  function bdRender() {
    bdRenderMeta();
    bdRenderChips();
    /* v3.67.30 — 기기 번역 캐시에 있는 글·댓글은 그리기 전에 채워 둡니다(요청 0) */
    bdPrefillTr();
    var host = $('#bdList');
    if (host) host.innerHTML = BD.items.map(bdItemHTML).join('');
    var empty = $('#bdEmpty');
    if (empty) {
      empty.hidden = !(BD.loaded && !BD.items.length && !BD.err);
      empty.textContent = T('bd.empty');
      /* v3.67.15 — 글 0건이면 PC 에서 '이렇게 남겨 보세요' 예시 6칸을 함께 보여 줍니다(모바일은 CSS 로 숨김). */
      var bdEx = $('#bdEx');
      if (bdEx) bdEx.hidden = empty.hidden;
    }
    var msg = $('#bdMsg');
    if (msg) {
      var show = !!BD.err || !!BD.msg;
      msg.hidden = !show;
      msg.textContent = show ? T(BD.err || BD.msg) : '';
      msg.classList.toggle('is-err', !!BD.err);
      msg.classList.toggle('is-done', !!BD.msg && !BD.err);
    }
    var more = $('#bdMore');
    if (more) {
      more.hidden = !(BD.loaded && BD.items.length < BD.total);
      more.textContent = T('bd.more');
    }
    if (!BD.err) bdAutoTr();
    bdAutoCmtTr();
    bdSheetSync();
  }

  /* ---------- 펼치기 (댓글은 이때 한 번만 받습니다) ---------- */
  function bdToggle(id) {
    if (BD.open === id) { BD.open = ''; bdRender(); return; }
    BD.open = id;
    BD.cm[id] = { state: 'loading', items: [], cc: 0 };
    bdRender();
    fcFetch(fcQuery('?board=1&id=' + encodeURIComponent(id)))
      .then(function (d) {
        if (!d || !d.ok) { BD.cm[id] = { state: 'fail', items: [], cc: 0 }; bdRender(); return; }
        BD.cm[id] = { state: 'ok', items: d.comments || [], cc: Number(d.cc) || 0 };
        var it = BD.items.filter(function (x) { return x.id === id; })[0];
        if (it && d.post) { it.cc = Number(d.post.cc) || it.cc; it.hearts = Number(d.post.hearts) || it.hearts; }
        bdRender();
      })
      .catch(function () { BD.cm[id] = { state: 'fail', items: [], cc: 0 }; bdRender(); });
  }

  /* ---------- ♥ · 신고 · 삭제 · 댓글 ---------- */
  function bdHeart(id, btn) {
    var it = BD.items.filter(function (x) { return x.id === id; })[0];
    if (!it || !btn) return;
    btn.disabled = true;
    fcPost({ action: 'boardLike', id: id }).then(function (d) {
      btn.disabled = false;
      if (!d || !d.ok) return;
      it.hearts = Number(d.hearts) || 0;
      bdMark(BD_HEART_KEY, id, !!d.on);
      btn.innerHTML = '♥ ' + esc(fcNum(it.hearts));
      btn.classList.toggle('is-on', !!d.on);
      btn.setAttribute('aria-pressed', String(!!d.on));
    }).catch(function () { btn.disabled = false; });
  }

  function bdOpenReport(id) {
    var it = BD.items.filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    FC.report = {
      id: id, player: '', section: 'board', nick: it.nick || '',
      text: String(it.title || '') + ' · ' + String(it.text || ''), reason: '', detail: ''
    };
    var target = $('#fcReportTarget');
    if (target) {
      target.innerHTML = '<b>' + esc(T('bd.title')) + '</b><span class="qt">' +
        esc((it.nick ? it.nick + ' · ' : T('fc.anon') + ' · ') + String(it.title || '').slice(0, 46)) + '</span>';
    }
    var etc = $('#fcEtc');
    var etcText = $('#fcEtcText');
    if (etc) etc.hidden = true;
    if (etcText) etcText.value = '';
    var cnt = $('#fcEtcCount');
    if (cnt) cnt.textContent = '0 / 100';
    var msg = $('#fcReportMsg');
    if (msg) { msg.hidden = true; msg.textContent = ''; }
    $$('#fcReasons .reason').forEach(function (r) {
      r.classList.remove('on');
      r.setAttribute('aria-checked', 'false');
    });
    fcReportBtn();
    var host = $('#fcReport');
    if (host) { host.classList.add('is-open'); host.setAttribute('aria-hidden', 'false'); }
    document.body.classList.add('fc-report-open');
  }

  function bdDelete(id) {
    var token = bdMyToken(id);
    BD.delAsk = '';
    if (!token) { BD.err = 'fc.mineFail'; bdRender(); return; }
    fcPost({ action: 'boardDelete', id: id, token: token }).then(function (d) {
      if (!d || !d.ok) { BD.err = 'fc.mineFail'; bdRender(); return; }
      BD.items = BD.items.filter(function (x) { return x.id !== id; });
      BD.total = Math.max(0, BD.total - 1);
      BD.today = Math.max(0, BD.today - 1);
      if (BD.counts) {
        BD.counts.all = Math.max(0, (Number(BD.counts.all) || 0) - 1);
        var dc = BD.items.filter(function (x) { return x.id === id; })[0];
        if (dc && BD.counts[dc.cat] != null) BD.counts[dc.cat] = Math.max(0, (Number(BD.counts[dc.cat]) || 0) - 1);
      }
      BD.open = '';
      bdForgetMine(id);
      BD.msg = 'bd.delDone';
      BD.err = '';
      bdRender();
      setTimeout(function () { if (BD.msg === 'bd.delDone') { BD.msg = ''; bdRender(); } }, 3600);
    }).catch(function () { BD.err = 'fc.mineFail'; bdRender(); });
  }

  function bdSendComment(id) {
    if (BD.cmtSending) return;
    var text = String(BD.ctext[id] || '').trim();
    if (!text) { BD.err = 'bd.errCmtEmpty'; bdRender(); return; }
    if (bdLen(text) > BD_CMT_MAX) { BD.err = 'bd.errCmtLength'; bdRender(); return; }
    BD.cmtSending = true;
    BD.err = '';
    fcPost({
      action: 'boardComment', id: id, text: text, lang: lang(),
      nick: BD.draft.nick || '', tag: bdMyTag(), titleId: bdMyTitleId(), badgeText: bdMyBadgeText()
    }).then(function (d) {
      BD.cmtSending = false;
      if (!d || !d.ok) {
        BD.err = d && d.error === 'cooldown' ? 'fc.errCooldown'
          : d && d.error === 'length' ? 'bd.errCmtLength'
          : 'bd.errSend';
        bdRender();
        return;
      }
      BD.ctext[id] = '';
      var cm = BD.cm[id];
      if (cm && cm.state === 'ok') {
        cm.items = (cm.items || []).concat([d.comment]);
        cm.cc = Number(d.cc) || (cm.items.length);
      }
      var it = BD.items.filter(function (x) { return x.id === id; })[0];
      if (it) it.cc = Number(d.cc) || (Number(it.cc) || 0) + 1;
      BD.msg = 'bd.cmtDone';
      bdRender();
      setTimeout(function () { if (BD.msg === 'bd.cmtDone') { BD.msg = ''; bdRender(); } }, 3000);
    }).catch(function () { BD.cmtSending = false; BD.err = 'bd.errSend'; bdRender(); });
  }

  /* ---------- 글쓰기 시트 ---------- */
  function bdMyTag() { try { return window.DKT ? String(DKT.me().tag || '') : ''; } catch (e) { return ''; } }
  function bdMyTitleId() {
    try { var b = window.DKT ? DKT.badge() : null; return b && b.id ? String(b.id) : ''; } catch (e) { return ''; }
  }
  function bdMyBadgeText() {
    try { var b = window.DKT ? DKT.badge() : null; return b && b.text ? String(b.text) : ''; } catch (e) { return ''; }
  }

  function bdSheetSync() {
    var cats = $('#bdSheetCats');
    if (cats) {
      cats.innerHTML = BD_CATS.map(function (c) {
        var on = BD.draft.cat === c;
        return '<button class="bd-scat' + (on ? ' is-on' : '') + '" type="button" role="radio" aria-checked="' + on + '"' +
          ' data-bd-scat="' + esc(c) + '">' + esc(bdCatLabel(c)) + '</button>';
      }).join('');
    }
    var tIn = $('#bdInTitle');
    var bIn = $('#bdInText');
    if (tIn && tIn !== document.activeElement) tIn.value = BD.draft.title;
    if (bIn && bIn !== document.activeElement) bIn.value = BD.draft.text;
    var cnt = $('#bdCount');
    if (cnt) cnt.textContent = bdLen(BD.draft.text) + ' / ' + BD_TEXT_MAX;
    var at = $('#bdAttach');
    if (at) at.classList.toggle('is-on', !!BD.draft.rec);
    var atState = $('#bdAttState');
    if (atState) {
      atState.textContent = BD.draft.rec
        ? T('bd.attached', { game: BD.draft.rec.game === 'goods' ? T('bd.recGoods') : T('bd.recTicketing'), sec: bdSecText(BD.draft.rec.sec) })
        : T('bd.attachNone');
    }
    var recBox = $('#bdRecBox');
    if (recBox) recBox.hidden = !BD.recBox;
    var recList = $('#bdRecList');
    if (recList && BD.recBox) {
      var mine = bdMyRecords();
      recList.innerHTML = mine.length
        ? mine.map(function (r, i) {
          var on = BD.draft.rec && bdRecKey(BD.draft.rec) === bdRecKey(r);
          var rank = Number(r.rank) > 0 ? ' · ' + T('bd.rankPill', { n: fcNum(r.rank) }) : '';
          return '<button class="bd-rrec' + (on ? ' is-on' : '') + '" type="button" data-bd-rec="' + i + '">' +
            '<i aria-hidden="true">' + (r.game === 'goods' ? '🛍️' : '🎟️') + '</i>' +
            '<span class="bd-rrec-b"><b>' + esc(r.game === 'goods' ? T('bd.recGoods') : T('bd.recTicketing')) + '</b>' +
              '<small>' + esc((r.mode ? T('bd.mode.' + r.mode) + ' · ' : '') + bdSecText(r.sec) + T('bd.secUnit') + rank) + '</small></span>' +
            '<em class="bd-rrec-on">' + esc(on ? T('bd.recOn') : T('bd.recPick')) + '</em>' +
          '</button>';
        }).join('')
        : '<p class="bd-rrec-empty">' + esc(T('bd.recNone')) + '</p>';
    }
    var nk = $('#bdNick');
    if (nk && nk !== document.activeElement) nk.value = BD.draft.nick;
    var nl = $('#bdNickLine');
    if (nl) {
      nl.setAttribute('aria-expanded', String(BD.nickOpen));
      var tx = $('#bdNickTx');
      if (tx) tx.textContent = BD.draft.nick ? T('bd.nickOn', { nick: BD.draft.nick }) : T('bd.nickAnon');
    }
    var wrap = $('#bdNickWrap');
    if (wrap) wrap.hidden = !BD.nickOpen;
    var send = $('#bdSend');
    if (send) send.disabled = BD.sending || !bdCanSave();
    var m = $('#bdFormMsg');
    if (m) { m.hidden = !BD.err; m.textContent = BD.err ? T(BD.err) : ''; }
  }

  function bdCanSave() {
    return bdLen(BD.draft.title.trim()) >= 2 && bdLen(BD.draft.text.trim()) >= 1;
  }

  function bdOpenSheet() {
    BD.recBox = false;
    BD.err = '';
    BD.msg = '';
    try {
      var raw = JSON.parse(store.get(BD_DRAFT_KEY, 'null'));
      if (raw && typeof raw === 'object') {
        BD.draft.cat = BD_CATS.indexOf(raw.cat) > -1 ? raw.cat : BD.draft.cat;
        BD.draft.title = String(raw.title || '');
        BD.draft.text = String(raw.text || '');
        BD.draft.nick = String(raw.nick || '');
        BD.draft.rec = raw.rec && raw.rec.game ? raw.rec : null;
      }
    } catch (e) {}
    BD.sheet = true;
    var host = $('#bdSheet');
    if (host) { host.classList.add('is-open'); host.setAttribute('aria-hidden', 'false'); }
    document.body.classList.add('bd-sheet-open');
    bdSheetSync();
    setTimeout(function () { var t = $('#bdInTitle'); if (t) { try { t.focus(); } catch (e) {} } }, 90);
  }

  function bdCloseSheet() {
    BD.sheet = false;
    var host = $('#bdSheet');
    if (host) { host.classList.remove('is-open'); host.setAttribute('aria-hidden', 'true'); }
    document.body.classList.remove('bd-sheet-open');
    bdSaveDraft();
  }

  function bdSaveDraft() {
    try {
      store.set(BD_DRAFT_KEY, JSON.stringify({
        cat: BD.draft.cat, title: BD.draft.title, text: BD.draft.text,
        nick: BD.draft.nick, rec: BD.draft.rec
      }));
    } catch (e) {}
  }

  function bdSend() {
    if (BD.sending || !bdCanSave()) return;
    var title = BD.draft.title.trim();
    var text = BD.draft.text.trim();
    if (bdLen(title) > BD_TITLE_MAX) { BD.err = 'bd.errTitleLength'; bdSheetSync(); return; }
    if (bdLen(text) > BD_TEXT_MAX) { BD.err = 'bd.errTextLength'; bdSheetSync(); return; }
    BD.sending = true;
    BD.err = '';
    bdSheetSync();
    fcPost({
      action: 'boardPost',
      cat: BD.draft.cat,
      title: title,
      text: text,
      nick: BD.draft.nick || '',
      tag: bdMyTag(),
      titleId: bdMyTitleId(),
      badgeText: bdMyBadgeText(),
      lang: lang(),
      record: BD.draft.rec ? { game: BD.draft.rec.game, mode: BD.draft.rec.mode, sec: BD.draft.rec.sec, rank: BD.draft.rec.rank || 0 } : null,
      idem: 'b|' + fcDevice() + '|' + Date.now().toString(36) + '|' + Math.random().toString(36).slice(2, 8)
    }).then(function (d) {
      BD.sending = false;
      if (!d || !d.ok) {
        BD.err = d && d.error === 'cooldown' ? 'fc.errCooldown'
          : d && (d.error === 'title_length' || d.error === 'title_short' || d.error === 'empty_title') ? 'bd.errTitle'
          : d && d.error === 'length' ? 'bd.errTextLength'
          : d && (d.error === 'link' || d.error === 'word') ? 'bd.errWord'
          : d && d.error === 'nick_length' ? 'fc.errNickLength'
          : d && d.error === 'nick_blank' ? 'fc.errNickBlank'
          : d && d.error && /^nick/.test(d.error) ? 'fc.errNickReserved'
          : 'bd.errSend';
        bdSheetSync();
        return;
      }
      bdRememberMine(d.item.id, d.editToken);
      BD.draft = { cat: BD.draft.cat, title: '', text: '', nick: BD.draft.nick, rec: null };
      bdSaveDraft();
      BD.cat = 'all';
      BD.msg = 'bd.posted';
      BD.err = '';
      bdCloseSheet();
      BD.loaded = false;
      bdLoad(true);
      try { if (window.DKT && DKT.count) DKT.count('boardPost'); } catch (e) {}
    }).catch(function () { BD.sending = false; BD.err = 'bd.errSend'; bdSheetSync(); });
  }

  /* =====================================================================
   * v3.46.0 ② 플레이리스트 — 팬들이 🎵 노래 추천으로 올린 곡
   *
   *  · 곡 목록은 기존 /api/cheer?kind=song 을 그대로 씁니다(같은 게시판 · 같은 신고·숨김 규칙).
   *  · 앨범 표지·30초 미리듣기는 Apple iTunes 무료 Search API(공개·키 없음)에서 곡마다 한 번만 받아
   *    이 기기에 30일 캐시합니다(localStorage). 한 번에 1곡씩 순서대로 부르고, 실패하면 표지 없이 둡니다.
   *  · 역할 분리(클로드 보완점): 곡 행/카드 터치 = 앱 안 30초 미리듣기(끝나면 다음 곡으로 이어 듣기),
   *    유튜브 = '유튜브 듣기 ↗' 링크, 가사 = '가사 검색 ↗' 외부 링크(가사 전문은 앱에 담지 않습니다).
   * ===================================================================== */
  var PL = {
    player: '', items: [], total: 0, offset: 0, loaded: false, loading: false, err: '',
    cur: -1, audio: null, playing: false, cont: true, pos: 0, dur: 30,
    art: {},            /* 곡키 → { art, preview, ms, state: 'loading'|'ok'|'none' } */
    queue: [], busy: false, seq: 0,
    newId: '',          /* 방금 올린 글 — 목록에서 잠깐 빛나게 표시(⚡ 바로 반영) */
    write: { sending: false, msg: '', err: '' }
  };
  var PL_PAGE = 20;
  /* v3.50.1 — 입력은 '가수 · 곡명 · 추천 이유(선택)' 세 칸. 하이픈·가운뎃점을 몰라도 정확히 저장됩니다. */
  var PL_ARTIST_MAX = 40;
  var PL_TITLE_MAX = 60;
  var PL_REASON_MAX = 100;
  var PL_TEXT_MAX = 160;      /* 서버 SONG_MAX 와 같은 값 — '가수 - 곡명 · 이유' 한 줄 상한 */
  var PL_ART_KEY = 'dk.signal.itunes.v2';
  var PL_ART_TTL = 30 * 86400000;    /* 30일 */
  var PL_ART_MAX = 240;              /* 캐시 최대 곡 수 */

  function plKey(it) {
    var g = plSongOf(it);
    return g ? String(String(g.artist || '') + '|' + String(g.title || '')).toLowerCase() : '';
  }
  /* v3.50.1 — 서버가 song 을 못 나눈 옛 글(예: '양요섭 - 별 네가 힘들때…' · song:null)도
   *  화면에서 원문을 다시 나눠 '익명'만 보이지 않게 합니다(서버 api/_lib/cheer.js parseSong 과 같은 규칙). */
  function plSplitAT(head) {
    var s = String(head || '').trim();
    if (!s) return null;
    var m = /^(.{1,40}?)\s+[-–—]+\s+(.{1,80})$/.exec(s) || /^(.{2,40}?)\s*[-–—]\s*(.{2,80})$/.exec(s);
    if (m && m[1].trim() && m[2].trim()) return { artist: m[1].trim(), title: m[2].trim() };
    return { artist: '', title: s };
  }
  function plSplitTR(title) {
    var s = String(title || '').trim();
    var sp = s.indexOf(' ');
    if (sp < 1) return { title: s, reason: '' };
    var first = s.slice(0, sp).trim();
    var rest = s.slice(sp + 1).trim();
    if (!first || !rest) return { title: s, reason: '' };
    var n = Array.from(s).length;
    var long = n > 15 || (n > 10 && Array.from(first).length <= 6 && Array.from(rest).length >= 6);
    return long ? { title: first, reason: rest } : { title: s, reason: '' };
  }
  function plParseSong(text) {
    var s = String(text || '').replace(/\r\n?/g, '\n').replace(/\n+/g, ' · ').replace(/\s+/g, ' ').trim();
    if (!s) return null;
    var head = s, reason = '';
    var di = s.search(/[·・•‧∙]/);
    if (di > -1) {
      head = s.slice(0, di).trim();
      reason = s.slice(di + 1).replace(/^[\s:|｜/]+|[\s:|｜/]+$/g, '').trim();
    } else {
      var parts = s.split(/\s*(?:\||｜)\s*|\s+\/\/\s+/).map(function (x) { return x.trim(); })
        .filter(function (x) { return !!x; });
      if (parts.length >= 3) { head = parts[0] + ' - ' + parts[1]; reason = parts.slice(2).join(' ').trim(); }
      else if (parts.length === 2) { head = parts[0]; reason = parts[1]; }
    }
    var p = plSplitAT(head);
    if (!p) return null;
    var title = p.title, artist = p.artist;
    if (!reason) { var sp = plSplitTR(title); title = sp.title; reason = sp.reason; }
    if (!title) return null;
    return { artist: artist, title: title, reason: reason };
  }
  function plSongOf(it) {
    if (!it) return null;
    var s = it.song;
    if (s && (s.title || s.artist)) return s;
    return plParseSong(it.text);
  }
  function plYtUrl(it) {
    var g = plSongOf(it) || {};
    return 'https://www.youtube.com/results?search_query=' +
      encodeURIComponent([g.artist, g.title].filter(Boolean).join(' '));
  }
  function plLyricsUrl(it) {
    var g = plSongOf(it) || {};
    return 'https://www.google.com/search?q=' +
      encodeURIComponent([g.artist, g.title].filter(Boolean).join(' ') + ' 가사 lyrics');
  }
  function plNick(it) { return it && it.nick ? it.nick : T('fc.anon'); }

  /* ---------- iTunes 표지·미리듣기 캐시 ---------- */
  function plArtStore() {
    try {
      var raw = store.get(PL_ART_KEY, '{}');
      var o = JSON.parse(raw);
      return o && typeof o === 'object' ? o : {};
    } catch (e) { return {}; }
  }
  function plArtSave(map) {
    var keys = Object.keys(map);
    if (keys.length > PL_ART_MAX) {
      keys.sort(function (a, b) { return (map[a].at || 0) - (map[b].at || 0); });
      keys.slice(0, keys.length - PL_ART_MAX).forEach(function (k) { delete map[k]; });
    }
    try { store.set(PL_ART_KEY, JSON.stringify(map)); } catch (e) {}
  }
  function plArtGet(it) {
    var k = plKey(it);
    if (!k) return null;
    if (Object.prototype.hasOwnProperty.call(PL.art, k)) return PL.art[k];
    var map = plArtStore();
    var hit = map[k];
    if (hit && Date.now() - (hit.at || 0) < PL_ART_TTL) {
      PL.art[k] = { art: hit.art || '', preview: hit.preview || '', ms: hit.ms || 0, state: hit.preview ? 'ok' : 'none' };
      return PL.art[k];
    }
    return null;
  }
  /* 제목·가수 비교용 — 괄호·기호를 지우고 소문자로 */
  function plNormIntl(s) {
    return String(s || '').toLowerCase()
      .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
      .replace(/[^0-9a-z가-힣ぁ-んァ-ヶ一-龥\s]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  function plScore(res, song) {
    var rt = plNormIntl(res.trackName), ra = plNormIntl(res.artistName);
    var tt = plNormIntl(song.title), ta = plNormIntl(song.artist);
    var s = 0;
    if (!rt || !tt) return -1;
    if (rt === tt) s += 6;
    else if (rt.indexOf(tt) > -1 || tt.indexOf(rt) > -1) s += 3;
    if (ra && ta) {
      if (ra === ta) s += 4;
      else if (ra.indexOf(ta) > -1 || ta.indexOf(ra) > -1) s += 2;
    }
    return s;
  }
  function plLookupOne(it) {
    var song = plSongOf(it);
    if (!song || !song.title) return Promise.resolve(null);
    var k = plKey(it);
    var term = [song.artist, song.title].filter(Boolean).join(' ');
    /* v3.51.0 — 한글 가수·곡명은 한국 스토어(KR)가 먼저입니다.
     *  '양요섭 별' 처럼 US 스토어에 없는 한국 음원도 표지·미리듣기가 잡힙니다. */
    var krFirst = plHasHangul(song.artist) || plHasHangul(song.title);
    var order = krFirst ? ['KR', 'US', 'JP'] : ['US', 'KR'];
    /* 한국 곡은 US·JP 스토어에 영어 제목으로 올라와 제목이 맞지 않습니다 — 가수가 맞으면 표지를 받습니다. */
    var titleHangul = plHasHangul(song.title);
    var at = 0;
    function finish(out) {
      var map = plArtStore();
      if (k) { map[k] = { art: out.art, preview: out.preview, ms: out.ms, at: Date.now() }; plArtSave(map); }
      PL.art[k] = { art: out.art, preview: out.preview, ms: out.ms, state: out.preview ? 'ok' : 'none' };
      return PL.art[k];
    }
    /* 유튜브 오피셜 썸네일 — iTunes 에 아예 없는 곡도 음포 아이콘 대신 그림이 남게 */
    function ytFallback(out) {
      if (out.art) return finish(out);
      return fcFetch(fcQuery('?yt=1&artist=' + encodeURIComponent(song.artist || '') + '&title=' + encodeURIComponent(song.title || '')))
        .then(function (d) {
          if (d && d.ok && d.videoId) out.art = 'https://i.ytimg.com/vi/' + String(d.videoId) + '/hqdefault.jpg';
          return finish(out);
        })
        .catch(function () { return finish(out); });
    }
    function attempt() {
      var country = order[at++] || 'US';
      return plItunesSearch(term, country, song).then(function (hit) {
        var best = hit && hit.res;
        var useTitle = best && hit.score >= 3;
        /* 제목이 한글인데 번역 제목이라 점수가 낮을 때 — 가수라도 확실히 맞으면 그 곡 */
        var useArtist = !useTitle && titleHangul && hit.artistRes;
        var pick = useTitle ? best : (useArtist ? hit.artistRes : null);
        if (pick) {
          return finish({
            art: pick.artworkUrl100 ? String(pick.artworkUrl100).replace('/100x100bb', '/300x300bb') : '',
            preview: pick.previewUrl ? String(pick.previewUrl) : '',
            ms: Number(pick.trackTimeMillis) || 0
          });
        }
        if (at < order.length) return attempt();
        /* 어느 스토어에서도 못 찾음 — 미리듣기 없이 표지만 유튜브 오피셜 썸네일로 */
        return ytFallback({ art: '', preview: '', ms: 0 });
      });
    }
    return attempt().catch(function () {
      PL.art[k] = { art: '', preview: '', ms: 0, state: 'none' };
      return PL.art[k];
    });
  }
  function plHasHangul(s) { return /[\uAC00-\uD7A3]/.test(String(s || '')); }
  /* 한글 이름→로마자(개략) — '양요섭'과 'YANG YO SEOP' 처럼 다른 표기를 같은 사람으로 보기 위한 것.
   *  v3.51.0 — 한국 곡은 US 스토어에 영어 제목(별→Star)으로 올라와 제목이 맞지 않습니다.
   *  가수만 확실히 맞으면 애플 검색 1위를 그 곡으로 보고 표지를 씁니다. */
  var PL_C1 = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'];
  var PL_V1 = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'];
  var PL_T1 = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'l', 'l', 'l', 'l', 'l', 'l', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't'];
  function plRoman(s) {
    var out = '';
    var str = String(s || '');
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c >= 0xAC00 && c <= 0xD7A3) {
        var n = c - 0xAC00;
        out += PL_C1[Math.floor(n / 588)] + PL_V1[Math.floor((n % 588) / 28)] + PL_T1[n % 28];
      } else if (/[0-9a-zA-Z]/.test(str.charAt(i))) {
        out += str.charAt(i).toLowerCase();
      }
    }
    return out;
  }
  function plArtistKey(s) { return plRoman(s).replace(/[^a-z0-9]/g, ''); }
  function plEDist(a, b) {
    var m = a.length, n = b.length;
    if (!m || !n) return Math.max(m, n);
    var prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      }
      prev = cur.slice(0);
    }
    return prev[n];
  }
  function plArtistMatch(a, b) {
    var x = plArtistKey(a), y = plArtistKey(b);
    if (!x || !y) return false;
    if (x === y) return true;
    if (x.length >= 3 && y.length >= 3 && (x.indexOf(y) > -1 || y.indexOf(x) > -1)) return true;
    return Math.abs(x.length - y.length) <= 3 && plEDist(x, y) <= 2;
  }
  /* iTunes 검색 한 번 — 결과 중 가장 잘 맞는 곡 하나 */
  function plItunesSearch(term, country, song) {
    var url = 'https://itunes.apple.com/search?term=' + encodeURIComponent(term) +
      '&entity=song&limit=6&country=' + country;
    return fetch(url, { cache: 'force-cache' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var list = (d && d.results) || [];
        var best = null, bestScore = -1, artistHit = null;
        list.forEach(function (res) {
          var sc = plScore(res, song);
          if (sc > bestScore) { bestScore = sc; best = res; }
          if (!artistHit && plArtistMatch(res.artistName, song.artist)) artistHit = res;
        });
        return { res: best, score: bestScore, artistRes: artistHit };
      });
  }
  /* 한 번에 한 곡씩 — iTunes 는 분당 호출 수가 정해져 있어 몰아 부르지 않습니다. */
  function plQueueArt(items) {
    (items || []).forEach(function (it) {
      var k = plKey(it);
      if (!k || plArtGet(it)) return;
      if (PL.queue.indexOf(it) > -1) return;
      PL.queue.push(it);
    });
    plDrainArt();
  }
  function plDrainArt() {
    if (PL.busy || !PL.queue.length) return;
    var it = PL.queue.shift();
    if (!plSongOf(it) || plArtGet(it)) { plDrainArt(); return; }
    PL.busy = true;
    PL.art[plKey(it)] = { art: '', preview: '', ms: 0, state: 'loading' };
    plLookupOne(it).then(function () {
      PL.busy = false;
      if (FC.view === 'playlist') plRenderAll();
      setTimeout(plDrainArt, 220);
    });
  }

  /* ---------- 불러오기 ---------- */
  function plLoad(reset) {
    if (PL.loading) return;
    PL.player = FC.player;
    if (!canUseApi()) {
      PL.loaded = true; PL.err = 'fc.errLoad';
      plRenderAll();
      return;
    }
    PL.loading = true;
    if (reset) { PL.items = []; PL.offset = 0; }
    var seq = ++PL.seq;
    fcFetch(fcQuery('?player=' + encodeURIComponent(FC.player) + '&kind=song&sort=new&offset=' + PL.offset + '&limit=' + PL_PAGE))
      .then(function (d) {
        if (seq !== PL.seq) return;
        PL.loading = false;
        PL.loaded = true;
        if (!d || !d.ok) { PL.err = 'fc.errLoad'; plRenderAll(); return; }
        PL.err = '';
        PL.items = reset ? (d.items || []) : PL.items.concat(d.items || []);
        PL.offset = PL.items.length;
        /* 서버 songTotal 은 같은 곡 24시간 중복을 빼고 세므로, 지금 받은 행보다 작을 수 있습니다.
         * 화면 숫자가 목록보다 작아 보이지 않게 둘 중 큰 값을 씁니다. */
        PL.total = Math.max(Number(d.songTotal || d.total) || 0, PL.items.length);
        if (d.counts) FC.counts = d.counts;
        plRenderAll();
        plQueueArt(PL.items.slice(0, 10));
      })
      .catch(function () {
        if (seq !== PL.seq) return;
        PL.loading = false; PL.loaded = true; PL.err = 'fc.errLoad';
        plRenderAll();
      });
  }

  /* ---------- 그리기 ---------- */
  function plFmt(sec) {
    var s = Math.max(0, Math.round(Number(sec) || 0));
    return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60);
  }
  function plArtHTML(it, cls) {
    var a = plArtGet(it);
    var inner = a && a.art
      ? '<img src="' + esc(a.art) + '" alt="" loading="lazy" referrerpolicy="no-referrer">'
      : '<span aria-hidden="true">♪</span>';
    return '<span class="' + (cls || 'pl-art') + '">' + inner + '<i class="pl-eq" aria-hidden="true">' + PL_ICON_PAUSE + '</i></span>';
  }
  var PL_ICON_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.2v13.6L19 12 8 5.2Z"/></svg>';
  var PL_ICON_PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="7" y="5" width="3.6" height="14" rx="1.2"/><rect x="13.4" y="5" width="3.6" height="14" rx="1.2"/></svg>';
  var PL_ICON_PREV = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5.4h2.2v13.2H7zM19 5.4v13.2L10 12l9-6.6Z"/></svg>';
  var PL_ICON_NEXT = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14.8 5.4H17v13.2h-2.2zM5 5.4v13.2L14 12 5 5.4Z"/></svg>';
  var PL_ICON_YT = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.4 7.5a2.5 2.5 0 0 0-1.8-1.8C18.1 5.3 12 5.3 12 5.3s-6.1 0-7.6.4A2.5 2.5 0 0 0 2.6 7.5 26 26 0 0 0 2.2 12c0 1.6.1 3.1.4 4.5a2.5 2.5 0 0 0 1.8 1.8c1.5.4 7.6.4 7.6.4s6.1 0 7.6-.4a2.5 2.5 0 0 0 1.8-1.8c.3-1.4.4-2.9.4-4.5s-.1-3.1-.4-4.5ZM10 15.2V8.8l5.2 3.2L10 15.2Z"/></svg>';
  var PL_ICON_LYR = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9.6 17.2V6.4l8.2-1.6v9.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="7.6" cy="17.4" r="2.1" stroke="currentColor" stroke-width="1.8"/><circle cx="15.8" cy="15.6" r="2.1" stroke="currentColor" stroke-width="1.8"/></svg>';

  function plRenderHero() {
    var host = $('#plHero');
    if (!host) return;
    var it = PL.cur > -1 ? PL.items[PL.cur] : null;
    if (!it) {
      host.innerHTML =
        '<div class="pl-idle"><span class="pl-idle-ic" aria-hidden="true">' + PL_ICON_PLAY + '</span>' +
        '<span>' + esc(T('pl.idle')) + '</span></div>';
      return;
    }
    var g = plSongOf(it) || { artist: '', title: '', reason: '' };
    var a = plArtGet(it);
    var pct = PL.dur > 0 ? Math.min(100, (PL.pos / PL.dur) * 100) : 0;
    host.innerHTML =
      '<div class="pl-now">' +
        plArtHTML(it) +
        '<div class="pl-info"><b>' + esc(g.title || '') + '</b><span>' + esc(g.artist || '') +
          (g.reason ? ' · ' + esc(g.reason) : '') + '</span></div>' +
        '<div class="pl-ctrl">' +
          '<button class="pl-rw" type="button" data-pl-step="-1" aria-label="' + esc(T('pl.prev')) + '">' + PL_ICON_PREV + '</button>' +
          '<button class="pl-pp" type="button" data-pl-toggle="1" aria-label="' + esc(PL.playing ? T('pl.pause') : T('pl.play')) + '">' + (PL.playing ? PL_ICON_PAUSE : PL_ICON_PLAY) + '</button>' +
          '<button class="pl-rw" type="button" data-pl-step="1" aria-label="' + esc(T('pl.next')) + '">' + PL_ICON_NEXT + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="pl-time"><span class="pl-bar"><i style="width:' + pct.toFixed(1) + '%"></i></span>' +
        '<b>' + plFmt(PL.pos) + ' / ' + plFmt(PL.dur) + '</b></div>' +
      '<div class="pl-acts">' +
        '<button class="pl-act' + (PL.cont ? ' is-on' : '') + '" type="button" data-pl-cont="1" aria-pressed="' + (PL.cont ? 'true' : 'false') + '">' +
          '<span>' + esc(T('pl.cont')) + '</span></button>' +
        '<button class="pl-act" type="button" data-pl-yt="' + PL.cur + '">' + PL_ICON_YT + '<span>' + esc(T('pl.yt')) + '</span></button>' +
        '<button class="pl-act" type="button" data-pl-lyr="' + PL.cur + '">' + PL_ICON_LYR + '<span>' + esc(T('pl.lyrics')) + '</span></button>' +
      '</div>' +
      (a && a.state === 'none' ? '<p class="pl-nopv">' + esc(T('pl.noPreview')) + '</p>' : '');
  }
  /* ---------- v3.62.0 플레이리스트 한 줄 코멘트 자동번역 ----------
   * 지금까지 pl-rs 는 원문 그대로 나갔습니다(수아 님 12-12 제보).
   * 응원·질문 카드가 쓰는 자동번역(/api/cheer?tr=1 · 언어별 캐시 · 원문 함께 보기)을
   * 그대로 빌려와, 앱 언어와 글이 다른 언어일 때만 한 번씩 옮깁니다. */
  PL.tr = PL.tr || {};
  function plTrNeeded(it) {
    try { return !!(TR.on && it && fcTrNeeded(it) && !fcTrSkipped(it)); } catch (e) { return false; }
  }
  function plTrFetch(it) {
    var to = lang();
    var hit = PL.tr[it.id];
    if (hit && hit.to === to) return;
    if (hit && hit.state === 'loading') return;
    if (!plTrNeeded(it)) return;
    PL.tr[it.id] = { state: 'loading', to: to, text: '' };
    var src = fcTrSource(it);
    fcFetch(trApiUrl(src, to, fcLangGuess(src) || it.lang || ''))
      .then(function (d) {
        if (lang() !== to) return;
        PL.tr[it.id] = { state: d && d.ok ? 'ok' : 'fail', to: to, text: d && d.ok ? String(d.text || '') : '' };
        plRenderAll();
      })
      .catch(function () { PL.tr[it.id] = { state: 'fail', to: to, text: '' }; });
  }
  function plReasonHTML(it, reason) {
    if (!reason) return '';
    var t = PL.tr[it.id];
    if (t && t.to === lang() && t.state === 'ok' && t.text && t.text !== reason) {
      return '<em class="pl-rs" data-pl-rs-tr="' + esc(t.text) + '">' + esc(t.text) + '</em>' +
        '<em class="pl-rs-orig">' + esc(reason) + '</em>';
    }
    return '<em class="pl-rs">' + esc(reason) + '</em>';
  }

  function plRowHTML(it, i) {
    var g = plSongOf(it) || { artist: '', title: '', reason: '' };
    var on = i === PL.cur;
    var meta = [g.artist, plNick(it)].filter(Boolean).join(' · ');
    /* v3.50.1 — 추천 이유는 가수·닉네임 줄과 따로, 온전히 보이는 줄로(2~3줄까지). */
    var reason = String(g.reason || '').trim();
    var fresh = !!(PL.newId && it.id === PL.newId);
    if (reason && i < 10) plTrFetch(it);
    return '<li class="pl-row' + (on ? ' is-on' : '') + (fresh ? ' is-new' : '') + '" data-pl-row="' + i + '">' +
      '<button class="pl-hit" type="button" data-pl-play="' + i + '" aria-label="' + esc(T('pl.playAria', { title: g.title || '', name: plNick(it) })) + '">' +
        '<span class="pl-th">' + (plArtGet(it) && plArtGet(it).art
          ? '<img src="' + esc(plArtGet(it).art) + '" alt="" loading="lazy" referrerpolicy="no-referrer">'
          : '<span aria-hidden="true">♪</span>') + '<i class="pl-eq" aria-hidden="true">' + PL_ICON_PAUSE + '</i></span>' +
        '<span class="pl-tx"><b>' + esc(g.title || it.text || '') + '</b>' +
          (meta ? '<span>' + esc(meta) + '</span>' : '') +
          plReasonHTML(it, reason) +
        '</span>' +
      '</button>' +
      '<span class="pl-x">' +
        '<button class="pl-a" type="button" data-pl-yt="' + i + '" aria-label="' + esc(T('pl.ytAria', { title: g.title || '' })) + '">' + PL_ICON_YT + '<span class="pl-a-txt" aria-hidden="true">' + esc(T('pl.ytShort')) + '</span></button>' +
        '<button class="pl-a" type="button" data-pl-lyr="' + i + '" aria-label="' + esc(T('pl.lyricsAria', { title: g.title || '' })) + '">' + PL_ICON_LYR + '<span class="pl-a-txt" aria-hidden="true">' + esc(T('pl.lyrShort')) + '</span></button>' +
      '</span>' +
    '</li>';
  }
  function plRenderAll() {
    var list = $('#plList');
    var meta = $('#plMeta');
    var pn = Number(PL.total) || 0;
    if (meta) meta.innerHTML = T(pk('pl.meta', pn), { n: '<b>' + fcNum(pn) + '</b>' });
    var total = $('#plTotal');
    if (total) {
      total.textContent = T(pk('pl.count', pn), { n: fcNum(pn) });
      total.title = T(pk('pl.countAria', pn), { n: fcNum(pn) });
    }
    var where = $('#plWhere');
    if (where) where.innerHTML = T(pk('pl.where', pn), { name: esc(fcPlayerName(FC.player)) })
      .replace('{n}', '<b>' + fcNum(pn) + '</b>');
    if (list) list.innerHTML = PL.items.map(plRowHTML).join('');
    var empty = $('#plEmpty');
    if (empty) {
      empty.hidden = !(PL.loaded && !PL.items.length);
      empty.textContent = PL.err ? T(PL.err) : T('pl.empty', { name: fcPlayerName(FC.player) });
    }
    /* v3.50.0 — PC 2열에서 곡이 적을 때 오른쪽 아래가 크게 비던 자리를 안내 자리로 채웁니다(모바일은 숨김). */
    var few = $('#plFew');
    if (few) {
      var shortList = PL.loaded && PL.items.length > 0 && PL.items.length < 4;
      few.hidden = !shortList;
      if (shortList) few.textContent = T('pl.fewHint', { name: fcPlayerName(FC.player) });
    }
    var more = $('#plMore');
    var rest = Math.max(0, PL.total - PL.items.length);
    if (more) {
      more.hidden = rest <= 0;
      more.innerHTML = '<span>' + esc(T('pl.more')) + ' (' + fcNum(rest) + ')</span>' +
        '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 9.5 12 15.5 18 9.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }
    plRenderHero();
    plCount();
    fcRenderTabCounts();
  }

  /* ---------- 재생 (30초 미리듣기 + 이어 듣기) ---------- */
  function plAudio() {
    if (PL.audio) return PL.audio;
    var a = new Audio();
    a.preload = 'none';
    a.addEventListener('timeupdate', function () {
      PL.pos = a.currentTime || 0;
      var hero = $('#plHero');
      if (!hero) return;
      var bar = hero.querySelector('.pl-bar i');
      var tm = hero.querySelector('.pl-time b');
      if (bar) bar.style.width = (PL.dur > 0 ? Math.min(100, (PL.pos / PL.dur) * 100) : 0).toFixed(1) + '%';
      if (tm) tm.textContent = plFmt(PL.pos) + ' / ' + plFmt(PL.dur);
    });
    a.addEventListener('ended', function () {
      if (PL.cont && PL.cur > -1 && PL.cur + 1 < PL.items.length) plPlay(PL.cur + 1);
      else plPause();
    });
    a.addEventListener('error', function () {
      PL.playing = false;
      plRenderHero();
    });
    PL.audio = a;
    return a;
  }
  function plPlay(i) {
    var it = PL.items[i];
    if (!it) return;
    var a = plAudio();
    PL.cur = i;
    var info = plArtGet(it);
    if (!info) {
      /* 아직 표지를 못 받았으면 받은 뒤 재생 */
      PL.art[plKey(it)] = { art: '', preview: '', ms: 0, state: 'loading' };
      plRenderAll();
      plLookupOne(it).then(function () { plPlay(i); });
      return;
    }
    if (!info.preview) {
      PL.playing = false;
      PL.pos = 0;
      PL.dur = 30;
      plRenderAll();
      var m = $('#plMsg');
      if (m) { m.hidden = false; m.textContent = T('pl.noPreview'); m.classList.add('is-err'); }
      return;
    }
    PL.dur = 30;
    PL.pos = 0;
    try {
      a.src = info.preview;
      a.currentTime = 0;
      var p = a.play();
      if (p && p.catch) p.catch(function () { PL.playing = false; plRenderHero(); });
      PL.playing = true;
    } catch (e) { PL.playing = false; }
    plRenderAll();
  }
  function plPause() {
    var a = plAudio();
    try { a.pause(); } catch (e) {}
    PL.playing = false;
    plRenderHero();
  }
  function plToggle() {
    if (PL.cur < 0) { if (PL.items.length) plPlay(0); return; }
    if (PL.playing) plPause(); else plPlay(PL.cur);
  }
  function plStep(d) {
    if (!PL.items.length) return;
    var i = PL.cur < 0 ? 0 : PL.cur + d;
    if (i < 0) i = 0;
    if (i >= PL.items.length) i = PL.items.length - 1;
    plPlay(i);
  }

  /* ---------- v3.49.0 플레이리스트 팝업 — 유튜브(앱 안 재생) · 가사(LRCLIB) ----------
   * 곡 카드의 유튜브/가사 버튼은 앱 밖으로 나가지 않고 이 모달에서 보여 줍니다.
   *  · 유튜브: 서버(/api/cheer?yt=1)가 찾은 videoId 를 임베드(자동재생). 못 찾으면 안내 + 유튜브 검색 링크.
   *  · 가사: 서버(/api/cheer?lyrics=1)가 LRCLIB 에서 받은 일반 텍스트. 없으면 안내 + 가사 검색 링크.
   *  · 받은 결과는 이 기기 메모리에만 둡니다(가사 전문을 저장하지 않음). */
  var PLM = { mode: '', idx: -1, key: '', yt: {}, lyr: {}, req: 0, tr: {}, trOn: false, note: '', plain: '' };

  /* v3.49.1 가사 번역 — 화면 언어로 한 번만 번역해 이 기기 메모리에만 둡니다(새로고침하면 사라짐).
   *  · 서버(POST /api/cheer {action:'lyrtr'})는 가사 전문을 저장하지 않고 번역문만 돌려줍니다.
   *  · 원문·번역 모두 절(빈 줄) 경계로 나뉘어 오므로 줄마다 짝지어 원문 아래에 보여 줍니다. */
  function plmLangName(code) {
    var l = ((window.I18N && window.I18N.LANGS) || []).filter(function (x) { return x.code === code; })[0];
    return l ? l.name : String(code || '').toUpperCase();
  }
  /* 같은 언어로 보이는 가사는 서버에 묻지 않고 바로 안내합니다(짧은 판별 · 서버와 같은 기준). */
  function plmLooksLike(text, code) {
    var s = String(text || '').replace(/\s+/g, '');
    if (!s) return false;
    function cnt(re) { var m = s.match(re); return m ? m.length : 0; }
    if (code === 'ko') return cnt(/[\uAC00-\uD7A3]/g) / s.length > 0.12;
    if (code === 'ja') return cnt(/[\u3040-\u30FF]/g) / s.length > 0.02;
    if (code === 'th') return cnt(/[\u0E00-\u0E7F]/g) / s.length > 0.08;
    if (code === 'zh' || code === 'tw') return cnt(/[\u4E00-\u9FFF]/g) / s.length > 0.12;
    return false;
  }
  function plmTrKey() { return PLM.key + '|' + lang(); }
  function plmTrState() {
    var st = PLM.tr[plmTrKey()];
    return st && st.to === lang() ? st : null;
  }
  function plmSetTr() {
    var bar = $('#plmTrBar');
    var btn = $('#plmTrBtn');
    var txt = $('#plmTrBtnTxt');
    var info = $('#plmTrInfo');
    if (bar) bar.hidden = PLM.mode !== 'lyr' || !PLM.plain;
    if (info) { info.textContent = PLM.note || ''; info.hidden = !PLM.note; }
    if (!btn || !txt) return;
    var st = plmTrState();
    var busy = !!(PLM.trOn && st && st.state === 'loading');
    btn.disabled = busy;
    btn.classList.toggle('is-on', !!PLM.trOn);
    btn.setAttribute('aria-pressed', PLM.trOn ? 'true' : 'false');
    var label = busy ? T('plm.trLoading') : (PLM.trOn ? T('plm.trHide') : T('plm.trShow'));
    txt.textContent = label;
    btn.setAttribute('aria-label', label);
  }
  function plmSplit(text) {
    var out = [], cur = [];
    String(text || '').split('\n').forEach(function (ln) {
      if (!ln.trim()) { if (cur.length) { out.push(cur); cur = []; } return; }
      cur.push(ln);
    });
    if (cur.length) out.push(cur);
    return out;
  }
  function plmRenderBody() {
    var body = $('#plmBody');
    if (!body) return;
    if (!PLM.plain) { body.textContent = ''; return; }
    var st = PLM.trOn ? plmTrState() : null;
    var tMap = {};
    if (st && st.state === 'ok' && st.blocks) {
      st.blocks.forEach(function (b) { tMap[b.i] = String(b.text || '').split('\n'); });
    }
    var html = '';
    plmSplit(PLM.plain).forEach(function (lines, i) {
      var tl = tMap[i] || null;
      var perLine = !!(tl && tl.length === lines.length);
      html += '<div class="plm-stanza">';
      lines.forEach(function (ln, j) {
        html += '<p class="plm-line">' + esc(ln) + '</p>';
        if (perLine && tl[j] && tl[j].trim() && tl[j].trim() !== ln.trim()) {
          html += '<p class="plm-tline">' + esc(tl[j]) + '</p>';
        }
      });
      if (!perLine && tl && tl.length) {
        html += '<p class="plm-tblock">' + esc(tl.join(' ')) + '</p>';
      }
      html += '</div>';
    });
    body.innerHTML = html;
  }
  function plmSetSrc() {
    var src = $('#plmSrc');
    if (!src) return;
    var rec = PLM.lyr[PLM.key];
    if (!rec || !rec.ok || !rec.found || !rec.plain) { src.textContent = ''; return; }
    src.textContent = T('plm.lyrNote') + (PLM.trOn ? ' · ' + T('plm.trNote') : '');
  }
  function plmRenderAll() {
    plmRenderBody();
    plmSetTr();
    plmSetSrc();
  }

  function plmSetMsg(text, err) {
    var m = $('#plmMsg');
    if (!m) return;
    m.hidden = !text;
    m.textContent = text || '';
    m.classList.toggle('is-err', !!err);
  }
  function plmSetOpen(href, label) {
    var a = $('#plmOpen');
    if (!a) return;
    if (!href) { a.hidden = true; a.removeAttribute('href'); a.textContent = ''; return; }
    a.hidden = false;
    a.href = href;
    a.textContent = label || '';
  }
  function plmClose() {
    var m = $('#plModal');
    if (!m || m.hidden) return;
    PLM.req++;
    m.hidden = true;
    document.body.classList.remove('vp-locked');
    var f = $('#plmFrame');
    if (f) f.src = 'about:blank';
    var wrap = $('#plmFrameWrap');
    if (wrap) wrap.hidden = true;
    var lyr = $('#plmLyr');
    if (lyr) lyr.hidden = true;
    PLM.plain = '';
    PLM.note = '';
    PLM.mode = '';
    plmSetMsg('');
    plmSetOpen('');
    plmSetTr();
  }
  function plmOpen(mode, idx) {
    var it = PL.items[idx];
    var modal = $('#plModal');
    if (!it || !modal) return;
    var g = plSongOf(it) || {};
    PLM.mode = mode;
    PLM.idx = idx;
    PLM.key = plKey(it);
    var req = ++PLM.req;
    modal.hidden = false;
    document.body.classList.add('vp-locked');
    var kind = $('#plmKind');
    if (kind) kind.textContent = T(mode === 'yt' ? 'plm.yt' : 'plm.lyrics');
    var title = $('#plmTitle');
    if (title) title.textContent = g.title || '';
    var sub = $('#plmSub');
    if (sub) sub.textContent = [g.artist, plNick(it)].filter(Boolean).join(' · ');
    var wrap = $('#plmFrameWrap');
    if (wrap) wrap.hidden = mode !== 'yt';
    var lyr = $('#plmLyr');
    if (lyr) lyr.hidden = mode !== 'lyr';
    if (mode !== 'yt') { var f = $('#plmFrame'); if (f) f.src = 'about:blank'; }
    PLM.plain = '';
    PLM.note = '';
    var body = $('#plmBody');
    if (body) body.textContent = '';
    plmSetTr();
    var src = $('#plmSrc');
    if (src) src.textContent = '';
    plmSetOpen('');
    plmSetMsg(T(mode === 'yt' ? 'plm.ytLoading' : 'plm.lyrLoading'));
    if (mode === 'yt') plmLoadYt(it, req); else plmLoadLyrics(it, req);
    var close = $('#plmClose');
    if (close) { try { close.focus(); } catch (e) {} }
  }
  function plmSongQuery(g) {
    return fcQuery('?yt=1&artist=' + encodeURIComponent(g.artist || '') + '&title=' + encodeURIComponent(g.title || ''));
  }
  function plmLoadYt(it, req) {
    var g = plSongOf(it) || {};
    var key = plKey(it);
    var show = function (videoId) {
      if (req !== PLM.req) return;
      if (videoId) {
        plmSetMsg('');
        var wrap = $('#plmFrameWrap');
        if (wrap) wrap.hidden = false;
        var f = $('#plmFrame');
        if (f) f.src = 'https://www.youtube.com/embed/' + encodeURIComponent(videoId) + '?autoplay=1&rel=0&playsinline=1&modestbranding=1';
        plmSetOpen('https://www.youtube.com/watch?v=' + encodeURIComponent(videoId), T('plm.openYt'));
      } else {
        var wrap2 = $('#plmFrameWrap');
        if (wrap2) wrap2.hidden = true;
        plmSetMsg(T('plm.ytFail') + ' · ' + T('plm.noEmbed'), true);
        plmSetOpen(plYtUrl(it), T('plm.ytFailGo'));
      }
    };
    if (PLM.yt[key] !== undefined) { show(PLM.yt[key]); return; }
    fcFetch(plmSongQuery(g))
      .then(function (d) {
        var id = d && d.ok && d.videoId ? String(d.videoId) : '';
        PLM.yt[key] = id;
        show(id);
      })
      .catch(function () { PLM.yt[key] = ''; show(''); });
  }
  /* 번역 요청 — 한 번 누르면 이 기기 메모리에만 담아 두고, 같은 곡·같은 언어는 다시 부르지 않습니다. */
  function plmFetchTr() {
    var plain = PLM.plain || '';
    if (!plain) return;
    var to = lang();
    var k = plmTrKey();
    var cur = PLM.tr[k];
    if (cur && cur.state === 'ok' && cur.text) { plmRenderAll(); return; }
    PLM.tr[k] = { state: 'loading', text: '', blocks: null, to: to, detected: '' };
    PLM.note = '';
    plmRenderAll();
    fcPost({ action: 'lyrtr', text: plain, to: to })
      .then(function (d) {
        if (to !== lang()) return;      /* 그사이 언어를 바꿨으면 버립니다 */
        if (d && d.ok && d.same) {
          PLM.tr[k] = { state: 'same', text: '', blocks: null, to: to, detected: d.detected || '' };
          PLM.trOn = false;
          PLM.note = T('plm.trSame');
        } else if (d && d.ok && d.text) {
          PLM.tr[k] = { state: 'ok', text: d.text, blocks: d.blocks || null, to: to, detected: d.detected || '' };
          PLM.note = d.partial ? T('plm.trPartial')
            : (d.detected && d.detected !== to ? T('plm.trFrom', { lang: plmLangName(d.detected) }) : '');
        } else {
          PLM.tr[k] = { state: 'fail', text: '', blocks: null, to: to, detected: '' };
          PLM.trOn = false;
          PLM.note = (d && d.error === 'limit') ? T('plm.trLimit') : T('plm.trFail');
        }
        plmRenderAll();
      })
      .catch(function () {
        PLM.tr[k] = { state: 'fail', text: '', blocks: null, to: to, detected: '' };
        PLM.trOn = false;
        PLM.note = T('plm.trFail');
        plmRenderAll();
      });
  }
  function plmTrToggle() {
    if (!PLM.plain) return;
    var st = plmTrState();
    if (PLM.trOn) { PLM.trOn = false; PLM.note = ''; plmRenderAll(); return; }
    if (st && st.state === 'ok' && st.text) { PLM.trOn = true; PLM.note = ''; plmRenderAll(); return; }
    if (st && st.state === 'same') { PLM.note = T('plm.trSame'); plmRenderAll(); return; }
    if (plmLooksLike(PLM.plain, lang())) {
      PLM.tr[plmTrKey()] = { state: 'same', text: '', blocks: null, to: lang(), detected: lang() };
      PLM.note = T('plm.trSame');
      plmRenderAll();
      return;
    }
    PLM.trOn = true;
    plmFetchTr();
  }

  function plmLoadLyrics(it, req) {
    var g = plSongOf(it) || {};
    var key = plKey(it);
    var show = function (d) {
      if (req !== PLM.req) return;
      if (d && d.ok && d.found && d.plain) {
        plmSetMsg('');
        var lyr = $('#plmLyr');
        if (lyr) { lyr.hidden = false; lyr.scrollTop = 0; }
        PLM.plain = String(d.plain);
        PLM.note = '';
        plmRenderAll();
        plmSetOpen('');
        /* 앞서 번역을 켜 두셨으면 다음 곡도 바로 번역해 함께 보여 줍니다(기기 안에서만 기억). */
        if (PLM.trOn) {
          if (plmLooksLike(PLM.plain, lang())) {
            PLM.trOn = false;
            PLM.tr[plmTrKey()] = { state: 'same', text: '', blocks: null, to: lang(), detected: lang() };
            PLM.note = T('plm.trSame');
            plmRenderAll();
          } else {
            plmFetchTr();
          }
        }
      } else {
        var lyr2 = $('#plmLyr');
        if (lyr2) lyr2.hidden = true;
        plmSetMsg(T(d && d.instrumental ? 'plm.inst' : 'plm.lyrFail'), true);
        plmSetOpen(plLyricsUrl(it), T('plm.lyrFailGo'));
      }
    };
    if (PLM.lyr[key] !== undefined) { show(PLM.lyr[key]); return; }
    fcFetch(fcQuery('?lyrics=1&artist=' + encodeURIComponent(g.artist || '') + '&title=' + encodeURIComponent(g.title || '')))
      .then(function (d) { PLM.lyr[key] = d || null; show(d); })
      .catch(function () { PLM.lyr[key] = null; show(null); });
  }

  /* ---------- 노래 추천 남기기 (같은 화면 · 가수 / 곡명 / 추천 이유 3칸) ---------- */
  function plFields() {
    var a = $('#plSongArtist'), t = $('#plSongTitle'), r = $('#plReason');
    var n = function (v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); };
    return { artist: a ? n(a.value) : '', title: t ? n(t.value) : '', reason: r ? n(r.value) : '' };
  }
  /* 서버가 저장할 한 줄 — 앱 안에서만 보이는 확인용(기호 없이 입력해도 여기서 맞춰집니다). */
  function plJoin(f) {
    var head = f.artist && f.title ? f.artist + ' - ' + f.title : (f.title || f.artist);
    return [head, f.reason].filter(Boolean).join(' · ');
  }
  function plReady() {
    var f = plFields();
    return !!(f.artist && f.title) && fcLen(f.reason) <= PL_REASON_MAX;
  }
  function plPreview() {
    var host = $('#plPrev');
    if (!host) return;
    var f = plFields();
    var show = !!(f.artist || f.title || f.reason);
    host.hidden = !show;
    if (!show) { host.innerHTML = ''; return; }
    host.innerHTML = '<span class="pl-prev-k">' + esc(T('pl.prevLabel')) + '</span>' +
      '<b>' + esc(f.artist || '—') + '</b><i aria-hidden="true">·</i><b>' + esc(f.title || '—') + '</b>' +
      (f.reason ? '<em>' + esc(f.reason) + '</em>' : '');
    host.classList.toggle('is-ok', !!(f.artist && f.title));
  }
  function plCount() {
    var el = $('#plCount');
    var n = fcLen(plFields().reason);
    if (el) {
      el.textContent = n + ' / ' + PL_REASON_MAX;
      el.classList.toggle('is-hot', n >= Math.ceil(PL_REASON_MAX * 0.9) && n <= PL_REASON_MAX);
      el.classList.toggle('is-over', n > PL_REASON_MAX);
    }
    var b = $('#plSend');
    if (b) b.disabled = PL.write.sending || !plReady();
    plPreview();
  }
  function plMsg(text, err) {
    var m = $('#plMsg');
    if (!m) return;
    m.hidden = !text;
    m.textContent = text || '';
    m.classList.toggle('is-err', !!err);
  }
  function plClearInputs() {
    ['#plSongArtist', '#plSongTitle', '#plReason'].forEach(function (sel) {
      var el = $(sel);
      if (el) el.value = '';
    });
    plCount();
  }
  function plSend() {
    if (PL.write.sending) return;
    var f = plFields();
    if (!f.artist || !f.title) {
      plMsg(T('pl.needSong'), true);
      var miss = $(!f.artist ? '#plSongArtist' : '#plSongTitle');
      if (miss) miss.focus();
      return;
    }
    var text = plJoin(f);
    if (fcLen(text) > PL_TEXT_MAX) { plMsg(T('fc.errSongLength'), true); return; }
    PL.write.sending = true;
    plCount();
    plMsg('');
    /* v3.50.1 — 3칸 값을 그대로 보냅니다(artist·title·reason). 서버가 이 값으로 저장하고,
     *  text 는 예전 클라이언트·관리자 화면과 호환되게 같은 한 줄로 맞춰 보냅니다. */
    fcPost({ action: 'post', player: FC.player, text: text, kind: 'song',
      artist: f.artist, title: f.title, reason: f.reason, lang: lang() })
      .then(function (d) {
        PL.write.sending = false;
        if (!d || !d.ok) {
          plMsg(d && d.error ? fcErrText(d.error) : T('fc.errSend'), true);
          plCount();
          return;
        }
        if (d.editToken) fcRememberMine(d.item.id, d.editToken);
        plClearInputs();
        if (d.counts) FC.counts = d.counts;
        /* ⚡ 바로 반영 — 응답의 새 곡을 목록 맨 위에 넣고, 숫자·배지·표지 조회를 곧바로 돌립니다. */
        if (PL.player !== FC.player) { plLoad(true); }
        else {
          PL.items = [d.item].concat(PL.items.filter(function (x) { return x.id !== d.item.id; }));
          PL.offset = PL.items.length;
          PL.total = Number(FC.counts && FC.counts.songByPlayer ? FC.counts.songByPlayer[FC.player] : PL.total + 1) || PL.total + 1;
          PL.newId = d.item.id;
          plRenderAll();
          plQueueArt([d.item]);
          setTimeout(function () {
            if (PL.newId === d.item.id) { PL.newId = ''; plRenderAll(); }
          }, 2600);
        }
        plMsg(d.dupSong ? T('pl.dupSong') : T('pl.sent'));
        fcRenderTabCounts();
        setTimeout(function () { plMsg(''); }, 5000);
      })
      .catch(function () {
        PL.write.sending = false;
        plMsg(T('fc.errSend'), true);
        plCount();
      });
  }

  /* =====================================================================
   * v3.46.0 ③ 메시지북 — 다섯 명에게 담긴 책
   *
   *  · '책에 담긴 한마디'는 응원 게시판에서 메시지북 수록 조건(6조건)을 통과한 공개 글만 내려받습니다
   *    (서버 GET /api/cheer?book=1 · 동의·신고 숨김·운영자/작성자 제외 규칙 그대로).
   *  · 01 입덕 계기 = 팬이 쓴 짧은 이야기(서버 공용 · 같은 금칙어·1분 쿨다운)
   *  · 02 이번 주 팬 앙케이트 = 매주 월요일(KST)에 질문이 바뀌는 5문항 로테이션 · 보기는 다섯 문항 모두 4개
   *    (P5 는 '고른 선수의 책'에서 본인을 뺀 나머지 4명) · 선수마다 따로 집계하고 기기 1주 선수별 1표(바꿀 수 있음)
   *  · 03·04(맛집 지도·TMI 역질문)는 '준비 중'으로만 표기하고 오픈 예정 안내를 함께 보여 줍니다.
   * ===================================================================== */
  var BK = {
    player: '', loaded: false, loading: false, err: '',
    stories: [], storyTotal: 0,
    poll: { idx: 1, opts: 4, counts: [0, 0, 0, 0], total: 0, mine: 0, player: '', options: null },
    /* v3.61.0 — 응원·질문 화면의 앙케이트 카드용 경량 조회 상태 */
    pollKey: '', pollLoaded: false, pollLoading: false, pollSeq: 0,
    /* v3.51.0 ③ 첫인상 vs 현인상 */
    fi: [], fiCounts: {}, fiTotal: 0, fiTab: 'all', fiShow: 4, fiSending: false,
    /* v3.63.4 — 카드 두 칸('처음 봤을 땐'·'지금은') 자동번역 캐시 (id:필드 → {state,to,text}) */
    fiTr: {},
    /* v3.67.47 — 01 입덕 계기 자동번역 캐시 (id → {state,to,text,open,auto}) */
    storyTr: {},
    /* v3.67.47 — 03 첫인상 카드별 번역 열기/접기 상태(id → bool) */
    fiOpen: {},
    /* v3.52.0 ④ 팬들이 모으는 맛집 지도 */
    map: { items: [], counts: {}, total: 0, mine: [] },
    week: '', showStory: 4,
    /* v3.53.0 — 코너는 한 번에 하나만. 기본은 01 입덕 계기 열림 */
    open: 'story',
    sending: false, voting: false, msg: '', msgErr: false, seq: 0
  };
  var BK_SECS = ['story', 'poll', 'first', 'map'];
  /* 코너별 카드/입력칸 — 접기·열기 때 화면을 옮겨 갈 곳 */
  var BK_SEC_EL = { story: '#bkStorySec', poll: '#bkPollSec', first: '#bkFirstSec', map: '#bkMapSec' };
  var BK_GO_TXT = { story: 'bk.storyOpen', poll: 'bk.pollOpen', first: 'bk.fiOpen', map: 'bk.foodOpen' };
  var BK_TEXT_MAX = 300;
  var BK_FI_MAX = 40;

  function bkNote(text, err) {
    var m = $('#bkMsg');
    if (!m) return;
    m.hidden = !text;
    m.textContent = text || '';
    m.classList.toggle('is-err', !!err);
  }
  function bkCount() {
    var t = $('#bkText');
    var el = $('#bkCount');
    if (!t || !el) return;
    var n = fcLen(t.value || '');
    el.textContent = n + ' / ' + BK_TEXT_MAX;
    el.classList.toggle('is-over', n > BK_TEXT_MAX);
    var b = $('#bkSend');
    if (b) b.disabled = BK.sending || !String(t.value || '').trim() || n > BK_TEXT_MAX;
  }

  function bkLoad(reset) {
    if (BK.loading) return;
    if (!canUseApi()) {
      BK.loaded = true; BK.err = 'fc.errLoad'; bkRenderAll(); return;
    }
    BK.player = FC.player;
    BK.loading = true;
    if (reset) { BK.stories = []; BK.storyTr = {}; }
    var seq = ++BK.seq;
    fcFetch(fcQuery('?book=1&player=' + encodeURIComponent(FC.player)))
      .then(function (d) {
        if (seq !== BK.seq) return;
        BK.loading = false;
        BK.loaded = true;
        if (!d || !d.ok) { BK.err = 'fc.errLoad'; bkRenderAll(); return; }
        BK.err = '';
        BK.stories = d.stories || [];
        BK.storyTotal = Number(d.storyTotal) || BK.stories.length;
        BK.fi = Array.isArray(d.firstImp) ? d.firstImp : [];
        BK.fiCounts = d.firstImpCounts || {};
        BK.fiTotal = Number(d.firstImpTotal) || BK.fi.length;
        BK.fiMine = Array.isArray(d.firstImpMine) ? d.firstImpMine : [];
        /* v3.52.0 — 04 팬들이 모으는 맛집 지도(선수와 상관없이 같은 목록) */
        if (d.map && Array.isArray(d.map.items)) {
          BK.map = d.map;
          mpTake(d.map);
        }
        BK.week = d.week || '';
        BK.poll = d.poll || BK.poll;
        /* v3.61.0 — 메시지북을 열 때 받은 앙케이트 집계는 응원·질문 카드와 같은 값입니다. */
        BK.pollKey = FC.player;
        BK.pollLoaded = true;
        bkRenderAll();
      })
      .catch(function () {
        if (seq !== BK.seq) return;
        BK.loading = false; BK.loaded = true; BK.err = 'fc.errLoad';
        bkRenderAll();
      });
  }

  /* ---------- 그리기 ---------- */
  /* 앙케이트 질문 문구 — P5 는 '고른 선수의 책' 기준이라 {name}(그 선수)과 한국어 조사 {rang} 가 들어갑니다.
   *  · 도란 → '도란이랑' · 카나비 → '카나비랑'
   *  · 보기(P5)는 본인을 뺀 나머지 4명 — 서버가 준 poll.options(선수 키)로 그립니다. */
  function bkPollVars() {
    var key = BK.player || FC.player;
    var p = PLAYERS.filter(function (x) { return x.key === key; })[0];
    var name = p ? pName(p) : key;
    var ko = lang() === 'ko';
    return { name: name, rang: ko ? (hasJong(name) ? '이랑' : '랑') : '' };
  }
  function bkPollKeys() {
    var idx = Number(BK.poll && BK.poll.idx) || 1;
    /* v3.51.0 — 보기 수는 서버가 알려 줍니다. 옛 응답에는 없어 4로 봅니다. */
    var n = Math.max(2, Math.min(5, Number(BK.poll && BK.poll.opts) || 4));
    var o = [];
    for (var i = 1; i <= n; i++) o.push('bk.p' + idx + 'o' + i);
    return { q: 'bk.p' + idx + 'q', o: o };
  }
  /* 보기 이름 — P5 는 서버가 준 선수 키를 그 언어의 선수 이름으로(본인 제외 4명), 나머지는 i18n 문구. */
  function bkPollLabels(keys) {
    var opts = (BK.poll && BK.poll.options) || null;
    if (Array.isArray(opts) && opts.length === keys.o.length) {
      return opts.map(function (k) { var p = PLAYERS.filter(function (x) { return x.key === k; })[0]; return p ? pName(p) : k; });
    }
    return keys.o.map(function (k) { return T(k); });
  }
  /* v3.53.0 — 테마 컨셉(아이콘·이름)과 한 줄 문구. 표지 시안(book-covers) 값을 그대로 씁니다. */
  var BK_THEME = {
    doran: { ico: '🌌', name: 'bk.thDoran', line: 'bk.lnDoran' },
    kanavi: { ico: '🧭', name: 'bk.thKanavi', line: 'bk.lnKanavi' },
    showmaker: { ico: '🌟', name: 'bk.thShowmaker', line: 'bk.lnShowmaker' },
    smash: { ico: '🎆', name: 'bk.thSmash', line: 'bk.lnSmash' },
    delight: { ico: '🔥', name: 'bk.thDelight', line: 'bk.lnDelight' }
  };
  /* 팝업 세로 표지 — 배너와 같은 원화를 2:3으로 다시 잡은 표지(assets/book/*-cover.webp) */
  var BK_COVER_ART = {
    doran: './assets/book/bk-doran-cover.webp',
    kanavi: './assets/book/bk-kanavi-cover.webp',
    showmaker: './assets/book/bk-showmaker-cover.webp',
    smash: './assets/book/bk-smash-cover.webp',
    delight: './assets/book/bk-delight-cover.webp'
  };
  function bkPlayerIdx(key) {
    for (var i = 0; i < PLAYERS.length; i++) if (PLAYERS[i].key === key) return i;
    return 0;
  }
  function bkRenderCover() {
    var key = FC.player || (PLAYERS[0] && PLAYERS[0].key);
    var th = BK_THEME[key] || BK_THEME.doran;
    var cover = $('#bkCover');
    if (cover && key) cover.setAttribute('data-bk-theme', key);
    var pills = $('#fcTabs');
    if (pills && key) pills.setAttribute('data-bk-theme', key);
    var theme = $('#bkTheme');
    if (theme) {
      var ic = theme.querySelector('i');
      if (ic) ic.textContent = th.ico;
      var nm = $('#bkThemeName');
      if (nm) nm.textContent = T(th.name);
    }
    var sub = $('#bkCoverSub');
    if (sub) {
      /* v3.67.1 — 배너가 📖 메시지북 칸에만 있으므로 부제는 늘 메시지북 문구('{선수}에게 전할 이야기') 하나입니다. */
      sub.textContent = T('bk.coverSub', { name: fcPlayerName(key) });
    }
    var line = $('#bkLine');
    if (line) line.textContent = T(th.line);
    var cnt = $('#bkSelCount');
    if (cnt) cnt.textContent = T('bk.selCount', { i: fcNum(bkPlayerIdx(key) + 1) });
    var chipsHtml = PLAYERS.map(function (p) {
      var on = p.key === key;
      return '<button class="bc' + (on ? ' is-on' : '') + '" type="button" data-p="' + p.key + '" data-bk-player="' + p.key + '" ' +
        'aria-pressed="' + (on ? 'true' : 'false') + '">' +
        '<i aria-hidden="true">' + esc(pAvatar(p)) + '</i><b>' + esc(pName(p)) + '</b></button>';
    }).join('');
    var chips = $('#bkChips');
    if (chips) chips.innerHTML = chipsHtml;
    /* v3.67.1 — 응원·질문 / 플레이리스트 칸 머리의 얇은 선수 선택 줄도 같은 부품으로 맞춰 그립니다. */
    ['#fcPickChipsCheer', '#fcPickChipsPl'].forEach(function (sel) {
      var el = $(sel);
      if (el) el.innerHTML = chipsHtml;
    });
  }

  /* ---------- v3.53.0 코너 1개씩 전환 ---------- */
  function bkRenderCorners() {
    $$('[data-bk-go]').forEach(function (b) {
      var key = b.getAttribute('data-bk-go');
      var on = key === BK.open;
      b.classList.toggle('is-sel', on);
      b.setAttribute('aria-expanded', String(on));
      var em = b.querySelector('em');
      if (em) em.textContent = on ? T('bk.openTag') : T(BK_GO_TXT[key] || 'bk.storyOpen');
    });
    BK_SECS.forEach(function (key) {
      var sec = $(BK_SEC_EL[key]);
      if (sec) sec.hidden = key !== BK.open;
    });
  }
  /* 누른 코너만 펼치고 나머지는 그 자리에서 접습니다. 열린 코너를 다시 누르면 접기. */
  function bkSetOpen(key, scroll) {
    if (!BK_SEC_EL[key]) key = 'story';
    var willOpen = BK.open !== key;
    BK.open = willOpen ? key : '';
    bkRenderCorners();
    if (willOpen && scroll) {
      var sec = $(BK_SEC_EL[key]);
      if (sec) { try { sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (err) {} }
    }
  }

  /* ---------- v3.53.0 📖 표지 보기 팝업 ---------- */
  function bkRenderView() {
    var key = FC.player || (PLAYERS[0] && PLAYERS[0].key);
    var th = BK_THEME[key] || BK_THEME.doran;
    var dlg = $('#bkViewModal');
    if (!dlg) return;
    var d = dlg.querySelector('.bk-view-dialog');
    if (d) d.setAttribute('data-bk-theme', key);
    var art = $('#bkvArt');
    if (art) art.style.backgroundImage = 'url("' + (BK_COVER_ART[key] || BK_COVER_ART.doran) + '")';
    var nm = $('#bkvName');
    if (nm) nm.textContent = fcPlayerName(key);
    var t = $('#bkvTheme');
    if (t) t.textContent = T(th.name);
    var ol = $('#bkvList');
    if (ol) {
      ol.innerHTML = PLAYERS.map(function (p, i) {
        return '<li' + (p.key === key ? ' class="is-on"' : '') + '>' +
          esc(T('bk.st' + (i + 1), { name: pName(p) })) + '</li>';
      }).join('');
    }
  }
  function bkOpenView() {
    var m = $('#bkViewModal');
    if (!m) return;
    bkRenderView();
    m.hidden = false;
    document.body.classList.add('vp-locked');
    var btn = $('#bkViewClose');
    if (btn && btn.focus) setTimeout(function () { try { btn.focus({ preventScroll: true }); } catch (err) {} }, 30);
  }
  function bkCloseView() {
    var m = $('#bkViewModal');
    if (!m) return;
    m.hidden = true;
    if (!$$('.vp-modal:not([hidden])').length) document.body.classList.remove('vp-locked');
    var b = $('#bkView');
    if (b && b.focus) { try { b.focus({ preventScroll: true }); } catch (err) {} }
  }
  /* ---------- v3.67.47 01 입덕 계기 자동번역 ----------
   * 일반 팬 응원 카드와 같은 파이프라인(/api/cheer?tr=1 · 언어별 캐시 · 자동번역 ON일 때만 자동 펼침)
   * 을 입덕 계기 글에도 그대로 씁니다. 작성자 언어 태그(it.lang)가 없거나 틀려도 본문 글자로
   * 먼저 실제 언어를 읽어(fcLangGuess) 번역합니다 — 예: 繁中/zh 태그 Summer- 글 → 한국어. */
  function bkStoryTrNeeded(it) {
    if (!it || !String(it.text || '').trim()) return false;
    var actual = fcLangGuess(it.text) || it.lang || '';
    return !!actual && actual !== lang();
  }
  function bkStoryTrSkipped(it) {
    var actual = fcLangGuess(it.text) || it.lang || '';
    return !!actual && TR.skip.indexOf(actual) > -1;
  }
  function bkStoryFill(it) {
    if (!it || BK.storyTr[it.id] || !TR.on || !bkStoryTrNeeded(it) || bkStoryTrSkipped(it)) return false;
    var to = lang();
    var hit = trcGet(String(it.text || ''), to);
    if (!hit) return false;
    BK.storyTr[it.id] = { state: 'ok', text: hit, open: true, to: to, auto: true, cached: true };
    return true;
  }
  function bkPrefillStories() {
    var all = BK.stories.slice(0, BK.showStory);
    for (var i = 0; i < all.length; i++) bkStoryFill(all[i]);
  }
  function bkStoryFetchTr(it) {
    if (!bkStoryTrNeeded(it)) return Promise.resolve();
    var id = it.id;
    var to = lang();
    var auto = TR.on && !bkStoryTrSkipped(it);
    var src = String(it.text || '');
    var hitC = trcGet(src, to);
    if (hitC) {
      BK.storyTr[id] = { state: 'ok', text: hitC, open: true, to: to, auto: auto, cached: true };
      bkRenderStories();
      return Promise.resolve();
    }
    BK.storyTr[id] = { state: 'loading', text: '', open: true, to: to, auto: auto };
    bkRenderStories();
    return fcFetch(trApiUrl(src, to, fcLangGuess(src) || it.lang || ''))
      .then(function (d) {
        if (lang() !== to) return;
        if (d && d.ok && d.text) trcPut(src, to, d.text);
        BK.storyTr[id] = { state: d && d.ok ? 'ok' : 'fail', text: d && d.ok ? d.text : '', open: true, to: to, auto: auto };
        bkRenderStories();
      })
      .catch(function () {
        BK.storyTr[id] = { state: 'fail', text: '', open: true, to: to, auto: auto };
        bkRenderStories();
      });
  }
  function bkStoryAutoTr() {
    if (!TR.on) return;
    var all = BK.stories.slice(0, BK.showStory);
    var queue = [];
    for (var i = 0; i < all.length && queue.length < 8; i++) {
      var it = all[i];
      if (bkStoryTrNeeded(it) && !BK.storyTr[it.id] && !bkStoryTrSkipped(it)) queue.push(it);
    }
    if (!queue.length) return;
    var k = 0;
    var pump = function () {
      if (k >= queue.length) return;
      var it = queue[k++];
      if (BK.storyTr[it.id]) { pump(); return; }
      bkStoryFetchTr(it).then(pump, pump);
    };
    setTimeout(pump, 100);
  }
  function bkStoryToggleTr(id) {
    var it = BK.stories.filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    var cur = BK.storyTr[id];
    if (!cur || cur.state === 'fail') { bkStoryFetchTr(it); return; }
    if (cur.state === 'loading') return;
    cur.open = cur.open === false;
    bkRenderStories();
  }
  function bkRenderStories() {
    var list = $('#bkStoryList');
    var total = $('#bkStoryTotal');
    if (total) total.textContent = T(pk('bk.storyCount', Number(BK.storyTotal) || 0), { n: fcNum(BK.storyTotal) });
    bkPrefillStories();
    if (list) {
      list.innerHTML = BK.stories.slice(0, BK.showStory).map(function (it) {
        var nick = it.nick ? esc(it.nick) : esc(T('fc.anon'));
        var av = it.nick ? esc(Array.from(it.nick)[0] || '?') : '·';
        var need = bkStoryTrNeeded(it);
        var skipped = bkStoryTrSkipped(it);
        var tr = BK.storyTr[it.id];
        var open = tr && tr.open !== undefined ? tr.open !== false : (TR.on && !skipped);
        var trBtn = '';
        if (need) {
          var loading = tr && tr.state === 'loading';
          trBtn = '<button class="act tr-btn bk-story-tr-btn' + (open && tr && tr.state === 'ok' ? ' is-open' : '') + (open ? ' is-auto' : '') + '" type="button" data-bk-story-tr="' + esc(it.id) + '"' +
            (loading ? ' disabled' : '') + '>🌐 ' + esc(loading ? T('fc.trLoading') : (open ? T('fc.trHide') : T('fc.trShow'))) + '</button>';
        }
        var trBox = '';
        if (need && open && tr && tr.state === 'ok' && tr.text) {
          trBox = '<div class="tr-box is-auto bk-story-tr"><span class="tr-k">' + esc(T('fc.trLabel', { lang: fcLangLabel(lang()) })) +
            ' <em>· ' + esc(T('fc.trAuto')) + '</em></span><p class="tr-t">' + fcText(tr.text) + '</p></div>';
        } else if (need && open && tr && tr.state === 'fail') {
          trBox = '<p class="fc-msg is-err">' + esc(T('fc.trFail')) + '</p>';
        }
        return '<li class="bk-story' + (need && open && tr && tr.state === 'ok' ? ' has-tr' : '') + '" data-bk-story="' + esc(it.id) + '"><div class="bs-top"><i aria-hidden="true">' + av + '</i>' + nick +
          '<em>' + esc(relTime(Number(it.ts) || Date.now())) + '</em>' + trBtn + '</div>' +
          '<p>' + fcText(it.text) + '</p>' + trBox + '</li>';
      }).join('');
    }
    var empty = $('#bkStoryEmpty');
    if (empty) { empty.hidden = !(BK.loaded && !BK.stories.length); empty.textContent = T('bk.storyEmpty'); }
    var more = $('#bkStoryMore');
    if (more) {
      var rest = Math.max(0, BK.stories.length - BK.showStory);
      more.hidden = rest <= 0;
      more.innerHTML = '<span>' + esc(T('bk.more')) + ' (' + fcNum(rest) + ')</span>' +
        '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 9.5 12 15.5 18 9.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }
    bkStoryAutoTr();
  }
  function bkRenderPoll() {
    var keys = bkPollKeys();
    var labels = bkPollLabels(keys);
    var q = $('#bkPollQ');
    if (q) q.textContent = T(keys.q, bkPollVars());
    var meta = $('#bkPollMeta');
    if (meta) meta.textContent = T('bk.pollWeek');
    var total = $('#bkPollTotal');
    if (total) total.textContent = T('bk.pollTotal', { n: fcNum(BK.poll && BK.poll.total) });
    var host = $('#bkOpts');
    if (host) {
      var counts = (BK.poll && BK.poll.counts) || [0, 0, 0, 0];
      var sum = counts.reduce(function (a, b) { return a + (Number(b) || 0); }, 0);
      host.innerHTML = keys.o.map(function (k, i) {
        var n = Number(counts[i]) || 0;
        var on = Number(BK.poll && BK.poll.mine) === i + 1;
        var pct = sum > 0 ? (n / sum) * 100 : 0;
        return '<button class="bk-opt' + (on ? ' is-on' : '') + '" type="button" role="radio" aria-checked="' + (on ? 'true' : 'false') + '" ' +
          'data-bk-opt="' + (i + 1) + '">' +
          '<span class="bo-bar" style="width:' + pct.toFixed(1) + '%" aria-hidden="true"></span>' +
          '<span class="bo-t">' + (on ? '✓ ' : '') + esc(labels[i]) + '</span>' +
          '<span class="bo-n">' + fcNum(n) + '</span></button>';
      }).join('');
    }
    var note = $('#bkPollNote');
    if (note) {
      var mine = Number(BK.poll && BK.poll.mine) || 0;
      note.hidden = !mine;
      note.textContent = mine ? T('bk.pollDone') : '';
    }
  }
  /* ---------- v3.61.0 📖 응원·질문 화면의 메시지북 참여 동선 ----------
   *  · 참여 배너 인원 = 이번 주 앙케이트 표 수(실제 집계) — 0이면 '첫 참여를 기다려요'
   *  · 1초 응원 아래 앙케이트 카드는 메시지북 탭을 열지 않아도 한 번 탭으로 투표
   *  · 투표 뒤에는 '다음 코너 · 03 첫인상 vs 현인상' 풀폭 버튼이 열립니다.
   *  · 데이터는 /api/cheer?book=1&lite=poll (이번 주 표 집계만 — 목록 조회 없음). */
  function bkLoadPoll(force) {
    var who = FC.player || 'doran';
    if (BK.pollLoading) return;
    if (!force && BK.pollLoaded && BK.pollKey === who) { mkRenderFlow(); return; }
    if (typeof canUseApi === 'function' && !canUseApi()) { mkRenderFlow(); return; }
    BK.pollLoading = true;
    var seq = ++BK.pollSeq;
    fcFetch(fcQuery('?book=1&lite=poll&player=' + encodeURIComponent(who)))
      .then(function (d) {
        if (seq !== BK.pollSeq) return;
        BK.pollLoading = false;
        if (!d || !d.ok) { mkRenderFlow(); return; }
        BK.poll = d.poll || BK.poll;
        BK.pollKey = who;
        BK.pollLoaded = true;
        bkRenderPoll();
        mkRenderFlow();
      })
      .catch(function () {
        if (seq !== BK.pollSeq) return;
        BK.pollLoading = false;
        mkRenderFlow();
      });
  }

  function mkRenderFlow() {
    var keys = bkPollKeys();
    var labels = bkPollLabels(keys);
    var poll = BK.poll || {};
    var counts = poll.counts || [0, 0, 0, 0];
    var sum = counts.reduce(function (a, b) { return a + (Number(b) || 0); }, 0);
    var mine = Number(poll.mine) || 0;
    var total = Number(poll.total) || 0;

    /* ① 상단 참여 배너 — v3.65.1 에 바를 걷어냈습니다(요소가 없으면 그냥 건너뜀) */
    var sub = $('#mkJoinSub');
    if (sub) sub.textContent = total > 0 ? T('mk.joinSub', { n: fcNum(total) }) : T('mk.joinSubNone');

    /* ② 앙케이트 카드 */
    var q = $('#fpQ');
    if (q) q.textContent = T(keys.q, bkPollVars());
    var host = $('#fpOpts');
    if (host) {
      host.innerHTML = keys.o.map(function (k, i) {
        var n = Number(counts[i]) || 0;
        var on = mine === i + 1;
        var pct = sum > 0 ? (n / sum) * 100 : 0;
        return '<button class="fp-opt' + (on ? ' is-on' : '') + '" type="button" role="radio" aria-checked="' + (on ? 'true' : 'false') + '" data-fp-opt="' + (i + 1) + '">' +
          '<span class="fo-bar" style="width:' + pct.toFixed(1) + '%" aria-hidden="true"></span>' +
          '<span class="fo-t">' + (on ? '<i aria-hidden="true">✓</i> ' : '') + esc(labels[i]) + '</span>' +
          '<span class="fo-n">' + fcNum(n) + '</span></button>';
      }).join('');
    }
    var done = $('#fpDone');
    if (done) {
      done.hidden = !mine;
      done.textContent = mine ? T('bk.pollDone') : '';
    }
    var tot = $('#fpTotal');
    if (tot) tot.textContent = T('bk.pollTotal', { n: fcNum(total) });
    var more = $('#fpMore');
    if (more) more.hidden = !!mine;
    /* ③ 투표 직후 다음 코너(03 첫인상 vs 현인상) 풀폭 CTA */
    var next = $('#fpNext');
    if (next) {
      next.hidden = !mine;
      var tx = $('#fpNextTx');
      if (tx) tx.textContent = T('mk.next', { name: T('bk.fiTitle') });
    }
  }

  /* 메시지북 탭의 그 코너를 열고 그 자리로 이동합니다. */
  function mkOpenCorner(corner) {
    if (!corner || corner === 'tmi' || !BK_SEC_EL[corner]) return;
    fcSetView('book');
    BK.open = corner;
    bkRenderCorners();
    setTimeout(function () {
      var sec = $(BK_SEC_EL[corner]);
      if (!sec || !sec.scrollIntoView) return;
      try { sec.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { sec.scrollIntoView(); }
    }, 140);
  }

  /* ---------- 03 첫인상 vs 현인상 (v3.51.0) ----------
   *  "처음 봤을 땐 ___ → 지금은 ___" 한 쌍(각 40자). 서버 book=1 응답에 최근 20쌍이 함께 오고,
   *  선수 칩은 앱에서 거릅니다(전체 = 다섯 명 합친 최신순). 하트는 기기 1쌍 1번. */
  var BK_FI_ACC = { doran: '#F3C97B', kanavi: '#C6E7F2', showmaker: '#C9ADFF', smash: '#FF8F72', delight: '#FFB565' };

  function bkFiMine() { return Array.isArray(BK.fiMine) ? BK.fiMine : []; }
  function bkFiFiltered() {
    var tab = BK.fiTab || 'all';
    return BK.fi.filter(function (it) { return tab === 'all' || it.player === tab; });
  }
  function bkFiChips(which) {
    var host = $('#bkFi' + (which === 'after' ? 'After' : 'Before') + 'Chips');
    if (!host) return;
    var base = which === 'after' ? 4 : 1;
    host.setAttribute('data-fi', which);
    var html = [];
    for (var i = 0; i < 3; i++) {
      var label = T('bk.fiQ' + (base + i));
      html.push('<button type="button" data-fi-chip="' + which + '" data-fi-label="' + esc(label) + '">' + esc(label) + '</button>');
    }
    host.innerHTML = html.join('');
  }
  function bkFiCount(which) {
    var inp = $('#bkFi' + (which === 'after' ? 'After' : 'Before'));
    var el = $('#bkFi' + (which === 'after' ? 'After' : 'Before') + 'Cnt');
    if (!inp || !el) return 0;
    var n = fcLen(inp.value || '');
    el.textContent = n + ' / ' + BK_FI_MAX;
    el.classList.toggle('is-over', n > BK_FI_MAX);
    return n;
  }
  function bkFiSyncSend() {
    var b = $('#bkFiSend');
    if (!b) return;
    var before = $('#bkFiBefore');
    var after = $('#bkFiAfter');
    var ok = String((before && before.value) || '').trim() && String((after && after.value) || '').trim()
      && fcLen(before.value || '') <= BK_FI_MAX && fcLen(after.value || '') <= BK_FI_MAX;
    b.disabled = BK.fiSending || !ok;
  }
  /* ---------- v3.63.4 메시지북 카드 자동번역 ----------
   * 일반 응원 카드와 같은 파이프라인(/api/cheer?tr=1 · 언어별 캐시 · 자동번역 ON일 때만)을
   * '처음 봤을 때'·'지금은' 두 칸에도 그대로 씁니다. 번역이 오면 그 칸만 다시 그리고,
   * 원문은 작은 줄로 함께 남겨 팬이 쓴 말을 지우지 않습니다. */
  function bkFiTextLang(it, text) {
    return fcLangGuess(text) || it.lang || '';
  }
  function bkFiTrNeeded(it, text) {
    if (!text) return false;
    var actual = bkFiTextLang(it, text);
    return !!actual && actual !== lang();
  }
  /* v3.67.47 — 카드별 🌐 번역 보기/접기(기본: 자동번역 ON 이고 빼기로 고른 언어가 아니면 펼침) */
  function bkFiSkipped(it) {
    var a = bkFiTextLang(it, it.before || '');
    var b = bkFiTextLang(it, it.after || '');
    return (!!a && TR.skip.indexOf(a) > -1) || (!!b && TR.skip.indexOf(b) > -1);
  }
  function bkFiNeeded(it) { return bkFiTrNeeded(it, it.before) || bkFiTrNeeded(it, it.after); }
  function bkFiOpenOf(it) {
    var v = BK.fiOpen[it.id];
    return v !== undefined ? v !== false : (TR.on && !bkFiSkipped(it));
  }
  function bkFiToggleTr(id) {
    var it = BK.fi.filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    BK.fiOpen[id] = !bkFiOpenOf(it);
    bkRenderFirstImp();
  }
  function bkFiTrGet(it, field, text) {
    var hit = BK.fiTr[it.id + ':' + field];
    if (hit && hit.to === lang() && hit.state === 'ok' && hit.text && hit.text !== text) return hit.text;
    return '';
  }
  function bkFiTrFetch(it) {
    var fields = [['before', it.before], ['after', it.after]];
    var to = lang();
    fields.forEach(function (f) {
      var key = it.id + ':' + f[0];
      var text = String(f[1] || '');
      if (!text || !bkFiTrNeeded(it, text)) return;
      var hit = BK.fiTr[key];
      if (hit && (hit.to === to || hit.state === 'loading')) return;
      /* v3.67.47 — 기기 번역 캐시(24시간) 재사용 */
      var cached = trcGet(text, to);
      if (cached) { BK.fiTr[key] = { state: 'ok', to: to, text: cached, cached: true }; return; }
      BK.fiTr[key] = { state: 'loading', to: to, text: '' };
      fcFetch(trApiUrl(text, to, bkFiTextLang(it, text)))
        .then(function (d) {
          if (lang() !== to) return;
          if (d && d.ok && d.text) trcPut(text, to, d.text);
          BK.fiTr[key] = { state: d && d.ok ? 'ok' : 'fail', to: to, text: d && d.ok ? String(d.text || '') : '' };
          bkRenderFirstImp();
        })
        .catch(function () { BK.fiTr[key] = { state: 'fail', to: to, text: '' }; });
    });
  }
  function bkFiPaneHTML(it, field, text, tagKey, open) {
    var tr = open ? bkFiTrGet(it, field, text) : '';
    return '<div class="fi-pane ' + field + '"><i>' + esc(T(tagKey)) + '</i>' +
      (tr ? '<p>' + esc(tr) + '</p><em class="fi-orig">' + esc(text) + '</em>'
          : '<p>' + esc(text) + '</p>') + '</div>';
  }

  function bkRenderFirstImp() {
    var total = $('#bkFirstTotal');
    if (total) total.textContent = T('bk.fiCount', { n: fcNum(BK.fiTotal) });
    /* 선수 칩 — 전체 + 5인 (편수 함께) */
    var bar = $('#bkFiFilter');
    if (bar) {
      var tabs = [{ k: 'all', label: T('bk.fiAll'), n: BK.fiCounts && BK.fiCounts.all || 0 }];
      PLAYERS.forEach(function (p) {
        tabs.push({ k: p.key, label: pName(p), n: (BK.fiCounts && BK.fiCounts[p.key]) || 0 });
      });
      bar.innerHTML = tabs.map(function (t) {
        var on = (BK.fiTab || 'all') === t.k;
        return '<button class="fi-fc' + (on ? ' is-on' : '') + '" type="button" data-fi-tab="' + t.k + '" aria-pressed="' + on + '">' +
          esc(t.label) + '<span class="fc-n">' + fcNum(t.n) + '</span></button>';
      }).join('');
    }
    /* 카드 */
    var list = $('#bkFiList');
    var all = bkFiFiltered();
    if (list) {
      all.slice(0, BK.fiShow).forEach(function (it) {
        try { if (bkFiOpenOf(it)) bkFiTrFetch(it); } catch (e) {}
      });
      list.innerHTML = all.slice(0, BK.fiShow).map(function (it) {
        var nick = it.nick ? esc(it.nick) : esc(T('fc.anon'));
        var av = it.nick ? esc(Array.from(it.nick)[0] || '?') : '·';
        var p = player(it.player) || PLAYERS[0];
        var on = bkFiMine().indexOf(it.id) > -1;
        var h = Math.max(0, Number(it.hearts) || 0);
        /* v3.51.3 — 신고(일반 응원·노래 추천과 같은 팝업 · 같은 기기 1회) */
        var rep = fcReported(it.id);
        var fiNeed = bkFiNeeded(it);
        var fiOpen = bkFiOpenOf(it);
        var fiTrBtn = fiNeed
          ? '<button class="ft-tr' + (fiOpen ? ' is-on' : '') + '" type="button" data-fi-tr="' + esc(it.id) + '" aria-pressed="' + fiOpen + '" aria-label="' + esc(T(fiOpen ? 'fc.trHide' : 'fc.trShow')) + '">🌐</button>'
          : '';
        return '<li class="fi-card" style="--fi-acc:' + (BK_FI_ACC[it.player] || '') + '">' +
          '<div class="ft-top"><i aria-hidden="true">' + av + '</i><b>' + nick + '</b>' +
            '<span class="ft-pp">' + esc(pName(p)) + '</span>' +
            '<button class="ft-heart' + (on ? ' is-on' : '') + '" type="button" data-fi-heart="' + esc(it.id) + '" data-fi-player="' + esc(it.player) + '"' +
              ' aria-pressed="' + on + '" aria-label="' + esc(T('bk.fiHeartAria', { label: (it.before || '') + ' → ' + (it.after || ''), n: h })) + '">' +
              '<span aria-hidden="true">' + (on ? '♥' : '♡') + '</span>' + fcNum(h) + '</button>' +
            '<button class="ft-rep' + (rep ? ' is-on' : '') + '" type="button" data-fi-rep="' + esc(it.id) + '" data-fi-player="' + esc(it.player) + '"' +
              (rep ? ' disabled' : '') + ' aria-label="' + esc(T(rep ? 'bk.fiReported' : 'bk.fiReportAria')) + '">' +
              '<span aria-hidden="true">🚩</span></button>' + fiTrBtn + '</div>' +
          '<div class="fi-pair">' +
            bkFiPaneHTML(it, 'before', it.before, 'bk.fiBeforeTag', fiOpen) +
            '<span class="fi-parr" aria-hidden="true">→</span>' +
            bkFiPaneHTML(it, 'after', it.after, 'bk.fiAfterTag', fiOpen) +
          '</div></li>';
      }).join('');
    }
    var empty = $('#bkFiEmpty');
    if (empty) { empty.hidden = !(BK.loaded && !all.length); empty.textContent = T('bk.fiEmpty'); }
    var more = $('#bkFiMore');
    if (more) {
      var rest = Math.max(0, all.length - BK.fiShow);
      more.hidden = rest <= 0;
      more.innerHTML = '<span>' + esc(T('bk.fiMore', { n: fcNum(rest) })) + '</span>' +
        '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 9.5 12 15.5 18 9.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }
    bkFiSyncSend();
  }

  function bkFiSetChip(which, label) {
    var inp = $('#bkFi' + (which === 'after' ? 'After' : 'Before'));
    if (!inp) return;
    inp.value = String(label).slice(0, BK_FI_MAX);
    bkFiCount(which);
    bkFiSyncSend();
  }

  function bkSendFirstImp() {
    if (BK.fiSending) return;
    var bIn = $('#bkFiBefore');
    var aIn = $('#bkFiAfter');
    var nk = $('#bkFiNick');
    var before = String((bIn && bIn.value) || '').trim();
    var after = String((aIn && aIn.value) || '').trim();
    var nick = String((nk && nk.value) || '').trim();
    if (!before) { if (bIn) bIn.focus(); return; }
    if (!after) { if (aIn) aIn.focus(); return; }
    if (fcLen(before) > BK_FI_MAX || fcLen(after) > BK_FI_MAX) { bkFiNote(T('fc.errLength'), true); return; }
    BK.fiSending = true;
    bkFiSyncSend();
    bkFiNote('');
    fcPost({ action: 'firstimp', player: FC.player, nick: nick, before: before, after: after, lang: lang() })
      .then(function (d) {
        BK.fiSending = false;
        if (!d || !d.ok) {
          bkFiNote(d && d.error ? fcErrText(d.error) : T('fc.errSend'), true);
          bkFiSyncSend();
          return;
        }
        if (bIn) bIn.value = '';
        if (aIn) aIn.value = '';
        bkFiCount('before'); bkFiCount('after');
        BK.fi.unshift(d.item);
        BK.fiTotal = Number(d.firstImpTotal) || BK.fiTotal + 1;
        BK.fiCounts = BK.fiCounts || {};
        BK.fiCounts.all = (Number(BK.fiCounts.all) || 0) + 1;
        BK.fiCounts[d.item.player] = (Number(BK.fiCounts[d.item.player]) || 0) + 1;
        BK.fiTab = 'all'; BK.fiShow = Math.max(4, BK.fiShow);
        bkRenderFirstImp();
        bkFiNote(T('bk.fiDone'));
        setTimeout(function () { bkFiNote(''); }, 5000);
      })
      .catch(function () {
        BK.fiSending = false;
        bkFiNote(T('fc.errSend'), true);
        bkFiSyncSend();
      });
  }

  function bkFiNote(text, err) {
    var m = $('#bkFiMsg');
    if (!m) return;
    m.hidden = !text;
    m.textContent = text || '';
    m.classList.toggle('is-err', !!err);
  }

  function bkFiHeart(playerKey, id) {
    if (!id) return;
    fcPost({ action: 'fiheart', player: playerKey, id: id })
      .then(function (d) {
        if (!d || !d.ok) return;
        var mine = bkFiMine();
        var at = mine.indexOf(id);
        if (d.on && at < 0) mine.push(id);
        if (!d.on && at > -1) mine.splice(at, 1);
        BK.fiMine = mine;
        BK.fi.forEach(function (it) { if (it.id === id) it.hearts = Number(d.hearts) || 0; });
        bkRenderFirstImp();
      })
      .catch(function () {});
  }

  /* v3.51.3 — 03 카드 신고: 일반 응원·노래 추천과 같은 팝업(#fcReport)을 그대로 씽니다.
   *  서버는 player·id 로 어느 코너의 글인지 찾으므로 앱은 section 만 표시용으로 함께 기억합니다. */
  function bkFiOpenReport(playerKey, id) {
    if (!id || fcReported(id)) return;
    var it = BK.fi.filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    FC.report = {
      id: id,
      player: playerKey || it.player,
      section: 'firstimp',
      nick: it.nick || '',
      text: (it.before || '') + ' → ' + (it.after || ''),
      reason: '',
      detail: ''
    };
    var host = $('#fcReport');
    var target = $('#fcReportTarget');
    if (target) {
      target.innerHTML = '<b>' + esc(fcPlayerName(playerKey || it.player)) + '</b>' +
        '<span class="qt">' + esc(T('bk.fiTitle') + ' · ' + (it.before || '') + ' → ' + (it.after || '')) + '</span>';
    }
    var etc = $('#fcEtc');
    var etcText = $('#fcEtcText');
    if (etc) etc.hidden = true;
    if (etcText) etcText.value = '';
    var cnt = $('#fcEtcCount');
    if (cnt) cnt.textContent = '0 / 100';
    var msg = $('#fcReportMsg');
    if (msg) { msg.hidden = true; msg.textContent = ''; }
    $$('#fcReasons .reason').forEach(function (r) {
      r.classList.remove('on');
      r.setAttribute('aria-checked', 'false');
    });
    fcReportBtn();
    if (host) { host.classList.add('is-open'); host.setAttribute('aria-hidden', 'false'); }
    document.body.classList.add('fc-report-open');
  }

  /* =====================================================================
   * 04 팬들이 모으는 맛집 지도 (v3.52.0)
   *
   *  서버 book=1 응답의 map 을 그대로 그립니다 — 예시 카드(롤파크 3층 카페빌지워터) 1곳 +
   *  팬이 올린 카드. 선수와 상관없이 다섯 명의 책에서 같은 지도를 봅니다.
   *   · 구역 칩(전체 / 롤파크·종각 / 사옥·여의도 / 기타) · 미니 지도 핀(누르면 카드 강조)
   *   · 카드: 팬 추천 배지 · 추천 메뉴 3 · 한 줄 40자 · 네이버/카카오 지도 · 👍 가볼래요(기기 1회) · 🚩 신고
   *   · 등록 시트 6칸(이름·동네·메뉴·한 줄·선수 팬·닉네임) → 서버 1분 쿨다운 · 같은 이름 차단
   *  예시 카드의 '가볼래요'만 이 기기에 기억합니다(서버 카드가 아니라 신고·집계 대상이 아님).
   * ===================================================================== */
  var MP_AREAS = ['rollpark', 'office', 'etc'];
  var MP_AREA_KEY = { all: 'bk.mapAll', rollpark: 'bk.mapAreaRollpark', office: 'bk.mapAreaOffice', etc: 'bk.mapAreaEtc' };
  var MP_NAME_MAX = 40, MP_NOTE_MAX = 40, MP_MENU_MAX = 12, MP_MENU_N = 3;
  var MP_LIKE_KEY = 'dk.signal.map.like';
  var MP_PIN_POS = [[26, 22], [46, 40], [66, 20], [80, 56], [58, 64], [16, 56], [88, 34], [38, 78], [64, 82], [10, 36], [86, 74], [30, 54]];
  var MP = {
    items: [], counts: {}, total: 0, mine: [], area: 'all', show: 4,
    /* v3.67.47 — 04 맛집 지도 한 줄 평 자동번역 캐시 (id → {state,to,text,open,auto}) */
    tr: {},
    sending: false, msg: '', msgErr: false,
    form: { name: '', area: 'rollpark', menus: [], note: '', player: 'all', nick: '' }
  };

  function mpTake(d) {
    if (!d) return;
    MP.items = Array.isArray(d.items) ? d.items : [];
    MP.counts = d.counts || {};
    MP.total = Number(d.total) || MP.items.length;
    MP.mine = Array.isArray(d.mine) ? d.mine : [];
  }
  function mpAreaName(k) { return T(MP_AREA_KEY[k] || MP_AREA_KEY.etc); }
  function mpCount(k) { return Math.max(0, Number(MP.counts && MP.counts[k]) || 0); }
  function mpIsSeed(id) { return String(id || '').indexOf('seed-') === 0; }
  function mpLiked(id) {
    if (mpIsSeed(id)) return !!fcMap(MP_LIKE_KEY)[id];
    return (MP.mine || []).indexOf(id) > -1;
  }
  function mpFiltered() {
    return MP.items.filter(function (it) { return MP.area === 'all' || it.area === MP.area; });
  }
  function mpMsg(text, err) {
    MP.msg = text || '';
    MP.msgErr = !!err;
    var m = $('#mpMsg');
    if (!m) return;
    m.hidden = !MP.msg;
    m.textContent = MP.msg;
    m.classList.toggle('is-err', !!err);
  }

  function mpRenderAreas() {
    var host = $('#mpAreas');
    if (!host) return;
    var tabs = [{ k: 'all', label: T('bk.mapAll'), n: mpCount('all') }];
    MP_AREAS.forEach(function (k) { tabs.push({ k: k, label: mpAreaName(k), n: mpCount(k) }); });
    host.innerHTML = tabs.map(function (t) {
      var on = MP.area === t.k;
      return '<button class="mp-ac' + (on ? ' is-on' : '') + '" type="button" data-mp-area="' + t.k + '" aria-pressed="' + on + '">' +
        esc(t.label) + '<span class="mp-acn">' + fcNum(t.n) + '</span></button>';
    }).join('');
  }

  function mpRenderPins() {
    var host = $('#mpPins');
    if (!host) return;
    var list = mpFiltered().slice(0, MP_PIN_POS.length);
    host.innerHTML = list.map(function (it, i) {
      var pos = MP_PIN_POS[i] || [50, 50];
      return '<button class="mp-pin' + (it.seed ? ' is-seed' : '') + '" type="button" style="left:' + pos[0] + '%;top:' + pos[1] + '%" ' +
        'data-mp-pin="' + esc(it.id) + '" aria-label="' + esc(T('bk.mapPinAria', { name: it.name })) + '">' + (i + 1) + '</button>';
    }).join('');
  }

  /* ---------- v3.67.47 04 맛집 지도 한 줄 평 자동번역 ----------
   * 팬이 쓴 '한 줄 평'(note)이 내 UI 언어와 다른 언어면 응원 카드와 같은 번역 파이프라인
   * (/api/cheer?tr=1 · 언어별 캐시)으로 옮깁니다. 가게 이름·메뉴는 고유명사라 원문 그대로 두고
   * 한 줄 평만 번역해 원문 아래에 보여 줍니다. */
  function mpTrNeeded(it) {
    if (!it || it.seed || !String(it.note || '').trim()) return false;
    var actual = fcLangGuess(it.note) || '';
    return !!actual && actual !== lang();
  }
  function mpTrSkipped(it) {
    var actual = fcLangGuess(it && it.note || '') || '';
    return !!actual && TR.skip.indexOf(actual) > -1;
  }
  function mpTrOpenOf(it) {
    var tr = MP.tr[it.id];
    return tr && tr.open !== undefined ? tr.open !== false : (TR.on && !mpTrSkipped(it));
  }
  function mpTrFill(it) {
    if (!it || MP.tr[it.id] || !TR.on || !mpTrNeeded(it) || mpTrSkipped(it)) return false;
    var to = lang();
    var hit = trcGet(String(it.note || ''), to);
    if (!hit) return false;
    MP.tr[it.id] = { state: 'ok', text: hit, open: true, to: to, auto: true, cached: true };
    return true;
  }
  function mpFetchTr(it) {
    if (!mpTrNeeded(it)) return Promise.resolve();
    var id = it.id;
    var to = lang();
    var auto = TR.on && !mpTrSkipped(it);
    var src = String(it.note || '');
    var hitC = trcGet(src, to);
    if (hitC) {
      MP.tr[id] = { state: 'ok', text: hitC, open: true, to: to, auto: auto, cached: true };
      mpRenderList();
      return Promise.resolve();
    }
    MP.tr[id] = { state: 'loading', text: '', open: true, to: to, auto: auto };
    mpRenderList();
    return fcFetch(trApiUrl(src, to, fcLangGuess(src) || ''))
      .then(function (d) {
        if (lang() !== to) return;
        if (d && d.ok && d.text) trcPut(src, to, d.text);
        MP.tr[id] = { state: d && d.ok ? 'ok' : 'fail', text: d && d.ok ? d.text : '', open: true, to: to, auto: auto };
        mpRenderList();
      })
      .catch(function () {
        MP.tr[id] = { state: 'fail', text: '', open: true, to: to, auto: auto };
        mpRenderList();
      });
  }
  function mpAutoTr() {
    if (!TR.on) return;
    var all = mpFiltered().slice(0, MP.show);
    var queue = [];
    for (var i = 0; i < all.length && queue.length < 6; i++) {
      var it = all[i];
      if (mpTrNeeded(it) && !MP.tr[it.id] && !mpTrSkipped(it)) queue.push(it);
    }
    if (!queue.length) return;
    var k = 0;
    var pump = function () {
      if (k >= queue.length) return;
      var it = queue[k++];
      if (MP.tr[it.id]) { pump(); return; }
      mpFetchTr(it).then(pump, pump);
    };
    setTimeout(pump, 100);
  }
  function mpToggleTr(id) {
    var it = MP.items.filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    var cur = MP.tr[id];
    if (!cur || cur.state === 'fail') { mpFetchTr(it); return; }
    if (cur.state === 'loading') return;
    cur.open = cur.open === false;
    mpRenderList();
  }

  function mpCardHTML(it, i) {
    var liked = mpLiked(it.id);
    var hearts = Math.max(0, Number(it.hearts) || 0);
    if (it.seed && liked) hearts = Math.max(1, hearts);
    /* 예시 카드는 화면 언어로 메뉴·한 줄 평을 (가게 이름은 실제 상호 그대로) */
    var menuList = it.seed ? [T('bk.mapSeedMenu1'), T('bk.mapSeedMenu2')]
      : (Array.isArray(it.menus) ? it.menus : []).slice(0, MP_MENU_N);
    var menus = menuList.map(function (m) {
      return '<span class="mp-tag">' + esc(m) + '</span>';
    }).join('');
    var noteText = it.seed ? T('bk.mapSeedNote') : it.note;
    var mNeed = mpTrNeeded(it);
    var mtr = MP.tr[it.id];
    var mOpen = mpTrOpenOf(it);
    var noteBox = noteText ? '<p class="mp-note"><em>' + esc(T('bk.mapNoteTag')) + '</em>' + esc(noteText) + '</p>' : '';
    if (mNeed && mOpen && mtr && mtr.state === 'ok' && mtr.text) {
      noteBox += '<div class="tr-box is-auto mp-tr-box"><span class="tr-k">' + esc(T('fc.trLabel', { lang: fcLangLabel(lang()) })) +
        ' <em>· ' + esc(T('fc.trAuto')) + '</em></span><p class="tr-t">' + fcText(mtr.text) + '</p></div>';
    } else if (mNeed && mOpen && mtr && mtr.state === 'fail') {
      noteBox += '<p class="fc-msg is-err">' + esc(T('fc.trFail')) + '</p>';
    }
    var mTrBtn = mNeed
      ? '<button class="mp-tr-btn' + (mOpen && mtr && mtr.state === 'ok' ? ' is-on' : '') + '" type="button" data-mp-tr="' + esc(it.id) + '"' +
        (mtr && mtr.state === 'loading' ? ' disabled' : '') + '>🌐 ' + esc(mtr && mtr.state === 'loading' ? T('fc.trLoading') : (mOpen ? T('fc.trHide') : T('fc.trShow'))) + '</button>'
      : '';
    var pl = it.player && it.player !== 'all' ? player(it.player) : null;
    var fan = pl ? '<span class="mp-fan">' + esc(T('bk.mapFanOf', { name: pName(pl) })) + '</span>' : '';
    var where = it.seed ? esc(T('bk.mapSeedSpot')) : (it.spot ? esc(it.spot) : esc(mpAreaName(it.area)));
    var naver = 'https://map.naver.com/p/search/' + encodeURIComponent(it.name || '');
    var kakao = 'https://map.kakao.com/?q=' + encodeURIComponent(it.name || '');
    var rep = it.seed ? '<span class="mp-seed">' + esc(T('bk.mapSeed')) + '</span>'
      : (fcReported(it.id)
        ? '<span class="mp-rep is-on" aria-hidden="true" title="' + esc(T('bk.fiReported')) + '">🚩</span>'
        : '<button class="mp-rep" type="button" data-mp-rep="' + esc(it.id) + '" aria-label="' + esc(T('bk.mapReportAria', { name: it.name })) + '"><span aria-hidden="true">🚩</span></button>');
    return '<li class="mp-card' + (it.seed ? ' is-seed' : '') + '" id="mpc-' + esc(it.id) + '" data-mp-card="' + esc(it.id) + '">' +
      '<div class="mp-top"><span class="mp-num">' + (i + 1) + '</span><b>' + esc(it.name) + '</b>' +
        '<span class="mp-badge">' + esc(T('bk.mapFanPick')) + '</span>' + rep + '</div>' +
      '<div class="mp-meta">' + menus + '<span class="mp-where">' + where + '</span>' + fan + '</div>' +
      noteBox +
      '<div class="mp-acts">' +
        '<a class="mp-lnk" href="' + naver + '" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">📍</span> ' + esc(T('bk.mapOpenNaver')) + '</a>' +
        '<a class="mp-lnk" href="' + kakao + '" target="_blank" rel="noopener noreferrer">' + esc(T('bk.mapOpenKakao')) + '</a>' + mTrBtn +
        '<button class="mp-like' + (liked ? ' is-on' : '') + '" type="button" data-mp-like="' + esc(it.id) + '" aria-pressed="' + liked + '" aria-label="' + esc(T('bk.mapLikeAria', { n: hearts })) + '">' +
          '<span aria-hidden="true">👍</span> ' + esc(T('bk.mapLike')) + ' <b>' + fcNum(hearts) + '</b></button>' +
      '</div></li>';
  }

  function mpRenderList() {
    var host = $('#mpList');
    var all = mpFiltered();
    all.slice(0, MP.show).forEach(function (it) { try { mpTrFill(it); } catch (e) {} });
    if (host) host.innerHTML = all.slice(0, MP.show).map(mpCardHTML).join('');
    mpAutoTr();
    var empty = $('#mpEmpty');
    if (empty) { empty.hidden = !(BK.loaded && !all.length); empty.textContent = T('bk.mapEmpty'); }
    var more = $('#mpMore');
    if (more) {
      var rest = Math.max(0, all.length - MP.show);
      more.hidden = rest <= 0;
      more.innerHTML = '<span>' + esc(T('bk.more')) + ' (' + fcNum(rest) + ')</span>' +
        '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 9.5 12 15.5 18 9.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }
  }

  function mpRenderAll() {
    var total = $('#mpTotal');
    if (total) total.textContent = T('bk.mapTotal', { n: fcNum(MP.total) });
    mpRenderAreas();
    mpRenderPins();
    mpRenderList();
  }

  function mpSetArea(k) {
    MP.area = MP_AREAS.indexOf(k) > -1 ? k : 'all';
    MP.show = 4;
    mpRenderAreas();
    mpRenderPins();
    mpRenderList();
  }

  function mpFocus(id) {
    var el = document.getElementById('mpc-' + id);
    if (!el) return;
    try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
    el.classList.add('is-hit');
    setTimeout(function () { el.classList.remove('is-hit'); }, 2000);
  }

  function mpLike(id) {
    var it = MP.items.filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    /* 예시 카드는 서버에 없으니 이 기기에만 기억 */
    if (it.seed) {
      var m = fcMap(MP_LIKE_KEY);
      if (m[id]) delete m[id]; else m[id] = 1;
      store.set(MP_LIKE_KEY, JSON.stringify(m));
      mpRenderList();
      return;
    }
    fcPost({ action: 'mapheart', id: id })
      .then(function (d) {
        if (!d || !d.ok) return;
        if (d.on) { if (MP.mine.indexOf(id) < 0) MP.mine.push(id); }
        else {
          var at = MP.mine.indexOf(id);
          if (at > -1) MP.mine.splice(at, 1);
        }
        MP.items.forEach(function (x) { if (x.id === id) x.hearts = Number(d.hearts) || 0; });
        mpRenderList();
      })
      .catch(function () { mpMsg(T('fc.errSend'), true); });
  }

  /* 신고 — 일반 응원·03 첫인상과 같은 팝업을 그대로, 서버는 id 로 코너를 찾습니다. */
  function mpOpenReport(it) {
    if (!it || fcReported(it.id)) return;
    FC.report = {
      id: it.id,
      player: '',
      section: 'map',
      nick: it.nick || '',
      text: (it.name || '') + ' · ' + (it.note || ''),
      reason: '',
      detail: ''
    };
    var host = $('#fcReport');
    var target = $('#fcReportTarget');
    if (target) {
      target.innerHTML = '<b>' + esc(it.name || '') + '</b>' +
        '<span class="qt">' + esc(T('bk.mapTitle') + ' · ' + (it.note || '')) + '</span>';
    }
    var etc = $('#fcEtc');
    var etcText = $('#fcEtcText');
    if (etc) etc.hidden = true;
    if (etcText) etcText.value = '';
    var cnt = $('#fcEtcCount');
    if (cnt) cnt.textContent = '0 / 100';
    var msg = $('#fcReportMsg');
    if (msg) { msg.hidden = true; msg.textContent = ''; }
    $$('#fcReasons .reason').forEach(function (r) {
      r.classList.remove('on');
      r.setAttribute('aria-checked', 'false');
    });
    fcReportBtn();
    if (host) { host.classList.add('is-open'); host.setAttribute('aria-hidden', 'false'); }
    document.body.classList.add('fc-report-open');
  }

  /* ---------- 등록 시트 (6칸) ---------- */
  function mpSheetMsg(text, err) {
    var m = $('#mpFormMsg');
    if (!m) return;
    m.hidden = !text;
    m.textContent = text || '';
    m.classList.toggle('is-err', !!err);
  }
  function mpFormCounts() {
    var name = $('#mpName');
    var note = $('#mpNote');
    var nc = $('#mpNameCnt');
    var tc = $('#mpNoteCnt');
    if (nc && name) {
      var n1 = fcLen(name.value || '');
      nc.textContent = n1 + ' / ' + MP_NAME_MAX;
      nc.classList.toggle('is-over', n1 > MP_NAME_MAX);
    }
    if (tc && note) {
      var n2 = fcLen(note.value || '');
      tc.textContent = n2 + ' / ' + MP_NOTE_MAX;
      tc.classList.toggle('is-over', n2 > MP_NOTE_MAX);
    }
    var mc = $('#mpMenuCnt');
    if (mc) mc.textContent = MP.form.menus.length + ' / ' + MP_MENU_N;
  }
  function mpFormSync() {
    var host = $('#mpAreasF');
    if (host) {
      host.innerHTML = MP_AREAS.map(function (k) {
        var on = MP.form.area === k;
        return '<button class="mp-pick' + (on ? ' is-on' : '') + '" type="button" data-mp-farea="' + k + '" aria-pressed="' + on + '">' + esc(mpAreaName(k)) + '</button>';
      }).join('');
    }
    var pf = $('#mpPlayersF');
    if (pf) {
      var opts = [{ k: 'all', label: T('bk.mapPlayerAll') }].concat(PLAYERS.map(function (p) { return { k: p.key, label: pName(p) }; }));
      pf.innerHTML = opts.map(function (o) {
        var on = (MP.form.player || 'all') === o.k;
        return '<button class="mp-pick' + (on ? ' is-on' : '') + '" type="button" data-mp-fplayer="' + o.k + '" aria-pressed="' + on + '">' + esc(o.label) + '</button>';
      }).join('');
    }
    var menus = $('#mpMenus');
    if (menus) {
      menus.innerHTML = MP.form.menus.map(function (m, i) {
        return '<span class="mps-mtag">' + esc(m) + '<button type="button" data-mp-menu-del="' + i + '" aria-label="' + esc(T('bk.mapMenuDel', { name: m })) + '">✕</button></span>';
      }).join('');
    }
    mpFormCounts();
    var b = $('#mpSend');
    if (b) {
      var name = $('#mpName');
      var note = $('#mpNote');
      b.disabled = MP.sending || !String((name && name.value) || '').trim()
        || !String((note && note.value) || '').trim() || !MP.form.menus.length;
    }
  }
  function mpOpenSheet() {
    var host = $('#mpSheet');
    if (!host) return;
    mpSheetMsg('');
    var name = $('#mpName');
    var note = $('#mpNote');
    var nick = $('#mpNick');
    if (name) name.value = MP.form.name || '';
    if (note) note.value = MP.form.note || '';
    if (nick) nick.value = MP.form.nick || '';
    var mi = $('#mpMenuIn');
    if (mi) mi.value = '';
    mpFormSync();
    host.classList.add('is-open');
    host.setAttribute('aria-hidden', 'false');
    document.body.classList.add('mp-sheet-open');
    setTimeout(function () { try { if (name) name.focus({ preventScroll: true }); } catch (e) {} }, 240);
  }
  function mpCloseSheet() {
    var host = $('#mpSheet');
    if (!host) return;
    host.classList.remove('is-open');
    host.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('mp-sheet-open');
  }
  function mpAddMenu() {
    var inp = $('#mpMenuIn');
    var v = String((inp && inp.value) || '').trim();
    if (!v) { if (inp) inp.focus(); return; }
    if (MP.form.menus.length >= MP_MENU_N) { mpSheetMsg(T('bk.mapMenuFull'), true); return; }
    if (fcLen(v) > MP_MENU_MAX) { mpSheetMsg(T('fc.errLength'), true); return; }
    if (MP.form.menus.some(function (m) { return m.toLowerCase() === v.toLowerCase(); })) { if (inp) inp.value = ''; return; }
    MP.form.menus.push(v);
    if (inp) inp.value = '';
    mpSheetMsg('');
    mpFormSync();
  }
  function mpDelMenu(i) {
    MP.form.menus.splice(i, 1);
    mpFormSync();
  }
  function mpCheckMap() {
    var name = $('#mpName');
    var v = String((name && name.value) || '').trim();
    if (!v) { if (name) name.focus(); return; }
    var url = 'https://map.naver.com/p/search/' + encodeURIComponent(v);
    try { window.open(url, '_blank', 'noopener'); } catch (e) { location.href = url; }
  }
  function mpSend() {
    if (MP.sending) return;
    var name = $('#mpName');
    var note = $('#mpNote');
    var nick = $('#mpNick');
    var nv = String((name && name.value) || '').trim();
    var tv = String((note && note.value) || '').trim();
    var kv = String((nick && nick.value) || '').trim();
    if (!nv) { if (name) name.focus(); return; }
    if (fcLen(nv) > MP_NAME_MAX || fcLen(tv) > MP_NOTE_MAX) { mpSheetMsg(T('fc.errLength'), true); return; }
    if (!MP.form.menus.length) { mpSheetMsg(T('bk.mapNeedMenu'), true); return; }
    if (!tv) { if (note) note.focus(); return; }
    MP.sending = true;
    mpFormSync();
    mpSheetMsg('');
    fcPost({
      action: 'map', name: nv, area: MP.form.area, menus: MP.form.menus,
      note: tv, player: MP.form.player || 'all', nick: kv, lang: lang()
    })
      .then(function (d) {
        MP.sending = false;
        if (!d || !d.ok) {
          var code = d && d.error ? d.error : 'send';
          mpSheetMsg(code === 'dup_name' ? T('bk.mapDup') : (code === 'name' ? T('bk.mapNeedName') : (d && d.error ? fcErrText(d.error) : T('fc.errSend'))), true);
          mpFormSync();
          return;
        }
        if (d.map) mpTake(d.map);
        MP.area = 'all';
        MP.show = Math.max(4, MP.show);
        MP.form = { name: '', area: MP.form.area, menus: [], note: '', player: MP.form.player || 'all', nick: '' };
        mpCloseSheet();
        mpRenderAll();
        mpMsg(T('bk.mapDone'));
        setTimeout(function () { if (MP.msg) mpMsg(''); }, 5000);
        if (d.item && d.item.id) setTimeout(function () { mpFocus(d.item.id); }, 120);
      })
      .catch(function () {
        MP.sending = false;
        mpSheetMsg(T('fc.errSend'), true);
        mpFormSync();
      });
  }

  function bkRenderAll() {
    bkRenderCover();
    bkRenderCorners();
    bkRenderStories();
    bkRenderPoll();
    bkFiChips('before');
    bkFiChips('after');
    bkFiCount('before');
    bkFiCount('after');
    bkRenderFirstImp();
    mpRenderAll();
    bkCount();
    fcRenderTabCounts();
  }

  /* ---------- 01 입덕 계기 남기기 ---------- */
  function bkSend() {
    if (BK.sending) return;
    var t = $('#bkText');
    var nk = $('#bkNick');
    var text = (t ? t.value : '').trim();
    var nick = (nk ? nk.value : '').trim();
    if (!text) { if (t) t.focus(); return; }
    if (fcLen(text) > BK_TEXT_MAX) { bkNote(T('fc.errLength'), true); return; }
    BK.sending = true;
    bkCount();
    bkNote('');
    fcPost({ action: 'story', player: FC.player, nick: nick, text: text, lang: lang() })
      .then(function (d) {
        BK.sending = false;
        if (!d || !d.ok) {
          bkNote(d && d.error ? fcErrText(d.error) : T('fc.errSend'), true);
          bkCount();
          return;
        }
        if (t) t.value = '';
        BK.stories.unshift(d.item);
        BK.storyTotal = Number(d.storyTotal) || BK.storyTotal + 1;
        /* v3.62.0 — 칭호 카운터 (메시지북 5권 · 장문 편지) */
        try {
          if (window.DKT) {
            var bkLen = String((d.item && d.item.text) || '').length;
            DKT.track('book.posts', 1);
            DKT.track('book.p.' + FC.player, 1);
            if (bkLen >= 100) DKT.setOnce('book.long');
            var all5 = ['doran', 'kanavi', 'showmaker', 'smash', 'delight'].every(function (k) { return Number(DKT.counters()['book.p.' + k] || 0) > 0; });
            if (all5) DKT.setOnce('book.all5');
          }
        } catch (e) {}
        bkRenderStories();
        bkCount();
        bkNote(T('bk.storyDone'));
        setTimeout(function () { bkNote(''); }, 5000);
      })
      .catch(function () {
        BK.sending = false;
        bkNote(T('fc.errSend'), true);
        bkCount();
      });
  }

  /* ---------- 02 이번 주 팬 앙케이트 (선수마다 따로 집계 · 1주 1표) ---------- */
  function bkVote(chip) {
    if (BK.voting) return;
    if (Number(chip) === Number(BK.poll && BK.poll.mine)) return;   /* 이 선수에게 고른 답을 다시 누르면 그대로 */
    BK.voting = true;
    var who = FC.player;
    BK.player = who;
    fcPost({ action: 'bpoll', player: who, chip: Number(chip) })
      .then(function (d) {
        BK.voting = false;
        /* 표를 보내는 사이 다른 선수로 바뀌면 이 응답(그 선수 집계)은 버립니다. */
        if (who !== FC.player) return;
        if (!d || !d.ok) { bkNote(d && d.error ? fcErrText(d.error) : T('fc.errSend'), true); return; }
        BK.poll = d.poll || BK.poll;
        bkRenderPoll();
        /* v3.61.0 — 응원·질문 화면의 앙케이트 카드도 같이 갱신(다음 코너 CTA가 열립니다) */
        mkRenderFlow();
      })
      .catch(function () {
        BK.voting = false;
        if (who !== FC.player) return;
        bkNote(T('fc.errSend'), true);
      });
  }

  /* 선수 칩을 바꾸면 지금 보고 있는 칸 + 다른 칸의 다음 로드가 같은 선수를 따르게 */
  function facadeSelectPlayerForAll() {
    fcRenderPicks();
    /* v3.54.0 — 배너가 세 탭 공통 선수 선택이라, 선수를 바꾸면 테마 원화·색·부제도 바로 다시 그립니다. */
    bkRenderCover();
    /* 다른 선수로 바뀌면 앞 선수의 미리듣기는 멈춥니다(곡 목록도 새로 받음) */
    if (PL.playing || PL.cur > -1) { plPause(); PL.cur = -1; }
    if (FC.view === 'cheer') { fcSyncForm(); fcLoad(true); }
    if (FC.view === 'playlist') { PL.loaded = false; plLoad(true); }
    if (FC.view === 'book') { BK.loaded = false; bkLoad(true); }
    fcRenderTabCounts();
  }

  /* ---------- 3칸 배지 (이 선수에게 온 공개 글 수) ---------- */
  function fcRenderTabCounts() {
    var el = $('#fcTabCheerN');
    var n1 = FC.counts && FC.counts.players ? Number(FC.counts.players[FC.player]) || 0 : 0;
    if (el) el.textContent = fcNum(n1);
    var el2 = $('#fcTabPlN');
    var n2 = FC.counts && FC.counts.songByPlayer ? Number(FC.counts.songByPlayer[FC.player]) || 0
      : Number(PL.total) || 0;
    if (el2) el2.textContent = fcNum(n2);
    /* v3.67.0 — 📋 자유게시판 배지 = 이 게시판에 공개된 글 수(선수와 무관한 전체 수) */
    var el3 = $('#bdTabN');
    if (el3) el3.textContent = fcNum(Number(BD.counts && BD.counts.all) || 0);
    /* v3.50.0 — 메시지북 탭 배지는 없앴습니다(책에 담길 한마디 섹션 제거 · 응원 칸 숫자와 중복) */
  }

  /* ---------- 이벤트 ---------- */
  document.addEventListener('click', function (e) {
    var v = e.target.closest('[data-fc-view]');
    if (v) { fcSetView(v.getAttribute('data-fc-view')); return; }

    /* ---------- v3.67.0 📋 자유게시판 ---------- */
    if (e.target.closest('#bdWrite')) { bdOpenSheet(); return; }
    if (e.target.closest('#bdMore')) { bdLoad(false); return; }
    var bdCat = e.target.closest('[data-bd-cat]');
    if (bdCat) {
      var c = bdCat.getAttribute('data-bd-cat');
      if (c && c !== BD.cat) { BD.cat = c; BD.loaded = false; bdLoad(true); }
      return;
    }
    var bdOpen = e.target.closest('[data-bd-open]');
    if (bdOpen) { bdToggle(bdOpen.getAttribute('data-bd-open')); return; }
    var bdH = e.target.closest('[data-bd-heart]');
    if (bdH) { bdHeart(bdH.getAttribute('data-bd-heart'), bdH); return; }
    var bdTr = e.target.closest('[data-bd-tr]');
    if (bdTr) {
      var tid = bdTr.getAttribute('data-bd-tr');
      var tit = BD.items.filter(function (x) { return x.id === tid; })[0];
      if (tit) {
        var cur = BD.tr[tid];
        if (!cur || cur.state === 'fail') bdFetchTr(tit);
        else if (cur.state !== 'loading') { cur.open = cur.open === false; bdRender(); }
      }
      return;
    }
    var bdRep = e.target.closest('[data-bd-report]');
    if (bdRep) { bdOpenReport(bdRep.getAttribute('data-bd-report')); return; }
    var bdAskDel = e.target.closest('[data-bd-del-ask]');
    if (bdAskDel) { BD.delAsk = bdAskDel.getAttribute('data-bd-del-ask'); bdRender(); return; }
    var bdCancelDel = e.target.closest('[data-bd-del-cancel]');
    if (bdCancelDel) { BD.delAsk = ''; bdRender(); return; }
    var bdDoDel = e.target.closest('[data-bd-del]');
    if (bdDoDel) { bdDelete(bdDoDel.getAttribute('data-bd-del')); return; }
    var bdCmtSend = e.target.closest('[data-bd-cmt-send]');
    if (bdCmtSend) { bdSendComment(bdCmtSend.getAttribute('data-bd-cmt-send')); return; }
    /* 글쓰기 시트 */
    if (e.target.closest('#bdSheetX') || e.target.closest('#bdSheetBd')) { bdCloseSheet(); return; }
    var bdSCat = e.target.closest('[data-bd-scat]');
    if (bdSCat) { BD.draft.cat = bdSCat.getAttribute('data-bd-scat'); bdSheetSync(); return; }
    if (e.target.closest('#bdAttach')) { BD.recBox = !BD.recBox; bdSheetSync(); return; }
    var bdRec = e.target.closest('[data-bd-rec]');
    if (bdRec) {
      var mine = bdMyRecords();
      var pick = mine[Number(bdRec.getAttribute('data-bd-rec')) || 0];
      if (pick) {
        var same = BD.draft.rec && bdRecKey(BD.draft.rec) === bdRecKey(pick);
        BD.draft.rec = same ? null : { game: pick.game, mode: pick.mode, sec: pick.sec, rank: pick.rank || 0 };
      }
      bdSheetSync();
      return;
    }
    if (e.target.closest('#bdNickLine')) {
      BD.nickOpen = !BD.nickOpen;
      bdSheetSync();
      if (BD.nickOpen) { var bn = $('#bdNick'); if (bn) { try { bn.focus(); } catch (err) {} } }
      return;
    }
    if (e.target.closest('#bdSend')) { bdSend(); return; }

    /* ---------- v3.46.0 ② 플레이리스트 ---------- */
    /* v3.49.0 — 유튜브·가사는 앱 안 팝업으로 */
    var plmYt = e.target.closest('[data-pl-yt]');
    if (plmYt) { plmOpen('yt', Number(plmYt.getAttribute('data-pl-yt'))); return; }
    var plmLyr = e.target.closest('[data-pl-lyr]');
    if (plmLyr) { plmOpen('lyr', Number(plmLyr.getAttribute('data-pl-lyr'))); return; }
    if (e.target.closest('#plmTrBtn')) { plmTrToggle(); return; }
    if (e.target.closest('#plmClose') || e.target.closest('#plVeil')) { plmClose(); return; }
    if (e.target.closest('#plSend')) { plSend(); return; }
    if (e.target.closest('#plMore')) { plLoad(false); return; }
    var plPlayBtn = e.target.closest('[data-pl-play]');
    if (plPlayBtn) {
      var pi = Number(plPlayBtn.getAttribute('data-pl-play'));
      if (pi === PL.cur && PL.playing) plPause(); else plPlay(pi);
      return;
    }
    if (e.target.closest('[data-pl-toggle]')) { plToggle(); return; }
    var plStepBtn = e.target.closest('[data-pl-step]');
    if (plStepBtn) { plStep(Number(plStepBtn.getAttribute('data-pl-step')) || 1); return; }
    if (e.target.closest('[data-pl-cont]')) {
      PL.cont = !PL.cont;
      plRenderHero();
      return;
    }

    /* ---------- v3.46.0 ③ 메시지북 ---------- */
    var bkPick = e.target.closest('[data-bk-player]');
    if (bkPick) {
      var bkey = bkPick.getAttribute('data-bk-player');
      if (bkey && bkey !== FC.player) {
        FC.player = bkey;
        FC.loaded = false;
        FC.tr = {};
        fcResetForPlayer();
        facadeSelectPlayerForAll();
      }
      return;
    }
    var bkGo = e.target.closest('[data-bk-go]');
    if (bkGo) { bkSetOpen(bkGo.getAttribute('data-bk-go'), true); return; }
    var bkFold = e.target.closest('[data-bk-fold]');
    if (bkFold) { bkSetOpen(bkFold.getAttribute('data-bk-fold'), false); return; }
    if (e.target.closest('#bkView')) { bkOpenView(); return; }
    if (e.target.closest('#bkViewClose') || e.target.closest('#bkViewVeil')) { bkCloseView(); return; }
    if (e.target.closest('#bkSend')) { bkSend(); return; }
    if (e.target.closest('#bkStoryMore')) { BK.showStory += 10; bkRenderStories(); return; }
    /* v3.67.47 — 01 입덕 계기 🌐 번역 보기/접기 */
    var bkStoryTrBtn = e.target.closest('[data-bk-story-tr]');
    if (bkStoryTrBtn) { bkStoryToggleTr(bkStoryTrBtn.getAttribute('data-bk-story-tr')); return; }
    var bkOpt = e.target.closest('[data-bk-opt]');
    if (bkOpt) { bkVote(Number(bkOpt.getAttribute('data-bk-opt')) || 0); return; }

    /* ---------- v3.61.0 📖 응원·질문 → 메시지북 참여 동선 ---------- */
    var mkGo = e.target.closest('[data-mk-corner]');
    if (mkGo) { mkOpenCorner(mkGo.getAttribute('data-mk-corner')); return; }
    var fpOpt = e.target.closest('[data-fp-opt]');
    if (fpOpt) { bkVote(Number(fpOpt.getAttribute('data-fp-opt')) || 0); return; }

    /* ---------- v3.51.0 ③ 첫인상 vs 현인상 ---------- */
    var fiChip = e.target.closest('[data-fi-chip]');
    if (fiChip) {
      bkFiSetChip(fiChip.getAttribute('data-fi-chip'), fiChip.getAttribute('data-fi-label'));
      return;
    }
    var fiTab = e.target.closest('[data-fi-tab]');
    if (fiTab) {
      BK.fiTab = fiTab.getAttribute('data-fi-tab') || 'all';
      BK.fiShow = 4;
      bkRenderFirstImp();
      return;
    }
    var fiHeart = e.target.closest('[data-fi-heart]');
    if (fiHeart) {
      bkFiHeart(fiHeart.getAttribute('data-fi-player'), fiHeart.getAttribute('data-fi-heart'));
      return;
    }
    /* v3.67.47 — 03 첫인상 vs 현인상 🌐 번역 보기/접기 */
    var fiTrBtn = e.target.closest('[data-fi-tr]');
    if (fiTrBtn) { bkFiToggleTr(fiTrBtn.getAttribute('data-fi-tr')); return; }
    var fiRep = e.target.closest('[data-fi-rep]');
    if (fiRep) {
      bkFiOpenReport(fiRep.getAttribute('data-fi-player'), fiRep.getAttribute('data-fi-rep'));
      return;
    }
    if (e.target.closest('#bkFiMore')) { BK.fiShow += 6; bkRenderFirstImp(); return; }
    if (e.target.closest('#bkFiSend')) { bkSendFirstImp(); return; }

    /* ---------- v3.52.0 ④ 팬들이 모으는 맛집 지도 ---------- */
    var mpArea = e.target.closest('[data-mp-area]');
    if (mpArea) { mpSetArea(mpArea.getAttribute('data-mp-area')); return; }
    var mpPin = e.target.closest('[data-mp-pin]');
    if (mpPin) { mpFocus(mpPin.getAttribute('data-mp-pin')); return; }
    var mpLikeBtn = e.target.closest('[data-mp-like]');
    if (mpLikeBtn) { mpLike(mpLikeBtn.getAttribute('data-mp-like')); return; }
    /* v3.67.47 — 04 맛집 지도 한 줄 평 🌐 번역 보기/접기 */
    var mpTrBtn = e.target.closest('[data-mp-tr]');
    if (mpTrBtn) { mpToggleTr(mpTrBtn.getAttribute('data-mp-tr')); return; }
    var mpRep = e.target.closest('[data-mp-rep]');
    if (mpRep) {
      var mpRepId = mpRep.getAttribute('data-mp-rep');
      var mpRepItem = MP.items.filter(function (x) { return x.id === mpRepId; })[0];
      if (mpRepItem) mpOpenReport(mpRepItem);
      return;
    }
    if (e.target.closest('#mpMore')) { MP.show += 6; mpRenderList(); return; }
    if (e.target.closest('#mpOpen')) { mpOpenSheet(); return; }
    if (e.target.closest('#mpSheetX') || e.target.closest('#mpSheetBd')) { mpCloseSheet(); return; }
    if (e.target.closest('#mpNameCheck')) { mpCheckMap(); return; }
    if (e.target.closest('#mpMenuAdd')) { mpAddMenu(); return; }
    var mpAreaPick = e.target.closest('[data-mp-farea]');
    if (mpAreaPick) { MP.form.area = mpAreaPick.getAttribute('data-mp-farea') || 'etc'; mpFormSync(); return; }
    var mpPlayerPick = e.target.closest('[data-mp-fplayer]');
    if (mpPlayerPick) { MP.form.player = mpPlayerPick.getAttribute('data-mp-fplayer') || 'all'; mpFormSync(); return; }
    var mpMenuDel = e.target.closest('[data-mp-menu-del]');
    if (mpMenuDel) { mpDelMenu(Number(mpMenuDel.getAttribute('data-mp-menu-del')) || 0); return; }
    if (e.target.closest('#mpSend')) { mpSend(); return; }

    var pick = e.target.closest('[data-fc-player]');
    if (pick) {
      var key = pick.getAttribute('data-fc-player');
      if (key && key !== FC.player) {
        FC.player = key;
        FC.loaded = false;
        FC.tr = {};
        fcResetForPlayer();      /* v3.33.0 — ⚡수·힌트 채움·안내 바·기념일 태그·동의 초기화 */
        /* v3.46.0 — 3칸 모두 같은 선수를 봅니다: 플레이리스트·메시지북도 함께 초기화 */
        fcSetView(FC.view);
        fcRenderPicks();
        if (FC.view === 'cheer') { fcSyncForm(); fcLoad(true); }
        if (FC.view === 'playlist') { PL.loaded = false; plLoad(true); }
        if (FC.view === 'book') { BK.loaded = false; bkLoad(true); }
      }
      return;
    }

    /* v3.41.0 모드 칩 — 💬 응원 ↔ 🎵 노래 추천(쓰던 글은 그대로) */
    var kindBtn = e.target.closest('[data-fc-kind]');
    if (kindBtn) {
      var k = kindBtn.getAttribute('data-fc-kind') === 'song' ? 'song' : 'cheer';
      if (k !== FC.kind) {
        FC.kind = k;
        FC.msg = '';
        FC.err = '';
        fcSyncForm();
        var tb = $('#fcText');
        if (tb) { try { tb.focus(); } catch (err) {} }
      }
      return;
    }

    /* v3.33.0 ⚡ 1초 응원 · 💬 힌트 칩 · 안내 바 · 익명/닉네임 한 줄 */
    var rx = e.target.closest('[data-fc-react]');
    if (rx) { fcReact(rx.getAttribute('data-fc-react')); return; }

    if (e.target.closest('#fcRxWrite')) {
      if (window.__fcSheetOpen) { window.__fcSheetOpen(FC.player, { chip: 0 }); return; }
      var w = $('#fcText');
      if (w) { try { w.focus(); w.setSelectionRange(w.value.length, w.value.length); } catch (err) {} }
      return;
    }

    /* v3.35.0 원탭 뒤 '한마디도 남길래요? ›' → 시트로 바로 쓰기 */
    if (e.target.closest('#fcQWrite')) {
      if (window.__fcSheetOpen) { window.__fcSheetOpen(FC.player, { chip: FC.chip || 0 }); return; }
      var ww = $('#fcText');
      if (ww) { try { ww.focus(); ww.setSelectionRange(ww.value.length, ww.value.length); } catch (err) {} }
      return;
    }

    var hint = e.target.closest('[data-fc-hint]');
    if (hint) { fcHint(Number(hint.getAttribute('data-fc-hint')) || 1); return; }

    /* 내 글 사후 철회 — 메시지북 제외/다시 포함 · 삭제(2단 확인) */
    var mineBtn = e.target.closest('[data-fc-mine]');
    if (mineBtn) {
      var mit = FC.items.filter(function (x) { return x.id === mineBtn.getAttribute('data-fc-mine'); })[0];
      if (mit) fcMineExclude(mit, mineBtn);
      return;
    }
    var askDel = e.target.closest('[data-fc-mine-ask]');
    if (askDel) { FC.delAsk = askDel.getAttribute('data-fc-mine-ask'); fcRenderList(); return; }
    var cancelDel = e.target.closest('[data-fc-mine-cancel]');
    if (cancelDel) { FC.delAsk = ''; fcRenderList(); return; }
    var doDel = e.target.closest('[data-fc-mine-del]');
    if (doDel) {
      var dit = FC.items.filter(function (x) { return x.id === doDel.getAttribute('data-fc-mine-del'); })[0];
      if (dit) fcMineDelete(dit);
      return;
    }

    /* v3.42.0 ① 홈 응원 카드 5인 칩 — 카드 안에서만 선수 전환(MY PICK 유지) */
    var bpick = e.target.closest('[data-cheer-pick]');
    if (bpick) { chbPick(bpick.getAttribute('data-cheer-pick')); return; }
    /* 홈 배너의 질문 칩 → 탭 이동 없이 원탭 참여 */
    var bq = e.target.closest('[data-cheer-qchip]');
    if (bq) {
      chbVote(bq.getAttribute('data-cheer-player'), Number(bq.getAttribute('data-cheer-qchip')) || 0);
      return;
    }
    /* 홈 배너 '응원 남기기 ›' · '답변하러 가기 ›' → 탭 이동 없이 바텀시트 */
    var bsheet = e.target.closest('[data-cheer-sheet]');
    if (bsheet) {
      if (window.__fcSheetOpen) window.__fcSheetOpen(bsheet.getAttribute('data-cheer-sheet'), { chip: Number(bsheet.getAttribute('data-cheer-chip')) || 0 });
      return;
    }

    if (e.target.closest('#fcNoticeX')) { FC.notice = null; fcRenderNotice(); return; }

    if (e.target.closest('#fcNickLine')) {
      FC.nickOpen = !FC.nickOpen;
      fcRenderNick();
      if (FC.nickOpen) { var ni = $('#fcNick'); if (ni) { try { ni.focus(); } catch (err) {} } }
      return;
    }

    /* 홈 MY PICK 아래 응원 배너 → 그 선수 FAN CHEER 로 바로 */
    var chOpen = e.target.closest('[data-cheer-open]');
    if (chOpen) { fcJump(chOpen.getAttribute('data-cheer-open')); return; }

    /* v3.41.0 필터 변경 — 서버 기준 카운트로 다시 불러옵니다 */
    var filt = e.target.closest('[data-fc-filter]');
    if (filt) {
      var fv = filt.getAttribute('data-fc-filter');
      var f = (fv === 'song' || fv === 'q' || fv === 'cheer') ? fv : 'all';
      if (f !== FC.kindFilter) {
        FC.kindFilter = f;
        FC.items = [];
        FC.tr = {};
        FC.loaded = false;
        /* v3.67.38 — 🎧 플리 필터를 고르면 작성 모드도 🎵 노래 추천으로, 다른 필터면 응원으로 맞춰 줍니다 */
        var wantKind = f === 'song' ? 'song' : 'cheer';
        if (FC.kind !== wantKind) { FC.kind = wantKind; FC.msg = ''; FC.err = ''; }
        fcSyncForm();
        fcLoad(true);
      }
      return;
    }

    var sort = e.target.closest('[data-fc-sort]');
    if (sort) {
      var s = sort.getAttribute('data-fc-sort');
      if (s !== FC.sort) { FC.sort = s; FC.loaded = false; fcSyncForm(); fcLoad(true); }
      return;
    }

    var heart = e.target.closest('[data-fc-heart]');
    if (heart) { fcHeart(heart.getAttribute('data-fc-heart'), heart); return; }

    var tr = e.target.closest('[data-fc-tr]');
    if (tr) { fcTranslate(tr.getAttribute('data-fc-tr')); return; }
    /* v3.58.1 🌐 자동 번역 — 제목 옆 소형 알약으로 설정 시트 열기 · 시트 안 스위치·언어 칩 */
    if (e.target.closest('#tlPill')) { openTrSheet(); return; }
    if (e.target.closest('#trSheetClose') || e.target.closest('#trSheetOk') || e.target.closest('#trSheetVeil')) { closeTrSheet(); return; }
    if (e.target.closest('#tlAuto')) { TR.on = !TR.on; trChanged(); return; }
    if (e.target.closest('#tlOrig')) {
      if (!TR.on) return;
      TR.orig = !TR.orig;
      trChanged();
      return;
    }
    var tlChip = e.target.closest('[data-tl-lang]');
    if (tlChip) {
      var lc = tlChip.getAttribute('data-tl-lang');
      var xi = TR.skip.indexOf(lc);
      if (xi > -1) TR.skip.splice(xi, 1); else TR.skip.push(lc);
      trChanged();
      return;
    }

    var rep = e.target.closest('[data-fc-report]');
    if (rep) { fcOpenReport(rep.getAttribute('data-fc-report')); return; }

    var book = e.target.closest('[data-fc-book]');
    if (book) return;
    if (e.target.closest('#fcSend') || e.target.closest('#fcSongSend')) { fcSend(); return; }
    if (e.target.closest('#fcMore')) { fcLoad(false); return; }

    var reason = e.target.closest('[data-fc-reason]');
    if (reason) {
      FC.report.reason = reason.getAttribute('data-fc-reason');
      $$('#fcReasons .reason').forEach(function (r) {
        var on = r === reason;
        r.classList.toggle('on', on);
        r.setAttribute('aria-checked', String(on));
      });
      var etc = $('#fcEtc');
      if (etc) etc.hidden = FC.report.reason !== 'other';
      if (FC.report.reason === 'other') {
        var t = $('#fcEtcText');
        if (t) t.focus();
      } else {
        FC.report.detail = '';
      }
      fcReportBtn();
      return;
    }
    if (e.target.closest('#fcReportSend')) { fcSendReport(); return; }
    if (e.target.closest('[data-fc-close]')) { fcCloseReport(); return; }
  });

  document.addEventListener('input', function (e) {
    if (e.target.id === 'plSongArtist' || e.target.id === 'plSongTitle' || e.target.id === 'plReason') { plCount(); return; }
    /* v3.51.1 — 응원·질문 탭 노래 추천 3칸 */
    if (e.target.id === 'fcSongArtist' || e.target.id === 'fcSongTitle' || e.target.id === 'fcSongReason') { fcCount(); return; }
    if (e.target.id === 'bkText') { bkCount(); return; }
    if (e.target.id === 'bkFiBefore') { bkFiCount('before'); bkFiSyncSend(); return; }
    if (e.target.id === 'bkFiAfter') { bkFiCount('after'); bkFiSyncSend(); return; }
    /* v3.52.0 ④ 맛집 등록 시트 — 이름·한 줄 글자수와 보내기 가능 여부 */
    if (e.target.id === 'mpName' || e.target.id === 'mpNote') {
      if (e.target.id === 'mpName') MP.form.name = e.target.value;
      else MP.form.note = e.target.value;
      mpFormSync();
      return;
    }
    if (e.target.id === 'fcText') {
      FC.draft.text = e.target.value;
      /* v3.44.0 A안 — 1~3 칩으로 투표한 뒤 자유 응원 칸에 글을 쓰기 시작하면 질문 연결을 비웁니다.
       *  (기타(4)로 직접 쓴 글만 질문 배지 유지 → 아래는 4 일 때 손대지 않습니다.) */
      if (FC.chip >= 1 && FC.chip <= 3) {
        FC.chip = 0;
        $$('#fcQHints .is-on').forEach(function (b) { b.classList.remove('is-on'); });
      }
      fcCount();
      fcAutoGrow(e.target);
    } else if (e.target.id === 'fcNick') {
      FC.draft.nick = e.target.value;
      fcRenderNick();
    } else if (e.target.id === 'fcEtcText') {
      FC.report.detail = e.target.value;
      var cnt = $('#fcEtcCount');
      if (cnt) cnt.textContent = Array.from(e.target.value || '').length + ' / 100';
      fcReportBtn();
    } else if (e.target.id === 'bdInTitle') {
      BD.draft.title = e.target.value;
      bdSheetSync();
    } else if (e.target.id === 'bdInText') {
      BD.draft.text = e.target.value;
      bdSheetSync();
    } else if (e.target.id === 'bdNick') {
      BD.draft.nick = e.target.value;
      bdSheetSync();
    } else if (e.target.hasAttribute && e.target.hasAttribute('data-bd-cmt-in')) {
      BD.ctext[e.target.getAttribute('data-bd-cmt-in')] = e.target.value;
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && $('#fcReport') && $('#fcReport').classList.contains('is-open')) { fcCloseReport(); return; }
    /* v3.67.0 📋 자유게시판 글쓰기 시트 닫기 */
    if (e.key === 'Escape' && BD.sheet) { bdCloseSheet(); return; }
    /* v3.50.1 — 노래 추천 3칸은 Enter 로 바로 보냅니다(가수 → 곡명 → 이유 순서로 넘어가기). */
    if (e.target && (e.target.id === 'plSongArtist' || e.target.id === 'plSongTitle' || e.target.id === 'plReason') && e.key === 'Enter') {
      e.preventDefault();
      if (e.target.id === 'plSongArtist' || e.target.id === 'plSongTitle') {
        var nxt = $(e.target.id === 'plSongArtist' ? '#plSongTitle' : '#plReason');
        if (nxt) { nxt.focus(); return; }
      }
      plSend();
      return;
    }
    /* v3.51.1 — 응원·질문 탭 노래 추천 3칸도 Enter 로 다음 칸/전송 */
    if (e.target && (e.target.id === 'fcSongArtist' || e.target.id === 'fcSongTitle' || e.target.id === 'fcSongReason') && e.key === 'Enter') {
      e.preventDefault();
      if (e.target.id === 'fcSongArtist' || e.target.id === 'fcSongTitle') {
        var nxt2 = $(e.target.id === 'fcSongArtist' ? '#fcSongTitle' : '#fcSongReason');
        if (nxt2) { nxt2.focus(); return; }
      }
      fcSend();
      return;
    }
    if (e.target && e.target.id === 'fcText' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      fcSend();
    }
    /* v3.52.0 ④ 맛집 등록 시트 — 메뉴 칸 Enter 로 메뉴 추가 */
    if (e.target && e.target.id === 'mpMenuIn' && e.key === 'Enter') {
      e.preventDefault();
      mpAddMenu();
    }
    if (e.key === 'Escape' && $('#mpSheet') && $('#mpSheet').classList.contains('is-open')) { mpCloseSheet(); }
    /* v3.58.1 🌐 자동 번역 설정 시트 */
    if ((e.key === 'Escape' || e.key === 'Esc') && trSheetIsOpen()) { closeTrSheet(); return; }
    /* v3.53.0 📖 표지 보기 팝업 */
    if ((e.key === 'Escape' || e.key === 'Esc') && $('#bkViewModal') && !$('#bkViewModal').hidden) { bkCloseView(); }
    /* v3.66.0 📺 리플레이 바텀시트 */
    if ((e.key === 'Escape' || e.key === 'Esc') && $('#rpSheet') && !$('#rpSheet').hidden) { closeReplaySheet(); return; }
  });

  /* ---------- 진입 동선 (v3.33.0) ----------
   *  홈 MY PICK 아래 응원 배너 · 서포트 팝업의 💌 CTA 가 모두 이리로 들어옵니다.
   *  기록실 탭을 열고 그 선수의 FAN CHEER 로 바로 이동합니다. */
  function fcJump(playerKey, opts) {
    var o = opts || {};
    var p = playerKey ? player(playerKey) : null;
    if (p) {
      if (p.key !== FC.player) {
        FC.player = p.key;
        FC.loaded = false;
        FC.tr = {};
        FC.items = [];
        fcResetForPlayer();
      }
      /* 팝업에서 왔으면 안내 바만 싣습니다(메시지북은 안내 + 사후 철회) */
      if (o.notice !== undefined) FC.notice = o.notice;
    }
    /* v3.46.0 — 기록실이 아니라 새 '팬 응원' 탭으로 이동합니다(예전 딥링크도 같은 곳). */
    switchTab('cheer');
    fcSetView('cheer');
    fcRenderPicks();
    fcSyncForm();
    fcLoad(true);
    if (o.scroll !== false) {
      setTimeout(function () {
        var host = $('#fcWrite');
        if (host) { try { host.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {} }
      }, 280);
    }
  }

  /* 🎁 서포트 팝업의 💌 앱에서 바로 응원 남기기 — 마감(D-0) 이후에는 열지 않습니다. */
  function openCheerFromSupport() {
    var s = supportSrc(supActiveId);
    if (!s) return;
    var dd = daysUntil(s.messagebook.end);
    if (dd == null || dd < 0) return;
    var id = s.id, pkey = s.player;
    /* 응원하러 떠나는 길에 다음 서포트(2/2) 팝업을 바로 띄우지 않습니다 — 도착 화면을 가리지 않게. */
    supChain = false;
    closeSupportPop();
    fcJump(pkey, { notice: { id: id, dday: dd }, scroll: true });
  }

  /* ---------- 홈 MY PICK 아래 컴팩트 응원 배너 (v3.33.0) ----------
   * 최신 공개 응원 1줄(신고 임시 숨김·운영자 숨김·삭제 제외 — 서버가 고름) + 오늘 글 응원 수.
   * 공개 글이 0건이면 '오똘 첫 응원의 주인공이 되어 보세요' + 바로 쓰기 › 로 바꿉니다.
   * ※ 1초 응원(⚡) 숫자는 여기에 합산하지 않습니다. */
  /* v3.67.30 — 홈 배너 brief 응답을 CDN 이 5분 캐시합니다(서버 api/cheer.js BRIEF_CACHE).
   *  내가 글·투표·삭제·언어 변경을 한 직후에는 v 를 올려 URL 을 바꿔 즉시 새 값을 받고,
   *  그 값을 기기에 남겨 새로고침 뒤에도 방금 바뀐 값이 보이게 합니다. */
  var CHB_VER_KEY = 'dk.signal.cheerbust';
  var CHB = { view: '', data: null, cache: {}, lang: '', just: null, loading: false, busy: false, err: '', seq: 0,
    v: (function () { try { return String(store.get(CHB_VER_KEY, '0') || '0'); } catch (e) { return '0'; } })() };

  /* v3.42.0 ① 카드 안에서만 보는 선수 — MY PICK(myPick)은 그대로 두고 이 값만 바뀝니다. */
  function chbCurrent() { return player(CHB.view || myPick) ? (CHB.view || myPick) : DEFAULT_PICK; }
  function chbKey(k, lg) { return String(k || '') + '|' + String(lg || ''); }
  function chbCached(k) { return CHB.cache[chbKey(k, lang())] || null; }
  function chbBust() {
    /* v3.67.30 — brief CDN 캐시(5분)만 비움(메모리 캐시는 그대로). 내 동작 뒤 새로고침해도 방금 값을 보이게 */
    CHB.v = String(Date.now());
    try { store.set(CHB_VER_KEY, CHB.v); } catch (e) {}
  }
  function chbClear() {
    CHB.data = null; CHB.cache = {};
    chbBust();
  }
  /* 최애(MY PICK)가 바뀌면 카드 안에서 보던 선수를 놓고 새 최애를 보여 줍니다 */
  function chbFollowMypick() { CHB.view = ''; }

  /* 5인 칩은 한 칸이 60px 남짓이라 긴 이름은 줄임 — 기록실 달력 배지와 같은 규칙(일본어는 라틴 표기). */
  function chbPickHTML() {
    var cur = chbCurrent();
    return '<div class="cb-sel">' +
      '<div class="cbs-head">' +
        '<span class="cbs-k">' + esc(T('fc.pickLabel')) + '</span>' +
        '<span class="cbs-hint" aria-hidden="true">' + esc(T('fc.pickMypick')) + '</span>' +
      '</div>' +
      '<div class="cbs-row" role="group" aria-label="' + esc(T('fc.pickAria')) + '">' +
        PLAYERS.map(function (pp) {
          var on = pp.key === cur;
          var fav = pp.key === myPick;
          return '<button class="cbs' + (on ? ' is-on' : '') + (fav ? ' is-fav' : '') + '" type="button"' +
            ' data-cheer-pick="' + esc(pp.key) + '" aria-pressed="' + on + '"' +
            ' aria-label="' + esc(T('fc.pickChipAria', { name: pName(pp) }) + (fav ? T('fc.pickFavSuffix') : '')) + '">' +
            (fav ? '<i class="st" aria-hidden="true">★</i>' : '') +
            '<span class="cbs-n">' + esc(pBarName(pp)) + '</span></button>';
        }).join('') +
      '</div>' +
    '</div>';
  }

  /* v3.36.0 — 글 등록 완료 기록(기기 로컬) — 홈 배너 ④ '✓ 참여·한마디 완료' */
  function fcWroteKey(date, player) { return 'dk.cheer.wrote:' + String(date || '') + ':' + String(player || ''); }
  function fcWroteOn(date, player) { return !!(date && player) && store.get(fcWroteKey(date, player), '') === '1'; }
  function fcWroteSet(date, player) { if (date && player) { try { store.set(fcWroteKey(date, player), '1'); } catch (e) {} } }

  /* v3.34.0 홈 FAN CHEER 배너 — (위) 오늘의 질문 Qn/50 + 칩 3개 미리보기 + 답변하러 가기
   * (아래) 최신 공개 응원 1줄(0건이면 첫 응원 유도) + 📖 메시지북 참여 안내 1줄.
   * 칩은 ✏️ 기타를 빼고 3개만 — 누르면 기록실 그 칸이 켜지고 첫 문장이 채워진 채 이동합니다. */
  function chbHTML(p, d) {
    var name = pName(p);
    var today = d ? Number(d.today) || 0 : 0;
    var latest = d && d.latest;
    var q = d && d.question && d.question.no ? d.question : null;
    var qy = (q && /^(\d{4})-/.exec(String(q.date || ''))) ? Number(String(q.date).slice(0, 4)) : new Date().getFullYear();
    var tokens = qVars(p, name, qy, qy + 1);
    var dedup = false;
    var qHTML = '';
    if (q) {
      var qText = T('fc.q' + q.no, tokens);
      var qCounts = q.counts || [0, 0, 0, 0];
      var mine = q.mine || [];
      var chips = [1, 2, 3].map(function (i) {
        var label = T('fc.q' + q.no + 'h' + i, tokens);
        var voted = mine.indexOf(i) > -1;
        return '<button class="cb-chip' + (voted ? ' is-voted' : '') + '" type="button" data-cheer-qchip="' + i + '" data-cheer-player="' + esc(p.key) + '"' +
          ' aria-pressed="' + voted + '" aria-label="' + esc(voted ? T('fc.qChipAria', { label: label, n: Number(qCounts[i - 1]) || 0 }) : T('fc.bnVoteAria', { label: label, n: Number(qCounts[i - 1]) || 0 })) + '">' +
          '<span class="cbc-l">' + esc(label) + '</span>' +
          '<span class="cbc-n">' + (Number(qCounts[i - 1]) || 0) + '</span>' +
        '</button>';
      }).join('');
      /* ① 미참여 안내  ② 방금 이 세션에서 탭 → 강조 박스(아래 💌 줄 숨김)
       * ③ 재방문·새로고침(question.mine) → 얇은 한 줄  ④ 글 등록 완료(기기 기록) → 완료 한 줄 */
      var qState;
      if (fcWroteOn(q.date, p.key)) {
        qState = '<p class="cb-qdone is-done"><span class="qd-st">' + esc(T('fc.qDoneAll')) + '</span></p>';
      } else if (CHB.just && CHB.just.player === p.key && CHB.just.date === q.date && CHB.just.chip) {
        dedup = true;
        qState = '<div class="cb-qp">' +
          '<div class="qp-t">' + T('fc.qpTitle', { name: '<b>' + esc(name) + '</b>' }) + '</div>' +
          '<div class="qp-d">' + esc(T('fc.qpDesc', { name: name })) + '</div>' +
          '<div class="qp-row"><button class="qp-go" type="button" data-cheer-sheet="' + esc(p.key) + '">' + esc(T('fc.qpGo')) + '</button></div>' +
        '</div>';
      } else if (mine.length) {
        var mineLabel = T('fc.q' + q.no + 'h' + mine[0], tokens);
        qState = '<p class="cb-qdone"><span class="qd-st">' + esc(T('fc.qDone', { chip: mineLabel })) + '</span>' +
          '<span class="qd-dot">·</span>' +
          '<button class="qd-go" type="button" data-cheer-sheet="' + esc(p.key) + '">' + esc(T('fc.qpGo')) + '</button></p>';
      } else {
        qState = '<p class="cb-qhint">' + esc(T('fc.qHint')) + '</p>';
      }
      qHTML = '<div class="cb-q">' +
        '<div class="cb-qhead">' +
          '<span class="cb-qk"><span aria-hidden="true">💬</span> ' + esc(T('fc.bnQ')) + '</span>' +
          '<span class="cb-qno">' + esc(T('fc.bnQNo', { n: q.no, total: q.total || 50 })) + '</span>' +
          '<span class="cb-qfreq">' + esc(T('fc.qFreq')) + '</span>' +
          '<button class="cb-qgo" type="button" data-cheer-sheet="' + esc(p.key) + '">' + esc(T('fc.bnQGo')) + '</button>' +
        '</div>' +
        '<p class="cb-qt">' + esc(qText) + '</p>' +
        '<div class="cb-qchips" role="group">' + chips + '</div>' +
        qState +
        (CHB.err ? '<p class="cb-err" role="alert">' + esc(T(CHB.err)) + '</p>' : '') +
      '</div>';
    }

    var body, aria;
    if (latest && latest.text) {
      body = '<span class="cb-who">' + esc(latest.nick || T('fc.anon')) + '</span>' +
        (latest.kind === 'song' ? '<span class="cb-song" aria-hidden="true">🎵</span>' : '') +
        '<span class="cb-tx">' + esc(String(latest.text).replace(/\s+/g, ' ')) + '</span>';
      aria = T('fc.bnAria', { name: name, text: (latest.nick ? latest.nick + ' ' : '') + latest.text });
    } else if (d) {
      body = '<span class="cb-tx is-empty">' + esc(T('fc.bnEmpty')) + '</span>' +
        '<span class="cb-fast">' + esc(T('fc.bnFast')) + '</span>';
      aria = T('fc.bnEmptyAria', { name: name });
    } else {
      body = '<span class="cb-tx is-empty">' + esc(T('fc.bnFast')) + '</span>';
      aria = T('fc.bnEmptyAria', { name: name });
    }

    /* v3.36.0 — 번역 줄: 서버가 brief 에서 미리 번역해 준 경우(latest.tr)에만 그립니다.
     * v3.52.0 — 본문의 실제 언어가 보는 사람 언어와 같으면(예: EN 배지의 한국어 글을 한국어로 볼 때) 숨깁니다. */
    var trHTML = '';
    var latestActual = latest && latest.text ? (fcLangGuess(latest.text) || latest.lang || '') : '';
    if (latest && latest.text && latest.tr && latestActual && latestActual !== lang()) {
      trHTML = '<p class="cb-tl"><span class="tl-k">' + esc(T('fc.trLabel')) + '</span>' +
        '<span class="tl-s">' + esc(T('fc.trAuto')) + '</span>' +
        '<span class="tl-t">' + esc(String(latest.tr).replace(/\s+/g, ' ')) + '</span></p>';
    }

    return '<div class="cb-card' + (dedup ? ' chb-dedup' : '') + '">' + chbPickHTML() + qHTML +
      '<div class="cb-top">' +
        '<span class="cb-k"><i class="cb-ic" aria-hidden="true">' + FC_BUBBLE + '</i>' + esc(T('fc.bnLabel')) + '</span>' +
        '<span class="cb-n">' + esc(T('fc.bnToday', { name: name, n: fcNum(today) })) + '</span>' +
        '<button class="cb-write" type="button" data-cheer-sheet="' + esc(p.key) + '" aria-label="' + esc(aria) + '">' +
          esc(T('fc.bnWrite')) + '</button>' +
      '</div>' +
      '<button class="cb-body" type="button" data-cheer-open="' + esc(p.key) + '" aria-label="' + esc(aria) + '">' + body + '</button>' +
      trHTML +
      '<p class="cb-book">' + esc(T('fc.bnBook')) + '</p>' +
    '</div>';
  }

  /* v3.35.0 홈 배너 칩 원탭 — 탭 이동·키보드 없이 바로 숫자 +1 */
  function chbVote(playerKey, chip) {
    if (!(chip >= 1 && chip <= 3) || CHB.busy) return;
    if (!canUseApi()) { CHB.err = 'fc.qVoteFail'; renderCheerBanner(); return; }
    var p = player(playerKey || chbCurrent());
    var d = chbCached(p.key);
    if (!p || !d || !d.question) return;
    var q = d.question;
    CHB.busy = true;
    CHB.err = '';
    fcPost({
      action: 'vote', player: p.key, chip: chip, qNo: q.no, dateKey: q.date,
      idem: 'v|' + fcDevice() + '|' + q.date + '|' + p.key + '|' + chip
    }).then(function (r) {
      CHB.busy = false;
      if (!r || !r.ok) { CHB.err = r && r.error === 'question_changed' ? 'fc.qChanged' : 'fc.qVoteFail'; if (r && r.error === 'question_changed') CHB.just = null; renderCheerBanner(); return; }
      d.question = r.question || q;
      CHB.just = { player: p.key, date: (d.question && d.question.date) || q.date, chip: chip };
      CHB.err = '';
      chbBust();   /* v3.67.30 — 투표 뒤 새로고침 때도 내 표시(✓)가 보이게 CDN 캐시 키를 바꿈 */
      renderCheerBanner();
      /* 기록실이 같은 선수로 열려 있으면 칩 숫자도 맞춰 둡니다 */
      if (FC.player === p.key && r.question) { fcTakeQuestion(r.question); fcRenderQuestion(); }
    }).catch(function () { CHB.busy = false; CHB.err = 'fc.qVoteFail'; renderCheerBanner(); });
  }

  function renderCheerBanner() {
    var host = $('#cheerBn');
    if (!host) return;
    var p = player(chbCurrent());
    if (!p) { host.hidden = true; return; }
    host.hidden = false;
    var d = chbCached(p.key);
    host.innerHTML = chbHTML(p, d);
    if (!d) chbFetch(p.key);
  }

  /* v3.42.0 ① 칩 탭 — 카드만 그 선수로. MY PICK(pinPlayer)은 건드리지 않습니다.
   * 빠른 연속 탭: 요청마다 seq 를 올리고, 응답은 (선수+언어) 캐시에만 넣습니다.
   * 그래서 늦게 도착한 이전 선수 응답이 지금 카드를 덮어쓰지 못합니다. */
  function chbPick(key) {
    var p = player(key);
    if (!p || chbCurrent() === p.key) return;
    CHB.view = p.key === myPick ? '' : p.key;
    CHB.err = '';
    renderCheerBanner();
  }

  /* 선수별·언어별 brief 캐시 — 같은 선수를 다시 누르면 서버를 다시 부르지 않습니다. */
  function chbFetch(key) {
    if (!canUseApi()) return;
    var wantLang = lang();
    var ck = chbKey(key, wantLang);
    if (CHB.pending && CHB.pending[ck]) return;
    CHB.pending = CHB.pending || {};
    CHB.pending[ck] = true;
    CHB.loading = true;
    var my = ++CHB.seq;
    fcFetch(fcQuery('?brief=1&player=' + encodeURIComponent(key) + '&lang=' + encodeURIComponent(wantLang) + '&v=' + encodeURIComponent(CHB.v)))
      .then(function (r) {
        delete CHB.pending[ck];
        if (my === CHB.seq) CHB.loading = false;
        if (!r || !r.ok) return;
        CHB.cache[ck] = r;
        if (chbCurrent() === key && lang() === wantLang) renderCheerBanner();
      })
      .catch(function () {
        delete CHB.pending[ck];
        if (my === CHB.seq) CHB.loading = false;
      });
  }

  /* ---------- v3.35.0 홈 바로쓰기 바텀시트 (P0) ----------
   * 홈 배너의 '응원 남기기 ›' · '답변하러 가기 ›' · 원탭 뒤 '한마디도 남길래요? ›' 가
   * 탭 이동 없이 이 시트를 엽니다.
   *  P0 ① 100dvh/Visual Viewport 높이 + 내부 스크롤 + 하단 고정 버튼 (iOS 확대 방지 16px)
   *  P0 ② 내용이 있을 때 딤·X·뒤로가기 → 유실 방지 확인
   *  P0 ③ 탭 즉시 비활성 + '등록 중...' + 멱등키(idem) 중복 차단
   *  P0 ④ 쿨다운·실패 때 시트를 닫지 않고 안에서 안내 + 쓴 글 보존 · 서버 성공 뒤에만 홈 배너 갱신 */
  var SH = { open: false, player: '', chip: 0, kind: 'cheer', q: null, text: '', sending: false, err: '', msg: '', dirtyAsk: false, idem: '', loaded: false, loading: false };

  function shRoot() { return $('#fcSheet'); }
  function shFit() {
    var vv = window.visualViewport;
    var h = vv ? vv.height : window.innerHeight;
    document.documentElement.style.setProperty('--fcs-h', Math.max(320, Math.round(h)) + 'px');
  }
  function shMax() { return SH.kind === 'song' ? FC_SONG_MAX : FC_TEXT_MAX; }
  function shOver() { return SH.kind === 'song' && fcLen(SH.text || '') > FC_SONG_MAX; }
  function shRender() {
    var root = shRoot();
    if (!root) return;
    var p = player(SH.player);
    var title = $('#fcsTitle');
    if (title) title.textContent = T(SH.kind === 'song' ? 'fc.songSheetTitle' : 'fc.sheetTitle');
    var to = $('#fcsTo');
    if (to) {
      if (p) fcSetToLabel(to, SH.kind === 'song', '<b>' + esc(pName(p)) + '</b>');
      else { to.innerHTML = ''; to.classList.remove('is-song'); }
    }
    /* v3.41.0 모드 칩 · 노래 모드에서는 오늘의 질문(#fcsQ) 숨김 */
    $$('#fcsMode [data-sh-kind]').forEach(function (b) {
      var on = b.getAttribute('data-sh-kind') === SH.kind;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', String(on));
    });
    var modeHint = $('#fcsModeHint');
    if (modeHint) {
      modeHint.hidden = SH.kind !== 'song';
      modeHint.textContent = SH.kind === 'song' ? T('fc.modeHintSong', { n: FC_SONG_MAX }) : '';
    }
    var qWrap = $('#fcsQ');
    if (qWrap) qWrap.hidden = SH.kind === 'song';
    var q = SH.q;
    var qt = $('#fcsQText');
    if (qt) {
      var qy2 = Number(String((q && q.date) || '').slice(0, 4)) || new Date().getFullYear();
      qt.textContent = q && q.no ? ('Q. ' + T('fc.q' + q.no, qVars(p, p ? pName(p) : '', qy2, qy2 + 1))) : '';
    }
    var chips = $('#fcsChips');
    if (chips) {
      if (!q || !q.no) chips.innerHTML = '';
      else {
        var counts = q.counts || [0, 0, 0, 0];
        var year = Number(String(q.date || '').slice(0, 4)) || new Date().getFullYear();
        var tok = qVars(p, p ? pName(p) : '', year, year + 1);
        chips.innerHTML = [1, 2, 3].map(function (i) {
          var on = SH.chip === i;
          return '<button class="fcs-chip' + (on ? ' is-on' : '') + '" type="button" data-sh-chip="' + i + '" aria-pressed="' + on + '">' +
            '<span>' + esc(T('fc.q' + q.no + 'h' + i, tok)) + '</span><b>' + (Number(counts[i - 1]) || 0) + '</b></button>';
        }).join('') + '<button class="fcs-chip is-etc' + (SH.chip === 4 ? ' is-on' : '') + '" type="button" data-sh-chip="4" aria-pressed="' + (SH.chip === 4) + '">' +
          '<span>' + esc(T('fc.qOther')) + '</span><b>' + (Number(counts[3]) || 0) + '</b></button>';
      }
    }
    var tx = $('#fcSheetText');
    if (tx) {
      if (tx !== document.activeElement) tx.value = SH.text;
      tx.setAttribute('maxlength', String(shMax()));
      tx.setAttribute('placeholder', T(SH.kind === 'song' ? 'fc.songPh' : 'fc.sheetPh'));
      tx.setAttribute('aria-label', T(SH.kind === 'song' ? 'fc.songAria' : 'fc.sheetPh'));
    }
    var cnt = $('#fcsCount');
    if (cnt) {
      var n = fcLen(SH.text || '');
      var max = shMax();
      cnt.textContent = n + ' / ' + max;
      cnt.classList.toggle('is-hot', n >= Math.ceil(max * 0.9) && n <= max);
      cnt.classList.toggle('is-over', n > max);
    }
    var ovr = $('#fcsOvr');
    if (ovr) ovr.hidden = !shOver();
    var ovrTx = $('#fcsOvrTx');
    if (ovrTx && shOver()) ovrTx.innerHTML = T('fc.over', { n: '<b>' + (fcLen(SH.text) - shMax()) + '</b>' });
    /* v3.41.0 시트의 닉네임 줄 — 기록실과 같은 FC.draft.nick 을 씁니다 */
    var nk = String(FC.draft.nick || '').trim();
    var nOpen = FC.nickOpen || !!nk;
    var nLine = $('#fcsNickLine');
    if (nLine) nLine.setAttribute('aria-expanded', String(!!nOpen));
    var nTx = $('#fcsNickTx');
    if (nTx) nTx.textContent = nk ? nk : T('fc.nickAnon');
    var nGo = $('#fcsNickGo');
    if (nGo) nGo.textContent = nk ? T('fc.nickEdit') : T('fc.nickAdd');
    var nWrap = $('#fcsNickWrap');
    if (nWrap) nWrap.hidden = !nOpen;
    var nInput = $('#fcsNick');
    if (nInput && nInput !== document.activeElement) nInput.value = FC.draft.nick || '';
    var msg = $('#fcsMsg');
    if (msg) {
      msg.hidden = !(SH.err || SH.msg);
      msg.textContent = SH.err ? T(SH.err) : (SH.msg ? T(SH.msg) : '');
      msg.classList.toggle('is-err', !!SH.err);
    }
    var send = $('#fcSheetSend');
    if (send) {
      send.disabled = SH.sending || shOver();
      send.textContent = SH.sending ? T('fc.sheetSending') : T(SH.kind === 'song' ? 'fc.songSend' : 'fc.sheetSend');
    }
    var dirty = $('#fcsDirty');
    if (dirty) dirty.hidden = !SH.dirtyAsk;
  }
  function shOpen(playerKey, opts) {
    var o = opts || {};
    var p = player(playerKey || myPick);
    if (!p) return;
    var prevPlayer = SH.player;
    if (SH.open && SH.player !== p.key) { SH.text = ''; SH.chip = 0; SH.q = null; }
    SH.player = p.key;
    if (o.chip >= 1 && o.chip <= 4) SH.chip = o.chip;
    else if (prevPlayer && prevPlayer !== p.key) SH.chip = 0;
    if (o.kind === 'song' || o.kind === 'cheer') SH.kind = o.kind;
    SH.err = '';
    SH.msg = '';
    SH.dirtyAsk = false;
    var d = chbCached(p.key);
    if (d && d.question) { SH.q = d.question; SH.loaded = true; }
    shFit();
    var root = shRoot();
    if (root) { root.classList.add('is-open'); root.setAttribute('aria-hidden', 'false'); }
    document.body.classList.add('fcs-open');
    SH.open = true;
    shRender();
    /* 뒤로가기 = 닫기(유실 방지) — 시트를 열 때만 history 한 칸 */
    try { history.pushState({ fcs: 1 }, ''); } catch (e) {}
    if (!SH.loaded || !SH.q) shLoadQuestion(p.key);
    setTimeout(function () { var tx = $('#fcSheetText'); if (tx) { try { tx.focus(); } catch (e) {} } }, 120);
  }
  function shLoadQuestion(playerKey) {
    if (SH.loading || !canUseApi()) return;
    SH.loading = true;
    var want = playerKey;
    var wantLang = lang();
    fcFetch(fcQuery('?brief=1&player=' + encodeURIComponent(playerKey) + '&lang=' + encodeURIComponent(wantLang) + '&v=' + encodeURIComponent(CHB.v)))
      .then(function (r) {
        SH.loading = false;
        SH.loaded = true;
        if (!r || !r.ok || SH.player !== want) return;
        SH.q = r.question || null;
        CHB.cache[chbKey(want, wantLang)] = r;
        shRender();
      })
      .catch(function () { SH.loading = false; });
  }
  function shRequestClose() {
    if (!SH.open) return;
    if (SH.sending) return;               /* 등록 중에는 닫지 않습니다 */
    if (String(SH.text || '').trim()) { SH.dirtyAsk = true; shRender(); return; }
    shClose(true, false);
  }
  function shClose(force, fromPop) {
    if (!SH.open) return;
    if (!force) return;
    var root = shRoot();
    if (root) { root.classList.remove('is-open'); root.setAttribute('aria-hidden', 'true'); }
    document.body.classList.remove('fcs-open');
    SH.open = false;
    SH.dirtyAsk = false;
    if (!fromPop) { try { history.back(); } catch (e) {} }
  }
  function shDiscard() {
    SH.text = '';
    SH.err = '';
    SH.msg = '';
    SH.dirtyAsk = false;
    shClose(true, false);
  }
  function shSend() {
    if (SH.sending) return;
    var text = String(SH.text || '').trim();
    SH.err = '';
    SH.msg = '';
    if (!text) { SH.err = 'fc.errEmpty'; shRender(); var t = $('#fcSheetText'); if (t) t.focus(); return; }
    if (fcLen(text) > shMax()) { SH.err = SH.kind === 'song' ? 'fc.errSongLength' : 'fc.errLength'; shRender(); return; }
    SH.sending = true;
    SH.idem = SH.idem || ('s|' + fcDevice() + '|' + Date.now().toString(36) + '|' + Math.random().toString(36).slice(2, 8));
    shRender();
    fcPost({
      action: 'post', player: SH.player, nick: String(FC.draft.nick || '').trim(), text: text, kind: SH.kind, lang: lang(),
      chip: SH.kind === 'song' ? 0 : (SH.chip || 0), qNo: SH.kind === 'song' ? 0 : (SH.q && SH.q.no ? SH.q.no : 0), idem: SH.idem
    }).then(function (d) {
      SH.sending = false;
      if (d && d.error === 'question_changed') {
        SH.q = d.question || SH.q;
        SH.err = 'fc.qChanged';
        shRender();
        return;
      }
      if (!d || !d.ok) {
        SH.idem = '';
        SH.err = d && d.error === 'cooldown' ? 'fc.errCooldown' : fcErrText(d && d.error ? d.error : 'send');
        shRender();
        return;
      }
      /* 성공 확정 — 이때만 시트를 닫고 홈 배너를 갱신합니다 */
      if (d.editToken) fcRememberMine(d.item.id, d.editToken);
      fcWroteSet((d.question && d.question.date) || (SH.q && SH.q.date), SH.player);
      SH.text = '';
      SH.chip = 0;
      SH.idem = '';
      SH.err = '';
      SH.msg = '';
      SH.q = d.question || SH.q;
      if (FC.player === SH.player) {
        if (d.question) fcTakeQuestion(d.question);
        if (fcMatchFilter(d.item)) FC.items.unshift(d.item);
        FC.counts = d.counts || FC.counts;
        FC.total = fcFilterTotal();
        fcRenderAll();
      }
      chbClear();
      CHB.err = '';
      shClose(true, false);
      toast(T('fc.sheetSent'));
      renderCheerBanner();
    }).catch(function () {
      SH.sending = false;
      SH.idem = '';
      SH.err = 'fc.errSend';
      shRender();
    });
  }
  /* app.js 이벤트에서 시트를 열 수 있게 노출(같은 파일 안에서 쓰지만 FAN CHEER 블록 밖에서도 호출) */
  window.__fcSheetOpen = shOpen;

  document.addEventListener('click', function (e) {
    if (e.target.closest('#fcSheetX') || e.target.id === 'fcSheetBd') { shRequestClose(); return; }
    if (e.target.closest('#fcsKeep')) { SH.dirtyAsk = false; shRender(); var t = $('#fcSheetText'); if (t) t.focus(); return; }
    if (e.target.closest('#fcsDrop')) { shDiscard(); return; }
    if (e.target.closest('#fcSheetSend')) { shSend(); return; }
    /* v3.41.0 시트 모드 칩 · 닉네임 한 줄 */
    var sk = e.target.closest('[data-sh-kind]');
    if (sk) {
      SH.kind = sk.getAttribute('data-sh-kind') === 'song' ? 'song' : 'cheer';
      SH.msg = ''; SH.err = '';
      shRender();
      var stx = $('#fcSheetText');
      if (stx) { try { stx.focus(); } catch (err) {} }
      return;
    }
    if (e.target.closest('#fcsNickLine')) {
      FC.nickOpen = !FC.nickOpen;
      fcRenderNick();
      shRender();
      if (FC.nickOpen) { var sn = $('#fcsNick'); if (sn) { try { sn.focus(); } catch (err) {} } }
      return;
    }
    var chip = e.target.closest('[data-sh-chip]');
    if (chip) {
      SH.chip = Number(chip.getAttribute('data-sh-chip')) || 0;
      SH.msg = ''; SH.err = '';
      shRender();
      if (SH.chip === 4) { var tt = $('#fcSheetText'); if (tt) tt.focus(); }
      return;
    }
  });

  document.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'fcSheetText') {
      SH.text = e.target.value;
      SH.dirtyAsk = false;
      var cnt = $('#fcsCount');
      var max = shMax();
      var n = fcLen(SH.text || '');
      if (cnt) {
        cnt.textContent = n + ' / ' + max;
        cnt.classList.toggle('is-hot', n >= Math.ceil(max * 0.9) && n <= max);
        cnt.classList.toggle('is-over', n > max);
      }
      var ovr = $('#fcsOvr');
      if (ovr) ovr.hidden = !(n > max);
      var ovrTx = $('#fcsOvrTx');
      if (ovrTx && n > max) ovrTx.innerHTML = T('fc.over', { n: '<b>' + (n - max) + '</b>' });
      var send = $('#fcSheetSend');
      if (send) send.disabled = SH.sending || (SH.kind === 'song' && n > max);
      if (SH.err) { SH.err = ''; shRender(); }
    } else if (e.target && e.target.id === 'fcsNick') {
      FC.draft.nick = e.target.value;
      fcRenderNick();
      shRender();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && SH.open) { shRequestClose(); return; }
    if (SH.open && e.target && e.target.id === 'fcSheetText' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      shSend();
    }
  });

  window.addEventListener('resize', function () { if (SH.open) shFit(); });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', function () { if (SH.open) shFit(); });
  }
  window.addEventListener('popstate', function () {
    if (!SH.open) return;
    if (String(SH.text || '').trim()) {
      SH.dirtyAsk = true;
      shRender();
      try { history.pushState({ fcs: 1 }, ''); } catch (e) {}
      return;
    }
    shClose(true, true);
  });

  /* ---------- 서버 실시간 연동 (공식 일정 · 솔로랭크 · 웹 푸시) ---------- */
  var LIVE = {
    config: null,
    official: null,
    solo: null,
    live: null,
    dkYt: null,
    showtube: null,
    notices: null,
    soloSource: 'snapshot',
    offline: false,
    lastSync: 0,
    push: { supported: false, sub: null, state: 'idle', sentFp: '', verifying: null }
  };
  var LIVE_INTERVAL = 90000;
  /* ---------- v3.67.29 📱 안드로이드 네이티브 앱(APK) FCM 브리지 ----------
   * work/dk-signal-android WebView 가 window.DKAndroid 를 주입합니다.
   *  · DKAndroid.getFcmToken()                  → 캐시된 FCM 토큰(없으면 '')
   *  · DKAndroid.requestFcmToken(refresh)        → 토큰 요청, 준비되면 window.onDkFcmToken(token) 호출
   *  · DKAndroid.notificationPermission()        → 'granted' | 'denied' | 'default'
   *  · DKAndroid.requestNotificationPermission() → Android 13+ POST_NOTIFICATIONS 요청
   *                                                 결과는 window.onDkNativePermission(state) 로도 옵니다
   * 네이티브 앱에서는 웹 PushManager 대신 FCM 토큰을 endpoint 'fcm://<token>' 으로 /api/subscribe 에
   * { fcmToken, prefs, lang, ua } 로 등록합니다. prefs·언어·자동 점검·진단 박스는 웹과 똑같이 동작합니다. */
  var DK_NATIVE = (function () {
    try {
      if (!window.DKAndroid) return false;
      if (typeof window.DKAndroid.getFcmToken === 'function') return true;
      return typeof window.DKAndroid.isNativeApp === 'function' && !!window.DKAndroid.isNativeApp();
    } catch (e) { return false; }
  })();
  var NATIVE_PUSH = { token: '', waiters: [], permWaiters: [], perm: '' };

  function nativePerm() {
    if (!DK_NATIVE) return 'denied';
    try {
      var p = String(window.DKAndroid.notificationPermission() || '');
      if (p === 'granted' || p === 'denied' || p === 'default') return p;
    } catch (e) {}
    return 'default';
  }
  function nativeToken() {
    if (!DK_NATIVE) return '';
    if (NATIVE_PUSH.token) return NATIVE_PUSH.token;
    try {
      var t = window.DKAndroid.getFcmToken();
      if (t) NATIVE_PUSH.token = String(t);
    } catch (e) {}
    return NATIVE_PUSH.token;
  }
  function nativeSub(token) {
    var t = String(token || '');
    if (!t) return null;
    return {
      endpoint: 'fcm://' + t, fcmToken: t, native: true,
      toJSON: function () { return { endpoint: 'fcm://' + t, fcmToken: t }; }
    };
  }
  window.onDkFcmToken = function (token) {
    var t = token ? String(token) : '';
    if (!t) return;
    NATIVE_PUSH.token = t;
    var list = NATIVE_PUSH.waiters; NATIVE_PUSH.waiters = [];
    for (var i = 0; i < list.length; i++) { try { list[i](t); } catch (e) {} }
    /* 토큰이 늦게 도착했으면 그때 서버 등록·점검을 한 번 맞춥니다. */
    if (LIVE && LIVE.config && LIVE.config.push && LIVE.config.push.ready && !window.__DK_PREVIEW__) {
      try { syncPush(false); verifyPush(); } catch (e) {}
    }
  };
  window.onDkNativePermission = function (state) {
    var p = String(state || '');
    NATIVE_PUSH.perm = (p === 'granted' || p === 'denied' || p === 'default') ? p : 'default';
    var list = NATIVE_PUSH.permWaiters; NATIVE_PUSH.permWaiters = [];
    for (var i = 0; i < list.length; i++) { try { list[i](NATIVE_PUSH.perm); } catch (e) {} }
    if (NATIVE_PUSH.perm === 'granted' && LIVE && LIVE.config) { try { syncPush(true); } catch (e) {} }
    if (typeof alertSheetOpen === 'function' && alertSheetOpen()) schedulePushDiagRefresh(300);
  };
  function nativeRequestToken(refresh) {
    return new Promise(function (resolve) {
      if (!DK_NATIVE) { resolve(''); return; }
      if (!refresh) {
        var have = nativeToken();
        if (have) { resolve(have); return; }
      }
      var done = false;
      var finish = function (t) { if (done) return; done = true; clearTimeout(timer); resolve(String(t || '')); };
      var timer = setTimeout(function () { finish(nativeToken()); }, 8000);
      NATIVE_PUSH.waiters.push(finish);
      try { window.DKAndroid.requestFcmToken(!!refresh); } catch (e) { finish(nativeToken()); }
    });
  }
  function nativeRequestPermission() {
    if (!DK_NATIVE) return Promise.resolve('denied');
    if (nativePerm() === 'granted') return Promise.resolve('granted');
    return new Promise(function (resolve) {
      var done = false;
      var finish = function (p) {
        if (done) return; done = true; clearInterval(timer); clearTimeout(late);
        resolve(p === 'granted' ? 'granted' : (p === 'denied' ? 'denied' : nativePerm()));
      };
      NATIVE_PUSH.permWaiters.push(finish);
      var tries = 0;
      var timer = setInterval(function () {
        tries++;
        var p = nativePerm();
        if (p === 'granted' || tries >= 40) finish(p);
      }, 400);
      var late = setTimeout(function () { finish(nativePerm()); }, 16000);
      try { window.DKAndroid.requestNotificationPermission(); } catch (e) { finish(nativePerm()); }
    });
  }

  LIVE.push.native = DK_NATIVE;
  LIVE.push.supported = DK_NATIVE || (('serviceWorker' in navigator) && ('PushManager' in window) && ('Notification' in window));

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function canUseApi() {
    if (window.__DK_PREVIEW__) return false;
    return /^https?:$/.test(location.protocol);
  }

  /* v3.65.3 — cacheMode: 공식 일정·라이브·유튜브·공지는 서버가 CDN 캐시 헤더를 주므로 'default'
   *  (브라우저는 max-age=0 이라 직접 캐시하지 않고 CDN 이 30~120초 공유).
   *  그 외(설정·솔랭 등)는 지금처럼 'no-store' 로 항상 새로 받습니다. */
  function apiGet(path, cacheMode) {
    if (LIVE.offline || !canUseApi()) return Promise.resolve(null);
    return fetch(path, { cache: cacheMode || 'no-store', headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  function clockOf(d) { return window.I18N.clock(d); }

  /* 라운드 표기: 1라운드 / 第1ラウンド / 第1轮 / 第 1 輪 / Round 1 */
  function roundText(n) {
    var l = lang();
    if (l === 'ko') return n + '라운드';
    if (l === 'ja') return '第' + n + 'ラウンド';
    if (l === 'zh') return '第' + n + '轮';
    if (l === 'tw') return '第 ' + n + ' 輪';
    return 'Round ' + n;
  }

  /* 리그 이름: 서버가 준 언어와 무관하게 슬러그로 다시 표기 (10개국어) */
  var LEAGUE_NAME = {
    worlds: { ko: '월드 챔피언십', en: 'Worlds', ja: 'Worlds', zh: '世界赛', tw: '世界賽', vi: 'Worlds', es: 'Worlds', pt: 'Worlds', th: 'Worlds', id: 'Worlds' },
    msi: { ko: 'MSI', en: 'MSI', ja: 'MSI', zh: 'MSI', tw: 'MSI', vi: 'MSI', es: 'MSI', pt: 'MSI', th: 'MSI', id: 'MSI' },
    lck: { ko: 'LCK', en: 'LCK', ja: 'LCK', zh: 'LCK', tw: 'LCK', vi: 'LCK', es: 'LCK', pt: 'LCK', th: 'LCK', id: 'LCK' },
    first_stand: { ko: 'First Stand', en: 'First Stand', ja: 'First Stand', zh: 'First Stand', tw: 'First Stand', vi: 'First Stand', es: 'First Stand', pt: 'First Stand', th: 'First Stand', id: 'First Stand' },
    lck_challengers_league: { ko: 'LCK CL', en: 'LCK CL', ja: 'LCK CL', zh: 'LCK CL', tw: 'LCK CL', vi: 'LCK CL', es: 'LCK CL', pt: 'LCK CL', th: 'LCK CL', id: 'LCK CL' },
    emea_masters: { ko: 'EMEA Masters', en: 'EMEA Masters', ja: 'EMEA Masters', zh: 'EMEA Masters', tw: 'EMEA Masters', vi: 'EMEA Masters', es: 'EMEA Masters', pt: 'EMEA Masters', th: 'EMEA Masters', id: 'EMEA Masters' },
    demacia_cup: { ko: '데마시아 컵', en: 'Demacia Cup', ja: 'Demacia Cup', zh: '德玛西亚杯', tw: '德瑪西亞盃', vi: 'Demacia Cup', es: 'Demacia Cup', pt: 'Demacia Cup', th: 'Demacia Cup', id: 'Demacia Cup' }
  };
  /* 스테이지 이름(스위스·8강 …)은 서버 언어와 무관하게 다시 표기합니다 (10개국어). */
  var BLOCKS = [
    { ko: '플레이-인', en: 'Play-In', ja: 'プレイイン', zh: '入围赛', tw: '入圍賽', vi: 'Vòng khởi động', es: 'Fase previa', pt: 'Fase de entrada', th: 'รอบเพลย์อิน', id: 'Play-In' },
    { ko: '스위스', en: 'Swiss', ja: 'スイス', zh: '瑞士轮', tw: '瑞士輪', vi: 'Thụy Sĩ', es: 'Suizo', pt: 'Suíço', th: 'สวิส', id: 'Swiss' },
    { ko: '녹아웃', en: 'Knockout', ja: 'ノックアウト', zh: '淘汰赛', tw: '淘汰賽', vi: 'Loại trực tiếp', es: 'Eliminación', pt: 'Eliminatória', th: 'น็อกเอาต์', id: 'Knockout' },
    { ko: '8강', en: 'Quarterfinals', ja: 'ベスト8', zh: '八强', tw: '八強', vi: 'Tứ kết', es: 'Cuartos de final', pt: 'Quartas de final', th: 'รอบ 8 ทีม', id: 'Perempat final' },
    { ko: '4강', en: 'Semifinals', ja: 'ベスト4', zh: '四强', tw: '四強', vi: 'Bán kết', es: 'Semifinales', pt: 'Semifinais', th: 'รอบรองชนะเลิศ', id: 'Semifinal' },
    { ko: '결승', en: 'Final', ja: '決勝', zh: '决赛', tw: '決賽', vi: 'Chung kết', es: 'Final', pt: 'Final', th: 'รอบชิงชนะเลิศ', id: 'Final' },
    { ko: '플레이오프', en: 'Playoffs', ja: 'プレーオフ', zh: '季后赛', tw: '季後賽', vi: 'Playoffs', es: 'Playoffs', pt: 'Playoffs', th: 'เพลย์ออฟ', id: 'Playoff' },
    { ko: '토너먼트 스테이지', en: 'Tournament Stage', ja: 'トーナメント', zh: '淘汰赛阶段', tw: '淘汰賽階段', vi: 'Vòng loại trực tiếp', es: 'Fase eliminatoria', pt: 'Fase eliminatória', th: 'รอบแพ้คัดออก', id: 'Tahap gugur' }
  ];
  /* 'N주 차' / 'Week N' */
  function weekText(n) {
    var l = lang();
    if (l === 'ko') return n + '주 차';
    if (l === 'ja') return '第' + n + '週';
    if (l === 'zh') return '第' + n + '周';
    if (l === 'tw') return '第' + n + '週';
    if (l === 'vi') return 'Tuần ' + n;
    if (l === 'es' || l === 'pt') return 'Semana ' + n;
    if (l === 'th') return 'สัปดาห์ที่ ' + n;
    if (l === 'id') return 'Pekan ' + n;
    return 'Week ' + n;
  }
  function normBlock(s) {
    return String(s || '').toLowerCase()
      .replace(/\s*(stage|스테이지|ステージ)\s*/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/s$/, '');
  }
  function blockText(str) {
    if (!str) return '';
    var s = String(str).trim();
    var n = normBlock(s);
    for (var i = 0; i < BLOCKS.length; i++) {
      if (BLOCKS[i].ko === s || BLOCKS[i].ja === s || normBlock(BLOCKS[i].en) === n || normBlock(BLOCKS[i].ko) === n) return L(BLOCKS[i]);
    }
    var m = /^(\d+)라운드$/.exec(s);
    if (m) return roundText(m[1]);
    m = /^Round\s*(\d+)$/i.exec(s);
    if (m) return roundText(m[1]);
    m = /^(\d+)\s*주\s*차$/.exec(s);
    if (m) return weekText(m[1]);
    m = /^Week\s*(\d+)$/i.exec(s);
    if (m) return weekText(m[1]);
    return s;
  }

  function leagueName(league) {
    if (!league) return '';
    var hit = LEAGUE_NAME[league.slug];
    if (hit) return L(hit);
    return league.name || '';
  }

  /* 'M. D.' → 언어별 날짜 (서버 dateLabel 대신 startIso 사용) */
  function eventDate(next) {
    if (next && next.startIso) {
      var d = new Date(next.startIso);
      if (!isNaN(d.getTime())) return window.I18N.shortDate(d);
    }
    return window.I18N.matchDate(next && next.dateLabel ? next.dateLabel : '');
  }

  function renderNextCard() {
    var body = $('#nextBody');
    if (!body) return;
    var data = LIVE.official;
    var next = data && data.ok ? data.next : null;

    if (next) {
      var opp = next.opponent || {};
      var oppName = opp.code || opp.name || 'TBD';
      var sub = [leagueName(next.league), blockText(next.block), next.bo ? 'Bo' + next.bo : '', next.relative]
        .filter(Boolean).join(' · ');
      $('#nextDate').textContent = eventDate(next) + ' ' + (next.time || '');
      body.innerHTML =
        '<h3 class="next-title">DK <span class="vs-inline">vs</span> ' + esc(oppName) + '</h3>' +
        '<p class="next-sub">' + esc(sub) + '</p>' +
        '<div class="next-teams"><span class="team dk">DK</span><span class="vs">VS</span><span class="team">' + esc(oppName) + '</span></div>';
      return;
    }

    $('#nextDate').textContent = T('official.nextDateFallback');
    var note = '';
    if (data && data.ok && data.status === 'no_upcoming') note = '<span class="next-empty">' + T('official.nextNoUpcoming') + '</span>';
    else if (data && data.ok === false) note = '<span class="next-empty">' + T('official.nextError') + '</span>';
    body.innerHTML =
      '<h3 class="next-title">' + T('official.nextTitleFallback') + '</h3>' +
      '<p class="next-sub">' + T('official.nextSubFallback') + ' ' + note + '</p>' +
      '<div class="next-teams"><span class="team dk">DK</span><span class="vs">VS</span><span class="team">TBD</span></div>';
  }

  /* 생중계 채널은 영상 탭(#videoChannels)이 맡습니다. 공식일정 카드에서는 영상 탭으로 이동만 합니다. */

  /* 종료된 경기: 공식 VOD(있으면) · 유튜브 하이라이트 검색 */
  function ytSearch(q) { return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q); }

  function matchQuery(row) {
    var opp = (row.opponent && (row.opponent.code || row.opponent.name)) || '';
    var league = leagueName(row.league) || '';
    var date = eventDate(row);
    var tail = lang() === 'ko' ? '하이라이트' : (lang() === 'ja' ? 'ハイライト' : (lang() === 'zh' ? '集锦' : (lang() === 'tw' ? '精華' : 'highlights')));
    return [league, 'DK vs ' + opp, date, tail].filter(Boolean).join(' ');
  }

  function vodFor(row) {
    if (!row || !row.vod) return null;
    return pickLang(row.vod) || null;
  }

  function matchVideosHTML(row) {
    var out = '';
    var vod = vodFor(row);
    if (vod && vod.url) {
      out += '<a class="vid-chip is-vod" href="' + esc(vod.url) + '" target="_blank" rel="noopener">▶ ' + T('video.vod') + '</a>';
    }
    out += '<a class="vid-chip is-hl" href="' + ytSearch(matchQuery(row)) + '" target="_blank" rel="noopener">' + T('video.highlight') + ' ↗</a>';
    return out;
  }

  function renderOfficialRecent() {
    var card = $('#officialRecentCard');
    var host = $('#officialRecent');
    if (!card || !host) return;
    var data = LIVE.official;
    var rows = data && data.ok && Array.isArray(data.recent) ? data.recent : [];
    var note = $('#officialRecentNote');
    var vodNote = $('#officialVodNote');

    if (!rows.length) {
      /* 서버 연결 전에는 저장해 둔 월즈 2026 여정을 대신 보여줍니다. */
      card.hidden = false;
      host.innerHTML = DK_PATH.map(function (g) {
        return '<li class="path-row">' +
          '<span class="p-round">' + L(g.round) + '</span>' +
          '<span class="p-teams">DK <b class="' + (g.win ? 'w' : 'l') + '">' + g.score + '</b> ' + g.opp + '</span>' +
          '<span class="p-res ' + (g.win ? 'w' : 'l') + '">' + T(g.win ? 'result.win' : 'result.lose') + ' · ' + L(g.date) + '</span>' +
        '</li>';
      }).join('');
      if (note) note.textContent = T('official.recentFallbackNote');
      if (vodNote) vodNote.hidden = true;
      return;
    }

    card.hidden = false;
    host.innerHTML = rows.slice(0, 5).map(function (g) {
      var opp = g.opponent || {};
      var win = g.win === true ? 'w' : (g.win === false ? 'l' : '');
      var res = g.win === true ? T('result.win') : (g.win === false ? T('result.lose') : '');
      var dateLabel = eventDate(g);
      return '<li class="path-row has-vid">' +
        '<div class="p-line">' +
          '<span class="p-round">' + esc(blockText(g.block) || leagueName(g.league) || '') + '</span>' +
          '<span class="p-teams">DK <b class="' + win + '">' + esc(g.score || '-') + '</b> ' + esc(opp.code || opp.name || '') + '</span>' +
          '<span class="p-res ' + win + '">' + (res ? res + ' · ' : '') + esc(dateLabel) + '</span>' +
        '</div>' +
        '<div class="p-vid">' + matchVideosHTML(g) +
          '<button class="p-om" type="button" data-om-open="' + esc(g.id) + '">' + esc(T('cal.watchMatch')) + ' ›</button>' +
        '</div>' +
      '</li>';
    }).join('');
    if (note) {
      note.textContent = T('official.recentNote', {
        time: data.fetchedAt ? clockOf(new Date(data.fetchedAt)) : '?'
      });
    }
    if (vodNote) {
      vodNote.hidden = false;
      vodNote.textContent = T('video.searchNote');
    }
  }

  function applyLiveStatus() {
    var data = LIVE.official;
    var okOfficial = !!(data && data.ok);
    var liveChip = $('#liveChip');
    if (liveChip) {
      liveChip.hidden = !(okOfficial || LIVE.soloSource === 'riot');
      liveChip.textContent = T('live');
    }
    var officialChip = $('#officialChip');
    if (officialChip) {
      officialChip.hidden = !okOfficial;
      officialChip.textContent = T('autoUpdate');
    }
    var videoChip = $('#videoLiveChip');
    if (videoChip) {
      videoChip.hidden = !okOfficial;
      videoChip.textContent = T('autoUpdate');
    }

    var sync = $('#nextSync');
    if (sync) {
      if (window.__DK_PREVIEW__) sync.textContent = T('official.syncPreview');
      else if (LIVE.offline) sync.textContent = T('official.syncOffline');
      else if (okOfficial) sync.textContent = T('official.syncOk', {
        time: clockOf(new Date(data.fetchedAt)),
        next: data.next ? T('official.syncOkNext') : T('official.syncOkNoNext')
      });
      else if (data) sync.textContent = T('official.syncFail');
      else sync.textContent = T('official.syncLoading');
    }

    var board = $('#boardNote');
    if (board) {
      if (LIVE.soloSource === 'riot' && LIVE.solo && LIVE.solo.fetchedAt) {
        board.textContent = T('board.note.riot', { stamp: window.I18N.stamp(new Date(LIVE.solo.fetchedAt)) });
      } else if (LIVE.offline) {
        board.textContent = T('board.note.offline');
      } else {
        board.textContent = T('board.note.pending');
      }
    }

    var checked = $('#checkedAt');
    if (checked) {
      if (LIVE.soloSource === 'riot' && LIVE.solo && LIVE.solo.fetchedAt) {
        checked.textContent = T('updatedAt', { time: clockOf(new Date(LIVE.solo.fetchedAt)) });
      } else {
        checked.textContent = T('checkedAt', { time: clockOf(state.checked) });
      }
    }

    var feedDate = $('#feedDate');
    if (feedDate) feedDate.textContent = window.I18N.feedDate(new Date());

    var feedNames = $('#feedNames');
    if (feedNames) feedNames.textContent = PLAYERS.map(pName).join(' · ');

    var soloLive = $('#soloLive');
    if (soloLive) {
      var msg = '';
      if (LIVE.solo && LIVE.solo.status && LIVE.solo.status !== 'live' && LIVE.solo.source === 'riot') {
        msg = LIVE.solo.status === 'rate_limited' ? T('solo.msgRateLimited')
          : (LIVE.solo.status === 'partial' ? T('solo.msgPartial') : T('solo.msgError'));
      }
      soloLive.textContent = msg;
    }

    var foot = $('#soloFooter');
    if (foot) {
      foot.textContent = LIVE.soloSource === 'riot'
        ? T('solo.footerLive', { time: (LIVE.solo && LIVE.solo.fetchedAt ? clockOf(new Date(LIVE.solo.fetchedAt)) : '') })
        : T('solo.footerSnapshot');
    }

    var pushStatus = $('#pushStatus');
    if (pushStatus) {
      var cfg = LIVE.config;
      if (window.__DK_PREVIEW__) pushStatus.textContent = T('notify.pushPreview');
      else if (!canUseApi() || LIVE.offline) pushStatus.textContent = T('notify.pushOffline');
      else if (!cfg) pushStatus.textContent = T('notify.pushChecking');
      else if (!cfg.push || !cfg.push.ready) pushStatus.textContent = T('notify.pushNoVapid');
      else if (!cfg.store || !cfg.store.durable) pushStatus.textContent = T('notify.pushNoStore');
      else if (LIVE.push.state === 'denied') pushStatus.textContent = T('notify.pushDenied');
      else if (LIVE.push.state === 'subscribed') pushStatus.textContent = T('notify.pushSubscribed');
      else if (LIVE.push.state === 'unsubscribed') pushStatus.textContent = T('notify.pushUnsubscribed');
      else pushStatus.textContent = T('notify.pushIdle');
    }

    var notifyNote = $('#notifyNote');
    if (notifyNote) {
      var pushOn = LIVE.config && LIVE.config.push && LIVE.config.push.ready && LIVE.config.store && LIVE.config.store.durable;
      notifyNote.textContent = pushOn ? T('notify.noteOn') : T('notify.noteOff');
    }

    /* v3.67.28 — 알림 설정 시트가 열려 있으면 구독 상태가 바뀔 때(토글·재등록·정본 재동기화) 서버 명단 박스를 잠시 뒤 다시 조회합니다. */
    if (typeof alertSheetOpen === 'function' && alertSheetOpen()) schedulePushDiagRefresh();
  }

  function mergeSolo(data) {
    if (!data || !Array.isArray(data.players)) return;
    /* 전적·티어는 Riot 실시간일 때만 덮어씁니다. 인게임·매치업 배지는 응답에 있으면 그대로 씁니다. */
    var isRiot = data.source === 'riot';
    data.players.forEach(function (sp) {
      var p = null;
      for (var i = 0; i < PLAYERS.length; i++) if (PLAYERS[i].key === sp.key) p = PLAYERS[i];
      if (!p) return;
      if (isRiot) {
        if (sp.tierKey) p.tierKey = sp.tierKey;
        if (sp.tierRank != null) p.tierRank = sp.tierRank;
        if (sp.tier) p.tier = sp.tier;
        if (sp.lpValue != null) p.lpValue = sp.lpValue;
        if (sp.lp) p.lp = sp.lp;
        if (sp.wins != null) p.wins = sp.wins;
        if (sp.losses != null) p.losses = sp.losses;
        if (sp.record) p.record = sp.record;
      }
      p.inGame = !!sp.inGame;
      /* v3.27.0 — 서버가 준 계정 목록을 data.js 계정 표에 합칩니다.
       * role·region 은 서버(players.js)가 기준이고, 목록에 보이는 티어·'마지막' 문구는 data.js 값을 씁니다.
       * '지금 쓰는 계정(now)'·'인게임(live)' 표시는 서버 응답 그대로입니다. */
      if (Array.isArray(sp.accounts) && sp.accounts.length) {
        var mine = {};
        (p.accounts || []).forEach(function (a) { mine[a.riotId] = a; });
        p.accounts = sp.accounts.map(function (a) {
          var base = mine[a.riotId] || {};
          return {
            riotId: a.riotId,
            role: a.role || base.role || 'alt',
            region: a.region || base.region || 'KR',
            tier: base.tier || a.tier || '',
            lp: base.lp || a.lp || '',
            wins: base.wins, losses: base.losses,
            ranked: !!a.ranked, count: Number(a.count) || 0,
            now: !!a.now, live: !!a.live,
            last: base.last || ''
          };
        });
        /* 지금 쓰는 계정의 티어·LP 는 서버가 방금 확인한 값(Riot 실시간)을 씁니다 —
         * data.js 는 배포 시점 스냅샷이라, 승급·강등이 있으면 카드와 계정 줄이 어긋납니다. */
        p.accounts = p.accounts.map(function (a) {
          if (!a.now) return a;
          return Object.assign({}, a, {
            tier: p.tier || a.tier,
            lp: (p.lp && p.lp !== '-') ? p.lp : a.lp
          });
        });
        p.acctTotal = p.accounts.length;
        p.mergedAccounts = Array.isArray(sp.mergedAccounts) ? sp.mergedAccounts : null;
      }
      if (sp.liveGame) p.liveChamp = sp.liveGame.champion || '';
      p.tag = sp.tag || null;
      if (isRiot && Array.isArray(sp.matches) && sp.matches.length) {
        var seen = {};
        sp.matches.forEach(function (m) { seen[m.d + m.t + m.champ] = true; });
        var extra = p.matches.filter(function (m) { return !seen[m.d + m.t + m.champ]; });
        /* v3.67.12 — 새 전적이 와서 예전 판이 기본 10판 밖으로 밀려나도, 이미 화면에 있던 판은
         * '더 받은 판'(siState.extra)에 남겨 목록에서 사라지지 않게 합니다.
         *  (이게 빠지면 1페이지 맨 끝 판이 사라져 2페이지 경계에서 한 판이 건너뛰어 보입니다.) */
        if (Array.isArray(p.riotMatches) && p.riotMatches.length) {
          try {
            var keepIds = {};
            sp.matches.forEach(function (m) { if (m.matchId) keepIds[m.matchId] = true; });
            var dropped = p.riotMatches.filter(function (m) { return m.matchId && !keepIds[m.matchId]; });
            if (dropped.length && siState.extra) {
              var exList = siState.extra[p.key] = siState.extra[p.key] || [];
              var haveIds = {};
              exList.concat(p.matches || []).forEach(function (m) { if (m && m.matchId) haveIds[m.matchId] = true; });
              dropped.forEach(function (m) {
                if (!haveIds[m.matchId]) { exList.push(m); haveIds[m.matchId] = true; }
              });
            }
          } catch (e) {}
        }
        /* 서버(Riot)가 준 최근 판은 matchId 가 있어 10명 상세를 열 수 있습니다.
         * 스냅샷에서 합쳐 둔 지난 기록과 구분하려고 따로 남깁니다(경기로그 인라인 상세용). */
        p.riotMatches = sp.matches.slice();
        p.matches = sp.matches.concat(extra).slice(0, 15);
      } else if (Array.isArray(sp.matches) && sp.matches.length) {
        /* 스냅샷 모드에서도 서버가 준 matchId 를 붙여 두면 매치업 배지를 표에 쓸 수 있습니다. */
        var bySig = {};
        sp.matches.forEach(function (m) { if (m.matchId) bySig[m.d + m.t + m.champ] = m.matchId; });
        p.matches.forEach(function (m) { var hit = bySig[m.d + m.t + m.champ]; if (hit) m.matchId = hit; });
      }
    });
    if (isRiot && data.fetchedAt) state.checked = new Date(data.fetchedAt);
  }

  function refreshLive() {
    if (!canUseApi()) {
      LIVE.offline = true;
      applyLiveStatus();
      return Promise.resolve();
    }
    /* v3.55.0 — 응답이 늦게 도착했을 때 언어가 엇갈리지 않게, 이 요청을 시작할 때의 화면 언어를 기억해 둡니다.
     *  (언어를 바꾸면 그 전 요청이 뒤늦게 도착해 다른 언어의 제목으로 덮어쓸 수 있습니다.) */
    var reqLang = lang();
    return Promise.all([
      LIVE.config ? Promise.resolve(LIVE.config) : apiGet('./api/config'),
      apiGet('./api/official?lang=' + reqLang, 'default'),
      apiGet('./api/solo'),
      apiGet('./api/live?lang=' + reqLang, 'default'),
      apiGet('./api/dk-youtube', 'default'),
      apiGet('./api/notices?lang=' + reqLang, 'default')
    ]).then(function (res) {
      var cfg = res[0], off = res[1], solo = res[2], live = res[3], dkYt = res[4], notes = res[5];
      var still = reqLang === lang();
      if (cfg && cfg.ok) LIVE.config = cfg;
      if (!cfg && !off && !solo) {
        LIVE.offline = true;
        applyLiveStatus();
        return;
      }
      if (!still) return;   /* 그사이 언어를 바꿨으면 이 응답은 버립니다(새 요청이 다시 받아 옵니다) */
      if (off) { LIVE.official = off; invalidateCalendar(); }
      if (live && live.ok) LIVE.live = live;
      if (dkYt) LIVE.dkYt = dkYt;
      if (dkYt && Array.isArray(dkYt.players)) LIVE.showtube = dkYt.players;
      if (notes && notes.ok && Array.isArray(notes.notices)) { LIVE.notices = notes.notices; invalidateCalendar(); }
      if (solo) { LIVE.solo = solo; if (solo.source) LIVE.soloSource = solo.source; mergeSolo(solo); }
      LIVE.lastSync = Date.now();
      renderAll();
      /* 투표 팝업은 화면이 뜬 뒤(0.9초) 열리므로, 서버 설정(b.stage 순위 포함)이
       * 나중에 도착하면 열려 있는 팝업을 한 번 더 그립니다. */
      var popNow = $('#votePop');
      if (popNow && !popNow.hidden) renderVotePop();
      applyLiveStatus();
      scheduleLivePoll();
      if (LIVE.config && LIVE.config.push && LIVE.config.push.ready) {
        syncPush(false);
        /* v3.67.3 — 앱을 열 때마다 구독이 살아 있는지 조용히 확인(하루 1회) */
        verifyPush();
      }
    });
  }

  /* LIVE NOW 카드는 방송 중이면 1분, 전원 오프라인이면 5분마다 확인합니다. */
  var livePollTimer = null;
  function scheduleLivePoll() {
    if (livePollTimer) clearTimeout(livePollTimer);
    livePollTimer = null;
    if (!canUseApi() || LIVE.offline) return;
    var liveNow = LIVE.live && LIVE.live.liveCount > 0;
    livePollTimer = setTimeout(function () {
      if (document.hidden) { scheduleLivePoll(); return; }
      apiGet('./api/live?lang=' + lang(), 'default').then(function (d) {
        if (d && d.ok) {
          var was = LIVE.live && LIVE.live.liveCount;
          LIVE.live = d;
          renderLiveHero();
          if (was !== d.liveCount) { renderBoard(); renderVideoStations(); }
        }
        scheduleLivePoll();
      });
    }, liveNow ? 60000 : 300000);
  }

  /* ---------- 웹 푸시 구독 ---------- */
  function urlB64(base64) {
    var pad = new Array(((4 - base64.length % 4) % 4) + 1).join('=');
    var b64 = (base64 + pad).replace(/-/g, '+').replace(/_/g, '/');
    var raw = atob(b64);
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  function prefsPayload() {
    return {
      solo: PLAYERS.filter(function (p) { return isPushOn(p.key); }).map(function (p) { return p.key; }),
      show: PLAYERS.filter(function (p) { return isPushOn(p.key); }).map(function (p) { return p.key; }),
      official: officialOn,
      live: liveAlerts,
      notice: noticeAlerts,
      /* v3.58.0 — 개별 글의 🌐 번역 보기와 독립인 전역 '자동 번역'은 이 기기 설정만 쓰고,
       * 스포일러 방지(결과 알림 끄기)만 서버 발송 단계에서 쓰도록 함께 보냅니다. */
      spoilerBlock: spoilerOn
    };
  }

  function postSubscription(force) {
    /* v3.67.29 — 안드로이드 네이티브 앱: 웹 구독 대신 FCM 토큰으로 등록합니다. */
    if (DK_NATIVE) {
      var nt = nativeToken();
      if (!nt) return Promise.resolve({ ok: false, renew: false });
      return nativePostSubscription(nativeSub(nt), force);
    }
    if (!LIVE.push.sub) return Promise.resolve({ ok: false, renew: false });
    /* v3.67.26 — force:true 면 서버가 사본 빠른 스킵을 건너뛰고 정본(dk:subs)에 확실히 저장 */
    var body = { subscription: LIVE.push.sub.toJSON(), prefs: prefsPayload(), lang: lang(), ua: navigator.userAgent };
    if (force === true) body.force = true;
    return fetch('./api/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (r) {
      /* 서버가 renew:true 를 주면 그 구독은 410 Gone 으로 이미 사라진 것입니다. */
      return r.json().catch(function () { return null; }).then(function (d) {
        return { ok: r.ok, renew: !!(d && d.renew === true) };
      });
    }).catch(function () { return { ok: false, renew: false }; });
  }

  function removeSubscription(sub) {
    var target = sub || LIVE.push.sub;
    if (!target) return Promise.resolve(false);
    return fetch('./api/subscribe', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: target.endpoint })
    }).then(function (r) { return r.ok; }).catch(function () { return false; });
  }

  /* v3.65.3 — 같은 구독 정보를 90초마다 다시 올리지 않기 위한 지문(endpoint·keys·prefs·lang).
   *  예전엔 90초 풀링마다 POST /api/subscribe 가 나가 서버가 구독자 목록(약 0.5MB)을
   *  매번 읽고 통째로 다시 썼습니다(Upstash 대역폭의 대부분).
   *  이제 이번 방문에서 이미 올린 내용과 같으면 POST 를 건너뜁니다 —
   *  앱을 열 때 1회, 알림 설정·언어를 바꿀 때 1회만 실제로 보냅니다.
   *  (만료(410) 구독 교체 확인도 앱을 열 때 1회는 지금과 같습니다.) */
  function pushFingerprint(data) {
    var p = prefsPayload();
    var d = data || {};
    var keys = d.keys ? [String(d.keys.p256dh || ''), String(d.keys.auth || '')] : [];
    return JSON.stringify({
      endpoint: String(d.endpoint || ''),
      keys: keys,
      solo: p.solo || [], show: p.show || [],
      official: !!p.official, live: !!p.live, notice: !!p.notice, spoiler: !!p.spoilerBlock,
      lang: lang()
    });
  }

  /* 브라우저에 남은 만료 구독을 버리고 새 구독을 받습니다.
   * pushManager.subscribe() 는 기존 구독이 있으면 InvalidStateError 를 내므로 먼저 unsubscribe 합니다. */
  function renewPushSubscription(reg, old) {
    var prev = old || LIVE.push.sub;
    var drop = (prev && typeof prev.unsubscribe === 'function')
      ? Promise.resolve(prev.unsubscribe()).catch(function () { return false; })
      : Promise.resolve(false);
    return drop.then(function () {
      LIVE.push.sub = null;
      return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64(LIVE.config.push.publicKey) });
    });
  }

  /* ---------- v3.67.29 안드로이드 네이티브 앱(FCM) 구독 저장·동기화 ---------- */
  function nativePostSubscription(sub, force) {
    if (!sub || !sub.fcmToken) return Promise.resolve({ ok: false, renew: false });
    var body = {
      fcmToken: sub.fcmToken, endpoint: sub.endpoint, platform: 'android-fcm',
      prefs: prefsPayload(), lang: lang(), ua: (navigator.userAgent || '') + ' DKAndroid'
    };
    if (force === true) body.force = true;
    return fetch('./api/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (d) {
        return { ok: r.ok && !!(d && d.ok !== false), renew: !!(d && d.renew === true), data: d || null };
      });
    }).catch(function () { return { ok: false, renew: false, data: null }; });
  }
  function nativeRemoveSubscription(sub) {
    var t = sub || LIVE.push.sub;
    if (!t) return Promise.resolve(false);
    return fetch('./api/subscribe', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: t.endpoint, fcmToken: t.fcmToken })
    }).then(function (r) { return r.ok; }).catch(function () { return false; });
  }
  function nativeSave(sub, allowRenew, force) {
    if (!sub || !sub.fcmToken) return Promise.resolve(false);
    LIVE.push.sub = sub;
    LIVE.push.state = 'subscribed';
    var fp = pushFingerprint({ endpoint: sub.endpoint, keys: null });
    if (!force && LIVE.push.sentFp === fp) { applyLiveStatus(); return Promise.resolve(true); }
    return nativePostSubscription(sub, force).then(function (res) {
      if (res.renew && allowRenew) {
        /* 만료(UNREGISTERED) 토큰 → FCM 토큰을 새로 받아 다시 등록합니다. */
        return nativeRequestToken(true).then(function (t) {
          if (!t) { LIVE.push.state = 'error'; applyLiveStatus(); return false; }
          return nativeSave(nativeSub(t), false, true);
        });
      }
      if (res.ok) {
        LIVE.push.sentFp = fp;
        LIVE.push.state = 'subscribed';
        markPushVerified(sub.endpoint);
        applyLiveStatus();
        return true;
      }
      LIVE.push.state = 'error';
      applyLiveStatus();
      return false;
    }).catch(function () { return false; });
  }
  function nativeSyncPush(interactive) {
    var cfg = LIVE.config;
    if (!DK_NATIVE || !cfg || !cfg.push || !cfg.push.ready || !cfg.store || !cfg.store.durable) return Promise.resolve(false);
    var any = pushAlertsOn();
    return nativeRequestToken(false).then(function (token) {
      if (!token) { LIVE.push.state = any ? 'error' : 'idle'; applyLiveStatus(); return false; }
      var sub = nativeSub(token);
      LIVE.push.sub = sub;
      if (!any) {
        /* 알림을 모두 끈 기기: 서버 목록에서 지우는 것도 이번 방문에 1회만 */
        if (LIVE.push.sentFp === 'del:' + sub.endpoint) { LIVE.push.state = 'unsubscribed'; applyLiveStatus(); return true; }
        return nativeRemoveSubscription(sub).then(function (done) {
          if (done) LIVE.push.sentFp = 'del:' + sub.endpoint;
          LIVE.push.state = 'unsubscribed';
          applyLiveStatus();
          return true;
        });
      }
      var perm = nativePerm();
      if (perm === 'granted') return nativeSave(sub, true);
      if (interactive) {
        return nativeRequestPermission().then(function (p) {
          if (p !== 'granted') { LIVE.push.state = p === 'denied' ? 'denied' : 'idle'; applyLiveStatus(); return false; }
          return nativeSave(sub, true);
        });
      }
      LIVE.push.state = perm === 'denied' ? 'denied' : 'idle';
      applyLiveStatus();
      return false;
    });
  }

  function syncPush(interactive, retried) {
    if (DK_NATIVE) return nativeSyncPush(interactive);
    var cfg = LIVE.config;
    if (!LIVE.push.supported || !cfg || !cfg.push || !cfg.push.ready || !cfg.store || !cfg.store.durable) return Promise.resolve(false);
    var any = prefsPayload().solo.length > 0 || prefsPayload().show.length > 0 || officialOn || liveAlerts || noticeAlerts;
    var perm = ('Notification' in window) ? Notification.permission : 'denied';

    function save(reg, sub, allowRenew) {
      LIVE.push.sub = sub;
      if (!sub) { applyLiveStatus(); return false; }
      var info = (sub && typeof sub.toJSON === 'function') ? sub.toJSON() : sub;
      if (!any) {
        /* 알림을 모두 끈 기기: 서버 목록에서 지우는 것도 이번 방문에 1회만 합니다. */
        if (LIVE.push.sentFp === 'del:' + String(info.endpoint || '')) {
          LIVE.push.state = 'unsubscribed';
          applyLiveStatus();
          return Promise.resolve(true);
        }
        return removeSubscription(sub).then(function (done) {
          if (done) LIVE.push.sentFp = 'del:' + String(info.endpoint || '');
          LIVE.push.state = 'unsubscribed';
          applyLiveStatus();
          return true;
        });
      }
      LIVE.push.state = 'subscribed';
      /* v3.65.3 — 이번 방문에서 이미 올린 내용과 같으면 서버에 다시 보내지 않습니다. */
      var fp = pushFingerprint(info);
      if (LIVE.push.sentFp === fp) { applyLiveStatus(); return Promise.resolve(true); }
      return postSubscription().then(function (res) {
        /* 만료(410) 구독은 브라우저에 그대로 남아 있어 getSubscription() 이 계속 돌려줍니다.
         * 서버가 renew:true 로 알려 주면 한 번만 새 구독으로 바꿔 다시 저장합니다(무한 반복 방지). */
        if (res.renew && allowRenew) {
          return renewPushSubscription(reg, sub).then(function (fresh) {
            return save(reg, fresh, false);
          }).catch(function () {
            LIVE.push.state = 'error';
            applyLiveStatus();
            return false;
          });
        }
        if (res.ok) LIVE.push.sentFp = fp;
        else LIVE.push.state = 'error';
        applyLiveStatus();
        return res.ok;
      });
    }

    return navigator.serviceWorker.ready.then(function (reg) {
      return reg.pushManager.getSubscription().then(function (existing) {
        if (existing) return save(reg, existing, !retried);
        if (!any) { LIVE.push.sub = null; applyLiveStatus(); return false; }
        if (perm !== 'granted' && !(interactive && perm === 'default')) return false;
        var ask = (perm === 'default' && interactive)
          ? Promise.resolve(Notification.requestPermission()).catch(function () { return 'denied'; })
          : Promise.resolve(perm);
        return ask.then(function (p) {
          if (p !== 'granted') { LIVE.push.state = (p === 'denied') ? 'denied' : LIVE.push.state; return false; }
          return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64(cfg.push.publicKey) })
            .then(function (fresh) { return save(reg, fresh, !retried); });
        });
      });
    }).catch(function () { return false; });
  }

  /* ---------- v3.67.3 🔔 푸시 구독 자동 점검 — [테스트 알림] 없이도 스스로 다시 잇기 ----------
   *  수아 님 요청(12-14): 앱을 열 때마다 버튼을 누르지 않아도 만료(410 Gone)·유실된 구독을 찾아
   *  조용히 다시 등록합니다.
   *  · 조건: 알림 권한 granted + 알림 1개 이상 켜짐 + 브라우저 구독 있음
   *  · 하루 1회 · endpoint 가 바뀌었을 때만 GET /api/subscribe?endpoint= 로 확인(새로고침마다 토큰을 갈아엎지 않음)
   *  · missing  → 지금 구독 그대로 POST (endpoint 유지)
   *  · gone     → unsubscribe → subscribe → POST (새 구독으로 교체)
   *  · 서버·저장소가 잠시 안 되는 날은 아무것도 하지 않고 다음 날 다시 (조용히) */
  var PUSH_VERIFY_KEY = 'dk.signal.push.verify.v2';   /* v3.67.26 — 이번 배포 기기는 1회 정본 검증을 바로 */
  function pushAlertsOn() {
    var p = prefsPayload();
    return p.solo.length > 0 || p.show.length > 0 || officialOn || liveAlerts || noticeAlerts;
  }
  function pushVerifyLast() {
    var v = store.get(PUSH_VERIFY_KEY, null);
    if (!v) return null;
    try { v = JSON.parse(v); } catch (e) { return null; }
    return (v && typeof v === 'object') ? v : null;
  }
  function markPushVerified(ep) {
    try { store.set(PUSH_VERIFY_KEY, JSON.stringify({ ep: String(ep || ''), at: Date.now() })); } catch (e) {}
  }
  function checkPushOnServer(ep) {
    /* v3.67.26 — truth=1: 사본이 아니라 정본(dk:subs) 기준으로 확인 */
    return fetch('./api/subscribe?endpoint=' + encodeURIComponent(ep) + '&truth=1&_=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.json().catch(function () { return null; }); })
      .catch(function () { return null; });
  }
  /* 현재 구독을 그대로 서버에 올립니다(만료 응답이면 한 번 새 구독으로 교체). */
  function pushSaveNow(reg, sub, allowRenew, force) {
    if (DK_NATIVE) return nativeSave(sub || nativeSub(nativeToken()), allowRenew, force);
    LIVE.push.sub = sub;
    return postSubscription(force).then(function (res) {
      if (res && res.renew && allowRenew) {
        return renewPushSubscription(reg, sub).then(function (fresh) {
          return pushSaveNow(reg, fresh, false, force);
        });
      }
      if (res && res.ok) {
        try { LIVE.push.sentFp = pushFingerprint(sub.toJSON()); } catch (e) {}
        LIVE.push.state = 'subscribed';
        markPushVerified(sub.endpoint);
        applyLiveStatus();
        return true;
      }
      LIVE.push.state = 'error';
      applyLiveStatus();
      return false;
    }).catch(function () { return false; });
  }
  function verifyPush(force) {
    if (LIVE.push.verifying) return LIVE.push.verifying;
    var cfg = LIVE.config;
    var DKPS = window.DKPS;
    /* v3.67.29 — 안드로이드 네이티브 앱(FCM): fcm://<token> 으로 하루 1회 서버 정본 확인·재등록 */
    if (DK_NATIVE) {
      if (!cfg || !cfg.push || !cfg.push.ready || !cfg.store || !cfg.store.durable) return Promise.resolve(false);
      if (nativePerm() !== 'granted') return Promise.resolve(false);
      if (!pushAlertsOn()) return Promise.resolve(false);
      var lastN = pushVerifyLast();
      var runN = nativeRequestToken(false).then(function (token) {
        if (!token) return false;
        var subN = nativeSub(token);
        LIVE.push.sub = subN;
        if (!force && (!DKPS || !DKPS.due(lastN, subN.endpoint, Date.now()))) return false;
        return checkPushOnServer(subN.endpoint).then(function (d) {
          var status = DKPS ? DKPS.statusOf(d) : '';
          if (!status) return false;
          if (status === 'registered') { markPushVerified(subN.endpoint); return true; }
          var what = DKPS ? DKPS.plan({ status: status, permission: 'granted', alerts: true, hasSub: true }) : 'reregister';
          if (what === 'renew') {
            return nativeRequestToken(true).then(function (t) { return t ? nativeSave(nativeSub(t), false, true) : false; });
          }
          if (what === 'reregister') return nativeSave(subN, true, true);
          return false;
        });
      }).catch(function () { return false; });
      LIVE.push.verifying = runN.then(function (done) { LIVE.push.verifying = null; return done; });
      return LIVE.push.verifying;
    }
    if (!LIVE.push.supported || !cfg || !cfg.push || !cfg.push.ready || !cfg.store || !cfg.store.durable) return Promise.resolve(false);
    if (('Notification' in window) && Notification.permission !== 'granted') return Promise.resolve(false);
    if (!pushAlertsOn()) return Promise.resolve(false);
    var last = pushVerifyLast();
    var run = navigator.serviceWorker.ready.then(function (reg) {
      return reg.pushManager.getSubscription().then(function (sub) {
        if (!sub || !sub.endpoint) return false;
        if (!force && (!DKPS || !DKPS.due(last, sub.endpoint, Date.now()))) return false;
        return checkPushOnServer(sub.endpoint).then(function (d) {
          var status = DKPS ? DKPS.statusOf(d) : '';
          if (!status) return false;                       /* 서버·저장소 문제 — 다음 기회에 */
          if (status === 'registered') {                   /* 멀쩡함 — 오늘은 확인 끝 */
            markPushVerified(sub.endpoint);
            return true;
          }
          var what = DKPS ? DKPS.plan({ status: status, permission: 'granted', alerts: true, hasSub: true }) : 'reregister';
          if (what === 'renew') {
            return renewPushSubscription(reg, sub).then(function (fresh) { return pushSaveNow(reg, fresh, false, true); })
              .catch(function () { return false; });
          }
          /* v3.67.26 — 정본에서 빠진 구독 복구는 force 로 사본 스킵을 건너뛰고 확실히 저장 */
          if (what === 'reregister') return pushSaveNow(reg, sub, true, true);
          return false;
        });
      });
    }).catch(function () { return false; });
    LIVE.push.verifying = run.then(function (done) { LIVE.push.verifying = null; return done; });
    return LIVE.push.verifying;
  }
  /* 검증·디버깅용 — 앱 화면에는 영향이 없습니다. */
  window.DKPUSH = { verify: verifyPush, last: pushVerifyLast, mark: markPushVerified, alertsOn: pushAlertsOn, native: DK_NATIVE };

  /* ---------- v3.67.28 🔔 알림 진단 — 서버 명단(dk:subs) 등록 상태 박스 · 앱 닫고 10초 뒤 테스트 ----------
   *  수아 님 확정 시안(downloads/dk-push-diag-mockup.png):
   *   알림 설정 시트 하단에 [테스트 알림 보내기](3초) 옆 [앱 닫고 10초 뒤 테스트](10초 지연)를 두고,
   *   시트를 열 때마다 GET /api/subscribe?endpoint=…&truth=1 로 정본 명단(dk:subs)을 확인해 보여 줍니다.
   *   registered → 민트 박스(✓ 등록 확인됨 + 서버에 저장된 켜진 알림 요약 + 마지막 확인 시각)
   *   missing    → 경고 박스 + [지금 다시 등록] → 지금 구독 그대로 force:true POST
   *   gone(410)  → 경고 박스 + [지금 다시 등록] → unsubscribe → subscribe → POST
   *   nosub      → 경고 박스 + [지금 다시 등록] → 권한 요청·새 구독 → POST
   *  알림을 하나도 안 켠 기기에는 [지금 다시 등록] 대신 안내만 보여 줍니다. */
  var PDIAG = { state: 'loading', data: null, at: 0, busy: false, seq: 0, timer: null, retry: null };

  function alertSheetOpen() {
    var host = $('#alertSheet');
    return !!(host && !host.hidden);
  }

  /* 시트가 열려 있을 때만 · 토글·재등록처럼 구독 상태가 바뀐 뒤 한 번만 다시 조회(연타 합침) */
  function schedulePushDiagRefresh(ms) {
    if (!alertSheetOpen()) return;
    if (PDIAG.timer) clearTimeout(PDIAG.timer);
    PDIAG.timer = setTimeout(function () {
      PDIAG.timer = null;
      if (alertSheetOpen()) refreshPushDiag();
    }, ms || 900);
  }

  /* 서버에 저장된 이 기기의 알림 설정(prefs) → 한 줄 요약 */
  function pushDiagPrefsText(prefs) {
    var p = prefs || {};
    var solo = Array.isArray(p.solo) ? p.solo : [];
    var on = PLAYERS.filter(function (pl) { return solo.indexOf(pl.key) > -1; });
    var allSolo = on.length === PLAYERS.length;
    var official = p.official !== false;
    var live = p.live !== false;
    var notice = p.notice !== false;
    var sum;
    if (allSolo && official && live && notice) {
      sum = T('diag.sumAll');
    } else {
      var parts = [];
      if (on.length) parts.push(allSolo ? T('diag.soloAll') : T('diag.soloNames', { names: on.map(pName).join(' · ') }));
      if (official) parts.push(T('diag.official'));
      if (live) parts.push(T('diag.live'));
      if (notice) parts.push(T('diag.notice'));
      sum = parts.length ? parts.join(' · ') + ' ON' : T('diag.sumNone');
    }
    if (p.spoilerBlock === true) sum += ' · ' + T('diag.sumSpoiler');
    return sum;
  }

  function renderPushDiag() {
    var box = $('#pushDiag');
    if (!box) return;
    var st = PDIAG.state;
    if (st === 'off') { box.hidden = true; return; }
    box.hidden = false;
    var mode = 'checking';
    var titleKey = 'diag.loading';
    var subText = '';
    var showAct = false;
    if (st === 'registered') {
      mode = 'ok';
      titleKey = 'diag.okTitle';
      subText = pushDiagPrefsText(PDIAG.data && PDIAG.data.prefs) + ' (' + T('diag.checked', { time: relTime(PDIAG.at) }) + ')';
    } else if (st === 'missing' || st === 'gone' || st === 'nosub') {
      mode = 'warn';
      titleKey = 'diag.warnTitle';
      if (st === 'nosub') subText = T('diag.noSub');
      showAct = true;
      if (!pushAlertsOn()) { subText = T('diag.noAlerts'); showAct = false; }
    } else if (st === 'denied') {
      mode = 'warn';
      titleKey = 'diag.warnTitle';
      subText = T('diag.permDenied');
    } else if (st === 'error') {
      mode = 'warn';
      titleKey = 'diag.errorTitle';
      subText = T('diag.errorSub');
    }
    box.setAttribute('data-mode', mode);
    var ico = $('#pushDiagIco');
    if (ico) ico.textContent = mode === 'ok' ? '✓' : (mode === 'warn' ? '!' : '…');
    var title = $('#pushDiagTitle');
    if (title) title.textContent = T(titleKey);
    var sub = $('#pushDiagSub');
    if (sub) { sub.textContent = subText; sub.hidden = !subText; }
    var act = $('#pushDiagAct');
    if (act) act.hidden = !showAct;
    if (showAct) {
      var fix = $('#pushDiagFix');
      if (fix) { fix.disabled = !!PDIAG.busy; fix.textContent = T(PDIAG.busy ? 'diag.fixing' : 'diag.fix'); }
      var hint = $('#pushDiagFixHint');
      if (hint) hint.textContent = T('diag.fixHint');
    }
  }

  /* 시트를 열 때마다 · 다시 등록 뒤 · 토글을 바꾼 뒤 → 서버 정본(dk:subs)에 이 기기가 있는지 조회 */
  function refreshPushDiag() {
    var box = $('#pushDiag');
    if (!box) return Promise.resolve(null);
    if (PDIAG.timer) { clearTimeout(PDIAG.timer); PDIAG.timer = null; }
    if (PDIAG.retry) { clearTimeout(PDIAG.retry); PDIAG.retry = null; }
    if (window.__DK_PREVIEW__) { PDIAG.state = 'off'; renderPushDiag(); return Promise.resolve(null); }
    var cfg = LIVE.config;
    /* 서버 푸시 자체가 아직 없는 환경(저장소·VAPID 없음)이면 박스 대신 기존 안내(pushStatus)만 보여 줍니다. */
    if (cfg && (!cfg.push || !cfg.push.ready || !cfg.store || !cfg.store.durable)) {
      PDIAG.state = 'off'; PDIAG.data = null; PDIAG.at = 0; renderPushDiag();
      return Promise.resolve(null);
    }
    if (!cfg) {
      /* 설정을 아직 못 불러온 순간이면 잠깐 뒤 한 번 더 */
      PDIAG.state = 'loading'; renderPushDiag();
      PDIAG.retry = setTimeout(function () { PDIAG.retry = null; if (alertSheetOpen()) refreshPushDiag(); }, 1200);
      return Promise.resolve(null);
    }
    var seq = ++PDIAG.seq;
    if (!PDIAG.busy) { PDIAG.state = 'loading'; renderPushDiag(); }
    return currentSubscription().then(function (sub) {
      if (seq !== PDIAG.seq) return null;
      var perm = DK_NATIVE
        ? (nativePerm() === 'default' ? 'denied' : nativePerm())
        : (('Notification' in window) ? Notification.permission : 'denied');
      /* 브라우저 구독 전 · 권한 꺼짐 · 미지원은 서버에 묻기 전에 바로 판정 */
      var pre = window.DKPS ? window.DKPS.diagState({ unsupported: !LIVE.push.supported, permission: perm, hasSub: !!sub }) : '';
      if (pre === 'off' || pre === 'denied' || pre === 'nosub') {
        PDIAG.state = pre; PDIAG.data = null; PDIAG.at = Date.now(); renderPushDiag();
        return null;
      }
      return checkPushOnServer(sub.endpoint).then(function (d) {
        if (seq !== PDIAG.seq) return null;
        var st = window.DKPS ? window.DKPS.diagState({ permission: perm, hasSub: true, res: d }) : 'error';
        PDIAG.state = st;
        PDIAG.data = d || null;
        PDIAG.at = Date.now();
        renderPushDiag();
        return d;
      });
    }).catch(function () {
      if (seq !== PDIAG.seq) return null;
      PDIAG.state = 'error'; PDIAG.data = null; PDIAG.at = Date.now(); renderPushDiag();
      return null;
    });
  }

  /* [지금 다시 등록] — gone 이면 새 구독으로 교체, missing 이면 지금 구독 그대로 정본에 force 저장,
   * 구독이 아직 없으면 권한 요청·새 구독 → 저장. 끝나면 상태 박스를 다시 조회해 갱신합니다. */
  function pushDiagFixNow() {
    if (PDIAG.busy) return;
    var st = PDIAG.state;
    if (st !== 'missing' && st !== 'gone' && st !== 'nosub') return;
    if (!pushAlertsOn()) { setNote(T('diag.noAlerts'), true); return; }
    PDIAG.busy = true;
    setNote('');
    renderPushDiag();
    var finish = function (ok) {
      PDIAG.busy = false;
      if (!ok) setNote(T('diag.fixFail'), true);
      return refreshPushDiag();
    };
    /* v3.67.29 — 안드로이드 네이티브 앱(FCM): 토큰 새로 받기 · 시스템 알림 권한 요청 · force 재등록 */
    if (DK_NATIVE) {
      var runN;
      if (st === 'gone') {
        /* 만료(UNREGISTERED) 토큰 → FCM 토큰을 새로 받아 다시 등록 */
        runN = nativeRequestToken(true).then(function (t) {
          if (!t) return false;
          return nativeRequestPermission().then(function (p) {
            if (p !== 'granted') return false;
            return nativeSave(nativeSub(t), false, true);
          });
        });
      } else if (st === 'nosub') {
        runN = nativeRequestPermission().then(function (p) {
          if (p !== 'granted') return false;
          return nativeRequestToken(false).then(function (t) {
            return t ? nativeSave(nativeSub(t), true, true) : false;
          });
        });
      } else {
        /* missing → 지금 FCM 토큰 그대로 정본에 force 저장 */
        runN = nativeRequestToken(false).then(function (t) {
          if (!t) return false;
          return nativeSave(nativeSub(t), true, true);
        });
      }
      runN.then(function (ok) { return finish(!!ok); }).catch(function () { return finish(false); });
      return;
    }
    var run = navigator.serviceWorker.ready.then(function (reg) {
      return reg.pushManager.getSubscription().then(function (sub) {
        if (st === 'gone' && sub) {
          /* 만료(410) 구독 → 버리고 새 구독으로 교체한 뒤 서버에 저장 */
          return renewPushSubscription(reg, sub).then(function (fresh) {
            return pushSaveNow(reg, fresh, false, true);
          });
        }
        if (!sub) {
          /* 아직 구독 전 → 권한 요청·새 구독 → 서버 저장 */
          return syncPush(true).then(function () {
            return LIVE.push.state === 'subscribed' && !!LIVE.push.sub;
          });
        }
        /* missing → 지금 구독 그대로 정본 대조(force)로 다시 저장. 그새 만료됐으면 renew 로 이어집니다. */
        return pushSaveNow(reg, sub, true, true);
      });
    }).catch(function () { return false; });
    run.then(function (ok) { return finish(!!ok); });
  }

  if (window.DKPUSH) {
    window.DKPUSH.diag = {
      refresh: refreshPushDiag,
      fix: pushDiagFixNow,
      state: function () { return { state: PDIAG.state, busy: PDIAG.busy, at: PDIAG.at, data: PDIAG.data }; }
    };
  }

  /* ---------- 전체 렌더 ---------- */
  /* ---------- 운영자 한 줄 공지 (/api/config → banner) ---------- */
  function renderLineNotice() {
    var host = $('#lineNotice');
    var textEl = $('#lineNoticeText');
    if (!host || !textEl) return;
    var b = LIVE.config && LIVE.config.banner;
    var text = b && b.enabled && b.text ? String(b.text).trim() : '';
    if (!text) {
      host.hidden = true;
      textEl.textContent = '';
      return;
    }
    textEl.textContent = text;
    host.title = text;
    host.hidden = false;
  }

  /* ---------- v3.67.31 📱 안드로이드 전용 앱(APK) 출시 안내 ----------
   *  · 안드로이드 웹 접속자에게만 보입니다 — UA 에 Android 가 있어야 하고,
   *    네이티브 APK 앱(DK_NATIVE · window.DKAndroid) 안에서는 절대 보이지 않습니다.
   *    iOS · PC 등 비-안드로이드 기기도 숨김.
   *  · 위치 1 홈 상단 슬림 배너(#androidApkBanner): [×]로 7일 숨김 (localStorage dk.signal.apkbanner.hide = 만료 시각 ms).
   *  · 위치 2 알림 설정 시트 안내 카드(#androidApkCard): 닫기 없이 항상 표시. */
  var APK_HIDE_KEY = 'dk.signal.apkbanner.hide';
  var APK_HIDE_DAYS = 7;
  var APK_HIDE_MS = APK_HIDE_DAYS * 24 * 3600 * 1000;

  function shouldShowAndroidApkBanner() {
    if (typeof DK_NATIVE !== 'undefined' && DK_NATIVE) return false;
    if (typeof window.DKAndroid !== 'undefined' && window.DKAndroid) return false;
    return /Android/i.test(navigator.userAgent || '');
  }

  function androidApkBannerHidden() {
    var until = Number(store.get(APK_HIDE_KEY, 0));
    return isFinite(until) && until > Date.now();
  }

  function renderAndroidApkBanner() {
    var show = shouldShowAndroidApkBanner();
    var bn = $('#androidApkBanner');
    if (bn) bn.hidden = !show || androidApkBannerHidden();
    var card = $('#androidApkCard');
    if (card) card.hidden = !show;
  }

  function hideAndroidApkBanner() {
    store.set(APK_HIDE_KEY, String(Date.now() + APK_HIDE_MS));
    renderAndroidApkBanner();
  }

  if (typeof window !== 'undefined') {
    window.DKAPK = {
      shouldShow: shouldShowAndroidApkBanner,
      render: renderAndroidApkBanner,
      hide: hideAndroidApkBanner,
      hideKey: APK_HIDE_KEY,
      hideDays: APK_HIDE_DAYS
    };
  }

  function renderAll() {
    renderLineNotice();
    renderAndroidApkBanner();
    renderPills();
    renderEvents();
    renderVotes();
    renderDdayBanner();
    renderHomeCards();
    renderVideoPanel();
    renderCheer();
    renderSolo();
    renderLogIg();
    renderMatchLog();
    renderRoster();
    renderOfficial();
    renderOfficialView();
    renderRecords();
    fcRenderFanCheer();
    renderCheerBanner();
    renderNotify();
    renderNotifBell();
    /* 지난 알림 시트를 열어 둔 채 언어를 바꾸면 목록·문구도 바로 새 언어로 */
    var nfOpenHub = $('#notifHub');
    if (nfOpenHub && !nfOpenHub.hidden) renderNotifHub();
    renderSurveyBanner();
  }

  /* ---------- 이벤트 ---------- */
  document.addEventListener('click', function (e) {
    /* v3.38.0 30초 팬 설문 — 배너(진입) · 시트(문항) · 제출 */
    if (e.target.closest('#svBnGo')) { openSurvey(); return; }
    if (e.target.closest('#svBnHide')) { dismissSurveyToday(); return; }
    if (e.target.closest('#svClose, #svVeil')) { closeSurvey(); return; }
    var svQ1Btn = e.target.closest('[data-sv-q1]');
    if (svQ1Btn) { svToggleQ1(svQ1Btn.getAttribute('data-sv-q1')); return; }
    var svQ2Btn = e.target.closest('[data-sv-q2]');
    if (svQ2Btn) { svSetQ2(svQ2Btn.getAttribute('data-sv-q2')); return; }
    var svQ3Btn = e.target.closest('[data-sv-q3]');
    if (svQ3Btn) { svSetQ3(svQ3Btn.getAttribute('data-sv-q3')); return; }
    var svTrBtn = e.target.closest('[data-sv-tr]');
    if (svTrBtn) { svSetTr(svTrBtn.getAttribute('data-sv-tr')); return; }
    if (e.target.closest('#svSubmit')) { svSubmit(); return; }

    /* v3.61.0 — 홈 한 줄 통합 안내 칩(설문 · 투표 · 티켓팅) */
    var gdChip = e.target.closest('[data-gd]');
    if (gdChip) {
      var gd = gdChip.getAttribute('data-gd');
      if (gd === 'survey') { openSurvey(); return; }
      if (gd === 'vote') { openVotePop(); return; }
      if (gd === 'game') { openTicketGame(); return; }
    }
    /* 인게임 배지·칩을 누르면 양 팀 챔피언 시트를 엽니다 (타일 선택보다 먼저) */
    var liveHit = e.target.closest('[data-live]');
    if (liveHit) {
      e.preventDefault();
      e.stopPropagation();
      openLive(liveHit.getAttribute('data-live'));
      return;
    }
    var lgDone = e.target.closest('#lgClose, #lgVeil');
    if (lgDone) { closeLive(); return; }
    /* 홈 알림 카드의 '선수별 솔랭 알림 · 테스트 알림' → 알림 설정 시트 */
    /* 요약 카드 시트: 다크/라이트 테마 */
    var scThemeBtn = e.target.closest('[data-sc-theme]');
    if (scThemeBtn) {
      setScTheme(scThemeBtn.getAttribute('data-sc-theme'));
      renderSummaryPreview();
      return;
    }
    var sheetOpen = e.target.closest('[data-sheet]');
    if (sheetOpen) { openAlertSheet(); return; }
    if (e.target.closest('#alertSheetClose, #alertSheetVeil')) { closeAlertSheet(); return; }
    /* v3.67.31 📱 안드로이드 앱 출시 배너 [×] — 이 기기에서 7일 숨김 */
    if (e.target.closest('#androidApkBannerClose')) { hideAndroidApkBanner(); return; }
    /* v3.24.0 지난 알림(알림 보관함): 🔔 → 시트 · 선수 필터 · 전체 읽음 · 알림 설정 · 항목 이동 */
    if (e.target.closest('#notifBell')) { openNotifHub(); return; }
    if (e.target.closest('#nfClose, #notifHubVeil')) { closeNotifHub(); return; }
    if (e.target.closest('#nfReadAll')) { nfMarkAllRead(); return; }
    /* v3.47.0 — 개별 숨김(×) · 전체/현재 목록 비우기 · 되돌리기 · 숨긴 알림 다시 보기 */
    var nfHideBtn = e.target.closest('[data-nf-hide]');
    if (nfHideBtn) { nfHideOne(nfHideBtn.getAttribute('data-nf-hide')); return; }
    if (e.target.closest('#nfClearAll')) { nfHideShown(); return; }
    if (e.target.closest('#nfToastUndo')) { nfUndoNow(); return; }
    if (e.target.closest('#nfRestore')) { nfRestoreAll(); return; }
    if (e.target.closest('#nfSettings')) { closeNotifHub(); openAlertSheet(); return; }
    var nfChipBtn = e.target.closest('[data-nf-player]');
    if (nfChipBtn) {
      notifState.player = nfChipBtn.getAttribute('data-nf-player') || 'all';
      notifState.limit = NF_PAGE;
      renderNotifHub();
      return;
    }
    if (e.target.closest('[data-nf-more]')) {
      notifState.limit += NF_PAGE;
      var nfListEl = $('#nfList');
      var prevTop = nfListEl ? nfListEl.scrollTop : 0;
      renderNotifHub();
      /* 이어 붙인 뒤에도 보던 자리가 튀지 않게 */
      if (nfListEl) nfListEl.scrollTop = prevTop;
      return;
    }
    var nfItemBtn = e.target.closest('[data-nf-go]');
    if (nfItemBtn) { nfGo(nfItemBtn.getAttribute('data-nf-go')); return; }
    /* 5인 다가오는 기념일: 전체 | 🎉 데뷔일 | 🎂 생일 */
    var anViewBtn = e.target.closest('[data-an-view]');
    if (anViewBtn) {
      setAnniView(anViewBtn.getAttribute('data-an-view'));
      return;
    }
    /* 영상 탭: 생중계 | 공식 유튜브 | 아카이브 | 팬튜브 (v3.29.0) */
    var vidViewBtn = e.target.closest('[data-video-view]');
    if (vidViewBtn) {
      setVideoView(vidViewBtn.getAttribute('data-video-view'));
      return;
    }
    /* 일정&투표: 리스트 | 캘린더 전환 · 필터 · 달 이동 · 날짜 선택 */
    var viewBtn = e.target.closest('[data-official-view]');
    if (viewBtn) {
      calState.view = officialViewName(viewBtn.getAttribute('data-official-view'));
      store.set(OFFICIAL_VIEW_KEY, calState.view);
      renderOfficialView();
      return;
    }
    var calCat = e.target.closest('[data-cal-cat]');
    if (calCat) {
      calState.cat = calCat.getAttribute('data-cal-cat');
      $$('#calFilters .cal-chip').forEach(function (c) {
        c.classList.toggle('is-on', c === calCat);
        c.setAttribute('aria-pressed', String(c === calCat));
      });
      renderCalendar();
      return;
    }
    if (e.target.closest('#calPrev') || e.target.closest('#calNext')) {
      var step = e.target.closest('#calNext') ? 1 : -1;
      var stepDate = new Date(calState.year, calState.month + step, 1);
      calState.year = stepDate.getFullYear();
      calState.month = stepDate.getMonth();
      renderCalendar();
      return;
    }
    if (e.target.closest('#calToday')) {
      var nowDay = new Date();
      calState.year = nowDay.getFullYear();
      calState.month = nowDay.getMonth();
      calState.sel = ymd(nowDay);
      renderCalendar();
      return;
    }
    if (e.target.closest('#calToList')) {
      calState.view = 'list';
      store.set(OFFICIAL_VIEW_KEY, 'list');
      renderOfficialView();
      return;
    }
    var calDayBtn = e.target.closest('[data-cal-day]');
    if (calDayBtn) {
      var picked = dateOf(calDayBtn.getAttribute('data-cal-day'));
      if (!picked) return;
      calState.sel = ymd(picked);
      if (picked.getFullYear() !== calState.year || picked.getMonth() !== calState.month) {
        calState.year = picked.getFullYear();
        calState.month = picked.getMonth();
      }
      renderCalendar();
      /* 아래 SELECTED DAY 카드까지 내려가지 않아도 되게 그 자리에서 상세 팝업을 엽니다. */
      openCalSheet(ymd(picked));
      return;
    }
    if (e.target.closest('#calSheetClose, #calSheetVeil')) { closeCalSheet(); return; }
    /* 팝업 안의 '밴픽 보기·공지 보기·투표하기'를 누르면 팝업은 닫고 그 동작으로 넘어갑니다. */
    if (e.target.closest('#calSheet .cal-day-go')) closeCalSheet();
    var langBtn = e.target.closest('[data-lang]');
    if (langBtn) {
      var code = langBtn.getAttribute('data-lang');
      if (code !== lang()) {
        window.I18N.setLang(code);
      }
      return;
    }
    /* ---------- v3.12: 나만의 재생목록 · 내 링크 · 요약 카드 · 투표 팝업 ---------- */
    var mineDel = e.target.closest('[data-mine-del]');
    if (mineDel) { removeFolder(mineDel.getAttribute('data-mine-del')); return; }
    if (e.target.closest('[data-mine-new]')) { openFolderForm(); return; }
    var mineChip = e.target.closest('[data-mine]');
    if (mineChip) {
      var mid = mineChip.getAttribute('data-mine');
      mine.active = mid === 'all' ? 'all' : (folderById(mid) ? mid : 'all');
      if (mine.active !== 'all') mine.target = mine.active;
      state.videoPlayer = 'all';
      state.videoCat = 'all';
      state.videoChamp = 'all';
      saveMine();
      renderMineRow();
      renderVideoFilters();
      renderVideoCats();
      renderVideoChamps();
      renderVideoList();
      return;
    }
    if (e.target.closest('#mineNew')) { openFolderForm(); return; }
    if (e.target.closest('#mineFormCancel')) { closeFolderForm(); return; }
    if (e.target.closest('#minePlay')) { playMine(); return; }
    if (e.target.closest('#mineAddLink') || e.target.closest('#mineAddLink2')) { openAddLink(); return; }
    var addMine = e.target.closest('[data-add]');
    if (addMine) { toggleMineVideo(addMine.getAttribute('data-add')); return; }
    if (e.target.closest('#addLinkClose') || e.target.closest('#addLinkCancel') || e.target.closest('#addLinkVeil')) {
      closeAddLink(); return;
    }
    if (e.target.closest('#summaryBtn')) { openSummary(); return; }
    if (e.target.closest('#summaryBtn2')) { openSummary(); return; }
    /* 경기로그: 솔로랭크 | 공식 경기 · 경기 선택 · 세트 선택 */
    var mvBtn = e.target.closest('[data-match-view]');
    if (mvBtn) { mtSetView(mvBtn.getAttribute('data-match-view')); return; }
    var omPick = e.target.closest('[data-om-match]');
    if (omPick) { mtSelect(omPick.getAttribute('data-om-match')); return; }
    var omSet = e.target.closest('[data-om-set]');
    if (omSet) {
      mtState.set = Number(omSet.getAttribute('data-om-set')) || 0;
      renderOfficialPane();
      return;
    }
    if (e.target.closest('[data-om-retry]')) {
      var rid = mtCurrentId();
      delete mtState.tried[rid];
      delete mtCache[rid];
      mtState.error = '';
      renderOfficialPane();
      return;
    }
    var omOpen = e.target.closest('[data-om-open]');
    if (omOpen) {
      var oid = omOpen.getAttribute('data-om-open');
      switchTab('solo');
      delete mtState.tried[oid];
      mtSelect(oid);
      return;
    }
    if (e.target.closest('#scPickBtn')) { openScPick(); return; }
    if (e.target.closest('#scPickClose') || e.target.closest('#scPickerVeil')) { closeScPick(); return; }
    var scPick = e.target.closest('[data-sc-pick]');
    if (scPick) {
      var want = scPick.getAttribute('data-sc-pick');
      closeScPick();
      if (want && want !== scState.pick) {
        scState.pick = want;
        scState.picked = true;
        store.set(SC_PICK_KEY, String(want));
        scState.idx = 0;
        renderSummaryPreview();
      }
      return;
    }
    var scSet = e.target.closest('[data-sc-set]');
    if (scSet) {
      scState.idx = Number(scSet.getAttribute('data-sc-set')) || 0;
      renderSummaryPreview();
      return;
    }
    if (e.target.closest('#summaryClose') || e.target.closest('#summaryVeil')) { closeSummary(); return; }
    if (e.target.closest('#scSave')) { saveSummary(); return; }
    if (e.target.closest('#scPostX')) { postSummaryX(); return; }
    if (e.target.closest('#votePopClose') || e.target.closest('#votePopDone') || e.target.closest('#votePopVeil')) {
      closeVotePop(); return;
    }
    /* v3.67.45 ❄️ 칼바람 공지 팝업 — [다시 보지 않기] → 영구 숨김 · 닫기(✕·닫기·배경) → 이 버전 1회 · [전적·기록 바로가기] → 솔로랭크 이동 */
    if (e.target.closest('#arnNever')) { neverAramNoticePop(); return; }
    if (e.target.closest('#arnClose') || e.target.closest('#arnX') || e.target.closest('#aramNoticeVeil')) { closeAramNoticePop(); return; }
    if (e.target.closest('#arnGo')) { aramNoticeGo(); return; }
    /* v3.67.37 📱 안드로이드 앱 출시 안내 팝업 — [오늘 하루 보지 않기] → 24시간 스누즈 · 닫기(✕·닫기·배경) → 다시 띄우지 않음 */
    if (e.target.closest('#apkLaunchHide')) { snoozeApkLaunchPop(); return; }
    if (e.target.closest('#apkLaunchClose') || e.target.closest('#apkLaunchX') || e.target.closest('#apkLaunchVeil')) { closeApkLaunchPop(); return; }
    /* v3.67.36 📲 안드로이드 앱 업데이트 안내 팝업 — [나중에]·닫기(✕·배경) → 24시간 스누즈 */
    if (e.target.closest('#apkUpLater')) { snoozeApkUpdatePop(); return; }
    if (e.target.closest('#apkUpClose') || e.target.closest('#apkUpPopVeil')) { closeApkUpdatePop(); return; }
    /* v3.58.0 ✨ 업데이트 안내 팝업 — 닫기·확인·바로가기 */
    if (e.target.closest('#upPopHide')) { snoozeUpdatePop(); return; }
    if (e.target.closest('#upPopClose') || e.target.closest('#upPopOk') || e.target.closest('#upPopVeil')) {
      closeUpdatePop(); return;
    }
    /* v3.64.0 🔒 월 19:30 시크릿 오픈 30분 전 팝업 */
    if (e.target.closest('#wkPopClose') || e.target.closest('#wkPopVeil')) { closeWeeklyPop(); return; }
    if (e.target.closest('#wkPopGo')) { wkPopGo(); return; }
    var upGo = e.target.closest('[data-up-go]');
    if (upGo) { updateGo(upGo.getAttribute('data-up-go')); return; }
    /* v3.45.0 — 진입 투표 팝업의 '참여 완료' 체크 (앰버 강조를 풀고 민트 체크로) */
    var vpDone = e.target.closest('#votePopList [data-vote-done]');
    if (vpDone) {
      e.preventDefault();
      e.stopPropagation();
      voteToggleDone(vpDone.getAttribute('data-vote-done'), $('#votePopList'));
      return;
    }
    /* v3.27.0 팝업 클릭 집계 — 링크 이동은 그대로 두고 숫자만 셉니다. */
    if (e.target.closest('#votePopList a.vp-go')) popPing('vote', 'click');
    if (e.target.closest('#votePopHide')) { hideVotePopToday(); return; }
    /* 🎁 쇼메이커 9주년 서포트 안내 */
    if (e.target.closest('#supPopClose') || e.target.closest('#supPopDone') || e.target.closest('#supPopVeil')) {
      closeSupportPop(); return;
    }
    if (e.target.closest('#supPopHide')) { hideSupportPopToday(); return; }
    if (e.target.closest('#supPopGo')) {
      popPing(supActiveId, 'source');
      popPing(supActiveId, 'click');
    }
    /* v3.32.0 — 서포트 폼 버튼(입금폼·메시지북·원문 X)을 종류별로 따로 셉니다.
     * 기존 click 합계도 함께 보내 관리자 '팝업 · 서포트 클릭 현황' 숫자가 이어집니다. */
    var supCta = e.target.closest('.sup-cta[data-sup-kind], .sup-go[data-sup-kind]');
    if (supCta) {
      var supKind = supCta.getAttribute('data-sup-kind');
      var supPid = supCta.getAttribute('data-sup-id') || supActiveId;
      if (supPid && supKind) {
        popPing(supPid, supKind);
        popPing(supPid, 'click');
      }
    }
    /* v3.33.0 💌 앱에서 바로 응원 남기기 — 기록실 팬 응원의 그 선수로 이동 */
    if (e.target.closest('#supCheerBtn')) { openCheerFromSupport(); return; }
    var supOpen = e.target.closest('[data-sup-open]');
    if (supOpen) {
      /* 캘린더 날짜 상세에서 누른 경우엔 상세를 먼저 닫고 그 서포트 단독 팝업을 엽니다. */
      if (supOpen.closest('#calSheet')) closeCalSheet();
      openSupportPop(supOpen.getAttribute('data-sup-open'));
      return;
    }

    var cheerDel = e.target.closest('[data-cheer]');
    if (cheerDel) {
      var list = getCheers();
      list.splice(Number(cheerDel.getAttribute('data-cheer')), 1);
      setCheers(list);
      renderCheer();
      return;
    }
    var pin = e.target.closest('[data-pin]');
    if (pin) { pinPlayer(state.player); return; }
    /* 선수별 푸시 알림 (v3.20.0) — 🔔 보드·MY PICK 의 종 버튼과 알림 시트의 🔔 스위치가 같은 값입니다. */
    var pushT = e.target.closest('[data-push-toggle]');
    if (pushT) {
      var key = pushT.getAttribute('data-push-toggle');
      store.set(pushKey(key), isPushOn(key) ? '0' : '1');
      store.set(soloKey(key), isPushOn(key) ? '1' : '0');   /* 예전 키도 같이 맞춰 둡니다 */
      renderNotify();
      renderPick();
      renderBoard();
      syncPush(true);
      return;
    }
    /* 선수별 홈 카드 표시 (이 기기에서만 · 푸시 설정과 별개) */
    var cardT = e.target.closest('[data-card-toggle]');
    if (cardT) {
      var cardWho = cardT.getAttribute('data-card-toggle');
      store.set(cardKey(cardWho), isCardOn(cardWho) ? '0' : '1');
      renderNotify();
      renderIgHome();
      return;
    }
    /* 홈 인게임 카드: 접기/펼치기 · 선수 전환 · 이미지 저장 · X 공유 */
    var igFoldBtn = e.target.closest('[data-ig-fold]');
    if (igFoldBtn) { igSetFolded(!igFolded()); return; }
    var igWho = e.target.closest('[data-ig-who]');
    if (igWho) { store.set(IG_WHO_KEY, igWho.getAttribute('data-ig-who')); renderIgHome(); return; }
    /* 홈 카드 → 경기로그의 그 선수 '지금 인게임' 섹션 */
    var igLogBtn = e.target.closest('[data-ig-log]');
    if (igLogBtn) { igGoLog(igLogBtn.getAttribute('data-ig-log')); return; }
    var igSaveBtn = e.target.closest('[data-ig-save]');
    if (igSaveBtn) { var gSave = igSelected(); if (gSave) igSaveImage(gSave); return; }
    var igXBtn = e.target.closest('[data-ig-share]');
    if (igXBtn) { var gX = igSelected(); if (gX) igShareToX(gX); return; }
    var offT = e.target.closest('[data-official-toggle]');
    if (offT) {
      officialOn = !officialOn;
      store.set(OFFICIAL_KEY, officialOn ? '1' : '0');
      renderNotify();
      syncPush(true);
      return;
    }
    /* v3.58.0 🙈 스포일러 방지 — 켜면 결과 알림만 멈추고, 홈 스코어보드 안내를 선택형으로 띄웁니다. */
    if (e.target.closest('[data-sp-hide-score]')) { hideScoreCard(); return; }
    var spT = e.target.closest('[data-spoiler-toggle]');
    if (spT) {
      spoilerOn = !spoilerOn;
      store.set(SPOILER_KEY, spoilerOn ? '1' : '0');
      renderNotify();
      syncPush(true);
      if (spoilerOn) spoilerToast();
      return;
    }
    var liveT = e.target.closest('[data-live-toggle]');
    if (liveT) {
      liveAlerts = !liveAlerts;
      store.set(LIVE_KEY, liveAlerts ? '1' : '0');
      renderNotify();
      syncPush(true);
      return;
    }
    var noticeT = e.target.closest('[data-notice-toggle]');
    if (noticeT) {
      noticeAlerts = !noticeAlerts;
      store.set(NOTICE_KEY, noticeAlerts ? '1' : '0');
      renderNotify();
      syncPush(true);
      return;
    }
    var who = e.target.closest('[data-player]');
    if (who) {
      selectPlayer(who.getAttribute('data-player'));
      if (who.classList.contains('official-row')) switchTab('feed');
      return;
    }
    var chip = e.target.closest('[data-filter]');
    if (chip) {
      state.filter = chip.getAttribute('data-filter');
      siState.page = 1;          /* v3.67.8 — 필터를 바꾸면 1페이지부터 */
      siState.openId = '';
      siState.closed = false;
      siState.autoBudget = 4;
      $$('#filterRow .chip').forEach(function (c) { c.classList.toggle('is-active', c === chip); });
      renderSoloInline();
      return;
    }
    /* v3.67.43 — 모드 필터 칩 (전체 | 솔랭 | ❄️ 칼바람) */
    var siModeChip = e.target.closest('[data-si-mode]');
    if (siModeChip) {
      state.mode = siModeChip.getAttribute('data-si-mode') || 'all';
      siState.page = 1;
      siState.openId = '';
      siState.closed = false;
      siState.autoBudget = 4;
      renderSoloInline();
      return;
    }
    /* 경기로그 계정 필터 칩 (v3.40.0) — '전체'가 기본, 고른 계정은 이 기기에 저장 */
    var acctChip = e.target.closest('[data-acct-filter]');
    if (acctChip) {
      state.acct = acctChip.getAttribute('data-acct-filter') || 'all';
      store.set(SOLO_ACCT_KEY, state.acct);
      siState.page = 1;          /* v3.67.8 — 계정을 바꾸면 1페이지부터 */
      siState.openId = '';
      siState.closed = false;
      siState.autoBudget = 4;
      renderSoloInline();
      renderAcctRow(current());
      return;
    }
    /* v3.66.0 — 📺 리플레이 바텀시트: 카드·필터·닫기 모두 위임으로 처리합니다. */
    var rpCard = e.target.closest('[data-rp]');
    if (rpCard) {
      var rpE = replayByVideoId(rpCard.getAttribute('data-rp'));
      if (rpE) { openReplaySheet(rpE); return; }
    }
    var rpMode = e.target.closest('[data-rp-mode]');
    if (rpMode) {
      REPLAYS.modeFilter = rpMode.getAttribute('data-rp-mode') || 'all';
      renderReplayPane();
      return;
    }
    var rpChip = e.target.closest('[data-rp-p]');
    if (rpChip) {
      REPLAYS.filter = rpChip.getAttribute('data-rp-p') || 'all';
      renderReplayPane();
      return;
    }
    var rpClose = e.target.closest('#rpSheetX, #rpSheetClose, #rpSheetVeil');
    if (rpClose) { closeReplaySheet(); return; }

    /* 📺 솔랭 리플레이(v3.65.0) — 접힌 카드의 칩은 <button> 안이라 위임으로 엽니다.
     *  v3.67.15 — PC 는 오른쪽 패널 안 플레이어(2번 방식), 모바일은 기존 인앱 바텀시트. */
    var replayChip = e.target.closest('[data-replay]');
    if (replayChip) {
      e.preventDefault();
      e.stopPropagation();
      var replayMid = replayChip.getAttribute('data-replay');
      if (siIsPC()) siVidOpen(replayMid);
      else openReplay(replayMid);
      return;
    }
    /* v3.67.15 — PC 풀영상 카드: 크게/작게 · 접기 */
    var vidSizeBtn = e.target.closest('[data-vid-size]');
    if (vidSizeBtn) {
      siVidSetWide(!siVid.wide);
      siVid.userShrunk = !siVid.wide;
      return;
    }
    if (e.target.closest('[data-vid-close]')) { siVidClose(); return; }
    /* 솔로랭크 인라인 상세: 판 펼치기/접기 · 더 보기 · 다시 시도 · 홈에서 그 판 열기 */
    var siToggleBtn = e.target.closest('[data-si-toggle]');
    if (siToggleBtn) {
      siToggle(siToggleBtn.getAttribute('data-si-toggle'));
      return;
    }
    if (e.target.closest('[data-si-more]')) {
      siMore();
      return;
    }
    /* v3.67.8 — 솔로랭크 전적 페이지 넘김 */
    var siPg = e.target.closest('[data-si-page]');
    if (siPg) {
      siGoPage(siPg.getAttribute('data-si-page'));
      return;
    }
    var siRetry = e.target.closest('[data-si-retry]');
    if (siRetry) {
      var retryId = siRetry.getAttribute('data-si-retry');
      delete siState.err[retryId];
      siState.loading[retryId] = false;
      renderSoloInline();
      siEnsureDetail(retryId);
      return;
    }
    var siGo = e.target.closest('[data-si-open]');
    if (siGo) {
      openSoloMatch(siGo.getAttribute('data-si-player'), siGo.getAttribute('data-si-open'));
      return;
    }
    var vidChip = e.target.closest('[data-video-filter]');
    if (vidChip) {
      state.videoPlayer = vidChip.getAttribute('data-video-filter');
      renderVideoFilters();
      renderVideoList();
      return;
    }
    var catChip = e.target.closest('[data-video-cat]');
    if (catChip) {
      state.videoCat = catChip.getAttribute('data-video-cat');
      renderVideoCats();
      renderVideoList();
      return;
    }
    var champChip = e.target.closest('[data-video-champ]');
    if (champChip) {
      var key = champChip.getAttribute('data-video-champ');
      state.videoChamp = state.videoChamp === key ? 'all' : key;
      renderVideoChamps();
      renderVideoList();
      return;
    }
    var sortBtn = e.target.closest('[data-video-sort]');
    if (sortBtn) {
      state.videoSort = sortBtn.getAttribute('data-video-sort');
      renderVideoList();
      return;
    }
    if (e.target.closest('#videoSearchClear')) {
      state.videoQuery = '';
      var box = $('#videoSearch');
      if (box) { box.value = ''; box.focus(); }
      renderVideoList();
      return;
    }
    /* 찜(★) 토글 — 카드 위 별을 누르면 이 기기에만 저장/해제 */
    var favBtn = e.target.closest('[data-fav]');
    if (favBtn) {
      var fid = favBtn.getAttribute('data-fav');
      var added = toggleFav(fid);
      favBtn.classList.toggle('is-on', added);
      favBtn.textContent = added ? '★' : '☆';
      favBtn.setAttribute('aria-pressed', added ? 'true' : 'false');
      favBtn.setAttribute('aria-label', T(added ? 'video.favRemove' : 'video.favAdd'));
      renderVideoCats();
      renderFavBar();
      if (!$('#vpModal').hidden) renderPlayerChrome();
      if (state.videoCat === 'fav') renderVideoList();
      return;
    }

    /* 찜 목록 연속 재생 */
    if (e.target.closest('#favPlay')) {
      var favQueue = favEntries();
      if (favQueue.length) openPlayer('video', favQueue[0].v.id, '', favQueue, 0);
      return;
    }

    /* 인앱 플레이어: 카드·재생목록·최신 영상을 누르면 앱 안에서 재생 (보고 있던 목록이 대기열) */
    var playBtn = e.target.closest('[data-play]');
    if (playBtn) {
      var pid = playBtn.getAttribute('data-play');
      var queue = videoListEntries();
      var inQueue = queue.some(function (en) { return en.v.id === pid; });
      var only = archiveItems().filter(function (en) { return en.v.id === pid; });
      openPlayer('video', pid, playBtn.getAttribute('data-title'),
        inQueue ? queue : (only.length ? only : null));
      return;
    }
    var plBtn = e.target.closest('[data-playlist]');
    if (plBtn) {
      openPlayer('list', plBtn.getAttribute('data-playlist'), plBtn.getAttribute('data-title'));
      return;
    }

    /* 플레이어: 찜 토글 · 다음 · MY LIST에서 이어 재생 */
    if (e.target.closest('#vpStar')) {
      var sid = vpCurrentId();
      if (sid) {
        toggleFav(sid);
        renderVideoCats();
        renderFavBar();
        renderPlayerChrome();
        if (state.videoCat === 'fav') renderVideoList();
      }
      return;
    }
    if (e.target.closest('#vpNextBtn')) { vpMove(1); return; }
    if (e.target.closest('#vpUseQueue')) {
      var favNow = favEntries();
      if (favNow.length) playQueueFrom(favNow, vpCurrentId());
      return;
    }
    var qPlay = e.target.closest('[data-queue-play]');
    if (qPlay) {
      var qid = qPlay.getAttribute('data-queue-play');
      playQueueFrom(favEntries(), qid);
      return;
    }
    if (e.target.closest('#vpClose') || e.target.closest('#vpVeil')) {
      closePlayer();
      return;
    }
    /* v3.56.0 — 🎟️ 롤파크 티켓팅 연습: 홈 배너·게임 카드 어디서 눌러도 바로 열립니다. */
    if (e.target.closest('[data-game-open]')) { openTicketGame(); return; }
    if (e.target.closest('#tkBack')) { closeTicketGame(); return; }
    /* v3.62.0 — 🛍️ DK 굿즈 오픈런 연습 */
    if (e.target.closest('[data-goods-open]')) { gdOpen(); return; }
    if (e.target.closest('#gdBack')) { gdClose(); return; }
    var tab = e.target.closest('[data-tab]');
    if (tab) {
      var tabName = tab.getAttribute('data-tab');
      if (tabName === 'game') markGameSeen();
      switchTab(tabName);
      return;
    }
  });

  /* 한국어 IME: 조합 중에는 다시 그리지 않고, 조합이 끝나면 한 번만 그립니다. */
  var searchComposing = false;
  document.addEventListener('compositionstart', function (e) {
    if (e.target && e.target.id === 'videoSearch') searchComposing = true;
  });
  document.addEventListener('compositionend', function (e) {
    if (!e.target || e.target.id !== 'videoSearch') return;
    searchComposing = false;
    state.videoQuery = e.target.value || '';
    renderVideoList();
  });
  document.addEventListener('input', function (e) {
    if (!e.target || e.target.id !== 'videoSearch') return;
    if (searchComposing) return;
    state.videoQuery = e.target.value || '';
    renderVideoList();
  });

  /* 요약 카드: 내 한 줄 코멘트 — 입력할 때마다 저장하고 카드에 반영합니다. */
  var scCommentTimer = null;
  document.addEventListener('input', function (e) {
    if (!e.target || e.target.id !== 'scComment') return;
    setScComment(e.target.value || '');
    var cnt = $('#scCommentCount');
    if (cnt) cnt.textContent = String(Array.from(e.target.value || '').length) + ' / 60';
    clearTimeout(scCommentTimer);
    scCommentTimer = setTimeout(function () { renderSummaryPreview(); }, 320);
  });

  /* 새 폴더 폼 · 내 링크 폼 */
  var mineForm = $('#mineForm');
  if (mineForm) mineForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var input = $('#mineFolderName');
    var f = addFolder(input ? input.value : '');
    if (f) closeFolderForm();
  });
  var addLinkUrl = $('#addLinkUrl');
  if (addLinkUrl) {
    addLinkUrl.addEventListener('input', updateLinkPreview);
    addLinkUrl.addEventListener('change', updateLinkPreview);
  }
  var addLinkTitle = $('#addLinkTitle');
  if (addLinkTitle) addLinkTitle.addEventListener('input', function () {
    var note = $('#addLinkPvNote');
    if (note) note.textContent = T('addLink.found');
  });
  var addLinkForm = $('#addLinkForm');
  if (addLinkForm) addLinkForm.addEventListener('submit', function (e) {
    e.preventDefault();
    submitAddLink();
  });

  /* ESC 로 플레이어를 닫습니다. */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' && e.key !== 'Esc') return;
    /* v3.49.0 — 곡 팝업이 열려 있으면 그것부터 닫습니다. */
    var plm = $('#plModal');
    if (plm && !plm.hidden) { plmClose(); return; }
    /* v3.56.0 — 게임 서브화면이 열려 있으면 그것부터 닫습니다. */
    var tkv = $('#tkView');
    if (tkv && !tkv.hidden) { closeTicketGame(); return; }
    var gdv = $('#gdView');
    if (gdv && !gdv.hidden) { gdClose(); return; }
    closePlayer();
  });

  function selectPlayer(key) {
    state.player = key;
    renderAll();
    setTimeout(function () {
      $$('.pills').forEach(function (row) {
        var active = row.querySelector('.pill.is-active');
        if (!active) return;
        try { active.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); } catch (err) {}
      });
    }, 30);
  }

  /* v3.47.0 — 주소창의 탭을 지금 보는 탭과 맞춥니다.
   * 푸시·공유 링크로 들어온 ?tab=… ?sub=… ?cheer=… ?player=… 는 한 번만 적용하고 지우고,
   * 지금 탭만 남깁니다(홈은 tab 없음). 새로고침해도 옛 알림의 탭에 묶이지 않습니다. */
  function syncUrlTab(name) {
    try {
      var sp = new URLSearchParams(location.search);
      var before = sp.toString();
      ['sub', 'cheer', 'player'].forEach(function (k) { sp.delete(k); });
      if (!name || name === 'feed') sp.delete('tab');
      else sp.set('tab', name);
      var next = sp.toString();
      if (next !== before) history.replaceState(null, '', location.pathname + (next ? '?' + next : '') + location.hash);
    } catch (e) {}
  }

  function switchTab(name, opts) {
    /* v3.56.0 — 기록실은 '전적·기록' 탭 안으로 합쳤습니다.
     *  옛 탭 버튼·푸시 딥링크(?tab=records)·북마크는 그 탭의 '기록실' 보기로 이어받습니다. */
    var intoRecords = name === 'records';
    if (intoRecords) name = 'solo';
    var prevTab = state.tab;
    state.tab = name;    $$('.tab').forEach(function (t) {
      var on = t.getAttribute('data-tab') === name;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
    });
    syncUrlTab(name);
    $$('.panel').forEach(function (p) {
      var on = p.id === 'panel-' + name;
      p.classList.toggle('is-active', on);
      p.hidden = !on;
    });
    /* v3.57.4 — 기록실 판(#recordsPane)은 '전적·기록' 패널 안에 있습니다.
     *  탭을 옮길 때 세 보기(솔로랭크·공식 경기·기록실)를 지금 보기 하나로 다시 맞춰
     *  다른 탭에서는 기록실 화면이 한 줄도 남지 않게 합니다(겹침 0). */
    var recPane = $('#recordsPane');
    if (name === 'solo') renderMatchLog();
    else if (recPane) recPane.hidden = true;
    /* v3.57.1 — 도감이 막 열린 참이면 게임 탭이 보이는 지금 짠! 하고 드러냅니다 */
    if (name === 'game') dkfRevealPending();
    /* v3.57.1 — 탭을 실제로 옮겼을 때 8% 확률로 친구가 뿅 (게임 탭 제외 · 2분 쿨타임) */
    if (name !== 'game' && name !== prevTab) dkfMaybeSpawn();
    /* keepScroll: 홈 카드에서 경기로그의 인게임 섹션으로 바로 내려갈 때는 맨 위로 올리지 않습니다. */
    /* v3.46.0 — 팬 응원은 단독 탭. 들어올 때 마지막으로 보던 칸(기기 저장)을 그립니다.
     * v3.67.38 — 💬 응원·플리 3단 통합: 탭을 열면 늘 1번 칸 💬 응원·플리(전체 필터)가 먼저 뜹니다.
     *  딥링크(?sub=cheer·playlist·book·board)와 팝업 바로가기는 이 뒤에 fcSetView 로 덮어씁니다. */
    if (name === 'cheer') {
      fcSetView('cheer');
    }
    if (intoRecords) mtSetView('records');
    if (opts && opts.keepScroll) return;
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
  }

  var themeBtn = $('#themeBtn');
  if (themeBtn) themeBtn.addEventListener('click', toggleTheme);

  /* 2단 테마 시트 — 고르는 즉시 적용(이 기기에만 저장), 닫기는 ✕ · 바깥 · Esc */
  (function () {
    var host = $('#themeModal');
    if (!host) return;
    var close = $('#themeClose');
    if (close) close.addEventListener('click', closeThemeSheet);
    var veil = $('#themeVeil');
    if (veil) veil.addEventListener('click', closeThemeSheet);
    host.addEventListener('click', function (e) {
      var b = e.target.closest('[data-th-base]');
      if (b) { setTheme(b.getAttribute('data-th-base'), themePoint); return; }
      var p = e.target.closest('[data-th-point]');
      if (p) { setTheme(themeBase, p.getAttribute('data-th-point')); return; }
      var f = e.target.closest('[data-th-fs]');
      if (f) { setFontSize(f.getAttribute('data-th-fs')); return; }
    });
  })();

  var cheerForm = $('#cheerForm');
  if (cheerForm) {
    cheerForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var input = $('#cheerInput');
      var text = (input.value || '').trim();
      if (!text) { input.focus(); return; }
      addCheer(text);
      input.value = '';
      input.focus();
    });
  }

  /* ---------- 알림 ---------- */
  function setNote(msg, err) {
    var el = $('#testNote');
    if (!el) return;
    el.textContent = msg || notifyStatusText();
    el.classList.toggle('is-err', !!err);
  }

  function alertTarget() {
    var p = current();
    if (isPushOn(p.key)) {
      return {
        kind: 'solo',
        title: T('banner.testTitle', { name: pName(p) }),
        body: T('banner.testSoloBody', { name: pName(p) }),
        done: T('banner.soloDone', { name: pName(p) })
      };
    }
    if (liveAlerts) {
      return {
        kind: 'live',
        title: T('banner.testLiveTitle', { name: pName(p) }),
        body: T('banner.testLiveBody', { name: pName(p) }),
        done: T('banner.liveDone')
      };
    }
    if (officialOn) {
      return {
        kind: 'official',
        title: T('banner.testOfficial'),
        body: T('banner.testOfficialBody'),
        done: T('banner.officialDone')
      };
    }
    return null;
  }

  function notifyOptions(body) {
    return {
      body: body,
      icon: './icons/icon-192.png',
      badge: './icons/badge-96.png',
      tag: 'dk-signal-test',
      renotify: true,
      lang: lang(),
      /* 갤럭시·안드로이드는 알림 소리와 진동을 옵션으로 정합니다(iOS는 무시). */
      silent: false,
      vibrate: [200, 100, 200],
      data: { url: './' }
    };
  }

  /* 서버에 테스트 알림을 부탁합니다. 서버는 3초 뒤 이 기기 구독 1건으로만 보냅니다.
     아이폰은 앱을 보고 있으면 배너가 묻히기 때문에, 3초 동안 홈·잠금화면으로 나갈 수 있게 합니다.
     서버가 '만료된 구독(410 Gone)'이라고 하면, 실패 문구만 띄우지 않고 이 기기의 구독을
     한 번 새로 받아(LIVE.push.sub 교체 · 서버에 다시 저장) 테스트 알림을 한 번 더 보냅니다. */
  function serverTestPush(target, sub, retried, delayMs) {
    /* v3.67.28 — delayMs 10000 이면 [앱 닫고 10초 뒤 테스트] (서버 최대 15초까지 허용 · 내 폰 1대에만) */
    var wait = Number(delayMs) >= 10000 ? 10000 : 3000;
    var longWait = wait >= 10000;
    var payload = {
      action: 'test',
      subscription: sub.toJSON(),
      title: target.title,
      body: target.body,
      lang: lang(),
      delayMs: wait
    };
    var noteKey = longWait ? 'banner.test10Note' : 'banner.serverTestNote';
    setNote(T(noteKey));
    showBanner(T(longWait ? 'banner.test10Title' : 'banner.serverTestTitle'), T(noteKey));
    return fetch('./api/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json().catch(function () { return null; }); })
      .then(function (d) {
        if (d && d.ok) {
          /* v3.67.26 — 테스트가 됐으면 이 기기가 정본(dk:subs)에 있는지도 바로 다시 맞춥니다 */
          if (longWait) setNote(T('banner.test10Done'));
          var resync = postSubscription(true);
          /* v3.67.28 — 알림 설정 시트를 열어 두었으면 서버 명단 박스도 재동기화 뒤 다시 맞춥니다 */
          if (alertSheetOpen()) resync.then(function () { if (alertSheetOpen()) refreshPushDiag(); });
          return d;
        }
        /* 만료(410) 구독 → 새 구독으로 한 번만 다시 시도합니다. */
        if (d && !retried && (d.renew === true || d.status === 'gone')) {
          setNote(T('banner.pushRenewNote'));
          /* v3.67.29 — 안드로이드 네이티브 앱: FCM 토큰을 새로 받아 다시 등록한 뒤 한 번 더 보냅니다. */
          if (DK_NATIVE) {
            return nativeRequestToken(true).then(function (t) {
              if (!t) { setNote(T('banner.serverTestFail'), true); return null; }
              var freshN = nativeSub(t);
              LIVE.push.sub = freshN;
              return nativeSave(freshN, false, true).then(function (ok) {
                if (!ok) { setNote(T('banner.serverTestFail'), true); return null; }
                return serverTestPush(target, freshN, true, wait).then(function (again) {
                  if (again) setNote(T(longWait ? 'banner.pushRenewedNote10' : 'banner.pushRenewedNote'));
                  return again;
                });
              });
            }).catch(function () { setNote(T('banner.serverTestFail'), true); return null; });
          }
          var drop = (sub && typeof sub.unsubscribe === 'function')
            ? Promise.resolve(sub.unsubscribe()).catch(function () { return false; })
            : Promise.resolve(false);
          return drop.then(function () {
            LIVE.push.sub = null;
            return syncPush(true, true);
          }).then(function () {
            if (!LIVE.push.sub) {
              setNote(T('banner.serverTestFail'), true);
              return null;
            }
            return serverTestPush(target, LIVE.push.sub, true, wait).then(function (again) {
              if (again) setNote(T(longWait ? 'banner.pushRenewedNote10' : 'banner.pushRenewedNote'));
              return again;
            });
          }).catch(function () {
            setNote(T('banner.serverTestFail'), true);
            return null;
          });
        }
        setNote((d && d.message) || T('banner.serverTestFail'), true);
        return null;
      })
      .catch(function () {
        setNote(T('banner.serverTestFail'), true);
        return null;
      });
  }

  /* 이미 있는 구독을 가져옵니다 (없으면 null). */
  function currentSubscription() {
    if (DK_NATIVE) {
      if (LIVE.push.sub) return Promise.resolve(LIVE.push.sub);
      return nativeRequestToken(false).then(function (t) {
        LIVE.push.sub = t ? nativeSub(t) : null;
        return LIVE.push.sub;
      });
    }
    if (LIVE.push.sub) return Promise.resolve(LIVE.push.sub);
    if (!LIVE.push.supported || !('serviceWorker' in navigator)) return Promise.resolve(null);
    return navigator.serviceWorker.ready.then(function (reg) {
      return reg.pushManager ? reg.pushManager.getSubscription() : null;
    }).then(function (sub) {
      LIVE.push.sub = sub || null;
      return sub;
    }).catch(function () { return null; });
  }

  function sendTest(delayMs) {
    /* v3.67.28 — delayMs 10000: 앱을 닫고 화면을 꺼도 도착하는지 보는 10초 지연 테스트 */
    var wait = Number(delayMs) >= 10000 ? 10000 : 3000;
    var target = alertTarget();
    if (!target) {
      showBanner(T('banner.noneTitle'), T('banner.noneBody'));
      setNote(T('banner.noneNote'), true);
      return;
    }
    /* v3.67.29 — 안드로이드 네이티브 앱(FCM): 시스템 알림 권한 확인 뒤 서버 경유 테스트만 사용합니다. */
    if (DK_NATIVE) {
      var serverReadyN = canUseApi() && !!(LIVE.config && LIVE.config.push && LIVE.config.push.ready);
      if (serverReadyN) {
        var permN = nativePerm() === 'granted' ? Promise.resolve('granted') : nativeRequestPermission();
        permN.then(function (p) {
          if (p !== 'granted') { setNote(T('banner.serverTestFail'), true); return null; }
          return currentSubscription().then(function (subN) {
            if (subN) return serverTestPush(target, subN, false, wait);
            return syncPush(true).then(function () {
              if (LIVE.push.sub) return serverTestPush(target, LIVE.push.sub, false, wait);
              setNote(T('banner.serverTestFail'), true);
              return null;
            });
          });
        }).catch(function () { setNote(T('banner.serverTestFail'), true); });
        return;
      }
    }
    var env = envInfo();
    var opts = notifyOptions(target.body);

    var fallback = function () {
      showBanner(target.title, opts.body);
      setNote(T('banner.fallbackNote'), true);
    };

    if (!('Notification' in window)) {
      fallback();
      return;
    }

    var proceed = function (granted) {
      if (!granted) return fallback();
      var finish = function (reg) {
        try {
          if (reg && reg.showNotification) {
            reg.showNotification(target.title, opts).then(function () {
              setNote(target.done + T('banner.doneSuffix'));
            }).catch(fallback);
          } else {
            new Notification(target.title, opts);
            setNote(target.done);
          }
        } catch (err) { fallback(); }
      };
      if (swReg) return finish(swReg);
      if (!window.__DK_PREVIEW__ && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.protocol === 'http:')) {
        navigator.serviceWorker.getRegistration().then(function (r) {
          if (r) { swReg = r; return finish(r); }
          navigator.serviceWorker.register('./sw.js').then(function (nr) { swReg = nr; finish(nr); })
            .catch(function () { finish(null); });
        }).catch(function () { finish(null); });
        return;
      }
      finish(null);
    };

    /* 1) 아이폰에서 Safari 탭·인앱 브라우저로 열었을 때는 알림 자체가 오지 않습니다 */
    if (env.ios && !isStandalone()) {
      setNote(T('banner.iosInstallNote'), true);
      showBanner(T('banner.iosInstallTitle'), T('banner.iosInstallBody'));
      if (typeof openInstall === 'function') openInstall();
      return;
    }

    /* 2) 서버가 준비돼 있으면(아이폰 홈 화면 앱 · 갤럭시 공통) 서버 경유 3초 지연 테스트 */
    var serverReady = canUseApi() && !!(LIVE.config && LIVE.config.push && LIVE.config.push.ready);
    if (serverReady) {
      currentSubscription().then(function (sub) {
        if (sub) return serverTestPush(target, sub, false, wait);
        /* 아직 구독 전이면 권한 요청 → 구독 → 테스트까지 이어서 */
        return syncPush(true).then(function () {
          if (LIVE.push.sub) return serverTestPush(target, LIVE.push.sub, false, wait);
          var perm = Notification.permission;
          if (perm === 'default') {
            return Promise.resolve(Notification.requestPermission()).catch(function () { return 'denied'; })
              .then(function (v) { proceed(v === 'granted'); });
          }
          proceed(perm === 'granted');
          return null;
        });
      }).catch(function () { proceed(Notification.permission === 'granted'); });
      return;
    }

    /* 3) 서버가 없거나 미리보기·오프라인일 때는 기존처럼 기기 안 알림 */
    var perm = Notification.permission;
    if (perm === 'default') {
      try {
        Notification.requestPermission().then(function (v) { proceed(v === 'granted'); });
      } catch (e) { fallback(); }
      return;
    }
    proceed(perm === 'granted');
  }

  var testBtn = $('#testBtn');
  if (testBtn) testBtn.addEventListener('click', function () { sendTest(3000); });
  /* v3.67.28 — 앱을 닫고 화면을 꺼도 내 폰 1대에 도착하는지 보는 10초 지연 테스트 · 서버 명단 박스 [지금 다시 등록] */
  var test10Btn = $('#test10Btn');
  if (test10Btn) test10Btn.addEventListener('click', function () { sendTest(10000); });
  var pushDiagFixBtn = $('#pushDiagFix');
  if (pushDiagFixBtn) pushDiagFixBtn.addEventListener('click', pushDiagFixNow);

  /* ---------- PWA 설치 가이드 ----------
   * beforeinstallprompt 는 크롬 계열 안드로이드에서만 옵니다.
   * 아이폰 Safari·카톡/X/인스타 인앱 브라우저에서는 아예 발생하지 않아서,
   * 예전에는 버튼이 영영 숨겨졌습니다. 이제는 설치된 상태(스탠드얼론)가 아니면 항상 보여주고,
   * 누르면 지금 환경에 맞는 순서로 따라하기 안내를 띄웁니다. */
  var installPrompt = null;
  var INSTALL_HIDE_KEY = 'dk.signal.install.hide';

  function isStandalone() {
    /* v3.67.29 — 안드로이드 네이티브 앱(APK) 안에서는 이미 설치된 앱이므로 PWA 설치 안내를 숨깁니다. */
    if (DK_NATIVE) return true;
    try {
      if (window.matchMedia) {
        if (window.matchMedia('(display-mode: standalone)').matches) return true;
        if (window.matchMedia('(display-mode: fullscreen)').matches) return true;
        if (window.matchMedia('(display-mode: minimal-ui)').matches) return true;
      }
    } catch (e) {}
    try { if (navigator.standalone === true) return true; } catch (e) {}
    return false;
  }

  function envInfo() {
    var ua = navigator.userAgent || '';
    var ios = /iPhone|iPad|iPod/i.test(ua);
    var android = /Android/i.test(ua);
    /* 카카오톡·X(트위터)·인스타·페북·라인·네이버 앱 안에서 열린 경우 */
    var inapp = /KAKAOTALK|KakaoTalk|NAVER\(|NAVER\/|DaumApps|Daum|Instagram|FBAN|FBAV|FB_IAB|Line\/|Twitter|X-Client|everytime/i.test(ua);
    return { ios: ios, android: android, desktop: !ios && !android, inapp: inapp };
  }

  function deviceLabel(env) {
    if (env.ios) return T('install.deviceIos');
    if (env.android) return T('install.deviceAndroid');
    return T('install.deviceDesktop');
  }

  function syncInstallUI() {
    var standalone = isStandalone();
    var btn = $('#installBtn');
    if (btn) {
      btn.hidden = standalone;
      btn.setAttribute('aria-label', T(standalone ? 'install.already' : 'install.installAria'));
    }
    var card = $('#installCard');
    if (card) card.hidden = standalone || store.get(INSTALL_HIDE_KEY, '0') === '1';
    var cta = $('#installCta');
    if (cta) cta.hidden = !installPrompt;
    var done = $('#installDone');
    if (done) done.hidden = !standalone;
  }

  function renderInstallGuide() {
    var env = envInfo();
    var dev = $('#installDevice');
    if (dev) dev.textContent = T('install.detected', { device: deviceLabel(env) });

    var inapp = $('#installInapp');
    if (inapp) inapp.hidden = !env.inapp;

    /* 지금 쓰는 기기의 안내를 맨 위로 올립니다 (인앱 브라우저 주의 → 기기별 순서 → 나머지). */
    var iosSec = $('#installIos');
    var andSec = $('#installAndroid');
    var deskSec = $('#installDesktop');
    var manual = $('#installManualTitle');
    if (deskSec) deskSec.hidden = !env.desktop;
    if (iosSec && andSec) {
      var first = env.ios ? iosSec : andSec;
      var second = env.ios ? andSec : iosSec;
      if (env.desktop) {
        first = iosSec; second = andSec;
        iosSec.style.order = '8'; andSec.style.order = '9';
        iosSec.classList.remove('is-here'); andSec.classList.remove('is-here');
        if (deskSec) { deskSec.style.order = '7'; deskSec.classList.add('is-here'); }
      } else {
        first.style.order = '7';
        second.style.order = '8';
        first.classList.add('is-here');
        second.classList.remove('is-here');
      }
    }
    if (manual) manual.style.order = '6';
    if (inapp) inapp.style.order = '5';
    var cta = $('#installCta');
    if (cta) cta.style.order = '3';
    var done = $('#installDone');
    if (done) done.style.order = '4';
    var head = $('.in-sheet .lg-head');
    if (head) head.style.order = '0';
    var lead = $('.in-lead');
    if (lead) lead.style.order = '1';
    if (dev) dev.style.order = '2';
  }

  function openInstall() {
    var modal = $('#installModal');
    if (!modal) return;
    syncInstallUI();
    renderInstallGuide();
    modal.hidden = false;
  }
  function closeInstall() {
    var modal = $('#installModal');
    if (modal) modal.hidden = true;
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    installPrompt = e;
    syncInstallUI();
    if ($('#installModal') && !$('#installModal').hidden) renderInstallGuide();
  });
  window.addEventListener('appinstalled', function () {
    installPrompt = null;
    store.set(INSTALL_HIDE_KEY, '1');
    syncInstallUI();
    closeInstall();
    showBanner(T('install.doneTitle'), T('install.doneBody'));
  });

  var installBtn = $('#installBtn');
  if (installBtn) installBtn.addEventListener('click', openInstall);
  var installCardBtn = $('#installCardBtn');
  if (installCardBtn) installCardBtn.addEventListener('click', openInstall);
  var installCardX = $('#installCardX');
  if (installCardX) installCardX.addEventListener('click', function () {
    store.set(INSTALL_HIDE_KEY, '1');
    syncInstallUI();
  });
  var installClose = $('#installClose');
  if (installClose) installClose.addEventListener('click', closeInstall);
  var installVeil = $('#installVeil');
  if (installVeil) installVeil.addEventListener('click', closeInstall);
  var promptBtn = $('#installPromptBtn');
  if (promptBtn) promptBtn.addEventListener('click', function () {
    if (!installPrompt) {
      closeInstall();
      showBanner(T('banner.installTitle'), T('banner.installBody'));
      return;
    }
    installPrompt.prompt();
    installPrompt.userChoice.then(function () {
      installPrompt = null;
      syncInstallUI();
      renderInstallGuide();
    }).catch(function () {});
  });

  if (!window.__DK_PREVIEW__ && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.protocol === 'http:')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').then(function (reg) {
        swReg = reg;
      }).catch(function () {});
      navigator.serviceWorker.ready.then(function (reg) { swReg = reg; }).catch(function () {});
    });
  }

  window.addEventListener('online', function () { setNote(T('banner.online')); });

  /* 인게임 시트·설치 안내: Esc 로 닫기 */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var svSheet = $('#svSheet');
    if (svSheet && !svSheet.hidden) { closeSurvey(); return; }
    var themeModal = $('#themeModal');
    if (themeModal && !themeModal.hidden) { closeThemeSheet(); return; }
    var install = $('#installModal');
    if (install && !install.hidden) { closeInstall(); return; }
    var summary = $('#summaryModal');
    if (summary && !summary.hidden) { closeSummary(); return; }
    var addLink = $('#addLinkModal');
    if (addLink && !addLink.hidden) { closeAddLink(); return; }
    var supPop = $('#supPop');
    if (supPop && !supPop.hidden) { closeSupportPop(); return; }
    var apkLaunch = $('#apkLaunchPop');
    if (apkLaunch && !apkLaunch.hidden) { closeApkLaunchPop(); return; }
    var arnNotice = $('#aramNoticePop');
    if (arnNotice && !arnNotice.hidden) { closeAramNoticePop(); return; }
    var apkUp = $('#apkUpPop');
    if (apkUp && !apkUp.hidden) { closeApkUpdatePop(); return; }
    var upPop = $('#upPop');
    if (upPop && !upPop.hidden) { closeUpdatePop(); return; }
    var votePop = $('#votePop');
    if (votePop && !votePop.hidden) { closeVotePop(); return; }
    var alertSheet = $('#alertSheet');
    if (alertSheet && !alertSheet.hidden) { closeAlertSheet(); return; }
    var calSheet = $('#calSheet');
    if (calSheet && !calSheet.hidden) { closeCalSheet(); return; }
    if (lgOpenKey) closeLive();
  });

  /* ---------- 언어 변경 ---------- */
  window.I18N.onChange(function () {
    /* ?lang= 로 들어온 경우, 사용자가 바꾼 언어를 주소에도 반영해 새로고침 때 되돌아가지 않게 합니다. */
    try {
      var sp = new URLSearchParams(location.search);
      if (sp.get('lang')) {
        sp.set('lang', lang());
        history.replaceState(null, '', location.pathname + '?' + sp.toString() + location.hash);
      }
    } catch (e) {}
    applyStatic();
    renderLangSwitch();
    updateThemeUI();
    syncInstallUI();
    dkfRenderAll();
    if ($('#installModal') && !$('#installModal').hidden) renderInstallGuide();
    if (lgOpenKey) closeLive();
    renderAll();
    applyLiveStatus();
    /* 요약 카드 시트가 열려 있으면 카드·경기 선택 바텀시트 글자도 새 언어로 다시 그립니다 (v3.25.0) */
    if ($('#summaryModal') && !$('#summaryModal').hidden) renderSummaryPreview();
    if ($('#votePop') && !$('#votePop').hidden) renderVotePop();
    if ($('#supPop') && !$('#supPop').hidden) renderSupPop();
    if ($('#apkUpPop') && !$('#apkUpPop').hidden) renderApkUpdatePop();
    if ($('#apkLaunchPop') && !$('#apkLaunchPop').hidden) renderApkLaunchPop();
    if ($('#aramNoticePop') && !$('#aramNoticePop').hidden) renderAramNoticePop();
    /* v3.41.0 — 번역은 화면 언어로 받으므로 언어를 바꾸면 번역 캐시를 비우고 다시 채웁니다 */
    FC.tr = {};
    /* v3.67.47 — 메시지북(입덕 계기 · 첫인상 vs 현인상) 번역 캐시도 함께 비웁니다 */
    BK.storyTr = {};
    BK.fiTr = {};
    if (typeof BK.fiOpen === 'object' && BK.fiOpen) BK.fiOpen = {};
    if (typeof MP.tr === 'object' && MP.tr) MP.tr = {};
    /* v3.60.0 — 이전 언어 잔류 수정 (뮤즈 리포트 A-1 1번)
     *  · 지금 보고 있지 않은 탭의 동적 카드(1초 응원·오늘의 질문·메시지북 표지)까지
     *    탭과 상관없이 새 언어로 다시 그리고, 응원·메시지북 데이터도 새로 받아 옵니다.
     *  · 예전에는 다른 탭에 있는 동안에는 다시 그리지 않아, 돌아왔을 때 이전 언어가 남았습니다. */
    try {
      fcRenderPicks(); fcRenderMeta(); fcRenderTabCounts();
      fcRenderList(); bkRenderCover(); bkRenderCorners();
      if (typeof chbClear === 'function') { chbClear(); renderCheerBanner(); }
    } catch (e) {}
    var hadFC = FC.loaded, hadBK = BK.loaded;
    FC.loaded = false; BK.loaded = false;
    if (canUseApi() && !LIVE.offline) {
      if (hadFC) fcLoad(true);
      if (hadBK) bkLoad(true);
    }
    /* v3.58.0 — 번역 바의 언어 칩(내 언어 제외)과 ON/OFF 표기도 새 언어로 */
    renderTrBar();
    /* v3.49.1 — 가사 팝업이 열려 있으면 번역 버튼·번역문도 새 언어 기준으로 다시 그립니다 */
    if ($('#plModal') && !$('#plModal').hidden) { PLM.trOn = false; PLM.note = ''; plmRenderAll(); }
    /* v3.46.0 — 팬 응원 3칸 중 지금 보고 있는 칸도 새 언어로 다시 그립니다(곡·앙케이트·이야기 목록) */
    if (FC.view === 'playlist' && PL.loaded) plRenderAll();
    if (FC.view === 'book' && BK.loaded) bkRenderAll();
    if (canUseApi() && !LIVE.offline) refreshLive();
  });

/* ---------- 🐾 랜덤 출몰 친구들 · 톡! 잡기 · 수집 도감 (v3.57.0) ----------
 * 화면 아래쪽을 아장아장 지나가는 7종(5인 동물 + 딮붕이 + 왕부채)을 톡 잡아 모읍니다.
 *  · 타이머로 주기적으로 뜨지 않습니다 — 앱 첫 진입/탭을 옮길 때만 굴립니다 (v3.57.1 · 12-09 수아 님)
 *  · 도란은 '팬 응원' 탭에서만 2%(희귀) · 나머지 6종은 5개 탭에서 8%

 *  · 마지막 출몰·퇴장 뒤 2분은 쿨타임 · 미수집 친구에 가중치
 *  · 20% 확률로 ⚡ 초고속 출몰 — 정확히 3초만 지나가고, 못 잡으면 슝 사라집니다
 *  · 모달이 열려 있거나 게임 탭이면 자동으로 멈추고, 도감에서 출몰을 끌 수 있습니다
 *  · 7종 완주 → 🎊 기념 카드(PNG 저장) + 🚗 딮붕이1 칭호(응원 글·티켓팅 랭킹 배지)
 * 도감은 게임 탭의 2단 스위치 [🎟️ 티켓팅 연습 | 🐾 친구들 도감] 안에 있습니다.
 * v3.57.5 — 한 마리도 못 잡았을 때(0/7)는 게임 탭 입구를 '❓ 히든 (0/7)' 으로 띄우고,
 * 눌러 들어가면 이름·그림·보상 스포일러 없이 안내와 7개의 ❓ 잠금 슬롯만 보여 줍니다.
 * 첫 친구를 잡는 순간 그 자리에서 🐾 친구들 도감 (1/7) 으로 열립니다(2026-12-09 수아 님).
 * 수집 상태는 이 기기에만 저장됩니다. 서버에는 7/7 을 처음 채운 순간의 '완주 1건'(기기 해시·시각·칭호 여부)만
 * 익명으로 보내 관리자 화면의 완주자 수를 셉니다(v3.57.2 · 같은 기기는 한 번만).
 */
  var DKF_KEY = 'dk.signal.dex';
  var DKF_TITLE_BADGE = 'dkb1';
  var DKF_FAST_RATE = 0.20;        /* ⚡ 초고속 출몰 확률 */
  var DKF_FAST_MS = 3000;          /* 초고속은 정확히 3초 */
  /* v3.57.1 — '너무 자주 뜬다'는 수아 님 지적(12-09)으로 주기 타이머 출몰을 없앴습니다.
   *  · 굴리는 순간: 앱 첫 진입, 그리고 홈·캘린더·팬응원·영상·전적·기록 탭으로 옮길 때 (게임 탭 제외)
   *  · 도란은 '팬 응원' 탭에서만 2% (희귀 SSR) — 다른 탭에서는 도란이 나오지 않습니다.
   *  · 나머지 6종(카나비·쇼메이커·스매쉬·딜라이트·딮붕이·왕부채)은 그 5개 탭 어디서든 8%
   *  · 마지막 출몰(또는 퇴장) 뒤 2분은 다시 안 뜸
   *  · 한 페이지를 가만히 보고 있으면 타이머로 튀어나오지 않습니다. */
  var DKF_RATE = 0.08;             /* 나머지 6종 — 탭을 옮길 때 굴리는 확률 (8%) */
  var DKF_DORAN_RATE = 0.02;       /* 도란 — '팬 응원' 탭에서만 2% */
  var DKF_DORAN_TAB = 'cheer';
  var DKF_COOL_MS = 120000;        /* 마지막 출몰·퇴장 뒤 최소 2분 쿨타임 */
  var DKF_FRIENDS = [
    { id: 'doran', file: 'doran.webp', motion: 'walk', lines: ['dkf.l.doran1', 'dkf.l.doran2'] },
    { id: 'kanavi', file: 'kanavi.webp', motion: 'walk', lines: ['dkf.l.kanavi1', 'dkf.l.kanavi2'] },
    { id: 'showmaker', file: 'showmaker.webp', motion: 'walk', lines: ['dkf.l.showmaker1', 'dkf.l.showmaker2'] },
    { id: 'smash', file: 'smash.webp', motion: 'walk', lines: ['dkf.l.smash1', 'dkf.l.smash2'] },
    { id: 'delight', file: 'delight.webp', motion: 'walk', lines: ['dkf.l.delight1', 'dkf.l.delight2'] },
    { id: 'car', file: 'car.webp', motion: 'drive', nameKey: 'dkf.n.car', lines: ['dkf.l.car1', 'dkf.l.car2'] },
    { id: 'fan', file: 'fan.webp', motion: 'float', nameKey: 'dkf.n.fan', kindKey: 'dkf.k.fan', lines: ['dkf.l.fan1', 'dkf.l.fan2'] }
  ];
  var DKF_KIND_KEY = {
    doran: 'dkf.k.doran', kanavi: 'dkf.k.kanavi', showmaker: 'dkf.k.showmaker',
    smash: 'dkf.k.smash', delight: 'dkf.k.delight'
  };
  var DKF = {
    got: {}, spawn: true, title: true, doneAt: 0,
    loaded: false, cur: null, raf: 0, last: '',
    lastAt: 0, entryPending: false, testMode: false, lastResult: '',
    catchOpen: false, cardOpen: false, view: 'ticket',
    gateLocked: null, pendingReveal: false,
    imgCache: {}
  };

  function dkfLoad() {
    var d = null;
    try { d = JSON.parse(store.get(DKF_KEY, '{}')); } catch (e) { d = null; }
    if (!d || typeof d !== 'object') d = {};
    DKF.got = (d.got && typeof d.got === 'object') ? d.got : {};
    DKF.spawn = d.spawn !== false;
    DKF.title = d.title !== false;
    DKF.doneAt = Number(d.doneAt) || 0;
    DKF.loaded = true;
  }
  function dkfSave() {
    store.set(DKF_KEY, JSON.stringify({ got: DKF.got, spawn: DKF.spawn, title: DKF.title, doneAt: DKF.doneAt }));
  }
  function dkfCount() {
    var n = 0;
    for (var i = 0; i < DKF_FRIENDS.length; i++) if (DKF.got[DKF_FRIENDS[i].id]) n++;
    return n;
  }
  function dkfFull() { return dkfCount() === DKF_FRIENDS.length; }
  /* 응원 글·티켓팅 랭킹에 붙일 🚗 딮붕이1 — 7종 완주 + 그 칭호를 장착 */
  function dkfTitleOn() {
    if (!dkfFull()) return false;
    try { if (window.DKT) return !!(DKT.me() && DKT.me().equipped === 's101'); } catch (e) {}
    return false;
  }

  /* ---------- v3.57.2 서버 집계 — 7종 완주를 딱 한 번만 알립니다 ----------
   *  수아 님(12-09): "7종 완주할 때마다 서버에 카운트가 올라가서 관리자 페이지에서 몇 명인지 보이게"
   *  · 7/7 을 처음 채운 순간 1회 + 🚗 딮붕이1 칭호를 켜고 끈 순간만 POST /api/ticketing { action:'dex' }
   *  · 같은 기기는 localStorage(dk.signal.dexReported · dk.signal.dexBadge)로 다시 보내지 않습니다.
   *    (서버도 기기 해시로 한 번만 세서 두 번 집계되지 않습니다)
   *  · 실패해도 화면에는 아무 일도 없고, 다음에 7/7 인 채로 앱을 열면 다시 시도합니다. */
  var DKF_REPORTED_KEY = 'dk.signal.dexReported';
  var DKF_BADGE_KEY = 'dk.signal.dexBadge';
  var DKF_REPORTING = false;
  function dkfReportDex() {
    if (!dkfFull() || DKF.testMode || DKF_REPORTING) return;
    var on = dkfTitleOn() ? '1' : '0';
    var sent = store.get(DKF_REPORTED_KEY, '') === '1';
    if (sent && store.get(DKF_BADGE_KEY, '') === on) return;
    DKF_REPORTING = true;
    var dev = '';
    try { dev = fcDevice(); } catch (e) { dev = ''; }
    var done = function (ok) {
      DKF_REPORTING = false;
      if (!ok) return;
      store.set(DKF_REPORTED_KEY, '1');
      store.set(DKF_BADGE_KEY, on);
    };
    try {
      fetch('/api/ticketing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        keepalive: true,
        body: JSON.stringify({ action: 'dex', device: dev, count: dkfCount(), badge: on === '1' ? DKF_TITLE_BADGE : '' })
      }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) { done(!!(d && d.ok)); })
        .catch(function () { done(false); });
    } catch (e) { done(false); }
  }
  function dkfFriendById(id) {
    for (var i = 0; i < DKF_FRIENDS.length; i++) if (DKF_FRIENDS[i].id === id) return DKF_FRIENDS[i];
    return null;
  }
  function dkfNameOf(f) {
    if (!f) return '';
    if (!f.nameKey) {
      for (var i = 0; i < PLAYERS.length; i++) if (PLAYERS[i].key === f.id) return pName(PLAYERS[i]);
      return f.id;
    }
    return T(f.nameKey);
  }
  function dkfKindOf(f) {
    if (!f) return '';
    var key = f.kindKey || DKF_KIND_KEY[f.id];
    return key ? T(key) : '';
  }
  function dkfDateText(iso) {
    var d = new Date(iso);
    if (!d || isNaN(d.getTime())) return '';
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate());
  }

  /* ---------- 게임 탭 2단 스위치 (🎟️ 티켓팅 연습 | 🐾 친구들 도감) ---------- */
  function dkfToast(msg) {
    showBanner(T('app.short'), msg, 3600);
  }
  function dkfLocked() { return dkfCount() === 0; }
  function gpSetView(view, opts) {
    /* v3.62.0 — 위 스위치: 🎮 미니게임 2(ticket) | 🏅 도감·칭호(title).
     *   title 안의 아래 스위치: 🏅 칭호(title) | 🐾 친구들(friends). */
    var v = (view === 'friends' || view === 'title') ? 'title' : 'ticket';
    var sub = view === 'friends' ? 'friends' : 'title';
    DKF.view = v;
    $$('#gpSwitch [data-gp-view]').forEach(function (b) {
      var on = b.getAttribute('data-gp-view') === v;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', String(on));
    });
    var ticket = $('#gpPaneTicket');
    var titlePane = $('#gpPaneTitle');
    var friends = $('#gpPaneFriends');
    var main = $('#gpTitleMain');
    if (ticket) ticket.hidden = v !== 'ticket';
    if (titlePane) titlePane.hidden = v !== 'title';
    if (friends) friends.hidden = !(v === 'title' && sub === 'friends');
    if (main) main.hidden = !(v === 'title' && sub === 'title');
    $$('#gpSubSwitch [data-gp-sub]').forEach(function (b) {
      var on = b.getAttribute('data-gp-sub') === sub;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', String(on));
    });
    if (v === 'title') {
      try { if (window.DKT) window.DKT.render(); } catch (e) {}
      if (sub === 'title') { try { if (window.DKW) window.DKW.open(); } catch (e) {} }
      else dkfRenderDex();
    }
    if (!(opts && opts.keepScroll)) {
      try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
    }
  }
  /* 잡기 팝업의 [도감 보기] — 게임 탭의 🐾 친구들 도감으로 바로 이동 */
  function dkfGoDex() {
    dkfCloseCatch(true);
    switchTab('game');
    gpSetView('friends');
  }

  /* v3.62.0 — 미니게임 2: 🛍️ DK 굿즈 오픈런 연습 (games/goods.html · 티켓팅과 같은 iframe 서브화면) */
  function gdOpen(opts) {
    var view = $('#gdView');
    if (!view) return;
    var frame = $('#gdFrame');
    if (frame && !frame.getAttribute('src')) {
      var base = document.documentElement.getAttribute('data-base');
      frame.src = './games/goods.html?embed=1&theme=' + (base === 'white' ? 'light' : 'dark') +
        '&lang=' + encodeURIComponent(lang()) + '&v=36738';
    }
    view.hidden = false;
    document.body.classList.add('is-sheet');
    var back = $('#gdBack');
    if (back) { try { back.focus({ preventScroll: true }); } catch (e) {} }
    /* v3.67.3 — 주간 한정 팝업의 [시크릿 티켓 받으러 가기] → 굿즈 화면 안 주간 한정 화면으로 바로 */
    if (opts && opts.weekly) gdGoWeekly();
  }
  /* 굿즈 iframe 이 준비될 때까지 몇 번 보내고, 굿즈 화면은 첫 신호만 처리합니다(중복 입장 방지). */
  function gdGoWeekly() {
    var frame = $('#gdFrame');
    if (!frame) return;
    var sent = 0;
    var send = function () {
      try {
        var w = frame.contentWindow;
        if (w) w.postMessage({ type: 'dk-weekly-go' }, location.origin);
      } catch (e) {}
    };
    send();
    var t = setInterval(function () {
      sent++;
      send();
      if (sent >= 5) clearInterval(t);
    }, 400);
  }
  function gdClose() {
    var view = $('#gdView');
    if (!view || view.hidden) return;
    view.hidden = true;
    document.body.classList.remove('is-sheet');
    try { if (window.DKT) window.DKT.evaluate(); } catch (e) {}
  }

  /* ---------- 그리기 ---------- */
  function dkfDotsHTML(n) {
    var out = '';
    for (var i = 0; i < DKF_FRIENDS.length; i++) out += '<i' + (i < n ? ' class="on"' : '') + '></i>';
    return out;
  }
  /* ---------- 0/7 = '❓ 히든' (v3.57.5) ----------
   * v3.57.1 은 0/7 이면 도감 UI 를 통째로 숨겼지만, 2026-12-09 수아 님은
   * "히든표시도 해줘" — 게임 탭에 [🎟️ 티켓팅 연습 | ❓ 히든 (0/7)] 을 그대로 띄우고,
   * 눌러 들어가면 이름·그림·보상 스포일러 없이 안내와 7개의 ❓ 잠금 슬롯만 보여 줍니다.
   * 한 마리라도 잡으면 그 자리에서 🐾 친구들 도감 (1/7) 으로 열립니다.
   * 첫 페인트는 index.html 의 html[data-dex="zero|on"] 로 미리 맞춰 두어
   * 잠깐 '🐾 친구들 도감'이 보였다 바뀌는 깜빡임이 없습니다. */
  function dkfGate(reveal) {
    var hidden = dkfLocked();
    var was = DKF.gateLocked;
    DKF.gateLocked = hidden;
    try { document.documentElement.setAttribute('data-dex', hidden ? 'zero' : 'on'); } catch (e) {}
    if (hidden) { DKF.pendingReveal = false; return; }
    /* 0/7 → 1/7 로 바뀐 그 순간만 짠! (나중에 게임 탭에 들어올 때 보여 줍니다) */
    if (reveal && was === true) DKF.pendingReveal = true;
    dkfRevealPending();
  }
  /* 첫 친구를 잡았을 때 — 게임 탭이 눈앞에 보이는 순간에만 드러냅니다(다른 탭에 있으면 기다립니다) */
  function dkfRevealPending() {
    if (!DKF.pendingReveal) return;
    var panel = $('#panel-game');
    if (state.tab !== 'game' || !panel || panel.hidden) return;
    DKF.pendingReveal = false;
    ['#gpSwitch', '.dkf-gm-in'].forEach(function (sel, i) {
      var el = $(sel);
      if (!el) return;
      el.classList.remove('is-reveal');
      void el.offsetWidth;              /* 애니메이션을 처음부터 다시 */
      el.style.animationDelay = (i * 0.09) + 's';
      el.classList.add('is-reveal');
      setTimeout(function () { el.classList.remove('is-reveal'); }, 1700);
    });
  }
  function dkfRenderSwitch() {
    var n = dkfCount();
    var hid = n === 0;
    dkfGate(true);
    /* 라벨(🐾 친구들 도감 ↔ ❓ 히든)은 html[data-dex] 로 CSS 가 바꿉니다 —
     * data-i18n 이 붙은 span 을 지우지 않아 언어를 바꿔도 10개국어가 그대로 유지됩니다. */
    $$('#gpSwitch [data-gp-view="friends"], .dkf-gm-in').forEach(function (b) {
      b.classList.remove('is-locked');
      if (b.hasAttribute('role')) b.setAttribute('aria-disabled', 'false');
    });
    var badge = $('#gpDexN');
    if (badge) badge.textContent = n + '/7';
    var chip = $('#gpDexChip');
    if (chip) chip.textContent = n + '/7';
    var av = $('#gpDexAv');
    if (av) {
      /* 0/7 이면 누구인지 미리 보여 주지 않고 ❓ 만 (스포일러 없이) */
      var first = DKF_FRIENDS.filter(function (f) { return DKF.got[f.id]; })[0];
      av.innerHTML = (hid || !first)
        ? '<span class="dkf-gm-paw" aria-hidden="true">❓</span>'
        : '<img src="./assets/friends/' + first.file + '" alt="">';
    }
  }
  function dkfRenderDex() {
    var grid = $('#dkfGrid');
    var n = dkfCount();
    var hid = n === 0;
    var cnt = $('#dkfDexN');
    if (cnt) cnt.textContent = n + ' / 7';
    dkfRenderSwitch();
    /* 0/7 — 이름·그림·보상은 모두 감추고 7개의 ❓ 잠금 슬롯 + 안내 한 줄만 */
    var intro = $('#dkfHidIntro');
    if (intro) {
      intro.textContent = hid ? T('dkf.hiddenIntro', { n: n }) : '';
      intro.hidden = !hid;
    }
    /* 출몰 토글·🚗 딮붕이1 칭호·완주 보상은 한 마리 잡은 뒤에만 (보상 스포일러 방지) */
    var opts = $('.dkf-opts');
    if (opts) opts.hidden = hid;
    var rwRow = $('#dkfRw');
    if (rwRow) rwRow.hidden = hid;
    if (grid) {
      grid.classList.toggle('is-hidden', hid);
      if (hid) {
        grid.innerHTML = DKF_FRIENDS.map(function () {
          return '<div class="dkf-tile is-lock is-hid" aria-hidden="true"><span class="dkf-t-q">?</span></div>';
        }).join('');
      } else {
        grid.innerHTML = DKF_FRIENDS.map(function (f) {
          var got = DKF.got[f.id];
          var kind = dkfKindOf(f);
          return '<div class="dkf-tile' + (got ? ' is-got' : ' is-lock') + '" data-dkf-tile="' + f.id + '">' +
            (got ? '' : '<span class="dkf-t-new">?</span>') +
            '<span class="dkf-t-img"><img class="' + (got ? '' : 'is-lock') + '" src="./assets/friends/' + f.file + '" alt=""></span>' +
            '<b>' + esc(got ? dkfNameOf(f) : '???') + '</b>' +
            '<small>' + esc(got ? (kind || '') : '???') + '</small>' +
          '</div>';
        }).join('');
        /* 잡은 친구를 누르면 그 친구의 한마디 카드를 다시 봅니다 */
        $$('#dkfGrid [data-dkf-tile]').forEach(function (el) {
          el.addEventListener('click', function () {
            var f = dkfFriendById(el.getAttribute('data-dkf-tile'));
            if (!f || !DKF.got[f.id]) return;
            dkfOpenCatch(f, !!DKF.got[f.id].fast, false);
          });
        });
      }
    }
    var swS = $('#dkfSwSpawn');
    if (swS) {
      swS.classList.toggle('is-on', !!DKF.spawn);
      swS.setAttribute('aria-checked', String(!!DKF.spawn));
    }
    var full = n === 7;
    var swT = $('#dkfSwTitle');
    if (swT) {
      swT.disabled = !full;
      swT.classList.toggle('is-on', full && DKF.title);
      swT.setAttribute('aria-checked', String(full && DKF.title));
    }
    var rw = $('#dkfRw');
    var rwT = $('#dkfRwT');
    var rwS = $('#dkfRwS');
    var card = $('#dkfCardBtn');
    if (rw) rw.classList.toggle('is-open', full);
    if (rwT) rwT.textContent = T(full ? 'dkf.rwDone' : 'dkf.rwTitle');
    if (rwS) rwS.textContent = T(full ? 'dkf.rewardDone' : 'dkf.rewardMore');
    if (card) card.disabled = !full;
    if (DKF.cardOpen) dkfDrawCard();
  }
  function dkfRenderAll() {
    dkfRenderSwitch();
    if (DKF.view === 'friends') dkfRenderDex();
    if (DKF.cardOpen) dkfDrawCard();
  }

  /* ---------- 출몰 ---------- */
  function dkfBlocked() {
    if (!DKF.spawn) return true;
    if (DKF.catchOpen || DKF.cardOpen) return true;
    if (document.hidden) return true;
    /* 게임 탭(티켓팅 연습·친구들 도감)에서는 방해하지 않습니다 */
    if (state.tab === 'game' || document.body.classList.contains('tk-open')) return true;
    var mods = document.querySelectorAll('[aria-modal="true"]');
    for (var i = 0; i < mods.length; i++) {
      var m = mods[i];
      if (m.closest('.dkf-pop, .dkf-cardview')) continue;
      if (m.hidden) continue;
      if (dkfVisible(m)) return true;
    }
    return false;
  }
  /* 닫힌 시트(#homeCustom 처럼 display:none 인 겉껍질 안)는 rect 가 남아 있어도 '안 보임'으로 봅니다. */
  function dkfVisible(el) {
    try {
      if (el.checkVisibility) return el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    } catch (e) {}
    var cs = null;
    try { cs = getComputedStyle(el); } catch (e) { cs = null; }
    if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0)) return false;
    return el.getClientRects().length > 0;
  }
  function dkfBounds() {
    var host = $('.app') || document.body;
    var r = host.getBoundingClientRect();
    var left = Math.max(0, r.left);
    var right = Math.min(window.innerWidth, r.right);
    if (!(right - left > 220)) { left = 0; right = window.innerWidth; }
    return { left: left, right: right, top: Math.max(0, r.top) };
  }
  function dkfPick(excludeId) {
    var total = 0, pool = [];
    DKF_FRIENDS.forEach(function (f) {
      if (excludeId && f.id === excludeId) return;   /* 도란은 팬 응원 전용이라 여기서 뺍니다 */
      var w = DKF.got[f.id] ? 1 : 1.7;     /* 아직 못 모은 친구가 조금 더 자주 */
      if (f.id === DKF.last) w *= 0.45;    /* 같은 친구가 연달아 나오지 않게 */
      total += w;
      pool.push({ f: f, w: w });
    });
    var r = Math.random() * total;
    for (var i = 0; i < pool.length; i++) { r -= pool[i].w; if (r <= 0) return pool[i].f; }
    return pool[pool.length - 1].f;
  }
  function dkfClearSpawn() {
    if (DKF.raf) { cancelAnimationFrame(DKF.raf); DKF.raf = 0; }
    if (DKF.cur && DKF.cur.el && DKF.cur.el.parentNode) DKF.cur.el.parentNode.removeChild(DKF.cur.el);
    DKF.cur = null;
  }
  function dkfFrame(t) {
    var c = DKF.cur;
    if (!c) return;
    if (!c.t0) c.t0 = t;
    var p = Math.min(1, (t - c.t0) / c.dur);
    var x = c.x0 + (c.x1 - c.x0) * p;
    var y = c.y;
    if (c.motion === 'float') y += Math.sin(p * Math.PI * 6) * 15;
    c.el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
    if (p >= 1) { dkfClearSpawn(); DKF.lastAt = Date.now(); return; }
    DKF.raf = requestAnimationFrame(dkfFrame);
  }
  function dkfSpawn(opts) {
    if (!(opts && opts.force) && dkfBlocked()) return;
    var layer = $('#dkfLayer');
    if (!layer) return;
    dkfClearSpawn();
    var f = (opts && opts.id) ? dkfFriendById(opts.id) : dkfPick(opts && opts.exclude);
    if (!f) f = DKF_FRIENDS[0];
    DKF.last = f.id;
    var fast = (opts && opts.fast != null) ? !!opts.fast : Math.random() < DKF_FAST_RATE;
    var b = dkfBounds();
    var vh = window.innerHeight;
    var size = fast ? 46 : (f.motion === 'drive' ? 56 : 52);
    if (f.id === 'fan') size = fast ? 44 : 50;
    var el = document.createElement('button');
    el.className = 'dkf dkf-m-' + f.motion + (fast ? ' is-fast' : '');
    el.type = 'button';
    el.setAttribute('data-dkf-id', f.id);
    el.style.setProperty('--dkf-sz', size + 'px');
    el.innerHTML = '<span class="dkf-in"><img src="./assets/friends/' + f.file + '" alt="" draggable="false"></span>';
    el.setAttribute('aria-label', T('dkf.catchAria', { name: dkfNameOf(f) }));
    layer.appendChild(el);

    var dir = Math.random() < 0.5 ? 1 : -1;
    var x0 = dir > 0 ? b.left - 70 : b.right + 6;
    var x1 = dir > 0 ? b.right + 6 : b.left - 70;
    var y = Math.min(vh - 92, Math.max(b.top + 150, vh * (0.60 + Math.random() * 0.24)));
    var dur = fast ? DKF_FAST_MS : (10000 + Math.random() * 4000);
    el.style.transform = 'translate3d(' + x0 + 'px,' + y + 'px,0)';
    if (dir < 0) el.classList.add('is-left');
    DKF.cur = { el: el, f: f, fast: fast, motion: f.motion, x0: x0, x1: x1, y: y, dur: dur, t0: 0 };
    /* 다음 프레임에 살짝 떠오르며 등장 */
    requestAnimationFrame(function () { el.classList.add('is-in'); });

    el.addEventListener('click', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      if (!DKF.cur || DKF.cur.el !== el) return;
      var c = DKF.cur;
      if (DKF.raf) { cancelAnimationFrame(DKF.raf); DKF.raf = 0; }
      el.classList.add('is-got');
      DKF.cur = null;
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 280);
      dkfCatch(c.f, c.fast);
    });

    DKF.raf = requestAnimationFrame(dkfFrame);
  }
  /* ---------- 출몰 굴리기 — 페이지/탭을 옮길 때 8% ----------
   * opts.rand: 검증용(?dkftest=1)에서 Math.random() 대신 넣는 값
   * opts.test: 검증 손잡이가 직접 부를 때 — 테스트 모드에서도 실제로 굴립니다
   * 돌려주는 값: spawn | cool | none | off | game | busy | blocked | hold | testmode */
  function dkfMaybeSpawn(opts) {
    var res;
    if (!DKF.loaded || !DKF.spawn) res = 'off';
    else if (DKF.testMode && !(opts && opts.test)) res = 'testmode';   /* 검증 페이지는 결정적으로만 */
    else if (state.tab === 'game') res = 'game';
    else if (DKF.testHold) res = 'hold';
    else if (DKF.lastAt && Date.now() - DKF.lastAt < DKF_COOL_MS) res = 'cool';
    else if (DKF.cur || DKF.catchOpen || DKF.cardOpen || dkfBlocked()) res = 'blocked';
    else {
      var r = (opts && opts.rand != null) ? opts.rand : Math.random();
      var doranOk = state.tab === DKF_DORAN_TAB;   /* 도란은 팬 응원 탭에서만 */
      if (doranOk && r < DKF_DORAN_RATE) {
        DKF.lastAt = Date.now();
        dkfSpawn({ force: true, id: 'doran' });
        res = 'doran';
      } else if (r < (doranOk ? DKF_DORAN_RATE : 0) + DKF_RATE) {
        DKF.lastAt = Date.now();
        dkfSpawn({ force: true, exclude: 'doran' });
        res = 'spawn';
      } else {
        res = 'none';
      }
    }
    if (res !== 'blocked' && res !== 'busy' && res !== 'hold') DKF.entryPending = false;
    DKF.lastResult = res;
    return res;
  }
  /* 앱 첫 진입 — 팝업이 떠 있어 못 굴렸으면, 첫 터치에서 한 번 더 시도합니다(타이머 아님) */
  function dkfIntro() {
    DKF.entryPending = true;
    dkfMaybeSpawn();
    document.addEventListener('pointerdown', function () {
      if (!DKF.entryPending) return;
      dkfMaybeSpawn();
    }, { capture: true, passive: true });
  }

  /* ---------- 톡! 잡기 ---------- */
  function dkfCatch(f, fast) {
    var isNew = !DKF.got[f.id];
    var changed = false;
    if (isNew) {
      DKF.got[f.id] = { at: new Date().toISOString(), fast: fast ? 1 : 0 };
      changed = true;
      if (dkfFull() && !DKF.doneAt) DKF.doneAt = Date.now();
    } else if (fast && !DKF.got[f.id].fast) {
      DKF.got[f.id].fast = 1;   /* 초고속으로도 잡아 봤음 */
      changed = true;
    }
    if (changed) dkfSave();
    dkfRenderAll();
    dkfReportDex();   /* v3.57.2 — 7/7 을 채운 그 순간 서버에 한 번 알립니다 */
    dkfOpenCatch(f, fast, isNew);
  }
  function dkfConfetti(host) {
    if (!host) return;
    var colors = ['var(--accent)', '#FFD37A', '#B7EEF2', '#FFC85C', '#88DBE1'];
    var html = '';
    for (var i = 0; i < 18; i++) {
      var left = 6 + Math.random() * 88;
      var delay = (Math.random() * 0.35).toFixed(2);
      var dur = (0.9 + Math.random() * 0.5).toFixed(2);
      var round = Math.random() < 0.45;
      html += '<i class="' + (round ? 'r' : '') + '" style="left:' + left.toFixed(1) + '%;background:' +
        colors[i % colors.length] + ';animation-delay:' + delay + 's;animation-duration:' + dur + 's"></i>';
    }
    host.innerHTML = html;
  }
  function dkfOpenCatch(f, fast, isNew) {
    var host = $('#dkfCatch');
    if (!host) return;
    DKF.catchOpen = true;
    dkfClearSpawn();
    DKF.lastAt = Date.now();
    var n = dkfCount();
    var img = $('#dkfImg');
    if (img) { img.src = './assets/friends/' + f.file; img.alt = dkfNameOf(f); }
    var nick = $('#dkfCNick');
    if (nick) nick.textContent = dkfNameOf(f);
    var kind = $('#dkfCKind');
    var kindTx = dkfKindOf(f);
    if (kind) { kind.textContent = kindTx; kind.hidden = !kindTx; }
    var line = $('#dkfCLine');
    if (line) line.textContent = T(f.lines[Math.floor(Math.random() * f.lines.length)]);
    var nw = $('#dkfNew');
    if (nw) nw.hidden = !isNew;
    var fa = $('#dkfFast');
    if (fa) fa.hidden = !fast;
    var got = $('#dkfGot');
    if (got) got.textContent = T('dkf.got');
    var cn = $('#dkfCN');
    if (cn) cn.textContent = n + ' / 7';
    var dots = $('#dkfCDots');
    if (dots) dots.innerHTML = dkfDotsHTML(n);
    var rw = $('#dkfCReward');
    if (rw) {
      var full = n === 7;
      rw.classList.toggle('is-done', full);
      rw.innerHTML = T(full ? 'dkf.rewardDone' : 'dkf.rewardMore') +
        (full ? '<br><b>' + esc(T('dkf.rewardCard')) + '</b>' : '');
    }
    var dexBtn = $('#dkfDexBtn');
    if (dexBtn) dexBtn.textContent = T('dkf.openDex');
    dkfConfetti($('#dkfConf'));
    host.hidden = false;
    document.body.classList.add('is-sheet');
    setTimeout(function () { dkfConfetti($('#dkfConf')); }, 900);
    var close = host.querySelector('.dkf-btn.is-s');
    if (close) { try { close.focus({ preventScroll: true }); } catch (e) {} }
  }
  function dkfCloseCatch(quiet) {
    var host = $('#dkfCatch');
    if (host) host.hidden = true;
    DKF.catchOpen = false;
    document.body.classList.remove('is-sheet');
    if (!quiet) DKF.lastAt = Date.now();
  }

  /* ---------- 완주 기념 카드 ---------- */
  function dkfLoadImage(src) {
    return new Promise(function (resolve) {
      var im = new Image();
      im.onload = function () { resolve(im); };
      im.onerror = function () { resolve(null); };
      im.src = src;
    });
  }
  function dkfRoundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function dkfDrawCard() {
    var c = $('#dkfCanvas');
    if (!c) return;
    var ctx = c.getContext('2d');
    var W = c.width, H = c.height;
    var g = ctx.createLinearGradient(0, 0, W * 0.4, H);
    g.addColorStop(0, '#08131C');
    g.addColorStop(0.55, '#0A1C27');
    g.addColorStop(1, '#061019');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    var glow = ctx.createRadialGradient(W / 2, 300, 0, W / 2, 300, 640);
    glow.addColorStop(0, 'rgba(136,219,225,.30)');
    glow.addColorStop(0.55, 'rgba(136,219,225,.07)');
    glow.addColorStop(1, 'rgba(136,219,225,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(136,219,225,.45)';
    ctx.lineWidth = 5;
    dkfRoundRect(ctx, 40, 40, W - 80, H - 80, 44);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(136,219,225,.14)';
    ctx.lineWidth = 2;
    dkfRoundRect(ctx, 62, 62, W - 124, H - 124, 32);
    ctx.stroke();

    var font = '"Pretendard","Noto Sans KR","Apple SD Gothic Neo",sans-serif';
    ctx.textAlign = 'center';

    ctx.fillStyle = 'rgba(136,219,225,.92)';
    ctx.font = '800 28px ' + font;
    ctx.fillText('DK SIGNAL · 2027', W / 2, 168);

    ctx.fillStyle = '#EAF7F9';
    ctx.font = '800 74px ' + font;
    ctx.fillText(T('dkf.cardTitle'), W / 2, 272);

    ctx.fillStyle = 'rgba(183,238,242,.78)';
    ctx.font = '700 32px ' + font;
    ctx.fillText(T('dkf.cardSub'), W / 2, 330);

    /* 5인 동물 — 가운데 정렬 한 줄 */
    var row = ['doran', 'kanavi', 'showmaker', 'smash', 'delight'];
    var step = 184, startX = W / 2 - step * 2;
    row.forEach(function (id, i) {
      var f = dkfFriendById(id);
      var im = DKF.imgCache[id];
      var cx = startX + step * i, cy = 500;
      if (im) {
        var ratio = im.width / im.height;
        var hh = 150, ww = hh * ratio;
        if (ww > 160) { ww = 160; hh = ww / ratio; }
        ctx.drawImage(im, cx - ww / 2, cy - hh / 2, ww, hh);
      }
      ctx.fillStyle = '#DFF6F9';
      ctx.font = '800 26px ' + font;
      ctx.fillText(dkfNameOf(f), cx, 606);
    });

    /* 딮붕이 · 왕부채 */
    var car = DKF.imgCache.car;
    if (car) {
      var cw = 300, ch = cw * (car.height / car.width);
      ctx.drawImage(car, W / 2 - cw / 2 - 70, 668, cw, ch);
    }
    var fan = DKF.imgCache.fan;
    if (fan) {
      var fh = 190, fw = fh * (fan.width / fan.height);
      ctx.drawImage(fan, W / 2 + 170, 662, fw, fh);
    }
    ctx.fillStyle = '#DFF6F9';
    ctx.font = '800 26px ' + font;
    ctx.fillText(T('dkf.n.car'), W / 2 - 70, 930);
    ctx.fillText(T('dkf.n.fan'), W / 2 + 208, 930);

    /* 7칸 게이지 */
    var dots = 7, dw = 62, gap = 14, total = dots * dw + (dots - 1) * gap;
    var dx = W / 2 - total / 2, dy = 986;
    for (var i = 0; i < dots; i++) {
      var dg = ctx.createLinearGradient(dx + i * (dw + gap), dy, dx + i * (dw + gap) + dw, dy);
      dg.addColorStop(0, '#B7EEF2');
      dg.addColorStop(1, '#5CC4CC');
      ctx.fillStyle = dg;
      dkfRoundRect(ctx, dx + i * (dw + gap), dy, dw, 14, 7);
      ctx.fill();
    }

    /* 칭호 배지 */
    ctx.font = '800 34px ' + font;
    var badge = '🚗 ' + T('dkf.titleName');
    var bw = ctx.measureText(badge).width + 64;
    ctx.fillStyle = 'rgba(136,219,225,.16)';
    dkfRoundRect(ctx, W / 2 - bw / 2, 1046, bw, 68, 34);
    ctx.fill();
    ctx.strokeStyle = 'rgba(136,219,225,.55)';
    ctx.lineWidth = 2;
    dkfRoundRect(ctx, W / 2 - bw / 2, 1046, bw, 68, 34);
    ctx.stroke();
    ctx.fillStyle = '#B7EEF2';
    ctx.fillText(badge, W / 2, 1092);

    var dateTx = T('dkf.cardDate', { d: dkfDateText(new Date(DKF.doneAt || Date.now()).toISOString()) });
    ctx.fillStyle = 'rgba(234,247,249,.62)';
    ctx.font = '700 27px ' + font;
    ctx.fillText(dateTx, W / 2, 1176);

    ctx.fillStyle = 'rgba(136,219,225,.55)';
    ctx.font = '700 24px ' + font;
    ctx.fillText('dk-signal.vercel.app', W / 2, 1244);
  }
  function dkfOpenCard() {
    if (!dkfFull()) return;
    var host = $('#dkfCardView');
    if (!host) return;
    DKF.cardOpen = true;
    host.hidden = false;
    document.body.classList.add('is-sheet');
    dkfDrawCard();
    Promise.all(DKF_FRIENDS.map(function (f) {
      return dkfLoadImage('./assets/friends/' + f.file).then(function (im) { if (im) DKF.imgCache[f.id] = im; });
    })).then(function () {
      if (DKF.cardOpen) dkfDrawCard();
    });
  }
  function dkfCloseCard() {
    var host = $('#dkfCardView');
    if (host) host.hidden = true;
    DKF.cardOpen = false;
    document.body.classList.remove('is-sheet');
  }
  function dkfSaveCard() {
    var c = $('#dkfCanvas');
    if (!c || !c.toBlob) return;
    c.toBlob(function (blob) {
      if (!blob) return;
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'dk-signal-2027-dk5-complete.png';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 5000);
      dkfToast(T('dkf.saved'));
    }, 'image/png');
  }

  /* ---------- 이벤트 ---------- */
  function dkfBind() {
    $$('#gpSwitch [data-gp-view]').forEach(function (b) {
      b.addEventListener('click', function () { gpSetView(b.getAttribute('data-gp-view')); });
    });
    /* v3.62.0 — 도감·칭호 안의 아래 스위치 (🏅 칭호 도감 | 🐾 친구들 도감) */
    $$('#gpSubSwitch [data-gp-sub]').forEach(function (b) {
      b.addEventListener('click', function () { gpSetView(b.getAttribute('data-gp-sub')); });
    });
    var gmIn = $('.dkf-gm-in');
    if (gmIn) gmIn.addEventListener('click', function () { gpSetView('friends'); });
    /* v3.63 — 친구들 도감의 🚗 딮붕이1 줄을 누르면 칭호 도감으로 (토글 스위치는 칭호로 옮겼습니다) */
    var titleGo = $('#dkfTitleGo');
    if (titleGo) {
      titleGo.addEventListener('click', function () { gpSetView('title'); });
      titleGo.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); gpSetView('title'); } });
    }
    var dexBtn = $('#dkfDexBtn');
    if (dexBtn) dexBtn.addEventListener('click', dkfGoDex);
    var swS = $('#dkfSwSpawn');
    if (swS) swS.addEventListener('click', function () {
      DKF.spawn = !DKF.spawn;
      dkfSave();
      dkfRenderDex();
      if (!DKF.spawn) dkfClearSpawn();
    });
    var swT = $('#dkfSwTitle');
    if (swT) swT.addEventListener('click', function () {
      if (!dkfFull()) return;
      DKF.title = !DKF.title;
      dkfSave();
      dkfRenderDex();
      dkfReportDex();   /* v3.57.2 — 칭호를 켜고 끈 것도 서버 지표에 반영 */
    });
    var cardBtn = $('#dkfCardBtn');
    if (cardBtn) cardBtn.addEventListener('click', dkfOpenCard);
    var save = $('#dkfSave');
    if (save) save.addEventListener('click', dkfSaveCard);
    document.addEventListener('click', function (e) {
      var close = e.target.closest('[data-dkf-close]');
      if (!close) return;
      var pop = close.closest('.dkf-pop, .dkf-cardview');
      if (!pop) return;
      if (pop.id === 'dkfCatch') dkfCloseCatch();
      else if (pop.id === 'dkfCardView') dkfCloseCard();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (DKF.catchOpen) { dkfCloseCatch(); return; }
      if (DKF.cardOpen) { dkfCloseCard(); }
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        dkfClearSpawn();
      } else if (!DKF.cur) {
        /* 앱으로 다시 돌아온 것도 '진입'으로 봅니다 — 같은 확률·쿨타임 */
        dkfMaybeSpawn();
      }
    });
  }
  function dkfInit() {
    dkfLoad();
    dkfBind();
    dkfRenderSwitch();
    dkfTestHook();   /* 검증 페이지 판정이 먼저 — 그 뒤 첫 진입 굴리기가 결정적으로 돌게 */
    dkfReportDex();  /* v3.57.2 — 예전에 7/7 을 채운 기기도 앱을 열면 한 번 알립니다 */
    dkfIntro();      /* 첫 진입 — 8% 확률로 한 번 굴립니다 */
  }
  /* 검증용 손잡이 — ?dkftest=1 로 열었을 때만 (라이브 화면에는 없습니다) */
  function dkfTestHook() {
    try {
      if (!/[?&]dkftest=1/.test(location.search)) return;
      /* 라이브(팬들이 쓰는 화면)에는 이 손잡이를 두지 않습니다 — 로컬·미리보기 검증 전용 */
      if (/(^|\.)dk-signal\.vercel\.app$/.test(location.hostname)) return;
      DKF.testMode = true;
      window.__DKF_TEST__ = {
        spawn: function (fast, id) { DKF.spawn = true; dkfSpawn({ force: true, fast: fast, id: id }); },
        catchNow: function (id, fast) { dkfCatch(dkfFriendById(id) || DKF_FRIENDS[0], !!fast); },
        seed: function (ids, opts) {
          DKF.got = {};
          (ids || []).forEach(function (id) { DKF.got[id] = { at: new Date().toISOString(), fast: 0 }; });
          if (opts && opts.doneAt) DKF.doneAt = opts.doneAt;
          if (opts && typeof opts.title === 'boolean') DKF.title = opts.title;
          dkfSave();
          dkfRenderAll();
          dkfRenderDex();
        },
        hold: function (on) {
          DKF.testHold = !!on;
          if (on) dkfClearSpawn();
        },
        maybe: function (rand) { return dkfMaybeSpawn({ test: true, rand: rand }); },
        cool: function () { DKF.lastAt = 0; return true; },
        count: dkfCount,
        blocked: dkfBlocked,
        timing: function () {
          return { rate: DKF_RATE, doranRate: DKF_DORAN_RATE, doranTab: DKF_DORAN_TAB,
                   coolMs: DKF_COOL_MS, lastAt: DKF.lastAt, last: DKF.lastResult, entryPending: DKF.entryPending };
        },
        state: function () { return { got: DKF.got, spawn: DKF.spawn, title: DKF.title, view: DKF.view, cur: !!DKF.cur }; }
      };
    } catch (e) {}
  }

  /* ---------- 시작 ---------- */
  loadTheme();
  loadFontSize();
  window.I18N.setLang(window.I18N.lang, { silent: true });
  applyStatic();
  renderLangSwitch();
  updateThemeUI();
  syncInstallUI();
  renderAll();
  applyLiveStatus();
  refreshLive();
  scheduleLivePoll();
  renderTrBar();
  if (!store.get(HC_NEW_KEY, '')) setHomeNew(true);
  renderHomeHiddenLine();
  initEntryPopups();
  /* v3.67.33 — 앱이 열려 있는 상태에서도 22:59 · 23:29 정각이 지나면 마감 임박 팝업을 한 번 엽니다. */
  setTimeout(voteLastDeadlineCheck, 2500);
  setInterval(voteLastDeadlineCheck, 15000);
  dkfInit();
  setInterval(function () {
    if (!document.hidden && !LIVE.offline) refreshLive();
  }, LIVE_INTERVAL);
  /* 방송 경과 시간은 서버 호출 없이 10초마다 다시 계산합니다. */
  setInterval(function () {
    var el = $('#lhElapsed');
    if (!el) return;
    var txt = elapsedText(el.getAttribute('data-start'));
    if (txt && el.textContent !== txt) el.textContent = txt;
  }, 10000);
  /* 인게임 경과 시간은 1분 단위로 다시 그립니다(서버 호출 없이 로컬 계산). */
  setInterval(function () {
    if (LIVE.solo && LIVE.solo.liveGames && LIVE.solo.liveGames.length) {
      renderPick();
      renderBoard();
      renderIgHome();
      if (lgOpenKey) openLive(lgOpenKey);
    } else {
      renderIgHome();
    }
  }, 30000);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && Date.now() - LIVE.lastSync > LIVE_INTERVAL) refreshLive();
    if (!document.hidden && !livePollTimer) scheduleLivePoll();
    /* v3.67.43 — 전적·기록 > 솔로랭크를 보던 중 앱으로 돌아오면 칼바람 목록을 120초 캐시로 확인 */
    if (!document.hidden && state.tab === 'solo' && mtState.view === 'solo') { siAramEnsure(); siArenaEnsure(); }
    /* v3.67.3 — 앱으로 다시 돌아왔을 때도 구독을 조용히 확인(하루 1회 · 중복 없음) */
    if (!document.hidden) verifyPush();
    /* v3.67.33 — 다시 돌아온 순간에도 마감 임박 팝업 확인 */
    if (!document.hidden) voteLastDeadlineCheck();
  });

  /* 창 폭이 바뀌면 지난 알림 머리말도 한 줄/두 줄을 다시 정합니다 */
  window.addEventListener('resize', function () {
    var hub = $('#notifHub');
    if (hub && !hub.hidden) nfFitHead();
    /* v3.67.37 — 안드로이드 앱 출시 팝업이 열려 있으면 압축 여부를 다시 계산 */
    var apkLaunchM = $('#apkLaunchPop');
    if (apkLaunchM && !apkLaunchM.hidden) fitApkLaunchPop();
    /* v3.67.45 — 칼바람 공지 팝업이 열려 있으면 압축 여부를 다시 계산 */
    var arnM = $('#aramNoticePop');
    if (arnM && !arnM.hidden) fitAramNoticePop();
  });

  /* ---------- 🎮 게임 탭 · 🎟️ 롤파크 티켓팅 연습 (v3.56.0) ----------
   * 미니게임 본체는 games/ticketing.html 한 문서(iframe)라 앱의 CSS/JS 와 섞이지 않습니다.
   * 처음 열 때만 src 를 넣고(첫 화면 가벼움), 닫아도 그대로 두어 다시 열면 바로 뜹니다.
   * 앱의 지금 테마(화이트면 light)를 ?theme= 으로 넘겨 게임 화면도 같은 톤으로 시작합니다. */
  var TK_SEEN_KEY = 'dk.signal.gameSeen';
  var TK = { open: false, loaded: false };

  function markGameSeen() {
    var dot = $('#gameTabDot');
    if (dot) dot.hidden = true;
    store.set(TK_SEEN_KEY, 1);
  }

  function tkFrameSrc() {
    var base = document.documentElement.getAttribute('data-base');
    return './games/ticketing.html?embed=1&theme=' + (base === 'white' ? 'light' : 'dark') + '&lang=' + encodeURIComponent(lang()) + '&v=36738';
  }

  function openTicketGame() {
    var host = $('#tkView'), frame = $('#tkFrame');
    if (!host || !frame) return;
    if (!TK.loaded) { frame.src = tkFrameSrc(); TK.loaded = true; }
    host.hidden = false;
    document.body.classList.add('tk-open');
    TK.open = true;
    markGameSeen();
    /* 안드로이드 뒤로가기·브라우저 뒤로가기로도 게임만 닫히게 한 칸 쌓아 둡니다. */
    try { history.pushState({ tk: 1 }, '', location.pathname + location.search + location.hash); } catch (e) {}
    /* 키보드 사용자는 게임 화면으로 바로 들어가게 (돌아가기 버튼은 Tab 으로) */
    if (frame) { try { frame.focus({ preventScroll: true }); } catch (e) {} }
  }

  function closeTicketGame(keepHistory) {
    var host = $('#tkView');
    if (!host || host.hidden) return;
    host.hidden = true;
    document.body.classList.remove('tk-open');
    TK.open = false;
    if (!keepHistory) { try { history.back(); } catch (e) {} }
  }

  window.addEventListener('popstate', function () { if (TK.open) closeTicketGame(true); });
  window.addEventListener('popstate', function () {
    var v = $('#gdView');
    if (v && !v.hidden) { v.hidden = true; document.body.classList.remove('is-sheet'); }
  });

  /* 게임 문서(iframe)가 Esc 를 눌렀을 때 — 게임 안 모달이 없으면 게임 화면을 닫습니다. */
  window.addEventListener('message', function (ev) {
    if (ev.origin !== location.origin) return;
    if (ev.data && ev.data.type === 'tk-close') closeTicketGame();
    /* v3.64.0 — 티켓팅 연습 [닉네임 변경] → 게임 > 🏅 도감·칭호의 닉네임 편집을 엽니다 */
    if (ev.data && ev.data.type === 'title-nick') {
      switchTab('game');
      gpSetView('title');
      setTimeout(function () {
        var b = document.getElementById('dktNickBtn');
        if (b) { try { b.click(); } catch (e) {} }
        else { var m = document.getElementById('wkMount'); if (m) { try { m.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {} } }
      }, 520);
    }
  });

  /* v3.64.0 — 주간 한정 히든: 굿즈 화면에서 [도감에서 보기]를 누르면 굿즈를 닫고 도감으로,
   *  다른 화면(도감·팝업)에서는 DKG.open() 으로 굿즈 오픈런을 엽니다. */
  document.addEventListener('dk-open-titles', function (ev) {
    var id = (ev && ev.detail && ev.detail.id) || '';
    try { gdClose(); } catch (e) {}
    switchTab('game');
    gpSetView('title');
    if (id) setTimeout(function () { try { if (window.DKT) window.DKT.open(id); } catch (e) {} }, 420);
  });
  window.DKG = {
    open: function (opts) { switchTab('game'); gpSetView('ticket'); setTimeout(function () { gdOpen(opts); }, 260); },
    close: function () { try { gdClose(); } catch (e) {} },
    weekPop: { target: wkPopTarget, open: openWeeklyPop, close: closeWeeklyPop, queue: queueWeeklyPop, go: wkPopGo, paint: paintWeeklyPop, sync: wkPopSync, copy: wkPopCopy, state: function () { return wkPopStatus; } }
  };

  if (store.get(TK_SEEN_KEY, 0)) markGameSeen();

  try {
    var params = new URLSearchParams(location.search);
    var initial = params.get('tab');
    /* v3.46.0 — 기록실 안 팬 응원으로 오던 예전 링크/알림도 새 탭으로 이어받습니다. */
    if ((initial === 'records' || initial === 'cheer') && (params.get('cheer') === '1' || params.get('sub') || initial === 'cheer')) {
      initial = 'cheer';
    }
    if (initial && ['feed', 'official', 'cheer', 'video', 'solo', 'records', 'game'].indexOf(initial) > -1) switchTab(initial);
    var sub = params.get('sub') || params.get('cheer');
    if (initial === 'cheer') {
      /* ?tab=records&cheer=1 로 오던 옛 링크는 늘 응원·질문 칸으로 (마지막 칸 기억보다 우선) */
      if (sub === '1' || sub === 'cheer') fcSetView('cheer');
      else if (sub && (sub === 'playlist' || FC_VIEWS.indexOf(sub) > -1)) fcSetView(sub);
    }
    var startWho = params.get('player');
    if (startWho) {
      for (var pi = 0; pi < PLAYERS.length; pi++) {
        if (PLAYERS[pi].key === startWho) { selectPlayer(startWho); break; }
      }
    }
    /* 한 번 적용한 딥링크 파라미터는 주소에서 지웁니다 — 새로고침해도 지금 탭 그대로 (v3.47.0) */
    syncUrlTab(state.tab);
    var langParam = params.get('lang');
    if (langParam && window.I18N.LANGS.some(function (l) { return l.code === langParam; }) && langParam !== lang()) {
      /* v3.63.4 — 공유 링크의 언어는 이번 방문에만 적용하고 기기 기본 언어는 그대로 둡니다. */
      window.I18N.setLang(langParam, { persist: false });
    }
    if (params.get('lang')) {
      /* 주소창에서 ?lang= 을 지워 새로고침 때 다른 사람 링크 언어가 다시 붙지 않게 */
      try {
        params.delete('lang');
        var qs = params.toString();
        history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
      } catch (e) {}
    }
  } catch (e) {}
})();
