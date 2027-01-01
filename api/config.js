/* /api/config — 프론트가 쓰는 공개 설정값 + (관리자 PIN 이 있을 때만) 대시보드 집계 + 관리자 전용 동작
 *
 *  GET  : 설정·크론 요약 + 대시보드 집계
 *         - playerStats   : 선수별 솔랭/인게임 알림 구독 기기 수 (개인정보 없이 숫자만)
 *         - langStats     : 언어별 구독 기기 수 (기록이 없는 기기는 unknown)
 *         - daily/dailyDelta/dailyHistory : 오늘 증감 + 최근 7일 구독자 기록
 *         - banner        : 메인 화면 한 줄 공지
 *         - bstageVote    : 2026 b.stage Awards 대상 본선 · 도란 순위/득표 (10분 자동 갱신)
 *         - heartChoiceVote: 최애돌셀럽 2026 Heart Choice Awards · 도란·스매시 순위/득표 (10분 자동 갱신 · v3.67.32 · secondVotes v3.67.40)
 *         - androidApp    : 안드로이드 앱 최신 버전·APK 다운로드 주소 (v3.67.36 · 구버전 앱에만 업데이트 팝업)
 *  v3.67.54 — 🗳️ 진행 중 투표 3종 추가(빠짐 없이): ① 최애돌셀럽 2026 Heart Choice Awards 대상 투표(하트픽 113 · 도란 · 12-31 00:00~01-13 23:30 · 서버 heartGrandVote) ② b.stage+ b+PICK [내 최애를 소개합니다] 막내편(스매쉬 1위 · 12-31 10:00~01-13 23:55 · 서버 bstageMengnaeVote) ③ 최애돌셀럽 스포츠스타 실시간 랭킹(5인 · 매일 00:00~23:30 자정 초기화 상시 · 서버 sportStarVote)
 *  v3.67.53 — 앱: 🎉 2027 새해 인사 팝업(#nyPop · 6인 콜라주 사진 2048×1708 · 시그널 민트) · 진입 팝업 체인 마지막 순서(… → mvNoticePop → nyPop) · KST 2027-01-01 00:00:00 ~ 2027-01-03 23:59:59 3일간만 노출 · 닫기(✕·닫기·배경·Esc) 이번 세션만 · 오늘 하루 보지 않기 → dk.signal.ny.hide = KST 날짜 · 10개국어 8키 · sw v187
 *  v3.67.52 — 앱: 🎥 멀티뷰 탭 출시 안내 팝업(#mvNoticePop · 미리보기 카드형 · 5인 타일 미리보기 · 시그널 민트) · 진입 팝업 체인 마지막 순서(… → aramNoticePop → mvNoticePop) · 닫기 버전당 1회(dk.signal.mvnotice.seen=mv-26752) · 멀티뷰 보러 가기 → switchTab('multiview') · 10개국어 · sw v186
 *  v3.67.51 — 앱: 🎥 멀티뷰 탭(영상 ↔ 경기로그 사이, 7탭) — 지금 켜진 5인 SOOP 방송을 한 화면에: SOOP 공식 임베드(play.sooplive.com/{station}/{broadNo}/embed) · /api/live 에 broadNo 추가(새 함수 없이 필드만) · 모바일 2분할/1인 크게·LIVE 칩·45초 자동 갱신·하단 전환 바 / PC 바둑판 2×2/하나 크게·LIVE 도크·오른쪽 안내 패널(크롬 확장 준비 중·비교표·오프라인 알림) · 치지직은 예외 fallback(새 창 카드) · 10개국어 · sw v185
 *  v3.67.50 — 앱: ⏰ 팬 서포트 마감 1시간 전 재노출 팝업(SUPPORTS 의 fund·messagebook·fanart 를 KST 23:59 마감으로 보고 0 < 남은시간 ≤ 60분이면 재노출 · 쇼메이커 9주년은 모금·팬아트·사진 통합 문구 1회 · dk.signal.supPop.lastHour 구간당 1회 · '오늘 하루 보지 않기' 무시 · 2.5초 뒤 + 15초 간격 + visibilitychange · 다른 팝업 있으면 다음 틱) · 10개국어 · sw v184
 *  v3.67.49 — 앱: 🏟️ 아레나 OP.GG형 v2(목록 카드 등수·팀·증강·아이템 · 18인 상세 6팀 등수순 아코디언 · 2줄 62px 행) · api/_lib/arena.js(증강·팀 표) · Match-V5 요약 v2 캐시(아레나) · 10개국어 · sw v183
 *  v3.67.48 — 앱: 🏟️ 아레나 3v3(queueId 1700/1710/1740/1750) 배지·알림·전적 연동 — 홈 인게임 카드 🏟️ 아레나 3v3 배지·'시작 알림만 제공' 안내·18인 보기(6팀×3인)·Flee 스펠 아이콘 정상화 · 푸시·알림함 '아레나 3v3' + 본문 '시작 알림만 제공' · 전적·기록 🏟️ 아레나 필터·배지 · 경기로그 참가자 ARENA · /api/solo?arena=1(dk:arena:live_log) · 10개국어 · sw v182
 *  v3.67.47 — 앱: 자동 번역 오역 긴급 수정('Fighting Doran' → '도란과 싸우기' 직역 교정 · e스포츠·팬덤 용어집 확장 · 언어 태그가 실제 언어와 다를 때 본문 언어로 번역) · 메시지북 01 입덕 계기 자동번역 연결(Summer- 등 외국어 글) · 03 첫인상 수동 🌐 버튼 · 04 맛집 지도 한 줄 평 번역 · 번역 캐시 버전 갱신(서버 v36747 · 기기 v2) · 10개국어 · sw v181
 *  v3.67.46 — 앱: 🎁 쇼메이커 9주년 서포트 기간 연장(주최자 공지 12.21): 메시지북 ~12.22(1일) · 팬아트·사진 ~12.28(7일 · 폼 마감 후 이메일) · 서포트 팝업·캘린더에 팬아트·사진 줄·안내 · 데뷔 기념 태그 마감 동기화 · 10개국어 · sw v179
 *  v3.67.45 — 앱: ❄️ 칼바람 나락 업데이트 공지 팝업(#aramNoticePop · A안 전적·기록 미리보기 카드형 · 얼음파랑 포인트 · 360×640 축소 · 화이트 테마) · 진입 팝업 체인 마지막 순서(wkPop → supPop → votePop → upPop → apkUpPop → apkLaunchPop → aramNoticePop) · 닫기 버전당 1회/다시 보지 않기 영구 · 전적·기록 바로가기 · 10개국어 · sw v178
 *  v3.67.44 — ❄️ 증강 칼바람(ARAM: Mayhem · queue 2400) 인게임 기반 리플레이 연동: check.js 가 인게임 감지 시 dk:aram:live_log 에 경기 번호·챔피언 기록, 종료 시 endTs·durationSec · /api/solo?aram=1 이 Match-V5 queue 450 목록과 병합(종료 판만 · 중복은 Match-V5 우선) · 10개국어
 *  v3.67.43 — 앱: 전적·기록 > 솔로랭크 ❄️ 칼바람 표시 1안(모드 필터 전체·솔랭·❄️ 칼바람 + 모든 행 모드 배지 + /api/solo?aram=1 120초 캐시) · 리플레이 선수 6칩 줄바꿈 · 영상 탭 필터 칩 줄바꿈 · 개수 배지 replayAll 동기화 · 10개국어
 *  v3.67.42 — 안드로이드 앱 v1.0.2(versionCode 11): 알림 챔피언 아이콘 APK 내장 + 다운로드 타임아웃·재시도 · WebView 흰 화면 복구 · sw v175
 *  v3.67.41 — 푸시·지난 알림함·화면의 '(부계정)' 등 역할 라벨 제거 (5인 전원 · 10개국어 · 계정은 Riot ID만) · 옛 알림 기록 제목 정리
 *  v3.67.40 — 앱: 최애돌셀럽 '1위·2위와 표 차이' 칩 (이름·1위 표수 없이 차이만 · 10개국어) + API heartChoiceVote.secondVotes
 *  v3.67.39 — 앱: ❄️ 칼바람 나락(ARAM) 리플레이 표시(모드 필터 칩 · 카드 모드 배지 · KDA) + GET /api/solo?aram=1 + 색인 mode/kda
 *  v3.67.38 — 앱: 게임 디벨롭 오늘의 시나리오·내 최고 기록 고스트·돌발 상황 토글 + 팬 응원 3단 통합(💬 응원·플리 | 📋 자유게시판 | 📖 메시지북 · 상단 필터 칩)
 *  v3.67.37 — 앱: 안드로이드 모바일 웹 접속자용 앱 출시 안내 팝업 (#apkLaunchPop · APK 3단계 설치 안내 · 10개국어)
 *  v3.67.36 — 앱: 안드로이드 구버전(v1.0.1 미만) 업데이트 안내 팝업 (#apkUpPop · 24시간 스누즈 · 10개국어)
 *  v3.67.35 — FCM data-only 전환 + 안드로이드 알림 챔피언 썸네일(icon→setLargeIcon · image→BigPictureStyle)
 *         - 앱: 홈 인게임 카드 v2(v3.67.34)를 되돌려 v3.67.33 디자인으로 복원
 *  v3.67.33 — 앱: b.stage 대상 본선 마감 1시간 전·30분 전 팝업/배지 강조
 *         - notifRecent   : 🔔 지난 알림함(팬 공개 · 30일 보관 중 최근 120건 · 종류·제목·시각만, 발송 수치 없음)
 *
 *  GET + 관리자 (X-Admin-Pin 헤더 = 관리자 PIN SHA-256) 만 내려가는 값 — 공개 응답에는 키 자체가 없습니다.
 *         - pushLog       : 최근 실제 발송 10건 (dk:pushlog · 최대 15건 보관, 성공/실패/410 건수 포함)
 *         - pushStats     : 최근 7일 날짜별 발송 성공/실패/410 + 합계·도달률 (dk:pushstats)
 *         - subAudit      : 만료(410) 정리 이력 최근 3건 (dk:sub-audit)
 *         - schedule      : 예약 발송 목록 (dk:push-schedule · 아직 보내지 않은 문구)
 *         - popStats      : 진입 팝업 노출/클릭/숨김 집계 (dk:pop:{KST 날짜} · 오늘/어제 · 언어별 byLang·untracked · langTrackingSince · api/_lib/pop.js)
 *                           + v3.32.0 폼별 클릭 byKind(입금폼·메시지북·원문 X)와 최근 7일 week(팝업별·합계)
 *         - check.lastRun : 마지막 점검 상세(발송·정리 건수, 선수별 수집 상태)
 *         · 응답의 admin:true/false 로 어느 쪽인지 알 수 있습니다.
 *
 *  POST : 관리자 전용 (X-Admin-Pin 헤더 = 관리자 PIN SHA-256)
 *         { action: 'runCheck' }                     점검 1회 실행 (api/check.js 의 runCheck)
 *         { action: 'setBanner', text, enabled }      한 줄 공지 저장 (dk:banner)
 *         { action: 'setBstageVote', rank, pct, votes, updatedAt, totalVotes }
 *                                                    b.stage 본선 순위 수기 저장 (dk:bstage-vote-final)
 *         { action: 'broadcast', title, body, image }  전체 구독자에게 알림 발송 (image: 선택, https 주소만)
 *         { action: 'schedulePush', at, title, body }  예약 발송 등록 (dk:push-schedule)
 *         { action: 'cancelPush', id }                 예약 발송 취소
 *         { action: 'statsBackfill', entries, dry }    최근 7일 구독자 기록의 빈 날짜(null)만 채우기 (dk:stats:daily)
 *                                                      entries=[{date:'YYYY-MM-DD', total}] · 이미 값이 있는 날은 덮어쓰지 않음
 *
 *  ※ 모든 집계는 숫자만 내려갑니다. endpoint·keys·기기 정보는 응답에 넣지 않습니다.
 */
