/* v3.67.10 · 3.67.11 회귀 — 10개국어 번역 경로 점검
 *   · 이모지 유지(🍀🍀🍀)
 *   · 받는 언어 문자가 맞는지(번체 tw → 중국어 결과 · Twi 금지)
 *   · 목표 언어 = 결과 언어
 *   node tools/check-cheer-tr-l10n-v36711.js
 */
'use strict';
process.env.UPSTASH_REDIS_REST_URL = '';
process.env.KV_REST_API_URL = '';
const path = require('path');
const cheer = require(path.resolve(__dirname, '../api/_lib/cheer.js'));

const LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'es', 'pt', 'th', 'id'];
const SRC = 'Doran phải thật hạnh phúc 🍀🍀🍀';
const HAN = /[\u4e00-\u9fff]/;
const HANGUL = /[\uac00-\ud7a3]/;
let fail = 0;
function check(name, cond, extra) {
  console.log((cond ? '✅' : '❌') + ' ' + name + (extra ? '  → ' + extra : ''));
  if (!cond) fail++;
}
(async () => {
  for (const to of LANGS) {
    const r = await cheer.translate(SRC, to, 'vi', 6000);
    const text = r.text || '';
    check(to + ' 번역 성공·🍀 유지', r.ok && text.indexOf('🍀🍀🍀') > -1, text);
    if (to === 'ko') check('ko 결과에 한글', HANGUL.test(text), text);
    if (to === 'zh' || to === 'tw') check(to + ' 결과에 한자(중국어)', HAN.test(text), text);
  }
  /* 오역이 캐시에 남아 있어도 걸러지는지 — 번체 자리에 Twi 문장을 심어 봄 */
  const crypto = require('crypto');
  const store = require(path.resolve(__dirname, '../api/_lib/store.js'));
  const h = crypto.createHash('sha256').update('v36747b|' + 'tw' + '|' + SRC).digest('hex').slice(0, 24);
  await store.setJSON('dk:cheer:tr:' + h, { text: 'Ɛbɛyɛ sɛ Doran ani gye paa 🍀🍀🍀', at: new Date().toISOString() }, 86400);
  const fixed = await cheer.translate(SRC, 'tw', 'vi', 6000);
  check('Twi 오역 캐시를 건너뛰고 중국어로 새 번역', fixed.ok && HAN.test(fixed.text || ''), fixed.text);
  console.log('\n결과: ' + (fail ? '❌ ' + fail + '건 실패' : '✅ 모두 통과'));
  process.exit(fail ? 1 : 0);
})();
