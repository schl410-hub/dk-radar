#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.67.6 라이브 검증 — https://dk-signal.vercel.app 경기로그의 실제 리플레이 카드에
시안 C-2 민트 바가 잘림 없이 뜨는지 390×844 로 확인하고 스크린샷을 남깁니다.

  LD_LIBRARY_PATH=/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu \
  PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers python3 tools/shoot_v3676_live.py

결과: downloads/dk-signal/v3676/live-replay-c2.png (+ 카드 확대 · 화이트 · en)
      downloads/dk-signal/v3676/report-live.json
"""
import asyncio
import json
import pathlib
import re
import sys

from playwright.async_api import async_playwright

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from check_replay_bar_v3676 import DISMISS, MEASURE  # noqa: E402

LIVE = "https://dk-signal.vercel.app"
OUT = pathlib.Path("/workspace/downloads/dk-signal/v3676")
OUT_ALIAS = pathlib.Path("/workspace/downloads/dk-signal/v3675")
LANGS = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]
HANGUL = re.compile(r"[\uac00-\ud7a3]")


async def open_live(page, lang="ko", base="black"):
    if page.url.startswith("about:"):
        await page.goto(LIVE + "/", wait_until="domcontentloaded")
    await page.evaluate(
        "([l, b]) => { try { localStorage.setItem('dk.signal.lang', l); localStorage.setItem('dk.signal.base', b); } catch (e) {} }",
        [lang, base])
    await page.goto(LIVE + "/?tab=solo", wait_until="load")
    await page.wait_for_selector("#soloList .si-item", timeout=30000)
    try:
        await page.wait_for_selector("#soloList .si-replay-bar", timeout=30000)
    except Exception:
        pass
    await page.wait_for_timeout(800)
    for _ in range(4):
        await page.evaluate(DISMISS)
        await page.wait_for_timeout(250)


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    report = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--disable-dev-shm-usage", "--disable-gpu"])
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="dark")
        page = await ctx.new_page()
        await open_live(page, "ko", "black")
        m = await page.evaluate(MEASURE)
        ver = await page.evaluate("async () => { const r = await fetch('/api/config?live=1&_=' + Date.now(), {cache: 'no-store'}); const d = await r.json(); return d.version || ''; }")
        report["version"] = ver
        report["ko_dark_390"] = m
        # 판 목록이 잘 보이게 첫 리플레이 카드로 스크롤
        await page.evaluate("() => { const el = document.querySelector('#soloList .si-replay-bar'); if (el) el.scrollIntoView({block: 'center'}); }")
        await page.wait_for_timeout(400)
        await page.screenshot(path=str(OUT / "live-replay-c2.png"))
        card = await page.query_selector("#soloList .si-item.has-replay")
        if card:
            await card.screenshot(path=str(OUT / "live-replay-c2-card.png"))
        print("live bars:", m["bars"], "tags:", m["tags"], "version:", ver)
        print("first row:", json.loads(json.dumps(m["rows"][:1], ensure_ascii=False)))

        # 바 클릭 → 인앱 리플레이 시트
        await page.evaluate(DISMISS)
        try:
            await page.click("#soloList .si-item:not(.is-open) .si-replay-bar", timeout=8000)
        except Exception:
            await page.click("#soloList .si-replay-bar", timeout=8000)
        await page.wait_for_timeout(1200)
        sheet = await page.evaluate("() => { const s = document.getElementById('rpSheet'); return { open: !!s && !s.hidden, title: (document.getElementById('rpSheetTitle')||{}).innerText || '', meta: (document.getElementById('rpSheetMeta')||{}).innerText || '' }; }")
        report["sheet"] = sheet
        await page.screenshot(path=str(OUT / "live-replay-c2-sheet.png"))
        print("sheet:", sheet)

        # 화이트 테마
        await open_live(page, "ko", "white")
        w = await page.evaluate(MEASURE)
        report["ko_white_390"] = w
        await page.evaluate("() => { const el = document.querySelector('#soloList .si-replay-bar'); if (el) el.scrollIntoView({block: 'center'}); }")
        await page.wait_for_timeout(400)
        await page.screenshot(path=str(OUT / "live-replay-c2-white.png"))

        # 10개국어 문구
        report["langs"] = {}
        for lang in LANGS:
            await open_live(page, lang, "black")
            mm = await page.evaluate(MEASURE)
            r0 = mm["rows"][0] if mm["rows"] else {}
            report["langs"][lang] = {"txt": r0.get("txt", ""), "over": r0.get("txtOverflow"),
                                     "barOver": r0.get("barOverflow"), "bars": mm["bars"]}
        await open_live(page, "en", "black")
        await page.evaluate("() => { const el = document.querySelector('#soloList .si-replay-bar'); if (el) el.scrollIntoView({block: 'center'}); }")
        await page.wait_for_timeout(400)
        await page.screenshot(path=str(OUT / "live-replay-c2-en.png"))
        await ctx.close()
        await b.close()

    # 요약 판정
    ko = report["ko_dark_390"]
    r0 = ko["rows"][0] if ko["rows"] else {}
    checks = {
        "버전 3.67.6": report.get("version") == "3.67.6",
        "실제 리플레이 카드에 민트 바": ko["bars"] >= 1,
        "작은 태그 사라짐": ko["tags"] == 0,
        "카드 폭 안·넘침 없음": bool(r0.get("insideX")) and r0.get("barOverflow", 1) <= 0 and r0.get("txtOverflow", 1) <= 0,
        "경기 시간 표시": bool(re.match(r"^\d{2}:\d{2}$", r0.get("dur", ""))),
        "클릭 → 인앱 시트": bool(report.get("sheet", {}).get("open")),
        "10개국어 번역·넘침 없음": all(
            (v["txt"] and v["over"] is not None and v["over"] <= 0 and v["barOver"] is not None and v["barOver"] <= 0
             and (lang == "ko" or not HANGUL.search(v["txt"])))
            for lang, v in report["langs"].items()),
    }
    report["checks"] = checks
    (OUT / "report-live.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    OUT_ALIAS.mkdir(parents=True, exist_ok=True)
    for name in ("live-replay-c2.png", "live-replay-c2-card.png", "live-replay-c2-sheet.png",
                 "live-replay-c2-white.png", "live-replay-c2-en.png", "report-live.json"):
        src = OUT / name
        if src.exists():
            (OUT_ALIAS / name).write_bytes(src.read_bytes())
    for k, v in checks.items():
        print(("PASS " if v else "FAIL ") + k)
    print("langs:", {k: v["txt"] for k, v in report["langs"].items()})
    if not all(checks.values()):
        sys.exit(1)


asyncio.run(main())
