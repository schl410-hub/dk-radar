/* v3.67.32 — api/config.js 의 최애돌셀럽 2026 Heart Choice Awards(heartChoiceVote) 로컬 검증
 *
 *   node tools/test_heart_config.js
 *
 *  - 메모리 저장소 + 가짜 fetch 로 실제 코드 그대로 확인합니다(외부 네트워크 없음).
 *    ① 투표 시작 전(12-20): 외부 호출 없이 null
 *    ② 투표 기간(12-21 00:05 KST): themepick/212 objects[] 15명 → 도란(2652)·스매시(2663)
 *       순위·득표수·득표율·전체 득표수·1위 득표수·2위 표수(secondVotes, v3.67.40)·집계 시각 계산 + Redis(dk:heart-choice-vote) 저장
 *    ③ 10분 캐시 안 재호출: 외부 API 다시 부르지 않음
 *    ④ 외부 API 오류 · 전원 0표 응답: 마지막 유효 캐시를 그대로 유지(0표·0위로 덮어쓰지 않음)
 *    ⑤ 캐시가 10분 지나면 다시 확인 · 마감(12-24 23:59 KST) 뒤에는 외부 호출 없음
 *    ⑥ 동률은 공동 순위
 */
'use strict';

delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.KV_REST_API_URL;
delete process.env.KV_REST_API_TOKEN;
process.env.DK_ALLOW_MEMORY_STORE = '1';
delete process.env.PUSH_DRY_RUN;

const handler = require('../api/config');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}

function callConfig(method, body, headers) {
  return new Promise(function (resolve) {
    const req = { method: method, url: '/api/config', headers: headers || {}, body: body || null };
    let out = null;
    const res = {
      statusCode: 0,
      setHeader: function () {},
      end: function (text) { out = { status: this.statusCode, body: JSON.parse(text) }; resolve(out); }
    };
    Promise.resolve(handler(req, res)).catch(function (e) {
      resolve({ status: 500, body: { ok: false, error: String(e && e.message) } });
    });
  });
}

/* 15명(도란 2652 · 스매시 2663 포함) objects[] — id 별 득표수를 바꿔 끼웁니다. */
function themepick(votes) {
  const base = [
    [2649, 'Kim Taehyung', 'BTS · V'], [2650, 'Lee Seunggi', 'Singer · Actor'], [2651, 'Gumayusi', 'LoL · BOT'],
    [2652, 'Doran', 'LoL · TOP'], [2653, 'Faker', 'LoL · MID'], [2654, 'Keria', 'LoL · SUP'],
    [2655, 'Oner', 'LoL · JGL'], [2656, 'Kim Doyoung', 'Baseball'], [2657, 'Baekhyun', 'EXO'],
    [2658, 'Lee KangIn', 'Football'], [2659, 'Cha Junhwan', 'Figure Skating'], [2660, 'Peyz', 'LoL · BOT'],
    [2661, 'Zeus', 'LoL · TOP'], [2662, 'Chovy', 'LoL · MID'], [2663, 'Smash', 'LoL · BOT']
  ];
  return {
    gcode: 0, success: true, id: 212, vote: 'Y',
    begin_at: '2026-12-20T15:00:00', expired_at: '2026-12-24T14:59:00',
    objects: base.map(function (b) {
      return { id: b[0], title: b[1], subtitle: b[2], vote: votes[b[0]] || 0 };
    })
  };
}

/* 샘플 시안과 같은 분포: 전체 48,514 · 1위 10,700 · 도란 7,180(2위 14.8%) · 스매시 2,470(8위 5.1%) */
const SAMPLE = {
  2649: 10700, 2650: 364, 2651: 0, 2652: 7180, 2653: 7000, 2654: 6000,
  2655: 5000, 2656: 4000, 2657: 3000, 2658: 2800, 2659: 0, 2660: 0,
  2661: 0, 2662: 0, 2663: 2470
};

const realFetch = global.fetch;
const realNow = Date.now;
let calls = [];
let mode = 'ok';
let payload = null;
/* v3.67.54 — 새 투표 3종(heartpick 113 · b+PICK 막내편 · 스포츠스타 PR_P_0) 가짜 응답 */
let grandMode = 'ok', grandPayload = null;
let mengMode = 'ok', mengPayload = null;
let sportMode = 'ok', sportPayload = null;