const { json, header, readBody } = require('./_lib/http');
const store = require('./_lib/store');
const push = require('./_lib/push');
const pushlog = require('./_lib/pushlog');
const subslog = require('./_lib/subslog');
const schedule = require('./_lib/schedule');
const notiflog = require('./_lib/notiflog');
const adminlog = require('./_lib/adminlog');
const pop = require('./_lib/pop');
const survey = require('./_lib/survey');
const accountsLib = require('./_lib/accounts');
const stats = require('./_lib/stats');
const subsmeta = require('./_lib/subsmeta');
const subidx = require('./_lib/subidx');
const riot = require('./_lib/riot');
const { PLAYERS } = require('./_lib/players');

const VERSION = '3.67.54';
/* v3.67.36 — 안드로이드 앱(APK) 최신 버전 안내. 앱은 이 값과 DKAndroid.getAppVersion()을 비교해
 * 구버전일 때만 업데이트 팝업을 띄웁니다. 웹·iOS·최신 버전에는 노출되지 않습니다. */
const ANDROID_APP = {
  latestVersion: '1.0.2',
  downloadUrl: 'https://github.com/schl410-hub/dk-radar/releases/download/apk-v1.0.2/dk-signal.apk'
};
const SUBS_KEY = 'dk:subs';
const BANNER_KEY = 'dk:banner';
const BSTAGE_KEY = 'dk:bstage-vote-final';
const HEART_KEY = 'dk:heart-choice-vote';
const DAILY_KEY = stats.KEY;
const KEEP_LOG = 10;
const BANNER_MAX = 120;
const PUSH_TITLE_MAX = 60;
const PUSH_BODY_MAX = 160;

/* 관리자 PIN(4자리)의 SHA-256 — admin.js 의 잠금 해시와 같은 값입니다.
 * 배포 때 ADMIN_PIN_HASH 환경변수를 주면 그 값이 우선합니다. */
const PIN_HASH = String(process.env.ADMIN_PIN_HASH || '98cbd8bfd02876a7aabefc23e9cf760528b125688f06290512bef47d40c1fc45').toLowerCase();

/* CORS — 관리자 앱은 메인 사이트와 다른 도메인의 독립 PWA 라서,
 * 브라우저가 보내는 GET·POST·OPTIONS(preflight)에 이 오리진들만 허용합니다.
 *   · 기본: 독립 관리자 앱(dk-signal-admin.vercel.app) · 메인 앱(dk-signal.vercel.app)
 *   · ADMIN_ORIGINS 환경변수(쉼표 구분)로 도메인을 바꾸거나 추가할 수 있습니다.
 *   · Vercel 배포가 아닌 로컬 개발(127.0.0.1·localhost)은 포트와 무관하게 허용합니다. */
const ADMIN_ORIGINS = String(process.env.ADMIN_ORIGINS || 'https://dk-signal-admin.vercel.app,https://dk-signal.vercel.app')
  .split(',')
  .map(function (s) { return s.trim().replace(/\/+$/, ''); })
  .filter(Boolean);

function isLocalDev(origin) {
  if (process.env.VERCEL) return false;
  return /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin);
}

function corsHeaders(req) {
  const origin = String(header(req, 'origin') || '').trim().replace(/\/+$/, '');
  const allowed = !!origin && (ADMIN_ORIGINS.indexOf(origin) > -1 || isLocalDev(origin));
  const h = { 'Vary': 'Origin' };
  if (allowed) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    h['Access-Control-Allow-Headers'] = 'Content-Type, X-Admin-Pin';
    h['Access-Control-Max-Age'] = '86400';
  }
  return h;
}

function safeEqual(a, b) {
  const x = String(a || '');
  const y = String(b || '');
  if (!x || x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

function adminOk(req) {
  const given = String(header(req, 'x-admin-pin') || '').trim().toLowerCase();
  return /^[0-9a-f]{64}$/.test(given) && safeEqual(given, PIN_HASH);
}

function cleanText(value, max) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);
}

