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
 *  v3.35.0 — 질문 칩 원탭(0 → 1)은 글과 별도로 세고, 기기 1일 1회를 원자적으로 막습니다.
 *   dk:cheer:qv:{YYYY-MM-DD}          HASH  '{선수}:{칸(1~3)}' → 그날 원탭 참여 수 (TTL 없음)
 *   dk:cheer:qvm:{YYYY-MM-DD}:{기기해시} HASH '{선수}:{칸}' → 1 (그 기기가 그날 원탭한 칸 · HSETNX 원자적)
 *   화면의 칸 숫자 = 글 수(qh) + 원탭(qv). 같은 기기가 원탭한 칸으로 그날 글을 쓰면
 *   글 등록 때 qh +1 · qv −1 로 옮겨(absorbed) 숫자가 두 번 오르지 않습니다(counted:false).
 *   dk:cheer:pid:{멱등해시}            GET  글 등록 멱등키 — NX 예약 뒤 성공한 글 JSON 을 담아 재전송에 같은 결과
 *
 *  v3.35.0 — 메시지북 수록 기준이 '동의 체크'에서 '안내 + 사후 철회'로 바뀌었습니다.
 *   rec.noticeVersion = 'v3.35' (X-App-Version 3.35.0 이상) · 그 전 글은 'pre-v3.35' 로 소급 제외
 *   rec.editHash = SHA-256(editToken) — 작성자 본인만 메시지북 제외/글 삭제(PATCH/DELETE)
 *   rec.bookExclude(작성자 제외) · rec.opExclude(운영자 제외) · rec.status('hidden' 신고 숨김, 'deleted' 삭제)
 *
 *  v3.52.0 ④ 팬들이 모으는 맛집 지도 (선수와 상관없는 공용 지도)
 *   dk:cheer:map             ZSET  id → 작성 시각(ms) · 최신순
 *   dk:cheer:map:h           HASH  id → 카드 JSON (가게 이름·구역·추천 메뉴 3·한 줄 40자·선수 팬·닉네임)
 *   dk:cheer:mapc            HASH  구역 → 공개 카드 수 (all · rollpark · office · etc)
 *   dk:cheer:mapheart:{기기}  HASH  id → 1 · '가볼래요' 기기 1회(90일)
 *   dk:cheer:mapcd:d|i       SET NX EX 60 · 1분 쿨다운(응원·입덕·첫인상과 따로)
 *   예시 카드(롤파크 3층 카페빌지워터)는 저장소에 넣지 않고 응답 맨 앞에 늘 붙입니다(seed:true).
 *   같은 가게 이름(공백·기호 무시)은 409 dup_name 으로 막고, 신고 3건은 기존 신고 검토함이 임시 숨김합니다.
 *
 *  v3.41.0 🎵 노래 추천(kind='song') — 같은 게시판에 종류만 다르게 쌓습니다.
 *   rec.kind   'cheer'|'song' (없는 옛 글은 'cheer' 로 읽습니다 · 구버전 호환)
 *   rec.song   { artist, title, reason } — '가수 - 곡명 · 이유' 를 느슨하게 파싱(실패하면 null)
 *   rec.songKey 정규화한 곡 키(normSongKey) — 같은 곡 묶음·24시간 중복 판정
 *   rec.dupSong true 면 24시간 안에 같은 곡이 이미 추천된 글 — 목록에는 보이지만 카운트·인기 곡에서 뺍니다.
 *   dk:cheer:songc          HASH  player → 공개 노래 추천 수(중복 곡 제외) · 삭제·숨김 때 −1
 *   dk:cheer:songt:{player} HASH  normSongKey → 마지막 추천 시각(ms) · TTL 2일(마지막 글 기준)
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
/* v3.50.1 🎵 노래 추천 — 앱은 '가수 · 곡명 · 추천 이유' 3칸으로 받고, 서버는 세 값을 따로 검사한 뒤
 *  원문(text)을 '가수 - 곡명 · 이유' 한 줄로 다시 맞춰 저장합니다(옛 한 줄 입력도 그대로 지원).
 *  · SONG_MAX = 저장하는 한 줄의 상한(가수 40 + 곡명 60 + 이유 100 을 넉넉히 담는 160자)
 *  · SONG_ARTIST_MAX · SONG_TITLE_MAX · SONG_REASON_MAX = 칸별 상한 */
const SONG_MAX = 160;
const SONG_ARTIST_MAX = 40;
const SONG_TITLE_MAX = 60;
const SONG_REASON_MAX = 100;
const SONG_DUP_WINDOW = 24 * 3600 * 1000;
const KINDS = ['cheer', 'song'];
/* v3.57.0 칭호 배지 — 7종 완주 팬이 쓰는 글에만 붙습니다(앱이 수집 상태를 확인해 보냅니다). */
const BADGES = ['dkb1'];
/* v3.64.2 🏅 칭호 배지 — 글에 칭호 ID 를 함께 남겨, 보는 사람의 UI 언어로 이름을 다시 그립니다.
 *  t001~t100(도감) · s101(완주 칭호 = t101 로도 옵니다) · W01~W12(주간 한정) */
const TITLE_ID_RE = /^(?:t\d{3}|s101|W\d{2})$/;
function cleanTitleId(raw) {
  let v = String(raw == null ? '' : raw).trim();
  /* 옛/새 이름표 혼용 — 앱이 t101 로 보내도 s101 하나로 저장합니다. */
  if (v === 't101') v = 's101';
  return TITLE_ID_RE.test(v) ? v : '';
}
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

/* v3.35.0 — 메시지북 안내 버전. 이 값 이상으로 등록된 글만 메시지북 후보입니다(소급 수록 금지). */
const NOTICE_VERSION = 'v3.35';
const NOTICE_MIN = 3.35;
const APP_VERSION_RE = /(\d+)\.(\d+)\.(\d+)/;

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
/* 진행 중인 서포트의 메시지북 마감 = 그 데뷔 기념 태그의 마감(D-0). data.js SUPPORTS.messagebook.end 와 같은 값입니다.
 *  v3.67.46 — 쇼메이커 9주년 메시지북 12.21 → 12.22(주최자 공지 연장) */
const DEBUT_UNTIL = { showmaker: '2026-12-22', smash: '2026-12-31' };

const KEYS = {
  rec: function (p) { return 'dk:cheer:h:' + p; },
  fresh: function (p) { return 'dk:cheer:z:' + p; },
  hot: function (p) { return 'dk:cheer:hot:' + p; },
  counts: 'dk:cheer:counts',
  songCounts: 'dk:cheer:songc',
  /* v3.56.4 응원 종류별 공개 글 수 — 필드 `{선수}:q`(오늘의 질문) · `{선수}:p`(일반 응원) · `{선수}:s`(노래·중복 포함) · `{선수}:ok`(한 번 맞춤) */
  kindCounts: 'dk:cheer:kindc',
  songSeen: function (p) { return 'dk:cheer:songt:' + p; },
  today: function (date) { return 'dk:cheer:t:' + date; },
  hearts: function (id) { return 'dk:cheer:hl:' + id; },
  reports: 'dk:cheer:reports',
  reportOrder: 'dk:cheer:rq',
  tr: function (h) { return 'dk:cheer:tr:' + h; },
  /* v3.64.0 관리자가 다듬은 번역(덮어쓰기) — 기계번역 캐시보다 먼저 봅니다(오래 보존) */
  tro: function (h) { return 'dk:cheer:tro:' + h; },
  troIdx: 'dk:cheer:troc',
  qday: function (date) { return 'dk:cheer:qh:' + date; },
  qsnap: function (date) { return 'dk:cheer:qsnap:' + date; },
  react: function (date) { return 'dk:cheer:rx:' + date; },
  reactMine: function (date, dev) { return 'dk:cheer:rxm:' + date + ':' + dev; },
  reactIp: function (date, hour) { return 'dk:cheer:rxip:' + date + ':' + hour; },
  /* v3.35.0 원탭 참여 · 멱등키 */
  qvote: function (date) { return 'dk:cheer:qv:' + date; },
  qvoteMine: function (date, dev) { return 'dk:cheer:qvm:' + date + ':' + dev; },
  postIdem: function (h) { return 'dk:cheer:pid:' + h; },
  /* v3.46.0 메시지북 — 입덕 계기 · 이번 주 팬 앙케이트 */
  story: function (p) { return 'dk:cheer:story:' + p; },
  storyH: function (p) { return 'dk:cheer:storyh:' + p; },
  bpoll: function (week) { return 'dk:cheer:bpoll:' + week; },
  bpollMine: function (week, dev) { return 'dk:cheer:bpollm:' + week + ':' + dev; },
  /* v3.51.0 메시지북 ③ 첫인상 vs 현인상 */
  fi: function (p) { return 'dk:cheer:fi:' + p; },
  fiH: function (p) { return 'dk:cheer:fih:' + p; },
  fiHeart: function (dev) { return 'dk:cheer:fiheart:' + dev; },
  /* v3.52.0 메시지북 ④ 팬들이 모으는 맛집 지도 */
  map: 'dk:cheer:map',
  mapH: 'dk:cheer:map:h',
  mapCounts: 'dk:cheer:mapc',
  mapHeart: function (dev) { return 'dk:cheer:mapheart:' + dev; }
};

/* ---------- 작은 도우미 ---------- */

function nowISO() { return new Date().toISOString(); }

/* v3.46.0 주차 키 — KST 기준 월요일에 바뀌는 'YYYY-Www' (팬 앙케이트가 매주 월요일 0시에 새로) */
function weekKey(ms) {
  const kst = new Date((ms || Date.now()) + 9 * 3600 * 1000);
  const d = new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate()));
  const day = d.getUTCDay() || 7;                 /* 월=1 … 일=7 */
  d.setUTCDate(d.getUTCDate() + 4 - day);          /* 그 주 목요일 = ISO 주차 기준일 */
  const y = d.getUTCFullYear();
  const yday = Math.floor((d - Date.UTC(y, 0, 1)) / 86400000) + 1;
  const wk = Math.ceil((yday) / 7);
  return y + '-W' + (wk < 10 ? '0' : '') + wk;
}

/* 이번 주 팬 앙케이트 — 질문·보기 문구는 앱(i18n 'bk.p{n}q'·'bk.p{n}o1~5')이 그리고,
 *  서버는 '몇 번째 질문인지'와 표 수만 셉니다. 주차로 5문항(5안)을 돌립니다.
 *  v3.51.1 — 다섯 문항 모두 4지선다입니다. P5(선수 문항)의 보기는 '본인을 뺀 나머지 4명'
 *  이라 보기 이름이 선수마다 달라집니다(bpollPlayerOpts · 앱은 서버가 준 options 로 그립니다). */
const BPOLL_COUNT = 5;
const BPOLL_OPTS = [4, 4, 4, 4, 4];
/* P5 — 고른 선수의 책에서는 본인을 뺀 나머지 4명이 보기입니다. */
const BPOLL_PLAYER_IDX = 5;
function bpollOpts(idx) {
  const n = Number(idx) || 1;
  return BPOLL_OPTS[n - 1] || 4;
}
/* 그 선수의 책에서 P5 보기로 올라가는 네 선수(PLAYERS 순서 · 본인 제외). */
function bpollPlayerOpts(player) {
  const key = isPlayer(player) ? String(player) : '';
  if (!key) return [];
  return PLAYERS.filter(function (p) { return p !== key; });
}
function bpollIdx(ms) {
  const k = weekKey(ms);
  const n = Number(String(k).slice(-2)) || 1;
  return ((n - 1) % BPOLL_COUNT) + 1;
}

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

/* ---------- v3.52.0 번역 스마트 숨김 — 글 본문의 실제 언어 ----------
 *
 *  작성자가 설정한 언어(rec.lang)와 본문이 실제로 쓰인 언어가 다를 수 있습니다
 *  (예: EN 으로 설정한 외국인이 한국어로 글을 쓴 경우).
 *  같은 언어를 같은 언어로 번역하지 않도록, 본문에서 실제 언어를 읽어 봅니다.
 *  · 한글 음절이 주를 이루면 ko · 가나가 있으면 ja · 태국 문자가 주를 이루면 th
 *  · 한자가 주를 이루면 번체 전용 글자 비율로 zh/tw
 *  · 라틴 문자는 흔한 단어(stopword)가 두 개 이상 걸릴 때만 en/es/pt/vi/id
 *  · 판단이 서지 않으면 '' — 부르는 쪽이 작성자 언어(rec.lang)로 되돌립니다.
 *  (app.js 의 fcLangGuess 와 같은 규칙 · 테스트 tools/api_smoke.js 가 둘을 함께 확인합니다)
 */
