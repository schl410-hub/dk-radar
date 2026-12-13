/* 📋 팬 자유게시판 저장소·검증 (v3.67.0)
 *
 *  팬 응원 안의 `📋 자유게시판` — 선수와 상관없는 팬 공용 게시판입니다.
 *  앱(api/cheer.js)은 HTTP 만 담당하고, 검증·저장·집계는 여기 한 곳에 모읍니다.
 *  ⚠️ Hobby 서버리스 함수 12개 한도 때문에 새 함수를 만들지 않고 /api/cheer 에 얹었습니다
 *     (`?board=1` GET · `action:'boardPost' | 'boardComment' | 'boardLike' | 'boardReport' | 'boardDelete'`).
 *
 *  저장 구조 (Upstash Redis · 로컬은 메모리)
 *   dk:board:z          ZSET  id → 작성 시각(ms)        · 최신순(목록 1회 = ZREVRANGE + HMGET)
 *   dk:board:h          HASH  id → 글 JSON (분류·제목·본문·닉네임·태그·칭호·언어·♥·댓글 수·기록)
 *   dk:board:cm:{id}    HASH  댓글id → 댓글 JSON         (글을 펼칠 때만 읽습니다)
 *   dk:board:c          HASH  분류 → 공개 글 수 (all · game · solo · guide · talk)
 *   dk:board:t:{날짜}   HASH  'n' → 그날 새 글 수 (TTL 3일)
 *   dk:board:au         HASH  기기해시 → 1               (HLEN = 이 게시판에 글을 남긴 팬 수)
 *   dk:board:hl:{id}    HASH  기기해시 → 1               · ♥ 중복 방지(90일)
 *   dk:board:cd:p:d|i   SET NX EX 30 · 글쓰기 1분 30초 쿨다운(기기·IP)
 *   dk:board:cd:c:{기기} SET NX EX 10 · 댓글 10초 쿨다운
 *   dk:board:pid:{해시}  GET  글 등록 멱등키(재전송에 같은 결과)
 *   dk:cheer:reports · dk:cheer:rq  ← 신고는 기존 검토함을 그대로 씁니다(section:'board')
 *        · 신고 3건이면 자동 임시 숨김(공개 글 수 −1) — 응원·첫인상·맛집과 같은 규칙
 *
 *  대역폭: 목록은 최근 글만(ZREVRANGE 0~199 안에서 cat·limit 만큼) 돌려주고, 댓글은 펼칠 때 한 번만 읽습니다.
 *  개인정보: 기기 토큰·IP 는 SHA-256 해시만 저장하고 응답에 싣지 않습니다.
 */
const crypto = require('crypto');
const store = require('./store');

/* cheer.js 를 함수 안에서 불러 순환 참조를 피합니다 — 같은 검증·해시·언어 판별을 그대로 재사용합니다. */
function C() { return require('./cheer'); }

const BD_CATS = ['game', 'solo', 'guide', 'talk'];       /* 경기소감 · 솔랭 · 공략 · 잡담 */
const BD_CAT_LABEL = { all: '전체', game: '경기소감', solo: '솔랭', guide: '공략', talk: '잡담' };

const BD_TITLE_MAX = 60;
const BD_TEXT_MAX = 600;
const BD_CMT_MAX = 200;
const BD_PAGE = 10;
const BD_PAGE_MAX = 20;
const BD_SCAN = 200;              /* 목록은 최근 200건 안에서만 훑습니다(대역폭 상한) */
const BD_CMT_SHOW = 50;           /* 펼친 글에서 보여 줄 최근 댓글 수 */
const BD_COOLDOWN_POST = 30;
const BD_COOLDOWN_CMT = 10;
const BD_REPORT_HIDE_AT = 3;
const BD_CMT_TTL = 0;             /* 댓글 해시는 글과 함께 남깁니다(TTL 없음) */

/* 🏆 기록 첨부 — 게임 탭에서 저장된 내 최고 기록(가벼운 객체만) */
const BD_GAMES = ['ticketing', 'goods'];
const BD_MODES = ['practice', 'real', 'chaos', 'easy', 'hell'];
const BD_REC_SEC_MAX = 999.9;
const BD_REC_RANK_MAX = 99999;

