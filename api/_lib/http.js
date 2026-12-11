/* 공통 HTTP·시간 유틸 (Vercel Serverless Function, CommonJS) */

/* v3.61.1 — 공개 읽기 GET 응답만 CDN(Vercel Edge) 캐시를 태깁니다.
 *  · public: 공유 캐시 · s-maxage: CDN 보관 초 · stale-while-revalidate: 만료 뒤 재검증 동안 내줄 수 있는 초
 *  · 지우기·개인 데이터·POST 응답은 그대로 no-store 입니다(publicCache 를 부르지 않으면 예전 그대로).
 *  · ?refresh=1 은 캐시를 건너뛰는 뜻이라 CDN 에도 저장하지 않습니다. */
const PUBLIC_CACHE = {
  config: 'public, s-maxage=45, stale-while-revalidate=120',
  solo: 'public, s-maxage=45, stale-while-revalidate=90',
  live: 'public, s-maxage=45, stale-while-revalidate=60',
  official: 'public, s-maxage=120, stale-while-revalidate=600',
  notices: 'public, s-maxage=180, stale-while-revalidate=600',
  youtube: 'public, s-maxage=300, stale-while-revalidate=900'
};

/* 이 응답의 Cache-Control 을 CDN 캐시 값으로 바꿉니다(json() 이 이 값을 씁니다). */
function publicCache(res, kind) {
  const v = PUBLIC_CACHE[kind];
  if (v && res) res.__dkCache = v;
  return v || '';
}

/* 공개 조회면 CDN 캐시를 켜고, 아니면(비 GET · ?refresh=1) 아무것도 하지 않습니다. */
function cachePublic(res, req, kind) {
  if (!req) return '';
  const method = req.method || 'GET';
  if (method !== 'GET' && method !== 'HEAD') return '';
  if (/[?&]refresh=1(?:&|$)/.test(String(req.url || ''))) return '';
  return publicCache(res, kind);
}

function json(res, status, body, extraHeaders) {
  const headers = Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': (res && res.__dkCache) || 'no-store, max-age=0',
    'Access-Control-Allow-Origin': '*'
  }, extraHeaders || {});
  if (res.setHeader) {
    Object.keys(headers).forEach(function (k) { res.setHeader(k, headers[k]); });
  }
  const text = JSON.stringify(body);
  if (res.status) {
    res.status(status);
    res.send(text);
  } else {
    res.statusCode = status;
    res.end(text);
  }
}

function fail(res, status, message, extra) {
  json(res, status, Object.assign({ ok: false, error: message }, extra || {}));
}

function header(req, name) {
  const h = req.headers || {};
  return h[name] || h[name.toLowerCase()] || '';
}

async function fetchJson(url, options) {
  const opts = options || {};
  const timeout = opts.timeout || 9000;
  const ac = new AbortController();
  const timer = setTimeout(function () { ac.abort(); }, timeout);
  try {
    const res = await fetch(url, {
      method: opts.method || 'GET',
      headers: Object.assign({ 'User-Agent': 'dk-signal/3.0 (+https://dk-signal.vercel.app)' }, opts.headers || {}),
      body: opts.body,
      signal: ac.signal
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
    if (!res.ok) {
      const err = new Error('HTTP ' + res.status + ' · ' + (opts.label || url));
      err.status = res.status;
      err.body = text.slice(0, 300);
      err.data = data;
      throw err;
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

function readBody(req) {
  return new Promise(function (resolve, reject) {
    if (req.body && typeof req.body === 'object') return resolve(req.body);
    if (typeof req.body === 'string' && req.body) {
      try { return resolve(JSON.parse(req.body)); } catch (e) { return resolve(null); }
    }
    let raw = '';
    let done = false;
    const finish = function () {
      if (done) return;
      done = true;
      if (!raw) return resolve(null);
      try { resolve(JSON.parse(raw)); } catch (e) { resolve(null); }
    };
    req.on('data', function (chunk) {
      raw += chunk;
      if (raw.length > 200000) { req.destroy(); finish(); }
    });
    req.on('end', finish);
    req.on('error', reject);
  });
}

const KST_OFFSET_MIN = 9 * 60;
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/* UTC ISO → 한국 시간 표기 묶음 */
function kst(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  const d = new Date(t + KST_OFFSET_MIN * 60000);
  const y = d.getUTCFullYear();
  const mo = d.getUTCMonth() + 1;
  const da = d.getUTCDate();
  const hh = d.getUTCHours();
  const mm = d.getUTCMinutes();
  const pad = function (n) { return (n < 10 ? '0' : '') + n; };
  const p = function (n) { return String(n).padStart(2, '0'); };
  return {
    iso: y + '-' + p(mo) + '-' + p(da) + 'T' + p(hh) + ':' + p(mm) + ':00+09:00',
    date: y + '.' + p(mo) + '.' + p(da),
    dateLabel: mo + '. ' + da + '.',
    shortDate: mo + '.' + p(da) + '.',
    time: pad(hh) + ':' + pad(mm),
    weekday: WEEKDAYS[d.getUTCDay()],
    /* v3.39.0 — 숫자 요일(0=일). 화면이 이 값으로 그 언어의 요일을 그립니다. */
    weekdayNo: d.getUTCDay(),
    dayLabel: mo + '. ' + da + '. (' + WEEKDAYS[d.getUTCDay()] + ')',
    monthDay: p(mo) + '.' + p(da),
    epoch: t
  };
}

function relative(epoch, nowMs) {
  const now = nowMs || Date.now();
  const diff = epoch - now;
  const abs = Math.abs(diff);
  const fmt = function (n, unit) { return n + unit; };
  if (abs < 60000) return '지금';
  if (diff > 0) {
    if (abs < 3600000) return fmt(Math.round(abs / 60000), '분 뒤');
    if (abs < 86400000) return fmt(Math.round(abs / 3600000), '시간 뒤');
    return fmt(Math.round(abs / 86400000), '일 뒤');
  }
  if (abs < 3600000) return fmt(Math.round(abs / 60000), '분 전');
  if (abs < 86400000) return fmt(Math.round(abs / 3600000), '시간 전');
  return fmt(Math.round(abs / 86400000), '일 전');
}

module.exports = { json, fail, header, fetchJson, readBody, kst, relative, publicCache, cachePublic, PUBLIC_CACHE };
