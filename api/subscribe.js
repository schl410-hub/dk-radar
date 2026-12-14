/* POST /api/subscribe — 기기의 웹 푸시 구독 + 알림 설정(선수별 솔랭·방송 / DK 공식 경기 / 라이브 방송) 저장
 *
 *   prefs.solo  : 솔로랭크·인게임 알림을 받을 선수 키 배열 (v3.20.0 부터 선수별 🔔 그대로)
 *   prefs.show  : 라이브 방송·방송국 공지 알림을 받을 선수 키 배열 (없으면 = 모든 선수, 예전 기기 호환)
 *   prefs.live  : 라이브 방송 알림 전체 켜기/끄기
 *   prefs.notice: 방송국 공지 알림 전체 켜기/끄기
 * POST /api/subscribe  {action:'test'} — 요청한 기기 1대에만 테스트 알림(서버 경유, iOS 대응)
 * DELETE /api/subscribe — 구독 해지
 * GET /api/subscribe?endpoint=... — 이 기기가 서버에 등록돼 있는지 확인
 */
const { json, fail, readBody } = require('./_lib/http');
const store = require('./_lib/store');
const push = require('./_lib/push');
const subsmeta = require('./_lib/subsmeta');
const { PLAYERS } = require('./_lib/players');

const SUBS_KEY = 'dk:subs';
const MAX_SUBS = 1000;
const ALLOWED_SOLO = PLAYERS.map(function (p) { return p.key; });

/* 테스트 알림: 저장된 구독 전체가 아니라 "요청을 보낸 그 기기 한 대"에만 보냅니다.
 * iOS 는 앱을 보고 있을 때 배너가 묻히므로 기본 3초 뒤에 보내고, 최대 5초까지만 기다립니다. */
const TEST_DELAY_MS = 3000;
const TEST_DELAY_MAX = 5000;
const TEST_GAP_SEC = 15;
const TEST_TEXT_MAX = 120;
const TEST_LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];

function cleanText(value, fallback) {
  const text = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  return (text || fallback).slice(0, TEST_TEXT_MAX);
}

/* 한 기기 1대 전용 테스트 발송 — 구독 목록(DB)은 읽지도 쓰지도 않습니다. */
async function sendTestPush(res, body) {
  if (!push.ready()) {
    return json(res, 503, {
      ok: false, error: 'push_not_configured',
      message: '서버에 VAPID 키가 없어 테스트 알림을 보낼 수 없어요.'
    });
  }
  const sub = push.normSubscription(body.subscription || body);
  if (!sub) return fail(res, 400, '푸시 구독 정보(endpoint · keys)가 올바르지 않아요');

  const rawDelay = Number(body.delayMs);
  const delay = Number.isFinite(rawDelay) && rawDelay >= 0
    ? Math.min(TEST_DELAY_MAX, Math.round(rawDelay))
    : TEST_DELAY_MS;

  /* 같은 기기에서 연타하면 막습니다 (저장소가 없어도 테스트 자체는 보냅니다) */
  try {
    const hits = await store.incr('dk:test:' + subId(sub.endpoint), TEST_GAP_SEC);
    if (hits > 1) {
      return json(res, 429, {
        ok: false, error: 'too_many_requests', retryAfter: TEST_GAP_SEC,
        message: '방금 테스트 알림을 보냈어요. ' + TEST_GAP_SEC + '초 뒤에 다시 시도해 주세요.'
      });
    }
  } catch (e) { /* 저장소가 없으면 연타 제한만 건너뜁니다 */ }

  const lang = TEST_LANGS.indexOf(body.lang) > -1 ? body.lang : 'ko';
  const payload = {
    title: cleanText(body.title, '딮기 시그널 · 테스트 알림'),
    body: cleanText(body.body, '테스트 알림이에요. 새 소식이 이렇게 도착해요.'),
    tag: 'dk-signal-test',
    url: './',
    kind: 'test',
    /* v3.39.0 — 알림의 lang 도 기기 화면 언어로 (잠금화면·음성 안내가 한국어로 고정되지 않게) */
    lang: lang
  };

  if (delay) await new Promise(function (resolve) { setTimeout(resolve, delay); });

  let result;
  try {
    result = await push.send(sub, payload);
  } catch (e) {
    result = { status: 'error', message: (e && e.message) || 'send_failed' };
  }

  if (result.status === 'sent' || result.status === 'dry_run') {
    return json(res, 200, {
      ok: true, sent: true, delayMs: delay, lang: lang, tag: payload.tag,
      title: payload.title, dryRun: result.status === 'dry_run', broadcast: false
    });
  }
  /* 만료(410) 구독이면 30일 기억해 두고 renew:true 를 함께 돌려줍니다.
   * 앱은 이 값을 보고 브라우저에 남은 구독을 버리고 새 구독으로 한 번만 다시 보냅니다. */
  const gone = result.status === 'gone';
  if (gone) await push.markGone(push.subId(sub.endpoint));
  return json(res, 502, {
    ok: false, error: 'push_failed', status: result.status, code: result.code || 0, renew: gone,
    message: gone
      ? '이 기기의 푸시 구독이 만료됐어요. 알림을 다시 켜 주세요.'
      : '테스트 알림을 보내지 못했어요. 잠시 뒤 다시 시도해 주세요.'
  });
}

