/* GET /api/solo — 5인 솔로랭크(티어·LP·시즌 전적·인게임·최근 경기·내전/프로 매치업)
 * RIOT_API_KEY 가 있으면 Riot API 실시간, 없으면 data.js 스냅샷을 그대로 돌려줍니다.
 *
 * 2026-11-27 추가
 *  - liveGames : Spectator-V5 로 확인한 '지금 게임 중' 상세(양 팀 챔피언·스펠·같은 판 프로)
 *  - matchups  : 최근 경기에서 잡힌 DK 5인끼리(듀오·내전) / 타 팀 프로 선수(with·vs)
 *  - 서버리스 함수를 늘리지 않으려고 /api/solo 응답에 함께 실어 보냅니다(Vercel Hobby 함수 12개 한도).
 */
const { json, fail, kst, readBody } = require('./_lib/http');
const { adminOk, corsHeaders } = require('./_lib/adminauth');
const replay = require('./_lib/replay');
const store = require('./_lib/store');
const riot = require('./_lib/riot');
const snapshot = require('./_lib/snapshot');
const { PLAYERS, activeAccount } = require('./_lib/players');
const accountsLib = require('./_lib/accounts');
const { loadProIndex, proForRiotId } = require('./_lib/pros');
const { buildLiveGame } = require('./_lib/ingame');
const solodetail = require('./_lib/solodetail');
const matchups = require('./_lib/matchups');
const multiacct = require('./_lib/multiacct');
const soloArchive = require('./_lib/soloArchive');
const aramHint = require('./_lib/aramhint');   /* v3.67.42 최근 칼바람 흔적 계정 우선 조회 */

const CACHE_KEY = 'dk:cache:solo';
const CACHE_TTL = 45;      /* 초 · 같은 값을 여러 기기가 동시에 물어도 호출은 한 번 */
const DETAIL_TTL = 2592000; /* 30일 · 끝난 판의 10명 상세는 바뀌지 않음 */
const ROW_TTL = 2592000;    /* 30일 · '더 보기'로 받은 지난 판의 요약 행 */
const MAX_COUNT = 10;       /* 한 번에 최대 10판까지(호출 한도 보호) */
const MAX_START = 500;      /* v3.67.14 — 아카이브(dk:solo:archive)로 500판까지 (전에는 50판에서 멈춤) */
const MAX_MERGED = 10;      /* v3.40.0 · KR 계정 통합 목록의 기본 길이(더 보기로 이어서) */

/* v3.67.39 — ❄️ 칼바람 나락(ARAM) 리플레이 녹화 봇 후보 목록 (GET /api/solo?aram=1)
 *  기본 솔로랭크 응답과 완전히 다른 길이라 기본 경로의 캐시·호출 수는 건드리지 않습니다.
 *  Riot 개인 키 한도(100req/2m)가 솔랭 응답과 이미 빠듯해서, 한 번의 갱신에서 부르는 Riot 호출을
 *  계정 matchId 1개 + 판 상세 1개로 묶습니다(120초 응답 캐시와 합치면 2분에 최대 2회). */
const ARAM_CACHE_KEY = 'dk:cache:solo:aram';
const ARAM_CACHE_TTL = 120;        /* 초 · 응답 캐시 (Riot·Upstash 한도 보호) */
const ARAM_IDS_TTL_ACTIVE = 600;   /* 초 · 최근 칼바람 판이 있던 계정의 matchId 목록 캐시(10분) */
const ARAM_IDS_TTL_IDLE = 600;     /* 초 · v3.67.42 — 칼바람 판이 없던 계정도 10분마다 다시 확인(전 30분) */
const ARAM_QUEUE_ID = 450;         /* Riot Match-V5 queue=450 (칼바람 나락) */
const ARAM_PER_ACCOUNT = 5;        /* 계정별로 조회하는 최근 판 수 */
const ARAM_MAX_MERGED = 10;        /* 선수당 응답에 싣는 최대 판 수 */
const ARAM_MAX_IDS_CALLS = 5;      /* v3.67.42 — 한 번의 갱신에서 새로 조회하는 계정 matchId 수(15개 KR 계정을 3회에 한 바퀴) */
const ARAM_MAX_NEW = 3;            /* v3.67.42 — 한 번의 갱신에서 새로 받는 판 상세 수(최대 5+3=8req / 2분) */
const ARAM_HINT_NOTE_KEY = 'dk:notif:recent';   /* v3.67.42 지난 알림함 — 최근 칼바람 알림 힌트 */
const ARAM_HINT_KEY_PREFIX = 'dk:aram:hint:';   /* v3.67.42 check.js 가 남기는 칼바람 인게임 힌트 */
/* v3.67.44 — check.js 가 인게임(Spectator-V5)에서 잡은 칼바람 기록. Riot Match-V5 는 증강 칼바람(2400) 상세를
 *  403 으로 막아(의도된 비공개) 끝나면 경기 번호를 다시 찾을 수 없어, 이 기록으로 2400 종료 판을 합칩니다. */
const ARAM_LIVE_LOG_KEY = 'dk:aram:live_log';
const ARAM_MAYHEM_QUEUE_ID = 2400;   /* 무작위 총력전: 아수라장(증강 칼바람) */
/* v3.67.48 — 🏟️ 아레나(1700/1710/1740/1750 · CHERRY). check.js 가 인게임에서 기록한
 *  dk:arena:live_log 를 합칩니다(Upstash 읽기 1회 · 판 상세는 캐시에 없을 때만 요청당 최대 2판). */
const ARENA_CACHE_KEY = 'dk:cache:solo:arena:v2';   /* v3.67.49 — 아레나 v2(등수·팀·증강·아이템) 응답 */
const ARENA_SUMMARY_VER = 2;   /* v3.67.49 — 요약 캐시 키 dk:riot:mv5:v2:{id} (예전 요약은 증강·등수가 비어 있음) */
const ARENA_CACHE_TTL = 120;
const ARENA_LIVE_LOG_KEY = 'dk:arena:live_log';
const ARENA_MAX_NEW = 2;

/* PUUID 는 Riot 키(앱)마다 다르게 암호화되어 발급됩니다 — 계정(Riot ID) 단위 캐시 키를 쓰고
 * (api/_lib/accounts.js), 키를 바꾸면 새로 조회합니다. 선수 5인의 KR 계정 15개는 MGET 한 번으로 읽습니다. */

