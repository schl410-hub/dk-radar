"""v3.47.0 라이브 캡처 — 지난 알림 개별 숨김(×) · 전체 비우기 · 다시 보기 (390px ko/en)

    python3 tools/shoot_v3470_live.py
"""
import asyncio, os
from playwright.async_api import async_playwright
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
BASE = "https://dk-signal.vercel.app/"
OUT = "/workspace/downloads/dk-signal"

async def shot(b, lang, tag):
    ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                              locale=("ko-KR" if lang == "ko" else "en-US"), color_scheme="dark",
                              timezone_id="Asia/Seoul", service_workers="block")
    await ctx.add_init_script("""try{var d=new Date();var t=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
      localStorage.setItem('dk.signal.votePop.hide',t);localStorage.setItem('dk.signal.supPop.hide',t);
      localStorage.setItem('dk.signal.lang','%s');}catch(e){}""" % lang)
    pg = await ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.goto(BASE + "?lang=" + lang, wait_until="networkidle")
    await pg.wait_for_timeout(2500)
    ver = await pg.evaluate("() => fetch('/api/config').then(r=>r.json()).then(d=>d.version)")
    items = await pg.evaluate("() => document.querySelectorAll('#nfList .nf-item').length")
    await pg.click("#notifBell")
    await pg.wait_for_timeout(900)
    await pg.screenshot(path="%s/v3470-notif-%s-list.png" % (OUT, tag))
    n0 = await pg.evaluate("() => document.querySelectorAll('#nfList .nf-item').length")
    await pg.click("#nfList .nf-hide")
    await pg.wait_for_timeout(700)
    await pg.screenshot(path="%s/v3470-notif-%s-toast.png" % (OUT, tag))
    n1 = await pg.evaluate("() => document.querySelectorAll('#nfList .nf-item').length")
    toast = await pg.evaluate("() => document.getElementById('nfToast').innerText")
    if lang == "ko":
        await pg.click("#nfClearAll")
        await pg.wait_for_timeout(900)
        await pg.screenshot(path="%s/v3470-notif-%s-cleared.png" % (OUT, tag))
        empty = await pg.evaluate("() => document.getElementById('nfEmpty').innerText")
        rest = await pg.evaluate("() => document.getElementById('nfRestoreLabel').innerText")
        await pg.click("#nfRestore")
        await pg.wait_for_timeout(800)
        n2 = await pg.evaluate("() => document.querySelectorAll('#nfList .nf-item').length")
    print(lang, "version", ver, "items", items, "->", n1, "toast:", toast.replace("\n", " / "))
    if lang == "ko":
        print("   empty:", empty.replace("\n", " / "), "| restore:", rest, "| after restore:", n2)
    print("   errors:", errs[:2])
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        await shot(b, "ko", "ko")
        await shot(b, "en", "en")
        await b.close()

asyncio.run(main())
