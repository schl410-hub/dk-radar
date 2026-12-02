/* 진입 팝업(서포트·투표) 노출/클릭/숨김 집계 (v3.27.0)
 *
 * 앱은 팝업을 열고·누르고·'오늘 하루 보지 않기' 할 때 navigator.sendBeacon('/api/pop', ...) 로
 * 한 줄만 보냅니다. 서버는 KST 날짜별 해시 하나에 필드를 더합니다.
 *
 *   dk:pop:2026-12-03  { "showmaker-9th:open": "412", "showmaker-9th:click": "63" ... }  TTL 8일
 *
 * 개인정보는 하나도 남기지 않습니다(기기·IP·endpoint 없음). 숫자만 셉니다.
 * 집계는 관리자 PIN 으로 /api/config 를 열었을 때 popStats 로 내려갑니다(공개 응답에는 없음).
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
function isEvent(ev) { return EVENTS.indexOf(ev) > -1; }

/* 한 건 더하기 — {popId, event} */
async function note(popId, event) {
  if (!isPop(popId) || !isEvent(event)) return { ok: false, error: 'unknown' };
  const date = kstDate(0);
  const field = popId + ':' + event;
  let count = 1;
  try {
    count = await store.hincrby(keyFor(date), field, 1, TTL);
  } catch (e) {
    return { ok: false, error: 'store_error' };
  }
  return { ok: true, date: date, field: field, count: count };
}

function zeroCounts() { return { open: 0, click: 0, hide: 0 }; }

/* 해시 하나 → 팝업별 오늘/어제 숫자 */
function readItems(todayHash, yesterdayHash, hasYesterday) {
  return Object.keys(POPS).map(function (id) {
    const today = zeroCounts();
    EVENTS.forEach(function (ev) {
      const v = Number((todayHash || {})[id + ':' + ev]);
      today[ev] = Number.isFinite(v) && v > 0 ? Math.round(v) : 0;
    });
    let yesterday = null;
    if (hasYesterday) {
      yesterday = zeroCounts();
      EVENTS.forEach(function (ev) {
        const v = Number((yesterdayHash || {})[id + ':' + ev]);
        yesterday[ev] = Number.isFinite(v) && v > 0 ? Math.round(v) : 0;
      });
    }
    return { id: id, badge: POPS[id].badge, label: POPS[id].label, today: today, yesterday: yesterday };
  });
}

/* 관리자 응답용 — { date, yesterdayDate, items[] }
 *  어제 해시가 아예 없으면(첫날·8일 지난 뒤) yesterday 는 null 입니다. 0으로 채우지 않습니다. */
async function stats() {
  const date = kstDate(0);
  const yesterdayDate = kstDate(1);
  let todayHash = {};
  let yesterdayHash = {};
  let hasYesterday = false;
  try {
    const rows = await Promise.all([store.hgetall(keyFor(date)), store.hgetall(keyFor(yesterdayDate))]);
    todayHash = rows[0] || {};
    yesterdayHash = rows[1] || {};
    hasYesterday = Object.keys(yesterdayHash).length > 0;
  } catch (e) {
    /* 저장소가 없으면 0으로 — 관리자 화면이 깨지지 않게 */
  }
  return { date: date, yesterdayDate: yesterdayDate, items: readItems(todayHash, yesterdayHash, hasYesterday) };
}

module.exports = { KEY_PREFIX, TTL, POPS, EVENTS, kstDate, keyFor, isPop, isEvent, note, stats, readItems };
