/* =====================================================================
   🔔 푸시 구독 자동 점검의 판단 규칙 (v3.67.3) — 순수 함수만 모읍니다.
   =====================================================================
   수아 님 요청(12-14): 앱을 열 때마다 [테스트 알림]을 누르지 않아도,
   만료(410 Gone)되거나 서버 목록에서 사라진 구독을 앱이 스스로 찾아 다시 잇습니다.
     · 알림 권한 granted + 알림 1개 이상 켜짐 + 브라우저 구독 있음 → 점검 대상
     · 서버가 registered  → 그대로 (아무것도 하지 않음)
     · 서버가 missing     → POST 로 다시 등록 (endpoint 는 그대로 — 토큰을 갈아엎지 않음)
     · 서버가 gone        → unsubscribe → subscribe → POST (새 구독으로 교체)
     · 점검은 endpoint 마다 하루 1회 (새로고침마다 확인하지 않음)
   검증: node tools/check-push-verify.js
   ===================================================================== */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  else root.DKPS = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var VERIFY_MS = 24 * 3600000;   /* 같은 endpoint 는 하루 1회만 확인 */

  /* 서버 응답(status) → 할 일
   *  'none'        : 손댈 것 없음
   *  'reregister'  : 지금 구독 그대로 POST (서버 목록에서만 사라진 경우)
   *  'renew'       : 만료된 구독 — 새 구독으로 교체한 뒤 POST */
  function plan(o) {
    var s = o || {};
    if (!s.hasSub) return 'none';
    if (String(s.permission || '') !== 'granted') return 'none';
    if (s.alerts !== true) return 'none';
    var status = String(s.status || '');
    if (status === 'gone') return 'renew';
    if (status === 'missing') return 'reregister';
    return 'none';
  }

  /* 점검할 때가 됐는지 — endpoint 가 바뀌었거나 마지막 확인이 하루 넘었을 때만 */
  function due(last, endpoint, nowMs, ttlMs) {
    var now = Number(nowMs) || Date.now();
    var ttl = Number(ttlMs) > 0 ? Number(ttlMs) : VERIFY_MS;
    var ep = String(endpoint || '');
    if (!ep) return false;
    if (!last || typeof last !== 'object') return true;
    if (String(last.ep || '') !== ep) return true;
    var at = Number(last.at) || 0;
    if (!at) return true;
    var gap = now - at;
    /* 시계가 뒤로 간 기기(과거 at)도 다시 확인합니다. */
    return gap > ttl || gap < -60000;
  }

  /* 서버 GET /api/subscribe?endpoint= 응답 → 'registered' | 'missing' | 'gone' | '' */
  function statusOf(res) {
    var d = res || {};
    if (d.ok !== true) return '';
    if (d.gone === true || d.status === 'gone') return 'gone';
    if (d.registered === false || d.status === 'missing') return 'missing';
    if (d.registered === true || d.status === 'registered') return 'registered';
    return '';
  }

  return { VERIFY_MS: VERIFY_MS, plan: plan, due: due, statusOf: statusOf };
});
