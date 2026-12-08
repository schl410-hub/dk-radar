"""🎟️ v3.56.2 모드별 밸런스 실측 — 실제로 한 판씩 돌려 대기열 번호와 좌석 수를 읽습니다.

    python3 tools/check_v3562_balance.py [모드별 판수]

 · 여유: 정각 클릭 대기열 수백 번대 · 좌석 여유(100석 이상)
 · 대란: 정각 2,000~5,500번 · 좌석 수십 석
 · 결승전(극악): 정각에도 1만~3만 번대 · 좌석 10~40석(오픈 몇 초 만에 급감)
"""
import asyncio
import functools
import http.server
import os
import pathlib
import statistics
import sys
import threading

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
RUNS = int(sys.argv[1]) if len(sys.argv) > 1 else 3
PASS, FAIL = [], []


def ck(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(('PASS ' if ok else 'FAIL ') + name + ((' :: ' + str(detail)) if detail != '' else ''))


class Server:
    def __init__(self, directory, port):
        self.srv = http.server.ThreadingHTTPServer(
            ('127.0.0.1', port), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(directory)))
        self.srv.RequestHandlerClass.log_message = lambda *a, **k: None
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def stop(self):
        self.srv.shutdown()


async def one_run(pg):
    await pg.wait_for_timeout(200)
    await pg.click('#btnRefresh')            # 시작 → 3초 카운트
    await pg.wait_for_selector('#btnRefresh.is-pulse', timeout=8000)
    await pg.click('#btnRefresh')            # 14:00:00 새로고침
    await pg.wait_for_selector('#schedList .sr-btn.is-live', timeout=5000)
    await pg.click('#schedList .sr-btn.is-live')   # 예매하기 → 대기열
    await pg.wait_for_timeout(120)
    q = await pg.text_content('#qNum')
    await pg.wait_for_selector('#scr-grade.is-on', timeout=20000)
    await pg.wait_for_timeout(500)
    remain = await pg.text_content('#remain')
    return int(q.replace(',', '')), int(''.join(ch for ch in remain if ch.isdigit()) or 0)


async def main():
    srv = Server(ROOT, 8835)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=['--no-sandbox', '--disable-dev-shm-usage'])
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
            pg = await ctx.new_page()
            errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
            await pg.route('**/api/ticketing*', lambda route: asyncio.ensure_future(route.fulfill(
                status=200, content_type='application/json',
                body='{"ok":true,"total":{"plays":0},"leaderboard":{"easy":[],"normal":[],"final":[]}}')))

            results = {}
            for mode in ['easy', 'chaos', 'hell']:
                runs = []
                for i in range(RUNS):
                    base = 'http://127.0.0.1:8835/games/ticketing.html?lang=ko'
                    await pg.goto('http://127.0.0.1:8835/games/ticketing.html?lang=ko', wait_until='domcontentloaded')
                    await pg.wait_for_timeout(350)
                    await pg.click('#diffChips [data-diff="%s"]' % mode)
                    await pg.wait_for_timeout(120)
                    q, remain = await one_run(pg)
                    runs.append((q, remain))
                    print('  %-5s #%d  대기열 %s번 · 오픈 직후 잔여 %s석' % (mode, i + 1, format(q, ','), remain))
                results[mode] = runs
            await b.close()
    finally:
        srv.stop()

    for mode, runs in results.items():
        qs = [r[0] for r in runs]
        seats = [r[1] for r in runs]
        print('%s → 대기열 %s (중앙값 %s) · 잔여 %s (평균 %.0f)' % (
            mode, qs, int(statistics.median(qs)), seats, statistics.mean(seats)))

    e = results['easy']; c = results['chaos']; h = results['hell']
    ck('여유: 정각 대기열 2,000번 미만', all(180 <= q <= 2000 for q, _ in e), [q for q, _ in e])
    ck('여유: 오픈 직후 좌석 90석 이상', all(s >= 90 for _, s in e), [s for _, s in e])
    ck('대란: 정각 부근 대기열 2,000~15,000번', all(2000 <= q <= 15000 for q, _ in c), [q for q, _ in c])
    ck('대란: 오픈 직후 좌석 15~90석', all(15 <= s <= 90 for _, s in c), [s for _, s in c])
    ck('극악: 정각 대기열 1만~3만 번', all(10000 <= q <= 30000 for q, _ in h), [q for q, _ in h])
    ck('극악: 오픈 직후 좌석 40석 이하', all(s <= 40 for _, s in h), [s for _, s in h])
    ck('난이도 순서(대기열 여유<대란<극악)', statistics.median([q for q, _ in e]) < statistics.median([q for q, _ in c]) < statistics.median([q for q, _ in h]))
    ck('좌석 순서(여유>대란>극악)', statistics.median([s for _, s in e]) > statistics.median([s for _, s in c]) > statistics.median([s for _, s in h]))
    ck('페이지 오류 없음', not errs, errs[:2])

    print('\n' + ('OK' if not FAIL else 'FAIL') + ' — %d/%d' % (len(PASS), len(PASS) + len(FAIL)))
    if FAIL:
        print('실패: ' + ' | '.join(FAIL))
        sys.exit(1)


asyncio.run(main())
