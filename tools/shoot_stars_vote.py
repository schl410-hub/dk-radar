"""'스타즈' 팬 투표(VOTES: esports-hof-stars-2026) 로컬 시안 캡처 — 커밋·배포 없이 화면만 확인.

    cd work/dk-radar
    python3 tools/mock_server.py 8771 &
    python3 tools/shoot_stars_vote.py            # 캡처 + 점검
    python3 tools/shoot_stars_vote.py base       # (데이터 추가 전) 기준 화면만

- 390×844 (갤럭시 기준) · 언어 ko
- 결과물
    /workspace/downloads/dk-signal/mockup-stars-vote-popup.png   진입 투표 팝업
    /workspace/downloads/dk-signal/mockup-stars-vote-tab.png     🗳️ 투표 탭
    /workspace/downloads/dk-signal/mockup-stars-vote-home.png    홈 다가오는 일정 & 투표
    /workspace/downloads/dk-signal/mockup-stars-vote-cal.png     캘린더 12월 (12.07)
"""
import os
import pathlib
import sys

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

from playwright.async_api import async_playwright

URL = "http://127.0.0.1:8771/index.html"
OUT = pathlib.Path("/workspace/downloads/dk-signal")
CHROME = pathlib.Path("/workspace/.pw-browsers/chromium-1255/chrome-linux64/chrome")
SUFFIX = "base" if len(sys.argv) > 1 and sys.argv[1] == "base" else "stars"

HIDE_POP = """
try {
  var d = new Date();
  var t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.votePop.hide', t);
  localStorage.setItem('dk.signal.supPop.hide', t);
  localStorage.setItem('dk.signal.lang', 'ko');
} catch (e) {}
"""
SHOW_POP = """
try {
  var d = new Date();
  var t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  localStorage.removeItem('dk.signal.votePop.hide');
  localStorage.setItem('dk.signal.supPop.hide', t);
  localStorage.setItem('dk.signal.lang', 'ko');
} catch (e) {}
"""


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    errors = []
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=str(CHROME), args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR", timezone_id="Asia/Seoul")
        page = await ctx.new_page()
        page.on("console", lambda m: errors.append("console:" + m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append("pageerror:" + str(e)))

        # 1) 진입 투표 팝업
        await page.add_init_script(SHOW_POP)
        await page.goto(URL, wait_until="load")
        await page.wait_for_timeout(2200)
        await page.screenshot(path=str(OUT / ("mockup-stars-vote-popup.png" if SUFFIX == "stars" else "base-popup.png")))
        n = await page.evaluate("() => { var l = document.querySelectorAll('#votePopList .vp-item'); return l.length; }")
        print("popup items:", n)

        # 2) 홈 다가오는 일정 & 투표
        page2 = await ctx.new_page()
        await page2.add_init_script(HIDE_POP)
        await page2.goto(URL, wait_until="load")
        await page2.wait_for_timeout(1800)
        card = await page2.query_selector('#homeSched')
        if card:
            await card.scroll_into_view_if_needed()
            await page2.wait_for_timeout(500)
            await page2.screenshot(path=str(OUT / ("mockup-stars-vote-home.png" if SUFFIX == "stars" else "base-home.png")))
            print("home cards:", await page2.evaluate("() => document.querySelectorAll('#homeSched .hm-ev').length"))
            print("home texts:", await page2.evaluate(
                "() => Array.from(document.querySelectorAll('#homeSched .hm-ev')).map(function(e){return e.innerText.replace(/\\n/g,' | ')})"))

        # 3) 🗳️ 투표 탭 (일정&투표 탭 → 투표 보기)
        await page2.evaluate("""() => {
          var t = document.querySelector('[data-tab=\"official\"]');
          if (t) t.click();
        }""")
        await page2.wait_for_timeout(500)
        clicked = await page2.evaluate("""() => {
          var v = document.querySelector('[data-official-view=\"votes\"]');
          if (!v) return 'no-btn';
          v.click(); return 'ok';
        }""")
        print("vote tab click:", clicked)
        await page2.wait_for_timeout(900)
        tab = await page2.query_selector('#votesHost')
        if tab:
            await tab.scroll_into_view_if_needed()
            await page2.wait_for_timeout(400)
        await page2.screenshot(path=str(OUT / ("mockup-stars-vote-tab.png" if SUFFIX == "stars" else "base-tab.png")))
        print("tab texts:", await page2.evaluate("() => (document.querySelector('#votesHost')||{}).innerText"))

        # 4) 캘린더 12월 · 12.07 클릭
        await page2.evaluate("""() => {
          var c = document.querySelector('[data-official-view=\"calendar\"]');
          if (c) c.click();
        }""")
        await page2.wait_for_timeout(800)
        await page2.evaluate("""() => {
          var t = document.querySelector('[data-cal-day=\"2026-12-07\"]');
          if (t) t.click();
        }""")
        await page2.wait_for_timeout(700)
        await page2.screenshot(path=str(OUT / ("mockup-stars-vote-cal.png" if SUFFIX == "stars" else "base-cal.png")))
        print("cal day 12.07:", await page2.evaluate("() => (document.querySelector('#calSheet')||{}).innerText"))
        await page2.evaluate("() => { var c = document.querySelector('#calSheetClose'); if (c) c.click(); }")
        await page2.wait_for_timeout(500)
        await page2.evaluate("""() => { var g = document.querySelector('#calGrid'); if (g) g.scrollIntoView({block:'center'}); }""")
        await page2.wait_for_timeout(400)
        await page2.screenshot(path=str(OUT / ("mockup-stars-vote-cal-grid.png" if SUFFIX == "stars" else "base-cal-grid.png")))
        print("cal 12.07 cell:", await page2.evaluate("() => (document.querySelector('[data-cal-day=\"2026-12-07\"]')||{}).innerText"))
        # MY PICK 을 카나비로 바꾸면 MY PICK 한 줄에 스타즈 투표가 붙는지
        await page2.evaluate("""() => {
          try { localStorage.setItem('dk.signal.mypick', 'kanavi'); } catch (e) {}
        }""")
        await page2.goto(URL, wait_until="load")
        await page2.wait_for_timeout(1800)
        print("pick dday (kanavi):", await page2.evaluate("() => (document.querySelector('#pickBanner .dd-s')||{}).innerHTML"))

        print("ERRORS:", errors)
        await browser.close()


import asyncio
asyncio.run(main())
