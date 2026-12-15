/* 🗃️ 솔로랭크 아카이브(v3.67.14) 검증 — 가짜 Redis + 가짜 Riot 로 실제 코드 경로를 그대로 태웁니다.
 *
 *   /workspace/.node/bin/node tools/check_solo_archive_v36714.js
 *
 * 확인하는 것
 *  1) 아카이브 쓰기/읽기(append · mergePage) — ts 내림차순 병합 · hasMore
 *  2) /api/solo 기본 조회(1페이지)는 아카이브를 읽지 않음(Redis 명령 0회) — 비용 보호
 *  3) 50판 너머 페이지는 아카이브에서 이어지고, 그 페이지 판들의 📺 리플레이 색인이 함께 옴
 *  4) 1분 점검(api/check)이 새 판을 감지하면 아카이브에만 덧붙이고, 읽기는 하지 않음
 *  5) 관리자 1회 시딩(archiveSeed) — 선수별 최근 60판 적재 · 요약 캐시 재사용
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
const zsets = new Map();
const kvLog = [];
function kvCmd(args) {
  const op = String(args[0] || '').toUpperCase();
  const key = String(args[1] == null ? '' : args[1]);
  kvLog.push(op + ' ' + key);
  if (op === 'GET') { const h = kv.get(key); if (!h) return null; if (h.exp && h.exp < Date.now()) { kv.delete(key); return null; } return h.value; }
  if (op === 'SET') {
    const exIdx = args.indexOf('EX');
    const exp = exIdx > -1 ? Date.now() + Number(args[exIdx + 1]) * 1000 : 0;
    kv.set(key, { value: String(args[2]), exp: exp });
    return 'OK';
  }
  if (op === 'DEL') { kv.delete(key); zsets.delete(key); return 1; }
  if (op === 'MGET') return args.slice(1).map(function (k) { const h = kv.get(k); if (!h) return null; if (h.exp && h.exp < Date.now()) { kv.delete(k); return null; } return h.value; });
  if (op === 'HSET') {
    const cur = kv.get(key);
    const obj = cur ? JSON.parse(cur.value || '{}') : {};
    for (let i = 2; i + 1 < args.length; i += 2) obj[args[i]] = String(args[i + 1]);
    kv.set(key, { value: JSON.stringify(obj), exp: cur ? cur.exp : 0 });
    return 1;
  }
  if (op === 'HGET') { const h = kv.get(key); if (!h) return null; const o = JSON.parse(h.value || '{}'); return o[args[2]] == null ? null : String(o[args[2]]); }
  if (op === 'HGETALL') {
    const h = kv.get(key); if (!h) return [];
    const o = JSON.parse(h.value || '{}'); const flat = [];
    Object.keys(o).forEach(function (k) { flat.push(k, String(o[k])); });
    return flat;
  }
  if (op === 'HLEN') { const h = kv.get(key); return h ? Object.keys(JSON.parse(h.value || '{}')).length : 0; }
  if (op === 'HMGET') {
    const h = kv.get(key); const o = h ? JSON.parse(h.value || '{}') : {};
    return args.slice(2).map(function (f) { return o[f] == null ? null : String(o[f]); });
  }
  if (op === 'ZADD') {
    const z = zsets.get(key) || new Map();
    for (let i = 2; i + 1 < args.length; i += 2) z.set(String(args[i + 1]), Number(args[i]) || 0);
    zsets.set(key, z);
    return 1;
  }
  if (op === 'ZCARD') { const z = zsets.get(key); return z ? z.size : 0; }
  if (op === 'ZREVRANGE' || op === 'ZRANGE') {
    const z = zsets.get(key) || new Map();
    let rows = Array.from(z.entries()).map(function (e) { return { member: e[0], score: e[1] }; });
    rows.sort(function (a, b) {
      if (b.score !== a.score) return op === 'ZRANGE' ? a.score - b.score : b.score - a.score;
      return a.member < b.member ? -1 : a.member > b.member ? 1 : 0;
    });
    let from = Number(args[2]), to = Number(args[3]);
    if (from < 0) from = Math.max(0, rows.length + from);
    if (to < 0) to = rows.length + to;
    const page = rows.slice(from, to + 1);
    if (String(args[4] || '').toUpperCase() === 'WITHSCORES') {
      const flat = []; page.forEach(function (r) { flat.push(r.member, String(r.score)); });
      return flat;
    }
    return page.map(function (r) { return r.member; });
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

/* ---------------- 가짜 Riot ---------------- */
const riotState = { ids: {}, details: {}, detailCalls: {}, requests: 0 };

