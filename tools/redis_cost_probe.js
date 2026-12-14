/* Upstash Redis 비용 계측 — 엔드포인트 1회 호출이 만드는 '명령 수'와 '대역폭(bytes)'을 잽니다.
 *
 *   node tools/redis_cost_probe.js            표로 출력
 *   node tools/redis_cost_probe.js --json     JSON 으로 출력(회귀 비교용)
 *
 *  · 가짜 Upstash REST 서버(localhost)를 띄우고, api/_lib/store.js 가 실제로 보내는 명령을 그대로 받습니다.
 *  · 대역폭 = 요청 본문(명령 배열 JSON) + 응답 본문(결과 JSON) 바이트 합 = Upstash 가 세는 방향.
 *  · 구독자 810명(dk:subs ≈ 0.6MB)·솔랭 캐시(dk:cache:solo ≈ 30KB) 등은 실제 프로덕션 응답에서 잰 크기로 채웁니다.
 *  · 외부 API(Riot·LoL Esports·SOOP/CHZZK·YouTube)는 부르지 않습니다 — 캐시가 찬 상태(평상시 경로)만 잽니다.
 *
 * 이 스크립트는 수정 전/후 같은 조건에서 돌려 '명령 몇 %·바이트 몇 %' 줄었는지 비교하는 데 씁니다.
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');

const root = path.resolve(__dirname, '..');
const FX = path.join(__dirname, 'probe-fixtures');

/* ─────────────── 가짜 Upstash REST (명령·바이트 계측) ─────────────── */
const kv = new Map();          /* key → { value: string, exp: number } */
const zsets = new Map();       /* key → Map(member → score) */
const cost = { in: 0, out: 0, cmds: [] };

function nowMs() { return Date.now(); }

function live(key) {
  const hit = kv.get(key);
  if (!hit) return null;
  if (hit.exp && hit.exp < nowMs()) { kv.delete(key); return null; }
  return hit;
}

function zget(key) {
  if (!zsets.has(key)) zsets.set(key, new Map());
  return zsets.get(key);
}

