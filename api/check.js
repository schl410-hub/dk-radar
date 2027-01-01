/* GET·POST /api/check — 주기 점검(크론)
 *
 *  1) DK 공식 경기: 다음 경기가 새로 잡히면 / 시작 40분 전이면 푸시
 *  2) 5인 솔로랭크: 새로 끝난 랭크 게임이 있으면 그 선수를 켜 둔 기기에 푸시
 *  3) 5인 라이브 방송: 꺼져 있다가 방송을 켜면(SOOP·CHZZK) '방송 시작' 푸시
 *  4) 5인 인게임: 새 게임에 들어가면 '🔴 게임 시작'(Spectator-V5 · dk:state.ingame 으로 중복 방지)
 *     알림 대상은 prefs.ingame 이 있으면 그것을, 없으면 선수별 솔랭 알림(prefs.solo)을 따릅니다.
 *  5) 선수별 알림(v3.20.0): 솔랭·인게임은 prefs.solo, 방송·방송국 공지는 prefs.show 목록에 든 선수만 보냅니다.
 *     prefs.show 가 없는 예전 기기는 예전처럼 모든 선수 알림을 받습니다(기존 구독자 영향 없음).
 *
 * 부르는 곳 : Vercel Cron(하루 1회) + 외부 크론(1분 간격 권장, 예: cron-job.org)
 * 보호      : CHECK_SECRET(또는 CRON_SECRET) 이 있으면 Bearer 토큰 또는 ?token= 이 필요합니다.
 * 검증      : ?dry=1 이면 실제 발송 없이 보낼 내용만 돌려줍니다.
 *            ?only=official|solo|live|ingame|notices 로 일부 점검만 돌릴 수 있고,
 *            ?only=solo,ingame 처럼 콤마로 여러 개를 고를 수 있습니다.
 *            ?fresh=1 이면 주기 제한(아래)을 무시하고 전부 다시 점검합니다.
 *
 * 1분 주기 부하 (2026-12-01):
 *  - 솔랭·인게임은 매분 돌아도 Riot 개인 키 한도(20req/1s · 100req/2m) 안입니다(약 10req/분, PUUID·경기 상세는 캐시).
 *  - 라이브 방송은 SOOP·CHZZK 공개 API 8곳을 병렬 조회(실측 0.6초)하므로 매분 확인합니다 — 방송 시작 알림이 빨라야 해서입니다.
 *  - 공식 일정(lolesports)은 2분에 한 번, SOOP 방송국 공지 3곳은 5분에 한 번만 확인합니다(알림 지연은 최대 2분·5분).
 *    건너뛴 회차는 응답에 status:'throttled' 로 표시합니다. 관리자 '지금 바로 점검'·?dry=1·?only=… 는 제한을 무시합니다.
 *
 * 관리자 화면의 '지금 바로 점검'은 api/config.js 가 이 파일의 runCheck() 를 직접 부릅니다.
 * 실제 발송이 있으면 dk:pushlog 에 { at, type, title, sent, targets, failed, gone } 를 남기고(최근 15건),
 * dk:pushstats 에 날짜별 성공/실패/410 건수를 더합니다(최근 14일 · 관리자 v2 성공률 그래프),
 * dk:stats:daily 에 오늘 구독자 수와 최근 7일 기록을 갱신합니다.
 *
 * 6) 예약 발송(2026-12-02, 관리자 v2): 관리자 화면에서 예약한 알림(dk:push-schedule)이
 *    시간이 되면 여기서 실제로 발송합니다. 발송 직전에 'sending' 으로 표시해 두 번 나가지 않게 합니다.
 * 7) 🗳️ SLL 멸망전 투표 마감 알림(2026-12-09 하루 · v3.57.2): 23:00~23:29 에 '마감 1시간 전',
 *    23:30~23:59 에 '마감 30분 전' — dk:sll2026w:1h · :30m 키로 각 1회만, 대상은 도란 공지 구독자.
 * 8) 🗃️ 솔로랭크 아카이브(v3.67.14): 새로 끝난 판을 선수별 Hash(dk:solo:archive:{player})에 남깁니다.
 *    '새 경기 감지' 자리에서만 쓰고(이미 본 판은 다시 쓰지 않음), 평소 회차에는 읽지 않습니다.
 *    쌓인 판은 /api/solo 가 깊은 페이지에서만 읽어 '더 보기'를 이어 줍니다(api/_lib/soloArchive.js).
 */
const { json, fail, header } = require('./_lib/http');
const store = require('./_lib/store');
const push = require('./_lib/push');
const pushlog = require('./_lib/pushlog');
const subslog = require('./_lib/subslog');
const schedule = require('./_lib/schedule');
const notiflog = require('./_lib/notiflog');
const stats = require('./_lib/stats');
const riot = require('./_lib/riot');
const { PLAYERS } = require('./_lib/players');
const accountsLib = require('./_lib/accounts');
const { getDkOfficial } = require('./_lib/official');
const { getLive } = require('./_lib/live');
const { loadProIndex } = require('./_lib/pros');
const { buildLiveGame, queueKey } = require('./_lib/ingame');
const { championKey, championIcon, championSplash } = require('./_lib/champions');
const { stationNotice } = require('./_lib/soop-notice');
const notiftext = require('./_lib/notiftext');
const weekly = require('./_lib/weekly');   /* v3.64.0 주간 한정 히든 — 월 19:30 오픈 30분 전 알림 */
const titletr = require('./_lib/titletr');
const spoiler = require('./_lib/spoiler');
const subsmeta = require('./_lib/subsmeta');   /* v3.65.3 구독자 수 요약(작은 키) — 목록 전체 읽기 제거 */
const subidx = require('./_lib/subidx');      /* v3.67.4 기기별 사본 — 만료 정리 때 같이 지움 */
const soloArchive = require('./_lib/soloArchive');   /* v3.67.14 솔로랭크 무제한 아카이브 */

const STATE_KEY = 'dk:state';
const NOTICE_KEY = 'dk:state.notices';
const SUBS_KEY = 'dk:subs';
const SOON_MS = 40 * 60 * 1000; /* 경기 시작 40분 전 알림 */
/* v3.67.30 — dk:lastcheck(관리자 '최근 점검')는 5분에 1회만 씁니다(관리자 '지금 바로 점검'·force 는 바로). */
const LASTCHECK_MIN_MS = 5 * 60 * 1000;
/* v3.67.42 — 칼바람 인게임 감지 힌트(6시간). GET /api/solo?aram=1 이 이 계정을 먼저 조회합니다. */
const ARAM_HINT_KEY_PREFIX = 'dk:aram:hint:';
const ARAM_HINT_TTL = 6 * 3600;
/* v3.67.44 — ❄️ 칼바람(450·2400 증강 칼바람 포함) 인게임 기록.
 *  Riot Match-V5 는 증강 칼바람(ARAM: Mayhem · queue 2400) 경기 상세를 403 으로 막아(의도된 비공개) 끝나면
 *  경기 번호를 다시 찾을 수 없습니다. 그래서 Spectator-V5 로 인게임을 감지한 순간 경기 번호·챔피언·시작 시각을
 *  dk:aram:live_log 에 남기고, 인게임이 풀리면(경기 종료) endTs·durationSec 을 채웁니다.
 *  /api/solo?aram=1 이 종료된 기록만 Match-V5 queue 450 목록과 합쳐 내려줍니다.
 *  · JSON 배열 1개 키(최대 20건 · TTL 14일) — 쓰기는 판 시작·종료 때만(평상시 Redis 명령 0개). */
const ARAM_LIVE_LOG_KEY = 'dk:aram:live_log';
const ARAM_LIVE_LOG_TTL = 14 * 86400;
const ARAM_LIVE_LOG_MAX = 20;

function aramMatchId(region, gameId) {
  const r = String(region || 'KR').toUpperCase();
  const prefix = r === 'NA' ? 'NA1_' : (r === 'EUW' ? 'EUW1_' : 'KR_');
  return prefix + String(gameId || '');
}

function aramDurationSec(startTs, endTs) {
  const a = Number(startTs) || 0;
  const b = Number(endTs) || 0;
  if (!a || !b || b <= a) return 0;
  return Math.min(86400, Math.round((b - a) / 1000));
}

/* 판 시작(또는 배포 직후 이미 진행 중이던 판 따라잡기) — 같은 matchId+player 는 한 번만. */
async function aramLiveOpen(entry) {
  if (!entry || !entry.matchId || !entry.player) return;
  try {
    const raw = await store.getJSON(ARAM_LIVE_LOG_KEY);
    const list = Array.isArray(raw) ? raw.slice() : [];
    let found = false;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e && e.matchId === entry.matchId && e.player === entry.player) {
        list[i] = Object.assign({}, e, entry, { endTs: e.endTs || 0, durationSec: e.durationSec || 0 });
        found = true;
        break;
      }
    }
    if (!found) list.unshift(entry);
    await store.setJSON(ARAM_LIVE_LOG_KEY, list.slice(0, ARAM_LIVE_LOG_MAX), ARAM_LIVE_LOG_TTL);
  } catch (e) { /* 기록 실패는 알림 발송에 영향을 주지 않습니다 */ }
}

/* 경기 종료 감지 — endTs·durationSec 을 한 번만 채웁니다(이미 닫힌 판은 쓰지 않음). */
async function aramLiveClose(matchId, playerKey, endTs, startTs) {
  if (!matchId || !playerKey) return;
  const end = Number(endTs) || Date.now();
  try {
    const raw = await store.getJSON(ARAM_LIVE_LOG_KEY);
    if (!Array.isArray(raw) || !raw.length) return;
    let changed = false;
    const list = raw.map(function (e) {
      if (!e || e.matchId !== matchId || e.player !== playerKey) return e;
      if (e.endTs) return e;
      const st = Number(e.startTs) || Number(startTs) || 0;
      changed = true;
      return Object.assign({}, e, { endTs: end, durationSec: aramDurationSec(st, end) });
    });
    if (changed) await store.setJSON(ARAM_LIVE_LOG_KEY, list, ARAM_LIVE_LOG_TTL);
  } catch (e) {}
}

/* v3.67.48 — 🏟️ 아레나(1700/1710/1740/1750 · CHERRY) 인게임 기록.
 *  증강 칼바람과 같은 방식(Spectator-V5 인게임 감지 → 판 시작에 open · 끝나면 close)으로
 *  dk:arena:live_log 에 경기 번호·챔피언·시작 시각·종료 시각을 남깁니다.
 *  /api/solo?arena=1 이 종료된 기록을 전적·기록 목록에 합칩니다. 결과 알림은 보내지 않습니다(기존 queue=420 유지).
 *  · JSON 배열 1개 키(최대 30건 · TTL 14일) — 쓰기는 판 시작·종료 때만(평상시 Redis 명령 0개). */
const ARENA_LIVE_LOG_KEY = 'dk:arena:live_log';
const ARENA_LIVE_LOG_TTL = 14 * 86400;
const ARENA_LIVE_LOG_MAX = 30;