const TRAD_ONLY = '們個這說愛時誰為對開關點歡樂還嗎麼樣無讓給沒發現實應該會來國車東長門風飛馬鳥魚龍';
const LATIN_HINTS = {
  en: ['the', 'you', 'and', 'that', 'with', 'for', 'have', 'this', 'are', 'not', 'was', 'all', 'but', 'from', 'they', 'your', 'when', 'what', 'love', 'know'],
  es: ['que', 'por', 'para', 'pero', 'como', 'cuando', 'corazón', 'amor', 'quiero', 'nunca', 'siempre', 'estoy', 'está', 'más', 'tú', 'yo', 'eres', 'todo', 'nada'],
  pt: ['que', 'não', 'você', 'meu', 'minha', 'está', 'estou', 'porque', 'coração', 'amor', 'quero', 'sempre', 'nunca', 'quando', 'também', 'aqui', 'muito', 'vou', 'para', 'com'],
  vi: ['của', 'và', 'là', 'không', 'anh', 'em', 'tôi', 'người', 'những', 'được', 'cho', 'một', 'trong', 'khi', 'như', 'nếu', 'mình', 'yêu'],
  id: ['yang', 'dan', 'aku', 'kamu', 'tidak', 'dengan', 'untuk', 'dari', 'ini', 'itu', 'kita', 'kau', 'cinta', 'akan', 'sudah', 'masih', 'hanya', 'saja']
};
function guessLang(text) {
  const raw = String(text || '');
  const s = raw.replace(/\s+/g, '');
  const n = s.length || 1;
  const cnt = function (re) { const m = s.match(re); return m ? m.length : 0; };
  if (cnt(/[\uAC00-\uD7A3\u1100-\u11FF\u3130-\u318F]/g) / n > 0.12) return 'ko';
  if (cnt(/[\u3040-\u30FF]/g) / n > 0.02) return 'ja';
  if (cnt(/[\u0E00-\u0E7F]/g) / n > 0.08) return 'th';
  const han = cnt(/[\u4E00-\u9FFF]/g);
  if (han / n > 0.12) {
    let trad = 0;
    for (let i = 0; i < s.length; i++) { if (TRAD_ONLY.indexOf(s.charAt(i)) > -1) trad++; }
    return trad / han > 0.03 ? 'tw' : 'zh';
  }
  const low = raw.toLowerCase();
  /* 베트남어에만 있는 글자(ă â đ ơ ư · 성조) — ê/ô/ã 는 포르투갈어에도 있어 넣지 않습니다. */
  if (/[ăâđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/.test(low)) return 'vi';
  const words = low.replace(/[^a-zà-öø-ÿ0-9'\s]/g, ' ').split(/\s+/).filter(Boolean);
  if (!words.length) return '';
  const seen = {};
  words.forEach(function (w) { seen[w] = 1; });
  let best = '';
  let bestScore = 0;
  let second = 0;
  Object.keys(LATIN_HINTS).forEach(function (k) {
    let sc = 0;
    LATIN_HINTS[k].forEach(function (w) { if (seen[w]) sc++; });
    if (sc > bestScore) { second = bestScore; bestScore = sc; best = k; }
    else if (sc > second) second = sc;
  });
  /* v3.67.47 — 짧은 라틴 응원글('Fighting Doran'·'good morning!' 등)은 흔한 단어가 하나만 걸려도
   *  그 언어로 보고, 하나도 안 걸려도 낱말이 2개 이상인 라틴 문장은 영어(en)로 봅니다.
   *  (예전엔 '' → 작성자 언어 태그(tw 등)로 되돌아가 '繁中 태그 + 영어 원문'을 중국어쌍으로 번역했습니다) */
  if (bestScore >= 1 && bestScore > second) return best;
  if (words.length >= 2) return 'en';
  return '';
}

/* ---------- v3.41.0 🎵 노래 추천 ---------- */

/* 종류 — 허용 목록 밖(없음·옛 앱)은 'cheer' 로 읽습니다. */
function normKind(v) {
  const k = String(v || '').toLowerCase();
  return KINDS.indexOf(k) > -1 ? k : 'cheer';
}

/* '가수 - 곡명 · 추천 이유' 를 느슨하게 나눕니다.
 *  · 구분은 가운뎃점(·・•‧∙) 또는 ' | ' — 앞이 곡, 뒤가 이유
 *  · 곡은 '가수 - 곡명'(하이픈·엔대시·엠대시) — 한쪽이 비면 파싱 실패(null)
 *  · 저장은 원문(text) 그대로 두고, 화면·내보내기는 이 조각을 함께 씁니다. */
function parseSong(text) {
  /* v3.50.1 — 줄바꿈도 이유 구분자로 봅니다('가수 - 곡명' 다음 줄에 이유를 쓴 경우). */
  let s = String(text || '').replace(/\r\n?/g, '\n').replace(/\n+/g, ' · ').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  let head = s, reason = '';
  const di = s.search(/[·・•‧∙]/);
  if (di > -1) {
    head = s.slice(0, di).trim();
    reason = s.slice(di + 1).replace(/^[\s:|｜/]+|[\s:|｜/]+$/g, '').trim();
  } else {
    /* '|' · '/' 로 나눈 경우 — 세 칸이면 가수 | 곡명 | 이유로 읽습니다. */
    const parts = s.split(/\s*(?:\||｜)\s*|\s+\/\/\s+/).map(function (x) { return x.trim(); })
      .filter(function (x) { return !!x; });
    if (parts.length >= 3) { head = parts[0] + ' - ' + parts[1]; reason = parts.slice(2).join(' ').trim(); }
    else if (parts.length === 2) { head = parts[0]; reason = parts[1]; }
  }
  const p = splitArtistTitle(head);
  if (!p) return null;
  let title = p.title;
  let artist = p.artist;
  if (!reason) {
    /* 구분자 없이 '곡명 이유...' 로 길게 붙은 경우 — 곡명은 앞머리, 나머지는 이유로 떼어 냅니다. */
    const sp = splitTitleReason(title);
    title = sp.title;
    reason = sp.reason;
  }
  if (!title) return null;
  return { artist: artist, title: title, reason: reason };
}

/* '가수 - 곡명' 나누기 — 공백 있는 하이픈을 먼저 봐서 'T-ara - Number 9' 의 가수 이름을 지킵니다. */
function splitArtistTitle(head) {
  const s = String(head || '').trim();
  if (!s) return null;
  let m = /^(.{1,40}?)\s+[-–—]+\s+(.{1,80})$/.exec(s);
  if (!m) m = /^(.{2,40}?)\s*[-–—]\s*(.{2,80})$/.exec(s);
  if (m) {
    const artist = m[1].trim();
    const title = m[2].trim();
    if (artist && title) return { artist: artist, title: title };
  }
  /* 하이픈이 없으면 곡명만 있는 것으로 보고 그대로 둡니다(가수는 빈 칸). */
  return { artist: '', title: s };
}

/* '별 네가 힘들때 길을 잃은것같을때 …' 처럼 곡명 뒤에 이유가 길게 붙은 경우를 나눕니다.
 *  · 짧은 제목('너의 의미' · 'As It Was')은 그대로 두고, 15자를 넘거나
 *    첫 낱말이 6자 이하이면서 꼬리가 6자 이상일 때만 앞 낱말을 곡명으로 봅니다. */
function splitTitleReason(title) {
  const s = String(title || '').trim();
  if (!s) return { title: '', reason: '' };
  const sp = s.indexOf(' ');
  if (sp < 1) return { title: s, reason: '' };
  const first = s.slice(0, sp).trim();
  const rest = s.slice(sp + 1).trim();
  if (!first || !rest) return { title: s, reason: '' };
  const limit = Array.from(s).length;
  const long = limit > 15 || (limit > 10 && Array.from(first).length <= 6 && Array.from(rest).length >= 6);
  if (!long) return { title: s, reason: '' };
  return { title: first, reason: rest };
}

/* 글에서 곡 정보를 꺼냅니다 — 저장된 song 이 비어 있는 옛 글(song:null)도 원문에서 다시 나눕니다. */
function songOf(rec) {
  if (!rec || normKind(rec.kind) !== 'song') return null;
  const s = rec.song;
  if (s && (s.title || s.artist)) {
    const out = { artist: String(s.artist || ''), title: String(s.title || ''), reason: String(s.reason || '') };
    if (!out.title) {
      const p = parseSong(rec.text);
      if (p) { out.title = p.title; out.artist = out.artist || p.artist; out.reason = out.reason || p.reason; }
    } else if (!out.reason) {
      const p = parseSong(rec.text);
      if (p && p.reason) out.reason = p.reason;
    }
    return out;
  }
  return parseSong(rec.text);
}

/* 3칸 입력(가수 · 곡명 · 추천 이유)을 그대로 받습니다 — 하이픈·가운뎃점을 몰라도 정확히 저장됩니다. */
function songFields(input) {
  if (!input) return null;
  const norm = function (v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); };
  const artist = norm(input.artist).slice(0, SONG_ARTIST_MAX);
  const title = norm(input.title).slice(0, SONG_TITLE_MAX);
  const reason = norm(input.reason).slice(0, SONG_REASON_MAX);
  if (!artist && !title) return null;
  return { artist: artist, title: title, reason: reason };
}

/* 곡 정보를 원문 한 줄로 — '가수 - 곡명 · 이유' */
function songText(song) {
  if (!song) return '';
  const head = song.artist && song.title ? song.artist + ' - ' + song.title : (song.title || song.artist);
  return [head, song.reason].filter(Boolean).join(' · ');
}

/* 같은 곡 묶음 키 — 공백·문장부호·기호를 지우고 소문자로(전각/반각 통일). */
function normSongKey(artist, title) {
  let s = String(artist || '') + String(title || '');
  try { s = s.normalize('NFKC'); } catch (e) { /* NFKC 없는 환경은 그대로 */ }
  return s.toLowerCase().replace(/[\s\u2000-\u206F\uFE00-\uFE0F\p{P}\p{S}]/gu, '').slice(0, 120);
}

/* 24시간 안에 같은 선수에게 같은 곡이 이미 추천됐는지 */
async function songDuplicate(player, key, ts) {
  if (!key) return false;
  try {
    const prev = await store.hget(KEYS.songSeen(player), key);
    const at = Number(prev) || 0;
    return !!(at && Number(ts) - at < SONG_DUP_WINDOW && Number(ts) >= at);
  } catch (e) { return false; }
}

/* 추천 시각 기록 — 중복이 아닌 글만 갱신해 24시간 창이 첫 추천에 고정되게 합니다. TTL 2일. */
async function markSong(player, key, ts) {
  if (!key) return;
  try { await store.hset(KEYS.songSeen(player), key, String(ts), 2 * 86400); } catch (e) { /* 기록을 못 남겨도 글은 등록됨 */ }
}

/* 노래 추천 카운트(중복 곡 제외) 증감 — 삭제·숨김·복구 때 글 카운트와 함께 움직입니다. */
function countedSong(rec) {
  return !!rec && normKind(rec.kind) === 'song' && rec.dupSong !== true && rec.status === 'active';
}

async function bumpSongCount(rec, delta) {
  if (!rec || normKind(rec.kind) !== 'song' || rec.dupSong === true) return;
  try { await store.hincrby(KEYS.songCounts, rec.player, delta); } catch (e) { /* 집계를 못 바꿔도 글 상태는 그대로 */ }
}

/* v3.56.4 — 💬 오늘의 질문 / 💌 일반 응원 / 🎵 노래(중복 포함) 공개 글 수.
 *  전체(total)에서 빼서 짐작하지 않고, 글을 쓸 때·지울 때 직접 셉니다. */
function kindOfRec(rec) {
  if (!rec) return 'cheer';
  if (normKind(rec.kind) === 'song') return 'song';
  return (rec.q && rec.q.date) ? 'q' : 'cheer';
}
const KIND_FIELD = { song: 's', q: 'q', cheer: 'p' };

function kindField(rec) { return KIND_FIELD[kindOfRec(rec)]; }

async function bumpKindCounts(rec, delta) {
  if (!rec || !rec.player) return;
  try { await store.hincrby(KEYS.kindCounts, rec.player + ':' + kindField(rec), delta); } catch (e) { /* 집계를 못 바꿔도 글 상태는 그대로 */ }
}

/* 이미 쌓여 있던 글은 그 선수의 응원 탭을 처음 열 때 한 번만 훑어 종류별 수를 맞춥니다.
 *  (전체 수는 예전과 같고, 새로 더한 두 숫자만 채우는 것)
 * v3.67.30 — page() 가 어차피 한 번에 읽는 kindCounts(kindRaw)의 ':ok' 표시로 필요 여부를 판단하므로
 *  매 요청 HGET 1개를 더 읽지 않습니다. 채운 값을 돌려줘 page() 가 그 응답의 kindRaw 에 바로 반영합니다. */
async function kindBackfill(player) {
  let raws = null;
  try { raws = await store.hgetall(KEYS.rec(player)); } catch (e) { return null; }   /* 못 읽으면 맞춤 표시도 하지 않습니다(다음에 다시) */
  const n = { q: 0, p: 0, s: 0 };
  Object.keys(raws || {}).forEach(function (id) {
    let rec = null;
    try { rec = JSON.parse(raws[id]); } catch (e) { return; }
    if (!rec || rec.status !== 'active') return;
    n[kindField(rec)]++;
  });
  const ok = nowISO();
  try {
    await store.hset(KEYS.kindCounts, player + ':q', String(n.q));
    await store.hset(KEYS.kindCounts, player + ':p', String(n.p));
    await store.hset(KEYS.kindCounts, player + ':s', String(n.s));
    await store.hset(KEYS.kindCounts, player + ':ok', ok);
  } catch (e) { return null; }   /* 못 채워도 나머지 집계는 그대로 */
  return { q: n.q, p: n.p, s: n.s, ok: ok };
}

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

/* 그날 그 선수의 칸별(1~4) 참여 수 — 글(qh) + 원탭(qv). 1초 응원은 합치지 않습니다. */
async function chipCounts(player, date, writtenOnly) {
  const out = [0, 0, 0, 0];
  try {
    const all = await store.hgetall(KEYS.qday(date));
    for (let i = 1; i <= 4; i++) out[i - 1] = Math.max(0, Number(all[player + ':' + i]) || 0);
  } catch (e) { /* 저장소를 못 읽으면 0 */ }
  if (!writtenOnly) {
    try {
      const v = await store.hgetall(KEYS.qvote(date));
      for (let i = 1; i <= 4; i++) out[i - 1] += Math.max(0, Number(v[player + ':' + i]) || 0);
    } catch (e) { /* 원탭을 못 읽으면 글 수만 */ }
  }
  return out;
}

/* 그 기기가 그날 원탭/글쓰기로 참여한 칸 목록 — 원탭 후 '✓ 참여했어요' 표시용 */
async function chipsMine(player, date, deviceHash) {
  const out = [];
  if (!deviceHash) return out;
  try {
    const v = await store.hgetall(KEYS.qvoteMine(date, deviceHash));
    const chip = Number(v[player]);
    if (chip >= 1 && chip <= 3) out.push(chip);
  } catch (e) { /* 기기 기록을 못 읽으면 빈 목록 */ }
  return out;
}

async function questionState(player, date, deviceHash) {
  const q = questionOf(date);
  /* v3.67.30 — qh(글) · qv(원탭) 를 한 번씩만 읽어 counts 와 votes 를 함께 만듭니다.
   *  (예전에는 chipCounts 안에서 qv 를 읽고 votes 를 만들 때 같은 qv 를 또 읽었습니다) */
  let qh = {};
  let qv = {};
  try { qh = await store.hgetall(KEYS.qday(q.date)); } catch (e) { qh = {}; }
  try { qv = await store.hgetall(KEYS.qvote(q.date)); } catch (e) { qv = {}; }
  const counts = [0, 0, 0, 0];
  const votes = [0, 0, 0, 0];
  for (let i = 1; i <= 4; i++) {
    const w = Math.max(0, Number(qh[player + ':' + i]) || 0);
    const v = Math.max(0, Number(qv[player + ':' + i]) || 0);
    votes[i - 1] = v;
    counts[i - 1] = w + v;
  }
  return Object.assign({}, q, {
    counts: counts,
    sum: counts.reduce(function (a, b) { return a + b; }, 0),
    votes: votes,
    mine: await chipsMine(player, q.date, deviceHash)
  });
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

/* X-App-Version 헤더 → 메시지북 안내 버전.
 * 3.35.0 이상(또는 없이 새로 등록된 현재 앱)은 'v3.35', 그 전 PWA 는 'pre-v3.35' 로 남겨 소급 수록에서 뺍니다. */
function noticeVersionOf(appVersion) {
  const s = String(appVersion || '').trim();
  const m = APP_VERSION_RE.exec(s);
  if (!m) return 'pre-v3.35';
  const n = Number(m[1]) + Number(m[2]) / 100 + Number(m[3]) / 10000;
  return n >= NOTICE_MIN - 0.0000001 ? NOTICE_VERSION : 'pre-v3.35';
}

/* 소급 수록 금지 — 저장된 글의 안내 버전이 v3.35 이상인지 */
function noticeOk(v) {
  const s = String(v || '');
  if (s === NOTICE_VERSION) return true;
  const m = /^v(\d+)\.(\d+)/.exec(s);
  if (!m) return false;
  return Number(m[1]) + Number(m[2]) / 100 >= NOTICE_MIN - 0.0000001;
}

/* 메시지북 수록 6조건 — 서버(내보내기)와 관리자 화면이 같은 규칙을 씁니다.
 *   공개(status active) && !삭제 && !작성자 제외 && !운영자 제외 && !신고 숨김 && noticeVersion >= v3.35 */
function bookEligible(rec) {
  if (!rec) return false;
  if (rec.status !== 'active') return false;
  if (rec.bookExclude === true) return false;
  if (rec.opExclude === true) return false;
  if (rec.reportHidden === true) return false;
  return noticeOk(rec.noticeVersion);
}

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
  /* v3.63 — 수아 님(2026-12-12) '주인장' 사칭 방지. 운영자(수아 님 기기)만 통과합니다. */
  '주인장', '딮그널', '어드민',
  'admin', 'administrator', 'operator', 'official', 'moderator', 'dksignal', 'dpluskia', 'owner'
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
/* v3.56.2 — maxLen 을 주면 그 길이까지 허용합니다(티켓팅 게임 랭킹 닉네임 12자).
 *  기존 호출(checkNick(raw))은 그대로 NICK_MAX(10) 로 동작해 FAN CHEER 규칙은 바뀌지 않습니다. */
function checkNick(raw, maxLen, opts) {
  const s = clean(raw).replace(/\s+/g, ' ').trim();
  if (!s) return { ok: true, nick: '' };
  const cap = Number(maxLen) > 0 ? Math.floor(Number(maxLen)) : NICK_MAX;
  if (len(s) > cap) return { ok: false, error: 'nick_length' };
  const visible = s.replace(/[\p{Extended_Pictographic}\p{Emoji_Component}\p{P}\p{S}\s]/gu, '');
  if (!visible) return { ok: false, error: 'nick_blank' };
  const owner = !!(opts && opts.owner);
  const key = nickKey(s);
  /* v3.63 — 운영자(수아 님)는 예약어를 쓸 수 있습니다. 금칙어 검사는 그대로 합니다. */
  if (!owner) {
    for (let i = 0; i < RESERVED_ANY.length; i++) {
      if (key.indexOf(RESERVED_ANY[i]) > -1) return { ok: false, error: 'nick_reserved' };
    }
    for (let i = 0; i < RESERVED_EXACT.length; i++) {
      if (key === RESERVED_EXACT[i]) return { ok: false, error: 'nick_reserved' };
    }
  }
  if (hasBannedWord(s)) return { ok: false, error: 'nick_word' };
  return { ok: true, nick: s };
}

/* 본문: 1~300자 · 줄바꿈 유지(3줄 이상 연속은 2줄로) · 링크/금칙어/같은 글자 도배 차단
 *  v3.41.0 — kind='song' 은 한 줄 60자(줄바꿈은 공백으로) */
function checkText(raw, kind) {
  const k = normKind(kind);
  let s = clean(raw);
  if (k === 'song') s = s.replace(/\s*\n+\s*/g, ' ').replace(/\s{2,}/g, ' ');
  else s = s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
  s = s.trim();
  const max = k === 'song' ? SONG_MAX : TEXT_MAX;
  if (!s) return { ok: false, error: 'empty' };
  if (len(s) > max) return { ok: false, error: 'length', max: max };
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

/* v3.63 — 칭호 도감 프로필의 #태그 · 장착 칭호 이름 (랭킹과 같은 규칙) */
function cleanTag(raw) {
  const v = String(raw == null ? '' : raw).replace(/[^0-9]/g, '').slice(0, 4);
  return /^\d{3,4}$/.test(v) ? v : '';
}
function cleanTitle(raw) {
  return String(raw == null ? '' : raw)
    .replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
}

function publicItem(rec) {
  const kind = normKind(rec.kind);
  return {
    id: rec.id,
    nick: rec.nick || null,
    text: rec.text,
    ts: rec.ts,
    hearts: Number(rec.hearts) || 0,
    lang: rec.lang || 'ko',
    /* 일반 응원은 배지 없음 — 메시지북에 동의하고 유형을 고른 글만 태그 */
    bookType: rec.bookConsent && BOOK_TYPES.indexOf(rec.bookType) > -1 ? rec.bookType : null,
    /* v3.41.0 🎵 노래 추천 — 종류·파싱한 곡(원문 보존)·24시간 중복 여부 */
    kind: kind,
    /* v3.50.1 — song 이 비어 있는 옛 글도 원문에서 다시 나눠 내려 줍니다(Redis 쓰기 없이 소급). */
    song: songOf(rec),
    dupSong: !!(kind === 'song' && rec.dupSong === true),
    /* v3.44.0 💬 오늘의 질문 배지 — 질문 칸(1~4)으로 남긴 글은 q 를 함께 내려 목록에서 구분합니다.
     *  rec.q 는 v3.35.0 부터 저장돼 있어, 이미 있는 Q4 글도 Redis 쓰기 없이 그대로 소급됩니다. */
    q: rec.q ? { date: String(rec.q.date || ''), no: Number(rec.q.no) || 0, chip: Number(rec.q.chip) || 0 } : null,
    /* v3.57.0 🚗 딮붕이1 — 7종 완주 칭호 배지(없는 옛 글은 null) */
    badge: BADGES.indexOf(rec.badge) > -1 ? rec.badge : null,
    /* v3.63 🏅 칭호 도감 프로필 — #태그·장착 칭호 이름(없으면 빈 값) */
    tag: cleanTag(rec.tag),
    title: cleanTitle(rec.title),
    /* v3.64.2 — 칭호 ID(v3.64.2 이후 글). 앱이 이 ID 로 보는 사람 언어의 이름을 다시 그립니다. */
    titleId: cleanTitleId(rec.titleId) || null
  };
}

async function create(input) {
  const player = String(input.player || '');
  if (!isPlayer(player)) return { ok: false, error: 'player', status: 400 };

  const kind = normKind(input.kind);

  const nick = checkNick(input.nick, NICK_MAX, { owner: !!input.owner });
  if (!nick.ok) return { ok: false, error: nick.error, status: 400 };
  /* v3.50.1 — 3칸(가수 · 곡명 · 추천 이유)으로 왔으면 그 세 값으로 원문을 다시 맞춥니다. */
  let rawText = String(input.text == null ? '' : input.text);
  const fieldsIn = kind === 'song' ? songFields(input) : null;
  if (fieldsIn) rawText = songText(fieldsIn);
  const body = checkText(rawText, kind);
  if (!body.ok) return { ok: false, error: body.error, status: 400, max: body.max };

  const deviceHash = input.deviceHash || hash('anon-device');
  const ipHash = input.ipHash || hash('anon-ip');
  const todayKst = String(input.todayKst || kstDate());
  const qToday = questionOf(todayKst);
  const chipIn = Number(input.chip);
  const qNoIn = Number(input.qNo);

  /* v3.35.0 멱등키 — 같은 요청이 두 번 와도 글은 하나만 등록됩니다.
   * 성공한 글을 키에 담아 두고, 재전송에는 같은 결과(item)를 돌려줍니다. */
  let idemKey = '';
  if (input.idem) {
    idemKey = KEYS.postIdem(hash('idem:' + String(input.idem).slice(0, 140)));
    const got = await store.setNX(idemKey, '1', 600);
    if (!got) {
      const prev = await store.getJSON(idemKey);
      if (prev && prev.item) return { ok: true, duplicate: true, item: prev.item, counted: true, counts: await counts(), qchips: await chipCounts(player, todayKst) };
      return { ok: false, error: 'pending', status: 409, retry: 2 };
    }
  }

  /* 기기 시계가 자정을 넘겨 어제 질문 칩이 남아 있으면 오늘 칸에 세지 않습니다(앱이 보낸 qNo 대조).
   * v3.35.0 — 질문이 바뀌었으면(409) 글을 저장하지 않고 새 질문만 돌려줍니다(앱이 작성 글을 보존). */
  if (qNoIn && chipIn >= 1 && chipIn <= 4 && qNoIn !== qToday.no) {
    return {
      ok: false, error: 'question_changed', status: 409,
      question: await questionState(player, todayKst, deviceHash),
      keep: true
    };
  }
  const chip = (chipIn >= 1 && chipIn <= 4 && (!qNoIn || qNoIn === qToday.no)) ? chipIn : 0;

  const consent = input.bookConsent === true || input.bookConsent === 'true' || input.bookConsent === 1;
  let bookType = null;
  if (consent) {
    const t = String(input.bookType || 'general');
    bookType = BOOK_TYPES.indexOf(t) > -1 ? t : 'general';
  }
  let bookAdjusted = false;
  if (bookType && bookType !== 'general' && !annivInfo(player, bookType, todayKst).open) {
    bookType = 'general';
    bookAdjusted = true;
  }

  /* 1분 쿨다운 — IP 먼저, 기기 다음. 이미 잠겨 있으면 남은 시간을 알려 줍니다. */
  const ipGot = await store.setNX('dk:cheer:cd:i:' + ipHash, '1', COOLDOWN_SEC);
  if (!ipGot) return { ok: false, error: 'cooldown', status: 429, retry: COOLDOWN_SEC };
  const devGot = await store.setNX('dk:cheer:cd:d:' + deviceHash, '1', COOLDOWN_SEC);
  if (!devGot) return { ok: false, error: 'cooldown', status: 429, retry: COOLDOWN_SEC };

  const ts = Date.now();
  /* v3.35.0 — 메시지북 안내를 본 버전으로 등록된 글만 수록 후보(noticeVersion).
   *  본문 토큰은 한 번만 보여 주고 서버에는 SHA-256 해시만 남깁니다(사후 철회용). */
  const editToken = crypto.randomBytes(18).toString('base64url');
  const nv = noticeVersionOf(input.appVersion);
  /* v3.41.0 — 노래 추천은 '가수 - 곡명 · 이유' 를 느슨하게 파싱해 저장하고,
   *  같은 선수에게 24시간 안에 같은 곡이 이미 있으면 dupSong(카운트 제외 · 배지 표시) 로 남깁니다. */
  let song = null, songKey = '', dupSong = false;
  if (kind === 'song') {
    /* 3칸 입력을 우선 쓰고, 옛 한 줄 입력은 parseSong 으로 느슨하게 나눕니다. */
    song = fieldsIn || parseSong(body.text);
    if (song && (song.artist || song.title)) {
      const joined = songText(song);
      if (joined && joined !== body.text) {
        const chk = checkText(joined, 'song');
        if (chk.ok) body.text = chk.text;
      }
      songKey = normSongKey(song.artist, song.title);
      dupSong = await songDuplicate(player, songKey, ts);
    } else {
      song = null;
    }
  }
  const rec = {
    id: crypto.randomBytes(8).toString('hex'),
    player: player,
    kind: kind,
    song: song,
    songKey: songKey,
    dupSong: dupSong,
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
    dev: deviceHash,
    noticeVersion: nv,
    noticeAt: nowISO(),
    editHash: hash('edit:' + editToken)
  };
  /* v3.57.0 🚗 딮붕이1 — 앱이 보낸 칭호 배지(허용 목록에 있는 값만 저장) */
  if (BADGES.indexOf(input.badge) > -1) rec.badge = input.badge;
  /* v3.63 🏅 칭호 도감 프로필 — 닉네임 옆에 붙는 #태그·장착 칭호 이름
   *  v3.64.2 — ① 칭호 ID(titleId)를 함께 저장하고 ② 배지 문구는 titleBadge 칸으로 받습니다.
   *    (노래 추천은 곡명이 title 칸을 쓰므로, 예전처럼 title 하나에 둘을 겹쳐 담지 않습니다) */
  if (nick.nick) {
    const tg = cleanTag(input.tag);
    const badgeIn = input.titleBadge != null ? input.titleBadge : (kind === 'song' ? '' : input.title);
    const tt = cleanTitle(badgeIn);
    const tid = cleanTitleId(input.titleId);
    if (tg) rec.tag = tg;
    if (tt) rec.title = tt;
    if (tid) rec.titleId = tid;
  }
  if (nv === NOTICE_VERSION) {
    rec.bookConsent = true;
    rec.bookType = bookType || 'general';
    rec.consentAt = rec.consentAt || nowISO();
  }
  if (chip) {
    rec.q = { date: todayKst, no: qToday.no, chip: chip };
  }

  await store.hset(KEYS.rec(player), rec.id, JSON.stringify(rec));
  await store.zadd(KEYS.fresh(player), ts, rec.id);
  await store.zadd(KEYS.hot(player), 0, rec.id);
  await store.hincrby(KEYS.counts, player, 1);
  await store.hincrby(KEYS.today(kstDate(ts)), player, 1, 3 * 86400);
  if (kind === 'song' && !dupSong) await store.hincrby(KEYS.songCounts, player, 1);
  await bumpKindCounts(rec, 1);
  if (kind === 'song' && songKey && !dupSong) await markSong(player, songKey, ts);
  let absorbed = false;
  if (rec.q) {
    await bumpChip(rec, 1);
    /* 오늘 그 칸을 원탭으로 이미 참여한 기기라면 글 등록과 함께 원탭 1을 옮깁니다 → 숫자가 두 번 오르지 않음 */
    try {
      const voted = await store.hget(KEYS.qvoteMine(todayKst, deviceHash), player);
      if (voted && Number(voted) === chip) {
        absorbed = true;
        rec.q.counted = false;
        await store.hincrby(KEYS.qvote(todayKst), player + ':' + chip, -1);
        await store.hdel(KEYS.qvoteMine(todayKst, deviceHash), player);
      }
    } catch (e) { /* 원탭을 못 읽으면 글만 셉니다 */ }
    await saveQuestionSnap(player, qToday, todayKst);
    rec.q.snap = questions.koOf(qToday.no, PLAYER_NAME[player] || player, todayKst);
    await store.hset(KEYS.rec(player), rec.id, JSON.stringify(rec));
  }

  const out = {
    ok: true, item: publicItem(rec), bookAdjusted: bookAdjusted, counted: !absorbed,
    kind: kind, dupSong: dupSong,
    editToken: editToken, noticeVersion: nv,
    counts: await counts(),
    qchips: await chipCounts(player, todayKst),
    question: await questionState(player, todayKst, deviceHash)
  };
  if (idemKey) { try { await store.setJSON(idemKey, { item: out.item, at: nowISO() }, 600); } catch (e) { /* 멱등키를 못 남겨도 글은 등록됨 */ } }
  return out;
}

async function readRecord(player, id) {
  if (!isPlayer(player) || !id) return null;
  const raw = await store.hget(KEYS.rec(player), id);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

/* v3.51.3 — 신고·신고 검토함이 코너를 넘어 글을 찾습니다.
 *  같은 해시 id 를 응원 → 03 첫인상 → 04 맛집 카드 순서로 찾고, 어느 코너인지 함께 돌려줍니다.
 *  v3.52.0 — 맛집 카드는 선수와 상관없어 player 가 비어 있어도 찾습니다. */
async function readAnyRecord(player, id) {
  if (isPlayer(player) && id) {
    const rec = await readRecord(player, id);
    if (rec) return { section: 'cheer', rec: rec, player: player };
    const raw = await store.hget(KEYS.fiH(player), id);
    if (raw) {
      try { return { section: 'firstimp', rec: JSON.parse(raw), player: player }; } catch (e) { /* 아래 맛집 카드로 */ }
    }
  }
  const map = await mapRead(id);
  if (map) return map;
  return null;
}

async function page(input) {
  const player = String(input.player || '');
  if (!isPlayer(player)) return { ok: false, error: 'player', status: 400 };
  const sort = input.sort === 'hot' ? 'hot' : 'new';
  /* v3.41.0 — kind=song 이면 🎵 노래 추천만
   *  v3.56.4 — kind=q 는 💬 오늘의 질문 답변만, kind=cheer 는 그것도 노래도 아닌 💌 일반 응원만.
   *  각 필터 기준으로 offset/limit 을 셉니다. */
  const kindIn = String(input.kind || '');
  const kindFilter = (kindIn === 'song' || kindIn === 'q' || kindIn === 'cheer') ? kindIn : 'all';
  const offset = Math.max(0, Math.min(5000, Number(input.offset) || 0));
  const limit = Math.max(1, Math.min(PAGE_MAX, Number(input.limit) || PAGE));

  const key = sort === 'hot' ? KEYS.hot(player) : KEYS.fresh(player);
  /* 종류만 보기는 글 사이에 몰려 있어도 놓치지 않게 넓게(최대 400) 훔고,
   * 전체 보기는 offset+limit*3 만큼만 읽습니다. */
  const scanEnd = kindFilter === 'all' ? Math.min(offset + limit * 3, 399) : 399;
  const rows = await store.zrevrange(key, 0, scanEnd);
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
    if (kindFilter !== 'all' && kindOfRec(rec) !== kindFilter) continue;
    if (skipped < offset) { skipped++; continue; }
    items.push(publicItem(rec));
    if (items.length >= limit) break;
  }

  /* v3.67.30 — 한 요청 안에서 같은 해시를 두 번 읽지 않습니다.
   *  counts·today·songCounts·kindCounts·react 를 한 번에 읽어, 목록 집계와
   *  라우터가 따로 부르던 cheer.counts() 응답을 이 값 하나로 만듭니다(응답 모양·값은 그대로).
   *  종류별 수의 백필 표시(player:ok)도 여기서 읽은 kindRaw 로 판단해 매 요청 HGET 을 줄입니다. */
  const raw = await readCountsRaw();
  if (!raw.kindRaw[player + ':ok']) {
    /* 종류별 수를 처음 한 번 맞춰 둡니다(예전 글 포함 · 지금 당장만) */
    const filled = await kindBackfill(player);
    if (filled) {
      raw.kindRaw[player + ':q'] = String(filled.q);
      raw.kindRaw[player + ':p'] = String(filled.p);
      raw.kindRaw[player + ':s'] = String(filled.s);
      raw.kindRaw[player + ':ok'] = filled.ok;
    }
  }
  const all = raw.all;
  const songAll = raw.songRaw;
  const kindRaw = raw.kindRaw;
  const songTotal = Math.max(0, Number(songAll[player]) || 0);
  const qTotal = Math.max(0, Number(kindRaw[player + ':q']) || 0);
  const plainTotal = Math.max(0, Number(kindRaw[player + ':p']) || 0);
  const total = kindFilter === 'song' ? songTotal
    : kindFilter === 'q' ? qTotal
    : kindFilter === 'cheer' ? plainTotal
    : Math.max(0, Number(all[player]) || 0);
  const todayRaw = raw.todayRaw;
  const today = {};
  PLAYERS.forEach(function (p) { today[p] = Math.max(0, Number(todayRaw[p]) || 0); });

  return {
    ok: true,
    player: player,
    sort: sort,
    kind: kindFilter,
    offset: offset,
    limit: limit,
    total: total,
    songTotal: songTotal,
    qTotal: qTotal,
    plainTotal: plainTotal,
    remaining: Math.max(0, total - offset - items.length),
    today: today[player] || 0,
    items: items,
    /* v3.33.0 — ⚡ 1초 응원(분리 집계) · 💬 오늘의 질문 · 기념일 태그 상태 */
    react: await reactState(player, input.deviceHash, undefined, raw.rx),
    question: await questionState(player, undefined, input.deviceHash),
    anniv: annivAll(player),
    /* v3.67.30 — 라우터가 cheer.counts() 를 다시 부르지 않도록 여기서 함께 돌려줍니다 */
    counts: buildCounts(raw)
  };
}

/* ---------- ⚡ 1초 응원 (v3.33.0) ----------
 * 글을 남기지 않고 버튼만 누르는 응원입니다. 글 응원과 숫자를 절대 합치지 않습니다.
 *  · 하루 1회/버튼 — 기기 해시 기준(HSETNX 원자적) · 같은 버튼을 다시 누르면 카운터가 오르지 않고 already=true
 *  · IP 는 보조 속도 제한(한 시간 60회) — 여러 사람이 같은 IP 를 써도 한 사람이 도배하지 못하게
 *  · KST 0시가 지나면 날짜 키가 바뀌어 자동으로 0부터 다시 셉니다 */
/* v3.67.30 — rxAll: 부르는 쪽(page)이 이미 읽어 둔 오늘의 rx 해시. 주면 다시 읽지 않습니다. */
async function reactState(player, deviceHash, date, rxAll) {
  const day = String(date || kstDate());
  const out = { today: 0, byKind: {}, mine: [] };
  REACT_KINDS.forEach(function (k) { out.byKind[k] = 0; });
  let all = rxAll;
  if (!all) {
    try { all = await store.hgetall(KEYS.react(day)); } catch (e) { all = {}; }
  }
  REACT_KINDS.forEach(function (k) {
    out.byKind[k] = Math.max(0, Number(all[player + ':' + k]) || 0);
    out.today += out.byKind[k];
  });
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

/* ---------- 💬 질문 칩 원탭 참여 (v3.35.0) ----------
 * 글을 쓰지않고 칩을 누르면 그 칸 숫자만 +1 됩니다.
 *  · 기기 해시 기준 하루 1회/칸 — HSETNX 로 원자적(두 번 와도 한 번만 올림)
 *  · 멱등키(idem)가 같으면 재전송에도 새로 세지 않음
 *  · KST 0시에 질문이 바뀌면 qNo/dateKey 대조 → 409 + 새 질문(앱은 쓴 글을 보존)
 *  · ✏️ 기타(칸 4)는 원탭 집계 대상이 아닙니다(직접 쓰기만). */
async function vote(input) {
  const player = String(input.player || '');
  if (!isPlayer(player)) return { ok: false, error: 'player', status: 400 };
  const chip = Number(input.chip);
  if (!(chip >= 1 && chip <= 3)) return { ok: false, error: 'chip', status: 400 };

  const day = String(input.dateKey || input.todayKst || kstDate());
  const qToday = questionOf(day);
  const qNoIn = Number(input.qNo || input.questionNo);
  if (qNoIn && qNoIn !== qToday.no) {
    return { ok: false, error: 'question_changed', status: 409, question: await questionState(player, day, input.deviceHash), keep: true };
  }
  if (day !== kstDate()) {
    return { ok: false, error: 'question_changed', status: 409, question: await questionState(player, kstDate(), input.deviceHash), keep: true };
  }

  const deviceHash = input.deviceHash || hash('anon-device');
  if (input.idem) {
    const idem = KEYS.postIdem(hash('vote:' + String(input.idem).slice(0, 140)));
    const got = await store.setNX(idem, '1', 600);
    if (!got) {
      return { ok: true, already: true, counted: false, chip: chip, question: await questionState(player, day, deviceHash) };
    }
  }

  let won = false;
  try { won = await store.hsetnx(KEYS.qvoteMine(day, deviceHash), player, String(chip), 3 * 86400); } catch (e) { won = false; }
  if (!won) {
    return { ok: true, already: true, counted: false, chip: chip, question: await questionState(player, day, deviceHash) };
  }
  try { await store.hincrby(KEYS.qvote(day), player + ':' + chip, 1); } catch (e) { /* 카운터를 못 올려도 화면은 현재 값 */ }
  return { ok: true, already: false, counted: true, chip: chip, question: await questionState(player, day, deviceHash) };
}

/* ---------- 작성자 사후 철회 (v3.35.0) ----------
 * 글 등록 때 받은 editToken 으로만 자기 글을 바꿉니다(서버에는 해시만).
 *  · exclude  : 메시지북에서 빼기/다시 넣기(bookExclude) — 공개 목록은 그대로
 *  · delete   : 목록에서 삭제(status deleted · 숫자 −1) — 되돌릴 수 없음 */
async function authorUpdate(input) {
  const player = String(input.player || '');
  const id = String(input.id || '');
  const token = String(input.token || '');
  if (!isPlayer(player) || !id || !token) return { ok: false, error: 'request', status: 400 };
  const rec = await readRecord(player, id);
  if (!rec) return { ok: false, error: 'not_found', status: 404 };
  if (!rec.editHash || hash('edit:' + token) !== rec.editHash) return { ok: false, error: 'token', status: 403 };
  if (rec.status === 'deleted') return { ok: false, error: 'not_found', status: 404 };

  if (input.action === 'exclude') {
    rec.bookExclude = input.exclude === true || input.exclude === 'true';
    rec.bookExcludedAt = rec.bookExclude ? nowISO() : null;
    await store.hset(KEYS.rec(player), id, JSON.stringify(rec));
    return { ok: true, id: id, bookExclude: rec.bookExclude };
  }
  if (input.action === 'author-delete') {
    rec.status = 'deleted';
    rec.deletedBy = 'author';
    rec.deletedAt = nowISO();
    await store.hset(KEYS.rec(player), id, JSON.stringify(rec));
    await store.hincrby(KEYS.counts, player, -1);
    await store.hincrby(KEYS.today(kstDate(rec.ts)), player, -1, 3 * 86400);
    await bumpChip(rec, -1);
    await bumpSongCount(rec, -1);
    await bumpKindCounts(rec, -1);
    return { ok: true, id: id, status: 'deleted' };
  }
  return { ok: false, error: 'action', status: 400 };
}

/* 운영자 수동 제외/복구 (v2.8) — 신고와 무관하게 메시지북에서만 빼거나 다시 넣습니다. */
async function opExclude(id, exclude) {
  const key = String(id || '');
  if (!key) return { ok: false, error: 'id', status: 400 };
  for (let i = 0; i < PLAYERS.length; i++) {
    const rec = await readRecord(PLAYERS[i], key);
    if (!rec) continue;
    rec.opExclude = exclude === true || exclude === 'true';
    rec.opExcludedAt = rec.opExclude ? nowISO() : null;
    await store.hset(KEYS.rec(PLAYERS[i]), key, JSON.stringify(rec));
    return {
      ok: true, id: key, player: PLAYERS[i], opExclude: rec.opExclude,
      nick: rec.nick ? String(rec.nick).slice(0, 20) : '',
      text: String(rec.text || '').replace(/\s+/g, ' ').slice(0, 60)
    };
  }
  return { ok: false, error: 'not_found', status: 404 };
}

/* 요청 언어(10개국어) — 목록에 없는 값이면 빈 문자열 */
function wantLang(v) {
  const l = String(v || '').toLowerCase();
  return LANGS.indexOf(l) > -1 ? l : '';
}

/* 홈 MY PICK 아래 컴팩트 응원 배너 — 최신 공개 응원 1건 + 오늘 글 응원 수(1초 응원은 따로)
 * v3.36.0 — 요청 언어(lang|to)와 최신 응원 언어가 다르면 기존 번역 캐시·번역 함수를 재사용해
 *           latest.tr 로 미리 내려줍니다(앱이 첫 렌더부터 번역 줄을 그려 높이가 점프하지 않게).
 *           같은 언어·번역 실패면 tr 자체를 넣지 않습니다. */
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
        latest = { nick: rec.nick || null, text: rec.text, ts: rec.ts, lang: rec.lang || 'ko', kind: normKind(rec.kind) };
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
  /* v3.36.0 — 번역 줄: 앱 언어와 응원 언어가 다를 때만(같으면 줄 없음). 시간이 길어지면 줄을 포기합니다.
   * v3.67.10 — 본문에서 읽은 실제 언어를 언어쌍으로 넘깁니다(그래야 MyMemory 1차가 돕니다).
   * 1차 MyMemory(글에 적힌 언어쌍) → 2차 Google gtx(자동 감지) — 둘 다 기존 번역 캐시를 그대로 씁니다. */
  if (latest && latest.text) {
    const want = wantLang(input.lang || input.to);
    /* v3.52.0 — 번역 스마트 숨김: 작성자가 고른 언어(rec.lang)와 본문의 실제 언어가 다를 수 있어,
     *  본문에서 읽은 실제 언어가 보는 사람 언어와 같으면 번역을 아예 부르지 않습니다. */
    const actual = guessLang(latest.text) || latest.lang;
    if (want && want !== actual) {
      let txt = '';
      /* v3.67.10 — 본문에서 읽은 실제 언어(actual)를 번역기에 넘깁니다.
       *  예전에는 ''(자동)을 넘겨 MyMemory 경로를 건너뛰고 gtx 로 직행했고,
       *  gtx 가 이모지를 '돼지🐱' 로 바꿔 놓았습니다. */
      const from = actual || '';
      const tr = await translate(latest.text, want, from, 2200);
      if (tr && tr.ok && tr.text) txt = tr.text;
      if (!txt && latest.lang && latest.lang !== from) {
        const tr2 = await translate(latest.text, want, latest.lang, 1600);
        if (tr2 && tr2.ok && tr2.text) txt = tr2.text;
      }
      if (txt) latest.tr = txt;
    }
  }
  return {
    ok: true, player: player, today: today, latest: latest,
    /* v3.67.30 — 홈 배너는 ⚡ 1초 응원의 '내가 누른 버튼'(reactMine)을 그리지 않아
     *  기기별 읽기(reactMine)를 뺐습니다. 오늘 합계·버튼별 수(react)는 그대로 내려줍니다.
     *  question 은 배너의 ✓ 참여함 표시(q.mine)에 쓰이므로 기기 값을 그대로 유지합니다. */
    react: await reactState(player, ''),
    question: await questionState(player, undefined, input.deviceHash),
    anniv: anniv,
    bookOpen: { birthday: anniv.birthday.open, debut: anniv.debut.open }
  };
}

/* v3.67.30 — 공개 집계를 한 번에 읽기(readCountsRaw)와 계산(buildCounts)을 나눠,
 *  page() 처럼 같은 요청 안에서 이미 읽은 값이 있으면 다시 읽지 않고 그대로 만들 수 있게 했습니다.
 *  읽기·기본값 규칙은 기존 counts() 와 100% 같습니다. */
async function readCountsRaw() {
  let all = {};
  let todayRaw = {};
  try {
    const res = await Promise.all([store.hgetall(KEYS.counts), store.hgetall(KEYS.today(kstDate()))]);
    all = res[0] || {};
    todayRaw = res[1] || {};
  } catch (e) { all = {}; todayRaw = {}; }
  /* v3.41.0 — 🎵 노래 추천은 글 응원(total)과 함께 서버가 따로 셉니다(같은 곡 24시간 중복 제외 · 삭제·숨김 제외). */
  let songRaw = {};
  try { songRaw = (await store.hgetall(KEYS.songCounts)) || {}; } catch (e) { songRaw = {}; }
  /* v3.56.4 — 응원 종류(💬 오늘의 질문 · 💌 일반 응원 · 🎵 노래 전체)별 공개 글 수 */
  let kindRaw = {};
  try { kindRaw = (await store.hgetall(KEYS.kindCounts)) || {}; } catch (e) { kindRaw = {}; }
  /* ⚡ 1초 응원(오늘) — counts().react 와 page() 의 react 가 같은 값을 씁니다. */
  let rx = {};
  try { rx = (await store.hgetall(KEYS.react(kstDate()))) || {}; } catch (e) { rx = {}; }
  return { all: all, todayRaw: todayRaw, songRaw: songRaw, kindRaw: kindRaw, rx: rx };
}

function buildCounts(raw) {
  const src = raw || {};
  const all = src.all || {};
  const todayRaw = src.todayRaw || {};
  const songRaw = src.songRaw || {};
  const kindRaw = src.kindRaw || {};
  const rx = src.rx || {};
  const out = { players: {}, total: 0, today: 0, todayByPlayer: {}, song: 0, songByPlayer: {}, q: 0, qByPlayer: {}, plain: 0, plainByPlayer: {} };
  PLAYERS.forEach(function (p) {
    const n = Math.max(0, Number(all[p]) || 0);
    const t = Math.max(0, Number(todayRaw[p]) || 0);
    const s = Math.max(0, Number(songRaw[p]) || 0);
    const q = Math.max(0, Number(kindRaw[p + ':q']) || 0);
    const pl = Math.max(0, Number(kindRaw[p + ':p']) || 0);
    out.players[p] = n;
    out.todayByPlayer[p] = t;
    out.songByPlayer[p] = s;
    out.qByPlayer[p] = q;
    out.plainByPlayer[p] = pl;
    out.total += n;
    out.today += t;
    out.song += s;
    out.q += q;
    out.plain += pl;
  });
  /* v3.33.0 — ⚡ 1초 응원은 글 응원과 따로 셉니다(합산 금지). 선수 칩은 💬 글 수 그대로입니다. */
  out.react = { today: 0, byPlayer: {}, byKind: {} };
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
  /* 기념일 태그 열림 여부 — 앱이 🎂 / 🏆 칩을 숨기는 기준(서버 저장도 같은 규칙) */
  out.anniv = {};
  PLAYERS.forEach(function (p) { out.anniv[p] = annivAll(p); });
  out.question = questionOf();
  return out;
}

/* 선수 칩의 💬 숫자 · 상단 카운터 · 오늘 합계 (한 번에) */
async function counts() {
  return buildCounts(await readCountsRaw());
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
  const snapSec = String((doc.snapshot && doc.snapshot.section) || '');
  const sec = snapSec === 'firstimp' || snapSec === 'map' || snapSec === 'board' ? snapSec : 'cheer';
  return {
    id: doc.id,
    player: doc.player,
    playerName: PLAYER_NAME[doc.player] || doc.player,
    /* v3.51.3 — 어느 코너의 신고인지(일반 응원·노래 추천 / 03 첫인상 vs 현인상)
     * v3.52.0 — 04 맛집 지도(name·area·spot)도 함께 */
    section: sec,
    before: (doc.snapshot && doc.snapshot.before) || '',
    after: (doc.snapshot && doc.snapshot.after) || '',
    name: (doc.snapshot && doc.snapshot.name) || '',
    area: (doc.snapshot && doc.snapshot.area) || '',
    spot: (doc.snapshot && doc.snapshot.spot) || '',
    /* v3.67.0 — 📋 자유게시판 글은 제목·분류를 따로 보여 줍니다 */
    title: (doc.snapshot && doc.snapshot.title) || '',
    boardCat: (doc.snapshot && doc.snapshot.cat) || '',
    body: (doc.snapshot && doc.snapshot.body) || '',
    nick: doc.snapshot && doc.snapshot.nick ? doc.snapshot.nick : null,
    text: (doc.snapshot && doc.snapshot.text) || '',
    ts: (doc.snapshot && doc.snapshot.ts) || doc.firstAt || 0,
    lang: (doc.snapshot && doc.snapshot.lang) || 'ko',
    bookType: (doc.snapshot && doc.snapshot.bookType) || null,
    kind: doc.snapshot && doc.snapshot.kind === 'song' ? 'song'
      : (sec === 'firstimp' ? 'firstimp' : (sec === 'map' ? 'map' : (sec === 'board' ? 'board' : 'cheer'))),
    song: (doc.snapshot && doc.snapshot.song) || null,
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
  if (!id) return { ok: false, error: 'player', status: 400 };
  const reason = checkReason(input.reason, input.detail);
  if (!reason.ok) return { ok: false, error: reason.error, status: 400 };

  /* v3.51.3 — 같은 신고 팝업이 세 코너를 모두 받습니다(일반 응원·노래 추천 / 03 첫인상 vs 현인상).
   *  id 는 해시라 코너끼리 겹치지 않고, 어느 저장소에 있는지로 코너를 정합니다(앱은 player·id 만 보냅니다).
   *  v3.52.0 — 04 맛집 카드는 선수와 상관없어 player 가 비어 있어도 id 로 찾습니다. */
  let found = isPlayer(player) ? await readAnyRecord(player, id) : null;
  if (!found) {
    const card = await mapRead(id);
    if (card) found = card;
    else return { ok: false, error: isPlayer(player) ? 'not_found' : 'player', status: isPlayer(player) ? 404 : 400 };
  }
  const rec = found.rec;
  const section = found.section;
  if (rec.status === 'deleted') return { ok: false, error: 'not_found', status: 404 };

  const dev = input.deviceHash || hash('anon-device');
  const ip = input.ipHash || hash('anon-ip');
  const marks = [hash('d:' + dev), hash('i:' + ip)];

  let doc = await readReportDoc(id);
  if (!doc) {
    doc = {
      id: id,
      player: player,
      snapshot: section === 'firstimp'
        ? {
          section: 'firstimp',
          nick: rec.nick || '',
          before: rec.before || '',
          after: rec.after || '',
          text: (rec.before || '') + ' → ' + (rec.after || ''),
          ts: rec.ts,
          lang: rec.lang,
          kind: 'firstimp'
        }
        : (section === 'map'
          ? {
            section: 'map',
            nick: rec.nick || '',
            name: rec.name || '',
            area: rec.area || '',
            spot: rec.spot || '',
            text: (rec.name || '') + ' · ' + (rec.note || ''),
            ts: rec.ts,
            lang: rec.lang || 'ko',
            kind: 'map'
          }
          : {
            nick: rec.nick || '',
            text: rec.text,
            ts: rec.ts,
            lang: rec.lang,
            bookType: rec.bookConsent ? rec.bookType : null,
            bookConsent: !!rec.bookConsent,
            /* v3.41.0 — 신고 검토함도 종류·곡을 그대로 보여 줍니다 */
            kind: normKind(rec.kind),
            song: rec.song || null
          }),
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
   *  v3.33.0 — '오늘 N개'(홈 배너·상단)도 공개 글 기준이라 그날 버킷에서 함께 뺍니다.
   *  v3.51.3 — 03 첫인상은 다른 저장소라 상태·공개 편수만 함께 바꿉니다. */
  if (doc.count >= REPORT_HIDE_AT && rec.status === 'active') {
    rec.status = 'hidden';
    rec.hiddenAt = nowISO();
    if (section === 'firstimp') {
      rec.hiddenBy = 'report';
      await store.hset(KEYS.fiH(player), id, JSON.stringify(rec));
      try { await store.hincrby('dk:cheer:fic', player, -1); } catch (e) { /* 집계를 못 바꿔도 글 상태는 그대로 */ }
    } else if (section === 'map') {
      rec.hiddenBy = 'report';
      await store.hset(KEYS.mapH, id, JSON.stringify(rec));
      await bumpMapCount(rec.area, -1);
    } else {
      await store.hset(KEYS.rec(player), id, JSON.stringify(rec));
      await store.hincrby(KEYS.counts, player, -1);
      await store.hincrby(KEYS.today(kstDate(rec.ts)), player, -1, 3 * 86400);
      await bumpChip(rec, -1);
      await bumpSongCount(rec, -1);
      await bumpKindCounts(rec, -1);
    }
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

  /* v3.67.0 — 📋 팬 자유게시판 신고는 board 저장소가 직접 처리합니다(코너가 다름). */
  if (String((doc.snapshot && doc.snapshot.section) || '') === 'board') {
    const board = require('./board');
    const out = await board.adminResolve(doc.id, action);
    if (!out.ok) return out;
    doc.status = action === 'delete' ? 'deleted' : 'restored';
    doc.resolvedAt = nowISO();
    await store.hset(KEYS.reports, doc.id, JSON.stringify(doc));
    return {
      ok: true, action: action, id: doc.id, status: doc.status, section: 'board',
      player: '', nick: out.nick || '', text: out.text || ''
    };
  }

  const player = doc.player;
  const found = await readAnyRecord(player, doc.id);
  const rec = found ? found.rec : null;
  const section = found ? found.section : ((doc.snapshot && doc.snapshot.section) || 'cheer');
  const firstImp = section === 'firstimp';
  const mapCard = section === 'map';
  /* 관리자 활동 로그용 — 닉네임·본문 앞부분(기기·IP 없음) */
  const meta = {
    player: player,
    nick: rec && rec.nick ? String(rec.nick).slice(0, 20) : '',
    text: rec ? String(mapCard ? ((rec.name || '') + ' · ' + (rec.note || ''))
      : firstImp ? ((rec.before || '') + ' → ' + (rec.after || '')) : rec.text || '').replace(/\s+/g, ' ').slice(0, 60) : '',
    section: section
  };

  if (action === 'restore') {
    if (rec) {
      if (rec.status === 'hidden') {
        rec.status = 'active';
        rec.restoredAt = nowISO();
        if (firstImp) {
          delete rec.hiddenBy;
          delete rec.hiddenAt;
          await store.hset(KEYS.fiH(player), rec.id, JSON.stringify(rec));
          try { await store.hincrby('dk:cheer:fic', player, 1); } catch (e) { /* 집계를 못 바꿔도 글 상태는 그대로 */ }
        } else if (mapCard) {
          delete rec.hiddenBy;
          delete rec.hiddenAt;
          await store.hset(KEYS.mapH, rec.id, JSON.stringify(rec));
          await bumpMapCount(rec.area, 1);
        } else {
          await store.hset(KEYS.rec(player), rec.id, JSON.stringify(rec));
          await store.hincrby(KEYS.counts, player, 1);
          await store.hincrby(KEYS.today(kstDate(rec.ts)), player, 1, 3 * 86400);
          await bumpChip(rec, 1);
          await bumpSongCount(rec, 1);
        }
      }
      /* 신고 기록은 남기되(허위·중복 확인용) 처리 완료로 표시하고 대기 집계에서 뺍니다. */
      doc.status = 'restored';
      doc.resolvedAt = nowISO();
      await store.hset(KEYS.reports, doc.id, JSON.stringify(doc));
      return { ok: true, action: 'restore', id: doc.id, status: 'restored', section: section, player: meta.player, nick: meta.nick, text: meta.text };
    }
    doc.status = 'restored';
    doc.resolvedAt = nowISO();
    await store.hset(KEYS.reports, doc.id, JSON.stringify(doc));
    return { ok: true, action: 'restore', id: doc.id, status: 'restored', note: 'cheer_missing', section: section, player: meta.player, nick: meta.nick, text: meta.text };
  }

  if (action === 'delete') {
    if (rec) {
      if (firstImp) {
        /* 03 첫인상은 글·순서·공개 편수를 함께 지웁니다(응원의 counts·오늘 버킷과 다른 저장소). */
        if (rec.status === 'active') {
          try { await store.hincrby('dk:cheer:fic', player, -1); } catch (e) { /* 위와 같음 */ }
        }
        await store.hdel(KEYS.fiH(player), rec.id);
        await store.zrem(KEYS.fi(player), rec.id);
      } else if (mapCard) {
        /* 04 맛집 카드 — 공개 수는 active 일 때만 −1 */
        if (rec.status === 'active') await bumpMapCount(rec.area, -1);
        await store.hdel(KEYS.mapH, rec.id);
        await store.zrem(KEYS.map, rec.id);
      } else {
        if (rec.status === 'active') {
          await store.hincrby(KEYS.counts, player, -1);
          await store.hincrby(KEYS.today(kstDate(rec.ts)), player, -1, 3 * 86400);
          await bumpChip(rec, -1);
          await bumpSongCount(rec, -1);
          await bumpKindCounts(rec, -1);
        }
        await store.hdel(KEYS.rec(player), rec.id);
        await store.zrem(KEYS.fresh(player), rec.id);
        await store.zrem(KEYS.hot(player), rec.id);
      }
    }
    doc.status = 'deleted';
    doc.resolvedAt = nowISO();
    await store.hset(KEYS.reports, doc.id, JSON.stringify(doc));
    return { ok: true, action: 'delete', id: doc.id, status: 'deleted', section: section, player: meta.player, nick: meta.nick, text: meta.text };
  }

  return { ok: false, error: 'action', status: 400 };
}

/* 메시지북 내보내기 (v3.35.0 — 동의 체크 → 안내 + 사후 철회)
 *  ?admin=book&player=all|doran…&type=all|general|birthday|debut[&all=1]
 *   all=1 : 공개·숨김·삭제를 모두 주고(관리자 화면이 6조건 필터·배지를 그림) 한 번의 스냅샷으로 씁니다.
 *   기본 : 서버가 같은 6조건(bookEligible)으로 걸러낸 목록만 — 옛 화면 호환.
 *  같은 스냅샷(snapshotAt)을 합계·목록·CSV·PNG 가 함께 써서 숫자와 내보내기가 어긋나지 않습니다. */
async function bookList(input) {
  const only = String(input.player || 'all');
  const type = String(input.type || 'all');
  const all = input.all === true || input.all === '1' || input.all === 'true';
  const players = isPlayer(only) ? [only] : PLAYERS.slice();
  const out = [];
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
      if (!rec || rec.status === 'deleted' && rec.deletedBy === 'admin') return;
      if (type !== 'all' && rec.bookType !== type && !(rec.bookType == null && type === 'general')) return;
      const eligible = bookEligible(rec);
      out.push({
        id: rec.id,
        player: p,
        playerName: PLAYER_NAME[p] || p,
        nick: rec.nick || null,
        text: rec.text,
        ts: rec.ts,
        lang: rec.lang || 'ko',
        /* v3.41.0 — 메시지북 내보내기: 종류 · 곡(가수·곡명·이유) · 원문 · 중복 그룹 키 */
        kind: normKind(rec.kind),
        song: rec.song || null,
        songKey: rec.songKey || '',
        dupSong: rec.dupSong === true,
        bookType: rec.bookType || null,
        consentAt: rec.consentAt || null,
        dev: rec.dev || null,
        q: rec.q || null,
        status: rec.status,
        noticeVersion: rec.noticeVersion || 'pre-v3.35',
        bookExclude: rec.bookExclude === true,
        opExclude: rec.opExclude === true,
        reportHidden: rec.status === 'hidden',
        deleted: rec.status === 'deleted',
        eligible: eligible
      });
    });
  }
  out.sort(function (a, b) { return b.ts - a.ts; });
  const eligibleItems = out.filter(function (x) { return x.eligible; });
  const why = { preprint: 0, author: 0, op: 0, report: 0, deleted: 0 };
  out.forEach(function (x) {
    if (x.eligible) return;
    if (x.deleted) why.deleted++;
    else if (x.reportHidden) why.report++;
    else if (x.opExclude) why.op++;
    else if (x.bookExclude) why.author++;
    else why.preprint++;
  });
  /* v3.48.0 — 같은 스냅샷에 01 입덕 계기 · 02 이번 주 팬 앙케이트도 함께 실어 관리자 통합 내보내기가
   *  표지·세 코너를 한 번에 그릴 수 있게 합니다(입덕 계기는 선수 필터와 별개 · storyPlayer 로만 좁힘). */
  const stories = await storyAdminList({ player: input.storyPlayer, status: 'all' });
  const storyCounts = await storyCounterAll();
  const poll = await bpollAdmin({ ms: input.ms });
  /* v3.51.3 — 03 첫인상 vs 현인상도 같은 스냅샷에 실어 통합 내보내기(표지 목차·PNG·CSV)가
   *  입덕 계기와 같은 방식으로 그릴 수 있게 합니다(fiPlayer 로만 좁힘 · 기본 전체). */
  const fi = await firstImpAdminList({ player: input.fiPlayer, status: 'all' });
  return {
    ok: true, player: only, type: type, all: all,
    snapshotAt: nowISO(), noticeVersion: NOTICE_VERSION,
    total: eligibleItems.length, items: all ? out : eligibleItems,
    summary: { all: out.length, eligible: eligibleItems.length, excluded: why },
    stories: stories.items, storyCounts: storyCounts,
    storyTotal: storyCounts.all, storyScanner: stories.counts,
    poll: poll,
    firstImp: fi.items, firstImpCounts: fi.counts, firstImpTotal: fi.total
  };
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
        bookType: rec.bookConsent ? rec.bookType : null, dev: rec.dev || null,
        kind: normKind(rec.kind), song: rec.song || null, songKey: rec.songKey || '', dupSong: rec.dupSong === true,
        noticeVersion: rec.noticeVersion || 'pre-v3.35',
        bookExclude: rec.bookExclude === true, opExclude: rec.opExclude === true,
        status: rec.status
      });
    });
  }

  const days = [];
  for (let day = from; day <= to; day = shiftDate(day, 1)) {
    const q = questionOf(day);
    let snaps = {};
    let qh = {};
    let qv = {};
    let rx = {};
    try { snaps = await store.hgetall(KEYS.qsnap(day)); } catch (e) { snaps = {}; }
    try { qh = await store.hgetall(KEYS.qday(day)); } catch (e) { qh = {}; }
    try { qv = await store.hgetall(KEYS.qvote(day)); } catch (e) { qv = {}; }
    try { rx = await store.hgetall(KEYS.react(day)); } catch (e) { rx = {}; }

    const row = {
      date: day,
      q: {
        no: q.no, key: q.key, tag: q.tag, total: q.total,
        ko: questions.koOf(q.no, isPlayer(only) ? PLAYER_NAME[only] : '선수들', day),
        hints: questions.hintsOf(q.no).map(function (h) { return { label: h.label }; })
      },
      players: {},
      totals: { chips: [0, 0, 0, 0], sum: 0, react: 0, written: 0, consent: 0, songs: 0 }
    };

    const list = byDate[day] || [];
    players.forEach(function (p) {
      let snap = null;
      try { snap = snaps[p] ? JSON.parse(snaps[p]) : null; } catch (e) { snap = null; }
      const chips = [0, 0, 0, 0];
      const voteChips = [0, 0, 0, 0];
      for (let c = 1; c <= 4; c++) {
        chips[c - 1] = Math.max(0, Number(qh[p + ':' + c]) || 0);
        voteChips[c - 1] = Math.max(0, Number(qv[p + ':' + c]) || 0);
      }
      let react = 0;
      REACT_KINDS.forEach(function (k) { react += Math.max(0, Number(rx[p + ':' + k]) || 0); });
      const cheers = list.filter(function (x) { return x.player === p; })
        .sort(function (a, b) { return b.ts - a.ts; });
      const consent = cheers.filter(function (x) { return bookEligible(x); }).length;
      row.players[p] = {
        chips: chips, sum: chips.reduce(function (a, b) { return a + b; }, 0),
        voteChips: voteChips, voteSum: voteChips.reduce(function (a, b) { return a + b; }, 0),
        react: react, written: cheers.length, consent: consent,
        songs: cheers.filter(function (x) { return x.kind === 'song' && x.dupSong !== true; }).length,
        qKo: snap && snap.ko ? snap.ko : questions.koOf(q.no, PLAYER_NAME[p] || p, day),
        cheers: cheers
      };
      for (let c = 0; c < 4; c++) row.totals.chips[c] += chips[c];
      row.totals.sum += row.players[p].sum;
      row.totals.react += react;
      row.totals.written += cheers.length;
      row.totals.songs += row.players[p].songs;
      row.totals.consent += consent;
    });
    days.push(row);
  }

  return { ok: true, from: from, to: to, player: only, days: days };
}

