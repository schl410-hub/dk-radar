#!/usr/bin/env node
/* v3.24.1 라이브 검증 — /api/config 의 발송 수치가 관리자 PIN 뒤로만 내려오는지.
 *
 *   node tools/verify_config_privacy.js                       # 운영(https://dk-signal.vercel.app)
 *   node tools/verify_config_privacy.js http://127.0.0.1:8791 # 로컬 dev_server
 *
 * 확인:
 *   1) 공개 GET — pushStats·pushLog·subAudit·schedule·check.lastRun 키가 없고 admin:false
 *   2) 공개 GET 본문 어디에도 발송 성공/실패·도달률 문자열이 없음
 *   3) 팬 공개 notifRecent 는 그대로 있고, 각 항목에 발송 수치가 없음
 *   4) X-Admin-Pin 헤더를 붙인 GET — admin:true + 네 값이 모두 내려옴
 *   5) PIN 없는 POST — 401(pin_required) 그대로
 */
const BASE = (process.argv[2] || 'https://dk-signal.vercel.app').replace(/\/+$/, '');
const PIN_HASH = '98cbd8bfd02876a7aabefc23e9cf760528b125688f06290512bef47d40c1fc45';
const NEED = ['pushStats', 'pushLog', 'subAudit', 'schedule'];
const STAT_FIELDS = ['sent', 'failed', 'gone', 'targets', 'attempts', 'rate'];

let bad = 0;
function check(name, ok, detail) {
  if (!ok) bad++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail === undefined ? '' : ' :: ' + detail));
}

async function getJson(path, headers) {
  const res = await fetch(BASE + path, { headers: headers || {}, cache: 'no-store' });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { json = null; }
  return { status: res.status, json: json, raw: text };
}

(async function main() {
  console.log('# ' + BASE);

  const pub = await getJson('/api/config');
  check('공개 GET 200', pub.status === 200, pub.status);
  check('공개 GET admin:false', !!pub.json && pub.json.admin === false, pub.json && pub.json.admin);
  check('공개 GET 에 ' + NEED.join('·') + ' 없음',
    !!pub.json && NEED.every(function (k) { return !(k in pub.json); }),
    pub.json && Object.keys(pub.json).join(','));
  check('공개 GET 에 check.lastRun 없음',
    !!pub.json && !!pub.json.check && !('lastRun' in pub.json.check),
    pub.json && JSON.stringify(pub.json.check));
  check('공개 본문에 pushStats/pushLog/도달률 문자열 없음',
    !/"pushStats"|"pushLog"|"subAudit"|도달률|발송 성공률/.test(pub.raw), (pub.raw || '').slice(0, 120));
  check('공개 본문에 성공/실패/410 건수 필드 없음',
    !/"failed":|"gone":|"rate":/.test(pub.raw), (pub.raw || '').slice(0, 120));

  const notifs = (pub.json && pub.json.notifRecent) || [];
  check('팬 공개 notifRecent 는 배열', Array.isArray(notifs), notifs.length);
  const leaky = notifs.filter(function (n) {
    return n && STAT_FIELDS.some(function (k) { return k in n; });
  });
  check('notifRecent 항목에 발송 수치 없음', leaky.length === 0, leaky.length);

  const adm = await getJson('/api/config', { 'X-Admin-Pin': PIN_HASH });
  check('관리자 GET 200', adm.status === 200, adm.status);
  check('관리자 GET admin:true', !!adm.json && adm.json.admin === true, adm.json && adm.json.admin);
  check('관리자 GET 에 네 값 모두 있음',
    !!adm.json && NEED.every(function (k) { return k in adm.json; }) && !!adm.json.check && ('lastRun' in adm.json.check),
    adm.json && Object.keys(adm.json).join(','));
  check('관리자 pushStats 7일', !!adm.json && !!adm.json.pushStats && adm.json.pushStats.days.length === 7,
    adm.json && adm.json.pushStats && adm.json.pushStats.days.length);

  const wrong = await getJson('/api/config', { 'X-Admin-Pin': 'a'.repeat(64) });
  check('틀린 PIN GET 은 공개 응답', wrong.status === 200 && wrong.json.admin === false &&
    !('pushStats' in wrong.json), wrong.json && wrong.json.admin);

  const post = await fetch(BASE + '/api/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'setBanner', text: 'x', enabled: false })
  });
  const postJson = await post.json().catch(function () { return {}; });
  check('PIN 없는 POST 401', post.status === 401 && postJson.error === 'pin_required', post.status + ' ' + postJson.error);

  console.log(bad ? '\n실패 ' + bad + '건' : '\n전부 통과');
  process.exit(bad ? 1 : 0);
})().catch(function (e) {
  console.error('오류: ' + (e && e.message));
  process.exit(1);
});
