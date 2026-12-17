/* 타 팀 프로 선수 계정 표 — '같은 판에 잡힌 프로' 를 오탐 없이 찾기 위한 기준값
 *
 * 원칙
 *  - Riot ID(gameName#tagLine)를 정확히 적어 둔 계정만 씁니다. 닉네임 일부 일치 같은 추측 매칭은 하지 않습니다.
 *  - 매칭은 두 가지 방식 모두 '정확 일치' 입니다.
 *      1) 끝난 경기: 참가자의 riotIdGameName#riotIdTagline 를 이 표와 그대로 비교 (API 호출 없음)
 *      2) 인게임: 이 표의 계정으로 PUUID 를 미리 받아 두고 참가자 PUUID 와 비교
 *  - PUUID 는 Riot 키마다 다르게 암호화되므로 캐시 키에 키 지문(KEY_FP)을 넣습니다. 키를 바꾸면 자동으로 다시 받습니다.
 *  - 계정을 못 찾으면(닉네임 변경·404) 그 선수만 조용히 빠집니다. 잘못 표시되는 일은 없습니다.
 *  - 호출량을 아끼려고 한 요청에서 최대 PRO_BUDGET 개만 새로 조회하고, 나머지는 다음 요청에서 이어서 채웁니다.
 *
 * 출처: 2026-11-27 JJANG.GG 프로게이머 솔랭 목록(현역 57명 · 팀·포지션·Riot ID)과
 *       각 선수 공개 프로필(위키백과·Sheep Esports)에 같은 아이디가 적힌 것을 함께 확인했습니다.
 *       2026-11-29 기준 2027 LCK 스토브리그 팀 이동을 반영했습니다
 *       (연합뉴스 11-29 · JJANG.GG 스토브리그 현황판 11-29 10:47 · LCK PULSE 11-29 18:01 · 구단 공식 발표).
 *       공식 발표가 없는 선수는 추측하지 않고 team: 'FA' 로 둡니다(듀로 · 리헨즈).
 *       라이프는 2027 시즌 HLE 코치로 남아 팀 표기는 HLE 그대로입니다.
 *       명단은 api/_lib/pros.js 한 곳만 고치면 앱·검증·문서에 모두 반영됩니다.
 *       2026-12-06 GEN 정글 샤벨(Sharvel#1102) 추가 — 같은 판에 잡히면 GEN 정글로 배지가 뜨도록.
 *       2026-12-06 v3.39.0 — 2027 LCK 1군(타 팀 24명) + 주력 부계정 5개 + LCK CL 20계정을 추가했습니다.
 *       조사 원문: downloads/dk-signal/pros-update-2026-12-06.md (op.gg 프로 배지 · jjang.gg · forfeit · ko.lol)
 *       근거가 엇갈리는 4명(표식·듀로 새 ID·빈첸조·노아)은 오탐을 막기 위해 넣지 않았습니다.
 *       2026-12-17 — DRX 정글 루시드 부계정 KRX Lucid#0128 추가(OP.GG·JJANG.GG 프로 배지 확인).
 */
const { PLAYERS } = require('./players');

const PRO_BUDGET = 4;      /* 한 요청에서 새로 조회할 계정 수 */
const INDEX_TTL = 2592000; /* 30일 */
const MISS_TTL = 86400;    /* 못 찾은 계정은 24시간 동안 다시 조회하지 않음 */

