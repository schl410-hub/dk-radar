/* GET · POST /api/ticketing — 🎟️ 롤파크 티켓팅 연습 기록 (v3.56.2)
 *
 * GET  (공개) 누적 참여 수 + 모드별 최단 시간 TOP 10
 *      X-Admin-Pin 헤더가 맞으면 총계·오늘·모드별·최근 30건·최고 기록·차단 목록 +
 *      🐾 7종 도감 완주 집계(dex: completers · badgeUsers · today · week)까지
 * POST (게임) { mode, success, durationMs, failReason, lang, nickname, ts } — 한 판 결과 1건
 *      { action:'dex', device, count:7, badge:'dkb1'|'' } — 🐾 도감 7종 완주 1회 보고(v3.57.2 · 기기당 1명)
 *      { action:'blockNick' | 'unblockNick', nickname } — 관리자 PIN 필요
 *      { action:'resetAll' } — 관리자 PIN 필요, 테스트·검증 기록을 0판으로 초기화
 *      { action:'resetDex' } — 관리자 PIN 필요, 도감 완주 집계를 0명으로 초기화
 *
 * 게임은 같은 오리진(dk-signal.vercel.app)에서 부르고, 관리자 앱(dk-signal-admin.vercel.app)은
 * api/_lib/adminauth.js 의 허용 오리진·X-Admin-Pin 규칙을 그대로 씁니다.
 * 저장·검증은 api/_lib/ticketing.js — 익명(닉네임 선택 · IP 는 속도 제한 해시로만).
 */
const { json, readBody, header } = require('./_lib/http');
const { adminOk, corsHeaders } = require('./_lib/adminauth');
const tk = require('./_lib/ticketing');
const dex = require('./_lib/dex');
const weekly = require('./_lib/weekly');   /* v3.62.0 주간 한정 히든 칭호 */
const titlelog = require('./_lib/titlelog'); /* v3.64.0 🏅 칭호 해금 기록(관리자 현황) */
const goods = require('./_lib/goods');     /* v3.63 🛍️ 굿즈 오픈런 랭킹 */
const owner = require('./_lib/owner');     /* v3.63 운영자(주인장) 닉네임 토큰 */

/* 완주 보고는 기기 토큰(없으면 IP)으로만 사람을 셉니다 — 원문은 저장하지 않습니다. */
function clientIp(req) {
  const xf = String(header(req, 'x-forwarded-for') || '').split(',')[0].trim();
  return xf || String(header(req, 'x-real-ip') || '').trim() || 'local';
}

