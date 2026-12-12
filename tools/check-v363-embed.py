#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.63 — 앱 안에서 굿즈 오픈런 iframe 열기 · 결과 → 서버 랭킹 · 응원 글 #태그/칭호 표시 점검."""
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
                    page.wait_for_timeout(500)
                    closed = True
            except Exception:
                pass
        if not closed:
            return


def main():
    rep = {}
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                            timezone_id='Asia/Seoul', locale='ko-KR')
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append('PAGEERR:' + str(e)))
        page.add_init_script("""
          try{
            localStorage.setItem('dk.signal.lang','ko');
            localStorage.setItem('dk.signal.titles.v1', JSON.stringify({nick:'도토리',tag:'4821',owned:{},equipped:'s101',slots:[]}));
            localStorage.setItem('dk.signal.dex', JSON.stringify({got:{doran:1,kanavi:1,showmaker:1,smash:1,delight:1,car:1,fan:1},spawn:true,title:true}));
          }catch(e){}
        """)
        page.goto(BASE + 'index.html', wait_until='networkidle')
        page.wait_for_timeout(2000)
        close_popups(page)
        page.evaluate("document.querySelector('[data-tab=\"game\"]').click()")
        page.wait_for_timeout(900)
        page.evaluate("document.querySelector('[data-goods-open]').click()")
        page.wait_for_timeout(2500)
        rep['iframe'] = page.evaluate("(document.getElementById('gdFrame')||{}).src")
        page.screenshot(path=os.path.join(OUT, 'app-goods-embed.png'))
        # iframe 안에서 랭킹 카드 확인
        fr = page.frame_locator('#gdFrame')
        rep['rankTitle'] = fr.locator('#grTabs').inner_text()
        rep['badge'] = page.evaluate("localStorage.getItem('dk.signal.titles.badge')")
        # 응원 탭 — 닉네임 기본값 + 칭호 배지
        page.evaluate("document.querySelector('[data-goods-close]') && document.querySelector('[data-goods-close]').click()")
        page.wait_for_timeout(300)
        page.evaluate("document.querySelector('[data-tab=\"cheer\"]').click()")
        page.wait_for_timeout(1500)
        rep['cheerNick'] = page.evaluate("(document.getElementById('fcNick')||{}).value")
        page.screenshot(path=os.path.join(OUT, 'app-cheer.png'))
        rep['errs'] = errs[:8]
        ctx.close()
        b.close()
    print(json.dumps(rep, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
