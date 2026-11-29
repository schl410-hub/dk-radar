"""v3.17.0 라이브(dk-signal.vercel.app) 스크린샷 — X 공지용
  python3 tools/shoot_live_v317.py
"""
import asyncio
import pathlib

from playwright.async_api import async_playwright

LIVE = "https://dk-signal.vercel.app/index.html"
OUT = pathlib.Path("/workspace/downloads/dk-signal-v3")
CHROME = pathlib.Path("/workspace/.pw-browsers/chromium-1255/chrome-linux64/chrome")

HIDE_POP = """
try {
  var d = new Date();
  var t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.votePop.hide', t);
  localStorage.setItem('dk.signal.supPop.hide', t);   /* v3.17.1: 쇼메이커 9주년 서포트 안내 팝업 */
} catch (e) {}
"""


async def launch(p):
    opts = {"args": ["--force-color-profile=srgb", "--font-render-hinting=none",
                     "--disable-dev-shm-usage", "--disable-gpu",
                     "--disable-features=Translate,BackForwardCache"]}
    if CHROME.exists():
        opts["executable_path"] = str(CHROME)
    return await p.chromium.launch(**opts)


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        b = await launch(p)

        # ---------- PC 홈 (1440×900) ----------
        ctx = await b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2,
                                  locale="ko-KR", color_scheme="dark")
        await ctx.add_init_script(HIDE_POP)
        page = await ctx.new_page()
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
        await page.goto(LIVE, wait_until="networkidle")
        await page.wait_for_timeout(2500)
        print("version:", await page.evaluate("fetch('./api/config').then(r=>r.json()).then(d=>d.version)"))
        await page.screenshot(path=str(OUT / "live-v317-pc-home.png"))
        await page.screenshot(path=str(OUT / "live-v317-pc-home-full.png"), full_page=True)
        print("pc cards:", await page.eval_on_selector_all("#homeGrid [data-card]", "e=>e.map(x=>x.dataset.card)"))

        # ---------- PC 홈 꾸미기 모달 ----------
        await page.click("#homeCustomBtn")
        await page.wait_for_timeout(700)
        await page.screenshot(path=str(OUT / "live-v317-pc-custom.png"))
        await page.keyboard.press("Escape")
        await page.wait_for_timeout(300)

        # ---------- PC 공식 경기 10인 + POM ----------
        await page.click('[data-tab="solo"]')
        await page.wait_for_timeout(900)
        await page.click('[data-match-view="official"]')
        await page.wait_for_timeout(3500)
        await page.evaluate("window.scrollTo(0, 0)")
        await page.wait_for_timeout(400)
        print("match10 present:", await page.eval_on_selector_all("#officialPane .om-crow", "e=>e.length"))
        await page.screenshot(path=str(OUT / "live-v317-match10p.png"))
        await page.screenshot(path=str(OUT / "live-v317-match10p-full.png"), full_page=True)
        print("pc errors:", errs[:3])
        await ctx.close()

        # ---------- 모바일 홈 (390×844) ----------
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  locale="ko-KR", color_scheme="dark")
        await ctx.add_init_script(HIDE_POP)
        page = await ctx.new_page()
        errs2 = []
        page.on("pageerror", lambda e: errs2.append(str(e)))
        await page.goto(LIVE, wait_until="networkidle")
        await page.wait_for_timeout(2200)
        await page.screenshot(path=str(OUT / "live-v317-mobile-home.png"))
        await page.click("#homeCustomBtn")
        await page.wait_for_timeout(700)
        await page.screenshot(path=str(OUT / "live-v317-mobile-custom.png"))
        print("mobile errors:", errs2[:3])
        await ctx.close()
        await b.close()


asyncio.run(main())
