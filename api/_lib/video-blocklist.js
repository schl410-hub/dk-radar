/* 유튜브 차단 채널 목록(블랙리스트)
 *
 *  딮기 시그널 영상 탭에는 아래 채널 영상을 절대 싣지 않습니다. (운영자 요청 · 2026-12-06)
 *    · 정글선생 진 영준   UCM81CAJ2_Y42-bvK1OQnAAA  @진영준
 *    · 최텐텐             UCWi8CHiFIIs6GPzm-HE0MAg  @최텐텐
 *    · 궁복동 유튜브       UCFrKhWvZ8oeJQTNP5ZabgJw  @궁복동유튜브
 *  (채널명·핸들은 2026-12-06 채널 페이지에서 확인)
 *
 *  판별 순서: channelId(가장 정확) → 핸들(@...) → 채널명(별칭·키워드).
 *  RSS·프록시·oEmbed·스냅샷은 channelId 를 안 주는 경우가 있어 이름도 함께 봅니다.
 *
 *  쓰는 곳
 *    · api/_lib/dk-youtube.js  — 피드 파싱 단계에서 제외(캐시에 들어가기 전)
 *    · api/_lib/showtube.js    — 선수 채널 수집에서 제외
 *    · api/dk-youtube.js       — 응답 직전 한 번 더 제외(옛 캐시·스냅샷 방어)
 *    · app.js                  — '＋ 내 링크 추가' 가드(같은 목록을 한 벌 더 갖고 있음 · require 불가)
 *  앱 쪽 목록과 어긋나지 않도록 tools/api_smoke.js 가 두 목록의 channelId 를 비교합니다.
 *  채널을 추가할 때는 이 파일과 app.js 의 BLOCKED_YT_CHANNELS 를 함께 고쳐 주세요.
 */

const BLOCKED_YT_CHANNELS = [
  {
    id: 'UCM81CAJ2_Y42-bvK1OQnAAA',
    name: '정글선생 진 영준',
    handle: '진영준',
    aliases: ['정글선생 진 영준', '정글선생', '진영준'],
    keywords: ['정글선생'],
    reason: '비하·렉카'
  },
  {
    id: 'UCWi8CHiFIIs6GPzm-HE0MAg',
    name: '최텐텐',
    handle: '최텐텐',
    aliases: ['최텐텐'],
    keywords: ['최텐텐'],
    reason: '비하·렉카'
  },
  {
    id: 'UCFrKhWvZ8oeJQTNP5ZabgJw',
    name: '궁복동 유튜브',
    handle: '궁복동유튜브',
    aliases: ['궁복동 유튜브', '궁복동유튜브', '궁복동'],
    keywords: ['궁복동'],
    reason: '비하·렉카'
  }
];

