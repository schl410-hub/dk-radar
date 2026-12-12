/* 🎨 메시지북 팬아트 · 손그림 (v3.62.0)
 *
 *  왜 Upstash 에 두나
 *   · Vercel Hobby 함수 12개 한도라 새 함수를 만들지 않고 /api/cheer 를 확장합니다.
 *   · 별도 스토리지(Vercel Blob/S3)는 비용·키 관리가 붙어서, 이미 앱이 쓰는 Upstash 에
 *     '아주 작은 그림'만 둡니다. 클라이언트가 긴 변 900px WebP(썸네일 360px)로 압축하고,
 *     서버가 base64 길이를 다시 검사합니다.
 *   · 대역폭: 목록은 썸네일만(1장 ~12KB), 큰 그림은 카드를 눌렀을 때 1장만 받습니다.
 *
 *  저장
 *   dkfa:m        zset  id → 등록 시각
 *   dkfa:s        hash  id → p(승인 대기) | a(공개) | h(숨김)
 *   dkfa:d:<id>   JSON  { id, ts, nick, player, kind, comment, thumb, img, token, device, w, h }
 *   dkfa:r        hash  id → 신고 수
 *   dkfa:dev:<h>  카운터  기기당 하루 제출 수 (3)
 *
 *  원칙
 *   · 승인 전에는 목록에 나오지 않습니다(관리자 승인 후 공개).
 *   · 신고 3회면 자동으로 숨기고 관리자 검토로 넘깁니다.
 *   · 올린 사람은 받은 token 으로 자기 그림을 내릴 수 있습니다.
 */
const crypto = require('crypto');
const store = require('./store');

const MAX_ITEM = 130000;     /* base64 합(그림 + 썸네일) 상한 — 넘으면 거절 */
const MAX_PENDING = 120;     /* 승인 대기 전체 상한 */
const MAX_APPROVED = 60;     /* 공개 상한 — 목록·대역폭 보호 */
const PER_DAY = 3;           /* 기기당 하루 제출 수 */
const PLAYERS = ['doran', 'kanavi', 'showmaker', 'smash', 'delight', 'all'];
const KINDS = ['draw', 'file'];
const TTL = 400 * 24 * 3600;

function hash(s) {
  return crypto.createHash('sha1').update('dkfa:' + String(s || '')).digest('hex').slice(0, 16);
}
function day() {
  const d = new Date(Date.now() + 9 * 3600 * 1000); /* KST 기준 하루 */
  return d.toISOString().slice(0, 10);
}
function clean(s, n) {
  return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
}
function badWords(t) {
  const s = String(t || '').toLowerCase();
  return ['씨발', '시발', 'ㅅㅂ', '병신', 'fuck', 'shit', '섹스', '야동', 'http://', 'https://'].some(w => s.indexOf(w) >= 0);
}
function isImage(d) {
  return typeof d === 'string' && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(d);
}

async function submit(body, deviceHash) {
  const data = body && body.data;
  if (!data || typeof data !== 'object') return { ok: false, status: 400, error: 'bad_body' };
  const img = String(data.img || '');
  const thumb = String(data.thumb || '');
  if (!isImage(img) || !isImage(thumb)) return { ok: false, status: 400, error: 'bad_image' };
  if (img.length + thumb.length > MAX_ITEM) return { ok: false, status: 413, error: 'too_large' };
  if (!deviceHash) return { ok: false, status: 400, error: 'no_device' };

  let n = 0;
  try { n = await store.incr('dkfa:dev:' + hash(deviceHash) + ':' + day(), 36 * 3600); } catch (e) { n = 0; }
  if (n > PER_DAY) return { ok: false, status: 429, error: 'daily_limit' };

  let pending = 0;
  try { pending = Number(await store.hget('dkfa:c', 'pending')) || 0; } catch (e) {}
  if (pending >= MAX_PENDING) return { ok: false, status: 503, error: 'queue_full' };

  const nick = clean(data.nick, 10) || '익명';
  const comment = clean(data.comment, 40);
  if (badWords(nick) || badWords(comment)) return { ok: false, status: 400, error: 'blocked_word' };

  const id = Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
  const token = crypto.randomBytes(9).toString('hex');
  const item = {
    id,
    ts: Date.now(),
    nick,
    player: PLAYERS.indexOf(data.player) >= 0 ? data.player : 'all',
    kind: KINDS.indexOf(data.kind) >= 0 ? data.kind : 'draw',
    comment,
    w: Math.max(0, Math.min(2000, Number(data.w) || 0)),
    h: Math.max(0, Math.min(2000, Number(data.h) || 0)),
    thumb,
    img,
    token: hash(token),
    device: deviceHash
  };
  const okSet = await store.setJSON('dkfa:d:' + id, item, TTL);
  if (!okSet) return { ok: false, status: 503, error: 'store_error' };
  await store.cmd(['ZADD', 'dkfa:m', String(item.ts), id]);
  await store.hset('dkfa:s', id, 'p', TTL);
  try { await store.hset('dkfa:c', 'pending', String(pending + 1), TTL); } catch (e) {}
  return { ok: true, id, token, status: 'pending' };
}

