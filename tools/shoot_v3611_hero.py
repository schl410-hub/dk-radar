"""딮기 시그널 v3.61.1 PC 책장 히어로 캡처(2배 해상도)

  tools/with_dev.sh 8798 python3 tools/shoot_v3611_hero.py 8798
"""
import asyncio, os, pathlib, sys

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

PORT = sys.argv[1] if len(sys.argv) > 1 else "8798"
OUT = pathlib.Path("/workspace/scratch/v3611")
OUT.mkdir(parents=True, exist_ok=True)

INIT = """try{localStorage.setItem('dk.signal.lang','ko');localStorage.setItem('dk.signal.update.seen','3.58.0');
var d=new Date();var t=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
localStorage.setItem('dk.signal.supPop.hide',t);localStorage.removeItem('dk.signal.votePop.hide');localStorage.removeItem('dk.signal.homeCards');}catch(e){localStorage.clear();}"""
DISMISS = """()=>{let h=false;for(const s of ['#supPopDone','#votePopClose','#upPopOk','#upPopClose']){const e=document.querySelector(s);if(e&&e.offsetParent){e.click();h=true;}}return h;}"""


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        c = await b.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=2, locale="ko-KR")
        await c.add_init_script(INIT)
        p = await c.new_page()
        await p.goto(f"http://127.0.0.1:{PORT}/", wait_until="networkidle")
        await p.wait_for_timeout(1200)
        for _ in range(6):
            if not await p.evaluate(DISMISS):
                break
            await p.wait_for_timeout(300)
        await p.click('[data-tab="solo"]')
        await p.wait_for_timeout(600)
        await p.click('[data-match-view="records"]')
        await p.wait_for_timeout(600)
        await p.click('[data-rc-tab="shelf"]')
        await p.wait_for_timeout(900)
        await p.evaluate("()=>{const s=document.querySelector('.rc-shelf');window.scrollTo(0, s.getBoundingClientRect().top + window.pageYOffset - 90);}")
        await p.wait_for_timeout(400)
        await p.screenshot(path=str(OUT / "pc1280-shelf-hero.png"))
        print(await p.evaluate("()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth})"))
        await b.close()

asyncio.run(main())
