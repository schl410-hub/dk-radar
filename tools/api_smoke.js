/* /api/* 함수 동작 검증 (Vercel 없이, 실제 코드 그대로)
 *
 *   node tools/api_smoke.js
 *
 *  - 공식 일정: 실제 LoL Esports API 1회 호출 + 고정 픽스처(다음 경기 없음/있음)
 *  - 솔로랭크: 키 없음(스냅샷) + 가짜 Riot 서버(실시간 변환 검증)
 *  - 구독/점검: 가짜 Upstash Redis REST + 가짜 Riot 서버로 기준선 → 새 경기 감지 → 푸시 미리보기
 *  - 푸시 암호화: 실제 VAPID 키로 generateRequestDetails 가 만들어지는지
 */
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');

const root = path.resolve(__dirname, '..');
let pass = 0;
let failCount = 0;
const failures = [];

function check(name, ok, detail) {
  if (ok) { pass++; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { failCount++; failures.push(name); console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}

/* ---------------- 가짜 Redis (Upstash REST) ---------------- */
const kv = new Map();
const zsets = new Map();
/* v3.65.3 — 이번 검증에서 어떤 Redis 명령이 나갔는지 순서대로 쌓습니다
 * (구독 재전송 생략 · 크론 지연 로딩처럼 '명령이 줄었는지'를 확인하는 테스트용). */
const kvLog = [];
function kvCmd(args) {
  const op = String(args[0] || '').toUpperCase();
  const key = args[1];
  kvLog.push(op + ' ' + (op === 'MGET' ? args.slice(1).join(',') : String(key == null ? '' : key)));
  if (op === 'GET') {
    const hit = kv.get(key);
    if (!hit) return null;
    if (hit.exp && hit.exp < Date.now()) { kv.delete(key); return null; }
    return hit.value;
  }
  if (op === 'SET') {
    const exIdx = args.indexOf('EX');
    const exp = exIdx > -1 ? Date.now() + Number(args[exIdx + 1]) * 1000 : 0;
    const nx = args.indexOf('NX') > -1;
    const cur = kv.get(key);
    if (nx && cur && (!cur.exp || cur.exp > Date.now())) return null;
    kv.set(key, { value: String(args[2]), exp: exp });
    return 'OK';
  }
  if (op === 'DEL') { const had = kv.delete(key); return had ? 1 : 0; }
  if (op === 'INCR') {
    const hit = kv.get(key);
    const n = Number(hit ? hit.value : 0) + 1;
    kv.set(key, { value: String(n), exp: hit ? hit.exp : 0 });
    return n;
  }
  if (op === 'EXPIRE') { const hit = kv.get(key); if (hit) hit.exp = Date.now() + Number(args[2]) * 1000; return 1; }
  if (op === 'MGET') {
    return args.slice(1).map(function (k) {
      const hit = kv.get(k);
      if (!hit) return null;
      if (hit.exp && hit.exp < Date.now()) { kv.delete(k); return null; }
      return hit.value;
    });
  }
  if (op === 'KEYS') return Array.from(kv.keys());
  /* v3.27.0 팝업 집계(해시) — HINCRBY · HGETALL */
  if (op === 'HINCRBY') {
    const hit = kv.get(key);
    if (hit && hit.exp && hit.exp < Date.now()) kv.delete(key);
    const cur = kv.get(key);
    const obj = cur ? JSON.parse(cur.value || '{}') : {};
    obj[args[2]] = (Number(obj[args[2]]) || 0) + Number(args[3] || 0);
    kv.set(key, { value: JSON.stringify(obj), exp: cur ? cur.exp : 0 });
    return obj[args[2]];
  }
  if (op === 'HGETALL') {
    const hit = kv.get(key);
    if (!hit) return [];
    if (hit.exp && hit.exp < Date.now()) { kv.delete(key); return []; }
    let obj = {};
    try { obj = JSON.parse(hit.value || '{}'); } catch (e) { obj = {}; }
    const flat = [];
    Object.keys(obj).forEach(function (k) { flat.push(k, String(obj[k])); });
    return flat;
  }
  /* v3.32.0 FAN CHEER — HSET · HGET · HDEL · HMGET · ZADD · ZINCRBY · ZREM · ZREVRANGE */
  /* v3.33.0 ⚡ 1초 응원 — HSETNX(하루 1회/버튼 원자적 중복 방지) */
  if (op === 'HSETNX') {
    const cur = kv.get(key);
    if (cur && cur.exp && cur.exp < Date.now()) kv.delete(key);
    const now = kv.get(key);
    const obj = now ? JSON.parse(now.value || '{}') : {};
    if (Object.prototype.hasOwnProperty.call(obj, args[2])) return 0;
    obj[args[2]] = String(args[3]);
    kv.set(key, { value: JSON.stringify(obj), exp: now ? now.exp : 0 });
    return 1;
  }
  if (op === 'HSET') {
    const cur = kv.get(key);
    if (cur && cur.exp && cur.exp < Date.now()) kv.delete(key);
    const now = kv.get(key);
    const obj = now ? JSON.parse(now.value || '{}') : {};
    /* v3.67.4 — 여러 필드를 한 번에 넣는 HSET(key f1 v1 f2 v2 …)도 실제처럼 처리합니다
     * (구독자 사본 해시 dk:sub:idx 를 한 명령으로 다시 채울 때 씁니다). */
    let added = 0;
    for (let i = 2; i + 1 < args.length; i += 2) {
      if (!Object.prototype.hasOwnProperty.call(obj, args[i])) added++;
      obj[args[i]] = String(args[i + 1]);
    }
    kv.set(key, { value: JSON.stringify(obj), exp: now ? now.exp : 0 });
    return added;
  }
  if (op === 'HGET') {
    const hit = kv.get(key);
    if (!hit || (hit.exp && hit.exp < Date.now())) return null;
    let obj = {};
    try { obj = JSON.parse(hit.value || '{}'); } catch (e) { obj = {}; }
    return obj[args[2]] == null ? null : String(obj[args[2]]);
  }
  if (op === 'HDEL') {
    const hit = kv.get(key);
    if (!hit) return 0;
    let obj = {};
    try { obj = JSON.parse(hit.value || '{}'); } catch (e) { obj = {}; }
    const had = Object.prototype.hasOwnProperty.call(obj, args[2]) ? 1 : 0;
    delete obj[args[2]];
    kv.set(key, { value: JSON.stringify(obj), exp: hit.exp });
    return had;
  }
  if (op === 'HMGET') {
    const hit = kv.get(key);
    let obj = {};
    if (hit && !(hit.exp && hit.exp < Date.now())) {
      try { obj = JSON.parse(hit.value || '{}'); } catch (e) { obj = {}; }
    }
    return args.slice(2).map(function (f) { return obj[f] == null ? null : String(obj[f]); });
  }
  if (op === 'ZADD') {
    const z = zsets.get(key) || new Map();
    z.set(String(args[3]), Number(args[2]) || 0);
    zsets.set(key, z);
    return 1;
  }
  if (op === 'ZINCRBY') {
    const z = zsets.get(key) || new Map();
    const v = (z.get(String(args[3])) || 0) + (Number(args[2]) || 0);
    z.set(String(args[3]), v);
    zsets.set(key, z);
    return v;
  }
  if (op === 'ZREM') {
    const z = zsets.get(key);
    return z && z.delete(String(args[2])) ? 1 : 0;
  }
  if (op === 'ZREVRANGE') {
    const z = zsets.get(key) || new Map();
    const rows = Array.from(z.entries())
      .map(function (e) { return { member: e[0], score: e[1] }; })
      .sort(function (a, b) { return b.score - a.score || (a.member < b.member ? -1 : a.member > b.member ? 1 : 0); });
    const from = Math.max(0, Number(args[2]));
    let to = Number(args[3]);
    if (to < 0) to = rows.length + to;
    const page = rows.slice(from, to + 1);
    if (String(args[4] || '').toUpperCase() === 'WITHSCORES') {
      const flat = [];
      page.forEach(function (r) { flat.push(r.member, String(r.score)); });
      return flat;
    }
    return page.map(function (r) { return r.member; });
  }
  return null;
}

/* v3.40.0 — 계정별 matchId 목록은 Redis 60초 캐시를 씁니다. 테스트가 가짜 Riot 데이터를 바꾼 뒤
 * 예전 목록이 남지 않게 그 접두사만 지웁니다(실제 코드 경로는 그대로). */
function clearCachePrefix(prefix) {
  Array.from(kv.keys()).forEach(function (k) { if (String(k).indexOf(prefix) === 0) kv.delete(k); });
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
  matchIds: {},          /* puuid -> [{id, ...}] */
  aramIds: {},           /* v3.67.39 puuid -> [{id, ...}] (queue=450 칼바람 나락) */
  aramIdCalls: 0,        /* v3.67.39 queue=450 목록 호출 횟수 */
  inGame: {},            /* puuid -> bool */
  games: {},             /* puuid -> Spectator-V5 응답 (양 팀 참가자) */
  spectatorCalls: {},    /* puuid -> Spectator 호출 횟수 (멀티 계정 감지 검증용) */
  detailCalls: {},       /* matchId -> Match-V5 상세 호출 횟수 (30일 캐시 검증용) */
  fail: {},              /* puuid -> 429 같은 실패 상태 (한 계정 실패 격리 검증용) */
  requests: 0
};

function idsFor(puuid) {
  return riotState.matchIds[puuid] || [];
}

function mockMatch(id, puuid, opts) {
  const o = opts || {};
  const end = Date.now() - (o.agoMinutes || 30) * 60000;
  const parts = [
    {
      puuid: puuid, championName: o.champ || '카밀', championId: o.champId || 0, teamPosition: o.pos || 'TOP',
      kills: o.kills === undefined ? 8 : o.kills,
      deaths: o.deaths === undefined ? 2 : o.deaths,
      assists: o.assists === undefined ? 9 : o.assists,
      win: o.win === undefined ? true : o.win,
      teamId: o.teamId || 100,
      riotIdGameName: o.gameName || '',
      riotIdTagline: o.tagLine || ''
    }
  ];
  (o.mates || []).forEach(function (m) {
    parts.push({
      puuid: m.puuid, championName: m.champ || '아지르', teamPosition: m.pos || 'MIDDLE',
      kills: m.kills === undefined ? 2 : m.kills, deaths: m.deaths === undefined ? 4 : m.deaths,
      assists: m.assists === undefined ? 6 : m.assists,
      win: m.win === undefined ? (o.win === undefined ? true : o.win) : !!m.win,
      teamId: m.teamId || 100,
      riotIdGameName: m.gameName || '',
      riotIdTagline: m.tagLine || ''
    });
  });
  parts.push({ puuid: 'someone-else', championName: '이렐리아', teamPosition: 'BOTTOM', kills: 1, deaths: 5, assists: 2, win: !(o.win === undefined ? true : o.win), teamId: 200 });
  parts.forEach(function (p, i) { p.participantId = i + 1; });
  return {
    metadata: { matchId: id, participants: parts.map(function (p) { return p.puuid; }) },
    info: {
      gameCreation: end - 1800000,
      gameStartTimestamp: end - 1800000,
      gameEndTimestamp: end,
      gameDuration: o.duration || 1452,
      gameVersion: '16.23.1.5123',
      queueId: o.queueId || 420,
      teams: [
        { teamId: 100, win: true, bans: [{ championId: 150 }, { championId: 254 }, { championId: 61 }, { championId: 89 }, { championId: 497 }],
          objectives: { baron: { kills: 1 }, dragon: { kills: 3 }, tower: { kills: 8 } } },
        { teamId: 200, win: false, bans: [{ championId: 64 }, { championId: 103 }, { championId: 268 }, { championId: 498 }, { championId: 526 }],
          objectives: { baron: { kills: 0 }, dragon: { kills: 1 }, tower: { kills: 2 } } }
      ],
      participants: parts
    }
  };
}

/* 10명 상세용 한 판 — 블루/레드 5:5 · 밴 · 아이템 · 룬 · 딜량이 모두 들어 있는 픽스처 */
function mockFullMatch(id) {
  const roles = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];
  const blue = [
    ['puuid:어리고싶다', '어리고싶다', 'KR1', 'Aurora', 893, 1],
    ['puuid:Black', 'Black', '294', 'LeeSin', 64, 2],
    ['puuid:mid', '미드장인', 'KR2', 'Ahri', 103, 3],
    ['puuid:adc', '원딜왕', 'KR1', 'Xayah', 498, 4],
    ['puuid:sup', '서폿', 'KR3', 'Rakan', 497, 5]
  ];
  const red = [
    ['puuid:zeus', 'Athene', 'lll', 'Gnar', 150, 6],
    ['puuid:jgl', '정글러', 'KR1', 'Vi', 254, 7],
    ['puuid:faker', 'Hide on bush', 'KR1', 'Azir', 268, 8],
    ['puuid:bot', '봇듀오', 'KR2', 'Ashe', 22, 9],
    ['puuid:sup2', '서포터2', 'KR1', 'Rell', 526, 10]
  ];
  const mk = function (row, teamId, i, win) {
    return {
      participantId: row[5], puuid: row[0], riotIdGameName: row[1], riotIdTagline: row[2],
      championName: row[3], championId: row[4], teamId: teamId, teamPosition: roles[i],
      kills: 6 - i, deaths: i, assists: 7 + i, win: win, champLevel: 15,
      totalMinionsKilled: 180 + i * 4, neutralMinionsKilled: i === 1 ? 92 : 8,
      totalDamageDealtToChampions: 28000 - i * 3000, goldEarned: 14000 - i * 900,
      item0: 3110, item1: 3157, item2: 6655, item3: 4645, item4: 1056, item5: 3020, item6: 3340,
      summoner1Id: 4, summoner2Id: i === 0 ? 12 : 14,
      perks: { styles: [{ description: 'primaryStyle', style: 8000, selections: [{ perk: 8010 }] }] }
    };
  };
  const parts = blue.map(function (r, i) { return mk(r, 100, i, true); })
    .concat(red.map(function (r, i) { return mk(r, 200, i, false); }));
  const end = Date.now() - 30 * 60000;
  return {
    metadata: { matchId: id, participants: parts.map(function (p) { return p.puuid; }) },
    info: {
      gameCreation: end - 1481000, gameStartTimestamp: end - 1481000, gameEndTimestamp: end,
      gameDuration: 1481, gameVersion: '16.23.1.5123', queueId: 420,
      teams: [
        { teamId: 100, win: true, bans: [{ championId: 150 }, { championId: 254 }, { championId: 61 }, { championId: 89 }, { championId: 497 }],
          objectives: { baron: { kills: 1 }, dragon: { kills: 3 }, tower: { kills: 8 } } },
        { teamId: 200, win: false, bans: [{ championId: 64 }, { championId: 103 }, { championId: 268 }, { championId: 498 }, { championId: 526 }],
          objectives: { baron: { kills: 0 }, dragon: { kills: 1 }, tower: { kills: 2 } } }
      ],
      participants: parts
    }
  };
}

function startMockRiot() {
  return new Promise(function (resolve) {
    const srv = http.createServer(function (req, res) {
      riotState.requests++;
      const url = new URL(req.url, 'http://127.0.0.1');
      const send = function (code, obj) {
        res.writeHead(code, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(obj));
      };
      let m;
      if ((m = /^\/riot\/account\/v1\/accounts\/by-puuid\/(.+)$/.exec(url.pathname))) {
        const puuid = decodeURIComponent(m[1]);
        return send(200, { puuid: puuid, gameName: String(puuid).replace(/^puuid:/, ''), tagLine: 'KR1' });
      }
      if ((m = /^\/riot\/account\/v1\/accounts\/by-riot-id\/([^/]+)\/([^/]+)$/.exec(url.pathname))) {
        const name = decodeURIComponent(m[1]);
        return send(200, { puuid: 'puuid:' + name, gameName: name, tagLine: decodeURIComponent(m[2]) });
      }
      if ((m = /^\/lol\/league\/v4\/entries\/by-puuid\/(.+)$/.exec(url.pathname))) {
        const puuid = decodeURIComponent(m[1]);
        return send(200, [{
          queueType: 'RANKED_SOLO_5x5', tier: /midking/i.test(puuid) ? 'MASTER' : 'DIAMOND',
          rank: 'I', leaguePoints: 75, wins: 349, losses: 273
        }]);
      }
      if ((m = /^\/lol\/spectator\/v5\/active-games\/by-summoner\/(.+)$/.exec(url.pathname))) {
        const puuid = decodeURIComponent(m[1]);
        riotState.spectatorCalls[puuid] = (riotState.spectatorCalls[puuid] || 0) + 1;
        if (riotState.games[puuid]) return send(200, riotState.games[puuid]);
        if (riotState.inGame[puuid]) {
          return send(200, { gameId: 1, participants: [{ puuid: puuid, championId: 141 }] });
        }
        return send(404, { status: { status_code: 404, message: 'Not found' } });
      }
      if ((m = /^\/lol\/match\/v5\/matches\/by-puuid\/([^/]+)\/ids$/.exec(url.pathname))) {
        const puuid = decodeURIComponent(m[1]);
        if (riotState.fail[puuid]) return send(riotState.fail[puuid], { status: { status_code: riotState.fail[puuid], message: 'rate limited' } });
        const start = Number(url.searchParams.get('start') || 0);
        const count = Number(url.searchParams.get('count') || 5);
        /* v3.67.39 — 칼바람 나락(queue=450)은 aramIds 에서 돌려줍니다. */
        if (url.searchParams.get('queue') === '450') {
          riotState.aramIdCalls++;
          return send(200, (riotState.aramIds[puuid] || []).slice(start, start + count).map(function (r) { return r.id; }));
        }
        return send(200, idsFor(puuid).slice(start, start + count).map(function (r) { return r.id; }));
      }
      if ((m = /^\/lol\/match\/v5\/matches\/([^/]+)$/.exec(url.pathname))) {
        const id = decodeURIComponent(m[1]);
        riotState.detailCalls[id] = (riotState.detailCalls[id] || 0) + 1;
        if (id === 'KR_DETAIL') return send(200, mockFullMatch(id));
        let found = null;
        Object.keys(riotState.matchIds).forEach(function (k) {
          (riotState.matchIds[k] || []).forEach(function (r) { if (r.id === id) found = r; });
        });
        Object.keys(riotState.aramIds).forEach(function (k) {
          (riotState.aramIds[k] || []).forEach(function (r) { if (!found && r.id === id) found = r; });
        });
        if (!found) return send(404, { status: { status_code: 404 } });
        return send(200, mockMatch(id, found.puuid, found));
      }
      send(404, { status: { status_code: 404, message: 'unknown path ' + url.pathname } });
    });
    srv.listen(0, '127.0.0.1', function () { resolve({ srv: srv, port: srv.address().port }); });
  });
}

/* ---------------- 가짜 SOOP / CHZZK (라이브 방송 상태) ---------------- */
const streamState = {
  soop: {},   /* id -> { title, viewers, startedAt } */
  chzzk: {},  /* id -> { title, viewers, openAt } */
  notices: {} /* id -> [{ title_no, title_name, board_type, is_notice, reg_date }] */
};

function startMockStreams() {
  return new Promise(function (resolve) {
    const srv = http.createServer(function (req, res) {
      const url = new URL(req.url, 'http://127.0.0.1');
      const send = function (code, obj) {
        res.writeHead(code, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(obj));
      };
      let m;
      if ((m = /^\/soop\/([^/]+)\/station$/.exec(url.pathname))) {
        const id = decodeURIComponent(m[1]);
        const row = streamState.soop[id];
        if (!row) return send(200, { station: { user_id: id, user_nick: id }, broad: null });
        return send(200, {
          station: { user_id: id, user_nick: row.title, station_title: row.title },
          broad: {
            broad_no: row.broadNo === undefined ? 1 : row.broadNo,   /* v3.67.53b — 새 방송은 새 방송 번호(broadNo) */
            broad_title: row.title,
            current_sum_viewer: row.viewers,
            broad_start: row.startedAt,
            broad_thumb: row.thumb === undefined ? '//thumbs.sooplive.co.kr/choi15778/broad.jpg' : row.thumb,
            broad_cate: row.category === undefined ? '리그 오브 레전드' : row.category
          }
        });
      }
      if ((m = /^\/soop\/([^/]+)\/home$/.exec(url.pathname))) {
        const id = decodeURIComponent(m[1]);
        const rows = streamState.notices[id] || [];
        return send(200, {
          station: { user_id: id, user_nick: id },
          boards: rows.map(function (r) {
            return {
              bbs_no: r.bbs_no === undefined ? 130689055 : r.bbs_no,
              title_no: r.title_no,
              title_name: r.title_name,
              board_type: r.board_type === undefined ? 104 : r.board_type,
              is_notice: r.is_notice === undefined ? true : r.is_notice,
              reg_date: r.reg_date || '2026-11-28 15:08:31',
              content: r.content === undefined ? '' : r.content,
              /* v3.57.1 — 팬 글(다른 user_id) 섞임 검증용으로 지정 가능 */
              user_id: r.user_id === undefined ? id : r.user_id
            };
          })
        });
      }
      if ((m = /^\/chzzk\/([^/]+)\/live-status$/.exec(url.pathname))) {
        const id = decodeURIComponent(m[1]);
        const row = streamState.chzzk[id];
        if (!row) return send(200, { code: 200, message: null, content: null });
        return send(200, {
          code: 200,
          message: null,
          content: {
            status: 'OPEN', liveTitle: row.title, concurrentUserCount: row.viewers, openDate: row.openAt,
            liveImageUrl: row.thumb === undefined
              ? 'https://livecloud-thumb.akamaized.net/chzzk/livecloud/KR/test/{type}_{time}.jpg?type=360'
              : row.thumb,
            liveCategoryValue: row.category === undefined ? '리그 오브 레전드' : row.category
          }
        });
      }
      send(404, { error: 'unknown stream path ' + url.pathname });
    });
    srv.listen(0, '127.0.0.1', function () { resolve({ srv: srv, port: srv.address().port }); });
  });
}

/* ---------------- 함수 호출 도우미 ---------------- */
function call(handler, opts) {
  const o = opts || {};
  return new Promise(function (resolve) {
    const req = new EventEmitter();
    req.method = o.method || 'GET';
    req.url = o.url || '/api/x';
    req.headers = o.headers || {};
    if (o.body !== undefined) {
      req.body = typeof o.body === 'string' ? o.body : JSON.stringify(o.body);
    }
    const res = {
      statusCode: 200,
      headers: {},
      headersSent: false,
      body: '',
      setHeader: function (k, v) { this.headers[k.toLowerCase()] = v; },
      status: function (c) { this.statusCode = c; return this; },
      send: function (b) { this.headersSent = true; this.body = b; return this; },
      end: function (b) { this.headersSent = true; if (b !== undefined) this.body = b; return this; }
    };
    Promise.resolve(handler(req, res)).then(function () {
      let json = null;
      try { json = JSON.parse(res.body); } catch (e) {}
      resolve({ status: res.statusCode, json: json, raw: res.body, headers: res.headers });
    }).catch(function (e) { resolve({ status: 0, json: null, error: String(e && e.stack || e) }); });
  });
}

function withFixture(name) {
  const file = path.join(__dirname, 'fixtures', 'schedule-' + name + '.json');
  global.fetch = async function (url, opts) {
    const u = String(url);
    if (u.indexOf('esports-api.lolesports.com') > -1) {
      return new Response(fs.readFileSync(file, 'utf8'), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return realFetch(url, opts);
  };
}
const realFetch = global.fetch;

function assertNoSecrets(obj) {
  const text = JSON.stringify(obj);
  return !/VAPID_PRIVATE|RIOT_API_KEY/.test(text);
}

async function main() {
  const redis = await startMockRedis();
  const riotSrv = await startMockRiot();
  const streamSrv = await startMockStreams();

  process.env.UPSTASH_REDIS_REST_URL = 'http://127.0.0.1:' + redis.port;
  process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
  process.env.PUSH_DRY_RUN = '1';
  process.env.DK_ALLOW_MEMORY_STORE = '1';
  process.env.CHECK_SECRET = 'smoke-secret';
  process.env.RIOT_ASIA_BASE = 'http://127.0.0.1:' + riotSrv.port;
  process.env.RIOT_KR_BASE = 'http://127.0.0.1:' + riotSrv.port;
  process.env.DK_SOOP_BASE = 'http://127.0.0.1:' + streamSrv.port + '/soop/';
  process.env.DK_CHZZK_BASE = 'http://127.0.0.1:' + streamSrv.port + '/chzzk/';

  /* --- 1. 공식 일정: 실제 API --- */
  const official = require('../api/official');
  const live = await call(official, { url: '/api/official?refresh=1' });
  check('official live status 200', live.status === 200, live.status);
  check('official live ok', live.json && live.json.ok === true, live.json && (live.json.error || live.json.status));
  if (live.json && live.json.ok) {
    check('official live recent array', Array.isArray(live.json.recent) && live.json.recent.length > 0, live.json.recent && live.json.recent.length);
    const top = live.json.recent[0];
    check('official live recent has DK score', !!top && /^\d+ : \d+$/.test(top.score || ''), top && (top.opponent && top.opponent.code) + ' ' + (top && top.score));
    check('official live recent kst fields', !!top && /^\d+\. \d+\.$/.test(top.dateLabel) && /^\d{2}:\d{2}$/.test(top.time), top && (top.dayLabel + ' ' + top.time));
    check('official live next null or shaped',
      live.json.next === null || (live.json.next && live.json.next.opponent && live.json.next.epoch), live.json.next && live.json.next.id);
    check('official live source label', live.json.source === 'lolesports', live.json.source);
    console.log('     · 현재 다음 경기: ' + (live.json.next ? live.json.next.dayLabel + ' ' + live.json.next.time + ' vs ' + live.json.next.opponent.name : '없음(비시즌)') + ', 최근 ' + live.json.recent.length + '경기');
  } else {
    /* 실패해도 함수가 죽지 않고 fallback 상태를 돌려주는지가 핵심 */
    check('official live degrades cleanly', live.json && live.json.ok === false && live.json.status === 'unavailable', live.json && live.json.detail);
  }

  /* --- 2. 공식 일정: 픽스처 --- */
  withFixture('none');
  const none = await call(official, { url: '/api/official?refresh=1' });
  check('official fixture none → next null', none.json && none.json.next === null, none.json && none.json.status);
  check('official fixture none → recent 4', none.json && none.json.recent.length === 4, none.json && none.json.recent.length);
  check('official fixture none → no_upcoming', none.json && none.json.status === 'no_upcoming', none.json && none.json.note);
  check('official fixture none → korean note by default', none.json && /아직 공개되지/.test(none.json.note || ''), none.json && none.json.note);
  const noneZh = await call(official, { url: '/api/official?refresh=1&lang=zh' });
  check('official zh note localized', noneZh.json && /尚未公布/.test(noneZh.json.note || ''), noneZh.json && noneZh.json.note);

  withFixture('next');
  const nextFix = await call(official, { url: '/api/official?refresh=1' });
  const n = nextFix.json && nextFix.json.next;
  check('official fixture next → next exists', !!n, nextFix.json && nextFix.json.status);
  check('official fixture next → opponent DK side', !!n && n.opponent.code === 'BLG' && n.dk.code === 'DK', n && (n.dk.code + ' vs ' + n.opponent.code));
  check('official fixture next → KST 17:00', !!n && n.time === '17:00' && n.dateLabel === '12. 3.', n && (n.dayLabel + ' ' + n.time));
  check('official fixture next → weekday 목', !!n && n.weekday === '목', n && n.weekday);
  check('official fixture next → startIso +09:00', !!n && /\+09:00$/.test(n.startIso), n && n.startIso);
  check('official fixture next → bo', !!n && n.bo === 5, n && n.bo);
  check('official cache hit second call', (await call(official, { url: '/api/official' })).json.servedFrom === 'cache', null);
  global.fetch = realFetch;

  /* --- 2b. 공식 경기 상세(/api/match): 세트별 밴픽·스탯 --- */
  const match = require('../api/match');
  const noId = await call(match, { url: '/api/match' });
  check('match without id → 400', noId.status === 400 && noId.json && noId.json.ok === false, noId.status + ' ' + (noId.json && noId.json.error));
  const unknown = await call(match, { url: '/api/match?id=000000000000000000' });
  check('match unknown id → ok:false (서버 안 죽음)', unknown.status === 200 && unknown.json && unknown.json.ok === false, unknown.json && (unknown.json.error || unknown.json.detail));

  const recentId = live.json && live.json.ok && live.json.recent && live.json.recent[0] ? live.json.recent[0].id : '';
  if (recentId) {
    const md = await call(match, { url: '/api/match?id=' + recentId + '&refresh=1' });
    check('match live status 200', md.status === 200, md.status);
    if (md.json && md.json.ok) {
      const sets = md.json.sets || [];
      const s0 = sets[0] || {};
      check('match live sets', sets.length >= 1, sets.length);
      check('match live set has sides', !!s0.dkSide && (s0.dkSide === 'blue' || s0.dkSide === 'red'), s0.dkSide + '/' + s0.oppSide);
      check('match live 5 dk players', (s0.players || []).length === 5, (s0.players || []).length);
      check('match live player fields',
        (s0.players || []).every(function (p) { return p.champion && p.role && typeof p.k === 'number' && typeof p.d === 'number' && typeof p.a === 'number' && typeof p.damageShare === 'number'; }),
        JSON.stringify((s0.players || [])[0] || {}));
      check('match live damage share in %', (s0.players || []).every(function (p) { return p.damageShare >= 0 && p.damageShare <= 100; }), (s0.players || []).map(function (p) { return p.damageShare; }).join(','));
      /* v3.16: 상대팀 5인(10명 한눈에) + 공식 POM */
      check('match live 5 opp players', (s0.oppPlayers || []).length === 5, (s0.oppPlayers || []).length);
      check('match opp player fields',
        (s0.oppPlayers || []).every(function (p) { return p.player && p.champion && typeof p.k === 'number' && typeof p.damageShare === 'number'; }),
        JSON.stringify((s0.oppPlayers || [])[0] || {}));
      check('match opp roles cover 5 positions',
        ['TOP', 'JGL', 'MID', 'BOT', 'SUP'].every(function (r) { return (s0.oppPlayers || []).some(function (p) { return p.role === r; }); }),
        (s0.oppPlayers || []).map(function (p) { return p.role; }).join(','));
      const pom = md.json.pom;
      check('match pom shape', pom === null || (typeof pom.name === 'string' && (pom.team === 'DK' || pom.team === 'opp')),
        JSON.stringify(pom));
      if (pom) console.log('     · 공식 POM: ' + pom.name + ' (' + pom.team + ')');
      check('match live team objectives', !!(s0.team && s0.team.dk && typeof s0.team.dk.kills === 'number'), s0.team && JSON.stringify(s0.team.dk));
      check('match live startIso +09:00', /\+09:00$/.test(md.json.startIso || ''), md.json.startIso);
      const withBans = sets.filter(function (s) { return s.bans && s.bans.dk && s.bans.dk.length === 5; });
      console.log('     · 세트 ' + sets.length + '개, 밴 있는 세트 ' + withBans.length + '개 (위키 응답에 따라 달라질 수 있음)');
      if (withBans.length) {
        check('match bans 5:5', withBans.every(function (s) { return s.bans.opp.length === 5; }), withBans.length);
        check('match set winner', withBans.every(function (s) { return typeof s.win === 'boolean'; }), withBans.map(function (s) { return s.win; }).join(','));
      }
    } else {
      check('match live degrades cleanly', md.json && md.json.ok === false, md.json && (md.json.error || md.json.detail));
    }
  } else {
    console.log('     · 최근 공식 경기가 없어 /api/match 실호출은 건너뜀');
  }
  global.fetch = realFetch;

  /* --- 3. 솔로랭크: 키 없음 → 스냅샷 --- */
  const solo = require('../api/solo');
  delete process.env.RIOT_API_KEY;
  const snap = await call(solo, { url: '/api/solo' });
  check('solo no key → snapshot', snap.json && snap.json.source === 'snapshot' && snap.json.status === 'no_key', snap.json && snap.json.status);
  check('solo snapshot 5 players', snap.json && snap.json.players.length === 5, snap.json && snap.json.players.length);
  check('solo snapshot keeps tier', snap.json && snap.json.players[0].tier === '다이아몬드 1', snap.json && snap.json.players[0].tier);
  check('solo snapshot message', snap.json && /RIOT_API_KEY/.test(snap.json.message || ''), snap.json && snap.json.message.slice(0, 40));

  /* --- 4. 솔로랭크: 키 있음 → 가짜 Riot --- */
  process.env.RIOT_API_KEY = 'RGAPI-test-key';
  riotState.matchIds = {
    'puuid:어리고싶다': [{ id: 'KR_1', puuid: 'puuid:어리고싶다', champ: '카밀', kills: 8, deaths: 2, assists: 9, win: true }],
    'puuid:Black': [{ id: 'KR_2', puuid: 'puuid:Black', champ: '자르반 4세', kills: 3, deaths: 7, assists: 12, win: false }],
    'puuid:MIDKING': [],
    'puuid:Smash': [],
    'puuid:플레이리스트겨울': []
  };
  riotState.inGame = { 'puuid:Black': true };
  const liveSolo = await call(solo, { url: '/api/solo?refresh=1' });
  check('solo riot → source riot', liveSolo.json && liveSolo.json.source === 'riot', liveSolo.json && liveSolo.json.source);
  const doran = liveSolo.json && liveSolo.json.players.filter(function (p) { return p.key === 'doran'; })[0];
  check('solo riot → tier/lp', !!doran && doran.tier === '다이아몬드 I' && doran.lp === '75 LP', doran && (doran.tier + ' ' + doran.lp));
  check('solo riot → record', !!doran && doran.record === '349승 273패 · 승률 56%', doran && doran.record);
  check('solo riot → match row', !!doran && doran.matches.length === 1 && doran.matches[0].champ === '카밀' && doran.matches[0].kda === '8/2/9' && doran.matches[0].dur === '24:12', doran && JSON.stringify(doran.matches[0]));
  check('solo riot → match date KST', !!doran && /^\d{2}\.\d{2}\.$/.test(doran.matches[0].d) && /^\d{2}:\d{2}$/.test(doran.matches[0].t), doran && (doran.matches[0].d + ' ' + doran.matches[0].t));
  const kanavi = liveSolo.json && liveSolo.json.players.filter(function (p) { return p.key === 'kanavi'; })[0];
  check('solo riot → inGame flag', !!kanavi && kanavi.inGame === true && doran.inGame === false, kanavi && kanavi.inGame);
  const sm = liveSolo.json && liveSolo.json.players.filter(function (p) { return p.key === 'showmaker'; })[0];
  check('solo riot → empty player ok', !!sm && sm.status === 'ok' && sm.matches.length === 0 && sm.tier === '다이아몬드 I', sm && (sm.status + ' ' + sm.tier));
  check('solo riot → no secret leak', assertNoSecrets(liveSolo.json));

  /* --- 4-0. 솔로랭크 한 판 10명 상세 (/api/solo?detail=) --- */
  const det = await call(solo, { url: '/api/solo?detail=KR_DETAIL' });
  const dj = det.json || {};
  check('solo detail ok', dj.ok === true && dj.matchId === 'KR_DETAIL', dj.ok + ' ' + dj.matchId);
  check('solo detail 5:5', !!dj.blue && !!dj.red && dj.blue.players.length === 5 && dj.red.players.length === 5,
    dj.blue && dj.blue.players.length + ':' + (dj.red && dj.red.players.length));
  check('solo detail bans 5:5', dj.blue && dj.blue.bans.length === 5 && dj.red.bans.length === 5,
    dj.blue && dj.blue.bans.join(','));
  check('solo detail patch/duration', dj.patch === '16.23.1' && dj.duration === 1481, dj.patch + ' ' + dj.duration);
  const dkRow = dj.blue && dj.blue.players.filter(function (p) { return p.dkKey; })[0];
  check('solo detail DK 배지', !!dkRow && dkRow.dkKey === 'doran' && dj.dkKeys.indexOf('doran') > -1,
    dkRow && dkRow.dkKey);
  const proRow = dj.red && dj.red.players.filter(function (p) { return p.pro; })[0];
  /* 2026-11-29 2027 LCK 스토브리그: 제우스 HLE → T1 (구단 공식 11-25) */
  check('solo detail 프로 배지', !!proRow && proRow.pro.nameKo === '제우스' && proRow.pro.team === 'T1',
    proRow && JSON.stringify(proRow.pro));
  const me = dj.blue && dj.blue.players[0];
  check('solo detail 아이템·장신구', !!me && me.items.length === 6 && me.trinket === 3340,
    me && me.items.length + '+' + me.trinket);
  check('solo detail 딜량·CS·KDA', !!me && me.dmg === 28000 && me.cs === 188 && me.kda === 13,
    me && (me.dmg + ' ' + me.cs + ' ' + me.kda));
  check('solo detail 룬·스펠', !!me && me.rune === 8010 && me.spellKeys[0] === 'Flash',
    me && (me.rune + ' ' + me.spellKeys.join('/')));
  check('solo detail 팀 합계', dj.blue.kills === 20 && dj.blue.dragons === 3 && dj.blue.barons === 1 && dj.blue.towers === 8,
    dj.blue.kills + ' ' + dj.blue.dragons + ' ' + dj.blue.barons + ' ' + dj.blue.towers);
  check('solo detail 시작 시각 KST', /^\d{2}\.\d{2}\.$/.test(dj.d || '') && /^\d{2}:\d{2}$/.test(dj.t || ''), (dj.d || '') + ' ' + (dj.t || ''));
  const detBad = await call(solo, { url: '/api/solo?detail=bad id!' });
  check('solo detail 잘못된 id → 400', detBad.status === 400, detBad.status);

  /* --- 4-0b. 더 보기 (+5판) (/api/solo?player=&start=&count=) --- */
  clearCachePrefix('dk:riot:ids:');
  const keepDoran = riotState.matchIds['puuid:어리고싶다'];
  riotState.matchIds['puuid:어리고싶다'] = Array.from({ length: 8 }, function (_, i) {
    return { id: 'KR_M' + i, puuid: 'puuid:어리고싶다', champ: '카밀이', kills: 3, deaths: 2, assists: 5, win: i % 2 === 0 };
  });
  const more = await call(solo, { url: '/api/solo?player=doran&start=1&count=5' });
  check('solo more 5판', more.json && more.json.ok && more.json.matches.length === 5 && more.json.start === 1,
    more.json && (more.json.matches.length + ' @' + more.json.start));
  check('solo more hasMore', more.json && more.json.hasMore === true, more.json && more.json.hasMore);
  const moreEnd = await call(solo, { url: '/api/solo?player=doran&start=6&count=5' });
  check('solo more 끝 판정', moreEnd.json && moreEnd.json.matches.length === 2 && moreEnd.json.hasMore === false,
    moreEnd.json && (moreEnd.json.matches.length + ' ' + moreEnd.json.hasMore));
  const moreBad = await call(solo, { url: '/api/solo?player=nobody&start=0&count=5' });
  check('solo more 없는 선수 → 400', moreBad.status === 400, moreBad.status);
  riotState.matchIds['puuid:어리고싶다'] = keepDoran;

  /* --- 4-0c. ❄️ 칼바람 나락 목록 (v3.67.39 · GET /api/solo?aram=1 · 120초 캐시) --- */
  delete process.env.RIOT_API_KEY;
  const arNoKey = await call(solo, { url: '/api/solo?aram=1' });
  check('aram no key → ok:false/no_key · players []',
    arNoKey.json && arNoKey.json.ok === false && arNoKey.json.status === 'no_key' && Array.isArray(arNoKey.json.players) && arNoKey.json.players.length === 0,
    arNoKey.json && arNoKey.json.status);
  process.env.RIOT_API_KEY = 'RGAPI-test-key';
  delete riotState.aramIds;
  riotState.aramIds = {
    'puuid:어리고싶다': [{ id: 'KR_ARAM1', puuid: 'puuid:어리고싶다', champ: '아지르', kills: 5, deaths: 2, assists: 19, win: true, queueId: 450, duration: 742, agoMinutes: 15 }],
    'puuid:Black': [{ id: 'KR_ARAM2', puuid: 'puuid:Black', champ: '리신', kills: 4, deaths: 5, assists: 21, win: false, queueId: 450, duration: 655, agoMinutes: 40 }]
  };
  clearCachePrefix('dk:riot:aram:ids:');
  kv.delete('dk:cache:solo:aram');
  kv.delete('dk:riot:mv5:KR_ARAM1');
  kv.delete('dk:riot:mv5:KR_ARAM2');
  riotState.aramIdCalls = 0;
  riotState.detailCalls = {};
  let arLive = await call(solo, { url: '/api/solo?aram=1&refresh=1' });
  const arDetailCalls1 = Object.keys(riotState.detailCalls).reduce(function (n, k) { return n + riotState.detailCalls[k]; }, 0);
  check('v3.67.42 aram 갱신 1회의 Riot 호출 예산 = matchId 5 + 상세 최대 3 (최대 8회)',
    riotState.aramIdCalls === 5 && arDetailCalls1 <= 3, 'ids=' + riotState.aramIdCalls + ' details=' + JSON.stringify(riotState.detailCalls));
  check('aram 첫 응답 servedFrom live · queueId 450 · queueKey aram · 5 players',
    arLive.json && arLive.json.servedFrom === 'live' && arLive.json.ok === true && arLive.json.queueId === 450 &&
    arLive.json.queueKey === 'aram' && (arLive.json.players || []).length === 5, arLive.json && arLive.json.servedFrom);
  /* v3.67.42 — 갱신마다 5계정씩 조회하므로 3회면 15개 KR 계정을 한 바퀴 돌고,
   * 그 뒤(10분 TTL 안)의 갱신은 새 matchId 호출이 없습니다. */
  for (let i = 0; i < 4; i++) arLive = await call(solo, { url: '/api/solo?aram=1&refresh=1' });
  check('v3.67.42 aram 갱신 5회 = 계정 matchId 15회(15개 계정 한 바퀴)에서 멈춤 (한도 보호)', riotState.aramIdCalls === 15, riotState.aramIdCalls);
  const aj = arLive.json || {};
  const arPlayers = aj.players || [];
  const dAram = arPlayers.filter(function (p) { return p.key === 'doran'; })[0] || {};
  const kAram = arPlayers.filter(function (p) { return p.key === 'kanavi'; })[0] || {};
  const dRow = (dAram.matches || [])[0] || {};
  const kRow = (kAram.matches || [])[0] || {};
  check('aram live → doran row · mode/queue/KDA/champ/dur',
    (dAram.matches || []).length === 1 && dRow.matchId === 'KR_ARAM1' && dRow.mode === 'aram' && dRow.queueKey === 'aram' &&
    dRow.queueId === 450 && dRow.kda === '5/2/19' && dRow.champ === '아지르' && dRow.dur === '12:22' && dRow.win === true &&
    dRow.acct && dRow.acct.riotId === '어리고싶다#KR1', JSON.stringify(dRow));
  check('aram live → kanavi row · 다른 계정(Black#294) · KDA 4/5/21',
    (kAram.matches || []).length === 1 && kRow.kda === '4/5/21' && kRow.acct && kRow.acct.riotId === 'Black#294' && kRow.win === false,
    JSON.stringify(kRow));
  const arCache = await call(solo, { url: '/api/solo?aram=1' });
  check('aram 120초 캐시 → 다음 호출은 servedFrom cache (Riot 호출 0)',
    arCache.json && arCache.json.servedFrom === 'cache' && arCache.json.players.length === 5 && riotState.aramIdCalls === 15,
    arCache.json && arCache.json.servedFrom);
  const soloAfterAram = await call(solo, { url: '/api/solo?refresh=1' });
  check('aram 은 기본 /api/solo 솔랭 응답을 오염시키지 않음',
    (soloAfterAram.json.players || []).every(function (p) {
      return (p.matches || []).every(function (m) { return String(m.matchId).indexOf('ARAM') < 0; });
    }) && soloAfterAram.json.source === 'riot', soloAfterAram.json.source);

  /* --- 4-1. 인게임 레이더(Spectator-V5) · 내전/프로 매치업 --- */
  const filler = ['a', 'b', 'c', 'd', 'e', 'f'];
  const gameParticipants = [
    { puuid: 'puuid:어리고싶다', championId: 157, spell1Id: 4, spell2Id: 12, teamId: 100 },
    { puuid: 'puuid:Black', championId: 64, spell1Id: 4, spell2Id: 11, teamId: 100 },
    { puuid: 'puuid:MIDKING', championId: 103, spell1Id: 4, spell2Id: 14, teamId: 200 },
    { puuid: 'puuid:Hide on bush', championId: 238, spell1Id: 4, spell2Id: 14, teamId: 100 }
  ];
  filler.forEach(function (f, i) {
    gameParticipants.push({ puuid: 'puuid:filler-' + f, championId: 1 + i, spell1Id: 4, spell2Id: 7, teamId: i < 2 ? 100 : 200 });
  });
  riotState.games['puuid:어리고싶다'] = {
    gameId: 99112233,
    gameStartTime: Date.now() - 13 * 60000,
    gameLength: 780,
    gameQueueConfigId: 420,
    gameMode: 'CLASSIC',
    participants: gameParticipants
  };
  clearCachePrefix('dk:riot:ids:');
  riotState.matchIds['puuid:어리고싶다'] = [
    {
      id: 'KR_100', puuid: 'puuid:어리고싶다', champ: '카밀', teamId: 100, awayMinutes: 12,
      mates: [
        { puuid: 'puuid:MIDKING', teamId: 200, champ: '아지르' },
        { puuid: 'puuid:Hide on bush', teamId: 100, champ: '야스오', gameName: 'Hide on bush', tagLine: 'KR1' }
      ]
    },
    { id: 'KR_1', puuid: 'puuid:어리고싶다', champ: '카밀' }
  ];

  const radar = await call(solo, { url: '/api/solo?refresh=1' });
  const lgList = (radar.json && radar.json.liveGames) || [];
  check('radar → liveGames has doran', lgList.length === 2 && lgList.some(function (g) { return g.playerKey === 'doran'; }),
        lgList.map(function (g) { return g.playerKey + ':' + g.gameId; }).join(' '));
  const lg = lgList.filter(function (g) { return g.playerKey === 'doran'; })[0];
  check('radar → two teams of 5', !!lg && lg.teams.length === 2 && lg.teams.every(function (t) { return t.players.length === 5; }),
        lg && lg.teams.map(function (t) { return t.teamId + ':' + t.players.length; }).join(' '));
  check('radar → champion by id', !!lg && lg.me && lg.me.champion === 'Yasuo' && lg.me.spell2 === 'Teleport',
        lg && lg.me && (lg.me.champion + ' ' + lg.me.spell1 + '/' + lg.me.spell2));
  check('radar → queue key', !!lg && lg.queueKey === 'solo' && lg.queueId === 420, lg && lg.queueKey);
  check('radar → dk ally/enemy', !!lg && lg.dk.allies.length === 1 && lg.dk.allies[0].key === 'kanavi' &&
        lg.dk.enemies.length === 1 && lg.dk.enemies[0].key === 'showmaker',
        lg && JSON.stringify({ allies: lg.dk.allies.map(function (a) { return a.key; }), enemies: lg.dk.enemies.map(function (a) { return a.key; }) }));
  check('radar → pro detected', !!lg && lg.pros.length === 1 && lg.pros[0].slug === 'faker' && lg.pros[0].ally === true,
        lg && JSON.stringify(lg.pros));
  const tagTypes = (lg && lg.tags || []).map(function (t) { return t.type; }).sort().join(',');
  check('radar → tags duo/rival/with', tagTypes === 'duo,rival,with', tagTypes);
  const doranLive = radar.json.players.filter(function (p) { return p.key === 'doran'; })[0];
  check('radar → player liveGame summary', !!doranLive.liveGame && doranLive.liveGame.champion === 'Yasuo' &&
        doranLive.liveGame.queueKey === 'solo' && doranLive.inGame === true, doranLive && JSON.stringify(doranLive.liveGame));
  check('radar → raw spectator not leaked', !('liveRaw' in doranLive), Object.keys(doranLive).join(','));

  const muTags = (radar.json.matchups && radar.json.matchups.KR_100) || [];
  const muTypes = muTags.map(function (t) { return t.type; }).sort().join(',');
  check('matchup → rival + with/vs in one game', muTypes === 'rival,vs,with', muTypes);
  check('matchup → rival names', muTags.some(function (t) {
    return t.type === 'rival' && t.keys.indexOf('doran') > -1 && t.keys.indexOf('showmaker') > -1;
  }), JSON.stringify(muTags.filter(function (t) { return t.type === 'rival'; })));
  check('matchup → pro tag by exact riot id', muTags.some(function (t) {
    return t.type === 'with' && t.pro && t.pro.slug === 'faker';
  }), JSON.stringify(muTags));
  check('matchup → player tag', !!doranLive.tag && doranLive.tag.type === 'rival', doranLive.tag && doranLive.tag.type);
  check('matchup → pro index resolved', radar.json.proIndex && radar.json.proIndex.resolved >= 1,
        radar.json.proIndex && (radar.json.proIndex.resolved + '/' + radar.json.proIndex.total));

  /* 내전이 아닌 듀오(아군) 판정 */
  clearCachePrefix('dk:riot:ids:');
  riotState.matchIds['puuid:Black'] = [
    { id: 'KR_101', puuid: 'puuid:Black', champ: '자르반 4세', teamId: 100, win: false,
      mates: [{ puuid: 'puuid:어리고싶다', teamId: 100, champ: '카밀' }] }
  ];
  const duoRes = await call(solo, { url: '/api/solo?refresh=1' });
  const duoTags = (duoRes.json.matchups && duoRes.json.matchups.KR_101) || [];
  check('matchup → duo when same team', duoTags.length === 1 && duoTags[0].type === 'duo',
        JSON.stringify(duoTags.map(function (t) { return t.type; })));
  check('matchup → row uses own participant', duoRes.json.players.filter(function (p) {
    return p.key === 'kanavi';
  })[0].matches[0].kda === '8/2/9' && duoRes.json.players.filter(function (p) { return p.key === 'kanavi'; })[0].matches[0].champ === '자르반 4세',
        JSON.stringify(duoRes.json.players.filter(function (p) { return p.key === 'kanavi'; })[0].matches[0]));

  /* --- 4-2. 부계정 표시용 필드 (v3.27.0): acct · accounts · liveGames[].acct · matches[].acct --- */
  const acctSolo = await call(solo, { url: '/api/solo?refresh=1' });
  const acctPlayers = (acctSolo.json && acctSolo.json.players) || [];
  check('solo acct every player', acctPlayers.length === 5 && acctPlayers.every(function (p) {
    return p.acct && (p.acct.role === 'main' || p.acct.role === 'alt') && !!p.acct.riotId;
  }), JSON.stringify(acctPlayers.map(function (p) { return p.acct && p.acct.riotId; })));
  check('solo acct uses active account', acctPlayers.every(function (p) {
    return p.acct.riotId === p.riotId;
  }), JSON.stringify(acctPlayers.map(function (p) { return p.riotId + ' / ' + (p.acct && p.acct.riotId); })));
  check('solo smash is alt account', (function () {
    const sm = acctPlayers.filter(function (p) { return p.key === 'smash'; })[0];
    return !!sm && sm.acct.role === 'alt' && sm.acct.riotId === 'Smash#KR2';
  })(), JSON.stringify((acctPlayers.filter(function (p) { return p.key === 'smash'; })[0] || {}).acct));
  check('solo accounts list 24 in total', acctPlayers.reduce(function (n, p) { return n + ((p.accounts || []).length); }, 0) === 24,
    acctPlayers.map(function (p) { return p.key + ':' + (p.accounts || []).length; }).join(','));
  check('solo accounts have role·region·now', acctPlayers.every(function (p) {
    return (p.accounts || []).every(function (a) { return a.riotId && a.role && a.region && typeof a.now === 'boolean'; });
  }), JSON.stringify((acctPlayers[0] || {}).accounts));
  check('solo accounts exactly one now', acctPlayers.every(function (p) {
    return (p.accounts || []).filter(function (a) { return a.now; }).length === 1;
  }), null);
  check('solo accounts include overseas', acctPlayers.some(function (p) {
    return (p.accounts || []).some(function (a) { return a.region === 'NA' || a.region === 'EUW'; });
  }), null);
  check('solo matches carry acct', acctPlayers.every(function (p) {
    return (p.matches || []).every(function (m) { return m.acct && m.acct.riotId; });
  }), null);
  check('solo liveGames carry acct', (acctSolo.json.liveGames || []).every(function (g) { return g.acct && g.acct.riotId; }),
    JSON.stringify((acctSolo.json.liveGames || []).map(function (g) { return g.acct; })));

  /* --- 4-3. 멀티 계정 인게임 감지 (2026-12-06 · 2026-12-07 대표 계정 정정)
   * 대표 계정은 DK ShowMaker#KR1 이고 MIDKING#asd 가 추가 계정입니다.
   * 쇼메이커가 추가 계정(MIDKING#asd)으로 뛰고 있을 때 /api/solo 가 그 계정을 잡아
   * inGame·liveGames·acct·accounts(now/live)를 그 계정으로 내려주는지 확인합니다.
   * KR 계정(15개)만 확인하고, 확인한 Spectator 결과를 snapshot 이 다시 부르지 않는지도 셉니다. */
  riotState.games['puuid:MIDKING'] = {
    gameId: 99887766,
    gameStartTime: Date.now() - 5 * 60000,
    gameLength: 300,
    gameQueueConfigId: 420,
    gameMode: 'CLASSIC',
    participants: [
      { puuid: 'puuid:MIDKING', championId: 141, spell1Id: 4, spell2Id: 14, teamId: 100 },
      { puuid: 'puuid:filler-alt', championId: 64, spell1Id: 4, spell2Id: 11, teamId: 100 },
      { puuid: 'puuid:filler-alt2', championId: 103, spell1Id: 4, spell2Id: 12, teamId: 200 }
    ]
  };
  const soloLib = require('../api/_lib/players');
  const krAcctCount = soloLib.PLAYERS.reduce(function (n, p) {
    return n + (p.accounts || []).filter(function (a) { return (a.region || 'KR') === 'KR'; }).length;
  }, 0);
  check('멀티계정 → 5인 KR 계정 15개', krAcctCount === 15, krAcctCount);

  riotState.spectatorCalls = {};
  const multi = await call(solo, { url: '/api/solo?refresh=1' });
  const mp = (multi.json && multi.json.players) || [];
  const smk = mp.filter(function (p) { return p.key === 'showmaker'; })[0] || {};
  const smkLive = ((multi.json && multi.json.liveGames) || []).filter(function (g) { return g.playerKey === 'showmaker'; })[0];
  check('멀티계정 → 추가 계정 인게임 감지', smk.inGame === true && !!smkLive && smkLive.gameId === 99887766,
    JSON.stringify({ inGame: smk.inGame, live: smkLive && smkLive.gameId }));
  check('멀티계정 → p.acct = 실제 게임 중 계정', smk.acct && smk.acct.riotId === 'MIDKING#asd' && smk.acct.role === 'alt',
    JSON.stringify(smk.acct));
  check('멀티계정 → liveGames[].acct = 실제 게임 중 계정', !!smkLive && smkLive.acct.riotId === 'MIDKING#asd' && smkLive.queueKey === 'solo',
    JSON.stringify(smkLive && smkLive.acct));
  check('멀티계정 → p.liveGame 은 그 계정의 인게임', !!smk.liveGame && smk.liveGame.gameId === 99887766 && smk.liveGame.championId === 141,
    JSON.stringify(smk.liveGame));
  check('멀티계정 → 계정 목록 now·live = 그 계정 하나', (function () {
    const list = smk.accounts || [];
    const main = list.filter(function (a) { return a.riotId === 'DK ShowMaker#KR1'; })[0] || {};
    const alt = list.filter(function (a) { return a.riotId === 'MIDKING#asd'; })[0] || {};
    return alt.now === true && alt.live === true && main.now === false && main.live === false &&
      list.filter(function (a) { return a.now; }).length === 1 && list.filter(function (a) { return a.live; }).length === 1;
  })(), JSON.stringify((smk.accounts || []).map(function (a) { return a.riotId + ':' + a.now + '/' + a.live; })));
  check('멀티계정 → 최근 전적 행 acct 는 PUUID 기준', (smk.matches || []).every(function (m) { return m.acct && m.acct.riotId; }),
    (smk.matches || []).length);
  check('멀티계정 → 인게임 아닌 선수는 active 그대로', (function () {
    const dl = mp.filter(function (p) { return p.key === 'delight'; })[0] || {};
    const dr = mp.filter(function (p) { return p.key === 'doran'; })[0] || {};
    return dl.acct && dl.acct.riotId === '죽각딜#KR02' && dl.inGame === false &&
      dr.acct && dr.acct.riotId === '어리고싶다#KR1' && dr.inGame === true;
  })(), JSON.stringify(mp.map(function (p) { return p.key + ':' + (p.acct && p.acct.riotId); })));
  check('멀티계정 → Spectator 는 KR 15계정 한 번씩', (function () {
    const calls = riotState.spectatorCalls || {};
    const krNames = [];
    soloLib.PLAYERS.forEach(function (p) {
      (p.accounts || []).forEach(function (a) {
        if ((a.region || 'KR') === 'KR') krNames.push(String(a.riotId).split('#')[0]);
      });
    });
    /* 가짜 Riot 의 PUUID 는 'puuid:' + gameName 입니다. */
    const bad = krNames.filter(function (n) { return (calls['puuid:' + n] || 0) !== 1; });
    const overseas = Object.keys(calls).filter(function (puuid) { return /Lillie|buriburii|Sonny Hayes/.test(puuid); });
    return bad.length === 0 && overseas.length === 0 && Object.keys(calls).length === 15;
  })(), JSON.stringify(riotState.spectatorCalls));

  /* 부계정 인게임이 끝나면 다시 active 계정으로 돌아갑니다. */
  delete riotState.games['puuid:MIDKING'];
  const back = await call(solo, { url: '/api/solo?refresh=1' });
  const smkBack = ((back.json && back.json.players) || []).filter(function (p) { return p.key === 'showmaker'; })[0] || {};
  check('멀티계정 → 인게임 끝나면 대표 계정(DK ShowMaker#KR1) 복귀', smkBack.inGame === false && smkBack.acct.riotId === 'DK ShowMaker#KR1' &&
    (smkBack.accounts || []).filter(function (a) { return a.riotId === 'DK ShowMaker#KR1'; })[0].now === true,
    JSON.stringify({ inGame: smkBack.inGame, acct: smkBack.acct }));

  /* '더 보기'도 화면에 그린 계정과 같은 계정을 봅니다. */
  riotState.games['puuid:DK ShowMaker'] = { gameId: 99887767, gameStartTime: Date.now() - 3 * 60000, gameLength: 180, gameQueueConfigId: 420, gameMode: 'CLASSIC',
    participants: [{ puuid: 'puuid:DK ShowMaker', championId: 141, spell1Id: 4, spell2Id: 14, teamId: 100 }] };
  const moreAlt = await call(solo, { url: '/api/solo?player=showmaker&start=0&count=5' });
  check('멀티계정 → 더 보기는 계정 통합 목록', moreAlt.json && moreAlt.json.ok && Array.isArray(moreAlt.json.matches) &&
    moreAlt.json.matches.every(function (m) { return m.acct && m.acct.riotId; }),
    JSON.stringify((moreAlt.json && moreAlt.json.matches || []).map(function (m) { return m.matchId + ':' + m.acct.riotId; })));
  delete riotState.games['puuid:DK ShowMaker'];

  /* --- 4-3b. v3.40.0 KR 계정 전적 통합 (matchId 중복 제거 · PUUID 귀속 · 캐시 · 실패 격리) ---
   * 쇼메이커: MIDKING#asd(10.16 노틸러스) + DK ShowMaker#KR1(판테온·케일) + DWG KIA#KR1(아지르)
   *  - 같은 판(KR_D1)이 두 계정 목록에 잡혀도 PUUID 로 MIDKING#asd 에만 붙어야 합니다.
   *  - ts 내림차순 · 계정별 경기 수(count) · 판 상세 30일 캐시(두 번째 요청은 Riot 을 다시 부르지 않음). */
  clearCachePrefix('dk:riot:ids:');
  riotState.matchIds['puuid:MIDKING'] = [
    { id: 'KR_D1', puuid: 'puuid:MIDKING', champ: '노틸러스', kills: 2, deaths: 1, assists: 6, win: false, agoMinutes: 74880 }
  ];
  riotState.matchIds['puuid:DK ShowMaker'] = [
    { id: 'KR_D3', puuid: 'puuid:DK ShowMaker', champ: '케일', kills: 2, deaths: 2, assists: 1, win: false, agoMinutes: 60 },
    { id: 'KR_D2', puuid: 'puuid:DK ShowMaker', champ: '판테온', kills: 6, deaths: 7, assists: 5, win: false, agoMinutes: 120 },
    { id: 'KR_D1', puuid: 'puuid:MIDKING', champ: '노틸러스', kills: 2, deaths: 1, assists: 6, win: false, agoMinutes: 74880 }
  ];
  riotState.matchIds['puuid:DWG KIA'] = [
    { id: 'KR_D4', puuid: 'puuid:DWG KIA', champ: '아지르', kills: 7, deaths: 1, assists: 9, win: true, agoMinutes: 200 }
  ];
  riotState.matchIds['puuid:Black'] = [
    { id: 'KR_K1', puuid: 'puuid:Black', champ: '니달리', kills: 4, deaths: 0, assists: 11, win: true, agoMinutes: 30 },
    { id: 'KR_K2', puuid: 'puuid:Black', champ: '제이스', kills: 13, deaths: 2, assists: 3, win: true, agoMinutes: 90 }
  ];
  riotState.matchIds['puuid:vinaka'] = [
    { id: 'KR_K3', puuid: 'puuid:vinaka', champ: '카직스', kills: 5, deaths: 4, assists: 8, win: false, agoMinutes: 45 }
  ];
  riotState.fail = { 'puuid:vinaka': 429 };
  Object.keys(riotState.detailCalls).forEach(function (k) { delete riotState.detailCalls[k]; });
  const mergedSolo = await call(solo, { url: '/api/solo?refresh=1' });
  const msm = ((mergedSolo.json && mergedSolo.json.players) || []).filter(function (p) { return p.key === 'showmaker'; })[0] || {};
  const msIds = (msm.matches || []).map(function (m) { return m.matchId; });
  check('멀티계정 통합 → 쇼메이커 4판(중복 제거)', msIds.join(',') === 'KR_D3,KR_D2,KR_D4,KR_D1', msIds.join(','));
  check('멀티계정 통합 → ts 내림차순', (msm.matches || []).every(function (m, i, arr) { return i === 0 || arr[i - 1].ts >= m.ts; }),
    (msm.matches || []).map(function (m) { return m.d + ' ' + m.t; }).join(' | '));
  check('멀티계정 통합 → PUUID 귀속(중복 판은 MIDKING)', (msm.matches || []).filter(function (m) { return m.matchId === 'KR_D1'; })[0].acct.riotId === 'MIDKING#asd',
    JSON.stringify((msm.matches || []).filter(function (m) { return m.matchId === 'KR_D1'; })[0]));
  check('멀티계정 통합 → 계정별 경기 수 count', (function () {
    const c = {};
    (msm.accounts || []).forEach(function (a) { c[a.riotId] = a.count; });
    const sum = (msm.accounts || []).reduce(function (n, a) { return n + (a.count || 0); }, 0);
    return c['MIDKING#asd'] === 1 && c['DK ShowMaker#KR1'] === 2 && c['DWG KIA#KR1'] === 1 && c['Sonny Hayes#722'] === 0 &&
      sum === (msm.matches || []).length;
  })(), JSON.stringify((msm.accounts || []).map(function (a) { return a.riotId + ':' + a.count; })));
  check('멀티계정 통합 → mergedAccounts 는 KR 랭크만', (msm.mergedAccounts || []).length === 3 &&
    (msm.mergedAccounts || []).every(function (a) { return a.region === 'KR'; }),
    JSON.stringify(msm.mergedAccounts));
  check('멀티계정 통합 → 계정 하나 실패해도 나머지 표시', (function () {
    const kn = ((mergedSolo.json && mergedSolo.json.players) || []).filter(function (p) { return p.key === 'kanavi'; })[0] || {};
    const ids = (kn.matches || []).map(function (m) { return m.matchId; });
    const vinaka = (kn.accounts || []).filter(function (a) { return a.riotId === 'vinaka#KR1'; })[0] || {};
    return ids.indexOf('KR_K1') > -1 && ids.indexOf('KR_K2') > -1 && vinaka.count === 0;
  })(), JSON.stringify(((mergedSolo.json && mergedSolo.json.players) || []).filter(function (p) { return p.key === 'kanavi'; })[0] || {}));
  const detailCounts = Object.assign({}, riotState.detailCalls);
  await call(solo, { url: '/api/solo?refresh=1' });
  check('멀티계정 통합 → 판 상세는 캐시(두 번째 요청 Riot 0회)', (riotState.detailCalls['KR_D1'] || 0) === (detailCounts['KR_D1'] || 0) &&
    (riotState.detailCalls['KR_D2'] || 0) === (detailCounts['KR_D2'] || 0), JSON.stringify(riotState.detailCalls));
  riotState.fail = {};
  clearCachePrefix('dk:riot:ids:');

  /* --- 4-4. 타 팀 프로 표 — Gen.G 샤벨(Sharvel#1102) --- */
  const prosLib = require('../api/_lib/pros');
  const sharvel = prosLib.PROS.filter(function (p) { return p.riotId === 'Sharvel#1102'; })[0];
  check('pros → 샤벨 GEN 정글 등록', !!sharvel && sharvel.nameKo === '샤벨' && sharvel.team === 'GEN' && sharvel.role === 'JUNGLE',
    JSON.stringify(sharvel));
  check('pros → 샤벨 Riot ID 정확 일치로 잡힘', (function () {
    const hit = prosLib.proForRiotId('Sharvel', '1102');
    return !!hit && hit.slug === 'sharvel' && !prosLib.proForRiotId('Sharvel', '1103');
  })(), JSON.stringify(prosLib.proForRiotId('Sharvel', '1102')));

  /* --- 4-4b. v3.39.0 — LCK 1군 + CL 계정 표 (2026-12-06 조사) --- */
  const bySlug = {};
  prosLib.PROS.forEach(function (p) { bySlug[p.slug] = p; });
  check('pros → 2027 1군 24명 추가(클라우드·데프트·스카웃 등)',
    ['cloud', 'deft', 'scout', 'viper', 'career', 'calix', 'quantum', 'haetae'].every(function (s) { return !!bySlug[s]; }) &&
      bySlug.cloud.riotId === 'GEN 구름#KR3' && bySlug.deft.team === 'NS' && bySlug.scout.team === 'KRX',
    prosLib.PROS.length);
  check('pros → 듀로 team KRX 로 수정(v3.67.23 구단 표기 변경)', bySlug.duro && bySlug.duro.team === 'KRX', bySlug.duro && bySlug.duro.team);
  check('pros → 주력 부계정 5개 등록',
    ['gumayusi2', 'bdd2', 'perfect2', 'zeka2', 'viper2'].every(function (s) { return !!bySlug[s]; }) &&
      bySlug.gumayusi2.riotId === 'thsorre#2830' && bySlug.viper2.riotId === 'Bot01#KR1',
    prosLib.PROS.filter(function (p) { return /2$/.test(p.slug); }).map(function (p) { return p.riotId; }).join(','));
  check('pros → LCK CL 42계정 등록(v3.67.22 — 2027 CL 22개 추가)',
    ['lazyfeel', 'juhan', 'berr', 'nonnein', 'flip', 'hwichan', 'ophelia', 'crow', 'guardian', 'pyeonsik', 'loki',
      'rahel', 'bible', 'jaehyuk', 'solid', 'aether', 'solbon', 'cypher', 'akaje', 'soft', 'carim', 'jinbeom', 'luon',
      'idea', 'ivory', 'lucy', 'pollu', 'kemish', 'jackal', 'way', 'hailstone', 'panther', 'dooly']
      .every(function (s) { return !!bySlug[s]; }) && bySlug.lazyfeel.riotId === 'LazyFeel#KR7' &&
      prosLib.PROS.filter(function (p) { return / CL$/.test(p.team); }).length === 42,
    prosLib.PROS.length);
  /* v3.40.0 — 2군은 2군 팀명(… CL)과 한글 이름으로 (수아 님 2026-12-07)
   * v3.67.22 — '주누'(REDYE#2008)는 실제 소유자 '플립'(DNS Flip#2008)으로 정정, 2027 CL 22명 추가.
   * v3.67.23 — 구단 표기가 KRX 로 바뀌어 2군 표기도 'KRX CL' 로 통일. */
  const clRows = [
    ['rahel', 'DK CL', '라헬'], ['bible', 'DK CL', '바이블'], ['jaehyuk', 'DK CL', '재혁'], ['solid', 'DK CL', '솔리드'],
    ['crow', 'T1 CL', '크로우'], ['painter', 'T1 CL', '페인터'], ['eclipse', 'T1 CL', '이클립스'], ['guardian', 'T1 CL', '가디언'],
    ['aether', 'T1 CL', '에테르'], ['solbon', 'T1 CL', '솔본'], ['cypher', 'T1 CL', '사이퍼'],
    ['lazyfeel', 'KRX CL', '레이지필'], ['juhan', 'KRX CL', '주한'], ['alive', 'KRX CL', '얼라이브'], ['minous', 'KRX CL', '미노스'],
    ['akaje', 'KRX CL', '아카제'],
    ['flip', 'DNS CL', '플립'], ['soft', 'DNS CL', '소프트'], ['carim', 'DNS CL', '카림'], ['jinbeom', 'DNS CL', '진범'],
    ['luon', 'DNS CL', '루온'],
    ['nonnein', 'BRO CL', '논네인'], ['pullbae', 'BRO CL', '풀배'], ['idea', 'BRO CL', '아이디어'],
    ['berr', 'BNK CL', '베르'], ['lancer', 'BNK CL', '랜서'], ['ivory', 'BNK CL', '아이보리'],
    ['lucy', 'NS CL', '루시'], ['pollu', 'NS CL', '폴루'], ['kemish', 'NS CL', '케미시'],
    ['pyeonsik', 'HLE CL', '편식'], ['loki', 'HLE CL', '로키'], ['jackal', 'HLE CL', '재칼'], ['way', 'HLE CL', '웨이'],
    ['hailstone', 'HLE CL', '헤일스톤'], ['panther', 'HLE CL', '팬서'],
    ['hwichan', 'KT CL', '휘찬'], ['youngjae', 'KT CL', '영재'], ['fenrir', 'KT CL', '펜리르'],
    ['ophelia', 'GEN CL', '오펠리아'], ['toye', 'GEN CL', '토예'], ['dooly', 'GEN CL', '둘리']
  ];
  check('pros → CL 42명 팀명 … CL · 1군 팀명과 구분', clRows.length === 42 && clRows.every(function (r) {
    return bySlug[r[0]] && bySlug[r[0]].team === r[1] && / CL$/.test(bySlug[r[0]].team);
  }), clRows.map(function (r) { return r[0] + ':' + (bySlug[r[0]] && bySlug[r[0]].team); }).join(','));
  check('pros → CL 42명 한글 이름', clRows.every(function (r) {
    return bySlug[r[0]] && bySlug[r[0]].nameKo === r[2];
  }), clRows.map(function (r) { return r[0] + ':' + (bySlug[r[0]] && bySlug[r[0]].nameKo); }).join(','));
  check('pros → 샤벨은 1군 GEN 유지(2027 주전 정글 · 2군 아님)', bySlug.sharvel && bySlug.sharvel.team === 'GEN',
    bySlug.sharvel && bySlug.sharvel.team);
  check('pros → 1군 팀은 … CL 이 아님', prosLib.PROS.filter(function (p) {
    return !/ CL$/.test(p.team) && ['KRX', 'T1', 'GEN', 'HLE', 'KT', 'BNK', 'BRO', 'DNS'].indexOf(p.team) > -1;
  }).every(function (p) { return !/^(KRX|T1|GEN|HLE|KT|BNK|BRO|DNS) CL$/.test(p.team); }), null);

  check('pros → 2026-12-17 점검 반영(죽은 ID 4개 교체 · 빈첸조 추가 · 코치 구분 · 노아는 미확인이라 제외)',
    bySlug.duro.riotId === 'KRX DURO#0204' && bySlug.pyosik.riotId === 'Pyosik#KR3' &&
      bySlug.haetae.riotId === 'KRX 해태#KR02' && bySlug.zeus.riotId === 'Zeus#IlI' &&
      bySlug.vincenzo.team === 'BNK' && bySlug.vincenzo.role === 'JUNGLE' &&
      bySlug.life.team === 'HLE 코치' && bySlug.life.role === 'COACH' &&
      bySlug.lucid2.riotId === 'KRX Lucid#0128' && bySlug.lucid.riotId === '너무재미있겠다#KR1' &&
      !bySlug.junu && !bySlug.noah && !prosLib.proForRiotId('NS Pyosik', 'KR2') &&
      !prosLib.proForRiotId('Duro', 'Gen') && !prosLib.proForRiotId('노 아', 'ark'),
    prosLib.PROS.map(function (p) { return p.slug; }).filter(function (s) { return /pyosik|vincenzo|noah|junu/.test(s); }).join(','));
  check('pros → Riot ID 중복 없음', (function () {
    const seen = {};
    for (let i = 0; i < prosLib.PROS.length; i++) {
      const k = String(prosLib.PROS[i].riotId).replace(/\s+/g, ' ').trim().toLowerCase();
      if (seen[k]) return false;
      seen[k] = 1;
    }
    return true;
  })(), prosLib.PROS.length + ' rows');

  /* --- 5. 구독 --- */
  const subscribe = require('../api/subscribe');
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const p256dh = ecdh.getPublicKey().toString('base64url');
  const auth = crypto.randomBytes(16).toString('base64url');
  const endpoint = 'https://fcm.googleapis.com/wp/smoke-test-endpoint';
  const subBody = {
    subscription: { endpoint: endpoint, keys: { p256dh: p256dh, auth: auth } },
    prefs: { solo: ['doran', 'bogus'], official: true, live: true },
    ua: 'smoke'
  };
  const sub1 = await call(subscribe, { method: 'POST', url: '/api/subscribe', body: subBody });
  check('subscribe 200', sub1.status === 200 && sub1.json.ok === true, sub1.status + ' ' + (sub1.json && sub1.json.error));
  check('subscribe filters unknown player', sub1.json && JSON.stringify(sub1.json.prefs.solo) === '["doran"]', sub1.json && JSON.stringify(sub1.json.prefs));
  check('subscribe durable', sub1.json && sub1.json.durable === true, sub1.json && sub1.json.durable);
  check('subscribe stored in redis', kv.has('dk:subs'), Array.from(kv.keys()).join(','));
  const sub2 = await call(subscribe, { method: 'POST', url: '/api/subscribe', body: subBody });
  check('subscribe idempotent', sub2.json && sub2.json.created === false && sub2.json.total === 1, sub2.json && sub2.json.total);
  const got = await call(subscribe, { url: '/api/subscribe?endpoint=' + encodeURIComponent(endpoint) });
  check('subscribe GET registered', got.json && got.json.registered === true, got.json && got.json.registered);
  /* v3.67.3 — 앱이 앱을 열 때 하는 자동 점검: status(registered·missing·gone) 로 답합니다. */
  check('subscribe GET status=registered', got.json && got.json.status === 'registered' && got.json.gone === false,
    got.json && (got.json.status + '/' + got.json.gone));
  const looseEp = 'https://fcm.googleapis.com/wp/smoke-never-registered';
  const loose = await call(subscribe, { url: '/api/subscribe?endpoint=' + encodeURIComponent(looseEp) });
  check('subscribe GET status=missing (서버 목록에 없는 기기)',
    loose.json && loose.json.ok === true && loose.json.registered === false && loose.json.status === 'missing',
    loose.json && loose.json.status);
  {
    const pushLib0 = require('../api/_lib/push');
    await pushLib0.markGone(pushLib0.subId(looseEp));
    const dead = await call(subscribe, { url: '/api/subscribe?endpoint=' + encodeURIComponent(looseEp) });
    check('subscribe GET status=gone (만료 410 표시된 구독)',
      dead.json && dead.json.ok === true && dead.json.status === 'gone' && dead.json.gone === true,
      dead.json && dead.json.status);
    const okRow = await call(subscribe, { url: '/api/subscribe?endpoint=' + encodeURIComponent(endpoint) });
    check('subscribe GET 상태는 다른 기기 판정에 영향 없음', okRow.json && okRow.json.status === 'registered', okRow.json && okRow.json.status);
  }
  const noEp = await call(subscribe, { url: '/api/subscribe' });
  check('subscribe GET endpoint 없으면 400', noEp.status === 400, noEp.status);
  const badSub = await call(subscribe, { method: 'POST', url: '/api/subscribe', body: { subscription: { endpoint: 'http://insecure/x', keys: { p256dh: 'a', auth: 'b' } } } });
  check('subscribe rejects http endpoint', badSub.status === 400, badSub.status);

  /* --- 5-1. v3.61.0 SW 구독 갱신(pushsubscriptionchange) — 옛 endpoint 로 알림 설정·언어 이어받기 --- */
  {
    const pushLib = require('../api/_lib/push');
    const oldEp = 'https://fcm.googleapis.com/wp/sw-renew-old';
    const newEp = 'https://fcm.googleapis.com/wp/sw-renew-new';
    const oldPost = await call(subscribe, { method: 'POST', url: '/api/subscribe', body: {
      subscription: { endpoint: oldEp, keys: { p256dh: p256dh, auth: auth } },
      prefs: { solo: ['showmaker'], official: false, live: true, notice: false, spoilerBlock: true },
      lang: 'th', ua: 'old-ua'
    } });
    check('sw renew: 옛 구독 저장', oldPost.json && oldPost.json.ok === true, oldPost.status);
    const renewed = await call(subscribe, { method: 'POST', url: '/api/subscribe', body: {
      subscription: { endpoint: newEp, keys: { p256dh: p256dh, auth: auth } },
      oldEndpoint: oldEp, ua: 'sw-ua', renew: true
    } });
    check('sw renew: prefs 물려받기(선수·공식·스포일러)',
      renewed.json && JSON.stringify(renewed.json.prefs.solo) === '["showmaker"]' &&
      renewed.json.prefs.official === false && renewed.json.prefs.notice === false && renewed.json.prefs.spoilerBlock === true,
      renewed.json && JSON.stringify(renewed.json.prefs));
    check('sw renew: 언어 물려받기', renewed.json && renewed.json.lang === 'th', renewed.json && renewed.json.lang);
    const stillOld = await call(subscribe, { url: '/api/subscribe?endpoint=' + encodeURIComponent(oldEp) });
    check('sw renew: 만료 아닌 옛 행은 남겨 둠', stillOld.json && stillOld.json.registered === true,
      stillOld.json && stillOld.json.registered);
    /* 만료(410) 표시가 있는 옛 구독이면 새 구독으로 옮기고 옛 행은 정리 */
    const goneEp = 'https://fcm.googleapis.com/wp/sw-renew-gone';
    await call(subscribe, { method: 'POST', url: '/api/subscribe', body: {
      subscription: { endpoint: goneEp, keys: { p256dh: p256dh, auth: auth } },
      prefs: { solo: ['delight'] }, ua: 'gone-ua'
    } });
    await pushLib.markGone(pushLib.subId(goneEp));
    const moved = await call(subscribe, { method: 'POST', url: '/api/subscribe', body: {
      subscription: { endpoint: 'https://fcm.googleapis.com/wp/sw-renew-moved', keys: { p256dh: p256dh, auth: auth } },
      oldEndpoint: goneEp, renew: true
    } });
    const goneRow = await call(subscribe, { url: '/api/subscribe?endpoint=' + encodeURIComponent(goneEp) });
    check('sw renew: 만료된 옛 행은 정리 + 설정 이동',
      moved.json && JSON.stringify(moved.json.prefs.solo) === '["delight"]' &&
      goneRow.json && goneRow.json.registered === false,
      (moved.json && JSON.stringify(moved.json.prefs)) + ' / old=' + (goneRow.json && goneRow.json.registered));
    /* 뒤따르는 발송 테스트가 구독 수를 세므로, 이 블록에서 만든 기기는 지웁니다. */
    const clean = [oldEp, newEp, 'https://fcm.googleapis.com/wp/sw-renew-moved'];
    for (const ep of clean) {
      await call(subscribe, { method: 'DELETE', url: '/api/subscribe', body: { endpoint: ep } });
    }
    const left = await call(subscribe, { url: '/api/subscribe?endpoint=' + encodeURIComponent(endpoint) });
    check('sw renew: 검증 뒤 구독 수 원복', left.json && left.json.registered === true && left.json.total === 1, left.json && left.json.total);
  }

  /* --- 6. 점검: 기준선 → 새 경기 감지 --- */
  const checkFn = require('../api/check');
  const unauthorized = await call(checkFn, { url: '/api/check' });
  check('check requires secret', unauthorized.status === 401, unauthorized.status);
  const auth401 = await call(checkFn, { url: '/api/check', headers: { authorization: 'Bearer wrong' } });
  check('check rejects wrong secret', auth401.status === 401, auth401.status);

  /* --- 6-1. 라이브 방송 상태 (/api/live) — 가짜 SOOP·CHZZK --- */
  const liveFn = require('../api/live');
  const liveOff = await call(liveFn, { url: '/api/live?refresh=1' });
  check('live all offline', liveOff.json && liveOff.json.ok === true && liveOff.json.liveCount === 0,
        liveOff.json && JSON.stringify(liveOff.json.liveCount));
  check('live shows every player', liveOff.json && Object.keys(liveOff.json.players).length === 5,
        liveOff.json && Object.keys(liveOff.json.players).join(','));

  streamState.soop['choi15778'] = { title: '솔랭 가즈아', viewers: 3120, startedAt: '2026-11-27 14:02:11' };
  streamState.chzzk['e351edbd85f1ebf4eb975c21179a4c43'] = { title: 'HLE Kanavi', viewers: 880, openAt: '2026-11-27T14:20:00+09:00' };
  const liveOn = await call(liveFn, { url: '/api/live?refresh=1' });
  const lvDoran = liveOn.json && liveOn.json.players.doran;
  const lvKanavi = liveOn.json && liveOn.json.players.kanavi;
  check('live soop parsed', !!lvDoran && lvDoran.live === true && lvDoran.platform === 'soop' && lvDoran.title === '솔랭 가즈아' && lvDoran.viewers === 3120,
        lvDoran && JSON.stringify(lvDoran));
  check('live soop start time KST', !!lvDoran && lvDoran.startedAt === '2026-11-27T05:02:11.000Z', lvDoran && lvDoran.startedAt);
  check('live soop url', !!lvDoran && lvDoran.url === 'https://ch.sooplive.co.kr/choi15778', lvDoran && lvDoran.url);
  check('live soop thumb normalized', !!lvDoran && lvDoran.thumb === 'https://thumbs.sooplive.co.kr/choi15778/broad.jpg', lvDoran && lvDoran.thumb);
  check('live soop category', !!lvDoran && lvDoran.category === '리그 오브 레전드', lvDoran && lvDoran.category);
  /* v3.67.51 — 멀티뷰 탭 SOOP 공식 임베드용 방송 번호 */
  check('live soop broadNo', !!lvDoran && lvDoran.broadNo === 1 && lvDoran.station === 'choi15778', lvDoran && JSON.stringify({ broadNo: lvDoran.broadNo, station: lvDoran.station }));
  check('live chzzk has no broadNo', !!lvKanavi && !('broadNo' in lvKanavi), lvKanavi && JSON.stringify(lvKanavi));
  check('live chzzk parsed', !!lvKanavi && lvKanavi.live === true && lvKanavi.platform === 'chzzk' && lvKanavi.viewers === 880,
        lvKanavi && JSON.stringify(lvKanavi));
  check('live chzzk thumb template resolved', !!lvKanavi && /\/480_\d+\.jpg/.test(lvKanavi.thumb || ''), lvKanavi && lvKanavi.thumb);
  check('live chzzk category', !!lvKanavi && lvKanavi.category === '리그 오브 레전드', lvKanavi && lvKanavi.category);
  check('live count', liveOn.json && liveOn.json.liveCount === 2, liveOn.json && liveOn.json.liveCount);
  check('live cache hit', (await call(liveFn, { url: '/api/live' })).json.servedFrom === 'cache', null);
  check('live offline player stays off', liveOn.json && liveOn.json.players.smash.live === false, null);
  check('live offline player has no thumb', liveOn.json && !('thumb' in liveOn.json.players.smash), liveOn.json && liveOn.json.players.smash.thumb);
  /* 방송 정보가 일부만 와도(썸네일·카테고리 없음) 안전하게 생략하는지 */
  streamState.soop['choi15778'] = { title: '썸네일 없는 방송', viewers: 12, startedAt: '2026-11-27 14:02:11', thumb: null, category: null };
  const liveBare = await call(liveFn, { url: '/api/live?refresh=1' });
  const lvBare = liveBare.json && liveBare.json.players.doran;
  check('live missing thumb omitted', !!lvBare && lvBare.live === true && !('thumb' in lvBare) && !('category' in lvBare),
        lvBare && JSON.stringify({ thumb: lvBare.thumb, category: lvBare.category }));
  streamState.soop['choi15778'] = { title: '솔랭 가즈아', viewers: 3120, startedAt: '2026-11-27 14:02:11' };
  await call(liveFn, { url: '/api/live?refresh=1' });

  const run1 = await call(checkFn, { url: '/api/check?dry=1&token=smoke-secret' });
  check('check run1 200', run1.status === 200 && run1.json.ok === true, run1.status);
  check('check run1 live baseline', run1.json.live && run1.json.live.liveCount === 2 && run1.json.live.pushes.length === 0,
        run1.json.live && JSON.stringify(run1.json.live.players.map(function (p) { return p.key + ':' + p.live; })));
  check('check run1 official baseline', run1.json.official.status === 'no_upcoming' || run1.json.official.status === 'scheduled', run1.json.official.status);
  /* v3.27.0 — 계정(Riot ID) 단위 점검: 첫 회차에는 어떤 계정도 알림을 보내지 않습니다(baseline/empty).
   * A 5계정 + B·C 라운드로빈이 한 회차에 확인됩니다. */
  check('check run1 solo account plan', run1.json.solo.accounts >= 5, run1.json.solo.accounts);
  check('check run1 solo baseline', run1.json.solo.pushes.length === 0 &&
        run1.json.solo.players.every(function (p) { return p.status !== 'ok' || !p.isNew; }),
        JSON.stringify(run1.json.solo.players.map(function (p) { return p.riotId + ':' + p.status; })));
  check('check run1 solo has all active accounts', ['어리고싶다#KR1', 'Black#294', 'DK ShowMaker#KR1', 'Smash#KR2', '죽각딜#KR02']
        .every(function (id) { return run1.json.solo.players.some(function (p) { return p.riotId === id; }); }),
        run1.json.solo.players.map(function (p) { return p.riotId; }).join(','));
  check('check run1 no push', run1.json.pushed === 0, run1.json.pushed);
  check('check state saved', kv.has('dk:state'), null);

  /* 새 랭크 게임 + 새 라이브(딜라이트 CHZZK) + 도란 방송 종료 */
  riotState.matchIds['puuid:어리고싶다'].unshift({ id: 'KR_9', puuid: 'puuid:어리고싶다', champ: '레넥톤', champId: 58, kills: 5, deaths: 9, assists: 0, win: false, agoMinutes: 2 });
  delete streamState.soop['choi15778'];
  streamState.chzzk['59dd654778e3d0b64f3ed06baece805d'] = { title: 'DK Delight', viewers: 540, openAt: '2026-11-27T16:05:00+09:00' };
  withFixture('next');
  /* 1분 주기 점검에서 공식 일정·방송 공지는 2분·5분 간격으로 제한되므로,
   * 바로 다음 점검에서 새 일정을 받으려면 테스트는 ?fresh=1 로 제한을 무시합니다. */
  const run2 = await call(checkFn, { url: '/api/check?token=smoke-secret&fresh=1' });
  check('check run2 sees new match', run2.json.solo.players.filter(function (p) { return p.isNew; }).length === 1, JSON.stringify(run2.json.solo.players.map(function (p) { return p.key + ':' + p.isNew; })));
  const soloPush = run2.json.solo.pushes[0];
  check('check run2 solo push title (결과·KDA)',
        !!soloPush && soloPush.preview.title === '🏁 도란 · 레넥톤 패배! (5/9/0)', soloPush && soloPush.preview.title);
  check('check run2 solo push body (모드·포지션·시간)',
        !!soloPush && /솔로랭크/.test(soloPush.preview.body) && /탑/.test(soloPush.preview.body), soloPush && soloPush.preview.body);
  check('check run2 solo push icon (챔피언 썸네일)',
        !!soloPush && soloPush.preview.icon === 'https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/Renekton.png',
        soloPush && soloPush.preview.icon);
  check('check run2 solo push image (16:9 스플래시)',
        !!soloPush && soloPush.preview.image === 'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Renekton_0.jpg',
        soloPush && soloPush.preview.image);
  check('check run2 solo push target 1', !!soloPush && soloPush.targets === 1, soloPush && soloPush.targets);
  const livePush = (run2.json.live.pushes || [])[0];
  check('check run2 live push', !!livePush && livePush.player === 'delight' && livePush.targets === 1,
        livePush && JSON.stringify({ player: livePush.player, targets: livePush.targets }));
  check('check run2 live push title', !!livePush && /딜라이트/.test(livePush.preview.title) && /CHZZK/.test(livePush.preview.title),
        livePush && livePush.preview.title);
  check('check run2 live push url', !!livePush && /chzzk\.naver\.com\/59dd/.test(livePush.preview.url || ''),
        livePush && livePush.preview.url);
  check('check run2 live push body', !!livePush && /DK Delight/.test(livePush.preview.body), livePush && livePush.preview.body);
  const offPush = run2.json.official.pushes.filter(function (p) { return p.event === 'new_match'; })[0];
  check('check run2 official new schedule push', !!offPush && /12\. 3\./.test(offPush.preview.body), offPush && offPush.preview.body);
  check('check run2 official push target 1', !!offPush && offPush.targets === 1, offPush && offPush.targets);
  global.fetch = realFetch;

  const run3 = await call(checkFn, { url: '/api/check?token=smoke-secret' });
  check('check run3 no duplicate push', run3.json.pushed === 0, run3.json.pushed);
  check('check run3 live quiet', run3.json.live && run3.json.live.liveCount === 2 && run3.json.live.pushes.length === 0,
        run3.json.live && JSON.stringify(run3.json.live.players.map(function (p) { return p.key + ':' + p.live; })));
  /* 1분 주기 부하 보호: 바로 다음 점검에서는 공식 일정·방송 공지를 건너뜁니다(?fresh=1 로 무시). */
  check('check run3 throttles official', run3.json.official && run3.json.official.status === 'throttled', run3.json.official && run3.json.official.status);
  check('check run3 throttles notices', run3.json.notices && run3.json.notices.status === 'throttled', run3.json.notices && run3.json.notices.status);
  /* ?only=a,b 콤마 선택 */
  const commaOnly = await call(checkFn, { url: '/api/check?only=solo,ingame&dry=1&token=smoke-secret' });
  check('check only accepts comma list', commaOnly.json.solo.status !== 'skipped' && commaOnly.json.ingame.status !== 'skipped' &&
        commaOnly.json.official.status === 'skipped' && commaOnly.json.live.status === 'skipped' && commaOnly.json.notices.status === 'skipped',
        JSON.stringify({ solo: commaOnly.json.solo.status, ingame: commaOnly.json.ingame.status, official: commaOnly.json.official.status, live: commaOnly.json.live.status, notices: commaOnly.json.notices.status }));

  /* --- 6-1b. SOOP 방송국 공지: 초기 시딩은 알리지 않고, 새 공지부터 푸시 --- */
  streamState.notices['choi15778'] = [{ title_no: 202801017, title_name: 'T1 LoL 선수단 방송국 구독 안내', reg_date: '2026-07-29 17:22:54' }];
  streamState.notices['showmakerr'] = [{ title_no: 213476127, title_name: '방송공지', reg_date: '2026-11-24 17:10:11' }];
  streamState.notices['tlsrmawo'] = [{ title_no: 183948431, title_name: '[SOOP 구독 이어주기 관련 공지]', board_type: 104, reg_date: '2026-01-16 13:34:38' }];

  const noticeSeed = await call(checkFn, { url: '/api/check?only=notices&dry=1&token=smoke-secret' });
  check('check notices seed run 200', noticeSeed.status === 200 && noticeSeed.json.ok === true, noticeSeed.status);
  check('check notices seeded 3 stations', noticeSeed.json.notices && noticeSeed.json.notices.seeded === 3,
        noticeSeed.json.notices && noticeSeed.json.notices.seeded);
  check('check notices seed sends nothing', noticeSeed.json.notices && noticeSeed.json.notices.pushes.length === 0 && noticeSeed.json.pushed === 0,
        noticeSeed.json.notices && JSON.stringify(noticeSeed.json.notices.pushes));
  check('check notices state stored', kv.has('dk:state.notices'), Array.from(kv.keys()).join(','));
  const seedState = JSON.parse((kv.get('dk:state.notices') || {}).value || '{}');
  check('check notices state keeps title_no', !!seedState.players && seedState.players.showmaker && seedState.players.showmaker.titleNo === 213476127,
        seedState.players && seedState.players.showmaker && seedState.players.showmaker.titleNo);

  const noticeQuiet = await call(checkFn, { url: '/api/check?only=notices&token=smoke-secret' });
  check('check notices no push without new notice', noticeQuiet.json.notices.pushes.length === 0,
        JSON.stringify(noticeQuiet.json.notices.players));

  streamState.notices['showmakerr'].unshift({ title_no: 213808933, title_name: '11월 29일 방송공지', reg_date: '2026-11-28 15:08:31',
    /* 본문 발췌(줄바꿈 없음) — 12월 4일·12월 6일 방송 일정 파싱 확인용 */
    content: '12월 4일 (금) 05:00 토트넘 vs 풀럼 입중계12월 6일 (일) 밤 10시쯤에 켜서민폐를 안 끼치기 위한 sll 대비 재활 솔랭좀 하다가새벽 1시 반에 아스날 vs 토트넘...' });
  streamState.notices['choi15778'].unshift({ title_no: 202801099, title_name: '새 공지', reg_date: '2026-11-28 16:00:00' });
  const noticePush = await call(checkFn, { url: '/api/check?only=notices&token=smoke-secret' });
  const nPushes = noticePush.json.notices.pushes || [];
  check('check notices new push count 2', nPushes.length === 2, JSON.stringify(nPushes.map(function (p) { return p.player; })));
  const smPush = nPushes.filter(function (p) { return p.player === 'showmaker'; })[0];
  check('check notices push title', !!smPush && smPush.preview.title === '📢 쇼메이커 방송 공지: 11월 29일 방송공지',
        smPush && smPush.preview.title);
  check('check notices push url', !!smPush && smPush.preview.url === 'https://ch.sooplive.co.kr/showmakerr/post/213808933',
        smPush && smPush.preview.url);
  check('check notices push target 1', !!smPush && smPush.targets === 1, smPush && smPush.targets);
  check('check notices push kind', !!smPush && smPush.preview.kind === 'notice', smPush && smPush.preview.kind);
  const noticeAgain = await call(checkFn, { url: '/api/check?only=notices&token=smoke-secret' });
  check('check notices no duplicate', noticeAgain.json.notices.pushes.length === 0,
        JSON.stringify(noticeAgain.json.notices.players));

  /* --- 5-1b. v3.57.1 — 선수 본인의 '일반 게시판(board_type 103)' 글도 소식으로 ---
   *   실제 choi15778/home: 'SLL 투표 부탁드립니다~' board_type 103 · is_notice false · user_id choi15778 */
  streamState.notices['choi15778'].unshift({ title_no: 214782487, title_name: 'SLL 투표 부탁드립니다~',
    board_type: 103, is_notice: false, user_id: 'choi15778', reg_date: '2026-12-09 00:08:37',
    content: 'https://gamevote.sooplive.com/?idx=157' });
  const ownPost = await call(checkFn, { url: '/api/check?only=notices&token=smoke-secret' });
  const ownPush = (ownPost.json.notices.pushes || []).filter(function (p) { return p.player === 'doran'; })[0];
  check('check notices 본인 103 글도 알림', !!ownPush, JSON.stringify(ownPost.json.notices.pushes.map(function (p) { return p.player; })));
  check('check notices 본인 103 제목', !!ownPush && ownPush.preview.title === '📢 도란 방송 공지: SLL 투표 부탁드립니다~',
        ownPush && ownPush.preview.title);
  check('check notices 본인 103 url', !!ownPush && ownPush.preview.url === 'https://ch.sooplive.co.kr/choi15778/post/214782487',
        ownPush && ownPush.preview.url);

  /* 팬(다른 user_id) 글이 더 큰 title_no 로 올라와도 소식으로 잡히면 안 됩니다 */
  streamState.notices['choi15778'].unshift({ title_no: 214782999, title_name: '팬이 쓴 글입니다',
    board_type: 103, is_notice: false, user_id: 'fan1234', reg_date: '2026-12-09 00:30:00' });
  const fanQuiet = await call(checkFn, { url: '/api/check?only=notices&token=smoke-secret' });
  check('check notices 팬 글은 알림 없음', (fanQuiet.json.notices.pushes || []).length === 0,
        JSON.stringify(fanQuiet.json.notices.pushes.map(function (p) { return p.player; })));
  const fanState = JSON.parse((kv.get('dk:state.notices') || {}).value || '{}');
  check('check notices 팬 글은 상태도 안 바뀜',
        !!fanState.players && fanState.players.doran && fanState.players.doran.titleNo === 214782487,
        fanState.players && fanState.players.doran && fanState.players.doran.titleNo);

  /* 몇 달 전 본인 글(스매쉬 6월 출전 안내)이 뒤늦게 잡혀도 알림은 보내지 않고 저장만 따라잡기 */
  streamState.notices['tlsrmawo'].unshift({ title_no: 199293067, title_name: '2026 Cross Regional - LoL DAY2 DK Smash 출전 안내',
    board_type: 103, is_notice: false, user_id: 'tlsrmawo', reg_date: '2026-06-21 18:44:21' });
  const staleRun = await call(checkFn, { url: '/api/check?only=notices&token=smoke-secret' });
  const smStale = (staleRun.json.notices.players || []).filter(function (p) { return p.key === 'smash'; })[0];
  check('check notices 오래된 본인 글은 알림 없음', (staleRun.json.notices.pushes || []).length === 0,
        JSON.stringify(staleRun.json.notices.pushes.map(function (p) { return p.player; })));
  check('check notices 오래된 본인 글은 stale 표시', !!smStale && smStale.stale === true, smStale && JSON.stringify(smStale));
  const staleState = JSON.parse((kv.get('dk:state.notices') || {}).value || '{}');
  check('check notices 오래된 본인 글도 상태는 따라잡음',
        !!staleState.players && staleState.players.smash && staleState.players.smash.titleNo === 199293067,
        staleState.players && staleState.players.smash && staleState.players.smash.titleNo);

  const noticesFn = require('../api/notices');
  const noticesApi = await call(noticesFn, { url: '/api/notices' });
  check('notices api ok', noticesApi.status === 200 && noticesApi.json.ok === true, noticesApi.status);
  check('notices api lists three stations', noticesApi.json.notices && noticesApi.json.notices.length === 3,
        noticesApi.json.notices && noticesApi.json.notices.map(function (n) { return n.player; }).join(','));
  const smNotice = (noticesApi.json.notices || []).filter(function (n) { return n.player === 'showmaker'; })[0];
  check('notices api latest title', !!smNotice && smNotice.titleNo === 213808933 && smNotice.titleName === '11월 29일 방송공지',
        smNotice && JSON.stringify(smNotice));
  check('notices api url', !!smNotice && smNotice.url === 'https://ch.sooplive.co.kr/showmakerr/post/213808933', smNotice && smNotice.url);
  check('notices api no secret leak', assertNoSecrets(noticesApi.json));

  /* --- 5-2. 공지 본문에서 방송 예정 날짜 파싱 (2026-12-03 쇼메이커 "방송일정~~~~~") ---
   *   SOOP home API 의 content 는 발췌(약 100자·줄바꿈 없음) — 날짜 토큰 사이를 그날 내용으로 씁니다. */
  const { parseSchedules } = require('../api/_lib/soop-notice');
  const smSched = (smNotice && smNotice.schedules) || [];
  check('notices api carries body schedules', smSched.length === 2, JSON.stringify(smSched));
  check('notices api schedule 12/4 05:00', !!smSched[0] && smSched[0].date === '2026-12-04' && smSched[0].time === '05:00',
        JSON.stringify(smSched[0]));
  check('notices api schedule 12/4 summary', !!smSched[0] && /토트넘 vs 풀럼 입중계/.test(smSched[0].summary),
        smSched[0] && smSched[0].summary);
  check('notices api schedule 12/6 22:00', !!smSched[1] && smSched[1].date === '2026-12-06' && smSched[1].time === '22:00',
        JSON.stringify(smSched[1]));
  check('notices api schedule 12/6 summary keeps both games',
        !!smSched[1] && /아스날 vs 토트넘/.test(smSched[1].summary) && /솔랭/.test(smSched[1].summary),
        smSched[1] && smSched[1].summary);
  const postedNotScheduled = smSched.every(function (s) { return s.date !== '2026-11-28'; });
  check('notices api does not pin schedule to posted date', postedNotScheduled, JSON.stringify(smSched.map(function (s) { return s.date; })));

  /* 해 넘김 — 12월 공지의 1월 날짜는 다음 해 */
  const nySched = parseSchedules('1월 3일 (일) 밤 9시 방송합니다', '2026-12-20');
  check('parse schedules year boundary 2027-01-03', !!nySched[0] && nySched[0].date === '2027-01-03' && nySched[0].time === '21:00',
        JSON.stringify(nySched));
  /* 방송과 상관없는 날짜(구독·가격 안내)는 일정으로 잡지 않음 — 도란 구독 혜택 공지 */
  const priceSched = parseSchedules('※ 구독플러스 가격은 8월 13일 00시부터 9,500원으로 변경됩니다.구독자 Q&A 바로가기', '2026-07-29');
  check('parse schedules ignores subscription price date', priceSched.length === 0, JSON.stringify(priceSched));
  /* 내일/모레 같은 상대 날짜 */
  const relSched = parseSchedules('내일 오후 5시에 오겠습니다 FM27 죽어도 토트넘 합니다', '2026-11-24');
  check('parse schedules reads 내일', !!relSched[0] && relSched[0].date === '2026-11-25' && relSched[0].time === '17:00',
        JSON.stringify(relSched));
  /* 날짜가 없는 일반 공지는 빈 배열 — 앱은 제목·작성일 기준 그대로 */
  const noneSched = parseSchedules('안녕하세요, T1 입니다. 스트리밍 일정 안내 드립니다.', '2026-02-06');
  check('parse schedules empty without date', noneSched.length === 0, JSON.stringify(noneSched));

  /* --- 5-2b. v3.67.2 — '월' 없이 '15일' 만 적은 날짜 (2026-12-14 쇼메이커 215282703 '이번 주 방송 공지')
   *   실제 SOOP home 응답 content 그대로: 15일 · 17일 · 18일에는 · 20일 */
  const dayOnlyText = '15일 새벽 05:00 헐시티 vs 토트넘 입중계그리고 17일 저녁~밤에 SLL 스크림방송 할 것 같고' +
    '18일에는 SLL 대회합니당 ~~~20일 새벽 2:30 토트넘 vs 리버풀 입...';
  const dayOnly = parseSchedules(dayOnlyText, '2026-12-14');
  check('parse schedules day-only four dates', dayOnly.length === 4 &&
        dayOnly.map(function (s) { return s.date; }).join(',') === '2026-12-15,2026-12-17,2026-12-18,2026-12-20',
        JSON.stringify(dayOnly));
  check('parse schedules day-only 15일 05:00', !!dayOnly[0] && dayOnly[0].time === '05:00' && /헐시티 vs 토트넘/.test(dayOnly[0].summary),
        JSON.stringify(dayOnly[0]));
  check('parse schedules day-only 17일 저녁~밤', !!dayOnly[1] && dayOnly[1].time === null && /스크림방송/.test(dayOnly[1].summary),
        JSON.stringify(dayOnly[1]));
  check('parse schedules day-only 18일 대회', !!dayOnly[2] && /SLL 대회/.test(dayOnly[2].summary),
        JSON.stringify(dayOnly[2]));
  check('parse schedules day-only 20일 02:30', !!dayOnly[3] && dayOnly[3].time === '02:30' && /리버풀/.test(dayOnly[3].summary),
        JSON.stringify(dayOnly[3]));
  /* 기간·빈도는 일정이 아님 — 3일 동안 · 7일간 · 1일 1회 · 2일 연속 */
  ['3일 동안 방송 쉼', '7일간 방송 없어요', '1일 1회 방송합니다', '2일 연속 방송!'].forEach(function (t) {
    check('parse schedules skips duration "' + t + '"', parseSchedules(t, '2026-12-01').length === 0, JSON.stringify(parseSchedules(t, '2026-12-01')));
  });
  /* 달 경계 — 12월 29일 글의 '2일' 은 1월 2일, 요일이 있으면 그 요일에 맞춤 */
  const rollSched = parseSchedules('2일 저녁 8시 방송합니다', '2026-12-29');
  check('parse schedules day-only rolls to next year', !!rollSched[0] && rollSched[0].date === '2027-01-02' && rollSched[0].time === '20:00',
        JSON.stringify(rollSched));
  const wdSched = parseSchedules('15일 (화) 밤 10시 방송', '2026-12-14');
  check('parse schedules day-only weekday stays in month', !!wdSched[0] && wdSched[0].date === '2026-12-15' && wdSched[0].time === '22:00',
        JSON.stringify(wdSched));
  /* '월' 표기 날짜가 우선 — 12월 4일 / 12.4 가 day-only 로 중복 매칭되지 않음 */
  const mixedSched = parseSchedules('12월 4일 (금) 05:00 토트넘 vs 풀럼 입중계', '2026-11-28');
  check('parse schedules month form is not double counted', mixedSched.length === 1 && mixedSched[0].date === '2026-12-04',
        JSON.stringify(mixedSched));

  /* --- 6-2. 인게임 알림: 같은 게임은 한 번만, 새 게임이면 다시 --- */
  check('check ingame counts baseline game', run3.json.ingame && run3.json.ingame.inGameCount === 2,
        run3.json.ingame && JSON.stringify(run3.json.ingame.players.map(function (p) { return p.key + ':' + p.inGame; })));
  const igQuiet = await call(checkFn, { url: '/api/check?only=ingame&token=smoke-secret&dry=1' });
  check('check ingame no duplicate', igQuiet.json.ingame.pushes.length === 0, JSON.stringify(igQuiet.json.ingame.pushes));

  riotState.games['puuid:어리고싶다'] = Object.assign({}, riotState.games['puuid:어리고싶다'], {
    gameId: 99112444, gameStartTime: Date.now() - 60 * 1000, gameLength: 60
  });
  const igPush = await call(checkFn, { url: '/api/check?only=ingame&token=smoke-secret' });
  const igEvent = (igPush.json.ingame.pushes || [])[0];
  check('check ingame new game push', !!igEvent && igEvent.player === 'doran' && igEvent.gameId === 99112444,
        igEvent && JSON.stringify({ player: igEvent.player, gameId: igEvent.gameId }));
  check('check ingame push target = solo prefs', !!igEvent && igEvent.targets === 1, igEvent && igEvent.targets);
  /* v3.24.2: 제목에 모드까지 — '🔴 도란 · 야스오 · 솔로랭크 게임 시작!' */
  check('check ingame push title', !!igEvent && /도란/.test(igEvent.preview.title) && /·\s*솔로랭크 게임 시작!/.test(igEvent.preview.title),
        igEvent && igEvent.preview.title);
  check('check ingame push title mode = queueKey', !!igEvent && /솔로랭크/.test(igEvent.preview.title) && !/인게임 시작/.test(igEvent.preview.title),
        igEvent && igEvent.preview.title);
  check('check ingame push body has matchups', !!igEvent && /🤝/.test(igEvent.preview.body) && /🔥/.test(igEvent.preview.body),
        igEvent && igEvent.preview.body);
  /* v3.24.0: 같은 팀 프로도 푸시 본문에 '🤝 with 이름(팀)' 으로 붙습니다(칼바람·솔랭·자랭 공통). */
  check('check ingame push body has with-pro + team', !!igEvent && /🤝 with \S+\(T1\)/.test(igEvent.preview.body),
        igEvent && igEvent.preview.body);
  check('check ingame push carries mode for 알림함', !!igEvent && igEvent.preview.mode === 'solo',
        igEvent && igEvent.preview && igEvent.preview.mode);
  /* v3.24.2: 푸시 제목의 챔피언은 한국어(champ-ko 표) — Spectator-V5 는 id 만 줍니다. */
  check('check ingame push title has champion (KO)', !!igEvent && /야스오/.test(igEvent.preview.title) && !/Yasuo/.test(igEvent.preview.title),
        igEvent && igEvent.preview.title);
  check('check ingame push body has mode · position', !!igEvent && /솔로랭크/.test(igEvent.preview.body) && /탑/.test(igEvent.preview.body),
        igEvent && igEvent.preview.body);
  check('check ingame push icon (챔피언 썸네일)',
        !!igEvent && igEvent.preview.icon === 'https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/Yasuo.png',
        igEvent && igEvent.preview.icon);
  check('check ingame push image (16:9 스플래시)',
        !!igEvent && igEvent.preview.image === 'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Yasuo_0.jpg',
        igEvent && igEvent.preview.image);
  const igAgain = await call(checkFn, { url: '/api/check?only=ingame&token=smoke-secret' });
  check('check ingame same game quiet', igAgain.json.ingame.pushes.length === 0, JSON.stringify(igAgain.json.ingame.pushes));

  /* --- 6-3. 부계정(스매쉬 Smash#KR2) 알림 문구 — v3.67.41: 제목에 역할 라벨 없이 이름만 · 본문에 계정명 --- */
  const subSmash = await call(subscribe, {
    method: 'POST', url: '/api/subscribe',
    body: { subscription: { endpoint: endpoint, keys: { p256dh: p256dh, auth: auth } }, prefs: { solo: ['doran', 'smash'], official: true, live: true }, ua: 'smoke' }
  });
  check('subscribe adds smash for alt push', subSmash.json && subSmash.json.prefs.solo.indexOf('smash') > -1,
    subSmash.json && JSON.stringify(subSmash.json.prefs.solo));

  /* ① 처음 보는 판은 기준선만 (알림 없음) */
  riotState.matchIds['puuid:Smash'] = [{ id: 'KR_S1', puuid: 'puuid:Smash', champ: '카이사', kills: 9, deaths: 3, assists: 5, win: true }];
  await call(checkFn, { url: '/api/check?only=solo&token=smoke-secret' });
  /* ② 새 판이 끝나면 부계정 문구로 알림 */
  riotState.matchIds['puuid:Smash'].unshift({ id: 'KR_S2', puuid: 'puuid:Smash', champ: '빅토르', champId: 112, kills: 10, deaths: 2, assists: 9, win: true, agoMinutes: 3 });
  const altSolo = await call(checkFn, { url: '/api/check?only=solo&token=smoke-secret' });
  const altPush = (altSolo.json.solo.pushes || []).filter(function (p) { return p.player === 'smash'; })[0];
  check('alt solo push title (라벨 없음 · 이름만)', !!altPush && altPush.preview.title === '🏁 스매쉬 · 빅토르 승리! (10/2/9)',
    altPush && altPush.preview.title);
  check('alt solo push body has riot id', !!altPush && /Smash#KR2/.test(altPush.preview.body),
    altPush && altPush.preview.body);
  check('alt solo push acct payload', !!altPush && altPush.preview.acct && altPush.preview.acct.role === 'alt' && altPush.preview.acct.riotId === 'Smash#KR2',
    altPush && JSON.stringify(altPush.preview.acct));
  check('alt solo push target smash', !!altPush && altPush.targets === 1, altPush && altPush.targets);
  check('alt solo push tag names account kind', !!altPush && /^solo-smash-alt-KR_S2$/.test(altPush.preview.tag), altPush && altPush.preview.tag);

  /* --- 6-3-c. 경기 종료 푸시 제목의 챔피언명도 한국어 (v3.28.3) ---
   * Riot Match-V5 의 championName 은 영문('Ambessa')입니다. 게임 시작 푸시는 championKo 를 거쳤지만
   * 경기 종료 푸시는 row.champ 를 그대로 써서 '🏁 도란 · Ambessa 승리!' 가 나갔습니다. */
  const champKoLib = require('../api/_lib/champ-ko');
  check('champ-ko unit Ambessa by name', champKoLib.championKo(0, 'Ambessa') === '암베사', champKoLib.championKo(0, 'Ambessa'));
  check('champ-ko unit Ambessa by id', champKoLib.championKo(799, '') === '암베사', champKoLib.championKo(799, ''));
  check('champ-ko unit unmapped falls back to name', champKoLib.championKo(0, 'Newbie') === 'Newbie', champKoLib.championKo(0, 'Newbie'));
  check('champ-ko unit korean name untouched', champKoLib.championKo(0, '빅토르') === '빅토르', champKoLib.championKo(0, '빅토르'));
  riotState.matchIds['puuid:어리고싶다'].unshift({ id: 'KR_10', puuid: 'puuid:어리고싶다', champ: 'Ambessa', champId: 799, kills: 7, deaths: 1, assists: 4, win: true, agoMinutes: 1 });
  const enSolo = await call(checkFn, { url: '/api/check?only=solo&token=smoke-secret' });
  const enPush = (enSolo.json.solo.pushes || []).filter(function (p) { return p.player === 'doran'; })[0];
  check('solo end push title champion in Korean', !!enPush && enPush.preview.title === '🏁 도란 · 암베사 승리! (7/1/4)',
    enPush && enPush.preview.title);
  check('solo end push title no english champion', !!enPush && !/Ambessa/.test(enPush.preview.title),
    enPush && enPush.preview.title);

  /* ③ 부계정 인게임: 처음 본 게임은 기준선(알림 없음) → 같은 계정의 다음 게임부터 알림 */
  riotState.games['puuid:Smash'] = {
    gameId: 77001, gameStartTime: Date.now() - 5 * 60000, gameLength: 300, gameQueueConfigId: 420, gameMode: 'CLASSIC',
    participants: [{ puuid: 'puuid:Smash', championId: 112, spell1Id: 4, spell2Id: 14, teamId: 100 }]
  };
  /* 새로 추가된 계정처럼 상태가 비어 있으면(prev === undefined) 기준선만 저장 — 가짜 '게임 시작' 금지.
   * (이미 점검해 본 계정이 게임에 들어가면 그때는 정상 알림입니다.) */
  const stBefore = JSON.parse((kv.get('dk:state') || {}).value || '{}');
  if (stBefore.ingame) delete stBefore.ingame['Smash#KR2'];
  kv.set('dk:state', { value: JSON.stringify(stBefore), exp: (kv.get('dk:state') || {}).exp || 0 });
  const altBase = await call(checkFn, { url: '/api/check?only=ingame&token=smoke-secret' });
  check('alt ingame first sighting no push', (altBase.json.ingame.pushes || []).length === 0,
    JSON.stringify(altBase.json.ingame.pushes));
  const stAfter = JSON.parse((kv.get('dk:state') || {}).value || '{}');
  check('alt ingame baseline stored', !!(stAfter.ingame && stAfter.ingame['Smash#KR2'] && stAfter.ingame['Smash#KR2'].gameId === 77001),
    JSON.stringify(stAfter.ingame && stAfter.ingame['Smash#KR2']));
  riotState.games['puuid:Smash'] = Object.assign({}, riotState.games['puuid:Smash'], { gameId: 77002, gameStartTime: Date.now() - 60000 });
  const altIg = await call(checkFn, { url: '/api/check?only=ingame&token=smoke-secret' });
  const altIgPush = (altIg.json.ingame.pushes || []).filter(function (p) { return p.player === 'smash'; })[0];
  check('alt ingame push title (라벨 없음 · 이름만)', !!altIgPush && /^🔴 스매쉬 · 빅토르 · 솔로랭크 게임 시작!$/.test(altIgPush.preview.title),
    altIgPush && altIgPush.preview.title);
  check('alt ingame push body has riot id', !!altIgPush && /Smash#KR2/.test(altIgPush.preview.body),
    altIgPush && altIgPush.preview.body);
  check('alt ingame push acct payload', !!altIgPush && altIgPush.preview.acct && altIgPush.preview.acct.role === 'alt',
    altIgPush && JSON.stringify(altIgPush.preview.acct));
  /* 지난 알림함(notiflog)은 발송을 시도한 알림만 남기므로(dry 면 기록 없음) 저장 모양을 직접 확인합니다. */
  const nlLib = require('../api/_lib/notiflog');
  const altEntry = nlLib.clean({ id: 'x', at: new Date().toISOString(), kind: 'ingame', player: 'smash', title: 't', body: 'b', url: './?tab=feed&player=smash', acct: { role: 'alt', riotId: 'Smash#KR2' } });
  check('notiflog keeps alt acct', !!altEntry.acct && altEntry.acct.role === 'alt' && altEntry.acct.riotId === 'Smash#KR2',
    JSON.stringify(altEntry.acct));
  const legacyAlt = nlLib.clean({ id: 'z', at: new Date().toISOString(), kind: 'solo', player: 'smash', champ: 'Viktor', title: '🏁 스매쉬(부계정) · 빅토르 승리! (10/2/9)', body: '솔로랭크 · 원딜 · 24:12 · Smash#KR2', acct: { role: 'alt', riotId: 'Smash#KR2' } });
  check('notiflog v3.67.41 예전 제목의 (부계정) 라벨 제거 · 본문 Riot ID 유지',
    legacyAlt.title === '🏁 스매쉬 · 빅토르 승리! (10/2/9)' && /Smash#KR2/.test(legacyAlt.body), legacyAlt.title + ' | ' + legacyAlt.body);
  const legacyAltEn = nlLib.clean({ id: 'z2', at: new Date().toISOString(), kind: 'solo', player: 'smash', title: '🏁 Smash (alt) · Viktor won! (10/2/9)', acct: { role: 'alt', riotId: 'Smash#KR2' } });
  check('notiflog v3.67.41 예전 제목의 (alt) 라벨도 제거', legacyAltEn.title === '🏁 Smash · Viktor won! (10/2/9)', legacyAltEn.title);
  const mainEntry = nlLib.clean({ id: 'y', at: new Date().toISOString(), kind: 'ingame', player: 'doran', title: 't', body: 'b' });
  check('notiflog omits acct when absent', !('acct' in mainEntry), JSON.stringify(mainEntry));

  /* --- 4-5. v3.39.0 구독자 언어별 푸시 문구 --- */
  const notiftext = require('../api/_lib/notiftext');
  const LANGS10 = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];
  const HANGUL = /[가-힣]/;
  check('notiftext → 10개국어 목록', notiftext.LANGS.join(',') === LANGS10.join(','), notiftext.LANGS.join(','));
  const koSolo = notiftext.soloResult('ko', { player: { nameKo: '도란', names: { ko: '도란' } }, champId: 58, champ: 'Renekton', win: false, kda: '5/9/0', role: 'TOP', dur: '31:12' });
  check('notiftext → 한국어 문구는 기존과 동일', koSolo.title === '🏁 도란 · 레넥톤 패배! (5/9/0)' && /솔로랭크 · 탑/.test(koSolo.body), koSolo.title + ' / ' + koSolo.body);
  const badLangs = LANGS10.filter(function (l) {
    if (l === 'ko') return false;
    const p = { nameKo: '쇼메이커', names: { ko: '쇼메이커', en: 'ShowMaker', ja: 'ショウメイカー', zh: '秀梅克', tw: '秀梅克' } };
    const rows = [
      notiftext.soloResult(l, { player: p, champId: 103, champ: 'Ahri', win: true, kda: '1/2/3', role: 'MIDDLE', dur: '20:00' }),
      notiftext.soloBatch(l, { player: p, n: 3 }),
      notiftext.officialNew(l, { startIso: '2026-12-12T17:00:00+09:00', time: '17:00', block: '8강', league: { name: '월드 챔피언십', slug: 'worlds' }, opponent: { name: 'BILI BILI', code: 'BLG' } }),
      notiftext.officialSoon(l, { startIso: '2026-12-12T17:00:00+09:00', time: '17:00', block: '1라운드', league: { name: 'LCK Cup', slug: 'lck' }, opponent: { name: 'Gen.G', code: 'GEN' } }, 40),
      notiftext.ingameStart(l, { player: p, champId: 157, champ: 'Yasuo', mode: 'solo', role: 'MIDDLE', extras: ['🤝 with Faker(T1)'] }),
      notiftext.liveStart(l, { player: p, platform: 'SOOP', streamTitle: '[CC] hello' }),
      notiftext.notice(l, { player: p, noticeTitle: 'notice' }),
      notiftext.test(l)
    ];
    return rows.some(function (r) { return HANGUL.test(r.title) || HANGUL.test(r.body) || /\{\w+\}/.test(r.title) || /\{\w+\}/.test(r.body); });
  });
  check('notiftext → 9개 외국어 알림에 한글·미치환 토큰 없음', badLangs.length === 0, badLangs.join(','));
  check('notiftext → 날짜·스테이지·리그 이름 번역',
    notiftext.dayLabel('2026-11-06T07:00:00+09:00', 'en') === 'Fri, Nov 6' &&
      notiftext.blockName('es', '8강') === 'Cuartos de final' &&
      notiftext.leagueName('zh', { name: '월드 챔피언십', slug: 'worlds' }) === '世界赛' &&
      notiftext.posName('th', '탑') === 'บน' && notiftext.modeName('ja', 'solo') === 'ソロランク',
    [notiftext.dayLabel('2026-11-06T07:00:00+09:00', 'en'), notiftext.blockName('es', '8강'), notiftext.leagueName('zh', { slug: 'worlds' })].join(' | '));
  check('notiftext → 챔피언 이름 10개국어',
    notiftext.champName('zh', 58, 'Renekton') === '荒漠屠夫' && notiftext.champName('tw', 58, 'Renekton') === '雷尼克頓' &&
      notiftext.champName('es', 58, 'Renekton') === 'Renekton' && notiftext.champName('ko', 0, 'Ahri') === '아리',
    [notiftext.champName('zh', 58, 'Renekton'), notiftext.champName('ko', 0, 'Ahri')].join(' | '));

  /* v3.55.0 — 방송 제목·공지 제목 번역(titletr)이 알림 문구에 반영되는지 */
  const titletr = require('../api/_lib/titletr');
  check('titletr → 번역할 글 판정(한국어·일본어만)',
    titletr.needsTranslation('토트넘 vs 아스날 입중계') && titletr.needsTranslation('トッテナム戦') &&
      !titletr.needsTranslation('T1 Doran [CC]') && !titletr.needsTranslation(''),
    [titletr.needsTranslation('토트넘'), titletr.needsTranslation('T1 Doran [CC]')].join(','));
  const trP = { nameKo: '쇼메이커', names: { ko: '쇼메이커', en: 'ShowMaker', zh: '秀梅克' } };
  const trLive = notiftext.liveStart('zh', { player: trP, platform: 'SOOP', streamTitle: '토트넘 vs 아스날', titleTr: { zh: '热刺 vs 阿森纳' } });
  const trLiveKo = notiftext.liveStart('ko', { player: trP, platform: 'SOOP', streamTitle: '토트넘 vs 아스날', titleTr: { zh: '热刺 vs 阿森纳' } });
  const trNotice = notiftext.notice('en', { player: trP, noticeTitle: '원문 제목', titleTr: { en: 'Notice title' } });
  const trNoticeKo = notiftext.notice('ko', { player: trP, noticeTitle: '원문 제목', titleTr: { en: 'Notice title' } });
  check('v3.55.0 알림 → 옮긴 제목은 그 언어에만, 한국어는 원문 그대로',
    trLive.body.indexOf('热刺') === 0 && trLiveKo.body.indexOf('토트넘') === 0 &&
      trNotice.title.indexOf('Notice title') > -1 && trNoticeKo.title.indexOf('원문 제목') > -1,
    [trLive.body, trLiveKo.body, trNotice.title].join(' | '));
  const trNone = notiftext.liveStart('zh', { player: trP, platform: 'SOOP', streamTitle: '토트넘 vs 아스날', titleTr: {} });
  check('v3.55.0 알림 → 번역이 없으면 원문 유지', trNone.body.indexOf('토트넘') === 0, trNone.body);

  /* 실제 발송 경로: sub.lang 으로 묶여 언어별 페이로드가 나가는지 (가짜 web-push 로 body 를 모음) */
  const checkModL = require('../api/check');
  const pushMod0 = require('../api/_lib/push');
  const webpush0 = require('web-push');
  const vapid0 = webpush0.generateVAPIDKeys();
  const savedVapid = [process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY, process.env.VAPID_SUBJECT];
  /* 이 검사는 실제 발송 경로를 태우므로 pushlog·notiflog 에 흔적이 남습니다.
   * 뒤 검사(dry 발송은 기록하지 않음 등)가 깨지지 않게 원래 값을 되돌립니다. */
  const savedKeys = {};
  ['dk:pushlog', 'dk:pushstats', 'dk:notif:recent'].forEach(function (k) { savedKeys[k] = kv.get(k) || null; });
  process.env.VAPID_PUBLIC_KEY = vapid0.publicKey;
  process.env.VAPID_PRIVATE_KEY = vapid0.privateKey;
  process.env.VAPID_SUBJECT = 'https://dk-signal.vercel.app';
  const realSend0 = pushMod0.send;
  const sentBodies = [];
  pushMod0.send = async function (sub, payload) { sentBodies.push({ id: sub.id, lang: sub.lang, payload: payload }); return { status: 'sent' }; };
  const savedDry0 = process.env.PUSH_DRY_RUN;
  delete process.env.PUSH_DRY_RUN;
  const langSubs = [
    { id: 'l-ko', lang: 'ko', prefs: {} }, { id: 'l-en', lang: 'en', prefs: {} },
    { id: 'l-zh', lang: 'zh', prefs: {} }, { id: 'l-none', prefs: {} },
    { id: 'l-bad', lang: 'xx', prefs: {} }
  ];
  const langBuilder = function (lang) {
    const tx = notiftext.soloResult(lang, { player: { nameKo: '도란', names: { ko: '도란', en: 'Doran', zh: '多兰' } }, champId: 58, champ: 'Renekton', win: true, kda: '3/1/4', role: 'TOP', dur: '25:00' });
    return { title: tx.title, body: tx.body, lang: tx.lang, kind: 'solo', player: 'doran', champ: 'Renekton', kda: '3/1/4', win: true };
  };
  const langRes = await checkModL.broadcast(langSubs, function () { return true; }, langBuilder, false);
  pushMod0.send = realSend0;
  if (savedDry0 !== undefined) process.env.PUSH_DRY_RUN = savedDry0;
  ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'].forEach(function (k, i) {
    if (savedVapid[i] === undefined) delete process.env[k];
    else process.env[k] = savedVapid[i];
  });
  const recentAfter = JSON.parse((kv.get('dk:notif:recent') || {}).value || '[]');
  Object.keys(savedKeys).forEach(function (k) {
    if (savedKeys[k]) kv.set(k, savedKeys[k]);
    else kv.delete(k);
  });
  const byId = {};
  sentBodies.forEach(function (r) { byId[r.id] = r; });
  check('broadcast → 언어별로 묶어 3회 발송(ko·en·zh)', Object.keys(langRes.langs || {}).join(',') === 'ko,en,zh',
    JSON.stringify(langRes.langs));
  check('broadcast → 기기별 그 언어 문구·lang',
    byId['l-en'] && byId['l-en'].payload.lang === 'en' && byId['l-en'].payload.title === '🏁 Doran · Renekton won! (3/1/4)' &&
      byId['l-zh'] && byId['l-zh'].payload.title === '🏁 多兰 · 荒漠屠夫 胜利！（3/1/4）' &&
      byId['l-ko'] && byId['l-ko'].payload.title === '🏁 도란 · 레넥톤 승리! (3/1/4)',
    [byId['l-en'] && byId['l-en'].payload.title, byId['l-zh'] && byId['l-zh'].payload.title].join(' | '));
  check('broadcast → lang 없는·모르는 값은 ko 로',
    byId['l-none'] && byId['l-none'].payload.lang === 'ko' && byId['l-bad'] && byId['l-bad'].payload.lang === 'ko',
    JSON.stringify([byId['l-none'] && byId['l-none'].payload.lang, byId['l-bad'] && byId['l-bad'].payload.lang]));
  check('broadcast → 지난 알림함은 한국어 원문·값(kda·win)으로 기록', (function () {
    const hit = recentAfter.filter(function (e) { return e.kind === 'solo' && e.player === 'doran' && e.kda; })[0];
    return !!hit && hit.title === '🏁 도란 · 레넥톤 승리! (3/1/4)' && hit.kda === '3/1/4' && hit.win === true;
  })(), JSON.stringify(recentAfter.filter(function (e) { return e.kind === 'solo'; })[0] || null));

  /* ④ 원래 구독(prefs.solo=['doran'])으로 되돌립니다 — 뒤 검사들이 대상 수 1을 기대합니다. */
  await call(subscribe, {
    method: 'POST', url: '/api/subscribe',
    body: { subscription: { endpoint: endpoint, keys: { p256dh: p256dh, auth: auth } }, prefs: { solo: ['doran'], official: true, live: true }, ua: 'smoke' }
  });
  delete riotState.games['puuid:Smash'];
  await call(checkFn, { url: '/api/check?only=ingame&token=smoke-secret' });

  const testPush = await call(checkFn, { url: '/api/check?token=smoke-secret&test=1&dry=1' });
  check('check test push targets subscriber', !!testPush.json.test && testPush.json.test.targets === 1, testPush.json.test && testPush.json.test.targets);
  check('check test push payload', !!testPush.json.test && /테스트 푸시/.test(testPush.json.test.preview.title), testPush.json.test && testPush.json.test.preview.title);

  /* --- 7. 푸시 암호화(VAPID) --- */
  const webpush = require('web-push');
  const vapid = webpush.generateVAPIDKeys();
  process.env.VAPID_PUBLIC_KEY = vapid.publicKey;
  process.env.VAPID_PRIVATE_KEY = vapid.privateKey;
  process.env.VAPID_SUBJECT = 'https://dk-signal.vercel.app';
  const pushLib = require('../api/_lib/push');
  check('push ready with vapid', pushLib.ready() === true);
  const details = pushLib.requestDetails({ endpoint: endpoint, keys: { p256dh: p256dh, auth: auth } }, { title: 't', body: 'b' });
  check('push request details built', !!details && !!details.body && details.headers.Authorization.indexOf('vapid') === 0, details && Object.keys(details.headers).join(','));
  check('push header has ttl', !!details && String(details.headers.TTL) === '900', details && details.headers.TTL);
  const badPush = await pushLib.send({ endpoint: 'http://nope', keys: { p256dh: p256dh, auth: auth } }, { title: 't' });
  check('push rejects non-https', badPush.status === 'invalid', badPush.status);
  const config = require('../api/config');
  const cfg = await call(config, { url: '/api/config' });
  check('config push ready', cfg.json && cfg.json.push.ready === true, cfg.json && JSON.stringify(cfg.json.push.ready));
  check('config exposes public key only', cfg.json && cfg.json.push.publicKey === vapid.publicKey && assertNoSecrets(cfg.json), null);
  check('config riot source', cfg.json && cfg.json.solo.source === 'riot', cfg.json && cfg.json.solo.source);
  check('config store backend redis', cfg.json && cfg.json.store.backend === 'redis', cfg.json && cfg.json.store.backend);

  /* --- 7-0. 관리자 집계·공지·전체 알림 (POST /api/config, PIN 해시 필수) --- */
  const PIN_HASH = '98cbd8bfd02876a7aabefc23e9cf760528b125688f06290512bef47d40c1fc45';
  const noPin = await call(config, { method: 'POST', url: '/api/config', body: { action: 'setBanner', text: 'x', enabled: true } });
  check('config POST needs admin pin', noPin.status === 401 && noPin.json.error === 'pin_required', noPin.status);
  const badPin = await call(config, { method: 'POST', url: '/api/config', headers: { 'x-admin-pin': 'a'.repeat(64) }, body: { action: 'setBanner', text: 'x', enabled: true } });
  check('config POST rejects wrong pin', badPin.status === 401, badPin.status);

  check('config player stats aggregate', cfg.json && cfg.json.playerStats.filter(function (p) { return p.key === 'doran'; })[0].solo === 1,
    cfg.json && JSON.stringify(cfg.json.playerStats.map(function (p) { return [p.key, p.solo]; })));
  check('config lang unknown when not sent', cfg.json && cfg.json.langStats.counts.unknown === 1,
    cfg.json && JSON.stringify(cfg.json.langStats.counts));
  check('config daily baseline = total', cfg.json && cfg.json.daily.baseline === 1 && cfg.json.dailyDelta === 0,
    cfg.json && JSON.stringify(cfg.json.daily));
  check('config daily history 7 days', cfg.json && cfg.json.dailyHistory.length === 7 && cfg.json.dailyHistory[6].total === 1,
    cfg.json && JSON.stringify(cfg.json.dailyHistory));
  /* v3.24.1 — 발송 수치는 공개 응답에 없고, PIN 헤더를 붙인 GET 에만 있습니다. */
  const cfgAdmin = await call(config, { url: '/api/config', headers: { 'x-admin-pin': PIN_HASH } });
  check('config admin push log empty', cfgAdmin.json && Array.isArray(cfgAdmin.json.pushLog) && cfgAdmin.json.pushLog.length === 0);
  check('config public hides send stats',
    cfg.json && cfg.json.admin === false &&
    !('pushStats' in cfg.json) && !('pushLog' in cfg.json) &&
    !('subAudit' in cfg.json) && !('schedule' in cfg.json) &&
    !('lastRun' in cfg.json.check),
    cfg.json && Object.keys(cfg.json).join(','));
  check('config admin GET has send stats',
    cfgAdmin.json && cfgAdmin.json.admin === true &&
    Array.isArray(cfgAdmin.json.pushLog) && Array.isArray(cfgAdmin.json.subAudit) &&
    Array.isArray(cfgAdmin.json.schedule) &&
    !!cfgAdmin.json.pushStats && Array.isArray(cfgAdmin.json.pushStats.days) && cfgAdmin.json.pushStats.days.length === 7,
    cfgAdmin.status + ' ' + Object.keys(cfgAdmin.json || {}).join(','));
  check('config public text has no send counters',
    !/"pushStats"|도달률|발송 성공률|failed|gone/.test(cfg.raw || ''), (cfg.raw || '').slice(0, 160));
  check('config banner off by default', cfg.json && cfg.json.banner.enabled === false);
  check('config never exposes endpoints or keys', !/fcm\.googleapis|p256dh|endpoint/i.test(cfg.raw), (cfg.raw || '').slice(0, 120));

  /* --- 7-0-c. 진입 팝업 집계 (/api/pop · v3.27.0) --- */
  const popFn = require('../api/pop');
  const popJson = await call(popFn, { method: 'POST', url: '/api/pop', body: { popId: 'showmaker-9th', event: 'open' } });
  check('pop POST json 200', popJson.status === 200 && popJson.json.ok === true && popJson.json.count === 1,
    popJson.status + ' ' + JSON.stringify(popJson.json));
  check('pop POST without lang → unknown', popJson.json.lang === 'unknown', popJson.json.lang);
  /* sendBeacon 은 text/plain 으로 JSON 문자열을 보냅니다. */
  const popText = await call(popFn, {
    method: 'POST', url: '/api/pop',
    headers: { 'content-type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify({ popId: 'showmaker-9th', event: 'open' })
  });
  check('pop POST text/plain parsed', popText.status === 200 && popText.json.count === 2, popText.status + ' ' + JSON.stringify(popText.json));
  const popForm = await call(popFn, {
    method: 'POST', url: '/api/pop',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'popId=vote&event=click'
  });
  check('pop POST form parsed', popForm.status === 200 && popForm.json.popId === 'vote' && popForm.json.event === 'click',
    popForm.status + ' ' + JSON.stringify(popForm.json));
  const popUnknown = await call(popFn, { method: 'POST', url: '/api/pop', body: { popId: 'nope', event: 'open' } });
  check('pop rejects unknown id', popUnknown.status === 400 && popUnknown.json.error === 'unknown_pop_or_event', popUnknown.status);
  const popBadEvent = await call(popFn, { method: 'POST', url: '/api/pop', body: { popId: 'vote', event: 'pay' } });
  check('pop rejects unknown event', popBadEvent.status === 400, popBadEvent.status);
  const popGet = await call(popFn, { url: '/api/pop' });
  check('pop GET → 405', popGet.status === 405, popGet.status);
  const popKey = require('../api/_lib/pop').keyFor(require('../api/_lib/pop').kstDate(0));
  check('pop stored in daily hash', kv.has(popKey), Array.from(kv.keys()).filter(function (k) { return k.indexOf('dk:pop:') === 0; }).join(','));
  const popHash = JSON.parse((kv.get(popKey) || {}).value || '{}');
  check('pop hash TTL 8 days', (kv.get(popKey) || {}).exp && Math.round(((kv.get(popKey).exp - Date.now()) / 86400000)) === 8,
    (kv.get(popKey) || {}).exp);
  check('pop hash counts fields', popHash['showmaker-9th:open:unknown'] === 2 && popHash['vote:click:unknown'] === 1, JSON.stringify(popHash));

  /* --- 7-0-c-2. 언어별 집계 (v3.28.2) --- */
  const popKo = await call(popFn, { method: 'POST', url: '/api/pop', body: { popId: 'smash-2nd', event: 'click', lang: 'ko' } });
  check('pop POST lang ko', popKo.status === 200 && popKo.json.lang === 'ko' && popKo.json.count === 1,
    popKo.status + ' ' + JSON.stringify(popKo.json));
  const popJa = await call(popFn, { method: 'POST', url: '/api/pop', body: { popId: 'smash-2nd', event: 'click', lang: 'JA' } });
  check('pop POST lang JA → ja', popJa.status === 200 && popJa.json.lang === 'ja' && popJa.json.count === 1, JSON.stringify(popJa.json));
  const popFr = await call(popFn, { method: 'POST', url: '/api/pop', body: { popId: 'smash-2nd', event: 'click', lang: 'fr' } });
  check('pop POST unsupported lang → unknown', popFr.status === 200 && popFr.json.lang === 'unknown' && popFr.json.count === 1, JSON.stringify(popFr.json));
  const popNoLang = await call(popFn, { method: 'POST', url: '/api/pop', body: { popId: 'smash-2nd', event: 'hide' } });
  check('pop POST missing lang → unknown', popNoLang.json.lang === 'unknown' && popNoLang.json.count === 1, JSON.stringify(popNoLang.json));
  const popHashLang = JSON.parse((kv.get(popKey) || {}).value || '{}');
  check('pop lang field per event', popHashLang['smash-2nd:click:ko'] === 1 && popHashLang['smash-2nd:click:ja'] === 1 &&
    popHashLang['smash-2nd:click:unknown'] === 1 && popHashLang['smash-2nd:hide:unknown'] === 1, JSON.stringify(popHashLang));
  check('pop lang adds no extra redis keys', Array.from(kv.keys()).filter(function (k) { return k.indexOf('dk:pop:') === 0; }).length === 1,
    Array.from(kv.keys()).filter(function (k) { return k.indexOf('dk:pop:') === 0; }).join(','));

  /* readItems 단위 검증 — 구 포맷 + 언어 + unknown 이 한 해시에 섞여 있어도 합이 맞아야 합니다. */
  const popLibT = require('../api/_lib/pop');
  const synth = {
    'showmaker-9th:open': '5',            /* 기록 시작 전(구 포맷) */
    'showmaker-9th:click:ko': '3',
    'showmaker-9th:click:en': '2',
    'showmaker-9th:click:unknown': '1',
    'showmaker-9th:hide:ja': '4',
    'smash-2nd:open:ko': '7',
    'smash-2nd:open:fr': '2',             /* 지원 외 문자열 — 방어적으로 untracked */
    'vote:click:ko': '0'
  };
  const synthItems = popLibT.readItems(synth, {}, false);
  const synSm = synthItems.filter(function (i) { return i.id === 'showmaker-9th'; })[0];
  check('readItems old format summed into today', synSm.today.open === 5 && synSm.today.click === 6 && synSm.today.hide === 4,
    JSON.stringify(synSm.today));
  check('readItems byLang non-zero langs only', Object.keys(synSm.byLang).sort().join(',') === 'en,ja,ko' &&
    synSm.byLang.ko.click === 3 && synSm.byLang.en.click === 2 && synSm.byLang.ja.hide === 4 && synSm.byLang.ko.open === 0,
    JSON.stringify(synSm.byLang));
  check('readItems untracked = old format + unknown', synSm.untracked.open === 5 && synSm.untracked.click === 1 && synSm.untracked.hide === 0,
    JSON.stringify(synSm.untracked));
  const synLangClicks = Object.keys(synSm.byLang).reduce(function (a, k) { return a + synSm.byLang[k].click; }, 0);
  check('readItems byLang + untracked = today', synLangClicks + synSm.untracked.click === synSm.today.click,
    synLangClicks + '+' + synSm.untracked.click + ' vs ' + synSm.today.click);
  const synSmash = synthItems.filter(function (i) { return i.id === 'smash-2nd'; })[0];
  check('readItems unsupported lang goes untracked', synSmash.byLang.ko && synSmash.byLang.ko.open === 7 && !synSmash.byLang.fr && synSmash.untracked.open === 2,
    JSON.stringify({ byLang: synSmash.byLang, untracked: synSmash.untracked }));
  const synVote = synthItems.filter(function (i) { return i.id === 'vote'; })[0];
  check('readItems empty byLang is {}', JSON.stringify(synVote.byLang) === '{}' && synVote.today.click === 0 && synVote.untracked.click === 0,
    JSON.stringify(synVote));
  check('readItems yesterday null when absent', synSm.yesterday === null, JSON.stringify(synSm.yesterday));
  const synY = popLibT.readItems({}, { 'showmaker-9th:open': '2', 'showmaker-9th:click:ko': '3' }, true);
  check('readItems yesterday sums lang fields', synY[0].yesterday.open === 2 && synY[0].yesterday.click === 3,
    JSON.stringify(synY[0].yesterday));

  const cfgPop = await call(config, { url: '/api/config', headers: { 'x-admin-pin': PIN_HASH } });
  const ps = cfgPop.json && cfgPop.json.popStats;
  check('config admin popStats shape', !!ps && /^\d{4}-\d{2}-\d{2}$/.test(ps.date) && /^\d{4}-\d{2}-\d{2}$/.test(ps.yesterdayDate) && Array.isArray(ps.items) && ps.items.length === 3,
    JSON.stringify(ps && { date: ps.date, y: ps.yesterdayDate, n: ps.items && ps.items.length }));
  check('config popStats three pops', !!ps && ps.items.map(function (i) { return i.id; }).join(',') === 'showmaker-9th,smash-2nd,vote',
    ps && ps.items.map(function (i) { return i.id; }).join(','));
  const smItem = ps && ps.items.filter(function (i) { return i.id === 'showmaker-9th'; })[0];
  check('config popStats today counts', !!smItem && smItem.today.open === 2 && smItem.today.click === 0 && smItem.today.hide === 0,
    JSON.stringify(smItem && smItem.today));
  check('config popStats badge/label', !!smItem && smItem.badge === '1/2' && smItem.label === '쇼메이커 9주년 서포트',
    smItem && (smItem.badge + ' ' + smItem.label));
  check('config popStats yesterday null when no key', !!smItem && smItem.yesterday === null, smItem && JSON.stringify(smItem.yesterday));
  check('config popStats langTrackingSince', !!ps && ps.langTrackingSince === '2026-12-03', ps && ps.langTrackingSince);
  const smItemLang = ps && ps.items.filter(function (i) { return i.id === 'showmaker-9th'; })[0];
  check('config popStats byLang empty before any lang click', !!smItemLang && JSON.stringify(smItemLang.byLang) === '{}' &&
    smItemLang.untracked.open === 2 && smItemLang.untracked.click === 0,
    smItemLang && JSON.stringify({ byLang: smItemLang.byLang, untracked: smItemLang.untracked }));
  const smashItem = ps && ps.items.filter(function (i) { return i.id === 'smash-2nd'; })[0];
  check('config popStats byLang per language', !!smashItem && smashItem.byLang.ko && smashItem.byLang.ko.click === 1 &&
    smashItem.byLang.ja && smashItem.byLang.ja.click === 1 && !smashItem.byLang.fr,
    smashItem && JSON.stringify(smashItem.byLang));
  check('config popStats untracked + byLang = today', !!smashItem && smashItem.today.click === 3 && smashItem.today.hide === 1 &&
    smashItem.untracked.click === 1 && smashItem.untracked.hide === 1,
    smashItem && JSON.stringify({ today: smashItem.today, untracked: smashItem.untracked }));
  check('config public hides popStats', !('popStats' in cfg.json), Object.keys(cfg.json || {}).join(','));
  check('config public hides pop language fields', !/"byLang"|"untracked"|langTrackingSince/.test(cfg.raw || ''), (cfg.raw || '').slice(0, 200));

  /* --- 7-0-c-3. 서포트 폼별 클릭 비중 (v3.32.0) ---
   * 앱은 폼 버튼을 누르면 종류(deposit·msgbook·source) + 기존 click 을 함께 보냅니다. */
  const kindOpen = await call(popFn, { method: 'POST', url: '/api/pop', body: { popId: 'showmaker-9th', event: 'open', lang: 'ko' } });
  check('pop POST open lang ko', kindOpen.status === 200 && kindOpen.json.lang === 'ko', JSON.stringify(kindOpen.json));
  for (const ev of ['deposit', 'msgbook', 'source']) {
    const r = await call(popFn, { method: 'POST', url: '/api/pop', body: { popId: 'showmaker-9th', event: ev, lang: 'ko' } });
    check('pop accepts form event ' + ev, r.status === 200 && r.json.ok === true, r.status + ' ' + (r.json && r.json.error));
  }
  const kindClick = await call(popFn, { method: 'POST', url: '/api/pop', body: { popId: 'showmaker-9th', event: 'click', lang: 'ko' } });
  check('pop click stays separate from form kinds', kindClick.status === 200 && kindClick.json.count === 1, JSON.stringify(kindClick.json));

  const cfgKind = await call(config, { url: '/api/config', headers: { 'x-admin-pin': PIN_HASH } });
  const psK = cfgKind.json.popStats;
  const smK = psK.items.filter(function (i) { return i.id === 'showmaker-9th'; })[0];
  check('popStats byKind today', JSON.stringify(smK.byKind) === JSON.stringify({ deposit: 1, msgbook: 1, source: 1 }),
    JSON.stringify(smK.byKind));
  check('popStats click total unchanged by kinds', smK.today.open === 3 && smK.today.click === 1, JSON.stringify(smK.today));
  check('popStats week totals', !!psK.week && psK.week.days === 7 && psK.week.totals.byKind.deposit === 1 &&
    psK.week.items['showmaker-9th'].open === 3 && psK.week.items['showmaker-9th'].click === 1,
    JSON.stringify(psK.week && { t: psK.week.totals, sm: psK.week.items['showmaker-9th'] }));
  check('popStats week since = 실데이터 있는 날', !!psK.week && psK.week.since === psK.date, psK.week && psK.week.since);
  const synK = popLibT.readItems({ 'showmaker-9th:deposit:ko': '2', 'showmaker-9th:click:ko': '2', 'showmaker-9th:open': '9' }, {}, false)[0];
  check('readItems byKind separated from click', synK.byKind.deposit === 2 && synK.today.click === 2 && synK.today.open === 9 &&
    synK.byLang.ko.click === 2, JSON.stringify({ k: synK.byKind, t: synK.today, l: synK.byLang }));

  /* 어제 키가 있으면 yesterday 는 0으로 채운 숫자가 됩니다(없음과 구분) */
  const popLib = require('../api/_lib/pop');
  await require('../api/_lib/store').hincrby(popLib.keyFor(popLib.kstDate(1)), 'vote:hide', 3, popLib.TTL);
  const cfgPop2 = await call(config, { url: '/api/config', headers: { 'x-admin-pin': PIN_HASH } });
  const voteItem = cfgPop2.json.popStats.items.filter(function (i) { return i.id === 'vote'; })[0];
  check('config popStats yesterday numbers when present', !!voteItem && voteItem.yesterday && voteItem.yesterday.hide === 3 && voteItem.yesterday.open === 0,
    JSON.stringify(voteItem && voteItem.yesterday));
  check('config popStats yesterday old format untracked', !!voteItem && voteItem.untracked.hide === 0 && voteItem.yesterday.hide === 3,
    JSON.stringify(voteItem && { today: voteItem.untracked, yesterday: voteItem.yesterday }));
  /* 앱 버전은 package.json 한 곳을 따릅니다 — 배포마다 검증 스크립트를 고치지 않게. */
  const PKG_VERSION = require('../package.json').version;
  check('config version = package.json', cfgPop2.json.version === PKG_VERSION, cfgPop2.json.version + ' / ' + PKG_VERSION);


  /* --- 7-0-c-4. 30초 팬 설문 (/api/pop kind:survey · v3.38.0)
   *  새 API 파일 없이 pop.js 를 확장 — 익명 해시(HSETNX)로 1기기 1회, 응답 1건 = 해시 필드 1개. */
  const svTok = 'smoke-survey-token-0001';
  const svOpen = await call(popFn, { method: 'POST', url: '/api/pop',
    body: { kind: 'survey', event: 'open', token: svTok, lang: 'ko' } });
  check('survey open 200 fresh', svOpen.status === 200 && svOpen.json.ok === true && svOpen.json.fresh === true,
    svOpen.status + ' ' + JSON.stringify(svOpen.json));
  const svOpen2 = await call(popFn, { method: 'POST', url: '/api/pop',
    body: { kind: 'survey', event: 'open', token: svTok, lang: 'ko' } });
  check('survey open same device not counted twice', svOpen2.status === 200 && svOpen2.json.fresh === false, JSON.stringify(svOpen2.json));
  const svDone = await call(popFn, { method: 'POST', url: '/api/pop',
    body: { kind: 'survey', event: 'done', token: svTok, lang: 'ko',
      answers: { q1: ['notif', 'cal', 'bogus'], q2: 'report', q3: 'good', tr: 'ok', text: '  스모크 의견  ' } } });
  check('survey done 200', svDone.status === 200 && svDone.json.ok === true && svDone.json.duplicate === false,
    svDone.status + ' ' + JSON.stringify(svDone.json));
  const svDup = await call(popFn, { method: 'POST', url: '/api/pop',
    body: { kind: 'survey', event: 'done', token: svTok, lang: 'en', answers: { q2: 'card', q3: 'off' } } });
  check('survey duplicate flagged', svDup.status === 200 && svDup.json.duplicate === true, JSON.stringify(svDup.json));
  const svBadTok = await call(popFn, { method: 'POST', url: '/api/pop',
    body: { kind: 'survey', event: 'done', token: 'x', answers: { q2: 'report', q3: 'good' } } });
  check('survey rejects short token', svBadTok.status === 400 && svBadTok.json.error === 'bad_token', svBadTok.status);
  const svMissing = await call(popFn, { method: 'POST', url: '/api/pop',
    body: { kind: 'survey', event: 'done', token: 'smoke-survey-missing-01', answers: { q1: ['video'] } } });
  check('survey needs q2·q3', svMissing.status === 400 && svMissing.json.error === 'answer_required' &&
    String(svMissing.json.fields) === 'q2,q3', svMissing.status + ' ' + JSON.stringify(svMissing.json));
  const svBadEv = await call(popFn, { method: 'POST', url: '/api/pop',
    body: { kind: 'survey', event: 'pay', token: 'smoke-survey-missing-01' } });
  check('survey rejects unknown event', svBadEv.status === 400 && svBadEv.json.error === 'unknown_event', svBadEv.status);
  /* 두 번째 기기 — 언어·번역·기타 의견 */
  await call(popFn, { method: 'POST', url: '/api/pop',
    body: { kind: 'survey', event: 'done', token: 'smoke-survey-token-0002', lang: 'ja',
      answers: { q1: ['video'], q2: 'other', q2text: '관전 모드', q3: 'toomany', tr: 'awkward',
        text: 'x'.repeat(140) } } });
  const cfgSv = await call(config, { url: '/api/config', headers: { 'x-admin-pin': PIN_HASH } });
  const sv = cfgSv.json.surveyStats;
  check('config surveyStats phase/window', !!sv && sv.phase === 'open' && sv.window.start.indexOf('2026-12-06') === 0 &&
    sv.window.end.indexOf('2026-12-20') === 0, sv && JSON.stringify({ phase: sv.phase, w: sv.window }));
  check('surveyStats opened/done counts', !!sv && sv.opened === 2 && sv.done === 2 && sv.doneRate === 100,
    sv && JSON.stringify({ o: sv.opened, d: sv.done, r: sv.doneRate }));
  check('surveyStats q1 tally (bogus dropped)', !!sv && sv.q1.filter(function (r) { return r.id === 'notif'; })[0].n === 1 &&
    sv.q1.reduce(function (n, r) { return n + r.n; }, 0) === 3, sv && JSON.stringify(sv.q1));
  check('surveyStats q3 off-excluded ratio', !!sv && sv.q3Active === 2 && sv.q3.filter(function (r) { return r.id === 'toomany'; })[0].pctActive === 50,
    sv && JSON.stringify({ active: sv.q3Active, q3: sv.q3 }));
  check('surveyStats tr by language', !!sv && sv.tr.total === 2 && sv.tr.byLang.some(function (r) { return r.lang === 'ja' && r.awkward === 1; }),
    sv && JSON.stringify(sv.tr));
  check('surveyStats text cut to 100', !!sv && sv.texts.filter(function (t) { return t.lang === 'ja'; })[0].text.length === 100,
    sv && sv.texts.map(function (t) { return t.text.length; }).join(','));
  const svTextId = sv.texts[0].id;
  const svHide = await call(config, { method: 'POST', url: '/api/config', headers: { 'x-admin-pin': PIN_HASH },
    body: { action: 'surveyHide', id: svTextId } });
  check('surveyHide with pin', svHide.status === 200 && svHide.json.ok === true && svHide.json.hidden === true,
    svHide.status + ' ' + JSON.stringify(svHide.json));
  const cfgSv2 = await call(config, { url: '/api/config', headers: { 'x-admin-pin': PIN_HASH } });
  check('hidden text leaves list but done count stays', cfgSv2.json.surveyStats.texts.length === sv.texts.length - 1 &&
    cfgSv2.json.surveyStats.textHidden === 1 && cfgSv2.json.surveyStats.done === 2,
    JSON.stringify({ t: cfgSv2.json.surveyStats.texts.length, h: cfgSv2.json.surveyStats.textHidden, d: cfgSv2.json.surveyStats.done }));
  const svHideNoPin = await call(config, { method: 'POST', url: '/api/config', body: { action: 'surveyHide', id: svTextId } });
  check('surveyHide needs pin', svHideNoPin.status === 401, svHideNoPin.status);
  const svRestore = await call(config, { method: 'POST', url: '/api/config', headers: { 'x-admin-pin': PIN_HASH },
    body: { action: 'surveyHide', id: svTextId, hidden: false } });
  check('surveyHide is reversible', svRestore.status === 200 && svRestore.json.hidden === false, JSON.stringify(svRestore.json));
  check('public config hides surveyStats', !('surveyStats' in cfg.json), Object.keys(cfg.json || {}).join(','));

  const setB = await call(config, {
    method: 'POST', url: '/api/config', headers: { 'x-admin-pin': PIN_HASH },
    body: { action: 'setBanner', text: '오늘 22시 DK vs T1', enabled: true }
  });
  check('setBanner with pin', setB.status === 200 && setB.json.banner.enabled === true && setB.json.banner.text.indexOf('DK vs T1') > -1,
    setB.status + ' ' + JSON.stringify(setB.json && setB.json.banner));
  const cfgB = await call(config, { url: '/api/config' });
  check('config GET exposes banner', cfgB.json && cfgB.json.banner.enabled === true && cfgB.json.banner.text.indexOf('DK vs T1') > -1);

  const bcDry = await call(config, {
    method: 'POST', url: '/api/config', headers: { 'x-admin-pin': PIN_HASH },
    body: { action: 'broadcast', title: '스모크 전체 알림', body: '이것은 미리보기입니다', dry: true }
  });
  check('broadcast dry run sends nothing', bcDry.status === 200 && bcDry.json.dryRun === true && bcDry.json.sent === 0 && bcDry.json.targets === 1,
    bcDry.status + ' ' + JSON.stringify(bcDry.json));
  check('dry broadcast not logged', !kv.get('dk:pushlog'), Array.from(kv.keys()).join(','));
  const bcNoTitle = await call(config, {
    method: 'POST', url: '/api/config', headers: { 'x-admin-pin': PIN_HASH },
    body: { action: 'broadcast', title: '', body: 'x', dry: true }
  });
  check('broadcast needs title', bcNoTitle.status === 400, bcNoTitle.status);

  const runNoPin = await call(config, { method: 'POST', url: '/api/config', body: { action: 'runCheck' } });
  check('admin runCheck needs pin', runNoPin.status === 401, runNoPin.status);

  const pushlogLib = require('../api/_lib/pushlog');
  for (let i = 0; i < 20; i++) {
    await pushlogLib.record({ at: new Date(Date.now() - i * 1000).toISOString(), type: 'solo', title: 'log ' + i, sent: 1, targets: 2 });
  }
  const kept = JSON.parse((kv.get('dk:pushlog') || {}).value || '[]');
  check('push log keeps 15', kept.length === 15, kept.length);
  check('push log newest first', kept[0].title === 'log 19' && kept[14].title === 'log 5', kept[0] && kept[0].title);
  check('push log skips zero sends', (await pushlogLib.record({ type: 'test', title: 'none', sent: 0, targets: 0 })) === null);
  const recentLog = await pushlogLib.recent(10);
  check('push log recent 10', recentLog.length === 10 && recentLog[0].title === 'log 19' && recentLog[9].title === 'log 10', recentLog.length);

  /* --- 7-0b. 병렬 푸시 발송: 450~530대를 순차로 보내면 15~20초 → 워커 풀로 1~2초 --- */
  const checkMod = require('../api/check');
  const pushMod = require('../api/_lib/push');
  const realSend = pushMod.send;
  let inflight = 0;
  let peak = 0;
  pushMod.send = async function (sub) {
    inflight++;
    if (inflight > peak) peak = inflight;
    await new Promise(function (r) { setTimeout(r, 20); });
    inflight--;
    if (sub.id === 'par-gone') return { status: 'gone' };
    if (sub.id === 'par-err') return { status: 'error', code: 500 };
    return { status: 'sent' };
  };
  const manySubs = [];
  for (let i = 0; i < 120; i++) manySubs.push({ id: 'par-' + i, prefs: { solo: ['doran'] } });
  manySubs.push({ id: 'par-gone', prefs: { solo: ['doran'] } });
  manySubs.push({ id: 'par-err', prefs: { solo: ['doran'] } });
  const savedDry = process.env.PUSH_DRY_RUN;
  delete process.env.PUSH_DRY_RUN;
  const parStart = Date.now();
  const parRes = await checkMod.broadcast(manySubs, function () { return true; }, { title: '병렬 발송 점검', body: 'b', kind: 'solo' }, false);
  const parMs = Date.now() - parStart;
  pushMod.send = realSend;
  if (savedDry !== undefined) process.env.PUSH_DRY_RUN = savedDry;
  check('broadcast parallel sends every target', parRes.targets === 122 && parRes.sent === 120 && parRes.gone.length === 1 && parRes.errors.length === 1,
        JSON.stringify({ targets: parRes.targets, sent: parRes.sent, gone: parRes.gone.length, errors: parRes.errors.length }));
  check('broadcast parallel keeps gone/error details', parRes.gone[0] === 'par-gone' && parRes.errors[0].id === 'par-err' && parRes.errors[0].code === 500,
        JSON.stringify({ gone: parRes.gone, errors: parRes.errors }));
  check('broadcast concurrency bounded (2~50)', peak > 1 && peak <= 50, 'peak ' + peak);
  check('broadcast parallel faster than sequential', parMs < 120 * 20 * 0.5, parMs + 'ms (순차라면 2400ms)');
  const parLog = JSON.parse((kv.get('dk:pushlog') || {}).value || '[]');
  check('broadcast parallel logged once', parLog[0].title === '병렬 발송 점검' && parLog[0].sent === 120 && parLog[0].targets === 122,
        JSON.stringify(parLog[0]));

  /* v3.38.1 — 410 Gone 구독 기억(dk:push:gone:{id} · 30일)
   * 이 기록이 있어야 앱이 브라우저에 남은 만료 구독을 다시 보내도 서버가 renew:true 로 알려 줍니다. */
  const goneRec = kv.get('dk:push:gone:par-gone');
  check('broadcast 410 records dk:push:gone', !!goneRec && !!JSON.parse(goneRec.value || '{}').at,
        goneRec && goneRec.value);
  const goneTtl = goneRec && goneRec.exp ? Math.round((goneRec.exp - Date.now()) / 1000) : 0;
  check('gone record kept 30 days', goneTtl > 29 * 24 * 3600 && goneTtl <= 30 * 24 * 3600, goneTtl + 's');
  check('sent subscription is not marked gone', !kv.has('dk:push:gone:par-0'), null);


  /* --- 7-1. 기기 1대 전용 테스트 알림 (POST /api/subscribe {action:'test'}) --- */
  const testSub = {
    endpoint: 'https://fcm.googleapis.com/wp/smoke-test-only-me',
    keys: { p256dh: p256dh, auth: auth }
  };
  const tStart = Date.now();
  const testOne = await call(subscribe, {
    method: 'POST', url: '/api/subscribe',
    body: { action: 'test', subscription: testSub, title: '도란 · 테스트 알림', body: '테스트 알림이에요.', lang: 'ko', delayMs: 120 }
  });
  const tElapsed = Date.now() - tStart;
  check('test push 200', testOne.status === 200 && testOne.json.ok === true && testOne.json.sent === true,
    testOne.status + ' ' + JSON.stringify(testOne.json));
  check('test push delay honored', testOne.json.delayMs === 120 && tElapsed >= 100, tElapsed + 'ms');
  check('test push is not a broadcast', testOne.json.broadcast === false && testOne.json.dryRun === true, JSON.stringify(testOne.json));
  const subsAfterTest = JSON.parse((kv.get('dk:subs') || {}).value || '[]');
  check('test push leaves subscriptions untouched', subsAfterTest.length === 1 &&
    !subsAfterTest.some(function (s) { return s.endpoint === testSub.endpoint; }), subsAfterTest.length);

  const testBadSub = await call(subscribe, {
    method: 'POST', url: '/api/subscribe', body: { action: 'test', subscription: { endpoint: 'http://nope', keys: { p256dh: 'a', auth: 'b' } } }
  });
  check('test push rejects http endpoint', testBadSub.status === 400, testBadSub.status);
  const testNoSub = await call(subscribe, { method: 'POST', url: '/api/subscribe', body: { action: 'test' } });
  check('test push needs subscription', testNoSub.status === 400, testNoSub.status);

  /* v3.67.28 — delayMs 상한을 15000 으로 올렸습니다(TEST_DELAY_MAX). 예전 5초 제한 검사는 아래 10초 테스트로 대신합니다. */
  const subSrc28a = fs.readFileSync(path.join(root, 'api/subscribe.js'), 'utf8');
  check('v3.67.28 TEST_DELAY_MAX 15000 상향', /const TEST_DELAY_MAX = 15000;/.test(subSrc28a), null);

  const testAgain = await call(subscribe, {
    method: 'POST', url: '/api/subscribe', body: { action: 'test', subscription: testSub, delayMs: 0 }
  });
  check('test push rate limited per device', testAgain.status === 429 && testAgain.json.error === 'too_many_requests',
    testAgain.status + ' ' + (testAgain.json && testAgain.json.error));

  delete process.env.VAPID_PUBLIC_KEY;
  delete process.env.VAPID_PRIVATE_KEY;
  const testNoVapid = await call(subscribe, {
    method: 'POST', url: '/api/subscribe',
    body: { action: 'test', subscription: { endpoint: 'https://fcm.googleapis.com/wp/smoke-test-b', keys: { p256dh: p256dh, auth: auth } } }
  });
  check('test push needs vapid', testNoVapid.status === 503 && testNoVapid.json.error === 'push_not_configured',
    testNoVapid.status + ' ' + (testNoVapid.json && testNoVapid.json.error));
  process.env.VAPID_PUBLIC_KEY = vapid.publicKey;
  process.env.VAPID_PRIVATE_KEY = vapid.privateKey;

  /* --- v3.67.28 🔔 [앱 닫고 10초 뒤 테스트] — delayMs 10000 이 잘리지 않고 그대로 기다렸다 발송 --- */
  {
    const t10Start = Date.now();
    const test10 = await call(subscribe, {
      method: 'POST', url: '/api/subscribe',
      body: { action: 'test', delayMs: 10000, title: '10초 뒤 테스트', body: '10초 뒤에 도착해요.',
              subscription: { endpoint: 'https://fcm.googleapis.com/wp/smoke-test-10s', keys: { p256dh: p256dh, auth: auth } } }
    });
    const t10Elapsed = Date.now() - t10Start;
    check('v3.67.28 delayMs 10000 이 잘리지 않고 적용(delayMs 10000 · 실제 10초 대기)',
      test10.json && test10.json.ok === true && test10.json.sent === true && test10.json.delayMs === 10000 && t10Elapsed >= 9800,
      (test10.json && test10.json.delayMs) + ' / ' + t10Elapsed + 'ms');
    check('v3.67.28 10초 테스트도 이 기기 1대 전용(broadcast:false · dryRun)',
      test10.json && test10.json.broadcast === false && test10.json.dryRun === true, JSON.stringify(test10.json));
  }

  /* --- 7-2. 만료(410 Gone) 구독 자동 재구독 (v3.38.1) ---
   * 서버: 테스트 발송이 410 이면 그 구독 id 를 30일 기억(dk:push:gone)하고 renew:true 로 답합니다.
   *       이미 만료된 구독을 POST /api/subscribe 로 다시 저장하려 하면 저장하지 않고 renew:true.
   * 앱(app.js): renew:true 를 받으면 기존 구독을 unsubscribe → 새 구독 → 다시 저장 및 테스트 발송 1회. */
  const goneEndpoint = 'https://fcm.googleapis.com/wp/smoke-test-gone';
  const goneSub = { endpoint: goneEndpoint, keys: { p256dh: p256dh, auth: auth } };
  const realSendGone = pushLib.send;
  pushLib.send = async function () { return { status: 'gone', code: 410 }; };
  const goneTest = await call(subscribe, {
    method: 'POST', url: '/api/subscribe',
    body: { action: 'test', subscription: goneSub, title: '만료 점검', delayMs: 0 }
  });
  pushLib.send = realSendGone;
  check('test push 410 → 502 gone', goneTest.status === 502 && goneTest.json && goneTest.json.status === 'gone',
    goneTest.status + ' ' + JSON.stringify(goneTest.json));
  check('test push 410 → renew flag', !!goneTest.json && goneTest.json.renew === true,
    goneTest.json && goneTest.json.renew);
  const goneId = pushLib.subId(goneEndpoint);
  const goneRec2 = kv.get('dk:push:gone:' + goneId);
  check('test push 410 recorded dk:push:gone', !!goneRec2, Array.from(kv.keys()).filter(function (k) { return k.indexOf('dk:push:gone:') === 0; }).join(','));

  const subsBeforeRenew = JSON.parse((kv.get('dk:subs') || {}).value || '[]').length;
  const renewRes = await call(subscribe, {
    method: 'POST', url: '/api/subscribe',
    body: { subscription: goneSub, prefs: { solo: ['doran'], official: true }, ua: 'smoke-gone' }
  });
  check('subscribe expired → renew:true', renewRes.status === 200 && renewRes.json && renewRes.json.ok === true &&
    renewRes.json.renew === true && renewRes.json.expired === true, renewRes.status + ' ' + JSON.stringify(renewRes.json));
  check('subscribe expired not stored', JSON.parse((kv.get('dk:subs') || {}).value || '[]').length === subsBeforeRenew,
    JSON.parse((kv.get('dk:subs') || {}).value || '[]').length + ' / ' + subsBeforeRenew);

  /* 만료 기록이 없는 새 구독은 그대로 저장됩니다(재구독 뒤 앱이 보내는 경우). */
  const freshEndpoint = 'https://fcm.googleapis.com/wp/smoke-test-renewed';
  const freshRes = await call(subscribe, {
    method: 'POST', url: '/api/subscribe',
    body: { subscription: { endpoint: freshEndpoint, keys: { p256dh: p256dh, auth: auth } }, prefs: { solo: ['doran'] }, ua: 'smoke-renewed' }
  });
  check('subscribe new endpoint after renew stores', freshRes.status === 200 && freshRes.json.ok === true &&
    freshRes.json.created === true && freshRes.json.renew !== true, JSON.stringify(freshRes.json));
  await call(subscribe, { method: 'DELETE', url: '/api/subscribe', body: { endpoint: freshEndpoint } });
  check('renew test leaves subscription count', JSON.parse((kv.get('dk:subs') || {}).value || '[]').length === subsBeforeRenew,
    JSON.parse((kv.get('dk:subs') || {}).value || '[]').length + ' / ' + subsBeforeRenew);

  /* 앱 코드가 서버의 renew:true 를 받아 실제로 재구독하는 배선이 남아 있는지(정적 확인) */
  const appPushSrc = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  check('app renew wiring present',
    /function renewPushSubscription\(/.test(appPushSrc) &&
    /res\.renew && allowRenew/.test(appPushSrc) &&
    /d\.renew === true \|\| d\.status === 'gone'/.test(appPushSrc) &&
    /syncPush\(true, true\)/.test(appPushSrc), null);
  const i18nPushSrc = fs.readFileSync(path.join(root, 'i18n.js'), 'utf8');
  check('i18n push renew notes in 10 languages',
    (i18nPushSrc.match(/'banner\.pushRenewNote':/g) || []).length === 10 &&
    (i18nPushSrc.match(/'banner\.pushRenewedNote':/g) || []).length === 10,
    (i18nPushSrc.match(/'banner\.pushRenewNote':/g) || []).length + '/' + (i18nPushSrc.match(/'banner\.pushRenewedNote':/g) || []).length);

  /* --- 8. 저장소 없을 때 구독 거절 --- */
  const child = require('child_process').spawnSync(process.execPath, ['-e', `
    delete process.env.UPSTASH_REDIS_REST_URL; delete process.env.KV_REST_API_URL; delete process.env.KV_REST_API_TOKEN; delete process.env.DK_ALLOW_MEMORY_STORE;
    const h = require(${JSON.stringify(path.join(root, 'api', 'subscribe.js'))});
    const {EventEmitter} = require('events');
    const req = new EventEmitter(); req.method='POST'; req.url='/api/subscribe'; req.headers={};
    req.body = JSON.stringify({subscription:{endpoint:'https://x.y/z',keys:{p256dh:'a',auth:'b'}},prefs:{solo:[],official:true}});
    const res = { setHeader(){}, status(c){this.code=c;return this;}, send(b){this.body=b;}, end(){}, code:0 };
    Promise.resolve(h(req,res)).then(()=>{ console.log('CODE '+res.code+' '+res.body); });
  `], { encoding: 'utf8', env: Object.assign({}, process.env) });
  check('subscribe without store → 503', /CODE 503 .*store_missing/.test(child.stdout || ''), (child.stdout || child.stderr || '').trim().split('\n').pop());

  /* --- 9. 디플러스 기아 공식 유튜브 (/api/dk-youtube) --- */
  const dkYtLib = require('../api/_lib/dk-youtube');
  const parsed = dkYtLib.parseFeed('<feed><entry><yt:videoId>abc12345678</yt:videoId><title>A &amp; B</title>' +
    '<published>2026-11-01T00:00:00+00:00</published><media:statistics views="123"/></entry></feed>');
  check('dk youtube rss parse', parsed.length === 1 && parsed[0].title === 'A & B' && parsed[0].views === 123,
    parsed[0] && parsed[0].title);
  check('dk youtube canonical thumb', parsed[0] && parsed[0].thumb === 'https://i.ytimg.com/vi/abc12345678/hqdefault.jpg',
    parsed[0] && parsed[0].thumb);
  const proxied = dkYtLib.parseProxy({ status: 'ok', items: [
    { title: 'A &amp; B', pubDate: '2026-11-16 06:00:15', link: 'https://www.youtube.com/watch?v=abc12345678',
      guid: 'yt:video:abc12345678', thumbnail: 'https://i4.ytimg.com/vi/abc12345678/hqdefault.jpg' }] });
  check('dk youtube proxy parse', proxied.length === 1 && proxied[0].id === 'abc12345678' &&
    proxied[0].published === '2026-11-16T06:00:15Z' && proxied[0].title === 'A & B',
    proxied[0] && (proxied[0].published + ' · ' + proxied[0].title));

  const dkYt = require('../api/dk-youtube');
  const dkLive = await call(dkYt, { url: '/api/dk-youtube?refresh=1' });
  check('dk youtube status 200', dkLive.status === 200, dkLive.status);
  check('dk youtube ok', dkLive.json && dkLive.json.ok === true, dkLive.json && dkLive.json.error);
  if (dkLive.json && String(dkLive.json.source || '').indexOf('youtube-') === 0) {
    const vids = dkLive.json.videos || [];
    check('dk youtube live videos 10', vids.length === 10, vids.length);
    check('dk youtube channel id', dkLive.json.channel && dkLive.json.channel.id === 'UCepHesz_5Lwr7qRaqjB-p1A',
      dkLive.json.channel && dkLive.json.channel.id);
    check('dk youtube video fields', vids.length > 0 && vids.every(function (v) {
      return /^[-\w]{11}$/.test(v.id) && v.title &&
        /^https:\/\/www\.youtube\.com\/watch\?v=/.test(v.url) &&
        /^https:\/\/i\.ytimg\.com\//.test(v.thumb) &&
        isFinite(Date.parse(v.published));
    }), vids[0] && vids[0].title);
    check('dk youtube sorted newest first',
      vids.every(function (v, i) { return i === 0 || Date.parse(vids[i - 1].published) >= Date.parse(v.published); }),
      vids[0] && vids[0].published);
  } else {
    check('dk youtube degrades to snapshot', dkLive.json && dkLive.json.source === 'snapshot' && dkLive.json.stale === true,
      dkLive.json && dkLive.json.detail);
  }

  const dkCache = await call(dkYt, { url: '/api/dk-youtube' });
  check('dk youtube cache served', dkCache.json && dkCache.json.servedFrom === 'cache', dkCache.json && dkCache.json.servedFrom);

  /* RSS 장애 시 스냅샷 폴백 */
  const savedFetch = global.fetch;
  global.fetch = async function () { throw new Error('network down'); };
  const dkDown = await call(dkYt, { url: '/api/dk-youtube?refresh=1' });
  global.fetch = savedFetch;
  check('dk youtube fallback 200', dkDown.status === 200, dkDown.status);
  check('dk youtube fallback snapshot', dkDown.json && dkDown.json.ok === true && dkDown.json.source === 'snapshot' && dkDown.json.stale === true,
    dkDown.json && (dkDown.json.source + ' · ' + dkDown.json.detail));
  check('dk youtube fallback has videos', dkDown.json && Array.isArray(dkDown.json.videos) && dkDown.json.videos.length >= 6,
    dkDown.json && dkDown.json.videos && dkDown.json.videos.length);

  /* --- 9-1. 유튜브 차단 채널(블랙리스트 · 비하·렉카 3개) ---
   * 피드·프록시·스냅샷·캐시 어느 길로도 차단 채널 영상이 응답에 나가면 안 됩니다. */
  const blk = require('../api/_lib/video-blocklist');
  const BLOCKED_IDS = ['UCM81CAJ2_Y42-bvK1OQnAAA', 'UCWi8CHiFIIs6GPzm-HE0MAg', 'UCFrKhWvZ8oeJQTNP5ZabgJw'];
  check('blocklist has the 3 channels', blk.BLOCKED_YT_CHANNELS.length === 3 &&
    BLOCKED_IDS.every(function (id) { return blk.BLOCKED_YT_CHANNELS.some(function (c) { return c.id === id; }); }),
    blk.BLOCKED_YT_CHANNELS.map(function (c) { return c.name + ' ' + c.id; }).join(' | '));
  check('blocklist matches channelId', BLOCKED_IDS.every(function (id) { return !!blk.isBlockedChannel(id); }));
  check('blocklist matches channel name', ['정글선생 진 영준', '정글선생', '최텐텐', '궁복동 유튜브', '궁복동'].every(function (n) {
    return !!blk.isBlockedChannel({ channel: n });
  }));
  check('blocklist matches oEmbed author · handle',
    !!blk.isBlockedChannel({ author: '최텐텐', authorUrl: 'https://www.youtube.com/@최텐텐' }) &&
    !!blk.isBlockedChannel({ authorUrl: 'https://www.youtube.com/@%EC%A7%84%EC%98%81%EC%A4%80' }), '진영준 퍼센트 인코딩 URL');
  check('blocklist keeps DK channels', !blk.isBlockedChannel('UCepHesz_5Lwr7qRaqjB-p1A') &&
    !blk.isBlockedChannel({ author: '릿인사이트 | DK Insight', authorUrl: 'https://www.youtube.com/@DplusKia-Insight' }) &&
    !blk.isBlockedChannel({ channel: 'Dplus Kia' }) && !blk.isBlockedChannel({ channel: '쇼메이커 ShowMaker' }) &&
    !blk.isBlockedChannel({ author: 'T1' }));

  const blkFeed = '<feed><entry><yt:videoId>abc12345678</yt:videoId><yt:channelId>UCWi8CHiFIIs6GPzm-HE0MAg</yt:channelId>' +
    '<title>렉카 영상</title><published>2026-12-06T00:00:00+00:00</published>' +
    '<author><name>최텐텐</name><uri>https://www.youtube.com/channel/UCWi8CHiFIIs6GPzm-HE0MAg</uri></author></entry></feed>';
  check('feed parser drops blocked channel', dkYtLib.parseFeed(blkFeed).length === 0, dkYtLib.parseFeed(blkFeed).length);
  check('proxy parser drops blocked feed', dkYtLib.parseProxy({ status: 'ok', feed: { author: '궁복동 유튜브' },
    items: [{ title: 'x', pubDate: '2026-12-06 00:00:00', guid: 'yt:video:abc12345678',
      link: 'https://www.youtube.com/watch?v=abc12345678' }] }, 10, 'UCFrKhWvZ8oeJQTNP5ZabgJw').length === 0);
  let blockedFetchRefused = false;
  try { await dkYtLib.fetchChannel('UCM81CAJ2_Y42-bvK1OQnAAA', { max: 1 }); }
  catch (e) { blockedFetchRefused = /blocked channel/.test(String(e && e.message)); }
  check('fetchChannel refuses a blocked channel', blockedFetchRefused);

  const blockedIn = function (body) {
    const vids = (body && Array.isArray(body.videos)) ? body.videos : [];
    const pl = (body && Array.isArray(body.players)) ? body.players : [];
    return vids.filter(function (v) { return !!blk.isBlockedVideo(v); }).length +
      pl.reduce(function (n, p) { return n + (p.videos || []).filter(function (v) { return !!blk.isBlockedVideo(v); }).length; }, 0);
  };
  check('dk youtube live has no blocked channel', !!dkLive.json && blockedIn(dkLive.json) === 0, blockedIn(dkLive.json));
  check('dk youtube snapshot has no blocked channel', !!dkDown.json && blockedIn(dkDown.json) === 0, blockedIn(dkDown.json));
  check('response filter drops blocked videos from cache · snapshot', (function () {
    const f = blk.filterFeed({ videos: [{ id: 'a', channel: '최텐텐' }, { id: 'b', channel: 'Dplus Kia' }],
      players: [{ key: 'showmaker', title: '쇼메이커 ShowMaker', videos: [{ id: 'c', channel: '궁복동 유튜브' }, { id: 'd' }] }] });
    return f.videos.length === 1 && f.videos[0].id === 'b' && f.players[0].videos.length === 1 && f.players[0].videos[0].id === 'd';
  })());

  /* data.js 영상 아카이브(DK_VIDEOS · DK_INSIGHT)에 차단 채널이 섞이지 않았는지 — 브라우저 데이터를 그대로 읽습니다 */
  const vm = require('vm');
  const dataSrc = fs.readFileSync(path.join(root, 'data.js'), 'utf8');
  let dataVars = null;
  try {
    dataVars = vm.runInNewContext(dataSrc +
      '\n;({ videos: typeof DK_VIDEOS === "undefined" ? [] : DK_VIDEOS, insight: typeof DK_INSIGHT === "undefined" ? null : DK_INSIGHT })',
      { window: {}, document: {}, console: console }, { timeout: 5000 });
  } catch (e) { dataVars = null; }
  check('video archive loads (DK_VIDEOS)', !!dataVars && Array.isArray(dataVars.videos) && dataVars.videos.length > 0,
    dataVars && dataVars.videos && dataVars.videos.length);
  check('video archive has no blocked channel', !!dataVars &&
    dataVars.videos.every(function (v) { return !blk.isBlockedVideo(v); }) &&
    !blk.isBlockedChannel(dataVars.insight && dataVars.insight.name),
    dataVars && dataVars.insight && dataVars.insight.name);

  /* 앱(app.js) 차단 목록이 서버 목록과 같은지 — '＋ 내 링크 추가' 가드가 옛 목록으로 남지 않게 */
  const appSrc = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const appIds = (appSrc.match(/UC[A-Za-z0-9_-]{22}/g) || []).filter(function (v, i, a) { return a.indexOf(v) === i; });
  check('app.js keeps the same blocked channel ids', BLOCKED_IDS.every(function (id) { return appIds.indexOf(id) > -1; }) &&
    appIds.length === BLOCKED_IDS.length, appIds.join(','));
  check('app.js add-link guard is wired', /function ytBlockedBy/.test(appSrc) && /T\('addLink\.blocked'/.test(appSrc) &&
    /ytBlockedBy\(meta\.author, meta\.authorUrl\)/.test(appSrc));
  const i18nSrc = fs.readFileSync(path.join(root, 'i18n.js'), 'utf8');
  check('i18n addLink.blocked in 10 languages', (i18nSrc.match(/'addLink\.blocked':/g) || []).length === 10,
    (i18nSrc.match(/'addLink\.blocked':/g) || []).length);

  /* --- 8-1. 선수별 방송·공지 알림(prefs.show, v3.20.0) ---
   * show 목록을 보낸 기기는 그 선수만 받고, 예전 기기(show 없음)는 지금처럼 모든 선수를 받습니다. */
  const ecdh2 = crypto.createECDH('prime256v1');
  ecdh2.generateKeys();
  const endpoint2 = 'https://fcm.googleapis.com/wp/smoke-test-endpoint-show';
  const subB = await call(subscribe, {
    method: 'POST', url: '/api/subscribe',
    body: {
      subscription: { endpoint: endpoint2, keys: { p256dh: ecdh2.getPublicKey().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') } },
      prefs: { solo: ['doran'], official: true, live: true, notice: true, show: ['doran', 'bogus'] },
      ua: 'smoke-show'
    }
  });
  check('subscribe keeps per-player show list', JSON.stringify(subB.json.prefs.show) === '["doran"]',
        JSON.stringify(subB.json.prefs));
  check('subscribe counts both devices', subB.json.total === 2, subB.json.total);

  /* 새 방송 2건: 스매쉬(show 목록에 없음) · 도란(show 목록에 있음) */
  /* v3.67.53b — 앞 기준선(run1)의 도란 방송은 broadNo 1 이었고 꺼졌다가 다시 켜진 '새 방송'이므로 새 번호를 씁니다.
   *  (같은 broadNo 를 다시 보내면 같은 방송으로 보고 재알림을 막는 게 정상) */
  streamState.soop['tlsrmawo'] = { title: 'DK Smash', viewers: 210, startedAt: '2026-11-27 17:10:00', broadNo: 299719651 };
  streamState.soop['choi15778'] = { title: '도란 방송', viewers: 900, startedAt: '2026-11-27 17:12:00', broadNo: 299719650 };
  const showRun = await call(checkFn, { url: '/api/check?only=live&dry=1&fresh=1&token=smoke-secret' });
  const smLv = (showRun.json.live.pushes || []).filter(function (p) { return p.player === 'smash'; })[0];
  const drLv = (showRun.json.live.pushes || []).filter(function (p) { return p.player === 'doran'; })[0];
  check('live push skips muted player (prefs.show)', !!smLv && smLv.targets === 1, smLv && smLv.targets);
  check('live push reaches both devices for shown player', !!drLv && drLv.targets === 2, drLv && drLv.targets);

  /* 방송국 공지도 같은 규칙 — 스매쉬 새 공지는 show 목록 기기로 가지 않고,
   * show 목록에 든 도란 공지는 두 기기 모두 받습니다. */
  /* (v3.57.1 — 앞 테스트가 스매쉬 199293067 · 도란 214782487 까지 따라잡았으므로 그보다 큰 번호) */
  streamState.notices['tlsrmawo'].unshift({ title_no: 214000001, title_name: '스매쉬 새 공지', reg_date: '2026-12-08 16:10:00' });
  streamState.notices['choi15778'].unshift({ title_no: 214900001, title_name: '도란 새 공지', reg_date: '2026-12-08 16:12:00' });
  const showNotice = await call(checkFn, { url: '/api/check?only=notices&dry=1&fresh=1&token=smoke-secret' });
  const smNt = (showNotice.json.notices.pushes || []).filter(function (p) { return p.player === 'smash'; })[0];
  const drNt = (showNotice.json.notices.pushes || []).filter(function (p) { return p.player === 'doran'; })[0];
  check('notice push skips player not in prefs.show', !!smNt && smNt.targets === 1, smNt && smNt.targets);
  check('notice push reaches both devices for shown player', !!drNt && drNt.targets === 2, drNt && drNt.targets);


  /* --- 9. 기록실 FAN CHEER (v3.32.0 · /api/cheer) --- */
  const cheerFn = require('../api/cheer');
  const PIN2 = PIN_HASH;
  const fcPost = function (body, headers) {
    return call(cheerFn, { method: 'POST', url: '/api/cheer', headers: headers || {}, body: body });
  };
  const fcGet = function (url, headers) {
    return call(cheerFn, { url: '/api/cheer' + url, headers: headers || {} });
  };
  let ipN = 10;
  const nextIp = function () { ipN++; return '10.0.0.' + ipN; };

  const c1 = await fcPost({ action: 'post', player: 'doran', nick: '', text: '오늘도 탑에서 화이팅!', lang: 'ko', device: 'dev-a', bookConsent: false }, { 'x-forwarded-for': nextIp() });
  check('cheer post ok', c1.status === 200 && c1.json.ok && c1.json.item && c1.json.item.nick === null, c1.status + ' ' + JSON.stringify(c1.json && c1.json.error));
  check('cheer post counts', !!c1.json.counts && c1.json.counts.players.doran === 1 && c1.json.counts.today === 1, JSON.stringify(c1.json && c1.json.counts));
  const idA = c1.json.item && c1.json.item.id;

  const cNick = await fcPost({ action: 'post', player: 'doran', nick: '운영자', text: '안녕', device: 'dev-x' }, { 'x-forwarded-for': nextIp() });
  check('cheer rejects reserved nickname', cNick.status === 400 && cNick.json.error === 'nick_reserved', cNick.json && cNick.json.error);

  const cEmoji = await fcPost({ action: 'post', player: 'doran', nick: '🎂🎂', text: '안녕', device: 'dev-y' }, { 'x-forwarded-for': nextIp() });
  check('cheer rejects emoji-only nickname', cEmoji.status === 400 && cEmoji.json.error === 'nick_blank', cEmoji.json && cEmoji.json.error);

  const cLong = await fcPost({ action: 'post', player: 'doran', nick: '팬', text: '가'.repeat(301), device: 'dev-z' }, { 'x-forwarded-for': nextIp() });
  check('cheer rejects over 300 chars', cLong.status === 400 && cLong.json.error === 'length', cLong.json && cLong.json.error);

  const cLink = await fcPost({ action: 'post', player: 'doran', nick: '팬', text: '여기로 오세요 https://t.me/abc', device: 'dev-l' }, { 'x-forwarded-for': nextIp() });
  check('cheer blocks links', cLink.status === 400 && cLink.json.error === 'link', cLink.json && cLink.json.error);

  const cCd = await fcPost({ action: 'post', player: 'doran', nick: '팬', text: '연속 두 번째', device: 'dev-a' }, { 'x-forwarded-for': '10.0.0.11' });
  check('cheer 1-minute cooldown', cCd.status === 429 && cCd.json.error === 'cooldown', cCd.status + ' ' + (cCd.json && cCd.json.error));

  /* v3.33.0 — 🎂 생일 태그는 전 선수 상시 허용(2026-12-06 수아 님). 도란 생일(7.22)이 한참 지나도 그대로 저장됩니다. */
  const c2 = await fcPost({ action: 'post', player: 'doran', nick: '티밀리', text: '생일 축하해요! 🎂 300자까지 넉넉히 쓸 수 있네요.', lang: 'ko', device: 'dev-b', bookConsent: true, bookType: 'birthday' }, { 'x-forwarded-for': nextIp() });
  check('cheer birthday tag always allowed', c2.status === 200 && c2.json.item.bookType === 'birthday' && c2.json.bookAdjusted === false, c2.status + ' ' + JSON.stringify(c2.json && c2.json.item));
  const idB = c2.json.item && c2.json.item.id;

  /* 🏆 데뷔 기념 태그는 진행 중인 서포트 메시지북 마감(12.22)까지 열려 있습니다 — 쇼메이커로 확인 */
  const c3 = await fcPost({ action: 'post', player: 'showmaker', nick: '', text: '데뷔 기념 축하해요 🏆', device: 'dev-c', bookConsent: true, bookType: 'debut' }, { 'x-forwarded-for': nextIp() });
  check('cheer debut book type inside window', c3.status === 200 && c3.json.item.bookType === 'debut', c3.status + ' ' + JSON.stringify(c3.json && c3.json.item));
  const idS = c3.json.item && c3.json.item.id;

  const c3d = await fcPost({ action: 'post', player: 'doran', nick: '도토리단', text: '데뷔 기념일 축하해요! 🏆', device: 'dev-c2', bookConsent: false }, { 'x-forwarded-for': nextIp() });
  check('cheer post without consent has no badge', c3d.status === 200 && c3d.json.item.bookType === null, c3d.status);
  const idC = c3d.json.item && c3d.json.item.id;

  const listNew = await fcGet('?player=doran&sort=new&offset=0&limit=20');
  check('cheer list newest first', listNew.status === 200 && listNew.json.items.length === 3 && listNew.json.items[0].id === idC && listNew.json.items[2].id === idA,
    listNew.json && listNew.json.items.map(function (i) { return i.id; }).join(','));
  check('cheer list total', listNew.json.total === 3 && listNew.json.remaining === 0, JSON.stringify({ total: listNew.json.total, remaining: listNew.json.remaining }));
  check('cheer list hides nickname field for anonymous', listNew.json.items[2].nick === null, JSON.stringify(listNew.json.items[2]));
  check('cheer list general has no badge', listNew.json.items[2].bookType === null, JSON.stringify(listNew.json.items[2].bookType));

  const counts = await fcGet('?counts=1');
  check('cheer counts endpoint', counts.json.ok && counts.json.counts.players.doran === 3 && counts.json.counts.players.showmaker === 1 && counts.json.counts.total === 4, JSON.stringify(counts.json && counts.json.counts));

  const h1 = await fcPost({ action: 'heart', player: 'doran', id: idA, device: 'dev-a' });
  check('cheer heart on', h1.json.ok && h1.json.on === true && h1.json.hearts === 1, JSON.stringify(h1.json));
  const h2 = await fcPost({ action: 'heart', player: 'doran', id: idA, device: 'dev-a' });
  check('cheer heart toggles off', h2.json.ok && h2.json.on === false && h2.json.hearts === 0, JSON.stringify(h2.json));
  const h3 = await fcPost({ action: 'heart', player: 'doran', id: idA, device: 'dev-h' });
  check('cheer heart other device', h3.json.ok && h3.json.hearts === 1, JSON.stringify(h3.json));

  const hot = await fcGet('?player=doran&sort=hot&offset=0&limit=2');
  check('cheer popular sort respects hearts', hot.json.ok && hot.json.items[0].id === idA, hot.json && hot.json.items.map(function (i) { return i.id; }).join(','));

  const rNoDetail = await fcPost({ action: 'report', player: 'doran', id: idA, reason: 'other', detail: '', device: 'dev-r0' });
  check('cheer report other needs detail', rNoDetail.status === 400 && rNoDetail.json.error === 'detail', rNoDetail.status);
  const r1 = await fcPost({ action: 'report', player: 'doran', id: idA, reason: 'spam', device: 'dev-r1' }, { 'x-forwarded-for': nextIp() });
  check('cheer report accepted', r1.json.ok && r1.json.count === 1 && r1.json.hidden === false, JSON.stringify(r1.json));
  const rDup = await fcPost({ action: 'report', player: 'doran', id: idA, reason: 'spam', device: 'dev-r1' }, { 'x-forwarded-for': nextIp() });
  check('cheer report duplicate blocked per device', rDup.json.ok && rDup.json.duplicate === true && rDup.json.count === 1, JSON.stringify(rDup.json));
  await fcPost({ action: 'report', player: 'doran', id: idA, reason: 'abuse', device: 'dev-r2' }, { 'x-forwarded-for': nextIp() });
  const r3 = await fcPost({ action: 'report', player: 'doran', id: idA, reason: 'inappropriate', device: 'dev-r3' }, { 'x-forwarded-for': nextIp() });
  check('cheer 3 reports auto-hide', r3.json.ok && r3.json.count === 3 && r3.json.hidden === true, JSON.stringify(r3.json));

  const listHidden = await fcGet('?player=doran&sort=new&offset=0&limit=20');
  check('cheer hidden post leaves public list', listHidden.json.ok && listHidden.json.total === 2 && listHidden.json.items.every(function (i) { return i.id !== idA; }),
    listHidden.json && (listHidden.json.total + ' / ' + listHidden.json.items.map(function (i) { return i.id; }).join(',')));
  check('cheer public payload hides status/reports', listHidden.json.items.every(function (i) { return !('status' in i) && !('reports' in i) && !('device' in i); }), null);

  const adminNo = await fcGet('?admin=reports&status=all');
  check('cheer admin requires pin', adminNo.status === 401 && adminNo.json.error === 'pin_required', adminNo.status);
  const adminRep = await fcGet('?admin=reports&status=all', { 'x-admin-pin': PIN2 });
  check('cheer report queue counts', adminRep.json.ok && adminRep.json.counts.hidden === 1 && adminRep.json.counts.pending === 0,
    JSON.stringify(adminRep.json && adminRep.json.counts));
  const adminRepPending = await fcGet('?admin=reports&status=hidden', { 'x-admin-pin': PIN2 });
  check('cheer report queue filter hidden', adminRepPending.json.reports.length === 1 && adminRepPending.json.reports[0].id === idA && adminRepPending.json.reports[0].count === 3,
    JSON.stringify(adminRepPending.json.reports && adminRepPending.json.reports[0]));

  const bookAll = await fcGet('?admin=book&player=all&type=all', { 'x-admin-pin': PIN2 });
  /* v3.35.0 — 메시지북은 '동의 체크'가 아니라 안내 버전으로 판단합니다.
   * X-App-Version 없이 등록된 기존 글은 pre-v3.35 로 남아 소급 수록에서 빠집니다. */
  check('cheer book excludes pre-v3.35 posts', bookAll.json.total === 0 && bookAll.json.summary.all === 4 && bookAll.json.summary.excluded.preprint === 3,
    JSON.stringify({ total: bookAll.json.total, summary: bookAll.json.summary }));
  check('cheer book carries notice snapshot', bookAll.json.snapshotAt && bookAll.json.noticeVersion === 'v3.35', JSON.stringify({ at: bookAll.json.snapshotAt, nv: bookAll.json.noticeVersion }));
  const bookDebut = await fcGet('?admin=book&player=showmaker&type=debut', { 'x-admin-pin': PIN2 });
  check('cheer book filter by type (pre excluded)', bookDebut.json.total === 0 && bookDebut.json.items.length === 0, JSON.stringify(bookDebut.json));
  const bookKanavi = await fcGet('?admin=book&player=kanavi&type=all', { 'x-admin-pin': PIN2 });
  check('cheer book filter by player', bookKanavi.json.total === 0, bookKanavi.json.total);

  /* --- 9a-3. v3.48.0 입덕 계기 관리(숨김·복구·책에 담기) · 앙케이트 선수별 집계 --- */
  const stNoPin = await fcGet('?admin=book&player=all&type=all&all=1');
  check('story admin list needs PIN', stNoPin.status === 401 && stNoPin.json.error === 'pin_required', stNoPin.status);

  /* 입덕 계기 두 편 — 기기·IP·쿨다운 키가 응원과 분리되어 바로 이어 쓸 수 있어야 합니다. */
  const st1 = await fcPost({ action: 'story', player: 'doran', nick: '도토리단', text: '도란 선수 솔로랭크 방송으로 입덕했어요.', lang: 'ko', device: 'st-dev-1' }, { 'x-forwarded-for': nextIp() });
  check('story post ok', st1.status === 200 && st1.json.ok && st1.json.item && st1.json.storyTotal === 1, st1.status + ' ' + JSON.stringify(st1.json && st1.json.error));
  const st1id = st1.json.item && st1.json.item.id;
  const st2 = await fcPost({ action: 'story', player: 'doran', nick: 'NightTide', text: 'I came for the solo queue streams and stayed for the team.', lang: 'en', device: 'st-dev-2' }, { 'x-forwarded-for': nextIp() });
  check('story second post ok', st2.status === 200 && st2.json.storyTotal === 2, st2.status + ' ' + JSON.stringify(st2.json && st2.json.storyTotal));
  const st2id = st2.json.item && st2.json.item.id;
  const st3 = await fcPost({ action: 'story', player: 'smash', nick: '小鹿', text: '第一次看比赛就是 Smash 上场的那天。', lang: 'zh', device: 'st-dev-3' }, { 'x-forwarded-for': nextIp() });
  check('story other player ok', st3.status === 200 && st3.json.storyTotal === 1, st3.status);
  const st3id = st3.json.item && st3.json.item.id;

  const bookSt = await fcGet('?admin=book&player=all&type=all&all=1', { 'x-admin-pin': PIN2 });
  check('admin book carries stories · storyTotal · poll', Array.isArray(bookSt.json.stories) && bookSt.json.stories.length === 3 &&
    bookSt.json.storyTotal === 3 && !!bookSt.json.poll && Array.isArray(bookSt.json.poll.weeks), JSON.stringify({ n: bookSt.json.stories && bookSt.json.stories.length, t: bookSt.json.storyTotal }));
  const bookStItem = (bookSt.json.stories || []).filter(function (x) { return x.id === st2id; })[0];
  check('admin story fields', !!bookStItem && bookStItem.player === 'doran' && bookStItem.nick === 'NightTide' &&
    bookStItem.lang === 'en' && bookStItem.status === 'active' && bookStItem.bookInclude === true &&
    /^\d{4}-\d{2}-\d{2}T/.test(bookStItem.createdAt || '') && !('dev' in bookStItem), JSON.stringify(bookStItem));
  check('admin story list carries tr slot', bookStItem && bookStItem.tr === null, bookStItem && bookStItem.tr);
  const stPlayer = await fcGet('?admin=book&player=all&type=all&all=1&storyPlayer=smash', { 'x-admin-pin': PIN2 });
  check('admin story storyPlayer filter', stPlayer.json.stories.length === 1 && stPlayer.json.stories[0].id === st3id, stPlayer.json.stories.length);

  /* 숨김 — 앱 공개 목록(book=1)과 공개 편수에서 동시에 빠져야 합니다. */
  const hide = await fcPost({ action: 'story_hide', id: st2id, player: 'doran' }, { 'x-admin-pin': PIN2 });
  check('story hide ok', hide.status === 200 && hide.json.ok && hide.json.hidden === true && hide.json.item.status === 'hidden' && hide.json.storyTotal === 1,
    hide.status + ' ' + JSON.stringify(hide.json && hide.json.item));
  check('story hide records operator + time', hide.json.item.hiddenBy === 'operator' && !!hide.json.item.hiddenAt && hide.json.item.bookInclude === false,
    JSON.stringify(hide.json.item));
  const pubAfterHide = await fcGet('?book=1&player=doran');
  check('hidden story leaves public list', pubAfterHide.json.ok && pubAfterHide.json.stories.length === 1 && pubAfterHide.json.stories.every(function (s) { return s.id !== st2id; }) && pubAfterHide.json.storyTotal === 1,
    JSON.stringify({ n: pubAfterHide.json.stories.length, t: pubAfterHide.json.storyTotal }));
  const hideAgain = await fcPost({ action: 'story_hide', id: st2id, player: 'doran' }, { 'x-admin-pin': PIN2 });
  check('story hide is idempotent (count stays)', hideAgain.json.ok && hideAgain.json.already === true && hideAgain.json.storyTotal === 1, JSON.stringify(hideAgain.json));
  const noPinHide = await fcPost({ action: 'story_hide', id: st2id, player: 'doran' });
  check('story hide needs PIN', noPinHide.status === 401, noPinHide.status);

  /* 책에 담기 토글 — 숨김 글이 아닌 글에서만 의미가 있으니 복구 뒤 확인합니다. */
  const restoreSt = await fcPost({ action: 'story_restore', id: st2id, player: 'doran' }, { 'x-admin-pin': PIN2 });
  check('story restore ok', restoreSt.status === 200 && restoreSt.json.hidden === false && restoreSt.json.item.status === 'active' && restoreSt.json.storyTotal === 2,
    JSON.stringify({ h: restoreSt.json.hidden, t: restoreSt.json.storyTotal }));
  const pubAfterRestore = await fcGet('?book=1&player=doran');
  check('restored story returns to app', pubAfterRestore.json.stories.length === 2 && pubAfterRestore.json.storyTotal === 2, pubAfterRestore.json.stories.length);

  const unbook = await fcPost({ action: 'story_book', id: st1id, player: 'doran', include: false }, { 'x-admin-pin': PIN2 });
  check('story book toggle off', unbook.status === 200 && unbook.json.item.bookInclude === false && unbook.json.item.status === 'active', JSON.stringify(unbook.json.item));
  const bookOff = await fcGet('?admin=book&player=all&type=all&all=1', { 'x-admin-pin': PIN2 });
  const offItem = (bookOff.json.stories || []).filter(function (x) { return x.id === st1id; })[0];
  check('book toggle reflected in admin list', !!offItem && offItem.bookInclude === false && bookOff.json.storyScanner.excluded === 1, JSON.stringify(bookOff.json.storyScanner));
  const rebook = await fcPost({ action: 'story_book', id: st1id, player: 'doran', include: true }, { 'x-admin-pin': PIN2 });
  check('story book toggle back on', rebook.json.item.bookInclude === true, JSON.stringify(rebook.json.item));
  const bookMissing = await fcPost({ action: 'story_book', id: 'nope-nope', include: false }, { 'x-admin-pin': PIN2 });
  check('story book unknown id → 404', bookMissing.status === 404 && bookMissing.json.error === 'not_found', bookMissing.status);

  /* 이번 주 팬 앙케이트 — v3.51.1 선수별 완전 분리.
   *  · book=1·투표 응답의 poll 은 '그 선수' 표만(counts/total/mine) — 다른 선수·전체 합산이 섞이지 않음
   *  · 같은 기기도 선수마다 따로 1표(5인 각각 투표 가능) · 칸을 바꾸면 그 선수의 이전 표만 빠짐
   *  · 관리자(bpollAdmin)는 주차 합계(total) + 선수별(players) + 미지정(unassigned)을 그대로 */
  const pv1 = await fcPost({ action: 'bpoll', player: 'doran', chip: 2, device: 'poll-dev-1' }, { 'x-forwarded-for': nextIp() });
  check('bpoll vote with player counted', pv1.status === 200 && pv1.json.ok && pv1.json.counted === true && pv1.json.player === 'doran' &&
    pv1.json.poll.player === 'doran' && pv1.json.poll.counts[1] === 1 && pv1.json.poll.total === 1 && pv1.json.poll.mine === 2,
    JSON.stringify(pv1.json && pv1.json.poll));
  const pv2 = await fcPost({ action: 'bpoll', player: 'doran', chip: 2, device: 'poll-dev-2' }, { 'x-forwarded-for': nextIp() });
  const pv3 = await fcPost({ action: 'bpoll', player: 'smash', chip: 1, device: 'poll-dev-3' }, { 'x-forwarded-for': nextIp() });
  /* 스매쉬 탭 응답에는 도란·자기 표가 섞이지 않습니다(도란 2표 · 스매쉬 1표). */
  check('bpoll player tab shows only that player', pv3.json.poll.total === 1 && pv3.json.poll.counts[0] === 1 && pv3.json.poll.counts[1] === 0,
    JSON.stringify({ doran: pv2.json.poll, smash: pv3.json.poll }));
  /* 같은 기기가 칸만 바꾸면 그 선수의 이전 칸 −1 · 새 칸 +1 */
  const pvMove = await fcPost({ action: 'bpoll', player: 'doran', chip: 4, device: 'poll-dev-1' }, { 'x-forwarded-for': nextIp() });
  check('bpoll chip change moves only that player vote', pvMove.json.poll.total === 2 && pvMove.json.poll.counts[1] === 1 && pvMove.json.poll.counts[3] === 1,
    JSON.stringify(pvMove.json.poll.counts));
  /* 같은 기기가 다른 선수에게도 따로 1표 — 이전 선수 표는 그대로 남습니다. */
  const pvWho = await fcPost({ action: 'bpoll', player: 'kanavi', chip: 4, device: 'poll-dev-1' }, { 'x-forwarded-for': nextIp() });
  check('bpoll same device votes per player', pvWho.json.poll.total === 1 && pvWho.json.poll.counts[3] === 1 && pvWho.json.poll.mine === 4,
    JSON.stringify(pvWho.json.poll));
  const pvDoranAfter = await fcGet('?book=1&player=doran&device=poll-dev-1', {});
  check('other player tab is untouched', pvDoranAfter.json.poll.total === 2 && pvDoranAfter.json.poll.mine === 4 && pvDoranAfter.json.poll.player === 'doran',
    JSON.stringify(pvDoranAfter.json && pvDoranAfter.json.poll));
  /* 한 기기로 5인 모두 투표 — 각자 1표씩 독립 */
  for (const p of ['showmaker', 'delight']) {
    await fcPost({ action: 'bpoll', player: p, chip: 2, device: 'poll-dev-1' }, { 'x-forwarded-for': nextIp() });
  }
  const five = {};
  for (const p of ['doran', 'kanavi', 'showmaker', 'smash', 'delight']) {
    five[p] = (await fcGet('?book=1&player=' + p + '&device=poll-dev-1', {})).json.poll;
  }
  check('one device can vote for all five players', five.doran.total === 2 && five.kanavi.total === 1 && five.showmaker.total === 1 &&
    five.delight.total === 1 && five.doran.mine === 4 && five.kanavi.mine === 4 && five.showmaker.mine === 2 && five.delight.mine === 2 &&
    five.doran.counts[1] === 1 && five.smash.counts[0] === 1, JSON.stringify(five));

  /* P5(선수 문항) — 보기는 고른 선수의 책에서 본인을 뺀 나머지 4명 */
  const cheerNow = require('../api/_lib/cheer');
  /* 다섯 문항 모두 4지선다 — 2026-W46~W50 이 Q1~Q5 를 차례로 덮습니다. */
  const weekOpts = [];
  for (const w of ['2026-W46', '2026-W47', '2026-W48', '2026-W49', '2026-W50']) {
    weekOpts.push((await cheerNow.bpollWeek(w)).opts);
  }
  check('bpoll every question has four options', weekOpts.join(',') === '4,4,4,4,4' &&
    cheerNow.bpollPlayerOpts('doran').join(',') === 'kanavi,showmaker,smash,delight' &&
    cheerNow.bpollPlayerOpts('kanavi').join(',') === 'doran,showmaker,smash,delight' &&
    cheerNow.bpollPlayerOpts('delight').join(',') === 'doran,kanavi,showmaker,smash' &&
    cheerNow.bpollPlayerOpts('doran').length === 4 && cheerNow.bpollPlayerOpts('').length === 0,
    weekOpts.join(',') + ' | ' + cheerNow.bpollPlayerOpts('doran').join(','));
  const curIdx = cheerNow.bpollIdx();
  const idxFive = curIdx === 5;
  check('bpoll P5 response carries the other four players', idxFive
    ? (five.doran.options || []).join(',') === 'kanavi,showmaker,smash,delight' && (five.delight.options || []).join(',') === 'doran,kanavi,showmaker,smash' &&
      five.doran.opts === 4
    : five.doran.options === null && five.doran.opts === 4,
    JSON.stringify({ idx: curIdx, opts: five.doran.options }));

  const pollAdmin = (await fcGet('?admin=book&player=all&type=all&all=1', { 'x-admin-pin': PIN2 })).json.poll;
  check('poll admin current week shape', !!pollAdmin && /^\d{4}-W\d{2}$/.test(pollAdmin.week) && pollAdmin.idx >= 1 && pollAdmin.idx <= 5 &&
    pollAdmin.opts === 4 && pollAdmin.total === 6 && pollAdmin.weeks.length >= 3 && pollAdmin.weeks[0].current === true,
    JSON.stringify({ w: pollAdmin.week, i: pollAdmin.idx, o: pollAdmin.opts, t: pollAdmin.total, n: pollAdmin.weeks.length }));
  check('poll admin per-player totals', pollAdmin.players.doran.total === 2 && pollAdmin.players.doran.counts[1] === 1 && pollAdmin.players.doran.counts[3] === 1 &&
    pollAdmin.players.smash.total === 1 && pollAdmin.players.smash.counts[0] === 1 && pollAdmin.players.kanavi.total === 1 &&
    pollAdmin.players.kanavi.counts[3] === 1 && pollAdmin.players.showmaker.total === 1 && pollAdmin.players.delight.total === 1 &&
    pollAdmin.assignedTotal === 6 && pollAdmin.unassigned.total === 0,
    JSON.stringify({ d: pollAdmin.players.doran, s: pollAdmin.players.smash, k: pollAdmin.players.kanavi, u: pollAdmin.unassigned }));
  check('poll admin player question flag + options', pollAdmin.playerQuestion === idxFive &&
    (idxFive ? (pollAdmin.players.doran.options || []).join(',') === 'kanavi,showmaker,smash,delight' : pollAdmin.players.doran.options === null),
    JSON.stringify({ q: pollAdmin.playerQuestion, o: pollAdmin.players.doran.options }));
  check('poll admin player top answer', pollAdmin.players.doran.top === 2 && pollAdmin.players.doran.topPct === 50, JSON.stringify(pollAdmin.players.doran));
  check('poll admin week labels', /^\d{4}-\d{2}-\d{2}$/.test(pollAdmin.weeks[0].from) && /^\d{4}-\d{2}-\d{2}$/.test(pollAdmin.weeks[0].to) &&
    pollAdmin.weeks[0].from < pollAdmin.weeks[0].to, pollAdmin.weeks[0].from + '~' + pollAdmin.weeks[0].to);

  /* 옛 앱(선수 칸 없이 보낸 표)은 합계에만 들어가고 선수별에서는 '미지정'으로 남습니다. */
  const pvLegacy = await fcPost({ action: 'bpoll', chip: 2, device: 'poll-dev-9' }, { 'x-forwarded-for': nextIp() });
  check('legacy bpoll without player still counts', pvLegacy.json.ok && pvLegacy.json.player === null && pvLegacy.json.poll.total === 7,
    JSON.stringify(pvLegacy.json && pvLegacy.json.poll));
  const pollAdmin2 = (await fcGet('?admin=book&player=all&type=all&all=1', { 'x-admin-pin': PIN2 })).json.poll;
  check('poll admin unassigned = total - players', pollAdmin2.unassigned.total === 1 && pollAdmin2.unassigned.counts[1] === 1 && pollAdmin2.assignedTotal === 6,
    JSON.stringify(pollAdmin2.unassigned));
  /* 같은 기기의 선수별 표가 서로를 지우지 않는지 — 한 기기로 두 선수에 투표해도 둘 다 남습니다. */
  const legacyDev = await fcPost({ action: 'bpoll', player: 'doran', chip: 1, device: 'poll-dev-legacy' }, { 'x-forwarded-for': nextIp() });
  check('bpoll legacy device first vote', legacyDev.json.ok && legacyDev.json.poll.mine === 1 && legacyDev.json.poll.total === 3, JSON.stringify(legacyDev.json.poll));
  const legacyKan = await fcPost({ action: 'bpoll', player: 'kanavi', chip: 2, device: 'poll-dev-legacy' }, { 'x-forwarded-for': nextIp() });
  check('bpoll legacy device votes another player independently', legacyKan.json.ok && legacyKan.json.poll.mine === 2 && legacyKan.json.poll.total === 2,
    JSON.stringify(legacyKan.json.poll));
  const legacyBack = (await fcGet('?book=1&player=doran&device=poll-dev-legacy', {})).json.poll;
  check('bpoll legacy device keeps both player votes', legacyBack.mine === 1 && legacyBack.total === 3, JSON.stringify(legacyBack));
  /* 서버 헬퍼 단위 검증 — 주차·주 시작일·문항 번호 */
  check('bpoll week helpers (5-question rotation)', cheerNow.bpollIdxOfWeek('2026-W50') === 5 && cheerNow.bpollIdxOfWeek('2026-W49') === 4 &&
    cheerNow.weekStart('2026-W50') === '2026-12-07' && cheerNow.weekEnd('2026-W50') === '2026-12-13',
    cheerNow.weekStart('2026-W50') + '~' + cheerNow.weekEnd('2026-W50'));

  /* --- 9a-3b. v3.51.0 메시지북 ③ 첫인상 vs 현인상 — 두 칸 40자 · 1분 쿨다운 · 하트 · 운영자 숨김 --- */
  const fi1 = await fcPost({ action: 'firstimp', player: 'doran', before: '조용한 신인인 줄 알았어요', after: '팬부터 챙기는 사람', nick: '도토리3호', device: 'fi-dev-1', lang: 'ko' }, { 'x-forwarded-for': nextIp() });
  check('firstimp create stores a pair', fi1.status === 200 && fi1.json.ok && fi1.json.item.before === '조용한 신인인 줄 알았어요' &&
    fi1.json.item.after === '팬부터 챙기는 사람' && fi1.json.item.player === 'doran' && fi1.json.firstImpTotal === 1,
    JSON.stringify(fi1.json && fi1.json.item));
  const fiEmpty = await fcPost({ action: 'firstimp', player: 'doran', before: '  ', after: '지금은', device: 'fi-dev-2' }, { 'x-forwarded-for': nextIp() });
  check('firstimp needs both fields', fiEmpty.status === 400 && fiEmpty.json.error === 'empty_before', JSON.stringify(fiEmpty.json));
  const fiLong = await fcPost({ action: 'firstimp', player: 'doran', before: '가'.repeat(41), after: '지금은', device: 'fi-dev-3' }, { 'x-forwarded-for': nextIp() });
  check('firstimp 40-char limit', fiLong.status === 400 && fiLong.json.error === 'length' && fiLong.json.max === 40, JSON.stringify(fiLong.json));
  const fiLink = await fcPost({ action: 'firstimp', player: 'doran', before: 'https://spam.example', after: '지금은', device: 'fi-dev-4' }, { 'x-forwarded-for': nextIp() });
  check('firstimp blocks links', fiLink.status === 400 && fiLink.json.error === 'link', JSON.stringify(fiLink.json));
  const fiCd = await fcPost({ action: 'firstimp', player: 'doran', before: '두 번째', after: '연속 등록', device: 'fi-dev-1' }, { 'x-forwarded-for': nextIp() });
  check('firstimp 1-minute cooldown per device', fiCd.status === 429 && fiCd.json.error === 'cooldown', JSON.stringify(fiCd.json));
  const fi2 = await fcPost({ action: 'firstimp', player: 'showmaker', before: '차가운 천재', after: '수다쟁이', device: 'fi-dev-5', lang: 'ko' }, { 'x-forwarded-for': nextIp() });
  check('firstimp second player pair', fi2.json.ok && fi2.json.firstImpTotal === 1, JSON.stringify(fi2.json && fi2.json.item));
  const fiBookDev = await fcGet('?book=1&player=doran&device=fi-viewer', {});
  check('book=1 carries firstImp feed · counts · mine', fiBookDev.json.ok && Array.isArray(fiBookDev.json.firstImp) &&
    fiBookDev.json.firstImp.length >= 2 && fiBookDev.json.firstImpCounts.all === 2 && fiBookDev.json.firstImpCounts.doran === 1 &&
    fiBookDev.json.firstImpCounts.showmaker === 1 && Array.isArray(fiBookDev.json.firstImpMine) && fiBookDev.json.firstImpTotal === 2,
    JSON.stringify(fiBookDev.json && { n: fiBookDev.json.firstImp && fiBookDev.json.firstImp.length, c: fiBookDev.json.firstImpCounts }));
  const fiId = fi1.json.item.id;
  const fiHeart1 = await fcPost({ action: 'fiheart', player: 'doran', id: fiId, device: 'fi-heart-1' }, { 'x-forwarded-for': nextIp() });
  check('firstimp heart on', fiHeart1.json.ok && fiHeart1.json.on === true && fiHeart1.json.hearts === 1, JSON.stringify(fiHeart1.json));
  const fiHeart2 = await fcPost({ action: 'fiheart', player: 'doran', id: fiId, device: 'fi-heart-1' }, { 'x-forwarded-for': nextIp() });
  check('firstimp heart toggles off', fiHeart2.json.ok && fiHeart2.json.on === false && fiHeart2.json.hearts === 0, JSON.stringify(fiHeart2.json));
  const fiHideNoPin = await fcPost({ action: 'fi_hide', player: 'doran', id: fiId }, { 'x-forwarded-for': nextIp() });
  check('firstimp operator hide needs PIN', fiHideNoPin.status === 401, fiHideNoPin.status);
  const fiHide = await fcPost({ action: 'fi_hide', player: 'doran', id: fiId, reason: 'test' }, { 'x-admin-pin': PIN2, 'x-forwarded-for': nextIp() });
  check('firstimp operator hide removes it from the feed', fiHide.json.ok && fiHide.json.hidden === true && fiHide.json.firstImpTotal === 0, JSON.stringify(fiHide.json));
  const fiBookAfter = await fcGet('?book=1&player=doran&device=fi-viewer', {});
  check('hidden pair disappears from book=1 and count drops', fiBookAfter.json.firstImp.every(function (x) { return x.id !== fiId; }) &&
    fiBookAfter.json.firstImpCounts.all === 1 && fiBookAfter.json.firstImpCounts.doran === 0, JSON.stringify(fiBookAfter.json.firstImpCounts));
  const fiRestore = await fcPost({ action: 'fi_restore', player: 'doran', id: fiId }, { 'x-admin-pin': PIN2, 'x-forwarded-for': nextIp() });
  check('firstimp operator restore brings it back', fiRestore.json.ok && fiRestore.json.hidden === false && fiRestore.json.firstImpTotal === 1, JSON.stringify(fiRestore.json));

  /* --- 9a-3c. v3.51.3 03 첫인상 — 신고 → 3건 자동 숨김 → 검토함 복구 · 책에 담기(fi_book) · 관리자 목록 --- */
  const fiRep1 = await fcPost({ action: 'report', player: 'doran', id: fiId, reason: 'abuse', device: 'fi-rep-a' }, { 'x-forwarded-for': nextIp() });
  check('03 firstimp report is accepted (cheer report handles the pair store)', fiRep1.status === 200 && fiRep1.json.ok && fiRep1.json.count === 1, fiRep1.status + ' ' + JSON.stringify(fiRep1.json));
  const fiRepDup = await fcPost({ action: 'report', player: 'doran', id: fiId, reason: 'spam', device: 'fi-rep-a' }, { 'x-forwarded-for': nextIp() });
  check('03 firstimp report duplicate from one device ignored', fiRepDup.json.ok && fiRepDup.json.duplicate === true && fiRepDup.json.count === 1, JSON.stringify(fiRepDup.json));
  const repListFi = (await fcGet('?admin=reports&status=all', { 'x-admin-pin': PIN2 })).json;
  const fiDoc = (repListFi.reports || []).filter(function (r) { return r.id === fiId; })[0];
  check('report box marks the 03 pair with before → after', !!fiDoc && fiDoc.section === 'firstimp' && fiDoc.before === '조용한 신인인 줄 알았어요' &&
    fiDoc.after === '팬부터 챙기는 사람' && fiDoc.status === 'pending', JSON.stringify(fiDoc));
  const fiRep2 = await fcPost({ action: 'report', player: 'doran', id: fiId, reason: 'abuse', device: 'fi-rep-b' }, { 'x-forwarded-for': nextIp() });
  check('03 second report still pending', fiRep2.json.ok && fiRep2.json.count === 2 && fiRep2.json.hidden === false, JSON.stringify(fiRep2.json));
  const fiRep3 = await fcPost({ action: 'report', player: 'doran', id: fiId, reason: 'inappropriate', device: 'fi-rep-c' }, { 'x-forwarded-for': nextIp() });
  check('03 third report auto-hides the pair', fiRep3.json.ok && fiRep3.json.count === 3 && fiRep3.json.hidden === true, JSON.stringify(fiRep3.json));
  const fiAfterReport = await fcGet('?book=1&player=doran&device=fi-viewer2', {});
  check('auto-hidden 03 pair leaves the feed and the count drops', fiAfterReport.json.firstImp.every(function (x) { return x.id !== fiId; }) &&
    fiAfterReport.json.firstImpCounts.doran === 0, JSON.stringify(fiAfterReport.json.firstImpCounts));
  const fiResolve = await fcPost({ action: 'restore', id: fiId }, { 'x-admin-pin': PIN2, 'x-forwarded-for': nextIp() });
  check('report box restore brings a 03 pair back', fiResolve.json.ok && fiResolve.json.section === 'firstimp', JSON.stringify(fiResolve.json));
  const fiBackAgain = await fcGet('?book=1&player=doran&device=fi-viewer2', {});
  check('restored 03 pair is in the feed again', fiBackAgain.json.firstImp.some(function (x) { return x.id === fiId; }) &&
    fiBackAgain.json.firstImpCounts.doran === 1, JSON.stringify(fiBackAgain.json.firstImpCounts));
  const fiBookNoPin = await fcPost({ action: 'fi_book', player: 'doran', id: fiId, include: false }, { 'x-forwarded-for': nextIp() });
  check('03 book toggle needs PIN', fiBookNoPin.status === 401, fiBookNoPin.status);
  const fiBookOff = await fcPost({ action: 'fi_book', player: 'doran', id: fiId, include: false }, { 'x-admin-pin': PIN2, 'x-forwarded-for': nextIp() });
  check('03 book toggle off leaves the pair public', fiBookOff.json.ok && fiBookOff.json.item.bookInclude === false && fiBookOff.json.item.status === 'active', JSON.stringify(fiBookOff.json));
  const bookAdminFi = (await fcGet('?admin=book&player=all&type=all&all=1', { 'x-admin-pin': PIN2 })).json;
  check('admin=book carries the 03 list and counts', Array.isArray(bookAdminFi.firstImp) && bookAdminFi.firstImp.length === 2 &&
    bookAdminFi.firstImpCounts.all === 2 && bookAdminFi.firstImpCounts.excluded === 1 && bookAdminFi.firstImpTotal === 2,
    JSON.stringify(bookAdminFi.firstImpCounts));
  const fiBookOn = await fcPost({ action: 'fi_book', player: 'doran', id: fiId, include: true }, { 'x-admin-pin': PIN2, 'x-forwarded-for': nextIp() });
  check('03 book toggle on again', fiBookOn.json.ok && fiBookOn.json.item.bookInclude === true, JSON.stringify(fiBookOn.json));
  const fiAdminAll = (await fcGet('?admin=firstimp&player=all&status=all', { 'x-admin-pin': PIN2 })).json;
  check('admin=firstimp lists every pair by player and status', fiAdminAll.ok && fiAdminAll.items.length === 2 &&
    fiAdminAll.counts.active === 2 && fiAdminAll.counts.hidden === 0 && fiAdminAll.items[0].before &&
    typeof fiAdminAll.items[0].bookInclude === 'boolean', JSON.stringify(fiAdminAll.counts));
  const fiAdminDoran = (await fcGet('?admin=firstimp&player=doran&status=all', { 'x-admin-pin': PIN2 })).json;
  check('admin=firstimp player filter', fiAdminDoran.items.length === 1 && fiAdminDoran.items[0].player === 'doran', fiAdminDoran.items.length);
  const fiAdminNoPin = await fcGet('?admin=firstimp&player=all&status=all', {});
  check('admin=firstimp needs PIN', fiAdminNoPin.status === 401, fiAdminNoPin.status);
  const fiDelResolve = await fcPost({ action: 'delete', id: fiId }, { 'x-admin-pin': PIN2, 'x-forwarded-for': nextIp() });
  check('report box delete removes a 03 pair', fiDelResolve.json.ok && fiDelResolve.json.section === 'firstimp', JSON.stringify(fiDelResolve.json));
  const fiAfterDel = await fcGet('?book=1&player=doran&device=fi-viewer2', {});
  check('deleted 03 pair is gone from the feed', fiAfterDel.json.firstImp.every(function (x) { return x.id !== fiId; }) &&
    fiAfterDel.json.firstImpCounts.doran === 0, JSON.stringify(fiAfterDel.json.firstImpCounts));

  /* 앱·CSS·문구 — 03 카드의 신고 버튼과 10개국어 키 */
  check('03 card has a report button wired to the shared report sheet',
    /class=\"ft-rep/.test(appSrc) && /data-fi-rep=/.test(appSrc) && /function bkFiOpenReport/.test(appSrc) &&
    /bkFiOpenReport\(fiRep\.getAttribute\('data-fi-player'\)/.test(appSrc), null);
  check('03 report button style exists', /\.fi-card \.ft-rep\s*\{/.test(fs.readFileSync(path.join(root, 'styles.css'), 'utf8')), null);
  const i18nFiSrc = fs.readFileSync(path.join(root, 'i18n.js'), 'utf8');
  check('03 report keys in all 10 languages', (i18nFiSrc.match(/"bk\.fiReportAria":/g) || []).length === 10 &&
    (i18nFiSrc.match(/"bk\.fiReported":/g) || []).length === 10,
    (i18nFiSrc.match(/bk\.fiReportAria/g) || []).length);

  /* --- 9a-3d. v3.52.0 04 팬들이 모으는 맛집 지도 --- */
  const mapBook0 = (await fcGet('?book=1&player=doran&device=map-viewer', {})).json;
  check('book=1 carries the food map with the one example card first',
    mapBook0.ok && mapBook0.map && Array.isArray(mapBook0.map.items) && mapBook0.map.items.length === 1 &&
    mapBook0.map.items[0].id === 'seed-bilgewater' && mapBook0.map.items[0].name === '카페빌지워터' &&
    mapBook0.map.items[0].spot === '롤파크 3층' && mapBook0.map.items[0].seed === true &&
    mapBook0.map.items[0].area === 'rollpark' && mapBook0.map.total === 1 &&
    mapBook0.map.counts.all === 1 && mapBook0.map.counts.rollpark === 1,
    JSON.stringify(mapBook0.map && mapBook0.map.counts));
  check('food map does not expose device hashes or status',
    mapBook0.map.items.every(function (x) { return !('dev' in x) && !('status' in x); }), null);

  const mp1 = await fcPost({ action: 'map', name: '여여재 종각점', area: 'rollpark', menus: ['돼지국밥', '옹기수육'],
    note: '직관 전에 든든하게 먹기 딱 좋아요', player: 'doran', nick: '도토리사랑', lang: 'ko', device: 'map-dev-1' }, { 'x-forwarded-for': nextIp() });
  check('map card registers with menus · player · nickname', mp1.status === 200 && mp1.json.ok &&
    mp1.json.item.name === '여여재 종각점' && mp1.json.item.menus.length === 2 &&
    mp1.json.item.player === 'doran' && mp1.json.item.nick === '도토리사랑', mp1.status + ' ' + JSON.stringify(mp1.json && mp1.json.error));
  const mapId = mp1.json.item && mp1.json.item.id;
  check('map response carries the refreshed list and counts', mp1.json.map && mp1.json.map.total === 2 &&
    mp1.json.map.items[1].id === mapId && mp1.json.map.counts.rollpark === 2 && mp1.json.map.counts.office === 0,
    JSON.stringify(mp1.json.map && mp1.json.map.counts));

  const mpCd = await fcPost({ action: 'map', name: '연속 등록', area: 'office', menus: ['커피'],
    note: '바로 이어서 등록', device: 'map-dev-1' }, { 'x-forwarded-for': nextIp() });
  check('map 1-minute cooldown per device', mpCd.status === 429 && mpCd.json.error === 'cooldown', mpCd.status + ' ' + (mpCd.json && mpCd.json.error));

  const mpDup = await fcPost({ action: 'map', name: '여여재  종각점!', area: 'rollpark', menus: ['돼지국밥'],
    note: '같은 가게 이름', device: 'map-dev-2' }, { 'x-forwarded-for': nextIp() });
  check('map blocks the same restaurant name (spaces · punctuation ignored)', mpDup.status === 409 && mpDup.json.error === 'dup_name', mpDup.status + ' ' + JSON.stringify(mpDup.json));
  const mpSeedDup = await fcPost({ action: 'map', name: '카페 빌지워터', area: 'rollpark', menus: ['커피'],
    note: '예시와 같은 가게', device: 'map-dev-2b' }, { 'x-forwarded-for': nextIp() });
  check('map blocks a duplicate of the example card', mpSeedDup.status === 409 && mpSeedDup.json.error === 'dup_name', mpSeedDup.status);

  const mpNoName = await fcPost({ action: 'map', name: '  ', area: 'rollpark', menus: ['커피'],
    note: '이름 없음', device: 'map-dev-3' }, { 'x-forwarded-for': nextIp() });
  check('map needs a restaurant name', mpNoName.status === 400 && mpNoName.json.error === 'name', mpNoName.status + ' ' + JSON.stringify(mpNoName.json));
  const mpNoMenu = await fcPost({ action: 'map', name: '메뉴없는집', area: 'etc', menus: [],
    note: '메뉴 없음', device: 'map-dev-3' }, { 'x-forwarded-for': nextIp() });
  check('map needs at least one menu', mpNoMenu.status === 400 && mpNoMenu.json.error === 'menu', mpNoMenu.status + ' ' + JSON.stringify(mpNoMenu.json));
  const mpLink = await fcPost({ action: 'map', name: '링크집', area: 'etc', menus: ['커피'],
    note: '여기로 오세요 https://t.me/x', device: 'map-dev-4' }, { 'x-forwarded-for': nextIp() });
  check('map blocks links in the one-line tip', mpLink.status === 400 && mpLink.json.error === 'link', mpLink.status + ' ' + JSON.stringify(mpLink.json));
  const mpWord = await fcPost({ action: 'map', name: '씨발집', area: 'etc', menus: ['커피'],
    note: '욕설 이름', device: 'map-dev-5' }, { 'x-forwarded-for': nextIp() });
  check('map blocks banned words in the restaurant name', mpWord.status === 400 && mpWord.json.error === 'word', mpWord.status + ' ' + JSON.stringify(mpWord.json));

  const mpMenus = await fcPost({ action: 'map', name: '메뉴네개집', area: 'office', menus: ['하나', '둘', '셋', '넷'],
    note: '메뉴는 세 개까지', device: 'map-dev-6' }, { 'x-forwarded-for': nextIp() });
  check('map keeps at most three menus', mpMenus.json.ok && mpMenus.json.item.menus.length === 3 &&
    mpMenus.json.item.menus.join(',') === '하나,둘,셋', JSON.stringify(mpMenus.json.item && mpMenus.json.item.menus));
  const mpOfficeId = mpMenus.json.item && mpMenus.json.item.id;

  const mpLike1 = await fcPost({ action: 'mapheart', id: mapId, device: 'map-like-1' }, { 'x-forwarded-for': nextIp() });
  check('map like on', mpLike1.json.ok && mpLike1.json.on === true && mpLike1.json.hearts === 1, JSON.stringify(mpLike1.json));
  const mpLike2 = await fcPost({ action: 'mapheart', id: mapId, device: 'map-like-1' }, { 'x-forwarded-for': nextIp() });
  check('map like toggles off', mpLike2.json.ok && mpLike2.json.on === false && mpLike2.json.hearts === 0, JSON.stringify(mpLike2.json));
  const mpLikeSeed = await fcPost({ action: 'mapheart', id: 'seed-bilgewater', device: 'map-like-1' }, { 'x-forwarded-for': nextIp() });
  check('example card has no server-side like', mpLikeSeed.status === 403 && mpLikeSeed.json.error === 'seed', mpLikeSeed.status);
  const mpMine = (await fcGet('?book=1&player=doran&device=map-like-2', {})).json;
  await fcPost({ action: 'mapheart', id: mpOfficeId, device: 'map-like-2' }, { 'x-forwarded-for': nextIp() });
  const mpMine2 = (await fcGet('?book=1&player=doran&device=map-like-2', {})).json;
  check('book=1 map.mine carries this device\'s likes', mpMine.map && mpMine.map.mine.length === 0 &&
    mpMine2.map.mine.indexOf(mpOfficeId) > -1, JSON.stringify(mpMine2.map && mpMine2.map.mine));

  for (let i = 0; i < 3; i++) {
    await fcPost({ action: 'report', player: '', id: mapId, reason: 'spam', device: 'map-rep-' + i }, { 'x-forwarded-for': nextIp() });
  }
  const mapAfterRep = (await fcGet('?book=1&player=doran&device=map-viewer', {})).json;
  check('3 reports hide a map card and drop the area count',
    mapAfterRep.map.items.every(function (x) { return x.id !== mapId; }) &&
    mapAfterRep.map.counts.all === 2 && mapAfterRep.map.counts.rollpark === 1,
    JSON.stringify(mapAfterRep.map.counts));
  const mapRepBox = (await fcGet('?admin=reports&status=hidden', { 'x-admin-pin': PIN2 })).json;
  const mapDoc = (mapRepBox.reports || []).filter(function (r) { return r.id === mapId; })[0];
  check('report box shows the map card with its name and area', !!mapDoc && mapDoc.section === 'map' &&
    mapDoc.name === '여여재 종각점' && mapDoc.area === 'rollpark' && mapDoc.kind === 'map', JSON.stringify(mapDoc));
  const mapRestore = await fcPost({ action: 'restore', id: mapId }, { 'x-admin-pin': PIN2, 'x-forwarded-for': nextIp() });
  check('report box restore brings the map card back', mapRestore.json.ok && mapRestore.json.section === 'map', JSON.stringify(mapRestore.json));
  const mapBack = (await fcGet('?book=1&player=doran&device=map-viewer', {})).json;
  check('restored map card is in the list again', mapBack.map.items.some(function (x) { return x.id === mapId; }) &&
    mapBack.map.counts.all === 3, JSON.stringify(mapBack.map.counts));
  const mapDel = await fcPost({ action: 'delete', id: mapId }, { 'x-admin-pin': PIN2, 'x-forwarded-for': nextIp() });
  const mapAfterDel = (await fcGet('?book=1&player=doran&device=map-viewer', {})).json;
  check('deleting a map card removes it and its area count', mapDel.json.ok && mapDel.json.section === 'map' &&
    mapAfterDel.map.items.every(function (x) { return x.id !== mapId; }) &&
    mapAfterDel.map.counts.all === 2 && mapAfterDel.map.counts.rollpark === 1 && mapAfterDel.map.counts.office === 1,
    JSON.stringify(mapAfterDel.map.counts));

  /* 앱·문구 — 04 섹션·등록 시트·10개국어 */
  const idxMapSrc = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const i18nMapSrc = fs.readFileSync(path.join(root, 'i18n.js'), 'utf8');
  check('04 corner is open and 05 stays coming soon', /data-bk-go="map"/.test(idxMapSrc) &&
    /id="bkMapSec"/.test(idxMapSrc) && (idxMapSrc.match(/class="bk-corner is-soon"/g) || []).length === 1, null);
  check('04 register sheet has six fields', ['mpName', 'mpAreasF', 'mpMenus', 'mpNote', 'mpPlayersF', 'mpNick']
    .every(function (id) { return idxMapSrc.indexOf('id="' + id + '"') > -1; }), null);
  check('04 sentence is in the app and in 10 languages', /멤버들과 팬들에게 소개해 줄 맛집을 많이많이 등록해 주세요!/.test(idxMapSrc) &&
    (i18nMapSrc.match(/"bk\.mapSub":/g) || []).length === 10, (i18nMapSrc.match(/bk\.mapSub/g) || []).length);
  check('04 map keys exist in all 10 languages', ['bk.mapTitle', 'bk.mapCta', 'bk.mapNotice', 'bk.mapTotal', 'bk.mapSeed', 'bk.mapFanOf']
    .every(function (k) { return (i18nMapSrc.match(new RegExp('"' + k.replace('.', '\\.') + '":', 'g')) || []).length === 10; }), null);

  /* --- 9a-4. v3.50.0 메시지북 — '책에 담길 한마디' 섹션 제거 · 문구 정리 --- */
  const i18nBookSrc = fs.readFileSync(path.join(root, 'i18n.js'), 'utf8');
  const idxBookSrc = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  check('messagebook entries section removed (html · app · i18n)', !/id="bkEntrySec"/.test(idxBookSrc) &&
    !/function bkRenderEntries\(/.test(appSrc) && !/'bk\.entriesSub':/.test(i18nBookSrc) &&
    !/'bk\.entryCount':/.test(i18nBookSrc), null);
  check('book request no longer reads entries in the server page', !/entries: entries/.test(
    fs.readFileSync(path.join(root, 'api/_lib/cheer.js'), 'utf8')) &&
    !/total: entries\.length/.test(fs.readFileSync(path.join(root, 'api/_lib/cheer.js'), 'utf8')), null);
  check('i18n bk.foot in 10 languages', (i18nBookSrc.match(/'bk\.foot':/g) || []).length === 10,
    (i18nBookSrc.match(/'bk\.foot':/g) || []).length);
  check('book cover title is 다섯 개의 빛, 하나의 도착지 (html + i18n)', /다섯 개의 빛, 하나의 도착지/.test(idxBookSrc) &&
    (i18nBookSrc.match(/'bk\.coverTitle':/g) || []).length === 10 &&
    !/다섯 명에게 전할 책/.test(idxBookSrc) && !/다섯 명에게 담길 책/.test(idxBookSrc), null);
  check('book cover subtitle uses 전할 이야기 and drops the count',
    /'bk\.coverSub': '\{name\}에게 전할 이야기'/.test(i18nBookSrc) &&
    !/'bk\.coverSub': '[^']*\{n\}/.test(i18nBookSrc), null);

  /* --- 9a-3b. v3.53.0 메시지북 v4 — 배너·표지 팝업·코너 1개씩 · 10개국어 --- */
  const v353Keys = ['bk.coverTitle', 'bk.coverSub', 'bk.selLabel', 'bk.selCount', 'bk.viewCover',
    'bk.viewCoverAria', 'bk.viewTitle', 'bk.openTag', 'bk.fold', 'bk.foldAria', 'bk.viewStoryHead',
    'bk.st1', 'bk.st2', 'bk.st3', 'bk.st4', 'bk.st5', 'bk.viewNote',
    'bk.thDoran', 'bk.thKanavi', 'bk.thShowmaker', 'bk.thSmash', 'bk.thDelight',
    'bk.lnDoran', 'bk.lnKanavi', 'bk.lnShowmaker', 'bk.lnSmash', 'bk.lnDelight'];
  check('v3.53.0 new messagebook keys in all 10 languages', v353Keys.every(function (k) {
    return (i18nBookSrc.match(new RegExp("'" + k.replace('.', '\\.') + "':", 'g')) || []).length === 10;
  }), v353Keys.filter(function (k) {
    return (i18nBookSrc.match(new RegExp("'" + k.replace('.', '\\.') + "':", 'g')) || []).length !== 10;
  }).join(',') || null);
  /* 배너가 서브탭(.fc-pills) 위 — 세 탭 공통 */
  const bkCoverAt = idxBookSrc.indexOf('id="bkCover"');
  const bkPillsAt = idxBookSrc.indexOf('id="fcTabs"');
  check('theme banner sits above the 3 sub tabs', bkCoverAt > 0 && bkPillsAt > bkCoverAt, bkCoverAt + ' / ' + bkPillsAt);
  check('banner carries theme badge · line · cover button',
    /id="bkTheme"/.test(idxBookSrc) && /id="bkLine"/.test(idxBookSrc) && /id="bkView"/.test(idxBookSrc), null);
  /* 코너 4개는 토글 버튼(aria-expanded) · 05만 준비 중 · 기본은 01 열림 */
  check('four corners toggle (aria-expanded) and 05 stays coming soon',
    (idxBookSrc.match(/data-bk-go="(story|poll|first|map)" aria-expanded=/g) || []).length === 4 &&
    (idxBookSrc.match(/class="bk-corner is-soon"/g) || []).length === 1 &&
    /class="bk-corner is-open is-sel" type="button" data-bk-go="story"/.test(idxBookSrc), null);
  check('only the first corner section starts open',
    /id="bkStorySec" data-bk-sec="story"/.test(idxBookSrc) &&
    /id="bkPollSec" data-bk-sec="poll"[^>]*hidden/.test(idxBookSrc) &&
    /id="bkFirstSec" data-bk-sec="first"[^>]*hidden/.test(idxBookSrc) &&
    /id="bkMapSec" data-bk-sec="map"[^>]*hidden/.test(idxBookSrc), null);
  check('corner fold chips exist', (idxBookSrc.match(/data-bk-fold=/g) || []).length === 4, null);
  /* 표지 보기 팝업 · 세로 표지 + 이야기 5줄 */
  check('cover popup exists with cover art and 5-line story',
    /id="bkViewModal"/.test(idxBookSrc) && /id="bkvArt"/.test(idxBookSrc) && /id="bkvList"/.test(idxBookSrc) &&
    /id="bkvName"/.test(idxBookSrc), null);
  const coverFiles = ['bk-doran-cover.webp', 'bk-kanavi-cover.webp', 'bk-showmaker-cover.webp',
    'bk-smash-cover.webp', 'bk-delight-cover.webp'];
  check('5 vertical cover images exist', coverFiles.every(function (f) {
    return fs.existsSync(path.join(root, 'assets/book', f)) && fs.statSync(path.join(root, 'assets/book', f)).size > 5000;
  }), coverFiles.filter(function (f) { return !fs.existsSync(path.join(root, 'assets/book', f)); }).join(',') || null);
  /* v3.63 — 버전 표기(앱·서버·SW 캐시 v115)는 릴리스마다 올라갑니다. 형식만 검사합니다. */
  check('v3.63 version is wired', /const VERSION = '3\.6[0-9]\.\d+'/.test(fs.readFileSync(path.join(root, 'api/config.js'), 'utf8')) &&
    /FC_APP_VERSION = '3\.6[0-9]\.\d+'/.test(appSrc) && /dk-signal-v1[0-9][0-9]/.test(fs.readFileSync(path.join(root, 'sw.js'), 'utf8')) &&
    /id="rcPaneReport"/.test(fs.readFileSync(path.join(root, 'index.html'), 'utf8')), null);
  /* --- v3.61.1 📚 PC 시즌 책장 2열 (좌 40% 2단 · 우 60% 펼친 책) --- */
  {
    const cssD3611 = fs.readFileSync(path.join(root, 'desktop.css'), 'utf8');
    const cssS3611 = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
    check('v3.61.1 PC 책장 좌우 2열(40fr/60fr) + 두 단 묶음(.rc-row)', /grid-template-columns:\s*minmax\(0,\s*40fr\)\s*minmax\(0,\s*60fr\)/.test(cssD3611) &&
      /class="rc-row"/.test(appSrc), null);
    check('v3.61.1 모바일은 두 단 묶음을 풀어 한 줄 스크롤 그대로(display:contents)', /\.rc-row,\s*\.rc-rowbooks\s*\{\s*display:\s*contents/.test(cssS3611) &&
      /\.rc-rowboard\s*\{\s*display:\s*none/.test(cssS3611), null);
    check('v3.61.1 책 폭 --bw 변수(모바일 1배 · PC 1.2배, 두께 비례 유지)', /--bw:' \+ box\.w/.test(appSrc) &&
      /calc\(var\(--bw, 34\) \* 1px\)/.test(cssS3611) && /calc\(var\(--bw, 34\) \* 1\.2px\)/.test(cssD3611), null);
    check('v3.61.1 단별 선반 받침줄·명패(1단 2018 — 2022 / 2단 선수명)', /rc-rowplate/.test(appSrc) && /rc-rowboard/.test(cssD3611) &&
      /RC_SHELF_SPLIT = 2022/.test(appSrc) && /' — '/.test(appSrc), null);
    check('v3.61.1 기록실 3탭 PC 620px 가운데 정렬', /\.rc-tabs\s*\{\s*max-width:\s*620px/.test(cssD3611), null);
  }

  /* --- v3.61.2 🚫 공개 조회 CDN 캐시(B안) 제거 — 예전처럼 100% no-store 실시간 복구 --- */
  {
    const vj = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
    const apiHeader = (vj.headers || []).filter(function (h) { return h.source === '/api/(.*)'; });
    check('v3.61.2 vercel.json 전역 /api no-store 헤더 복구', apiHeader.length === 1 &&
      /no-store, max-age=0/.test(((apiHeader[0] || {}).headers || []).map(function (h) { return h.value; }).join(',')),
      JSON.stringify(apiHeader));

    const httpText = fs.readFileSync(path.join(root, 'api/_lib/http.js'), 'utf8');
    const httpLib = require(path.join(root, 'api/_lib/http.js'));
    check('v3.61.2 http.js CDN 캐시 헬퍼 제거(PUBLIC_CACHE·publicCache·cachePublic·__dkCache)',
      !httpLib.PUBLIC_CACHE && !httpLib.publicCache && !httpLib.cachePublic &&
      !/PUBLIC_CACHE|publicCache|cachePublic|__dkCache/.test(httpText), null);
    const hdr = {};
    httpLib.json({ setHeader: function (k, v) { hdr[k.toLowerCase()] = v; }, end: function () {} }, 200, { ok: true });
    check('v3.61.2 json() 기본 Cache-Control = no-store, max-age=0',
      hdr['cache-control'] === 'no-store, max-age=0', hdr['cache-control']);

    const cfgs = require('../api/config');
    const plainCfg = await call(cfgs, { url: '/api/config' });
    check('v3.61.2 /api/config → no-store', /no-store/.test(plainCfg.headers['cache-control'] || ''),
      plainCfg.headers['cache-control']);
    check('v3.61.2 공개 /api/config 에 관리자 값 없음', plainCfg.json && plainCfg.json.admin === false &&
      !plainCfg.json.pushStats && !plainCfg.json.pushLog && !plainCfg.json.surveyStats, plainCfg.json && plainCfg.json.admin);
    const appCfg = await call(cfgs, { url: '/api/config?app=1' });
    check('v3.61.2 /api/config?app=1 도 no-store(옛 앱·SW 호환)', /no-store/.test(appCfg.headers['cache-control'] || ''),
      appCfg.headers['cache-control']);
    const pinCfg = await call(cfgs, {
      url: '/api/config',
      headers: { 'x-admin-pin': '98cbd8bfd02876a7aabefc23e9cf760528b125688f06290512bef47d40c1fc45' }
    });
    check('v3.61.2 PIN 요청 no-store + 관리자 값 유지', /no-store/.test(pinCfg.headers['cache-control'] || '') &&
      pinCfg.json && pinCfg.json.admin === true && !!pinCfg.json.pushStats, pinCfg.headers['cache-control']);
    const postCfg = await call(cfgs, { method: 'POST', url: '/api/config', headers: { 'x-admin-pin': 'x' }, body: { action: 'nope' } });
    check('v3.61.2 POST 응답 no-store', /no-store/.test(postCfg.headers['cache-control'] || ''), postCfg.headers['cache-control']);

    const offc = await call(require('../api/official'), { url: '/api/official?lang=ko' });
    check('v3.65.3 /api/official 공개 GET → CDN s-maxage=60', /s-maxage=60/.test(offc.headers['cache-control'] || '') &&
      /max-age=0/.test(offc.headers['cache-control'] || ''),
      offc.headers['cache-control']);
    const offcR = await call(require('../api/official'), { url: '/api/official?lang=ko&refresh=1' });
    check('v3.65.3 /api/official?refresh=1 은 no-store', /no-store/.test(offcR.headers['cache-control'] || ''),
      offcR.headers['cache-control']);
    const lv = await call(require('../api/live'), { url: '/api/live?lang=ko' });
    check('v3.65.3 /api/live 공개 GET → CDN s-maxage=30', /s-maxage=30/.test(lv.headers['cache-control'] || ''),
      lv.headers['cache-control']);
    const sl = await call(require('../api/solo'), { url: '/api/solo' });
    check('v3.61.2 /api/solo 공개 GET → no-store (솔랭은 CDN 캐시 안 함)', /no-store/.test(sl.headers['cache-control'] || ''),
      sl.headers['cache-control']);
    const nt = await call(require('../api/notices'), { url: '/api/notices?lang=ko' });
    check('v3.65.3 /api/notices 공개 GET → CDN s-maxage=60', /s-maxage=60/.test(nt.headers['cache-control'] || ''),
      nt.headers['cache-control']);
    const yt = await call(require('../api/dk-youtube'), { url: '/api/dk-youtube' });
    check('v3.65.3 /api/dk-youtube 공개 GET → CDN s-maxage=120', /s-maxage=120/.test(yt.headers['cache-control'] || ''),
      yt.headers['cache-control']);
    const apiSrcs = fs.readdirSync(path.join(root, 'api')).filter(function (f) { return /\.js$/.test(f); })
      .map(function (f) { return fs.readFileSync(path.join(root, 'api', f), 'utf8'); }).join('\n');
    check('v3.61.2 api/*.js 에 cachePublic·PUBLIC_CACHE·app=1 분기 없음',
      !/cachePublic|publicCache\(|PUBLIC_CACHE|app=1/.test(apiSrcs), null);
    check('v3.65.3 솔랭 API(api/solo.js)에는 CDN 캐시 헤더 없음',
      !/s-maxage/.test(fs.readFileSync(path.join(root, 'api/solo.js'), 'utf8')), null);

    check('v3.65.3 앱 폴링은 4종만 CDN 허용(나머지 no-store)',
      /function apiGet\(path, cacheMode\)[\s\S]{0,200}cache: cacheMode \|\| 'no-store'/.test(appSrc) &&
      /apiGet\('\.\/api\/solo'\)/.test(appSrc) &&
      /apiGet\('\.\/api\/official\?lang=' \+ reqLang, 'default'\)/.test(appSrc) &&
      /apiGet\('\.\/api\/live\?lang=' \+ reqLang, 'default'\)/.test(appSrc) &&
      /apiGet\('\.\/api\/dk-youtube', 'default'\)/.test(appSrc) &&
      /apiGet\('\.\/api\/notices\?lang=' \+ reqLang, 'default'\)/.test(appSrc) &&
      /apiGet\('\.\/api\/config'\)/.test(appSrc) && !/\?app=1/.test(appSrc), null);
    const swSrc3 = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
    check('v3.61.2 sw config 원래대로 + no-store · 캐시 v1xx',
      /SW_CFG_URL = '\.\/api\/config';/.test(swSrc3) && /fetch\(SW_CFG_URL, \{ cache: 'no-store' \}\)/.test(swSrc3) &&
      /const CACHE = 'dk-signal-v1\d\d';/.test(swSrc3) && !/\?app=1/.test(swSrc3), null);
  }

  /* --- v3.65.3 🧾 Upstash 대역폭 최적화 — 구독 재전송 방지 · 크론 구독목록 지연 로딩 · CDN 캐시 --- */
  {
    const subscribe = require('../api/subscribe');
    const { runCheck } = require('../api/check');
    const epOpt = 'https://push.example.com/opt-' + crypto.randomBytes(6).toString('hex');
    const baseBody = {
      subscription: { endpoint: epOpt, keys: { p256dh: 'BKoptP256Key', auth: 'optAuthKey' } },
      prefs: { solo: ['doran'], official: true, live: true, notice: true, spoilerBlock: false },
      lang: 'ko',
      ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/120'
    };
    const first = await call(subscribe, { method: 'POST', url: '/api/subscribe', body: baseBody });
    check('v3.65.3 첫 POST 는 그대로 저장(created)', first.json && first.json.created === true && !first.json.unchanged, first.status);
    const metaRaw = (kv.get('dk:subs:meta') || {}).value;
    check('v3.65.3 저장할 때 구독 요약(dk:subs:meta)도 남김', !!metaRaw, metaRaw);
    const metaRow = JSON.parse(metaRaw || '{}');
    const subsRows = JSON.parse((kv.get('dk:subs') || {}).value || '[]');
    check('v3.65.3 요약 숫자가 목록과 일치', metaRow.total === subsRows.length &&
      metaRow.official === subsRows.filter(function (s) { return s.prefs.official !== false; }).length &&
      metaRow.live === subsRows.filter(function (s) { return s.prefs.live !== false; }).length,
      JSON.stringify(metaRow) + ' / ' + subsRows.length);

    kvLog.length = 0;
    const again = await call(subscribe, { method: 'POST', url: '/api/subscribe', body: baseBody });
    check('v3.65.3 같은 내용 재전송 → unchanged 응답', again.json && again.json.ok === true && again.json.unchanged === true,
      again.json && JSON.stringify({ ok: again.json.ok, unchanged: again.json.unchanged }));
    check('v3.65.3 같은 내용 재전송 → dk:subs 쓰기 생략', kvLog.indexOf('SET dk:subs') === -1,
      kvLog.filter(function (l) { return /dk:subs/.test(l); }).join(','));

    kvLog.length = 0;
    const changed = await call(subscribe, {
      method: 'POST', url: '/api/subscribe',
      body: Object.assign({}, baseBody, { prefs: { solo: ['doran', 'kanavi'], official: true, live: false, notice: true, spoilerBlock: false } })
    });
    check('v3.65.3 설정이 바뀌면 지금처럼 저장', changed.json && changed.json.ok === true && !changed.json.unchanged &&
      JSON.stringify(changed.json.prefs.solo) === '["doran","kanavi"]', changed.json && JSON.stringify(changed.json.prefs));
    check('v3.65.3 설정이 바뀌면 dk:subs 를 다시 씀', kvLog.indexOf('SET dk:subs') > -1,
      kvLog.filter(function (l) { return /dk:subs/.test(l); }).join(','));

    kvLog.length = 0;
    const delMiss = await call(subscribe, { method: 'DELETE', url: '/api/subscribe', body: { endpoint: 'https://push.example.com/none-' + Date.now() } });
    check('v3.65.3 목록에 없는 기기 DELETE → 쓰기 생략', delMiss.json && delMiss.json.removed === false &&
      kvLog.indexOf('SET dk:subs') === -1, delMiss.json && JSON.stringify(delMiss.json));

    /* 1분 크론: 보낼 알림이 없는 회차에는 구독자 목록(약 0.5MB)을 읽지 않고 요약만 읽습니다. */
    kvLog.length = 0;
    const noneRun = await runCheck({ only: 'none' });
    check('v3.65.3 알림 없는 크론 → dk:subs 읽지 않음(지연 로딩)', kvLog.indexOf('GET dk:subs') === -1,
      kvLog.filter(function (l) { return /dk:subs/.test(l); }).join(','));
    check('v3.65.3 알림 없는 크론 → 요약(dk:subs:meta)만 읽음', kvLog.some(function (l) { return l.indexOf('dk:subs:meta') > -1; }),
      kvLog.filter(function (l) { return /dk:subs:meta/.test(l); }).join(','));
    check('v3.65.3 크론 targets 는 요약 숫자 그대로', !!noneRun && !!noneRun.targets &&
      noneRun.targets.total === JSON.parse((kv.get('dk:subs:meta') || {}).value || '{}').total,
      noneRun && JSON.stringify(noneRun.targets));

    /* 솔랭 감시는 건드리지 않았습니다 — 체크 함수는 여전히 구독자 목록을 받습니다. */
    const checkSrc = fs.readFileSync(path.join(root, 'api/check.js'), 'utf8');
    check('v3.65.3 솔랭 검사는 그대로(계정 계획·Riot 호출 상수 유지)', /async function checkSolo\(state, subs, dry, accountPlan\)/.test(checkSrc) &&
      /accountsLib\.plan\(state\)/.test(checkSrc) && /riot\.matchIds\(/.test(checkSrc) &&
      /riot\.matchDetail\(/.test(checkSrc), null);
    check('v3.65.3 /api/solo 에는 CDN 캐시 헤더 없음', !/s-maxage/.test(fs.readFileSync(path.join(root, 'api/solo.js'), 'utf8')), null);

    const appPush = appSrc.slice(appSrc.indexOf('function syncPush'), appSrc.indexOf('function syncPush') + 5000);
    check('v3.65.3 앱: 구독 지문(endpoint·keys·prefs·lang)이 같으면 POST 생략',
      /function pushFingerprint\(data\)/.test(appSrc) && /LIVE\.push\.sentFp === fp/.test(appPush) &&
      /LIVE\.push\.sentFp = fp/.test(appPush), null);
    check('v3.65.3 앱: 알림 끈 기기의 DELETE 도 1회만', /LIVE\.push\.sentFp === 'del:'/.test(appPush), null);
  }

  /* --- v3.67.4 🧾 Upstash 2차 최적화 — 설정·구독 점검이 구독자 목록(약 0.6MB)을 읽지 않음 --- */
  {
    const subscribe2 = require('../api/subscribe');
    const config2 = require('../api/config');
    const subsNow = JSON.parse((kv.get('dk:subs') || {}).value || '[]');
    const ep2 = 'https://push.example.com/idx-' + crypto.randomBytes(6).toString('hex');
    const body2 = {
      subscription: { endpoint: ep2, keys: { p256dh: 'BKidxP256Key', auth: 'idxAuthKey' } },
      prefs: { solo: ['doran', 'smash'], official: true, live: true, notice: false, spoilerBlock: false },
      lang: 'en',
      ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Safari/605'
    };

    /* ① 배포 직후: 요약에 집계가 없으면 한 번만 목록으로 만들고 저장합니다. */
    kv.set('dk:subs:meta', { value: JSON.stringify({ total: subsNow.length, at: new Date().toISOString() }), exp: 0 });
    kvLog.length = 0;
    const coldCfg = await call(config2, { url: '/api/config' });
    check('v3.67.4 집계 없는 요약이면 config 가 목록으로 한 번 채움', kvLog.indexOf('GET dk:subs') > -1,
      kvLog.join(','));
    const metaAfter = JSON.parse((kv.get('dk:subs:meta') || {}).value || '{}');
    check('v3.67.4 저장 요약에 선수별(byPlayer)·언어별(byLang) 집계 포함', !!metaAfter.byPlayer && !!metaAfter.byLang,
      JSON.stringify(metaAfter).slice(0, 160));

    /* ② 평상시: config 는 목록을 읽지 않고 요약만(명령 1~2개). */
    kvLog.length = 0;
    const warmCfg = await call(config2, { url: '/api/config' });
    check('v3.67.4 평상시 /api/config → dk:subs 읽지 않음', kvLog.indexOf('GET dk:subs') === -1, kvLog.join(','));
    check('v3.67.4 평상시 /api/config 명령 2개 이하', kvLog.length <= 2, kvLog.join(','));
    check('v3.67.4 응답 모양 그대로(선수 5명·언어 10개·총 구독자)',
      warmCfg.json && warmCfg.json.playerStats.length === 5 && warmCfg.json.langStats.lang.length === 10 &&
      warmCfg.json.subs.total === subsNow.length && typeof warmCfg.json.dailyDelta === 'number',
      warmCfg.json && JSON.stringify({ p: warmCfg.json.playerStats.length, total: warmCfg.json.subs.total }));
    /* 숫자가 목록으로 센 값과 같은지 — 선수별 솔로랭크 알림 기기 수 */
    const expectSolo = subsNow.reduce(function (n, s) {
      return n + ((s && s.prefs && Array.isArray(s.prefs.solo) && s.prefs.solo.indexOf('doran') > -1) ? 1 : 0);
    }, 0);
    const doranRow = (warmCfg.json.playerStats || []).filter(function (p) { return p.key === 'doran'; })[0] || {};
    check('v3.67.4 선수별 숫자가 목록으로 센 값과 같음(도란)', doranRow.solo === expectSolo,
      doranRow.solo + ' vs ' + expectSolo);
    const expectKo = subsNow.filter(function (s) { return s && typeof s.lang === 'string' && s.lang === 'ko'; }).length;
    check('v3.67.4 언어별 숫자가 목록으로 센 값과 같음(ko)', warmCfg.json.langStats.counts.ko === expectKo,
      warmCfg.json.langStats.counts.ko + ' vs ' + expectKo);

    /* ③ 저장·점검은 기기별 사본(dk:sub:idx)으로 — 목록을 읽지 않습니다. */
    const save2 = await call(subscribe2, { method: 'POST', url: '/api/subscribe', body: body2 });
    check('v3.67.4 새 구독 저장 + 사본(해시) 1칸 기록', save2.json && save2.json.ok === true && save2.json.created === true, save2.status);
    const idxObj = JSON.parse((kv.get('dk:sub:idx') || {}).value || '{}');
    check('v3.67.4 사본에 비교할 값(키 지문·설정·언어) 있음',
      !!(idxObj && Object.keys(idxObj).length) && JSON.stringify(idxObj).indexOf('BKidxP256Key') > -1, Object.keys(idxObj).length + '칸');

    kvLog.length = 0;
    const again2 = await call(subscribe2, { method: 'POST', url: '/api/subscribe', body: body2 });
    check('v3.67.4 같은 내용 재전송 → unchanged + 목록 읽기·쓰기 없음',
      again2.json && again2.json.unchanged === true && kvLog.indexOf('GET dk:subs') === -1 && kvLog.indexOf('SET dk:subs') === -1,
      kvLog.join(','));

    kvLog.length = 0;
    const verify2 = await call(subscribe2, { url: '/api/subscribe?endpoint=' + encodeURIComponent(ep2) });
    check('v3.67.4 구독 점검 → 목록 없이 registered',
      verify2.json && verify2.json.status === 'registered' && kvLog.indexOf('GET dk:subs') === -1, kvLog.join(','));
    check('v3.67.4 구독 점검 응답에 prefs·total 유지', !!(verify2.json && verify2.json.prefs) && verify2.json.total === subsNow.length + 1,
      verify2.json && JSON.stringify({ total: verify2.json.total }));

    /* ④ 사본이 비어 있으면(배포 직후·새 기기) 목록으로 확인하고 그 자리에서 다시 채웁니다. */
    kv.delete('dk:sub:idx');
    kv.delete('dk:sub:idx:full');   /* '목록 전체를 한 번 채웠다' 표시까지 지워야 배포 직후 상태 */
    kvLog.length = 0;
    const verifyCold = await call(subscribe2, { url: '/api/subscribe?endpoint=' + encodeURIComponent(ep2) });
    check('v3.67.4 사본이 없으면 목록으로 확인 후 registered',
      verifyCold.json && verifyCold.json.status === 'registered' && kvLog.indexOf('GET dk:subs') > -1, kvLog.join(','));
    const idxRebuilt = JSON.parse((kv.get('dk:sub:idx') || {}).value || '{}');
    check('v3.67.4 그 자리에서 사본을 다시 채움(명령 1회) + 채움 표시', Object.keys(idxRebuilt).length > 0 &&
      !!kv.get('dk:sub:idx:full'), Object.keys(idxRebuilt).length + '칸');

    /* ⑤ 삭제하면 사본도 같이 빠지고, 빠진 뒤에는 목록 없이 바로 응답합니다. */
    const del2 = await call(subscribe2, { method: 'DELETE', url: '/api/subscribe', body: { endpoint: ep2 } });
    check('v3.67.4 DELETE → removed:true + 사본 삭제', del2.json && del2.json.removed === true, JSON.stringify(del2.json));
    const idxAfterDel = JSON.parse((kv.get('dk:sub:idx') || {}).value || '{}');
    check('v3.67.4 삭제한 기기의 사본이 남지 않음',
      Object.keys(idxAfterDel).every(function (k) { return JSON.stringify(idxAfterDel[k]).indexOf('BKidxP256Key') === -1; }), null);
    kvLog.length = 0;
    const delAgain = await call(subscribe2, { method: 'DELETE', url: '/api/subscribe', body: { endpoint: ep2 } });
    check('v3.67.4 이미 없는 기기 DELETE → 목록 읽지 않음(사본이 다 채워진 뒤)',
      delAgain.json && delAgain.json.removed === false && kvLog.indexOf('GET dk:subs') === -1, kvLog.join(','));

    /* ⑥ 만료 정리 때도 사본을 같이 지웁니다. */
    const checkSrc2 = fs.readFileSync(path.join(root, 'api/check.js'), 'utf8');
    check('v3.67.4 크론이 만료 정리할 때 사본도 삭제(subidx.delMany)',
      /subidx\.delMany\(goneIds\)/.test(checkSrc2), null);
    const cfgSrc2 = fs.readFileSync(path.join(root, 'api/config.js'), 'utf8');
    check('v3.67.4 전체 발송 만료 정리도 사본·요약까지 맞춤',
      /subidx\.delMany\(gone\)/.test(cfgSrc2) && /subsmeta\.META_KEY, subsmeta\.of\(left\)/.test(cfgSrc2), null);
  }
  /* --- v3.67.26 🔔 푸시 구독 정본(dk:subs) 동기화 — truth=1 점검 · force 재저장 · 앱 소스 --- */
  {
    const subscribe3 = require('../api/subscribe');
    const pushLib3 = require('../api/_lib/push');
    const ep3 = 'https://push.example.com/truth-' + crypto.randomBytes(6).toString('hex');
    const id3 = pushLib3.subId(ep3);
    const makeBody3 = function (extra) {
      const b = {
        subscription: { endpoint: ep3, keys: { p256dh: 'BKtruthP256Key', auth: 'truthAuthKey' } },
        prefs: { solo: ['doran'], official: true, live: true, notice: true },
        lang: 'ko', ua: 'truth-ua'
      };
      if (extra) Object.assign(b, extra);
      return b;
    };
    const dropFromCanon = function () {
      const list = JSON.parse((kv.get('dk:subs') || {}).value || '[]');
      kv.set('dk:subs', { value: JSON.stringify(list.filter(function (s) { return s.id !== id3; })), exp: 0 });
    };
    const inCanon = function () {
      const list = JSON.parse((kv.get('dk:subs') || {}).value || '[]');
      return list.some(function (s) { return s.id === id3; });
    };
    const idxHas3 = function () {
      const obj = JSON.parse((kv.get('dk:sub:idx') || {}).value || '{}');
      return Object.keys(obj).some(function (k) { return JSON.stringify(obj[k]).indexOf('BKtruthP256Key') > -1; });
    };
    const save3 = await call(subscribe3, { method: 'POST', url: '/api/subscribe', body: makeBody3() });
    check('v3.67.26 구독 저장', save3.json && save3.json.ok === true && save3.json.created === true && inCanon() && idxHas3(),
      JSON.stringify(save3.json));

    /* 정본에서만 몰래 빼고 사본(dk:sub:idx)은 그대로 남긴 상태 — v3.67.25 까지 놓치던 경우 */
    dropFromCanon();
    const plainAgain = await call(subscribe3, { method: 'POST', url: '/api/subscribe', body: makeBody3() });
    check('v3.67.26 force 없이 같은 내용 재전송 → 사본에 막혀 unchanged(정본 누락 그대로)',
      plainAgain.json && plainAgain.json.unchanged === true && !inCanon(), JSON.stringify(plainAgain.json));

    kvLog.length = 0;
    const forced = await call(subscribe3, { method: 'POST', url: '/api/subscribe', body: makeBody3({ force: true }) });
    check('v3.67.26 force:true → 사본 스킵을 건너뛰고 정본을 읽어 다시 저장',
      forced.json && forced.json.ok === true && forced.json.created === true && inCanon() &&
        kvLog.indexOf('GET dk:subs') > -1, JSON.stringify(forced.json));

    /* 다시 정본에서 빼 둔 뒤 truth=1 점검 — 사본만 보고 registered 로 속지 않고 missing + 사본 정리 */
    dropFromCanon();
    const fakeOk = await call(subscribe3, { url: '/api/subscribe?endpoint=' + encodeURIComponent(ep3) });
    check('v3.67.26 truth 없는 기존 점검은 사본만 봐 registered(빠른 길 유지)',
      fakeOk.json && fakeOk.json.registered === true && kvLog.length >= 0 && fakeOk.json.status === 'registered',
      JSON.stringify(fakeOk.json));
    kvLog.length = 0;
    const truthMiss = await call(subscribe3, { url: '/api/subscribe?endpoint=' + encodeURIComponent(ep3) + '&truth=1' });
    check('v3.67.26 truth=1 은 정본(dk:subs)을 읽어 빠진 기기를 missing 으로',
      truthMiss.json && truthMiss.json.registered === false && truthMiss.json.status === 'missing' &&
        kvLog.indexOf('GET dk:subs') > -1, JSON.stringify(truthMiss.json));
    check('v3.67.26 정본에 없는 기기의 사본 삭제', !idxHas3(), null);
    const truthMiss2 = await call(subscribe3, { url: '/api/subscribe?endpoint=' + encodeURIComponent(ep3) + '&truth=1' });
    check('v3.67.26 사본이 지워진 뒤에도 truth=1 은 missing', truthMiss2.json && truthMiss2.json.status === 'missing',
      JSON.stringify(truthMiss2.json));

    const save4 = await call(subscribe3, { method: 'POST', url: '/api/subscribe', body: makeBody3() });
    check('v3.67.26 정리 뒤 일반 POST 로도 다시 저장됨', save4.json && save4.json.ok === true && inCanon(), JSON.stringify(save4.json));
    const truthOk = await call(subscribe3, { url: '/api/subscribe?endpoint=' + encodeURIComponent(ep3) + '&truth=1' });
    check('v3.67.26 truth=1 정본 확인 registered + 사본 다시 채움',
      truthOk.json && truthOk.json.status === 'registered' && truthOk.json.registered === true && idxHas3(),
      JSON.stringify(truthOk.json));

    /* 앱 소스 — 정본 점검 · force · 검증 키 v2 */
    const appSrc3 = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
    check('v3.67.26 앱: checkPushOnServer 가 truth=1 로 정본 확인',
      /api\/subscribe\?endpoint=' \+ encodeURIComponent\(ep\) \+ '&truth=1&_='/.test(appSrc3), null);
    check('v3.67.26 앱: postSubscription(force) 가 force:true 전송 · pushSaveNow 가 force 전달',
      /function postSubscription\(force\)/.test(appSrc3) && /body\.force = true/.test(appSrc3) &&
      /function pushSaveNow\(reg, sub, allowRenew, force\)/.test(appSrc3) && /postSubscription\(force\)/.test(appSrc3) &&
      /pushSaveNow\(reg, sub, true, true\)/.test(appSrc3), null);
    check('v3.67.26 앱: 테스트 알림 성공 시 postSubscription(true) 정본 재동기화',
      /if \(d && d\.ok\)\s*\{[^}]*postSubscription\(true\)/.test(appSrc3), null);
    check('v3.67.26 앱: PUSH_VERIFY_KEY v2', /PUSH_VERIFY_KEY = 'dk\.signal\.push\.verify\.v2'/.test(appSrc3), null);
    const swSrc3 = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
    check('v3.67.26 sw 캐시 v157', /const CACHE = 'dk-signal-v1(?:5[7-9]|6\d)'/.test(swSrc3), null);

    const clean3 = await call(subscribe3, { method: 'DELETE', url: '/api/subscribe', body: { endpoint: ep3 } });
    check('v3.67.26 테스트 기기 정리', clean3.json && clean3.json.removed === true, JSON.stringify(clean3.json));
  }
  /* --- v3.67.28 🔔 알림 진단 UI · 앱 닫고 10초 뒤 테스트 --- */
  {
    const appSrc28 = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
    const htmlSrc28 = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const cssSrc28 = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
    const i18nSrc28 = fs.readFileSync(path.join(root, 'i18n.js'), 'utf8');
    const swSrc28 = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
    const cfgSrc28 = fs.readFileSync(path.join(root, 'api/config.js'), 'utf8');

    check('v3.67.28 index: 10초 테스트 버튼 주위 안내 · 진단 박스 마크업',
      /id="test10Btn"[^>]*data-i18n="notify\.test10"/.test(htmlSrc28) &&
        /id="test10Hint"[^>]*data-i18n="notify\.test10Hint"/.test(htmlSrc28) &&
        /id="pushDiag"/.test(htmlSrc28) && /id="pushDiagTitle"/.test(htmlSrc28) &&
        /id="pushDiagFix"/.test(htmlSrc28) && /id="pushDiagFixHint"/.test(htmlSrc28) &&
        /id="pushDiagAct"[^>]*hidden/.test(htmlSrc28), null);
    check('v3.67.28 app: 시트를 열 때마다 서버 정본(truth=1) 진단 박스 조회',
      /function openAlertSheet\(\)[\s\S]*?refreshPushDiag\(\);/.test(appSrc28) &&
        /function refreshPushDiag\(\)/.test(appSrc28) && /checkPushOnServer\(sub\.endpoint\)/.test(appSrc28) &&
        /function renderPushDiag\(\)/.test(appSrc28), null);
    check('v3.67.28 app: registered/missing/gone/nosub 상태 + [지금 다시 등록] 배선',
      /DKPS\.diagState\(/.test(appSrc28) && /setAttribute\('data-mode'/.test(appSrc28) &&
        /function pushDiagFixNow\(\)/.test(appSrc28) && /pushSaveNow\(reg, sub, true, true\)/.test(appSrc28) &&
        /renewPushSubscription\(reg, sub\)/.test(appSrc28) && /syncPush\(true\)\.then/.test(appSrc28), null);
    check('v3.67.28 app: [앱 닫고 10초 뒤 테스트] 는 delayMs 10000 · 3초 버튼은 3000 유지',
      /\$\('#test10Btn'\)/.test(appSrc28) && /sendTest\(10000\)/.test(appSrc28) && /sendTest\(3000\)/.test(appSrc28) &&
        /Number\(delayMs\) >= 10000 \? 10000 : 3000/.test(appSrc28), null);
    check('v3.67.28 app: 10초 테스트 안내·완료·재연결 문구 키 사용',
      /banner\.test10Note/.test(appSrc28) && /banner\.test10Done/.test(appSrc28) &&
        /banner\.test10Title/.test(appSrc28) && /banner\.pushRenewedNote10/.test(appSrc28), null);
    check('v3.67.28 css: 2열 버튼 · 민트/경고 진단 박스 · 다크·화이트 테마 · hidden 처리',
      /\.ping-btns\s*\{[^}]*grid-template-columns:\s*repeat\(2/.test(cssSrc28) &&
        /\.pdiag\[data-mode="ok"\]/.test(cssSrc28) && /\.pdiag\[data-mode="warn"\]/.test(cssSrc28) &&
        /html\[data-base="white"\] \.pdiag\[data-mode="ok"\]/.test(cssSrc28) &&
        /\.pdiag\[hidden\]\s*\{\s*display:\s*none/.test(cssSrc28), null);

    /* 10개국어 27키 검증 */
    const i18nBox28 = {
      window: {},
      navigator: { language: 'ko-KR', languages: ['ko-KR'] },
      document: { documentElement: { setAttribute: function () {} }, title: '', querySelector: function () { return null; } },
      console
    };
    vm.createContext(i18nBox28);
    vm.runInContext(i18nSrc28, i18nBox28, { filename: 'i18n.js' });
    const I18N28 = i18nBox28.window.I18N;
    const LANGS28 = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];
    const KEYS28 = ['notify.test10', 'notify.test10Hint', 'banner.test10Title', 'banner.test10Note', 'banner.test10Done',
      'banner.pushRenewedNote10', 'diag.loading', 'diag.okTitle', 'diag.warnTitle', 'diag.noSub', 'diag.noAlerts',
      'diag.permDenied', 'diag.errorTitle', 'diag.errorSub', 'diag.fix', 'diag.fixing', 'diag.fixHint', 'diag.fixFail',
      'diag.soloAll', 'diag.soloNames', 'diag.official', 'diag.live', 'diag.notice', 'diag.sumAll', 'diag.sumNone',
      'diag.sumSpoiler', 'diag.checked'];
    const miss28 = [];
    LANGS28.forEach(function (c) {
      const have = I18N28.keys(c);
      KEYS28.forEach(function (k) { if (have.indexOf(k) < 0) miss28.push(c + ':' + k); });
    });
    check('v3.67.28 알림 진단·10초 테스트 문구 27키 × 10개국어 존재', miss28.length === 0, miss28.slice(0, 10).join(','));
    const bad28 = [];
    const koT28 = {};
    LANGS28.forEach(function (c) {
      I18N28.setLang(c, { silent: true });
      KEYS28.forEach(function (k) {
        const v = I18N28.t(k, { time: 'x', names: 'Doran' });
        if (c === 'ko') koT28[k] = v;
        if (!v || v === k) bad28.push(c + ':' + k + ':empty');
        else if (c !== 'ko' && /[\uAC00-\uD7A3]/.test(v)) bad28.push(c + ':' + k + ':hangul');
        else if (/\{[a-z]+\}/.test(v)) bad28.push(c + ':' + k + ':var');
      });
    });
    check('v3.67.28 새 문구 비어 있지 않고 · 다른 언어에 한국어·미치환 변수 없음', bad28.length === 0, bad28.slice(0, 10).join(','));
    const same28 = [];
    LANGS28.filter(function (c) { return c !== 'ko'; }).forEach(function (c) {
      I18N28.setLang(c, { silent: true });
      KEYS28.forEach(function (k) { if (I18N28.t(k, { time: 'x', names: 'Doran' }) === koT28[k]) same28.push(c + ':' + k); });
    });
    I18N28.setLang('ko', { silent: true });
    check('v3.67.28 새 문구가 다른 언어에서 한국어와 같지 않음', same28.length === 0, same28.slice(0, 10).join(','));
    check('v3.67.28 sw 캐시 v161 · api/config VERSION 3.67.28',
      /const CACHE = 'dk-signal-v16[1-9]'/.test(swSrc28) && /const VERSION = '3\.67\.(?:2[89]|[3-9]\d)'/.test(cfgSrc28), null);
    check('v3.67.28 vercel: subscribe maxDuration 20 (10초 대기 + 발송 여유)',
      /"api\/subscribe\.js":\s*\{\s*"maxDuration":\s*20\s*\}/.test(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')), null);
  }
  /* --- v3.67.4 🧾 Upstash 2차 최적화 ② — FAN CHEER 집계만 CDN 10초 · 주간 한정 5초 폴링 · sw v134 --- */
  {
    const cheerFn2 = require('../api/cheer');
    const cnt = await call(cheerFn2, { url: '/api/cheer?counts=1' });
    const cntHdr = cnt.headers['cache-control'] || '';
    check('v3.67.4 /api/cheer?counts=1 → CDN s-maxage=10 + 브라우저 max-age=0 + stale-while-revalidate=20',
      /public/.test(cntHdr) && /s-maxage=10/.test(cntHdr) && /max-age=0/.test(cntHdr) &&
      /stale-while-revalidate=20/.test(cntHdr), cntHdr);
    check('v3.67.4 counts 응답 모양 그대로(선수 5명·total 숫자)',
      cnt.json && cnt.json.ok === true && !!cnt.json.counts && typeof cnt.json.counts.total === 'number' &&
      Object.keys(cnt.json.counts.players || {}).length === 5,
      cnt.json && JSON.stringify({ total: cnt.json.counts && cnt.json.counts.total }));
    const lst2 = await call(cheerFn2, { url: '/api/cheer?player=doran&sort=new&offset=0&limit=2' });
    check('v3.67.4 목록(응원 글) 응답은 no-store 그대로', /no-store/.test(lst2.headers['cache-control'] || ''),
      lst2.headers['cache-control']);
    const brf2 = await call(cheerFn2, { url: '/api/cheer?brief=1&player=doran' });
    /* v3.67.30 — brief 는 CDN 5분 캐시로 바뀜(앱은 내 동작 뒤 v 를 올려 즉시 새 값을 받음). */
    const brf2Hdr = brf2.headers['cache-control'] || '';
    check('v3.67.30 brief 응답 → CDN s-maxage=300 + 브라우저 max-age=0',
      /public/.test(brf2Hdr) && /s-maxage=300/.test(brf2Hdr) && /max-age=0/.test(brf2Hdr),
      brf2Hdr);
    const post2 = await call(cheerFn2, {
      method: 'POST',
      url: '/api/cheer',
      headers: { origin: 'https://dk-signal.vercel.app', 'x-forwarded-for': '10.9.9.9' },
      body: { action: 'nope', player: 'doran', device: 'cdncache-dev' }
    });
    check('v3.67.4 POST 경로 응답은 no-store 그대로', post2.status === 400 &&
      /no-store/.test(post2.headers['cache-control'] || ''), post2.status + ' ' + post2.headers['cache-control']);
    const cheerSrc134 = fs.readFileSync(path.join(root, 'api/cheer.js'), 'utf8');
    check('v3.67.4 COUNTS_CACHE 는 정의 1곳 + counts 분기 1곳만(목록·brief·POST 는 안 쒬)',
      (cheerSrc134.match(/COUNTS_CACHE/g) || []).length === 2 &&
      /q\.counts === '1'[\s\S]{0,400}COUNTS_CACHE/.test(cheerSrc134), null);

    const goodsSrc2 = fs.readFileSync(path.join(root, 'games/goods.html'), 'utf8');
    check('v3.67.4 주간 한정(weekly=1) 폴링 5초',
      /if\(W3\.busy\) return;\s*\n\s*w3refresh\(true\);\s*\n\s*\}, 5000\);/.test(goodsSrc2), null);
    check('v3.67.4 폴링 주석도 5초', /번호판·확정 화면에서만 · 5초/.test(goodsSrc2), null);
    const swSrc134 = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
    /* v3.67.6 에서 v136 으로 올렸습니다 — 예전 캐시(v135)를 물고 있는 기기가 새 화면을 받도록. */
    check("v3.67.6 sw 캐시 버전 올림(v136)", /const CACHE = 'dk-signal-v1(?:3[6-9]|[4-9]\d)';/.test(swSrc134), null);
    const appSrc676 = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
    const cssSrc676 = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
    const i18nSrc676 = fs.readFileSync(path.join(root, 'i18n.js'), 'utf8');
    check('v3.67.6 시안 C-2 민트 리플레이 바(.si-replay-bar) 생성',
      /function siReplayBarHTML\(m\)/.test(appSrc676) && /class="si-replay-bar"/.test(appSrc676), null);
    check('v3.67.6 제목 줄의 작은 리플레이 태그 제거',
      !/matchTagsHTML\(m\.matchId\) \+ replayTagHTML\(m\.matchId\)/.test(appSrc676), null);
    check('v3.67.6 민트 바 스타일 + 화이트 테마 오버라이드',
      /\.si-replay-bar \{/.test(cssSrc676) && /html\[data-base="white"\] \.si-replay-bar \{/.test(cssSrc676), null);
    check('v3.67.6 솔랭 풀영상 보기 10개국어', (i18nSrc676.match(/'solo\.watchReplay':/g) || []).length === 10, null);
  }

  /* --- v3.61.0 ① 📖 메시지북 참여 동선 · ② 📚 시즌 책장 · ③ 🏠 홈 슬림화 · ④ 🔔 SW 구독 복구 --- */
  {
    const idxSrc2 = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const cssSrc2 = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
    const i18nSrc2 = fs.readFileSync(path.join(root, 'i18n.js'), 'utf8');
    const swSrc2 = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
    const subSrc2 = fs.readFileSync(path.join(root, 'api/subscribe.js'), 'utf8');
    const cheerSrc2 = fs.readFileSync(path.join(root, 'api/cheer.js'), 'utf8');
    check('v3.61.0 메시지북 앙케이트 카드·다음 코너 CTA (v3.65.1 — 첫머리 참여 바·코너 칩은 삭제)',
      !/id="mkJoin"/.test(idxSrc2) && !/id="mkQuick"/.test(idxSrc2) && /id="fcPoll"/.test(idxSrc2) &&
      /id="fpNext"/.test(idxSrc2) && /data-mk-corner="first"/.test(idxSrc2) &&
      (idxSrc2.indexOf('id="fcPoll"') > idxSrc2.indexOf('id="fcRx"')) &&
      /mkRenderFlow/.test(appSrc) && /mkOpenCorner/.test(appSrc) &&
      /bookPoll/.test(cheerSrc2) && /lite === 'poll'/.test(cheerSrc2), null);
    check('v3.61.0 SEASON SHELF 가로 스크롤·최소 폭/히트·2027 신간·펼친 책',
      /rc-shelfscroll/.test(cssSrc2) && /min-width: 34px/.test(cssSrc2) && /inset: 0 -5px/.test(cssSrc2) &&
      /rc-spine-sill/.test(cssSrc2) && /rc-ribbon/.test(cssSrc2) && /rc-pages/.test(cssSrc2) &&
      /rc-spine\b[^}]*is-new/.test(cssSrc2) && /rcBookBox/.test(appSrc) && /rcShelfCenter/.test(appSrc) &&
      /'GRF'/.test(appSrc) && !/'GBF'/.test(appSrc), null);
    const offDefault = (appSrc.match(/offDefault: true/g) || []).length;
    check('v3.61.0 홈 기본값 = 핵심 카드 + 한 줄 통합 안내 + 나머지 4개 기본 꺼짐',
      offDefault === 4 && /id="guideBn"/.test(idxSrc2) && /presetSlim/.test(appSrc) &&
      /renderGuideBanner/.test(appSrc) && /HOME_LEGACY_BANNERS = false/.test(appSrc), 'offDefault=' + offDefault);
    check('v3.61.0 pushsubscriptionchange 자동 복구(oldEndpoint·VAPID·renew 재시도)',
      /oldEndpoint/.test(swSrc2) && /swVapidKey/.test(swSrc2) && /out\.renew/.test(swSrc2) &&
      /oldEndpoint/.test(subSrc2) && /inherit/.test(subSrc2) && /isGone\(inherit\.id\)/.test(subSrc2), null);
    const vi = i18nSrc2.indexOf('var V361 =');
    const vj = i18nSrc2.indexOf('Object.keys(V361)', vi);
    const V361 = i18nSrc2.slice(vi, vj);
    const keysNeeded = ['mk.joinTitle', 'mk.joinSub', 'mk.pollLead', 'mk.next', 'mk.seeAll', 'rc.shelfHint',
      'rc.seasonSummary', 'rc.gamesUnit', 'rc.champSub', 'rc.wrBar', 'rc.nextVol', 'rc.nextVolNote', 'rc.newBook',
      'hc.presetSlim', 'hc.moreOn', 'gd.survey', 'gd.vote', 'gd.game'];
    const langs = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];
    const block = JSON.parse(V361.slice(V361.indexOf('{'), V361.lastIndexOf('}') + 1));
    const miss361 = [];
    langs.forEach(function (l) {
      if (!block[l]) { miss361.push(l + ':*'); return; }
      keysNeeded.forEach(function (k) { if (!String(block[l][k] || '').trim()) miss361.push(k + ':' + l); });
    });
    check('v3.61.0 새 문구 10개국어 누락 0', miss361.length === 0, miss361.slice(0, 6).join(','));
  }
  /* --- v3.60.3 b.stage Awards 대상 본선(12.11 10:00~12.20 23:59) 반영 --- */
  {
    const dataSrc = fs.readFileSync(path.join(root, 'data.js'), 'utf8');
    const FINAL_ID = '6b1ac05787fdb52864f0147f';
    const cfgSrc = fs.readFileSync(path.join(root, 'api/config.js'), 'utf8');
    check('v3.60.3 본선 poll id·공식 URL·마감(12.20 23:59)',
      cfgSrc.indexOf("BSTAGE_POLL_ID = '" + FINAL_ID + "'") > 0 &&
      cfgSrc.indexOf("Date.parse('2026-12-20T23:59:59+09:00')") > 0 &&
      dataSrc.indexOf('https://bstageplus.com/ranking/' + FINAL_ID) > 0, null);
    const VS = (function () {
      const vm = require('vm');
      const i = dataSrc.indexOf('const VOTES = [');
      const j = dataSrc.indexOf('\n];', i);
      const box = {};
      vm.runInNewContext(dataSrc.slice(i, j + 3) + '\nthis.__V = VOTES;', box);
      return box.__V || [];
    })();
    const fin = VS.filter(function (v) { return v.id === 'bstage-doran-2026-final'; })[0];
    check('v3.60.3 본선 투표 항목(기간·bstage·dk·timed)',
      !!fin && fin.start === '2026-12-11T10:00:00+09:00' && fin.deadline === '2026-12-20T23:59:00+09:00' &&
      fin.bstage === true && fin.dk === true && fin.timed === true, fin && JSON.stringify({ s: fin.start, d: fin.deadline }));
    check('v3.60.3 본선 항목 VOTES 맨 앞 + 예선은 마감 기록(bstage:false)',
      VS[0].id === 'bstage-doran-2026-final' &&
      VS.filter(function (v) { return v.id === 'bstage-doran-2026'; })[0].bstage === false, VS[0].id);
    const LANGS10 = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];
    const KEYS = ['event', 'title', 'calLabel', 'short', 'calTitle', 'calSub', 'candidate', 'candidateNote', 'method', 'rule'];
    const missing = [];
    KEYS.forEach(function (k) {
      LANGS10.forEach(function (l) {
        if (!fin || !fin[k] || !String(fin[k][l] || '').trim()) missing.push(k + ':' + l);
      });
    });
    check('v3.60.3 본선 10개국어 문구 누락 0', missing.length === 0, missing.slice(0, 6).join(','));
    check('v3.60.3 본선 도란 표기(zh 崔玄准 · tw 崔玄準)',
      !!fin && fin.candidate.zh === 'Doran（崔玄准）' && fin.candidate.tw === 'Doran（崔玄準）', null);
  }
  /* --- v3.59.2 홈 하단 빈 막대 4개 — fixed 4종은 3열 카드로 만들지 않음 --- */
  {
    const fixedIds = (appSrc.match(/\{ id: '[a-z]+'[^}]*fixed: true \}/g) || []).map(function (s) { return (s.match(/id: '([a-z]+)'/) || [])[1]; });
    check('v3.59.2 HOME_CARDS fixed 4종(투표·티켓팅·설문·오늘의 질문)',
      fixedIds.length === 4 && ['dday', 'game', 'survey', 'q'].every(function (id) { return fixedIds.indexOf(id) >= 0; }), fixedIds.join(','));
    /* layoutHome 카드 목록 만들 때 fixed 를 건너뛰어야 빈 .hc-card 가 남지 않습니다. */
    const layoutSrc = (appSrc.match(/function layoutHome\(\)[\s\S]*?\n  \}/) || [''])[0];
    check('v3.59.2 layoutHome 이 fixed 카드를 만들지 않음(빈 막대 4개 회귀)',
      /var c = homeCardMeta\(id\);/.test(layoutSrc) && /if \(c\.fixed\) return;/.test(layoutSrc) &&
      layoutSrc.indexOf('if (c.fixed) return;') < layoutSrc.indexOf('makeHomeCard(c)'), null);
  }
  /* --- v3.59.1 9개국어 선수 닉네임 영문 통일 (ko만 한글) --- */
  {
    const { PLAYERS: PS } = require(path.join(root, 'api/_lib/players.js'));
    const EN = { doran: 'Doran', kanavi: 'Kanavi', showmaker: 'ShowMaker', smash: 'Smash', delight: 'Delight' };
    const LANGS = ['en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];
    const bad = [];
    PS.forEach(function (p) {
      if (!p.names || !p.names.ko) bad.push(p.key + ':ko') ;
      LANGS.forEach(function (l) { if (p.names[l] !== EN[p.key]) bad.push(p.key + ':' + l + '=' + p.names[l]); });
    });
    check('v3.59.1 players.js 닉네임 영문 통일 (ko 한글 유지)', bad.length === 0, bad.join(',') || null);
    const dsrc = fs.readFileSync(path.join(root, 'data.js'), 'utf8');
    const isrc = fs.readFileSync(path.join(root, 'i18n.js'), 'utf8');
    const tsrc = fs.readFileSync(path.join(root, 'games/ticketing.html'), 'utf8');
    const oldNames = ['ドラン', 'カナビ', 'ショウメイカー', 'ショーメイカー', 'スマッシュ', 'ディライト',
      '多兰', '多蘭', '卡纳维', '卡納維', '秀梅克', '斯马什', '斯馬什', '迪莱特', '迪萊特'];
    const leaked = [];
    [[dsrc, 'data.js'], [isrc, 'i18n.js'], [tsrc, 'ticketing.html']].forEach(function (pair) {
      oldNames.forEach(function (n) { if (pair[0].indexOf(n) >= 0) leaked.push(pair[1] + ':' + n); });
    });
    check('v3.59.1 화면·i18n·티켓팅 잔여 한자·가나 닉네임 0', leaked.length === 0, leaked.join(',') || null);
    const jaNames = ['Doran', 'Kanavi', 'ShowMaker', 'Smash', 'Delight'];
    check('v3.59.1 data.js nameJa·nameZh·nameTw 영문', PS.every(function (p) {
      const m = dsrc.match(new RegExp("key: '" + p.key + "'[\\s\\S]{0,400}?nameTw: '([^']+)'"));
      return m && m[1] === EN[p.key];
    }) && jaNames.every(function (n) { return dsrc.indexOf("nameJa: '" + n + "'") >= 0; }), null);
  }
  /* --- v3.59.0 기록실 3화면 정적 번들 --- */
  const careerSrc = fs.readFileSync(path.join(root, 'career.js'), 'utf8');
  let CAREER = null;
  try { CAREER = JSON.parse(careerSrc.slice(careerSrc.indexOf('{'), careerSrc.lastIndexOf(';'))); } catch (e) {}
  check('v3.59.0 career.js 정적 번들 (5인 · 173종 · 151/154)', !!CAREER && Object.keys(CAREER.players).length === 5 &&
    CAREER.total === 173 && CAREER.unionTier1 === 151 && CAREER.unionAll === 154 && CAREER.players.doran.career.games === 972, null);
  check('v3.59.0 기록실 3탭 · 5인 컬러 · 서버 호출 0', /data-rc-tab="report"/.test(fs.readFileSync(path.join(root, 'index.html'), 'utf8')) &&
    /data-rc-tab="dex"/.test(fs.readFileSync(path.join(root, 'index.html'), 'utf8')) &&
    /data-rc-tab="shelf"/.test(fs.readFileSync(path.join(root, 'index.html'), 'utf8')) &&
    /--p-showmaker: #88DBE1/.test(fs.readFileSync(path.join(root, 'styles.css'), 'utf8')) &&
    /window\.CAREER/.test(appSrc) && !/fetch\(.*career/i.test(appSrc), null);
  /* --- v3.56.2 티켓팅: 난이도 배지 제거 · 모드 전환 · 닉네임 · 실제 랭킹 · /api/ticketing --- */
  const tkGameSrc = fs.readFileSync(path.join(root, 'games/ticketing.html'), 'utf8');
  const tkApiSrc = fs.readFileSync(path.join(root, 'api/ticketing.js'), 'utf8');
  const tkLibSrc = fs.readFileSync(path.join(root, 'api/_lib/ticketing.js'), 'utf8');
  check('ticketing: 경기 옆 난이도 배지(sr-diff) 완전 제거', !/sr-diff/.test(tkGameSrc), null);
  check('ticketing: 난이도 칩(쉬움·보통·어려움) + 대기 3초/10초', /id="diffChips"/.test(tkGameSrc) &&
    /data-diff="easy"/.test(tkGameSrc) && /data-diff="hell"/.test(tkGameSrc) &&
    /data-tk="speed\.3"/.test(tkGameSrc) && /data-tk="speed\.10"/.test(tkGameSrc), null);
  check('ticketing: 가상 랭킹·가상 참가 문구 제거', !/가상 랭킹/.test(tkGameSrc) && !/가상 참가/.test(tkGameSrc) &&
    !/도토리단장/.test(tkGameSrc) && !/RANKING/.test(tkGameSrc), null);
  check('ticketing: 닉네임·TOP 10 랭킹 UI + 서버 연동', /id="nickInput"/.test(tkGameSrc) && /id="lbList"/.test(tkGameSrc) &&
    /var TK_API = '\/api\/ticketing'/.test(tkGameSrc) && /function recordPlay\(/.test(tkGameSrc), null);
  check('ticketing: 화면 문구 10개국어(?lang=) 키', /'diff\.hell':\{ko:/.test(tkGameSrc) && /'lb\.empty':\{ko:/.test(tkGameSrc) &&
    /'nick\.hint':\{ko:/.test(tkGameSrc), null);
  check('api/ticketing: 한 판 기록 + 공개/관리자 조회 + 닉네임 차단', /function handler/.test(tkApiSrc) &&
    /blockNick/.test(tkApiSrc) && /checkNick/.test(tkApiSrc) &&
    /async function record/.test(tkLibSrc) && /async function summary/.test(tkLibSrc) && /dk:tk:lb:/.test(tkLibSrc), null);

  /* --- v3.57.2 🐾 친구들 도감 7종 완주 서버 집계 (/api/ticketing action:'dex') ---
   *  앱이 7/7 을 처음 채운 기기에서 1회 보고 → 기기 해시로 한 번만 집계 · 관리자 GET 에 dex 요약 */
  const tkFn = require('../api/ticketing');
  const tkPost = function (body, headers) {
    return call(tkFn, { method: 'POST', url: '/api/ticketing', headers: headers || {}, body: body });
  };
  const dx1 = await tkPost({ action: 'dex', device: 'smoke-dex-a', count: 7 }, { 'x-forwarded-for': '10.0.5.1' });
  check('dex: 7/7 첫 보고 = 완주 1명', dx1.status === 200 && dx1.json.ok === true && dx1.json.first === true &&
    dx1.json.completers === 1, dx1.status + ' ' + JSON.stringify(dx1.json));
  const dx1b = await tkPost({ action: 'dex', device: 'smoke-dex-a', count: 7 }, { 'x-forwarded-for': '10.0.5.1' });
  check('dex: 같은 기기 두 번째 보고는 다시 세지 않음', dx1b.status === 200 && dx1b.json.first === false &&
    dx1b.json.completers === 1, JSON.stringify(dx1b.json));
  const dx2 = await tkPost({ action: 'dex', device: 'smoke-dex-b', count: 7, badge: 'dkb1' }, { 'x-forwarded-for': '10.0.5.2' });
  check('dex: 다른 기기 + 딮붕이1 배지 → 완주 2명·배지 1명', dx2.status === 200 && dx2.json.completers === 2 &&
    dx2.json.badgeUsers === 1, JSON.stringify(dx2.json));
  const dx3 = await tkPost({ action: 'dex', device: 'smoke-dex-a', count: 7, badge: 'dkb1' }, { 'x-forwarded-for': '10.0.5.1' });
  check('dex: 칭호를 켜면 배지 보유 2명', dx3.status === 200 && dx3.json.completers === 2 &&
    dx3.json.badgeUsers === 2, JSON.stringify(dx3.json));
  const dxPartial = await tkPost({ action: 'dex', device: 'smoke-dex-c', count: 5 }, { 'x-forwarded-for': '10.0.5.3' });
  check('dex: 7이 아닌 수는 세지 않음(400)', dxPartial.status === 400 && dxPartial.json.error === 'not_full',
    dxPartial.status + ' ' + JSON.stringify(dxPartial.json));
  const dxPub = await call(tkFn, { url: '/api/ticketing', headers: {} });
  check('dex: 공개 GET 에는 집계를 싣지 않음', dxPub.status === 200 && dxPub.json.dex === undefined, JSON.stringify(dxPub.json && dxPub.json.dex));
  const dxAdm = await call(tkFn, { url: '/api/ticketing', headers: { 'x-admin-pin': PIN_HASH } });
  check('dex: 관리자 GET = 완주 2명·배지 2명·최근 목록', !!dxAdm.json.dex && dxAdm.json.dex.ok === true &&
    dxAdm.json.dex.completers === 2 && dxAdm.json.dex.badgeUsers === 2 && Array.isArray(dxAdm.json.dex.recent) &&
    dxAdm.json.dex.recent.length === 2, JSON.stringify(dxAdm.json.dex));
  check('dex: 오늘 처음 완주한 기기 수', dxAdm.json.dex.today === 2 && dxAdm.json.dex.week === 2, JSON.stringify(dxAdm.json.dex && { today: dxAdm.json.dex.today, week: dxAdm.json.dex.week }));
  const dxReset = await tkPost({ action: 'resetDex' }, { 'x-admin-pin': PIN_HASH });
  check('dex: 관리자 resetDex = 0명', dxReset.status === 200 && dxReset.json.ok === true, JSON.stringify(dxReset.json));
  const dxAfter = await call(tkFn, { url: '/api/ticketing', headers: { 'x-admin-pin': PIN_HASH } });
  check('dex: 초기화 뒤 완주 0명', dxAfter.json.dex.completers === 0 && dxAfter.json.dex.badgeUsers === 0, JSON.stringify(dxAfter.json.dex));

  /* --- v3.57.2 🗳️ SLL 멸망전 투표 마감 알림 (KST 23:00 · 23:30 · 각 1회) --- */
  const checkSllMod = require('../api/check');
  const sllSubs = [
    { id: 'sll-a', lang: 'ko', prefs: {} },
    { id: 'sll-b', lang: 'ko', prefs: { notice: false } },              /* 공지 알림 끔 → 제외 */
    { id: 'sll-c', lang: 'ko', prefs: { show: ['smash', 'kanavi'] } }, /* 도란 끔 → 제외 */
    { id: 'sll-d', lang: 'en', prefs: { show: ['doran', 'smash'] } },
    { id: 'sll-e', lang: 'zh' }                                         /* prefs 없음(옛 기기) → 포함 */
  ];
  const kstMs = function (s) { return Date.parse('2026-12-09T' + s + ':00+09:00'); };
  const sllDry22 = await checkSllMod.checkSllCountdown(sllSubs, true, kstMs('22:59'));
  check('sll: 22:59 에는 아직 안 보냄', sllDry22.status === 'waiting' && !sllDry22.pushes.length, JSON.stringify(sllDry22));
  const sllDry23 = await checkSllMod.checkSllCountdown(sllSubs, true, kstMs('23:00'));
  const sllPush = (sllDry23.pushes || [])[0] || {};
  /* 대상 = 공지 알림을 끄지 않은(prefs.notice !== false) 도란 구독자 2대 —
   *  notice:false 와 show 목록에 도란이 없는 기기는 빠지고, prefs 가 아예 없는 기기는
   *  기존 broadcast 규칙대로(모든 푸시와 동일) 제외됩니다. */
  check('sll: 23:00 에 1시간 전 알림 · 대상 2대(도란·공지 설정 반영)', sllDry23.status === 'preview' &&
    sllDry23.phase === '1h' && sllPush.targets === 2 && sllPush.dryRun === true, JSON.stringify(sllDry23));
  check('sll: 1시간 전 문구·링크', sllPush.preview && /SLL 멸망전 투표 마감 1시간 전/.test(sllPush.preview.title) &&
    /23:59/.test(sllPush.preview.body) && sllPush.preview.url === 'https://gamevote.sooplive.com/?idx=157',
    JSON.stringify(sllPush.preview));
  const sllDry29 = await checkSllMod.checkSllCountdown(sllSubs, true, kstMs('23:29'));
  check('sll: 23:29 까지는 같은 1시간 전 단계', sllDry29.phase === '1h', sllDry29.phase);
  const sllDry30 = await checkSllMod.checkSllCountdown(sllSubs, true, kstMs('23:30'));
  check('sll: 23:30 에 30분 전 알림', sllDry30.phase === '30m' &&
    /SLL 멸망전 투표 마감 30분 전/.test(((sllDry30.pushes || [])[0] || {}).preview.title || ''), JSON.stringify((sllDry30.pushes || [])[0] && sllDry30.pushes[0].preview));
  const sllDry59 = await checkSllMod.checkSllCountdown(sllSubs, true, kstMs('23:59'));
  check('sll: 23:59 도 30분 전 단계', sllDry59.phase === '30m', sllDry59.phase);
  const sllNext = await checkSllMod.checkSllCountdown(sllSubs, true, Date.parse('2026-12-10T00:00:00+09:00'));
  check('sll: 다음 날(12/10)에는 아무 것도 안 함', sllNext.status === 'closed' && !sllNext.pushes.length, JSON.stringify(sllNext));
  /* 중복 방지 — 실제 발송 경로(dry=false · 이 테스트는 PUSH_DRY_RUN=1 이라 메세지는 안 나감) */
  const sll1 = await checkSllMod.checkSllCountdown(sllSubs, false, kstMs('23:00'));
  const sll1b = await checkSllMod.checkSllCountdown(sllSubs, false, kstMs('23:05'));
  check('sll: 1시간 전 알림은 딱 1회(다음 분는 duplicate)', sll1.status === 'sent' && sll1b.status === 'duplicate',
    sll1.status + ' / ' + sll1b.status);
  const sll2 = await checkSllMod.checkSllCountdown(sllSubs, false, kstMs('23:30'));
  const sll2b = await checkSllMod.checkSllCountdown(sllSubs, false, kstMs('23:31'));
  check('sll: 30분 전 알림도 딱 1회', sll2.status === 'sent' && sll2b.status === 'duplicate', sll2.status + ' / ' + sll2b.status);
  const sllKeys = await Promise.all([
    require('../api/_lib/store').setNX('dk:sll2026w:1h', 'probe', 10),
    require('../api/_lib/store').setNX('dk:sll2026w:30m', 'probe', 10)
  ]);
  check('sll: 중복 키(dk:sll2026w:1h · :30m)가 남아 있어', sllKeys.every(function (v) { return v === false; }), JSON.stringify(sllKeys));
  /* 10개국어 문구 — 한국어 밖에는 한글이 섞이지 않고, 치환 토큰도 없습니다. */
  const sllBad = LANGS10.filter(function (l) {
    const rows = [notiftext.sllVote(l, '1h'), notiftext.sllVote(l, '30m')];
    if (l === 'ko') return !rows.every(function (r) { return HANGUL.test(r.title) || HANGUL.test(r.body); });
    return rows.some(function (r) { return HANGUL.test(r.title) || HANGUL.test(r.body) || /\{\w+\}/.test(r.title + r.body); });
  });
  check('sll: 10개국어 알림 문구(한국어 밖 한글·토큰 없음)', sllBad.length === 0, sllBad.join(','));
  /* --- 9a-3c. v3.54.0 세 탭 테마 배너 통일 · 큰 제목(도착지) · 클로드 스토리 --- */
  const v354Keys = ['bk.subCheer', 'bk.subPlaylist'];
  check('v3.54.0 tab subtitles in all 10 languages', v354Keys.every(function (k) {
    return (i18nBookSrc.match(new RegExp("'" + k.replace('.', '\\.') + "':", 'g')) || []).length === 10;
  }), v354Keys.map(function (k) { return k + ':' + (i18nBookSrc.match(new RegExp("'" + k.replace('.', '\\.') + "':", 'g')) || []).length; }).join(' '));
  check('old player box .fc-who is gone (html · app · css selectors harmless)',
    !/class="card fc-who"/.test(idxBookSrc) && !/id="fcWhoTitle"/.test(idxBookSrc) &&
    !/querySelector\('\.fc-who'\)/.test(appSrc), null);
  check('theme banner is not hidden and sits above the 3 sub tabs',
    /<section class="card bk-cover" id="bkCover" aria-labelledby="bkTitle">/.test(idxBookSrc) &&
    !/id="bkCover"[^>]*\shidden/.test(idxBookSrc), null);
  check('banner subtitle follows the open tab',
    /var subKey = FC\.view === 'playlist' \? 'bk\.subPlaylist'/.test(appSrc) &&
    /bk\.subCheer/.test(appSrc) && /bk\.coverSub/.test(appSrc), null);
  check('popup story head is 다섯 개의 밤이 이어지는 이야기 (10 langs)',
    /다섯 개의 밤이 이어지는 이야기/.test(idxBookSrc) &&
    (i18nBookSrc.match(/'bk\.viewStoryHead':/g) || []).length === 10 &&
    !/다섯 명의 밤이 이어지는 책/.test(idxBookSrc), null);
  check('popup story uses the Claude 5-line set (ko · 10 langs each key)',
    /'bk\.st1': '\{name\}, 은하수 너머에서 시작해요'/.test(i18nBookSrc) &&
    /'bk\.st2': '\{name\}가 나침반으로 길을 열면'/.test(i18nBookSrc) &&
    /'bk\.st3': '\{name\}의 북극성이 방향을 잡고'/.test(i18nBookSrc) &&
    /'bk\.st4': '\{name\}의 불꽃이 밤하늘을 밝히면'/.test(i18nBookSrc) &&
    /'bk\.st5': '\{name\}의 모닥불 곁, 트로피 앞에서'/.test(i18nBookSrc) &&
    ['bk.st1', 'bk.st2', 'bk.st3', 'bk.st4', 'bk.st5'].every(function (k) {
      return (i18nBookSrc.match(new RegExp("'" + k.replace('.', '\\.') + "':", 'g')) || []).length === 10;
    }), null);
  check('messagebook wording drops consent (10 langs)', !/공개에 동의한|수록에 동의한|숨김 처리된 글은 제외돼요 · 동의는/.test(i18nBookSrc) && !/공개에 동의한|수록에 동의한/.test(idxBookSrc), null);
  check('book tab badge removed', !/id="fcTabBkN"/.test(idxBookSrc) && !/fcTabBkN/.test(appSrc), null);

  /* --- 9a-5. v3.49.0 플레이리스트 팝업 — 유튜브 videoId · 가사(LRCLIB) --- */
  const songinfo = require('../api/_lib/songinfo');
  const realFetchSI = global.fetch;
  global.fetch = async function (url) {
    const u = String(url);
    if (u.indexOf('youtube.com/results') > -1) {
      return new Response('x,"videoId":"dQw4w9WgXcQ",y,"videoId":"dQw4w9WgXcQ",z', { status: 200, headers: { 'content-type': 'text/html' } });
    }
    if (u.indexOf('lrclib.net/api/get') > -1) {
      return new Response(JSON.stringify({ plainLyrics: 'first line\nsecond line', syncedLyrics: '[00:01.00] first line', instrumental: false, trackName: 'T', artistName: 'A' }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (u.indexOf('lrclib.net/api/search') > -1) {
      return new Response(JSON.stringify([{ trackName: 'T', artistName: 'A', plainLyrics: 'search line' }]), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return realFetchSI(url);
  };
  const ytHit = await songinfo.youtube('Some Artist', 'Some Song');
  check('songinfo youtube extracts videoId', ytHit.ok === true && ytHit.videoId === 'dQw4w9WgXcQ', JSON.stringify(ytHit));
  const lyHit = await songinfo.lyrics('Some Artist', 'Some Song');
  check('songinfo lyrics returns plain text', lyHit.ok === true && lyHit.found === true && /first line/.test(lyHit.plain) && lyHit.source === 'lrclib',
    JSON.stringify({ ok: lyHit.ok, found: lyHit.found, src: lyHit.source }));
  check('songinfo lyrics is not cached in Redis', !Array.from(kv.keys()).some(function (k) { return k.indexOf('dk:lyr') === 0; }), null);
  const ytNoQuery = await songinfo.youtube('', '');
  check('songinfo youtube needs query', ytNoQuery.ok === false && ytNoQuery.error === 'query', JSON.stringify(ytNoQuery));
  global.fetch = async function (url) {
    const u = String(url);
    if (u.indexOf('youtube.com/results') > -1) return new Response('no ids here', { status: 200 });
    if (u.indexOf('lrclib.net/api/get') > -1) return new Response('{}', { status: 404 });
    if (u.indexOf('lrclib.net/api/search') > -1) return new Response('[]', { status: 200 });
    return realFetchSI(url);
  };
  const ytNone = await songinfo.youtube('Nobody', 'Nothing');
  check('songinfo youtube not found → 404 shape', ytNone.ok === false && ytNone.error === 'yt_not_found', JSON.stringify(ytNone));
  const lyNone = await songinfo.lyrics('Nobody', 'Nothing');
  check('songinfo lyrics not found → found:false', lyNone.ok === true && lyNone.found === false, JSON.stringify(lyNone));
  global.fetch = realFetchSI;

  /* --- 9a-5b. v3.49.2 유튜브 — 그 가수의 오피셜 채널 최우선 --- */
  function ytV(id, title, channel, badge) {
    return { videoRenderer: { videoId: id, title: { runs: [{ text: title }] }, ownerText: { runs: [{ text: channel }] },
      ownerBadges: badge ? [{ metadataBadgeRenderer: { style: badge } }] : [] } };
  }
  function ytHtml(list) {
    return '<html><script>var ytInitialData = ' + JSON.stringify({ contents: [{ itemSectionRenderer: { contents: list } }] }) + ';</script></html>';
  }
  function mockYtSearch(list) {
    global.fetch = async function (url, opts) {
      if (String(url).indexOf('youtube.com/results') > -1) return new Response(ytHtml(list), { status: 200, headers: { 'content-type': 'text/html' } });
      return realFetchSI(url, opts); /* 가짜 Redis(127.0.0.1) 호출은 그대로 */
    };
  }

  /* 1순위 — 인증 배지가 붙은 가사(커버) 채널 1위보다 그 가수의 공식 아티스트 채널 */
  mockYtSearch([
    ytV('cover000001', 'IU - 밤편지 [가사/Lyrics]', '웅키', 'BADGE_STYLE_TYPE_VERIFIED'),
    ytV('artist00002', 'Through the Night (밤편지)', '이지금 [IU Official]', 'BADGE_STYLE_TYPE_VERIFIED_ARTIST')
  ]);
  const ytA = await songinfo.youtube('IU', '밤편지');
  check('yt pick official artist channel over verified lyric cover',
    ytA.ok === true && ytA.videoId === 'artist00002' && ytA.channel === '이지금 [IU Official]', JSON.stringify(ytA));

  /* 2순위 — 공식 유통사(1theK) 영상보다 `가수 - Topic` 공식 음원 */
  mockYtSearch([
    ytV('fanlyr00001', 'Adele - Hello (Lyrics)', 'Rare Vibes', 'BADGE_STYLE_TYPE_VERIFIED'),
    ytV('thek0000001', 'Adele - Hello (Official Music Video)', '1theK (원더케이)', 'BADGE_STYLE_TYPE_VERIFIED'),
    ytV('topic000001', 'Hello', 'Adele - Topic', '')
  ]);
  const ytB = await songinfo.youtube('Adele', 'Hello');
  check('yt pick Topic official audio above distributor',
    ytB.ok === true && ytB.videoId === 'topic000001' && /- Topic$/.test(ytB.channel), JSON.stringify(ytB));

  /* 1순위 — Topic·유통사가 앞에 있어도 아티스트 채널이 가장 먼저 */
  mockYtSearch([
    ytV('topic000002', 'Ditto', 'NewJeans - Topic', ''),
    ytV('distr000003', 'NewJeans Ditto Official MV', 'HYBE LABELS', 'BADGE_STYLE_TYPE_VERIFIED'),
    ytV('artist00003', 'NewJeans Ditto Official MV', 'NewJeans', 'BADGE_STYLE_TYPE_VERIFIED_ARTIST')
  ]);
  const ytC = await songinfo.youtube('NewJeans', 'Ditto');
  check('yt pick artist channel above Topic and distributor',
    ytC.ok === true && ytC.videoId === 'artist00003' && ytC.channel === 'NewJeans', JSON.stringify(ytC));

  /* 3순위 — 아티스트·Topic 채널이 없으면 공식 유통사 */
  mockYtSearch([
    ytV('junk0000001', 'Lee Mujin Traffic light cover', 'Cover Guy', ''),
    ytV('thek0000002', '[MV] LEE MU JIN(이무진) _ Episode(에피소드)', '1theK (원더케이)', 'BADGE_STYLE_TYPE_VERIFIED')
  ]);
  const ytD = await songinfo.youtube('이무진', '에피소드');
  check('yt pick distributor when no artist channel',
    ytD.ok === true && ytD.videoId === 'thek0000002' && /1theK/.test(ytD.channel), JSON.stringify(ytD));

  /* 같은 공식 아티스트 채널 안에서는 라이브 클립보다 Official MV */
  mockYtSearch([
    ytV('live0000001', 'King Gnu - 雨燦々 (Live)', 'King Gnu official YouTube channel', 'BADGE_STYLE_TYPE_VERIFIED_ARTIST'),
    ytV('mv000000001', 'King Gnu - 雨燦々 (Official Music Video)', 'King Gnu official YouTube channel', 'BADGE_STYLE_TYPE_VERIFIED_ARTIST')
  ]);
  const ytE = await songinfo.youtube('King Gnu', '雨燦々');
  check('yt pick Official MV over Live in same artist channel',
    ytE.ok === true && ytE.videoId === 'mv000000001', JSON.stringify(ytE));

  /* 곡명이 제목에 없으면 엉뚱한 공식 영상 대신 검색 1위 폴백 */
  mockYtSearch([
    ytV('first000001', 'IU TV 브이로그', '이지금 [IU Official]', 'BADGE_STYLE_TYPE_VERIFIED_ARTIST'),
    ytV('other000001', '완전 다른 노래 Official MV', '어떤 가수', 'BADGE_STYLE_TYPE_VERIFIED_ARTIST')
  ]);
  const ytF = await songinfo.youtube('IU', '없는곡제목');
  check('yt no title match falls back to first result',
    ytF.ok === true && ytF.videoId === 'first000001', JSON.stringify(ytF));

  /* ytInitialData 가 깨져 있으면 예전처럼 첫 videoId 폴백 */
  global.fetch = async function (url, opts) {
    if (String(url).indexOf('youtube.com/results') > -1) {
      return new Response('<html><script>var ytInitialData = {"broken":x,"videoId":"fall0000001",y</script>', { status: 200 });
    }
    return realFetchSI(url, opts);
  };
  const ytG = await songinfo.youtube('Nobody2', 'Nothing2');
  check('yt broken ytInitialData → regex videoId fallback',
    ytG.ok === true && ytG.videoId === 'fall0000001', JSON.stringify(ytG));

  /* 캐시 — dk:ytq2 로 분리하고 채널명도 함께 기억 */
  global.fetch = async function (url, opts) {
    if (String(url).indexOf('youtube.com/results') > -1) throw new Error('offline'); /* 캐시가 없으면 새 검색 불가 */
    return realFetchSI(url, opts);
  };
  const ytH = await songinfo.youtube('Adele', 'Hello');
  check('yt cache hit keeps channel (dk:ytq2)',
    ytH.cached === true && ytH.videoId === 'topic000001' && /- Topic$/.test(ytH.channel), JSON.stringify(ytH));
  check('yt cache key dk:ytq2 separated from old dk:ytq',
    Array.from(kv.keys()).some(function (k) { return String(k).indexOf('dk:ytq2:') === 0; }) &&
    !Array.from(kv.keys()).some(function (k) { return String(k).indexOf('dk:ytq:') === 0; }), null);
  global.fetch = realFetchSI;

  check('playlist modal wired', /id="plModal"/.test(idxBookSrc) && /function plmOpen\(/.test(appSrc) && /data-pl-yt=/.test(appSrc) &&
    /data-pl-lyr=/.test(appSrc) && /plm\.lyrNote/.test(appSrc), null);
  check('playlist modal i18n 15 keys × 10 languages', (i18nBookSrc.match(/'plm\.yt':/g) || []).length === 10 &&
    (i18nBookSrc.match(/'plm\.lyrNote':/g) || []).length === 10 && (i18nBookSrc.match(/'plm\.noEmbed':/g) || []).length === 10,
    (i18nBookSrc.match(/'plm\.yt':/g) || []).length);

  /* --- 9a-6. v3.49.1 가사 팝업 번역 — 원문 언어 판별 · 절 단위 번역 · 저장하지 않음 --- */
  const trKeys = ['plm.trShow', 'plm.trHide', 'plm.trLoading', 'plm.trFail', 'plm.trLimit', 'plm.trSame', 'plm.trPartial', 'plm.trNote', 'plm.trFrom'];
  check('lyrics translation i18n 9 keys × 10 languages',
    trKeys.every(function (k) { return (i18nBookSrc.match(new RegExp("'" + k.replace('.', '\\.') + "':", 'g')) || []).length === 10; }),
    trKeys.map(function (k) { return k + ':' + (i18nBookSrc.match(new RegExp("'" + k.replace('.', '\\.') + "':", 'g')) || []).length; }).join(' '));
  check('lyrics translation modal wired', /id="plmTrBar"/.test(idxBookSrc) && /id="plmTrBtn"/.test(idxBookSrc) &&
    /function plmTrToggle\(/.test(appSrc) && /function plmFetchTr\(/.test(appSrc) && /action: 'lyrtr'/.test(appSrc),
    null);
  check('lyrics translation detect (10 langs)',
    songinfo.detectLang('選べよ 変わりゆく時代を') === 'ja' && songinfo.detectLang('오늘도 비가 내리고') === 'ko' &&
    songinfo.detectLang('Is this the real life? Is this just fantasy?') === 'en' &&
    songinfo.detectLang('我们都在不断赶路忘记了出路') === 'zh' && songinfo.detectLang('我們都在不斷趕路忘記了出路') === 'tw' &&
    songinfo.detectLang('ฝนตกอีกแล้วที่เดิมที่เก่า') === 'th' && songinfo.detectLang('Cơn mưa ngang qua phố vắng') === 'vi' &&
    songinfo.detectLang('Mi corazón no aguanta más') === 'es' && songinfo.detectLang('Não sei por que você me deixou') === 'pt' &&
    songinfo.detectLang('Aku masih menunggu kamu di sini') === 'id',
    ['ja', 'ko', 'en', 'zh', 'tw', 'th', 'vi', 'es', 'pt', 'id'].map(function (c) { return c; }).join(','));

  /* 실제 바깥 번역 API 대신 모양만 같은 응답(MyMemory)을 돌려줍니다. */
  const LYRIC_JA = '選べよ 変わりゆく時代を\n割り切れなくとも この瞬間この舞台を\n\n錆びついた自転車を走らせて 君へと向かうのさ\n雨に濡れながら帰ろう';
  let mmCalls = 0;
  const realFetchLtr = global.fetch;
  global.fetch = async function (url) {
    const u = String(url);
    if (u.indexOf('api.mymemory.translated.net') > -1) {
      mmCalls++;
      const q = new URL(u).searchParams.get('q') || '';
      const out = q.split('\n').map(function (ln) { return '번역 ' + ln; }).join('\n');
      return new Response(JSON.stringify({ responseData: { translatedText: out, match: 1 }, responseStatus: 200, quotaFinished: false }),
        { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response('{}', { status: 429 });
  };
  const ltrOut = await songinfo.translateLyrics(LYRIC_JA, 'ko');
  check('lyrics translation returns blocks per verse', ltrOut.ok === true && ltrOut.detected === 'ja' && ltrOut.partial === false &&
    Array.isArray(ltrOut.blocks) && ltrOut.blocks.length === 2 && ltrOut.blocks[0].i === 0 && ltrOut.blocks[1].i === 1,
    JSON.stringify({ ok: ltrOut.ok, n: ltrOut.blocks && ltrOut.blocks.length, d: ltrOut.detected }));
  check('lyrics translation keeps line counts', ltrOut.blocks[0].text.split('\n').length === 2 && ltrOut.blocks[1].text.split('\n').length === 2,
    JSON.stringify(ltrOut.blocks.map(function (b) { return b.text.split('\n').length; })));
  check('lyrics translation same language → same:true, no api call', (await (async function () {
    const before = mmCalls;
    const same = await songinfo.translateLyrics('오늘도 비가 내리고\n너에게 가는 길에 서 있어', 'ko');
    return same.ok === true && same.same === true && same.text === '' && mmCalls === before;
  })()), null);
  check('lyrics translation is never stored (no cache keys)', !Array.from(kv.keys()).some(function (k) {
    const hit = kv.get(k);
    return String(k).indexOf('dk:lyr') === 0 || String(k).indexOf('ltr') === 0 || (hit && String(hit.value || '').indexOf('번역 選べよ') > -1);
  }), null);
  global.fetch = realFetchLtr;

  /* 엔드포인트(POST action:'lyrtr') — 성공 · 길이 제한 · 기기 하루 상한 */
  const ltrPost = await fcPost({ action: 'lyrtr', text: LYRIC_JA, to: 'ko' }, { 'x-forwarded-for': nextIp() });
  check('POST lyrtr ok', ltrPost.status === 200 && ltrPost.json.ok && ltrPost.json.detected === 'ja' && !!ltrPost.json.text,
    ltrPost.status + ' ' + JSON.stringify(ltrPost.json && ltrPost.json.error));
  const ltrNoText = await fcPost({ action: 'lyrtr', text: '', to: 'ko' }, { 'x-forwarded-for': nextIp() });
  check('POST lyrtr rejects empty text', ltrNoText.status === 400 && ltrNoText.json.error === 'text', ltrNoText.status);
  const ltrTooLong = await fcPost({ action: 'lyrtr', text: 'a'.repeat(4300), to: 'ko' }, { 'x-forwarded-for': nextIp() });
  check('POST lyrtr rejects over-long text', ltrTooLong.status === 400 && ltrTooLong.json.error === 'text', ltrTooLong.status);
  const limIp = '10.9.9.9';
  const limDay = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  kv.set('dk:cheer:ltr:' + limDay + ':' + require('../api/_lib/cheer').hash('ip:' + limIp), { value: '30', exp: 0 });
  const ltrLimit = await fcPost({ action: 'lyrtr', text: LYRIC_JA, to: 'ko' }, { 'x-forwarded-for': limIp });
  check('POST lyrtr daily limit → 429 limit', ltrLimit.status === 429 && ltrLimit.json.error === 'limit', ltrLimit.status);

  /* --- 9a-2. v3.35.0 질문 칩 원탭 · 메시지북 안내 버전 · 사후 철회 --- */
  const q0 = (await fcGet('?brief=1&player=kanavi')).json.question;
  const v1 = await fcPost({ action: 'vote', player: 'kanavi', chip: 1, qNo: q0.no, dateKey: q0.date, device: 'v-dev-1', idem: 'vote-1' }, { 'x-forwarded-for': nextIp() });
  check('vote counted 0→1', v1.status === 200 && v1.json.counted === true && v1.json.question.counts[0] === 1 && v1.json.question.mine[0] === 1,
    JSON.stringify(v1.json && v1.json.question));
  const v2 = await fcPost({ action: 'vote', player: 'kanavi', chip: 1, qNo: q0.no, dateKey: q0.date, device: 'v-dev-1', idem: 'vote-1b' }, { 'x-forwarded-for': nextIp() });
  check('vote same device same day not counted twice', v2.json.ok && v2.json.already === true && v2.json.counted === false && v2.json.question.counts[0] === 1,
    JSON.stringify(v2.json && v2.json.question));
  const v3 = await fcPost({ action: 'vote', player: 'kanavi', chip: 1, qNo: q0.no, dateKey: q0.date, device: 'v-dev-2' }, { 'x-forwarded-for': nextIp() });
  check('vote other device adds one', v3.json.counted === true && v3.json.question.counts[0] === 2, JSON.stringify(v3.json && v3.json.question));
  const vEtc = await fcPost({ action: 'vote', player: 'kanavi', chip: 4, qNo: q0.no, dateKey: q0.date, device: 'v-dev-3' }, { 'x-forwarded-for': nextIp() });
  check('vote rejects 기타 chip', vEtc.status === 400 && vEtc.json.error === 'chip', vEtc.status);
  const vOld = await fcPost({ action: 'vote', player: 'kanavi', chip: 2, qNo: q0.no + 1, dateKey: q0.date, device: 'v-dev-4' }, { 'x-forwarded-for': nextIp() });
  check('vote 409 on question change with new question', vOld.status === 409 && vOld.json.error === 'question_changed' && vOld.json.keep === true && vOld.json.question.no === q0.no,
    vOld.status + ' ' + JSON.stringify(vOld.json && vOld.json.question && vOld.json.question.no));

  /* 같은 기기가 원탭한 칸으로 그날 글을 쓰면 숫자는 그대로(counted:false) — 서버 원자성 */
  const p35 = await fcPost({ action: 'post', player: 'kanavi', nick: '팬', text: '오늘도 정글에서 화이팅!', lang: 'ko', device: 'v-dev-1', chip: 1, qNo: q0.no, idem: 'post-35-1' },
    { 'x-forwarded-for': nextIp(), 'x-app-version': '3.35.0' });
  check('post after vote absorbs vote (counted:false)', p35.status === 200 && p35.json.ok && p35.json.counted === false && p35.json.qchips[0] === 2,
    p35.status + ' ' + JSON.stringify(p35.json && { counted: p35.json.counted, qchips: p35.json.qchips }));
  check('post stores noticeVersion v3.35 · returns editToken', p35.json.noticeVersion === 'v3.35' && typeof p35.json.editToken === 'string' && p35.json.editToken.length >= 16,
    JSON.stringify({ nv: p35.json.noticeVersion, tok: (p35.json.editToken || '').slice(0, 6) }));
  const p35id = p35.json.item.id;
  const p35tok = p35.json.editToken;
  const pOld = await fcPost({ action: 'post', player: 'smash', nick: '', text: '옛 버전 글', device: 'old-dev', idem: 'post-old-1' },
    { 'x-forwarded-for': nextIp(), 'x-app-version': '3.34.9' });
  check('old app version stored as pre-v3.35', pOld.json.noticeVersion === 'pre-v3.35', pOld.json.noticeVersion);

  const book35 = await fcGet('?admin=book&player=all&type=all', { 'x-admin-pin': PIN2 });
  check('book includes v3.35 post only', book35.json.total === 1 && book35.json.items[0].id === p35id && book35.json.items[0].noticeVersion === 'v3.35',
    JSON.stringify(book35.json.items));
  const bookAllFlag = await fcGet('?admin=book&player=all&type=all&all=1', { 'x-admin-pin': PIN2 });
  check('admin book all=1 returns every status with badges', bookAllFlag.json.items.length >= 6 && bookAllFlag.json.items.some(function (i) { return i.id === p35id && i.eligible === true; }),
    bookAllFlag.json.items.length + ' / ' + JSON.stringify(bookAllFlag.json.summary));

  const ex1 = await call(cheerFn, { method: 'PATCH', url: '/api/cheer', body: { action: 'exclude', player: 'kanavi', id: p35id, token: p35tok, exclude: true } });
  check('author exclude from messagebook', ex1.status === 200 && ex1.json.bookExclude === true, JSON.stringify(ex1.json));
  const bookAfterEx = await fcGet('?admin=book&player=all&type=all', { 'x-admin-pin': PIN2 });
  check('author excluded post leaves book', bookAfterEx.json.total === 0 && bookAfterEx.json.summary.excluded.author === 1, JSON.stringify(bookAfterEx.json.summary));
  const ex2 = await call(cheerFn, { method: 'PATCH', url: '/api/cheer', body: { action: 'exclude', player: 'kanavi', id: p35id, token: p35tok, exclude: false } });
  check('author re-include restores', ex2.json.ok && ex2.json.bookExclude === false, JSON.stringify(ex2.json));
  const exBad = await call(cheerFn, { method: 'PATCH', url: '/api/cheer', body: { action: 'exclude', player: 'kanavi', id: p35id, token: 'wrong-token-000000', exclude: true } });
  check('author action needs own token', exBad.status === 403 && exBad.json.error === 'token', exBad.status);
  const opEx = await call(cheerFn, { method: 'POST', url: '/api/cheer', headers: { 'x-admin-pin': PIN2 }, body: { action: 'opexclude', id: p35id, exclude: true } });
  check('operator exclude works', opEx.status === 200 && opEx.json.opExclude === true, JSON.stringify(opEx.json));
  const bookAfterOp = await fcGet('?admin=book&player=all&type=all', { 'x-admin-pin': PIN2 });
  check('operator excluded post leaves book', bookAfterOp.json.total === 0 && bookAfterOp.json.summary.excluded.op === 1, JSON.stringify(bookAfterOp.json.summary));
  await call(cheerFn, { method: 'POST', url: '/api/cheer', headers: { 'x-admin-pin': PIN2 }, body: { action: 'opexclude', id: p35id, exclude: false } });
  const opNoPin = await call(cheerFn, { method: 'POST', url: '/api/cheer', body: { action: 'opexclude', id: p35id, exclude: true } });
  check('operator exclude needs pin', opNoPin.status === 401, opNoPin.status);

  /* 멱등키 — 같은 요청 두 번에 글 하나 */
  const beforeIdem = (await fcGet('?player=showmaker')).json.total;
  const idemBody = { action: 'post', player: 'showmaker', nick: '', text: '멱등키 점검 글', device: 'idem-dev', idem: 'same-idem-key-1' };
  const i1 = await fcPost(idemBody, { 'x-forwarded-for': nextIp(), 'x-app-version': '3.35.0' });
  const i2 = await fcPost(idemBody, { 'x-forwarded-for': nextIp(), 'x-app-version': '3.35.0' });
  check('post idem key dedupes', i1.json.ok && i2.json.ok && i2.json.duplicate === true && i2.json.item.id === i1.json.item.id,
    JSON.stringify({ a: i1.json.item && i1.json.item.id, b: i2.json.item && i2.json.item.id, dup: i2.json.duplicate }));
  const afterIdem = (await fcGet('?player=showmaker')).json.total;
  check('idem key adds one post only', afterIdem === beforeIdem + 1, beforeIdem + ' → ' + afterIdem);

  const authDel = await call(cheerFn, { method: 'DELETE', url: '/api/cheer', body: { action: 'author-delete', player: 'kanavi', id: p35id, token: p35tok } });
  check('author delete removes post', authDel.status === 200 && authDel.json.status === 'deleted', JSON.stringify(authDel.json));
  const kanaviList = await fcGet('?player=kanavi&sort=new&offset=0&limit=20');
  check('author deleted post leaves public list', kanaviList.json.items.every(function (i) { return i.id !== p35id; }), kanaviList.json.total);
  const authDel2 = await call(cheerFn, { method: 'DELETE', url: '/api/cheer', body: { action: 'author-delete', player: 'kanavi', id: p35id, token: p35tok } });
  check('author delete twice returns not_found', authDel2.status === 404, authDel2.status);

  const restore = await call(cheerFn, { method: 'POST', url: '/api/cheer', headers: { 'x-admin-pin': PIN2 }, body: { action: 'restore', id: idA } });
  check('cheer admin restore', restore.status === 200 && restore.json.status === 'restored', JSON.stringify(restore.json));
  const listRestored = await fcGet('?player=doran&sort=new&offset=0&limit=20');
  check('cheer restore brings post back', listRestored.json.total === 3 && listRestored.json.items.some(function (i) { return i.id === idA; }), listRestored.json.total);

  const del = await call(cheerFn, { method: 'POST', url: '/api/cheer', headers: { 'x-admin-pin': PIN2 }, body: { action: 'delete', id: idA } });
  check('cheer admin delete', del.status === 200 && del.json.status === 'deleted', JSON.stringify(del.json));
  const listAfterDel = await fcGet('?player=doran&sort=new&offset=0&limit=20');
  check('cheer delete removes from list', listAfterDel.json.total === 2 && !listAfterDel.json.items.some(function (i) { return i.id === idA; }), listAfterDel.json.total);
  const adminDone = await fcGet('?admin=reports&status=done', { 'x-admin-pin': PIN2 });
  /* v3.51.3 — 03 첫인상 신고도 같은 검토함을 쓰므로 '처리 완료' 총수는 늘어날 수 있습니다.
   *  이 테스트는 응원 글(idA)의 처리 결과만 봅니다. */
  const doneDoc = (adminDone.json.reports || []).filter(function (r) { return r.id === idA; })[0];
  check('cheer report queue done filter', adminDone.json.counts.done >= 1 && !!doneDoc && doneDoc.status === 'deleted', JSON.stringify(adminDone.json.counts) + ' ' + JSON.stringify(doneDoc && doneDoc.status));

  const badOrigin = await fcPost({ action: 'post', player: 'doran', text: '안녕' }, { origin: 'https://evil.example', 'x-forwarded-for': nextIp() });
  check('cheer rejects foreign origin', badOrigin.status === 403 && badOrigin.json.error === 'forbidden_origin', badOrigin.status);
  const pre = await call(cheerFn, { method: 'OPTIONS', url: '/api/cheer', headers: { origin: 'https://dk-signal-admin.vercel.app' } });
  check('cheer cors preflight for admin origin', pre.status === 204 && pre.headers['access-control-allow-origin'] === 'https://dk-signal-admin.vercel.app',
    pre.status + ' ' + JSON.stringify(pre.headers));

  const savedFetchCheer = global.fetch;
  global.fetch = async function () { throw new Error('offline'); };
  const trFail = await fcGet('?tr=1&text=' + encodeURIComponent('ドラン、誕生日おめでとう') + '&to=ko&from=ja');
  global.fetch = savedFetchCheer;
  check('cheer translate fails gracefully', trFail.status === 502 && trFail.json.ok === false, trFail.status + ' ' + JSON.stringify(trFail.json));

  const blank = await fcPost({ action: 'post', player: 'doran', text: '   ', device: 'dev-blank' }, { 'x-forwarded-for': nextIp() });
  check('cheer rejects empty text', blank.status === 400 && blank.json.error === 'empty', blank.status + ' ' + (blank.json && blank.json.error));
  const badPlayer = await fcGet('?player=bogus');
  check('cheer rejects unknown player', badPlayer.status === 400 && badPlayer.json.error === 'player', badPlayer.status);

  /* --- 9b. FAN CHEER 금칙어 4단계 — 예약어 완전 일치 · exact/normalized/regex · allow --- */
  const cheerLib = require('../api/_lib/cheer');
  const nickErrOf = function (n) { const r = cheerLib.checkNick(n); return r.ok ? 'ok' : r.error; };
  const textErrOf = function (t) { const r = cheerLib.checkText(t); return r.ok ? 'ok' : r.error; };

  /* 닉네임: 팬 닉네임은 통과 · 이름 단독 사칭과 운영자 사칭은 차단 */
  const nickAllowed = ['도란팬', '딮기사랑', '쇼메응원'];
  const nickAllowedMiss = nickAllowed.filter(function (n) { return nickErrOf(n) !== 'ok'; });
  check('cheer nick allows fan nicknames (도란팬·딮기사랑·쇼메응원)', nickAllowedMiss.length === 0, nickAllowedMiss.join(' | '));
  check('cheer nick blocks bare player name 도란', nickErrOf('도란') === 'nick_reserved', nickErrOf('도란'));
  check('cheer nick blocks 운영자', nickErrOf('운영자') === 'nick_reserved', nickErrOf('운영자'));
  check('cheer nick blocks 도란운영자', nickErrOf('도란운영자') === 'nick_reserved', nickErrOf('도란운영자'));
  check('cheer nick blocks bare team name DK', nickErrOf('DK') === 'nick_reserved', nickErrOf('DK'));

  /* 정상 문장은 통과 (allow) — 오탐 방지 */
  const allowTexts = [
    '오피셜 떴다', '시발점', '불이 꺼져 있다', '돼지햄스터 쇼메 파이팅', '환중하겠네',
    '죽어도 응원한다', 'grape', '돌란', '다란', '바이러스 조심하세요', '도로 공사',
    /* '준식'은 흔한 실명 — 단독으로는 막지 않습니다(선수명과 붙은 합성형만 차단) */
    '준식아 오늘도 화이팅', '최준식 선수 응원합니다', '히토리보다 도란이 보고 싶은 밤',
    /* 2026-12-05 3차 — 오탐 방지 확인분
     *   롤덕수 = 젠지 서포터 듀로(주민규)의 별명(한덕수 닮은꼴). 도란·DK 멸칭이 아니라 통과해야 합니다.
     *   핫딜도·스릴러 = '딜도'·'릴러'가 들어가지만 일상어. 뒷담 = 뒷난과 다른 정상 단어. */
    '롤덕수', '오늘 핫딜도 떴대', '스릴러 영화 보고 왔어요', '뒷담은 안 돼요', '카정충은 솔랭 얘기'
  ];
  const allowMiss = allowTexts.filter(function (t) { return textErrOf(t) !== 'ok'; });
  check('cheer text allows normal cheering (allow list)', allowMiss.length === 0, allowMiss.join(' | '));

  /* 욕설·멸칭·우회 표기·감염병 빗대기는 차단 */
  const blockTexts = [
    '느그진혁', '뚱러', '탑신병자', '담민이', '씨1발', '도란 병신', '야동형', '느금마',
    '도로나바이러스', '도로나 바이러스', '도로나', '도볼라', '도란 바이러스', '보고싶다 다란아',
    '쌀먹 딮기', '디플러스 유치원', '병.신',
    /* 2026-12-05 추가 — 아노히토다(도란 부진 밈) · 롤준식 · 준식 합성형 */
    '아노히토다', '아노 히토다', '아노.히토다', '롤준식', '롤 준식', '롤준석',
    '도준식', '카준식', '쇼준식', '도란 준식', '최현준 준식',
    /* 2026-12-05 3차 — 쇼메이커 뒷난 · 도란+딜라이트 딜도 · 피파로 따라와 */
    '뒷난', '쇼메이커 뒷난', '베릴 뒷난', '뒷 난', '딜도', '딜도듀오', '딜도 듀오',
    '딜도 조합', '맥카스딜도쇼', '피파로 따라와', '피파로따라와'
  ];
  const blockMiss = blockTexts.filter(function (t) { return textErrOf(t) !== 'word'; });
  check('cheer text blocks insults, DK slurs and 도로나 expressions', blockMiss.length === 0, blockMiss.join(' | '));

  /* 2026-12-05 — 아노히토다·롤준식·준식 합성형은 닉네임에서도 차단 */
  check('cheer nick blocks 아노히토다', nickErrOf('아노히토다') === 'nick_word', nickErrOf('아노히토다'));
  check('cheer nick blocks 롤준식', nickErrOf('롤준식') === 'nick_word', nickErrOf('롤준식'));
  /* 2026-12-05 3차 — 뒷난·딜도는 닉네임에서도 차단, '롤덕수'·'뒷담' 닉네임은 허용 */
  check('cheer nick blocks 뒷난', nickErrOf('뒷난') === 'nick_word', nickErrOf('뒷난'));
  check('cheer nick blocks 딜도', nickErrOf('딜도') === 'nick_word', nickErrOf('딜도'));
  check('cheer nick allows 롤덕수', nickErrOf('롤덕수') === 'ok', nickErrOf('롤덕수'));

  /* --- 9c. v3.33.0 ⚡ 1초 응원 · 💬 오늘의 질문 · 기념일 태그 D-0 차단 · 홈 배너 brief --- */
  const before = (await fcGet('?counts=1')).json.counts;
  const rxPost = function (body) { return fcPost(body, { 'x-forwarded-for': nextIp() }); };
  const rx1 = await rxPost({ action: 'react', player: 'doran', kind: 'fight', device: 'rx-dev-1' });
  check('react first press counts 1', rx1.status === 200 && rx1.json.ok && rx1.json.already === false && rx1.json.react.today === 1 && rx1.json.react.byKind.fight === 1, JSON.stringify(rx1.json));
  const rx2 = await rxPost({ action: 'react', player: 'doran', kind: 'fight', device: 'rx-dev-1' });
  check('react same button again → already, count stays', rx2.json.ok && rx2.json.already === true && rx2.json.react.today === 1, JSON.stringify(rx2.json));
  const rx3 = await rxPost({ action: 'react', player: 'doran', kind: 'win', device: 'rx-dev-1' });
  check('react other button same device counts', rx3.json.ok && rx3.json.already === false && rx3.json.react.today === 2 && rx3.json.react.byKind.win === 1, JSON.stringify(rx3.json));
  const rx4 = await rxPost({ action: 'react', player: 'doran', kind: 'fight', device: 'rx-dev-2' });
  check('react other device can press same button', rx4.json.ok && rx4.json.already === false && rx4.json.react.today === 3, JSON.stringify(rx4.json));
  check('react mine lists only this device buttons', JSON.stringify(rx4.json.react.mine) === JSON.stringify(['fight']), JSON.stringify(rx4.json.react.mine));
  const rxBad = await rxPost({ action: 'react', player: 'doran', kind: 'clap', device: 'rx-dev-1' });
  check('react rejects unknown kind', rxBad.status === 400 && rxBad.json.error === 'kind', rxBad.status + ' ' + (rxBad.json && rxBad.json.error));
  const rxNoPlayer = await rxPost({ action: 'react', player: 'bogus', kind: 'fight', device: 'rx-dev-1' });
  check('react rejects unknown player', rxNoPlayer.status === 400 && rxNoPlayer.json.error === 'player', rxNoPlayer.status);
  const after = (await fcGet('?counts=1')).json.counts;
  check('react counted apart from text cheers', after.react.today === 3 && after.react.byPlayer.doran === 3 && after.todayByPlayer.doran === before.todayByPlayer.doran && after.players.doran === before.players.doran,
    JSON.stringify({ react: after.react, today: after.todayByPlayer.doran, posted: after.players.doran }));
  const pgx = await fcGet('?player=doran&device=rx-dev-1');
  check('cheer page carries react · question · anniv', pgx.json.react && pgx.json.react.today === 3 && pgx.json.react.mine.indexOf('win') > -1 && pgx.json.question && pgx.json.question.idx >= 0 && pgx.json.question.no >= 1 && pgx.json.question.total === 48 && Array.isArray(pgx.json.question.counts) && pgx.json.anniv && !!pgx.json.anniv.debut,
    JSON.stringify({ react: pgx.json.react, q: pgx.json.question }));

  /* KST 0시 기준 — 같은 날은 한 번, 날짜가 바뀌면 다시 0부터 */
  const kstA = await cheerLib.react({ player: 'kanavi', kind: 'effort', deviceHash: 'kst-dev', todayKst: '2026-12-05' });
  const kstA2 = await cheerLib.react({ player: 'kanavi', kind: 'effort', deviceHash: 'kst-dev', todayKst: '2026-12-05' });
  const kstB = await cheerLib.react({ player: 'kanavi', kind: 'effort', deviceHash: 'kst-dev', todayKst: '2026-12-06' });
  check('react 1/day/button inside same KST date', kstA.already === false && kstA2.already === true, JSON.stringify({ a: kstA.already, a2: kstA2.already }));
  check('react counts again from 0 on next KST date', kstB.already === false && kstB.react.today === 1, JSON.stringify(kstB.react));

  /* 💬 오늘의 질문 — v3.51.0 48문항 풀(공통 30 + 시즌/비시즌 9) · 12-05 Q3 · 12-06 Q4 */
  const QL = require(path.join(root, 'api/_lib/questions'));
  const q1 = cheerLib.questionOf('2026-12-05');
  const q2 = cheerLib.questionOf('2026-12-06');
  const qCycle = cheerLib.questionOf('2026-10-28');   /* 비시즌 풀 39일 전 — 12-06 과 같은 자리 */
  const poolOff = QL.pools('2026-12-06');
  const poolIn = QL.pools('2026-06-01');
  check('question rotates every KST day (48 pool)', q2.idx === q1.idx + 1 && q1.no === 3 && q2.no === 4 && q1.key === 'fc.q' + q1.no, JSON.stringify([q1, q2]));
  check('question pool 39 days (off-season) · no repeat', poolOff.length === 39 && qCycle.no === q2.no && qCycle.idx === q2.idx, JSON.stringify({ off: poolOff.length, in: poolIn.length, qCycle: qCycle }));
  check('question bank 48 · tags A30 S9 O9 · both pools 39', QL.BANK.length === 48 &&
    QL.BANK.filter(function (q) { return q.tag === 'A'; }).length === 30 &&
    QL.BANK.filter(function (q) { return q.tag === 'S'; }).length === 9 &&
    QL.BANK.filter(function (q) { return q.tag === 'O'; }).length === 9 && poolIn.length === 39,
    JSON.stringify({ bank: QL.BANK.length }));
  check('question today is Q4 on 2026-12-06 and 48 is not a multiple of 7', q2.no === 4 && 48 % 7 !== 0, q2.no);
  check('question particles — Q26 은/는 · Q10 을/를 by final consonant',
    QL.koOf(26, '도란', '2026-12-06') === '경기 없는 날, 도란은 뭘 하고 있을까요?' &&
    QL.koOf(26, '카나비', '2026-12-06') === '경기 없는 날, 카나비는 뭘 하고 있을까요?' &&
    QL.koOf(10, '도란', '2026-12-06') === '주변 사람에게 도란을 한 줄로 소개한다면?' &&
    QL.koOf(10, '쇼메이커', '2026-12-06') === '주변 사람에게 쇼메이커를 한 줄로 소개한다면?',
    QL.koOf(26, '도란', '2026-12-06'));
  check('every question has exactly 3 chips', QL.BANK.every(function (q) { return q.h.length === 3; }) &&
    QL.entryOf(47).h[0].indexOf('울컥') > -1, JSON.stringify(QL.entryOf(47).h));
  check('legacy 49/50 snapshots still render (old 50-bank history)', QL.koOf(50, '도란', '2026-11-10').indexOf('명장면') > -1 &&
    QL.entryOf(49) === null, QL.koOf(50, '도란', '2026-11-10'));

  /* 칸 집계 — 실제 등록 성공 때만 +1, 신고 3건 임시 숨김 −1, 복구 +1 */
  const DK_TODAY = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);   /* KST 오늘 — 자정을 넘겨도 스모크가 같은 날을 봅니다 */
  const qP1 = await cheerLib.create({ player: 'delight', text: '칸 집계 1번 테스트', chip: 1, deviceHash: 'chip-dev-1', ipHash: 'chip-ip-1', todayKst: DK_TODAY });
  const qP2 = await cheerLib.create({ player: 'delight', text: '칸 집계 3번 테스트', chip: 3, deviceHash: 'chip-dev-2', ipHash: 'chip-ip-2', todayKst: DK_TODAY });
  const qP3 = await cheerLib.create({ player: 'delight', text: '칸 없이 쓴 글', deviceHash: 'chip-dev-3', ipHash: 'chip-ip-3', todayKst: DK_TODAY });
  check('chip counts record only on successful post with chip', qP1.ok && qP2.ok && qP3.ok && JSON.stringify(qP2.qchips) === '[1,0,1,0]', JSON.stringify(qP2.qchips));
  const qSnap = await cheerLib.daily({ from: DK_TODAY, to: DK_TODAY, player: 'delight' });
  const qDay = qSnap.days[0];
  check('daily record has question snapshot · chips · react · cheers', qDay && qDay.q.no === cheerLib.questionOf(DK_TODAY).no && qDay.q.ko.indexOf('딜라이트') > -1 && JSON.stringify(qDay.players.delight.chips) === '[1,0,1,0]' && qDay.players.delight.written === 3 && qDay.players.delight.cheers.length === 3,
    JSON.stringify(qDay && { q: qDay.q, p: { chips: qDay.players.delight.chips, written: qDay.players.delight.written } }));
  const hideChipId = qP1.item.id;
  for (let i = 0; i < 3; i++) {
    await cheerLib.report({ player: 'delight', id: hideChipId, reason: 'spam', deviceHash: 'chip-rep-' + i, ipHash: 'chip-repip-' + i });
  }
  const qHidden = await cheerLib.chipCounts('delight', DK_TODAY);
  check('chip count −1 when report hides', JSON.stringify(qHidden) === '[0,0,1,0]', JSON.stringify(qHidden));
  await cheerLib.resolve(hideChipId, 'restore');
  const qRestored = await cheerLib.chipCounts('delight', DK_TODAY);
  check('chip count +1 when admin restores', JSON.stringify(qRestored) === '[1,0,1,0]', JSON.stringify(qRestored));
  const PIN = '98cbd8bfd02876a7aabefc23e9cf760528b125688f06290512bef47d40c1fc45';
  const dailyNoPin = await fcGet('?admin=daily&from=' + DK_TODAY + '&to=' + DK_TODAY + '&player=delight');
  check('admin daily endpoint needs PIN', dailyNoPin.status === 401, dailyNoPin.status);
  const dailyJson = await fcGet('?admin=daily&from=' + DK_TODAY + '&to=' + DK_TODAY + '&player=delight', { 'x-admin-pin': PIN });
  check('admin daily endpoint returns a day', dailyJson.status === 200 && dailyJson.json.ok && dailyJson.json.days.length === 1 && dailyJson.json.days[0].players.delight.written === 3,
    JSON.stringify(dailyJson.json.days && dailyJson.json.days[0] && dailyJson.json.days[0].players.delight));

  /* 🎂·🏆 기념일 태그 — 🎂 생일은 상시 허용, 🏆 데뷔 기념은 서포트 메시지북 마감(D-0) 이후 서버에서 차단 */
  check('anniv debut open until support deadline (showmaker)',
    cheerLib.annivInfo('showmaker', 'debut', '2026-12-22').open === true && cheerLib.annivInfo('showmaker', 'debut', '2026-12-23').open === false,
    JSON.stringify(cheerLib.annivInfo('showmaker', 'debut', '2026-12-23')));
  check('anniv birthday open anytime (before · on · after D-0 · all players)',
    cheerLib.annivInfo('doran', 'birthday', '2026-12-05').open === true &&
    cheerLib.annivInfo('doran', 'birthday', '2027-07-22').open === true &&
    cheerLib.annivInfo('doran', 'birthday', '2027-07-23').open === true &&
    cheerLib.annivInfo('smash', 'birthday', '2028-01-01').open === true,
    JSON.stringify([cheerLib.annivInfo('doran', 'birthday', '2027-07-23'), cheerLib.annivInfo('smash', 'birthday', '2028-01-01')]));
  const adj = await cheerLib.create({ player: 'doran', text: '생일 축하해요 도란!', bookConsent: true, bookType: 'birthday', deviceHash: 'adj-dev', ipHash: 'adj-ip', todayKst: '2026-12-05' });
  check('anniv birthday tag keeps birthday cheer anytime', adj.ok && adj.item.bookType === 'birthday' && adj.bookAdjusted === false, JSON.stringify({ ok: adj.ok, bookType: adj.item && adj.item.bookType, adj: adj.bookAdjusted }));
  const keep = await cheerLib.create({ player: 'showmaker', text: '데뷔 9주년 축하해요!', bookConsent: true, bookType: 'debut', deviceHash: 'adj-dev2', ipHash: 'adj-ip2', todayKst: '2026-12-05' });
  check('anniv tag inside window keeps debut', keep.ok && keep.item.bookType === 'debut' && keep.bookAdjusted === false, JSON.stringify({ bookType: keep.item && keep.item.bookType, adj: keep.bookAdjusted }));

  /* 홈 배너 brief — 최신 공개 글 1건(신고로 임시 숨김된 글은 제외) */
  const hidePost = await fcPost({ action: 'post', player: 'doran', nick: '배너테스트', text: '배너에 뜨면 안 되는 글입니다', device: 'hide-dev-1' }, { 'x-forwarded-for': nextIp() });
  const hideId = hidePost.json.item.id;
  for (let i = 0; i < 3; i++) {
    await fcPost({ action: 'report', player: 'doran', id: hideId, reason: 'spam', device: 'hide-rep-' + i }, { 'x-forwarded-for': nextIp() });
  }
  const br = await fcGet('?brief=1&player=doran');
  check('brief returns latest public cheer', br.json.ok && br.json.latest && typeof br.json.latest.text === 'string' && br.json.latest.text.length > 0, JSON.stringify(br.json.latest));
  check('brief skips hidden cheer', br.json.latest && br.json.latest.text.indexOf('배너에 뜨면') < 0, JSON.stringify(br.json.latest));
  check('brief carries react · question · bookOpen', br.json.react && typeof br.json.today === 'number' && br.json.question && br.json.bookOpen && br.json.bookOpen.birthday === true, JSON.stringify({ q: br.json.question, bo: br.json.bookOpen }));

  /* v3.36.0 — 홈 FAN CHEER 번역 줄: brief 가 latest.lang 을 싣고, 같은 언어면 tr 이 없어야 합니다. */
  check('brief carries latest.lang', br.json.latest && ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'].indexOf(br.json.latest.lang) > -1, JSON.stringify(br.json.latest));
  const same = await fcGet('?brief=1&player=doran&lang=' + (cheerLib.guessLang(br.json.latest.text) || br.json.latest.lang));
  check('brief has no tr when the request language matches the text\'s real language', same.json.ok && same.json.latest && same.json.latest.tr === undefined, JSON.stringify(same.json.latest));
  const other = await fcGet('?brief=1&player=doran&lang=ko');
  check('brief tr for other language is string or absent (never empty)', other.json.ok && other.json.latest &&
    (other.json.latest.tr === undefined || (typeof other.json.latest.tr === 'string' && other.json.latest.tr.trim().length > 0)),
    JSON.stringify(other.json.latest));
  const toForm = await fcGet('?brief=1&player=doran&to=' + (cheerLib.guessLang(br.json.latest.text) || br.json.latest.lang));
  check('brief accepts to= as request language', toForm.json.ok && toForm.json.latest && toForm.json.latest.tr === undefined, JSON.stringify(toForm.json.latest));
  /* v3.52.0 — 작성자가 고른 언어와 본문의 실제 언어가 다르면 보는 사람 언어 기준으로 번역합니다.
   *  (한국어 본문을 lang=en 으로 등록한 글 → 한국어로 볼 땐 번역하지 않습니다) */
  check('detector reads the real language of a body (ko · ja · zh · th · latin)',
    cheerLib.guessLang('한국어로 쓴 짧은 응원입니다') === 'ko' &&
    cheerLib.guessLang('今日もおつかれさまでした') === 'ja' &&
    cheerLib.guessLang('今天也辛苦了，加油') === 'zh' &&
    cheerLib.guessLang('วันนี้ก็สู้ๆนะ') === 'th' &&
    cheerLib.guessLang('Good luck and have fun today') === 'en' &&
    cheerLib.guessLang('Vamos con todo, te quiero mucho') === 'es' &&
    cheerLib.guessLang('Boa sorte, você é meu melhor amigo') === 'pt' &&
    cheerLib.guessLang('Cố lên nhé, tôi yêu bạn') === 'vi' &&
    cheerLib.guessLang('Semangat terus, aku cinta kamu') === 'id' &&
    cheerLib.guessLang('🔥🔥') === '',
    [cheerLib.guessLang('한국어로 쓴 짧은 응원입니다'), cheerLib.guessLang('今日もおつかれさまでした'), cheerLib.guessLang('🔥🔥')].join(' / '));
  await fcPost({ action: 'post', player: 'doran', nick: '언어테스트', text: '한국어로 쓴 짧은 응원입니다', lang: 'en', device: 'brief-lang-1' }, { 'x-forwarded-for': nextIp() });
  const briefCross = await fcGet('?brief=1&player=doran&lang=ko');
  check('brief skips translation when the text itself is already Korean (EN badge, Korean viewer)',
    briefCross.json.ok && briefCross.json.latest && briefCross.json.latest.lang === 'en' && briefCross.json.latest.tr === undefined,
    JSON.stringify(briefCross.json.latest));
  const briefEn = await fcGet('?brief=1&player=doran&lang=en');
  check('brief still offers a translation for the EN viewer (never an empty tr)',
    briefEn.json.ok && briefEn.json.latest && (briefEn.json.latest.tr === undefined ||
      (typeof briefEn.json.latest.tr === 'string' && briefEn.json.latest.tr.trim().length > 0)), JSON.stringify(briefEn.json.latest));
  check('app translation gate reads the real body language before deciding',
    /function fcLangGuess\(text\)/.test(appSrc) && /var actual = fcLangGuess\(src\) \|\| it\.lang/.test(appSrc) &&
    /fcLangGuess\(latest\.text\)/.test(appSrc), null);
  check('app keeps the author language badge (only the translate button is hidden)',
    /var lng = it\.lang && it\.lang !== lang\(\)/.test(appSrc), null);

  /* --- 9d. v3.41.0 🎵 노래 추천 (kind · 60자 · 느슨한 곡 파싱 · 24시간 중복 · 서버 카운트·필터 · 관리자 TOP) --- */
  /* 곡 파싱 — '가수 - 곡명 · 이유' 를 느슨하게 나눕니다(원문은 그대로 저장). */
  const ps1 = cheerLib.parseSong('NMIXX - Blue Valentine · 도란 잭스 하이라이트에 이 곡 깔면 미쳤어요');
  check('song parses artist · title · reason', !!ps1 && ps1.artist === 'NMIXX' && ps1.title === 'Blue Valentine' && ps1.reason.indexOf('잭스') > -1, JSON.stringify(ps1));
  const ps2 = cheerLib.parseSong('米津玄師 - 檸檬');
  check('song parses Japanese artist without reason', !!ps2 && ps2.artist === '米津玄師' && ps2.title === '檸檬' && ps2.reason === '', JSON.stringify(ps2));
  /* v3.50.1 — 하이픈 없이도 곱명만 있는 글로 살립니다(artist 는 빈 김 · null 로 두지 않음). */
  const psFree = cheerLib.parseSong('그냥 좋은 곡 추천해요');
  check('song parse fails softly without artist-title', cheerLib.parseSong('') === null && !!psFree && !!psFree.title, JSON.stringify(psFree));
  check('song key normalizes case · spaces · punctuation',
    cheerLib.normSongKey('NMIXX', 'Blue Valentine') === cheerLib.normSongKey('nmixx', 'blue-valentine') &&
    cheerLib.normSongKey('NMIXX', 'Blue Valentine') === cheerLib.normSongKey(' NMIXX ', ' BLUE  VALENTINE. '),
    cheerLib.normSongKey('NMIXX', 'Blue Valentine'));

  /* 종류 허용 목록 — 없거나 모르는 값은 'cheer'(구버전 호환) */
  const kindDefault = await cheerLib.create({ player: 'smash', text: '종류 없이 쓴 글', deviceHash: 'kd-dev-1', ipHash: 'kd-ip-1', todayKst: DK_TODAY });
  check('kind defaults to cheer for old clients', kindDefault.ok && kindDefault.item.kind === 'cheer' && kindDefault.item.song === null, JSON.stringify({ kind: kindDefault.item && kindDefault.item.kind }));
  const kindBad = await cheerLib.create({ player: 'smash', kind: 'playlist', text: '이상한 종류', deviceHash: 'kd-dev-2', ipHash: 'kd-ip-2', todayKst: DK_TODAY });
  check('unknown kind falls back to cheer', kindBad.ok && kindBad.item.kind === 'cheer', JSON.stringify({ kind: kindBad.item && kindBad.item.kind }));

  /* 160자 상한 — song 160(가수 40 + 곱명 60 + 이유 100), cheer 는 그대로 300 */
  const songLong = await cheerLib.create({ player: 'smash', kind: 'song', text: 'NMIXX - Blue Valentine · ' + '가'.repeat(150), deviceHash: 'kd-dev-3', ipHash: 'kd-ip-3', todayKst: DK_TODAY });
  check('song rejects over 160 chars with max', songLong.ok === false && songLong.error === 'length' && songLong.max === cheerLib.SONG_MAX, JSON.stringify({ ok: songLong.ok, err: songLong.error, max: songLong.max }));
  const cheerLong = await cheerLib.create({ player: 'smash', text: '가'.repeat(120), deviceHash: 'kd-dev-4', ipHash: 'kd-ip-4', todayKst: DK_TODAY });
  check('cheer still allows 120 chars', cheerLong.ok === true, JSON.stringify({ ok: cheerLong.ok, err: cheerLong.error }));
  const song60 = ('NMIXX - Blue Valentine · ' + '가'.repeat(40)).slice(0, 60);
  const songOne = await cheerLib.create({ player: 'smash', kind: 'song', nick: '노래추천팬', text: song60, lang: 'ko', deviceHash: 'kd-dev-5', ipHash: 'kd-ip-5', todayKst: DK_TODAY });
  check('song accepts a 60-char one line', songOne.ok && songOne.item.kind === 'song' && Array.from(songOne.item.text).length === 60, JSON.stringify({ ok: songOne.ok, n: songOne.item && Array.from(songOne.item.text).length }));
  check('song post stores parsed song + no duplicate flag', songOne.item.song && songOne.item.song.artist === 'NMIXX' && songOne.item.song.title === 'Blue Valentine' && songOne.item.dupSong === false, JSON.stringify(songOne.item.song));
  const songId = songOne.item.id;
  const songNoParse = await cheerLib.create({ player: 'smash', kind: 'song', text: '새소년 난춘 추천해요', deviceHash: 'kd-dev-6', ipHash: 'kd-ip-6', todayKst: DK_TODAY });
  /* v3.50.1 — 곱명이 먼저 오는 한 줄도 살립니다(artist 는 빈 김). */
  check('song without artist-title still posts with a graceful parse', songNoParse.ok && songNoParse.item.kind === 'song' && !!songNoParse.item.song && !!songNoParse.item.song.title && songNoParse.item.dupSong === false, JSON.stringify(songNoParse.item));
  /* v3.50.1 — 3칸(가수 · 곱명 · 이유)으로 보내면 기호 없이도 정확히 저장됩니다. */
  const songThree = await cheerLib.create({ player: 'delight', kind: 'song', artist: '양요섭', title: '별', reason: '네가 힘들때 길을 잃은것같을때 듣고 싶어서', deviceHash: 'kd-dev-3b', ipHash: 'kd-ip-3b', todayKst: DK_TODAY });
  check('three fields store artist · title · reason exactly',
    songThree.ok && songThree.item.song && songThree.item.song.artist === '양요섭' && songThree.item.song.title === '별' &&
    songThree.item.song.reason === '네가 힘들때 길을 잃은것같을때 듣고 싶어서' && songThree.item.text === '양요섭 - 별 · 네가 힘들때 길을 잃은것같을때 듣고 싶어서',
    JSON.stringify({ song: songThree.item && songThree.item.song, text: songThree.item && songThree.item.text }));
  /* song:null 로 저장된 옛 글도 원문에서 소급 복구됩니다(Redis 쓰기 없이). */
  const legacySong = cheerLib.songOf({ kind: 'song', song: null, text: '양요섭 - 별 네가 힘들때 길을 잃은것같을때 어두워도 밤하늘에 빛나는 별처럼' });
  check('legacy song:null record is parsed on read', !!legacySong && legacySong.artist === '양요섭' && legacySong.title === '별' && legacySong.reason.indexOf('네가 힘들때') === 0, JSON.stringify(legacySong));

  /* 24시간 같은 곡 — 카운트에서만 빠지고 목록에는 남습니다(등록 차단 아님). */
  const countsBeforeDup = (await fcGet('?counts=1')).json.counts;
  const songDup = await cheerLib.create({ player: 'smash', kind: 'song', nick: '다른팬', text: 'nmixx - blue  valentine · 방금 그 곡 또!', lang: 'ko', deviceHash: 'kd-dev-7', ipHash: 'kd-ip-7', todayKst: DK_TODAY });
  check('same song within 24h flagged dupSong', songDup.ok && songDup.item.dupSong === true && songDup.dupSong === true, JSON.stringify({ dup: songDup.dupSong, item: songDup.item && songDup.item.dupSong }));
  const countsAfterDup = (await fcGet('?counts=1')).json.counts;
  check('dup song does not raise song count but raises total',
    countsAfterDup.song === countsBeforeDup.song && countsAfterDup.players.smash === countsBeforeDup.players.smash + 1,
    JSON.stringify({ songBefore: countsBeforeDup.song, songAfter: countsAfterDup.song, totalBefore: countsBeforeDup.players.smash, totalAfter: countsAfterDup.players.smash }));

  /* 서버 카운트·필터 — kind=song 목록의 total 은 counts.songByPlayer 와 같습니다. */
  const songPage = await fcGet('?player=smash&kind=song&sort=new&offset=0&limit=20');
  check('GET kind=song returns only songs', songPage.json.ok && songPage.json.items.length >= 3 && songPage.json.items.every(function (i) { return i.kind === 'song'; }), JSON.stringify(songPage.json.items && songPage.json.items.map(function (i) { return i.kind; })));
  check('GET kind=song total matches server song count', songPage.json.total === countsAfterDup.songByPlayer.smash && songPage.json.songTotal === countsAfterDup.songByPlayer.smash && songPage.json.counts.song === countsAfterDup.song,
    JSON.stringify({ total: songPage.json.total, songTotal: songPage.json.songTotal, server: countsAfterDup.songByPlayer.smash }));
  check('song filter returns dup post too (visible, just not counted)', songPage.json.items.some(function (i) { return i.id === songDup.item.id && i.dupSong === true; }), songPage.json.total);
  const allPage = await fcGet('?player=smash&kind=all&offset=0&limit=20');
  check('GET kind=all still mixes both kinds', allPage.json.items.some(function (i) { return i.kind === 'song'; }) && allPage.json.items.some(function (i) { return i.kind === 'cheer'; }) && allPage.json.total === countsAfterDup.players.smash,
    JSON.stringify({ total: allPage.json.total, kinds: allPage.json.items.map(function (i) { return i.kind; }) }));

  /* 숨김·복구·삭제 때 노래 카운트도 함께 −1/+1 */
  for (let i = 0; i < 3; i++) {
    await cheerLib.report({ player: 'smash', id: songId, reason: 'spam', deviceHash: 'kd-rep-' + i, ipHash: 'kd-repip-' + i });
  }
  const songHidden = (await fcGet('?counts=1')).json.counts;
  check('hidden song leaves song count', songHidden.songByPlayer.smash === countsAfterDup.songByPlayer.smash - 1, JSON.stringify({ before: countsAfterDup.songByPlayer.smash, after: songHidden.songByPlayer.smash }));
  await cheerLib.resolve(songId, 'restore');
  const songRestored = (await fcGet('?counts=1')).json.counts;
  check('restored song returns to song count', songRestored.songByPlayer.smash === countsAfterDup.songByPlayer.smash, JSON.stringify(songRestored.songByPlayer));
  const songDel = await cheerLib.create({ player: 'delight', kind: 'song', text: '잔나비 - 주저하는 연인들을 위해 · 딜라이트 템포에 딱', deviceHash: 'kd-dev-8', ipHash: 'kd-ip-8', todayKst: DK_TODAY });
  const beforeSongDel = (await fcGet('?counts=1')).json.counts.songByPlayer.delight;
  /* 신고 1건만으로는 아직 공개 — 관리자 '삭제' 때 노래 카운트도 같이 빠집니다. */
  await cheerLib.report({ player: 'delight', id: songDel.item.id, reason: 'spam', deviceHash: 'kd-rep-d1', ipHash: 'kd-repip-d1' });
  const midSongDel = (await fcGet('?counts=1')).json.counts.songByPlayer.delight;
  await cheerLib.resolve(songDel.item.id, 'delete');
  const afterSongDel = (await fcGet('?counts=1')).json.counts.songByPlayer.delight;
  check('deleted song leaves song count', songDel.ok && midSongDel === beforeSongDel && afterSongDel === beforeSongDel - 1, JSON.stringify({ before: beforeSongDel, mid: midSongDel, after: afterSongDel }));

  /* 관리자 — 인기 추천곡 TOP(같은 곡 묶음 · 24시간 중복 제외) */
  const topNoPin = await fcGet('?admin=songs&days=30');
  check('admin songs endpoint needs PIN', topNoPin.status === 401, topNoPin.status);
  const top = await fcGet('?admin=songs&days=30', { 'x-admin-pin': PIN });
  const blue = (top.json.items || []).filter(function (x) { return x.artist === 'NMIXX' && x.title === 'Blue Valentine'; })[0];
  check('admin song TOP groups same song and skips dup', top.json.ok && !!blue && blue.count === 1 && blue.dup === 1 && blue.players.indexOf('smash') > -1,
    JSON.stringify({ blue: blue, items: (top.json.items || []).length }));

  /* 메시지북 · 날짜별 기록도 종류·곡·원문·중복 키를 그대로 실음 */
  const bookSong = await fcGet('?admin=book&player=smash&type=all&all=1', { 'x-admin-pin': PIN });
  const bookSongItem = (bookSong.json.items || []).filter(function (x) { return x.id === songDup.item.id; })[0];
  check('book export carries kind · song · songKey · dupSong', !!bookSongItem && bookSongItem.kind === 'song' && bookSongItem.song && bookSongItem.song.title.toLowerCase() === 'blue valentine' && bookSongItem.songKey === cheerLib.normSongKey('NMIXX', 'Blue Valentine') && bookSongItem.dupSong === true && bookSongItem.text === songDup.item.text,
    JSON.stringify(bookSongItem));
  const daySong = await fcGet('?admin=daily&from=' + DK_TODAY + '&to=' + DK_TODAY + '&player=smash', { 'x-admin-pin': PIN });
  const daySmash = daySong.json.days && daySong.json.days[0] && daySong.json.days[0].players.smash;
  check('daily record carries kind · song and song total', !!daySmash && daySmash.cheers.some(function (c) { return c.kind === 'song' && c.song && c.song.artist === 'NMIXX'; }) && daySmash.songs >= 2 && daySong.json.days[0].totals.songs >= 2,
    JSON.stringify({ songs: daySmash && daySmash.songs, total: daySong.json.days[0].totals.songs }));
  const repSong = await fcGet('?admin=reports&status=all', { 'x-admin-pin': PIN });
  const repSongItem = (repSong.json.reports || []).filter(function (r) { return r.id === songId; })[0];
  check('report review carries kind · song snapshot', !!repSongItem && repSongItem.kind === 'song' && repSongItem.song && repSongItem.song.title === 'Blue Valentine', JSON.stringify(repSongItem));

  /* --- 9e. v3.41.1 🎧 시간대별 4구간 노래 추천 질문 (10개국어 키 일치 + 구간 함수) --- */
  const i18nBox = {
    window: {},
    navigator: { language: 'ko-KR', languages: ['ko-KR'] },
    /* setLang 이 document.documentElement.lang · title 을 건드립니다 — 읽기 검증용 껍데기 */
    document: { documentElement: { setAttribute: function () {} }, title: '', querySelector: function () { return null; } },
    console
  };
  vm.createContext(i18nBox);
  vm.runInContext(fs.readFileSync(path.join(root, 'i18n.js'), 'utf8'), i18nBox, { filename: 'i18n.js' });
  const I18N = i18nBox.window.I18N;
  const LANGS_ASK = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];
  const ASK_KEYS = ['fc.songAskDawn', 'fc.songAskMorning', 'fc.songAskDay', 'fc.songAskEvening'];

  const askKeyLists = LANGS_ASK.map(function (c) { return I18N.keys(c); });
  check('i18n key lists are identical in 10 languages',
    askKeyLists.every(function (list) { return list.join(',') === askKeyLists[0].join(','); }),
    LANGS_ASK.map(function (c, i) { return c + ':' + askKeyLists[i].length; }).join(' '));
  check('i18n song ask keys in all 10 languages',
    askKeyLists.every(function (list) { return ASK_KEYS.every(function (k) { return list.indexOf(k) > -1; }); }),
    ASK_KEYS.join(','));

  const askText = {};
  LANGS_ASK.forEach(function (c) {
    I18N.setLang(c, { silent: true });
    askText[c] = ASK_KEYS.map(function (k) { return I18N.t(k, { name: 'Doran' }); });
  });
  I18N.setLang('ko', { silent: true });
  const askAll = LANGS_ASK.reduce(function (a, c) { return a.concat(askText[c]); }, []);
  check('every song ask sentence renders the player name',
    askAll.every(function (s) { return s.indexOf('Doran') > -1 && s.indexOf('{name}') < 0 && s.indexOf('fc.songAsk') < 0; }),
    JSON.stringify(askAll.filter(function (s) { return s.indexOf('Doran') < 0; })));
  check('song ask sentences are localized (no Korean fallback)',
    LANGS_ASK.filter(function (c) { return c !== 'ko'; }).every(function (c) {
      return askText[c].every(function (s, i) { return s !== askText.ko[i]; });
    }),
    JSON.stringify(LANGS_ASK.filter(function (c) { return c !== 'ko' && askText[c].some(function (s, i) { return s === askText.ko[i]; }); })));
  check('four slots are four different sentences in every language',
    LANGS_ASK.every(function (c) { return new Set(askText[c]).size === 4; }),
    JSON.stringify(askText.ko));
  check('each slot carries its own emoji (🌅 ☀️ 🌇 🌌)',
    LANGS_ASK.every(function (c) { return askText[c][1].indexOf('🌅') === 0 && askText[c][2].indexOf('☀️') === 0 && askText[c][3].indexOf('🌇') === 0 && askText[c][0].indexOf('🌌') === 0; }),
    JSON.stringify(askText.en));

  /* 구간 판정 — 06~11 아침 · 12~17 낮 · 18~23 저녁 · 00~05 새벽 (경계값 포함) */
  const slotOf = function (h) { return I18N.songAskKey(h); };
  const slotWant = {
    0: 'fc.songAskDawn', 5: 'fc.songAskDawn', 6: 'fc.songAskMorning', 9: 'fc.songAskMorning',
    11: 'fc.songAskMorning', 12: 'fc.songAskDay', 14: 'fc.songAskDay', 17: 'fc.songAskDay',
    18: 'fc.songAskEvening', 20: 'fc.songAskEvening', 23: 'fc.songAskEvening'
  };
  const slotBad = Object.keys(slotWant).filter(function (h) { return slotOf(Number(h)) !== slotWant[h]; });
  check('songAskKey maps 00–23 into 4 slots (05/06 · 11/12 · 17/18 · 23/00 edges)', slotBad.length === 0,
    slotBad.map(function (h) { return h + '→' + slotOf(Number(h)); }).join(' '));
  check('songAskKey wraps out-of-range hours', slotOf(24) === 'fc.songAskDawn' && slotOf(-1) === 'fc.songAskEvening' && slotOf(30) === 'fc.songAskMorning',
    [24, -1, 30].map(function (h) { return h + '→' + slotOf(h); }).join(' '));
  check('songAskKey falls back to the local hour when no argument', slotOf() === slotOf(new Date().getHours()),
    slotOf() + ' / now ' + new Date().getHours());

  /* --- 9f. v3.42.0 홈 5인 선택 칩 · 글씨 크기 2단 · Q5 조사 (10개국어 키 일치 + 문구) --- */
  const PICK_KEYS = ['fc.pickLabel', 'fc.pickMypick', 'fc.pickAria', 'fc.pickChipAria', 'fc.pickFavSuffix'];
  const FS_KEYS = ['theme.stepFs', 'theme.stepFsHint', 'theme.fsNormal', 'theme.fsNormalHint', 'theme.fsBig', 'theme.fsBigHint'];
  check('v3.42.0 pick · font-size keys in all 10 languages',
    askKeyLists.every(function (list) { return PICK_KEYS.concat(FS_KEYS).every(function (k) { return list.indexOf(k) > -1; }); }),
    PICK_KEYS.concat(FS_KEYS).join(','));
  const V342_TEXT = {};
  LANGS_ASK.forEach(function (c) {
    I18N.setLang(c, { silent: true });
    V342_TEXT[c] = PICK_KEYS.concat(FS_KEYS, ['theme.note']).map(function (k) { return I18N.t(k, { name: 'Doran' }); });
  });
  I18N.setLang('ko', { silent: true });
  const v342All = LANGS_ASK.reduce(function (a, c) { return a.concat(V342_TEXT[c]); }, []);
  check('v3.42.0 new sentences have no key left or placeholder',
    v342All.every(function (s) { return s.indexOf('{name}') < 0 && !/^(fc|theme)\./.test(s); }),
    JSON.stringify(v342All.filter(function (s) { return s.indexOf('{name}') > -1 || /^(fc|theme)\./.test(s); })));
  check('v3.42.0 new keys are translated in every language (no Korean mixed in)',
    LANGS_ASK.filter(function (c) { return c !== 'ko'; }).every(function (c) {
      return V342_TEXT[c].every(function (s, i) { return s !== V342_TEXT.ko[i] || PICK_KEYS[i] === 'fc.pickMypick'; });
    }),
    JSON.stringify(LANGS_ASK.filter(function (c) { return c !== 'ko' && V342_TEXT[c].some(function (s, i) { return s === V342_TEXT.ko[i] && PICK_KEYS[i] !== 'fc.pickMypick'; }); })));
  /* ③ 조사 — 받침에 따라 은/는 · 을/를 (앱의 waParticle 과 같은 규칙)
   *  v3.51.0 — 48문항에서는 Q26(경기 없는 날, {name}는) 과 Q10({name}을 소개)이 조사를 씁니다. */
  const waParticle = function (name) {
    const c = String(name || '').trim().charCodeAt(String(name || '').trim().length - 1);
    return (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 !== 0) ? '과' : '와';
  };
  const Q26_WANT = { '도란': '도란은', '카나비': '카나비는', '쇼메이커': '쇼메이커는', '스매쉬': '스매쉬는', '딜라이트': '딜라이트는' };
  const Q10_WANT = { '도란': '도란을', '카나비': '카나비를', '쇼메이커': '쇼메이커를', '스매쉬': '스매쉬를', '딜라이트': '딜라이트를' };
  I18N.setLang('ko', { silent: true });
  const q5Bad = Object.keys(Q26_WANT).filter(function (n) {
    const jong = waParticle(n) === '과';
    const s26 = I18N.t('fc.q26', { name: n, neun: jong ? '은' : '는' });
    const s10 = I18N.t('fc.q10', { name: n, eul: jong ? '을' : '를' });
    return s26.indexOf(Q26_WANT[n]) < 0 || s26.indexOf('{neun}') > -1 ||
      s10.indexOf(Q10_WANT[n]) < 0 || s10.indexOf('{eul}') > -1;
  });
  check('ko fc.q26·q10 pick 은/는 · 을/를 by final consonant (도란은·도란을 … 카나비는·카나비를)',
    q5Bad.length === 0, JSON.stringify(q5Bad.map(function (n) {
      const jong = waParticle(n) === '과';
      return I18N.t('fc.q26', { name: n, neun: jong ? '은' : '는' });
    })));
  const Q5_OTHER = LANGS_ASK.filter(function (c) { return c !== 'ko'; }).filter(function (c) {
    I18N.setLang(c, { silent: true });
    return I18N.t('fc.q26', { name: 'Doran', neun: '과' }).indexOf('과') > -1 ||
      I18N.t('fc.q10', { name: 'Doran', eul: '을' }).indexOf('을') > -1;
  });
  I18N.setLang('ko', { silent: true });
  check('fc.q26·q10 in other languages never print the Korean particle', Q5_OTHER.length === 0, JSON.stringify(Q5_OTHER));

  /* 50문항 전체 × 5인 — 받침에 맞지 않는 조사가 하나도 없는지 (앱 i18n + 서버 스냅샷 양쪽) */
  const NAMES5 = ['도란', '카나비', '쇼메이커', '스매쉬', '딜라이트'];
  const badJosa = function (text, name) {
    const jong = waParticle(name) === '과';
    const wrong = jong ? ['와', '가', '는', '를'] : ['과', '이', '은', '을'];
    return wrong.some(function (j) { return text.indexOf(name + j) > -1; });
  };
  const appJosaBad = [];
  const srvJosaBad = [];
  const QLIB = require(path.join(root, 'api/_lib/questions.js'));
  I18N.setLang('ko', { silent: true });
  for (let no = 1; no <= 48; no++) {
    for (const nm of NAMES5) {
      if (!I18N.t('fc.q' + no)) continue;
      const a = I18N.t('fc.q' + no, { name: nm, year: 2026, nextYear: 2027, wa: waParticle(nm), ga: waParticle(nm) === '과' ? '이' : '가', neun: waParticle(nm) === '과' ? '은' : '는', eul: waParticle(nm) === '과' ? '을' : '를' });
      if (a.indexOf('{') > -1 || badJosa(a, nm)) appJosaBad.push(no + ':' + nm + ':' + a);
      if (QLIB.entryOf(no)) {
        const s = QLIB.koOf(no, nm, '2026-12-06');
        if (s.indexOf('{') > -1 || badJosa(s, nm)) srvJosaBad.push(no + ':' + nm + ':' + s);
      }
    }
  }
  check('all 48 ko questions use the right particle for all 5 players (app i18n)',
    appJosaBad.length === 0, JSON.stringify(appJosaBad.slice(0, 4)));
  check('all 48 ko questions use the right particle for all 5 players (server snapshot)',
    srvJosaBad.length === 0, JSON.stringify(srvJosaBad.slice(0, 4)));
  check('server and app ko question text agree (same template)',
    [1, 10, 24, 26, 31, 41, 47, 48].every(function (no) {
      return QLIB.koOf(no, '도란', '2026-12-06') === I18N.t('fc.q' + no, { name: '도란', year: 2026, nextYear: 2027, wa: '과', ga: '이', neun: '은', eul: '을' });
    }),
    [1, 10, 24, 26, 31, 41, 47, 48].map(function (no) { return QLIB.koOf(no, '도란', '2026-12-06'); }).join(' / '));

  /* CSS 가 모든 px 글자 크기를 --fs 로 묶었는지(한쪽 테마만 빠지는 일 방지) */
  const cssAll = ['styles.css', 'home.css', 'desktop.css', 'langmenu.css']
    .map(function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); }).join('\n');
  const plainPx = (cssAll.match(/font-size:\s*[0-9.]+px/g) || []);
  check('all CSS font-size rules scale with var(--fs) (only the 03 preview glyph stays fixed)',
    plainPx.length <= 3, plainPx.slice(0, 5).join(' | '));
  check('html[data-fs="big"] sets --fs 1.15',
    /html\[data-fs="big"\]\s*\{\s*--fs:\s*1\.15/.test(cssAll));

  /* --- 9g. v3.56.0 🎮 게임 탭 + '전적·기록' 통합 --- */
  const GAME_KEYS = ['tab.game', 'tab.solo', 'mt.tabRecords', 'game.cardTitle', 'game.cardSub', 'game.play',
    'game.bnBadge', 'game.bnSub', 'game.bnCta', 'game.dmTitle', 'game.nextTitle', 'game.foot', 'game.close'];
  check('v3.56.0 game keys in all 10 languages',
    askKeyLists.every(function (list) { return GAME_KEYS.every(function (k) { return list.indexOf(k) > -1; }); }),
    GAME_KEYS.join(','));
  const v356Text = {};
  LANGS_ASK.forEach(function (c) {
    I18N.setLang(c, { silent: true });
    v356Text[c] = GAME_KEYS.map(function (k) { return I18N.t(k); });
  });
  I18N.setLang('ko', { silent: true });
  check('v3.56.0 game sentences are localized (no Korean in other languages)',
    LANGS_ASK.filter(function (c) { return c !== 'ko'; }).every(function (c) {
      return v356Text[c].every(function (s, i) { return s !== v356Text.ko[i] || GAME_KEYS[i] === 'game.eyebrow' || GAME_KEYS[i] === 'game.bnBadge'; });
    }),
    JSON.stringify(LANGS_ASK.filter(function (c) {
      return c !== 'ko' && v356Text[c].some(function (s, i) { return s === v356Text.ko[i] && GAME_KEYS[i] !== 'game.eyebrow' && GAME_KEYS[i] !== 'game.bnBadge'; });
    })));
  check('v3.56.0 merged tab is 전적·기록 (ko) and 둘째 탭 이름도 자연스럽다',
    I18N.t('tab.solo') === '전적·기록' && I18N.t('tab.game') === '게임' && I18N.t('mt.tabRecords') === '기록실',
    I18N.t('tab.solo') + ' / ' + I18N.t('tab.game'));
  /* 탭 6개 · 기록실 탭 버튼 제거 · 게임 탭 마지막 · 3단 스위치 · 게임 패널 · 서브화면 */
  const tabButtons = (idxBookSrc.match(/<button class="tab[^"]*" role="tab"[^>]*data-tab="([a-z]+)"/g) || []);
  check('six top tabs, records merged into 전적·기록',
    tabButtons.length === 6 && tabButtons.indexOf('data-tab="records"') < 0 && tabButtons[5].indexOf('data-tab="game"') > -1,
    tabButtons.join(' '));
  check('match switch has three views (solo · official · records)',
    (idxBookSrc.match(/data-match-view="(solo|official|records)"/g) || []).length === 3 &&
    /id="recordsPane"/.test(idxBookSrc) && !/id="panel-records"/.test(idxBookSrc), null);
  check('records pane keeps the 3 records screens (v3.59.0)',
    /id="rcPaneReport"/.test(idxBookSrc) && /id="rcPaneDex"/.test(idxBookSrc) && /id="rcPaneShelf"/.test(idxBookSrc) &&
    /id="recordsCheerLink"/.test(idxBookSrc) && /id="rcTabs"/.test(idxBookSrc), null);
  check('game tab panel · play card · footer (준비 중·다음 자리 카드는 뺌)',
    /id="panel-game"/.test(idxBookSrc) && /id="gameBn"/.test(idxBookSrc) &&
    (idxBookSrc.match(/data-game-open="1"/g) || []).length >= 2 &&
    /assets\/game\/ticketing-thumb\.webp/.test(idxBookSrc) &&
    !/class="gm-card gm-soon"/.test(idxBookSrc) && !/class="gm-card gm-next"/.test(idxBookSrc), null);
  check('ticketing mini-game ships as its own document (iframe) with embed theme',
    fs.existsSync(path.join(root, 'games/ticketing.html')) &&
    fs.statSync(path.join(root, 'games/ticketing.html')).size > 100000 &&
    /embed=1&theme=/.test(appSrc) && /id="tkView"/.test(idxBookSrc) && /id="tkFrame"/.test(idxBookSrc), null);
  check('old records tab / ?tab=records is forwarded to 전적·기록 records view',
    /name === 'records'/.test(appSrc) && /mtSetView\('records'\)/.test(appSrc) &&
    /'solo', 'records', 'game'/.test(appSrc), null);
  check('game.css font sizes scale with var(--fs) + thumb asset present',
    !/font-size:\s*[0-9.]+px/.test(fs.readFileSync(path.join(root, 'game.css'), 'utf8')) &&
    fs.statSync(path.join(root, 'assets/game/ticketing-thumb.webp')).size > 5000, null);
  const swSrc = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  check('sw caches game assets and does not clobber index.html with iframe docs',
    swSrc.indexOf("'./game.css'") > -1 && swSrc.indexOf("'./games/ticketing.html'") > -1 &&
    swSrc.indexOf("'./friends.css'") > -1 && swSrc.indexOf("'./assets/friends/doran.webp'") > -1 &&
    swSrc.indexOf('isShell') > -1 && /const CACHE = 'dk-signal-v\d+'/.test(swSrc), null);
  /* --- v3.67.30 ⚡ Upstash 명령 절감 1~5번 묶음 — tr CDN·page 중복제거·check MGET/lastcheck·brief·subscribe --- */
  {
    const cheerFn30 = require('../api/cheer');
    const app30 = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
    const sw30 = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
    const cfg30 = fs.readFileSync(path.join(root, 'api/config.js'), 'utf8');
    check('v3.67.30 sw 캐시 v163 · api/config VERSION 3.67.30',
      /const CACHE = 'dk-signal-v16[3-9]'/.test(sw30) && /const VERSION = '3\.67\.(?:3\d|[4-9]\d)'/.test(cfg30), null);

    /* ① 자동번역(?tr=1) 서버 CDN 1시간 캐시 — 성공만 */
    const tr30 = await call(cheerFn30, { url: '/api/cheer?tr=1&to=ko&from=ko&text=' + encodeURIComponent('도란 화이팅') });
    const trHdr30 = tr30.headers['cache-control'] || '';
    check('v3.67.30 ?tr=1 성공 응답 → CDN s-maxage=3600 + public + 브라우저 max-age=0',
      tr30.status === 200 && /public/.test(trHdr30) && /s-maxage=3600/.test(trHdr30) && /max-age=0/.test(trHdr30),
      tr30.status + ' ' + trHdr30);
    const trBad30 = await call(cheerFn30, { url: '/api/cheer?tr=1&to=en&from=ko&text=' });
    check('v3.67.30 ?tr=1 실패 응답은 캐시하지 않음(no-store)',
      trBad30.status === 502 && /no-store/.test(trBad30.headers['cache-control'] || ''),
      trBad30.status + ' ' + trBad30.headers['cache-control']);
    check('v3.67.30 앱: 기기 번역 캐시(localStorage 24h · 텍스트 해시+언어 · 용량 상한)',
      /TRC_KEY = 'dk\.signal\.tr\.cache\.v2'/.test(app30) && /TRC_TTL = 24 \* 3600 \* 1000/.test(app30) &&
      /TRC_MAX = 240/.test(app30) && /TRC_CHARS = 180000/.test(app30) && /function trcHash\(/.test(app30) &&
      /trcGet\(src, to\)/.test(app30) && /trcPut\(src, to, d\.text\)/.test(app30), null);
    check('v3.67.30 앱: FC.tr·BD.tr·게시판 댓글 모두 같은 기기 캐시 사용',
      /function fcPrefillTr\(\)/.test(app30) && /fcPrefillTr\(\);/.test(app30) &&
      /function bdPrefillTr\(\)/.test(app30) && /bdPrefillTr\(\);/.test(app30) &&
      (app30.match(/trcPut\(/g) || []).length >= 4, String((app30.match(/trcPut\(/g) || []).length));

    /* ② 응원 목록(page) 한 요청 안 중복 읽기 제거 — 응답은 counts=1 과 100% 동일 */
    const pg30 = await fcGet('?player=doran&sort=new&kind=all&offset=0&limit=20&device=v36730-dev');
    const cnt30 = await fcGet('?counts=1');
    check('v3.67.30 목록 응답 counts 가 ?counts=1 응답과 완전히 같음',
      !!(pg30.json && pg30.json.ok) && JSON.stringify(pg30.json.counts) === JSON.stringify(cnt30.json.counts),
      JSON.stringify(pg30.json && pg30.json.counts).slice(0, 100) + ' / ' + JSON.stringify(cnt30.json && cnt30.json.counts).slice(0, 100));
    kvLog.length = 0;
    const pgWarm30 = await fcGet('?player=doran&sort=new&kind=all&offset=0&limit=20&device=v36730-dev');
    const pgLog30 = kvLog.slice();
    const inLog30 = function (arr, needle) { return arr.filter(function (l) { return l.indexOf(needle) > -1; }).length; };
    check('v3.67.30 page: counts·today·rx·qv·qh 해시를 하나씩만 읽음(같은 요청 중복 제거)',
      pgWarm30.json && pgWarm30.json.ok &&
      inLog30(pgLog30, 'HGETALL dk:cheer:counts') === 1 && inLog30(pgLog30, 'HGETALL dk:cheer:t:') === 1 &&
      inLog30(pgLog30, 'HGETALL dk:cheer:rx:') === 1 && inLog30(pgLog30, 'HGETALL dk:cheer:qv:') === 1 &&
      inLog30(pgLog30, 'HGETALL dk:cheer:qh:') === 1, pgLog30.join(' | '));
    check('v3.67.30 page: kindc 백필 표시를 HGET 으로 따로 읽지 않음',
      inLog30(pgLog30, 'HGET dk:cheer:kindc') === 0 && inLog30(pgLog30, 'HGETALL dk:cheer:kindc') === 1, pgLog30.join(' | '));
    check('v3.67.30 page: 한 요청 명령 12개 이하(변경 전 17~18개)', pgLog30.length <= 12, String(pgLog30.length));

    /* ④ 홈 배너(brief) — reactMine 읽기 제거 + CDN 5분 캐시 */
    kvLog.length = 0;
    const br30 = await call(cheerFn30, { url: '/api/cheer?brief=1&player=doran&lang=ko&device=v36730-dev' });
    const brHdr30 = br30.headers['cache-control'] || '';
    const brLog30 = kvLog.slice();
    check('v3.67.30 brief 성공 응답 → CDN s-maxage=300 + 브라우저 max-age=0',
      br30.status === 200 && !!(br30.json && br30.json.ok) && /public/.test(brHdr30) && /s-maxage=300/.test(brHdr30) && /max-age=0/.test(brHdr30),
      brHdr30);
    check('v3.67.30 brief 는 기기별 reactMine(dk:cheer:rxm)을 읽지 않음',
      inLog30(brLog30, 'dk:cheer:rxm') === 0 && !!(br30.json.react && typeof br30.json.react.today === 'number'), brLog30.join(' | '));
    check('v3.67.30 brief 도 qv 를 한 번만 읽음', inLog30(brLog30, 'HGETALL dk:cheer:qv:') === 1, brLog30.join(' | '));
    check('v3.67.30 brief 응답 모양 유지(react·question·bookOpen·latest)',
      !!br30.json.react && !!br30.json.question && !!br30.json.bookOpen && !!br30.json.latest && typeof br30.json.today === 'number',
      JSON.stringify(Object.keys(br30.json || {})));
    const brBad30 = await call(cheerFn30, { url: '/api/cheer?brief=1&player=nope' });
    check('v3.67.30 brief 오류 응답은 no-store',
      brBad30.status === 400 && /no-store/.test(brBad30.headers['cache-control'] || ''), brBad30.status + ' ' + brBad30.headers['cache-control']);
    check('v3.67.30 앱: chbBust/chbClear 가 v 를 올려 brief CDN 캐시를 비움(기기에도 저장 · brief 요청에 v 포함)',
      /CHB_VER_KEY = 'dk\.signal\.cheerbust'/.test(app30) &&
      /function chbBust\(\)[^{]*\{[\s\S]{0,320}CHB\.v = String\(Date\.now\(\)\)[\s\S]{0,120}store\.set\(CHB_VER_KEY/.test(app30) &&
      /function chbClear\(\)[^{]*\{[\s\S]{0,160}chbBust\(\)/.test(app30) &&
      /chbBust\(\);\s*\/\* v3\.67\.30 — 투표 뒤/.test(app30) &&
      (app30.match(/brief=1&player=' \+ encodeURIComponent\([a-zA-Z]+\) \+ '&lang=' \+ encodeURIComponent\(wantLang\) \+ '&v=' \+ encodeURIComponent\(CHB\.v\)/g) || []).length === 2, null);

    /* ⑤ /api/subscribe — 변화 없음 POST·구독 점검 명령 2개로 · 만료 확인 1회 */
    const subFn30 = require('../api/subscribe');
    const subsRows30 = JSON.parse((kv.get('dk:subs') || {}).value || '[]');
    const me30 = subsRows30[0];
    if (me30) {
      const body30 = { subscription: { endpoint: me30.endpoint, keys: me30.keys }, prefs: me30.prefs, lang: me30.lang, ua: me30.ua };
      kvLog.length = 0;
      const subSame30 = await call(subFn30, { method: 'POST', url: '/api/subscribe', body: body30 });
      const subSameLog30 = kvLog.slice();
      check('v3.67.30 subscribe POST 변화 없음 → unchanged · 명령 2개(HGET 사본 + MGET 1회)',
        subSame30.json && subSame30.json.unchanged === true && subSameLog30.length <= 2 &&
        subSameLog30.every(function (l) { return l.indexOf('GET dk:subs') < 0; }), subSameLog30.join(' | '));
      kvLog.length = 0;
      const subGet30 = await call(subFn30, { url: '/api/subscribe?endpoint=' + encodeURIComponent(me30.endpoint) });
      const subGetLog30 = kvLog.slice();
      check('v3.67.30 subscribe GET 점검 → registered · 명령 2개 · 서버 목록 안 읽음',
        subGet30.json && subGet30.json.status === 'registered' && subGetLog30.length <= 2 &&
        subGetLog30.every(function (l) { return l.indexOf('GET dk:subs') < 0; }), subGetLog30.join(' | '));
      kvLog.length = 0;
      const subChg30 = await call(subFn30, { method: 'POST', url: '/api/subscribe', body: Object.assign({}, body30, { prefs: { solo: ['doran', 'smash'], official: true, live: true, notice: true, spoilerBlock: false }, lang: 'en' }) });
      const subChgLog30 = kvLog.slice();
      check('v3.67.30 subscribe POST 설정 변경 → 저장 · 만료 표시(push:gone)는 한 번만 읽음',
        subChg30.json && subChg30.json.ok === true && subChg30.json.unchanged !== true &&
        subChgLog30.filter(function (l) { return l.indexOf('dk:push:gone') > -1; }).length <= 1, subChgLog30.join(' | '));
      await call(subFn30, { method: 'POST', url: '/api/subscribe', body: body30 });
    }

    /* ③ /api/check — 첫 읽기 5키 MGET 1회 · dk:lastcheck 5분에 1회 · 공지 그대로면 SET 생략 */
    const { runCheck: runCheck30 } = require('../api/check');
    const savedFetch30 = global.fetch;
    global.fetch = async function (u, o) {
      const s = String(u && u.url ? u.url : u);
      if (s.indexOf('127.0.0.1:' + redis.port) > -1 || s.indexOf('127.0.0.1:' + streamSrv.port) > -1) return savedFetch30(u, o);
      return { ok: false, status: 503, text: async () => '', json: async () => ({}) };
    };
    try {
      kv.set('dk:push-schedule', { value: '[]', exp: 0 });
      const st30 = JSON.parse((kv.get('dk:state') || {}).value || '{}');
      delete st30.lastcheckAt;
      kv.set('dk:state', { value: JSON.stringify(st30), exp: (kv.get('dk:state') || {}).exp || 0 });
      kvLog.length = 0;
      const runA30 = await runCheck30({});
      const logA30 = kvLog.slice();
      check('v3.67.30 check 첫 읽기 5키(state·subs:meta·stats·notices·schedule)를 MGET 1회로',
        runA30 && runA30.ok !== false && logA30.some(function (l) { return /^MGET .*dk:state,dk:subs:meta,dk:stats:daily,dk:state\.notices,dk:push-schedule/.test(l); }) &&
        logA30.every(function (l) { return !/^(GET|HGET) (dk:state|dk:subs:meta|dk:stats:daily|dk:state\.notices|dk:push-schedule)$/.test(l); }), logA30.join(' | '));
      check('v3.67.30 check 첫 회차 쓰기는 dk:lastcheck + dk:state 뿐(통계·공지 SET 없음)',
        logA30.filter(function (l) { return /^SET /.test(l); }).join(',') === 'SET dk:lastcheck,SET dk:state',
        logA30.filter(function (l) { return /^SET /.test(l); }).join(','));
      check('v3.67.30 check 첫 회차 dk:lastcheck 기록 + dk:state.lastcheckAt 남김',
        logA30.indexOf('SET dk:lastcheck') > -1 && !!(JSON.parse((kv.get('dk:state') || {}).value || '{}').lastcheckAt), logA30.join(' | '));
      kvLog.length = 0;
      await runCheck30({});
      const logB30 = kvLog.slice();
      check('v3.67.30 check 5분 안 재점검 → dk:lastcheck 다시 쓰지 않음', logB30.indexOf('SET dk:lastcheck') === -1, logB30.join(' | '));
      check('v3.67.30 check 평소 회차 쓰기는 dk:state 하나뿐(MGET 5→1 · lastcheck·notices SET 없음)',
        logB30.filter(function (l) { return /^SET /.test(l); }).join(',') === 'SET dk:state' &&
        logB30.every(function (l) { return !/^(GET|HGET) dk:(state|subs:meta|stats:daily|state\.notices|push-schedule)$/.test(l); }),
        String(logB30.length) + ' :: ' + logB30.join(' | '));
      /* 공지 기록이 그대로인 회차는 dk:state.notices 를 다시 쓰지 않음(2번째 회차에서 확인) */
      kvLog.length = 0;
      await runCheck30({ only: 'notices' });
      kvLog.length = 0;
      await runCheck30({ only: 'notices' });
      const logN30 = kvLog.slice();
      check('v3.67.30 check 공지 기록이 그대로면 dk:state.notices 다시 쓰지 않음',
        logN30.every(function (l) { return l !== 'SET dk:state.notices'; }), logN30.join(' | '));
      check('v3.67.30 check 부분 점검도 첫 읽기 MGET 1회',
        logN30.some(function (l) { return /^MGET .*dk:state,dk:subs:meta/.test(l); }), logN30.join(' | '));
    } finally {
      global.fetch = savedFetch30;
    }
  }

  /* --- v3.67.32 🗳️ 최애돌셀럽 2026 Heart Choice Awards (도란·스매시) --- */
  {
    const dataSrc32 = fs.readFileSync(path.join(root, 'data.js'), 'utf8');
    const appSrc32 = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
    const cssSrc32 = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
    const cfgSrc32 = fs.readFileSync(path.join(root, 'api/config.js'), 'utf8');
    const swSrc32 = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
    const pkg32 = require('../package.json');
    const VS32 = (function () {
      const vm = require('vm');
      const i = dataSrc32.indexOf('const VOTES = [');
      const j = dataSrc32.indexOf('\n];', i);
      const box = {};
      vm.runInNewContext(dataSrc32.slice(i, j + 3) + '\nthis.__V = VOTES;', box);
      return box.__V || [];
    })();
    const heart32 = VS32.filter(function (v) { return v.id === 'heart-choice-2026'; })[0];
    check('v3.67.32 최애돌셀럽 투표 항목(기간·heart·pinned·daily·timed·dk)',
      !!heart32 && heart32.start === '2026-12-21T00:00:00+09:00' && heart32.deadline === '2026-12-24T23:59:59+09:00' &&
      heart32.heart === true && heart32.pinned === true && heart32.daily === 2 && heart32.timed === true && heart32.dk === true,
      heart32 && JSON.stringify({ s: heart32.start, d: heart32.deadline }));
    check('v3.67.32 최애돌셀럽 후보 고정 순서(도란 #F6C544 → 스매시 #B18CFF)',
      !!heart32 && Array.isArray(heart32.cands) && heart32.cands.length === 2 &&
      heart32.cands[0].key === 'doran' && heart32.cands[0].color === '#F6C544' &&
      heart32.cands[1].key === 'smash' && heart32.cands[1].color === '#B18CFF', null);
    const HL32 = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];
    const HK32 = ['event', 'title', 'popTitle', 'calLabel', 'short', 'calTitle', 'calSub', 'candidate', 'candidateNote', 'method', 'rule', 'dest'];
    const miss32 = [];
    HK32.forEach(function (k) {
      HL32.forEach(function (l) {
        if (!heart32 || !heart32[k] || !String(heart32[k][l] || '').trim()) miss32.push(k + ':' + l);
      });
    });
    heart32 && heart32.cands.forEach(function (c) { HL32.forEach(function (l) { if (!c.name || !String(c.name[l] || '').trim()) miss32.push(c.key + ':' + l); }); });
    check('v3.67.32 최애돌셀럽 10개국어 문구 누락 0', miss32.length === 0, miss32.slice(0, 8).join(','));
    check('v3.67.32 최애돌셀럽 비한국어 닉네임 영문(Doran·Smash)',
      !!heart32 && heart32.candidate.en === 'Doran · Smash' && heart32.cands[0].name.ja === 'Doran' && heart32.cands[1].name.zh === 'Smash', null);
    check('v3.67.32 서버 heartChoiceVote 연동(themepick 212 · 2652 도란 · 2663 스매시 · 10분 캐시 · 0표 덮어쓰기 금지)',
      cfgSrc32.indexOf("https://www.myloveactor.com/api/v1/themepick/212/") > 0 &&
      /id: 2652/.test(cfgSrc32) && /id: 2663/.test(cfgSrc32) &&
      /const HEART_TTL = 10 \* 60 \* 1000/.test(cfgSrc32) &&
      /total <= 0 \|\| top <= 0\) return null/.test(cfgSrc32) &&
      /heartChoiceVote: await ensureHeartChoiceVote\(heartRaw\)/.test(cfgSrc32) &&
      /dk:heart-choice-vote/.test(cfgSrc32), null);
    check('v3.67.32 b.stage 마감 뒤 외부 호출은 최애돌셀럽만(ensureBstageVote 마감 뒤 중단 유지)',
      /Date\.now\(\) >= BSTAGE_END\) return stored/.test(cfgSrc32) &&
      /Date\.now\(\) < HEART_START \|\| Date\.now\(\) >= HEART_END\) return stored/.test(cfgSrc32), null);
    check('v3.67.32 앱: KST 자정 초기화 · 시작 전 숨김 · 서버 heartChoiceVote 병합 · 10개국어 문구',
      /Date\.now\(\) \+ 9 \* 3600 \* 1000/.test(appSrc32) && /function voteNotStarted\(v\)/.test(appSrc32) &&
      /!voteClosed\(v\) && !voteNotStarted\(v\)/.test(appSrc32) && /function heartVoteView\(v\)/.test(appSrc32) &&
      /LIVE\.config\.heartChoiceVote/.test(appSrc32) && /T\('vote\.ddayLeftDH'/.test(appSrc32) &&
      /T\('votePop\.heartNote'/.test(appSrc32) && /function voteHeartBannerHTML\(v\)/.test(appSrc32) &&
      /function heartPopItemHTML\(v\)/.test(appSrc32) && /is-daily/.test(appSrc32), null);
    check('v3.67.32 스타일: 후보 2줄(.vrank-duo) · 후보 색 --who · 매일 체크(.hbn-ck)',
      /\.vrank-duo\s*\{/.test(cssSrc32) && /\.vrank\.is-who \.vrank-p/.test(cssSrc32) && /\.hbn-ck\b/.test(cssSrc32), null);
    check('v3.67.36 버전 표기(3.67.48 · sw v182)', pkg32.version === '3.67.48' &&
      /const CACHE = 'dk-signal-v182'/.test(swSrc32) && /const VERSION = '3\.67\.48'/.test(cfgSrc32), pkg32.version);
  }

  /* --- v3.67.35 📱 FCM data-only + 안드로이드 알림 썸네일 · 홈 인게임 카드 v2 원복 --- */
  {
    const appSrc35 = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
    const cssSrc35 = fs.readFileSync(path.join(root, 'home.css'), 'utf8');
    const i18nSrc35 = fs.readFileSync(path.join(root, 'i18n.js'), 'utf8');
    const soloSrc35 = fs.readFileSync(path.join(root, 'api/solo.js'), 'utf8');
    const soloArchSrc35 = fs.readFileSync(path.join(root, 'api/_lib/soloArchive.js'), 'utf8');
    const dkNotifKt35 = fs.readFileSync(path.join(root, 'android/app/src/main/java/com/dksignal/app/DkNotifications.kt'), 'utf8');
    const gradle35 = fs.readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8');
    const pushLib35 = require('../api/_lib/push');
    const fcmMsg35 = pushLib35.buildFcmMessage('fcm_smoke_token_1234567890', {
      title: '솔로랭크 결과 · 도란', body: '도란 승리', url: './?tab=solo&player=doran',
      icon: './assets/champ/icon/Ahri.png', image: './assets/champ/splash/Ahri.jpg', tag: 'solo-doran-main-1', kind: 'solo'
    });
    check('v3.67.35 FCM data-only — notification 블록 없음 · HIGH · ttl 24시간 · icon/image 그대로',
      !('notification' in fcmMsg35) && !fcmMsg35.android.notification &&
      fcmMsg35.android.priority === 'HIGH' && fcmMsg35.android.ttl === '86400s' &&
      fcmMsg35.data.icon === './assets/champ/icon/Ahri.png' && fcmMsg35.data.image === './assets/champ/splash/Ahri.jpg', null);
    check('v3.67.35 안드로이드 알림 — setLargeIcon(icon) · BigPictureStyle(image) · bigLargeIcon(null) · APK 1.0.2(11)',
      /data\["icon"\]/.test(dkNotifKt35) && /setLargeIcon\(largeIcon\)/.test(dkNotifKt35) &&
      /BigPictureStyle\(\)/.test(dkNotifKt35) && /bigPicture\(imageBitmap\)/.test(dkNotifKt35) &&
      /bigLargeIcon\(null as Bitmap\?\)/.test(dkNotifKt35) &&
      /dkVersionName'\) \?: '1\.0\.2'/.test(gradle35) && /dkVersionCode'\) \?: '11'/.test(gradle35), null);
    check('v3.67.35 홈 인게임 카드 v2 원복 — igChampStatHTML·v2-check·champStats·성향 태그 롤업 없음',
      !/function igChampStatHTML/.test(appSrc35) && !/v2-check/.test(appSrc35) &&
      !/champStats/.test(soloSrc35) && !/champStats/.test(appSrc35) &&
      !/aspect-ratio: 3 \/ 4/.test(cssSrc35) && !/\.v2-tag/.test(cssSrc35) &&
      !/CHAMP_PREFIX/.test(soloArchSrc35), null);
    check('v3.67.35 성향 태그 문구(V36734) 제거',
      !/V36734/.test(i18nSrc35) && !/'ig\.tag\.soloKiller'/.test(i18nSrc35), null);
  }

  /* --- v3.67.36 📲 안드로이드 구버전 업데이트 안내 팝업 (#apkUpPop) --- */
  {
    const appSrc36 = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
    const cfgSrc36 = fs.readFileSync(path.join(root, 'api/config.js'), 'utf8');
    const htmlSrc36 = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const cssSrc36 = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
    const i18nSrc36 = fs.readFileSync(path.join(root, 'i18n.js'), 'utf8');
    const swSrc36 = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
    const pkg36 = require('../package.json');
    check('v3.67.36 api/config androidApp — latestVersion 1.0.2 · APK 다운로드 주소 공개',
      /const ANDROID_APP = \{\s*latestVersion: '1\.0\.2',\s*downloadUrl: 'https:\/\/github\.com\/schl410-hub\/dk-radar\/releases\/download\/apk-v1\.0\.2\/dk-signal\.apk'\s*\}/.test(cfgSrc36) &&
      /androidApp: ANDROID_APP/.test(cfgSrc36), null);
    check('v3.67.36 앱: DKAndroid.getAppVersion + UA DKSignalAndroid 폴백 · 숫자 배열 비교 · 미만일 때만',
      /DKAndroid\.getAppVersion\(\)/.test(appSrc36) && /DKSignalAndroid\\\/\(\[0-9\.\]\+\)/.test(appSrc36) &&
      /function apkupParseVer/.test(appSrc36) && /function apkupCmp/.test(appSrc36) &&
      /apkupCmp\(cur, latest\) >= 0\) return null/.test(appSrc36) &&
      /typeof window\.DKAndroid === 'undefined' \|\| !window\.DKAndroid/.test(appSrc36), null);
    check('v3.67.36 앱: 24시간 스누즈(dk.signal.apkup.hideUntil) · 외부 호스트 새 탭 링크 · 별도 모달 #apkUpPop',
      /dk\.signal\.apkup\.hideUntil/.test(appSrc36) && /APKUP_HIDE_MS = 24 \* 3600 \* 1000/.test(appSrc36) &&
      /setAttribute\('target', '_blank'\)/.test(appSrc36) && /setAttribute\('rel', 'noopener'\)/.test(appSrc36) &&
      /id="apkUpPop"/.test(htmlSrc36) && /entryChain\('apkup'/.test(appSrc36) && /#apkUpPop/.test(cssSrc36), null);
    check('v3.67.36 html: 시안 구성(버전 비교·알림 미리보기·바뀐 점 3줄·덮어쓰기 안내 2줄·나중에/업데이트 받기)',
      /id="apkUpNowVer"/.test(htmlSrc36) && /id="apkUpNewVer"/.test(htmlSrc36) && /class="apk-nv-card"/.test(htmlSrc36) &&
      /apkUpPvVer/.test(htmlSrc36) && /id="apkUpNote1"/.test(htmlSrc36) && /id="apkUpLater"/.test(htmlSrc36) && /id="apkUpGo"/.test(htmlSrc36) &&
      /href="https:\/\/github\.com\/schl410-hub\/dk-radar\/releases\/download\/apk-v1\.0\.2\/dk-signal\.apk" target="_blank" rel="noopener"/.test(htmlSrc36), null);
    const box36 = { window: {}, navigator: { language: 'ko-KR', languages: ['ko-KR'] },
      document: { documentElement: { setAttribute: function () {} }, title: '', querySelector: function () { return null; } }, console };
    vm.createContext(box36);
    vm.runInContext(i18nSrc36, box36, { filename: 'i18n.js' });
    const I18N36 = box36.window.I18N;
    const KEYS36 = ['apkup.badge', 'apkup.title', 'apkup.sub', 'apkup.now', 'apkup.new', 'apkup.newTag', 'apkup.verAria',
      'apkup.pvCap', 'apkup.pvNow', 'apkup.pvTitle', 'apkup.pvSub', 'apkup.pvTag', 'apkup.altChamp', 'apkup.altSplash',
      'apkup.f1t', 'apkup.f1s', 'apkup.f2t', 'apkup.f2s', 'apkup.f3t', 'apkup.f3s', 'apkup.note1', 'apkup.note2', 'apkup.later', 'apkup.go'];
    const miss36 = [];
    ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'].forEach(function (c) {
      const have = I18N36.keys(c);
      KEYS36.forEach(function (k) { if (have.indexOf(k) < 0) miss36.push(c + ':' + k); });
      I18N36.setLang(c, { silent: true });
      if (I18N36.t('apkup.sub', { ver: '1.0.2' }).indexOf('v1.0.2') < 0) miss36.push(c + ':sub-var');
      if (c !== 'ko' && /[\uAC00-\uD7A3]/.test(I18N36.t('apkup.title'))) miss36.push(c + ':ko-title');
    });
    I18N36.setLang('ko', { silent: true });
    check('v3.67.36 앱 업데이트 팝업 문구 24키 × 10개국어 + 최신 버전 치환', miss36.length === 0, miss36.slice(0, 10).join(','));
    check('v3.67.36 스타일: 화이트 테마 보정 · 700px 이하 압축', /html\[data-base="white"\] #apkUpPop \.apk-nv-card/.test(cssSrc36) &&
      /html\[data-base="white"\] #apkUpPop \.apk-nv-tx b/.test(cssSrc36) && /@media \(max-height: 700px\)[\s\S]*?#apkUpPop \.apk-ver/.test(cssSrc36), null);
    check('v3.67.36 버전 표기(3.67.48 · sw v182)', pkg36.version === '3.67.48' &&
      /const CACHE = 'dk-signal-v182'/.test(swSrc36) && /const VERSION = '3\.67\.48'/.test(cfgSrc36), pkg36.version);
  }

  /* --- v3.67.37 📱 안드로이드 웹 접속자용 앱 출시 안내 팝업 (#apkLaunchPop) --- */
  {
    const appSrc37 = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
    const cfgSrc37 = fs.readFileSync(path.join(root, 'api/config.js'), 'utf8');
    const htmlSrc37 = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const cssSrc37 = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
    const i18nSrc37 = fs.readFileSync(path.join(root, 'i18n.js'), 'utf8');
    const swSrc37 = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
    const pkg37 = require('../package.json');
    check('v3.67.37 html: 출시 안내 팝업 구성(ANDROID APP 배지·제목·알림 미리보기·장점 3줄·APK 직접 설치 안내·오늘 하루/닫기/앱 받기)',
      /id="apkLaunchPop"/.test(htmlSrc37) && /id="apkLaunchTitle"/.test(htmlSrc37) && /class="apk-nv-card"/.test(htmlSrc37) &&
      /id="apkLaunchVer"/.test(htmlSrc37) && /id="apkLaunchHide"/.test(htmlSrc37) && /id="apkLaunchClose"/.test(htmlSrc37) &&
      /id="apkLaunchGo"[^>]*href="\.\/dk-signal\.apk" download="dk-signal\.apk"/.test(htmlSrc37) && /apkl\.note1/.test(htmlSrc37), null);
    check('v3.67.37 앱: 안드로이드 웹만 노출(shouldShowAndroidApkBanner) · 24시간 스누즈/다시 봄 저장 키 · 진입 체인 마지막 순서',
      /shouldShowAndroidApkBanner\(\)/.test(appSrc37) && /dk\.signal\.apklaunch\.hideUntil/.test(appSrc37) &&
      /dk\.signal\.apklaunch\.seen/.test(appSrc37) && /APKLAUNCH_HIDE_MS = 24 \* 3600 \* 1000/.test(appSrc37) &&
      /entryChain\('apklaunch'/.test(appSrc37) && /queueApkLaunchPop/.test(appSrc37) &&
      /#apkLaunchHide/.test(appSrc37) && /#apkLaunchClose/.test(appSrc37) && /#apkLaunchVeil/.test(appSrc37) && /#apkLaunchX/.test(appSrc37), null);
    check('v3.67.37 앱: 마감 임박·주간·앱 업데이트 팝업과 동시 노출 차단(#apkLaunchPop busy 목록)',
      (appSrc37.match(/'#apkLaunchPop'/g) || []).length >= 4, null);
    const box37 = { window: {}, navigator: { language: 'ko-KR', languages: ['ko-KR'] },
      document: { documentElement: { setAttribute: function () {} }, title: '', querySelector: function () { return null; } }, console };
    vm.createContext(box37);
    vm.runInContext(i18nSrc37, box37, { filename: 'i18n.js' });
    const I18N37 = box37.window.I18N;
    const KEYS37 = ['apkl.badge', 'apkl.title', 'apkl.sub', 'apkl.pvCap', 'apkl.pvNow', 'apkl.pvTitle', 'apkl.pvSub', 'apkl.pvTag',
      'apkl.altChamp', 'apkl.altSplash', 'apkl.f1t', 'apkl.f1s', 'apkl.f2t', 'apkl.f2s', 'apkl.f3t', 'apkl.f3s',
      'apkl.note1', 'apkl.note2', 'apkl.hide', 'apkl.close', 'apkl.go'];
    const miss37 = [];
    ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'].forEach(function (c) {
      const have = I18N37.keys(c);
      KEYS37.forEach(function (k) { if (have.indexOf(k) < 0) miss37.push(c + ':' + k); });
      I18N37.setLang(c, { silent: true });
      if (I18N37.t('apkl.go', { ver: '1.0.2' }).indexOf('v1.0.2') < 0) miss37.push(c + ':go-var');
      if (I18N37.t('apkl.note1').indexOf('→') < 0) miss37.push(c + ':note1-steps');
      if (c !== 'ko' && /[\uAC00-\uD7A3]/.test(I18N37.t('apkl.title') + I18N37.t('apkl.note1') + I18N37.t('apkl.f1t'))) miss37.push(c + ':ko-title');
    });
    I18N37.setLang('ko', { silent: true });
    check('v3.67.37 앱 출시 팝업 문구 21키 × 10개국어 + 설치 3단계(→) 포함 + 버전 치환', miss37.length === 0, miss37.slice(0, 10).join(','));
    check('v3.67.37 스타일: 시안(#apkLaunchPop) · 화이트 테마 보정 · 700px 이하 압축',
      /#apkLaunchPop \.up-sheet/.test(cssSrc37) && /html\[data-base="white"\] #apkLaunchPop \.apk-nv-card/.test(cssSrc37) &&
      /@media \(max-height: 700px\)[\s\S]*?#apkLaunchPop \.up-note/.test(cssSrc37), null);
    check('v3.67.37 버전 표기(3.67.48 · sw v182)', pkg37.version === '3.67.48' &&
      /const CACHE = 'dk-signal-v182'/.test(swSrc37) && /const VERSION = '3\.67\.48'/.test(cfgSrc37), pkg37.version);
  }

  /* --- v3.67.38 🎮 게임 디벨롭(오늘의 시나리오·내 최고 기록 고스트·돌발 상황 토글) + 💬 팬 응원 3단 통합 --- */
  {
    const appSrc38 = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
    const htmlSrc38 = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const cssSrc38 = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
    const i18nSrc38 = fs.readFileSync(path.join(root, 'i18n.js'), 'utf8');
    const tkSrc38 = fs.readFileSync(path.join(root, 'games/ticketing.html'), 'utf8');
    const gdSrc38 = fs.readFileSync(path.join(root, 'games/goods.html'), 'utf8');
    const cfgSrc38 = fs.readFileSync(path.join(root, 'api/config.js'), 'utf8');
    const swSrc38 = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
    const pkg38 = require('../package.json');

    check('v3.67.38 html: 팬 응원 3단 알약(💬 응원·플리 | 📋 자유게시판 | 📖 메시지북) + 상단 필터 칩(전체|응원|질문|🎧 플리)',
      /class="fc-pills is-3" id="fcTabs"/.test(htmlSrc38) &&
      (htmlSrc38.match(/data-fc-view="(cheer|board|book)"/g) || []).length === 3 &&
      !/data-fc-view="playlist"/.test(htmlSrc38) &&
      /class="fc-chips" id="fcFilter"/.test(htmlSrc38) &&
      (htmlSrc38.indexOf('id="fcFilter"') > -1) && (htmlSrc38.indexOf('id="fcFilter"') < htmlSrc38.indexOf('id="fcWrite"')) &&
      ['data-fc-filter="all"', 'data-fc-filter="cheer"', 'data-fc-filter="q"', 'data-fc-filter="song"'].every(function (a) { return htmlSrc38.indexOf(a) > -1; }) &&
      /data-i18n="fc.tabCheerPl"/.test(htmlSrc38), null);
    check('v3.67.38 앱: FC_VIEWS 3칸(cheer·board·book) · 예전 playlist→응원·플리+🎧 플리 필터 · 필터 클릭 시 작성 모드 연동',
      /var FC_VIEWS = \['cheer', 'board', 'book'\];/.test(appSrc38) && /var FC_PANES = \['cheer', 'board', 'book'\];/.test(appSrc38) &&
      /if \(x === 'playlist'\) return 'cheer';/.test(appSrc38) && /if \(rawView === 'playlist'\)/.test(appSrc38) &&
      /FC\.kindFilter = 'song'/.test(appSrc38) && /var wantKind = f === 'song' \? 'song' : 'cheer';/.test(appSrc38) &&
      /if \(name === 'cheer'\) \{\s*fcSetView\('cheer'\);/.test(appSrc38) &&
      /sub === 'playlist' \|\| FC_VIEWS\.indexOf\(sub\) > -1/.test(appSrc38), null);
    check('v3.67.38 스타일: 3칸 알약(#fcTabs.fc-pills.is-3 · 긴 언어 폰트 보정) + 상단 필터 칩(.fc-chips 한 줄 4칸 · 10개국어)',
      /#fcTabs\.fc-pills\.is-3 \.fp/.test(cssSrc38) && /html\[lang="ja"\] #fcTabs\.fc-pills\.is-3 \.fp/.test(cssSrc38) &&
      /\.fc-chips \{ display: flex;/.test(cssSrc38) && /\.fc-chips \.ff \.ff-cap/.test(cssSrc38) &&
      /@media \(max-width: 380px\)[\s\S]*?#fcTabs\.fc-pills\.is-3 \.fp/.test(cssSrc38), null);
    const box38 = { window: {}, navigator: { language: 'ko-KR', languages: ['ko-KR'] },
      document: { documentElement: { setAttribute: function () {} }, title: '', querySelector: function () { return null; } }, console };
    vm.createContext(box38);
    vm.runInContext(i18nSrc38, box38, { filename: 'i18n.js' });
    const I18N38 = box38.window.I18N;
    const KEYS38 = ['fc.panelSub', 'fc.tabCheerPl', 'fc.fAll', 'fc.fCheer', 'fc.fQ', 'fc.fSong'];
    const miss38 = [];
    ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'].forEach(function (c) {
      const have = I18N38.keys(c);
      KEYS38.forEach(function (k) { if (have.indexOf(k) < 0) miss38.push(c + ':' + k); });
      I18N38.setLang(c, { silent: true });
      const sub = I18N38.t('fc.panelSub') + I18N38.t('fc.tabCheerPl');
      if (c !== 'ko' && /[\uAC00-\uD7A3]/.test(sub)) miss38.push(c + ':ko');
    });
    I18N38.setLang('ko', { silent: true });
    check('v3.67.38 팬 응원 3단 통합 10개국어 문구(탭·필터 칩 4종·부제) + tabCheerPl=응원·플리 / fSong=플리',
      miss38.length === 0 && I18N38.t('fc.tabCheerPl') === '응원·플리' && I18N38.t('fc.fSong') === '플리' && I18N38.t('fc.fCheer') === '응원' && I18N38.t('fc.fQ') === '질문', miss38.slice(0, 8).join(','));
    check('v3.67.38 티켓팅: 오늘의 시나리오(날짜 시드 SEED #MMDD-A · 서버 호출 0) · 3요소 UI(#devStack) · 진행 화면 축소 고스트',
      /var TK_SCN = \(function\(\)\{/.test(tkSrc38) && /devRng\('dk-tk-' \+ mmdd \+ '-A'\)/.test(tkSrc38) &&
      /var queueArr = \[3, 2, 4\];/.test(tkSrc38) && /var lagArr = \[100, 200, 300\];/.test(tkSrc38) &&
      /var captchaCount = r3 < 0\.68 \? 1 : 2;/.test(tkSrc38) && /goalSec = Math\.round\(\(9\.0 \+ r4 \* 3\.5\) \* 2\) \/ 2/.test(tkSrc38) &&
      /id="devMount"/.test(tkSrc38) && /devstack/.test(tkSrc38) && /dev-ghost is-mini/.test(tkSrc38) &&
      /\[data-dg\]/.test(tkSrc38) && /TK_I18N_V36738/.test(tkSrc38), null);
    check('v3.67.38 티켓팅: 시나리오 실제 연동(대기열 +queueSec·결제 지연 +lagMs·보안문자 2회면 추가 보안문자·오늘의 목표 배지)',
      /S\.qDurMs = queueDurationFor\(S\.clickDelay, m\) \+ TK_SCN\.queueSec \* 1000;/.test(tkSrc38) &&
      /S\.payDelay \+= TK_SCN\.lagMs;/.test(tkSrc38) &&
      /\(S\.capDone \|\| 0\) < TK_SCN\.captchaCount/.test(tkSrc38) && /S\.capNext = function\(\)\{ goOrder\(\); \};/.test(tkSrc38) &&
      /scn\.goalHitBadge/.test(tkSrc38) && /tk-goal-badge/.test(tkSrc38), null);
    check('v3.67.38 티켓팅: 돌발 상황 토글(ON일 때 실제 보안문자·이선좌 돌발 · OFF면 없음 · tk_surprise 저장)',
      /surprise: \(store\.get\('tk_surprise', true\) !== false\)/.test(tkSrc38) && /if\(!DEV\.surprise\) return;/.test(tkSrc38) &&
      /S\.capSurprise = true; S\.capNext = null;/.test(tkSrc38) && /S\.sprTakenDone = true;/.test(tkSrc38) &&
      /sprHit \? 0\.16 : 0/.test(tkSrc38) && /store\.set\('tk_surprise', DEV\.surprise\)/.test(tkSrc38), null);
    check('v3.67.38 굿즈: 오늘의 시나리오(날짜 시드 SEED #MMDD-B) · 고스트 · 돌발 토글 · 미션 배지',
      /const GS_SCN = \(function\(\)\{/.test(gdSrc38) && /gsRng\('dk-gd-' \+ mmdd \+ '-B'\)/.test(gdSrc38) &&
      /const cancelUnits = \[1, 3, 2\]\[Math\.floor\(r1 \* 3\)\];/.test(gdSrc38) && /const lagMs = \[100, 200, 300\]\[Math\.floor\(r2 \* 3\)\];/.test(gdSrc38) &&
      /const goalSec = Math\.round\(\(4\.0 \+ r6 \* 2\.5\) \* 10\) \/ 10;/.test(gdSrc38) &&
      /function gdMission\(r\)/.test(gdSrc38) && /function gdSurpriseTick\(now\)/.test(gdSrc38) && /function gdFireSurprise\(now\)/.test(gdSrc38) &&
      /const n = GS_SCN\.cancelUnits;/.test(gdSrc38) && /\+ GS_SCN\.lagMs;/.test(gdSrc38) && /gdCaptureBase\(\);/.test(gdSrc38) &&
      /const GS = \{/.test(gdSrc38) && /devstack/.test(gdSrc38), null);
    check('v3.67.38 굿즈: 10개국어 사전 GS 41키 × 10개국어 · 한글 잔존 0 · 플레이스홀더 일치',
      (function () {
        const m = gdSrc38.match(/const GS = (\{[\s\S]*?\n\});/);
        if (!m) return false;
        let G;
        try { G = vm.runInNewContext('(' + m[1] + ')', {}); } catch (e) { return false; }
        const ks = Object.keys(G);
        if (ks.length !== 41) return false;
        const ph = function (s) { return (String(s).match(/\{\w+\}/g) || []).sort().join(','); };
        return ks.every(function (k) {
          return Array.isArray(G[k]) && G[k].length === 10 &&
            G[k].every(function (v) { return String(v).trim().length > 0; }) &&
            G[k].slice(1).every(function (v) { return !/[\uAC00-\uD7A3]/.test(v) && ph(v) === ph(G[k][0]); });
        });
      })(), null);
    check('v3.67.38 티켓팅: 10개국어 사전 TK_I18N_V36738(42키) 한글 잔존 0 · 플레이스홀더 일치',
      (function () {
        const m = tkSrc38.match(/var TK_I18N_V36738 = \{([\s\S]*?)\n\};/);
        if (!m) return false;
        let D;
        try { D = vm.runInNewContext('({' + m[1] + '})', {}); } catch (e) { return false; }
        const ks = Object.keys(D);
        if (ks.length !== 42) return false;
        const ph = function (s) { return (String(s).match(/\{\w+\}/g) || []).sort().join(','); };
        return ks.every(function (k) {
          const row = D[k];
          return row && row.ko && ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'].every(function (l) {
            const v = row[l];
            return v && String(v).trim().length > 0 && (l === 'ko' || !/[\uAC00-\uD7A3]/.test(v)) && ph(v) === ph(row.ko);
          });
        });
      })(), null);
    check('v3.67.38 버전 표기(3.67.48 · sw v182)', pkg38.version === '3.67.48' &&
      /const CACHE = 'dk-signal-v182'/.test(swSrc38) && /const VERSION = '3\.67\.48'/.test(cfgSrc38), pkg38.version);
  }

  /* --- v3.67.39 ❄️ 칼바람 나락(ARAM) 리플레이 표시 + GET /api/solo?aram=1 + 색인 mode/kda --- */
  {
    const appSrc39 = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
    const htmlSrc39 = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const cssSrc39 = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
    const i18nSrc39 = fs.readFileSync(path.join(root, 'i18n.js'), 'utf8');
    const cfgSrc39 = fs.readFileSync(path.join(root, 'api/config.js'), 'utf8');
    const swSrc39 = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
    const pkg39 = require('../package.json');

    check('v3.67.39 html: 헤더 솔랭 · 칼바람 리플레이 · 모드 칩 줄(#rpModes)이 선수 칩 줄 위',
      /SOLO RANKED · ARAM · REPLAYS/.test(htmlSrc39) &&
      /id="rpTitle" data-i18n="video.replayTitle">솔랭 · 칼바람 리플레이</.test(htmlSrc39) &&
      /id="rpModes"/.test(htmlSrc39) && htmlSrc39.indexOf('id="rpModes"') < htmlSrc39.indexOf('id="rpFilters"') &&
      /class="rp-filters rp-modes"/.test(htmlSrc39), null);
    check('v3.67.39 앱: 모드 필터·배지(❄️ 칼바람/솔로랭크)·KDA 알약·줄바꿈 제목',
      /function replayModeOf\(x\)/.test(appSrc39) && /data-rp-mode=/.test(appSrc39) &&
      /function rpKdaHTML\(kda\)/.test(appSrc39) && /class="rp-mode is-aram"/.test(appSrc39) &&
      /video\.replayBadgeAram/.test(appSrc39) && /video\.replayModeAram/.test(appSrc39) &&
      /class="rp-item"[^\n]*data-mode=/.test(appSrc39), null);
    const i18nBox39 = { window: {}, navigator: { language: 'ko-KR', languages: ['ko-KR'] },
      document: { documentElement: { setAttribute: function () {} }, title: '', querySelector: function () { return null; } }, console };
    vm.createContext(i18nBox39);
    vm.runInContext(i18nSrc39, i18nBox39, { filename: 'i18n.js' });
    const I18N39 = i18nBox39.window.I18N;
    const KEYS39 = ['video.replayTitle', 'video.replaySub', 'video.replayEmpty', 'video.replayModesAria',
      'video.replayModeSolo', 'video.replayModeAram', 'video.replayBadgeAram', 'video.replayBadgeSolo'];
    const miss39 = [];
    ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'].forEach(function (c) {
      const have = I18N39.keys(c);
      KEYS39.forEach(function (k) { if (have.indexOf(k) < 0) miss39.push(c + ':' + k); });
      I18N39.setLang(c, { silent: true });
      KEYS39.forEach(function (k) {
        const v = String(I18N39.t(k) || '');
        if (!v || v === k) miss39.push(c + ':' + k + ':empty');
        else if (c !== 'ko' && /[\uAC00-\uD7A3]/.test(v)) miss39.push(c + ':' + k + ':hangul');
      });
      if (c === 'ko' && I18N39.t('video.replayTitle').indexOf('칼바람') < 0) miss39.push('ko:title-aram');
    });
    I18N39.setLang('ko', { silent: true });
    check('v3.67.39 문구 8키 × 10개국어 · 한국어 잔존 0 · 새 제목 반영', miss39.length === 0, miss39.slice(0, 10).join(','));
    check('v3.67.39 스타일: 모드 칩·얼음파랑 배지·KDA·줄바꿈 제목·화이트 테마 보정',
      /\.rp-modes \{/.test(cssSrc39) && /\.rp-chip\.is-aram/.test(cssSrc39) && /\.rp-thumb \.rp-mode\.is-aram/.test(cssSrc39) &&
      /\.rp-thumb \.rp-kda/.test(cssSrc39) && /\.rp-item \.rp-tt \{[^}]*word-break: keep-all/.test(cssSrc39) &&
      /html\[data-base="white"\] \.rp-thumb \.rp-mode\.is-aram/.test(cssSrc39), null);

    /* 리플레이 색인 mode/kda — 모드 없는 예전 항목은 solo 로 호환 */
    const PIN39 = '98cbd8bfd02876a7aabefc23e9cf760528b125688f06290512bef47d40c1fc45';
    const regAram = await call(solo, { method: 'POST', url: '/api/solo', headers: { 'x-admin-pin': PIN39 },
      body: { action: 'replay', matchId: 'KR_8599000001', videoId: 'ARAMvid0001', player: 'doran', champion: 'Azir',
        title: '[DK SIGNAL] 도란(Doran) 아지르 칼바람 2026.12.21', durationSec: 742, mode: 'aram', kda: '5/2/19' } });
    check('v3.67.39 색인 등록: mode aram + kda 저장',
      regAram.status === 200 && regAram.json && regAram.json.ok && regAram.json.entry.mode === 'aram' && regAram.json.entry.kda === '5/2/19',
      regAram.json && JSON.stringify(regAram.json.entry));
    const regLegacy = await call(solo, { method: 'POST', url: '/api/solo', headers: { 'x-admin-pin': PIN39 },
      body: { action: 'replay', matchId: 'KR_8599000002', videoId: 'SOLOvid0002', player: 'kanavi', champion: 'LeeSin',
        title: '[DK SIGNAL] 카나비(Kanavi) 리 신 솔랭 2026.12.20', durationSec: 900 } });
    check('v3.67.39 색인 등록: mode 없으면 solo · kda 빈 값',
      regLegacy.status === 200 && regLegacy.json && regLegacy.json.ok && regLegacy.json.entry.mode === 'solo' && regLegacy.json.entry.kda === '',
      regLegacy.json && JSON.stringify(regLegacy.json.entry));
    const regBadKda = await call(solo, { method: 'POST', url: '/api/solo', headers: { 'x-admin-pin': PIN39 },
      body: { action: 'replay', matchId: 'KR_8599000003', videoId: 'ARAMvid0003', player: 'showmaker', champion: 'Swain',
        mode: 'aram', kda: 'not-kda' } });
    check('v3.67.39 색인 등록: 잘못된 kda → 빈 값',
      regBadKda.status === 200 && regBadKda.json && regBadKda.json.entry.kda === '' && regBadKda.json.entry.mode === 'aram',
      regBadKda.json && JSON.stringify(regBadKda.json.entry));
    const idx39 = await call(solo, { url: '/api/solo?replays=1' });
    const aramIdx = (idx39.json.replays || {})['KR_8599000001'] || {};
    const soloIdx = (idx39.json.replays || {})['KR_8599000002'] || {};
    check('v3.67.39 색인 조회: 항목마다 mode·kda 포함', aramIdx.mode === 'aram' && aramIdx.kda === '5/2/19' && soloIdx.mode === 'solo' && soloIdx.kda === '',
      JSON.stringify({ a: aramIdx.mode, ak: aramIdx.kda, s: soloIdx.mode }));
    /* 예전 형식( mode·kda 필드 없음) 한 건을 직접 넣어 기본 solo 로 읽히는지 확인 */
    const rawOld = JSON.stringify({ m: 'KR_8599000004', v: 'OLDvid00004', p: 'smash', c: 'Ashe', t: '[DK SIGNAL] 스매쉬(Smash)', d: 600, y: 'unlisted', at: '2026-12-17T00:00:00.000Z' });
    await fetch('http://127.0.0.1:' + redis.port, { method: 'POST', headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' },
      body: JSON.stringify(['HSET', 'dk:replays', 'KR_8599000004', rawOld]) });
    const idxOld = await call(solo, { url: '/api/solo?replays=1' });
    const oldIdx = (idxOld.json.replays || {})['KR_8599000004'] || {};
    check('v3.67.39 예전 항목(mode 없음) → 기본 solo · kda 없음', oldIdx.mode === 'solo' && oldIdx.kda === '', JSON.stringify({ m: oldIdx.mode, k: oldIdx.kda }));

    check('v3.67.39 버전 표기(3.67.48 · sw v182)', pkg39.version === '3.67.48' &&
      /const CACHE = 'dk-signal-v182'/.test(swSrc39) && /const VERSION = '3\.67\.48'/.test(cfgSrc39), pkg39.version);
  }

  /* --- v3.67.40 🗳️ 최애돌셀럽 1위·2위와 표 차이 칩 + API heartChoiceVote.secondVotes --- */
  {
    const appSrc40 = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
    const cfgSrc40 = fs.readFileSync(path.join(root, 'api/config.js'), 'utf8');
    const cssSrc40 = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
    const i18nSrc40 = fs.readFileSync(path.join(root, 'i18n.js'), 'utf8');
    const swSrc40 = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
    const pkg40 = require('../package.json');

    check('v3.67.40 앱: heartGapInfo·heartGapHTML — 1위는 secondVotes · 그 외 topVotes, 이름·1위 표수 미노출',
      /function heartGapInfo\(c, view\)/.test(appSrc40) && /function heartGapHTML\(c, view\)/.test(appSrc40) &&
      /var second = Number\(view && view\.secondVotes\) \|\| 0/.test(appSrc40) &&
      /var top = Number\(view && view\.topVotes\) \|\| 0/.test(appSrc40) &&
      /vote\.gapBehind/.test(appSrc40) && /vote\.gapAhead/.test(appSrc40) && /vote\.gapTie/.test(appSrc40) &&
      /var second = Number\(srv\.secondVotes\)/.test(appSrc40) && /view\.secondVotes = Math\.round\(second\)/.test(appSrc40) &&
      !/topName/.test(appSrc40) && !/topName/.test(cfgSrc40), null);
    check('v3.67.40 앱: 후보 행을 .vrank-grp 로 감싸고 바로 아래 칩 .vgap 렌더',
      /<span class="vrank-grp is-who" style="--who:' \+ esc\(c\.color\) \+ '">/.test(appSrc40) &&
      /heartGapHTML\(c, view\) \+/.test(appSrc40), null);
    const i18nBox40 = { window: {}, navigator: { language: 'ko-KR', languages: ['ko-KR'] },
      document: { documentElement: { setAttribute: function () {} }, title: '', querySelector: function () { return null; } }, console };
    vm.createContext(i18nBox40);
    vm.runInContext(i18nSrc40, i18nBox40, { filename: 'i18n.js' });
    const I18N40 = i18nBox40.window.I18N;
    const KEYS40 = ['vote.gapBehind', 'vote.gapAhead', 'vote.gapTie'];
    const miss40 = [];
    ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'].forEach(function (c) {
      const have = I18N40.keys(c);
      KEYS40.forEach(function (k) { if (have.indexOf(k) < 0) miss40.push(c + ':' + k); });
      I18N40.setLang(c, { silent: true });
      KEYS40.forEach(function (k) {
        const v = String(I18N40.t(k) || '');
        if (!v || v === k) miss40.push(c + ':' + k + ':empty');
        else if (c !== 'ko' && /[\uAC00-\uD7A3]/.test(v)) miss40.push(c + ':' + k + ':hangul');
        else if (k !== 'vote.gapTie' && v.indexOf('{n}') < 0) miss40.push(c + ':' + k + ':no-n');
      });
      if (I18N40.t('vote.gapBehind', { n: '1,234' }).indexOf('{n}') > -1) miss40.push(c + ':n-not-replaced');
    });
    I18N40.setLang('ko', { silent: true });
    check('v3.67.40 문구 3키 × 10개국어 · {n} 치환 · 한국어 잔존 0', miss40.length === 0, miss40.slice(0, 10).join(','));
    check('v3.67.40 스타일: .vrank-grp 세로 배치 · .vgap 칩(--who) · 아이콘 8px · 화이트 테마 보정',
      /\.vrank-grp \{ display: flex; flex-direction: column;/.test(cssSrc40) &&
      /\.vgap \{[^}]*color: var\(--who, var\(--accent\)\)/.test(cssSrc40) &&
      /\.vgap \.vgap-ic \{[^}]*width: 8px; height: 8px/.test(cssSrc40) &&
      /html\[data-base="white"\] \.vgap/.test(cssSrc40), null);
    check('v3.67.40 서버 heartChoiceVote.secondVotes — 15명 내림차순 정렬 후 2위 · 공개 필드 포함 · 예전 캐시는 생략',
      /let second = 0;/.test(cfgSrc40) && /rows\.slice\(\)\.sort\(function \(a, b\) \{ return b\.votes - a\.votes; \}\)/.test(cfgSrc40) &&
      /second = sorted\[1\]\.votes;/.test(cfgSrc40) && /secondVotes: second/.test(cfgSrc40) &&
      /Number\.isFinite\(secondVotes\) && secondVotes >= 0 && secondVotes <= topVotes\) result\.secondVotes = Math\.round\(secondVotes\)/.test(cfgSrc40),
      null);
    check('v3.67.40 버전 표기(3.67.48 · sw v182)', pkg40.version === '3.67.48' &&
      /const CACHE = 'dk-signal-v182'/.test(swSrc40) && /const VERSION = '3\.67\.48'/.test(cfgSrc40), pkg40.version);
  }

  /* --- v3.67.41 🏷️ 푸시·알림함·화면의 '(부계정)' 등 역할 라벨 제거 (5인 전원 · 10개국어) --- */
  {
    const nt41 = require('../api/_lib/notiftext');
    const nl41 = require('../api/_lib/notiflog');
    const { PLAYERS: PL41 } = require('../api/_lib/players');
    const LANGS41 = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];
    const LABELS41 = /\((?:부계정|alt|サブ|小号|小號|acc phụ|secundaria|secundária|บัญชีรอง|akun alt)\)|부계정|본계정|본계/;
    const bad41 = [];
    PL41.forEach(function (p) {
      LANGS41.forEach(function (l) {
        const nm = nt41.playerName(l, p);
        const push = nt41.pushName(l, p, true);
        if (push !== nm || LABELS41.test(push)) bad41.push(l + ':' + p.key + ':push=' + push);
        const sr = nt41.soloResult(l, { player: p, isAlt: true, champId: 112, champ: 'Viktor', win: true, kda: '10/2/9', role: 'BOTTOM', dur: '24:12', riotId: p.riotId });
        if (LABELS41.test(sr.title) || sr.title.indexOf(nm) < 0 || sr.body.indexOf(p.riotId) < 0) bad41.push(l + ':' + p.key + ':solo=' + sr.title + ' | ' + sr.body);
        const ig = nt41.ingameStart(l, { player: p, isAlt: true, champId: 112, champ: 'Viktor', mode: 'solo', role: 'BOTTOM', riotId: p.riotId });
        if (LABELS41.test(ig.title) || ig.title.indexOf(nm) < 0 || ig.body.indexOf(p.riotId) < 0) bad41.push(l + ':' + p.key + ':ingame=' + ig.title + ' | ' + ig.body);
        const sb = nt41.soloBatch(l, { player: p, isAlt: true, n: 3, riotId: p.riotId });
        if (LABELS41.test(sb.title) || sb.title.indexOf(nm) < 0 || sb.body.indexOf(p.riotId) < 0) bad41.push(l + ':' + p.key + ':batch=' + sb.title + ' | ' + sb.body);
      });
    });
    check('v3.67.41 푸시 문구: 5인 × 10개국어 · 부계정도 라벨 없이 이름만 · 본문 끝 Riot ID 유지', bad41.length === 0, bad41.slice(0, 6).join(' / '));
    const ntSrc41 = fs.readFileSync(path.join(root, 'api/_lib/notiftext.js'), 'utf8');
    check('v3.67.41 notiftext: altName/altLabel 제거 · pushName 은 playerName 만 반환',
      typeof nt41.altLabel === 'undefined' && !/altName/.test(ntSrc41) &&
      /function pushName\(lang, player, isAlt\) \{\s*return playerName\(lang, player\);\s*\}/.test(ntSrc41), null);
    const appSrc41 = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
    const i18nSrc41 = fs.readFileSync(path.join(root, 'i18n.js'), 'utf8');
    check('v3.67.41 앱: acctRoleText(본계/부계 라벨) 제거 · acctTagHTML 은 Riot ID만',
      !/acctRoleText/.test(appSrc41) && !/acct\.(alt|main)/.test(appSrc41) && !/igNameAlt/.test(appSrc41) &&
      /function acctTagHTML\(a, cls\) \{\s*if \(!a \|\| !a\.riotId\) return '';/.test(appSrc41), null);
    check('v3.67.41 i18n: acct.main·acct.alt·nf.igNameAlt 키 제거(10개국어)',
      !/['"]acct\.(main|alt)['"]/.test(i18nSrc41) && !/['"]nf\.igNameAlt['"]/.test(i18nSrc41), null);
    const legacy41 = [
      ['🏁 스매쉬(부계정) · 빅토르 승리! (10/2/9)', '🏁 스매쉬 · 빅토르 승리! (10/2/9)'],
      ['🔴 쇼메이커(부계정) · 스웨인 · 솔로랭크 게임 시작!', '🔴 쇼메이커 · 스웨인 · 솔로랭크 게임 시작!'],
      ['🏁 Smash (alt) · Viktor won! (10/2/9)', '🏁 Smash · Viktor won! (10/2/9)'],
      ['🏁 スマッシュ（サブ）test', '🏁 スマッシュ（サブ）test'],
      ['🏁 スマッシュ(サブ) · ヴィクター 勝利！', '🏁 スマッシュ · ヴィクター 勝利！'],
      ['🏁 스매쉬 · 빅토르 승리! (10/2/9)', '🏁 스매쉬 · 빅토르 승리! (10/2/9)']
    ];
    const badLegacy41 = legacy41.filter(function (x) {
      return nl41.clean({ id: 'l', at: new Date().toISOString(), kind: 'solo', player: 'smash', title: x[0], acct: { role: 'alt', riotId: 'Smash#KR2' } }).title !== x[1];
    });
    check('v3.67.41 notiflog: 저장된 옛 제목의 역할 라벨만 제거 · 정상 제목은 그대로', badLegacy41.length === 0,
      badLegacy41.map(function (x) { return nl41.clean({ id: 'l', at: new Date().toISOString(), kind: 'solo', player: 'smash', title: x[0] }).title; }).join(' | '));
    check('v3.67.41 버전 표기(3.67.48 · sw v182)', require('../package.json').version === '3.67.48' &&
      /const CACHE = 'dk-signal-v182'/.test(fs.readFileSync(path.join(root, 'sw.js'), 'utf8')) &&
      /const VERSION = '3\.67\.48'/.test(fs.readFileSync(path.join(root, 'api/config.js'), 'utf8')), require('../package.json').version);
  }

  /* --- v3.67.42 📱 Android APK 1.0.2 — 알림 챔피언 아이콘 APK 내장 · 이미지 타임아웃/재시도 · WebView 흰 화면 복구 · sw v175 --- */
  {
    const appSrc42 = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
    const cfgSrc42 = fs.readFileSync(path.join(root, 'api/config.js'), 'utf8');
    const swSrc42 = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
    const pkg42 = require('../package.json');
    const htmlSrc42 = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const dkNotifKt42 = fs.readFileSync(path.join(root, 'android/app/src/main/java/com/dksignal/app/DkNotifications.kt'), 'utf8');
    const mainKt42 = fs.readFileSync(path.join(root, 'android/app/src/main/java/com/dksignal/app/MainActivity.kt'), 'utf8');
    const gradle42 = fs.readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8');
    const wf42 = fs.readFileSync(path.join(root, '.github/workflows/build-apk.yml'), 'utf8');

    check('v3.67.42 알림 이미지 — connectTimeout 5000 · readTimeout 6000 · 250ms 뒤 1회 재시도',
      /CONNECT_TIMEOUT_MS = 5000/.test(dkNotifKt42) && /READ_TIMEOUT_MS = 6000/.test(dkNotifKt42) &&
      /RETRY_DELAY_MS = 250L/.test(dkNotifKt42) && /private fun downloadBitmap\(url: String, maxPx: Int\)/.test(dkNotifKt42) &&
      /downloadBitmapOnce\(url, maxPx\)/.test(dkNotifKt42) && /Thread\.sleep\(RETRY_DELAY_MS\)/.test(dkNotifKt42) &&
      !/connectTimeout = 2000/.test(dkNotifKt42) && !/readTimeout = 2500/.test(dkNotifKt42), null);
    check('v3.67.42 알림 아이콘 — APK 내장 에셋(assets/champ/icon/) 먼저 · 없으면 네트워크 폴백',
      /private fun localChampIcon\(context: Context, raw: String, maxPx: Int\): Bitmap\?/.test(dkNotifKt42) &&
      /context\.assets\.open\("champ\/icon\/\$name"\)/.test(dkNotifKt42) &&
      /BitmapFactory\.decodeStream\(input\)/.test(dkNotifKt42) &&
      /val marker = "assets\/champ\/icon\/"/.test(dkNotifKt42) &&
      /localChampIcon\(context, iconRaw, LARGE_ICON_MAX_PX\)\s*\?: downloadBitmap\(resolveUrl\(iconRaw\), LARGE_ICON_MAX_PX\)/.test(dkNotifKt42), null);
    check('v3.67.42 build.gradle — assets/champ/icon 복사 태스크 · APK 에셋 등록 · 기본 버전 1.0.2(11) · 1.0.2→versionCode 11 고정',
      /tasks\.register\('copyChampIcons', Copy\)/.test(gradle42) &&
      /rootProject\.file\('\.\.\/assets\/champ\/icon'\)/.test(gradle42) &&
      /assets\.srcDirs \+= \[dkAssetGenDir\]/.test(gradle42) &&
      /dependsOn\(copyChampIcons\)/.test(gradle42) &&
      /dkVersionName'\) \?: '1\.0\.2'/.test(gradle42) && /dkVersionCode'\) \?: '11'/.test(gradle42) &&
      /dkFixedCodes = \['1\.0\.0': 6, '1\.0\.1': 10, '1\.0\.2': 11\]/.test(gradle42) &&
      /if \(dkFixedCodes\[versionNameProp\] != null\) versionCodeProp = dkFixedCodes\[versionNameProp\]/.test(gradle42), null);
    check('v3.67.42 워크플로 — apk-v* 태그 푸시로 릴리스 빌드(워크플로는 그대로, versionCode 는 build.gradle 이 11 로 고정)',
      /tags: \[ 'apk-v\*' \]/.test(wf42) && /refs\/tags\/apk-v\*/.test(wf42) &&
      /assembleRelease/.test(wf42) && /apk-v\*/.test(wf42), null);
    check('v3.67.42 MainActivity — onRenderProcessGone 복구 · 로딩 멈춤 워치독(reload 1회 → 다시 시도) · onReceivedHttpError 5xx',
      /override fun onRenderProcessGone\(view: WebView\?, detail: RenderProcessGoneDetail\?\): Boolean/.test(mainKt42) &&
      /view\?\.destroy\(\)/.test(mainKt42) && /recreate\(\)/.test(mainKt42) &&
      /const val PAGE_STALL_MS = 18000L/.test(mainKt42) && /private val stallWatchdog: Runnable = Runnable/.test(mainKt42) &&
      /webView\.reload\(\)/.test(mainKt42) && /beginLoadWatchdog\(\)/.test(mainKt42) && /clearLoadWatchdog\(\)/.test(mainKt42) &&
      /override fun onReceivedHttpError\(view: WebView\?, request: WebResourceRequest\?, errorResponse: WebResourceResponse\?\)/.test(mainKt42) &&
      /statusCode \?: 0\) >= 500/.test(mainKt42), null);
    check('v3.67.42 sw install — addAll 대신 8개씩 나눠 캐시(하나 실패해도 나머지 유지) · v175',
      /const CONCURRENCY = 8;/.test(swSrc42) && /cache\.add\(url\)\.catch\(\(\) => \{\}\)/.test(swSrc42) &&
      !/cache\.addAll\(ASSETS\)/.test(swSrc42) && /const CACHE = 'dk-signal-v175';/.test(swSrc42), null);
    check('v3.67.42 api/config androidApp — 1.0.2 · apk-v1.0.2 다운로드 주소 · index.html 폴백 1.0.2 · 앱 폴백 1.0.2',
      /latestVersion: '1\.0\.2'/.test(cfgSrc42) &&
      /releases\/download\/apk-v1\.0\.2\/dk-signal\.apk/.test(cfgSrc42) &&
      /var APKLAUNCH_VER_FALLBACK = '1\.0\.2'/.test(appSrc42) &&
      /id="apkUpGo" href="https:\/\/github\.com\/schl410-hub\/dk-radar\/releases\/download\/apk-v1\.0\.2\/dk-signal\.apk"/.test(htmlSrc42), null);
    /* v3.67.42 — ❄️ 칼바람 목록(aram=1) 확장 + 최근 칼바람 계정 우선 조회 */
    const soloSrc42 = fs.readFileSync(path.join(root, 'api/solo.js'), 'utf8');
    const checkSrc42 = fs.readFileSync(path.join(root, 'api/check.js'), 'utf8');
    check('v3.67.42 aram 예산 확대 — ARAM_MAX_IDS_CALLS 5 · ARAM_MAX_NEW 3 · ARAM_IDS_TTL_IDLE 600',
      /const ARAM_MAX_IDS_CALLS = 5;/.test(soloSrc42) && /const ARAM_MAX_NEW = 3;/.test(soloSrc42) &&
      /const ARAM_IDS_TTL_IDLE = 600;/.test(soloSrc42) && /const ARAM_CACHE_TTL = 120;/.test(soloSrc42), null);
    check('v3.67.42 aram 우선 정렬 — check.js 힌트(dk:aram:hint) · 지난 알림함을 MGET 1회로 읽어 우선순위 정렬',
      /const aramHint = require\('\.\/_lib\/aramhint'\)/.test(soloSrc42) &&
      /ARAM_HINT_KEY_PREFIX = 'dk:aram:hint:'/.test(soloSrc42) &&
      /ARAM_HINT_NOTE_KEY = 'dk:notif:recent'/.test(soloSrc42) && !/ARAM_HINT_SOLO_KEY/.test(soloSrc42) &&
      /aramHint\.collectAramHints\(/.test(soloSrc42) && /aramHint\.aramPriority\(row, aramHints\)/.test(soloSrc42) &&
      /if \(a\.priority !== b\.priority\) return b\.priority - a\.priority;/.test(soloSrc42) &&
      /ARAM_HINT_KEY_PREFIX = 'dk:aram:hint:'/.test(checkSrc42) &&
      /if \(modeKey === 'aram'\) \{[\s\S]{0,260}store\.setJSON\(ARAM_HINT_KEY_PREFIX \+ player\.riotId/.test(checkSrc42), null);
    const aramHint42 = require('../api/_lib/aramhint');
    const nowMs42 = Date.parse('2026-12-20T12:00:00+09:00');
    const H42 = aramHint42.collectAramHints({
      now: nowMs42,
      notifRecent: [
        { at: new Date(nowMs42 - 600000).toISOString(), kind: 'ingame', mode: 'aram', player: 'smash', title: '🔴 스매쉬 · 조이 · 칼바람 나락 게임 시작!', acct: { riotId: 'Smash#KR2' } },
        { at: new Date(nowMs42 - 3600000).toISOString(), kind: 'solo', mode: 'solo', player: 'doran', title: '🏁 도란 · 빅토르 승리!', acct: { riotId: '어리고싶다#KR1' } },
        { at: new Date(nowMs42 - 8 * 3600000).toISOString(), kind: 'ingame', mode: 'aram', player: 'kanavi', acct: { riotId: 'Black#294' } }
      ],
      soloCache: { players: [{ key: 'showmaker', matches: [{ mode: 'aram', queueId: 450, ts: nowMs42 - 120000, acct: { riotId: 'DK ShowMaker#KR1' } }] }] },
      hintKeys: [{ riotId: '죽각딜#KR02', hit: { player: 'delight', at: new Date(nowMs42 - 30000).toISOString() } }]
    });
    check('v3.67.42 aram 힌트 수집 — 최근 6시간 칼바람만(알림함·솔랭 캐시·check 힌트) · 일반 솔랭·오래된 기록 제외',
      H42.byRiotId['Smash#KR2'] === true && H42.byRiotId['DK ShowMaker#KR1'] === true && H42.byRiotId['죽각딜#KR02'] === true &&
      !H42.byRiotId['어리고싶다#KR1'] && !H42.byRiotId['Black#294'], JSON.stringify(H42));
    const P42 = function (rid, player, hit) { return aramHint42.aramPriority({ account: { riotId: rid }, playerKey: player, hit: hit }, H42); };
    check('v3.67.42 aram 우선순위 — 힌트 계정 100 · 최근 칼바람 ID 보유 20 · 일반 0 · 최신 gameId 비교',
      P42('Smash#KR2', 'smash', null) === 100 && P42('어리고싶다#KR1', 'doran', { ids: ['KR_100'], has: true }) === 20 &&
      P42('Smash#KR2', 'smash', { ids: ['KR_200'], has: true }) === 120 && P42('vinaka#KR1', 'kanavi', null) === 0 &&
      aramHint42.newestGameNum({ ids: ['KR_100', 'KR_900', 'KR_500'] }) === 900, null);
    check('v3.67.42 버전 표기(3.67.48 · sw v182)', pkg42.version === '3.67.48' &&
      /const CACHE = 'dk-signal-v182'/.test(swSrc42) && /const VERSION = '3\.67\.48'/.test(cfgSrc42), pkg42.version);
  }

  /* --- v3.67.46 🎁 쇼메이커 9주년 서포트 기간 연장 (메시지북 ~12.22 · 팬아트·사진 ~12.28) --- */
  {
    const dataSrc46 = fs.readFileSync(path.join(root, 'data.js'), 'utf8');
    const appSrc46 = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
    const i18nSrc46 = fs.readFileSync(path.join(root, 'i18n.js'), 'utf8');
    const iSm46 = dataSrc46.indexOf("id: 'showmaker-9th'");
    const iSm2nd46 = dataSrc46.indexOf("id: 'smash-2nd'");
    const sup46 = dataSrc46.slice(iSm46, iSm2nd46);
    check('v3.67.46 쇼메이커 9주년 SUPPORTS — 메시지북 ~2026-12-22 · 팬아트·사진 ~2026-12-28(smk23zip@gmail.com) · 모금·드랍 유지',
      /messagebook:\s*\{\s*start:\s*'2026-11-29',\s*end:\s*'2026-12-22'\s*\}/.test(sup46) &&
      /fanart:\s*\{\s*end:\s*'2026-12-28',\s*email:\s*'smk23zip@gmail\.com'\s*\}/.test(sup46) &&
      /fund:\s*\{\s*start:\s*'2026-11-29',\s*end:\s*'2026-12-28'\s*\}/.test(sup46) &&
      /deliver:\s*\{\s*date:\s*'2027-01-19'/.test(sup46) && sup46.indexOf("'2026-12-21'") < 0, sup46.match(/messagebook:[^\n]*|fanart:[^\n]*/g));
    check('v3.67.46 서버 DEBUT_UNTIL — 쇼메이커 2026-12-22 동기화 · annivInfo 12.22 열림 / 12.23 닫힘',
      cheerLib.DEBUT_UNTIL && cheerLib.DEBUT_UNTIL.showmaker === '2026-12-22' && cheerLib.DEBUT_UNTIL.smash === '2026-12-31' &&
      cheerLib.annivInfo('showmaker', 'debut', '2026-12-22').open === true && cheerLib.annivInfo('showmaker', 'debut', '2026-12-23').open === false,
      JSON.stringify({ until: cheerLib.DEBUT_UNTIL, d22: cheerLib.annivInfo('showmaker', 'debut', '2026-12-22'), d23: cheerLib.annivInfo('showmaker', 'debut', '2026-12-23') }));
    check('v3.67.46 앱 — 팬아트·사진 줄(s.fanart.end)과 안내(fanartNote·msgNote) 렌더',
      /var fanart = \(s\.fanart && s\.fanart\.end\)/.test(appSrc46) &&
      /T\('sup\.fanart'\)/.test(appSrc46) && /T\('sup\.fanartNote', \{ date: supMd\(s\.fanart\.end\), email: s\.fanart\.email \|\| a\.email \}\)/.test(appSrc46) &&
      /T\('sup\.msgNote'\)/.test(appSrc46), null);
    const i18nCount46 = function (k) { return (i18nSrc46.match(new RegExp("'" + k.replace('.', '\\.') + "'", 'g')) || []).length; };
    check('v3.67.46 i18n — sup.fanart·sup.fanartNote·sup.msgNote 10개국어',
      i18nCount46('sup.fanart') === 10 && i18nCount46('sup.fanartNote') === 10 && i18nCount46('sup.msgNote') === 10,
      [i18nCount46('sup.fanart'), i18nCount46('sup.fanartNote'), i18nCount46('sup.msgNote')]);
    check('v3.67.46 버전 표기(3.67.48 · sw v182)', require('../package.json').version === '3.67.48' &&
      /const CACHE = 'dk-signal-v182'/.test(fs.readFileSync(path.join(root, 'sw.js'), 'utf8')) &&
      /const VERSION = '3\.67\.48'/.test(fs.readFileSync(path.join(root, 'api/config.js'), 'utf8')), require('../package.json').version);
  }

  /* --- v3.67.48 🌐 자동 번역 오역 긴급 수정('Fighting Doran' → '도란과 싸우기') · 메시지북 01 번역 --- */
  {
    const cheerSrc47 = fs.readFileSync(path.join(root, 'api/_lib/cheer.js'), 'utf8');
    const appSrc47 = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
    const idx47 = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    check('v3.67.48 번역 캐시 버전 갱신(서버 v36747 · 기기 v2 · CDN v2)',
      /update\('v36747b?\|'/.test(cheerSrc47) && /TRC_KEY = 'dk\.signal\.tr\.cache\.v2'/.test(appSrc47) &&
      /var TRV = '2b?'/.test(appSrc47) && /function trApiUrl\(src, to, from\)/.test(appSrc47), null);
    check('v3.67.48 짧은 라틴 글 감지(서버·앱 같은 규칙) — 낱말 2개 이상 라틴 문장 → en',
      /if \(bestScore >= 1 && bestScore > second\) return best;/.test(cheerSrc47) &&
      /if \(words.length >= 2\) return 'en';/.test(cheerSrc47) &&
      /if \(bestScore >= 1 && bestScore > second\) return best;/.test(appSrc47) &&
      /if \(words.length >= 2\) return 'en';/.test(appSrc47), null);
    check('v3.67.48 용어집 — Fighting→Hwaiting · 入圍賽→Play-In · 월즈/Worlds · 란며들다 풀어쓰기 · 팬덤 용어',
      /\[\/\\bfightin'\?g\*\(\?!\[a-z\]\)\/gi, 'Hwaiting'\]/.test(cheerSrc47) &&
      /\[\/入圍賽\|入围赛\/g, 'Play-In'\]/.test(cheerSrc47) &&
      /\[\/롤드컵\|월즈\/g, 'Worlds'\]/.test(cheerSrc47) && /\[\/란며들었\/g/.test(cheerSrc47) &&
      /\[\/직관\/g, '현장 관람'\]/.test(cheerSrc47), null);
    check('v3.67.48 후처리 — 직역 되돌리기·선수 이름 복원·화이팅 정리\n', 
      /KO_FIGHT_MIS/.test(cheerSrc47) && /KO_NAME_FIGHT/.test(cheerSrc47) && /KO_NAME_CHEER/.test(cheerSrc47) &&
      /KO_CHEER_NAME/.test(cheerSrc47) && /KO_NAMES\.forEach/.test(cheerSrc47) && /오프라인\/g, '현장'/.test(cheerSrc47), null);
    check('v3.67.48 translate — 본문 언어를 태그보다 먼저 믿고(en 태그 무시) autodetect 쌍 사용',
      /const detected = guessLang\(src\);/.test(cheerSrc47) && /const eff = \(detected && detected !== source\) \? detected : source;/.test(cheerSrc47) &&
      /const mmFrom = eff === 'auto' \? 'autodetect' : MYMEMORY_LANG\[eff\];/.test(cheerSrc47), null);
    /* 실제 함수 호출 — 가짜 번역 응답으로 'Fighting Doran' → '도란 화이팅!' */
    const realFetch47 = global.fetch;
    let pair47 = '';
    global.fetch = async function (url) {
      const u = String(url);
      if (u.indexOf('api.mymemory.translated.net') > -1) {
        const p = new URL(u).searchParams;
        pair47 = p.get('langpair') || '';
        const q = p.get('q') || '';
        if (q === 'Hwaiting Doran' && pair47 === 'en|ko') {
          return new Response(JSON.stringify({ responseData: { translatedText: '도란 님, 화이팅!' }, responseStatus: 200, quotaFinished: false }), { status: 200 });
        }
      }
      return new Response('{}', { status: 429 });
    };
    const tr47 = await cheerLib.translate('Fighting Doran', 'ko', 'tw', 3000);
    global.fetch = realFetch47;
    check("v3.67.48 'Fighting Doran'(繁中 태그) → '도란 화이팅!' · en|ko 로 번역",
      tr47.ok && tr47.text === '도란 화이팅!' && pair47 === 'en|ko', JSON.stringify({ text: tr47.text, pair: pair47 }));
    check('v3.67.48 메시지북 01 입덕 계기 자동번역 연결(🌐 버튼·번역 박스·본문 글자 언어 감지)',
      /function bkStoryFetchTr\(/.test(appSrc47) && /function bkStoryToggleTr\(/.test(appSrc47) &&
      /data-bk-story-tr=/.test(appSrc47) && /function bkStoryTrNeeded\(/.test(appSrc47) &&
      /var actual = fcLangGuess\(it\.text\) \|\| it\.lang/.test(appSrc47) &&
      /bk-story-tr-btn/.test(fs.readFileSync(path.join(root, 'styles.css'), 'utf8')), null);
    check('v3.67.48 메시지북 03 첫인상 🌐 버튼 · 04 맛집 지도 한 줄 평 번역',
      /function bkFiToggleTr\(/.test(appSrc47) && /data-fi-tr=/.test(appSrc47) &&
      /function mpFetchTr\(/.test(appSrc47) && /data-mp-tr=/.test(appSrc47), null);
    check('v3.67.48 번역 요청은 모두 trApiUrl(본문 실제 언어 from · v=2)',
      (appSrc47.match(/trApiUrl\(/g) || []).length >= 7 &&
      /fcFetch\(trApiUrl\(src, to, fcLangGuess\(src\) \|\| it\.lang \|\| ''\)\)/.test(appSrc47) &&
      /fcFetch\(trApiUrl\(src, to, fcLangGuess\(src\) \|\| c\.lang \|\| ''\)\)/.test(appSrc47), String((appSrc47.match(/trApiUrl\(/g) || []).length));
    const i18nSrc47 = fs.readFileSync(path.join(root, 'i18n.js'), 'utf8');
    const i18nCount47 = function (k) { return (i18nSrc47.match(new RegExp('["\']' + k.replace('.', '\\.') + '["\']\\s*:', 'g')) || []).length; };
    check('v3.67.48 메시지북 번역 문구는 기존 10개국어 키 재사용(fc.trShow·fc.trHide·fc.trLabel·fc.trAuto·fc.trLoading·fc.trFail)',
      i18nCount47('fc.trShow') >= 10 && i18nCount47('fc.trHide') >= 10 && i18nCount47('fc.trLabel') >= 10 &&
      i18nCount47('fc.trAuto') >= 10 && i18nCount47('fc.trLoading') >= 10 && i18nCount47('fc.trFail') >= 10,
      [i18nCount47('fc.trShow'), i18nCount47('fc.trLabel'), i18nCount47('fc.trFail')].join(','));
    check('v3.67.48 버전 표기(3.67.48 · sw v182)', require('../package.json').version === '3.67.48' &&
      /const CACHE = 'dk-signal-v182'/.test(fs.readFileSync(path.join(root, 'sw.js'), 'utf8')) &&
      /const VERSION = '3\.67\.48'/.test(fs.readFileSync(path.join(root, 'api/config.js'), 'utf8')), require('../package.json').version);
  }

  /* IP 보조 속도 제한 — 한 시간에 너무 많이 누르면 잠깐 멈춤 (맨 마지막에) */
  let rateHit = null;
  for (let i = 0; i < cheerLib.REACT_IP_MAX + 4; i++) {
    const r = await cheerLib.react({ player: 'delight', kind: 'miss', deviceHash: 'rate-dev-' + i });
    if (r.error === 'rate') { rateHit = r; break; }
  }
  check('react IP speed limit kicks in', !!rateHit && rateHit.status === 429 && rateHit.retry > 0, JSON.stringify(rateHit));

  redis.srv.close();
  riotSrv.srv.close();
  streamSrv.srv.close();

  console.log('\n== api smoke ==');
  console.log((pass) + ' passed, ' + failCount + ' failed');
  if (failCount) {
    console.log('failed: ' + failures.join(' | '));
    process.exit(1);
  }
}

main().catch(function (e) {
  console.error(e);
  process.exit(1);
});
