/* GET /api/live — 5인 라이브 방송 상태 (SOOP · CHZZK 공개 API)
 *
 *   { ok, at, liveCount, players: { doran: { live, platform, station, broadNo, title, viewers, startedAt, url }, ... } }
 *   ?lang=zh 처럼 화면 언어를 주면 방송 제목을 그 언어로 옮긴 titleTr 을 함께 돌려줍니다(v3.55.0).
 *   v3.67.51 — SOOP 방송은 broadNo(방송 번호)를 함께 내려 멀티뷰 탭이 공식 임베드
 *   https://play.sooplive.com/{station}/{broadNo}/embed 를 바로 띄웁니다. 새 함수 없이 기존 응답에 필드만 추가.
 *
 * 45초 캐시. 앱은 90초마다 자동 갱신하며, 라이브 배지와 '방송 시작' 푸시(/api/check)가 이 값을 씁니다.
 */
const { json } = require('./_lib/http');
const store = require('./_lib/store');
const { getLive } = require('./_lib/live');
const titletr = require('./_lib/titletr');

const CACHE_KEY = 'dk:cache:live';
const CACHE_TTL = 45; /* 초 */

/* v3.65.3 — CDN 캐시 허용(솔랭 /api/solo 는 대상 아님).
 *  방송 배지는 지금도 서버 캐시(45초)를 쓰므로 CDN 30초를 끼워도 화면 차이가 사실상 없습니다.
 *  ?refresh=1 은 지금처럼 no-store. */
const CDN_CACHE = { 'Cache-Control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=30' };

/* v3.55.0 — 방송 제목(한국어 원문)을 화면 언어로. 실패하면 값이 없고 앱은 원문을 보여 줍니다. */
async function withTr(data, lang) {
  const l = String(lang || '').toLowerCase();
  if (!data || !data.players) return data;
  if (!l || l === 'ko' || titletr.LANGS.indexOf(l) < 0) return data;
  const keys = Object.keys(data.players).filter(function (k) {
    return data.players[k] && data.players[k].title;
  });
  await Promise.all(keys.map(function (k) {
    const p = data.players[k];
    return titletr.translateTitle(p.title, [l]).then(function (tr) {
      if (tr && tr[l]) { p.titleTr = tr[l]; p.titleTrLang = l; }
    }).catch(function () {});
  }));
  return data;
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') return json(res, 204, {});
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return json(res, 405, { ok: false, error: 'GET 만 지원해요' });
  }

  const url = new URL(req.url || '/api/live', 'https://dk-signal.vercel.app');
  const refresh = url.searchParams.get('refresh') === '1';
  const lang = url.searchParams.get('lang') || '';

  if (!refresh) {
    try {
      const cached = await store.getJSON(CACHE_KEY);
      if (cached && cached.at && Date.now() - Date.parse(cached.at) < CACHE_TTL * 1000) {
        return json(res, 200, Object.assign({}, await withTr(JSON.parse(JSON.stringify(cached)), lang), { servedFrom: 'cache' }), refresh ? undefined : CDN_CACHE);
      }
    } catch (e) { /* 캐시를 못 읽어도 계속 */ }
  }

  try {
    const data = await getLive();
    try { await store.setJSON(CACHE_KEY, data, CACHE_TTL * 2); } catch (e) {}
    return json(res, 200, Object.assign({ servedFrom: 'live' }, await withTr(data, lang)), refresh ? undefined : CDN_CACHE);
  } catch (e) {
    return json(res, 200, {
      ok: false,
      status: 'unavailable',
      error: '방송 상태를 가져오지 못했어요',
      detail: String(e && e.message ? e.message : e),
      at: new Date().toISOString(),
      liveCount: 0,
      players: {}
    });
  }
};
