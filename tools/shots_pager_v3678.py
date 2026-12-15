#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.67.8 페이지 넘김 시안 확인용 로컬 캡처 (360 모바일 · 1280 PC · 라이트/다크)

  LD_LIBRARY_PATH=/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu \
  PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers python3 tools/shots_pager_v3678.py
"""
import asyncio, json, os, pathlib, re, subprocess, urllib.request
from playwright.async_api import async_playwright

ROOT = pathlib.Path("/workspace/work/dk-radar")
OUT = pathlib.Path("/workspace/downloads/dk-signal/v3678/local")
NODE = "/workspace/.cache/node/node-v20.18.0-linux-x64/bin/node"
PORT = 8801
BASE = "http://127.0.0.1:%d" % PORT
import sys
sys.path.insert(0, str(ROOT / "tools"))
from check_pager_v3678 import PAGES, DISMISS, settle  # noqa


async def route_solo(route):
    u = route.request.url
    m = re.search(r"start=(\d+)&count=(\d+)", u)
    start, count = (int(m.group(1)), int(m.group(2))) if m else (0, 5)
    await route.fulfill(status=200, content_type="application/json", body=json.dumps({
        "ok": True, "source": "riot", "player": "doran", "start": start, "count": count,
        "accounts": [], "matches": PAGES[start:start + count], "hasMore": start + count < len(PAGES)},
        ensure_ascii=False))


async def open_solo(page, base="black", lang="ko"):
    await page.goto(BASE + "/", wait_until="domcontentloaded")
    await page.evaluate("""([b, l]) => { try { localStorage.clear();
        localStorage.setItem('dk.signal.votePop.hide', new Date().toISOString().slice(0,10));
        localStorage.setItem('dk.signal.lang', l); localStorage.setItem('dk.signal.base', b); } catch (e) {} }""", [base, lang])
    await page.route("**/api/solo?player=*", route_solo)
    await page.goto(BASE + "/?tab=solo", wait_until="load")
    await page.wait_for_selector("#soloList .si-item", timeout=30000)
    await settle(page)


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    env = dict(os.environ)
    env["PATH"] = "/workspace/.cache/node/node-v20.18.0-linux-x64/bin:" + env.get("PATH", "")
    env.update({"DK_ALLOW_MEMORY_STORE": "1", "DK_FIXTURE": "next", "DK_SOLO_FIXTURE": "1", "PORT": str(PORT)})
    log = open("/tmp/devshots.log", "wb")
    srv = subprocess.Popen([NODE, "tools/dev_server.js"], cwd=str(ROOT), env=env, stdout=log, stderr=log)
    try:
        for _ in range(60):
            try:
                urllib.request.urlopen(BASE + "/api/config", timeout=2).read(); break
            except Exception:
                await asyncio.sleep(0.4)
        async with async_playwright() as pw:
            b = await pw.chromium.launch()
            for dpr, tag in ((2, ""),):
                ctx = await b.new_context(viewport={"width": 360, "height": 640}, device_scale_factor=dpr, is_mobile=True, has_touch=True)
                page = await ctx.new_page()
                await open_solo(page, "black")
                # 페이지 바 + 마지막 카드가 함께 보이게 스크롤
                await page.evaluate("() => document.querySelector('#soloPager').scrollIntoView({block:'center'})")
                await page.wait_for_timeout(600)
                await page.screenshot(path=str(OUT / ("m-dark-pager%s.png" % tag)))
                await page.locator("#soloPager").screenshot(path=str(OUT / ("m-dark-pager-only%s.png" % tag)))
                # 2페이지
                await page.click('#soloPager [data-si-page="next"]')
                await page.wait_for_timeout(1400)
                await page.screenshot(path=str(OUT / ("m-dark-p2%s.png" % tag)))
                await page.locator("#soloPager").screenshot(path=str(OUT / ("m-dark-p2-pager%s.png" % tag)))
                # 라이트
                await page.evaluate("() => { localStorage.setItem('dk.signal.base','white'); location.reload(); }")
                await page.wait_for_selector("#soloList .si-item", timeout=30000)
                await settle(page)
                await page.evaluate("() => document.querySelector('#soloPager').scrollIntoView({block:'center'})")
                await page.wait_for_timeout(700)
                await page.screenshot(path=str(OUT / ("m-light-pager%s.png" % tag)))
                await page.locator("#soloPager").screenshot(path=str(OUT / ("m-light-pager-only%s.png" % tag)))
                # 영어 + 스매쉬(보라) 테마
                await page.evaluate("() => { localStorage.setItem('dk.signal.base','black'); localStorage.setItem('dk.signal.player','smash'); localStorage.setItem('dk.signal.lang','en'); location.reload(); }")
                await page.wait_for_selector("#soloList .si-item", timeout=30000)
                await settle(page)
                await page.evaluate("() => document.querySelector('#soloPager').scrollIntoView({block:'center'})")
                await page.wait_for_timeout(600)
                await page.locator("#soloPager").screenshot(path=str(OUT / ("m-en-smash-pager%s.png" % tag)))
                await ctx.close()

                ctx = await b.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=1)
                page = await ctx.new_page()
                await open_solo(page, "black")
                await page.evaluate("() => document.querySelector('#soloPager').scrollIntoView({block:'center'})")
                await page.wait_for_timeout(600)
                await page.screenshot(path=str(OUT / "pc-dark-pager.png"))
                await page.locator("#soloPager").screenshot(path=str(OUT / "pc-dark-pager-only.png"))
                await page.evaluate("() => { localStorage.setItem('dk.signal.base','white'); location.reload(); }")
                await page.wait_for_selector("#soloList .si-item", timeout=30000)
                await settle(page)
                await page.evaluate("() => document.querySelector('#soloPager').scrollIntoView({block:'center'})")
                await page.wait_for_timeout(600)
                await page.locator("#soloPager").screenshot(path=str(OUT / "pc-light-pager-only.png"))
                await ctx.close()
            await b.close()
    finally:
        srv.terminate()

asyncio.run(main())
