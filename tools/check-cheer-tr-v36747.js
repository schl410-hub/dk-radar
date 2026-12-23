/* 🌐 v3.67.47 자동 번역 오역 긴급 수정 — 로컬 검증 (바깥 API 대신 가짜 응답)
 *
 *   node tools/check-cheer-tr-v36747.js
 *
 *  확인:
 *   ① 'Fighting Doran' → '도란과 싸우기' 직역 교정: 번역기에는 Hwaiting 으로 넘기고 결과는 '도란 화이팅'
 *      · ShowMaker · DK · Kanavi · 'Doran !!!!! FIGHTING !!!!!' · 'Fighting!' 모두
 *   ② 繁中/zh 태그를 단 영어 원문은 본문 언어(en)를 읽어 en|ko 언어쌍으로 번역(예전엔 zh-TW|ko)
 *   ③ e스포츠·팬덤 용어집: 入圍賽→Play-In · 線下→현장 · 월즈→Worlds · 란며들다 풀어쓰기
 *   ④ 한국어 결과의 5인·팀 이름 복원(Delight→딜라이트·DK→도겸 방지) · 번역기 직역 되돌리기
 *   ⑤ 10개 언어 from/guessLang 규칙이 기존 값(ko·ja·zh·th·vi·id·en·es·pt·🔥)을 깨지 않음
 */
'use strict';
process.env.UPSTASH_REDIS_REST_URL = '';
process.env.KV_REST_API_URL = '';
process.env.DK_ALLOW_MEMORY_STORE = '1';
const path = require('path');