const K = {
  z: 'dk:board:z',
  h: 'dk:board:h',
  cm: function (id) { return 'dk:board:cm:' + id; },
  counts: 'dk:board:c',
  today: function (d) { return 'dk:board:t:' + d; },
  authors: 'dk:board:au',
  heart: function (id) { return 'dk:board:hl:' + id; },
  cdPost: function (who) { return 'dk:board:cd:p:' + who; },
  cdCmt: function (dev) { return 'dk:board:cd:c:' + dev; },
  idem: function (h) { return 'dk:board:pid:' + h; },
  /* 신고 검토함은 FAN CHEER 와 같은 저장소를 씁니다(관리자 화면이 한 곳에서 봅니다). */
  reports: 'dk:cheer:reports',
  reportOrder: 'dk:cheer:rq'
};

function nowISO() { return new Date().toISOString(); }

/* ---------- 작은 도우미 ---------- */

/* #태그(3~4자리 숫자) · 칭호 ID — 응원 글과 같은 규칙 */
function cleanTag(raw) {
  const v = String(raw == null ? '' : raw).replace(/[^0-9]/g, '').slice(0, 4);
  return /^\d{3,4}$/.test(v) ? v : '';
}
const TITLE_ID_RE = /^(?:t\d{3}|s101|W\d{2})$/;
function cleanTitleId(raw) {
  let v = String(raw == null ? '' : raw).trim();
  if (v === 't101') v = 's101';
  return TITLE_ID_RE.test(v) ? v : '';
}
function cleanBadgeText(raw) {
  return String(raw == null ? '' : raw)
    .replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
}
function normCat(v, fallback) {
  const c = String(v || '').toLowerCase();
  return BD_CATS.indexOf(c) > -1 ? c : String(fallback || 'talk');
}

/* 제목 — 한 줄 · 2~60자 · 링크/금칙어는 본문과 같은 규칙 */
function checkTitle(raw) {
  const s = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
  if (!s) return { ok: false, error: 'empty_title' };
  const n = Array.from(s).length;
  if (n < 2) return { ok: false, error: 'title_short' };
  if (n > BD_TITLE_MAX) return { ok: false, error: 'title_length', max: BD_TITLE_MAX };
  const chk = C().checkText(s, 'cheer');   /* 링크·금칙어 검사만 빌려 씁니다(길이는 아래에서 다시) */
  if (!chk.ok && chk.error === 'link') return { ok: false, error: 'link' };
  if (!chk.ok && chk.error === 'word') return { ok: false, error: 'word' };
  return { ok: true, title: s };
}

function checkBody(raw, max) {
  const cap = Number(max) || BD_TEXT_MAX;
  let s = C().clean(raw).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!s) return { ok: false, error: 'empty' };
  const n = Array.from(s).length;
  if (n > cap) return { ok: false, error: 'length', max: cap };
  const chk = C().checkText(s, 'cheer');
  if (!chk.ok) return { ok: false, error: chk.error, max: cap };
  return { ok: true, text: s };
}

/* 🏆 기록 — 게임·모드·초·순위만(사진·추가 정보 없음 · Redis 용량 최소) */
function checkRecord(raw) {
  if (!raw || typeof raw !== 'object') return { ok: true, record: null };
  const game = String(raw.game || '').toLowerCase();
  if (BD_GAMES.indexOf(game) < 0) return { ok: true, record: null };
  const mode = String(raw.mode || '').toLowerCase();
  const sec = Math.round(Number(raw.sec) * 10) / 10;
  if (!(sec > 0) || sec > BD_REC_SEC_MAX) return { ok: true, record: null };
  const rank = Math.floor(Number(raw.rank) || 0);
  const rec = { game: game, mode: BD_MODES.indexOf(mode) > -1 ? mode : '', sec: sec };
  if (rank > 0 && rank <= BD_REC_RANK_MAX) rec.rank = rank;
  return { ok: true, record: rec };
}

function pub(rec) {
  return {
    id: rec.id,
    cat: BD_CATS.indexOf(rec.cat) > -1 ? rec.cat : 'talk',
    title: rec.title,
    text: rec.text,
    ts: rec.ts,
    nick: rec.nick || null,
    tag: cleanTag(rec.tag),
    titleId: cleanTitleId(rec.titleId) || null,
    badgeText: cleanBadgeText(rec.badgeText),
    lang: rec.lang || 'ko',
    hearts: Number(rec.hearts) || 0,
    cc: Number(rec.cc) || 0,
    record: rec.record || null
  };
}

