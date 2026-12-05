/* /api/cheer — 기록실 FAN CHEER (v3.32.0)
 *
 *  GET (팬)
 *    ?player=doran&sort=new|hot&offset=0&limit=20
 *        → { ok, items:[{id,nick,text,ts,hearts,lang,bookType}], total, remaining, today, counts }
 *    ?counts=1                 → 선수별 공개 글 수 · 오늘 합계 (앱 상단 💬 · 선수 칩)
 *    ?tr=1&text=…&to=ko        → 번역문 (실패해도 앱은 원문만 보여 줍니다)
 *
 *  GET (관리자 · X-Admin-Pin)
 *    ?admin=reports&status=all|pending|hidden|done   → 신고 검토함 + 상태별 건수
 *    ?admin=book&player=all|doran…&type=all|general|birthday|debut → 메시지북 내보내기 데이터
 *    ?admin=stats              → 글 수 · 오늘 · 신고 대기 건수 (탭 배지)
 *
 *  POST (팬)
 *    { action:'post', player, nick, text, lang, device, bookConsent, bookType }
 *    { action:'heart', player, id, device }
 *    { action:'report', player, id, reason, detail, device }
 *
 *  POST (관리자 · X-Admin-Pin)
 *    { action:'restore'|'delete', id }
 *
 * 검증은 api/_lib/cheer.js 한 곳에서 합니다 — 닉네임 10자·예약어, 본문 300자·링크/금칙어,
 * 1분 쿨다운(기기·IP), 신고 1인 1글 1회, 신고 3건 자동 임시 숨김.
 * 개인정보: 기기 토큰·IP 는 해시만 저장하고 응답에 싣지 않습니다.
 */
const { json, header, readBody } = require('./_lib/http');
const { corsHeaders, adminOk } = require('./_lib/adminauth');
const cheer = require('./_lib/cheer');

/* sendBeacon · fetch 모두 받도록 문자열 본문도 읽습니다. */
function parseBody(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  const text = String(raw).trim();
  if (!text) return null;
  if (text.charAt(0) === '{') {
    try { return JSON.parse(text); } catch (e) { return null; }
  }
  try {
    const obj = {};
    new URLSearchParams(text).forEach(function (v, k) { obj[k] = v; });
    return obj;
  } catch (e) { return null; }
}

function clientIp(req) {
  const xf = String(header(req, 'x-forwarded-for') || '').split(',')[0].trim();
  return xf || String(header(req, 'x-real-ip') || '').trim() || 'local';
}

function deviceHash(req, body) {
  const token = String((body && (body.device || body.deviceId)) || header(req, 'x-device') || '').trim().slice(0, 80);
  return cheer.hash(token ? 'd:' + token : 'i:' + clientIp(req));
}
function ipHash(req) { return cheer.hash('ip:' + clientIp(req)); }

module.exports = async function handler(req, res) {
  const cors = corsHeaders(req);
  const originAllowed = !!cors['Access-Control-Allow-Origin'];

  if (req.method === 'OPTIONS') return json(res, 204, {}, cors);
  if (req.method !== 'GET' && req.method !== 'POST') {
    return json(res, 405, { ok: false, error: 'method' }, cors);
  }

  const url = req.url || '';
  const q = {};
  try {
    const u = new URL(url, 'https://dk-signal.vercel.app');
    u.searchParams.forEach(function (v, k) { q[k] = v; });
  } catch (e) { /* 쿼리가 없으면 아래 기본값 */ }

  /* ---------- POST ---------- */
  if (req.method === 'POST') {
    const origin = String(header(req, 'origin') || '').trim();
    if (origin && !originAllowed) {
      return json(res, 403, { ok: false, error: 'forbidden_origin' }, cors);
    }
    const body = parseBody(req.body !== undefined ? req.body : await readBody(req));
    if (!body) return json(res, 400, { ok: false, error: 'body' }, cors);
    const action = String(body.action || '').trim();

    /* 관리자 동작은 PIN 확인 뒤에만 */
    if (action === 'restore' || action === 'delete') {
      if (!adminOk(req)) return json(res, 401, { ok: false, error: 'pin_required' }, cors);
      const out = await cheer.resolve(String(body.id || ''), action);
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    if (action === 'post') {
      const out = await cheer.create({
        player: body.player,
        nick: body.nick,
        text: body.text,
        lang: body.lang,
        bookConsent: body.bookConsent,
        bookType: body.bookType,
        deviceHash: deviceHash(req, body),
        ipHash: ipHash(req)
      });
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    if (action === 'heart') {
      const out = await cheer.heart(String(body.player || ''), String(body.id || ''), deviceHash(req, body));
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    if (action === 'report') {
      const out = await cheer.report({
        player: body.player,
        id: body.id,
        reason: body.reason,
        detail: body.detail,
        deviceHash: deviceHash(req, body),
        ipHash: ipHash(req)
      });
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    return json(res, 400, { ok: false, error: 'action' }, cors);
  }

  /* ---------- GET ---------- */
  if (q.tr === '1' || q.tr === 'true') {
    const out = await cheer.translate(String(q.text || ''), String(q.to || 'ko'), String(q.from || ''));
    return json(res, out.ok ? 200 : 502, out, cors);
  }

  if (q.admin) {
    if (!adminOk(req)) return json(res, 401, { ok: false, error: 'pin_required' }, cors);
    if (q.admin === 'reports') {
      const out = await cheer.reportList(String(q.status || 'all'));
      return json(res, 200, out, cors);
    }
    if (q.admin === 'book') {
      const out = await cheer.bookList({ player: q.player, type: q.type });
      return json(res, 200, out, cors);
    }
    if (q.admin === 'stats') {
      const [counts, reports] = await Promise.all([cheer.counts(), cheer.reportList('all')]);
      return json(res, 200, { ok: true, counts: counts, reports: reports.counts }, cors);
    }
    return json(res, 400, { ok: false, error: 'admin_view' }, cors);
  }

  if (q.counts === '1' || q.counts === 'true') {
    const counts = await cheer.counts();
    return json(res, 200, { ok: true, counts: counts }, cors);
  }

  const out = await cheer.page({
    player: q.player,
    sort: q.sort,
    offset: q.offset,
    limit: q.limit
  });
  if (out.ok) out.counts = await cheer.counts();
  return json(res, out.ok ? 200 : (out.status || 400), out, cors);
};