/* ---------------------------------------------------------------------------
 *  지금 인게임인 계정 찾기 (2026-12-06)
 *
 *  문제: 쇼메이커가 active 계정(MIDKING#asd)이 아니라 DK ShowMaker#KR1 로 뛰고 있으면
 *        /api/solo 가 spectator 를 active 계정만 봐서 inGame:false · liveGames:[] 로 내려줬고,
 *        홈의 인게임 배지·인게임 레이더 카드·최신 전적이 모두 사라졌습니다.
 *  해결: 선수의 KR 계정들(쇼메이커 3개 등 5인 15개)의 Spectator 를 먼저 확인해
 *        실제로 인게임(gameId 가 있는 응답)인 계정이 있으면 그 계정으로 티어·전적·인게임을 그립니다.
 *        아무 계정도 인게임이 아니면 예전처럼 active 계정을 그대로 써서 동작·쿼터를 바꾸지 않습니다.
 *
 *  호출 한도(Riot 개인 키 20req/1s · 100req/2m):
 *   - PUUID 는 MGET 1회(없는 계정만 3개씩 조회)
 *   - Spectator 는 4개씩 병렬(1초 20회 한도 안) · 결과는 아래 snapshot 에 그대로 넘겨 다시 부르지 않습니다
 *   - 429 가 온 계정은 이번 응답에서 빠지고, 다른 계정 판정에는 영향을 주지 않습니다
 * ------------------------------------------------------------------------- */
const SPECTATE_CONCURRENCY = 4;

function krAccountsOf(player) {
  return (player.accounts || []).filter(function (a) { return (a.region || 'KR') === 'KR'; });
}

/* players 의 KR 계정을 확인해 { byKey: {key: {account, puuid, game}}, spectate: {riotId: game|null} } 를 돌려줍니다.
 *   byKey    — 인게임으로 확인된 계정만(선수마다 1개 · 계정 목록 순서상 첫 번째 인게임 계정)
 *   spectate — 계정별 Spectator 응답(인게임 아님은 null · 오류난 계정은 키 없음 → snapshot 이 다시 시도) */
async function detectPlaying(players, puuidMap) {
  const rows = [];
  (players || []).forEach(function (p) {
    krAccountsOf(p).forEach(function (a) { rows.push({ player: p, account: a }); });
  });
  const byKey = {};
  const spectate = {};
  for (let i = 0; i < rows.length; i += SPECTATE_CONCURRENCY) {
    const chunk = rows.slice(i, i + SPECTATE_CONCURRENCY);
    const found = await Promise.all(chunk.map(async function (row) {
      let puuid = puuidMap[row.account.riotId] || null;
      if (!puuid) {
        try { puuid = await accountsLib.puuidFor(row.account); } catch (e) { puuid = null; }
      }
      if (!puuid) return { row: row, puuid: null, game: null, error: 'no_puuid' };
      try {
        return { row: row, puuid: puuid, game: await riot.spectator(puuid, row.account.region || 'KR') };
      } catch (e) {
        return { row: row, puuid: puuid, game: null, error: e && e.status === 429 ? 'rate_limited' : 'error' };
      }
    }));
    found.forEach(function (r) {
      if (!r.error) spectate[r.row.account.riotId] = r.game || null;
      const game = r.game;
      if (!game || !game.gameId) return;
      const key = r.row.player.key;
      if (!byKey[key]) byKey[key] = { account: r.row.account, puuid: r.puuid, game: game };
    });
  }
  return { byKey: byKey, spectate: spectate };
}

/* 키 교체 직후처럼 캐시된 PUUID 가 거절되면('Exception decrypting') 한 번만 새로 받아 재시도 */
function puuidRejected(snap) {
  const text = String((snap && (snap.error || '')) + ' ' + (snap && snap.leagueError));
  return /decrypting|invalid puuid|Invalid UUID/i.test(text);
}

