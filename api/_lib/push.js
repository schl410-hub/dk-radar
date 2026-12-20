/* 푸시 발송 — ① 웹 푸시(VAPID · 기존 그대로) ② 안드로이드 네이티브 앱(FCM HTTP v1 · v3.67.29)
 *
 *  ① 웹 푸시: VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY 가 없으면 발송하지 않고 상태만 알려 줍니다.
 *     PUSH_DRY_RUN=1 이면 실제 전송 없이 로그만 남깁니다(로컬 검증용).
 *  ② 안드로이드 FCM: FIREBASE_SERVICE_ACCOUNT_JSON(Firebase 서비스 계정 키 JSON 문자열)이 있으면
 *     구독 행의 fcmToken(또는 endpoint 'fcm://<token>') 으로 Firebase Cloud Messaging HTTP v1 API 에
 *     보냅니다. 외부 패키지 없이 Node 내장 crypto(RS256 JWT) + fetch 로 OAuth2 토큰을 발급받습니다.
 *     환경변수가 없으면 조용히 not_configured 를 돌려줘 기존 웹 푸시에는 전혀 영향이 없습니다.
 *     만료된 토큰(404 · UNREGISTERED · 유효하지 않은 등록 토큰)은 'gone' 으로 돌려줘
 *     기존 410(웹 푸시) 정리 로직과 똑같이 구독 목록에서 자동으로 지워집니다.
 */

const crypto = require('crypto');
const store = require('./store');

let webpush = null;
try { webpush = require('web-push'); } catch (e) { webpush = null; }

const DEFAULT_SUBJECT = 'https://dk-signal.vercel.app';

/* 만료(410 Gone)로 지워진 구독을 기억하는 키 — 30일
 * 브라우저는 한 번 만료된 구독을 계속 들고 있습니다(getSubscription 이 그대로 돌려줌).
 * 그래서 앱이 예전 구독을 다시 보내면 서버가 '갱신 필요(renew)'를 알려 줘야 새 구독을 받습니다. */
const GONE_TTL_SEC = 30 * 24 * 60 * 60;

/* 구독 id — endpoint 의 sha256 앞 16자 (subscribe.js·check.js 가 같은 값을 씁니다) */
function subId(endpoint) {
  return crypto.createHash('sha256').update(String(endpoint)).digest('hex').slice(0, 16);
}

function goneKey(id) {
  return 'dk:push:gone:' + id;
}

async function markGone(id) {
  if (!id) return false;
  try {
    await store.setJSON(goneKey(id), { at: new Date().toISOString() }, GONE_TTL_SEC);
    return true;
  } catch (e) { return false; }
}

async function isGone(id) {
  if (!id) return false;
  try { return !!(await store.getJSON(goneKey(id))); } catch (e) { return false; }
}

let configuredFor = '';

function publicKey() {
  return process.env.VAPID_PUBLIC_KEY || '';
}

/* VAPID 설정은 환경변수가 바뀌면 다시 적용합니다(로컬 테스트에서 키를 갈아끼울 수 있게). */
function vapidReady() {
  const pub = process.env.VAPID_PUBLIC_KEY || '';
  const priv = process.env.VAPID_PRIVATE_KEY || '';
  if (!webpush || !pub || !priv) return false;
  const subject = process.env.VAPID_SUBJECT || DEFAULT_SUBJECT;
  const stamp = pub + '|' + priv + '|' + subject;
  if (configuredFor !== stamp) {
    webpush.setVapidDetails(subject, pub, priv);
    configuredFor = stamp;
  }
  return true;
}

/* =====================================================================
   FCM HTTP v1 (안드로이드 네이티브 앱 · v3.67.29)
   ===================================================================== */
const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const FCM_TOKEN_URI_DEFAULT = 'https://oauth2.googleapis.com/token';
const FCM_API_BASE = 'https://fcm.googleapis.com/v1/projects/';
const FCM_TTL = '86400s';
const FCM_TOKEN_MIN = 8;
const FCM_TOKEN_MAX = 4096;
const FCM_TOKEN_RE = /^[A-Za-z0-9_:.\-]+$/;

