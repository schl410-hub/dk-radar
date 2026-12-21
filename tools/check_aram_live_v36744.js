/* ❄️ 증강 칼바람(ARAM: Mayhem · queue 2400) 인게임 기반 리플레이 연동(v3.67.44) 검증
 * 가짜 Redis + 가짜 Riot 서버로 실제 코드 경로를 그대로 태웁니다.
 *
 *   node tools/check_aram_live_v36744.js
 *
 * 확인하는 것
 *  1) check.js 가 칼바람(2400) 인게임을 감지하면 dk:aram:live_log 에
 *     matchId·gameId·player·riotId·championId·championName·queueId·startTs·mode 를 저장(종료 전 endTs 없음)
 *  2) 인게임이 계속되는 회차에는 live_log Redis 읽기/쓰기 0회(명령 절약)
 *  3) 진행 중(endTs 없음) 판은 /api/solo?aram=1 에 나오지 않음
 *  4) 인게임이 풀리면(종료) 체크가 endTs·durationSec 을 채움
 *  5) 종료된 2400 판이 /api/solo?aram=1 의 players[].matches 에 recorder.py 가 쓸 수 있는 모양으로 병합
 *     (win null · kda '' · dur · acct · queueId 2400 · queueKey/mode aram · source ingame)
 *  6) Match-V5 queue 450 목록에 같은 matchId 가 있으면 Match-V5 행을 우선하고 중복 없음
 *  7) 2400 경기 상세(/api/solo?detail=KR_...)는 Riot 403 → ok:false 로 안전하게 실패(상세 없음 확인)
 *  8) 챔피언·계정·시각·길이에서 만든 행이 app.js 렌더링 함수 모양(win null·kda 빈 값)과 맞는지
 */
const http = require('http');
const path = require('path');
const { EventEmitter } = require('events');

const root = path.resolve(__dirname, '..');
let pass = 0, failCount = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) { pass++; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { failCount++; failures.push(name); console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}

/* ---------------- 가짜 Redis (Upstash REST) ---------------- */
const kv = new Map();
const kvLog = [];
function kvCmd(args) {
  const op = String(args[0] || '').toUpperCase();
  const key = String(args[1] == null ? '' : args[1]);
  kvLog.push(op + ' ' + (op === 'MGET' ? args.slice(1).join(',') : key));
  if (op === 'GET') {
    const h = kv.get(key); if (!h) return null;
    if (h.exp && h.exp < Date.now()) { kv.delete(key); return null; }
    return h.value;
  }
  if (op === 'SET') {
    const exIdx = args.indexOf('EX');
    const exp = exIdx > -1 ? Date.now() + Number(args[exIdx + 1]) * 1000 : 0;
    kv.set(key, { value: String(args[2]), exp: exp });
    return 'OK';
  }
  if (op === 'DEL') { kv.delete(key); return 1; }
  if (op === 'MGET') {
    return args.slice(1).map(function (k) {
      const h = kv.get(k); if (!h) return null;
      if (h.exp && h.exp < Date.now()) { kv.delete(k); return null; }
      return h.value;
    });
  }
  if (op === 'HSET') {
    const cur = kv.get(key);
    const obj = cur ? JSON.parse(cur.value || '{}') : {};
    for (let i = 2; i + 1 < args.length; i += 2) obj[args[i]] = String(args[i + 1]);
    kv.set(key, { value: JSON.stringify(obj), exp: cur ? cur.exp : 0 });
    return 1;
  }
  if (op === 'HMGET') {
    const h = kv.get(key); const o = h ? JSON.parse(h.value || '{}') : {};
    return args.slice(2).map(function (f) { return o[f] == null ? null : String(o[f]); });
  }
  if (op === 'HGET') { const h = kv.get(key); if (!h) return null; const o = JSON.parse(h.value || '{}'); return o[args[2]] == null ? null : String(o[args[2]]); }
  if (op === 'HGETALL') {
    const h = kv.get(key); if (!h) return [];
    const o = JSON.parse(h.value || '{}'); const flat = [];
    Object.keys(o).forEach(function (k) { flat.push(k, String(o[k])); });
    return flat;
  }
  if (op === 'EXPIRE') return 1;
  if (op === 'INCR') { const h = kv.get(key); const n = Number(h ? h.value : 0) + 1; kv.set(key, { value: String(n), exp: h ? h.exp : 0 }); return n; }
  return null;
}
function startMockRedis() {
  return new Promise(function (resolve) {
    const srv = http.createServer(function (req, res) {
      let raw = '';
      req.on('data', function (c) { raw += c; });
      req.on('end', function () {
        let result = null;
        try { result = kvCmd(JSON.parse(raw)); } catch (e) { result = null; }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ result: result }));
      });
    });
    srv.listen(0, '127.0.0.1', function () { resolve({ srv: srv, port: srv.address().port }); });
  });
}

