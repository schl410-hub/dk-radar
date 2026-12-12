#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""games/goods.html 빌드 — DK 굿즈 오픈런 연습 v4.4 (딮기 시그널 v3.62.0)

⚠️ v3.63(2026-12-12)부터는 이 스크립트로 다시 만들지 마세요.
   다중 목표(최대 3개) · 단일 상품(부채·무드등·딮끼는 옵션 없음) · 서버 랭킹(/api/ticketing?goods=1)
   · #태그/칭호 닉네임 연동은 games/goods.html 에 직접 반영했고, 이 원본 스냅샷(mini-apps/dk-goods-demo v4.3)에는 없습니다.
   그대로 돌리면 v3.62.1 이후 수정(홈 칩 겹침·목표 접기·누끼 썸네일·10개국어 151키)과 v3.63 기능이 사라집니다.
   아래 GUARD 가 기본으로 실행을 막고, 정말 필요할 때만 DK_GOODS_FORCE=1 로 통과시킵니다.

원본: mini-apps/dk-goods-demo/index.html (v4.3)
바꾸는 것
  · 상품 5종: 딮붕이 무드등 · 딮끼 인형 · 26 시즌 자켓 · 26 시즌 유니폼 · 월즈 자켓
    (팀·브랜드 실명 노출 순화 · 사진은 앱 assets/goods)
  · 오픈일(2026-12-12)부터 첫 3일은 전체 난이도 완화, 4일차부터 상향
  · 실전 모드 성공률 40~50%로 완화
  · 결과 화면 하단 고정 재도전 바 · 실패 한 줄 진단 · 효과음/진동 · 𝕏 자랑 카드
  · 옵션 시트 오조작 방지(품절 옵션은 한 번 더 확인)
  · 취소표 라벨 · '가상 데이터' 표기
  · ?embed=1&theme=&lang= 지원 + 앱에 결과 postMessage(칭호 카운터)
  · 배송지 이름·전화·주소는 연습용 가명으로 (실제 개인정보 제거)
