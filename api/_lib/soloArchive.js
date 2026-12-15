/* 솔로랭크 무제한 아카이브 (v3.67.14)
 *
 * 왜 필요한가 — '전적·기록' 탭의 솔로랭크 목록은 Riot Match-V5 에서 그때그때 받아 오는 값이라
 *   계정별로 30판까지만 볼 수 있었고('더 보기'도 50판에서 멈췄습니다), 50~60판쯤 지나면
 *   예전 판이 앱에서 사라졌습니다. 이제 끝난 판을 선수별 Hash 에 쌓아 두고, Riot 목록이
 *   모자라는 깊이에서만 아카이브를 읽어 그대로 이어 줍니다.
 *
 * 저장 모양
 *   dk:solo:archive:{player}      Hash  field = matchId · value = JSON 1줄
 *     값: matchId, d, t, ts, champ, champId, role, roleKey, win, kda, dur, perfect, acct{role,riotId}, region
 *   dk:solo:archive:idx:{player}  ZSet  score = ts(끝난 시각 ms) · member = matchId
 *     → 깊은 페이지를 '해시 전체 읽기(HGETALL)' 없이 이어 주려고 두는 색인입니다.
 *        아카이브가 수백 판이 되어도 한 페이지 응답은 2~3KB로 끝납니다(12-13 대역폭 소진 뒤 기준).
 *   · 만료 없음 — 계속 쌓입니다(끝난 판은 바뀌지 않으므로 덮어써도 같은 값).
 *   · KR 랭크 계정의 판만 넣습니다. 화면의 'KR 계정 전적 통합 · 솔로랭크 기준'과 같은 기준입니다.
 *
 * 비용(Upstash) 원칙
 *   · 쓰기 — 새 판이 감지됐을 때만 append(). 20판 묶음당 HSET 1 + ZADD 1(같은 값이면 덮어쓰기).
 *   · 읽기 — 홈·1~2페이지는 아예 읽지 않습니다(api/solo 의 Riot 목록으로 충분).
 *            깊은 페이지에서만 ZREVRANGE 1 + HMGET 1.
 *   · 판단 — "이미 있는 판"을 매번 확인하지 않습니다. 쓰기는 새 판이 감지된 자리(api/check 의
 *            새 경기 감지)와 1회 시딩에서만 일어나므로, 같은 판을 다시 쓰는 일 자체가 드뭅니다.
 */
const store = require('./store');

const HASH_PREFIX = 'dk:solo:archive:';
const IDX_PREFIX = 'dk:solo:archive:idx:';
const WRITE_CHUNK = 20;     /* Upstash REST 한 명령에 넣는 판 수 */

function keyOf(playerKey) {
  return HASH_PREFIX + String(playerKey || '').toLowerCase();
}
function idxKeyOf(playerKey) {
  return IDX_PREFIX + String(playerKey || '').toLowerCase();
}

/* 저장할 값만 골라 담습니다(화면이 쓰는 필드 그대로 · 군더더기 없이 1줄). */
function pick(row) {
  const acct = row && row.acct ? row.acct : {};
  return {
    matchId: String(row && row.matchId ? row.matchId : ''),
    d: row && row.d ? String(row.d) : '',
    t: row && row.t ? String(row.t) : '',
    ts: Number(row && row.ts) || 0,
    champ: row && row.champ ? String(row.champ) : '',
    champId: Number(row && row.champId) || 0,
    role: row && row.role ? String(row.role) : '',
    roleKey: row && row.roleKey ? String(row.roleKey) : '',
    win: !!(row && row.win),
    kda: row && row.kda ? String(row.kda) : '',
    dur: row && row.dur ? String(row.dur) : '',
    perfect: !!(row && row.perfect),
    acct: { role: acct.role === 'alt' ? 'alt' : 'main', riotId: acct.riotId ? String(acct.riotId) : '' },
    region: row && row.region ? String(row.region) : 'KR'
  };
}

/* 새 판을 아카이브에 남깁니다.
 *  rows : api/_lib/riot 의 전적 행(rowFromSummary 결과 + acct·region)
 *  반환 : { written, skipped }
 *  · matchId·ts 가 없는 행은 버립니다. 같은 호출 안의 중복 matchId 도 한 번만 씁니다. */
async function append(playerKey, rows) {
  const list = [];
  const seen = {};
  (rows || []).forEach(function (row) {
    const rec = pick(row);
    if (!rec.matchId || !rec.ts) return;
    if (seen[rec.matchId]) return;
    seen[rec.matchId] = true;
    list.push(rec);
  });
  if (!list.length) return { written: 0, skipped: 0 };

  const key = keyOf(playerKey);
  const zkey = idxKeyOf(playerKey);
  let written = 0;

  if (store.backend() === 'redis') {
    /* 한 명령에 여러 판(필드)을 넣어 명령 수를 아낍니다. ZADD 도 score member 쌍으로 한 번에. */
    for (let i = 0; i < list.length; i += WRITE_CHUNK) {
      const chunk = list.slice(i, i + WRITE_CHUNK);
      const hargs = ['HSET', key];
      const zargs = ['ZADD', zkey];
      chunk.forEach(function (rec) {
        hargs.push(rec.matchId, JSON.stringify(rec));
        zargs.push(String(rec.ts), rec.matchId);
      });
      try { await store.cmd(hargs); written += chunk.length; } catch (e) { /* 해시 실패는 다음 회차에 */ }
      try { await store.cmd(zargs); } catch (e) { /* 색인 실패는 rebuild 로 되살립니다 */ }
    }
    return { written: written, skipped: (rows || []).length - list.length };
  }

  /* 메모리 백엔드(로컬 검증) — store 도우미로 한 판씩 */
  for (let i = 0; i < list.length; i++) {
    const rec = list[i];
    try { await store.hset(key, rec.matchId, JSON.stringify(rec)); await store.zadd(zkey, rec.ts, rec.matchId); written++; } catch (e) {}
  }
  return { written: written, skipped: (rows || []).length - list.length };
}

