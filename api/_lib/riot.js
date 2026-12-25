/* Riot API 클라이언트 (Account-V1 · Summoner-V4 · League-V4 · Spectator-V5 · Match-V5)
 * RIOT_API_KEY 가 없으면 아무 호출도 하지 않습니다.
 *
 * v3.27.0 — 부계정(KR·NA·EUW)까지 확인하도록 지역(region)을 받습니다.
 *   Riot 은 엔드포인트마다 지역이 다릅니다.
 *     - Account-V1  : 라우팅 지역(asia / americas / europe)
 *     - Match-V5    : 라우팅 지역(asia / americas / europe)
 *     - Summoner·League·Spectator : 플랫폼(kr / na1 / euw1)
 *   region 은 players.js 의 계정에 적힌 'KR' | 'NA' | 'EUW' 이고, 없으면 KR 입니다.
 *   (예전 호출부는 region 을 주지 않아도 그대로 KR 로 동작합니다.)
 */

const { fetchJson, kst } = require('./http');
const { PLAYERS, POS_KO, TIER_KO, splitRiotId, byKey, activeAccount } = require('./players');
const arena = require('./arena');   /* v3.67.49 — 🏟️ 아레나 증강·팀 표 (추가 Riot 호출 0회) */

const PLATFORMS = {
  KR: process.env.RIOT_KR_BASE || 'https://kr.api.riotgames.com',
  NA: process.env.RIOT_NA_BASE || 'https://na1.api.riotgames.com',
  EUW: process.env.RIOT_EUW_BASE || 'https://euw1.api.riotgames.com'
};
const ROUTES = {
  KR: process.env.RIOT_ASIA_BASE || 'https://asia.api.riotgames.com',
  NA: process.env.RIOT_AMERICAS_BASE || 'https://americas.api.riotgames.com',
  EUW: process.env.RIOT_EUROPE_BASE || 'https://europe.api.riotgames.com'
};
const RANKED_SOLO_QUEUE = '420';
/* v3.67.48 — 전적 행에 붙는 모드 키(화면 siModeOf·배지용 · api/_lib/ingame.js QUEUES 와 같은 표). */
const QUEUE_KEY = {
  400: 'normal', 420: 'solo', 430: 'normal', 440: 'flex', 450: 'aram', 2400: 'aram',
  490: 'normal', 700: 'clash', 720: 'clash', 900: 'urf', 1020: 'ofa',
  1700: 'arena', 1710: 'arena', 1740: 'arena', 1750: 'arena', 0: 'custom'
};
const MATCH_TTL = 21600; /* 6시간 · 끝난 경기 상세는 다시 받지 않음 */

function normRegion(region) {
  const r = String(region || 'KR').toUpperCase();
  return PLATFORMS[r] ? r : 'KR';
}
function platformBase(region) { return PLATFORMS[normRegion(region)]; }
function routeBase(region) { return ROUTES[normRegion(region)]; }

function hasKey() {
  return !!process.env.RIOT_API_KEY;
}

async function riotGet(base, path, timeout) {
  if (!hasKey()) {
    const err = new Error('RIOT_API_KEY 가 설정되지 않았어요');
    err.status = 401;
    throw err;
  }
  return fetchJson(base + path, {
    timeout: timeout || 9000,
    label: 'riot ' + path.split('?')[0],
    headers: { 'X-Riot-Token': process.env.RIOT_API_KEY, Accept: 'application/json' }
  });
}

function enc(value) {
  return encodeURIComponent(value);
}

async function accountPuuid(riotId, region) {
  const id = splitRiotId(riotId);
  const data = await riotGet(routeBase(region), '/riot/account/v1/accounts/by-riot-id/' + enc(id.gameName) + '/' + enc(id.tagLine));
  return data.puuid;
}

/* PUUID → Riot ID (인게임 참가자 닉네임 확인용) */
async function accountByPuuid(puuid, region) {
  return riotGet(routeBase(region), '/riot/account/v1/accounts/by-puuid/' + enc(puuid));
}

async function summoner(puuid, region) {
  return riotGet(platformBase(region), '/lol/summoner/v4/summoners/by-puuid/' + enc(puuid));
}

async function leagueEntries(puuid, region) {
  return riotGet(platformBase(region), '/lol/league/v4/entries/by-puuid/' + enc(puuid));
}

