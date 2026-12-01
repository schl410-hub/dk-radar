/* 푸시 발송 기록 — Redis `dk:pushlog` 에 최근 15건만 남깁니다.
 *  + 일별 발송 집계 — Redis `dk:pushstats` 에 KST 날짜별 성공/실패/410 건수를 쌓습니다(최근 14일).
 *
 *  · 실제로 발송을 시도한 알림만 기록합니다 (미리보기·dry 아님).
 *  · 남기는 값은 { at, type, title, sent, targets, failed, gone } 뿐입니다.
 *    endpoint · keys · 기기 정보는 절대 저장하지 않습니다.
 *
 *  관리자 화면(v2)은 이 두 값을 그대로 씁니다.
 *    · 최근 발송 이력 — 성공/실패/410 건수
 *    · 푸시 발송 성공률 — 성공 ÷ (성공+실패+410) 분모를 화면에 함께 표기
 */
const store = require('./store');

const KEY = 'dk:pushlog';
const KEEP = 15;
const TITLE_MAX = 90;

const STATS_KEY = 'dk:pushstats';
const STATS_KEEP = 14;
const DAY_MS = 86400000;
const KST_MS = 9 * 3600 * 1000;

function pad(n) { return (n < 10 ? '0' : '') + n; }

/* KST 기준 YYYY-MM-DD */
function kstDate(when) {
  const t = (when instanceof Date ? when.getTime() : Number(when)) || Date.now();
  const d = new Date(t + KST_MS);
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}

function shiftDate(date, deltaDays) {
  const p = String(date).split('-').map(Number);
  const d = new Date(Date.UTC(p[0], p[1] - 1, p[2]) + deltaDays * DAY_MS);
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}

function count(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

function clean(row) {
  const r = row && typeof row === 'object' ? row : {};
  const sent = count(r.sent);
  const targets = count(r.targets);
  const out = {
    at: r.at ? String(r.at) : new Date().toISOString(),
    type: String(r.type || 'etc').slice(0, 16),
    title: String(r.title || '').replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX),
    sent: sent,
    targets: targets
  };
  /* 실패·410 은 v2(2026-12-02)부터 기록합니다. 그 전 기록에는 없으므로 넣지 않습니다. */
  if (r.failed !== undefined && r.failed !== null) out.failed = count(r.failed);
  if (r.gone !== undefined && r.gone !== null) out.gone = count(r.gone);
  return out;
}

/* 발송 1건을 기록합니다. 시도한 기기가 하나도 없으면 아무것도 남기지 않습니다. */
async function record(entry) {
  const row = clean(entry);
  if (!row.sent && !row.failed && !row.gone) return null;
  let list = null;
  try { list = await store.getJSON(KEY); } catch (e) { list = null; }
  const prev = Array.isArray(list) ? list.filter(function (r) { return r && r.at; }) : [];
  const next = [row].concat(prev).slice(0, KEEP);
  try { await store.setJSON(KEY, next); } catch (e) { return null; }
  return row;
}

/* 최근 n건(기본 10건) — 최신이 앞입니다. */
async function recent(n) {
  let list = null;
  try { list = await store.getJSON(KEY); } catch (e) { list = null; }
  if (!Array.isArray(list)) return [];
  return list.filter(function (r) { return r && r.at; }).slice(0, n || 10).map(clean);
}

/* ───────────── 일별 집계 ─────────────
 * 점검(크론)은 알림 한 건을 보낼 때마다 성공/실패/410 수를 한 번에 더합니다.
 * 하루에 여러 번 발송해도 날짜별 한 칸에 합산됩니다. */

function readStats(saved) {
  const s = saved && typeof saved === 'object' ? saved : {};
  const days = {};
  const raw = s.days && typeof s.days === 'object' ? s.days : {};
  Object.keys(raw).forEach(function (date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const row = raw[date] || {};
    days[date] = { sent: count(row.sent), failed: count(row.failed), gone: count(row.gone) };
  });
  return days;
}

/* 발송 결과를 오늘 칸에 더합니다. 셋 다 0이면 아무것도 쓰지 않습니다. */
async function bump(entry) {
  const add = {
    sent: count(entry && entry.sent),
    failed: count(entry && entry.failed),
    gone: count(entry && entry.gone)
  };
  if (!add.sent && !add.failed && !add.gone) return null;
  const today = kstDate();
  let saved = null;
  try { saved = await store.getJSON(STATS_KEY); } catch (e) { saved = null; }
  const days = readStats(saved);
  const cur = days[today] || { sent: 0, failed: 0, gone: 0 };
  days[today] = {
    sent: cur.sent + add.sent,
    failed: cur.failed + add.failed,
    gone: cur.gone + add.gone
  };
  /* 최근 STATS_KEEP 일만 남깁니다. */
  Object.keys(days).forEach(function (date) {
    if (date < shiftDate(today, -(STATS_KEEP - 1))) delete days[date];
  });
  try { await store.setJSON(STATS_KEY, { days: days, updatedAt: new Date().toISOString() }); } catch (e) { return null; }
  return days[today];
}

function rateOf(sent, attempts) {
  return attempts > 0 ? Math.round((sent / attempts) * 1000) / 10 : null;
}

/* 저장값 → 최근 n일 (오래된 날 → 오늘). 기록이 없는 날은 null 값.
 * config GET 은 MGET 으로 이미 읽은 값을 넘겨 Redis 명령을 아낍니다. */
function buildStats(saved, n) {
  const days = Math.max(1, Math.min(STATS_KEEP, Math.round(Number(n) || 7)));
  const map = readStats(saved);
  const today = kstDate();
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = shiftDate(today, -i);
    const row = map[date] || null;
    const sent = row ? row.sent : 0;
    const failed = row ? row.failed : 0;
    const gone = row ? row.gone : 0;
    const attempts = sent + failed + gone;
    out.push({
      date: date,
      sent: sent,
      failed: failed,
      gone: gone,
      attempts: attempts,
      rate: row ? rateOf(sent, attempts) : null,
      recorded: !!row
    });
  }
  const totals = out.reduce(function (a, d) {
    a.sent += d.sent; a.failed += d.failed; a.gone += d.gone; a.attempts += d.attempts;
    return a;
  }, { sent: 0, failed: 0, gone: 0, attempts: 0 });
  totals.rate = rateOf(totals.sent, totals.attempts);
  totals.recordedDays = out.filter(function (d) { return d.recorded; }).length;
  return { days: out, totals: totals, start: out[0].date, end: out[out.length - 1].date };
}

async function stats(n) {
  let saved = null;
  try { saved = await store.getJSON(STATS_KEY); } catch (e) { saved = null; }
  return buildStats(saved, n);
}

module.exports = { record, recent, clean, bump, stats, buildStats, kstDate, KEY, KEEP, STATS_KEY };
