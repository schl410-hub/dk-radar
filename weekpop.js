/* =====================================================================
   🔒 주간 한정 히든 팝업의 시계·상태 계산 (v3.67.3) — 순수 함수만 모읍니다.
   =====================================================================
   수아 님 지적(12-14)을 규칙으로 옮긴 것:
     · 월 19:30~19:59  phase 'pre'  — 오픈까지 남은 시간(분)으로 문구를 만들고 카운트다운
     · 월 20:00~24:00  phase 'open' — 오픈 안내(입장 버튼). 화 00:00 이 지나면 사라집니다.
   서버(api/_lib/weekly.js)의 visible 창(previewAt → endsAt)과 같은 시각을 씁니다.
   검증: node tools/check-weekly-pop.js (DOM 없이 이 파일을 그대로 require 합니다)
   ===================================================================== */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  else root.DKWP = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var FIRST_OPEN = Date.UTC(2026, 11, 14, 11, 0, 0);   /* 2026-12-14(월) 20:00 KST */
  var WEEK_MS = 7 * 86400000;
  var PRE_MS = 30 * 60000;        /* 19:30 — 오픈 30분 전 안내 시작 */
  var OPEN_MS = 4 * 3600000;      /* 20:00 → 화 00:00 (서버 endsAt 과 같음) */
  var WEEKS = 12;

  function pad2(n) { return ('0' + n).slice(-2); }
  function weekId(idx) { return 'W' + pad2(idx + 1); }

  /* 시각은 UTC 밀리초, 주차 계산은 KST 달력 기준(월요일)입니다. */
  function target(nowMs) {
    var now = Number(nowMs);
    if (!isFinite(now) || now <= 0) now = Date.now();
    var k = new Date(now + 9 * 3600000);
    if (k.getUTCDay() !== 1) return null;                    /* 월요일에만 */
    var open = Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate(), 11, 0, 0);
    var idx = Math.round((open - FIRST_OPEN) / WEEK_MS);
    if (idx < 0 || idx >= WEEKS) return null;                /* 시즌 밖 */
    if (now >= open - PRE_MS && now < open) {
      return { phase: 'pre', week: weekId(idx), open: open, at: open, closes: open };
    }
    if (now >= open && now < open + OPEN_MS) {
      return { phase: 'open', week: weekId(idx), open: open, at: open + OPEN_MS, closes: open + OPEN_MS };
    }
    return null;
  }

  /* 오픈까지 남은 분 — 문구의 '{m}' 에 들어갈 숫자 (1~30, 올림) */
  function minsLeft(nowMs, atMs) {
    var left = Number(atMs) - (Number(nowMs) || 0);
    if (!isFinite(left) || left <= 0) return 0;
    return Math.max(1, Math.min(30, Math.ceil(left / 60000)));
  }

  /* 카운트다운 MM:SS — 오픈 전 30분 안에서만 씁니다 */
  function clock(nowMs, atMs) {
    var left = Math.max(0, Number(atMs) - (Number(nowMs) || 0));
    var s = Math.floor(left / 1000);
    return { left: left, mm: pad2(Math.floor(s / 60)), ss: pad2(s % 60) };
  }

  /* 사람이 읽는 남은 시간 — '30분', '1분', '30초' (알림·문구 검증용) */
  function leftText(nowMs, atMs) {
    var left = Number(atMs) - (Number(nowMs) || 0);
    if (!isFinite(left) || left <= 0) return '0';
    var m = Math.floor(left / 60000);
    var s = Math.floor((left - m * 60000) / 1000);
    return m > 0 ? (s > 0 ? m + ':' + pad2(s) : String(m)) : String(s);
  }

  function same(a, b) {
    if (!a || !b) return a === b;
    return a.phase === b.phase && a.week === b.week && Number(a.at) === Number(b.at);
  }

  return {
    FIRST_OPEN: FIRST_OPEN, WEEK_MS: WEEK_MS, PRE_MS: PRE_MS, OPEN_MS: OPEN_MS, WEEKS: WEEKS,
    target: target, minsLeft: minsLeft, clock: clock, leftText: leftText, same: same, weekId: weekId
  };
});
