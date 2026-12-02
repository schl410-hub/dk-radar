/* GET /api/solo — 5인 솔로랭크(티어·LP·시즌 전적·인게임·최근 경기·내전/프로 매치업)
 * RIOT_API_KEY 가 있으면 Riot API 실시간, 없으면 data.js 스냅샷을 그대로 돌려줍니다.
 *
 * 2026-11-27 추가
 *  - liveGames : Spectator-V5 로 확인한 '지금 게임 중' 상세(양 팀 챔피언·스펠·같은 판 프로)
 *  - matchups  : 최근 경기에서 잡힌 DK 5인끼리(듀오·내전) / 타 팀 프로 선수(with·vs)
 *  - 서버리스 함수를 늘리지 않으려고 /api/solo 응답에 함께 실어 보냅니다(Vercel Hobby 함수 12개 한도).
 */
const { json, fail, kst } = require('./_lib/http');
const store = require('./_lib/store');
const riot = require('./_lib/riot');
const snapshot = require('./_lib/snapshot');
const { PLAYERS, activeAccount } = require('./_lib/players');
const accountsLib = require('./_lib/accounts');
const { loadProIndex, proForRiotId } = require('./_lib/pros');
const { buildLiveGame } = require('./_lib/ingame');
const solodetail = require('./_lib/solodetail');
const matchups = require('./_lib/matchups');

const CACHE_KEY = 'dk:cache:solo';
const CACHE_TTL = 45;      /* 초 · 같은 값을 여러 기기가 동시에 물어도 호출은 한 번 */
const DETAIL_TTL = 2592000; /* 30일 · 끝난 판의 10명 상세는 바뀌지 않음 */
const ROW_TTL = 2592000;    /* 30일 · '더 보기'로 받은 지난 판의 요약 행 */
const MAX_COUNT = 10;       /* 한 번에 최대 10판까지(호출 한도 보호) */
const MAX_START = 50;       /* 아무리 눌러도 50판까지만 */

/* PUUID 는 Riot 키(앱)마다 다르게 암호화되어 발급됩니다 — 계정(Riot ID) 단위 캐시 키를 쓰고
 * (api/_lib/accounts.js), 키를 바꾸면 새로 조회합니다. 5계정은 MGET 한 번으로 읽습니다. */

async function puuidFor(player, forceFresh) {
  return accountsLib.puuidFor(activeAccount(player) || { riotId: player.riotId, region: 'KR' }, { fresh: forceFresh });
}

/* 키 교체 직후처럼 캐시된 PUUID 가 거절되면('Exception decrypting') 한 번만 새로 받아 재시도 */
function puuidRejected(snap) {
  const text = String((snap && (snap.error || '')) + ' ' + (snap && snap.leagueError));
  return /decrypting|invalid puuid|Invalid UUID/i.test(text);
}

async function snapshotWithPuuid(player, opts, puuidHit) {
  const options = Object.assign({}, opts, { count: 5 });
  const acct = activeAccount(player) || { riotId: player.riotId, region: 'KR', role: 'main' };
  let puuid = puuidHit || null;
  if (!puuid) { try { puuid = await accountsLib.puuidFor(acct); } catch (e) { puuid = null; } }
  let snap = await riot.playerSnapshot(player, Object.assign({}, options, { puuid: puuid, account: acct }));
  if (puuidRejected(snap)) {
    try {
      const fresh = await accountsLib.puuidFor(acct, { fresh: true });
      if (fresh && fresh !== puuid) {
        snap = await riot.playerSnapshot(player, Object.assign({}, options, { puuid: fresh, account: acct }));
      }
    } catch (e) { /* 재시도 실패는 원래 결과를 그대로 둡니다 */ }
  }
  return snap;
}

/* 더 보기(+5판) · 10명 상세에서 쓰는 한 선수 찾기 */
function playerByKey(key) {
  const k = String(key || '').toLowerCase();
  return PLAYERS.filter(function (p) { return p.key === k; })[0] || null;
}