/* 관리자 v2.9 — 질문 50개 반응 지도.
 * 하루 한 질문씩 돌아가므로 최근 N일(기본 60일)의 칸(qh)·1초 응원(rx)만 읽어
 * 질문 번호별로 합칩니다. 글 목록은 읽지 않습니다(가볍게). */
async function qmap(input) {
  const span = Math.max(1, Math.min(90, Number(input && input.days) || 60));
  const to = kstDate();
  const from = shiftDate(to, -(span - 1));
  const agg = {};
  for (let n = 1; n <= 50; n++) agg[n] = { no: n, answer: 0, react: 0, days: 0 };
  for (let day = from; day <= to; day = shiftDate(day, 1)) {
    const q = questionOf(day);
    const row = agg[q.no] || (agg[q.no] = { no: q.no, answer: 0, react: 0, days: 0 });
    let qh = {}, rx = {};
    try { qh = await store.hgetall(KEYS.qday(day)); } catch (e) { qh = {}; }
    try { rx = await store.hgetall(KEYS.react(day)); } catch (e) { rx = {}; }
    let answer = 0, react = 0;
    Object.keys(qh).forEach(function (f) { answer += Math.max(0, Number(qh[f]) || 0); });
    Object.keys(rx).forEach(function (f) { react += Math.max(0, Number(rx[f]) || 0); });
    row.answer += answer;
    row.react += react;
    if (answer + react > 0) row.days++;
  }
  const items = [];
  for (let n = 1; n <= 50; n++) {
    const q = questions.entryOf ? questions.entryOf(n) : null;
    const row = agg[n] || { no: n, answer: 0, react: 0, days: 0 };
    items.push({
      no: n, tag: q ? q.tag : '', ko: q ? q.ko : '',
      answer: row.answer, react: row.react, sum: row.answer + row.react, days: row.days
    });
  }
  return { ok: true, from: from, to: to, days: span, items: items };
}

