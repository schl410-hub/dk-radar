/* POST /api/pop — 진입 팝업(서포트·투표) 노출/클릭/숨김 집계 (v3.27.0 · 언어별 v3.28.2)
 *
 *   body: { popId: 'showmaker-9th' | 'smash-2nd' | 'vote',
 *           event: 'open' | 'click' | 'hide' | 'deposit' | 'msgbook' | 'source',
 *           lang: 'ko' | 'en' | 'ja' | 'zh' | 'tw' | 'vi' | 'es' | 'pt' | 'th' | 'id' }
 *
 *   v3.32.0 — 서포트 폼 버튼(입금폼 deposit · 메시지북 폼 msgbook · 원문 X source)을 종류별로도 셉니다.
 *   앱은 버튼을 누를 때 종류 이벤트 + 기존 click 을 함께 보내, 총 클릭(click) 숫자는 그대로 이어집니다.
 *
 *   lang 은 없거나 10개국어 밖이면 'unknown' 으로 정규화합니다(api/_lib/pop.js normLang).
 *
 * 앱은 navigator.sendBeacon('/api/pop', blob) 로 보냅니다. sendBeacon 은 Content-Type 을
 *   text/plain 으로 보내는 경우가 많아서 application/json · text/plain · form-urlencoded 를 모두 읽습니다.
 *   (sendBeacon 은 응답을 보지 않으므로 204 로 조용히 끝내고, 잘못된 요청만 400 으로 알려 줍니다.)
 *
 * 저장: KST 오늘 날짜 해시 dk:pop:{YYYY-MM-DD} 에 HINCRBY {popId}:{event}:{lang} 1 (TTL 8일) — 필드 1개 · 명령 수 그대로
 * 집계: /api/config 관리자(PIN) 응답의 popStats (api/_lib/pop.js)
 * 개인정보: 남기지 않습니다. 숫자만 셉니다.
 */
const { json, readBody } = require('./_lib/http');
const pop = require('./_lib/pop');

/* 본문이 문자열로 올 때(Content-Type text/plain · application/x-www-form-urlencoded)를 모두 처리 */
function parseBody(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  const text = String(raw).trim();
  if (!text) return null;
  if (text.charAt(0) === '{') {
    try { return JSON.parse(text); } catch (e) { return null; }
  }
  try {
    const params = new URLSearchParams(text);
    const obj = {};
    params.forEach(function (v, k) { obj[k] = v; });
    return obj;
  } catch (e) { return null; }
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') return json(res, 204, {});
  if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'POST 만 지원해요' });

  const body = parseBody(req.body !== undefined ? req.body : await readBody(req));
  const popId = String((body && (body.popId || body.pop)) || '').trim();
  const event = String((body && body.event) || '').trim().toLowerCase();
  const lang = String((body && body.lang) || '').trim();

  if (!pop.isPop(popId) || !pop.isEvent(event)) {
    return json(res, 400, { ok: false, error: 'unknown_pop_or_event' });
  }

  const out = await pop.note(popId, event, lang);
  if (!out.ok) return json(res, 503, { ok: false, error: out.error });
  /* sendBeacon 은 응답 본문을 쓰지 않습니다 — 숫자는 돌려주되 캐시는 금지 */
  return json(res, 200, { ok: true, date: out.date, popId: popId, event: event, lang: out.lang, count: out.count });
};
