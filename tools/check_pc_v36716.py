"""v3.67.16 로컬 검증 — PC 전적·기록 왼쪽 목록 폭(392px)·스크롤 박스 제거 + 1024~1359 폭 확인.

  LD_LIBRARY_PATH=/workspace/.cache/chromedeps/usr/lib/x86_64-linux-gnu python3 tools/check_pc_v36716.py

- tools/dev_server.js 를 8766 에 띄우고, /api/solo* 만 실측 스냅샷(work/_fix)으로 갈아 끼웁니다.
- 1440x900 · 1280x800 · 1366x768 · 1024x768 네 폭에서 전적·기록만 봅니다.
- 확인: 왼쪽 열 392px · #soloList 스크롤 박스 없음(10판이 전부 펼쳐짐) · 오른쪽 무대 폭/높이 · 가로 넘침 0 · 콘솔 오류 0
- 스크린샷: downloads/dk-signal/v36716/local/
"""
import asyncio
import json
import os
import pathlib
import shutil
import subprocess
import time
import urllib.request

from playwright.async_api import async_playwright

PORT = 8766
BASE = f"http://127.0.0.1:{PORT}/index.html"
ROOT = pathlib.Path(__file__).resolve().parent.parent
FIX = pathlib.Path("/workspace/work/_fix")
OUT = pathlib.Path("/workspace/downloads/dk-signal/v36716/local")
OUT.mkdir(parents=True, exist_ok=True)


def node_bin():
    for cand in [os.environ.get("NODE_BIN"), "/workspace/.node/bin/node", shutil.which("node")]:
        if cand and pathlib.Path(cand).exists():
            return str(cand)
    return "node"


