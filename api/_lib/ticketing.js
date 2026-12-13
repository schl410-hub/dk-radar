/* 딮기 시그널 · 🎟️ 롤파크 티켓팅 연습 기록 (v3.56.2)
 *
 * 게임(games/ticketing.html)이 한 판이 끝날 때(결제 완료 · 매진 · 선점 시간 초과) 결과 한 건을 보냅니다.
 *   POST /api/ticketing  { mode, success, durationMs, failReason, lang, nickname, ts }
 *   GET  /api/ticketing  → 누적 참여 수 + 모드별 최단 시간 TOP 10 (공개)
 *                          X-Admin-Pin 이 있으면 총계·오늘·모드별·최근 30건·최고 기록·차단 목록까지
 *   POST { action:'blockNick' | 'unblockNick', nickname }  (관리자 PIN)
 *   POST { action:'resetAll' } (관리자 PIN) — 테스트·검증 기록을 모두 지워 0판으로
 *
 * 개인정보
 *   · 이름·전화번호 같은 개인정보는 받지도 남기지도 않습니다.
 *   · 남는 것은 팬이 직접 정한 닉네임(선택) · 모드 · 성공 여부 · 결제까지 걸린 시간뿐입니다.
 *   · IP 는 속도 제한 키의 해시로만 쓰고 원문을 저장하지 않습니다.
 *   · 닉네임은 FAN CHEER 와 같은 금칙어·예약어 검사(api/_lib/cheer.js checkNick)를 12자 기준으로 통과해야 합니다.
 *     걸리면 기록은 남기되 이름 대신 '익명 팬' 으로 올립니다(닉네임 원문은 저장하지 않습니다).
 *
 * 저장 (Upstash Redis · api/_lib/store.js)
 *   dk:tk:all          해시 { n, ok, easy:n, easy:ok, normal:n, normal:ok, final:n, final:ok }  (누적)
 *   dk:tk:{KST날짜}    해시 같은 필드 (TTL 30일)
 *   dk:tk:lb:{mode}    정렬 집합 score = 결제까지 ms · member = `닉네임\u0001시각\u0001id[\u0001배지][\u0001태그][\u0001칭호이름][\u0001칭호ID]` (최대 200개 유지)
 *                      (v3.57.0 — 4번째 칸에 🚗 딮붕이1 칭호 배지 · v3.63 — 5번째 #태그·6번째 칭호 이름
 *                       · v3.65.4 — 7번째 칸에 칭호 ID. 예전 칸 수의 기록도 그대로 읽습니다)
 *                      · 익명(닉네임 없음·기본값)은 `\u0002anon:시각:id` 로 판마다 따로 쌓입니다(조회 때 '익명 팬')
 *   dk:tk:best         해시 { mode: JSON { ms, nick, at } }
 *   dk:tk:recent       JSON 배열 (최근 30건 · TTL 30일)
 *   dk:tk:blocked      해시 { 닉네임키: JSON { nick, at } } — 관리자가 내린 닉네임(랭킹에서 숨김)
 *   dk:tk:rl:{IP해시}  속도 제한(INCR · 10분)
 */

const crypto = require('crypto');
const store = require('./store');
const cheer = require('./cheer');

const TTL = 30 * 86400;
const RECENT_MAX = 30;
const LEADER_MAX = 10;
const LEADER_KEEP = 200;
const RATE_WINDOW = 600;     /* 10분 */
const RATE_MAX = 120;        /* 한 판이 20~40초라 10분에 120판이면 충분합니다 */
const MS_MAX = 600000;       /* 10분 — 비정상 값은 잘라 냅니다 */

