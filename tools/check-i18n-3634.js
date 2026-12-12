#!/usr/bin/env node
/* v3.63.4 — 10개국어 사전 자동 검증 (배포 전 필수)
 *
 *   node tools/check-i18n-3634.js
 *
 * 검사 대상
 *   1) i18n.js + v362/i18n-extra.js + v362/i18n-extra2.js  (앱 UI)
 *   2) v362/i18n-titles.js                                  (칭호 101종 · 주간 12주)
 *   3) v362/i18n-goods.js                                   (굿즈 오픈런 UI · 한국어 원문 키)
 *
 * 검사 항목
 *   · 언어별 키 누락 · 빈 값
 *   · 한국어 값이 남아 있는지 (ko 제외) — 사용자가 쓴 글이 아닌 UI 문구 기준
 *   · 문자 혼입 (ja/zh/tw 안의 태국 문자, 라틴 언어 안의 CJK·태국 문자)
 *   · 플레이스홀더 불일치 ({name} · {n} …) — 한국어 원문과 같은 변수만 쓰는지
 *   · 플레이스홀더가 아닌 중괄호 잔재
 *   · 공식 표기 Dplus KIA (Dplus Kia 금지)
 * 실패가 하나라도 있으면 exit 1.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];
const HANGUL = /[\uac00-\ud7a3]/;
const THAI = /[\u0e00-\u0e7f]/;
const CJK = /[\u4e00-\u9fff]/;
const KANA = /[\u3040-\u30ff]/;

function loadAppDict() {
  const win = {
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    navigator: { languages: ['ko-KR'], language: 'ko-KR' },
    document: { documentElement: { setAttribute() {} }, querySelector: () => null, title: '' }
  };
  win.window = win;
  const ctx = vm.createContext(win);
  ['i18n.js', 'v362/i18n-extra.js', 'v362/i18n-extra2.js', 'v362/i18n-titles.js'].forEach((f) => {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  });
  const I = win.I18N;
  const D = {};
  LANGS.forEach((l) => {
    I.setLang(l, { silent: true });
    const o = {};
    I.keys(l).forEach((k) => { o[k] = I.t(k); });
    D[l] = o;
  });
  return D;
}

function loadGoodsDict() {
  const src = fs.readFileSync(path.join(ROOT, 'v362/i18n-goods.js'), 'utf8');
  const win = {};
  win.window = win;
  const ctx = vm.createContext(win);
  vm.runInContext(src, ctx, { filename: 'v362/i18n-goods.js' });
  /* 파일은 (function(global){ ... var T = {...}; ... })(window) 구조 —
   * T 를 밖에서 읽을 수 있도록 이름을 붙여 다시 평가합니다. */
  const m = src.match(/var T = \{[\s\S]*?\n  \};/);
  if (!m) throw new Error('goods i18n table not found');
  const T = vm.runInNewContext('(' + m[0].replace(/^var T = /, '').replace(/;$/, '') + ')');
  const out = {};
  const keyLangs = ['en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];
  Object.keys(T).forEach((k) => {
    out[k] = { ko: k };
    keyLangs.forEach((l, i) => { out[k][l] = T[k][i]; });
  });
  return out;
}

let fails = 0;
function fail(msg) { fails++; console.log('  ✗ ' + msg); }

function phs(s) {
  return [...String(s).matchAll(/\{(\w+)\}/g)].map((x) => x[1]).sort().join(',');
}

function checkDict(name, D) {
  console.log('\n■ ' + name);
  /* ko 에 없는 키(칭호 번역처럼 ko 원문이 data.js 에 있는 키)도 검사 대상에 넣습니다. */
  const all = new Set();
  LANGS.forEach((l) => Object.keys(D[l] || {}).forEach((k) => all.add(k)));
  const koKeys = [...all].sort();
  console.log('  키 ' + koKeys.length + '개 × ' + LANGS.length + '개 언어');
  LANGS.forEach((l) => {
    if (!D[l]) { fail(l + ' 사전 없음'); return; }
    const missing = koKeys.filter((k) => {
      if (D[l][k] !== undefined && D[l][k] !== null && D[l][k] !== '') return false;
      /* ko 원문은 titles-data.js(data) 에 있으므로 칭호 키는 ko 사전에 없는 것이 정상 */
      if (l === 'ko' && /^dkt\.(tt|tc|wt)\./.test(k)) return false;
      return true;
    });
    if (missing.length) fail(l + ' 키 누락/빈 값 ' + missing.length + '개: ' + missing.slice(0, 5).join(', '));
    if (l === 'ko') return;
    Object.keys(D[l]).forEach((k) => {
      const v = String(D[l][k]);
      if (HANGUL.test(v)) fail(l + ' 한국어 잔존 ' + k + ' :: ' + v.slice(0, 50));
      if ((l === 'ja' || l === 'zh' || l === 'tw') && THAI.test(v)) fail(l + ' 태국 문자 혼입 ' + k + ' :: ' + v.slice(0, 50));
      if (['en', 'vi', 'es', 'pt', 'id'].indexOf(l) > -1 && (CJK.test(v) || KANA.test(v) || THAI.test(v))) {
        fail(l + ' 다른 문자 혼입 ' + k + ' :: ' + v.slice(0, 50));
      }
      if (D.ko[k] !== undefined && D.ko[k] !== '' && phs(D.ko[k]) !== phs(v)) {
        fail(l + ' 플레이스홀더 불일치 ' + k + ' (' + (phs(D.ko[k]) || '없음') + ' ≠ ' + (phs(v) || '없음') + ')');
      }
      if (/\{\w+\}/.test(v) === false && /\{[^}]*\}/.test(v)) fail(l + ' 중괄호 잔재 ' + k + ' :: ' + v.slice(0, 50));
      if (/Dplus Kia/.test(v)) fail(l + ' 공식 표기 위반(Dplus Kia) ' + k);
    });
  });
}

const app = loadAppDict();
checkDict('앱 UI (i18n.js + extra + titles)', app);

const goods = loadGoodsDict();
const goodsD = {};
LANGS.forEach((l) => { goodsD[l] = {}; });
Object.keys(goods).forEach((k) => { LANGS.forEach((l) => { goodsD[l][k] = goods[k][l]; }); });
checkDict('굿즈 오픈런 UI (v362/i18n-goods.js)', goodsD);

console.log('\n' + (fails ? '❌ 실패 ' + fails + '건' : '✅ 통과 — 누락·한국어 잔존·문자 혼입·플레이스홀더 불일치 0건'));
process.exit(fails ? 1 : 0);
