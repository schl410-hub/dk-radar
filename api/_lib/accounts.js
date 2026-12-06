/* 5인 24계정 수집 도우미 (v3.27.0)
 *
 * 왜 필요한가 — 한 선수가 본계정·부계정 여러 개로 게임을 합니다. 앱이 '지금 인게임·최근 활동'
 * 계정을 잡으려면 계정마다 PUUID·전적을 봐야 하는데, Riot 개인 키 한도(20req/1s · 100req/2m)를
 * 지키려면 모든 계정을 매분 확인할 수는 없습니다. 그래서 세 묶음(band)으로 나눠 돌립니다.
 *
 *   A  지금 쓰는 계정 5개         — 매분 Spectator + Match-V5 (앱 첫 화면이 이 값으로 그려짐)
 *   B  KR 랭크 부계정 4개          — 매분 Spectator (실제로 자주 쓰는 계정이라 게임 시작을 놓치면 안 됨)
 *   C  해외·언랭크 부계정 15개      — Spectator 2개/분 · Match-V5 1개/분 라운드로빈(약 7~15분에 한 바퀴)
 *
 * 실제 호출(가장 많은 경우) Spectator 11 + Match-V5 7 ≈ 분당 18회 = 100req/2m 의 약 36%.
 * 429 가 오면 그 계정만 이번 회차에서 빠지고 다음 라운드로빈에서 다시 시도합니다.
 *
 * PUUID 캐시 — Riot 키마다 PUUID 암호화가 달라서 키에 지문(KEY_FP)을 붙입니다.
 *   키는 계정(Riot ID) 단위로 나눠 두고(MGET 1회로 24개를 한 번에 읽음),
 *   같은 키를 쓰는 /api/solo · /api/check · /api/config 가 서로 재사용합니다.
 */
const store = require('./store');
const riot = require('./riot');
const { PLAYERS, allAccounts, activeAccount } = require('./players');

const PUUID_TTL = 2592000; /* 30일 */

/* Riot 키를 바꾸면 예전 키로 받아 둔 PUUID 가 'Exception decrypting' 으로 거절됩니다. */
const KEY_FP = require('crypto').createHash('sha256')
  .update(process.env.RIOT_API_KEY || 'none').digest('hex').slice(0, 10);

/* 계정(Riot ID) 단위 캐시 키. 예전 선수 키 캐시(dk:riot:puuid:{FP}:doran)와 섞이지 않게 acct: 를 붙입니다. */
function cacheKey(riotId) {
  return 'dk:riot:puuid:' + KEY_FP + ':acct:' + String(riotId || '');
}

/* 여러 계정의 PUUID 를 MGET 한 번으로 읽습니다. { riotId: puuid } */
async function loadPuuids(accounts) {
  const list = (accounts || []).filter(function (a) { return a && a.riotId; });
  const out = {};
  if (!list.length) return out;
  let rows = [];
  try { rows = await store.getJSONMany(list.map(function (a) { return cacheKey(a.riotId); })); } catch (e) { rows = []; }
  list.forEach(function (a, i) {
    const hit = rows[i];
    if (hit && hit.puuid) out[a.riotId] = hit.puuid;
  });
  return out;
}

/* 한 계정의 PUUID — 캐시에 있으면 그대로, 없으면 Account-V1(라우팅 지역)로 한 번 받아 저장합니다. */
async function puuidFor(account, opts) {
  const a = account || {};
  if (!a.riotId) throw new Error('riotId 가 없어요');
  const o = opts || {};
  if (!o.fresh) {
    try {
      const hit = await store.getJSON(cacheKey(a.riotId));
      if (hit && hit.puuid) return hit.puuid;
    } catch (e) { /* 저장소가 없으면 매번 조회 */ }
  }
  const puuid = await riot.accountPuuid(a.riotId, a.region || 'KR');
  try {
    await store.setJSON(cacheKey(a.riotId), { puuid: puuid, riotId: a.riotId, region: a.region || 'KR' }, PUUID_TTL);
  } catch (e) {}
  return puuid;
}

/* 계정별 PUUID 표를 한 번에 확보합니다. (캐시 MGET → 없는 것만 조회) */
async function resolvePuuids(accounts) {
  const list = (accounts || []).filter(function (a) { return a && a.riotId; });
  const map = await loadPuuids(list);
  const missing = list.filter(function (a) { return !map[a.riotId]; });
  /* 새 계정이 한 번에 많이 들어와도 한도가 튀지 않게 3개씩만 병렬로 받습니다. */
  for (let i = 0; i < missing.length; i += 3) {
    const chunk = missing.slice(i, i + 3);
    await Promise.all(chunk.map(async function (a) {
      try { map[a.riotId] = await puuidFor(a); } catch (e) { /* 실패한 계정은 다음 회차에 */ }
    }));
  }
  return map;
}