const PROS = [
  { slug: 'faker',     nameKo: '페이커',   name: 'Faker',     team: 'T1',    role: 'MIDDLE',    riotId: 'Hide on bush#KR1' },
  { slug: 'oner',      nameKo: '오너',     name: 'Oner',      team: 'T1',    role: 'JUNGLE',    riotId: '오 너#111' },
  { slug: 'keria',     nameKo: '케리아',   name: 'Keria',     team: 'T1',    role: 'UTILITY',   riotId: 'keria#zxcv' },
  { slug: 'peyz',      nameKo: '페이즈',   name: 'Peyz',      team: 'T1',    role: 'BOTTOM',    riotId: 'Peyz#KR11' },
  { slug: 'chovy',     nameKo: '쵸비',     name: 'Chovy',     team: 'GEN',   role: 'MIDDLE',    riotId: '허거덩#0303' },
  { slug: 'kiin',      nameKo: '기인',     name: 'Kiin',      team: 'HLE',   role: 'TOP',       riotId: 'kiin#KR1' },
  { slug: 'canyon',    nameKo: '캐니언',   name: 'Canyon',    team: 'HLE',   role: 'JUNGLE',    riotId: 'JUGKlNG#kr' },
  { slug: 'ruler',     nameKo: '룰러',     name: 'Ruler',     team: 'GEN',   role: 'BOTTOM',    riotId: '강 철#샤 넬' },
  { slug: 'sharvel',   nameKo: '샤벨',     name: 'Sharvel',   team: 'GEN',   role: 'JUNGLE',    riotId: 'Sharvel#1102' },
  { slug: 'duro',      nameKo: '듀로',     name: 'Duro',      team: 'DRX',   role: 'UTILITY',   riotId: 'Duro#Gen' },
  { slug: 'gumayusi',  nameKo: '구마유시', name: 'Gumayusi',  team: 'HLE',   role: 'BOTTOM',    riotId: 'HLE Gumayusi#0298' },
  { slug: 'zeus',      nameKo: '제우스',   name: 'Zeus',      team: 'T1',   role: 'TOP',       riotId: 'Athene#lll' },
  { slug: 'zeka',      nameKo: '제카',     name: 'Zeka',      team: 'HLE',   role: 'MIDDLE',    riotId: 'suis#kr7' },
  { slug: 'life',      nameKo: '라이프',   name: 'Life',      team: 'HLE',   role: 'UTILITY',   riotId: '홍부장#표지섭' },
  { slug: 'bdd',       nameKo: '비디디',   name: 'Bdd',       team: 'KT',    role: 'MIDDLE',    riotId: '메탈가루몬#0509' },
  { slug: 'perfect',   nameKo: '퍼펙트',   name: 'PerfecT',   team: 'KT',    role: 'TOP',       riotId: 'PerfecT#132' },
  { slug: 'cuzz',      nameKo: '커즈',     name: 'Cuzz',      team: 'DNS',   role: 'JUNGLE',    riotId: 'Cuzz#KR1' },
  { slug: 'pyosik',    nameKo: '표식',     name: 'Pyosik',    team: 'NS',   role: 'JUNGLE',    riotId: 'DNS Pyosik#KR2' },
  { slug: 'kingen',    nameKo: '킹겐',     name: 'Kingen',    team: 'NS',    role: 'TOP',       riotId: 'Kingen#KR1' },
  { slug: 'lehends',   nameKo: '리헨즈',   name: 'Lehends',   team: 'FA',    role: 'UTILITY',   riotId: 'Lehends#KR1' },
  { slug: 'teddy',     nameKo: '테디',     name: 'Teddy',     team: 'BRO',   role: 'BOTTOM',    riotId: 'Teddy#sss' },
  { slug: 'casting',   nameKo: '캐스팅',   name: 'Casting',   team: 'BRO',   role: 'TOP',       riotId: 'Casting#KR11' },

  /* ===== v3.39.0 · 2027 LCK 1군 (타 팀 41명) =====
   * 출처: 2026-12-06 조사(downloads/dk-signal/pros-update-2026-12-06.md) — op.gg 프로 배지(OP)가
   *       해당 선수로 나오는 계정만 넣었습니다. 아래 다섯은 근거가 엇갈리거나 이적 후 개명으로 404 라
   *       오탐을 막기 위해 넣지 않았습니다: 표식(Pyosik) · 듀로의 새 ID · 빈첸조(Vincenzo) · 노아(Noah).
   *       (듀로는 기존 행의 team 만 DRX 로 고쳐 두었고, Duro#Gen 은 404 라 조용히 건너뜁니다.) */
  { slug: 'siwoo',     nameKo: '시우',     name: 'Siwoo',     team: 'GEN',  role: 'TOP',      riotId: 'TOPKING#asd' },
  { slug: 'cloud',     nameKo: '클라우드', name: 'Cloud',     team: 'GEN',  role: 'UTILITY',  riotId: 'GEN 구름#KR3' },
  { slug: 'career',    nameKo: '커리어',   name: 'Career',    team: 'HLE',  role: 'UTILITY',  riotId: '팽도리#1015' },
  { slug: 'raptor',    nameKo: '랩터',     name: 'Raptor',    team: 'KT',   role: 'JUNGLE',   riotId: 'Raptor#KR123' },
  { slug: 'taeyoon',   nameKo: '태윤',     name: 'Taeyoon',   team: 'KT',   role: 'BOTTOM',   riotId: '태유니#K T' },
  { slug: 'kellin',    nameKo: '켈린',     name: 'Kellin',    team: 'KT',   role: 'UTILITY',  riotId: '댕청잇#KR123' },
  { slug: 'calix',     nameKo: '칼릭스',   name: 'Calix',     team: 'NS',   role: 'MIDDLE',   riotId: '겨 울#눈이펑' },
  { slug: 'deft',      nameKo: '데프트',   name: 'Deft',      team: 'NS',   role: 'BOTTOM',   riotId: 'Deft#8366' },
  { slug: 'andil',     nameKo: '안딜',     name: 'Andil',     team: 'NS',   role: 'UTILITY',  riotId: '안녕하시렵니까#신 사' },
  { slug: 'gideon',    nameKo: '기드온',   name: 'GIDEON',    team: 'BRO',  role: 'JUNGLE',   riotId: 'GIDEON#KR2' },
  { slug: 'roamer',    nameKo: '로머',     name: 'Roamer',    team: 'BRO',  role: 'MIDDLE',   riotId: '우 맨#who' },
  { slug: 'setab',     nameKo: '세탭',     name: 'SeTab',     team: 'BRO',  role: 'MIDDLE',   riotId: 'SeTab#123' },
  { slug: 'namgung',   nameKo: '남궁',     name: 'Namgung',   team: 'BRO',  role: 'UTILITY',  riotId: 'Atleti#777' },
  { slug: 'dudu',      nameKo: '두두',     name: 'DuDu',      team: 'DNS',  role: 'TOP',      riotId: '따봉 람머스#KR1' },
  { slug: 'ucal',      nameKo: '유칼',     name: 'Ucal',      team: 'DNS',  role: 'MIDDLE',   riotId: 'DNS Ucal#2027' },
  { slug: 'deokdam',   nameKo: '덕담',     name: 'deokdam',   team: 'DNS',  role: 'BOTTOM',   riotId: '졸리다#잠온당' },
  { slug: 'bluffing',  nameKo: '블러핑',   name: 'Bluffing',  team: 'DNS',  role: 'UTILITY',  riotId: 'Bluffing#1207' },
  { slug: 'thanatos',  nameKo: '타나토스', name: 'Thanatos',  team: 'BNK',  role: 'TOP',      riotId: 'BFX Thanatos#TOP' },
  { slug: 'vicla',     nameKo: '빅라',     name: 'VicLa',     team: 'BNK',  role: 'MIDDLE',   riotId: '대광 #God' },
  { slug: 'quantum',   nameKo: '퀀텀',     name: 'Quantum',   team: 'BNK',  role: 'UTILITY',  riotId: 'BFX Quantum#KR 1' },
  { slug: 'haetae',    nameKo: '해태',     name: 'Haetae',    team: 'DRX',  role: 'TOP',      riotId: '해 태#KRX' },
  { slug: 'lucid',     nameKo: '루시드',   name: 'Lucid',     team: 'DRX',  role: 'JUNGLE',   riotId: '너무재미있겠다#KR1' },
  /* 2026-12-17 — 루시드 주력 부계정. OP.GG·JJANG.GG 프로 배지로 확인(KRX Lucid#0128).
   * 쇼메이커 솔랭 정글(리신)에서 이 계정이 빠져 '프로' 배지가 안 떴습니다. */
  { slug: 'lucid',     nameKo: '루시드',   name: 'Lucid',     team: 'DRX',  role: 'JUNGLE',   riotId: 'KRX Lucid#0128' },
  { slug: 'scout',     nameKo: '스카웃',   name: 'Scout',     team: 'DRX',  role: 'MIDDLE',   riotId: '미북이#KR1' },
  { slug: 'viper',     nameKo: '바이퍼',   name: 'Viper',     team: 'DRX',  role: 'BOTTOM',   riotId: 'Blue#KR33' },

  /* ===== v3.39.0 · 주력 부계정 5개 (모두 op.gg 프로 배지 확인) =====
   * 기존 본계정 행은 404 가 아니라 살아 있으므로 지우지 않고 함께 감시합니다(같은 판 적중률 목적). */
  { slug: 'gumayusi2', nameKo: '구마유시', name: 'Gumayusi',  team: 'HLE',  role: 'BOTTOM',   riotId: 'thsorre#2830' },
  { slug: 'bdd2',      nameKo: '비디디',   name: 'Bdd',       team: 'KT',   role: 'MIDDLE',   riotId: '파피몬#1111' },
  { slug: 'perfect2',  nameKo: '퍼펙트',   name: 'PerfecT',   team: 'KT',   role: 'TOP',      riotId: '돌이요#흙이요' },
  { slug: 'zeka2',     nameKo: '제카',     name: 'Zeka',      team: 'HLE',  role: 'MIDDLE',   riotId: 'Kiruru#kr7' },
  { slug: 'viper2',    nameKo: '바이퍼',   name: 'Viper',     team: 'DRX',  role: 'BOTTOM',   riotId: 'Bot01#KR1' },

  /* ===== v3.39.0 · LCK CL(2군) 확인된 계정 20개 (수아 님: "프로라 뜨면 다 띄워주면 좋을것같아") =====
   * 출처: op.gg 프로 관전 목록(2026-12-06). 포지션은 근거가 없어 비워 둡니다.
   * 2026-12-07 수아 님 — 1군과 헷갈리지 않게 팀을 '2군 팀명 + CL' 로 표기하고(DRX CL · T1 CL …),
   *   한글 이름을 한국 팬들이 부르는 표기로 채웠습니다(레이지필 · 주한 · 얼라이브 …).
   *   샤벨(Sharvel#1102)은 2027 GEN 1군 주전 정글(구단 공식 11-24 · Canyon 대체)이라 team 'GEN' 그대로입니다. */
  { slug: 'lazyfeel',  nameKo: '레이지필', name: 'LazyFeel',  team: 'DRX CL',  role: '',         riotId: 'LazyFeel#KR7' },
  { slug: 'juhan',     nameKo: '주한', name: 'Juhan',     team: 'DRX CL',  role: '',         riotId: 'Juhana#1111' },
  { slug: 'alive',     nameKo: '얼라이브', name: 'Alive',     team: 'DRX CL',  role: '',         riotId: 'Alive#ALE' },
  { slug: 'minous',    nameKo: '미노스', name: 'Minous',    team: 'DRX CL',  role: '',         riotId: 'Minous#KR3' },
  { slug: 'berr',      nameKo: '베르', name: 'Berr',      team: 'BNK CL',  role: '',         riotId: 'BerrGod#KR3' },
  { slug: 'lancer',    nameKo: '랜서', name: 'Lancer',    team: 'BNK CL',  role: '',         riotId: '왕 담#귀 신' },
  { slug: 'nonnein',   nameKo: '논네인', name: 'nonnein',   team: 'BRO CL',  role: '',         riotId: 'BRO nonnein#0320' },
  { slug: 'pullbae',   nameKo: '풀배', name: 'Pullbae',   team: 'BRO CL',  role: '',         riotId: '풀북이#123' },
  { slug: 'junu',      nameKo: '주누', name: 'Junu',      team: 'DNS CL',  role: '',         riotId: 'REDYE#2008' },
  { slug: 'hwichan',   nameKo: '휘찬', name: 'Hwichan',   team: 'KT CL',   role: '',         riotId: 'Wonderwall#mid' },
  { slug: 'youngjae',  nameKo: '영재', name: 'YoungJae',  team: 'KT CL',   role: '',         riotId: '안 오면 죽을게#1116' },
  { slug: 'fenrir',    nameKo: '펜리르', name: 'FenRir',    team: 'KT CL',   role: '',         riotId: 'F0e6N2r4iR#KR24' },
  { slug: 'ophelia',   nameKo: '오펠리아', name: 'Ophelia',   team: 'GEN CL',  role: '',         riotId: 'dONOtfeAR#1101' },
  { slug: 'toye',      nameKo: '토예', name: 'Toye',      team: 'GEN CL',  role: '',         riotId: '따개비루#Toye' },
  { slug: 'crow',      nameKo: '크로우', name: 'Crow',      team: 'T1 CL',   role: '',         riotId: 'Crow#crow9' },
  { slug: 'painter',   nameKo: '페인터', name: 'Painter',   team: 'T1 CL',   role: '',         riotId: 'T1 Painter#KR3' },
  { slug: 'eclipse',   nameKo: '이클립스', name: 'Eclipse',   team: 'T1 CL',   role: '',         riotId: 'T1 Eclipse#2009' },
  { slug: 'guardian',  nameKo: '가디언', name: 'Guardian',  team: 'T1 CL',   role: '',         riotId: 'T1 Guardian#KR3' },
  { slug: 'pyeonsik',  nameKo: '편식', name: 'Pyeonsik',  team: 'HLE CL',  role: '',         riotId: '편민기#편민기' },
  { slug: 'loki',      nameKo: '로키', name: 'Loki',      team: 'HLE CL',  role: '',         riotId: 'Loki#zxc' }
];

