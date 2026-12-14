/* 주간 한정 히든 칭호 — 매주 월요일 20:00(KST) 오픈 · 50석 (v3.64.0)
 *
 *  수아 님 확정 스펙 (2026-12-13)
 *   · 노출: 평소(화~월 18:59) 완전 숨김 → 월 19:00 예고 카드(🔒 ??? · 0원 · 50자리)
 *           → 월 20:00:00 오픈 → 완판/마감 뒤 그날 23:59까지 표시 → 화 00:00 다시 숨김.
 *   · 오픈 전(20:00 이전)에는 서버가 어떤 요청도 받지 않습니다(조기 판매 0건).
 *   · 수량: 20:00 정각 40석(#1~#40) → 40석이 다 나간 때(또는 오픈 5분 뒤)부터
 *           1~3분 안에 취소표 10석(#41~#50)이 3차례(3·4·3) 나눠 풀립니다.
 *   · 1인 1석: 기기 해시 기준 · Redis Lua 한 번으로 좌석 선점 + 기기 제한을 함께 처리.
 *   · 이름 공개: 이번 주 티켓을 받은 사람(또는 주인장 미리보기), 50/50 완판 순간 전원.
 *
 *  저장 (Upstash · 키 접두사 dkw:s2.W01)
 *   :cnt   이번 주 나간 수(INCR) — 12주 현황은 MGET 한 번으로 읽습니다
 *   :seat  해시  좌석번호 → "기기해시|시각(ms)"
 *   :dev   해시  기기해시 → 좌석번호 (1인 1석)
 *   :base  취소표 기준 시각(ms) — #40이 나간 순간(없으면 오픈 5분 뒤)
 *   :q     (해시) 기기해시 → 입장 순번 · 대기열은 실제 입장 수만 셉니다
 */
const store = require('./store');
const adminlog = require('./adminlog');

const LIMIT = 50;            /* 전체 좌석 */
const OPEN_SEATS = 40;       /* 20:00 정각 오픈 */
const SEASON = 2;            /* 화면 표기 S02 (키 접두사도 그대로) */

const PLAYER_PIN = { W02: 'pin-doran', W03: 'pin-kanavi', W04: 'pin-showmaker', W05: 'pin-smash', W06: 'pin-delight' };
const WEEK_PIN = {
  W01: 'wk/w01-ticket', W07: 'wk/w07-rabbit', W08: 'wk/w08-mood',
  W09: 'wk/w09-watch', W10: 'wk/w10-flame', W11: 'wk/w11-goldticket', W12: 'wk/w12-roster'
};
const WEEKS = [
  { id: 'W01', emoji: '🎫', title: '1호 시크릿 티켓', desc: '딮기 시그널 첫 번째 한정판의 주인, 단 50자리' },
  { id: 'W02', emoji: '🌰', title: '시크릿 도토리' },
  { id: 'W03', emoji: '🐺', title: '미드나잇 울프' },
  { id: 'W04', emoji: '⭐', title: '20시의 북극성' },
  { id: 'W05', emoji: '🔫', title: '한 발의 승부' },
  { id: 'W06', emoji: '🪶', title: '라칸의 황금 깃털' },
  { id: 'W07', emoji: '🐰', title: '딮끼 수호단' },
  { id: 'W08', emoji: '💡', title: '딮붕이 점등식' },
  { id: 'W09', emoji: '⏱️', title: '0초대의 전설' },
  { id: 'W10', emoji: '🔥', title: '꺾이지 않는 딮기심' },
  { id: 'W11', emoji: '🎟️', title: '황금 티켓의 주인' },
  { id: 'W12', emoji: '👑', title: '디플러스 로스터 완전체' }
];

/* 시각은 전부 UTC 밀리초 */
const W1_OPEN = Date.UTC(2026, 11, 14, 11, 0, 0);          /* 2026-12-14(월) 20:00 KST */
const W2_OPEN = Date.UTC(2026, 11, 21, 11, 0, 0);          /* 2026-12-21(월) 20:00 KST */
const WEEK_MS = 7 * 24 * 3600 * 1000;
const TTL = 400 * 24 * 3600;

