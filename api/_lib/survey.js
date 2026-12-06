/* 딮기 시그널 · 30초 팬 설문 (v3.38.0 · 2026-12-06 ~ 2026-12-20 KST)
 *
 *  POST /api/pop  { kind:'survey', event:'open' | 'done', token, lang, answers:{ q1[], q2, q2text, q3, tr, text } }
 *    · open  = 홈 배너에서 설문 시트를 연 순간 (기기 1대 = 1회, HSETNX 원자적)
 *    · done  = 제출 (기기 1대 = 1회, HSETNX 원자적 · 같은 기기 두 번째는 duplicate:true 로 조용히 성공)
 *    · 접수는 KST 2026-12-06 00:00 ~ 2026-12-20 23:59:59 에만 — 서버가 UTC 로 돌아도 KST 로 판정합니다.
 *
 *  GET /api/config (관리자 PIN) → surveyStats  (aggregate())
 *  POST /api/config { action:'surveyHide', id, hidden } (관리자 PIN) → hide()
 *
 * 저장(모두 익명 · 원문 토큰·IP 는 남기지 않음)
 *   dk:survey:opened  해시  { 기기해시: 열린 시각 }  — 시트 열림(기기 중복 제외)
 *   dk:survey:done    해시  { 기기해시: 제출 시각 }
 *   dk:survey:resp    해시  { 기기해시: JSON }      — 응답 1건 = 1필드 (관리자 목록·숨김·CSV)
 *   dk:survey:counts  해시  { open, done }          — HINCRBY 카운터(화면 빠른 표시용 · 해시 길이와 함께 확인)
 *   dk:survey:rl:{IP해시}   속도 제한 (INCR + EXPIRE 10분)
 *   TTL 90일 — 설문이 끝난 뒤에도 관리자가 결과를 볼 수 있는 만큼만.
 *
 * 개인정보: 기기 토큰은 SHA-256 해시로만 저장하고, IP 는 속도 제한 키의 해시로만 씁니다.
 *           Q4 자유 의견은 팬이 쓴 글 그대로 보관하지만 관리자 화면에서 숨김(복구 가능)이 됩니다.
 */

const crypto = require('crypto');
const store = require('./store');

const START_MS = Date.parse('2026-12-06T00:00:00+09:00');
const END_MS = Date.parse('2026-12-21T00:00:00+09:00');   /* 12-20 23:59:59 KST 까지 = 12-21 00:00 미만 */
const TTL = 90 * 86400;

const KEY_OPENED = 'dk:survey:opened';
const KEY_DONE = 'dk:survey:done';
const KEY_RESP = 'dk:survey:resp';
const KEY_COUNTS = 'dk:survey:counts';
const KEY_RL = 'dk:survey:rl:';

const RATE_WINDOW = 600;    /* 10분 */
const RATE_MAX = 40;        /* open + done 합 40회 — 한 사람이 40번 열어도 충분합니다 */
const TEXT_MAX = 100;
const OTHER_MAX = 60;

const LANG_CODES = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];

/* Q1 — 복수 선택 7개 (고정 option id) */
const Q1_IDS = ['notif', 'cal', 'qcheer', 'vote', 'records', 'video', 'theme'];
/* Q2 — 단일 4개. 화면은 1~3 순서 무작위, 'other' 는 맨 끝. 기본 선택 없음. */
const Q2_IDS = ['report', 'card', 'notifdetail', 'other'];
/* Q3 — 단일 5개. 마지막 'off'(알림을 꺼 두고 있어요) 는 고정. */
const Q3_IDS = ['good', 'toomany', 'more', 'onlysome', 'off'];
/* 번역 체감 — Q4 안의 별도 칩 3개 (별도 필드 tr 로 저장) */
const TR_IDS = ['ok', 'awkward', 'na'];

function pad(n) { return (n < 10 ? '0' : '') + n; }

/* KST 기준 날짜 문자열 */
function kstDate(offsetDays) {
  const d = new Date(Date.now() + 9 * 3600 * 1000 - (Number(offsetDays) || 0) * 86400000);
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}

/* KST 오늘 0시(epoch ms) */
function kstTodayStart(nowMs) {
  const t = Number(nowMs) || Date.now();
  const kst = t + 9 * 3600 * 1000;
  return kst - (kst % 86400000) - 9 * 3600 * 1000;
}

function phase(nowMs) {
  const t = Number(nowMs) || Date.now();
  if (t < START_MS) return 'upcoming';
  if (t >= END_MS) return 'closed';
  return 'open';
}

