"""캘린더 12/4 상세 시트 시안 캡처 — 두 서포트(쇼메이커 9주년 · 스매쉬 2주년) 새 정보.

    cd work/dk-radar
    python3 tools/mock_server.py 8771 &
    LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu python3 tools/shoot_cal_support.py
"""
import asyncio
import os
import pathlib

from playwright.async_api import async_playwright

BASE = os.environ.get("BASE", "http://127.0.0.1:8771/index.html")
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)
DAY = os.environ.get("DAY", "2026-12-04")

INIT = """
  const d = new Date();
  const t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.supPop.hide', t);
  localStorage.setItem('dk.signal.votePop.hide', t);
  localStorage.setItem('dk.signal.lang', 'ko');
"""


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="ko-KR")
        await ctx.add_init_script(INIT)
        page = await ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
        page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
        await page.goto(BASE, wait_until="networkidle")
        await page.wait_for_timeout(2200)
        await page.click('[data-tab="official"]')
        await page.wait_for_timeout(500)
        page2 = await page.query_selector('[data-official-view="calendar"]')
        if page2:
            await page2.click()
            await page.wait_for_timeout(600)
        cell = page.locator(f'[data-cal-day="{DAY}"]').first
        await cell.scroll_into_view_if_needed()
        await cell.click()
        await page.wait_for_timeout(700)
        print("sheet visible:", await page.locator("#calSheet").is_visible())
        m = await page.evaluate("""() => {
          const s = document.querySelector('#calSheet .lg-sheet');
          const r = s.getBoundingClientRect();
          return {client: Math.round(s.clientHeight), scroll: Math.round(s.scrollHeight), top: Math.round(r.top), h: Math.round(r.height)};
        }""")
        print("sheet", m)
        await page.screenshot(path=str(OUT / "_cal-sheet-view.png"))
        # mockup: 시트를 화면 높이 제한 없이 펼쳤을 때의 전체 모습
        await page.add_style_tag(content="#calSheet .lg-sheet{max-height:none !important}")
        await page.wait_for_timeout(400)
        m2 = await page.evaluate("""() => {
          const s = document.querySelector('#calSheet .lg-sheet');
          const r = s.getBoundingClientRect();
          return {top: Math.round(r.top), h: Math.round(r.height), w: Math.round(r.width)};
        }""")
        print("expanded", m2)
        await page.locator("#calSheet .lg-sheet").screenshot(path=str(OUT / "_cal-sheet-el.png"))
        # 390 폭 그대로 · 시트가 다 들어오는 높이로 한 장 (배경 베일까지 보이는 전체샷)
        await page.set_viewport_size({"width": 390, "height": max(900, m2["h"] + 60)})
        await page.wait_for_timeout(500)
        await page.screenshot(path=str(OUT / "mockup-support-cal-detail.png"))
        print("errors", errors[:6])
        await browser.close()


asyncio.run(main())
