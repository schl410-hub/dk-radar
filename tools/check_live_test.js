/* checkLive 단위 검증 — 일시적 조회 실패로 OFF 가 되지 않는지 · 30분 중복 발송 방지
 *
 *   node tools/check_live_test.js
 */
const path = require('path');
const assert = require('assert');

const livePath = require.resolve('../api/_lib/live');
let fakeLive = null;
require.cache[livePath] = {
  id: livePath, filename: livePath, loaded: true,
  exports: { getLive: async function () { return fakeLive; } }
};

const { checkLive } = require('../api/check');
const { PLAYERS } = require('../api/_lib/players');

const SUBS = [{ id: 's1', prefs: { live: true } }];

function data(map) {
  return { ok: true, players: map, probed: {}, liveCount: 0 };
}
function on(key) { return { [key]: { live: true, platform: 'soop', probed: [{ platform: 'soop', ok: true, live: true }] } }; }
function offOK(key) { return { [key]: { live: false, probed: [{ platform: 'soop', ok: true, live: false }] } }; }
function offFail(key) { return { [key]: { live: false, probed: [{ platform: 'soop', ok: false, error: 'HTTP 503' }] } }; }
function liveOf(key) { return { [key]: { live: true, platform: 'soop', probed: [{ platform: 'soop', ok: true, live: true }] } }; }

/* v3.67.53b — 같은 방송(broadNo) 중복 알림 버그 시나리오용 가짜 응답 */
function soopOn(key, broadNo) {
  return { [key]: { live: true, platform: 'soop', broadNo: Number(broadNo), title: 'DK Doran', startedAt: null,
    probed: [{ platform: 'soop', ok: true, live: true }] } };
}
function soopOffOK2(key) {
  return { [key]: { live: false, probed: [{ platform: 'soop', ok: true, live: false }, { platform: 'chzzk', ok: true, live: false }] } };
}
/* SOOP 만 순간 실패(ok:false) · CHZZK 는 정상 응답이지만 꺼짐 */
function soopFailChzzkOff(key) {
  return { [key]: { live: false, probed: [{ platform: 'soop', ok: false, error: 'HTTP 503' }, { platform: 'chzzk', ok: true, live: false }] } };
}
function chzzkOn(key, startedAt) {
  return { [key]: { live: true, platform: 'chzzk', startedAt: startedAt, title: 'DK Doran',
    probed: [{ platform: 'soop', ok: true, live: false }, { platform: 'chzzk', ok: true, live: true }] } };
}
function minutesAgoIso(min) { return new Date(Date.now() - min * 60 * 1000).toISOString(); }

const results = [];
function check(name, ok, detail) {
  results.push([name, ok]);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' :: ' + JSON.stringify(detail)));
}

