#!/usr/bin/env node
/* v362/titles-l10n.js 생성기 (v3.65.4)
 *
 * 게임 화면(굿즈 오픈런 · 롤파크 티켓팅)의 랭킹 한 줄에 붙는 칭호를
 * '보는 사람의 언어'로 다시 그리려면 칭호 101종 + 주간 12주의 이름이 10개국어로 필요합니다.
 * 그 표는 이미 titles-data.js(한국어 원문·이모지)와 v362/i18n-titles.js(9개국어)에 있으므로,
 * 두 파일을 그대로 읽어 하나의 작은 파일로 묶습니다(손으로 옮겨 적지 않습니다).
 *
 * 실행: node tools/build-titles-l10n.js
 * 결과: v362/titles-l10n.js  (window.DKT_L10N)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const HERE = __dirname;
const APP = path.resolve(HERE, '..');
const OUT = path.join(APP, 'v362', 'titles-l10n.js');

const LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];

function load(file, extra) {
  const code = fs.readFileSync(path.join(APP, file), 'utf8');
  const sandbox = Object.assign({ console }, extra || {});
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: file });
  return sandbox;
}

const dataBox = load('titles-data.js');
const DATA = dataBox.DKT_DATA;
if (!DATA || !Array.isArray(DATA.titles)) throw new Error('titles-data.js 를 읽지 못했습니다');

const i18nBox = load(path.join('v362', 'i18n-titles.js'), { I18N: { add: function () {} } });
const TI = i18nBox.DKT_TI18N || {};
const WI = i18nBox.DKT_WI18N || {};
const TR_LANGS = i18nBox.DKT_TI18N_LANGS || LANGS.slice(1);

/* 번역 배열은 ko 를 뺀 9개국어 순서(en·ja·zh·tw·vi·es·pt·th·id)입니다 */
function row(ko, arr) {
  const out = [ko];
  TR_LANGS.forEach(function (l, i) { out.push((arr && arr[i]) || ko); });
  return out;
}

const rows = [];   /* [{ id, emoji, names:[10] }] */
const missing = [];

(DATA.special || []).forEach(function (t) {
  const tr = TI[t.id] && TI[t.id].t;
  if (!tr) missing.push(t.id);
  rows.push({ id: t.id, emoji: t.emoji || '', names: row(t.title, tr) });
});
(DATA.titles || []).forEach(function (t) {
  const tr = TI[t.id] && TI[t.id].t;
  if (!tr) missing.push(t.id);
  rows.push({ id: t.id, emoji: t.emoji || '', names: row(t.title, tr) });
});
(DATA.weekly || []).forEach(function (t) {
  const tr = WI[t.id];
  if (!tr) missing.push(t.id);
  rows.push({ id: t.id, emoji: t.emoji || '', names: rowStr(t.title, tr) });
});

function rowStr(ko, arr) {
  return row(ko, arr);
}

function q(s) {
  return JSON.stringify(String(s == null ? '' : s));
}

const namesLines = rows.map(function (r) {
  return '    ' + q(r.id) + ': [' + r.names.map(q).join(', ') + ']';
}).join(',\n');
const emojiLines = rows.map(function (r) {
  return '    ' + q(r.id) + ': ' + q(r.emoji);
}).join(',\n');

