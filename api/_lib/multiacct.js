/* 선수 한 명의 KR 랭크 계정 전적을 시간순으로 합치는 도우미 (v3.40.0)
 *
 * 왜 필요한가 — 쇼메이커는 MIDKING#asd · DK ShowMaker#KR1 · DWG KIA#KR1 세 KR 계정을 씁니다.
 *   지금까지 /api/solo 는 '지금 쓰는 계정' 하나의 최근 5판만 내려줘서, 부계정으로 뛴 판이
 *   목록에서 빠지거나(반대로 부계정 판만 보이거나) 했습니다. 이제 KR 랭크 계정들의 최근 경기를
 *   matchId 로 중복 없이 합치고 ts 내림차순으로 정렬해 한 목록으로 내려줍니다.
 *
 * 지키는 것
 *   - 계정 귀속은 표시 닉네임이 아니라 PUUID 로 판별합니다(같은 판이 여러 계정 목록에 잡혀도 한 번만,
 *     그 판을 실제로 뛴 계정에 붙습니다).
 *   - Riot 쿼터: 계정별 matchId 목록은 Redis 에 60초 캐시, 판 상세(요약)는 기존 30일 캐시
 *     (dk:riot:mv5:{matchId})를 그대로 씁니다. 한 요청에서 새로 받는 판 상세는 MAX_NEW_DETAILS 로 막습니다.
 *   - 한 계정 조회가 실패(429·404)해도 나머지 계정 전적은 그대로 돌려줍니다.
 *
 * KR 이 아닌 계정(NA·EUW)은 합치지 않습니다 — 화면 안내('KR 계정 전적 통합 · 솔로랭크 기준')와 같은 기준입니다.
 */
const store = require('./store');
const riot = require('./riot');
const accountsLib = require('./accounts');

const ROUND = 5;            /* 계정별로 한 번에 받는 matchId 수 */
const PAGE = 10;            /* 처음 목록에 필요한 경기 수(계정별 후보) */
const MAX_DEPTH = 30;       /* '더 보기'로도 계정별 30판까지만 */
const MAX_NEW_DETAILS = 30; /* 한 요청에서 새로 받는 판 상세 상한(쿼터 보호) */
const IDS_TTL = 60;         /* 초 · 계정별 최근 경기 목록 캐시 */

function krRankedAccounts(player) {
  return (player && player.accounts ? player.accounts : []).filter(function (a) {
    return (a.region || 'KR') === 'KR' && a.ranked;
  });
}

function idsKey(riotId) {
  return 'dk:riot:ids:' + accountsLib.KEY_FP + ':' + String(riotId || '');
}

/* 한 계정의 최근 matchId 목록 — Redis 캐시(60초)를 먼저 보고, 모자라면 Riot Match-V5 로 받습니다.
 *   need  : 이번에 필요한 개수(앞에서부터)
 *   limit : 캐시에 담아 둘 수 있는 최대 깊이(기본 MAX_DEPTH · v3.67.14 아카이브가 얇을 때만 넓힘)
 *   반환  : { ids, exhausted } — exhausted 면 계정에 더 이상 판이 없음 */
async function idsFor(account, puuid, need, limit) {
  const cap = Math.max(ROUND, Math.min(90, Number(limit) || MAX_DEPTH));
  const want = Math.max(ROUND, Math.min(cap, need));
  const key = idsKey(account.riotId);
  let hit = null;
  try { hit = await store.getJSON(key); } catch (e) { hit = null; }
  const fresh = hit && hit.at && (Date.now() - Date.parse(hit.at) < IDS_TTL * 1000);
  if (fresh && (hit.ids.length >= need || hit.exhausted)) {
    return { ids: hit.ids, exhausted: !!hit.exhausted };
  }
  const ids = await riot.matchIds(puuid, want, 0, { region: account.region || 'KR' });
  const out = { ids: ids || [], exhausted: (ids || []).length < want };
  try { await store.setJSON(key, { ids: out.ids, exhausted: out.exhausted, at: new Date().toISOString() }, IDS_TTL); } catch (e) {}
  return out;
}

/* 선수 한 명의 KR 랭크 계정 전적을 합칩니다.
 *  opts.puuidMap  : { riotId: puuid }  (이미 확보한 값 — 없으면 Account-V1 로 한 번 받아 캐시)
 *  opts.summaries : { get, set }       (riot.summaryCache — 30일 캐시)
 *  opts.collected : {}                 (매치업 판정용 참가자 요약을 모아 둘 객체)
 *  opts.depth     : 계정별로 볼 판 수(기본 PAGE)
 * 반환: { rows(정렬·중복 제거·상한 없음), accounts(계정별 경기 수), hasMore, errors, fetched }
 */