/* 마감까지 남은 날 (KST 날짜 기준 · 오늘이 마감일이면 0) */
function dday(nowMs) {
  const lastDay = Date.parse('2026-12-20T00:00:00+09:00');
  const days = Math.round((lastDay - kstTodayStart(nowMs)) / 86400000);
  return days < 0 ? 0 : days;
}

function sha(text) {
  return crypto.createHash('sha256').update(String(text)).digest('hex');
}

/* 기기 토큰(앱이 만든 무작위 문자열) → 저장용 익명 해시. 원문은 저장하지 않습니다. */
function hashToken(token) {
  const raw = String(token == null ? '' : token).trim();
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(raw)) return '';
  return sha('dk-sv:' + raw).slice(0, 32);
}

function ipOf(req) {
  const h = (req && req.headers) || {};
  const fwd = String(h['x-forwarded-for'] || h['x-real-ip'] || '').split(',')[0].trim();
  if (fwd) return fwd;
  const sock = req && (req.socket || req.connection);
  return String((sock && (sock.remoteAddress || sock.remoteAddr)) || '');
}

/* 속도 제한 — IP 원문 대신 해시를 키로 씁니다. true = 통과 */
async function rateOk(req) {
  try {
    const ip = ipOf(req);
    if (!ip) return true;
    const n = await store.incr(KEY_RL + sha('dk-sv-ip:' + ip).slice(0, 16), RATE_WINDOW);
    return n <= RATE_MAX;
  } catch (e) {
    return true;   /* 저장소가 없으면 막지 않습니다(설문 접수 우선) */
  }
}

function cleanText(value, max) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function normLang(lang) {
  const code = String(lang == null ? '' : lang).trim().toLowerCase();
  return LANG_CODES.indexOf(code) > -1 ? code : 'unknown';
}

/* 제출 본문 정리 — 서버가 아는 값만 남깁니다. */
function sanitize(body) {
  const a = (body && body.answers) || {};
  const q1 = [];
  if (Array.isArray(a.q1)) {
    a.q1.forEach(function (id) {
      const v = String(id || '').trim();
      if (Q1_IDS.indexOf(v) > -1 && q1.indexOf(v) < 0) q1.push(v);
    });
  }
  const q2 = Q2_IDS.indexOf(String(a.q2 || '').trim()) > -1 ? String(a.q2).trim() : '';
  const q3 = Q3_IDS.indexOf(String(a.q3 || '').trim()) > -1 ? String(a.q3).trim() : '';
  const tr = TR_IDS.indexOf(String(a.tr || '').trim()) > -1 ? String(a.tr).trim() : '';
  return {
    q1: q1,
    q2: q2,
    q2text: q2 === 'other' ? cleanText(a.q2text, OTHER_MAX) : '',
    q3: q3,
    tr: tr,
    text: cleanText(a.text, TEXT_MAX)
  };
}

function valid(answers) {
  const bad = [];
  if (!answers.q2) bad.push('q2');
  if (!answers.q3) bad.push('q3');
  return bad;
}

/* 설문 시트를 열었을 때 — 기기 1대 1회만 '열림'으로 셉니다. */
async function noteOpen(token, lang) {
  const hash = hashToken(token);
  if (!hash) return { ok: false, error: 'bad_token' };
  try {
    const fresh = await store.hsetnx(KEY_OPENED, hash, String(Date.now()), TTL);
    if (fresh) {
      try { await store.hincrby(KEY_COUNTS, 'open', 1, TTL); } catch (e) {}
    }
    return { ok: true, fresh: fresh };
  } catch (e) {
    return { ok: false, error: 'store_error' };
  }
}

