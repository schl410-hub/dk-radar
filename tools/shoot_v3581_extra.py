"""v3.58.1 보조 캡처 — 화이트 테마 시트 · OFF 알약"""
import asyncio, os, pathlib, sys
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

OUT = pathlib.Path('/workspace/downloads/dk-signal')
PORT = sys.argv[1] if len(sys.argv) > 1 else '8798'
BASE = 'http://127.0.0.1:' + PORT
SKIP = """() => { const d=new Date(); const y=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
 localStorage.setItem('dk.signal.update.seen','3.58.0'); localStorage.setItem('dk.signal.votePop.hide', y); localStorage.setItem('dk.signal.supPop.hide', y); }"""
DISMISS = """() => { ['supPop','votePop','upPop','themeModal','installModal','pushBanner'].forEach(id=>{const e=document.getElementById(id); if(e) e.hidden=true;});
 document.body.classList.remove('is-sheet'); document.body.style.overflow=''; }"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for theme in ('white', 'dark'):
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
            pg = await ctx.new_page()
            await pg.goto(BASE + '/?tab=cheer&lang=ko&theme=' + theme, wait_until='networkidle')
            await pg.evaluate(SKIP); await pg.evaluate(DISMISS)
            await pg.evaluate("(t)=>document.documentElement.setAttribute('data-base', t)", theme)
            await pg.wait_for_timeout(500)
            await pg.click('#tlPill'); await pg.wait_for_timeout(400)
            await pg.screenshot(path=str(OUT / ('v3581-local-05-sheet-%s.png' % theme)))
            # OFF 상태
            await pg.click('#tlAuto'); await pg.wait_for_timeout(400)
            await pg.screenshot(path=str(OUT / ('v3581-local-06-sheet-off-%s.png' % theme)))
            await pg.click('#trSheetOk'); await pg.wait_for_timeout(300)
            await pg.screenshot(path=str(OUT / ('v3581-local-07-pill-off-%s.png' % theme)), clip={'x': 0, 'y': 180, 'width': 390, 'height': 120})
            await ctx.close()
        await b.close()

asyncio.run(main())