async function collect(player, opts) {
  const o = opts || {};
  /* v3.67.14 — 기본은 계정별 30판(MAX_DEPTH). 아카이브(dk:solo:archive)가 아직 얇은
   * 배포 직후·시딩 전에만 maxDepth 로 조금 더 깊게 볼 수 있습니다(최대 90). */
  const cap = Math.max(ROUND, Math.min(90, Number(o.maxDepth) || MAX_DEPTH));
  const depth = Math.min(cap, Math.max(ROUND, Number(o.depth) || PAGE));
  const maxNew = Math.max(1, Math.min(MAX_NEW_DETAILS, Number(o.maxNew) || MAX_NEW_DETAILS));
  const summaries = o.summaries || riot.summaryCache(store);
  const puuidMap = o.puuidMap || {};
  const collected = o.collected || null;

  const rows = krRankedAccounts(player).map(function (account) {
    return { account: account, puuid: puuidMap[account.riotId] || null, ids: [], exhausted: true, error: '' };
  });

  /* 계정별 PUUID·경기 목록 — 한도가 튀지 않게 3개씩 병렬 */
  for (let i = 0; i < rows.length; i += 3) {
    await Promise.all(rows.slice(i, i + 3).map(async function (row) {
      if (!row.puuid) {
        try { row.puuid = await accountsLib.puuidFor(row.account); } catch (e) { row.error = 'no_puuid'; return; }
      }
      try {
        const got = await idsFor(row.account, row.puuid, depth, cap);
        row.ids = got.ids;
        row.exhausted = got.exhausted;
      } catch (e) {
        row.error = e && e.status === 429 ? 'rate_limited' : 'error';
      }
    }));
  }

  /* 후보 matchId 합집합(먼저 나온 순서 유지) */
  const order = [];
  const byId = {};
  rows.forEach(function (row) {
    row.ids.forEach(function (id) {
      if (!byId[id]) { byId[id] = true; order.push(id); }
    });
  });

  /* 요약은 MGET 한 번으로 읽고, 없는 것만 Riot 에서 받습니다(캐시 30일). */
  let cached = [];
  try { cached = await store.getJSONMany(order.map(function (id) { return 'dk:riot:mv5:' + id; })); } catch (e) { cached = []; }
  const summaryOf = {};
  const missing = [];
  order.forEach(function (id, i) {
    const hit = cached[i];
    if (hit && hit.matchId) summaryOf[id] = hit;
    else missing.push(id);
  });

  let fetched = 0;
  for (let i = 0; i < missing.length && fetched < maxNew; i += 5) {
    const chunk = missing.slice(i, i + 5);
    await Promise.all(chunk.map(async function (id) {
      if (fetched >= maxNew) return;
      fetched++;
      try {
        const detail = await riot.matchDetail(id, regionOf(id));
        const summary = detail ? riot.summarizeMatch(detail) : null;
        if (!summary) return;
        summaryOf[id] = summary;
        try { await summaries.set(id, summary); } catch (e) {}
      } catch (e) { /* 실패한 판은 이번 응답에서 빠질 뿐, 다른 판은 그대로 */ }
    }));
    if (fetched >= maxNew) break;
  }

  const puuidToAcct = {};
  rows.forEach(function (row) { if (row.puuid) puuidToAcct[row.puuid] = row.account; });

  const merged = [];
  const seen = {};
  order.forEach(function (id) {
    if (seen[id]) return;
    const summary = summaryOf[id];
    if (!summary || !Array.isArray(summary.participants)) return;
    let mePuuid = '';
    for (let i = 0; i < summary.participants.length; i++) {
      if (puuidToAcct[summary.participants[i].puuid]) { mePuuid = summary.participants[i].puuid; break; }
    }
    if (!mePuuid) return;                       /* 이 선수의 계정이 참가자에 없으면 붙이지 않음 */
    const row = riot.rowFromSummary(summary, mePuuid);
    if (!row) return;
    const acct = puuidToAcct[mePuuid];
    row.acct = { role: acct.role === 'alt' ? 'alt' : 'main', riotId: acct.riotId, region: acct.region || 'KR' };
    row.region = acct.region || 'KR';
    seen[id] = true;
    merged.push(row);
    if (collected) collected[id] = summary;
  });

  /* 같은 판은 한 번만, 최신(ts) 순으로. ts 가 같으면 matchId 큰 쪽(나중 경기)을 먼저. */
  merged.sort(function (a, b) {
    if (b.ts !== a.ts) return (b.ts || 0) - (a.ts || 0);
    return String(b.matchId).localeCompare(String(a.matchId));
  });

  const counts = {};
  merged.forEach(function (m) { if (m.acct && m.acct.riotId) counts[m.acct.riotId] = (counts[m.acct.riotId] || 0) + 1; });

  const accounts = rows.map(function (row) {
    return {
      riotId: row.account.riotId,
      role: row.account.role === 'alt' ? 'alt' : 'main',
      region: row.account.region || 'KR',
      active: !!row.account.active,
      count: counts[row.account.riotId] || 0,
      error: row.error || '',
      matchesFound: row.ids.length,
      exhausted: row.exhausted
    };
  });

  const errors = rows.filter(function (row) { return !!row.error; }).map(function (row) {
    return { riotId: row.account.riotId, error: row.error };
  });

  return {
    rows: merged,
    accounts: accounts,
    hasMore: rows.some(function (row) { return !row.exhausted && !row.error; }),
    errors: errors,
    fetched: fetched,
    depth: depth
  };
}

function regionOf(matchId) {
  const id = String(matchId || '');
  if (/^NA1_/i.test(id)) return 'NA';
  if (/^EUW1_/i.test(id)) return 'EUW';
  return 'KR';
}

module.exports = { krRankedAccounts, collect, idsFor, idsKey, regionOf, PAGE, ROUND, MAX_DEPTH };

