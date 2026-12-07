import asyncio, json
from playwright.async_api import async_playwright
from PIL import Image

ADMIN = "https://dk-signal-admin.vercel.app"
OUT = "/workspace/downloads/dk-signal"


async def main():
    out = {}
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        ctx = await b.new_context(viewport={"width": 900, "height": 1200}, device_scale_factor=2,
                                  locale="ko-KR", timezone_id="Asia/Seoul")
        pg = await ctx.new_page()
        errs = []
        pg.on("console", lambda m: errs.append(m.text[:200]) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await pg.goto(ADMIN, wait_until="networkidle", timeout=90000)
        for k in ["1", "2", "1", "5"]:
            await pg.click(f'.key[data-key="{k}"]')
            await pg.wait_for_timeout(180)
        await pg.wait_for_timeout(2600)
        await pg.click('#tab-cheer')
        await pg.wait_for_timeout(3200)
        # 하단 고정 탭바 숨김 (캡처에 겹치지 않게)
        await pg.evaluate("() => { document.querySelectorAll('.tabbar,.tabs,nav').forEach(n=>{ if(n.querySelector('[data-tab]')) n.style.visibility='hidden'; }); const tb=document.querySelector('.topbar'); if(tb) tb.style.visibility='hidden'; document.querySelectorAll('.dash').forEach(d=>{d.style.paddingTop='0px';}); }")
        await pg.evaluate("() => { const tb=document.querySelector('.topbar'); if(tb) tb.style.position='static'; }")
        a = pg.locator('#dailyTitle').locator('xpath=ancestor::section[1]')
        c = pg.locator('#dailyBookTitle').locator('xpath=ancestor::section[1]')
        await a.screenshot(path=f"{OUT}/_adm_card_daily.png")
        await c.screenshot(path=f"{OUT}/_adm_card_book.png")
        out["sizes"] = {
            "daily": await a.bounding_box(),
            "book": await c.bounding_box(),
            "errors": errs,
        }
        await ctx.close()
        await b.close()

    ia = Image.open(f"{OUT}/_adm_card_daily.png")
    ib = Image.open(f"{OUT}/_adm_card_book.png")
    gap = 28
    W = max(ia.width, ib.width)
    im = Image.new("RGB", (W, ia.height + gap + ib.height), (7, 9, 11))
    im.paste(ia, ((W - ia.width) // 2, 0))
    im.paste(ib, ((W - ib.width) // 2, ia.height + gap))
    if im.width > 1100:
        im = im.resize((1100, int(im.height * 1100 / im.width)), Image.LANCZOS)
    im.save(f"{OUT}/live-admin-v27-daily-book.png")
    out["final"] = im.size
    print(json.dumps(out, ensure_ascii=False, indent=1))


asyncio.run(main())
