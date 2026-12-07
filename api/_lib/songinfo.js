/* 노래 정보 — 유튜브 영상 찾기 · 가사(LRCLIB) · 가사 번역
 *
 *  /api/cheer?yt=1&artist=…&title=…      → { ok, videoId, query }
 *  /api/cheer?lyrics=1&artist=…&title=…  → { ok, found, plain, synced, instrumental, trackName, artistName, source:'lrclib' }
 *  POST /api/cheer { action:'lyrtr', text, to } → v3.49.1 가사 번역 { ok, text, detected, to, same, partial }
 *
 *  · 유튜브: 공개 검색 결과 HTML 에서 첫 videoId 만 뽑습니다(키 없음). videoId 만 30일 캐시합니다.
 *  · 가사: LRCLIB(커뮤니티 가사 DB · 키 없음)에서 곡을 찾아 '일반 텍스트'로 돌려줍니다.
 *    저작권이 있는 가사 전문을 서버에 저장하지 않습니다(캐시 없음 · 요청할 때만 전달).
 *  · 가사 번역(v3.49.1): 받은 가사 원문과 번역문을 **어디에도 저장하지 않습니다**(Redis 캐시 없음 ·
 *    응답으로만 돌려줌). 원문 언어는 보낸 글에서 이 서버가 직접 판별하고(가나·한글·한자·태국 문자 +
 *    라틴어 stopword), 절(빈 줄) 경계를 지켜 나눠 번역하므로 원문 줄과 번역 줄이 그대로 맞습니다.
 *  · 개인정보: 보내는 값은 가수·곡명, 그리고 번역할 가사 본문뿐입니다.
 */
const crypto = require('crypto');
const store = require('./store');

const UA = 'dk-signal/3.49 (+https://dk-signal.vercel.app)';
const FETCH_MS = 8000;
const YT_TTL = 30 * 86400;

function hash(s) {
  return crypto.createHash('sha256').update('songinfo:v1:' + String(s || '')).digest('hex').slice(0, 24);
}

function clean(v, max) {
  return String(v || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 120);
}

