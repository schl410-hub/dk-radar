/* GET /api/notices — 선수 SOOP 방송국 공지 (일정&투표 탭의 방송 일정)
 *
 *  ?refresh=1 이면 SOOP 에서 새로 읽어 Redis(dk:state.notices)에 저장하고,
 *  아니면 저장된 값을 그대로 돌려줍니다. 저장된 값이 없으면 한 번 읽어 시드만 합니다
 *  (새 공지 푸시는 /api/check 가 같은 dk:state.notices 를 보며 판단합니다).
 *
 *  응답: { ok, source: 'redis' | 'soop' | 'empty', fetchedAt, notices: [
 *    { player, soop, titleNo, titleName, posted, url,
 *      schedules: [{ date, time, summary }] } ] }
 *    · schedules 는 공지 본문에서 읽은 방송 예정 날짜(soop-notice.js). 없으면 빈 배열이고,
 *      그때 앱은 지금처럼 제목·작성일 기준으로 표시합니다.
 */
const { json, fail } = require('./_lib/http');
const store = require('./_lib/store');
const { PLAYERS } = require('./_lib/players');
const { stationNotice } = require('./_lib/soop-notice');
const titletr = require('./_lib/titletr');

const NOTICE_KEY = 'dk:state.notices';
const STATE_KEY = 'dk:state';
const CACHE_MS = 10 * 60 * 1000;

/* v3.65.3 — CDN 캐시 허용(서버 캐시가 사실상 10분이라 60초 CDN 은 화면 차이가 없습니다).
 *  ?refresh=1 은 지금처럼 no-store. */
const CDN_CACHE = { 'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=120' };

function withSoop() {
  return PLAYERS.filter(function (p) { return p.stations && p.stations.soop; });
}

function toList(state) {
  const players = (state && state.players) || {};
  return withSoop().map(function (p) {
    const row = players[p.key];
    if (!row || !row.titleNo) return null;
    return {
      player: p.key,
      nameKo: p.nameKo,
      soop: p.stations.soop,
      titleNo: Number(row.titleNo),
      titleName: row.titleName || '',
      posted: row.posted || null,
      schedules: Array.isArray(row.schedules) ? row.schedules : [],
      url: row.url || ('https://ch.sooplive.co.kr/' + encodeURIComponent(p.stations.soop) + '/post/' + row.titleNo)
    };
  }).filter(Boolean);
}

/* v3.55.0 — ?lang=zh 처럼 화면 언어를 주면 제목·일정 발췌를 그 언어로 옮긴 값을 titleTr·summaryTr 로
 *  함께 돌려줍니다. 원문(titleName·summary)은 그대로 두어 앱이 방송 시간을 읽어 내는 데 계속 씁니다.
 *  · 번역은 titletr 이 Redis 에 30일 캐시하므로 같은 제목은 다시 부르지 않습니다.
 *  · 실패한 항목은 값이 없고, 앱은 원문을 그대로 보여 줍니다. */
async function withTr(list, lang) {
  const l = String(lang || '').toLowerCase();
  if (!l || l === 'ko' || titletr.LANGS.indexOf(l) < 0) return list;
  const jobs = [];
  list.forEach(function (n) {
    if (n.titleName) {
      jobs.push(function () {
        return titletr.translateTitle(n.titleName, [l]).then(function (tr) {
          if (tr && tr[l]) { n.titleTr = tr[l]; n.trLang = l; }
        }).catch(function () {});
      });
    }
    (n.schedules || []).forEach(function (s) {
      if (!s || !s.summary) return;
      jobs.push(function () {
        return titletr.translateTitle(s.summary, [l]).then(function (tr) {
          if (tr && tr[l]) { s.summaryTr = tr[l]; s.trLang = l; }
        }).catch(function () {});
      });
    });
  });
  /* 한꺼번에 부르면 무료 번역 API 가 막히므로 2개씩만 진행합니다(제목은 첫 요청 뒤 캐시됩니다). */
  let i = 0;
  async function worker() {
    while (i < jobs.length) {
      const job = jobs[i++];
      await job();
    }
  }
  const pool = [];
  for (let w = 0; w < Math.min(2, jobs.length); w++) pool.push(worker());
  await Promise.all(pool);
  return list;
}

async function readAll() {
  const out = {};
  const errors = [];
  for (const p of withSoop()) {
    try {
      const latest = await stationNotice(p.stations.soop);
      if (latest) out[p.key] = Object.assign({ soop: p.stations.soop }, latest);
    } catch (e) {
      errors.push({ key: p.key, error: String((e && e.message) || e).slice(0, 80) });
    }
  }
  return { players: out, errors: errors };
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') return json(res, 204, {});
  if (req.method !== 'GET') return fail(res, 405, 'GET 만 지원해요');

  const url = new URL(req.url || '/api/notices', 'https://dk-signal.vercel.app');
  const refresh = url.searchParams.get('refresh') === '1';
  const now = Date.now();

  let state = null;
  let lastCheckMs = 0;
  /* v3.67.30 — /api/check 가 내용이 그대로인 회차에는 dk:state.notices 를 다시 쓰지 않아(checkedAt 생략)
   *  마지막 확인 시각은 dk:state.noticesCheckedAt 도 함께 봅니다. 두 키를 MGET 1회로 읽어 명령 수는 그대로. */
  try {
    const pre = await store.getJSONMany([NOTICE_KEY, STATE_KEY]);
    if (Array.isArray(pre)) {
      state = pre[0] && typeof pre[0] === 'object' ? pre[0] : null;
      const mainState = pre[1];
      if (mainState && mainState.noticesCheckedAt) lastCheckMs = Date.parse(mainState.noticesCheckedAt) || 0;
    }
  } catch (e) {
    try { state = await store.getJSON(NOTICE_KEY); } catch (e2) { state = null; }
  }

  const empty = !state || !state.players || !Object.keys(state.players).length;
  const checkedMs = Math.max(state && state.checkedAt ? (Date.parse(state.checkedAt) || 0) : 0, lastCheckMs || 0);
  const stale = !state || !checkedMs || (now - checkedMs) > CACHE_MS;
  let source = 'redis';
  let errors = [];

  if (refresh || empty || stale) {
    const fresh = await readAll();
    errors = fresh.errors;
    if (Object.keys(fresh.players).length) {
      state = { players: Object.assign({}, (state && state.players) || {}, fresh.players), checkedAt: new Date(now).toISOString() };
      try { await store.setJSON(NOTICE_KEY, state); } catch (e) { /* 저장 실패해도 응답은 보냅니다 */ }
      source = 'soop';
    } else if (!state) {
      source = 'empty';
    }
  }

  const list = await withTr(toList(state), url.searchParams.get('lang'));
  return json(res, 200, {
    ok: true,
    source: source,
    fetchedAt: state && state.checkedAt ? state.checkedAt : null,
    notices: list,
    errors: errors
  }, refresh ? undefined : CDN_CACHE);
};