/* 제출 — 같은 기기의 두 번째 제출은 저장하지 않고 duplicate:true(성공) 로 답합니다. */
async function submit(token, lang, body) {
  if (phase() !== 'open') return { ok: false, error: 'closed' };
  const hash = hashToken(token);
  if (!hash) return { ok: false, error: 'bad_token' };
  const answers = sanitize(body);
  const bad = valid(answers);
  if (bad.length) return { ok: false, error: 'answer_required', fields: bad };

  let fresh = false;
  try {
    fresh = await store.hsetnx(KEY_DONE, hash, String(Date.now()), TTL);
  } catch (e) {
    return { ok: false, error: 'store_error' };
  }
  if (!fresh) return { ok: true, duplicate: true, id: hash.slice(0, 10) };

  const rec = {
    at: new Date().toISOString(),
    lang: normLang(lang),
    q1: answers.q1,
    q2: answers.q2,
    q2text: answers.q2text,
    q3: answers.q3,
    tr: answers.tr,
    text: answers.text,
    hidden: false
  };

  try {
    await store.hset(KEY_RESP, hash, JSON.stringify(rec), TTL);
    try { await store.hincrby(KEY_COUNTS, 'done', 1, TTL); } catch (e) {}
    /* 비콘(open)이 유실된 기기도 열림으로 채워 완료율이 100%를 넘지 않게 합니다. */
    try {
      const wasOpen = await store.hsetnx(KEY_OPENED, hash, String(Date.now()), TTL);
      if (wasOpen) { try { await store.hincrby(KEY_COUNTS, 'open', 1, TTL); } catch (e) {} }
    } catch (e) {}
  } catch (e) {
    /* 레코드를 못 쓰면 '완료' 표시를 되돌려 다시 시도할 수 있게 합니다. */
    try { await store.hdel(KEY_DONE, hash); } catch (e2) {}
    return { ok: false, error: 'store_error' };
  }
  return { ok: true, duplicate: false, id: hash.slice(0, 10), at: rec.at };
}

function parseRec(raw, hash) {
  try {
    const r = JSON.parse(raw);
    if (!r || typeof r !== 'object') return null;
    return {
      id: String(hash).slice(0, 10),
      at: r.at ? String(r.at) : null,
      lang: normLang(r.lang),
      q1: Array.isArray(r.q1) ? r.q1.filter(function (x) { return Q1_IDS.indexOf(x) > -1; }) : [],
      q2: Q2_IDS.indexOf(String(r.q2 || '')) > -1 ? String(r.q2) : '',
      q2text: cleanText(r.q2text, OTHER_MAX),
      q3: Q3_IDS.indexOf(String(r.q3 || '')) > -1 ? String(r.q3) : '',
      tr: TR_IDS.indexOf(String(r.tr || '')) > -1 ? String(r.tr) : '',
      text: cleanText(r.text, TEXT_MAX),
      hidden: r.hidden === true
    };
  } catch (e) { return null; }
}

function tally(records, field) {
  return function (ids) {
    return ids.map(function (id) {
      let n = 0;
      records.forEach(function (r) {
        if (field === 'q1') { if (r.q1.indexOf(id) > -1) n++; }
        else if (r[field] === id) n++;
      });
      return { id: id, n: n };
    });
  };
}