async function arenaLiveOpen(entry) {
  if (!entry || !entry.matchId || !entry.player) return;
  try {
    const raw = await store.getJSON(ARENA_LIVE_LOG_KEY);
    const list = Array.isArray(raw) ? raw.slice() : [];
    let found = false;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e && e.matchId === entry.matchId && e.player === entry.player) {
        list[i] = Object.assign({}, e, entry, { endTs: e.endTs || 0, durationSec: e.durationSec || 0 });
        found = true;
        break;
      }
    }
    if (!found) list.unshift(entry);
    await store.setJSON(ARENA_LIVE_LOG_KEY, list.slice(0, ARENA_LIVE_LOG_MAX), ARENA_LIVE_LOG_TTL);
  } catch (e) { /* 기록 실패는 알림 발송에 영향을 주지 않습니다 */ }
}

async function arenaLiveClose(matchId, playerKey, endTs, startTs) {
  if (!matchId || !playerKey) return;
  const end = Number(endTs) || Date.now();
  try {
    const raw = await store.getJSON(ARENA_LIVE_LOG_KEY);
    if (!Array.isArray(raw) || !raw.length) return;
    let changed = false;
    const list = raw.map(function (e) {
      if (!e || e.matchId !== matchId || e.player !== playerKey) return e;
      if (e.endTs) return e;
      const st = Number(e.startTs) || Number(startTs) || 0;
      changed = true;
      return Object.assign({}, e, { endTs: end, durationSec: aramDurationSec(st, end) });
    });
    if (changed) await store.setJSON(ARENA_LIVE_LOG_KEY, list, ARENA_LIVE_LOG_TTL);
  } catch (e) {}
}

/* v3.57.2 — 🗳️ SOOP 멸망전(SLL) 투표 마감 알림 (2026-12-09 하루만)
 *  수아 님 확정: "끝나기 1시간 전(23:00), 30분 전(23:30)에 알림이 울리게"
 *   · 12/09 23:00~23:29 에 1건, 23:30~23:59 에 1건 — Redis 키(dk:sll2026w:1h · :30m)로 딱 1회만
 *   · 대상: 방송국 공지 알림과 같은 기준(공지 알림을 끄지 않았고, 도란을 끄지 않은 기기 = 도란 구독자 + 전체 구독자)
 *   · 시간이 지나면(12/10 0시) 스스로 아무 것도 하지 않습니다. */
const SLL = {
  date: '2026-12-09',
  url: 'https://gamevote.sooplive.com/?idx=157',
  player: 'doran',
  keys: { '1h': 'dk:sll2026w:1h', '30m': 'dk:sll2026w:30m' },
  keepSec: 14 * 86400
};
/* 1분 주기 점검에서 바깥 API를 너무 자주 치지 않도록 두 가지만 간격을 둡니다.
 *  - 공식 일정(lolesports) 2분: '경기 40분 전' 알림은 최대 2분 늦어도 충분합니다.
 *  - SOOP 방송국 공지 5분: 공지 알림은 전적·인게임보다 급하지 않습니다. */
const OFFICIAL_MIN_MS = 2 * 60 * 1000;
const NOTICE_MIN_MS = 5 * 60 * 1000;
/* PUUID 캐시 키·조회는 api/_lib/accounts.js 가 24계정 단위로 관리합니다(키 지문 포함). */

function authorize(req, url) {
  const secret = process.env.CHECK_SECRET || process.env.CRON_SECRET || '';
  if (!secret) return { ok: true, mode: 'open' };
  const bearer = String(header(req, 'authorization') || '').replace(/^Bearer\s+/i, '').trim();
  const given = bearer || url.searchParams.get('token') || '';
  return given === secret ? { ok: true, mode: 'secret' } : { ok: false, mode: 'secret' };
}

