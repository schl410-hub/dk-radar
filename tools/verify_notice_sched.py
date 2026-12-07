"""쇼메이커 SOOP 공지 본문 방송 일정 — 로컬 화면 확인 + 시안 캡처

    cd work/dk-radar
    LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu \
    NODE_BIN=/workspace/.node/bin/node python3 tools/verify_notice_sched.py

확인하는 것
  A) /api/notices — 최신 공지 본문에서 읽은 schedules(12-04 05:00 · 12-06 22:00)
  B) 캘린더 12월 — 12/3 에는 쇼메이커 방송 배지 없음
  C) 캘린더 12월 — 12/4 · 12/6 에만 쇼메이커 방송 배지, 글 작성일(12/3)에 안 걸림
  D) 날짜 상세(바텀시트) — 방송 이름 · 본문 요약 · '공지 보기'
  E) 콘솔·페이지 에러 0
결과물
  /workspace/downloads/dk-signal/mockup-notice-schedule-cal.png
  /workspace/downloads/dk-signal/mockup-notice-schedule-detail.png
"""
import asyncio
import json
import os
import pathlib
import subprocess
import time
import urllib.request

from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

PORT = 8794
BASE = f"http://127.0.0.1:{PORT}/index.html"
API = f"http://127.0.0.1:{PORT}/api/notices"
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)

MOCK_CAL = OUT / "mockup-notice-schedule-cal.png"
MOCK_DETAIL = OUT / "mockup-notice-schedule-detail.png"
MOCK_LIST = OUT / "mockup-notice-schedule-list.png"
MOCK_DETAIL6 = OUT / "mockup-notice-schedule-detail-1206.png"

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else " :: " + str(detail)[:600]))


def node_bin():
    for cand in [os.environ.get("NODE_BIN"), "/workspace/.node/bin/node",
                 "/workspace/.tools/node-v22.14.0-linux-x64/bin/node"]:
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
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    for _ in range(150):
        try:
            urllib.request.urlopen(BASE, timeout=1)
            return proc
        except Exception:
            time.sleep(0.2)
    out = proc.stdout.read() if proc.stdout else b""
    proc.terminate()
    raise RuntimeError("server failed: " + out.decode("utf-8", "replace")[:2000])


def api_notices():
    body = json.loads(urllib.request.urlopen(API, timeout=30).read().decode("utf-8"))
    return body


async def close_entry_popups(page):
    """진입 팝업(서포트 2종 → 투표)을 닫습니다."""
    for _ in range(8):
        clicked = await page.evaluate("""() => {
          let n = 0;
          for (const id of ['supPopDone', 'votePopDone']) {
            const b = document.getElementById(id);
            const host = b && b.closest('.lg-modal');
            if (b && host && !host.hidden) { b.click(); n++; }
          }
          return n;
        }""")
        await page.wait_for_timeout(450)
        if not clicked:
            break
    left = await page.evaluate("""() => ['supPop', 'votePop'].filter(id => {
        const el = document.getElementById(id); return el && !el.hidden; })""")
    return left


async def open_calendar(page):
    await page.click('[data-tab="official"]')
    await page.wait_for_timeout(600)
    await page.click('[data-official-view="calendar"]')
    await page.wait_for_timeout(800)


async def bars(page):
    """12월 격자에 그려진 방송 배지 글자들."""
    return await page.evaluate("""() => Array.from(document.querySelectorAll('#calGrid .cal-bar.cat-cast'))
        .map(el => (el.textContent || '').replace(/\\s+/g, ' ').trim())""")


async def day_items(page, key):
    return await page.evaluate("""(key) => {
      const rows = Array.from(document.querySelectorAll('#calMonthList .cal-row'));
      return rows.filter(r => r.getAttribute('data-cal-day') === key)
                 .map(r => (r.textContent || '').replace(/\\s+/g, ' ').trim());
    }""", key)