async function list(offset, limit) {
  const off = Math.max(0, Number(offset) || 0);
  const lim = Math.max(1, Math.min(12, Number(limit) || 9));
  let ids = [];
  try {
    const r = await store.zrevrange('dkfa:m', 0, 199);
    ids = (r || []).map(x => (typeof x === 'string' ? x : (x && x.member) || '')).filter(Boolean);
  } catch (e) { ids = []; }
  if (!ids.length) return { ok: true, items: [], total: 0 };
  let st = {};
  try { st = (await store.hgetall('dkfa:s')) || {}; } catch (e) { st = {}; }
  const approved = ids.filter(id => st[id] === 'a');
  const page = approved.slice(off, off + lim);
  let items = [];
  try {
    const vals = await store.getJSONMany(page.map(id => 'dkfa:d:' + id));
    items = (vals || []).map(v => v && ({
      id: v.id, ts: v.ts, nick: v.nick, player: v.player, kind: v.kind, comment: v.comment,
      thumb: v.thumb, w: v.w, h: v.h
    })).filter(Boolean);
  } catch (e) { items = []; }
  return { ok: true, items, total: approved.length, hasMore: off + page.length < approved.length };
}

async function image(id) {
  const v = await store.getJSON('dkfa:d:' + String(id || ''));
  if (!v) return { ok: false, status: 404, error: 'not_found' };
  let st = '';
  try { st = await store.hget('dkfa:s', v.id); } catch (e) {}
  if (st !== 'a') return { ok: false, status: 404, error: 'not_found' };
  return { ok: true, img: v.img, w: v.w, h: v.h };
}

async function heart(id, deviceHash) {
  const key = 'dkfa:h:' + String(id || '');
  const field = hash(deviceHash || 'anon');
  const added = await store.hsetnx(key, field, '1', TTL);
  if (added) { try { await store.hincrby('dkfa:hh', String(id), 1, TTL); } catch (e) {} }
  let n = 0;
  try { n = Number(await store.hget('dkfa:hh', String(id))) || 0; } catch (e) {}
  return { ok: true, hearts: n, added: !!added };
}

async function report(id, deviceHash, reason) {
  const key = 'dkfa:rr:' + String(id || '');
  const field = hash(deviceHash || 'anon');
  const added = await store.hsetnx(key, field, '1', TTL);
  let n = 0;
  if (added) { try { n = await store.hincrby('dkfa:r', String(id), 1, TTL); } catch (e) { n = 0; } }
  else { try { n = Number(await store.hget('dkfa:r', String(id))) || 0; } catch (e) {} }
  if (n >= 3) {
    try { await store.hset('dkfa:s', String(id), 'h', TTL); } catch (e) {}
  }
  return { ok: true, reports: n, hidden: n >= 3 };
}