/* ?only=solo,ingame 처럼 콤마로 여러 점검을 고를 수 있습니다. */
function parseOnly(value) {
  return String(value || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
}

/* 마지막으로 시도한 시각(attemptedAt) 또는 성공 시각(checkedAt) 기준으로 돌 때가 됐는지 */
function dueFor(rec, minMs) {
  const at = Date.parse((rec && (rec.attemptedAt || rec.checkedAt)) || 0) || 0;
  return !at || (Date.now() - at) >= minMs;
}

async function loadSubs() {
  try {
    const subs = await store.getJSON(SUBS_KEY);
    return Array.isArray(subs) ? subs : [];
  } catch (e) { return []; }
}

/* v3.65.3 — 구독자 목록 지연 로딩.
 *  예전에는 1분 크론이 맨 앞에서 무조건 dk:subs(구독자 810명 ≈ 0.5MB)를 읽어
 *  하루 700MB 가까이 대역폭을 썼습니다. 이제 '실제로 알림을 보낼 때'(broadcast)만 읽습니다.
 *  · 배열을 그대로 넘기는 예전 호출(도구·검증 스크립트)도 그대로 받습니다.
 *  · 함수(getSubs)로 넘기면 그때 처음 읽고, 한 회차 안에서는 한 번만 읽습니다. */
function subsList(value) {
  if (typeof value === 'function') return Promise.resolve().then(value);
  return Promise.resolve(Array.isArray(value) ? value : []);
}

/* 선수별 '방송·공지' 알림 (v3.20.0)
 *  - prefs.show 가 있으면 그 목록에 든 선수만 보냅니다(앱에서 선수별로 껐을 때).
 *  - prefs.show 가 없는 예전 기기는 지금까지처럼 모든 선수를 받습니다. */
function showOn(prefs, key) {
  if (!prefs) return true;
  if (!Array.isArray(prefs.show)) return true;
  return prefs.show.indexOf(key) > -1;
}

/* 푸시는 기기 수만큼 '기다리는' 일이라 순차 발송은 450대에 15~20초가 걸립니다.
 * 1분 주기 점검에서 그 시간이 겹치지 않도록, 동시에 최대 PUSH_CONCURRENCY 대까지만 보내는
 * 워커 풀로 병렬 발송합니다(450~530대 실측 1~2초). 집계와 pushlog 기록은 예전과 같습니다. */
const PUSH_CONCURRENCY = 50;

async function sendMany(targets, payload) {
  const results = new Array(targets.length);
  let next = 0;
  const workers = Math.min(PUSH_CONCURRENCY, targets.length);
  async function worker() {
    for (;;) {
      const i = next++;
      if (i >= targets.length) return;
      const sub = targets[i];
      try {
        results[i] = await push.send(sub, payload);
      } catch (e) {
        results[i] = { status: 'error', code: (e && e.statusCode) || 0, message: String((e && e.message) || e).slice(0, 120) };
      }
    }
  }
  const pool = [];
  for (let i = 0; i < workers; i++) pool.push(worker());
  await Promise.all(pool);
  return results;
}

/* 구독 언어 — api/subscribe.js 가 저장한 sub.lang. 지원하지 않는 값·미기록(구독 44대)은 'ko'.
 * (v3.39.0: 예전에는 이 값을 저장만 하고 발송에 쓰지 않아 모두 한국어 알림을 받았습니다.) */
function langOf(sub) {
  const l = String((sub && sub.lang) || '').toLowerCase();
  return notiftext.LANGS.indexOf(l) > -1 ? l : 'ko';
}

/* v3.55.0 — 방송 제목·공지 제목을 번역할 언어 목록.
 *  구독 기기가 실제로 쓰는 한국어 외 언어만 옮깁니다(쓰는 사람 없는 언어를 위해 호출하지 않게). */
function langsFor(subs) {
  const seen = {};
  (subs || []).forEach(function (s) {
    const l = langOf(s);
    if (l !== 'ko') seen[l] = 1;
  });
  return Object.keys(seen);
}

/* payload 는 고정 객체(관리자 공지·예약 발송처럼 사람이 쓴 글)이거나,
 *  function(lang) → {title, body, lang, …} 인 언어별 빌더입니다. */
function payloadFor(payload, lang) {
  const row = typeof payload === 'function' ? payload(lang) : payload;
  const out = Object.assign({}, row || {});
  if (!out.lang) out.lang = typeof payload === 'function' ? lang : 'ko';
  return out;
}

/* v3.58.0 🙈 스포일러 방지 — opts.result 가 true 인 '결과' 알림(솔랭 결과·공식 경기 결과)은
 *  구독자가 스포일러 방지를 켜 두었으면(prefs.spoilerBlock === true) 발송 목록에서 뺍니다.
 *  경기 시작·일정(officialNew·officialSoon)과 방송·공지 알림은 그대로 나갑니다.
 *  필터는 매 발송 직전에 저장된 구독 설정으로 다시 확인하므로, 설정을 바꾼 뒤 예약된 알림도 안전합니다. */
async function broadcast(subs, matchPref, payload, dry, opts) {
  const isResult = !!(opts && opts.result);
  /* v3.65.3 — 여기서 처음 구독자 목록을 읽습니다(알림을 보낼 때만). */
  const list = await subsList(subs);
  const all = list.filter(function (s) { return s && s.prefs && matchPref(s.prefs); });
  const targets = isResult ? all.filter(function (s) { return !spoiler.resultBlocked(s.prefs); }) : all;
  const spoilerSkipped = isResult ? all.length - targets.length : 0;
  const sent = [];
  const gone = [];
  const errors = [];
  /* 관리자 기록·지난 알림함은 한국어 원문 한 벌로 남깁니다(앱이 화면 언어로 다시 그립니다). */
  const koPayload = payloadFor(payload, 'ko');
  if (dry || process.env.PUSH_DRY_RUN === '1' || !push.ready()) {
    const langs = {};
    targets.forEach(function (s) { const l = langOf(s); langs[l] = (langs[l] || 0) + 1; });
    return {
      targets: targets.length,
      sent: dry || process.env.PUSH_DRY_RUN === '1' ? 0 : 0,
      dryRun: true,
      pushReady: push.ready(),
      gone: [],
      errors: [],
      langs: langs,
      spoilerSkipped: spoilerSkipped,
      preview: koPayload
    };
  }
  const startedAt = Date.now();
  /* 언어별로 묶어 그 언어의 문구로 보냅니다 — 10개 언어여도 sendMany 는 언어 수만큼만 돌고,
   * 기기 수만큼의 병렬 발송은 언어 그룹 안에서 그대로 유지됩니다. */
  const groups = {};
  targets.forEach(function (s) {
    const l = langOf(s);
    (groups[l] = groups[l] || []).push(s);
  });
  const langs = {};
  for (let gi = 0; gi < notiftext.LANGS.length; gi++) {
    const l = notiftext.LANGS[gi];
    const group = groups[l];
    if (!group || !group.length) continue;
    const results = await sendMany(group, payloadFor(payload, l));
    let ok = 0;
    for (let i = 0; i < results.length; i++) {
      const sub = group[i];
      const r = results[i] || { status: 'error' };
      if (r.status === 'sent') { sent.push(sub.id); ok++; }
      else if (r.status === 'gone') gone.push(sub.id);
      else errors.push({ id: sub.id, status: r.status, code: r.code || 0, lang: l });
    }
    langs[l] = { targets: group.length, sent: ok };
  }
  /* 만료(410 Gone) 구독은 30일 기억해 둡니다(dk:push:gone:{id}).
   * 지금은 아래 '사라진 구독 정리'에서 목록에서 지우기만 해서, 앱이 브라우저에 남은
   * 만료 구독을 다시 보내면 서버가 그대로 저장해 버렸습니다(영원히 알림 없음).
   * 이 기록이 있으면 /api/subscribe 가 renew:true 로 답해 앱이 새 구독을 받습니다. */
  if (gone.length) {
    try { await Promise.all(gone.map(function (id) { return push.markGone(id); })); } catch (e) { /* 기록 실패가 발송 결과를 바꾸지 않게 */ }
  }
  const tookMs = Date.now() - startedAt;
  /* 실제로 시도한 알림만 기록합니다 (테스트·미리보기 제외).
   * 실패·410 건수는 관리자 v2 의 '최근 발송 이력'과 7일 성공률에 그대로 쓰입니다. */
  if (sent.length || errors.length || gone.length) {
    try {
      await pushlog.record({
        at: new Date().toISOString(),
        type: koPayload.kind || 'etc',
        title: koPayload.title || '',
        sent: sent.length,
        targets: targets.length,
        failed: errors.length,
        gone: gone.length
      });
    } catch (e) { /* 기록 실패가 발송 결과를 바꾸지 않게 */ }
    try {
      await pushlog.bump({ sent: sent.length, failed: errors.length, gone: gone.length });
    } catch (e) { /* 집계 실패도 발송 결과를 바꾸지 않게 */ }
    /* v3.24.0 지난 알림 보관함 — 팬이 앱에서 다시 볼 수 있게 7일간 남깁니다.
     * 성공/실패 수치는 여기로 넘기지 않습니다(관리자 전용). */
    try { await notiflog.note(koPayload); } catch (e) { /* 기록 실패가 발송 결과를 바꾸지 않게 */ }
  }
  return { targets: targets.length, sent: sent.length, dryRun: false, pushReady: true, gone: gone, errors: errors, tookMs: tookMs, langs: langs, spoilerSkipped: spoilerSkipped, preview: koPayload };
}

/* Riot 키를 바꾸면 예전 키로 받아 둔 PUUID 가 'Exception decrypting' 으로 거절됩니다.
 * 그때는 캐시를 건너뛰고 한 번만 새로 받아 다시 조회합니다. */
function puuidRejected(e) {
  return /decrypting|Invalid UUID|invalid puuid/i.test(String((e && (e.body || e.message)) || ''));
}

/* ---------------------------------------------------------------------------
 *  솔로랭크 — 계정(Riot ID) 단위 점검 (v3.27.0)
 *
 *  · 전에는 선수 1명 = 계정 1개(players.js 의 riotId)만 봤습니다. 그래서 스매쉬가 부계정
 *    Smash#KR2 로 뛴 15판을 한 판도 잡지 못했습니다.
 *  · 이제 24계정을 accounts.js 의 계획(A 매분 · B 매분 회전 · C 라운드로빈)에 따라 봅니다.
 *  · 상태 키도 계정 단위(state.solo[riotId])입니다. 새로 추가되는 계정은 처음 본 회차에
 *    '기준선(baseline)'만 저장하고 알림을 보내지 않습니다 — 배포 직후 500명에게 지난 판
 *    알림이 우르르 가지 않게 하는 장치입니다.
 * ------------------------------------------------------------------------- */

/* 같은 판의 DK 5인 이름 — 구독자 언어 표기(players.js names) */
function dkName(lang, account) {
  const key = (account && account.key) || '';
  const hit = PLAYERS.filter(function (p) { return p.key === key; })[0];
  return notiftext.playerName(lang, hit || { nameKo: (account && account.nameKo) || '' });
}

/* v3.67.14 — 솔로랭크 아카이브(dk:solo:archive:{player})에 새 판을 남깁니다.
 *  · 화면의 'KR 계정 전적 통합'과 같은 기준으로 KR 랭크 계정의 판만 넣습니다.
 *  · 이미 받은 상세(첫 판)는 그대로 쓰고, 나머지는 30일 요약 캐시를 먼저 봅니다 —
 *    캐시에 없을 때만 Riot 상세를 받되 한 번에 4판까지만(Riot 한도 100req/2m 보호).
 *  · 아카이브를 못 써도 알림 발송은 그대로입니다(이 함수의 실패는 삼킵니다). */
const ARCHIVE_TTL = 2592000;      /* 30일 · 끝난 판의 요약(dk:riot:mv5) */
const ARCHIVE_FRESH_MAX = 4;      /* 한 번의 새 경기 감지에서 새로 받는 판 상세 상한 */
function archiveAccount(account) {
  return !!account && (account.region || 'KR') === 'KR' && !!account.ranked;
}
function archiveRow(row, account) {
  return Object.assign({}, row, {
    acct: { role: account.role === 'alt' ? 'alt' : 'main', riotId: account.riotId },
    region: account.region || 'KR'
  });
}
async function archiveNewMatches(account, puuid, freshIds, firstRow) {
  const rows = [];
  if (firstRow) rows.push(archiveRow(firstRow, account));
  const summaries = riot.summaryCache(store, ARCHIVE_TTL);
  let fetched = 0;
  for (let i = 1; i < freshIds.length; i++) {
    let summary = null;
    try { summary = await summaries.get(freshIds[i]); } catch (e) { summary = null; }
    if (!summary) {
      if (fetched >= ARCHIVE_FRESH_MAX) continue;
      fetched++;
      try {
        const detail = await riot.matchDetail(freshIds[i], account.region || 'KR');
        summary = detail ? riot.summarizeMatch(detail) : null;
        if (summary) { try { await summaries.set(freshIds[i], summary); } catch (e) {} }
      } catch (e) { summary = null; }
    }
    if (!summary) continue;
    const row = riot.rowFromSummary(summary, puuid);
    if (row) rows.push(archiveRow(row, account));
  }
  if (!rows.length) return 0;
  const out = await soloArchive.append(account.key, rows);
  return out.written;
}

async function checkSolo(state, subs, dry, accountPlan) {
  const out = { status: 'no_key', accounts: 0, players: [], pushes: [] };
  if (!riot.hasKey()) return out;

  state.solo = state.solo || {};
  /* 예전 선수 키 상태(dk:state.solo.doran…)는 계정 키로 옮기지 않고 지웁니다.
   * 옮기면 계정이 바뀐 선수(스매쉬·카나비·쇼메이커)에서 엉뚱한 '새 경기' 판정이 납니다. */
  Object.keys(state.solo).forEach(function (k) {
    if (state.solo[k] && state.solo[k].riotId === undefined && state.solo[k].latestId !== undefined) delete state.solo[k];
  });

  const plan = accountPlan || accountsLib.plan(state);
  const targets = plan.match || [];
  out.accounts = targets.length;
  const puuidMap = await accountsLib.resolvePuuids(targets);

  const results = await Promise.all(targets.map(async function (player) {
    const acct = { riotId: player.riotId, region: player.region, role: player.role };
    const rec = { key: player.key, riotId: player.riotId, role: player.role, status: 'ok', latestId: null, isNew: false };
    try {
      let puuid = puuidMap[player.riotId];
      let ids;
      try {
        if (!puuid) puuid = await accountsLib.puuidFor(acct);
        /* v3.67.14 — 3판 → 10판. 한 번에 여러 판이 끝난 뒤(점검이 잠깐 빈 사이)에도
         *            아카이브에 빠짐없이 쌓으려는 것입니다(같은 호출 1회 · 응답만 조금 김). */
        ids = await riot.matchIds(puuid, 10, 0, { region: player.region });
      } catch (e) {
        if (!puuidRejected(e)) throw e;
        puuid = await accountsLib.puuidFor(acct, { fresh: true });
        ids = await riot.matchIds(puuid, 10, 0, { region: player.region });
      }
      if (!ids.length) { rec.status = 'empty'; return rec; }
      rec.latestId = ids[0];
      const prev = state.solo[player.riotId] && state.solo[player.riotId].latestId;
      if (!prev) {
        rec.status = 'baseline';
        state.solo[player.riotId] = { latestId: ids[0], riotId: player.riotId, updatedAt: new Date().toISOString() };
        return rec;
      }
      if (prev !== ids[0]) {
        const fresh = [];
        for (const id of ids) {
          if (id === prev) break;
          fresh.push(id);
        }
        rec.isNew = true;
        rec.newIds = fresh;
        const detail = await riot.matchDetail(fresh[0], player.region).catch(function () { return null; });
        const row = detail ? riot.mapMatch(detail, puuid) : null;
        rec.latest = row;
        /* v3.67.14 — 새로 끝난 판을 선수별 아카이브(dk:solo:archive:{player})에 남깁니다.
         *  여기가 '새 경기가 감지된 순간'이라, 이미 본 판은 다시 쓰지 않습니다(비용 0).
         *  KR 랭크 계정만 — 화면의 'KR 계정 전적 통합' 목록과 같은 기준입니다. */
        if (archiveAccount(player)) {
          try { rec.archived = await archiveNewMatches(player, puuid, fresh, row); } catch (e) { rec.archived = 0; }
        }
        state.solo[player.riotId] = { latestId: ids[0], riotId: player.riotId, updatedAt: new Date().toISOString() };
        if (row) {
          /* v3.20.0: 제목에 결과·KDA, 본문에 포지션·경기 시간 · 챔피언 아이콘/스플래시.
           * v3.27.0: 부계정이면 본문 끝에 계정명(Smash#KR2)을 붙입니다.
           * v3.67.41: 제목의 '(부계정)' 등 역할 라벨은 뺐습니다 — 5인 전원 · 10개국어 모두 이름만.
           * v3.39.0: 문구를 구독자 언어(10개국어)로 — api/_lib/notiftext.js 가 문장을 만들고
           *          broadcast 가 sub.lang 으로 묶어 보냅니다. 기록(notiflog)은 한국어 원문으로 남깁니다. */
          const ck = championKey(row.champId, row.champ);
          const soloVars = {
            player: player,
            isAlt: player.role === 'alt',
            champId: row.champId,
            champ: row.champ,
            win: !!row.win,
            kda: row.kda,
            role: row.roleKey || row.role,
            dur: row.dur,
            riotId: player.riotId
          };
          const payload = function (lang) {
            const tx = notiftext.soloResult(lang, soloVars);
            const out = {
              title: tx.title,
              body: tx.body,
              lang: tx.lang,
              tag: 'solo-' + player.key + '-' + (player.role === 'alt' ? 'alt-' : '') + fresh[0],
              url: './?tab=solo&player=' + player.key,
              kind: 'solo',
              player: player.key,
              acct: { role: player.role === 'alt' ? 'alt' : 'main', riotId: player.riotId },
              /* v3.24.0 지난 알림함: 게임 모드(솔랭/칼바람/자랭…)와 챔피언을 함께 남깁니다.
               * v3.39.0: 결과·KDA 도 값으로 남겨 지난 알림함이 언어를 바꿔도 다시 그립니다. */
              mode: 'solo',
              champ: row.champ || '',
              kda: row.kda || '',
              win: !!row.win
            };
            if (ck) { out.icon = championIcon(ck); out.image = championSplash(ck); }
            return out;
          };
          const res = await broadcast(subs, function (prefs) {
            return Array.isArray(prefs.solo) && prefs.solo.indexOf(player.key) > -1;
          }, payload, dry, { result: true });
          if (fresh.length > 1) {
            /* 한 번에 여러 판이 새로 잡히면 요약 한 번 더 */
            const batchVars = { player: player, isAlt: player.role === 'alt', n: fresh.length, riotId: player.riotId };
            const extra = function (lang) {
              const tx = notiftext.soloBatch(lang, batchVars);
              return {
                title: tx.title,
                body: tx.body,
                lang: tx.lang,
                tag: 'solo-' + player.key + '-batch-' + (player.role === 'alt' ? 'alt' : 'main'),
                url: './?tab=solo&player=' + player.key,
                kind: 'solo',
                player: player.key,
                acct: { role: player.role === 'alt' ? 'alt' : 'main', riotId: player.riotId },
                mode: 'solo',
                count: fresh.length
              };
            };
            const res2 = await broadcast(subs, function (prefs) {
              return Array.isArray(prefs.solo) && prefs.solo.indexOf(player.key) > -1;
            }, extra, dry, { result: true });
            out.pushes.push(Object.assign({ player: player.key, riotId: player.riotId, count: fresh.length }, res2));
          } else {
            out.pushes.push(Object.assign({ player: player.key, riotId: player.riotId, count: 1 }, res));
          }
        }
      }
    } catch (e) {
      rec.status = e.status === 429 ? 'rate_limited' : (e.status === 404 ? 'not_found' : 'error');
      rec.error = e.message;
    }
    return rec;
  }));

  out.players = results;
  const okCount = results.filter(function (r) {
    return r.status === 'ok' || r.status === 'baseline' || r.status === 'empty';
  }).length;
  out.status = okCount === results.length ? 'checked'
    : (results.every(function (r) { return r.status === 'rate_limited'; }) ? 'rate_limited' : 'partial');
  return out;
}

async function checkOfficial(state, subs, dry) {
  const out = { status: 'unavailable', pushes: [] };
  const data = await getDkOfficial();
  if (!data.ok) { out.status = 'unavailable'; out.error = data.detail || data.error; return out; }

  out.status = data.status;
  const next = data.next;
  state.official = state.official || {};
  const first = !state.official.initialized;
  const now = Date.now();

  out.next = next ? { id: next.id, start: next.startIso, opponent: next.opponent && next.opponent.code, league: next.league.name } : null;

  if (next) {
    if (!first && state.official.nextId !== next.id) {
      const payload = function (lang) {
        const tx = notiftext.officialNew(lang, next);
        return {
          title: tx.title,
          body: tx.body,
          lang: tx.lang,
          tag: 'official-new-' + next.id,
          url: './?tab=official',
          kind: 'official'
        };
      };
      const res = await broadcast(subs, function (prefs) { return prefs.official !== false; }, payload, dry);
      out.pushes.push(Object.assign({ event: 'new_match' }, res));
    }
    const msLeft = next.epoch - now;
    if (msLeft > 0 && msLeft <= SOON_MS && state.official.startNotifiedId !== next.id) {
      const mins = Math.max(1, Math.round(msLeft / 60000));
      const payload = function (lang) {
        const tx = notiftext.officialSoon(lang, next, mins);
        return {
          title: tx.title,
          body: tx.body,
          lang: tx.lang,
          tag: 'official-soon-' + next.id,
          url: './?tab=official',
          kind: 'official',
          mins: mins
        };
      };
      const res = await broadcast(subs, function (prefs) { return prefs.official !== false; }, payload, dry);
      out.pushes.push(Object.assign({ event: 'starting_soon' }, res));
      state.official.startNotifiedId = next.id;
    }
    state.official.nextId = next.id;
  } else {
    state.official.nextId = null;
  }

  state.official.initialized = true;
  state.official.checkedAt = new Date().toISOString();
  out.recentTop = data.recent && data.recent[0] ? { id: data.recent[0].id, score: data.recent[0].score, opponent: data.recent[0].opponent && data.recent[0].opponent.code } : null;
  return out;
}

/* ---------------------------------------------------------------------------
 *  인게임(Spectator-V5) — 계정 단위 점검 (v3.27.0)
 *
 *  · 24계정을 plan.spectate 순서대로 봅니다(A 5 + B 4 매분 · C 2개 라운드로빈).
 *  · 스퓨리어스 푸시 방지: 계정마다 '처음 본 회차'에는 gameId 만 저장하고 알리지 않습니다.
 *    state.ingame 키가 계정(Riot ID) 단위라서, 새로 추가한 부계정이 인게임이어도
 *    500명에게 가짜 '게임 시작' 알림이 가지 않습니다.
 *  · 같은 판에 DK 선수가 부계정으로 있으면 10인 상세 배지도 뜨도록 PUUID 표에 24계정을 넣습니다.
 * ------------------------------------------------------------------------- */
const SPECTATE_CONCURRENCY = 4;

async function checkIngame(state, subs, dry, accountPlan) {
  const out = { status: 'no_key', accounts: 0, players: [], pushes: [] };
  if (!riot.hasKey()) return out;

  state.ingame = state.ingame || {};
  const first = !state.ingame.initialized;
  /* 예전 선수 키 상태는 계정 키와 섞이지 않게 지웁니다(위 checkSolo 와 같은 이유). */
  Object.keys(state.ingame).forEach(function (k) {
    if (k === 'initialized' || k === 'altCursor') return;
    const rec = state.ingame[k];
    if (rec && rec.gameId !== undefined && rec.riotId === undefined) delete state.ingame[k];
  });

  let proIndex = { byPuuid: {}, byRiotId: {}, resolved: 0, total: 0 };
  try { proIndex = await loadProIndex(store, riot, 0); } catch (e) { /* 매치업 표시만 비게 됩니다 */ }

  const dkByPuuid = await accountsLib.dkByPuuid();   /* 24계정 PUUID → 선수 (MGET 1회) */
  const plan = accountPlan || accountsLib.plan(state);
  const targets = plan.spectate || [];
  out.accounts = targets.length;
  const puuidMap = await accountsLib.resolvePuuids(targets);

  /* 계정별 Spectator 조회 — 1초에 20회 한도를 넘지 않게 4개씩 병렬로 확인합니다. */
  const found = [];
  for (let i = 0; i < targets.length; i += SPECTATE_CONCURRENCY) {
    const chunk = targets.slice(i, i + SPECTATE_CONCURRENCY);
    const rows = await Promise.all(chunk.map(async function (player) {
      let puuid = puuidMap[player.riotId] || null;
      if (!puuid) {
        try { puuid = await accountsLib.puuidFor({ riotId: player.riotId, region: player.region }); } catch (e) { puuid = null; }
      }
      if (!puuid) return { player: player, puuid: null, game: null, error: 'no_puuid' };
      try {
        const game = await riot.spectator(puuid, player.region);
        return { player: player, puuid: puuid, game: game };
      } catch (e) {
        return { player: player, puuid: puuid, game: null, error: e.status === 429 ? 'rate_limited' : 'error', message: String(e.message || e).slice(0, 80) };
      }
    }));
    rows.forEach(function (r) { found.push(r); });
  }

  for (const row of found) {
    const player = row.player;
    const rec = { key: player.key, riotId: player.riotId, role: player.role, inGame: false, was: !!state.ingame[player.riotId], notified: false };
    if (row.error === 'no_puuid') { rec.status = 'no_puuid'; out.players.push(rec); continue; }
    if (row.error) { rec.status = row.error; rec.error = row.message; out.players.push(rec); continue; }

    const game = row.game;
    const prev = state.ingame[player.riotId];
    if (!game || !game.gameId) {
      /* v3.67.44 — 인게임이 풀리면(경기 종료) 칼바람 기록에 종료 시각·길이를 채웁니다.
       *  마지막으로 인게임을 확인한 시각(prev.seen)을 끝으로 봐서 라운드로빈 계정도 실제 종료에 가깝게 남습니다. */
      if (prev && prev.aram && prev.gameId) {
        await aramLiveClose(prev.matchId || aramMatchId(prev.region, prev.gameId), player.key, Number(prev.seen) || Date.now(), Number(prev.startTs) || 0);
      }
      /* v3.67.48 — 아레나 판도 끝나면 종료 시각·길이를 기록합니다. */
      if (prev && prev.arena && prev.gameId) {
        await arenaLiveClose(prev.matchId || aramMatchId(prev.region, prev.gameId), player.key, Number(prev.seen) || Date.now(), Number(prev.startTs) || 0);
      }
      state.ingame[player.riotId] = null;
      out.players.push(rec);
      continue;
    }

    rec.inGame = true;
    rec.gameId = Number(game.gameId);
    const prevId = prev && prev.gameId ? Number(prev.gameId) : 0;
    /* 계정을 처음 본 회차(prev === undefined)는 기준선만 저장 — 알림 없음. */
    const baseline = prev === undefined;
    const isNewGame = rec.gameId !== prevId;
    const qId = Number(game.gameQueueConfigId) || 0;
    const modeKey = queueKey(qId, game.gameMode);
    const isAramGame = modeKey === 'aram';
    const isArenaGame = modeKey === 'arena';
    const startedTs = Number(game.gameStartTime) || Date.now();

    /* 이전 칼바람 판이 끝난 걸 못 본 채 새 판이 시작됐다면 이전 기록을 먼저 닫습니다. */
    if (isNewGame && prev && prev.aram && prev.gameId) {
      await aramLiveClose(prev.matchId || aramMatchId(prev.region, prev.gameId), player.key, Number(prev.seen) || Date.now(), Number(prev.startTs) || 0);
    }
    /* v3.67.48 — 아레나 판도 마찬가지로 닫습니다. */
    if (isNewGame && prev && prev.arena && prev.gameId) {
      await arenaLiveClose(prev.matchId || aramMatchId(prev.region, prev.gameId), player.key, Number(prev.seen) || Date.now(), Number(prev.startTs) || 0);
    }

    function arenaEntry(b) {
      return {
        matchId: aramMatchId(player.region, rec.gameId),
        gameId: rec.gameId,
        player: player.key,
        riotId: player.riotId,
        role: player.role === 'alt' ? 'alt' : 'main',
        region: player.region || 'KR',
        championId: b.me.championId || 0,
        championName: b.me.champion || '',
        queueId: b.queueId || qId,
        startTs: startedTs,
        endTs: 0,
        durationSec: 0,
        mode: 'arena'
      };
    }

    let built = null;
    if (isNewGame) {
      built = buildLiveGame(game, { mePuuid: row.puuid, meKey: player.key, dkByPuuid: dkByPuuid, proByPuuid: proIndex.byPuuid });
      /* v3.67.44 — ❄️ 칼바람(450·2400 증강 칼바람) 인게임을 감지하면 경기 번호·챔피언·시작 시각을 기록합니다. */
      if (isAramGame && built && built.me) {
        await aramLiveOpen({
          matchId: aramMatchId(player.region, rec.gameId),
          gameId: rec.gameId,
          player: player.key,
          riotId: player.riotId,
          role: player.role === 'alt' ? 'alt' : 'main',
          region: player.region || 'KR',
          championId: built.me.championId || 0,
          championName: built.me.champion || '',
          queueId: built.queueId || qId,
          startTs: startedTs,
          endTs: 0,
          durationSec: 0,
          mode: 'aram'
        });
      }
      /* v3.67.48 — 🏟️ 아레나(1700/1710/1740/1750) 인게임도 기록합니다. */
      if (isArenaGame && built && built.me) {
        await arenaLiveOpen(arenaEntry(built));
      }
    } else if (isAramGame && prev && prev.aram !== true) {
      /* 배포 직후 이미 진행 중이던 칼바람 판도 한 번만 따라 잡아 기록합니다(그 뒤 회차는 aram:true 라 Redis 읽기 0회). */
      built = buildLiveGame(game, { mePuuid: row.puuid, meKey: player.key, dkByPuuid: dkByPuuid, proByPuuid: proIndex.byPuuid });
      if (built && built.me) {
        await aramLiveOpen({
          matchId: aramMatchId(player.region, rec.gameId),
          gameId: rec.gameId,
          player: player.key,
          riotId: player.riotId,
          role: player.role === 'alt' ? 'alt' : 'main',
          region: player.region || 'KR',
          championId: built.me.championId || 0,
          championName: built.me.champion || '',
          queueId: built.queueId || qId,
          startTs: startedTs,
          endTs: 0,
          durationSec: 0,
          mode: 'aram'
        });
      }
    } else if (isArenaGame && prev && prev.arena !== true) {
      /* 배포 직후 이미 진행 중이던 아레나 판도 한 번만 따라 잡아 기록합니다(그 뒤 회차는 arena:true 라 Redis 읽기 0회). */
      built = buildLiveGame(game, { mePuuid: row.puuid, meKey: player.key, dkByPuuid: dkByPuuid, proByPuuid: proIndex.byPuuid });
      if (built && built.me) await arenaLiveOpen(arenaEntry(built));
    }

    if (!first && !baseline && isNewGame) {
      const me = (built && built.me) || {};
      /* 같은 판에 있던 5인·프로 배지 — DK 5인은 그 언어의 이름으로, 타 팀 프로는 라틴 표기 그대로. */
      function extrasFor(lang) {
        const extra = [];
        if (!built) return extra;
        built.dk.allies.forEach(function (a) { extra.push('🤝 ' + dkName(lang, a)); });
        built.dk.enemies.forEach(function (a) { extra.push('🔥 vs ' + dkName(lang, a)); });
        /* v3.24.0: 같은 팀 프로(🤝 with)도 상대 팀 프로(⚔️ vs)와 나란히 — 칼바람·솔랭·자랭 구분 없이 */
        built.pros.forEach(function (p) {
          var nm = (p.name || p.nameKo || '') + (p.team ? '(' + p.team + ')' : '');
          extra.push((p.ally ? '🤝 with ' : '⚔️ vs ') + nm);
        });
        return extra;
      }
      /* v3.27.0: 부계정이면 본문 끝에 계정명(Smash#KR2)을 붙입니다.
       * v3.67.41: 제목은 역할 라벨 없이 '🔴 스매쉬 · 빅토르 · 솔로랭크 게임 시작!' (이름만).
       * v3.39.0: 구독자 언어별 문구 — 챔피언·모드·포지션·5인 이름을 그 언어로. */
      const ck = championKey(me.championId, me.champion);
      /* v3.67.42 — 칼바람(ARAM) 인게임을 감지하면 /api/solo?aram=1 의 우선 조회 힌트를 남깁니다(6시간).
       *  녹화 봇(recorder.py)이 이 계정의 칼바람 판을 먼저 받아 갈 수 있게. */
      if (modeKey === 'aram') {
        try {
          await store.setJSON(ARAM_HINT_KEY_PREFIX + player.riotId, {
            player: player.key, riotId: player.riotId, at: new Date().toISOString()
          }, ARAM_HINT_TTL);
        } catch (e) { /* 힌트 저장 실패는 알림 발송에 영향을 주지 않습니다 */ }
      }
      const ingameVars = function (lang) {
        return {
          player: player,
          isAlt: player.role === 'alt',
          champId: me.championId,
          champ: me.champion,
          mode: modeKey,
          queueId: Number(built && built.queueId) || qId,
          role: player.posKo || player.pos || '',
          extras: extrasFor(lang),
          riotId: player.riotId
        };
      };
      const payload = function (lang) {
        const tx = notiftext.ingameStart(lang, ingameVars(lang));
        const out = {
          title: tx.title,
          body: tx.body,
          lang: tx.lang,
          tag: 'ingame-' + player.key + '-' + (player.role === 'alt' ? 'alt-' : '') + rec.gameId,
          url: './?tab=feed&player=' + player.key,
          kind: 'ingame',
          player: player.key,
          acct: { role: player.role === 'alt' ? 'alt' : 'main', riotId: player.riotId },
          mode: modeKey,
          queueId: Number(built && built.queueId) || qId,
          champ: me.champion || '',
          pros: built ? built.pros.slice(0, 8).map(function (p) {
            return { name: p.name || p.nameKo || '', team: p.team || '', ally: !!p.ally };
          }) : []
        };
        if (ck) { out.icon = championIcon(ck); out.image = championSplash(ck); }
        return out;
      };
      const res = await broadcast(subs, function (prefs) {
        if (prefs.ingame === false) return false;
        if (Array.isArray(prefs.ingame)) return prefs.ingame.indexOf(player.key) > -1;
        return Array.isArray(prefs.solo) && prefs.solo.indexOf(player.key) > -1;
      }, payload, dry);
      rec.notified = true;
      out.pushes.push(Object.assign({ player: player.key, riotId: player.riotId, gameId: rec.gameId }, res));
    }

    state.ingame[player.riotId] = {
      gameId: rec.gameId, riotId: player.riotId, since: new Date().toISOString(),
      /* v3.67.44 — 칼바람 종료 감지용: 마지막 확인 시각(seen)·시작 시각(startTs)·모드 */
      region: player.region || 'KR', queueId: qId, aram: isAramGame, arena: isArenaGame,
      matchId: aramMatchId(player.region, rec.gameId), startTs: startedTs, seen: Date.now()
    };
    out.players.push(rec);
  }

  state.ingame.initialized = true;
  out.status = out.players.some(function (p) { return p.status === 'rate_limited'; }) ? 'rate_limited' : 'checked';
  out.inGameCount = out.players.filter(function (p) { return p.inGame; }).length;
  return out;
}

/* 라이브 방송: 이전에 꺼져 있던 선수가 방송을 켜면 알립니다. 첫 실행은 기준값만 저장합니다.
 *  - v3.17.1 안전장치 2가지
 *    1) 조회가 실패한 플랫폼만 있고(probed 전부 ok:false) live:false 가 온 경우 — 방송이 끝났다/안 켰다고
 *       단정하지 않고 이전 상태(prev)를 그대로 유지합니다. 잠깐의 네트워크 오류로 OFF 로 떨어지면
 *       다음 점검에서 “새로 켜졌다”고 잘못 판단해 알림이 또 나가기 때문입니다.
 *    2) 같은 선수의 라이브 알림은 마지막 발송(lastNotifiedAt) 기준 30분 동안 다시 보내지 않습니다.
 *  - v3.67.53b 안전장치 추가(같은 방송 중복 알림 버그)
 *    3) SOOP 방송 번호(broadNo)가 직전에 알린 번호와 같으면 방송이 꺼졌다 다시 잡혀도 다시 보내지 않습니다.
 *       (lastBroadNo · lastPlatform 은 방송이 꺼져도 보존 · rec.skipped = 'same_broadcast')
 *    4) 직전에 방송 중이던 플랫폼의 조회가 실패(ok:false)하면 다른 플랫폼이 정상 응답이어도
 *       '모른다'(unknown)로 보고 이전 라이브 상태를 유지합니다. */
const LIVE_COOLDOWN_MS = 30 * 60 * 1000;

/* v3.67.25 — 방송 시작 알림은 '방송이 켜진 순간'에 단 1건.
 *  이제 같은 순간에 세 갈래가 라이브를 확인할 수 있습니다.
 *    ① 1분 크론(Vercel)  ② PC 워처(집 PC · 10초)  ③ 클라우드 워처(GitHub Actions · 12초)
 *  셋 다 dk:state 를 읽어 OFF→ON 을 보고 동시에 보내면 같은 알림이 2~3번 갑니다.
 *  그래서 '발송 직전'에 선수별 자물쇠(SET dk:live:lock:{player} 1 EX 120 NX)를 걸고,
 *  이미 잠겨 있으면 그 회차는 보내지 않습니다(다른 갈래가 보내는 중).
 *   · 방송이 켜지는 순간에만 1회 실행되므로 평소 Upstash 명령은 0개(비용 0원).
 *   · dry(미리보기)는 자물쇠를 걸지 않습니다.  · 저장소 오류는 '잠금 없음'으로 보고 그냥 보냅니다(알림 누락 방지). */
const LIVE_LOCK_PREFIX = 'dk:live:lock:';
const LIVE_LOCK_TTL_SEC = 120;

async function claimLiveLock(key) {
  try {
    return await store.setNX(LIVE_LOCK_PREFIX + key, String(Date.now()), LIVE_LOCK_TTL_SEC);
  } catch (e) {
    return true;
  }
}

async function checkLive(state, subs, dry) {
  const out = { status: 'checked', players: [], pushes: [] };
  let data;
  try {
    data = await getLive(PLAYERS);
  } catch (e) {
    return { status: 'unavailable', error: String(e && e.message ? e.message : e), players: [], pushes: [] };
  }

  state.live = state.live || {};
  const first = !state.live.initialized;
  const now = new Date().toISOString();

  for (const player of PLAYERS) {
    const cur = (data.players && data.players[player.key]) || { live: false };
    const prev = state.live[player.key] || {};
    const probes = Array.isArray(cur.probed) ? cur.probed : [];
    const anyOk = probes.some(function (p) { return p.ok; });
    /* v3.67.53b — 직전에 방송 중이던 플랫폼(prev.platform)의 이번 조회가 실패했는지.
     *  도란 SOOP 방송 중에 SOOP 응답만 순간 실패(ok:false)하고 CHZZK 는 정상 응답(live:false)이면
     *  예전(anyOk)은 방송이 끝났다고 보고 prev.live 를 false 로 떨어뜨렸고, 30분 뒤 같은 방송(broadNo)으로
     *  '방송 시작' 알림이 또 나갔습니다. 직전 플랫폼이 실패했으면 다른 플랫폼이 정상 응답이어도
     *  '모른다'(unknown)로 봐 prev.live 를 지킵니다. 진짜로 방을 끄면 그 플랫폼이 ok:true · live:false 로
     *  내려오므로 정상 종료 감지는 예전 그대로입니다. */
    let prevPlatformFailed = false;
    if (!cur.live && prev.live && prev.platform) {
      prevPlatformFailed = probes.some(function (p) { return p.platform === prev.platform && p.ok === false; });
    }
    /* 전 플랫폼 조회 실패 또는 직전 방송 플랫폼 조회 실패 — 이번 점검 결과는 '모른다' 로 보고 이전 상태를 지킵니다. */
    const unknown = !cur.live && probes.length > 0 && (!anyOk || prevPlatformFailed);
    const liveNow = cur.live ? true : (unknown ? !!prev.live : false);
    const rec = { key: player.key, live: liveNow, was: !!prev.live, platform: cur.platform || (unknown ? prev.platform || prev.lastPlatform || null : null) };
    if (unknown) rec.unconfirmed = true;

    /* v3.67.53b — 같은 방송 중복 알림 차단용 방송 번호.
     *  SOOP 은 방송마다 고유한 broadNo(broad.broad_no)를 주고 같은 방송이면 번호가 같습니다.
     *  방송이 꺼짐으로 떨어져도 lastBroadNo · lastPlatform 은 지우지 않고 보존해, 같은 번호의
     *  '방송 시작' 은 30분이 지나도 다시 보내지 않습니다(rec.skipped = 'same_broadcast').
     *  번호가 없는 플랫폼(CHZZK 등)이나 다른 플랫폼으로 옮겨 간 경우는 지금처럼 30분 쿨다운 + 자물쇠로 막습니다. */
    const curBroadNo = cur.live && cur.broadNo != null && cur.broadNo !== '' ? String(cur.broadNo) : null;
    const prevBroadNo = prev.lastBroadNo != null && prev.lastBroadNo !== ''
      ? String(prev.lastBroadNo)
      : (prev.broadNo != null && prev.broadNo !== '' ? String(prev.broadNo) : null);
    const prevPlat = prev.lastPlatform || prev.platform || null;
    const sameBroadcast = !!(curBroadNo && prevBroadNo && curBroadNo === prevBroadNo
      && cur.platform && prevPlat === cur.platform);
    if (curBroadNo) rec.broadNo = curBroadNo;

    if (!first && liveNow && !prev.live) {
      const lastAt = prev.lastNotifiedAt ? Date.parse(prev.lastNotifiedAt) : 0;
      if (sameBroadcast) {
        rec.skipped = 'same_broadcast';   /* 이미 알린 같은 방송 — 쿨다운과 상관없이 다시 보내지 않음 */
      } else if (lastAt && (Date.now() - lastAt) < LIVE_COOLDOWN_MS) {
        rec.skipped = 'cooldown';   /* 30분 안에 같은 선수 알림을 보냈음 */
      } else if (!dry && !(await claimLiveLock(player.key))) {
        /* v3.67.25 — 다른 갈래(크론·PC 워처·클라우드 워처)가 같은 순간에 이 방송 시작을 잡았습니다.
         * 그쪽이 보내고 있으므로 여기서는 보내지 않습니다 → 중복 푸시 0건. */
        rec.skipped = 'lock';
        rec.lockedBy = 'other-run';
      } else {
        const platform = (cur.platform || prev.platform) === 'soop' ? 'SOOP' : 'CHZZK';
        /* v3.55.0 — SOOP 방송 제목(한국어 원문)을 구독자 언어로. 실패하면 비어 있고, 그때는 원문 그대로 나갑니다. */
        const liveTr = dry ? {} : await titletr.translateTitle(cur.title || '', langsFor(await subsList(subs)));
        const liveVars = { player: player, isAlt: false, platform: platform, streamTitle: cur.title || '', titleTr: liveTr };
        const payload = function (lang) {
          const tx = notiftext.liveStart(lang, liveVars);
          return {
            title: tx.title,
            body: tx.body,
            lang: tx.lang,
            tag: 'live-' + player.key + '-' + (cur.startedAt || now),
            url: cur.url || ('./?tab=video&player=' + player.key),
            kind: 'live',
            player: player.key
          };
        };
        const res = await broadcast(subs, function (prefs) { return prefs.live !== false && showOn(prefs, player.key); }, payload, dry);
        rec.notified = true;
        out.pushes.push(Object.assign({ player: player.key, platform: cur.platform || prev.platform || null }, res));
      }
    }

    const next = liveNow
      ? {
          live: true,
          platform: cur.platform || prev.platform || prev.lastPlatform || null,
          since: cur.live ? (cur.startedAt || prev.since || now) : (prev.since || now),
          checkedAt: now
        }
      : { live: false, checkedAt: now };
    /* v3.67.53b — 방송 번호·플랫폼은 꺼짐으로 떨어져도 남겨 둡니다(같은 방송 재알림 차단). */
    if (curBroadNo) { next.broadNo = curBroadNo; next.lastBroadNo = curBroadNo; }
    else if (prevBroadNo) next.lastBroadNo = prevBroadNo;
    if (liveNow) {
      const lpNow = cur.platform || prev.platform || prev.lastPlatform || null;
      if (lpNow) next.lastPlatform = lpNow;
    } else if (prevPlat) {
      next.lastPlatform = prevPlat;
    }
    if (prev.lastNotifiedAt) next.lastNotifiedAt = prev.lastNotifiedAt;
    if (rec.notified) next.lastNotifiedAt = now;
    /* 자물쇠에 막혀 건너뛴 회차 — 다른 갈래가 방금 보냈으므로 쿨다운 시각을 같이 맞춰 둡니다.
     *  (두 갈래가 dk:state 를 서로 덮어써도 30분 쿨다운이 사라지지 않게) */
    if (rec.skipped === 'lock') next.lastNotifiedAt = now;
    if (unknown) next.unconfirmedAt = now;
    state.live[player.key] = next;
    out.players.push(rec);
  }

  state.live.initialized = true;
  out.liveCount = out.players.filter(function (p) { return p.live; }).length;
  out.locked = out.players.filter(function (p) { return p.skipped === 'lock'; }).map(function (p) { return p.key; });
  return out;
}

/* SOOP 방송국 공지: 새 공지가 올라오면 '📢 {선수} 방송 공지: {제목}' 푸시
 *  - Redis dk:state.notices 에 선수별 마지막 title_no 를 둡니다.
 *  - 안전장치: 그 선수의 상태가 처음 비어 있을 때(초기 시딩)는 기존 공지를 보내지 않고
 *    지금 최신 title_no 만 저장한 뒤, 그 다음에 올라오는 공지부터 알립니다.
 *  v3.67.30 — 선수별 기록이 직전과 같으면(checkedAt 만 다름) dk:state.notices 를 다시 쓰지 않습니다.
 *   5분 주기 제한은 dk:state.noticesCheckedAt(이미 매분 쓰는 dk:state 안)으로 이어 가고,
 *   api/notices 도 이 값을 함께 봅니다.
 *  savedPre — runCheck 가 MGET 으로 함께 읽어 둔 저장값(주면 다시 GET 하지 않음). */
function noticesSig(players) {
  const src = players || {};
  return JSON.stringify(Object.keys(src).sort().map(function (k) {
    const raw = src[k] || {};
    const row = {};
    Object.keys(raw).sort().forEach(function (kk) { if (kk !== 'checkedAt') row[kk] = raw[kk]; });
    return [k, row];
  }));
}

async function checkNotices(subs, dry, force, savedPre, mainState) {
  const out = { status: 'checked', players: [], pushes: [], seeded: 0 };
  const targets = PLAYERS.filter(function (p) { return p.stations && p.stations.soop; });
  if (!targets.length) { out.status = 'empty'; return out; }

  let saved = null;
  if (savedPre !== undefined) saved = savedPre;
  else { try { saved = await store.getJSON(NOTICE_KEY); } catch (e) { saved = null; } }
  /* v3.67.30 — 비교용 지문은 고치기 전(saved)에 떠 둡니다. state.players 는 복사본이라
   *  쓰지 않기로 한 회차(변화 없음)에는 NOTICE_KEY 가 그대로 남습니다. */
  const beforeSig = saved && saved.players ? noticesSig(saved.players) : '';
  const state = saved && saved.players ? Object.assign({}, saved, { players: Object.assign({}, saved.players) }) : { players: {} };
  const now = new Date().toISOString();
  const nowMs = Date.now();
  /* 5분 주기 제한 — 저장된 checkedAt 과 dk:state.noticesCheckedAt 중 더 최근 것 기준 */
  const savedAt = saved && saved.checkedAt ? Date.parse(saved.checkedAt) : 0;
  const tickAt = mainState && mainState.noticesCheckedAt ? Date.parse(mainState.noticesCheckedAt) : 0;
  const lastAt = Math.max(savedAt || 0, tickAt || 0);
  if (!force && saved && lastAt && (nowMs - lastAt) < NOTICE_MIN_MS) {
    return { status: 'throttled', players: [], pushes: [], seeded: 0, checkedAt: saved.checkedAt || null };
  }

  for (const player of targets) {
    const rec = { key: player.key, status: 'ok', titleNo: null, seeded: false, isNew: false };
    let latest = null;
    try {
      latest = await stationNotice(player.stations.soop);
    } catch (e) {
      rec.status = 'error';
      rec.error = String((e && e.message) || e).slice(0, 80);
      out.players.push(rec);
      continue;
    }
    if (!latest || !latest.titleNo) { rec.status = 'empty'; out.players.push(rec); continue; }
    rec.titleNo = latest.titleNo;
    rec.title = latest.titleName;

    const prev = state.players[player.key];
    if (!prev || !prev.titleNo) {
      /* 초기 시딩: 저장만 하고 보내지 않습니다. */
      rec.seeded = true;
      out.seeded++;
      state.players[player.key] = Object.assign({}, latest, {
        soop: player.stations.soop, seeded: true, seededAt: now
      });
      out.players.push(rec);
      continue;
    }

    if (Number(latest.titleNo) > Number(prev.titleNo)) {
      rec.isNew = true;
      /* v3.57.1 — '선수 본인의 일반 게시판 글'까지 소식으로 넓히면서, 몇 달 전 글
       * (예: 2026-06-21 스매쉬 출전 안내)이 뒤늦게 '새 공지'로 잡혀 알림이 몰리지 않게 합니다.
       *  · 공지(104)·is_notice 글은 예전 그대로 바로 알립니다.
       *  · 본인 일반 글만, 작성 7일이 지났으면 알리지 않고 저장만 따라잡습니다. */
      const postedMs = latest.posted ? Date.parse(latest.posted + 'T00:00:00+09:00') : NaN;
      if (latest.byAuthor && !isNaN(postedMs) && Date.now() - postedMs > 7 * 86400000) {
        rec.stale = true;
        state.players[player.key] = Object.assign({}, prev, latest, {
          soop: player.stations.soop, checkedAt: now
        });
        out.players.push(rec);
        continue;
      }
      const noticeTitle = latest.titleName;
      /* v3.55.0 — 방송국 공지 제목도 구독자 언어로 옮겨 보냅니다(실패하면 원문). */
      const noticeTr = dry ? {} : await titletr.translateTitle(noticeTitle, langsFor(await subsList(subs)));
      const payload = function (lang) {
        const tx = notiftext.notice(lang, { player: player, isAlt: false, noticeTitle: noticeTitle, titleTr: noticeTr });
        return {
          title: tx.title,
          body: tx.body,
          lang: tx.lang,
          tag: 'notice-' + player.key + '-' + latest.titleNo,
          url: latest.url,
          kind: 'notice',
          player: player.key
        };
      };
      const res = await broadcast(subs, function (prefs) {
        return (!prefs || prefs.notice !== false) && showOn(prefs, player.key);
      }, payload, dry);
      out.pushes.push(Object.assign({ player: player.key, titleNo: latest.titleNo }, res));
    }

    state.players[player.key] = Object.assign({}, prev, latest, {
      soop: player.stations.soop, checkedAt: now
    });
    out.players.push(rec);
  }

  out.newCount = out.pushes.length;
  /* v3.67.30 — 선수별 기록이 직전과 같으면 NOTICE_KEY 를 다시 쓰지 않습니다(5분마다 checkedAt 만 바뀌던 SET). */
  const changed = !saved || beforeSig !== noticesSig(state.players);
  if (changed) {
    state.checkedAt = now;
    try { await store.setJSON(NOTICE_KEY, state); } catch (e) {
      out.storeError = String((e && e.message) || e).slice(0, 80);
    }
  }
  if (mainState) mainState.noticesCheckedAt = now;
  return out;
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') return json(res, 204, {});
  if (req.method !== 'GET' && req.method !== 'POST') return fail(res, 405, 'GET · POST 만 지원해요');

  const url = new URL(req.url || '/api/check', 'https://dk-signal.vercel.app');
  const auth = authorize(req, url);
  if (!auth.ok) return fail(res, 401, '토큰이 올바르지 않아요', { auth: auth.mode });

  const summary = await runCheck({
    dry: url.searchParams.get('dry') === '1',
    only: url.searchParams.get('only') || '',
    test: url.searchParams.get('test') || '',
    fresh: url.searchParams.get('fresh') === '1'
  });

  return json(res, 200, Object.assign({ ok: true }, summary));
};

/* v3.57.2 — 🗳️ SLL 멸망전 투표 마감 알림 2건 (23:00 · 23:30 KST · 2026-12-09 하루)
 *  · nowMs 를 받는 이유: 검증(tools/api_smoke.js)이 시각을 바꿔 23:00·23:30 을 시험하기 위해서입니다.
 *    HTTP 로는 시각을 바꿀 수 없습니다(누구나 일찍 보내게 만들 수 있으면 안 되니까요).
 *  · dry 면 Redis 중복 키를 만들지 않고 보낼 내용만 돌려줍니다. */
function kstClock(ms) {
  const d = new Date((ms == null ? Date.now() : ms) + 9 * 3600 * 1000);
  const p = function (n) { return (n < 10 ? '0' : '') + n; };
  return {
    date: d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()),
    hm: p(d.getUTCHours()) + ':' + p(d.getUTCMinutes())
  };
}