/* 서비스 계정 JSON 파싱 결과 캐시(환경변수 문자열이 바뀌면 다시 읽습니다) */
let fcmSaCache = { raw: '', sa: null };
/* OAuth2 액세스 토큰 캐시 — 만료 60초 전까지 재사용 */
let fcmTokenCache = { key: '', token: '', exp: 0 };
/* 테스트용: 마지막으로 만든 메시지(진단) */
let lastMessage = null;

function serviceAccountFrom(raw) {
  if (!raw) return null;
  try {
    let obj = JSON.parse(raw);
    if (typeof obj === 'string') obj = JSON.parse(obj);
    if (!obj || typeof obj !== 'object') return null;
    /* Vercel 환경변수에 \n 이 이중 이스케이프되어 들어온 경우도 받아 줍니다. */
    if (typeof obj.private_key === 'string') obj.private_key = obj.private_key.replace(/\\n/g, '\n');
    if (!obj.project_id || !obj.client_email || !obj.private_key) return null;
    return obj;
  } catch (e) { return null; }
}

function fcmServiceAccount() {
  const raw = String(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '');
  if (!raw) return null;
  if (fcmSaCache.raw === raw) return fcmSaCache.sa;
  const sa = serviceAccountFrom(raw);
  fcmSaCache = { raw: raw, sa: sa };
  return sa;
}

/* FCM 발송이 설정돼 있는지 (서비스 계정 키가 있고 형식이 맞음) */
function fcmReady() {
  return !!fcmServiceAccount();
}

/* 두 전송 경로(웹 푸시 VAPID · 앱 FCM) 중 하나라도 설정돼 있으면 true.
 * api/check.js·api/config.js 의 드라이런 게이트가 이 값을 씁니다. */
function ready() {
  return vapidReady() || fcmReady();
}

function b64url(input) {
  return Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/* 서비스 계정으로 OAuth2 액세스 토큰 발급 (JWT grant · RS256) */
async function fcmAccessToken() {
  const sa = fcmServiceAccount();
  if (!sa) return { ok: false, error: 'not_configured' };
  const cacheKey = String(sa.project_id) + '|' + String(sa.client_email) + '|' + crypto.createHash('sha256').update(String(sa.private_key)).digest('hex');
  if (fcmTokenCache.key === cacheKey && fcmTokenCache.token && fcmTokenCache.exp > Date.now() + 60000) {
    return { ok: true, token: fcmTokenCache.token };
  }
  const tokenUri = sa.token_uri || FCM_TOKEN_URI_DEFAULT;
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({
    iss: sa.client_email, scope: FCM_SCOPE, aud: tokenUri, iat: now, exp: now + 3600
  }));
  const unsigned = header + '.' + claims;
  let assertion;
  try {
    const signature = crypto.sign('RSA-SHA256', Buffer.from(unsigned, 'utf8'), sa.private_key);
    assertion = unsigned + '.' + b64url(signature);
  } catch (e) {
    return { ok: false, error: 'sign_failed', message: String((e && e.message) || e).slice(0, 200) };
  }
  try {
    const res = await fetch(tokenUri, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=' + encodeURIComponent(assertion)
    });
    const data = await res.json().catch(function () { return null; });
    if (!res.ok || !data || !data.access_token) {
      return { ok: false, error: 'token_failed', code: res.status || 0, message: (data && (data.error_description || data.error)) || 'token_failed' };
    }
    const ttl = Number(data.expires_in) > 0 ? Number(data.expires_in) : 3600;
    fcmTokenCache = { key: cacheKey, token: String(data.access_token), exp: Date.now() + ttl * 1000 };
    return { ok: true, token: fcmTokenCache.token };
  } catch (e) {
    return { ok: false, error: 'token_network', message: String((e && e.message) || e).slice(0, 200) };
  }
}

