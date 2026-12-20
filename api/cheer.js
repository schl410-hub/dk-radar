/* /api/cheer — 기록실 FAN CHEER (v3.33.0)
 *
 *  GET (팬)
 *    ?board=1&cat=all|game|solo|guide|talk&offset=0&limit=10&device=…   ← v3.67.0 📋 자유게시판 목록
 *    ?board=1&id=…&device=…                                          ← v3.67.0 글 하나 + 댓글(펼칠 때 한 번)
 *    ?player=doran&sort=new|hot&kind=all|song&offset=0&limit=20&device=…
 *        q: {date,no,chip} — v3.44.0 💬 오늘의 질문 칸으로 남긴 글(자유 응원은 null)
 *        → { ok, items:[{id,nick,text,ts,hearts,lang,bookType,kind,song,dupSong,q}], total, songTotal, remaining, today,
 *            counts{ total, song, players, songByPlayer … }, react, question, anniv }
 *    ?brief=1&player=doran&device=…&lang=en → 홈 배너용 { today, latest, react, question, anniv, bookOpen }
 *        v3.36.0 — latest.tr · latest.lang (앱 언어와 다를 때만 tr)
 *        v3.67.30 — 성공 응답은 CDN s-maxage=300 (앱은 내 동작 뒤 v 를 올려 즉시 새 값)
 *    ?counts=1                 → 선수별 공개 글 수 · 오늘 합계 · 1초 응원 합계 · 기념일 태그 상태
 *                                v3.67.4 — 이 응답만 CDN s-maxage=10 (브라우저는 max-age=0)
 *    ?book=1&player=doran&device=…  → v3.46.0 메시지북 { stories, storyTotal, entries, total, week,
 *        poll{idx,opts,counts,total,mine,player,options} }
 *        v3.51.1 — 앙케이트는 '그 선수' 집계만(다른 선수·전체 합산이 섞이지 않음 · mine 도 선수별).
 *        options 는 P5 에서 이 선수의 책에 그릴 보기(본인 제외 4명의 선수 키), 다른 문항은 null
 *    ?tr=1&text=…&to=ko        → 번역문 (실패해도 앱은 원문만 보여 줍니다)
 *                                v3.67.30 — 성공 응답은 CDN s-maxage=3600 (실패는 no-store)
 *    ?yt=1&artist=…&title=…    → v3.49.0 플레이리스트 유튜브 팝업용 { videoId }
 *    ?lyrics=1&artist=…&title=…→ v3.49.0 가사 팝업용 { found, plain } (LRCLIB · 저장하지 않음)
 *
 *  GET (관리자 · X-Admin-Pin)
 *    ?admin=reports&status=all|pending|hidden|done   → 신고 검토함 + 상태별 건수
 *    ?admin=book&player=all|doran…&type=all|general|birthday|debut → 메시지북 내보내기 데이터
 *        v3.48.0 — 같은 응답에 stories(입덕 계기 전체 목록: 숨김·책에 담기 상태) · storyTotal ·
 *                  poll(이번 주·지난 주차 앙케이트 집계 · 선수별 표)를 함께 내려줍니다.
 *                  storyPlayer=doran… 으로 입덕 계기만 좁힐 수 있습니다.
 *    ?admin=firstimp&player=all|doran…&status=all|active|hidden
 *                              → v3.51.3 03 첫인상 전체 목록(선수별·상태별 · 책에 담기·신고 숨김 표시)
 *    ?admin=map&status=all|active|hidden&area=all|rollpark|office|etc&q=검색
 *                              → v3.54.0 04 맛집 지도 전체 목록(예시 카드 포함·숨김 표시 · 관리자 화면·내보내기용)
 *    ?admin=daily&from=YYYY-MM-DD&to=YYYY-MM-DD&player=all|doran…&days=14
 *                              → v3.34.0 하루하루 질문·응원 기록(칸 비율·1초 응원·공개 글)
 *    ?admin=qmap&days=60       → 관리자 v2.9 질문 50개 반응 지도(질문별 응답+⚡ 합)
 *    ?admin=songs&days=30      → v2.11 인기 추천곡 TOP(같은 곡 묶음 · 24시간 중복 제외)
 *    ?admin=stats              → 글 수 · 오늘 · 신고 대기 건수 (탭 배지)
 *
 *  POST (팬)
 *    { action:'lyrtr', text, to }                              ← v3.49.1 가사 번역 { ok, text, detected, to, same, partial }
 *        가사 원문·번역문을 저장하지 않고 응답으로만 돌려줍니다(기기 1일 30회 · 하루 전체 글자 상한).
 *    { action:'post', player, nick, text, lang, kind:'cheer'|'song', device, chip:1|2|3|4, qNo, idem, badge:'dkb1' }
 *    { action:'vote', ... }
 *    { action:'react', player, kind:'fight'|'miss'|'win'|'effort', device }   ← v3.33.0 ⚡ 1초 응원
 *    { action:'story', player, nick, text, lang, device }        ← v3.46.0 메시지북 ① 입덕 계기
 *    { action:'bpoll', player, chip:1|2|3|4, device }           ← v3.46.0 메시지북 ② 이번 주 팬 앙케이트
 *        v3.51.1 — 선수마다 따로 집계(기기 1주 선수별 1표). player 없이 온 옛 앱 표는 합계에만 들어갑니다.
 *    { action:'firstimp', player, nick, before, after, lang, device } ← v3.51.0 메시지북 ③ 첫인상 vs 현인상
 *    { action:'map', name, area:'rollpark'|'office'|'etc', menus:[…3], note, player:'all'|선수|null, nick, lang, device }
 *                                                              ← v3.52.0 메시지북 ④ 맛집 등록(1분 쿨다운 · 같은 이름 중복 차단)
 *    { action:'mapheart', id, device }                            ← v3.52.0 맛집 카드 '가볼래요' 토글(기기 1회)
 *    { action:'heart', player, id, device }
 *    { action:'report', player, id, reason, detail, device }     ← 응원·노래 추천·03 첫인상·04 맛집(v3.52.0 · 코너 자동 판별)
 *  v3.67.0 📋 팬 자유게시판 (선수와 상관없는 공용 게시판 · api/_lib/board.js)
 *    { action:'boardPost', cat, title, text, nick, tag, titleId, badgeText, lang, record, idem, device }
 *                                         record = { game:'ticketing'|'goods', mode, sec, rank? } (내 게임 기록 첨부)
 *    { action:'boardComment', id, text, nick, tag, titleId, badgeText, lang, device }
 *    { action:'boardLike', id, device }
 *    { action:'boardReport', id, reason, detail, device }
 *    { action:'boardDelete', id, token }                        ← 글쓴이 본인 삭제(editToken)
 *    { action:'boardAdminDelete', id }                          ← 관리자(PIN) 삭제
 *    { action:'boardAdminReset' }                               ← 관리자(PIN) '팬 N명'·오늘 새 글 집계만 초기화
 *  Hobby 함수 12개 한도 때문에 새 파일을 만들지 않고 이 함수에 얹었습니다.
 *
 *  PATCH /api/cheer (팬 · editToken)   { action:'exclude', player, id, token, exclude:true|false }  메시지북 제외/다시 포함
 *  DELETE /api/cheer (팬 · editToken)  { action:'author-delete', player, id, token }                 내 글 삭제
 *
 *  POST (관리자 · X-Admin-Pin)
 *    { action:'restore'|'delete', id }                              ← 응원·노래 추천·03 첫인상 모두(서버가 코너 판별)
 *    { action:'opexclude', id, exclude:true|false }   ← v2.8 운영자 수동 제외/복구
 *    { action:'story_hide'|'story_restore', id, player, reason }   ← v3.48.0 입덕 계기 운영자 숨김/복구
 *    { action:'story_book', id, player, include:true|false }       ← v3.48.0 책에 담기(내보내기 포함)
 *    { action:'fi_hide'|'fi_restore', id, player, reason }        ← v3.51.3 03 첫인상 숨김/복구
 *    { action:'fi_book', id, player, include:true|false }         ← v3.51.3 03 책에 담기(내보내기 포함)
 *    { action:'map_hide'|'map_restore'|'map_delete', id, reason }  ← v3.54.0 04 맛집 카드 숨김/복구·삭제(예시 카드 제외)
 *
 * 검증은 api/_lib/cheer.js 한 곳에서 합니다 — 닉네임 10자·예약어, 본문 300자·링크/금칙어,
 * 1분 쿨다운(기기·IP), 신고 1인 1글 1회, 신고 3건 자동 임시 숨김, ⚡ 1초 응원 1일 1회/버튼,
 * 기념일 태그 D-0 이후 차단(일반 응원으로 저장).
 * 개인정보: 기기 토큰·IP 는 해시만 저장하고 응답에 싣지 않습니다.
 */
