/* FAN CHEER 저장소·검증 (v3.33.0)
 *
 * 선수별 한 줄 응원 게시판입니다. 앱(api/cheer.js)은 HTTP 만 담당하고,
 * 검증·저장·집계는 여기서 한 곳에 모읍니다.
 *
 * 저장 구조 (모두 Upstash Redis · 로컬은 메모리)
 *   dk:cheer:h:{player}      HASH  id → 글 JSON (닉네임·본문·시각·공감·공개 상태·메시지북 동의)
 *   dk:cheer:z:{player}      ZSET  id → 작성 시각(ms)        · 최신순
 *   dk:cheer:hot:{player}    ZSET  id → 공감 수              · 인기순
 *   dk:cheer:counts          HASH  player → 공개 글 수(숨김·삭제 제외)
 *   dk:cheer:t:{YYYY-MM-DD}  HASH  player → 그날 작성 수 (TTL 3일 · '오늘 N개')
 *   dk:cheer:cd:d:{기기해시}  SET NX EX 60  · 1분 쿨다운(기기)
 *   dk:cheer:cd:i:{IP해시}    SET NX EX 60  · 1분 쿨다운(IP)
 *   dk:cheer:hl:{id}         HASH  기기해시 → 1 · 공감 중복 방지
 *   dk:cheer:reports         HASH  id → 신고 JSON (신고 사유·횟수·처리 상태·원문 스냅샷)
 *   dk:cheer:rq              ZSET  id → 마지막 신고 시각 · 검토함 정렬
 *   dk:cheer:tr:{해시}        GET   번역 캐시 (24시간)
 *
 *  v3.34.0 💬 오늘의 질문 50문항 — 날짜별 칩 집계·질문 스냅샷
 *   dk:cheer:qh:{YYYY-MM-DD}         HASH  '{선수}:{칸(1~4)}' → 그날 그 칸으로 등록된 공개 글 수 (TTL 없음)
 *   dk:cheer:qsnap:{YYYY-MM-DD}      HASH  '{선수}' → { no, key, ko, at } 그날 질문 문구 스냅샷 (TTL 없음)
 *   칸 4 = ✏️ 기타(직접 쓰기). 실제 등록 성공 때만 +1, 신고 3건·운영자 숨김·삭제 때 −1(복구 +1).
 *
 *  v3.33.0 ⚡ 1초 응원(글 없이 숫자만 · 글 응원과 분리 집계)
 *   dk:cheer:rx:{YYYY-MM-DD}          HASH  '{선수}:{버튼}' → 그날 누적 수 (v3.34.0 — TTL 없이 영구 보관)
 *   dk:cheer:rxm:{YYYY-MM-DD}:{기기해시} HASH  '{선수}:{버튼}' → 1 (그 기기가 그날 누른 버튼 · HSETNX 로 원자적 중복 방지)
 *   dk:cheer:rxip:{YYYY-MM-DD}:{시}   INCR  IP 보조 속도 제한 (한 시간 · TTL 2시간)
 *   KST 0시가 지나면 새 날짜 키가 되어 자동으로 0부터 다시 셉니다.
 *
 * 개인정보: IP·기기 토큰은 원문을 저장하지 않고 SHA-256 해시만 씁니다. 글에는 닉네임(선택)과 본문만 남습니다.
 */
const crypto = require('crypto');
const store = require('./store');
const questions = require('./questions');

const PLAYERS = ['doran', 'kanavi', 'showmaker', 'smash', 'delight'];
const PLAYER_NAME = { doran: '도란', kanavi: '카나비', showmaker: '쇼메이커', smash: '스매쉬', delight: '딜라이트' };
const LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];

const NICK_MAX = 10;
const TEXT_MAX = 300;
const DETAIL_MAX = 100;
const PAGE = 20;
const PAGE_MAX = 30;
const COOLDOWN_SEC = 60;
const REPORT_HIDE_AT = 3;

const HASH_SALT = String(process.env.CHEER_HASH_SALT || 'dk-cheer:v1');

const REASONS = ['abuse', 'spam', 'inappropriate', 'other'];
const BOOK_TYPES = ['general', 'birthday', 'debut'];

/* ⚡ 1초 응원 버튼 4종 — 글 응원과 완전히 분리해 셉니다. */
const REACT_KINDS = ['fight', 'miss', 'win', 'effort'];
const REACT_IP_MAX = 60;          /* 같은 IP 에서 한 시간에 누를 수 있는 횟수(보조 속도 제한) */
const REACT_TTL = 3 * 86400;      /* 날짜별 카운터·기기 기록 보관(오늘·어제 확인용) */

/* 💬 오늘의 질문 — v3.34.0 50문항 풀(공통 32 + 시즌/비시즌 9)을 날짜로 돌립니다.
 *   서버는 '몇 번째 질문인지'만 정해 주므로 앱 업데이트 없이 매일 0시에 바뀝니다.
 *   풀·기준일·{year} 치환은 api/_lib/questions.js 한 곳에 있습니다. */

/* 기념일 태그(🎂 생일 · 🏆 데뷔 기념) — data.js players 의 생일·데뷔일과 같은 값입니다.
 *  🎂 생일 태그는 전 선수 상시 허용(2026-12-06 수아 님 "생일은 상시로 열어두는게 낫지않을까!?"),
 *  🏆 데뷔 기념 태그는 진행 중인 서포트 메시지북 마감(D-0)까지 열고 그 뒤에는 막습니다. */
const ANNIV = {
  doran: { birthday: '07-22', debut: '07-20' },
  kanavi: { birthday: '11-02', debut: '06-09' },
  showmaker: { birthday: '07-22', debut: '11-22' },
  smash: { birthday: '07-20', debut: '01-24' },
  delight: { birthday: '09-12', debut: '01-15' }
};
const ANNIV_WINDOW = 30;          /* 기념일 30일 전부터 D-0 까지 태그를 열어 둡니다. */
/* 진행 중인 서포트의 메시지북 마감 = 그 데뷔 기념 태그의 마감(D-0). data.js SUPPORTS.messagebook.end 와 같은 값입니다. */
const DEBUT_UNTIL = { showmaker: '2026-12-21', smash: '2026-12-31' };

const KEYS = {
  rec: function (p) { return 'dk:cheer:h:' + p; },
  fresh: function (p) { return 'dk:cheer:z:' + p; },
  hot: function (p) { return 'dk:cheer:hot:' + p; },
  counts: 'dk:cheer:counts',
  today: function (date) { return 'dk:cheer:t:' + date; },
  hearts: function (id) { return 'dk:cheer:hl:' + id; },
  reports: 'dk:cheer:reports',
  reportOrder: 'dk:cheer:rq',
  tr: function (h) { return 'dk:cheer:tr:' + h; },
  qday: function (date) { return 'dk:cheer:qh:' + date; },
  qsnap: function (date) { return 'dk:cheer:qsnap:' + date; },
  react: function (date) { return 'dk:cheer:rx:' + date; },
  reactMine: function (date, dev) { return 'dk:cheer:rxm:' + date + ':' + dev; },
  reactIp: function (date, hour) { return 'dk:cheer:rxip:' + date + ':' + hour; }
};

/* ---------- 작은 도우미 ---------- */

function nowISO() { return new Date().toISOString(); }

/* KST 날짜 (YYYY-MM-DD) */
function kstDate(ms) {
  const d = new Date((ms || Date.now()) + 9 * 3600 * 1000);
  const p = function (n) { return (n < 10 ? '0' : '') + n; };
  return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
}

function hash(s) {
  return crypto.createHash('sha256').update(HASH_SALT + ':' + String(s || '')).digest('hex').slice(0, 32);
}