function norm(s) {
  return String(s || '').toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/[^0-9a-z가-힣ぁ-んァ-ヶ一-龥\s]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

async function get(url, headers) {
  const ac = new AbortController();
  const timer = setTimeout(function () { ac.abort(); }, FETCH_MS);
  try {
    return await fetch(url, { headers: headers || {}, signal: ac.signal, cache: 'no-store' });
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- 유튜브 ---------- */
async function youtube(artist, title) {
  const a = clean(artist, 80);
  const t = clean(title, 100);
  const query = [a, t].filter(Boolean).join(' ').trim();
  if (!query) return { ok: false, error: 'query', status: 400 };
  const key = 'dk:ytq:' + hash(query.toLowerCase());
  try {
    const hit = await store.getJSON(key);
    if (hit && hit.id) return { ok: true, videoId: hit.id, query: query, cached: true };
  } catch (e) { /* 캐시를 못 읽으면 새로 찾습니다 */ }

  const url = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(query) + '&sp=EgIQAQ%253D%253D';
  let html = '';
  try {
    const res = await get(url, {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36',
      'Accept-Language': 'ko,en;q=0.9'
    });
    if (!res.ok) return { ok: false, error: 'yt_' + res.status, status: 502, query: query };
    html = await res.text();
  } catch (e) {
    return { ok: false, error: 'yt_network', status: 502, query: query };
  }
  const seen = {};
  const ids = [];
  const re = /"videoId":"([A-Za-z0-9_-]{11})"/g;
  let m;
  while ((m = re.exec(html)) && ids.length < 5) {
    if (!seen[m[1]]) { seen[m[1]] = 1; ids.push(m[1]); }
  }
  const id = ids[0] || '';
  if (!id) return { ok: false, error: 'yt_not_found', status: 404, query: query };
  try { await store.setJSON(key, { id: id, at: Date.now() }, YT_TTL); } catch (e) { /* 못 저장해도 응답은 합니다 */ }
  return { ok: true, videoId: id, query: query };
}

/* ---------- 가사(LRCLIB) ---------- */
function toPlain(synced, plain) {
  if (plain && String(plain).trim()) return String(plain).trim();
  return String(synced || '')
    .split('\n')
    .map(function (line) { return line.replace(/^\[[^\]]*\]\s*/, ''); })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function pickResult(list, artist, title) {
  const ta = norm(artist);
  const tt = norm(title);
  let best = null;
  let bestScore = -1;
  (list || []).forEach(function (row) {
    if (!row || row.instrumental) return;
    const rt = norm(row.trackName);
    const ra = norm(row.artistName);
    let sc = 0;
    if (rt && tt && (rt === tt || rt.indexOf(tt) > -1 || tt.indexOf(rt) > -1)) sc += 6;
    if (ta && ra && (ra === ta || ra.indexOf(ta) > -1 || ta.indexOf(ra) > -1)) sc += 3;
    if (row.plainLyrics) sc += 1;
    if (sc > bestScore) { bestScore = sc; best = row; }
  });
  return bestScore >= 4 ? best : null;
}

async function lyrics(artist, title) {
  const a = clean(artist, 80);
  const t = clean(title, 100);
  if (!t) return { ok: false, error: 'query', status: 400 };

  const base = { source: 'lrclib', artistName: a, trackName: t };
  if (a) {
    try {
      const u = 'https://lrclib.net/api/get?' + new URLSearchParams({ artist_name: a, track_name: t }).toString();
      const res = await get(u, { 'User-Agent': UA, 'Lrclib-Client': UA });
      if (res.ok) {
        const d = await res.json().catch(function () { return null; });
        if (d && (d.plainLyrics || d.syncedLyrics)) {
          return Object.assign({}, base, {
            ok: true, found: true,
            plain: toPlain(d.syncedLyrics, d.plainLyrics),
            synced: !!d.syncedLyrics,
            instrumental: !!d.instrumental,
            trackName: d.trackName || t, artistName: d.artistName || a
          });
        }
        if (d && d.instrumental) return Object.assign({}, base, { ok: true, found: false, instrumental: true });
      }
    } catch (e) { /* 검색으로 한 번 더 */ }
  }

  try {
    const u = 'https://lrclib.net/api/search?' + new URLSearchParams(
      a ? { artist_name: a, track_name: t, q: a + ' ' + t } : { track_name: t, q: t }
    ).toString();
    const res = await get(u, { 'User-Agent': UA, 'Lrclib-Client': UA });
    if (!res.ok) return Object.assign({}, base, { ok: false, error: 'lyr_' + res.status, status: 502 });
    const list = await res.json().catch(function () { return []; });
    const hit = pickResult(Array.isArray(list) ? list : [], a, t);
    if (!hit) return Object.assign({}, base, { ok: true, found: false });
    return Object.assign({}, base, {
      ok: true, found: true,
      plain: toPlain(hit.syncedLyrics, hit.plainLyrics),
      synced: !!hit.syncedLyrics,
      instrumental: false,
      trackName: hit.trackName || t, artistName: hit.artistName || a
    });
  } catch (e) {
    return Object.assign({}, base, { ok: false, error: 'lyr_network', status: 502 });
  }
}

/* =====================================================================
 * v3.49.1 가사 번역 — 요청할 때만 · 저장하지 않음
 *
 *  · 엔진: MyMemory(기존 서버 번역 유틸의 1차 경로 · 언어쌍 직접 지정 · de 이메일로 하루 5만 자)
 *          → 실패하면 Google 무료 엔드포인트(자동 감지) 순서.
 *  · 나누기: 빈 줄로 나뉜 '절' 경계를 지키고, 한 요청 480자(MyMemory 상한 500자) 아래로 자릅니다.
 *    절 안에서 줄 단위로 이어 붙이므로 번역문의 줄 수가 원문과 같아집니다(앱이 줄마다 짝지어 표시).
 *  · 저장: Redis·파일 어디에도 가사 원문·번역문을 남기지 않습니다.
 * ===================================================================== */
const LTR_LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];
const MYM_LANG = { ko: 'ko', en: 'en', ja: 'ja', zh: 'zh-CN', tw: 'zh-TW', vi: 'vi', es: 'es', pt: 'pt', th: 'th', id: 'id' };
const LTR_MAX = 4000;      /* 한 번에 번역하는 가사 길이 상한(넘으면 뒤를 자름) */
const LTR_CHUNK = 460;     /* MyMemory 한 요청 상한(500자) 아래 */
const LTR_POOL = 4;        /* 동시에 보내는 요청 수 */
const LTR_UA = 'Mozilla/5.0 (compatible; dk-signal/3.49.1)';

/* 라틴 문자 언어 판별용 stopword — 흔한 단어가 여러 개 나오는 쪽을 고릅니다. */
const LATIN_HINTS = {
  en: ['the', 'you', 'and', 'that', 'with', 'for', 'have', 'this', 'are', 'not', 'was', 'all', 'but', 'from', 'they', 'your', 'when', 'what', 'love', 'know'],
  es: ['que', 'por', 'para', 'pero', 'como', 'cuando', 'corazón', 'amor', 'quiero', 'nunca', 'siempre', 'estoy', 'está', 'más', 'tú', 'yo', 'eres', 'todo', 'nada'],
  pt: ['que', 'não', 'você', 'meu', 'minha', 'está', 'estou', 'porque', 'coração', 'amor', 'quero', 'sempre', 'nunca', 'quando', 'também', 'aqui', 'muito', 'vou', 'para', 'com'],
  vi: ['của', 'và', 'là', 'không', 'anh', 'em', 'tôi', 'người', 'những', 'được', 'cho', 'một', 'trong', 'khi', 'như', 'nếu', 'mình', 'yêu'],
  id: ['yang', 'dan', 'aku', 'kamu', 'tidak', 'dengan', 'untuk', 'dari', 'ini', 'itu', 'kita', 'kau', 'cinta', 'akan', 'sudah', 'masih', 'hanya', 'saja']
};

/* 번체 중국어에만 쓰는 글자 — 한자 비율이 높을 때 zh/tw 를 가릅니다. */
const TRAD_ONLY = '們個這說愛時誰為對開關點歡樂還嗎麼樣無讓給沒發現實應該會來國車東長門風飛馬鳥魚龍';

function detectLang(text) {
  const raw = String(text || '');
  const s = raw.replace(/\s+/g, '');
  const n = s.length || 1;
  function cnt(re) { const m = s.match(re); return m ? m.length : 0; }
  if (cnt(/[\uAC00-\uD7A3\u1100-\u11FF\u3130-\u318F]/g) / n > 0.12) return 'ko';
  if (cnt(/[\u3040-\u30FF]/g) / n > 0.02) return 'ja';
  if (cnt(/[\u0E00-\u0E7F]/g) / n > 0.08) return 'th';
  const han = cnt(/[\u4E00-\u9FFF]/g);
  if (han / n > 0.12) {
    let trad = 0;
    for (let i = 0; i < s.length; i++) { if (TRAD_ONLY.indexOf(s.charAt(i)) > -1) trad++; }
    return trad / han > 0.03 ? 'tw' : 'zh';
  }
  const low = raw.toLowerCase();
  /* 베트남어에만 있는 글자(ă â đ ơ ư · 성조) — ê/ô/ã 는 포르투갈어에도 있어 넣지 않습니다. */
  if (/[ăâđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/.test(low)) return 'vi';
  const words = low.replace(/[^a-zà-öø-ÿ0-9'\s]/g, ' ').split(/\s+/).filter(Boolean);
  const seen = {};
  words.forEach(function (w) { seen[w] = 1; });
  let best = 'en', bestScore = 0, second = 0;
  Object.keys(LATIN_HINTS).forEach(function (k) {
    let sc = 0;
    LATIN_HINTS[k].forEach(function (w) { if (seen[w]) sc++; });
    if (sc > bestScore) { second = bestScore; bestScore = sc; best = k; }
    else if (sc > second) second = sc;
  });
  /* 흔한 단어가 두 개 이상 걸리고 1등이 2등보다 앞설 때만 그 언어로 봅니다. */
  if (bestScore >= 2 && bestScore > second) return best;
  return 'en';
}

/* 빈 줄로 나뉜 절 목록 — 빈 줄 자체는 버리고 절 경계만 남깁니다. */
function ltrBlocks(text) {
  const out = [];
  let cur = [];
  String(text || '').split('\n').forEach(function (line) {
    if (!line.trim()) { if (cur.length) { out.push(cur); cur = []; } return; }
    cur.push(line.replace(/\s+$/, ''));
  });
  if (cur.length) out.push(cur);
  return out;
}

/* 절 하나를 460자 아래 덩어리로 — 줄 경계를 지킵니다. */
function ltrChunks(lines, max) {
  const out = [];
  let cur = [];
  let len = 0;
  lines.forEach(function (line) {
    const add = (cur.length ? 1 : 0) + line.length;
    if (cur.length && len + add > max) { out.push(cur); cur = []; len = 0; }
    len += (cur.length ? 1 : 0) + line.length;
    cur.push(line);
  });
  if (cur.length) out.push(cur);
  /* 한 줄이 혼자 상한을 넘는 경우(거의 없음)만 글자로 자릅니다. */
  const flat = [];
  out.forEach(function (chunk) {
    if (chunk.join('\n').length <= max) { flat.push(chunk); return; }
    chunk.forEach(function (line) {
      for (let i = 0; i < line.length; i += max) flat.push([line.slice(i, i + max)]);
    });
  });
  return flat;
}

async function mmOne(text, from, to) {
  const pair = MYM_LANG[from] + '|' + MYM_LANG[to];
  const u = 'https://api.mymemory.translated.net/get?' + new URLSearchParams({
    q: text, langpair: pair, de: 'dk-signal@users.noreply.github.com'
  }).toString();
  try {
    const res = await get(u, { 'User-Agent': LTR_UA });
    if (!res.ok) return null;
    const d = await res.json().catch(function () { return null; });
    if (!d || d.quotaFinished) return null;
    const t = d.responseData && d.responseData.translatedText;
    if (!t || /^MYMEMORY WARNING/i.test(t) || /^QUERY LENGTH LIMIT/i.test(t)) return null;
    return String(t).replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
  } catch (e) { return null; }
}

/* 실패했을 때만 쓰는 2차 경로 — Google 무료 엔드포인트(자동 감지). */
async function gtxOne(text, to) {
  try {
    const res = await get('https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=' +
      encodeURIComponent(to) + '&q=' + encodeURIComponent(text), { 'User-Agent': LTR_UA });
    if (res.ok) {
      const d = await res.json().catch(function () { return null; });
      const row = Array.isArray(d) && Array.isArray(d[0]) ? d[0] : (Array.isArray(d) ? d : null);
      const t = row && typeof row[0] === 'string' ? row[0] : '';
      if (t && t.trim()) return t.trim();
    }
  } catch (e) { /* 아래 single 로 한 번 더 */ }
  try {
    const res = await get('https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=' +
      encodeURIComponent(to) + '&dt=t&q=' + encodeURIComponent(text), { 'User-Agent': LTR_UA });
    if (!res.ok) return null;
    const d = await res.json().catch(function () { return null; });
    const parts = Array.isArray(d && d[0]) ? d[0] : [];
    const t = parts.map(function (r) { return (r && r[0]) || ''; }).join('').trim();
    return t || null;
  } catch (e) { return null; }
}

async function ltrOne(text, from, to) {
  let t = await mmOne(text, from, to);
  if (!t) t = await gtxOne(text, to);
  return t || '';
}

/* 동시 실행 수를 제한한 map — MyMemory 호출 한도(초당)를 넘지 않게. */
async function mapPool(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const k = i++;
      out[k] = await fn(items[k], k);
    }
  }
  const workers = [];
  for (let w = 0; w < Math.min(limit, items.length); w++) workers.push(worker());
  await Promise.all(workers);
  return out;
}

async function translateLyrics(text, to) {
  const target = LTR_LANGS.indexOf(String(to)) > -1 ? String(to) : 'ko';
  let src = String(text || '')
    .replace(/\r/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!src) return { ok: false, error: 'empty', status: 400 };
  if (src.length > LTR_MAX) {
    /* 줄 중간에서 끊기지 않게 마지막 줄바꿈까지 자릅니다. */
    const cut = src.slice(0, LTR_MAX);
    const nl = cut.lastIndexOf('\n');
    src = (nl > LTR_MAX * 0.7 ? cut.slice(0, nl) : cut).trim();
  }

  const detected = detectLang(src);
  if (detected === target) return { ok: true, same: true, detected: detected, to: target, text: '', partial: false };

  const blocks = ltrBlocks(src);
  const jobs = [];
  blocks.forEach(function (lines, bi) {
    ltrChunks(lines, LTR_CHUNK).forEach(function (chunk) { jobs.push({ bi: bi, lines: chunk }); });
  });
  if (!jobs.length) return { ok: false, error: 'empty', status: 400 };

  const outs = await mapPool(jobs, LTR_POOL, function (job) {
    return ltrOne(job.lines.join('\n'), detected, target);
  });

  let done = 0;
  const byBlock = blocks.map(function () { return []; });
  jobs.forEach(function (job, k) {
    const t = String(outs[k] || '').trim();
    if (t) { done++; byBlock[job.bi].push(t.split('\n')); }
    else byBlock[job.bi].push(null);
  });
  if (!done) return { ok: false, error: 'fail', status: 502, detected: detected, to: target };

  const outBlocks = [];
  byBlock.forEach(function (parts, bi) {
    const lines = [];
    let ok = true;
    parts.forEach(function (p) {
      if (!p) { ok = false; return; }
      p.forEach(function (ln) { lines.push(ln); });
    });
    /* 번역이 일부만 된 절은 원문을 그대로 두는 편이 낫습니다(줄이 어긋나지 않게). */
    if (ok && lines.length) outBlocks.push({ i: bi, text: lines.join('\n') });
  });

  if (!outBlocks.length) return { ok: false, error: 'fail', status: 502, detected: detected, to: target };
  const textOut = outBlocks.map(function (b) { return b.text; }).join('\n\n');
  const partial = outBlocks.length < blocks.length;
  return { ok: true, text: textOut, blocks: outBlocks, detected: detected, to: target, same: false, partial: partial };
}

module.exports = { youtube, lyrics, translateLyrics, detectLang, hash, norm, toPlain, pickResult };
