/* 🌐 v3.60.0 번역 용어집·후처리 검사 (바깥 API 대신 가짜 응답을 씁니다)
 *
 *   DK_ALLOW_MEMORY_STORE=1 node tools/check_v360_translate.js
 *
 *  확인:
 *   ① 같은 언어(ko→ko)는 번역기를 부르지 않고 원문 그대로 돌려줍니다
 *      (예전엔 'PLEASE SELECT TWO DISTINCT LANGUAGES' 가 화면에 노출)
 *   ② '도카쇼스딜'·5인 이름은 번역기에 넘어가기 전에 고정 표기로 바뀝니다
 *   ③ 5인 이름이 나온 글은 여성형 표현이 남성형으로 바뀝니다
 *   ④ 번역기가 오류문을 돌려주면 실패로 처리합니다(앱은 원문만 표시)
 */
process.env.DK_ALLOW_MEMORY_STORE = '1';
const path = require('path');

let lastQ = '';
let mode = 'echo';
global.fetch = async function (url) {
  const u = String(url);
  let q = '';
  try { q = new URL(u).searchParams.get('q') || ''; } catch (e) {}
  lastQ = q;
  if (mode === 'error') {
    return new Response(JSON.stringify({ responseData: { translatedText: 'PLEASE SELECT TWO DISTINCT LANGUAGES' }, responseStatus: 200 }),
      { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (mode === 'female') {
    const t = 'Doran looks the prettiest when she smiles';
    return new Response(JSON.stringify([[[' ' + t, q, null, null, 1]]]), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  /* echo — 넘어온 문장을 그대로 돌려줍니다(용어집 치환 확인용) */
  return new Response(JSON.stringify([[['ECHO: ' + q, q, null, null, 1]]]), { status: 200, headers: { 'content-type': 'application/json' } });
};

const cheer = require(path.join(__dirname, '..', 'api', '_lib', 'cheer.js'));

(async function () {
  const bad = [];

  /* ① 같은 언어 */
  const same = await cheer.translate('안녕하세요', 'ko', 'ko');
  if (!same.ok || same.text !== '안녕하세요') bad.push('same-lang: ' + JSON.stringify(same));
  if (lastQ !== '') bad.push('same-lang 인데 번역기를 불렀습니다');

  /* ② 용어집 */
  mode = 'echo';
  const g = await cheer.translate('도카쇼스딜 화이팅, 도란!', 'en', 'ko');
  if (!/DOKASYOSDEAL/.test(lastQ)) bad.push('glossary 미적용 요청문: ' + lastQ);
  if (/도란|도카쇼스딜/.test(lastQ)) bad.push('한글 이름이 그대로 번역기로: ' + lastQ);

  /* 딮기 → DK */
  await cheer.translate('딮기 시그널 최고', 'en', 'ko');
  if (!/DK SIGNAL/.test(lastQ)) bad.push('딮기 치환 실패: ' + lastQ);

  /* ③ 여성형 → 남성형 */
  mode = 'female';
  const f = await cheer.translate('도란은 웃을 때 제일 예쁘다', 'en', 'ko');
  if (!f.ok || /prettiest|\bshe\b/.test(f.text)) bad.push('feminine 미수정: ' + JSON.stringify(f));

  /* ④ 오류문 */
  mode = 'error';
  const e = await cheer.translate('안녕', 'en', 'ko');
  if (e.ok) bad.push('오류문이 성공으로 통과됨: ' + JSON.stringify(e));

  console.log(bad.length ? 'FAIL\n - ' + bad.join('\n - ') : 'PASS — same-language·glossary·feminine·error 4종');
  process.exit(bad.length ? 1 : 0);
})();