const { json, header, readBody } = require('./_lib/http');
const { corsHeaders, adminOk } = require('./_lib/adminauth');
const owner = require('./_lib/owner');
const cheer = require('./_lib/cheer');
const songinfo = require('./_lib/songinfo');
const store = require('./_lib/store');
const adminlog = require('./_lib/adminlog');
const fanart = require('./_lib/fanart');   /* v3.62.0 🎨 팬아트 · 손그림 */
const board = require('./_lib/board');     /* v3.67.0 📋 팬 자유게시판 */

/* v3.67.4 — ?counts=1 응답만 CDN 10초(그 뒤 20초는 기존 값을 주며 새로 받기).
 *  브라우저는 max-age=0 이라 직접 캐시하지 않으므로, 화면은 CDN 이 준 값만 10초까지 늦습니다.
 *  목록·brief·관리자 뷰·POST 는 이 헤더를 쓰지 않습니다. */
const COUNTS_CACHE = { 'Cache-Control': 'public, max-age=0, s-maxage=10, stale-while-revalidate=20' };
/* v3.67.30 — 자동번역(?tr=1) 성공 응답 CDN 1시간 캐시.
 *  번역문은 text·to 로만 정해지고(URL 이 곧 캐시 키) 응답에 기기별 값이 없습니다.
 *  인기 글 번역은 CDN 이 답해 함수·Redis 호출이 0이 됩니다.
 *  1시간인 이유: 관리자 '번역 다듬기'·오역 자동 교정(v3.67.10)이 서버 캐시를 바꿔도
 *  최대 1시간 안에 반영되게(findings.md ①). 실패(502) 응답은 캐시하지 않습니다. */
