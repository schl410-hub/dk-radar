"""🎟️ 보안문자 · 두벌식 한글 자판 → QWERTY 자동 변환 확인 (v3.56.3)

    python3 tools/check_hangul_captcha_v3563.py

 · 자모(ㅁ·ㄴ·ㅏ) · 완성형 음절(가·과·안·값) · 된소리 → 영문 대문자
 · IME 조합(CDP Input.imeSetComposition → insertText) 뒤에도 영문으로 정리
 · 6자에서 멈춤 · 영문 소문자·기호 규칙 그대로
 · 실제 보안문자를 두벌식 자모로 쳐도 통과(모달 닫힘) — 화면 흐름까지
 · games/ticketing.html · mini-apps/dk-ticketing-sim/index.html 두 문서 모두
 · 안내 문구 10개국어
"""
import asyncio
import functools
import http.server
import os
import pathlib
import re
import sys
import threading

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

ROOT = pathlib.Path("/workspace")   # 앱(games) 과 미니앱을 한 서버로
PASS, FAIL, ERRS = [], [], []

DUBEOLSIK = {
    'Q': 'ㅂ', 'W': 'ㅈ', 'E': 'ㄷ', 'R': 'ㄱ', 'T': 'ㅅ', 'Y': 'ㅛ', 'U': 'ㅕ', 'I': 'ㅑ', 'O': 'ㅐ', 'P': 'ㅔ',
    'A': 'ㅁ', 'S': 'ㄴ', 'D': 'ㅇ', 'F': 'ㄹ', 'G': 'ㅎ', 'H': 'ㅗ', 'J': 'ㅓ', 'K': 'ㅏ', 'L': 'ㅣ',
    'Z': 'ㅋ', 'X': 'ㅌ', 'C': 'ㅊ', 'V': 'ㅍ', 'B': 'ㅠ', 'N': 'ㅜ', 'M': 'ㅡ',
    '2': '2', '3': '3', '4': '4', '5': '5', '6': '6', '7': '7', '8': '8', '9': '9',
}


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


async def to_captcha(pg, base, doc):
    """예매 오픈 → 대기열 → 보안문자 모달까지 (사람이 하는 그대로)"""
    await pg.goto(base + doc + '?lang=ko', wait_until='domcontentloaded')
    await pg.wait_for_timeout(600)
    await pg.click('#diffChips [data-diff="easy"]')
    await pg.click('#btnRefresh')
    await pg.wait_for_selector('#btnRefresh.is-pulse', timeout=8000)
    await pg.click('#btnRefresh')
    await pg.wait_for_selector('#schedList .sr-btn.is-live', timeout=6000)
    await pg.click('#schedList .sr-btn.is-live')
    await pg.wait_for_selector('#cap:not([hidden])', timeout=25000)
    await pg.wait_for_timeout(350)


async def typed(pg, text):
    await pg.fill('#capInput', '')
    await pg.focus('#capInput')
    await pg.keyboard.type(text)
    await pg.wait_for_timeout(60)
    return await pg.input_value('#capInput')


