/* 딮기 시그널 · 5인 계정 정의 (서버 함수 공용)
 * 클라이언트의 data.js 와 같은 순서·키를 씁니다. 계정이 바뀌면 여기와 data.js 를 함께 고쳐 주세요.
 *
 * stations: 라이브 방송 상태를 확인할 방송국 ID (2026-11-27 SOOP·CHZZK 공개 API 로 확인)
 *   - soop   : chapi.sooplive.co.kr/api/{id}/station 의 station.user_id
 *   - chzzk  : api.chzzk.naver.com/polling/v2/channels/{id}/live-status 의 채널 ID
 *   DK 는 SOOP 과 파트너십(2026~2028)을 맺고 있어 SOOP 방송국이 확인된 선수는 SOOP 를 먼저 봅니다.
 *
 * accounts (v3.27.0): 선수 1명이 쓰는 본계정·부계정 전부입니다.
 *   - 2026-12-03 조사(handoffs/🔍-dk-5인-프로-부계정-전수-조사/accounts-report.md)에서
 *     OP.GG Pro 배지 · ko.lol · forfeit · JJANG.GG 를 직접 열어 확인한 24계정(KR 15 · NA 6 · EUW 3)만 넣었습니다.
 *   - role   : 'main' | 'alt' — 화면에 '부계정 · Smash#KR2' 처럼 붙는 역할입니다.
 *              스매쉬는 지금 쓰는 계정(Smash#KR2)이 OP.GG 프로 등록 계정(DK Smash#KR7)의 부계정이라 alt 입니다.
 *   - active : 지금 쓰는 계정(티어·전적 카드에 그리는 계정). 선수마다 정확히 1개.
 *   - region : 'KR' | 'NA' | 'EUW' — Riot 플랫폼(kr/na1/euw1)과 라우팅(asia/americas/europe)을 고르는 값.
 *   - ranked : 랭크 기록이 있는 계정인지(없으면 언랭크 부계정). 수집 주기를 나누는 기준입니다.
 *   - tier/lp: 마지막으로 확인한 값(화면의 '다른 계정' 목록에 씁니다 · 서버가 실시간으로 덮어쓰지 않음)
 *
 * Riot 호출 주기(bands)는 accounts.js 에서 정합니다.
 *   A = active(5계정 · 매분) / B = KR 랭크 부계정(매분) / C = 해외·언랭크(라운드로빈)
 */
const PLAYERS = [
  {
    key: 'doran', nameKo: '도란', pos: 'TOP', posKo: '탑', riotId: '어리고싶다#KR1',
    /* v3.39.0 푸시 다국어 — 화면(data.js pName)과 같은 표기 */
    names: { ko: '도란', en: 'Doran', ja: 'Doran', zh: 'Doran', tw: 'Doran', vi: 'Doran', es: 'Doran', pt: 'Doran', th: 'Doran', id: 'Doran' },
    accounts: [
      { riotId: '어리고싶다#KR1', role: 'main', region: 'KR', ranked: true, active: true, tier: '마스터', lp: '55 LP' },
      { riotId: '123123123213213#KR1', role: 'alt', region: 'KR', ranked: false, tier: '언랭크', lp: '' },
      { riotId: '2633831929956160#KR1', role: 'alt', region: 'KR', ranked: false, tier: '언랭크', lp: '' },
      { riotId: 'buriburii#1234', role: 'alt', region: 'NA', ranked: true, tier: '다이아몬드 1', lp: '75 LP' },
      { riotId: 'HLE TOP#1234', role: 'alt', region: 'EUW', ranked: false, tier: '언랭크', lp: '' }
    ],
    stations: { soop: 'choi15778', chzzk: '20e11539e1afa21fc959dd3f4ff2332c' }
  },
  {
    key: 'kanavi', nameKo: '카나비', pos: 'JUNGLE', posKo: '정글', riotId: 'Black#294',
    names: { ko: '카나비', en: 'Kanavi', ja: 'Kanavi', zh: 'Kanavi', tw: 'Kanavi', vi: 'Kanavi', es: 'Kanavi', pt: 'Kanavi', th: 'Kanavi', id: 'Kanavi' },
    accounts: [
      { riotId: 'Black#294', role: 'main', region: 'KR', ranked: true, active: true, tier: '마스터', lp: '5 LP' },
      { riotId: 'vinaka#KR1', role: 'alt', region: 'KR', ranked: true, tier: '다이아몬드 2', lp: '75 LP' },
      { riotId: '38801035del#KR1', role: 'alt', region: 'KR', ranked: false, tier: '언랭크', lp: '' },
      { riotId: 'lqslqslqslqs#KR1', role: 'alt', region: 'KR', ranked: false, tier: '언랭크', lp: '' },
      { riotId: '95360218del#KR1', role: 'alt', region: 'KR', ranked: false, tier: '언랭크', lp: '' },
      { riotId: 'Lillie#397', role: 'alt', region: 'NA', ranked: true, tier: '다이아몬드 1', lp: '75 LP' },
      { riotId: 'alltimesleepy#NA1', role: 'alt', region: 'NA', ranked: false, tier: '언랭크', lp: '' },
      { riotId: 'srcrd#EUW', role: 'alt', region: 'EUW', ranked: false, tier: '언랭크', lp: '' }
    ],
    stations: { soop: 'kanavi27', chzzk: 'e351edbd85f1ebf4eb975c21179a4c43' }
  },
  {
    key: 'showmaker', nameKo: '쇼메이커', pos: 'MIDDLE', posKo: '미드', riotId: 'DK ShowMaker#KR1',
    names: { ko: '쇼메이커', en: 'ShowMaker', ja: 'ShowMaker', zh: 'ShowMaker', tw: 'ShowMaker', vi: 'ShowMaker', es: 'ShowMaker', pt: 'ShowMaker', th: 'ShowMaker', id: 'ShowMaker' },
    /* 2026-12-07 수아 님 확인 — 쇼메이커의 대표 계정은 MIDKING#asd 가 아니라 DK ShowMaker#KR1
     * (OP.GG 686판 · 매 시즌 챌린저 · DEEPLOL 1번 계정). MIDKING#asd 는 추가(부계정)입니다. */
    accounts: [
      { riotId: 'DK ShowMaker#KR1', role: 'main', region: 'KR', ranked: true, active: true, tier: '다이아몬드 1', lp: '55 LP' },
      { riotId: 'MIDKING#asd', role: 'alt', region: 'KR', ranked: true, tier: '다이아몬드 1', lp: '75 LP' },
      { riotId: 'DWG KIA#KR1', role: 'alt', region: 'KR', ranked: true, tier: '에메랄드 1', lp: '75 LP' },
      { riotId: 'Sonny Hayes#722', role: 'alt', region: 'NA', ranked: true, tier: '다이아몬드 1', lp: '75 LP' }
    ],
    stations: { soop: 'showmakerr', chzzk: '07a040b24eb497dc36c31d82bc06ccc2' }
  },
  {
    key: 'smash', nameKo: '스매쉬', pos: 'BOTTOM', posKo: '원딜', riotId: 'Smash#KR2',
    names: { ko: '스매쉬', en: 'Smash', ja: 'Smash', zh: 'Smash', tw: 'Smash', vi: 'Smash', es: 'Smash', pt: 'Smash', th: 'Smash', id: 'Smash' },
    accounts: [
      { riotId: 'Smash#KR2', role: 'alt', region: 'KR', ranked: true, active: true, tier: '마스터', lp: '350 LP' },
      { riotId: 'DK Smash#KR7', role: 'main', region: 'KR', ranked: true, tier: '다이아몬드 1', lp: '75 LP' },
      { riotId: '사옥 지박령#KR4', role: 'alt', region: 'KR', ranked: false, tier: '언랭크', lp: '' },
      { riotId: '123321#KR12', role: 'alt', region: 'NA', ranked: true, tier: '마스터', lp: '427 LP' }
    ],
    stations: { soop: 'tlsrmawo', chzzk: '44aa27b0df5175323fac934acdff1ed5' }
  },
  {
    key: 'delight', nameKo: '딜라이트', pos: 'SUPPORT', posKo: '서폿', riotId: '죽각딜#KR02',
    names: { ko: '딜라이트', en: 'Delight', ja: 'Delight', zh: 'Delight', tw: 'Delight', vi: 'Delight', es: 'Delight', pt: 'Delight', th: 'Delight', id: 'Delight' },
    accounts: [
      { riotId: '죽각딜#KR02', role: 'main', region: 'KR', ranked: true, active: true, tier: '다이아몬드 1', lp: '75 LP' },
      { riotId: '2026sup1#111', role: 'alt', region: 'NA', ranked: true, tier: '다이아몬드 1', lp: '75 LP' },
      { riotId: 'Delight11#kor', role: 'alt', region: 'EUW', ranked: false, tier: '언랭크', lp: '' }
    ],
    stations: { soop: 'nieh14', chzzk: '59dd654778e3d0b64f3ed06baece805d' }
  }
];