/* 지난 판 요약 행 — 이미 캐시된 판은 Riot 을 다시 부르지 않습니다. */
async function rowsFor(puuid, ids, summaries, region) {
  return Promise.all(ids.map(async function (id) {
    let summary = null;
    try { summary = await summaries.get(id); } catch (e) { summary = null; }
    if (!summary) {
      const detail = await riot.matchDetail(id, region).catch(function () { return null; });
      summary = detail ? riot.summarizeMatch(detail) : null;
      if (summary) { try { await summaries.set(id, summary); } catch (e) {} }
    }
    return summary ? riot.rowFromSummary(summary, puuid) : null;
  }));
}

/* 계정 표시 — 이 판을 뛴 계정(role·riotId). 화면의 '부계정 · Smash#KR2' 배지가 씁니다. */
function acctOf(player) {
  const a = activeAccount(player) || { riotId: player.riotId, role: 'main' };
  return { role: a.role === 'alt' ? 'alt' : 'main', riotId: a.riotId };
}

/* GET /api/solo?player=doran&start=5&count=5 — '더 보기 (+5판)' */
async function moreMatches(res, player, startParam, countParam) {
  const start = Math.min(MAX_START, Math.max(0, Number(startParam) || 0));
  const count = Math.min(MAX_COUNT, Math.max(1, Number(countParam) || 5));
  try {
    const acct = activeAccount(player) || { riotId: player.riotId, region: 'KR' };
    const puuid = await accountsLib.puuidFor(acct);
    const ids = await riot.matchIds(puuid, count, start, { region: acct.region });
    const acctTag = acctOf(player);
    const rows = (await rowsFor(puuid, ids, riot.summaryCache(store, ROW_TTL), acct.region))
      .filter(Boolean)
      .map(function (r) { return Object.assign({}, r, { acct: acctTag }); });
    return json(res, 200, {
      ok: true,
      source: 'riot',
      player: player.key,
      acct: acctTag,
      start: start,
      count: count,
      matches: rows,
      hasMore: ids.length === count,
      fetchedAt: new Date().toISOString()
    });
  } catch (e) {
    const limited = e && e.status === 429;
    return json(res, 200, {
      ok: false,
      source: 'riot',
      status: limited ? 'rate_limited' : 'error',
      player: player.key,
      start: start,
      count: count,
      matches: [],
      hasMore: false,
      error: limited ? 'Riot API 호출 한도를 잠깐 넘었어요. 잠시 뒤에 다시 확인합니다.' : '전적을 더 받아오지 못했어요.'
    });
  }
}

/* GET /api/solo?detail=<matchId> — 한 판의 10명 상세 */
async function matchDetail(res, matchId) {
  const key = 'dk:solo:detail:' + matchId;
  let detail = null;
  let fromCache = true;
  try { detail = await store.getJSON(key); } catch (e) { detail = null; }
  if (!detail) {
    fromCache = false;
    try {
      const raw = await riot.matchDetail(matchId, regionOfMatch(matchId));
      detail = solodetail.normalize(raw);
      if (detail) { try { await store.setJSON(key, detail, DETAIL_TTL); } catch (e) {} }
    } catch (e) {
      const limited = e && e.status === 429;
      return json(res, 200, {
        ok: false,
        source: 'riot',
        status: limited ? 'rate_limited' : 'error',
        matchId: matchId,
        error: limited ? 'Riot API 호출 한도를 잠깐 넘었어요. 잠시 뒤에 다시 확인합니다.' : '이 판의 상세를 받아오지 못했어요.'
      });
    }
  }
  if (!detail) return json(res, 200, { ok: false, source: 'riot', matchId: matchId, error: '이 판의 상세를 받아오지 못했어요.' });
/* 판 상세의 DK 배지 — 부계정 PUUID 까지 들어 있는 표를 씁니다(24계정 MGET 1회). */
  const dkMap = await accountsLib.dkMap();
  const out = solodetail.decorate(detail, dkMap, proForRiotId);
  const when = kst(detail.endedAt || detail.startedAt);
  out.d = when ? when.shortDate : '';
  out.t = when ? when.time : '';
  out.fetchedAt = new Date().toISOString();
  return json(res, 200, Object.assign({ ok: true, source: 'riot', servedFrom: fromCache ? 'cache' : 'riot' }, out));
}

