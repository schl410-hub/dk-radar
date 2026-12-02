"""v3.26.0 라이브 캡처 — 실제 dk-signal.vercel.app 의 팬 서포트 단독 팝업 2장 · 홈 묶음 카드

    cd work/dk-radar
    LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu python3 tools/shoot_v3260_live.py

- 운영 서버 그대로 봅니다(픽스처·라우팅 없음). 로그인·결제 없음.
- 결과물: /workspace/downloads/dk-signal/live-v3260-showmaker-popup.png
          /workspace/downloads/dk-signal/live-v3260-smash-popup.png
          /workspace/downloads/dk-signal/live-v3260-home.png
          /workspace/downloads/dk-signal/live-v3260-en-360.png (영어 360px 확인용)
"""
import asyncio
import os
import pathlib

from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

BASE = "https://dk-signal.vercel.app/"
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)


async def popup_state(page):
    return await page.evaluate("""() => {
      const m = document.getElementById('supPop');
      const q = (s) => { const el = document.querySelector(s); return el ? (el.textContent || '').trim() : ''; };
      return {
        open: !!m && !m.hidden,
        title: q('#supPopTitleText'),
        kicker: q('#supPopKicker'),
        poster: (document.getElementById('supPoster') || {}).src || '',
        loaded: (() => { const i = document.getElementById('supPoster'); return i ? [i.naturalWidth, i.naturalHeight] : null; })(),
      };
    }""")


async def wait_popup(page, timeout_s=12):
    for _ in range(timeout_s * 10):
        st = await popup_state(page)
        if st["open"]:
            return st
        await page.wait_for_timeout(100)
    return await popup_state(page)


async def main():
    async with async_playwright() as p:
        opts = {"args": ["--force-color-profile=srgb", "--font-render-hinting=none",
                         "--disable-dev-shm-usage", "--disable-gpu",
                         "--disable-features=Translate,BackForwardCache"]}
        chrome = pathlib.Path("/workspace/.pw-browsers/chromium-1255/chrome-linux64/chrome")
        if chrome.exists():
            opts["executable_path"] = str(chrome)
        browser = await p.chromium.launch(**opts)
        errors = []

        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul")
        await ctx.add_init_script("""
          try {
            localStorage.setItem('dk.signal.lang', 'ko');
            var d = new Date();
            var t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
            localStorage.setItem('dk.signal.votePop.hide', t);   /* 투표 팝업은 이미 본 상태로 */
            localStorage.removeItem('dk.signal.supPop.hide');
            localStorage.removeItem('dk.signal.supPop.hide.showmaker-9th');
            localStorage.removeItem('dk.signal.supPop.hide.smash-2nd');
          } catch (e) {}
        """)
        page = await ctx.new_page()
        page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
        page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
        await page.goto(BASE, wait_until="networkidle")
        await page.wait_for_timeout(600)
        if await page.evaluate("() => { const v = document.getElementById('votePop'); return v && !v.hidden; }"):
            await page.click("#votePopDone")

        st1 = await wait_popup(page)
        for _ in range(60):
            if (await popup_state(page))["loaded"][0]:
                break
            await page.wait_for_timeout(100)
        st1 = await popup_state(page)
        print("1/2:", st1["kicker"], "|", st1["title"], "|", st1["loaded"])
        await page.screenshot(path=str(OUT / "live-v3260-showmaker-popup.png"))
        await page.click("#supPopDone")

        st2 = await wait_popup(page)
        for _ in range(60):            # 포스터(webp)가 실제로 그려질 때까지 기다렸다가 찍습니다
            if (await popup_state(page))["loaded"][0]:
                break
            await page.wait_for_timeout(100)
        st2 = await popup_state(page)
        print("2/2:", st2["kicker"], "|", st2["title"], "|", st2["loaded"])
        await page.screenshot(path=str(OUT / "live-v3260-smash-popup.png"))
        await page.click("#supPopDone")
        await page.wait_for_timeout(900)

        # 홈 — 팬 서포트 묶음 카드가 화면 가운데 오게 스크롤
        await page.evaluate("""() => { const c = document.querySelector('#homeSched .hm-ev.is-support');
                                       if (c) c.scrollIntoView({ block: 'center' }); }""")
        await page.wait_for_timeout(600)
        await page.screenshot(path=str(OUT / "live-v3260-home.png"))
        home = await page.evaluate("""() => ({
          rows: Array.from(document.querySelectorAll('#homeSched .sup-row')).map(b => b.getAttribute('data-sup-open')),
          text: (document.querySelector('#homeSched .hm-ev.is-support') || {}).innerText || '',
        })""")
        print("home rows:", home["rows"])
        print("home text:", home["text"].replace("\n", " | "))

        # 영어 360px — 좁은 라벨이 두 줄로 접히지 않는지
        ctx2 = await browser.new_context(viewport={"width": 360, "height": 800}, device_scale_factor=2,
                                         locale="en-US", color_scheme="dark", timezone_id="Asia/Seoul")
        await ctx2.add_init_script("""
          try {
            localStorage.setItem('dk.signal.lang', 'en');
            var d = new Date();
            var t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
            localStorage.setItem('dk.signal.votePop.hide', t);
            localStorage.removeItem('dk.signal.supPop.hide.showmaker-9th');
            localStorage.removeItem('dk.signal.supPop.hide.smash-2nd');
          } catch (e) {}
        """)
        p2 = await ctx2.new_page()
        p2.on("pageerror", lambda e: errors.append("pageerror[en]: " + str(e)))
        p2.on("console", lambda m: errors.append("console[en]: " + m.text) if m.type == "error" else None)
        await p2.goto(BASE, wait_until="networkidle")
        await p2.wait_for_timeout(500)
        st3 = await wait_popup(p2)
        print("en 1/2:", st3["kicker"], "|", st3["title"])
        await p2.click("#supPopDone")
        st4 = await wait_popup(p2)
        labels = await p2.evaluate("""() => Array.from(document.querySelectorAll('#supPopLines li span')).map(s => [s.textContent, s.offsetHeight])""")
        print("en 2/2:", st4["title"], labels)
        ovf = await p2.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
        print("en overflow:", ovf)
        await p2.screenshot(path=str(OUT / "live-v3260-en-360.png"))

        cfg = await p2.evaluate("() => fetch('/api/config', { cache: 'no-store' }).then(r => r.json()).then(j => j.version)")
        print("live version:", cfg)
        print("errors:", errors[:5])
        await browser.close()


asyncio.run(main())
