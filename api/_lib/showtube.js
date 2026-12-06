/* 선수 개인 유튜브('쇼튜브' 등) 채널 목록 + 최신 영상 수집
 *
 *  채널을 추가하려면 CHANNELS 배열에 한 줄만 넣으면 됩니다.
 *    { key, nameKo, label, channelId, handle, title, subscribers, subscribersAt }
 *  - key       : 앱의 선수 key (data.js PLAYERS 와 같게)
 *  - label     : 앱에서 쓰는 채널 애칭 (예: 쇼튜브)
 *  - channelId : youtube.com/feeds/videos.xml?channel_id=... 에 넣는 값
 *  - handle    : @handle (채널 바로가기)
 *  - subscribers/subscribersAt : 채널 페이지에서 확인한 구독자 수 스냅샷 (RSS 에는 없음)
 *
 *  RSS 가 막히면(데이터센터 IP 503 등) api/_lib/showtube-snapshot.js 의 마지막 확인본을 stale=true 로 내려줍니다.
 *  스냅샷은 tools/make_showtube_snapshot.js 로 다시 만들 수 있습니다.
 */

const { fetchChannel } = require('./dk-youtube');
const blocklist = require('./video-blocklist');

/* 스냅샷은 아직 생성 전일 수 있어(첫 배포) 필요할 때 읽습니다. */
function snapshotFile() {
  try { return require('./showtube-snapshot'); } catch (e) { return { CHANNELS: [] }; }
}

const CHANNELS = [
  {
    key: 'showmaker',
    nameKo: '쇼메이커',
    label: '쇼튜브',
    channelId: 'UCsWXwJFl4O5sD8bNdcZI19Q',
    handle: '@showtube722',
    title: '쇼메이커 ShowMaker',
    subscribers: '15.9만',
    subscribersAt: '2026-11-29'
  }
];

const MAX = 4;

function publicChannel(c) {
  return {
    key: c.key,
    nameKo: c.nameKo,
    label: c.label,
    id: c.channelId,
    handle: c.handle,
    title: c.title,
    url: 'https://www.youtube.com/' + c.handle,
    feed: 'https://www.youtube.com/feeds/videos.xml?channel_id=' + c.channelId,
    subscribers: c.subscribers || '',
    subscribersAt: c.subscribersAt || ''
  };
}

function snapshotFor(key) {
  const snapshot = snapshotFile();
  const row = (snapshot.CHANNELS || []).filter(function (c) { return c.key === key; })[0];
  return row || null;
}

/* 채널 하나: RSS → 프록시 → 스냅샷 (차단 채널은 어느 단계에서든 덜어 냅니다) */
async function one(c) {
  const base = publicChannel(c);
  if (blocklist.isBlockedChannel({ channelId: c.channelId, channel: c.title })) {
    return Object.assign({}, base, { videos: [], source: 'blocked', stale: false, fetchedAt: null });
  }
  try {
    const got = await fetchChannel(c.channelId, { max: MAX });
    return Object.assign({}, base, {
      videos: blocklist.filterVideos(got.videos),
      source: got.source,
      stale: false,
      fetchedAt: new Date().toISOString()
    });
  } catch (e) {
    const snap = snapshotFor(c.key);
    return Object.assign({}, base, {
      videos: blocklist.filterVideos((snap && snap.videos) || []),
      source: 'snapshot',
      stale: true,
      fetchedAt: null,
      detail: String(e && e.message ? e.message : e)
    });
  }
}

async function fetchShowtube() {
  const players = await Promise.all(CHANNELS.map(one));
  return {
    ok: players.some(function (p) { return p.videos.length > 0; }),
    players: players,
    fetchedAt: new Date().toISOString()
  };
}

module.exports = { CHANNELS, MAX, publicChannel, fetchShowtube, snapshotFor };
