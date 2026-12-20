/* POST /api/subscribe — 기기의 웹 푸시 구독 + 알림 설정(선수별 솔랭·방송 / DK 공식 경기 / 라이브 방송) 저장
 *   v3.67.29 — 안드로이드 네이티브 앱(APK) 구독도 같은 목록(dk:subs)에 저장합니다.
 *     POST { fcmToken, prefs, lang, ua }  또는  { subscription: { endpoint: 'fcm://<token>' }, … }
 *     → endpoint: 'fcm://<token>', platform: 'android-fcm', fcmToken. prefs·언어·점검·만료 정리는 웹 구독과 100% 같습니다.
 *
 *   prefs.solo  : 솔로랭크·인게임 알림을 받을 선수 키 배열 (v3.20.0 부터 선수별 🔔 그대로)
 *   prefs.show  : 라이브 방송·방송국 공지 알림을 받을 선수 키 배열 (없으면 = 모든 선수, 예전 기기 호환)
 *   prefs.live  : 라이브 방송 알림 전체 켜기/끄기
 *   prefs.notice: 방송국 공지 알림 전체 켜기/끄기
 * POST /api/subscribe  {action:'test'} — 요청한 기기 1대에만 테스트 알림(서버 경유, iOS 대응 · delayMs 최대 15초 · v3.67.28)
 * DELETE /api/subscribe — 구독 해지
 * GET /api/subscribe?endpoint=... — 이 기기가 서버에 등록돼 있는지 확인 (status · prefs 요약 포함)
 */
const { json, fail, readBody } = require('./_lib/http');
const store = require('./_lib/store');
const push = require('./_lib/push');
const subsmeta = require('./_lib/subsmeta');
const subidx = require('./_lib/subidx');
const { PLAYERS } = require('./_lib/players');

const SUBS_KEY = 'dk:subs';
const MAX_SUBS = 1000;
const ALLOWED_SOLO = PLAYERS.map(function (p) { return p.key; });

/* v3.67.4 — 기기 1대 요약 사본(dk:sub:idx)은 api/_lib/subidx.js 로 옮겼습니다.
 *  (POST·GET·DELETE·만료 정리가 같은 규칙을 쓰도록 한 곳에 모음) */
/* 테스트 알림: 저장된 구독 전체가 아니라 "요청을 보낸 그 기기 한 대"에만 보냅니다.
 * iOS 는 앱을 보고 있을 때 배너가 묻히므로 기본 3초 뒤에 보내고,
 * v3.67.28 — 앱을 닫고 화면을 꺼도 도착하는지 보는 [앱 닫고 10초 뒤 테스트]를 위해 최대 15초까지 기다립니다. */