const header = `/* 딮기 시그널 · 칭호 이름 10개국어 표 + 역매칭 (v3.65.4) — 자동 생성 파일
 *
 *  생성: node tools/build-titles-l10n.js      ← 손으로 고치지 마세요.
 *  원본: titles-data.js (칭호 101종 + 주간 한정 12주 · 한국어 이름·이모지)
 *        v362/i18n-titles.js (같은 칭호의 9개국어 이름)
 *
 *  왜 필요한가
 *   · 굿즈 오픈런 · 롤파크 티켓팅 랭킹의 칭호는 그 기록을 남긴 사람의 기기 언어 문구로 저장돼 왔습니다.
 *     그래서 베트남 팬 Yuu #1281 의 '🧘 Hoàn thành một phát' 가 한국어 화면 랭킹에도 그대로 보였습니다.
 *   · v3.65.4 부터는 저장할 때 칭호 ID(titleId)를 함께 남기고, 화면은 이 표로 지금 언어의 이름을 그립니다.
 *   · 이미 저장된 옛 기록(ID 없음)은 101종 × 10개국어 이름을 거꾸로 훑어 ID 를 찾아 지금 언어로 바꿉니다.
 *   · 표에 없는 문구(닉네임·자유 텍스트)는 절대 건드리지 않고 저장된 그대로 돌려줍니다.
 */

(function (global) {
  'use strict';

  /* 언어 순서 — 앱 전체와 같습니다(ko 가 맨 앞) */
  var LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];

  /* 칭호 id → [ko, en, ja, zh, tw, vi, es, pt, th, id] */
  var NAMES = {
${namesLines}
  };

  /* 칭호 id → 이모지 (랭킹 배지는 '이모지 + 지금 언어 이름') */
  var EMOJI = {
${emojiLines}
  };

  /* 예전 표기 — v3.63 무렵의 이름('딮붕이 1'·'DDimbungi 1' 등)도 같은 칭호로 */
  var ALIAS = [
    ['딮붕이 1', 's101'], ['딮붕이1', 's101'], ['Ddimbungi 1', 's101'], ['Ddimbungi1', 's101'],
    ['DKBungi1', 's101'], ['ディムブンイ 1', 's101'], ['ディムブンイ1', 's101'], ['t101', 's101']
  ];

  /* 비교용 정규화 — 공백·이모지·문장부호를 지우고 소문자로.
   *  한글·영문·라틴 확장(베트남어)·태국어·가나·한자만 남깁니다. */
  function normName(s) {
    var t = String(s == null ? '' : s).toLowerCase();
    var out = '';
    for (var i = 0; i < t.length; i++) {
      var ch = t.charAt(i);
      if (/[0-9a-z\\u00c0-\\u024f\\u0e00-\\u0e7f\\u3040-\\u30ff\\u3400-\\u4dbf\\u4e00-\\u9fff\\uac00-\\ud7a3]/.test(ch)) out += ch;
    }
    return out;
  }

  /* 이름 → 칭호 id (한국어 이름을 먼저, 그다음 9개국어 순서) */
  var REV = {};
  function revAdd(name, id) {
    var k = normName(name);
    if (k && !REV[k]) REV[k] = id;
  }
  Object.keys(NAMES).forEach(function (id) { revAdd(NAMES[id][0], id); });
  for (var li = 1; li < LANGS.length; li++) {
    Object.keys(NAMES).forEach(function (id) { revAdd(NAMES[id][li], id); });
  }
  ALIAS.forEach(function (p) { revAdd(p[0], p[1]); });

  var ID_RE = /^(?:t\\d{3}|s101|W\\d{2})$/;

  /* 저장된 값 → 칭호 id ('t101' 은 's101' 하나로) */
  function idOf(raw) {
    var v = String(raw == null ? '' : raw).trim();
    if (v === 't101') v = 's101';
    if (ID_RE.test(v)) return v;
    return REV[normName(v)] || '';
  }

  /* 칭호 id → 그 언어의 이름 (표에 없으면 한국어 → 빈 값) */
  function name(id, lang) {
    var row = NAMES[id];
    if (!row) return '';
    var i = LANGS.indexOf(String(lang || 'ko'));
    if (i < 0) i = 0;
    return row[i] || row[0] || '';
  }

  /* 저장된 칭호(레코드) → 지금 언어의 배지 문구
   *   rec = { titleId, title }  (서버 랭킹 한 줄 또는 이 기기의 badge)
   *   · titleId 가 있으면 그 칭호의 이모지 + 지금 언어 이름
   *   · 이름만 있으면 역매칭으로 ID 를 찾아 같은 방식으로
   *   · 표에 없는 문구는 저장된 그대로 (닉네임·자유 텍스트 보호) */
  function label(rec, lang) {
    if (!rec || typeof rec !== 'object') return typeof rec === 'string' ? rec : '';
    var raw = String(rec.title == null ? '' : rec.title);
    var id = idOf(rec.titleId) || idOf(raw);
    if (!id) return raw;
    var nm = name(id, lang);
    if (!nm) return raw;
    var em = EMOJI[id] || '';
    return (em ? em + ' ' : '') + nm;
  }

  global.DKT_L10N = {
    LANGS: LANGS,
    name: name,
    idOf: idOf,
    label: label,
    norm: normName,
    count: Object.keys(NAMES).length
  };
})(window);
`;

fs.writeFileSync(OUT, header, 'utf8');
console.log('wrote ' + path.relative(APP, OUT) + ' · 칭호 ' + rows.length + '종 × ' + LANGS.length + '개국어');
if (missing.length) console.log('⚠ 번역이 없는 칭호: ' + missing.join(', '));
