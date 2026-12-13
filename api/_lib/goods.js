/* 딮기 시그널 · 🛍️ 굿즈 오픈런 연습 서버 랭킹 (v3.63)
 *
 * games/goods.html 이 한 판이 끝날 때(결제 성공·품절·자동 취소) 결과를 보냅니다.
 *   POST /api/ticketing  { action:'goods', mode, success, durationMs, goals:[pid…], goalOpts:[[pid,mark,size]…], price, lang, nickname, tag, title, titleId }
 *   GET  /api/ticketing?goods=1   → 모드별 최단 기록 TOP 10 · 누적/오늘/모드별 성공률 · 인기 목표 상품 (공개)
 *   GET  /api/ticketing?goods=1 (X-Admin-Pin) → 최근 성공 기록·모드별 최고 기록까지
 *   POST { action:'resetGoods' } (관리자 PIN) — 검증 기록 0으로
 *
 * 저장 (Upstash Redis · api/_lib/store.js)
 *   dk:gd:all            해시 { n, ok, fail, practice:n, practice:ok … }
 *   dk:gd:{KST날짜}      해시 같은 필드 (TTL 30일)
 *   dk:gd:lb:{주차}:{모드} 정렬 집합 score = 결제까지 ms
 *                        member = `닉네임\u0001시각\u0001id\u0001배지\u0001#태그\u0001칭호\u00017번째칭호ID\u0001목표조합`
 *                        (v3.66.0 — 8번째 칸 목표 조합 `pid~mark~size|pid~mark~size`. 코드로 저장하고
 *                         이름은 보는 사람 언어로 화면에서 그립니다. 7칸짜리 옛 기록도 그대로 읽습니다)
 *   dk:gd:best           해시 { mode: JSON { ms, nick, at } }
 *   dk:gd:recent         JSON 배열 (최근 성공 20건 · TTL 30일)
 *   dk:gd:goal           해시 { pid: 목표로 고른 횟수 }
 *   dk:gd:rl:{IP해시}    속도 제한
 *
 * 개인정보: 이름·전화·주소는 받지 않습니다. 팬이 직접 정한 닉네임·태그·칭호와 기록만 남습니다.
 */
const crypto = require('crypto');
const store = require('./store');
const cheer = require('./cheer');
const tk = require('./ticketing');

const TTL = 30 * 86400;
const RECENT_MAX = 20;
const LEADER_MAX = 10;
const LEADER_KEEP = 200;
const RATE_WINDOW = 600;
const RATE_MAX = 120;

const MODES = tk.MODES;
const MODE_LABEL = { easy: '연습', normal: '실전', final: '지옥' };   /* 티켓팅(쉬움/보통/어려움)과 다른 이름 */
const ANON = tk.ANON;
const ANON_MARK = '\u0002';

/* 목표로 고를 수 있는 상품 6종 — 인기 순위에 이 이름으로 보여 줍니다. */
const PROD_NAME = {
  jacket: '26 시즌 자켓',
  shirt: '26 시즌 유니폼',
  worlds: '월즈 자켓',
  fan: '딮붕이 왕부채',
  mood: '딮붕이 무드등',
  rabbit: '딮끼 인형'
};
const PROD_IDS = Object.keys(PROD_NAME);

const K_ALL = 'dk:gd:all';
const K_DAY = 'dk:gd:';
const K_LB = 'dk:gd:lb:';
const K_BEST = 'dk:gd:best';
const K_RECENT = 'dk:gd:recent';
const K_GOAL = 'dk:gd:goal';
const K_RL = 'dk:gd:rl:';

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}
function rateOf(ok, plays) {
  if (!plays) return 0;
  return Math.round((ok / plays) * 1000) / 10;
}

/* 목표 상품 목록 — 중복 제거, 6종 중 최대 3개 */
function cleanGoals(raw) {
  const list = Array.isArray(raw) ? raw : (raw ? [raw] : []);
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const pid = String(list[i] == null ? '' : list[i]).trim().toLowerCase();
    if (PROD_IDS.indexOf(pid) < 0) continue;
    if (out.indexOf(pid) > -1) continue;
    out.push(pid);
    if (out.length >= 3) break;
  }
  return out;
}

/* v3.66.0 — 랭킹 둘째 줄에 그릴 '목표 조합'. 이름이 아니라 코드로 저장해 화면에서 현지화합니다.
 *  입력 [[pid, mark, size]…] → [{pid, mark, size}…] (최대 3개 · 상품 6종만) */
