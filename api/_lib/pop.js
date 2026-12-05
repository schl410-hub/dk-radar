/* 진입 팝업(서포트·투표) 노출/클릭/숨김 집계 (v3.27.0 · 언어별 v3.28.2)
 *
 * 앱은 팝업을 열고·누르고·'오늘 하루 보지 않기' 할 때 navigator.sendBeacon('/api/pop', ...) 로
 * 한 줄만 보냅니다. 서버는 KST 날짜별 해시 하나에 필드를 더합니다.
 *
 *   dk:pop:2026-12-03  { "showmaker-9th:open:ko": "412", "showmaker-9th:click:ko": "63" ... }  TTL 8일
 *   (v3.27.0~3.28.1 의 구 포맷 "showmaker-9th:open" 은 언어가 없던 날의 클릭으로 남아 있습니다.)
 *
 * 개인정보는 하나도 남기지 않습니다(기기·IP·endpoint 없음). 숫자만 셉니다.
 * 집계는 관리자 PIN 으로 /api/config 를 열었을 때 popStats 로 내려갑니다(공개 응답에는 없음).
 *
 * 언어별(v3.28.2)
 *  - 필드 하나 `{popId}:{event}:{lang}` · HINCRBY 1회 — Redis 명령 수는 예전과 같습니다.
 *  - lang 은 10개국어(ko·en·ja·zh·tw·vi·es·pt·th·id)만 그대로, 그 밖의 값·누락은 'unknown'.
 *  - 관리자 응답: items[i].today = 구 포맷 + 모든 언어 합(기존 계약 그대로)
 *                items[i].byLang  = 0보다 큰 언어만 { ko: { open, click, hide } } (없으면 {})
 *                items[i].untracked = 구 포맷(기록 시작 전) + unknown(언어 확인 불가) 합
 *                langTrackingSince = 언어별 집계를 켠 첫 날(KST)
 */

const store = require('./store');

const KEY_PREFIX = 'dk:pop:';
const TTL = 8 * 86400;   /* 8일 — 어제·오늘을 비교하고 지난주 추이를 볼 수 있는 만큼만 */

/* 앱이 보낼 수 있는 팝업과 그 표시값 (관리자 화면 배지·이름) */
const POPS = {
  'showmaker-9th': { badge: '1/2', label: '쇼메이커 9주년 서포트' },
  'smash-2nd': { badge: '2/2', label: '스매쉬 2주년 서포트' },
  'vote': { badge: '투표', label: '진행 중 투표 팝업' }
};
const EVENTS = ['open', 'click', 'hide'];
/* v3.32.0 — 서포트 폼별 클릭(입금폼 · 메시지북 폼 · 원문 X). 총계 click 과 함께 2번 쌓입니다. */
const KIND_EVENTS = ['deposit', 'msgbook', 'source'];
const ALL_EVENTS = EVENTS.concat(KIND_EVENTS);

/* 앱의 10개국어 코드 — 이 밖의 값은 'unknown' 으로 모읍니다. */
const LANG_CODES = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];
const LANG_UNKNOWN = 'unknown';
/* 언어별 집계를 켠 첫 날(KST) — 관리자 화면의 '기록 시작 전' 안내 기준입니다. */
const LANG_TRACKING_SINCE = '2026-12-03';

/* KST 기준 날짜 — 서버가 UTC 로 돌아도 팬이 보는 '오늘'과 맞춥니다. */
function kstDate(offsetDays) {
  const d = new Date(Date.now() + 9 * 3600 * 1000 - (Number(offsetDays) || 0) * 86400000);
  const p = function (n) { return (n < 10 ? '0' : '') + n; };
  return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
}

function keyFor(date) {
  return KEY_PREFIX + date;
}

function isPop(id) { return !!POPS[id]; }
function isEvent(ev) { return ALL_EVENTS.indexOf(ev) > -1; }

/* 10개국어 코드만 그대로, 나머지(누락·대소문자 밖·지원 외 언어)는 'unknown' */
function normLang(lang) {
  const code = String(lang == null ? '' : lang).trim().toLowerCase();
  return LANG_CODES.indexOf(code) > -1 ? code : LANG_UNKNOWN;
}

/* 한 건 더하기 — {popId, event, lang} → 필드 `{popId}:{event}:{lang}` 하나만 HINCRBY */
async function note(popId, event, lang) {
  if (!isPop(popId) || !isEvent(event)) return { ok: false, error: 'unknown' };
  const date = kstDate(0);
  const code = normLang(lang);
  const field = popId + ':' + event + ':' + code;
  let count = 1;
  try {
    count = await store.hincrby(keyFor(date), field, 1, TTL);
  } catch (e) {
    return { ok: false, error: 'store_error' };
  }
  return { ok: true, date: date, field: field, lang: code, count: count };
}

function zeroCounts() { return { open: 0, click: 0, hide: 0 }; }
function zeroKinds() { return { deposit: 0, msgbook: 0, source: 0 }; }

/* 해시 필드 → { id, ev, lang } — 구 포맷 `{id}:{ev}` 은 lang 이 null */
function parseField(field) {
  const parts = String(field || '').split(':');
  if (parts.length === 2) return { id: parts[0], ev: parts[1], lang: null };
  if (parts.length === 3) return { id: parts[0], ev: parts[1], lang: parts[2] };
  return null;
}

