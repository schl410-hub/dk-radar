/* 예약 푸시 — Redis `dk:push-schedule`
 *
 *  관리자 화면(v2)에서 '예약 발송'을 누르면 여기에 한 줄 쌓이고,
 *  1분 주기 점검(api/check.js → runCheck)이 시간이 된 항목을 실제로 발송합니다.
 *
 *  저장 모양: { id, at(ISO), title, body, createdAt, status: 'wait'|'sending', claimedAt }
 *   · 발송 직전에 status 를 'sending' 으로 바꿔 두 번 보내지 않게 합니다.
 *     (같은 1분에 점검이 겹쳐도 한 번만 나갑니다. 10분이 지나면 다시 시도합니다)
 *   · 기기 정보·endpoint 는 남기지 않습니다. 문구와 시각뿐입니다.
 */
const store = require('./store');

const KEY = 'dk:push-schedule';
const MAX = 20;
const TITLE_MAX = 60;
const BODY_MAX = 160;
const LEAD_MS = 60 * 1000;                 /* 지금부터 최소 1분 뒤 */
const HORIZON_MS = 90 * 86400000;          /* 90일 안 */
const CLAIM_MS = 10 * 60 * 1000;           /* 'sending' 이 10분 넘으면 다시 시도 */
const EXPIRE_MS = 24 * 3600 * 1000;        /* 하루 지난 예약은 목록에서 지웁니다 */

function pad(n) { return (n < 10 ? '0' : '') + n; }

function cleanText(value, max) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);
}

