"""v3.53.0 배너 모양 점검 — 5인 × 390px · 배지 잘림/가로넘침 확인 캡처"""
import asyncio, os
from playwright.async_api import async_playwright
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
API = "http://127.0.0.1:8765"
OUT = "/workspace/downloads/dk-signal"
PLAYERS = ["doran", "kanavi", "showmaker", "smash", "delight"]


def init_js(lang="ko"):
    return """try{localStorage.setItem('dk.signal.lang','%s');localStorage.setItem('dk.signal.base','black');
localStorage.setItem('dk.signal.cheerView','book');localStorage.setItem('dk.signal.votePop.hide','2026-12-08');
localStorage.setItem('dk.signal.supPop.hide','2026-12-08');localStorage.setItem('dk.signal.notifReadAt','0');}catch(e){}""" % lang


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(args=["--no-sandbox"])
        for lang in ["ko", "en", "th"]:
            ctx = await br.new_context(viewport={"width": 390, "height": 1000}, device_scale_factor=2, locale="ko-KR",
                                       timezone_id="Asia/Seoul")
            await ctx.add_init_script(init_js(lang))
            pg = await ctx.new_page()
            await pg.goto(API + "/index.html", wait_until="domcontentloaded")
            await pg.wait_for_timeout(1500)
            await pg.evaluate("()=>{['supPop','votePop','themeModal','notifHub'].forEach(id=>{const e=document.getElementById(id);if(e){e.hidden=true;e.classList.remove('is-open');}});document.body.style.overflow='';}")
            await pg.evaluate("()=>document.querySelector('.tab[data-tab=\"cheer\"]').click()")
            await pg.wait_for_timeout(400)
            await pg.evaluate("()=>document.querySelector('[data-fc-view=\"book\"]').click()")
            await pg.wait_for_timeout(1400)
            await pg.evaluate("()=>{['supPop','votePop'].forEach(id=>{const e=document.getElementById(id);if(e)e.hidden=true;});}")
            for pl in PLAYERS:
                await pg.evaluate("(k)=>{const b=document.querySelector('[data-bk-player=\"'+k+'\"]'); if(b) b.click();}", pl)
                await pg.wait_for_timeout(900)
                d = await pg.evaluate("""()=>{
                  const vol=document.querySelector('.bk-vol'), th=document.querySelector('.bk-theme');
                  const tv=th.querySelector('b'), vr=vol.getBoundingClientRect(), tr=th.getBoundingClientRect();
                  return {volW:Math.round(vr.width), volH:Math.round(vr.height), thW:Math.round(tr.width),
                    thH:Math.round(th.getBoundingClientRect().height),
                    text:tv.textContent, clipped:tv.scrollWidth>tv.clientWidth+1,
                    docW:document.documentElement.scrollWidth, winW:window.innerWidth,
                    heroH:Math.round(document.querySelector('.bk-hero').getBoundingClientRect().height)};}""")
                print(lang, pl, d)
                el = await pg.query_selector("#bkCover")
                await el.screenshot(path=f"{OUT}/v3530-banner-{lang}-{pl}.png")
            await ctx.close()
        await br.close()

asyncio.run(main())