function snapshotResponse(reason) {
  /* 스냅샷 모드에서도 화면이 같은 모양을 그리도록 계정 정보를 붙입니다. */
  const players = (snapshot.players || []).map(function (sp) {
    const src = PLAYERS.filter(function (x) { return x.key === sp.key; })[0];
    if (!src) return sp;
    return Object.assign({}, sp, {
      acct: acctOf(src),
      accounts: accountsLib.accountsPayload(src, ''),
      acctTotal: (src.accounts || []).length
    });
  });
  return {
    ok: true,
    source: 'snapshot',
    status: reason || 'no_key',
    message: 'RIOT_API_KEY 가 없어서 2026-11-26 스냅샷을 보여줘요. Vercel 환경변수에 키를 넣으면 자동으로 실시간 전적이 됩니다.',
    fetchedAt: snapshot.generatedAt,
    serverTime: new Date().toISOString(),
    players: players,
    liveGames: [],
    matchups: {}
  };
}

/* matchId 접두사로 라우팅 지역을 고릅니다 — 부계정(NA·EUW) 판 상세도 열 수 있게. */
function regionOfMatch(matchId) {
  const id = String(matchId || '');
  if (/^NA1_/i.test(id)) return 'NA';
  if (/^EUW1_/i.test(id)) return 'EUW';
  return 'KR';
}

