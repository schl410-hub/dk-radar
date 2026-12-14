#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.67.6 리플레이 바 시안 확인용 스크린샷(로컬 dev_server · 390×844)"""
import asyncio
import os
import pathlib
import subprocess
import sys
import time
import urllib.request

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from check_replay_bar_v3676 import (BASE, NODE, OUT, PORT, ROOT, inject_replays, open_solo)
from playwright.async_api import async_playwright


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    env = dict(os.environ)
    env.update({"PORT": str(PORT), "DK_FIXTURE": "none", "DK_ALLOW_MEMORY_STORE": "1"})
    srv = subprocess.Popen([NODE, "tools/dev_server.js"], cwd=str(ROOT), env=env,
                           stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    try:
        for _ in range(80):
            try:
                urllib.request.urlopen(BASE + "/api/config", timeout=2).read()
                break
            except Exception:
                time.sleep(0.25)
        async with async_playwright() as p:
            b = await p.chromium.launch(args=["--disable-dev-shm-usage", "--disable-gpu"])
            shots = [("ko", "black", "shot-ko-dark.png"), ("ko", "white", "shot-ko-white.png"),
                     ("en", "black", "shot-en-dark.png"), ("es", "black", "shot-es-dark.png"),
                     ("ja", "black", "shot-ja-dark.png"), ("th", "black", "shot-th-dark.png")]
            for lang, base, name in shots:
                ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                          locale="ko-KR", timezone_id="Asia/Seoul",
                                          color_scheme="light" if base == "white" else "dark")
                await ctx.route("**/api/solo*", inject_replays)
                page = await ctx.new_page()
                await open_solo(page, lang, base)
                # 판 목록이 잘 보이도록 리플레이 카드가 있는 위치로 스크롤
                await page.evaluate("() => { const el = document.querySelector('#soloList .si-replay-bar'); if (el) el.scrollIntoView({block: 'center'}); }")
                await page.wait_for_timeout(400)
                await page.screenshot(path=str(OUT / name))
                # 바 하나만 확대
                el = await page.query_selector("#soloList .si-item.has-replay")
                if el:
                    await el.screenshot(path=str(OUT / name.replace("shot-", "bar-").replace(".png", "-card.png")))
                print("saved", name)
                await ctx.close()
            await b.close()
    finally:
        srv.terminate()


asyncio.run(main())
