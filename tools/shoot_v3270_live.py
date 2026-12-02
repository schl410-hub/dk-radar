"""v3.27.0 라이브 캡처 — dk-signal.vercel.app 홈 · 경기로그(계정 줄)

    cd work/dk-radar
    LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu python3 tools/shoot_v3270_live.py

- 진입 팝업은 이 브라우저에서만 '오늘 하루 보지 않기'로 미리 꺼 둡니다(서버 집계에 테스트 클릭이 섞이지 않게).
- 결과: /workspace/downloads/dk-signal/live-v3270-home.png · live-v3270-solo.png · live-v3270-solo-accounts.png
"""
import asyncio
import json
import os
import pathlib
import time

from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

BASE = "https://dk-signal.vercel.app"
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)
TODAY = time.strftime("%Y-%m-%d")


def hide_init():
    keys = ["dk.signal.supPop.hide.showmaker-9th", "dk.signal.supPop.hide.smash-2nd", "dk.signal.votePop.hide"]
    body = "".join(f"try{{localStorage.setItem({json.dumps(k)},{json.dumps(TODAY)});}}catch(e){{}}" for k in keys)
    return "(() => {" + body + "})()"


async def main():
    errors = []
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul")
        await ctx.add_init_script(hide_init())
        page = await ctx.new_page()
        page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
        page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
        await page.goto(BASE + "/index.html", wait_until="domcontentloaded")
        # 인게임 중인 선수가 없으면 홈 인게임 카드는 숨겨진 채입니다 — MY PICK 이 그려지면 준비된 것으로 봅니다.
        await page.wait_for_function("() => { const el = document.getElementById('pickBanner'); return el && el.innerText.trim().length > 4; }", timeout=40000)
        await page.wait_for_timeout(1500)

        info = await page.evaluate("""() => {
          const card = document.getElementById('igHomeCard');
          const tag = card && card.querySelector('.acct-tag.is-alt');
          const board = Array.from(document.querySelectorAll('.hm-block-board .hr-acct')).map(e => e.innerText.trim());
          return { igHidden: !card || card.hidden, tag: tag ? tag.innerText.replace(/\\s+/g,' ').trim() : '', board };
        }""")
        print("home:", json.dumps(info, ensure_ascii=False))

        await page.screenshot(path=str(OUT / "live-v3270-home.png"))
        # 홈 아래(5인 보드·일정)까지 — 부계정 잔글씨가 보이는지 확인용
        await page.evaluate("window.scrollTo(0, 900)")
        await page.wait_for_timeout(400)
        await page.screenshot(path=str(OUT / "live-v3270-home-2.png"))

        await page.click('.tab[data-tab="solo"]')
        await page.wait_for_timeout(700)
        await page.click('#pillsSolo [data-player="smash"]')
        await page.wait_for_timeout(900)
        row = await page.evaluate("""() => {
          const host = document.getElementById('soloAcctRow');
          const chip = host && host.querySelector('.acct-chip');
          const more = host && host.querySelector('.acct-more');
          return { chip: chip ? chip.innerText.replace(/\\s+/g,' ').trim() : '', more: more ? more.innerText.trim() : '',
                   meta: (document.getElementById('soloMeta2') || {}).innerText || '' };
        }""")
        print("solo:", json.dumps(row, ensure_ascii=False))
        # 계정 줄(카드 머리)이 화면에 오도록 카드 시작점으로 스크롤 — sticky 앱바 높이만큼 띄웁니다.
        await page.evaluate("""() => {
          const c = document.getElementById('soloInlineCard');
          if (!c) return;
          const y = c.getBoundingClientRect().top + window.scrollY - 130;
          window.scrollTo(0, Math.max(0, y));
        }""")
        await page.wait_for_timeout(500)
        await page.screenshot(path=str(OUT / "live-v3270-solo.png"))
        try:
            await page.click('[data-acct-all]')
            await page.wait_for_timeout(500)
            await page.locator('#soloInlineCard').screenshot(path=str(OUT / "live-v3270-solo-accounts.png"))
        except Exception as e:
            print("expand failed:", e)

        print("errors:", errors[:5])
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
