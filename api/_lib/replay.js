/* 솔랭 · 칼바람 리플레이 · 유튜브 영상 색인 (v3.65.0 · v3.67.39 mode/kda)
 *
 * 수아 님 집 Windows PC 의 '자동 녹화 봇'(work/dk-replay-bot)이 밤사이 5인 솔랭·칼바람 나락 리플레이를
 * 녹화해 유튜브(일부공개)에 올리고, 그 videoId 를 이 색인에 등록합니다.
 * 화면(전적·기록 > 솔로랭크)은 이 색인에 실제로 있는 판에만 '📺 리플레이' 칩을 그립니다.
 *  → 영상이 없는 판에는 아무 버튼도 생기지 않습니다(가짜 금지).
 *
 * 저장: Upstash Redis 해시 1개
 *   key   dk:replays            field matchId(예 KR_8501026055)   value JSON 1줄
 *   JSON  { m: matchId, v: videoId(11자), p: 선수 key, c: 챔피언(영문 key), t: 제목,
 *           d: 길이(초), y: 'unlisted'|'public'|'private', at: 등록 시각(ISO),
 *           mo: 'solo'|'aram' (없으면 'solo' — v3.67.39 이전 38편 호환), kd: 'K/D/A' (선택) }
 *   → parse() 는 화면·API 가 쓰는 { ...entry, mode: 'solo'|'aram', kda: 'K/D/A' } 를 돌려줍니다.
 *
 * 함수(Vercel Hobby 12개 한도)를 늘리지 않으려고 /api/solo 안에서 씁니다.
 *   GET  /api/solo?replays=1        → 전체 색인(봇이 '이미 올린 판'을 걸러낼 때)
 *   GET  /api/solo                  → 응답에 replays:{ matchId: 항목 } 를 함께 실어 화면이 바로 씀
 *   POST /api/solo  {action:'replay'} → 관리자 PIN(X-Admin-Pin) 확인 후 1건 등록
 */
const store = require('./store');
const { PLAYERS } = require('./players');

const KEY = 'dk:replays';
const LOG_KEY = 'dk:replays:log';
const KEEP_LOG = 300;

/* matchId 예: KR_8501026055 · NA1_5123456789 · EUW1_6789012345
 *  앞은 플랫폼(2~4자), 뒤는 숫자 gameId 입니다. */
const MATCH_RE = /^[A-Za-z]{2,4}[0-9]?_[0-9]{6,20}$/;
const VIDEO_RE = /^[A-Za-z0-9_-]{11}$/;

function isMatchId(v) { return MATCH_RE.test(String(v || '')); }
function isVideoId(v) { return VIDEO_RE.test(String(v || '')); }

/* matchId → LCU(리플레이 API)가 쓰는 숫자 gameId. 'KR_8501026055' → '8501026055' */
function gameIdOf(matchId) {
  const s = String(matchId || '');
  const i = s.lastIndexOf('_');
  return (i > 0 && /^[0-9]{6,20}$/.test(s.slice(i + 1))) ? s.slice(i + 1) : '';
}

function playerKeys() { return PLAYERS.map(function (p) { return p.key; }); }

function urlOf(videoId) { return 'https://www.youtube.com/watch?v=' + videoId; }

function clean(str, max) {
  return String(str == null ? '' : str).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
}

/* v3.67.39 — 리플레이 모드('solo' 솔로랭크 · 'aram' 칼바람 나락) 와 KDA.
 *  mode 가 없는 예전 38편은 'solo' 로 호환합니다. */
function normMode(v) {
  return String(v == null ? '' : v).trim().toLowerCase() === 'aram' ? 'aram' : 'solo';
}

/* 'K/D/A' (5/2/19) — 형식이 맞을 때만 저장, 아니면 빈 문자열 */
function normKda(v) {
  const s = String(v == null ? '' : v).trim();
  return /^\d{1,3}\/\d{1,3}\/\d{1,3}$/.test(s) ? s : '';
}

