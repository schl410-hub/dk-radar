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

  const bad = results.filter(r => !r[1]);
  console.log('\n' + (results.length - bad.length) + '/' + results.length + ' 통과');
  if (bad.length) process.exit(1);
})();
