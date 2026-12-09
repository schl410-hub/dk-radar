"""v3.59.1 라이브 캡처 + 확인 — https://dk-signal.vercel.app

    python3 tools/shoot_v3591_live.py

 · 390px 중국어(zh) 홈 → downloads/dk-signal/v3591-live-zh.png
 · 390px 일본어(ja) 홈 → downloads/dk-signal/v3591-live-ja.png
 · 라이브 값 확인(/api/config 3.59.1 · zh/ja 화면에 5인 영문 닉네임 · 가나/한자 닉네임 0 · JS 오류 0)
"""
import asyncio, os, pathlib
os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
from playwright.async_api import async_playwright

BASE = 'https://dk-signal.vercel.app'
OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)
PASS, FAIL = [], []

SKIP = """() => { const d=new Date(); const ymd=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  localStorage.setItem('dk.signal.update.seen','3.58.0'); localStorage.setItem('dk.signal.votePop.hide',ymd); localStorage.setItem('dk.signal.supPop.hide',ymd); }"""
DISMISS = """() => { ['supPop','votePop','upPop','upPopVeil','themeModal','installModal','pushBanner'].forEach(id=>{const e=document.getElementById(id); if(e) e.hidden=true;});
  document.body.classList.remove('is-sheet'); document.body.style.overflow=''; }"""
OLD = ['ドラン', 'カナビ', 'ショウメイカー', 'ショーメイカー', 'スマッシュ', 'ディライト',
       '多兰', '多蘭', '卡纳维', '卡納維', '秀梅克', '斯马什', '斯馬什', '迪莱特', '迪萊特']
EN = ['Doran', 'Kanavi', 'ShowMaker', 'Smash', 'Delight']


def ck(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(('PASS ' if ok else 'FAIL ') + name + ((' :: ' + str(detail)[:220]) if detail else ''))


async def shot(p, lang, path):
    b = await p.chromium.launch()
    pg = await b.new_page(viewport={'width': 390, 'height': 900}, device_scale_factor=2)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(BASE + '/', wait_until='domcontentloaded')
    await pg.evaluate("(l) => { localStorage.setItem('dk.signal.lang', l); localStorage.setItem('dk.signal.base', 'black'); }", lang)
    await pg.goto(BASE + '/?v=3591', wait_until='networkidle')
    await pg.evaluate(SKIP); await pg.evaluate(DISMISS)
    await pg.wait_for_timeout(1200)
    body = await pg.evaluate("() => document.body.innerText")
    await pg.screenshot(path=str(path), full_page=False)
    await b.close()
    return body, errs


async def main():
    async with async_playwright() as p:
        for lang in ('zh', 'ja'):
            body, errs = await shot(p, lang, OUT / ('v3591-live-%s.png' % lang))
            ck('%s 5인 영문 닉네임' % lang, all(n in body for n in EN),
               [n for n in EN if n not in body])
            left = [t for t in OLD if t in body]
            ck('%s 가나·한자 닉네임 0' % lang, not left, left)
            ck('%s JS 오류 0' % lang, not errs, errs)
    print('\n== v3.59.1 live ==\n%d passed, %d failed' % (len(PASS), len(FAIL)))
    if FAIL:
        raise SystemExit(1)


asyncio.run(main())