def start_server():
    env = dict(os.environ)
    env["PORT"] = str(PORT)
    env.setdefault("DK_FIXTURE", "none")
    env.setdefault("DK_ALLOW_MEMORY_STORE", "1")
    env["PATH"] = os.path.dirname(node_bin()) + os.pathsep + env.get("PATH", "")
    proc = subprocess.Popen([node_bin(), str(ROOT / "tools" / "dev_server.js")], env=env,
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(120):
        try:
            urllib.request.urlopen(BASE, timeout=1)
            return proc
        except Exception:
            time.sleep(0.2)
    proc.terminate()
    raise SystemExit("dev server did not start")


ALL = json.loads((FIX / "all.json").read_text())
DETAILS = {}
for f in FIX.glob("detail_*.json"):
    DETAILS[f.stem.replace("detail_", "")] = json.loads(f.read_text())

EXT = {}
for pl in ALL["players"]:
    rows = list(pl.get("matches") or [])
    base = list(rows)
    for suf in ("_B", "_C"):
        for m in base:
            c = dict(m)
            c["matchId"] = m["matchId"] + suf
            rows.append(c)
    pl["matches"] = rows
    EXT[pl["key"]] = rows


def base_id(mid):
    return mid[:-2] if mid.endswith(("_B", "_C")) else mid


def solo_body(url):
    from urllib.parse import urlparse, parse_qs
    q = parse_qs(urlparse(url).query)
    if "detail" in q:
        mid = q["detail"][0]
        d = DETAILS.get(base_id(mid))
        return d or {"ok": False, "error": "no fixture", "status": "no_key"}
    if "replays" in q:
        return {"ok": True, "replays": ALL.get("replays") or {}}
    if "player" in q:
        key = q["player"][0]
        start = int((q.get("start") or ["0"])[0])
        count = int((q.get("count") or ["10"])[0])
        rows = EXT.get(key) or []
        part = rows[start:start + count]
        rep = {}
        for m in part:
            b = base_id(m["matchId"])
            r = (ALL.get("replays") or {}).get(b)
            if r:
                x = dict(r)
                x["matchId"] = m["matchId"]
                rep[m["matchId"]] = x
        return {"ok": True, "source": "riot", "player": key, "start": start, "count": count,
                "acct": {"riotId": ""}, "matches": part, "replays": rep,
                "hasMore": start + count < len(rows), "accounts": []}
    return dict(ALL)


async def dismiss(page):
    for _ in range(5):
        hit = False
        for sel in ["#supPopClose", "#votePopClose", "#upPopClose"]:
            try:
                if await page.is_visible(sel):
                    await page.click(sel, timeout=2000)
                    await page.wait_for_timeout(300)
                    hit = True
            except Exception:
                pass
        if not hit:
            break


METRICS = """() => {
  const q = (s) => document.querySelector(s);
  const b = (s) => { const e = q(s); if (!e) return null; const r = e.getBoundingClientRect();
    return {x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height)}; };
  const list = q('#soloList');
  const stage = q('.si-stage');
  const items = document.querySelectorAll('#soloList .si-item');
  const last = items.length ? items[items.length - 1].getBoundingClientRect() : null;
  const inline = q('.solo-inline');
  const cs = list ? getComputedStyle(list) : null;
  const bars = [...document.querySelectorAll('.cal-bar')];
  return {
    docH: document.documentElement.scrollHeight,
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    panelW: (() => { const e = document.querySelector('.panel:not([hidden])'); return e ? Math.round(e.getBoundingClientRect().width) : null; })(),
    cols: inline ? getComputedStyle(inline).gridTemplateColumns : null,
    list: b('#soloList'),
    listMaxH: cs ? cs.maxHeight : null,
    listOverflowY: cs ? cs.overflowY : null,
    listScroll: list ? {scrollH: list.scrollHeight, clientH: list.clientHeight} : null,
    itemCount: items.length,
    firstItem: b('.si-item'),
    lastItem: last ? {y: Math.round(last.y), h: Math.round(last.height)} : null,
    stage: b('.si-stage'),
    stageMaxH: stage ? getComputedStyle(stage).maxHeight : null,
    siPanel: b('#soloDetail .si-panel'),
    siPanelScroll: (() => { const e = q('#soloDetail .si-panel'); return e ? {scrollH: e.scrollHeight, clientH: e.clientHeight} : null; })(),
    prowCount: document.querySelectorAll('#soloDetail .si-prow').length,
    pager: b('.si-pager'),
    itemsOverflowX: [...items].filter((e) => e.scrollWidth > e.clientWidth + 1).length,
    /* --- 캘린더 --- */
    calWeeks: document.querySelectorAll('.cal-week').length,
    calWeekRowH: (() => { const e = q('.cal-week'); return e ? Math.round(e.getBoundingClientRect().height) : null; })(),
    calBarCount: bars.length,
    calMoreCount: document.querySelectorAll('.cal-more').length,
    calBarTexts: bars.slice(0, 40).map((e) => e.textContent.trim()),
    calBarsClipped: bars.filter((e) => e.scrollHeight > e.clientHeight + 1).length,
    calBarH: (() => { const e = q('.cal-bar'); return e ? {h: Math.round(e.getBoundingClientRect().height), lh: getComputedStyle(e).lineHeight, fs: getComputedStyle(e).fontSize} : null; })(),
    calGridH: (() => { const e = q('.cal-grid'); return e ? Math.round(e.getBoundingClientRect().height) : null; })(),
    calCard: b('.cal-card'),
    tab: (document.querySelector('.tab.is-active span') || {}).textContent || ''
  };
}"""


async def run(ctx, tag, w, h):
    page = await ctx.new_page()
    errs = []
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append(str(e)))

    async def route_solo(route):
        await route.fulfill(status=200, content_type="application/json",
                            body=json.dumps(solo_body(route.request.url), ensure_ascii=False))
    await page.route("**/api/solo*", route_solo)

    await page.goto(BASE, wait_until="domcontentloaded")
    await page.wait_for_timeout(2200)
    await dismiss(page)

    res = {}
    # 캘린더
    await page.click('.tabs [data-tab="official"]')
    await page.wait_for_timeout(1400)
    try:
        await page.click('[data-official-view="calendar"]')
        await page.wait_for_timeout(1600)
    except Exception:
        pass
    res["calendar"] = await page.evaluate(METRICS)
    await page.screenshot(path=str(OUT / f"{tag}_00_calendar.png"), full_page=True)

    # 전적·기록
    await page.click('.tabs [data-tab="solo"]')
    await page.wait_for_timeout(3000)
    res["records"] = await page.evaluate(METRICS)
    await page.screenshot(path=str(OUT / f"{tag}_01_records.png"))
    await page.screenshot(path=str(OUT / f"{tag}_02_records_full.png"), full_page=True)

    # 오른쪽 무대가 스크롤을 따라오는지(sticky)
    await page.evaluate("() => window.scrollBy(0, 700)")
    await page.wait_for_timeout(600)
    res["scrolled"] = await page.evaluate(METRICS)
    await page.screenshot(path=str(OUT / f"{tag}_03_scrolled.png"))
    await page.evaluate("() => window.scrollTo(0, 0)")
    await page.wait_for_timeout(400)

    res["consoleErrors"] = errs[:]
    await page.close()
    return res


async def main():
    proc = start_server()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            out = {}
            for tag, w, h in [("pc1440", 1440, 900), ("pc1280", 1280, 800),
                              ("pc1366", 1366, 768), ("pc1024", 1024, 768)]:
                ctx = await b.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, locale="ko-KR")
                await ctx.add_init_script("""
                  try {
                    localStorage.setItem('dk.signal.lang', 'ko');
                    localStorage.setItem('dk.signal.base', 'black');
                    var d = new Date().toISOString().slice(0,10);
                    localStorage.setItem('dk.signal.supPop.hide', d);
                    localStorage.setItem('dk.signal.votePop', 'off:' + d);
                  } catch (e) {}
                """)
                out[tag] = await run(ctx, tag, w, h)
                await ctx.close()
            await b.close()
        print(json.dumps(out, ensure_ascii=False, indent=1))
    finally:
        proc.terminate()


asyncio.run(main())
