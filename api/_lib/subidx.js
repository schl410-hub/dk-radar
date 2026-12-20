/* 기기별 구독 사본 — Redis 해시 `dk:sub:idx` (v3.67.4)
 *
 *  왜 두나
 *   · 정본은 구독자 목록 `dk:subs` 입니다(810명이면 약 0.6MB).
 *   · 그런데 앱은 열 때마다 POST /api/subscribe 로 같은 내용을 한 번 올리고,
 *     하루 1회 GET /api/subscribe?endpoint= 로 자기 구독이 살아 있는지 확인합니다.
 *     그때마다 목록 0.6MB 를 읽던 것이 Upstash 대역폭의 큰 몫이었습니다.
 *   · 그래서 기기 1대의 비교용 값(키 지문·설정·언어·UA, 약 0.6KB)만 해시 한 칸에 두고,
 *     먼저 그 칸만 읽어 '같음/다름'을 판정합니다.
 *
 *  규칙
 *   · 사본은 목록을 저장·삭제할 때만 같이 고칩니다(HSET 1칸 / HDEL 1칸). 목록이 항상 정본입니다.
 *   · 칸이 없으면(배포 직후·새 기기) 부르는 쪽이 목록으로 확인하고 rebuild() 로 한 번에 채웁니다.
 *   · 사본이 낡아 '등록됨'으로 잘못 답해도, 만료(410) 구독은 push:gone 키로 먼저 걸러지므로
 *     앱이 새 구독으로 교체하는 길은 그대로 남습니다.
 */
const store = require('./store');

const IDX_KEY = 'dk:sub:idx';
/* 사본이 '목록 전체에서 한 번 다 채워졌다'는 표시. 이게 있으면 사본에 칸이 없는 기기는
 * 목록에 없는 기기라고 믿을 수 있어 목록(0.6MB)을 읽지 않습니다. */
const FULL_KEY = 'dk:sub:idx:full';

/* 목록의 행 → 해시에 넣을 요약(같은지 비교할 값 + 응답에 돌려줄 prefs·lang) */
function rowOf(row) {
  const r = row || {};
  const keys = r.keys || {};
  return {
    p: String(keys.p256dh || ''),
    a: String(keys.auth || ''),
    prefs: r.prefs || null,
    lang: String(r.lang || ''),
    ua: String(r.ua || '').slice(0, 180)
  };
}

async function get(id) {
  if (!id) return null;
  try {
    const raw = await store.hget(IDX_KEY, id);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}

/* v3.67.30 — prev(이미 읽어 둔 이 기기의 사본)를 주면, 새 사본이 그 값과 같을 때 HSET 을 건너뜁니다. */
async function put(id, row, prev) {
  if (!id) return false;
  try {
    const next = rowOf(row);
    if (prev && JSON.stringify(prev) === JSON.stringify(next)) return false;
    await store.hset(IDX_KEY, id, JSON.stringify(next));
    return true;
  } catch (e) { return false; }   /* 사본 실패는 저장 결과를 바꾸지 않습니다 */
}

async function del(id) {
  if (!id) return;
  try { await store.hdel(IDX_KEY, id); } catch (e) {}
}

/* 여러 칸 지우기 — 만료 정리처럼 한 번에 여러 기기가 빠질 때 */
async function delMany(ids) {
  const list = (Array.isArray(ids) ? ids : []).filter(Boolean);
  for (let i = 0; i < list.length; i++) {
    try { await store.hdel(IDX_KEY, String(list[i])); } catch (e) {}
  }
}

/* 해시를 통째로 다시 채움 — 배포 뒤 첫 호출에서 한 번(명령 1회)만 일어납니다. */
async function rebuild(subs) {
  const list = Array.isArray(subs) ? subs : [];
  if (!list.length) {
    await markFull();
    return;
  }
  const args = ['HSET', IDX_KEY];
  let n = 0;
  list.forEach(function (row) {
    if (!row || !row.id) return;
    args.push(String(row.id), JSON.stringify(rowOf(row)));
    n++;
  });
  if (!n) return;
  try { await store.cmd(args); } catch (e) { /* 실패해도 다음 호출에 다시 */ return; }
  await markFull();
}

/* 사본이 목록 전체를 반영한 적이 있는지 — 있으면 '칸 없음'을 '목록에 없음'으로 믿습니다. */
async function isFull() {
  try {
    const v = await store.getJSON(FULL_KEY);
    return !!(v && v.at);
  } catch (e) { return false; }
}

async function markFull() {
  try { await store.setJSON(FULL_KEY, { at: new Date().toISOString() }); } catch (e) {}
}

module.exports = { IDX_KEY, FULL_KEY, rowOf, get, put, del, delMany, rebuild, isFull, markFull };
