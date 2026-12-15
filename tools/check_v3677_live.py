#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.67.7 라이브 검증 — ① 저장된 '영상 › 리플레이'로 새로 열면 실제 리플레이 카드가 뜬다
                        ② 업데이트 팝업의 금손 팬 줄이 X DM @schl0203 링크다

  LD_LIBRARY_PATH=/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu \
  PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers python3 tools/check_v3677_live.py

결과: downloads/dk-signal/v3677/live-*.png · live-check.json
"""
import asyncio
import json
import os
import pathlib
import sys

from playwright.async_api import async_playwright

BASE = "https://dk-signal.vercel.app"
OUT = pathlib.Path("/workspace/downloads/dk-signal/v3677")
WANT_MIN = 1

passed = 0
failed = []


def check(name, ok, detail=""):
    global passed
    if ok:
        passed += 1
        print("PASS " + name + ((" :: " + str(detail)[:200]) if detail else ""))
    else:
        failed.append(name)
        print("FAIL " + name + ((" :: " + str(detail)[:400]) if detail else ""))


SEED = """
(opts) => {
  try {
    const d = new Date();
    const today = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
    localStorage.setItem('dk.signal.votePop.hide', today);
    localStorage.setItem('dk.signal.update.hideUntil', '0');
    localStorage.setItem('dk.signal.lang', 'ko');
    if (opts && opts.view) localStorage.setItem('dk.signal.videoView', opts.view);
    if (opts && opts.showPop) { localStorage.removeItem('dk.signal.update.seen'); localStorage.setItem('dk.signal.entryPop.closed', ''); }
    else { localStorage.setItem('dk.signal.update.seen', '3.67.7'); localStorage.setItem('dk.signal.entryPop.closed', '1'); }
  } catch (e) {}
}
"""

MEASURE = """
() => {
  const grid = document.getElementById('rpGrid');
  const pane = document.getElementById('videoPaneReplay');
  const empty = document.getElementById('rpEmpty');
  const cnt = document.getElementById('rpCount');
  return {
    cards: grid ? grid.querySelectorAll('.rp-item').length : -1,
    paneShown: !!pane && !pane.hidden,
    emptyHidden: !!empty && empty.hidden,
    count: cnt ? cnt.innerText.trim() : '',
    firstCard: grid && grid.querySelector('.rp-item') ? grid.querySelector('.rp-item').innerText.replace(/\\n/g, ' | ').slice(0, 80) : ''
  };
}
"""

FAN = """
() => {
  const pop = document.getElementById('upPop');
  const fan = pop && pop.querySelector('.up-fan');
  return {
    popOpen: !!pop && !pop.hidden,
    tag: fan ? fan.tagName : '',
    href: fan ? fan.getAttribute('href') : '',
    target: fan ? fan.getAttribute('target') : '',
    rel: fan ? fan.getAttribute('rel') : '',
    text: fan ? fan.innerText.replace(/\\n/g, ' ') : '',
    underline: fan ? getComputedStyle(fan).textDecorationLine : '',
    color: fan ? getComputedStyle(fan).color : '',
    inside: fan && pop ? (function () {
      const a = fan.getBoundingClientRect(), s = pop.querySelector('.up-sheet').getBoundingClientRect();
      return a.right <= s.right + 0.5 && a.bottom <= s.bottom + 0.5;
    })() : false
  };
}
"""


async def wait_up_pop(page):
    """진입 팝업(서포트 → 투표)을 걷어내며 #upPop 이 뜰 때까지 기다립니다. 안 뜨면 한 번 새로고침해 재시도."""
    for attempt in range(3):
        for _ in range(8):
            st = await page.evaluate("() => ({sup: !!(document.getElementById('supPop') && !document.getElementById('supPop').hidden),"
                                     " vote: !!(document.getElementById('votePop') && !document.getElementById('votePop').hidden),"
                                     " up: !!(document.getElementById('upPop') && !document.getElementById('upPop').hidden)})")
            if st["up"]:
                return True
            if st["sup"]:
                try:
                    await page.click("#supPopHide", timeout=2000)
                except Exception:
                    pass
            elif st["vote"]:
                try:
                    await page.click("#votePopHide", timeout=2000)
                except Exception:
                    pass
            await page.wait_for_timeout(700)
        if attempt < 2:
            await page.evaluate(SEED_RESET)
            await page.reload(wait_until="load")
            await page.wait_for_timeout(2600)
    return False


