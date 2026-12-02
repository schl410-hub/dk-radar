"""v3.25.0 라이브 캡처 — 실제 dk-signal.vercel.app 의 📅 경기 선택 바텀시트 390×844

    cd work/dk-radar
    LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu python3 tools/shoot_v3250_live.py

- 운영 서버 그대로 봅니다(픽스처·라우팅 없음). 로그인·결제 없음.
- 결과물: /workspace/downloads/dk-signal/live-v3250-picker-card.png
          /workspace/downloads/dk-signal/live-v3250-picker-sheet.png
          /workspace/downloads/dk-signal/live-v3250-picker-sheet-en.png (영어)
"""
import asyncio
import os
import pathlib

from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

BASE = "https://dk-signal.vercel.app/"
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)


async def wait_card(page, timeout_s=45):
    await page.wait_for_timeout(400)
    for _ in range(timeout_s * 2):
        if await page.locator("#scImg").is_visible():
            return await page.evaluate("() => { const i = document.getElementById('scImg'); return [i.naturalWidth, i.naturalHeight]; }")
        await page.wait_for_timeout(500)
    return None


async def main():
    async with async_playwright() as p:
        opts = {"args": ["--force-color-profile=srgb", "--font-render-hinting=none",
                         "--disable-dev-shm-usage", "--disable-gpu",
                         "--disable-features=Translate,BackForwardCache"]}
        chrome = pathlib.Path("/workspace/.pw-browsers/chromium-1255/chrome-linux64/chrome")
        if chrome.exists():
            opts["executable_path"] = str(chrome)
        browser = await p.chromium.launch(**opts)
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul")
        await ctx.add_init_script("""
          try {
            var d = new Date();
            var t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
            localStorage.setItem('dk.signal.votePop.hide', t);
            localStorage.setItem('dk.signal.supPop.hide', t);
            localStorage.setItem('dk.signal.lang', 'ko');
            localStorage.removeItem('dk.signal.sc.pick');
          } catch (e) {}
        """)
        page = await ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
        page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
        await page.goto(BASE, wait_until="networkidle")
        await page.wait_for_timeout(3000)
        print("version:", await page.evaluate("() => (window.__cfg && window.__cfg.version) || ''"))

        await page.click("#summaryBtn")
        print("card:", await wait_card(page))
        print("pick bar:", await page.evaluate("() => document.getElementById('scPickBtn').innerText.replace(/\\n/g,' | ')"))
        await page.wait_for_timeout(900)
        await page.screenshot(path=str(OUT / "live-v3250-picker-card.png"))

        await page.click("#scPickBtn")
        await page.wait_for_timeout(800)
        print("rows:", await page.evaluate("() => [...document.querySelectorAll('#scPickList .sc-pk-row')].length"))
        print("count:", await page.evaluate("() => document.getElementById('scPickCount').innerText"))
        print("months:", await page.evaluate("() => [...document.querySelectorAll('#scPickList .sc-pk-gh')].map(e=>e.innerText)"))
        print("scroll:", await page.evaluate("""() => { const l=document.querySelector('.sc-picker-list'); return [l.clientHeight, l.scrollHeight]; }"""))
        await page.screenshot(path=str(OUT / "live-v3250-picker-sheet.png"))

        # 경기 전환: 9월 플레이오프(3:1 승 KT) 선택 → 카드 재생성
        row = page.locator('#scPickList .sc-pk-row', has_text="2026.09.04")
        if await row.count():
            await row.first.click()
        else:
            await page.locator("#scPickList .sc-pk-row").nth(4).click()
        await page.wait_for_timeout(600)
        print("after pick card:", await wait_card(page))
        print("after pick bar:", await page.evaluate("() => document.getElementById('scPickBtn').innerText.replace(/\\n/g,' | ')"))
        print("stored:", await page.evaluate("() => localStorage.getItem('dk.signal.sc.pick')"))

        # 영어 시트
        await page.evaluate("() => window.I18N.setLang('en')")
        await page.wait_for_timeout(1200)
        await page.click("#scPickBtn")
        await page.wait_for_timeout(800)
        print("en count:", await page.evaluate("() => [document.getElementById('scPickCount').innerText, document.querySelector('.sc-picker-hd b').innerText, document.querySelector('#scPickList .sc-pk-row').innerText.replace(/\\n/g,' / ')]"))
        await page.screenshot(path=str(OUT / "live-v3250-picker-sheet-en.png"))
        print("console errors:", errors[:5])
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
