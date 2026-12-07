"""v3.27.3 라이브 확인 — dk-signal.vercel.app 쇼메이커 방송 공지 본문 일정

    cd work/dk-radar
    LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu python3 tools/verify_v3273_live.py

확인하는 것
  1) 라이브 /api/config version 3.27.3 · sw.js 캐시 dk-signal-v45
  2) 라이브 /api/notices?refresh=1 — 쇼메이커 최신 공지(214273295) schedules 12-04 05:00 · 12-06 22:00,
     날짜 없는 공지(도란 구독 혜택·스매쉬 구독 이어주기)는 빈 배열
  3) 라이브 화면(390 모바일) — 12/3 쇼메이커 방송 배지 없음 · 12/4 · 12/6 배지 있음
  4) 라이브 12/4 상세 시트 — 쇼메이커 05:00 방송 · 토트넘 vs 풀럼 입중계
  5) 콘솔·페이지 에러 0
결과물
  /workspace/downloads/dk-signal/live-v3273-notice-cal.png
  /workspace/downloads/dk-signal/live-v3273-notice-detail.png
"""
import asyncio
import json
import os
import pathlib
import urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

from playwright.async_api import async_playwright

BASE = "https://dk-signal.vercel.app/index.html"
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)
CAL = OUT / "live-v3273-notice-cal.png"
DETAIL = OUT / "live-v3273-notice-detail.png"

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else " :: " + str(detail)[:600]))


def fetch(url):
    sep = "&" if "?" in url else "?"
    req = urllib.request.Request(url + sep + "cb=live3273", headers={"Cache-Control": "no-cache"})
    return urllib.request.urlopen(req, timeout=25).read().decode("utf-8")


async def close_entry_popups(page):
    """진입 팝업(서포트 2종 → 투표)을 실제 클릭으로 닫습니다."""
    for _ in range(8):
        clicked = 0
        for sel in ("#supPopDone", "#votePopDone"):
            try:
                btn = page.locator(sel)
                if await btn.count() and await btn.first.is_visible():
                    await btn.first.click()
                    clicked += 1
                    await page.wait_for_timeout(500)
            except Exception:
                pass
        if not clicked:
            break
        await page.wait_for_timeout(400)
    left = await page.evaluate("""() => ['supPop', 'votePop'].filter(id => {
        const el = document.getElementById(id); return el && !el.hidden; })""")
    return left


async def open_calendar(page):
    await page.click('[data-tab="official"]')
    await page.wait_for_timeout(700)
    await page.click('[data-official-view="calendar"]')
    await page.wait_for_timeout(900)


async def bars(page):
    return await page.evaluate("""() => Array.from(document.querySelectorAll('#calGrid .cal-bar.cat-cast'))
        .map(el => (el.textContent || '').replace(/\\s+/g, ' ').trim())""")


async def day_items(page, key):
    return await page.evaluate("""(key) => Array.from(document.querySelectorAll('#calMonthList .cal-row'))
        .filter(r => r.getAttribute('data-cal-day') === key)
        .map(r => (r.textContent || '').replace(/\\s+/g, ' ').trim())""", key)


async def sheet_open(page, key):
    await page.click(f'#calGrid [data-cal-day="{key}"]')
    await page.wait_for_timeout(800)
    return await page.evaluate("""() => {
      const h = document.getElementById('calSheet');
      return { open: !!h && !h.hidden,
               title: (document.getElementById('calSheetTitle') || {}).textContent || '',
               text: (h ? h.textContent : '').replace(/\\s+/g, ' ').trim() };
    }""")


async def close_sheet(page):
    try:
        if await page.locator("#calSheetClose").count():
            await page.click("#calSheetClose")
            await page.wait_for_timeout(350)
    except Exception:
        pass