/* v3.67.18 — 알림 큰 사진(image) 주소는 https 만 받습니다(빈 값·다른 형식이면 사진 없이 보냄). */
function cleanImage(value) {
  const s = String(value == null ? '' : value).trim();
  return (/^https:\/\/[^\s"'<>]+$/i.test(s) && s.length <= 600) ? s : '';
}

/* 선수 PUUID — solo.js·check.js 와 같은 계정 단위 캐시(api/_lib/accounts.js)를 그대로 씁니다. */
async function riotPuuid(player) {
  const { activeAccount } = require('./_lib/players');
  const acct = activeAccount(player) || { riotId: player.riotId, region: 'KR' };
  return accountsLib.puuidFor(acct);
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

async function loadSubs() {
  try {
    const subs = await store.getJSON(SUBS_KEY);
    return Array.isArray(subs) ? subs : [];
  } catch (e) { return []; }
}

/* 선수별 알림 구독 기기 수 — 키·endpoint 는 보지 않고 prefs 만 셉니다.
 *  v3.67.4 — 이제 구독자 목록(dk:subs) 대신 저장 요약(dk:subs:meta)을 씁니다.
 *  (앱을 열 때마다 0.6MB 를 읽던 자리입니다. 숫자는 같게 나옵니다.) */
function playerStats(counts) {
  const src = counts || {};
  return PLAYERS.map(function (p) {
    const row = src[p.key] || {};
    return { key: p.key, name: p.nameKo, pos: p.posKo, solo: Number(row.solo) || 0, ingame: Number(row.ingame) || 0 };
  });
}

/* ───────────── 🗳️ 2026 b.stage Awards 대상 본선 · 도란 ─────────────
 * 본선(결선)은 2026-12-11 10:00 ~ 12-20 23:59 KST · 후보 12인 · poll 6b1ac05787fdb52864f0147f.
 * b.stage+ 는 로그인 없이도 순위를 JSON 으로 내려주는 공개 엔드포인트가 있습니다.
 *   GET /svc/ranking-poll/api/v1/polls/{pollId}/candidates
 *   → { totalCount, totalPollCount, candidates: { content: [{ rank, id, title, subTitle, pollCount, percentage }] } }
 * Referer·User-Agent 를 요구하고, 도란 후보 id 는 pollId 와 다른 값이라 이름(title 'Doran')으로 찾습니다.
 * 앱이 열 때마다 부르지 않도록 Redis(dk:bstage-vote-final)에 10분 캐시로 담아 두고,
 * 캐시가 낡았을 때만 b.stage+ 를 4초 타임아웃으로 확인합니다.
 * 본선이 끝난 뒤(2026-12-20 23:59 KST)나 확인에 실패하면 마지막 저장값을 그대로 씁니다. */
const BSTAGE_POLL_ID = '6b1ac05787fdb52864f0147f';
const BSTAGE_API = 'https://bstageplus.com/svc/ranking-poll/api/v1/polls/' + BSTAGE_POLL_ID + '/candidates?size=999';
const BSTAGE_REFERER = 'https://bstageplus.com/ranking/' + BSTAGE_POLL_ID + '?tab=candidate';
const BSTAGE_TTL = 10 * 60 * 1000;                       /* 10분 — 이 안에서는 저장값을 그대로 */
const BSTAGE_END = Date.parse('2026-12-20T23:59:59+09:00'); /* 본선 마감 뒤에는 실시간 확인을 멈춤 */
const BSTAGE_DEFAULT = {
  rank: 1, pct: 97.8, votes: 6844, totalVotes: 6995, updatedAt: '12.11 10:20', ts: 0
};

/* KST 'MM.DD HH:mm' — 앱이 '12.01 18:57 집계'로 그대로 씁니다. */
function kstStamp(date) {
  const d = new Date(date.getTime() + 9 * 3600 * 1000);
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  return p2(d.getUTCMonth() + 1) + '.' + p2(d.getUTCDate()) + ' ' + p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes());
}

/* 저장값·응답값을 공개 필드로 정리합니다. 값이 없거나 망가졌으면 기본값(최신 확인값). */
function publicBstageVote(raw) {
  const b = raw && typeof raw === 'object' ? raw : {};
  const rank = Number(b.rank);
  const pct = Number(b.pct);
  const votes = Number(b.votes);
  const total = Number(b.totalVotes);
  if (!Number.isFinite(rank) || rank < 1 || !Number.isFinite(pct) || !Number.isFinite(votes) || votes < 0) {
    return Object.assign({}, BSTAGE_DEFAULT);
  }
  return {
    rank: Math.round(rank),
    pct: Math.round(pct * 10) / 10,
    votes: Math.round(votes),
    totalVotes: Number.isFinite(total) && total > 0 ? Math.round(total) : 0,
    updatedAt: b.updatedAt ? String(b.updatedAt).slice(0, 20) : BSTAGE_DEFAULT.updatedAt,
    ts: Number.isFinite(Number(b.ts)) ? Number(b.ts) : 0
  };
}

/* b.stage+ 공개 JSON 에서 도란 한 줄만 뽑습니다. 실패하면 null. */
async function fetchBstageVote() {
  const ac = new AbortController();
  const timer = setTimeout(function () { ac.abort(); }, 4000);
  try {
    const res = await fetch(BSTAGE_API, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Mobile Safari/537.36',
        'Accept': 'application/json',
        'Referer': BSTAGE_REFERER
      },
      signal: ac.signal
    });
    if (!res.ok) return null;
    const data = await res.json();
    const list = data && data.candidates && Array.isArray(data.candidates.content) ? data.candidates.content : [];
    /* 도란 후보 id 는 pollId 와 다른 값(...179)이라 이름으로 찾습니다. */
    const hit = list.filter(function (c) {
      return c && String(c.title || '').trim().toLowerCase() === 'doran';
    })[0];
    if (!hit) return null;
    const rank = Number(hit.rank);
    const pct = Number(hit.percentage);
    const votes = Number(hit.pollCount);
    if (!Number.isFinite(rank) || rank < 1 || !Number.isFinite(pct) || !Number.isFinite(votes)) return null;
    const total = Number(data.totalPollCount);
    return {
      rank: Math.round(rank),
      pct: Math.round(pct * 10) / 10,
      votes: Math.max(0, Math.round(votes)),
      totalVotes: Number.isFinite(total) && total > 0 ? Math.round(total) : 0,
      updatedAt: kstStamp(new Date()),
      ts: Date.now()
    };
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/* 캐시가 10분 안이면 저장값, 아니면 b.stage+ 확인 → 성공하면 저장. 실패·마감 뒤에는 마지막 값. */
async function ensureBstageVote(raw) {
  const stored = publicBstageVote(raw);
  const storedTs = Number(raw && raw.ts);
  const fresh = Number.isFinite(storedTs) && storedTs > 0 && (Date.now() - storedTs) < BSTAGE_TTL;
  if (fresh) return stored;
  if (!Number.isFinite(BSTAGE_END) || Date.now() >= BSTAGE_END) return stored;
  const live = await fetchBstageVote();
  if (live) {
    try { await store.setJSON(BSTAGE_KEY, live); } catch (e) { /* 저장 실패해도 응답은 새 값으로 */ }
    return publicBstageVote(live);
  }
  return stored;
}

/* ───────────── 🗳️ 2026-12-21~24 최애돌셀럽 2026 Heart Choice Awards · 도란 · 스매시 ─────────────
 * 공식 페이지(themepick 212)는 로그인 없이 후보 15명의 득표를 JSON 으로 내려줍니다.
 *   GET https://www.myloveactor.com/api/v1/themepick/212/
 *   → { begin_at, expired_at, objects: [{ id, title, subtitle, vote }] }  (vote = 누적 득표수)
 * 도란 id 2652 · 스매시 id 2663. 15명 득표 내림차순으로 두 후보의 순위·득표율과
 * 전체 득표수(totalVotes)·1위 득표수(topVotes)·2위 표수(secondVotes, v3.67.40)를 계산해 앱의 heartChoiceVote 로 내려줍니다.
 * b.stage 와 같이 Redis(dk:heart-choice-vote)에 10분 캐시로 담고, 캐시가 낡았을 때만 확인합니다.
 * · 투표 시작(12.21 00:00 KST) 전과 마감(12.24 23:59 KST) 뒤에는 외부 API 를 부르지 않습니다.
 * · 외부 API 오류·타임아웃·전원 0표 응답이면 마지막 유효 캐시를 그대로 유지합니다
 *   (0표·0위로 덮어쓰지 않음). 유효한 값이 아직 없으면 null 을 내려보내고 앱은 기본값을 씁니다.
 * · b.stage 본선(12.20 23:59)이 끝난 뒤에는 ensureBstageVote 가 외부 호출을 멈추므로
 *   12-21 이후 /api/config 의 외부 확인은 이 최애돌셀럽 한 곳만 남습니다. */
const HEART_API = 'https://www.myloveactor.com/api/v1/themepick/212/';
const HEART_TTL = 10 * 60 * 1000;                       /* 10분 — 이 안에서는 저장값을 그대로 */
const HEART_START = Date.parse('2026-12-21T00:00:00+09:00');
const HEART_END = Date.parse('2026-12-24T23:59:59+09:00');
const HEART_IDS = [{ key: 'doran', id: 2652 }, { key: 'smash', id: 2663 }];

/* 저장값·응답값을 공개 필드로 정리합니다. 값이 없거나 망가졌으면 null. */
function publicHeartChoiceVote(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const list = Array.isArray(raw.cands) ? raw.cands : [];
  if (!list.length) return null;
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const c = list[i] || {};
    const key = String(c.key || '');
    const rank = Number(c.rank);
    const votes = Number(c.votes);
    const pct = Number(c.pct);
    if (!key || !Number.isFinite(rank) || rank < 1 || !Number.isFinite(votes) || votes < 0 || !Number.isFinite(pct) || pct < 0) return null;
    out.push({ key: key, rank: Math.round(rank), votes: Math.round(votes), pct: Math.round(pct * 10) / 10 });
  }
  const totalVotes = Number(raw.totalVotes);
  const topVotes = Number(raw.topVotes);
  if (!Number.isFinite(totalVotes) || totalVotes <= 0) return null;
  if (!Number.isFinite(topVotes) || topVotes <= 0) return null;
  const secondVotes = Number(raw.secondVotes);
  const result = {
    cands: out,
    totalVotes: Math.round(totalVotes),
    topVotes: Math.round(topVotes),
    updatedAt: raw.updatedAt ? String(raw.updatedAt).slice(0, 20) : '',
    ts: Number.isFinite(Number(raw.ts)) ? Number(raw.ts) : 0
  };
  /* v3.67.40 — 2위 표수(secondVotes). 예전 캐시에는 없으므로 값이 있을 때만 내려줍니다. */
  if (Number.isFinite(secondVotes) && secondVotes >= 0 && secondVotes <= topVotes) result.secondVotes = Math.round(secondVotes);
  return result;
}

/* themepick 212 JSON → 도란·스매시 두 후보와 전체·1위 득표수. 실패·0표면 null. */
async function fetchHeartChoiceVote() {
  const ac = new AbortController();
  const timer = setTimeout(function () { ac.abort(); }, 4000);
  try {
    const res = await fetch(HEART_API, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Mobile Safari/537.36',
        'Accept': 'application/json'
      },
      signal: ac.signal
    });
    if (!res.ok) return null;
    const data = await res.json();
    const objs = data && Array.isArray(data.objects) ? data.objects : null;
    if (!objs || !objs.length) return null;
    const rows = [];
    for (let i = 0; i < objs.length; i++) {
      const o = objs[i] || {};
      const id = Number(o.id);
      const vote = Number(o.vote);
      if (!Number.isFinite(id) || !Number.isFinite(vote) || vote < 0) return null;
      rows.push({ id: id, votes: Math.round(vote) });
    }
    let total = 0, top = 0;
    for (let i = 0; i < rows.length; i++) {
      total += rows[i].votes;
      if (rows[i].votes > top) top = rows[i].votes;
    }
    /* 투표 시작 직후처럼 전원 0표면 아직 유효한 집계가 아닙니다 — 캐시를 0으로 덮지 않습니다. */
    if (total <= 0 || top <= 0) return null;
    /* v3.67.40 — 15명 후보를 득표 내림차순으로 정렬했을 때 2위의 표수(동률 1위가 여럿이면 2위 = 1위와 같은 값). */
    let second = 0;
    if (rows.length > 1) {
      const sorted = rows.slice().sort(function (a, b) { return b.votes - a.votes; });
      second = sorted[1].votes;
    }
    const cands = [];
    for (let k = 0; k < HEART_IDS.length; k++) {
      const target = rows.filter(function (r) { return r.id === HEART_IDS[k].id; })[0];
      if (!target) return null;
      /* 동률이면 같은 순위(공동 순위) — 1 + 나보다 많이 받은 후보 수 */
      let better = 0;
      for (let j = 0; j < rows.length; j++) if (rows[j].votes > target.votes) better++;
      cands.push({
        key: HEART_IDS[k].key,
        rank: better + 1,
        votes: target.votes,
        pct: Math.round(target.votes / total * 1000) / 10
      });
    }
    return { cands: cands, totalVotes: total, topVotes: top, secondVotes: second, updatedAt: kstStamp(new Date()), ts: Date.now() };
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/* 캐시가 10분 안이면 저장값, 아니면 공식 페이지 확인 → 성공하면 저장.
 * 시작 전·마감 뒤·실패에는 마지막 유효 캐시 그대로(없으면 null). */
async function ensureHeartChoiceVote(raw) {
  const stored = publicHeartChoiceVote(raw);
  const storedTs = Number(raw && raw.ts);
  const fresh = stored && Number.isFinite(storedTs) && storedTs > 0 && (Date.now() - storedTs) < HEART_TTL;
  if (fresh) return stored;
  if (!Number.isFinite(HEART_START) || !Number.isFinite(HEART_END)) return stored;
  if (Date.now() < HEART_START || Date.now() >= HEART_END) return stored;
  const live = await fetchHeartChoiceVote();
  if (live) {
    try { await store.setJSON(HEART_KEY, live); } catch (e) { /* 저장 실패해도 응답은 새 값으로 */ }
    return publicHeartChoiceVote(live);
  }
  return stored;
}

/* ───────────── 🗳️ 2026-12-31~2027-01-13 최애돌셀럽 2026 Heart Choice Awards 대상 투표 · 도란 ─────────────
 * 부문 투표(테마픽 212 · heartChoiceVote)가 끝나고 12-31 00:00 부터 진행하는 '대상 투표'는 하트픽 113 입니다.
 *   GET https://www.myloveactor.com/api/v1/heartpick/113/
 *   → { object: { begin_at, end_at, heartpick_idols: [{ id, title, subtitle, vote }] } }  (vote = 받은 하트 수 · 후보 12명)
 * 도란 id 102048 · 2026-12-31 00:00 ~ 2027-01-13 23:30 KST · 발표 2027-01-14 12:00.
 * themepick 과 같은 모양(cands·totalVotes·topVotes·secondVotes·updatedAt)으로 내려 앱의 하트 카드가 그대로 그립니다.
 * Redis(dk:heart-grand-vote) 10분 캐시 · 시작 전·마감 뒤에는 외부 호출 없음 · 실패하면 마지막 유효 캐시 유지. */
const HEART_GRAND_API = 'https://www.myloveactor.com/api/v1/heartpick/113/';
const HEART_GRAND_KEY = 'dk:heart-grand-vote';
const HEART_GRAND_TTL = 10 * 60 * 1000;
const HEART_GRAND_START = Date.parse('2026-12-31T00:00:00+09:00');
const HEART_GRAND_END = Date.parse('2027-01-13T23:30:00+09:00');
const HEART_GRAND_IDS = [{ key: 'doran', id: 102048 }];

async function fetchHeartGrandVote() {
  const ac = new AbortController();
  const timer = setTimeout(function () { ac.abort(); }, 4000);
  try {
    const res = await fetch(HEART_GRAND_API, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Mobile Safari/537.36',
        'Accept': 'application/json'
      },
      signal: ac.signal
    });
    if (!res.ok) return null;
    const data = await res.json();
    const objs = data && data.object && Array.isArray(data.object.heartpick_idols) ? data.object.heartpick_idols : null;
    if (!objs || !objs.length) return null;
    const rows = [];
    for (let i = 0; i < objs.length; i++) {
      const o = objs[i] || {};
      /* v3.67.54 — 하트픽 행의 id(1584…)는 후보 id 가 아니라 행 번호입니다. 후보 id 는 idol_id(도란 102048). */
      const id = Number(o.idol_id != null ? o.idol_id : o.id);
      const vote = Number(o.vote);
      if (!Number.isFinite(id) || !Number.isFinite(vote) || vote < 0) return null;
      rows.push({ id: id, votes: Math.round(vote) });
    }
    let total = 0, top = 0;
    for (let i = 0; i < rows.length; i++) {
      total += rows[i].votes;
      if (rows[i].votes > top) top = rows[i].votes;
    }
    if (total <= 0 || top <= 0) return null;
    let second = 0;
    if (rows.length > 1) {
      const sorted = rows.slice().sort(function (a, b) { return b.votes - a.votes; });
      second = sorted[1].votes;
    }
    const cands = [];
    for (let k = 0; k < HEART_GRAND_IDS.length; k++) {
      const target = rows.filter(function (r) { return r.id === HEART_GRAND_IDS[k].id; })[0];
      if (!target) return null;
      let better = 0;
      for (let j = 0; j < rows.length; j++) if (rows[j].votes > target.votes) better++;
      cands.push({
        key: HEART_GRAND_IDS[k].key,
        rank: better + 1,
        votes: target.votes,
        pct: Math.round(target.votes / total * 1000) / 10
      });
    }
    return { cands: cands, totalVotes: total, topVotes: top, secondVotes: second, updatedAt: kstStamp(new Date()), ts: Date.now() };
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function ensureHeartGrandVote(raw) {
  const stored = publicHeartChoiceVote(raw);
  const storedTs = Number(raw && raw.ts);
  const fresh = stored && Number.isFinite(storedTs) && storedTs > 0 && (Date.now() - storedTs) < HEART_GRAND_TTL;
  if (fresh) return stored;
  if (!Number.isFinite(HEART_GRAND_START) || !Number.isFinite(HEART_GRAND_END)) return stored;
  if (Date.now() < HEART_GRAND_START || Date.now() >= HEART_GRAND_END) return stored;
  const live = await fetchHeartGrandVote();
  if (live) {
    try { await store.setJSON(HEART_GRAND_KEY, live); } catch (e) { /* 저장 실패해도 응답은 새 값으로 */ }
    return publicHeartChoiceVote(live);
  }
  return stored;
}

/* ───────────── 🗳️ 2026-12-31~2027-01-13 b.stage+ b+PICK [내 최애를 소개합니다] 막내편 · 스매쉬 ─────────────
 * poll 6b3491787895d86f04790d00 · 후보 13명 · 2026-12-31 10:00 ~ 2027-01-13 23:55 KST.
 * b+PICK 은 매일 투표권을 받아 투표하고, 1위에게는 비스테이지 공식 SNS 콘텐츠가 발행됩니다.
 * b.stage Awards(도란)와 같은 공개 JSON(candidates) 구조 — 이름 'SMASH' 로 찾습니다.
 * Redis(dk:bstage-mengnae-vote) 10분 캐시 · 시작 전·마감 뒤 외부 호출 없음. */
const BSTAGE_MENGNAE_POLL_ID = '6b3491787895d86f04790d00';
const BSTAGE_MENGNAE_KEY = 'dk:bstage-mengnae-vote';
const BSTAGE_MENGNAE_API = 'https://bstageplus.com/svc/ranking-poll/api/v1/polls/' + BSTAGE_MENGNAE_POLL_ID + '/candidates?size=999';
const BSTAGE_MENGNAE_REFERER = 'https://bstageplus.com/ranking/' + BSTAGE_MENGNAE_POLL_ID + '?tab=candidate';
const BSTAGE_MENGNAE_TTL = 10 * 60 * 1000;
const BSTAGE_MENGNAE_START = Date.parse('2026-12-31T10:00:00+09:00');
const BSTAGE_MENGNAE_END = Date.parse('2027-01-13T23:55:00+09:00');

async function fetchBstageMengnaeVote() {
  const ac = new AbortController();
  const timer = setTimeout(function () { ac.abort(); }, 4000);
  try {
    const res = await fetch(BSTAGE_MENGNAE_API, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Mobile Safari/537.36',
        'Accept': 'application/json',
        'Referer': BSTAGE_MENGNAE_REFERER
      },
      signal: ac.signal
    });
    if (!res.ok) return null;
    const data = await res.json();
    const list = data && data.candidates && Array.isArray(data.candidates.content) ? data.candidates.content : [];
    const hit = list.filter(function (c) {
      return c && String(c.title || '').trim().toLowerCase() === 'smash';
    })[0];
    if (!hit) return null;
    const rank = Number(hit.rank);
    const pct = Number(hit.percentage);
    const votes = Number(hit.pollCount);
    if (!Number.isFinite(rank) || rank < 1 || !Number.isFinite(pct) || !Number.isFinite(votes)) return null;
    const total = Number(data.totalPollCount);
    return {
      rank: Math.round(rank),
      pct: Math.round(pct * 10) / 10,
      votes: Math.max(0, Math.round(votes)),
      totalVotes: Number.isFinite(total) && total > 0 ? Math.round(total) : 0,
      updatedAt: kstStamp(new Date()),
      ts: Date.now()
    };
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function ensureBstageMengnaeVote(raw) {
  const stored = (raw && typeof raw === 'object' && Number.isFinite(Number(raw.rank)) && Number(raw.rank) >= 1) ? {
    rank: Math.round(Number(raw.rank)),
    pct: Math.round((Number(raw.pct) || 0) * 10) / 10,
    votes: Math.max(0, Math.round(Number(raw.votes) || 0)),
    totalVotes: Math.max(0, Math.round(Number(raw.totalVotes) || 0)),
    updatedAt: raw.updatedAt ? String(raw.updatedAt).slice(0, 20) : '',
    ts: Number.isFinite(Number(raw.ts)) ? Number(raw.ts) : 0
  } : null;
  const storedTs = stored ? stored.ts : 0;
  const fresh = stored && storedTs > 0 && (Date.now() - storedTs) < BSTAGE_MENGNAE_TTL;
  if (fresh) return stored;
  if (!Number.isFinite(BSTAGE_MENGNAE_START) || !Number.isFinite(BSTAGE_MENGNAE_END)) return stored;
  if (Date.now() < BSTAGE_MENGNAE_START || Date.now() >= BSTAGE_MENGNAE_END) return stored;
  const live = await fetchBstageMengnaeVote();
  if (live) {
    try { await store.setJSON(BSTAGE_MENGNAE_KEY, live); } catch (e) { /* 저장 실패해도 응답은 새 값으로 */ }
    return live;
  }
  return stored;
}

/* ───────────── 🗳️ 최애돌셀럽 스포츠스타 실시간 랭킹 (지금 셀럽 순위) · 5인 ─────────────
 * 공개 JSON GET https://www.myloveactor.com/hub/api/v1/idols/?chart_code=PR_P_0
 *   → objects[{ id, name, heart }] 25명 (heart = 오늘 받은 하트 · 매일 00:00 KST 초기화, 23:30 마감)
 *   도란 102048 · 카나비 102351 · 딜라이트 102353 · 쇼메이커 102356 · 스매시 102357.
 * 재시작·매일 반복되는 상시 투표라 기간 제한 없이 10분 캐시로 갱신합니다.
 * 앱의 하트 카드(sportStarVote)가 그대로 그립니다. */
const SPORTSTAR_API = 'https://www.myloveactor.com/hub/api/v1/idols/?chart_code=PR_P_0&offset=0&limit=80';
const SPORTSTAR_KEY = 'dk:sport-star-vote';
const SPORTSTAR_TTL = 10 * 60 * 1000;
const SPORTSTAR_IDS = [
  { key: 'doran', id: 102048 },
  { key: 'kanavi', id: 102351 },
  { key: 'delight', id: 102353 },
  { key: 'showmaker', id: 102356 },
  { key: 'smash', id: 102357 }
];

async function fetchSportStarVote() {
  const ac = new AbortController();
  const timer = setTimeout(function () { ac.abort(); }, 4000);
  try {
    const res = await fetch(SPORTSTAR_API, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',
        'Accept': 'application/json, text/plain, */*',
        'Accept-Language': 'ko-KR,ko;q=0.9',
        'Referer': 'https://www.myloveactor.com/idols?locale=ko',
        'Origin': 'https://www.myloveactor.com'
      },
      signal: ac.signal
    });
    if (!res.ok) return null;
    const data = await res.json();
    const objs = data && Array.isArray(data.objects) ? data.objects : null;
    if (!objs || !objs.length) return null;
    /* v3.67.54 — 공식 웹 순위표처럼 목록 순서(내림차순)를 그대로 등수로 씁니다(0표 동률도 20·21·23·24위로 표시). */
    const rows = [];
    for (let i = 0; i < objs.length; i++) {
      const o = objs[i] || {};
      const id = Number(o.id);
      const heart = Number(o.heart);
      if (!Number.isFinite(id) || !Number.isFinite(heart) || heart < 0) return null;
      rows.push({ id: id, votes: Math.round(heart), rank: i + 1 });
    }
    let total = 0, top = 0;
    for (let i = 0; i < rows.length; i++) {
      total += rows[i].votes;
      if (rows[i].votes > top) top = rows[i].votes;
    }
    if (total <= 0 || top <= 0) return null;
    let second = 0;
    if (rows.length > 1) {
      const sorted = rows.slice().sort(function (a, b) { return b.votes - a.votes; });
      second = sorted[1].votes;
    }
    const cands = [];
    for (let k = 0; k < SPORTSTAR_IDS.length; k++) {
      const target = rows.filter(function (r) { return r.id === SPORTSTAR_IDS[k].id; })[0];
      if (!target) return null;
      cands.push({
        key: SPORTSTAR_IDS[k].key,
        rank: target.rank,
        votes: target.votes,
        pct: Math.round(target.votes / total * 1000) / 10
      });
    }
    return { cands: cands, totalVotes: total, topVotes: top, secondVotes: second, updatedAt: kstStamp(new Date()), ts: Date.now() };
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function ensureSportStarVote(raw) {
  const stored = publicHeartChoiceVote(raw);
  const storedTs = Number(raw && raw.ts);
  const fresh = stored && Number.isFinite(storedTs) && storedTs > 0 && (Date.now() - storedTs) < SPORTSTAR_TTL;
  if (fresh) return stored;
  const live = await fetchSportStarVote();
  if (live) {
    try { await store.setJSON(SPORTSTAR_KEY, live); } catch (e) { /* 저장 실패해도 응답은 새 값으로 */ }
    return publicHeartChoiceVote(live);
  }
  return stored;
}

function publicBanner(raw) {
  const b = raw && typeof raw === 'object' ? raw : {};
  const text = cleanText(b.text, BANNER_MAX);
  return {
    enabled: !!b.enabled && !!text,
    text: text,
    updatedAt: b.updatedAt ? String(b.updatedAt) : null
  };
}

module.exports = async function handler(req, res) {
  const cors = corsHeaders(req);
  const originAllowed = !!cors['Access-Control-Allow-Origin'];

  /* cross-origin preflight — 허용된 관리자 오리진에만 CORS 헤더를 답합니다 */
  if (req.method === 'OPTIONS') return json(res, 204, {}, cors);
  if (req.method === 'POST') return handlePost(req, res, cors, originAllowed);

  /* v3.24.1 — 발송 성공/실패·도달률 같은 운영 수치는 관리자 PIN(X-Admin-Pin)이 맞을 때만 내려갑니다.
   * 팬 앱은 공개 값(설정·공지·지난 알림)만 쓰고, 없어진 키를 읽는 곳이 없습니다. */
  const isAdmin = adminOk(req);

  /* v2.9 운영 활동 로그 — 관리자 PIN 확인 뒤에만. `?log=1&days=7&kind=all&q=...`
   * config 폴링(60초)에는 싣지 않고, 운영 탭을 열 때만 따로 부릅니다. */
  const qs = new URL(req.url || '/', 'http://local').searchParams;
  if (qs.get('log')) {
    if (!isAdmin) return json(res, 401, { ok: false, error: 'pin_required' }, cors);
    const out = await adminlog.list({
      days: qs.get('days'), kind: qs.get('kind'), q: qs.get('q'), limit: qs.get('limit')
    });
    return json(res, 200, out, cors);
  }

  let last = null;
  let metaRaw = null;
  let dailyRaw = null;
  let logRaw = null;
  let bannerRaw = null;
  let bstageRaw = null;
  let heartRaw = null;
  let heartGrandRaw = null;
  let bstageMengnaeRaw = null;
  let sportStarRaw = null;
  let statsRaw = null;
  let auditRaw = null;
  let scheduleRaw = null;
  let notifRaw = null;
  try {
    /* v3.67.4 — dk:subs(구독자 목록, 약 0.6MB) 대신 요약(dk:subs:meta, 약 1KB)을 읽습니다.
     *  앱을 열 때마다 0.6MB 를 내려받던 자리라 대역폭이 가장 크게 줄어드는 곳입니다.
     *  숫자(playerStats·langStats·subs breakdown)는 저장할 때 계산해 둔 요약에서 그대로 나옵니다. */
    const rows = await store.getJSONMany([
      'dk:lastcheck', subsmeta.META_KEY, DAILY_KEY, pushlog.KEY, BANNER_KEY, BSTAGE_KEY,
      pushlog.STATS_KEY, subslog.KEY, schedule.KEY, notiflog.KEY, HEART_KEY,
      HEART_GRAND_KEY, BSTAGE_MENGNAE_KEY, SPORTSTAR_KEY
    ]);
    last = rows[0];
    metaRaw = rows[1];
    dailyRaw = rows[2];
    logRaw = rows[3];
    bannerRaw = rows[4];
    bstageRaw = rows[5];
    statsRaw = rows[6];
    auditRaw = rows[7];
    scheduleRaw = rows[8];
    notifRaw = rows[9];
    heartRaw = rows[10];
    heartGrandRaw = rows[11];
    bstageMengnaeRaw = rows[12];
    sportStarRaw = rows[13];
  } catch (e) { /* 저장소가 없으면 아래 기본값으로 */ }

  /* 요약에 집계(byPlayer·byLang)가 없으면(이번 배포 직후 첫 호출) 한 번만 목록으로 만들고 저장합니다.
   *  그 뒤로는 요약만 읽습니다. 저장에 실패해도 이번 응답은 계산한 값으로 내려갑니다.
   *  목록을 읽지 못한 경우(저장소 오류)에는 요약을 덮어쓰지 않습니다 — 숫자 0 으로 지워지면 안 되니깐요. */
  let meta = metaRaw;
  if (!subsmeta.hasStats(meta)) {
    let subs = null;
    try {
      const list = await store.getJSON(SUBS_KEY);
      subs = Array.isArray(list) ? list : [];
    } catch (e) { subs = null; }
    if (subs) {
      meta = subsmeta.of(subs);
      try { await store.setJSON(subsmeta.META_KEY, meta); } catch (e) { /* 다음 호출에 다시 시도 */ }
    } else if (!meta) {
      meta = {};
    }
  }

  const total = Number(meta && meta.total) || 0;

  const players = playerStats(subsmeta.playerCounts(meta));
  const langs = subsmeta.langCounts(meta);
  const breakdown = {
    total: total,
    official: Math.max(0, Math.round(Number(meta && meta.official) || 0)),
    live: Math.max(0, Math.round(Number(meta && meta.live) || 0)),
    notice: Math.max(0, Math.round(Number(meta && meta.notice) || 0)),
    solo: Math.max(0, Math.round(Number(meta && meta.solo) || 0))
  };

  /* 구독자 오늘 증감·최근 7일 기록 — MGET 으로 이미 읽은 값을 그대로 씁니다(추가 명령 없음).
   *  v3.67.4 이전에는 ensureBaseline 이 같은 키를 한 번 더 읽어 명령이 1개 더 나갔습니다. */
  let daily = null;
  try { daily = stats.build(dailyRaw, stats.kstDate(), total); } catch (e) { daily = null; }
  if (!daily) {
    const today = stats.kstDate();
    daily = { date: today, baseline: total, current: total, delta: 0, history: [] };
  }

  const log = Array.isArray(logRaw) ? logRaw : [];

  /* v3.67.54 — 새 투표 3종 실시간 집계(10분 캐시). 셋을 함께 확인해 응답 지연을 줄입니다. */
  const [heartGrandLive, bstageMengnaeLive, sportStarLive] = await Promise.all([
    ensureHeartGrandVote(heartGrandRaw),
    ensureBstageMengnaeVote(bstageMengnaeRaw),
    ensureSportStarVote(sportStarRaw)
  ]);

  /* 팬 공개 값 — 여기에는 발송 성공/실패·도달률·정리 건수가 하나도 들어가지 않습니다. */
  const out = {
    ok: true,
    admin: isAdmin,
    version: VERSION,    serverTime: new Date().toISOString(),
    official: { source: 'lolesports' },
    solo: { source: process.env.RIOT_API_KEY ? 'riot' : 'snapshot' },
    push: {
      /* v3.67.29 — 웹 푸시(VAPID) 또는 안드로이드 앱 FCM 서비스 계정이 있으면 ready */
      ready: push.ready(),
      fcm: push.fcmReady(),
      publicKey: push.publicKey() || ''
    },
    store: {
      backend: store.backend(),
      durable: store.durable()
    },
    check: {
      secret: !!process.env.CHECK_SECRET
    },
    subsTotal: total,
    subs: breakdown,
    playerStats: players,
    langStats: langs,
    /* v3.24.1 지난 알림함 — 팬이 앱에서 다시 보는 알림입니다(서버 보관 30일 · 최근 120건).
     * 앱은 15건씩 먼저 보여 주고 「이전 알림 더보기」로 이어 그립니다.
     * notiflog 가 비어 있는 첫 배포에는 예전 발송 기록(pushlog · 최근 15건)에서 kind·제목·시각만 되살리고,
     * 새 기록이 쌓이면 그보다 오래된 pushlog 기록만 뒤에 이어 붙여 목록이 끊기지 않게 합니다.
     * 발송 성공/실패 수치는 여기 담기지 않습니다(관리자 앱 전용). */
    notifRecent: (function () {
      const list = notiflog.listFrom(notifRaw, notiflog.DAYS);
      const old = notiflog.fromPushLog(log, notiflog.DAYS);
      if (!list.length) return old;
      const oldest = list.length ? Date.parse(list[list.length - 1].at) : 0;
      const tail = old.filter(function (e) { return Date.parse(e.at) < oldest; });
      return list.concat(tail).slice(0, notiflog.MAX);
    })(),
    daily: { date: daily.date, baseline: daily.baseline, current: daily.current, delta: daily.delta },
    dailyDelta: daily.delta,
    dailyHistory: daily.history,
    banner: publicBanner(bannerRaw),
    bstageVote: await ensureBstageVote(bstageRaw),
    /* v3.67.32 — 최애돌셀럽 2026 Heart Choice Awards (도란·스매시) · 유효한 집계가 없으면 null */
    heartChoiceVote: await ensureHeartChoiceVote(heartRaw),
    /* v3.67.54 — 최애돌셀럽 2026 Heart Choice Awards 대상 투표(하트픽 113 · 도란) · b.stage+ b+PICK 막내편(스매쉬) · 최애돌셀럽 스포츠스타 실시간 랭킹(5인) */
    heartGrandVote: await heartGrandLive,
    bstageMengnaeVote: await bstageMengnaeLive,
    sportStarVote: await sportStarLive,
    /* v3.67.36 — 안드로이드 앱 최신 버전·다운로드 주소 (공개 값) */
    androidApp: ANDROID_APP
  };

  /* 관리자 v2 — 7일 발송 성공률·410 추세, 만료 정리 이력, 예약 발송 목록, 마지막 점검 상세.
   * PIN 이 확인된 요청에만 붙입니다 (위 MGET 값 그대로, 추가 명령 없음). */
  if (isAdmin) {
    out.pushLog = log.filter(function (r) { return r && r.at; }).slice(0, KEEP_LOG).map(pushlog.clean);
    out.pushStats = pushlog.buildStats(statsRaw, 7);
    out.subAudit = subslog.listFrom(auditRaw, 3);
    out.schedule = schedule.listFrom(scheduleRaw);
    out.check.lastRun = last && last.at ? last : null;
    /* v3.27.0 팝업 집계 — 서포트·투표 팝업의 오늘/어제 노출(open)·클릭(click)·숨김(hide).
     * 어제 기록이 없으면 yesterday 는 null 입니다(0으로 채우지 않음). 공개 응답에는 없습니다. */
    try { out.popStats = await pop.stats(); } catch (e) { out.popStats = null; }
    /* v3.38.0 30초 팬 설문 — 열림/완료·완료율·Q1~Q3 막대·번역 체감·자유 의견·언어 분포.
     * PIN 이 확인된 응답에만 붙습니다(공개 응답에는 없음). */
    try { out.surveyStats = await survey.aggregate(); } catch (e) { out.surveyStats = null; }
  }

  return json(res, 200, out, originAllowed ? cors : {});
};

/* ───────────── 관리자 전용 POST ───────────── */

/* 제목 비교용 정규화 — 띄어쓰기·문장부호 차이는 같은 문구로 봅니다. */
function normTitle(t) {
  return String(t || '').toLowerCase().replace(/[\s·….,!?~'"()\[\]-]+/g, '').trim();
}

/* v2.9 중복 발송 검사 — 같은 제목이 24시간 안에 발송됐거나 같은 시각대에 예약돼 있으면 알려 줍니다.
 * 화면 경고만으로는 다른 기기·새로고침에서 막을 수 없어서 서버가 같은 기준으로 다시 확인합니다. */
async function dupPush(title, atIso) {
  const key = normTitle(title);
  if (!key) return null;
  const now = Date.now();
  const windowMs = 24 * 3600 * 1000;
  let sentList = [];
  try { sentList = await pushlog.recent(15); } catch (e) { sentList = []; }
  for (let i = 0; i < sentList.length; i++) {
    const r = sentList[i];
    const t = Date.parse(r && r.at);
    if (!Number.isFinite(t) || now - t > windowMs) continue;
    if (normTitle(r.title) === key) return { source: 'sent', at: r.at, title: r.title, type: r.type };
  }
  /* 지난 알림함(30일 · 120건)도 확인 — pushlog 15건 밖의 발송까지 24시간 안이면 잡습니다. */
  try {
    const notifRaw2 = await store.getJSON(notiflog.KEY);
    const recent = notiflog.listFrom(notifRaw2, 2);
    for (let i = 0; i < recent.length; i++) {
      const r = recent[i];
      const t = Date.parse(r && r.at);
      if (!Number.isFinite(t) || now - t > windowMs) continue;
      if (normTitle(r.title) === key) return { source: 'sent', at: r.at, title: r.title, type: r.kind };
    }
  } catch (e) { /* 알림함을 못 읽으면 pushlog 만으로 판단 */ }
  /* 예약 목록 — 같은 제목이 새 예약 시각과 24시간 안에 잡혀 있으면 중복 */
  const at = Date.parse(atIso);
  if (Number.isFinite(at)) {
    let list = [];
    try { list = await schedule.list(); } catch (e) { list = []; }
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      const t = Date.parse(r && r.at);
      if (!Number.isFinite(t)) continue;
      if (Math.abs(t - at) > windowMs) continue;
      if (normTitle(r.title) === key) return { source: 'schedule', at: r.at, title: r.title, type: 'schedule' };
    }
  }
  return null;
}

async function handlePost(req, res, cors, originAllowed) {
  /* 허용 목록에 없는 오리진이 보낸 POST 는 PIN 검사 전에 끊습니다.
   * 브라우저의 cross-origin POST 는 항상 Origin 을 붙이므로, Origin 이 없을 때(서버·도구)만
   * PIN 검사로 넘어갑니다. */
  const send = function (status, payload) { return json(res, status, payload, cors); };

  const origin = String(header(req, 'origin') || '').trim();
  if (origin && !originAllowed) {
    return send(403, {
      ok: false, error: 'forbidden_origin',
      message: '허용되지 않은 도메인에서 온 요청이에요.'
    }, cors);
  }

  const body = (await readBody(req)) || {};
  if (!adminOk(req)) {
    return send(401, {
      ok: false, error: 'pin_required',
      message: '관리자 PIN 확인이 필요해요. 잠근 뒤 PIN 으로 다시 열어 주세요.'
    }, cors);
  }

  const action = String(body.action || '');

  /* v2.9 화면이 남기는 내보내기·설정 기록 — 서버가 아는 종류만 받습니다. */
  if (action === 'log') {
    const kind = String(body.kind || '');
    if (kind !== 'export' && kind !== 'setting') {
      return send(400, { ok: false, error: 'kind', message: '기록할 수 없는 종류예요.' });
    }
    const row = await adminlog.add({
      kind: kind, title: String(body.title || '').slice(0, 90),
      detail: String(body.detail || '').slice(0, 240), tags: body.tags
    });
    return send(200, { ok: true, action: 'log', item: row });
  }

  if (action === 'surveyHide') {
    /* 30초 설문 Q4 자유 의견 숨김/복구 — 되돌릴 수 있습니다. */
    const out = await survey.hide(body.id, body.hidden !== false);
    if (!out.ok) {
      const msg = out.error === 'not_found' ? '그 의견을 찾지 못했어요.'
        : out.error === 'ambiguous_id' ? '같은 ID 의견이 둘 이상이에요. 새로고침 뒤 다시 시도해 주세요.'
        : out.error === 'bad_id' ? '의견 ID 를 확인해 주세요.'
        : '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.';
      return send(out.error === 'store_error' ? 503 : 404, { ok: false, error: out.error, message: msg });
    }
    try {
      await adminlog.add({
        kind: 'setting', title: '설문 의견 ' + (out.hidden ? '숨김' : '복구'),
        detail: '의견 ' + out.id, tags: [out.hidden ? '숨김' : '복구']
      });
    } catch (e) {}
    return send(200, { ok: true, action: 'surveyHide', id: out.id, hidden: out.hidden });
  }

  if (action === 'runCheck') {
    const only = ['official', 'solo', 'live', 'ingame', 'notices'].indexOf(body.only) > -1 ? body.only : '';
    try {
      const hits = await store.incr('dk:admin:runcheck', 15);
      if (hits > 1) {
        return send(429, { ok: false, error: 'too_many_requests', message: '점검은 15초에 한 번만 실행할 수 있어요.' });
      }
    } catch (e) { /* 저장소가 없으면 중복 방지만 건너뜁니다 */ }
    try {
      const summary = await require('./check').runCheck({
        dry: body.dry === true || body.dry === 1,
        only: only,
        force: true   /* 관리자 화면의 '지금 바로 점검'은 주기 제한을 무시하고 전부 확인합니다. */
      });
      try {
        await adminlog.add({
          kind: 'system', title: '전체 점검 실행' + (only ? ' · ' + only : ''),
          detail: (summary.tookMs != null ? summary.tookMs + 'ms · ' : '') + '푸시 ' + (summary.pushed || 0) + '건 · 대상 ' + ((summary.targets && summary.targets.total) || 0) + '명',
          tags: [summary.dry ? '미리보기' : '정상']
        });
      } catch (e) {}
      return send(200, {
        ok: true, action: 'runCheck',
        tookMs: summary.tookMs, pushed: summary.pushed,
        targets: (summary.targets && summary.targets.total) || 0, targetsBy: summary.targets,
        daily: summary.daily, summary: summary
      });
    } catch (e) {
      return send(500, { ok: false, error: 'check_failed', message: String((e && e.message) || e).slice(0, 200) });
    }
  }

  if (action === 'setBanner') {
    const text = cleanText(body.text, BANNER_MAX);
    const enabled = body.enabled !== false && !!text;
    const banner = { enabled: enabled, text: text, updatedAt: new Date().toISOString() };
    try { await store.setJSON(BANNER_KEY, banner); } catch (e) {
      return send(503, { ok: false, error: 'store_error', message: '공지를 저장하지 못했어요.' });
    }
    try {
      await adminlog.add({
        kind: 'setting', title: '한 줄 공지 저장 · ' + (enabled ? '표시 ON' : '표시 OFF'),
        detail: text ? '"' + text + '"' : '문구 없음', tags: [enabled ? 'ON' : 'OFF']
      });
    } catch (e) {}
    return send(200, { ok: true, action: 'setBanner', banner: publicBanner(banner) });
  }

  if (action === 'setBstageVote') {
    const rank = Number(body.rank);
    const pct = Number(body.pct);
    const votes = Number(body.votes);
    const totalVotes = Number(body.totalVotes);
    const bad = [];
    if (!Number.isFinite(rank) || rank < 1 || rank > 99) bad.push('rank');
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) bad.push('pct');
    if (!Number.isFinite(votes) || votes < 0) bad.push('votes');
    if (!Number.isFinite(totalVotes) || totalVotes < 0) bad.push('totalVotes');
    if (bad.length) {
      return send(400, { ok: false, error: 'invalid', message: '순위·득표율·득표수를 다시 확인해 주세요.', fields: bad });
    }
    const bstageVote = {
      rank: Math.round(rank),
      pct: Math.round(pct * 10) / 10,
      votes: Math.round(votes),
      totalVotes: Math.round(totalVotes),
      updatedAt: cleanText(body.updatedAt, 20) || kstStamp(new Date()),
      ts: Date.now()
    };
    try { await store.setJSON(BSTAGE_KEY, bstageVote); } catch (e) {
      return send(503, { ok: false, error: 'store_error', message: '순위를 저장하지 못했어요.' });
    }
    return send(200, { ok: true, action: 'setBstageVote', bstageVote: publicBstageVote(bstageVote) });
  }

  /* ── 지난 알림 복구용(관리자 전용 · 2026-12-02) ──
   *  riotProbe : 한 선수의 Match-V5 경기 ID 목록을 기간·큐 제한 없이 읽습니다(쓰기 없음).
   *  notifBackfill : 복구한 알림을 dk:notif:recent 에 반영합니다(dry 면 미리보기만).
   *  두 동작 모두 PIN 확인을 거친 뒤에만 실행됩니다. */
  if (action === 'riotProbe') {
    if (!riot.hasKey()) return send(200, { ok: false, error: 'no_key', message: 'RIOT_API_KEY 가 없어요.' });
    const player = PLAYERS.filter(function (p) { return p.key === String(body.player || '').toLowerCase(); })[0];
    if (!player) return send(400, { ok: false, error: 'bad_player' });
    const from = Math.max(0, Number(body.from) || 0);
    const to = Math.max(0, Number(body.to) || 0);
    if (!from || !to) return send(400, { ok: false, error: 'bad_range', message: 'from·to(epoch 초)가 필요해요.' });
    try {
      const puuid = await riotPuuid(player);
      const ids = await riot.matchIds(puuid, Math.min(100, Number(body.count) || 100), 0, {
        queueId: '', startTime: from, endTime: to
      });
      return send(200, { ok: true, action: 'riotProbe', player: player.key, from: from, to: to, ids: ids, count: ids.length });
    } catch (e) {
      return send(200, { ok: false, error: 'riot_error', status: (e && e.status) || 0, message: String((e && e.message) || e).slice(0, 160) });
    }
  }

  if (action === 'notifBackfill') {
    const rawEntries = Array.isArray(body.entries) ? body.entries.slice(0, 60) : [];
    const rawRemove = Array.isArray(body.remove) ? body.remove.slice(0, 60) : [];
    if (!rawEntries.length && !rawRemove.length) {
      return send(400, { ok: false, error: 'empty', message: '반영할 알림이 없어요.' });
    }
    let current = [];
    let pushRaw = null;
    try { current = (await store.getJSON(notiflog.KEY)) || []; } catch (e) { current = []; }
    try { pushRaw = await store.getJSON(pushlog.KEY); } catch (e) { pushRaw = null; }
    const entries = rawEntries.map(notiflog.clean);
    const drop = {};
    rawRemove.concat(entries.map(function (e) { return e.id; })).forEach(function (id) { drop[String(id)] = 1; });
    let next = (Array.isArray(current) ? current : []).filter(function (e) { return e && !drop[String(e.id)]; });
    next = entries.concat(next);
    next.sort(function (a, b) { return Date.parse(b.at) - Date.parse(a.at); });
    next = next.slice(0, notiflog.MAX);
    if (body.dry === true || body.dry === 1) {
      return send(200, {
        ok: true, action: 'notifBackfill', dry: true,
        backup: { notifRaw: current.slice(0, notiflog.MAX), pushlogRaw: pushRaw },
        proposed: notiflog.listFrom(next, notiflog.DAYS)
      });
    }
    try {
      await store.setJSON(notiflog.KEY, next, notiflog.DAYS * 24 * 3600);
    } catch (e) {
      return send(503, { ok: false, error: 'store_error', message: '지난 알림을 저장하지 못했어요.' });
    }
    return send(200, {
      ok: true, action: 'notifBackfill', dry: false,
      written: entries.length, removed: rawRemove.length,
      notifRecent: notiflog.listFrom(next, notiflog.DAYS)
    });
  }

  if (action === 'broadcast') {
    const title = cleanText(body.title, PUSH_TITLE_MAX);
    const text = cleanText(body.body, PUSH_BODY_MAX);
    const image = cleanImage(body.image);
    if (!title || !text) {
      return send(400, { ok: false, error: 'empty', message: '제목과 내용을 모두 입력해 주세요.' });
    }
    /* v2.9 — 같은 제목을 24시간 안에 또 보내려 하면 화면 경고 전에 서버가 먼저 막습니다.
     * 관리자가 확인하고 `force:true` 로 다시 보내면 그때 실제로 발송합니다.
     * (중복 경고는 발송이 아니므로 20초 제한을 쓰지 않아 바로 '그래도 보내기'가 됩니다.) */
    const force = body.force === true || body.force === 1;
    const dup = force ? null : await dupPush(title, '');
    if (dup) {
      return send(409, {
        ok: false, error: 'duplicate_push',
        message: '"' + title + '" 같은 제목이 24시간 안에 이미 ' +
          (dup.source === 'schedule' ? '예약돼 있어요' : '발송됐어요') + '.',
        prev: dup
      });
    }
    try {
      const hits = await store.incr('dk:admin:broadcast', 20);
      if (hits > 1) {
        return send(429, { ok: false, error: 'too_many_requests', message: '전체 알림은 20초에 한 번만 보낼 수 있어요.' });
      }
    } catch (e) { /* 저장소가 없으면 중복 방지만 건너뜁니다 */ }
    if (force && body.dupConfirmedAt) {
      try {
        await adminlog.add({
          kind: 'setting', title: '중복 발송 경고 확인',
          detail: '"' + title + '" · 같은 제목이 ' + String(body.dupConfirmedAt) + '에 있어도 보내기 선택',
          tags: ['확인함']
        });
      } catch (e) {}
    }
    const subs = await loadSubs();
    const payload = {
      title: title,
      body: text,
      tag: 'dk-notice-' + Date.now(),
      url: './',
      kind: 'broadcast'
    };
    if (image) payload.image = image;
    const dryRun = body.dry === true || body.dry === 1 || process.env.PUSH_DRY_RUN === '1' || !push.ready();
    if (dryRun) {
      return send(200, {
        ok: true, action: 'broadcast', dryRun: true,
        targets: subs.length, sent: 0, preview: payload
      });
    }
    /* v3.67.19 — 1명씩 await 하던 순차 발송은 844명이면 Vercel 60초 제한을 넘겨
     * 뒤쪽(모바일 포함) 구독자가 통째로 못 받았습니다. 30명씩 묶어 Promise.allSettled 로
     * 병렬 발송하고(api/check.js 의 병렬 발송과 같은 방향), 집계·만료 정리·기록 값은 예전과 같습니다. */
    const startedAt = Date.now();
    const BATCH = 30;
    const sent = [];
    const gone = [];
    let errors = 0;
    for (let i = 0; i < subs.length; i += BATCH) {
      const batch = subs.slice(i, i + BATCH);
      const results = await Promise.allSettled(batch.map(function (sub) { return push.send(sub, payload); }));
      for (let k = 0; k < results.length; k++) {
        const settled = results[k];
        const r = settled && settled.status === 'fulfilled' ? settled.value : null;
        if (r && r.status === 'sent') sent.push(batch[k].id);
        else if (r && r.status === 'gone') gone.push(batch[k].id);
        else errors++;
      }
    }
    const tookMs = Date.now() - startedAt;
    if (gone.length && store.durable()) {
      const left = subs.filter(function (s) { return gone.indexOf(s.id) === -1; });
      try { await store.setJSON(SUBS_KEY, left); } catch (e) {}
      /* v3.67.4 — 저장 요약·기기별 사본도 같이 맞춥니다(다음 /api/config·구독 점검이 목록을 안 읽게). */
      try { await store.setJSON(subsmeta.META_KEY, subsmeta.of(left)); } catch (e) {}
      try { await subidx.delMany(gone); } catch (e) {}
      try { await subslog.note({ at: new Date().toISOString(), pruned: subs.length - left.length, active: left.length, kind: 'broadcast' }); } catch (e) {}
    }
    if (sent.length || gone.length || errors) {
      try {
        await pushlog.record({
          at: new Date().toISOString(), type: 'broadcast', title: title,
          sent: sent.length, targets: subs.length, failed: errors, gone: gone.length
        });
      } catch (e) {}
      try { await pushlog.bump({ sent: sent.length, failed: errors, gone: gone.length }); } catch (e) {}
      /* v3.24.0 지난 알림함: 관리자 전체 알림도 팬 보관함에 남깁니다(수치 없이 제목·시각만). */
      try { await notiflog.note(payload); } catch (e) {}
    }
    /* v2.9 운영 활동 로그 */
    try {
      await adminlog.add({
        kind: 'push', title: '푸시 발송 · ' + title,
        detail: '전체 활성 ' + subs.length + '명에게 발송 · 성공 ' + sent.length + ' · 실패 ' + errors + ' · 410 ' + gone.length,
        tags: ['성공 ' + sent.length, '실패 ' + errors, '410 ' + gone.length]
      });
    } catch (e) {}
    return send(200, {
      ok: true, action: 'broadcast', dryRun: false,
      targets: subs.length, sent: sent.length, gone: gone.length, errors: errors, tookMs: tookMs
    });
  }

  if (action === 'schedulePush') {
    try {
      const hits = await store.incr('dk:admin:schedule', 10);
      if (hits > 1) {
        return send(429, { ok: false, error: 'too_many_requests', message: '예약은 10초에 한 번만 잡을 수 있어요.' });
      }
    } catch (e) { /* 저장소가 없으면 중복 방지만 건너뜁니다 */ }
    const res = await schedule.add({ at: body.at, title: body.title, body: body.body });
    if (!res.ok) {
      /* 입력이 틀린 경우엔 10초 제한을 풀어 바로 고쳐 다시 잡을 수 있게 합니다. */
      if (res.error !== 'store_error') { try { await store.del('dk:admin:schedule'); } catch (e) {} }
      return send(res.error === 'store_error' ? 503 : 400, { ok: false, error: res.error, message: res.message });
    }
    return send(200, { ok: true, action: 'schedulePush', item: res.item, schedule: await schedule.list() });
  }

  if (action === 'cancelPush') {
    const res = await schedule.cancel(body.id);
    if (!res.ok) return send(res.error === 'store_error' ? 503 : 404, { ok: false, error: res.error, message: res.message });
    return send(200, { ok: true, action: 'cancelPush', item: res.item, schedule: await schedule.list() });
  }

  if (action === 'statsBackfill') {
    const rawEntries = Array.isArray(body.entries) ? body.entries.slice(0, 14) : [];
    if (!rawEntries.length) {
      return send(400, { ok: false, error: 'empty', message: '채울 날짜를 date·total 로 넘겨 주세요.' });
    }
    try {
      const res = await stats.backfillHistory(rawEntries, { dry: body.dry === true || body.dry === 1 });
      if (!res.dry && res.filled.length && !res.written) {
        return send(503, { ok: false, error: 'store_error', message: '구독자 기록을 저장하지 못했어요.' });
      }
      return send(200, {
        ok: true, action: 'statsBackfill',
        dry: res.dry, today: res.today, written: res.written,
        filled: res.filled, skipped: res.skipped, backup: res.backup, history: res.history
      });
    } catch (e) {
      return send(500, { ok: false, error: 'backfill_failed', message: String((e && e.message) || e).slice(0, 200) });
    }
  }

  return send(400, { ok: false, error: 'unknown_action', message: '알 수 없는 요청이에요.' });
}
