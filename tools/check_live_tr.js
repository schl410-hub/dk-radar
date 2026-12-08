/* /api/live?lang= 가 방송 제목을 번역해 titleTr 로 내려주는지 (getLive·store 를 가짜로 바꿔 확인)
 *   node scratch/check_live_tr.js
 */
process.env.DK_ALLOW_MEMORY_STORE = '1';
process.env.DK_E2E_TRANSLATE = '1';

const path = require('path');
/* getLive 가짜 — 방송 중 1명 + 제목 없는 1명 */
const liveLib = require('../api/_lib/live');
liveLib.getLive = async function () {
  return {
    ok: true, at: new Date().toISOString(), liveCount: 1,
    players: {
      doran: { live: true, platform: 'soop', title: '토트넘 vs 아스날 입중계', viewers: 1200, startedAt: new Date().toISOString(), url: 'https://ch.sooplive.co.kr/choi15778' },
      kanavi: { live: false, platform: null, title: null }
    }
  };
};
const store = require('../api/_lib/store');
store.getJSON = async function () { return null; };
store.setJSON = async function () { return true; };

const handler = require('../api/live');

let pass = 0, fail = 0;
function ck(n, ok, d) { if (ok) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + ' :: ' + JSON.stringify(d).slice(0, 300)); } }

function call(query) {
  return new Promise((resolve) => {
    const res = {
      statusCode: 0,
      setHeader() {},
      end(body) { try { resolve({ code: res.statusCode, body: JSON.parse(body) }); } catch (e) { resolve({ code: res.statusCode, body: body }); } }
    };
    handler({ method: 'GET', url: '/api/live' + query, headers: {} }, res);
  });
}

(async () => {
  const zh = await call('?lang=zh&refresh=1');
  ck('live?lang=zh → 200', zh.code === 200, zh.code);
  const p = (zh.body.players || {}).doran || {};
  ck('live?lang=zh → titleTr 채워짐', !!p.titleTr && !/[\uac00-\ud7a3]/.test(p.titleTr), p);
  ck('live?lang=zh → 원문 title 그대로', p.title === '토트넘 vs 아스날 입중계', p.title);
  const ko = await call('?lang=ko&refresh=1');
  ck('live?lang=ko → titleTr 없음', !(ko.body.players || {}).doran.titleTr, (ko.body.players || {}).doran);
  const none = await call('?refresh=1');
  ck('lang 없음 → titleTr 없음(기존 동작)', !(none.body.players || {}).doran.titleTr, (none.body.players || {}).doran);
  ck('제목 없는 선수는 그대로', (zh.body.players || {}).kanavi.titleTr === undefined, (zh.body.players || {}).kanavi);
  console.log('\n==== PASS ' + pass + ' · FAIL ' + fail + ' ====');
  process.exit(fail ? 1 : 0);
})();