/* 인게임 · 매치업을 응답에 실을 모양으로 정리합니다. */
function enrich(players, collected, proIndex, dkByPuuid) {
  const liveGames = [];

  players.forEach(function (p) {
    if (p.liveRaw && p.inGame) {
      const game = buildLiveGame(p.liveRaw, {
        mePuuid: p.puuid, meKey: p.key, dkByPuuid: dkByPuuid, proByPuuid: proIndex.byPuuid
      });
      if (game) {
        const mine = game.me || {};
        p.liveGame = {
          gameId: game.gameId, gameStartTime: game.gameStartTime, gameLength: game.gameLength,
          queueKey: game.queueKey, queueId: game.queueId,
          champion: mine.champion || '', championId: mine.championId || 0,
          spell1: mine.spell1 || '', spell2: mine.spell2 || '', perks: mine.perks || null,
          tags: game.tags
        };
        liveGames.push(Object.assign({ playerKey: p.key, acct: p.acct }, game));
      }
    }
    delete p.liveRaw;
  });

  const analysis = matchups.analyze(Object.keys(collected).map(function (k) { return collected[k]; }), dkByPuuid);
  players.forEach(function (p) { p.tag = analysis.byPlayer[p.key] || null; });

  return { liveGames: liveGames, matchups: analysis.byMatch };
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') return json(res, 204, {});
  if (req.method !== 'GET' && req.method !== 'HEAD') return fail(res, 405, 'GET 만 지원해요');

  const url = new URL(req.url || '/api/solo', 'https://dk-signal.vercel.app');
  const detailId = (url.searchParams.get('detail') || '').trim();
  const playerKey = (url.searchParams.get('player') || '').trim();

  if (!riot.hasKey()) {
    if (detailId || playerKey) {
      return json(res, 200, {
        ok: false, source: 'snapshot', status: 'no_key',
        serverTime: new Date().toISOString(), matches: [],
        error: 'RIOT_API_KEY 가 없어서 판 상세를 보여줄 수 없어요.'
      });
    }
    return json(res, 200, snapshotResponse('no_key'));
  }

  if (detailId) {
    if (!/^[A-Za-z0-9_\-]{6,64}$/.test(detailId)) return fail(res, 400, 'matchId 형식이 올바르지 않아요');
    return matchDetail(res, detailId);
  }
  if (playerKey) {
    const player = playerByKey(playerKey);
    if (!player) return fail(res, 400, '없는 선수예요');
    return moreMatches(res, player, url.searchParams.get('start'), url.searchParams.get('count'));
  }

  const refresh = url.searchParams.get('refresh') === '1';

  if (!refresh) {
    try {
      const cached = await store.getJSON(CACHE_KEY);
      if (cached && cached.serverTime && Date.now() - Date.parse(cached.serverTime) < CACHE_TTL * 1000) {
        return json(res, 200, Object.assign({}, cached, { servedFrom: 'cache' }));
      }
    } catch (e) {}
  }

  /* 타 팀 프로 계정 PUUID 표는 한 요청에 조금씩만 채웁니다(호출 한도 보호). */
  let proIndex;
  try {
    proIndex = await loadProIndex(store, riot);
  } catch (e) {
    proIndex = { byPuuid: {}, byRiotId: {}, resolved: 0, total: 0, missing: [] };
  }

  const collected = {};
  const summaries = riot.summaryCache(store);
  /* 지금 쓰는 계정 5개의 PUUID 는 MGET 1회로 읽고, 없는 것만 조회합니다. */
  const puuidMap = await accountsLib.resolvePuuids(PLAYERS.map(function (p) { return activeAccount(p); }));
  const players = await Promise.all(PLAYERS.map(function (p) {
    const acct = activeAccount(p) || {};
    return snapshotWithPuuid(p, { summaries: summaries, collected: collected, live: '' }, puuidMap[acct.riotId]);
  }));

  const bad = players.filter(function (p) { return p.status !== 'ok'; });
  const rateLimited = players.filter(function (p) { return p.status === 'rate_limited'; });
  let status = 'live';
  let message = '';
  if (rateLimited.length) {
    status = 'rate_limited';
    message = 'Riot API 호출 한도를 잠깐 넘었어요. 잠시 뒤에 다시 확인합니다.';
  } else if (bad.length === players.length) {
    status = 'error';
    message = 'Riot API 응답을 받지 못했어요. 잠시 뒤 다시 시도합니다.';
  } else if (bad.length) {
    status = 'partial';
    message = '일부 선수 전적을 받지 못했어요.';
  }

  const dkByPuuid = await accountsLib.dkMap();
  const dkPlayers = {};
  Object.keys(dkByPuuid).forEach(function (puuid) {
    const p = PLAYERS.filter(function (x) { return x.key === dkByPuuid[puuid]; })[0];
    if (p) dkPlayers[puuid] = p;
  });
  const extra = enrich(players, collected, proIndex, dkPlayers);

  /* 판 상세의 DK 배지에 쓸 PUUID 표를 함께 남깁니다(요청마다 24계정을 다시 묶지 않게).
   * 부계정 PUUID 까지 들어 있어야 부계정으로 띄운 판에서도 DK 배지가 뜨는니다. */
  if (Object.keys(dkByPuuid).length) {
    try { await store.setJSON('dk:riot:dkmap:' + accountsLib.KEY_FP, dkByPuuid, accountsLib.PUUID_TTL); } catch (e) {}
  }

  /* 화면에 그릴 계정 정보 — 지금 쓰는 계정(acct)과 전체 계정 목록(accounts). */
  players.forEach(function (p) {
    const src = PLAYERS.filter(function (x) { return x.key === p.key; })[0];
    p.acct = acctOf(src);
    p.accounts = accountsLib.accountsPayload(src, p.liveGame ? p.acct.riotId : '');
    p.acctTotal = p.accounts.length;
    if (p.matches && p.matches.length) {
      p.matches = p.matches.map(function (m) { return Object.assign({}, m, { acct: p.acct }); });
    }
  });

  const result = {
    ok: status !== 'error',
    source: 'riot',
    status: status,
    message: message,
    fetchedAt: new Date().toISOString(),
    serverTime: new Date().toISOString(),
    players: players,
    liveGames: extra.liveGames,
    matchups: extra.matchups,
    proIndex: { resolved: proIndex.resolved, total: proIndex.total }
  };

  if (status === 'live' || status === 'partial') {
    try { await store.setJSON(CACHE_KEY, result, CACHE_TTL); } catch (e) {}
  }
  return json(res, 200, Object.assign({ servedFrom: 'live' }, result));
};
