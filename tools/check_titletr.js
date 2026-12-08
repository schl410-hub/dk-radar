/* titletr 단위 검증 — 실제 MyMemory 호출 1회 + 캐시 재사용 + 실패 폴백
 *   node scratch/check_titletr.js
 */
process.env.DK_ALLOW_MEMORY_STORE = '1';
const titletr = require('../api/_lib/titletr');
const notiftext = require('../api/_lib/notiftext');

let pass = 0, fail = 0;
function ck(name, ok, detail) {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' :: ' + JSON.stringify(detail).slice(0, 300) : '')); }
}

(async () => {
  /* 1) 번역이 필요한 글 판정 */
  ck('한국어 제목 → 번역 대상', titletr.needsTranslation('토트넘 vs 아스날 입중계'));
  ck('영문 제목 → 그대로', !titletr.needsTranslation('T1 Doran [CC]'));
  ck('빈 값 → 그대로', !titletr.needsTranslation(''));

  /* 2) 실제 번역 (zh) */
  const t1 = await titletr.translateTitle('토트넘 vs 아스날 입중계 토트넘 응원방', ['zh']);
  ck('zh 번역 성공', !!(t1 && t1.zh && t1.zh.length > 2), t1);
  ck('zh 번역에 한글 없음', !!(t1.zh && !/[\uac00-\ud7a3]/.test(t1.zh)), t1);

  /* 3) 같은 제목 두 번째는 캐시에서 (호출 없이 같은 값) */
  const t2 = await titletr.translateTitle('토트넘 vs 아스날 입중계 토트넘 응원방', ['zh']);
  ck('캐시 재사용 같은 값', t2.zh === t1.zh, [t1.zh, t2.zh]);

  /* 4) 알림 문구에 번역이 들어가는지 */
  const { PLAYERS } = require('../api/_lib/players');
  const sm = PLAYERS.find(p => p.key === 'showmaker');
  const live = notiftext.liveStart('zh', { player: sm, platform: 'SOOP', streamTitle: '토트넘 vs 아스날 입중계', titleTr: { zh: '托特纳姆 vs 阿森纳 直播解说' } });
  ck('live 본문에 번역 제목', live.body.indexOf('托特纳姆') === 0, live);
  const liveNo = notiftext.liveStart('zh', { player: sm, platform: 'SOOP', streamTitle: '토트넘 vs 아스날 입중계', titleTr: {} });
  ck('번역 없으면 원문 유지', liveNo.body.indexOf('토트넘') === 0, liveNo);
  const nt = notiftext.notice('zh', { player: sm, noticeTitle: '원문 제목', titleTr: { zh: '公告标题' } });
  ck('notice 제목에 번역', nt.title.indexOf('公告标题') > -1, nt);
  const ntKo = notiftext.notice('ko', { player: sm, noticeTitle: '원문 제목', titleTr: { zh: '公告标题' } });
  ck('ko 는 원문', ntKo.title.indexOf('원문 제목') > -1, ntKo);

  /* 5) DK_TITLE_TR=0 이면 호출하지 않음 */
  process.env.DK_TITLE_TR = '0';
  const off = await titletr.translateTitle('다른 제목 테스트', ['zh']);
  ck('DK_TITLE_TR=0 → 빈 값', Object.keys(off).length === 0, off);
  delete process.env.DK_TITLE_TR;

  console.log('\n==== PASS ' + pass + ' · FAIL ' + fail + ' ====');
  process.exit(fail ? 1 : 0);
})();