const MARK_RE = /^[a-z]{1,12}$/;
const SIZE_RE = /^[A-Za-z0-9]{1,4}$/;
function cleanGoalOpts(raw) {
  const list = Array.isArray(raw) ? raw : [];
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const row = list[i];
    if (!row) continue;
    const arr = Array.isArray(row) ? row : [row.pid, row.mark, row.size];
    const pid = String(arr[0] == null ? '' : arr[0]).trim().toLowerCase();
    if (PROD_IDS.indexOf(pid) < 0) continue;
    const mark = String(arr[1] == null ? '' : arr[1]).trim().toLowerCase();
    const size = String(arr[2] == null ? '' : arr[2]).trim().toUpperCase();
    out.push({
      pid: pid,
      mark: MARK_RE.test(mark) ? mark : 'none',
      size: SIZE_RE.test(size) ? size : 'ONE'
    });
    if (out.length >= 3) break;
  }
  return out;
}

/* 목표 조합 → member 8번째 칸 (pid~mark~size 를 | 로 이음) */
function encodeGoals(goals) {
  return (goals || []).map(function (g) { return [g.pid, g.mark, g.size].join('~'); }).join('|').slice(0, 120);
}

/* member → 목표 조합. 닉네임이 없으면 익명 표식(\u0002anon:시각:id) 뒤 \u0001 한 칸에만 들어 있습니다. */
function goalsOfMember(member, anon) {
  const raw = String(member || '');
  if (anon) {
    const i = raw.indexOf('\u0001');
    return i > -1 ? decodeGoals(raw.slice(i + 1)) : [];
  }
  return decodeGoals(raw.split('\u0001')[7]);
}

/* member 8번째 칸 → [{pid, mark, size}…] · 옛 7칸 기록은 빈 배열 */
function decodeGoals(raw) {
  const s = String(raw || '');
  if (!s) return [];
  const out = [];
  s.split('|').forEach(function (chunk) {
    const p = chunk.split('~');
    const pid = String(p[0] || '').toLowerCase();
    if (PROD_IDS.indexOf(pid) < 0) return;
    const mark = String(p[1] || 'none').toLowerCase();
    const size = String(p[2] || 'ONE').toUpperCase();
    out.push({ pid: pid, mark: MARK_RE.test(mark) ? mark : 'none', size: SIZE_RE.test(size) ? size : 'ONE' });
  });
  return out.slice(0, 3);
}

function ipOf(req) {
  if (!req || !req.headers) return '';
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  if (fwd) return fwd;
  const sock = req.socket || req.connection;
  return String((sock && (sock.remoteAddress || sock.remoteAddr)) || '');
}

async function rateOk(req) {
  try {
    const ip = ipOf(req);
    if (!ip) return true;
    const key = K_RL + crypto.createHash('sha256').update('dk-gd-ip:' + ip).digest('hex').slice(0, 16);
    const n = await store.incr(key, RATE_WINDOW);
    return n <= RATE_MAX;
  } catch (e) {
    return true;
  }
}

function boardKey(mode, week) {
  return K_LB + (week || tk.kstWeek().key) + ':' + mode;
}

function anonMember() {
  return ANON_MARK + 'anon:' + Date.now() + ':' + Math.random().toString(36).slice(2, 8);
}