const PREVIEW_MS = 3600 * 1000;        /* 19:00 예고 시작 */
const WINDOW_MS = 4 * 3600 * 1000;     /* 20:00 → 다음 날 00:00 */
const FALLBACK_BASE_MS = 5 * 60 * 1000;/* #40이 안 팔리면 오픈 5분 뒤부터 취소표 시계 */
const WAVES = [
  { at: 60 * 1000, from: 41, to: 43 },
  { at: 110 * 1000, from: 44, to: 47 },
  { at: 160 * 1000, from: 48, to: 50 }
];

function openAt(i) { return i === 0 ? W1_OPEN : W2_OPEN + (i - 1) * WEEK_MS; }
function previewAt(i) { return openAt(i) - PREVIEW_MS; }
function closeAt(i) { return openAt(i) + WEEK_MS; }          /* 다음 주 오픈(주차 경계) */
function endsAt(i) { return openAt(i) + WINDOW_MS; }          /* 화 00:00 — 화면에서 숨김 */
function keyN(i) { return 'dkw:s' + SEASON + '.' + WEEKS[i].id + ':cnt'; }
function keySeat(i) { return 'dkw:s' + SEASON + '.' + WEEKS[i].id + ':seat'; }
function keyDev(i) { return 'dkw:s' + SEASON + '.' + WEEKS[i].id + ':dev'; }
function keyBase(i) { return 'dkw:s' + SEASON + '.' + WEEKS[i].id + ':base'; }
function keyQ(i) { return 'dkw:s' + SEASON + '.' + WEEKS[i].id + ':q'; }

function curIndex(now) {
  for (let i = WEEKS.length - 1; i >= 0; i--) if (now >= openAt(i)) return i;
  return -1;
}
function weekIndex(id) {
  const want = String(id || '').trim().toUpperCase();
  for (let i = 0; i < WEEKS.length; i++) if (WEEKS[i].id === want) return i;
  return -1;
}
function hashDevice(s) {
  const str = String(s || '').trim();
  if (!str) return '';
  let h1 = 2166136261, h2 = 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    h1 ^= str.charCodeAt(i); h1 = Math.imul(h1, 16777619) >>> 0;
    h2 = (Math.imul(h2 ^ str.charCodeAt(i), 2246822519) + 1) >>> 0;
  }
  return ('00000000' + h1.toString(16)).slice(-8) + ('00000000' + h2.toString(16)).slice(-8);
}
function clampSeat(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || Math.floor(v) !== v || v < 1 || v > LIMIT) return 0;
  return v;
}

/* ---------------- 메모리 백엔드(로컬 검증) 직렬화 ----------------
 *  Redis 는 Lua 로 한 번에 처리하므로 필요 없습니다. */
const memChain = new Map();
function memLock(key, fn) {
  const prev = memChain.get(key) || Promise.resolve();
  const next = prev.then(fn, fn);
  memChain.set(key, next.then(function () {}, function () {}));
  return next;
}

