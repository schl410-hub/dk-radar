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
    if (written) await invalidateRollup(playerKey);
    return { written: written, skipped: (rows || []).length - list.length };
  }

  /* 메모리 백엔드(로컬 검증) — store 도우미로 한 판씩 */
  for (let i = 0; i < list.length; i++) {
    const rec = list[i];
    try { await store.hset(key, rec.matchId, JSON.stringify(rec)); await store.zadd(zkey, rec.ts, rec.matchId); written++; } catch (e) {}
  }
  if (written) await invalidateRollup(playerKey);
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

/* ============================================================================
 * v3.67.34 — 인게임 챔피언 최근 판수 · 승률 · 성향 태그 롤업
 *
 * 홈 인게임 카드가 '이 챔피언으로 최근 몇 판 · 승률 · 성향 태그'를 보여 주려면 최근 60판을
 * 매 요청(/api/solo · 45초 캐시)마다 읽어야 합니다. 대신 선수별 소형 롤업 키에 합계를 접어 두고
 *   dk:solo:champ:{player}   (JSON · 12시간 TTL · 아카이브 append 때 삭제 → 다음 조회에 재계산)
 *  · 최근 20판(w20) 우선, 그 창에 그 챔피언이 없으면 최근 60판(w60)을 씁니다.
 *  · 재료: 아카이브 행(챔피언·승패·KDA·길이) + 30일 요약 캐시 dk:riot:mv5:{id}
 *          (팀 킬 → 킬관여율, cs → 분당 CS, challenges → 초반·라인전 지표)
 *  · 요약에 cs 가 없는 예전 판은 dk:solo:detail:{id} 캐시가 있을 때만 그 상세에서 CS 를 보탭니다.
 *  · 0판 · 데이터 부족이면 태그를 만들지 않습니다(가싹 수치 금지).
 * ============================================================================ */
const CHAMP_PREFIX = 'dk:solo:champ:';
const ROLLUP_TTL = 43200;       /* 12시간 · append 가 지웁니다 */
const ROLLUP_TTL_SHORT = 600;   /* 아카이브가 얇을 때(최근 목록으로 만든 롤업) 10분 */
const ROLLUP_N = 60;            /* 최근 60판 */
const ROLLUP_TOP = 20;          /* 먼저 보는 최근 20판 */
const MIN_TAG_GAMES = 2;        /* 성향 태그는 2판부터 */
const TAG_ORDER = ['soloKiller', 'teamfight', 'csMachine', 'earlyStrong', 'earlyWeak', 'laneEdge'];