async def main():
    server = start_server()
    try:
        data = api_notices()
        sm = [n for n in data.get("notices", []) if n.get("player") == "showmaker"]
        sm = sm[0] if sm else {}
        sched = sm.get("schedules") or []
        check("API 최신 쇼메이커 공지 = 방송일정~~~~~", sm.get("titleName") == "방송일정~~~~~", sm.get("titleName"))
        check("API 본문 일정 2건", len(sched) == 2, json.dumps(sched, ensure_ascii=False))
        dates = [s.get("date") for s in sched]
        times = [s.get("time") for s in sched]
        check("API 일정 날짜 12-04 · 12-06", dates == ["2026-12-04", "2026-12-06"], dates)
        check("API 일정 시간 05:00 · 22:00", times == ["05:00", "22:00"], times)
        check("API 일정 요약에 토트넘 vs 풀럼", any("토트넘 vs 풀럼" in (s.get("summary") or "") for s in sched), sched)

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
            await page.wait_for_timeout(900)
            await close_entry_popups(page)

            # 12/3 홈 — 5인 라이브 & 공지 줄에 쇼메이커가 '방송 공지'로 뜨지 않아야 합니다.
            board = await page.evaluate("""() => {
              const li = Array.from(document.querySelectorAll('#statusGrid > li'))
                .find(el => (el.textContent || '').indexOf('쇼메이커') > -1);
              return li ? (li.textContent || '').replace(/\\s+/g, ' ').trim() : '';
            }""")
            check("홈 5인 줄 — 12/3 쇼메이커 '방송 공지' 없음", "방송 공지" not in board, board)
            today_cast = await page.evaluate("""() => {
              const el = document.querySelector('#homeSched .hm-ev.is-cast');
              return el ? (el.textContent || '').replace(/\\s+/g, ' ').trim() : '';
            }""")
            check("홈 '오늘 방송' 카드에 쇼메이커 없음", "쇼메이커" not in today_cast, today_cast)

            await open_calendar(page)
            await page.wait_for_timeout(900)

            cast_bars = await bars(page)
            check("12월 격자에 쇼메이커 방송 배지 있음", any("쇼메이커" in b for b in cast_bars), cast_bars[:12])

            async def sheet_for(key):
                await page.click(f'#calGrid [data-cal-day="{key}"]')
                await page.wait_for_timeout(700)
                st = await page.evaluate("""() => {
                  const h = document.getElementById('calSheet');
                  return { open: !!h && !h.hidden,
                           title: (document.getElementById('calSheetTitle') || {}).textContent || '',
                           text: (h ? h.textContent : '').replace(/\\s+/g, ' ').trim() };
                }""")
                return st

            d3 = await day_items(page, "2026-12-03")
            check("월간 목록 12/3 쇼메이커 방송 없음", not any("쇼메이커" in r for r in d3), d3)
            s3 = await sheet_for("2026-12-03")
            check("12/3 상세에도 쇼메이커 방송 없음", s3["open"] and "쇼메이커 5시" not in s3["text"]
                  and "쇼메이커 22시" not in s3["text"] and "토트넘 vs 풀럼" not in s3["text"], s3["text"][:400])
            await page.click("#calSheetClose")
            await page.wait_for_timeout(400)

            d4 = await day_items(page, "2026-12-04")
            d6 = await day_items(page, "2026-12-06")
            check("월간 목록 12/4 쇼메이커 방송", any("쇼메이커" in r and "방송" in r for r in d4), d4)
            check("월간 목록 12/6 쇼메이커 방송", any("쇼메이커" in r and "방송" in r for r in d6), d6)

            # ── 시안 1) 월간 캘린더 — 폰 화면 한 장에 머리·격자가 다 들어오게 ──
            await page.set_viewport_size({"width": 390, "height": 1150})
            await page.evaluate("() => window.scrollTo(0, 0)")
            await page.wait_for_timeout(600)
            await page.screenshot(path=str(MOCK_CAL))
            # 참고용 — 같은 달 일정 목록(12.04 · 12.06 방송 줄이 그대로 보입니다)
            await page.evaluate("""() => {
              const el = document.querySelector('#officialCalView .cal-month-card');
              if (el) el.scrollIntoView({ block: 'center' });
            }""")
            await page.wait_for_timeout(500)
            await page.locator("#officialCalView .cal-month-card").first.screenshot(path=str(MOCK_LIST))
            await page.set_viewport_size({"width": 390, "height": 844})
            await page.wait_for_timeout(400)

            # ── 시안 2) 12/4 상세(바텀시트) — 방송 줄이 보이게 ──
            await page.click('#calGrid [data-cal-day="2026-12-04"]')
            await page.wait_for_timeout(800)
            sheet = await page.evaluate("""() => {
              const h = document.getElementById('calSheet');
              const items = Array.from(document.querySelectorAll('#calSheetList .cal-day-item'));
              const cast = items.find(el => el.querySelector('.cal-tag.is-cast'));
              if (cast) cast.scrollIntoView({ block: 'center' });
              return { open: !!h && !h.hidden,
                       title: (document.getElementById('calSheetTitle') || {}).textContent || '',
                       cast: cast ? (cast.textContent || '').replace(/\\s+/g, ' ').trim() : '',
                       text: (h ? h.textContent : '').replace(/\\s+/g, ' ').trim() };
            }""")
            check("12/4 상세 열림", sheet["open"] and "12월 4일" in sheet["title"], sheet["title"])
            check("12/4 상세에 쇼메이커 방송 · 경기 내용", "쇼메이커" in sheet["text"] and "토트넘 vs 풀럼" in sheet["text"],
                  sheet["text"][:300])
            await page.wait_for_timeout(400)
            await page.screenshot(path=str(MOCK_DETAIL))
            if await page.evaluate("() => !!document.querySelector('#calSheetClose')"):
                await page.click("#calSheetClose")
                await page.wait_for_timeout(400)

            s6 = await sheet_for("2026-12-06")
            check("12/6 상세에 쇼메이커 22:00 방송 · 두 경기 내용",
                  "쇼메이커 22:00 방송" in s6["text"] and "아스날" in s6["text"], s6["text"][:300])
            await page.wait_for_timeout(300)
            await page.screenshot(path=str(MOCK_DETAIL6))
            if await page.evaluate("() => !!document.querySelector('#calSheetClose')"):
                await page.click("#calSheetClose")
                await page.wait_for_timeout(300)

            check("콘솔·페이지 에러 0", errors == [], errors[:3])
            await ctx.close()
            await browser.close()
    finally:
        server.terminate()

    print("\n== notice schedule verify == " + str(sum(1 for _, ok in results if ok)) + " / " + str(len(results)))
    print("시안:", MOCK_CAL, "/", MOCK_DETAIL, "/", MOCK_LIST)
    fails = [n for n, ok in results if not ok]
    if fails:
        print("실패:", fails)
        raise SystemExit(1)


if __name__ == "__main__":
    asyncio.run(main())
