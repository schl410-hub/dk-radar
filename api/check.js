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
const { getDkOfficial } = require('./_lib/official');
const { getLive } = require('./_lib/live');
const { loadProIndex } = require('./_lib/pros');
const { buildLiveGame } = require('./_lib/ingame');
const { championKey, championIcon, championSplash } = require('./_lib/champions');
const { championKo } = require('./_lib/champ-ko');
const { stationNotice } = require('./_lib/soop-notice');

const STATE_KEY = 'dk:state';
/* 푸시 문구에 쓰는 게임 모드 이름 (화면의 ingame.mode.* 와 같은 말) */
const MODE_KO = {
  solo: '솔로랭크', flex: '자유랭크', aram: '칼바람', arena: '아레나',
  normal: '일반 게임', clash: '격전', other: '인게임'
};
const NOTICE_KEY = 'dk:state.notices';
const SUBS_KEY = 'dk:subs';
const SOON_MS = 40 * 60 * 1000; /* 경기 시작 40분 전 알림 */
/* 1분 주기 점검에서 바깥 API를 너무 자주 치지 않도록 두 가지만 간격을 둡니다.
 *  - 공식 일정(lolesports) 2분: '경기 40분 전' 알림은 최대 2분 늦어도 충분합니다.
 *  - SOOP 방송국 공지 5분: 공지 알림은 전적·인게임보다 급하지 않습니다. */
const OFFICIAL_MIN_MS = 2 * 60 * 1000;
const NOTICE_MIN_MS = 5 * 60 * 1000;
const PUUID_TTL = 2592000;
/* PUUID 는 Riot 키(앱)마다 다르게 암호화되어 발급됩니다 — 캐시 키에 키 지문을 넣어 자동으로 새로 조회합니다. */
const KEY_FP = require('crypto').createHash('sha256')
  .update(process.env.RIOT_API_KEY || 'none').digest('hex').slice(0, 10);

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

