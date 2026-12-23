#!/usr/bin/env node
/* 🌐 v3.67.47 10개국어 UI 번들 전수 감사 (빈 키 · 키 누락 · 한국어 누수 · 플레이스홀더 · 의심 문자열)
 *
 *   node tools/check-i18n-v36747.js            요약 + 문제 목록(있으면 exit 1)
 *   node tools/check-i18n-v36747.js --json     JSON 출력
 *
 * 대상: i18n.js + v367/i18n-board.js + v362/i18n-extra.js · i18n-extra2.js · i18n-titles.js ·
 *       i18n-weekly2.js · i18n-weekly3.js · i18n-weekly-copy.js  (앱 UI · 전 화면)
 *       v362/i18n-goods.js (굿즈 오픈런 — 별도 표) · app.js / index.html 이 쓰는 키 대조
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
const FILES = ['i18n.js', 'v367/i18n-board.js', 'v362/i18n-extra.js', 'v362/i18n-extra2.js',
  'v362/i18n-titles.js', 'v362/i18n-weekly2.js', 'v362/i18n-weekly3.js', 'v362/i18n-weekly-copy.js'];

function loadAppDict() {
  const win = {
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    navigator: { languages: ['ko-KR'], language: 'ko-KR' },
    document: { documentElement: { setAttribute() {} }, querySelector: () => null, title: '' }
  };
  win.window = win;
  const ctx = vm.createContext(win);
  FILES.forEach((f) => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }));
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
  const m = src.match(/var T = \{[\s\S]*?\n  \};/);
  if (!m) return null;
  const T = vm.runInNewContext('(' + m[0].replace(/^var T = /, '').replace(/;$/, '') + ')');
  const out = {};
  const keyLangs = ['en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];
  Object.keys(T).forEach((k) => {
    out[k] = { ko: k };
    keyLangs.forEach((l, i) => { out[k][l] = T[k][i]; });
  });
  return out;
}

function phs(s) { return [...String(s).matchAll(/\{(\w+)\}/g)].map((x) => x[1]).sort().join(','); }
function isBraceOnly(s) { return /^\{[a-zA-Z_]+\}$/.test(String(s).trim()); }

const D = loadAppDict();
const report = { languages: LANGS, keys: {}, issues: [] };
const koKeys = Object.keys(D.ko);
LANGS.forEach((l) => { report.keys[l] = Object.keys(D[l]).length; });

function issue(kind, lang, key, detail) { report.issues.push({ kind, lang, key, detail }); }

/* 1) 키 집합 — ko 에 없거나 다른 언어에만 있는 키
 *    (dkt.tc.* · dkt.tt.* 는 칭호 이름의 비한국어 번역만 add 합니다 — 한국어는 titles-data.js 의 원문을 씁니다 · 정상) */
LANGS.forEach((l) => {
  if (l === 'ko') return;
  const ks = Object.keys(D[l]);
  koKeys.forEach((k) => { if (!(k in D[l])) issue('missing', l, k, 'ko 에 있는데 없음'); });
  ks.forEach((k) => { if (!(k in D.ko) && !/^dkt\.t[ct]\./.test(k)) issue('extra', l, k, 'ko 에는 없음'); });
});