function pubComment(rec) {
  return {
    id: rec.id,
    nick: rec.nick || null,
    tag: cleanTag(rec.tag),
    titleId: cleanTitleId(rec.titleId) || null,
    badgeText: cleanBadgeText(rec.badgeText),
    text: rec.text,
    ts: rec.ts,
    lang: rec.lang || 'ko'
  };
}

async function readPost(id) {
  const key = String(id || '');
  if (!/^[0-9a-f]{8,24}$/.test(key)) return null;
  const raw = await store.hget(K.h, key);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

async function bumpCount(cat, delta) {
  try {
    await store.hincrby(K.counts, cat, delta);
    await store.hincrby(K.counts, 'all', delta);
  } catch (e) { /* 집계를 못 바꿔도 글 상태는 그대로 */ }
}

async function bumpToday(ts, delta) {
  try { await store.hincrby(K.today(C().kstDate(ts)), 'n', delta, 3 * 86400); } catch (e) {}
}

async function counts() {
  let raw = {};
  let today = 0;
  let fans = 0;
  try { raw = (await store.hgetall(K.counts)) || {}; } catch (e) { raw = {}; }
  try {
    const t = (await store.hgetall(K.today(C().kstDate()))) || {};
    today = Math.max(0, Number(t.n) || 0);
  } catch (e) { today = 0; }
  try { fans = Math.max(0, Number(await store.cmd(['HLEN', K.authors])) || 0); } catch (e) { fans = 0; }
  const out = { all: Math.max(0, Number(raw.all) || 0), today: today, fans: fans };
  BD_CATS.forEach(function (c) { out[c] = Math.max(0, Number(raw[c]) || 0); });
  return out;
}

/* ---------- 목록 ---------- */
async function list(input) {
  const catIn = String(input.cat || 'all').toLowerCase();
  const cat = catIn === 'all' || BD_CATS.indexOf(catIn) > -1 ? catIn : 'all';
  const offset = Math.max(0, Math.min(1000, Number(input.offset) || 0));
  const limit = Math.max(1, Math.min(BD_PAGE_MAX, Number(input.limit) || BD_PAGE));

  /* 최근 글만 훑습니다 — 전체 ZSET 이 커져도 한 번에 읽는 양은 BD_SCAN 으로 묶입니다. */
  const end = Math.min(BD_SCAN - 1, offset + limit * 4);
  let rows = [];
  try { rows = await store.zrevrange(K.z, 0, end); } catch (e) { rows = []; }
  const ids = rows.map(function (r) { return r.member; });
  let raws = [];
  if (ids.length) {
    try { raws = await store.hmget(K.h, ids); } catch (e) { raws = []; }
  }
  const items = [];
  let skipped = 0;
  let seenAll = 0;
  for (let i = 0; i < ids.length; i++) {
    if (!raws[i]) continue;
    let rec = null;
    try { rec = JSON.parse(raws[i]); } catch (e) { continue; }
    if (!rec || rec.status !== 'active') continue;
    seenAll++;
    if (cat !== 'all' && rec.cat !== cat) continue;
    if (skipped < offset) { skipped++; continue; }
    items.push(pub(rec));
    if (items.length >= limit) break;
  }
  const c = await counts();
  return {
    ok: true,
    cat: cat,
    offset: offset,
    limit: limit,
    total: cat === 'all' ? c.all : c[cat],
    counts: c,
    today: c.today,
    fans: c.fans,
    items: items,
    remaining: Math.max(0, (cat === 'all' ? c.all : c[cat]) - offset - items.length),
    scanned: seenAll
  };
}

/* ---------- 한 글 + 댓글(펼칠 때 한 번만) ---------- */
async function detail(input) {
  const rec = await readPost(input.id);
  if (!rec || rec.status !== 'active') return { ok: false, error: 'not_found', status: 404 };
  let raws = {};
  try { raws = (await store.hgetall(K.cm(rec.id))) || {}; } catch (e) { raws = {}; }
  const list = Object.keys(raws).map(function (k) {
    try { return JSON.parse(raws[k]); } catch (e) { return null; }
  }).filter(function (x) { return x && x.status === 'active'; })
    .sort(function (a, b) { return (Number(a.ts) || 0) - (Number(b.ts) || 0); });
  const comments = list.slice(-BD_CMT_SHOW).map(pubComment);
  return { ok: true, post: pub(rec), comments: comments, cc: list.length, hidden: Math.max(0, list.length - comments.length) };
}

/* ---------- 글쓰기 ---------- */
async function create(input) {
  const cat = normCat(input.cat, 'talk');
  const nick = C().checkNick(input.nick, C().NICK_MAX, { owner: !!input.owner });
  if (!nick.ok) return { ok: false, error: nick.error, status: 400 };
  const title = checkTitle(input.title);
  if (!title.ok) return { ok: false, error: title.error, status: 400, max: title.max || BD_TITLE_MAX };
  const body = checkBody(input.text, BD_TEXT_MAX);
  if (!body.ok) return { ok: false, error: body.error, status: 400, max: body.max || BD_TEXT_MAX };
  const recChk = checkRecord(input.record);

  const deviceHash = input.deviceHash || C().hash('anon-device');
  const ipHash = input.ipHash || C().hash('anon-ip');
  const ts = Date.now();

  /* 멱등키 — 같은 요청이 두 번 와도 글은 하나만 */
  let idemKey = '';
  if (input.idem) {
    idemKey = K.idem(C().hash('bidem:' + String(input.idem).slice(0, 140)));
    const got = await store.setNX(idemKey, '1', 600);
    if (!got) {
      const prev = await store.getJSON(idemKey);
      if (prev && prev.item) return { ok: true, duplicate: true, item: prev.item, counts: await counts() };
      return { ok: false, error: 'pending', status: 409, retry: 2 };
    }
  }

  /* 쿨다운 — IP 먼저, 기기 다음(응원 글쓰기와 같은 방식 · 게시판은 조금 짧게 30초) */
  const ipGot = await store.setNX(K.cdPost('i:' + ipHash), '1', BD_COOLDOWN_POST);
  if (!ipGot) return { ok: false, error: 'cooldown', status: 429, retry: BD_COOLDOWN_POST };
  const devGot = await store.setNX(K.cdPost('d:' + deviceHash), '1', BD_COOLDOWN_POST);
  if (!devGot) return { ok: false, error: 'cooldown', status: 429, retry: BD_COOLDOWN_POST };

  const editToken = crypto.randomBytes(18).toString('base64url');
  const rec = {
    id: crypto.randomBytes(8).toString('hex'),
    cat: cat,
    title: title.title,
    text: body.text,
    nick: nick.nick,
    lang: C().normLang(input.lang),
    ts: ts,
    hearts: 0,
    cc: 0,
    status: 'active',
    dev: deviceHash,
    editHash: C().hash('bedit:' + editToken),
    createdAt: nowISO()
  };
  if (nick.nick) {
    const tg = cleanTag(input.tag);
    const tid = cleanTitleId(input.titleId);
    const bt = cleanBadgeText(input.badgeText);
    if (tg) rec.tag = tg;
    if (tid) rec.titleId = tid;
    if (bt) rec.badgeText = bt;
  }
  if (recChk.record) rec.record = recChk.record;

  await store.hset(K.h, rec.id, JSON.stringify(rec));
  await store.zadd(K.z, ts, rec.id);
  await bumpCount(cat, 1);
  await bumpToday(ts, 1);
  try { await store.hset(K.authors, deviceHash, '1'); } catch (e) {}

  const out = { ok: true, item: pub(rec), editToken: editToken, counts: await counts() };
  if (idemKey) { try { await store.setJSON(idemKey, { item: out.item, at: nowISO() }, 600); } catch (e) {} }
  return out;
}

/* ---------- 댓글 ---------- */
async function comment(input) {
  const rec = await readPost(input.id);
  if (!rec || rec.status !== 'active') return { ok: false, error: 'not_found', status: 404 };
  const nick = C().checkNick(input.nick, C().NICK_MAX, { owner: !!input.owner });
  if (!nick.ok) return { ok: false, error: nick.error, status: 400 };
  const body = checkBody(input.text, BD_CMT_MAX);
  if (!body.ok) return { ok: false, error: body.error, status: 400, max: body.max || BD_CMT_MAX };

  const deviceHash = input.deviceHash || C().hash('anon-device');
  const ts = Date.now();
  const got = await store.setNX(K.cdCmt(deviceHash), '1', BD_COOLDOWN_CMT);
  if (!got) return { ok: false, error: 'cooldown', status: 429, retry: BD_COOLDOWN_CMT };

  const c = {
    id: crypto.randomBytes(6).toString('hex'),
    text: body.text,
    nick: nick.nick,
    lang: C().normLang(input.lang),
    ts: ts,
    status: 'active',
    dev: deviceHash
  };
  if (nick.nick) {
    const tg = cleanTag(input.tag);
    const tid = cleanTitleId(input.titleId);
    const bt = cleanBadgeText(input.badgeText);
    if (tg) c.tag = tg;
    if (tid) c.titleId = tid;
    if (bt) c.badgeText = bt;
  }
  await store.hset(K.cm(rec.id), c.id, JSON.stringify(c), BD_CMT_TTL || undefined);
  rec.cc = Math.max(0, Number(rec.cc) || 0) + 1;
  await store.hset(K.h, rec.id, JSON.stringify(rec));
  return { ok: true, comment: pubComment(c), cc: rec.cc, post: pub(rec) };
}

/* ---------- ♥ 좋아요(기기 1회 · 다시 누르면 취소) ---------- */
async function like(id, deviceHash) {
  const rec = await readPost(id);
  if (!rec || rec.status !== 'active') return { ok: false, error: 'not_found', status: 404 };
  const dev = deviceHash || C().hash('anon-device');
  const had = await store.hget(K.heart(rec.id), dev);
  let on;
  if (had) {
    await store.hdel(K.heart(rec.id), dev);
    rec.hearts = Math.max(0, (Number(rec.hearts) || 0) - 1);
    on = false;
  } else {
    await store.hset(K.heart(rec.id), dev, '1', 90 * 86400);
    rec.hearts = (Number(rec.hearts) || 0) + 1;
    on = true;
  }
  await store.hset(K.h, rec.id, JSON.stringify(rec));
  return { ok: true, id: rec.id, on: on, hearts: rec.hearts };
}

/* ---------- 신고 — 기존 검토함(dk:cheer:reports)에 section:'board' 로 쌓입니다 ---------- */
async function readReportDoc(id) {
  const raw = await store.hget(K.reports, id);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

async function report(input) {
  const rec = await readPost(input.id);
  if (!rec || rec.status === 'deleted') return { ok: false, error: 'not_found', status: 404 };
  const reason = C().checkReason(input.reason, input.detail);
  if (!reason.ok) return { ok: false, error: reason.error, status: 400 };

  const dev = input.deviceHash || C().hash('anon-device');
  const ip = input.ipHash || C().hash('anon-ip');
  const marks = [C().hash('d:' + dev), C().hash('i:' + ip)];

  let doc = await readReportDoc(rec.id);
  if (!doc) {
    doc = {
      id: rec.id,
      player: '',
      snapshot: {
        section: 'board',
        nick: rec.nick || '',
        title: rec.title,
        body: rec.text,
        cat: rec.cat,
        text: rec.title + ' · ' + String(rec.text || '').replace(/\s+/g, ' ').slice(0, 120),
        ts: rec.ts,
        lang: rec.lang || 'ko',
        kind: 'board'
      },
      reasons: [],
      devices: [],
      count: 0,
      status: 'pending',
      firstAt: nowISO(),
      lastAt: nowISO()
    };
  }
  const dup = (doc.devices || []).some(function (m) { return marks.indexOf(m) > -1; });
  if (dup) return { ok: true, duplicate: true, count: Number(doc.count) || 0 };

  doc.devices = (doc.devices || []).concat(marks).slice(-40);
  doc.reasons = (doc.reasons || []).concat([{ reason: reason.reason, detail: reason.detail, at: nowISO() }]).slice(-20);
  doc.count = doc.reasons.length;
  doc.lastAt = nowISO();

  if (doc.count >= BD_REPORT_HIDE_AT && rec.status === 'active') {
    rec.status = 'hidden';
    rec.hiddenBy = 'report';
    rec.hiddenAt = nowISO();
    await store.hset(K.h, rec.id, JSON.stringify(rec));
    await bumpCount(rec.cat, -1);
    await bumpToday(rec.ts, -1);
    doc.status = 'hidden';
    doc.hiddenAt = rec.hiddenAt;
  } else if (doc.status === 'pending' || doc.status === 'hidden') {
    doc.status = rec.status === 'hidden' ? 'hidden' : 'pending';
  }

  await store.hset(K.reports, rec.id, JSON.stringify(doc));
  await store.zadd(K.reportOrder, Date.parse(doc.lastAt) || Date.now(), rec.id);
  return { ok: true, duplicate: false, count: doc.count, hidden: rec.status === 'hidden' };
}

/* ---------- 작성자 본인 삭제(editToken) ---------- */
async function authorDelete(id, token) {
  const rec = await readPost(id);
  if (!rec) return { ok: false, error: 'not_found', status: 404 };
  if (!rec.editHash || C().hash('bedit:' + String(token || '')) !== rec.editHash) {
    return { ok: false, error: 'token', status: 403 };
  }
  if (rec.status === 'deleted') return { ok: false, error: 'not_found', status: 404 };
  const wasActive = rec.status === 'active';
  rec.status = 'deleted';
  rec.deletedBy = 'author';
  rec.deletedAt = nowISO();
  await store.hset(K.h, rec.id, JSON.stringify(rec));
  if (wasActive) {
    await bumpCount(rec.cat, -1);
    await bumpToday(rec.ts, -1);
  }
  try { await store.del(K.cm(rec.id)); } catch (e) {}
  return { ok: true, id: rec.id, status: 'deleted' };
}

/* ---------- 관리자(PIN) — 하드 삭제 · 신고 복구 ---------- */
async function adminDelete(id) {
  const rec = await readPost(id);
  if (!rec) return { ok: false, error: 'not_found', status: 404 };
  const wasActive = rec.status === 'active';
  if (wasActive) {
    await bumpCount(rec.cat, -1);
    await bumpToday(rec.ts, -1);
  }
  await store.hdel(K.h, rec.id);
  await store.zrem(K.z, rec.id);
  try { await store.del(K.cm(rec.id)); } catch (e) {}
  return { ok: true, id: rec.id, nick: rec.nick || '', text: String(rec.title || '') };
}

async function adminRestore(id) {
  const rec = await readPost(id);
  if (!rec) return { ok: false, error: 'not_found', status: 404 };
  if (rec.status === 'hidden') {
    rec.status = 'active';
    delete rec.hiddenBy;
    delete rec.hiddenAt;
    rec.restoredAt = nowISO();
    await store.hset(K.h, rec.id, JSON.stringify(rec));
    await bumpCount(rec.cat, 1);
    await bumpToday(rec.ts, 1);
  }
  return { ok: true, id: rec.id, nick: rec.nick || '', text: String(rec.title || '') };
}

/* 관리자 — '팬 N명'(글을 남긴 기기 수)과 오늘 새 글 버킷만 비웁니다.
 *  글·댓글은 그대로 두므로, 검증용 기기가 섞였을 때 되돌리는 용도입니다(글이 없을 때 쓰세요). */
async function adminResetStats() {
  let posts = 0;
  try { posts = Math.max(0, Number((await store.hgetall(K.counts)).all) || 0); } catch (e) { posts = 0; }
  try { await store.del(K.authors); } catch (e) {}
  try { await store.del(K.today(C().kstDate())); } catch (e) {}
  if (posts > 0) {
    /* 글이 남아 있으면 '팬 N명'이 0으로 보이지 않게 지금 있는 글의 작성 기기를 다시 채웁니다. */
    try {
      const rows = await store.zrevrange(K.z, 0, 399);
      const ids = rows.map(function (r) { return r.member; });
      if (ids.length) {
        const raws = await store.hmget(K.h, ids);
        for (let i = 0; i < ids.length; i++) {
          if (!raws[i]) continue;
          let rec = null;
          try { rec = JSON.parse(raws[i]); } catch (e) { continue; }
          if (rec && rec.status === 'active' && rec.dev) {
            try { await store.hset(K.authors, rec.dev, '1'); } catch (e) {}
          }
        }
      }
    } catch (e) {}
  }
  return { ok: true, posts: posts, counts: await counts() };
}

/* cheer.js resolve() 가 신고 검토함의 board 문서를 처리할 때 부릅니다. */
async function adminResolve(id, action) {
  if (action === 'restore') return adminRestore(id);
  if (action === 'delete') return adminDelete(id);
  return { ok: false, error: 'action', status: 400 };
}

module.exports = {
  BD_CATS, BD_CAT_LABEL, BD_TITLE_MAX, BD_TEXT_MAX, BD_CMT_MAX, BD_PAGE, BD_PAGE_MAX,
  BD_GAMES, BD_MODES, BD_REPORT_HIDE_AT, BD_CMT_TTL,
  list, detail, create, comment, like, report, authorDelete,
  adminDelete, adminRestore, adminResolve, adminResetStats, counts, readPost, pub, pubComment,
  checkTitle, checkRecord, normCat, cleanTag, cleanTitleId
};