async def main():
    cfg = json.loads(fetch("https://dk-signal.vercel.app/api/config"))
    check("라이브 /api/config version 3.27.3", cfg.get("version") == "3.27.3", cfg.get("version"))
    check("라이브 sw.js 캐시 dk-signal-v45", "const CACHE = 'dk-signal-v45';" in fetch("https://dk-signal.vercel.app/sw.js"))

    data = json.loads(fetch("https://dk-signal.vercel.app/api/notices?refresh=1"))
    notices = data.get("notices") or []
    sm = next((n for n in notices if n.get("player") == "showmaker" and n.get("titleNo") == 214273295), {})
    sched = sm.get("schedules") or []
    check("라이브 /api/notices 쇼메이커 214273295 없음 아님", bool(sm), [n.get("titleNo") for n in notices])
    check("라이브 쇼메이커 본문 일정 2건", len(sched) == 2, json.dumps(sched, ensure_ascii=False))
    check("라이브 일정 12-04 05:00", bool(sched) and sched[0].get("date") == "2026-12-04" and sched[0].get("time") == "05:00",
          json.dumps(sched[0] if sched else None, ensure_ascii=False))
    check("라이브 일정 12-04 요약 토트넘 vs 풀럼", bool(sched) and "토트넘 vs 풀럼" in (sched[0].get("summary") or ""),
          sched[0].get("summary") if sched else None)
    check("라이브 일정 12-06 22:00", len(sched) > 1 and sched[1].get("date") == "2026-12-06" and sched[1].get("time") == "22:00",
          json.dumps(sched[1] if len(sched) > 1 else None, ensure_ascii=False))
    others = [n for n in notices if n.get("player") in ("doran", "smash")]
    check("라이브 날짜 없는 공지는 schedules []", all((n.get("schedules") or []) == [] for n in others),
          [(n.get("player"), n.get("schedules")) for n in others])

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
        await page.wait_for_timeout(1200)
        left = await close_entry_popups(page)
        check("라이브 진입 팝업 모두 닫힘", left == [], left)

        board = await page.evaluate("""() => {
          const li = Array.from(document.querySelectorAll('#statusGrid > li'))
            .find(el => (el.textContent || '').indexOf('쇼메이커') > -1);
          return li ? (li.textContent || '').replace(/\\s+/g, ' ').trim() : '';
        }""")
        check("라이브 홈 5인 줄 — 12/3 쇼메이커 '방송 공지' 없음", "방송 공지" not in board, board)
        today_cast = await page.evaluate("""() => {
          const el = document.querySelector('#homeSched .hm-ev.is-cast');
          return el ? (el.textContent || '').replace(/\\s+/g, ' ').trim() : '';
        }""")
        check("라이브 홈 '오늘 방송' 카드에 쇼메이커 없음", "쇼메이커" not in today_cast, today_cast)

        await open_calendar(page)
        await page.wait_for_timeout(900)

        cast_bars = await bars(page)
        sm_bars = [b for b in cast_bars if "쇼메이커" in b]
        check("라이브 12월 격자 쇼메이커 방송 배지 있음", len(sm_bars) > 0, cast_bars[:12])
        check("라이브 배지 문구 05:00 · 22:00",
              any("05:00" in b for b in sm_bars) and any("22:00" in b for b in sm_bars), sm_bars)

        d3 = await day_items(page, "2026-12-03")
        check("라이브 월간 목록 12/3 쇼메이커 방송 없음", not any("쇼메이커" in r for r in d3), d3)
        d4 = await day_items(page, "2026-12-04")
        d6 = await day_items(page, "2026-12-06")
        check("라이브 월간 목록 12/4 쇼메이커 05:00 방송", any("쇼메이커" in r and "방송" in r for r in d4), d4)
        check("라이브 월간 목록 12/6 쇼메이커 22:00 방송", any("쇼메이커" in r and "방송" in r for r in d6), d6)

        # ── 캡처 1) 12월 캘린더 ──
        await page.set_viewport_size({"width": 390, "height": 1150})
        await page.evaluate("() => window.scrollTo(0, 0)")
        await page.wait_for_timeout(700)
        await page.screenshot(path=str(CAL))
        await page.set_viewport_size({"width": 390, "height": 844})
        await page.wait_for_timeout(400)

        # ── 캡처 2) 12/4 상세 ──
        sheet = await sheet_open(page, "2026-12-04")
        check("라이브 12/4 상세 열림", sheet["open"] and "12월 4일" in sheet["title"], sheet["title"])
        check("라이브 12/4 상세 — 쇼메이커 05:00 방송 · 토트넘 vs 풀럼 입중계",
              "쇼메이커 05:00 방송" in sheet["text"] and "토트넘 vs 풀럼" in sheet["text"], sheet["text"][:400])
        await page.wait_for_timeout(500)
        await page.screenshot(path=str(DETAIL))
        await close_sheet(page)

        s6 = await sheet_open(page, "2026-12-06")
        check("라이브 12/6 상세 — 쇼메이커 22:00 방송 · 아스날", "쇼메이커 22:00 방송" in s6["text"] and "아스날" in s6["text"],
              s6["text"][:300])
        await close_sheet(page)

        check("라이브 콘솔·페이지 에러 0", errors == [], errors[:3])
        await ctx.close()
        await browser.close()

    print("\n== v3.27.3 live == " + str(sum(1 for _, ok in results if ok)) + " / " + str(len(results)))
    print("캡처:", CAL, "/", DETAIL)
    fails = [n for n, ok in results if not ok]
    if fails:
        print("실패:", fails)
        raise SystemExit(1)


if __name__ == "__main__":
    asyncio.run(main())
