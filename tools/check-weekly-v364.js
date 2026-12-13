#!/usr/bin/env node
/* v3.64.0 — 주간 한정 히든 서버 로직 점검 (메모리 저장소 · 모의 시계)
 *
 *  node tools/check-weekly-v364.js
 *
 *  확인: 숨김/예고/오픈/마감 시각 · 조기 판매 차단 · 40석+취소표 3차(3·4·3)
 *        1인 1석 · 좌석 중복 0 · 60명 동시 요청에도 50석 초과 0 · 완판 봉인 해제 · 대기열 순번
 */
'use strict';
process.env.KV_REST_API_URL = '';
process.env.KV_REST_API_TOKEN = '';
process.env.UPSTASH_REDIS_REST_URL = '';
process.env.UPSTASH_REDIS_REST_TOKEN = '';

const weekly = require('../api/_lib/weekly');

const KST = 9 * 3600 * 1000;
function kst(y, mo, d, h, mi, s) { return Date.UTC(y, mo - 1, d, h, mi, s || 0) - KST; }
const OPEN = kst(2026, 12, 14, 20, 0, 0);        /* W01 오픈 */
const PREV = kst(2026, 12, 14, 19, 0, 0);        /* 예고 시작 */
const END = kst(2026, 12, 15, 0, 0, 0);          /* 화 00:00 숨김 */

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}
function dev(n) { return 'dev-test-' + n + '-' + Math.random().toString(36).slice(2, 8); }

