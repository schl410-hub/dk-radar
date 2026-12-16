/* 웹 푸시(VAPID) 발송
 * VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY 가 없으면 발송하지 않고 상태만 알려 줍니다.
 * PUSH_DRY_RUN=1 이면 실제 전송 없이 로그만 남깁니다(로컬 검증용).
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
function ready() {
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

function normSubscription(sub) {
  if (!sub || !sub.endpoint) return null;
  const keys = sub.keys || {};
  if (!keys.p256dh || !keys.auth) return null;
  if (!/^https:\/\//.test(sub.endpoint)) return null;
  return { endpoint: sub.endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

/* payload: {title, body, tag, url, kind, lang}
 *  v3.39.0 — lang 은 구독자가 고른 화면 언어(api/subscribe 가 sub.lang 으로 저장)를 api/check 가
 *  언어별 페이로드에 담아 보냅니다. 여기서는 'ko' 를 기본값으로만 두고 payload.lang 이 이깁니다.
 *  (잠금화면 알림의 언어 표기·음성 안내에 쓰입니다.) */
async function send(sub, payload) {
  const target = normSubscription(sub);
  if (!target) return { status: 'invalid' };
  const body = JSON.stringify(Object.assign({
    icon: './icons/icon-192.png',
    badge: './icons/badge-96.png',
    lang: 'ko'
  }, payload));

  if (process.env.PUSH_DRY_RUN === '1') {
    return { status: 'dry_run', body: body };
  }
  if (!ready()) return { status: 'not_configured' };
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

module.exports = { ready, publicKey, send, requestDetails, normSubscription, subId, goneKey, markGone, isGone, GONE_TTL_SEC };