global.fetch = async function (url, opts) {
  const u = String(url && url.url ? url.url : url);
  if (u.indexOf('themepick/212') > -1) {
    calls.push(u);
    if (mode === 'throw') throw new Error('timeout');
    if (mode === 'http500') return { ok: false, status: 500, json: async function () { return {}; } };
    return { ok: true, status: 200, json: async function () { return payload; } };
  }
  if (u.indexOf('heartpick/113') > -1) {
    calls.push(u);
    if (grandMode === 'throw') throw new Error('timeout');
    if (grandMode === 'http500') return { ok: false, status: 500, json: async function () { return {}; } };
    return { ok: true, status: 200, json: async function () { return grandPayload; } };
  }
  if (u.indexOf('chart_code=PR_P_0') > -1) {
    calls.push(u);
    if (sportMode === 'throw') throw new Error('timeout');
    if (sportMode === 'http500') return { ok: false, status: 500, json: async function () { return {}; } };
    return { ok: true, status: 200, json: async function () { return sportPayload; } };
  }
  /* b.stage 등 다른 외부 호출은 실패로(마감 뒤라 불려서도 안 됨) */
  if (u.indexOf('bstageplus.com') > -1) {
    calls.push('bstage');
    if (mengMode === 'throw') throw new Error('blocked');
    if (mengMode === 'http500') return { ok: false, status: 500, json: async function () { return {}; } };
    return { ok: true, status: 200, json: async function () { return mengPayload; } };
  }
  return realFetch(url, opts);
};

function at(kst) {
  const t = Date.parse(kst);
  Date.now = function () { return t; };
}

