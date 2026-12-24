/* 지난 알림 보관함 — 팬이 놓친 알림을 앱 안에서 다시 볼 수 있게 Redis `dk:notif:recent` 에 남깁니다.
 *
 *  · 남기는 값: { id, at, kind, player, mode, champ, acct, title, body, url } 뿐입니다.
 *    발송 성공/실패·도달률 같은 수치는 이 키에 넣지 않습니다(관리자 앱 전용 · pushlog 담당).
 *    endpoint · 기기 정보도 저장하지 않습니다.
 *  · 실제로 발송을 시도한 알림만 broadcast() 에서 기록합니다(테스트 알림 제외).
 *  · v3.24.1(2026-12-02): 앱 시트의 「이전 알림 더보기」가 7일을 넘어 볼 수 있도록
 *    보관 기간을 30일로 늘렸습니다(최대 MAX 건 · 오래된 것부터 버림).
 *  · /api/config 가 GET 응답의 notifRecent 로 내려주고, 앱의 🔔 지난 알림 시트가 15건씩 이어 그립니다.
 */
const store = require('./store');
const { PLAYERS } = require('./players');

const KEY = 'dk:notif:recent';
const MAX = 120;
const DAYS = 30;
const DAY_MS = 86400000;
const TITLE_MAX = 120;
const BODY_MAX = 180;
const KINDS = { solo: 1, ingame: 1, live: 1, notice: 1, official: 1, broadcast: 1 };

function clip(s, n) {
  const v = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  return v.length > n ? v.slice(0, n - 1) + '…' : v;
}

/* 선수 이름(한국어)이 제목에 있으면 player 키를 붙입니다 — 예전 pushlog 기록을 되살릴 때 씁니다. */
function playerOf(title) {
  const s = String(title || '');
  for (let i = 0; i < PLAYERS.length; i++) {
    if (s.indexOf(PLAYERS[i].nameKo) > -1) return PLAYERS[i].key;
  }
  return '';
}

/* 같은 판에 있던 프로 배지 — 흘림색(같은 팀) / 상대 팀. 이름·팀 코드만 남깁니다. */
function prosOf(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 8).map(function (p) {
    return {
      name: clip(p && (p.name || p.nameKo), 40),
      team: clip(p && p.team, 12),
      ally: !!(p && p.ally)
    };
  }).filter(function (p) { return p.name; });
}

/* v3.67.41 — 예전 기록(제목에 '(부계정)' 같은 역할 라벨이 붙던 시기)을 읽을 때도 라벨 없이 이름만 보이게 정리합니다.
 *  제목 앞 '{선수 이름}(부계정)' / '{name} (alt)' 같은 꼬리표만 떼고, 본문 끝 Riot ID(Smash#KR2)는 그대로 둡니다. */
const LEGACY_ALT_LABELS = '부계정|alt|サブ|小号|小號|acc phụ|secundaria|secundária|บัญชีรอง|akun alt';
const LEGACY_ALT_RE = new RegExp('^(\\s*[^·()]{1,24}?)\\s*\\((?:' + LEGACY_ALT_LABELS + ')\\)(?=\\s*(?:·|$))', 'i');
function stripLegacyAltLabel(s) {
  return String(s == null ? '' : s).replace(LEGACY_ALT_RE, '$1');
}

