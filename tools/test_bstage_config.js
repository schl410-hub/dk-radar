/* api/config.js 의 b.stage 실시간 연동 로컬 테스트
 *  node tools/test_bstage_config.js
 *  - 메모리 저장소(Upstash 없음)로 GET → bstageVote 가 실제 b.stage+ 값인지 확인
 *  - 두 번째 GET 은 10분 캐시 안이라 저장값을 그대로 쓰는지 확인
 *  - POST setBstageVote(PIN) 수기 저장 → GET 반영 확인
 */
const handler = require('../api/config');

/* 관리자 앱은 PIN 을 해시한 값 자체를 X-Admin-Pin 헤더로 보냅니다(api/config.js 와 같은 상수). */
const PIN_HASH = process.env.ADMIN_PIN_HASH
  || '98cbd8bfd02876a7aabefc23e9cf760528b125688f06290512bef47d40c1fc45';

function callConfig(method, body, headers) {
  return new Promise(function (resolve) {
    const req = { method: method, headers: headers || {}, body: body || null };
    let out = null;
    const res = {
      statusCode: 0,
      setHeader: function () {},
      end: function (text) { out = { status: this.statusCode, body: JSON.parse(text) }; resolve(out); }
    };
    if (body) {
      const text = JSON.stringify(body);
      req.body = body;
      req.on = function (ev, fn) { if (ev === 'data') fn(Buffer.from(text)); if (ev === 'end') fn(); };
      req[Symbol.asyncIterator] = async function* () { yield Buffer.from(text); };
    }
    Promise.resolve(handler(req, res)).catch(function (e) {
      resolve({ status: 500, body: { ok: false, error: String(e && e.message) } });
    });
  });
}

(async function () {
  let ok = true;
  function log(name, cond, extra) {
    console.log((cond ? '[PASS] ' : '[FAIL] ') + name + (extra ? ' · ' + extra : ''));
    if (!cond) ok = false;
  }

  const t0 = Date.now();
  const a = await callConfig('GET');
  const ms = Date.now() - t0;
  log('GET 200', a.status === 200);
  log('version 3.18.0', a.body.version === '3.18.0', a.body.version);
  const b1 = a.body.bstageVote || {};
  log('bstageVote 필드', b1.rank >= 1 && b1.pct > 0 && b1.votes > 0, JSON.stringify(b1));
  log('실시간 값 (도란 1위 · 10,000표 이상)', b1.rank === 1 && b1.votes >= 10000, ms + 'ms');
  log('updatedAt 표기 MM.DD HH:mm', /^\d{2}\.\d{2} \d{2}:\d{2}$/.test(String(b1.updatedAt)), b1.updatedAt);
  log('totalVotes', b1.totalVotes > 0, String(b1.totalVotes));
  log('ts 저장', b1.ts > 0, String(b1.ts));

  const t1 = Date.now();
  const c = await callConfig('GET');
  const ms2 = Date.now() - t1;
  log('2번째 GET 은 캐시 (빠름)', ms2 < 1200, ms2 + 'ms');
  log('2번째 GET 값 동일', JSON.stringify(c.body.bstageVote) === JSON.stringify(b1));

  const bad = await callConfig('POST', { action: 'setBstageVote', rank: 0, pct: 200 }, { 'x-admin-pin': PIN_HASH });
  log('잘못된 값 400', bad.status === 400, JSON.stringify(bad.body.fields));

  const noPin = await callConfig('POST', { action: 'setBstageVote', rank: 1, pct: 46.3, votes: 10603, totalVotes: 22889 });
  log('PIN 없으면 401', noPin.status === 401);

  const set = await callConfig('POST', {
    action: 'setBstageVote', rank: 2, pct: 45.1, votes: 10500, totalVotes: 22889, updatedAt: '12.01 20:00'
  }, { 'x-admin-pin': PIN_HASH });
  log('setBstageVote 200', set.status === 200 && set.body.ok === true, JSON.stringify(set.body.bstageVote));
  log('setBstageVote 값 반영', set.body.bstageVote.rank === 2 && set.body.bstageVote.pct === 45.1);

  const d = await callConfig('GET');
  log('GET 에 수기 값 반영', d.body.bstageVote.rank === 2 && d.body.bstageVote.updatedAt === '12.01 20:00',
    JSON.stringify(d.body.bstageVote));

  console.log(ok ? '\nALL PASS' : '\nSOME FAILED');
  process.exit(ok ? 0 : 1);
})();