/* 색인(ZSet)이 비었는데 해시에 판이 남아 있으면 해시를 훑어 색인을 다시 만듭니다.
 *  · HSET 만 성공하고 ZADD 가 실패한 회차가 있어도 스스로 낫게 하려는 장치입니다.
 *  · 아카이브가 아주 클 때는 비싼 작업이라 프로세스당 한 번만 시도합니다. */
let rebuildTried = false;
async function rebuildIndex(playerKey) {
  const key = keyOf(playerKey);
  const zkey = idxKeyOf(playerKey);
  let all = {};
  try { all = await store.hgetall(key); } catch (e) { all = {}; }
  let n = 0;
  for (const id of Object.keys(all)) {
    let rec = null;
    try { rec = JSON.parse(all[id]); } catch (e) { rec = null; }
    if (!rec || !rec.ts) continue;
    try { await store.zadd(zkey, rec.ts, rec.matchId || id); n++; } catch (e) {}
  }
  return n;
}

/* 깊은 페이지 한 장 — Riot 목록(riotRows)에 모자란 만큼을 아카이브에서 채웁니다.
 *  riotRows : 이번 요청에서 Riot 으로 받은 전적 행(최신순 · 이미 요약 캐시를 거친 값)
 *  start, count : 화면이 요청한 통합 목록 위치
 *  반환 : { page, hasMore, fromArchive }
 *   · 두 목록을 ts 내림차순으로 합치고(같은 판은 matchId 로 한 번) 그 위치를 잘라 냅니다.
 *   · 잘려 나간 판의 값만 HMGET 으로 읽습니다 — 해시 전체를 받지 않습니다. */
async function mergePage(playerKey, riotRows, start, count) {
  const need = Math.max(0, Number(start) || 0) + Math.max(1, Number(count) || 1);
  const rowsById = {};
  (riotRows || []).forEach(function (r) { if (r && r.matchId) rowsById[r.matchId] = r; });

  let idx = [];
  try { idx = await store.zrevrange(idxKeyOf(playerKey), 0, need, true); } catch (e) { idx = []; }
  if (!idx.length && !rebuildTried) {
    rebuildTried = true;
    try { if (await rebuildIndex(playerKey)) idx = await store.zrevrange(idxKeyOf(playerKey), 0, need, true); } catch (e) { idx = idx || []; }
  }
  if (!idx.length) return { page: [], hasMore: false, fromArchive: false };

  const seen = {};
  const items = [];
  (riotRows || []).forEach(function (r) {
    if (!r || !r.matchId || seen[r.matchId]) return;
    seen[r.matchId] = true;
    items.push({ id: r.matchId, ts: Number(r.ts) || 0 });
  });
  idx.forEach(function (e) {
    if (!e || !e.member || seen[e.member]) return;
    seen[e.member] = true;
    items.push({ id: e.member, ts: Number(e.score) || 0 });
  });
  /* multiacct 과 같은 정렬 — 최신(ts) 순, ts 가 같으면 matchId 큰 쪽이 먼저 */
  items.sort(function (a, b) {
    if (b.ts !== a.ts) return b.ts - a.ts;
    return String(b.id).localeCompare(String(a.id));
  });

  const window = items.slice(start, need);
  const missing = [];
  window.forEach(function (it) { if (!rowsById[it.id]) missing.push(it.id); });
  if (missing.length) {
    let raw = [];
    try { raw = await store.hmget(keyOf(playerKey), missing); } catch (e) { raw = []; }
    missing.forEach(function (id, i) {
      const v = raw[i];
      if (!v) return;
      try {
        const rec = JSON.parse(v);
        if (rec && rec.matchId) rowsById[rec.matchId] = rec;
      } catch (e) {}
    });
  }

  const page = [];
  window.forEach(function (it) { const r = rowsById[it.id]; if (r) page.push(r); });
  return { page: page, hasMore: items.length > need, fromArchive: true };
}

/* 아카이브 전체(진단·검증용) — ts 내림차순. 일상 경로에서는 쓰지 않습니다. */
async function readAll(playerKey) {
  let all = {};
  try { all = await store.hgetall(keyOf(playerKey)); } catch (e) { all = {}; }
  const rows = [];
  Object.keys(all).forEach(function (id) {
    try { const rec = JSON.parse(all[id]); if (rec && rec.matchId) rows.push(rec); } catch (e) {}
  });
  rows.sort(function (a, b) { return (Number(b.ts) || 0) - (Number(a.ts) || 0); });
  return rows;
}

/* 몇 판 쌓였는지 · 가장 최근/가장 오래된 판 (관리자 확인용 · 명령 3회) */
async function stats(playerKey) {
  const zkey = idxKeyOf(playerKey);
  let newest = null, oldest = null, count = 0;
  try {
    const top = await store.zrevrange(zkey, 0, 0, true);
    const bot = await store.zrange(zkey, 0, 0, true);
    newest = top[0] ? { matchId: top[0].member, ts: top[0].score } : null;
    oldest = bot[0] ? { matchId: bot[0].member, ts: bot[0].score } : null;
  } catch (e) {}
  try {
    count = store.backend() === 'redis'
      ? Number(await store.cmd(['ZCARD', zkey])) || 0
      : (await store.zrevrange(zkey, 0, -1, false)).length;
  } catch (e) { count = 0; }
  return { key: keyOf(playerKey), count: count, newest: newest, oldest: oldest };
}

module.exports = { append, mergePage, readAll, stats, rebuildIndex, keyOf, idxKeyOf, pick };
