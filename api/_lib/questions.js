/* 오늘의 질문 48문항 뱅크 (v3.51.0)
 *
 * 서버는 '몇 번째 질문인지'만 정하고, 문구는 앱 i18n(fc.q1~fc.q48)이 10개국어로 그립니다.
 * 여기 문구는 (1) 날짜별 질문 스냅샷 (2) 관리자 하루하루 기록의 한국어 표시에 씁니다.
 *
 *  태그   A 공통 30 · S 시즌 9 · O 비시즌 9
 *  풀     비시즌 = A+O 39 · 시즌 = A+S 39  → 어느 계절에도 39일간 같은 질문이 다시 나오지 않습니다.
 *  기준일 2026-12-03(index 0) → 2026-12-05 은 index 2 = Q3 · 2026-12-06 은 index 3 = Q4
 *  {year}/{nextYear} 는 그날의 연도로, {name} 은 선수 이름으로 바꿔 씁니다.
 *
 *  조사(한국어 전용) — 도란만 받침이 있어 '은·이·을·과', 카나비·쇼메이커·스매쉬·딜라이트는
 *  '는·가·를·와' 를 씁니다. 문구에 {neun} {ga} {eul} {wa} 를 넣으면 앱(qVars)·서버(tokens)가
 *  그 선수 이름의 받침에 맞춰 바꿔 그립니다. Q10 은 {eul}, Q26 은 {neun} 을 씁니다.
 */
const EPOCH = '2026-12-03';
const TOTAL = 48;

