/* 선수 SOOP 방송국 공지 (공개 API)
 *
 *   GET https://chapi.sooplive.co.kr/api/{id}/home
 *     → boards 배열에 공지사항·최근 게시글이 함께 옵니다.
 *       공지사항 판별: board_type === 104 이거나 is_notice === true,
 *       또는 **작성자(user_id)가 그 방송국 ID 와 같은 본인 글** (v3.57.1)
 *       (방송국마다 공지 bbs_no 가 달라서 bbs_no 고정값 대신 이 신호들을 씁니다)
 *
 * ── 본인 일반 글도 소식으로 (2026-12-09) ──────────────────────────────────────
 *  도란 선수가 'SLL 투표 부탁드립니다~' 를 공지(104)가 아닌 일반 게시판(board_type 103 ·
 *  is_notice false)에 올려 /api/notices·공지 푸시에서 빠졌습니다. 그래서 boards 중
 *  작성자 ID 가 방송국 ID 와 같은 글(선수 본인 글)도 소식으로 봅니다.
 *  · 팬·다른 사람 글이 섞이지 않게 user_id(또는 author_id)가 정확히 같을 때만입니다.
 *  · 실제 응답 확인: choi15778/home 의 'SLL 투표 부탁드립니다~' 는
 *    board_type 103 · is_notice false · user_id 'choi15778' (2026-12-09 00:08:37).
 *
 * SOOP 은 브라우저가 아닌 User-Agent 를 404 로 막기 때문에 라이브 방송 상태(live.js)와
 * 같은 브라우저 헤더로 요청합니다. 검증(api_smoke.js)은 DK_SOOP_BASE 로 가짜 서버를 가리킵니다.
 *
 * ── 방송 예정 날짜 (2026-12-03) ─────────────────────────────────────────────
 *  공지 제목이 `방송일정~~~~~` 처럼 날짜를 담지 않고 본문에만 있으면, 지금까지는 글 작성일
 *  (reg_date)에 방송 일정이 잡혀서 "12월 3일 방송"처럼 하루 어긋났습니다. 그래서 본문
 *  (content)에서 `12월 4일` · `12/4` · `12.4` · `내일` 같은 날짜를 읽어 schedules 로 내려 줍니다.
 *
 *  · content 는 목록용 발췌(약 100자)라 줄바꿈이 빠져 있습니다
 *    → "12월 4일 (금) 05:00 토트넘 vs 풀럼 입중계12월 6일 (일) 밤 10시쯤에 켜서..."
 *    날짜 토큰 사이를 그 날짜의 방송 내용으로 잘라 씁니다.
 *  · 요일(금)이 적혀 있으면 그 요일이 맞는 해를 고릅니다 — 12월 공지의 `1월 3일 (일)` 은 다음 해.
 *  · 구독·가격·이벤트 안내처럼 방송과 상관없는 날짜는 걸러 냅니다.
 *
 * ── '월' 없이 '15일' 만 적은 날짜 (2026-12-14) ────────────────────────────────
 *  쇼메이커가 `15일 새벽 05:00 헐시티 vs 토트넘 입중계그리고 17일 저녁~밤에 SLL 스크림방송 ...
 *  18일에는 SLL 대회합니당 ~~~20일 새벽 2:30 토트넘 vs 리버풀` 처럼 이번 주 방송을 '일'만
 *  적어 올려(215282703) `12월`·`12/` 표기가 하나도 없어 schedules 가 비었습니다. 그래서
 *  `(\d{1,2})\s*일` 단독 표기도 읽습니다.
 *  · 달은 글 올린 달. 그 달의 날짜보다 5일 넘게 앞선 숫자면 다음 달로 봅니다
 *    (12월 29일 글의 `2일` → 1월 2일). 요일이 붙어 있으면 그 요일에 맞는 달로 맞춥니다.
 *  · `3일 동안` · `7일간` · `1일 1회` · `2일 연속` 같은 기간·빈도는 일정이 아니므로 거릅니다.
 */

const { fetchJson } = require('./http');

const SOOP_BASE = process.env.DK_SOOP_BASE || 'https://chapi.sooplive.co.kr/api/';
const TIMEOUT = 5000;
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

/* SOOP reg_date 는 'YYYY-MM-DD HH:mm:ss' (KST) — 날짜만 씁니다. */
function kstDateOnly(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  return m ? m[1] + '-' + m[2] + '-' + m[3] : null;
}

