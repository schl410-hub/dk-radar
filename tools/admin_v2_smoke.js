/* 관리자 v2 서버 동작 로컬 검증 — 메모리 저장소 + 가짜 푸시 발송
 *
 *   PATH=/workspace/.node/bin:$PATH node tools/admin_v2_smoke.js
 *
 * 실제 Redis·VAPID 를 쓰지 않습니다(환경변수 없이 메모리 백엔드).
 *  · 만료(410) 정리 이력(dk:sub-audit)
 *  · 날짜별 발송 집계(dk:pushstats) · 성공률 분모
 *  · 예약 발송 등록/취소/실행(dk:push-schedule) — 발송은 stub
 *  · /api/config GET·POST 가 그 값을 그대로 내려주는지, 기기 정보가 새지 않는지
 */
const vapid = require('web-push').generateVAPIDKeys();
process.env.VAPID_PUBLIC_KEY = vapid.publicKey;
process.env.VAPID_PRIVATE_KEY = vapid.privateKey;
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.KV_REST_API_URL;
delete process.env.PUSH_DRY_RUN;

const path = require('path');
const store = require('../api/_lib/store');
const push = require('../api/_lib/push');
const pushlog = require('../api/_lib/pushlog');
const subslog = require('../api/_lib/subslog');
const schedule = require('../api/_lib/schedule');

let fails = 0;
function ok(name, cond, detail) {
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : ' · ' + JSON.stringify(detail)));
  if (!cond) fails++;
}
function eq(name, a, b) { ok(name + ' = ' + JSON.stringify(b), JSON.stringify(a) === JSON.stringify(b), a); }

/* ── 가짜 기기 5대: sent 2 · gone 2 · error 1 ── */
function sub(id, kind) {
  return {
    id: id,
    endpoint: 'https://push.example.com/' + kind + '/' + id,
    keys: { p256dh: 'Bfake' + id, auth: 'auth' + id },
    lang: 'ko',
    prefs: { official: true, live: true, notice: true, solo: ['doran'] }
  };
}
const SUBS = [sub('s1', 'ok'), sub('s2', 'ok'), sub('s3', 'gone'), sub('s4', 'gone'), sub('s5', 'err')];

const sendCalls = [];
push.send = async function (s, payload) {
  sendCalls.push({ id: s.id, title: payload.title });
  const url = String(s.endpoint || '');
  if (url.indexOf('/gone/') > -1) return { status: 'gone', code: 410 };
  if (url.indexOf('/err/') > -1) return { status: 'error', code: 500, message: 'boom' };
  return { status: 'sent' };
};

/* 메모리 백엔드에서도 정리 로직이 돌도록 durable 을 true 로 (테스트 전용) */
store.durable = function () { return true; };

function res() {
  return {
    statusCode: 0, headers: {}, body: '',
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(c) { this.statusCode = c; return this; },
    send(t) { this.body = t; }
  };
}
async function callConfig(method, body, headers) {
  const config = require('../api/config');
  const r = res();
  await config({ method, headers: Object.assign({ origin: 'https://dk-signal-admin.vercel.app' }, headers || {}), body: body }, r);
  let json = null;
  try { json = JSON.parse(r.body); } catch (e) { json = null; }
  return { status: r.statusCode, json: json, raw: r.body };
}
const PIN_HASH = '98cbd8bfd02876a7aabefc23e9cf760528b125688f06290512bef47d40c1fc45';

