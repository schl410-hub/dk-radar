#!/usr/bin/env node
/* v3.67.29 — 📱 안드로이드 FCM 네이티브 푸시 검증 (외부 네트워크 없음)
 *
 *   node tools/check-fcm-push.js
 *
 *  확인
 *   ① normSubscription — fcmToken / fcm://endpoint 를 안드로이드 구독으로 정규화, 웹 구독 모양은 그대로
 *   ② buildFcmMessage — v3.67.35 data-only: data(title·body·url·icon·image·tag·kind·lang) + android.priority HIGH · ttl 24시간, notification 블록 없음
 *   ③ 서비스 계정 OAuth2 JWT 서명·토큰 교환·messages:send 요청 (가짜 fetch · 실제 RSA 키)
 *   ④ 404 · UNREGISTERED · 잘못된 등록 토큰 → gone / 그 외 오류 → error
 *   ⑤ FIREBASE_SERVICE_ACCOUNT_JSON 이 없으면 조용히 not_configured (기존 웹 푸시 영향 없음)
 *   ⑥ /api/subscribe — FCM 구독 저장·조회(truth=1)·변화 없음·force·테스트 발송·만료 정리
 */
'use strict';
const crypto = require('crypto');
const { EventEmitter } = require('events');

/* 저장소: 메모리 백엔드 + DK_ALLOW_MEMORY_STORE 허용 (독립 실행) */
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.KV_REST_API_URL;
delete process.env.KV_REST_API_TOKEN;
process.env.DK_ALLOW_MEMORY_STORE = '1';
delete process.env.PUSH_DRY_RUN;
delete process.env.VAPID_PUBLIC_KEY;
delete process.env.VAPID_PRIVATE_KEY;
delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

