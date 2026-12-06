/* 운영 활동 로그 — 관리자 페이지(v2.9)의 '운영 탭 · 활동 로그'.
 *
 *  Redis `dk:admin:log` 에 JSON 배열 하나로 최근 KEEP 건(기본 400건)을 남깁니다.
 *  30일이 지난 기록은 읽을 때 잘라 내고, 저장할 때도 같은 기준으로 정리합니다.
 *
 *  남기는 값: { id, at, kind, title, detail, tags }
 *    kind  push(푸시) · cheer(응원·신고) · export(내보내기) · setting(설정) · system(점검)
 *    tags  화면 오른쪽 배지 — 예: ['성공 651', '실패 4', '410 2']
 *
 *  개인정보: 닉네임·글 본문 일부(최대 60자)만 남기고 기기 토큰·IP 는 저장하지 않습니다.
 *  쓰기 실패는 조용히 넘깁니다 — 로그 때문에 발송·삭제가 실패하면 안 됩니다.
 */
const store = require('./store');

const KEY = 'dk:admin:log';
const KEEP = 400;
const DAYS = 30;
const DAY_MS = 86400000;
const KINDS = ['push', 'cheer', 'export', 'setting', 'system'];

function pad(n) { return (n < 10 ? '0' : '') + n; }

function cleanText(v, max) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max || 120);
}

function cleanTags(list) {
  return (Array.isArray(list) ? list : []).slice(0, 4)
    .map(function (t) { return cleanText(t, 24); })
    .filter(Boolean);
}

function cleanKind(k) {
  const v = String(k || '').toLowerCase();
  return KINDS.indexOf(v) > -1 ? v : 'system';
}

function clean(row) {
  const r = row && typeof row === 'object' ? row : {};
  const at = Date.parse(r.at);
  return {
    id: String(r.id || '').slice(0, 32) || 'log_' + (Number.isFinite(at) ? at : Date.now()),
    at: Number.isFinite(at) ? new Date(at).toISOString() : new Date().toISOString(),
    kind: cleanKind(r.kind),
    title: cleanText(r.title, 90) || '기록',
    detail: cleanText(r.detail, 240),
    tags: cleanTags(r.tags)
  };
}

function isFresh(row, now) {
  const t = Date.parse(row && row.at);
  return Number.isFinite(t) && t > now - DAYS * DAY_MS;
}

async function read() {
  let list = null;
  try { list = await store.getJSON(KEY); } catch (e) { list = null; }
  return (Array.isArray(list) ? list : []).map(clean);
}

/* 한 건 남깁니다 — 최신이 앞. 반환값은 저장된 행(실패 시 null). */
async function add(entry) {
  const row = clean(Object.assign({ id: 'log_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5) }, entry || {}));
  const now = Date.now();
  const prev = (await read()).filter(function (r) { return isFresh(r, now); });
  const next = [row].concat(prev).slice(0, KEEP);
  try { await store.setJSON(KEY, next); } catch (e) { return null; }
  return row;
}

/* 목록 — 최신이 앞. days(기본 7) · kind · q(제목·본문 검색) · limit */
async function list(input) {
  const opt = input || {};
  const now = Date.now();
  const days = Math.max(1, Math.min(DAYS, Number(opt.days) || 7));
  const kind = String(opt.kind || 'all');
  const q = cleanText(opt.q, 40).toLowerCase();
  const limit = Math.max(1, Math.min(300, Number(opt.limit) || 200));
  /* 종류별 칩 숫자는 '검색어'까지만 적용하고 종류 필터와 무관하게 셉니다.
   * (푸시만 보고 있어도 다른 종류가 몇 건인지 알 수 있게) */
  const base = (await read()).filter(function (r) {
    return isFresh(r, now) && Date.parse(r.at) > now - days * DAY_MS;
  }).filter(function (r) {
    if (!q) return true;
    return (r.title + ' ' + r.detail).toLowerCase().indexOf(q) > -1;
  });
  const counts = { all: 0 };
  KINDS.forEach(function (k) { counts[k] = 0; });
  base.forEach(function (r) { counts.all++; counts[r.kind] = (counts[r.kind] || 0) + 1; });
  const rows = base.filter(function (r) { return kind === 'all' || r.kind === kind; });
  return { ok: true, days: days, kind: kind, q: q, total: rows.length, counts: counts, items: rows.slice(0, limit) };
}

module.exports = { KEY, KEEP, DAYS, KINDS, add, list, clean, cleanKind };
