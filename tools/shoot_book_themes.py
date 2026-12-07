"""메시지북 5인 테마 상단 카드 — 로컬 시안 캡처 (v3.51.0)

    node tools/dev_server.js &          # 8799 포트 (DK_FIXTURE=none)
    python3 tools/shoot_book_themes.py [base_url] [out_dir]

 · 390px 모바일 × 5인 × 다크/라이트 + 카드 확대 + PC 1280(도란/쇼메이커/스매쉬).
 · 쓰기(POST)는 하지 않습니다 — 화면 캡처만.
"""
import asyncio, os, sys
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8799/"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/workspace/downloads/dk-signal"
PLAYERS = ["doran", "kanavi", "showmaker", "smash", "delight"]


def init_js(base):
    return """try{
  var d=new Date();var t=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.votePop.hide',t);
  localStorage.setItem('dk.signal.supPop.hide',t);
  localStorage.setItem('dk.signal.lang','ko');
  localStorage.setItem('dk.signal.notifReadAt','0');
  localStorage.setItem('dk.signal.base','%s');
  localStorage.setItem('dk.signal.point','signal');
  localStorage.setItem('dk.signal.fs','normal');
}catch(e){}""" % base


async def open_book(pg):
    for _ in range(4):
        await pg.evaluate("()=>{['supPop','votePop','themeModal','notifHub'].forEach(id=>{const e=document.getElementById(id);if(e)e.hidden=true});document.body.style.overflow=''}")
        await pg.wait_for_timeout(250)
    await pg.evaluate("() => { const b=document.querySelector('.tab[data-tab=\"cheer\"]'); if (b) b.click(); }")
    await pg.wait_for_timeout(700)
    await pg.evaluate("() => { const b=document.querySelector('[data-fc-view=\"book\"]'); if (b) b.click(); }")
    await pg.wait_for_timeout(900)
    await pg.evaluate("()=>{['supPop','votePop','themeModal','notifHub'].forEach(id=>{const e=document.getElementById(id);if(e)e.hidden=true});document.body.style.overflow=''}")


async def pick(pg, key):
    await pg.evaluate(
        "(k) => { const b=document.querySelector('[data-bk-player=\"'+k+'\"]'); if (b) b.click(); }", key)
    await pg.wait_for_timeout(1400)
    # 카드가 화면 위쪽에 오도록
    await pg.evaluate("() => { const c=document.getElementById('bkCover'); if (c) c.scrollIntoView({block:'center'}); }")
    await pg.wait_for_timeout(450)


async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        # ---------- 모바일 390 ----------
        for base in ("black", "white"):
            ctx = await b.new_context(viewport={"width": 390, "height": 900}, device_scale_factor=2,
                                      locale="ko-KR", color_scheme="dark" if base == "black" else "light",
                                      timezone_id="Asia/Seoul")
            await ctx.add_init_script(init_js(base))
            pg = await ctx.new_page()
            await pg.goto(BASE, wait_until="domcontentloaded")
            await pg.wait_for_timeout(1600)
            await open_book(pg)
            for key in PLAYERS:
                await pick(pg, key)
                await pg.screenshot(path=f"{OUT}/book-theme-390-{base}-{key}.png")
            # 다크에서만 카드 확대(글자·원화 확인용)
            if base == "black":
                for key in PLAYERS:
                    await pick(pg, key)
                    el = await pg.query_selector("#bkCover")
                    if el:
                        await el.screenshot(path=f"{OUT}/book-theme-card-dark-{key}.png")
            await ctx.close()

        # ---------- PC 1280 ----------
        ctx = await b.new_context(viewport={"width": 1280, "height": 900}, device_scale_factor=1.5,
                                  locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul")
        await ctx.add_init_script(init_js("black"))
        pg = await ctx.new_page()
        await pg.goto(BASE, wait_until="domcontentloaded")
        await pg.wait_for_timeout(1600)
        await open_book(pg)
        for key in ("doran", "showmaker", "smash"):
            await pick(pg, key)
            await pg.screenshot(path=f"{OUT}/book-theme-1280-black-{key}.png")
        await ctx.close()
        await b.close()
    print("done")


asyncio.run(main())