/* FCM 데이터 페이로드 — 모든 값이 문자열이어야 합니다(빈 값은 넣지 않음). */
function fcmDataOf(payload) {
  const p = payload || {};
  const data = {};
  const put = function (k, v) {
    if (v === undefined || v === null) return;
    const s = String(v);
    if (s === '') return;
    data[k] = s.length > 1200 ? s.slice(0, 1200) : s;
  };
  put('title', p.title == null ? '딮기 시그널' : p.title);
  put('body', p.body);
  put('url', p.url || './');
  put('icon', p.icon);
  put('image', p.image);
  put('tag', p.tag);
  put('kind', p.kind);
  put('lang', p.lang || 'ko');
  if (p.player) put('player', p.player);
  put('sentAt', String(Date.now()));
  return data;
}

/* FCM HTTP v1 message 객체 (순수 함수 — 테스트가 그대로 검증합니다)
 *  · 데이터 메시지(android.priority HIGH · ttl 24시간): 앱이 켜져 있으면 onMessageReceived 가 받아
 *    NotificationCompat(BigPicture·딥링크)으로 직접 그립니다.
 *  · notification 블록도 함께 넣습니다: 앱이 백그라운드/종료 상태면 Google Play 서비스가
 *    같은 채널(dk_signal_alerts · IMPORTANCE_HIGH)로 즉시 알림을 띄웁니다(앱이 잠들어도 도착).
 *    사용자가 누르면 data 의 url 이 런처 액티비티 intent extras 로 전달됩니다. */
function buildFcmMessage(token, payload) {
  const data = fcmDataOf(payload);
  const p = payload || {};
  const notification = {
    title: data.title || '딮기 시그널',
    body: data.body || '새 소식이 있어요.'
  };
  if (/^https:\/\//i.test(String(p.image || ''))) notification.image = String(p.image);
  const androidNotification = {
    channel_id: 'dk_signal_alerts',
    notification_priority: 'PRIORITY_HIGH',
    default_sound: true,
    default_vibrate_timings: true,
    visibility: 'PUBLIC'
  };
  if (data.tag) androidNotification.tag = data.tag;
  const msg = {
    token: String(token),
    data: data,
    notification: notification,
    android: { priority: 'HIGH', ttl: FCM_TTL, notification: androidNotification }
  };
  return msg;
}

/* FCM HTTP v1 발송 — 결과 모양은 웹 푸시 send() 와 같습니다: sent · gone · error · not_configured · dry_run */
async function sendFcm(target, payload) {
  const sa = fcmServiceAccount();
  if (!sa) return { status: 'not_configured' };
  const message = buildFcmMessage(target.fcmToken, payload);
  lastMessage = message;
  const body = JSON.stringify({ message: message });
  if (process.env.PUSH_DRY_RUN === '1') return { status: 'dry_run', body: body };
  const tok = await fcmAccessToken();
  if (!tok.ok) {
    return { status: 'error', code: tok.code || 0, message: String(tok.message || tok.error || 'fcm_token_failed').slice(0, 200) };
  }
  const url = FCM_API_BASE + encodeURIComponent(sa.project_id) + '/messages:send';
  let res;
  let data = null;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + tok.token, 'Content-Type': 'application/json' },
      body: body
    });
    data = await res.json().catch(function () { return null; });
  } catch (e) {
    return { status: 'error', code: 0, message: String((e && e.message) || e).slice(0, 200) };
  }
  if (res.ok) return { status: 'sent' };
  const err = (data && data.error) || {};
  const details = Array.isArray(err.details) ? err.details : [];
  const detailCode = String((details.filter(function (d) { return d && d.errorCode; })[0] || {}).errorCode || '');
  const statusStr = String(err.status || '');
  const msgText = String(err.message || detailCode || 'send_failed');
  /* 404 · UNREGISTERED · 유효하지 않은 등록 토큰 → 만료(웹 푸시 410 Gone 과 같은 정리) */
  const dead = res.status === 404 || detailCode === 'UNREGISTERED' || statusStr === 'NOT_FOUND'
    || /not a valid FCM registration token|registration token is not valid|requested entity was not found/i.test(msgText);
  return {
    status: dead ? 'gone' : 'error',
    code: res.status || 0,
    message: msgText.slice(0, 200)
  };
}

