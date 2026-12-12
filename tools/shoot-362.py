#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.62.0 로컬 검수 — 게임 탭·칭호 도감·팬아트·굿즈 게임을 띄워 스크린샷과 계측을 남깁니다.

  python3 tools/shoot-362.py
결과: work/dk-radar/tools/shots-362/*.png
"""
import os, sys, threading, functools, http.server, socketserver, json, time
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
    httpd = socketserver.TCPServer(('127.0.0.1', 8931), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd

def main():
    httpd = serve()
    base = 'http://127.0.0.1:8931/'
    shots = []
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        for name, w, h in [('mobile', 390, 844), ('pc', 1280, 800)]:
            ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2,
                                locale='ko-KR', timezone_id='Asia/Seoul')
            page = ctx.new_page()
            errs = []
            page.on('console', lambda m: errs.append('CONSOLE ' + m.text) if m.type == 'error' else None)
            page.on('response', lambda r: errs.append('404 ' + r.url.replace(base, '')) if r.status == 404 else None)
            page.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
            page.on('requestfailed', lambda r: errs.append('REQFAIL ' + r.url.split('/')[-1]) if '/api/' not in r.url else None)
            page.goto(base + '?tab=game', wait_until='domcontentloaded')
            page.wait_for_timeout(2200)
            # 진입 팝업(서포트·투표·업데이트 안내) 닫기
            for sel in ['#supPopClose', '#votePopClose', '#votePopDone', '#upPopClose', '#upPopOk']:
                try:
                    el = page.query_selector(sel)
                    if el and el.is_visible():
                        el.click()
                        page.wait_for_timeout(400)
                except Exception:
                    pass
            page.evaluate("document.querySelectorAll('#supPop,#votePop,#upPop').forEach(e=>{e.hidden=true;e.style.display='none';}); document.body.classList.remove('is-sheet');")
            page.wait_for_timeout(500)
            page.screenshot(path=os.path.join(OUT, 'game-%s.png' % name), full_page=False)
            # 도감·칭호
            page.evaluate("document.querySelector('#gpSwitch [data-gp-view=\"title\"]').click()")
            page.wait_for_timeout(1600)
            page.screenshot(path=os.path.join(OUT, 'titles-%s.png' % name), full_page=False)
            page.evaluate("window.scrollBy(0, 680)")
            page.wait_for_timeout(700)
            page.screenshot(path=os.path.join(OUT, 'titles2-%s.png' % name), full_page=False)
            # 굿즈 게임
            page.evaluate("document.querySelector('#gpSwitch [data-gp-view=\"ticket\"]').click()")
            page.evaluate("document.querySelectorAll('#supPop,#votePop,#upPop').forEach(e=>{e.hidden=true;e.style.display='none';}); document.body.classList.remove('is-sheet');")
            page.wait_for_timeout(500)
            page.evaluate("document.querySelector('[data-goods-open]').click()")
            page.wait_for_timeout(2600)
            page.screenshot(path=os.path.join(OUT, 'goods-%s.png' % name), full_page=False)
            m = page.evaluate("""() => {
              const r = {};
              r.overflowX = document.documentElement.scrollWidth > window.innerWidth + 1;
              r.titleCount = document.querySelectorAll('#dktDex .cp-card').length;
              r.plates = document.querySelectorAll('.cp').length;
              r.imgs = [...document.images].filter(i => !i.complete || i.naturalWidth === 0).length;
              r.lang = window.I18N.lang;
              return r;
            }""")
            print(name, json.dumps(m, ensure_ascii=False), 'console errors:', len(errs))
            for e in errs[:6]:
                print('  !', e[:160])
            ctx.close()
        b.close()
    httpd.shutdown()

if __name__ == '__main__':
    main()