const realFetch = global.fetch;
let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); }
}
function b64uDecode(s) { return Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'); }

function call(handler, opts) {
  const o = opts || {};
  return new Promise(function (resolve) {
    const req = new EventEmitter();
    req.method = o.method || 'GET';
    req.url = o.url || '/api/x';
    req.headers = o.headers || {};
    if (o.body !== undefined) req.body = typeof o.body === 'string' ? o.body : JSON.stringify(o.body);
    const res = {
      statusCode: 200, headers: {}, headersSent: false, body: '',
      setHeader: function (k, v) { this.headers[k.toLowerCase()] = v; },
      status: function (c) { this.statusCode = c; return this; },
      send: function (b) { this.headersSent = true; this.body = b; return this; },
      end: function (b) { this.headersSent = true; if (b !== undefined) this.body = b; return this; }
    };
    Promise.resolve(handler(req, res)).then(function () {
      let json = null;
      try { json = JSON.parse(res.body); } catch (e) {}
      resolve({ status: res.statusCode, json: json, raw: res.body });
    }).catch(function (e) { resolve({ status: 0, json: null, error: String((e && e.stack) || e) }); });
  });
}

async function main() {
  const push = require('../api/_lib/push');
  const store = require('../api/_lib/store');
  const subscribe = require('../api/subscribe');

  /* 테스트용 RSA 키 · 서비스 계정 */
  const keys = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });
  const SA = {
    type: 'service_account',
    project_id: 'dk-signal-test',
    private_key_id: 'test-key',
    private_key: keys.privateKey,
    client_email: 'dk-signal-test@dk-signal-test.iam.gserviceaccount.com',
    token_uri: 'https://oauth2.googleapis.com/token'
  };
  const SA_JSON = JSON.stringify(SA);
  const TOKEN = 'fcm_test_token:APA91bH_abcdefghijklmnop_1234567890-TestToken';
  const Q = 3000; /* delayMs 0 대신 1ms도 되지만 0 그대로 허용 */

  console.log('\n[1] 구독 정규화');
  ok('fcmToken 만 있으면 fcm://endpoint 로 정규화',
    (function () { const s = push.normSubscription({ fcmToken: TOKEN }); return s && s.endpoint === 'fcm://' + TOKEN && s.fcmToken === TOKEN && s.platform === 'android-fcm'; })());
  ok('endpoint fcm://… 도 같은 구독으로 정규화',
    (function () { const s = push.normSubscription({ endpoint: 'fcm://' + TOKEN }); return s && s.fcmToken === TOKEN; })());
  ok('subscription.fcmToken 도 받음',
    (function () { const s = push.normSubscription({ subscription: { fcmToken: TOKEN } }); return s && s.fcmToken === TOKEN; })());
  ok('너무 짧은 토큰은 거절', push.normSubscription({ fcmToken: 'abc' }) === null);
  ok('공백이 든 토큰은 거절', push.normSubscription({ fcmToken: 'fcm token with space 1234' }) === null);
  ok('웹 구독 모양은 예전 그대로',
    (function () { const s = push.normSubscription({ endpoint: 'https://fcm.googleapis.com/wp/abc', keys: { p256dh: 'p', auth: 'a' } }); return s && s.endpoint === 'https://fcm.googleapis.com/wp/abc' && !s.fcmToken && s.keys.p256dh === 'p'; })());
  ok('웹 구독에 키가 없으면 null (기존 규칙)', push.normSubscription({ endpoint: 'https://x.test/a', keys: {} }) === null);
  ok('FCM 구독 id 는 fcm://endpoint 의 sha256 앞 16자',
    push.subId('fcm://' + TOKEN) === crypto.createHash('sha256').update('fcm://' + TOKEN).digest('hex').slice(0, 16));

  console.log('\n[2] FCM 메시지 모양 (v3.67.35 data-only)');
  const payload = {
    title: '솔로랭크 결과 · 도란', body: '도란 승리 (20승 2패)',
    url: './?tab=solo&player=doran', icon: './assets/champ/icon/Ahri.png',
    image: './assets/champ/splash/Ahri.jpg',
    tag: 'solo-doran-main-123', kind: 'solo', lang: 'ko'
  };
  const msg = push.buildFcmMessage(TOKEN, payload);
  ok('token', msg.token === TOKEN);
  ok('data 필드 전부 문자열', ['title', 'body', 'url', 'icon', 'image', 'tag', 'kind', 'lang'].every(function (k) { return typeof msg.data[k] === 'string' && msg.data[k] === payload[k]; }));
  ok('android.priority HIGH · ttl 24시간', msg.android && msg.android.priority === 'HIGH' && msg.android.ttl === '86400s');
  ok('data-only — notification 블록 없음(백그라운드에서도 onMessageReceived 가 직접 그림)',
    !('notification' in msg) && !msg.android.notification && Object.keys(msg).sort().join(',') === 'android,data,token');
  ok('상대경로 icon · image 그대로 전달(DkNotifications.resolveUrl 이 SITE_URL 기준으로 해석)',
    msg.data.icon === './assets/champ/icon/Ahri.png' && msg.data.image === './assets/champ/splash/Ahri.jpg');
  ok('절대경로 icon · image 도 그대로 전달',
    (function () {
      const m = push.buildFcmMessage(TOKEN, { title: 't', body: 'b', icon: 'https://ddragon.leagueoflegends.com/x.png', image: 'https://ddragon.leagueoflegends.com/s.jpg' });
      return m.data.icon === 'https://ddragon.leagueoflegends.com/x.png' && m.data.image === 'https://ddragon.leagueoflegends.com/s.jpg';
    })());
  ok('빈 data 값은 넣지 않음', (function () { const m = push.buildFcmMessage(TOKEN, { title: 't', body: 'b' }); return !('image' in m.data) && !('tag' in m.data) && !('icon' in m.data) && m.data.lang === 'ko'; })());

  console.log('\n[3] 서비스 계정 없음 → not_configured (웹 푸시 무영향)');
  ok('fcmReady false', push.fcmReady() === false);
  ok('ready(=VAPID∪FCM) false', push.ready() === false);
  const nc = await push.send({ endpoint: 'fcm://' + TOKEN, fcmToken: TOKEN }, payload);
  ok('FCM 구독 send → not_configured', nc && nc.status === 'not_configured', nc);
  process.env.PUSH_DRY_RUN = '1';
  const dryWeb = await push.send({ endpoint: 'https://fcm.googleapis.com/wp/abc', keys: { p256dh: 'p', auth: 'a' } }, payload);
  ok('웹 구독 dry_run 본문은 예전 그대로(icon·badge·lang)', dryWeb.status === 'dry_run' && JSON.parse(dryWeb.body).badge === './icons/badge-96.png', dryWeb.status);
  delete process.env.PUSH_DRY_RUN;

  console.log('\n[4] FCM HTTP v1 발송 (가짜 fetch · 실제 RSA 서명)');
  process.env.FIREBASE_SERVICE_ACCOUNT_JSON = SA_JSON;
  ok('fcmReady true · ready true', push.fcmReady() === true && push.ready() === true);
  const calls = [];
  let fcmReply = { status: 200, body: { name: 'projects/dk-signal-test/messages/1' } };
  global.fetch = async function (url, opts) {
    const u = String(url);
    calls.push({ url: u, opts: opts || {} });
    if (u === SA.token_uri) {
      return new Response(JSON.stringify({ access_token: 'test-access-token', expires_in: 3600, token_type: 'Bearer' }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (u === 'https://fcm.googleapis.com/v1/projects/dk-signal-test/messages:send') {
      return new Response(JSON.stringify(fcmReply.body), { status: fcmReply.status, headers: { 'content-type': 'application/json' } });
    }
    throw new Error('unexpected fetch ' + u);
  };
  push._resetFcmCache();
  const sent = await push.send({ endpoint: 'fcm://' + TOKEN, fcmToken: TOKEN }, payload);
  ok('send → sent', sent && sent.status === 'sent', sent);
  ok('OAuth2 토큰 교환 1회 호출', calls.filter(function (c) { return c.url === SA.token_uri; }).length === 1, calls.length);
  const tokenCall = calls.filter(function (c) { return c.url === SA.token_uri; })[0];
  if (tokenCall) {
    const form = new URLSearchParams(String(tokenCall.opts.body || ''));
    ok('grant_type jwt-bearer', form.get('grant_type') === 'urn:ietf:params:oauth:grant-type:jwt-bearer');
    const assertion = form.get('assertion') || '';
    const parts = assertion.split('.');
    ok('JWT 3부분', parts.length === 3);
    if (parts.length === 3) {
      const head = JSON.parse(b64uDecode(parts[0]));
      const claims = JSON.parse(b64uDecode(parts[1]));
      ok('JWT 헤더 alg RS256', head.alg === 'RS256' && head.typ === 'JWT');
      ok('JWT 클레임 iss · scope · aud · 기간',
        claims.iss === SA.client_email && claims.scope === 'https://www.googleapis.com/auth/firebase.messaging' &&
        claims.aud === SA.token_uri && claims.exp - claims.iat === 3600);
      const verifier = crypto.createVerify('RSA-SHA256');
      verifier.update(parts[0] + '.' + parts[1]);
      ok('JWT 서명이 서비스 계정 공개키로 검증됨', verifier.verify(keys.publicKey, Buffer.from(parts[2], 'base64url')));
    }
  }
  const sendCall = calls.filter(function (c) { return c.url.indexOf('messages:send') > -1; })[0];
  ok('messages:send URL 이 프로젝트 경로', !!sendCall && sendCall.url === 'https://fcm.googleapis.com/v1/projects/dk-signal-test/messages:send');
  ok('Authorization Bearer 액세스 토큰', !!sendCall && sendCall.opts.headers.Authorization === 'Bearer test-access-token');
  const sentBody = sendCall ? JSON.parse(sendCall.opts.body) : null;
  ok('요청 본문 그대로 전달(data-only · notification 없음)', !!sentBody && sentBody.message.token === TOKEN && sentBody.message.data.url === payload.url && sentBody.message.data.icon === payload.icon && sentBody.message.android.priority === 'HIGH' && !sentBody.message.notification && !sentBody.message.android.notification);

  const sent2 = await push.send({ endpoint: 'fcm://' + TOKEN, fcmToken: TOKEN }, payload);
  ok('두 번째 발송도 sent · 토큰 교환은 다시 하지 않음(캐시)',
    sent2.status === 'sent' && calls.filter(function (c) { return c.url === SA.token_uri; }).length === 1);

  console.log('\n[5] 만료 · 오류 응답');
  fcmReply = { status: 404, body: { error: { code: 404, status: 'NOT_FOUND', message: 'Requested entity was not found.', details: [{ errorCode: 'UNREGISTERED' }] } } };
  const g1 = await push.send({ endpoint: 'fcm://' + TOKEN, fcmToken: TOKEN }, payload);
  ok('404 UNREGISTERED → gone', g1.status === 'gone', g1);
  fcmReply = { status: 400, body: { error: { code: 400, status: 'INVALID_ARGUMENT', message: 'The registration token is not a valid FCM registration token' } } };
  const g2 = await push.send({ endpoint: 'fcm://' + TOKEN, fcmToken: TOKEN }, payload);
  ok('잘못된 등록 토큰 → gone', g2.status === 'gone', g2);
  fcmReply = { status: 503, body: { error: { code: 503, status: 'UNAVAILABLE', message: 'The service is currently unavailable.' } } };
  const g3 = await push.send({ endpoint: 'fcm://' + TOKEN, fcmToken: TOKEN }, payload);
  ok('일시 오류 503 → error (구독 유지)', g3.status === 'error' && g3.code === 503, g3);
  fcmReply = { status: 200, body: { name: 'ok' } };

  console.log('\n[6] /api/subscribe — FCM 구독 저장 · 조회 · 테스트 발송');
  const fcmBody = {
    fcmToken: TOKEN, platform: 'android-fcm',
    prefs: { solo: ['doran', 'bogus'], show: ['doran'], official: true, live: true, notice: false, spoilerBlock: true },
    lang: 'ja', ua: 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 DKAndroid'
  };
  const p1 = await call(subscribe, { method: 'POST', url: '/api/subscribe', body: fcmBody });
  ok('POST 200 ok · id', p1.status === 200 && p1.json.ok === true && p1.json.id === push.subId('fcm://' + TOKEN), p1.json);
  ok('prefs 그대로 (이상한 선수는 거름)', p1.json && JSON.stringify(p1.json.prefs.solo) === '["doran"]' && p1.json.prefs.notice === false && p1.json.prefs.spoilerBlock === true);
  ok('언어 저장', p1.json && p1.json.lang === 'ja');
  const rows = await store.getJSON('dk:subs');
  const row = Array.isArray(rows) ? rows.filter(function (r) { return r.id === p1.json.id; })[0] : null;
  ok('dk:subs 행: endpoint fcm:// · fcmToken · platform android-fcm · keys 없음',
    !!row && row.endpoint === 'fcm://' + TOKEN && row.fcmToken === TOKEN && row.platform === 'android-fcm' && !row.keys,
    row && Object.keys(row).join(','));
  const gget = await call(subscribe, { url: '/api/subscribe?endpoint=' + encodeURIComponent('fcm://' + TOKEN) + '&truth=1' });
  ok('GET truth=1 registered', gget.json && gget.json.registered === true && gget.json.status === 'registered' && JSON.stringify(gget.json.prefs.solo) === '["doran"]', gget.json);
  const p2 = await call(subscribe, { method: 'POST', url: '/api/subscribe', body: fcmBody });
  ok('같은 값 다시 POST → unchanged (목록 안 씀)', p2.json && p2.json.unchanged === true && p2.json.ok === true, p2.json);
  const p3 = await call(subscribe, { method: 'POST', url: '/api/subscribe', body: Object.assign({}, fcmBody, {
    prefs: { solo: ['showmaker'], show: ['showmaker'], official: false, live: false, notice: false, spoilerBlock: false }, force: true
  }) });
  ok('force 변경 POST → 저장', p3.json && p3.json.ok === true && JSON.stringify(p3.json.prefs.solo) === '["showmaker"]', p3.json);

  const fcmBefore = calls.length;
  const test1 = await call(subscribe, { method: 'POST', url: '/api/subscribe', body: { action: 'test', fcmToken: TOKEN, title: '테스트 제목', body: '테스트 본문', lang: 'ko', delayMs: 0 } });
  ok('테스트 발송 200 sent', test1.status === 200 && test1.json && test1.json.ok === true && test1.json.sent === true, test1.json);
  const tcall = calls.slice(fcmBefore).filter(function (c) { return c.url.indexOf('messages:send') > -1; })[0];
  const tmsg = tcall ? JSON.parse(tcall.opts.body).message : null;
  ok('테스트 메시지 title/body/tag/url', !!tmsg && tmsg.data.title === '테스트 제목' && tmsg.data.body === '테스트 본문' && tmsg.data.tag === 'dk-signal-test' && tmsg.data.url === './', tmsg && tmsg.data);

  /* 만료 토큰 테스트 발송 → 502 renew + dk:push:gone */
  const TOKEN2 = 'fcm_test_token:APA91bH_expired_expired_expired_9876543210';
  await call(subscribe, { method: 'POST', url: '/api/subscribe', body: { fcmToken: TOKEN2, prefs: { solo: ['doran'] } } });
  fcmReply = { status: 404, body: { error: { code: 404, status: 'NOT_FOUND', message: 'Requested entity was not found.', details: [{ errorCode: 'UNREGISTERED' }] } } };
  const testGone = await call(subscribe, { method: 'POST', url: '/api/subscribe', body: { action: 'test', fcmToken: TOKEN2, delayMs: 0 } });
  ok('만료 토큰 테스트 → 502 · renew:true', testGone.status === 502 && testGone.json && testGone.json.renew === true && testGone.json.status === 'gone', testGone.json);
  ok('dk:push:gone 표시됨', await push.isGone(push.subId('fcm://' + TOKEN2)) === true);
  const gget2 = await call(subscribe, { url: '/api/subscribe?endpoint=' + encodeURIComponent('fcm://' + TOKEN2) + '&truth=1' });
  ok('GET → status gone', gget2.json && gget2.json.status === 'gone', gget2.json);
  fcmReply = { status: 200, body: { name: 'ok' } };

  /* DELETE (fcmToken 으로도 지움) */
  const del = await call(subscribe, { method: 'DELETE', url: '/api/subscribe', body: { fcmToken: TOKEN } });
  ok('DELETE removed:true', del.status === 200 && del.json && del.json.removed === true, del.json);
  const gget3 = await call(subscribe, { url: '/api/subscribe?endpoint=' + encodeURIComponent('fcm://' + TOKEN) });
  ok('삭제 뒤 GET missing', gget3.json && gget3.json.registered === false && gget3.json.status === 'missing', gget3.json);

  console.log('\n[7] FCM 키가 빠졌을 때 테스트 → 503 push_not_configured');
  delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  push._resetFcmCache();
  ok('FCM 키 제거 후 ready false', push.ready() === false);
  const testNc = await call(subscribe, { method: 'POST', url: '/api/subscribe', body: { action: 'test', fcmToken: TOKEN, delayMs: 0 } });
  ok('테스트 503 · push_not_configured', testNc.status === 503 && testNc.json && testNc.json.error === 'push_not_configured', testNc.json);

  /* 정리 */
  global.fetch = realFetch;
  process.env.FIREBASE_SERVICE_ACCOUNT_JSON = SA_JSON;

  console.log('\n== fcm push ==');
  console.log(pass + ' passed, ' + fail + ' failed');
  if (fail) process.exit(1);
}

main().catch(function (e) { console.error(e); process.exit(1); });