SEED_RESET = """
() => {
  try {
    localStorage.removeItem('dk.signal.update.seen');
    localStorage.setItem('dk.signal.update.hideUntil', '0');
    localStorage.setItem('dk.signal.entryPop.closed', '');
    localStorage.setItem('dk.signal.votePop.hide', '');
  } catch (e) {}
}
"""


async def dismiss(page):
    for _ in range(4):
        for sel in ("#supPopHide", "#votePopHide", "#upPopClose"):
            try:
                if await page.evaluate("(s) => { const e = document.querySelector(s); return !!e && !!e.offsetParent; }", sel):
                    await page.click(sel, timeout=1500)
                    await page.wait_for_timeout(400)
            except Exception:
                pass
        await page.wait_for_timeout(250)


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    report = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--disable-dev-shm-usage", "--disable-gpu"])
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="dark")
        page = await ctx.new_page()

        # ---------- ① 저장된 화면 = replay 로 새로 열기 ----------
        await page.goto(BASE + "/", wait_until="load")
        await page.wait_for_timeout(1200)
        await page.evaluate(SEED, {"view": "replay", "showPop": False})
        await page.reload(wait_until="load")
        await page.wait_for_timeout(2500)
        await dismiss(page)
        try:
            await page.wait_for_function(
                "() => document.querySelectorAll('#rpGrid .rp-item').length >= %d" % WANT_MIN, timeout=25000)
        except Exception:
            pass
        m = await page.evaluate(MEASURE)
        report["live_replay"] = m
        check("① 라이브 · 새로 열었을 때 리플레이 카드가 뜬다", m["cards"] >= WANT_MIN, m)
        check("① 라이브 · 리플레이 칸이 보인다", m["paneShown"], m)
        check("① 라이브 · 개수 머리말", bool(m["count"]), m["count"])
        await page.screenshot(path=str(OUT / "live-video-replay.png"))

        # ---------- ② 업데이트 팝업의 금손 팬 줄 ----------
        await page.evaluate(SEED, {"view": "replay", "showPop": True})
        await page.reload(wait_until="load")
        await page.wait_for_timeout(2600)
        await wait_up_pop(page)
        await page.wait_for_timeout(600)
        f = await page.evaluate(FAN)
        report["live_fan"] = f
        check("② 라이브 · 업데이트 팝업이 떴다", f["popOpen"], f["popOpen"])
        check("② 라이브 · 금손 팬 줄이 <a> 새 탭 링크", f["tag"] == "A" and f["href"] == "https://x.com/schl0203"
              and f["target"] == "_blank" and "noopener" in (f["rel"] or ""), f)
        check("② 라이브 · 문구에 @schl0203 DM 안내", "@schl0203" in f["text"] and "DM" in f["text"], f["text"])
        check("② 라이브 · 밑줄 없는 박스 모양 유지", f["underline"] in ("none", ""), f["underline"])
        check("② 라이브 · 시트 안에 들어옴", f["inside"], f["inside"])
        await page.screenshot(path=str(OUT / "live-update-popup-ko.png"))

        # en 도 한 번
        await page.evaluate(SEED, {"view": "replay", "showPop": True})
        await page.evaluate("() => { try { localStorage.setItem('dk.signal.lang', 'en'); localStorage.removeItem('dk.signal.update.seen'); } catch (e) {} }")
        await page.reload(wait_until="load")
        await page.wait_for_timeout(2600)
        await wait_up_pop(page)
        f2 = await page.evaluate(FAN)
        report["live_fan_en"] = f2
        check("② 라이브(en) · 금손 팬 줄 링크·문구", f2["tag"] == "A" and f2["href"] == "https://x.com/schl0203"
              and "@schl0203" in f2["text"], f2)
        await page.screenshot(path=str(OUT / "live-update-popup-en.png"))

        await b.close()

    (OUT / "live-check.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    print("\n== v3.67.7 live check == %d passed, %d failed" % (passed, len(failed)))
    if failed:
        print("failed: " + " | ".join(failed))
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
