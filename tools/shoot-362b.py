#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.62.0 로컬 검수 2 — 영어 화면 · 팬아트 코너 · 플레이리스트"""
import os, threading, functools, http.server, socketserver, json
from playwright.sync_api import sync_playwright

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.path.join(APP, 'tools', 'shots-362')
os.makedirs(OUT, exist_ok=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    handler = functools.partial(Quiet, directory=APP)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(('127.0.0.1', 8932), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def clean(page):
    page.evaluate("document.querySelectorAll('#supPop,#votePop,#upPop').forEach(e=>{e.hidden=true;e.style.display='none';}); document.body.classList.remove('is-sheet');")


def main():
    httpd = serve()
    base = 'http://127.0.0.1:8932/'
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        for lang in ['en', 'ja']:
            ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                locale='ko-KR', timezone_id='Asia/Seoul')
            page = ctx.new_page()
            errs = []
            page.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
            page.goto(base + '?tab=game&lang=' + lang, wait_until='domcontentloaded')
            page.wait_for_timeout(2200)
            clean(page)
            page.evaluate("document.querySelector('#gpSwitch [data-gp-view=\"title\"]').click()")
            page.wait_for_timeout(1200)
            page.screenshot(path=os.path.join(OUT, 'titles-%s.png' % lang))
            # 팬아트
            page.evaluate("document.querySelector('[data-tab=\"cheer\"]').click()")
            page.wait_for_timeout(900)
            page.evaluate("document.querySelector('[data-fc-view=\"book\"]') && document.querySelector('[data-fc-view=\"book\"]').click()")
            page.wait_for_timeout(900)
            page.evaluate("document.querySelector('[data-bk-tab=\"fa\"]').click()")
            page.wait_for_timeout(1400)
            page.screenshot(path=os.path.join(OUT, 'fanart-%s.png' % lang))
            page.evaluate("document.querySelector('[data-fa-up]'); document.querySelector('[data-fa-up]').click()")
            page.wait_for_timeout(900)
            page.screenshot(path=os.path.join(OUT, 'fanart-up-%s.png' % lang))
            m = page.evaluate("""() => ({
              overflowX: document.documentElement.scrollWidth > innerWidth + 1,
              faTabKeys: [...document.querySelectorAll('#faPane [data-i18n]')].map(e=>e.textContent).filter(t=>/^dkt\\./.test(t)),
              langLeak: [...document.querySelectorAll('#faPane')].map(e=>e.textContent).join(' ').match(/[가-힣]{2,}/g),
              breakImgs: [...document.images].filter(i=>!i.complete||i.naturalWidth===0).length
            })""")
            print(lang, json.dumps(m, ensure_ascii=False)[:400], 'errors', errs[:3])
            ctx.close()
        b.close()
    httpd.shutdown()


if __name__ == '__main__':
    main()
