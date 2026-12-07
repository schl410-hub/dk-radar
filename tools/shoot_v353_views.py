"""v3.53.0 화면 점검 — 화이트 베이스 · 360px · PC(1280) · 02 코너 펼침"""
import asyncio, os
from playwright.async_api import async_playwright
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
API = "http://127.0.0.1:8765"
OUT = "/workspace/downloads/dk-signal"


def init_js(lang="ko", base="black"):
    return """try{localStorage.setItem('dk.signal.lang','%s');localStorage.setItem('dk.signal.base','%s');
localStorage.setItem('dk.signal.point','signal');localStorage.setItem('dk.signal.cheerView','book');
localStorage.setItem('dk.signal.votePop.hide','2026-12-08');localStorage.setItem('dk.signal.supPop.hide','2026-12-08');
localStorage.setItem('dk.signal.notifReadAt','0');}catch(e){}""" % (lang, base)


async def open(pg):
    await pg.goto(API + "/index.html", wait_until="domcontentloaded")
    await pg.wait_for_timeout(1500)
    await pg.evaluate("()=>{['supPop','votePop','themeModal','notifHub'].forEach(id=>{const e=document.getElementById(id);if(e){e.hidden=true;e.classList.remove('is-open');}});document.body.style.overflow='';}")
    await pg.evaluate("()=>document.querySelector('.tab[data-tab=\"cheer\"]').click()")
    await pg.wait_for_timeout(500)
    await pg.evaluate("()=>document.querySelector('[data-fc-view=\"book\"]').click()")
    await pg.wait_for_timeout(1500)
    await pg.evaluate("()=>{['supPop','votePop'].forEach(id=>{const e=document.getElementById(id);if(e)e.hidden=true;});}")


async def shot(br, name, width, base="black", lang="ko", action=None):
    ctx = await br.new_context(viewport={"width": width, "height": 1000}, device_scale_factor=2,
                               locale="ko-KR", timezone_id="Asia/Seoul",
                               color_scheme="dark" if base == "black" else "light")
    await ctx.add_init_script(init_js(lang, base))
    pg = await ctx.new_page()
    await open(pg)
    if action:
        await pg.evaluate(action)
        await pg.wait_for_timeout(900)
    await pg.evaluate("()=>window.scrollTo(0,0)")
    await pg.wait_for_timeout(300)
    await pg.screenshot(path=f"{OUT}/{name}.png")
    info = await pg.evaluate("""()=>{
      const c=document.querySelector('#bkCover'), h=document.querySelector('.bk-hero');
      const t=document.querySelector('#bkTitle'), s=document.querySelector('#bkCoverSub'), l=document.querySelector('#bkLine');
      const g=e=>getComputedStyle(e).color;
      return {heroH:Math.round(h.getBoundingClientRect().height), title:g(t), sub:g(s), line:g(l),
        docW:document.documentElement.scrollWidth, winW:window.innerWidth,
        open:[...document.querySelectorAll('[data-bk-sec]')].filter(x=>!x.hidden).map(x=>x.getAttribute('data-bk-sec'))};}""")
    print(name, info)
    await ctx.close()


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(args=["--no-sandbox"])
        await shot(br, "v3530-white-390-banner", 390, base="white")
        await shot(br, "v3530-360-banner", 360)
        await shot(br, "v3530-pc-1280", 1280)
        await shot(br, "v3530-390-poll", 390, action="()=>document.querySelector('[data-bk-go=\"poll\"]').click()")
        await shot(br, "v3530-390-map", 390, action="()=>document.querySelector('[data-bk-go=\"map\"]').click()")
        await br.close()

asyncio.run(main())
