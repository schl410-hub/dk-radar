/* 🐾 친구들 도감 7종 완주 집계 (v3.57.2)
 *
 * 앱(게임 탭 🐾 친구들 도감)은 수집 현황을 이 기기에만 저장합니다(localStorage `dk.signal.dex`).
 * 그래서 서버는 "한 기기가 7/7 을 처음 채운 순간"과 "🚗 딮붕이1 칭호를 켜고 끈 순간"만
 * 앱이 보내 준 한 줄(POST /api/ticketing { action:'dex' })로 셉니다.
 *
 *   · 같은 기기는 몇 번을 보내도 1명 — 기기 토큰(없으면 IP) 해시를 해시 필드로 두고 HSETNX 로 한 번만 기록
 *   · 닉네임·전화번호 같은 개인정보는 받지도 남기지도 않습니다. 남는 것은 기기 해시·시각·칭호 여부뿐입니다.
 *   · 기기 해시는 api/_lib/cheer.js 의 hash() (서버 비밀값 + sha256 앞 32자) — 원문은 저장하지 않습니다.
 *
 * 저장 (Upstash Redis · api/_lib/store.js)
 *   dk:dex:full         해시 { 기기해시: JSON { at, badge:'dkb1'|'', app } }  (완주자 전체 · 만료 없음)
 *   dk:dex:day:{날짜}   해시 { 기기해시: at }  (그날 처음 완주한 기기 · TTL 40일)
 */

const store = require('./store');
const cheer = require('./cheer');

const K_FULL = 'dk:dex:full';
const K_DAY = 'dk:dex:day:';
const DAY_TTL = 40 * 86400;
const BADGE = 'dkb1';
const RECENT_MAX = 8;

function num(v) { return Number(v) || 0; }

/* 기기 토큰(없으면 IP) → 저장용 해시. 원문은 어디에도 남기지 않습니다. */
function deviceKey(input) {
  const dev = String((input && input.device) || '').trim().slice(0, 80);
  if (dev) return cheer.hash('d:' + dev);
  const ip = String((input && input.ip) || '').trim();
  return cheer.hash('i:' + (ip || 'local'));
}

function parse(raw) {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    return (v && typeof v === 'object') ? v : null;
  } catch (e) { return null; }
}

/* 한 기기가 7/7 을 채웠다 — 처음이면 완주자로 세고, 이미 있으면 칭호 상태만 맞춥니다.
 *  반환: { ok, first, completers, badgeUsers } — 앱은 이 값을 화면에 쓰지 않고 조용히 넘어갑니다. */
async function report(input) {
  const key = deviceKey(input);
  const badge = input && input.badge === BADGE ? BADGE : '';
  const app = String((input && input.app) || '').slice(0, 24);
  const at = new Date().toISOString();

  /* 같은 기기는 HSETNX 로 한 번만 세지므로 따로 시간 잠금을 두지 않습니다 —
   *  7/7 을 채운 직후 칭호를 켜고 끄는 두 번째 보고가 바로 반영돼야 하기 때문입니다.
   *  (IP 속도 제한은 부르는 쪽 api/ticketing.js 의 tk.rateOk 가 맡습니다) */
  let inserted = false;
  try {
    inserted = await store.hsetnx(K_FULL, key, JSON.stringify({ at: at, badge: badge, app: app }));
  } catch (e) {
    return { ok: false, error: 'store_error' };
  }
  let first = false;
  if (inserted) {
    first = true;
    try { await store.hsetnx(K_DAY + cheer.kstDate(), key, at, DAY_TTL); } catch (e) {}
  } else {
    /* 이미 완주한 기기 — 칭호를 켜고 끈 경우만 값이 바뀝니다(완주 시각은 그대로). */
    let prev = null;
    try { prev = parse(await store.hget(K_FULL, key)); } catch (e) { prev = null; }
    if (prev && String(prev.badge || '') !== badge) {
      prev.badge = badge;
      try { await store.hset(K_FULL, key, JSON.stringify(prev)); } catch (e) {}
    }
  }

  const sum = await summary({ light: true });
  return { ok: true, first: first, completers: sum.completers, badgeUsers: sum.badgeUsers };
}

/* 관리자 화면 지표 — 완주자·딮붕이1 배지 보유·오늘/최근 7일 새 완주·최근 완주 시각 */
async function summary(opts) {
  let full = {};
  try { full = (await store.hgetall(K_FULL)) || {}; } catch (e) { full = {}; }

  const keys = Object.keys(full);
  let badgeUsers = 0;
  let firstAt = '';
  let lastAt = '';
  const rows = [];
  keys.forEach(function (k) {
    const v = parse(full[k]) || {};
    if (v.badge === BADGE) badgeUsers++;
    const at = String(v.at || '');
    if (at && (!firstAt || at < firstAt)) firstAt = at;
    if (at && (!lastAt || at > lastAt)) lastAt = at;
    rows.push({ at: at, badge: v.badge === BADGE ? BADGE : '' });
  });

  /* 오늘·최근 7일 — 날짜별 해시를 하루씩 읽습니다(하루 = HGETALL 1회). */
  const days = {};
  let today = 0;
  let week = 0;
  for (let i = 0; i < 7; i++) {
    const d = cheer.kstDate(Date.now() - i * 86400000);
    let h = {};
    try { h = (await store.hgetall(K_DAY + d)) || {}; } catch (e) { h = {}; }
    const n = Object.keys(h).length;
    if (i === 0) today = n;
    if (n) days[d] = n;
    week += n;
  }

  const out = {
    ok: true,
    completers: keys.length,
    badgeUsers: badgeUsers,
    today: today,
    week: week,
    days: days,
    firstAt: firstAt || null,
    lastAt: lastAt || null,
    at: new Date().toISOString()
  };
  if (!(opts && opts.light)) {
    out.recent = rows.filter(function (r) { return !!r.at; })
      .sort(function (a, b) { return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; })
      .slice(0, RECENT_MAX);
  }
  return out;
}

/* 관리자 — 집계 초기화(검증·테스트로 쌓인 완주를 지울 때). 완주 시각·날짜별 기록만 지웁니다. */
async function resetAll() {
  const keys = [K_FULL];
  for (let i = 0; i <= 40; i++) keys.push(K_DAY + cheer.kstDate(Date.now() - i * 86400000));
  if (store.backend() === 'redis') {
    try {
      let cursor = '0';
      for (let guard = 0; guard < 20; guard++) {
        const raw = await store.cmd(['SCAN', cursor, 'MATCH', 'dk:dex:day:*', 'COUNT', '500']);
        const list = Array.isArray(raw) ? raw : [];
        (Array.isArray(list[1]) ? list[1] : []).forEach(function (k) { keys.push(String(k)); });
        cursor = String(list[0] || '0');
        if (cursor === '0') break;
      }
    } catch (e) { /* SCAN 이 막혀도 위 고정 키는 지웁니다 */ }
  }
  let cleared = 0, failed = 0;
  for (let i = 0; i < keys.length; i++) {
    try { await store.del(keys[i]); cleared++; } catch (e) { failed++; }
  }
  return { ok: failed === 0, cleared: cleared, failed: failed, at: new Date().toISOString() };
}

module.exports = { K_FULL, K_DAY, BADGE, deviceKey, report, summary, resetAll, num };