function isPlayer(key) { return PLAYERS.indexOf(String(key || '')) > -1; }

/* YYYY-MM-DD 두 날짜의 차이(일). to - from */
function dayDiff(from, to) {
  const a = Date.parse(String(from || '') + 'T00:00:00Z');
  const b = Date.parse(String(to || '') + 'T00:00:00Z');
  if (isNaN(a) || isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

/* 💬 오늘의 질문 — KST 날짜로만 정해지므로 서버·기기 시계가 달라도 같은 질문이 나옵니다. */
function questionOf(date) {
  const day = String(date || kstDate());
  return questions.questionOf(day);
}

/* 그날 그 선수의 칸별(1~4) 응원 수 — 글 응원과 1초 응원은 합치지 않습니다. */
async function chipCounts(player, date) {
  const out = [0, 0, 0, 0];
  try {
    const all = await store.hgetall(KEYS.qday(date));
    for (let i = 1; i <= 4; i++) out[i - 1] = Math.max(0, Number(all[player + ':' + i]) || 0);
  } catch (e) { /* 저장소를 못 읽으면 0 */ }
  return out;
}

async function questionState(player, date) {
  const q = questionOf(date);
  const counts = await chipCounts(player, q.date);
  return Object.assign({}, q, { counts: counts, sum: counts.reduce(function (a, b) { return a + b; }, 0) });
}

/* 칸 집계 +1/−1 — 실제 등록·숨김·복구·삭제 때만 부릅니다. */
async function bumpChip(rec, delta) {
  if (!rec || !rec.q || !rec.q.chip || !rec.q.date) return;
  try {
    await store.hincrby(KEYS.qday(rec.q.date), rec.player + ':' + rec.q.chip, delta);
  } catch (e) { /* 집계를 못 바꿔도 글 상태는 그대로 */ }
}

/* 그날 질문 문구 스냅샷 — 나중에 문구가 바뀌어도 관리자 기록은 그날 문구를 보여 줍니다. */
async function saveQuestionSnap(player, q, date) {
  try {
    await store.hset(KEYS.qsnap(date), player, JSON.stringify({
      no: q.no, key: q.key, ko: questions.koOf(q.no, PLAYER_NAME[player] || player, date), at: nowISO()
    }));
  } catch (e) { /* 스냅샷을 못 남겨도 등록은 그대로 */ }
}

/* 기념일 태그 열림 여부
 *  · 🎂 생일 — 전 선수 상시 열림(날짜와 무관). until·dday 는 다음 생일(표시용)이고 open 은 항상 true.
 *  · 🏆 데뷔 기념 — 진행 중인 서포트의 메시지북 마감이 D-0 입니다(DEBUT_UNTIL). 그 뒤에는 다음 주기 30일 전까지 닫힙니다. */
function annivInfo(player, type, today) {
  const day = String(today || kstDate());
  if (!ANNIV[player] || (type !== 'birthday' && type !== 'debut')) {
    return { open: false, until: '', dday: null };
  }
  if (type === 'debut' && DEBUT_UNTIL[player]) {
    const until = DEBUT_UNTIL[player];
    const dday = dayDiff(day, until);
    return { open: dday != null && dday >= 0, until: until, dday: dday };
  }
  const md = ANNIV[player][type];
  const y = Number(day.slice(0, 4)) || new Date().getUTCFullYear();
  let until = y + '-' + md;
  let dday = dayDiff(day, until);
  if (dday != null && dday < 0) { until = (y + 1) + '-' + md; dday = dayDiff(day, until); }
  /* 🎂 생일은 상시 허용 — 생일이 한참 지나도 태그를 고를 수 있습니다. */
  if (type === 'birthday') return { open: true, until: until, dday: dday };
  return { open: dday != null && dday <= ANNIV_WINDOW, until: until, dday: dday };
}

/* 선수 한 명의 기념일 태그 상태 — 앱이 🎂 / 🏆 칩을 숨길지 판단합니다. */
function annivAll(player, today) {
  return {
    birthday: annivInfo(player, 'birthday', today),
    debut: annivInfo(player, 'debut', today)
  };
}

function len(s) { return Array.from(String(s || '')).length; }

/* 닉네임·본문·사유에서 눈에 안 보이는 문자를 정리합니다. */
function clean(value) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r\n?/g, '\n');
}

/* ---------- 검증 ----------
 *
 * 금칙어 4단계 (exact · normalized · regex · allow) ----------
 *
 * 단어를 더 넣는 것보다 '넣는 방식'을 나누는 게 먼저입니다.
 *   exact      3글자 이상 고유 욕설·멸칭 → 그대로 부분 일치
 *   normalized 띄어쓰기·점·숫자 끼워넣기 우회(씨1발, 병.신) → 글자만 남겨 비교
 *   regex      1~2글자·일반어와 충돌하는 말, 초성, 결합형 → 정규식
 *   allow      정상 문장에 걸리는 말(병신년·시발점·오피셜·돼지햄스터 …) → exact/normalized 앞에서 지움
 *
 * 설계 근거: work/dk-signal-cheer-banned-words.md 0~8장
 */

/* 닉네임 예약어 — 사칭에 쓰일 수 있는 말
 * (1) 포함 일치: 어디에 붙어도 사칭인 말 (운영자·공식·admin …)
 * (2) 완전 일치: 선수·팀 이름. '도란팬'·'딮기사랑'·'쇼메응원' 같은 팬 닉네임은 통과하고,
 *     '도란'·'dk' 처럼 이름만 단독으로 쓰는 사칭만 막습니다. */
const RESERVED_ANY = [
  '운영자', '관리자', '운영진', '운영팀', '공식', '딮기시그널',
  'admin', 'administrator', 'operator', 'official', 'moderator', 'dksignal', 'dpluskia'
];
const RESERVED_EXACT = [
  '도란', '카나비', '쇼메이커', '스매쉬', '딜라이트', '딮기', '디플러스', '디플러스기아',
  'doran', 'kanavi', 'showmaker', 'smash', 'delight', 'dk'
];

/* 정상 문장에 걸리는 말 — exact·normalized 검사 전에 지웁니다(정규식은 원문 그대로 검사). */
const ALLOW = [
  '병신년', '시발점', '시발역', '시발택시', '시발자동차', '한남동', '한남대교',
  '오피셜', '오피스', '표고버섯', 'shitake', 'grape',
  '도란이', '감동란', '대황란', '돼지햄스터', '돼햄', '햄쇼터', '김허수',
  '환중하겠네', '카정머신', '허수아비'
];

