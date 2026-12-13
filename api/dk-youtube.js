/* GET /api/dk-youtube — 디플러스 기아 공식 유튜브(@DplusKia_LOL) 최신 영상 + 선수 개인 유튜브(쇼튜브)
 *
 *   ?refresh=1 : 캐시 건너뛰기
 *   ?probe=1   : 소스별 응답 상태만 돌려줍니다 (배포 환경 진단용)
 *
 * 응답
 *   { ok, source, channel, videos:[…], fetchedAt, servedFrom,
 *     players:[{ key, nameKo, label, id, handle, url, subscribers, subscribersAt, videos:[…], source, stale }] }
 *
 *  - DK 공식 채널은 10분 캐시(dk:cache:dkyoutube), 선수 채널은 10분 캐시(dk:cache:showtube)로 나눠 저장합니다.
 *  - RSS 가 막히면 api/_lib/dk-youtube-snapshot.js · api/_lib/showtube-snapshot.js 의 마지막 확인본을 stale=true 로 내려줍니다.
 *  - 선수 채널을 추가하려면 api/_lib/showtube.js 의 CHANNELS 배열에 한 줄만 넣으면 됩니다.
 */
const { json, fail } = require('./_lib/http');
const lib = require('./_lib/dk-youtube');
const snapshot = require('./_lib/dk-youtube-snapshot');
const showtube = require('./_lib/showtube');
const store = require('./_lib/store');
const blocklist = require('./_lib/video-blocklist');

const CACHE_KEY = 'dk:cache:dkyoutube';
const SHOWTUBE_KEY = 'dk:cache:showtube';
const CACHE_TTL = 600; /* 초 · 10분 */

/* v3.65.3 — CDN 캐시 허용(서버 캐시가 이미 10분이라 2분 CDN 은 티가 나지 않습니다).
 *  ?refresh=1 · ?probe=1 은 지금처럼 no-store. */
const CDN_CACHE = { 'Cache-Control': 'public, max-age=0, s-maxage=120, stale-while-revalidate=300' };

function fresh(entry) {
  return !!(entry && entry.fetchedAt && (Date.now() - Date.parse(entry.fetchedAt) < CACHE_TTL * 1000));
}

/* 응답 직전 한 번 더 — 옛 캐시·스냅샷이 차단 채널 영상을 들고 있어도 내보내지 않습니다. */
function send(res, body, cache) {
  return json(res, 200, blocklist.filterFeed(body), cache === false ? undefined : CDN_CACHE);
}

/* ?refresh=1 이면 지금처럼 no-store (CDN 을 건너뛰고 새로 받습니다). */
function sendFeed(res, body, refresh) {
  return send(res, body, refresh ? false : true);
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') return json(res, 204, {});
  if (req.method !== 'GET' && req.method !== 'HEAD') return fail(res, 405, 'GET 만 지원해요');

  const url = new URL(req.url || '/api/dk-youtube', 'https://dk-signal.vercel.app');
  const refresh = url.searchParams.get('refresh') === '1';
  if (url.searchParams.get('probe') === '1') {
    const probes = await lib.probe();
    return json(res, 200, { ok: true, probe: probes });
  }

  /* ---------- 선수 개인 유튜브(쇼튜브) ---------- */
  let show = null;
  if (!refresh) {
    try {
      const cached = await store.getJSON(SHOWTUBE_KEY);
      if (fresh(cached)) show = Object.assign({}, cached, { servedFrom: 'cache' });
    } catch (e) { /* 캐시를 못 읽어도 계속 진행 */ }
  }
  if (!show) {
    try {
      show = await showtube.fetchShowtube();
      show.servedFrom = 'live';
      try { await store.setJSON(SHOWTUBE_KEY, blocklist.filterFeed(show), CACHE_TTL); } catch (e) { /* 저장 실패는 무시 */ }
    } catch (e) {
      /* fetchShowtube 는 채널별로 스냅샷까지 처리하므로 여기까지 오는 일은 드뭅니다. */
      show = { ok: false, players: [], servedFrom: 'snapshot', detail: String(e && e.message ? e.message : e) };
    }
  }

  /* ---------- DK 공식 채널 ---------- */
  if (!refresh) {
    try {
      const cached = await store.getJSON(CACHE_KEY);
      if (fresh(cached)) {
        return sendFeed(res, Object.assign({}, cached, { servedFrom: 'cache', players: show.players }), refresh);
      }
    } catch (e) { /* 캐시를 못 읽어도 계속 진행 */ }
  }

  try {
    const live = await lib.fetchDkYoutube();
    try { await store.setJSON(CACHE_KEY, blocklist.filterFeed(live), CACHE_TTL); } catch (e) { /* 저장 실패는 무시 */ }
    return sendFeed(res, Object.assign({}, live, { servedFrom: 'live', players: show.players }), refresh);
  } catch (e) {
    const fallback = {
      ok: true,
      source: 'snapshot',
      stale: true,
      channel: snapshot.CHANNEL,
      videos: snapshot.VIDEOS,
      fetchedAt: null,
      servedFrom: 'snapshot',
      detail: String(e && e.message ? e.message : e),
      players: show.players
    };
    if (!fallback.videos.length) {
      return send(res, Object.assign({}, fallback, {
        ok: false,
        error: 'official_youtube_unavailable'
      }), false);
    }
    return sendFeed(res, fallback, refresh);
  }
};