/* 관리자 v2.11 — 인기 추천곡 TOP.
 * 최근 N일(기본 30일) 공개된 🎵 노래 추천을 같은 곡(normSongKey)으로 묶어 셉니다.
 *  · 같은 곡 24시간 중복(dupSong)은 세지 않습니다 — 도배로 1위가 되지 않게
 *  · 가수·곡명은 가장 최근 글의 원문 그대로(번역하지 않음) */
async function songTop(input) {
  const span = Math.max(1, Math.min(90, Number(input && input.days) || 30));
  const to = Date.now();
  const from = to - span * 86400000;
  const groups = {};
  for (let i = 0; i < PLAYERS.length; i++) {
    const p = PLAYERS[i];
    const rows = await store.zrevrange(KEYS.fresh(p), 0, 999);
    const ids = rows.map(function (r) { return r.member; });
    if (!ids.length) continue;
    const raws = await store.hmget(KEYS.rec(p), ids);
    raws.forEach(function (raw) {
      if (!raw) return;
      let rec = null;
      try { rec = JSON.parse(raw); } catch (e) { return; }
      if (!rec || rec.status !== 'active' || normKind(rec.kind) !== 'song') return;
      if (Number(rec.ts) < from) return;
      const sg = songOf(rec);
      const key = rec.songKey || normSongKey(sg && sg.artist, sg && sg.title) || ('t:' + hash(lowSongText(rec.text)));
      const g = groups[key] || (groups[key] = {
        key: key,
        artist: sg ? String(sg.artist || '') : '',
        title: sg ? String(sg.title || '') : String(rec.text || '').slice(0, 40),
        count: 0, dup: 0, players: {}, lastTs: 0
      });
      if (rec.dupSong === true) g.dup++;
      else {
        /* 가수·곡명은 세는 첫 글(대표 표기)의 원문을 그대로 — 뒤에 소문자로 다시 쓴 글이 와도 흔들리지 않게 */
        if (g.count === 0 && sg) { g.artist = String(sg.artist || ''); g.title = String(sg.title || ''); }
        g.count++;
        g.players[p] = (g.players[p] || 0) + 1;
      }
      if (Number(rec.ts) > g.lastTs) g.lastTs = Number(rec.ts);
    });
  }
  const items = Object.keys(groups).map(function (k) { return groups[k]; })
    .sort(function (a, b) { return b.count - a.count || b.lastTs - a.lastTs; })
    .map(function (g, i) {
      return {
        rank: i + 1, key: g.key, artist: g.artist, title: g.title,
        count: g.count, dup: g.dup,
        players: PLAYERS.filter(function (p) { return g.players[p]; }),
        byPlayer: g.players, lastTs: g.lastTs
      };
    });
  return { ok: true, days: span, from: kstDate(from), to: kstDate(to), items: items };
}

function lowSongText(t) {
  try { return String(t || '').normalize('NFKC').toLowerCase().replace(/\s+/g, ''); } catch (e) { return String(t || '').toLowerCase().replace(/\s+/g, ''); }
}

/* ---------- 번역 ---------- */