function champKeyOf(playerKey) { return CHAMP_PREFIX + String(playerKey || '').toLowerCase(); }
function normChamp(name) { return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
async function invalidateRollup(playerKey) {
  try { await store.del(champKeyOf(playerKey)); } catch (e) {}
}

function blankAgg() {
  return { n: 0, w: 0, k: 0, d: 0, a: 0, cs: 0, csS: 0, csN: 0, tk: 0, tkN: 0, eS: 0, eN: 0, eP: 0, eG: 0, lS: 0, lN: 0, lP: 0, lG: 0, cS: 0, cN: 0, ms: [] };
}

function parseKda(str) {
  const p = String(str || '').split('/').map(Number);
  return { k: p[0] || 0, d: p[1] || 0, a: p[2] || 0 };
}
function secsOf(dur) {
  const m = /^(\d+):(\d{1,2})$/.exec(String(dur || ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
}
function addAgg(agg, m) {
  agg.n++;
  if (m.win) agg.w++;
  agg.k += m.k; agg.d += m.d; agg.a += m.a;
  if (m.cs != null) { agg.cs += m.cs; agg.csS += m.sec || 0; agg.csN++; }
  else if (m.id) agg.ms.push(m.id);
  if (m.tk != null) { agg.tk += m.tk; agg.tkN++; }
  if (m.early != null) { agg.eS += m.early; agg.eN++; if (m.early > 0) agg.eP++; if (m.early < 0) agg.eG++; }
  if (m.lane != null) { agg.lS += m.lane; agg.lN++; if (m.lane > 0) agg.lP++; if (m.lane < 0) agg.lG++; }
  if (m.csAdv != null) { agg.cS += m.csAdv; agg.cN++; }
}

/* 요약 참가자 10명 중 이 선수 찾기 — PUUID 가 있으면 그것으로, 없으면 챔피언·KDA·승패로. */
function pickMe(summary, row, puuids) {
  const ps = summary && Array.isArray(summary.participants) ? summary.participants : null;
  if (!ps || !ps.length) return null;
  if (puuids && puuids.length) {
    for (let i = 0; i < ps.length; i++) if (ps[i] && puuids.indexOf(ps[i].puuid) >= 0) return ps[i];
  }
  const kd = parseKda(row.kda);
  const rc = normChamp(row.champ);
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    if (!p || normChamp(p.championName) !== rc) continue;
    if ((Number(p.kills) || 0) !== kd.k || (Number(p.assists) || 0) !== kd.a) continue;
    if (!!p.win !== !!row.win) continue;
    return p;
  }
  return null;
}

/* 아카이브 최근 60판(+ 옵션으로 받은 최근 목록)으로 롤업을 만듭니다. */
async function buildRollup(playerKey, opts) {
  const o = opts || {};
  const puuids = Array.isArray(o.puuids) ? o.puuids.filter(Boolean) : [];
  let archRows = [];
  try {
    const idx = await store.zrevrange(idxKeyOf(playerKey), 0, ROLLUP_N - 1, true);
    if (idx.length) {
      const raw = await store.hmget(keyOf(playerKey), idx.map(function (e) { return e.member; }));
      idx.forEach(function (e, i) {
        if (!raw[i]) return;
        try { const rec = JSON.parse(raw[i]); if (rec && rec.matchId) archRows.push(rec); } catch (err) {}
      });
    }
  } catch (e) { archRows = []; }

  const byId = {};
  archRows.forEach(function (r) { if (r && r.matchId) byId[r.matchId] = r; });
  (o.rows || []).forEach(function (r) { if (r && r.matchId && !byId[r.matchId]) byId[r.matchId] = r; });
  const list = Object.keys(byId).map(function (k) { return byId[k]; })
    .filter(function (r) { return r && r.ts && r.champ; })
    .sort(function (a, b) { return (Number(b.ts) || 0) - (Number(a.ts) || 0); })
    .slice(0, ROLLUP_N);
  if (!list.length) return null;

  /* 판 요약은 MGET 1회 — 진행 중 요청이 이미 받아 둔 것(collected)을 먼저 씁니다. */
  let sums = [];
  try { sums = await store.getJSONMany(list.map(function (r) { return 'dk:riot:mv5:' + r.matchId; })); } catch (e) { sums = []; }
  const collected = o.summaries || null;
  const roll = { v: 1, at: Date.now(), n: 0, arch: archRows.length, w20: {}, w60: {} };
  list.forEach(function (row, i) {
    const ck = normChamp(row.champ);
    if (!ck) return;
    const summary = (collected && collected[row.matchId]) || sums[i] || null;
    const me = pickMe(summary, row, puuids);
    const kd = parseKda(row.kda);
    let tk = null, cs = null, early = null, lane = null, csAdv = null;
    if (me) {
      if (typeof me.kills === 'number') kd.k = me.kills;
      if (typeof me.deaths === 'number') kd.d = me.deaths;
      if (typeof me.assists === 'number') kd.a = me.assists;
      if (me.teamId) {
        let t = 0;
        summary.participants.forEach(function (p) { if (p && p.teamId === me.teamId) t += Number(p.kills) || 0; });
        tk = t;
      }
      if (typeof me.cs === 'number') cs = me.cs;
      if (typeof me.earlyAdv === 'number') early = me.earlyAdv;
      if (typeof me.laneAdv === 'number') lane = me.laneAdv;
      if (typeof me.csAdv === 'number') csAdv = me.csAdv;
    }
    const m = { id: row.matchId, win: !!row.win, k: kd.k, d: kd.d, a: kd.a, sec: secsOf(row.dur), tk: tk, cs: cs, early: early, lane: lane, csAdv: csAdv };
    roll.n++;
    (roll.w60[ck] = roll.w60[ck] || blankAgg()); addAgg(roll.w60[ck], m);
    if (i < ROLLUP_TOP) { (roll.w20[ck] = roll.w20[ck] || blankAgg()); addAgg(roll.w20[ck], m); }
  });
  return roll;
}

async function loadRollup(playerKey, opts) {
  let roll = null;
  try { roll = await store.getJSON(champKeyOf(playerKey)); } catch (e) { roll = null; }
  if (roll && roll.v === 1 && roll.w60 && roll.w20) return roll;
  roll = await buildRollup(playerKey, opts);
  if (roll) {
    try { await store.setJSON(champKeyOf(playerKey), roll, roll.arch >= 20 ? ROLLUP_TTL : ROLLUP_TTL_SHORT); } catch (e) {}
  }
  return roll;
}

/* 요약에 cs 가 없는 예전 판은 10명 상세 캐시(dk:solo:detail)에서 CS 를 보탭니다 (그 챔피언 판만 · 12개까지 · 6시간에 한 번). */
async function patchCsFromDetail(agg, puuids) {
  const ids = (agg.ms || []).slice(0, 12);
  agg.msAt = Date.now();
  if (!ids.length) return false;
  let dets = [];
  try { dets = await store.getJSONMany(ids.map(function (id) { return 'dk:solo:detail:' + id; })); } catch (e) { return false; }
  const left = [];
  let changed = false;
  ids.forEach(function (id, i) {
    const d = dets[i];
    let fm = null;
    if (d) {
      ['blue', 'red'].forEach(function (side) {
        const b = d[side];
        if (!b || fm) return;
        (b.players || []).forEach(function (pl) {
          if (fm || !pl) return;
          if (puuids && puuids.length && pl.puuid && puuids.indexOf(pl.puuid) >= 0) fm = { pl: pl, dur: d.duration };
        });
      });
    }
    if (fm && typeof fm.pl.cs === 'number' && fm.pl.cs > 0) {
      agg.cs = (agg.cs || 0) + fm.pl.cs;
      agg.csS = (agg.csS || 0) + (Number(fm.dur) || 0);
      agg.csN = (agg.csN || 0) + 1;
      changed = true;
    } else {
      left.push(id);
    }
  });
  agg.ms = left;
  return changed;
}

/* 롤업 합계 → 성향 태그 (최대 2개 · 강점 good / 약점 weak) */
function tagsOf(agg) {
  const out = [];
  if (!agg || !(agg.n >= MIN_TAG_GAMES)) return [];
  const ka = (agg.k || 0) + (agg.a || 0);
  const solo = ka > 0 ? (agg.k || 0) / ka : 0;
  const kp = agg.tkN >= 2 && agg.tk > 0 ? ka / agg.tk : null;
  const cspm = agg.csN >= 2 && agg.csS > 0 ? agg.cs / (agg.csS / 60) : null;
  if (solo >= 0.55 && (kp == null || kp >= 0.18)) out.push({ key: 'soloKiller', kind: 'good' });
  if (kp != null && kp >= 0.55) out.push({ key: 'teamfight', kind: 'good' });
  if (cspm != null && cspm >= 8.0) out.push({ key: 'csMachine', kind: 'good' });
  if (agg.eN >= 2) {
    const pos = agg.eP / agg.eN, neg = agg.eG / agg.eN;
    if (neg >= 0.6) out.push({ key: 'earlyWeak', kind: 'weak' });
    if (pos >= 0.6) out.push({ key: 'earlyStrong', kind: 'good' });
  }
  if (agg.lN >= 2) {
    const lpos = agg.lP / agg.lN;
    if (lpos >= 0.6) out.push({ key: 'laneEdge', kind: 'good' });
  } else if (agg.cN >= 2) {
    const avg = agg.cS / agg.cN;
    if (avg >= 15) out.push({ key: 'laneEdge', kind: 'good' });
  }
  /* 우선순위 고정 — 시안과 같은 순서(솔로킬러 → 한타형 → CS 머신 → 초반 → 라인전) */
  out.sort(function (x, y) { return TAG_ORDER.indexOf(x.key) - TAG_ORDER.indexOf(y.key); });
  return out.slice(0, 2);
}

/* 인게임 챔피언 하나의 최근 성적 — { n, w, wr(소수1자리 %), tags[], scope } 또는 null */
async function champStats(playerKey, champName, opts) {
  const ck = normChamp(champName);
  if (!ck) return null;
  const puuids = (opts && Array.isArray(opts.puuids)) ? opts.puuids : [];
  const roll = await loadRollup(playerKey, opts);
  if (!roll) return { n: 0, w: 0, wr: null, tags: [], scope: 0 };
  const a20 = roll.w20 && roll.w20[ck];
  const a60 = roll.w60 && roll.w60[ck];
  let agg = null, scope = 0;
  if (a20 && a20.n > 0) { agg = a20; scope = ROLLUP_TOP; }
  else if (a60 && a60.n > 0) { agg = a60; scope = ROLLUP_N; }
  if (!agg) return { n: 0, w: 0, wr: null, tags: [], scope: 0 };
  if (agg.ms && agg.ms.length && agg.csN < agg.n && !(agg.msAt && Date.now() - agg.msAt < 6 * 3600000)) {
    await patchCsFromDetail(agg, puuids);
    try { await store.setJSON(champKeyOf(playerKey), roll, ROLLUP_TTL); } catch (e) {}
  }
  return {
    n: agg.n, w: agg.w,
    wr: Math.round((agg.w / agg.n) * 1000) / 10,
    tags: tagsOf(agg),
    scope: scope
  };
}

module.exports = { append, mergePage, readAll, stats, rebuildIndex, keyOf, idxKeyOf, pick, champStats, normChamp, tagsOf, CHAMP_PREFIX };
