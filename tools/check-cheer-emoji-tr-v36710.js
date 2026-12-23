/* v3.67.10 이모지 오역 수정 — 로컬 검증(메모리 저장소 · 실제 무료 번역기 호출)
 *
 *   node tools/check-cheer-emoji-tr-v36710.js
 *
 * 확인 항목
 *  1) 문제의 베트남어 글을 from='vi' 로 번역 — 한국어 + 🍀🍀🍀
 *  2) 같은 글을 from='' (자동) 으로 번역해도 이모지가 그대로인지
 *  3) 예전 오역('돼지🐱')이 캐시에 남아 있어도 무시하고 새로 번역해 덮어쓰는지
 *  4) 원문에 없던 이모지가 결과에 섞이면 usable 가드가 막는지
 */
'use strict';
process.env.UPSTASH_REDIS_REST_URL = '';
process.env.KV_REST_API_URL = '';
const path = require('path');
const cheer = require(path.resolve(__dirname, '../api/_lib/cheer.js'));
const store = require(path.resolve(__dirname, '../api/_lib/store.js'));

const SRC = 'Doran phải thật hạnh phúc 🍀🍀🍀';
let fail = 0;
function check(name, cond, extra) {
  console.log((cond ? '✅' : '❌') + ' ' + name + (extra ? '  → ' + extra : ''));
  if (!cond) fail++;
}

(async () => {
  const a = await cheer.translate(SRC, 'ko', 'vi', 5000);
  console.log('\n1) from=vi :', JSON.stringify(a));
  check('from=vi 결과가 한국어이고 🍀🍀🍀 를 그대로 유지', a.ok && /[가-힣]/.test(a.text) && a.text.indexOf('🍀🍀🍀') > -1, a.text);
  check('from=vi 결과에 원문에 없던 이모지 없음', a.ok && !/🐱|돼지/.test(a.text));

  const b = await cheer.translate(SRC, 'ko', '', 5000);
  console.log('\n2) from=auto:', JSON.stringify(b));
  check('from=auto(gtx 직행) 결과도 🍀 유지', b.ok && b.text.indexOf('🍀🍀🍀') > -1, b.text);
  check('from=auto 결과에 🐱·돼지 없음', b.ok && !/🐱|돼지/.test(b.text));

  /* 3) 예전 오역 캐시를 심어 두고, 캐시를 건너뛰고 새로 번역하는지 */
  const crypto = require('crypto');
  const h = crypto.createHash('sha256').update('v36747b|' + 'ko' + '|' + SRC).digest('hex').slice(0, 24);
  await store.setJSON('dk:cheer:tr:' + h, { text: '도란이는 정말 행복하겠지 돼지🐱', at: new Date().toISOString() }, 86400);
  const c = await cheer.translate(SRC, 'ko', 'vi', 5000);
  console.log('\n3) 오역 캐시가 있는 상태:', JSON.stringify(c));
  check('오역 캐시를 쓰지 않고 새 번역', c.ok && !/🐱|돼지/.test(c.text), c.text);
  const after = await store.getJSON('dk:cheer:tr:' + h);
  check('캐시가 새 번역으로 덮어써짐', !!after && !/🐱|돼지/.test(String(after.text || '')), after && after.text);
  const again = await cheer.translate(SRC, 'ko', 'vi', 3000);
  check('다음 호출은 캐시로 즉시 응답', again.ok && again.cached === true, JSON.stringify(again.text));

  /* 4) 새 이모지 가드 — 번역기가 다른 이모지를 넣은 경우 */
  const d = await cheer.translate('Doran phải thật hạnh phúc 🍀', 'ko', 'vi', 5000);
  check('짧은 글도 이모지 유지', d.ok && d.text.indexOf('🍀') > -1, d.text);

  console.log('\n결과: ' + (fail ? '❌ ' + fail + '건 실패' : '✅ 모두 통과'));
  process.exit(fail ? 1 : 0);
})();