function isNoticePost(post, stationId) {
  if (!post) return false;
  if (Number(post.board_type) === 104) return true;
  if (post.is_notice === true) return true;
  /* 선수 본인이 일반 게시판에 올린 글도 소식으로 (v3.57.1) — 작성자 ID 가 방송국 ID 와 같을 때만 */
  if (!stationId) return false;
  const author = post.user_id || post.author_id || post.writer_id || '';
  return String(author).toLowerCase() === String(stationId).toLowerCase();
}

function postUrl(userId, titleNo) {
  return 'https://ch.sooplive.co.kr/' + encodeURIComponent(userId) + '/post/' + titleNo;
}

/* ---------------- 방송 일정 파싱 ---------------- */

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/* 본문에 섞여 오는 HTML·엔티티를 사람이 읽는 글자로. */
function plainText(html) {
  let s = String(html == null ? '' : html);
  if (!s) return '';
  s = s.replace(/<\s*br\s*\/?\s*>/gi, '\n');
  s = s.replace(/<\s*\/\s*(p|div|li|tr|h[1-6])\s*>/gi, '\n');
  s = s.replace(/<[^>]*>/g, ' ');
  s = s
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&#x0*27;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(Number(n)); })
    .replace(/&#x([0-9a-f]+);/gi, function (_, n) { return String.fromCharCode(parseInt(n, 16)); });
  /* 줄바꿈은 남기고 나머지 공백만 정리합니다. */
  return s.replace(/[\u00a0\u200b\ufeff]/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim();
}

/* '오후 8시' · '밤 10시 반' · '05:00' · '19시 30분' → { h, m } */
function parseTimeText(text) {
  const s = String(text || '');
  let m = /(오전|오후|아침|점심|저녁|밤|새벽)\s*(\d{1,2})\s*시(?:\s*(반)|(?:\s*(\d{1,2})\s*분))?/.exec(s);
  if (m) {
    let h = Number(m[2]);
    const mi = m[3] ? 30 : Number(m[4] || 0);
    if (h > 12) return null;
    if ((m[1] === '오후' || m[1] === '저녁' || m[1] === '밤') && h < 12) h += 12;
    if ((m[1] === '오전' || m[1] === '새벽') && h === 12) h = 0;
    if (h > 23 || mi > 59) return null;
    return { h: h, m: mi };
  }
  m = /(?:^|[^\d])(\d{1,2})\s*[:：]\s*(\d{2})(?:[^\d]|$)/.exec(s);
  if (m) {
    const h = Number(m[1]); const mi = Number(m[2]);
    if (h <= 23 && mi <= 59) return { h: h, m: mi };
  }
  m = /(?:^|[^\d])(\d{1,2})\s*시(?:\s*(반)|(?:\s*(\d{1,2})\s*분))?/.exec(s);
  if (m) {
    const h = Number(m[1]); const mi = m[2] ? 30 : Number(m[3] || 0);
    if (h <= 23 && mi <= 59) return { h: h, m: mi };
  }
  return null;
}

function hhmm(t) {
  if (!t) return null;
  return (t.h < 10 ? '0' : '') + t.h + ':' + (t.m < 10 ? '0' : '') + t.m;
}

/* 요일 문자로 맞는 해를 고릅니다. 12월 공지의 `1월 3일 (일)` → 다음 해. */
function resolveYear(year, month, day, weekday, posted) {
  const postedY = posted.getUTCFullYear();
  const postedM = posted.getUTCMonth() + 1;
  if (year) return year;
  let base = postedY;
  const diff = month - postedM;
  if (diff < -6) base = postedY + 1;        /* 12월 공지의 1월 → 다음 해 */
  else if (diff > 6) base = postedY - 1;    /* 1월 공지의 12월 → 지난 해 */
  if (!weekday) return base;
  const cands = [base, base + 1, base - 1];
  for (let i = 0; i < cands.length; i++) {
    if (WEEKDAYS[new Date(Date.UTC(cands[i], month - 1, day)).getUTCDay()] === weekday) return cands[i];
  }
  return base;
}

/* '월' 없이 '15일' 처럼 적힌 날짜의 달 고르기 (v3.67.2)
 *  · 기본은 글 올린 달. 그 달의 날짜보다 5일 넘게 앞서면 다음 달로 봅니다
 *    (12월 29일 글의 `2일` → 1월 2일, 해가 바뀌면 해도 넘깁니다).
 *  · 요일이 적혀 있으면((목)) 그 요일이 맞는 달로 맞춥니다. */
function resolveDayOnly(posted, day, weekday) {
  const dom = posted.getUTCDate();
  let year = posted.getUTCFullYear();
  let month = posted.getUTCMonth() + 1;
  if (day < dom - 5) {
    month += 1;
    if (month > 12) { month = 1; year += 1; }
  }
  if (!weekday) return { year: year, month: month };
  const order = [0, 1, -1, 2];
  for (let i = 0; i < order.length; i++) {
    let mm = month + order[i];
    let yy = year;
    while (mm > 12) { mm -= 12; yy += 1; }
    while (mm < 1) { mm += 12; yy -= 1; }
    const d = new Date(Date.UTC(yy, mm - 1, day));
    if (d.getUTCMonth() + 1 !== mm) continue;   /* 2월 30일 같은 없는 날짜 */
    if (WEEKDAYS[d.getUTCDay()] === weekday) return { year: yy, month: mm };
  }
  return { year: year, month: month };
}

function ymdOf(year, month, day) {
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() + 1 !== month || d.getUTCDate() !== day) return null;
  return String(year) + '-' + (month < 10 ? '0' : '') + month + '-' + (day < 10 ? '0' : '') + day;
}

/* 방송과 상관없는 날짜(구독·가격·이벤트 안내)를 거르는 신호. */
const CAST_HINT = /(입중계|중계|방송|솔랭|켜|합방|응원방|라이브|스트리밍|게임|롤|fm|치지직|soop|아프리카|스크림|대회)/i;
const NOT_CAST = /(구독|가격|혜택|결제|환불|이벤트|응모|추첨|당첨|배송|판매|계좌|입금|약관|규정|문의|후원|할인|쿠폰|공지사항)/;

/**
 * 공지 본문에서 방송 예정 일정을 뽑습니다.
 *
 * @param {string} content  SOOP home API 의 boards[].content (HTML·발췌 모두 허용)
 * @param {string} posted   글 작성일 'YYYY-MM-DD' — 해가 빠진 날짜·내일/모레의 기준
 * @returns {{date:string,time:string|null,summary:string}[]} 날짜 오름차순
 */
function parseSchedules(content, posted) {
  const text = plainText(content);
  const postedDate = /^\d{4}-\d{2}-\d{2}$/.test(String(posted || '')) ? new Date(posted + 'T00:00:00Z') : null;
  if (!text || !postedDate) return [];

  /* 12월 4일 (금) · 2026년 12월 4일 · 12/4 · 2026.12.4 · 15일 (화) · 내일 */
  const re = new RegExp(
    '(?:(\\d{4})\\s*년\\s*)?(\\d{1,2})\\s*월\\s*(\\d{1,2})\\s*일\\s*(?:[(（]\\s*([월화수목금토일])\\s*[)）])?' +
    '|(?:(\\d{4})\\s*[./-]\\s*)?(\\d{1,2})\\s*[./]\\s*(\\d{1,2})(?!\\d)\\s*(?:[(（]\\s*([월화수목금토일])\\s*[)）])?' +
    '|(?<!\\d)(\\d{1,2})\\s*일\\s*(?:[(（]\\s*([월화수목금토일])\\s*[)）])?' +
    '|(오늘|금일|내일|명일|모레|모래)',
    'g'
  );

  /* '일' 뒤에 기간·빈도가 붙으면 날짜가 아닙니다 — 3일 동안 · 7일간 · 1일 1회 · 2일 연속 */
  const DURATION_AFTER = /^\s*(?:\d+\s*)?(?:동안|연속|이내|이후|이전|만에|이나|째|차|회|번|씩|간(?:에|의|만|\s|$)|전에|뒤에|후에|후\s)/;

  const hits = [];
  let m;
  while ((m = re.exec(text))) {
    const word = m[11];
    let date = null;
    let month = null;
    let day = null;
    let weekday = null;
    let dayOnly = false;
    if (word) {
      const shift = (word === '내일' || word === '명일') ? 1 : (word === '모레' || word === '모래') ? 2 : 0;
      const d = new Date(postedDate.getTime() + shift * 86400000);
      date = ymdOf(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
      month = d.getUTCMonth() + 1; day = d.getUTCDate();
    } else if (m[2]) {
      month = Number(m[2]); day = Number(m[3]); weekday = m[4] || null;
      const year = resolveYear(m[1] ? Number(m[1]) : 0, month, day, weekday, postedDate);
      date = ymdOf(year, month, day);
    } else if (m[6]) {
      month = Number(m[6]); day = Number(m[7]); weekday = m[8] || null;
      const year = resolveYear(m[5] ? Number(m[5]) : 0, month, day, weekday, postedDate);
      date = ymdOf(year, month, day);
    } else {
      /* '월' 없이 '15일' 만 적은 날짜 */
      day = Number(m[9]); weekday = m[10] || null;
      if (!day || DURATION_AFTER.test(text.slice(m.index + m[0].length))) continue;
      const r = resolveDayOnly(postedDate, day, weekday);
      month = r.month;
      date = ymdOf(r.year, r.month, day);
      dayOnly = true;
    }
    hits.push({ index: m.index, end: m.index + m[0].length, date: date, month: month, day: day, weekday: weekday, dayOnly: dayOnly });
  }
  if (!hits.length) return [];

  const out = [];
  const seen = {};
  for (let i = 0; i < hits.length; i++) {
    const hit = hits[i];
    if (!hit.date) continue;
    /* 공지가 말하는 방송은 글 올린 무렵부터 두어 달 안쪽입니다. */
    const t = Date.parse(hit.date + 'T00:00:00Z');
    const gap = (t - postedDate.getTime()) / 86400000;
    if (gap < -7 || gap > 120) continue;

    const segEnd = i + 1 < hits.length ? hits[i + 1].index : text.length;
    let seg = text.slice(hit.end, segEnd).replace(/\s+/g, ' ').trim();
    seg = seg.replace(/^[·,:：\-–—~]+/, '').trim();
    /* `18일에는` 처럼 날짜 뒤에 조사가 붙어 있으면 떼고 읽습니다. */
    if (hit.dayOnly) seg = seg.replace(/^(?:에는|으로는|까지는|부터는|으로|까지|부터|에|은|는|이|가|도)\s+/, '').trim();
    if (!seg) continue;
    if (NOT_CAST.test(seg) && !CAST_HINT.test(seg)) continue;
    const time = parseTimeText(seg);
    if (!time && !CAST_HINT.test(seg)) continue;

    /* 발췌본은 줄바꿈이 없어 "…하다가새벽 1시 반에…"처럼 붙습니다.
     * 시간 표현 앞에서 한 번 끊어 읽기 쉽게 합니다. */
    let summary = seg
      .replace(/([^\s])(?=(?:오전|오후|아침|점심|저녁|밤|새벽)\s*\d{1,2}\s*시)/g, '$1 · ')
      /* 발췌본이 다음 줄과 붙어 "…입중계그리고17일…" 처럼 끝나면 붙임말을 뗍니다. */
      .replace(/\s*(?:그리고|그리구|그러고|또)$/, '')
      .replace(/\.\.\.\s*$/, '…');
    if (summary.length > 80) summary = summary.slice(0, 79).replace(/[\s·,]+$/, '') + '…';

    if (seen[hit.date] != null) {
      const prev = out[seen[hit.date]];
      if (summary && prev.summary.indexOf(summary) < 0) prev.summary += ' · ' + summary;
      if (!prev.time && time) prev.time = hhmm(time);
      continue;
    }
    seen[hit.date] = out.length;
    out.push({ date: hit.date, time: hhmm(time), summary: summary });
  }
  out.sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0); });
  return out;
}

