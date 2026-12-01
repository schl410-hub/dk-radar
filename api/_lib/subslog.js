/* 만료(410) 구독 정리 이력 — Redis `dk:sub-audit`
 *
 *  · 실제로 410/404 로 돌아온 기기를 구독 목록에서 지운 순간에만 한 줄 남깁니다.
 *  · 저장 모양: { at, pruned, active, kind } — at(정리 시각), pruned(지운 기기 수),
 *    active(정리 직후 활성 구독자 수), kind(어느 점검에서 지웠는지: check · broadcast · scheduled)
 *  · 기기 정보·endpoint 는 남기지 않습니다. 숫자와 시각뿐입니다.
 *
 *  관리자 화면(v2) '활성 구독자 현황' 아래 정리 이력이 이 값을 그대로 보여 줍니다.
 */
const store = require('./store');

const KEY = 'dk:sub-audit';
const KEEP = 10;

function count(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

function clean(row) {
  const r = row && typeof row === 'object' ? row : {};
  return {
    at: r.at ? String(r.at) : new Date().toISOString(),
    pruned: count(r.pruned),
    active: count(r.active),
    kind: String(r.kind || 'check').slice(0, 16)
  };
}

/* 정리 1건 기록 — 지운 기기가 없으면(pruned 0) 남기지 않습니다. */
async function note(entry) {
  const row = clean(entry);
  if (!row.pruned) return null;
  let list = null;
  try { list = await store.getJSON(KEY); } catch (e) { list = null; }
  const prev = Array.isArray(list) ? list.filter(function (r) { return r && r.at && r.pruned; }) : [];
  const next = [row].concat(prev).slice(0, KEEP);
  try { await store.setJSON(KEY, next); } catch (e) { return null; }
  return row;
}

function listFrom(saved, n) {
  if (!Array.isArray(saved)) return [];
  return saved.filter(function (r) { return r && r.at && r.pruned; }).slice(0, n || 3).map(clean);
}

async function recent(n) {
  let list = null;
  try { list = await store.getJSON(KEY); } catch (e) { list = null; }
  return listFrom(list, n);
}

module.exports = { note, recent, listFrom, clean, KEY, KEEP };