/* 3글자 이상 고유 욕설 · 선수/팀 비하 멸칭 · LCK 공통 패드립·혐오 */
const BANNED_EXACT = [
  /* 일반 욕설 */
  '씨발', '씨팔', '씨부럴', '씹새끼', '씹쌔끼', '씹선비', '씹년', '씹놈',
  '개새끼', '개색기', '개쌔끼', '개노답', '개소리',
  '병신', '븅신', '빙신', '등신', '저능아', '머저리', '천치', '찐따', '또라이', '지랄',
  /* 1~2글자지만 일상어에 안 들어가는 글자 — 합성 멸칭(구좆견·딜좆·쇼븅)까지 잡합니다 */
  '좆', '좃', '븅',
  '좆같', '좆까', '좆망', '좆집', '좃같', '좃망', '좆밥', '좆선족',
  '미친새끼', '미친놈', '미친년', '쓰레기새끼', '폐급', '폐물', '엿먹',
  '시발놈', '시발새끼', '시발년', '시발럼', '시발련',
  /* 패드립·가족 모욕 */
  '느금마', '니애미', '니애비', '니엄마', '느그엄마', '느그애비', '니부모',
  '애미뒤진', '에미뒤진', '애비뒤진', '애미창년', '애미없', '호로새끼', '후레자식', '부모없냐',
  /* 성별·성적 모욕 */
  '한남충', '김치녀', '된장녀', '맘충', '메퇘지', '쿵쾅이', '보슬아치', '피싸개',
  '정액받이', '상폐녀', '오크녀', '삼일한', '창녀', '걸레', '섹스', '야동',
  /* 장애·질병 비하 */
  '장애충', '장애새끼', '절름발이',
  /* 지역·국적·인종 비하 */
  '짱깨', '짱개', '똥남아', '쪽발이', '왜놈', '되놈', '짱골라', '개슬람', '파키벌레',
  '전라디언', '까보전', '개쌍도', '홍어새끼', '홍어택배',
  /* 죽음 빌기·고인드립 */
  '자살해', '목숨끊어', '목매달아', '한강가라', '뒤져라', '뒤져버려', '죽어라', '죽어버려', '관짝드립',
  /* DK 5인 비하 멸칭 */
  '탑신병자', '느그진혁', '늑구진혁', '야동형', '야동좌',
  '쌩쇼메이커', '노쇼메이커', '버스메이커',
  '뚱러', '배불러', '커맞룰',
  /* 도란 — 감염병 빗대기(2026-10 모욕죄 고소 사유로 확인된 표현) */
  '도로나', '도볼라',
  /* 도란 — 2026년 부진 조롱 밈·준식 합성(2026-12-05 추가)
   *   아노히토다 = 일본어 'あのひとだ(또 그 사람이다)'. 도란이 부진할 때 붙는 밈(나무위키 롤갤 밈 문서)
   *   롤준식     = '롤 + 준식'. 정치인 이준석에 빗대 "민심 나락·나가라"로 조롱하는 합성어(같은 말의 표기 변형이 '롤준석')
   *   도준식·카준식·쇼준식 = 선수 이름 첫 글자 + 준식 합성. 단독 '준식'·'준석'은 실명이라 절대 금지어로 넣지 않습니다. */
  '아노히토다', '롤준식', '롤준석', '도준식', '카준식', '쇼준식',
  /* 2026-12-05 3차 — 4인(카나비·쇼메이커·스매쉬·딜라이트) 전수 조사분
   *   뒷난   = '뒷담 + 난쟁이'. 2026 롤갤에서 케리아를 주로 까면서 베릴·쇼메이커까지 묶어 부르는 신체·인격 비하(나무위키 「리그 오브 레전드 갤러리/밈과 유행어」 2025년 절).
   *   딜도   = '도란 + 딜라이트' 이니셜 합성. 2027 DK 로스터 약칭 놀이(맥카스딜도쇼·딜도듀오)에서 성적(性的) 조롱으로 굳은 표현. 단독 '딜도'는 아래 정규식 경계형으로. */
  '뒷난', '딜도듀오', '맥카스딜도쇼',
  /* DK·담원 팀·팬덤 비하 */
  '담민이', '딮민이', '담웜', '담갈', '딮평', '쌀먹딮기', '디플러스유치원',
  '쌀쌀쇼쌀쌀', '담뇨병',
  /* 도배·홍보 */
  '카지노', '도박', '토토사이트', '토토배팅', '사채', '조건만남',
  '오피녀', '오피걸', '오피가이드', '성인광고',
  /* 영어권 — 일상어와 겹치지 않는 것만 (rape·shit 은 정규식 \b) */
  'fuck', 'bitch', 'asshole', 'bastard', 'motherfucker', 'dogshit', 'bullshit',
  'nigger', 'nigga', 'faggot', 'tranny', 'porn'
];

/* 공백·구분자를 지운 뒤 비교 — '씨1발', '병.신', '쌀먹 딮기', '도 로 나' */
const BANNED_NORMALIZED = [
  '씨발', '씨팔', '씨부럴', '씹새끼', '씹쌔끼', '개새끼', '개색기', '개쌔끼',
  '병신', '븅신', '빙신', '지랄', '좆같', '좆까', '야동',
  '느금마', '니애미', '니애비', '니엄마', '애미뒤진', '에미뒤진',
  '도로나', '도볼라',
  '아노히토다', '롤준식', '롤준석', '도준식', '카준식', '쇼준식',
  '쌀먹딮기', '디플러스유치원', '마딱도란',
  /* 2026-12-05 3차 — 띄어쓰기·기호 우회까지 (뒷 난 · 딜 도 듀오 · 피파로 따라와) */
  '뒷난', '딜도듀오', '맥카스딜도쇼', '피파로따라와'
];

/* 1~2글자·일반어 충돌·초성·결합형 — 정규식 */
const NAME_RE = '도란|최현준|카나비|서진혁|쇼메이커|허수|스매쉬|스매시|신금재|딜라이트|유환중|도로나|도볼라';
const BANNED_REGEX = [
  /* 시발 — 낱말로 쓰였을 때만 ('시발점·시발역·시발택시'는 통과) */
  /(^|[^가-힣])시발($|[^가-힣])/,
  /* 염병 — '전염병'은 통과 */
  /(^|[^가-힣])염병/,
  /* 초성 — 따로 떨어진 토큰만 ('ㅅㅂ…ㅠㅠ' 같은 감정 표현은 걸리지 않게) */
  /(^|[^가-힣])(ㅅㅂ|ㅆㅂ|ㅂㅅ|ㅄ|ㅈㄹ|ㄲㅈ|ㅅㄲ|ㄷㅊ|ㄴㄱㅁ|ㅈㄴ|ㅁㅊ|ㄲㅊ)($|[^가-힣])/,
  /* 2인칭 죽음 빌기 — '죽어도 응원한다'는 통과 */
  /(너|니|네|느그)\s*(죽어|뒤져|뒈져)/,
  /(죽어|뒤져|뒈져)\s*(라|버려|버리)/,
  /꺼져\s*(라|버려|버리|라니까)/,
  /* 니 엄마 — 띄어 쓴 형태 */
  /(니|네|느그)\s*(엄마|애미|아빠|애비|부모)/,
  /(엄마|애미|애비|부모).{0,3}(뒤졌|뒤져|죽었|없냐)/,
  /* 지역·장애인 결합형 ('홍어' 음식·'장애인' 정식 명칭은 통과) */
  /(전라도|경상도|호남|영남|홍어|한남|한녀).{0,3}(새끼|년|충|놈)/,
  /(장애인|장애우).{0,3}(새끼|새꺄|년|놈)/,
  /* 돌란·다란 — 팬 밈으로 단독 사용은 통과, 조롱 문구형만 차단 */
  /(그리워요|고마워요|보고\s*싶다|보고싶다|그립다)[^.!?\n]{0,6}(돌란|다란)/,
  /(돌란|다란)[^.!?\n]{0,6}(보고\s*싶|그립|고마워|그리워)/,
  /* 선수명 + 욕설 결합 — 멸칭 목록에 없는 새 합성어(구좆견·딜좆·쇼븅) 대응 */
  new RegExp('(' + NAME_RE + ').{0,10}(씨발|시발|씨팔|씹새끼|씹쌔끼|개새끼|병신|븅신|지랄|좆|새끼|창녀|걸레|야동)'),
  /* 선수명 + 준식 — '도란 준식', '최현준 준식'처럼 띄어 쓴 합성형.
   * 단독 '준식'은 사람 이름이라 반드시 선수명과 붙은 형태만 막습니다(오탐 방지). */
  new RegExp('(' + NAME_RE + ').{0,6}(준식|롤준식)'),
  /* 딜도 — '도란+딜라이트' 합성 성적 조롱. '핫딜도'·'빅딜도'처럼 앞에 한글이 붙은 정상 단어는 걸리지 않게 경계 처리 */
  /(^|[^가-힣])딜도($|[^가-힣])/,
  /* 선수·팀 + 감염병 — '도로나 바이러스'처럼 띄어 쓴 형태 */
  new RegExp('(' + NAME_RE + '|딮기|디플러스).{0,8}(바이러스|전염병|역병|감염|독감|질병|병균)'),
  /* Shoemaker — 영어 단어(구두장이)와 철자가 같아 DK 문맥에서만 */
  /(dk|dplus|showmaker|쇼메이커|쇼메|딮기|디플러스).{0,20}shoemaker/i,
  /* 영어권 — 단어 경계 */
  /\bretard(ed|s|ation)?\b/i,
  /\bkys\b/i,
  /\brape\b/i,
  /\bshit\b/i,
  /\bchinks?\b/i,
  /\b(go die|kill yourself|hang yourself|neck yourself)\b/i
];

