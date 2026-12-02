"""v3.24.2 라이브 캡처 — 실제 dk-signal.vercel.app 의 🔔 지난 알림 시트(제목에 모드 포함) 390×844

    cd work/dk-radar
    LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu python3 tools/shoot_v3242_live.py

- 운영 서버 그대로 봅니다(픽스처·라우팅 없음). 로그인·결제 없음.
- 결과물: /workspace/downloads/dk-signal/live-v3242-hub.png
          /workspace/downloads/dk-signal/live-v3242-hub-en.png (영어)
"""
import asyncio
import os
import pathlib

from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

BASE = "https://dk-signal.vercel.app/"
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)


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
          } catch (e) {}
        """)
        page = await ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
        page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
        await page.goto(BASE, wait_until="networkidle")
        await page.wait_for_timeout(2500)
        await page.click("#notifBell")
        await page.wait_for_timeout(900)
        titles = await page.evaluate("""() => [...document.querySelectorAll('#nfList .nf-title')].map(function (el) { return el.textContent; })""")
        print("version:", await page.evaluate("() => (window.__cfg && window.__cfg.version) || ''"))
        print("titles:", titles)
        await page.screenshot(path=str(OUT / "live-v3242-hub.png"))
        await page.click("#nfClose")
        await page.wait_for_timeout(300)

        await page.evaluate("() => window.I18N.setLang('en')")
        await page.wait_for_timeout(500)
        await page.click("#notifBell")
        await page.wait_for_timeout(700)
        titles_en = await page.evaluate("""() => [...document.querySelectorAll('#nfList .nf-title')].map(function (el) { return el.textContent; })""")
        print("titles(en):", titles_en)
        await page.screenshot(path=str(OUT / "live-v3242-hub-en.png"))
        print("console errors:", errors[:3])
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