/* 한 판 기록 — { ok, mode, success, ms, nick, nickError, goals } */
async function record(body, req, opts) {
  const b = body || {};
  const mode = tk.normMode(b.mode);
  const success = b.success === true || String(b.success) === 'true';
  const ms = tk.normMs(b.durationMs || b.ms);
  const lang = tk.normLang(b.lang);
  const goals = cleanGoals(b.goals || b.goal);
  const goalOpts = cleanGoalOpts(b.goalOpts || b.goalopts);
  const price = Math.min(1000000, num(b.price));

  const checked = tk.checkNickname(b.nickname, opts);
  let nick = checked.nick;
  let nickError = checked.error;
  const tag = nick ? tk.cleanTag(b.tag) : '';
  const title = nick ? tk.cleanTitle(b.title) : '';
  /* v3.65.4 — 칭호 ID 도 함께 저장합니다(보는 사람 언어로 랭킹에 다시 그리기 위해) */
  const titleId = nick ? tk.cleanTitleId(b.titleId) : '';
  const badge = cheer.BADGES.indexOf(b.badge) > -1 ? b.badge : '';
  if (nick) {
    try {
      const blocked = await store.hget('dk:tk:blocked', tk.nickKey(nick));
      if (blocked) { nick = ''; nickError = 'nick_blocked'; }
    } catch (e) { /* 차단 확인 실패는 기록을 막지 않습니다 */ }
  }

  const now = new Date().toISOString();
  const day = tk.kstDate(0);

  try {
    const cmds = [];
    const fields = [
      ['n', 1], [success ? 'ok' : 'fail', 1],
      [mode + ':n', 1], [mode + ':' + (success ? 'ok' : 'fail'), 1]
    ];
    fields.forEach(function (f) {
      cmds.push(store.hincrby(K_ALL, f[0], f[1]));
      cmds.push(store.hincrby(K_DAY + day, f[0], f[1], TTL));
    });
    /* 인기 목표 상품 — 이번 판에서 목표로 고른 상품마다 1 */
    goals.forEach(function (pid) { cmds.push(store.hincrby(K_GOAL, pid, 1)); });
    await Promise.all(cmds);
  } catch (e) {
    return { ok: false, error: 'store_error' };
  }

  /* 모드별 최고 기록(성공 · 결제까지 짧을수록 좋음) */
  if (success && ms > 0) {
    try {
      const raw = await store.hget(K_BEST, mode);
      let cur = null;
      try { cur = raw ? JSON.parse(raw) : null; } catch (e) { cur = null; }
      if (!cur || !cur.ms || ms < Number(cur.ms)) {
        await store.hset(K_BEST, mode, JSON.stringify({ ms: ms, nick: nick || ANON, tag: tag, at: now }));
      }
    } catch (e) {}
  }

  /* 모드별 랭킹 — 성공한 판만. 같은 닉네임은 가장 빠른 한 줄만 남깁니다. */
  if (success && ms > 0) {
    try {
      if (!nick) {
        /* v3.66.0 — 익명 기록도 목표 조합을 남깁니다(익명 표식 뒤 \u0001 한 칸) */
        await store.zadd(boardKey(mode), ms, anonMember() + '\u0001' + encodeGoals(goalOpts));
      } else {
        const key = tk.nickKey(nick);
        let rows = [];
        try { rows = await store.zrange(boardKey(mode), 0, LEADER_KEEP - 1, true); } catch (e) { rows = []; }
        let drop = null, keep = false;
        for (let i = 0; i < (rows || []).length; i++) {
          const m = tk.parseMember(rows[i].member);
          if (m.anon) continue;
          if (tk.nickKey(m.nick) !== key) continue;
          if (Number(rows[i].score) <= ms) { keep = true; break; }
          drop = rows[i].member;
          break;
        }
        if (!keep) {
          if (drop) { try { await store.zrem(boardKey(mode), drop); } catch (e) {} }
          const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
          await store.zadd(boardKey(mode), ms, nick + '\u0001' + now + '\u0001' + id + '\u0001' +
            (badge || '') + '\u0001' + (tag || '') + '\u0001' + (title || '') + '\u0001' + (titleId || '') +
            '\u0001' + encodeGoals(goalOpts));
        }
      }
      if (store.backend() === 'redis') {
        try { await store.cmd(['ZREMRANGEBYRANK', boardKey(mode), String(LEADER_KEEP), '-1']); } catch (e) {}
      }
    } catch (e) {}
  }

  /* 최근 성공 기록 (관리자 · 앱 랭킹 옆 '방금 성공' 줄) */
  if (success) {
    try {
      const list = (await store.getJSON(K_RECENT)) || [];
      const arr = Array.isArray(list) ? list : [];
      arr.unshift({
        nick: nick || ANON, tag: tag, title: title, titleId: titleId, badge: badge || null,
        mode: mode, ms: ms, price: price, goals: goals, goalOpts: goalOpts, lang: lang, at: now
      });
      await store.setJSON(K_RECENT, arr.slice(0, RECENT_MAX), TTL);
    } catch (e) {}
  }

  return {
    ok: true, mode: mode, success: success, ms: ms, goals: goals,
    nick: nick || ANON, nickError: nickError || null
  };
}

function bucket(hash, prefix) {
  const h = hash || {};
  return { plays: num(h[prefix + 'n']), ok: num(h[prefix + 'ok']) };
}
function totals(hash) {
  const n = num((hash || {}).n);
  const ok = num((hash || {}).ok);
  return { plays: n, ok: ok, fail: Math.max(0, n - ok), rate: rateOf(ok, n) };
}

async function board(mode, blocked, week) {
  let rows = [];
  try { rows = await store.zrange(boardKey(mode, week), 0, LEADER_KEEP - 1, true); } catch (e) { rows = []; }
  const seen = {};
  const out = [];
  (rows || []).forEach(function (r) {
    const m = tk.parseMember(r.member);
    const key = m.anon ? m.id : tk.nickKey(m.nick);
    if (seen[key]) return;
    if (blocked && blocked[tk.nickKey(m.nick)]) return;
    seen[key] = 1;
    /* v3.66.0 — 8번째 칸 목표 조합(옛 7칸 기록·익명 표식 없는 옛 기록은 빈 배열) */
    out.push({ nick: m.nick, ms: Number(r.score) || 0, at: m.at, badge: m.badge || '', tag: m.tag || '', title: m.title || '', titleId: m.titleId || '', goals: goalsOfMember(r.member, m.anon) });
  });
  return out.slice(0, LEADER_MAX).map(function (r, i) {
    return { rank: i + 1, nick: r.nick, ms: r.ms, at: r.at, badge: r.badge || '', tag: r.tag || '', title: r.title || '', titleId: r.titleId || '', goals: r.goals };
  });
}