async function broadcast(subs, matchPref, payload, dry) {
  const targets = subs.filter(function (s) { return s && s.prefs && matchPref(s.prefs); });
  const sent = [];
  const gone = [];
  const errors = [];
  if (dry || process.env.PUSH_DRY_RUN === '1' || !push.ready()) {
    return {
      targets: targets.length,
      sent: dry || process.env.PUSH_DRY_RUN === '1' ? 0 : 0,
      dryRun: true,
      pushReady: push.ready(),
      gone: [],
      errors: [],
      preview: payload
    };
  }
  const startedAt = Date.now();
  const results = await sendMany(targets, payload);
  for (let i = 0; i < results.length; i++) {
    const sub = targets[i];
    const r = results[i] || { status: 'error' };
    if (r.status === 'sent') sent.push(sub.id);
    else if (r.status === 'gone') gone.push(sub.id);
    else errors.push({ id: sub.id, status: r.status, code: r.code || 0 });
  }
  const tookMs = Date.now() - startedAt;
  /* 실제로 시도한 알림만 기록합니다 (테스트·미리보기 제외).
   * 실패·410 건수는 관리자 v2 의 '최근 발송 이력'과 7일 성공률에 그대로 쓰입니다. */
  if (sent.length || errors.length || gone.length) {
    try {
      await pushlog.record({
        at: new Date().toISOString(),
        type: payload.kind || 'etc',
        title: payload.title || '',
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
    try { await notiflog.note(payload); } catch (e) { /* 기록 실패가 발송 결과를 바꾸지 않게 */ }
  }
  return { targets: targets.length, sent: sent.length, dryRun: false, pushReady: true, gone: gone, errors: errors, tookMs: tookMs, preview: payload };
}

async function puuidFor(player, forceFresh) {
  const key = 'dk:riot:puuid:' + KEY_FP + ':' + player.key;
  if (!forceFresh) {
    try {
      const hit = await store.getJSON(key);
      if (hit && hit.puuid) return hit.puuid;
    } catch (e) {}
  }
  const puuid = await riot.accountPuuid(player.riotId);
  try { await store.setJSON(key, { puuid: puuid, riotId: player.riotId }, PUUID_TTL); } catch (e) {}
  return puuid;
}

/* Riot 키를 바꾸면 예전 키로 받아 둔 PUUID 가 'Exception decrypting' 으로 거절됩니다.
 * 그때는 캐시를 건너뛰고 한 번만 새로 받아 다시 조회합니다. */
function puuidRejected(e) {
  return /decrypting|Invalid UUID|invalid puuid/i.test(String((e && (e.body || e.message)) || ''));
}

async function checkSolo(state, subs, dry) {
  const out = { status: 'no_key', players: [], pushes: [] };
  if (!riot.hasKey()) return out;

  state.solo = state.solo || {};
  const results = await Promise.all(PLAYERS.map(async function (player) {
    const rec = { key: player.key, nameKo: player.nameKo, status: 'ok', latestId: null, isNew: false };
    try {
      let puuid = await puuidFor(player);
      let ids;
      try {
        ids = await riot.matchIds(puuid, 3);
      } catch (e) {
        if (!puuidRejected(e)) throw e;
        puuid = await puuidFor(player, true);
        ids = await riot.matchIds(puuid, 3);
      }
      if (!ids.length) { rec.status = 'empty'; return rec; }
      rec.latestId = ids[0];
      const prev = state.solo[player.key] && state.solo[player.key].latestId;
      if (!prev) {
        rec.status = 'baseline';
        state.solo[player.key] = { latestId: ids[0], updatedAt: new Date().toISOString() };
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
        const detail = await riot.matchDetail(fresh[0]).catch(function () { return null; });
        const row = detail ? riot.mapMatch(detail, puuid) : null;
        rec.latest = row;
        state.solo[player.key] = { latestId: ids[0], updatedAt: new Date().toISOString() };
        if (row) {
          /* v3.20.0: 제목에 결과·KDA, 본문에 포지션·경기 시간, 그리고 챔피언 썸네일(icon)과
           * 16:9 스플래시(image)를 함께 보냅니다. */
          const ck = championKey(row.champId, row.champ);
          const payload = {
            title: '🏁 ' + player.nameKo + ' · ' + (row.champ || '솔로랭크') + (row.win ? ' 승리!' : ' 패배!') + ' (' + row.kda + ')',
            body: [MODE_KO.solo, row.role, row.dur].filter(Boolean).join(' · '),
            tag: 'solo-' + player.key + '-' + fresh[0],
            url: './?tab=solo&player=' + player.key,
            kind: 'solo',
            player: player.key,
            /* v3.24.0 지난 알림함: 게임 모드(솔랭/칼바람/자랭…)와 챔피언을 함께 남깁니다. */
            mode: 'solo',
            champ: row.champ || ''
          };
          if (ck) { payload.icon = championIcon(ck); payload.image = championSplash(ck); }
          const res = await broadcast(subs, function (prefs) {
            return Array.isArray(prefs.solo) && prefs.solo.indexOf(player.key) > -1;
          }, payload, dry);
          if (fresh.length > 1) {
            /* 한 번에 여러 판이 새로 잡히면 요약 한 번 더 */
            const extra = {
              title: player.nameKo + ' · 솔로랭크 ' + fresh.length + '경기',
              body: '새로 끝난 ' + fresh.length + '경기를 확인해 보세요.',
              tag: 'solo-' + player.key + '-batch',
              url: './?tab=solo&player=' + player.key,
              kind: 'solo',
              player: player.key,
              mode: 'solo'
            };
            const res2 = await broadcast(subs, function (prefs) {
              return Array.isArray(prefs.solo) && prefs.solo.indexOf(player.key) > -1;
            }, extra, dry);
            out.pushes.push(Object.assign({ player: player.key, count: fresh.length }, res2));
          } else {
            out.pushes.push(Object.assign({ player: player.key, count: 1 }, res));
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
  const okCount = results.filter(function (r) { return r.status === 'ok' || r.status === 'baseline'; }).length;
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
      const payload = {
        title: 'DK 새 공식 경기 일정',
        body: next.dayLabel + ' ' + next.time + ' vs ' + (next.opponent ? next.opponent.name : 'TBD') + ' · ' + next.league.name,
        tag: 'official-new-' + next.id,
        url: './?tab=official',
        kind: 'official'
      };
      const res = await broadcast(subs, function (prefs) { return prefs.official !== false; }, payload, dry);
      out.pushes.push(Object.assign({ event: 'new_match' }, res));
    }
    const msLeft = next.epoch - now;
    if (msLeft > 0 && msLeft <= SOON_MS && state.official.startNotifiedId !== next.id) {
      const mins = Math.max(1, Math.round(msLeft / 60000));
      const payload = {
        title: 'DK 경기 ' + mins + '분 전',
        body: next.time + ' vs ' + (next.opponent ? next.opponent.name : 'TBD') + ' · ' + next.league.name + ' (' + next.block + ')',
        tag: 'official-soon-' + next.id,
        url: './?tab=official',
        kind: 'official'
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

/* 인게임: 새 게임에 들어가면 알립니다. 같은 게임은 state.ingame 에 gameId 를 남겨 두 번 보내지 않습니다.
 * 솔랭 알림을 켠 기기로 보내고(prefs.ingame 이 있으면 그 목록을 우선), 게임이 끝나면 상태를 지웁니다. */
async function checkIngame(state, subs, dry) {
  const out = { status: 'no_key', players: [], pushes: [] };
  if (!riot.hasKey()) return out;

  state.ingame = state.ingame || {};
  const first = !state.ingame.initialized;
  let proIndex = { byPuuid: {}, byRiotId: {}, resolved: 0, total: 0 };
  try { proIndex = await loadProIndex(store, riot, 0); } catch (e) { /* 매치업 표시만 비게 됩니다 */ }

  const dkByPuuid = {};
  const puuids = {};
  for (const player of PLAYERS) {
    try {
      const puuid = await puuidFor(player);
      puuids[player.key] = puuid;
      dkByPuuid[puuid] = player;
    } catch (e) { /* 계정 조회 실패는 인게임 아님으로 */ }
  }

  for (const player of PLAYERS) {
    const puuid = puuids[player.key];
    const rec = { key: player.key, inGame: false, was: !!state.ingame[player.key], notified: false };
    if (!puuid) { rec.status = 'no_puuid'; out.players.push(rec); continue; }
    let game = null;
    try {
      game = await riot.spectator(puuid);
    } catch (e) {
      rec.status = e.status === 429 ? 'rate_limited' : 'error';
      rec.error = String(e.message || e).slice(0, 80);
      out.players.push(rec);
      continue;
    }

    if (!game || !game.gameId) {
      state.ingame[player.key] = null;
      out.players.push(rec);
      continue;
    }

    rec.inGame = true;
    rec.gameId = Number(game.gameId);
    const prev = state.ingame[player.key];
    const prevId = prev && prev.gameId ? Number(prev.gameId) : 0;

    if (!first && rec.gameId !== prevId) {
      const built = buildLiveGame(game, { mePuuid: puuid, meKey: player.key, dkByPuuid: dkByPuuid, proByPuuid: proIndex.byPuuid });
      const me = (built && built.me) || {};
      const extra = [];
      if (built) {
        built.dk.allies.forEach(function (a) { extra.push('🤝 ' + a.nameKo); });
        built.dk.enemies.forEach(function (a) { extra.push('🔥 vs ' + a.nameKo); });
        /* v3.24.0: 같은 팀 프로(🤝 with)도 상대 팀 프로(⚔️ vs)와 나란히 — 칼바람·솔랭·자랭 구분 없이 */
        built.pros.forEach(function (p) {
          var nm = (p.name || p.nameKo || '') + (p.team ? '(' + p.team + ')' : '');
          extra.push((p.ally ? '🤝 with ' : '⚔️ vs ') + nm);
        });
      }
      /* v3.24.2: 제목은 '🔴 스매쉬 · 아지르 · 칼바람 게임 시작!', 본문은 '칼바람 · 원딜 · 🤝 카나비 · ⚔️ vs 쵸비'.
       * 챔피언 이름은 Spectator-V5 가 id 만 주므로 champ-ko 표로 한국어로 바꾸고(못 찾으면 영어 이름),
       * 모드는 queueKey → MODE_KO 로 '솔로랭크 · 자유랭크 · 칼바람 · 아레나 · 일반 게임 · 격전'(없으면 '인게임').
       * 챔피언 썸네일(icon)과 16:9 스플래시(image)를 함께 보냅니다. */
      const ck = championKey(me.championId, me.champion);
      const modeKey = (built && built.queueKey) || 'other';
      const modeName = MODE_KO[modeKey] || MODE_KO.other;
      const champKo = me.champion ? championKo(me.championId, me.champion) : '';
      const line = [modeName, player.posKo || ''].filter(Boolean).join(' · ');
      const payload = {
        title: '🔴 ' + player.nameKo + (champKo ? ' · ' + champKo : '') + ' · ' + modeName + ' 게임 시작!',
        body: line + (extra.length ? ' · ' + extra.join(' · ') : ' · 지금 인게임에 들어갔어요'),
        tag: 'ingame-' + player.key + '-' + rec.gameId,
        url: './?tab=feed&player=' + player.key,
        kind: 'ingame',
        player: player.key,
        /* v3.24.0 지난 알림함: queueKey(solo·aram·flex·arena…)로 모드 배지를 그리고,
         * 같은 판에 있던 프로(같은 팀/상대 팀)를 함께 남겨 나중에도 배지가 보이게 합니다. */
        mode: (built && built.queueKey) || 'other',
        champ: me.champion || '',
        pros: built ? built.pros.slice(0, 8).map(function (p) {
          return { name: p.name || p.nameKo || '', team: p.team || '', ally: !!p.ally };
        }) : []
      };
      if (ck) { payload.icon = championIcon(ck); payload.image = championSplash(ck); }
      const res = await broadcast(subs, function (prefs) {
        if (prefs.ingame === false) return false;
        if (Array.isArray(prefs.ingame)) return prefs.ingame.indexOf(player.key) > -1;
        return Array.isArray(prefs.solo) && prefs.solo.indexOf(player.key) > -1;
      }, payload, dry);
      rec.notified = true;
      out.pushes.push(Object.assign({ player: player.key, gameId: rec.gameId }, res));
    }

    state.ingame[player.key] = { gameId: rec.gameId, since: new Date().toISOString() };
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
 *    2) 같은 선수의 라이브 알림은 마지막 발송(lastNotifiedAt) 기준 30분 동안 다시 보내지 않습니다. */
const LIVE_COOLDOWN_MS = 30 * 60 * 1000;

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
    /* 전 플랫폼 조회 실패 — 이번 점검 결과는 '모른다' 로 보고 이전 상태를 지킵니다. */
    const unknown = !cur.live && probes.length > 0 && !anyOk;
    const liveNow = cur.live ? true : (unknown ? !!prev.live : false);
    const rec = { key: player.key, live: liveNow, was: !!prev.live, platform: cur.platform || (unknown ? prev.platform || null : null) };
    if (unknown) rec.unconfirmed = true;

    if (!first && liveNow && !prev.live) {
      const lastAt = prev.lastNotifiedAt ? Date.parse(prev.lastNotifiedAt) : 0;
      if (lastAt && (Date.now() - lastAt) < LIVE_COOLDOWN_MS) {
        rec.skipped = 'cooldown';   /* 30분 안에 같은 선수 알림을 보냈음 */
      } else {
        const platform = (cur.platform || prev.platform) === 'soop' ? 'SOOP' : 'CHZZK';
        const payload = {
          title: '🔴 ' + player.nameKo + ' · ' + platform + ' 방송 시작',
          body: (cur.title ? cur.title + ' · ' : '') + '지금 바로 보러 가기',
          tag: 'live-' + player.key + '-' + (cur.startedAt || now),
          url: cur.url || ('./?tab=video&player=' + player.key),
          kind: 'live',
          player: player.key
        };
        const res = await broadcast(subs, function (prefs) { return prefs.live !== false && showOn(prefs, player.key); }, payload, dry);
        rec.notified = true;
        out.pushes.push(Object.assign({ player: player.key, platform: cur.platform || prev.platform || null }, res));
      }
    }

    const next = liveNow
      ? {
          live: true,
          platform: cur.platform || prev.platform || null,
          since: cur.live ? (cur.startedAt || prev.since || now) : (prev.since || now),
          checkedAt: now
        }
      : { live: false, checkedAt: now };
    if (prev.lastNotifiedAt) next.lastNotifiedAt = prev.lastNotifiedAt;
    if (rec.notified) next.lastNotifiedAt = now;
    if (unknown) next.unconfirmedAt = now;
    state.live[player.key] = next;
    out.players.push(rec);
  }

  state.live.initialized = true;
  out.liveCount = out.players.filter(function (p) { return p.live; }).length;
  return out;
}

/* SOOP 방송국 공지: 새 공지가 올라오면 '📢 {선수} 방송 공지: {제목}' 푸시
 *  - Redis dk:state.notices 에 선수별 마지막 title_no 를 둡니다.
 *  - 안전장치: 그 선수의 상태가 처음 비어 있을 때(초기 시딩)는 기존 공지를 보내지 않고
 *    지금 최신 title_no 만 저장한 뒤, 그 다음에 올라오는 공지부터 알립니다. */
async function checkNotices(subs, dry, force) {
  const out = { status: 'checked', players: [], pushes: [], seeded: 0 };
  const targets = PLAYERS.filter(function (p) { return p.stations && p.stations.soop; });
  if (!targets.length) { out.status = 'empty'; return out; }

  let saved = null;
  try { saved = await store.getJSON(NOTICE_KEY); } catch (e) { saved = null; }
  const state = saved && saved.players ? saved : { players: {} };
  const now = new Date().toISOString();
  if (!force && saved && !dueFor(saved, NOTICE_MIN_MS)) {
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
      const payload = {
        title: '📢 ' + player.nameKo + ' 방송 공지: ' + latest.titleName,
        body: 'SOOP 방송국에 새 공지가 올라왔어요. 눌러서 확인해 보세요.',
        tag: 'notice-' + player.key + '-' + latest.titleNo,
        url: latest.url,
        kind: 'notice',
        player: player.key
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
  state.checkedAt = now;
  try { await store.setJSON(NOTICE_KEY, state); } catch (e) {
    out.storeError = String((e && e.message) || e).slice(0, 80);
  }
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

/* 예약 발송 — 시간이 된 예약을 실제로 보냅니다.
 *  · dry(미리보기)일 때는 목록을 건드리지 않고 '보낼 내용'만 돌려줍니다.
 *  · 발송 직전에 claimDue() 가 status 를 'sending' 으로 바꿔 두 번 나가지 않게 합니다. */
async function runScheduled(subs, dry) {
  const out = { status: 'none', pushes: [] };
  const now = Date.now();
  if (dry) {
    const rows = await schedule.list(now);
    const due = rows.filter(function (r) { return Date.parse(r.at) <= now; });
    out.status = due.length ? 'preview' : 'none';
    out.pushes = due.map(function (r) { return { id: r.id, at: r.at, title: r.title, targets: subs.length, sent: 0, dryRun: true, preview: { title: r.title, body: r.body } }; });
    return out;
  }
  const due = await schedule.claimDue(now);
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

  let state = null;
  try { state = await store.getJSON(STATE_KEY); } catch (e) { state = null; }
  state = state || { version: 3, official: {}, solo: {}, live: {}, ingame: {} };

  const subs = await loadSubs();
  const targets = {
    total: subs.length,
    official: subs.filter(function (s) { return s.prefs && s.prefs.official !== false; }).length,
    solo: subs.reduce(function (n, s) { return n + ((s.prefs && Array.isArray(s.prefs.solo)) ? s.prefs.solo.length : 0); }, 0),
    live: subs.filter(function (s) { return s.prefs && s.prefs.live !== false; }).length,
    notice: subs.filter(function (s) { return !s.prefs || s.prefs.notice !== false; }).length
  };

  /* 오늘 구독자 증감·최근 7일 기록 */
  let daily = null;
  try { daily = await stats.observe(targets.total); } catch (e) { daily = null; }

  /* 구독 기기로 테스트 푸시 보내기 (?test=1) — 잠금화면 알림이 실제로 도착하는지 확인용 */
  let testResult = null;
  if (test) {
    const payload = {
      title: '딮기 시그널 · 테스트 푸시',
      body: '이 알림이 왔다면 잠금화면 알림 준비 완료! 새 전적과 경기 소식을 이렇게 보내드릴게요.',
      tag: 'dk-test-' + Date.now(),
      url: './',
      kind: 'test'
    };
    const t = await broadcast(subs, function () { return true; }, payload, dry);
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
    official = await checkOfficial(state, subs, dry).catch(function (e) {
      return { status: 'error', error: String(e && e.message ? e.message : e) };
    });
  }
  const solo = !want('solo') ? { status: 'skipped' } : await checkSolo(state, subs, dry).catch(function (e) {
    return { status: 'error', error: String(e && e.message ? e.message : e) };
  });
  const live = !want('live') ? { status: 'skipped', players: [], pushes: [] } : await checkLive(state, subs, dry).catch(function (e) {
    return { status: 'error', error: String(e && e.message ? e.message : e), players: [], pushes: [] };
  });
  const ingame = !want('ingame') ? { status: 'skipped', players: [], pushes: [] } : await checkIngame(state, subs, dry).catch(function (e) {
    return { status: 'error', error: String(e && e.message ? e.message : e), players: [], pushes: [] };
  });
  const notices = !want('notices') ? { status: 'skipped', players: [], pushes: [] } : await checkNotices(subs, dry, force).catch(function (e) {
    return { status: 'error', error: String(e && e.message ? e.message : e), players: [], pushes: [] };
  });

  /* 예약 발송 — 관리자 화면에서 잡아 둔 알림 중 시간이 된 것 (dry 면 발송하지 않고 그대로 둡니다) */
  const scheduled = await runScheduled(subs, dry).catch(function (e) {
    return { status: 'error', error: String((e && e.message) || e).slice(0, 120), pushes: [] };
  });

  /* 사라진 구독 정리 */
  const goneIds = [].concat(
    (official.pushes || []).reduce(function (a, p) { return a.concat(p.gone || []); }, []),
    (solo.pushes || []).reduce(function (a, p) { return a.concat(p.gone || []); }, []),
    (live.pushes || []).reduce(function (a, p) { return a.concat(p.gone || []); }, []),
    (ingame.pushes || []).reduce(function (a, p) { return a.concat(p.gone || []); }, []),
    (notices.pushes || []).reduce(function (a, p) { return a.concat(p.gone || []); }, []),
    (scheduled.pushes || []).reduce(function (a, p) { return a.concat(p.gone || []); }, [])
  );
  let pruned = 0;
  if (goneIds.length && store.durable()) {
    const left = subs.filter(function (s) { return goneIds.indexOf(s.id) === -1; });
    pruned = subs.length - left.length;
    try { await store.setJSON(SUBS_KEY, left); } catch (e) {}
    /* 관리자 v2: 만료 정리 이력(시각·지운 수·정리 뒤 활성 수)을 남깁니다. */
    if (pruned > 0) {
      try { await subslog.note({ at: new Date().toISOString(), pruned: pruned, active: left.length, kind: 'check' }); } catch (e) {}
    }
  }

  const summary = {
    at: new Date().toISOString(),
    tookMs: Date.now() - started,
    dry: dry,
    pushed: (official.pushes || []).length + (solo.pushes || []).length + (live.pushes || []).length + (ingame.pushes || []).length + (notices.pushes || []).length,
    pruned: pruned,
    targets: targets,
    daily: daily,
    dailyDelta: daily ? daily.delta : 0,
    pushReady: push.ready(),
    test: testResult,
    scheduled: { status: scheduled.status || (scheduled.pushes && scheduled.pushes.length ? 'sent' : 'none'), sent: scheduled.pushes ? scheduled.pushes.filter(function (p) { return (p.sent || 0) > 0; }).length : 0, pushes: scheduled.pushes || [], error: scheduled.error || null },
    official: { status: official.status, next: official.next || null, pushes: official.pushes || [] },
    live: { status: live.status, liveCount: live.liveCount || 0, players: live.players || [], pushes: live.pushes || [] },
    ingame: { status: ingame.status, inGameCount: ingame.inGameCount || 0, players: ingame.players || [], pushes: ingame.pushes || [] },
    notices: { status: notices.status, seeded: notices.seeded || 0, newCount: notices.newCount || 0, players: notices.players || [], pushes: notices.pushes || [] },
    solo: { status: solo.status, players: (solo.players || []).map(function (p) {
      return { key: p.key, status: p.status, latestId: p.latestId || null, isNew: !!p.isNew };
    }), pushes: solo.pushes || [] }
  };

  try {
    await store.setJSON('dk:lastcheck', summary, 604800);
    await store.setJSON(STATE_KEY, state);
  } catch (e) { summary.storeError = String(e && e.message ? e.message : e); }

  return summary;
}

module.exports.runCheck = runCheck;
module.exports.runScheduled = runScheduled;   /* 로컬 검증용 */
module.exports.broadcast = broadcast;   /* tools/api_smoke.js 병렬 발송 검증용 */
module.exports.checkLive = checkLive;   /* tools/check_live_test.js 단위 검증용 */