async function checkSllCountdown(subs, dry, nowMs) {
  const out = { status: 'none', pushes: [] };
  const clock = kstClock(nowMs);
  if (clock.date !== SLL.date) { out.status = 'closed'; return out; }
  /* 23:00~23:29 → 1시간 전 · 23:30~23:59 → 30분 전 (그 밖의 시간은 조용히 지나갑니다) */
  const phase = clock.hm >= '23:30' ? '30m' : (clock.hm >= '23:00' ? '1h' : '');
  if (!phase) { out.status = 'waiting'; return out; }

  /* 이미 보냈으면 다시 보내지 않습니다(크론이 1분마다 돌아도 딱 1번). */
  if (!dry) {
    let claimed = false;
    try {
      claimed = await store.setNX(SLL.keys[phase], new Date().toISOString(), SLL.keepSec);
    } catch (e) { claimed = false; }
    if (!claimed) { out.status = 'duplicate'; out.phase = phase; return out; }
  }

  const payload = function (lang) {
    const tx = notiftext.sllVote(lang, phase);
    return {
      title: tx.title,
      body: tx.body,
      lang: tx.lang,
      tag: 'sll-' + phase,
      url: SLL.url,
      kind: 'notice',
      player: SLL.player
    };
  };
  /* 방송국 공지 알림과 같은 대상 — 공지 알림을 끄지 않았고, 도란을 끄지 않은 기기. */
  const res = await broadcast(subs, function (prefs) {
    return (!prefs || prefs.notice !== false) && showOn(prefs, SLL.player);
  }, payload, dry);
  out.status = dry ? 'preview' : 'sent';
  out.phase = phase;
  out.pushes.push(Object.assign({ event: 'sll', phase: phase, at: clock.hm }, res));
  return out;
}