async function spectator(puuid, region) {
  try {
    return await riotGet(platformBase(region), '/lol/spectator/v5/active-games/by-summoner/' + enc(puuid));
  } catch (e) {
    if (e.status === 404) return null; /* 인게임 아님 */
    throw e;
  }
}

/* opts 를 주면 기간·큐를 바꿔 조회합니다(지난 알림 복구용).
 *   opts.queueId   : '420' 처럼 큐를 지정, '' 이면 모든 큐(칼바람·자랭 등)
 *   opts.startTime / opts.endTime : epoch 초 (경기 종료 시각 기준)
 *   opts.region    : 'KR' | 'NA' | 'EUW' (없으면 KR) */
async function matchIds(puuid, count, start, opts) {
  const o = opts || {};
  const queue = o.queueId == null ? RANKED_SOLO_QUEUE : String(o.queueId);
  const params = [];
  if (queue) params.push('queue=' + enc(queue));
  params.push('start=' + Math.max(0, Number(start) || 0));
  params.push('count=' + (count || 5));
  if (o.startTime) params.push('startTime=' + Math.floor(Number(o.startTime)));
  if (o.endTime) params.push('endTime=' + Math.floor(Number(o.endTime)));
  const data = await riotGet(routeBase(o.region),
    '/lol/match/v5/matches/by-puuid/' + enc(puuid) + '/ids?' + params.join('&'));
  return Array.isArray(data) ? data : [];
}

async function matchDetail(matchId, region) {
  return riotGet(routeBase(region), '/lol/match/v5/matches/' + enc(matchId));
}

function tierLabel(entry) {
  if (!entry) return '언랭크';
  const tier = TIER_KO[String(entry.tier || '').toUpperCase()] || entry.tier || '';
  const rank = entry.rank && ['MASTER', 'GRANDMASTER', 'CHALLENGER'].indexOf(String(entry.tier).toUpperCase()) === -1
    ? ' ' + entry.rank
    : '';
  return (tier + rank).trim() || '언랭크';
}

function recordLabel(wins, losses) {
  const total = (wins || 0) + (losses || 0);
  const rate = total ? Math.round((wins / total) * 100) : 0;
  return (wins || 0) + '승 ' + (losses || 0) + '패 · 승률 ' + rate + '%';
}

function soloEntry(entries) {
  if (!Array.isArray(entries)) return null;
  return entries.filter(function (e) { return e.queueType === 'RANKED_SOLO_5x5'; })[0] || null;
}

function duration(seconds) {
  let s = Number(seconds) || 0;
  if (s > 100000) s = Math.round(s / 1000); /* 아주 옛 경기는 ms 단위 */
  const m = Math.floor(s / 60);
  const r = s % 60;
  return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
}

/* Match-V5 응답 → 공용 '참가자 요약' (한 판을 DK 5인이 같이 봐도 조회는 한 번)
 *  - 내전·듀오·프로 매치업 판정에 필요한 참가자 정보를 모두 담습니다. */
function summarizeMatch(match) {
  const info = match && match.info;
  if (!info || !Array.isArray(info.participants)) return null;
  const endMs = info.gameEndTimestamp || info.gameCreation || 0;
  /* v3.67.49 — 🏟️ 아레나(CHERRY) 판이면 이미 받은 응답의 아레나 필드도 요약에 남깁니다.
   *  playerSubteamId · subteamPlacement · champLevel · item0~6 · playerAugment1~6 은
   *  Match-V5 참가자에 이미 들어 있어 추가 Riot 호출이 없습니다. (다른 모드 요약은 그대로 두어 캐시를 가볍게 유지) */
  const isArena = arena.isArenaQueue(info.queueId, info.gameMode);
  const out = {
    matchId: (match.metadata && match.metadata.matchId) || String(info.gameId || ''),
    at: endMs,
    queueId: info.queueId || 0,
    gameDuration: info.gameDuration || 0,
    participants: info.participants.map(function (p) {
      const row = {
        puuid: p.puuid || '',
        gameName: p.riotIdGameName || p.summonerName || '',
        tagLine: p.riotIdTagline || '',
        teamId: Number(p.teamId) || 0,
        championId: Number(p.championId) || 0,
        championName: p.championName || '',
        teamPosition: p.teamPosition || p.individualPosition || '',
        kills: p.kills || 0,
        deaths: p.deaths || 0,
        assists: p.assists || 0,
        win: !!p.win
      };
      if (isArena) {
        row.subteam = Number(p.playerSubteamId) || 0;
        row.placement = Number(p.subteamPlacement || p.placement) || 0;
        row.level = Number(p.champLevel) || 0;
        row.items = [p.item0, p.item1, p.item2, p.item3, p.item4, p.item5].map(function (v) { return Number(v) || 0; });
        row.trinket = Number(p.item6) || 0;
        row.augmentIds = [p.playerAugment1, p.playerAugment2, p.playerAugment3, p.playerAugment4, p.playerAugment5, p.playerAugment6]
          .map(function (v) { return Number(v) || 0; })
          .filter(function (v) { return v > 0; });
      }
      return row;
    })
  };
  if (isArena) out.arena = true;
  return out;
}

