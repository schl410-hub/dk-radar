/* 상태 저장소 어댑터
 *
 * 우선순위
 *  1) Upstash Redis REST (Vercel Marketplace 연동 시 자동 주입되는 환경변수)
 *     UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN
 *     또는 예전 Vercel KV 이름 KV_REST_API_URL / KV_REST_API_TOKEN
 *  2) 메모리 (같은 실행 인스턴스 안에서만 유효 · 로컬 개발·테스트용)
 *
 * 구독 정보처럼 인스턴스가 바뀌어도 남아야 하는 값은 1) 이 있어야 합니다.
 * 푸시 감지용 캐시(마지막 경기 ID 등)는 메모리로도 동작하지만, 그때는 매번 새로 확인합니다.
 */

const KV_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
const KV_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';

const memory = new Map();
const memoryHash = new Map();   /* 해시(HINCRBY · HGETALL · HSET …) — 메모리 백엔드용 */
const memoryZ = new Map();      /* 정렬 집합(ZADD · ZREVRANGE) — 메모리 백엔드용 */
const memoryList = new Map();   /* 목록(LPUSH · LTRIM · LRANGE) — 메모리 백엔드용(v3.64.0) */

function backend() {
  return (KV_URL && KV_TOKEN) ? 'redis' : 'memory';
}

function durable() {
  return backend() === 'redis';
}

