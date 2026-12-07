/* 노래 정보 — 유튜브 영상 찾기 · 가사(LRCLIB)
 *
 *  /api/cheer?yt=1&artist=…&title=…      → { ok, videoId, query }
 *  /api/cheer?lyrics=1&artist=…&title=…  → { ok, found, plain, synced, instrumental, trackName, artistName, source:'lrclib' }
 *
 *  · 유튜브: 공개 검색 결과 HTML 에서 첫 videoId 만 뽑습니다(키 없음). videoId 만 30일 캐시합니다.
 *  · 가사: LRCLIB(커뮤니티 가사 DB · 키 없음)에서 곡을 찾아 '일반 텍스트'로 돌려줍니다.
 *    저작권이 있는 가사 전문을 서버에 저장하지 않습니다(캐시 없음 · 요청할 때만 전달).
 *  · 개인정보: 보내는 값은 가수·곡명뿐입니다.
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

module.exports = { youtube, lyrics, hash, norm, toPlain, pickResult };
