#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.62.0 목 API 검수 — 주간 한정 배너·12주 아카이브·팬아트 갤러리를 실제 화면으로 확인.

실제 Upstash에는 쓰지 않습니다(로컬 mock). 결과: tools/shots-362/weekly-*.png · fanart-*.png
"""
import os, json, threading, socketserver, http.server, functools, base64, io as pyio
from playwright.sync_api import sync_playwright

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.path.join(APP, 'tools', 'shots-362')
os.makedirs(OUT, exist_ok=True)

NOW = 1797000000000  # mock 시각(2026-12 중순)


def png_data(color):
    # 1x1 PNG
    b = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')
    return 'data:image/png;base64,' + base64.b64encode(b).decode()


WEEKS = [
    ('W01', '🎫', '1호 시크릿 티켓', 17, 'now'),
    ('W02', '🌰', '시크릿 도토리', 0, 'lock'),
    ('W03', '🐺', '미드나잇 울프', 0, 'lock'),
    ('W04', '⭐', '20시의 북극성', 0, 'lock'),
    ('W05', '🔫', '한 발의 승부', 0, 'lock'),
    ('W06', '🪶', '라칸의 황금 깃털', 0, 'lock'),
    ('W07', '🐰', '딮끼 수호단', 0, 'lock'),
    ('W08', '💡', '딮붕이 점등식', 0, 'lock'),
    ('W09', '⏱️', '0초대의 전설', 0, 'lock'),
    ('W10', '🔥', '꺾이지 않는 딮기심', 0, 'lock'),
    ('W11', '🎟️', '황금 티켓의 주인', 0, 'lock'),
    ('W12', '👑', '디플러스 로스터 완전체', 0, 'lock'),
]


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.startswith('/api/ticketing?weekly=1'):
            weeks = []
            for i, (wid, em, title, sold, st) in enumerate(WEEKS):
                weeks.append({'id': wid, 'seq': i, 'state': st, 'opensAt': NOW - 86400000, 'closesAt': NOW + 86400000,
                              'sold': sold, 'remaining': 50 - sold,
                              'title': title if st == 'now' else '', 'emoji': em if st == 'now' else '',
                              'pin': ('wk/w01-ticket' if i == 0 else '') if st == 'now' else '',
                              'desc': '딮기 시그널 첫 번째 한정판의 주인, 단 50자리' if i == 0 else '',
                              'mine': 0})
            return self._json({'ok': True, 'season': 1, 'limit': 50, 'now': NOW, 'current': 0, 'mySeq': 0, 'weeks': weeks})
        if self.path.startswith('/api/cheer?fa=list'):
            items = []
            for i in range(4):
                items.append({'id': 'fa%d' % i, 'ts': NOW - i * 3600000, 'nick': ['도토리단_712', '현준이누나', '딜기버섯', '민트초코'][i],
                              'player': ['doran', 'kanavi', 'showmaker', 'all'][i], 'kind': 'draw' if i % 2 == 0 else 'file',
                              'comment': ['도란 응원 그림!', '정글 고양이', '북극성 왕관', '다섯 명 다 내 편'][i],
                              'thumb': png_data('#fff'), 'w': 900, 'h': 900, 'hearts': 3 + i})
            return self._json({'ok': True, 'items': items, 'total': 4, 'hasMore': False})
        if self.path.startswith('/api/'):
            return self._json({'ok': False, 'error': 'mock'}, 404)
        return super().do_GET()


def serve():
    handler = functools.partial(H, directory=APP)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(('127.0.0.1', 8933), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def main():
    httpd = serve()
    base = 'http://127.0.0.1:8933/'
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        for name, w, h in [('mobile', 390, 844), ('pc', 1280, 800)]:
            ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, timezone_id='Asia/Seoul')
            page = ctx.new_page()
            errs = []
            page.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
            page.goto(base + '?tab=game', wait_until='domcontentloaded')
            page.wait_for_timeout(1800)
            page.evaluate("document.querySelectorAll('#supPop,#votePop,#upPop').forEach(e=>{e.hidden=true;e.style.display='none';});")
            page.evaluate("document.querySelector('#gpSwitch [data-gp-view=\"title\"]').click()")
            page.wait_for_timeout(1500)
            page.screenshot(path=os.path.join(OUT, 'weekly-%s.png' % name))
            page.evaluate("window.scrollBy(0, 620)")
            page.wait_for_timeout(600)
            page.screenshot(path=os.path.join(OUT, 'weekly2-%s.png' % name))
            page.evaluate("document.querySelector('[data-tab=\"cheer\"]').click()")
            page.wait_for_timeout(700)
            page.evaluate("document.querySelector('[data-fc-view=\"book\"]') && document.querySelector('[data-fc-view=\"book\"]').click()")
            page.wait_for_timeout(700)
            page.evaluate("document.querySelector('[data-bk-tab=\"fa\"]').click()")
            page.wait_for_timeout(1500)
            page.screenshot(path=os.path.join(OUT, 'fanart-mock-%s.png' % name))
            m = page.evaluate("""() => ({
              overflowX: document.documentElement.scrollWidth > innerWidth + 1,
              wkRows: document.querySelectorAll('.wk-row').length,
              wkTiles: document.querySelectorAll('.wk-tile').length,
              faCards: document.querySelectorAll('.fa-card').length,
              ca: (()=>{const e=document.querySelector('#wkClock');return e?e.textContent:''})()
            })""")
            print(name, json.dumps(m, ensure_ascii=False), errs[:3])
            ctx.close()
        b.close()
    httpd.shutdown()


if __name__ == '__main__':
    main()