/* ---------------- 읽기 ---------------- */
async function readCounts() {
  const keys = WEEKS.map(function (_, i) { return keyN(i); });
  let vals = [];
  try {
    const r = await store.cmd(['MGET'].concat(keys));
    vals = Array.isArray(r) ? r : (r && Array.isArray(r.result) ? r.result : []);
  } catch (e) { vals = []; }
  return WEEKS.map(function (_, i) { return Math.max(0, Math.min(LIMIT, Number(vals[i]) || 0)); });
}
async function readSeats(i) {
  let all = {};
  try { all = (await store.hgetall(keySeat(i))) || {}; } catch (e) { all = {}; }
  const out = {};
  Object.keys(all).forEach(function (k) {
    const n = clampSeat(k);
    if (!n) return;
    const raw = String(all[k] || '');
    const bar = raw.lastIndexOf('|');
    out[n] = { dk: bar > -1 ? raw.slice(0, bar) : raw, at: bar > -1 ? Number(raw.slice(bar + 1)) || 0 : 0 };
  });
  return out;
}
async function readBase(i) {
  try {
    const v = await store.cmd(['GET', keyBase(i)]);
    return Number(v) || 0;
  } catch (e) { return 0; }
}
async function readMine(i, dk) {
  if (!dk) return 0;
  try { return clampSeat(await store.hget(keyDev(i), dk)); } catch (e) { return 0; }
}
/* 최근에 자리를 가져간 5명 — 이미 읽은 좌석표(seats)를 그대로 쓰면 HGETALL 을 한 번 더 하지 않습니다.
 *  v3.67.4 — 주간 한정 히든은 오픈 시간에 3초마다 이 응답을 부르므로, 같은 해시를 두 번 읽던 것을 줄였습니다.
 *  (응답 모양·값은 그대로 — 좌석표를 두 번 읽어도 같은 값이니까요.) */
async function readTakers(i, seats) {
  const table = seats || await readSeats(i);
  return Object.keys(table).map(function (n) { return { n: Number(n), at: table[n].at }; })
    .filter(function (x) { return x.at > 0; })
    .sort(function (a, b) { return b.at - a.at; })
    .slice(0, 5);
}

/* 취소표 3차 — base(기준 시각)부터 60·110·160초에 3·4·3석 */
function waveState(base, now) {
  const steps = WAVES.map(function (w) {
    return { at: base ? base + w.at : 0, from: w.from, to: w.to, open: !!(base && now >= base + w.at) };
  });
  let openMax = OPEN_SEATS;
  steps.forEach(function (s) { if (s.open) openMax = Math.max(openMax, s.to); });
  return { base: base || 0, steps: steps, openMax: openMax };
}

/* 지금 열려 있는 마지막 좌석 번호 */
async function openMaxAt(i, now) {
  const base = await readBase(i);
  const baseAt = base || (now >= openAt(i) + FALLBACK_BASE_MS ? openAt(i) + FALLBACK_BASE_MS : 0);
  return waveState(baseAt, now).openMax;
}

