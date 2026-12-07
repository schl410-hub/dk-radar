import asyncio, os, sys
from playwright.async_api import async_playwright
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
PORT = sys.argv[1] if len(sys.argv) > 1 else "8803"
BASE = "http://127.0.0.1:" + PORT
OUT = "/workspace/downloads/dk-signal"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for lang in ("th", "vi", "pt", "id", "zh", "tw"):
            pg = await b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
            await pg.goto(BASE + "/?tab=cheer&lang=" + lang, wait_until="networkidle")
            for _ in range(3):
                await pg.evaluate("()=>{['supPop','votePop','themeModal','notifHub'].forEach(id=>{const e=document.getElementById(id);if(e)e.hidden=true});document.body.style.overflow=''}")
                await pg.wait_for_timeout(400)
            await pg.click('[data-fc-view="book"]')
            await pg.wait_for_timeout(1400)
            await pg.screenshot(path="%s/v3460-390-%s-book.png" % (OUT, lang), full_page=False)
            await pg.click('[data-fc-view="playlist"]')
            await pg.wait_for_timeout(1600)
            await pg.screenshot(path="%s/v3460-390-%s-playlist.png" % (OUT, lang), full_page=False)
            await pg.close()
        await b.close()

asyncio.run(main())