const TEST_DELAY_MS = 3000;
const TEST_DELAY_MAX = 15000;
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
      message: '서버에 VAPID 키(또는 FCM 서비스 계정)가 없어 테스트 알림을 보낼 수 없어요.'
    });
  }
  /* 웹 푸시 구독(subscription) · 안드로이드 FCM 토큰(fcmToken / endpoint fcm://…) 둘 다 받습니다. */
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
  /* v3.67.29 — 안드로이드 FCM 구독인데 서버에 FIREBASE_SERVICE_ACCOUNT_JSON 이 아직 없을 때 */
  if (result.status === 'not_configured') {
    return json(res, 503, {
      ok: false, error: 'push_not_configured', status: result.status,
      message: sub.fcmToken
        ? '서버에 FCM 서비스 계정 키(FIREBASE_SERVICE_ACCOUNT_JSON)가 없어 앱 알림을 보낼 수 없어요.'
        : '서버에 VAPID 키가 없어 테스트 알림을 보낼 수 없어요.'
    });
  }
  /* 만료(410 · FCM UNREGISTERED) 구독이면 30일 기억해 두고 renew:true 를 함께 돌려줍니다.
   * 웹 앱은 브라우저에 남은 구독을 버리고 새 구독을 한 번만 다시 받습니다.
   * 안드로이드 앱은 FCM 토큰을 새로 받아 다시 등록합니다. */
  const gone = result.status === 'gone';
  if (gone) await push.markGone(push.subId(sub.endpoint));
  return json(res, 502, {
    ok: false, error: 'push_failed', status: result.status, code: result.code || 0, renew: gone,
    message: gone
      ? (sub.fcmToken ? '이 기기의 앱 알림 토큰이 만료됐어요. 알림을 다시 켜 주세요.' : '이 기기의 푸시 구독이 만료됐어요. 알림을 다시 켜 주세요.')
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

/* 구독자 수 — 목록 없이 요약(dk:subs:meta)에서. 없으면 0(응답의 total 만 쓰이는 값). */
async function subsTotal() {
  try {
    const meta = await store.getJSON(subsmeta.META_KEY);
    const n = Number(meta && meta.total);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
  } catch (e) { return 0; }
}

/* v3.67.30 — 만료 표시(dk:push:gone:{id})와 구독자 수 요약(dk:subs:meta)을 MGET 1회로 함께 읽습니다.
 *  앱을 열 때마다 오는 '변화 없음' POST 와 하루 1회 구독 점검에서 명령 2개를 1개로 줄입니다. */
async function goneAndMeta(id) {
  try {
    const pre = await store.getJSONMany([push.goneKey(id), subsmeta.META_KEY]);
    const gone = !!(Array.isArray(pre) && pre[0]);
    const meta = Array.isArray(pre) ? pre[1] : null;
    const n = Number(meta && meta.total);
    return { gone: gone, total: Number.isFinite(n) && n >= 0 ? Math.round(n) : 0, meta: meta };
  } catch (e) {
    return { gone: false, total: 0, meta: null };
  }
}

/* v3.67.30 — '사본이 목록 전체를 반영했는지'(dk:sub:idx:full)와 구독자 수 요약을 MGET 1회로. */
async function fullAndTotal() {
  try {
    const pre = await store.getJSONMany([subidx.FULL_KEY, subsmeta.META_KEY]);
    const full = !!(Array.isArray(pre) && pre[0] && pre[0].at);
    const n = Number(Array.isArray(pre) && pre[1] && pre[1].total);
    return { full: full, total: Number.isFinite(n) && n >= 0 ? Math.round(n) : 0 };
  } catch (e) {
    return { full: false, total: 0 };
  }
}

/* v3.65.3 — 구독자 목록을 쓸 때 작은 요약(dk:subs:meta)도 함께 남깁니다.
 *  1분 크론이 대상 숫자(구독자 수·켜 둔 알림 수)를 목록 전체(약 0.5MB) 없이 알 수 있게.
 * v3.67.30 — prevMeta(읽어 둔 직전 요약)를 주면, 숫자·집계가 같을 때(시각 at 만 다름) SET 을 생략합니다. */
async function saveSubs(subs, prevMeta) {
  await store.setJSON(SUBS_KEY, subs);
  const nextMeta = subsmeta.of(subs);
  if (prevMeta !== undefined && subsmeta.sameCounts(prevMeta, nextMeta)) return;
  try { await store.setJSON(subsmeta.META_KEY, nextMeta); } catch (e) { /* 요약 실패는 저장 결과를 바꾸지 않습니다 */ }
}

/* 해시 사본도 목록과 함께 맞춥니다 — 저장한 기기 1대만 갱신(HSET 1회). */
async function saveSubsFor(subs, row) {
  await saveSubs(subs);
  if (row && row.id) await subidx.put(row.id, row);
}

/* 이 기기의 저장된 행과 들어온 내용이 같은지 — 같으면 목록 전체(약 0.5MB)를 다시 쓰지 않습니다.
 *  · 앱은 이제 설정이 바뀔 때만 POST 하지만, 새로 연 기기·예전 앱은 같은 값을 다시 올릴 수 있습니다.
 *  · keys·prefs·lang·ua 가 모두 같을 때만 '변화 없음'으로 봅니다. */
function sameRow(existing, sub, prefs, lang, ua) {
  if (!existing || !sub) return false;
  /* v3.67.29 — 안드로이드 FCM 행은 keys 대신 fcmToken(endpoint fcm://…)으로 비교합니다. */
  const existingFcm = String(existing.fcmToken || (/^fcm:\/\//i.test(String(existing.endpoint || '')) ? String(existing.endpoint).replace(/^fcm:\/\//i, '') : ''));
  if (sub.fcmToken || existingFcm) {
    if (!sub.fcmToken) return false;
    if (existingFcm !== String(sub.fcmToken)) return false;
    if (String(existing.endpoint || '') !== String(sub.endpoint || '')) return false;
  } else {
    if (!existing.keys || !sub.keys) return false;
    if (String(existing.keys.p256dh || '') !== String(sub.keys.p256dh || '')) return false;
    if (String(existing.keys.auth || '') !== String(sub.keys.auth || '')) return false;
  }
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
      const id = subId(endpoint);
      /* v3.67.26 — truth=1: 기기별 사본(dk:sub:idx)을 믿지 않고 정본 목록(dk:subs)에서
       *  실제로 있는지 확인합니다. 앱은 하루 1회 점검(verifyPush)에서만 이 길로 옵니다.
       *  정본에 없으면 사본을 지워 다음 사본 조회도 '없음'으로 맞추고 missing 을 돌려줍니다. */
      const truth = url.searchParams.get('truth') === '1';
      let row = await subidx.get(id);
      let total = 0;
      /* v3.67.30 — 만료 표시 · 구독자 수 요약 · 사본완성 표시를 MGET 1회로 함께 읽습니다(기존 최대 3번). */
      let pre = [null, null, null];
      try { const got = await store.getJSONMany([push.goneKey(id), subsmeta.META_KEY, subidx.FULL_KEY]); if (Array.isArray(got)) pre = got; } catch (e) { pre = [null, null, null]; }
      const gone = !!pre[0];
      const metaTotal = (function () { const n = Number(pre[1] && pre[1].total); return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0; })();
      const full = !!(pre[2] && pre[2].at);
      if (truth) {
        const subs = await loadSubs();
        total = subs.length;
        const hit = subs.filter(function (s) { return s.id === id; })[0] || null;
        if (hit) {
          row = subidx.rowOf(hit);
          await subidx.put(id, hit);   /* 사본이 없었거나 낡았으면 정본 값으로 다시 채움 */
        } else {
          row = null;
          await subidx.del(id);        /* 사본만 남은 유령 기기 정리 */
        }
      } else if (row) {
        total = metaTotal;
      } else if (full) {
        /* 사본이 한 번 목록 전체로 채워졌으면 '칸 없음'은 곧 '목록에 없음'입니다 — 목록을 읽지 않습니다. */
        total = metaTotal;
      } else {
        /* v3.67.4 — 사본이 없으면(배포 직후·새 기기) 목록으로 확인하고 그 자리에서 다시 채웁니다. */
        const subs = await loadSubs();
        total = subs.length;
        const hit = subs.filter(function (s) { return s.id === id; })[0] || null;
        if (hit) {
          row = subidx.rowOf(hit);
          try { await store.setJSON(subsmeta.META_KEY, subsmeta.of(subs)); } catch (e) {}
        }
        /* 목록으로 확인한 김에 사본도 한 번에 채워 둡니다(다음부터는 목록을 읽지 않음). */
        await subidx.rebuild(subs);
      }
      /* v3.67.3 — 앱이 앱을 열 때 구독 상태를 스스로 점검합니다.
       *   registered : 서버 목록에 그대로 있음
       *   missing    : 목록에 없음(다른 기기 저장에 밀려 사라진 경우 등) → 앱이 다시 POST
       *   gone       : 410 Gone 으로 만료 표시된 구독 → 앱이 unsubscribe→subscribe 로 교체 */
      const status = gone ? 'gone' : (row ? 'registered' : 'missing');
      return json(res, 200, {
        ok: true, registered: !!row, gone: gone, status: status, id: id,
        prefs: row ? row.prefs : null, total: total, durable: store.durable()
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

  const endpoint = body.endpoint || (body.subscription && body.subscription.endpoint)
    || (body.fcmToken ? 'fcm://' + String(body.fcmToken).trim() : '')
    || url.searchParams.get('endpoint') || '';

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

  /* v3.67.4 — DELETE: 목록에서 지우고 사본도 같이 지웁니다.
   *  사본이 목록 전체를 반영한 상태(isFull)이고 그 기기 칸도 없으면 목록에 없는 기기라
   *  목록(0.6MB)을 읽지 않고 바로 'removed:false' 로 답합니다.
   *  (사본이 아직 없다면 목록을 꼭 읽습니다 — 지워야 할 행이 남아 있을 수 있으니까요.) */
  if (req.method === 'DELETE') {
    const delId = subId(endpoint);
    const delRow = await subidx.get(delId);
    if (!delRow) {
      /* v3.67.30 — 사본완성 표시와 구독자 수요약을 MGET 1회로 함께 읽습니다(기존 2번). */
      const ft = await fullAndTotal();
      if (ft.full) return json(res, 200, { ok: true, removed: false, total: ft.total });
    }
    let list;
    try { list = await loadSubs(); } catch (e) { return json(res, 503, { ok: false, error: 'store_missing' }); }
    const before = list.length;
    const left = list.filter(function (s) { return s.endpoint !== endpoint; });
    if (before === left.length) {
      /* 사본만 남은 상태 — 사본을 지우고 끝냅니다. */
      await subidx.del(delId);
      return json(res, 200, { ok: true, removed: false, total: before });
    }
    try { await saveSubs(left); } catch (e) { return json(res, 503, { ok: false, error: 'store_error' }); }
    await subidx.del(delId);
    return json(res, 200, { ok: true, removed: true, total: left.length });
  }

  const sub = push.normSubscription(body.subscription || body);
  if (!sub) return fail(res, 400, '푸시 구독 정보(endpoint · keys)가 올바르지 않아요');

  const prefs = cleanPrefs(body.prefs);
  let lang = TEST_LANGS.indexOf(body.lang) > -1 ? body.lang : '';
  const id = subId(sub.endpoint);
  const now = new Date().toISOString();

  /* v3.67.4 — 빠른 '변화 없음' 판정.
   *  앱은 앱을 열 때마다 한 번 POST 합니다(내용이 그대로여도). 예전에는 그때마다
   *  구독자 목록(0.6MB)을 읽어 비교했습니다. 이제 그 기기의 사본(약 0.6KB)만 읽어
   *  같으면 목록을 읽지도 쓰지도 않고 끝냅니다.
   *  (사본은 목록을 저장할 때 같이 맞추므로, 다르면 아래 목록 경로로 내려가 정확히 맞춥니다.) */
  /* v3.67.26 — force:true 면 사본의 '변화 없음' 빠른 스킵을 건너뛰고 정본(dk:subs)을 직접
   *  읽어 없으면 추가·저장합니다(정본에서 빠진 기기를 앱이 되살릴 때). */
  const force = body.force === true;
  const fast = force ? null : await subidx.get(id);
  let goneKnown = null;     /* v3.67.30 — fast 경로에서 함께 읽은 만료 여부를 아래 정본 경로에서 재사용 */
  let metaKnown = undefined; /* fast 경로에서 함께 읽은 구독자 수 요약(바뀌지 않았으면 SET 생략) */
  if (fast) {
    const uaFast = String(body.ua || fast.ua || '').slice(0, 180);
    const langFast = lang || fast.lang || '';
    const same = String(fast.p || '') === String((sub.keys && sub.keys.p256dh) || '')
      && String(fast.a || '') === String((sub.keys && sub.keys.auth) || '')
      && String(fast.lang || '') === String(langFast || '')
      && String(fast.ua || '') === uaFast
      && JSON.stringify(fast.prefs || {}) === JSON.stringify(prefs || {});
    /* v3.67.30 — 만료(410) 표시와 구독자 수 요약을 MGET 1회로 함께 읽습니다(기존 GET 2번).
     *  만료 표시가 있으면 사본으로 끝내지 않고 아래 renew 경로로 내려갑니다. */
    const gm = await goneAndMeta(id);
    goneKnown = gm.gone;
    metaKnown = gm.meta;
    if (same && !gm.gone) {
      return json(res, 200, {
        ok: true, id: id, created: false, unchanged: true, prefs: fast.prefs,
        lang: fast.lang || '', total: gm.total, durable: store.durable(),
        pushReady: push.ready()
      });
    }
  }

  let subs;
  try { subs = await loadSubs(); } catch (e) { return json(res, 503, { ok: false, error: 'store_missing' }); }
  /* 410 Gone 으로 사라진 구독입니다(보통 점검·테스트 발송에서 확인됨).
   * 그대로 저장하면 영원히 알림이 오지 않으므로 저장하지 않고 renew:true 로 답합니다.
   * 앱은 이 응답을 받으면 기존 구독을 unsubscribe 하고 새 구독을 받아 다시 보냅니다. */
  if (goneKnown === null ? await push.isGone(id) : goneKnown) {
    const kept = subs.filter(function (s) { return s.id !== id; });
    if (kept.length !== subs.length) {
      try { await saveSubs(kept); } catch (e) { /* 지우기 실패해도 응답은 그대로 */ }
    }
    return json(res, 200, {
      ok: true, renew: true, expired: true, id: id, created: false, prefs: prefs,
      total: kept.length, durable: store.durable(),
      pushReady: push.ready()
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
      /* v3.67.26 — force 로 정본을 확인한 김에 사본도 정본 값으로 맞춥니다.
       * v3.67.30 — 사본이 비어 있었을 때도 여기서 채워, 다음 POST 마다 정본(0.6MB)을 다시 읽지 않게 합니다.
       *  (이미 같은 값이면 subidx.put 이 HSET 을 건너뜁니다) */
      try { await subidx.put(id, existing, fast); } catch (e) {}
      return json(res, 200, {
        ok: true, id: id, created: false, unchanged: true, prefs: existing.prefs,
        lang: existing.lang || '', total: subs.length, durable: store.durable(),
        pushReady: push.ready()
      });
    }
  }

  if (existing) {
    existing.prefs = prefs;
    existing.updatedAt = now;
    existing.ua = String(body.ua || existing.ua || '').slice(0, 180);
    /* v3.67.29 — 안드로이드 FCM 행 표시를 확실히 남깁니다(예전 행 호환). */
    if (sub.fcmToken) { existing.platform = 'android-fcm'; existing.fcmToken = sub.fcmToken; }
    /* 언어는 새로 왔을 때만 바꿉니다 (예전 클라이언트가 지우지 않게) */
    if (lang) existing.lang = lang;
  } else {
    if (subs.length >= MAX_SUBS) return fail(res, 507, '구독이 너무 많아요');
    const row = { id: id, endpoint: sub.endpoint, prefs: prefs, ua: String(body.ua || (inherit && inherit.ua) || '').slice(0, 180), createdAt: now, updatedAt: now };
    /* v3.67.29 — 웹 푸시 행은 keys, 안드로이드 앱 행은 fcmToken·platform 을 저장합니다. */
    if (sub.fcmToken) { row.platform = 'android-fcm'; row.fcmToken = sub.fcmToken; }
    else { row.keys = sub.keys; }
    if (lang) row.lang = lang;
    subs.push(row);
  }

  /* 옛 구독이 실제로 만료(410)면 그 행을 지웁니다 — 같은 기기의 죽은 구독이 쌓이지 않게.
   *  만료 표시가 없으면 그대로 둡니다(남의 endpoint 로 남의 구독을 지우는 길을 막습니다). */
  if (inherit && inherit.id !== id) {
    let gone = false;
    try { gone = await push.isGone(inherit.id); } catch (e) { gone = false; }
    if (gone) {
      subs = subs.filter(function (s) { return s.id !== inherit.id; });
      await subidx.del(inherit.id);   /* v3.67.4 — 사본도 같이 지움 */
    }
  }

  try { await saveSubs(subs, metaKnown); } catch (e) { return json(res, 503, { ok: false, error: 'store_error' }); }
  /* v3.67.4 — 방금 저장한 그 기기의 사본(약 0.6KB)만 맞춥니다(HSET 1회 · 값이 같으면 생략).
   *  다음에 앱을 열 때 목록(0.6MB)을 읽지 않고 '변화 없음'으로 끝낼 수 있게. */
  const savedRow = subs.filter(function (s) { return s.id === id; })[0] || null;
  if (savedRow) await subidx.put(id, savedRow, fast);
  return json(res, 200, { ok: true, id: id, created: !existing, prefs: prefs, lang: lang || (existing && existing.lang) || '', total: subs.length, durable: store.durable(), pushReady: push.ready() });
};