/* ---------------- 상태 ---------------- */
async function status(device, nowMs, opts) {
  const now = Number(nowMs) || Date.now();
  const cur = curIndex(now);
  const ownerView = !!(opts && opts.owner);
  /* 화면이 보여야 하는 주차 — 예고(19:00)는 '다음 주'가 대상입니다.
   *  월 19:00~20:00 은 아직 cur 가 -1(또는 지난 주)이므로 focus 를 따로 둡니다. */
  let focus = cur;
  if (cur >= 0 && now >= endsAt(cur)) focus = -1;
  if (focus < 0) {
    const nxt = cur + 1;
    if (nxt < WEEKS.length && now >= previewAt(nxt) && now < endsAt(nxt)) focus = nxt;
  }
  const counts = await readCounts();
  const dk = hashDevice(device);
  let mine = 0, seats = {}, base = 0, takers = [];
  if (focus >= 0) {
    mine = await readMine(focus, dk);
    seats = await readSeats(focus);
    base = await readBase(focus);
    const soldNow = Object.keys(seats).length;
    if (!base && soldNow >= OPEN_SEATS) base = openAt(focus) + FALLBACK_BASE_MS;
    if (!base && soldNow < OPEN_SEATS && now >= openAt(focus) + FALLBACK_BASE_MS) base = openAt(focus) + FALLBACK_BASE_MS;
    if (base) takers = await readTakers(focus, seats);
  }
  const ws = focus >= 0 ? waveState(base, now) : waveState(0, now);
  let phase = 'hidden';
  if (focus >= 0) {
    if (now < previewAt(focus)) phase = 'hidden';
    else if (now < openAt(focus)) phase = 'preview';
    else if (now < endsAt(focus)) phase = counts[focus] >= LIMIT ? 'soldout' : 'open';
    else phase = 'hidden';
  }
  const weeks = WEEKS.map(function (w, i) {
    const started = cur >= i;
    const sold = counts[i];
    const out = sold >= LIMIT;
    const mySeat = i === focus ? mine : 0;
    const reveal = ownerView || mySeat > 0 || out;
    return {
      id: w.id,
      seq: i,
      state: !started ? (ownerView ? 'preview' : 'lock') : (out ? (mySeat > 0 ? 'mine' : 'soldout') : (i === focus ? 'now' : 'closed')),
      opensAt: openAt(i),
      previewAt: previewAt(i),
      endsAt: endsAt(i),
      closesAt: closeAt(i),
      sold: sold,
      remaining: Math.max(0, LIMIT - sold),
      openMax: i === focus ? ws.openMax : (out ? LIMIT : OPEN_SEATS),
      mine: mySeat,
      title: reveal ? w.title : '',
      emoji: reveal ? w.emoji : '',
      pin: reveal ? (WEEK_PIN[w.id] || PLAYER_PIN[w.id] || 'pin-secret') : '',
      desc: reveal ? (w.desc || '') : ''
    };
  });
  return {
    ok: true,
    season: SEASON,
    limit: LIMIT,
    openSeats: OPEN_SEATS,
    cancelSeats: LIMIT - OPEN_SEATS,
    now: now,
    owner: ownerView,
    current: cur,
    focus: focus,
    phase: phase,
    visible: phase !== 'hidden',
    mySeq: mine,
    waves: ws.steps.map(function (s) { return { at: s.at, from: s.from, to: s.to, open: s.open }; }),
    base: base || 0,
    takers: takers,
    /* 지금 나간 좌석 번호 — 화면의 1~50 번호판이 이 목록으로 회색/민트를 칠합니다. */
    taken: Object.keys(seats).map(function (n) { return Number(n); }).sort(function (a, b) { return a - b; }),
    weeks: weeks
  };
}

/* ---------------- 좌석 선점 (Lua / 메모리 잠금) ---------------- */
const LUA_CLAIM = [
  "local prev = redis.call('HGET', KEYS[2], ARGV[2])",
  "if prev then return {0, prev} end",
  "local ok = redis.call('HSETNX', KEYS[1], ARGV[1], ARGV[2] .. '|' .. ARGV[3])",
  "if ok == 0 then return {1, ARGV[1]} end",
  "redis.call('HSET', KEYS[2], ARGV[2], ARGV[1])",
  "if ARGV[5] == '1' then redis.call('SET', KEYS[3], ARGV[3], 'NX') end",
  "redis.call('EXPIRE', KEYS[1], ARGV[4])",
  "redis.call('EXPIRE', KEYS[2], ARGV[4])",
  "redis.call('INCR', KEYS[4])",
  "redis.call('EXPIRE', KEYS[4], ARGV[4])",
  "return {2, ARGV[1]}"
].join('\n');

async function atomicClaim(i, n, dk, now) {
  const isLastOpenSeat = n === OPEN_SEATS;
  if (store.backend() === 'redis') {
    try {
      const r = await store.cmd(['EVAL', LUA_CLAIM, '4',
        keySeat(i), keyDev(i), keyBase(i), keyN(i),
        String(n), dk, String(now), String(TTL), isLastOpenSeat ? '1' : '0']);
      const arr = Array.isArray(r) ? r : [];
      const code = Number(arr[0]);
      if (code === 0) return { code: 'mine', seat: clampSeat(arr[1]) };
      if (code === 1) return { code: 'taken', seat: n };
      return { code: 'ok', seat: n };
    } catch (e) {
      return { code: 'error' };
    }
  }
  /* 메모리 백엔드 — 같은 인스턴스 안에서만 유효(로컬 검증용) */
  return memLock('dkw.' + i, async function () {
    const prev = await store.hget(keyDev(i), dk);
    if (clampSeat(prev)) return { code: 'mine', seat: clampSeat(prev) };
    const had = await store.hget(keySeat(i), String(n));
    if (had != null) return { code: 'taken', seat: n };
    await store.hset(keySeat(i), String(n), dk + '|' + now, TTL);
    await store.hset(keyDev(i), dk, String(n), TTL);
    if (isLastOpenSeat) {
      const b = await store.cmd(['GET', keyBase(i)]);
      if (!b) await store.cmd(['SET', keyBase(i), String(now), 'EX', String(TTL), 'NX']);
    }
    await store.incr(keyN(i), TTL);
    return { code: 'ok', seat: n };
  });
}

