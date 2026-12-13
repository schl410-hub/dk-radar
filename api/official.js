/* GET /api/official — DK 공식 경기(다음 경기 + 최근 결과)를 LoL Esports 공개 API에서 가져옵니다.
 *   ?lang=ko|en|ja|zh|vi : 일정 문구 언어 (기본 ko)
 *   ?refresh=1      : 캐시 건너뛰기
 */
const { json, fail } = require('./_lib/http');
const { getDkOfficial, hlFor, messageFor } = require('./_lib/official');
const store = require('./_lib/store');

const CACHE_TTL = 90; /* 초 */

/* v3.65.3 — CDN(Vercel 엣지) 캐시 허용.
 *  예전에는 모든 API 응답이 no-store 라, 기기 60대가 같은 값을 물어도 60번 함수가 뜨고 60번 Redis 를 쳤습니다.
 *  함수가 돌려주는 Cache-Control 이 vercel.json 보다 우선하므로 여기서만 바꿉니다.
 *  · 브라우저는 max-age=0 이라 직접 캐시하지 않고, CDN 만 60초 보관(그 뒤 120초는 기존 값을 주며 새로 받기).
 *  · ?refresh=1(관리자 '지금 바로')은 지금처럼 no-store. */
const CDN_CACHE = { 'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=120' };

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') return json(res, 204, {});
  if (req.method !== 'GET' && req.method !== 'HEAD') return fail(res, 405, 'GET 만 지원해요');

  const url = new URL(req.url || '/api/official', 'https://dk-signal.vercel.app');
  const refresh = url.searchParams.get('refresh') === '1';
  const lang = (url.searchParams.get('lang') || 'ko').toLowerCase();
  const hl = hlFor(lang);
  const CACHE_KEY = 'dk:cache:official:' + lang;

  if (!refresh) {
    try {
      const cached = await store.getJSON(CACHE_KEY);
      if (cached && cached.fetchedAt && Date.now() - Date.parse(cached.fetchedAt) < CACHE_TTL * 1000) {
        return json(res, 200, Object.assign({}, cached, { lang: lang, servedFrom: 'cache' }), refresh ? undefined : CDN_CACHE);
      }
    } catch (e) { /* 캐시를 못 읽어도 계속 진행 */ }
  }

  let result;
  try {
    result = await getDkOfficial({ hl: hl });
  } catch (e) {
    return json(res, 200, {
      ok: false,
      source: 'lolesports',
      status: 'unavailable',
      error: messageFor(lang, 'unavailable'),
      detail: String(e && e.message ? e.message : e),
      lang: lang,
      fetchedAt: new Date().toISOString(),
      next: null,
      upcoming: [],
      recent: []
    });
  }

  if (result.ok) {
    try { await store.setJSON(CACHE_KEY, result, CACHE_TTL); } catch (e) { /* 저장 실패는 무시 */ }
  }
  return json(res, 200, Object.assign({ lang: lang, servedFrom: 'live' }, result), refresh ? undefined : CDN_CACHE);
};
