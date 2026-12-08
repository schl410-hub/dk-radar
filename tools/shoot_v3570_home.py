"""v3.57.0 홈 화면 확인용 캡처 — 슬림 설문 배너 · 출몰(모달 없음) · 게임 탭 스위치"""
import asyncio, os, sys
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright
import pathlib

OUT = pathlib.Path('/workspace/downloads/dk-signal')
PORT = sys.argv[1] if len(sys.argv) > 1 else '8795'
BASE = 'http://127.0.0.1:' + PORT


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        pg = await ctx.new_page()
        await pg.goto(BASE + '/?lang=ko&dkftest=1', wait_until='networkidle')
        await pg.evaluate("""() => {
          const got = {}; ['doran','kanavi','showmaker'].forEach(id => got[id] = { at: new Date().toISOString(), fast: 0 });
          localStorage.setItem('dk.signal.dex', JSON.stringify({ got, spawn: true, title: true, doneAt: 0 }));
        }""")
        await pg.goto(BASE + '/?lang=ko&dkftest=1', wait_until='networkidle')
        for _ in range(2):
            await pg.evaluate("""() => {
              ['supPop','votePop','themeModal','notifHub','installModal'].forEach(id=>{
                const e=document.getElementById(id); if(e){ e.hidden=true; e.style.display='none'; }
              });
              document.body.style.overflow='';
            }""")
            await pg.wait_for_timeout(300)
        await pg.evaluate("() => window.scrollTo(0, 0)")
        await pg.wait_for_timeout(300)
        h = await pg.eval_on_selector('#surveyBn', 'e => { const r = e.getBoundingClientRect(); return {w:Math.round(r.width), h:Math.round(r.height)}; }')
        print('survey banner box', h)
        box = await pg.eval_on_selector('#pickBanner', 'e => Math.round(e.getBoundingClientRect().top)')
        print('MY PICK top', box)
        await pg.screenshot(path=str(OUT / 'v3570-20-home-banner.png'))
        # 출몰이 홈 위에 뜬 모습
        await pg.evaluate("() => window.__DKF_TEST__.spawn(false, 'kanavi')")
        await pg.wait_for_timeout(2600)
        await pg.screenshot(path=str(OUT / 'v3570-21-home-spawn.png'))
        await pg.evaluate("() => window.__DKF_TEST__.spawn(true, 'car')")
        await pg.wait_for_timeout(900)
        await pg.screenshot(path=str(OUT / 'v3570-22-home-fast.png'))
        await b.close()

asyncio.run(main())