/* v3.64.0 — 로컬 검증용 모의 시계. 배포 환경에는 DK_SIM 이 없으므로 외부에서 시각을 옮길 수 없습니다. */
function simNow(v) {
  if (process.env.DK_SIM !== '1') return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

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
  const q = {};
  try {
    new URL(req.url || '', 'https://dk-signal.vercel.app').searchParams.forEach(function (v, k) { q[k] = v; });
  } catch (e) {}

  if (req.method === 'OPTIONS') return json(res, 204, {}, cors);

  if (req.method === 'GET') {
    const admin = adminOk(req);
    const own = owner.ownerOk(req);
    /* v3.63 — 앱이 이 기기가 '주인장 모드'인지 확인 (PIN 해시 또는 서명 토큰) */
    if (q.owner === '1' || q.owner === 'true') {
      return json(res, 200, { ok: true, owner: own }, cors);
    }
    /* v3.63 — 🛍️ 굿즈 오픈런 서버 랭킹 (?goods=1 / ?goods=admin) */
    if (q.goods === '1' || q.goods === 'true' || q.goods === 'admin') {
      if (q.goods === 'admin' && !admin) return json(res, 401, { ok: false, error: 'pin_required' }, cors);
      let out;
      try { out = await goods.summary(admin || q.goods === 'admin'); }
      catch (e) { return json(res, 503, { ok: false, error: 'store_error' }, cors); }
      return json(res, 200, out, cors);
    }
    /* v3.62.0 — 주간 한정 히든 칭호 상태(공개 · 실시간 no-store).
     *  · 오픈 전·마감 뒤 미보유 주차는 이름을 내려보내지 않습니다.
     *  v3.63 — 주인장 모드(수아 님 기기)면 12주 전체를 미리보기로 내려 줍니다. */
    if (q.weekly === '1' || q.weekly === 'true') {
      let out;
      try { out = await weekly.status(String(q.device || header(req, 'x-device') || ''), simNow(q.now || q.t), { owner: own }); }
      catch (e) { return json(res, 503, { ok: false, error: 'store_error' }, cors); }
      return json(res, 200, out, cors);
    }
    /* 관리자 — 한 주 좌석표(비상 점검) */
    if (admin && q.admin === 'weeklySeats') {
      const out = await weekly.seatsOf(q.week);
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }
    /* 관리자 경로는 PIN 없이 200 으로 흘러가지 않게 (공개 요약으로 새지 않도록) */
    if (q.admin && !admin) return json(res, 401, { ok: false, error: 'pin_required' }, cors);
    if (admin && (q.admin === 'weekly' || q.weekly === 'admin')) {
      const out = await weekly.admin(simNow(q.now || q.t));
      return json(res, 200, out, cors);
    }
    /* v3.64.0 — 관리자 '칭호 해금 현황': 최근 해금 로그 + 칭호별 달성 기기 수 */
    if (admin && (q.admin === 'titles' || q.titles === 'admin')) {
      const out = await titlelog.summary();
      return json(res, out.ok ? 200 : (out.status || 503), out, cors);
    }
    let out;
    try {
      out = await tk.summary(admin);
    } catch (e) {
      return json(res, 503, { ok: false, error: 'store_error' }, cors);
    }
    /* v3.57.2 — 🐾 7종 도감 완주 집계는 관리자(PIN) 응답에만 싣습니다. */
    if (admin) {
      try { out.dex = await dex.summary(); } catch (e) { out.dex = { ok: false, error: 'store_error' }; }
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

  /* v3.63 — 주인장(운영자) 모드: 관리자 PIN 을 한 번 확인하고 서명 토큰을 받습니다.
   *  · PIN 원문은 받지 않습니다 — 클라이언트가 SHA-256 해시로 보냅니다(X-Admin-Pin). */
  if (action === 'owner') {
    if (!adminOk(req)) return json(res, 401, { ok: false, error: 'pin_required' }, cors);
    const t = owner.issue(body.days);
    return json(res, 200, { ok: true, token: t.token, exp: t.exp, days: t.days }, cors);
  }

  /* v3.63 — 🛍️ 굿즈 오픈런 한 판 기록 */
  if (action === 'goods') {
    if (!(await goods.rateOk(req))) return json(res, 429, { ok: false, error: 'too_many_requests' }, cors);
    const out = await goods.record(body, req, { owner: owner.ownerOk(req) });
    return json(res, out.ok ? 200 : 503, out, cors);
  }

  /* 관리자 — 굿즈 기록 초기화 */
  if (action === 'resetGoods') {
    if (!adminOk(req)) return json(res, 401, { ok: false, error: 'admin_pin_required' }, cors);
    const out = await goods.resetAll();
    return json(res, out.ok ? 200 : 503, out, cors);
  }

  /* v3.64.0 — 주간 한정 히든 입장(대기열). [도전하기] 한 번에 1회만 부릅니다. */
  if (action === 'weeklyEnter') {
    if (!(await tk.rateOk(req))) return json(res, 429, { ok: false, error: 'too_many_requests' }, cors);
    const out = await weekly.enter({
      week: body.week,
      device: body.device || body.deviceId || header(req, 'x-device')
    }, simNow(body.now || body.t));
    return json(res, out.ok ? 200 : (out.status || 400), out, cors);
  }

  /* v3.64.0 — 주간 한정 히든 좌석 확정(0원 · 1인 1석). 서버가 좌석·시각·취소표를 모두 판정합니다. */
  if (action === 'weekly') {
    if (!(await tk.rateOk(req))) return json(res, 429, { ok: false, error: 'too_many_requests' }, cors);
    const out = await weekly.claim({
      week: body.week,
      seat: body.seat,
      device: body.device || body.deviceId || header(req, 'x-device')
    }, simNow(body.now || body.t));
    return json(res, out.ok ? 200 : (out.status || 400), out, cors);
  }

  /* v3.64.0 — 🏅 칭호 해금 보고 (앱 → 서버 · 관리자 현황용)
   *  · 처음 연 칭호 1~3개, 또는 이 기기가 이미 가진 칭호 전체를 한 번(첫 동기화).
   *  · 기기 원문은 안 받고 해시만 씨서 같은 기기 중복 보고를 접습니다. */
  if (action === 'titleLog') {
    if (!(await tk.rateOk(req))) return json(res, 429, { ok: false, error: 'too_many_requests' }, cors);
    const out = await titlelog.report({
      device: body.device || body.deviceId || header(req, 'x-device'),
      nick: body.nick, tag: body.tag, items: body.items, full: body.full
    });
    return json(res, out.ok ? 200 : (out.status || 400), out, cors);
  }

  /* v3.57.2 — 🐾 도감 7종 완주 보고 (앱이 7/7 을 처음 채운 순간 · 칭호를 바꾼 순간 1회)
   *  · 기기당 1명만 세고, 같은 기기가 다시 보내면 칭호 상태만 갱신합니다.
   *  · count 가 왔는데 7이 아니면 무시합니다(부분 수집은 세지 않음). */
  if (action === 'dex') {
    if (body.count != null && Number(body.count) !== 7) {
      return json(res, 400, { ok: false, error: 'not_full' }, cors);
    }
    if (!(await tk.rateOk(req))) return json(res, 429, { ok: false, error: 'too_many_requests' }, cors);
    const out = await dex.report({
      device: body.device || body.deviceId || header(req, 'x-device'),
      ip: clientIp(req),
      badge: body.badge,
      app: header(req, 'x-app-version')
    });
    return json(res, out.ok ? 200 : 503, out, cors);
  }

  /* 관리자 — 도감 완주 집계 초기화(검증 기록 정리용) */
  if (action === 'resetDex') {
    if (!adminOk(req)) return json(res, 401, { ok: false, error: 'admin_pin_required' }, cors);
    const out = await dex.resetAll();
    return json(res, out.ok ? 200 : 503, out, cors);
  }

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
    const out = tk.checkNickname(body.nickname || body.nick, { owner: owner.ownerOk(req) });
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
  const out = await tk.record(body, req, { owner: owner.ownerOk(req) });
  if (!out.ok) return json(res, 503, out, cors);
  return json(res, 200, out, cors);
};
