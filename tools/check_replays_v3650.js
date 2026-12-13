/* v3.65.0 · 📺 솔랭 리플레이 색인 검증 (로컬 · Redis 없는 메모리 백엔드)
 *
 *   node tools/check_replays_v3650.js
 *
 * 확인하는 것
 *  1) GET  /api/solo?replays=1        → 빈 색인
 *  2) POST /api/solo (PIN 없음)        → 401
 *  3) POST /api/solo (PIN 있음·정상)   → 200 + videoId 11자 검증
 *  4) POST /api/solo (잘못된 matchId/videoId/선수) → 400
 *  5) GET  /api/solo?replays=1        → 1건 · url 이 https://www.youtube.com/watch?v=...
 *  6) GET  /api/solo (스냅샷 모드)     → players[].matches 가 replays 색인과 같은 키를 씀
 *  7) 같은 판을 다시 등록               → replaced:true (중복 행 없음)
 *  8) matchId → gameId (LCU 숫자) 변환
 */
const crypto = require('crypto');
const path = require('path');

const PIN = '1215';
const PIN_HASH = crypto.createHash('sha256').update(PIN).digest('hex');

process.env.ADMIN_PIN_HASH = PIN_HASH;
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.KV_REST_API_URL;
delete process.env.RIOT_API_KEY;

const handler = require(path.join(__dirname, '..', 'api', 'solo.js'));
const replay = require(path.join(__dirname, '..', 'api', '_lib', 'replay.js'));

function call(method, url, body, headers) {
  return new Promise(function (resolve) {
    const req = {
      method: method,
      url: url,
      headers: Object.assign({}, headers || {}),
      on: function () {},
      body: body
    };
    const res = {
      statusCode: 0,
      headers: {},
      setHeader: function (k, v) { this.headers[k] = v; },
      status: function (c) { this.statusCode = c; return this; },
      send: function (t) { resolve({ status: this.statusCode, json: JSON.parse(t) }); },
      end: function (t) { resolve({ status: this.statusCode, json: t ? JSON.parse(t) : null }); }
    };
    Promise.resolve(handler(req, res)).catch(function (e) {
      resolve({ status: 500, json: { ok: false, error: String(e && e.message) } });
    });
  });
}

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' → ' + JSON.stringify(extra) : '')); }
}

(async function () {
  console.log('1) 빈 색인');
  let r = await call('GET', '/api/solo?replays=1');
  ok('GET ?replays=1 → 200 · count 0', r.status === 200 && r.json.ok === true && r.json.count === 0, r.json);

  console.log('2) 인증 없이 등록');
  r = await call('POST', '/api/solo', { action: 'replay', matchId: 'KR_8501026055', videoId: 'dQw4w9WgXcQ' });
  ok('PIN 없음 → 401 admin_pin_required', r.status === 401 && r.json.error === 'admin_pin_required', r.json);

  console.log('3) 정상 등록');
  r = await call('POST', '/api/solo', {
    action: 'replay', matchId: 'KR_8501026055', videoId: 'dQw4w9WgXcQ',
    player: 'doran', champion: 'Ambessa', title: '[DK SIGNAL] 도란(Doran) 암베사 솔랭 2026.12.13', durationSec: 1175
  }, { 'x-admin-pin': PIN_HASH });
  ok('POST → 200 · entry.videoId', r.status === 200 && r.json.ok && r.json.entry.videoId === 'dQw4w9WgXcQ', r.json);
  ok('url 이 watch?v=', r.json.entry && r.json.entry.url === 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', r.json.entry);
  ok('privacy 기본 unlisted', r.json.entry && r.json.entry.privacy === 'unlisted', r.json.entry);

  console.log('4) 잘못된 입력');
  r = await call('POST', '/api/solo', { action: 'replay', matchId: 'KR_1', videoId: 'dQw4w9WgXcQ' }, { 'x-admin-pin': PIN_HASH });
  ok('짧은 matchId → 400', r.status === 400, r.json);
  r = await call('POST', '/api/solo', { action: 'replay', matchId: 'KR_8501026055', videoId: 'short' }, { 'x-admin-pin': PIN_HASH });
  ok('11자 아닌 videoId → 400', r.status === 400, r.json);
  r = await call('POST', '/api/solo', { action: 'replay', matchId: 'KR_8501026055', videoId: 'dQw4w9WgXcQ', player: 'faker' }, { 'x-admin-pin': PIN_HASH });
  ok('없는 선수 → 400', r.status === 400, r.json);

  console.log('5) 색인 재조회');
  r = await call('GET', '/api/solo?replays=1');
  ok('count 1 · 항목 url', r.json.count === 1 && !!r.json.replays['KR_8501026055'].url, r.json);

  console.log('6) 중복 등록(다시 올린 판)');
  r = await call('POST', '/api/solo', {
    action: 'replay', matchId: 'KR_8501026055', videoId: 'abcdefghijk', player: 'doran', champion: 'Ambessa'
  }, { 'x-admin-pin': PIN_HASH });
  ok('replaced true · 새 videoId', r.json.replaced === true && r.json.entry.videoId === 'abcdefghijk', r.json);
  const all = await replay.all();
  ok('색인은 여전히 1건(중복 없음)', Object.keys(all).length === 1, Object.keys(all));

  console.log('7) gameId 변환');
  ok('KR_8501026055 → 8501026055', replay.gameIdOf('KR_8501026055') === '8501026055');
  ok('NA1_5123456789 → 5123456789', replay.gameIdOf('NA1_5123456789') === '5123456789');
  ok('이상한 값 → 빈 문자열', replay.gameIdOf('KR_abc') === '');

  console.log('8) 스냅샷 응답에 replays 키');
  r = await call('GET', '/api/solo');
  ok('GET /api/solo → replays 객체', r.json && typeof r.json.replays === 'object', r.json && Object.keys(r.json));

  console.log('\n결과: ' + pass + ' 통과 · ' + fail + ' 실패');
  process.exit(fail ? 1 : 0);
})();