/* Upstash REST 는 루트에 명령 배열을 POST 하는 방식이 가장 단순합니다. */
async function redisCmd(args, timeout) {
  const ac = new AbortController();
  const timer = setTimeout(function () { ac.abort(); }, timeout || 6000);
  try {
    const res = await fetch(KV_URL, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + KV_TOKEN,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(args),
      signal: ac.signal
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
    if (!res.ok) {
      const err = new Error('storage HTTP ' + res.status);
      err.status = res.status;
      err.body = text.slice(0, 200);
      throw err;
    }
    if (data && data.error) throw new Error('storage: ' + data.error);
    return data ? data.result : null;
  } finally {
    clearTimeout(timer);
  }
}

function memGet(key) {
  const hit = memory.get(key);
  if (!hit) return null;
  if (hit.exp && hit.exp < Date.now()) { memory.delete(key); return null; }
  return hit.value;
}

function memSet(key, value, ttlSec) {
  memory.set(key, { value: value, exp: ttlSec ? Date.now() + ttlSec * 1000 : 0 });
}

async function getJSON(key) {
  if (backend() === 'redis') {
    const raw = await redisCmd(['GET', key]);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }
  return memGet(key);
}

/* 여러 키를 한 번에 읽습니다 (Redis 는 MGET 1회 — 대시보드 폴링·24계정 PUUID 에서 명령 수를 아낍니다). */
async function getJSONMany(keys) {
  const list = Array.isArray(keys) ? keys : [];
  if (!list.length) return [];
  if (backend() === 'redis') {
    const raw = await redisCmd(['MGET'].concat(list));
    const arr = Array.isArray(raw) ? raw : [];
    return list.map(function (_, i) {
      const v = arr[i];
      if (!v) return null;
      try { return JSON.parse(v); } catch (e) { return null; }
    });
  }
  return list.map(memGet);
}

async function setJSON(key, value, ttlSec) {
  const raw = JSON.stringify(value);
  if (backend() === 'redis') {
    const cmd = ttlSec ? ['SET', key, raw, 'EX', String(ttlSec)] : ['SET', key, raw];
    await redisCmd(cmd);
    return true;
  }
  memSet(key, value, ttlSec);
  return true;
}

async function del(key) {
  if (backend() === 'redis') { await redisCmd(['DEL', key]); return true; }
  memory.delete(key);
  memoryHash.delete(key);
  memoryZ.delete(key);
  return true;
}

/* 해시 필드 증가 — 팝업 노출/클릭/숨김 집계(dk:pop:YYYY-MM-DD)에 씁니다.
 *  ttlSec 를 주면 그 해시를 처음 만들 때 만료(EXPIRE)를 걸어 8일 뒤 저절로 사라지게 합니다. */
async function hincrby(key, field, amount, ttlSec) {
  const by = Number(amount) || 0;
  if (backend() === 'redis') {
    const n = await redisCmd(['HINCRBY', key, field, String(by)]);
    if (Number(n) === by && ttlSec) { try { await redisCmd(['EXPIRE', key, String(ttlSec)]); } catch (e) {} }
    return Number(n) || 0;
  }
  const hit = memoryHash.get(key) || { fields: {}, exp: 0 };
  if (hit.exp && hit.exp < Date.now()) { memoryHash.delete(key); return hincrby(key, field, by, ttlSec); }
  hit.fields[field] = (Number(hit.fields[field]) || 0) + by;
  if (!hit.exp && ttlSec) hit.exp = Date.now() + ttlSec * 1000;
  memoryHash.set(key, hit);
  return hit.fields[field];
}

/* 해시 전체 읽기 → { field: '값' } (HGETALL) */
async function hgetall(key) {
  if (backend() === 'redis') {
    const raw = await redisCmd(['HGETALL', key]);
    const out = {};
    if (Array.isArray(raw)) {
      for (let i = 0; i + 1 < raw.length; i += 2) out[String(raw[i])] = String(raw[i + 1]);
    } else if (raw && typeof raw === 'object') {
      Object.keys(raw).forEach(function (k) { out[k] = String(raw[k]); });
    }
    return out;
  }
  const hit = memoryHash.get(key);
  if (!hit) return {};
  if (hit.exp && hit.exp < Date.now()) { memoryHash.delete(key); return {}; }
  const out = {};
  Object.keys(hit.fields).forEach(function (k) { out[k] = String(hit.fields[k]); });
  return out;
}

/* 범용 명령 — 위 도우미로 덮지 않는 Redis 명령(HSET · ZADD · SET NX …)을 한 곳에서 보냅니다.
 * 메모리 백엔드에서는 아래 z* · h* 도우미가 직접 처리합니다. */
async function cmd(args, timeout) {
  if (backend() === 'redis') return redisCmd(args, timeout);
  /* v3.64.0 — 메모리 백엔드(로컬 검증)에서도 목록 명령을 쓸 수 있게 최소 지원.
   *  prod 는 위 redis 경로만 탑니다. */
  const a = (args || []).map(function (x) { return String(x); });
  const op = (a[0] || '').toUpperCase();
  const key = a[1];
  if (op === 'LPUSH' || op === 'RPUSH') {
    const list = memoryList.get(key) || [];
    const items = a.slice(2);
    memoryList.set(key, op === 'LPUSH' ? items.concat(list) : list.concat(items));
    return memoryList.get(key).length;
  }
  if (op === 'LTRIM') {
    const list = memoryList.get(key) || [];
    const s = Number(a[2]) || 0;
    const e = Number(a[3]);
    const end = e < 0 ? list.length + e : e;
    memoryList.set(key, list.slice(Math.max(0, s), end + 1));
    return 'OK';
  }
  if (op === 'LRANGE') {
    const list = memoryList.get(key) || [];
    const s = Number(a[2]) || 0;
    const e = Number(a[3]);
    const from = s < 0 ? Math.max(0, list.length + s) : s;
    const end = e < 0 ? list.length + e : e;
    return list.slice(from, end + 1);
  }
  if (op === 'DECR') {
    const n = (Number(memGet(key)) || 0) - 1;
    memSet(key, n);
    return n;
  }
  if (op === 'EXPIRE') return 1;
  if (op === 'DEL') { memoryList.delete(key); memory.delete(key); return 1; }
  /* v3.64.0 — 주간 한정 히든(좌석·취소표 시계·대기열)이 로컬에서도 같은 코드로 돌도록 최소 지원. */
  if (op === 'GET') return memGet(key);
  if (op === 'MGET') return a.slice(1).map(function (k) { var v = memGet(k); return v == null ? null : String(v); });
  if (op === 'SET') {
    const val = a[2] == null ? '' : a[2];
    const flags = a.slice(3).map(function (x) { return String(x).toUpperCase(); });
    const nx = flags.indexOf('NX') > -1;
    if (nx && memGet(key) != null) return null;
    let ttl = 0;
    const ex = flags.indexOf('EX');
    if (ex > -1) ttl = Number(a[3 + ex + 1]) || 0;
    memSet(key, val, ttl);
    return 'OK';
  }
  if (op === 'INCR') {
    const n = (Number(memGet(key)) || 0) + 1;
    memSet(key, n);
    return n;
  }
  if (op === 'HLEN') return Object.keys(memoryHash.get(key) ? memoryHash.get(key).fields : {}).length;
  throw new Error('memory store: unsupported command ' + op);
}

/* 해시 단일 필드 읽기(HGET) */
async function hget(key, field) {
  if (backend() === 'redis') {
    const raw = await redisCmd(['HGET', key, field]);
    return raw == null ? null : String(raw);
  }
  const hit = memoryHash.get(key);
  if (!hit) return null;
  if (hit.exp && hit.exp < Date.now()) { memoryHash.delete(key); return null; }
  return hit.fields[field] == null ? null : String(hit.fields[field]);
}

/* 해시 필드가 없을 때만 쓰기(HSETNX) — 1일 1회 응원(⚡ 1초 응원)의 원자적 중복 방지에 씁니다.
 *  Redis HSETNX 는 '새로 넣었으면 1, 이미 있었으면 0' 을 한 명령으로 돌려줘서
 *  같은 기기가 같은 버튼을 두 번 눌러도 카운터가 두 번 오르지 않습니다. */
async function hsetnx(key, field, value, ttlSec) {
  if (backend() === 'redis') {
    const n = await redisCmd(['HSETNX', key, String(field), String(value)]);
    if (Number(n) === 1 && ttlSec) { try { await redisCmd(['EXPIRE', key, String(ttlSec)]); } catch (e) {} }
    return Number(n) === 1;
  }
  const hit = memoryHash.get(key) || { fields: {}, exp: 0 };
  if (hit.exp && hit.exp < Date.now()) { memoryHash.delete(key); return hsetnx(key, field, value, ttlSec); }
  if (Object.prototype.hasOwnProperty.call(hit.fields, field)) return false;
  hit.fields[field] = String(value);
  if (!hit.exp && ttlSec) hit.exp = Date.now() + ttlSec * 1000;
  memoryHash.set(key, hit);
  return true;
}

/* 해시 필드 쓰기(HSET) — ttlSec 는 해시를 처음 만들 때만 겁니다. */
async function hset(key, field, value, ttlSec) {
  if (backend() === 'redis') {
    const n = await redisCmd(['HSET', key, field, String(value)]);
    if (ttlSec) { try { await redisCmd(['EXPIRE', key, String(ttlSec)]); } catch (e) {} }
    return Number(n) || 0;
  }
  const hit = memoryHash.get(key) || { fields: {}, exp: 0 };
  if (hit.exp && hit.exp < Date.now()) hit.fields = {};
  const fresh = !Object.keys(hit.fields).length;
  hit.fields[field] = String(value);
  if ((fresh || !hit.exp) && ttlSec) hit.exp = Date.now() + ttlSec * 1000;
  memoryHash.set(key, hit);
  return 1;
}

/* 해시 필드 삭제(HDEL) */
async function hdel(key, field) {
  if (backend() === 'redis') return Number(await redisCmd(['HDEL', key, field])) || 0;
  const hit = memoryHash.get(key);
  if (!hit) return 0;
  const had = Object.prototype.hasOwnProperty.call(hit.fields, field) ? 1 : 0;
  delete hit.fields[field];
  return had;
}

/* 해시 여러 필드 읽기(HMGET) — 필드 순서 그대로, 없는 값은 null */
async function hmget(key, fields) {
  const list = Array.isArray(fields) ? fields : [];
  if (!list.length) return [];
  if (backend() === 'redis') {
    const raw = await redisCmd(['HMGET', key].concat(list));
    return Array.isArray(raw) ? raw.map(function (v) { return v == null ? null : String(v); }) : list.map(function () { return null; });
  }
  const hit = memoryHash.get(key);
  if (!hit) return list.map(function () { return null; });
  if (hit.exp && hit.exp < Date.now()) { memoryHash.delete(key); return list.map(function () { return null; }); }
  return list.map(function (f) { return hit.fields[f] == null ? null : String(hit.fields[f]); });
}

/* 정렬 집합(ZADD) */
async function zadd(key, score, member) {
  if (backend() === 'redis') return Number(await redisCmd(['ZADD', key, String(score), String(member)])) || 0;
  const z = memoryZ.get(key) || new Map();
  const had = z.has(String(member)) ? 0 : 1;
  z.set(String(member), Number(score) || 0);
  memoryZ.set(key, z);
  return had;
}

async function zincrby(key, by, member) {
  if (backend() === 'redis') return Number(await redisCmd(['ZINCRBY', key, String(by), String(member)])) || 0;
  const z = memoryZ.get(key) || new Map();
  const v = (z.get(String(member)) || 0) + (Number(by) || 0);
  z.set(String(member), v);
  memoryZ.set(key, z);
  return v;
}

async function zrem(key, member) {
  if (backend() === 'redis') return Number(await redisCmd(['ZREM', key, String(member)])) || 0;
  const z = memoryZ.get(key);
  if (!z) return 0;
  const had = z.delete(String(member)) ? 1 : 0;
  return had;
}

/* ZREVRANGE key start stop [WITHSCORES] → [{ member, score }] (점수 큰 순) */
async function zrevrange(key, start, stop, withScores) {
  if (backend() === 'redis') {
    const args = ['ZREVRANGE', key, String(start), String(stop)];
    if (withScores) args.push('WITHSCORES');
    const raw = await redisCmd(args);
    const arr = Array.isArray(raw) ? raw : [];
    if (!withScores) return arr.map(function (m) { return { member: String(m), score: 0 }; });
    const out = [];
    for (let i = 0; i + 1 < arr.length; i += 2) out.push({ member: String(arr[i]), score: Number(arr[i + 1]) || 0 });
    return out;
  }
  const z = memoryZ.get(key) || new Map();
  const rows = Array.from(z.entries())
    .map(function (e) { return { member: e[0], score: e[1] }; })
    .sort(function (a, b) { return b.score - a.score || (a.member < b.member ? -1 : a.member > b.member ? 1 : 0); });
  const from = start < 0 ? Math.max(0, rows.length + start) : start;
  const to = stop < 0 ? rows.length + stop : stop;
  return rows.slice(from, to + 1);
}

/* ZRANGE key start stop — 점수 작은 순(오름차순). 티켓팅 랭킹(빠른 기록이 위)에서 씁니다. */
async function zrange(key, start, stop, withScores) {
  if (backend() === 'redis') {
    const args = ['ZRANGE', key, String(start), String(stop)];
    if (withScores) args.push('WITHSCORES');
    const raw = await redisCmd(args);
    const arr = Array.isArray(raw) ? raw : [];
    if (!withScores) return arr.map(function (m) { return { member: String(m), score: 0 }; });
    const out = [];
    for (let i = 0; i + 1 < arr.length; i += 2) out.push({ member: String(arr[i]), score: Number(arr[i + 1]) || 0 });
    return out;
  }
  const z = memoryZ.get(key) || new Map();
  const rows = Array.from(z.entries())
    .map(function (e) { return { member: e[0], score: e[1] }; })
    .sort(function (a, b) { return a.score - b.score || (a.member < b.member ? -1 : a.member > b.member ? 1 : 0); });
  const from = start < 0 ? Math.max(0, rows.length + start) : start;
  const to = stop < 0 ? rows.length + stop : stop;
  return rows.slice(from, to + 1);
}

/* SET NX EX — 쿨다운 잠금(이미 있으면 false) */
async function setNX(key, value, ttlSec) {
  if (backend() === 'redis') {
    const raw = await redisCmd(['SET', key, String(value), 'EX', String(ttlSec || 60), 'NX']);
    return raw === 'OK';
  }
  const hit = memGet(key);
  if (hit != null) return false;
  memSet(key, value, ttlSec || 60);
  return true;
}

async function incr(key, ttlSec) {
  if (backend() === 'redis') {
    const n = await redisCmd(['INCR', key]);
    if (n === 1 && ttlSec) await redisCmd(['EXPIRE', key, String(ttlSec)]);
    return Number(n) || 0;
  }
  const n = (Number(memGet(key)) || 0) + 1;
  memSet(key, n, ttlSec);
  return n;
}

module.exports = {
  backend, durable, getJSON, getJSONMany, setJSON, del, incr, hincrby, hgetall,
  cmd, hget, hset, hsetnx, hdel, hmget,
  zadd, zincrby, zrem, zrevrange, zrange,
  setNX
};