(async function () {
  console.log('\n[1] 노출 시간대');
  let s = await weekly.status(dev(1), kst(2026, 12, 13, 17, 52, 0), {});
  ok('일요일 오후 = 숨김(visible=false)', s.visible === false && s.phase === 'hidden', { v: s.visible, p: s.phase });
  ok('W01 이름은 내려오지 않음', s.weeks[0].title === '' && s.weeks[0].pin === '', s.weeks[0]);
  let c = await weekly.claim({ week: 'W01', seat: 1, device: dev(1) }, kst(2026, 12, 13, 17, 52, 0));
  ok('오픈 전 구매 = early', c.ok === false && c.error === 'early', c);
  let e = await weekly.enter({ week: 'W01', device: dev(1) }, kst(2026, 12, 13, 17, 52, 0));
  ok('오픈 전 입장 = not_open', e.ok === false && e.error === 'not_open', e);

  s = await weekly.status(dev(1), kst(2026, 12, 14, 18, 59, 0), {});
  ok('월 18:59 = 아직 숨김', s.visible === false, s.phase);
  s = await weekly.status(dev(1), PREV, {});
  ok('월 19:00 = 예고(preview) 노출', s.visible === true && s.phase === 'preview', { v: s.visible, p: s.phase });
  ok('예고 때도 이름은 ???', s.weeks[0].title === '', s.weeks[0].title);
  c = await weekly.claim({ week: 'W01', seat: 1, device: dev(1) }, PREV + 60000);
  ok('예고 중 구매 = early', c.ok === false && c.error === 'early', c);

  console.log('\n[2] 20:00 정각 · 40석');
  let t = OPEN;
  s = await weekly.status(dev(2), t, {});
  ok('20:00 = open · 열린 좌석 40', s.phase === 'open' && s.waves.length === 3 && s.weeks[0].openMax === 40, { p: s.phase, max: s.weeks[0].openMax });
  c = await weekly.claim({ week: 'W01', seat: 41, device: dev(2) }, t);
  ok('취소표 #41 은 아직 잠김(locked_seat)', c.ok === false && c.error === 'locked_seat', c);
  c = await weekly.claim({ week: 'W01', seat: 51, device: dev(2) }, t + 1000);
  ok('#51 = need_seat', c.ok === false && c.error === 'need_seat', c);
  const D2 = 'dev-test-two-0001';
  c = await weekly.claim({ week: 'W01', seat: 5, device: D2 }, t + 1000);
  ok('#5 확정 성공', c.ok === true && c.seat === 5, c);
  const again = await weekly.claim({ week: 'W01', seat: 9, device: D2 }, t + 1500);
  ok('같은 기기 두 번째 = 기존 #5 (1인 1석)', again.ok === true && again.seat === 5 && again.mine === true, again);
  const other = await weekly.claim({ week: 'W01', seat: 5, device: dev(3) }, t + 2000);
  ok('다른 기기가 같은 #5 = taken', other.ok === false && other.error === 'taken', other);

  console.log('\n[3] 60명 동시 요청 (중복·초과 없음)');
  const calls = [];
  for (let i = 0; i < 60; i++) calls.push(weekly.claim({ week: 'W01', seat: 1 + (i % 40), device: dev(100 + i) }, t + 3000));
  const res = await Promise.all(calls);
  const wins = res.filter(function (r) { return r.ok; });
  const seats = wins.map(function (r) { return r.seat; });
  ok('성공 인원 40명 이하', wins.length <= 40, wins.length);
  ok('좌석 중복 0', new Set(seats).size === seats.length, seats.length + ' vs ' + new Set(seats).size);
  const board = await weekly.seatsOf('W01');
  ok('서버 좌석표 40석 = 동시 요청 전 선점분 포함', board.ok && board.seats.length === 40, { board: board.seats && board.seats.length, wins: wins.length });
  ok('40석이 다 찼다', board.seats.length === 40, board.seats.length);

  console.log('\n[4] 취소표 3차 (3·4·3)');
  let base = 0;
  const st40 = await weekly.status(dev(9), t + 4000, {});
  base = st40.base;
  ok('#40 이 나간 시각이 기준(base)으로 저장됨', base >= t + 3000 && base <= t + 4000, { base: base, t: t });
  const at = function (sec) { return base + sec * 1000; };
  let sb = await weekly.status(dev(9), at(30), {});
  ok('+30초: 아직 40석', sb.weeks[0].openMax === 40, sb.weeks[0].openMax);
  sb = await weekly.status(dev(9), at(61), {});
  ok('+61초: #41~#43 열림', sb.weeks[0].openMax === 43, sb.weeks[0].openMax);
  sb = await weekly.status(dev(9), at(111), {});
  ok('+111초: #44~#47 열림', sb.weeks[0].openMax === 47, sb.weeks[0].openMax);
  sb = await weekly.status(dev(9), at(161), {});
  ok('+161초: #48~#50 열림(50석)', sb.weeks[0].openMax === 50, sb.weeks[0].openMax);
  c = await weekly.claim({ week: 'W01', seat: 44, device: dev(9) }, at(100));
  ok('+100초에 #44 = locked_seat', c.ok === false && c.error === 'locked_seat', c);
  c = await weekly.claim({ week: 'W01', seat: 44, device: dev(9) }, at(120));
  ok('+120초에 #44 확정 성공', c.ok === true && c.seat === 44, c);

  console.log('\n[5] 50/50 완판 · 봉인 해제');
  const rest = [];
  for (let n = 41; n <= 50; n++) {
    if (n === 44) continue;
    for (let k = 0; k < 3; k++) rest.push(weekly.claim({ week: 'W01', seat: n, device: dev(500 + n * 3 + k) }, at(200)));
  }
  await Promise.all(rest);
  sb = await weekly.status(dev(777), at(210), {});
  ok('50석 모두 나감', sb.weeks[0].sold === 50 && sb.weeks[0].remaining === 0, { sold: sb.weeks[0].sold });
  ok('완판 순간 = phase soldout', sb.phase === 'soldout', sb.phase);
  ok('미획득 팬에게도 이름 공개(봉인 해제)', sb.weeks[0].title === '1호 시크릿 티켓' && sb.weeks[0].emoji === '🎫', sb.weeks[0].title);
  c = await weekly.claim({ week: 'W01', seat: 48, device: dev(888) }, at(220));
  ok('완판 뒤 추가 요청 = taken (새 좌석 없음)', c.ok === false, c);

  console.log('\n[6] 대기열 (실제 입장 순번)');
  const e1 = await weekly.enter({ week: 'W01', device: 'queue-a' }, at(230));
  const e2 = await weekly.enter({ week: 'W01', device: 'queue-b' }, at(231));
  const e3 = await weekly.enter({ week: 'W01', device: 'queue-c' }, at(232));
  const e1b = await weekly.enter({ week: 'W01', device: 'queue-a' }, at(233));
  ok('순번 1·2·3', e1.seq === 1 && e2.seq === 2 && e3.seq === 3, [e1.seq, e2.seq, e3.seq]);
  ok('내 앞 대기 = 순번-1', e3.ahead === 2, e3.ahead);
  ok('새로고침해도 같은 순번', e1b.seq === e1.seq, [e1.seq, e1b.seq]);
  ok('대기 0.3~2.0초', e1.waitMs >= 300 && e3.waitMs <= 2000, [e1.waitMs, e3.waitMs]);

  console.log('\n[7] 마감 뒤 · 다음 주');
  sb = await weekly.status(dev(777), END + 1000, {});
  ok('화 00:00 = 다시 숨김', sb.visible === false && sb.phase === 'hidden', sb.phase);
  c = await weekly.claim({ week: 'W01', seat: 1, device: dev(999) }, END + 1000);
  ok('마감 뒤 구매 = closed', c.ok === false && c.error === 'closed', c);
  sb = await weekly.status(dev(777), kst(2026, 12, 21, 19, 30, 0), {});
  ok('다음 주 월 19:30 = W02 예고(이름 ???)', sb.visible === true && sb.weeks[1].title === '' && sb.weeks[1].remaining === 50, { p: sb.phase, t: sb.weeks[1].title });
  c = await weekly.claim({ week: 'W02', seat: 1, device: dev(999) }, kst(2026, 12, 21, 19, 30, 0));
  ok('W02 예고 중 구매 = early', c.ok === false && c.error === 'early', c);

  console.log('\n[8] 40석이 안 팔릴 때 (오픈 5분 뒤 취소표 시계)');
  const s2 = await weekly.status(dev(1), kst(2026, 12, 21, 20, 4, 0), {});
  ok('오픈 4분 = 아직 40석', s2.weeks[1].openMax === 40, s2.weeks[1].openMax);
  const s3 = await weekly.status(dev(1), kst(2026, 12, 21, 20, 5, 30), {});
  ok('오픈 5분 30초 = 취소표 시계 시작(아직 40)', s3.weeks[1].openMax === 40, s3.weeks[1].openMax);
  const s4 = await weekly.status(dev(1), kst(2026, 12, 21, 20, 6, 10), {});
  ok('오픈 6분 10초 = #41~#43 열림', s4.weeks[1].openMax === 43, s4.weeks[1].openMax);
  const s5 = await weekly.status(dev(1), kst(2026, 12, 21, 20, 7, 0), {});
  ok('오픈 7분 = #44~#47 열림', s5.weeks[1].openMax === 47, s5.weeks[1].openMax);

  console.log('\n결과: ' + pass + ' 통과 · ' + fail + ' 실패\n');
  process.exit(fail ? 1 : 0);
})().catch(function (e) {
  console.error('테스트 자체 오류:', e);
  process.exit(2);
});
