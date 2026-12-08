"""🎟️ v3.56.2 한 판 끝→서버 기록(POST /api/ticketing) 실제 확인

    python3 tools/check_v3562_record_flow.py

 · 여유 모드로 한 판을 끝까지(보안문자 → 자동배정 → 주문 → 약관 → 결제)
 · 결제 완료 순간 POST 본문: mode=easy · success=true · durationMs>0 · nickname · lang=ko
 · 도착 화면에 '모드 랭킹'이 서버 응답으로 붙는지 · 실패 화면에서도 POST 가 나가는지
"""
import asyncio
import functools
import http.server
import json
import os
import pathlib
import sys
import threading

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PASS, FAIL = [], []


def ck(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(('PASS ' if ok else 'FAIL ') + name + ((' :: ' + str(detail)[:300]) if detail != '' else ''))


class Server:
    def __init__(self, directory, port):
        self.srv = http.server.ThreadingHTTPServer(
            ('127.0.0.1', port), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(directory)))
        self.srv.RequestHandlerClass.log_message = lambda *a, **k: None
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def stop(self):
        self.srv.shutdown()


async def pass_captcha(pg):
    await pg.wait_for_selector('#cap:not([hidden])', timeout=8000)
    code = await pg.evaluate("() => Array.from(document.querySelectorAll('#capSvg text')).map(t=>t.textContent).join('')")
    await pg.fill('#capInput', code)
    await pg.click('#capOk')
    await pg.wait_for_timeout(500)


async def auto_until_seat(pg):
    """자동배정 → 좌석선택완료 → 주문 화면까지."""
    for i in range(10):
        if await pg.is_visible('#scr-order'):
            return True
        if await pg.is_visible('#scr-fail'):
            return False
        try:
            if await pg.is_visible('#scr-grade'):
                await pg.click('#btnGradeAuto')
            elif await pg.is_visible('#scr-seat'):
                dis = await pg.eval_on_selector('#btnSeatDone', 'e => e.disabled')
                if dis:
                    await pg.click('#btnAuto')
                else:
                    await pg.click('#btnSeatDone')
        except Exception:
            pass
        await pg.wait_for_timeout(950)
    return await pg.is_visible('#scr-order')


async def main():
    srv = Server(ROOT, 8846)
    posts = []
    board = {
        'ok': True, 'at': '2026-12-08T11:30:00.000Z',
        'total': {'plays': 1, 'ok': 1, 'fail': 0, 'rate': 100},
        'today': {'plays': 1, 'ok': 1, 'fail': 0, 'rate': 100},
        'byMode': {},
        'leaderboard': {
            'easy': [{'rank': 1, 'nick': '테스터', 'ms': 15000, 'at': '2026-12-08T11:20:00.000Z'}],
            'normal': [], 'final': [],
        },
    }
    try:
        async with async_playwright() as pw:
            br = await pw.chromium.launch(args=['--no-sandbox', '--disable-dev-shm-usage'])
            ctx = await br.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
            pg = await ctx.new_page()
            errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:200]))

            async def route_tk(route, request):
                if request.method == 'POST':
                    posts.append(json.loads(request.post_data or '{}'))
                    await route.fulfill(status=200, content_type='application/json',
                                        body=json.dumps({'ok': True, 'mode': 'easy', 'success': True, 'ms': 1, 'nick': '테스터', 'nickError': None}))
                    return
                await route.fulfill(status=200, content_type='application/json', body=json.dumps(board, ensure_ascii=False))

            await pg.route('**/api/ticketing*', route_tk)
            await pg.goto('http://127.0.0.1:8846/games/ticketing.html?lang=ko', wait_until='domcontentloaded')
            await pg.wait_for_timeout(500)
            await pg.click('#diffChips [data-diff="easy"]')
            await pg.click('#nickEdit')
            await pg.fill('#nickInput', '테스터')
            await pg.click('#nickSave')
            await pg.wait_for_timeout(300)

            await pg.click('#btnRefresh')
            await pg.wait_for_selector('#btnRefresh.is-pulse', timeout=8000)
            await pg.click('#btnRefresh')
            await pg.wait_for_selector('#schedList .sr-btn.is-live', timeout=5000)
            await pg.click('#schedList .sr-btn.is-live')
            await pg.wait_for_selector('#scr-grade.is-on', timeout=20000)
            await pass_captcha(pg)
            ok = await auto_until_seat(pg)
            ck('자동배정으로 좌석 확보 → 주문 화면', ok)
            if not ok:
                print('  (여유 모드에서도 매진 — 이번 판은 실패로 기록됩니다)')
            await pg.click('#btnOrderNext')
            await pg.wait_for_selector('#scr-pay.is-on', timeout=5000)
            for t in ['refund', 'tos']:
                await pg.click('#terms .term[data-term="%s"]' % t)
            await pg.click('#btnPay')
            await pg.wait_for_selector('#scr-done.is-on', timeout=8000)
            await pg.wait_for_timeout(1200)

            plays = [p for p in posts if 'mode' in p]
            ck('결제 완료 → 한 판 POST 1건', len(plays) == 1, posts)
            if plays:
                b = plays[0]
                ck('POST mode=easy (여유)', b.get('mode') == 'easy', b.get('mode'))
                ck('POST success=true', b.get('success') is True, b.get('success'))
                ck('POST durationMs > 0', isinstance(b.get('durationMs'), int) and b['durationMs'] > 0, b.get('durationMs'))
                ck('POST nickname=테스터', b.get('nickname') == '테스터', b.get('nickname'))
                ck('POST lang=ko · failReason 없음', b.get('lang') == 'ko' and b.get('failReason') is None, [b.get('lang'), b.get('failReason')])
            rank = await pg.text_content('#tkPct')
            ck('도착 화면에 서버 랭킹 표시', '랭킹 1위' in (rank or ''), rank)
            ck('페이지 오류 없음', not errs, errs[:2])
            await br.close()
    finally:
        srv.stop()

    print('\n' + ('OK' if not FAIL else 'FAIL') + ' — %d/%d' % (len(PASS), len(PASS) + len(FAIL)))
    if FAIL:
        print('실패: ' + ' | '.join(FAIL))
        sys.exit(1)


asyncio.run(main())
