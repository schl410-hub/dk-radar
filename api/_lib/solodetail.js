/* 솔로랭크 한 판의 '10명 상세' — Riot Match-V5 응답을 앱이 그리기 좋은 모양으로 정리합니다.
 *
 * 경기로그 → 솔로랭크 인라인 상세(최근 1판 기본 펼침 · 더 보기)가 씁니다.
 *   - 진영(블루 100 / 레드 200) · 승패 · 팀 합계(킬·골드·드래곤·바론·타워)
 *   - 양 팀 밴 5:5 (Match-V5 teams[].bans[].championId → 챔피언 이름)
 *   - 10명: 챔피언 · 스펠 2 · 핵심 룬 · 소환사명 · K/D/A · CS · 실제 딜량(절대값) · 아이템 6칸 + 장신구
 *
 *  - 티어/LP 는 Match-V5 에 없어서 표시하지 않습니다(일반 유저 9명의 Riot API 호출을 아끼려는 결정).
 *  - 끝난 경기의 상세는 바뀌지 않아 호출부(api/solo.js)가 Redis 에 30일 캐시합니다.
 *  - 캐시에는 '판' 데이터만 넣고, DK/프로 배지는 매 요청 decorate() 로 붙입니다.
 *    (Riot 키를 바꾸면 PUUID 가 달라지므로 배지를 캐시에 굳히지 않습니다.)
 */

const { championName, spellName } = require('./champions');
const { PLAYERS } = require('./players');
const arena = require('./arena');   /* v3.67.49 — 🏟️ 아레나 증강·팀 표 */

const QUEUE_KEY = { 420: 'solo', 440: 'flex', 450: 'aram', 400: 'normal', 430: 'normal', 490: 'quick', 700: 'clash', 1700: 'arena', 1710: 'arena', 1740: 'arena', 1750: 'arena' };
const ARENA_QUEUE = { 1700: 1, 1710: 1, 1740: 1, 1750: 1 };
const POS_ORDER = { TOP: 0, JUNGLE: 1, MIDDLE: 2, BOTTOM: 3, UTILITY: 4 };

function num(v) { return Number(v) || 0; }

function roleOf(p) {
  return String(p.teamPosition || p.individualPosition || '').toUpperCase();
}

function kdaRatio(k, d, a) {
  return d > 0 ? Math.round(((k + a) / d) * 100) / 100 : k + a;
}

function patchOf(version) {
  const parts = String(version || '').split('.');
  return parts.slice(0, 3).join('.') || '';
}

function playerRow(p, ids, isArena) {
  const k = num(p.kills), d = num(p.deaths), a = num(p.assists);
  const styles = p.perks && Array.isArray(p.perks.styles) ? p.perks.styles : [];
  const primary = styles.filter(function (s) { return s && s.description === 'primaryStyle'; })[0] || styles[0] || null;
  const keystone = primary && Array.isArray(primary.selections) && primary.selections[0] ? num(primary.selections[0].perk) : 0;
  const spells = [num(p.summoner1Id || p.spell1Id), num(p.summoner2Id || p.spell2Id)];
  const slots = [p.item0, p.item1, p.item2, p.item3, p.item4, p.item5].map(num);
  const items = slots.filter(Boolean);
  const row = {
    puuid: p.puuid || '',
    name: p.riotIdGameName || p.summonerName || (ids && ids[p.participantId - 1]) || '',
    tag: p.riotIdTagline || '',
    champion: p.championName || championName(num(p.championId)) || '',
    championId: num(p.championId),
    /* v3.67.48 — 아레나(1700/1710/1740/1750): subteam(1..8) 과 최종 순위 */
    subteam: num(p.playerSubteamId),
    placement: num(p.subteamPlacement || p.placement),
    /* v3.67.49 — 아레나에는 포지션(role)이 없습니다. Riot 이 'INVALID' 를 주므로 빈 값으로 둡니다. */
    role: isArena ? '' : roleOf(p),
    lane: p.lane || '',
    level: num(p.champLevel),
    spells: spells,
    spellKeys: spells.map(function (id) { return id ? spellName(id) : ''; }),
    rune: isArena ? 0 : keystone,
    runeTree: (isArena || !primary) ? 0 : num(primary.style),
    k: k, d: d, a: a,
    kda: kdaRatio(k, d, a),
    cs: isArena ? 0 : (num(p.totalMinionsKilled) + num(p.neutralMinionsKilled)),
    dmg: num(p.totalDamageDealtToChampions),
    gold: num(p.goldEarned),
    items: items,
    itemSlots: slots,          /* v3.67.49 — 빈 칸까지 6칸 고정(아레나 v2 카드·상세의 빈 칸 프레임용) */
    trinket: num(p.item6),
    win: !!p.win
  };
  if (isArena) row.augments = arena.augmentsFrom(p);   /* v3.67.49 — playerAugment1~6 → 이름·희귀도·아이콘 */
  return row;
}