/* v3.64.0 — 🔒 주간 한정 히든 오픈 30분 전(월 19:30~19:59 KST) 알림 1회.
 *  · 지금 /api/check 는 외부 크론(cron-job.org)이 1분마다 부르므로 19:30 첫 분에 그대로 나갑니다.
 *  · 같은 주에 두 번 나가지 않도록 Redis SETNX(dk:weekly:push:W01)로 막습니다(7일 보관).
 *  · nowMs 는 검증용(HTTP 로는 시각을 바꿀 수 없습니다 — SLL 알림과 같은 규칙). */
async function checkWeeklyPush(subs, dry, nowMs) {
  const out = { status: 'none', pushes: [] };
  const now = nowMs == null ? Date.now() : Number(nowMs);
  const k = new Date(now + 9 * 3600 * 1000);
  if (k.getUTCDay() !== 1) { out.status = 'closed'; return out; }       /* 월요일만 */
  const hm = k.getUTCHours() * 60 + k.getUTCMinutes();
  if (hm < 19 * 60 + 30 || hm >= 20 * 60) { out.status = 'waiting'; return out; }
  const open = Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate(), 11, 0, 0);  /* 20:00 KST */
  const idx = Math.round((open - Date.UTC(2026, 11, 14, 11, 0, 0)) / (7 * 86400000));
  if (idx < 0 || idx > 11) { out.status = 'closed'; return out; }
  const week = 'W' + ('0' + (idx + 1)).slice(-2);
  out.week = week;
  const key = 'dk:weekly:push:' + week;
  if (!dry) {
    let claimed = false;
    try { claimed = await store.setNX(key, new Date().toISOString(), 7 * 86400); } catch (e) { claimed = false; }
    if (!claimed) { out.status = 'duplicate'; return out; }
  }
  const payload = function (lang) {
    const tx = notiftext.weeklyOpen(lang, week);
    return { title: tx.title, body: tx.body, lang: tx.lang, tag: 'weekly-' + week, url: './?tab=game' };
  };
  const res = await broadcast(subs, function (prefs) {
    return !prefs || prefs.notice !== false;
  }, payload, dry);
  out.status = dry ? 'preview' : 'sent';
  const kk = new Date(now + 9 * 3600 * 1000);
  const pp = function (n) { return (n < 10 ? '0' : '') + n; };
  out.pushes.push(Object.assign({ event: 'weekly', week: week, at: pp(kk.getUTCHours()) + ':' + pp(kk.getUTCMinutes()) }, res));
  return out;
}