function trHash(text, to) {
  /* v3.64.2 — 번역 규칙이 바뀌면 캐시도 새로 (예전 오역이 그대로 남지 않게 접두어를 붙입니다)
   *  v3.67.47 — 이번 판: 'Fighting Doran' → '도란과 싸우기' 직역·e스포츠 용어('入圍賽'→인비테이셔널)
   *  교정 + 용어집 확장 → 예전 24시간 캐시(오역 포함)를 통째로 건너뜁니다. */
  return crypto.createHash('sha256').update('v36747b|' + String(to) + '|' + String(text)).digest('hex').slice(0, 24);
}

/* ---------- v3.60.0 번역 용어집 · 후처리 ----------------------------------
 *  ① 5인 이름과 로스터 약칭은 기계번역에 맡기지 않습니다.
 *     '도카쇼스딜' 이 Kiin·Canyon·Kellin·Deft 같은 다른 선수로 바뀌던 문제(뮤즈 리포트 A-1 4번).
 *  ② 도란은 남성 선수인데 영어 she/prettiest, 스페인어 bonita/abrumada, 중국어 漂亮,
 *     베트남어 xinh nhất, 인도네시아어 cantik 으로 여성형이 나오던 문제(A-1 5번).
 *  ③ 번역기가 같은 언어쌍에 돌려주는 'PLEASE SELECT TWO DISTINCT LANGUAGES' 오류문이
 *     화면에 그대로 노출되던 문제(A-2 English).
 *  · 사람이 쓴 글은 지우거나 요약하지 않고, 위 세 가지만 정확히 바로잡습니다.
 */
const GLOSSARY = [
  [/도카쇼스딜/g, 'DOKASYOSDEAL'],
  [/딮기\s*시그널/g, 'DK SIGNAL'],
  [/딮기/g, 'DK'],
  [/디플러스\s*기아/g, 'Dplus KIA'],
  /* v3.64.2 — 쇼메이커의 팬 별명 'Sumika'(베트남어권 표기)가 기계번역에서 '스미카'라는
   *  다른 사람 이름처럼 한글 음차되던 문제. 번역기에 넣기 전에 선수 이름으로 바꿔 둡니다. */
  [/Sumika/gi, 'ShowMaker'],
  [/도란/g, 'Doran'], [/카나비/g, 'Kanavi'], [/쇼메이커/g, 'ShowMaker'],
  [/스매쉬/g, 'Smash'], [/스매시/g, 'Smash'], [/딜라이트/g, 'Delight'],
  /* v3.67.47 — e스포츠·한국 팬덤 용어집.
   *  · 'Fighting' 은 영어 '싸우다'가 아니라 한국식 응원 구호(화이팅)입니다.
   *    MyMemory·Google 모두 'Fighting Doran' 을 '도란과 싸우기 / 도란과의 싸움' 으로 직역하던 문제.
   *    번역기에는 한국식 표기 'Hwaiting' 으로 넘기고, 한국어 결과는 postFix 에서 '도란 화이팅' 으로 맞춥니다. */
  [/\bfightin'?g*(?![a-z])/gi, 'Hwaiting'],
  [/ファイティン/g, 'Hwaiting'], [/ファイト/g, 'Hwaiting'],
  [/ドーラン|ドラン/g, 'Doran'], [/ショーメーカー|ショウメーカー/g, 'ShowMaker'],
  [/カナビ/g, 'Kanavi'], [/スマッシュ/g, 'Smash'], [/ディライト/g, 'Delight'],
  [/入圍賽|入围赛/g, 'Play-In'], [/世界賽|世界赛/g, 'Worlds'], [/季後賽|季后赛/g, 'Playoffs'],
  [/多蘭|多兰/g, 'Doran'],
  /* 한국 팬덤 말('란며들다' = 도란에게 입덕하다 · '월즈' · '플레이인' · '직관')은 풀어 쓴 말로 바꿔
   *  어느 언어로 번역해도 뜻이 통하게 합니다. */
  [/란며들었/g, 'Doran에게 빠졌'], [/란며들다/g, 'Doran에게 빠지다'], [/란며들/g, 'Doran에게 빠지'],
  [/롤드컵|월즈/g, 'Worlds'], [/플레이인/g, 'Play-In'], [/직관/g, '현장 관람']
];
const PLAYER_WORDS = /(도란|카나비|쇼메이커|스매쉬|스매시|딜라이트|Doran|Kanavi|ShowMaker|Smash|Delight|DOKASYOSDEAL)/i;
const FEMININE = {
  en: [[/\bprettiest\b/gi, 'most handsome'], [/\bpretty\b/gi, 'handsome'], [/\bbeautiful\b/gi, 'handsome'],
       [/\bgorgeous\b/gi, 'handsome'], [/\bshe\b/g, 'he'], [/\bher\b/g, 'his'], [/\bhers\b/g, 'his']],
  es: [[/\bbonita\b/gi, 'guapo'], [/\bhermosa\b/gi, 'guapo'], [/\bpreciosa\b/gi, 'guapo'],
       [/\babrumada\b/gi, 'abrumado'], [/\borgullosa\b/gi, 'orgulloso'], [/\bcansada\b/gi, 'cansado'],
       [/\bemocionada\b/gi, 'emocionado'], [/\bella\b/gi, 'él']],
  pt: [[/\bbonita\b/gi, 'bonito'], [/\blinda\b/gi, 'bonito'], [/\bela\b/gi, 'ele'],
       [/\borgulhosa\b/gi, 'orgulhoso'], [/\bcansada\b/gi, 'cansado'], [/\bemocionada\b/gi, 'emocionado']],
  vi: [[/xinh nhất/gi, 'đẹp trai nhất'], [/xinh gái/gi, 'đẹp trai'], [/cô ấy/gi, 'cậu ấy']],
  zh: [[/漂亮/gi, '帅气'], [/美女/gi, '帅哥']],
  tw: [[/漂亮/gi, '帥氣'], [/美女/gi, '帥哥']],
  id: [[/cantik/gi, 'tampan'], [/dia tertawa/gi, 'dia tertawa']],
  ja: [[/美しい/gi, 'かっこいい'], [/可愛い/gi, 'かっこいい']]
};
/* 번역기 오류문 — 화면에 절대 내보내지 않습니다. */
const TR_ERROR = /PLEASE SELECT TWO DISTINCT LANGUAGES|MYMEMORY WARNING|QUERY LENGTH LIMIT/i;
const HANGUL_CHK = /[\uac00-\ud7a3]/;

function glossary(text) {
  let out = String(text || '');
  GLOSSARY.forEach(function (pair) { out = out.replace(pair[0], pair[1]); });
  return out;
}
/* v3.67.47 — 응원 구호가 든 원문인지(직역 교정은 응원 구호가 있을 때만) · 한국어 결과의 선수·팀 표기 */
const CHEER_SRC = /fightin'?g*|hwaiting|ファイティン|ファイト|加油|cố\s*lên|ánimo|semangat/i;
const KO_NAMES = [
  [/\bDplus\s*KIA\b/gi, '디플러스 기아'],
  [/\bDoran\b/gi, '도란'],
  [/\bKanavi\b/gi, '카나비'],
  [/\bShow\s?Maker\b/gi, '쇼메이커'],
  [/\bSmash\b/gi, '스매쉬'],
  [/\bDelight\b/gi, '딜라이트']
];
const KO_PLAYER = '도란|카나비|쇼메이커|스매쉬|딜라이트|디플러스\\s*기아|DK';
const KO_NAME_CHEER = new RegExp('(' + KO_PLAYER + ')\\s*(?:님|선수)?\\s*[!~,.，！。]*\\s*화이팅', 'g');
const KO_CHEER_NAME = new RegExp('화이팅\\s*[,，!~]*\\s*(' + KO_PLAYER + ')(?![가-힣])', 'g');
const KO_FIGHT_MIS = /([가-힣A-Za-z0-9]+)(?:과|와)\s*(?:의\s*)?(?:싸우기|싸움|싸우다|싸워|싸우는|대결하기|대결|전투)(?:하기)?/g;
const KO_NAME_FIGHT = new RegExp('(' + KO_PLAYER + ')(?:이|가|의|은|는)?\\s*(?:싸우는|싸우기|싸움|싸울|대결하는|대결하기|전투)', 'g');
function postFix(out, to, src) {
  let t = String(out || '');
  /* 딮기 → DPG 같은 축약 오역(베트남어) */
  t = t.replace(/\bDPG\b/g, 'DK');
  /* v3.64.2 — 'Sumika' 를 번역기가 다른 이름(스미카·Sumika 등)으로 남겼을 때 선수 이름으로 되돌립니다.
   *  한국어는 쇼메이커, 그 밖의 언어는 ShowMaker(선수 로마자 이름)로 통일합니다. */
  t = t.replace(/스미카/g, '쇼메이커').replace(/\bSumika\b/gi, to === 'ko' ? '쇼메이커' : 'ShowMaker');
  if (to === 'ko') {
    /* v3.67.47 — 5인·팀 이름은 한국어 표기로 되돌립니다.
     *  (번역기가 'Delight' 를 로마자 그대로 두거나 DK 를 '도겸' 같은 다른 이름으로 옮기던 문제) */
    KO_NAMES.forEach(function (pair) { t = t.replace(pair[0], pair[1]); });
    t = t.replace(/도겸/g, 'DK');
    /* v3.67.47 — 번역기가 음차한 '스매시'를 공식 표기 '스매쉬'로 (예: 'Smassshhhiiieee!' → '스매시!' → '스매쉬!') */
    t = t.replace(/스매시/g, '스매쉬');
    if (CHEER_SRC.test(String(src || ''))) {
      /* 응원 구호('Fighting'·'加油'·'ファイティン'·'Hwaiting')가 든 글:
       *  ① '파이팅' → '화이팅'
       *  ② '도란과 싸우기 / 도란과의 싸움 / 쇼메이커와 대결하기' 같은 직역 → '도란 화이팅'
       *  ③ '도란 님, 화이팅!' · '화이팅 도란!' → '도란 화이팅!' */
      t = t.replace(/파이팅/g, '화이팅').replace(/홧팅/g, '화이팅');
      t = t.replace(KO_FIGHT_MIS, '$1 화이팅');
      t = t.replace(KO_NAME_FIGHT, '$1 화이팅');
      t = t.replace(KO_NAME_CHEER, '$1 화이팅');
      t = t.replace(KO_CHEER_NAME, '$1 화이팅');
    }
    /* 繁中·簡中 '線下'(오프라인 현장) → 한국 팬덤 말 '현장' */
    if (/線下|线下/.test(String(src || ''))) t = t.replace(/오프라인/g, '현장');
  }
  /* 5인 이름이 나온 글에서만 성별 표현을 바로잡습니다(다른 사람을 가리키는 글은 건드리지 않음) */
  if (PLAYER_WORDS.test(src) && FEMININE[to]) {
    FEMININE[to].forEach(function (pair) { t = t.replace(pair[0], pair[1]); });
  }
  return t.trim();
}
/* ---------- v3.67.10 이모지 보호 -----------------------------------------
 *  Google gtx 는 본문에 있는 이모지를 단어나 다른 이모지로 바꿔 버립니다.
 *  실제 사례(2026-12-15, 도란 FAN CHEER): 'Doran phải thật hạnh phúc 🍀🍀🍀'
 *    → '도란이는 정말 행복하겠지 돼지🐱'  (🍀 세 개가 '돼지🐱' 로 바뀜)
 *  · 번역기에 보내기 전에 이모지 덩어리를 [[E0]] 같은 토큰으로 바꿔 두고,
 *    번역이 끝나면 원래 이모지를 글자 그대로 되돌립니다(MyMemory·gtx 둘 다 토큰을 보존합니다).
 *  · 그래도 원문에 없던 이모지가 결과에 섞여 들어오면 그 번역은 쓰지 않습니다(usable).
 *  · 예전에 잘못 번역된 채로 캐시에 남은 값도 캐시를 읽을 때 같은 검사를 거쳐 걸러냅니다. */
const EMOJI_RUN_SRC = '[\\p{Extended_Pictographic}\\p{Emoji_Modifier}\\p{Regional_Indicator}\\u200d\\ufe0f\\u20e3]+';
function emojiRun() { return new RegExp(EMOJI_RUN_SRC, 'gu'); }
function emojiProtect(text) {
  const list = [];
  const send = String(text || '').replace(emojiRun(), function (m) {
    list.push(m);
    return '[[E' + (list.length - 1) + ']]';
  });
  return {
    list: list,
    send: send,
    restore: function (out) {
      return String(out || '').replace(/\[\[\s*E\s*(\d+)\s*\]\]/g, function (m, n) {
        const v = list[Number(n)];
        return v == null ? '' : v;
      });
    }
  };
}
/* 이모지의 '기본 글자' 만 모읍니다 — 피부색·결합문자(FE0F·200D) 차이는 같은 이모지로 봅니다. */
function emojiBase(text) {
  const set = {};
  const runs = String(text || '').match(emojiRun()) || [];
  runs.forEach(function (run) {
    const clean = run.replace(/[\ufe0f\u200d\u{1F3FB}-\u{1F3FF}]/gu, '');
    Array.from(clean).forEach(function (ch) { set[ch] = 1; });
  });
  return set;
}
/* 번역 결과에 원문에 없던 이모지가 새로 생겼는지 */
function emojiClean(out, src) {
  const got = emojiBase(out);
  const keys = Object.keys(got);
  if (!keys.length) return true;
  const had = emojiBase(src);
  for (let i = 0; i < keys.length; i++) { if (!had[keys[i]]) return false; }
  return true;
}

/* 번역 결과가 쓸 만한지 — 오류문·한국어 잔류(일본어·중국어)·이모지 오역 확인 */
/* v3.67.11 — 받는 언어의 문자 확인: 번역기가 엉뚱한 언어로 돌려준 결과를 막습니다(예: 번체 요청에 Twi). */
const SCRIPT_CHK = { ko: /[\uac00-\ud7a3]/, zh: /[\u4e00-\u9fff]/, tw: /[\u4e00-\u9fff]/ };
function usable(out, to, src) {
  const t = String(out || '').trim();
  if (!t) return false;
  if (TR_ERROR.test(t)) return false;
  /* v3.67.10 — 이모지 토큰이 되돌아오지 않고 화면에 남는 경우 */
  if (/\[\[\s*E\s*\d+\s*\]\]/.test(t)) return false;
  /* v3.67.10 — 원문에 없던 이모지(예: 🍀 → 🐱)가 섞인 결과는 버립니다. */
  if (!emojiClean(t, src)) return false;
  /* v3.67.11 — 한국어·중국어(간체·번체) 결과에 그 문자가 하나도 없으면 다른 언어로 번역된 것으로 봅니다.
   *  글자가 2자 미만이면(이모지·숫자만 등) 건드리지 않습니다. */
  const need = SCRIPT_CHK[to];
  if (need && !need.test(t) && t.replace(/[^\p{L}]/gu, '').length >= 2) return false;
  if ((to === 'ja' || to === 'zh' || to === 'tw') && HANGUL_CHK.test(t) && !HANGUL_CHK.test(src)) return false;
  return true;
}

/* 무료 번역 — MyMemory(1차) → Google gtx(2차). 둘 다 실패하면 null (앱은 원문만 보여 줍니다). */
const MYMEMORY_LANG = { ko: 'ko', en: 'en', ja: 'ja', zh: 'zh-CN', tw: 'zh-TW', vi: 'vi', es: 'es', pt: 'pt', th: 'th', id: 'id' };
/* v3.67.11 — 기계번역 엔진에 언어 코드를 그대로 넘기면 안 됩니다.
 *  gtx 에 'tw' 를 넘겼더니 Google 이 트위(Twi·가나 언어)로 읽어 번체 중국어 팬에게
 *  'Ɛbɛyɛ sɛ Doran ani gye paa' 처럼 다른 언어 문장이 나갔습니다(2026-12-15 확인).
 *  번체는 zh-TW, 간체는 zh-CN 으로 보냅니다(MyMemory·gtx 공통). */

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

/* ---------- v3.64.0 사람이 다듬은 번역 ----------
 *  · 관리자 앱의 [✏️ 번역 다듬기] 가 덮어쓴 번역은 기계번역 24시간 캐시보다 먼저 쓰고,
 *    400일 동안 보존해 하루가 지나도 다시 기계번역으로 돌아가지 않습니다.
 *  · TR_FIX 는 배포본에 함께 들어가는 고정 교정입니다(예: 중국어 팬덤 말투).
 *    관리자 덮어쓰기(Redis)가 있으면 그 값이 우선입니다. */
const TR_FIX = [
  { src: '呆呆的很安静', to: 'ko', out: '순둥순둥하고 조용해요' },
  /* v3.64.2 — 쇼메이커 별명 'Sumika' 응원(베트남어)의 한국어 번역을 고정합니다. */
  { src: 'Sumika cố lên nhé', to: 'ko', out: '쇼메이커, 최선을 다해' }
];
function trFixOf(src, to) {
  const s = String(src == null ? '' : src).trim();
  for (let i = 0; i < TR_FIX.length; i++) {
    if (TR_FIX[i].to === to && TR_FIX[i].src === s) return TR_FIX[i].out;
  }
  return '';
}
/* 관리자 — 번역 한 건 덮어쓰기(또는 지우기) */
async function trOverride(input) {
  const src = String((input && input.text) || '').slice(0, 480);
  const to = LANGS.indexOf(String((input && input.to) || 'ko')) > -1 ? String((input && input.to) || 'ko') : 'ko';
  const out = String((input && input.out) || '').replace(/\s+/g, ' ').trim().slice(0, 220);
  if (!src.trim()) return { ok: false, error: 'text', status: 400 };
  if (!out) return { ok: false, error: 'out', status: 400 };
  const h = trHash(src, to);
  try {
    await store.setJSON(KEYS.tro(h), { text: out, src: src.slice(0, 120), to: to, at: nowISO() }, 400 * 86400);
    await store.hset(KEYS.troIdx, h, JSON.stringify({ src: src.slice(0, 80), to: to, out: out, at: nowISO() }));
    /* 같은 키의 기계번역 캐시가 남아 있으면 지웁니다(관리자 값이 항상 먼저지만 헷갈리지 않게) */
    try { await store.del(KEYS.tr(h)); } catch (e) {}
  } catch (e) {
    return { ok: false, error: 'store_error', status: 503 };
  }
  return { ok: true, text: out, to: to, src: src, hash: h };
}
async function trOverrideDel(input) {
  const src = String((input && input.text) || '').slice(0, 480);
  const to = LANGS.indexOf(String((input && input.to) || 'ko')) > -1 ? String((input && input.to) || 'ko') : 'ko';
  const h = trHash(src, to);
  try {
    await store.del(KEYS.tro(h));
    await store.hdel(KEYS.troIdx, h);
  } catch (e) { return { ok: false, error: 'store_error', status: 503 }; }
  return { ok: true, deleted: true, to: to, hash: h };
}
/* 관리자 — 다듬은 번역 목록(최근 60건) */
async function trOverrideList() {
  let all = {};
  try { all = (await store.hgetall(KEYS.troIdx)) || {}; } catch (e) { all = {}; }
  const items = Object.keys(all).map(function (h) {
    let v = null;
    try { v = JSON.parse(all[h]); } catch (e) { v = null; }
    if (!v) return null;
    return { hash: h, src: v.src || '', to: v.to || 'ko', out: v.out || '', at: v.at || '' };
  }).filter(Boolean).sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); }).slice(0, 60);
  return { ok: true, total: Object.keys(all).length, items: items, fixed: TR_FIX };
}

