/* 주간 한정 히든 칭호 — 매주 월요일 20:00(KST) 오픈 · 선착순 50개 (v3.62.0)
 *
 *  규칙 (2026-12-12 수아 님 확정)
 *   · 시즌 1 = 12주(W01~W12). 배포일(2026-12-12)에 1주차가 바로 판매 중으로 열립니다.
 *   · 2주차부터는 다음 주 월요일 20:00(KST)에 열리고, 그 뒤로 매주 월요일 20:00.
 *   · 50개가 나가면 그 주는 마감. 마감 뒤에는 '산 사람'만 이름·번호를 계속 볼 수 있습니다.
 *   · 오픈 전 주차는 이름·이모지를 아예 내려보내지 않습니다(클라이언트 숨김은 우회 가능).
 *
 *  저장 (Upstash)
 *   dkw:s1.W01:n   INCR 카운터 (정확히 50명)
 *   dkw:s1.W01:o   해시 device → 순번(1~50)
 *  읽기는 MGET 1회 + HGET 1회로 끝냅니다(대역폭 절약).
 */
const store = require('./store');

const LIMIT = 50;
const SEASON = 2;   /* v3.62.1 — 12-12 이전 테스트로 나간 W01 카운터를 0부터 다시 시작하려고 시즌을 올렸습니다(키 접두사 dkw:s2.*) */
/* 주차별 전용 핀 (2026-12-12 수아 님 확정) — W02~W06은 선수 5인 핀을 그대로 씁니다.
 *  오픈 전·마감 뒤 미보유 주차에는 pin 경로도 내려보내지 않습니다(이미지 경로로 스포일 가능). */
const PLAYER_PIN = { W02: 'pin-doran', W03: 'pin-kanavi', W04: 'pin-showmaker', W05: 'pin-smash', W06: 'pin-delight' };
const WEEK_PIN = {
  W01: 'wk/w01-ticket', W07: 'wk/w07-rabbit', W08: 'wk/w08-mood',
  W09: 'wk/w09-watch', W10: 'wk/w10-flame', W11: 'wk/w11-goldticket', W12: 'wk/w12-roster'
};
const WEEKS = [
  { id: 'W01', emoji: '🎫', title: '1호 시크릿 티켓', desc: '딮기 시그널 첫 번째 한정판의 주인, 단 50자리' },
  { id: 'W02', emoji: '🌰', title: '시크릿 도토리' },
  { id: 'W03', emoji: '🐺', title: '미드나잇 울프' },
  { id: 'W04', emoji: '⭐', title: '20시의 북극성' },
  { id: 'W05', emoji: '🔫', title: '한 발의 승부' },
  { id: 'W06', emoji: '🪶', title: '라칸의 황금 깃털' },
  { id: 'W07', emoji: '🐰', title: '딮끼 수호단' },
  { id: 'W08', emoji: '💡', title: '딮붕이 점등식' },
  { id: 'W09', emoji: '⏱️', title: '0초대의 전설' },
  { id: 'W10', emoji: '🔥', title: '꺾이지 않는 딮기심' },
  { id: 'W11', emoji: '🎟️', title: '황금 티켓의 주인' },
  { id: 'W12', emoji: '👑', title: '디플러스 로스터 완전체' }
];

/* 시각은 전부 UTC 밀리초로 계산합니다.
 *   W01 오픈 = 2026-12-14(월) 20:00 KST — v3.62.1 정식 첫 오픈
 *   W02 오픈 = 2026-12-21(월) 20:00 KST
 *   W03~     = W02 + 7일씩 */
const W1_OPEN = Date.UTC(2026, 11, 14, 11, 0, 0);          /* 2026-12-14(월) 20:00 KST — 정식 첫 오픈 */
const W2_OPEN = Date.UTC(2026, 11, 21, 11, 0, 0);          /* 2026-12-21(월) 20:00 KST */
const WEEK_MS = 7 * 24 * 3600 * 1000;
const TTL = 400 * 24 * 3600;

function openAt(i) {                 /* i = 0-based */
  if (i === 0) return W1_OPEN;
  return W2_OPEN + (i - 1) * WEEK_MS;
}
function closeAt(i) {
  if (i >= WEEKS.length - 1) return openAt(i) + WEEK_MS;
  return openAt(i + 1);
}
function keyN(i) { return 'dkw:s' + SEASON + '.' + WEEKS[i].id + ':n'; }
function keyO(i) { return 'dkw:s' + SEASON + '.' + WEEKS[i].id + ':o'; }
function curIndex(now) {
  for (let i = WEEKS.length - 1; i >= 0; i--) if (now >= openAt(i)) return i;
  return -1;
}
function hashDevice(s) {
  const str = String(s || '').trim();
  if (!str) return '';
  let h1 = 2166136261, h2 = 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    h1 ^= str.charCodeAt(i); h1 = Math.imul(h1, 16777619) >>> 0;
    h2 = (Math.imul(h2 ^ str.charCodeAt(i), 2246822519) + 1) >>> 0;
  }
  return ('00000000' + h1.toString(16)).slice(-8) + ('00000000' + h2.toString(16)).slice(-8);
}