/* Match-V5 응답 → { matchId, queueId, patch, duration, startedAt, teams:{blue,red} } */
function normalize(match) {
  const info = match && match.info;
  if (!info || !Array.isArray(info.participants) || !info.participants.length) return null;
  const ids = match.metadata && Array.isArray(match.metadata.participants) ? match.metadata.participants : null;
  const teams = Array.isArray(info.teams) ? info.teams : [];

  const queueId = num(info.queueId);
  /* v3.67.48 — 아레나(CHERRY) 판: Spectator/Match-V5 모두 팀 구분이 없다면 참가자 전원을 한 목록으로 */
  const isArena = !!ARENA_QUEUE[queueId] || String(info.gameMode || '').toUpperCase() === 'CHERRY';
  const blocks = { 100: [], 200: [] };
  const arenaRows = [];
  info.participants.forEach(function (p) {
    const teamId = num(p.teamId) === 200 ? 200 : 100;
    const row = playerRow(p, ids, isArena);
    /* 10인 상세에서 '같은 팀(with) / 상대 팀(vs)' 배지를 가릴 수 있게 참가자의 팀을 남깁니다. */
    /* 아레나 참가자는 playerSubteamId 기준(없으면 단일 ARENA 참가자 목록)으로 묶습니다. */
    row.teamId = (isArena && row.subteam) ? (100 + row.subteam) : teamId;
    blocks[teamId].push(row);
    if (isArena) arenaRows.push(row);
  });
  Object.keys(blocks).forEach(function (k) {
    blocks[k].sort(function (x, y) {
      const ax = POS_ORDER[x.role]; const ay = POS_ORDER[y.role];
      return (ax == null ? 9 : ax) - (ay == null ? 9 : ay);
    });
  });

  function teamBlock(teamId, side) {
    const src = teams.filter(function (t) { return num(t.teamId) === teamId; })[0] || {};
    const obj = src.objectives || {};
    const players = blocks[teamId];
    return {
      side: side,
      teamId: teamId,
      win: !!src.win,
      kills: players.reduce(function (s, p) { return s + p.k; }, 0),
      gold: players.reduce(function (s, p) { return s + p.gold; }, 0),
      dragons: num(obj.dragon && obj.dragon.kills),
      barons: num(obj.baron && obj.baron.kills),
      towers: num(obj.tower && obj.tower.kills),
      bans: (src.bans || []).map(function (b) { return num(b.championId); })
        .filter(Boolean)
        .map(function (id) { return championName(id) || ''; })
        .filter(Boolean),
      players: players
    };
  }

  const startMs = num(info.gameStartTimestamp) || num(info.gameCreation);
  const endMs = num(info.gameEndTimestamp) || (startMs ? startMs + num(info.gameDuration) * 1000 : 0);
  if (isArena) {
    /* 아레나: subteam 이 있으면 subteam 순(같은 subteam = 같은 팀), 없으면 단일 ARENA 목록.
     *  화면은 blue 블록 하나에 전원을 그립니다(red 는 빈 블록 · 경기로그 아레나 상세용). */
    arenaRows.sort(function (x, y) {
      const sx = x.subteam || 99, sy = y.subteam || 99;
      if (sx !== sy) return sx - sy;
      return (x.placement || 99) - (y.placement || 99);
    });
    const sumK = arenaRows.reduce(function (n, p) { return n + p.k; }, 0);
    const sumG = arenaRows.reduce(function (n, p) { return n + p.gold; }, 0);
    const subteams = {};
    arenaRows.forEach(function (p) { if (p.subteam) subteams[p.subteam] = true; });
    return {
      matchId: (match.metadata && match.metadata.matchId) || String(info.gameId || ''),
      queueId: queueId,
      queueKey: 'arena',
      arena: true,
      v: 2,               /* v3.67.49 — 증강·itemSlots·role 빈 값 포함 상세 (이 값이 없는 예전 아레나 캐시는 다시 받습니다) */
      subteams: Object.keys(subteams).length,
      patch: patchOf(info.gameVersion),
      duration: num(info.gameDuration),
      startedAt: startMs ? new Date(startMs).toISOString() : '',
      endedAt: endMs ? new Date(endMs).toISOString() : '',
      blue: { side: 'blue', teamId: 100, win: false, kills: sumK, gold: sumG, dragons: 0, barons: 0, towers: 0, bans: [], players: arenaRows },
      red: { side: 'red', teamId: 200, win: false, kills: 0, gold: 0, dragons: 0, barons: 0, towers: 0, bans: [], players: [] }
    };
  }
  return {
    matchId: (match.metadata && match.metadata.matchId) || String(info.gameId || ''),
    queueId: queueId,
    queueKey: QUEUE_KEY[queueId] || '',
    patch: patchOf(info.gameVersion),
    duration: num(info.gameDuration),
    startedAt: startMs ? new Date(startMs).toISOString() : '',
    endedAt: endMs ? new Date(endMs).toISOString() : '',
    blue: teamBlock(100, 'blue'),
    red: teamBlock(200, 'red')
  };
}