/* 예약 발송 — 시간이 된 예약을 실제로 보냅니다.
 *  · dry(미리보기)일 때는 목록을 건드리지 않고 '보낼 내용'만 돌려줍니다.
 *  · 발송 직전에 claimDue() 가 status 를 'sending' 으로 바꿔 두 번 나가지 않게 합니다.
 *  v3.67.30 — rowsPre: runCheck 가 MGET 으로 함께 읽어 둔 목록(주면 다시 GET 하지 않음). */
async function runScheduled(subs, dry, rowsPre) {
  const out = { status: 'none', pushes: [] };
  const now = Date.now();
  if (dry) {
    const rows = await schedule.list(now, rowsPre);
    const due = rows.filter(function (r) { return Date.parse(r.at) <= now; });
    out.status = due.length ? 'preview' : 'none';
    const list = due.length ? await subsList(subs) : [];
    out.pushes = due.map(function (r) { return { id: r.id, at: r.at, title: r.title, targets: list.length, sent: 0, dryRun: true, preview: { title: r.title, body: r.body } }; });
    return out;
  }
  const due = await schedule.claimDue(now, rowsPre);
  if (!due.length) return out;
  out.status = 'sent';
  for (const item of due) {
    const payload = {
      title: item.title,
      body: item.body,
      tag: 'sched-' + item.id,
      url: './',
      kind: 'broadcast'
    };
    const res = await broadcast(subs, function () { return true; }, payload, false);
    out.pushes.push(Object.assign({ id: item.id, at: item.at, title: item.title }, res));
  }
  try { await schedule.remove(due.map(function (r) { return r.id; }), now); } catch (e) {}
  return out;
}