/* h — 오늘의 질문 칩 3개(원탭 참여). 한국어 문구는 앱 i18n(fc.qNhN)이 정본입니다. */
const BANK = [
  { "no": 1, "tag": "A", "ko": "{name} 관련 영상 중 제일 좋아하는 콘텐츠는?", "h": ["🎙️ 팀 공식 콘텐츠", "🎬 경기 하이라이트", "📺 개인 방송 클립"] },
  { "no": 2, "tag": "A", "ko": "{name}에게 올해 딱 한 가지 소원을 빌어 준다면?", "h": ["🏆 우승 트로피", "💪 시즌 내내 건강", "😊 매일 웃는 하루"] },
  { "no": 3, "tag": "A", "ko": "{name} 응원할 때 내 손은 뭐 하고 있나요?", "h": ["🙏 두 손 모으기", "📱 중계·SNS 보기", "🍿 간식 먹기"] },
  { "no": 4, "tag": "A", "ko": "{name} 소식 알림이 뜨면 나는?", "h": ["🏃 바로 열기", "🤫 모아서 보기", "🤝 친구한테 공유"] },
  { "no": 5, "tag": "A", "ko": "{name} 덕질할 때 제일 오래 켜 두는 화면은?", "h": ["📺 유튜브 하이라이트", "🎮 솔랭 관전", "💬 응원·소식"] },
  { "no": 6, "tag": "A", "ko": "{name} 응원할 때 내가 제일 좋아하는 순간은?", "h": ["🏆 승리 직후 인터뷰", "🎙️ 방송에서 웃을 때", "✨ 집중하는 플레이 장면"] },
  { "no": 7, "tag": "A", "ko": "{name} 경기 날 내 최애 간식은?", "h": ["🍗 치킨", "☕ 아이스 아메리카노", "🍫 달달한 디저트"] },
  { "no": 8, "tag": "A", "ko": "{name} 덕분에 최근에 웃은 순간은?", "h": ["😆 방송 속 한마디", "🎮 경기 중 한 장면", "🎙️ 인터뷰 입담"] },
  { "no": 9, "tag": "A", "ko": "하루 동안 {name} 시점으로 살아 본다면 제일 먼저 할 일은?", "h": ["🎮 솔랭 한 판", "🍚 맛있는 식사", "😴 푹 자기"] },
  { "no": 10, "tag": "A", "ko": "주변 사람에게 {name}{eul} 한 줄로 소개한다면?", "h": ["🔥 실력으로 증명하는 선수", "🩵 볼수록 매력 있는 선수", "🎯 팀을 든든하게 받쳐 주는 선수"] },
  { "no": 11, "tag": "A", "ko": "{name}에게 영어로 한마디 남긴다면?", "h": ["🩵 Always cheering for you!", "🔥 You got this!", "✨ Proud of you!"] },
  { "no": 12, "tag": "A", "ko": "이번 달 {name} 덕질에서 제일 잘한 일은?", "h": ["🗓️ 경기 생방 사수", "📺 밀린 영상 정주행", "🌰 응원 한마디"] },
  { "no": 13, "tag": "A", "ko": "{name} 덕분에 새로 생긴 게 있나요?", "h": ["👥 팬 친구", "🎮 게임 지식", "🌏 외국어 한 줄"] },
  { "no": 14, "tag": "A", "ko": "{name}에게 내 하루를 한 줄 보고한다면?", "h": ["😊 오늘도 알차게 보냈어요", "💼 바쁜 하루 끝내고 쉬는 중", "🌙 자기 전에 생각나서 왔어요"] },
  { "no": 15, "tag": "A", "ko": "{name} 우승 장면을 하루에 몇 번쯤 상상하나요?", "h": ["⏱️ 문득 한 번", "💭 하루 여러 번", "🌙 매일 밤"] },
  { "no": 16, "tag": "A", "ko": "{name} 응원하는 내 스타일을 한 단어로?", "h": ["🔥 열정", "🫠 과몰입", "🌰 조용한 응원"] },
  { "no": 17, "tag": "A", "ko": "{name} 경기가 없는 날, 나는?", "h": ["😶 허전함", "📺 다시보기 정주행", "🛌 푹 쉬기"] },
  { "no": 18, "tag": "A", "ko": "{name} 플레이 중 내가 제일 눈여겨보는 건?", "h": ["⚔️ 라인전 디테일", "🌪️ 한타 포지셔닝", "🧠 위기 때 판단력"] },
  { "no": 19, "tag": "A", "ko": "{name} 소식에 내가 제일 먼저 보이는 반응은?", "h": ["💬 바로 댓글·응원 남기기", "🔥 환호부터 지르기", "🩵 하트부터 누르기"] },
  { "no": 20, "tag": "A", "ko": "{name} 덕질을 시작한 계절은?", "h": ["🌸 봄", "☀️ 여름", "🍂·❄️ 가을·겨울"] },
  { "no": 21, "tag": "A", "ko": "{name} 경기 날 내 옷차림은?", "h": ["👕 유니폼", "🧢 편한 사복", "🎲 상관없이 아무거나"] },
  { "no": 22, "tag": "A", "ko": "{name}에게 꼭 해 주고 싶은 말은?", "h": ["👏 진짜 잘했다", "🫶 고생했어", "🤝 끝까지 믿는다"] },
  { "no": 23, "tag": "A", "ko": "{name} 덕질 기록은 어디에 남기나요?", "h": ["📸 사진첩", "🐦 X", "📓 개인 메모"] },
  { "no": 24, "tag": "A", "ko": "{name} 팬이 되고 나서 제일 바뀐 내 일상은?", "h": ["📅 경기 일정부터 챙김", "📱 알림 오면 바로 확인", "🗣️ 주변에 {name} 자랑하게 됨"] },
  { "no": 25, "tag": "A", "ko": "{name} 옆에서 사진을 찍는다면 포즈는?", "h": ["✌️ 브이", "🫶 하트", "👍 엄지척"] },
  { "no": 26, "tag": "A", "ko": "경기 없는 날, {name}{neun} 뭘 하고 있을까요?", "h": ["🍱 맛있는 거 챙겨 먹기", "🌙 새벽 연습", "🎮 푹 쉬며 충전"] },
  { "no": 27, "tag": "A", "ko": "{name}에게 하루를 선물할 수 있다면?", "h": ["🛌 아무것도 안 하는 날", "🍲 맛집 투어", "✈️ 여유로운 여행"] },
  { "no": 28, "tag": "A", "ko": "{name} 옆자리에 앉게 된다면, 첫마디는?", "h": ["🍚 밥 먹었어요?", "😊 항상 응원하고 있어요", "✍️ 사인 부탁드려요"] },
  { "no": 29, "tag": "A", "ko": "{name}의 가장 기억에 남는 순간은?", "h": ["🏆 우승 세리머니", "🎤 인터뷰 미소", "🖥️ 방송에서 웃을 때"] },
  { "no": 30, "tag": "A", "ko": "내가 {name}에게 고맙다고 말하고 싶은 이유는?", "h": ["🔋 일상에 큰 힘이 돼 줘서", "😊 볼 때마다 기분 좋아져서", "🩵 늘 열심히 해 줘서"] },

  { "no": 31, "tag": "S", "ko": "경기 시작 전 내 심박수는?", "h": ["💓 60 · 침착해요", "💓 100 · 조금 떨려요", "💥 150+ · 손이 떨려요"] },
  { "no": 32, "tag": "S", "ko": "경기 날 {name}에게 제일 바라는 건?", "h": ["🍀 행운", "🍗 든든한 식사", "😴 푹 잔 컨디션"] },
  { "no": 33, "tag": "S", "ko": "경기 볼 때 어떤 그림으로 보고 싶나요?", "h": ["⚡ 깔끔한 완승", "🔥 손에 땀 쥐는 풀세트", "🏆 결과만 이기면 최고"] },
  { "no": 34, "tag": "S", "ko": "경기 날 {name}에게 보내는 한 줄 응원은?", "h": ["🩵 언제나 믿는다", "🎯 하던 대로만 해", "🤝 끝까지 같이 가자"] },
  { "no": 35, "tag": "S", "ko": "경기 보다가 내가 제일 많이 하는 반응은?", "h": ["🙌 박수치며 환호해요", "😂 웃음이 나요", "🤐 숨 참고 봐요"] },
  { "no": 36, "tag": "S", "ko": "이번 주 {name} 응원은 얼마나 했나요?", "h": ["📅 매일 했어요", "🏟️ 경기 날마다", "🩵 지금 하러 왔어요"] },
  { "no": 37, "tag": "S", "ko": "오늘 이기면 나는 뭘 하나요?", "h": ["🍗 치킨 시키기", "🛍️ 굿즈 구경", "😴 기분 좋게 숙면"] },
  { "no": 38, "tag": "S", "ko": "경기장에 간다면 꼭 챙기는 건?", "h": ["🪧 치어풀", "📷 카메라", "🧸 인형·키링"] },
  { "no": 39, "tag": "S", "ko": "오늘 {name} 플레이 중 제일 기대되는 건?", "h": ["⚔️ 초반 기싸움", "🌪️ 한타 판단", "🧠 후반 운영"] },

  { "no": 40, "tag": "O", "ko": "비시즌에 {name} 소식은 어디서 찾나요?", "h": ["🐦 X 새로고침", "📺 방송 대기", "🩵 앱 알림"] },
  { "no": 41, "tag": "O", "ko": "경기 없는 비시즌, 내 하루는?", "h": ["🥱 심심해요", "🎮 다른 게임", "📺 다시보기 정주행"] },
  { "no": 42, "tag": "O", "ko": "새 시즌 개막 전, {name} 영상 중 다시 챙겨 볼 건?", "h": ["🎬 명장면 모음", "🎙️ 인터뷰·비하인드", "📺 공식 유튜브 콘텐츠"] },
  { "no": 43, "tag": "O", "ko": "새 시즌 시작 전에 내가 미리 준비해 두는 것은?", "h": ["⏰ 알림 켜 두기", "👕 응원용품 정리", "📅 일정 체크"] },
  { "no": 44, "tag": "O", "ko": "연말 {name}에게 남길 한 줄은?", "h": ["🎄 메리 크리스마스", "🎁 내년에도 같이 가요", "🩵 한 해 고생했어요"] },
  { "no": 45, "tag": "O", "ko": "2027 시즌 {name}에게 바라는 건?", "h": ["🏆 우승", "🧘 아프지 않기", "😊 웃는 날 많기"] },
  { "no": 46, "tag": "O", "ko": "새 시즌 {name} 첫 경기는 어디서 볼까요?", "h": ["🏟️ 직관", "🏠 집관", "👥 친구랑 같이"] },
  { "no": 47, "tag": "O", "ko": "새 5인이 모인 첫 단체 사진을 본다면 내 첫 반응은?", "h": ["😭 울컥할 듯", "🔥 벌써 기대됨", "😳 낯설지만 설렘"] },
  { "no": 48, "tag": "O", "ko": "올해 {name} 덕질을 마친 나에게 해 주고 싶은 말은?", "h": ["👏 올 한 해도 고생했어", "🩵 내년에도 같이 가자", "🌰 여기까지 잘 왔다"] }
];