/* 저장 값(JSON 1줄) → 화면·API 가 쓰는 항목 */
function parse(field, raw) {
  if (!raw) return null;
  let o = null;
  try { o = JSON.parse(raw); } catch (e) { return null; }
  if (!o || !isVideoId(o.v)) return null;
  return {
    matchId: String(o.m || field),
    videoId: String(o.v),
    url: urlOf(String(o.v)),
    player: clean(o.p, 16),
    champion: clean(o.c, 32),
    title: clean(o.t, 140),
    durationSec: Number(o.d) > 0 ? Number(o.d) : 0,
    privacy: clean(o.y || 'unlisted', 10),
    uploadedAt: clean(o.at, 32),
    mode: normMode(o.mo != null ? o.mo : o.mode),
    kda: normKda(o.kd != null ? o.kd : o.kda)
  };
}

/* 여러 판을 한 번에 — HMGET 1회 (없는 판은 결과에서 빠집니다: null 자리 없음) */
async function mapFor(matchIds) {
  const ids = (matchIds || []).filter(isMatchId);
  if (!ids.length) return {};
  const raw = await store.hmget(KEY, ids);
  const out = {};
  for (let i = 0; i < ids.length; i++) {
    const entry = parse(ids[i], raw[i]);
    if (entry) out[ids[i]] = entry;
  }
  return out;
}

/* 전체 색인 — 봇의 백필 판단용. 판이 수백 개라도 JSON 한 번에 수십 KB 수준입니다. */
async function all() {
  const hash = await store.hgetall(KEY);
  const out = {};
  Object.keys(hash).forEach(function (field) {
    const entry = parse(field, hash[field]);
    if (entry) out[field] = entry;
  });
  return out;
}

/* 1건 등록. 입력은 봇이 보내는 그대로(느슨하게 받고 여기서 검증). */
async function register(input) {
  const body = input || {};
  const matchId = clean(body.matchId, 64);
  if (!isMatchId(matchId)) return { ok: false, error: 'matchId 형식이 올바르지 않아요' };
  const videoId = clean(body.videoId, 32);
  if (!isVideoId(videoId)) return { ok: false, error: 'videoId 는 11자여야 해요' };

  const player = clean(body.player, 16).toLowerCase();
  if (player && playerKeys().indexOf(player) < 0) return { ok: false, error: '없는 선수예요' };

  const prev = parse(matchId, await store.hget(KEY, matchId).catch(function () { return null; }));
  const entry = {
    m: matchId,
    v: videoId,
    p: player,
    c: clean(body.champion, 32),
    t: clean(body.title, 140),
    d: Number(body.durationSec) > 0 ? Math.round(Number(body.durationSec)) : 0,
    y: /^(public|private|unlisted)$/.test(String(body.privacy || '')) ? String(body.privacy) : 'unlisted',
    at: new Date().toISOString(),
    /* v3.67.39 — 칼바람 나락(mode:'aram') 과 KDA(선택). 없으면 솔로랭크('solo') · kda 없음 */
    mo: normMode(body.mode),
    kd: normKda(body.kda)
  };
  await store.hset(KEY, matchId, JSON.stringify(entry));

  /* 관리자 앱·진단용 기록(최근 300건만 남김) */
  try {
    await store.cmd(['LPUSH', LOG_KEY, JSON.stringify(entry)]);
    await store.cmd(['LTRIM', LOG_KEY, '0', String(KEEP_LOG - 1)]);
  } catch (e) { /* 기록은 없어도 등록은 성공 */ }

  return {
    ok: true,
    replaced: !!prev,
    entry: parse(matchId, JSON.stringify(entry))
  };
}

function remove(matchId) {
  if (!isMatchId(matchId)) return Promise.resolve({ ok: false, error: 'matchId 형식이 올바르지 않아요' });
  return store.hdel(KEY, matchId).then(function () { return { ok: true, matchId: matchId }; });
}

module.exports = {
  KEY, LOG_KEY, MATCH_RE, VIDEO_RE,
  isMatchId, isVideoId, gameIdOf, playerKeys, urlOf,
  normMode, normKda,
  mapFor, all, register, remove
};