const MODES = ['easy', 'normal', 'final'];
const MODE_LABEL = { easy: '쉬움', normal: '보통', final: '어려움' };
const MODE_ALIAS = {
  easy: 'easy', normal: 'normal', final: 'final',
  chaos: 'normal', hell: 'final', hard: 'final', basic: 'easy',
  /* v3.63 — 🛍️ 굿즈 오픈런은 화면에서 practice(연습)·real(실전)·hell(지옥)로 부릅니다 */
  practice: 'easy', real: 'normal'
};
const FAIL_REASONS = ['soldout', 'cancel', 'hold'];
const LANG_CODES = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];
const NICK_MAX = 12;
const TAG_RE = /^\d{3,4}$/;
const TITLE_MAX = 24;
const ANON = '익명 팬';

const K_ALL = 'dk:tk:all';
const K_DAY = 'dk:tk:';
/* v3.58.0 🗓️ 주간 랭킹 — KST 월요일 00:00 에 새 주차 키로 바뀌어 자동으로 0부터 시작합니다.
 *  · 누적 참여/성공 통계(K_ALL·K_DAY)는 통산 그대로 남고, 랭킹(zset)만 주차별로 나뉩니다.
 *  · 예전 주차 키는 읽지 않으므로 이번 배포 직후 기존 기록은 랭킹에서 사라지고 새 주차로 시작합니다. */
const K_LB = 'dk:tk:lb:';
const K_BEST = 'dk:tk:best';
const K_RECENT = 'dk:tk:recent';
const K_BLOCK = 'dk:tk:blocked';
const K_RL = 'dk:tk:rl:';

function pad(n) { return (n < 10 ? '0' : '') + n; }

/* KST 기준 날짜 — 서버가 UTC 로 돌아도 팬이 보는 '오늘'과 맞춥니다. */
function kstDate(offsetDays) {
  const d = new Date(Date.now() + 9 * 3600 * 1000 - (Number(offsetDays) || 0) * 86400000);
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}

/* KST 기준 ISO 주차 키 `YYYY-Www` (월요일 00:00 에 바뀜) + 그 주의 시작·다음 주 전환 시각.
 *  서버가 UTC 로 돌아도 한국 팬이 보는 '월요일 00:00'과 맞춥니다. */
function kstWeek(nowMs) {
  const t = (nowMs == null ? Date.now() : Number(nowMs)) + 9 * 3600 * 1000;
  const d = new Date(t);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const day = d.getUTCDate();
  const base = Date.UTC(y, m, day);
  const dow = (new Date(base).getUTCDay() + 6) % 7;      /* 월=0 … 일=6 */
  const monday = base - dow * 86400000;
  const thursday = monday + 3 * 86400000;                /* ISO 주차는 목요일이 속한 해 기준 */
  const ty = new Date(thursday).getUTCFullYear();
  const jan1 = Date.UTC(ty, 0, 1);
  const week = Math.floor((thursday - jan1) / 86400000 / 7) + 1;
  const pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
  const isoOf = function (ms) {
    const x = new Date(ms);
    return x.getUTCFullYear() + '-' + pad2(x.getUTCMonth() + 1) + '-' + pad2(x.getUTCDate());
  };
  const nextMonday = monday + 7 * 86400000;
  /* nextMonday 은 KST 벽시계 기준이므로 UTC 로 되돌려 표기합니다(예: 2026-12-14T15:00:00.000Z = KST 12-15 00:00) */
  return {
    key: ty + '-W' + (week < 10 ? '0' : '') + week,
    week: week,
    start: isoOf(monday),
    nextStart: isoOf(nextMonday),
    resetAt: new Date(nextMonday - 9 * 3600 * 1000).toISOString()
  };
}
function lbKey(mode, week) { return K_LB + (week || kstWeek().key) + ':' + mode; }

function normMode(raw) {
  const v = String(raw == null ? '' : raw).trim().toLowerCase();
  return MODE_ALIAS[v] || 'normal';
}

function normLang(raw) {
  const v = String(raw == null ? '' : raw).trim().toLowerCase();
  return LANG_CODES.indexOf(v) > -1 ? v : 'unknown';
}