const BY_NO = {};
BANK.forEach(function (q) { BY_NO[q.no] = q; });

/* 시즌/비시즌 경계 — LCK 정규 시즌(1~9월)과 비시즌(10~12월) */
function tagFor(date) {
  const m = Number(String(date || '').slice(5, 7)) || 1;
  return (m >= 1 && m <= 9) ? 'S' : 'O';
}

function pools(date) {
  const t = tagFor(date);
  return BANK.filter(function (q) { return q.tag === 'A' || q.tag === t; })
    .map(function (q) { return q.no; });
}

/* YYYY-MM-DD 두 날짜의 차이(일). to - from */
function dayDiff(from, to) {
  const a = Date.parse(String(from || '') + 'T00:00:00Z');
  const b = Date.parse(String(to || '') + 'T00:00:00Z');
  if (isNaN(a) || isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

function yearOf(date) {
  return Number(String(date || '').slice(0, 4)) || new Date().getUTCFullYear();
}

/* 그날의 질문 — { idx, no, key, tag, total, date } */
function questionOf(date) {
  const day = String(date || '');
  const pool = pools(day);
  const n = dayDiff(EPOCH, day);
  const idx = n == null ? 0 : ((n % pool.length) + pool.length) % pool.length;
  const no = pool[idx];
  const entry = BY_NO[no];
  return { idx: idx, no: no, key: 'fc.q' + no, tag: entry.tag, total: TOTAL, date: day };
}

/* 한국어 조사 — 이름 받침에 따라 와/과 · 이/가 · 은/는 · 을/를 (v3.42.0)
 *  받침 있음(도란): 과·이·은·을  /  받침 없음(카나비·스매쉬): 와·가·는·를 */
function hasJong(name) {
  const s = String(name || '').trim();
  if (!s) return false;
  const c = s.charCodeAt(s.length - 1);
  return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 !== 0;
}

/* {name}·{year}·{nextYear} + 조사 치환 — 서버 스냅샷·관리자 표시용 한국어 문구 */
function tokens(text, name, date) {
  const y = yearOf(date);
  const who = name || '선수';
  const jong = hasJong(who);
  return String(text || '')
    .split('{name}').join(who)
    .split('{year}').join(String(y))
    .split('{nextYear}').join(String(y + 1))
    .split('{wa}').join(jong ? '과' : '와')
    .split('{ga}').join(jong ? '이' : '가')
    .split('{neun}').join(jong ? '은' : '는')
    .split('{eul}').join(jong ? '을' : '를');
}

function entryOf(no) { return BY_NO[Number(no)] || null; }

/* v3.50.2 이전(50문항 뱅크) 날짜의 스냅샷은 49·50번을 가리킬 수 있습니다.
 *  관리자 하루하루 기록이 그 날의 질문을 그대로 보여 줄 수 있게 옛 문구만 남겨 둡니다. */
const LEGACY_KO = {
  49: "{name}{ga} '오늘 뭐 해?' 하고 물어본다면 해 주고 싶은 답은?",
  50: "우리 팀·선수의 '전설의 명장면' 하나만 고른다면?"
};

function koOf(no, name, date) {
  const e = entryOf(no);
  if (e) return tokens(e.ko, name, date);
  const legacy = LEGACY_KO[Number(no)];
  return legacy ? tokens(legacy, name, date) : '';
}

/* 칩 목록 — 기존 이름(hints)·모양({label})을 그대로 두어 관리자·스냅샷 코드가 그대로 돕니다. */
function hintsOf(no) {
  const e = entryOf(no);
  return e ? e.h.map(function (label) { return { label: label }; }) : [];
}

module.exports = {
  EPOCH, TOTAL, BANK, tagFor, pools, questionOf, dayDiff,
  entryOf, koOf, hintsOf, tokens, yearOf, hasJong, LEGACY_KO
};