function normId(riotId) {
  return String(riotId || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

/* Riot ID 정확 일치 표 — 끝난 경기 참가자 비교에 씁니다. */
const PRO_BY_RIOTID = (function () {
  const map = {};
  PROS.forEach(function (p) { map[normId(p.riotId)] = p; });
  return map;
})();

function proForRiotId(gameName, tagLine) {
  if (!gameName || !tagLine) return null;
  return PRO_BY_RIOTID[normId(gameName + '#' + tagLine)] || null;
}

/* DK 5인 PUUID 표 (이미 /api/solo 가 받아 둔 값) — 인게임 참가자와 비교용 */
function dkPuuidMap(players) {
  const map = {};
  (players || []).forEach(function (p) {
    if (p && p.key && p.puuid) map[p.puuid] = p;
  });
  return map;
}

const KEY_FP = require('crypto').createHash('sha256')
  .update(process.env.RIOT_API_KEY || 'none').digest('hex').slice(0, 10);

function indexKey() { return 'dk:pros:puuid:' + KEY_FP; }

/* PUUID 표를 읽고, 비어 있는 계정을 조금씩 채웁니다.
 *   { byPuuid: {puuid: pro}, byRiotId: {normId: puuid}, resolved, total, missing }
 * store·riot 가 없거나 실패해도 던지지 않습니다 — 매칭만 비게 됩니다. */
async function loadProIndex(store, riot, budget) {
  const out = { byPuuid: {}, byRiotId: {}, resolved: 0, total: PROS.length, missing: [] };
  let saved = null;
  try { saved = await store.getJSON(indexKey()); } catch (e) { saved = null; }
  const map = (saved && saved.byRiotId && typeof saved.byRiotId === 'object') ? saved.byRiotId : {};
  const miss = (saved && saved.miss && typeof saved.miss === 'object') ? saved.miss : {};
  const now = Date.now();

  if (!riot || !riot.hasKey || !riot.hasKey()) {
    build(out, map);
    return out;
  }

  const allow = typeof budget === 'number' ? budget : PRO_BUDGET;
  let tries = 0;
  for (let i = 0; i < PROS.length; i++) {
    const p = PROS[i];
    const key = normId(p.riotId);
    if (map[key]) continue;
    if (miss[key] && now - Date.parse(miss[key]) < MISS_TTL * 1000) continue; /* 최근에 못 찾은 계정 */
    if (tries >= allow) break;
    tries++;
    try {
      const puuid = await riot.accountPuuid(p.riotId);
      if (puuid) map[key] = puuid;
    } catch (e) {
      /* 닉네임 변경·404 — 24시간 뒤에 다시 시도합니다. 한도 초과면 이번 요청은 멉춥니다. */
      if (e && e.status === 429) break;
      miss[key] = new Date().toISOString();
    }
  }
  if (tries) {
    try { await store.setJSON(indexKey(), { byRiotId: map, miss: miss, savedAt: new Date().toISOString() }, INDEX_TTL); } catch (e) {}
  }
  build(out, map);
  return out;
}

function build(out, map) {
  PROS.forEach(function (p) {
    const puuid = map[normId(p.riotId)];
    if (!puuid) { out.missing.push(p.slug); return; }
    out.byRiotId[normId(p.riotId)] = puuid;
    out.byPuuid[puuid] = p;
    out.resolved++;
  });
}

function proForPuuid(index, puuid) {
  if (!index || !index.byPuuid || !puuid) return null;
  return index.byPuuid[puuid] || null;
}

module.exports = {
  PROS, PRO_BUDGET, proForRiotId, proForPuuid, dkPuuidMap, loadProIndex,
  dkKeys: function () { return PLAYERS.map(function (p) { return p.key; }); }
};
