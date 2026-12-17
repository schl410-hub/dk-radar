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
 *       2026-12-17 — KRX 정글 루시드 부계정 KRX Lucid#0128 추가(OP.GG·JJANG.GG 프로 배지 확인).
 *       2026-12-17 v3.67.22 — 1군 죽은 ID 4개 교체(듀로·표식·해태·제우스) · BNK 1군 빈첸조 추가 ·
 *       '주누'(REDYE#2008)를 실제 소유자 '플립'(DNS Flip#2008)으로 정정 · 라이프를 'HLE 코치'로 구분 ·
 *       2027 LCK CL 2군 계정 22개 추가(OP.GG 실시간 티어 변동의 팀·선수 라벨로 3박자 확인).
 *       조사 원문: handoffs/🔍-프로-선수-솔랭-계정-명단-전수-점검/findings.md
 *       3군(아카데미)은 공개 로스터·계정 근거가 없어 넣지 않았습니다(추측 금지).
 *       2026-12-17 v3.67.23 — 구단 표기가 KRX 로 바뀌어 팀 표기를 1군 'KRX' · 2군 'KRX CL' 로 통일했습니다
 *       (이전 표기 DRX · DRX CL). 기록실의 과거 경력 팀명 'DRX (DragonX)' 는 그대로 둡니다.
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
  /* 2026-12-17 — 구 Duro#Gen 은 404. OP.GG 팀·선수 라벨([Duro])로 확인한 새 ID. */
  { slug: 'duro',      nameKo: '듀로',     name: 'Duro',      team: 'KRX',   role: 'UTILITY',   riotId: 'KRX DURO#0204' },
  { slug: 'gumayusi',  nameKo: '구마유시', name: 'Gumayusi',  team: 'HLE',   role: 'BOTTOM',    riotId: 'HLE Gumayusi#0298' },
  /* 2026-12-17 — 구 Athene#lll 은 지금 Lv20·프로 배지 없음(다른 사용자). Zeus#IlI 로 교체(전적 377승327패 일치). */
  { slug: 'zeus',      nameKo: '제우스',   name: 'Zeus',      team: 'T1',    role: 'TOP',       riotId: 'Zeus#IlI' },
  { slug: 'zeka',      nameKo: '제카',     name: 'Zeka',      team: 'HLE',   role: 'MIDDLE',    riotId: 'suis#kr7' },
  /* 2026-12-17 — 라이프는 2027 HLE '코치'. 팀 표기에 역할을 붙여 1군 서폿처럼 읽히지 않게 합니다. */
  { slug: 'life',      nameKo: '라이프',   name: 'Life',      team: 'HLE 코치', role: 'COACH',   riotId: '홍부장#표지섭' },
  { slug: 'bdd',       nameKo: '비디디',   name: 'Bdd',       team: 'KT',    role: 'MIDDLE',    riotId: '메탈가루몬#0509' },
  { slug: 'perfect',   nameKo: '퍼펙트',   name: 'PerfecT',   team: 'KT',    role: 'TOP',       riotId: 'PerfecT#132' },
  { slug: 'cuzz',      nameKo: '커즈',     name: 'Cuzz',      team: 'DNS',   role: 'JUNGLE',    riotId: 'Cuzz#KR1' },
  /* 2026-12-17 — 구 DNS Pyosik#KR2 는 404. Nongshim Red Force [Pyosik] 라벨로 확인한 현재 ID. */
  { slug: 'pyosik',    nameKo: '표식',     name: 'Pyosik',    team: 'NS',    role: 'JUNGLE',    riotId: 'Pyosik#KR3' },
  { slug: 'kingen',    nameKo: '킹겐',     name: 'Kingen',    team: 'NS',    role: 'TOP',       riotId: 'Kingen#KR1' },
  { slug: 'lehends',   nameKo: '리헨즈',   name: 'Lehends',   team: 'FA',    role: 'UTILITY',   riotId: 'Lehends#KR1' },
  { slug: 'teddy',     nameKo: '테디',     name: 'Teddy',     team: 'BRO',   role: 'BOTTOM',    riotId: 'Teddy#sss' },
  { slug: 'casting',   nameKo: '캐스팅',   name: 'Casting',   team: 'BRO',   role: 'TOP',       riotId: 'Casting#KR11' },

  /* ===== v3.39.0 · 2027 LCK 1군 (타 팀 41명) =====
   * 출처: 2026-12-06 조사(downloads/dk-signal/pros-update-2026-12-06.md) — op.gg 프로 배지(OP)가
   *       해당 선수로 나오는 계정만 넣었습니다. 그때 근거가 엇갈려 비워 둔 표식·듀로 새 ID·빈첸조는
   *       2026-12-17 OP.GG 팀·선수 라벨로 확인해 채웠습니다(위 표식·듀로 행 + 아래 빈첸조 행).
   *       노아(Noah)는 아직 프로 배지가 없어 소유 미확인이라 넣지 않았습니다. */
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
  /* 2026-12-17 — 구 '해 태#KRX' 는 404(태그가 #KR02 로 바뀜). OP.GG 팀·선수 라벨([Haetae]) 확인. */
  { slug: 'haetae',    nameKo: '해태',     name: 'Haetae',    team: 'KRX',  role: 'TOP',      riotId: 'KRX 해태#KR02' },
  /* 2026-12-17 — 2027 BNK FEARX 1군 정글. 12-06엔 소유 미확인이었으나 오늘 팀 라벨까지 확인(챌린저 1,979LP). */
  { slug: 'vincenzo',  nameKo: '빈첸조',   name: 'Vincenzo',  team: 'BNK',  role: 'JUNGLE',   riotId: '적토성산#kr4' },
  { slug: 'lucid',     nameKo: '루시드',   name: 'Lucid',     team: 'KRX',  role: 'JUNGLE',   riotId: '너무재미있겠다#KR1' },
  /* 2026-12-17 — 루시드 주력 부계정. OP.GG·JJANG.GG 프로 배지로 확인(KRX Lucid#0128).
   * 쇼메이커 솔랭 정글(리신)에서 이 계정이 빠져 '프로' 배지가 안 떴습니다. */
  { slug: 'lucid2',    nameKo: '루시드',   name: 'Lucid',     team: 'KRX',  role: 'JUNGLE',   riotId: 'KRX Lucid#0128' },
  { slug: 'scout',     nameKo: '스카웃',   name: 'Scout',     team: 'KRX',  role: 'MIDDLE',   riotId: '미북이#KR1' },
  { slug: 'viper',     nameKo: '바이퍼',   name: 'Viper',     team: 'KRX',  role: 'BOTTOM',   riotId: 'Blue#KR33' },

  /* ===== v3.39.0 · 주력 부계정 5개 (모두 op.gg 프로 배지 확인) =====
   * 기존 본계정 행은 404 가 아니라 살아 있으므로 지우지 않고 함께 감시합니다(같은 판 적중률 목적). */
  { slug: 'gumayusi2', nameKo: '구마유시', name: 'Gumayusi',  team: 'HLE',  role: 'BOTTOM',   riotId: 'thsorre#2830' },
  { slug: 'bdd2',      nameKo: '비디디',   name: 'Bdd',       team: 'KT',   role: 'MIDDLE',   riotId: '파피몬#1111' },
  { slug: 'perfect2',  nameKo: '퍼펙트',   name: 'PerfecT',   team: 'KT',   role: 'TOP',      riotId: '돌이요#흙이요' },
  { slug: 'zeka2',     nameKo: '제카',     name: 'Zeka',      team: 'HLE',  role: 'MIDDLE',   riotId: 'Kiruru#kr7' },
  { slug: 'viper2',    nameKo: '바이퍼',   name: 'Viper',     team: 'KRX',  role: 'BOTTOM',   riotId: 'Bot01#KR1' },

  /* ===== v3.39.0 · LCK CL(2군) 확인된 계정 (수아 님: "프로라 뜨면 다 띄워주면 좋을것같아") =====
   * 출처: op.gg 프로 관전 목록(2026-12-06) + 2026-12-17 OP.GG 실시간 티어 변동의 팀·선수 라벨.
   * 2026-12-07 수아 님 — 1군과 헷갈리지 않게 팀을 '2군 팀명 + CL' 로 표기하고(KRX CL · T1 CL …),
   *   한글 이름을 한국 팬들이 부르는 표기로 채웠습니다(레이지필 · 주한 · 얼라이브 …).
   *   샤벨(Sharvel#1102)은 2027 GEN 1군 주전 정글(구단 공식 11-24 · Canyon 대체)이라 team 'GEN' 그대로입니다.
   * 2026-12-17 v3.67.22 — 2027 LCK CL 계정 22개 추가(계정·팀·선수를 OP.GG 한 화면에서 동시 확인).
   *   포지션은 확인된 곳만 채우고, 한글 표기는 잠정(팬 표기 확인 남음)입니다.
   *   아래 넷은 2027 CL 로스터에 이름이 없어(계약 만료·미정 추정) 소속을 단정하지 않습니다:
   *   toye · ophelia(GEN CL) · pullbae(BRO CL) · youngjae(KT CL) — 계정은 살아 있어 감시는 유지합니다.
   *   Sylvie(#77777)는 프로 배지는 있으나 팀 라벨이 없어 'KT CL' 로 단정하지 않고 넣지 않았습니다. */

  /* ── DK Challengers ─────────────────────────────────────────── */
  { slug: 'rahel',     nameKo: '라헬',   name: 'Rahel',     team: 'DK CL',   role: '',         riotId: 'Rahel#111' },
  { slug: 'bible',     nameKo: '바이블', name: 'Bible',     team: 'DK CL',   role: '',         riotId: '새우팔이소년#0206' },
  { slug: 'jaehyuk',   nameKo: '재혁',   name: 'Jaehyuk',   team: 'DK CL',   role: 'TOP',      riotId: '차가운코끼리#KR0' },
  { slug: 'solid',     nameKo: '솔리드', name: 'Solid',     team: 'DK CL',   role: 'JUNGLE',   riotId: 'DK Solid#마 산' },

  /* ── T1 Esports Academy ─────────────────────────────────────── */
  { slug: 'crow',      nameKo: '크로우', name: 'Crow',      team: 'T1 CL',   role: 'MIDDLE',   riotId: 'Crow#crow9' },
  { slug: 'painter',   nameKo: '페인터', name: 'Painter',   team: 'T1 CL',   role: 'JUNGLE',   riotId: 'T1 Painter#KR3' },
  { slug: 'eclipse',   nameKo: '이클립스', name: 'Eclipse',   team: 'T1 CL',   role: 'BOTTOM',   riotId: 'T1 Eclipse#2009' },
  { slug: 'guardian',  nameKo: '가디언', name: 'Guardian',  team: 'T1 CL',   role: 'TOP',      riotId: 'T1 Guardian#KR3' },
  { slug: 'aether',    nameKo: '에테르', name: 'Aether',    team: 'T1 CL',   role: 'UTILITY',  riotId: 'T1 Aether#KR33' },
  { slug: 'solbon',    nameKo: '솔본',   name: 'Solbon',    team: 'T1 CL',   role: 'MIDDLE',   riotId: 'T1 Solbon#KR6' },
  { slug: 'cypher',    nameKo: '사이퍼', name: 'Cypher',    team: 'T1 CL',   role: '',         riotId: 'Cypher#2144' },

  /* ── KRX Challengers ────────────────────────────────────────── */
  { slug: 'lazyfeel',  nameKo: '레이지필', name: 'LazyFeel',  team: 'KRX CL',  role: 'BOTTOM',   riotId: 'LazyFeel#KR7' },
  { slug: 'juhan',     nameKo: '주한',   name: 'Juhan',     team: 'KRX CL',  role: '',         riotId: 'Juhana#1111' },
  { slug: 'alive',     nameKo: '얼라이브', name: 'Alive',     team: 'KRX CL',  role: '',         riotId: 'Alive#ALE' },
  { slug: 'minous',    nameKo: '미노스', name: 'Minous',    team: 'KRX CL',  role: '',         riotId: 'Minous#KR3' },
  { slug: 'akaje',     nameKo: '아카제', name: 'AKaJe',     team: 'KRX CL',  role: 'MIDDLE',   riotId: 'KRX 리마인#까엉TV' },

  /* ── DN SOOPers Challengers ─────────────────────────────────── */
  /* 2026-12-17 — 구 'junu'(REDYE#2008)는 소유자가 Junu가 아니라 Flip 으로 확인(DN SOOPers Challengers [Flip]). */
  { slug: 'flip',      nameKo: '플립',   name: 'Flip',      team: 'DNS CL',  role: '',         riotId: 'DNS Flip#2008' },
  { slug: 'soft',      nameKo: '소프트', name: 'Soft',      team: 'DNS CL',  role: 'JUNGLE',   riotId: 'XiaoHuaSheng#kr8' },
  { slug: 'carim',     nameKo: '카림',   name: 'Carim',     team: 'DNS CL',  role: 'JUNGLE',   riotId: 'DNS Carim#0409' },
  { slug: 'jinbeom',   nameKo: '진범',   name: 'Jinbeom',   team: 'DNS CL',  role: 'BOTTOM',   riotId: 'moeb#0703' },
  { slug: 'luon',      nameKo: '루온',   name: 'Luon',      team: 'DNS CL',  role: '',         riotId: 'Luon#11111' },

  /* ── HANJIN BRION Challengers ───────────────────────────────── */
  { slug: 'nonnein',   nameKo: '논네인', name: 'nonnein',   team: 'BRO CL',  role: 'TOP',      riotId: 'BRO nonnein#0320' },
  { slug: 'pullbae',   nameKo: '풀배',   name: 'Pullbae',   team: 'BRO CL',  role: '',         riotId: '풀북이#123' },
  { slug: 'idea',      nameKo: '아이디어', name: 'IDEA',      team: 'BRO CL',  role: 'JUNGLE',   riotId: 'I SHINE#xxx' },

  /* ── BNK FEARX Youth ────────────────────────────────────────── */
  { slug: 'berr',      nameKo: '베르',   name: 'Berr',      team: 'BNK CL',  role: 'UTILITY',  riotId: 'BerrGod#KR3' },
  { slug: 'lancer',    nameKo: '랜서',   name: 'Lancer',    team: 'BNK CL',  role: 'TOP',      riotId: '왕 담#귀 신' },
  { slug: 'ivory',     nameKo: '아이보리', name: 'Ivory',     team: 'BNK CL',  role: 'MIDDLE',   riotId: 'Ivory#1012' },

  /* ── Nongshim Esports Academy ───────────────────────────────── */
  { slug: 'lucy',      nameKo: '루시',   name: 'Lucy',      team: 'NS CL',   role: 'BOTTOM',   riotId: 'almond joy#KR3' },
  { slug: 'pollu',     nameKo: '폴루',   name: 'Pollu',     team: 'NS CL',   role: 'UTILITY',  riotId: 'Pollu#0107' },
  { slug: 'kemish',    nameKo: '케미시', name: 'Kemish',    team: 'NS CL',   role: 'MIDDLE',   riotId: 'NS Kemish#77777' },

  /* ── Hanwha Life Esports Challengers ────────────────────────── */
  { slug: 'pyeonsik',  nameKo: '편식',   name: 'Pyeonsik',  team: 'HLE CL',  role: '',         riotId: '편민기#편민기' },
  { slug: 'loki',      nameKo: '로키',   name: 'Loki',      team: 'HLE CL',  role: '',         riotId: 'Loki#zxc' },
  { slug: 'jackal',    nameKo: '재칼',   name: 'Jackal',    team: 'HLE CL',  role: 'JUNGLE',   riotId: 'haerin#하이린' },
  { slug: 'way',       nameKo: '웨이',   name: 'Way',       team: 'HLE CL',  role: '',         riotId: 'Way#꼬마몬' },
  { slug: 'hailstone', nameKo: '헤일스톤', name: 'Hailstone', team: 'HLE CL',  role: '',         riotId: 'Hle#2007' },
  { slug: 'panther',   nameKo: '팬서',   name: 'Panther',   team: 'HLE CL',  role: 'TOP',      riotId: 'HLE 팬서#KR1' },

  /* ── KT Rolster Challengers ─────────────────────────────────── */
  { slug: 'hwichan',   nameKo: '휘찬',   name: 'Hwichan',   team: 'KT CL',   role: 'MIDDLE',   riotId: 'Wonderwall#mid' },
  { slug: 'youngjae',  nameKo: '영재',   name: 'YoungJae',  team: 'KT CL',   role: '',         riotId: '안 오면 죽을게#1116' },
  { slug: 'fenrir',    nameKo: '펜리르', name: 'FenRir',    team: 'KT CL',   role: 'BOTTOM',   riotId: 'F0e6N2r4iR#KR24' },

  /* ── Gen.G Global Academy — 2027 로스터 전원 미정, 이 계정만 팀 라벨 확인 ── */
  { slug: 'ophelia',   nameKo: '오펠리아', name: 'Ophelia',   team: 'GEN CL',  role: '',         riotId: 'dONOtfeAR#1101' },
  { slug: 'toye',      nameKo: '토예',   name: 'Toye',      team: 'GEN CL',  role: '',         riotId: '따개비루#Toye' },
  { slug: 'dooly',     nameKo: '둘리',   name: 'Dooly',     team: 'GEN CL',  role: '',         riotId: '이름 사이 공백#xxx' }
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