async function translate(text, to, from, ms) {
  const src = String(text || '').slice(0, 480);
  const timeout = Number(ms) > 0 ? Number(ms) : 6000;
  const target = LANGS.indexOf(String(to)) > -1 ? String(to) : 'ko';
  const source = LANGS.indexOf(String(from)) > -1 ? String(from) : 'auto';
  if (!src.trim()) return { ok: false, error: 'empty' };
  /* v3.67.47 — 작성자 언어 태그(from)보다 본문에서 읽은 실제 언어를 먼저 믿습니다.
   *  예: 繁中 태그를 단 영어 원문 'Fighting Doran' → 실제 언어 en 쌍으로 번역합니다.
   *  (예전엔 tw 쌍(zh-TW|ko)으로 넘겨 '도란과 싸우기' 직역이 나왔습니다) */
  const detected = guessLang(src);
  const eff = (detected && detected !== source) ? detected : source;
  /* v3.60.0 — 같은 언어끼리 번역을 부르면 번역기가 'PLEASE SELECT TWO DISTINCT LANGUAGES' 를
   * 돌려주고 그것이 화면에 그대로 노출됐습니다. 같은 언어면 원문을 그대로 씁니다. */
  if (eff === target) return { ok: true, text: src, same: true, to: target };

  const key = KEYS.tr(trHash(src, target));
  /* v3.64.0 — ① 관리자 다듬기 → ② 배포본 고정 교정 → ③ 24시간 기계번역 캐시 */
  try {
    const ov = await store.getJSON(KEYS.tro(trHash(src, target)));
    if (ov && ov.text) return { ok: true, text: ov.text, cached: true, fixed: true, to: target };
  } catch (e) { /* 덮어쓰기를 못 읽으면 다음 단계로 */ }
  const fix = trFixOf(src, target);
  if (fix) return { ok: true, text: fix, cached: true, fixed: true, to: target };
  try {
    const hit = await store.getJSON(key);
    /* v3.67.10 — 예전에 이모지를 잘못 번역한 채 저장된 캐시(예: '돼지🐱')는 읽지 않고,
     *  아래에서 새로 번역해 같은 키를 덮어씁니다. */
    if (hit && hit.text && usable(hit.text, target, src)) return { ok: true, text: hit.text, cached: true, to: target };
  } catch (e) { /* 캐시를 못 읽으면 그냥 새로 번역 */ }

  /* v3.67.10 — 번역기에 이모지를 그대로 넘기지 않습니다(토큰으로 바꿔 보내고 되돌립니다). */
  const prot = emojiProtect(src);
  const sendSrc = glossary(prot.send);
  let out = '';

  /* 1차 · MyMemory — 하루 5,000자 무료, 언어쌍을 직접 지정합니다(확정하지 못하면 autodetect). */
  const gtxTo = MYMEMORY_LANG[target] || target;   /* v3.67.11 — tw → zh-TW (gtx 가 tw 를 Twi 로 읽지 않게) */
  {
    const mmFrom = eff === 'auto' ? 'autodetect' : MYMEMORY_LANG[eff];
    const pair = mmFrom + '|' + MYMEMORY_LANG[target];
    const raw = await fetchText('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(sendSrc) +
      '&langpair=' + encodeURIComponent(pair) + '&de=dk-signal@users.noreply.github.com', timeout);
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
      encodeURIComponent(gtxTo) + '&dt=t&q=' + encodeURIComponent(sendSrc), timeout);
    if (raw) {
      try {
        const data = JSON.parse(raw);
        const parts = Array.isArray(data && data[0]) ? data[0] : [];
        out = parts.map(function (row) { return (row && row[0]) || ''; }).join('').trim();
      } catch (e) { out = ''; }
    }
  }

  if (!out) return { ok: false, error: 'fail' };
  out = prot.restore(out);
  /* v3.60.0 — 오류문이 섞였거나(일본어·중국어에 한국어 잔류) 결과가 이상하면 한 번 더,
   * 그래도 안 되면 실패로 돌려 앱이 원문만 보여 주게 합니다. */
  if (!usable(out, target, src)) {
    const raw2 = await fetchText('https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=' +
      encodeURIComponent(gtxTo) + '&dt=t&q=' + encodeURIComponent(sendSrc), timeout);
    if (raw2) {
      try {
        const data2 = JSON.parse(raw2);
        const parts2 = Array.isArray(data2 && data2[0]) ? data2[0] : [];
        const alt = prot.restore(parts2.map(function (row) { return (row && row[0]) || ''; }).join('').trim());
        if (usable(alt, target, src)) out = alt;
      } catch (e) {}
    }
  }
  if (!usable(out, target, src)) return { ok: false, error: 'fail' };
  out = postFix(out, target, src);
  try { await store.setJSON(key, { text: out, at: nowISO() }, 86400); } catch (e) {}
  return { ok: true, text: out, cached: false, to: target };
}


/* =====================================================================
 * v3.46.0 메시지북 — ① 입덕 계기 · ② 이번 주 팬 앙케이트 · 책에 담긴 한마디
 *
 *  · 책에 담긴 한마디: 응원 게시판에서 메시지북 수록 6조건(bookEligible)을 통과한 공개 글만
 *    읽어 옵니다. 새 저장소를 만들지 않아 관리자 내보내기(bookList)와 숫자가 어긋나지 않습니다.
 *  · 입덕 계기: 응원과 같은 검증(닉네임 10자·금칙어·링크·300자)을 쓰되 저장소는 따로 둡니다.
 *      dk:cheer:story:{선수}   ZSET  id → 작성 시각
 *      dk:cheer:storyh:{선수}  HASH  id → 글 JSON
 *    쿨다운은 응원과 분리('dk:cheer:scd:*')해 응원을 쓰고 바로 이어 쓰는 것을 막지 않습니다.
 *  · 이번 주 팬 앙케이트: 질문·보기 문구는 앱이 10개국어로 그리고 서버는 표만 셉니다.
 *      dk:cheer:bpoll:{YYYY-Www}      HASH  칸(1~4) → 표 수
 *      dk:cheer:bpollm:{주}:{기기해시}  HASH  chip → 고른 칸 (기기 1주 1표 · 바꿀 수 있음)
 * ===================================================================== */
const STORY_PAGE_MAX = 40;
const BOOK_SCAN = 300;

function storyItem(rec) {
  return {
    id: rec.id,
    nick: rec.nick || null,
    text: rec.text,
    ts: rec.ts,
    lang: rec.lang || 'ko'
  };
}

async function createStory(input) {
  const player = String(input.player || '');
  if (!isPlayer(player)) return { ok: false, error: 'player', status: 400 };
  const nick = checkNick(input.nick);
  if (!nick.ok) return { ok: false, error: nick.error, status: 400 };
  const body = checkText(input.text, 'cheer');
  if (!body.ok) return { ok: false, error: body.error, status: 400, max: body.max };

  const deviceHash = input.deviceHash || hash('anon-device');
  const ipHash = input.ipHash || hash('anon-ip');
  const ipGot = await store.setNX('dk:cheer:scd:i:' + ipHash, '1', COOLDOWN_SEC);
  if (!ipGot) return { ok: false, error: 'cooldown', status: 429, retry: COOLDOWN_SEC };
  const devGot = await store.setNX('dk:cheer:scd:d:' + deviceHash, '1', COOLDOWN_SEC);
  if (!devGot) return { ok: false, error: 'cooldown', status: 429, retry: COOLDOWN_SEC };

  const rec = {
    id: crypto.randomBytes(8).toString('hex'),
    player: player,
    nick: nick.nick,
    text: body.text,
    lang: normLang(input.lang),
    ts: Date.now(),
    status: 'active',
    dev: deviceHash
  };
  await store.hset(KEYS.storyH(player), rec.id, JSON.stringify(rec));
  await store.zadd(KEYS.story(player), rec.ts, rec.id);
  /* 개수는 해시 카운터로 따로 셉니다(ZCARD 를 쓰지 않아 메모리 저장소에서도 동작) */
  try { await store.hincrby('dk:cheer:storyc', player, 1); } catch (e) {}
  const total = await storyTotal(player);
  return { ok: true, item: storyItem(rec), storyTotal: total };
}

async function storyList(player, limit) {
  const rows = await store.zrevrange(KEYS.story(player), 0, Math.max(0, Math.min(49, (limit || 20) - 1)));
  const ids = rows.map(function (r) { return r.member; });
  if (!ids.length) return [];
  const raws = await store.hmget(KEYS.storyH(player), ids);
  const out = [];
  raws.forEach(function (raw) {
    if (!raw) return;
    let rec = null;
    try { rec = JSON.parse(raw); } catch (e) { return; }
    if (!rec || rec.status !== 'active' || rec.player !== player) return;
    out.push(storyItem(rec));
  });
  return out;
}

async function storyTotal(player) {
  try {
    const raw = await store.hgetall('dk:cheer:storyc');
    return Math.max(0, Number(raw && raw[player]) || 0);
  } catch (e) { return 0; }
}

/* ---------- v3.51.0 메시지북 ③ 첫인상 vs 현인상 ----------
 *
 *  "처음 봤을 땐 ___ → 지금은 ___" 한 쌍(각 40자)을 남깁니다. 입덕 계기와 같은 검증·다른 저장소:
 *      dk:cheer:fi:{선수}      ZSET  id → 작성 시각
 *      dk:cheer:fih:{선수}     HASH  id → 글 JSON
 *      dk:cheer:fic            HASH  선수 → 공개 편수 (앱·관리자의 'N쌍')
 *      dk:cheer:fiheart:{기기}  HASH  id → 1 (하트 중복 방지 · 90일)
 *  쿨다운은 'dk:cheer:ficd:*' 로 따로 두어 응원·입덕 계기를 쓰고 바로 이어 쓰는 것을 막지 않습니다.
 */
const FI_MAX = 40;
const FI_PAGE_MAX = 40;

/* 한 줄 입력 — 줄바꿈은 공백으로, 링크·금칙어·길이는 응원과 같은 규칙입니다. */
function checkLine(raw, max) {
  const s = clean(raw).replace(/\s*\n+\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
  if (!s) return { ok: false, error: 'empty' };
  if (len(s) > max) return { ok: false, error: 'length', max: max };
  for (let i = 0; i < LINK_PATTERNS.length; i++) {
    if (LINK_PATTERNS[i].test(s)) return { ok: false, error: 'link' };
  }
  if (hasBannedWord(s)) return { ok: false, error: 'word' };
  return { ok: true, text: s };
}

function fiItem(rec) {
  return {
    id: rec.id,
    player: rec.player,
    nick: rec.nick || null,
    before: rec.before,
    after: rec.after,
    ts: rec.ts,
    hearts: Math.max(0, Number(rec.hearts) || 0),
    lang: rec.lang || 'ko'
  };
}

async function createFirstImp(input) {
  const player = String(input.player || '');
  if (!isPlayer(player)) return { ok: false, error: 'player', status: 400 };
  const nick = checkNick(input.nick);
  if (!nick.ok) return { ok: false, error: nick.error, status: 400 };
  const before = checkLine(input.before, FI_MAX);
  if (!before.ok) return { ok: false, error: before.error === 'empty' ? 'empty_before' : before.error, status: 400, max: FI_MAX };
  const after = checkLine(input.after, FI_MAX);
  if (!after.ok) return { ok: false, error: after.error === 'empty' ? 'empty_after' : after.error, status: 400, max: FI_MAX };

  const deviceHash = input.deviceHash || hash('anon-device');
  const ipHash = input.ipHash || hash('anon-ip');
  const ipGot = await store.setNX('dk:cheer:ficd:i:' + ipHash, '1', COOLDOWN_SEC);
  if (!ipGot) return { ok: false, error: 'cooldown', status: 429, retry: COOLDOWN_SEC };
  const devGot = await store.setNX('dk:cheer:ficd:d:' + deviceHash, '1', COOLDOWN_SEC);
  if (!devGot) return { ok: false, error: 'cooldown', status: 429, retry: COOLDOWN_SEC };

  const rec = {
    id: crypto.randomBytes(8).toString('hex'),
    player: player,
    nick: nick.nick,
    before: before.text,
    after: after.text,
    lang: normLang(input.lang),
    ts: Date.now(),
    hearts: 0,
    status: 'active',
    dev: deviceHash
  };
  await store.hset(KEYS.fiH(player), rec.id, JSON.stringify(rec));
  await store.zadd(KEYS.fi(player), rec.ts, rec.id);
  try { await store.hincrby('dk:cheer:fic', player, 1); } catch (e) {}
  const total = await firstImpTotal(player);
  return { ok: true, item: fiItem(rec), firstImpTotal: total };
}

async function firstImpList(player, limit) {
  const rows = await store.zrevrange(KEYS.fi(player), 0, Math.max(0, Math.min(FI_PAGE_MAX - 1, (limit || 20) - 1)));
  const ids = rows.map(function (r) { return r.member; });
  if (!ids.length) return [];
  const raws = await store.hmget(KEYS.fiH(player), ids);
  const out = [];
  raws.forEach(function (raw) {
    if (!raw) return;
    let rec = null;
    try { rec = JSON.parse(raw); } catch (e) { return; }
    if (!rec || rec.status !== 'active' || rec.player !== player) return;
    out.push(fiItem(rec));
  });
  return out;
}

/* 다섯 명을 한 피드로 — 시각 내림차순(섹션 03 의 '전체' 칩) */
async function firstImpAll(limit) {
  const n = Math.max(1, Math.min(FI_PAGE_MAX, limit || 20));
  const lists = await Promise.all(PLAYERS.map(function (p) { return firstImpList(p, n); }));
  const out = [];
  lists.forEach(function (l) { l.forEach(function (it) { out.push(it); }); });
  out.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
  return out.slice(0, n);
}

async function firstImpTotal(player) {
  try {
    const raw = await store.hgetall('dk:cheer:fic');
    return Math.max(0, Number(raw && raw[player]) || 0);
  } catch (e) { return 0; }
}

/* 섹션 03 한 번에 — 최근 N쌍(전체) · 선수별 편수 · 내가 하트한 id */
async function firstImpState(deviceHash, limit) {
  const items = await firstImpAll(limit || 20);
  const counts = {};
  let all = 0;
  try {
    const raw = await store.hgetall('dk:cheer:fic');
    PLAYERS.forEach(function (p) {
      counts[p] = Math.max(0, Number(raw && raw[p]) || 0);
      all += counts[p];
    });
  } catch (e) { PLAYERS.forEach(function (p) { counts[p] = 0; }); }
  counts.all = all;
  const mine = [];
  if (deviceHash && items.length) {
    try {
      const vals = await store.hmget(KEYS.fiHeart(deviceHash), items.map(function (it) { return it.id; }));
      vals.forEach(function (v, i) { if (v) mine.push(items[i].id); });
    } catch (e) { /* 기기 기록을 못 읽으면 빈 목록 */ }
  }
  /* 편수는 20개까지만 내려가므로, 더 보기가 남았는지 앱이 알 수 있게 총합을 함께 줍니다. */
  return { items: items, counts: counts, total: all, mine: mine, shown: items.length };
}

/* 하트 토글 — 기기 하나당 한 쌍 한 번 */
async function firstImpHeart(player, id, deviceHash) {
  const raw = await store.hget(KEYS.fiH(player), String(id || ''));
  if (!raw) return { ok: false, error: 'not_found', status: 404 };
  let rec = null;
  try { rec = JSON.parse(raw); } catch (e) { return { ok: false, error: 'not_found', status: 404 }; }
  if (!rec || rec.status !== 'active') return { ok: false, error: 'not_found', status: 404 };
  const dev = deviceHash || hash('anon-device');
  const key = KEYS.fiHeart(dev);
  const had = await store.hget(key, rec.id);
  let on;
  if (had) {
    await store.hdel(key, rec.id);
    rec.hearts = Math.max(0, (Number(rec.hearts) || 0) - 1);
    on = false;
  } else {
    await store.hset(key, rec.id, '1', 90 * 86400);
    rec.hearts = (Number(rec.hearts) || 0) + 1;
    on = true;
  }
  await store.hset(KEYS.fiH(player), rec.id, JSON.stringify(rec));
  return { ok: true, id: rec.id, on: on, hearts: rec.hearts };
}

/* 운영자 숨김/복구 — 입덕 계기와 같은 규칙(공개 편수도 함께 ±1) */
async function firstImpHide(input) {
  const player = String(input.player || '');
  const id = String(input.id || '');
  if (!isPlayer(player) || !id) return { ok: false, error: 'player', status: 400 };
  const raw = await store.hget(KEYS.fiH(player), id);
  if (!raw) return { ok: false, error: 'not_found', status: 404 };
  let rec = null;
  try { rec = JSON.parse(raw); } catch (e) { return { ok: false, error: 'not_found', status: 404 }; }
  const wantHidden = input.hide !== false;
  const wasHidden = rec.status === 'hidden';
  if (wasHidden === wantHidden) return { ok: true, already: true, hidden: wasHidden, item: fiAdminItem(rec, player) };
  rec.status = wantHidden ? 'hidden' : 'active';
  rec.hiddenBy = wantHidden ? 'operator' : null;
  rec.hiddenAt = wantHidden ? nowISO() : null;
  if (input.reason) rec.hiddenReason = String(input.reason).slice(0, 120);
  await store.hset(KEYS.fiH(player), rec.id, JSON.stringify(rec));
  try { await store.hincrby('dk:cheer:fic', player, wantHidden ? -1 : 1); } catch (e) { /* 집계를 못 바꿔도 글 상태는 그대로 */ }
  return { ok: true, hidden: rec.status === 'hidden', item: fiAdminItem(rec, player), firstImpTotal: await firstImpTotal(player) };
}

/* ---------- v3.51.3 관리자 — 03 첫인상 vs 현인상 관리(목록·숨김/복구·책에 담기) ----------
 *
 *  · 운영자 숨김/복구: rec.status 'active' ↔ 'hidden' (hiddenBy 'operator'|'report' · 숨긴 시각·사유)
 *      앱의 firstImpList 는 status==='active' 만 내려주므로 숨기면 앱에서도 바로 사라집니다.
 *      공개 편수(dk:cheer:fic)도 함께 −1/+1 해서 앱·관리자의 'N쌍'이 어긋나지 않게 합니다.
 *  · 책에 담기: rec.bookInclude (기본 포함 · false 로 끄면 내보내기에서만 빠지고 원문·서버는 그대로)
 *  · 신고 3건 자동 숨김은 report() 가 hiddenBy 'report' 로 표시합니다.
 *  · 개인정보: 기기 해시(dev)는 관리자 응답에도 싣지 않습니다.
 */
function fiAdminItem(rec, player) {
  const status = rec.status === 'hidden' || rec.status === 'deleted' ? rec.status : 'active';
  return {
    id: rec.id,
    player: rec.player || player,
    nick: rec.nick || null,
    before: rec.before || '',
    after: rec.after || '',
    hearts: Math.max(0, Number(rec.hearts) || 0),
    lang: rec.lang || 'ko',
    ts: rec.ts,
    createdAt: rec.ts ? new Date(Number(rec.ts)).toISOString() : null,
    status: status,
    hiddenBy: rec.hiddenBy || null,
    hiddenAt: rec.hiddenAt || null,
    hiddenReason: rec.hiddenReason || '',
    bookInclude: status === 'active' && rec.bookInclude !== false,
    bookSet: rec.bookInclude !== false,
    reportHidden: status === 'hidden' && rec.hiddenBy === 'report'
  };
}

/* 한 선수의 첫인상 전부(최근 500쌍) — 관리자 화면·내보내기용 */
async function firstImpRows(player) {
  const rows = await store.zrevrange(KEYS.fi(player), 0, 499);
  const ids = rows.map(function (r) { return r.member; });
  if (!ids.length) return [];
  const raws = await store.hmget(KEYS.fiH(player), ids);
  const out = [];
  raws.forEach(function (raw) {
    if (!raw) return;
    let rec = null;
    try { rec = JSON.parse(raw); } catch (e) { return; }
    if (!rec || rec.player !== player) return;
    out.push(fiAdminItem(rec, player));
  });
  return out;
}

async function firstImpAdminList(input) {
  const only = String((input && input.player) || 'all');
  const status = String((input && input.status) || 'all');
  const players = isPlayer(only) ? [only] : PLAYERS.slice();
  let out = [];
  for (let i = 0; i < players.length; i++) out = out.concat(await firstImpRows(players[i]));
  out.sort(function (a, b) { return (Number(b.ts) || 0) - (Number(a.ts) || 0); });
  const counts = { all: out.length, active: 0, hidden: 0, included: 0, excluded: 0, hearts: 0 };
  out.forEach(function (x) {
    if (x.status === 'active') { counts.active++; if (x.bookInclude) counts.included++; else counts.excluded++; }
    else if (x.status === 'hidden') counts.hidden++;
    counts.hearts += Number(x.hearts) || 0;
  });
  let items = out;
  if (status === 'hidden') items = out.filter(function (x) { return x.status === 'hidden'; });
  else if (status === 'active') items = out.filter(function (x) { return x.status === 'active'; });
  return { ok: true, player: only, status: status, items: items, counts: counts, total: out.length, snapshotAt: nowISO() };
}

async function firstImpFind(id, player) {
  const want = String(id || '');
  if (!want) return null;
  const players = isPlayer(player) ? [String(player)] : PLAYERS.slice();
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    const raw = await store.hget(KEYS.fiH(p), want);
    if (!raw) continue;
    let rec = null;
    try { rec = JSON.parse(raw); } catch (e) { rec = null; }
    if (rec && rec.id === want) return { player: p, rec: rec };
  }
  return null;
}

/* 책에 담기 토글 — 원문·공개 상태는 건드리지 않고 내보내기 포함 여부만 바꿉니다. */
async function firstImpBookToggle(input) {
  const found = await firstImpFind(input.id, input.player);
  if (!found) return { ok: false, error: 'not_found', status: 404 };
  const rec = found.rec;
  rec.bookInclude = input.include !== false;
  if (rec.bookInclude) rec.bookIncludeAt = nowISO();
  await store.hset(KEYS.fiH(found.player), rec.id, JSON.stringify(rec));
  return { ok: true, item: fiAdminItem(rec, found.player) };
}

/* =====================================================================
 * v3.52.0 ④ 팬들이 모으는 맛집 지도
 *
 *  선수별이 아니라 다섯 명의 팬이 함께 채우는 공용 지도입니다(선택한 선수와 상관없이 같은 목록).
 *  카드에는 가게 이름 · 구역(롤파크·종각 / 사옥·여의도 / 기타) · 추천 메뉴(최대 3) ·
 *  팬 추천 한 줄(40자) · 어느 선수 팬인지(선택) · 닉네임(선택)이 담깁니다.
 *
 *  · 검증은 입덕 계기와 같은 규칙(checkNick · checkLine → 금칙어·링크·길이)
 *  · 같은 가게 이름(공백·기호 무시)은 409 dup_name — 같은 곳이 여러 번 올라가지 않게
 *  · 1분 쿨다운은 'dk:cheer:mapcd:*' 로 따로 두어 응원·입덕·첫인상을 쓰고 바로 이어 쓸 수 있습니다
 *  · 신고 3건 자동 숨김은 기존 신고 검토함(report → resolve)을 그대로 씁니다(코너 자동 판별)
 *  · 예시 카드(롤파크 3층 카페빌지워터)는 팬이 쓴 글이 아니라 저장소에 넣지 않고 응답 맨 앞에 붙입니다
 *    (seed:true · 신고·집계 대상 아님 · 가볼래요는 앱이 이 기기에만 기억)
 *  · 개인정보: 기기 해시(dev)는 응답에도 관리자 목록에도 싣지 않습니다.
 * ===================================================================== */
