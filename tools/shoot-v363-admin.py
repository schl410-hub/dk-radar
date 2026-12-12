#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.63 관리자 🎮 게임 탭 — 🛍️ 굿즈 오픈런 현황 카드 점검 (1280×800)."""
import os, sys, json, time
from playwright.sync_api import sync_playwright

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
API = os.environ.get('DK_API', 'http://127.0.0.1:8791')
ADMIN = os.environ.get('DK_ADMIN', 'http://127.0.0.1:8792/')
PIN = os.environ.get('DK_PIN', '1215')
APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.path.join(APP, 'tools', 'shots-363')
os.makedirs(OUT, exist_ok=True)

SEED = [
    {"action": "goods", "mode": "practice", "success": True, "durationMs": 4300, "goals": ["fan"], "price": 8000, "nickname": "도토리", "tag": "4821", "title": "🌰 풀스택 도토리"},
    {"action": "goods", "mode": "practice", "success": True, "durationMs": 3800, "goals": ["jacket", "mood"], "price": 207000, "nickname": "현준이누나", "tag": "771"},
    {"action": "goods", "mode": "real", "success": True, "durationMs": 5200, "goals": ["rabbit"], "price": 28000, "nickname": "쇼랑단", "tag": "2207"},
    {"action": "goods", "mode": "real", "success": False, "durationMs": 0, "goals": ["worlds"], "nickname": ""},
    {"action": "goods", "mode": "hell", "success": True, "durationMs": 6100, "goals": ["fan", "rabbit"], "price": 36000, "nickname": "딜기버섯", "tag": "3311"},
    {"action": "goods", "mode": "practice", "success": False, "durationMs": 0, "goals": ["jacket"], "nickname": ""},
]


def main():
    import urllib.request
    if os.environ.get('DK_SEED', '1') == '1':
        for row in SEED:
            req = urllib.request.Request(API + '/api/ticketing', data=json.dumps(row).encode(),
                                         headers={'Content-Type': 'application/json'}, method='POST')
            try:
                urllib.request.urlopen(req, timeout=8).read()
            except Exception as e:
                print('seed fail', e)
            time.sleep(0.05)
    else:
        print('(seed skipped)')
    rep = {}
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 1280, 'height': 800}, device_scale_factor=2,
                            timezone_id='Asia/Seoul', locale='ko-KR')
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append('PAGEERR:' + str(e)))
        page.on('console', lambda m: errs.append('CONSOLE:' + m.type + ':' + m.text) if m.type == 'error' else None)
        page.goto(ADMIN + '?api=' + API, wait_until='networkidle')
        page.wait_for_timeout(900)
        for ch in PIN:
            page.evaluate("(k)=>document.querySelector('[data-key=\"'+k+'\"]').click()", ch)
            page.wait_for_timeout(120)
        page.wait_for_timeout(2500)
        rep['unlocked'] = page.evaluate("document.getElementById('lock').hidden")
        page.evaluate("document.querySelector('[data-tab=\"game\"]').click()")
        page.wait_for_timeout(3000)
        page.evaluate("document.getElementById('pane-game').scrollIntoView({block:'start'})")
        page.wait_for_timeout(800)
        try:
            page.locator('#pane-game').screenshot(path=os.path.join(OUT, 'admin-game.png'))
        except Exception as e:
            page.screenshot(path=os.path.join(OUT, 'admin-game.png'), full_page=True)
            rep['shotErr'] = str(e)
        rep['goods'] = page.evaluate("""({
          plays: (document.getElementById('gdPlays')||{}).textContent,
          ok: (document.getElementById('gdOk')||{}).textContent,
          rate: (document.getElementById('gdRate')||{}).textContent,
          today: (document.getElementById('gdToday')||{}).textContent,
          modes: (document.getElementById('gdModes')||{}).innerText,
          goals: (document.getElementById('gdGoals')||{}).innerText,
          board: (document.getElementById('gdBoard')||{}).innerText.slice(0,300)
        })""")
        rep['errs'] = errs[:8]
        ctx.close()
        b.close()
    print(json.dumps(rep, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
