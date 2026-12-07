"""v3.49.0 라이브 확인 — 실제 dk-signal.vercel.app 플레이리스트 · 유튜브 팝업 · 가사 팝업.

  python3 tools/verify_v349_live.py

- 모바일 390 · PC 1280 에서 플레이리스트 화면, 유튜브 팝업, 가사 팝업을 열어 확인·캡처
- 캡처: downloads/dk-signal/live-pl-mobile.png · live-pl-pc.png · live-pl-lyrics-pc.png · live-pl-yt-pc.png
"""
import asyncio, os, sys

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

APP = "https://dk-signal.vercel.app"
OUT = "/workspace/downloads/dk-signal"
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)) if detail else ""))


async def open_playlist(ctx):
    pg = await ctx.new_page()
    errs = []
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.goto(APP + "/index.html", wait_until="load")
    await pg.wait_for_timeout(2400)
    await pg.click('[data-tab="cheer"]')
    await pg.wait_for_timeout(600)
    await pg.click('[data-fc-view="playlist"]')
    await pg.wait_for_timeout(3000)
    return pg, errs


async def main():
    async with async_playwright() as pw:
        br = await pw.chromium.launch()
        today = "2026-12-07"
        hide = ("localStorage.setItem('dk.signal.supPop.hide','%s');"
                "localStorage.setItem('dk.signal.votePop.hide','%s');" % (today, today))

        # 모바일
        ctx = await br.new_context(viewport={"width": 390, "height": 900}, is_mobile=True, has_touch=True, locale="ko-KR")
        await ctx.add_init_script(hide)
        pg, errs = await open_playlist(ctx)
        rows = await pg.locator("#plList .pl-row").count()
        ck("live mobile playlist rows", rows >= 1, rows)
        await pg.wait_for_timeout(2500)
        art = await pg.evaluate("() => document.querySelectorAll('#plList .pl-th img').length")
        ck("live album art", art >= 1, art)
        o = await pg.evaluate("() => ({sw: document.documentElement.scrollWidth, iw: window.innerWidth})")
        ck("live mobile overflow 0", o["sw"] <= o["iw"] + 1, o)
        await pg.screenshot(path=os.path.join(OUT, "live-pl-mobile.png"), full_page=True)
        ck("live mobile console errors 0", len(errs) == 0, errs[:3])
        await ctx.close()

        # PC
        ctx2 = await br.new_context(viewport={"width": 1280, "height": 960}, locale="ko-KR")
        await ctx2.add_init_script(hide)
        pg2, errs2 = await open_playlist(ctx2)
        ck("live PC playlist rows", await pg2.locator("#plList .pl-row").count() >= 1)
        await pg2.wait_for_timeout(2200)
        o2 = await pg2.evaluate("() => ({sw: document.documentElement.scrollWidth, iw: window.innerWidth})")
        ck("live PC overflow 0", o2["sw"] <= o2["iw"] + 1, o2)
        await pg2.screenshot(path=os.path.join(OUT, "live-pl-pc.png"), full_page=True)

        await pg2.locator("#plList [data-pl-lyr]").first.click()
        await pg2.wait_for_timeout(500)
        ck("live lyrics modal", await pg2.is_visible("#plModal"))
        await pg2.wait_for_timeout(4200)
        body = await pg2.inner_text("#plmBody")
        ck("live lyrics filled", len(body.strip()) > 20, body[:40].replace("\n", " "))
        ck("live lyrics source", "LRCLIB" in await pg2.inner_text("#plmSrc"))
        await pg2.screenshot(path=os.path.join(OUT, "live-pl-lyrics-pc.png"))
        await pg2.click("#plmClose")
        await pg2.wait_for_timeout(400)

        await pg2.locator("#plList [data-pl-yt]").first.click()
        await pg2.wait_for_timeout(600)
        await pg2.wait_for_timeout(3800)
        src = await pg2.evaluate("() => document.querySelector('#plmFrame').src")
        ck("live yt embed src", "youtube.com/embed/" in src, src)
        await pg2.screenshot(path=os.path.join(OUT, "live-pl-yt-pc.png"))
        ck("live PC console errors 0", len(errs2) == 0, errs2[:3])
        await br.close()

    print("%d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
