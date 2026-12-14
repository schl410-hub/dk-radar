#!/usr/bin/env node
/* v3.67.3 — 🔒 주간 한정 히든 팝업 검증 (시계 · 10개국어 문구)
 *
 *   node tools/check-weekly-pop.js
 *
 *  확인
 *   ① 19:30·20:00·24:00 경계 — 오픈 전(pre) / 오픈(open) / 안내 없음
 *   ② 카운트다운 MM:SS · 남은 분(올림) 계산
 *   ③ 12주 × 10개국어 팝업 문구 — '{m}' 이 남지 않고 실제 남은 분이 들어감
 *      (푸시 문구는 19:30 정각 기준 그대로 — '{m}' 없음)
 *   ④ 오픈 · 완판 · 버튼 문구가 10개국어 모두 있고 한국어가 섞이지 않음
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const DKWP = require('../weekpop.js');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}
const LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];
const HANGUL = /[가-힣]/;

/* KST 달력 시각 → UTC ms (팝업은 전부 KST 기준) */
function kst(y, mo, d, h, mi, s) {
  return Date.UTC(y, mo - 1, d, h || 0, mi || 0, s || 0) - 9 * 3600000;
}
function stamp(ms) {
  return new Date(ms + 9 * 3600000).toISOString().replace('T', ' ').slice(0, 19) + ' KST';
}

/* i18n.js + 주간 팝업 문구 두 파일을 앱과 같은 순서로 올려 I18N.t 를 그대로 씁니다 */
function loadI18N() {
  const box = {
    window: {},
    navigator: { language: 'ko-KR', languages: ['ko-KR'] },
    document: { documentElement: { setAttribute: function () {} }, title: '', querySelector: function () { return null; } },
    console: console
  };
  vm.createContext(box);
  ['i18n.js', 'v362/i18n-weekly-copy.js', 'v362/i18n-weekly3.js'].forEach(function (rel) {
    vm.runInContext(fs.readFileSync(path.join(root, rel), 'utf8'), box, { filename: rel });
  });
  return box.window.I18N;
}

const I18N = loadI18N();
const OPEN1 = kst(2026, 12, 14, 20, 0, 0);          /* W01 오픈 */
const copyTable = require('../api/_lib/weeklycopy.js');

console.log('\n[1] 시각 경계 (월 19:30 · 20:00 · 화 00:00)');
ok('월 19:29:59 — 아직 안내 없음', DKWP.target(kst(2026, 12, 14, 19, 29, 59)) === null);
let t = DKWP.target(kst(2026, 12, 14, 19, 30, 0));
ok('월 19:30:00 — 오픈 전(pre) · W01', t && t.phase === 'pre' && t.week === 'W01', t);
ok('오픈 전 카운트다운 목표 = 20:00', t && t.at === OPEN1, t && stamp(t.at));
t = DKWP.target(kst(2026, 12, 14, 19, 45, 0));
ok('월 19:45 — 남은 분 15', t && t.phase === 'pre' && DKWP.minsLeft(kst(2026, 12, 14, 19, 45, 0), t.at) === 15, t && DKWP.minsLeft(kst(2026, 12, 14, 19, 45, 0), t.at));
t = DKWP.target(kst(2026, 12, 14, 19, 59, 58));
ok('월 19:59:58 — 카운트다운 00:02', t && t.phase === 'pre' && DKWP.clock(kst(2026, 12, 14, 19, 59, 58), t.at).ss === '02',
  t && DKWP.clock(kst(2026, 12, 14, 19, 59, 58), t.at));
ok('월 19:59:59 — 남은 분은 1 (0분으로 떨어지지 않음)', DKWP.minsLeft(kst(2026, 12, 14, 19, 59, 59), OPEN1) === 1, DKWP.minsLeft(kst(2026, 12, 14, 19, 59, 59), OPEN1));
t = DKWP.target(OPEN1);
ok('월 20:00:00 — 같은 주차가 오픈(open)으로', t && t.phase === 'open' && t.week === 'W01', t);
ok('오픈 안내는 화 00:00 까지 (서버 visible 창과 같음)', t && t.at === OPEN1 + 4 * 3600000, t && stamp(t.at));
t = DKWP.target(kst(2026, 12, 14, 23, 59, 0));
ok('월 23:59 — 아직 오픈 안내', t && t.phase === 'open', t && t.phase);
ok('화 00:00 — 안내 없음', DKWP.target(kst(2026, 12, 15, 0, 0, 0)) === null);
ok('수 19:45 — 월요일이 아니면 없음', DKWP.target(kst(2026, 12, 16, 19, 45, 0)) === null);
t = DKWP.target(kst(2026, 12, 21, 19, 45, 0));
ok('다음 주 월 19:45 — W02', t && t.week === 'W02' && t.phase === 'pre', t);
t = DKWP.target(kst(2026, 12, 14, 19, 45, 0) - 7 * 86400000);
ok('시즌 시작 전 월요일(12-07) — 없음', t === null, t);
ok('마지막 주(W12) 뒤 — 없음', DKWP.target(kst(2027, 3, 15, 19, 45, 0)) === null);
ok('12주차는 살아 있음 (2027-03-01 월 20:00)', (function () {
  const x = DKWP.target(kst(2027, 3, 1, 20, 0, 0));
  return !!x && x.week === 'W12' && x.phase === 'open';
})(), DKWP.target(kst(2027, 3, 1, 20, 0, 0)));
ok('12주차 다음 주(2027-03-08) — 없음', DKWP.target(kst(2027, 3, 8, 20, 0, 0)) === null);

