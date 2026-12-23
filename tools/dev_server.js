/* 로컬 개발·검증 서버: 정적 파일 + /api/* (Vercel 없이 같은 코드를 그대로 실행)
 *
 *   node tools/dev_server.js            # 실제 LoL Esports API 호출
 *   DK_FIXTURE=none node tools/dev_server.js   # 공식 일정 고정(다음 경기 없음)
 *   DK_FIXTURE=next node tools/dev_server.js   # 공식 일정 고정(다음 경기 있음)
 *
 * 검증(tools/verify.py)은 이 서버를 8765 포트로 띄워 놓고 실행합니다.
 */
const http = require('http');
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');

const root = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 8765);
const FIXTURE = process.env.DK_FIXTURE || 'live';
const FIXTURE_DIR = path.join(__dirname, 'fixtures');

/* ---- 고정된 공식 일정을 쓰고 싶을 때 fetch 를 갈아끼웁니다 ---- */
if (FIXTURE !== 'live') {
  const realFetch = global.fetch;
  global.fetch = async function (url, opts) {
    const u = String(url);
    if (u.indexOf('esports-api.lolesports.com') > -1 && u.indexOf('getSchedule') > -1) {
      const file = path.join(FIXTURE_DIR, 'schedule-' + FIXTURE + '.json');
      const body = fs.readFileSync(file, 'utf8');
      return new Response(body, { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return realFetch(url, opts);
  };
}

/* E2E 전용 — 바깥 번역 API 를 부를 수 없는 환경에서 홈 FAN CHEER 번역 줄을 검증합니다.
 *  DK_E2E_TRANSLATE=1 일 때만 켜지고(메모리 저장소·로컬 서버 전용), 실제 번역 함수·캐시 경로는 그대로 탑니다. */
if (process.env.DK_E2E_TRANSLATE === '1') {
  const baseFetch = global.fetch;
  /* v3.67.47 — usable() 의 받는 언어 문자 확인(ko=한글 · zh/tw=한자)을 E2E 스텁도 통과하도록
   *  대상 언어 글자를 한 조각 붙입니다(예전엔 ko·zh·tw 대상이면 스텁 결과가 문자 검사에서 걸러졌습니다). */
  const E2E_FILL = { ko: ' 번역', zh: ' 翻译', tw: ' 翻譯' };
  global.fetch = async function (url, opts) {
    const u = String(url);
    /* v3.49.1 — 가사 번역은 MyMemory 를 1차로 부릅니다(응답 모양이 다릅니다). */
    if (u.indexOf('api.mymemory.translated.net') > -1) {
      let q = '', tl = 'ko';
      try { const p = new URL(u).searchParams; q = p.get('q') || ''; tl = (p.get('langpair') || 'ko|ko').split('|')[1]; } catch (e) {}
      const body = JSON.stringify({
        responseData: { translatedText: '[E2E ' + tl + '] ' + q + (E2E_FILL[tl] || ''), match: 1 },
        responseStatus: 200, quotaFinished: false
      });
      return new Response(body, { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (u.indexOf('translate.googleapis.com') > -1 || u.indexOf('clients5.google.com') > -1) {
      let q = '', tl = 'ko';
      try { const p = new URL(u).searchParams; q = p.get('q') || ''; tl = p.get('tl') || (p.get('langpair') || 'ko|ko').split('|')[1]; } catch (e) {}
      const t2 = '[E2E ' + tl + '] ' + q + (E2E_FILL[tl] || '');
      const body = JSON.stringify([[[t2, q, null, null, 1]]]);
      return new Response(body, { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return baseFetch(url, opts);
  };
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8'
};

const HANDLERS = {
  '/api/official': require('../api/official'),
  '/api/match': require('../api/match'),
  '/api/solo': require('../api/solo'),
  '/api/config': require('../api/config'),
  '/api/subscribe': require('../api/subscribe'),
  '/api/check': require('../api/check'),
  '/api/live': require('../api/live'),
  '/api/dk-youtube': require('../api/dk-youtube'),
  '/api/notices': require('../api/notices'),
  '/api/pop': require('../api/pop'),
  '/api/cheer': require('../api/cheer'),
  '/api/ticketing': require('../api/ticketing')
};

/* DK_MATCH_FIXTURE=1: 실제 API 대신 tools/fixtures/match-detail.json 을 돌려줍니다.
 * 검증(verify_match.py)이 네트워크 상태와 상관없이 같은 화면을 보게 하려는 것입니다. */
if (process.env.DK_MATCH_FIXTURE === '1') {
  const body = fs.readFileSync(path.join(FIXTURE_DIR, 'match-detail.json'), 'utf8');
  HANDLERS['/api/match'] = function (req, res) {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(body);
  };
}

/* DK_SOLO_FIXTURE=1: Riot 키 없이도 솔로랭크 화면을 같은 모습으로 검증합니다.
 *  - /api/solo            → tools/fixtures/solo-live.json (실제 응답을 떠 둔 것)
 *  - /api/solo?detail=    → tools/fixtures/match-v5-solo.json 을 서버 코드로 정리한 10명 상세
 *  - /api/solo?player=    → tools/fixtures/solo-more.json (더 보기 +5판 · start=10 이면 끝) */
if (process.env.DK_SOLO_FIXTURE === '1') {
  const solodetail = require('../api/_lib/solodetail');
  const { proForRiotId } = require('../api/_lib/pros');
  const soloLive = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, 'solo-live.json'), 'utf8'));
  const rawMatch = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, 'match-v5-solo.json'), 'utf8'));
  const moreRows = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, 'solo-more.json'), 'utf8')).matches;
  const dkMap = { 'puuid-doran-fixture-0001': 'doran', 'puuid-kanavi-fixture-0002': 'kanavi' };
  const detail = solodetail.decorate(solodetail.normalize(rawMatch), dkMap, proForRiotId);
  detail.d = '11.27.'; detail.t = '03:24';
  HANDLERS['/api/solo'] = function (req, res) {
    const u = new URL(req.url || '/api/solo', 'http://127.0.0.1');
    let body;
    if (u.searchParams.get('detail')) body = Object.assign({ ok: true, source: 'riot', servedFrom: 'fixture' }, detail);
    else if (u.searchParams.get('player')) {
      const start = Number(u.searchParams.get('start') || 0);
      body = start >= 10
        ? { ok: true, source: 'riot', player: u.searchParams.get('player'), start: start, count: 5, matches: [], hasMore: false }
        : { ok: true, source: 'riot', player: u.searchParams.get('player'), start: start, count: 5, matches: moreRows, hasMore: true };
    } else body = soloLive;
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  };
}