let calls = [];
let responder = null;
global.fetch = async function (url) {
  const u = String(url);
  if (u.indexOf('api.mymemory.translated.net') > -1) {
    const p = new URL(u).searchParams;
    const q = p.get('q'), pair = p.get('langpair');
    calls.push({ api: 'mm', q: q, pair: pair });
    const out = responder ? responder(q, pair) : null;
    if (out != null) {
      return new Response(JSON.stringify({ responseData: { translatedText: out, match: 1 }, responseStatus: 200, quotaFinished: false }),
        { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response('{}', { status: 500 });
  }
  if (u.indexOf('translate.googleapis.com') > -1) {
    const p = new URL(u).searchParams;
    calls.push({ api: 'gtx', q: p.get('q'), tl: p.get('tl') });
    return new Response('{}', { status: 429 });
  }
  return new Response('{}', { status: 404 });
};

const cheer = require(path.resolve(__dirname, '../api/_lib/cheer.js'));
let fail = 0;
function check(name, cond, extra) {
  console.log((cond ? '✅' : '❌') + ' ' + name + (extra ? '  → ' + extra : ''));
  if (!cond) fail++;
}
function lastCall() { return calls[calls.length - 1] || {}; }

(async () => {
  /* ⑤ guessLang — 기존 값 유지 + 새 짧은 라틴 규칙 */
  const g = cheer.guessLang;
  check('guessLang 기존 규칙 유지(ko·ja·zh·th·en·es·pt·vi·id·emoji)',
    g('한국어로 쓴 짧은 응원입니다') === 'ko' && g('今日もおつかれさまでした') === 'ja' &&
    g('今天也辛苦了，加油') === 'zh' && g('วันนี้ก็สู้ๆนะ') === 'th' &&
    g('Good luck and have fun today') === 'en' && g('Vamos con todo, te quiero mucho') === 'es' &&
    g('Boa sorte, você é meu melhor amigo') === 'pt' && g('Cố lên nhé, tôi yêu bạn') === 'vi' &&
    g('Semangat terus, aku cinta kamu') === 'id' && g('🔥🔥') === '',
    [g('한국어로 쓴 짧은 응원입니다'), g('Good luck and have fun today'), g('🔥🔥')].join(' / '));
  check("guessLang('Fighting Doran') === 'en' (繁中 태그여도 본문은 영어)",
    g('Fighting Doran') === 'en' && g('Doran fighting!') === 'en' && g('good morning!') === 'en');
  check('guessLang 짧은 한 낱말 라틴(Doran·pizza·Winner)은 빈 값 유지',
    g('Doran') === '' && g('pizza') === '' && g('Winner') === '');
  check('guessLang 스페인어 문장을 영어로 잘못 보지 않음',
    g('Me hice fans viendo clips de Showmaker en tiktok y empecé a ver más de cerca a dk') === 'es' &&
    g('Eres el mejor ShowMaker, te amo🫂') === 'es');

  /* ① Fighting Doran — 繁中 태그(from='tw')여도 en|ko 쌍 + Hwaiting 치환 + '도란 화이팅' */
  calls = [];
  responder = function (q, pair) { return (q === 'Hwaiting Doran' && pair === 'en|ko') ? '도란 님, 화이팅!' : null; };
  const a = await cheer.translate('Fighting Doran', 'ko', 'tw', 3000);
  check("'Fighting Doran'(from=tw) → '도란 화이팅!'", a.ok && a.text === '도란 화이팅!', JSON.stringify(a));
  check("'Fighting Doran' 번역기 전송: Hwaiting Doran · en|ko (zh-TW|ko 아님)",
    lastCall().api === 'mm' && lastCall().q === 'Hwaiting Doran' && lastCall().pair === 'en|ko', JSON.stringify(lastCall()));

  responder = function (q, pair) { return q === 'Hwaiting ShowMaker' ? '쇼메이커님 화이팅' : null; };
  const s = await cheer.translate('Fighting ShowMaker', 'ko', 'tw', 3000);
  check("'Fighting ShowMaker' → '쇼메이커 화이팅'", s.ok && s.text === '쇼메이커 화이팅', JSON.stringify(s));

  responder = function (q, pair) { return q === 'Hwaiting DK' ? 'DK 화이팅' : null; };
  const d = await cheer.translate('Fighting DK', 'ko', 'en', 3000);
  check("'Fighting DK' → 'DK 화이팅'", d.ok && d.text === 'DK 화이팅', JSON.stringify(d));

  responder = function (q, pair) { return q === 'Doran Hwaiting!' ? '도란 님, 화이팅!' : null; };
  const df = await cheer.translate('Doran fighting!', 'ko', 'tw', 3000);
  check("'Doran fighting!' → '도란 화이팅!'", df.ok && df.text === '도란 화이팅!', JSON.stringify(df));

  responder = function (q, pair) { return q === 'Doran !!!!! Hwaiting !!!!!' ? '도란!!!! 화이팅!!!!' : null; };
  const big = await cheer.translate('Doran !!!!! FIGHTING !!!!!', 'ko', 'tw', 3000);
  check("'Doran !!!!! FIGHTING !!!!!' → '도란 화이팅!!!!'", big.ok && /^도란 화이팅!+$/.test(big.text), JSON.stringify(big));

  responder = function (q, pair) { return q === 'Hwaiting!' ? '파이팅' : null; };
  const one = await cheer.translate('Fighting!', 'ko', 'en', 3000);
  check("'Fighting!' → '화이팅'", one.ok && one.text === '화이팅', JSON.stringify(one));

  responder = function (q, pair) { return q === 'Hwaiting Smash' ? '화이팅 스매시' : null; };
  const hw = await cheer.translate('Fighting Smash', 'ko', 'en', 3000);
  check("'Fighting Smash' → 스매시 음차 교정 + '스매쉬 화이팅'", hw.ok && hw.text === '스매쉬 화이팅', JSON.stringify(hw));

  responder = function (q, pair) { return q.indexOf('Smassshhhiiieee') > -1 ? '스매시! 앞으로 긴 커리어가 기다리고 있습니다!' : null; };
  const sm = await cheer.translate('Smassshhhiiieee! Long career ahead!', 'ko', 'en', 3000);
  check("'Smassshhhiiieee!' → '스매쉬!' (스매시 음차 교정)", sm.ok && sm.text.indexOf('스매쉬!') === 0, JSON.stringify(sm));

  /* 번역기가 그래도 '도란과 싸우기 / 카나비와 대결하기' 로 돌려준 경우 후처리 */
  responder = function (q, pair) { return q === 'Hwaiting Kanavi' ? '카나비와 대결하기' : null; };
  const mis = await cheer.translate('Fighting Kanavi', 'ko', 'en', 3000);
  check("직역 '카나비와 대결하기' → '카나비 화이팅'", mis.ok && mis.text === '카나비 화이팅', JSON.stringify(mis));

  responder = function (q, pair) { return (/^Hwaiting Doran[.!]*$/.test(q)) ? '도란과 싸우기' : null; };
  const mis2 = await cheer.translate('Fighting Doran.', 'ko', 'tw', 3000);
  check("직역 '도란과 싸우기' → '도란 화이팅'", mis2.ok && mis2.text === '도란 화이팅', JSON.stringify(mis2));

  /* ③ 加油(중국어) — 원문 그대로 보내고 결과 유지 */
  responder = function (q, pair) { return (q === 'DK 加油' && pair === 'zh-CN|ko') ? 'DK 화이팅!' : null; };
  const cn = await cheer.translate('DK 加油', 'ko', 'zh', 3000);
  check("'DK 加油' → 'DK 화이팅!' · zh-CN|ko 쌍", cn.ok && cn.text === 'DK 화이팅!' && lastCall().pair === 'zh-CN|ko', JSON.stringify(cn) + ' ' + JSON.stringify(lastCall()));

  /* ②④ Summer- 글: 入圍賽→Play-In · 線下→현장 · 도란 */
  calls = [];
  responder = function (q, pair) {
    if (pair === 'zh-CN|ko' && q.indexOf('Play-In') > -1) return 'S15 플레이-인, 도란은 예전부터 알고 있었지만 오프라인에서 본 것은 이번이 처음이었음.';
    return null;
  };
  const st = await cheer.translate('s15的入围赛，虽然以前知道Doran但那是第一次线下看到', 'ko', 'zh', 3000);
  check("Summer- 글: 入圍賽 → Play-In 로 보냄", lastCall().q === 's15的Play-In，虽然以前知道Doran但那是第一次线下看到' && lastCall().pair === 'zh-CN|ko', JSON.stringify(lastCall()));
  check("Summer- 글 결과: '도란' + '현장'(오프라인 아님) + '플레이-인'",
    st.ok && st.text.indexOf('도란') > -1 && st.text.indexOf('현장') > -1 && st.text.indexOf('오프라인') < 0 && st.text.indexOf('도란은 예전부터') > -1, JSON.stringify(st));

  /* 작성자 태그가 zh 로 잘못 붙은 스페인어 글 → 본문 언어 es 로 */
  calls = [];
  responder = function (q, pair) {
    if (pair === 'es|ko') return '틱톡에서 쇼메이커님의 클립을 보면서 팬이 되었고, DK를 더 자세히 보기 시작했습니다.';
    return null;
  };
  const es = await cheer.translate('Me hice fans viendo clips de Showmaker en tiktok y empecé a ver más de cerca a dk', 'ko', 'zh', 3000);
  check('언어 태그 zh → 실제 es 글은 es|ko 로 번역', es.ok && lastCall().pair === 'es|ko' && es.text.indexOf('쇼메이커') > -1, JSON.stringify({ call: lastCall(), text: es.text }));

  /* ④ 한국어 결과의 선수 이름 복원 + 5인 이름 성별 표현(기존 규칙) */
  responder = function (q, pair) {
    if (q.indexOf('Delight') > -1) return '기계적 재능의 Delight를 빨리 보고 싶습니다';
    return null;
  };
  const nm = await cheer.translate("I can't wait to see the mechanically gifted Delight", 'ko', 'en', 3000);
  check("Delight → 딜라이트 (한국어 결과)", nm.ok && nm.text.indexOf('딜라이트') > -1 && nm.text.indexOf('Delight') < 0, JSON.stringify(nm));

  responder = function (q, pair) { return 'DK는 최고야'; };
  const dk = await cheer.translate('DK is the best', 'ko', 'en', 3000);
  check('한국어 결과 DK 유지', dk.ok && dk.text.indexOf('DK') > -1, JSON.stringify(dk));

  /* ③ 한국 팬덤 말 → 풀어쓰기 */
  calls = [];
  responder = function (q, pair) { return pair === 'ko|en' ? 'I fell for Doran and want to watch Worlds in person.' : null; };
  const fan = await cheer.translate('란며들었어요. 월즈 직관 가고 싶다', 'en', 'ko', 3000);
  check("팬덤 말 풀어쓰기: 란며들었→Doran에게 빠졌 · 월즈→Worlds · 직관→현장 관람",
    fan.ok && lastCall().pair === 'ko|en' && lastCall().q.indexOf('Doran에게 빠졌') > -1 &&
    lastCall().q.indexOf('Worlds') > -1 && lastCall().q.indexOf('현장 관람') > -1 && !/란며들|월즈|직관/.test(lastCall().q), JSON.stringify(lastCall()));

  /* source==target 이어도 태그가 틀린 글은 실제 언어로 번역 */
  calls = [];
  responder = function (q, pair) { return (q === 'Hwaiting Delight' && pair === 'en|ko') ? '딜라이트 님, 화이팅!' : null; };
  const tagko = await cheer.translate('Fighting Delight', 'ko', 'ko', 3000);
  check("from=ko 태그여도 영어 원문이면 실제 en 으로 번역", tagko.ok && tagko.text === '딜라이트 화이팅!' && lastCall().pair === 'en|ko', JSON.stringify({ call: lastCall(), text: tagko.text }));

  /* 같은 언어는 번역기를 부르지 않음(기존 규칙) */
  calls = [];
  const same = await cheer.translate('안녕하세요', 'ko', 'ko', 3000);
  check('같은 언어(ko→ko)는 호출 없이 원문 그대로', same.ok && same.same === true && same.text === '안녕하세요' && calls.length === 0, JSON.stringify(same));

  /* from 없음 + 언어를 못 가린 짧은 글 → MyMemory autodetect 쌍 */
  calls = [];
  responder = function (q, pair) { return pair === 'autodetect|ko' ? '안녕하세요' : null; };
  const auto = await cheer.translate('Bonsoir!', 'ko', '', 3000);
  check('from 없음 → MyMemory autodetect|ko', auto.ok && lastCall().pair === 'autodetect|ko', JSON.stringify(lastCall()));

  /* 빈 글 */
  const emp = await cheer.translate('   ', 'ko', 'en', 3000);
  check('빈 글은 empty', emp.ok === false && emp.error === 'empty', JSON.stringify(emp));

  console.log('\n결과: ' + (fail ? '❌ ' + fail + '건 실패' : '✅ 모두 통과'));
  process.exit(fail ? 1 : 0);
})();
