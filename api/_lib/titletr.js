/* 방송 제목·방송국 공지 제목 번역 (v3.55.0)
 *
 *  왜 필요한가
 *   · v3.39.0 부터 알림 문구는 구독자 언어로 나갑니다. 그런데 SOOP 방송 제목과 방송국 공지 제목은
 *     사람이 쓴 한국어 원문이라 그대로 남았습니다. 그래서 중국어 기기가 받은 알림이
 *     '📢 秀梅克 的直播间公告：[CC]토트넘 vs 아스날 입중계 토트넘 응원방' 처럼 반은 중국어, 반은
 *     한국어가 됐습니다(2026-12-06 팬 설문 zh 응답: "누가 방송 중인지는 알 수 있지만 내용을
 *     이해하기 어렵습니다").
 *   · 여기서 그 원문 한 줄을 구독자 언어로 옮겨, 알림·홈 최근 소식이 온전히 그 언어로 보이게 합니다.
 *
 *  원칙
 *   · 한국어(또는 번역이 필요 없는 글)가 아니면 부르지 않습니다 — 원문 그대로 씁니다.
 *   · 실패하면 원문을 그대로 씁니다(알림이 비거나 문구가 깨지지 않게).
 *   · 한 번 옮긴 제목은 Redis 에 30일 저장합니다(dk:tr:title:{해시}). 같은 제목은 다시 호출하지 않습니다.
 *   · 저장하는 값은 '제목 → 번역문' 뿐입니다. 기기·사람 정보는 남기지 않습니다.
 *   · DK_TITLE_TR=0 이면 번역을 끄고 지금까지처럼 원문을 씁니다.
 */
const crypto = require('crypto');
const store = require('./store');

const LANGS = ['en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];
/* MyMemory 언어쌍 — zh 는 간체, tw 는 번체 */
const MYM = { en: 'en', ja: 'ja', zh: 'zh-CN', tw: 'zh-TW', vi: 'vi', es: 'es', pt: 'pt', th: 'th', id: 'id' };
const TTL_SEC = 30 * 24 * 3600;
const FETCH_MS = 6000;
const MAX_LEN = 160;      /* 제목 상한 — 넘으면 자릅니다(알림 한 줄) */
const POOL = 3;           /* 동시 요청 수 — MyMemory 초당 한도 보호 */
const UA = 'Mozilla/5.0 (compatible; dk-signal/3.55)';

function enabled() {
  return String(process.env.DK_TITLE_TR || '1') !== '0';
}

function hash(text) {
  return crypto.createHash('sha1').update('dk-tr-title:' + String(text || '')).digest('hex').slice(0, 20);
}

const HANGUL = /[\uac00-\ud7a3]/;
const KANA = /[\u3040-\u30ff]/;

/* 번역이 필요한 글인지 — 한국어(한글)이거나, 일본어·중국어가 섞인 제목.
 * 영어/숫자만 있는 제목(T1 Doran [CC])은 그대로 두는 편이 자연스럽습니다. */
function needsTranslation(text) {
  const s = String(text || '').trim();
  if (!s) return false;
  return HANGUL.test(s) || KANA.test(s);
}

function clip(text) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  return s.length > MAX_LEN ? s.slice(0, MAX_LEN - 1) + '…' : s;
}

async function mmOne(text, to) {
  const pair = 'ko|' + MYM[to];
  const url = 'https://api.mymemory.translated.net/get?' + new URLSearchParams({
    q: text,
    langpair: pair,
    de: 'dk-signal@users.noreply.github.com'
  }).toString();
  const ac = new AbortController();
  const timer = setTimeout(function () { ac.abort(); }, FETCH_MS);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: ac.signal });
    if (!res.ok) return '';
    const d = await res.json().catch(function () { return null; });
    if (!d || d.quotaFinished) return '';
    const t = d.responseData && d.responseData.translatedText;
    if (!t || /^MYMEMORY WARNING/i.test(t) || /^QUERY LENGTH LIMIT/i.test(t)) return '';
    return String(t)
      .replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
  } catch (e) {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

async function cacheGet(key) {
  try {
    const hit = await store.getJSON(key);
    return hit && typeof hit === 'object' ? hit : null;
  } catch (e) {
    return null;
  }
}

async function cacheSet(key, value) {
  try { await store.setJSON(key, value, TTL_SEC); } catch (e) { /* 저장 실패해도 응답은 합니다 */ }
}

/* 제목 한 줄 → { en: '…', zh: '…', … } (실패한 언어는 아예 없음)
 *   · langs 를 주지 않으면 9개 언어 전부.
 *   · 캐시에 없는 언어만 새로 옮깁니다. */
async function translateTitle(text, langs) {
  const src = clip(text);
  const want = (Array.isArray(langs) && langs.length ? langs : LANGS).filter(function (l) {
    return MYM[l];
  });
  if (!src || !want.length) return {};
  if (!enabled() || !needsTranslation(src)) return {};

  const key = 'dk:tr:title:' + hash(src);
  const cached = (await cacheGet(key)) || {};
  const out = {};
  const todo = [];
  want.forEach(function (l) {
    if (cached[l]) out[l] = cached[l];
    else todo.push(l);
  });
  if (!todo.length) return out;

  let i = 0;
  let added = false;
  async function worker() {
    while (i < todo.length) {
      const l = todo[i++];
      const t = await mmOne(src, l);
      if (t) { out[l] = t; cached[l] = t; added = true; }
    }
  }
  const workers = [];
  for (let w = 0; w < Math.min(POOL, todo.length); w++) workers.push(worker());
  await Promise.all(workers);
  if (added) await cacheSet(key, cached);
  return out;
}

module.exports = { translateTitle, needsTranslation, enabled, LANGS, hash, clip };
