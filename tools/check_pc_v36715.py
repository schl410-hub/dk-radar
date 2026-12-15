"""v3.67.15 로컬 검증 — PC 1440x900 6탭 + 전적 풀영상 플레이어 + 모바일 390x844 회귀 확인.

  LD_LIBRARY_PATH=/workspace/.cache/chromedeps/usr/lib/x86_64-linux-gnu python3 tools/_local_v36715.py

- tools/dev_server.js 를 8765 에 띄우고(이미 떠 있으면 그대로 사용),
  /api/solo* 만 실측 스냅샷(work/_fix)으로 갈아 끼웁니다(로컬엔 RIOT 키가 없음).
- 스크린샷: downloads/dk-signal/v36715/local/
"""
import asyncio
import json
import os
import pathlib
import shutil
import subprocess
import sys
import time
import urllib.request

from playwright.async_api import async_playwright

PORT = 8766
BASE = f"http://127.0.0.1:{PORT}/index.html"
ROOT = pathlib.Path(__file__).resolve().parent.parent
FIX = pathlib.Path("/workspace/work/_fix")
OUT = pathlib.Path("/workspace/downloads/dk-signal/v36715/local")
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

# 페이지 넘김(10판씩 · 3페이지)까지 보려고 실측 10판을 두 번 더 이어 붙입니다(레이아웃 검증용).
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
    body = dict(ALL)
    body["players"] = ALL["players"]
    return body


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


async def metrics(page):
    return await page.evaluate("""() => {
      const q = (s) => document.querySelector(s);
      const b = (s) => { const e = q(s); if (!e) return null; const r = e.getBoundingClientRect();
        return {x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height)}; };
      return {
        docH: document.documentElement.scrollHeight,
        overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        panelW: (() => { const e = document.querySelector('.panel:not([hidden])'); return e ? Math.round(e.getBoundingClientRect().width) : null; })(),
        calWeek: b('.cal-week'), calMore: b('.cal-more'), calCard: b('.cal-card'),
        soloList: b('#soloList'), soloDetail: b('#soloDetail'), siPanel: b('#soloDetail .si-panel'),
        siVid: b('#siVid'), siVidFrame: b('#siVidFrame'), siVidSum: b('.si-vid-sum'),
        firstItem: b('.si-item'), itemCount: document.querySelectorAll('.si-item').length,
        siRows: document.querySelectorAll('#soloDetail .si-prow').length,
        emptyPanel: !!q('#soloDetail .si-panel-empty'),
        station: b('#videoPaneLive .station-list'), stRow: b('#videoPaneLive .st-row'),
        gmWrap: b('.gm-wrap'), gmCard1: b('.gm-main'),
        fcPills: b('.fc-pills'), fcEx: b('#fcEx'),
        hmColA: b('.hm-col[data-col="a"]'), hmColB: b('.hm-col[data-col="b"]'), hmColC: b('.hm-col[data-col="c"]'),
        tab: (document.querySelector('.tab.is-active span') || {}).textContent || ''
      };
    }""")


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
    await page.wait_for_timeout(2500)
    await dismiss(page)
    res = {"consoleErrors": errs[:]}

    async def shot(name):
        await page.screenshot(path=str(OUT / f"{tag}_{name}.png"))

    # 1) 홈
    await shot("01_home")
    res["home"] = await metrics(page)

    # 2) 캘린더
    await page.click('.tabs [data-tab="official"]')
    await page.wait_for_timeout(900)
    try:
        await page.click('[data-official-view="calendar"]')
        await page.wait_for_timeout(1200)
    except Exception:
        pass
    await shot("02_calendar")
    res["calendar"] = await metrics(page)

    # 3) 팬 응원 (자유게시판)
    await page.click('.tabs [data-tab="cheer"]')
    await page.wait_for_timeout(1500)
    await shot("03_cheer")
    res["cheer"] = await metrics(page)

    # 4) 영상 (생중계)
    await page.click('.tabs [data-tab="video"]')
    await page.wait_for_timeout(1800)
    await page.screenshot(path=str(OUT / f"{tag}_04_video.png"))
    res["video"] = await metrics(page)

    # 5) 전적·기록
    await page.click('.tabs [data-tab="solo"]')
    await page.wait_for_timeout(2800)
    await shot("05_records")
    res["records"] = await metrics(page)

    # 5-1) 페이지 넘김 — 그 페이지 1번째 판이 자동 선택되는지
    pg = await page.query_selector('[data-si-page="2"]')
    if pg and await pg.is_visible():
        await pg.click()
        await page.wait_for_timeout(1600)
        res["records_page2"] = await metrics(page)
        await shot("05b_records_page2")
        pg1 = await page.query_selector('[data-si-page="1"]')
        if pg1 and await pg1.is_visible():
            await pg1.click()
            await page.wait_for_timeout(1400)

    # 5-2) 솔랭 풀영상 보기
    bar = await page.query_selector('#soloList .si-replay-bar')
    res["hasReplayBar"] = bool(bar)
    if bar and tag != "pc":
        # 모바일: 예전처럼 인앱 바텀시트가 열려야 합니다(동작 변화 없음 확인)
        await bar.click()
        await page.wait_for_timeout(1200)
        res["mobile_sheet"] = await page.evaluate("() => { const s = document.querySelector('#rpSheet'); return s ? !s.hidden && s.classList.contains('on') : null; }")
        await shot("06_mobile_sheet")
        await page.click("#rpSheetClose")
        await page.wait_for_timeout(500)
    if bar and tag == "pc":
        await bar.click()
        await page.wait_for_timeout(2500)
        res["video_open"] = await metrics(page)
        res["video_bar_label"] = await page.evaluate("""() => {
          const b = document.querySelector('#soloList .si-replay-bar');
          return b ? {text: b.textContent.trim(), on: b.classList.contains('is-on')} : null;
        }""")
        await shot("06_video_compact")

        # ▶ 재생 → 가로 꽉 (유튜브 iframe 이 뜨면 실제 재생 버튼을 누릅니다)
        played = False
        for fr in page.frames:
            if "youtube.com" in (fr.url or ""):
                try:
                    btn = await fr.query_selector(".ytp-large-play-button, button.ytp-play-button")
                    if btn:
                        await btn.click()
                        played = True
                        break
                except Exception:
                    pass
        await page.wait_for_timeout(3500)
        res["played"] = played
        res["video_playing"] = await metrics(page)
        await shot("07_video_playing")

        # 크게/작게 토글
        tb = await page.query_selector('[data-vid-size]')
        if tb:
            await tb.click()
            await page.wait_for_timeout(600)
            res["video_toggle"] = await metrics(page)
            res["video_toggle_label"] = await tb.text_content()
        await shot("08_video_toggle")

        # 접기
        xb = await page.query_selector('[data-vid-close]')
        if xb:
            await xb.click()
            await page.wait_for_timeout(900)
            res["video_closed"] = await metrics(page)
        await shot("09_video_closed")

    # 6) 게임
    await page.click('.tabs [data-tab="game"]')
    await page.wait_for_timeout(1500)
    await shot("10_game")
    res["game"] = await metrics(page)

    res["consoleErrors"] = errs[:]
    await page.close()
    return res


async def main():
    proc = start_server()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            out = {}
            for tag, w, h in [("pc", 1440, 900), ("mobile", 390, 844)]:
                ctx = await b.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, locale="ko-KR")
                await ctx.add_init_script("""
                  try {
                    localStorage.setItem('dk.signal.lang', 'ko');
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
