#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.67.9 라이브 검증 — 영상 › 리플레이 안내 문구 2종(10개국어 교차검증 반영) 모바일·PC 확인

  LD_LIBRARY_PATH=/workspace/.pwlibs/root/usr/lib/x86_64-linux-gnu \\
  PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers python3 tools/check_v3679_live.py

검사
 ① /api/config version = 3.67.9, sw.js CACHE = dk-signal-v140
 ② 모바일 390 · 한국어: 리플레이 탭 상단 안내가 새 문구, 카드 N장
 ③ 카나비 필터 → 빈 안내(새 문구)가 뜬다
 ④ 영어(en) 모바일에서도 새 문구
 ⑤ PC 1440 · 한국어: 새 문구, 가로 넘침 없음
결과: downloads/dk-signal/v3679/live-*.png · live-check.json
"""
import asyncio
import json
import pathlib
import re
import sys
import urllib.request

from playwright.async_api import async_playwright

BASE = "https://dk-signal.vercel.app"
OUT = pathlib.Path("/workspace/downloads/dk-signal/v3679")

SUB = {
 "ko": "12월 9일(26.24) 패치 이후 5인 솔로랭크부터 순차로 올라오고 있어요. 누르면 앱 안에서 바로 재생되고, 새 경기가 열리면 자동으로 추가돼요.",
 "en": "Replays of all five players' solo queue games since the Dec 9 patch (26.24) are being added in order. Tap one to watch it right here in the app; new games are added automatically.",
}
EMPTY = {
 "ko": "12월 9일(26.24) 패치 이후 경기부터 올라와요. 선수가 새로 솔랭을 돌리면 여기에 바로 추가됩니다.",
 "en": "Only games played after the Dec 9 patch (26.24) are uploaded. As soon as a player plays a new solo queue game, it is added here.",
}

passed = 0
failed = []


def check(name, ok, detail=""):
    global passed
    if ok:
        passed += 1
        print("PASS " + name + ((" :: " + str(detail)[:200]) if detail else ""))
    else:
        failed.append(name)
        print("FAIL " + name + ((" :: " + str(detail)[:300]) if detail else ""))


def http(path, tries=3):
    for _ in range(tries):
        try:
            with urllib.request.urlopen(BASE + path + ("?v=%d" % __import__("time").time()), timeout=20) as r:
                return r.read().decode("utf-8", "replace")
        except Exception:
            continue
    return ""


SEED = """
(o) => {
  try {
    const d = new Date();
    const today = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
    localStorage.setItem('dk.signal.votePop.hide', today);
    localStorage.setItem('dk.signal.update.hideUntil', '0');
    localStorage.setItem('dk.signal.update.seen', '3.67.9');
    localStorage.setItem('dk.signal.entryPop.closed', '1');
    localStorage.setItem('dk.signal.lang', o.lang);
    localStorage.setItem('dk.signal.videoView', 'replay');
  } catch (e) {}
}
"""

DISMISS = """
() => {
  ['supPop','votePop','upPop','entryPop'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) { el.hidden = true; el.classList.remove('is-open'); }
  });
  document.querySelectorAll('.lg-modal.is-open').forEach(function (el) { el.hidden = true; el.classList.remove('is-open'); });
}
"""

MEASURE = """
() => {
  const sub = document.querySelector('[data-i18n="video.replaySub"]');
  const empty = document.getElementById('rpEmpty');
  const grid = document.getElementById('rpGrid');
  const pane = document.getElementById('videoPaneReplay');
  let lines = 0;
  if (sub) { const r = document.createRange(); r.selectNodeContents(sub); lines = r.getClientRects().length; }
  return {
    subText: sub ? sub.innerText.replace(/\\s+/g, ' ').trim() : '',
    lines: lines,
    subVisible: !!sub && sub.getBoundingClientRect().height > 0,
    cards: grid ? grid.querySelectorAll('.rp-item').length : -1,
    emptyHidden: !!empty && empty.hidden,
    emptyText: empty ? empty.innerText.replace(/\\s+/g, ' ').trim() : '',
    emptyVisible: !!empty && empty.getBoundingClientRect().height > 0,
    paneShown: !!pane && !pane.hidden,
    docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
  };
}
"""


async def open_replay(b, lang, viewport, dsf):
    ctx = await b.new_context(viewport=viewport, device_scale_factor=dsf,
                              locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="dark")
    page = await ctx.new_page()
    await page.goto(BASE + "/", wait_until="load")
    await page.evaluate(SEED, {"lang": lang})
    await page.reload(wait_until="load")
    await page.wait_for_timeout(1500)
    for _ in range(4):
        await page.evaluate(DISMISS)
        await page.wait_for_timeout(200)
    await page.click('.tab[data-tab="video"]', force=True)
    await page.wait_for_timeout(1200)
    for _ in range(4):
        await page.evaluate(DISMISS)
        await page.wait_for_timeout(200)
    try:
        await page.wait_for_function("() => document.querySelectorAll('#rpGrid .rp-item').length > 0", timeout=20000)
    except Exception:
        pass
    return ctx, page


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    report = {}

    cfg = http("/api/config")
    sw = http("/sw.js")
    ver = ""
    try:
        ver = json.loads(cfg).get("version", "")
    except Exception:
        m = re.search(r'"version"\s*:\s*"([^"]+)"', cfg)
        ver = m.group(1) if m else ""
    cache = ""
    m = re.search(r"const CACHE = '([^']+)'", sw)
    cache = m.group(1) if m else ""
    report["version"] = ver
    report["sw_cache"] = cache
    check("① 라이브 version = 3.67.9", ver == "3.67.9", ver)
    check("① sw 캐시 = dk-signal-v140", cache == "dk-signal-v140", cache)

    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--disable-dev-shm-usage", "--disable-gpu"])

        # ② 모바일 한국어
        ctx, page = await open_replay(b, "ko", {"width": 390, "height": 844}, 2)
        m = await page.evaluate(MEASURE)
        report["mobile_ko"] = m
        check("② 모바일 ko 상단 안내 = 새 문구", m["subText"] == SUB["ko"], m["subText"][:90])
        check("② 모바일 ko 상단 안내 보임", m["subVisible"] and 0 < m["lines"] <= 5, {"visible": m["subVisible"], "lines": m["lines"]})
        check("② 모바일 ko 리플레이 카드 ≥ 1", m["cards"] >= 1, m["cards"])
        check("② 모바일 ko 가로 넘침 없음", m["docOverflow"] <= 0, m["docOverflow"])
        await page.screenshot(path=str(OUT / "live-replay-mobile-ko.png"))

        # ③ 카나비 필터 → 빈 안내
        await page.click('.rp-chip[data-rp-p="kanavi"]', force=True)
        await page.wait_for_timeout(700)
        m = await page.evaluate(MEASURE)
        report["mobile_ko_kanavi"] = m
        check("③ 카나비: 카드 0장", m["cards"] == 0, m["cards"])
        check("③ 카나비: 빈 안내 = 새 문구", m["emptyText"] == EMPTY["ko"], m["emptyText"])
        check("③ 카나비: 빈 안내 보임", m["emptyVisible"] and not m["emptyHidden"], m["emptyHidden"])
        await page.screenshot(path=str(OUT / "live-replay-empty-kanavi-ko.png"))
        await ctx.close()

        # ④ 영어 모바일
        ctx, page = await open_replay(b, "en", {"width": 390, "height": 844}, 2)
        m = await page.evaluate(MEASURE)
        report["mobile_en"] = m
        check("④ 모바일 en 상단 안내 = 새 문구", m["subText"] == SUB["en"], m["subText"][:90])
        await page.screenshot(path=str(OUT / "live-replay-mobile-en.png"))
        await page.click('.rp-chip[data-rp-p="kanavi"]', force=True)
        await page.wait_for_timeout(700)
        m = await page.evaluate(MEASURE)
        check("④ 모바일 en 카나비 빈 안내 = 새 문구", m["emptyText"] == EMPTY["en"], m["emptyText"])
        await page.screenshot(path=str(OUT / "live-replay-empty-kanavi-en.png"))
        await ctx.close()

        # ⑤ PC 한국어
        ctx, page = await open_replay(b, "ko", {"width": 1440, "height": 900}, 1)
        m = await page.evaluate(MEASURE)
        report["pc_ko"] = m
        check("⑤ PC ko 상단 안내 = 새 문구", m["subText"] == SUB["ko"], m["subText"][:90])
        check("⑤ PC ko 카드 ≥ 1 · 넘침 없음", m["cards"] >= 1 and m["docOverflow"] <= 0,
              {"cards": m["cards"], "over": m["docOverflow"]})
        await page.screenshot(path=str(OUT / "live-replay-pc-ko.png"))
        await ctx.close()

        await b.close()

    (OUT / "live-check.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    print("\n== v3.67.9 live check == %d passed, %d failed" % (passed, len(failed)))
    if failed:
        print("failed: " + " | ".join(failed))
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