function runCmd(args) {
  const op = String(args[0] || '').toUpperCase();
  const key = args[1];
  if (op === 'GET') { const h = live(key); return h ? h.value : null; }
  if (op === 'MGET') return args.slice(1).map(function (k) { const h = live(k); return h ? h.value : null; });
  if (op === 'SET') {
    const exIdx = args.findIndex(function (a, i) { return i > 2 && String(a).toUpperCase() === 'EX'; });
    const nx = args.some(function (a, i) { return i > 2 && String(a).toUpperCase() === 'NX'; });
    const cur = live(key);
    if (nx && cur) return null;
    const exp = exIdx > -1 ? nowMs() + Number(args[exIdx + 1]) * 1000 : 0;
    kv.set(key, { value: String(args[2] == null ? '' : args[2]), exp: exp });
    return 'OK';
  }
  if (op === 'DEL') {
    const had = kv.delete(key) ? 1 : 0;
    zsets.delete(key);
    return had;
  }
  if (op === 'EXPIRE') {
    const h = live(key);
    if (h) h.exp = nowMs() + Number(args[2]) * 1000;
    return h ? 1 : 0;
  }
  if (op === 'INCR') {
    const h = live(key);
    const n = Number(h ? h.value : 0) + 1;
    kv.set(key, { value: String(n), exp: h ? h.exp : 0 });
    return n;
  }
  if (op === 'DECR') {
    const h = live(key);
    const n = Number(h ? h.value : 0) - 1;
    kv.set(key, { value: String(n), exp: h ? h.exp : 0 });
    return n;
  }
  if (op === 'HGETALL') {
    const h = live(key);
    if (!h) return [];
    const obj = safeObj(h.value);
    const flat = [];
    Object.keys(obj).forEach(function (k) { flat.push(k, String(obj[k])); });
    return flat;
  }
  if (op === 'HGET') {
    const h = live(key);
    if (!h) return null;
    const obj = safeObj(h.value);
    return obj[args[2]] == null ? null : String(obj[args[2]]);
  }
  if (op === 'HMGET') {
    const h = live(key);
    const obj = h ? safeObj(h.value) : {};
    return args.slice(2).map(function (f) { return obj[f] == null ? null : String(obj[f]); });
  }
  if (op === 'HSET' || op === 'HSETNX') {
    const h = live(key);
    const obj = h ? safeObj(h.value) : {};
    if (op === 'HSETNX' && Object.prototype.hasOwnProperty.call(obj, args[2])) return 0;
    const fresh = !Object.prototype.hasOwnProperty.call(obj, args[2]);
    obj[args[2]] = String(args[3]);
    kv.set(key, { value: JSON.stringify(obj), exp: h ? h.exp : 0 });
    return fresh ? 1 : 0;
  }
  if (op === 'HINCRBY') {
    const h = live(key);
    const obj = h ? safeObj(h.value) : {};
    obj[args[2]] = (Number(obj[args[2]]) || 0) + Number(args[3] || 0);
    kv.set(key, { value: JSON.stringify(obj), exp: h ? h.exp : 0 });
    return obj[args[2]];
  }
  if (op === 'HDEL') {
    const h = live(key);
    if (!h) return 0;
    const obj = safeObj(h.value);
    const had = Object.prototype.hasOwnProperty.call(obj, args[2]) ? 1 : 0;
    delete obj[args[2]];
    kv.set(key, { value: JSON.stringify(obj), exp: h.exp });
    return had;
  }
  if (op === 'HLEN') { const h = live(key); return h ? Object.keys(safeObj(h.value)).length : 0; }
  if (op === 'ZADD') { zget(key).set(String(args[3]), Number(args[2]) || 0); return 1; }
  if (op === 'ZINCRBY') { const z = zget(key); const v = (z.get(String(args[3])) || 0) + Number(args[2] || 0); z.set(String(args[3]), v); return v; }
  if (op === 'ZREM') { const had = zget(key).delete(String(args[2])) ? 1 : 0; return had; }
  if (op === 'ZREVRANGE' || op === 'ZRANGE') {
    const z = zget(key);
    const rows = Array.from(z.entries()).map(function (e) { return { m: e[0], s: e[1] }; });
    rows.sort(op === 'ZREVRANGE'
      ? function (a, b) { return b.s - a.s; }
      : function (a, b) { return a.s - b.s; });
    const start = Number(args[2]) || 0;
    const stop = args[3] === undefined ? -1 : Number(args[3]);
    const from = start < 0 ? Math.max(0, rows.length + start) : start;
    const to = stop < 0 ? rows.length + stop : stop;
    const part = rows.slice(from, to + 1);
    const withScores = String(args[4] || '').toUpperCase() === 'WITHSCORES';
    const out = [];
    part.forEach(function (r) { out.push(r.m); if (withScores) out.push(String(r.s)); });
    return out;
  }
  if (op === 'KEYS') return Array.from(kv.keys());
  throw new Error('probe: unsupported ' + op);
}