const MAP_AREAS = ['rollpark', 'office', 'etc'];
const MAP_NAME_MAX = 40;
const MAP_MENU_MAX = 12;
const MAP_MENU_COUNT = 3;
const MAP_NOTE_MAX = 40;
const MAP_PAGE_MAX = 40;
const MAP_SEED = {
  id: 'seed-bilgewater',
  name: '카페빌지워터',
  spot: '롤파크 3층',
  area: 'rollpark',
  menus: ['커피', '피자·생맥주'],
  note: '경기 전 커피, 자리도 넓어서 기다리기 좋아요',
  player: 'all',
  nick: null,
  lang: 'ko',
  ts: 0,
  hearts: 0,
  status: 'active',
  seed: true
};

/* 같은 가게 이름 판정 — 공백·문장부호·기호를 지우고 소문자로 */
function mapNameKey(s) {
  return String(s || '').toLowerCase().replace(/[^0-9a-z가-힣]/g, '');
}

function mapItem(rec) {
  const pl = String(rec.player || '');
  return {
    id: rec.id,
    name: rec.name,
    spot: rec.spot || '',
    area: MAP_AREAS.indexOf(String(rec.area)) > -1 ? String(rec.area) : 'etc',
    menus: Array.isArray(rec.menus) ? rec.menus.slice(0, MAP_MENU_COUNT) : [],
    note: rec.note,
    player: pl === 'all' || isPlayer(pl) ? pl : null,
    nick: rec.nick || null,
    ts: Number(rec.ts) || 0,
    hearts: Math.max(0, Number(rec.hearts) || 0),
    seed: rec.seed === true
  };
}

/* 저장된 카드만 — 예시 카드는 신고·가볼래요 서버 처리 대상이 아닙니다. */
async function mapRead(id) {
  const want = String(id || '');
  if (!want) return null;
  const raw = await store.hget(KEYS.mapH, want);
  if (!raw) return null;
  try { return { section: 'map', rec: JSON.parse(raw) }; } catch (e) { return null; }
}

/* 최근 카드 — 공개(active)만, 최신순 */
async function mapRows(limit) {
  const n = Math.max(1, Math.min(MAP_PAGE_MAX, limit || MAP_PAGE_MAX));
  const rows = await store.zrevrange(KEYS.map, 0, n - 1);
  const ids = rows.map(function (r) { return r.member; });
  if (!ids.length) return [];
  const raws = await store.hmget(KEYS.mapH, ids);
  const out = [];
  raws.forEach(function (raw) {
    if (!raw) return;
    let rec = null;
    try { rec = JSON.parse(raw); } catch (e) { return; }
    if (!rec || rec.status !== 'active') return;
    out.push(rec);
  });
  return out;
}

/* 구역별 공개 카드 수 — 예시 1곳(롤파크)을 더해 셉니다. */
async function mapCounts() {
  const out = { all: 1, rollpark: 1, office: 0, etc: 0 };
  try {
    const raw = await store.hgetall(KEYS.mapCounts);
    MAP_AREAS.forEach(function (a) { out[a] += Math.max(0, Number(raw && raw[a]) || 0); });
    out.all += Math.max(0, Number(raw && raw.all) || 0);
  } catch (e) { /* 저장소를 못 읽으면 예시 1곳만 */ }
  return out;
}

async function bumpMapCount(area, delta) {
  const a = MAP_AREAS.indexOf(String(area)) > -1 ? String(area) : 'etc';
  try { await store.hincrby(KEYS.mapCounts, 'all', delta); } catch (e) {}
  try { await store.hincrby(KEYS.mapCounts, a, delta); } catch (e) {}
}

/* 앱·book=1 한 번에 — 예시 카드 + 최근 카드, 구역별 수, 내가 가볼래요한 id */
async function mapState(deviceHash) {
  const [rows, counts] = await Promise.all([mapRows(MAP_PAGE_MAX), mapCounts()]);
  const items = [mapItem(MAP_SEED)].concat(rows.map(mapItem));
  const mine = [];
  if (deviceHash) {
    const ids = items.filter(function (it) { return !it.seed; }).map(function (it) { return it.id; });
    if (ids.length) {
      try {
        const vals = await store.hmget(KEYS.mapHeart(deviceHash), ids);
        vals.forEach(function (v, i) { if (v) mine.push(ids[i]); });
      } catch (e) { /* 기기 기록을 못 읽으면 빈 목록 */ }
    }
  }
  return { items: items, counts: counts, total: counts.all, mine: mine, shown: items.length };
}

/* 카드 등록 — 1분 쿨다운 · 같은 가게 이름 중복 차단 */
async function createMap(input) {
  const nick = checkNick(input.nick);
  if (!nick.ok) return { ok: false, error: nick.error, status: 400 };

  const name = checkLine(input.name, MAP_NAME_MAX);
  if (!name.ok) return { ok: false, error: name.error === 'empty' ? 'name' : name.error, status: 400, max: MAP_NAME_MAX };

  const area = MAP_AREAS.indexOf(String(input.area)) > -1 ? String(input.area) : 'etc';

  /* 추천 메뉴 — 배열 또는 쉼표로 온 값을 하나씩 검사(최대 3 · 같은 메뉴는 한 번만) */
  const menuIn = Array.isArray(input.menus)
    ? input.menus
    : String(input.menus || '').split(/[,，\n]/);
  const menus = [];
  const seenMenu = {};
  for (let i = 0; i < menuIn.length && menus.length < MAP_MENU_COUNT; i++) {
    const m = checkLine(menuIn[i], MAP_MENU_MAX);
    if (!m.ok) {
      if (m.error === 'empty') continue;
      return { ok: false, error: m.error === 'length' ? 'menu_length' : m.error, status: 400, max: MAP_MENU_MAX };
    }
    const k = m.text.toLowerCase();
    if (seenMenu[k]) continue;
    seenMenu[k] = 1;
    menus.push(m.text);
  }
  if (!menus.length) return { ok: false, error: 'menu', status: 400 };

  const note = checkLine(input.note, MAP_NOTE_MAX);
  if (!note.ok) return { ok: false, error: note.error === 'empty' ? 'note' : note.error, status: 400, max: MAP_NOTE_MAX };

  const plIn = String(input.player || '');
  const player = plIn === 'all' || isPlayer(plIn) ? plIn : null;

  const deviceHash = input.deviceHash || hash('anon-device');
  const ipHash = input.ipHash || hash('anon-ip');
  const ipGot = await store.setNX('dk:cheer:mapcd:i:' + ipHash, '1', COOLDOWN_SEC);
  if (!ipGot) return { ok: false, error: 'cooldown', status: 429, retry: COOLDOWN_SEC };
  const devGot = await store.setNX('dk:cheer:mapcd:d:' + deviceHash, '1', COOLDOWN_SEC);
  if (!devGot) return { ok: false, error: 'cooldown', status: 429, retry: COOLDOWN_SEC };

  /* 같은 가게 이름 — 예시 카드와 공개 카드 모두와 비교 */
  const key = mapNameKey(name.text);
  const dupSeed = mapNameKey(MAP_SEED.name);
  if (key && key === dupSeed) return { ok: false, error: 'dup_name', status: 409 };
  let rows = [];
  try { rows = await mapRows(MAP_PAGE_MAX); } catch (e) { rows = []; }
  for (let i = 0; i < rows.length; i++) {
    if (key && mapNameKey(rows[i].name) === key) return { ok: false, error: 'dup_name', status: 409 };
  }

  const rec = {
    id: crypto.randomBytes(8).toString('hex'),
    name: name.text,
    area: area,
    menus: menus,
    note: note.text,
    player: player,
    nick: nick.nick,
    lang: normLang(input.lang),
    ts: Date.now(),
    hearts: 0,
    status: 'active',
    dev: deviceHash
  };
  await store.hset(KEYS.mapH, rec.id, JSON.stringify(rec));
  await store.zadd(KEYS.map, rec.ts, rec.id);
  await bumpMapCount(area, 1);
  return { ok: true, item: mapItem(rec), map: await mapState(deviceHash) };
}

/* '가볼래요' — 기기 하나가 카드 하나에 한 번, 다시 누르면 취소 */
async function mapLike(id, deviceHash) {
  const found = await mapRead(id);
  if (!found) return { ok: false, error: 'seed', status: 403 };
  const rec = found.rec;
  if (rec.status !== 'active') return { ok: false, error: 'not_found', status: 404 };
  const dev = deviceHash || hash('anon-device');
  const key = KEYS.mapHeart(dev);
  const had = await store.hget(key, rec.id);
  let on;
  if (had) {
    await store.hdel(key, rec.id);
    rec.hearts = Math.max(0, (Number(rec.hearts) || 0) - 1);
    on = false;
  } else {
    await store.hset(key, rec.id, '1', 90 * 86400);
    rec.hearts = (Number(rec.hearts) || 0) + 1;
    on = true;
  }
  await store.hset(KEYS.mapH, rec.id, JSON.stringify(rec));
  return { ok: true, id: rec.id, on: on, hearts: rec.hearts };
}

/* 관리자 신고 검토함·복구/삭제가 쓰는 카드 조회(코너 이름은 map) */
async function mapFind(id) { return mapRead(id); }

/* ---------- v3.54.0 관리자 — 04 팬들이 모으는 맛집 지도 관리(목록·숨김/복구·삭제) ----------
 *
 *  · 목록: 상태 all|active|hidden · 구역 all|rollpark|office|etc · 검색 q(가게·메뉴·한 줄·닉네임)
 *      예시 카드(MAP_SEED)도 함께 보여 주되 seed:true 로 표시해 숨김·삭제 대상에서 뺍니다.
 *  · 숨김/복구: rec.status 'active' ↔ 'hidden'(hiddenBy 'operator') · 공개 수(mapc)도 함께 ±1
 *      신고 3건 자동 숨김(report)은 기존 신고 검토함의 복구/삭제가 그대로 처리합니다.
 *  · 삭제: 저장소(hash·zset)에서 완전히 지웁니다(공개 카드일 때만 공개 수 −1).
 *  · 개인정보: 기기 해시(dev)는 관리자 응답에도 싣지 않습니다.
 */
function mapAdminItem(rec) {
  const status = rec.status === 'hidden' || rec.status === 'deleted' ? rec.status : 'active';
  const it = mapItem(rec);
  it.status = status;
  it.hiddenBy = rec.hiddenBy || null;
  it.hiddenAt = rec.hiddenAt || null;
  it.createdAt = rec.ts ? new Date(Number(rec.ts)).toISOString() : null;
  return it;
}

async function mapAdminAll() {
  const rows = await store.zrevrange(KEYS.map, 0, 499);
  const ids = rows.map(function (r) { return r.member; });
  if (!ids.length) return [];
  const raws = await store.hmget(KEYS.mapH, ids);
  const out = [];
  raws.forEach(function (raw) {
    if (!raw) return;
    let rec = null;
    try { rec = JSON.parse(raw); } catch (e) { return; }
    if (!rec) return;
    out.push(mapAdminItem(rec));
  });
  out.sort(function (a, b) { return (Number(b.ts) || 0) - (Number(a.ts) || 0); });
  return out;
}

async function mapAdminList(input) {
  const status = String((input && input.status) || 'all');
  const area = String((input && input.area) || 'all');
  const q = String((input && input.q) || '').trim().toLowerCase();
  const stored = await mapAdminAll();
  const seed = mapAdminItem(Object.assign({}, MAP_SEED));
  seed.status = 'active';
  const all = [seed].concat(stored);
  const counts = { all: all.length, active: 0, hidden: 0, seed: 1, hearts: 0, areas: { rollpark: 0, office: 0, etc: 0 } };
  all.forEach(function (x) {
    if (x.status === 'active') {
      counts.active++;
      if (MAP_AREAS.indexOf(x.area) > -1) counts.areas[x.area]++;
    } else if (x.status === 'hidden') counts.hidden++;
    counts.hearts += Number(x.hearts) || 0;
  });
  let items = all;
  if (status === 'active') items = items.filter(function (x) { return x.status === 'active'; });
  else if (status === 'hidden') items = items.filter(function (x) { return x.status === 'hidden'; });
  if (MAP_AREAS.indexOf(area) > -1) items = items.filter(function (x) { return x.area === area; });
  if (q) {
    items = items.filter(function (x) {
      const hay = [x.name, x.spot, x.note, x.nick || '', (x.menus || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) > -1;
    });
  }
  return { ok: true, status: status, area: area, q: q, items: items, counts: counts, total: all.length, snapshotAt: nowISO() };
}

/* 운영자 숨김/복구 — 공개 수(mapc)를 함께 맞춥니다. */
async function mapAdminHide(input) {
  const id = String(input.id || '');
  if (!id) return { ok: false, error: 'id', status: 400 };
  if (id === MAP_SEED.id) return { ok: false, error: 'seed', status: 403 };
  const found = await mapRead(id);
  if (!found) return { ok: false, error: 'not_found', status: 404 };
  const rec = found.rec;
  const wantHidden = input.hide !== false;
  const wasHidden = rec.status === 'hidden';
  if (wasHidden === wantHidden) return { ok: true, already: true, hidden: wasHidden, item: mapAdminItem(rec) };
  rec.status = wantHidden ? 'hidden' : 'active';
  rec.hiddenBy = wantHidden ? 'operator' : null;
  rec.hiddenAt = wantHidden ? nowISO() : null;
  if (input.reason) rec.hiddenReason = String(input.reason).slice(0, 120);
  await store.hset(KEYS.mapH, rec.id, JSON.stringify(rec));
  await bumpMapCount(rec.area, wantHidden ? -1 : 1);
  return { ok: true, hidden: rec.status === 'hidden', item: mapAdminItem(rec) };
}

/* 완전 삭제 — 되돌릴 수 없습니다(관리자 화면은 확인 팝업 뒤에만 부릅니다). */
async function mapAdminDelete(id) {
  const want = String(id || '');
  if (!want) return { ok: false, error: 'id', status: 400 };
  if (want === MAP_SEED.id) return { ok: false, error: 'seed', status: 403 };
  const found = await mapRead(want);
  if (!found) return { ok: false, error: 'not_found', status: 404 };
  const rec = found.rec;
  if (rec.status === 'active') await bumpMapCount(rec.area, -1);
  await store.hdel(KEYS.mapH, rec.id);
  await store.zrem(KEYS.map, rec.id);
  return { ok: true, id: rec.id, name: rec.name || '', area: rec.area || 'etc' };
}

/* ---------- v3.48.0 관리자 — 입덕 계기 관리(숨김·복구·책에 담기) ----------
 *
 *  · 운영자 숨김: rec.status 'active' ↔ 'hidden' (hiddenBy 'operator' · 숨긴 시각·사유 기록)
 *      앱의 storyList 는 status==='active' 만 내려주므로 숨기면 앱에서도 바로 사라집니다.
 *      공개 편수(dk:cheer:storyc)도 함께 −1/+1 해서 앱·관리자의 'N편'이 어긋나지 않게 합니다.
 *  · 책에 담기: rec.bookInclude (기본 포함 · false 로 끄면 내보내기에서만 빠지고 원문·서버는 그대로)
 *  · 개인정보: 기기 해시(dev)는 관리자 응답에도 싣지 않습니다.
 */
function storyAdminItem(rec, player) {
  const status = rec.status === 'hidden' || rec.status === 'deleted' ? rec.status : 'active';
  return {
    id: rec.id,
    player: rec.player || player,
    nick: rec.nick || null,
    text: rec.text,
    lang: rec.lang || 'ko',
    tr: rec.tr || null,
    ts: rec.ts,
    createdAt: rec.ts ? new Date(Number(rec.ts)).toISOString() : null,
    status: status,
    hiddenBy: rec.hiddenBy || null,
    hiddenAt: rec.hiddenAt || null,
    hiddenReason: rec.hiddenReason || '',
    bookInclude: status === 'active' && rec.bookInclude !== false,
    bookSet: rec.bookInclude !== false,
    reportHidden: status === 'hidden' && rec.hiddenBy === 'report'
  };
}

/* 한 선수의 입덕 계기 전부(최근 500편) — 관리자 화면·내보내기용 */
async function storyRows(player) {
  const rows = await store.zrevrange(KEYS.story(player), 0, 499);
  const ids = rows.map(function (r) { return r.member; });
  if (!ids.length) return [];
  const raws = await store.hmget(KEYS.storyH(player), ids);
  const out = [];
  raws.forEach(function (raw) {
    if (!raw) return;
    let rec = null;
    try { rec = JSON.parse(raw); } catch (e) { return; }
    if (!rec || rec.player !== player) return;
    out.push(storyAdminItem(rec, player));
  });
  return out;
}

async function storyAdminList(input) {
  const only = String((input && input.player) || 'all');
  const status = String((input && input.status) || 'all');
  const players = isPlayer(only) ? [only] : PLAYERS.slice();
  let out = [];
  for (let i = 0; i < players.length; i++) out = out.concat(await storyRows(players[i]));
  out.sort(function (a, b) { return (Number(b.ts) || 0) - (Number(a.ts) || 0); });
  const counts = { all: out.length, active: 0, hidden: 0, included: 0, excluded: 0 };
  out.forEach(function (x) {
    if (x.status === 'active') { counts.active++; if (x.bookInclude) counts.included++; else counts.excluded++; }
    else if (x.status === 'hidden') counts.hidden++;
  });
  let items = out;
  if (status === 'hidden') items = out.filter(function (x) { return x.status === 'hidden'; });
  else if (status === 'active') items = out.filter(function (x) { return x.status === 'active'; });
  return { ok: true, player: only, status: status, items: items, counts: counts, total: out.length, snapshotAt: nowISO() };
}

async function storyCounterAll() {
  let raw = {};
  try { raw = await store.hgetall('dk:cheer:storyc'); } catch (e) { raw = {}; }
  const out = {};
  PLAYERS.forEach(function (p) { out[p] = Math.max(0, Number(raw && raw[p]) || 0); });
  out.all = PLAYERS.reduce(function (s, p) { return s + out[p]; }, 0);
  return out;
}

async function storyFind(id, player) {
  const want = String(id || '');
  if (!want) return null;
  const players = isPlayer(player) ? [String(player)] : PLAYERS.slice();
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    const raw = await store.hget(KEYS.storyH(p), want);
    if (!raw) continue;
    let rec = null;
    try { rec = JSON.parse(raw); } catch (e) { rec = null; }
    if (rec && rec.id === want) return { player: p, rec: rec };
  }
  return null;
}

/* hide=true 숨김 · hide=false 복구 — 이미 그 상태면 already:true 로 조용히 넘어갑니다(중복 클릭 안전) */
async function storyHide(input) {
  const found = await storyFind(input.id, input.player);
  if (!found) return { ok: false, error: 'not_found', status: 404 };
  const rec = found.rec;
  const player = found.player;
  const hide = input.hide !== false;
  const wantHidden = rec.status === 'hidden';
  if (hide === wantHidden) {
    return { ok: true, already: true, hidden: wantHidden, item: storyAdminItem(rec, player), storyTotal: await storyTotal(player) };
  }
  if (hide) {
    rec.status = 'hidden';
    rec.hiddenBy = 'operator';
    rec.hiddenAt = nowISO();
    rec.hiddenReason = String(input.reason || '').slice(0, 100);
    await store.hset(KEYS.storyH(player), rec.id, JSON.stringify(rec));
    /* 공개 편수 −1 (0 밑으로는 내리지 않음) */
    const cur = await storyTotal(player);
    if (cur > 0) { try { await store.hincrby('dk:cheer:storyc', player, -1); } catch (e) { /* 집계를 못 바꿔도 글 상태는 그대로 */ } }
  } else {
    rec.status = 'active';
    delete rec.hiddenBy;
    delete rec.hiddenAt;
    delete rec.hiddenReason;
    await store.hset(KEYS.storyH(player), rec.id, JSON.stringify(rec));
    try { await store.hincrby('dk:cheer:storyc', player, 1); } catch (e) { /* 위와 같음 */ }
  }
  return { ok: true, hidden: rec.status === 'hidden', item: storyAdminItem(rec, player), storyTotal: await storyTotal(player) };
}

/* 책에 담기 토글 — 원문·공개 상태는 건드리지 않고 내보내기 포함 여부만 바꿉니다. */
async function storyBookToggle(input) {
  const found = await storyFind(input.id, input.player);
  if (!found) return { ok: false, error: 'not_found', status: 404 };
  const rec = found.rec;
  rec.bookInclude = input.include !== false;
  if (rec.bookInclude) rec.bookIncludeAt = nowISO();
  await store.hset(KEYS.storyH(found.player), rec.id, JSON.stringify(rec));
  return { ok: true, item: storyAdminItem(rec, found.player) };
}