/* 비교용: 소문자에서 한글 음절·영문만 남깁니다(숫자·공백·문장부호·제로폭 제거). */
function lettersOnly(s) {
  return String(s || '').replace(/[^가-힣a-z]/g, '');
}

/* 닉네임 비교용: 공백과 흔한 구분자만 제거(숫자는 남겨 'DK팬' 같은 닉네임을 살립니다). */
function nickKey(s) {
  return String(s || '').toLowerCase().replace(/[\s\u200B-\u200D\uFEFF._\-·・~!?,:;'"`|\\/()\[\]{}<>+=*^%$#@]/g, '');
}

const ALLOW_BY_LEN = ALLOW.slice().sort(function (a, b) { return b.length - a.length; });
const ALLOW_SQ = ALLOW.map(lettersOnly).filter(function (w) { return w.length > 1; });

/* allow 단어를 지운 뒤 검사 — '시발점'이 '시발'로, '병신년'이 '병신'으로 걸리지 않게. */
function masked(low) {
  let t = low;
  for (let i = 0; i < ALLOW_BY_LEN.length; i++) {
    if (t.indexOf(ALLOW_BY_LEN[i]) > -1) t = t.split(ALLOW_BY_LEN[i]).join('\u0001');
  }
  return t;
}

function squashed(low) {
  let t = lettersOnly(low);
  for (let i = 0; i < ALLOW_SQ.length; i++) {
    if (t.indexOf(ALLOW_SQ[i]) > -1) t = t.split(ALLOW_SQ[i]).join('');
  }
  return t;
}

/* 금칙어 판정 — 닉네임·본문이 같이 씁니다. */
function hasBannedWord(text) {
  const low = String(text || '').toLowerCase();
  const m = masked(low);
  for (let i = 0; i < BANNED_EXACT.length; i++) {
    if (m.indexOf(BANNED_EXACT[i]) > -1) return true;
  }
  const sq = squashed(m);
  for (let i = 0; i < BANNED_NORMALIZED.length; i++) {
    if (sq.indexOf(BANNED_NORMALIZED[i]) > -1) return true;
  }
  /* 정규식은 allow 를 지우지 않은 원문으로 — 선수 이름이 지워지면 결합 규칙이 죽습니다. */
  for (let i = 0; i < BANNED_REGEX.length; i++) {
    if (BANNED_REGEX[i].test(low)) return true;
  }
  return false;
}

const LINK_PATTERNS = [
  /https?:\/\//i,
  /www\./i,
  /\bt\.me\b/i,
  /open\.kakao|오픈카톡|오픈채팅|카카오톡\s*오픈/i,
  /텔레그램|telegram|디스코드|discord(\.gg)?/i,
  /\b[a-z0-9-]+\.(com|net|org|kr|io|me|ly|gg|tv|co|app|link|xyz|shop|site|store)\b/i
];

/* 닉네임: 선택 · 최대 10자 · 비우면 익명('') · 예약어/공백·이모지만 차단 */
function checkNick(raw) {
  const s = clean(raw).replace(/\s+/g, ' ').trim();
  if (!s) return { ok: true, nick: '' };
  if (len(s) > NICK_MAX) return { ok: false, error: 'nick_length' };
  const visible = s.replace(/[\p{Extended_Pictographic}\p{Emoji_Component}\p{P}\p{S}\s]/gu, '');
  if (!visible) return { ok: false, error: 'nick_blank' };
  const key = nickKey(s);
  for (let i = 0; i < RESERVED_ANY.length; i++) {
    if (key.indexOf(RESERVED_ANY[i]) > -1) return { ok: false, error: 'nick_reserved' };
  }
  for (let i = 0; i < RESERVED_EXACT.length; i++) {
    if (key === RESERVED_EXACT[i]) return { ok: false, error: 'nick_reserved' };
  }
  if (hasBannedWord(s)) return { ok: false, error: 'nick_word' };
  return { ok: true, nick: s };
}

/* 본문: 1~300자 · 줄바꿈 유지(3줄 이상 연속은 2줄로) · 링크/금칙어/같은 글자 도배 차단 */
function checkText(raw) {
  const s = clean(raw)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!s) return { ok: false, error: 'empty' };
  if (len(s) > TEXT_MAX) return { ok: false, error: 'length' };
  for (let i = 0; i < LINK_PATTERNS.length; i++) {
    if (LINK_PATTERNS[i].test(s)) return { ok: false, error: 'link' };
  }
  if (hasBannedWord(s)) return { ok: false, error: 'word' };
  return { ok: true, text: s };
}

function normLang(v) {
  const l = String(v || '').toLowerCase();
  return LANGS.indexOf(l) > -1 ? l : 'en';
}

/* 신고 사유 정리 — '기타'는 1자 이상 직접 입력이 있어야 합니다. */
function checkReason(reason, detail) {
  const r = String(reason || '').trim();
  if (REASONS.indexOf(r) < 0) return { ok: false, error: 'reason' };
  let d = clean(detail).replace(/\s+/g, ' ').trim().slice(0, DETAIL_MAX);
  if (r === 'other' && !d) return { ok: false, error: 'detail' };
  return { ok: true, reason: r, detail: d };
}

/* ---------- 글 ---------- */

function publicItem(rec) {
  return {
    id: rec.id,
    nick: rec.nick || null,
    text: rec.text,
    ts: rec.ts,
    hearts: Number(rec.hearts) || 0,
    lang: rec.lang || 'ko',
    /* 일반 응원은 배지 없음 — 메시지북에 동의하고 유형을 고른 글만 태그 */
    bookType: rec.bookConsent && BOOK_TYPES.indexOf(rec.bookType) > -1 ? rec.bookType : null
  };
}

async function create(input) {
  const player = String(input.player || '');
  if (!isPlayer(player)) return { ok: false, error: 'player', status: 400 };

  const nick = checkNick(input.nick);
  if (!nick.ok) return { ok: false, error: nick.error, status: 400 };
  const body = checkText(input.text);
  if (!body.ok) return { ok: false, error: body.error, status: 400 };

  const consent = input.bookConsent === true || input.bookConsent === 'true' || input.bookConsent === 1;
  let bookType = null;
  if (consent) {
    const t = String(input.bookType || 'general');
    bookType = BOOK_TYPES.indexOf(t) > -1 ? t : 'general';
  }
  /* v3.33.0 — 🏆 데뷔 기념 태그는 D-0 이 지나면 서버에서 막고(🎂 생일은 상시 허용),
   *  동의는 그대로 살린 채 태그만 일반으로 낮춥니다(글은 정상 등록 · 앱은 bookAdjusted 로 안내). */
  const todayKst = String(input.todayKst || kstDate());
  /* v3.34.0 — 오늘의 질문 칸(1·2·3·4). 없으면 어느 칸에도 세지 않습니다. */
  const qToday = questionOf(todayKst);
  const chipIn = Number(input.chip);
  const qNoIn = Number(input.qNo);
  /* 기기 시계가 자정을 넘겨 어제 질문 칩이 남아 있으면 오늘 칸에 세지 않습니다(앱이 보낸 qNo 대조). */
  const chip = (chipIn >= 1 && chipIn <= 4 && (!qNoIn || qNoIn === qToday.no)) ? chipIn : 0;
  let bookAdjusted = false;
  if (bookType && bookType !== 'general' && !annivInfo(player, bookType, todayKst).open) {
    bookType = 'general';
    bookAdjusted = true;
  }

  const deviceHash = input.deviceHash || hash('anon-device');
  const ipHash = input.ipHash || hash('anon-ip');

  /* 1분 쿨다운 — IP 먼저, 기기 다음. 이미 잠겨 있으면 남은 시간을 알려 줍니다. */
  const ipGot = await store.setNX('dk:cheer:cd:i:' + ipHash, '1', COOLDOWN_SEC);
  if (!ipGot) return { ok: false, error: 'cooldown', status: 429, retry: COOLDOWN_SEC };
  const devGot = await store.setNX('dk:cheer:cd:d:' + deviceHash, '1', COOLDOWN_SEC);
  if (!devGot) return { ok: false, error: 'cooldown', status: 429, retry: COOLDOWN_SEC };

  const ts = Date.now();
  const rec = {
    id: crypto.randomBytes(8).toString('hex'),
    player: player,
    nick: nick.nick,
    text: body.text,
    lang: normLang(input.lang),
    ts: ts,
    hearts: 0,
    status: 'active',
    bookConsent: !!consent,
    bookType: bookType,
    consentAt: consent ? nowISO() : null,
    /* v3.34.0 — 칸 집계·메시지북 '함께한 팬' 계산용(기기 원문이 아니라 해시) */
    dev: deviceHash
  };
  if (chip) {
    rec.q = { date: todayKst, no: qToday.no, chip: chip };
  }

  await store.hset(KEYS.rec(player), rec.id, JSON.stringify(rec));
  await store.zadd(KEYS.fresh(player), ts, rec.id);
  await store.zadd(KEYS.hot(player), 0, rec.id);
  await store.hincrby(KEYS.counts, player, 1);
  await store.hincrby(KEYS.today(kstDate(ts)), player, 1, 3 * 86400);
  if (rec.q) {
    await bumpChip(rec, 1);
    await saveQuestionSnap(player, qToday, todayKst);
    rec.q.snap = questions.koOf(qToday.no, PLAYER_NAME[player] || player, todayKst);
    await store.hset(KEYS.rec(player), rec.id, JSON.stringify(rec));
  }

  return {
    ok: true, item: publicItem(rec), bookAdjusted: bookAdjusted, counts: await counts(),
    qchips: await chipCounts(player, todayKst)
  };
}

async function readRecord(player, id) {
  if (!isPlayer(player) || !id) return null;
  const raw = await store.hget(KEYS.rec(player), id);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

async function page(input) {
  const player = String(input.player || '');
  if (!isPlayer(player)) return { ok: false, error: 'player', status: 400 };
  const sort = input.sort === 'hot' ? 'hot' : 'new';
  const offset = Math.max(0, Math.min(5000, Number(input.offset) || 0));
  const limit = Math.max(1, Math.min(PAGE_MAX, Number(input.limit) || PAGE));

  const key = sort === 'hot' ? KEYS.hot(player) : KEYS.fresh(player);
  const rows = await store.zrevrange(key, 0, Math.min(offset + limit * 2, 399));
  const ids = rows.map(function (r) { return r.member; });
  const raws = await store.hmget(KEYS.rec(player), ids);

  const items = [];
  let skipped = 0;
  for (let i = 0; i < ids.length; i++) {
    const raw = raws[i];
    if (!raw) continue;
    let rec = null;
    try { rec = JSON.parse(raw); } catch (e) { continue; }
    if (!rec || rec.status !== 'active' || rec.player !== player) continue;
    if (skipped < offset) { skipped++; continue; }
    items.push(publicItem(rec));
    if (items.length >= limit) break;
  }

  const all = await store.hgetall(KEYS.counts);
  const total = Math.max(0, Number(all[player]) || 0);
  const todayRaw = await store.hgetall(KEYS.today(kstDate()));
  const today = {};
  PLAYERS.forEach(function (p) { today[p] = Math.max(0, Number(todayRaw[p]) || 0); });

  return {
    ok: true,
    player: player,
    sort: sort,
    offset: offset,
    limit: limit,
    total: total,
    remaining: Math.max(0, total - offset - items.length),
    today: today[player] || 0,
    items: items,
    /* v3.33.0 — ⚡ 1초 응원(분리 집계) · 💬 오늘의 질문 · 기념일 태그 상태 */
    react: await reactState(player, input.deviceHash),
    question: await questionState(player),
    anniv: annivAll(player)
  };
}

/* ---------- ⚡ 1초 응원 (v3.33.0) ----------
 * 글을 남기지 않고 버튼만 누르는 응원입니다. 글 응원과 숫자를 절대 합치지 않습니다.
 *  · 하루 1회/버튼 — 기기 해시 기준(HSETNX 원자적) · 같은 버튼을 다시 누르면 카운터가 오르지 않고 already=true
 *  · IP 는 보조 속도 제한(한 시간 60회) — 여러 사람이 같은 IP 를 써도 한 사람이 도배하지 못하게
 *  · KST 0시가 지나면 날짜 키가 바뀌어 자동으로 0부터 다시 셉니다 */
async function reactState(player, deviceHash, date) {
  const day = String(date || kstDate());
  const out = { today: 0, byKind: {}, mine: [] };
  REACT_KINDS.forEach(function (k) { out.byKind[k] = 0; });
  try {
    const all = await store.hgetall(KEYS.react(day));
    REACT_KINDS.forEach(function (k) {
      out.byKind[k] = Math.max(0, Number(all[player + ':' + k]) || 0);
      out.today += out.byKind[k];
    });
  } catch (e) { /* 저장소를 못 읽으면 0 으로 */ }
  if (deviceHash) {
    try {
      const mine = await store.hgetall(KEYS.reactMine(day, deviceHash));
      REACT_KINDS.forEach(function (k) {
        if (mine[player + ':' + k]) out.mine.push(k);
      });
    } catch (e) { /* 기기 기록을 못 읽으면 빈 목록 */ }
  }
  return out;
}

async function react(input) {
  const player = String(input.player || '');
  if (!isPlayer(player)) return { ok: false, error: 'player', status: 400 };
  const kind = String(input.kind || '');
  if (REACT_KINDS.indexOf(kind) < 0) return { ok: false, error: 'kind', status: 400 };

  const deviceHash = input.deviceHash || hash('anon-device');
  const day = String(input.todayKst || kstDate());
  const hour = String(new Date(Date.now() + 9 * 3600 * 1000).getUTCHours()).padStart(2, '0');

  /* IP 보조 속도 제한 — 넘으면 숫자도 오르지 않고 잠시 뒤 다시 누르라고 안내합니다. */
  let ipN = 0;
  try { ipN = await store.incr(KEYS.reactIp(day, hour), 7200); } catch (e) { ipN = 0; }
  if (ipN > REACT_IP_MAX) return { ok: false, error: 'rate', status: 429, retry: 600 };

  /* 기기 기준 원자적 1회 — HSETNX 가 0 이면 이미 그 버튼을 누른 기기입니다. */
  let won = false;
  try { won = await store.hsetnx(KEYS.reactMine(day, deviceHash), player + ':' + kind, '1', REACT_TTL); } catch (e) { won = false; }
  if (!won) {
    const state = await reactState(player, deviceHash, day);
    return { ok: true, already: true, player: player, kind: kind, react: state };
  }

  /* v3.34.0 — 일별 1초 응원 키는 TTL 없이 영구 보관합니다(글 응원과 분리 유지). */
  try { await store.hincrby(KEYS.react(day), player + ':' + kind, 1); } catch (e) { /* 카운터를 못 올려도 화면은 현재 값으로 */ }
  const state = await reactState(player, deviceHash, day);
  return { ok: true, already: false, player: player, kind: kind, react: state };
}

/* 홈 MY PICK 아래 컴팩트 응원 배너 — 최신 공개 응원 1건 + 오늘 글 응원 수(1초 응원은 따로) */
async function brief(input) {
  const player = String(input.player || '');
  if (!isPlayer(player)) return { ok: false, error: 'player', status: 400 };
  let latest = null;
  try {
    const rows = await store.zrevrange(KEYS.fresh(player), 0, 9);
    const ids = rows.map(function (r) { return r.member; });
    if (ids.length) {
      const raws = await store.hmget(KEYS.rec(player), ids);
      for (let i = 0; i < raws.length; i++) {
        if (!raws[i]) continue;
        let rec = null;
        try { rec = JSON.parse(raws[i]); } catch (e) { continue; }
        /* 공개 글만 — 신고로 임시 숨김·운영자 숨김·삭제 글은 건너뜁니다(금칙어는 등록 단계에서 이미 걸러짐). */
        if (!rec || rec.status !== 'active' || rec.player !== player) continue;
        latest = { nick: rec.nick || null, text: rec.text, ts: rec.ts };
        break;
      }
    }
  } catch (e) { latest = null; }
  let today = 0;
  try {
    const todayRaw = await store.hgetall(KEYS.today(kstDate()));
    today = Math.max(0, Number(todayRaw[player]) || 0);
  } catch (e) { today = 0; }
  const anniv = annivAll(player);
  return {
    ok: true, player: player, today: today, latest: latest,
    react: await reactState(player, input.deviceHash),
    question: await questionState(player),
    anniv: anniv,
    bookOpen: { birthday: anniv.birthday.open, debut: anniv.debut.open }
  };
}

/* 선수 칩의 💬 숫자 · 상단 카운터 · 오늘 합계 (한 번에) */
async function counts() {
  let all = {};
  let todayRaw = {};
  try {
    const res = await Promise.all([store.hgetall(KEYS.counts), store.hgetall(KEYS.today(kstDate()))]);
    all = res[0] || {};
    todayRaw = res[1] || {};
  } catch (e) { all = {}; todayRaw = {}; }
  const out = { players: {}, total: 0, today: 0, todayByPlayer: {} };
  PLAYERS.forEach(function (p) {
    const n = Math.max(0, Number(all[p]) || 0);
    const t = Math.max(0, Number(todayRaw[p]) || 0);
    out.players[p] = n;
    out.todayByPlayer[p] = t;
    out.total += n;
    out.today += t;
  });
  /* v3.33.0 — ⚡ 1초 응원은 글 응원과 따로 셉니다(합산 금지). 선수 칩은 💬 글 수 그대로입니다. */
  out.react = { today: 0, byPlayer: {}, byKind: {} };
  try {
    const rx = await store.hgetall(KEYS.react(kstDate()));
    PLAYERS.forEach(function (p) { out.react.byPlayer[p] = 0; });
    Object.keys(rx || {}).forEach(function (f) {
      const parts = f.split(':');
      const p = parts[0], k = parts[1];
      const v = Math.max(0, Number(rx[f]) || 0);
      if (out.react.byPlayer[p] == null) return;
      out.react.byPlayer[p] += v;
      out.react.byKind[k] = (out.react.byKind[k] || 0) + v;
      out.react.today += v;
    });
  } catch (e) { /* 1초 응원을 못 읽으면 0 */ }
  /* 기념일 태그 열림 여부 — 앱이 🎂 / 🏆 칩을 숨기는 기준(서버 저장도 같은 규칙) */
  out.anniv = {};
  PLAYERS.forEach(function (p) { out.anniv[p] = annivAll(p); });
  out.question = questionOf();
  return out;
}

/* 공감 토글 — 기기(해시) 하나당 한 글 한 번 */
async function heart(player, id, deviceHash) {
  const rec = await readRecord(player, id);
  if (!rec || rec.status !== 'active') return { ok: false, error: 'not_found', status: 404 };
  const dev = deviceHash || hash('anon-device');
  const had = await store.hget(KEYS.hearts(id), dev);
  let on;
  if (had) {
    await store.hdel(KEYS.hearts(id), dev);
    rec.hearts = Math.max(0, (Number(rec.hearts) || 0) - 1);
    await store.zincrby(KEYS.hot(player), -1, id);
    on = false;
  } else {
    await store.hset(KEYS.hearts(id), dev, '1', 90 * 86400);
    rec.hearts = (Number(rec.hearts) || 0) + 1;
    await store.zincrby(KEYS.hot(player), 1, id);
    on = true;
  }
  await store.hset(KEYS.rec(player), id, JSON.stringify(rec));
  return { ok: true, id: id, on: on, hearts: rec.hearts };
}

/* ---------- 신고 ---------- */

function reportView(doc) {
  return {
    id: doc.id,
    player: doc.player,
    playerName: PLAYER_NAME[doc.player] || doc.player,
    nick: doc.snapshot && doc.snapshot.nick ? doc.snapshot.nick : null,
    text: (doc.snapshot && doc.snapshot.text) || '',
    ts: (doc.snapshot && doc.snapshot.ts) || doc.firstAt || 0,
    lang: (doc.snapshot && doc.snapshot.lang) || 'ko',
    bookType: (doc.snapshot && doc.snapshot.bookType) || null,
    count: Number(doc.count) || 0,
    reasons: doc.reasons || [],
    status: doc.status,
    firstAt: doc.firstAt,
    lastAt: doc.lastAt,
    resolvedAt: doc.resolvedAt || null
  };
}

async function readReportDoc(id) {
  const raw = await store.hget(KEYS.reports, id);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

async function report(input) {
  const player = String(input.player || '');
  const id = String(input.id || '');
  if (!isPlayer(player) || !id) return { ok: false, error: 'player', status: 400 };
  const reason = checkReason(input.reason, input.detail);
  if (!reason.ok) return { ok: false, error: reason.error, status: 400 };

  const rec = await readRecord(player, id);
  if (!rec) return { ok: false, error: 'not_found', status: 404 };
  if (rec.status === 'deleted') return { ok: false, error: 'not_found', status: 404 };

  const dev = input.deviceHash || hash('anon-device');
  const ip = input.ipHash || hash('anon-ip');
  const marks = [hash('d:' + dev), hash('i:' + ip)];

  let doc = await readReportDoc(id);
  if (!doc) {
    doc = {
      id: id,
      player: player,
      snapshot: {
        nick: rec.nick || '',
        text: rec.text,
        ts: rec.ts,
        lang: rec.lang,
        bookType: rec.bookConsent ? rec.bookType : null,
        bookConsent: !!rec.bookConsent
      },
      reasons: [],
      devices: [],
      count: 0,
      status: 'pending',
      firstAt: nowISO(),
      lastAt: nowISO()
    };
  }

  const dup = (doc.devices || []).some(function (m) { return marks.indexOf(m) > -1; });
  if (dup) return { ok: true, duplicate: true, count: Number(doc.count) || 0 };

  doc.devices = (doc.devices || []).concat(marks).slice(-40);
  doc.reasons = (doc.reasons || []).concat([{ reason: reason.reason, detail: reason.detail, at: nowISO() }]).slice(-20);
  doc.count = doc.reasons.length;
  doc.lastAt = nowISO();

  /* 3건이 쌓이면 서버에서 자동 임시 숨김 — 화면에는 숫자를 노출하지 않습니다.
   *  v3.33.0 — '오늘 N개'(홈 배너·상단)도 공개 글 기준이라 그날 버킷에서 함께 뺍니다. */
  if (doc.count >= REPORT_HIDE_AT && rec.status === 'active') {
    rec.status = 'hidden';
    rec.hiddenAt = nowISO();
    await store.hset(KEYS.rec(player), id, JSON.stringify(rec));
    await store.hincrby(KEYS.counts, player, -1);
    await store.hincrby(KEYS.today(kstDate(rec.ts)), player, -1, 3 * 86400);
    await bumpChip(rec, -1);
    doc.status = 'hidden';
    doc.hiddenAt = rec.hiddenAt;
  } else if (doc.status === 'pending' || doc.status === 'hidden') {
    doc.status = rec.status === 'hidden' ? 'hidden' : 'pending';
  }

  await store.hset(KEYS.reports, id, JSON.stringify(doc));
  await store.zadd(KEYS.reportOrder, Date.parse(doc.lastAt) || Date.now(), id);
  return { ok: true, duplicate: false, count: doc.count, hidden: rec.status === 'hidden' };
}

/* ---------- 관리자 ---------- */

async function reportList(statusFilter) {
  const rows = await store.zrevrange(KEYS.reportOrder, 0, 199);
  const ids = rows.map(function (r) { return r.member; });
  let docs = [];
  if (ids.length) {
    const raws = await store.hmget(KEYS.reports, ids);
    docs = raws.map(function (raw) {
      if (!raw) return null;
      try { return JSON.parse(raw); } catch (e) { return null; }
    }).filter(Boolean);
  }
  const items = docs.map(reportView);
  const counts = {
    all: items.length,
    pending: items.filter(function (r) { return r.status === 'pending'; }).length,
    hidden: items.filter(function (r) { return r.status === 'hidden'; }).length,
    done: items.filter(function (r) { return r.status === 'restored' || r.status === 'deleted'; }).length
  };
  const filter = String(statusFilter || 'all');
  let list = items;
  if (filter === 'pending') list = items.filter(function (r) { return r.status === 'pending'; });
  else if (filter === 'hidden') list = items.filter(function (r) { return r.status === 'hidden'; });
  else if (filter === 'done') list = items.filter(function (r) { return r.status === 'restored' || r.status === 'deleted'; });
  return { ok: true, counts: counts, reports: list };
}

/* 검토함 처리 — 복구(restore) / 완전 삭제(delete) */
async function resolve(id, action) {
  const doc = await readReportDoc(String(id || ''));
  if (!doc) return { ok: false, error: 'not_found', status: 404 };
  if (doc.status === 'deleted') return { ok: false, error: 'already_deleted', status: 409 };

  const player = doc.player;
  const rec = await readRecord(player, doc.id);

  if (action === 'restore') {
    if (rec) {
      if (rec.status === 'hidden') {
        rec.status = 'active';
        rec.restoredAt = nowISO();
        await store.hset(KEYS.rec(player), rec.id, JSON.stringify(rec));
        await store.hincrby(KEYS.counts, player, 1);
        await store.hincrby(KEYS.today(kstDate(rec.ts)), player, 1, 3 * 86400);
        await bumpChip(rec, 1);
      }
      /* 신고 기록은 남기되(허위·중복 확인용) 처리 완료로 표시하고 대기 집계에서 뺍니다. */
      doc.status = 'restored';
      doc.resolvedAt = nowISO();
      await store.hset(KEYS.reports, doc.id, JSON.stringify(doc));
      return { ok: true, action: 'restore', id: doc.id, status: 'restored' };
    }
    doc.status = 'restored';
    doc.resolvedAt = nowISO();
    await store.hset(KEYS.reports, doc.id, JSON.stringify(doc));
    return { ok: true, action: 'restore', id: doc.id, status: 'restored', note: 'cheer_missing' };
  }

  if (action === 'delete') {
    if (rec) {
      if (rec.status === 'active') {
        await store.hincrby(KEYS.counts, player, -1);
        await store.hincrby(KEYS.today(kstDate(rec.ts)), player, -1, 3 * 86400);
        await bumpChip(rec, -1);
      }
      await store.hdel(KEYS.rec(player), rec.id);
      await store.zrem(KEYS.fresh(player), rec.id);
      await store.zrem(KEYS.hot(player), rec.id);
    }
    doc.status = 'deleted';
    doc.resolvedAt = nowISO();
    await store.hset(KEYS.reports, doc.id, JSON.stringify(doc));
    return { ok: true, action: 'delete', id: doc.id, status: 'deleted' };
  }

  return { ok: false, error: 'action', status: 400 };
}

/* 메시지북 내보내기 — bookConsent === true 이고 status === 'active' 인 글만 */
async function bookList(input) {
  const only = String(input.player || 'all');
  const type = String(input.type || 'all');
  const players = isPlayer(only) ? [only] : PLAYERS.slice();
  const out = [];
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    const rows = await store.zrevrange(KEYS.fresh(p), 0, 499);
    const ids = rows.map(function (r) { return r.member; });
    if (!ids.length) continue;
    const raws = await store.hmget(KEYS.rec(p), ids);
    raws.forEach(function (raw) {
      if (!raw) return;
      let rec = null;
      try { rec = JSON.parse(raw); } catch (e) { return; }
      if (!rec || rec.status !== 'active' || rec.bookConsent !== true) return;
      if (BOOK_TYPES.indexOf(rec.bookType) < 0) return;
      if (type !== 'all' && rec.bookType !== type) return;
      out.push({
        id: rec.id,
        player: p,
        playerName: PLAYER_NAME[p] || p,
        nick: rec.nick || null,
        text: rec.text,
        ts: rec.ts,
        lang: rec.lang || 'ko',
        bookType: rec.bookType,
        consentAt: rec.consentAt || null,
        dev: rec.dev || null,
        q: rec.q || null
      });
    });
  }
  out.sort(function (a, b) { return b.ts - a.ts; });
  return { ok: true, player: only, type: type, total: out.length, items: out };
}

/* ---------- 관리자 · 하루하루 질문·응원 기록 (v3.34.0) ----------
 *
 *  GET /api/cheer?admin=daily&from=YYYY-MM-DD&to=YYYY-MM-DD&player=all|doran…&days=14
 *
 *  하루 단위로: 그날 질문(문구 스냅샷) · 선수별 칸(1~4) 수 · ⚡ 1초 응원 · 공개 글 목록(동의 여부 포함).
 *  메시지북 표지·내지·CSV 는 관리자가 이 응답으로 만듭니다(숫자는 전부 실제 저장소 값).
 *  글 목록은 선수별 최신 1000건에서 날짜로 걸러냅니다 — 14일 내지는 충분합니다.
 */
function shiftDate(day, n) {
  const t = Date.parse(String(day) + 'T00:00:00Z');
  if (isNaN(t)) return '';
  return new Date(t + n * 86400000).toISOString().slice(0, 10);
}

function isDay(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); }

async function daily(input) {
  const today = kstDate();
  const to = isDay(input && input.to) ? String(input.to) : today;
  const span = Math.max(1, Math.min(60, Number(input && input.days) || 14));
  const from = isDay(input && input.from) ? String(input.from) : shiftDate(to, -(span - 1));
  const only = String((input && input.player) || 'all');
  const players = isPlayer(only) ? [only] : PLAYERS.slice();

  /* 선수별 글을 한 번씩만 읽고 날짜로 묶습니다. */
  const byDate = {};
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    const rows = await store.zrevrange(KEYS.fresh(p), 0, 999);
    const ids = rows.map(function (r) { return r.member; });
    if (!ids.length) continue;
    const raws = await store.hmget(KEYS.rec(p), ids);
    raws.forEach(function (raw) {
      if (!raw) return;
      let rec = null;
      try { rec = JSON.parse(raw); } catch (e) { return; }
      if (!rec || rec.status !== 'active') return;
      const day = kstDate(rec.ts);
      if (day < from || day > to) return;
      if (!byDate[day]) byDate[day] = [];
      byDate[day].push({
        id: rec.id, player: p, nick: rec.nick || null, text: rec.text, ts: rec.ts,
        lang: rec.lang || 'ko', bookConsent: rec.bookConsent === true,
        bookType: rec.bookConsent ? rec.bookType : null, dev: rec.dev || null
      });
    });
  }

  const days = [];
  for (let day = from; day <= to; day = shiftDate(day, 1)) {
    const q = questionOf(day);
    let snaps = {};
    let qh = {};
    let rx = {};
    try { snaps = await store.hgetall(KEYS.qsnap(day)); } catch (e) { snaps = {}; }
    try { qh = await store.hgetall(KEYS.qday(day)); } catch (e) { qh = {}; }
    try { rx = await store.hgetall(KEYS.react(day)); } catch (e) { rx = {}; }

    const row = {
      date: day,
      q: {
        no: q.no, key: q.key, tag: q.tag, total: q.total,
        ko: questions.koOf(q.no, isPlayer(only) ? PLAYER_NAME[only] : '선수들', day),
        hints: questions.hintsOf(q.no).map(function (h) { return { label: h.label }; })
      },
      players: {},
      totals: { chips: [0, 0, 0, 0], sum: 0, react: 0, written: 0, consent: 0 }
    };

    const list = byDate[day] || [];
    players.forEach(function (p) {
      let snap = null;
      try { snap = snaps[p] ? JSON.parse(snaps[p]) : null; } catch (e) { snap = null; }
      const chips = [0, 0, 0, 0];
      for (let c = 1; c <= 4; c++) chips[c - 1] = Math.max(0, Number(qh[p + ':' + c]) || 0);
      let react = 0;
      REACT_KINDS.forEach(function (k) { react += Math.max(0, Number(rx[p + ':' + k]) || 0); });
      const cheers = list.filter(function (x) { return x.player === p; })
        .sort(function (a, b) { return b.ts - a.ts; });
      const consent = cheers.filter(function (x) { return x.bookConsent; }).length;
      row.players[p] = {
        chips: chips, sum: chips.reduce(function (a, b) { return a + b; }, 0),
        react: react, written: cheers.length, consent: consent,
        qKo: snap && snap.ko ? snap.ko : questions.koOf(q.no, PLAYER_NAME[p] || p, day),
        cheers: cheers
      };
      for (let c = 0; c < 4; c++) row.totals.chips[c] += chips[c];
      row.totals.sum += row.players[p].sum;
      row.totals.react += react;
      row.totals.written += cheers.length;
      row.totals.consent += consent;
    });
    days.push(row);
  }

  return { ok: true, from: from, to: to, player: only, days: days };
}