/* 이름 비교용 정규화 — 퍼센트 인코딩(@%EC%A7%84…), 자모 분리(NFD), 공백·기호·대소문자 차이를 지웁니다. */
function normName(value) {
  let v = String(value == null ? '' : value);
  try { v = decodeURIComponent(v); } catch (e) { /* 잘못된 인코딩은 그대로 */ }
  try { v = v.normalize('NFKC'); } catch (e) { /* normalize 미지원 환경 */ }
  return v
    .replace(/<[^>]*>/g, ' ')
    .toLowerCase()
    .replace(/[\s\u00a0\u3000·・|/\\_\-.·'"“”‘’`()\[\]{}<>~!?,:;+*&^%$#@]/g, '');
}

/* youtube.com/@handle · @handle · 퍼센트 인코딩 URL 어디서든 핸들만 뽑습니다. */
function handleOf(value) {
  const raw = String(value == null ? '' : value).trim();
  if (!raw) return '';
  let decoded = raw;
  try { decoded = decodeURIComponent(raw); } catch (e) { /* 그대로 */ }
  const m = /youtube\.com\/@([^/?#\s]+)/i.exec(decoded) || /^@([^/?#\s]+)$/.exec(decoded);
  return m ? m[1] : '';
}

function matchById(id) {
  const want = String(id == null ? '' : id).trim();
  if (!want) return null;
  for (let i = 0; i < BLOCKED_YT_CHANNELS.length; i++) {
    if (BLOCKED_YT_CHANNELS[i].id === want) return BLOCKED_YT_CHANNELS[i];
  }
  return null;
}

/* 채널명 하나로 판별 — 별칭은 정확히 일치, 키워드는 포함하면 차단 */
function isBlockedName(name) {
  const n = normName(name);
  if (!n) return null;
  for (let i = 0; i < BLOCKED_YT_CHANNELS.length; i++) {
    const c = BLOCKED_YT_CHANNELS[i];
    const names = [c.name].concat(c.aliases || []);
    for (let j = 0; j < names.length; j++) {
      if (normName(names[j]) === n) return c;
    }
    const keys = [c.name].concat(c.keywords || []);
    for (let k = 0; k < keys.length; k++) {
      const kk = normName(keys[k]);
      if (kk && n.indexOf(kk) > -1) return c;
    }
  }
  return null;
}

function isBlockedHandle(value) {
  const h = normName(handleOf(value) || (/^@/.test(String(value || '')) ? value : ''));
  if (!h) return null;
  for (let i = 0; i < BLOCKED_YT_CHANNELS.length; i++) {
    const c = BLOCKED_YT_CHANNELS[i];
    if (normName(c.handle) === h) return c;
  }
  return null;
}

/* 차단 채널이면 그 채널 항목을, 아니면 null 을 돌려줍니다.
 *   isBlockedChannel('UC…')                              — channelId
 *   isBlockedChannel({ channelId, channel })              — 영상/피드 한 건
 *   isBlockedChannel({ author, authorUrl })               — oEmbed 응답
 */
function isBlockedChannel(input) {
  if (input == null) return null;
  if (typeof input === 'string') {
    return matchById(input) || isBlockedHandle(input) || isBlockedName(input);
  }
  const o = input;
  const byId = matchById(o.channelId || o.channel_id || o.id);
  if (byId) return byId;
  const urls = [o.authorUrl, o.author_url, o.handle, o.url, o.channelUrl, o.channel_url];
  for (let i = 0; i < urls.length; i++) {
    const byHandle = isBlockedHandle(urls[i]);
    if (byHandle) return byHandle;
  }
  const names = [o.channel, o.author, o.channelName, o.channel_name, o.name, o.title];
  for (let i = 0; i < names.length; i++) {
    const byName = isBlockedName(names[i]);
    if (byName) return byName;
  }
  return null;
}

/* 영상 한 건({ id, title, channelId, channel … }) */
function isBlockedVideo(video) {
  if (!video) return null;
  return isBlockedChannel({
    channelId: video.channelId || video.channel_id,
    channel: video.channel || video.author || video.channelName,
    authorUrl: video.authorUrl || video.author_url
  });
}

function filterVideos(videos) {
  if (!Array.isArray(videos)) return videos;
  return videos.filter(function (v) { return !isBlockedVideo(v); });
}

/* /api/dk-youtube 응답 전체(공식 videos · players[].videos)에서 차단 채널을 덜어 냅니다.
 * 옛 캐시·스냅샷이 차단 채널을 들고 있어도 응답에는 나가지 않습니다. (원본은 건드리지 않음) */
function filterFeed(body) {
  if (!body || typeof body !== 'object') return body;
  const out = Object.assign({}, body);
  if (Array.isArray(out.videos)) out.videos = filterVideos(out.videos);
  if (Array.isArray(out.players)) {
    out.players = out.players.map(function (p) {
      if (!p || typeof p !== 'object') return p;
      const copy = Object.assign({}, p);
      if (isBlockedChannel({ channelId: p.id, channel: p.title, authorUrl: p.handle || p.url })) {
        copy.videos = [];
        copy.blocked = true;
        return copy;
      }
      if (Array.isArray(copy.videos)) copy.videos = filterVideos(copy.videos);
      return copy;
    });
  }
  return out;
}

module.exports = {
  BLOCKED_YT_CHANNELS,
  normName,
  handleOf,
  isBlockedName,
  isBlockedHandle,
  isBlockedChannel,
  isBlockedVideo,
  filterVideos,
  filterFeed
};
