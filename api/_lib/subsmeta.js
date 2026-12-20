/* 구독자 목록 요약 — Redis `dk:subs:meta`
 *
 * 구독자 목록(`dk:subs`)은 810명이면 약 0.6MB입니다. 이걸 자주 읽는 곳마다 통째로 읽으면
 * 대역폭이 하루 몇 GB 씩 나갑니다. v3.65.3 부터 구독을 저장하는 쪽(/api/subscribe)이 아래 요약을
 * 함께 남기고, 크론(/api/check)과 앱 설정(/api/config)은 이 요약만 읽습니다.
 *
 * v3.67.4 (2026-12-14) — 요약에 공개 집계를 더했습니다.
 *  · /api/config 가 앱을 열 때마다 dk:subs(0.6MB)를 읽어 선수별·언어별 숫자를 만들던 것을,
 *    이 요약(약 1KB)만 읽도록 바꿉니다. 앱이 받는 값(playerStats·langStats·subs breakdown)은 그대로입니다.
 *
 * 저장 모양
 *   { total, official, solo, live, notice, at,
 *     byPlayer: { doran: { solo: 500, ingame: 0 }, … },   선수별 알림 켜 둔 기기 수
 *     byLang:   { ko: 620, en: 12, …, unknown: 3 } }      화면 언어별 기기 수
 *   · total    : 구독 기기 수 (예전 summary.targets.total 과 같은 값)
 *   · official : 공식 경기 알림을 켜 둔 기기 수
 *   · solo     : 선수별 솔로랭크 알림 체크 수 합계 (기기×선수)
 *   · live     : 라이브 방송 알림을 켜 둔 기기 수
 *   · notice   : 방송국 공지 알림을 켜 둔 기기 수
 *   · at       : 마지막으로 계산한 시각
 */

const META_KEY = 'dk:subs:meta';

/* 앱이 쓰는 10개 언어 — /api/config 의 langStats 와 같은 목록입니다. */
const LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];

/* 구독자 배열 → 요약 (api/check.js 의 예전 targets 계산과 같은 규칙) */
function of(subs) {
  const list = Array.isArray(subs) ? subs : [];
  const row = { total: list.length, official: 0, solo: 0, live: 0, notice: 0, at: new Date().toISOString() };
  const byPlayer = {};
  const byLang = {};
  LANGS.forEach(function (l) { byLang[l] = 0; });
  byLang.unknown = 0;
  list.forEach(function (s) {
    const p = (s && s.prefs) || {};
    if (p.official !== false) row.official++;
    if (Array.isArray(p.solo)) row.solo += p.solo.length;
    if (p.live !== false) row.live++;
    if (p.notice !== false) row.notice++;
    /* 선수별 — 같은 선수를 두 번 담은 행이 있어도 1대로 셉니다(/api/config playerStats 와 같은 규칙). */
    if (Array.isArray(p.solo)) {
      Array.from(new Set(p.solo)).forEach(function (k) {
        if (!k) return;
        byPlayer[k] = byPlayer[k] || { solo: 0, ingame: 0 };
        byPlayer[k].solo++;
      });
    }
    if (Array.isArray(p.ingame)) {
      Array.from(new Set(p.ingame)).forEach(function (k) {
        if (!k) return;
        byPlayer[k] = byPlayer[k] || { solo: 0, ingame: 0 };
        byPlayer[k].ingame++;
      });
    }
    const l = s && typeof s.lang === 'string' ? s.lang : '';
    if (LANGS.indexOf(l) > -1) byLang[l]++;
    else byLang.unknown++;
  });
  row.byPlayer = byPlayer;
  row.byLang = byLang;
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

/* 요약에 공개 집계(byPlayer·byLang)가 들어 있는지 — v3.67.4 이전에 저장된 요약은 없습니다. */
function hasStats(meta) {
  return !!(meta && typeof meta === 'object' && meta.byPlayer && meta.byLang);
}

/* 요약 → /api/config 의 playerStats 모양 ([{key, solo, ingame}]) — 이름·포지션은 부르는 쪽이 붙입니다. */
function playerCounts(meta) {
  const src = (meta && meta.byPlayer) || {};
  const out = {};
  Object.keys(src).forEach(function (k) {
    const row = src[k] || {};
    out[k] = { solo: Number(row.solo) || 0, ingame: Number(row.ingame) || 0 };
  });
  return out;
}

/* 요약 → /api/config 의 langStats 모양 ({lang, counts, total}) */
function langCounts(meta) {
  const src = (meta && meta.byLang) || {};
  const counts = {};
  let sum = 0;
  LANGS.forEach(function (l) {
    const v = Number(src[l]) || 0;
    counts[l] = v;
    sum += v;
  });
  counts.unknown = Number(src.unknown) || 0;
  const total = (meta && Number.isFinite(Number(meta.total))) ? Number(meta.total) : (sum + counts.unknown);
  return { lang: LANGS.slice(), counts: counts, total: total };
}

/* 두 요약의 숫자·집계가 같은지 (at 시각만 다른 경우를 구분) — v3.67.30 불필요한 SET 생략용.
 *  하나라도 없거나 망가져 있으면 false(다시 쓰게) — 값을 잃지 않게 보수적으로. */
function sameCounts(a, b) {
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const pick = function (m) {
    return JSON.stringify({
      total: Number(m.total) || 0, official: Number(m.official) || 0, solo: Number(m.solo) || 0,
      live: Number(m.live) || 0, notice: Number(m.notice) || 0,
      byPlayer: m.byPlayer || null, byLang: m.byLang || null
    });
  };
  return pick(a) === pick(b);
}

module.exports = { META_KEY, LANGS, of, targets, hasStats, playerCounts, langCounts, sameCounts };
