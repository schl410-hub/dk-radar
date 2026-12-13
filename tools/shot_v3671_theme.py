import os
os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
import asyncio, pathlib, subprocess, time, urllib.request
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path("/workspace/downloads/dk-signal/v3671")
PORT = 8801
BASE = f"http://127.0.0.1:{PORT}"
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


def wait_http(url, timeout=40):
    end = time.time() + timeout
    while time.time() < end:
        try:
            urllib.request.urlopen(url, timeout=2).read(200); return True
        except Exception:
            time.sleep(0.4)
    return False


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--disable-dev-shm-usage", "--disable-gpu"])
        for name, w, h, theme, url in [
            ("local-white-cheer.png", 390, 844, "white", "/?tab=cheer&sub=cheer"),
            ("local-white-book.png", 390, 844, "white", "/?tab=cheer&sub=book"),
            ("local-pc-cheer.png", 1280, 800, "black", "/?tab=cheer&sub=cheer"),
            ("local-pc-book.png", 1280, 800, "black", "/?tab=cheer&sub=book"),
        ]:
            ctx = await b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2,
                                      locale="ko-KR", timezone_id="Asia/Seoul",
                                      color_scheme=("light" if theme == "white" else "dark"),
                                      service_workers="block")
            await ctx.add_init_script(INIT + "try{localStorage.setItem('dk.signal.base','%s');}catch(e){}" % theme)
            page = await ctx.new_page()
            await page.goto(BASE + url, wait_until="load", timeout=60000)
            await page.evaluate("document.fonts.ready")
            await page.wait_for_timeout(1600)
            await page.screenshot(path=str(OUT / name))
            print(name, await page.evaluate("""() => ({
              pills: [...document.querySelectorAll('#fcTabs .fp')].map(b => ({v:b.dataset.fcView,on:b.classList.contains('is-on'),cut:(t=>t.scrollWidth>t.clientWidth+1)(b.querySelector('.fp-t'))})),
              banner: !!document.querySelector('#bkCover').closest('[hidden]') === false,
              scrollW: document.documentElement.scrollWidth
            })"""))
            await ctx.close()
        await b.close()


proc = subprocess.Popen(["/workspace/.node/bin/node", "tools/dev_server.js"], cwd=str(ROOT),
                        env=dict(os.environ, PORT=str(PORT)), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    print("ready", wait_http(BASE + "/index.html"))
    asyncio.run(main())
finally:
    proc.terminate()