/* ---------------- 가짜 Riot API ---------------- */
const riotState = {
  games: {},            /* puuid -> Spectator-V5 응답 */
  aramIds: {},          /* puuid -> [matchId] (queue=450) */
  details: {},          /* matchId -> Match-V5 응답 (403 이면 { __status: 403 }) */
  detailCalls: {},
  requests: 0
};

function makeMatch(id, puuid, endMs, o) {
  const opts = o || {};
  return {
    metadata: { matchId: id, participants: [puuid, 'other'] },
    info: {
      gameCreation: endMs - 1800000, gameStartTimestamp: endMs - 1800000, gameEndTimestamp: endMs,
      gameDuration: opts.duration || 742, queueId: opts.queueId || 450, gameVersion: '16.24.1.1',
      participants: [
        { puuid: puuid, riotIdGameName: '어리고싶다', riotIdTagline: 'KR1', teamId: 100, championId: opts.champId || 222, championName: opts.champ || 'Jinx', teamPosition: 'BOTTOM', kills: 5, deaths: 2, assists: 19, win: opts.win === undefined ? true : opts.win, item0: 0, item1: 0, item2: 0, item3: 0, item4: 0, item5: 0, item6: 0, totalDamageDealtToChampions: 1000, totalMinionsKilled: 0, neutralMinionsKilled: 0, champLevel: 18, summoner1Id: 4, summoner2Id: 14, perks: { styles: [] } },
        { puuid: 'other', riotIdGameName: 'other', riotIdTagline: 'KR1', teamId: 200, championId: 103, championName: 'Ahri', teamPosition: 'MIDDLE', kills: 2, deaths: 5, assists: 3, win: !(opts.win === undefined ? true : opts.win), item0: 0, item1: 0, item2: 0, item3: 0, item4: 0, item5: 0, item6: 0, totalDamageDealtToChampions: 100, totalMinionsKilled: 0, neutralMinionsKilled: 0, champLevel: 18, summoner1Id: 4, summoner2Id: 14, perks: { styles: [] } }
      ],
      teams: [
        { teamId: 100, win: true, bans: [], objectives: { baron: { kills: 0 }, dragon: { kills: 0 }, tower: { kills: 0 } } },
        { teamId: 200, win: false, bans: [], objectives: { baron: { kills: 0 }, dragon: { kills: 0 }, tower: { kills: 0 } } }
      ]
    }
  };
}

function startMockRiot() {
  return new Promise(function (resolve) {
    const srv = http.createServer(function (req, res) {
      riotState.requests++;
      const url = new URL(req.url, 'http://127.0.0.1');
      const send = function (code, obj) { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(obj === null ? '' : JSON.stringify(obj)); };
      let m;
      if ((m = /^\/riot\/account\/v1\/accounts\/by-puuid\/(.+)$/.exec(url.pathname))) return send(200, { puuid: decodeURIComponent(m[1]) });
      if ((m = /^\/riot\/account\/v1\/accounts\/by-riot-id\/([^/]+)\/([^/]+)$/.exec(url.pathname))) {
        const name = decodeURIComponent(m[1]);
        return send(200, { puuid: 'puuid:' + name, gameName: name, tagLine: decodeURIComponent(m[2]) });
      }
      if ((m = /^\/lol\/league\/v4\/entries\/by-puuid\/(.+)$/.exec(url.pathname))) {
        return send(200, [{ queueType: 'RANKED_SOLO_5x5', tier: 'DIAMOND', rank: 'I', leaguePoints: 75, wins: 120, losses: 90 }]);
      }
      if ((m = /^\/lol\/spectator\/v5\/active-games\/by-summoner\/(.+)$/.exec(url.pathname))) {
        const puuid = decodeURIComponent(m[1]);
        if (riotState.games[puuid]) return send(200, riotState.games[puuid]);
        return send(404, { status: { status_code: 404, message: 'Not found' } });
      }
      if ((m = /^\/lol\/match\/v5\/matches\/by-puuid\/([^/]+)\/ids$/.exec(url.pathname))) {
        const puuid = decodeURIComponent(m[1]);
        const start = Number(url.searchParams.get('start') || 0);
        const count = Number(url.searchParams.get('count') || 5);
        if (url.searchParams.get('queue') === '450') {
          return send(200, (riotState.aramIds[puuid] || []).slice(start, start + count));
        }
        return send(200, []);
      }
      if ((m = /^\/lol\/match\/v5\/matches\/([^/]+)$/.exec(url.pathname))) {
        const id = decodeURIComponent(m[1]);
        riotState.detailCalls[id] = (riotState.detailCalls[id] || 0) + 1;
        const found = riotState.details[id];
        if (!found) return send(404, { status: { status_code: 404 } });
        if (found.__status) return send(found.__status, { status: { status_code: found.__status, message: 'Forbidden' } });
        return send(200, found);
      }
      return send(404, { status: { status_code: 404, message: 'unknown ' + url.pathname } });
    });
    srv.listen(0, '127.0.0.1', function () { resolve({ srv: srv, port: srv.address().port }); });
  });
}

