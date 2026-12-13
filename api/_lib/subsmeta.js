/* 구독자 목록 요약 — Redis `dk:subs:meta`
 *
 * 구독자 목록(`dk:subs`)은 810명이면 약 0.5MB입니다. 1분 크론(/api/check)이 매번 이걸
 * 통째로 읽으면 하루에만 700MB 가까이 나갔습니다(v3.65.2 까지).
 * v3.65.3 부터는 구독을 저장하는 쪽(/api/subscribe)이 아래 요약(약 150바이트)을 함께 남기고,
 * 크론은 대상 숫자가 필요할 때 이 요약만 읽습니다. 목록 자체는 '실제로 알림을 보낼 때'만 읽습니다.
 *
 * 저장 모양
 *   { total, official, solo, live, notice, at }
 *   · total    : 구독 기기 수 (예전 summary.targets.total 과 같은 값)
 *   · official : 공식 경기 알림을 켜 둔 기기 수
 *   · solo     : 선수별 솔로랭크 알림 체크 수 합계 (기기×선수)
 *   · live     : 라이브 방송 알림을 켜 둔 기기 수
 *   · notice   : 방송국 공지 알림을 켜 둔 기기 수
 *   · at       : 마지막으로 계산한 시각
 */

const META_KEY = 'dk:subs:meta';

/* 구독자 배열 → 요약 (api/check.js 의 예전 targets 계산과 같은 규칙) */
function of(subs) {
  const list = Array.isArray(subs) ? subs : [];
  const row = { total: list.length, official: 0, solo: 0, live: 0, notice: 0, at: new Date().toISOString() };
  list.forEach(function (s) {
    const p = (s && s.prefs) || {};
    if (p.official !== false) row.official++;
    if (Array.isArray(p.solo)) row.solo += p.solo.length;
    if (p.live !== false) row.live++;
    if (p.notice !== false) row.notice++;
  });
  return row;
}

/* 저장된 요약 → targets 모양. 값이 없거나 망가졌으면 null (부르는 쪽이 목록을 한 번 읽어 만듭니다) */
function targets(meta) {
  if (!meta || typeof meta !== 'object') return null;
  const total = Number(meta.total);
  if (!Number.isFinite(total) || total < 0) return null;
  const n = function (v) { const x = Number(v); return Number.isFinite(x) && x >= 0 ? Math.round(x) : 0; };
  return { total: Math.round(total), official: n(meta.official), solo: n(meta.solo), live: n(meta.live), notice: n(meta.notice) };
}

module.exports = { META_KEY, of, targets };