const TR_CACHE = { 'Cache-Control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=600' };
/* v3.67.30 — 홈 배너(?brief=1) CDN 5분 캐시.
 *  응답은 URL 의 player·lang·device 로 정해지므로 기기별로 따로 캐시됩니다.
 *  앱은 내 동작(글·투표·삭제·언어 변경) 뒤 chbClear 에서 v 를 올려 URL 을 바꿔 즉시 새 값을 받습니다. */
const BRIEF_CACHE = { 'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=60' };

/* sendBeacon · fetch 모두 받도록 문자열 본문도 읽습니다. */
function parseBody(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  const text = String(raw).trim();
  if (!text) return null;
  if (text.charAt(0) === '{') {
    try { return JSON.parse(text); } catch (e) { return null; }
  }
  try {
    const obj = {};
    new URLSearchParams(text).forEach(function (v, k) { obj[k] = v; });
    return obj;
  } catch (e) { return null; }
}

function clientIp(req) {
  const xf = String(header(req, 'x-forwarded-for') || '').split(',')[0].trim();
  return xf || String(header(req, 'x-real-ip') || '').trim() || 'local';
}

function deviceHash(req, body) {
  const token = String((body && (body.device || body.deviceId)) || header(req, 'x-device') || '').trim().slice(0, 80);
  return cheer.hash(token ? 'd:' + token : 'i:' + clientIp(req));
}
/* GET 은 본문이 없어 쿼리(device) 로 기기를 구분합니다 — ⚡ 1초 응원의 '내가 누른 버튼' 표시용. */
function queryDeviceHash(req, q) {
  const token = String((q && q.device) || header(req, 'x-device') || '').trim().slice(0, 80);
  return token ? cheer.hash('d:' + token) : '';
}
function ipHash(req) { return cheer.hash('ip:' + clientIp(req)); }