/* ---------- v3.48.0 이번 주 팬 앙케이트 — 선수별 집계 ----------
 *
 *  dk:cheer:bpoll:{주} 해시의 숫자 칸(1~4)은 예전과 똑같은 주차 합계이고,
 *  'p:{선수}:{칸}' 필드를 함께 써서 선수별 표를 셉니다(옛 독자는 숫자 칸만 읽어 100% 호환).
 *  선수 칸이 없던 시절의 표는 '미지정' = 합계 − 선수 합 으로 안전하게 보입니다.
 *
 *  v3.51.1 — 팬 화면(book=1)은 선수별로 완전히 나눠 보여 줍니다.
 *    · counts/total = 그 선수의 'p:{선수}:{칸}' 만(전체 합계가 섞이지 않음)
 *    · mine = 그 기기가 '그 선수'에게 남긴 칸 — 선수마다 따로라 5인 각각 1표가 됩니다
 *      (dk:cheer:bpollm:{주}:{기기} 해시의 'p:{선수}' 필드 · v3.48.0 이전 한 표
 *       'chip'·'player' 는 그 선수의 표로 이어 읽고, 투표할 때 'p:{선수}' 로 옮겨 적습니다)
 *    · 숫자 칸 1~5 의 주차 합계는 관리자(bpollAdmin)·옛 앱 호환용으로 그대로 증감합니다
 */
function bpollIdxOfWeek(wk) {
  const n = Number(String(wk || '').slice(-2)) || 1;
  return ((n - 1) % BPOLL_COUNT) + 1;
}

/* ISO 주차 → 그 주 월요일(KST 달력 기준 날짜 · 화면 라벨용) */
function weekStart(wk) {
  const m = /^(\d{4})-W(\d{2})$/.exec(String(wk || ''));
  if (!m) return '';
  const y = Number(m[1]);
  const n = Number(m[2]);
  const jan4 = Date.UTC(y, 0, 4);
  const jan4Day = new Date(jan4).getUTCDay() || 7;
  const monday = jan4 - (jan4Day - 1) * 86400000 + (n - 1) * 7 * 86400000;
  return new Date(monday).toISOString().slice(0, 10);
}

function weekEnd(wk) {
  const s = weekStart(wk);
  if (!s) return '';
  return new Date(Date.parse(s + 'T00:00:00Z') + 6 * 86400000).toISOString().slice(0, 10);
}

async function bpollWeek(wk) {
  let raw = {};
  try { raw = await store.hgetall(KEYS.bpoll(wk)); } catch (e) { raw = {}; }
  const idx = bpollIdxOfWeek(wk);
  const opts = bpollOpts(idx);
  const zeros = function () { const a = []; for (let i = 0; i < opts; i++) a.push(0); return a; };
  const counts = zeros();
  const byPlayer = {};
  PLAYERS.forEach(function (p) { byPlayer[p] = zeros(); });
  Object.keys(raw || {}).forEach(function (k) {
    const p = /^p:([a-z]+):(\d)$/.exec(k);
    if (p) {
      const key = p[1];
      const ci = Number(p[2]) - 1;
      if (ci < 0 || ci >= opts) return;
      if (!byPlayer[key]) byPlayer[key] = zeros();
      byPlayer[key][ci] += Math.max(0, Number(raw[k]) || 0);
      return;
    }
    const i = Number(k) - 1;
    if (i >= 0 && i < opts) counts[i] = Math.max(0, Number(raw[k]) || 0);
  });
  const players = {};
  let assignedTotal = 0;
  PLAYERS.concat(Object.keys(byPlayer).filter(function (k) { return PLAYERS.indexOf(k) === -1; })).forEach(function (key) {
    const c = byPlayer[key] || zeros();
    const t = c.reduce(function (a, b) { return a + b; }, 0);
    assignedTotal += t;
    const max = t > 0 ? Math.max.apply(null, c) : 0;
    const top = t > 0 ? c.indexOf(max) + 1 : 0;
    players[key] = {
      counts: c, total: t, top: top,
      topPct: t > 0 ? Math.round((max / t) * 1000) / 10 : 0,
      /* P5 — 이 선수의 책에서 본 보기 이름(본인 제외 4명). 다른 문항은 null(문구는 앱·관리자가 압니다). */
      options: idx === BPOLL_PLAYER_IDX ? bpollPlayerOpts(key) : null
    };
  });
  const assigned = zeros();
  Object.keys(byPlayer).forEach(function (p) {
    for (let i = 0; i < opts; i++) assigned[i] += byPlayer[p][i];
  });
  const unassigned = counts.map(function (n, i) { return Math.max(0, n - assigned[i]); });
  const total = counts.reduce(function (a, b) { return a + b; }, 0);
  const unTotal = Math.max(0, total - assignedTotal);
  return {
    week: wk,
    idx: idx,
    opts: opts,
    from: weekStart(wk),
    to: weekEnd(wk),
    /* P5 는 보기가 선수마다 달라 주차 전체 막대(counts)가 뜻을 잃습니다 — 화면은 players[].counts 를 봅니다. */
    playerQuestion: idx === BPOLL_PLAYER_IDX,
    counts: counts,
    total: total,
    players: players,
    assigned: assigned,
    assignedTotal: Math.min(assignedTotal, total),
    unassigned: { counts: unassigned, total: unTotal },
    current: wk === weekKey()
  };
}

/* 현재 주차 + 최근 주차들(최대 5주) — 질문별 추이·선수별 표 */
async function bpollAdmin(input) {
  const ms = (input && input.ms) || Date.now();
  const cur = weekKey(ms);
  if (!p5FixedOnce) {
    p5FixedOnce = true;
    try { await bpollFixPlayerWeek(cur, bpollIdx(ms)); } catch (e) {}
  }
  const weeks = [];
  for (let i = 0; i < 6; i++) {
    const wk = weekKey(ms - i * 7 * 86400000);
    if (weeks.some(function (w) { return w.week === wk; })) continue;
    weeks.push(await bpollWeek(wk));
    if (weeks.length >= 5) break;
  }
  const cw = weeks[0] || await bpollWeek(cur);
  return {
    ok: true,
    week: cur,
    idx: cw.idx,
    opts: cw.opts,
    from: cw.from,
    to: cw.to,
    playerQuestion: cw.playerQuestion,
    counts: cw.counts,
    total: cw.total,
    players: cw.players,
    assigned: cw.assigned,
    assignedTotal: cw.assignedTotal,
    unassigned: cw.unassigned,
    weeks: weeks,
    snapshotAt: nowISO()
  };
}

/* 기기의 표 한 장 — 그 주차 해시를 한 번에 읽어 옛 한 표('chip'·'player')까지 함께 봅니다. */
async function bpollMineRaw(week, deviceHash) {
  let raw = {};
  try { raw = await store.hgetall(KEYS.bpollMine(week, deviceHash)); } catch (e) { raw = {}; }
  const byPlayer = {};
  Object.keys(raw || {}).forEach(function (k) {
    const m = /^p:([a-z]+)$/.exec(k);          /* 'p:{선수}' — v3.51.1 선수별 표 */
    if (!m) return;
    const n = Number(raw[k]) || 0;
    if (n >= 1) byPlayer[m[1]] = n;
  });
  const legacyChip = Number(raw.chip) || 0;
  const legacyPlayer = isPlayer(raw.player) ? String(raw.player) : '';
  /* 옛 한 표는 그 선수의 표로 이어 읽습니다(선수별 필드가 없을 때만). */
  if (legacyChip >= 1 && !byPlayer[legacyPlayer]) byPlayer[legacyPlayer] = legacyChip;
  return { byPlayer: byPlayer, legacy: { chip: legacyChip, player: legacyPlayer } };
}

/* v3.51.1 일회성 보정 — P5 보기가 5명 → '본인 제외 4명'으로 바뀌며 칸 번호가 밀린 표를 옮깁니다.
 *  옛 5보기 순서(PLAYERS = 도란·카나비·쇼메이커·스매쉬·딜라이트)의 칸 c 가 가리키던 선수를
 *  그 책의 새 4보기 순서에서 다시 찾아 그 칸으로 옮깁니다(본인을 고른 표는 새 보기에 없어 뺍니다).
 *  예) 도란의 책 3번(쇼메이커) → 새 보기 [카나비·쇼메이커·스매쉬·딜라이트]의 2번.
 *  주차마다 한 번만(플래그 키) 돌고, 서버 프로세스당 한 번만 시도합니다. */
let p5FixedOnce = false;
async function bpollFixPlayerWeek(week, idx) {
  if (idx !== BPOLL_PLAYER_IDX) return 0;
  if (!store.setNX) return 0;
  let got = false;
  try { got = await store.setNX('dk:cheer:bpollfix:' + week, '1', 60 * 86400); } catch (e) { return 0; }
  if (!got) return 0;
  let raw = {};
  try { raw = await store.hgetall(KEYS.bpoll(week)); } catch (e) { return 0; }
  let moved = 0;
  const fields = Object.keys(raw || {});
  for (let fi = 0; fi < fields.length; fi++) {
    const k = fields[fi];
    const m = /^p:([a-z]+):(\d)$/.exec(k);
    if (!m) continue;
    const player = m[1];
    const chip = Number(m[2]);
    if (!isPlayer(player) || !(chip >= 1 && chip <= PLAYERS.length)) continue;
    const n = Math.max(0, Number(raw[k]) || 0);
    if (n <= 0) continue;
    const chosen = PLAYERS[chip - 1];
    const next = bpollPlayerOpts(player).indexOf(chosen) + 1;   /* 0 = 본인이라 새 보기에 없음 */
    if (next === chip) continue;
    for (let i = 0; i < n; i++) {
      try { await store.hincrby(KEYS.bpoll(week), k, -1); } catch (e) {}
      try { await store.hincrby(KEYS.bpoll(week), String(chip), -1); } catch (e) {}
      if (next) {
        try { await store.hincrby(KEYS.bpoll(week), 'p:' + player + ':' + next, 1); } catch (e) {}
        try { await store.hincrby(KEYS.bpoll(week), String(next), 1); } catch (e) {}
      }
      moved++;
    }
    try { await store.hdel(KEYS.bpoll(week), k); } catch (e) {}
  }
  return moved;
}

/* 이번 주 팬 앙케이트 — 그 선수의 표 수 · 내가 그 선수에게 고른 칸
 *  v3.51.1 — player 를 주면 그 선수 표만 셉니다(팬 화면 book=1).
 *  player 가 없으면(옛 앱·관리자 호환) 주차 전체 합계를 옛 모양 그대로 돌려줍니다. */
async function bpollState(deviceHash, ms, player) {
  const week = weekKey(ms);
  const idx = bpollIdx(ms);
  const opts = bpollOpts(idx);
  const key = isPlayer(player) ? String(player) : '';
  if (!p5FixedOnce) {
    p5FixedOnce = true;
    try { await bpollFixPlayerWeek(week, idx); } catch (e) { /* 보정을 못 해도 조회는 그대로 */ }
  }
  let raw = {};
  try { raw = await store.hgetall(KEYS.bpoll(week)); } catch (e) { raw = {}; }
  const counts = [];
  for (let i = 0; i < opts; i++) counts.push(0);
  Object.keys(raw || {}).forEach(function (k) {
    let i = -1;
    if (key) {
      const m = /^p:([a-z]+):(\d)$/.exec(k);   /* 그 선수의 표만 — 다른 선수·미지정은 세지 않음 */
      if (!m || m[1] !== key) return;
      i = Number(m[2]) - 1;
    } else {
      i = Number(k) - 1;                       /* 숫자 칸 = 주차 전체 합계 */
    }
    if (i >= 0 && i < opts) counts[i] = Math.max(0, Number(raw[k]) || 0);
  });
  let mine = 0;
  if (deviceHash) {
    const m = await bpollMineRaw(week, deviceHash);
    mine = Number(m.byPlayer[key]) || 0;
  }
  const total = counts.reduce(function (a, b) { return a + b; }, 0);
  return {
    week: week, idx: idx, opts: opts, player: key || null,
    /* P5 — 이 선수의 책에서 그릴 보기(본인 제외 4명 · PLAYERS 순서). 다른 문항은 null. */
    options: idx === BPOLL_PLAYER_IDX && key ? bpollPlayerOpts(key) : null,
    counts: counts, total: total, mine: mine
  };
}

async function bpollVote(input) {
  const chip = Number(input.chip);
  const opts = bpollOpts(bpollIdx());
  if (!(chip >= 1 && chip <= opts)) return { ok: false, error: 'chip', status: 400 };
  /* 앱이 지금 고른 선수를 함께 보냅니다. 옛 앱(선수 없음)은 주차 합계에만 들어가고
   * 선수별 집계에서는 관리자의 '미지정'으로 남습니다. */
  const player = isPlayer(input.player) ? String(input.player) : '';
  const deviceHash = input.deviceHash || hash('anon-device');
  const week = weekKey();
  /* 보정은 어떤 쓰기(투표)보다 먼저 — 새 4보기 표를 옛 5보기 표로 착각하지 않게 */
  if (!p5FixedOnce) {
    p5FixedOnce = true;
    try { await bpollFixPlayerWeek(week, bpollIdx()); } catch (e) {}
  }
  const mineKey = KEYS.bpollMine(week, deviceHash);
  const mine = await bpollMineRaw(week, deviceHash);
  const prev = Number(mine.byPlayer[player]) || 0;

  /* v3.51.1 — v3.48.0 이전 한 표('chip'·'player')는 그 선수의 'p:{선수}' 로 옮겨 적습니다.
   * 옮기지 않으면 그 선수의 표를 나중에 바꿀 때 이전 표를 못 내려 표가 하나 더 쌓입니다. */
  if (mine.legacy.player && mine.legacy.chip >= 1 && mine.legacy.chip <= opts && !mine.byPlayer[mine.legacy.player]) {
    try { await store.hset(mineKey, 'p:' + mine.legacy.player, String(mine.legacy.chip)); } catch (e) {}
    mine.byPlayer[mine.legacy.player] = mine.legacy.chip;
  }

  const same = prev === chip;
  if (!same) {
    /* 이전 표 내리기 — 그 선수의 이전 칸만 지웁니다(다른 선수의 표는 그대로). */
    if (prev >= 1 && prev <= opts) {
      try { await store.hincrby(KEYS.bpoll(week), String(prev), -1); } catch (e) { /* 합계를 못 내려도 새 표는 남깁니다 */ }
      if (player) { try { await store.hincrby(KEYS.bpoll(week), 'p:' + player + ':' + prev, -1); } catch (e) {} }
    }
    await store.hincrby(KEYS.bpoll(week), String(chip), 1);
    if (player) { try { await store.hincrby(KEYS.bpoll(week), 'p:' + player + ':' + chip, 1); } catch (e) {} }
    if (player) await store.hset(mineKey, 'p:' + player, String(chip));
    else { await store.hset(mineKey, 'chip', String(chip)); await store.hset(mineKey, 'player', ''); }
    /* 이 기기의 표 기록은 8일 뒤 자동 삭제(다음 주에 새 키) — Redis 일 때만 TTL 을 겁니다 */
    if (store.durable && store.durable()) {
      try { await store.cmd(['EXPIRE', mineKey, String(8 * 86400)]); } catch (e) {}
    }
  }
  const poll = await bpollState(deviceHash, null, player);
  return { ok: true, poll: poll, player: player || null, counted: !same };
}

/* 책에 담긴 한마디 — 관리자 내보내기(bookList)에서만 씁니다.
 * v3.50.0 — 앱 메시지북 탭에서 이 목록 섹션을 없애, bookPage 는 더 이상 부르지 않습니다
 * (책을 열 때마다 zrevrange+hmget 으로 최대 60건을 훑던 Redis 명령이 사라집니다). */
async function bookEntries(player, limit) {
  const rows = await store.zrevrange(KEYS.fresh(player), 0, BOOK_SCAN - 1);
  const ids = rows.map(function (r) { return r.member; });
  if (!ids.length) return [];
  const raws = await store.hmget(KEYS.rec(player), ids);
  const out = [];
  raws.forEach(function (raw) {
    if (!raw || out.length >= (limit || 30)) return;
    let rec = null;
    try { rec = JSON.parse(raw); } catch (e) { return; }
    if (!rec || rec.player !== player) return;
    if (!bookEligible(rec)) return;
    out.push({
      id: rec.id,
      player: player,
      nick: rec.nick || null,
      text: rec.text,
      ts: rec.ts,
      lang: rec.lang || 'ko',
      kind: normKind(rec.kind),
      song: rec.kind === 'song' && rec.song ? rec.song : null,
      bookType: rec.bookConsent && BOOK_TYPES.indexOf(rec.bookType) > -1 ? rec.bookType : null
    });
  });
  return out;
}

/* 메시지북 첫 화면 — 입덕 계기 · 이번 주 팬 앙케이트
 * v3.50.0 — '책에 담길 한마디' 섹션을 앱에서 빼면서 entries/total 조회를 생략합니다
 * (책을 열 때마다 돌던 zrevrange+hmget 제거 → Upstash 명령 수 절약). */
async function bookPage(input) {
  const player = String(input.player || '');
  if (!isPlayer(player)) return { ok: false, error: 'player', status: 400 };
  const [stories, stTotal, poll, firstImp, map] = await Promise.all([
    storyList(player, 20),
    storyTotal(player),
    bpollState(input.deviceHash, null, player),
    firstImpState(input.deviceHash, 20),
    /* v3.52.0 — 04 팬들이 모으는 맛집 지도(선수와 상관없이 같은 목록) */
    mapState(input.deviceHash)
  ]);
  return {
    ok: true,
    player: player,
    week: poll.week,
    poll: {
      idx: poll.idx, opts: poll.opts, counts: poll.counts, total: poll.total, mine: poll.mine,
      player: poll.player, options: poll.options
    },
    stories: stories,
    storyTotal: stTotal,
    firstImp: firstImp.items,
    firstImpCounts: firstImp.counts,
    firstImpTotal: firstImp.total,
    firstImpMine: firstImp.mine,
    /* v3.52.0 ④ 맛집 지도 — items(예시 카드 먼저) · counts(구역별) · total · mine(가볼래요) */
    map: map
  };
}

/* v3.61.0 ?book=1&lite=poll — 응원·질문 화면의 '이번 주 팬 앙케이트' 카드만 제목으로 부를 때
 *  입덕 계기·03·04 목록까지 읽지 않고 이번 주 표 집계만 돌려줍니다(Upstash 명령 수 절약). */
async function bookPoll(input) {
  const player = String(input.player || '');
  if (!isPlayer(player)) return { ok: false, error: 'player', status: 400 };
  const poll = await bpollState(input.deviceHash, null, player);
  return {
    ok: true,
    player: player,
    week: poll.week,
    poll: {
      idx: poll.idx, opts: poll.opts, counts: poll.counts, total: poll.total, mine: poll.mine,
      player: poll.player, options: poll.options
    }
  };
}

module.exports = {
  BADGES,
  PLAYERS, PLAYER_NAME, LANGS, BOOK_TYPES, REASONS, REACT_KINDS,
  NICK_MAX, TEXT_MAX, DETAIL_MAX, PAGE, PAGE_MAX, COOLDOWN_SEC, REPORT_HIDE_AT,
  ANNIV_WINDOW, DEBUT_UNTIL, REACT_IP_MAX, NOTICE_VERSION,
  isPlayer, hash, kstDate, clean, dayDiff,
  questionOf, chipCounts, chipsMine, questionState, annivInfo, annivAll, react, reactState, brief,
  noticeVersionOf, noticeOk, bookEligible,
  checkNick, checkText, checkReason, normLang,
  create, page, counts, heart, report, reportList, resolve, bookList, daily, qmap, songTop, translate,
  vote, authorUpdate, opExclude,
  normKind, parseSong, splitArtistTitle, splitTitleReason, songOf, songFields, songText, normSongKey,
  SONG_MAX, SONG_ARTIST_MAX, SONG_TITLE_MAX, SONG_REASON_MAX, KINDS,
  publicItem,
  /* v3.46.0 메시지북 · 플레이리스트 */
  weekKey, bpollIdx, createStory, storyList, storyTotal, bpollState, bpollVote, bookEntries, bookPage, bookPoll,
  /* v3.51.0 메시지북 ③ 첫인상 vs 현인상 */
  createFirstImp, firstImpList, firstImpAll, firstImpTotal, firstImpState, firstImpHeart, firstImpHide,
  /* v3.51.3 관리자 — 03 첫인상 관리(목록·책에 담기) · 신고가 코너를 넘어 글을 찾음 */
  fiAdminItem, firstImpRows, firstImpAdminList, firstImpFind, firstImpBookToggle, readAnyRecord,
  FI_MAX, checkLine,
  /* v3.48.0 관리자 — 입덕 계기 관리 · 앙케이트 선수별 집계 */
  storyAdminItem, storyAdminList, storyCounterAll, storyFind, storyHide, storyBookToggle,
  bpollIdxOfWeek, weekStart, weekEnd, bpollWeek, bpollAdmin,
  /* v3.51.1 — P5 보기(본인 제외 4명) */
  BPOLL_PLAYER_IDX, bpollPlayerOpts,
  /* v3.52.0 ④ 팬들이 모으는 맛집 지도 · 본문 실제 언어 판별 */
  MAP_AREAS, MAP_NAME_MAX, MAP_MENU_MAX, MAP_MENU_COUNT, MAP_NOTE_MAX, MAP_SEED,
  mapState, mapRows, mapCounts, mapRead, mapFind, createMap, mapLike, mapItem, mapNameKey, guessLang,
  mapAdminList, mapAdminHide, mapAdminDelete,
  /* v3.64.0 — 기계번역 다듬기(관리자 덮어쓰기 · 고정 교정) */
  trOverride, trOverrideDel, trOverrideList, TR_FIX
};
