#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""칭호 자동 해금·명판·토스트 확인 (로컬 · 카운터 주입)"""
import os, json, threading, functools, socketserver, http.server
from playwright.sync_api import sync_playwright

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.path.join(APP, 'tools', 'shots-362')

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def serve():
    h = functools.partial(Q, directory=APP)
    socketserver.TCPServer.allow_reuse_address = True
    s = socketserver.TCPServer(('127.0.0.1', 8935), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s

def main():
    httpd = serve()
    base = 'http://127.0.0.1:8935/'
    ct = {
      'goods.win.real': 2, 'goods.win.practice': 3, 'goods.plays': 12, 'goods.winStreak': 5,
      'goods.mark.doran': 1, 'goods.mark.showmaker': 1, 'goods.goalHit': 2, 'goods.goalChange': 3,
      'goods.soldout': 5, 'goods.quick500': 1, 'goods.uniq.doran': 3, 'goods.uniqAll': 1,
      'cheer.posts': 3, 'cheer.seconds': 100, 'song.posts': 5, 'book.posts': 1, 'book.all5': 1,
      'survey.done': 3, 'visit.days': 8, 'visit.streak': 8, 'mypick.all5': 1, 'theme.both': 1,
      'ticket.iseonjwa': 5, 'ticket.plays': 4
    }
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.add_init_script("localStorage.setItem('dk.signal.titles.ct.v1', %s);" % json.dumps(json.dumps(ct)))
        page.goto(base + '?tab=game', wait_until='domcontentloaded')
        page.wait_for_timeout(1500)
        page.evaluate("document.querySelectorAll('#supPop,#votePop,#upPop').forEach(e=>{e.hidden=true;e.style.display='none';});")
        page.evaluate("document.querySelector('#gpSwitch [data-gp-view=\"title\"]').click()")
        page.wait_for_timeout(1200)
        n = page.evaluate("Object.keys(JSON.parse(localStorage.getItem('dk.signal.titles.v1')||'{}').owned||{}).length")
        toast = page.evaluate("(document.querySelector('#dktToast')||{}).textContent||''")
        page.screenshot(path=os.path.join(OUT, 'titles-unlocked.png'))
        print('owned', n, 'toast', toast.strip()[:60], 'errors', errs[:2])
        ctx.close(); b.close()
    httpd.shutdown()

if __name__ == '__main__':
    main()