module.exports = async function handler(req, res) {
  const cors = corsHeaders(req);
  const originAllowed = !!cors['Access-Control-Allow-Origin'];

  if (req.method === 'OPTIONS') return json(res, 204, {}, cors);
  if (req.method !== 'GET' && req.method !== 'POST' && req.method !== 'PATCH' && req.method !== 'DELETE') {
    return json(res, 405, { ok: false, error: 'method' }, cors);
  }

  const url = req.url || '';
  const q = {};
  try {
    const u = new URL(url, 'https://dk-signal.vercel.app');
    u.searchParams.forEach(function (v, k) { q[k] = v; });
  } catch (e) { /* 쿼리가 없으면 아래 기본값 */ }

  /* ---------- POST · PATCH · DELETE ---------- */
  if (req.method === 'POST' || req.method === 'PATCH' || req.method === 'DELETE') {
    const origin = String(header(req, 'origin') || '').trim();
    if (origin && !originAllowed) {
      return json(res, 403, { ok: false, error: 'forbidden_origin' }, cors);
    }
    const body = parseBody(req.body !== undefined ? req.body : await readBody(req));
    if (!body) return json(res, 400, { ok: false, error: 'body' }, cors);
    const action = String(body.action || (req.method === 'DELETE' ? 'author-delete' : '')).trim();

    /* 관리자 동작은 PIN 확인 뒤에만 */
    if (action === 'restore' || action === 'delete' || action === 'opexclude') {
      if (!adminOk(req)) return json(res, 401, { ok: false, error: 'pin_required' }, cors);
      const out = action === 'opexclude'
        ? await cheer.opExclude(String(body.id || ''), body.exclude !== false)
        : await cheer.resolve(String(body.id || ''), action);
      if (out.ok) {
        const who = out.nick ? out.nick : (out.player || '익명');
        const label = action === 'delete' ? '응원 삭제' : action === 'restore' ? '신고 복구'
          : (out.opExclude ? '응원 운영자 제외' : '운영자 제외 복구');
        try {
          await adminlog.add({
            kind: 'cheer', title: label + ' · ' + who,
            detail: (out.text ? '"' + out.text + '"' : 'id ' + String(out.id || '')) +
              (out.player ? ' · ' + out.player : ''),
            tags: [action === 'delete' ? '삭제' : action === 'restore' ? '복구' : (out.opExclude ? '제외' : '복구')]
          });
        } catch (e) {}
      }
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    /* v3.48.0 관리자 — 01 입덕 계기 숨김/복구(hide 아님! 기존 응원 restore 와 구분) · 책에 담기 */
    if (action === 'story_hide' || action === 'story_restore' || action === 'hide' || action === 'story_book') {
      if (!adminOk(req)) return json(res, 401, { ok: false, error: 'pin_required' }, cors);
      const bookAction = action === 'story_book';
      const hideAction = action === 'story_hide' || action === 'hide';
      const out = bookAction
        ? await cheer.storyBookToggle({ id: body.id, player: body.player, include: body.include !== false })
        : await cheer.storyHide({ id: body.id, player: body.player, hide: hideAction, reason: body.reason });
      if (out.ok && out.item) {
        const who = out.item.nick || '익명';
        const label = bookAction
          ? (out.item.bookInclude ? '입덕 계기 책에 담기' : '입덕 계기 책에서 빼기')
          : (out.hidden ? '입덕 계기 숨김' : '입덕 계기 복구');
        try {
          await adminlog.add({
            kind: 'cheer', title: label + ' · ' + who,
            detail: (out.item.text ? '"' + out.item.text + '"' : 'id ' + String(out.item.id || '')) +
              ' · ' + (out.item.player || '') + (out.already ? ' · 이미 그 상태' : ''),
            tags: [bookAction ? (out.item.bookInclude ? '담기' : '빼기') : (out.hidden ? '숨김' : '복구')]
          });
        } catch (e) {}
      }
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    if (action === 'trfix' || action === 'trfix_del') {
      if (!adminOk(req)) return json(res, 401, { ok: false, error: 'pin_required' }, cors);
      const out = action === 'trfix'
        ? await cheer.trOverride({ text: body.text, to: body.to, out: body.out })
        : await cheer.trOverrideDel({ text: body.text, to: body.to });
      if (out.ok) {
        try {
          await adminlog.add({
            kind: 'cheer',
            title: (action === 'trfix' ? '번역 다듬기' : '번역 다듬기 취소') + ' · ' + String(out.to || 'ko').toUpperCase(),
            detail: '"' + String(body.text || '').slice(0, 60) + '" → "' + String(body.out || '').slice(0, 60) + '"',
            tags: [action === 'trfix' ? '번역' : '취소']
          });
        } catch (e) {}
      }
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    /* v3.49.1 — 가사 팝업의 '번역 함께 보기'. 가사 전문은 저장하지 않고 번역문만 그때그때 돌려줍니다.
     *  · 기기(IP) 1일 30회 · 하루 합계 45,000자까지만 (MyMemory 무료 한도 5만 자 보호)
     *  · 같은 기기·같은 날짜 키는 24시간 TTL 이라 개인정보가 남지 않습니다. */
    if (action === 'lyrtr') {
      const text = String(body.text || '');
      if (!text.trim() || text.length > 4200) return json(res, 400, { ok: false, error: 'text' }, cors);
      const day = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
      let n = 0;
      let used = 0;
      try {
        n = await store.incr('dk:cheer:ltr:' + day + ':' + ipHash(req), 86400);
        used = await store.hincrby('dk:cheer:ltrc', day, text.length, 172800);
      } catch (e) { /* 저장소를 못 읽으면 제한 없이 진행 */ }
      if (n > 30 || used > 45000) return json(res, 429, { ok: false, error: 'limit' }, cors);
      const out = await songinfo.translateLyrics(text, body.to);
      return json(res, out.ok ? 200 : (out.status || 502), out, cors);
    }

    if (action === 'post') {
      const out = await cheer.create({
        player: body.player,
        nick: body.nick,
        /* v3.63 — 주인장 모드(수아 님 기기)면 '딮그널 주인장' 같은 예약어 닉네임도 허용 */
        owner: owner.ownerOk(req),
        /* v3.63 — 칭호 도감 프로필의 #태그·장착 칭호 이름 */
        tag: body.tag,
        title: body.title,
        text: body.text,
        /* v3.41.0 — 응원(cheer) / 🎵 노래 추천(song) · 없으면 서버가 'cheer' 로 읽습니다(구버전 호환) */
        kind: body.kind,
        lang: body.lang,
        bookConsent: body.bookConsent,
        bookType: body.bookType,
        chip: body.chip,
        qNo: body.qNo,
        idem: body.idem,
        /* v3.57.0 🚗 딮붕이1 — 앱이 7종 완주를 확인해 보낸 칭호 배지 */
        badge: body.badge,
        appVersion: header(req, 'x-app-version'),
        deviceHash: deviceHash(req, body),
        ipHash: ipHash(req)
      });
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    /* v3.35.0 — 질문 칩 원탭 참여 */
    if (action === 'vote') {
      const out = await cheer.vote({
        player: body.player,
        chip: body.chip,
        qNo: body.qNo,
        dateKey: body.dateKey,
        idem: body.idem,
        deviceHash: deviceHash(req, body)
      });
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    /* v3.35.0 — 작성자 사후 철회(editToken) : PATCH 제외/다시 포함 · DELETE 삭제 */
    if (action === 'exclude' || action === 'author-delete') {
      const out = await cheer.authorUpdate({
        action: action,
        player: body.player,
        id: body.id,
        token: body.token,
        exclude: body.exclude
      });
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    /* v3.46.0 메시지북 — ① 입덕 계기 (응원과 같은 검증 · 다른 선수가 아니라 이 선수 책에) */
    if (action === 'story') {
      const out = await cheer.createStory({
        player: body.player,
        nick: body.nick,
        text: body.text,
        lang: body.lang,
        deviceHash: deviceHash(req, body),
        ipHash: ipHash(req)
      });
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    /* v3.46.0 메시지북 — ② 이번 주 팬 앙케이트 (기기 1주 1표 · 바꿀 수 있음)
     *  v3.48.0 — 앱이 고른 선수(player)를 함께 받아 선수별 표를 셉니다. */
    if (action === 'bpoll') {
      const out = await cheer.bpollVote({
        player: body.player,
        chip: body.chip,
        deviceHash: deviceHash(req, body)
      });
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    /* v3.51.0 메시지북 — ③ 첫인상 vs 현인상 (두 칸 40자 · 입덕 계기와 같은 검증 · 1분 쿨다운) */
    if (action === 'firstimp') {
      const out = await cheer.createFirstImp({
        player: body.player,
        nick: body.nick,
        before: body.before,
        after: body.after,
        lang: body.lang,
        deviceHash: deviceHash(req, body),
        ipHash: ipHash(req)
      });
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    /* v3.51.0 — ③ 카드 하트 (기기 1쌍 1번 · 다시 누르면 취소) */
    if (action === 'fiheart') {
      const out = await cheer.firstImpHeart(String(body.player || ''), String(body.id || ''), deviceHash(req, body));
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    /* v3.51.0 관리자 — ③ 운영자 숨김/복구 */
    if (action === 'fi_hide' || action === 'fi_restore') {
      if (!adminOk(req)) return json(res, 401, { ok: false, error: 'pin_required' }, cors);
      const out = await cheer.firstImpHide({ id: body.id, player: body.player, hide: action === 'fi_hide', reason: body.reason });
      if (out.ok && out.item) {
        try {
          await adminlog.add({
            kind: 'cheer', title: (out.hidden ? '첫인상 숨김' : '첫인상 복구') + ' · ' + (out.item.nick || '익명'),
            detail: (out.item.before || '') + ' → ' + (out.item.after || '') + ' · ' + (out.item.player || ''),
            tags: [out.hidden ? '숨김' : '복구']
          });
        } catch (e) {}
      }
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    /* v3.51.3 관리자 — 03 첫인상 책에 담기 토글(입덕 계기와 같은 규칙 · 내보내기 포함 여부만) */
    if (action === 'fi_book') {
      if (!adminOk(req)) return json(res, 401, { ok: false, error: 'pin_required' }, cors);
      const out = await cheer.firstImpBookToggle({ id: body.id, player: body.player, include: body.include !== false });
      if (out.ok && out.item) {
        try {
          await adminlog.add({
            kind: 'cheer', title: (out.item.bookInclude ? '첫인상 책에 담기' : '첫인상 책에서 빼기') + ' · ' + (out.item.nick || '익명'),
            detail: (out.item.before || '') + ' → ' + (out.item.after || '') + ' · ' + (out.item.player || ''),
            tags: [out.item.bookInclude ? '담기' : '빼기']
          });
        } catch (e) {}
      }
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    /* v3.52.0 메시지북 — ④ 팬들이 모으는 맛집 지도 (선수와 상관없는 공용 카드) */
    if (action === 'map') {
      const out = await cheer.createMap({
        name: body.name,
        area: body.area,
        menus: body.menus,
        note: body.note,
        player: body.player,
        nick: body.nick,
        lang: body.lang,
        deviceHash: deviceHash(req, body),
        ipHash: ipHash(req)
      });
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    /* v3.54.0 관리자 — 04 맛집 지도 숨김/복구 · 삭제(PIN 확인 뒤에만) */
    if (action === 'map_hide' || action === 'map_restore' || action === 'map_delete') {
      if (!adminOk(req)) return json(res, 401, { ok: false, error: 'pin_required' }, cors);
      const del = action === 'map_delete';
      const out = del
        ? await cheer.mapAdminDelete(String(body.id || ''))
        : await cheer.mapAdminHide({ id: body.id, hide: action === 'map_hide', reason: body.reason });
      if (out.ok) {
        const label = del ? '맛집 카드 삭제' : (out.hidden ? '맛집 카드 숨김' : '맛집 카드 복구');
        const nm = out.item ? out.item.name : out.name;
        try {
          await adminlog.add({
            kind: 'cheer', title: label + ' · ' + (nm || 'id ' + String(body.id || '')),
            detail: [nm, out.item && out.item.spot, out.item && out.item.note].filter(Boolean).join(' · ') +
              (out.already ? ' · 이미 그 상태' : ''),
            tags: [del ? '삭제' : (out.hidden ? '숨김' : '복구')]
          });
        } catch (e) {}
      }
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    /* v3.52.0 — 맛집 카드 '가볼래요' 토글(기기 1회) */
    if (action === 'mapheart') {
      const out = await cheer.mapLike(String(body.id || ''), deviceHash(req, body));
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    if (action === 'heart') {
      const out = await cheer.heart(String(body.player || ''), String(body.id || ''), deviceHash(req, body));
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    /* v3.33.0 ⚡ 1초 응원 — 글 없이 버튼만, 하루 1회/버튼(기기 기준 · IP 보조 제한) */
    if (action === 'react') {
      const out = await cheer.react({
        player: body.player,
        kind: body.kind,
        deviceHash: deviceHash(req, body)
      });
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    if (action === 'report') {
      const out = await cheer.report({
        player: body.player,
        id: body.id,
        reason: body.reason,
        detail: body.detail,
        deviceHash: deviceHash(req, body),
        ipHash: ipHash(req)
      });
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    /* ---------- v3.67.0 📋 팬 자유게시판 ---------- */
    if (action === 'boardPost') {
      const out = await board.create({
        cat: body.cat,
        title: body.title,
        text: body.text,
        nick: body.nick,
        owner: owner.ownerOk(req),
        tag: body.tag,
        titleId: body.titleId,
        badgeText: body.badgeText,
        lang: body.lang,
        record: body.record,
        idem: body.idem,
        deviceHash: deviceHash(req, body),
        ipHash: ipHash(req)
      });
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }
    if (action === 'boardComment') {
      const out = await board.comment({
        id: body.id,
        text: body.text,
        nick: body.nick,
        owner: owner.ownerOk(req),
        tag: body.tag,
        titleId: body.titleId,
        badgeText: body.badgeText,
        lang: body.lang,
        deviceHash: deviceHash(req, body)
      });
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }
    if (action === 'boardLike') {
      const out = await board.like(String(body.id || ''), deviceHash(req, body));
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }
    if (action === 'boardReport') {
      const out = await board.report({
        id: body.id,
        reason: body.reason,
        detail: body.detail,
        deviceHash: deviceHash(req, body),
        ipHash: ipHash(req)
      });
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }
    if (action === 'boardDelete') {
      const out = await board.authorDelete(String(body.id || ''), String(body.token || ''));
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }
    if (action === 'boardAdminReset') {
      if (!adminOk(req)) return json(res, 401, { ok: false, error: 'pin_required' }, cors);
      const out = await board.adminResetStats();
      return json(res, out.ok ? 200 : 400, out, cors);
    }
    if (action === 'boardAdminDelete') {
      if (!adminOk(req)) return json(res, 401, { ok: false, error: 'pin_required' }, cors);
      const out = await board.adminDelete(String(body.id || ''));
      if (out.ok) {
        try {
          await adminlog.add({
            kind: 'cheer', title: '자유게시판 글 삭제 · ' + (out.nick || '익명'),
            detail: '"' + String(out.text || '') + '"', tags: ['삭제']
          });
        } catch (e) {}
      }
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    /* ---------- v3.62.0 🎨 팬아트 · 손그림 ---------- */
    if (action === 'fanart') {
      const out = await fanart.submit(body, deviceHash(req, body));
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }
    if (action === 'fanartHeart') {
      const out = await fanart.heart(String(body.id || ''), deviceHash(req, body));
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }
    if (action === 'fanartReport') {
      const out = await fanart.report(String(body.id || ''), deviceHash(req, body), String(body.reason || ''));
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }
    if (action === 'fanartDel') {
      const out = await fanart.remove(String(body.id || ''), String(body.token || ''), deviceHash(req, body));
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }
    if (action === 'faApprove' || action === 'faReject' || action === 'faHide' || action === 'faShow' || action === 'faDelete') {
      if (!adminOk(req)) return json(res, 401, { ok: false, error: 'pin_required' }, cors);
      const out = await fanart.adminSet(action, String(body.id || ''));
      if (out.ok) {
        try {
          await adminlog.add({
            kind: 'cheer', title: '팬아트 ' + (action === 'faApprove' ? '승인' : action === 'faDelete' ? '삭제' : action === 'faShow' ? '다시 공개' : '숨김'),
            detail: 'id ' + String(body.id || ''), tags: ['팬아트']
          });
        } catch (e) {}
      }
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }

    return json(res, 400, { ok: false, error: 'action' }, cors);
  }

  /* ---------- GET ---------- */
  /* v3.67.0 📋 팬 자유게시판 — 목록(최근 글만) · id 가 오면 그 글 하나 + 댓글 */
  if (q.board === '1' || q.board === 'true') {
    if (q.id) {
      const out = await board.detail({ id: String(q.id) });
      return json(res, out.ok ? 200 : (out.status || 404), out, cors);
    }
    const out = await board.list({
      cat: q.cat,
      offset: q.offset,
      limit: q.limit,
      deviceHash: queryDeviceHash(req, q)
    });
    return json(res, out.ok ? 200 : (out.status || 400), out, cors);
  }

  /* v3.62.0 🎨 팬아트 — 승인된 그림만(썸네일) · 큰 그림은 ?fa=img&id= 로 한 장씩 */
  if (q.fa === 'list' || q.fa === '1') {
    const out = await fanart.list(q.offset, q.limit);
    return json(res, out.ok ? 200 : 503, out, cors);
  }
  if (q.fa === 'img' && q.id) {
    const out = await fanart.image(String(q.id || ''));
    return json(res, out.ok ? 200 : (out.status || 404), out, cors);
  }
  if (q.tr === '1' || q.tr === 'true') {
    const out = await cheer.translate(String(q.text || ''), String(q.to || 'ko'), String(q.from || ''));
    /* v3.67.30 — 성공 응답만 CDN 1시간 캐시(기기별 값 없음 · text/to 가 URL 캐시 키) */
    return json(res, out.ok ? 200 : 502, out, out.ok ? Object.assign({}, cors, TR_CACHE) : cors);
  }

  /* v3.49.0 — 플레이리스트 팝업: 유튜브 영상 찾기 · 가사(LRCLIB). 로그인·PIN 없이 쓰는 공개 조회입니다. */
  if (q.yt === '1' || q.yt === 'true') {
    const out = await songinfo.youtube(q.artist, q.title);
    return json(res, out.ok ? 200 : (out.status || 404), out, cors);
  }
  if (q.lyrics === '1' || q.lyrics === 'true') {
    const out = await songinfo.lyrics(q.artist, q.title);
    return json(res, out.ok ? 200 : (out.status || 404), out, cors);
  }

  if (q.admin) {
    if (!adminOk(req)) return json(res, 401, { ok: false, error: 'pin_required' }, cors);
    /* v3.62.0 🎨 팬아트 검토함 — 승인 대기/공개/숨김 */
    if (q.admin === 'fanart') {
      const out = await fanart.adminList(String(q.status || 'pending'));
      return json(res, 200, out, cors);
    }
    if (q.admin === 'trfix') {
      const out = await cheer.trOverrideList();
      return json(res, 200, out, cors);
    }
    if (q.admin === 'reports') {
      const out = await cheer.reportList(String(q.status || 'all'));
      return json(res, 200, out, cors);
    }
    if (q.admin === 'book') {
      /* v3.48.0 — 이 응답에 01 입덕 계기(stories·storyTotal) · 02 팬 앙케이트(poll)가 함께 내려갑니다.
       *  v3.51.3 — 03 첫인상 vs 현인상(firstImp·firstImpCounts)도 함께 내려갑니다. */
      const out = await cheer.bookList({ player: q.player, type: q.type, all: q.all, storyPlayer: q.storyPlayer, fiPlayer: q.fiPlayer });
      return json(res, 200, out, cors);
    }
    /* v3.51.3 — 03 첫인상만 따로: 선수별·상태별(active|hidden|all) 전체 목록(관리자 화면·도구용) */
    if (q.admin === 'firstimp') {
      const out = await cheer.firstImpAdminList({ player: q.player, status: q.status });
      return json(res, 200, out, cors);
    }
    /* v3.54.0 — 04 맛집 지도 전체 목록(상태·구역·검색) · 관리자 화면·내보내기용 */
    if (q.admin === 'map') {
      const out = await cheer.mapAdminList({ status: q.status, area: q.area, q: q.q });
      return json(res, 200, out, cors);
    }
    if (q.admin === 'daily') {
      const out = await cheer.daily({ from: q.from, to: q.to, player: q.player, days: q.days });
      return json(res, 200, out, cors);
    }
    if (q.admin === 'qmap') {
      const out = await cheer.qmap({ days: q.days });
      return json(res, 200, out, cors);
    }
    if (q.admin === 'songs') {
      const out = await cheer.songTop({ days: q.days });
      return json(res, 200, out, cors);
    }
    if (q.admin === 'stats') {
      const [counts, reports] = await Promise.all([cheer.counts(), cheer.reportList('all')]);
      return json(res, 200, { ok: true, counts: counts, reports: reports.counts }, cors);
    }
    return json(res, 400, { ok: false, error: 'admin_view' }, cors);
  }

  /* v3.46.0 메시지북 — 입덕 계기 · 이번 주 팬 앙케이트 (v3.50.0: 책에 담길 한마디 조회 제거)
   *  v3.61.0 — lite=poll 이면 응원·질문 화면의 앙케이트 카드용으로 표 집계만 내려줍니다. */
  if (q.book === '1' || q.book === 'true') {
    if (q.lite === 'poll') {
      const out = await cheer.bookPoll({
        player: q.player,
        deviceHash: queryDeviceHash(req, q)
      });
      return json(res, out.ok ? 200 : (out.status || 400), out, cors);
    }
    const out = await cheer.bookPage({
      player: q.player,
      deviceHash: queryDeviceHash(req, q)
    });
    return json(res, out.ok ? 200 : (out.status || 400), out, cors);
  }

  if (q.counts === '1' || q.counts === 'true') {
    const counts = await cheer.counts();
    /* v3.67.4 — 공개 집계(counts)만 CDN 10초 캐시.
     *  선수별·오늘·노래·1초 응원 합계는 기기와 상관없는 같은 값이라 10초 늦어도 화면이 달라지지 않습니다.
     *  목록(page)·brief·메시지북·관리자 뷰와 새 글 작성(POST)은 지금처럼 no-store 그대로입니다. */
    return json(res, 200, { ok: true, counts: counts }, Object.assign({}, cors, COUNTS_CACHE));
  }

  /* 홈 MY PICK 아래 컴팩트 응원 배너 — 최신 공개 응원 1건 + 오늘 글 응원 수 */
  if (q.brief === '1' || q.brief === 'true') {
    const out = await cheer.brief({ player: q.player, deviceHash: queryDeviceHash(req, q), lang: q.lang || q.to });
    /* v3.67.30 — 성공 응답만 CDN 5분 캐시(앱은 chbClear 뒤 v 를 올려 즉시 새 값을 받음) */
    return json(res, out.ok ? 200 : (out.status || 400), out, out.ok ? Object.assign({}, cors, BRIEF_CACHE) : cors);
  }

  const out = await cheer.page({
    player: q.player,
    sort: q.sort,
    kind: q.kind,
    offset: q.offset,
    limit: q.limit,
    deviceHash: queryDeviceHash(req, q)
  });
  /* v3.67.30 — page() 가 같은 요청 안에서 이미 읽은 집계로 counts 를 함께 돌려줍니다(중복 읽기 제거).
   *  page() 가 counts 를 싣지 못한 경우에만 기존처럼 counts() 를 따로 부릅니다. */
  if (out.ok && !out.counts) out.counts = await cheer.counts();
  return json(res, out.ok ? 200 : (out.status || 400), out, cors);
};