function makeMatch(id, puuid, endMs, o) {
  const opts = o || {};
  return {
    metadata: { matchId: id, participants: [puuid, 'other'] },
    info: {
      gameCreation: endMs - 1800000, gameStartTimestamp: endMs - 1800000, gameEndTimestamp: endMs,
      gameDuration: opts.duration || 1810, queueId: 420,
      participants: [
        { puuid: puuid, riotIdGameName: '', riotIdTagline: '', teamId: 100, championId: 126, championName: 'Jayce', teamPosition: 'TOP', kills: 7, deaths: opts.deaths === undefined ? 2 : opts.deaths, assists: 9, win: opts.win === undefined ? true : opts.win },
        { puuid: 'other', riotIdGameName: 'other', riotIdTagline: 'KR1', teamId: 200, championId: 103, championName: 'Ahri', teamPosition: 'MIDDLE', kills: 2, deaths: 5, assists: 3, win: !(opts.win === undefined ? true : opts.win) }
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
        return send(200, { puuid: 'puuid:' + decodeURIComponent(m[1]), gameName: decodeURIComponent(m[1]), tagLine: decodeURIComponent(m[2]) });
      }
      if ((m = /^\/lol\/league\/v4\/entries\/by-puuid\/(.+)$/.exec(url.pathname))) {
        return send(200, [{ queueType: 'RANKED_SOLO_5x5', tier: 'DIAMOND', rank: 'I', leaguePoints: 75, wins: 120, losses: 90 }]);
      }
      if (/^\/lol\/spectator\/v5\/active-games/.test(url.pathname)) return send(404, { status: { status_code: 404, message: 'Not found' } });
      if ((m = /^\/lol\/match\/v5\/matches\/by-puuid\/([^/]+)\/ids$/.exec(url.pathname))) {
        const puuid = decodeURIComponent(m[1]);
        const start = Number(url.searchParams.get('start') || 0);
        const count = Number(url.searchParams.get('count') || 5);
        return send(200, (riotState.ids[puuid] || []).slice(start, start + count));
      }
      if ((m = /^\/lol\/match\/v5\/matches\/([^/]+)$/.exec(url.pathname))) {
        const id = decodeURIComponent(m[1]);
        riotState.detailCalls[id] = (riotState.detailCalls[id] || 0) + 1;
        const found = riotState.details[id];
        if (!found) return send(404, { status: { status_code: 404 } });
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

/* Riot ids/상세를 세팅합니다 — 최신순 ids, 각 판 상세. */
function seedRiot(puuid, list) {
  riotState.ids[puuid] = list.map(function (r) { return r.id; });
  list.forEach(function (r) { riotState.details[r.id] = makeMatch(r.id, puuid, r.end, r); });
}

const DORAN_PUUID = 'puuid:어리고싶다';
const OTHER_PUUID = 'puuid:123123123213213';
const NOW = Date.parse('2026-12-16T00:00:00+09:00');
const ADMIN_PIN_HASH = '98cbd8bfd02876a7aabefc23e9cf760528b125688f06290512bef47d40c1fc45';

/* 아카이브에 이미 들어 있다고 가정할 판 60개 — 30분 간격, 최신이 index 0 */
function archiveRows(n, newestMs) {
  const rows = [];
  for (let i = 0; i < n; i++) {
    const ts = newestMs - i * 30 * 60000;
    rows.push({
      matchId: 'KR_' + String(860000000 + i),
      d: '12.15', t: '23:10', ts: ts, champ: 'Jayce', champId: 126,
      role: '탑', roleKey: 'TOP', win: i % 3 !== 0, kda: '7/2/9', dur: '30:10',
      perfect: false, acct: { role: 'main', riotId: '어리고싶다#KR1' }, region: 'KR'
    });
  }
  return rows;
}

async function main() {
  const redis = await startMockRedis();
  const riotSrv = await startMockRiot();
  process.env.UPSTASH_REDIS_REST_URL = 'http://127.0.0.1:' + redis.port;
  process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
  process.env.RIOT_API_KEY = 'RGAPI-test';
  process.env.PUSH_DRY_RUN = '1';
  process.env.RIOT_ASIA_BASE = 'http://127.0.0.1:' + riotSrv.port;
  process.env.RIOT_KR_BASE = 'http://127.0.0.1:' + riotSrv.port;
  process.env.RIOT_AMERICAS_BASE = 'http://127.0.0.1:' + riotSrv.port;
  process.env.RIOT_NA_BASE = 'http://127.0.0.1:' + riotSrv.port;
  process.env.RIOT_EUROPE_BASE = 'http://127.0.0.1:' + riotSrv.port;
  process.env.RIOT_EUW_BASE = 'http://127.0.0.1:' + riotSrv.port;

  const store = require(path.join(root, 'api/_lib/store'));
  const soloArchive = require(path.join(root, 'api/_lib/soloArchive'));
  const solo = require(path.join(root, 'api/solo'));
  const checkFn = require(path.join(root, 'api/check'));

  /* ---------- 1) append · mergePage 단위 ---------- */
  const rows60 = archiveRows(60, NOW);
  const w1 = await soloArchive.append('doran', rows60);
  check('1-1 append 60판 저장', w1.written === 60, 'written=' + w1.written);
  const again = await soloArchive.append('doran', rows60.slice(0, 2));
  check('1-2 같은 판 다시 쓰기(덮어쓰기 · 새 판 아님)', again.written === 2);

  const riotRows = rows60.slice(0, 30).map(function (r) { return Object.assign({}, r); });
  const m40 = await soloArchive.mergePage('doran', riotRows, 40, 10);
  check('1-3 start=40 은 아카이브에서 10판', m40.page.length === 10 && m40.page[0].matchId === rows60[40].matchId,
    'first=' + (m40.page[0] && m40.page[0].matchId));
  check('1-4 start=40 다음이 있음(hasMore)', m40.hasMore === true);
  check('1-5 아카이브 전적 행 모양(리플레이·필터에 필요한 필드)', !!m40.page[0].ts && !!m40.page[0].champ && !!m40.page[0].acct.riotId);

  const m0 = await soloArchive.mergePage('doran', riotRows, 0, 10);
  check('1-6 start=0 은 Riot 목록 그대로(같은 순서)', m0.page.map(function (r) { return r.matchId; }).join(',') === rows60.slice(0, 10).map(function (r) { return r.matchId; }).join(','));

  const tail = await soloArchive.mergePage('doran', riotRows, 55, 10);
  check('1-7 끝(55~)은 5판 + hasMore=false', tail.page.length === 5 && tail.hasMore === false,
    'len=' + tail.page.length + ' hasMore=' + tail.hasMore);

  /* ---------- 2) /api/solo 1페이지는 아카이브를 읽지 않음 ---------- */
  /* Riot 에는 최근 30판(아카이브와 같은 판 30개)만 있는 것처럼 */
  seedRiot(DORAN_PUUID, rows60.slice(0, 30).map(function (r) { return { id: r.matchId, end: r.ts }; }));
  // 요약 캐시를 미리 채워 두면 /api/solo 가 판 상세를 다시 받지 않습니다.
  for (const r of rows60.slice(0, 30)) await store.setJSON('dk:riot:mv5:' + r.matchId, { matchId: r.matchId, at: r.ts, queueId: 420, gameDuration: 1810, participants: [
    { puuid: DORAN_PUUID, gameName: '어리고싶다', tagLine: 'KR1', teamId: 100, championId: 126, championName: 'Jayce', teamPosition: 'TOP', kills: 7, deaths: 2, assists: 9, win: true },
    { puuid: 'other', teamId: 200, championId: 103, championName: 'Ahri', teamPosition: 'MIDDLE', kills: 2, deaths: 5, assists: 3, win: false }
  ] }, 2592000);

  kvLog.length = 0;
  const first = await call(solo, { url: '/api/solo?player=doran&start=0&count=10' });
  const firstCmds = kvLog.slice();
  const archiveReads = firstCmds.filter(function (c) { return /^dk:solo:archive/.test(c.split(' ').slice(1).join(' ')) && /^(ZREVRANGE|ZRANGE|HGETALL|HMGET|ZCARD)/.test(c); });
  check('2-1 1페이지: 아카이브 읽기 0회', archiveReads.length === 0, JSON.stringify(archiveReads));
  check('2-2 1페이지: Riot 목록에서 10판', first.json && first.json.ok && first.json.matches.length === 10, 'len=' + (first.json && first.json.matches.length));
  check('2-3 1페이지: fromArchive=false', first.json && first.json.fromArchive === false);

  /* ---------- 3) 50판 너머 페이지 = 아카이브 ---------- */
  /* 아카이브 40번째 판에 리플레이 영상이 있다고 가정 */
  const replayId = rows60[42].matchId;
  await store.hset('dk:replays', replayId, JSON.stringify({ m: replayId, v: 'abc123XYZ_-', p: 'doran', c: 'Jayce', t: '도란 제이스 솔랭', d: 1810, y: 'unlisted', at: new Date().toISOString() }));

  kvLog.length = 0;
  const deep = await call(solo, { url: '/api/solo?player=doran&start=40&count=10' });
  const deepArchiveReads = kvLog.filter(function (c) { return /^dk:solo:archive/.test(c.split(' ').slice(1).join(' ')) && /^(ZREVRANGE|HGETALL|HMGET|ZCARD)/.test(c); });
  check('3-1 40판째: 아카이브에서 10판', !!deep.json && deep.json.matches.length === 10 && deep.json.matches[0].matchId === rows60[40].matchId,
    'first=' + (deep.json && deep.json.matches[0] && deep.json.matches[0].matchId));
  check('3-2 40판째: fromArchive=true · hasMore', deep.json && deep.json.fromArchive === true && deep.json.hasMore === true);
  check('3-3 40판째: 아카이브 읽기 3명령 이하(ZREVRANGE+HMGET)', deepArchiveReads.length <= 3, JSON.stringify(deepArchiveReads));
  check('3-4 40판째: 이 페이지 판의 리플레이 색인 동봉', !!deep.json && !!deep.json.replays[replayId], JSON.stringify(deep.json && deep.json.replays));
  check('3-5 40판째: 계정 필터용 acct 유지', !!deep.json && deep.json.matches.every(function (m) { return m.acct && m.acct.riotId; }));

  /* 500판 상한 — 넘는 start 는 500으로 잘립니다 */
  const cap = await call(solo, { url: '/api/solo?player=doran&start=900&count=10' });
  check('3-6 start 상한 500', !!cap.json && cap.json.start === 500, 'start=' + (cap.json && cap.json.start));

  /* ---------- 4) 1분 점검: 새 판을 아카이브에만 덧붙임 ---------- */
  /* 기준선 만들기 — 지금 최신 판을 '이미 본 판'으로 저장 */
  const baselineId = rows60[0].matchId;
  await store.setJSON('dk:state', { version: 3, solo: { '어리고싶다#KR1': { latestId: baselineId, riotId: '어리고싶다#KR1', updatedAt: new Date().toISOString() } }, official: {}, live: {}, ingame: {} });
  /* 새 판 1개가 끝났다고 가정(가장 최신) */
  const newId = 'KR_' + String(869999999);
  const newEnd = NOW + 20 * 60000;
  riotState.details[newId] = makeMatch(newId, DORAN_PUUID, newEnd);
  riotState.ids[DORAN_PUUID] = [newId].concat(rows60.slice(0, 9).map(function (r) { return r.id; }));

  kvLog.length = 0;
  const run1 = await checkFn.runCheck({ only: 'solo', dry: true });
  const checkLog = kvLog.slice();
  const archAfter = await soloArchive.readAll('doran');
  const wrote = archAfter.filter(function (r) { return r.matchId === newId; });
  const checkArchiveReads = checkLog.filter(function (c) { return /^dk:solo:archive/.test(c.split(' ').slice(1).join(' ')) && /^(ZREVRANGE|HGETALL|HMGET|ZCARD)/.test(c); });
  check('4-1 점검이 새 판을 감지', !!run1 && run1.solo && run1.solo.status === 'checked', JSON.stringify(run1 && run1.solo && run1.solo.status));
  check('4-2 새 판이 아카이브에 저장됨', wrote.length === 1, 'found=' + wrote.length);
  check('4-3 아카이브에 acct·ts 남음', wrote.length === 1 && wrote[0].acct.riotId === '어리고싶다#KR1' && wrote[0].ts === newEnd);
  check('4-4 점검 회차에 아카이브 읽기 0회', checkArchiveReads.length === 0, JSON.stringify(checkArchiveReads));
  check('4-5 기존 판은 다시 쓰지 않음(총 61판)', archAfter.length === 61, 'total=' + archAfter.length);

  /* 두 번째 회차 — 같은 판이면 아무 것도 쓰지 않음 */
  const beforeWrite = kvLog.filter(function (c) { return /^HSET dk:solo:archive:doran$/.test(c); }).length;
  await checkFn.runCheck({ only: 'solo', dry: true });
  const afterWrite = kvLog.filter(function (c) { return /^HSET dk:solo:archive:doran$/.test(c); }).length;
  check('4-6 같은 판 재점검 시 추가 쓰기 없음', afterWrite === beforeWrite, beforeWrite + ' → ' + afterWrite);

  /* ---------- 5) 관리자 1회 시딩 ---------- */
  /* 시딩 대상: 도란 계정에 최근 60판이 있고, 요약 캐시에는 앞 20판만 있다고 가정 */
  const seedList = [];
  for (let i = 0; i < 60; i++) seedList.push({ id: 'KR_' + String(870000000 + i), end: NOW - i * 40 * 60000 });
  seedRiot(DORAN_PUUID, seedList);
  for (const r of seedList.slice(0, 20)) {
    await store.setJSON('dk:riot:mv5:' + r.id, { matchId: r.id, at: r.end, queueId: 420, gameDuration: 1810, participants: [
      { puuid: DORAN_PUUID, teamId: 100, championId: 126, championName: 'Jayce', teamPosition: 'TOP', kills: 3, deaths: 1, assists: 4, win: true }
    ] }, 2592000);
  }
  const seedNone = await call(solo, { method: 'POST', url: '/api/solo', body: { action: 'archiveSeed', player: 'doran' } });
  check('5-1 관리자 PIN 없으면 401', seedNone.status === 401, 'status=' + seedNone.status);

  const seed1 = await call(solo, {
    method: 'POST', url: '/api/solo', headers: { 'x-admin-pin': ADMIN_PIN_HASH },
    body: { action: 'archiveSeed', player: 'doran', per: 60, maxNew: 40 }
  });
  const dseat = seed1.json && seed1.json.players && seed1.json.players[0];
  check('5-2 시딩: 60판 목록 확인', !!dseat && dseat.ids === 60, JSON.stringify(dseat));
  check('5-3 시딩: 요약 캐시 20판 재사용 · 나머지 40판 상세 조회', !!dseat && dseat.cached === 20 && dseat.fetched === 40, JSON.stringify(dseat && { cached: dseat.cached, fetched: dseat.fetched }));
  check('5-4 시딩: 남은 판 없음', !!dseat && dseat.remaining === 0);
  const after = await soloArchive.stats('doran');
  check('5-5 시딩 뒤 아카이브 61+60=121판', after.count === 121, 'count=' + after.count);
  check('5-6 시딩한 가장 오래된 판이 아카이브 끝', !!after.oldest && after.oldest.matchId === seedList[59].id, JSON.stringify(after.oldest));
  const deepSeed = await call(solo, { url: '/api/solo?player=doran&start=110&count=10' });
  check('5-8 시딩한 60판 너머도 페이지로 이어짐', !!deepSeed.json && deepSeed.json.matches.length === 10 && deepSeed.json.fromArchive === true,
    'len=' + (deepSeed.json && deepSeed.json.matches.length));

  const info = await call(solo, { method: 'POST', url: '/api/solo', headers: { 'x-admin-pin': ADMIN_PIN_HASH }, body: { action: 'archiveInfo' } });
  check('5-7 archiveInfo: 선수 5인 상태', !!info.json && info.json.players.length === 5, JSON.stringify(info.json && info.json.players.map(function (p) { return p.player + ':' + p.count; })));

  /* ---------- 6) 아카이브가 얇을 때(배포 직후·시딩 전) — Riot 깊은 목록으로 대신 ---------- */
  await store.del(soloArchive.keyOf('doran'));
  await store.del(soloArchive.idxKeyOf('doran'));
  const wideList = [];
  for (let i = 0; i < 60; i++) wideList.push({ id: 'KR_' + String(880000000 + i), end: NOW - i * 45 * 60000 });
  seedRiot(DORAN_PUUID, wideList);
  for (const r of wideList) {
    await store.setJSON('dk:riot:mv5:' + r.id, { matchId: r.id, at: r.end, queueId: 420, gameDuration: 1810, participants: [
      { puuid: DORAN_PUUID, teamId: 100, championId: 126, championName: 'Jayce', teamPosition: 'TOP', kills: 2, deaths: 3, assists: 1, win: false }
    ] }, 2592000);
  }
  Array.from(kv.keys()).forEach(function (k) { if (String(k).indexOf('dk:riot:ids:') === 0) kv.delete(k); });
  const noArch = await call(solo, { url: '/api/solo?player=doran&start=40&count=10' });
  check('6-1 아카이브 비어도 Riot 깊은 목록으로 10판', !!noArch.json && noArch.json.matches.length === 10 && noArch.json.matches[0].matchId === wideList[40].id,
    'len=' + (noArch.json && noArch.json.matches.length) + ' first=' + (noArch.json && noArch.json.matches[0] && noArch.json.matches[0].matchId));
  check('6-2 그때는 fromArchive=false', !!noArch.json && noArch.json.fromArchive === false);

  /* ---------- 마무리 ---------- */
  console.log('\n' + (failCount ? 'FAILED ' + failCount + ' / ' + (pass + failCount) : 'ALL PASS ' + pass));
  if (failCount) console.log('실패: ' + failures.join(' | '));
  redis.srv.close();
  riotSrv.srv.close();
  process.exit(failCount ? 1 : 0);
}

main().catch(function (e) { console.error('ERROR', e && e.stack || e); process.exit(2); });
