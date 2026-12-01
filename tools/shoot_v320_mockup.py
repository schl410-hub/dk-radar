"""v3.20.0 승인·배포 확인용 시안 캡처.

로컬(가짜 인게임) — 카드 시안:
    cd work/dk-radar
    DK_INGAME_FAKE=1 DK_ALLOW_MEMORY_STORE=1 DK_LIVE_FAKE=1 PORT=8771 node tools/dev_server.js &
    BASE=http://127.0.0.1:8771/index.html python3 tools/shoot_v320_mockup.py

라이브(배포 후) — 실제 홈·설정 시트:
    BASE=https://dk-signal.vercel.app/index.html python3 tools/shoot_v320_mockup.py live

결과물(390×844 · 2배율) → downloads/dk-signal/
  mockup-v3200-home-poro.png   홈 화면(상단~인게임 카드 끝) — 가운데 정렬 카드 시안
  live-v3200-home.png          (BASE=라이브) 실제 배포 홈
  live-v3200-settings.png      (BASE=라이브) 알림 설정 시트(선수별 🔔 푸시 / 🃏 홈 카드)
"""
import asyncio
import os
import pathlib
import sys

from playwright.async_api import async_playwright

BASE = os.environ.get("BASE", "http://127.0.0.1:8771/index.html")
LIVE = len(sys.argv) > 1 and sys.argv[1] == "live"
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)

INIT = """
  const d = new Date();
  const t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.votePop.hide', t);
  localStorage.setItem('dk.signal.supPop.hide', t);
  localStorage.setItem('dk.signal.lang', 'ko');
"""


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR", accept_downloads=True)
        await ctx.add_init_script(INIT)
        page = await ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
        page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
        await page.goto(BASE, wait_until="networkidle")
        await page.wait_for_timeout(3200)

        has_card = await page.locator("#igHomeCard").count() > 0 and not await page.locator("#igHomeCard").is_hidden()
        if has_card:
            try:
                await page.wait_for_function("() => { const i = document.querySelector('.vb-hero .vb-art'); return !!i && i.complete && i.naturalWidth > 0; }", timeout=15000)
            except Exception:
                pass
            await page.wait_for_timeout(700)

        if LIVE:
            await page.screenshot(path=str(OUT / "live-v3200-home.png"), full_page=False)
            await page.locator("#alertSheet").evaluate("e => e.hidden = false")
            await page.wait_for_timeout(600)
            await page.screenshot(path=str(OUT / "live-v3200-settings.png"))
            await page.locator("#alertSheet").evaluate("e => { e.hidden = true; }")
        else:
            box = await page.locator("#igHomeCard").bounding_box()
            h = int(box["y"] + box["height"] + 26) if box else 844
            await page.screenshot(path=str(OUT / "mockup-v3200-home-poro.png"), full_page=True,
                                  clip={"x": 0, "y": 0, "width": 390, "height": min(h, 1600)})

        print("card on page:", has_card, "| page errors:", errors[:3])


asyncio.run(main())