/* ---------------- 공지 고르기 ---------------- */

/* boards 에서 공지 중 가장 큰 title_no 를 고릅니다 (SOOP 은 글마다 번호가 커집니다). */
function latestNotice(data, userId) {
  const boards = data && Array.isArray(data.boards) ? data.boards : [];
  let best = null;
  let bestPost = null;
  boards.forEach(function (post) {
    if (!isNoticePost(post, userId)) return;
    const no = Number(post.title_no);
    if (!no) return;
    if (best && no <= Number(best.titleNo)) return;
    bestPost = post;
    best = {
      titleNo: no,
      titleName: String(post.title_name || '').slice(0, 120),
      posted: kstDateOnly(post.reg_date),
      bbsNo: post.bbs_no == null ? null : Number(post.bbs_no),
      boardType: post.board_type == null ? null : Number(post.board_type),
      /* v3.57.1 — 공지(104·is_notice)가 아니라 '본인 글'이라서 소식으로 잡힌 경우 true */
      byAuthor: Number(post.board_type) !== 104 && post.is_notice !== true,
      url: postUrl(userId, no)
    };
  });
  if (best) {
    /* 본문에서 읽은 방송 예정 날짜 — 없으면 빈 배열(작성일 기준 기존 동작). */
    best.schedules = parseSchedules(bestPost && bestPost.content, best.posted);
  }
  return best;
}

async function stationNotice(userId) {
  if (!userId) return null;
  const data = await fetchJson(SOOP_BASE + encodeURIComponent(userId) + '/home', {
    timeout: TIMEOUT,
    label: 'soop home',
    headers: { 'User-Agent': BROWSER_UA, Referer: 'https://www.sooplive.co.kr/', Origin: 'https://www.sooplive.co.kr' }
  });
  return latestNotice(data, userId);
}

module.exports = { stationNotice, latestNotice, isNoticePost, kstDateOnly, parseSchedules, parseTimeText, plainText };