(async function () {
  console.log('\n[1] 투표 시작 전(12-20 15:00 KST)');
  at('2026-12-20T15:00:00+09:00');
  calls = [];
  let a = await callConfig('GET');
  ok('GET 200 · version 3.67.54', a.status === 200 && a.body.version === '3.67.54', a.body && a.body.version);
  ok('heartChoiceVote 필드 존재(유효값 없으면 null)', 'heartChoiceVote' in a.body && a.body.heartChoiceVote === null, a.body.heartChoiceVote);
  ok('시작 전에는 외부 API 호출 없음', calls.filter(function (c) { return c.indexOf('themepick/212') > -1; }).length === 0, calls);

  console.log('\n[2] 투표 기간(12-21 00:05 KST) — 15명 득표 계산');
  at('2026-12-21T00:05:00+09:00');
  payload = themepick(SAMPLE);
  mode = 'ok';
  calls = [];
  const total = Object.keys(SAMPLE).reduce(function (s, k) { return s + SAMPLE[k]; }, 0);
  const greaterDoran = Object.keys(SAMPLE).filter(function (k) { return SAMPLE[k] > SAMPLE[2652]; }).length;
  const greaterSmash = Object.keys(SAMPLE).filter(function (k) { return SAMPLE[k] > SAMPLE[2663]; }).length;
  let b = await callConfig('GET');
  const h = b.body.heartChoiceVote || {};
  const doran = (h.cands || []).filter(function (c) { return c.key === 'doran'; })[0] || {};
  const smash = (h.cands || []).filter(function (c) { return c.key === 'smash'; })[0] || {};
  ok('외부 API 1회 호출', calls.filter(function (c) { return c.indexOf('themepick/212') > -1; }).length === 1, calls);
  ok('도란 순위·득표수', doran.rank === greaterDoran + 1 && doran.votes === 7180, doran);
  ok('스매시 순위·득표수', smash.rank === greaterSmash + 1 && smash.votes === 2470, smash);
  ok('득표율 = 득표수 / 전체 * 100 (소수 1자리)', doran.pct === Math.round(7180 / total * 1000) / 10 && smash.pct === Math.round(2470 / total * 1000) / 10,
    { total: total, doran: doran.pct, smash: smash.pct });
  ok('전체 득표수 · 1위 득표수(10,700)', h.totalVotes === total && h.topVotes === 10700, { totalVotes: h.totalVotes, topVotes: h.topVotes });
  ok('2위 표수(secondVotes) = 도란 7,180 (내림차순 정렬 후 2위)', h.secondVotes === 7180, h.secondVotes);
  ok('집계 시각(MM.DD HH:mm) · ts', /^\d{2}\.\d{2} \d{2}:\d{2}$/.test(String(h.updatedAt)) && h.ts > 0, h.updatedAt);
  ok('후보는 도란 → 스매시 고정 순서', (h.cands || []).map(function (c) { return c.key; }).join(',') === 'doran,smash', h.cands);

  console.log('\n[3] 10분 캐시');
  calls = [];
  let c = await callConfig('GET');
  ok('10분 안 재호출은 외부 API 다시 부르지 않음', calls.filter(function (x) { return x.indexOf('themepick/212') > -1; }).length === 0, calls);
  ok('저장된 캐시로 같은 값', JSON.stringify(c.body.heartChoiceVote) === JSON.stringify(h), c.body.heartChoiceVote);

  console.log('\n[4] 외부 API 오류 · 전원 0표 응답 — 마지막 유효 캐시 유지');
  at('2026-12-21T00:20:00+09:00');   /* 10분 지나 캐시 낡음 */
  mode = 'throw';
  calls = [];
  let d = await callConfig('GET');
  ok('타임아웃/오류에도 마지막 유효 캐시 그대로', JSON.stringify(d.body.heartChoiceVote) === JSON.stringify(h), d.body.heartChoiceVote);
  ok('0표·0위로 덮어쓰지 않음', d.body.heartChoiceVote.cands[0].votes === 7180 && d.body.heartChoiceVote.cands[0].rank === greaterDoran + 1, d.body.heartChoiceVote.cands[0]);
  at('2026-12-21T00:40:00+09:00');
  mode = 'ok';
  payload = themepick({});           /* 전원 0표 (투표 시작 직후 등) */
  let e = await callConfig('GET');
  ok('전원 0표 응답도 캐시를 덮지 않음', JSON.stringify(e.body.heartChoiceVote) === JSON.stringify(h), e.body.heartChoiceVote);
  at('2026-12-21T01:00:00+09:00');
  mode = 'http500';
  let f = await callConfig('GET');
  ok('HTTP 500 에도 마지막 유효 캐시 유지', JSON.stringify(f.body.heartChoiceVote) === JSON.stringify(h), f.body.heartChoiceVote);

  console.log('\n[5] 다음 갱신 · 마감 뒤');
  at('2026-12-21T01:10:00+09:00');
  mode = 'ok';
  const S2 = Object.assign({}, SAMPLE, { 2652: 9120, 2663: 3000, 2653: 8000 });  /* 도란 3위로? 10700·9120·8000 → 2위 */
  payload = themepick(S2);
  calls = [];
  let g = await callConfig('GET');
  ok('캐시가 10분 지나면 다시 확인해 새 값', calls.filter(function (x) { return x.indexOf('themepick/212') > -1; }).length === 1 &&
    g.body.heartChoiceVote.cands[0].votes === 9120, g.body.heartChoiceVote.cands[0]);
  ok('갱신된 2위 표수(secondVotes) = 도란 9,120', g.body.heartChoiceVote.secondVotes === 9120, g.body.heartChoiceVote.secondVotes);
  at('2026-12-25T00:10:00+09:00');
  calls = [];
  let i = await callConfig('GET');
  ok('마감 뒤에는 외부 API 호출 없이 마지막 값', calls.filter(function (x) { return x.indexOf('themepick/212') > -1; }).length === 0 && i.body.heartChoiceVote.cands[0].votes === 9120, calls);

  console.log('\n[6] 동률은 공동 순위');
  at('2026-12-22T12:00:00+09:00');
  const T = {}; [2649, 2652, 2663].forEach(function (id) { T[id] = 5000; });
  payload = themepick(T);   /* 도란·스매시·2649 동률 5,000 → 셋 다 1위 */
  mode = 'ok';
  const j = await callConfig('GET');
  const jc = j.body.heartChoiceVote.cands;
  ok('동률 후보는 모두 1위', jc[0].rank === 1 && jc[1].rank === 1 && j.body.heartChoiceVote.topVotes === 5000, jc);
  ok('동률 1위면 2위 표수(secondVotes)도 1위와 같은 5,000', j.body.heartChoiceVote.secondVotes === 5000, j.body.heartChoiceVote.secondVotes);

  console.log('\n[7] 도란 1위일 때 secondVotes — 2위와의 차이 계산용');
  at('2026-12-22T12:10:00+09:00');
  const D = { 2652: 12000, 2653: 9000, 2649: 7000, 2663: 3000, 2654: 2000 };
  payload = themepick(D);
  mode = 'ok';
  const k = await callConfig('GET');
  const kh = k.body.heartChoiceVote || {};
  ok('도란 1위 · 1위 12,000 · 2위 9,000', kh.cands && kh.cands[0].rank === 1 && kh.topVotes === 12000 && kh.secondVotes === 9000,
    { top: kh.topVotes, second: kh.secondVotes, doran: kh.cands && kh.cands[0] });

  /* ───── v3.67.54 — 진행 중 투표 3종 실시간 집계 ───── */
  console.log('\n[8] v3.67.54 · 대상 투표(하트픽 113) · b+PICK 막내편 · 스포츠스타 실시간 랭킹');
  function heartpick113(votes) {
    const base = [[1584, 'Hwang Youngwoong'], [102050, 'Gumayusi'], [232, 'Jung Haein'], [10123, 'Lee Joongi'],
      [102048, 'Doran'], [101121, 'Kim Taeyeon'], [101904, 'Kang Moonkyung'], [10103, 'Song Jihyo'],
      [101546, 'Jung Seojoo'], [10020, 'Park Bogum'], [10157, 'Son Yejin'], [10026, 'Kim Jiwon']];
    return { gcode: 0, object: { id: 113, begin_at: '2026-12-31T00:00:00', end_at: '2027-01-13T23:30:00',
      /* v3.67.54 — 실제 응답처럼 행 id(1..12)와 후보 idol_id 를 따로 둡니다 */
      heartpick_idols: base.map(function (b, i) { return { id: 1584 + i, idol_id: b[0], title: b[1], vote: votes[b[0]] || 0 }; }) } };
  }
  function bstageCands(smashVotes, total) {
    return { totalCount: 13, totalPollCount: total, candidates: { content: [
      { rank: 1, title: 'SMASH', subTitle: 'DPLUS KIA', pollCount: smashVotes, percentage: 49.5 },
      { rank: 2, title: 'SHIN GWANG IL', subTitle: 'LUCY', pollCount: 562, percentage: 18.0 }
    ] } };
  }
  function sportChart(hearts) {
    const base = [[102050, 'Gumayusi'], [102048, 'Doran'], [101484, 'Faker'], [102351, 'Kanavi'], [102353, 'Delight'], [102356, 'ShowMaker'], [102357, 'Smash']];
    return { gcode: 0, success: true, objects: base.map(function (b) { return { id: b[0], name: b[1], heart: hearts[b[0]] || 0 }; }) };
  }
  const GRAND = { 1584: 18338496, 102050: 7709482, 232: 2711270, 10123: 2496781, 102048: 2481796,
    101121: 1665134, 101904: 1299870, 10103: 778249, 101546: 511220, 10020: 455466, 10157: 300085, 10026: 295762 };
  const GRAND_TOTAL = Object.keys(GRAND).reduce(function (s, k) { return s + GRAND[k]; }, 0);

  at('2026-12-30T23:00:00+09:00');
  grandPayload = heartpick113(GRAND); mengPayload = bstageCands(1540, 3114); sportPayload = sportChart({ 102050: 877074, 102048: 39141 });
  calls = [];
  let m = await callConfig('GET');
  ok('시작 전 대상 투표(하트픽 113)는 외부 호출 없음', calls.filter(function (x) { return x.indexOf('heartpick/113') > -1; }).length === 0 && m.body.heartGrandVote === null, calls);
  ok('시작 전 b+PICK 막내편은 외부 호출 없음', calls.indexOf('bstage') === -1 && m.body.bstageMengnaeVote === null, calls);
  ok('스포츠스타 실시간 랭킹은 상시 수집', calls.filter(function (x) { return x.indexOf('PR_P_0') > -1; }).length === 1, calls);

  at('2027-01-02T05:20:00+09:00');
  calls = [];
  let n = await callConfig('GET');
  const gv = n.body.heartGrandVote || {}, gc = (gv.cands || [])[0] || {};
  ok('heartGrandVote · 도란 5위 2,481,796표', gc.key === 'doran' && gc.rank === 5 && gc.votes === 2481796, gc);
  ok('heartGrandVote · 득표율 6.4%', gc.pct === Math.round(2481796 / GRAND_TOTAL * 1000) / 10 && gc.pct === 6.4, gc.pct);
  ok('heartGrandVote · 전체·1위·2위 표수', gv.totalVotes === GRAND_TOTAL && gv.topVotes === 18338496 && gv.secondVotes === 7709482, gv);
  const bm = n.body.bstageMengnaeVote || {};
  ok('bstageMengnaeVote · 스매쉬 1위 1,540표 49.5%', bm.rank === 1 && bm.votes === 1540 && bm.pct === 49.5 && bm.totalVotes === 3114, bm);
  const sv = n.body.sportStarVote || {};
  const sd = (sv.cands || []).filter(function (c) { return c.key === 'doran'; })[0] || {};
  ok('sportStarVote · 5인 후보', (sv.cands || []).length === 5 && sv.cands.map(function (c) { return c.key; }).join(',') === 'doran,kanavi,delight,showmaker,smash', sv.cands);
  ok('sportStarVote · 도란 2위 39,141표', sd.rank === 2 && sd.votes === 39141, sd);
  ok('sportStarVote · 0표 선수도 순위 포함', (sv.cands || []).filter(function (c) { return c.votes === 0; }).length === 4, sv.cands);

  calls = [];
  at('2027-01-02T05:25:00+09:00');
  let o = await callConfig('GET');
  ok('10분 캐시 · 새 세 소스 모두 재호출 없음', calls.length === 0, calls);

  at('2027-01-14T00:10:00+09:00');
  calls = [];
  let p = await callConfig('GET');
  ok('마감 뒤 대상 투표·막내편은 호출 없이 마지막 값', calls.filter(function (x) { return x.indexOf('heartpick/113') > -1; }).length === 0 && calls.indexOf('bstage') === -1 && p.body.heartGrandVote.cands[0].votes === 2481796 && p.body.bstageMengnaeVote.votes === 1540, calls);

  Date.now = realNow;
  global.fetch = realFetch;
  console.log('\n== heart choice config ==');
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