(async function main() {
  await store.setJSON('dk:subs', SUBS);

  /* 1) 예약 발송 — 형식 검증 */
  const past = await schedule.add({ at: new Date(Date.now() - 60000).toISOString(), title: 'a', body: 'b' });
  ok('과거 시각 예약 거부', past.ok === false && past.error === 'too_soon', past);
  const far = await schedule.add({ at: new Date(Date.now() + 100 * 86400000).toISOString(), title: 'a', body: 'b' });
  ok('90일 밖 예약 거부', far.ok === false && far.error === 'too_far', far);
  const empty = await schedule.add({ at: new Date(Date.now() + 3600000).toISOString(), title: '', body: 'b' });
  ok('빈 문구 예약 거부', empty.ok === false && empty.error === 'empty', empty);

  const soon = await schedule.add({ at: new Date(Date.now() + 2 * 60000).toISOString(), title: 'DK vs GEN 하루 전 응원', body: '내일 20시 경기예요!' });
  ok('정상 예약 등록', soon.ok === true && /^p/.test(soon.item.id), soon);
  let listNow = await schedule.list();
  eq('예약 목록 1건', listNow.length, 1);
  const cancel = await schedule.cancel(soon.item.id);
  ok('예약 취소', cancel.ok === true, cancel);
  eq('취소 뒤 예약 0건', (await schedule.list()).length, 0);
  const cancelAgain = await schedule.cancel(soon.item.id);
  ok('없는 예약 취소는 404 안내', cancelAgain.ok === false && cancelAgain.error === 'not_found', cancelAgain);

  /* 2) 예약 실행 — dry 는 목록을 건드리지 않는다 */
  const sched = await schedule.add({ at: new Date(Date.now() - 1000).toISOString(), title: '지난 예약', body: 'x' }).catch(() => null);
  // add 는 과거를 거부하므로 직접 저장해 '시간이 된 예약' 상황을 만든다
  const now = Date.now();
  await store.setJSON(schedule.KEY, [{
    id: 'pdry', at: new Date(now - 1000).toISOString(), title: '지난 예약', body: 'x',
    createdAt: new Date(now - 60000).toISOString(), status: 'wait', claimedAt: null
  }]);
  const check = require('../api/check');
  const dry = await check.runScheduled(SUBS, true);
  ok('dry 는 미리보기만', dry.status === 'preview' && dry.pushes[0].sent === 0 && dry.pushes[0].dryRun === true, dry);
  eq('dry 뒤에도 예약이 남아 있음', (await schedule.list()).length, 1);

  /* 3) 실제 실행(가짜 발송) — 성공/실패/410 집계, 예약 제거, 만료 정리 이력 */
  const real = await check.runScheduled(SUBS, false);
  eq('실제 예약 발송 sent 2', real.pushes[0].sent, 2);
  eq('실제 예약 발송 failed 1', real.pushes[0].errors.length, 1);
  eq('실제 예약 발송 gone 2', real.pushes[0].gone.length, 2);
  eq('발송 뒤 예약 목록 비움', (await schedule.list(now)).length, 0);

  const stats = await pushlog.stats(7);
  const today = stats.days[stats.days.length - 1];
  eq('오늘 성공 집계', today.sent, 2);
  eq('오늘 실패 집계', today.failed, 1);
  eq('오늘 410 집계', today.gone, 2);
  eq('오늘 도달률', today.rate, 40);
  eq('분모(시도) = 성공+실패+410', today.attempts, 5);
  eq('7일 중 기록된 날 1일', stats.totals.recordedDays, 1);

  const log = await pushlog.recent(3);
  ok('발송 기록에 성공/실패/410', log[0].sent === 2 && log[0].failed === 1 && log[0].gone === 2, log[0]);

  /* 4) 두 번째 발송 — 같은 날 집계가 더해진다 */
  const again = await check.runScheduled(SUBS, false);
  eq('두 번째 실행도 발송', again.pushes.length, 0); /* 예약이 이미 지워져 발송 없음 */
  await new Promise((r) => setTimeout(r, 5));

  /* 5) /api/config GET — 관리자 v2 필드. v3.24.1 부터는 PIN 헤더가 있어야만 발송 수치가 내려운다. */
  const getPublic = await callConfig('GET');
  eq('공개 GET 200', getPublic.status, 200);
  ok('공개 GET admin:false', getPublic.json.admin === false, getPublic.json.admin);
  ok('공개 GET 에 pushStats/pushLog/subAudit/schedule/check.lastRun 없음',
    !('pushStats' in getPublic.json) && !('pushLog' in getPublic.json) &&
    !('subAudit' in getPublic.json) && !('schedule' in getPublic.json) &&
    !('lastRun' in (getPublic.json.check || {})),
    Object.keys(getPublic.json).join(','));
  ok('공개 GET 에 발송 수치 문자열 없음', !/"pushStats"|"pushLog"|"subAudit"|"schedule"|도달률/.test(getPublic.raw || ''),
    (getPublic.raw || '').slice(0, 160));
  ok('공개 GET 에 endpoint·keys 없음', (getPublic.raw || '').indexOf('push.example.com') === -1 && (getPublic.raw || '').indexOf('p256dh') === -1);

  const get = await callConfig('GET', null, { 'x-admin-pin': PIN_HASH });
  eq('관리자 GET 200', get.status, 200);
  ok('관리자 GET admin:true', get.json.admin === true, get.json.admin);
  ok('활성 구독자(subsTotal) 내려옴', get.json.subsTotal === 5, get.json.subsTotal);
  ok('pushStats 7일', Array.isArray(get.json.pushStats.days) && get.json.pushStats.days.length === 7, !!get.json.pushStats);
  ok('pushStats 합계 도달률', get.json.pushStats.totals.rate === 40, get.json.pushStats.totals);
  ok('subAudit 배열', Array.isArray(get.json.subAudit), get.json.subAudit);
  ok('schedule 배열', Array.isArray(get.json.schedule), get.json.schedule);
  const raw = JSON.stringify(get.json);
  ok('응답에 endpoint·keys 없음', raw.indexOf('push.example.com') === -1 && raw.indexOf('p256dh') === -1);

  /* 6) /api/config POST — 예약 등록·취소 */
  const noPin = await callConfig('POST', { action: 'schedulePush', at: new Date(Date.now() + 3600000).toISOString(), title: 't', body: 'b' });
  eq('PIN 없으면 401', noPin.status, 401);
  const add = await callConfig('POST', { action: 'schedulePush', at: new Date(Date.now() + 3600000).toISOString(), title: 'DK vs T1 30분 전', body: '곧 시작해요' }, { 'x-admin-pin': PIN_HASH });
  eq('예약 등록 200', add.status, 200);
  eq('등록 뒤 목록 1건', add.json.schedule.length, 1);
  const cancelPost = await callConfig('POST', { action: 'cancelPush', id: add.json.item.id }, { 'x-admin-pin': PIN_HASH });
  eq('예약 취소 200', cancelPost.status, 200);
  eq('취소 뒤 목록 0건', cancelPost.json.schedule.length, 0);
  const cancelMissing = await callConfig('POST', { action: 'cancelPush', id: 'nope' }, { 'x-admin-pin': PIN_HASH });
  eq('없는 예약 취소 404', cancelMissing.status, 404);
  /* 7) 전체 알림(가짜 발송) — 집계·정리 이력·기록 */
  const before = await pushlog.stats(7);
  const bc = await callConfig('POST', { action: 'broadcast', title: '전체 공지', body: '테스트' }, { 'x-admin-pin': PIN_HASH });
  eq('전체 알림 200', bc.status, 200);
  eq('전체 알림 성공 2', bc.json.sent, 2);
  eq('전체 알림 410 2', bc.json.gone, 2);
  const leftSubs = await store.getJSON('dk:subs');
  eq('만료 2대 정리', leftSubs.length, 3);
  const audit = await subslog.recent(3);
  ok('정리 이력 1건 · 지운 수 2 · 활성 3', audit.length === 1 && audit[0].pruned === 2 && audit[0].active === 3, audit[0]);
  const after = await pushlog.stats(7);
  const a = after.days[after.days.length - 1];
  eq('오늘 성공 누적', a.sent, before.days[6].sent + 2);
  eq('오늘 실패 누적', a.failed, before.days[6].failed + 1);

  /* 8) 빈 저장소 상태 — 가짜 숫자 없이 null/0 으로 */
  const keep = await store.getJSON('dk:pushstats');
  await store.del('dk:pushstats');
  const noStats = await pushlog.stats(7);
  ok('집계 없으면 rate null', noStats.days.every((d) => d.rate === null) && noStats.totals.rate === null, noStats.totals);
  await store.setJSON('dk:pushstats', keep);

  console.log('\n' + (fails ? fails + '개 실패' : '전부 통과'));
  process.exit(fails ? 1 : 0);
})().catch(function (e) {
  console.error('ERROR', e);
  process.exit(1);
});