/* 참가자 요약 → 한 선수의 전적 행 */
function rowFromSummary(summary, puuid) {
  if (!summary || !Array.isArray(summary.participants)) return null;
  const me = summary.participants.filter(function (p) { return p.puuid === puuid; })[0];
  if (!me) return null;
  const when = kst(new Date(summary.at || 0).toISOString());
  const qId = Number(summary.queueId) || 0;
  const isArena = QUEUE_KEY[qId] === 'arena' || summary.arena === true;
  const row = {
    matchId: summary.matchId,
    queueId: qId,
    queueKey: QUEUE_KEY[qId] || '',
    d: when ? when.shortDate : '',
    t: when ? when.time : '',
    ts: summary.at || 0,
    champ: me.championName || '',
    champId: Number(me.championId) || 0,
    role: isArena ? '' : (POS_KO[me.teamPosition] || ''),
    roleKey: isArena ? '' : (me.teamPosition || ''),
    win: !!me.win,
    kda: me.kills + '/' + me.deaths + '/' + me.assists,
    dur: duration(summary.gameDuration),
    perfect: me.deaths === 0 && me.kills > 0
  };
  if (isArena) {
    /* v3.67.49 — 목록 카드용: 등수·팀·증강·아이템·레벨·길이(초) */
    row.mode = 'arena';
    row.queueKey = 'arena';
    row.placement = Number(me.placement) || 0;
    row.subteam = Number(me.subteam) || 0;
    row.level = Number(me.level) || 0;
    row.augments = arena.augmentsFromIds(me.augmentIds || []);
    row.items = Array.isArray(me.items) ? me.items.slice(0, 6) : [];
    row.trinket = Number(me.trinket) || 0;
    row.durationSec = Number(summary.gameDuration) || 0;
  }
  return row;
}

/* Match-V5 응답 → 앱의 전적 행 모양 (한 판만 볼 때 쓰는 예전 경로 · /api/check 등) */
function mapMatch(match, puuid) {
  return rowFromSummary(summarizeMatch(match), puuid);
}

/* 끝난 경기 상세를 한 번만 받아 공용 캐시에 두는 도우미
 *  ttl 을 주면 그만큼 길게 둡니다(솔로랭크 '더 보기'는 끝난 판이라 30일). */
function summaryCache(store, ttl, version) {
  const life = Number(ttl) || MATCH_TTL;
  /* v3.67.49 — version 을 주면 캐시 키에 접미사가 붙습니다(예: v2 → dk:riot:mv5:v2:{id}).
   *  아레나 요약에 증강·등수 같은 새 필드가 늘었는데 예전 요약이 남아 있으면 갱신되지 않으므로,
   *  아레나 목록만 v2 키로 옮겨 기존 캐시(솔랭·칼바람)는 그대로 둡니다. */
  const prefix = version ? ('dk:riot:mv5:v' + version + ':') : 'dk:riot:mv5:';
  return {
    get: function (id) { return store.getJSON(prefix + id); },
    set: function (id, summary) { return store.setJSON(prefix + id, summary, life); }
  };
}

/* 한 계정: 계정 → 티어 → 인게임 → 최근 경기
 *  opts.riotId / opts.region : 확인할 계정 (없으면 선수의 지금 쓰는 계정)
 *  opts.account              : players.js 의 계정 객체를 바로 넘겨도 됩니다
 *  opts.summaries : { get(id), set(id, summary) }  — 같은 판을 두 번 받지 않는 공용 캐시
 *  opts.collected : {}  — 이번 응답에서 확인한 참가자 요약을 모아 둡니다(매치업 판정용)
 *  opts.spectate  : 이미 확인한 Spectator-V5 응답(null 이면 인게임 아님) — 넘기면 다시 부르지 않습니다.
 *                   /api/solo 가 5인의 KR 계정을 먼저 확인하며 같은 호출을 두 번 하지 않으려고 씁니다.
 *  opts.live      : ''  — 인게임 원본을 out.liveRaw 에 담아 둡니다(응답 전에 지웁니다)
 *  opts.skipMatches : true — 최근 경기 목록을 받지 않습니다(v3.40.0 · 여러 계정 통합 목록을 따로 만들 때)
 */