function clean(row) {
  const r = row && typeof row === 'object' ? row : {};
  const kind = KINDS[String(r.kind || '')] ? String(r.kind) : 'etc';
  const at = r.at && !isNaN(Date.parse(r.at)) ? new Date(r.at).toISOString() : new Date().toISOString();
  const out = {
    id: String(r.id || (kind + '-' + Date.parse(at))).slice(0, 80),
    at: at,
    kind: kind,
    player: String(r.player || '').slice(0, 24),
    mode: String(r.mode || '').slice(0, 16),
    title: clip(stripLegacyAltLabel(r.title), TITLE_MAX),
    body: clip(r.body, BODY_MAX),
    url: /^https?:\/\//.test(String(r.url || '')) || /^\.?\//.test(String(r.url || '')) ? String(r.url).slice(0, 300) : ''
  };
  /* v3.67.48 — 아레나 3v3(queueId 1750) 배지·문구를 알림함에서도 구분할 수 있게 queueId 를 보존합니다. */
  const queueId = Number(r.queueId) || 0;
  if (queueId > 0) out.queueId = Math.round(queueId);
  const champ = clip(r.champ, 40);
  if (champ) out.champ = champ;
  /* v3.39.0 — 지난 알림함이 화면 언어로 제목을 다시 그릴 때 쓰는 값들.
   *  · kda   : '12/7/12' (솔로랭크 결과 제목)
   *  · win   : true/false (승/패)
   *  · count : 한 번에 끝난 판 수 (솔로랭크 N경기)
   *  · mins  : 경기 시작 몇 분 전 (공식 경기 40분 전)
   * 예전 기록에는 없으므로 앱이 제목 문자열에서 읽어 내는 폴백을 함께 둡니다. */
  const kda = clip(r.kda, 20);
  if (kda) out.kda = kda;
  if (typeof r.win === 'boolean') out.win = r.win;
  const count = Number(r.count) || 0;
  if (count > 0) out.count = Math.min(99, Math.round(count));
  const mins = Number(r.mins) || 0;
  if (mins > 0) out.mins = Math.min(999, Math.round(mins));
  /* v3.67.41 — 지난 알림도 역할 라벨 없이 Riot ID 배지만 붙습니다. (acct.role 은 화면이 배지 표시 여부를 고르는 값) */
  const acct = r.acct && typeof r.acct === 'object' ? r.acct : null;
  if (acct && acct.riotId) {
    out.acct = { role: acct.role === 'alt' ? 'alt' : 'main', riotId: clip(acct.riotId, 40) };
  }
  const pros = prosOf(r.pros);
  if (pros.length) out.pros = pros;
  return out;
}

/* 7일이 지난 기록을 버립니다. */
function prune(list, days) {
  const limit = Date.now() - (days || DAYS) * DAY_MS;
  return list.filter(function (e) { return Date.parse(e.at) >= limit; });
}

function listFrom(raw, days) {
  const list = Array.isArray(raw) ? raw : [];
  return prune(list.map(clean).filter(function (e) { return e.kind !== 'etc' || e.title; }), days).slice(0, MAX);
}

/* 예전 발송 기록(dk:pushlog · 최근 15건)에서 지난 알림 목록을 되살립니다.
 * notiflog 가 비어 있는 첫 배포 직후에도 팬이 실제로 받은 알림을 볼 수 있게 하는 폴백입니다.
 * pushlog 의 성공/실패 수치는 여기로 넘기지 않습니다 — kind·title·at 만 씁니다. */
function fromPushLog(rows, days) {
  const list = (Array.isArray(rows) ? rows : []).map(function (r) {
    const kind = String((r && r.type) || '');
    return clean({
      id: 'pl-' + String((r && r.at) || ''),
      at: r && r.at,
      kind: KINDS[kind] ? kind : 'broadcast',
      player: playerOf(r && r.title),
      title: r && r.title,
      body: '',
      url: ''
    });
  });
  return prune(list, days).slice(0, MAX);
}

/* 알림 1건을 보관함에 남깁니다. 실패해도 발송 결과에 영향이 없도록 호출 쪽에서 감쌉니다. */
async function note(payload) {
  const p = payload || {};
  const kind = String(p.kind || '');
  if (kind === 'test' || !KINDS[kind]) return null;
  const entry = clean({
    /* tag 는 같은 알림을 두 번 보내도 한 줄로 유지하는 키입니다(예: ingame-도란-123). */
    id: p.tag || (kind + '-' + Date.now()),
    at: new Date().toISOString(),
    kind: kind,
    player: p.player || '',
    mode: p.mode || '',
    queueId: p.queueId || 0,
    champ: p.champ || '',
    kda: p.kda || '',
    win: typeof p.win === 'boolean' ? p.win : null,
    count: p.count || 0,
    mins: p.mins || 0,
    acct: p.acct || null,
    pros: p.pros || [],
    title: p.title || '',
    body: p.body || '',
    url: p.url || ''
  });
  let current = [];
  try {
    const hit = await store.getJSON(KEY);
    current = Array.isArray(hit) ? hit : [];
  } catch (e) { current = []; }
  const next = prune([entry].concat(current.filter(function (e) { return e && e.id !== entry.id; }))).slice(0, MAX);
  try { await store.setJSON(KEY, next, DAYS * 24 * 3600); } catch (e) { /* 기록 실패는 무시 */ }
  return entry;
}

module.exports = { KEY, MAX, DAYS, note, listFrom, fromPushLog, clean };