/* DK_SOLO_DIR=<dir>: 라이브에서 떠 둔 응답 파일로 /api/solo 를 그대로 재생합니다.
 *   <dir>/solo-all.json          → /api/solo (5인 목록 · 매치업 포함)
 *   <dir>/detail-<matchId>.json  → /api/solo?detail=<matchId> (그 판 10명 상세)
 *   <dir>/more-<player>.json     → /api/solo?player=<key> (없으면 hasMore:false)
 * 실제 화면을 네트워크 없이 같은 데이터로 다시 보기 위한 검증용입니다. */
if (process.env.DK_SOLO_DIR) {
  const dir = path.resolve(process.env.DK_SOLO_DIR);
  const readJson = function (file) { return JSON.parse(fs.readFileSync(file, 'utf8')); };
  HANDLERS['/api/solo'] = function (req, res) {
    const u = new URL(req.url || '/api/solo', 'http://127.0.0.1');
    const detailId = u.searchParams.get('detail');
    const playerKey = u.searchParams.get('player');
    let body;
    if (detailId) {
      const file = path.join(dir, 'detail-' + detailId + '.json');
      body = fs.existsSync(file)
        ? readJson(file)
        : { ok: false, source: 'fixture', matchId: detailId, error: '이 판의 상세를 받아오지 못했어요.' };
    } else if (playerKey) {
      const all = readJson(path.join(dir, 'solo-all.json'));
      const row = (all.players || []).filter(function (p) { return p.key === playerKey; })[0] || {};
      body = { ok: true, source: 'riot', player: playerKey, start: 0, count: (row.matches || []).length, matches: row.matches || [], hasMore: false };
    } else {
      body = readJson(path.join(dir, 'solo-all.json'));
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    /* DK_INGAME_FAKE 처럼 응답을 한 번 손보는 래퍼가 res.send 를 감싸고 있으면 그쪽으로 보냅니다. */
    return typeof res.send === 'function' ? res.send(JSON.stringify(body)) : res.end(JSON.stringify(body));
  };
}

/* DK_LIVE_FAKE=1: 실제 방송이 없을 때도 라이브 배지 UI 를 검증할 수 있게 가짜 상태를 돌려줍니다. */
if (process.env.DK_LIVE_FAKE === '1' || process.env.DK_LIVE_FAKE === 'off') {
  HANDLERS['/api/live'] = function (req, res) {
    var players = {};
    ['doran', 'kanavi', 'showmaker', 'smash', 'delight'].forEach(function (k) { players[k] = { key: k, live: false }; });
    if (process.env.DK_LIVE_FAKE === '1') {
      players.doran = {
        key: 'doran', nameKo: '도란', live: true, platform: 'soop', station: 'choi15778',
        title: '솔랭 빠짐없이 갑니다', viewers: 4820,
        startedAt: new Date(Date.now() - (1 * 3600 + 42 * 60 + 8) * 1000).toISOString(),
        thumb: 'https://i.ytimg.com/vi/o1E-pxEdRw8/maxresdefault.jpg',
        category: '리그 오브 레전드',
        url: 'https://ch.sooplive.co.kr/choi15778'
      };
      players.delight = {
        key: 'delight', nameKo: '딜라이트', live: true, platform: 'chzzk', station: '59dd654778e3d0b64f3ed06baece805d',
        title: 'DK Delight · 랭크', viewers: 540, startedAt: new Date(Date.now() - 32 * 60 * 1000).toISOString(),
        thumb: 'https://i.ytimg.com/vi/yfC5vSjiJos/maxresdefault.jpg',
        category: '리그 오브 레전드',
        url: 'https://chzzk.naver.com/59dd654778e3d0b64f3ed06baece805d'
      };
    }
    var body = { ok: true, at: new Date().toISOString(), servedFrom: 'fake', liveCount: players.doran.live ? 2 : 0, players: players };
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  };
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname.split('?')[0]);
  if (rel === '/' || rel === '') rel = '/index.html';
  const file = path.join(root, rel);
  if (!file.startsWith(root)) { res.writeHead(403); return res.end('forbidden'); }
  fs.stat(file, function (err, stat) {
    if (err || !stat.isFile()) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

/* DK_INGAME_FAKE=1: 실제 인게임이 없을 때도 '게임 중' 배지·시트·매치업 UI 를 검증할 수 있게
 * /api/solo 응답에 가짜 liveGames · matchups · tag 를 끼워 넣습니다. (응답 본문만 손봅니다) */
function fakeIngame(data) {
  if (!data || !Array.isArray(data.players) || data.players.length !== 5) return;
  const now = Date.now();
  const start = now - 13 * 60000;
  const p = function (championId, champion, spell1, spell2, teamId, who, me) {
    return { championId: championId, champion: champion, spell1Id: 4, spell1: spell1, spell2Id: 12, spell2: spell2, teamId: teamId, me: !!me, who: who || null };
  };
  const alleyA = p(157, 'Yasuo', 'Flash', 'Teleport', 100,
    { kind: 'dk', key: 'doran', nameKo: '도란', mine: true }, true);
  /* 핵심 룬·보조 룬 계열 (홈 카드 히어로의 '룬 2') — 실제 Spectator-V5 perks 모양 */
  alleyA.perks = { style: 8000, subStyle: 8400, keystone: 8010, sub: 8446 };
  const alleyB = p(64, 'LeeSin', 'Flash', 'Smite', 100, { kind: 'dk', key: 'kanavi', nameKo: '카나비' });
  const proAlly = p(268, 'Azir', 'Flash', 'Ignite', 100, { kind: 'pro', slug: 'faker', name: 'Faker', nameKo: '페이커', team: 'T1', role: 'MIDDLE' });
  const proEnemy = p(103, 'Ahri', 'Flash', 'Ignite', 200, { kind: 'pro', slug: 'chovy', name: 'Chovy', nameKo: '쵸비', team: 'GEN', role: 'MIDDLE' });
  const rival = p(55, 'Katarina', 'Flash', 'Ignite', 200, { kind: 'dk', key: 'showmaker', nameKo: '쇼메이커' });
  /* 적군 정글 프로 — 홈 인게임 카드의 '맞라인 상대'를 알아볼 수 있는 경우를 검증하려고 넣었습니다.
   * (도란=탑은 적군에 탑 프로가 없어 '적군 5인', 카나비=정글이 같은 포지션 프로를 만나 'vs 니달리') */
  const proEnemyJg = p(60, 'Nidalee', 'Flash', 'Smite', 200, { kind: 'pro', slug: 'peanut', name: 'Peanut', nameKo: '피넛', team: 'HLE', role: 'JUNGLE' });
  const anon = function (id, champ, team) { return p(id, champ, 'Flash', 'Heal', team, null); };

  const game = {
    playerKey: 'doran',
    gameId: 99112233,
    gameStartTime: start,
    gameLength: 780,
    queueId: 420,
    queueKey: 'solo',
    mode: 'CLASSIC',
    me: { key: 'doran', teamId: 100, championId: 157, champion: 'Yasuo', spell1: 'Flash', spell2: 'Teleport', perks: { style: 8000, subStyle: 8400, keystone: 8010, sub: 8446 } },
    teams: [
      { teamId: 100, side: 'blue', players: [alleyA, alleyB, proAlly, anon(17, 'Teemo', 100), anon(99, 'Lux', 100)] },
      { teamId: 200, side: 'red', players: [rival, proEnemy, anon(22, 'Ashe', 200), anon(89, 'Leona', 200), proEnemyJg] }
    ],
    dk: {
      allies: [{ key: 'kanavi', nameKo: '카나비', champion: 'LeeSin' }],
      enemies: [{ key: 'showmaker', nameKo: '쇼메이커', champion: 'Katarina' }]
    },
    pros: [
      { slug: 'faker', name: 'Faker', nameKo: '페이커', team: 'T1', role: 'MIDDLE', ally: true, champion: 'Azir' },
      { slug: 'chovy', name: 'Chovy', nameKo: '쵸비', team: 'GEN', role: 'MIDDLE', ally: false, champion: 'Ahri' },
      { slug: 'peanut', name: 'Peanut', nameKo: '피넛', team: 'HLE', role: 'JUNGLE', ally: false, champion: 'Nidalee' }
    ],
    tags: [
      { type: 'duo', keys: ['doran', 'kanavi'], names: ['도란', '카나비'], ally: true, champion: 'LeeSin' },
      { type: 'rival', keys: ['doran', 'showmaker'], names: ['도란', '쇼메이커'], ally: false, champion: 'Katarina' },
      { type: 'with', keys: ['doran'], names: ['도란'], ally: true, champion: 'Azir', pro: { slug: 'faker', name: 'Faker', nameKo: '페이커', team: 'T1', role: 'MIDDLE' } },
      { type: 'vs', keys: ['doran'], names: ['도란'], ally: false, champion: 'Ahri', pro: { slug: 'chovy', name: 'Chovy', nameKo: '쵸비', team: 'GEN', role: 'MIDDLE' } }
    ]
  };
  const kanaviGame = Object.assign({}, game, {
    playerKey: 'kanavi',
    me: { key: 'kanavi', teamId: 100, championId: 64, champion: 'LeeSin', spell1: 'Flash', spell2: 'Smite', perks: { style: 8000, subStyle: 8300, keystone: 8010, sub: 8347 } }
  });
  data.liveGames = [game, kanaviGame];

  /* 스냅샷 데이터에는 matchId 가 없을 수 있어, 행마다 하나씩 붙여 매치업 배지를 붙입니다. */
  data.players.forEach(function (row) {
    (row.matches || []).forEach(function (m, i) {
      if (!m.matchId) m.matchId = 'fake-' + row.key + '-' + i;
    });
  });
  const firstMatch = function (key) {
    const row = data.players.filter(function (x) { return x.key === key; })[0];
    return row && row.matches && row.matches[0] ? row.matches[0].matchId : null;
  };
  const dMatch = firstMatch('doran');
  const sMatch = firstMatch('smash');
  data.matchups = {};
  if (dMatch) data.matchups[dMatch] = [
    { type: 'duo', keys: ['doran', 'kanavi'], names: ['도란', '카나비'], ally: true, matchId: dMatch },
    { type: 'vs', key: 'doran', name: '도란', pro: { slug: 'chovy', name: 'Chovy', nameKo: '쵸비', team: 'GEN', role: 'MIDDLE' }, ally: false, matchId: dMatch }
  ];
  if (sMatch) data.matchups[sMatch] = [
    { type: 'rival', keys: ['smash', 'showmaker'], names: ['스매쉬', '쇼메이커'], ally: false, matchId: sMatch }
  ];

  data.players.forEach(function (row) {
    row.tag = null;
    if (row.key === 'doran') row.tag = { type: 'rival', keys: ['doran', 'showmaker'], names: ['도란', '쇼메이커'], ally: false, matchId: dMatch };
    if (row.key === 'kanavi') row.tag = { type: 'duo', keys: ['doran', 'kanavi'], names: ['도란', '카나비'], ally: true, matchId: dMatch };
    if (row.key === 'showmaker') row.tag = { type: 'rival', keys: ['doran', 'showmaker'], names: ['도란', '쇼메이커'], ally: false, matchId: dMatch };
    if (row.key === 'smash') row.tag = { type: 'rival', keys: ['smash', 'showmaker'], names: ['스매쉬', '쇼메이커'], ally: false, matchId: sMatch };
    if (row.key === 'doran' || row.key === 'kanavi') {
      const g = row.key === 'doran' ? game : kanaviGame;
      row.inGame = true;
      row.liveGame = {
        gameId: g.gameId, gameStartTime: g.gameStartTime, gameLength: g.gameLength,
        queueKey: g.queueKey, queueId: g.queueId,
        champion: g.me.champion, championId: g.me.championId,
        spell1: g.me.spell1, spell2: g.me.spell2, tags: g.tags
      };
    }
  });
  data.ingameFake = true;
}

if (process.env.DK_INGAME_FAKE === '1') {
  const realSolo = HANDLERS['/api/solo'];
  HANDLERS['/api/solo'] = function (req, res) {
    const realSend = res.send.bind(res);
    res.send = function (body) {
      let out = body;
      if (typeof body === 'string') {
        try {
          const data = JSON.parse(body);
          fakeIngame(data);
          out = JSON.stringify(data);
        } catch (e) { out = body; }
      }
      return realSend(out);
    };
    return realSolo(req, res);
  };
}

/* DK_ALT_FAKE=1 (v3.27.0): 부계정 표시를 실제 화면으로 검증합니다.
 *  - /api/solo 응답의 각 선수에 acct(지금 쓰는 계정)·accounts(전체 계정)를 붙이고,
 *    스매쉬가 부계정 Smash#KR2 로 인게임인 상태(liveGames · tag)를 끼워 넣습니다.
 *  - /api/config 의 지난 알림에 부계정 알림 1건을 넣어 🔔 목록의 '부계정' 배지를 봅니다.
 *  - /api/pop 으로 들어온 비콘을 모아 /__poplog 로 돌려줍니다(팝업 집계가 실제로 나가는지 확인용). */
if (process.env.DK_ALT_FAKE === '1') {
  const { PLAYERS } = require('../api/_lib/players');
  const accountsLib = require('../api/_lib/accounts');
  const popLog = [];

  function decorateAccounts(data) {
    if (!data || !Array.isArray(data.players)) return;
    data.players.forEach(function (row) {
      const src = PLAYERS.filter(function (x) { return x.key === row.key; })[0];
      if (!src) return;
      const act = accountsLib.accountsPayload(src, row.key === 'smash' ? 'Smash#KR2' : '');
      row.acct = { role: row.key === 'smash' ? 'alt' : 'main', riotId: act.filter(function (a) { return a.now; })[0].riotId };
      row.accounts = act;
      row.acctTotal = act.length;
      (row.matches || []).forEach(function (m) { m.acct = row.acct; });
    });
    const smash = data.players.filter(function (x) { return x.key === 'smash'; })[0];
    if (smash) {
      const start = Date.now() - 12 * 60000;
      const mk = function (champ, champId, team, me) {
        return { championId: champId, champion: champ, spell1Id: 4, spell1: 'Flash', spell2Id: 14, spell2: 'Ignite', teamId: team, me: !!me, who: null, perks: null };
      };
      const game = {
        playerKey: 'smash',
        acct: { role: 'alt', riotId: 'Smash#KR2' },
        gameId: 99220001, gameStartTime: start, gameLength: 720,
        queueId: 420, queueKey: 'solo', mode: 'CLASSIC',
        me: { key: 'smash', teamId: 100, championId: 112, champion: 'Viktor', spell1: 'Flash', spell2: 'Ignite',
              perks: { style: 8200, subStyle: 8300, keystone: 8214, sub: 8347 } },
        teams: [
          { teamId: 100, side: 'blue', players: [mk('Viktor', 112, 100, true), mk('LeeSin', 64, 100), mk('Ahri', 103, 100), mk('Ashe', 22, 100), mk('Leona', 89, 100)] },
          { teamId: 200, side: 'red', players: [mk('Gnar', 150, 200), mk('Vi', 254, 200), mk('Azir', 268, 200), mk('Jhin', 202, 200), mk('Rell', 526, 200)] }
        ],
        dk: { allies: [], enemies: [] }, pros: [], tags: []
      };
      data.liveGames = [game];
      smash.inGame = true;
      smash.inGameChamp = 'Viktor';
      smash.liveGame = {
        gameId: game.gameId, gameStartTime: start, gameLength: 720, queueKey: 'solo', queueId: 420,
        champion: 'Viktor', championId: 112, spell1: 'Flash', spell2: 'Ignite', tags: []
      };
    }
    data.altFake = true;
  }

  /* res.end 를 감싸 DK_SOLO_FIXTURE 처럼 res.writeHead+res.end 로 바로 답하는 핸들러까지 잡습니다. */
  function wrapJson(handler, transform) {
    return function (req, res) {
      const realEnd = res.end.bind(res);
      res.end = function (body) {
        let out = body;
        if (typeof body === 'string' && body.charAt(0) === '{') {
          try { const data = JSON.parse(body); transform(data); out = JSON.stringify(data); } catch (e) { out = body; }
        }
        return realEnd(out);
      };
      return handler(req, res);
    };
  }

  HANDLERS['/api/solo'] = wrapJson(HANDLERS['/api/solo'], decorateAccounts);

  HANDLERS['/api/config'] = wrapJson(HANDLERS['/api/config'], function (data) {
          if (data && data.ok) {
            data.notifRecent = [
              { id: 'ingame-smash-alt-77002', at: new Date(Date.now() - 6 * 60000).toISOString(), kind: 'ingame',
                player: 'smash', mode: 'solo', champ: 'Viktor', acct: { role: 'alt', riotId: 'Smash#KR2' },
                title: '🔴 스매쉬 · 빅토르 · 솔로랭크 게임 시작!', body: '솔로랭크 · 원딜 · Smash#KR2', url: './?tab=feed&player=smash' },
              { id: 'solo-doran-1', at: new Date(Date.now() - 40 * 60000).toISOString(), kind: 'solo',
                player: 'doran', mode: 'solo', champ: 'Corki',
                title: '🏁 도란 · 코르키 승리! (6/5/6)', body: '솔로랭크 · 탑 · 24:27', url: './?tab=solo&player=doran' }
            ];
          }
  });

  const realPop = HANDLERS['/api/pop'];
  HANDLERS['/api/pop'] = function (req, res) {
    let raw = '';
    const chunks = [];
    const push = function (c) { chunks.push(c); raw += c; };
    req.on('data', push);
    req.on('end', function () {
      try {
        popLog.push({ at: new Date().toISOString(), contentType: req.headers['content-type'] || '', body: raw });
        global.__dkPopLog = popLog;
      } catch (e) {}
      req.body = raw;
      req.removeListener('data', push);
      res.status = function (code) { res.statusCode = code; return res; };
      res.send = function (b) { res.end(b); return res; };
      Promise.resolve(realPop(req, res)).catch(function () { if (!res.headersSent) res.writeHead(500); res.end('{}'); });
    });
    req.resume();
  };
}

/* DK_NOTIF_FIXTURE=many — v3.47.0 지난 알림(숨김·비우기·복구) e2e 용: 3일치 · 5인 · 여러 종류 15건.
 * 실제 서버에는 없는 테스트 도구입니다(로컬 dev_server 전용). */
function manyNotif() {
  const P = ['doran', 'kanavi', 'showmaker', 'smash', 'delight'];
  const NAME = { doran: '도란', kanavi: '카나비', showmaker: '쇼메이커', smash: '스매쉬', delight: '딜라이트' };
  const out = [];
  const mins = [6, 22, 48, 96, 140, 210, 320, 700, 1180, 1500, 1900, 2600, 2900, 3400, 4100];
  mins.forEach(function (m, i) {
    const p = P[i % 5];
    const slot = i % 4;
    const at = new Date(Date.now() - m * 60000).toISOString();
    if (slot === 0) {
      out.push({ id: 'ig-' + i, at: at, kind: 'ingame', player: p,
        mode: i % 8 === 0 ? 'aram' : 'solo', champ: ['Viktor', 'Corki', 'Azir', 'Jinx', 'Lulu'][i % 5],
        title: '🔴 ' + NAME[p] + ' · 빅토르 · 솔로랭크 게임 시작!', body: '솔로랭크 · ' + NAME[p], url: './?tab=feed&player=' + p });
    } else if (slot === 1) {
      out.push({ id: 'solo-' + i, at: at, kind: 'solo', player: p, mode: 'solo',
        champ: ['Corki', 'Azir', 'Jinx'][i % 3], kda: '6/5/6', win: i % 8 === 1,
        title: '🏁 ' + NAME[p] + ' · 코르키 승리! (6/5/6)', body: '솔로랭크', url: './?tab=solo&player=' + p });
    } else if (slot === 2) {
      out.push({ id: 'live-' + i, at: at, kind: 'live', player: p,
        title: '📺 ' + NAME[p] + ' 선수가 방송을 시작했어요', body: 'SOOP', url: './?tab=feed&player=' + p });
    } else {
      out.push({ id: 'notice-' + i, at: at, kind: 'notice', player: p,
        title: '📢 ' + NAME[p] + ' 선수 새 방송국 공지가 등록됐어요', body: 'SOOP 공지', url: './?tab=official' });
    }
  });
  return out;
}
if (process.env.DK_NOTIF_FIXTURE === 'many') {
  const realConfig = HANDLERS['/api/config'];
  HANDLERS['/api/config'] = function (req, res) {
    const realEnd = res.end.bind(res);
    res.end = function (body) {
      let out = body;
      if (typeof body === 'string' && body.charAt(0) === '{') {
        try {
          const d = JSON.parse(body);
          if (d && d.ok) { d.notifRecent = manyNotif(); out = JSON.stringify(d); }
        } catch (e) { out = body; }
      }
      return realEnd(out);
    };
    return realConfig(req, res);
  };
}

/* DK_SEED=1 — 로컬 E2E 용 날짜 지정 시드. 실제 서버에는 없는 테스트 도구입니다.
 *  POST /__seed  { items:[{ player, nick, text, date, chip, consent, bookType }] }
 *  운영 데이터에 쓰지 않도록 반드시 DK_SEED=1 로만 열립니다(메모리 저장소). */
/* DK_SEED=1 — 로컬 E2E 용 상태 시드. 실제 서버에는 없는 테스트 도구입니다.
 *  POST /__seed/state { key, value }  → store.setJSON(key, value) (메모리 저장소)
 *  예: dk:pushlog(발송 이력) · dk:push-schedule(예약) · dk:stats:daily · dk:subs · dk:admin:log */
if (process.env.DK_SEED === '1') {
  const store2 = require('../api/_lib/store');
  HANDLERS['/__seed/state'] = function (req, res) {
    let raw = '';
    req.on('data', function (c) { raw += c; });
    req.on('end', async function () {
      let body = {};
      try { body = JSON.parse(raw || '{}'); } catch (e) { body = {}; }
      const key = String(body.key || '');
      let out = { ok: false };
      if (key) {
        await store2.setJSON(key, body.value == null ? null : body.value);
        out = { ok: true, key: key };
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(out));
    });
  };
}

if (process.env.DK_SEED === '1') {
  const store = require('../api/_lib/store');
  const cheer = require('../api/_lib/cheer');
  const qlib = require('../api/_lib/questions');
  HANDLERS['/__seed'] = function (req, res) {
    let raw = '';
    req.on('data', function (c) { raw += c; });
    req.on('end', async function () {
      let body = {};
      try { body = JSON.parse(raw || '{}'); } catch (e) { body = {}; }
      const out = [];
      const items = Array.isArray(body.items) ? body.items : [];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const player = String(it.player || 'doran');
        if (!cheer.isPlayer(player)) continue;
        const day = String(it.date || cheer.kstDate());
        const ts = Date.parse(day + 'T' + String(it.time || '12:00:00') + '+09:00');
        const q = qlib.questionOf(day);
        const chip = Number(it.chip) || 0;
        const rec = {
          id: it.id || (crypto.randomBytes(8).toString('hex')),
          player: player, nick: String(it.nick || ''), text: String(it.text || ''),
          lang: String(it.lang || 'ko'), ts: ts, hearts: 0, status: it.status || 'active',
          /* v2.13 — 메시지북 'WEEKLY FAN SONG' 페이지 검수용(개발 시드 전용) */
          kind: it.kind === 'song' ? 'song' : 'cheer',
          song: it.kind === 'song' && it.song ? {
            artist: String(it.song.artist || ''), title: String(it.song.title || ''), reason: String(it.song.reason || '')
          } : null,
          np: it.np ? String(it.np) : null,
          /* v3.64.2 검수용 — 칭호 배지(이름 문자열 · ID) · #태그 */
          tag: it.tag ? String(it.tag) : undefined,
          title: it.title ? String(it.title) : undefined,
          titleId: it.titleId ? String(it.titleId) : undefined,
          badge: it.badge ? String(it.badge) : undefined,
          bookConsent: !!it.consent, bookType: it.consent ? (it.bookType || 'general') : null,
          consentAt: it.consent ? new Date(ts).toISOString() : null,
          dev: 'seed-' + player + '-' + (it.dev || i),
          /* v3.35.0 — 메시지북 안내 버전·사후 철회 상태(검수용) */
          noticeVersion: it.noticeVersion || (it.consent ? 'v3.35' : 'pre-v3.35'),
          bookExclude: it.bookExclude === true,
          opExclude: it.opExclude === true
        };
        if (chip) rec.q = { date: day, no: q.no, chip: chip };
        await store.hset('dk:cheer:h:' + player, rec.id, JSON.stringify(rec));
        await store.zadd('dk:cheer:z:' + player, ts, rec.id);
        await store.zadd('dk:cheer:hot:' + player, 0, rec.id);
        await store.hincrby('dk:cheer:counts', player, 1);
        await store.hincrby('dk:cheer:t:' + cheer.kstDate(ts), player, 1, 3 * 86400);
        if (rec.kind === 'song') await store.hincrby('dk:cheer:songc', player, 1);
        if (chip) {
          await store.hincrby('dk:cheer:qh:' + day, player + ':' + chip, 1);
          await store.hset('dk:cheer:qsnap:' + day, player, JSON.stringify({ no: q.no, key: q.key, ko: qlib.koOf(q.no, cheer.PLAYER_NAME[player], day), at: new Date().toISOString() }));
        }
        out.push(rec.id);
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, ids: out }));
    });
  };
}

const server = http.createServer(function (req, res) {
  const url = new URL(req.url, 'http://127.0.0.1:' + PORT);
  const handler = HANDLERS[url.pathname];
  if (handler) {
    res.status = function (code) { res.statusCode = code; return res; };
    res.send = function (body) { res.end(body); return res; };
    Promise.resolve(handler(req, res)).catch(function (e) {
      console.error('[api error]', req.url, e);
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: String(e && e.message ? e.message : e) }));
    });
    return;
  }
  if (url.pathname === '/__poplog') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(global.__dkPopLog || []));
  }
  if (url.pathname.indexOf('/api/') === 0) {
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ ok: false, error: 'not found' }));
  }
  serveStatic(req, res, req.url);
});

server.listen(PORT, '127.0.0.1', function () {
  console.log('dk-signal dev server → http://127.0.0.1:' + PORT + ' (fixture: ' + FIXTURE + ')');
});