function normFail(raw, success) {
  if (success) return '';
  const v = String(raw == null ? '' : raw).trim().toLowerCase();
  return FAIL_REASONS.indexOf(v) > -1 ? v : 'other';
}

function normMs(raw) {
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(MS_MAX, n);
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

function rateOf(ok, plays) {
  if (!plays) return 0;
  return Math.round((ok / plays) * 1000) / 10;   /* 소수 한 자리 % */
}

/* 닉네임 — FAN CHEER 검사(금칙어·예약어·빈 이름)를 12자 기준으로. 걸리면 '' (익명).
 *  v3.63 — opts.owner(수아 님 기기)면 예약어(주인장·운영자·admin…)를 허용합니다. */
function checkNickname(raw, opts) {
  const out = cheer.checkNick(raw, NICK_MAX, opts);
  if (!out.ok) return { nick: '', error: out.error };
  const nick = String(out.nick || '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return { nick: nick, error: '' };
}

/* v3.63 — 🏅 도감·칭호 프로필의 #태그와 장착 칭호 이름.
 *  랭킹 한 줄이 `닉네임 #태그 · 🌰 풀스택 도토리` 처럼 보이도록 함께 저장합니다.
 *  · 태그는 숫자 3~4자리만, 칭호 이름은 24자까지(제어문자 제거). */
function cleanTag(raw) {
  const v = String(raw == null ? '' : raw).replace(/[^0-9]/g, '').slice(0, 4);
  return TAG_RE.test(v) ? v : '';
}
function cleanTitle(raw) {
  const v = String(raw == null ? '' : raw)
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, TITLE_MAX);
  return v;
}
/* v3.65.4 — 🏅 칭호 ID. 랭킹 한 줄의 칭호를 '보는 사람의 언어'로 다시 그리려면 ID 가 필요합니다
 *  (이름만 저장하면 그 사람 기기의 언어 문구가 다른 언어 화면에 그대로 남습니다 —
 *   2026-12-13 베트남 팬 Yuu #1281 의 '🧘 Hoàn thành một phát' 가 한국어 화면에 보인 문제).
 *  · t001~t100 도감 · s101 완주 칭호(옛 t101 도 s101 로) · W01~W12 주간 한정
 *  · 앱이 보낸 값이 이 모양이 아니면 버립니다(FAN CHEER 와 같은 규칙). */
const TITLE_ID_RE = /^(?:t\d{3}|s101|W\d{2})$/;
function cleanTitleId(raw) {
  let v = String(raw == null ? '' : raw).trim();
  if (v === 't101') v = 's101';
  return TITLE_ID_RE.test(v) ? v : '';
}

/* 차단·중복 비교용 키 — 대소문자·공백만 무시합니다(닉네임 표시는 원문 그대로). */
function nickKey(nick) {
  return String(nick == null ? '' : nick).toLowerCase().replace(/\s+/g, '');
}

/* 익명 팬 한 판의 멤버 키 — 서로 다른 팬이므로 판마다 새로 만듭니다.
 *  앞의 \u0002 는 닉네임에 절대 들어갈 수 없는 글자( checkNickname 이 지웁니다)라
 *  'anon:...' 이라는 닉네임을 직접 적은 팬과 섞이지 않습니다. → `\u0002anon:{ms}:{rand}` */
const ANON_MARK = '\u0002';

function isAnonNick(nick) {
  return !nick || nickKey(nick) === nickKey(ANON);
}

function anonMember() {
  return ANON_MARK + 'anon:' + Date.now() + ':' + Math.random().toString(36).slice(2, 8);
}

function parseMember(member) {
  const raw = String(member || '');
  if (raw.charAt(0) === ANON_MARK) {
    const parts = raw.slice(1).split(':');
    const ms = Number(parts[1]);
    return {
      nick: ANON,
      anon: true,
      at: Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : '',
      id: raw
    };
  }
  const parts = raw.split('\u0001');
  /* v3.57.0 — 4번째 칸은 🚗 딮붕이1 칭호 배지(없는 옛 기록은 '').
   *  v3.63 — 5번째 칸 #태그 · 6번째 칸 장착 칭호 이름(옛 기록은 비어 있음).
   *  v3.65.4 — 7번째 칸 장착 칭호 ID. 앱이 이 ID 로 보는 사람 언어의 이름을 다시 그립니다. */
  return {
    nick: parts[0] || ANON, anon: false, at: parts[1] || '', id: parts[2] || '',
    badge: cheer.BADGES.indexOf(parts[3]) > -1 ? parts[3] : '',
    tag: cleanTag(parts[4]),
    title: cleanTitle(parts[5]),
    titleId: cleanTitleId(parts[6])
  };
}

function ipOf(req) {
  if (!req || !req.headers) return '';
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  if (fwd) return fwd;
  const sock = req.socket || req.connection;
  return String((sock && (sock.remoteAddress || sock.remoteAddr)) || '');
}

/* 속도 제한 — IP 원문 대신 해시를 키로 씁니다. true = 통과 */
async function rateOk(req) {
  try {
    const ip = ipOf(req);
    if (!ip) return true;
    const key = K_RL + crypto.createHash('sha256').update('dk-tk-ip:' + ip).digest('hex').slice(0, 16);
    const n = await store.incr(key, RATE_WINDOW);
    return n <= RATE_MAX;
  } catch (e) {
    return true;   /* 저장소가 없으면 기록을 막지 않습니다 */
  }
}

function counterFields(mode, success) {
  return [
    ['n', 1],
    [success ? 'ok' : 'fail', 1],
    [mode + ':n', 1],
    [mode + ':' + (success ? 'ok' : 'fail'), 1]
  ];
}

/* 한 판 기록 — { ok, mode, success, ms, nick, nickError } */
async function record(body, req, opts) {
  const b = body || {};
  const mode = normMode(b.mode);
  const success = b.success === true || String(b.success) === 'true';
  const ms = normMs(b.durationMs || b.ms);
  const failReason = normFail(b.failReason, success);
  const lang = normLang(b.lang);

  const checked = checkNickname(b.nickname, opts);
  let nick = checked.nick;
  let nickError = checked.error;
  /* v3.63 — 🏅 칭호 프로필의 #태그·장착 칭호 이름 */
  const tag = nick ? cleanTag(b.tag) : '';
  const title = nick ? cleanTitle(b.title) : '';
  const titleId = nick ? cleanTitleId(b.titleId) : '';
  /* v3.57.0 🚗 딮붕이1 — 앱이 7종 완주를 확인해 보낸 칭호 배지(허용 목록만) */
  const badge = cheer.BADGES.indexOf(b.badge) > -1 ? b.badge : '';
  if (nick) {
    try {
      const blocked = await store.hget(K_BLOCK, nickKey(nick));
      if (blocked) { nick = ''; nickError = 'nick_blocked'; }
    } catch (e) { /* 차단 확인 실패는 기록을 막지 않습니다 */ }
  }

  const now = new Date().toISOString();
  const day = kstDate(0);

  try {
    const cmds = [];
    counterFields(mode, success).forEach(function (f) {
      cmds.push(store.hincrby(K_ALL, f[0], f[1]));
      cmds.push(store.hincrby(K_DAY + day, f[0], f[1], TTL));
    });
    await Promise.all(cmds);
  } catch (e) {
    return { ok: false, error: 'store_error' };
  }

  /* 최고 기록(모드별 최단) — 작을수록 좋습니다 */
  if (success && ms > 0) {
    try {
      const raw = await store.hget(K_BEST, mode);
      let cur = null;
      try { cur = raw ? JSON.parse(raw) : null; } catch (e) { cur = null; }
      if (!cur || !cur.ms || ms < Number(cur.ms)) {
        await store.hset(K_BEST, mode, JSON.stringify({ ms: ms, nick: nick || ANON, at: now }));
      }
    } catch (e) { /* 최고 기록 실패는 기록을 막지 않습니다 */ }
  }

  /* 모드별 랭킹 — 성공한 판만, 결제까지 걸린 시간(ms)이 작을수록 위.
   *  · 직접 적은 닉네임은 같은 닉네임의 가장 빠른 기록 하나만 남깁니다
   *    (더 느린 기록은 넣지 않고, 더 빠르면 예전 것을 지움).
   *  · 닉네임을 비우거나 기본값(익명 팬)으로 성공한 판은 서로 다른 팬이므로
   *    멤버 키를 판마다 새로 만들어 각각 한 줄씩 올립니다(합치지 않음 · 조회 때 '익명 팬').
   *    이미 들어가 있던 예전 '익명 팬' 기록은 건드리지 않고 그대로 둡니다. */
  if (success && ms > 0) {
    try {
      if (isAnonNick(nick)) {
        await store.zadd(lbKey(mode), ms, anonMember());
      } else {
        const key = nickKey(nick);
        let rows = [];
        try { rows = await store.zrange(lbKey(mode), 0, LEADER_KEEP - 1, true); } catch (e) { rows = []; }
        let drop = null, keep = false;
        for (let i = 0; i < (rows || []).length; i++) {
          const m = parseMember(rows[i].member);
          if (m.anon) continue;
          if (nickKey(m.nick) !== key) continue;
          if (Number(rows[i].score) <= ms) { keep = true; break; }
          drop = rows[i].member;
          break;
        }
        if (!keep) {
          if (drop) { try { await store.zrem(lbKey(mode), drop); } catch (e) {} }
          const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
          await store.zadd(lbKey(mode), ms, nick + '\u0001' + now + '\u0001' + id + '\u0001' +
            (badge || '') + '\u0001' + (tag || '') + '\u0001' + (title || '') + '\u0001' + (titleId || ''));
        }
      }
      if (store.backend() === 'redis') {
        try { await store.cmd(['ZREMRANGEBYRANK', lbKey(mode), String(LEADER_KEEP), '-1']); } catch (e) {}
      }
    } catch (e) { /* 랭킹 실패는 기록을 막지 않습니다 */ }
  }

  /* 최근 기록(관리자 화면) */
  try {
    const list = (await store.getJSON(K_RECENT)) || [];
    const arr = Array.isArray(list) ? list : [];
    arr.unshift({
      nick: nick || ANON,
      badge: badge || null,
      tag: tag || '',
      title: title || '',
      titleId: titleId || '',
      nickError: nickError || null,
      mode: mode,
      success: success,
      ms: ms,
      failReason: failReason,
      lang: lang,
      at: now
    });
    await store.setJSON(K_RECENT, arr.slice(0, RECENT_MAX), TTL);
  } catch (e) { /* 최근 기록 실패는 기록을 막지 않습니다 */ }

  return {
    ok: true,
    mode: mode,
    success: success,
    ms: ms,
    nick: nick || ANON,
    nickError: nickError || null
  };
}

function bucket(hash, prefix) {
  const h = hash || {};
  return { plays: num(h[prefix + 'n']), ok: num(h[prefix + 'ok']) };
}

/* 해시 → { plays, ok, fail, rate } */
function totals(hash) {
  const n = num((hash || {}).n);
  const ok = num((hash || {}).ok);
  return { plays: n, ok: ok, fail: Math.max(0, n - ok), rate: rateOf(ok, n) };
}

/* 정렬 집합 하나 → TOP 10
 *  · 직접 적은 닉네임은 하나당 가장 빠른 기록만
 *  · 익명 팬은 판마다 따로(멤버 키가 달라 각각 한 줄) */
async function board(mode, blocked, week) {
  let rows = [];
  try { rows = await store.zrange(lbKey(mode, week), 0, LEADER_KEEP - 1, true); } catch (e) { rows = []; }
  const seen = {};
  const out = [];
  (rows || []).forEach(function (r) {
    const m = parseMember(r.member);
    const key = m.anon ? m.id : nickKey(m.nick);
    const blockKey = nickKey(m.nick);
    if (seen[key]) return;
    if (blocked && blocked[blockKey]) return;
    seen[key] = 1;
    out.push({ nick: m.nick, ms: Number(r.score) || 0, at: m.at, badge: m.badge || '', tag: m.tag || '', title: m.title || '', titleId: m.titleId || '' });
  });
  return out.slice(0, LEADER_MAX).map(function (r, i) {
    return { rank: i + 1, nick: r.nick, ms: r.ms, at: r.at, badge: r.badge || '', tag: r.tag || '', title: r.title || '', titleId: r.titleId || '' };
  });
}

/* 요약 — withAdmin 이면 최근 기록·최고 기록·차단 목록까지 */
async function summary(withAdmin) {
  let allHash = {}, dayHash = {}, blockedHash = {};
  try {
    const got = await Promise.all([store.hgetall(K_ALL), store.hgetall(K_DAY + kstDate(0)), store.hgetall(K_BLOCK)]);
    allHash = got[0] || {};
    dayHash = got[1] || {};
    blockedHash = got[2] || {};
  } catch (e) { /* 저장소가 없으면 0으로 — 화면이 깨지지 않게 */ }

  const week = kstWeek();
  const boards = {};
  const rawBlocked = {};
  Object.keys(blockedHash || {}).forEach(function (k) { rawBlocked[k] = 1; });
  for (let i = 0; i < MODES.length; i++) {
    boards[MODES[i]] = await board(MODES[i], rawBlocked, week.key);
  }

  const byMode = {};
  MODES.forEach(function (m) {
    const t = bucket(allHash, m + ':');
    byMode[m] = { plays: t.plays, ok: t.ok, fail: Math.max(0, t.plays - t.ok), rate: rateOf(t.ok, t.plays), label: MODE_LABEL[m] };
  });

  const out = {
    ok: true,
    at: new Date().toISOString(),
    total: totals(allHash),
    today: totals(dayHash),
    byMode: byMode,
    modes: MODES.map(function (m) { return { key: m, label: MODE_LABEL[m] }; }),
    leaderboard: boards,
    /* v3.58.0 — 주간 랭킹 안내용: key(예 2026-W50) · start(월요일) · resetAt(다음 월요일 00:00 KST) */
    week: { key: week.key, week: week.week, start: week.start, resetAt: week.resetAt }
  };

  if (withAdmin) {
    let recent = [];
    let best = {};
    try { recent = (await store.getJSON(K_RECENT)) || []; } catch (e) { recent = []; }
    try {
      const bh = (await store.hgetall(K_BEST)) || {};
      Object.keys(bh).forEach(function (m) {
        try { best[m] = JSON.parse(bh[m]); } catch (e) { best[m] = null; }
      });
    } catch (e) { best = {}; }
    const blocked = [];
    Object.keys(blockedHash || {}).forEach(function (k) {
      let v = null;
      try { v = JSON.parse(blockedHash[k]); } catch (e) { v = null; }
      blocked.push({ nick: (v && v.nick) || k, at: (v && v.at) || '' });
    });
    out.recent = Array.isArray(recent) ? recent.slice(0, RECENT_MAX) : [];
    out.best = best;
    out.blocked = blocked;
    out.limits = { recentMax: RECENT_MAX, leaderMax: LEADER_MAX, nickMax: NICK_MAX };
  }

  return out;
}

/* 관리자 — 닉네임 차단(랭킹·최근 기록에서 숨김) */
async function blockNick(raw) {
  const checked = checkNickname(raw);
  const nick = checked.nick || String(raw == null ? '' : raw).trim().slice(0, NICK_MAX);
  if (!nick) return { ok: false, error: 'empty' };
  const key = nickKey(nick);
  const at = new Date().toISOString();
  try {
    await store.hset(K_BLOCK, key, JSON.stringify({ nick: nick, at: at }));
  } catch (e) {
    return { ok: false, error: 'store_error' };
  }
  /* 이미 올라간 랭킹에서 같은 닉네임을 지웁니다 */
  let removed = 0;
  for (let i = 0; i < MODES.length; i++) {
    let rows = [];
    try { rows = await store.zrange(lbKey(MODES[i]), 0, LEADER_KEEP - 1); } catch (e) { rows = []; }
    for (let j = 0; j < (rows || []).length; j++) {
      if (nickKey(parseMember(rows[j].member).nick) !== key) continue;
      try { await store.zrem(lbKey(MODES[i]), rows[j].member); removed++; } catch (e) {}
    }
  }
  return { ok: true, nick: nick, removed: removed, at: at };
}

async function unblockNick(raw) {
  const nick = String(raw == null ? '' : raw).trim();
  if (!nick) return { ok: false, error: 'empty' };
  try {
    await store.hdel(K_BLOCK, nickKey(nick));
  } catch (e) {
    return { ok: false, error: 'store_error' };
  }
  return { ok: true, nick: nick };
}

/* 관리자 — 기록 초기화(0판). 테스트·검증으로 쌓인 누적·오늘·모드별·랭킹·최고·최근을 모두 지웁니다.
 *  차단 목록(dk:tk:blocked)과 속도 제한(dk:tk:rl:*)은 '기록'이 아니라서 남깁니다. */
async function resetAll() {
  const keys = {};
  keys[K_ALL] = 1;
  keys[K_BEST] = 1;
  keys[K_RECENT] = 1;
  MODES.forEach(function (m) {
    keys[K_LB + m] = 1;                 /* 예전(주차 없는) 키 */
    keys[lbKey(m)] = 1;                 /* 이번 주 키 */
  });
  for (let i = 0; i <= 40; i++) keys[K_DAY + kstDate(i)] = 1;   /* 오늘 + 지난 40일 */

  /* 그 밖에 dk:tk: 로 시작하는 키(예전 이름·새 날짜)도 주워서 지웁니다. */
  if (store.backend() === 'redis') {
    try {
      let cursor = '0';
      for (let guard = 0; guard < 20; guard++) {
        const raw = await store.cmd(['SCAN', cursor, 'MATCH', 'dk:tk:*', 'COUNT', '500']);
        const list = Array.isArray(raw) ? raw : [];
        const batch = Array.isArray(list[1]) ? list[1] : [];
        batch.forEach(function (k) {
          const key = String(k);
          if (key.indexOf(K_BLOCK) === 0 || key.indexOf(K_RL) === 0) return;
          keys[key] = 1;
        });
        cursor = String(list[0] || '0');
        if (cursor === '0') break;
      }
    } catch (e) { /* SCAN 이 막혀도 아래 고정 키는 지웁니다 */ }
  }

  const list = Object.keys(keys);
  let cleared = 0, failed = 0;
  for (let i = 0; i < list.length; i++) {
    try { await store.del(list[i]); cleared++; } catch (e) { failed++; }
  }
  return { ok: failed === 0, cleared: cleared, failed: failed, at: new Date().toISOString() };
}

module.exports = {
  TTL, RECENT_MAX, LEADER_MAX, LEADER_KEEP, NICK_MAX, ANON, MODES, MODE_LABEL, FAIL_REASONS, LANG_CODES,
  kstDate, kstWeek, lbKey, normMode, normLang, normFail, normMs, checkNickname, nickKey, parseMember,
  cleanTag, cleanTitle, cleanTitleId, TAG_RE, TITLE_MAX,
  rateOk, record, summary, board, totals, blockNick, unblockNick, resetAll
};