"""
import io, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.abspath(os.path.join(HERE, '..'))
SRC = os.path.abspath(os.path.join(APP, '..', '..', 'mini-apps', 'dk-goods-demo', 'index.html'))
OUT = os.path.join(APP, 'games', 'goods.html')

s = io.open(SRC, encoding='utf-8').read()
orig = s

# v3.63 GUARD — v3.62.1 이후 패치가 사라지지 않게 기본은 실행을 막습니다.
if os.path.exists(OUT) and not os.environ.get('DK_GOODS_FORCE'):
    cur = io.open(OUT, encoding='utf-8').read()
    if 'v4.5' in cur or 'gc-toggle' in cur:
        raise SystemExit('games/goods.html 에 v3.62.1~v3.63 패치가 들어 있습니다. '\
                         '그대로 돌리면 사라집니다. 정말 다시 만들려면 DK_GOODS_FORCE=1 로 실행하세요.')


def rep(old, new, count=1):
    global s
    assert s.count(old) >= 1, 'NOT FOUND: ' + old[:80]
    s = s.replace(old, new, count)


# ---------------------------------------------------------------- 1) 상품 5종
old_P = s[s.index('const P = ['):s.index('];', s.index('const P = [')) + 2]
new_P = '''const P = [
  { id:"mood", brand:"DK GOODS", name:"딮붕이 무드등", short:"딮붕이 무드등", price:32000,
    img:"../assets/goods/mood.webp", tag:"신상", mark:false, kind:"options", limit:3, hot:false,
    opts:[{k:"W",l:"웜화이트",s:150,r:1.8},{k:"M",l:"민트그린",s:150,r:1.0}] },
  { id:"rabbit", brand:"DK GOODS", name:"딮끼 인형", short:"딮끼 인형", price:28000,
    img:"../assets/goods/rabbit.webp", tag:"한정", mark:false, kind:"options", limit:2, hot:true,
    opts:[{k:"A",l:"A형",s:170,r:2.4},{k:"B",l:"B형",s:130,r:1.1}] },
  { id:"jacket", brand:"DK GOODS", name:"26 시즌 자켓", short:"26 시즌 자켓", price:179000,
    img:"../assets/goods/jacket.webp", tag:"한정", mark:true, kind:"sizes", limit:1, hot:true,
    opts:[{k:"S",l:"S",s:60,r:0.6},{k:"M",l:"M",s:90,r:2.2},{k:"L",l:"L",s:100,r:5.4},{k:"XL",l:"XL",s:30,r:1.0},{k:"2XL",l:"2XL",s:15,r:1.4},{k:"3XL",l:"3XL",s:5,r:0.7}] },
  { id:"shirt", brand:"DK GOODS", name:"26 시즌 유니폼", short:"26 시즌 유니폼", price:129000,
    img:"../assets/goods/shirt.webp", tag:"한정", mark:true, kind:"sizes", limit:1, hot:true,
    opts:[{k:"S",l:"S",s:60,r:0.9},{k:"M",l:"M",s:90,r:2.6},{k:"L",l:"L",s:100,r:4.4},{k:"XL",l:"XL",s:30,r:1.1},{k:"2XL",l:"2XL",s:15,r:1.3},{k:"3XL",l:"3XL",s:5,r:0.6}] },
  { id:"worlds", brand:"DK GOODS", name:"월즈 자켓", short:"월즈 자켓", price:189000,
    img:"../assets/goods/worlds.webp", tag:"한정", mark:true, kind:"sizes", limit:1, hot:false,
    opts:[{k:"S",l:"S",s:60,r:1.2},{k:"M",l:"M",s:90,r:4.2},{k:"L",l:"L",s:100,r:12},{k:"XL",l:"XL",s:30,r:2.2},{k:"2XL",l:"2XL",s:15,r:1.6},{k:"3XL",l:"3XL",s:5,r:0.9}] }
];'''
s = s.replace(old_P, new_P, 1)

rep('function goalProdLabel(p){ return p.id==="worlds" ? "월즈 에디션" : p.id==="jacket" ? "유니폼 자켓" : "유니폼 셔츠"; }',
    'function goalProdLabel(p){ return p.id==="worlds" ? "월즈 자켓" : p.id==="jacket" ? "26 시즌 자켓" : "26 시즌 유니폼"; }')
rep('''function shortName(p){
  return p.id==="worlds" ? "Worlds 유니폼" : p.id==="jacket" ? "유니폼 자켓"
    : p.id==="shirt" ? "유니폼 셔츠" : p.id==="fan" ? "딮채" : "무드등";
}''', '''function shortName(p){
  return p.id==="worlds" ? "월즈 자켓" : p.id==="jacket" ? "26 시즌 자켓"
    : p.id==="shirt" ? "26 시즌 유니폼" : p.id==="rabbit" ? "딮끼 인형" : "무드등";
}''')

# ---------------------------------------------------------------- 2) 개인정보 제거
rep('<b id="addrName">신수아</b><span id="addrTel">010-****-9719</span>',
    '<b id="addrName">딮붕이</b><span id="addrTel">010-0000-0000</span>')
rep('home:{ name:"신수아", tel:"010-****-9719", text:"경기 화성시 동탄 반월동 · 상세주소 비공개", tag:"기본 배송지" },',
    'home:{ name:"딮붕이", tel:"010-0000-0000", text:"연습용 배송지 · 실제 주소가 아니에요", tag:"기본 배송지" },')
rep('work:{ name:"신수아", tel:"010-****-9719", text:"서울 금천구 가산동 · 회사 주소", tag:"회사" }',
    'work:{ name:"딮붕이", tel:"010-0000-0000", text:"연습용 회사 배송지 · 실제 주소가 아니에요", tag:"회사" }')
s = s.replace('"나 (신수아)"', '"나"')

# ---------------------------------------------------------------- 2-b) 목표 조합 5종 + 가격(부채 8,000 · 무드등 28,000)
rep('''  { id:"mood", brand:"DK GOODS", name:"딮붕이 무드등", short:"딮붕이 무드등", price:32000,''',
    '''  { id:"mood", brand:"DK GOODS", name:"딮붕이 무드등", short:"딮붕이 무드등", price:28000,''')
rep('''  { id:"rabbit", brand:"DK GOODS", name:"딮끼 인형", short:"딮끼 인형", price:28000,''',
    '''  { id:"fan", brand:"DK GOODS", name:"딮붕이 왕부채 (딮채)", short:"딮붕이 왕부채", price:8000,
    img:"../assets/goods/fan.webp", tag:"인기", mark:false, kind:"options", limit:3, hot:false,
    opts:[{k:"A",l:"A형",s:150,r:2.2},{k:"B",l:"B형",s:150,r:1.4}] },
  { id:"rabbit", brand:"DK GOODS", name:"딮끼 인형", short:"딮끼 인형", price:28000,''')

rep('const GOAL_PRODS = ["worlds","jacket","shirt"];   // 마킹·사이즈가 있는 유니폼 3종',
    '/* v4.5 — 목표 조합은 6종 전부(유니폼 3종 + 부채·무드등·인형). 유니폼만 마킹을 고릅니다. */\nconst GOAL_PRODS = ["jacket","shirt","worlds","fan","mood","rabbit"];')

rep('''function loadGoal(){
  try{
    const g = JSON.parse(localStorage.getItem(GOAL_KEY)||"null");
    if(g && GOAL_PRODS.includes(g.pid) && PLAYERS.some(m=>m.k===g.mark) && SIZE_LIST.includes(g.size)){
      const p = P.find(x=>x.id===g.pid);
      if(p && p.opts.some(o=>o.k===g.size)) return {pid:g.pid, mark:g.mark, size:g.size};
    }
  }catch(e){}
  return {pid:"worlds", mark:"showmaker", size:"L"};
}''','''function optLabelOf(p, k){
  if(!p) return k || "";
  const o = p.opts.find(x=>x.k===k);
  return o ? o.l : (k || "");
}
function loadGoal(){
  try{
    const g = JSON.parse(localStorage.getItem(GOAL_KEY)||"null");
    if(g && GOAL_PRODS.includes(g.pid)){
      const p = P.find(x=>x.id===g.pid);
      const opt = (p && p.opts.some(o=>o.k===g.size)) ? g.size : (p ? p.opts[0].k : "");
      const mark = (p && p.mark && PLAYERS.some(m=>m.k===g.mark)) ? g.mark : "none";
      if(p && opt) return {pid:g.pid, mark:mark, size:opt};
    }
  }catch(e){}
  return {pid:"jacket", mark:"showmaker", size:"L"};
}''')

rep('function goalProdLabel(p){ return p.id==="worlds" ? "월즈 자켓" : p.id==="jacket" ? "26 시즌 자켓" : "26 시즌 유니폼"; }',
    'function goalProdLabel(p){ return p ? p.short : ""; }')

rep('''function goalText(g){
  if(!g) return "";
  const p = P.find(x=>x.id===g.pid); if(!p) return "";
  return goalProdLabel(p) + " · " + playerLabel(g.mark) + " · " + g.size;
}''','''function goalText(g){
  if(!g) return "";
  const p = P.find(x=>x.id===g.pid); if(!p) return "";
  return goalProdLabel(p) + (p.mark && g.mark !== "none" ? " · " + playerLabel(g.mark) : "") + " · " + optLabelOf(p, g.size);
}''')

rep('''function randomGoal(){
  const pid = GOAL_PRODS[Math.floor(Math.random()*GOAL_PRODS.length)];
  const mark = PLAYERS[Math.floor(Math.random()*PLAYERS.length)].k;
  const pool = Math.random()<0.72 ? ["S","M","L","XL"] : SIZE_LIST;
  const size = pool[Math.floor(Math.random()*pool.length)];
  st.goal = {pid, mark, size};
  saveGoal(); paintGoal();
  toast(`🎲 랜덤 목표 · ${goalText(st.goal)}`);
}''','''function randomGoal(){
  /* 6종이 골고루 나오도록 균등 추첨, 옵션도 그 상품의 옵션에서 */
  const pid = GOAL_PRODS[Math.floor(Math.random()*GOAL_PRODS.length)];
  const p = P.find(x=>x.id===pid);
  const mark = (p && p.mark) ? PLAYERS[Math.floor(Math.random()*PLAYERS.length)].k : "none";
  const opts = (p ? p.opts : []).slice();
  const size = opts.length ? opts[Math.floor(Math.random()*opts.length)].k : "L";
  st.goal = {pid, mark, size};
  saveGoal(); paintGoal();
  toast(`🎲 랜덤 목표 · ${goalText(st.goal)}`);
}
function setGoalProd(pid){
  const p = P.find(x=>x.id===pid); if(!p) return;
  st.goal = { pid: pid, mark: p.mark ? (st.goal.mark !== "none" ? st.goal.mark : "showmaker") : "none", size: p.opts[0].k };
  st.goalChanges = (st.goalChanges || 0) + 1;
  saveGoal(); paintGoal();
}
function setGoalOpt(k){
  const p = P.find(x=>x.id===st.goal.pid); if(!p) return;
  if(!p.opts.some(o=>o.k===k)) return;
  st.goal.size = k;
  st.goalChanges = (st.goalChanges || 0) + 1;
  saveGoal(); paintGoal();
}''')

rep('''  marks.innerHTML = PLAYERS.map(m=>`<button class="gm" data-gm="${m.k}" aria-pressed="${g.mark===m.k}">${m.l}</button>`).join("");
  sizes.innerHTML = SIZE_LIST.map(s=>`<button class="gs" data-gs="${s}" aria-pressed="${g.size===s}">${s}</button>`).join("");''',
'''  const gp = byId(g.pid);
  const markRow = marks ? marks.closest(".gc-row") : null;
  if(markRow) markRow.hidden = !(gp && gp.mark);
  marks.innerHTML = (gp && gp.mark) ? PLAYERS.map(m=>`<button class="gm" data-gm="${m.k}" aria-pressed="${g.mark===m.k}">${m.l}</button>`).join("") : "";
  const sizeRow = sizes ? sizes.closest(".gc-row") : null;
  if(sizeRow && sizeRow.querySelector(".gc-lab")) sizeRow.querySelector(".gc-lab").textContent = (gp && gp.kind === "sizes") ? "사이즈" : "옵션";
  sizes.innerHTML = (gp ? gp.opts : []).map(o=>`<button class="gs" data-gs="${o.k}" aria-pressed="${g.size===o.k}">${o.l}</button>`).join("");''')

rep('''  if(b.dataset.gp) st.goal.pid = b.dataset.gp;
  else if(b.dataset.gm) st.goal.mark = b.dataset.gm;
  else if(b.dataset.gs) st.goal.size = b.dataset.gs;
  else return;
  saveGoal(); paintGoal();''','''  if(b.dataset.gp){ setGoalProd(b.dataset.gp); return; }
  if(b.dataset.gm){ st.goal.mark = b.dataset.gm; }
  else if(b.dataset.gs){ setGoalOpt(b.dataset.gs); return; }
  else return;
  saveGoal(); paintGoal();''')

rep('<span id="gridCount">5개</span>', '<span id="gridCount">6개</span>')

# ---------------------------------------------------------------- 3) 난이도 곡선 + 실전 40~50%
rep('real:{ label:"실전", tag:"분산 오픈 · 결제 지연 · 성공률 35~50%", pen:0.6,\n    load:[400,1500], pay:[800,1800], hide:true, lag:1200, drain:0.55, surge:0.7,\n    squeeze:"real", restock:[12000,22000], grace:[2000,3000], restockMax:3, units:[1,2], soldClick:true, cancel:0 },',
    'real:{ label:"실전", tag:"분산 오픈 · 결제 지연 · 성공률 40~50%", pen:0.6,\n    load:[400,1500], pay:[800,1800], hide:true, lag:1200, drain:0.50, surge:0.62,\n    squeeze:"real", restock:[12000,22000], grace:[2600,3600], restockMax:3, units:[1,2], soldClick:true, cancel:0 },')
rep('<small>3단계 표시<br>3번 중 1번</small>', '<small>3단계 표시<br>2번 중 1번</small>')

rep('const cfg = () => CFG[st.mode];', '''/* v4.4 — 오픈일(2026-12-12)부터 첫 3일은 전체 완화, 4일차부터 상향.
   서버 시각을 못 받아도 기기 시계로 같은 곡선을 그립니다. */
const OPEN_DAY = "2026-12-12";
function dayIdx(){
  const now = new Date();
  const kst = new Date(now.getTime() + (9 * 60 + now.getTimezoneOffset()) * 60000);
  const d0 = new Date(OPEN_DAY + "T00:00:00+09:00").getTime();
  return Math.max(0, Math.floor((kst.getTime() - d0) / 86400000));
}
function softened(c){
  const d = dayIdx();
  const k = d < 3 ? 0.62 : (d < 10 ? 1 : 1.14);        /* 1~3일차 완화 → 4일차부터 상향(10일 뒤 더) */
  return Object.assign({}, c, {
    drain: c.drain * k,
    surge: c.surge * k,
    lag: Math.round(c.lag * (k < 1 ? 0.75 : 1)),
    grace: [Math.round(c.grace[0] * (k < 1 ? 1.5 : 0.9)), Math.round(c.grace[1] * (k < 1 ? 1.5 : 0.92))],
    load: [Math.round(c.load[0] * (k < 1 ? 0.8 : 1.1)), Math.round(c.load[1] * (k < 1 ? 0.8 : 1.1))],
    soft: k < 1 ? 1 : 0
  });
}
const cfg = () => softened(CFG[st.mode]);''')

# ---------------------------------------------------------------- 4) 시연 라벨
rep('시연용 화면이에요. 실제 결제·배송은 일어나지 않고, 재고·순위는 연습용 가상 데이터예요. 상품 사진은 DK 비스테이지 Shop 실제 상품 캡처를 잘라 썼어요.',
    '연습용 가상 화면이에요. 실제 결제·배송은 일어나지 않고, 재고·순위는 연습용 가상 데이터예요.')
rep('<div class="mode-tag" id="modeTag"></div>',
    '<div class="mode-tag" id="modeTag"></div>\n  <div class="soft-tag" id="softTag" hidden>🎁 오픈 첫 3일 · 난이도 완화 중</div>')

# ---------------------------------------------------------------- 5) 결과: 진단·X·고정 바·사운드
rep('''function finishOk(t, p, o){''', '''/* ---- v4.4 사운드·진동 (짧은 신호음) ---- */
let AC = null;
function beep(freq, dur, gain){
  try{
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if(AC.state === "suspended") AC.resume();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = "sine"; o.frequency.value = freq;
    g.gain.value = gain == null ? 0.05 : gain;
    o.connect(g); g.connect(AC.destination);
    const t0 = AC.currentTime;
    g.gain.setValueAtTime(g.gain.value, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }catch(e){}
}
function sfx(kind){
  if(kind === "cue") beep(880, 0.08, 0.04);
  else if(kind === "ok"){ beep(660, 0.1, 0.05); setTimeout(()=>beep(990, 0.14, 0.05), 90); }
  else if(kind === "fail") beep(220, 0.22, 0.05);
}
function finishOk(t, p, o){''')
rep('''  st.result = {ok:true, t, rank, pct, p, o, line:st.lines[0], react:st.react, reactState:st.reactState};
  try{ navigator.vibrate && navigator.vibrate([18,40,18,40,30]); }catch(e){}''',
    '''  st.result = {ok:true, t, rank, pct, p, o, line:st.lines[0], react:st.react, reactState:st.reactState};
  try{ navigator.vibrate && navigator.vibrate([18,40,18,40,30]); }catch(e){}
  sfx("ok"); postResult(true, t);''')
rep('''  st.result = {ok:false, t, clickT:st.payT0, p, o, line:ln, reason, soldAt:o?o.soldAt:null, react:st.react, reactState:st.reactState};
  try{ navigator.vibrate && navigator.vibrate(60); }catch(e){}''',
    '''  st.result = {ok:false, t, clickT:st.payT0, p, o, line:ln, reason, soldAt:o?o.soldAt:null, react:st.react, reactState:st.reactState};
  try{ navigator.vibrate && navigator.vibrate(60); }catch(e){}
  sfx("fail"); postResult(false, t, reason);''')

# 결과 → 앱(부모)에 알림
rep('function resultOptText(){', '''/* 결과를 부모(딮기 시그널)에 알려 칭호 카운터를 올립니다 */
function postResult(win, ms, reason){
  try{
    if(window.parent === window) return;
    const ln = st.lines[0] || {};
    const goal = st.goal || {};
    const hit = goalMatch(st.lines).hit;
    window.parent.postMessage({ type:"goods-result", r:{
      win: !!win, mode: st.mode, ms: Math.round((ms || 0) * 1000),
      reason: reason || "", pid: ln.pid || "", mark: (ln.mark && ln.mark !== "none") ? ln.mark : "",
      goalHit: !!hit, goalChanges: st.goalChanges || 0,
      refresh: st.refreshCount || 0, refreshed: !!(st.refreshCount || st.refreshedFlag),
      price: orderTotal(), quick: st.react != null ? Math.round(st.react * 1000) : null,
      cancel: !!(st.lastWasCancel), hour: new Date().getHours(),
      noRefresh: !(st.refreshCount || 0)
    }}, "*");
  }catch(e){}
}
function resultOptText(){''')

# 재도전 카운트(새로고침 횟수)를 기록
rep('''function startCue(ms){''', '''function startCue(ms){
  st.refreshCount = 0; st.refreshedFlag = false; st.goalChanges = st.goalChanges || 0;''')

rep('''      <button class="primary" data-r="again">다시 도전</button>
      <button class="ghost" data-r="shop">다른 상품 보기</button>`;''',
    '''      <button class="primary" data-r="again">🔁 다시 도전</button>
      <button class="ghost" data-r="share">𝕏 자랑하기</button>
      <button class="ghost" data-r="shop">다른 상품 보기</button>`;''')
rep('''      ${alt ? `<button class="primary" data-r="alt">${alt.l} 옵션으로 재도전</button>` : `<button class="primary" data-r="shop">다른 상품 보기</button>`}
      <button class="ghost" data-r="again">같은 난이도 다시</button>`;''',
    '''      ${alt ? `<button class="primary" data-r="alt">${alt.l} 옵션으로 재도전</button>` : `<button class="primary" data-r="shop">다른 상품 보기</button>`}
      <button class="ghost" data-r="again">🔁 다시 도전</button>`;''')

# 한 줄 진단
rep('''        <div class="rwhy">⚠️ <span>${R.body(r)}</span></div>''',
    '''        <div class="rdiag">🩺 한 줄 진단 · ${diag(r)}</div>
        <div class="rwhy">⚠️ <span>${R.body(r)}</span></div>''')
rep('function renderResult(){', '''function diag(r){
  const gap = r.o && r.soldAt != null && r.clickT != null ? (r.soldAt - r.clickT) : null;
  if(r.reason === "pay") return `결제 확인 사이에 빠졌어요 · 재고가 여유 있는 옵션이 답이에요`;
  if(r.reason === "cancelled") return `판매처 재고 확인에서 자동 취소됐어요 · 조금 늦게 다시 노려 보세요`;
  if(r.reason === "timeout") return `결제 응답이 늦었어요 · 정각 직후엔 결제도 붐벼요`;
  if(gap != null && gap < 0) return `눌렀을 땐 있었지만 그 사이 나갔어요 · 0.1초가 갈랐어요`;
  if(st.mode === "hell") return `지옥 난이도는 초 단위 품절이에요 · 연습으로 감을 잡아 보세요`;
  return `품절 직전이었어요 · 다른 사이즈나 취소표를 노려 보세요`;
}
function renderResult(){''')

# X 공유
rep('''  if(act==="shop"){''', '''  if(act==="share"){
    const r = st.result;
    if(!r) return;
    const txt = r.ok
      ? `🎫 DK 굿즈 오픈런 연습 · ${cfg().label} 모드 성공!\\n정각 +${(r.t).toFixed(1)}초 · 선착순 ${r.rank}번째 · 상위 ${r.pct}%\\n딮기 시그널에서 같이 연습해요`
      : `🎫 DK 굿즈 오픈런 연습 · ${cfg().label} 모드 도전!\\n이번엔 놓쳤지만 다시 도전 중이에요\\n딮기 시그널에서 같이 연습해요`;
    const url = "https://twitter.com/intent/tweet?text=" + encodeURIComponent(txt) +
      "&url=" + encodeURIComponent("https://dk-signal.vercel.app");
    try{ window.open(url, "_blank", "noopener"); }catch(e){}
    return;
  }
  if(act==="shop"){''')

# 취소표 라벨 — 풀린 재고는 옵션 목록에서 '취소표'
rep('''    else if(o.flashUntil>now) lab = "수량 풀림";''',
    '''    else if(o.flashUntil>now) lab = "취소표";''')

# ---------------------------------------------------------------- 6) embed · theme · lang
rep('''<script>
(function(){''', '''<script src="../i18n.js"></script>
<script>
(function(){
"use strict";
const GQ = new URLSearchParams(location.search);
const EMBED_G = GQ.get("embed") === "1";
const GLANG = GQ.get("lang") || (window.I18N ? window.I18N.lang : "ko");
const GT = (k, v) => { try { return window.I18N.t(k, v); } catch(e){ return k; } };
if(EMBED_G){ document.documentElement.setAttribute("data-embed","1"); }
if(window.I18N && GLANG){ try{ window.I18N.setLang(GLANG, { silent:true }); }catch(e){} }
try{
  const th = GQ.get("theme");
  if(th === "light" || th === "white") document.documentElement.setAttribute("data-theme","light");
}catch(e){}
''')
# 임베드 모드에서는 상단바 여백을 줄입니다
rep('</style>\n</head>', '''html[data-embed="1"] .topbar{padding-top:6px}
html[data-embed="1"] body{padding-bottom:0}
@media (min-width:1024px){ #scr-shop .grid{grid-template-columns:repeat(3,minmax(0,1fr))} }
/* v4.4 — 결과 하단 고정 재도전 바 · 한 줄 진단 · 완화 안내 */
#scr-result{padding-bottom:104px}
.ractions{position:fixed;left:0;right:0;bottom:0;z-index:30;display:flex;flex-wrap:wrap;gap:8px;
  padding:10px 16px calc(12px + env(safe-area-inset-bottom));
  background:linear-gradient(180deg, rgba(7,9,10,0) 0%, rgba(7,9,10,.94) 34%);backdrop-filter:blur(6px)}
.ractions button{flex:1 1 42%;min-width:0}
.rdiag{margin:10px 0 0;padding:10px 11px;border-radius:12px;background:rgba(136,219,225,.12);
  border:1px solid rgba(136,219,225,.28);color:#C9F4F7;font-size:12.5px;font-weight:800;line-height:1.5}
.soft-tag{margin:6px 16px 0;display:inline-block;font-size:11.5px;font-weight:800;color:#FFE1A6;
  background:rgba(255,214,140,.12);border:1px solid rgba(255,214,140,.28);border-radius:999px;padding:5px 10px}
</style>
</head>''')

# ---------------------------------------------------------------- 8) 헤더·브랜드 순화
rep('<b>2026 DK Uniform</b>', '<b>26 시즌 굿즈</b>')
rep('<small>SHOP · 오픈런 연습</small>', '<small>DK SHOP · 오픈런 연습</small>')

# ---------------------------------------------------------------- 7) 시작 시 안내
rep('''renderGrid();
renderPays();
resetStocks();''', '''/* v4.4 — 오픈 첫 3일이면 완화 안내를 보여 줍니다 */
try{ if(dayIdx() < 3 && $("#softTag")) $("#softTag").hidden = false; }catch(e){}
renderGrid();
renderPays();
resetStocks();''')


io.open(OUT, 'w', encoding='utf-8').write(s)
print('wrote', OUT, len(s), 'bytes · day curve + products + privacy + share ok')