/* ---------- 번역 ---------- */

function trHash(text, to) {
  return crypto.createHash('sha256').update(String(to) + '|' + String(text)).digest('hex').slice(0, 24);
}

/* 무료 번역 — MyMemory(1차) → Google gtx(2차). 둘 다 실패하면 null (앱은 원문만 보여 줍니다). */
const MYMEMORY_LANG = { ko: 'ko', en: 'en', ja: 'ja', zh: 'zh-CN', tw: 'zh-TW', vi: 'vi', es: 'es', pt: 'pt', th: 'th', id: 'id' };

function decodeEntities(s) {
  return String(s || '')
    .replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

async function fetchText(url, ms) {
  const ac = new AbortController();
  const timer = setTimeout(function () { ac.abort(); }, ms || 6000);
  try {
    const r = await fetch(url, {
      signal: ac.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; dk-signal/3.32)' }
    });
    if (!r.ok) return null;
    return await r.text();
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function translate(text, to, from) {
  const src = String(text || '').slice(0, 480);
  const target = LANGS.indexOf(String(to)) > -1 ? String(to) : 'ko';
  const source = LANGS.indexOf(String(from)) > -1 ? String(from) : 'auto';
  if (!src.trim()) return { ok: false, error: 'empty' };

  const key = KEYS.tr(trHash(src, target));
  try {
    const hit = await store.getJSON(key);
    if (hit && hit.text) return { ok: true, text: hit.text, cached: true, to: target };
  } catch (e) { /* 캐시를 못 읽으면 그냥 새로 번역 */ }

  let out = '';

  /* 1차 · MyMemory — 하루 5,000자 무료, 언어쌍을 직접 지정합니다. */
  if (source !== 'auto') {
    const pair = MYMEMORY_LANG[source] + '|' + MYMEMORY_LANG[target];
    const raw = await fetchText('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(src) +
      '&langpair=' + encodeURIComponent(pair) + '&de=dk-signal@users.noreply.github.com', 6000);
    if (raw) {
      try {
        const data = JSON.parse(raw);
        const t = data && data.responseData && data.responseData.translatedText;
        if (t && !/^MYMEMORY WARNING/i.test(t)) out = decodeEntities(t).trim();
      } catch (e) { out = ''; }
    }
  }

  /* 2차 · Google gtx (자동 언어 감지) */
  if (!out) {
    const raw = await fetchText('https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=' +
      encodeURIComponent(target) + '&dt=t&q=' + encodeURIComponent(src), 6000);
    if (raw) {
      try {
        const data = JSON.parse(raw);
        const parts = Array.isArray(data && data[0]) ? data[0] : [];
        out = parts.map(function (row) { return (row && row[0]) || ''; }).join('').trim();
      } catch (e) { out = ''; }
    }
  }

  if (!out) return { ok: false, error: 'fail' };
  try { await store.setJSON(key, { text: out, at: nowISO() }, 86400); } catch (e) {}
  return { ok: true, text: out, cached: false, to: target };
}

module.exports = {
  PLAYERS, PLAYER_NAME, LANGS, BOOK_TYPES, REASONS, REACT_KINDS,
  NICK_MAX, TEXT_MAX, DETAIL_MAX, PAGE, PAGE_MAX, COOLDOWN_SEC, REPORT_HIDE_AT,
  ANNIV_WINDOW, DEBUT_UNTIL, REACT_IP_MAX,
  isPlayer, hash, kstDate, clean, dayDiff,
  questionOf, chipCounts, questionState, annivInfo, annivAll, react, reactState, brief,
  checkNick, checkText, checkReason, normLang,
  create, page, counts, heart, report, reportList, resolve, bookList, daily, translate,
  publicItem
};
