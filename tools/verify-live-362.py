#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.62.0 프로덕션 검수 — 실제 URL에서 모바일/PC 스모크 + 스크린샷.
   W01 선착순 자리는 소모하지 않습니다(구매 버튼 누르지 않음)."""
import os, json, time
from playwright.sync_api import sync_playwright

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.path.join(APP, 'tools', 'shots-live-362')
os.makedirs(OUT, exist_ok=True)
BASE = 'https://dk-signal.vercel.app/'


def clean(page):
    page.evaluate("document.querySelectorAll('#supPop,#votePop,#upPop').forEach(e=>{e.hidden=true;e.style.display='none';}); document.body.classList.remove('is-sheet');")


def main():
    report = {}
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        for name, w, h in [('mobile', 390, 844), ('pc', 1280, 800)]:
            ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, timezone_id='Asia/Seoul')
            page = ctx.new_page()
            errs = []
            page.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
            page.on('console', lambda m: errs.append('CONSOLE ' + m.text) if m.type == 'error' else None)
            got = {}
            page.goto(BASE + '?tab=game', wait_until='networkidle')
            page.wait_for_timeout(1800)
            clean(page)
            got['version'] = page.evaluate("fetch('/api/config').then(r=>r.json()).then(d=>d.version)")
            page.wait_for_timeout(600)
            page.screenshot(path=os.path.join(OUT, 'game-%s.png' % name))
            page.evaluate("document.querySelector('#gpSwitch [data-gp-view=\"title\"]').click()")
            page.wait_for_timeout(2200)
            page.screenshot(path=os.path.join(OUT, 'weekly-%s.png' % name))
            got['wk'] = page.evaluate("""() => {
              const t=document.querySelector('.wk-hero .cp-t'); const pin=document.querySelector('.wk-hero .cp-pin img');
              const cd=document.querySelector('#wkCd');
              return { title: t?t.textContent:'', pin: pin?pin.getAttribute('src'):'', clock: cd?cd.textContent:'', rows: document.querySelectorAll('.wk-row').length };
            }""")
            page.evaluate("window.scrollBy(0, 900)")
            page.wait_for_timeout(700)
            page.screenshot(path=os.path.join(OUT, 'dex-%s.png' % name))
            got['cards'] = page.evaluate("document.querySelectorAll('#dktDex .cp-card').length")
            # 팬아트
            page.evaluate("document.querySelector('[data-tab=\"cheer\"]').click()")
            page.wait_for_timeout(900)
            page.evaluate("document.querySelector('[data-fc-view=\"book\"]') && document.querySelector('[data-fc-view=\"book\"]').click()")
            page.wait_for_timeout(700)
            page.evaluate("document.querySelector('[data-bk-tab=\"fa\"]').click()")
            page.wait_for_timeout(1400)
            page.screenshot(path=os.path.join(OUT, 'fanart-%s.png' % name))
            got['fanart'] = page.evaluate("document.querySelectorAll('.fa-card').length")
            got['overflow'] = page.evaluate("document.documentElement.scrollWidth > innerWidth + 1")
            # 굿즈 게임 (구매하지 않음 · 첫 화면만)
            page.evaluate("document.querySelector('[data-tab=\"game\"]').click()")
            page.wait_for_timeout(600)
            page.evaluate("document.querySelector('[data-goods-open]').click()")
            page.wait_for_timeout(3000)
            page.screenshot(path=os.path.join(OUT, 'goods-%s.png' % name))
            got['goods'] = page.evaluate("""() => {
              const f=document.querySelector('#gdFrame');
              return { frame: !!f, products: document.querySelectorAll('#gdFrame').length, overflow: document.documentElement.scrollWidth > innerWidth + 1 };
            }""")
            got['errors'] = errs[:6]
            report[name] = got
            ctx.close()
        b.close()
    print(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
