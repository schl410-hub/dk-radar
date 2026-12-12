/* 운영자 전용 닉네임 인증 (v3.63)
 *
 * 수아 님(2026-12-12): 일반 팬이 '딮그널 주인장'·'주인장'·'운영자'·'어드민' 같은 이름을 쓰지 못하게 하고,
 *  본인 기기에서 관리자 PIN 을 한 번 확인하면 '딮그널 주인장'을 쓸 수 있게.
 *
 *   · PIN 자체는 클라이언트가 SHA-256 해시로만 보냅니다(api/_lib/adminauth.js 와 같은 값 · X-Admin-Pin).
 *   · PIN 을 매번 보내지 않도록, 확인에 성공하면 서버가 서명한 토큰(기본 365일)을 한 번 내려 줍니다.
 *     토큰 = `{만료시각}.{HMAC(PIN_HASH, 'owner|만료시각')->앞 32자}` — 위조하려면 PIN 해시가 필요합니다.
 *   · 이 토큰은 '운영자 닉네임 허용'에만 쓰이고, 관리자 통계·발송 같은 PIN 권한은 열지 않습니다.
 */
const crypto = require('crypto');
const { header } = require('./http');
const { PIN_HASH, adminOk } = require('./adminauth');

const SECRET = crypto.createHash('sha256').update('dk-owner-v1|' + PIN_HASH).digest('hex');
const TTL_DAYS = 365;

function sign(exp) {
  return crypto.createHmac('sha256', SECRET).update('owner|' + exp).digest('hex').slice(0, 32);
}

function issue(days) {
  const d = Number(days) > 0 ? Math.min(1095, Number(days)) : TTL_DAYS;
  const exp = Date.now() + d * 86400000;
  return { token: exp + '.' + sign(exp), exp: new Date(exp).toISOString(), days: d };
}

function verify(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return false;
  const exp = Number(parts[0]);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const want = sign(exp);
  if (parts[1].length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ parts[1].charCodeAt(i);
  return diff === 0;
}

/* 요청이 운영자(수아 님 기기)인지 — PIN 해시 직접 또는 서명 토큰 */
function ownerOk(req) {
  if (adminOk(req)) return true;
  return verify(header(req, 'x-owner-token'));
}

/* 운영자 전용으로 남겨 둘 이름 — 이 목록은 owner 만 통과합니다(검사는 cheer.checkNick). */
const OWNER_NICKS = ['딮그널주인장', '딮그널'];

module.exports = { issue, verify, ownerOk, OWNER_NICKS, TTL_DAYS };