/* 관리자 집계 — 응답 레코드가 기준입니다(숫자가 어긋나지 않게). */
async function aggregate() {
  const now = Date.now();
  let respRaw = {}, openedRaw = {}, doneRaw = {}, countsRaw = {};
  try {
    const rows = await Promise.all([
      store.hgetall(KEY_RESP), store.hgetall(KEY_OPENED), store.hgetall(KEY_DONE), store.hgetall(KEY_COUNTS)
    ]);
    respRaw = rows[0] || {}; openedRaw = rows[1] || {}; doneRaw = rows[2] || {}; countsRaw = rows[3] || {};
  } catch (e) {
    return {
      ok: false, error: 'store_error', phase: phase(now), dday: dday(now),
      window: { start: '2026-12-06T00:00:00+09:00', end: '2026-12-20T23:59:59+09:00' },
      opened: null, done: null, doneRate: null
    };
  }

  const records = [];
  Object.keys(respRaw).forEach(function (h) {
    const r = parseRec(respRaw[h], h);
    if (r) records.push(r);
  });
  /* 최신 제출이 먼저 (목록·CSV 공통) */
  records.sort(function (a, b) { return String(b.at || '').localeCompare(String(a.at || '')); });

  const done = records.length;
  const openedKeys = Object.keys(openedRaw).length;
  const opened = Math.max(openedKeys, done);

  const count = function (ids, field) {
    const rows = tally(records, field)(ids);
    return rows.map(function (r) {
      return { id: r.id, n: r.n, pct: done ? Math.round((r.n / done) * 1000) / 10 : null };
    });
  };

  /* 번역 체감 — 칩별 + 언어별 */
  const trRows = TR_IDS.map(function (id) {
    let n = 0;
    records.forEach(function (r) { if (r.tr === id) n++; });
    return { id: id, n: n, pct: done ? Math.round((n / done) * 1000) / 10 : null };
  });
  const trTotal = records.filter(function (r) { return !!r.tr; }).length;
  const trByLang = {};
  records.forEach(function (r) {
    if (!r.tr) return;
    const key = r.lang;
    if (!trByLang[key]) trByLang[key] = { lang: key, total: 0, ok: 0, awkward: 0, na: 0, text: 0 };
    trByLang[key].total++;
    trByLang[key][r.tr]++;
    if (r.text) trByLang[key].text++;
  });
  const trLangRows = Object.keys(trByLang).map(function (k) { return trByLang[k]; })
    .sort(function (a, b) { return b.total - a.total || (a.lang < b.lang ? -1 : 1); });

  /* 언어 분포 */
  const langCount = {};
  records.forEach(function (r) { langCount[r.lang] = (langCount[r.lang] || 0) + 1; });

  /* Q3 — '꺼 둠(off)' 을 뺀 비율도 함께 (알림 개편 근거) */
  const q3 = count(Q3_IDS, 'q3');
  const q3Active = done - (q3.filter(function (r) { return r.id === 'off'; })[0] || {}).n;
  q3.forEach(function (r) {
    r.pctActive = q3Active ? Math.round((r.n / q3Active) * 1000) / 10 : null;
  });

  const texts = records.filter(function (r) { return !!r.text; }).map(function (r) {
    return { id: r.id, text: r.text, lang: r.lang, at: r.at, tr: r.tr, q2: r.q2, hidden: r.hidden };
  });
  const textAll = texts.length;
  const textsVisible = texts.filter(function (r) { return !r.hidden; });

  return {
    ok: true,
    version: '3.38.0',
    phase: phase(now),
    serverNow: new Date(now).toISOString(),
    window: {
      start: '2026-12-06T00:00:00+09:00',
      end: '2026-12-20T23:59:59+09:00',
      days: 15
    },
    dday: dday(now),
    startedToday: kstTodayStart(now) >= START_MS,
    opened: opened,
    done: done,
    doneRate: opened ? Math.round((done / opened) * 100) : null,
    counts: { open: Number(countsRaw.open || 0), done: Number(countsRaw.done || 0) },
    unique: { opened: openedKeys, done: Object.keys(doneRaw).length },
    q1: count(Q1_IDS, 'q1'),
    q2: count(Q2_IDS, 'q2'),
    q3: q3,
    q3Active: q3Active,
    tr: { total: trTotal, items: trRows, byLang: trLangRows },
    byLang: langCount,
    texts: textsVisible,
    textTotal: textAll,
    textHidden: textAll - textsVisible.length,
    /* CSV 내보내기용 응답 전체(관리자 PIN 응답에만) — 익명 ID 는 짧은 해시, 숨김 의견의 글은 비웁니다. */
    responses: records.map(function (r) {
      return {
        id: r.id, at: r.at, lang: r.lang, q1: r.q1, q2: r.q2, q2text: r.q2text,
        q3: r.q3, tr: r.tr, text: r.hidden ? '' : r.text, hidden: r.hidden
      };
    }),
    /* 앱이 보낼 수 있는 값 — 관리자 화면이 라벨을 붙일 때 씁니다. */
    ids: { q1: Q1_IDS, q2: Q2_IDS, q3: Q3_IDS, tr: TR_IDS, langs: LANG_CODES }
  };
}

/* 자유 의견 숨김/복구 — 되돌릴 수 있습니다(레코드의 hidden 만 바꿉니다). */
async function hide(id, hidden) {
  const want = String(id == null ? '' : id).trim().toLowerCase();
  if (!/^[0-9a-f]{6,32}$/.test(want)) return { ok: false, error: 'bad_id' };
  let all = {};
  try { all = await store.hgetall(KEY_RESP); } catch (e) { return { ok: false, error: 'store_error' }; }
  const hits = Object.keys(all).filter(function (h) { return h.indexOf(want) === 0; });
  if (hits.length !== 1) return { ok: false, error: hits.length ? 'ambiguous_id' : 'not_found' };
  const hash = hits[0];
  let rec = null;
  try { rec = JSON.parse(all[hash]); } catch (e) { return { ok: false, error: 'not_found' }; }
  if (!rec || typeof rec !== 'object') return { ok: false, error: 'not_found' };
  rec.hidden = hidden !== false;
  try {
    await store.hset(KEY_RESP, hash, JSON.stringify(rec), TTL);
  } catch (e) {
    return { ok: false, error: 'store_error' };
  }
  return { ok: true, id: hash.slice(0, 10), hidden: rec.hidden };
}

module.exports = {
  START_MS, END_MS, TTL,
  KEY_OPENED, KEY_DONE, KEY_RESP, KEY_COUNTS,
  Q1_IDS, Q2_IDS, Q3_IDS, TR_IDS, LANG_CODES, TEXT_MAX,
  kstDate, kstTodayStart, phase, dday, hashToken, normLang, sanitize, valid,
  rateOk, noteOpen, submit, aggregate, hide
};
