#!/usr/bin/env node
/* v3.67.3 — 🔔 푸시 구독 자동 점검 규칙 검증
 *
 *   node tools/check-push-verify.js
 *
 *  확인
 *   ① 권한·알림 설정·구독이 없으면 아무것도 하지 않음('none')
 *   ② 서버가 registered / missing / gone 을 줄 때 각각 할 일
 *   ③ 하루 1회 제한 (endpoint 가 바뀌거나 하루가 지나야 다시 확인)
 *   ④ 서버 응답 해석(statusOf) — 알 수 없는 응답은 손대지 않음
 *
 *  실제 재연결(브라우저)은 tools/check-push-verify-v3673.py 가 가짜 구독으로 확인합니다.
 */
'use strict';
const DKPS = require('../pushsync.js');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}

const HOUR = 3600000;
const DAY = 24 * HOUR;
const EP = 'https://fcm.googleapis.com/wp/abc';

console.log('\n[1] 점검 대상이 아닌 기기');
ok('알림 권한이 없으면 none', DKPS.plan({ permission: 'default', alerts: true, hasSub: true, status: 'gone' }) === 'none');
ok('알림을 모두 끈 기기는 none', DKPS.plan({ permission: 'granted', alerts: false, hasSub: true, status: 'gone' }) === 'none');
ok('브라우저 구독이 없으면 none', DKPS.plan({ permission: 'granted', alerts: true, hasSub: false, status: 'missing' }) === 'none');
ok('아무 정보가 없어도 예외 없이 none', DKPS.plan() === 'none');

console.log('\n[2] 서버 상태별 할 일');
ok('registered → 그대로 (none)', DKPS.plan({ permission: 'granted', alerts: true, hasSub: true, status: 'registered' }) === 'none');
ok('missing → 다시 등록 (endpoint 유지)', DKPS.plan({ permission: 'granted', alerts: true, hasSub: true, status: 'missing' }) === 'reregister');
ok('gone → 새 구독으로 교체', DKPS.plan({ permission: 'granted', alerts: true, hasSub: true, status: 'gone' }) === 'renew');
ok('모르는 status → 아무것도 하지 않음', DKPS.plan({ permission: 'granted', alerts: true, hasSub: true, status: 'unknown' }) === 'none');
ok('서버가 안 되면(status 빈 값) → 그대로', DKPS.plan({ permission: 'granted', alerts: true, hasSub: true, status: '' }) === 'none');

console.log('\n[3] 하루 1회 · endpoint 마다');
const now = Date.UTC(2026, 11, 14, 11, 0, 0);
ok('확인한 적 없으면 확인함', DKPS.due(null, EP, now) === true);
ok('방금 확인한 같은 endpoint 는 건너뜀', DKPS.due({ ep: EP, at: now - HOUR }, EP, now) === false);
ok('23시간 59분 뒤에도 건너뜀', DKPS.due({ ep: EP, at: now - (DAY - 60000) }, EP, now) === false);
ok('24시간이 지나면 다시 확인', DKPS.due({ ep: EP, at: now - DAY - 1000 }, EP, now) === true);
ok('endpoint 가 바뀌면 바로 확인', DKPS.due({ ep: EP, at: now - HOUR }, 'https://fcm.googleapis.com/wp/other', now) === true);
ok('기록이 깨져 있으면 다시 확인', DKPS.due({ ep: EP }, EP, now) === true && DKPS.due('nope', EP, now) === true);
ok('endpoint 가 없으면 확인하지 않음', DKPS.due(null, '', now) === false);
ok('기기 시계가 과거로 돌아가도 다시 확인', DKPS.due({ ep: EP, at: now + 10 * 60000 }, EP, now) === true);
ok('24시간(기본) 상수를 그대로 씀', DKPS.VERIFY_MS === DAY);

console.log('\n[4] 서버 응답 해석');
ok('registered:true → registered', DKPS.statusOf({ ok: true, registered: true, status: 'registered' }) === 'registered');
ok('registered:false → missing', DKPS.statusOf({ ok: true, registered: false, status: 'missing' }) === 'missing');
ok('gone:true → gone', DKPS.statusOf({ ok: true, registered: true, gone: true, status: 'gone' }) === 'gone');
ok('status 만 있어도 읽음 (예전 서버 호환)', DKPS.statusOf({ ok: true, registered: false }) === 'missing');
ok('ok:false (저장소 장애) → 빈 값', DKPS.statusOf({ ok: false, error: 'storage_unavailable' }) === '');
ok('응답이 없으면 빈 값', DKPS.statusOf(null) === '' && DKPS.statusOf(undefined) === '');
ok('알 수 없는 status → registered 로 오해하지 않음', DKPS.statusOf({ ok: true, status: 'unknown' }) === '');

console.log('\n[5] 서버 명단 진단 박스 상태 (v3.67.28)');
ok('미지원 브라우저 → off (박스 숨김)', DKPS.diagState({ unsupported: true, permission: 'granted', hasSub: true, res: { ok: true, registered: true, status: 'registered' } }) === 'off');
ok('권한 꺼짐 → denied', DKPS.diagState({ permission: 'denied', hasSub: true, res: { ok: true, registered: true, status: 'registered' } }) === 'denied');
ok('구독 없음 → nosub', DKPS.diagState({ permission: 'granted', hasSub: false, res: null }) === 'nosub');
ok('registered → registered (✓ 민트 박스)', DKPS.diagState({ permission: 'granted', hasSub: true, res: { ok: true, registered: true, status: 'registered' } }) === 'registered');
ok('missing → missing (경고 박스 · 다시 등록)', DKPS.diagState({ permission: 'granted', hasSub: true, res: { ok: true, registered: false, status: 'missing' } }) === 'missing');
ok('gone → gone (경고 박스 · 새 구독 교체)', DKPS.diagState({ permission: 'granted', hasSub: true, res: { ok: true, registered: true, gone: true, status: 'gone' } }) === 'gone');
ok('저장소 장애(ok:false) → error', DKPS.diagState({ permission: 'granted', hasSub: true, res: { ok: false } }) === 'error');
ok('응답 없음 → error', DKPS.diagState({ permission: 'granted', hasSub: true, res: null }) === 'error');
ok('권한 정보가 없으면 거부로 오해하지 않음', DKPS.diagState({ hasSub: true, res: { ok: true, status: 'registered' } }) === 'registered');

console.log('\n== push verify ==');
console.log(pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
