/* 관리자 인증·CORS 공통 (v3.32.0)
 *
 * 관리자 앱(dk-signal-admin)은 메인 앱과 다른 도메인의 독립 PWA 라서,
 * 브라우저가 보내는 GET·POST·OPTIONS(preflight)에 아래 오리진만 허용합니다.
 *   · 기본: 독립 관리자 앱(dk-signal-admin.vercel.app) · 메인 앱(dk-signal.vercel.app)
 *   · ADMIN_ORIGINS 환경변수(쉼표 구분)로 도메인을 바꾸거나 추가
 *   · Vercel 배포가 아닌 로컬 개발(127.0.0.1 · localhost)은 포트와 무관하게 허용
 *
 * PIN 은 4자리 원문이 아니라 SHA-256 해시로만 비교합니다(api/config.js 와 같은 값).
 */
const { header } = require('./http');

const PIN_HASH = String(process.env.ADMIN_PIN_HASH || '98cbd8bfd02876a7aabefc23e9cf760528b125688f06290512bef47d40c1fc45').toLowerCase();

const ADMIN_ORIGINS = String(process.env.ADMIN_ORIGINS || 'https://dk-signal-admin.vercel.app,https://dk-signal.vercel.app')
  .split(',')
  .map(function (s) { return s.trim().replace(/\/+$/, ''); })
  .filter(Boolean);

function isLocalDev(origin) {
  if (process.env.VERCEL) return false;
  return /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin);
}

function corsHeaders(req) {
  const origin = String(header(req, 'origin') || '').trim().replace(/\/+$/, '');
  const allowed = !!origin && (ADMIN_ORIGINS.indexOf(origin) > -1 || isLocalDev(origin));
  const h = { 'Vary': 'Origin' };
  if (allowed) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Methods'] = 'GET, POST, PATCH, DELETE, OPTIONS';
    h['Access-Control-Allow-Headers'] = 'Content-Type, X-Admin-Pin, X-App-Version, X-Device, X-Owner-Token';
    h['Access-Control-Max-Age'] = '86400';
  }
  return h;
}

function safeEqual(a, b) {
  const x = String(a || '');
  const y = String(b || '');
  if (!x || x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

function adminOk(req) {
  const given = String(header(req, 'x-admin-pin') || '').trim().toLowerCase();
  return /^[0-9a-f]{64}$/.test(given) && safeEqual(given, PIN_HASH);
}

module.exports = { PIN_HASH, ADMIN_ORIGINS, corsHeaders, adminOk };
