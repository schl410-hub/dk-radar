#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.63.3 보충 확인 — ① 캘린더 '리스트' 보기(모바일) ② PC 게임 탭 ③ 영어 화면의 주인장 PIN 줄."""
import os, json
from playwright.sync_api import sync_playwright
os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
BASE = os.environ.get('DK_BASE', 'https://dk-signal.vercel.app/')
APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.environ.get('DK_OUT', os.path.join(APP, 'tools', 'shots-3633', 'live'))
os.makedirs(OUT, exist_ok=True)
rep = {}

def close_pops(page):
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

def boot(page, lang='ko'):
    page.add_init_script("try{localStorage.setItem('dk.signal.lang','" + lang + "');}catch(e){}")
    page.goto(BASE, wait_until='networkidle')
    page.wait_for_timeout(2200)
    close_pops(page)

with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, timezone_id='Asia/Seoul', locale='ko-KR')
    page = ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)[:160]))
    boot(page)

    # ① 캘린더 리스트
    page.evaluate("document.querySelector('[data-tab=\"official\"]').click()")
    page.wait_for_timeout(600)
    page.evaluate("document.querySelector('[data-official-view=\"list\"]').click()")
    page.wait_for_timeout(900)
    close_pops(page)
    page.screenshot(path=os.path.join(OUT, 'cal-list-view.png'))
    rep['calListOn'] = page.evaluate("[...document.querySelectorAll('[data-official-view]')].filter(e=>e.classList.contains('is-on')).map(e=>e.getAttribute('data-official-view'))")
    rep['calOverflow'] = page.evaluate("document.documentElement.scrollWidth")

    # ② PC 게임 탭
    page.set_viewport_size({'width': 1280, 'height': 900})
    page.evaluate("document.querySelector('[data-tab=\"game\"]').click()")
    page.wait_for_timeout(900)
    close_pops(page)
    page.screenshot(path=os.path.join(OUT, 'pc-game2.png'))
    rep['pcGameSwitch'] = page.eval_on_selector('[data-gp-view="ticket"]', "e=>e.innerText.replace(/\\s+/g,' ').trim()")

    # ③ 영어 화면 — 닉네임 시트 '딮그널 주인장' 트리거
    ctx2 = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, timezone_id='Asia/Seoul', locale='en-US')
    page2 = ctx2.new_page()
    page2.on('pageerror', lambda e: errs.append(str(e)[:160]))
    boot(page2, 'en')
    page2.evaluate("document.querySelector('[data-tab=\"game\"]').click()")
    page2.wait_for_timeout(700)
    page2.evaluate("document.querySelector('[data-gp-view=\"title\"]').click()")
    page2.wait_for_timeout(900)
    page2.evaluate("document.getElementById('dktNickBtn').click()")
    page2.wait_for_timeout(400)
    close_pops(page2)
    page2.screenshot(path=os.path.join(OUT, 'nick-en-default.png'))
    page2.fill('#dktNickInput', '딮그널 주인장')
    page2.wait_for_timeout(350)
    rep['enTriggerText'] = page2.eval_on_selector('#dktNickSheet', "e=>e.innerText.replace(/\\n+/g,' | ').trim()")
    page2.screenshot(path=os.path.join(OUT, 'nick-en-trigger.png'))

    rep['errors'] = errs
    print(json.dumps(rep, ensure_ascii=False, indent=2))
    b.close()
