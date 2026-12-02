"""v3.26.1 라이브 확인 — https://dk-signal.vercel.app 진입 팝업 순서 (서포트 1/2 → 2/2 → 투표 팝업)

    LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu python3 tools/verify_v3261_live.py

결과물: /workspace/downloads/dk-signal/_v3261-live-*.png
"""
import asyncio
import json
import os
import pathlib
import time

from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

URL = "https://dk-signal.vercel.app/"
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)
results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else " :: " + str(detail)[:600]))


async def state(page):
    return await page.evaluate("""() => {
      const sup = document.getElementById('supPop');
      const vote = document.getElementById('votePop');
      const q = (s) => { const el = document.querySelector(s); return el ? (el.textContent || '').trim() : ''; };
      return {
        sup: !!sup && !sup.hidden, vote: !!vote && !vote.hidden,
        title: q('#supPopTitleText'), kicker: q('#supPopKicker'),
        poster: (() => { const i = document.getElementById('supPoster'); return i ? [i.getAttribute('src'), i.naturalWidth] : null; })(),
        voteItems: document.querySelectorAll('#votePopList li').length,
        voteText: (document.getElementById('votePopList') || {}).innerText || '',
        ver: (document.querySelector('[data-app-ver]') || {}).textContent || '',
      };
    }""")


async def wait_until(page, pred, timeout_s=15.0):
    end = time.time() + timeout_s
    last = None
    while time.time() < end:
        last = await state(page)
        if pred(last):
            return last
        await page.wait_for_timeout(150)
    return last


def hide_script(keys):
    today = time.strftime("%Y-%m-%d")
    body = "".join(f"try{{localStorage.setItem({json.dumps(k)}, {json.dumps(today)});}}catch(e){{}}" for k in keys)
    return "(() => {" + body + "})()"


async def main():
    async with async_playwright() as p:
        opts = {"args": ["--force-color-profile=srgb", "--font-render-hinting=none", "--disable-dev-shm-usage"]}
        chrome = pathlib.Path("/workspace/.pw-browsers/chromium-1255/chrome-linux64/chrome")
        if chrome.exists():
            opts["executable_path"] = str(chrome)
        browser = await p.chromium.launch(**opts)
        errors = []

        async def fresh(init_js=None):
            ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                            locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul")
            if init_js:
                await ctx.add_init_script(init_js)
            page = await ctx.new_page()
            page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
            await page.goto(URL, wait_until="load")
            return ctx, page

        # A) 기본 순서
        ctx, a = await fresh()
        s1 = await wait_until(a, lambda s: s["sup"] or s["vote"])
        check("라이브 A-1 첫 팝업 = 쇼메이커 9주년 서포트(1/2)",
              s1["sup"] and s1["title"] == "쇼메이커 9주년 서포트" and s1["kicker"] == "FAN SUPPORT · 안내 1 / 2", s1)
        check("라이브 A-2 서포트가 떠 있는 동안 투표 팝업은 닫혀 있음", s1["vote"] is False, s1)
        check("라이브 A-3 포스터 로드됨", bool(s1["poster"]) and s1["poster"][1] and s1["poster"][1] > 100, s1["poster"])
        await a.screenshot(path=str(OUT / "_v3261-live-1-showmaker.png"))
        await a.click("#supPopDone")
        s2 = await wait_until(a, lambda s: s["sup"] or s["vote"])
        check("라이브 A-4 닫으면 스매쉬 2주년 서포트(2/2)",
              s2["sup"] and s2["title"] == "스매쉬 2주년 서포트" and s2["kicker"] == "FAN SUPPORT · 안내 2 / 2", s2)
        check("라이브 A-5 2/2 에서도 투표 팝업은 닫혀 있음", s2["vote"] is False, s2)
        await a.screenshot(path=str(OUT / "_v3261-live-2-smash.png"))
        await a.click("#supPopDone")
        s3 = await wait_until(a, lambda s: s["vote"] or s["sup"])
        check("라이브 A-6 서포트 둘을 닫으면 투표 팝업", s3["vote"] and not s3["sup"], s3)
        check("라이브 A-7 투표 팝업 내용(스타즈 포함)", s3["voteItems"] >= 1 and "스타즈" in s3["voteText"],
              {"n": s3["voteItems"], "t": s3["voteText"][:120]})
        await a.screenshot(path=str(OUT / "_v3261-live-3-vote.png"))
        await a.click("#votePopDone")
        await a.wait_for_timeout(1500)
        s4 = await state(a)
        check("라이브 A-8 투표까지 닫으면 더 뜨지 않음", s4["sup"] is False and s4["vote"] is False, s4)
        await ctx.close()

        # B) 서포트 둘 다 오늘 하루 보지 않기 → 투표 팝업 바로
        ctx, b = await fresh(hide_script(["dk.signal.supPop.hide.showmaker-9th", "dk.signal.supPop.hide.smash-2nd"]))
        sb = await wait_until(b, lambda s: s["vote"] or s["sup"])
        check("라이브 B-1 서포트를 다 숨기면 투표 팝업이 바로", sb["vote"] and not sb["sup"], sb)
        await ctx.close()

        # C) 투표 숨김 → 서포트만
        ctx, c = await fresh(hide_script(["dk.signal.votePop.hide"]))
        c1 = await wait_until(c, lambda s: s["sup"] or s["vote"])
        c2 = None
        if c1["sup"]:
            await c.click("#supPopDone")
            c2 = await wait_until(c, lambda s: s["sup"] or s["vote"])
        if c2 and c2["sup"]:
            await c.click("#supPopDone")
            await c.wait_for_timeout(1600)
        c3 = await state(c)
        check("라이브 C-1 투표를 숨기면 서포트 1/2 → 2/2 만 뜨고 끝",
              c1["title"] == "쇼메이커 9주년 서포트" and c2 and c2["title"] == "스매쉬 2주년 서포트"
              and c3["sup"] is False and c3["vote"] is False, [c1["title"], c2 and c2["title"], c3])
        await ctx.close()

        check("콘솔·페이지 에러 0", len(errors) == 0, errors[:5])
        await browser.close()

    print("\n=== 결과:", sum(1 for _, ok in results if ok), "/", len(results), "통과")
    fails = [n for n, ok in results if not ok]
    if fails:
        print("실패:", fails)
    return 0 if not fails else 1


raise SystemExit(asyncio.run(main()))