console.log('\n[2] 문구 — 남은 시간이 실제 값으로');
let bad = [];
for (let i = 1; i <= 12; i++) {
  const week = 'W' + ('0' + i).slice(-2);
  for (const lang of LANGS) {
    I18N.setLang(lang, { silent: true });
    const key = 'dkt.wk3.c.' + week;
    const title = I18N.t(key + '.ot', { m: 17 });
    const body = I18N.t(key + '.ob', { m: 17 });
    if (!title || title.indexOf(key) === 0) bad.push(week + '/' + lang + ' title key');
    if (!body || body.indexOf(key) === 0) bad.push(week + '/' + lang + ' body key');
    if (title.indexOf('{m}') > -1 || body.indexOf('{m}') > -1) bad.push(week + '/' + lang + ' {m} 남음');
    if ((title + body).indexOf('17') < 0) bad.push(week + '/' + lang + ' 17 없음');
    if (lang !== 'ko' && HANGUL.test(title + body)) bad.push(week + '/' + lang + ' 한국어');
  }
}
I18N.setLang('ko', { silent: true });
ok('12주 × 10개국어 팝업 문구에 실제 남은 분이 들어감', bad.length === 0, bad.slice(0, 6));
ok('푸시 문구는 19:30 기준 그대로 ({m} 없음)', (function () {
  for (const week of copyTable.IDS) {
    for (const lang of LANGS) {
      const c = copyTable.get(week, lang);
      if (/\{m\}/.test(c.pushTitle + c.pushBody)) return false;
    }
  }
  return true;
})());

console.log('\n[3] 오픈 · 완판 · 버튼 문구 (v3.67.3 신규 키)');
const NEW_KEYS = ['dkt.wk3.popOpenTitle', 'dkt.wk3.popOpenBody', 'dkt.wk3.popOpenNote',
  'dkt.wk3.popSoldTitle', 'dkt.wk3.popSoldBody', 'dkt.wk3.popSoldNote',
  'dkt.wk3.popGo', 'dkt.wk3.popGoPre', 'dkt.wk3.popGoSold'];
bad = [];
const seen = {};
for (const lang of LANGS) {
  I18N.setLang(lang, { silent: true });
  for (const k of NEW_KEYS) {
    const v = I18N.t(k);
    if (!v || v === k) bad.push(lang + ' ' + k + ' 없음');
    if (lang !== 'ko' && HANGUL.test(v)) bad.push(lang + ' ' + k + ' 한국어: ' + v);
    if (lang !== 'ko' && v === I18N.t(k) && false) bad.push('');
    if (!seen[lang]) seen[lang] = [];
    seen[lang].push(v);
  }
}
I18N.setLang('ko', { silent: true });
ok('9개 신규 키가 10개국어 모두 있음 (한국어 섞임 없음)', bad.length === 0, bad.slice(0, 6));
ok('버튼이 실제 의미대로 — 오픈: 시크릿 티켓 / 오픈 전: 굿즈 드롭 / 완판: 드롭 보기', (function () {
  const ko = { open: I18N.t('dkt.wk3.popGo') };
  I18N.setLang('en', { silent: true });
  const en = { open: I18N.t('dkt.wk3.popGo') };
  I18N.setLang('ko', { silent: true });
  return ko.open.indexOf('시크릿 티켓') > -1 && en.open.indexOf('Secret Ticket') > -1
    && I18N.t('dkt.wk3.popGoPre').indexOf('굿즈') > -1
    && I18N.t('dkt.wk3.popGoSold').indexOf('완판') > -1;
})(), { ko: I18N.t('dkt.wk3.popGo'), pre: I18N.t('dkt.wk3.popGoPre') });
ok('오픈 문구에 "30분 뒤" 같은 고정 시간이 남아 있지 않음', (function () {
  for (const lang of LANGS) {
    I18N.setLang(lang, { silent: true });
    const all = NEW_KEYS.map(function (k) { return I18N.t(k); }).join(' ');
    if (/30\s?(분|min|分|分钟|分鐘|phút|นาที|menit)/.test(all)) return false;
  }
  I18N.setLang('ko', { silent: true });
  return true;
})());
ok('오픈 안내는 오늘 24:00 마감을 알려 줌 (ko)', I18N.t('dkt.wk3.popOpenNote').indexOf('24:00') > -1, I18N.t('dkt.wk3.popOpenNote'));
ok('주간 팝업 키(dkt.wk3.*)가 10개국어 모두 같은 목록', (function () {
  /* i18n.js 전체 키는 예전부터 언어별로 몇 개씩 어긋나 있어(api_smoke 의 기존 실패),
   *  이번 버전이 만드는 dkt.wk3.* 만 따로 확인합니다. */
  const lists = LANGS.map(function (c) {
    return I18N.keys(c).filter(function (k) { return k.indexOf('dkt.wk3.') === 0 || k.indexOf('dkt.wt.') === 0; }).join(',');
  });
  return lists.every(function (l) { return l === lists[0]; });
})());

console.log('\n== weekly pop ==');
console.log(pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
