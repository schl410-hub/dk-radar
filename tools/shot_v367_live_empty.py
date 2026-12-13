import asyncio, pathlib
from playwright.async_api import async_playwright
BASE = "https://dk-signal.vercel.app"
OUT = pathlib.Path("/workspace/downloads/dk-signal/v367")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--disable-dev-shm-usage", "--disable-gpu"])
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="dark",
                                  service_workers="block")
        await ctx.add_init_script("""
          try {
            localStorage.setItem('dk.signal.lang','ko');
            localStorage.setItem('dk.signal.update.seen','3.67.0');
            var d = new Date();
            var today = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
            localStorage.setItem('dk.signal.entryPop.closed', today);
            localStorage.setItem('dk.signal.supPop.hide', today);
            localStorage.setItem('dk.signal.votePop.hide', today);
          } catch (e) {}
        """)
        page = await ctx.new_page()
        await page.goto(BASE + "/?tab=cheer&sub=board", wait_until="load", timeout=60000)
        await page.wait_for_selector('#fcPaneBoard:not([hidden])', timeout=30000)
        await page.evaluate("document.fonts.ready")
        await page.wait_for_timeout(1600)
        meta = await page.evaluate("() => document.querySelector('#bdMeta').textContent")
        print("meta:", meta)
        await page.screenshot(path=str(OUT / "live-v367-empty.png"))
        await b.close()

asyncio.run(main())