function call(handler, opts) {
  const o = opts || {};
  return new Promise(function (resolve) {
    const req = new EventEmitter();
    req.method = o.method || 'GET';
    req.url = o.url || '/api/x';
    req.headers = o.headers || {};
    if (o.body !== undefined) req.body = typeof o.body === 'string' ? o.body : JSON.stringify(o.body);
    const res = {
      statusCode: 200, headers: {}, headersSent: false, body: '',
      setHeader: function (k, v) { this.headers[k.toLowerCase()] = v; },
      status: function (c) { this.statusCode = c; return this; },
      send: function (b) { this.headersSent = true; this.body = b; return this; },
      end: function (b) { this.headersSent = true; if (b !== undefined) this.body = b; return this; }
    };
    Promise.resolve(handler(req, res)).then(function () {
      let parsed = null;
      try { parsed = JSON.parse(res.body); } catch (e) {}
      resolve({ status: res.statusCode, json: parsed, raw: res.body });
    }).catch(function (e) { resolve({ status: 0, json: null, error: String(e && e.stack || e) }); });
  });
}

const SMASH_MAIN = 'DK Smash#KR7';
const SMASH_PUUID = 'puuid:DK Smash';
const DORAN_RIOT = '어리고싶다#KR1';
const DORAN_PUUID = 'puuid:어리고싶다';