async function remove(id, token, deviceHash) {
  const v = await store.getJSON('dkfa:d:' + String(id || ''));
  if (!v) return { ok: false, status: 404, error: 'not_found' };
  const byTok = token && v.token && hash(token) === v.token;
  const byDev = deviceHash && v.device && deviceHash === v.device;
  if (!byTok && !byDev) return { ok: false, status: 403, error: 'not_mine' };
  await store.hset('dkfa:s', v.id, 'x', TTL);
  await store.cmd(['ZREM', 'dkfa:m', v.id]);
  try { await store.del('dkfa:d:' + v.id); } catch (e) {}
  return { ok: true, removed: true };
}

/* ---------------- 관리자 ---------------- */
async function adminList(status) {
  const want = String(status || 'pending');
  const map = { pending: 'p', approved: 'a', hidden: 'h', all: '' };
  const key = map[want] === undefined ? '' : map[want];
  let ids = [];
  try {
    const r = await store.zrevrange('dkfa:m', 0, 199);
    ids = (r || []).map(x => (typeof x === 'string' ? x : (x && x.member) || '')).filter(Boolean);
  } catch (e) {}
  let st = {};
  try { st = (await store.hgetall('dkfa:s')) || {}; } catch (e) {}
  const picked = ids.filter(id => (key ? st[id] === key : st[id] !== 'x')).slice(0, 60);
  let vals = [];
  try { vals = await store.getJSONMany(picked.map(id => 'dkfa:d:' + id)); } catch (e) {}
  let hearts = {};
  try { hearts = (await store.hgetall('dkfa:hh')) || {}; } catch (e) {}
  let reps = {};
  try { reps = (await store.hgetall('dkfa:r')) || {}; } catch (e) {}
  const items = picked.map((id, i) => {
    const v = vals[i] || (vals.find && vals.find(x => x && x.id === id));
    if (!v) return null;
    return {
      id: v.id, ts: v.ts, nick: v.nick, player: v.player, kind: v.kind, comment: v.comment,
      thumb: v.thumb, img: v.img, w: v.w, h: v.h,
      status: st[id] || '', hearts: Number(hearts[id]) || 0, reports: Number(reps[id]) || 0
    };
  }).filter(Boolean);
  const counts = { pending: 0, approved: 0, hidden: 0 };
  ids.forEach(id => {
    if (st[id] === 'p') counts.pending++;
    else if (st[id] === 'a') counts.approved++;
    else if (st[id] === 'h') counts.hidden++;
  });
  return { ok: true, items, counts };
}

async function adminSet(action, id) {
  const v = await store.getJSON('dkfa:d:' + String(id || ''));
  if (!v) return { ok: false, status: 404, error: 'not_found' };
  const map = { faApprove: 'a', faReject: 'h', faHide: 'h', faShow: 'a' };
  if (action === 'faDelete') {
    await store.hset('dkfa:s', v.id, 'x', TTL);
    await store.cmd(['ZREM', 'dkfa:m', v.id]);
    try { await store.del('dkfa:d:' + v.id); } catch (e) {}
    return { ok: true, deleted: true };
  }
  const next = map[action];
  if (!next) return { ok: false, status: 400, error: 'bad_action' };
  if (next === 'a') {
    /* 공개 상한 — 넘으면 가장 오래된 공개를 숨깁니다 */
    let ids = [], st = {};
    try { ids = (await store.zrevrange('dkfa:m', 0, 199)).map(x => (typeof x === 'string' ? x : (x && x.member) || '')); } catch (e) {}
    try { st = (await store.hgetall('dkfa:s')) || {}; } catch (e) {}
    const nowApproved = ids.filter(x => st[x] === 'a' && x !== v.id);
    if (nowApproved.length >= MAX_APPROVED) {
      const oldest = nowApproved[nowApproved.length - 1];
      try { await store.hset('dkfa:s', oldest, 'h', TTL); } catch (e) {}
    }
  }
  await store.hset('dkfa:s', v.id, next, TTL);
  return { ok: true, id: v.id, status: next };
}

module.exports = { submit, list, image, heart, report, remove, adminList, adminSet, MAX_APPROVED };