async function summary(withAdmin) {
  let allHash = {}, dayHash = {}, blockedHash = {}, goalHash = {};
  try {
    const got = await Promise.all([
      store.hgetall(K_ALL), store.hgetall(K_DAY + tk.kstDate(0)),
      store.hgetall('dk:tk:blocked'), store.hgetall(K_GOAL)
    ]);
    allHash = got[0] || {};
    dayHash = got[1] || {};
    blockedHash = got[2] || {};
    goalHash = got[3] || {};
  } catch (e) { /* 저장소가 없으면 0으로 */ }

  const week = tk.kstWeek();
  const blocked = {};
  Object.keys(blockedHash || {}).forEach(function (k) { blocked[k] = 1; });

  const boards = {};
  for (let i = 0; i < MODES.length; i++) boards[MODES[i]] = await board(MODES[i], blocked, week.key);

  const byMode = {};
  MODES.forEach(function (m) {
    const t = bucket(allHash, m + ':');
    byMode[m] = { plays: t.plays, ok: t.ok, fail: Math.max(0, t.plays - t.ok), rate: rateOf(t.ok, t.plays), label: MODE_LABEL[m] };
  });

  const goalTotal = PROD_IDS.reduce(function (a, pid) { return a + num(goalHash[pid]); }, 0);
  const goals = PROD_IDS.map(function (pid) {
    const n = num(goalHash[pid]);
    return { pid: pid, name: PROD_NAME[pid], n: n, share: goalTotal ? Math.round(n / goalTotal * 1000) / 10 : 0 };
  }).sort(function (a, b) { return b.n - a.n; });

  const out = {
    ok: true,
    at: new Date().toISOString(),
    total: totals(allHash),
    today: totals(dayHash),
    byMode: byMode,
    modes: MODES.map(function (m) { return { key: m, label: MODE_LABEL[m] }; }),
    leaderboard: boards,
    goals: goals,
    week: { key: week.key, week: week.week, start: week.start, resetAt: week.resetAt }
  };

  if (withAdmin) {
    let recent = [], best = {};
    try { recent = (await store.getJSON(K_RECENT)) || []; } catch (e) { recent = []; }
    try {
      const bh = (await store.hgetall(K_BEST)) || {};
      Object.keys(bh).forEach(function (m) {
        try { best[m] = JSON.parse(bh[m]); } catch (e) { best[m] = null; }
      });
    } catch (e) { best = {}; }
    out.recent = Array.isArray(recent) ? recent.slice(0, RECENT_MAX) : [];
    out.best = best;
    out.limits = { recentMax: RECENT_MAX, leaderMax: LEADER_MAX, goalsMax: 3 };
  }

  return out;
}

async function resetAll() {
  const keys = { [K_ALL]: 1, [K_BEST]: 1, [K_RECENT]: 1, [K_GOAL]: 1 };
  MODES.forEach(function (m) { keys[boardKey(m)] = 1; });
  for (let i = 0; i <= 40; i++) keys[K_DAY + tk.kstDate(i)] = 1;
  if (store.backend() === 'redis') {
    try {
      let cursor = '0';
      for (let guard = 0; guard < 20; guard++) {
        const raw = await store.cmd(['SCAN', cursor, 'MATCH', 'dk:gd:*', 'COUNT', '500']);
        const list = Array.isArray(raw) ? raw : [];
        const batch = Array.isArray(list[1]) ? list[1] : [];
        batch.forEach(function (k) {
          const key = String(k);
          if (key.indexOf(K_RL) === 0) return;
          keys[key] = 1;
        });
        cursor = String(list[0] || '0');
        if (cursor === '0') break;
      }
    } catch (e) {}
  }
  const list = Object.keys(keys);
  let cleared = 0, failed = 0;
  for (let i = 0; i < list.length; i++) {
    try { await store.del(list[i]); cleared++; } catch (e) { failed++; }
  }
  return { ok: failed === 0, cleared: cleared, failed: failed, at: new Date().toISOString() };
}

module.exports = {
  MODES, MODE_LABEL, PROD_NAME, PROD_IDS, LEADER_MAX, RECENT_MAX,
  cleanGoals, cleanGoalOpts, encodeGoals, decodeGoals,
  rateOk, record, summary, resetAll
};