/* 해시 하나에서 팝업 하나의 숫자를 모읍니다.
 *  - total     : 구 포맷 + 모든 언어(unknown 포함) 합 — 예전 today 계약 그대로
 *  - byLang    : 10개국어 중 0보다 큰 언어만 (없으면 {})
 *  - untracked : 구 포맷(기록 시작 전) + unknown(지원 외 언어·언어 설정 없음) */
function sumFor(hash, id) {
  const total = zeroCounts();
  const kinds = zeroKinds();
  const byLang = {};
  const untracked = zeroCounts();
  Object.keys(hash || {}).forEach(function (field) {
    const f = parseField(field);
    if (!f || f.id !== id || !isEvent(f.ev)) return;
    const raw = Number(hash[field]);
    if (!Number.isFinite(raw) || raw <= 0) return;
    const n = Math.round(raw);
    /* 폼별 이벤트는 kinds 에만 — today.click 은 예전처럼 '모든 클릭 합' 하나로 유지합니다. */
    if (KIND_EVENTS.indexOf(f.ev) > -1) { kinds[f.ev] += n; return; }
    total[f.ev] += n;
    if (f.lang && LANG_CODES.indexOf(f.lang) > -1) {
      if (!byLang[f.lang]) byLang[f.lang] = zeroCounts();
      byLang[f.lang][f.ev] += n;
    } else {
      /* 구 포맷(lang === null) · unknown · 지원 외 문자열 */
      untracked[f.ev] += n;
    }
  });
  return { total: total, kinds: kinds, byLang: byLang, untracked: untracked };
}

/* 해시 하나 → 팝업별 오늘/어제 숫자
 *  어제 해시에 구 포맷이 남아 있어도 같은 방식으로 합쳐 어제 숫자가 0으로 떨어지지 않습니다. */
function readItems(todayHash, yesterdayHash, hasYesterday) {
  return Object.keys(POPS).map(function (id) {
    const t = sumFor(todayHash, id);
    const y = hasYesterday ? sumFor(yesterdayHash, id) : null;
    return {
      id: id,
      badge: POPS[id].badge,
      label: POPS[id].label,
      today: t.total,
      yesterday: y ? y.total : null,
      byKind: t.kinds,
      yesterdayByKind: y ? y.kinds : null,
      byLang: t.byLang,
      untracked: t.untracked
    };
  });
}

/* 관리자 응답용 — { date, yesterdayDate, langTrackingSince, items[] }
 *  어제 해시가 아예 없으면(첫날·8일 지난 뒤) yesterday 는 null 입니다. 0으로 채우지 않습니다.
 *  byLang·untracked 는 관리자 PIN 응답에만 붙습니다(공개 /api/config 에는 없음). */
async function stats() {
  const date = kstDate(0);
  const yesterdayDate = kstDate(1);
  const days = [];
  for (let i = 0; i < 7; i++) days.push(kstDate(i));
  let hashes = days.map(function () { return {}; });
  try {
    hashes = await Promise.all(days.map(function (d) { return store.hgetall(keyFor(d)); }));
    hashes = hashes.map(function (h) { return h || {}; });
  } catch (e) {
    /* 저장소가 없으면 0으로 — 관리자 화면이 깨지지 않게 */
  }
  const todayHash = hashes[0];
  const yesterdayHash = hashes[1];
  const hasYesterday = Object.keys(yesterdayHash).length > 0;

  /* 최근 7일 — 팝업별 노출·클릭·숨김 + 폼별 클릭 합계. 없는 날은 건너뜁니다. */
  const weekItems = {};
  Object.keys(POPS).forEach(function (id) {
    const sum = { open: 0, click: 0, hide: 0, byKind: zeroKinds() };
    hashes.forEach(function (h) {
      const s = sumFor(h, id);
      sum.open += s.total.open;
      sum.click += s.total.click;
      sum.hide += s.total.hide;
      sum.byKind.deposit += s.kinds.deposit;
      sum.byKind.msgbook += s.kinds.msgbook;
      sum.byKind.source += s.kinds.source;
    });
    weekItems[id] = sum;
  });
  const weekTotals = { open: 0, click: 0, hide: 0, byKind: zeroKinds() };
  Object.keys(weekItems).forEach(function (id) {
    const w = weekItems[id];
    weekTotals.open += w.open;
    weekTotals.click += w.click;
    weekTotals.hide += w.hide;
    weekTotals.byKind.deposit += w.byKind.deposit;
    weekTotals.byKind.msgbook += w.byKind.msgbook;
    weekTotals.byKind.source += w.byKind.source;
  });
  /* 실제로 숫자가 있는 가장 오래된 날 — '집계 시작일' 안내용 (없으면 null) */
  let since = null;
  for (let i = days.length - 1; i >= 0; i--) {
    if (Object.keys(hashes[i]).length) { since = days[i]; break; }
  }

  return {
    date: date,
    yesterdayDate: yesterdayDate,
    langTrackingSince: LANG_TRACKING_SINCE,
    items: readItems(todayHash, yesterdayHash, hasYesterday),
    week: {
      from: days[6],
      to: date,
      days: 7,
      since: since,
      items: weekItems,
      totals: weekTotals
    }
  };
}

module.exports = {
  KEY_PREFIX, TTL, POPS, EVENTS, KIND_EVENTS, ALL_EVENTS, LANG_CODES, LANG_UNKNOWN, LANG_TRACKING_SINCE,
  kstDate, keyFor, isPop, isEvent, normLang, note, stats, readItems
};