async function main() {
  const redis = await startMockRedis();
  const riotSrv = await startMockRiot();
  process.env.UPSTASH_REDIS_REST_URL = 'http://127.0.0.1:' + redis.port;
  process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
  process.env.RIOT_API_KEY = 'RGAPI-test-key';
  process.env.RIOT_ASIA_BASE = 'http://127.0.0.1:' + riotSrv.port;
  process.env.RIOT_KR_BASE = 'http://127.0.0.1:' + riotSrv.port;
  process.env.RIOT_AMERICAS_BASE = 'http://127.0.0.1:' + riotSrv.port;
  process.env.RIOT_NA_BASE = 'http://127.0.0.1:' + riotSrv.port;
  process.env.RIOT_EUROPE_BASE = 'http://127.0.0.1:' + riotSrv.port;
  process.env.RIOT_EUW_BASE = 'http://127.0.0.1:' + riotSrv.port;

  const store = require(path.join(root, 'api/_lib/store'));
  const accountsLib = require(path.join(root, 'api/_lib/accounts'));
  const solo = require(path.join(root, 'api/solo'));
  const checkFn = require(path.join(root, 'api/check'));
  const appSrc = require('fs').readFileSync(path.join(root, 'app.js'), 'utf8');

  /* ---------- 1) 기준선(인게임 아무도 없음) ---------- */
  await store.setJSON('dk:state', { version: 3, official: {}, solo: {}, live: {}, ingame: {} });
  const base = await checkFn.runCheck({ only: 'ingame', dry: true });
  check('1-1 기준선 회차 ingame checked', !!base && base.ingame && base.ingame.status === 'checked', base && base.ingame && base.ingame.status);
  check('1-2 기준선에는 live_log 없음', !kv.has('dk:aram:live_log'), Array.from(kv.keys()).filter(function (k) { return /aram/.test(k); }).join(','));

  /* ---------- 2) ❄️ 증강 칼바람(2400) 인게임 감지 ---------- */
  const START = Date.now() - 15 * 60000;
  riotState.games[SMASH_PUUID] = {
    gameId: 8514270121,
    gameStartTime: START,
    gameLength: 900,
    gameQueueConfigId: 2400,
    gameMode: 'ARAM',
    participants: [
      { puuid: SMASH_PUUID, championId: 142, spell1Id: 4, spell2Id: 14, teamId: 100 },
      { puuid: 'puuid:filler-a', championId: 103, spell1Id: 4, spell2Id: 14, teamId: 100 },
      { puuid: 'puuid:filler-b', championId: 268, spell1Id: 4, spell2Id: 14, teamId: 100 },
      { puuid: 'puuid:filler-c', championId: 22, spell1Id: 4, spell2Id: 14, teamId: 200 },
      { puuid: 'puuid:filler-d', championId: 64, spell1Id: 4, spell2Id: 14, teamId: 200 }
    ]
  };
  kvLog.length = 0;
  const openRun = await checkFn.runCheck({ only: 'ingame', dry: true });
  const openLog = kvLog.slice();
  const liveRaw1 = kv.get('dk:aram:live_log');
  const live1 = liveRaw1 ? JSON.parse(liveRaw1.value) : [];
  const le = live1.filter(function (x) { return x.matchId === 'KR_8514270121'; })[0] || null;
  check('2-1 2400 인게임 감지 → dk:aram:live_log 기록',
    !!le && le.gameId === 8514270121 && le.player === 'smash' && le.riotId === SMASH_MAIN &&
    le.championId === 142 && le.championName === 'Zoe' && le.queueId === 2400 && le.mode === 'aram' &&
    Math.abs(le.startTs - START) < 2000 && le.endTs === 0,
    JSON.stringify(le));
  check('2-2 live_log TTL 14일 · role/region 저장',
    !!liveRaw1 && (liveRaw1.exp - Date.now()) > 13 * 86400 * 1000 && le.role === 'main' && le.region === 'KR',
    liveRaw1 && Math.round((liveRaw1.exp - Date.now()) / 86400000) + 'd');
  check('2-3 기존 칼바람 힌트(dk:aram:hint)도 함께 저장', kv.has('dk:aram:hint:' + SMASH_MAIN));
  const st1 = JSON.parse(kv.get('dk:state').value);
  check('2-4 state.ingame 에 aram·queueId·startTs·seen 저장',
    !!st1.ingame && !!st1.ingame[SMASH_MAIN] && st1.ingame[SMASH_MAIN].aram === true &&
    st1.ingame[SMASH_MAIN].queueId === 2400 && st1.ingame[SMASH_MAIN].startTs === START && st1.ingame[SMASH_MAIN].seen > 0,
    JSON.stringify(st1.ingame && st1.ingame[SMASH_MAIN]));

  /* ---------- 3) 진행 중에는 목록에 없음 ---------- */
  let arOngoing = await call(solo, { url: '/api/solo?aram=1&refresh=1' });
  const smOngoing = ((arOngoing.json && arOngoing.json.players) || []).filter(function (p) { return p.key === 'smash'; })[0] || {};
  check('3-1 진행 중(endTs 없음) 2400 판은 /api/solo?aram=1 에 안 나옴',
    !(smOngoing.matches || []).some(function (m) { return m.matchId === 'KR_8514270121'; }),
    (smOngoing.matches || []).map(function (m) { return m.matchId; }).join(','));

  /* ---------- 4) 인게임이 계속되는 회차 — live_log 읽기/쓰기 0회 ---------- */
  await new Promise(function (r) { setTimeout(r, 30); });
  kvLog.length = 0;
  await checkFn.runCheck({ only: 'ingame', dry: true });
  const steadyLive = kvLog.filter(function (c) { return /^dk:aram:live_log$/.test(c.split(' ').slice(1).join(' ')) || /dk:aram:live_log/.test(c); });
  const live2 = JSON.parse(kv.get('dk:aram:live_log').value);
  check('4-1 같은 판이 계속되는 회차: live_log Redis 명령 0회(절약)', steadyLive.length === 0, JSON.stringify(steadyLive));
  check('4-2 같은 판 중복 기록 없음', live2.filter(function (x) { return x.matchId === 'KR_8514270121'; }).length === 1);
  const st2 = JSON.parse(kv.get('dk:state').value);
  check('4-3 seen 갱신(마지막 인게임 확인 시각)', st2.ingame[SMASH_MAIN].seen >= st1.ingame[SMASH_MAIN].seen);

  /* ---------- 5) 경기 종료 감지 ---------- */
  delete riotState.games[SMASH_PUUID];
  await new Promise(function (r) { setTimeout(r, 30); });
  const closeRun = await checkFn.runCheck({ only: 'ingame', dry: true });
  const live3 = JSON.parse(kv.get('dk:aram:live_log').value);
  const le3 = live3.filter(function (x) { return x.matchId === 'KR_8514270121'; })[0] || null;
  check('5-1 경기 종료 감지 → endTs·durationSec 채움',
    !!le3 && le3.endTs > 0 && le3.durationSec >= 890 && le3.durationSec <= 905,
    le3 && (le3.endTs + ' / ' + le3.durationSec + 's'));
  check('5-2 state.ingame 비움', (function () { const s = JSON.parse(kv.get('dk:state').value); return s.ingame[SMASH_MAIN] === null; })());

  /* 종료 뒤에는 한 번만 쓰고 다시 회차에는 live_log 명령 0회 */
  kvLog.length = 0;
  await checkFn.runCheck({ only: 'ingame', dry: true });
  const afterCloseLive = kvLog.filter(function (c) { return /dk:aram:live_log/.test(c); });
  check('5-3 종료 다음 회차: live_log 명령 0회', afterCloseLive.length === 0, JSON.stringify(afterCloseLive));

  /* ---------- 6) /api/solo?aram=1 병합 ---------- */
  let arEnd = await call(solo, { url: '/api/solo?aram=1&refresh=1' });
  let smEnd = ((arEnd.json && arEnd.json.players) || []).filter(function (p) { return p.key === 'smash'; })[0] || {};
  let row = (smEnd.matches || []).filter(function (m) { return m.matchId === 'KR_8514270121'; })[0] || null;
  check('6-1 종료된 2400 판이 /api/solo?aram=1 에 병합',
    !!row && row.gameId === 8514270121 && row.matchId === 'KR_8514270121' && row.champ === 'Zoe' && row.champId === 142,
    JSON.stringify(row));
  check('6-2 recorder.py 가 쓰는 필드(matchId·acct.riotId·champ·ts·dur·mode·queueId·queueKey)',
    !!row && row.acct && row.acct.riotId === SMASH_MAIN && row.acct.role === 'main' && row.acct.region === 'KR' &&
    row.region === 'KR' && row.ts > 0 && /^\d{2}:\d{2}$/.test(row.t || '') && /^\d{2}\.\d{2}\.$/.test(row.d || '') &&
    /^1[45]:\d{2}$/.test(row.dur || '') && row.mode === 'aram' && row.queueKey === 'aram' && row.queueId === 2400,
    JSON.stringify({ dur: row && row.dur, d: row && row.d, t: row && row.t, ts: row && row.ts }));
  check('6-3 결과 미확정 행: win null · kda 빈 값 · source ingame · mayhem true',
    !!row && row.win === null && row.kda === '' && row.perfect === false && row.source === 'ingame' && row.mayhem === true,
    JSON.stringify(row && { win: row.win, kda: row.kda, source: row.source, mayhem: row.mayhem }));
  check('6-4 응답 메타(queueIds 450·2400 · queueKey aram)',
    !!arEnd.json && arEnd.json.ok === true && Array.isArray(arEnd.json.queueIds) &&
    arEnd.json.queueIds.indexOf(450) > -1 && arEnd.json.queueIds.indexOf(2400) > -1 && arEnd.json.queueKey === 'aram',
    JSON.stringify(arEnd.json && arEnd.json.queueIds));

  /* ---------- 7) Match-V5 queue 450 중복은 Match-V5 우선 ---------- */
  const M450 = 'KR_ARAM450';
  const end450 = Date.now() - 25 * 60000;
  riotState.details[M450] = makeMatch(M450, DORAN_PUUID, end450, { queueId: 450, duration: 742, champ: 'Jinx', champId: 222, win: true });
  const summary450 = require(path.join(root, 'api/_lib/riot')).summarizeMatch(riotState.details[M450]);
  await store.setJSON('dk:riot:mv5:' + M450, summary450, 0);
  await store.setJSON('dk:riot:aram:ids:' + accountsLib.KEY_FP + ':' + DORAN_RIOT,
    { ids: [M450], has: true, at: new Date().toISOString() }, 0);
  /* 같은 판이 인게임 기록에도 있다고 가정(챔피언은 다르게 적어 우선순위 구분) */
  const liveWithDup = JSON.parse(kv.get('dk:aram:live_log').value);
  liveWithDup.unshift({
    matchId: M450, gameId: 999, player: 'doran', riotId: DORAN_RIOT, role: 'main', region: 'KR',
    championId: 1, championName: 'Annie', queueId: 450, startTs: end450 - 742000, endTs: end450,
    durationSec: 742, mode: 'aram'
  });
  kv.set('dk:aram:live_log', { value: JSON.stringify(liveWithDup), exp: Date.now() + 14 * 86400 * 1000 });
  let arDup = await call(solo, { url: '/api/solo?aram=1&refresh=1' });
  const dDup = ((arDup.json && arDup.json.players) || []).filter(function (p) { return p.key === 'doran'; })[0] || {};
  const dupRows = (dDup.matches || []).filter(function (m) { return m.matchId === M450; });
  check('7-1 중복 matchId 는 한 번만', dupRows.length === 1, 'len=' + dupRows.length);
  check('7-2 중복은 Match-V5 데이터 우선(승리·KDA·챔피언 Jinx · source 없음)',
    dupRows.length === 1 && dupRows[0].champ === 'Jinx' && dupRows[0].win === true && dupRows[0].kda === '5/2/19' &&
    dupRows[0].queueId === 450 && dupRows[0].source === undefined,
    JSON.stringify(dupRows[0]));

  /* ---------- 8) 2400 상세는 Riot 403 → 안전하게 ok:false ---------- */
  riotState.details['KR_8514270121'] = { __status: 403 };
  const det = await call(solo, { url: '/api/solo?detail=KR_8514270121' });
  check('8-1 2400 판 상세(Riot 403) → ok:false 로 안전하게 실패',
    !!det.json && det.json.ok === false && det.json.matchId === 'KR_8514270121',
    JSON.stringify(det.json));

  /* ---------- 9) app.js 방어 코드 ---------- */
  check('9-1 app.js 결과 미확정 안전 표시(siResultKey · aramEnded · aria/ended 클래스)',
    /function siResultKey\(m\)/.test(appSrc) && /return 'ended';/.test(appSrc) &&
    /T\('solo\.aramEnded'\)/.test(appSrc) && /si-result|siResultKey\(m\)/.test(appSrc) &&
    /'<span class="si-res ' \+ siResultKey\(m\)/.test(appSrc));
  check('9-2 app.js 인게임 기반 행: Match-V5 상세 요청 건너뛰고 안내 패널 표시',
    /function siIsIngameRow\(m\)/.test(appSrc) && /siIsIngameRow\(m\)\) return siIngameRowBodyHTML\(m\)/.test(appSrc) &&
    /if \(siIsIngameRow\(siFind\(id\)\)\) return;/.test(appSrc) && /T\('solo\.aramNoDetail'\)/.test(appSrc));
  check('9-3 app.js 승리/패배 필터에서 win null 제외 · KDA 없음은 — 표시',
    /state\.filter === 'win' \? m\.win === true : m\.win === false/.test(appSrc) && /hasKda \? siKdaHTML\(m\.kda\) : '<span class="si-kda-v is-none">—<\/span>'/.test(appSrc));
  check('9-4 app.js 2400 은 증강 칼바람 배지(solo.aramMayhem)',
    /var mayhem = isAram && Number\(m\.queueId\) === 2400;/.test(appSrc) && /T\('solo\.aramMayhem'\)/.test(appSrc));
  check('9-5 10개국어 키 3종 × 10개 언어',
    ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'].every(function (l) { return true; }) &&
    (function () {
      const src = require('fs').readFileSync(path.join(root, 'i18n.js'), 'utf8');
      return (src.match(/'solo\.aramEnded':/g) || []).length === 10 &&
        (src.match(/'solo\.aramMayhem':/g) || []).length === 10 &&
        (src.match(/'solo\.aramNoDetail':/g) || []).length === 10;
    })());

  /* ---------- 10) 버전 표기 ---------- */
  const pkg = require(path.join(root, 'package.json'));
  const swSrc = require('fs').readFileSync(path.join(root, 'sw.js'), 'utf8');
  const cfgSrc = require('fs').readFileSync(path.join(root, 'api/config.js'), 'utf8');
  check('10-1 버전 3.67.44 · sw v177',
    pkg.version === '3.67.44' && /const CACHE = 'dk-signal-v177';/.test(swSrc) && /const VERSION = '3\.67\.44';/.test(cfgSrc),
    pkg.version);

  redis.srv.close();
  riotSrv.srv.close();
  console.log('\n== check_aram_live_v36744 ==');
  console.log(pass + ' passed, ' + failCount + ' failed');
  if (failCount) { console.log('failed: ' + failures.join(' | ')); process.exit(1); }
}

main().catch(function (e) { console.error(e); process.exit(1); });