async function readCounts() {
  const keys = WEEKS.map((w, i) => keyN(i));
  let vals = [];
  try {
    const r = await store.cmd(['MGET'].concat(keys));
    vals = Array.isArray(r) ? r : (r && Array.isArray(r.result) ? r.result : []);
  } catch (e) { vals = []; }
  return WEEKS.map((w, i) => Math.max(0, Math.min(LIMIT, Number(vals[i]) || 0)));
}

async function status(device, nowMs, opts) {
  const now = Number(nowMs) || Date.now();
  const cur = curIndex(now);
  const ownerView = !!(opts && opts.owner);   /* 운영자(수아 님) 미리보기 — 12주 전체 공개 */
  const counts = await readCounts();
  const dk = hashDevice(device);
  let mineSeq = 0;
  if (dk && cur >= 0) {
    try { mineSeq = Number(await store.hget(keyO(cur), dk)) || 0; } catch (e) { mineSeq = 0; }
  }
  const weeks = WEEKS.map((w, i) => {
    const started = cur >= i;              /* 이번 주차까지 시간이 왔는가 */
    const sold = counts[i];
    const out = sold >= LIMIT;
    const owner = (i === cur && mineSeq > 0) || false;
    const reveal = ownerView || owner || (started && !out);
    return {
      id: w.id,
      seq: i,
      state: !started ? (ownerView ? 'preview' : 'lock') : (out ? (owner ? 'mine' : 'soldout') : (i === cur ? 'now' : 'closed')),
      opensAt: openAt(i),
      closesAt: closeAt(i),
      sold,
      remaining: Math.max(0, LIMIT - sold),
      /* 오픈 전·마감 뒤(미보유)에는 이름 자체를 내려보내지 않습니다 */
      title: reveal ? w.title : '',
      emoji: reveal ? w.emoji : '',
      pin: reveal ? (WEEK_PIN[w.id] || PLAYER_PIN[w.id] || 'pin-secret') : '',
      desc: reveal ? (w.desc || '') : '',
      mine: owner ? mineSeq : 0
    };
  });
  return {
    ok: true,
    season: SEASON,
    limit: LIMIT,
    now,
    owner: ownerView,
    current: cur,
    mySeq: cur >= 0 ? mineSeq : 0,
    weeks
  };
}

async function claim(body) {
  const now = Date.now();
  const cur = curIndex(now);
  const want = String(body.week || '').trim().toUpperCase();
  const idx = WEEKS.findIndex(w => w.id === want);
  if (idx < 0) return { ok: false, status: 400, error: 'bad_week' };
  if (idx !== cur) return { ok: false, status: 409, error: idx > cur ? 'not_open' : 'closed' };
  const dk = hashDevice(body.device || body.deviceId);
  if (!dk) return { ok: false, status: 400, error: 'no_device' };
  let prev = 0;
  try { prev = Number(await store.hget(keyO(idx), dk)) || 0; } catch (e) {}
  if (prev > 0 && prev <= LIMIT) return { ok: true, seq: prev, week: want, mine: true };
  let n;
  try { n = await store.incr(keyN(idx), TTL); } catch (e) { return { ok: false, status: 503, error: 'store_error' }; }
  if (n > LIMIT) {
    try { await store.cmd(['DECR', keyN(idx)]); } catch (e) {}
    return { ok: false, status: 409, error: 'soldout', sold: LIMIT };
  }
  try { await store.hset(keyO(idx), dk, String(n), TTL); } catch (e) {}
  return { ok: true, seq: n, limit: LIMIT, week: want, mine: true };
}

/* 관리자 — 12주 현황 (마스킹 없음) */
async function admin() {
  const now = Date.now();
  const cur = curIndex(now);
  const counts = await readCounts();
  return {
    ok: true,
    season: SEASON,
    limit: LIMIT,
    now,
    current: cur,
    weeks: WEEKS.map((w, i) => ({
      id: w.id, emoji: w.emoji, title: w.title, seq: i,
      opensAt: openAt(i), closesAt: closeAt(i),
      sold: counts[i], remaining: Math.max(0, LIMIT - counts[i]),
      state: cur < i ? 'lock' : (counts[i] >= LIMIT ? 'soldout' : (i === cur ? 'now' : 'closed'))
    }))
  };
}

module.exports = { status, claim, admin, LIMIT, WEEKS, openAt };
