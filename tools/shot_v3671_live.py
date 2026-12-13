import os
os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
import asyncio, json, pathlib, time
from playwright.async_api import async_playwright

BASE = "https://dk-signal.vercel.app"
OUT = pathlib.Path("/workspace/downloads/dk-signal/v3671")
STAMP = str(int(time.time()))

INIT = """
  try {
    localStorage.setItem('dk.signal.lang','ko');
    localStorage.setItem('dk.signal.update.seen','3.67.1');
    var d = new Date();
    var today = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
    localStorage.setItem('dk.signal.entryPop.closed', today);
    localStorage.setItem('dk.signal.supPop.hide', today);
    localStorage.setItem('dk.signal.votePop.hide', today);
    localStorage.removeItem('dk.signal.cheerView');
  } catch (e) {}
"""


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--disable-dev-shm-usage", "--disable-gpu"])
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="dark",
                                  service_workers="block")
        await ctx.add_init_script(INIT)
        page = await ctx.new_page()
        errors = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))

        async def shot(url, sel, name, wait=2600):
            await page.goto(BASE + url + ("&" if "?" in url else "?") + "v=" + STAMP,
                            wait_until="load", timeout=90000)
            await page.wait_for_selector(sel, timeout=45000)
            await page.evaluate("document.fonts.ready")
            await page.wait_for_timeout(wait)
            await page.screenshot(path=str(OUT / name))
            st = await page.evaluate("""() => {
              const vis = s => { const e = document.querySelector(s); return !!(e && !e.hidden && e.offsetParent !== null); };
              const pills = [...document.querySelectorAll('#fcTabs .fp')].map(b => ({ v: b.dataset.fcView, on: b.classList.contains('is-on'),
                 text: b.querySelector('.fp-t').textContent, cut: (t => t.scrollWidth > t.clientWidth + 1)(b.querySelector('.fp-t')) }));
              return { active: document.querySelector('#fcTabs .fp.is-on')?.dataset.fcView,
                       pills, banner: vis('#bkCover'), board: vis('#fcPaneBoard'), book: vis('#fcPaneBook'),
                       cheer: vis('#fcPaneCheer'), pl: vis('#fcPanePlaylist'),
                       pickbar: vis('#fcPickCheer') || vis('#fcPickPl'),
                       swVer: document.querySelector('meta[name="dk-ver"]')?.content || null };
            }""")
            print(name, json.dumps(st, ensure_ascii=False))
            return st

        await shot("/?tab=cheer", "#fcPaneBoard:not([hidden])", "live-v3671-entry-board-390.png")
        await shot("/?tab=cheer&sub=book", "#fcPaneBook:not([hidden])", "live-v3671-book-390.png")
        await shot("/?tab=cheer&sub=cheer", "#fcPaneCheer:not([hidden])", "live-v3671-cheer-390.png")
        print("CONSOLE_ERRORS", json.dumps(errors[:8], ensure_ascii=False))
        await b.close()


asyncio.run(main())
