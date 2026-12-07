"""v3.22.0 인게임 카드 시안 캡처 — vs 프로 · 📸 이미지 저장 / 𝕏 바로 올리기 · 경기로그 이동.

Node 가 있으면(원래 방식):
    cd work/dk-radar
    DK_INGAME_FAKE=1 DK_ALLOW_MEMORY_STORE=1 DK_LIVE_FAKE=1 PORT=8771 node tools/dev_server.js &
    python3 tools/shoot_v3220_mockup.py

Node 가 없는 환경:
    python3 tools/mock_server.py 8771 kingen &      # 도란 암베사 vs 킹겐(NS) — 실제 제보 케이스
    python3 tools/shoot_v3220_mockup.py
    python3 tools/mock_server.py 8772 jayce &       # 얼굴 가림 확인용(제이스)
    BASE=http://127.0.0.1:8772/index.html OUT_SUFFIX=-jayce python3 tools/shoot_v3220_mockup.py

결과물(390×844 · 2배율) → downloads/dk-signal/
  mockup-v3220-ingame-vs-x.png    홈 상단~인게임 카드 끝 (vs 프로 · 저장/X · 경기로그 →)
  mockup-v3220-card.png           카드만 크게
  mockup-v3220-share-card.png     📸 이미지 저장으로 나오는 1080×1350 PNG
  mockup-v3220-log-ingame.png     '경기로그 →' 로 이동한 지금 인게임 섹션
"""
import asyncio
import os
import pathlib
import sys

from playwright.async_api import async_playwright

BASE = os.environ.get("BASE", "http://127.0.0.1:8771/index.html")
SUFFIX = os.environ.get("OUT_SUFFIX", "")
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
        await page.wait_for_timeout(3000)

        card = page.locator("#igHomeCard")
        has_card = await card.count() > 0 and not await card.is_hidden()
        if has_card:
            try:
                await page.wait_for_function(
                    "() => { const i = document.querySelector('.vb-hero .vb-art'); return !!i && i.complete && i.naturalWidth > 0; }",
                    timeout=15000)
            except Exception:
                pass
            await page.wait_for_timeout(600)

        box = await card.bounding_box() if has_card else None
        if box and not SUFFIX:
            await page.screenshot(path=str(OUT / "mockup-v3220-ingame-vs-x.png"), full_page=True,
                                  clip={"x": 0, "y": 0, "width": 390, "height": min(box["y"] + box["height"] + 26, 1700)})
        if box:
            await page.screenshot(path=str(OUT / f"mockup-v3220-card{SUFFIX}.png"), full_page=True,
                                  clip={"x": box["x"] - 8, "y": max(0, box["y"] - 6),
                                        "width": box["width"] + 16, "height": box["height"] + 12})

        if has_card and not SUFFIX:
            # 📸 이미지 저장 → 1080×1350 PNG
            async with page.expect_download(timeout=30000) as dl:
                await card.locator("[data-ig-save]").click()
            d = await dl.value
            await d.save_as(str(OUT / "mockup-v3220-share-card.png"))

        if has_card and not SUFFIX:
            # 저장 토스트가 사라진 뒤에 경기로그로 이동합니다(시안에 토스트가 남지 않게).
            await page.wait_for_timeout(3600)
            # 지금 판 10인 보기 → 경기로그 인게임 섹션
            await page.evaluate("() => window.scrollTo(0, 0)")
            await page.wait_for_timeout(300)
            await card.locator(".vb-ten").click()
            await page.wait_for_timeout(1400)
            await page.screenshot(path=str(OUT / "mockup-v3220-log-ingame.png"))
            log_top = await page.evaluate(
                "() => { const c=document.querySelector('#logIgCard').getBoundingClientRect(); "
                "const n=document.querySelector('.tabs').getBoundingClientRect(); return Math.round(c.top - n.bottom); }")
        else:
            log_top = None

        print("card:", has_card, "| log section gap:", log_top, "| page errors:", errors[:3])
        await browser.close()


asyncio.run(main())