/* ---------- 구독 정규화 ---------- */
/* 웹 푸시  : { endpoint: 'https://…', keys: { p256dh, auth } }  (기존 그대로)
 * 네이티브 : { fcmToken: '…' } 또는 { endpoint: 'fcm://…' }     → { endpoint: 'fcm://…', fcmToken, platform: 'android-fcm' } */
function isFcmToken(token) {
  const t = String(token || '').trim();
  return t.length >= FCM_TOKEN_MIN && t.length <= FCM_TOKEN_MAX && FCM_TOKEN_RE.test(t);
}

function normSubscription(sub) {
  if (!sub || typeof sub !== 'object') return null;
  const inner = (sub.subscription && typeof sub.subscription === 'object') ? sub.subscription : {};
  const ep = String(sub.endpoint || inner.endpoint || '');
  let token = String(sub.fcmToken || inner.fcmToken || '').trim();
  if (!token && /^fcm:\/\//i.test(ep)) token = ep.replace(/^fcm:\/\//i, '').trim();
  if (token) {
    if (!isFcmToken(token)) return null;
    return { endpoint: 'fcm://' + token, fcmToken: token, platform: 'android-fcm' };
  }
  if (!sub.endpoint) return null;
  const keys = sub.keys || {};
  if (!keys.p256dh || !keys.auth) return null;
  if (!/^https:\/\//.test(sub.endpoint)) return null;
  return { endpoint: sub.endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

/* payload: {title, body, tag, url, kind, lang, image, icon}
 *  v3.39.0 — lang 은 구독자가 고른 화면 언어(api/subscribe 가 sub.lang 으로 저장)를 api/check 가
 *  언어별 페이로드에 담아 보냅니다. 여기서는 'ko' 를 기본값으로만 두고 payload.lang 이 이깁니다.
 *  (잠금화면 알림의 언어 표기·음성 안내에 쓰입니다.) */
async function send(sub, payload) {
  const target = normSubscription(sub);
  if (!target) return { status: 'invalid' };
  /* 안드로이드 네이티브 구독(FCM) — v3.67.29 */
  if (target.fcmToken) return sendFcm(target, payload);
  const body = JSON.stringify(Object.assign({
    icon: './icons/icon-192.png',
    badge: './icons/badge-96.png',
    lang: 'ko'
  }, payload));

  if (process.env.PUSH_DRY_RUN === '1') {
    return { status: 'dry_run', body: body };
  }
  if (!vapidReady()) return { status: 'not_configured' };
  try {
    await webpush.sendNotification(target, body, { TTL: 86400, urgency: 'high' });
    return { status: 'sent' };
  } catch (e) {
    const code = e && e.statusCode ? e.statusCode : 0;
    return {
      status: (code === 404 || code === 410) ? 'gone' : 'error',
      code: code,
      message: (e && (e.body || e.message)) || 'send_failed'
    };
  }
}

/* 전송 없이 암호화 요청만 만들어 보는 검증용 */
function requestDetails(sub, payload) {
  if (!ready()) return null;
  return webpush.generateRequestDetails(normSubscription(sub), JSON.stringify(payload || {}), { TTL: 86400, urgency: 'high' });
}

/* 테스트에서 OAuth2 토큰 캐시를 비웁니다 */
function _resetFcmCache() {
  fcmSaCache = { raw: '', sa: null };
  fcmTokenCache = { key: '', token: '', exp: 0 };
  lastMessage = null;
}

module.exports = {
  /* 기존 웹 푸시 API — 이름·동작 그대로 */
  ready, publicKey, send, requestDetails, normSubscription, subId, goneKey, markGone, isGone, GONE_TTL_SEC,
  /* v3.67.29 — 안드로이드 FCM 네이티브 푸시 */
  vapidReady, fcmReady, fcmAccessToken, normFcmToken: function (sub) { const t = normSubscription(sub); return t && t.fcmToken ? t.fcmToken : ''; },
  buildFcmMessage, serviceAccountFrom,
  lastFcmMessage: function () { return lastMessage; }, _resetFcmCache
};
