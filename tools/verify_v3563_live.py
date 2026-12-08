"""🎟️ 라이브(dk-signal.vercel.app) 보안문자 한글 자판 확인 (v3.56.3)

    python3 tools/verify_v3563_live.py

 · 라이브 games/ticketing.html 에 변환 코드가 올라갔는지
 · 실제 보안문자를 두벌식 자모로 쳐서 통과하는지 (모달 닫힘)
 · 안내 문구 · 앱 버전 3.56.3 · /api/ticketing 0판
 · 기록이 쌓이지 않게 보안문자 통과 직후 멈춥니다.
"""
import asyncio
import json
import os
import pathlib
import sys
import urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

BASE = 'https://dk-signal.vercel.app'
OUT = pathlib.Path('/workspace/downloads/dk-signal')
PASS, FAIL = [], []
DUBEOLSIK = {
    'Q': 'ㅂ', 'W': 'ㅈ', 'E': 'ㄷ', 'R': 'ㄱ', 'T': 'ㅅ', 'Y': 'ㅛ', 'U': 'ㅕ', 'I': 'ㅑ', 'O': 'ㅐ', 'P': 'ㅔ',
    'A': 'ㅁ', 'S': 'ㄴ', 'D': 'ㅇ', 'F': 'ㄹ', 'G': 'ㅎ', 'H': 'ㅗ', 'J': 'ㅓ', 'K': 'ㅏ', 'L': 'ㅣ',
    'Z': 'ㅋ', 'X': 'ㅌ', 'C': 'ㅊ', 'V': 'ㅍ', 'B': 'ㅠ', 'N': 'ㅜ', 'M': 'ㅡ',
    '2': '2', '3': '3', '4': '4', '5': '5', '6': '6', '7': '7', '8': '8', '9': '9',
}


def ck(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(('PASS ' if ok else 'FAIL ') + name + ((' :: ' + str(detail)[:300]) if detail != '' else ''))


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])
        pg = await b.new_page(viewport={"width": 1280, "height": 940})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))

        await pg.goto(BASE + '/games/ticketing.html?lang=ko', wait_until='domcontentloaded')
        await pg.wait_for_timeout(900)
        src = await pg.content()
        ck('라이브 게임 문서에 한글→영문 변환 코드', 'HANGUL_KEY' in src and 'hangulKeys' in src and 'capNorm' in src)
        ck('라이브 게임 문서에 안내 문구', '한글 자판 그대로 쳐도 영문으로 바뀌어요' in src)

        await pg.click('#diffChips [data-diff="easy"]')
        await pg.click('#btnRefresh')
        await pg.wait_for_selector('#btnRefresh.is-pulse', timeout=9000)
        await pg.click('#btnRefresh')
        await pg.wait_for_selector('#schedList .sr-btn.is-live', timeout=7000)
        await pg.click('#schedList .sr-btn.is-live')
        await pg.wait_for_selector('#cap:not([hidden])', timeout=30000)
        await pg.wait_for_timeout(400)

        code = await pg.evaluate("() => Array.from(document.querySelectorAll('#capSvg text')).map(t=>t.textContent).join('')")
        jamo = ''.join(DUBEOLSIK.get(c, c) for c in code)
        await pg.fill('#capInput', '')
        await pg.focus('#capInput')
        await pg.keyboard.type(jamo)
        await pg.wait_for_timeout(120)
        got = await pg.input_value('#capInput')
        ck(f'라이브 · 보안문자 {code} 를 자모로 → {code}', got == code, {'typed': jamo, 'got': got})
        OUT.mkdir(parents=True, exist_ok=True)
        await pg.screenshot(path=str(OUT / 'v3563-live-captcha-hangul.png'))
        await pg.click('#capOk')
        await pg.wait_for_timeout(700)
        hidden = await pg.evaluate("() => document.getElementById('cap').hidden")
        ck('라이브 · 자모로 통과 (모달 닫힘)', hidden is True, hidden)
        if not hidden:
            await pg.screenshot(path=str(OUT / 'v3563-live-captcha-fail.png'))

        cfg = json.load(urllib.request.urlopen(BASE + '/api/config', timeout=20))
        ck('라이브 /api/config 3.56.3', cfg.get('version') == '3.56.3', cfg.get('version'))
        tk = json.load(urllib.request.urlopen(BASE + '/api/ticketing', timeout=20))
        ck('라이브 누적 0판 · 랭킹 빔', tk['total']['plays'] == 0 and all(not tk['leaderboard'][m] for m in ('easy', 'normal', 'final')), tk['total'])
        ck('페이지 오류 없음', not errs, errs[:3])
        await b.close()

    print('\n%s — %d/%d' % ('OK' if not FAIL else 'FAIL', len(PASS), len(PASS) + len(FAIL)))
    sys.exit(0 if not FAIL else 1)


if __name__ == '__main__':
    asyncio.run(main())