async def main():
    srv = Server(ROOT, 8842)
    base = 'http://127.0.0.1:8842'
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])
            ctx = await b.new_context(viewport={"width": 1280, "height": 900}, locale="ko-KR", timezone_id="Asia/Seoul")
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: ERRS.append(str(e)[:200]))

            docs = [('/work/dk-radar/games/ticketing.html', '앱'), ('/mini-apps/dk-ticketing-sim/index.html', '미니앱')]
            for doc, tag in docs:
                await to_captcha(pg, base, doc)

                v = await typed(pg, 'ㅁㄴㅏ')
                ck(f'{tag} · 자모 ㅁㄴㅏ → ASK', v == 'ASK', v)
                v = await typed(pg, '가')
                ck(f'{tag} · 음절 가 → RK', v == 'RK', v)
                v = await typed(pg, '가나다')
                ck(f'{tag} · 가나다 → RKSKEK', v == 'RKSKEK', v)
                v = await typed(pg, '과')
                ck(f'{tag} · 겹모음 과 → RHK', v == 'RHK', v)
                v = await typed(pg, '안')
                ck(f'{tag} · 받침 안 → DKS', v == 'DKS', v)
                v = await typed(pg, '값')
                ck(f'{tag} · 겹받침 값 → RKQT', v == 'RKQT', v)
                v = await typed(pg, '까')
                ck(f'{tag} · 된소리 까 → RK', v == 'RK', v)
                v = await typed(pg, 'ㅁㄴㅏㄹㅇㅎㄷ')
                ck(f'{tag} · 7자 → 6자에서 멈춤', v == 'ASKFDG', v)
                v = await typed(pg, 'abc123')
                ck(f'{tag} · 영문 소문자 → 대문자', v == 'ABC123', v)
                v = await typed(pg, 'a!b@c#')
                ck(f'{tag} · 기호는 버림', v == 'ABC', v)

                # IME 조합 — 실제 크로미움 입력 파이프라인(조합 → 확정)
                await pg.fill('#capInput', '')
                await pg.focus('#capInput')
                cdp = await ctx.new_cdp_session(pg)
                try:
                    await cdp.send('Input.imeSetComposition', {'text': 'ㄱ', 'selectionStart': 1, 'selectionEnd': 1})
                    await pg.wait_for_timeout(50)
                    await cdp.send('Input.imeSetComposition', {'text': '가', 'selectionStart': 1, 'selectionEnd': 1})
                    await pg.wait_for_timeout(50)
                    await cdp.send('Input.insertText', {'text': '가'})
                    await pg.wait_for_timeout(150)
                    v = await pg.input_value('#capInput')
                    ck(f'{tag} · IME 조합(가) 확정 → RK', v == 'RK', v)
                    await cdp.send('Input.imeSetComposition', {'text': 'ㅅ', 'selectionStart': 1, 'selectionEnd': 1})
                    await pg.wait_for_timeout(50)
                    await cdp.send('Input.insertText', {'text': 'ㅅ'})
                    await pg.wait_for_timeout(150)
                    v = await pg.input_value('#capInput')
                    ck(f'{tag} · 이어 친 자모 ㅅ → RKT', v == 'RKT', v)
                except Exception as e:
                    ck(f'{tag} · IME 조합 시뮬레이션', False, repr(e)[:200])
                finally:
                    try:
                        await cdp.detach()
                    except Exception:
                        pass

                # 실제 보안문자를 두벌식 자모로 쳐서 통과
                code = await pg.evaluate("() => Array.from(document.querySelectorAll('#capSvg text')).map(t=>t.textContent).join('')")
                jamo = ''.join(DUBEOLSIK.get(c, c) for c in code)
                await pg.fill('#capInput', '')
                await pg.focus('#capInput')
                await pg.keyboard.type(jamo)
                await pg.wait_for_timeout(80)
                got = await pg.input_value('#capInput')
                ck(f'{tag} · 보안문자 {code} 자모 입력 → {code}', got == code, {'typed': jamo, 'got': got})
                await pg.click('#capOk')
                await pg.wait_for_timeout(600)
                hidden = await pg.evaluate("() => document.getElementById('cap').hidden")
                ck(f'{tag} · 자모로 통과 (모달 닫힘)', hidden is True, hidden)

                hint = await pg.evaluate("""() => {
                  const el = document.querySelector('.cap-foot .cap-hint');
                  return el ? {text: el.textContent.trim(), color: getComputedStyle(el).color} : null; }""")
                ck(f'{tag} · 한글 자판 안내 한 줄', bool(hint) and '한글' in hint['text'], hint)

            # 안내 문구 10개국어 — 한글 누수 0
            for lang, want in [('en', 'Korean keyboard'), ('ja', '韓国語'), ('zh', '韩文键盘'), ('tw', '韓文鍵盤'),
                               ('vi', 'tiếng Hàn'), ('es', 'teclado coreano'), ('pt', 'teclado coreano'),
                               ('th', 'คีย์บอร์ดเกาหลี'), ('id', 'Keyboard Korea')]:
                await pg.goto(base + '/work/dk-radar/games/ticketing.html?lang=' + lang, wait_until='domcontentloaded')
                await pg.wait_for_timeout(500)
                txt = await pg.evaluate("() => document.querySelector('.cap-foot .cap-hint').textContent.trim()")
                ck(f'{lang} · 안내 문구 번역', want in txt and not re.search(r'[가-힣]', txt), txt)

            await b.close()
    finally:
        srv.stop()

    if ERRS:
        print('PAGE ERRORS:', ERRS[:5])
    total = len(PASS) + len(FAIL)
    print('\n%s — %d/%d' % ('OK' if not FAIL and not ERRS else 'FAIL', len(PASS), total))
    sys.exit(0 if not FAIL and not ERRS else 1)


if __name__ == '__main__':
    asyncio.run(main())
