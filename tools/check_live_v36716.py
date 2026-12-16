"""딮기 시그널 v3.67.16 라이브 검수 — https://dk-signal.vercel.app

  LD_LIBRARY_PATH=/workspace/.cache/chromedeps/usr/lib/x86_64-linux-gnu python3 tools/check_live_v36716.py

- PC 1440x900 · 1280x800 (다크) + 1440 라이트, 모바일 390x844 — 6탭(홈·캘린더·팬응원·영상·전적·기록·게임) 전부
- 확인: /api/config version · sw 캐시 · 캘린더 일정 노출(6줄·'+N' 배지 없음) · 전적 왼쪽 목록 392px/스크롤 박스 없음 ·
        Riot API 상태 · 탭별 가로 넘침 0 · 콘솔 오류 0
- 스크린샷: downloads/dk-signal/v36716/
"""
import asyncio
import json
import pathlib
import urllib.request

from playwright.async_api import async_playwright

BASE = "https://dk-signal.vercel.app/index.html"
ORIGIN = "https://dk-signal.vercel.app"
OUT = pathlib.Path("/workspace/downloads/dk-signal/v36716")
OUT.mkdir(parents=True, exist_ok=True)

METRICS = """() => {
  const q = (s) => document.querySelector(s);
  const rect = (e) => { if (!e) return null; const r = e.getBoundingClientRect();
    return {x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height)}; };
  const b = (s) => rect(q(s));
  const vw = document.documentElement.clientWidth;
  const spilling = [...document.querySelectorAll('.panel:not([hidden]) *')].filter((e) => {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    return r.right > vw + 2 || r.left < -2;
  }).slice(0, 8).map((e) => (e.tagName + '.' + (e.className || '')).slice(0, 60));
  const bars = [...document.querySelectorAll('.cal-bar')];
  const list = q('#soloList');
  const cs = list ? getComputedStyle(list) : null;
  return {
    tab: (document.querySelector('.tab.is-active span') || {}).textContent || '',
    docH: document.documentElement.scrollHeight,
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    spilling,
    panelW: (() => { const e = document.querySelector('.panel:not([hidden])'); return e ? Math.round(e.getBoundingClientRect().width) : null; })(),
    /* 캘린더 */
    calWeeks: document.querySelectorAll('.cal-week').length,
    calBarCount: bars.length,
    calMoreCount: document.querySelectorAll('.cal-more').length,
    calBarsClipped: bars.filter((e) => e.scrollHeight > e.clientHeight + 1).length,
    calBarH: (() => { const e = q('.cal-bar'); return e ? {h: Math.round(e.getBoundingClientRect().height), lh: getComputedStyle(e).lineHeight, fs: getComputedStyle(e).fontSize} : null; })(),
    calGridH: (() => { const e = q('.cal-grid'); return e ? Math.round(e.getBoundingClientRect().height) : null; })(),
    calBarTexts: bars.slice(0, 30).map((e) => e.textContent.trim()),
    calSelectedDay: (q('#calDayTitle') || {}).textContent || '',
    /* 전적·기록 */
    cols: (() => { const e = q('.solo-inline'); return e ? getComputedStyle(e).gridTemplateColumns : null; })(),
    listMaxH: cs ? cs.maxHeight : null,
    listOverflowY: cs ? cs.overflowY : null,
    listScroll: list ? {scrollH: list.scrollHeight, clientH: list.clientHeight} : null,
    itemCount: document.querySelectorAll('#soloList .si-item').length,
    lastItem: (() => { const it = document.querySelectorAll('#soloList .si-item'); const e = it[it.length-1]; if (!e) return null; const r = e.getBoundingClientRect(); return {y: Math.round(r.y), h: Math.round(r.height), text: e.textContent.trim().slice(0, 40)}; })(),
    soloMeta: (q('#soloMeta2') || {}).textContent || '',
    soloNote: (q('#soloNote') || {}).textContent || '',
    stage: b('.si-stage'),
    stageMaxH: (() => { const e = q('.si-stage'); return e ? getComputedStyle(e).maxHeight : null; })(),
    siPanelScroll: (() => { const e = q('#soloDetail .si-panel'); return e ? {scrollH: e.scrollHeight, clientH: e.clientHeight} : null; })(),
    siRows: document.querySelectorAll('#soloDetail .si-prow').length,
    emptyPanel: !!q('#soloDetail .si-panel-empty'),
    pager: b('.si-pager'),
    /* 공통 */
    cards: document.querySelectorAll('.card, .hm-block, .st-row, .gm-main').length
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
    await page.wait_for_timeout(3200)
    await dismiss(page)
    res = {}

    async def shot(name, full=False):
        await page.screenshot(path=str(OUT / f"{tag}_{name}.png"), full_page=full)

    # 1) 홈
    await shot("01_home")
    res["home"] = await page.evaluate(METRICS)

    # 2) 캘린더
    await page.click('.tabs [data-tab="official"]')
    await page.wait_for_timeout(1200)
    await shot("02_official_list")
    res["official"] = await page.evaluate(METRICS)
    try:
        await page.click('[data-official-view="calendar"]')
        await page.wait_for_timeout(1600)
    except Exception:
        pass
    await shot("03_calendar")
    await shot("03b_calendar_full", full=True)
    res["calendar"] = await page.evaluate(METRICS)

    # 3) 팬 응원
    await page.click('.tabs [data-tab="cheer"]')
    await page.wait_for_timeout(2200)
    await shot("04_cheer")
    res["cheer"] = await page.evaluate(METRICS)

    # 4) 영상
    await page.click('.tabs [data-tab="video"]')
    await page.wait_for_timeout(2600)
    await shot("05_video")
    res["video"] = await page.evaluate(METRICS)

    # 5) 전적·기록
    await page.click('.tabs [data-tab="solo"]')
    await page.wait_for_timeout(5000)
    await shot("06_records")
    await shot("06b_records_full", full=True)
    res["records"] = await page.evaluate(METRICS)

    bar = await page.query_selector("#soloList .si-replay-bar")
    res["hasReplayBar"] = bool(bar)
    if bar and w >= 1024:
        await bar.click()
        await page.wait_for_timeout(4000)
        res["video_open"] = await page.evaluate(METRICS)
        await shot("07_records_video")
        xb = await page.query_selector("[data-vid-close]")
        if xb:
            await xb.click()
            await page.wait_for_timeout(900)

    # 6) 게임
    await page.click('.tabs [data-tab="game"]')
    await page.wait_for_timeout(2200)
    await shot("08_game")
    res["game"] = await page.evaluate(METRICS)

    res["consoleErrors"] = errs[:]
    await ctx.close()
    return res


async def main():
    cfg = json.load(urllib.request.urlopen(ORIGIN + "/api/config"))
    sw = urllib.request.urlopen(ORIGIN + "/sw.js").read().decode("utf-8", "replace")
    head = {"configVersion": cfg.get("version"),
            "swCache": next((l for l in sw.splitlines() if "const CACHE" in l), ""),
            "bundleHashes": cfg.get("hashes") or cfg.get("build") or None}
    async with async_playwright() as p:
        b = await p.chromium.launch()
        out = {"head": head}
        out["pc1440"] = await capture(b, "pc1440", 1440, 900, "black")
        out["pc1280"] = await capture(b, "pc1280", 1280, 800, "black")
        out["pc1440_light"] = await capture(b, "pc1440_light", 1440, 900, "white")
        out["mobile"] = await capture(b, "mobile", 390, 844, "black")
        await b.close()
    print(json.dumps(out, ensure_ascii=False, indent=1))


asyncio.run(main())
