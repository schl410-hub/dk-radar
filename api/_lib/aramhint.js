/* v3.67.42 — ❄️ 칼바람 나락(ARAM) 우선 조회 힌트 (api/solo.js · api/check.js 공용)
 *
 * 왜 필요한가 —
 *   GET /api/solo?aram=1 은 5인의 KR 계정 15개를 한 번에 다 훑지 않고 Riot 한도(100req/2m)를 지키려고
 *   회차마다 몇 개씩만 새로 조회합니다. 그래서 "지금 막 칼바람을 뛴 계정"이 라운드로빈 뒤로 밀리면
 *   recorder.py 가 그 판을 한참(또는 아예) 받아 가지 못했습니다.
 *   최근 칼바람 흔적이 있는 계정을 앞으로 당겨 그 계정부터 조회합니다.
 *
 * 힌트 모음 (모두 최근 6시간 이내만 인정):
 *   ① check.js 가 칼바람 인게임을 감지해 남긴 dk:aram:hint:{riotId}  ({ riotId, player, at })
 *   ② 지난 알림함(dk:notif:recent)의 칼바람 알림 — mode:'aram' 이거나 제목에 칼바람/ARAM
 *   ③ 솔랭 캐시(dk:cache:solo) players[].matches[] 안의 칼바람 판(queueId 450 · mode:'aram')
 *   ④ aram ids 캐시(dk:riot:aram:ids:*)의 hit.has === true (최근에 받아 둔 칼바람 판 ID 가 있는 계정)
 *
 * 우선순위 점수 (높을수록 먼저):
 *   계정(Riot ID) 직접 힌트 100 · 선수 단위 힌트 50 · 최근 칼바람 ID 보유 20
 */
const WINDOW_MS = 6 * 3600 * 1000;   /* 최근 6시간 */

function toMs(v) {
  if (typeof v === 'number' && isFinite(v)) return v > 0 ? v : 0;
  const s = String(v == null ? '' : v).trim();
  if (!s) return 0;
  const n = Date.parse(s);
  return isFinite(n) && n > 0 ? n : 0;
}

function isAramText(s) {
  return /칼바람|ARAM|极地大乱斗|極地大亂鬥|大乱闘|乱闘|ARAM/i.test(String(s || ''));
}

function hitHasAram(hit) {
  if (!hit || !Array.isArray(hit.ids)) return false;
  /* has 가 없는 예전 형식(초기 배포분)은 ids 가 있을 때 칼바람 기록이 있는 것으로 봅니다. */
  return hit.has === true || (hit.has == null && hit.ids.length > 0);
}

function newestGameNum(hit) {
  const ids = hit && Array.isArray(hit.ids) ? hit.ids : [];
  let max = 0;
  for (let i = 0; i < ids.length; i++) {
    const s = String(ids[i] || '');
    const k = s.lastIndexOf('_');
    const n = k > 0 ? Number(s.slice(k + 1)) : 0;
    if (isFinite(n) && n > max) max = n;
  }
  return max;
}

/* 입력: { notifRecent, soloCache, hintKeys:[{riotId, hit}], now }
 *   → { byRiotId:{riotId:true}, byPlayer:{playerKey:true} } */
function collectAramHints(opts) {
  const o = opts || {};
  const now = Number(o.now) || Date.now();
  const fresh = function (at) {
    const t = toMs(at);
    return t > 0 && now - t <= WINDOW_MS && t <= now + 60000;
  };
  const byRiotId = {};
  const byPlayer = {};
  function add(riotId, player, at) {
    if (!fresh(at)) return;
    const rid = String(riotId || '').trim();
    const pk = String(player || '').trim().toLowerCase();
    if (rid) byRiotId[rid] = true;
    else if (pk) byPlayer[pk] = true;
  }

  /* ① check.js 칼바람 인게임 힌트 */
  (Array.isArray(o.hintKeys) ? o.hintKeys : []).forEach(function (h) {
    if (h && h.hit) add(h.riotId, h.hit.player, h.hit.at);
  });

  /* ② 지난 알림함 (notiflog) */
  (Array.isArray(o.notifRecent) ? o.notifRecent : []).forEach(function (e) {
    if (!e || typeof e !== 'object') return;
    const mode = String(e.mode || '').toLowerCase();
    if (mode !== 'aram' && !isAramText(String(e.title || '') + ' ' + String(e.body || ''))) return;
    add(e.acct && e.acct.riotId, e.player, e.at);
  });

  /* ③ 솔랭 캐시에 섞여 있는 칼바람 판 */
  const sc = o.soloCache && typeof o.soloCache === 'object' ? o.soloCache : null;
  if (sc && Array.isArray(sc.players)) {
    sc.players.forEach(function (p) {
      if (!p || !Array.isArray(p.matches)) return;
      p.matches.forEach(function (m) {
        if (!m || typeof m !== 'object') return;
        const isAram = String(m.mode || '').toLowerCase() === 'aram' || Number(m.queueId) === 450;
        if (!isAram) return;
        add(m.acct && m.acct.riotId, p.key, m.ts);
      });
    });
  }

  return { byRiotId: byRiotId, byPlayer: byPlayer };
}

/* row = aramList 의 계정 행 ({ playerKey, account:{riotId}, hit }) */
function aramPriority(row, hints) {
  if (!row) return 0;
  const h = hints || {};
  let score = 0;
  const rid = row.account && row.account.riotId;
  if (rid && h.byRiotId && h.byRiotId[rid]) score += 100;
  else if (row.playerKey && h.byPlayer && h.byPlayer[String(row.playerKey).toLowerCase()]) score += 50;
  if (hitHasAram(row.hit)) score += 20;
  return score;
}

module.exports = { WINDOW_MS, collectAramHints, aramPriority, hitHasAram, newestGameNum, isAramText };
