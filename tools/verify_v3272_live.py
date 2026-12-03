"""v3.27.2 라이브 확인 — dk-signal.vercel.app 스매쉬 2주년 서포트 '원문 X 보기' 링크

    LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu python3 tools/verify_v3272_live.py

확인하는 것
  1) 라이브 /api/config version 3.27.2 · data.js · sw.js 캐시 dk-signal-v44
  2) 라이브 진입 팝업 2/2 스매쉬 '원문 X 보기' = 새 링크
  3) 라이브 홈 팬 서포트 줄 → 팝업 링크 = 새 링크
  4) 라이브 캘린더 12.10 상세 '원문 X 보기' = 새 링크 · 옛 링크 0
결과물: /workspace/downloads/dk-signal/_v3272-live-*.png
"""
import asyncio
import json
import os
import pathlib
import urllib.request

from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

BASE = "https://dk-signal.vercel.app/index.html"
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)
NEW = "https://x.com/positiiivez/status/2128159289252741483"
NEW_ID = "2128159289252741483"
OLD_ID = "2124047316885942276"

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else " :: " + str(detail)[:600]))


def fetch(url):
    req = urllib.request.Request(url + ("&" if "?" in url else "?") + "cb=live", headers={"Cache-Control": "no-cache"})
    return urllib.request.urlopen(req, timeout=20).read().decode("utf-8")


async def read_popup(page):
    return await page.evaluate("""() => {
      const m = document.getElementById('supPop');
      const q = (s) => { const el = document.querySelector(s); return el ? (el.textContent || '').trim() : ''; };
      return { open: !!m && !m.hidden, title: q('#supPopTitleText'),
               go: (document.getElementById('supPopGo') || {}).href || '' };
    }""")


async def wait_popup(page, timeout_s=10):
    for _ in range(timeout_s * 10):
        st = await read_popup(page)
        if st["open"]:
            return st
        await page.wait_for_timeout(100)
    return await read_popup(page)


async def close_vote(page):
    if await page.evaluate("() => { const v = document.getElementById('votePop'); return v && !v.hidden; }"):
        await page.click("#votePopDone")
        return True
    return False


async def main():
    cfg = json.loads(fetch("https://dk-signal.vercel.app/api/config"))
    check("라이브 /api/config version 3.27.2", cfg.get("version") == "3.27.2", cfg.get("version"))
    check("라이브 data.js 스매쉬 링크 = 새 링크", f"positiiivez/status/{NEW_ID}" in fetch("https://dk-signal.vercel.app/data.js"))
    check("라이브 data.js 옛 링크 0", OLD_ID not in fetch("https://dk-signal.vercel.app/data.js?again=1"))
    check("라이브 sw.js 캐시 dk-signal-v44", "const CACHE = 'dk-signal-v44';" in fetch("https://dk-signal.vercel.app/sw.js"))

    async with async_playwright() as p:
        opts = {"args": ["--force-color-profile=srgb", "--font-render-hinting=none", "--disable-dev-shm-usage"]}
        chrome = pathlib.Path("/workspace/.pw-browsers/chromium-1255/chrome-linux64/chrome")
        if chrome.exists():
            opts["executable_path"] = str(chrome)
        browser = await p.chromium.launch(**opts)
        errors = []
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul")
        page = await ctx.new_page()
        page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
        page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
        await page.goto(BASE, wait_until="networkidle")
        await page.wait_for_timeout(600)

        st1 = await wait_popup(page)
        check("라이브 진입 1/2 = 쇼메이커 (기존 링크)", st1["open"] and "쇼메이커" in st1["title"]
              and st1["go"] == "https://x.com/O722O119/status/2126914903198072863", st1)
        await page.click("#supPopDone")
        st2 = await wait_popup(page)
        check("라이브 진입 2/2 = 스매쉬 2주년", st2["open"] and "스매쉬" in st2["title"], st2)
        check("라이브 진입 팝업 '원문 X 보기' = 새 링크", st2["go"] == NEW, st2["go"])
        await page.screenshot(path=str(OUT / "_v3272-live-smash-popup.png"))
        await page.click("#supPopDone")
        await page.wait_for_timeout(700)
        await close_vote(page)
        await page.wait_for_timeout(400)

        await page.click('#homeSched .sup-row[data-sup-open="smash-2nd"]')
        st3 = await wait_popup(page)
        check("라이브 홈 카드 → 팝업 '원문 X 보기' = 새 링크", st3["open"] and st3["go"] == NEW, st3)
        await page.click("#supPopDone")
        await page.wait_for_timeout(500)

        await page.click('[data-tab="official"]')
        await page.wait_for_timeout(800)
        await page.click('[data-official-view="calendar"]')
        await page.wait_for_timeout(800)
        await page.click('[data-cal-day="2026-12-10"]')
        await page.wait_for_timeout(700)
        cal = await page.evaluate("""() => Array.from(document.querySelectorAll('#calSheet a.sup-go')).map(a => ({
            text: (a.textContent || '').trim(), href: a.href }))""")
        check("라이브 캘린더 12.10 상세 — 스매쉬 '원문 X 보기' = 새 링크", any(l["href"] == NEW for l in cal), cal)
        check("라이브 캘린더 상세에 옛 링크 0", not any(OLD_ID in l["href"] for l in cal), cal)
        await page.screenshot(path=str(OUT / "_v3272-live-cal-day.png"))
        try:
            await page.click("#calSheetClose")
        except Exception:
            pass
        await page.wait_for_timeout(400)

        all_links = await page.evaluate("""() => Array.from(document.querySelectorAll('a[href]')).map(a => a.href)
            .filter(h => h.indexOf('positiiivez') > -1 || h.indexOf('2124047316885942276') > -1)""")
        check("라이브 화면 앵커 중 옛 스매쉬 링크 0", not any(OLD_ID in h for h in all_links), all_links)
        check("라이브 콘솔·페이지 에러 0", errors == [], errors[:3])
        await ctx.close()
        await browser.close()

    print(f"\n== v3.27.2 live == {sum(1 for _, ok in results if ok)} / {len(results)}")
    fails = [n for n, ok in results if not ok]
    if fails:
        print("실패:", fails)
        raise SystemExit(1)


if __name__ == "__main__":
    asyncio.run(main())
