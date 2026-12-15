"""딮기 시그널 v3.67.15 라이브 검수 — https://dk-signal.vercel.app

  LD_LIBRARY_PATH=/workspace/.cache/chromedeps/usr/lib/x86_64-linux-gnu python3 tools/check_live_v36715.py

- PC 1440x900 다크·라이트 각 6탭 + 모바일 390x844
- 콘솔 오류 0 · 가로 넘침 0 · 전적·기록 첫 판 자동 선택 · [솔랭 풀영상 보기] → 플레이어(컴팩트/가로 꽉/접기)
- 스크린샷: downloads/dk-signal/v36715/{dark,light,mobile}_*.png
"""
import asyncio
import json
import pathlib

from playwright.async_api import async_playwright

BASE = "https://dk-signal.vercel.app/index.html"
OUT = pathlib.Path("/workspace/downloads/dk-signal/v36715")
OUT.mkdir(parents=True, exist_ok=True)

METRICS = """() => {
  const q = (s) => document.querySelector(s);
  const b = (s) => { const e = q(s); if (!e) return null; const r = e.getBoundingClientRect();
    return {x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height)}; };
  const panel = document.querySelector('.panel:not([hidden])');
  return {
    ver: (window.__dkVer || '') + '',
    docH: document.documentElement.scrollHeight,
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    panelW: panel ? Math.round(panel.getBoundingClientRect().width) : null,
    tab: (document.querySelector('.tab.is-active span') || {}).textContent || '',
    listItems: document.querySelectorAll('#soloList .si-item').length,
    detailRows: document.querySelectorAll('#soloDetail .si-prow').length,
    emptyPanel: !!q('#soloDetail .si-panel-empty'),
    siVid: b('#siVid'), siVidFrame: b('#siVidFrame'),
    barText: (q('#soloList .si-replay-bar') || {}).textContent || '',
    calWeek: b('.cal-week'), calMore: b('.cal-more'),
    hmCols: [b('.hm-col[data-col="a"]'), b('.hm-col[data-col="b"]'), b('.hm-col[data-col="c"]')],
    gm: b('.gm-wrap'), st: b('#videoPaneLive .station-list'),
  };
}"""


async def dismiss(page):
    for _ in range(5):
        hit = False
        for sel in ["#supPopClose", "#votePopClose", "#upPopClose"]:
            try:
                if await page.is_visible(sel):
                    await page.click(sel, timeout=2500)
                    await page.wait_for_timeout(350)
                    hit = True
            except Exception:
                pass
        if not hit:
            break


async def capture(browser, tag, w, h, base):
    ctx = await browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, locale="ko-KR")
    await ctx.add_init_script(
        "try{localStorage.setItem('dk.signal.lang','ko');localStorage.setItem('dk.signal.base','%s');"
        "var d=new Date().toISOString().slice(0,10);"
        "localStorage.setItem('dk.signal.supPop.hide',d);localStorage.setItem('dk.signal.votePop','off:'+d);}catch(e){}" % base
    )
    page = await ctx.new_page()
    errs = []
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append(str(e)))
    await page.goto(BASE, wait_until="domcontentloaded")
    await page.wait_for_timeout(3000)
    await dismiss(page)
    res = {}

    async def shot(name):
        await page.screenshot(path=str(OUT / f"{tag}_{name}.png"))

    await shot("01_home")
    res["home"] = await page.evaluate(METRICS)

    await page.click('.tabs [data-tab="official"]')
    await page.wait_for_timeout(1200)
    try:
        await page.click('[data-official-view="calendar"]')
        await page.wait_for_timeout(1500)
    except Exception:
        pass
    await shot("02_calendar")
    res["calendar"] = await page.evaluate(METRICS)

    await page.click('.tabs [data-tab="cheer"]')
    await page.wait_for_timeout(2000)
    await shot("03_cheer")
    res["cheer"] = await page.evaluate(METRICS)

    await page.click('.tabs [data-tab="video"]')
    await page.wait_for_timeout(2500)
    await shot("04_video")
    res["video"] = await page.evaluate(METRICS)

    await page.click('.tabs [data-tab="solo"]')
    await page.wait_for_timeout(5000)
    await shot("05_records")
    res["records"] = await page.evaluate(METRICS)

    bar = await page.query_selector("#soloList .si-replay-bar")
    res["hasBar"] = bool(bar)
    if bar and w >= 1024:
        await bar.click()
        await page.wait_for_timeout(4500)
        res["video_open"] = await page.evaluate(METRICS)
        await shot("06_video_compact")
        tb = await page.query_selector("[data-vid-size]")
        if tb:
            await tb.click()
            await page.wait_for_timeout(800)
            res["video_wide"] = await page.evaluate(METRICS)
            res["video_wide_label"] = await tb.text_content()
        await shot("07_video_wide")
        xb = await page.query_selector("[data-vid-close]")
        if xb:
            await xb.click()
            await page.wait_for_timeout(900)
            res["video_closed"] = await page.evaluate(METRICS)
        await shot("08_video_closed")

    await page.click('.tabs [data-tab="game"]')
    await page.wait_for_timeout(2000)
    await shot("09_game")
    res["game"] = await page.evaluate(METRICS)

    res["consoleErrors"] = errs
    await ctx.close()
    return res


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        out = {}
        out["pc_dark"] = await capture(b, "dark", 1440, 900, "black")
        out["pc_light"] = await capture(b, "light", 1440, 900, "white")
        out["mobile"] = await capture(b, "mobile", 390, 844, "black")
        await b.close()
        print(json.dumps(out, ensure_ascii=False, indent=1))


asyncio.run(main())