/* DK 5인 PUUID → key. puuid 는 Riot 키마다 다르게 암호화되므로 키 지문으로 만든 표를 씁니다. */
function dkMapFrom(players) {
  const map = {};
  (players || []).forEach(function (p) {
    if (p && p.puuid && p.key) map[p.puuid] = p.key;
  });
  return map;
}

/* 판 데이터에 'DK 배지'와 '같은 판 타 팀 프로' 배지를 붙입니다.
 *   dkMap : { puuid: 'doran' }   proForRiotId(name, tag) → { slug, nameKo, name, team } | null
 *   참가자마다 teamId 를 남겨, 화면이 같은 팀 프로를 'with'(민트)·상대 팀을 'vs'(골드)로 가릅니다. */
function decorate(detail, dkMap, proForRiotId) {
  if (!detail) return null;
  const out = Object.assign({}, detail);
  const dkKeys = [];
  ['blue', 'red'].forEach(function (side) {
    const block = out[side];
    if (!block) return;
    block.players = block.players.map(function (p) {
      const row = Object.assign({}, p);
      /* 예전에 캐시된 판(teamId 없음)도 있으니 팀 블록 값으로 채워 둡니다. */
      if (row.teamId == null) row.teamId = num(block.teamId) || (side === 'blue' ? 100 : 200);
      row.dkKey = (dkMap && dkMap[p.puuid]) || '';
      if (row.dkKey && dkKeys.indexOf(row.dkKey) < 0) dkKeys.push(row.dkKey);
      let pro = null;
      if (!row.dkKey && proForRiotId && p.name && p.tag) {
        try { pro = proForRiotId(p.name, p.tag); } catch (e) { pro = null; }
      }
      row.pro = pro ? { slug: pro.slug, name: pro.name || '', nameKo: pro.nameKo || '', team: pro.team || '' } : null;
      return row;
    });
  });
  out.dkKeys = dkKeys;
  return out;
}

/* DK PUUID 표를 저장소에서 읽습니다(없으면 5인 PUUID 캐시에서 만듭니다 · Riot 호출 없음). */
async function loadDkMap(store, keyFp) {
  try {
    const hit = await store.getJSON('dk:riot:dkmap:' + keyFp);
    if (hit && typeof hit === 'object' && Object.keys(hit).length) return hit;
  } catch (e) { /* 저장소가 없으면 아래로 */ }
  const map = {};
  for (let i = 0; i < PLAYERS.length; i++) {
    const p = PLAYERS[i];
    try {
      const hit = await store.getJSON('dk:riot:puuid:' + keyFp + ':' + p.key);
      if (hit && hit.puuid) map[hit.puuid] = p.key;
    } catch (e) { /* 캐시가 없으면 그 선수만 빠짐 */ }
  }
  return map;
}

module.exports = {
  QUEUE_KEY, POS_ORDER, normalize, decorate, loadDkMap, dkMapFrom, patchOf, kdaRatio
};