/* ---------------- 구매(좌석 확정) ----------------
 *  body = { week, seat, device }
 *  실패 코드: bad_week · not_open · early · closed · soldout · need_seat ·
 *             bad_seat · locked_seat · taken · no_device · store_error */
async function claim(body, nowMs) {
  const now = Number(nowMs) || Date.now();
  const i = weekIndex(body && body.week);
  if (i < 0) return { ok: false, status: 400, error: 'bad_week' };
  const cur = curIndex(now);
  if (i > cur) return { ok: false, status: 409, error: 'early', opensAt: openAt(i), now: now };
  if (i < cur) return { ok: false, status: 409, error: 'closed', now: now };
  if (now < openAt(i)) return { ok: false, status: 409, error: 'early', opensAt: openAt(i), now: now };
  if (now >= endsAt(i)) return { ok: false, status: 409, error: 'closed', now: now };
  const dk = hashDevice(body && (body.device || body.deviceId));
  if (!dk) return { ok: false, status: 400, error: 'no_device' };
  const n = clampSeat(body && body.seat);
  if (!n) return { ok: false, status: 400, error: 'need_seat' };

  const openMax = await openMaxAt(i, now);
  if (n > openMax) return { ok: false, status: 409, error: 'locked_seat', seat: n, openMax: openMax, now: now };

  const r = await atomicClaim(i, n, dk, now);
  if (r.code === 'error') return { ok: false, status: 503, error: 'store_error' };
  if (r.code === 'taken') return { ok: false, status: 409, error: 'taken', seat: n, now: now };
  if (r.code === 'mine') return { ok: true, seat: r.seat, week: WEEKS[i].id, mine: true, again: true, now: now };
  /* 관리자 운영 로그 — 누가 아니라 '몇 번석이 언제 나갔는지'만 남깁니다(기기 원문 없음). */
  try {
    await adminlog.add({
      kind: 'system',
      title: '🎫 주간 한정 발권 · ' + WEEKS[i].id + ' #' + r.seat,
      detail: (WEEKS[i].emoji + ' ' + WEEKS[i].title) + ' · ' + (r.seat > OPEN_SEATS ? '취소표' : '정각 ' + OPEN_SEATS + '석') + ' · 0원',
      tags: ['#' + r.seat + '/' + LIMIT]
    });
  } catch (e) {}
  return { ok: true, seat: r.seat, week: WEEKS[i].id, limit: LIMIT, mine: true, now: now };
}

/* ---------------- 입장(대기열) ----------------
 *  화면이 [도전하기]를 누를 때 딱 1번 부릅니다. 기기당 한 번만 세므로 새로고침해도 순번이 늘지 않습니다.
 *  돌려주는 waitMs 는 순번에 비례한 짧은 대기(0.3~2.0초) — 연출이 아니라 '내 순번'에서 나온 값입니다. */
const LUA_ENTER = [
  "local prev = redis.call('HGET', KEYS[1], ARGV[1])",
  "if prev then return {prev, redis.call('HLEN', KEYS[1])} end",
  "local n = redis.call('INCR', KEYS[2])",
  "redis.call('HSET', KEYS[1], ARGV[1], n)",
  "redis.call('EXPIRE', KEYS[1], ARGV[2])",
  "redis.call('EXPIRE', KEYS[2], ARGV[2])",
  "return {n, n}"
].join('\n');