function safeObj(raw) {
  try { const o = JSON.parse(raw || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; }
}

function startRedis() {
  return new Promise(function (resolve) {
    const srv = http.createServer(function (req, res) {
      let body = '';
      req.on('data', function (c) { body += c; });
      req.on('end', function () {
        let args = [];
        try { args = JSON.parse(body); } catch (e) { args = []; }
        let result = null;
        let error = null;
        try { result = runCmd(Array.isArray(args) ? args : []); } catch (e) { error = String(e.message || e); }
        const out = error ? JSON.stringify({ error: error }) : JSON.stringify({ result: result });
        const op = String(args[0] || '').toUpperCase();
        const bodyBytes = Buffer.byteLength(body, 'utf8');
        const outBytes = Buffer.byteLength(out, 'utf8');
        cost.in += bodyBytes;
        cost.out += outBytes;
        cost.sent = (cost.sent || 0) + 1;
        if (op === 'MGET' && Array.isArray(result)) {
          /* MGET 은 결과를 키별로 나눠 셉니다(어떤 키가 큰지 보려고). */
          cost.cmds.push({ op: 'MGET', key: '(요쳫·를자)', bytes: bodyBytes + 40 });
          args.slice(1).forEach(function (k, i) {
            const v = result[i];
            const b = v == null ? 8 : Buffer.byteLength(JSON.stringify(v), 'utf8') + 8;
            cost.cmds.push({ op: 'MGET', key: String(k), bytes: b });
          });
        } else {
          cost.cmds.push({ op: op, key: String(args[1] == null ? '' : args[1]), bytes: bodyBytes + outBytes });
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(out);
      });
    });
    srv.listen(0, '127.0.0.1', function () { resolve({ srv: srv, url: 'http://127.0.0.1:' + srv.address().port }); });
  });
}

/* ─────────────── 현실적인 시드 데이터 ─────────────── */
function pad(n) { return (n < 10 ? '0' : '') + n; }

function b64(len, seed) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let s = '';
  let x = seed || 7;
  for (let i = 0; i < len; i++) { x = (x * 1103515245 + 12345) & 0x7fffffff; s += chars[x % chars.length]; }
  return s;
}

/* 실제 구독 행 모양(push.normSubscription 모양)으로 810대를 만듭니다. */
function makeSubs(n) {
  const { subId } = require(path.join(root, 'api/_lib/push.js'));
  const keys = ['doran', 'kanavi', 'showmaker', 'smash', 'delight'];
  const langs = ['ko', 'ko', 'ka'];
  const list = [];
  for (let i = 0; i < (n || 810); i++) {
    const solo = keys.filter(function (_, j) { return (i + j) % 3 !== 0; });
    const endpoint = 'https://fcm.googleapis.com/fcm/send/' + b64(140, 200 + i);
    list.push({
      id: subId(endpoint),
      endpoint: endpoint,
      keys: { p256dh: b64(87, 300 + i), auth: b64(22, 400 + i) },
      /* api/subscribe.js cleanPrefs() 가 저장하는 키 순서 그대로 */
      prefs: {
        solo: solo,
        official: i % 11 !== 0,
        live: true,
        notice: i % 17 !== 0,
        spoilerBlock: i % 5 === 0,
        show: solo
      },
      lang: langs[i % 3],
      ua: 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36',
      createdAt: '2026-11-2' + (i % 9) + 'T0' + (i % 9) + ':10:00.000Z',
      updatedAt: '2026-12-1' + (i % 4) + 'T1' + (i % 9) + ':22:00.000Z'
    });
  }
  return list;
}

/* 프로덕션에서 실제로 받은 응답을 캐시 값으로 재사용합니다(크기·모양이 실제와 같음). */
function fx(name, fallback) {
  try { return JSON.parse(fs.readFileSync(path.join(FX, name), 'utf8')); } catch (e) { return fallback; }
}

function seed() {
  const subs = makeSubs(810);
  kv.set('dk:subs', { value: JSON.stringify(subs), exp: 0 });
  /* dk:subs:meta (v3.67.4 요약 — 공개 집계 포함) */
  const meta = {
    total: subs.length, official: 0, solo: 0, live: 0, notice: 0, at: new Date().toISOString(),
    byPlayer: {}, byLang: { ko: 0, en: 0, ja: 0, zh: 0, tw: 0, vi: 0, es: 0, pt: 0, th: 0, id: 0, unknown: 0 }
  };
  subs.forEach(function (s) {
    const p = s.prefs || {};
    if (p.official !== false) meta.official++;
    if (Array.isArray(p.solo)) meta.solo += p.solo.length;
    if (p.live !== false) meta.live++;
    if (p.notice !== false) meta.notice++;
    (p.solo || []).forEach(function (k) { meta.byPlayer[k] = meta.byPlayer[k] || { solo: 0, ingame: 0 }; meta.byPlayer[k].solo++; });
    const l = meta.byLang[s.lang] === undefined ? 'unknown' : s.lang;
    meta.byLang[l]++;
  });
  kv.set('dk:subs:meta', { value: JSON.stringify(meta), exp: 0 });

  /* 솔랭 캐시 — 프로덕션 응답 그대로(45초 캐시가 차 있는 평상시) */
  const soloCache = fx('prod-solo.json', { ok: true, players: [] });
  delete soloCache.servedFrom;
  soloCache.serverTime = new Date().toISOString();
  kv.set('dk:cache:solo', { value: JSON.stringify(soloCache), exp: nowMs() + 45000 });
  kv.set('dk:cache:solo.detail', { value: '{}', exp: nowMs() + 45000 });

  const liveCache = fx('prod-live.json', { ok: true, players: {} });
  delete liveCache.servedFrom;
  liveCache.at = new Date().toISOString();
  kv.set('dk:cache:live', { value: JSON.stringify(liveCache), exp: nowMs() + 90000 });

  const official = fx('prod-official.json', { ok: true, upcoming: [], recent: [] });
  delete official.servedFrom;
  official.fetchedAt = new Date().toISOString();
  kv.set('dk:cache:official:ko', { value: JSON.stringify(official), exp: nowMs() + 90000 });

  const notices = fx('prod-notices.json', { ok: true, notices: [] });
  const stateNotices = { players: {}, checkedAt: new Date().toISOString() };
  (notices.notices || []).forEach(function (n) {
    stateNotices.players[n.player] = {
      titleNo: n.titleNo, titleName: n.titleName, posted: n.posted, url: n.url,
      soop: n.soop, schedules: n.schedules || [], checkedAt: new Date().toISOString()
    };
  });
  kv.set('dk:state.notices', { value: JSON.stringify(stateNotices), exp: 0 });

  const yt = fx('prod-dk-youtube.json', { ok: true, players: [] });
  delete yt.servedFrom;
  yt.fetchedAt = new Date().toISOString();
  kv.set('dk:cache:dkyoutube', { value: JSON.stringify(yt), exp: nowMs() + 240000 });

  /* 1분 크론이 쓰는 상태/요약 — 실제 모양 그대로(값은 대표값) */
  const state = {
    version: 3,
    official: { initialized: true, nextId: '113000000000000001', startNotifiedId: null, checkedAt: new Date().toISOString(), attemptedAt: new Date().toISOString() },
    solo: {},
    live: { initialized: true },
    ingame: { initialized: true }
  };
  const acctRows = [];
  for (let i = 0; i < 24; i++) {
    const riotId = 'account' + i + '#KR1';
    acctRows.push(riotId);
    state.solo[riotId] = { latestId: 'KR_16' + pad(i) + '00000', riotId: riotId, updatedAt: new Date().toISOString() };
    state.ingame[riotId] = { gameId: 7000000000 + i, riotId: riotId, since: new Date().toISOString() };
  }
  ['doran', 'kanavi', 'showmaker', 'smash', 'delight'].forEach(function (k, i) {
    state.live[k] = { live: i === 0, platform: i === 0 ? 'soop' : null, since: new Date().toISOString(), checkedAt: new Date().toISOString() };
  });
  kv.set('dk:state', { value: JSON.stringify(state), exp: 0 });

  const lastcheck = {
    at: new Date().toISOString(), tookMs: 3200, dry: false, pushed: 1, pruned: 0,
    targets: { total: 810, official: 736, solo: 1080, live: 810, notice: 762 },
    daily: { date: '2026-12-14', baseline: 806, current: 810, delta: 4, history: [] },
    dailyDelta: 4, pushReady: true, test: null,
    scheduled: { status: 'none', sent: 0, pushes: [], error: null },
    official: { status: 'checked', next: null, pushes: [] },
    live: { status: 'checked', liveCount: 1, players: [], pushes: [] },
    ingame: { status: 'checked', accounts: 9, inGameCount: 1, players: [], pushes: [] },
    notices: { status: 'throttled', seeded: 0, newCount: 0, players: [], pushes: [] },
    sll: { status: 'closed', phase: null, pushes: [] },
    weekly: { status: 'waiting', week: null, pushes: [], error: null },
    solo: {
      status: 'checked', accounts: 15, pushes: [],
      players: acctRows.slice(0, 15).map(function (riotId, i) {
        return { key: 'player' + (i % 5), riotId: riotId, role: i > 9 ? 'alt' : 'main', status: 'ok', latestId: 'KR_16' + pad(i) + '00000', isNew: false };
      })
    }
  };
  kv.set('dk:lastcheck', { value: JSON.stringify(lastcheck), exp: nowMs() + 604800000 });

  kv.set('dk:stats:daily', {
    value: JSON.stringify({
      date: '2026-12-14', baseline: 806, total: 810,
      history: [{ date: '2026-12-08', total: 792 }, { date: '2026-12-09', total: 798 }, { date: '2026-12-10', total: 801 },
        { date: '2026-12-11', total: 804 }, { date: '2026-12-12', total: 806 }, { date: '2026-12-13', total: 807 },
        { date: '2026-12-14', total: 810 }]
    }), exp: 0
  });
  kv.set('dk:pushlog', {
    value: JSON.stringify(Array.from({ length: 15 }, function (_, i) {
      return { at: new Date(Date.now() - i * 3600000).toISOString(), type: 'solo', title: '🔥 도란 · 빅토르 · 솔로랭크 승리!', sent: 640, targets: 641, failed: 1, gone: 0 };
    })), exp: 0
  });
  kv.set('dk:pushstats', { value: JSON.stringify({ days: {} }), exp: 0 });
  kv.set('dk:sub-audit', { value: JSON.stringify([{ at: new Date().toISOString(), pruned: 2, active: 810, kind: 'check' }]), exp: 0 });
  kv.set('dk:push-schedule', { value: JSON.stringify([]), exp: 0 });
  kv.set('dk:banner', { value: JSON.stringify({ enabled: true, text: '오늘 20:00 주간 한정 팝업 오픈!', updatedAt: new Date().toISOString() }), exp: 0 });
  kv.set('dk:bstage-vote-final', { value: JSON.stringify({ rank: 1, pct: 98.1, votes: 7210, totalVotes: 7350, updatedAt: '12.14 20:30', ts: Date.now() }), exp: 0 });
  kv.set('dk:notif:recent', {
    value: JSON.stringify(Array.from({ length: 120 }, function (_, i) {
      return {
        id: 'n' + i, at: new Date(Date.now() - i * 1800000).toISOString(), kind: 'solo',
        title: '🔥 도란 · 빅토르 · 솔로랭크 승리!', body: '탑 · 12/3/8 · 31분', player: 'doran', mode: 'solo', champ: '빅토르', kda: '12/3/8', win: true
      };
    })), exp: 0
  });

  return { subs: subs };
}

/* ─────────────── 핸들러 호출 도우미 ─────────────── */
function call(handler, opts) {
  const o = opts || {};
  return new Promise(function (resolve) {
    const req = new EventEmitter();
    req.method = o.method || 'GET';
    req.url = o.url || '/api/x';
    req.headers = o.headers || {};
    if (o.body !== undefined) req.body = typeof o.body === 'string' ? o.body : JSON.stringify(o.body);
    const res = {
      statusCode: 200, headers: {}, body: '',
      setHeader: function (k, v) { this.headers[k.toLowerCase()] = v; },
      status: function (c) { this.statusCode = c; return this; },
      send: function (b) { this.body = b; return this; },
      end: function (b) { if (b !== undefined) this.body = b; return this; }
    };
    Promise.resolve(handler(req, res)).then(function () {
      let parsed = null;
      try { parsed = JSON.parse(res.body); } catch (e) {}
      resolve({ status: res.statusCode, json: parsed, headers: res.headers });
    }).catch(function (e) { resolve({ status: 0, json: null, error: String((e && e.stack) || e) }); });
  });
}
/* 기기별 사본 해시(dk:sub:idx) — 운영에서 한 번 저장이 일어난 뒤(평상시) 모양 */
function seedIndex(subs) {
  const obj = {};
  (subs || []).forEach(function (s) {
    obj[s.id] = JSON.stringify({
      p: String(s.keys && s.keys.p256dh || ''), a: String(s.keys && s.keys.auth || ''),
      prefs: s.prefs || null, lang: String(s.lang || ''), ua: String(s.ua || '')
    });
  });
  kv.set('dk:sub:idx', { value: JSON.stringify(obj), exp: 0 });
}

function clearIndex() { kv.delete('dk:sub:idx'); }

function reset() { cost.in = 0; cost.out = 0; cost.cmds = []; cost.sent = 0; }

async function probe(name, fn) {
  reset();
  const out = await fn();
  const byKey = {};
  cost.cmds.forEach(function (c) { byKey[c.op + ' ' + c.key] = (byKey[c.op + ' ' + c.key] || 0) + c.bytes; });
  const top = Object.keys(byKey).sort(function (a, b) { return byKey[b] - byKey[a]; }).slice(0, 12)
    .map(function (k) { return k + ' ' + byKey[k] + 'B'; });
  return {
    name: name,
    status: out && out.status,
    cmds: cost.sent,
    bytes: cost.in + cost.out,
    top: top
  };
}

function fmtBytes(n) {
  if (n >= 1024 * 1024) return (n / 1024 / 1024).toFixed(2) + 'MB';
  if (n >= 1024) return (n / 1024).toFixed(1) + 'KB';
  return n + 'B';
}

async function main() {
  const redis = await startRedis();
  process.env.UPSTASH_REDIS_REST_URL = redis.url;
  process.env.UPSTASH_REDIS_REST_TOKEN = 'probe-token';
  process.env.DK_ALLOW_MEMORY_STORE = '1';
  /* 캐시가 찬 평상시 경로만 잽니다 — Riot 키는 '있다'고만 두고(키가 없으면 솰랭이 스냅샷 경로로 빠집니다)
   * 주소는 닿지 않는 곳으로 두어, 캐시가 빗나갔을 때는 호출이 실패로 끝나게 합니다. */
  process.env.RIOT_API_KEY = 'probe-key';
  process.env.RIOT_KR_BASE = 'http://127.0.0.1:1';
  process.env.RIOT_ASIA_BASE = 'http://127.0.0.1:1';

  const seeded = seed();
  seedIndex(seeded.subs);
  const subsBytes = Buffer.byteLength(JSON.stringify(seeded.subs), 'utf8');

  const config = require(path.join(root, 'api/config.js'));
  const subscribe = require(path.join(root, 'api/subscribe.js'));
  const solo = require(path.join(root, 'api/solo.js'));
  const live = require(path.join(root, 'api/live.js'));
  const official = require(path.join(root, 'api/official.js'));
  const notices = require(path.join(root, 'api/notices.js'));
  const dkyoutube = require(path.join(root, 'api/dk-youtube.js'));

  const one = seeded.subs[0];
  const post1 = seeded.subs[1];

  const rows = [];
  /* v3.65.3 관리자 PIN 해시(공개 상수) — 관리자 응답 경로도 같이 잽니다. */
  const PIN_HASH = '98cbd8bfd02876a7aabefc23e9cf760528b125688f06290512bef47d40c1fc45';

  rows.push(await probe('GET /api/config (팬)', function () {
    return call(config, { method: 'GET', url: '/api/config', headers: { origin: 'https://dk-signal.vercel.app' } });
  }));
  rows.push(await probe('GET /api/config (관리자 PIN)', function () {
    return call(config, { method: 'GET', url: '/api/config', headers: { 'x-admin-pin': PIN_HASH } });
  }));
  rows.push(await probe('GET /api/subscribe?endpoint (구독 점검)', function () {
    return call(subscribe, { method: 'GET', url: '/api/subscribe?endpoint=' + encodeURIComponent(one.endpoint) });
  }));
  /* 사본 해시가 비어 있는 '배포 직후 첫 호출' — 한 번만 목록을 읽고 해시를 채웁니다. */
  rows.push(await probe('GET /api/subscribe?endpoint (사본 없음 · 첫 호출)', function () {
    clearIndex();
    return call(subscribe, { method: 'GET', url: '/api/subscribe?endpoint=' + encodeURIComponent(seeded.subs[3].endpoint) });
  }));
  seedIndex(seeded.subs);
  rows.push(await probe('POST /api/subscribe (변화 없음)', function () {
    return call(subscribe, {
      method: 'POST', url: '/api/subscribe',
      body: { subscription: { endpoint: one.endpoint, keys: one.keys }, prefs: one.prefs, lang: one.lang, ua: one.ua }
    });
  }));
  rows.push(await probe('POST /api/subscribe (설정 변경)', function () {
    return call(subscribe, {
      method: 'POST', url: '/api/subscribe',
      body: { subscription: { endpoint: post1.endpoint, keys: post1.keys }, prefs: { solo: ['doran'], official: true, live: true, notice: true }, lang: 'ko', ua: post1.ua }
    });
  }));
  rows.push(await probe('GET /api/solo (캐시 적중 · 90초 폴링)', function () {
    return call(solo, { method: 'GET', url: '/api/solo' });
  }));
  /* 같은 인스턴스가 바로 다시 부르는 경우 — 2단계(메모리 5초)는 넣지 않았으므로 첫 줄과 같은 값이 나옵니다. */
  rows.push(await probe('GET /api/solo (같은 인스턴스 즉시 재호출 · 2단계 미적용)', function () {
    return call(solo, { method: 'GET', url: '/api/solo' });
  }));
  rows.push(await probe('GET /api/live (캐시 적중)', function () {
    return call(live, { method: 'GET', url: '/api/live?lang=ko' });
  }));
  rows.push(await probe('GET /api/official (캐시 적중)', function () {
    return call(official, { method: 'GET', url: '/api/official?lang=ko' });
  }));
  rows.push(await probe('GET /api/notices (저장값)', function () {
    return call(notices, { method: 'GET', url: '/api/notices?lang=ko' });
  }));
  rows.push(await probe('GET /api/dk-youtube (캐시 적중)', function () {
    return call(dkyoutube, { method: 'GET', url: '/api/dk-youtube' });
  }));

  /* 기록실 FAN CHEER · 티켓팅 요약 — 명령 수가 많은 쪽이라 같이 잽니다(빈 저장소라 읽기만). */
  let cheerHandler = null;
  try { cheerHandler = require(path.join(root, 'api/cheer.js')); } catch (e) { cheerHandler = null; }
  if (cheerHandler) {
    rows.push(await probe('GET /api/cheer?player=doran (응원 한 페이지)', function () {
      return call(cheerHandler, { method: 'GET', url: '/api/cheer?player=doran' });
    }));
    rows.push(await probe('GET /api/cheer?book=1 (메시지북)', function () {
      return call(cheerHandler, { method: 'GET', url: '/api/cheer?book=1&player=doran' });
    }));
    rows.push(await probe('GET /api/cheer?brief=1 (홈 응원 배너)', function () {
      return call(cheerHandler, { method: 'GET', url: '/api/cheer?brief=1&player=doran' });
    }));
  }
  let tkHandler = null;
  try { tkHandler = require(path.join(root, 'api/ticketing.js')); } catch (e) { tkHandler = null; }
  if (tkHandler) {
    rows.push(await probe('GET /api/ticketing (게임 탭 요약)', function () {
      return call(tkHandler, { method: 'GET', url: '/api/ticketing' });
    }));
    /* 주간 한정 히든 — 오픈 시간에 게임 화면이 5초마다 부르는 응답(가장 잦은 폴링) */
    rows.push(await probe('GET /api/ticketing?weekly=1 (주간 한정 · 5초 폴링)', function () {
      return call(tkHandler, { method: 'GET', url: '/api/ticketing?weekly=1&device=probe-device' });
    }));
  }

  if (process.argv.indexOf('--json') > -1) {
    console.log(JSON.stringify({ subsBytes: subsBytes, rows: rows }, null, 2));
  } else {
    console.log('구독자 810대 dk:subs = ' + fmtBytes(subsBytes) + ' (프로덕션 실측 약 0.60MB)');
    console.log('');
    console.log('| 엔드포인트 1회 호출 | Redis 명령 | Redis 대역폭 | 큰 키 |');
    console.log('| --- | ---: | ---: | --- |');
    rows.forEach(function (r) {
      console.log('| ' + r.name + ' | ' + r.cmds + ' | ' + fmtBytes(r.bytes) + ' | ' + (r.top[0] || '-') + ' |');
    });
    console.log('');
    rows.forEach(function (r) {
      console.log('- ' + r.name + ' (' + r.status + ', ' + r.cmds + ' cmds, ' + r.bytes + 'B)');
      r.top.forEach(function (t) { console.log('    ' + t); });
    });
  }

  redis.srv.close();
  process.exit(0);
}

main().catch(function (e) {
  console.error('probe failed:', (e && e.stack) || e);
  process.exit(1);
});