function makeId() {
  return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function clean(row) {
  const r = row && typeof row === 'object' ? row : {};
  const at = r.at ? String(r.at) : '';
  if (!at || isNaN(Date.parse(at))) return null;
  return {
    id: r.id ? String(r.id).slice(0, 24) : makeId(),
    at: at,
    title: cleanText(r.title, TITLE_MAX),
    body: cleanText(r.body, BODY_MAX),
    createdAt: r.createdAt ? String(r.createdAt) : null,
    status: r.status === 'sending' ? 'sending' : 'wait',
    claimedAt: r.claimedAt ? String(r.claimedAt) : null
  };
}

/* 저장 목록 정리(모양 검사) — 저장소에서 읽은 값과 미리 읽어 둔 값에 같은 규칙 */
function rowsOf(value) {
  if (!Array.isArray(value)) return [];
  return value.map(clean).filter(function (r) { return !!r && !!r.title && !!r.body; });
}

async function readList() {
  let list = null;
  try { list = await store.getJSON(KEY); } catch (e) { list = null; }
  return rowsOf(list);
}

async function writeList(list) {
  await store.setJSON(KEY, list.slice(0, MAX));
}

function byAt(a, b) {
  return Date.parse(a.at) - Date.parse(b.at);
}

/* 저장값 → 화면용 목록 (이미 하루 넘게 지난 줄은 빼고 시각 순). */
function listFrom(saved, now) {
  const t = Number(now) || Date.now();
  const rows = (Array.isArray(saved) ? saved : []).map(clean)
    .filter(function (r) { return !!r && !!r.title && !!r.body; });
  return rows.filter(function (r) { return Date.parse(r.at) >= t - EXPIRE_MS; }).sort(byAt);
}

/* 화면용 — 아직 보내지 않은 예약. v3.67.30 — savedPre: 부르는 쪽(check)이 MGET 으로 함께 읽어 둔 값 */
async function list(now, savedPre) {
  let saved = null;
  if (savedPre !== undefined) saved = savedPre;
  else { try { saved = await store.getJSON(KEY); } catch (e) { saved = null; } }
  return listFrom(saved, now);
}

/* 예약 추가 — 형식이 틀리면 { ok:false, error, message } 를 돌려줍니다. */
async function add(input) {
  const title = cleanText(input && input.title, TITLE_MAX);
  const body = cleanText(input && input.body, BODY_MAX);
  const atMs = Date.parse((input && input.at) || '');
  if (!title || !body) {
    return { ok: false, error: 'empty', message: '제목과 내용을 모두 입력해 주세요.' };
  }
  if (!Number.isFinite(atMs)) {
    return { ok: false, error: 'invalid_at', message: '예약 시각을 다시 확인해 주세요.' };
  }
  const now = Date.now();
  if (atMs < now + LEAD_MS) {
    return { ok: false, error: 'too_soon', message: '예약은 지금부터 1분 뒤 이후로 잡아 주세요.' };
  }
  if (atMs > now + HORIZON_MS) {
    return { ok: false, error: 'too_far', message: '예약은 90일 안으로만 잡을 수 있어요.' };
  }
  const rows = await readList();
  const wait = rows.filter(function (r) { return r.status === 'wait' && Date.parse(r.at) > now; });
  if (wait.length >= MAX) {
    return { ok: false, error: 'too_many', message: '예약은 최대 ' + MAX + '건까지 잡을 수 있어요.' };
  }
  const item = {
    id: makeId(), at: new Date(atMs).toISOString(), title: title, body: body,
    createdAt: new Date(now).toISOString(), status: 'wait', claimedAt: null
  };
  const next = rows.concat([item]).filter(function (r) { return Date.parse(r.at) >= now - EXPIRE_MS; }).sort(byAt);
  try { await writeList(next); } catch (e) {
    return { ok: false, error: 'store_error', message: '예약을 저장하지 못했어요.' };
  }
  return { ok: true, item: item };
}

/* 예약 취소 — 목록에서 지웁니다. */
async function cancel(id) {
  const want = String(id || '');
  if (!want) return { ok: false, error: 'missing_id', message: '취소할 예약을 찾지 못했어요.' };
  const rows = await readList();
  const hit = rows.filter(function (r) { return r.id === want; })[0];
  if (!hit) return { ok: false, error: 'not_found', message: '이미 지나갔거나 취소된 예약이에요.' };
  const next = rows.filter(function (r) { return r.id !== want; });
  try { await writeList(next); } catch (e) {
    return { ok: false, error: 'store_error', message: '예약을 취소하지 못했어요.' };
  }
  return { ok: true, item: hit };
}

/* 시간이 된 예약을 'sending' 으로 표시하고 돌려줍니다(발송은 부르는 쪽이 합니다).
 * v3.67.30 — rowsPre: 부르는 쪽(check)이 MGET 으로 함께 읽어 둔 목록. 주면 다시 GET 하지 않습니다. */
async function claimDue(now, rowsPre) {
  const t = Number(now) || Date.now();
  const rows = rowsPre !== undefined ? rowsOf(rowsPre) : await readList();
  const due = rows.filter(function (r) {
    if (Date.parse(r.at) > t) return false;
    if (r.status !== 'sending') return true;
    const claimed = r.claimedAt ? Date.parse(r.claimedAt) : 0;
    return !claimed || (t - claimed) > CLAIM_MS;
  });
  if (!due.length) return [];
  const ids = due.map(function (r) { return r.id; });
  const marked = rows.map(function (r) {
    if (ids.indexOf(r.id) === -1) return r;
    return Object.assign({}, r, { status: 'sending', claimedAt: new Date(t).toISOString() });
  });
  try { await writeList(marked); } catch (e) { return []; }
  return due;
}

/* 발송을 마친 예약을 목록에서 지웁니다. */
async function remove(ids, now) {
  const list = Array.isArray(ids) ? ids : [];
  if (!list.length) return true;
  const t = Number(now) || Date.now();
  const rows = await readList();
  const next = rows.filter(function (r) {
    if (list.indexOf(r.id) > -1) return false;
    return Date.parse(r.at) >= t - EXPIRE_MS;
  });
  try { await writeList(next); return true; } catch (e) { return false; }
}

module.exports = { list, listFrom, add, cancel, claimDue, remove, KEY, MAX, TITLE_MAX, BODY_MAX };