const POS_KO = {
  TOP: '탑', JUNGLE: '정글', MIDDLE: '미드', BOTTOM: '원딜', UTILITY: '서폿',
  MID: '미드', ADC: '원딜', SUPPORT: '서폿'
};

const TIER_KO = {
  IRON: '아이언', BRONZE: '브론즈', SILVER: '실버', GOLD: '골드', PLATINUM: '플래티넘',
  EMERALD: '에메랄드', DIAMOND: '다이아몬드', MASTER: '마스터', GRANDMASTER: '그랜드마스터', CHALLENGER: '챌린저'
};

function splitRiotId(riotId) {
  const i = String(riotId).lastIndexOf('#');
  return { gameName: String(riotId).slice(0, i), tagLine: String(riotId).slice(i + 1) };
}

function byKey(key) {
  for (let i = 0; i < PLAYERS.length; i++) if (PLAYERS[i].key === key) return PLAYERS[i];
  return null;
}

/* 지금 쓰는 계정(active) — 없으면 첫 번째. */
function activeAccount(player) {
  if (!player) return null;
  const list = player.accounts || [];
  for (let i = 0; i < list.length; i++) if (list[i].active) return list[i];
  return list[0] || null;
}

/* 수집 주기 묶음 — A: 지금 쓰는 계정 / B: KR 랭크 부계정 / C: 해외·언랭크 */
function bandOf(account) {
  if (!account) return 'C';
  if (account.active) return 'A';
  if (account.region === 'KR' && account.ranked) return 'B';
  return 'C';
}

/* 24계정을 선수 정보와 함께 펼칩니다. */
function allAccounts() {
  const out = [];
  PLAYERS.forEach(function (p) {
    (p.accounts || []).forEach(function (a) {
      out.push({
        key: p.key, playerKey: p.key, nameKo: p.nameKo, posKo: p.posKo,
        riotId: a.riotId, role: a.role, region: a.region, ranked: !!a.ranked,
        active: !!a.active, tier: a.tier || '', lp: a.lp || '',
        band: bandOf(a)
      });
    });
  });
  return out;
}

function byRiotId(riotId) {
  const id = String(riotId || '');
  const list = allAccounts();
  for (let i = 0; i < list.length; i++) if (list[i].riotId === id) return list[i];
  return null;
}

module.exports = {
  PLAYERS, POS_KO, TIER_KO, splitRiotId, byKey,
  activeAccount, bandOf, allAccounts, byRiotId
};