async function snapshotWithPuuid(player, opts, puuidHit, account) {
  const options = Object.assign({}, opts, { count: 5 });
  const acct = account || activeAccount(player) || { riotId: player.riotId, region: 'KR', role: 'main' };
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

/* 계정 표시 — 이 판을 뛴 계정(role·riotId). 화면의 '부계정 · Smash#KR2' 배지가 씁니다. */
function acctOf(account) {
  const a = account || { role: 'main', riotId: '' };
  return { role: a.role === 'alt' ? 'alt' : 'main', riotId: a.riotId || '' };
}

/* GET /api/solo?player=doran&start=5&count=5 — '더 보기 (+5판)'
 *  v3.40.0 — 계정 하나가 아니라 선수의 KR 랭크 계정 전체를 시간순으로 합친 목록에서 이어 줍니다.
 *  (start/count 는 통합 목록의 위치 · 계정별 후보는 start+count 만큼 받아 옵니다)
 *  v3.67.14 — Riot 목록이 못 미치는 깊이는 dk:solo:archive:{player} 에서 이어 줍니다(최대 500판). */
async function moreMatches(res, player, startParam, countParam) {
  const start = Math.min(MAX_START, Math.max(0, Number(startParam) || 0));
  const count = Math.min(MAX_COUNT, Math.max(1, Number(countParam) || 5));
  const need = start + count;
  try {
    const kr = krAccountsOf(player);
    let puuidMap = {};
    try { puuidMap = await accountsLib.resolvePuuids(kr); } catch (e) { puuidMap = {}; }
    const summaries = riot.summaryCache(store, ROW_TTL);
    const out = await multiacct.collect(player, {
      depth: Math.min(multiacct.MAX_DEPTH, need),
      puuidMap: puuidMap,
      summaries: summaries,
      maxNew: 12
    });
    let page = out.rows.slice(start, start + count);
    let hasMore = out.hasMore;
    let fromArchive = false;
    /* v3.67.14 — Riot 목록(계정별 30판)이 이 위치까지 못 미치면 아카이브에서 이어 줍니다.
     *  1~2페이지(평소 조회)는 out.rows 가 넉넉해서 여기를 지나지 않습니다 — Redis 읽기 0회.
     *  깊은 페이지에서만 ZREVRANGE 1 + HMGET 1 로 한 장을 채웁니다. */
    if (out.rows.length < need) {
      try {
        const merged = await soloArchive.mergePage(player.key, out.rows, start, count);
        if (merged.page.length) {
          page = merged.page;
          hasMore = merged.hasMore;
          fromArchive = true;
        } else if (out.hasMore) {
          /* 아카이브가 아직 얇을 때(시딩 전·배포 직후) — Riot 에서 한 번만 더 깊게(계정별 60판까지)
           * 받아 봅니다. 이때 새로 받는 판 상세는 6판까지로 막아 Riot 한도를 지킵니다. */
          const deep = await multiacct.collect(player, {
            depth: Math.min(60, need),
            maxDepth: 60,
            puuidMap: puuidMap,
            summaries: summaries,
            maxNew: 6
          });
          page = deep.rows.slice(start, start + count);
          hasMore = deep.hasMore;
        }
      } catch (e) { /* 아카이브를 못 읽어도 Riot 목록은 그대로 돌려줍니다 */ }
    }
    const counts = {};
    page.forEach(function (m) { if (m.acct && m.acct.riotId) counts[m.acct.riotId] = (counts[m.acct.riotId] || 0) + 1; });
    const acctTag = acctOf(activeAccount(player) || { riotId: player.riotId, region: 'KR' });
    /* v3.67.13 — 이 페이지에 담긴 판의 '📺 리플레이' 색인도 함께 내려 줍니다.
     *  메인 /api/solo 의 replays 는 각 선수 최근 10판만 담아서, 11번째 이후 판은
     *  화면에 리플레이 버튼이 뜨지 않았습니다. 이 페이지 판들만 HMGET 1회로 조회합니다. */
    let pageReplays = {};
    try {
      pageReplays = await replay.mapFor(page.map(function (m) { return m.matchId; }));
    } catch (e) { pageReplays = {}; }
    return json(res, 200, {
      ok: true,
      source: 'riot',
      player: player.key,
      acct: acctTag,
      start: start,
      count: count,
      matches: page,
      replays: pageReplays,
      accounts: out.accounts.map(function (a) { return Object.assign({}, a, { count: counts[a.riotId] || 0 }); }),
      hasMore: hasMore,
      fromArchive: fromArchive,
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
      replays: {},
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
  /* v3.67.49 — 예전 아레나 상세 캐시에는 증강·itemSlots 가 없고 role 이 'INVALID' 입니다. 한 번만 다시 받습니다. */
  if (detail && detail.arena && detail.v !== 2) { detail = null; fromCache = false; }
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
      acct: acctOf(activeAccount(src) || { riotId: sp.riotId, role: 'main' }),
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
    matchups: {},
    replays: {}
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

/* ---------- v3.65.0 · 📺 솔랭 리플레이(유튜브) 색인 ----------
 *  수아 님 PC 의 녹화 봇이 올린 영상만 여기에 남습니다. 화면은 이 색인에 있는 판에만
 *  '📺 리플레이' 칩을 그립니다(영상 없는 판은 아무것도 안 뜸). 규칙은 api/_lib/replay.js 머리말.
 *   GET  ?replays=1  → 전체 색인(봇이 '이미 올린 판'을 걸러낼 때 · 수백 건이어도 수십 KB)
 *   POST {action:'replay', matchId, videoId, player, champion, title}  → 관리자 PIN 필요
 *  Vercel Hobby 함수 12개 한도 때문에 새 함수를 만들지 않고 /api/solo 에 얹었습니다. */
async function replaysIndex(res) {
  try {
    const all = await replay.all();
    return json(res, 200, {
      ok: true, source: 'index', count: Object.keys(all).length,
      replays: all, fetchedAt: new Date().toISOString()
    });
  } catch (e) {
    return json(res, 200, { ok: false, source: 'index', count: 0, replays: {}, error: '리플레이 색인을 읽지 못했어요.' });
  }
}

/* ---------- v3.67.39 · ❄️ 칼바람 나락(ARAM) 최근 경기 목록 (GET /api/solo?aram=1) ----------
 *  집 PC 녹화 봇이 솔랭과 함께 칼바람 나락 리플레이 후보를 고를 때 씁니다.
 *    - 5인의 KR 계정(15개)마다 Riot Match-V5 /ids?queue=450 로 최근 경기 ID 를 받고(계정별 10분 캐시),
 *      판 요약은 솔랭과 같은 30일 캐시(dk:riot:mv5:{matchId})를 먼저 읽습니다.
 *    - v3.67.42 — 한 번의 갱신에서 계정 matchId 5회 + 판 상세 3회(최대 8회)로 넓히고,
 *      칼바람 흔적이 있는 계정(check.js 인게임 감지 · 지난 알림함 · 기존 aram ids)을
 *      먼저 조회합니다. 120초 응답 캐시와 합치면 최대 4req/분 = 8req/2m 입니다
 *      (check.js 약 18req/분과 합쳐도 Riot 개인 키 100req/2m 의 절반 아래).
 *      (15개 KR 계정을 5개씩 돌아 최대 6분이면 전부 한 바퀴 · 새 판 상세는 최신 gameId 순으로 먼저 받습니다.)
 *    - 응답 모양: { ok:true, source:'riot', queueId:450, queueKey:'aram', players:[{ key, nameKo, riotId, acct,
 *                  matches:[{ matchId, d, t, ts, champ, champId, role, roleKey, win, kda, dur, perfect,
 *                              acct, region, queueId:450, queueKey:'aram', mode:'aram' }] }] }
 *  기본 GET /api/solo(솔로랭크)의 응답·캐시·Riot 호출 수에는 관여하지 않습니다. */
/* check.js dk:arena:live_log 종료 항목 → /api/solo?arena=1 의 한 행.
 *  Match-V5 요약이 있으면 승패·KDA·길이까지, 없으면(상세 비공개·미수집) 인게임 기록만 아는 '종료' 행. */
function arenaLiveRow(e, summary, puuid) {
  if (!e || !e.matchId) return null;
  const qId = Number(e.queueId) || 1750;
  const region = String(e.region || 'KR').toUpperCase();
  let row = null;
  if (summary && summary.participants && puuid) row = riot.rowFromSummary(summary, puuid);
  if (row) {
    row.acct = { role: e.role === 'alt' ? 'alt' : 'main', riotId: String(e.riotId || ''), region: region };
    row.region = region;
    row.queueId = Number(summary.queueId) || qId;
    row.queueKey = 'arena';
    row.mode = 'arena';
    return row;
  }
  const endMs = Number(e.endTs) || 0;
  if (!endMs) return null;
  const startMs = Number(e.startTs) || endMs;
  const durSec = Number(e.durationSec) || Math.max(0, Math.round((endMs - startMs) / 1000));
  const when = kst(new Date(endMs).toISOString());
  return {
    matchId: String(e.matchId),
    gameId: Number(e.gameId) || aramGameNum(e.matchId),
    d: when ? when.shortDate : '',
    t: when ? when.time : '',
    ts: endMs,
    champ: String(e.championName || ''),
    champId: Number(e.championId) || 0,
    role: '',
    roleKey: '',
    win: null,
    kda: '',
    dur: durSec > 0 ? aramDurText(durSec) : '',
    perfect: false,
    acct: { role: e.role === 'alt' ? 'alt' : 'main', riotId: String(e.riotId || ''), region: region },
    region: region,
    queueId: qId,
    queueKey: 'arena',
    mode: 'arena',
    source: 'ingame',
    placement: 0,
    subteam: 0,
    level: 0,
    augments: [],
    items: [],
    trinket: 0,
    durationSec: durSec,
    startTs: startMs,
    endTs: endMs
  };
}

function arenaPuuidFor(summary, riotId) {
  if (!summary || !Array.isArray(summary.participants)) return '';
  const raw = String(riotId || '');
  const i = raw.lastIndexOf('#');
  const name = i > 0 ? raw.slice(0, i) : raw;
  const tag = i > 0 ? raw.slice(i + 1) : '';
  for (let k = 0; k < summary.participants.length; k++) {
    const p = summary.participants[k];
    if (p.gameName === name && String(p.tagLine || '').toLowerCase() === tag.toLowerCase()) return p.puuid;
  }
  return '';
}

async function arenaList(res, refresh) {
  if (!riot.hasKey()) {
    return json(res, 200, {
      ok: false, source: 'snapshot', status: 'no_key', queueKey: 'arena',
      players: [], fetchedAt: new Date().toISOString(), serverTime: new Date().toISOString(),
      message: 'RIOT_API_KEY 가 없어서 아레나 경기를 불러올 수 없어요.'
    });
  }
  if (!refresh) {
    try {
      const cached = await store.getJSON(ARENA_CACHE_KEY);
      if (cached && cached.serverTime && (Date.now() - Date.parse(cached.serverTime) < ARENA_CACHE_TTL * 1000)) {
        return json(res, 200, Object.assign({}, cached, { servedFrom: 'cache' }));
      }
    } catch (e) {}
  }
  let log = [];
  try { log = await store.getJSON(ARENA_LIVE_LOG_KEY); } catch (e) { log = []; }
  const entries = (Array.isArray(log) ? log : []).filter(function (e) { return e && e.matchId && e.player; });
  const done = entries.filter(function (e) { return Number(e.endTs) > 0; });
  let summaries = [];
  try { summaries = await store.getJSONMany(done.map(function (e) { return 'dk:riot:mv5:v' + ARENA_SUMMARY_VER + ':' + e.matchId; })); } catch (e) { summaries = []; }
  const summaryOf = {};
  const missing = [];
  done.forEach(function (e, i) {
    const hit = summaries[i];
    if (hit && hit.matchId) summaryOf[e.matchId] = hit; else if (missing.indexOf(e) < 0) missing.push(e);
  });
  missing.sort(function (a, b) { return (Number(b.endTs) || 0) - (Number(a.endTs) || 0); });
  const cache = riot.summaryCache(store, ROW_TTL, ARENA_SUMMARY_VER);
  let fetched = 0;
  for (let i = 0; i < missing.length && fetched < ARENA_MAX_NEW; i++) {
    const e = missing[i];
    fetched++;
    try {
      const detail = await riot.matchDetail(e.matchId, String(e.region || 'KR').toUpperCase() === 'NA' ? 'NA' : (String(e.region || 'KR').toUpperCase() === 'EUW' ? 'EUW' : 'KR'));
      const summary = detail ? riot.summarizeMatch(detail) : null;
      if (!summary) continue;
      summaryOf[e.matchId] = summary;
      try { await cache.set(e.matchId, summary); } catch (e2) {}
    } catch (e2) { /* 상세를 못 받으면 인게임 기록 행으로 표시 */ }
  }
  const byPlayer = {};
  done.forEach(function (e) {
    const sum = summaryOf[e.matchId] || null;
    const row = arenaLiveRow(e, sum, arenaPuuidFor(sum, e.riotId));
    if (!row) return;
    if (!byPlayer[e.player]) byPlayer[e.player] = [];
    byPlayer[e.player].push(row);
  });
  const players = PLAYERS.map(function (p) {
    const rows = (byPlayer[p.key] || []).slice();
    rows.sort(function (a, b) {
      if (b.ts !== a.ts) return (b.ts || 0) - (a.ts || 0);
      return String(b.matchId).localeCompare(String(a.matchId));
    });
    return { key: p.key, nameKo: p.nameKo, riotId: p.riotId, acct: acctOf(activeAccount(p) || { riotId: p.riotId, role: 'main' }), matches: rows.slice(0, 10) };
  });
  const out = {
    ok: true,
    source: 'riot',
    status: 'live',
    queueKey: 'arena',
    queueIds: [1750, 1740, 1700, 1710],
    players: players,
    fetchedAt: new Date().toISOString(),
    serverTime: new Date().toISOString()
  };
  try { await store.setJSON(ARENA_CACHE_KEY, out, ARENA_CACHE_TTL); } catch (e) {}
  return json(res, 200, Object.assign({ servedFrom: 'live' }, out));
}

function aramIdsKey(riotId) {
  return 'dk:riot:aram:ids:' + accountsLib.KEY_FP + ':' + String(riotId || '');
}

function aramHitActive(hit) {
  if (!hit || !Array.isArray(hit.ids)) return false;
  /* has 가 없는 예전 형식(초기 배포분)은 ids 가 있을 때 활성 계정으로 봅니다. */
  return hit.has === true || (hit.has == null && hit.ids.length > 0);
}

function aramIdsFresh(hit) {
  if (!hit || !hit.at || !Array.isArray(hit.ids)) return false;
  const age = Date.now() - Date.parse(hit.at);
  if (!(age >= 0)) return false;
  const ttl = aramHitActive(hit) ? ARAM_IDS_TTL_ACTIVE : ARAM_IDS_TTL_IDLE;
  return age < ttl * 1000;
}

function aramGameNum(id) {
  const s = String(id || '');
  const i = s.lastIndexOf('_');
  const n = i > 0 ? Number(s.slice(i + 1)) : 0;
  return isFinite(n) ? n : 0;
}

/* 초 → 'MM:SS' (riot.js 의 duration 과 같은 모양 · 증강 칼바람 인게임 기록용) */
function aramDurText(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
}

/* check.js dk:aram:live_log 항목 → /api/solo?aram=1 의 한 행.
 *  Riot 이 결과(승·패)·KDA 를 공개하지 않으므로 win 은 null, kda 는 빈 값으로 둡니다(앱은 '종료' 로 표시). */
function aramLiveRow(e) {
  const endMs = Number(e && e.endTs) || 0;
  if (!e || !endMs || !e.matchId) return null;
  const startMs = Number(e.startTs) || endMs;
  const durSec = Number(e.durationSec) || Math.max(0, Math.round((endMs - startMs) / 1000));
  const when = kst(new Date(endMs).toISOString());
  const qId = Number(e.queueId) || ARAM_QUEUE_ID;
  const region = String(e.region || 'KR').toUpperCase();
  return {
    matchId: String(e.matchId),
    gameId: Number(e.gameId) || aramGameNum(e.matchId),
    d: when ? when.shortDate : '',
    t: when ? when.time : '',
    ts: endMs,
    champ: String(e.championName || ''),
    champId: Number(e.championId) || 0,
    role: '',
    roleKey: '',
    win: null,                 /* 결과 미공개(증강 칼바람) — 앱은 ?/종료 로 표시 */
    kda: '',
    dur: durSec > 0 ? aramDurText(durSec) : '',
    perfect: false,
    acct: { role: e.role === 'alt' ? 'alt' : 'main', riotId: String(e.riotId || ''), region: region },
    region: region,
    queueId: qId,
    queueKey: 'aram',
    mode: 'aram',
    source: 'ingame',          /* Match-V5 상세가 없는 인게임 기반 행 */
    mayhem: qId === ARAM_MAYHEM_QUEUE_ID,
    durationSec: durSec,
    startTs: startMs,
    endTs: endMs
  };
}

async function aramList(res, refresh) {
  if (!riot.hasKey()) {
    return json(res, 200, {
      ok: false, source: 'snapshot', status: 'no_key', queueId: ARAM_QUEUE_ID, queueKey: 'aram',
      players: [], fetchedAt: new Date().toISOString(), serverTime: new Date().toISOString(),
      message: 'RIOT_API_KEY 가 없어서 칼바람 나락 경기를 불러올 수 없어요.'
    });
  }
  if (!refresh) {
    try {
      const cached = await store.getJSON(ARAM_CACHE_KEY);
      if (cached && cached.serverTime && (Date.now() - Date.parse(cached.serverTime) < ARAM_CACHE_TTL * 1000)) {
        return json(res, 200, Object.assign({}, cached, { servedFrom: 'cache' }));
      }
    } catch (e) {}
  }

  const krRows = [];
  PLAYERS.forEach(function (p) {
    krAccountsOf(p).forEach(function (a) { krRows.push({ playerKey: p.key, account: a }); });
  });
  let puuidMap = {};
  try { puuidMap = await accountsLib.resolvePuuids(krRows.map(function (r) { return r.account; })); } catch (e) { puuidMap = {}; }
  /* v3.67.42 — 계정별 aram ids 캐시와 함께 칼바람 힌트(check.js 인게임 힌트 · 지난 알림함 최근 칼바람 알림)를
   * MGET 한 번으로 읽습니다(Upstash 명령 추가 없음 · dk:cache:solo 는 솔로랭크 전용이라 읽지 않음). */
  const nKr = krRows.length;
  let idReads = [];
  try {
    idReads = await store.getJSONMany(
      krRows.map(function (r) { return aramIdsKey(r.account.riotId); })
        .concat([ARAM_HINT_NOTE_KEY])
        .concat(krRows.map(function (r) { return ARAM_HINT_KEY_PREFIX + r.account.riotId; }))
        .concat([ARAM_LIVE_LOG_KEY])
    );
  } catch (e) { idReads = []; }
  const idHits = idReads.slice(0, nKr);
  const liveLog = Array.isArray(idReads[2 * nKr + 1]) ? idReads[2 * nKr + 1] : [];
  /* v3.67.44 — 인게임 기록도 최근 6시간 안이면 그 계정 우선 조회 힌트로 씁니다(collectAramHints 가 걸러 줌). */
  const liveHints = liveLog.map(function (e) {
    const at = e && (Number(e.endTs) || Number(e.startTs));
    return { riotId: e && e.riotId, hit: e && at ? { player: e.player, at: new Date(at).toISOString() } : null };
  });
  const aramHints = aramHint.collectAramHints({
    notifRecent: idReads[nKr],
    hintKeys: krRows.map(function (r, i) { return { riotId: r.account.riotId, hit: idReads[nKr + 1 + i] }; }).concat(liveHints),
    now: Date.now()
  });

  const acctRows = krRows.map(function (r, i) {
    const hit = idHits[i];
    const row = {
      playerKey: r.playerKey, account: r.account, puuid: puuidMap[r.account.riotId] || '',
      hit: hit, ids: (hit && Array.isArray(hit.ids)) ? hit.ids : [], stale: !aramIdsFresh(hit), error: ''
    };
    row.priority = aramHint.aramPriority(row, aramHints);
    return row;
  });

  /* Riot 예산: 캐시가 오래된 계정 중 ① 최근 칼바람 힌트가 있는 계정 ② 칼바람 판이 있던 계정
   * ③ 먼저 만료된(오래 확인 안 한) 계정 순으로 ARAM_MAX_IDS_CALLS 개만 */
  const staleRows = acctRows.filter(function (row) { return row.stale; })
    .sort(function (a, b) {
      if (a.priority !== b.priority) return b.priority - a.priority;
      const ah = aramHitActive(a.hit) ? 0 : 1;
      const bh = aramHitActive(b.hit) ? 0 : 1;
      if (ah !== bh) return ah - bh;
      const at1 = (a.hit && a.hit.at) ? Date.parse(a.hit.at) : 0;
      const at2 = (b.hit && b.hit.at) ? Date.parse(b.hit.at) : 0;
      if (at1 !== at2) return at1 - at2;
      const g1 = aramHint.newestGameNum(a.hit);
      const g2 = aramHint.newestGameNum(b.hit);
      if (g1 !== g2) return g2 - g1;
      return String(a.account.riotId).localeCompare(String(b.account.riotId));
    });
  let idsCalls = 0;
  for (let i = 0; i < staleRows.length && idsCalls < ARAM_MAX_IDS_CALLS; i++) {
    const row = staleRows[i];
    if (!row.puuid) {
      try { row.puuid = await accountsLib.puuidFor(row.account); } catch (e) { row.error = 'no_puuid'; continue; }
    }
    idsCalls++;
    try {
      const ids = await riot.matchIds(row.puuid, ARAM_PER_ACCOUNT, 0, { queueId: String(ARAM_QUEUE_ID), region: 'KR' });
      const rec = { ids: ids, has: ids.length > 0, at: new Date().toISOString() };
      try { await store.setJSON(aramIdsKey(row.account.riotId), rec, 0); } catch (e) {}
      row.ids = ids;
      row.hit = rec;
      row.stale = false;
    } catch (e) {
      row.error = e && e.status === 429 ? 'rate_limited' : 'error';
      /* 한도·오류가 나도 예전에 받아 둔 목록이 있으면 그걸로 버팀 */
    }
  }

  const puuidToRow = {};
  acctRows.forEach(function (row) { if (row.puuid) puuidToRow[row.puuid] = row; });

  /* 선수별 matchId 합치기 (같은 판이 여러 계정 목록에 잡혀도 한 번만) */
  const bags = {};
  PLAYERS.forEach(function (p) { bags[p.key] = { ids: [], seen: {} }; });
  acctRows.forEach(function (row) {
    const bag = bags[row.playerKey];
    if (!bag) return;
    row.ids.forEach(function (id) {
      if (!id || bag.seen[id]) return;
      bag.seen[id] = true;
      bag.ids.push(id);
    });
  });
  const allIds = [];
  PLAYERS.forEach(function (p) { bags[p.key].ids.forEach(function (id) { allIds.push(id); }); });

  /* 판 요약 — 솔랭과 같은 30일 캐시(MGET 1회). 없는 판은 최신 gameId 순으로 요청당 ARAM_MAX_NEW 판까지. */
  let cachedSummaries = [];
  try { cachedSummaries = await store.getJSONMany(allIds.map(function (id) { return 'dk:riot:mv5:' + id; })); } catch (e) { cachedSummaries = []; }
  const summaryOf = {};
  const missing = [];
  const missingSeen = {};
  allIds.forEach(function (id, i) {
    const hit = cachedSummaries[i];
    if (hit && hit.matchId) summaryOf[id] = hit;
    else if (!missingSeen[id]) { missingSeen[id] = true; missing.push(id); }
  });
  missing.sort(function (a, b) { return aramGameNum(b) - aramGameNum(a); });
  const summaries = riot.summaryCache(store, ROW_TTL);
  let fetchedNew = 0;
  for (let i = 0; i < missing.length && fetchedNew < ARAM_MAX_NEW; i++) {
    const id = missing[i];
    fetchedNew++;
    try {
      const detail = await riot.matchDetail(id, 'KR');
      const summary = detail ? riot.summarizeMatch(detail) : null;
      if (!summary) continue;
      summaryOf[id] = summary;
      try { await summaries.set(id, summary); } catch (e) {}
    } catch (e) { /* 실패한 판은 다음 갱신에 다시 */ }
  }

  const players = PLAYERS.map(function (p) {
    const bag = bags[p.key];
    const rows = [];
    bag.ids.forEach(function (id) {
      const summary = summaryOf[id];
      if (!summary || !Array.isArray(summary.participants)) return;
      let mePuuid = '';
      for (let i = 0; i < summary.participants.length; i++) {
        const pu = summary.participants[i].puuid;
        if (puuidToRow[pu] && puuidToRow[pu].playerKey === p.key) { mePuuid = pu; break; }
      }
      if (!mePuuid) return;
      const row = riot.rowFromSummary(summary, mePuuid);
      if (!row) return;
      const acct = puuidToRow[mePuuid].account;
      row.acct = { role: acct.role === 'alt' ? 'alt' : 'main', riotId: acct.riotId, region: 'KR' };
      row.region = 'KR';
      row.queueId = ARAM_QUEUE_ID;
      row.queueKey = 'aram';
      row.mode = 'aram';
      rows.push(row);
    });
    /* v3.67.44 — check.js 가 인게임에서 잡은 칼바람(증강 칼바람 2400 포함) 종료 판을 합칩니다.
     *  Match-V5 queue 450 목록에 이미 있는 판은 Match-V5 데이터를 우선(중복 matchId 제외),
     *  endTs 가 찍힌 종료 판만 싣습니다(진행 중인 판은 recorder.py 가 받지 않게). */
    const haveIds = {};
    rows.forEach(function (m) { if (m.matchId) haveIds[m.matchId] = true; });
    liveLog.forEach(function (e) {
      if (!e || e.player !== p.key || !e.matchId || !Number(e.endTs)) return;
      if (haveIds[e.matchId]) return;
      const row = aramLiveRow(e);
      if (!row) return;
      haveIds[e.matchId] = true;
      rows.push(row);
    });
    rows.sort(function (a, b) {
      if (b.ts !== a.ts) return (b.ts || 0) - (a.ts || 0);
      return String(b.matchId).localeCompare(String(a.matchId));
    });
    const act = activeAccount(p) || { riotId: p.riotId, role: 'main' };
    return {
      key: p.key,
      nameKo: p.nameKo,
      riotId: act.riotId,
      acct: acctOf(act),
      matches: rows.slice(0, ARAM_MAX_MERGED)
    };
  });

  const failed = acctRows.filter(function (row) { return !!row.error; }).length;
  const out = {
    ok: true,
    source: 'riot',
    status: failed === 0 ? 'live' : (failed === acctRows.length ? 'error' : 'partial'),
    queueId: ARAM_QUEUE_ID,
    queueKey: 'aram',
    queueIds: [ARAM_QUEUE_ID, ARAM_MAYHEM_QUEUE_ID],
    accounts: acctRows.length,
    accountErrors: failed,
    players: players,
    fetchedAt: new Date().toISOString(),
    serverTime: new Date().toISOString()
  };
  try { await store.setJSON(ARAM_CACHE_KEY, out, ARAM_CACHE_TTL); } catch (e) {}
  return json(res, 200, Object.assign({ servedFrom: 'live' }, out));
}

/* ---------- v3.67.14 · 🗃️ 솔로랭크 아카이브 1회 시딩 (관리자 PIN) ----------
 *  배포 직후 지금 Riot 에서 읽히는 최대치(선수별 최근 ~50~60판)를 dk:solo:archive:{player} 에
 *  채워 둡니다. 그 뒤로는 1분 점검(api/check)이 새 판을 감지할 때마다 한 판씩 이어 붙입니다.
 *  · 요약(dk:riot:mv5:{id})이 30일 캐시에 있으면 Riot 을 부릅니다.
 *  · 없는 판만 상세를 받고, 한 번에 받는 판은 maxNew(기본 20)까지 — 남은 판 수를 remaining 으로
 *    돌려주므로 Riot 한도(개인 키 100req/2m)에 맞춰 몇 번 나눠 부르면 됩니다.
 *  POST { action:'archiveSeed', player?, per?, maxNew? }
 *  POST { action:'archiveInfo', player? }   ← 쌓인 판 수·가장 오래된/최근 판
 */
async function archiveSeed(res, body, cors) {
  const only = String(body.player || '').trim().toLowerCase();
  const targets = PLAYERS.filter(function (p) { return !only || p.key === only; });
  if (!targets.length) return json(res, 400, { ok: false, error: '없는 선수예요' }, cors);
  const per = Math.min(100, Math.max(10, Number(body.per) || 60));
  let budget = Math.min(40, Math.max(0, Number(body.maxNew == null ? 20 : body.maxNew) || 0));
  const summaries = riot.summaryCache(store, ROW_TTL);
  const out = { ok: true, per: per, maxNew: budget, players: [], remaining: 0 };

  for (let t = 0; t < targets.length; t++) {
    const player = targets[t];
    const kr = (player.accounts || []).filter(function (a) { return (a.region || 'KR') === 'KR' && a.ranked; });
    const rec = { player: player.key, accounts: kr.length, ids: 0, cached: 0, fetched: 0, failed: 0, archived: 0, remaining: 0 };

    let puuidMap = {};
    try { puuidMap = await accountsLib.resolvePuuids(kr); } catch (e) { puuidMap = {}; }
    const order = [];
    const seen = {};
    for (let i = 0; i < kr.length; i++) {
      const acct = kr[i];
      let puuid = puuidMap[acct.riotId];
      if (!puuid) {
        try { puuid = await accountsLib.puuidFor(acct); puuidMap[acct.riotId] = puuid; } catch (e) { rec.failed++; continue; }
      }
      let ids = [];
      try { ids = await riot.matchIds(puuid, per, 0, { region: 'KR' }); } catch (e) { ids = []; }
      ids.forEach(function (id) {
        if (!id || seen[id]) return;
        seen[id] = true;
        order.push({ id: id, acct: acct, puuid: puuid });
      });
    }
    rec.ids = order.length;

    /* 끝난 판 요약은 30일 캐시(dk:riot:mv5)를 먼저 — MGET 1회 */
    let cached = [];
    try { cached = await store.getJSONMany(order.map(function (o) { return 'dk:riot:mv5:' + o.id; })); } catch (e) { cached = []; }
    const summaryOf = {};
    const missing = [];
    order.forEach(function (o, i) {
      const hit = cached[i];
      if (hit && hit.matchId) summaryOf[o.id] = hit; else missing.push(o);
    });
    rec.cached = order.length - missing.length;

    for (let i = 0; i < missing.length; i++) {
      if (budget <= 0) break;
      budget--;
      const o = missing[i];
      try {
        const detail = await riot.matchDetail(o.id, 'KR');
        const summary = detail ? riot.summarizeMatch(detail) : null;
        if (!summary) { rec.failed++; continue; }
        summaryOf[o.id] = summary;
        rec.fetched++;
        try { await summaries.set(o.id, summary); } catch (e) {}
      } catch (e) { rec.failed++; }
    }

    const rows = [];
    order.forEach(function (o) {
      const summary = summaryOf[o.id];
      if (!summary) return;
      const row = riot.rowFromSummary(summary, o.puuid);
      if (!row) return;
      rows.push(Object.assign({}, row, {
        acct: { role: o.acct.role === 'alt' ? 'alt' : 'main', riotId: o.acct.riotId },
        region: 'KR'
      }));
    });
    try {
      const w = await soloArchive.append(player.key, rows);
      rec.archived = w.written;
    } catch (e) { rec.error = String((e && e.message) || e).slice(0, 120); }
    rec.remaining = order.length - rows.length;
    out.remaining += rec.remaining;
    try { const st = await soloArchive.stats(player.key); rec.stored = st.count; } catch (e) {}
    out.players.push(rec);
  }

  out.fetchedAt = new Date().toISOString();
  return json(res, 200, out, cors);
}

async function archiveInfo(res, body, cors) {
  const only = String(body.player || '').trim().toLowerCase();
  const targets = PLAYERS.filter(function (p) { return !only || p.key === only; });
  const players = [];
  for (let i = 0; i < targets.length; i++) {
    players.push(Object.assign({ player: targets[i].key }, await soloArchive.stats(targets[i].key)));
  }
  return json(res, 200, { ok: true, players: players, fetchedAt: new Date().toISOString() }, cors);
}

async function replayPost(req, res) {
  const cors = corsHeaders(req);
  const body = (await readBody(req)) || {};
  if (!adminOk(req)) return json(res, 401, { ok: false, error: 'admin_pin_required' }, cors);
  const act = String(body.action || 'replay');
  if (act === 'archiveSeed') return archiveSeed(res, body, cors);
  if (act === 'archiveInfo') return archiveInfo(res, body, cors);
  if (act === 'replayDelete') {
    const out = await replay.remove(String(body.matchId || ''));
    return json(res, out.ok ? 200 : 400, out, cors);
  }
  if (act !== 'replay') {
    return json(res, 400, { ok: false, error: '알 수 없는 action 이에요' }, cors);
  }
  const out = await replay.register(body).catch(function (e) {
    return { ok: false, error: String(e && e.message ? e.message : e) };
  });
  if (!out.ok) return json(res, 400, out, cors);
  return json(res, 200, Object.assign({ registeredAt: new Date().toISOString() }, out), cors);
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') return json(res, 204, {}, corsHeaders(req));
  if (req.method === 'POST') return replayPost(req, res);
  if (req.method !== 'GET' && req.method !== 'HEAD') return fail(res, 405, 'GET 만 지원해요');

  const url = new URL(req.url || '/api/solo', 'https://dk-signal.vercel.app');
  const detailId = (url.searchParams.get('detail') || '').trim();
  const playerKey = (url.searchParams.get('player') || '').trim();
  if (url.searchParams.get('replays') === '1') return replaysIndex(res);
  /* v3.67.39 — ❄️ 칼바람 나락 경기 목록(녹화 봇 후보용 · 120초 캐시). 기본 솔랭 경로는 그대로입니다. */
  if (url.searchParams.get('aram') === '1') return aramList(res, url.searchParams.get('refresh') === '1');
  /* v3.67.48 — 🏟️ 아레나 경기 목록(전적·기록 · 120초 캐시). 기본 솔랭 경로는 그대로입니다. */
  if (url.searchParams.get('arena') === '1') return arenaList(res, url.searchParams.get('refresh') === '1');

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
  /* 5인의 KR 계정 15개 PUUID 는 MGET 1회로 읽고, 없는 것만 조회합니다. */
  const krAccounts = [];
  PLAYERS.forEach(function (p) { krAccounts.push.apply(krAccounts, krAccountsOf(p)); });
  const puuidMap = await accountsLib.resolvePuuids(krAccounts);
  /* 쇼메이커가 부계정(DK ShowMaker#KR1)으로 뛰고 있어도 홈에 인게임·최신 전적이 뜨도록
   * 선수마다 '지금 인게임인 KR 계정'을 먼저 찾고, 그 계정으로 티어·전적·인게임을 그립니다.
   * 아무 계정도 인게임이 아니면 예전처럼 active 계정 그대로입니다. */
  const playing = await detectPlaying(PLAYERS, puuidMap).catch(function () { return { byKey: {}, spectate: {} }; });
  const players = await Promise.all(PLAYERS.map(function (p) {
    const hit = playing.byKey[p.key];
    const acct = hit ? hit.account : (activeAccount(p) || {});
    const spectate = Object.prototype.hasOwnProperty.call(playing.spectate, acct.riotId)
      ? playing.spectate[acct.riotId]
      : undefined;
    /* v3.40.0 — 최근 경기는 계정 통합 목록(multiacct)이 따로 모으므로 snapshot 은 티어·인게임만 */
    const opts = { summaries: summaries, collected: collected, live: '', skipMatches: true };
    if (spectate !== undefined) opts.spectate = spectate;   /* 확인한 Spectator 를 다시 부르지 않음 */
    return snapshotWithPuuid(p, opts, hit ? hit.puuid : puuidMap[acct.riotId], acct);
  }));

  /* v3.40.0 — 선수별 KR 랭크 계정(쇼메이커 3개 등)의 최근 경기를 matchId 로 중복 없이 합치고
   * ts 내림차순으로 정렬합니다. 계정 귀속은 PUUID 로 판별합니다(multiacct).
   * 다섯 선수를 차례로 돌며 한 요청에서 새로 받는 판 상세를 선수당 10판으로 묶어 Riot 한도를 지킵니다. */
  const mergedByPlayer = {};
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    const def = PLAYERS.filter(function (x) { return x.key === p.key; })[0];
    if (!def) continue;
    try {
      let got = await multiacct.collect(def, {
        depth: multiacct.PAGE, puuidMap: puuidMap, summaries: summaries, collected: collected, maxNew: 10
      });
      /* 통합 목록이 10판에 못 미치고 각 계정에 더 있으면 한 번만 더 깊게(판 상세는 이미 캐시) */
      if (got.rows.length < MAX_MERGED && got.hasMore) {
        got = await multiacct.collect(def, {
          depth: multiacct.PAGE * 2, puuidMap: puuidMap, summaries: summaries, collected: collected, maxNew: 10
        });
      }
      mergedByPlayer[p.key] = got;
    } catch (e) {
      mergedByPlayer[p.key] = { rows: [], accounts: [], hasMore: false, errors: [] };
    }
  }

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

  /* 화면에 그릴 계정 정보 — 지금 쓰는 계정(acct)과 전체 계정 목록(accounts).
   * 인게임 계정이 active 와 다르면(쇼메이커 DK ShowMaker#KR1 등) p.riotId 가 그 계정이라
   * 계정 목록에서도 그 계정이 now·live 로 표시되고, 최근 전적 행의 acct 도 그 계정입니다. */
  players.forEach(function (p) {
    const src = PLAYERS.filter(function (x) { return x.key === p.key; })[0];
    const used = (src.accounts || []).filter(function (a) { return a.riotId === p.riotId; })[0] || activeAccount(src);
    p.acct = acctOf(used);
    const liveId = (p.inGame && p.liveGame) ? p.riotId : '';
    const merged = mergedByPlayer[p.key] || { rows: [], accounts: [], hasMore: false };
    /* 기본 목록(최대 10판)에 실제로 들어간 경기 수 — 칩 숫자와 같은 기준입니다. */
    p.matches = merged.rows.slice(0, MAX_MERGED);
    const counts = {};
    p.matches.forEach(function (m) { if (m.acct && m.acct.riotId) counts[m.acct.riotId] = (counts[m.acct.riotId] || 0) + 1; });
    p.accounts = accountsLib.accountsPayload(src, liveId, counts);
    p.acctTotal = p.accounts.length;
    p.mergedAccounts = merged.accounts.map(function (a) {
      return { riotId: a.riotId, role: a.role, region: a.region, count: counts[a.riotId] || 0 };
    });
    p.mergedMore = !!merged.hasMore;
    p.matchIds = p.matches.map(function (m) { return m.matchId; });
  });

  /* v3.65.0 — 이 응답에 담긴 판들의 '📺 리플레이' 색인을 HMGET 1회로 함께 실어 보냅니다.
   *  (화면이 별도 요청 없이 바로 칩을 그릴 수 있게 · 없는 판은 키 자체가 없음) */
  const allIds = [];
  players.forEach(function (p) { (p.matchIds || []).forEach(function (id) { allIds.push(id); }); });
  let replays = {};
  try { replays = await replay.mapFor(allIds); } catch (e) { replays = {}; }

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
    replays: replays,
    proIndex: { resolved: proIndex.resolved, total: proIndex.total }
  };

  if (status === 'live' || status === 'partial') {
    try { await store.setJSON(CACHE_KEY, result, CACHE_TTL); } catch (e) {}
  }
  return json(res, 200, Object.assign({ servedFrom: 'live' }, result));
};
