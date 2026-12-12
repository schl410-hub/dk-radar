#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.63 로컬 화면 점검 — 앱(게임·칭호·친구들·닉네임 시트) · 굿즈 · 관리자."""
import os, sys, json
from playwright.sync_api import sync_playwright

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
BASE = os.environ.get('DK_BASE', 'http://127.0.0.1:8791/')
APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.path.join(APP, 'tools', 'shots-363')
os.makedirs(OUT, exist_ok=True)


def close_popups(page):
    for _ in range(5):
        closed = False
        for sel, btn in [('#supPop', '#supPopClose'), ('#votePop', '#votePopHide'), ('#upPop', '#upPopOk')]:
            try:
                if page.eval_on_selector(sel, "e=>!e.hidden"):
                    page.evaluate("(s)=>document.querySelector(s).click()", btn)
                    page.wait_for_timeout(600)
                    closed = True
            except Exception:
                pass
        if not closed:
            return


def main():
    lang = sys.argv[1] if len(sys.argv) > 1 else 'ko'
    rep = {'lang': lang, 'errs': []}
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                            timezone_id='Asia/Seoul', locale='ko-KR')
        page = ctx.new_page()
        page.on('pageerror', lambda e: rep['errs'].append('PAGEERR:' + str(e)))
        page.on('console', lambda m: rep['errs'].append('CONSOLE:' + m.type + ':' + m.text) if m.type == 'error' else None)
        page.add_init_script("try{localStorage.setItem('dk.signal.lang','%s');}catch(e){}" % lang)
        page.goto(BASE + 'index.html', wait_until='networkidle')
        page.wait_for_timeout(2000)
        close_popups(page)
        page.screenshot(path=os.path.join(OUT, 'app-home-%s.png' % lang))
        page.evaluate("document.querySelector('[data-tab=\"game\"]').click()")
        page.wait_for_timeout(1200)
        page.screenshot(path=os.path.join(OUT, 'app-game-%s.png' % lang))
        rep['goodsCardVisible'] = not page.evaluate("document.querySelector('.gm-goods').hidden")
        page.evaluate("document.querySelector('[data-gp-view=\"title\"]').click()")
        page.wait_for_timeout(1200)
        page.screenshot(path=os.path.join(OUT, 'app-title-%s.png' % lang))
        rep['titles'] = page.evaluate("document.querySelector('#gpTitleN').textContent")
        rep['weeklyHidden'] = page.evaluate("document.getElementById('wkMount').hidden")
        rep['weeklyText'] = page.evaluate("(document.getElementById('wkMount').innerText||'').slice(0,160)")
        page.evaluate("document.querySelector('[data-gp-sub=\"friends\"]').click()")
        page.wait_for_timeout(700)
        page.screenshot(path=os.path.join(OUT, 'app-friends-%s.png' % lang))
        page.evaluate("document.querySelector('[data-gp-sub=\"title\"]').click()")
        page.wait_for_timeout(400)
        page.evaluate("document.getElementById('dktNickBtn').click()")
        page.wait_for_timeout(500)
        page.screenshot(path=os.path.join(OUT, 'app-nicksheet-%s.png' % lang))
        ctx.close()
        b.close()
    print(json.dumps(rep, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
