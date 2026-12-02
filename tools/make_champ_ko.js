/* 챔피언 한국어 이름 표를 만듭니다 — 푸시 알림 제목에 '아지르'처럼 한국어 챔피언 이름을 쓰기 위해서입니다.
 *
 *   node tools/make_champ_ko.js
 *
 * 데이터 출처는 이미 저장소에 있는 data.js 의 `CHAMPIONS`(10개국어, 첫 칸이 한국어)이고,
 * 숫자 id → 영문 키는 api/_lib/champions.js 의 CHAMPION_BY_ID 를 그대로 씁니다.
 * 결과: api/_lib/champ-ko.js (CHAMPION_KO_BY_ID · CHAMPION_KO · championKo)
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'api', '_lib', 'champ-ko.js');

function loadChampions() {
  const src = fs.readFileSync(path.join(ROOT, 'data.js'), 'utf8');
  const start = src.indexOf('const CHAMPIONS = {');
  if (start < 0) throw new Error('data.js 에서 CHAMPIONS 를 찾지 못했습니다');
  const end = src.indexOf('\n};', start);
  if (end < 0) throw new Error('CHAMPIONS 블록 끝을 찾지 못했습니다');
  const block = src.slice(start + 'const CHAMPIONS = '.length, end + 2); /* 끝의 ';' 는 뺍니다 */
  /* eslint-disable no-new-func */
  return new Function('return (' + block + ');')();
}

function jsTable(name, map, note) {
  const keys = Object.keys(map).sort(function (a, b) {
    const na = Number(a);
    const nb = Number(b);
    if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
    return a < b ? -1 : a > b ? 1 : 0;
  });
  const rows = keys.map(function (k) {
    const key = /^\d+$/.test(k) ? k : "'" + k.replace(/'/g, "\\'") + "'";
    return '  ' + key + ": '" + String(map[k]).replace(/'/g, "\\'") + "'";
  });
  return '/* ' + note + ' */\nconst ' + name + ' = {\n' + rows.join(',\n') + '\n};\n';
}

const champions = loadChampions();
const { CHAMPION_BY_ID, VERSION } = require(path.join(ROOT, 'api', '_lib', 'champions.js'));

const byName = {};
Object.keys(champions).forEach(function (en) {
  const row = champions[en];
  if (Array.isArray(row) && row[0]) byName[en] = row[0];
});

const byId = {};
Object.keys(CHAMPION_BY_ID).forEach(function (id) {
  const en = CHAMPION_BY_ID[id];
  if (byName[en]) byId[id] = byName[en];
});

const out =
  '/* 챔피언 한국어 이름 표 (Data Dragon ' + VERSION + ' 기준 id · data.js CHAMPIONS 한국어 칸) — tools/make_champ_ko.js 로 생성\n' +
  ' * 푸시 알림 제목을 \'🔴 스매쉬 · 아지르 · 칼바람 게임 시작!\' 처럼 한국어로 쓰기 위한 서버 표입니다.\n' +
  ' * 못 찾으면 넘겨받은 이름을 그대로 돌려줍니다(영어 이름이 그대로 나갈 수 있음).\n' +
  ' * 이 파일은 손으로 고치지 말고 tools/make_champ_ko.js 를 다시 돌려 주세요. */\n\n' +
  jsTable('CHAMPION_KO_BY_ID', byId, '숫자 id → 한국어 챔피언 이름') + '\n' +
  jsTable('CHAMPION_KO', byName, '영문 키 → 한국어 챔피언 이름') + '\n' +
  'function championKo(id, name) {\n' +
  '  const byIdHit = CHAMPION_KO_BY_ID[id];\n' +
  "  if (byIdHit) return byIdHit;\n" +
  "  const s = String(name == null ? '' : name).trim();\n" +
  '  if (CHAMPION_KO[s]) return CHAMPION_KO[s];\n' +
  '  const key = s.replace(/[^A-Za-z0-9]/g, \'\');\n' +
  '  return CHAMPION_KO[key] || s;\n' +
  '}\n\n' +
  'module.exports = { CHAMPION_KO_BY_ID, CHAMPION_KO, championKo };\n';

fs.writeFileSync(OUT, out);
console.log('wrote ' + path.relative(ROOT, OUT) + ' · id ' + Object.keys(byId).length +
  ' · name ' + Object.keys(byName).length);