(async function () {
  const key = PLAYERS[0].key;
  const state = {};

  /* 1) 첫 점검은 기준값만 저장 (알림 없음) */
  fakeLive = data(offOK(key));
  let out = await checkLive(state, SUBS, true);
  check('첫 점검은 기준값만(알림 없음)', out.pushes.length === 0, out.pushes);
  check('첫 점검 상태 OFF', state.live[key].live === false, state.live[key]);

  /* 2) 방송이 켜지면 알림 1회 */
  fakeLive = data(liveOf(key));
  out = await checkLive(state, SUBS, true);
  check('방송 시작 알림 1회', out.pushes.length === 1 && out.players[0].notified, out);
  check('lastNotifiedAt 저장', !!state.live[key].lastNotifiedAt, state.live[key]);

  /* 3) 조회가 실패하면(전부 ok:false) OFF 로 덮어쓰지 않고 이전 상태 유지 */
  fakeLive = data(offFail(key));
  out = await checkLive(state, SUBS, true);
  check('일시 조회 실패 시 라이브 유지', state.live[key].live === true && out.players[0].live === true,
    { state: state.live[key], rec: out.players[0] });
  check('일시 조회 실패 표시(unconfirmed)', out.players[0].unconfirmed === true, out.players[0]);
  check('일시 조회 실패로 알림이 또 나가지 않음', out.pushes.length === 0, out.pushes);

  /* 4) 정상 응답으로 꺼짐이 확인되면 OFF */
  fakeLive = data(offOK(key));
  out = await checkLive(state, SUBS, true);
  check('정상 OFF 확인 시 상태 OFF', state.live[key].live === false, state.live[key]);

  /* 5) 30분 안에 다시 켜지면 쿨다운으로 알림 생략 */
  fakeLive = data(liveOf(key));
  out = await checkLive(state, SUBS, true);
  check('30분 쿨다운으로 중복 알림 차단', out.pushes.length === 0 && out.players[0].skipped === 'cooldown', out.players[0]);
  check('쿨다운 중에도 라이브 상태는 ON', state.live[key].live === true, state.live[key]);

  /* 6) 쿨다운이 지나면 다시 알림 */
  fakeLive = data(offOK(key));
  await checkLive(state, SUBS, true);
  state.live[key].lastNotifiedAt = new Date(Date.now() - 31 * 60 * 1000).toISOString();
  fakeLive = data(liveOf(key));
  out = await checkLive(state, SUBS, true);
  check('31분 뒤에는 다시 알림', out.pushes.length === 1, out);

  /* =====================================================================================
   * v3.67.53b — 같은 방송(broadNo) 중복 알림 버그 시나리오 4가지 + 플랫폼 이동 쿨다운
   * ===================================================================================== */
  const st = {};
  /* 기준값: 꺼짐 */
  fakeLive = data(soopOffOK2(key));
  await checkLive(st, SUBS, true);
  check('시나리오 기준값 OFF', st.live[key].live === false, st.live[key]);

  /* ① OFF → ON (새 broadNo 299719643): 발송 O */
  fakeLive = data(soopOn(key, 299719643));
  out = await checkLive(st, SUBS, true);
  check('① OFF → ON(299719643) 발송 O', out.pushes.length === 1 && out.players[0].notified === true, out.players[0]);
  check('① broadNo · lastBroadNo · lastPlatform 저장',
    st.live[key].broadNo === '299719643' && st.live[key].lastBroadNo === '299719643' && st.live[key].lastPlatform === 'soop',
    st.live[key]);

  /* ② ON → SOOP fail + CHZZK ok:false → ON(같은 번호): unknown 유지 · 재발송 X */
  fakeLive = data(soopFailChzzkOff(key));
  out = await checkLive(st, SUBS, true);
  check('② SOOP 만 실패하면 unknown 유지(라이브 유지)',
    out.players[0].live === true && out.players[0].unconfirmed === true && st.live[key].live === true,
    { rec: out.players[0], state: st.live[key] });
  check('② unknown 회차 발송 없음', out.pushes.length === 0, out.pushes);
  check('② unknown 중에도 lastBroadNo 보존', st.live[key].lastBroadNo === '299719643', st.live[key]);
  fakeLive = data(soopOn(key, 299719643));
  out = await checkLive(st, SUBS, true);
  check('② 복귀(같은 방송)해도 재발송 없음', out.pushes.length === 0 && st.live[key].live === true, { rec: out.players[0], state: st.live[key] });

  /* ③ ON → SOOP 만 순간 OFF(ok:true · live:false 깜빡임) → 30분 경과 → ON(같은 번호): same_broadcast 로 차단 */
  fakeLive = data(soopOffOK2(key));
  out = await checkLive(st, SUBS, true);
  check('③ 순간 꺼짐 응답이면 OFF 로 내려가되 lastBroadNo · lastPlatform 보존',
    st.live[key].live === false && st.live[key].lastBroadNo === '299719643' && st.live[key].lastPlatform === 'soop' && out.pushes.length === 0,
    st.live[key]);
  st.live[key].lastNotifiedAt = minutesAgoIso(31);   /* 30분 쿨다운이 지난 시점 */
  fakeLive = data(soopOn(key, 299719643));
  out = await checkLive(st, SUBS, true);
  check('③ 30분 뒤 같은 방송(299719643) 재발송 X · same_broadcast',
    out.pushes.length === 0 && out.players[0].skipped === 'same_broadcast', out.players[0]);
  check('③ 같은 방송으로 다시 LIVE 상태 복구', st.live[key].live === true && st.live[key].broadNo === '299719643', st.live[key]);

  /* ④ ON → OFF → 30분 경과 → ON(새 방송 299799999): 정상 발송 O */
  fakeLive = data(soopOffOK2(key));
  await checkLive(st, SUBS, true);
  check('④ 정상 종료 감지 OFF · lastBroadNo 보존', st.live[key].live === false && st.live[key].lastBroadNo === '299719643', st.live[key]);
  st.live[key].lastNotifiedAt = minutesAgoIso(31);
  fakeLive = data(soopOn(key, 299799999));
  out = await checkLive(st, SUBS, true);
  check('④ 새 방송(299799999) 정상 발송 O', out.pushes.length === 1 && out.players[0].notified === true, out.players[0]);
  check('④ 새 broadNo 로 갱신', st.live[key].broadNo === '299799999' && st.live[key].lastBroadNo === '299799999', st.live[key]);

  /* ⑤ SOOP(299799999) → OFF → CHZZK 생방(번호 없음): 같은 방송 번호 비교 불가 → 기존 30분 쿨다운으로 보호 */
  fakeLive = data(soopOffOK2(key));
  await checkLive(st, SUBS, true);
  fakeLive = data(chzzkOn(key, '2027-01-01T11:00:00.000Z'));
  out = await checkLive(st, SUBS, true);
  check('⑤ SOOP→CHZZK 이동은 30분 쿨다운으로 차단', out.pushes.length === 0 && out.players[0].skipped === 'cooldown', out.players[0]);
  st.live[key].lastNotifiedAt = minutesAgoIso(31);
  fakeLive = data(soopOffOK2(key));
  await checkLive(st, SUBS, true);
  st.live[key].lastNotifiedAt = minutesAgoIso(31);
  fakeLive = data(chzzkOn(key, '2027-01-01T12:00:00.000Z'));
  out = await checkLive(st, SUBS, true);
  check('⑤ 번호 없는 CHZZK 새 방송은 30분 뒤 정상 발송 O', out.pushes.length === 1, out.players[0]);

  /* ⑥ 기존 상태(방송 번호 필드 없음)와 호환 — 이전 코드가 저장한 dk:state 로도 같은 방송은 번호가 기록되고 재발송 없음 */
  const legacy = { live: { initialized: true, [key]: { live: true, platform: 'soop', since: '2027-01-01T10:00:00.000Z', checkedAt: '2027-01-01T10:30:00.000Z', lastNotifiedAt: minutesAgoIso(31) } } };
  fakeLive = data(soopOn(key, 299719643));
  out = await checkLive(legacy, SUBS, true);
  check('⑥ 이전 상태 호환 — 라이브 유지 · 발송 없음 · broadNo 기록',
    out.pushes.length === 0 && legacy.live[key].live === true && legacy.live[key].lastBroadNo === '299719643' && legacy.live[key].lastPlatform === 'soop',
    { rec: out.players[0], state: legacy.live[key] });
  legacy.live[key].live = false;   /* 이전 코드에서 OFF 로 떨어졌지만 lastBroadNo 가 남아 있는 상태 */
  legacy.live[key].lastNotifiedAt = minutesAgoIso(31);
  fakeLive = data(soopOn(key, 299719643));
  out = await checkLive(legacy, SUBS, true);
  check('⑥ 보존된 lastBroadNo 로 같은 방송 재발송 차단', out.pushes.length === 0 && out.players[0].skipped === 'same_broadcast', out.players[0]);

  const bad = results.filter(r => !r[1]);
  console.log('\n' + (results.length - bad.length) + '/' + results.length + ' 통과');
  if (bad.length) process.exit(1);
})();
