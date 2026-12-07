"""쇼메이커 9주년 · 스매쉬 2주년 서포트 계좌·참여 폼 시안 캡처 (v3.28.0 시안).

    cd work/dk-radar
    python3 tools/mock_server.py 8771 &
    LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu python3 tools/shoot_support_mockup.py

결과물 → /workspace/downloads/dk-signal/
  mockup-support-showmaker-forms.png   쇼메이커 9주년 팝업 (입금계좌 · 안내 · 입금폼/메시지북 버튼)
  mockup-support-smash-info.png        스매쉬 2주년 팝업 (하나은행 계좌 · DM 안내 · 메시지북 버튼)
  mockup-support-cal-detail.png        캘린더 12/4 상세 시트 (두 서포트 모두)
"""
import asyncio
import os
import pathlib

from playwright.async_api import async_playwright

BASE = os.environ.get("BASE", "http://127.0.0.1:8771/index.html")
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)

INIT = """
  const d = new Date();
  const t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.supPop.hide', t);
  localStorage.setItem('dk.signal.votePop.hide', t);
  localStorage.setItem('dk.signal.lang', 'ko');
"""


async def shot_popup(page, sup_id, path):
    await page.evaluate("() => { document.querySelectorAll('[data-sup-open]').forEach(e => e.dataset.probe = e.dataset.supOpen); }")
    await page.evaluate("(id) => { const el = document.querySelector('[data-sup-open=\"' + id + '\"]'); el.click(); }", sup_id)
    await page.wait_for_timeout(700)
    assert await page.locator("#supPop").is_visible(), "supPop 안 열림: " + sup_id
    await page.screenshot(path=str(path), clip={"x": 0, "y": 0, "width": 390, "height": 844})
    # 시트 전체 높이도 같이 확인
    box = await page.locator("#supPop .lg-sheet").bounding_box()
    print(sup_id, "sheet box", box)
    await page.evaluate("() => { const d = document.querySelector('#supPopDone'); if (d) d.click(); }")
    await page.wait_for_timeout(400)


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR")
        await ctx.add_init_script(INIT)
        page = await ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
        page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
        await page.goto(BASE, wait_until="networkidle")
        await page.wait_for_timeout(2500)

        await await_images(page)
        await shot_popup(page, "showmaker-9th", OUT / "mockup-support-showmaker-forms.png")
        await shot_popup(page, "smash-2nd", OUT / "mockup-support-smash-info.png")

        print("errors:", errors[:8])
        await browser.close()


async def await_images(page):
    try:
        await page.wait_for_function(
            "() => Array.from(document.images).every(i => i.complete)", timeout=15000)
    except Exception:
        pass
    await page.wait_for_timeout(400)


asyncio.run(main())
