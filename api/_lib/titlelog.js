/* 🏅 칭호 해금 기록 — 관리자 '칭호 해금 현황' (v3.64.0)
 *
 *  칭호는 원래 이 기기(localStorage)에만 저장됩니다. 관리자 화면에서
 *  "누가 어떤 칭호를 열었는지" 보려면 앱이 해금 사실을 한 줄씩 보내야 합니다.
 *
 *  저장 (Upstash)
 *    dk:title:log   LIST  최근 600줄 (한 줄 = {t,n,g,d,at})
 *      t  칭호 id (t021 · s101 · W01 …)
 *      n  닉네임(앱에 보이는 이름 그대로 · 없으면 '')
 *      g  4자리 태그
 *      d  기기 해시 앞 10자 — 같은 기기의 재보고를 한 번으로 접기 위해서만 씁니다(원문 저장 없음)
 *      at 해금 시각(ISO · 이미 갖고 있던 칭호는 그때 받은 시각 그대로)
 *
 *  명령 수: 보고 1건 = LPUSH 1 + LTRIM 1. 읽기 1회 = LRANGE 1. (Upstash 절약)
 *  개인정보: 기기 토큰 원문·IP 는 저장하지 않습니다.
 */
const store = require('./store');
const crypto = require('crypto');

const KEY = 'dk:title:log';
const MAX = 600;

function hashDev(s) {
  return crypto.createHash('sha256').update('t|' + String(s || '')).digest('hex').slice(0, 10);
}
function kstDay(ms) {
  return new Date(Number(ms) + 9 * 3600 * 1000).toISOString().slice(0, 10);
}
function normAt(v, now) {
  if (typeof v === 'number' && v > 0) return Math.min(v, now);
  if (typeof v === 'string' && v) {
    const t = Date.parse(v);
    if (t) return Math.min(t, now);
  }
  return now;
}

async function report(body) {
  const dev = hashDev(body && (body.device || body.deviceId));
  if (!dev) return { ok: false, error: 'no_device', status: 400 };
  const nick = String((body && body.nick) || '').replace(/[<>&"']/g, '').trim().slice(0, 12);
  const tag = String((body && body.tag) || '').replace(/[^0-9]/g, '').slice(0, 4);
  const items = Array.isArray(body && body.items) ? body.items.slice(0, 140) : [];
  const now = Date.now();
  const rows = [];
  items.forEach(function (it) {
    const id = String((it && it.id) || '').trim().slice(0, 8);
    if (!id || !/^[A-Za-z0-9]{1,8}$/.test(id)) return;
    rows.push(JSON.stringify({ t: id, n: nick, g: tag, d: dev, at: new Date(normAt(it.at, now)).toISOString() }));
  });
  if (!rows.length) return { ok: false, error: 'empty', status: 400 };
  try {
    await store.cmd(['LPUSH', KEY].concat(rows));
    await store.cmd(['LTRIM', KEY, '0', String(MAX - 1)]);
  } catch (e) {
    return { ok: false, error: 'store_error', status: 503 };
  }
  return { ok: true, added: rows.length, full: !!(body && body.full) };
}

async function summary() {
  let raw = [];
  try {
    raw = (await store.cmd(['LRANGE', KEY, '0', String(MAX - 1)])) || [];
  } catch (e) {
    return { ok: false, error: 'store_error', status: 503 };
  }
  /* 같은 기기가 같은 칭호를 여러 번 보내도(전체 동기화 재실행) 한 번만 셉니다. */
  const seen = {};
  const items = [];
  (Array.isArray(raw) ? raw : []).forEach(function (line) {
    let r = null;
    try { r = JSON.parse(line); } catch (e) { return; }
    if (!r || !r.t) return;
    const k = String(r.d || '') + '|' + r.t;
    if (seen[k]) return;
    seen[k] = 1;
    items.push(r);
  });
  items.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
  const today = kstDay(Date.now());
  const from = Date.now() - 7 * 86400000;
  const devices = {};
  const byTitle = {};
  items.forEach(function (r) {
    if (r.d) devices[r.d] = 1;
    const b = byTitle[r.t] = byTitle[r.t] || { t: r.t, devices: 0, last: '' };
    b.devices += 1;
    if (!b.last || String(r.at) > b.last) b.last = r.at;
  });
  return {
    ok: true,
    total: items.length,
    devices: Object.keys(devices).length,
    today: items.filter(function (r) { return String(r.at).slice(0, 10) === today; }).length,
    week: items.filter(function (r) { return Date.parse(r.at) >= from; }).length,
    items: items.slice(0, 120).map(function (r) {
      return { t: r.t, n: r.n || '', g: r.g || '', d: r.d || '', at: r.at || '' };
    }),
    byTitle: Object.keys(byTitle).map(function (k) { return byTitle[k]; })
      .sort(function (a, b) { return b.devices - a.devices; }).slice(0, 60)
  };
}

module.exports = { report, summary, KEY, MAX };