/* DK 10인 배지에 쓸 PUUID → 선수 key 표.
 * 부계정 PUUID 까지 넣어야 부계정으로 뛰는 판에서도 같은 팀/상대 DK 배지가 뜹니다. */
async function dkMap() {
  const list = allAccounts();
  const map = await loadPuuids(list);
  const out = {};
  list.forEach(function (a) {
    if (map[a.riotId]) out[map[a.riotId]] = a.playerKey;
  });
  return out;
}

/* buildLiveGame(dkByPuuid) 가 기대하는 모양 — PUUID → { key, nameKo } (부계정 PUUID 포함) */
async function dkByPuuid() {
  const map = await dkMap();
  const out = {};
  Object.keys(map).forEach(function (puuid) {
    const p = PLAYERS.filter(function (x) { return x.key === map[puuid]; })[0];
    if (p) out[puuid] = p;
  });
  return out;
}

/* 수집 계획 — state.altCursor 에 라운드로빈 위치를 남겨 매분 다른 계정을 봅니다. */
const QUOTA = {
  A: { spectate: 99, match: 99 },
  B: { spectate: 99, match: 1 },
  C: { spectate: 2, match: 1 }
};

function rotate(list, quota, cursor) {
  const n = list.length;
  if (!n) return { picked: [], cursor: 0 };
  const start = ((Number(cursor) || 0) % n + n) % n;
  const take = Math.min(Math.max(1, quota), n);
  const picked = [];
  for (let i = 0; i < take; i++) picked.push(list[(start + i) % n]);
  return { picked: picked, cursor: (start + picked.length) % n };
}

/* 이번 점검에서 볼 계정을 고릅니다. state 를 주면 커서를 갱신합니다. */
function plan(state) {
  const bands = { A: [], B: [], C: [] };
  allAccounts().forEach(function (a) { bands[a.band].push(a); });
  const st = state && typeof state === 'object' ? state : {};
  if (!st.altCursor) st.altCursor = {};
  const spectate = [];
  const match = [];
  ['A', 'B', 'C'].forEach(function (band) {
    if (!bands[band].length) return;
    const sp = rotate(bands[band], QUOTA[band].spectate, st.altCursor['sp' + band]);
    st.altCursor['sp' + band] = sp.cursor;
    spectate.push.apply(spectate, sp.picked);
    const ma = rotate(bands[band], QUOTA[band].match, st.altCursor['ma' + band]);
    st.altCursor['ma' + band] = ma.cursor;
    match.push.apply(match, ma.picked);
  });
  return { spectate: spectate, match: match, bands: bands };
}

/* 계정 객체에 선수 정보를 붙인 모양 (푸시 문구·응답용) */
function withPlayer(account) {
  const p = PLAYERS.filter(function (x) { return x.key === account.playerKey; })[0] || {};
  return Object.assign({}, account, {
    key: account.playerKey,
    nameKo: p.nameKo || '',
    names: p.names || null,
    posKo: p.posKo || ''
  });
}

/* /api/solo 응답에 싣는 선수별 계정 목록 (지금 쓰는 계정·인게임 표시 포함)
 *  liveAccountId — 지금 인게임으로 확인된 계정(2026-12-06). 있으면 그 계정이 'now'(지금 쓰는 계정)가 됩니다.
 *    쇼메이커가 본계정(MIDKING#asd)이 아니라 DK ShowMaker#KR1 으로 뛰고 있을 때
 *    화면의 '부계정 · DK ShowMaker#KR1' 배지와 티어 카드가 같은 계정을 가리키게 하려는 것입니다.
 *    (없으면 예전처럼 active 계정이 now 입니다 — 'now' 는 선수마다 항상 1개)
 *  counts — { riotId: n } · v3.40.0 통합 목록 안에서 그 계정으로 치른 경기 수(필터 칩 숫자) */
function accountsPayload(player, liveAccountId, counts) {
  const act = activeAccount(player);
  const current = liveAccountId || (act && act.riotId) || '';
  const cc = counts || {};
  return (player.accounts || []).map(function (a) {
    return {
      riotId: a.riotId,
      role: a.role,
      region: a.region,
      tier: a.tier || '',
      lp: a.lp || '',
      ranked: !!a.ranked,
      count: Number(cc[a.riotId]) || 0,
      now: !!current && a.riotId === current,
      live: !!liveAccountId && a.riotId === liveAccountId
    };
  });
}

module.exports = {
  KEY_FP, PUUID_TTL, cacheKey, loadPuuids, puuidFor, resolvePuuids, dkMap, dkByPuuid,
  QUOTA, rotate, plan, withPlayer, accountsPayload
};
