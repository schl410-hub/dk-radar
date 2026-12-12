#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.63.3 — 🔑 주인장 PIN 숨김(닉네임에 '딮그널 주인장' 입력 시에만) + 🎮 미니게임 2 표기 확인.

  DK_BASE 로 주소를 바꿀 수 있습니다(기본: 로컬 정적 서버 127.0.0.1:8791).
  결과는 tools/shots-3633/ 에 PNG 로 남기고, 확인한 값을 JSON 으로 찍습니다.
"""
import os, json
from playwright.sync_api import sync_playwright
os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
BASE = os.environ.get('DK_BASE', 'http://127.0.0.1:8791/')
APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.environ.get('DK_OUT', os.path.join(APP, 'tools', 'shots-3633'))
os.makedirs(OUT, exist_ok=True)

rep = {}
def vis(page, sel):
    return page.eval_on_selector(sel, "e => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length)")

with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, timezone_id='Asia/Seoul', locale='ko-KR')
    page = ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.add_init_script("try{localStorage.setItem('dk.signal.lang','ko');}catch(e){}")
    page.goto(BASE + 'index.html', wait_until='networkidle')
    page.wait_for_timeout(1800)
    for _ in range(6):
        done = True
        for sel, btn in [('#supPop', '#supPopClose'), ('#votePop', '#votePopHide'), ('#upPop', '#upPopOk')]:
            try:
                if page.eval_on_selector(sel, "e=>!e.hidden"):
                    page.evaluate("(s)=>document.querySelector(s).click()", btn)
                    page.wait_for_timeout(400)
                    done = False
            except Exception:
                pass
        if done:
            break

    # ① 게임 탭 스위치 — 🎮 미니게임 2
    page.evaluate("document.querySelector('[data-tab=\"game\"]').click()")
    page.wait_for_timeout(600)
    rep['gameSwitchText'] = page.eval_on_selector('[data-gp-view="ticket"]', "e=>e.innerText.replace(/\\s+/g,' ').trim()")
    page.screenshot(path=os.path.join(OUT, 'game-switch-ko.png'))

    # ② 도감·칭호 → ✏️ 닉네임 시트 — 기본 상태에서 주인장 PIN 이 안 보여야 함
    page.evaluate("document.querySelector('[data-gp-view=\"title\"]').click()")
    page.wait_for_timeout(900)
    page.evaluate("document.getElementById('dktNickBtn').click()")
    page.wait_for_timeout(400)
    rep['default'] = {
        'lineVisible': vis(page, '#dktOwnerLine'),
        'btnVisible': vis(page, '#dktOwnerBtn'),
        'pinVisible': vis(page, '#dktOwnerBox'),
        'offVisible': vis(page, '#dktOwnerOff'),
        'text': page.eval_on_selector('#dktNickSheet', "e=>e.innerText.replace(/\\n+/g,' | ').trim()"),
    }
    page.screenshot(path=os.path.join(OUT, 'nick-default-ko.png'))

    # ③ 다른 예약어('운영자')만 쳐도 PIN 은 숨김 + 저장 시 기존 안내
    page.fill('#dktNickInput', '운영자')
    page.wait_for_timeout(250)
    rep['reservedOther'] = {'lineVisible': vis(page, '#dktOwnerLine')}
    page.evaluate("document.getElementById('dktNickSave').click()")
    page.wait_for_timeout(300)
    rep['reservedOther']['err'] = page.eval_on_selector('#dktNickErr', "e=>e.hidden ? '' : e.textContent")
    rep['reservedOther']['lineVisibleAfterSave'] = vis(page, '#dktOwnerLine')

    # ④ '딮그널 주인장' 입력 → PIN 줄 등장, 버튼 누르면 PIN 입력칸
    page.fill('#dktNickInput', '딮그널 주인장')
    page.wait_for_timeout(300)
    rep['trigger'] = {
        'lineVisible': vis(page, '#dktOwnerLine'),
        'btnVisible': vis(page, '#dktOwnerBtn'),
        'pinBoxBeforeClick': vis(page, '#dktOwnerBox'),
        'text': page.eval_on_selector('#dktNickSheet', "e=>e.innerText.replace(/\\n+/g,' | ').trim()"),
    }
    page.screenshot(path=os.path.join(OUT, 'nick-trigger-ko.png'))
    page.evaluate("document.getElementById('dktOwnerBtn').click()")
    page.wait_for_timeout(300)
    rep['trigger']['pinBoxAfterClick'] = vis(page, '#dktOwnerBox')
    page.screenshot(path=os.path.join(OUT, 'nick-pin-open-ko.png'))

    # ⑤ 다시 지우면 숨김
    page.fill('#dktNickInput', '도토리')
    page.wait_for_timeout(300)
    rep['trigger']['lineVisibleAfterClear'] = vis(page, '#dktOwnerLine')
    page.evaluate("document.querySelector('#dktNickSheet [data-dkt-close]').click()")
    page.wait_for_timeout(200)

    rep['pageErrors'] = errs
    # 콘솔 오류(있으면 알려 주기)
    print(json.dumps(rep, ensure_ascii=False, indent=2))
    b.close()