async function playerSnapshot(player, options) {
  const opts = options || {};
  const acct = opts.account || (opts.riotId
    ? { riotId: opts.riotId, region: opts.region || 'KR', role: 'main' }
    : activeAccount(player)) || { riotId: player.riotId, region: 'KR', role: 'main' };
  const region = normRegion(acct.region || opts.region);
  const out = {
    key: player.key,
    nameKo: player.nameKo,
    riotId: acct.riotId,
    acct: { role: acct.role === 'alt' ? 'alt' : 'main', riotId: acct.riotId },
    status: 'ok',
    tier: null,
    lp: null,
    record: null,
    wins: null,
    losses: null,
    inGame: false,
    inGameChamp: '',
    matches: []
  };
  try {
    const puuid = opts.puuid || await accountPuuid(acct.riotId, region);
    out.puuid = puuid;

    const prefetched = Object.prototype.hasOwnProperty.call(opts, 'spectate');
    const [entries, live] = await Promise.all([
      leagueEntries(puuid, region).catch(function (e) { return e; }),
      prefetched
        ? Promise.resolve(opts.spectate)
        : spectator(puuid, region).catch(function (e) { return e; })
    ]);

    if (Array.isArray(entries)) {
      const entry = soloEntry(entries);
      if (entry) {
        out.tier = tierLabel(entry);
        out.tierKey = String(entry.tier || '').toUpperCase();
        out.tierRank = entry.rank || '';
        out.lp = (entry.leaguePoints || 0) + ' LP';
        out.lpValue = entry.leaguePoints || 0;
        out.wins = entry.wins || 0;
        out.losses = entry.losses || 0;
        out.record = recordLabel(entry.wins, entry.losses);
        out.hotStreak = !!entry.hotStreak;
      } else {
        out.tier = '언랭크';
        out.tierKey = '';
        out.tierRank = '';
        out.lp = '-';
        out.lpValue = null;
      }
    } else {
      out.status = 'partial';
      out.leagueError = entries && entries.message ? entries.message : 'tier_error';
    }

    if (live && Array.isArray(live.participants)) {
      out.inGame = true;
      out.liveRaw = live;
      const meLive = live.participants.filter(function (p) { return p.puuid === puuid; })[0];
      if (meLive && meLive.championId) out.inGameChampId = meLive.championId;
      if (Number(live.gameStartTime)) out.gameStartTime = Number(live.gameStartTime);
    }

    if (opts.skipMatches) return out;   /* v3.40.0 — 계정 통합 목록(multiacct)이 따로 최근 경기를 모읍니다 */
    const ids = await matchIds(puuid, opts.count || 5, 0, { region: region });
    out.matchIds = ids;
    const cache = opts.summaries || null;
    const collected = opts.collected || null;
    const rows = await Promise.all(ids.map(async function (id) {
      let summary = null;
      if (cache) {
        try { summary = await cache.get(id); } catch (e) { summary = null; }
      }
      if (!summary) {
        const detail = await matchDetail(id, region).catch(function () { return null; });
        summary = detail ? summarizeMatch(detail) : null;
        if (summary && cache) { try { await cache.set(id, summary); } catch (e) {} }
      }
      if (summary && collected) collected[id] = summary;
      return summary ? rowFromSummary(summary, puuid) : null;
    }));
    out.matches = rows.filter(Boolean);
    if (!out.matches.length && ids.length) out.status = 'partial';
  } catch (e) {
    out.status = e.status === 429 ? 'rate_limited' : (e.status === 404 ? 'not_found' : 'error');
    out.error = e.body || e.message;
  }
  return out;
}

module.exports = {
  hasKey, accountPuuid, accountByPuuid, summoner, leagueEntries, spectator, matchIds, matchDetail,
  playerSnapshot, mapMatch, summarizeMatch, rowFromSummary, summaryCache, QUEUE_KEY,
  tierLabel, recordLabel, PLAYERS, byKey, normRegion, platformBase, routeBase
};
