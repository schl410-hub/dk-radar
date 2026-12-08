/* GET · POST /api/ticketing — 🎟️ 롤파크 티켓팅 연습 기록 (v3.56.2)
 *
 * GET  (공개) 누적 참여 수 + 모드별 최단 시간 TOP 10
 *      X-Admin-Pin 헤더가 맞으면 총계·오늘·모드별·최근 30건·최고 기록·차단 목록까지
 * POST (게임) { mode, success, durationMs, failReason, lang, nickname, ts } — 한 판 결과 1건
 *      { action:'blockNick' | 'unblockNick', nickname } — 관리자 PIN 필요
 *      { action:'resetAll' } — 관리자 PIN 필요, 테스트·검증 기록을 0판으로 초기화
 *
 * 게임은 같은 오리진(dk-signal.vercel.app)에서 부르고, 관리자 앱(dk-signal-admin.vercel.app)은
 * api/_lib/adminauth.js 의 허용 오리진·X-Admin-Pin 규칙을 그대로 씁니다.
 * 저장·검증은 api/_lib/ticketing.js — 익명(닉네임 선택 · IP 는 속도 제한 해시로만).
 */
const { json, readBody } = require('./_lib/http');
const { adminOk, corsHeaders } = require('./_lib/adminauth');
const tk = require('./_lib/ticketing');

/* 본문이 문자열로 올 때(Content-Type text/plain · form-urlencoded · sendBeacon)도 읽습니다. */
function parseBody(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  const text = String(raw).trim();
  if (!text) return null;
  if (text.charAt(0) === '{') {
    try { return JSON.parse(text); } catch (e) { return null; }
  }
  try {
    const params = new URLSearchParams(text);
    const obj = {};
    params.forEach(function (v, k) { obj[k] = v; });
    return obj;
  } catch (e) { return null; }
}

module.exports = async function handler(req, res) {
  const cors = corsHeaders(req);

  if (req.method === 'OPTIONS') return json(res, 204, {}, cors);

  if (req.method === 'GET') {
    const admin = adminOk(req);
    let out;
    try {
      out = await tk.summary(admin);
    } catch (e) {
      return json(res, 503, { ok: false, error: 'store_error' }, cors);
    }
    return json(res, 200, out, cors);
  }

  if (req.method !== 'POST') {
    return json(res, 405, { ok: false, error: 'GET · POST 만 지원해요' }, cors);
  }

  const body = parseBody(req.body !== undefined ? req.body : await readBody(req));
  if (!body || typeof body !== 'object') {
    return json(res, 400, { ok: false, error: 'bad_body' }, cors);
  }

  const action = String(body.action || '').trim();

  /* 관리자 — 기록 초기화(0판). 수아 님이 테스트한 판을 지울 때만 씁니다. */
  if (action === 'resetAll') {
    if (!adminOk(req)) return json(res, 401, { ok: false, error: 'admin_pin_required' }, cors);
    const out = await tk.resetAll();
    return json(res, out.ok ? 200 : 503, out, cors);
  }

  /* 관리자 — 닉네임 차단/복구 */
  if (action === 'blockNick' || action === 'unblockNick') {
    if (!adminOk(req)) return json(res, 401, { ok: false, error: 'admin_pin_required' }, cors);
    const out = action === 'blockNick'
      ? await tk.blockNick(body.nickname || body.nick)
      : await tk.unblockNick(body.nickname || body.nick);
    if (!out.ok) return json(res, out.error === 'store_error' ? 503 : 400, out, cors);
    return json(res, 200, out, cors);
  }

  /* 게임 — 닉네임만 미리 검사(기록 없음) */
  if (action === 'checkNick') {
    if (!(await tk.rateOk(req))) return json(res, 429, { ok: false, error: 'too_many_requests' }, cors);
    const out = tk.checkNickname(body.nickname || body.nick);
    return json(res, 200, {
      ok: !out.error,
      nick: out.nick || '',
      error: out.error || null,
      label: out.nick || tk.ANON
    }, cors);
  }

  /* 게임 한 판 — mode · success 가 있어야 진짜 한 판입니다(빈 본문·오작동 요청은 세지 않음) */
  if (!('mode' in body) && !('success' in body)) {
    return json(res, 400, { ok: false, error: 'bad_body' }, cors);
  }
  if (!(await tk.rateOk(req))) {
    return json(res, 429, { ok: false, error: 'too_many_requests' }, cors);
  }
  const out = await tk.record(body, req);
  if (!out.ok) return json(res, 503, out, cors);
  return json(res, 200, out, cors);
};
