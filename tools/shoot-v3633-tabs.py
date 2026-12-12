#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.63.3 라이브 검증 — 모바일 390×844 로 앱 전체 탭을 훑으며 겹침·깨짐·에러 확인.

  DK_BASE=https://dk-signal.vercel.app/ python3 tools/shoot-v3633-tabs.py
  결과: tools/shots-3633/live/*.png + 화면별 넘침/에러 요약 JSON
"""
import os, json
from playwright.sync_api import sync_playwright
os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
BASE = os.environ.get('DK_BASE', 'https://dk-signal.vercel.app/')
APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.environ.get('DK_OUT', os.path.join(APP, 'tools', 'shots-3633', 'live'))
os.makedirs(OUT, exist_ok=True)

OVERFLOW_JS = """(() => {
  const W = window.innerWidth;
  const bad = [];
  document.querySelectorAll('main *').forEach(el => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    if (r.right > W + 1.5) bad.push({tag: el.tagName.toLowerCase(), cls: (el.className||'').toString().slice(0,40), id: el.id||'', right: Math.round(r.right), over: Math.round(r.right - W), txt: (el.innerText||'').trim().slice(0,30)});
  });
  // 오른쪽으로 밀린 것만 중복 제거하고 가장 많이 넘친 5개
  bad.sort((a,b) => b.over - a.over);
  const seen = new Set(); const out = [];
  bad.forEach(b => { const k = b.tag + '|' + b.cls + '|' + b.id; if (!seen.has(k)) { seen.add(k); out.push(b); } });
  return { scrollW: document.documentElement.scrollWidth, innerW: W, offenders: out.slice(0, 5) };
})()"""

rep = {}
errs = []

def close_pops(page):
    # 서포트 안내는 2장이 이어져 닫으면 다음 장이 뜹니다 — 안 보일 때까지 반복해서 닫습니다.
    for _ in range(6):
        opened = False
        for sel, btn in [('#supPop', '#supPopDone'), ('#votePop', '#votePopHide'), ('#upPop', '#upPopOk')]:
            try:
                if page.eval_on_selector(sel, "e=>!e.hidden && getComputedStyle(e).display!=='none'"):
                    page.evaluate("(s)=>{const e=document.querySelector(s); if(e) e.click();}", btn)
                    page.wait_for_timeout(400)
                    opened = True
            except Exception:
                pass
        if not opened:
            break

def shot(page, name):
    close_pops(page)
    page.wait_for_timeout(150)
    page.screenshot(path=os.path.join(OUT, name + '.png'))
    return page.evaluate(OVERFLOW_JS)

def click(page, sel, wait=800):
    page.evaluate("(s)=>{const e=document.querySelector(s); if(e) e.click();}", sel)
    page.wait_for_timeout(wait)

with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, timezone_id='Asia/Seoul', locale='ko-KR')
    page = ctx.new_page()
    page.on('pageerror', lambda e: errs.append(['pageerror', str(e)[:200]]))
    page.on('console', lambda m: errs.append(['console', m.text[:160]]) if m.type == 'error' else None)
    # 진입 팝업(서포트·투표·업데이트)은 '오늘 하루 보지 않기' 상태로 깔고 시작합니다.
    page.add_init_script("""
      try {
        localStorage.setItem('dk.signal.lang','ko');
        const d = new Date(Date.now() + 9*3600*1000);
        const kst = d.getUTCFullYear()+'-'+('0'+(d.getUTCMonth()+1)).slice(-2)+'-'+('0'+d.getUTCDate()).slice(-2);
        localStorage.setItem('dk.signal.update.seen', JSON.stringify('3.63.2'));
        localStorage.setItem('dk.signal.supPop.hide', JSON.stringify(kst));
        localStorage.setItem('dk.signal.votePop.hide', JSON.stringify(kst));
        localStorage.setItem('dk.signal.supPop.hide.shomemaker9', JSON.stringify(kst));
      } catch (e) {}
    """)
    page.goto(BASE, wait_until='networkidle')
    page.wait_for_timeout(2200)
    for _ in range(8):
        done = True
        for sel, btn in [('#supPop', '#supPopClose'), ('#votePop', '#votePopHide'), ('#upPop', '#upPopOk'), ('#installBn', '#installBnX')]:
            try:
                if page.eval_on_selector(sel, "e=>!e.hidden && getComputedStyle(e).display!=='none'"):
                    page.evaluate("(s)=>document.querySelector(s).click()", btn)
                    page.wait_for_timeout(400)
                    done = False
            except Exception:
                pass
        if done:
            break
    rep['popups'] = page.evaluate("['#supPop','#votePop','#upPop'].map(s=>s+':'+(document.querySelector(s)&&!document.querySelector(s).hidden?'OPEN':'closed')).join(' ')")
    rep['sw'] = page.evaluate("navigator.serviceWorker && navigator.serviceWorker.controller ? 'controlled' : 'no-controller'")

    steps = [
        ('home',     '[data-tab="feed"]',      None, 0),
        ('cal-list', '[data-tab="official"]',  None, 0),
        ('cal-calendar', '[data-tab="official"]', '[data-official-view="calendar"]', 900),
        ('cal-votes',    '[data-tab="official"]', '[data-official-view="votes"]', 900),
        ('cheer-cheer',    '[data-tab="cheer"]', None, 0),
        ('cheer-playlist', '[data-tab="cheer"]', '[data-fc-view="playlist"]', 900),
        ('cheer-book',     '[data-tab="cheer"]', '[data-fc-view="book"]', 900),
        ('video',    '[data-tab="video"]',     None, 0),
        ('log-solo', '[data-tab="solo"]',      None, 0),
        ('log-official', '[data-tab="solo"]',  '[data-match-view="official"]', 900),
        ('log-records',  '[data-tab="solo"]',  '[data-match-view="records"]', 1100),
        ('game-ticket',  '[data-tab="game"]',  None, 0),
        ('game-title',   '[data-tab="game"]',  '[data-gp-view="title"]', 1100),
        ('game-friends', '[data-tab="game"]',  '[data-gp-sub="friends"]', 900),
        ('game-ticket-back', '[data-tab="game"]', '[data-gp-view="ticket"]', 900),
    ]
    for name, tab, sub, wait in steps:
        click(page, tab, 700)
        if sub:
            click(page, sub, wait)
        else:
            page.wait_for_timeout(500)
        rep[name] = shot(page, name)

    # 🛍️ 굿즈 오픈런 카드까지 스크롤 (미니게임 pane 안 두 번째 카드)
    page.evaluate("()=>{const el=document.querySelector('#gpPaneTicket .gm-card:last-of-type'); if(el) el.scrollIntoView({block:'center'});}")
    page.wait_for_timeout(700)
    rep['game-goods'] = shot(page, 'game-goods')

    # 게임 스위치 표기
    rep['gameSwitchText'] = page.eval_on_selector('[data-gp-view="ticket"]', "e=>e.innerText.replace(/\\s+/g,' ').trim()")

    # ✏️ 닉네임 시트 — 기본 / '딮그널 주인장' / PIN 열기
    click(page, '[data-gp-view="title"]', 900)
    page.evaluate("window.scrollTo(0,0)")
    page.wait_for_timeout(300)
    click(page, '#dktNickBtn', 500)
    rep['nick-default'] = shot(page, 'nick-default')
    rep['nick-default-text'] = page.eval_on_selector('#dktNickSheet', "e=>e.innerText.replace(/\\n+/g,' | ').trim()")
    page.fill('#dktNickInput', '딮그널 주인장')
    page.wait_for_timeout(350)
    rep['nick-trigger'] = shot(page, 'nick-trigger')
    click(page, '#dktOwnerBtn', 500)
    rep['nick-pin'] = shot(page, 'nick-pin')
    rep['nick-trigger-text'] = page.eval_on_selector('#dktNickSheet', "e=>e.innerText.replace(/\\n+/g,' | ').trim()")
    page.evaluate("document.getElementById('dktNickInput').value='도토리'")
    page.wait_for_timeout(200)

    # PC(1280) 한 장 — 홈과 게임 탭 모양만
    page.set_viewport_size({'width': 1280, 'height': 900})
    click(page, '[data-tab="feed"]', 900)
    rep['pc-home'] = shot(page, 'pc-home')
    click(page, '[data-tab="game"]', 900)
    rep['pc-game'] = shot(page, 'pc-game')
    b.close()

# 같은 오류 문구는 한 번만
uniq = []
for k, t in errs:
    if [k, t] not in uniq:
        uniq.append([k, t])
rep['errors'] = uniq[:15]
print(json.dumps(rep, ensure_ascii=False, indent=2))