function subId(endpoint) {
  return push.subId(endpoint);
}

function cleanPrefs(raw) {
  const prefs = raw && typeof raw === 'object' ? raw : {};
  const solo = Array.isArray(prefs.solo) ? prefs.solo.filter(function (k) { return ALLOWED_SOLO.indexOf(k) > -1; }) : [];
  const out = {
    solo: Array.from(new Set(solo)),
    official: prefs.official !== false,
    live: prefs.live !== false,
    notice: prefs.notice !== false,
    /* v3.58.0 🙈 스포일러 방지 — 켜면 결과 알림(솔랭 결과·공식 경기 결과)만 서버가 빼고,
     * 경기 시작·일정 알림은 그대로 보냅니다. 값을 안 보내는 예전 앱은 꺼짐(false)입니다.
     * 공식 경기 알림을 이미 꺼 둔 기기는 prefs.official=false 라 결과 알림도 함께 꺼진 채로 이어집니다. */
    spoilerBlock: prefs.spoilerBlock === true
  };
  /* 선수별 '방송·공지' 알림 (v3.20.0)
   *  - 새 앱은 켜 둔 선수 목록을 show 로 보냅니다. 목록에 없는 선수의 라이브·방송국 공지는 보내지 않습니다.
   *  - 예전 앱(이 값을 안 보내는 기기)은 show 가 없으므로 지금까지처럼 모든 선수 알림을 받습니다.
   *  - 솔로랭크·인게임은 기존처럼 prefs.solo 가 그대로 담당합니다. */
  if (Array.isArray(prefs.show)) {
    out.show = Array.from(new Set(prefs.show.filter(function (k) { return ALLOWED_SOLO.indexOf(k) > -1; })));
  }
  return out;
}

async function loadSubs() {
  const subs = await store.getJSON(SUBS_KEY);
  return Array.isArray(subs) ? subs : [];
}

/* v3.65.3 — 구독자 목록을 쓸 때 작은 요약(dk:subs:meta)도 함께 남깁니다.
 *  1분 크론이 대상 숫자(구독자 수·켜 둔 알림 수)를 목록 전체(약 0.5MB) 없이 알 수 있게. */
async function saveSubs(subs) {
  await store.setJSON(SUBS_KEY, subs);
  try { await store.setJSON(subsmeta.META_KEY, subsmeta.of(subs)); } catch (e) { /* 요약 실패는 저장 결과를 바꾸지 않습니다 */ }
}

/* 이 기기의 저장된 행과 들어온 내용이 같은지 — 같으면 목록 전체(약 0.5MB)를 다시 쓰지 않습니다.
 *  · 앱은 이제 설정이 바뀔 때만 POST 하지만, 새로 연 기기·예전 앱은 같은 값을 다시 올릴 수 있습니다.
 *  · keys·prefs·lang·ua 가 모두 같을 때만 '변화 없음'으로 봅니다. */