function waitFor(seq) {
  const n = Math.max(1, Number(seq) || 1);
  return Math.max(300, Math.min(2000, 300 + (n - 1) * 25));
}

async function enter(body, nowMs) {
  const now = Number(nowMs) || Date.now();
  const i = weekIndex(body && body.week);
  if (i < 0) return { ok: false, status: 400, error: 'bad_week' };
  const cur = curIndex(now);
  if (i > cur || now < openAt(i)) return { ok: false, status: 409, error: 'not_open', opensAt: openAt(i), now: now };
  if (now >= endsAt(i)) return { ok: false, status: 409, error: 'closed', now: now };
  const dk = hashDevice(body && (body.device || body.deviceId));
  if (!dk) return { ok: false, status: 400, error: 'no_device' };
  let seq = 0, total = 0;
  try {
    if (store.backend() === 'redis') {
      const r = await store.cmd(['EVAL', LUA_ENTER, '2', keyQ(i), keyQ(i) + ':n', dk, String(TTL)]);
      const arr = Array.isArray(r) ? r : [];
      seq = Number(arr[0]) || 0; total = Number(arr[1]) || seq;
    } else {
      seq = await memLock('dkw.q.' + i, async function () {
        const prev = await store.hget(keyQ(i), dk);
        if (clampSeat(prev)) return clampSeat(prev);
        const n = await store.incr(keyQ(i) + ':n', TTL);
        await store.hset(keyQ(i), dk, String(n), TTL);
        return n;
      });
      total = seq;
    }
  } catch (e) {
    return { ok: false, status: 503, error: 'store_error' };
  }
  if (!seq) return { ok: false, status: 503, error: 'store_error' };
  return { ok: true, week: WEEKS[i].id, seq: seq, total: total, ahead: Math.max(0, seq - 1), waitMs: waitFor(seq), now: now };
}

/* ---------------- 관리자 ---------------- */
async function admin(nowMs) {
  const now = Number(nowMs) || Date.now();
  const cur = curIndex(now);
  const counts = await readCounts();
  let seats = {}, base = 0, takers = [];
  if (cur >= 0) {
    seats = await readSeats(cur);
    base = await readBase(cur);
    takers = await readTakers(cur, seats);
  }
  const ws = cur >= 0 ? waveState(base, now) : waveState(0, now);
  return {
    ok: true,
    season: SEASON,
    limit: LIMIT,
    openSeats: OPEN_SEATS,
    now: now,
    current: cur,
    base: base || 0,
    waves: ws.steps,
    openMax: ws.openMax,
    takers: takers,
    weeks: WEEKS.map(function (w, i) {
      return {
        id: w.id, emoji: w.emoji, title: w.title, seq: i,
        opensAt: openAt(i), previewAt: previewAt(i), endsAt: endsAt(i), closesAt: closeAt(i),
        sold: counts[i], remaining: Math.max(0, LIMIT - counts[i]),
        state: cur < i ? 'lock' : (counts[i] >= LIMIT ? 'soldout' : (i === cur ? 'now' : 'closed'))
      };
    })
  };
}

/* 관리자 — 한 주 좌석표(비상 점검용 · 관리자 PIN 전용) */
async function seatsOf(week) {
  const i = weekIndex(week);
  if (i < 0) return { ok: false, status: 400, error: 'bad_week' };
  const seats = await readSeats(i);
  return {
    ok: true, week: WEEKS[i].id, limit: LIMIT,
    seats: Object.keys(seats).map(function (n) { return { n: Number(n), at: seats[n].at }; })
      .sort(function (a, b) { return a.n - b.n; })
  };
}

module.exports = {
  status, claim, enter, admin, seatsOf,
  LIMIT, OPEN_SEATS, SEASON, WEEKS, openAt, previewAt, endsAt, WAVES,
  hashDevice, waitFor
};