/* 2) 값 검사 — 빈 값 · 한국어 누수 · 문자 섞임 · 플레이스홀더 · 의심 문자열 */
const SUSPICIOUS = /도란과?\s*싸우기|도란과의\s*싸움|돼지🐱|PLEASE SELECT|MYMEMORY WARNING|undefined|\bnull\b|\[object/i;
LANGS.forEach((l) => {
  Object.keys(D[l]).forEach((k) => {
    const v = String(D[l][k] == null ? '' : D[l][k]);
    if (!v.trim()) issue('empty', l, k, '빈 값');
    if (SUSPICIOUS.test(v)) issue('suspicious', l, k, v.slice(0, 80));
    if (l !== 'ko') {
      /* 한국어 값과 완전히 같거나 한글이 섞인 경우 (의도된 표기 예외는 아래 allowlist) */
      if (HANGUL.test(v)) issue('hangul', l, k, v.slice(0, 80));
      /* 기호·고유명사(KDA · POM · NEW · DK 등)는 한국어와 같을 수 있어 정보성으로만 남깁니다 */
      if (v === D.ko[k]) issue('same-as-ko-info', l, k, v.slice(0, 80));
    }
    /* 문자 섞임 */
    if (l === 'ja' && THAI.test(v)) issue('script', l, k, v.slice(0, 60));
    if ((l === 'zh' || l === 'tw') && (THAI.test(v) || (/^[\s\S]*[가-힣]/.test(v)))) issue('script', l, k, v.slice(0, 60));
    if (['en', 'vi', 'es', 'pt', 'id'].indexOf(l) > -1 && (CJK.test(v) || KANA.test(v) || THAI.test(v) || HANGUL.test(v))) issue('script', l, k, v.slice(0, 60));
    /* 플레이스홀더 — ko 와 같은 변수만 쓰는지 */
    const pk = k in D.ko ? phs(D.ko[k]) : '';
    if (phs(v) !== pk) issue('placeholder', l, k, 'ko={' + pk + '} ' + l + '={' + phs(v) + '} :: ' + v.slice(0, 60));
    /* 중괄호 잔재 */
    const clean = v.replace(/\{\w+\}/g, '');
    if (/[{}]/.test(clean)) issue('brace', l, k, v.slice(0, 60));
  });
});

/* 3) 굿즈 표 */
const G = loadGoodsDict();
if (G) {
  Object.keys(G).forEach((k) => {
    LANGS.forEach((l) => {
      const v = String(G[k][l] == null ? '' : G[k][l]);
      if (!v.trim()) issue('goods-empty', l, k, '');
      if (l !== 'ko' && HANGUL.test(v)) issue('goods-hangul', l, k, v.slice(0, 60));
      if (l !== 'ko' && v === G[k].ko) issue('goods-same-as-ko', l, k, v.slice(0, 60));
      if (l === 'ko') return;
      if (['en', 'vi', 'es', 'pt', 'id'].indexOf(l) > -1 && (CJK.test(v) || KANA.test(v) || THAI.test(v) || HANGUL.test(v))) issue('goods-script', l, k, v.slice(0, 60));
    });
  });
  report.goodsKeys = Object.keys(G).length;
}

/* 4) 코드가 쓰는 키 → 사전 대조 (app.js · index.html) */
const appSrc = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const idxSrc = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const used = new Set();
function addUsed(k) { if (/^[a-z][a-z0-9]*(\.[A-Za-z0-9_]+)+$/.test(k)) used.add(k); }
/* T('key') · T("key") · T(pk('key', n)) — pk 는 접미 숫자 키 패밀리도 함께 */
let m;
const reT = /\bT\(\s*['"]([A-Za-z0-9_.]+)['"]/g;
while ((m = reT.exec(appSrc))) {
  /* T('fc.q' + n) 처럼 뒤에 + 로 이어 붙이는 접두 리터럴은 동적 키라 건너뜁니다 */
  const after = appSrc.slice(m.index + m[0].length, m.index + m[0].length + 6);
  if (/^['"]?\s*\+/.test(after)) continue;
  addUsed(m[1]);
}
const rePk = /\bpk\(\s*['"]([A-Za-z0-9_.]+)['"]/g;
const pkPrefixes = new Set();
while ((m = rePk.exec(appSrc))) { pkPrefixes.add(m[1]); }
const reI18n = /\bdata-i18n(?:-attr)?\s*=\s*"([^"]+)"/g;
while ((m = reI18n.exec(idxSrc + appSrc))) {
  String(m[1]).split(';').forEach((seg) => {
    const k = seg.indexOf(':') > -1 ? seg.split(':')[1] : seg;
    addUsed(String(k).trim());
  });
}
const missingUsed = [];
used.forEach((k) => {
  LANGS.forEach((l) => { if (!(k in D[l])) missingUsed.push(l + ':' + k); });
});
/* pk 패밀리: 복수형 접미 One/Many (또는 숫자형) 키가 10개 언어에 있는지 */
const missingPk = [];
pkPrefixes.forEach((p) => {
  const fam = ['One', 'Many'].map((sfx) => p + sfx);
  const has = fam.every((k) => LANGS.every((l) => k in D[l]));
  if (!has) missingPk.push('no plural family: ' + p + ' (' + fam.map((k) => (k in D.ko ? 'o' : 'x')).join('') + ')');
});
report.usedLiteral = used.size;
report.pkPrefixes = [...pkPrefixes];
report.issues.push(...missingUsed.map((x) => { const [l, ...k] = x.split(':'); return { kind: 'used-missing', lang: l, key: k.join(':'), detail: '' }; }));
report.issues.push(...missingPk.map((x) => ({ kind: 'pk-family', lang: '-', key: x, detail: '' })));

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(report, null, 1));
} else {
  console.log('키 수:', Object.keys(report.keys).map((l) => l + ' ' + report.keys[l]).join(' · '));
  console.log('굿즈 키:', report.goodsKeys || 0, '· 코드 리터럴 키:', report.usedLiteral, '· pk 접두:', report.pkPrefixes.join(', '));
  const byKind = {};
  report.issues.forEach((i) => { byKind[i.kind] = (byKind[i.kind] || 0) + 1; });
  console.log('문제:', Object.keys(byKind).length ? JSON.stringify(byKind) : '0건');
  const limit = process.argv.includes('--all') ? report.issues.length : 60;
  report.issues.slice(0, limit).forEach((i) => console.log('  [' + i.kind + '] ' + i.lang + ' ' + i.key + (i.detail ? ' :: ' + i.detail : '')));
  if (report.issues.length > limit) console.log('  … 외 ' + (report.issues.length - limit) + '건');
}
process.exit(report.issues.filter((i) => ['missing', 'extra', 'empty', 'hangul', 'script', 'placeholder', 'brace', 'used-missing', 'pk-family', 'goods-empty', 'goods-hangul', 'suspicious'].indexOf(i.kind) > -1).length ? 1 : 0);