function sameRow(existing, sub, prefs, lang, ua) {
  if (!existing || !existing.keys || !sub || !sub.keys) return false;
  if (String(existing.keys.p256dh || '') !== String(sub.keys.p256dh || '')) return false;
  if (String(existing.keys.auth || '') !== String(sub.keys.auth || '')) return false;
  if (String(existing.lang || '') !== String(lang || '')) return false;
  if (String(existing.ua || '') !== String(ua || '')) return false;
  try {
    if (JSON.stringify(existing.prefs || {}) !== JSON.stringify(prefs || {})) return false;
  } catch (e) { return false; }
  return true;
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') return json(res, 204, {});

  const url = new URL(req.url || '/api/subscribe', 'https://dk-signal.vercel.app');

  if (req.method === 'GET') {
    const endpoint = url.searchParams.get('endpoint') || '';
    if (!endpoint) return fail(res, 400, 'endpoint 가 필요해요');
    try {
      const subs = await loadSubs();
      const id = subId(endpoint);
      const hit = subs.filter(function (s) { return s.endpoint === endpoint; })[0];
      /* v3.67.3 — 앱이 앱을 열 때 구독 상태를 스스로 점검합니다.
       *   registered : 서버 목록에 그대로 있음
       *   missing    : 목록에 없음(다른 기기 저장에 밀려 사라진 경우 등) → 앱이 다시 POST
       *   gone       : 410 Gone 으로 만료 표시된 구독 → 앱이 unsubscribe→subscribe 로 교체 */
      let gone = false;
      try { gone = await push.isGone(id); } catch (e) { gone = false; }
      const status = gone ? 'gone' : (hit ? 'registered' : 'missing');
      return json(res, 200, {
        ok: true, registered: !!hit, gone: gone, status: status, id: hit ? hit.id : id,
        prefs: hit ? hit.prefs : null, total: subs.length, durable: store.durable()
      });
    } catch (e) {
      return json(res, 200, { ok: false, registered: false, status: 'unknown', error: 'storage_unavailable' });
    }
  }

  if (req.method !== 'POST' && req.method !== 'DELETE') return fail(res, 405, 'GET · POST · DELETE 만 지원해요');

  const body = await readBody(req);
  if (!body) return fail(res, 400, 'JSON 본문이 필요해요');

  /* 테스트 알림은 저장소·구독 목록과 무관하게 이 기기 한 대에만 보냅니다 */
  if (req.method === 'POST' && body.action === 'test') return sendTestPush(res, body);

  const endpoint = body.endpoint || (body.subscription && body.subscription.endpoint) || url.searchParams.get('endpoint') || '';

  /* 구독 정보는 인스턴스가 바뀌어도 남아야 하므로 저장소가 필수입니다.
   * (로컬 개발·검증에서만 DK_ALLOW_MEMORY_STORE=1 로 메모리 저장을 허용) */
  if (!store.durable() && process.env.DK_ALLOW_MEMORY_STORE !== '1') {
    return json(res, 503, {
      ok: false,
      error: 'store_missing',
      message: '서버 저장소(Upstash Redis)가 아직 연결되지 않았어요. Vercel 프로젝트에 저장소를 붙이면 푸시 구독이 켜집니다.'
    });
  }

  if (!endpoint) return fail(res, 400, 'endpoint 가 필요해요');

  let subs;
  try { subs = await loadSubs(); } catch (e) { return json(res, 503, { ok: false, error: 'store_missing' }); }

  if (req.method === 'DELETE') {
    const before = subs.length;
    subs = subs.filter(function (s) { return s.endpoint !== endpoint; });
    /* 이미 목록에 없는 기기면 쓸 것도 없습니다(예전 앱이 90초마다 DELETE 하던 경로). */
    if (before === subs.length) return json(res, 200, { ok: true, removed: false, total: subs.length });
    try { await saveSubs(subs); } catch (e) { return json(res, 503, { ok: false, error: 'store_error' }); }
    return json(res, 200, { ok: true, removed: true, total: subs.length });
  }

  const sub = push.normSubscription(body.subscription || body);
  if (!sub) return fail(res, 400, '푸시 구독 정보(endpoint · keys)가 올바르지 않아요');

  const prefs = cleanPrefs(body.prefs);
  let lang = TEST_LANGS.indexOf(body.lang) > -1 ? body.lang : '';
  const id = subId(sub.endpoint);
  const now = new Date().toISOString();
  /* 410 Gone 으로 사라진 구독입니다(보통 점검·테스트 발송에서 확인됨).
   * 그대로 저장하면 영원히 알림이 오지 않으므로 저장하지 않고 renew:true 로 답합니다.
   * 앱은 이 응답을 받으면 기존 구독을 unsubscribe 하고 새 구독을 받아 다시 보냅니다. */
  if (await push.isGone(id)) {
    const kept = subs.filter(function (s) { return s.id !== id; });
    if (kept.length !== subs.length) {
      try { await saveSubs(kept); } catch (e) { /* 지우기 실패해도 응답은 그대로 */ }
    }
    return json(res, 200, {
      ok: true, renew: true, expired: true, id: id, created: false, prefs: prefs,
      total: kept.length, durable: store.durable(),
      pushReady: !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY)
    });
  }

  const existing = subs.filter(function (s) { return s.id === id; })[0];

  /* v3.61.0 — 서비스 워커가 백그라운드에서 구독을 갈아끼울 때(pushsubscriptionchange ·
   *  앱을 며칠 안 열어 만료·교체된 경우) 옛 endpoint 를 함께 보냅니다.
   *  SW 는 localStorage 를 못 읽어 prefs 를 모르므로, 옛 구독의 알림 설정·언어·UA 를 새 구독으로 옮깁니다.
   *  (안 옮기면 선수별 솔로랭크·방송 알림이 기본값으로 초기화된 새 행이 저장됩니다.)
   *  옛 행 삭제는 그 구독이 실제로 만료(410 Gone)일 때만 — 남의 endpoint 로 남의 구독을 지우는 길을 막습니다. */
  let inherit = null;
  if (!existing && body.oldEndpoint && String(body.oldEndpoint) !== sub.endpoint) {
    const oldId = subId(String(body.oldEndpoint));
    inherit = subs.filter(function (s) { return s.id === oldId; })[0] || null;
  }
  if (inherit) {
    /* 앱이 prefs 를 안 보낸 경우(SW 갱신)에만 옛 설정을 물려받습니다 — 앱이 보낸 값이 항상 최신입니다. */
    if (!body.prefs) Object.assign(prefs, cleanPrefs(inherit.prefs));
    if (!lang && inherit.lang) lang = inherit.lang;
  }

  /* v3.65.3 — 들어온 구독이 저장된 행과 똑같으면 목록 전체를 다시 쓰지 않습니다.
   *  (예전에는 앱이 90초마다 같은 값을 올려도 매번 GET dk:subs + SET dk:subs = 약 1MB 가 나갔습니다.)
   *  앱 응답 모양은 그대로라 알림 동작·설정 화면에는 차이가 없습니다. */
  if (existing) {
    const alsoUa = String(body.ua || existing.ua || '').slice(0, 180);
    const alsoLang = lang || existing.lang || '';
    if (sameRow(existing, sub, prefs, alsoLang, alsoUa)) {
      return json(res, 200, {
        ok: true, id: id, created: false, unchanged: true, prefs: existing.prefs,
        lang: existing.lang || '', total: subs.length, durable: store.durable(),
        pushReady: !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY)
      });
    }
  }

  if (existing) {
    existing.prefs = prefs;
    existing.updatedAt = now;
    existing.ua = String(body.ua || existing.ua || '').slice(0, 180);
    /* 언어는 새로 왔을 때만 바꿉니다 (예전 클라이언트가 지우지 않게) */
    if (lang) existing.lang = lang;
  } else {
    if (subs.length >= MAX_SUBS) return fail(res, 507, '구독이 너무 많아요');
    const row = { id: id, endpoint: sub.endpoint, keys: sub.keys, prefs: prefs, ua: String(body.ua || (inherit && inherit.ua) || '').slice(0, 180), createdAt: now, updatedAt: now };
    if (lang) row.lang = lang;
    subs.push(row);
  }

  /* 옛 구독이 실제로 만료(410)면 그 행을 지웁니다 — 같은 기기의 죽은 구독이 쌓이지 않게.
   *  만료 표시가 없으면 그대로 둡니다(남의 endpoint 로 남의 구독을 지우는 길을 막습니다). */
  if (inherit && inherit.id !== id) {
    let gone = false;
    try { gone = await push.isGone(inherit.id); } catch (e) { gone = false; }
    if (gone) subs = subs.filter(function (s) { return s.id !== inherit.id; });
  }

  try { await saveSubs(subs); } catch (e) { return json(res, 503, { ok: false, error: 'store_error' }); }
  return json(res, 200, { ok: true, id: id, created: !existing, prefs: prefs, lang: lang || (existing && existing.lang) || '', total: subs.length, durable: store.durable(), pushReady: !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) });
};