/* 점검 1회 실행 — 핸들러와 관리자 화면(api/config.js)이 같이 씁니다. */
async function runCheck(opts) {
  const dry = !!(opts && opts.dry);
  const only = (opts && opts.only) || '';
  const test = (opts && opts.test) || '';
  const started = Date.now();
  const onlyList = parseOnly(only);
  const want = function (name) { return !onlyList.length || onlyList.indexOf(name) > -1; };
  /* ?dry=1 · ?only=… · ?fresh=1 · 관리자 '지금 바로 점검'은 주기 제한을 무시합니다. */
  const force = dry || !!(opts && (opts.force || opts.fresh)) || onlyList.length > 0;

  /* v3.67.30 — 매 회차 읽던 5개 키(state·subs:meta·stats·notices·schedule)를 MGET 1회로 합칩니다(명령 5→1).
   *  못 읽으면 모두 null 로 두고 예전과 같은 기본값 경로를 탑니다. */
  let pre = [null, null, null, null, null];
  try {
    const got = await store.getJSONMany([STATE_KEY, subsmeta.META_KEY, stats.KEY, NOTICE_KEY, schedule.KEY]);
    if (Array.isArray(got)) pre = got;
  } catch (e) { pre = [null, null, null, null, null]; }
  let state = pre[0] && typeof pre[0] === 'object' ? pre[0] : null;
  state = state || { version: 3, official: {}, solo: {}, live: {}, ingame: {} };

  /* v3.65.3 — 구독자 목록(dk:subs, 약 0.5MB)은 '실제로 알림을 보낼 때'만 읽습니다(지연 로딩).
   *  · targets(관리자 화면·일별 통계 숫자)는 구독 저장 시 남긴 작은 요약(dk:subs:meta)을 씁니다.
   *  · 요약이 없으면 배포 직후 첫 회차에만 목록을 한 번 읽어 만들고, 그 뒤로는 읽지 않습니다. */
  let subsMemo = null;
  let subsLoading = null;
  function getSubs() {
    if (subsMemo) return Promise.resolve(subsMemo);
    if (!subsLoading) subsLoading = loadSubs().then(function (list) { subsMemo = list; return list; });
    return subsLoading;
  }
  let subsMeta = pre[1] && typeof pre[1] === 'object' ? pre[1] : null;
  let targets = subsmeta.targets(subsMeta);
  if (!targets) {
    subsMeta = subsmeta.of(await getSubs());
    targets = subsmeta.targets(subsMeta);
    try { await store.setJSON(subsmeta.META_KEY, subsMeta); } catch (e) { /* 실패해도 다음 회차에 다시 */ }
  }

  /* 오늘 구독자 증감·최근 7일 기록 (v3.67.30 — MGET 으로 함께 읽은 dk:stats:daily 값을 그대로 넘김) */
  let daily = null;
  try { daily = await stats.observe(targets.total, pre[2]); } catch (e) { daily = null; }

  /* 구독 기기로 테스트 푸시 보내기 (?test=1) — 잠금화면 알림이 실제로 도착하는지 확인용 */
  let testResult = null;
  if (test) {
    const testTag = 'dk-test-' + Date.now();
    const payload = function (lang) {
      const tx = notiftext.test(lang);
      return {
        title: tx.title,
        body: tx.body,
        lang: tx.lang,
        tag: testTag,
        url: './',
        kind: 'test'
      };
    };
    const t = await broadcast(getSubs, function () { return true; }, payload, dry);
    testResult = Object.assign({ event: 'test' }, t);
  }

  let official;
  if (!want('official')) {
    official = { status: 'skipped' };
  } else if (!force && !dueFor(state.official, OFFICIAL_MIN_MS)) {
    official = { status: 'throttled', checkedAt: (state.official && state.official.checkedAt) || null };
  } else {
    state.official = state.official || {};
    state.official.attemptedAt = new Date().toISOString();
    official = await checkOfficial(state, getSubs, dry).catch(function (e) {
      return { status: 'error', error: String(e && e.message ? e.message : e) };
    });
  }
  /* v3.27.0 — 이번 회차에 확인할 계정 계획(라운드로빈 커서 포함). 솔랭·인게임이 같은 계획을 씁니다.
   * 솔랭·인게임을 둘 다 건너뛰는 회차(?only=official 등)에는 커서를 움직이지 않습니다. */
  const accountPlan = (want('solo') || want('ingame')) ? accountsLib.plan(state) : null;
  const solo = !want('solo') ? { status: 'skipped' } : await checkSolo(state, getSubs, dry, accountPlan).catch(function (e) {
    return { status: 'error', error: String(e && e.message ? e.message : e) };
  });
  const live = !want('live') ? { status: 'skipped', players: [], pushes: [] } : await checkLive(state, getSubs, dry).catch(function (e) {
    return { status: 'error', error: String(e && e.message ? e.message : e), players: [], pushes: [] };
  });
  const ingame = !want('ingame') ? { status: 'skipped', players: [], pushes: [] } : await checkIngame(state, getSubs, dry, accountPlan).catch(function (e) {
    return { status: 'error', error: String(e && e.message ? e.message : e), players: [], pushes: [] };
  });
  const notices = !want('notices') ? { status: 'skipped', players: [], pushes: [] } : await checkNotices(getSubs, dry, force, pre[3], state).catch(function (e) {
    return { status: 'error', error: String(e && e.message ? e.message : e), players: [], pushes: [] };
  });

  /* 예약 발송 — 관리자 화면에서 잡아 둔 알림 중 시간이 된 것 (dry 면 발송하지 않고 그대로 둡니다) */
  const scheduled = await runScheduled(getSubs, dry, pre[4]).catch(function (e) {
    return { status: 'error', error: String((e && e.message) || e).slice(0, 120), pushes: [] };
  });

  /* v3.57.2 — 🗳️ SLL 멸망전 투표 마감 알림(12/09 23:00 · 23:30 · 각 1회)
   *  · ?only=… 로 일부 점검만 도는 크론 설정이어도 이 알림은 빠지지 않게 `only` 와 상관없이 돌립니다
   *    (12/09 하루만 해당하고, 같은 분에 두 번 보내지 않도록 Redis 키로 막습니다). */
  const sll = await checkSllCountdown(getSubs, dry, opts && opts.nowMs).catch(function (e) {
    return { status: 'error', error: String((e && e.message) || e).slice(0, 120), pushes: [] };
  });

  /* v3.64.0 — 🔒 주간 한정 히든 오픈 30분 전 알림(월 19:30 · 주 1회) */
  const weeklyPush = await checkWeeklyPush(getSubs, dry, opts && opts.nowMs).catch(function (e) {
    return { status: 'error', error: String((e && e.message) || e).slice(0, 120), pushes: [] };
  });

  /* 사라진 구독 정리 */
  const goneIds = [].concat(
    (official.pushes || []).reduce(function (a, p) { return a.concat(p.gone || []); }, []),
    (solo.pushes || []).reduce(function (a, p) { return a.concat(p.gone || []); }, []),
    (live.pushes || []).reduce(function (a, p) { return a.concat(p.gone || []); }, []),
    (ingame.pushes || []).reduce(function (a, p) { return a.concat(p.gone || []); }, []),
    (notices.pushes || []).reduce(function (a, p) { return a.concat(p.gone || []); }, []),
    (scheduled.pushes || []).reduce(function (a, p) { return a.concat(p.gone || []); }, []),
    (sll.pushes || []).reduce(function (a, p) { return a.concat(p.gone || []); }, []),
    (weeklyPush.pushes || []).reduce(function (a, p) { return a.concat(p.gone || []); }, [])
  );
  let pruned = 0;
  if (goneIds.length && store.durable()) {
    const list = await getSubs();
    const left = list.filter(function (s) { return goneIds.indexOf(s.id) === -1; });
    pruned = list.length - left.length;
    if (pruned > 0) {
      subsMemo = left;
      const leftMeta = subsmeta.of(left);
      try {
        await store.setJSON(SUBS_KEY, left);
        await store.setJSON(subsmeta.META_KEY, leftMeta);
        /* v3.67.4 — 기기별 사본(dk:sub:idx)에서도 빠진 기기를 지웁니다(다음 확인이 목록을 안 읽게). */
        await subidx.delMany(goneIds);
      } catch (e) { /* 저장 실패는 다음 회차에 다시 */ }
      subsMeta = leftMeta;
      targets = subsmeta.targets(leftMeta);
      /* 관리자 v2: 만료 정리 이력(시각·지운 수·정리 뒤 활성 수)을 남깁니다. */
      try { await subslog.note({ at: new Date().toISOString(), pruned: pruned, active: left.length, kind: 'check' }); } catch (e) {}
    }
  }

  /* 이번 회차에 목록을 실제로 읽었으면(발송·정리) 정확한 숫자로 요약을 다시 남깁니다.
   * v3.67.30 — 숫자·집계가 직전 요약과 같으면(at 시각만 다름) 다시 쓰지 않습니다. */
  if (subsMemo) {
    const fresh = subsmeta.of(subsMemo);
    targets = subsmeta.targets(fresh);
    if (!subsmeta.sameCounts(subsMeta, fresh)) {
      try { await store.setJSON(subsmeta.META_KEY, fresh); } catch (e) {}
    }
  }

  const summary = {
    at: new Date().toISOString(),
    tookMs: Date.now() - started,
    dry: dry,
    pushed: (official.pushes || []).length + (solo.pushes || []).length + (live.pushes || []).length + (ingame.pushes || []).length + (notices.pushes || []).length + (sll.pushes || []).length + (weeklyPush.pushes || []).length,
    pruned: pruned,
    targets: targets,
    daily: daily,
    dailyDelta: daily ? daily.delta : 0,
    pushReady: push.ready(),
    test: testResult,
    scheduled: { status: scheduled.status || (scheduled.pushes && scheduled.pushes.length ? 'sent' : 'none'), sent: scheduled.pushes ? scheduled.pushes.filter(function (p) { return (p.sent || 0) > 0; }).length : 0, pushes: scheduled.pushes || [], error: scheduled.error || null },
    official: { status: official.status, next: official.next || null, pushes: official.pushes || [] },
    live: { status: live.status, liveCount: live.liveCount || 0, locked: live.locked || [], players: live.players || [], pushes: live.pushes || [] },
    ingame: { status: ingame.status, accounts: ingame.accounts || 0, inGameCount: ingame.inGameCount || 0, players: ingame.players || [], pushes: ingame.pushes || [] },
    notices: { status: notices.status, seeded: notices.seeded || 0, newCount: notices.newCount || 0, players: notices.players || [], pushes: notices.pushes || [] },
    sll: { status: sll.status, phase: sll.phase || null, pushes: sll.pushes || [] },
    weekly: { status: weeklyPush.status, week: weeklyPush.week || null, pushes: weeklyPush.pushes || [], error: weeklyPush.error || null },
    solo: { status: solo.status, accounts: solo.accounts || 0, players: (solo.players || []).map(function (p) {
      return { key: p.key, riotId: p.riotId || '', role: p.role || 'main', status: p.status, latestId: p.latestId || null, isNew: !!p.isNew, archived: p.archived || 0 };
    }), pushes: solo.pushes || [] }
  };

  /* LIVE_FAST_PATCH (v3.67.25, 2026-12-18) — 부분 점검(?only=…)은 전체 상태를 덮어쓰지 않습니다.
   *  라이브 감시 워처가 '방송이 켜진 순간'에만 ?only=live 를 부르는데, 그때 dk:state 를 통째로 되쓰면
   *  같은 순간에 돈 1분 크론의 솔랭·공식 진행이 사라질 수 있었습니다(잃어버린 갱신 → 중복 알림 위험).
   *   · 쓰기 직전에 dk:state 를 다시 읽어 '이번 회차에 실제로 확인한 칸'만 갈아 끼웁니다.
   *   · dk:lastcheck(관리자 화면의 '최근 점검')는 전체 점검일 때만 씁니다 — 부분 점검이
   *     official/solo/ingame 을 'skipped' 로 덮어써 관리자 카드가 어긋나지 않게. */
  let toSave = state;
  if (onlyList.length) {
    try {
      const fresh = await store.getJSON(STATE_KEY);
      if (fresh && typeof fresh === 'object') {
        toSave = Object.assign({}, fresh);
        if (!toSave.version) toSave.version = state.version || 3;
        if (want('official')) toSave.official = state.official;
        if (want('solo')) toSave.solo = state.solo;
        if (want('live')) toSave.live = state.live;
        if (want('ingame')) toSave.ingame = state.ingame;
        /* v3.67.30 — 공지 확인 시각(5분 주기 제한용)도 부분 점검에서 함께 옮깁니다 */
        if (want('notices') && state.noticesCheckedAt) toSave.noticesCheckedAt = state.noticesCheckedAt;
      }
    } catch (e) { toSave = state; }
  }

  /* v3.67.30 — dk:lastcheck(관리자 '최근 점검')는 5분에 1회만 씁니다.
   *  마지막 기록 시각은 dk:state.lastcheckAt 에 남고(추가 명령 없음), force 회차(관리자 점검·fresh·dry)는 바로 갱신합니다. */
  const lastAtMs = state.lastcheckAt ? Date.parse(state.lastcheckAt) : 0;
  const writeLastcheck = !onlyList.length && (force || !lastAtMs || (started - lastAtMs) >= LASTCHECK_MIN_MS);
  try {
    if (writeLastcheck) {
      await store.setJSON('dk:lastcheck', summary, 604800);
      toSave.lastcheckAt = summary.at;
    }
    await store.setJSON(STATE_KEY, toSave);
  } catch (e) { summary.storeError = String(e && e.message ? e.message : e); }

  summary.partial = onlyList.length > 0;
  return summary;
}

module.exports.runCheck = runCheck;
module.exports.runScheduled = runScheduled;   /* 로컬 검증용 */
module.exports.checkSllCountdown = checkSllCountdown;   /* v3.57.2 검증용(시각을 바꿔 23:00·23:30 시험) */
module.exports.checkWeeklyPush = checkWeeklyPush;      /* v3.64.0 검증용(월 19:30 알림 1회) */
module.exports.broadcast = broadcast;   /* tools/api_smoke.js 병렬 발송 검증용 */
module.exports.checkLive = checkLive;   /* tools/check_live_test.js 단위 검증용 */
