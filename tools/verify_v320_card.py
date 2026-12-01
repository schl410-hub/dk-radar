"""v3.20.0 배포판 카드 검증 — 카드 이미지 저장 · X 공유 UI 가 빠졌는지 확인합니다.

    cd work/dk-radar
    DK_INGAME_FAKE=1 DK_ALLOW_MEMORY_STORE=1 DK_LIVE_FAKE=1 PORT=8771 node tools/dev_server.js &
    python3 tools/verify_v320_card.py

- 이번 v3.20.0 배포에서는 '📸 이미지 저장 / 𝕏 X에 바로 올리기' 와 1080×1350 PNG 생성 UI 를
  넣지 않습니다(수아 님 지시). 버튼·공유 안내 줄이 남아 있지 않고, 대신 '지금 판 10인 보기' 와
  접기/펼치기가 그대로인지, 어떤 클릭도 PNG 다운로드를 일으키지 않는지 봅니다.
- 스크린샷: work/dk-radar/shots/v320-card-no-share.png
"""
import asyncio
import pathlib
import sys

from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:8771/index.html"
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "shots"
OUT.mkdir(exist_ok=True)

pass_n = 0
fails = []


def check(name, ok, detail=""):
    global pass_n
    if ok:
        pass_n += 1
        print("PASS " + name + (" :: " + str(detail) if detail else ""))
    else:
        fails.append(name)
        print("FAIL " + name + (" :: " + str(detail) if detail else ""))


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR", accept_downloads=True)
        await ctx.add_init_script("""
          const d = new Date();
          const t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
          localStorage.setItem('dk.signal.votePop.hide', t);
          localStorage.setItem('dk.signal.supPop.hide', t);
          localStorage.setItem('dk.signal.lang', 'ko');
          window.__dl = 0;
          window.addEventListener('download', function () { window.__dl++; });
        """)
        page = await ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("download", lambda d: errors.append("download:" + d.suggested_filename))
        await page.goto(BASE, wait_until="networkidle")
        await page.wait_for_timeout(2500)

        card = page.locator("#igHomeCard")
        check("홈 인게임 카드 표시", await card.is_visible())
        check("이미지 저장·X 버튼 없음", await card.locator("[data-ig-save], [data-ig-x]").count() == 0)
        check("공유 안내 줄 없음", await card.locator(".vb-share-note").count() == 0)
        check("액션 줄(.vb-actions·alt-btn) 없음", await card.locator(".vb-actions, .vb-actions .alt-btn").count() == 0)
        app_src = (ROOT / "app.js").read_text(encoding="utf-8")
        check("PNG 생성 코드 제거", "igDrawCard" not in app_src and "data-ig-save" not in app_src and "igShareX" not in app_src)

        check("지금 판 10인 보기 버튼 유지", await card.locator(".vb-ten").count() == 1)
        check("접기/펼치기 유지", await card.locator(".ig-head .ig-fold").count() == 1)

        # 10인 보기 → 인게임 시트가 그대로 열리는지
        await card.locator(".vb-ten").click()
        await page.wait_for_timeout(400)
        check("10인 보기 → 인게임 시트", await page.locator("#lgModal").is_visible())
        if await page.locator("#lgModal").is_visible():
            await page.locator("#lgClose").click()
            await page.wait_for_timeout(250)

        # 다른 선수 카드로 전환해도 저장 UI 가 없고 다운로드가 일어나지 않는지
        if await card.locator('.ig-chip[data-ig-who="kanavi"]').count():
            await card.locator('.ig-chip[data-ig-who="kanavi"]').click()
            await page.wait_for_timeout(500)
            check("카나비 카드도 저장 UI 없음", await card.locator("[data-ig-save], [data-ig-x]").count() == 0)
            check("카나비 카드 티어 줄", "LP" in await card.locator(".vb-tier").inner_text(),
                  await card.locator(".vb-tier").inner_text())
            await card.locator('.ig-chip[data-ig-who="doran"]').click()
            await page.wait_for_timeout(400)

        await card.screenshot(path=str(OUT / "v320-card-no-share.png"))
        check("다운로드 0건", await page.evaluate("() => window.__dl") == 0)
        check("페이지 오류 0", len(errors) == 0, errors[:2])
        await browser.close()


asyncio.run(main())
print()
if fails:
    print("FAILED: " + ", ".join(fails))
    sys.exit(1)
print(f"ALL PASS ({pass_n})")
