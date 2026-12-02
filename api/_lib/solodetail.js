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

const QUEUE_KEY = { 420: 'solo', 440: 'flex', 450: 'aram', 400: 'normal', 430: 'normal', 490: 'quick', 700: 'clash' };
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

function playerRow(p, ids) {
  const k = num(p.kills), d = num(p.deaths), a = num(p.assists);
  const styles = p.perks && Array.isArray(p.perks.styles) ? p.perks.styles : [];
  const primary = styles.filter(function (s) { return s && s.description === 'primaryStyle'; })[0] || styles[0] || null;
  const keystone = primary && Array.isArray(primary.selections) && primary.selections[0] ? num(primary.selections[0].perk) : 0;
  const spells = [num(p.summoner1Id || p.spell1Id), num(p.summoner2Id || p.spell2Id)];
  const items = [p.item0, p.item1, p.item2, p.item3, p.item4, p.item5].map(num).filter(Boolean);
  return {
    puuid: p.puuid || '',
    name: p.riotIdGameName || p.summonerName || (ids && ids[p.participantId - 1]) || '',
    tag: p.riotIdTagline || '',
    champion: p.championName || championName(num(p.championId)) || '',
    championId: num(p.championId),
    role: roleOf(p),
    lane: p.lane || '',
    level: num(p.champLevel),
    spells: spells,
    spellKeys: spells.map(function (id) { return id ? spellName(id) : ''; }),
    rune: keystone,
    runeTree: primary ? num(primary.style) : 0,
    k: k, d: d, a: a,
    kda: kdaRatio(k, d, a),
    cs: num(p.totalMinionsKilled) + num(p.neutralMinionsKilled),
    dmg: num(p.totalDamageDealtToChampions),
    gold: num(p.goldEarned),
    items: items,
    trinket: num(p.item6),
    win: !!p.win
  };
}

/* Match-V5 응답 → { matchId, queueId, patch, duration, startedAt, teams:{blue,red} } */
function normalize(match) {
  const info = match && match.info;
  if (!info || !Array.isArray(info.participants) || !info.participants.length) return null;
  const ids = match.metadata && Array.isArray(match.metadata.participants) ? match.metadata.participants : null;
  const teams = Array.isArray(info.teams) ? info.teams : [];

  const blocks = { 100: [], 200: [] };
  info.participants.forEach(function (p) {
    const teamId = num(p.teamId) === 200 ? 200 : 100;
    const row = playerRow(p, ids);
    /* 10인 상세에서 '같은 팀(with) / 상대 팀(vs)' 배지를 가릴 수 있게 참가자의 팀을 남깁니다. */
    row.teamId = teamId;
    blocks[teamId].push(row);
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

  const queueId = num(info.queueId);
  const startMs = num(info.gameStartTimestamp) || num(info.gameCreation);
  const endMs = num(info.gameEndTimestamp) || (startMs ? startMs + num(info.gameDuration) * 1000 : 0);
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
